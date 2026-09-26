/* lib/ease.js — easing curves and keyframe interpolation for JS-driven motion.
 * The same names are used in timeline.json ("ease": "inOutCubic").
 * CSS shots use the matching cubic-bezier() values from theme.css.
 */
(function (root) {
  'use strict';
  const PI = Math.PI;
  const c1 = 1.70158, c3 = c1 + 1, c2 = c1 * 1.525;

  const E = {
    linear: (x) => x,
    inQuad: (x) => x * x,
    outQuad: (x) => 1 - (1 - x) * (1 - x),
    inOutQuad: (x) => (x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
    inCubic: (x) => x * x * x,
    outCubic: (x) => 1 - Math.pow(1 - x, 3),
    inOutCubic: (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
    inQuart: (x) => x * x * x * x,
    outQuart: (x) => 1 - Math.pow(1 - x, 4),
    inOutQuart: (x) => (x < .5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2),
    outQuint: (x) => 1 - Math.pow(1 - x, 5),
    inOutSine: (x) => -(Math.cos(PI * x) - 1) / 2,
    inSine: (x) => 1 - Math.cos((x * PI) / 2),
    outSine: (x) => Math.sin((x * PI) / 2),
    inExpo: (x) => (x === 0 ? 0 : Math.pow(2, 10 * x - 10)),
    outExpo: (x) => (x === 1 ? 1 : 1 - Math.pow(2, -10 * x)),
    inOutExpo: (x) => (x === 0 ? 0 : x === 1 ? 1 : x < .5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2),
    outBack: (x) => 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2),
    inBack: (x) => c3 * x * x * x - c1 * x * x,
    inOutBack: (x) => (x < .5
      ? (Math.pow(2 * x, 2) * ((c2 + 1) * 2 * x - c2)) / 2
      : (Math.pow(2 * x - 2, 2) * ((c2 + 1) * (x * 2 - 2) + c2) + 2) / 2),
    outElastic: (x) => (x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - .75) * (2 * PI / 3)) + 1),
    outBounce: (x) => {
      const n1 = 7.5625, d1 = 2.75;
      if (x < 1 / d1) return n1 * x * x;
      if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + .75;
      if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + .9375;
      return n1 * (x -= 2.625 / d1) * x + .984375;
    },
    step: (x) => (x < 1 ? 0 : 1),
  };

  /* cubic-bezier(x1,y1,x2,y2) as a function, like CSS */
  E.bezier = function (x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (u) => ((ax * u + bx) * u + cx) * u;
    const sy = (u) => ((ay * u + by) * u + cy) * u;
    const dx = (u) => (3 * ax * u + 2 * bx) * u + cx;
    return (x) => {
      let u = x;
      for (let i = 0; i < 8; i++) {
        const e = sx(u) - x;
        if (Math.abs(e) < 1e-6) break;
        const d = dx(u);
        if (Math.abs(d) < 1e-6) break;
        u -= e / d;
      }
      return sy(Math.max(0, Math.min(1, u)));
    };
  };

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;

  /* progress of x between a and b, eased */
  function prog(x, a, b, ease = 'inOutCubic') {
    const k = clamp((x - a) / (b - a));
    return (typeof ease === 'function' ? ease : E[ease])(k);
  }

  /* keyframes: [{f, v, ease}] — ease belongs to the segment that ENDS at this key.
     v may be a number or an array of numbers. */
  function keys(list, f) {
    if (f <= list[0].f) return list[0].v;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i];
      if (f <= b.f) {
        const k = prog(f, a.f, b.f, b.ease || 'inOutCubic');
        if (Array.isArray(a.v)) return a.v.map((v, j) => lerp(v, b.v[j], k));
        return lerp(a.v, b.v, k);
      }
    }
    return list[list.length - 1].v;
  }

  const api = { E, clamp, lerp, prog, keys };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ease = api;
})(typeof window !== 'undefined' ? window : globalThis);
