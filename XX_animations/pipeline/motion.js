// motion.js - natural stick-figure motion for drawStick poses (angles in degrees: [upper, joint relative]).
// Walking is driven by DISTANCE, not time, so the feet do not slide: phase = travelled / strideLength (one full cycle = two steps).
const Motion = {};
Motion.mix = (a, b, k) => Array.isArray(a) ? a.map((v, i) => Motion.mix(v, b[i], k)) : a + (b - a) * k;
Motion.idle = (t) => { const b = Math.sin(t * 2.1); return { lean: 1 + b * .8, armF: [7 + b * 1.5, 12], armB: [-7 - b * 1.5, 12], legF: [5, -2], legB: [-5, -2] }; };
Motion.walk = (phase) => {
  const a = phase * Math.PI * 2, leg = (p) => { const th = 27 * Math.sin(p), sw = Math.max(0, Math.cos(p)); return [th + 8 * sw, -(3 + 58 * sw * sw)]; };
  const arm = (p) => [-24 * Math.sin(p), 16 + 16 * Math.max(0, -Math.sin(p))];
  return { lean: 5 + Math.sin(a * 2) * .8, armF: arm(a), armB: arm(a + Math.PI), legF: leg(a), legB: leg(a + Math.PI) };
};
// blend between standing and walking; amt 0..1
Motion.move = (t, phase, amt) => { const i = Motion.idle(t), w = Motion.walk(phase), o = {}; for (const k in w) o[k] = Motion.mix(i[k], w[k], amt); return o; };
// distance travelled and speed share for a move from 0..dist between t0 and t1 with soft start and stop
Motion.travel = (t, t0, t1, ramp = .35) => {
  const T = t1 - t0, v = 1 / (T - ramp), u = t - t0;
  if (u <= 0) return { p: 0, amt: 0 };
  if (u >= T) return { p: 1, amt: 0 };
  if (u < ramp) return { p: v * u * u / (2 * ramp), amt: u / ramp };
  if (u > T - ramp) { const r = T - u; return { p: 1 - v * r * r / (2 * ramp), amt: r / ramp }; }
  return { p: v * (u - ramp / 2), amt: 1 };
};
