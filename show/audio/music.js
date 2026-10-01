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
 * 120 BPM at 40 fps = 20 frames per beat. Every scene has its own character (see
 * timeline.json "music"). Silence from F23921.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('../lib/ease.js'), require('../lib/seeded.js'));
  else root.Music = factory(root.Ease, root.seeded);
})(typeof window !== 'undefined' ? window : globalThis, function (Ease, seeded) {
  'use strict';

  const SR = 48000;
  const FPS = 40;
  const BPM = 120;
  const BEAT = 60 / BPM;          // 0.5 s = 20 frames
  const BAR = 4 * BEAT;           // 2 s = 80 frames
  const ROOT = 110;               // A2
  const J = {                     // just-intonation ratios
    '1': 1, '9/8': 9 / 8, '6/5': 6 / 5, '5/4': 5 / 4, '4/3': 4 / 3, '3/2': 3 / 2,
    '5/3': 5 / 3, '7/4': 7 / 4, '15/8': 15 / 8, '2': 2, '9/4': 9 / 4, '5/2': 5 / 2, '3': 3,
  };
  const SILENCE_FROM = (23921 - 1) / FPS;   // F23921 -> exactly 598.000 s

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
    const shotT = (id) => tOf(T.shots.find((s) => s.id === id).start);
    const shotEnd = (id) => { const s = T.shots.find((x) => x.id === id); return tOf(s.start + s.frames); };
    const lineT = (id) => tOf(T.narration.find((l) => l.id === id).start);
    const R = ROOT;
    const lc = (id) => (T.livecode || []).find((l) => l.id === id);
    const curve = (id, prop) => (t) => Ease.keys(lc(id).keys[prop].map((k) => ({ f: k.F, v: k.v, ease: k.ease || 'inOutCubic' })), t * FPS + 1);
    const beatsIn = (t0, t1, step = BEAT, off = 0) => { const r = []; for (let t = t0 + off; t < t1 - 1e-6; t += step) r.push(t); return r; };
    const kick = (t, amp, f0 = 120, f1 = 46) => N({ t0: t, dur: 0.3, kind: 'kick', f0, f1, amp, a: 0.002, decay: 0.2, r: 0.05 });
    const hat = (t, amp, pan = 0.3) => N({ t0: t, dur: 0.05, kind: 'hat', amp, a: 0.001, decay: 0.03, r: 0.02, pan });
    const pluck = (t, f, amp, o = {}) => N(Object.assign({ t0: t, dur: BEAT / 2, f, wave: 'tri', amp, a: 0.004, decay: 0.28, r: 0.1, tilt: 0.15 }, o));
    const bell = (t, f, amp, o = {}) => N(Object.assign({ t0: t, dur: 1.2, kind: 'bell', f, amp, a: 0.002, decay: 0.6, r: 0.3 }, o));
    const CH = [['1', '5/4', '3/2'], ['4/3', '5/3', '2'], ['5/3', '2', '5/2'], ['3/2', '15/8', '9/4']];   // I IV vi V

    const [s1a] = span(1);
    const [s13a] = span(13);

    // ---- the root drone: the whole film, loud while it is alone (scenes 1, 13), a quiet floor underneath
    const s3a = span(3)[0];
    const droneLevel = (t) => t < s3a ? 0.8 : t < s3a + 6 ? 0.8 - 0.45 * (t - s3a) / 6 : t < s13a ? 0.35 : t < s13a + 4 ? 0.35 + 0.65 * (t - s13a) / 4 : 1;
    N({ t0: s1a + 0.3, dur: SILENCE_FROM - s1a - 0.3 - 3, f: R, wave: 'sine', amp: 0.22, a: 12, d: 0.1, s: 1, r: 3.5, pan: 0, ampFn: droneLevel });
    // a slightly detuned twin makes the drone breathe (slow beating)
    N({ t0: s1a + 2, dur: span(2)[0] - s1a, f: R * 1.0035, wave: 'sine', amp: 0.07, a: 10, s: 1, r: 4, pan: 0.15 });
    N({ t0: s3a, dur: s13a - s3a + 2, f: R / 2, wave: 'tri', amp: 0.07, a: 6, s: 1, r: 6, tilt: 0.3 });

    // ---- 1: wake-up: sparkle when the eyes open, the fifth for the title card
    {
      const eyes = shotT(2) + 3.2, title = shotT(4);
      [[0, 8], [0.35, 10], [0.7, 12]].forEach(([o, h], i) => bell(eyes + o, R * h, 0.05 - i * 0.01, { pan: i % 2 ? 0.4 : -0.4, decay: 0.9 }));
      N({ t0: shotT(2) + 1, dur: 3, f: R * 4, wave: 'sine', amp: 0.025, a: 1.6, s: 1, r: 1.2, pan: 0.3 });   // the antenna's high note
      N({ t0: title - 2, dur: span(2)[0] - title + 4, f: R * J['3/2'], wave: 'tri', amp: 0.08, a: 3, s: 1, r: 3, pan: 0.25, tilt: 0.4 });
      N({ t0: title - 2, dur: span(2)[0] - title + 4, f: R * J['3/2'] * 1.004, wave: 'sine', amp: 0.035, a: 3, s: 1, r: 3, pan: -0.25 });
    }

    // ---- 2: the map: the pulse begins, plucked rising arpeggio per device
    {
      const [a, b] = span(2);
      N({ t0: a, dur: b - a + 3, f: R * J['3/2'], wave: 'tri', amp: 0.07, a: 2, s: 1, r: 3, pan: 0.25, tilt: 0.4 });
      beatsIn(a + 2, b).forEach((t, i) => kick(t, 0.18 * Math.min(1, (i + 1) / 6)));
      const up = ['1', '5/4', '3/2', '2', '5/2', '2', '3/2', '5/4'];
      beatsIn(a + BAR, b, BEAT / 2).forEach((t, i) => pluck(t, 2 * R * J[up[i % 8]], 0.06, { pan: i % 2 ? 0.45 : -0.45 }));
      // sync lines: a quiet shimmer in the sync shot
      const t0 = shotT(11), t1 = shotEnd(11);
      N({ t0, dur: t1 - t0, f: R * 8, wave: 'sine', amp: 0.012, a: 1, s: 1, r: 1.5, pan: -0.3 });
      N({ t0, dur: t1 - t0, f: R * 8 * 1.0045, wave: 'sine', amp: 0.012, a: 1, s: 1, r: 1.5, pan: 0.3 });
    }

    // ---- 3: warm triangle bass, soft kick, sync blips; the slide is a rising sine
    {
      const [a, b] = span(3);
      beatsIn(a, b).forEach((t) => kick(t, 0.15));
      beatsIn(a, b, BEAT * 2).forEach((t, i) => N({ t0: t, dur: BEAT * 1.7, f: [R, R, R * J['3/2'] / 2 * 2, R * J['4/3']][i % 4], wave: 'tri', amp: 0.14, a: 0.02, d: 0.3, s: 0.5, r: 0.2, tilt: 0.25 }));
      beatsIn(a, b, BEAT, BEAT / 2).forEach((t, i) => pluck(t, 4 * R * J[['1', '3/2', '5/4', '2'][i % 4]], 0.035, { wave: 'sine', decay: 0.18, pan: i % 2 ? 0.5 : -0.5 }));
      const x = curve('translate', '--x');
      const t0 = tOf(lc('translate').keys['--x'][1].F), t1 = tOf(lc('translate').keys['--x'][2].F);
      N({ t0, dur: t1 - t0, f: 220, fn: (t) => 220 * Math.pow(2, x(t) / 640), wave: 'sine', amp: 0.07, a: 0.2, s: 1, r: 0.4, pan: 0.2 });
      N({ t0, dur: t1 - t0, f: 440, fn: (t) => 440 * Math.pow(2, x(t) / 640), wave: 'tri', amp: 0.025, a: 0.2, s: 1, r: 0.4, pan: -0.2 });
    }

    // ---- 4: minimal: a woodblock tick on every beat, a low sine on every bar, a chord when the menu opens
    {
      const [a, b] = span(4);
      beatsIn(a, b).forEach((t, i) => N({ t0: t, dur: 0.08, kind: 'wood', f: i % 4 === 0 ? 1180 : 960, amp: 0.07, a: 0.001, decay: 0.035, r: 0.02, pan: 0.3 }));
      beatsIn(a, b, BAR).forEach((t, i) => N({ t0: t, dur: BAR * 0.9, f: R / 2 * [1, 1, 4 / 3, 3 / 2][i % 4], wave: 'sine', amp: 0.16, a: 0.03, s: 0.8, r: 0.4 }));
      const open = shotT(25);
      [['1', -0.4], ['3/2', 0], ['2', 0.4], ['5/2', 0.2]].forEach(([r, p]) => N({ t0: open, dur: b - open - 0.2, f: R * 2 * J[r], wave: 'sine', amp: 0.028, a: 1.2, s: 1, r: 1.5, pan: p }));
    }

    // ---- 5: a clearly different sound for every model
    {
      const [a, b] = span(5);
      const sections = { stairs: [a, shotT(32)], haiku: [shotT(32), shotT(34)], sonnet: [shotT(34), shotT(36)], opus: [shotT(36), shotT(38)], fable: [shotT(38), shotT(41)], mythos: [shotT(41), shotT(42)], size: [shotT(42), b] };
      // the stairs: a rising pad note per step (hops at the live code keys)
      {
        const [t0, t1] = sections.stairs;
        beatsIn(t0, t1, BEAT).forEach((t) => kick(t, 0.14));
        const ys = lc('stairs').keys['--y'];
        [[0, '1'], [1, '5/4'], [2, '3/2'], [3, '2']].forEach(([i, r]) => {
          const tt = i === 0 ? shotT(31) + 0.5 : tOf(ys.find((k) => k.v === -80 * i).F);
          N({ t0: tt, dur: shotEnd(31) - tt + 0.3, f: R * 2 * J[r], wave: 'tri', amp: 0.05, a: 0.05, s: 0.8, r: 0.8, pan: (i - 1.5) * 0.35, tilt: 0.3 });
        });
      }
      // HAIKU: thin bright sine plucks on fast sixteenths, tiny hats, no pad
      {
        const [t0, t1] = sections.haiku;
        const sc5 = ['1', '9/8', '5/4', '3/2', '5/3', '2'];
        beatsIn(t0, t1, BEAT / 4).forEach((t, i) => {
          pluck(t, 8 * R * J[sc5[(i * 5 + (i >> 3)) % 6]], i % 4 === 0 ? 0.034 : 0.022, { dur: 0.12, wave: 'sine', decay: 0.07, r: 0.03, pan: Math.sin(i * 1.3) * 0.6 });
          if (i % 2) hat(t, 0.025, 0.5);
        });
        beatsIn(t0, t1, BEAT * 2).forEach((t) => kick(t, 0.1, 150, 60));
      }
      // SONNET: warm triangle chords on a steady groove (I IV vi V), kick on 1 and 3
      {
        const [t0, t1] = sections.sonnet;
        beatsIn(t0, t1, BAR).forEach((t, i) => {
          CH[i % 4].forEach((r, j) => N({ t0: t, dur: BAR - 0.05, f: R * J[r] * 2, wave: 'tri', amp: 0.06, a: 0.04, d: 0.3, s: 0.8, r: 0.3, tilt: 0.3, pan: (j - 1) * 0.5 }));
          N({ t0: t, dur: BAR - 0.05, f: R * J[CH[i % 4][0]], wave: 'tri', amp: 0.12, a: 0.02, s: 0.9, r: 0.2, tilt: 0.2 });
        });
        beatsIn(t0, t1, BEAT * 2).forEach((t) => kick(t, 0.2, 110, 45));
        beatsIn(t0, t1, BEAT, BEAT / 2).forEach((t) => hat(t, 0.04, 0.3));
      }
      // OPUS: deep sawtooth pad low in the register, slow sine bass, a sparse heartbeat
      {
        const [t0, t1] = sections.opus;
        beatsIn(t0, t1, BAR * 2).forEach((t, i) => {
          [R / 2, R * J['3/2'] / 2, R * J['6/5']].forEach((f, j) => N({ t0: t, dur: BAR * 2 - 0.05, f: f * (j === 2 ? 1 : 1), wave: 'saw', amp: 0.034, a: 1.4, d: 0.5, s: 0.85, r: 1.5, tilt: 0.8, maxK: 7, pan: (j - 1) * 0.6 }));
          N({ t0: t, dur: BAR * 2 - 0.1, f: R / 2 * (i % 2 ? 4 / 3 : 1), wave: 'sine', amp: 0.2, a: 0.2, s: 0.9, r: 0.8 });
        });
        beatsIn(t0, t1, BAR).forEach((t) => { kick(t, 0.13, 80, 38); kick(t + 0.3, 0.07, 70, 38); });
        beatsIn(t0 + BAR, t1, BAR * 2, BEAT * 2.5).forEach((t, i) => N({ t0: t, dur: 1.5, f: R * J[['3/2', '6/5', '5/4'][i % 3]], wave: 'sine', amp: 0.05, a: 0.02, decay: 0.8, r: 0.5, pan: 0.3 }));
      }
      // FABLE: wide stacked fifths and octaves, a slow rising arpeggio of bells
      {
        const [t0, t1] = sections.fable;
        beatsIn(t0, t1, BAR * 2).forEach((t, i) => {
          [['1', -0.7], ['3/2', -0.35], ['2', 0], ['3', 0.35], ['4', 0.7]].forEach(([r, p], j) => N({ t0: t, dur: BAR * 2 + 0.3, f: R * J[r] * (i % 2 ? 1 : 1), wave: 'saw', amp: 0.028, a: 1.2, d: 0.5, s: 0.9, r: 1.4, tilt: 0.5, maxK: 9, pan: p }));
        });
        const up = ['1', '3/2', '2', '3', '4', '3', '2', '3/2'];
        beatsIn(t0 + BAR, t1, BEAT * 2).forEach((t, i) => bell(t, R * 2 * J[up[i % 8]], 0.05, { decay: 0.9, pan: Math.sin(i) * 0.6 }));
        beatsIn(t0, t1, BEAT * 4).forEach((t) => kick(t, 0.2, 90, 40));
      }
      // MYTHOS: a held dissonant 7/4 over a locked drone
      {
        const [t0, t1] = sections.mythos;
        N({ t0, dur: t1 - t0 + 0.2, f: R * J['7/4'], wave: 'sine', amp: 0.075, a: 1.5, s: 1, r: 1, pan: 0.3 });
        N({ t0, dur: t1 - t0 + 0.2, f: R * J['7/4'] * 1.012, wave: 'sine', amp: 0.05, a: 1.5, s: 1, r: 1, pan: -0.3 });
        N({ t0, dur: t1 - t0 + 0.2, f: R * 1.06, wave: 'saw', amp: 0.025, a: 2, s: 1, r: 1, tilt: 0.9, maxK: 5 });
        beatsIn(t0, t1, BEAT * 2).forEach((t) => N({ t0: t, dur: 0.06, kind: 'wood', f: 700, amp: 0.05, a: 0.001, decay: 0.03, r: 0.02, pan: -0.4 }));
      }
      // the point: back to a warm major chord
      {
        const [t0, t1] = sections.size;
        ['1', '5/4', '3/2', '2'].forEach((r, j) => N({ t0, dur: t1 - t0, f: R * J[r] * 2, wave: 'tri', amp: 0.05, a: 0.1, s: 1, r: 0.8, pan: (j - 1.5) * 0.4 }));
        beatsIn(t0, t1).forEach((t) => kick(t, 0.17));
      }
    }

    // ---- 6: more voices as the dial turns up (levels follow the live code curve)
    {
      const [a, b] = span(6);
      const lv = lc('dial').keys['--dial'];
      const tm = [lv[1].F, lv[3].F, lv[5].F, lv[7].F, lv[9].F].map(tOf);       // when each detent is reached (Low, Medium, High, Extra high, Max)
      const tEnd = tOf(lv[lv.length - 1].F);
      const tFade = tEnd + 4;
      // before the live shot: only a quiet root and a slow breath
      N({ t0: a, dur: tm[0] - a + 0.5, f: R * 2, wave: 'sine', amp: 0.03, a: 3, s: 1, r: 1.2, pan: -0.3 });
      // Low: the drone alone (+ a soft sub); Medium +fifth; High +third and pulse; Extra high +arpeggio; Max +pad, hats, bass
      const hold = tFade;
      N({ t0: tm[0], dur: hold - tm[0], f: R / 2, wave: 'tri', amp: 0.09, a: 0.8, s: 1, r: 1.5, tilt: 0.3 });
      N({ t0: tm[1], dur: hold - tm[1], f: R * J['3/2'], wave: 'tri', amp: 0.075, a: 0.4, s: 1, r: 1.5, pan: 0.3, tilt: 0.3 });
      N({ t0: tm[2], dur: hold - tm[2], f: R * 2 * J['5/4'], wave: 'sine', amp: 0.06, a: 0.4, s: 1, r: 1.5, pan: -0.3 });
      beatsIn(tm[2], tFade).forEach((t) => kick(t, 0.13));
      beatsIn(tm[3], tOf(lv[lv.length - 2].F), BEAT / 2).forEach((t, i) => pluck(t, 2 * R * J[['1', '5/4', '3/2', '2', '5/2', '2', '3/2', '5/4'][i % 8]], 0.045, { pan: i % 2 ? 0.5 : -0.5 }));
      beatsIn(tm[4], tOf(lv[lv.length - 2].F)).forEach((t, i) => {
        CH[Math.floor(i / 4) % 4].forEach((r, j) => (i % 4 === 0) && N({ t0: t, dur: BAR - 0.05, f: R * J[r] * 2, wave: 'saw', amp: 0.03, a: 0.1, s: 0.9, r: 0.3, tilt: 0.5, maxK: 9, pan: (j - 1) * 0.7 }));
        hat(t + BEAT / 2, 0.04);
        hat(t + BEAT / 4, 0.02);
        N({ t0: t, dur: BEAT * 0.45, f: R * J[CH[Math.floor(i / 4) % 4][0]] / (CH[Math.floor(i / 4) % 4][0] === '3/2' ? 2 : 1), wave: 'tri', amp: 0.12, a: 0.004, decay: 0.2, r: 0.06 });
      });
      // a tone that follows the dial: 110 * 2^(dial / 270)
      const d = curve('dial', '--dial');
      const t0 = tm[0], t1 = tEnd;
      N({ t0, dur: t1 - t0, f: 220, fn: (t) => 220 * Math.pow(2, d(t) / 270), wave: 'sine', amp: 0.04, a: 0.4, s: 1, r: 0.6, pan: 0.15 });
      // after the sweep the music settles on the High voicing
      N({ t0: tEnd - 1, dur: b - tEnd, f: R * J['3/2'], wave: 'tri', amp: 0.05, a: 0.5, s: 1, r: 1.5, pan: 0.3, tilt: 0.3 });
      beatsIn(tEnd, b).forEach((t) => kick(t, 0.11));
    }

    // ---- 7: sparse and airy: sine "thoughts" with a decaying echo
    {
      const [a, b] = span(7);
      const rnd = seeded(7);
      const sc7 = ['1', '9/8', '5/4', '3/2', '5/3', '2'];
      beatsIn(a, b, BEAT * 2).forEach((t, i) => {
        if (rnd() < 0.3) return;
        const f = 4 * R * J[sc7[Math.floor(rnd() * sc7.length)]];
        const pan = rnd() * 1.4 - 0.7;
        [[0, 1], [0.375, 0.5], [0.75, 0.25], [1.125, 0.12]].forEach(([dt, g]) => N({ t0: t + dt, dur: 0.4, f, wave: 'sine', amp: 0.045 * g, a: 0.004, decay: 0.3, r: 0.1, pan }));
      });
      N({ t0: a, dur: b - a, f: R * J['3/2'], wave: 'sine', amp: 0.04, a: 3, s: 1, r: 3, pan: 0.2 });
      const sc_ = curve('bubble', '--sc');
      const t0 = tOf(lc('bubble').keys['--sc'][1].F), t1 = tOf(lc('bubble').keys['--sc'][4].F);
      N({ t0, dur: t1 - t0, f: 330, fn: (t) => 330 * sc_(t), wave: 'sine', amp: 0.05, a: 0.3, s: 1, r: 0.6, pan: -0.2 });
    }

    // ---- 8: a terminal rhythm: muted plucks on sixteenths, triangle bass, kick on 1 and 3
    {
      const [a, b] = span(8);
      const acc = [1, 0.35, 0.5, 0.35, 0.8, 0.35, 0.5, 0.35, 0.9, 0.35, 0.5, 0.6, 0.8, 0.35, 0.5, 0.35];
      const seq = ['1', '3/2', '2', '3/2', '5/4', '3/2', '2', '5/2', '1', '3/2', '2', '3/2', '4/3', '5/3', '2', '5/3'];
      beatsIn(a, b, BEAT / 4).forEach((t, i) => pluck(t, 2 * R * J[seq[i % 16]], 0.04 * acc[i % 16], { dur: 0.1, wave: 'tri', decay: 0.07, r: 0.03, tilt: 0.3, pan: Math.sin(i * 0.5) * 0.4 }));
      beatsIn(a, b, BAR).forEach((t, i) => [[0, '1'], [0.75, '1'], [1.5, '3/2'], [2, '1'], [2.75, '2'], [3.5, '3/2']].forEach(([o, r]) =>
        N({ t0: t + o * BEAT, dur: BEAT * 0.45, f: R * J[r] / (J[r] > 1.9 ? 2 : 1), wave: 'tri', amp: 0.12, a: 0.005, decay: 0.22, r: 0.08, tilt: 0.2 })));
      beatsIn(a, b, BEAT * 2).forEach((t) => kick(t, 0.2));
      beatsIn(a, b, BEAT * 2, BEAT).forEach((t) => N({ t0: t, dur: 0.15, kind: 'snare', amp: 0.05, a: 0.001, decay: 0.08, r: 0.03, pan: 0.15 }));
    }

    // ---- 9: bright and light: bell arpeggio in a major mode, shimmering sine, soft kick after the export
    {
      const [a, b] = span(9);
      const up = ['1', '5/4', '3/2', '2', '5/2', '2', '3/2', '5/4'];
      beatsIn(a, b, BEAT / 2).forEach((t, i) => bell(t, 4 * R * J[up[i % 8]], 0.045, { decay: 0.5, pan: Math.sin(i * 0.9) * 0.6 }));
      N({ t0: a, dur: b - a, f: R * 8, wave: 'sine', amp: 0.012, a: 2, s: 1, r: 2, pan: 0.5 });
      N({ t0: a, dur: b - a, f: R * 8 * 1.005, wave: 'sine', amp: 0.012, a: 2, s: 1, r: 2, pan: -0.5 });
      beatsIn(a, b, BAR).forEach((t, i) => N({ t0: t, dur: BAR - 0.05, f: R * J[CH[i % 4][0]] / (CH[i % 4][0] === '3/2' ? 2 : 1), wave: 'tri', amp: 0.1, a: 0.02, s: 0.8, r: 0.3, tilt: 0.2 }));
      beatsIn(shotT(72), b).forEach((t) => kick(t, 0.14));
    }

    // ---- 10: calm hum and a steady clock tick; the melody drops an octave when the lid closes
    {
      const [a, b] = span(10);
      const lidT = tOf(lc('lid').keys['--lid'][2].F);
      N({ t0: a, dur: b - a, f: R * J['3/2'], wave: 'sine', amp: 0.06, a: 3, s: 1, r: 3, pan: 0.25 });
      N({ t0: a, dur: b - a, f: R * 2 * J['5/4'], wave: 'sine', amp: 0.035, a: 4, s: 1, r: 3, pan: -0.25 });
      beatsIn(a, b, BEAT).forEach((t, i) => N({ t0: t, dur: 0.05, kind: 'wood', f: i % 2 ? 1500 : 1900, amp: 0.045, a: 0.001, decay: 0.02, r: 0.01, pan: 0.2 }));
      const mel = ['3/2', '5/4', '3/2', '2', '5/3', '3/2', '5/4', '9/8'];
      beatsIn(a + BAR, b, BEAT * 2).forEach((t, i) => bell(t, (t >= lidT ? 2 : 4) * R * J[mel[i % 8]], 0.05, { decay: 0.7, pan: 0.15 }));
      beatsIn(a, b, BAR).forEach((t, i) => N({ t0: t, dur: BAR - 0.05, f: R * J[CH[i % 4][0]] / (CH[i % 4][0] === '3/2' ? 2 : 1), wave: 'tri', amp: t >= lidT ? 0.07 : 0.1, a: 0.04, s: 0.8, r: 0.4, tilt: 0.3 }));
    }

    // ---- 11: the quiz: a fast sixteenth saw arpeggio, hats, driving kick, a bell on every verdict
    {
      const [a, b] = span(11);
      const up = ['1', '5/4', '3/2', '2', '5/2', '2', '3/2', '5/4'];
      const roots = ['1', '4/3', '5/3', '3/2'];
      beatsIn(a, b, BEAT / 4).forEach((t, i) => {
        const rt = J[roots[Math.floor(i / 16) % 4]];
        N({ t0: t, dur: BEAT / 4, f: 2 * R * rt * J[up[i % 8]], wave: 'saw', amp: 0.034, a: 0.002, decay: 0.12, r: 0.04, tilt: 0.5, maxK: 8, pan: Math.sin(i * 0.7) * 0.5 });
        hat(t, i % 2 ? 0.022 : 0.04);
      });
      beatsIn(a, b).forEach((t, i) => {
        const rt = J[roots[Math.floor(i / 4) % 4]];
        N({ t0: t, dur: BEAT * 0.5, f: R * rt / (rt > 1.4 ? 2 : 1), wave: 'tri', amp: 0.12, a: 0.004, decay: 0.2, r: 0.06 });
        kick(t, 0.22, 130, 46);
      });
      ['n115', 'n118', 'n121', 'n124'].forEach((id, i) => bell(lineT(id), 4 * R * J[['3/2', '2', '5/4', '5/2'][i]], 0.09, { decay: 0.8 }));
    }

    // ---- 12: the music strips down to its mathematics: a sine, then its harmonics one by one (a saw built from sines)
    {
      const [a, b] = span(12);
      N({ t0: a, dur: b - a, f: R, wave: 'sine', amp: 0.1, a: 0.5, s: 1, r: 1, pan: 0 });
      const tH = shotT(97);
      for (let k = 2; k <= 8; k++) {
        const t0 = a + (k - 1) * BAR * 1.5;
        N({ t0, dur: b - t0, f: R * k, wave: 'sine', amp: 0.1 / k, a: 0.8, s: 1, r: 1, pan: ((k % 3) - 1) * 0.5 });
      }
      beatsIn(a, b).forEach((t) => kick(t, 0.13));
      bell(lineT('n132'), 4 * R * J['5/4'], 0.1, { decay: 0.9 });
      bell(lineT('n132') + 0.12, 4 * R * J['3/2'], 0.08, { decay: 0.9 });
      beatsIn(tH, b, BEAT * 2).forEach((t, i) => N({ t0: t, dur: 0.3, f: 2 * R * J[['1', '5/4', '3/2', '2'][i % 4]], wave: 'sine', amp: 0.035, a: 0.004, decay: 0.2, r: 0.05, pan: 0.3 }));
    }

    // ---- 13: everything falls away to the 110 Hz root (the drone above); nothing else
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
  /* master: digital silence from F23921 */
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
