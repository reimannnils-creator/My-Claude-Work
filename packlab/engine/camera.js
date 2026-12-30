// Camera moves for stills and films. ctx: {center, radius, warn, ground(x, z), roof(x, z), solid(pos), mob(name, t), size}
import { easing } from './molang.js';
import { add, sub, norm, cross } from './mat.js';

const RAD = Math.PI / 180;
export function cameraAt(spec, t, ctx) {
  const c = view(spec, t, ctx), ok = [...c.pos, ...c.at, c.fov].every(Number.isFinite); if (ok) return c; ctx.warn?.('Kameraangabe ist unvollständig oder keine Zahl, Standardblick genommen'); return view({ ...spec, camera: {} }, t, ctx);
}
function view(spec, t, ctx) {
  const c = spec.camera || {}, D = spec.duration || 6, C = typeof c.target === 'string' ? ctx.mob?.(c.target, t) || miss(ctx, c.target) : c.target || ctx.center, R = c.radius || ctx.radius, ranged = [c.yaw, c.pitch, c.distance].some(Array.isArray), go = (v, f) => Array.isArray(v) ? v[0] + (v[1] - v[0]) * f : v, d = (ranged ? 1 : c.distance || 1) * R / Math.sin((c.fov || 40) / 2 * RAD) * 1.08;
  if (c.path) return pathCamera(c, t, C, ctx); if (c.player) { const p = ctx.hero?.(t, c.of); if (p) return player(c, p, ctx); ctx.warn?.('Kamera "player": In der Aufnahme ist kein Spieler ("world": {"player": …})'); }
  const f = Math.min(1, t / D), base = { at: C, fov: c.fov || 40 }, sph = (yaw, pitch, k = d) => { const y = yaw * RAD, p = pitch * RAD; return add(C, [-Math.sin(y) * Math.cos(p) * k, Math.sin(p) * k, -Math.cos(y) * Math.cos(p) * k]); }, free = at => ({ ...base, pos: lift(spec, ctx, t, at) });
  if (ranged && !c.move) return free(f => { const e = easing('in_out_sine', f); return sph(go(c.yaw, e) ?? 35, go(c.pitch, e) ?? 25, d * (go(c.distance, e) || 1)); }); // "yaw": [20, 80] swings from one to the other
  switch (c.move) {
    case 'orbit': return free(f => sph((c.yaw ?? 35) + 360 * f * (c.turns || 1), c.pitch ?? 22));
    case 'push': return free(f => sph(c.yaw ?? 35, c.pitch ?? 18, d * (1.7 - .95 * easing('in_out_sine', f))));
    case 'rise': return free(f => sph((c.yaw ?? 20) + 70 * f, 4 + 50 * easing('in_out_sine', f)));
    case 'flyby': return { ...free(f => add(C, [(-1.6 + 3.2 * f) * R * 1.5, R * (.5 + .35 * Math.sin(f * Math.PI)), -R * 1.9])), fov: c.fov || 55 };
    case 'follow': { if (typeof c.target !== 'string') { ctx.warn?.('Kamerafahrt "follow" braucht als Ziel ein Tier, z. B. "cow"'); break; } return { at: add(C, [0, .3, 0]), fov: c.fov || 55, pos: follow(spec, ctx, t) }; }
  }
  if (c.move && c.move !== 'follow') ctx.warn?.(`Unbekannte Kamerafahrt "${c.move}"`); return { ...base, pos: c.pos ? height(c.pos, ctx) : ctx.roof ? lift(spec, ctx, 0, () => sph(c.yaw ?? 35, c.pitch ?? 25)) : sph(c.yaw ?? 35, c.pitch ?? 25), at: look(c, C, t, ctx) || C, fov: c.fov || (c.pos && ctx.size ? 60 : 40) };
}
/** The game's own views of the player: "first" with the walking bob, "third" from behind, "front" from ahead; walls pull the camera in. */
function player(c, p, ctx) {
  const y = p.yaw * RAD, x = p.pitch * RAD, z = [-Math.sin(y) * Math.cos(x), -Math.sin(x), Math.cos(y) * Math.cos(x)], r = [-Math.cos(y), 0, -Math.sin(y)], u = cross(r, z), fov = (c.fov || 66) * (c.widen === false ? 1 : p.fov);
  if (c.player !== 'first') { const d = z.map(v => c.player === 'front' ? v : -v), far = c.distance || 4; let l = far; if (ctx.solid) for (let s = .3; s <= far + .1; s += .1) if ([[-.1, -.1], [.1, -.1], [-.1, .1], [.1, .1]].some(([a, b]) => ctx.solid(add(p.eye, d.map((v, j) => v * s + r[j] * a + u[j] * b))))) { l = Math.max(.3, s - .1); break; } const pos = add(p.eye, d.map(v => v * l)); return { pos, at: add(pos, d.map(v => -v)), fov }; }
  const g = c.bob === false ? 0 : p.bob, a = -p.way * Math.PI, sx = Math.sin(a) * g * .5, sy = -Math.abs(Math.cos(a) * g), rz = Math.sin(a) * g * 3 * RAD, rx = Math.abs(Math.cos(a - .2) * g) * 5 * RAD, back = v => { const [X, Y] = [v[0] * Math.cos(rz) + v[1] * Math.sin(rz), -v[0] * Math.sin(rz) + v[1] * Math.cos(rz)]; return [X, Y * Math.cos(rx) + v[2] * Math.sin(rx), -Y * Math.sin(rx) + v[2] * Math.cos(rx)]; }, out = v => r.map((_, j) => r[j] * v[0] + u[j] * v[1] - z[j] * v[2]);
  const pos = add(p.eye, out(back([-sx, -sy, 0]))); return { pos, at: add(pos, out(back([0, 0, -1]))), up: out(back([0, 1, 0])), fov, sway: [sx, sy], look: [p.pitch, p.yaw] };
}
/** Height of the sun like in the game: share of the day since noon -> share of its circle. It crosses the sky slower at noon than at the horizon. */
export const sunAt = f => { f = (f % 1 + 1) % 1; return f + (.5 - Math.cos(f * Math.PI) / 2 - f) / 3; };
/** The way back: place of the sun -> share of the day. */
export const dayOf = a => { a = (a % 1 + 1) % 1; let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (sunAt(m) < a) lo = m; else hi = m; } return (lo + hi) / 2; };
const clock = v => v > 1 ? sunAt(v / 24000 - .25) : v; // above 1 it is a time in ticks as for /time set
/** Place of the sun at a time of the film: 0 noon, .25 sunset, .5 midnight. A number is the start and time runs on at the speed of the game (a day lasts 20 minutes), keyframes [{t, time}] are a time lapse. */
export function dayAt(spec, t) {
  const v = spec.time ?? spec.take?.time ?? .1; if (typeof v === 'number') return spec.daylight === false ? clock(v) : sunAt(dayOf(clock(v)) + ((spec.since || 0) + t) / 1200);
  const k = [...v].sort((a, b) => a.t - b.t); let i = 0; while (i < k.length - 2 && t >= k[i + 1].t) i++; const a = k[i], b = k[Math.min(k.length - 1, i + 1)], f = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1))), A = clock(a.time), B = clock(b.time); return ((A + (B - A) * f) % 1 + 1) % 1;
}
const miss = (ctx, n) => { ctx.warn?.(`Kameraziel "${n}" kommt in der Aufnahme nicht vor`); return ctx.center; };
/** y may be written as "+2": two blocks above the ground at this place. */
export function height(p, ctx) { if (typeof p[1] !== 'string') return p; const g = ctx.ground ? ctx.ground(p[0], p[2]) : 0; return [p[0], g + parseFloat(p[1]), p[2]]; }
function look(o, C, t, ctx) { if (typeof o.at === 'string') { const m = ctx.mob?.(o.at, t); return m || miss(ctx, o.at); } return o.at ? height(o.at, ctx) : null; }
/** A ready-made move over a landscape: the way is lifted smoothly over trees and roofs. */
function lift(spec, ctx, t, at) {
  const D = spec.duration || 6, f = Math.min(1, t / D); if (!ctx.roof) return at(f); const key = JSON.stringify(spec.camera || {}), n = 96, w = 10; if (ctx._lift?.key !== key) { const need = Array.from({ length: n + 1 }, (_, i) => { const p = at(i / n); let h = -1e9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) h = Math.max(h, ctx.roof(p[0] + a, p[2] + b)); return Math.max(0, h + 1.4 - p[1]); }), wide = need.map((_, i) => Math.max(...need.slice(Math.max(0, i - w), i + w + 1))); ctx._lift = { key, up: wide.map((_, i) => { const s = wide.slice(Math.max(0, i - w), i + w + 1); return s.reduce((a, b) => a + b, 0) / s.length; }) }; }
  const x = f * n, i = Math.min(n - 1, Math.floor(x)), u = ctx._lift.up, p = at(f); return [p[0], p[1] + u[i] + (u[i + 1] - u[i]) * (x - i), p[2]];
}
/** Behind or beside a mob like the game's third-person view: walls pull the camera in. Without a yaw it takes the side with the freest sight. */
function follow(spec, ctx, t) {
  const c = spec.camera, D = spec.duration || 6, n = 96, w = 8, k = c.distance || 5, key = JSON.stringify([c, spec.from]), turn = (c.turns ?? .15) * 360, dir = (yaw, pitch, f) => { const y = (yaw + turn * f) * RAD, p = pitch * RAD; return [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)]; };
  if (ctx._follow?.key !== key) {
    const M = Array.from({ length: n + 1 }, (_, i) => add(ctx.mob(c.target, i / n * D) || ctx.center, [0, .3, 0])), free = (m, d) => { if (!ctx.solid) return k; for (let s = .5; s <= k + .4; s += .2) if (ctx.solid(add(m, d.map(v => v * s)))) return Math.max(.8, s - .6); return k; };
    let best; for (const pitch of c.pitch !== undefined ? [c.pitch] : [16, 32, 50]) for (const yaw of c.yaw !== undefined ? [c.yaw] : Array.from({ length: 12 }, (_, i) => 150 + i * 30)) { let sum = 0, low = k; for (let i = 0; i <= n; i += 4) { const d = free(M[i], dir(yaw, pitch, i / n)); sum += d; low = Math.min(low, d); } const score = sum / 25 / k + low / k - pitch / 200 - (yaw === 150 ? 0 : .05); if (!best || score > best.score) best = { score, yaw, pitch }; }
    const L = M.map((m, i) => free(m, dir(best.yaw, best.pitch, i / n))), S = L.map((_, i) => Math.min(...L.slice(Math.max(0, i - w), i + w + 1))); ctx._follow = { key, ...best, len: S.map((_, i) => { const q = S.slice(Math.max(0, i - w), i + w + 1); return q.reduce((a, b) => a + b, 0) / q.length; }) };
  }
  const F = ctx._follow, f = Math.min(1, t / D), x = f * n, i = Math.min(n - 1, Math.floor(x)), l = F.len[i] + (F.len[i + 1] - F.len[i]) * (x - i); return add(add(ctx.mob(c.target, t) || ctx.center, [0, .3, 0]), dir(F.yaw, F.pitch, f).map(v => v * l));
}
function pathCamera(c, t, C, ctx) { // keyframes {t,pos,at|rot,fov,ease}; smooth curve through the points unless curve = "linear"
  const k = [...c.path].sort((a, b) => a.t - b.t).map(o => ({ ...o, pos: height(o.pos, ctx) })), n = k.length; if (t >= k[n - 1].t || n < 2) return done(k[n - 1], k[n - 1].pos, see(k[n - 1])); let i = 0; while (i < n - 2 && t >= k[i + 1].t) i++;
  const a = k[i], b = k[i + 1], x = Math.max(0, (t - a.t) / (b.t - a.t || 1)), f = b.ease ? easing(b.ease, x) : x, p = k[Math.max(0, i - 1)], q = k[Math.min(n - 1, i + 2)];
  function see(o) { const v = look(o, C, t, ctx); if (v) return v; if (o.rot) { const [rx, ry] = o.rot.map(v => v * RAD); return add(o.pos, [-Math.sin(ry) * Math.cos(rx), -Math.sin(rx), Math.cos(ry) * Math.cos(rx)]); } return C; }
  function done(o, pos, at, fov = o.fov) { return { pos, at, fov: fov || c.fov || 60 }; }
  const mixv = (P, A, B, Q) => A.map((_, j) => c.curve === 'linear' ? A[j] + (B[j] - A[j]) * f : .5 * (2 * A[j] + (B[j] - P[j]) * f + (2 * P[j] - 5 * A[j] + 4 * B[j] - Q[j]) * f * f + (3 * A[j] - P[j] - 3 * B[j] + Q[j]) * f ** 3));
  return done(a, mixv(p.pos, a.pos, b.pos, q.pos), mixv(see(p), see(a), see(b), see(q)), (a.fov || c.fov || 60) + ((b.fov || c.fov || 60) - (a.fov || c.fov || 60)) * f);
}
/** How far the picture may reach so that fog hides the rim of the set, over the whole film. rim: {x: [lo, hi], z: [lo, hi]} */
export function sight(spec, ctx, rim, aspect) {
  const D = spec.duration || 0; let far = 512; for (let i = 0, n = D ? 48 : 1; i < n; i++) { const c = spec.freeCamera || cameraAt(spec, D * i / Math.max(1, n - 1), ctx), z = norm(sub(c.at, c.pos)), x = norm(cross(z, [0, 1, 0])), y = cross(x, z), h = Math.tan((c.fov || 60) / 2 * RAD);
    for (let a = -1; a <= 1; a += .25) for (const b of [-1, 0, .5]) { const d = z.map((v, j) => v + x[j] * a * h * aspect + y[j] * b * h), l = Math.hypot(d[0], d[2]); if (l < .2) continue; const u = [d[0] / l, d[2] / l], hit = (p, v, [lo, hi]) => v > 1e-6 ? (hi - p) / v : v < -1e-6 ? (lo - p) / v : 1e9; far = Math.min(far, Math.max(0, Math.min(hit(c.pos[0], u[0], rim.x), hit(c.pos[2], u[1], rim.z)))); } } return far;
}
