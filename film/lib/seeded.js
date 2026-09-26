/* lib/seeded.js — deterministic randomness.
 * seeded(42) returns a function that yields the same sequence of numbers in
 * [0, 1) on every run, on every machine. Math.random is disabled (clock.js).
 * Algorithm: mulberry32.
 */
(function (root) {
  'use strict';
  function seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* helpers on top of a generator */
  seeded.range = (rnd, a, b) => a + (b - a) * rnd();
  seeded.int = (rnd, a, b) => Math.floor(a + (b - a + 1) * rnd());
  seeded.pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
  if (typeof module !== 'undefined' && module.exports) module.exports = seeded;
  else root.seeded = seeded;
})(typeof window !== 'undefined' ? window : globalThis);
