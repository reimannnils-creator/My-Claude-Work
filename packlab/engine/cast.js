// Mobs of a recorded take: every tick of their way comes from the game's server, the pose from their own animation files.
import { Entity } from './entity.js';
import { add, sub, mulS, mul, trans, scale, rotZYX, point, dir } from './mat.js';

const F = { ground: 1, water: 2, sneak: 4, sprint: 8, swim: 16, sleep: 32, climb: 64, fall: 128, target: 256 }, wrap = a => ((a + 180) % 360 + 360) % 360 - 180, lerp = (a, b, f) => a + (b - a) * f;
export const DYE = ['#F9FFFE', '#F9801D', '#C74EBD', '#3AB3DA', '#FED83D', '#80C71F', '#F38BAA', '#474F52', '#9D9D97', '#169C9C', '#8932B8', '#3C44AA', '#835432', '#5E7C16', '#B02E26', '#1D1D21'].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
// how the game holds things in third person: tools slanted, other pictures upright, blocks small and turned
const TOOL = /_(sword|axe|pickaxe|shovel|hoe|spear)$|^(stick|bone|blaze_rod|breeze_rod|mace|fishing_rod|carrot_on_a_stick|warped_fungus_on_a_stick|brush|flint_and_steel|shears)$/, turn3 = ([x, y, z]) => mul(rotZYX(x, 0, 0), mul(rotZYX(0, y, 0), rotZYX(0, 0, z)));
const HOLD = Object.fromEntries(Object.entries({ tool: [[0, 4, .5], [0, -90, 55], .85], flat: [[0, 3, 1], [0, 0, 0], .55], block: [[0, 2.5, 0], [75, 45, 0], .375] }).map(([k, [t, r, s]]) => [k, [scale(-1, -1, 1), trans(-5, 2, 0), rotZYX(-90, 0, 0), rotZYX(0, 180, 0), trans(1, 2, -10), trans(...t), turn3(r), scale(s, s, s), trans(-8, -8, -8), scale(16, 16, 16)].reduce(mul, trans(0, 24, 0))]));
const SILENT = /^minecraft:(area_effect_cloud|evocation_illager_fang_emitter|leash_knot|marker)$/;

