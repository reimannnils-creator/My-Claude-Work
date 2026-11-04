// Sound-Effekte: jede Synth-Funktion baut ihren Graphen auf einem beliebigen BaseAudioContext
// (Echtzeit ODER OfflineAudioContext) in einen Ziel-Node. Im Spiel werden alle SFX nach dem Entsperren
// einmal per OfflineAudioContext vorgerendert und danach nur noch als AudioBufferSource abgespielt.
import { getNoiseBuffer, getReverbBuffer, mulberry32 } from './dsp.js';
import { oscType } from './instruments.js';

const E = 0.0001;
const db = (x) => Math.pow(10, x / 20);

// ------------------------------------------------------------------ Bausteine
function env(param, t, a, peak, d, hold = 0) {
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + a);
  if (hold > 0) param.setValueAtTime(peak, t + a + hold);
  param.exponentialRampToValueAtTime(E, t + a + hold + d);
  return t + a + hold + d;
}
/** Wert oder Kurve [[dt, wert], …] (exponentiell; bei lin=true linear, z. B. für Panorama). */
function curve(param, t, pts, lin = false, scale = 1) {
  if (typeof pts === 'number') { param.setValueAtTime(pts * scale, t); return; }
  param.setValueAtTime(pts[0][1] * scale, t + pts[0][0]);
  for (let i = 1; i < pts.length; i++) {
    const v = pts[i][1] * scale, tt = t + pts[i][0];
    if (lin) param.linearRampToValueAtTime(v, tt); else param.exponentialRampToValueAtTime(Math.max(E, v), tt);
  }
}
function panTo(c, out, pan, t) {
  if (pan === undefined || pan === null || !c.createStereoPanner) return out;
  const p = c.createStereoPanner();
  curve(p.pan, t, pan, true);
  p.connect(out);
  return p;
}
function lfo(c, t, end, rate, depth, target, decay) {
  const l = c.createOscillator(); l.frequency.value = rate;
  const g = c.createGain(); g.gain.setValueAtTime(depth, t);
  if (decay) g.gain.exponentialRampToValueAtTime(Math.max(E, depth * 0.02), t + decay);
  l.connect(g); g.connect(target); l.start(t); l.stop(end + 0.02);
}

/** Oszillator-Ton: { type, f, det, a, d, hold, g, lp, q, vib:{rate,depth,decay}, trem:{rate,depth}, pan } */
function tone(c, out, t, o) {
  const { type = 'sine', f, det = 0, a = 0.003, d = 0.2, hold = 0, g = 0.5, lp, q = 0.7, pan } = o;
  const osc = c.createOscillator(); oscType(c, osc, type); osc.detune.value = det;
  curve(osc.frequency, t, f);
  const amp = c.createGain();
  const end = env(amp.gain, t, a, g, d, hold);
  let node = osc;
  if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q; curve(fl.frequency, t, lp); node.connect(fl); node = fl; }
  if (o.trem) {
    const tg = c.createGain(); tg.gain.value = 1 - o.trem.depth / 2;
    lfo(c, t, end, o.trem.rate, o.trem.depth / 2, tg.gain);
    node.connect(tg); node = tg;
  }
  if (o.vib) lfo(c, t, end, o.vib.rate, o.vib.depth, osc.frequency, o.vib.decay);
  node.connect(amp); amp.connect(panTo(c, out, pan, t));
  osc.start(t); osc.stop(end + 0.02);
}

/** Gefiltertes Rauschen: { type, f, q, a, d, hold, g, pan } */
function noise(c, out, t, o) {
  const { type = 'bandpass', f = 1000, q = 1, a = 0.003, d = 0.2, hold = 0, g = 0.5, pan } = o;
  const src = c.createBufferSource(); src.buffer = getNoiseBuffer(c); src.loop = true;
  const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; curve(fl.frequency, t, f);
  const amp = c.createGain();
  const end = env(amp.gain, t, a, g, d, hold);
  src.connect(fl); fl.connect(amp); amp.connect(panTo(c, out, pan, t));
  src.start(t, (t * 7.31) % 1.5); src.stop(end + 0.02);
}

/** FM-Glocke/Metall: { f, ratio, idx, idxEnd, idxD, a, d, hold, g, pan } */
function fm(c, out, t, o) {
  const { f, ratio = 2, idx = 2, idxEnd = 0.02, idxD = 0.2, a = 0.002, d = 0.4, hold = 0, g = 0.3, pan } = o;
  const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), amp = c.createGain();
  curve(car.frequency, t, f); curve(mod.frequency, t, f, false, ratio);
  const f0 = typeof f === 'number' ? f : f[0][1];
  mg.gain.setValueAtTime(idx * f0 * ratio, t);
  mg.gain.exponentialRampToValueAtTime(Math.max(0.01, idxEnd * f0 * ratio), t + idxD);
  mod.connect(mg); mg.connect(car.frequency); car.connect(amp); amp.connect(panTo(c, out, pan, t));
  const end = env(amp.gain, t, a, g, d, hold);
  car.start(t); mod.start(t); car.stop(end + 0.02); mod.stop(end + 0.02);
}

