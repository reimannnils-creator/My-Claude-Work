// Blocks the game draws from an entity texture (chests, beds, signs, banners, heads, ...): boxes with box UV, built facing north
// like every entity model and turned into place afterwards. Materials: "%texture path" or "%texture path|rrggbb" (tint).
import { buildBones, boneMatrices } from './geometry.js';
import { ident, mul, trans, rotZYX, scale, point, dir } from './mat.js';

const E = 'textures/entity/', B = 'textures/blocks/';
export const DYE = { white: 'F9FFFE', orange: 'F9801D', magenta: 'C74EBD', light_blue: '3AB3DA', yellow: 'FED83D', lime: '80C71F', pink: 'F38BAA', gray: '474F52', light_gray: '9D9D97', cyan: '169C9C', purple: '8932B8', blue: '3C44AA', brown: '835432', green: '5E7C16', red: 'B02E26', black: '1D1D21' };
export const DYES = Object.keys(DYE);
const place = (qs, m) => qs.map(q => ({ ...q, p: q.p.map(v => point(m, v).map(c => c / 16 + 0)), n: dir(m, q.n), face: 'mesh' }));

// cubes: [u, v, [x, y, z], [w, h, d], { inflate, rot, pivot, mirror, two }] in 1/16 block, x/z around the block centre, y from the floor
export function boxes(tex, tw, th, cubes, m = ident()) {
  const T = mul(trans(8, 0, 8), m);
  return cubes.flatMap(([u, v, o, s, k = {}]) => {
    const b = buildBones({ tw, th, bones: [{ name: 'b', pivot: k.pivot || [0, 0, 0], rotation: k.rot, cubes: [{ origin: o, size: s, uv: k.uv || [u, v], inflate: k.inflate, mirror: k.mirror }] }] }), M = mul(T, boneMatrices(b)[0]), flat = s.some(x => !x);
    return place(b[0].quads.filter((q, i, a) => !flat || a.findIndex(z => Math.abs(z.n[0]) === Math.abs(q.n[0]) && Math.abs(z.n[1]) === Math.abs(q.n[1])) === i), M).map(q => ({ ...q, mat: '%' + tex, two: flat || k.two }));
  });
}
const yaw = d => rotZYX(0, -d, 0); // degrees clockwise seen from above
const up = (y, m = ident()) => mul(trans(0, y, 0), m);

export function chest(name, { open = 0, pair = 0 } = {}) { // pair: +1 / -1 = second half on the model's right / left, seen from the front
  const age = /^(waxed_)?(exposed|weathered|oxidized)_/.exec(name)?.[2], kind = /copper/.test(name) ? `copper_${age || 'default'}` : /ender/.test(name) ? 'ender' : /trapped/.test(name) ? 'trapped' : 'normal';
  const tex = E + 'chest/' + (!pair ? kind : { normal: 'double_normal', trapped: 'trapped_double' }[kind] || kind + '_double'), w = pair ? 30 : 14, x = pair ? (pair > 0 ? -23 : -7) : -7, c = x + w / 2, f = 1 - (1 - open) ** 3, lid = { inflate: -.01, pivot: [0, 9, 7], rot: [-f * 90, 0, 0] };
  return boxes(tex, pair ? 128 : 64, 64, [[0, 19, [x, 0, -7], [w, 10, 14]], [0, 0, [x, 9, -7], [w, 5, 14], lid], [0, 0, [c - 1, 7, -8], [2, 4, 1], { ...lid, inflate: 0 }]]);
}

