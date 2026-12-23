// Large sets (a recorded world, a structure, single blocks) as one dense volume: neighbours, light, soft shadows, biome colours, water surface.
import { settle, shape, sway } from './shapes.js';
import { hex } from './stack.js';

const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], FACE = { east: 0, west: 1, up: 2, down: 3, south: 4, north: 5 };
const JOINS = /(_door|chest|piston|_wall|_pane|_bars|_fence|_fence_gate|_stairs)$|^(redstone_wire|twisting_vines|weeping_vines|kelp|trip_wire|chorus_plant)$/, READY = /_stairs$|_fence$|_pane$|_bars$|_wall$/; // READY: the server already wrote corners and connections into the states
const BLOCKER = /_stairs$|_slab|^(farmland|grass_path|soul_sand|mud|honey_block)$/; // light does not pass, the block itself takes it from its neighbours
const VEIL = /leaves|^(web|ice|frosted_ice|slime|honey_block|undyed_shulker_box|.*shulker_box)$/; // takes one level of light
export const LAYER = { opaque: 0, alpha_test: 1, double_sided: 2, alpha_test_ss: 3, blend: 4, emissive: 5, emissive_alpha: 6 };

class Grow { // typed array that doubles
  constructor(T, n = 4096) { this.a = new T(n); this.n = 0; }
  put(...v) { this.need(v.length); for (const x of v) this.a[this.n++] = x; }
  need(k) { if (this.n + k > this.a.length) { const b = new this.a.constructor(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } }
  get out() { return this.a.subarray(0, this.n); }
}
/** Four-cornered faces as plain columns; the renderers turn them into what they need. */
export class Quads {
  constructor() { this.n = 0; this.pos = new Grow(Float32Array); this.uv = new Grow(Float32Array); this.normal = new Grow(Float32Array); this.color = new Grow(Uint8Array); this.light = new Grow(Uint8Array); this.mat = new Grow(Uint16Array); this.pal = new Grow(Uint16Array); this.cell = new Grow(Int16Array); this.flag = new Grow(Uint8Array); this.mats = []; this.byKey = new Map(); }
  material(m) { const k = `${m.tex}|${m.method}|${m.mask ? 1 : 0}|${m.actor ? 1 : 0}|${m.dim === false ? 0 : 1}`; let i = this.byKey.get(k); if (i === undefined) { this.byKey.set(k, i = this.mats.length); this.mats.push(m); } return i; }
  columns() { return { pos: this.pos.out, uv: this.uv.out, normal: this.normal.out, color: this.color.out, light: this.light.out, mat: this.mat.out, pal: this.pal.out, cell: this.cell.out, flag: this.flag.out }; }
}
export const FLAG = { two: 1, fluid: 2, shade: 4, rim: 8 };

export async function unpack(take) { // blocks of a take: Uint16Array in the order x, z, y
  const raw = Uint8Array.from(atob(take.blocks), c => c.charCodeAt(0)), b = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return new Uint16Array(b);
}
/** Single blocks {id, st, p, nbt} -> the same volume a recording has. */
export function fromCells(cells) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], palette = [{ id: 'minecraft:air', states: {}, wet: 0 }], key = new Map(); for (const c of cells) c.p.forEach((v, i) => { lo[i] = Math.min(lo[i], Math.floor(v)); hi[i] = Math.max(hi[i], Math.floor(v)); }); if (lo[0] > hi[0]) return null;
  const size = hi.map((v, i) => v - lo[i] + 1), data = new Uint16Array(size[0] * size[1] * size[2]), at = p => ((Math.floor(p[0]) - lo[0]) * size[2] + Math.floor(p[2]) - lo[2]) * size[1] + Math.floor(p[1]) - lo[1];
  for (const c of cells) { const i = at(c.p), wet = /^minecraft:(flowing_)?water$/.test(c.id) && data[i] ? 1 : 0; const e = wet ? { ...palette[data[i]], wet: 1 } : { id: c.id, states: c.st || {}, wet: data[i] && /^minecraft:(flowing_)?water$/.test(palette[data[i]].id) ? 1 : 0, nbt: c.nbt }, k = JSON.stringify(e); let n = key.get(k); if (n === undefined) { key.set(k, n = palette.length); palette.push(e); } data[i] = n; }
  return { size, origin: lo, palette, data, loose: true };
}

