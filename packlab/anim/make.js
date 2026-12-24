// Building bricks: textures, voxel items, block worlds, pixel text, bending sheets, particles, sky.
import { THREE, mat } from './gfx.js';
import { clamp, mix, hash, rng, noise2, hex, lin, TAU } from './core.js';

// --- pictures ---------------------------------------------------------------------------------
export const A = { img: new Map(), geo: {}, font: null, tex: new Map() };
export async function load(pack) {
  A.font = pack.font || A.font; Object.assign(A.geo, pack.geo || {});
  await Promise.all(Object.entries(pack.img || {}).map(async ([k, url]) => { if (A.img.has(k)) return; const i = new Image(); i.src = url; await i.decode(); const c = canvas(i.width, i.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); A.img.set(k, c); }));
  for (const f of pack.fonts || []) { const ff = new FontFace(f.name, `url(${f.url})`, { weight: String(f.weight) }); await ff.load(); document.fonts.add(ff); }
}
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const img = k => { const c = A.img.get(k); if (!c) throw new Error('Bild fehlt: ' + k); return c; };
export const pixels = c => { c = typeof c === 'string' ? img(c) : c; return c.px ||= c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); };
export function tex(k, { smooth = false, repeat = false, mips = true, ink = false } = {}) {
  const key = typeof k === 'string' && `${k}|${smooth}|${repeat}|${mips}|${ink}`; if (key && A.tex.has(key)) return A.tex.get(key);
  const t = new THREE.CanvasTexture(typeof k === 'string' ? img(k) : k); t.colorSpace = ink ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : t.magFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (key) A.tex.set(key, t); return t;
}
/** Picture drawn by code: paint(ctx, w, h). */
export const draw = (w, h, paint) => { const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; paint(x, w, h); return c; };
/** Grey picture times a colour (grass, leaves, leather). */
/** Same picture in other colours: brightness runs through a list of colours from dark to light. */
export const recolor = (k, ramp, { from = 0, to = 1 } = {}) => { const s = typeof k === 'string' ? img(k) : k, P = pixels(s).data, C = ramp.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))); return draw(s.width, s.height, (x, w, h) => { const d = x.createImageData(w, h); for (let i = 0; i < P.length; i += 4) { const v = clamp(((P[i] * .3 + P[i + 1] * .59 + P[i + 2] * .11) / 255 - from) / (to - from)) * (C.length - 1), a = Math.min(C.length - 2, v | 0); for (let c = 0; c < 3; c++) d.data[i + c] = C[a][c] + (C[a + 1][c] - C[a][c]) * (v - a); d.data[i + 3] = P[i + 3]; } x.putImageData(d, 0, 0); }); };
/** Only those pixels for which keep(r, g, b, x, y) holds. */
export const only = (k, keep) => { const s = typeof k === 'string' ? img(k) : k, P = pixels(s).data; return draw(s.width, s.height, (x, w, h) => { const d = x.createImageData(w, h); for (let i = 0; i < P.length; i += 4) if (P[i + 3] && keep(P[i], P[i + 1], P[i + 2], i / 4 % w, i / 4 / w | 0)) d.data.set(P.subarray(i, i + 4), i); x.putImageData(d, 0, 0); }); };
export const tinted = (k, color) => draw(img(k).width, img(k).height, (x, w, h) => { x.drawImage(img(k), 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; x.drawImage(img(k), 0, 0); });

// --- geometry ---------------------------------------------------------------------------------
class Quads {
  constructor(layers) { this.p = []; this.n = []; this.u = []; this.c = []; this.l = layers ? [] : null; this.i = []; }
  add(a, b, c, d, n, uv, col = [1, 1, 1], layer = 0, flip = false) { const o = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) this.n.push(...n); this.u.push(...uv); if (typeof col[0] === 'number' && col.length === 3) for (let k = 0; k < 4; k++) this.c.push(...col); else for (let k = 0; k < 4; k++) { const v = col[k]; this.c.push(...(Array.isArray(v) ? v : [v, v, v])); } if (this.l) this.l.push(layer, layer, layer, layer); if (flip) this.i.push(o + 1, o + 2, o + 3, o + 1, o + 3, o); else this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (this.l) g.setAttribute('layer', new THREE.Float32BufferAttribute(this.l, 1)); g.setIndex(this.i); return g; }
}
// Corner order of a face: bottom-left, bottom-right, top-right, top-left, seen from outside; u, v axes follow the picture.
export const FACE = {
  south: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], north: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, -1]], east: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 0]], west: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], [-1, 0, 0]],
  up: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0], [0, 1, 0]], down: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, -1, 0]]
};
/** Box around [x0,y0,z0]..[x1,y1,z1]; uv(face) -> [u0, v0, u1, v1] in 0..1 with v down, or false to leave the face out. */
export function boxInto(q, a, b, uv, col, layer) {
  for (const [k, F] of Object.entries(FACE)) { const r = uv(k); if (!r) continue; const P = F.slice(0, 4).map(c => c.map((v, i) => v ? b[i] : a[i])), [u0, v0, u1, v1] = r; q.add(...P, F[4], [u0, 1 - v1, u1, 1 - v1, u1, 1 - v0, u0, 1 - v0], col, layer?.(k)); }
}
/** Plain box in blocks, texture laid on with 16 pixels per block. */
export function box(w, h, d, map, o = {}) {
  const q = new Quads(), at = o.at || [-w / 2, -h / 2, -d / 2], S = o.scale || 1, [ox, oy] = o.shift || [0, 0]; const len = { south: [w, h], north: [w, h], east: [d, h], west: [d, h], up: [w, d], down: [w, d] };
  boxInto(q, at, [at[0] + w, at[1] + h, at[2] + d], k => o.only && !o.only.includes(k) ? false : [ox, oy, ox + len[k][0] / S, oy + len[k][1] / S], o.color); const m = new THREE.Mesh(q.geo(), o.mat || mat({ map: map && (map.isTexture ? map : tex(map, { repeat: true })), ...o, tint: o.tint })); return m;
}
export const cubeGeo = (() => { let g; return () => { if (!g) { const q = new Quads(); boxInto(q, [-.5, -.5, -.5], [.5, .5, .5], () => [0, 0, 1, 1]); g = q.geo(); } return g; }; })();
export function plane(w, h, map, o = {}) { const g = new THREE.PlaneGeometry(w, h); return new THREE.Mesh(g, mat({ map, side: THREE.DoubleSide, ...o })); }