/** Bed half: one 16 x 32 x 6 box lying on its back, split at the block border. Head points north here. */
export function bed(head, color = 'red') {
  const tex = E + 'bed/' + (color === 'light_gray' ? 'silver' : color), v = head ? 6 : 22, face = (u, w, h = 16, y = v) => ({ uv: [u, y], uv_size: [w, h] }), y0 = head ? 0 : -16;
  const uv = { north: face(6, 16), south: face(28, 16), east: face(0, 6), west: face(22, 6), ...(head ? { up: face(6, 16, 6, 0) } : { down: face(22, 16, 6, 0) }) };
  const lay = mul(trans(0, 0, head ? 8 : -8), rotZYX(90, 180, 0)), z = head ? -8 : 5; // lies on its back: up -> north, front -> up
  return [...boxes(tex, 64, 64, [[0, 0, [-8, y0, -9], [16, 16, 6], { uv }]], lay), ...boxes(tex, 64, 64, [[0, head ? 38 : 44, [5, 0, z], [3, 3, 3]], [12, head ? 38 : 44, [-8, 0, z], [3, 3, 3]]])];
}

const SIGN = { '': 'sign', oak: 'sign', acacia: 'sign_acacia', birch: 'sign_birch', darkoak: 'sign_darkoak', dark_oak: 'sign_darkoak', jungle: 'sign_jungle', spruce: 'sign_spruce', crimson: 'sign_crimson', warped: 'sign_warped' };
export function sign(name, angle, wall) {
  const wood = name.replace(/_?(standing|wall)_sign$/, ''), k = scale(2 / 3, 2 / 3, 2 / 3), m = mul(yaw(angle), wall ? trans(0, 3, 7) : up(8));
  return boxes(E + (SIGN[wood] || wood + '_sign'), 64, 32, [[0, 0, [-12, 2, -1], [24, 12, 2]], ...(wall ? [] : [[0, 14, [-1, -12, -1], [2, 14, 2]]])], mul(m, k));
}
export function hangingSign(name, angle, mode) { // mode: wall | chains | v
  const chain = x => [-45, 45].map((r, i) => [i ? 6 : 0, 6, [x - 1.5, 10, 0], [3, 6, 0], { pivot: [x, 10, 0], rot: [0, r, 0] }]);
  return boxes(E + name, 64, 32, [[0, 12, [-7, 0, -1], [14, 10, 2]], ...(mode === 'wall' ? [[0, 0, [-8, 14, -2], [16, 2, 4]]] : []), ...(mode === 'v' ? [[14, 6, [-6, 10, 0], [12, 6, 0]]] : [...chain(-5), ...chain(5)])], yaw(angle));
}

const PATTERN = { bl: 'square_bottom_left', br: 'square_bottom_right', tl: 'square_top_left', tr: 'square_top_right', bs: 'stripe_bottom', ts: 'stripe_top', ls: 'stripe_left', rs: 'stripe_right', cs: 'stripe_center', ms: 'stripe_middle', drs: 'stripe_downright', dls: 'stripe_downleft', ss: 'small_stripes', cr: 'cross', sc: 'straight_cross', ld: 'diagonal_left', rud: 'diagonal_up_right', lud: 'diagonal_up_left', rd: 'diagonal_right', vh: 'half_vertical', vhr: 'half_vertical_right', hh: 'half_horizontal', hhb: 'half_horizontal_bottom', bt: 'triangle_bottom', tt: 'triangle_top', bts: 'triangles_bottom', tts: 'triangles_top', mc: 'circle', mr: 'rhombus', bo: 'border', cbo: 'curly_border', bri: 'bricks', gra: 'gradient', gru: 'gradient_up', cre: 'creeper', sku: 'skull', flo: 'flower', moj: 'mojang', glb: 'globe', pig: 'piglin', flw: 'flow', gus: 'guster' };
export function banner(angle, wall, nbt = {}) {
  const T = E + 'banner/', col = i => DYE[DYES[15 - (i ?? 15)]], k = scale(2 / 3, 2 / 3, 2 / 3), m = mul(mul(yaw(angle), wall ? trans(0, -10.667 + 3, 7) : up(8)), k), flag = (tex, c, i) => boxes(T + tex, 64, 64, [[0, 0, [-10, -8, -2], [20, 40, 1], { inflate: i * .02, pivot: [0, 32, 0], rot: [-1.1, 0, 0] }]], m).map(q => ({ ...q, mat: `${q.mat}|${c}` }));
  return [...boxes(T + 'banner_base', 64, 64, [...(wall ? [] : [[44, 0, [-1, -12, -1], [2, 42, 2]]]), [0, 42, [-10, 30, -1], [20, 2, 2]]], m), ...flag('banner_base', col(nbt.Base), 0), ...(nbt.Patterns || []).filter(p => PATTERN[p.Pattern]).flatMap((p, i) => flag('banner_' + PATTERN[p.Pattern], col(p.Color), i + 1).map(q => ({ ...q, mat: q.mat + '|blend' })))];
}

