// Hundreds of item frames as one mesh, crossed plants as one mesh per picture, and things thrown out of a wall.
import { THREE, draw, img, tex, mat, itemKey, pixels, mix, clamp, hash, RAD } from '../index.js';

const P = 1 / 16, S = 48;
/** Item frame like in the game: 12x12 pixels, birch rim one pixel wide, leather inside, item half a block big. names[i] may be an item, a picture or null. */
export class FrameWall extends THREE.Mesh {
  constructor(names, o = {}) {
    const uniq = [...new Set(names.filter(Boolean))], C = 16, R = Math.ceil((uniq.length + 3) / C), at = draw(C * S, R * S, x => {
      const put = (c, i) => { const w = c.width, h = Math.min(c.height, c.width), k = S / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k); x.drawImage(c, 0, 0, w, h, i % C * S + (S - W) / 2, (i / C | 0) * S + (S - H) / 2, W, H); };
      put(img('blocks/planks_birch'), 0); put(img('blocks/itemframe_background'), 1); x.fillStyle = '#fff'; x.fillRect(2 * S, 0, S, S); uniq.forEach((n, i) => put(typeof n === 'string' ? img(itemKey(n)) : n, i + 3)); });
    const cell = (i, a = 0, b = 0, c = 16, d = 16) => { const X = i % C * S, Y = (i / C | 0) * S, k = S / 16, e = .04; return [(X + a * k + e) / (C * S), 1 - (Y + d * k - e) / (R * S), (X + c * k - e) / (C * S), 1 - (Y + b * k + e) / (R * S)]; }; // u0, v bottom, u1, v top
    const Q = [], q = (a, b, c, d, n, uv, col, item = 0) => Q.push({ p: [a, b, c, d], n, uv, col, item }), rim = [1.06, .93, .8], dark = [.34, .27, .22];
    // rim: front, outside, inside
    for (const [x0, y0, x1, y1] of [[-6, 5, 6, 6], [-6, -6, 6, -5], [-6, -5, -5, 5], [5, -5, 6, 5]]) q([x0, y0, 1], [x1, y0, 1], [x1, y1, 1], [x0, y1, 1], [0, 0, 1], cell(0, x0 + 8, 8 - y1, x1 + 8, 8 - y0), rim);
    for (const [a, b, n] of [[[-6, -6], [-6, 6], [-1, 0, 0]], [[6, 6], [6, -6], [1, 0, 0]], [[-6, 6], [6, 6], [0, 1, 0]], [[6, -6], [-6, -6], [0, -1, 0]]]) { q([...a, 0], [...a, 1], [...b, 1], [...b, 0], n, cell(0, 2, 2, 14, 3), [.8, .66, .5]); }
    for (const [a, b, n] of [[[-5, 5], [-5, -5], [1, 0, 0]], [[5, -5], [5, 5], [-1, 0, 0]], [[5, 5], [-5, 5], [0, -1, 0]], [[-5, -5], [5, -5], [0, 1, 0]]]) q([...a, .4], [...a, 1], [...b, 1], [...b, .4], n, cell(0, 3, 6, 13, 7), [.6, .46, .32]);
    q([-5, -5, .5], [5, -5, .5], [5, 5, .5], [-5, 5, .5], [0, 0, 1], cell(1, 3, 3, 13, 13), [1, 1, 1]); q([6, -6, 0], [-6, -6, 0], [-6, 6, 0], [6, 6, 0], [0, 0, -1], cell(1, 3, 3, 13, 13), dark);
    for (const [z, d, c] of [[.62, .28, .42], [1.1, 0, 1.2]]) q([-4 + d, -4 - d, z], [4 + d, -4 - d, z], [4 + d, 4 - d, z], [-4 + d, 4 - d, z], [0, 0, 1], null, [c, c, c], 1);
    const n = names.length, k = Q.length, g = new THREE.BufferGeometry(), pos = new Float32Array(n * k * 12), nor = new Float32Array(n * k * 12), uv = new Float32Array(n * k * 8), col = new Float32Array(n * k * 12), idx = [];
    names.forEach((name, f) => Q.forEach((e, j) => { const o = (f * k + j) * 4, u = e.uv || cell(name ? uniq.indexOf(name) + 3 : 0); uv.set([u[0], u[1], u[2], u[1], u[2], u[3], u[0], u[3]], o * 2); const l = .9 + .2 * hash(f, 3); for (let c = 0; c < 4; c++) col.set(e.item ? e.col : e.col.map(v => v * l), (o + c) * 3); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    super(g, mat({ map: tex(at, { mips: false }), vertexColors: true, cut: .4, ...o })); this.frustumCulled = false; this.Q = Q; this.n = n; this.key = new Array(n).fill(null); this.names = names;
  }
  /** Frame i: place m (Matrix4 with scale), item size k (0 = none). Nothing is done when both stay the same; key names the state. */
  put(i, key, m, k = 1) {
    if (this.key[i] === key) return; this.key[i] = key; const { Q } = this, p = this.geometry.attributes.position, r = this.geometry.attributes.normal, e = m?.elements, L = m ? Math.hypot(e[0], e[1], e[2]) || 1 : 1; if (!this.names[i]) k = 0; let o = i * Q.length * 12;
    for (const q of Q) { const s = q.item ? k : 1, off = !m || s <= 0; for (const v of q.p) { if (off) p.array.fill(0, o, o + 3); else { const x = v[0] * P * s, y = v[1] * P * s, z = v[2] * P; p.array[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; p.array[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p.array[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; const [a, b, c] = q.n; r.array[o] = (e[0] * a + e[4] * b + e[8] * c) / L; r.array[o + 1] = (e[1] * a + e[5] * b + e[9] * c) / L; r.array[o + 2] = (e[2] * a + e[6] * b + e[10] * c) / L; } o += 3; } } this.dirty = true;
  }
  done() { if (this.dirty) { this.geometry.attributes.position.needsUpdate = this.geometry.attributes.normal.needsUpdate = true; this.dirty = false; } }
}
/** Matrix from place, turn (degrees, order YXZ) and scale. */
const M4 = new THREE.Matrix4(), QU = new THREE.Quaternion(), EU = new THREE.Euler(), V = new THREE.Vector3(), W = new THREE.Vector3();
export const place = (p, r = [0, 0, 0], s = 1) => M4.compose(V.set(...p), QU.setFromEuler(EU.set(r[0] * RAD, r[1] * RAD, r[2] * RAD, 'YXZ')), W.setScalar(s));

/** Crossed plants: list of [picture, x, z, height, y = 0, turn]; one mesh per picture. */
export function bushes(list, tint = [1, 1, 1], o = {}) {
  const g = new THREE.Group(); for (const k of new Set(list.map(b => b[0]))) { const p = [], n = [], u = [], c = [], I = []; for (const [kk, x, z, h, y = 0, a = hash(x, z) * 90] of list) { if (kk !== k) continue; for (const d of [a, a + 90]) { const s = Math.sin(d * RAD) * h / 2, q = Math.cos(d * RAD) * h / 2, i = p.length / 3; p.push(x - q, y, z - s, x + q, y, z + s, x + q, y + h, z + s, x - q, y + h, z - s); for (let j = 0; j < 4; j++) n.push(0, 1, 0); u.push(0, 0, 1, 0, 1, 1, 0, 1); const l = .8 + .4 * hash(x, z, 4); c.push(...[.5, .5, 1.05, 1.05].flatMap(v => [v * l, v * l, v * l])); I.push(i, i + 1, i + 2, i, i + 2, i + 3); } }
    const G = new THREE.BufferGeometry(); for (const [a, v, s] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) G.setAttribute(a, new THREE.Float32BufferAttribute(v, s)); G.setIndex(I); const own = /flower|poppy/.test(k) ? [1, 1, 1] : /reeds/.test(k) ? tint.map((v, i) => v * [1.15, .85, .8][i]) : tint; g.add(new THREE.Mesh(G, mat({ map: tex(k, { mips: false }), tint: own, vertexColors: true, side: THREE.DoubleSide, cut: .4, ...o }))); } return g;
}
/** Thrown from a to b in d seconds: fast at first, up over a crest, then at rest (k = 1). */
export function toss(t, a, b, d, up = 1.2) { const k = clamp(t / d), f = 1 - (1 - k) ** 1.7; return { k, p: [mix(a[0], b[0], f), mix(a[1], b[1], k * k) + up * 4 * k * (1 - k) * (1 - k * .35), mix(a[2], b[2], f)] }; }