function brass(c, out, t, f, len, g) {
  for (const det of [-6, 6]) tone(c, out, t, { type: 'sawtooth', f, det, lp: [[0, 500], [0.05, 3400], [len, 1400]], q: 1.2, a: 0.02, hold: len, d: 0.35, g });
}

/** Hall-Raum: liefert einen Eingangs-Node (trocken + Faltungshall). */
function verb(c, out, mix = 0.2, dur = 1.2) {
  const input = c.createGain();
  input.connect(out);
  const cv = c.createConvolver(); cv.buffer = getReverbBuffer(c, dur, 0.55);
  const w = c.createGain(); w.gain.value = mix;
  input.connect(cv); cv.connect(w); w.connect(out);
  return input;
}

const PENT = [0, 2, 4, 7, 9];
const st2 = (s) => Math.pow(2, s / 12);

// ------------------------------------------------------------------ Definitionen
// dur = Renderlänge (inkl. Ausklang), cat 'ui' = spielt auch in der Pause, voices = max. gleichzeitige Stimmen,
// gap = Mindestabstand (s), jitter = zufällige Tonhöhen-Variation, gain = Lautheits-Abgleich (dB), duck = Musik kurz absenken
export const SFX = {
  shard: { dur: 0.75, voices: 6, gap: 0.018, quantize: true, prio: 0, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.16, 0.9), f = 1046.5;
    tone(c, v, t, { f: [[0, f * 1.06], [0.012, f]], a: 0.0015, d: 0.34, g: 0.5 });
    tone(c, v, t, { f: f * 2, det: 4, a: 0.0015, d: 0.18, g: 0.2 });
    tone(c, v, t, { f: f * 3, a: 0.001, d: 0.09, g: 0.08 });
    tone(c, v, t, { f: f * 4.2, a: 0.001, d: 0.045, g: 0.07 });
    noise(c, v, t, { type: 'highpass', f: 7000, a: 0.001, d: 0.02, g: 0.1 });
  } },
  prism: { dur: 1.7, prio: 2, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.3, 1.4);
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      fm(c, v, t + i * 0.045, { f, ratio: 3.5, idx: 1.2, idxD: 0.15, a: 0.002, d: 0.6 - i * 0.05, g: 0.24 });
      tone(c, v, t + i * 0.045, { f, a: 0.002, d: 0.5, g: 0.16 });
    });
    tone(c, v, t + 0.2, { f: 4186, a: 0.15, d: 0.7, g: 0.04, vib: { rate: 9, depth: 30 } });
    noise(c, v, t, { type: 'highpass', f: 8000, a: 0.08, d: 0.6, g: 0.04 });
  } },
  jump: { dur: 0.35, jitter: 0.03, prio: 0, gain: 0, fn(c, o, t) {
    tone(c, o, t, { type: 'triangle', f: [[0, 240], [0.13, 760]], a: 0.004, d: 0.2, g: 0.55 });
    tone(c, o, t, { type: 'square', f: [[0, 480], [0.13, 1520]], lp: 2500, a: 0.004, d: 0.12, g: 0.07 });
    noise(c, o, t, { type: 'bandpass', f: [[0, 1200], [0.12, 4000]], q: 1.2, a: 0.01, d: 0.12, g: 0.18 });
  } },
  land: { dur: 0.3, jitter: 0.05, prio: 0, gain: 0, fn(c, o, t) {
    tone(c, o, t, { f: [[0, 150], [0.09, 50]], a: 0.002, d: 0.17, g: 0.9 });
    noise(c, o, t, { type: 'lowpass', f: [[0, 1600], [0.1, 300]], a: 0.002, d: 0.1, g: 0.5 });
  } },
  shrink: { dur: 0.38, prio: 1, gain: 0, fn(c, o, t) {
    tone(c, o, t, { type: 'sawtooth', f: [[0, 560], [0.2, 130]], lp: [[0, 2400], [0.2, 400]], q: 3, a: 0.005, d: 0.22, g: 0.3 });
    tone(c, o, t, { f: [[0, 300], [0.2, 80]], a: 0.005, d: 0.22, g: 0.4 });
    noise(c, o, t, { type: 'bandpass', f: [[0, 3000], [0.18, 600]], q: 1.5, a: 0.01, d: 0.16, g: 0.15 });
  } },
  lane: { dur: 0.25, jitter: 0.04, voices: 3, prio: 0, gain: 0, fn(c, o, t) {
    noise(c, o, t, { type: 'bandpass', f: [[0, 700], [0.14, 2800]], q: 1.4, a: 0.025, d: 0.14, g: 0.7 });
    tone(c, o, t, { f: [[0, 520], [0.12, 880]], a: 0.01, d: 0.1, g: 0.06 });
  } },
  hit: { dur: 0.8, prio: 1, duck: 0.45, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.12, 1.0);
    tone(c, v, t, { f: [[0, 170], [0.15, 45]], a: 0.002, d: 0.32, g: 0.9 });
    tone(c, v, t, { type: 'square', f: [[0, 120], [0.2, 60]], lp: [[0, 1800], [0.2, 300]], a: 0.002, d: 0.22, g: 0.28 });
    noise(c, v, t, { type: 'bandpass', f: [[0, 2200], [0.2, 600]], q: 0.8, a: 0.001, d: 0.2, g: 0.7 });
    tone(c, v, t, { f: 830, a: 0.001, d: 0.14, g: 0.1 });
    tone(c, v, t, { f: 1247, a: 0.001, d: 0.1, g: 0.07 });
  } },
  shardLoss: { dur: 1.1, prio: 1, gain: 0, fn(c, o, t, R) {
    const v = verb(c, o, 0.2, 1.0);
    [2637, 2349, 1976, 1760, 1568, 1319, 1175, 988].forEach((f, i) => {
      const tt = t + i * 0.05 + R() * 0.015, p = (i % 2 ? 1 : -1) * (0.3 + R() * 0.4);
      tone(c, v, tt, { f: f * (1 + (R() - 0.5) * 0.02), a: 0.001, d: 0.16, g: 0.22 * (1 - i * 0.06), pan: p });
      tone(c, v, tt, { f: f * 2.01, a: 0.001, d: 0.06, g: 0.05, pan: p });
    });
    noise(c, v, t, { type: 'highpass', f: 5000, a: 0.005, d: 0.35, g: 0.1 });
    tone(c, v, t, { type: 'triangle', f: [[0, 220], [0.2, 110]], a: 0.003, d: 0.2, g: 0.3 });
  } },
  death: { dur: 2.0, prio: 3, duck: 0.6, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.25, 1.6);
    tone(c, v, t, { f: [[0, 130], [0.6, 30]], a: 0.002, d: 1.0, g: 0.9 });
    noise(c, v, t, { type: 'lowpass', f: [[0, 3000], [1.0, 150]], q: 0.7, a: 0.002, d: 1.2, g: 0.65 });
    tone(c, v, t + 0.05, { type: 'sawtooth', f: [[0, 440], [0.9, 50]], lp: [[0, 2000], [0.9, 200]], q: 2, a: 0.01, d: 0.9, g: 0.2 });
    tone(c, v, t + 0.05, { type: 'square', f: [[0, 330], [0.9, 41]], lp: [[0, 1500], [0.9, 150]], a: 0.01, d: 0.9, g: 0.09 });
  } },
  dashStart: { dur: 1.1, prio: 1, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.18, 1.2);
    noise(c, v, t, { type: 'bandpass', f: [[0, 300], [0.4, 5500]], q: 2.2, a: 0.03, hold: 0.15, d: 0.45, g: 0.6 });
    tone(c, v, t, { type: 'sawtooth', f: [[0, 110], [0.35, 880]], lp: [[0, 500], [0.35, 6000]], q: 4, a: 0.02, hold: 0.1, d: 0.35, g: 0.16 });
    tone(c, v, t, { type: 'sawtooth', det: 12, f: [[0, 165], [0.35, 1320]], lp: [[0, 500], [0.35, 6000]], q: 4, a: 0.02, hold: 0.1, d: 0.35, g: 0.1 });
    tone(c, v, t, { f: [[0, 70], [0.3, 40]], a: 0.005, d: 0.4, g: 0.6 });
  } },
  dashEnd: { dur: 0.6, prio: 2, gain: 0, fn(c, o, t) {
    noise(c, o, t, { type: 'bandpass', f: [[0, 3500], [0.35, 400]], q: 1.6, a: 0.02, d: 0.35, g: 0.5 });
    tone(c, o, t, { type: 'triangle', f: [[0, 700], [0.35, 200]], a: 0.01, d: 0.3, g: 0.2 });
  } },
  homing: { dur: 0.42, prio: 1, gain: 0, fn(c, o, t) {
    tone(c, o, t, { type: 'square', f: [[0, 700], [0.07, 1900]], lp: 4500, a: 0.002, d: 0.14, g: 0.14 });
    tone(c, o, t, { f: [[0, 1400], [0.07, 2800]], a: 0.002, d: 0.22, g: 0.3 });
    tone(c, o, t + 0.07, { f: 2800, a: 0.001, d: 0.15, g: 0.14, vib: { rate: 30, depth: 60 } });
    noise(c, o, t, { type: 'bandpass', f: [[0, 2000], [0.08, 8000]], q: 2, a: 0.005, d: 0.08, g: 0.25 });
  } },
  enemyDestroy: { dur: 0.85, jitter: 0.05, prio: 1, gain: 0, fn(c, o, t, R) {
    const v = verb(c, o, 0.15, 1.0);
    noise(c, v, t, { type: 'lowpass', f: [[0, 5000], [0.4, 300]], q: 1, a: 0.001, d: 0.45, g: 0.75 });
    tone(c, v, t, { type: 'square', f: [[0, 320], [0.2, 55]], lp: [[0, 3000], [0.2, 300]], a: 0.001, d: 0.22, g: 0.22 });
    tone(c, v, t, { f: [[0, 110], [0.2, 40]], a: 0.002, d: 0.25, g: 0.6 });
    fm(c, v, t, { f: 980, ratio: 1.41, idx: 3, idxD: 0.1, a: 0.001, d: 0.28, g: 0.14 });
    for (let i = 0; i < 4; i++) tone(c, v, t + 0.04 + i * 0.035, { type: 'square', f: 1200 + R() * 1400, lp: 5000, a: 0.001, d: 0.03, g: 0.05, pan: R() * 1.2 - 0.6 });
  } },
  powerup: { dur: 1.1, prio: 2, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.25, 1.2);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      tone(c, v, t + i * 0.055, { type: 'triangle', f, a: 0.002, d: 0.28, g: 0.33 });
      tone(c, v, t + i * 0.055, { type: 'square', f: f * 2, lp: 4000, a: 0.002, d: 0.12, g: 0.045 });
    });
    tone(c, v, t + 0.28, { f: 2093, a: 0.05, d: 0.5, g: 0.09, vib: { rate: 12, depth: 25 } });
    noise(c, v, t, { type: 'bandpass', f: [[0, 800], [0.3, 6000]], q: 1.5, a: 0.05, d: 0.3, g: 0.12 });
  } },
  shieldBreak: { dur: 1.1, prio: 2, duck: 0.35, gain: 0, fn(c, o, t, R) {
    const v = verb(c, o, 0.25, 1.2);
    [2093, 2960, 3520, 4186, 5274, 6272].forEach((f) => tone(c, v, t + R() * 0.03, { f: f * (1 + (R() - 0.5) * 0.03), a: 0.001, d: 0.15 + R() * 0.35, g: 0.11, pan: R() * 1.4 - 0.7 }));
    noise(c, v, t, { type: 'highpass', f: 4500, a: 0.001, d: 0.3, g: 0.42 });
    noise(c, v, t + 0.04, { type: 'bandpass', f: 7000, q: 2, a: 0.001, d: 0.15, g: 0.25 });
    tone(c, v, t, { f: [[0, 120], [0.15, 50]], a: 0.002, d: 0.2, g: 0.6 });
  } },
  magnet: { dur: 0.8, prio: 2, gain: 0, fn(c, o, t) {
    tone(c, o, t, { f: [[0, 260], [0.5, 620]], a: 0.04, hold: 0.15, d: 0.4, g: 0.33, vib: { rate: 28, depth: 35 } });
    tone(c, o, t, { type: 'triangle', f: [[0, 390], [0.5, 930]], a: 0.04, hold: 0.15, d: 0.4, g: 0.14, vib: { rate: 28, depth: 50 } });
    noise(c, o, t, { type: 'bandpass', f: [[0, 500], [0.5, 2500]], q: 3, a: 0.05, d: 0.5, g: 0.1 });
  } },
  spring: { dur: 0.7, prio: 2, gain: 0, fn(c, o, t) {
    tone(c, o, t, { f: [[0, 160], [0.1, 640]], a: 0.002, d: 0.5, g: 0.5, vib: { rate: 16, depth: 70, decay: 0.4 } });
    tone(c, o, t, { type: 'triangle', f: [[0, 320], [0.1, 1280]], a: 0.002, d: 0.3, g: 0.11, vib: { rate: 16, depth: 140, decay: 0.3 } });
    tone(c, o, t, { f: [[0, 90], [0.08, 50]], a: 0.002, d: 0.12, g: 0.5 });
  } },
  speedpad: { dur: 0.6, prio: 2, gain: 0, fn(c, o, t) {
    tone(c, o, t, { type: 'sawtooth', f: [[0, 220], [0.3, 1320]], lp: [[0, 800], [0.3, 6000]], q: 3, a: 0.005, hold: 0.05, d: 0.25, g: 0.18, trem: { rate: 26, depth: 0.6 } });
    noise(c, o, t, { type: 'bandpass', f: [[0, 1000], [0.3, 7000]], q: 1.4, a: 0.02, d: 0.3, g: 0.35 });
    tone(c, o, t, { f: [[0, 440], [0.3, 1760]], a: 0.005, d: 0.3, g: 0.14 });
  } },
  trick: { dur: 0.45, jitter: 0.06, prio: 2, gain: 0, fn(c, o, t) {
    noise(c, o, t, { type: 'bandpass', f: [[0, 600], [0.14, 3800], [0.3, 1200]], q: 3, a: 0.02, d: 0.28, g: 0.55 });
    tone(c, o, t + 0.05, { f: 1568, a: 0.002, d: 0.2, g: 0.11 });
    tone(c, o, t + 0.1, { f: 2349, a: 0.002, d: 0.2, g: 0.07 });
  } },
  trickLand: { dur: 0.85, prio: 2, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.2, 1.0);
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => tone(c, v, t + i * 0.012, { type: 'sawtooth', f, lp: [[0, 6000], [0.3, 800]], q: 1, a: 0.002, d: 0.35, g: 0.09 }));
    tone(c, v, t, { f: [[0, 140], [0.08, 55]], a: 0.002, d: 0.15, g: 0.5 });
    noise(c, v, t, { type: 'highpass', f: 6000, a: 0.001, d: 0.05, g: 0.2 });
  } },
  loop: { dur: 1.4, prio: 3, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.2, 1.2);
    noise(c, v, t, { type: 'bandpass', f: [[0, 400], [0.45, 3200], [0.9, 500]], q: 2.5, a: 0.1, hold: 0.4, d: 0.4, g: 0.5, pan: [[0, -0.8], [0.45, 0.8], [0.9, -0.3]] });
    tone(c, v, t, { type: 'triangle', f: [[0, 300], [0.45, 900], [0.9, 350]], a: 0.1, hold: 0.4, d: 0.4, g: 0.11, pan: [[0, -0.6], [0.45, 0.6], [0.9, 0]] });
  } },
  nearMiss: { dur: 0.4, jitter: 0.05, prio: 2, gain: 0, fn(c, o, t) {
    noise(c, o, t, { type: 'bandpass', f: [[0, 3000], [0.2, 900]], q: 4, a: 0.03, d: 0.18, g: 0.5, pan: [[0, 0.7], [0.22, -0.7]] });
    tone(c, o, t, { type: 'sawtooth', f: [[0, 1150], [0.2, 640]], lp: 2500, a: 0.03, d: 0.17, g: 0.06, pan: [[0, 0.7], [0.22, -0.7]] });
  } },
  bossWarning: { dur: 1.7, prio: 3, duck: 0.4, gain: 0, fn(c, o, t) {
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.42;
      tone(c, o, tt, { type: 'square', f: 622.25, lp: 2200, a: 0.01, hold: 0.15, d: 0.04, g: 0.16 });
      tone(c, o, tt + 0.2, { type: 'square', f: 880, lp: 2200, a: 0.01, hold: 0.15, d: 0.04, g: 0.16 });
      tone(c, o, tt, { type: 'sawtooth', f: 311.1, lp: 900, a: 0.01, hold: 0.35, d: 0.04, g: 0.09 });
    }
    tone(c, o, t, { f: 55, a: 0.05, hold: 1.1, d: 0.3, g: 0.4, trem: { rate: 2.4, depth: 0.8 } });
  } },
  bossAppear: { dur: 2.6, prio: 3, duck: 0.5, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.3, 2.0);
    tone(c, v, t, { f: [[0, 95], [1.0, 28]], a: 0.003, d: 1.5, g: 0.9 });
    noise(c, v, t, { type: 'lowpass', f: [[0, 2500], [1.2, 120]], a: 0.003, d: 1.6, g: 0.5 });
    [65.4, 98, 130.8, 155.6].forEach((f, i) => tone(c, v, t + 0.1, { type: 'sawtooth', f, det: i * 3, lp: [[0, 200], [0.5, 1400], [1.8, 300]], q: 2, a: 0.3, hold: 0.6, d: 1.0, g: 0.12 }));
    fm(c, v, t + 0.05, { f: [[0, 400], [1.5, 1600]], ratio: 1.41, idx: 4, idxD: 1.2, a: 0.2, d: 1.3, g: 0.05 });
  } },
  bossLaser: { dur: 1.0, prio: 3, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.15, 1.0);
    tone(c, v, t, { type: 'sawtooth', f: [[0, 2200], [0.55, 160]], lp: [[0, 6000], [0.55, 800]], q: 2, a: 0.005, hold: 0.1, d: 0.5, g: 0.2, vib: { rate: 70, depth: 120 } });
    tone(c, v, t, { type: 'square', f: [[0, 1100], [0.55, 80]], lp: 3000, a: 0.005, hold: 0.1, d: 0.5, g: 0.09 });
    noise(c, v, t, { type: 'highpass', f: 5000, a: 0.005, d: 0.4, g: 0.14 });
    tone(c, v, t, { f: [[0, 100], [0.2, 50]], a: 0.003, d: 0.3, g: 0.4 });
  } },
  bossMine: { dur: 0.5, prio: 3, gain: 0, fn(c, o, t) {
    tone(c, o, t, { type: 'square', f: 1250, lp: 4000, a: 0.002, hold: 0.04, d: 0.03, g: 0.14 });
    tone(c, o, t + 0.12, { type: 'square', f: 1250, lp: 4000, a: 0.002, hold: 0.04, d: 0.03, g: 0.14 });
    tone(c, o, t, { f: [[0, 120], [0.2, 55]], a: 0.002, d: 0.25, g: 0.6 });
    noise(c, o, t, { type: 'lowpass', f: 800, a: 0.002, d: 0.1, g: 0.3 });
  } },
  bossHit: { dur: 1.3, prio: 3, duck: 0.4, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.22, 1.4);
    fm(c, v, t, { f: 220, ratio: 1.41, idx: 8, idxEnd: 0.5, idxD: 0.5, a: 0.001, d: 0.8, g: 0.32 });
    fm(c, v, t, { f: 331, ratio: 2.73, idx: 4, idxEnd: 0.2, idxD: 0.3, a: 0.001, d: 0.5, g: 0.14 });
    noise(c, v, t, { type: 'bandpass', f: 2500, q: 0.9, a: 0.001, d: 0.25, g: 0.55 });
    tone(c, v, t, { f: [[0, 110], [0.3, 40]], a: 0.002, d: 0.4, g: 0.8 });
  } },
  bossDefeat: { dur: 3.2, prio: 3, duck: 0.6, gain: 0, fn(c, o, t, R) {
    const v = verb(c, o, 0.3, 2.0);
    [0, 0.28, 0.55].forEach((dt, i) => {
      noise(c, v, t + dt, { type: 'lowpass', f: [[0, 4000], [0.6, 200]], a: 0.002, d: 0.7, g: 0.65 - i * 0.15 });
      tone(c, v, t + dt, { f: [[0, 120 - i * 15], [0.4, 35]], a: 0.002, d: 0.6, g: 0.8 - i * 0.15 });
    });
    [261.63, 329.63, 392, 523.25, 659.25].forEach((f, i) => {
      tone(c, v, t + 0.75, { type: 'sawtooth', f, det: i % 2 ? 6 : -6, lp: [[0, 600], [0.4, 3500], [1.8, 1200]], q: 1, a: 0.08, hold: 0.6, d: 1.4, g: 0.07 });
      tone(c, v, t + 0.75, { type: 'triangle', f: f * 2, a: 0.08, hold: 0.6, d: 1.4, g: 0.045 });
    });
    for (let i = 0; i < 8; i++) tone(c, v, t + 0.8 + i * 0.09 + R() * 0.03, { f: 2093 * st2(PENT[Math.floor(R() * 5)]), a: 0.001, d: 0.15, g: 0.05, pan: R() * 1.4 - 0.7 });
  } },
  qteOk: { dur: 0.35, prio: 2, gain: 0, fn(c, o, t) {
    tone(c, o, t, { type: 'triangle', f: 1318.5, a: 0.002, d: 0.1, g: 0.4 });
    tone(c, o, t + 0.06, { type: 'triangle', f: 1975.5, a: 0.002, d: 0.2, g: 0.4 });
    tone(c, o, t + 0.06, { f: 3951, a: 0.002, d: 0.1, g: 0.05 });
  } },
  qteFail: { dur: 0.5, prio: 2, gain: 0, fn(c, o, t) {
    tone(c, o, t, { type: 'square', f: [[0, 220], [0.3, 130]], lp: 1100, q: 2, a: 0.005, hold: 0.1, d: 0.25, g: 0.24, vib: { rate: 22, depth: 12 } });
    tone(c, o, t, { type: 'sawtooth', f: [[0, 233], [0.3, 138]], lp: 900, a: 0.005, hold: 0.1, d: 0.25, g: 0.11 });
  } },
  countdown: { dur: 0.35, cat: 'ui', prio: 1, gain: 0, fn(c, o, t) {
    tone(c, o, t, { f: 880, a: 0.003, hold: 0.06, d: 0.2, g: 0.45 });
    tone(c, o, t, { type: 'triangle', f: 1760, a: 0.003, d: 0.08, g: 0.12 });
  } },
  go: { dur: 1.0, cat: 'ui', prio: 1, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.2, 1.0);
    [880, 1318.5, 1760].forEach((f) => tone(c, v, t, { type: 'triangle', f, a: 0.003, hold: 0.15, d: 0.5, g: 0.23 }));
    tone(c, v, t, { type: 'square', f: 1760, lp: 3500, a: 0.003, hold: 0.1, d: 0.3, g: 0.045 });
    noise(c, v, t, { type: 'bandpass', f: [[0, 1000], [0.25, 6000]], q: 1, a: 0.01, d: 0.25, g: 0.12 });
  } },
  revive: { dur: 2.0, cat: 'ui', prio: 3, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.35, 1.6);
    for (let i = 0; i < 12; i++) tone(c, v, t + i * 0.06, { type: 'triangle', f: 523.25 * st2(PENT[i % 5] + 12 * Math.floor(i / 5)), a: 0.002, d: 0.3, g: 0.2 });
    [523.25, 659.25, 783.99].forEach((f) => tone(c, v, t + 0.2, { type: 'sawtooth', f, lp: [[0, 400], [0.7, 3000]], a: 0.4, hold: 0.3, d: 0.8, g: 0.045 }));
    noise(c, v, t, { type: 'highpass', f: 7000, a: 0.5, d: 0.8, g: 0.05 });
  } },
  zoneChange: { dur: 1.8, prio: 3, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.35, 1.6);
    noise(c, v, t, { type: 'bandpass', f: [[0, 400], [0.5, 2600], [1.0, 700]], q: 1.8, a: 0.2, hold: 0.2, d: 0.6, g: 0.33 });
    [783.99, 1174.66, 1567.98].forEach((f, i) => fm(c, v, t + 0.25 + i * 0.12, { f, ratio: 3.5, idx: 1.4, idxD: 0.2, a: 0.002, d: 0.8, g: 0.17 }));
  } },
  rankUp: { dur: 1.7, cat: 'ui', prio: 3, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.28, 1.4);
    [523.25, 659.25, 783.99].forEach((f, i) => brass(c, v, t + i * 0.1, f, 0.12, 0.13));
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => brass(c, v, t + 0.32, f, 0.6, 0.085));
    noise(c, v, t + 0.32, { type: 'highpass', f: 8000, a: 0.02, d: 0.6, g: 0.05 });
  } },
  missionComplete: { dur: 1.4, cat: 'ui', prio: 3, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.3, 1.2);
    [783.99, 1046.5, 1318.5].forEach((f, i) => fm(c, v, t + i * 0.09, { f, ratio: 2, idx: 1.2, idxD: 0.15, a: 0.002, d: 0.5, g: 0.24 }));
    [1046.5, 1318.5, 1567.98].forEach((f) => tone(c, v, t + 0.3, { type: 'triangle', f, a: 0.01, hold: 0.2, d: 0.6, g: 0.09 }));
  } },
  reward: { dur: 1.0, cat: 'ui', prio: 3, gain: 0, fn(c, o, t, R) {
    const v = verb(c, o, 0.25, 1.0);
    const sc = [0, 2, 4, 7, 9, 12, 14, 16];
    for (let i = 0; i < 7; i++) {
      const f = 1046.5 * st2(sc[Math.floor(R() * sc.length)]), tt = t + i * 0.06 + R() * 0.02;
      tone(c, v, tt, { f, a: 0.001, d: 0.14, g: 0.2, pan: R() - 0.5 });
      tone(c, v, tt, { type: 'square', f: f * 2, lp: 6000, a: 0.001, d: 0.04, g: 0.035 });
    }
  } },
  uiClick: { dur: 0.08, cat: 'ui', voices: 2, gap: 0.03, prio: 0, gain: 0, fn(c, o, t) {
    tone(c, o, t, { f: [[0, 1700], [0.03, 1100]], a: 0.001, d: 0.045, g: 0.45 });
    noise(c, o, t, { type: 'highpass', f: 3500, a: 0.0005, d: 0.012, g: 0.25 });
  } },
  uiHover: { dur: 0.06, cat: 'ui', voices: 2, gap: 0.04, prio: 0, gain: 0, fn(c, o, t) {
    tone(c, o, t, { f: 2400, a: 0.002, d: 0.03, g: 0.25 });
    tone(c, o, t, { type: 'triangle', f: 1200, a: 0.002, d: 0.02, g: 0.12 });
  } },
  uiBuy: { dur: 0.85, cat: 'ui', prio: 1, gain: 0, fn(c, o, t) {
    const v = verb(c, o, 0.22, 1.0);
    tone(c, v, t, { f: 1046.5, a: 0.001, d: 0.12, g: 0.33 });
    tone(c, v, t, { f: 2093, a: 0.001, d: 0.06, g: 0.09 });
    tone(c, v, t + 0.08, { f: 1567.98, a: 0.001, d: 0.4, g: 0.33 });
    tone(c, v, t + 0.08, { f: 3136, a: 0.001, d: 0.15, g: 0.09 });
    noise(c, v, t + 0.08, { type: 'highpass', f: 7000, a: 0.02, d: 0.3, g: 0.07 });
  } },
  uiError: { dur: 0.4, cat: 'ui', prio: 1, gain: 0, fn(c, o, t) {
    for (const dt of [0, 0.13]) {
      tone(c, o, t + dt, { type: 'square', f: 170, lp: 1000, q: 1.5, a: 0.003, hold: 0.05, d: 0.06, g: 0.28 });
      tone(c, o, t + dt, { type: 'square', f: 180, lp: 1000, a: 0.003, hold: 0.05, d: 0.06, g: 0.18 });
    }
  } },
  uiOpen: { dur: 0.35, cat: 'ui', prio: 1, gain: 0, fn(c, o, t) {
    noise(c, o, t, { type: 'bandpass', f: [[0, 700], [0.15, 3200]], q: 1.4, a: 0.02, d: 0.13, g: 0.3 });
    tone(c, o, t + 0.04, { type: 'triangle', f: [[0, 660], [0.1, 990]], a: 0.004, d: 0.16, g: 0.25 });
  } },
  wheelTick: { dur: 0.05, cat: 'ui', voices: 3, gap: 0.015, prio: 1, gain: 0, fn(c, o, t) {
    tone(c, o, t, { f: [[0, 2100], [0.02, 1800]], a: 0.0005, d: 0.035, g: 0.4 });
    tone(c, o, t, { type: 'triangle', f: 950, a: 0.0005, d: 0.025, g: 0.2 });
    noise(c, o, t, { type: 'highpass', f: 4000, a: 0.0003, d: 0.006, g: 0.25 });
  } },
  highscore: { dur: 2.4, cat: 'ui', prio: 3, gain: 0, fn(c, o, t, R) {
    const v = verb(c, o, 0.32, 1.8);
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => fm(c, v, t + i * 0.07, { f, ratio: 2, idx: 1.3, idxD: 0.2, a: 0.002, d: 0.5, g: 0.19 }));
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => brass(c, v, t + 0.45, f, 0.7, 0.055));
    for (let i = 0; i < 10; i++) tone(c, v, t + 0.5 + i * 0.08 + R() * 0.03, { f: 2093 * st2([0, 4, 7, 12][Math.floor(R() * 4)]), a: 0.001, d: 0.12, g: 0.055, pan: R() * 1.4 - 0.7 });
  } },
};

