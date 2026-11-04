// Instrumente für die Musik: monophone Synth-Stimmen und ein Pad – beide mit DAUERHAFT laufenden
// Oszillatoren, deren Tonhöhe/Hüllkurven pro Note nur per Automation gesetzt werden (keine
// Node-Erzeugung pro Note → sehr CPU-sparsam, klickfrei, natürliches Legato/Portamento).
import { mtof } from './theory.js';
import { driveCurve } from './dsp.js';

const waveCache = new WeakMap();
export function oscType(ctx, osc, type) {
  if (type === 'pulse25' || type === 'pulse12') {
    let m = waveCache.get(ctx);
    if (!m) { m = {}; waveCache.set(ctx, m); }
    if (!m[type]) {
      const duty = type === 'pulse25' ? 0.25 : 0.125, N = 48;
      const re = new Float32Array(N), im = new Float32Array(N);
      for (let k = 1; k < N; k++) { re[k] = (2 / (k * Math.PI)) * Math.sin(2 * k * Math.PI * duty); im[k] = (2 / (k * Math.PI)) * (1 - Math.cos(2 * k * Math.PI * duty)); }
      m[type] = ctx.createPeriodicWave(re, im);
    }
    osc.setPeriodicWave(m[type]);
  } else osc.type = type;
}

const tc = (x) => Math.max(0.0008, x);

