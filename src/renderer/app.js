'use strict';

const $ = (id) => document.getElementById(id);

const els = {
  device: $('device'), ec: $('ec'), ns: $('ns'), agc: $('agc'), toggle: $('toggle'),
  status: $('status'),
  meterFill: $('meterFill'), meterHold: $('meterHold'),
  rmsVal: $('rmsVal'), peakVal: $('peakVal'), clipVal: $('clipVal'), freqVal: $('freqVal'),
  monitor: $('monitor'), monitorVol: $('monitorVol'),
  info: $('info'),
  wave: $('wave'), spectrum: $('spectrum'), spectrogram: $('spectrogram'),
  recBtn: $('recBtn'), recTime: $('recTime'), player: $('player'), saveBtn: $('saveBtn'), recNote: $('recNote'),
  diagBtn: $('diagBtn'), copyBtn: $('copyBtn'), diagPrompt: $('diagPrompt'), diagProgress: $('diagProgress'),
  diagResult: $('diagResult'), grade: $('grade'), gradeText: $('gradeText'),
  diagStats: $('diagStats'), diagTips: $('diagTips'),
  cmpBtn: $('cmpBtn'), cmpResult: $('cmpResult'), cmpGradeRaw: $('cmpGradeRaw'), cmpGradeProc: $('cmpGradeProc'),
  cmpTable: $('cmpTable'), cmpTips: $('cmpTips'),
  lufsM: $('lufsM'), lufsS: $('lufsS'), lufsI: $('lufsI'), lufsReset: $('lufsReset'), lufsHint: $('lufsHint'),
};

const DB_MIN = -72;            // bottom of the level meter
const SPEC_MIN = -110;         // spectrum / spectrogram range (dBFS)
const SPEC_MAX = -10;
const F_MIN = 20;
const CLIP_LEVEL = 0.999;
const MAX_RECORD_SECONDS = 300;

const toDb = (v) => (v > 1e-9 ? 20 * Math.log10(v) : -Infinity);
const fmtDb = (d) => (Number.isFinite(d) ? `${d.toFixed(1)} dB` : '−∞ dB');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- state

let ctx = null;
let stream = null;
let source = null;
let analyser = null;
let capture = null;
let monitorGain = null;
let running = false;
let startToken = 0;

let timeBuf = null;
let freqBuf = null;

const meter = {
  rms: 0, peak: 0, shown: DB_MIN,
  hold: -Infinity, holdAt: 0,
  clipAt: 0, clipTotal: 0,
  blocks: 0, maxPeak: 0,
  lastSignalAt: 0, startedAt: 0,
};

// Loudness (ITU-R BS.1770). The worklet sends the K-weighted mean square of each
// block; momentary = last 400 ms, short-term = last 3 s, integrated = gated mean.
const BLOCK = 2048;
const lufs = { ring: [], gated: [], maxGated: 20000 };
const msToLufs = (ms) => (ms > 0 ? -0.691 + 10 * Math.log10(ms) : -Infinity);
const fmtLufs = (v) => (Number.isFinite(v) ? `${v.toFixed(1)} LUFS` : '—');

function resetLoudness() {
  lufs.ring.length = 0;
  lufs.gated.length = 0;
}

function pushLoudness(kms) {
  const keep = Math.ceil((3 * ctx.sampleRate) / BLOCK);
  lufs.ring.push(kms);
  if (lufs.ring.length > keep) lufs.ring.shift();
  const nM = Math.round((0.4 * ctx.sampleRate) / BLOCK);
  if (lufs.ring.length >= nM) {
    lufs.gated.push(meanOf(lufs.ring, nM));
    if (lufs.gated.length > lufs.maxGated) lufs.gated.shift();
  }
}

function meanOf(arr, last) {
  const from = Math.max(0, arr.length - last);
  let sum = 0;
  for (let i = from; i < arr.length; i++) sum += arr[i];
  return arr.length > from ? sum / (arr.length - from) : 0;
}

