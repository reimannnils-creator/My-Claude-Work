// Block id + states -> quads (block units, 0..1) with resolved materials.
import { FACES, parseGeometryFile, flattenGeometry, buildBones, boneMatrices } from './geometry.js';
import { evaluate, makeEnv } from './molang.js';
import { mul, trans, rotZYX, scale, point, dir } from './mat.js';
import { hex } from './stack.js';

const DIRS = ['up', 'down', 'north', 'south', 'east', 'west'];
export function box(a, b, faces = DIRS, uvFull = false) { // a,b in 1/16; uv follows the position like vanilla shapes
  return faces.map(f => {
    const F = FACES[f], p = F.slice(0, 4).map(k => [0, 1, 2].map(i => (k[i] ? b[i] : a[i]) / 16));
    const uv = uvFull ? [[0, 0], [1, 0], [1, 1], [0, 1]] : p.map(([x, y, z]) => ({ north: [1 - x, 1 - y], south: [x, 1 - y], east: [1 - z, 1 - y], west: [z, 1 - y], up: [x, z], down: [x, 1 - z] })[f]);
    return { p, n: F[4], uv, mat: f, face: f };
  });
}
const cross = () => [0, 1].map(k => { // two diagonal planes, drawn from both sides
  const a = .05, b = .95, A = k ? [a, b] : [a, a], B = k ? [b, a] : [b, b], s = Math.SQRT1_2;
  return { p: [[A[0], 1, A[1]], [B[0], 1, B[1]], [B[0], 0, B[1]], [A[0], 0, A[1]]], n: k ? [s, 0, s] : [-s, 0, s], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], mat: 'side', face: 'mesh', two: true };
});
const rotY = (qs, deg) => { const m = mul(mul(trans(.5, .5, .5), rotZYX(0, deg, 0)), trans(-.5, -.5, -.5)); return qs.map(q => ({ ...q, p: q.p.map(v => point(m, v)), n: dir(m, q.n), face: 'mesh' })); };
const flipY = qs => qs.map(q => ({ ...q, p: q.p.map(([x, y, z]) => [x, 1 - y, z]).reverse(), uv: [...q.uv].reverse(), n: [q.n[0], -q.n[1], q.n[2]], mat: { up: 'down', down: 'up' }[q.mat] || q.mat, face: 'mesh' }));

function vanillaShape(name, st) {
  const top = st['minecraft:vertical_half'] === 'top' || st.top_slot_bit || st.upside_down_bit;
  if (/double_slab$/.test(name)) return null;
  if (/slab$/.test(name)) return box([0, top ? 8 : 0, 0], [16, top ? 16 : 8, 16]);
  if (/_stairs$/.test(name)) { let q = [...box([0, 0, 0], [16, 8, 16]), ...box([8, 8, 0], [16, 16, 16])]; if (top) q = flipY(q); return rotY(q, [0, 180, 270, 90][st.weirdo_direction || 0]); }
  if (/carpet$/.test(name)) return box([0, 0, 0], [16, 1, 16]);
  if (name === 'snow_layer') return box([0, 0, 0], [16, 2 * ((st.height || 0) + 1), 16]);
  if (name === 'farmland' || name === 'grass_path') return box([0, 0, 0], [16, 15, 16]);
  if (/^(flowing_)?(water|lava)$/.test(name)) return box([0, 0, 0], [16, st.liquid_depth ? Math.max(2, 14 - 1.75 * (st.liquid_depth & 7)) : 14, 16]);
  if (/_fence$/.test(name)) return box([6, 0, 6], [10, 16, 10]);
  if (/_wall$/.test(name)) return box([4, 0, 4], [12, 16, 12]);
  if (/(glass_pane|iron_bars)$/.test(name)) return [...box([7, 0, 0], [9, 16, 16]), ...box([0, 0, 7], [16, 16, 9])];
  if (/torch$/.test(name)) return box([7, 0, 7], [9, 10, 9]);
  if (/(sapling|_flower|dandelion|poppy|tulip|orchid|allium|azure_bluet|daisy|cornflower|lily_of_the_valley|short_grass|fern|deadbush|_mushroom|_roots|sprouts|web|reeds|wheat|_bush|seagrass|kelp|vine_plant|propagule|eyeblossom|wildflowers|short_dry_grass|tall_dry_grass|amethyst_cluster|_bud|coral)$/.test(name) && !/block/.test(name)) return cross();
  return null;
}
const SIMPLE = /^(?!.*(_door|trapdoor|button|pressure_plate|_gate|ladder|rail|lantern|chain|_sign|banner|bed|chest|candle|head|skull|anvil|cauldron|hopper|lever|vine|repeater|comparator|end_rod|brewing|lectern|bell|grindstone|stonecutter|campfire|conduit|pot|cake|scaffolding|dripleaf|rod|enchanting_table|daylight|sensor|egg|pickle|cocoa|tripwire|frame|portal|decorated|azalea|shelf|statue|spike)).*$/;

