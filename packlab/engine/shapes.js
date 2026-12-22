// Shapes of vanilla blocks that are not plain cubes. Sizes, directions and connection rules were measured by
// casting rays in the official server (tests/shapes_bp); tests/test_shapes.py repeats that comparison.
import { FACES } from './geometry.js';
import { mul, trans, rotZYX, point, dir } from './mat.js';
import { DYES, banner, bed, bellCup, book, chest, conduit, hangingSign, lecternBook, pot, shulkerBox, sign, skull } from './models.js';

const DIRS = ['up', 'down', 'north', 'south', 'east', 'west'], ALONG = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0] };
const CARD = ['south', 'west', 'north', 'east'], SIDE = ['down', 'up', 'north', 'south', 'west', 'east'];
export const near = n => { let b = 'up', d = -2; for (const [k, F] of Object.entries(FACES)) { const v = F[4][0] * n[0] + F[4][1] * n[1] + F[4][2] * n[2]; if (v > d) { d = v; b = k; } } return b; };

// Box in 1/16. m: material per face, or one for all (null leaves the face out). uv: [u0, v0, u1, v1, quarter turns] per face or for all.
export function el(a, b, m, uv) {
  const out = [];
  for (const f of DIRS) {
    const mat = m && typeof m === 'object' ? (f in m ? m[f] : 'all' in m ? m.all : f) : m ?? f; if (mat === null) continue;
    const F = FACES[f], p = F.slice(0, 4).map(k => [0, 1, 2].map(i => (k[i] ? b[i] : a[i]) / 16)), r = Array.isArray(uv) ? uv : uv?.[f] ?? uv?.all;
    let t = p.map(([x, y, z]) => ({ north: [1 - x, 1 - y], south: [x, 1 - y], east: [1 - z, 1 - y], west: [z, 1 - y], up: [x, z], down: [x, 1 - z] })[f]);
    if (r) { const lo = [0, 1].map(i => Math.min(...t.map(v => v[i]))), hi = [0, 1].map(i => Math.max(...t.map(v => v[i]))); t = t.map(v => { let [s, q] = [0, 1].map(i => hi[i] > lo[i] ? (v[i] - lo[i]) / (hi[i] - lo[i]) : 0); for (let k = 0; k < (r[4] || 0); k++) [s, q] = [q, 1 - s]; return [(r[0] + s * (r[2] - r[0])) / 16, (r[1] + q * (r[3] - r[1])) / 16]; }); }
    out.push({ p, n: F[4], uv: t, mat, face: f });
  }
  return out;
}
export const box = (a, b) => el(a, b);
export function move(qs, m) { return qs.map(q => { const n = dir(m, q.n), k = near(n), F = FACES[k][4]; return { ...q, p: q.p.map(v => point(m, v)), n, face: Math.abs(F[0] * n[0] + F[1] * n[1] + F[2] * n[2]) > .9999 ? k : 'mesh' }; }); }
const about = (o, x, y, z) => mul(mul(trans(...o.map(v => v / 16)), rotZYX(x, y, z)), trans(...o.map(v => -v / 16)));
const spin = (qs, x, y, z, o = [8, 8, 8]) => move(qs, about(o, x, y, z));
const cw = (qs, quarters) => quarters % 4 ? spin(qs, 0, -90 * quarters, 0) : qs; // clockwise seen from above: south, west, north, east
const shift = (qs, x, y, z) => move(qs, trans(x / 16, y / 16, z / 16));
const flipY = qs => qs.map(q => ({ ...q, p: q.p.map(([x, y, z]) => [x, 1 - y, z]).reverse(), uv: [...q.uv].reverse(), n: [q.n[0], -q.n[1], q.n[2]], mat: { up: 'down', down: 'up' }[q.mat] || q.mat, face: { up: 'down', down: 'up' }[q.face] || q.face }));
const sheet = (a, b, mat, uv) => { const i = [0, 1, 2].find(k => a[k] === b[k]), f = ['east', 'up', 'south'][i]; return el(a, b, { all: null, [f]: mat }, uv).map(q => ({ ...q, two: true, face: 'mesh' })); }; // flat, visible from both sides
const aim = (qs, face) => ({ up: qs, down: spin(qs, 180, 0, 0), south: spin(qs, 90, 0, 0), north: spin(qs, -90, 0, 0), east: spin(qs, 0, 0, -90), west: spin(qs, 0, 0, 90) })[face] || qs; // built pointing up
export const cross = (mat = 'side', a = .8, y0 = 0, y1 = 16, uv = [0, 0, 16, 16]) => [45, -45].flatMap(d => spin(sheet([8 - (8 - a) * Math.SQRT2, y0, 8], [8 + (8 - a) * Math.SQRT2, y1, 8], mat, uv), 0, d, 0)); // spans the block from corner to corner
const fan = (mat, y, a) => [0, 1, 2, 3].flatMap(k => cw(spin(sheet([0, y, -8], [16, y, 8], mat, [0, 0, 16, 16]), a, 0, 0, [8, y, 8]), k)); // four leaves out of the centre, tilted by a
const hash = mat => [4, 12].flatMap(k => [...sheet([0, -1, k], [16, 15, k], mat, [0, 0, 16, 16]), ...sheet([k, -1, 0], [k, 15, 16], mat, [0, 0, 16, 16])]);
const frame = (y0, y1, w, k) => { const m = typeof k === 'string' ? { all: k } : k; return [el([0, y0, 0], [w, y1, 16], m), el([16 - w, y0, 0], [16, y1, 16], m), el([w, y0, 0], [16 - w, y1, w], { ...m, east: null, west: null }), el([w, y0, 16 - w], [16 - w, y1, 16], { ...m, east: null, west: null })].flat(); };

const card = st => { const c = st['minecraft:cardinal_direction']; return c ? CARD.indexOf(c) : typeof st.direction === 'number' ? st.direction : 0; };
const DEG = { north: 0, east: 90, south: 180, west: 270 };
const facing = st => st['minecraft:facing_direction'] ?? st['minecraft:block_face'] ?? SIDE[st.facing_direction ?? 1];
const on = v => v === true || v === 1;
const PLANT = /(sapling|(cactus|red|yellow)_flower|dandelion|poppy|tulip|orchid|allium|azure_bluet|daisy|cornflower|lily_of_the_valley|short_grass|fern|deadbush|_mushroom|_roots|sprouts|^web|reeds|_bush|^bush|seagrass|kelp|_vines.*|propagule|eyeblossom|dry_grass|_coral|red_shrub|torchflower|hanging_moss|hanging_roots|cactus_flower|_fungus|wither_rose|torchflower_crop)$/;
const DOUBLE = /^(tall_grass|large_fern|sunflower|lilac|rose_bush|peony|pitcher_plant|double_plant)$/;