/** A picture as a solid of tiny cubes, one pixel thick: the game's look of items in the hand. */
const extruded = new WeakMap();
export function solid(c, { size = 1, thick = 1 / 16, min = 8, crop = false } = {}) {
  c = typeof c === 'string' ? img(c) : c; const key = `${size}|${thick}|${crop}`; let m = extruded.get(c); if (!m) extruded.set(c, m = {}); if (m[key]) return m[key];
  const { width: w, height: h, data: D } = pixels(c), on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && D[(y * w + x) * 4 + 3] > min, q = new Quads(), s = size / Math.max(w, h), z = thick / 2, X = x => (x - w / 2) * s, Y = y => (h / 2 - y) * s;
  const uv = (x, y) => { const u = (x + .5) / w, v = 1 - (y + .5) / h; return [u, v, u, v, u, v, u, v]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // runs of pixels share their front and back
    if (!on(x, y)) continue; const a = X(x), b = X(x + 1), t = Y(y), d = Y(y + 1), U = uv(x, y);
    if (!on(x - 1, y)) q.add([a, d, -z], [a, d, z], [a, t, z], [a, t, -z], [-1, 0, 0], U); if (!on(x + 1, y)) q.add([b, d, z], [b, d, -z], [b, t, -z], [b, t, z], [1, 0, 0], U); if (!on(x, y - 1)) q.add([a, t, z], [b, t, z], [b, t, -z], [a, t, -z], [0, 1, 0], U); if (!on(x, y + 1)) q.add([a, d, -z], [b, d, -z], [b, d, z], [a, d, z], [0, -1, 0], U);
    if (on(x - 1, y)) continue; let e = x; while (on(e + 1, y)) e++; const B = X(e + 1), u0 = x / w, u1 = (e + 1) / w, v0 = 1 - (y + 1) / h, v1 = 1 - y / h; q.add([a, d, z], [B, d, z], [B, t, z], [a, t, z], [0, 0, 1], [u0, v0, u1, v0, u1, v1, u0, v1]); q.add([B, d, -z], [a, d, -z], [a, t, -z], [B, t, -z], [0, 0, -1], [u1, v0, u0, v0, u0, v1, u1, v1]);
  }
  return m[key] = q.geo();
}
export const itemKey = n => n.includes('/') ? n : 'items/' + n;
export function item(name, o = {}) { const c = typeof name === 'string' ? img(itemKey(name)) : name; const m = new THREE.Mesh(solid(c, o), o.mat || mat({ map: typeof name === 'string' ? tex(itemKey(name), { mips: false }) : tex(name, { mips: false }), cut: .03, ...o })); return m; }

