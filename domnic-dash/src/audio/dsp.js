// JS-DSP (synchron): Zufall, Rausch-/Hall-Impulse, Biquad, Synth-Drum-Kit (Oszillator + Rauschen).
// Erzeugt AudioBuffer direkt (kein Warten auf OfflineAudioContext) – wird für Musik-Drums,
// Rauschquellen und den Hall genutzt. Puffer sind kontextunabhängig und werden je Samplerate gecacht.

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Biquad {
  constructor(type, f, q, sr, gainDb = 0) {
    const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else { // high shelf
      const A = Math.pow(10, gainDb / 40), sq = 2 * Math.sqrt(A) * al;
      b0 = A * ((A + 1) + (A - 1) * cs + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - sq);
      a0 = (A + 1) - (A - 1) * cs + sq; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - sq;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

function makeBuffer(ctx, channels, length, sr) {
  try { return new AudioBuffer({ numberOfChannels: channels, length, sampleRate: sr }); }
  catch { return ctx.createBuffer(channels, length, sr); }
}

// ---------- Rauschen ----------
const noiseCache = new Map();
/** 2 s weißes Rauschen (mono), als Loop nutzbar. */
export function getNoiseBuffer(ctx) {
  const sr = ctx.sampleRate;
  if (noiseCache.has(sr)) return noiseCache.get(sr);
  const len = Math.floor(sr * 2);
  const buf = makeBuffer(ctx, 1, len, sr);
  const d = buf.getChannelData(0), r = mulberry32(1234);
  for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
  noiseCache.set(sr, buf);
  return buf;
}

// ---------- Hall-Impuls ----------
const verbCache = new Map();
/** Stereo-Hallimpuls: exponentiell abklingendes Rauschen, Ausklang zunehmend dunkler, leicht dekorreliert. */
export function getReverbBuffer(ctx, dur = 2.2, bright = 0.6) {
  const sr = ctx.sampleRate, key = `${sr}|${dur}|${bright}`;
  if (verbCache.has(key)) return verbCache.get(key);
  const len = Math.floor(sr * dur), pre = Math.floor(sr * 0.012);
  const buf = makeBuffer(ctx, 2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch), r = mulberry32(77 + ch * 991);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      if (i < pre) { d[i] = 0; continue; }
      const t = (i - pre) / sr, x = t / dur;
      const env = Math.exp(-6.2 * x) * (1 - x) * Math.min(1, t / 0.006);
      const k = bright * (1 - 0.85 * x) + 0.05; // Tiefpass schließt sich mit der Zeit
      lp += k * (r() * 2 - 1 - lp);
      d[i] = lp * env;
    }
  }
  verbCache.set(key, buf);
  return buf;
}

// ---------- Synth-Drum-Kit ----------
export const KIT_DEFAULT = {
  kick: { f0: 150, f1: 48, pd: 0.035, decay: 0.32, click: 0.35, drive: 0 },
  snare: { tone: 190, toneDecay: 0.07, noise: 0.16, hp: 1400, mix: 0.75, drive: 0 },
  clap: { bp: 1250, decay: 0.16 },
  hat: { decay: 0.045, bright: 1 },
  ohat: { decay: 0.28, bright: 1 },
  crash: { decay: 1.3 },
  tom: { f: 130 },
  perc: { type: 'rim', f: 1700, decay: 0.05 },
  shaker: { decay: 0.06 },
};

function normalize(d, target = 0.98) {
  let pk = 0;
  for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; }
  if (pk > 0) { const k = target / pk; for (let i = 0; i < d.length; i++) d[i] *= k; }
}
function fadeTail(d, sr, ms = 6) {
  const n = Math.min(d.length, Math.floor((sr * ms) / 1000));
  for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n;
}

const METAL = [263, 400, 421, 474, 587, 845];
function metal(t, mult) { // 808-artiges Metall-Gemisch aus Rechteckwellen
  let s = 0;
  for (let k = 0; k < 6; k++) s += ((t * METAL[k] * mult * 2.3) % 1) < 0.5 ? 1 : -1;
  return s / 6;
}