export class Cast {
  constructor(stack, blocks, take, opt = {}) { this.s = stack; this.b = blocks; this.take = take; this.opt = opt; this.actors = []; this.cues = []; }
  async open() { for (const c of this.take.cast) { const a = new Actor(this, c); if (await a.open()) this.actors.push(a); } return this; }
  /** Everything visible at a time of the take, around the centre of the take: [{id, n, pos, yaw, roll, scale, parts, hurt, flash}]. */
  /** A mob by number or kind ("cow", "pack:name"); of several the one nearest to the centre. */
  find(w) { const L = this.actors; if (typeof w === 'number' || /^\d+$/.test(w)) return L.find(a => a.c.n === +w); const id = w.includes(':') ? w : 'minecraft:' + w, k = a => { const p = a.spot(a.from); return Math.hypot(p[0], p[2]); }; return L.filter(a => a.id === id || a.traits.name === w || a.c.name === w).sort((a, b) => k(a) - k(b))[0]; }
  async at(t) { const out = []; for (const a of this.actors) { if (a === this.hidden) continue; const x = await a.at(t); if (x) out.push(x); } return out; }
}
class Actor {
  constructor(cast, c) { this.cast = cast; this.c = c; this.id = c.type; this.short = c.type.replace('minecraft:', ''); this.from = c.from / 20; this.end = (c.from + c.track.length - 1) / 20; this.traits = {}; this.next = 0; this.ev = cast.take.events.filter(e => e.n === c.n); this.walk(); const die = this.ev.find(e => e.type === 'die'); this.died = die ? die.t / 20 : Infinity; const boom = this.ev.find(e => e.type === 'trigger' && /start_exploding|ignite|primed/.test(e.name || '')); this.fuse = boom ? boom.t / 20 : Infinity; }
  walk() { // limb swing and wing beat, tick by tick like the client does it
    const T = this.c.track, n = T.length, sw = this.swing = new Float32Array(n + 1), am = this.amount = new Float32Array(n + 1), fl = this.flap = new Float32Array(n + 1), fs = this.flapSpeed = new Float32Array(n + 1), sq = this.squish = new Float32Array(n + 1); let v = 0, p = 0, f = 0, g = 1, s = 0, q = 0, aim = 0;
    for (let k = 0; k < n; k++) { const a = T[Math.max(0, k - 1)], b = T[k], d = Math.hypot(b[0] - a[0], b[2] - a[2]); v += (Math.min(d > 4 ? 0 : d * 4, 1) - v) * .4; p += v; am[k] = v; sw[k] = p; const air = !(b[6] & (F.ground | F.water)); s = Math.min(1, Math.max(0, s + (air ? 4 : -1) * .3)); if (air && g < 1) g = 1; g *= .9; f += g * 2; fl[k] = f; fs[k] = s; const on = b[6] & F.ground, was = a[6] & F.ground; q += (aim - q) * .5; if (on && !was) aim = -.5; else if (!on && was) aim = 1; sq[k] = q; aim *= .6; } sq[n] = sq[n - 1]; am[n] = am[n - 1]; sw[n] = sw[n - 1]; fl[n] = fl[n - 1]; fs[n] = fs[n - 1];
  }
  async open() {
    const S = this.cast.s; if (SILENT.test(this.id)) return false; if (this.short === 'lightning_bolt') return true; if (this.short === 'item') return this.openItem();
    if (!S.cat.entity[this.id]) { S.warn(`Aufnahme: "${this.id}" hat keine Client-Datei und fehlt im Bild`); return false; } return this.reset();
  }
  async reset() { const o = this.o = { ...this.cast.opt, properties: {}, query: {}, state: 'idle', seed: 1 + this.c.n * 7919, drive: (q, t, dt, v) => this.drive(q, this.from + t, v), cue: (kind, e, t) => this.cast.cues.push({ t: +(this.from + t).toFixed(3), n: this.c.n, id: this.id, kind, effect: e.effect, locator: e.locator }) }; this.traits = {}; this.next = 0; this.apply(this.from, null); this.e = await Entity.create(this.cast.s, this.cast.b, this.id, o); return !!this.e; }
  async openItem() { // dropped things: a sprite one texel thick or a small block
    const { Items } = await import('./uiitems.js'), id = this.c.traits[0]?.[1]?.item; if (!id) return false; const B = this.cast, I = B.items ||= new Items(B.s), f = await I.flat(id); this.item = f ? { flat: f, path: await I.path(id) } : { quads: (await B.b.resolve(id, {})).quads }; if (f && !this.item.path) { const n = id.replace('minecraft:', ''), t = B.s.blocksJson['minecraft:' + n]?.textures, r = (await B.b.resolve(id, {})).quads.find(q => q.mat.tex); this.item.path = r?.mat.tex || B.s.terrainTexture(typeof t === 'string' ? t : t?.side)?.path; } return !!(this.item.path || this.item.quads?.length);
  }
  apply(t, q) { // traits that changed on the way: colour, age, equipment, own properties
    const L = this.c.traits; while (this.next < L.length && L[this.next][0] / 20 <= t + 1e-6) { const p = L[this.next++][1]; this.traits = p; Object.assign(this.o.properties, p.properties); const e = p.equipment || {}; this.o.held = e.mainhand; this.o.armor = ['head', 'chest', 'legs', 'feet'].map(k => e[k] ? { item: e[k] } : null); this.dirty = true; }
    if (this.dirty) { const p = this.traits, g = q || this.o.query; for (const k of ['variant', 'mark_variant', 'skin_id', 'health', 'max_health']) if (p[k] !== undefined) g[k] = p[k]; for (const k of ['is_baby', 'is_sheared', 'is_tamed', 'is_saddled', 'is_charged', 'is_chested', 'is_ignited', 'is_stunned', 'is_shaking', 'is_illager_captain']) g[k] = p[k] ? 1 : 0; g.is_powered = g.is_charged; g.is_on_fire = p.onfire ? 1 : 0; g.is_riding = p.riding !== undefined ? 1 : 0; if (q) this.dirty = false; }
  }
  row(t) { const T = this.c.track, x = Math.max(0, Math.min(T.length - 1, (t - this.from) * 20)), k = Math.floor(x), a = T[k], b = T[Math.min(T.length - 1, k + 1)], f = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 4 ? 0 : x - k, B = this.c.body, turn = (u, v) => wrap(u + wrap(v - u) * f); return { k, f, pos: [0, 1, 2].map(i => lerp(a[i], b[i], f)), v: [0, 1, 2].map(i => Math.abs(b[i] - a[i]) > 4 ? 0 : (b[i] - a[i]) * 20), body: B ? turn(B[k], B[Math.min(B.length - 1, k + 1)]) : turn(a[3], b[3]), head: turn(a[4], b[4]), pitch: lerp(a[5], b[5], f), flags: a[6], spin: B ? wrap(B[Math.min(B.length - 1, k + 1)] - B[k]) * 20 : 0 }; }
  /** The player as the camera needs it: eye, look, and how far the game's walking bob has come. */
  view(t) {
    const T = this.c.track, r = this.row(Math.min(Math.max(t, this.from), this.end)), k = r.k, n = Math.min(T.length - 1, k + 1); if (!this.gait) { // tick by tick like the client: distance, strength of the bob, height of the eyes, widening of the view while sprinting
      const G = this.gait = [], z = { way: 0, bob: 0, eye: 1.62, fov: 1 }; for (let i = 0; i < T.length; i++) { const a = T[Math.max(0, i - 1)], b = T[i], d = Math.hypot(b[0] - a[0], b[2] - a[2]), s = d > 4 ? 0 : d; z.way += s * .6; z.bob += ((b[6] & F.ground ? Math.min(.1, s) : 0) - z.bob) * .4; z.eye += ((b[6] & F.sneak ? 1.27 : 1.62) - z.eye) * .5; z.fov += ((b[6] & F.sprint ? 1.15 : 1) - z.fov) * .5; G.push({ ...z }); } }
    const a = this.gait[k], b = this.gait[n], g = i => lerp(a[i], b[i], r.f), feet = sub(r.pos, this.cast.take.center); return { feet, eye: add(feet, [0, g('eye'), 0]), yaw: r.head, pitch: r.pitch, way: g('way'), bob: g('bob'), fov: g('fov') };
  }
  /** Drives a second body of the same mob, e.g. the arm in first person. */
  driver() { const a = new Actor(this.cast, this.c); a.o = { properties: {}, query: {} }; return { traits: () => a.traits, drive: (q, t, v) => { a.drive(q, t, v); q.walk_distance = a.view(t).way; v.bob_animation = 1; } }; }
  spot(t) { const r = this.row(Math.min(Math.max(t, this.from), this.end)), c = this.cast.take.center; return sub(r.pos, c); }
  since(type, t) { let r = Infinity; for (const e of this.ev) if (e.type === type && e.t / 20 <= t) r = t - e.t / 20; return r; }
  drive(q, t, v) {
    this.apply(t, q); const r = this.row(t), g = Math.hypot(r.v[0], r.v[2]), fl = r.flags, on = b => fl & b ? 1 : 0, mix = A => lerp(A[r.k], A[Math.min(A.length - 1, r.k + 1)], r.f);
    q.ground_speed = g; q.modified_move_speed = mix(this.amount); q.modified_distance_moved = q.walk_distance = mix(this.swing); q.distance_moved = q.modified_distance_moved; q.vertical_speed = r.v[1]; q.is_moving = +(g > .05); q.is_on_ground = on(F.ground); q.is_in_water = on(F.water); q.is_in_water_or_rain = q.is_in_water; q.is_sneaking = on(F.sneak); q.is_sprinting = on(F.sprint); q.is_swimming = on(F.swim); q.is_sleeping = on(F.sleep); q.has_target = on(F.target); q.is_angry = q.has_target; q.is_jumping = +(!q.is_on_ground && r.v[1] > 0);
    q.head_x_rotation = q.target_x_rotation = r.pitch; q.head_y_rotation = q.target_y_rotation = wrap(r.head - r.body); q.body_y_rotation = r.body; q.body_x_rotation = r.pitch; q.yaw_speed = r.spin; q.wing_flap_position = mix(this.flap); q.wing_flap_speed = mix(this.flapSpeed); q.previous_squish_value = q.current_squish_value = mix(this.squish); v.wing_flap = (Math.sin(q.wing_flap_position) + 1) * q.wing_flap_speed; q.position = i => r.pos[i] ?? 0; q.position_delta = i => (r.v[i] ?? 0) / 20;
    const hurt = this.since('hurt', t); q.hurt_time = hurt < .5 ? 10 - hurt * 20 : 0; q.is_hurt = +(hurt < .5); q.invulnerable_ticks = 0; q.is_alive = +(t < this.died); if (this.short === 'player') { q.walk_distance = this.view(t).way; q.is_local_player = 1; } const hit = Math.min(this.since('attack', t), this.since('swing', t)); v.attack_time = hit < .3 ? hit / .3 : 0; v.attack_animation_tick = hit < .5 ? 10 - hit * 20 : 0; q.is_attacking = +(hit < .5); q.is_delayed_attacking = q.is_attacking;
    if (t >= this.fuse) { const s = Math.min(1, (t - this.fuse) / 1.5); q.swell_amount = s; q.swelling_dir = 1; q.is_ignited = 1; const b = Math.floor(s * 10) % 2 ? Math.min(1, Math.max(.5, s)) : 0; q.overlay_alpha = b; this.flash = b; } else this.flash = 0; const eye = this.cast.eye, c = this.cast.take.center; q.distance_from_camera = eye ? Math.hypot(r.pos[0] - c[0] - eye[0], r.pos[1] - c[1] - eye[1], r.pos[2] - c[2] - eye[2]) : 8;
  }
  async at(t) {
    const gone = this.died < Infinity ? this.died + 1 : this.end; if (t < this.from - 1e-6 || t > gone + 1e-6) return null; const o = this.cast.take.center, r = this.row(t), pos = sub(r.pos, o), base = { id: this.id, n: this.c.n, pos, yaw: wrap(r.body + 180), scale: this.traits.scale || 1, roll: 0 };
    if (this.short === 'lightning_bolt') return t > this.from + .5 ? null : { ...base, yaw: 0, parts: [{ quads: bolt(this.c.n * 31 + Math.floor((t - this.from) * 8)), glow: 'bolt', tex: null, method: 'blend', color: [.45, .45, .5, .3], unlit: true }] };
    if (this.item) { const a = (t - this.from) * 20, turn = a / 20 * 180 / Math.PI + this.c.n * 137, up = Math.sin(a / 10 + this.c.n) * .1 + .1; return { ...base, pos: add(pos, [0, up + (this.item.flat ? .125 : 0), 0]), yaw: turn, scale: 1, parts: await this.itemParts() }; }
    const e = this.e; if (t - this.from < e.t - 1e-6) { const keep = this.cast.cues; this.cast.cues = []; await this.reset(); this.cast.cues = keep; } this.e.advance(Math.max(t - this.from, 1 / 30), this.short === 'player' ? 1 / 60 : undefined); const parts = [...this.e.parts(), ...await this.inHand()], color = DYE[this.traits.color];
    for (const p of parts) if (p.method === 'mask_color' && !p.color) p.color = color ? (this.short === 'sheep' && this.traits.color ? color.map(v => v * .75 + .06) : color) : [1, 1, 1];
    const hurt = this.since('hurt', t), dead = t - this.died; if (dead > 0) base.roll = Math.min(1, Math.sqrt(dead * 20 / 20 * 1.6)) * 90; if (hurt < .5 || dead > 0) for (const p of parts) p.overlay = [1, 0, 0, .5]; else if (this.flash) for (const p of parts) p.overlay = [1, 1, 1, this.flash * .6]; return { ...base, parts };
  }
  async inHand() { // Mojang's own models for bows, shields and the like (attachables) are left out
    const id = this.o.held, S = this.cast.s, M = id && !S.cat.attachable[id] && this.e.hand(); if (!M) return []; if (this.grip?.id !== id) { const { Items } = await import('./uiitems.js'), { extrude } = await import('./scene.js'), I = this.cast.items ||= new Items(S), f = await I.flat(id), path = f && await I.path(id), n = id.replace('minecraft:', ''); let G = [];
      if (path) G = [{ quads: extrude(f.t).map(q => ({ ...q, p: q.p.map(p => [1 - p[0], p[1], .5 - p[2]]), n: [-q.n[0], q.n[1], -q.n[2]] })), tex: path, method: 'alpha_test_ss', color: f.tint || null, hold: HOLD[TOOL.test(n) ? 'tool' : 'flat'] }];
      else if (!f) { const by = new Map(); for (const q of (await this.cast.b.resolve(id, {})).quads) { const k = q.mat.tex + q.mat.method + q.mat.tint; (by.get(k) || by.set(k, { quads: [], tex: q.mat.tex, flip: q.mat.flip, method: q.mat.method, color: q.mat.tint, mask: q.mat.mask, hold: HOLD.block }).get(k)).quads.push(q); } G = [...by.values()]; } this.grip = { id, G }; }
    return this.grip.G.map(({ hold, ...g }) => { const m = mul(M, hold); return { ...g, quads: g.quads.map(q => ({ ...q, p: q.p.map(p => point(m, p)), n: dir(m, q.n) })) }; });
  }
  async itemParts() {
    if (this.item.parts) return this.item.parts; const I = this.item; if (I.path) { const t = await this.cast.s.rgba(I.path), { extrude } = await import('./scene.js'); return (I.parts = [{ quads: extrude(t).map(q => ({ ...q, p: q.p.map(p => [(p[0] - .5) * .5, p[1] * .5, p[2] * .5]) })), tex: I.path, method: 'alpha_test_ss', color: I.flat.tint || null }]); }
    const by = new Map(); for (const q of I.quads) { const k = q.mat.tex + q.mat.method + q.mat.tint; (by.get(k) || by.set(k, { quads: [], tex: q.mat.tex, flip: q.mat.flip, method: q.mat.method, color: q.mat.tint, mask: q.mat.mask }).get(k)).quads.push({ ...q, p: q.p.map(p => [(p[0] - .5) * .25, p[1] * .25, (p[2] - .5) * .25]) }); } return (I.parts = [...by.values()]);
  }
}
/** A bolt from 128 blocks up with its side branches, in the zigzag the game draws. */
export function bolt(seed) {
  let s = seed >>> 0 || 1; const rnd = n => { s = Math.imul(s ^ s >>> 15, 2246822507) + 0x9e3779b9 >>> 0; return (s >>> 8) % n; }, out = [], xs = [], zs = []; let x = 0, z = 0; for (let i = 7; i >= 0; i--) { xs[i] = x; zs[i] = z; x += rnd(11) - 5; z += rnd(11) - 5; }
  const s0 = seed >>> 0 || 1; for (let pass = 0; pass < 4; pass++) for (let br = 0; br < 3; br++) {
    if (!br) s = s0; let hi = br ? 7 - br : 7, lo = br ? hi - 2 : 0, a = xs[hi] - x, b = zs[hi] - z; for (let i = hi; i >= lo; i--) { const oa = a, ob = b; if (br) { a += rnd(31) - 15; b += rnd(31) - 15; } else { a += rnd(11) - 5; b += rnd(11) - 5; } let w0 = .1 + pass * .2, w1 = w0; if (!br) { w0 *= i * .1 + 1; w1 *= (i - 1) * .1 + 1; }
      const y0 = i * 16, y1 = y0 + 16, S = [[1, 1], [1, -1], [-1, -1], [-1, 1]], c = (x0, y, z0, w, [p, q]) => [x0 + p * w, y, z0 + q * w]; for (let k = 0; k < 4; k++) { const e = S[k], f = S[(k + 1) % 4], p = [c(a, y0, b, w0, e), c(a, y0, b, w0, f), c(oa, y1, ob, w1, f), c(oa, y1, ob, w1, e)]; out.push({ p, n: [0, 1, 0], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); } }
  }
  return out;
}
/** Model corner -> place beside the centre of the take. */
export function placer(d) { const a = d.yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = d.scale || 1, r = (d.roll || 0) * Math.PI / 180, C = Math.cos(r), Z = Math.sin(r), tilt = v => r ? [v[0] * C - v[1] * Z, v[0] * Z + v[1] * C, v[2]] : v, turn = v => { const w = tilt(v); return [w[0] * c - w[2] * s, w[1], w[0] * s + w[2] * c]; }; return { point: v => add(mulS(turn(v), k), d.pos), dir: turn }; }