// --- block worlds -----------------------------------------------------------------------------
export const GRASS = '#79c05a', LEAF = '#59ae30';
const P = 'blocks/';
export const BLOCK = {
  grass: { top: 'grass_top*', side: 'grass+', bottom: 'dirt' }, dirt: { all: 'dirt' }, stone: { all: 'stone' }, cobble: { all: 'cobblestone' }, planks_oak: { all: 'planks_oak' }, planks_spruce: { all: 'planks_spruce' }, planks_dark: { all: 'planks_big_oak' }, bricks: { all: 'stonebrick' }, bricks_cracked: { all: 'stonebrick_cracked' }, bricks_mossy: { all: 'stonebrick_mossy' },
  log_oak: { top: 'log_oak_top', bottom: 'log_oak_top', side: 'log_oak' }, log_spruce: { top: 'log_spruce_top', bottom: 'log_spruce_top', side: 'log_spruce' }, leaves: { all: 'leaves_oak*', leaf: true }, sand: { all: 'sand' }, gravel: { all: 'gravel' }, obsidian: { all: 'obsidian' }, bookshelf: { top: 'planks_oak', bottom: 'planks_oak', side: 'bookshelf' },
  deepslate: { all: 'deepslate/deepslate_bricks' }, tiles: { all: 'deepslate/deepslate_tiles' }, blackbrick: { all: 'polished_blackstone_bricks' }, snow: { all: 'snow' }, tallgrass: { all: 'tallgrass*', cross: true }, fern: { all: 'fern*', cross: true }, poppy: { all: 'flower_rose', cross: true }, dandelion: { all: 'flower_dandelion', cross: true }, cornflower: { all: 'flower_cornflower', cross: true }, daisy: { all: 'flower_oxeye_daisy', cross: true },
  water: { all: 'water!' }, glow: { all: 'glowstone' }, gold: { all: 'gold_block' }, terracotta: { all: 'hardened_clay_stained_red' }, wool_white: { all: 'wool_colored_white' }
};
/** All block pictures of a scene as one array texture. */
export class Blocks {
  constructor({ grass = GRASS, leaf = LEAF, water = '#2f55c8' } = {}) { this.grass = grass; this.leaf = leaf; this.waterC = water; this.id = new Map(); this.data = []; this.mats = []; }
  layer(k) {
    if (this.id.has(k)) return this.id.get(k); let c; const f = n => P + n;
    if (k === 'grass+') c = draw(16, 16, x => { const s = tinted(f('grass_side'), this.grass), d = pixels(f('grass_side')); x.drawImage(img(f('dirt')), 0, 0); const o = x.getImageData(0, 0, 16, 16), g = pixels(s); for (let i = 0; i < 256; i++) if (d.data[i * 4 + 3] > 128 && (i >> 4) < 4 + (hash(i % 16) * 2 | 0)) for (let j = 0; j < 3; j++) o.data[i * 4 + j] = g.data[i * 4 + j]; x.putImageData(o, 0, 0); });
    else if (k.endsWith('*')) c = tinted(f(k.slice(0, -1)), k.startsWith('leaves') ? this.leaf : this.grass); else if (k.endsWith('!')) c = draw(16, 16, x => { x.fillStyle = this.waterC; x.fillRect(0, 0, 16, 16); for (let i = 0; i < 256; i++) { x.fillStyle = `rgba(255,255,255,${(hash(i % 16 >> 1, i >> 4) * .1).toFixed(3)})`; x.fillRect(i % 16, i >> 4, 1, 1); } }); else c = img(f(k));
    const n = this.data.length, flat = draw(16, 16, x => { x.drawImage(c, 0, 0, 16, 16 * c.height / c.width); }); this.data.push(pixels(flat).data); this.id.set(k, n); this.dirty = true; return n;
  }
  texture() {
    if (this.tex && !this.dirty) return this.tex; const n = this.data.length, d = new Uint8Array(n * 1024); this.data.forEach((a, i) => { for (let y = 0; y < 16; y++) d.set(a.subarray((15 - y) * 64, (16 - y) * 64), i * 1024 + y * 64); });
    const t = new THREE.DataArrayTexture(d, 16, 16, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; this.tex = t; this.dirty = false; for (const m of this.mats) m.uniforms.map.value = t; return t;
  }
  material(o = {}) { const m = mat({ array: true, vertexColors: true, map: null, ...o }); this.mats.push(m); m.uniforms.map.value = this.texture(); return m; }
  /** at(x, y, z) -> block name or falsy, drawn for the box lo..hi (inclusive). */
  world(at, lo, hi, o = {}) {
    const q = new Quads(true), memo = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, get = (x, y, z) => { const k = key(x, y, z); let v = memo.get(k); if (v === undefined) memo.set(k, v = at(x, y, z) || null); return v; }, full = b => b && !BLOCK[b]?.cross && !BLOCK[b]?.leaf;
    for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (let x = lo[0]; x <= hi[0]; x++) {
      const b = get(x, y, z); if (!b) continue; const D = BLOCK[b]; if (!D) throw new Error('Block unbekannt: ' + b);
      if (D.cross) { const l = this.layer(D.all), j = .3 * (hash(x, z, 1) - .5), i = .3 * (hash(x, z, 2) - .5), s = .85 + .3 * hash(x, z, 5); for (const [a, c] of [[[.1, .1], [.9, .9]], [[.1, .9], [.9, .1]]]) { const A = [x + a[0] + j, y, z + a[1] + i], C = [x + c[0] + j, y, z + c[1] + i], T = p => [p[0], y + s, p[2]]; q.add(A, C, T(C), T(A), [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [.55, .55, 1.05, 1.05], l); q.add(C, A, T(A), T(C), [0, 1, 0], [1, 0, 0, 0, 0, 1, 1, 1], [.55, .55, 1.05, 1.05], l); } continue; }
      for (const [k, F] of Object.entries(FACE)) {
        const n = F[4], o1 = get(x + n[0], y + n[1], z + n[2]); if (full(o1) || (D.leaf && o1 === b && (n[0] + n[1] + n[2] < 0))) continue;
        const ao = F.slice(0, 4).map(c => { const s = c.map((v, i) => n[i] ? 0 : v * 2 - 1), e = [0, 1, 2].filter(i => !n[i]), g = (u, v) => full(get(x + n[0] + (e[0] === 0 ? s[0] * u : 0), y + n[1] + (e[0] === 1 ? s[1] * u : e[1] === 1 ? s[1] * v : 0), z + n[2] + (e[1] === 2 ? s[2] * v : 0))); const a = g(1, 0), d = g(0, 1), c2 = g(1, 1); return [.42, .62, .8, 1][a && d ? 0 : 3 - a - d - c2]; });
        const l = this.layer(D[k === 'up' ? 'top' : k === 'down' ? 'bottom' : 'side'] || D.all); q.add(...F.slice(0, 4).map(c => [x + c[0], y + c[1], z + c[2]]), n, [0, 0, 1, 0, 1, 1, 0, 1], ao, l, ao[0] + ao[2] < ao[1] + ao[3]);
      }
    }
    const m = new THREE.Mesh(q.geo(), this.material({ cut: .4, side: THREE.FrontSide, ...o })); return m;
  }
  /** One block, centred, e.g. to throw around. */
  cube(name, o = {}) { const D = BLOCK[name], q = new Quads(true); boxInto(q, [-.5, -.5, -.5], [.5, .5, .5], () => [0, 0, 1, 1], undefined, k => this.layer(D[k === 'up' ? 'top' : k === 'down' ? 'bottom' : 'side'] || D.all)); return new THREE.Mesh(q.geo(), this.material(o)); }
}
/** Oak tree as a block function around its foot. */
export const oak = (X, Y, Z, H = 5, wood = 'log_oak', leaf = 'leaves') => (x, y, z) => { const a = x - X, b = y - Y, c = z - Z, r = Math.max(Math.abs(a), Math.abs(c)); if (!a && !c && b >= 0 && b < H) return wood; const top = b - H; if (top >= -2 && top < 0 && r <= 2 && !(Math.abs(a) === 2 && Math.abs(c) === 2 && hash(x, y, z) < .6)) return leaf; if (top >= 0 && top < 2 && r <= 1 && !(top === 1 && Math.abs(a) === 1 && Math.abs(c) === 1)) return leaf; };

// --- pixel text -------------------------------------------------------------------------------
const MISSING = [5, 8, [31, 17, 17, 17, 17, 17, 31, 0], 0];
export const glyph = c => A.font[c] || (c === ' ' ? [3, 0, [], 0] : MISSING); // [width, rows, bits per row (left = high bit), offset from the line's top]
export const textWidth = (s, gap = 1) => [...s].reduce((n, c) => n + glyph(c)[0] + gap, -gap);
/** Pixel text into a 2D context; s = size of one font pixel. */
export function text(x, str, X, Y, s, { color = '#fff', shadow = null, align = 'left', gap = 1, each } = {}) {
  let w = textWidth(str, gap) * s, p = align === 'center' ? X - w / 2 : align === 'right' ? X - w : X; [...str].forEach((c, i) => { const g = glyph(c), put = (col, d) => { x.fillStyle = col; g[2].forEach((row, y) => { for (let b = 0, n = 0; b <= g[0]; b++) { if (b < g[0] && row >> (g[0] - 1 - b) & 1) n++; else if (n) { x.fillRect(p + (b - n) * s + d, Y + (y + g[3]) * s + d, n * s + .3, s + .3); n = 0; } } }); };
    const go = () => { if (shadow) put(shadow, s); put(typeof color === 'function' ? color(i) : color, 0); }; if (each) { x.save(); const k = each(i, p + g[0] * s / 2, Y + 4 * s); if (k !== false) go(); x.restore(); } else go(); p += (g[0] + gap) * s; }); return w;
}
export const textCanvas = (s, o = {}) => { const W = textWidth(s, o.gap ?? 1), up = 2, pad = o.pad ?? 1; return draw(W + 2 * pad, 8 + up + 2 * pad, x => text(x, s, pad, pad + up, 1, { color: '#fff', ...o })); };
/** Pixel text as solid cubes. */
export function text3d(str, { thick = 2, color = '#ffffff', side, px = 1 / 8, ...o } = {}) { const c = textCanvas(str, { color, ...o }), g = solid(c, { size: Math.max(c.width, c.height) * px, thick: thick * px }); const m = new THREE.Mesh(g, mat({ map: tex(c, { mips: false }), cut: .5, ...o })); m.w = c.width * px; return m; }

// --- sheets that bend (maps, pages) -----------------------------------------------------------
export class Sheet extends THREE.Mesh {
  constructor(w, h, front, back, { nx = 40, ny = 12, ...o } = {}) { const g = new THREE.PlaneGeometry(w, h, nx, ny); super(g, mat({ map: front, back, side: THREE.DoubleSide, cut: .5, ...o })); this.flat = g.attributes.position.array.slice(); this.W = w; this.H = h; this.frustumCulled = false; }
  /** f(x, y) -> [x, y, z] for every point of the flat sheet. */
  bend(f) { const p = this.geometry.attributes.position, a = p.array, b = this.flat; for (let i = 0; i < a.length; i += 3) { const q = f(b[i], b[i + 1]); a[i] = q[0]; a[i + 1] = q[1]; a[i + 2] = q[2]; } p.needsUpdate = true; this.geometry.computeVertexNormals(); return this; }
  /** Rolled back over itself behind the line at distance d along the direction angle a. */
  curl(d, a = 0, r = .08) { const c = Math.cos(a), s = Math.sin(a); return this.bend((x, y) => { const e = x * c + y * s - d; if (e <= 0) return [x, y, 0]; const f = e < Math.PI * r ? r * Math.sin(e / r) : -(e - Math.PI * r), z = e < Math.PI * r ? r * (1 - Math.cos(e / r)) : 2 * r + .002; return [x + (f - e) * c, y + (f - e) * s, z]; }); }
}

// --- particles --------------------------------------------------------------------------------
export class Cubes extends THREE.InstancedMesh {
  constructor(n, o = {}) { super(o.geo || cubeGeo(), mat({ unlit: 0, ...o }), n); this.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); this.k = 0; this.frustumCulled = false; this.o = new THREE.Object3D(); this.count = 0; }
  begin() { this.k = 0; return this; }
  put(p, s, rot = [0, 0, 0], col) { if (this.k >= this.instanceMatrix.count || !(Array.isArray(s) ? s[0] > 0 : s > 0)) return; const o = this.o; o.position.set(...p); o.rotation.set(...rot); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.updateMatrix(); o.matrix.toArray(this.instanceMatrix.array, this.k * 16); if (col) this.instanceColor.array.set(col.slice(0, 3), this.k * 3); this.k++; }
  end() { this.count = this.k; this.visible = this.k > 0; this.instanceMatrix.needsUpdate = true; this.instanceColor.needsUpdate = true; }
}
/** Flight of piece i of a burst at time t after it: ballistic, tumbling, bouncing once on the floor. */
export function fly(i, t, { seed = 1, at = [0, 0, 0], speed = [3, 7], dir = [0, 1, 0], cone = 1, g = 14, floor = -1e9, spin = 9, drag = 0, spread = 0, bounce = .32 } = {}) {
  const r = k => hash(i, seed, k), a = r(1) * TAU, z = 1 - r(2) * (1 - Math.cos(cone * Math.PI)), q = Math.sqrt(1 - z * z), D = new THREE.Vector3(...dir).normalize(), X = Math.abs(D.y) < .99 ? new THREE.Vector3(0, 1, 0).cross(D).normalize() : new THREE.Vector3(1, 0, 0), Y = D.clone().cross(X), v = mix(speed[0], speed[1], r(3)), d = D.multiplyScalar(z).addScaledVector(X, Math.cos(a) * q).addScaledVector(Y, Math.sin(a) * q).multiplyScalar(v);
  const p0 = at.map((c, j) => c + (r(4 + j) - .5) * spread), k = drag ? (1 - Math.exp(-drag * t)) / drag : t; let x = p0[0] + d.x * k, y = p0[1] + d.y * k - g * t * t / 2, w = p0[2] + d.z * k, tt = t;
  if (y < floor) { const T = (d.y + Math.sqrt(Math.max(0, d.y * d.y + 2 * g * (p0[1] - floor)))) / g, u = t - T, vy = -(d.y - g * T) * bounce, end = 2 * vy / g; const s = Math.min(u, end); y = floor + Math.max(0, vy * s - g * s * s / 2); const fr = (1 - Math.exp(-3 * u)) / 3 * .6; x = p0[0] + d.x * (T + fr); w = p0[2] + d.z * (T + fr); tt = T + fr; }
  return { p: [x, y, w], r: [(r(7) - .5) * spin * tt + r(8) * 6, (r(9) - .5) * spin * tt, (r(10) - .5) * spin * tt], v: d };
}
/** White smoke of a vanished mob: flat pixel crosses that shrink and rise. */
export function poof(C, t, at, { n = 26, size = .11, spread = .55, life = .9, seed = 3, col = [3, 3, 3], rise = .5 } = {}) {
  if (t < 0 || t > life) return; for (let i = 0; i < n; i++) { const r = k => hash(i, seed, k), l = life * (.45 + .55 * r(1)), k = t / l; if (k >= 1) continue; const e = 1 - (1 - k) ** 3, a = r(2) * TAU, R = spread * Math.sqrt(r(3)) * (.35 + e), c = [at[0] + Math.cos(a) * R, at[1] + (r(4) - .5) * spread * 1.3 + rise * e * r(5), at[2] + Math.sin(a) * R]; const s = size * (.5 + r(6)) * (1 - k * .75), m = k < .55 ? 5 : k < .8 ? 3 : 1; for (let j = 0; j < m; j++) { const d = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]][j]; C.put([c[0] + d[0] * s, c[1] + d[1] * s, c[2]], s, [0, 0, 0], col); } }
}
/** Ring of glowing dashes that runs outward. */
export function ring(C, t, at, { n = 26, from = .2, to = 2, dur = .33, size = .09, col = [4, 4, 4], normal = 'z', gap = 1 } = {}) { const k = t / dur; if (k < 0 || k >= 1) return; const R = mix(from, to, 1 - (1 - k) ** 2.2), s = size * (1 - k * .8); for (let i = 0; i < n; i++) { const a = i / n * TAU + .13, c = Math.cos(a) * R, d = Math.sin(a) * R; const p = normal === 'z' ? [at[0] + c, at[1] + d, at[2]] : [at[0] + c, at[1], at[2] + d]; C.put(p, [s * (1 + (1 - k) * 1.5) * gap, s, s], normal === 'z' ? [0, 0, a + Math.PI / 2] : [0, -a - Math.PI / 2, 0], col); } }