export class Terrain {
  /** set: {size, origin, palette: [{id, states, wet, nbt}], data, biomes, loose}; loose = shown from outside, so its rim is drawn. */
  constructor(stack, blocks, set, opt = {}) { Object.assign(this, { s: stack, b: blocks, set, opt }); this.quads = new Quads(); }
  async build() {
    const { size: [sx, sy, sz], palette, data, loose } = this.set, X = sx + 2, Y = sy + 2, Z = sz + 2, SX = Y * Z, SZ = Y, N = X * Y * Z, V = this.V = new Uint16Array(N); Object.assign(this, { X, Y, Z, SX, SZ, step: [SX, -SX, 1, -1, SZ, -SZ] });
    // one cell of padding: outside of a recorded set the world goes on like at its edge
    for (let x = 0; x < X; x++) for (let z = 0; z < Z; z++) { const out = x === 0 || z === 0 || x > sx || z > sz; if (loose && out) continue; const a = (Math.min(sx, Math.max(1, x)) - 1) * sz + Math.min(sz, Math.max(1, z)) - 1, i = (x * Z + z) * Y; for (let y = 0; y < sy; y++) V[i + y + 1] = data[a * sy + y]; if (!loose) V[i] = data[a * sy]; }
    // palette entries -> variants with settled neighbours
    const info = palette.map(e => { const name = e.id.replace('minecraft:', ''); return { ...e, name, st: e.states || {}, full: name.includes(':') ? true : !/^(air|structure_void)$/.test(name) && (!shape(name, e.states || {}) || /shulker_box$/.test(name)), join: JOINS.test(name) && !(READY.test(name) && !loose && ['minecraft:corner', 'minecraft:connection_east', 'wall_connection_type_east'].some(k => k in (e.states || {}))) }; });
    const vars = this.vars = info.map((e, i) => ({ e, i, st: e.st })), known = new Map();
    for (let x = 1; x <= sx; x++) for (let z = 1; z <= sz; z++) for (let y = 1, i = (x * Z + z) * Y + 1; y <= sy; y++, i++) {
      const e = info[V[i]]; if (!e?.join) continue; const at = (a, b, c) => { const j = i + a * SX + c * SZ + b, o = x + a < 0 || x + a >= X || z + c < 0 || z + c >= Z || y + b < 0 || y + b >= Y ? null : vars[V[j]].e; return o && !/^(air|structure_void)$/.test(o.name) ? o : undefined; };
      if (loose && !D.some(d => at(...d))) continue; const st = settle(e.name, e.st, at); if (st === e.st) continue; const k = e.i + JSON.stringify([vars[V[i]].i, st]); let n = known.get(k); if (n === undefined) { known.set(k, n = vars.length); vars.push({ e, i: vars[V[i]].i, st }); } (this.later ||= []).push(i, n);
    }
    for (let k = 0; k < (this.later?.length || 0); k += 2) V[this.later[k]] = this.later[k + 1]; // all at once, so nobody sees a half-settled neighbour
    const used = new Uint8Array(vars.length); for (let i = 0; i < N; i++) used[V[i]] = 1;
    await Promise.all(vars.map(async (v, i) => { if (!used[i]) return; const n = v.e.name; v.water = v.e.wet || /^(flowing_)?water$|^bubble_column$|^(seagrass|kelp)$/.test(n); v.lava = /^(flowing_)?lava$/.test(n); v.fluid = v.lava ? 2 : v.water ? 1 : 0; v.level = /^(flowing_)?(water|lava)$/.test(n) ? v.st.liquid_depth || 0 : 0; v.r = /^(flowing_)?(water|lava)$|^bubble_column$/.test(n) ? { quads: [], opaque: false, light: v.lava ? 15 : 0 } : await this.b.resolve(v.e.id, v.st, v.e.nbt); const bj = this.s.blocksJson[v.e.id] || this.s.blocksJson[v.e.id.replace('grass_block', 'grass')]; v.iso = v.r.opaque || /leaves/.test(n) ? bj?.isotropic : null; v.sway = !!sway(n, 1, 2, 3); v.plain = !v.r.quads.length; v.veil = v.water || VEIL.test(n) ? 1 : 0; v.block = !v.r.opaque && BLOCKER.test(n); v.leaf = /leaves/.test(n); v.tint = v.r.quads.map(q => q.mat.dye || ''); }));
    const O = this.O = new Uint8Array(N), A = this.A = new Uint8Array(N), op = new Uint8Array(N); for (let i = 0; i < N; i++) { const v = vars[V[i]]; O[i] = v.r.opaque ? 1 : 0; A[i] = O[i] || v.leaf ? 1 : 0; op[i] = v.r.opaque || v.block ? 15 : v.veil; }
    this.flood(op); await this.biomes(); const F = await this.fluidMaterials();
    for (let x = 1; x <= sx; x++) for (let z = 1; z <= sz; z++) for (let y = 1, i = (x * Z + z) * Y + 1; y <= sy; y++, i++) { const v = vars[V[i]]; if (v.fluid) this.fluid(i, x, y, z, v, F); if (!v.plain) this.block(i, x, y, z, v); }
    return this;
  }
  flood(op) { // block light and sky light, 0..15
    const { V, vars, X, Y, Z, SX, SZ, step } = this, N = V.length, run = (L, from) => { for (let l = 15; l > 1; l--) { const q = from[l]; for (let k = 0; k < q.length; k++) { const i = q[k]; if (L[i] !== l) continue; for (let d = 0; d < 6; d++) { const j = i + step[d]; if (j < 0 || j >= N) continue; const a = op[j]; if (a === 15) continue; const m = d === 3 && L === this.S && l === 15 && !a ? 15 : l - (a || 1); if (m > L[j]) { L[j] = m; if (m > 1) (m === l ? q : from[m]).push(j); } } } from[l] = []; } };
    const B = this.B = new Uint8Array(N), S = this.S = new Uint8Array(N), qb = Array.from({ length: 16 }, () => []), qs = Array.from({ length: 16 }, () => []), edge = i => { const y = i % Y, r = (i / Y) | 0, z = r % Z, x = (r / Z) | 0; return y === 0 || y === Y - 1 || z === 0 || z === Z - 1 || x === 0 || x === X - 1; };
    for (let i = 0; i < N; i++) { const l = vars[V[i]].r.light; if (l && !edge(i)) { B[i] = l; if (l > 1) qb[l].push(i); } }
    for (let c = 0; c < X * Z; c++) for (let y = Y - 1, i = c * Y + y; y >= 0 && !op[i]; y--, i--) S[i] = 15;
    for (let i = 0; i < N; i++) if (S[i] === 15) for (let d = 0; d < 6; d++) { const j = i + step[d]; if (d !== 2 && j >= 0 && j < N && S[j] < 15 && op[j] < 15) { qs[15].push(i); break; } }
    this.guard(op, () => { run(B, qb); run(S, qs); });
    for (let i = 0; i < N; i++) if (op[i] === 15 && !this.O[i] && !edge(i)) for (let d = 0; d < 6; d++) { const j = i + step[d]; if (op[j] < 15) { if (B[j] > B[i]) B[i] = B[j]; if (S[j] > S[i]) S[i] = S[j]; } }
  }
  guard(op, f) { // the outermost shell must not wrap round into the next row
    const { X, Y, Z } = this, keep = []; for (let x = 0; x < X; x++) for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) if (y === 0 || y === Y - 1) { const i = (x * Z + z) * Y + y; keep.push(i, op[i]); op[i] = 15; } f(); for (let k = 0; k < keep.length; k += 2) op[keep[k]] = keep[k + 1];
    for (let x = 0; x < X; x++) for (let z = 0; z < Z; z++) { const i = (x * Z + z) * Y; if (!this.O[i + Y - 1]) this.S[i + Y - 1] = 15; if (!this.O[i]) { this.S[i] = this.S[i + 1]; this.B[i] = this.B[i + 1]; } }
  }
  /** Grass, leaf and water colours of the biomes, blended over five columns like in the game. */
  async biomes() {
    const b = this.set.biomes, kinds = KINDS, look = this.look = await dyes(this.s, b?.names?.length ? b.names : [this.opt.biome || 'minecraft:plains'], this.opt);
    const { size: [sx, , sz] } = this.set, st = b?.step || 4, nx = Math.ceil(sx / st), nz = Math.ceil(sz / st), cell = (x, z) => b?.cells ? b.cells[Math.min(nx - 1, Math.max(0, Math.floor(x / st))) * nz + Math.min(nz - 1, Math.max(0, Math.floor(z / st)))] || 0 : 0; this.biomeAt = (x, z) => look[cell(x, z)] || look[0];
    const one = look.length === 1, memo = {}; for (const k of kinds) memo[k] = one ? null : new Array(sx * sz); this.dye = (k, x, z) => { if (one) return look[0][k] || [1, 1, 1]; const M = memo[k], i = (x - 1) * sz + z - 1; if (M[i]) return M[i]; const c = [0, 0, 0]; for (let a = -2; a <= 2; a++) for (let e = -2; e <= 2; e++) { const v = this.biomeAt(x - 1 + a, z - 1 + e)[k]; c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; } return (M[i] = c.map(v => v / 25)); };
  }
  /** Brightness of the four corners of a face: open cells next to the corner light it, solid ones darken it. Order: (0,0) (1,0) (0,1) (1,1) along the two axes of the face. */
  corners(c, j, k) {
    const { O, A, B, S } = this, out = this._c ||= new Float64Array(12), b0 = B[c], s0 = S[c], in_ = O[c] ? 0 : A[c]; let n = 0; // leaves darken like solid blocks but let light through: seen through their holes, the inside of a crown is dark
    for (let e = 0; e < 2; e++) for (let f = 0; f < 2; f++) { const a = c + (f ? j : -j), d = c + (e ? k : -k), g = a + (e ? k : -k), oa = O[a] || 0, od = O[d] || 0, og = oa && od ? 1 : O[g] || 0, L = (o, M, i, z) => o ? z : M[i] || z; out[n++] = 1 - .2 * (in_ + (A[a] || 0) + (A[d] || 0) + (oa && od ? 1 : A[g] || 0)); out[n++] = (b0 + L(oa, B, a, b0) + L(od, B, d, b0) + L(og, B, og && oa && od ? a : g, b0)) * 4; out[n++] = (s0 + L(oa, S, a, s0) + L(od, S, d, s0) + L(og, S, og && oa && od ? a : g, s0)) * 4; }
    return out;
  }
  block(i, x, y, z, v) {
    const { O, B, S, V, vars, step, SX, SZ, Q = this.quads } = this, r = v.r, org = this.set.origin, wx = org[0] + x - 1, wy = org[1] + y - 1, wz = org[2] + z - 1, off = v.sway ? sway(v.e.name, wx, wy, wz) : null, glow = r.light, P = this._p ||= new Float64Array(12), axis = [SX, 1, SZ], own = Math.max(B[i], glow) * 16;
    for (let qi = 0; qi < r.quads.length; qi++) {
      const q = r.quads[qi], n = q.n, f = FACE[q.face], a = f === undefined ? -1 : f >> 1, edge = f !== undefined && q.p.every(p => Math.abs(p[a] - (f & 1 ? 0 : 1)) < 1e-4); let c = i;
      if (edge) { const j = i + step[f]; if (O[j]) continue; const o = vars[V[j]]; if ((q.mat.method === 'blend' || r.join) && !v.leaf && o.r.quads.some(w => w.mat.tex === q.mat.tex)) continue; c = j; if (v.block && !O[j]) c = j; }
      const flat = Math.abs(n[0]) > .999 ? 0 : Math.abs(n[1]) > .999 ? 1 : Math.abs(n[2]) > .999 ? 2 : -1, soft = flat >= 0 && q.mat.ao && r.ao && !glow && !v.sway && f !== undefined, dye = v.tint[qi], tint = dye ? this.dye(dye, x, z) : q.mat.tint;
      let C, J, K; if (soft) { J = flat === 0 ? 1 : 0; K = flat === 2 ? 1 : 2; if (!edge && v.block) C = null; else C = this.corners(c, axis[J], axis[K]); }
      const turn = v.iso && f !== undefined && (v.iso === true || v.iso[q.face]) ? hash(wx, wy, wz) & 3 : 0;
      Q.pos.need(12); Q.uv.need(8); Q.color.need(16); Q.light.need(8);
      for (let p = 0; p < 4; p++) {
        const w = q.p[p], uv = q.uv[(p + turn) & 3]; Q.pos.a[Q.pos.n++] = x - 1 + w[0] + (off ? off[0] : 0); Q.pos.a[Q.pos.n++] = y - 1 + w[1] + (off ? off[1] : 0); Q.pos.a[Q.pos.n++] = z - 1 + w[2] + (off ? off[2] : 0); Q.uv.a[Q.uv.n++] = uv[0]; Q.uv.a[Q.uv.n++] = uv[1];
        let ao = 1, bl = Math.max(B[c] * 16, own), sl = S[c] * 16; if (soft && C) { const s = Math.min(1, Math.max(0, w[J])), t = Math.min(1, Math.max(0, w[K])), m0 = (1 - s) * (1 - t), m1 = s * (1 - t), m2 = (1 - s) * t, m3 = s * t; ao = C[0] * m0 + C[3] * m1 + C[6] * m2 + C[9] * m3; bl = C[1] * m0 + C[4] * m1 + C[7] * m2 + C[10] * m3; sl = C[2] * m0 + C[5] * m1 + C[8] * m2 + C[11] * m3; }
        Q.color.a[Q.color.n++] = tint[0] * 255 + .5; Q.color.a[Q.color.n++] = tint[1] * 255 + .5; Q.color.a[Q.color.n++] = tint[2] * 255 + .5; Q.color.a[Q.color.n++] = ao * 255 + .5; Q.light.a[Q.light.n++] = Math.min(240, bl); Q.light.a[Q.light.n++] = Math.min(240, sl);
      }
      Q.normal.put(n[0], n[1], n[2]); Q.mat.put(Q.material(q.mat)); Q.pal.put(v.i); Q.cell.put(x - 1, y - 1, z - 1); Q.flag.put((q.two ? FLAG.two : 0) | (q.mat.dim !== false ? FLAG.shade : 0)); Q.n++;
    }
  }
  async fluidMaterials() {
    const get = async (id, f, tint) => { const r = await this.b.resolve(id, {}), q = r.quads.find(w => w.face === f); return { ...q.mat, tint: tint || q.mat.tint }; }; const names = new Set(this.vars.filter(v => v.r).map(v => v.fluid)), F = {};
    if (names.has(1)) F[1] = [await get('minecraft:water', 'up'), await get('minecraft:water', 'north')]; if (names.has(2)) F[2] = [await get('minecraft:lava', 'up'), await get('minecraft:lava', 'north')];
    if (F[1] && this.opt.javaWater) for (const m of F[1]) if (/water_(still|flow)$/.test(m.tex) && await this.s.rgba(m.tex + '_grey')) m.tex += '_grey'; // the grey picture takes the biome's colour
    return F;
  }
  height(i, k) { const v = this.vars[this.V[i]]; if (v.fluid === k) return this.vars[this.V[i + 1]].fluid === k ? 1 : v.level >= 8 || !v.level ? 8 / 9 : (8 - v.level) / 9; return v.r?.opaque ? -1 : 0; }
  fluid(i, x, y, z, v, F) {
    const k = v.fluid, { V, vars, O, B, S, SX, SZ, quads: Q } = this, same = j => vars[V[j]].fluid === k, [still, flow] = F[k], h0 = this.height(i, k), up = same(i + 1), H = [this.height(i - SZ, k), this.height(i + SX, k), this.height(i + SZ, k), this.height(i - SX, k)]; // north east south west
    const corner = (a, b, d) => { if (h0 >= 1 || a >= 1 || b >= 1) return 1; let w = 0, s = 0; const put = h => { if (h >= .8) { s += h * 10; w += 10; } else if (h >= 0) { s += h; w++; } }; if (a > 0 || b > 0) { const e = this.height(d, k); if (e >= 1) return 1; put(e); } put(h0); put(a); put(b); return s / w; };
    let nw = corner(H[0], H[3], i - SZ - SX), ne = corner(H[0], H[1], i - SZ + SX), se = corner(H[2], H[1], i + SZ + SX), sw = corner(H[2], H[3], i + SZ - SX); if (up) nw = ne = se = sw = 1; const X = x - 1, Y = y - 1, Z = z - 1;
    const tint = k === 1 ? this.dye('water', x, z) : [1, 1, 1], face = (m, p, uv, n, c, two) => { const b = k === 2 ? 240 : Math.max(B[c], B[i]) * 16, s = Math.max(S[c], S[i]) * 16; for (let q = 0; q < 4; q++) { Q.pos.put(X + p[q][0], Y + p[q][1], Z + p[q][2]); Q.uv.put(...uv[q]); Q.color.put(tint[0] * 255 + .5, tint[1] * 255 + .5, tint[2] * 255 + .5, 255); Q.light.put(b, s); } Q.normal.put(...n); Q.mat.put(Q.material(m)); Q.pal.put(v.e.wet ? this.waterEntry() : v.i); Q.cell.put(X, Y, Z); Q.flag.put((two ? FLAG.two : 0) | FLAG.fluid | FLAG.shade); Q.n++; };
    if (!up && !(O[i + 1] && Math.min(nw, ne, se, sw) >= 1)) {
      let fx = 0, fz = 0; const add = (j, dx, dz) => { const o = vars[V[j]]; let d = 0; if (o.fluid === k) d = h0 - this.height(j, k); else if (!o.r.opaque && !o.fluid) { if (same(j - 1)) d = h0 - (this.height(j - 1, k) - 8 / 9); } fx += dx * d; fz += dz * d; }; if (v.level || H.some(h => h > 0 && h < .88)) { add(i - SZ, 0, -1); add(i + SZ, 0, 1); add(i + SX, 1, 0); add(i - SX, -1, 0); }
      const e = .001, p = [[0, nw - e, 0], [0, sw - e, 1], [1, se - e, 1], [1, ne - e, 0]], g = Math.hypot(fx, fz) > 1e-4, a = g ? Math.atan2(fz, fx) - Math.PI / 2 : 0, s = Math.sin(a) * .25, c = Math.cos(a) * .25, uv = g ? [[.5 - c - s, .5 - c + s], [.5 - c + s, .5 + c + s], [.5 + c + s, .5 + c - s], [.5 + c - s, .5 - c - s]] : [[0, 0], [0, 1], [1, 1], [1, 0]]; face(g ? flow : still, p, uv, [0, 1, 0], i + 1, true);
    }
    if (!same(i - 1) && !O[i - 1]) face(still, [[0, .001, 1], [0, .001, 0], [1, .001, 0], [1, .001, 1]], [[0, 1], [0, 0], [1, 0], [1, 1]], [0, -1, 0], i - 1);
    const d = .001, sides = [[-SZ, nw, ne, 0, d, 1, d, 0, 0, -1], [SX, ne, se, 1 - d, 0, 1 - d, 1, 1, 0, 0], [SZ, se, sw, 1, 1 - d, 0, 1 - d, 0, 0, 1], [-SX, sw, nw, d, 1, d, 0, -1, 0, 0]]; // seen from outside: left top, right top
    for (const [o, a, b, x0, z0, x1, z1, nx, ny, nz] of sides) { const j = i + o; if (same(j) || O[j]) continue; face(flow, [[x1, b, z1], [x0, a, z0], [x0, 0, z0], [x1, 0, z1]], [[0, (1 - b) / 2], [.5, (1 - a) / 2], [.5, .5], [0, .5]], [nx, ny, nz], j, k === 1); }
  }
  waterEntry() { if (this._w === undefined) { this._w = this.set.palette.findIndex(e => /^minecraft:(flowing_)?water$/.test(e.id)); if (this._w < 0) { this._w = this.set.palette.length; this.set.palette.push({ id: 'minecraft:water', states: { liquid_depth: 0 }, wet: 0 }); } } return this._w; }
  /** Everything that shines: middle of its cell in set coordinates, level, block. */
  lamps() { const { X, Y, Z, V, vars } = this, out = [], on = vars.map(v => (v.r?.light || 0) > 1); for (let x = 1; x < X - 1; x++) for (let z = 1; z < Z - 1; z++) for (let y = 1, i = (x * Z + z) * Y + 1; y < Y - 1; y++, i++) if (on[V[i]]) out.push({ p: [x - .5, y - .5, z - .5], level: vars[V[i]].r.light, id: vars[V[i]].e.id }); return out; }
  /** Light at a point of the set (set coordinates): [block, sky] 0..15; top of the solid ground below it. */
  lightAt(p) { const x = Math.floor(p[0]) + 1, y = Math.floor(p[1]) + 1, z = Math.floor(p[2]) + 1; if (x < 0 || z < 0 || x >= this.X || z >= this.Z || y >= this.Y) return [0, 15]; if (y < 0) return [0, 0]; const i = (x * this.Z + z) * this.Y + y; return [this.B[i], this.S[i]]; }
  variantAt(p) { const x = Math.floor(p[0]) + 1, y = Math.floor(p[1]) + 1, z = Math.floor(p[2]) + 1; return x < 0 || y < 0 || z < 0 || x >= this.X || y >= this.Y || z >= this.Z ? null : this.vars[this.V[(x * this.Z + z) * this.Y + y]]; }
}
const KINDS = ['grass', 'foliage', 'birch', 'evergreen', 'dry_foliage', 'water'];
/** Colours of the plants and the water of some biomes: [{id, grass, foliage, …, water}]. */
export async function dyes(stack, names, opt = {}) {
  const look = [];
  const pic = async m => stack.rgba(`textures/colormap/${m}`), sample = async (m, t, d) => { const p = await pic(m); if (!p) return [1, 1, 1]; const T = Math.min(1, Math.max(0, t)), H = Math.min(1, Math.max(0, d)) * T, x = Math.floor((1 - T) * (p.w - 1)), y = Math.floor((1 - H) * (p.h - 1)), i = (y * p.w + x) * 4; return [0, 1, 2].map(k => p.data[i + k] / 255); };
  for (const n of names) {
    const id = n.includes(':') ? n : 'minecraft:' + n, c = (await stack.doc('client_biome', id))?.['minecraft:client_biome']?.components || {}, own = stack.own('client_biome').includes(id), cl = (await stack.doc('biome', id))?.['minecraft:biome']?.components?.['minecraft:climate'] || {}, t = cl.temperature ?? .8, d = cl.downfall ?? .4, L = {};
    const from = async (a, map) => { const v = a?.color; if (typeof v === 'string' || Array.isArray(v)) return hex(v); return sample(v?.color_map || map, t, d); };
    L.grass = await from(c['minecraft:grass_appearance'], 'grass'); L.foliage = await from(c['minecraft:foliage_appearance'], 'foliage'); L.birch = await sample('birch', t, d); L.evergreen = await sample('evergreen', t, d); L.dry_foliage = await from(c['minecraft:dry_foliage_color'], 'dry_foliage');
    const w = c['minecraft:water_appearance']?.surface_color; L.water = opt.javaWater && !own ? hex(javaWater(id)) : hex(w || '#44AFF5'); L.waterFog = c['minecraft:water_appearance']; if (c['minecraft:grass_appearance']?.grass_is_shaded) L.grass = L.grass.map((v, i) => (v * 255 + [0x28, 0x34, 0x0a][i]) / 510); look.push({ id, t, d, ...L });
  }
  return look;
}
const hash = (x, y, z) => { let h = Math.imul(x, 73428767) ^ Math.imul(y, 9122713) ^ Math.imul(z, 43828337); h = Math.imul(h ^ h >>> 15, 2246822519); return h >>> 13; };
/** Water colours of the Java edition, for its shader packs. */
export const javaWater = id => { const n = id.replace('minecraft:', ''); return /^swamp/.test(n) ? '#617B64' : /mangrove/.test(n) ? '#3A7A6A' : /cherry/.test(n) ? '#5DB7EF' : /pale_garden/.test(n) ? '#76889D' : /meadow/.test(n) ? '#0E4ECF' : /lukewarm/.test(n) ? '#45ADF2' : /warm_ocean/.test(n) ? '#43D5EE' : /frozen|^legacy/.test(n) ? '#3938C9' : /cold|snowy_taiga|taiga_cold|^grove/.test(n) ? '#3D57D6' : '#3F76E4'; };