function loudness() {
  if (!ctx) return null;
  const nM = Math.round((0.4 * ctx.sampleRate) / BLOCK);
  const nS = Math.round((3 * ctx.sampleRate) / BLOCK);
  const out = {
    m: lufs.ring.length >= nM ? msToLufs(meanOf(lufs.ring, nM)) : -Infinity,
    s: lufs.ring.length >= nS ? msToLufs(meanOf(lufs.ring, nS)) : -Infinity,
    i: -Infinity,
  };
  const abs = lufs.gated.filter((v) => msToLufs(v) > -70);
  if (abs.length) {
    const rel = msToLufs(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
    const g = abs.filter((v) => msToLufs(v) > rel);
    if (g.length) out.i = msToLufs(g.reduce((a, b) => a + b, 0) / g.length);
  }
  return out;
}

let tap = null;                // receives Float32Array blocks while capturing
let busy = null;               // 'record' | 'diag' | null
let recording = null;          // { chunks, startedAt, timer }
let lastWav = null;            // ArrayBuffer of the last recording
let lastUrl = null;
let lastReport = '';

// ---------------------------------------------------------------- status

function setStatus(text, kind = '') {
  els.status.textContent = text;
  els.status.className = `status ${kind}`.trim();
}

function describeError(err) {
  switch (err && err.name) {
    case 'NotAllowedError': return 'Microphone access was denied. Check your system privacy settings.';
    case 'NotFoundError': return 'No microphone found. Plug one in and it will appear in the list.';
    case 'NotReadableError': return 'The microphone is in use by another app or could not be opened.';
    case 'OverconstrainedError': return 'The selected microphone is no longer available.';
    default: return `Could not start the microphone: ${err && err.message ? err.message : err}`;
  }
}

// ---------------------------------------------------------------- devices

async function refreshDevices(preferId) {
  let devices = [];
  try {
    devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  } catch {
    devices = [];
  }
  const want = preferId !== undefined ? preferId : els.device.value;
  els.device.replaceChildren();
  if (devices.length === 0) {
    els.device.append(new Option('No microphone found', ''));
    return devices;
  }
  devices.forEach((d, i) => {
    els.device.append(new Option(d.label || `Microphone ${i + 1}`, d.deviceId));
  });
  if (devices.some((d) => d.deviceId === want)) els.device.value = want;
  return devices;
}

// ---------------------------------------------------------------- start / stop

async function start() {
  const token = ++startToken;
  await stop(true);
  if (token !== startToken) return;
  setStatus('Requesting microphone…');

  const audio = {
    echoCancellation: els.ec.checked,
    noiseSuppression: els.ns.checked,
    autoGainControl: els.agc.checked,
    channelCount: { ideal: 1 },
  };
  const deviceId = els.device.value;

  let newStream;
  try {
    try {
      newStream = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { ...audio, deviceId: { exact: deviceId } } : audio,
      });
    } catch (err) {
      if (err.name !== 'OverconstrainedError' || !deviceId) throw err;
      newStream = await navigator.mediaDevices.getUserMedia({ audio });
    }
  } catch (err) {
    if (token === startToken) {
      setStatus(describeError(err), 'error');
      await refreshDevices();
      updateButtons();
    }
    return;
  }
  if (token !== startToken) {
    newStream.getTracks().forEach((t) => t.stop());
    return;
  }

  try {
    stream = newStream;
    ctx = new AudioContext({ latencyHint: 'interactive' });
    await ctx.audioWorklet.addModule('capture-worklet.js');
    if (token !== startToken) return;

    source = ctx.createMediaStreamSource(stream);

    analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.6;
    timeBuf = new Float32Array(analyser.fftSize);
    freqBuf = new Float32Array(analyser.frequencyBinCount);

    capture = new AudioWorkletNode(ctx, 'capture-processor', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
    });
    capture.port.onmessage = onCaptureBlock;

    // The worklet must be reachable from the destination to be processed;
    // route it through a muted gain so nothing is heard.
    const silent = ctx.createGain();
    silent.gain.value = 0;

    monitorGain = ctx.createGain();
    monitorGain.gain.value = els.monitor.checked ? Number(els.monitorVol.value) : 0;

    source.connect(analyser);
    source.connect(capture);
    capture.connect(silent).connect(ctx.destination);
    source.connect(monitorGain).connect(ctx.destination);

    if (ctx.state === 'suspended') await ctx.resume();
  } catch (err) {
    setStatus(`Audio engine failed to start: ${err.message || err}`, 'error');
    await stop(true);
    return;
  }

  const track = stream.getAudioTracks()[0];
  track.addEventListener('ended', () => {
    if (stream && stream.getAudioTracks()[0] === track) {
      stop(true).then(() => {
        setStatus('The microphone was disconnected.', 'warn');
        refreshDevices();
      });
    }
  });

  const now = performance.now();
  resetLoudness();
  Object.assign(meter, {
    rms: 0, peak: 0, shown: DB_MIN, hold: -Infinity, holdAt: 0,
    clipAt: 0, clipTotal: 0, blocks: 0, maxPeak: 0, lastSignalAt: now, startedAt: now,
  });
  running = true;

  await refreshDevices(track.getSettings().deviceId);
  renderInfo();
  updateButtons();
  setStatus('Listening — speak into the microphone.', 'ok');
}

async function stop(quiet = false) {
  if (recording) finishRecording(true);
  tap = null;
  busy = busy === 'diag' ? 'diag' : null;   // a running check notices `running` going false
  running = false;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  if (capture) capture.port.onmessage = null;
  if (ctx) {
    try { await ctx.close(); } catch { /* already closed */ }
  }
  ctx = stream = source = analyser = capture = monitorGain = null;
  meter.rms = 0;
  meter.peak = 0;
  renderInfo();
  updateButtons();
  if (!quiet) setStatus('Stopped. The microphone is released.');
}

function updateButtons() {
  els.toggle.textContent = running ? 'Stop' : 'Start';
  els.recBtn.disabled = !running || busy === 'diag';
  els.diagBtn.disabled = !running || busy !== null;
  els.cmpBtn.disabled = !running || busy !== null;
}

// ---------------------------------------------------------------- level data

function onCaptureBlock(e) {
  const { rms, peak, clipped, samples, kms } = e.data;
  if (typeof kms === 'number' && ctx) pushLoudness(kms);
  const now = performance.now();
  meter.rms = rms;
  meter.peak = peak;
  meter.blocks++;
  if (peak > meter.maxPeak) meter.maxPeak = peak;
  if (peak > 1e-4) meter.lastSignalAt = now;
  if (clipped > 0) {
    meter.clipAt = now;
    meter.clipTotal += clipped;
  }
  const peakDb = toDb(peak);
  if (peakDb >= meter.hold || now - meter.holdAt > 1500) {
    meter.hold = peakDb;
    meter.holdAt = now;
  }
  if (samples && tap) tap(samples);
}

function startCapture() {
  const chunks = [];
  tap = (s) => chunks.push(s);
  capture.port.postMessage({ rec: true });
  return chunks;
}

function endCapture(chunks) {
  if (capture) capture.port.postMessage({ rec: false });
  tap = null;
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

// ---------------------------------------------------------------- drawing

const colors = {};
function readColors() {
  const cs = getComputedStyle(document.documentElement);
  for (const k of ['accent', 'grid', 'muted', 'viz-bg', 'bad']) colors[k] = cs.getPropertyValue(`--${k}`).trim();
}
readColors();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  readColors();
  spectroReset = true;
});