// -> null for a plain cube, else { q: quads, approx?: true, light? }. Materials are blocks.json faces or "@short name#variant".
export function shape(name, st = {}, nbt = {}) {
  const top = st['minecraft:vertical_half'] === 'top' || on(st.top_slot_bit) || on(st.upside_down_bit), rough = q => ({ q, approx: true });
  if (/double_.*slab$/.test(name)) return null;
  if (/slab$/.test(name)) return { q: el([0, top ? 8 : 0, 0], [16, top ? 16 : 8, 16]) };
  if (/_stairs$/.test(name)) {
    const c = st['minecraft:corner'] || 'none', q = [...el([0, 0, 0], [16, 8, 16]), ...(c === 'outer_right' ? el([8, 8, 8], [16, 16, 16]) : c === 'outer_left' ? el([8, 8, 0], [16, 16, 8]) : el([8, 8, 0], [16, 16, 16])), ...(c === 'inner_right' ? el([0, 8, 8], [8, 16, 16]) : c === 'inner_left' ? el([0, 8, 0], [8, 16, 8]) : [])];
    return { q: cw(top ? flipY(q) : q, [0, 2, 1, 3][st.weirdo_direction || 0]) };
  }
  if (/carpet$/.test(name)) return { q: el([0, 0, 0], [16, 1, 16]) };
  if (name === 'snow_layer') return { q: el([0, 0, 0], [16, 2 * ((st.height || 0) + 1), 16]) };
  if (name === 'farmland' || name === 'grass_path') return { q: el([0, 0, 0], [16, 15, 16]) };
  if (/^((flowing_)?(water|lava)|bubble_column)$/.test(name)) return { q: el([0, 0, 0], [16, st.liquid_depth ? Math.max(2, 14 - 1.75 * (st.liquid_depth & 7)) : 14, 16]) };
  if (/_fence$/.test(name)) return { q: [...el([6, 0, 6], [10, 16, 10]), ...arms(st, k => [...el([7, 6, 0], [9, 9, 6]), ...el([7, 12, 0], [9, 15, 6])])] };
  if (/fence_gate$/.test(name)) {
    const post = x => el([x, 5, 7], [x + 2, 16, 9]), wing = on(st.open_bit) ? x => [...el([x, 6, 13], [x + 2, 15, 15]), ...el([x, 6, 9], [x + 2, 9, 13]), ...el([x, 12, 9], [x + 2, 15, 13])] : x => { const i = x ? 8 : 6, o = x ? 10 : 2; return [...el([i, 6, 7], [i + 2, 15, 9]), ...el([o, 6, 7], [o + 4, 9, 9]), ...el([o, 12, 7], [o + 4, 15, 9])]; };
    const q = [0, 14].flatMap(x => [...post(x), ...wing(x)]); return { q: cw(on(st.in_wall_bit) ? shift(q, 0, -3, 0) : q, card(st)) };
  }
  if (/_door$/.test(name)) { // slab side and hinge corner as measured; the texture starts at the hinge
    const m = on(st.upper_block_bit) ? 'side' : 'down', open = on(st.open_bit), right = on(st.door_hinge_bit), edge = [0, 0, 3, 16], n = { all: m };
    const q = open ? el([0, 0, right ? 13 : 0], [16, 16, right ? 16 : 3], n, { east: edge, west: edge, north: [16, 0, 0, 16], south: [0, 0, 16, 16] }) : el([0, 0, 0], [3, 16, 16], n, { north: edge, south: edge, west: right ? [16, 0, 0, 16] : [0, 0, 16, 16], east: right ? [0, 0, 16, 16] : [16, 0, 0, 16] });
    return { q: cw(q, card(st)), door: true };
  }
  if (/trapdoor$/.test(name)) { if (!on(st.open_bit)) return { q: el([0, top ? 13 : 0, 0], [16, top ? 16 : 3, 16]) }; return { q: [el([0, 0, 0], [3, 16, 16]), el([13, 0, 0], [16, 16, 16]), el([0, 0, 0], [16, 16, 3]), el([0, 0, 13], [16, 16, 16])][st.direction || 0] }; }
  if (/(glass_pane|_bars)$/.test(name)) {
    const c = links(st), e = 'east', g = 'north', n = Object.values(c).filter(Boolean).length, end = (d, o) => c[d] ? null : !n || (n === 1 && c[o]) ? e : g; // alone just a rod; free ends show the edge
    const post = el([7, 0, 7], [9, 16, 9], { up: e, down: e, north: end('north', 'south'), south: end('south', 'north'), east: end('east', 'west'), west: end('west', 'east') });
    return { q: [...post, ...arms(st, () => el([7, 0, 0], [9, 16, 7], { up: e, down: e, north: e, south: null, east: g, west: g }))], join: true };
  }
  if (/_wall$/.test(name)) {
    const h = d => st[`wall_connection_type_${d}`] || 'none', post = st.wall_post_bit === undefined ? true : on(st.wall_post_bit);
    return { q: [...(post ? el([4, 0, 4], [12, 16, 12]) : []), ...Object.keys(ALONG).flatMap(d => h(d) === 'none' ? [] : cw(el([5, 0, 0], [11, h(d) === 'tall' ? 16 : 13, post ? 4 : 8], post ? { south: null } : {}), { north: 0, east: 1, south: 2, west: 3 }[d]))] };
  }
  if (/_button$/.test(name)) { const t = on(st.button_pressed_bit) ? 1 : 2; return { q: [el([5, 16 - t, 6], [11, 16, 10]), el([5, 0, 6], [11, t, 10]), el([5, 6, 16 - t], [11, 10, 16]), el([5, 6, 0], [11, 10, t]), el([16 - t, 6, 5], [16, 10, 11]), el([0, 6, 5], [t, 10, 11])][st.facing_direction || 0] }; }
  if (/pressure_plate$/.test(name)) return { q: el([1, 0, 1], [15, st.redstone_signal ? .5 : 1, 15]) };
  if (/chain$/.test(name)) { const q = [...spin(sheet([6.5, 0, 8], [9.5, 16, 8], 'up', [0, 0, 3, 16]), 0, 45, 0), ...spin(sheet([6.5, 0, 8], [9.5, 16, 8], 'side', [0, 0, 3, 16]), 0, -45, 0)]; return { q: st.pillar_axis === 'x' ? spin(q, 0, 0, 90) : st.pillar_axis === 'z' ? spin(q, 90, 0, 0) : q }; }
  if (/lantern$/.test(name) && name !== 'sea_lantern') {
    const up = on(st.hanging) ? 1 : 0, q = [...el([5, 0, 5], [11, 7, 11], 'side', { all: [0, 2, 6, 9], up: [0, 9, 6, 15], down: [0, 9, 6, 15] }), ...el([6, 7, 6], [10, 9, 10], 'side', { all: [1, 0, 5, 2], up: [1, 10, 5, 14], down: [1, 10, 5, 14] })];
    const chain = up ? [...spin(sheet([6.5, 10, 8], [9.5, 15, 8], 'side', [11, 1, 14, 6]), 0, 45, 0), ...spin(sheet([6.5, 9, 8], [9.5, 15, 8], 'side', [11, 6, 14, 12]), 0, -45, 0)] : [...spin(sheet([6.5, 9, 8], [9.5, 11, 8], 'side', [11, 1, 14, 3]), 0, 45, 0), ...spin(sheet([6.5, 9, 8], [9.5, 11, 8], 'side', [11, 10, 14, 12]), 0, -45, 0)];
    return { q: [...shift(q, 0, up, 0), ...chain] };
  }
  if (name === 'ladder') return { q: { 2: sheet([0, 0, 15.2], [16, 16, 15.2], 'side'), 3: sheet([0, 0, .8], [16, 16, .8], 'side'), 4: sheet([15.2, 0, 0], [15.2, 16, 16], 'side'), 5: sheet([.8, 0, 0], [.8, 16, 16], 'side') }[st.facing_direction] || sheet([0, 0, 15.2], [16, 16, 15.2], 'side') };
  if (/^(\w+_)?rail$/.test(name)) {
    const d = st.rail_direction || 0, m = name === 'rail' ? (d > 5 ? 'up' : 'side') : on(st.rail_data_bit) ? 'up' : 'side', flat = sheet([0, 1, 0], [16, 1, 16], m);
    if (d > 5) return { q: cw(flat, d - 6) }; if (d < 2) return { q: cw(flat, d) };
    return { q: cw(flat.map(q => ({ ...q, p: q.p.map(([x, y, z]) => [x, y + 1 - z, z]), n: [0, Math.SQRT1_2, Math.SQRT1_2] })), { 2: 1, 3: 3, 4: 0, 5: 2 }[d]) };
  }
  if (/torch(_\w+)?$/.test(name) && !/bush/.test(name)) { const d = st.torch_facing_direction, q = el([7, 0, 7], [9, 10, 9], 'side', { all: [7, 6, 9, 16], up: [7, 6, 9, 8], down: [7, 13, 9, 15] }), k = CARD.indexOf(d); return { q: k < 0 ? q : cw(spin(shift(q, 0, 3.5, 8), -22.5, 0, 0, [8, 3.5, 16]), k) }; }
  if (/candle$/.test(name)) return { q: candles((st.candles || 0) + 1, 0, on(st.lit) ? 'side#1' : 'side'), light: on(st.lit) ? 3 * ((st.candles || 0) + 1) : 0 };
  if (/candle_cake$/.test(name)) return { q: [...el([1, 0, 1], [15, 8, 15]), ...candles(1, 8, `@${name.replace('_cake', '')}${on(st.lit) ? '#1' : ''}`)], light: on(st.lit) ? 3 : 0 };
  if (name === 'cake') { const b = st.bite_counter || 0; return { q: el([1 + 2 * b, 0, 1], [15, 8, 15], b ? { west: 'west#1' } : undefined) }; }
  if (/lightning_rod$/.test(name)) return { q: aim([...el([6, 12, 6], [10, 16, 10], 'side', [0, 0, 4, 4]), ...el([7, 0, 7], [9, 12, 9], 'side', { all: [0, 4, 2, 16], up: [0, 4, 2, 6], down: [0, 4, 2, 6] })], facing(st)) };
  if (name === 'end_rod') return { q: aim([...el([6, 0, 6], [10, 1, 10], 'side', { all: [2, 6, 6, 7], up: [2, 2, 6, 6], down: [2, 2, 6, 6] }), ...el([7, 1, 7], [9, 16, 9], 'side', { all: [0, 0, 2, 15], up: [2, 0, 4, 2], down: [2, 0, 4, 2] })], back(facing(st))) };
  if (/anvil$/.test(name)) return { q: cw([...el([2, 0, 2], [14, 4, 14], 'side'), ...el([4, 4, 3], [12, 5, 13], 'side'), ...el([6, 5, 4], [10, 10, 12], 'side'), ...el([3, 10, 0], [13, 16, 16], { all: 'side', up: 'up' })], card(st)) };
  if (/campfire$/.test(name)) {
    const off = on(st.extinguished), lit = off ? 'down' : 'side', end = [0, 4, 4, 8], z = { all: [0, 0, 16, 4], north: end, south: end, up: [0, 0, 16, 4, 1], down: [0, 0, 16, 4, 1] }, x = { all: [0, 0, 16, 4], east: end, west: end };
    return { q: cw([...el([1, 0, 0], [5, 4, 16], { all: 'down', east: lit }, z), ...el([11, 0, 0], [15, 4, 16], { all: 'down', west: lit }, z), ...el([0, 3, 1], [16, 7, 5], { all: 'down', south: lit, down: lit }, x), ...el([0, 3, 11], [16, 7, 15], { all: 'down', north: lit, down: lit }, x), ...el([5, 0, 0], [11, 1, 16], lit, { all: [0, 15, 6, 16], up: [0, 8, 16, 14, 1], down: [0, 8, 16, 14, 1] }), ...(off ? [] : cross('up', .8, 1, 17))], card(st)), light: off ? 0 : /soul/.test(name) ? 10 : 15 };
  }
  if (name === 'cactus') { const s = { up: null, down: null }; return { q: [...el([0, 0, 1], [16, 16, 15], { ...s, east: null, west: null }), ...el([1, 0, 0], [15, 16, 16], { ...s, north: null, south: null }), ...el([0, 0, 0], [16, 16, 16], { all: null, up: 'up', down: 'down' })] }; }
  if (name === 'flower_pot') return { q: [...el([5, 0, 5], [6, 6, 11], 'side'), ...el([10, 0, 5], [11, 6, 11], 'side'), ...el([6, 0, 5], [10, 6, 6], 'side'), ...el([6, 0, 10], [10, 6, 11], 'side'), ...el([6, 0, 6], [10, 4, 10], { all: null, up: '@dirt', down: 'side' })] };
  if (/^(leaf_litter|pink_petals|wildflowers)$/.test(name)) { const y = name === 'leaf_litter' ? .25 : 2.9, n = Math.min(4, (st.growth || 0) + 1), q = [[0, 0], [0, 8], [8, 8], [8, 0]].slice(0, n).flatMap(([x, z]) => sheet([x, y, z], [x + 8, y, z + 8], 'side')); return { q: cw(q, card(st) + 2), dye: name === 'leaf_litter' && 'dry_foliage' }; }
  if (name === 'vine') { const b = st.vine_direction_bits || 0, P = [sheet([0, 0, 15.2], [16, 16, 15.2], 'side'), sheet([.8, 0, 0], [.8, 16, 16], 'side'), sheet([0, 0, .8], [16, 16, .8], 'side'), sheet([15.2, 0, 0], [15.2, 16, 16], 'side')]; return { q: b ? P.filter((_, i) => b >> i & 1).flat() : sheet([0, 15.2, 0], [16, 15.2, 16], 'side') }; }
  if (/^(glow_lichen|sculk_vein|resin_clump)$/.test(name)) { const b = st.multi_face_direction_bits || 0, P = [sheet([0, .2, 0], [16, .2, 16], 'side'), sheet([0, 15.8, 0], [16, 15.8, 16], 'side'), sheet([0, 0, 15.8], [16, 16, 15.8], 'side'), sheet([.2, 0, 0], [.2, 16, 16], 'side'), sheet([0, 0, .2], [16, 16, .2], 'side'), sheet([15.8, 0, 0], [15.8, 16, 16], 'side')]; return { q: P.filter((_, i) => b >> i & 1).flat() }; }
  if (name === 'waterlily' || name === 'frog_spawn') return { q: sheet([0, .25, 0], [16, .25, 16], 'side') };
  if (name === 'bamboo') { const t = st.bamboo_stalk_thickness === 'thick' ? 1.5 : 1, l = st.bamboo_leaf_size; return { q: [...el([8 - t, 0, 8 - t], [8 + t, 16, 8 + t], 'north', { all: [0, 0, 2 * t, 16], up: [13, 0, 16, 3], down: [13, 4, 16, 7] }), ...(l === 'small_leaves' ? cross('south') : l === 'large_leaves' ? cross('up') : [])] }; }
  if (name === 'hopper') { const f = SIDE[st.facing_direction ?? 0], o = 'north', rim = { all: o, up: 'up', down: o }; return { q: [...frame(11, 16, 2, rim), ...el([0, 10, 0], [16, 11, 16], { all: o, up: 'down' }), ...el([4, 4, 4], [12, 10, 12], o), ...(ALONG[f] ? cw(el([6, 4, 0], [10, 8, 4], o), CARD.indexOf(f) + 2) : el([6, 0, 6], [10, 4, 10], o))] }; }
  if (name === 'composter') { const l = st.composter_fill_level || 0, h = Math.min(15, 1 + 2 * l); return { q: [...frame(0, 16, 2), ...el([2, 0, 2], [14, 2, 14], { all: null, up: 'down', down: 'down' }), ...(l ? sheet([2, h, 2], [14, h, 14], l === 8 ? 'up#2' : 'up#1') : [])] }; }
  if (name === 'cauldron') { const l = st.fill_level || 0, w = { all: 'north', up: 'up', down: 'down' }, leg = (x, z) => [...el([x ? 12 : 0, 0, z ? 14 : 0], [x ? 16 : 4, 3, z ? 16 : 2], w), ...el([x ? 14 : 0, 0, z ? 12 : 2], [x ? 16 : 2, 3, z ? 14 : 4], w)]; return { q: [...frame(3, 16, 2, w), ...el([2, 3, 2], [14, 4, 14], { all: null, up: 'south', down: 'south' }), ...[0, 1].flatMap(x => [0, 1].flatMap(z => leg(x, z))), ...(l ? sheet([2, 6 + 1.5 * l, 2], [14, 6 + 1.5 * l, 14], st.cauldron_liquid === 'lava' ? '@still_lava' : 'east') : [])], tintWater: l && st.cauldron_liquid !== 'lava' }; }
  if (name === 'icicle') { const t = st.dripstone_thickness || 'tip', q = [...cross('@icicle_' + ({ frustum: 'frustrum', merge: 'tip_merge' }[t] || t)), ...(on(st.attached_bit) ? [...['north', 'south', 'east', 'west'].flatMap(f => el([.05, 0, .05], [15.95, 16, 15.95], { all: null, [f]: '@icicle_side' }).map(q => ({ ...q, two: true }))), ...el([0, 15, 0], [16, 16, 16], { all: null, up: '@icicle_top', down: '@icicle_top' })] : [])]; return { q: on(st.hanging) ? q : flipY(q) }; }
  if (name === 'ice_crystal') return { q: aim(cross('@ice_crystal'), facing(st)) };
  if (/^(pointed_dripstone|sulfur_spike)$/.test(name)) return { q: cross(({ frustum: 'down', base: 'east', middle: 'south', merge: 'west' }[st.dripstone_thickness ?? st.thickness] || 'north') + (on(st.hanging) ? '' : '#1')) };
  if (/(repeater|comparator)$/.test(name)) { const p = /^powered/.test(name), t = p ? '@redstone_torch_on' : '@redstone_torch_off', stick = (x, z, h = 7) => el([x, 2, z], [x + 2, h, z + 2], { all: t, down: null }, { all: [7, 6, 9, 6 + h - 2], up: [7, 6, 9, 8] }); return { q: cw([...el([0, 0, 0], [16, 2, 16], { up: p ? 'up#1' : 'up' }), ...(/repeater/.test(name) ? [...stick(7, 12), ...stick(7, 8 - 2 * (st.repeater_delay || 0))] : [...stick(4, 3), ...stick(10, 3), ...stick(7, 12, 5)])], card(st)), light: p ? 7 : 0 }; }
  if (/daylight_detector/.test(name)) return { q: el([0, 0, 0], [16, 6, 16], /inverted/.test(name) ? { up: 'up#1' } : undefined, { north: [0, 10, 16, 16], south: [0, 10, 16, 16], east: [0, 10, 16, 16], west: [0, 10, 16, 16] }) };
  if (name === 'sea_pickle') { const n = (st.cluster_count || 0) + 1, P = [[[6, 6, 6]], [[3, 3, 6], [8, 8, 4]], [[6, 9, 6], [2, 2, 4], [8, 4, 6]], [[2, 2, 4], [9, 10, 6], [9, 2, 4], [2, 8, 6]]][n - 1]; return { q: P.flatMap(([x, z, h]) => el([x, 0, z], [x + 4, h, z + 4], 'side', { all: [4, 5, 8, 5 + h], up: [4, 1, 8, 5], down: [8, 1, 12, 5] })), light: on(st.dead_bit) ? 0 : 3 + 3 * n }; }
  if (name === 'lever') {
    const d = st.lever_direction || 'up_north_south', face = d.startsWith('up') ? 'up' : d.startsWith('down') ? 'down' : d, a = on(st.open_bit) ? 45 : -45, q = [...el([5, 0, 4], [11, 3, 12], '@cobblestone'), ...spin(el([7, 1, 7], [9, 11, 9], 'up', { all: [7, 6, 9, 16], up: [7, 6, 9, 8], down: [7, 14, 9, 16] }), a, 0, 0, [8, 1, 8])];
    return { q: aim(/east_west/.test(d) ? cw(q, 1) : /^(east|west)$/.test(d) ? cw(q, 1) : q, face) };
  }
  if (name === 'grindstone') {
    const q = [...el([4, 4, 2], [12, 16, 14], { all: 'up', east: 'east', west: 'east' }, { all: [0, 0, 8, 12], east: [0, 0, 12, 12], west: [0, 0, 12, 12], up: [0, 0, 8, 12], down: [0, 0, 8, 12] }), ...[2, 12].flatMap(x => [...el([x, 6, 5], [x + 2, 12, 11], 'north', { all: [6, 0, 8, 6], east: [0, 0, 6, 6], west: [0, 0, 6, 6], up: [8, 0, 10, 6], down: [8, 0, 10, 6] }), ...el([x, 0, 6], [x + 2, 7, 10], 'down')])], a = st.attachment;
    return { q: cw(a === 'hanging' ? spin(q, 180, 0, 0) : a === 'side' ? spin(q, 90, 0, 0) : q, st.direction || 0) };
  }
  if (name === 'bell') {
    const cup = bellCup(), w = 'east', a = st.attachment;
    const bar = a === 'hanging' ? el([7, 13, 7], [9, 16, 9], w) : a === 'side' ? el([7, 13, 0], [9, 15, 13], w) : a === 'multiple' ? el([7, 13, 0], [9, 15, 16], w) : [...el([2, 13, 7], [14, 15, 9], w), ...[0, 14].flatMap(x => el([x, 0, 6], [x + 2, 16, 10], 'west'))];
    return { q: cw([...cup, ...bar], st.direction || 0) };
  }
  if (name === 'enchanting_table') return { q: el([0, 0, 0], [16, 12, 16]), book: true };
  if (name === 'end_portal_frame') return { q: cw([...el([0, 0, 0], [16, 13, 16]), ...(on(st.end_portal_eye_bit) ? el([4, 13, 4], [12, 16, 12], '@endframe_eye', { all: [4, 0, 12, 3], up: [4, 4, 12, 12] }) : [])], card(st)), light: 1 };
  if (name === 'stonecutter_block') return { q: cw([...el([0, 0, 0], [16, 9, 16], { east: 'north', west: 'north' }), ...sheet([1, 9, 8], [15, 16, 8], 'east', [1, 9, 15, 16])], card(st)) };
  if (name === 'brewing_stand') return { q: [...el([7, 0, 7], [9, 14, 9], 'up', { all: [7, 2, 9, 16], up: [7, 2, 9, 4], down: [7, 14, 9, 16] }), ...[[9, 5], [1, 1], [1, 9]].flatMap(([x, z]) => el([x, 0, z], [x + 6, 2, z + 6], 'down')), ...[['a', 0], ['b', 135], ['c', -135]].flatMap(([k, r]) => spin(sheet([8, 0, 8], [16, 16, 8], 'up', on(st[`brewing_stand_slot_${k}_bit`]) ? [8, 0, 0, 16] : [8, 0, 16, 16]), 0, r, 0))], light: 1 };
  if (name === 'azalea' || name === 'flowering_azalea') return { q: [...sheet([0, 16, 0], [16, 16, 16], 'up'), ...['north', 'south', 'east', 'west'].flatMap(f => el([.05, 5, .05], [15.95, 16, 15.95], { all: null, [f]: 'side' }, [0, 0, 16, 11]).map(q => ({ ...q, two: true }))), ...cross('@azalea_plant')] };
  if (name === 'scaffolding') return { q: [...sheet([0, 15.99, 0], [16, 15.99, 16], 'up'), ...[[0, 0], [14, 0], [0, 14], [14, 14]].flatMap(([x, z]) => el([x, 0, z], [x + 2, 16, z + 2], { all: 'side', down: 'down', up: null })), ...frame(14, 16, 2, { all: 'side', down: 'down', up: null })] };
  if (name === 'turtle_egg') { const n = { one_egg: 1, two_egg: 2, three_egg: 3, four_egg: 4 }[st.turtle_egg_count] || 1, v = { no_cracks: 0, cracked: 1, max_cracked: 2 }[st.cracked_state] || 0; return { q: [[5, 4, 4, 7, 0, 0], [1, 7, 4, 5, 6, 7], [11, 7, 3, 4, 5, 0], [7, 10, 3, 3, 9, 0]].slice(0, n).flatMap(([x, z, s, h]) => el([x, 0, z], [x + s, h, z + s], `side#${v}`, { all: [1, 4, 1 + s, 4 + h], up: [0, 0, s, s], down: [0, 0, s, s] })) }; }
  if (name === 'dragon_egg') return { q: [[3, 0, 1], [2, 1, 3], [1, 3, 8], [2, 8, 11], [3, 11, 13], [4, 13, 14], [5, 14, 15], [6, 15, 16]].flatMap(([a, y, z]) => el([a, y, a], [16 - a, z, 16 - a], 'side')), light: 1 };
  if (name === 'sniffer_egg') return { q: el([1, 0, 2], [15, 16, 14], undefined, { all: [0, 0, 12, 16], north: [0, 0, 14, 16], south: [0, 0, 14, 16], up: [0, 0, 14, 12], down: [0, 0, 14, 12] }) };
  if (name === 'heavy_core') return { q: el([4, 0, 4], [12, 8, 12], 'side', { all: [0, 8, 8, 16], up: [0, 0, 8, 8], down: [8, 0, 16, 8] }) };
  if (name === 'cocoa') { const a = Math.min(2, st.age || 0), s = [4, 6, 8][a], h = [5, 7, 9][a]; return { q: cw(el([8 - s / 2, 12 - h, 15 - s], [8 + s / 2, 12, 15], `side#${a}`, { all: [15 - s, 4, 15, 4 + h], up: [0, 0, Math.min(7, s), Math.min(7, s)], down: [0, 0, Math.min(7, s), Math.min(7, s)] }), st.direction || 0) }; }
  if (name === 'sculk_shrieker') return { q: [...el([0, 0, 0], [16, 8, 16], { up: '@sculk_shrieker_inner_top' }, { north: [0, 8, 16, 16], south: [0, 8, 16, 16], east: [0, 8, 16, 16], west: [0, 8, 16, 16] }), ...el([1, 8, 1], [15, 15, 15], { all: 'side', up: 'up', down: null }, { north: [1, 1, 15, 8], south: [1, 1, 15, 8], east: [1, 1, 15, 8], west: [1, 1, 15, 8], up: [1, 1, 15, 15] }).map(q => ({ ...q, two: true }))] };
  if (/sculk_sensor$/.test(name)) {
    const cal = /calibrated/.test(name), active = on(st.sculk_sensor_phase), T = active ? '@sculk_sensor_tendril_active' : '@sculk_sensor_tendril_inactive', side = [0, 8, 16, 16], q = [...el([0, 0, 0], [16, 8, 16], undefined, { north: side, south: side, east: side, west: side }), ...[[3, 3, 45], [13, 3, -45], [13, 13, 45], [3, 13, -45]].flatMap(([x, z, a]) => spin(sheet([x - 4, 8, z], [x + 4, 16, z], T, [4, 8, 12, 16]), 0, a, 0, [x, 12, z])), ...(cal ? cross('@calibrated_sculk_sensor_amethyst', .8, 8, 24) : [])];
    return { q: cal ? cw(q, card(st)) : q, light: 1 };
  }
  if (/(amethyst_cluster|amethyst_bud)$/.test(name)) return { q: aim(cross(), facing(st)), light: { small_amethyst_bud: 1, medium_amethyst_bud: 2, large_amethyst_bud: 4, amethyst_cluster: 5 }[name] };
  if (/^(wheat|carrots|potatoes|beetroot)$/.test(name)) { const g = st.growth ?? 7; return { q: hash(`side#${name === 'wheat' ? g : [0, 0, 1, 1, 2, 2, 2, 3][g]}`) }; }
  if (name === 'nether_wart') return { q: hash(`side#${st.age || 0}`) };
  if (name === 'sunflower' && on(st.upper_block_bit)) return { q: [...cross('up'), ...spin([['side', 'east'], ['side#1', 'west']].flatMap(([m, f]) => el([9.56, -1, 1], [9.64, 15, 15], { all: null, [f]: m }, [0, 0, 16, 16])), 0, 0, 22.5)] };
  if (name === 'small_dripleaf_block') { const top = on(st.upper_block_bit), pad = (x, y, z) => [...el([x, y, z], [x + 7, y, z + 7], { all: null, up: 'up' }, [0, 0, 8, 8]).map(q => ({ ...q, two: true })), ...['north', 'south', 'east', 'west'].flatMap(f => el([x, y - 1, z], [x + 7, y, z + 7], { all: null, [f]: 'down' }, [0, 0, 8, 1])).map(q => ({ ...q, two: true }))]; return { q: top ? [...cross('north', 4.5, 0, 14, [3, 2, 13, 16]), ...pad(8, 3, 8), ...pad(1, 8, 1), ...pad(1, 12, 8)] : cross('south'), approx: top }; }
  if (DOUBLE.test(name)) return { q: cross(on(st.upper_block_bit) ? 'up' : 'down') };
  if (/^(soul_)?fire$/.test(name)) return { q: [...cross('side'), ...['north', 'south', 'east', 'west'].flatMap(f => el([.2, 0, .2], [15.8, 16, 15.8], { all: null, [f]: 'side' }).map(q => ({ ...q, two: true })))], light: name === 'fire' ? 15 : 10 };
  if (name === 'portal') return { q: st.portal_axis === 'z' ? el([6, 0, 0], [10, 16, 16], { all: null, east: 'side', west: 'side' }) : el([0, 0, 6], [16, 16, 10], { all: null, north: 'side', south: 'side' }), light: 11 };
  if (name === 'end_portal') return rough(sheet([0, 12, 0], [16, 12, 16], 'side'));
  if (name === 'redstone_wire') { // straight line with neighbours on one axis, otherwise the cross with the free arms cut off
    const c = st.links || {}, n = c.north, o = c.south, a = c.east, w = c.west, one = n || o || a || w, y = .25, tint = redstone(st.redstone_signal || 0), climb = Object.entries(st.climbs || {}).filter(([, v]) => v).flatMap(([d]) => cw(sheet([0, 0, .25], [16, 16.35, .25], 'down', [0, 0, 16, 16, 1]), { north: 0, east: 1, south: 2, west: 3 }[d]));
    if (one && !n && !o) return { q: [...sheet([0, y, 0], [16, y, 16], 'down'), ...climb], tint }; if (one && !a && !w) return { q: [...cw(sheet([0, y, 0], [16, y, 16], 'down'), 1), ...climb], tint };
    const x0 = one && !w ? 5 : 0, x1 = one && !a ? 11 : 16, z0 = one && !n ? 5 : 0, z1 = one && !o ? 11 : 16; return { q: [...sheet([x0, y, z0], [x1, y, z1], 'up', [x0, z0, x1, z1]), ...climb], tint };
  }
  if (name === 'trip_wire') { const c = st.links || {}, y = on(st.attached_bit) ? 1 : 1.5, half = z => [z, z + 4].flatMap(k => sheet([k, y, 7.75], [k + 4, y, 8.25], 'side', [0, 2, 16, 4])), x = c.east || c.west, z = c.north || c.south; return { q: [...(x || !z ? [...half(0), ...half(8)] : []), ...(z || !x ? cw([...half(0), ...half(8)], 1) : [])] }; }
  if (name === 'tripwire_hook') { const tilt = q => spin(q, -45, 0, 0, [8, 6, 1]); return { q: cw([...el([6, 1, 0], [10, 9, 2], '@planks'), ...tilt(el([7.4, 5.2, 1], [8.8, 6.6, 4.4], 'side', [7, 9, 9, 12])), ...tilt(el([6.2, 4.2, 4.4], [9.8, 5, 6.2], 'side', { all: [5, 3, 11, 4], up: [5, 3, 11, 9], down: [5, 3, 11, 9] }))], st.direction || 0) }; }
  if (/^(glow_)?frame$/.test(name)) return { q: aim([...el([2, 0, 2], [14, .5, 14], { all: null, up: 'up' }), ...frame(0, 1, 1, '@planks#2').map(q => ({ ...q, p: q.p.map(([x, y, z]) => [.0625 + x * .875, y, .0625 + z * .875]) }))], SIDE[st.facing_direction ?? 1]) };
  // blocks drawn from an entity texture (models.js), facing north there
  if (/chest$/.test(name)) return st.pair === 'second' ? { q: [] } : { q: turn(chest(name, { open: nbt.open || 0, pair: st.pair }), DEG[CARD[card(st)]]) };
  if (/shulker_box$/.test(name)) return { q: aim(shulkerBox(name, nbt.open || 0), SIDE[nbt.facing ?? 1]), solid: true };
  if (/hanging_sign$/.test(name)) return { q: hangingSign(name, on(st.attached_bit) && on(st.hanging) ? 180 + 22.5 * (st.ground_sign_direction || 0) : DEG[facing(st)] ?? 180, !on(st.hanging) ? 'wall' : on(st.attached_bit) ? 'v' : 'chains') };
  if (/standing_sign$/.test(name)) return { q: sign(name, 180 + 22.5 * (st.ground_sign_direction || 0), false) };
  if (/wall_sign$/.test(name)) return { q: sign(name, DEG[facing(st)] ?? 0, true) };
  if (name === 'standing_banner') return { q: banner(180 + 22.5 * (st.ground_sign_direction || 0), false, nbt) };
  if (name === 'wall_banner') return { q: banner(DEG[facing(st)] ?? 0, true, nbt) };
  if (name === 'bed') return { q: turn(bed(on(st.head_piece_bit), DYES[nbt.color ?? 14]), 180 + 90 * (st.direction || 0)) };
  if (name === 'straw_bed') return { geo: on(st.head_piece_bit) ? 'minecraft:geometry.straw_bed_head' : 'minecraft:geometry.straw_bed_foot', tex: 'textures/blocks/straw_bed', turn: 90 * card(st) };
  if (/(skull|_head)$/.test(name)) { const f = facing(st); return { q: skull(name, DEG[f] ?? 180 + (nbt.Rotation ?? 22.5 * (nbt.Rot || 0)), f in DEG) }; }
  if (/shelf$/.test(name) && !/book/.test(name)) { // wall side north, front south; texture 32 x 32: front and back above, inside and sides below
    const m = 'north', u = (...v) => v.map(x => x / 2);
    return { q: cw([...el([0, 0, 0], [16, 4, 5], m, { south: u(0, 12, 16, 16), north: u(16, 12, 32, 16), east: u(0, 12, 5, 16), west: u(11, 12, 16, 16), up: u(0, 26, 16, 31), down: u(0, 11, 16, 16) }), ...el([0, 12, 0], [16, 16, 5], m, { south: u(0, 0, 16, 4), north: u(16, 0, 32, 4), east: u(0, 0, 5, 4), west: u(11, 0, 16, 4), up: u(0, 0, 16, 5), down: u(0, 18, 16, 23) }), ...el([0, 4, 0], [16, 12, 3], { all: m, up: null, down: null }, { south: u(0, 4, 16, 12), north: u(16, 4, 32, 12), east: u(0, 4, 3, 12), west: u(13, 4, 16, 12) })], card(st)) };
  }
  if (name === 'lectern') return { q: cw([...el([0, 0, 0], [16, 2, 16], { all: 'east', down: 'down' }, { north: [0, 14, 16, 16], all: [0, 6, 16, 8], up: [0, 0, 16, 16, 2], down: [0, 0, 16, 16] }), ...el([4, 2, 4], [12, 15, 12], { all: null, north: 'north', south: 'north', east: 'south', west: 'south' }, { north: [0, 0, 8, 13], south: [8, 3, 16, 16], east: [2, 8, 15, 16, 1], west: [2, 8, 15, 16, 3] }), ...spin(el([0, 12, 3], [16, 16, 16], { all: 'south', up: 'up', down: 'down' }, { north: [0, 0, 16, 4], east: [0, 4, 13, 8], south: [0, 4, 16, 8], west: [0, 4, 13, 8], up: [0, 1, 16, 14, 2], down: [0, 0, 16, 13] }), -22.5, 0, 0), ...(nbt.hasBook ? lecternBook(270) : [])], card(st) + 2) };
  if (name === 'conduit') return { q: conduit() };
  if (name === 'decorated_pot') return { q: turn(pot(nbt.sherds), 90 * (st.direction || 0) + 180) };
  if (name === 'chorus_plant') { const c = st.links || Object.fromEntries([...Object.keys(ALONG), 'up', 'down'].map(d => [d, on(st[`minecraft:connection_${d}`])])), m = 'side', hub = el([4, 4, 4], [12, 12, 12], { all: m }), arm = el([4, 4, 0], [12, 12, 4], { all: m, south: null }), cap = el([5, 5, 3], [11, 11, 4], { all: m, south: null }), k = { north: 0, east: 1, south: 2, west: 3 }; return { q: [...hub, ...Object.keys(k).flatMap(d => cw(c[d] ? arm : cap, k[d])), ...spin(c.up ? arm : cap, 90, 0, 0), ...spin(c.down ? arm : cap, -90, 0, 0)] }; }
  if (name === 'chorus_flower') { const m = (st.age || 0) >= 5 ? 'side#1' : 'side', lid = el([2, 14, 2], [14, 16, 14], m); return { q: [...el([2, 0, 2], [14, 14, 14], m), ...lid, ...['north', 'south', 'east', 'west'].flatMap(f => shift(aim(lid, f), 0, 0, 0))] }; }
  if (/^(melon|pumpkin)_stem$/.test(name)) { // grows by two pixels per stage; next to its fruit it bends over
    const g = st.growth ?? 7, h = 2 * (g + 1), to = SIDE[st.facing_direction ?? 0], fruit = ALONG[to]; return { q: fruit ? [...cross('side', 0, -1, 7, [0, 0, 16, 8]), ...cw(sheet([8, -1, 0], [8, 15, 16], 'side#1', [0, 0, 16, 16]), CARD.indexOf(to) + 2)] : cross('side', 0, -1, h - 1, [0, 0, 16, h]), tint: [g * 32 / 255, (255 - g * 8) / 255, g * 4 / 255] };
  }
  if (name === 'pitcher_crop') {
    const g = Math.min(4, st.growth || 0), up = on(st.upper_block_bit), b = g ? 3 : 5, y = g ? 5 : 3, k = [10 + 5 - y > 10 ? 10 : 10]; if (up) return { q: g > 2 ? cross(`east#${g - 3}`) : [] };
    return { q: [...el([b, -1, b], [16 - b, y, 16 - b], { all: 'north', up: 'up', down: 'down' }, { all: [b, k[0], 16 - b, k[0] + y + 1], up: [b, b, 16 - b, 16 - b], down: [b, b, 16 - b, 16 - b] }), ...(g ? shift(cross(`south#${g - 1}`), 0, g > 0 ? 5 : 0, 0) : [])] };
  }
  if (name === 'spore_blossom') return { q: [...sheet([1, 15.9, 1], [15, 15.9, 15], 'up', [1, 1, 15, 15]), ...fan('down', 15.7, -22.5)] };
  if (/^(sticky_?)?piston_?arm_?collision$/i.test(name)) return { q: aim(pistonArm(/^sticky/.test(name)), back(SIDE[st.facing_direction ?? 1])) };
  if (/piston$/.test(name) && st.extended) return { q: aim(el([0, 0, 0], [16, 12, 16], { all: 'side', up: '@piston_top', down: 'down' }, { all: [0, 4, 16, 16], up: [0, 0, 16, 16], down: [0, 0, 16, 16] }), back(SIDE[st.facing_direction ?? 1])) };
  if (name === 'big_dripleaf') { // tip to the north
    const head = on(st.big_dripleaf_head), t = { none: 0, unstable: 0, partial_tilt: 22.5, full_tilt: 45 }[st.big_dripleaf_tilt] || 0, stem = shift(cross('north', 5, 0, head ? 15 : 16, [3.75, head ? 1 : 0, 12.25, 16]), 0, 0, 4), leaf = [...sheet([0, 15, 0], [16, 15, 16], 'east'), ...sheet([0, 11, .02], [16, 15, .02], 'up', [0, 0, 16, 4]), ...sheet([.02, 11, 0], [.02, 15, 16], 'down', [16, 0, 0, 4]), ...sheet([15.98, 11, 0], [15.98, 15, 16], 'down', [0, 0, 16, 4])];
    return { q: cw([...stem, ...(head ? spin(leaf, -t, 0, 0, [8, 15, 16]) : [])], card(st)) };
  }
  if (/copper_golem_statue$/.test(name)) { const a = /(exposed|weathered|oxidized)/.exec(name)?.[1]; return { geo: 'geometry.copper_golem' + (['', '.sitting', '.running', '.star'][nbt.Pose || 0] || ''), tex: 'textures/entity/copper_golem/copper_golem' + (a ? '_' + a : ''), turn: DEG[CARD[card(st)]] }; }
  if (name === 'dried_ghast') { const v = '#' + (st.rehydration_level || 0), f = Object.fromEntries(['up', 'down', 'north', 'south', 'east', 'west'].map(d => [d, d + v])); return { q: cw(el([3, 0, 3], [13, 10, 13], f, { all: [0, 0, 10, 10] }), card(st)), approx: true }; }
  if (/coral_wall_fan(_hang\d?)?$/.test(name)) return { q: cw([22.5, -22.5].flatMap(a => spin(sheet([0, 8, 0], [16, 8, 16], 'side', [0, 0, 16, 16]), a, 0, 0, [8, 8, 14])), [3, 1, 0, 2][st.coral_direction || 0]) };
  if (/coral_fan$/.test(name)) return { q: cw(fan('side', .1, 22.5), st.coral_fan_direction || 0) };
  if (name === 'mangrove_propagule') return { q: on(st.hanging) ? cross('side#1') : cross() };
  if (name === 'torchflower_crop') return { q: cross(`side#${Math.min(1, st.growth || 0)}`) };
  if (name === 'sweet_berry_bush') return { q: cross(['down', 'up', 'north', 'east'][Math.min(3, st.growth || 0)]) };
  if (/^(twisting|weeping)_vines$/.test(name)) return { q: cross(st.body ? 'up' : 'down') };
  if (name === 'kelp') return { q: cross(st.body ? ['north', 'south', 'up', 'down'][(st.kelp_age || 0) & 3] : 'east') };
  if (name === 'seagrass') return { q: cross({ double_top: 'east', double_bot: 'down' }[st.sea_grass_type] || 'up') };
  if (name === 'pale_hanging_moss') return { q: cross(on(st.tip) ? 'side#1' : 'side') };
  if (name === 'open_eyeblossom') return { q: [...cross(), ...cross('side#1')] };
  if (PLANT.test(name) && !/block|mangrove_roots|dirt_with_roots/.test(name)) return { q: cross() };
  return null;
}
const turn = (qs, deg) => deg % 360 ? spin(qs, 0, -deg, 0) : qs;
export function redstone(p) { const f = p / 15; return [f ? f * .6 + .4 : .3, Math.max(0, f * f * .7 - .5), Math.max(0, f * f * .6 - .7)]; }
function pistonArm(sticky) { // head plate and rod, pointing up; the rod reaches back into the base
  const m = 'side', S = '@piston_side'; return [...el([0, 12, 0], [16, 16, 16], { all: S, up: sticky ? '@piston_top_sticky' : '@piston_top_normal', down: '@piston_top_normal' }, { all: [0, 0, 16, 4], up: [0, 0, 16, 16], down: [0, 0, 16, 16] }), ...[0, 90, 180, 270].flatMap(a => spin(el([6, -4, 6], [10, 12, 10], { all: null, north: S }, [0, 0, 16, 4, 1]), 0, a, 0))];
}
const back = f => ({ north: 'south', south: 'north', east: 'west', west: 'east' })[f] || f; // stored the other way round, like pistons
const links = st => Object.fromEntries(Object.keys(ALONG).map(d => [d, on(st[`minecraft:connection_${d}`])]));
function arms(st, make) { const c = links(st), k = { north: 0, east: 1, south: 2, west: 3 }; return Object.keys(k).filter(d => c[d]).flatMap(d => cw(make(d), k[d])); }
function candles(n, y, mat) {
  const P = [[[7, 7, 6]], [[9, 7, 6], [5, 8, 5]], [[8, 6, 6], [5, 7, 5], [7, 9, 3]], [[8, 5, 6], [5, 5, 5], [9, 8, 5], [6, 8, 3]]][n - 1];
  return P.flatMap(([x, z, h]) => [...el([x, y, z], [x + 2, y + h, z + 2], mat, { all: [0, 8, 2, 8 + h], up: [0, 6, 2, 8], down: [0, 14, 2, 16] }), ...[45, -45].flatMap(d => spin(sheet([x + .5, y + h, z + 1], [x + 1.5, y + h + 1, z + 1], mat, [0, 5, 1, 6]), 0, d, 0, [x + 1, 8, z + 1]))]);
}