// ------------------------------------------------------------------ Presets
// osc: [[welle, detune(cent), pegel], ...]  fm: { ratio, idx, idxS, idxD }  (Modulator auf osc[0])
// cut/q/env/fd/kt: Tiefpass (Grenzfrequenz, Resonanz, Hüllkurven-Hub ×, Abklingzeit, Keytracking)
// a/d/s/r: Lautstärke-Hüllkurve, vib: { rate, depth(cent), delay }, glide (s), drive, gain, send: { delay, verb }
export const VOICES = {
  // Leads
  bellLead: { osc: [['sine', 0, 1]], fm: { ratio: 2, idx: 1.3, idxS: 0.25, idxD: 0.22 }, cut: 6000, a: 0.004, d: 0.7, s: 0.35, r: 0.25, vib: { rate: 5, depth: 6, delay: 0.25 }, gain: 0.30, send: { delay: 0.22, verb: 0.25 } },
  steel: { osc: [['sine', 0, 1], ['sine', 1200, 0.22]], fm: { ratio: 2, idx: 2.2, idxS: 0.15, idxD: 0.07 }, cut: 7000, a: 0.002, d: 0.42, s: 0.12, r: 0.15, retrig: true, gain: 0.26, send: { delay: 0.18, verb: 0.2 } },
  glass: { osc: [['triangle', 0, 0.75], ['sine', 1200, 0.22]], cut: 5000, a: 0.012, d: 0.5, s: 0.6, r: 0.3, vib: { rate: 5.5, depth: 10, delay: 0.2 }, glide: 0.05, gain: 0.30, send: { delay: 0.3, verb: 0.35 } },
  sawLead: { osc: [['sawtooth', -7, 0.5], ['sawtooth', 7, 0.5], ['square', -1200, 0.22]], cut: 2400, q: 1.6, env: 1.2, fd: 0.25, kt: 0.5, a: 0.006, d: 0.3, s: 0.75, r: 0.12, vib: { rate: 5.2, depth: 12, delay: 0.18 }, glide: 0.06, gain: 0.19, send: { delay: 0.25, verb: 0.22 } },
  squareLead: { osc: [['square', 0, 0.55], ['sawtooth', 6, 0.3]], cut: 2000, q: 2.5, env: 1.6, fd: 0.15, kt: 0.4, a: 0.003, d: 0.2, s: 0.7, r: 0.08, glide: 0.04, drive: 0.35, gain: 0.17, send: { delay: 0.18, verb: 0.15 } },
  flute: { osc: [['triangle', 0, 0.8], ['sine', 0, 0.35]], cut: 3800, a: 0.06, d: 0.3, s: 0.85, r: 0.2, vib: { rate: 4.8, depth: 14, delay: 0.15 }, glide: 0.08, gain: 0.33, send: { delay: 0.3, verb: 0.4 } },
  pulseLead: { osc: [['pulse25', 0, 0.6], ['pulse25', 9, 0.4]], cut: 3400, q: 1, env: 0.8, fd: 0.2, kt: 0.3, a: 0.004, d: 0.25, s: 0.6, r: 0.15, vib: { rate: 5.5, depth: 8, delay: 0.2 }, glide: 0.04, gain: 0.21, send: { delay: 0.28, verb: 0.25 } },
  brassLead: { osc: [['sawtooth', -5, 0.5], ['sawtooth', 5, 0.5]], cut: 1300, q: 1.4, env: 2.2, fd: 0.35, kt: 0.5, a: 0.02, d: 0.4, s: 0.8, r: 0.15, vib: { rate: 5, depth: 10, delay: 0.25 }, glide: 0.05, gain: 0.19, send: { delay: 0.15, verb: 0.25 } },
  vibes: { osc: [['sine', 0, 1]], fm: { ratio: 4, idx: 0.9, idxS: 0.0, idxD: 0.12 }, cut: 6000, a: 0.003, d: 1.1, s: 0, r: 0.5, retrig: true, vib: { rate: 5.5, depth: 4, delay: 0.05 }, gain: 0.34, send: { delay: 0.2, verb: 0.35 } },
  // Gegenstimmen / Arps
  bell: { osc: [['sine', 0, 1]], fm: { ratio: 3.5, idx: 1.8, idxS: 0.05, idxD: 0.18 }, cut: 7000, a: 0.002, d: 0.8, s: 0, r: 0.4, retrig: true, gain: 0.16, send: { delay: 0.3, verb: 0.35 } },
  marimba: { osc: [['sine', 0, 1]], fm: { ratio: 4, idx: 0.9, idxS: 0, idxD: 0.025 }, cut: 6000, a: 0.002, d: 0.28, s: 0, r: 0.1, retrig: true, gain: 0.24, send: { delay: 0.15, verb: 0.15 } },
  crystalBell: { osc: [['sine', 0, 1]], fm: { ratio: 2.76, idx: 1.5, idxS: 0.05, idxD: 0.12 }, cut: 7000, a: 0.002, d: 0.45, s: 0, r: 0.2, retrig: true, gain: 0.15, send: { delay: 0.35, verb: 0.35 } },
  synthArp: { osc: [['sawtooth', 0, 0.6], ['square', 7, 0.3]], cut: 1500, q: 4, env: 2.6, fd: 0.08, kt: 0.3, a: 0.002, d: 0.18, s: 0.1, r: 0.05, retrig: true, gain: 0.14, send: { delay: 0.32, verb: 0.15 } },
  metalPluck: { osc: [['sine', 0, 1]], fm: { ratio: 1.41, idx: 2.6, idxS: 0.2, idxD: 0.05 }, cut: 5000, a: 0.001, d: 0.16, s: 0, r: 0.05, retrig: true, gain: 0.15, send: { delay: 0.25, verb: 0.1 } },
  harp: { osc: [['triangle', 0, 1], ['sine', 1200, 0.15]], cut: 5000, a: 0.002, d: 0.5, s: 0, r: 0.15, retrig: true, gain: 0.2, send: { delay: 0.25, verb: 0.3 } },
  iceBell: { osc: [['sine', 0, 1]], fm: { ratio: 3, idx: 1.1, idxS: 0, idxD: 0.09 }, cut: 8000, a: 0.001, d: 0.35, s: 0, r: 0.12, retrig: true, gain: 0.13, send: { delay: 0.35, verb: 0.3 } },
  bossArp: { osc: [['square', 0, 0.5], ['sawtooth', -5, 0.3]], cut: 2200, q: 2, env: 1.5, fd: 0.06, kt: 0.3, a: 0.001, d: 0.12, s: 0.05, r: 0.04, retrig: true, gain: 0.12, send: { delay: 0.2, verb: 0.15 } },
  sparkle: { osc: [['square', 0, 0.35], ['sine', 1200, 0.35]], cut: 6500, a: 0.001, d: 0.1, s: 0, r: 0.05, retrig: true, gain: 0.15, send: { delay: 0.35, verb: 0.2 } },
  // Bässe
  roundBass: { osc: [['triangle', 0, 0.8], ['sine', 0, 0.6]], cut: 1100, a: 0.005, d: 0.3, s: 0.7, r: 0.06, retrig: true, gain: 0.5 },
  popBass: { osc: [['square', 0, 0.45], ['sine', 0, 0.7]], cut: 800, q: 2, env: 1.6, fd: 0.1, a: 0.002, d: 0.2, s: 0.5, r: 0.05, retrig: true, gain: 0.45 },
  subBass: { osc: [['sine', 0, 1], ['triangle', 0, 0.3]], cut: 600, a: 0.012, d: 0.5, s: 0.9, r: 0.1, glide: 0.06, gain: 0.55 },
  sawBass: { osc: [['sawtooth', 0, 0.55], ['sawtooth', 8, 0.4], ['sine', -1200, 0.35]], cut: 420, q: 3, env: 3.6, fd: 0.12, a: 0.002, d: 0.2, s: 0.6, r: 0.04, retrig: true, gain: 0.4 },
  distBass: { osc: [['sawtooth', 0, 0.6], ['square', -1200, 0.4]], drive: 0.6, cut: 750, q: 2, env: 2.2, fd: 0.08, a: 0.001, d: 0.15, s: 0.6, r: 0.03, retrig: true, gain: 0.32 },
  sineBass: { osc: [['sine', 0, 1], ['triangle', 0, 0.25]], cut: 800, a: 0.02, d: 0.4, s: 0.8, r: 0.15, glide: 0.05, gain: 0.55 },
  pluckBass: { osc: [['square', 0, 0.5], ['sawtooth', 0, 0.3]], cut: 600, q: 2, env: 2.2, fd: 0.1, a: 0.002, d: 0.18, s: 0.4, r: 0.04, retrig: true, gain: 0.42 },
  bossBass: { osc: [['sawtooth', 0, 0.55], ['sawtooth', -10, 0.4], ['sine', -1200, 0.45]], drive: 0.35, cut: 620, q: 2.5, env: 2.6, fd: 0.09, a: 0.001, d: 0.12, s: 0.6, r: 0.03, retrig: true, gain: 0.36 },
  softBass: { osc: [['sine', 0, 1], ['triangle', 0, 0.3]], cut: 700, a: 0.012, d: 0.6, s: 0.6, r: 0.15, gain: 0.55 },
};