function fit(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    return true;
  }
  return false;
}

const waveCtx = els.wave.getContext('2d');
const specCtx = els.spectrum.getContext('2d');
const sgCtx = els.spectrogram.getContext('2d', { willReadFrequently: false });
let spectroReset = true;

function fMax() {
  return ctx ? Math.min(20000, ctx.sampleRate / 2) : 20000;
}

// Level (dB) of the spectrum between two frequencies.
function bandDb(f0, f1) {
  const binHz = ctx.sampleRate / analyser.fftSize;
  const i0 = f0 / binHz;
  const i1 = f1 / binHz;
  const last = freqBuf.length - 1;
  if (i1 - i0 < 1) {
    const a = Math.min(last, Math.floor(i0));
    const b = Math.min(last, a + 1);
    const t = i0 - a;
    return freqBuf[a] * (1 - t) + freqBuf[b] * t;
  }
  let max = -Infinity;
  for (let i = Math.ceil(i0); i <= Math.min(last, Math.floor(i1)); i++) {
    if (freqBuf[i] > max) max = freqBuf[i];
  }
  return max;
}

function drawWave() {
  fit(els.wave);
  const { width: w, height: h } = els.wave;
  const c = waveCtx;
  c.fillStyle = colors['viz-bg'];
  c.fillRect(0, 0, w, h);
  c.strokeStyle = colors.grid;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, h / 2 + 0.5);
  c.lineTo(w, h / 2 + 0.5);
  c.stroke();
  if (!running) return;

  analyser.getFloatTimeDomainData(timeBuf);
  const n = timeBuf.length;
  const clipping = performance.now() - meter.clipAt < 300;
  c.fillStyle = clipping ? colors.bad : colors.accent;
  for (let x = 0; x < w; x++) {
    const a = Math.floor((x / w) * n);
    const b = Math.max(a + 1, Math.floor(((x + 1) / w) * n));
    let lo = 1;
    let hi = -1;
    for (let i = a; i < b; i++) {
      const v = timeBuf[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const y0 = (1 - Math.min(1, hi)) * 0.5 * h;
    const y1 = (1 - Math.max(-1, lo)) * 0.5 * h;
    c.fillRect(x, y0, 1, Math.max(1, y1 - y0));
  }
}

function drawSpectrum() {
  fit(els.spectrum);
  const { width: w, height: h } = els.spectrum;
  const dpr = window.devicePixelRatio || 1;
  const c = specCtx;
  c.fillStyle = colors['viz-bg'];
  c.fillRect(0, 0, w, h);

  const fmax = fMax();
  const ratio = fmax / F_MIN;
  const xOf = (f) => (Math.log(f / F_MIN) / Math.log(ratio)) * w;
  const yOf = (db) => ((SPEC_MAX - db) / (SPEC_MAX - SPEC_MIN)) * h;

  c.strokeStyle = colors.grid;
  c.fillStyle = colors.muted;
  c.lineWidth = 1;
  c.font = `${10 * dpr}px system-ui, sans-serif`;
  c.textBaseline = 'bottom';
  for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
    if (f >= fmax) continue;
    const x = Math.round(xOf(f)) + 0.5;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
    c.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x + 3 * dpr, h - 2 * dpr);
  }
  c.textBaseline = 'top';
  for (let db = -30; db > SPEC_MIN; db -= 20) {
    const y = Math.round(yOf(db)) + 0.5;
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
    c.fillText(`${db} dB`, 3 * dpr, y + 2 * dpr);
  }
  if (!running) return;

  analyser.getFloatFrequencyData(freqBuf);
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x < w; x++) {
    const f0 = F_MIN * Math.pow(ratio, x / w);
    const f1 = F_MIN * Math.pow(ratio, (x + 1) / w);
    const db = Math.max(SPEC_MIN, Math.min(SPEC_MAX, bandDb(f0, f1)));
    c.lineTo(x, yOf(db));
  }
  c.lineTo(w, h);
  c.closePath();
  c.globalAlpha = 0.35;
  c.fillStyle = colors.accent;
  c.fill();
  c.globalAlpha = 1;
  c.strokeStyle = colors.accent;
  c.lineWidth = 1.5 * dpr;
  c.stroke();
}

// Dark-to-bright colour ramp for the spectrogram.
const RAMP = [[13, 16, 20], [40, 30, 90], [120, 40, 130], [210, 80, 90], [245, 170, 60], [252, 245, 190]];
function rampColor(t, out, off) {
  const p = Math.max(0, Math.min(0.9999, t)) * (RAMP.length - 1);
  const i = Math.floor(p);
  const f = p - i;
  const a = RAMP[i];
  const b = RAMP[i + 1];
  out[off] = a[0] + (b[0] - a[0]) * f;
  out[off + 1] = a[1] + (b[1] - a[1]) * f;
  out[off + 2] = a[2] + (b[2] - a[2]) * f;
  out[off + 3] = 255;
}

