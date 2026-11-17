// Runs on the audio thread. Mixes the input to mono, reports level statistics
// for every block of 2048 samples, and (while recording) hands the raw samples
// back to the page.
class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = 2048;
    this.buf = new Float32Array(this.size);
    this.n = 0;
    this.rec = false;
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
      this.buf[this.n++] = s / chs;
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
    const msg = { rms: Math.sqrt(sum / buf.length), peak, clipped };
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
