// Runs on the audio thread. Mixes the input to mono, reports level statistics
// for every block of 2048 samples, and (while recording) hands the raw samples
// back to the page.
// ITU-R BS.1770 K-weighting: a high-shelf (head response) followed by a
// 38 Hz high-pass, as two biquads whose coefficients adapt to the sample rate.
function kWeighting(fs) {
  const shelf = (() => {
    const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    const K = Math.tan(Math.PI * f0 / fs);
    const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K / Q + K * K;
    return {
      b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0],
      a: [2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0],
    };
  })();
  const hp = (() => {
    const f0 = 38.13547087602444, Q = 0.5003270373238773;
    const K = Math.tan(Math.PI * f0 / fs);
    const a0 = 1 + K / Q + K * K;
    return { b: [1, -2, 1], a: [2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0] };
  })();
  let s1 = 0, s2 = 0, h1 = 0, h2 = 0;   // transposed direct form II states
  return (x) => {
    const y = shelf.b[0] * x + s1;
    s1 = shelf.b[1] * x - shelf.a[0] * y + s2;
    s2 = shelf.b[2] * x - shelf.a[1] * y;
    const z = hp.b[0] * y + h1;
    h1 = hp.b[1] * y - hp.a[0] * z + h2;
    h2 = hp.b[2] * y - hp.a[1] * z;
    return z;
  };
}

class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = 2048;
    this.buf = new Float32Array(this.size);
    this.n = 0;
    this.rec = false;
    this.kw = kWeighting(sampleRate);
    this.kSum = 0;
    this.port.onmessage = (e) => {
      if (e.data && typeof e.data.rec === 'boolean') this.rec = e.data.rec;
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const chs = input.length;
    const len = input[0].length;
    for (let i = 0; i < len; i++) {
      let s = 0;
      for (let c = 0; c < chs; c++) s += input[c][i];
      const m = s / chs;
      const k = this.kw(m);
      this.kSum += k * k;
      this.buf[this.n++] = m;
      if (this.n === this.size) this.flush();
    }
    return true;
  }

  flush() {
    const buf = this.buf;
    let sum = 0;
    let peak = 0;
    let clipped = 0;
    for (let i = 0; i < buf.length; i++) {
      const a = Math.abs(buf[i]);
      sum += a * a;
      if (a > peak) peak = a;
      if (a >= 0.999) clipped++;
    }
    const msg = { rms: Math.sqrt(sum / buf.length), peak, clipped, kms: this.kSum / buf.length };
    this.kSum = 0;
    if (this.rec) {
      const copy = buf.slice();
      msg.samples = copy;
      this.port.postMessage(msg, [copy.buffer]);
    } else {
      this.port.postMessage(msg);
    }
    this.n = 0;
  }
}

registerProcessor('capture-processor', CaptureProcessor);