let sgColumn = null;
function drawSpectrogram() {
  if (fit(els.spectrogram)) spectroReset = true;
  const { width: w, height: h } = els.spectrogram;
  const c = sgCtx;
  if (spectroReset) {
    c.fillStyle = `rgb(${RAMP[0].join(',')})`;
    c.fillRect(0, 0, w, h);
    sgColumn = c.createImageData(1, h);
    spectroReset = false;
  }
  if (!running) return;

  const step = Math.max(1, Math.round(window.devicePixelRatio || 1));
  c.drawImage(els.spectrogram, -step, 0);
  const ratio = fMax() / F_MIN;
  const data = sgColumn.data;
  for (let y = 0; y < h; y++) {
    const f0 = F_MIN * Math.pow(ratio, (h - 1 - y) / h);
    const f1 = F_MIN * Math.pow(ratio, (h - y) / h);
    const db = bandDb(f0, f1);
    rampColor((db - SPEC_MIN) / (SPEC_MAX - SPEC_MIN), data, y * 4);
  }
  for (let s = 1; s <= step; s++) c.putImageData(sgColumn, w - s, 0);
}

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
function loudestFrequency() {
  // freqBuf was filled by drawSpectrum this frame.
  const binHz = ctx.sampleRate / analyser.fftSize;
  const lo = Math.max(1, Math.ceil(F_MIN / binHz));
  let best = lo;
  for (let i = lo; i < freqBuf.length - 1; i++) {
    if (freqBuf[i] > freqBuf[best]) best = i;
  }
  if (freqBuf[best] < -75 || toDb(meter.rms) < -55) return null;
  // Parabolic interpolation around the peak bin for sub-bin accuracy.
  const a = freqBuf[best - 1];
  const b = freqBuf[best];
  const d = freqBuf[best + 1];
  const denom = a - 2 * b + d;
  const raw = denom !== 0 ? (0.5 * (a - d)) / denom : 0;
  const shift = Number.isFinite(raw) ? Math.max(-0.5, Math.min(0.5, raw)) : 0;
  const hz = (best + shift) * binHz;
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  return { hz, note: `${NOTES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}` };
}

let lastText = 0;
function drawMeter(now) {
  const rmsDb = running ? toDb(meter.rms) : -Infinity;
  const target = Math.max(DB_MIN, Math.min(0, rmsDb));
  // Fast attack, slow release so the bar is readable.
  meter.shown = target > meter.shown ? target : Math.max(target, meter.shown - 0.8);
  const pct = ((meter.shown - DB_MIN) / -DB_MIN) * 100;
  els.meterFill.style.clipPath = `inset(0 ${(100 - pct).toFixed(2)}% 0 0)`;

  if (running && Number.isFinite(meter.hold) && meter.hold > DB_MIN) {
    const hp = ((Math.min(0, meter.hold) - DB_MIN) / -DB_MIN) * 100;
    els.meterHold.style.left = `calc(${hp.toFixed(2)}% - 2px)`;
    els.meterHold.style.opacity = '0.9';
  } else {
    els.meterHold.style.opacity = '0';
  }

  if (now - lastText < 120) return;   // text at ~8 fps so it can be read
  lastText = now;
  if (!running) {
    els.rmsVal.textContent = '—';
    els.peakVal.textContent = '—';
    els.freqVal.textContent = '—';
    els.lufsM.textContent = els.lufsS.textContent = els.lufsI.textContent = '—';
    els.lufsHint.textContent = '';
    return;
  }
  els.rmsVal.textContent = fmtDb(rmsDb);
  els.peakVal.textContent = fmtDb(meter.hold);
  const clipping = now - meter.clipAt < 2000 && meter.clipTotal > 0;
  els.clipVal.textContent = clipping ? 'CLIP' : meter.clipTotal > 0 ? 'earlier' : 'none';
  els.clipVal.classList.toggle('on', clipping);
  const lf = loudestFrequency();
  els.freqVal.textContent = lf ? `${lf.hz.toFixed(0)} Hz · ${lf.note}` : '—';
  const ld = loudness();
  if (ld) {
    els.lufsM.textContent = fmtLufs(ld.m);
    els.lufsS.textContent = fmtLufs(ld.s);
    els.lufsI.textContent = fmtLufs(ld.i);
    const ref = Number.isFinite(ld.s) ? ld.s : ld.i;
    els.lufsHint.textContent = !Number.isFinite(ref) ? '' :
      Math.abs(ref + 16) <= 2 ? 'On target for streaming (−16 LUFS)' :
      ref < -18 ? `${(-16 - ref).toFixed(1)} LU below the −16 LUFS streaming target` :
      ref > -14 ? `${(ref + 16).toFixed(1)} LU above the −16 LUFS streaming target` : '';
  }

  if (busy === null) {
    const track = stream && stream.getAudioTracks()[0];
    if (track && track.muted) {
      setStatus('The system reports this microphone as muted.', 'warn');
    } else if (now - meter.lastSignalAt > 3000 && now - meter.startedAt > 3000) {
      setStatus('No signal — the mic may be muted, unplugged, or its input volume is at zero.', 'warn');
    } else if (els.status.classList.contains('warn')) {
      setStatus('Listening — speak into the microphone.', 'ok');
    }
  }
}

function frame(now) {
  drawWave();
  drawSpectrum();
  drawSpectrogram();
  drawMeter(now);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- device info

function renderInfo() {
  const rows = [];
  if (running || stream) {
    const track = stream.getAudioTracks()[0];
    const s = track.getSettings();
    const onOff = (v) => (v === undefined ? 'n/a' : v ? 'on' : 'off');
    rows.push(['Device', track.label || 'Unknown']);
    rows.push(['Sample rate', `${ctx.sampleRate} Hz`]);
    rows.push(['Channels', s.channelCount !== undefined ? String(s.channelCount) : 'n/a']);
    rows.push(['Echo cancel', onOff(s.echoCancellation)]);
    rows.push(['Noise suppr.', onOff(s.noiseSuppression)]);
    rows.push(['Auto gain', onOff(s.autoGainControl)]);
    const ms = (v) => (typeof v === 'number' && v > 0 ? `${(v * 1000).toFixed(1)} ms` : 'n/a');
    rows.push(['Input latency', `${ms(s.latency)} (reported)`]);
    rows.push(['Output latency', `${ms((ctx.baseLatency || 0) + (ctx.outputLatency || 0))} (reported)`]);
  } else {
    rows.push(['Device', 'Not running']);
  }
  els.info.replaceChildren();
  fillKv(els.info, rows);
}

function fillKv(dl, rows) {
  for (const [k, v] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  }
}

// ---------------------------------------------------------------- recording

function encodeWav(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);              // PCM
  v.setUint16(22, 1, true);              // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // byte rate
  v.setUint16(32, 2, true);              // block align
  v.setUint16(34, 16, true);             // bits per sample
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buf;
}

