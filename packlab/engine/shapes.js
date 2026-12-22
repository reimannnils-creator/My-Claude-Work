// Shapes of vanilla blocks that are not plain cubes. Sizes, directions and connection rules were measured by
// casting rays in the official server (tests/shapes_bp); tests/test_shapes.py repeats that comparison.
import { FACES } from './geometry.js';
import { mul, trans, rotZYX, point, dir } from './mat.js';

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
export const cross = (mat = 'side', a = .8, y0 = 0, y1 = 16, uv = [0, 0, 16, 16]) => [45, -45].flatMap(d => spin(sheet([a, y0, 8], [16 - a, y1, 8], mat, uv), 0, d, 0));
const hash = mat => [4, 12].flatMap(k => [...sheet([0, -1, k], [16, 15, k], mat, [0, 0, 16, 16]), ...sheet([k, -1, 0], [k, 15, 16], mat, [0, 0, 16, 16])]);
const frame = (y0, y1, w, m) => [el([0, y0, 0], [w, y1, 16], m), el([16 - w, y0, 0], [16, y1, 16], m), el([w, y0, 0], [16 - w, y1, w], { ...m, east: null, west: null }), el([w, y0, 16 - w], [16 - w, y1, 16], { ...m, east: null, west: null })].flat();

const card = st => { const c = st['minecraft:cardinal_direction']; return c ? CARD.indexOf(c) : typeof st.direction === 'number' ? st.direction : 0; };
const facing = st => st['minecraft:facing_direction'] ?? st['minecraft:block_face'] ?? SIDE[st.facing_direction ?? 1];
const on = v => v === true || v === 1;
const PLANT = /(sapling|_flower|dandelion|poppy|tulip|orchid|allium|azure_bluet|daisy|cornflower|lily_of_the_valley|short_grass|fern|deadbush|_mushroom|_roots|sprouts|^web|reeds|_bush|^bush|seagrass|kelp|_vines.*|propagule|eyeblossom|dry_grass|_coral|red_shrub|torchflower|hanging_moss|hanging_roots|spore_blossom|melon_stem|pumpkin_stem|cactus_flower|pitcher_crop)$/;
const DOUBLE = /^(tall_grass|large_fern|sunflower|lilac|rose_bush|peony|pitcher_plant|double_plant|small_dripleaf_block)$/;