export const SFX_NAMES = Object.keys(SFX);

// Lautheits-Abgleich (dB), ermittelt mit window.__audioSelfTest({ raw: true }) im Audio-Board:
// Ziel -15 LUFS (K-gewichtet, 200-ms-Fenster) + bewusster Offset (OFFSET) je Sound, Spitze ≤ 0.9.
export const SFX_TRIM = {
  shard: -1.7, prism: -4.5, jump: 2.5, land: -1.8, shrink: 3.6, lane: 9.5, hit: -4.1, shardLoss: 3.9, death: -5.6,
  dashStart: -0.5, dashEnd: 6.2, homing: 4.1, enemyDestroy: -2, powerup: 1.1, shieldBreak: -1.8, magnet: -4.6, spring: -0.6,
  speedpad: 8.1, trick: 11, trickLand: 2.7, loop: 3.6, nearMiss: 12.3, bossWarning: -4.3, bossAppear: -6.3, bossLaser: -1.4,
  bossMine: -0.3, bossHit: -4.1, bossDefeat: -3.2, qteOk: 3.3, qteFail: -1.7, countdown: -3.3, go: -6.2, revive: 2.5,
  zoneChange: 1.5, rankUp: -0.1, missionComplete: 2.2, reward: 7.5, uiClick: 3.7, uiHover: 8.1, uiBuy: 1.4, uiError: -3.1,
  uiOpen: 11.1, wheelTick: 3.7, highscore: 2.9,
};
const OFFSET = { uiHover: -5, wheelTick: -5, uiClick: -3, shard: -2, lane: -3, land: -2, jump: -2, nearMiss: -3, death: 2, bossAppear: 2, bossDefeat: 2, highscore: 1 };
export const SFX_INTENT = OFFSET;

