/* audio/music.js — music computed from mathematical waves.
 *
 * No samples, no composer: every sound is a list of notes, and every note is
 * a sum of sine waves (additive synthesis) under an envelope. Noise for the
 * drums is a deterministic hash, "filtered" by averaging neighbours.
 *
 * The synthesis is STATELESS: Music.sample(t) gives the exact signal at any
 * time t without rendering what came before. That is what lets scene 10 draw
 * the waves on screen from the very same formulas that make the sound.
 *
 *   node audio/music.js            -> audio/music.wav (48 kHz, stereo, 16 bit)
 *   <script src="../audio/music.js"> -> window.Music in a shot
 *
 * Root 110 Hz. Voices from just-intonation ratios (3/2, 5/4, 2/1, 7/4 ...).
 * 90 BPM = 20 frames per beat. Every scene has its own character (see
 * timeline.json "music"). Silence from F17940.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('../lib/ease.js'), require('../lib/seeded.js'));
  else root.Music = factory(root.Ease, root.seeded);
})(typeof window !== 'undefined' ? window : globalThis, function (Ease, seeded) {
  'use strict';

  const SR = 48000;
  const FPS = 30;
  const BPM = 90;
  const BEAT = 60 / BPM;          // 0.6667 s = 20 frames
  const BAR = 4 * BEAT;           // 2.6667 s = 80 frames
  const ROOT = 110;               // A2
  const J = {                     // just-intonation ratios
    '1': 1, '9/8': 9 / 8, '6/5': 6 / 5, '5/4': 5 / 4, '4/3': 4 / 3, '3/2': 3 / 2,
    '5/3': 5 / 3, '7/4': 7 / 4, '15/8': 15 / 8, '2': 2, '9/4': 9 / 4, '5/2': 5 / 2, '3': 3,
  };
  const SILENCE_FROM = (17940 - 1) / FPS;   // F17940 -> 597.967 s

  // ---------------------------------------------------------------- waves
  const TN = 8192;
  const TAB = new Float64Array(TN + 1);
  for (let i = 0; i <= TN; i++) TAB[i] = Math.sin((2 * Math.PI * i) / TN);
  /* sine of a phase given in cycles (table + linear interpolation) */
  function sin1(ph) {
    ph -= Math.floor(ph);
    const x = ph * TN;
    const i = x | 0;
    return TAB[i] + (TAB[i + 1] - TAB[i]) * (x - i);
  }
  /* deterministic white noise in [-1, 1] for sample index n */
  function hash(n, seed) {
    let h = (Math.imul(n | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return ((h & 0xffff) / 32768) - 1;
  }
  /* harmonic recipes: amplitude of harmonic k for each basic wave */
  const RECIPE = {
    sine: () => [[1, 1]],
    tri: (K) => { const r = []; for (let k = 1; k <= K; k += 2) r.push([k, (8 / (Math.PI * Math.PI)) * (((k - 1) / 2) % 2 ? -1 : 1) / (k * k)]); return r; },
    square: (K) => { const r = []; for (let k = 1; k <= K; k += 2) r.push([k, (4 / Math.PI) / k]); return r; },
    saw: (K) => { const r = []; for (let k = 1; k <= K; k++) r.push([k, (2 / Math.PI) * (k % 2 ? 1 : -1) / k]); return r; },
  };
  function partials(wave, f, tilt, maxK) {
    const K = Math.max(1, Math.min(maxK || 24, Math.floor(15000 / Math.max(20, f))));
    const list = (RECIPE[wave] || RECIPE.sine)(K);
    return list.map(([k, a]) => [k, a * Math.exp(-(tilt || 0) * (k - 1))]);
  }
  /* a basic wave by name, for drawing: phase in cycles */
  function osc(wave, ph, tilt, maxK) {
    let s = 0;
    for (const [k, a] of partials(wave, 110, tilt, maxK)) s += a * sin1(k * ph);
    return s;
  }

  // ---------------------------------------------------------------- notes
  /* A note: { t0, dur, f, wave, amp, a, d, s, r, pan, tilt, maxK, decay,
               kind: 'tone' | 'kick' | 'hat' | 'snare' | 'wood' | 'bell' | 'noise',
               fn: optional frequency function of film time (Hz) } */
  function prepare(n) {
    n.a = n.a === undefined ? 0.01 : n.a;
    n.d = n.d === undefined ? 0.1 : n.d;
    n.s = n.s === undefined ? 0.8 : n.s;
    n.r = n.r === undefined ? 0.2 : n.r;
    n.pan = n.pan || 0;
    n.len = n.dur + n.r;
    n.kind = n.kind || 'tone';
    const p = (1 + Math.max(-1, Math.min(1, n.pan))) * Math.PI / 4;
    n.gl = Math.cos(p) * Math.SQRT2;
    n.gr = Math.sin(p) * Math.SQRT2;
    if (n.kind === 'tone') {
      n.parts = partials(n.wave || 'sine', n.f, n.tilt, n.maxK);
      if (n.fn) {
        // integrate the frequency curve (1 kHz resolution) -> phase table
        const steps = Math.ceil(n.len * 1000) + 2;
        const ph = new Float64Array(steps);
        for (let i = 1; i < steps; i++) ph[i] = ph[i - 1] + n.fn(n.t0 + (i - 0.5) / 1000) / 1000;
        n.ph = ph;
      }
    }
    return n;
  }
  function env(n, tau) {
    if (tau < 0 || tau > n.len) return 0;
    let e;
    if (n.decay) {
      e = tau < n.a ? tau / n.a : Math.exp(-(tau - n.a) / n.decay);
    } else if (tau < n.a) e = tau / n.a;
    else if (tau < n.a + n.d) e = 1 - (1 - n.s) * ((tau - n.a) / n.d);
    else e = n.s;
    if (tau > n.dur) e *= Math.max(0, 1 - (tau - n.dur) / n.r);
    return e * e * (3 - 2 * Math.min(1, e)) * 0 + e;  // (kept linear; smoothing via a/r)
  }
  function phaseOf(n, tau) {
    if (!n.ph) return n.f * tau;
    const x = tau * 1000;
    const i = Math.min(n.ph.length - 2, Math.max(0, x | 0));
    return n.ph[i] + (n.ph[i + 1] - n.ph[i]) * (x - i);
  }
  /* value of one note at film time t (mono, before panning) */
  function noteValue(n, t) {
    const tau = t - n.t0;
    const e = env(n, tau);
    if (e === 0) return 0;
    let v = 0;
    switch (n.kind) {
      case 'tone': {
        const ph = phaseOf(n, tau);
        for (let i = 0; i < n.parts.length; i++) v += n.parts[i][1] * sin1(n.parts[i][0] * ph);
        break;
      }
      case 'kick': {
        // sine with an exponential pitch drop: f(t) = f1 + (f0 - f1) e^(-t/k)
        const f0 = n.f0 || 150, f1 = n.f1 || 48, k = n.k || 0.045;
        v = sin1(f1 * tau + (f0 - f1) * k * (1 - Math.exp(-tau / k)));
        break;
      }
      case 'hat': {
        // six inharmonic square partials (metallic) + differenced noise (high-pass)
        const i = Math.round(t * SR);
        const fr = [2.95, 3.61, 4.62, 5.27, 6.85, 8.21];
        let m = 0;
        for (let j = 0; j < 6; j++) m += sin1(fr[j] * 1000 * tau) > 0 ? 1 : -1;
        v = 0.08 * m + 0.7 * (hash(i, 7) - hash(i - 1, 7));
        break;
      }
      case 'snare': {
        const i = Math.round(t * SR);
        const nz = (hash(i, 11) + hash(i - 1, 11) + hash(i - 2, 11)) / 3;   // averaged = low-passed
        v = 0.8 * nz + 0.5 * sin1(190 * tau) * Math.exp(-tau / 0.05);
        break;
      }
      case 'noise': {
        // filtered noise burst: average of `w` neighbours (low-pass), optional high-pass
        const i = Math.round(t * SR);
        const w = n.w || 3;
        let s = 0;
        for (let j = 0; j < w; j++) s += hash(i - j, n.seed || 3);
        s /= w;
        if (n.hp) { let s2 = 0; for (let j = 0; j < w; j++) s2 += hash(i - 1 - j, n.seed || 3); s = s - s2 / w; }
        v = s * 1.6;
        break;
      }
      case 'wood': {
        v = sin1((n.f || 900) * tau) * 0.8 + sin1((n.f || 900) * 2.43 * tau) * 0.35 * Math.exp(-tau / 0.02);
        break;
      }
      case 'bell': {
        const f = n.f;
        v = sin1(f * tau) + 0.45 * sin1(f * 2.756 * tau) * Math.exp(-tau / 0.5) +
            0.22 * sin1(f * 5.404 * tau) * Math.exp(-tau / 0.25) + 0.1 * sin1(f * 8.93 * tau) * Math.exp(-tau / 0.12);
        v *= 0.6;
        break;
      }
      default: v = 0;
    }
    return v * e * n.amp * (n.ampFn ? n.ampFn(t) : 1);
  }

  // ---------------------------------------------------------------- score
  function timelineData() {
    if (typeof window !== 'undefined' && window.TIMELINE) return window.TIMELINE;
    return require('../timeline.json');
  }

  function compose(T) {
    const notes = [];
    const N = (o) => notes.push(o);
    const sc = (id) => T.scenes.find((s) => s.id === id);
    const tOf = (F) => (F - 1) / FPS;
    const span = (id) => [tOf(sc(id).start), tOf(sc(id).end + 1)];
    const R = ROOT;
    const lc = (id) => (T.livecode || []).find((l) => l.id === id);
    const curve = (id, prop) => (t) => Ease.keys(lc(id).keys[prop].map((k) => ({ f: k.F, v: k.v, ease: k.ease || 'inOutCubic' })), t * FPS + 1);
    const beatsIn = (t0, t1, step = BEAT, off = 0) => { const r = []; for (let t = t0 + off; t < t1 - 1e-6; t += step) r.push(t); return r; };

    const [s1a, s1b] = span(1);
    const [s16a] = span(16);
    // ---- the root drone: scenes 1-15, then alone in 16, fading to silence
    // loud while it is alone (scenes 1-2 and 16), a quiet floor underneath everything else
    const s3a = span(3)[0];
    const droneLevel = (t) => t < s3a ? 0.75 : t < s3a + 6 ? 0.75 - 0.35 * (t - s3a) / 6 : t < s16a ? 0.4 : t < s16a + 4 ? 0.4 + 0.6 * (t - s16a) / 4 : 1;
    N({ t0: s1a + 0.3, dur: SILENCE_FROM - s1a - 0.3 - 9, f: R, wave: 'sine', amp: 0.22, a: 16, d: 0.1, s: 1, r: 9, pan: 0, ampFn: droneLevel });
    // a soft octave-below breath under scenes 3-15
    N({ t0: span(3)[0], dur: s16a - span(3)[0] + 4, f: R / 2, wave: 'tri', amp: 0.07, a: 6, s: 1, r: 8, tilt: 0.3 });

    // ---- scene 2: the fifth joins (165 Hz), slow tremolo via two detuned partials
    {
      const [a] = span(2);
      N({ t0: a, dur: span(15)[1] - a - 2, f: R * J['3/2'], wave: 'tri', amp: 0.09, a: 10, s: 1, r: 6, pan: 0.25, tilt: 0.4 });
      N({ t0: a + 4, dur: span(15)[1] - a - 6, f: R * J['3/2'] * 1.004, wave: 'sine', amp: 0.04, a: 10, s: 1, r: 6, pan: -0.25 });
    }

    // ---- scene 3: the first pulse: a sine thump on every beat, triangle bass
    {
      const [a, b] = span(3);
      beatsIn(a + BAR * 2, b).forEach((t, i) => {
        N({ t0: t, dur: 0.3, kind: 'kick', f0: 120, f1: 46, amp: 0.26 * Math.min(1, (i + 1) / 8), a: 0.002, decay: 0.2, r: 0.05 });
      });
      beatsIn(a + BAR * 4, b, BEAT * 2).forEach((t, i) => {
        N({ t0: t, dur: BEAT * 1.6, f: i % 4 === 3 ? R * J['3/2'] / 2 * 2 : R, wave: 'tri', amp: 0.13, a: 0.02, d: 0.3, s: 0.5, r: 0.2, tilt: 0.25 });
      });
    }

    // ---- scene 4: the grid: pulse + plucked arpeggio (1, 5/4, 3/2, 2) in eighths
    {
      const [a, b] = span(4);
      const arp = ['1', '5/4', '3/2', '2', '3/2', '5/4', '1', '3/2'];
      beatsIn(a, b).forEach((t) => N({ t0: t, dur: 0.3, kind: 'kick', f0: 120, f1: 46, amp: 0.24, a: 0.002, decay: 0.2, r: 0.05 }));
      beatsIn(a + BAR, b, BEAT / 2).forEach((t, i) => {
        N({ t0: t, dur: BEAT / 2, f: 2 * R * J[arp[i % 8]], wave: 'tri', amp: 0.075, a: 0.004, decay: 0.28, r: 0.1, pan: (i % 2 ? 0.35 : -0.35), tilt: 0.15 });
      });
      beatsIn(a, b, BEAT * 4).forEach((t, i) => {
        const ch = [['1', '5/4', '3/2'], ['4/3', '5/3', '2'], ['5/3', '2', '5/2'], ['3/2', '15/8', '9/4']][i % 4];
        ch.forEach((r, j) => N({ t0: t, dur: BAR * 0.95, f: R * J[r] * 2, wave: 'sine', amp: 0.03, a: 0.6, s: 1, r: 0.8, pan: j - 1 }));
      });
    }

    // ---- scene 5: warm filtered saw pad (I - IV - vi - V), off-beat hats, soft kick on 1 and 3
    {
      const [a, b] = span(5);
      const prog = [['1', '5/4', '3/2'], ['4/3', '5/3', '2'], ['5/3', '2', '5/2'], ['3/2', '15/8', '9/4']];
      beatsIn(a, b, BAR * 2).forEach((t, i) => {
        prog[i % 4].forEach((r, j) => N({ t0: t, dur: BAR * 2 - 0.1, f: R * J[r] * 2, wave: 'saw', amp: 0.035, a: 0.9, d: 0.5, s: 0.85, r: 1.2, tilt: 0.55, maxK: 10, pan: (j - 1) * 0.6 }));
        N({ t0: t, dur: BAR * 2 - 0.1, f: R * J[prog[i % 4][0]], wave: 'tri', amp: 0.08, a: 0.1, s: 0.9, r: 0.6, tilt: 0.2 });
      });
      beatsIn(a, b, BEAT, BEAT / 2).forEach((t) => N({ t0: t, dur: 0.05, kind: 'hat', amp: 0.05, a: 0.001, decay: 0.035, r: 0.02, pan: 0.3 }));
      beatsIn(a, b, BEAT * 2).forEach((t) => N({ t0: t, dur: 0.3, kind: 'kick', f0: 110, f1: 45, amp: 0.2, a: 0.002, decay: 0.2, r: 0.05 }));
    }

    // ---- scene 6: sparse pad; a sine whose pitch follows the border-radius number
    {
      const [a, b] = span(6);
      N({ t0: a, dur: b - a - 1, f: R * 2, wave: 'saw', amp: 0.025, a: 2, s: 1, r: 2, tilt: 0.8, maxK: 6, pan: -0.3 });
      N({ t0: a, dur: b - a - 1, f: R * 2 * J['5/4'], wave: 'saw', amp: 0.02, a: 3, s: 1, r: 2, tilt: 0.8, maxK: 6, pan: 0.3 });
      const r = curve('radius', '--r');
      const t0 = tOf(6041), t1 = tOf(6561);
      // 24 -> 220 Hz ... 180 -> 440 Hz (an octave per 156 px), 0 -> 198 Hz
      N({ t0, dur: t1 - t0, f: 220, fn: (t) => 220 * Math.pow(2, (r(t) - 24) / 156), wave: 'tri', amp: 0.07, a: 0.4, s: 1, r: 0.6, tilt: 0.3, pan: 0.2 });
      N({ t0, dur: t1 - t0, f: 440, fn: (t) => 440 * Math.pow(2, (r(t) - 24) / 156), wave: 'sine', amp: 0.025, a: 0.4, s: 1, r: 0.6, pan: -0.2 });
    }

    // ---- scene 7: 3:4 polyrhythm — plucks in threes against a woodblock in fours
    {
      const [a, b] = span(7);
      const three = ['1', '5/4', '3/2'];
      beatsIn(a, b, BAR / 3).forEach((t, i) => {
        N({ t0: t, dur: 0.4, f: 2 * R * J[three[i % 3]] * (Math.floor(i / 12) % 2 ? J['4/3'] : 1), wave: 'tri', amp: 0.085, a: 0.003, decay: 0.35, r: 0.1, pan: -0.35, tilt: 0.1 });
      });
      beatsIn(a, b, BAR / 4).forEach((t, i) => N({ t0: t, dur: 0.08, kind: 'wood', f: i % 4 === 0 ? 1180 : 960, amp: 0.07, a: 0.001, decay: 0.035, r: 0.02, pan: 0.4 }));
      beatsIn(a, b, BAR).forEach((t) => N({ t0: t, dur: 0.3, kind: 'kick', f0: 110, f1: 45, amp: 0.2, a: 0.002, decay: 0.2, r: 0.05 }));
    }

    // ---- scene 8: bouncy bass on root and fifth (dotted), a light snare on 2 and 4
    {
      const [a, b] = span(8);
      const pat = [[0, '1'], [0.75, '1'], [1.5, '3/2'], [2, '1'], [2.75, '2'], [3.5, '3/2']];
      beatsIn(a, b, BAR).forEach((t) => pat.forEach(([o, r]) =>
        N({ t0: t + o * BEAT, dur: BEAT * 0.45, f: R * J[r], wave: 'tri', amp: 0.13, a: 0.005, decay: 0.22, r: 0.08, tilt: 0.2 })));
      beatsIn(a, b, BEAT * 2, BEAT).forEach((t) => N({ t0: t, dur: 0.15, kind: 'snare', amp: 0.06, a: 0.001, decay: 0.08, r: 0.03, pan: 0.15 }));
      beatsIn(a, b, BEAT * 2).forEach((t) => N({ t0: t, dur: 0.3, kind: 'kick', f0: 120, f1: 46, amp: 0.22, a: 0.002, decay: 0.2, r: 0.05 }));
    }

    // ---- scene 9: a bell pattern chosen by the same seed as the stars
    {
      const [a, b] = span(9);
      const seed = curve('seed', '--seed');
      const scale = ['1', '9/8', '5/4', '3/2', '5/3', '2', '9/4', '5/2'];
      const patterns = {};
      const pattern = (s) => {
        if (patterns[s]) return patterns[s];
        const rnd = seeded(s);
        const p = [];
        for (let i = 0; i < 16; i++) p.push(rnd() < 0.62 ? scale[Math.floor(rnd() * scale.length)] : null);
        return (patterns[s] = p);
      };
      beatsIn(a, b, BEAT / 2).forEach((t, i) => {
        const s = Math.round(seed(t));
        const p = pattern(s);
        const r = p[i % 16];
        if (r) N({ t0: t, dur: 1.2, kind: 'bell', f: 4 * R * J[r], amp: 0.06, a: 0.002, decay: 0.6, r: 0.3, pan: ((i * 7) % 5 - 2) * 0.25 });
      });
      N({ t0: a, dur: b - a, f: R * 2, wave: 'saw', amp: 0.02, a: 3, s: 1, r: 2, tilt: 0.9, maxK: 5 });
    }

    // ---- scene 10: climax — every voice, and the Math.sin tone with rising w
    {
      const [a, b] = span(10);
      const prog = [['1', '5/4', '3/2'], ['5/3', '2', '5/2'], ['4/3', '5/3', '2'], ['3/2', '15/8', '9/4']];
      beatsIn(a, b, BAR).forEach((t, i) => {
        const ch = prog[i % 4];
        ch.forEach((r, j) => N({ t0: t, dur: BAR - 0.05, f: R * J[r] * 2, wave: 'saw', amp: 0.03, a: 0.3, s: 0.9, r: 0.5, tilt: 0.5, maxK: 10, pan: (j - 1) * 0.7 }));
        [0, 1.5, 2, 3, 3.5].forEach((o) => N({ t0: t + o * BEAT, dur: BEAT * 0.4, f: R * J[ch[0]] / (J[ch[0]] > 1.4 ? 2 : 1), wave: 'tri', amp: 0.13, a: 0.004, decay: 0.2, r: 0.06, tilt: 0.1 }));
        for (let k = 0; k < 8; k++) N({ t0: t + k * BEAT / 2, dur: 0.2, f: 4 * R * J[ch[k % 3]], wave: 'sine', amp: 0.04, a: 0.003, decay: 0.16, r: 0.05, pan: k % 2 ? 0.5 : -0.5 });
      });
      // lead melody (triangle) — slow, from the chord tones
      const mel = ['3/2', '5/4', '3/2', '2', '5/3', '3/2', '5/4', '9/8', '5/4', '3/2', '2', '9/4', '2', '5/3', '3/2', '5/4'];
      beatsIn(a + BAR * 2, b, BEAT * 2).forEach((t, i) => N({ t0: t, dur: BEAT * 1.8, f: 2 * R * J[mel[i % 16]], wave: 'tri', amp: 0.05, a: 0.05, d: 0.3, s: 0.6, r: 0.3, tilt: 0.2, pan: 0.1 }));
      beatsIn(a, b).forEach((t) => N({ t0: t, dur: 0.3, kind: 'kick', f0: 130, f1: 46, amp: 0.26, a: 0.002, decay: 0.22, r: 0.05 }));
      beatsIn(a, b, BEAT / 2, BEAT / 4).forEach((t) => N({ t0: t, dur: 0.05, kind: 'hat', amp: 0.045, a: 0.001, decay: 0.03, r: 0.02, pan: 0.35 }));
      beatsIn(a, b, BEAT * 2, BEAT).forEach((t) => N({ t0: t, dur: 0.15, kind: 'snare', amp: 0.07, a: 0.001, decay: 0.09, r: 0.03 }));
      // the line  s += Math.sin(w*t);  — w follows the live code curve, 110*w Hz
      const w = curve('wave', '--w');
      const t0 = tOf(10881), t1 = tOf(11041);
      N({ t0, dur: t1 - t0, f: 110, fn: (t) => 110 * w(t), wave: 'sine', amp: 0.16, a: 0.25, s: 1, r: 0.5 });
    }

    // ---- scene 11: low and sparse for the voice: root + 7/4 colour, gentle pulse
    {
      const [a, b] = span(11);
      N({ t0: a, dur: b - a - 0.5, f: R * J['7/4'], wave: 'sine', amp: 0.05, a: 3, s: 1, r: 2, pan: 0.3 });
      N({ t0: a, dur: b - a - 0.5, f: R * 2 * J['5/4'], wave: 'tri', amp: 0.025, a: 4, s: 1, r: 2, tilt: 0.4, pan: -0.3 });
      beatsIn(a, b, BEAT * 2).forEach((t) => N({ t0: t, dur: 0.3, kind: 'kick', f0: 90, f1: 42, amp: 0.13, a: 0.002, decay: 0.22, r: 0.05 }));
    }

    // ---- scene 12: fast sixteenth arpeggio, driving hats, bass on the beat
    {
      const [a, b] = span(12);
      const up = ['1', '5/4', '3/2', '2', '5/2', '2', '3/2', '5/4'];
      const roots = ['1', '4/3', '5/3', '3/2'];
      beatsIn(a, b, BEAT / 4).forEach((t, i) => {
        const rt = J[roots[Math.floor(i / 32) % 4]];
        N({ t0: t, dur: BEAT / 4, f: 2 * R * rt * J[up[i % 8]], wave: 'saw', amp: 0.035, a: 0.002, decay: 0.12, r: 0.04, tilt: 0.5, maxK: 8, pan: Math.sin(i * 0.7) * 0.5 });
      });
      beatsIn(a, b).forEach((t, i) => {
        const rt = J[roots[Math.floor(i / 8) % 4]];
        N({ t0: t, dur: BEAT * 0.5, f: R * rt / (rt > 1.4 ? 2 : 1), wave: 'tri', amp: 0.13, a: 0.004, decay: 0.2, r: 0.06 });
        N({ t0: t, dur: 0.3, kind: 'kick', f0: 130, f1: 46, amp: 0.23, a: 0.002, decay: 0.2, r: 0.05 });
      });
      beatsIn(a, b, BEAT / 4).forEach((t, i) => N({ t0: t, dur: 0.04, kind: 'hat', amp: i % 2 ? 0.025 : 0.045, a: 0.001, decay: 0.025, r: 0.015, pan: 0.3 }));
    }

    // ---- scene 13: tension — 6/5 and 7/4 colours, a slow heartbeat
    {
      const [a, b] = span(13);
      [['1', 0], ['6/5', -0.5], ['3/2', 0.5], ['7/4', 0]].forEach(([r, p], j) =>
        N({ t0: a, dur: b - a - 1.2, f: R * J[r] * 2, wave: j === 3 ? 'sine' : 'saw', amp: j === 3 ? 0.03 : 0.022, a: 4, s: 1, r: 1.2, tilt: 0.7, maxK: 8, pan: p }));
      beatsIn(a, b, BEAT * 2).forEach((t) => {
        N({ t0: t, dur: 0.3, kind: 'kick', f0: 90, f1: 40, amp: 0.2, a: 0.002, decay: 0.2, r: 0.05 });
        N({ t0: t + 0.22, dur: 0.3, kind: 'kick', f0: 80, f1: 40, amp: 0.12, a: 0.002, decay: 0.18, r: 0.05 });
      });
      beatsIn(a, b, BEAT).forEach((t, i) => N({ t0: t, dur: 0.3, f: 4 * R * (i % 2 ? J['7/4'] : J['6/5']), wave: 'sine', amp: 0.02, a: 0.003, decay: 0.2, r: 0.05, pan: i % 2 ? 0.6 : -0.6 }));
    }

    // ---- scene 14: lock-in — everything on the downbeat, tight
    {
      const [a, b] = span(14);
      const prog = [['1', '5/4', '3/2'], ['4/3', '5/3', '2'], ['5/3', '2', '5/2'], ['3/2', '15/8', '9/4']];
      const lock = tOf(15881);
      beatsIn(a, b, BAR).forEach((t, i) => {
        const ch = prog[i % 4];
        ch.forEach((r, j) => N({ t0: t, dur: BAR - 0.05, f: R * J[r] * 2, wave: 'saw', amp: 0.028, a: 0.2, s: 0.9, r: 0.4, tilt: 0.5, maxK: 10, pan: (j - 1) * 0.7 }));
        if (t >= lock - 0.01) for (let k = 0; k < 16; k++) N({ t0: t + k * BEAT / 4, dur: 0.15, f: 2 * R * J[ch[k % 3]] * (k % 8 >= 4 ? 2 : 1), wave: 'tri', amp: 0.04, a: 0.002, decay: 0.1, r: 0.04, pan: k % 2 ? 0.4 : -0.4 });
      });
      beatsIn(a, b).forEach((t) => N({ t0: t, dur: 0.3, kind: 'kick', f0: 130, f1: 46, amp: t >= lock - 0.01 ? 0.26 : 0.14, a: 0.002, decay: 0.2, r: 0.05 }));
      beatsIn(lock, b, BEAT / 2, BEAT / 4).forEach((t) => N({ t0: t, dur: 0.05, kind: 'hat', amp: 0.04, a: 0.001, decay: 0.03, r: 0.02, pan: 0.3 }));
      beatsIn(lock, b, BEAT * 2, BEAT).forEach((t) => N({ t0: t, dur: 0.15, kind: 'snare', amp: 0.065, a: 0.001, decay: 0.09, r: 0.03 }));
    }

    // ---- scene 15: title — wide pad chord, shimmering high partials, no drums
    {
      const [a, b] = span(15);
      [['1', 0], ['3/2', -0.6], ['2', 0.6], ['5/2', -0.3], ['3', 0.3]].forEach(([r, p]) =>
        N({ t0: a, dur: b - a - 0.5, f: R * J[r] * 2, wave: 'saw', amp: 0.028, a: 2.5, s: 1, r: 3, tilt: 0.45, maxK: 12, pan: p }));
      beatsIn(a, b, BEAT / 2).forEach((t, i) => N({ t0: t, dur: 0.5, f: 8 * R * J[['1', '5/4', '3/2', '2'][(i * 3) % 4]], wave: 'sine', amp: 0.012, a: 0.01, decay: 0.4, r: 0.1, pan: Math.sin(i) * 0.8 }));
    }

    // ---- scene 16: everything falls away to the 110 Hz root (the drone above)
    return notes.map(prepare);
  }

  // ---------------------------------------------------------------- engine
  let SCORE = null;
  const BUCKET = 0.25;
  function score() {
    if (SCORE) return SCORE;
    const notes = compose(timelineData());
    const nb = Math.ceil(600 / BUCKET) + 2;
    const buckets = Array.from({ length: nb }, () => []);
    notes.forEach((n, i) => {
      const b0 = Math.max(0, Math.floor(n.t0 / BUCKET));
      const b1 = Math.min(nb - 1, Math.floor((n.t0 + n.len) / BUCKET));
      for (let b = b0; b <= b1; b++) buckets[b].push(i);
    });
    SCORE = { notes, buckets };
    return SCORE;
  }
  /* master: fade-out in scene 16, digital silence from F17940 */
  function master(t) {
    if (t >= SILENCE_FROM || t < 0) return 0;
    return 1;
  }
  function sample(t) {
    const { notes, buckets } = score();
    const g = master(t);
    if (!g) return [0, 0];
    const list = buckets[Math.floor(t / BUCKET)] || [];
    let L = 0, Rr = 0;
    for (let i = 0; i < list.length; i++) {
      const n = notes[list[i]];
      const v = noteValue(n, t);
      if (v) { L += v * n.gl; Rr += v * n.gr; }
    }
    return [L * g, Rr * g];
  }
  function mono(t) { const s = sample(t); return (s[0] + s[1]) / 2; }
  /* the notes sounding at time t, with their current level (for drawing) */
  function notesAt(t) {
    const { notes, buckets } = score();
    return (buckets[Math.floor(t / BUCKET)] || []).map((i) => notes[i])
      .filter((n) => t >= n.t0 && t <= n.t0 + n.len)
      .map((n) => ({ note: n, level: env(n, t - n.t0) * n.amp, f: n.fn ? n.fn(t) : n.f }));
  }

  const Music = {
    SR, FPS, BPM, BEAT, BAR, ROOT, J, SILENCE_FROM,
    sin1, hash, osc, partials, noteValue, sample, mono, notesAt, score, compose, prepare,
    tOf: (F) => (F - 1) / FPS,
  };

  // ---------------------------------------------------------------- render (Node)
  if (typeof module !== 'undefined' && require.main === module) {
    const fs = require('fs');
    const path = require('path');
    const { Worker, isMainThread } = require('worker_threads');
    const os = require('os');
    const total = Math.round(600 * SR);
    const parts = Math.max(1, os.cpus().length);
    const out = path.join(__dirname, 'music.wav');
    const t0 = Date.now();
    const chunk = Math.ceil(total / parts);
    const bufs = new Array(parts);
    let done = 0;
    for (let p = 0; p < parts; p++) {
      const w = new Worker(__filename.replace('music.js', 'render-worker.js'), { workerData: { file: __filename, from: p * chunk, to: Math.min(total, (p + 1) * chunk) } });
      w.on('message', (m) => {
        bufs[p] = Buffer.from(m.buf);
        if (++done === parts) {
          const pcm = Buffer.concat(bufs);
          fs.writeFileSync(out, Buffer.concat([wavHeader(pcm.length, 2, SR), pcm]));
          console.log(`music.wav: ${(total / SR).toFixed(1)} s, ${score().notes.length} notes, rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        }
      });
      w.on('error', (e) => { console.error(e); process.exit(1); });
    }
  }
  function wavHeader(bytes, ch, sr) {
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + bytes, 4); h.write('WAVE', 8); h.write('fmt ', 12);
    h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(sr, 24);
    h.writeUInt32LE(sr * ch * 2, 28); h.writeUInt16LE(ch * 2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(bytes, 40);
    return h;
  }
  Music.wavHeader = wavHeader;
  return Music;
});
