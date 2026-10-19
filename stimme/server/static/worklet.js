// AudioWorklet: Mikrofon -> 16 kHz Mono PCM16 (Blöcke à 100 ms) plus Pegelmeldungen.
// Resampling per gefenstertem Sinc (Tiefpass bei der neuen Nyquist-Frequenz), unabhängig von der Rate des AudioContext.
class Pcm16kProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.target = o.targetRate || 16000;
    this.ratio = sampleRate / this.target; // Eingangs-Samples pro Ausgangs-Sample
    const fc = Math.min(1, 1 / this.ratio);
    this.half = Math.ceil(8 / fc); // 8 Nulldurchgänge je Seite
    this.res = 512; // Phasen pro Eingangs-Sample in der Kerntabelle
    const size = 2 * this.half * this.res + 1;
    this.kernel = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const x = (i / this.res) - this.half; // -half .. +half
      const a = Math.PI * fc * x;
      const sinc = Math.abs(a) < 1e-9 ? 1 : Math.sin(a) / a;
      const w = 0.42 + 0.5 * Math.cos(Math.PI * x / this.half) + 0.08 * Math.cos(2 * Math.PI * x / this.half); // Blackman
      this.kernel[i] = fc * sinc * w;
    }
    this.buf = new Float32Array(2 * this.half + 8192);
    this.len = 0;
    this.t = 0; // nächste Ausgabeposition (Eingangs-Samples, relativ zu buf[0])
    this.block = Math.round(this.target * 0.1);
    this.out = new Int16Array(this.block);
    this.outPos = 0;
    this.lvlSum = 0; this.lvlN = 0; this.lvlPeak = 0;
    this.lvlEvery = Math.round(sampleRate * 0.05);
    this.port.onmessage = (e) => {
      if (e.data && e.data.type === 'flush') this.flush();
    };
  }

  flush() {
    if (this.outPos > 0) {
      const part = this.out.slice(0, this.outPos);
      this.port.postMessage({ type: 'pcm', buffer: part.buffer }, [part.buffer]);
      this.outPos = 0;
    }
  }

  process(inputs) {
    const chans = inputs[0];
    if (!chans || chans.length === 0 || chans[0].length === 0) return true;
    const n = chans[0].length;
    let x = chans[0];
    if (chans.length > 1) {
      if (!this.mono || this.mono.length !== n) this.mono = new Float32Array(n);
      for (let i = 0; i < n; i++) { let m = 0; for (let c = 0; c < chans.length; c++) m += chans[c][i]; this.mono[i] = m / chans.length; }
      x = this.mono;
    }
    let s = 0, p = 0;
    for (let i = 0; i < n; i++) { const v = x[i]; s += v * v; const a = v < 0 ? -v : v; if (a > p) p = a; }
    this.lvlSum += s; this.lvlN += n; if (p > this.lvlPeak) this.lvlPeak = p;
    if (this.lvlN >= this.lvlEvery) {
      this.port.postMessage({ type: 'level', rms: Math.sqrt(this.lvlSum / this.lvlN), peak: this.lvlPeak });
      this.lvlSum = 0; this.lvlN = 0; this.lvlPeak = 0;
    }

    if (this.len + n > this.buf.length) { this.len = 0; this.t = 0; } // Schutz, sollte nicht vorkommen
    this.buf.set(x.subarray(0, n), this.len);
    this.len += n;

    const half = this.half, res = this.res, k = this.kernel, buf = this.buf;
    while (Math.floor(this.t) + half < this.len) {
      const ti = Math.floor(this.t);
      let acc = 0;
      const lo = Math.max(ti - half + 1, 0);
      for (let i = lo; i <= ti + half; i++) {
        const idx = Math.round((i - this.t + half) * res);
        if (idx >= 0 && idx < k.length) acc += buf[i] * k[idx];
      }
      let v = Math.round(acc * 32767);
      this.out[this.outPos++] = v > 32767 ? 32767 : v < -32768 ? -32768 : v;
      if (this.outPos === this.block) {
        this.port.postMessage({ type: 'pcm', buffer: this.out.buffer }, [this.out.buffer]);
        this.out = new Int16Array(this.block);
        this.outPos = 0;
      }
      this.t += this.ratio;
    }
    const drop = Math.max(0, Math.floor(this.t) - half);
    if (drop > 0) {
      buf.copyWithin(0, drop, this.len);
      this.len -= drop;
      this.t -= drop;
    }
    return true;
  }
}
registerProcessor('pcm16k', Pcm16kProcessor);