// Cubes with a front: which material each side of the placed block shows, or null.
export function oriented(name, st, t) {
  if (!t || typeof t === 'string') return null;
  if (/piston$/.test(name)) return { turn: q => aim(q, back(SIDE[st.facing_direction ?? 1])) };
  if (name === 'barrel') return { mats: { up: 'north', down: 'south', all: 'east' }, turn: q => aim(q, SIDE[st.facing_direction ?? 1]) };
  if (name === 'observer') return { turn: q => { const f = facing(st); return ALONG[f] ? cw(q, CARD.indexOf(f) + 2) : spin(q, f === 'up' ? 90 : -90, 0, 0); } };
  if (/^(dispenser|dropper)$/.test(name)) { const f = SIDE[st.facing_direction ?? 3]; return ALONG[f] ? { mats: { south: 'south', all: 'north', up: 'up', down: 'down' }, turn: q => cw(q, CARD.indexOf(f)) } : { mats: { [f]: 'east', all: 'up' }, turn: q => q }; }
  if (/command_block$/.test(name)) return { turn: q => { const f = SIDE[st.facing_direction ?? 1]; return ALONG[f] ? cw(q, CARD.indexOf(f) + 2) : spin(q, f === 'up' ? 90 : -90, 0, 0); } };
  const front = ['south', 'north', 'east', 'west'].find(f => /front|face/.test(t[f] || '')); if (!front || !('minecraft:cardinal_direction' in st || 'direction' in st)) return null;
  return { turn: q => cw(q, card(st) - CARD.indexOf(front) + 4) };
}