const seedOf = (name) => { let h = 2166136261; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619); return h >>> 0; };

/** Baut den SFX-Graphen auf ctx (beliebiger BaseAudioContext) in dest, Start bei t. */
export function synthSfx(ctx, dest, name, t = ctx.currentTime, trim = true) {
  const def = SFX[name];
  if (!def) return 0;
  const g = ctx.createGain();
  g.gain.value = trim ? db((SFX_TRIM[name] ?? 0) + (def.gain || 0)) : 1;
  g.connect(dest);
  def.fn(ctx, g, t, mulberry32(seedOf(name)));
  return def.dur;
}

function renderCtx(ch, len, sr) {
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!OAC) throw new Error('OfflineAudioContext nicht verfügbar');
  return new OAC(ch, len, sr);
}
export function startRendering(ctx) {
  return new Promise((res, rej) => {
    ctx.oncomplete = (e) => res(e.renderedBuffer);
    try { const p = ctx.startRendering(); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); }
  });
}

/** Rendert einen SFX offline → AudioBuffer (stereo). */
export async function renderSfx(name, sr = 44100, trim = true) {
  const def = SFX[name];
  const ctx = renderCtx(2, Math.ceil(def.dur * sr), sr);
  synthSfx(ctx, ctx.destination, name, 0, trim);
  return startRendering(ctx);
}

