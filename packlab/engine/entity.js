// Client entities and attachables: Molang scripts, animations, controllers, render controllers.
import { buildBones, boneMatrices } from './geometry.js';
import { mul, trans, rotZYX, scale } from './mat.js';
import { compile, makeEnv, evaluate } from './molang.js';

const glob = (p, name) => new RegExp('^' + p.toLowerCase().split('*').map(x => x.replace(/[^\w]/g, '\\$&')).join('.*') + '$').test(name);
export const STATES = { // named situations for previews
  idle: {}, walk: { modified_move_speed: .7, ground_speed: 2, is_moving: 1 }, run: { modified_move_speed: 1, ground_speed: 5.6, is_moving: 1, is_sprinting: 1 },
  first_person: {}, attack: { is_attacking: 1, has_target: 1, is_delayed_attacking: 1 }, sit: { is_sitting: 1 }, sleep: { is_sleeping: 1 }, swim: { is_in_water: 1, is_swimming: 1, is_on_ground: 0, modified_move_speed: .5, is_moving: 1 }, fly: { is_on_ground: 0, is_moving: 1, modified_move_speed: .6, is_gliding: 1 }, hurt: { hurt_time: 5, is_hurt: 1 }, sneak: { is_sneaking: 1 }, baby: { is_baby: 1 },
};
const EYE = 1.62 * 16 / .9375; // eye height in the player's model
const ARMOR = ['leather', 'chainmail', 'iron', 'diamond', 'golden', 'elytra', 'turtle', 'netherite', 'copper']; // numbers of query.armor_texture_slot
function method(mat, set) {
  if (set?.has('Blending')) return 'blend'; if (set?.has('ALPHA_TEST')) return 'alpha_test'; const m = (mat || '').toLowerCase();
  if (/emissive_alpha/.test(m)) return 'emissive_alpha'; if (/emissive/.test(m)) return 'emissive'; if (/blend|ghost|translucent/.test(m)) return 'blend';
  if (/change_color|^(sheep|wolf)$/.test(m)) return 'mask_color'; if (/alphatest|nocull|multitexture/.test(m)) return 'alpha_test'; if (/^(allay|vex|slime_outer|sulfur_cube_outer|breeze_wind|.*_beam.*|.*_layer|.*_invisible)$/.test(m)) return 'blend';
  return /^(entity|entity_static|opaque.*)$/.test(m) ? 'opaque' : 'emissive_alpha'; // the game's own mob materials: only alpha 0 is a hole, low alpha glows (eyes of spiders and endermen)
}
const FLAT = [90, 0, 0], LYING = { 'geometry.cat': { body: FLAT, tail1: FLAT, tail2: FLAT }, 'geometry.ocelot.v1.8': { body: FLAT, tail1: FLAT, tail2: FLAT }, 'geometry.polarbear': { body: FLAT } }; // Mojang's published files of these three lost the resting tilt that the game has
const REST = { rot: [0, 0, 0], pos: [0, 0, 0] };
const triple = v => Array.isArray(v) ? (v.length === 1 ? [v[0], v[0], v[0]] : v) : [v, v, v];