// States the engine derives from the surroundings. at(dx, dy, dz) -> { name, st, full } or undefined.
const LOOSE = /leaves|^(carved_|lit_)?pumpkin$|^melon_block$|^barrier$|shulker_box$/, WOOD = n => /_fence$/.test(n) && n !== 'nether_brick_fence';
const HIGH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function settle(name, st, at) {
  if (/_door$/.test(name)) { // direction and open come from the lower half, the hinge from the upper one
    const up = on(st.upper_block_bit), o = at(0, up ? -1 : 1, 0); if (o?.name !== name) return st;
    return up ? { ...st, open_bit: o.st.open_bit, direction: o.st.direction, 'minecraft:cardinal_direction': o.st['minecraft:cardinal_direction'] } : { ...st, door_hinge_bit: o.st.door_hinge_bit };
  }
  if (/_stairs$/.test(name)) {
    const d = st.weirdo_direction || 0, top = on(st.upside_down_bit), is = (o, e) => o && /_stairs$/.test(o.name) && on(o.st.upside_down_bit) === top && (e === undefined || (o.st.weirdo_direction || 0) === e), rel = (e, k) => `${k}_${HIGH[e][0] === -HIGH[d][1] && HIGH[e][1] === HIGH[d][0] ? 'right' : 'left'}`;
    for (const [s, kind] of [[1, 'outer'], [-1, 'inner']]) { const o = at(HIGH[d][0] * s, 0, HIGH[d][1] * s), e = o?.st.weirdo_direction || 0; if (is(o) && e >> 1 !== d >> 1 && !is(at(-HIGH[e][0] * s, 0, -HIGH[e][1] * s), d)) return { ...st, 'minecraft:corner': rel(e, kind) }; }
    return { ...st, 'minecraft:corner': 'none' };
  }
  const solid = (o, x, z) => o && (o.full ? !LOOSE.test(o.name) : /_stairs$/.test(o.name) && HIGH[o.st.weirdo_direction || 0][0] === -x && HIGH[o.st.weirdo_direction || 0][1] === -z), gate = (o, x) => o && /fence_gate$/.test(o.name) && card(o.st) % 2 === (x ? 0 : 1), pane = o => o && /(glass_pane|_bars)$/.test(o.name), wall = o => o && /_wall$/.test(o.name);
  if (/_fence$/.test(name) || pane({ name })) {
    const c = {}; for (const [d, [x, , z]] of Object.entries(ALONG)) { const o = at(x, 0, z); c[`minecraft:connection_${d}`] = !!(solid(o, x, z) || (pane({ name }) ? pane(o) || wall(o) : (o && (WOOD(name) ? WOOD(o.name) : o.name === name)) || gate(o, x))); } return { ...st, ...c };
  }
  if (/_wall$/.test(name)) {
    const joins = y => Object.fromEntries(Object.entries(ALONG).map(([d, [x, , z]]) => { const o = at(x, y, z); return [d, !!(solid(o, x, z) || wall(o) || pane(o) || gate(o, x))]; })), post = y => { const c = joins(y), a = at(0, y + 1, 0); return !(c.east === c.west && c.north === c.south && c.east !== c.north) || !!a && (/torch|sign|banner|pressure_plate/.test(a.name) || (wall(a) && y < 8 && post(y + 1))); };
    const c = joins(0), a = at(0, 1, 0), over = wall(a) ? joins(1) : {}, out = { ...st, wall_post_bit: post(0) }; for (const d in c) out[`wall_connection_type_${d}`] = !c[d] ? 'none' : a?.full || over[d] ? 'tall' : 'short'; return out;
  }
  if (/^(\w+_)?chest$/.test(name) && name !== 'ender_chest') { // two chests side by side with the same front join; a loaded structure says itself which ones
    const ax = card(st) % 2 === 0 ? [1, 0] : [0, 1], me = at(0, 0, 0), same = i => { const o = at(ax[0] * i, 0, ax[1] * i); return o?.name === name && card(o.st) === card(st); }; let to = 0;
    if (me?.nbt?.pairx !== undefined && me.nbt.x !== undefined) { const d = [me.nbt.pairx - me.nbt.x, me.nbt.pairz - me.nbt.z]; to = d[0] * ax[0] + d[1] * ax[1]; if (Math.abs(to) !== 1 || !same(to)) to = 0; }
    else if (me?.nbt?.id === undefined) { let i = 0; while (same(-i - 1)) i++; to = i % 2 ? -1 : same(1) ? 1 : 0; }
    if (!to) return st; if (to < 0) return { ...st, pair: 'second' }; return { ...st, pair: card(st) === 1 || card(st) === 2 ? 1 : -1 };
  }
  if (name === 'redstone_wire') {
    const links = {}, climbs = {}, lid = at(0, 1, 0)?.full, takes = o => o && /^(redstone_wire|(un)?powered_(repeater|comparator)|lever|.*_button|.*redstone_torch|redstone_block|.*pressure_plate|observer|target|daylight_detector.*|trapped_chest|lectern|tripwire_hook|.*lightning_rod|.*sculk_sensor)$/.test(o.name);
    for (const [d, [x, , z]] of Object.entries(ALONG)) { const o = at(x, 0, z), up = !lid && o?.full && at(x, 1, z)?.name === name; links[d] = !!(takes(o) || up || (!o?.full && at(x, -1, z)?.name === name)); climbs[d] = up; } return { ...st, links, climbs };
  }
  if (/piston$/.test(name)) { const f = back(SIDE[st.facing_direction ?? 1]), d = ALONG[f] || [0, f === 'down' ? -1 : 1, 0]; return /arm_?collision$/i.test(at(...d)?.name || '') ? { ...st, extended: true } : st; }
  if (/^(twisting_vines|weeping_vines|kelp)$/.test(name)) return { ...st, body: at(0, name === 'weeping_vines' ? -1 : 1, 0)?.name === name };
  if (name === 'trip_wire' || name === 'chorus_plant') return { ...st, links: Object.fromEntries(Object.entries({ ...ALONG, up: [0, 1, 0], down: [0, -1, 0] }).map(([d, v]) => { const o = at(...v); return [d, !!o && (name === 'trip_wire' ? /^trip_?wire/.test(o.name) : /^chorus/.test(o.name) || (d === 'down' && o.name === 'end_stone'))]; })) };
  if (/fence_gate$/.test(name)) { const x = card(st) % 2 === 0; return { ...st, in_wall_bit: !!(wall(at(x ? 1 : 0, 0, x ? 0 : 1)) || wall(at(x ? -1 : 0, 0, x ? 0 : -1))) }; }
  return st;
}

