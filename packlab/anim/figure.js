// Actors: a player with bending elbows and knees, moving eyes, armour and hands that hold things; and the game's own mobs.
// Everyone looks towards +Z. Angles are degrees; a positive first angle swings an arm, leg or look forward and up.
import { THREE, mat, setMat } from './gfx.js';
import { A, img, tex, draw, item, pixels, solid } from './make.js';
import { mix, clamp, hash, RAD, track, ease } from './core.js';
import { parseGeometryFile, flattenGeometry, buildBones } from '../engine/geometry.js';

const PX = 1 / 16;
/** A box of skin, w*h*d pixels, hanging from y=0 downwards, split at the joint so that it can bend without a gap. */
class Limb extends THREE.Mesh {
  constructor(m, { uv: [u, v], size: [w, h, d], inflate = 0, joint = .5, mirror = false, tw = 64, th = 64 }) {
    const g = new THREE.BufferGeometry(), n = 10 * 4; for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const U = [], I = [];
    const x = w / 2 + inflate, z = d / 2 + inflate, side = [['west', u, d], ['south', u + d, w], ['east', u + d + w, d], ['north', u + 2 * d + w, w]]; if (mirror) { [side[0][1], side[2][1]] = [side[2][1], side[0][1]]; }
    const q = (a, b, c, e) => { [a, c] = mirror ? [c, a] : [a, c]; U.push(a / tw, 1 - e / th, c / tw, 1 - e / th, c / tw, 1 - b / th, a / tw, 1 - b / th); };
    const J = v + d + h * joint; for (const [, s, W] of side) { q(s, v + d, s + W, J); q(s, J, s + W, v + d + h); } q(u + d, v, u + d + w, v + d); q(u + d + w, v + d, u + d + 2 * w, v); for (let i = 0; i < 10; i++) { const o = i * 4; I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); super(g, m); Object.assign(this, { X: x, Z: z, len: h, j: h * joint, inf: inflate, now: null }); this.frustumCulled = false; this.bend(0);
  }
  /** Bends the lower half by a degrees around the side axis (positive: towards the front); both halves meet on the mitre line. */
  bend(a) {
    if (this.now === a) return this; this.now = a; const { X, Z, j, len, inf } = this, r = clamp(a, -150, 150) * RAD, c = Math.cos(r), k = Math.sin(r), m = Math.tan(r / 2), Y = len - j + inf, P = this.geometry.attributes.position.array, N = this.geometry.attributes.normal.array; let o = 0;
    const T = (x, z) => [x, inf, z], M = (x, z) => [x, -j + clamp(z * m, -j * .85, j * .85), z], B = (x, z) => [x, -j - Y * c + z * k, z * c + Y * k];
    const put = (a, b, e, f) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [f[0] - a[0], f[1] - a[1], f[2] - a[2]], w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...w) || 1; for (const p of [a, b, e, f]) { for (let i = 0; i < 3; i++) { P[o + i] = p[i] * PX; N[o + i] = w[i] / l; } o += 3; } };
    for (const [a, b, e, f] of [[-X, -Z, -X, Z], [-X, Z, X, Z], [X, Z, X, -Z], [X, -Z, -X, -Z]]) { put(M(a, b), M(e, f), T(e, f), T(a, b)); put(B(a, b), B(e, f), M(e, f), M(a, b)); }
    put(T(-X, Z), T(X, Z), T(X, -Z), T(-X, -Z)); put(B(-X, -Z), B(X, -Z), B(X, Z), B(-X, Z)); this.geometry.attributes.position.needsUpdate = this.geometry.attributes.normal.needsUpdate = true; return this;
  }
}
const deg = (o, x = 0, y = 0, z = 0) => o.rotation.set(-x * RAD, y * RAD, z * RAD);
const REST = { at: [0, 0, 0], turn: [0, 0, 0], body: [0, 0, 0], head: [0, 0, 0], armR: [0, 0, 4, 8], armL: [0, 0, 4, 8], legR: [0, 0, 0, 0], legL: [0, 0, 0, 0], handR: [0, 0, 0], handL: [0, 0, 0], look: [0, 0], lid: 0, brow: 0, mouth: [0, 0, 0], lift: 0, ground: 1, squash: 1, shrug: [0, 0] };
export const pose = o => ({ ...REST, ...o });
export function blend(a, b, k) { const o = {}; a = pose(a); b = pose(b); for (const n in REST) { const A = a[n], B = b[n]; o[n] = Array.isArray(A) ? A.map((v, i) => mix(v ?? 0, (B[i] ?? 0), k)) : mix(A, B, k); } return o; }
/** Pose keyframes [[time, pose, ease], ...]; each pose is held until the next move starts when a third number (move time) is given. */
export function poses(t, keys, move = 0) { let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1]; if (move) { const p = keys[i - 1]; if (!p) return pose(a[1]); return blend(p[1], a[1], (ease[a[2]] || ease.outBackSoft)(clamp((t - a[0]) / (a[3] ?? move)))); } if (!b) return pose(a[1]); return blend(a[1], b[1], (ease[b[2]] || ease.inOutCubic)(clamp((t - a[0]) / (b[0] - a[0])))); }
/** Walking and running: phase in steps, amount 1 = walk, 1.6 = run. */
export function walk(ph, amt = 1) { const a = ph * Math.PI, s = Math.sin(a), c = Math.cos(a), L = 34 * amt, R = 32 * amt, up = v => Math.max(0, v); return { legR: [L * s, 0, 0, 12 * amt + 46 * amt * up(c)], legL: [-L * s, 0, 0, 12 * amt + 46 * amt * up(-c)], armR: [-R * s, 0, 4, 14 + 26 * amt * (amt - .6) + 12 * up(-s)], armL: [R * s, 0, 4, 14 + 26 * amt * (amt - .6) + 12 * up(s)], body: [-5 * amt * amt, 7 * amt * s, 0], head: [4 * amt, -5 * amt * s, 0], lift: .06 * amt * Math.abs(c) }; }

