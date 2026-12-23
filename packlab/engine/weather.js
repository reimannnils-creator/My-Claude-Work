// Clouds, stars and falling rain or snow. Corner lists for the renderer; nothing here depends on earlier frames.
import { add, sub, mulS, norm, cross } from './mat.js';

const CELL = 12, THICK = 4;
/** Boxes of 12 x 4 x 12 blocks, one for every lit pixel of clouds.png round the camera: x, y, z, side (0 up, 1 down, 2 north, 3 south, 4 east, 5 west). */
export function cloudBoxes(map, cx, cz, REACH = 26) {
  const W = map.w, H = map.h, on = (x, z) => map.data[((((z % H) + H) % H) * W + (((x % W) + W) % W)) * 4 + 3] > 25, v = []; const quad = (p, s) => { for (const i of [2, 1, 0, 3, 2, 0]) v.push(...p[i], s); };
  for (let z = -REACH; z <= REACH; z++) for (let x = -REACH; x <= REACH; x++) {
    if (x * x + z * z > REACH * REACH || !on(cx + x, cz + z)) continue; const a = x * CELL, b = z * CELL, c = a + CELL, d = b + CELL, h = THICK;
    quad([[a, h, b], [c, h, b], [c, h, d], [a, h, d]], 0); quad([[a, 0, d], [c, 0, d], [c, 0, b], [a, 0, b]], 1);
    if (!on(cx + x, cz + z - 1)) quad([[c, h, b], [a, h, b], [a, 0, b], [c, 0, b]], 2); if (!on(cx + x, cz + z + 1)) quad([[a, h, d], [c, h, d], [c, 0, d], [a, 0, d]], 3); if (!on(cx + x + 1, cz + z)) quad([[c, h, d], [c, h, b], [c, 0, b], [c, 0, d]], 4); if (!on(cx + x - 1, cz + z)) quad([[a, h, b], [a, h, d], [a, 0, d], [a, 0, b]], 5);
  }
  return new Float32Array(v);
}
export const CLOUD = { CELL, REACH: 26 };
const random = seed => { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
/** 1500 small squares on a unit sphere. */
export function starSquares() {
  const r = random(10842), v = []; for (let n = 0; n < 1500;) { const p = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], l = Math.hypot(...p); if (l > 1 || l < .1) continue; n++; const d = mulS(p, 1 / l), s = .0015 + r() * .001, a = r() * 6.283, u = norm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), w = cross(d, u), x = add(mulS(u, Math.cos(a) * s), mulS(w, Math.sin(a) * s)), y = cross(d, x), q = [add(add(d, x), y), add(sub(d, x), y), sub(sub(d, x), y), sub(add(d, x), y)]; for (const i of [0, 1, 2, 0, 2, 3]) v.push(...q[i], 0); }
  return new Float32Array(v);
}
/** Drops or flakes of weather.png in a box that goes with the camera; each keeps its place in the world while the box moves. */
export function falling(kind, t, eye, look, roof, amount = 1) {
  const r = random(77), snow = kind === 'snow', R = snow ? 14 : 16, H = 18, n = Math.round((snow ? 1300 : 1500) * amount), out = new Float32Array(n * 84), px = snow ? .045 : .042, w = 4 * px, h = (snow ? 3 : 15) * px, v = snow ? 1.6 : 15, side = norm(cross(look, [0, 1, 0])), wrap = (a, s) => ((a % s) + s) % s; let o = 0;
  for (let i = 0; i < n; i++) {
    const a = r(), b = r(), c = r(), k = Math.floor(r() * 8), f = r(), x = wrap(a * 2 * R - eye[0] + (snow ? Math.sin(t * .7 + f * 6.3) * .6 : 0), 2 * R) - R, z = wrap(b * 2 * R - eye[2] + (snow ? Math.cos(t * .5 + f * 6.3) * .6 : 0), 2 * R) - R, y = wrap(c * H - eye[1] - t * v * (.85 + .3 * f), H) - H / 2, d = Math.hypot(x, z); if (d < .7 || d > R) continue; const p = add(eye, [x, y, z]); if (roof && p[1] < roof(p[0], p[2])) continue;
    const u0 = k / 8, u1 = (k + 1) / 8, v0 = snow ? 0 : 5 / 32, v1 = snow ? 3 / 32 : 20 / 32, al = (snow ? .95 : .62) * (1 - (d / R) ** 2 * .6), Q = [[-.5, .5, u0, v0], [.5, .5, u1, v0], [.5, -.5, u1, v1], [-.5, -.5, u0, v1]]; for (const j of [0, 1, 2, 0, 2, 3]) { const q = Q[j]; out.set([p[0] + side[0] * q[0] * w, p[1] + q[1] * h, p[2] + side[2] * q[0] * w, 0, 1, 0, q[2], q[3], 1, 1, 1, al, 0, 1], o); o += 14; }
  }
  return out.subarray(0, o);
}