export function skull(name, angle, wall) {
  const m = mul(yaw(angle), wall ? trans(0, 4, 4) : ident()), H = [0, 0, [-4, 0, -4], [8, 8, 8]], S = E + 'skulls/';
  if (/^dragon/.test(name)) return boxes(E + 'dragon/dragon', 256, 256, [[176, 44, [-6, -4, -24], [12, 5, 16]], [112, 30, [-8, -8, -10], [16, 16, 16]], [0, 0, [-5, 8, -4], [2, 4, 6], { mirror: true }], [112, 0, [-5, 1, -22], [2, 2, 4], { mirror: true }], [0, 0, [3, 8, -4], [2, 4, 6]], [112, 0, [3, 1, -22], [2, 2, 4]], [176, 65, [-6, -8, -24], [12, 4, 16], { pivot: [0, -4, -8], rot: [11.5, 0, 0] }]], mul(m, mul(up(8), scale(.75, .75, .75))));
  if (/^piglin/.test(name)) return boxes(E + 'piglin/piglin', 64, 64, [[0, 0, [-5, 0, -4], [10, 8, 8]], [31, 1, [-2, 0, -5], [4, 4, 1]], [2, 4, [2, 0, -5], [1, 2, 1]], [2, 0, [-3, 0, -5], [1, 2, 1]], [51, 6, [4.5, 1, -2], [1, 5, 4], { pivot: [4.5, 6, 0], rot: [0, 0, -30] }], [39, 6, [-5.5, 1, -2], [1, 5, 4], { pivot: [-4.5, 6, 0], rot: [0, 0, 30] }]], m);
  if (/^player/.test(name)) return boxes(E + 'steve', 64, 64, [H, [32, 0, H[2], H[3], { inflate: .25 }]], m);
  return /^zombie/.test(name) ? boxes(S + 'zombie', 64, 64, [H], m) : boxes(S + { skeleton_skull: 'skeleton', wither_skeleton_skull: 'wither_skeleton', creeper_head: 'creeper' }[name], 64, 32, [H], m);
}
export function shulkerBox(name, open = 0) { const c = name.replace(/_?shulker_box$/, '') || 'undyed'; return boxes(`${E}shulker/shulker_${c === 'light_gray' ? 'silver' : c}`, 64, 64, [[0, 0, [-8, 4 + 8 * open, -8], [16, 12, 16], { inflate: -.004 }], [0, 28, [-8, 0, -8], [16, 8, 16], { inflate: -.008 }]], yaw(270 * open)); }
export function pot(sherds = []) { // sherds: back, left, right, front
  const side = i => { const s = String(sherds[i] || '').replace('minecraft:', ''); return '%' + B + (/_pottery_sherd$/.test(s) ? s.replace('_sherd', '_pattern') : 'decorated_pot_side'); }, wall = (a, i) => boxes(B, 16, 16, [[0, 0, [-7, 0, -7], [14, 16, 0], { uv: { north: { uv: [1, 0], uv_size: [14, 16] } } }]], yaw(a)).map(q => ({ ...q, mat: side(i), two: false }));
  const cap = (y, face, u) => boxes(B + 'decorated_pot_base', 32, 32, [[0, 0, [-7, y, -7], [14, 0, 14], { uv: { [face]: { uv: [u, 13], uv_size: [14, 14] } } }]]);
  return [...boxes(B + 'decorated_pot_base', 32, 32, [[0, 0, [-4, 17, -4], [8, 3, 8], { inflate: -.1 }], [0, 5, [-3, 16, -3], [6, 1, 6], { inflate: .2 }]]), ...cap(16, 'up', 0), ...cap(0, 'down', 14), ...wall(180, 0), ...wall(270, 1), ...wall(90, 2), ...wall(0, 3)];
}
export const conduit = () => boxes(B + 'conduit_base', 24, 12, [[0, 0, [-3, 5, -3], [6, 6, 6]]]);
export const bellCup = () => boxes(E + 'bell/bell', 32, 32, [[0, 0, [-3, 6, -3], [6, 7, 6]], [0, 13, [-4, 4, -4], [8, 2, 8]]]);