const PART = { head: { uv: [0, 0], size: [8, 8, 8], joint: .5 }, body: { uv: [16, 16], size: [8, 12, 4] }, armR: { uv: [40, 16], size: [4, 12, 4] }, armL: { uv: [32, 48], size: [4, 12, 4] }, legR: { uv: [0, 16], size: [4, 12, 4] }, legL: { uv: [16, 48], size: [4, 12, 4] } };
const OVER = { head: [32, 0], body: [16, 32], armR: [40, 32], armL: [48, 48], legR: [0, 32], legL: [0, 48] };
export class Player extends THREE.Group {
  /** skin: 64x64 picture. eyes: {row, white, iris, size, brow} or null to keep the skin's own face. */
  constructor(skin, { slim = false, eyes = null, over = true, ...o } = {}) {
    super(); const m = this.skin = mat({ map: tex(skin, { mips: false }), cut: .1, ...o }), g = () => new THREE.Group(), aw = slim ? 3 : 4; this.mats = [m]; this.limbs = {}; this.now = pose({});
    this.lean = g(); this.add(this.lean); this.hips = g(); this.lean.add(this.hips); this.trunk = g(); this.hips.add(this.trunk); this.joint = {}; this.hand = {};
    const add = (k, parent, at) => { const j = this.joint[k] = g(); j.position.set(...at.map(v => v * PX)); j.rotation.order = 'ZYX'; parent.add(j); const p = { ...PART[k] }; if (slim && k.startsWith('arm')) p.size = [3, 12, 4]; const L = this.limbs[k] = [new Limb(m, p)]; if (over) L.push(new Limb(m, { ...p, uv: OVER[k], inflate: k === 'head' ? .5 : .28 })); L.forEach(l => j.add(l)); return j; };
    add('body', this.trunk, [0, 12, 0]); this.limbs.body.forEach(l => { l.position.y = 0; }); const s = this.chest = this.trunk;
    add('head', s, [0, 12, 0]); this.limbs.head.forEach(l => { l.position.y = 8 * PX; }); this.joint.head.rotation.order = 'YXZ'; add('armR', s, [-(4 + aw / 2), 10, 0]); add('armL', s, [4 + aw / 2, 10, 0]); add('legR', this.hips, [-2, 0, 0]); add('legL', this.hips, [2, 0, 0]);
    for (const k of ['armR', 'armL']) { this.limbs[k].forEach(l => { l.position.y = 2 * PX; }); const f = g(); f.position.y = -4 * PX; this.joint[k].add(f); const h = g(); h.position.set(0, -5 * PX, 0); f.add(h); this.hand[k] = h; h.fore = f; }
    this.trunk.rotation.order = 'YXZ'; this.lean.rotation.order = 'YXZ'; if (eyes) this.face(eyes);
  }
  face({ row = 4, h = 1, white = '#ffffff', iris = '#3b2a8c', skin = '#b88a68', brow = '#3a2616', mouth = '#5b2a1c', x = [1, 5], w = 2, my = 0 } = {}) {
    const f = this.eyes = new THREE.Group(), z = 4 * PX; this.joint.head.add(f); const c = (n, glow = 0) => { const m = mat({ map: tex(draw(1, 1, (q, W, H) => { q.fillStyle = n; q.fillRect(0, 0, W, H); }), { mips: false }), glow }); this.mats.push(m); return m; }; const M = { white: c(white, .12), iris: c(iris), skin: c(skin), brow: c(brow), mouth: c(mouth) }, P = new THREE.PlaneGeometry(1, 1); const q = (m, d) => { const s = new THREE.Mesh(P, m); s.position.z = z + d * .001; f.add(s); return s; };
    this.F = { row, h, x, w, my, parts: x.map(() => ({ cover: q(M.skin, 1), white: q(M.white, 2), iris: q(M.iris, 3), brow: q(M.brow, 6) })), mouth: q(M.mouth, 3), corner: [q(M.mouth, 3), q(M.mouth, 3)], M };
  }
  drawFace(p) {
    if (!this.F) return; const { row, h, x, w, parts, mouth } = this.F, Y = 8 - row - h / 2, open = clamp(1 - p.lid, 0, 1.6); parts.forEach((e, i) => { const X = -4 + x[i] + w / 2, H = Math.max(.12, h * open); e.cover.position.set(X * PX, Y * PX, e.cover.position.z); e.cover.scale.set(w * PX, h * PX, 1); e.white.position.set(X * PX, (Y - (h - Math.min(h, H)) / 2 * .4) * PX, e.white.position.z); e.white.scale.set(w * PX, H * PX, 1); const r = clamp((i ? -1 : 1) * (w - 1) / 2 * .999 + 0, -9, 9); const dx = clamp(r * (1 - Math.min(1, Math.abs(p.look[0]))) + p.look[0] * (w - 1) / 2, -(w - 1) / 2, (w - 1) / 2); e.iris.position.set((X + dx) * PX, e.white.position.y + clamp(p.look[1], -1, 1) * (H - Math.min(H, 1)) / 2 * PX, e.iris.position.z); e.iris.scale.set(PX, Math.min(H, Math.max(1, h * .999)) * PX, 1); e.brow.visible = p.brow !== 0; e.brow.position.set(X * PX, (Y + h / 2 + .55 + Math.max(0, open - 1) * h * .5 + Math.max(0, p.brow) * .5) * PX, e.brow.position.z); e.brow.scale.set((w + .3) * PX, .55 * PX, 1); e.brow.rotation.z = (i ? 1 : -1) * clamp(-p.brow, -.2, 1) * .45; }); mouth.visible = p.mouth[0] > 0; mouth.position.set(0, (8 - row - h - 1.35 - this.F.my) * PX, mouth.position.z); mouth.scale.set(Math.max(.01, p.mouth[0]) * PX, Math.max(.35, p.mouth[1]) * PX, 1); const g = p.mouth[2] || 0; this.F.corner.forEach((c, i) => { c.visible = mouth.visible && g !== 0; const s = i ? 1 : -1; c.scale.set(PX, Math.abs(g) * PX, 1); c.position.set(s * (p.mouth[0] / 2 - .5) * PX, mouth.position.y + Math.sign(g) * (Math.max(.35, p.mouth[1]) + Math.abs(g)) / 2 * PX, c.position.z); });
  }
  set(o) {
    const p = this.now = pose(o), J = this.joint; this.lean.position.set(...p.at); deg(this.lean, ...p.turn); this.lean.scale.set(1 / Math.sqrt(p.squash), p.squash, 1 / Math.sqrt(p.squash)); deg(this.trunk, ...p.body); deg(J.head, ...p.head); this.trunk.position.y = 0;
    for (const [k, s] of [['armR', -1], ['armL', 1], ['legR', -1], ['legL', 1]]) { const [x, y, z, b = 0] = p[k]; deg(J[k], x, y * s, z * s); if (k[0] === 'a') J[k].position.y = (10 + p.shrug[k === 'armR' ? 0 : 1]) * PX; this.limbs[k].forEach(l => l.bend(k.startsWith('leg') ? -b : b)); if (this.hand[k]) { const h = this.hand[k], q = p[k === 'armR' ? 'handR' : 'handL']; h.fore.rotation.x = -b * RAD; deg(h, q[0], q[1] * s, q[2] * s); } }
    let low = 0; for (const k of ['legR', 'legL']) { const [x, , z, b = 0] = p[k], r = x * RAD, q = (x - b) * RAD, y = -(6 * Math.cos(r) + 6 * Math.cos(q)) * Math.cos(z * RAD) - 2 * Math.abs(Math.sin(q)) * .9; low = k === 'legR' ? y : Math.min(low, y); } this.hips.position.y = (p.ground ? mix(12, -low, p.ground) : 12) * PX + p.lift; this.drawFace(p); return this;
  }
  /** Turns what the hand holds so that it points along dir (world), its flat side towards face. Call after set(). */
  aim(side, dir, face = [0, 0, 1]) { const h = this.hand['arm' + side], z = new THREE.Vector3(...dir).normalize(), x = new THREE.Vector3(...face), y = z.clone().cross(x).normalize(); x.copy(y).cross(z); this.updateWorldMatrix(true, false); h.fore.updateWorldMatrix(true, false); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(h.fore.matrixWorld)).invert(); h.quaternion.copy(q.multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)))); return this; }
  /** Puts something into the hand; it points where the fist points. side 'R' or 'L'. */
  hold(side, thing) { const h = this.hand['arm' + side]; h.clear(); if (thing) h.add(thing); return thing; }
  /** Vanilla armour on the body: any of helmet, chestplate, leggings, boots. */
  armor(kind, parts = ['helmet', 'chestplate', 'leggings', 'boots'], o = {}) {
    const g1 = `models/armor/${kind}_1`, g2 = `models/armor/${kind}_2`, M = {}, m = k => M[k] ||= (() => { const q = mat({ map: tex(k, { mips: false }), cut: .1, gloss: .25, ...o }); this.mats.push(q); return q; })(), out = {}; const L = (k, tx, uv, inflate, mirror) => { const p = PART[k], b = new Limb(m(tx), { ...p, uv, inflate, mirror, tw: 64, th: 32 }); b.position.copy(this.limbs[k][0].position); this.joint[k].add(b); this.limbs[k].push(b); return b; };
    if (parts.includes('helmet')) { out.helmet = [L('head', g1, [0, 0], 1)]; if (kind === 'leather' || kind === 'gold') out.helmet.push(L('head', g1, [32, 0], 1.4)); } if (parts.includes('chestplate')) out.chestplate = [L('body', g1, [16, 16], 1.01), L('armR', g1, [40, 16], 1), L('armL', g1, [40, 16], 1, true)]; if (parts.includes('leggings')) out.leggings = [L('body', g2, [16, 16], .51), L('legR', g2, [0, 16], .5), L('legL', g2, [0, 16], .5, true)]; if (parts.includes('boots')) out.boots = [L('legR', g1, [0, 16], .99), L('legL', g1, [0, 16], .99, true)]; return this.arm = { ...this.arm, ...out };
  }
  flash(k, col = [1, .05, .03]) { for (const m of this.mats) setMat(m, { flash: [...col, k] }); return this; }
  glow(k, col) { for (const m of this.mats) setMat(m, { glow: k, glowTint: col }); return this; }
  fade(a) { for (const m of this.mats) setMat(m, { alpha: a }); }
}
/** An item as a tool in the fist: handle in the hand, tip straight ahead of the fist (aim 90 = in line with the arm). */
export function tool(name, { size = .85, grip = .2, aim = 0, roll = 0, thick = 1 / 16, ...o } = {}) { const g = new THREE.Group(), a = new THREE.Group(), i = typeof name === 'string' || name.getContext ? item(name, { size, thick: thick * size, ...o }) : name; i.rotation.z = Math.PI / 4; i.position.y = size * Math.SQRT1_2 * (1 - 2 * grip); a.add(i); a.rotation.set(0, (90 + roll) * RAD, 0); g.add(a); const t = new THREE.Group(); t.add(g); g.rotation.x = (90 - 0) * RAD; t.rotation.x = aim * RAD; t.item = i; t.mat = i.material; return t; }