const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function beginRecording() {
  if (!running || busy) return;
  busy = 'record';
  const chunks = startCapture();
  recording = {
    chunks,
    sampleRate: ctx.sampleRate,
    startedAt: performance.now(),
    timer: setInterval(() => {
      const sec = (performance.now() - recording.startedAt) / 1000;
      els.recTime.textContent = fmtTime(sec);
      if (sec >= MAX_RECORD_SECONDS) finishRecording();
    }, 200),
  };
  els.recBtn.textContent = 'Stop recording';
  els.recBtn.classList.add('recording');
  els.recNote.textContent = '';
  updateButtons();
}

function finishRecording(interrupted = false) {
  if (!recording) return;
  clearInterval(recording.timer);
  const samples = endCapture(recording.chunks);
  const rate = recording.sampleRate;
  recording = null;
  busy = null;
  els.recBtn.textContent = 'Record';
  els.recBtn.classList.remove('recording');
  updateButtons();
  if (samples.length === 0) {
    els.recNote.textContent = 'Nothing was recorded.';
    return;
  }

  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  lastWav = encodeWav(samples, rate);
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(new Blob([lastWav], { type: 'audio/wav' }));
  els.player.src = lastUrl;
  els.player.hidden = false;
  els.saveBtn.hidden = false;
  const secs = samples.length / rate;
  els.recTime.textContent = fmtTime(secs);
  els.recNote.textContent =
    `${secs.toFixed(1)} s · peak ${fmtDb(toDb(peak))}${interrupted ? ' · stopped early' : ''}`;
}

async function saveRecording() {
  if (!lastWav) return;
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const name = `pribeatmic-${stamp}.wav`;
  try {
    if (!window.pribeatmic) {
      // Running as a web app (no Electron bridge): hand the file to the browser.
      const a = document.createElement('a');
      a.href = lastUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      els.recNote.textContent = `Saved ${name} to your Downloads folder`;
      return;
    }
    const saved = await window.pribeatmic.saveWav(name, lastWav);
    if (saved) els.recNote.textContent = `Saved to ${saved}`;
  } catch (err) {
    els.recNote.textContent = `Could not save: ${err.message || err}`;
  }
}

// ---------------------------------------------------------------- quality check

async function captureFor(ms) {
  const chunks = startCapture();
  const t0 = performance.now();
  els.diagProgress.hidden = false;
  while (running) {
    const t = (performance.now() - t0) / ms;
    els.diagProgress.value = Math.min(1, t);
    if (t >= 1) break;
    await sleep(50);
  }
  return endCapture(chunks);
}

function frameRms(samples, frameLen) {
  const out = [];
  for (let off = 0; off + frameLen <= samples.length; off += frameLen) {
    let sum = 0;
    for (let i = off; i < off + frameLen; i++) sum += samples[i] * samples[i];
    out.push(Math.sqrt(sum / frameLen));
  }
  return out;
}

// Single-frequency amplitude (dBFS) of a sinusoid at `f`, Hann-windowed Goertzel.
function toneDb(x, f, rate) {
  const w = 2 * Math.PI * f / rate;
  const coeff = 2 * Math.cos(w);
  let s1 = 0, s2 = 0, wsum = 0;
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    wsum += win;
    const s = x[i] * win + coeff * s1 - s2;
    s2 = s1;
    s1 = s;
  }
  const re = s1 - s2 * Math.cos(w);
  const im = s2 * Math.sin(w);
  return toDb((2 * Math.sqrt(re * re + im * im)) / wsum);
}

// Looks for 50 / 60 Hz mains hum: a narrow peak at the fundamental or one of its
// first harmonics that stands well above the noise just beside it.
function detectHum(quiet, rate) {
  if (quiet.length < rate) return null;
  const seg = quiet.subarray(0, Math.min(quiet.length, rate * 3));
  let best = null;
  for (const base of [50, 60]) {
    let strongest = null;
    let count = 0;
    for (let k = 1; k <= 4; k++) {
      const f = base * k;
      if (f > rate / 2 - 20) break;
      const tone = toneDb(seg, f, rate);
      const side = [-7, -4, 4, 7].map((d) => 10 ** (toneDb(seg, f + d, rate) / 10));
      const floor = 10 * Math.log10(side.reduce((a, b) => a + b, 0) / side.length);
      const excess = tone - floor;
      if (excess >= 12 && tone > -85) {
        count++;
        if (!strongest || tone > strongest.levelDb) strongest = { hz: f, levelDb: tone, excess };
      }
    }
    if (strongest && (!best || strongest.levelDb > best.levelDb)) best = { base, count, ...strongest };
  }
  return best;
}

function humText(h) {
  if (!h) return 'none';
  return `${h.base} Hz (${h.count} tone${h.count > 1 ? 's' : ''}, ${h.levelDb.toFixed(0)} dB)`;
}