// --- sky --------------------------------------------------------------------------------------
export function sky({ top = '#0a1240', mid = '#16307a', low = '#2a4f9a', stars = 0, few = .8, gain = 1 } = {}) {
  const u = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, c: { value: new THREE.Vector3() }, st: { value: stars }, few: { value: few }, sun: { value: new THREE.Vector4(0, 1, 0, 0) }, sunC: { value: new THREE.Vector3(1, 1, 1) } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false, blending: THREE.NoBlending,
    vertexShader: 'out vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p; }',
    fragmentShader: `precision highp float; in vec3 d; out vec4 o; uniform vec3 a, b, c, sunC; uniform vec4 sun; uniform float st, few; float h(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      void main() { vec3 n = normalize(d); float y = max(n.y, 0.); vec3 k = mix(c, b, smoothstep(0., .22, y)); k = mix(k, a, smoothstep(.15, .8, y)); if (n.y < 0.) k = c * (1. + n.y * .6);
      k += sunC * pow(max(dot(n, normalize(sun.xyz)), 0.), 24.) * sun.w; if (st > 0. && n.y > 0.) { vec3 q = abs(n); float f = q.x > q.y && q.x > q.z ? 1. : q.y > q.z ? 2. : 3.; vec2 u = (f == 1. ? n.yz / q.x : f == 2. ? n.xz / q.y : n.xy / q.z) * 34., g = floor(u); float r = h(vec3(g, f * 7. + sign(n.x + n.z))); if (r > few) { vec2 e = abs(fract(u) - .5 - .3 * (vec2(h(vec3(g, 3.)), h(vec3(g, 5.))) - .5)); k += st * (.25 + 4. * fract(r * 77.) * fract(r * 77.)) * step(max(e.x, e.y), .035 + .03 * fract(r * 31.)) * vec3(.8, .9, 1.) * smoothstep(0., .25, n.y); } } o = vec4(k, 1.); }` }));
  m.renderOrder = -100; m.frustumCulled = false; m.noShadow = true; m.set = o => { const f = (v, h) => { if (h) v.set(...lin(hex(h)).slice(0, 3).map(x => x * (o.gain ?? gain))); }; f(u.a.value, o.top); f(u.b.value, o.mid); f(u.c.value, o.low); if (o.stars !== undefined) u.st.value = o.stars; if (o.sun) u.sun.value.set(...o.sun); if (o.sunCol) u.sunC.value.set(...o.sunCol); return m; };
  return m.set({ top, mid, low, gain });
}
/** Blocky clouds: one flat box per cell of a noise field. open: within that many cells overhead only single small clouds are left. */
export function clouds({ y = 28, cell = 9, high = 3, reach = 13, seed = 5, cover = .56, tint = [1, 1, 1], glow = 0, unlit = .55, alpha = .75, open = 0 } = {}) {
  const q = new Quads(), on = (i, j) => { const o = open ? Math.exp(-(((i + .5) ** 2 + (j + .5) ** 2) / open ** 2)) : 0; return noise2(i * .33, j * .33, seed) * .7 * (1 - o) + hash(i, j, seed) * (.3 + .4 * o) > cover + .2 * o; }; for (let i = -reach; i < reach; i++) for (let j = -reach; j < reach; j++) { if (!on(i, j)) continue; const side = { east: on(i + 1, j), west: on(i - 1, j), south: on(i, j + 1), north: on(i, j - 1) }; boxInto(q, [i * cell, y, j * cell], [(i + 1) * cell, y + high, (j + 1) * cell], k => side[k] ? false : [0, 0, 1, 1]); }
  const m = new THREE.Mesh(q.geo(), mat({ tint, unlit, glow, alpha, blend: alpha < 1 })); m.noShadow = true; m.frustumCulled = false; m.renderOrder = -50; return m;
}
/** Square moon or sun from the game's picture, or a plain glowing square. */
export function disc(size, dist, dir, col = [6, 7, 9], map) { const m = plane(size, size, map, { unlit: 1, tint: [0, 0, 0], glow: 1, glowTint: col, blend: !!map, add: map ? 1 : 0, depthWrite: false }); if (map) m.material.uniforms.tint.value.set(1, 1, 1, 1); else { m.material.uniforms.tint.value.set(1, 1, 1, 1); } const d = new THREE.Vector3(...dir).normalize().multiplyScalar(dist); m.position.copy(d); m.lookAt(0, 0, 0); m.noShadow = true; m.renderOrder = -60; m.frustumCulled = false; return m; }