// The lines of a script list form one program: a block may open in one line and close in the next.
function script(list, env) {
  if (!list?.length) return; const L = [].concat(list).map(x => String(x).trim()), all = L.map(x => /[;{}]$/.test(x) ? x : x + ';').join(' ');
  try { compile(all)(env); } catch { for (const x of L) evaluate(x, env); }
}
export class Entity {
  constructor(stack, blocks) { this.s = stack; this.b = blocks; }
  static async create(stack, blocks, id, opt = {}) {
    const kind = stack.cat.entity[id] ? 'entity' : 'attachable', doc = await stack.doc(kind, id);
    if (!doc) { stack.warn(`Entity "${id}" hat keine Client-Datei im Resource Pack`); return null; }
    const e = new Entity(stack, blocks), d = (doc['minecraft:client_entity'] || doc['minecraft:attachable']).description, sc = d.scripts || {};
    e.id = id; e.d = d; e.t = 0; e.opt = opt; e.pose = {}; e.clock = {}; e.ctrl = {}; e.meta = new Map();
    const state = opt.state && !STATES[opt.state] ? (stack.warn(`Unbekannter Zustand "${opt.state}"`), {}) : STATES[opt.state || 'idle'], props = opt.properties || {}, me = id === 'minecraft:player', fp = opt.state === 'first_person', set = opt.settings || {}, armor = i => opt.armor?.[i]?.item?.replace('minecraft:', ''), kindOf = i => armor(i) ? ARMOR.findIndex(k => armor(i).startsWith(k)) : -1;
    const bp = stack.cat.bp_entity[id] ? (await stack.doc('bp_entity', id))['minecraft:entity'] : null, defs = {};
    for (const [k, v] of Object.entries(bp?.description?.properties || {})) defs[k] = v.default ?? (v.type === 'enum' ? v.values?.[0] : v.range?.[0]) ?? 0;
    const has = (n, d = 0) => bp?.components?.['minecraft:' + n]?.value ?? d;
    const life = bp?.components?.['minecraft:health'], hp = [].concat(life?.max ?? life?.value?.range_max ?? life?.value ?? 20)[0], q = { is_on_ground: 1, is_alive: 1, health: hp, max_health: hp, is_moving: 0, modified_move_speed: 0, ground_speed: 0, variant: has('variant'), mark_variant: has('mark_variant'), skin_id: has('skin_id'), is_baby: 0, head_x_rotation: 0, head_y_rotation: 0, target_x_rotation: 0, target_y_rotation: 0, body_x_rotation: 0, body_y_rotation: 0, yaw_speed: 0, vertical_speed: 0, scale: 1, time_of_day: ((opt.time ?? 0) + .5) % 1, /* 0 = midnight, unlike the light files where 0 = noon */ is_in_ui: 0, camera_rotation: () => 0, position: () => 0, position_delta: () => 0, has_target: 0, is_sleeping: 0, is_sitting: 0, is_sneaking: 0, is_in_water: 0, is_swimming: 0, is_hurt: 0, hurt_time: 0, distance_from_camera: 4,
      property: n => { const v = props[n] ?? defs[n]; if (v === undefined) stack.warn(`${id}: q.property('${n}') ist im Behavior Pack nicht definiert`); return typeof v === 'boolean' ? +v : typeof v === 'string' && defs[n] === v ? evaluateProp(v, e.env) : v ?? 0; }, has_property: n => +(n in defs), any_animation_finished: () => +!!e.fin?.any, all_animations_finished: () => +!!e.fin?.all, is_item_name_any: () => 0, get_equipped_item_name: h => h && h !== 'main_hand' ? '' : (opt.held || '').replace('minecraft:', ''),
      is_pack_setting_enabled: n => +(set[n] === true), get_pack_setting: n => typeof set[n] === 'boolean' ? +set[n] : set[n] ?? 0, is_pack_setting_selected: (n, v) => +(set[n] === v), graphics_mode_is_any: (...m) => +m.includes(opt.mode === 'vv' ? 'deferred' : 'fancy'),
      armor_texture_slot: kindOf, armor_damage_slot: i => opt.armor?.[i]?.damage || 0, has_armor_slot: i => +!!armor(i), get_default_bone_pivot: (b, i) => Object.values(e.geos)[0]?.bones.find(x => x.key === String(b).toLowerCase())?.pivot?.[i] * (i ? 1 : -1) || 0, is_local_player: +me, is_spectator: 0, has_any_family: () => 0, ...state, ...(fp ? { camera_rotation: i => opt.view?.[i ? 1 : 0] ?? 0 } : {}), ...(opt.query || {}) };
    e.env = makeEnv(q, opt.seed || 1); Object.assign(e.env.variable, { attack_time: opt.state === 'attack' ? 0 : 0, is_first_person: +fp, player_arm_height: 1, short_arm_offset_right: 0, short_arm_offset_left: 0, gliding_speed_value: 1, swim_amount: +(opt.state === 'swim') });
    e.anims = {}; for (const [k, v] of Object.entries(d.animations || {})) e.anims[k.toLowerCase()] = v;
    for (const c of Array.isArray(d.animation_controllers) ? d.animation_controllers : []) for (const [k, v] of Object.entries(typeof c === 'string' ? { [c]: c } : c)) { e.anims[k.toLowerCase()] ??= v; (e.ctls ||= []).push(v); if (!sc.animate) (e.autoCtl ||= []).push(v); } // an animation may have the same short name
    e.animate = opt.animation ? [].concat(opt.animation) : sc.animate || e.autoCtl || [];
    for (const v of [...Object.values(e.anims), ...(e.ctls || [])]) await e.load(v);
    if (opt.animation) for (const a of e.animate) if (!e.anims[a.toLowerCase()] && !await e.load(a)) stack.warn(`${id}: Animation "${a}" gibt es nicht`);
    e.geos = {}; for (const [k, v] of Object.entries(d.geometry || {})) { const g = await blocks.geometry(v), lost = stack.cat.geometry[v]?.[0] === 0 && LYING[v]; if (lost) for (const b of g.bones) if (lost[b.name] && !b.rotation) b.bind_pose_rotation ??= lost[b.name]; if (g) e.geos['geometry.' + k.toLowerCase()] = { g, bones: buildBones(g, m => stack.warn(`${v}: ${m}`)) }; else stack.absent('Geometrie', v, id); }
    e.rest = {}; for (const { g } of Object.values(e.geos)) { const by = new Map(g.bones.map(b => [(b.name || '').toLowerCase(), b])); for (const [k, b] of by) { const pv = b.pivot || [0, 0, 0], up = by.get((b.parent || '').toLowerCase())?.pivot || (b.parent ? [0, 0, 0] : [0, 24, 0]); e.rest[k] ||= { rot: b.rotation || [0, 0, 0], pos: pv.map((v, i) => v - up[i]) }; } } // what `this` stands for before any animation
    e.tex = {}; for (const [k, v] of Object.entries(d.textures || {})) { e.tex['texture.' + k.toLowerCase()] = v; if (!await stack.rgba(v)) stack.warn(`Textur fehlt: ${v} (Entity "${id}")`); }
    e.mats = {}; for (const [k, v] of Object.entries(d.materials || {})) { const m = await stack.material(v); e.mats['material.' + k.toLowerCase()] = { name: m.base, set: m.set, method: method(m.base, m.set), noDepth: m.set.has('DisableDepthTest') }; if (m.own && opt.mode === 'vv') stack.warn(`${id}: Eigene Materialien (${v}) können mit Vibrant Visuals im Spiel anders aussehen oder fehlen`); }
    e.rcs = []; for (const r of d.render_controllers || []) { const [rid, cond] = typeof r === 'string' ? [r, 1] : Object.entries(r)[0], j = (await stack.doc('render_controller', rid))?.render_controllers?.[rid]; if (j) e.rcs.push([j, cond]); else { stack.absent('Render-Controller', rid, id); if (stack.cat.inside?.[rid] !== undefined) e.rcs.push([{ geometry: 'Geometry.default', materials: [{ '*': 'Material.default' }], textures: ['Texture.default'] }, cond]); } }
    script(sc.initialize, e.env);
    if (opt.properties) Object.assign(e.env.variable, opt.variables);
    return e;
  }
  async load(id) {
    if (this.meta.has(id)) return this.meta.get(id);
    const k = this.s.cat.animation[id] ? 'animation' : 'animation_controller', a = (await this.s.doc(k, id))?.[k + 's']?.[id];
    if (!a) { this.s.absent('Animation', id, this.id); return null; }
    const m = { kind: k, a, id }; this.meta.set(id, m);
    if (k === 'animation') {
      m.bones = Object.entries(a.bones || {}).map(([b, c]) => [b.toLowerCase(), Object.fromEntries(['rotation', 'position', 'scale'].filter(x => c[x] !== undefined).map(x => [x, channel(c[x])]))]);
      const ends = m.bones.flatMap(([, c]) => Object.values(c).flatMap(x => x.keys ? x.keys.map(q => q.t) : [])); m.len = a.animation_length ?? Math.max(0, ...ends);
    }
    return m;
  }
  /** Advances in fixed steps so the result only depends on the target time. */
  advance(to, step = 1 / 30) { if (to < this.t) return; do { const dt = Math.min(step, to - this.t); this.t += dt; this.tick(dt); } while (this.t < to - 1e-6); }
  tick(dt) {
    const q = this.env.query, t = this.t; q.life_time = t; q.anim_time = t; q.delta_time = dt; q.time_stamp = t * 20; q.modified_distance_moved = t * (q.ground_speed || 0); q.walk_distance = q.modified_distance_moved; q.frame_alpha = 0; this.opt.drive?.(q, t, dt, this.env.variable);
    if (this.opt.state === 'attack') this.env.variable.attack_time = (t * 2.5) % 1;
    this.env.temp = {}; script(this.d.scripts?.pre_animation, this.env);
    this.pose = {}; this.play(this.animate, 1, 'root', dt);
    for (const x of this.env.errors) this.s.warn(`${this.id}: ${x}`); for (const x of this.env.missing) this.s.warn(`${this.id}: ${x} wird in der Vorschau als 0 gerechnet`);
  }
  play(list, weight, path, dt, start = 0) {
    const fin = [];
    for (const x of list) {
      const [n, expr] = typeof x === 'string' ? [x, 1] : Object.entries(x)[0], w = weight * +evaluate(expr, this.env), m = this.meta.get(this.anims[n.toLowerCase()] || n);
      if (!m || !w) { if (m?.kind === 'animation') delete this.clock[path + '/' + n]; continue; }
      if (m.kind === 'animation') fin.push(this.sample(m, w, path + '/' + n, dt)); else this.controller(m, w, path + '/' + n, dt);
    }
    return { any: fin.some(Boolean), all: fin.length > 0 && fin.every(Boolean) };
  }
  controller(m, w, path, dt) {
    const S = m.a.states || {}, c = this.ctrl[path] ||= { s: m.a.initial_state || (S.default ? 'default' : Object.keys(S)[0]), t: 0, from: null, fresh: true }, env = this.env;
    if (c.fresh) { c.fresh = false; for (const x of S[c.s]?.on_entry || []) if (!/^[/@]/.test(x)) evaluate(x, env); }
    const st = S[c.s]; if (!st) return; c.t += dt; this.fin = c.fin;
    for (const tr of st.transitions || []) { const [to, cond] = Object.entries(tr)[0]; if (evaluate(cond, env) && S[to]) {
      for (const x of st.on_exit || []) if (!/^[/@]/.test(x)) evaluate(x, env);
      c.from = c.s; c.blend = typeof st.blend_transition === 'number' ? st.blend_transition : 0; c.s = to; c.t = 0; c.n = (c.n || 0) + 1; if (this.opt.cue) { for (const e of S[to].sound_effects || []) this.opt.cue('sound', e, this.t); for (const e of S[to].particle_effects || []) this.opt.cue('particle', e, this.t); } for (const x of S[to].on_entry || []) if (!/^[/@]/.test(x)) evaluate(x, env); break; } }
    const cur = S[c.s]; for (const [v, d] of Object.entries(cur.variables || {})) { let x = +evaluate(d.input ?? 0, env); if (d.remap_curve) { const k = Object.entries(d.remap_curve).map(([a, b]) => [+a, b]).sort((a, b) => a[0] - b[0]); x = lerpKeys(k, x); } env.variable[v.toLowerCase()] = x; }
    const f = c.from && c.t < c.blend ? c.t / c.blend : 1;
    if (f < 1) this.play(S[c.from].animations || [], w * (1 - f), `${path}#${c.from}${c.n - 1}`, dt);
    c.fin = this.play(cur.animations || [], w * f, `${path}#${c.s}${c.n || 0}`, dt); this.fin = null;
  }
  sample(m, w, key, dt) {
    const a = m.a, env = this.env, c = this.clock[key] ||= { t: 0, n: false }; if (a.anim_time_update !== undefined) { env.query.anim_time = c.t; c.t = +evaluate(a.anim_time_update, env); } else if (c.n) c.t += dt; c.n = true;
    let t = c.t, done = m.len > 0 && t >= m.len; if (m.len > 0) { if (a.loop === true) t %= m.len; else if (t > m.len) { if (a.loop === 'hold_on_last_frame') t = m.len; else return true; } }
    if (this.opt.cue && w > .01) { const was = c.p ?? -1; c.p = t; for (const [kind, l] of [['sound', a.sound_effects], ['particle', a.particle_effects]]) for (const [k, v] of Object.entries(l || {})) { const x = +k; if (was <= t ? x > was && x <= t : x > was || x <= t) for (const e of [].concat(v)) this.opt.cue(kind, e, this.t); } }
    const old = env.query.anim_time; env.query.anim_time = t; if (a.blend_weight !== undefined) w *= +evaluate(a.blend_weight, env);
    for (const [b, ch] of m.bones) {
      let p = this.pose[b]; if (!p || a.override_previous_animation) p = this.pose[b] = { rot: [0, 0, 0], pos: [0, 0, 0], scale: [1, 1, 1] };
      const rest = this.rest[b] || REST; if (ch.rotation) { const v = this.at(ch.rotation, t, p.rot.map((x, i) => x + rest.rot[i])); p.rot = p.rot.map((x, i) => x + v[i] * w); }
      if (ch.position) { const v = this.at(ch.position, t, p.pos.map((x, i) => x + rest.pos[i])); p.pos = p.pos.map((x, i) => x + v[i] * w); }
      if (ch.scale) { const v = this.at(ch.scale, t, p.scale); p.scale = p.scale.map((x, i) => x * (1 + (v[i] - 1) * w)); }
    }
    env.query.anim_time = old; return done;
  }
  vec(fs, self) { return fs.map((f, i) => { this.env.self = self[i]; let v = 0; try { v = +f(this.env); } catch (x) { this.env.errors.add(x.message); } this.env.self = 0; return Number.isFinite(v) ? v : 0; }); }
  at(c, t, self) {
    if (c.f) return this.vec(c.f, self);
    const k = c.keys; let i = 0; while (i < k.length && k[i].t <= t) i++;
    if (!i) return this.vec(k[0].pre, self); if (i === k.length) return this.vec(k[i - 1].post, self);
    const A = k[i - 1], B = k[i], f = (t - A.t) / (B.t - A.t), a = this.vec(A.post, self); if (A.mode === 'step') return a; const b = this.vec(B.pre, self);
    if (A.mode === 'catmullrom' || B.mode === 'catmullrom') { const p = i > 1 ? this.vec(k[i - 2].post, self) : a, n = i + 1 < k.length ? this.vec(k[i + 1].pre, self) : b; return a.map((_, j) => cr(p[j], a[j], b[j], n[j], f)); }
    return a.map((v, j) => v + (b[j] - v) * f);
  }
  /** Draw parts for the current time: [{quads:[{p,n,uv}], tex, method, color, overlay, uvAnim}] in blocks, front = -Z. */
  /** First person: the arms hang on the view, whatever its tilt; bones of a pack outside the body stay with the model. */
  follow(bones, ms) {
    const p = this.opt.state === 'first_person' && this.opt.view?.[0]; if (!p) return ms; const by = new Map(bones.map(b => [b.key, b])), T = mul(mul(trans(0, EYE, 0), rotZYX(p, 0, 0)), trans(0, -EYE, 0));
    return ms.map((m, i) => { for (let b = bones[i], n = 0; b && n < 64; b = by.get(b.parent), n++) if (b.key === 'body') return mul(T, m); return m; });
  }
  /** Where the thing in the right hand sits: model pixels -> blocks; null for a body without a hand. */
  hand() {
    const G = this.geos['geometry.default'] || Object.values(this.geos)[0], i = G ? G.bones.findIndex(b => b.key === 'rightitem') : -1; if (i < 0) return null; const sc = this.d.scripts || {}, S = +evaluate(sc.scale ?? 1, this.env), k = n => S * +evaluate(sc['scale' + n] ?? sc['scale' + n.toUpperCase()] ?? 1, this.env) / 16;
    return mul(scale(k('x'), k('y'), k('z')), boneMatrices(G.bones, this.pose)[i]);
  }
  parts() {
    const out = [], env = this.env, sc = this.d.scripts || {}, S = +evaluate(sc.scale ?? 1, env), sx = S * +evaluate(sc.scalex ?? sc.scaleX ?? 1, env), sy = S * +evaluate(sc.scaley ?? sc.scaleY ?? 1, env), sz = S * +evaluate(sc.scalez ?? sc.scaleZ ?? 1, env);
    for (const [rc, cond] of this.rcs) {
      if (!evaluate(cond, env)) continue;
      env.arrays = {}; for (const k of ['textures', 'geometries', 'materials']) for (const [n, v] of Object.entries(rc.arrays?.[k] || {})) env.arrays[n.toLowerCase()] = v;
      const gk = String(evaluate(rc.geometry || 'Geometry.default', env)).toLowerCase(), G = this.geos[gk]; if (!G) continue;
      const tk = String(evaluate(rc.textures?.[0] ?? 'Texture.default', env)).toLowerCase(), tex = this.tex[tk]; if (!tex) this.s.warn(`${this.id}: ${tk} ist nicht definiert`);
      const more = (rc.textures || []).slice(1).map(x => this.tex[String(evaluate(x, env)).toLowerCase()]).filter(Boolean);
      const ms = this.follow(G.bones, boneMatrices(G.bones, this.pose)), groups = new Map(), col = (o, own) => { if (!o) return null; env.self = own; const c = ['r', 'g', 'b', 'a'].map(k => +evaluate(o[k] ?? (k === 'a' ? 0 : 1), env)); env.self = 0; return c; };
      G.bones.forEach((b, i) => {
        let vis = true; for (const pv of rc.part_visibility || []) for (const [p, x] of Object.entries(pv)) if (glob(p, b.key)) vis = !!evaluate(x, env); if (!vis || !b.quads.length) return;
        let mk = 'material.default'; for (const mm of rc.materials || []) for (const [p, x] of Object.entries(mm)) if (glob(p, b.key)) mk = String(evaluate(x, env)).toLowerCase();
        const M = ms[i], l = groups.get(mk) || groups.set(mk, []).get(mk);
        for (const q of b.quads) l.push({ p: q.p.map(v => [0, 1, 2].map(r => (M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]) / 16 * [sx, sy, sz][r])), n: nrm([0, 1, 2].map(r => M[r] * q.n[0] + M[4 + r] * q.n[1] + M[8 + r] * q.n[2])), uv: q.uv });
      });
      const ua = rc.uv_anim && { offset: rc.uv_anim.offset.map(x => +evaluate(x, env)), scale: rc.uv_anim.scale.map(x => +evaluate(x, env)) };
      for (const [mk, quads] of groups) {
        const M = this.mats[mk], how = !more.length || !tex || /enchant|glint|xp_bottle/.test(M?.name) ? '' : /masked/.test(M?.name) || M?.set.has('MASKED_MULTITEXTURE') ? 'masked:' : /^(horse|llama|tropicalfish)|multitexture/.test(M?.name) || M?.set.has('USE_MULTITEXTURE') ? 'layers:' : '', paint = how && /leather/.test(M.name);
        const dye = paint && col(rc.color, 1); out.push({ quads, tex: how ? how + [tex, ...more].join('|') + (dye ? '#' + dye.slice(0, 3).map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('') : '') : tex || null, method: this.mats[mk]?.method || method(''), noDepth: this.mats[mk]?.noDepth, unlit: !!rc.ignore_lighting, color: paint ? [1, 1, 1] : col(rc.color, 1), overlay: col(rc.overlay_color, 0), uvAnim: ua }); }
    }
    return out;
  }
}
const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const cr = (p, a, b, n, t) => .5 * (2 * a + (b - p) * t + (2 * p - 5 * a + 4 * b - n) * t * t + (3 * a - p - 3 * b + n) * t * t * t);
export const lerpKeys = (k, x) => { if (x <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (x <= k[i][0]) { const [a, A] = k[i - 1], [b, B] = k[i]; return A + (B - A) * (x - a) / (b - a || 1); } return k[k.length - 1][1]; };
const evaluateProp = (v, env) => /[.()]/.test(v) ? evaluate(v, env) : v;
function safe(x) { try { return compile(x); } catch (e) { return env => { env.errors.add(`${e.message} in: ${x}`); return 0; }; } }
function channel(c) {
  if (Array.isArray(c) && c.length && c.every(x => x && typeof x === 'object' && !Array.isArray(x))) { const f = ['x', 'y', 'z'].map(k => c.filter(x => k in x).map(x => safe(x[k]))); return { f: f.map(l => e => l.reduce((s, g) => s + +g(e), 0)) }; } // turns one after the other, axis by axis
  if (typeof c !== 'object' || Array.isArray(c)) return { f: triple(c).map(safe) };
  if (c.vector) return { f: triple(c.vector).map(safe) };
  const keys = Object.entries(c).filter(([k]) => !isNaN(parseFloat(k))).map(([k, v]) => { const o = v !== null && typeof v === 'object' && !Array.isArray(v); const post = triple(o ? v.post?.vector ?? v.post ?? v.vector ?? v.pre : v), pre = triple(o ? v.pre?.vector ?? v.pre ?? v.post ?? v.vector : v); return { t: parseFloat(k), pre: pre.map(safe), post: post.map(safe), mode: o ? v.lerp_mode || 'linear' : 'linear' }; }).sort((a, b) => a.t - b.t);
  return keys.length ? { keys } : { f: [0, 0, 0].map(safe) };
}