/** A mob from the game's own model file. m.b.<bone> are groups to turn; m.rot(bone, x, y, z) in degrees on top of the rest pose. */
export class Mob extends THREE.Group {
  constructor(id, texture, o = {}) {
    super(); if (!Mob.all) { Mob.all = new Map(); } for (const j of Object.values(A.geo)) if (!j.seen) { j.seen = true; parseGeometryFile(j, Mob.all); } const geo = flattenGeometry(Mob.all, id); if (!geo) throw new Error('Modell fehlt: ' + id); const bones = buildBones(geo), T = typeof texture === 'string' ? tex('entity/' + texture, { mips: false }) : texture;
    this.mat = mat({ map: T, cut: .1, side: THREE.DoubleSide, ...o }); this.b = {}; this.rest = {}; const turn = new THREE.Group(); turn.rotation.y = Math.PI; turn.scale.setScalar(PX); this.add(turn); this.inner = turn; const by = new Map(bones.map(b => [b.key, b]));
    for (const b of bones) { const g = this.b[b.key] = new THREE.Group(); g.rotation.order = 'ZYX'; if (!b.quads.length) continue; const P = [], N = [], U = [], I = []; b.quads.forEach((q, i) => { q.p.forEach((p, k) => { P.push(p[0] - b.pivot[0], p[1] - b.pivot[1], p[2] - b.pivot[2]); N.push(...q.n); U.push(q.uv[k][0], 1 - q.uv[k][1]); }); const o = i * 4; I.push(o, o + 2, o + 1, o, o + 3, o + 2); }); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(I); const m = new THREE.Mesh(G, this.mat); g.add(m); g.mesh = m; }
    for (const b of bones) { const g = this.b[b.key], p = by.get(b.parent); g.position.set(...b.pivot.map((v, i) => v - (p ? p.pivot[i] : 0))); this.rest[b.key] = b.rot; g.rotation.set(...b.rot.map(v => v * RAD)); (p ? this.b[b.parent] : turn).add(g); }
  }
  rot(k, x = 0, y = 0, z = 0) { const r = this.rest[k], g = this.b[k]; if (!g) throw new Error(`Knochen fehlt: ${k} (${Object.keys(this.b)})`); g.rotation.set((r[0] + x) * RAD, (r[1] + y) * RAD, (r[2] + z) * RAD); return this; }
  flash(k, col = [1, .05, .03]) { setMat(this.mat, { flash: [...col, k] }); return this; }
}