// --- framing ----------------------------------------------------------------------------------
/** World position that shows up at x (0..400) and y (0..225) of the picture, at distance d in front of the camera. */
export function spot(cam, x, y, d) { const k = Math.tan(cam.fov * Math.PI / 360) * d, v = new THREE.Vector3((x / 200 - 1) * k * cam.aspect, (1 - y / 112.5) * k, -d); cam.updateMatrixWorld(); return v.applyMatrix4(cam.matrixWorld); }
/** Distance at which something w blocks wide covers n of the picture's 400 units. */
export const far = (cam, w, n) => w * 400 / n / (2 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect);

// --- 2D helpers -------------------------------------------------------------------------------
export const rrect = (x, X, Y, W, H, r) => { x.beginPath(); x.roundRect(X, Y, W, H, r); };
/** Something drawn around its own centre with scale and turn. */
export const at2 = (x, X, Y, s, a, f) => { if (!(Array.isArray(s) ? s[0] && s[1] : s)) return; x.save(); x.translate(X, Y); if (a) x.rotate(a); Array.isArray(s) ? x.scale(...s) : x.scale(s, s); f(x); x.restore(); };
/** The game's raised or sunk panel, drawn in font-size pixels s. */
export function panel(x, X, Y, W, H, s, { fill = '#c6c6c6', light = '#ffffff', dark = '#555555', line = '#000000', sunk = false, round = true } = {}) { const [a, b] = sunk ? [dark, light] : [light, dark]; x.fillStyle = line; if (line) { if (round) { x.fillRect(X + s, Y, W - 2 * s, H); x.fillRect(X, Y + s, W, H - 2 * s); } else x.fillRect(X, Y, W, H); X += s; Y += s; W -= 2 * s; H -= 2 * s; } x.fillStyle = b; x.fillRect(X, Y, W, H); x.fillStyle = a; x.fillRect(X, Y, W - s * (sunk ? 1 : 2), H - s * (sunk ? 1 : 2)); x.fillStyle = fill; const q = sunk ? 1 : 2; x.fillRect(X + q * s, Y + q * s, W - 2 * q * s, H - 2 * q * s); }
export const sprite = (x, k, X, Y, s) => { const c = typeof k === 'string' ? img(itemKey(k)) : k; x.imageSmoothingEnabled = false; x.drawImage(c, X - s / 2, Y - s / 2, s, s); };