const kitCache = new Map();
export function getKit(ctx, kitDef = {}) {
  const sr = ctx.sampleRate;
  const P = {};
  for (const k of Object.keys(KIT_DEFAULT)) P[k] = { ...KIT_DEFAULT[k], ...(kitDef[k] || {}) };
  const key = sr + JSON.stringify(P);
  if (kitCache.has(key)) return kitCache.get(key);
  const r = mulberry32(42);
  const mk = (dur, fn, post) => {
    const len = Math.max(32, Math.floor(sr * dur));
    const buf = makeBuffer(ctx, 1, len, sr);
    const d = buf.getChannelData(0);
    fn(d, len);
    if (post !== false) normalize(d, 0.98);
    fadeTail(d, sr);
    return buf;
  };
  const kit = {};

  // Kick: Sinus mit Tonhöhen-Abfall + Klick, optional Sättigung
  { const p = P.kick;
    kit.kick = mk(p.decay * 4.5 + 0.03, (d, len) => {
      let ph = 0; const hp = new Biquad('hp', 2500, 0.7, sr);
      const dr = 1 + p.drive * 5, nrm = Math.tanh(dr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const f = p.f1 + (p.f0 - p.f1) * Math.exp(-t / p.pd);
        ph += (2 * Math.PI * f) / sr;
        const amp = Math.min(1, t / 0.0015) * Math.exp(-Math.max(0, t - 0.015) / p.decay);
        let s = Math.sin(ph) * amp;
        s += hp.run(r() * 2 - 1) * Math.exp(-t / 0.004) * p.click;
        d[i] = p.drive > 0 ? Math.tanh(s * dr) / nrm : s;
      }
    }); }

  // Snare: zwei Tonkomponenten + gefiltertes Rauschen
  { const p = P.snare;
    kit.snare = mk(Math.max(p.noise, p.toneDecay) * 4.5 + 0.02, (d, len) => {
      let ph1 = 0, ph2 = 0;
      const hp = new Biquad('hp', p.hp, 0.7, sr), lp = new Biquad('lp', 9500, 0.7, sr);
      const dr = 1 + p.drive * 4, nrm = Math.tanh(dr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const f = p.tone * (1 + 0.35 * Math.exp(-t / 0.012));
        ph1 += (2 * Math.PI * f) / sr; ph2 += (2 * Math.PI * f * 1.62) / sr;
        const tone = (Math.sin(ph1) + 0.45 * Math.sin(ph2)) * Math.exp(-t / p.toneDecay);
        const nz = lp.run(hp.run(r() * 2 - 1)) * Math.exp(-t / p.noise) * Math.min(1, t / 0.001);
        const s = tone * (1 - p.mix * 0.5) + nz * p.mix * 1.6;
        d[i] = p.drive > 0 ? Math.tanh(s * dr) / nrm : s;
      }
    }); }

  // Clap: drei kurze Rauschstöße + Ausklang, Bandpass
  { const p = P.clap;
    kit.clap = mk(p.decay * 4 + 0.05, (d, len) => {
      const bp = new Biquad('bp', p.bp, 1.1, sr), bp2 = new Biquad('bp', p.bp * 2.1, 1.5, sr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        let e = 0;
        for (let k = 0; k < 3; k++) { const tk = t - k * 0.0105; if (tk >= 0) e += Math.exp(-tk / 0.0045); }
        if (t > 0.031) e += 0.75 * Math.exp(-(t - 0.031) / p.decay);
        const n = r() * 2 - 1;
        d[i] = (bp.run(n) + 0.4 * bp2.run(n)) * Math.min(e, 1.4);
      }
    }); }

  // Hi-Hats: Metall-Gemisch + Rauschen, Hochpass
  const hatGen = (p) => (d, len) => {
    const hp = new Biquad('hp', 7200 * Math.min(1.25, p.bright), 0.8, sr), hp2 = new Biquad('hp', 6000, 0.7, sr);
    const bp = new Biquad('bp', 10500 * Math.min(1.2, p.bright), 0.9, sr);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const s = metal(t, p.bright) * 0.55 + (r() * 2 - 1) * 0.7;
      d[i] = (hp.run(bp.run(s)) * 1.3 + hp2.run(r() * 2 - 1) * 0.25) * Math.exp(-t / p.decay) * Math.min(1, t / 0.0008);
    }
  };
  kit.hat = mk(P.hat.decay * 5 + 0.01, hatGen(P.hat));
  kit.ohat = mk(P.ohat.decay * 4.5 + 0.01, hatGen(P.ohat));

  // Becken
  { const p = P.crash;
    kit.crash = mk(p.decay * 3.2, (d, len) => {
      const hp = new Biquad('hp', 4200, 0.6, sr), lp = new Biquad('lp', 12000, 0.6, sr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const s = (r() * 2 - 1) * 0.8 + metal(t, 1.37) * 0.5 + metal(t * 1.13, 0.71) * 0.3;
        d[i] = lp.run(hp.run(s)) * Math.exp(-t / p.decay) * Math.min(1, t / 0.004);
      }
    }); }

  // Tom (Tonhöhe per playbackRate variiert)
  { const p = P.tom;
    kit.tom = mk(0.5, (d, len) => {
      let ph = 0; const lp = new Biquad('lp', 3000, 0.7, sr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const f = p.f * (0.72 + 0.5 * Math.exp(-t / 0.05));
        ph += (2 * Math.PI * f) / sr;
        d[i] = (Math.sin(ph) * 0.95 + lp.run(r() * 2 - 1) * 0.25 * Math.exp(-t / 0.02)) * Math.exp(-t / 0.2) * Math.min(1, t / 0.001);
      }
    }); }

  // Perkussion
  { const p = P.perc;
    kit.perc = mk(p.type === 'clang' ? 0.7 : p.type === 'conga' ? 0.5 : 0.25, (d, len) => {
      let ph = 0, ph2 = 0;
      const bp = new Biquad('bp', p.f * 1.2, 2, sr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        let s = 0;
        if (p.type === 'rim') {
          ph += (2 * Math.PI * p.f) / sr;
          s = Math.sin(ph) * Math.exp(-t / p.decay * 0.6) + bp.run(r() * 2 - 1) * Math.exp(-t / 0.008) * 0.8;
        } else if (p.type === 'conga') {
          const f = p.f * (1 + 0.25 * Math.exp(-t / 0.01));
          ph += (2 * Math.PI * f) / sr;
          s = Math.sin(ph) * Math.exp(-t / p.decay) + bp.run(r() * 2 - 1) * Math.exp(-t / 0.004) * 0.6;
        } else { // clang: inharmonische FM (Amboss/Metall)
          ph2 += (2 * Math.PI * p.f * 1.47) / sr;
          const idx = 5 * Math.exp(-t / 0.04) + 1.2;
          ph += (2 * Math.PI * p.f) / sr;
          s = Math.tanh(1.8 * Math.sin(ph + idx * Math.sin(ph2))) * Math.exp(-t / p.decay);
        }
        d[i] = s * Math.min(1, t / 0.0006);
      }
    }); }

  // Shaker
  { const p = P.shaker;
    kit.shaker = mk(p.decay * 4 + 0.03, (d, len) => {
      const bp = new Biquad('bp', 6500, 0.9, sr), hp = new Biquad('hp', 3500, 0.7, sr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const e = t < 0.012 ? t / 0.012 : Math.exp(-(t - 0.012) / p.decay);
        d[i] = hp.run(bp.run(r() * 2 - 1)) * e;
      }
    }); }

  kitCache.set(key, kit);
  return kit;
}

// ---------- Kennlinien ----------
const curveCache = new Map();
export function driveCurve(amount) {
  const key = Math.round(amount * 100);
  if (curveCache.has(key)) return curveCache.get(key);
  const n = 1024, c = new Float32Array(n), k = 1 + amount * 6, nrm = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * k) / nrm; }
  curveCache.set(key, c);
  return c;
}
