// Block id + states -> quads (block units, 0..1) with resolved materials.
import { parseGeometryFile, flattenGeometry, buildBones, boneMatrices } from './geometry.js';
import { evaluate, makeEnv } from './molang.js';
import { mul, trans, rotZYX, scale, point, dir } from './mat.js';
import { hex } from './stack.js';
import { box, cross, near, oriented, shape } from './shapes.js';

const ALIAS = { grass_block: 'grass', sea_lantern: 'seaLantern', iron_chain: 'chain', trip_wire: 'tripWire', piston_arm_collision: 'pistonArmCollision', sticky_piston_arm_collision: 'stickyPistonArmCollision', bubble_column: 'water', underwater_torch: 'torch', underwater_tnt: 'tnt' }; // ids that blocks.json still lists under their old name
const dyeOf = n => /^(short_grass|tall_grass|large_fern|fern|bush)$/.test(n) ? 'grass' : /^((dark_)?oak|jungle|acacia|mangrove)_leaves$|^vine$/.test(n) ? 'foliage' : n === 'birch_leaves' ? 'birch' : n === 'spruce_leaves' ? 'evergreen' : ''; // colour map of a grey plant
const LIGHT = { glowstone: 15, sea_lantern: 15, lava: 15, flowing_lava: 15, beacon: 15, conduit: 15, lit_redstone_lamp: 15, shroomlight: 15, lit_pumpkin: 15, respawn_anchor: 0, magma: 3, crying_obsidian: 10, lit_furnace: 13, lit_blast_furnace: 13, lit_smoker: 13, ender_chest: 7, enchanting_table: 7, glow_lichen: 7, sculk_catalyst: 6, end_rod: 14, end_portal: 15, torch: 14, copper_torch: 14, soul_torch: 10, redstone_torch: 7, lantern: 15, soul_lantern: 10, brown_mushroom: 1, firefly_bush: 2, cave_vines_body_with_berries: 14, cave_vines_head_with_berries: 14, sculk_sensor: 1 };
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
  resolve(id, states = {}, nbt) {
    if (!id.includes(':')) id = 'minecraft:' + id;
    const k = id + JSON.stringify(states) + (nbt ? JSON.stringify(nbt) : ''); if (!this.memo.has(k)) this.memo.set(k, this._resolve(id, states, nbt)); return this.memo.get(k);
  }
  async _resolve(id, states, nbt) {
    const own = await this.s.doc('block', id), named = this.s.own('block').includes(id);
    if (own && (named || JSON.stringify(own).includes('"minecraft:geometry"'))) return this.custom(id, own['minecraft:block'], states);
    const name = id.replace('minecraft:', ''), hard = name.replace(/^hard_/, ''), bj = this.s.blocksJson[id] || this.s.blocksJson['minecraft:' + (ALIAS[name] || hard)];
    if (/^(air|structure_void|light_block.*|barrier)$/.test(name)) return { quads: [], opaque: false, light: +(name.match(/light_block_(\d+)/)?.[1] || 0) };
    if (!bj) { this.s.warn(`Block "${id}" ist unbekannt (nicht im Pack, nicht in Mojangs blocks.json)`); return this.missing(id); }
    const form = shape(name, states, nbt), full = !form, t = bj.textures ?? bj.carried_textures; let quads = form?.geo ? await this.model(form) : form ? form.q : box([0, 0, 0], [16, 16, 16]);
    if (form?.approx) this.s.warn(`Block "${id}": Größe und Lage wie im Original, Textur nur angenähert`);
    if (full) { const o = oriented(name, states, t); if (o) { if (o.mats) quads = quads.map(q => ({ ...q, mat: o.mats[q.mat] ?? o.mats.all })); quads = o.turn(quads); } }
    if (full && (states.pillar_axis === 'x' || states.pillar_axis === 'z')) quads = pillar(quads, states.pillar_axis);
    const seeThrough = /glass|leaves|ice$|slime|water|honey_block|spawner|web|^beacon$|grate$|^vault$|mangrove_roots/.test(name) && !/packed_ice|blue_ice/.test(name), blend = /stained_glass|tinted_glass|^ice$|slime|water|honey_block|^portal$|^bubble_column$/.test(name);
    const pick = f => typeof t === 'string' ? t : t?.[f] ?? (['north', 'south', 'east', 'west'].includes(f) ? t?.side : null) ?? t?.side ?? t?.up;
    const extra = [], mats = {}, glow = /^(lit|powered)_/.test(name) || states.lit === true || states.lit === 1;
    for (const f of new Set(quads.map(q => q.mat))) {
      if (f[0] === '%') { const [path, c, how] = f.slice(1).split('|'); mats[f] = await this.material({ path, tint: c }, how || 'alpha_test', id, path); mats[f].actor = true; continue; }
      const [n, v] = f.split('#'), short = n[0] === '@' ? n.slice(1) : pick(n); let i = +(v || 0);
      if (form?.door) { const all = [this.s.terrain[short]?.textures].flat(), k = all.findIndex(x => String(x?.path || x).includes(`door_${name === 'wooden_door' ? 'wood' : name.replace('_door', '')}_`)); if (k > 0) i = k; } else if (/copper_bulb$/.test(name)) i = (glow ? 1 : 0) + (states.powered_bit ? 2 : 0);
      const m = mats[f] = await this.material(this.s.terrainTexture(short, i), blend ? 'blend' : seeThrough || !full ? 'alpha_test' : 'opaque', id, short);
      const dye = form?.dye || (name === 'grass_block' ? f !== 'down' && 'grass' : dyeOf(name)); if (dye) { m.dye = dye; m.tint = await this.biomeTint(dye); }
      if (/water$|^bubble_column$/.test(name) || (form?.tintWater && f === 'east')) { m.dye = 'water'; m.tint = hex('#44AFF5'); } if (form?.tint) m.tint = form.tint;
    }
    const plant = name === 'flower_pot' && nbt?.PlantBlock?.name, small = plant && /cactus$/.test(plant) ? .25 : .75;
    if (plant && !/air$/.test(plant)) for (const q of (await this.resolve(plant, nbt.PlantBlock.states || {})).quads) extra.push({ ...q, face: 'mesh', p: q.p.map(([x, y, z]) => [.5 + (x - .5) * small, .25 + y * .75, .5 + (z - .5) * small]) });
    return { quads: [...quads.map(q => ({ ...q, mat: mats[q.mat] })), ...extra], join: form?.join || /glass$/.test(name), book: form?.book, opaque: full && !seeThrough, full: full || !!form?.solid, light: form?.light ?? LIGHT[name] ?? (/froglight/.test(name) ? 15 : /copper_lantern$/.test(name) ? 15 : /copper_bulb$/.test(name) && glow ? (/oxidized/.test(name) ? 4 : /weathered/.test(name) ? 8 : /exposed/.test(name) ? 12 : 15) : 0), ao: true };
  }
  async model({ geo, tex, turn }) { const g = await this.geometry(geo); if (!g) return []; const b = buildBones(g), m = boneMatrices(b), T = mul(trans(.5, 0, .5), mul(rotZYX(0, -turn, 0), scale(1 / 16, 1 / 16, 1 / 16))); return b.flatMap((k, i) => k.quads.map(q => ({ ...q, p: q.p.map(v => point(T, point(m[i], v))), n: dir(T, dir(m[i], q.n)), mat: '%' + tex, face: 'mesh' }))); }
  async biomeTint(map) { const t = await this.s.rgba(`textures/colormap/${map}`); if (!t) return [1, 1, 1]; const x = Math.floor(.2 * (t.w - 1)), y = Math.floor(.68 * (t.h - 1)), i = (y * t.w + x) * 4; return [0, 1, 2].map(k => t.data[i + k] / 255); }
  async material(tt, method, id, name) {
    if (!tt || !await this.s.rgba(tt.path)) { this.s.warn(tt ? `Textur fehlt: ${tt.path} (Block "${id}")` : `Textur-Kurzname "${name}" fehlt in terrain_texture.json (Block "${id}")`); return { tex: null, method: 'opaque', tint: [1, 1, 1], dim: true, ao: true }; }
    return { tex: tt.path, flip: tt.flip, method, mask: !!tt.overlay, tint: tt.tint ? hex(tt.tint) : [1, 1, 1], dim: true, ao: true };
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
    else if (gid === 'minecraft:geometry.cross') quads = cross('*');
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
      r.dim = m.face_dimming !== false; r.ao = m.ambient_occlusion !== false && m.ambient_occlusion !== 0; if (m.tint_method && m.tint_method !== 'none') { r.dye = { birch_foliage: 'birch', evergreen_foliage: 'evergreen', default_foliage: 'foliage', dry_foliage: 'dry_foliage', water: 'water' }[m.tint_method] || (/foliage/.test(m.tint_method) ? 'foliage' : 'grass'); r.tint = r.dye === 'water' ? hex('#44AFF5') : await this.biomeTint(r.dye); } mats[f] = r;
    }
    const le = c['minecraft:light_emission'];
    return { quads: quads.map(q => ({ ...q, mat: mats[q.mat] })), full, opaque: full && Object.values(mats).every(m => m.method === 'opaque'), light: typeof le === 'number' ? le : le?.emission || 0, ao: true };
  }
}
function pillar(quads, axis) { // log lying on its side: caps move, the bark turns by 90 degrees
  const caps = axis === 'x' ? { east: 'up', west: 'down' } : { south: 'up', north: 'down' }, turn = axis === 'x' ? ['north', 'south', 'up', 'down'] : ['east', 'west'];
  return quads.map(q => ({ ...q, mat: caps[q.mat] || 'side', uv: turn.includes(q.mat) ? [q.uv[3], q.uv[0], q.uv[1], q.uv[2]] : q.uv }));
}