export class Blocks {
  constructor(stack) { this.s = stack; this.memo = new Map(); this.geo = new Map(); }
  async geometry(id) {
    if (!this.geo.has(id)) this.geo.set(id, (async () => {
      const all = new Map(); let j = await this.s.doc('geometry', id); if (!j) return null; parseGeometryFile(j, all);
      for (let g = all.get(id); g?.parent && !all.has(g.parent); g = all.get(g.parent)) { j = await this.s.doc('geometry', g.parent); if (!j) break; parseGeometryFile(j, all); }
      return flattenGeometry(all, id);
    })());
    return this.geo.get(id);
  }
  resolve(id, states = {}) {
    if (!id.includes(':')) id = 'minecraft:' + id;
    const k = id + JSON.stringify(states); if (!this.memo.has(k)) this.memo.set(k, this._resolve(id, states)); return this.memo.get(k);
  }
  async _resolve(id, states) {
    const own = this.s.own('block').includes(id) && await this.s.doc('block', id);
    if (own) return this.custom(id, own['minecraft:block'], states);
    const name = id.replace('minecraft:', ''), bj = this.s.blocksJson[id];
    if (name === 'air' || name === 'structure_void') return { quads: [], opaque: false, light: 0 };
    if (!bj) { this.s.warn(`Block "${id}" ist unbekannt (nicht im Pack, nicht in Mojangs blocks.json)`); return this.missing(id); }
    let quads = vanillaShape(name, states); const full = !quads;
    if (full) { quads = box([0, 0, 0], [16, 16, 16]); if (!SIMPLE.test(name)) this.s.warn(`Block "${id}" hat eine Sonderform und wird ersatzweise als Würfel gezeichnet`); }
    if (states.pillar_axis === 'x' || states.pillar_axis === 'z') quads = pillar(quads, states.pillar_axis);
    const seeThrough = /glass|leaves|ice$|slime|water|honey_block|spawner|web/.test(name), t = bj.carried_textures && !bj.textures ? bj.carried_textures : bj.textures;
    const pick = f => typeof t === 'string' ? t : t?.[f] ?? (['north', 'south', 'east', 'west'].includes(f) ? t?.side : null) ?? t?.side ?? t?.up;
    const mats = {}, blend = /stained_glass|^ice$|slime|water|honey_block/.test(name);
    for (const f of new Set(quads.map(q => q.mat))) { const tt = this.s.terrainTexture(pick(f)); mats[f] = await this.material(tt, blend ? 'blend' : seeThrough || !full ? 'alpha_test' : 'opaque', id, pick(f)); if (/^(grass_block|short_grass|fern|.*(oak|jungle|acacia)_leaves|vine)$/.test(name) && !(name === 'grass_block' && f === 'down')) mats[f].tint = await this.biomeTint(/leaves|vine/.test(name) ? 'foliage' : 'grass'); if (name === 'water') mats[f].tint = hex('#44AFF5'); }
    const light = { glowstone: 15, sea_lantern: 15, lava: 15, flowing_lava: 15, torch: 14, soul_torch: 10, shroomlight: 15, jack_o_lantern: 15, lit_pumpkin: 15, magma: 3, lantern: 15, end_rod: 14, crying_obsidian: 10 }[name] || (/froglight/.test(name) ? 15 : 0);
    return { quads: quads.map(q => ({ ...q, mat: mats[q.mat] })), opaque: full && !seeThrough, light, ao: true };
  }
  async biomeTint(map) { const t = await this.s.rgba(`textures/colormap/${map}`); if (!t) return [1, 1, 1]; const x = Math.floor(.2 * (t.w - 1)), y = Math.floor(.68 * (t.h - 1)), i = (y * t.w + x) * 4; return [0, 1, 2].map(k => t.data[i + k] / 255); }
  async material(tt, method, id, name) {
    if (!tt || !await this.s.rgba(tt.path)) { this.s.warn(tt ? `Textur fehlt: ${tt.path} (Block "${id}")` : `Textur-Kurzname "${name}" fehlt in terrain_texture.json (Block "${id}")`); return { tex: null, method: 'opaque', tint: [1, 1, 1], dim: true, ao: true }; }
    return { tex: tt.path, flip: tt.flip, method, tint: tt.tint ? hex(tt.tint) : [1, 1, 1], dim: true, ao: true };
  }
  async missing(id) { const m = await this.material(null, 'opaque', id, id); return { quads: box([0, 0, 0], [16, 16, 16]).map(q => ({ ...q, mat: m })), opaque: true, light: 0, ao: true }; }
  async custom(id, def, states) {
    const defaults = {}; for (const [k, v] of Object.entries(def.description?.states || {})) defaults[k] = Array.isArray(v) ? v[0] : v.values?.min ?? 0;
    for (const t of Object.values(def.description?.traits || {})) for (const e of t.enabled_states || []) { const n = e.includes(':') ? e : 'minecraft:' + e; defaults[n] ??= { 'minecraft:cardinal_direction': 'south', 'minecraft:facing_direction': 'north', 'minecraft:block_face': 'up', 'minecraft:vertical_half': 'bottom' }[n]; }
    const st = { ...defaults, ...states }, env = makeEnv({ block_state: n => st[n] ?? 0, block_property: n => st[n] ?? 0 }); let c = { ...def.components };
    for (const p of def.permutations || []) if (evaluate(p.condition, env)) c = { ...c, ...p.components };
    env.errors.forEach(e => this.s.warn(`${id}: ${e}`));
    let mi = c['minecraft:material_instances']; const bj = this.s.blocksJson[id];
    if (!mi) { mi = {}; const t = bj?.textures; if (typeof t === 'string') mi['*'] = { texture: t }; else for (const [k, v] of Object.entries(t || {})) for (const f of k === 'side' ? ['north', 'south', 'east', 'west'] : [k]) mi[f] = { texture: v }; }
    const inst = f => { let m = mi[f] ?? mi['*']; for (let i = 0; typeof m === 'string' && i < 8; i++) m = mi[m]; return m; };
    let g = c['minecraft:geometry'], gid = typeof g === 'string' ? g : g?.identifier, quads, full = false;
    if (!gid || gid === 'minecraft:geometry.full_block') { quads = box([0, 0, 0], [16, 16, 16]); full = true; }
    else if (gid === 'minecraft:geometry.cross') quads = cross().map(q => ({ ...q, mat: '*' }));
    else {
      const geo = await this.geometry(gid); if (!geo) { this.s.warn(`Geometrie "${gid}" fehlt (Block "${id}")`); return this.missing(id); }
      const bones = buildBones(geo, m => this.s.warn(`${gid}: ${m}`)), ms = boneMatrices(bones), vis = g.bone_visibility || {};
      quads = bones.flatMap((b, i) => { const v = vis[b.name]; if (v === false || (v !== undefined && v !== true && !evaluate(v, env))) return [];
        return b.quads.map(q => ({ p: q.p.map(p => point(ms[i], p).map((v, k) => v / 16 + (k === 1 ? 0 : .5))), n: dir(ms[i], q.n), uv: q.uv, mat: q.mat === '*' ? q.face : q.mat, face: 'mesh' })); });
    }
    const tf = c['minecraft:transformation'];
    if (tf) { const r = tf.rotation || [0, 0, 0], s = tf.scale || [1, 1, 1], t = tf.translation || [0, 0, 0], rp = tf.rotation_pivot || [0, 0, 0], sp = tf.scale_pivot || [0, 0, 0], C = v => trans(...v), N = v => v.map(x => -x), H = [.5, .5, .5];
      let m = C(H); m = mul(m, C(t)); m = mul(mul(mul(m, C(rp)), rotZYX(...r)), C(N(rp))); m = mul(mul(mul(m, C(sp)), scale(...s)), C(N(sp))); m = mul(m, C(N(H)));
      quads = quads.map(q => ({ ...q, p: q.p.map(v => point(m, v)), n: dir(m, q.n), face: full && !r.some(v => v % 90) && !tf.scale && !tf.translation ? near(dir(m, q.n)) : 'mesh' })); }
    const mats = {}, METHOD = { opaque: 'opaque', alpha_test: 'alpha_test', alpha_test_single_sided: 'alpha_test_ss', alpha_test_to_opaque: 'alpha_test', alpha_test_single_sided_to_opaque: 'alpha_test_ss', blend: 'blend', blend_to_opaque: 'blend', double_sided: 'double_sided' };
    for (const f of new Set(quads.map(q => q.mat))) {
      const m = inst(f); if (!m) { this.s.warn(`Block "${id}": Fläche "${f}" hat keine Material-Instanz`); mats[f] = await this.material(null, 'opaque', id, f); continue; }
      const r = await this.material(this.s.terrainTexture(m.texture), METHOD[m.render_method || 'opaque'] || 'opaque', id, m.texture);
      r.dim = m.face_dimming !== false; r.ao = m.ambient_occlusion !== false && m.ambient_occlusion !== 0; if (m.tint_method && m.tint_method !== 'none') r.tint = await this.biomeTint(/foliage/.test(m.tint_method) ? 'foliage' : 'grass'); mats[f] = r;
    }
    const le = c['minecraft:light_emission'];
    return { quads: quads.map(q => ({ ...q, mat: mats[q.mat] })), opaque: full && Object.values(mats).every(m => m.method === 'opaque'), light: typeof le === 'number' ? le : le?.emission || 0, ao: true };
  }
}
function pillar(quads, axis) { // log lying on its side: caps move, the bark turns by 90 degrees
  const caps = axis === 'x' ? { east: 'up', west: 'down' } : { south: 'up', north: 'down' }, turn = axis === 'x' ? ['north', 'south', 'up', 'down'] : ['east', 'west'];
  return quads.map(q => ({ ...q, mat: caps[q.mat] || 'side', uv: turn.includes(q.mat) ? [q.uv[3], q.uv[0], q.uv[1], q.uv[2]] : q.uv }));
}
function near(n) { let b = 'up', d = -2; for (const [k, F] of Object.entries(FACES)) { const v = F[4][0] * n[0] + F[4][1] * n[1] + F[4][2] * n[2]; if (v > d) { d = v; b = k; } } return b; }