/** The floating book. open 0..1, angle in degrees towards the reader, t in seconds. */
export function book(m, open = 1, flip = [.1, .9], t = 0) {
  const R = a => rotZYX(0, a * 180 / Math.PI, 0), f = (Math.sin(t * 20 * .02) * .1 + 1.25) * open, x = Math.sin(f), T = mul(trans(8, 0, 8), m), out = [];
  const add = (u, v, [x0, y0, z0], [w, h, d], part) => { // texture top sits at the smaller y, as in the game's model class
    const [x1, y1, z1] = [x0 + w, y0 + h, z0 + d], M = mul(T, part), P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], a = u + d, b = a + w, c = v + d;
    for (const [i, n, [u1, v1, u2, v2]] of [[[5, 4, 0, 1], [0, -1, 0], [a, v, b, c]], [[2, 3, 7, 6], [0, 1, 0], [b, c, b + w, v]], [[0, 4, 7, 3], [-1, 0, 0], [u, c, a, c + h]], [[1, 0, 3, 2], [0, 0, -1], [a, c, b, c + h]], [[5, 1, 2, 6], [1, 0, 0], [b, c, b + d, c + h]], [[4, 5, 6, 7], [0, 0, 1], [b + d, c, b + d + w, c + h]]]) {
      if (d < .1 && !n[2]) continue; const uv = [[u2, v1], [u1, v1], [u1, v2], [u2, v2]].map(([s, q]) => [s / 64, q / 32]); out.push({ p: i.map(k => P[k]), n, uv, mat: '%' + E + 'enchanting_table_book', M });
    }
  };
  const thin = .005; add(0, 0, [-6, -5, -thin], [6, 10, thin], mul(trans(0, 0, -1), R(Math.PI + f))); add(16, 0, [0, -5, -thin], [6, 10, thin], mul(trans(0, 0, 1), R(-f))); add(12, 0, [-1, -5, 0], [2, 10, thin], R(Math.PI / 2));
  add(0, 10, [0, -4, -.99], [5, 8, 1], mul(trans(x, 0, 0), R(f))); add(12, 10, [0, -4, -.01], [5, 8, 1], mul(trans(x, 0, 0), R(-f))); for (const g of open ? flip : []) add(24, 10, [0, -4, 0], [5, 8, thin], mul(trans(x, 0, 0), R(f - 2 * f * g)));
  return out.flatMap(({ M, ...q }) => place([q], M));
}
/** Book above an enchanting table, turned towards a reader who stands at `angle` (degrees, 0 = east, 90 = south). */
export const tableBook = (angle, open, t = 0) => book(mul(mul(up(12 + 1.6 + .16 * Math.sin(t * 2)), rotZYX(0, -angle, 0)), rotZYX(0, 0, 80)), open, [.25, .75], t);
export const lecternBook = turn => book(mul(mul(mul(up(17), rotZYX(0, -turn, 0)), rotZYX(0, 0, 67.5)), trans(0, -2, 0)), 1.2);
