// Time, easing, springs, tracks and seeded chance. Everything is a pure function of time, so any frame can be drawn on its own.
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, k) => Array.isArray(a) ? a.map((v, i) => v + ((b[i] ?? v) - v) * k) : a + (b - a) * k;
export const TAU = Math.PI * 2, RAD = Math.PI / 180;

const back = s => x => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
export const ease = {
  linear: x => x, step: x => x >= 1 ? 1 : 0, hold: () => 0,
  inQuad: x => x * x, outQuad: x => 1 - (1 - x) ** 2, inOutQuad: x => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2,
  inCubic: x => x ** 3, outCubic: x => 1 - (1 - x) ** 3, inOutCubic: x => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2,
  inQuart: x => x ** 4, outQuart: x => 1 - (1 - x) ** 4, inOutQuart: x => x < .5 ? 8 * x ** 4 : 1 - (2 - 2 * x) ** 4 / 2,
  inExpo: x => x <= 0 ? 0 : 2 ** (10 * x - 10), outExpo: x => x >= 1 ? 1 : (1 - 2 ** (-10 * x)) / (1 - 2 ** -10),
  inOutSine: x => .5 - Math.cos(Math.PI * x) / 2, inSine: x => 1 - Math.cos(x * Math.PI / 2), outSine: x => Math.sin(x * Math.PI / 2),
  outBack: back(1.70158), outBackSoft: back(.9), outBackHard: back(3), inBack: x => 2.70158 * x ** 3 - 1.70158 * x * x
};
const E = e => typeof e === 'function' ? e : ease[e] || ease.linear;
/** Progress 0..1 of t between a and b, eased. */
export const seg = (t, a, b, e = 'linear') => E(e)(clamp((t - a) / (b - a || 1e-9)));
/** Value from a to b while t runs from t0 to t1. */
export const go = (t, t0, t1, a, b, e = 'inOutCubic') => mix(a, b, seg(t, t0, t1, e));
/** Keyframes [[time, value, ease into this key], ...]; values are numbers or arrays. */
export function track(t, keys, def = 'inOutCubic') {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [a, A] = keys[i - 1], [b, B, e] = keys[i]; return mix(A, B, E(e || def)((t - a) / (b - a))); }
  return keys.at(-1)[1];
}
/** Measured curve: dense samples [time, value, time, value, ...] joined smoothly (monotone cubic). */
export function curve(t, flat) {
  const n = flat.length / 2, X = i => flat[2 * i], Y = i => flat[2 * i + 1]; if (t <= X(0)) return Y(0); if (t >= X(n - 1)) return Y(n - 1);
  let i = 0; while (t > X(i + 1)) i++; const s = j => j < 0 || j >= n - 1 ? 0 : (Y(j + 1) - Y(j)) / (X(j + 1) - X(j)), h = X(i + 1) - X(i), d = s(i);
  const m = j => { const a = s(j - 1), b = s(j); return j === 0 ? b : j === n - 1 ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b); }, a = m(i), b = m(i + 1), u = (t - X(i)) / h;
  return Y(i) * (1 + 2 * u) * (1 - u) ** 2 + a * h * u * (1 - u) ** 2 + Y(i + 1) * u * u * (3 - 2 * u) + b * h * u * u * (u - 1);
}
/** Step answer of a damped spring: 0 before t=0, swings past 1, settles at 1. f = swings per second, d = damping 0..1. */
export function spring(t, f = 3, d = .35) {
  if (t <= 0) return 0; const w = TAU * f; if (d >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const q = w * Math.sqrt(1 - d * d); return 1 - Math.exp(-d * w * t) * (Math.cos(q * t) + d * w / q * Math.sin(q * t));
}
/** Impulse answer: 0 at t=0, kicks to about 1, swings out. For hits and shakes. */
export const kick = (t, f = 6, d = .25) => t <= 0 ? 0 : Math.exp(-d * TAU * f * t) * Math.sin(TAU * f * t);
/** Scale of something that pops in: small, over the mark, settled. */
export const pop = (t, dur = .13, over = 1.18, from = .15) => t < 0 ? 0 : t < dur * .55 ? mix(from, over, ease.outQuad(t / (dur * .55))) : t < dur * 1.25 ? mix(over, 1, ease.inOutSine((t - dur * .55) / (dur * .7))) : 1;
/** Fades away with half life h. */
export const decay = (t, h) => t < 0 ? 0 : 2 ** (-t / h);

export function rng(seed = 1) { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash = (...n) => { let h = 2166136261; for (const v of n) { h = Math.imul(h ^ Math.floor(v * 1009) & 0xffffffff, 16777619); h ^= h >>> 13; } h = Math.imul(h ^ h >>> 16, 0x5bd1e995); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
/** Smooth noise -1..1 over time. */
export function noise(t, seed = 0) { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return mix(hash(i, seed, 7), hash(i + 1, seed, 7), u) * 2 - 1; }
export const wobble = (t, seed = 0, f = 1) => (noise(t * f, seed) * .65 + noise(t * f * 2.13 + 9, seed + 31) * .35);
export function noise2(x, y, s = 0) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(hash(i, j, s), hash(i + 1, j, s), u), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v); }

/** Shot list: [[start, name], ...] -> the shot at t with its own clock. */
export function shot(t, list) { let i = list.length - 1; while (i > 0 && t < list[i][0]) i--; const end = list[i + 1]?.[0] ?? Infinity; return { name: list[i][1], t: t - list[i][0], i, end: end - list[i][0], left: end - t }; }
export const hex = (h, a = 1) => { const v = parseInt(h.replace('#', ''), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255, a]; };
export const lin = c => c.map((v, i) => i > 2 ? v : v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
/** Hex colour to linear light, with a gain for things that glow. */
export const light = (h, gain = 1) => lin(hex(h)).slice(0, 3).map(v => v * gain);