/** Schneidet Stille am Ende ab, blendet die letzten ms aus und begrenzt Spitzen (< 0.95). */
export function finishBuffer(ctx, buf) {
  const chs = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate;
  let last = 0, pk = 0;
  for (let c = 0; c < chs; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; if (a > 0.0003) last = Math.max(last, i); }
  }
  const len = Math.min(n, last + Math.floor(sr * 0.01) + 1);
  const out = ctx.createBuffer(chs, Math.max(1, len), sr);
  const k = pk > 0.95 ? 0.95 / pk : 1, fade = Math.min(len, Math.floor(sr * 0.012));
  for (let c = 0; c < chs; c++) {
    const s = buf.getChannelData(c), d = out.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = s[i] * k;
    for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
  }
  return out;
}

/** Shard-Serien: Tonhöhe auf Dur-Pentatonik einrasten (klingt bei steigender Serie immer melodisch). */
export function quantizePitch(p) {
  const semi = 12 * Math.log2(Math.max(0.25, Math.min(4, p)));
  const oct = Math.floor(semi / 12), r = semi - oct * 12;
  let best = 0, bd = 99;
  for (const s of [...PENT, 12]) { const dd = Math.abs(s - r); if (dd < bd) { bd = dd; best = s; } }
  return st2(oct * 12 + best);
}