export const PADS = {
  warmPad: { wave: 'sawtooth', wave2: 'triangle', det: 8, cut: 1300, q: 0.7, lfoRate: 0.13, lfoDepth: 500, attack: 0.5, gain: 0.07, verb: 0.35 },
  pluckPad: { wave: 'sawtooth', det: 10, cut: 2600, q: 1, attack: 0.02, gate: { len: 1.6, depth: 1, decay: 0.07 }, gain: 0.1, verb: 0.25 },
  darkPad: { wave: 'sawtooth', det: 12, cut: 850, q: 1, lfoRate: 0.08, lfoDepth: 800, attack: 1.0, gain: 0.085, verb: 0.45 },
  bigPad: { wave: 'sawtooth', det: 14, cut: 1800, q: 0.8, lfoRate: 0.1, lfoDepth: 400, attack: 0.3, gain: 0.07, verb: 0.35 },
  ironPad: { wave: 'square', wave2: 'sawtooth', det: 6, cut: 900, q: 2, attack: 0.01, gate: { len: 2, depth: 1, decay: 0.09 }, gain: 0.075, verb: 0.2 },
  airPad: { wave: 'triangle', wave2: 'sawtooth', det: 6, cut: 1700, q: 0.7, lfoRate: 0.1, lfoDepth: 700, attack: 0.7, gain: 0.09, verb: 0.45 },
  icePad: { wave: 'triangle', wave2: 'sawtooth', det: 7, cut: 2600, q: 0.8, lfoRate: 0.17, lfoDepth: 500, attack: 0.4, gain: 0.08, verb: 0.4 },
  brassPad: { wave: 'sawtooth', det: 9, cut: 1500, q: 1.2, attack: 0.015, gate: { len: 4, depth: 1, decay: 0.22 }, gain: 0.1, verb: 0.3 },
  keys: { wave: 'triangle', wave2: 'sine', det: 4, cut: 2400, q: 0.7, attack: 0.01, gate: { len: 3, depth: 0.85, decay: 0.28 }, gain: 0.13, verb: 0.3 },
};

