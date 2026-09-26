/* audio/sfx.js — sound effects, also made from waves.
 *
 * Every effect is a short note for the same engine as the music
 * (audio/music.js): typing = short filtered-noise bursts, jump = a square
 * wave with falling pitch, landing = a low sine impulse, and so on.
 *
 * Cues come from two places:
 *   1. every live code line types itself in: one "key" per character
 *      (timeline.json livecode[].type, 2 frames per character)
 *   2. the shots themselves: Shot.init({ id, sfx: [[localFrame, 'type', {gain, pitch}]] })
 *      collected into timeline.json "sfx" by tools/collect.js
 *
 *   node audio/sfx.js   -> audio/sfx.wav
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./music.js'));
  else root.Sfx = factory(root.Music);
})(typeof window !== 'undefined' ? window : globalThis, function (Music) {
  'use strict';
  const FPS = 30;
  const tOf = (F) => (F - 1) / FPS;

  /* the vocabulary: type -> notes (t = start time in s, p = pitch factor, g = gain) */
  const TYPES = {
    key: (t, p, g, i) => [{ t0: t, dur: 0.012, kind: 'noise', w: 2, hp: true, seed: 20 + (i % 7), amp: 0.22 * g, a: 0.0008, decay: 0.008, r: 0.004, pan: ((i * 37) % 9 - 4) * 0.05 },
                          { t0: t, dur: 0.02, f: 1900 * p * (1 + ((i * 13) % 5) * 0.03), wave: 'sine', amp: 0.05 * g, a: 0.0005, decay: 0.006, r: 0.004 }],
    enter: (t, p, g) => [{ t0: t, dur: 0.03, kind: 'noise', w: 2, hp: true, seed: 31, amp: 0.3 * g, a: 0.001, decay: 0.015, r: 0.01 },
                         { t0: t + 0.005, dur: 0.3, kind: 'kick', f0: 140 * p, f1: 50 * p, amp: 0.35 * g, a: 0.002, decay: 0.18, r: 0.05 }],
    jump: (t, p, g) => [{ t0: t, dur: 0.16, f: 880 * p, fn: (x) => 880 * p * Math.pow(0.35, (x - t) / 0.16), wave: 'square', maxK: 9, amp: 0.07 * g, a: 0.004, d: 0.1, s: 0.6, r: 0.05 }],
    land: (t, p, g) => [{ t0: t, dur: 0.3, kind: 'kick', f0: 75 * p, f1: 38 * p, k: 0.08, amp: 0.45 * g, a: 0.002, decay: 0.16, r: 0.05 }],
    snap: (t, p, g, i) => [{ t0: t, dur: 0.04, kind: 'wood', f: 1700 * p * (1 + (i % 4) * 0.06), amp: 0.09 * g, a: 0.001, decay: 0.018, r: 0.01, pan: ((i * 29) % 11 - 5) * 0.12 }],
    pop: (t, p, g) => [{ t0: t, dur: 0.09, f: 600 * p, fn: (x) => 600 * p * (1 + 0.6 * Math.min(1, (x - t) / 0.09)), wave: 'sine', amp: 0.13 * g, a: 0.003, decay: 0.05, r: 0.02 }],
    blip: (t, p, g) => [{ t0: t, dur: 0.06, f: 1320 * p, wave: 'sine', amp: 0.08 * g, a: 0.002, decay: 0.03, r: 0.02 }],
    tick: (t, p, g) => [{ t0: t, dur: 0.02, kind: 'wood', f: 2400 * p, amp: 0.07 * g, a: 0.0005, decay: 0.008, r: 0.005 }],
    whoosh: (t, p, g) => [{ t0: t, dur: 0.45, kind: 'noise', w: 6, seed: 40, amp: 0.16 * g, a: 0.2, d: 0.05, s: 0.8, r: 0.2 }],
    shutter: (t, p, g) => [{ t0: t, dur: 0.012, kind: 'noise', w: 1, hp: true, seed: 50, amp: 0.25 * g, a: 0.0005, decay: 0.006, r: 0.004 },
                           { t0: t + 0.045, dur: 0.018, kind: 'noise', w: 2, seed: 51, amp: 0.2 * g, a: 0.0005, decay: 0.01, r: 0.004 }],
    error: (t, p, g) => [{ t0: t, dur: 0.42, f: 110 * p, wave: 'square', maxK: 15, amp: 0.05 * g, a: 0.005, s: 1, r: 0.06 },
                         { t0: t, dur: 0.42, f: 116.5 * p, wave: 'square', maxK: 15, amp: 0.05 * g, a: 0.005, s: 1, r: 0.06 }],
    ok: (t, p, g) => [{ t0: t, dur: 1.2, kind: 'bell', f: 880 * p, amp: 0.1 * g, a: 0.002, decay: 0.7, r: 0.3 },
                      { t0: t + 0.09, dur: 1.2, kind: 'bell', f: 1320 * p, amp: 0.08 * g, a: 0.002, decay: 0.7, r: 0.3 }],
    swell: (t, p, g) => [{ t0: t, dur: 0.8, f: 220 * p, fn: (x) => 220 * p * Math.pow(2, (x - t) / 0.8), wave: 'sine', amp: 0.08 * g, a: 0.5, s: 1, r: 0.15 }],
    thud: (t, p, g) => [{ t0: t, dur: 0.35, kind: 'kick', f0: 100 * p, f1: 40 * p, amp: 0.35 * g, a: 0.002, decay: 0.2, r: 0.05 }],
    chirp: (t, p, g) => [{ t0: t, dur: 0.12, f: 1100 * p, fn: (x) => 1100 * p * (1 + 0.8 * Math.sin(Math.PI * Math.min(1, (x - t) / 0.12))), wave: 'sine', amp: 0.08 * g, a: 0.005, decay: 0.07, r: 0.03 }],
  };

  function timelineData() {
    if (typeof window !== 'undefined' && window.TIMELINE) return window.TIMELINE;
    return require('../timeline.json');
  }

  /* all cues of the film: [{F, type, gain, pitch}] */
  function cues(T) {
    const list = [];
    for (const lc of T.livecode || []) {
      for (let i = 0; i < lc.line.length; i++) {
        if (lc.line[i] === ' ') continue;
        list.push({ F: lc.type + 2 * i, type: 'key', gain: 0.9, src: 'livecode ' + lc.id });
      }
    }
    for (const c of T.sfx || []) list.push(c);
    return list.sort((a, b) => a.F - b.F);
  }

  let SCORE = null;
  const BUCKET = 0.25;
  function score() {
    if (SCORE) return SCORE;
    const T = timelineData();
    const notes = [];
    cues(T).forEach((c, i) => {
      const make = TYPES[c.type];
      if (!make) throw new Error('unknown sfx type ' + c.type + ' at F' + c.F);
      if (c.F >= 17940) return; // the final silence
      for (const n of make(tOf(c.F), c.pitch || 1, c.gain === undefined ? 1 : c.gain, i)) notes.push(Music.prepare(n));
    });
    const nb = Math.ceil(600 / BUCKET) + 2;
    const buckets = Array.from({ length: nb }, () => []);
    notes.forEach((n, i) => {
      for (let b = Math.max(0, Math.floor(n.t0 / BUCKET)); b <= Math.min(nb - 1, Math.floor((n.t0 + n.len) / BUCKET)); b++) buckets[b].push(i);
    });
    SCORE = { notes, buckets };
    return SCORE;
  }
  function sample(t) {
    if (t >= Music.SILENCE_FROM) return [0, 0];
    const { notes, buckets } = score();
    const list = buckets[Math.floor(t / BUCKET)] || [];
    let L = 0, R = 0;
    for (let i = 0; i < list.length; i++) {
      const n = notes[list[i]];
      const v = Music.noteValue(n, t);
      if (v) { L += v * n.gl; R += v * n.gr; }
    }
    return [L, R];
  }

  const Sfx = { TYPES, cues, score, sample };

  if (typeof module !== 'undefined' && require.main === module) {
    const fs = require('fs');
    const path = require('path');
    const os = require('os');
    const { Worker } = require('worker_threads');
    const SR = 48000;
    const total = Math.round(600 * SR);
    const parts = Math.max(1, os.cpus().length);
    const chunk = Math.ceil(total / parts);
    const bufs = new Array(parts);
    let done = 0;
    const t0 = Date.now();
    for (let p = 0; p < parts; p++) {
      const w = new Worker(path.join(__dirname, 'render-worker.js'), { workerData: { file: __filename, from: p * chunk, to: Math.min(total, (p + 1) * chunk) } });
      w.on('message', (m) => {
        bufs[p] = Buffer.from(m.buf);
        if (++done === parts) {
          const pcm = Buffer.concat(bufs);
          fs.writeFileSync(path.join(__dirname, 'sfx.wav'), Buffer.concat([Music.wavHeader(pcm.length, 2, SR), pcm]));
          console.log(`sfx.wav: ${cues(timelineData()).length} cues, rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        }
      });
      w.on('error', (e) => { console.error(e); process.exit(1); });
    }
  }
  return Sfx;
});