/** Column form -> triangle lists per texture for the WebGL renderer (14 numbers per corner). */
export function meshes(Q, center, chunk = 24) {
  const c = Q.columns(), groups = new Map(), shadeOf = (x, y, z) => { const a = Math.abs(x), b = Math.abs(y), d = Math.abs(z); return b >= a && b >= d ? (y > 0 ? 1 : .5) : d >= a ? .8 : .6; }, idx = new Array(Q.n);
  for (let i = 0; i < Q.n; i++) { const m = c.mat[i], two = c.flag[i] & 1, blend = Q.mats[m].method === 'blend', k = m * 2 + two + (blend ? `|${Math.floor(c.cell[i * 3] / chunk)},${Math.floor(c.cell[i * 3 + 1] / chunk)},${Math.floor(c.cell[i * 3 + 2] / chunk)}` : ''); let g = groups.get(k); if (!g) groups.set(k, g = { mat: Q.mats[m], two: !!two, n: 0, list: [], center: [0, 0, 0] }); g.list.push(i); }
  for (const g of groups.values()) {
    const v = g.v = new Float32Array(g.list.length * 84); let o = 0; for (const i of g.list) { const nx = c.normal[i * 3], ny = c.normal[i * 3 + 1], nz = c.normal[i * 3 + 2], sh = c.flag[i] & FLAG.shade ? shadeOf(nx, ny, nz) : 1, A = p => c.color[i * 16 + p * 4 + 3], order = A(0) + A(2) < A(1) + A(3) ? [3, 2, 1, 3, 1, 0] : [2, 1, 0, 3, 2, 0];
      for (const p of order) { const a = i * 12 + p * 3, b = i * 8 + p * 2, d = i * 16 + p * 4; v[o++] = c.pos[a]; v[o++] = c.pos[a + 1]; v[o++] = c.pos[a + 2]; v[o++] = nx; v[o++] = ny; v[o++] = nz; v[o++] = c.uv[b]; v[o++] = c.uv[b + 1]; v[o++] = c.color[d] / 255; v[o++] = c.color[d + 1] / 255; v[o++] = c.color[d + 2] / 255; v[o++] = c.color[d + 3] / 255 * sh; v[o++] = c.light[b] / 240; v[o++] = c.light[b + 1] / 240; } }
    const w = g.list[g.list.length >> 1]; g.center = [c.pos[w * 12], c.pos[w * 12 + 1], c.pos[w * 12 + 2]]; delete g.list;
  }
  return [...groups.values()];
}