// Plants stand a little beside the block centre, depending on the position: sixteen steps of up to 4 px (measured in the
// server, as is the list). The hash is not the game's own, so a single flower may stand elsewhere than in a given world.
const SWAY = /^(short_grass|tall_grass|fern|large_fern|sunflower|lilac|rose_bush|peony|dandelion|poppy|blue_orchid|allium|azure_bluet|.*_tulip|oxeye_daisy|cornflower|lily_of_the_valley|wither_rose|torchflower|golden_dandelion|.*eyeblossom|(crimson|warped|hanging)_roots|nether_sprouts|bamboo|mangrove_propagule|pointed_dripstone|sulfur_spike)$/;
export function sway(name, x, y, z) {
  if (!SWAY.test(name)) return null; let l = BigInt.asIntN(64, BigInt(Math.imul(x, 3129871)) ^ BigInt(z) * 116129781n); l = BigInt.asIntN(64, l * l * 42317861n + l * 11n) >> 16n;
  const n = k => Number(l >> k & 15n) / 15, m = /dripstone|spike/.test(name) ? .125 : .25, c = v => Math.max(-m, Math.min(m, (v - .5) / 2)); return [c(n(0n)), /^(short_grass|fern)$/.test(name) ? (n(4n) - 1) * .2 : 0, c(n(8n))];
}