// ------------------------------------------------------------------ Mono-Stimme
export class MonoVoice {
  constructor(ctx, dest, preset, sends = null) {
    const p = (this.p = { q: 0.7, env: 0, fd: 0.2, kt: 0, a: 0.005, d: 0.3, s: 0.7, r: 0.1, glide: 0.05, gate: 0.92, ...preset });
    this.ctx = ctx;
    this.bright = 1;
    this.lastMidi = null;
    this.out = ctx.createGain(); this.out.gain.value = p.gain;
    this.amp = ctx.createGain(); this.amp.gain.value = 0;
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass';
    this.filter.frequency.value = p.cut; this.filter.Q.value = p.q;
    const mix = ctx.createGain(); mix.gain.value = 1;
    let head = mix;
    if (p.drive) {
      const ws = ctx.createWaveShaper(); ws.curve = driveCurve(p.drive); ws.oversample = '2x';
      mix.connect(ws); head = ws;
    }
    head.connect(this.filter); this.filter.connect(this.amp); this.amp.connect(this.out); this.out.connect(dest);
    if (sends) {
      if (p.send?.delay && sends.delay) { const g = ctx.createGain(); g.gain.value = p.send.delay; this.out.connect(g); g.connect(sends.delay); }
      if (p.send?.verb && sends.verb) { const g = ctx.createGain(); g.gain.value = p.send.verb; this.out.connect(g); g.connect(sends.verb); }
    }
    this.oscs = p.osc.map(([type, det, lvl]) => {
      const o = ctx.createOscillator(); oscType(ctx, o, type); o.detune.value = det;
      const g = ctx.createGain(); g.gain.value = lvl;
      o.connect(g); g.connect(mix);
      return o;
    });
    if (p.fm) {
      this.mod = ctx.createOscillator(); this.mod.type = 'sine';
      this.modGain = ctx.createGain(); this.modGain.gain.value = 0;
      this.mod.connect(this.modGain); this.modGain.connect(this.oscs[0].frequency);
    }
    if (p.vib) {
      this.lfo = ctx.createOscillator(); this.lfo.frequency.value = p.vib.rate;
      this.vibGain = ctx.createGain(); this.vibGain.gain.value = 0;
      this.lfo.connect(this.vibGain);
      for (const o of this.oscs) this.vibGain.connect(o.detune);
    }
  }
  start(t) {
    for (const o of this.oscs) o.start(t);
    this.mod?.start(t); this.lfo?.start(t);
  }
  stop(t) {
    for (const o of this.oscs) o.stop(t);
    try { this.mod?.stop(t); this.lfo?.stop(t); } catch { /* bereits gestoppt */ }
  }
  disconnect() { try { this.out.disconnect(); } catch { /* */ } }

  /** Note: t Start, dur Sekunden, vel 0..1.3, glide = Portamento vom vorigen Ton, tie = nächster Ton gebunden. */
  note(t, midi, dur, vel = 1, glide = false, tie = false) {
    const p = this.p, f = mtof(midi);
    const doGlide = glide && this.lastMidi !== null;
    for (const o of this.oscs) {
      if (doGlide) o.frequency.setTargetAtTime(f, t, tc(p.glide / 3));
      else o.frequency.setValueAtTime(f, t);
    }
    if (this.mod) {
      const fm = f * p.fm.ratio;
      if (doGlide) this.mod.frequency.setTargetAtTime(fm, t, tc(p.glide / 3)); else this.mod.frequency.setValueAtTime(fm, t);
      if (!doGlide) {
        this.modGain.gain.setTargetAtTime(p.fm.idx * fm * Math.min(1.2, vel), t, 0.0015);
        this.modGain.gain.setTargetAtTime(p.fm.idxS * fm, t + 0.004, tc(p.fm.idxD / 3));
      }
    }
    // Filter (Helligkeit folgt Intensität + Keytracking)
    const kt = Math.pow(f / 261.6, p.kt);
    const cut = Math.min(17000, p.cut * this.bright * kt);
    const fq = this.filter.frequency;
    if (p.env > 0 && !doGlide) {
      fq.setTargetAtTime(Math.min(18000, cut * (1 + p.env * vel)), t, 0.0015);
      fq.setTargetAtTime(cut, t + 0.004, tc(p.fd / 3));
    } else fq.setTargetAtTime(cut, t, 0.01);
    // Lautstärke
    const g = this.amp.gain, peak = vel;
    const a = Math.min(p.a, dur * 0.4);
    if (doGlide) {
      g.setTargetAtTime(peak * Math.max(p.s, 0.6), t, 0.02);
    } else {
      if (p.retrig && t > 0.005) g.setTargetAtTime(0, t - 0.003, 0.0007);
      g.setTargetAtTime(peak, t, tc(a / 3));
      g.setTargetAtTime(peak * p.s, t + a, tc(p.d / 3));
    }
    if (this.vibGain) {
      const vg = this.vibGain.gain;
      vg.setTargetAtTime(0, t, 0.01);
      if (dur > p.vib.delay + 0.1) vg.setTargetAtTime(p.vib.depth, t + p.vib.delay, 0.12);
    }
    if (!tie) g.setTargetAtTime(0, t + Math.max(Math.min(dur * p.gate, dur - 0.006), 0.01), tc(p.r / 3));
    this.lastMidi = midi;
  }
  silence(t) { this.amp.gain.setTargetAtTime(0, t, 0.02); this.lastMidi = null; }
}