// --- own skins --------------------------------------------------------------------------------
/** Paints a 64x64 skin from a few colours; every area gets a little pixel noise like hand-made skins. */
export function skin({ face = '#c99b78', hair = '#4a2f1d', top = '#2e8b83', sleeve = top, hands = face, legs = '#3b4a8c', shoes = '#3a3a40', trim = null, collar = null, stripe = null, eyes = null, mask = null, hood = null, belt = null, seed = 1, noise = .07, mouth = null, crown = null, visor = null } = {}) {
  return draw(64, 64, x => {
    const px = (X, Y, c, k = 1) => { const v = (hash(X, Y, seed) - .5) * 2 * noise * k, n = parseInt(c.slice(1), 16), f = s => clamp(Math.round((n >> s & 255) * (1 + v)), 0, 255); x.fillStyle = `rgb(${f(16)},${f(8)},${f(0)})`; x.fillRect(X, Y, 1, 1); };
    const area = (X, Y, W, H, c, k) => { if (c) for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) px(X + i, Y + j, typeof c === 'function' ? c(i, j, W, H) : c, k); }; const B = (u, v, w, h, d, f) => { area(u + d, v, w, d, f('top')); area(u + d + w, v, w, d, f('bottom')); area(u, v + d, d, h, f('right')); area(u + d, v + d, w, h, f('front')); area(u + d + w, v + d, d, h, f('left')); area(u + 2 * d + w, v + d, w, h, f('back')); };
    const dark = (c, k = .82) => { const n = parseInt(c.slice(1), 16); return '#' + [16, 8, 0].map(s => Math.round((n >> s & 255) * k).toString(16).padStart(2, '0')).join(''); };
    B(0, 0, 8, 8, 8, s => s === 'top' ? hair : s === 'bottom' ? face : s === 'back' ? (i, j) => j < 7 ? hair : face : s === 'front' ? (i, j) => j < 1 + (hash(i, 3, seed) > .45) + (i === 0 || i === 7) ? hair : mask && j >= mask[0] ? mask[1] : face : (i, j) => j < 3 + (hash(i, 9, seed) * 2 | 0) + ((s === 'right' ? i < 4 : i > 3) ? 3 : 0) ? hair : mask && j >= mask[0] ? mask[1] : face);
    if (mouth) area(8 + 3, 8 + 6, 2, 1, mouth);
    const T = s => (i, j, W, H) => s === 'front' && collar && j < 2 && Math.abs(i - 3.5) < 2 - j ? face : belt && j === H - 1 ? belt : stripe && (j === stripe[1] || j === stripe[1] + 1) ? stripe[0] : trim && s === 'front' && (i === 3 || i === 4) ? trim : j > H - 3 ? dark(top, .9) : top; B(16, 16, 8, 12, 4, s => s === 'top' || s === 'bottom' ? dark(top) : T(s));
    for (const [u, v] of [[40, 16], [32, 48]]) B(u, v, 4, 12, 4, s => s === 'top' ? sleeve : s === 'bottom' ? hands : (i, j) => j > 8 ? hands : j > 7 ? dark(sleeve, .8) : sleeve); for (const [u, v] of [[0, 16], [16, 48]]) B(u, v, 4, 12, 4, s => s === 'top' ? legs : s === 'bottom' ? dark(shoes) : (i, j) => j > 8 ? shoes : j > 7 ? dark(legs, .85) : legs);
    if (eyes) for (const X of [0, 1]) { px(8 + (X ? 6 : 1), 12, '#ffffff', 0); px(8 + (X ? 5 : 2), 12, eyes, 0); }
    if (hood) B(32, 0, 8, 8, 8, s => s === 'bottom' ? null : s === 'front' ? (i, j) => 0 : hood); if (hood) { area(40, 8, 8, 2, hood); area(40, 10, 1, 6, hood); area(47, 10, 1, 6, hood); x.clearRect(41, 10, 6, 6); }
    if (visor) area(40, 11, 8, 2, visor, .2); if (crown) { const c = (i, j) => crown; for (let i = 0; i < 32; i++) { const top = i % 4 === 0 || i % 4 === 3 ? 9 : 10; if (i % 4 !== 1) px(32 + i, 8, crown); area(32 + i, 9, 1, 2, i % 8 === 4 ? '#e23b3b' : crown); } }
  });
}