// -> null for a plain cube, else { q: quads, approx?: true, light? }. Materials are blocks.json faces or "@short name#variant".
export function shape(name, st = {}) {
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
  if (/^(flowing_)?(water|lava)$/.test(name)) return { q: el([0, 0, 0], [16, st.liquid_depth ? Math.max(2, 14 - 1.75 * (st.liquid_depth & 7)) : 14, 16]) };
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
    const c = links(st), e = 'east', post = el([7, 0, 7], [9, 16, 9], { up: e, down: e, north: c.north ? null : e, south: c.south ? null : e, east: c.east ? null : e, west: c.west ? null : e });
    return { q: [...post, ...arms(st, () => el([7, 0, 0], [9, 16, 7], { up: e, down: e, north: e, south: null, east: 'north', west: 'north' }))] };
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
  if (/^(leaf_litter|pink_petals|wildflowers)$/.test(name)) { const y = name === 'leaf_litter' ? .25 : 2.9, n = Math.min(4, (st.growth || 0) + 1), q = [[0, 0], [0, 8], [8, 8], [8, 0]].slice(0, n).flatMap(([x, z]) => sheet([x, y, z], [x + 8, y, z + 8], 'side')); return { q: cw(q, card(st) + 2) }; }
  if (name === 'vine') { const b = st.vine_direction_bits || 0, P = [sheet([0, 0, 15.2], [16, 16, 15.2], 'side'), sheet([.8, 0, 0], [.8, 16, 16], 'side'), sheet([0, 0, .8], [16, 16, .8], 'side'), sheet([15.2, 0, 0], [15.2, 16, 16], 'side')]; return { q: b ? P.filter((_, i) => b >> i & 1).flat() : sheet([0, 15.2, 0], [16, 15.2, 16], 'side') }; }
  if (/^(glow_lichen|sculk_vein|resin_clump)$/.test(name)) { const b = st.multi_face_direction_bits || 0, P = [sheet([0, .2, 0], [16, .2, 16], 'side'), sheet([0, 15.8, 0], [16, 15.8, 16], 'side'), sheet([0, 0, 15.8], [16, 16, 15.8], 'side'), sheet([.2, 0, 0], [.2, 16, 16], 'side'), sheet([0, 0, .2], [16, 16, .2], 'side'), sheet([15.8, 0, 0], [15.8, 16, 16], 'side')]; return { q: P.filter((_, i) => b >> i & 1).flat() }; }
  if (name === 'waterlily') return { q: sheet([0, .25, 0], [16, .25, 16], 'side') };
  if (name === 'bamboo') { const t = st.bamboo_stalk_thickness === 'thick' ? 1.5 : 1, l = st.bamboo_leaf_size; return { q: [...el([8 - t, 0, 8 - t], [8 + t, 16, 8 + t], 'north', { all: [0, 0, 2 * t, 16], up: [13, 0, 16, 3], down: [13, 4, 16, 7] }), ...(l === 'small_leaves' ? cross('south') : l === 'large_leaves' ? cross('up') : [])] }; }
  if (name === 'hopper') { const f = SIDE[st.facing_direction ?? 0], o = 'north', rim = { all: o, up: 'up', down: o }; return { q: [...frame(11, 16, 2, rim), ...el([0, 10, 0], [16, 11, 16], { all: o, up: 'down' }), ...el([4, 4, 4], [12, 10, 12], o), ...(ALONG[f] ? cw(el([6, 4, 0], [10, 8, 4], o), CARD.indexOf(f) + 2) : el([6, 0, 6], [10, 4, 10], o))] }; }
  if (name === 'composter') { const l = st.composter_fill_level || 0, h = Math.min(15, 1 + 2 * l); return { q: [...frame(0, 16, 2), ...el([2, 0, 2], [14, 2, 14], { all: null, up: 'down', down: 'down' }), ...(l ? sheet([2, h, 2], [14, h, 14], l === 8 ? 'up#2' : 'up#1') : [])] }; }
  if (name === 'cauldron') { const l = st.fill_level || 0, w = { all: 'north', up: 'up', down: 'down' }, leg = (x, z) => [...el([x ? 12 : 0, 0, z ? 14 : 0], [x ? 16 : 4, 3, z ? 16 : 2], w), ...el([x ? 14 : 0, 0, z ? 12 : 2], [x ? 16 : 2, 3, z ? 14 : 4], w)]; return { q: [...frame(3, 16, 2, w), ...el([2, 3, 2], [14, 4, 14], { all: null, up: 'south', down: 'south' }), ...[0, 1].flatMap(x => [0, 1].flatMap(z => leg(x, z))), ...(l ? sheet([2, 6 + 1.5 * l, 2], [14, 6 + 1.5 * l, 14], st.cauldron_liquid === 'lava' ? '@still_lava' : 'east') : [])], tintWater: l && st.cauldron_liquid !== 'lava' }; }
  if (/^(pointed_dripstone|sulfur_spike|icicle)$/.test(name)) return { q: cross(({ frustum: 'down', base: 'east', middle: 'south', merge: 'west' }[st.dripstone_thickness ?? st.thickness] || 'north') + (on(st.hanging) ? '' : '#1')) };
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
    const cup = [...el([5, 6, 5], [11, 13, 11], 'north', { all: [1, 0, 7, 7], up: [1, 1, 7, 7], down: [1, 1, 7, 7] }), ...el([4, 4, 4], [12, 6, 12], { all: 'north', up: 'up', down: 'down' }, { all: [0, 7, 8, 9], up: [0, 0, 8, 8], down: [0, 0, 8, 8] })], w = 'east', a = st.attachment;
    const bar = a === 'hanging' ? el([7, 13, 7], [9, 16, 9], w) : a === 'side' ? el([7, 13, 0], [9, 15, 13], w) : a === 'multiple' ? el([7, 13, 0], [9, 15, 16], w) : [...el([2, 13, 7], [14, 15, 9], w), ...[0, 14].flatMap(x => el([x, 0, 6], [x + 2, 16, 10], 'west'))];
    return { q: cw([...cup, ...bar], st.direction || 0) };
  }
  if (name === 'enchanting_table') return rough(el([0, 0, 0], [16, 12, 16]));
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
  if (/sculk_sensor$/.test(name)) return rough(el([0, 0, 0], [16, 8, 16], undefined, { north: [0, 8, 16, 16], south: [0, 8, 16, 16], east: [0, 8, 16, 16], west: [0, 8, 16, 16] }));
  if (/(amethyst_cluster|amethyst_bud)$/.test(name)) return { q: aim(cross(), facing(st)), light: { small_amethyst_bud: 1, medium_amethyst_bud: 2, large_amethyst_bud: 4, amethyst_cluster: 5 }[name] };
  if (/^(wheat|carrots|potatoes|beetroot)$/.test(name)) { const g = st.growth ?? 7; return { q: hash(`side#${name === 'wheat' ? g : [0, 0, 1, 1, 2, 2, 2, 3][g]}`) }; }
  if (name === 'nether_wart') return { q: hash(`side#${st.age || 0}`) };
  if (DOUBLE.test(name)) return { q: cross(on(st.upper_block_bit) ? 'up' : 'down') };
  if (/^(soul_)?fire$/.test(name)) return { q: [...cross('side'), ...['north', 'south', 'east', 'west'].flatMap(f => el([.2, 0, .2], [15.8, 16, 15.8], { all: null, [f]: 'side' }).map(q => ({ ...q, two: true })))], light: name === 'fire' ? 15 : 10 };
  if (name === 'portal') return { q: st.portal_axis === 'z' ? el([6, 0, 0], [10, 16, 16], { all: null, east: 'side', west: 'side' }) : el([0, 0, 6], [16, 16, 10], { all: null, north: 'side', south: 'side' }), light: 11 };
  if (name === 'end_portal') return rough(sheet([0, 12, 0], [16, 12, 16], 'side'));
  if (/^(trip_wire|redstone_wire)$/.test(name)) return { ...rough(sheet([0, .25, 0], [16, .25, 16], name === 'trip_wire' ? 'side' : 'up')) };
  if (name === 'tripwire_hook') return rough(cw([...el([6, 1, 0], [10, 9, 2], '@planks'), ...el([7, 4, 2], [9, 6, 6], 'side', [7, 8, 9, 12])], st.direction || 0));
  if (/^(glow_)?frame$/.test(name)) return { q: aim(el([1, 0, 1], [15, 1, 15], { all: '@planks#2', up: 'up' }), SIDE[st.facing_direction ?? 1]) };
  // block entities and shapes whose texture layout is only approximated
  if (/chest$/.test(name)) return rough(cw([...el([1, 0, 1], [15, 14, 15], /ender|copper/.test(name) ? undefined : { south: 'south' }), ...el([7, 7, 15], [9, 11, 16], 'up', [7, 7, 9, 9])], card(st)));
  if (/hanging_sign$/.test(name)) return rough(cw([...el([1, 0, 7], [15, 10, 9], 'side'), ...(on(st.hanging) ? [] : el([0, 14, 6], [16, 16, 10], 'side'))], CARD.indexOf(facing(st))));
  if (/standing_sign$/.test(name)) return rough(spin([...el([0, 9.33, 7.33], [16, 17.33, 8.67], 'side'), ...el([7.33, 0, 7.33], [8.67, 9.33, 8.67], 'side')], 0, -22.5 * (st.ground_sign_direction || 0), 0));
  if (/wall_sign$/.test(name)) return rough(cw(el([0, 4.33, 0], [16, 12.33, 1.33], 'side'), Math.max(0, CARD.indexOf(facing(st)))));
  if (name === 'standing_banner') return rough(spin([...el([7.3, 0, 7.3], [8.7, 28, 8.7], 'side'), ...el([1, 28, 7.3], [15, 29.3, 8.7], 'side')], 0, -22.5 * (st.ground_sign_direction || 0), 0));
  if (name === 'wall_banner') return rough(cw(el([1, 13.3, 0], [15, 14.7, 1.4], 'side'), Math.max(0, CARD.indexOf(facing(st)))));
  if (name === 'bed') return rough(el([0, 3, 0], [16, 9, 16], 'side'));
  if (/(skull|_head)$/.test(name)) { const f = facing(st); return rough(ALONG[f] ? cw(el([4, 4, 0], [12, 12, 8]), CARD.indexOf(f)) : el([4, 0, 4], [12, 8, 12])); }
  if (/shelf$/.test(name) && !/book/.test(name)) return rough(cw(el([0, 0, 0], [16, 16, 5], undefined, { all: [0, 0, 8, 8] }), card(st)));
  if (name === 'lectern') return rough(cw([...el([0, 0, 0], [16, 2, 16], { all: 'east', up: 'east', down: 'down' }), ...el([4, 2, 4], [12, 13, 12], 'south'), ...spin(el([0, 12, 1], [16, 16, 14], { all: 'south', up: 'up' }), 22.5, 0, 0)], card(st)));
  if (name === 'conduit') return rough(el([5, 5, 5], [11, 11, 11]));
  if (name === 'decorated_pot') return rough([...el([1, 0, 1], [15, 16, 15], 'side'), ...el([5, 16, 5], [11, 20, 11], 'side#1')]);
  if (name === 'chorus_plant') return rough(el([2, 2, 2], [14, 14, 14]));
  if (name === 'big_dripleaf') return rough(cw([...(on(st.big_dripleaf_head) ? sheet([0, 15, 0], [16, 15, 16], 'up') : []), ...shift(cross('down', 5), 0, 0, -3)], card(st)));
  if (/copper_golem_statue$|dried_ghast/.test(name)) return rough(el([3, 0, 3], [13, 10, 13]));
  if (/coral_(wall_)?fan(_hang\d?)?$/.test(name)) return rough(cross());
  if (PLANT.test(name) && !/block/.test(name)) return { q: cross() };
  return null;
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
  if (/fence_gate$/.test(name)) { const x = card(st) % 2 === 0; return { ...st, in_wall_bit: !!(wall(at(x ? 1 : 0, 0, x ? 0 : 1)) || wall(at(x ? -1 : 0, 0, x ? 0 : -1))) }; }
  return st;
}