function analyse(silence, speech, rate) {
  const frameLen = Math.round(rate * 0.02);

  // Noise floor: median frame level of the quiet phase (ignores a stray click),
  // skipping the first 300 ms while the room settles.
  const quiet = silence.subarray(Math.min(silence.length, Math.round(rate * 0.3)));
  const quietFrames = frameRms(quiet, frameLen).sort((a, b) => a - b);
  const noise = quietFrames.length ? quietFrames[Math.floor(quietFrames.length / 2)] : 0;

  let dc = 0;
  for (let i = 0; i < quiet.length; i++) dc += quiet[i];
  dc = quiet.length ? dc / quiet.length : 0;

  // Speech level: only frames clearly above the noise floor count as speech.
  const frames = frameRms(speech, frameLen);
  const gate = Math.max(noise * 2, 1e-4);
  let sum = 0;
  let active = 0;
  for (const r of frames) {
    if (r > gate) {
      sum += r * r;
      active++;
    }
  }
  const activeRatio = frames.length ? active / frames.length : 0;
  const speechRms = active ? Math.sqrt(sum / active) : 0;

  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < speech.length; i++) {
    const a = Math.abs(speech[i]);
    if (a > peak) peak = a;
    if (a >= CLIP_LEVEL) clipped++;
  }

  const noiseDb = toDb(noise);
  const speechDb = toDb(speechRms);
  return {
    noiseDb,
    speechDb,
    peakDb: toDb(peak),
    snr: Number.isFinite(noiseDb) && Number.isFinite(speechDb) ? speechDb - noiseDb : null,
    clipPct: speech.length ? (clipped / speech.length) * 100 : 0,
    dc,
    activeRatio,
    hum: detectHum(quiet, rate),
  };
}

function judge(r, processing) {
  const tips = [];
  if (r.activeRatio < 0.1 || !Number.isFinite(r.speechDb)) {
    return {
      grade: '?', cls: 'low', text: 'No speech detected',
      tips: ['Nothing clearly louder than the background was picked up. Check the selected microphone and its input volume, then run the check again.'],
    };
  }

  const grades = ['A', 'B', 'C', 'D', 'F'];
  let idx;
  if (r.snr === null) idx = 0;            // digital silence in the quiet phase
  else if (r.snr >= 45) idx = 0;
  else if (r.snr >= 35) idx = 1;
  else if (r.snr >= 25) idx = 2;
  else if (r.snr >= 15) idx = 3;
  else idx = 4;

  if (r.clipPct > 0.01 || r.peakDb > -0.5) {
    idx = Math.min(4, idx + 1);
    tips.push('The signal clipped (distorted) on loud parts. Lower the input gain or move a little further from the mic.');
  }
  if (r.speechDb < -40) {
    idx = Math.min(4, idx + 1);
    tips.push('Your voice is very quiet. Raise the input volume or move closer to the mic.');
  } else if (r.speechDb < -30) {
    tips.push('Your voice is on the quiet side. A little more input volume would help.');
  }
  if (Number.isFinite(r.noiseDb) && r.noiseDb > -45) {
    tips.push('Background noise is high. Look for fans, hum or a noisy cable, or move the mic closer so you can lower the gain.');
  }
  if (r.hum) {
    tips.push(`${r.hum.base} Hz mains hum detected (${r.hum.count} tone${r.hum.count > 1 ? 's' : ''}, strongest ${r.hum.levelDb.toFixed(0)} dBFS). Try a balanced/XLR cable, move the mic and its cable away from power supplies and transformers, plug into a different outlet, or use a USB mic if the hum is analogue.`);
    if (r.hum.levelDb > -55) idx = Math.min(4, idx + 1);
  }
  if (Math.abs(r.dc) > 0.01) {
    tips.push('The signal has a DC offset, which usually points to a faulty input or driver.');
  }
  if (r.snr === null) {
    tips.push('The quiet phase was pure digital silence, so a noise floor could not be measured. A noise gate or noise suppression is probably active.');
  }
  if (processing.length) {
    tips.push(`${processing.join(', ')} was on, so these numbers describe the processed signal, not the raw mic. Turn the toggles off to measure the hardware itself.`);
  }
  if (tips.length === 0) tips.push('No problems found.');

  const text = ['Excellent', 'Good', 'Fair', 'Poor', 'Bad'][idx];
  return { grade: grades[idx], cls: idx <= 1 ? '' : idx === 2 ? 'mid' : 'low', text, tips };
}

// One full measurement (countdown, quiet phase, speech phase). Returns null if
// the microphone stopped part-way.
async function measureOnce(tag = '') {
  const rate = ctx.sampleRate;
  const track = stream.getAudioTracks()[0];
  const settings = track.getSettings();
  const processing = [];
  if (settings.echoCancellation) processing.push('Echo cancel');
  if (settings.noiseSuppression) processing.push('Noise suppression');
  if (settings.autoGainControl) processing.push('Auto gain');
  const label = track.label || 'Unknown microphone';

  try {
    for (let n = 3; n > 0 && running; n--) {
      els.diagPrompt.textContent = `${tag}Get ready… ${n}`;
      await sleep(700);
    }
    els.diagPrompt.textContent = `${tag}Step 1 of 2 — stay completely quiet…`;
    setStatus('Quality check: measuring background noise.');
    const silence = await captureFor(3000);

    els.diagPrompt.textContent =
      `${tag}Step 2 of 2 — speak at your normal volume: “The quick brown fox jumps over the lazy dog. One, two, three, four, five.”`;
    setStatus('Quality check: measuring your voice.');
    const speech = await captureFor(6000);

    if (!running) return null;

    const r = analyse(silence, speech, rate);
    return { r, verdict: judge(r, processing), label, rate, processing };
  } finally {
    els.diagProgress.hidden = true;
  }
}