// ------------------------------------------------------------------ Pad (4 Stimmen, dauerhaft)
export class PadSynth {
  constructor(ctx, dest, preset, sends = null, voices = 4) {
    const p = (this.p = { q: 0.7, attack: 0.3, ...preset });
    this.ctx = ctx;
    this.bright = 1;
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass';
    this.filter.frequency.value = p.cut; this.filter.Q.value = p.q;
    this.gate = ctx.createGain(); this.gate.gain.value = p.gate ? 0 : 1;
    this.duck = ctx.createGain(); this.duck.gain.value = 1;
    this.out = ctx.createGain(); this.out.gain.value = p.gain;
    this.filter.connect(this.gate); this.gate.connect(this.duck); this.duck.connect(this.out); this.out.connect(dest);
    if (sends?.verb && p.verb) { const g = ctx.createGain(); g.gain.value = p.verb; this.out.connect(g); g.connect(sends.verb); }
    this.oscs = [];
    this.vgs = [];
    for (let i = 0; i < voices; i++) {
      const vg = ctx.createGain(); vg.gain.value = 0; vg.connect(this.filter);
      for (const [type, det] of [[p.wave, p.det], [p.wave2 || p.wave, -p.det]]) {
        const o = ctx.createOscillator(); oscType(ctx, o, type); o.detune.value = det + (i % 2 ? 3 : -3);
        o.frequency.value = 220; o.connect(vg); this.oscs.push(o);
      }
      this.vgs.push(vg);
    }
    if (p.lfoRate) {
      this.lfo = ctx.createOscillator(); this.lfo.frequency.value = p.lfoRate;
      const lg = ctx.createGain(); lg.gain.value = p.lfoDepth;
      this.lfo.connect(lg); lg.connect(this.filter.detune);
    }
    this.on = false;
  }
  start(t) { for (const o of this.oscs) o.start(t); this.lfo?.start(t); }
  stop(t) { for (const o of this.oscs) o.stop(t); try { this.lfo?.stop(t); } catch { /* */ } }
  disconnect() { try { this.out.disconnect(); } catch { /* */ } }
  chord(t, midis, level = 1) {
    const p = this.p;
    for (let i = 0; i < this.vgs.length; i++) {
      const m = midis[i % midis.length] + (i >= midis.length ? 12 : 0);
      const f = mtof(m);
      this.oscs[i * 2].frequency.setTargetAtTime(f, t, this.on ? 0.012 : 0.001);
      this.oscs[i * 2 + 1].frequency.setTargetAtTime(f, t, this.on ? 0.012 : 0.001);
      this.vgs[i].gain.setTargetAtTime(level / this.vgs.length * 2, t, tc(p.attack / 3));
    }
    this.filter.frequency.setTargetAtTime(Math.min(16000, p.cut * this.bright), t, 0.08);
    this.on = true;
  }
  off(t, rel = 0.6) { for (const vg of this.vgs) vg.gain.setTargetAtTime(0, t, tc(rel / 3)); this.on = false; }
  gateHit(t, lenSec, vel = 1) {
    const gp = this.p.gate, g = this.gate.gain;
    if (t > 0.005) g.setTargetAtTime(0, t - 0.004, 0.0008);
    g.setTargetAtTime(vel, t, 0.002);
    g.setTargetAtTime(vel * (1 - gp.depth), t + 0.006, tc(gp.decay));
    g.setTargetAtTime(0, t + lenSec, 0.012);
  }
  duckAt(t, amount) {
    const g = this.duck.gain;
    g.setTargetAtTime(1 - amount, t, 0.004);
    g.setTargetAtTime(1, t + 0.05, 0.07);
  }
}