async function runCheck() {
  if (!running || busy) return;
  busy = 'diag';
  updateButtons();
  els.diagResult.hidden = true;
  els.cmpResult.hidden = true;
  els.copyBtn.hidden = true;
  els.diagPrompt.hidden = false;
  try {
    const m = await measureOnce();
    if (!m) {
      els.diagPrompt.textContent = 'The check was interrupted because the microphone stopped.';
      return;
    }
    showResult(m.r, m.verdict, m.label, m.rate, m.processing);
    els.diagPrompt.hidden = true;
    setStatus('Quality check finished.', 'ok');
  } finally {
    busy = null;
    updateButtons();
  }
}

// Runs the check with all processing off, then with it on, and compares.
async function runCompare() {
  if (!running || busy) return;
  busy = 'diag';
  const saved = { ec: els.ec.checked, ns: els.ns.checked, agc: els.agc.checked };
  updateButtons();
  els.diagResult.hidden = true;
  els.cmpResult.hidden = true;
  els.copyBtn.hidden = true;
  els.diagPrompt.hidden = false;
  const setProcessing = async (on) => {
    els.ec.checked = els.ns.checked = els.agc.checked = on;
    await start();
  };
  try {
    await setProcessing(false);
    const raw = running ? await measureOnce('Raw (processing off) — ') : null;
    let proc = null;
    if (raw) {
      await setProcessing(true);
      proc = running ? await measureOnce('Processed (processing on) — ') : null;
    }
    if (!raw || !proc) {
      els.diagPrompt.textContent = 'The comparison was interrupted because the microphone stopped.';
      return;
    }
    showCompare(raw, proc);
    els.diagPrompt.hidden = true;
    setStatus('Comparison finished.', 'ok');
  } finally {
    els.ec.checked = saved.ec;
    els.ns.checked = saved.ns;
    els.agc.checked = saved.agc;
    busy = null;
    await start();   // back to the user's own settings
  }
}

function showCompare(raw, proc) {
  const a = raw.r, b = proc.r;
  const num = (v, unit = 'dB') => (Number.isFinite(v) ? `${v.toFixed(1)} ${unit}` : '—');
  const delta = (x, y, unit = 'dB') =>
    Number.isFinite(x) && Number.isFinite(y) ? `${y - x >= 0 ? '+' : ''}${(y - x).toFixed(1)} ${unit}` : '—';
  const rows = [
    ['Noise floor', num(a.noiseDb), num(b.noiseDb), delta(a.noiseDb, b.noiseDb)],
    ['Speech level', num(a.speechDb), num(b.speechDb), delta(a.speechDb, b.speechDb)],
    ['Signal-to-noise', a.snr === null ? 'n/a' : num(a.snr), b.snr === null ? 'n/a' : num(b.snr),
      a.snr === null || b.snr === null ? '—' : delta(a.snr, b.snr)],
    ['Peak', num(a.peakDb), num(b.peakDb), delta(a.peakDb, b.peakDb)],
    ['Clipped samples', `${a.clipPct.toFixed(3)} %`, `${b.clipPct.toFixed(3)} %`, ''],
    ['Mains hum', humText(a.hum), humText(b.hum), ''],
  ];
  els.cmpTable.replaceChildren();
  const head = els.cmpTable.insertRow();
  for (const t of ['', 'Raw', 'Processed', 'Change']) {
    const th = document.createElement('th');
    th.textContent = t;
    head.append(th);
  }
  for (const row of rows) {
    const tr = els.cmpTable.insertRow();
    row.forEach((t, i) => {
      const td = tr.insertCell();
      td.textContent = t;
      if (i === 0) td.className = 'k';
    });
  }
  for (const [el, m] of [[els.cmpGradeRaw, raw], [els.cmpGradeProc, proc]]) {
    el.textContent = m.verdict.grade;
    el.className = `grade ${m.verdict.cls}`.trim();
  }

  const tips = [];
  if (a.snr !== null && b.snr !== null) {
    const d = b.snr - a.snr;
    if (d >= 3) tips.push(`Processing improved the signal-to-noise ratio by ${d.toFixed(1)} dB.`);
    else if (d <= -3) tips.push(`Processing made the signal-to-noise ratio worse by ${(-d).toFixed(1)} dB — leaving it off is better for this mic.`);
    else tips.push('Processing barely changed the signal-to-noise ratio, so the raw mic is already doing the job.');
  }
  if (Number.isFinite(a.speechDb) && Number.isFinite(b.speechDb) && Math.abs(b.speechDb - a.speechDb) >= 6) {
    tips.push(`Your voice level shifted by ${delta(a.speechDb, b.speechDb)} — auto gain is likely changing the volume on its own.`);
  }
  if (a.hum && !b.hum) tips.push('Noise suppression hides the hum, but it is still in the raw signal. Fix the cause for a clean signal without processing.');
  if (proc.processing.length === 0) {
    tips.push('The system did not apply any processing to the second run, so the two runs match closely. This mic or driver may ignore these settings.');
  }
  if (!tips.length) tips.push('No notable differences.');
  els.cmpTips.replaceChildren();
  for (const t of tips) {
    const li = document.createElement('li');
    li.textContent = t;
    els.cmpTips.append(li);
  }
  els.cmpResult.hidden = false;
  els.copyBtn.hidden = false;

  lastReport = [
    'PriBeatMic quality check — raw vs. processed',
    `Device: ${raw.label}`,
    `Sample rate: ${raw.rate} Hz`,
    `Grade: raw ${raw.verdict.grade} (${raw.verdict.text}), processed ${proc.verdict.grade} (${proc.verdict.text})`,
    ...rows.map(([k, x, y, d]) => `${k}: raw ${x} | processed ${y}${d ? ` | change ${d}` : ''}`),
    'Notes:',
    ...tips.map((t) => `- ${t}`),
  ].join('\n');
}

function showResult(r, verdict, label, rate, processing) {
  const rows = [
    ['Noise floor', fmtDb(r.noiseDb)],
    ['Speech level', fmtDb(r.speechDb)],
    ['Signal-to-noise', r.snr === null ? 'n/a' : `${r.snr.toFixed(1)} dB`],
    ['Peak', fmtDb(r.peakDb)],
    ['Clipped samples', `${r.clipPct.toFixed(3)} %`],
    ['DC offset', r.dc.toFixed(4)],
    ['Mains hum', humText(r.hum)],
  ];
  els.grade.textContent = verdict.grade;
  els.grade.className = `grade ${verdict.cls}`.trim();
  els.gradeText.textContent = verdict.text;
  els.diagStats.replaceChildren();
  fillKv(els.diagStats, rows);
  els.diagTips.replaceChildren();
  for (const t of verdict.tips) {
    const li = document.createElement('li');
    li.textContent = t;
    els.diagTips.append(li);
  }
  els.diagResult.hidden = false;
  els.cmpResult.hidden = true;
  els.copyBtn.hidden = false;

  lastReport = [
    'PriBeatMic quality check',
    `Device: ${label}`,
    `Sample rate: ${rate} Hz`,
    `Processing: ${processing.length ? processing.join(', ') : 'off'}`,
    `Grade: ${verdict.grade} (${verdict.text})`,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    'Notes:',
    ...verdict.tips.map((t) => `- ${t}`),
  ].join('\n');
}

// ---------------------------------------------------------------- speaker test

let outCtx = null;
function playTone(pan) {
  if (!outCtx || outCtx.state === 'closed') outCtx = new AudioContext();
  if (outCtx.state === 'suspended') outCtx.resume();
  const t = outCtx.currentTime;
  const osc = outCtx.createOscillator();
  osc.frequency.value = 440;
  const gain = outCtx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.25, t + 0.03);
  gain.gain.setValueAtTime(0.25, t + 0.9);
  gain.gain.linearRampToValueAtTime(0, t + 1.0);
  const panner = outCtx.createStereoPanner();
  panner.pan.value = pan;
  osc.connect(gain).connect(panner).connect(outCtx.destination);
  osc.start(t);
  osc.stop(t + 1.05);
}

// ---------------------------------------------------------------- wiring

els.toggle.addEventListener('click', () => (running ? stop() : start()));
els.device.addEventListener('change', () => start());
for (const box of [els.ec, els.ns, els.agc]) box.addEventListener('change', () => { if (running) start(); });

function applyMonitor() {
  if (monitorGain) {
    const target = els.monitor.checked ? Number(els.monitorVol.value) : 0;
    monitorGain.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
  }
}
els.monitor.addEventListener('change', applyMonitor);
els.monitorVol.addEventListener('input', applyMonitor);

els.recBtn.addEventListener('click', () => (recording ? finishRecording() : beginRecording()));
els.saveBtn.addEventListener('click', saveRecording);
els.diagBtn.addEventListener('click', runCheck);
els.cmpBtn.addEventListener('click', runCompare);
els.lufsReset.addEventListener('click', resetLoudness);
els.copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(lastReport);
    els.copyBtn.textContent = 'Copied';
  } catch {
    els.copyBtn.textContent = 'Copy failed';
  }
  setTimeout(() => { els.copyBtn.textContent = 'Copy report'; }, 1500);
});
for (const b of document.querySelectorAll('.tone')) {
  b.addEventListener('click', () => playTone(Number(b.dataset.pan)));
}

navigator.mediaDevices.addEventListener('devicechange', async () => {
  const devices = await refreshDevices();
  if (!running && devices.length > 0 && els.status.classList.contains('error')) start();
});

// Used by `npm run selftest` (fake microphone, hidden window).
window.__selftest = async () => {
  const out = { ok: false };
  try {
    for (let i = 0; i < 100 && !running; i++) await sleep(100);
    out.running = running;
    out.status = els.status.textContent;
    if (!running) return out;
    out.sampleRate = ctx.sampleRate;
    out.devices = els.device.options.length;
    out.deviceLabel = stream.getAudioTracks()[0].label;

    const chunks = startCapture();
    await sleep(2500);
    const samples = endCapture(chunks);
    out.blocks = meter.blocks;
    out.maxPeakDb = toDb(meter.maxPeak);
    out.capturedSeconds = samples.length / ctx.sampleRate;
    out.wavBytes = encodeWav(samples, ctx.sampleRate).byteLength;

    analyser.getFloatFrequencyData(freqBuf);
    out.spectrumFinite = freqBuf.some((v) => Number.isFinite(v));
    const lf = loudestFrequency();
    out.loudestHz = lf ? Math.round(lf.hz) : null;

    const half = Math.floor(samples.length / 2);
    const r = analyse(samples.subarray(0, half), samples.subarray(half), ctx.sampleRate);
    out.analysis = { noiseDb: r.noiseDb, speechDb: r.speechDb, peakDb: r.peakDb, clipPct: r.clipPct };
    out.verdict = judge(r, []).grade;
    out.hum = r.hum;
    out.lufs = loudness();

    out.ok = out.blocks > 20 && out.capturedSeconds > 2 && out.wavBytes > 44 && out.maxPeakDb > -60;
  } catch (err) {
    out.error = String(err && err.stack ? err.stack : err);
  }
  return out;
};

renderInfo();
updateButtons();
requestAnimationFrame(frame);
refreshDevices().then(start);
