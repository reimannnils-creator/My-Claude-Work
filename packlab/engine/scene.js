// Scene description (JSON) -> meshes; camera paths; one deterministic frame per time value.
import { Stack, hex } from './stack.js';
import { meadow } from './uidata.js';
import { Blocks } from './blocks.js';
import { settle, shape, sway } from './shapes.js';
import { tableBook } from './models.js';
import { Entity, lerpKeys } from './entity.js';
import { readStructure } from './structure.js';
import { blend, cavern, environment, fogOf, globals, murk } from './vv.js';
import { falling } from './weather.js';
import { cameraAt, dayAt, sight } from './camera.js';
import { Terrain, dyes, meshes, unpack } from './terrain.js';
import { Far } from './far.js';
import { Cast, placer } from './cast.js';
import { Renderer } from './gl.js';
import { cells } from './cull.js';
import { invert } from './vvgl.js';
import { sub, add, mulS, len, norm, cross, mul, trans, scale, rotZYX, point, dir } from './mat.js';

const SHADE = n => { const a = n.map(Math.abs); return a[1] >= a[0] && a[1] >= a[2] ? (n[1] > 0 ? 1 : .5) : a[2] >= a[0] ? .8 : .6; }; // classic face shades
const N6 = { up: [0, 1, 0], down: [0, -1, 0], north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0] };
function push(out, q, color, light, shade) { // quad -> 2 triangles; aC.a carries shade * ambient occlusion
  const v = q.p.map((p, i) => [...p, ...q.n, ...q.uv[i], color[0], color[1], color[2], shade[i], light[i][0], light[i][1]]); const o = shade[0] + shade[2] < shade[1] + shade[3] ? [3, 2, 1, 3, 1, 0] : [2, 1, 0, 3, 2, 0]; for (const i of o) out.push(...v[i]);
}
export function extrude(t) { // sprite -> solid one texel thick, unit square, picture's left edge at x = 1
  const W = t.w, H = Math.min(t.h, t.w), a = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : t.data[(y * t.w + x) * 4 + 3], q = [], d = 1 / 32, s = 1 / W, uv = (x, y) => [(x + .5) / W, (y + .5) / t.h];
  q.push({ p: [[1, 1, -d], [0, 1, -d], [0, 0, -d], [1, 0, -d]], n: [0, 0, -1], uv: [[0, 0], [1, 0], [1, H / t.h], [0, H / t.h]] }, { p: [[0, 1, d], [1, 1, d], [1, 0, d], [0, 0, d]], n: [0, 0, 1], uv: [[1, 0], [0, 0], [0, H / t.h], [1, H / t.h]] });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a(x, y) > 127) { const l = 1 - (x + 1) * s, r = 1 - x * s, T = 1 - y * s, b = T - s, c = Array(4).fill(uv(x, y)); if (a(x, y - 1) < 128) q.push({ p: [[l, T, -d], [r, T, -d], [r, T, d], [l, T, d]], n: [0, 1, 0], uv: c }); if (a(x, y + 1) < 128) q.push({ p: [[l, b, d], [r, b, d], [r, b, -d], [l, b, -d]], n: [0, -1, 0], uv: c }); if (a(x - 1, y) < 128) q.push({ p: [[r, T, d], [r, T, -d], [r, b, -d], [r, b, d]], n: [1, 0, 0], uv: c }); if (a(x + 1, y) < 128) q.push({ p: [[l, T, -d], [l, T, d], [l, b, d], [l, b, -d]], n: [-1, 0, 0], uv: c }); }
  return q;
}
export class World { // blocks on an integer grid, with light flood fill
  constructor() { this.m = new Map(); }
  k(x, y, z) { return `${x},${y},${z}`; } set(x, y, z, r) { const k = this.k(x, y, z); (this.m.get(k) || this.m.set(k, []).get(k)).push(r); }
  opaque(x, y, z) { return !!this.m.get(this.k(x, y, z))?.some(r => r.opaque); }
  light(lo, hi) {
    const pad = 2, a = lo.map(v => v - pad), s = hi.map((v, i) => v + pad - a[i] + 1), id = (x, y, z) => (x - a[0]) + s[0] * ((y - a[1]) + s[1] * (z - a[2])), inside = (x, y, z) => x >= a[0] && y >= a[1] && z >= a[2] && x < a[0] + s[0] && y < a[1] + s[1] && z < a[2] + s[2];
    const n = s[0] * s[1] * s[2]; if (n > 6e6) return { b: () => 0, s: () => 15 }; const B = new Uint8Array(n), S = new Uint8Array(n), D = Object.values(N6);
    const fill = (L, q) => { for (let i = 0; i < q.length; i++) { const [x, y, z] = q[i], l = L[id(x, y, z)]; if (l < 2) continue; for (const d of D) { const p = [x + d[0], y + d[1], z + d[2]]; if (inside(...p) && !this.opaque(...p) && L[id(...p)] < l - 1) { L[id(...p)] = l - 1; q.push(p); } } } };
    const qb = [], qs = []; for (const [k, r] of this.m) { const l = Math.max(...r.map(v => v.light || 0)); if (l) { const p = k.split(',').map(Number); B[id(...p)] = l; qb.push(p); } }
    for (let x = a[0]; x < a[0] + s[0]; x++) for (let z = a[2]; z < a[2] + s[2]; z++) for (let y = a[1] + s[1] - 1; y >= a[1] && !this.opaque(x, y, z); y--) { S[id(x, y, z)] = 15; qs.push([x, y, z]); }
    fill(B, qb); fill(S, qs); return { b: (x, y, z) => inside(x, y, z) ? B[id(x, y, z)] : 0, s: (x, y, z) => inside(x, y, z) ? S[id(x, y, z)] : 15 };
  }
}
export class Scene {
  constructor(canvas) { this.canvas = canvas; this.r = new Renderer(canvas); }
  async open(base) { this.stack = await new Stack(base).init(); this.blocks = new Blocks(this.stack); this.r.textures.clear(); this.r.mats?.clear(); this.globals = await globals(this.stack); this.r.fallback = this.globals.fallback; this.cubeOf = undefined; return this; }
  async build(spec) {
    if (spec.meadow) spec = { ...meadow(spec.meadow), ...spec };
    if (spec.camera?.player === 'first' && spec.first_person === undefined) spec = { ...spec, first_person: true };
    if (spec.first_person && spec.camera && !spec.freeCamera) spec = { sky: true, ground: false, ...spec, objects: [...(spec.objects || []), { entity: 'minecraft:player', state: 'first_person', pos: [0, 0, 0], view: [0, 0], eye: true }] }; // walks with the camera
    else if (spec.first_person) { // the player's own view: arm, held things and everything a pack draws in front of the eye
      const c = spec.freeCamera || { pos: [.5, 1.62, .5], at: [.5, 1.62, 4.5] }, d = sub(c.at, c.pos), deg = 180 / Math.PI;
      spec = { sky: true, ground: false, ...spec, freeCamera: { ...c, fov: spec.fov || (spec.flying ? 72.6 : 66), handFov: 70 }, objects: [...(spec.objects || []), { entity: 'minecraft:player', state: 'first_person', pos: [c.pos[0], c.pos[1] - 1.62, c.pos[2]], yaw: Math.atan2(-d[0], d[2]) * deg, view: [Math.atan2(-d[1], Math.hypot(d[0], d[2])) * deg, Math.atan2(-d[0], d[2]) * deg] }] }; // measured: docs/groessen.md
    }
    for (const m of [...(this.static || []), ...(this.dynamic || [])]) this.r.free(m); this.spec = spec; this.static = []; this.dynamic = []; this.ents = []; this.cast = this.place = this.fog = this.arm = null; this.land?.free(); this.land = null; if (spec.take) return this.buildTake(spec); const w = this.world = new World(), put = [], S = this.stack;
    const cells = new Map(), all = await gather(S, spec); for (const c of all.cells) { const { id, name, st, p } = c; cells.set(w.k(...p) + (cells.has(w.k(...p)) ? '+' : ''), { ...c, full: name.includes(':') ? S.own('block').includes(id) : !shape(name, st) || /shulker_box$/.test(name) }); } for (const o of all.rest) o.entity ? await this.addEntity(o) : await this.addItem(o);
    // the engine works out corners, connections and door halves from the neighbours; "states" of a single block stay as given
    for (const { id, name, st, p, nbt } of cells.values()) { const at = (x, y, z) => cells.get(w.k(p[0] + x, p[1] + y, p[2] + z)), alone = !Object.values(N6).some(d => at(...d)), wet = /^(flowing_)?(water|lava)$/.exec(name)?.[2]; let r = await this.blocks.resolve(id, alone ? st : settle(name, st, at), nbt); if (wet && at(0, 1, 0)?.name.endsWith(wet)) r = { ...r, quads: r.quads.map(q => ({ ...q, p: q.p.map(v => v[1] > 0 ? [v[0], 1, v[2]] : v) })) }; if (r.book) this.ents.push({ book: nbt?.open ?? 1, o: { pos: p }, lo: p, hi: add(p, [1, 1, 1]) }); if (r.quads.length || r.light) w.set(...p, r); const o = !alone && r.quads.length && sway(name, ...p); if (r.quads.length) put.push([p, o ? { ...r, quads: r.quads.map(q => ({ ...q, p: q.p.map(v => add(v, o)) })) } : r]); }
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], grow = q => q.forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
    for (const [p] of put) { grow(p); grow(p.map(v => v + 1)); } const L = this.lights = put.length ? w.light(lo.map(Math.floor), hi.map(Math.ceil)) : { b: () => 0, s: () => 15 }, groups = new Map();
    for (const [p, r] of put) for (const q of r.quads) {
      const n = N6[q.face]; let shade = q.mat.dim ? SHADE(spec.icon ? [q.n[2], q.n[1], q.n[0]] : q.n) : 1, sh = [shade, shade, shade, shade], c = n ? add(p, n) : p, outer = n && q.p.every(v => { const i = n.findIndex(Boolean); return Math.abs(v[i] - (n[i] > 0 ? 1 : 0)) < 1e-4; });
      if (outer) { if (w.opaque(...c)) continue; const same = w.m.get(w.k(...c)); if ((q.mat.method === 'blend' || r.join) && same?.some(x => x.quads.some(y => y.mat.tex === q.mat.tex))) continue; } else c = p;
      let li = q.p.map(() => [Math.max(L.b(...c), r.light) / 15, L.s(...c) / 15]);
      if (outer && q.mat.ao && r.ao && !r.light) { const i = n.findIndex(Boolean), [j, k] = [0, 1, 2].filter(v => v !== i); sh = q.p.map((v, z) => { const e = [0, 0, 0], f = [0, 0, 0]; e[j] = v[j] > .5 ? 1 : -1; f[k] = v[k] > .5 ? 1 : -1; const a = w.opaque(...add(c, e)), b = w.opaque(...add(c, f)), d = a && b || w.opaque(...add(add(c, e), f)); const cells = [c, add(c, e), add(c, f), add(add(c, e), f)].filter((x, y) => !y || !w.opaque(...x)); li[z] = [Math.max(...cells.map(x => L.b(...x))) / 15, cells.reduce((s, x) => s + L.s(...x), 0) / cells.length / 15]; return shade * (1 - .2 * (a + b + d)); }); }
      const mat = await this.r.material(S, q.mat), key = mat.key + (q.two ? '2' : '') + (mat.method === 4 ? p : ''), g = groups.get(key) || groups.set(key, { mat, two: q.two, v: [], center: add(p, [.5, .5, .5]) }).get(key); push(g.v, { ...q, p: q.p.map(v => add(v, p)) }, q.mat.tint, li, sh);
    }
    for (const g of groups.values()) this.static.push(this.r.mesh(new Float32Array(g.v), g.mat, { two: g.two, center: g.center }));
    const frame = () => { this.lo = lo; this.hi = hi; this.center = mulS(add(lo, hi), .5); this.radius = Math.max(.6, len(sub(hi, lo)) / 2); }; if (lo[0] <= hi[0]) frame(); else { this.center = [0, .5, 0]; this.radius = 1; }
    this.wetAt = (x, y, z) => /^minecraft:(flowing_)?water$/.test(cells.get(w.k(x, y, z))?.id || ''); if (spec.mode === 'vv') this.lamp([...w.m].flatMap(([k, r]) => r.filter(x => x.light > 1).map(x => ({ p: k.split(',').map(v => +v + .5), level: x.light, id: cells.get(k)?.id })))); await this.updateEntities(0); for (const e of this.ents) if (e.book === undefined && e.o.state !== 'first_person') { grow(e.lo); grow(e.hi); }
    if (lo[0] > hi[0]) { grow([0, 0, 0]); grow([1, 1, 1]); } frame(); if (this.ents.some(e => e.book !== undefined)) await this.updateEntities(0);
    if (spec.ground !== false) { const y = lo[1] - .002, R = this.radius * 5 + 4, c = this.center, mat = { key: 'ground', method: 0, tex: this.r.upload(groundTex()), mersC: [0, 0, .95, 0], nk: 0 }, v = [], P = [[c[0] - R, y, c[2] - R], [c[0] + R, y, c[2] - R], [c[0] + R, y, c[2] + R], [c[0] - R, y, c[2] + R]].map(p => [Math.round(p[0]), y, Math.round(p[2])]); push(v, { p: P, n: [0, 1, 0], uv: P.map(p => [p[0], p[2]]) }, [1, 1, 1], P.map(() => [0, 1]), [1, 1, 1, 1]); this.static.push(this.r.mesh(new Float32Array(v), mat, { two: true, noShadow: true })); }
    if (spec.first_person && spec.held && spec.freeCamera) await this.addHand(spec.held);
    this.t = 0; this.biome = spec.biome; await this.daytime(0); return this;
  }
  /** A recorded world with its mobs; places count from the centre of the take, which stands on the ground. */
  async buildTake(spec) {
    const { terrain, cast, place, rim } = this.place = await stage(this.stack, this.blocks, spec, this.options({})); this.cast = cast; Object.assign(this.place, { warn: m => this.stack.warn(m) }); void terrain; const c = spec.take.center, o = spec.take.origin, d = sub(o, c);
    for (const g of meshes(terrain.quads)) { const v = g.v; for (let i = 0; i < v.length; i += 14) { v[i] += d[0]; v[i + 1] += d[1]; v[i + 2] += d[2]; } const mat = await this.r.material(this.stack, g.mat), k = mat.method === 4 && !mat.water ? { v, cells: null } : cells(v); this.static.push(this.r.mesh(k.v, mat, { two: g.two, center: add(g.center, d), cells: k.cells })); }
    if (spec.mode === 'vv') this.lamp(terrain.lamps().map(l => ({ ...l, p: add(l.p, d) }))); this.center = [0, 1, 0]; this.radius = this.place.radius; for (const x of spec.objects || []) { if (x.entity) await this.addEntity(x); if (x.item) await this.addItem(x); }
    if (spec.first_person && spec.held && spec.freeCamera) await this.addHand(spec.held); this.biome = (Array.isArray(spec.biome) ? this.where(0)[0] : spec.biome) || terrain.biomeAt(c[0] - o[0], c[2] - o[2]).id;
    const far = spec.fog === false ? 0 : spec.fog || Math.max(16, sight(spec, this.place, rim, this.canvas.width / this.canvas.height)); this.fog = far ? { end: far, start: far * .82 } : null; if (spec.far?.url) { this.land = await Far.load(this.stack, this.blocks, spec.far.url, this.r, c.map(v => -v), names => dyes(this.stack, names)); const wet = (await this.blocks.resolve('minecraft:water')).quads.find(q => q.face === 'up'), R = this.land.head.reach; this.land.water = await this.r.material(this.stack, wet.mat); this.land.sea = 62.888 - c[1]; if (spec.fog === undefined) this.fog = { end: R, start: R * .92 }; }
    this.lights = { b: (x, y, z) => terrain.lightAt(sub([x, y, z], d))[0], s: (x, y, z) => terrain.lightAt(sub([x, y, z], d))[1] }; this.t = -1; await this.daytime(0); return this;
  }
  /** Keyframes [{t, …}]: the two round a time and how far it is from one to the other. */
  between(k, t) { let i = 0; while (i < k.length - 2 && t >= k[i + 1].t) i++; const a = k[i], b = k[Math.min(k.length - 1, i + 1)]; return [a, b, Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1)))]; }
  /** "biome" may be keyframes: on a flight light, fog and colours flow from one biome into the next. */
  where(t) { const [a, b, k] = this.between(this.spec.biome, t); return [a.biome, b.biome, a.biome === b.biome ? 0 : k * k * (3 - 2 * k)]; }
  /** A value of the scene file at a time: a number, or keyframes [{t, v}]. */
  value(v, t) { if (!Array.isArray(v)) return +v || 0; const [a, b, k] = this.between(v, t); return a.v + (b.v - a.v) * k; }
  lamp(list) { this.r.vv().setLamps(list, this.globals.lamps); }
  /** What the hour changes: light, sky and fog, sun and moon. */
  async daytime(t) {
    this.sunT = t; const flow = Array.isArray(this.spec.biome) ? this.where(t) : null; if (flow) this.biome = flow[flow[2] < .5 ? 0 : 1];
    const s = this.spec, S = this.stack, time = dayAt(s, t), open = (s.sky || s.take || s.mode === 'vv') && !s.flatBackground, id = this.biome && (this.biome.includes(':') ? this.biome : `minecraft:${this.biome}`), w = s.weather ?? s.take?.weather;
    if (!this.air || this.airOf !== id) { this.airOf = id; const cl = (await S.doc('biome', id))?.['minecraft:biome']?.components?.['minecraft:climate'] || {}, c = (await S.doc('client_biome', id))?.['minecraft:client_biome']?.components || {}; this.air = { cold: (cl.temperature ?? .8) < .15, dry: id && cl.downfall === 0, sky: c['minecraft:sky_color']?.sky_color, air: await fogOf(S, id, 'air'), weather: await fogOf(S, id, 'weather'), water: await fogOf(S, id, 'water') }; }
    this.weather = open && /rain|thunder|snow/.test(w || '') && !this.air.dry ? { kind: w === 'snow' || this.air.cold ? 'snow' : 'rain', storm: w === 'thunder' } : null;
    this.r.mips = !!s.take; if ((s.mode || 'classic') === 'vv') { const env = b => environment(S, /(^|:)the_end$/.test(b) ? 0 : time, s.vv, b, this.weather ? w === 'thunder' ? 'thunder' : 'rain' : ''); this.env = await env(flow ? flow[0] : this.biome); if (flow?.[2]) this.env = blend(this.env, await env(flow[1]), flow[2]); if (s.vision) { const k = this.value(s.vision, t); this.env.ambient = this.env.ambient.map((v, i) => v + k * [.9, .95, 1.1][i]); } { const u = this.value(s.cave, t); if (u > 0) this.env = blend(this.env, cavern(this.env), u); const k = +this.env.nether, D = this.env.air.dist || { start: 10, end: 96 }; this.rim ??= this.fog; if (k > 0) this.fog = murk(this.rim, D, k); else this.fog = this.rim; } this.endSky = this.env.end ? await this.r.texture(S, 'textures/environment/end_sky') : null; if (this.env.end || s.veil || this.static.some(m => m.mat.gate)) this.deep ||= { field: await this.r.texture(S, 'textures/entity/end_portal'), colors: await this.r.texture(S, 'textures/environment/end_portal_colors') }; const E = this.env, c = E.water.caustics?.texture; this.caustics = c && await S.rgba(c) ? await this.r.texture(S, c) : null; if (c && !this.caustics) S.warn(`Wasser "${E.ids.water}": Textur "${c}" fehlt`); }
    this.bodies = open ? await this.sunMoon({ ...s, time, sky: true }) : null;
    if (open && this.cubeOf === undefined) { const p = await Promise.all([0, 1, 2, 3, 4, 5].map(i => S.rgba(`textures/environment/overworld_cubemap/cubemap_${i}`))); this.cubeOf = p.every(Boolean) ? this.r.cube(p) : null; if (!this.cubeOf && p.some(Boolean)) S.warn('Himmelswürfel textures/environment/overworld_cubemap braucht alle sechs Bilder cubemap_0 bis cubemap_5'); }
    this.cloudMap = open && (s.clouds ?? !!s.take) ? await S.rgba('textures/environment/clouds') : null; if (this.weather) await this.r.texture(S, 'textures/environment/weather');
  }
  /** Sun and moon of the sky with the pack's own pictures; both turn around the same axis. */
  async sunMoon(spec) {
    const vv = spec.mode === 'vv', a = (spec.time ?? .1) * 2 * Math.PI, off = vv ? this.env.orbit : 0, pic = async (...n) => { for (const x of n) if (await this.stack.rgba(`textures/environment/${x}`)) return this.r.texture(this.stack, `textures/environment/${x}`); return null; };
    return { sun: await pic(...(vv ? ['sun_vv', 'sun'] : ['sun'])), moon: await pic('moon_phases'), dir: [-Math.sin(a), Math.cos(a) * Math.cos(off), Math.cos(a) * Math.sin(off)], axis: [0, -Math.sin(off), Math.cos(off)] };
  }
  options(o) { const s = this.spec; return { armor: s.armor, held: s.held, ...o, time: dayAt(s, 0), mode: s.mode, settings: { ...this.stack.index.settings, ...s.settings } }; }
  /** The arm of a recorded player: it moves by the pack's own first-person animations, a held thing goes with it. */
  async takeArm(o) {
    const h = this.cast.find(this.spec.camera?.of || 'player'), from = this.spec.from || 0; this.cast.hidden = h; const at = t => (h.c.traits.filter(x => x[0] / 20 <= t + from + 1e-6).pop()?.[1].equipment) || {}, rest = await Entity.create(this.stack, this.blocks, o.entity, this.options({ ...o, held: this.spec.held ?? at(0).mainhand })); rest?.advance(1 / 30); const d = h.driver();
    this.arm = { held: t => this.spec.held ?? at(t).mainhand, rest: rest?.hand(), hit: t => Math.min(1, Math.min(h.since('swing', t + from), h.since('attack', t + from)) / .3) }; return { ...o, held: this.arm.held(0), armor: this.spec.armor || ['head', 'chest', 'legs', 'feet'].map(k => at(0)[k] ? { item: at(0)[k] } : null), drive: (q, t, dt, v) => { d.drive(q, t + from, v); if (this.arm.held(t)) v.attack_time = 0;  q.target_x_rotation = q.target_y_rotation = q.head_x_rotation = q.head_y_rotation = q.body_x_rotation = q.body_y_rotation = 0; } };
  }
  /** How far a held thing has moved from its rest, in the eye's space: swaying by the pack's walking animation, striking like the game moves things in the hand. */
  armShift(t) {
    const H = this.arm?.rest && this.ents.find(x => x.o.eye)?.e?.hand(); if (!H) return null; const sway = [H, invert(this.arm.rest), trans(0, 1.62, 0)].reduce(mul, trans(0, -1.62, 0)), s = this.arm.hit(t); if (!(s < 1)) return sway;
    const r = Math.sqrt(s) * Math.PI, a = Math.sin(s * s * Math.PI), b = Math.sin(r), at = [.56, -.52, -.72]; return [trans(...at), rotZYX(0, 45 - 20 * a, 0), rotZYX(0, 0, -20 * b), rotZYX(-80 * b, 0, 0), rotZYX(0, -45, 0), trans(...at.map(v => -v)), sway].reduce(mul, trans(-.4 * b, .2 * Math.sin(2 * r), -.2 * Math.sin(s * Math.PI)));
  }
  async addEntity(o) { if (o.eye && this.spec.camera?.player === 'first' && this.cast?.find(this.spec.camera?.of || 'player')) o = await this.takeArm(o); const e = await Entity.create(this.stack, this.blocks, o.entity, this.options(o)); if (e) { this.ents.push({ e, o, lo: [0, 0, 0], hi: [0, 0, 0] }); e.advance(1 / 30); } }
  async addItem(o) { // flat item as a small solid, like a held or dropped one
    const j = await this.stack.doc('item', o.item), ic = j?.['minecraft:item']?.components?.['minecraft:icon'], n = typeof ic === 'string' ? ic : ic?.textures?.default || ic?.texture || o.item.replace('minecraft:', ''), path = this.stack.itemTexture(n), t = path && await this.stack.rgba(path);
    if (!t) { this.stack.warn(`Item "${o.item}": Icon "${n}" ist nicht auflösbar`); return; }
    this.ents.push({ item: extrude(t).map(f => ({ ...f, p: f.p.map(p => [p[0] - .5, p[1], p[2]]) })), path, o, lo: [0, 0, 0], hi: [0, 0, 0] });
  }
  /** Block or item in the right hand, fixed to the camera. Place and size are measured (docs/groessen.md). */
  async addHand(id, c = this.spec.freeCamera, list = this.static, t = 0) {
    if (!id.includes(':')) id = 'minecraft:' + id; const S = this.stack; if (S.cat.attachable[id] && !/_(helmet|chestplate|leggings|boots)$|elytra/.test(id)) { S.warn(`"${id}" hat ein eigenes Hand-Modell (Attachable); PackLab zeichnet es in der Ich-Ansicht nicht`); return; }
    const { Items } = await import('./uiitems.js'), items = this.items ||= new Items(S), f = await items.flat(id), z = norm(sub(c.at, c.pos)), x = norm(cross(z, c.up || [0, 1, 0])), y = cross(x, z);
    const hand = mul(trans(.56, -.52, -.72), mul(rotZYX(0, 45, 0), scale(.4, .4, .4))), sprite = [rotZYX(0, -84.55, 0), rotZYX(0, 0, 24.69), scale(.68, .68, .68), trans(.5, -.5, -1 / 32), rotZYX(0, 180, 0)].reduce(mul, trans(.538, -.295, -.612)), still = f ? sprite : mul(hand, trans(-.5, -.5, -.5)), shift = this.armShift(t), M = shift ? mul(shift, still) : still;
    const world = v => add(c.pos, add(mulS(x, v[0]), add(mulS(y, v[1]), mulS(z, -v[2])))), turn = v => add(mulS(x, v[0]), add(mulS(y, v[1]), mulS(z, -v[2]))), out = new Map();
    const put = (key, mat, q, tint, sh) => push((out.get(key) || out.set(key, { mat, v: [], two: q.two }).get(key)).v, { p: q.p.map(p => world(point(M, p))), n: turn(norm(dir(M, q.n))), uv: q.uv }, tint, Array(4).fill([0, 1]), [sh, sh, sh, sh]);
    if (f) { const t = items.sprite(f.t, f.tint, f.mask), px = { w: t.w, h: t.h, data: t.canvas.getContext('2d').getImageData(0, 0, t.w, t.h).data }, mat = (this.r.inHand ||= {})[id] ||= { key: 'hand', method: 3, tex: this.r.upload(px), mersC: [0, 0, .95, 0], nk: 0 }; for (const q of extrude(px)) put('hand', mat, q, [1, 1, 1], Math.abs(q.n[2]) > .5 ? .79 : q.n[0] < -.5 ? .95 : .75); }
    else { const r = await this.blocks.resolve(id, {}, undefined); if (!r.quads.length) S.warn(`"${id}" lässt sich nicht in die Hand nehmen: weder Item noch Block gefunden`); for (const q of r.quads) { const mat = await this.r.material(S, q.mat); put(mat.key + (q.two ? 2 : ''), mat, q, q.mat.tint, q.n[1] > .5 ? 1 : .83); } }
    for (const g of out.values()) list.push(this.r.mesh(new Float32Array(g.v), g.mat, { two: g.two, front: true, noShadow: true, center: c.pos }));
  }
  async updateEntities(t) {
    for (const m of this.dynamic) this.r.free(m); this.dynamic = [];
    if (this.cast) { this.cast.eye = (this.spec.freeCamera || this.camera(t)).pos; for (const d of await this.cast.at(t + (this.spec.from || 0))) { const { point: P, dir: N } = placer(d), l = this.lights, c = add(d.pos, [0, .5, 0]), L = [Math.max(l.b(...c), l.b(...d.pos)) / 15, Math.max(l.s(...c), l.s(...d.pos)) / 15];
      for (const part of d.parts) { const v = []; for (const q of part.quads) { const n = N(q.n), sh = .62 + .38 * Math.max(0, n[1] * .75 + Math.abs(n[2]) * .35 + Math.abs(n[0]) * .12); push(v, { p: q.p.map(P), n, uv: q.uv }, part.color || [1, 1, 1], [L, L, L, L], [sh, sh, sh, sh]); } if (v.length) this.dynamic.push(this.r.mesh(new Float32Array(v), part.tex ? await this.r.material(this.stack, { tex: part.tex, method: part.method, flip: part.flip, mask: part.mask }, d.id === 'minecraft:item' ? 'items' : 'actors') : { key: 'white', method: METHOD_BLEND, tex: this.r.white, mersC: [0, 0, 1, 0], nk: 0 }, { overlay: part.overlay, unlit: part.unlit, noDepth: part.noDepth, uvAnim: part.uvAnim, center: d.pos, two: part.method !== 'alpha_test_ss', noShadow: part.glow === 'bolt' })); } } }
    for (const x of this.ents) { let parts; if (x.o.eye) this.wear(x, t); if (x.e) { if (t < x.e.t - 1e-6) { x.e = await Entity.create(this.stack, this.blocks, x.o.entity, this.options(x.o)); } x.e.advance(Math.max(t, 1 / 30), this.arm ? 1 / 60 : undefined); parts = x.e.parts(); } else if (x.book !== undefined) { const c = (this.spec.freeCamera || this.camera(t)).pos, P = x.o.pos; parts = [{ quads: tableBook(Math.atan2(c[2] - P[2] - .5, c[0] - P[0] - .5) * 180 / Math.PI, x.book, t), tex: 'textures/entity/enchanting_table_book', method: 'alpha_test_ss' }]; } else parts = [{ quads: x.item, tex: x.path, method: 'alpha_test_ss' }];
      const a = (x.o.yaw || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = x.o.scale || 1, P = x.o.pos || [0, 0, 0], turn = v => [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c]; x.lo = [1e9, 1e9, 1e9]; x.hi = [-1e9, -1e9, -1e9]; const cell = P.map(Math.floor), l = this.lights ? [this.lights.b(...cell) / 15, this.lights.s(...cell) / 15] : [0, 1];
      for (const part of parts) { const v = []; for (const q of part.quads) { const p = q.p.map(w => add(mulS(turn(w), k), P)), n = turn(q.n); p.forEach(w => w.forEach((z, i) => { x.lo[i] = Math.min(x.lo[i], z); x.hi[i] = Math.max(x.hi[i], z); })); const sh = .62 + .38 * Math.max(0, n[1] * .75 + Math.abs(n[2]) * .35 + Math.abs(n[0]) * .12); push(v, { p, n, uv: q.uv }, part.color || [1, 1, 1], [l, l, l, l], [sh, sh, sh, sh]); }
        if (v.length) this.dynamic.push(this.r.mesh(new Float32Array(v), await this.r.material(this.stack, { tex: part.tex, method: part.method }, x.e ? 'actors' : 'items'), { overlay: part.overlay, unlit: part.unlit, noDepth: part.noDepth, front: x.o.state === 'first_person', noShadow: x.o.state === 'first_person', uvAnim: part.uvAnim, center: P, two: part.method !== 'alpha_test_ss' })); } if (x.lo[0] > x.hi[0]) { x.lo = P; x.hi = add(P, [1, 1, 1]); } }
    const held = this.arm ? this.arm.held(t) : this.spec.held; if (this.spec.first_person && held && !this.spec.freeCamera) await this.addHand(held, this.camera(t), this.dynamic, t);
  }
  /** Puts the player of the first-person view where the camera is. */
  wear(x, t) { const c = this.camera(t), d = sub(c.at, c.pos), deg = 180 / Math.PI, yaw = Math.atan2(-d[0], d[2]) * deg; x.o.pos = [c.pos[0], c.pos[1] - 1.62, c.pos[2]]; x.o.yaw = yaw; x.o.view = [Math.atan2(-d[1], Math.hypot(d[0], d[2])) * deg, yaw]; if (x.e?.opt) { x.e.opt.view = x.o.view; if (this.arm) x.e.opt.held = this.arm.held(t); } }
  camera(t) { const c = cameraAt(this.spec, t, this.place || { center: this.center, radius: this.radius, warn: m => this.stack.warn(m) }); return this.spec.first_person ? { ...c, handFov: 70 } : c; }
  async frame(t = 0) {
    if ((this.cast || this.ents.some(x => x.e || x.book !== undefined)) && t !== this.t) await this.updateEntities(t); this.t = t; const s = this.spec, vv = s.mode === 'vv', take = s.take; if (t !== this.sunT) await this.daytime(t);
    const T = t + (s.from || 0); let veil = null; if (s.veil) { const [a, b, k] = this.between(s.veil, t), v = (a.a || 0) + ((b.a || 0) - (a.a || 0)) * k; if (v > 0) veil = { a: v, kind: a.kind || b.kind, tex: (a.kind || b.kind) === 'end' ? null : await this.r.texture(this.stack, 'textures/blocks/portal') }; }
    const tod = dayAt(s, t), cam = s.freeCamera || this.camera(t), cos = Math.cos(tod * 2 * Math.PI), high = Math.max(0, Math.min(1, cos * 2 + .5)), W = this.weather, wet = W ? 1 : 0, gloom = 1 - wet * 5 / 16 - (W?.storm ? .2 : 0), day = Math.max(.2, Math.min(1, cos * 2 + .5) * gloom), L = this.lights;
    const deep = this.surface(cam.pos), own = typeof s.sky === 'object' ? s.sky : null, open = own || s.sky === true || (take && s.sky === undefined); let sky = null, dawn = null, fog = this.fog;
    if (open && !vv) { // colours of the biome, darker at night and under clouds of rain
      const A = this.air, grey = (c, k) => { const g = (c[0] * .3 + c[1] * .59 + c[2] * .11) * .6; return c.map(v => v * (1 - k) + g * k); }, z = own?.zenith || (A.sky ? hex(A.sky) : [.47, .655, 1]), h = own?.horizon || A.air.dist?.color || [.67, .824, 1]; sky = { zenith: grey(z, wet * .75).map(v => v * high), horizon: grey(h, wet * .6).map((v, i) => v * (i < 2 ? high * .94 + .06 : high * .91 + .09)) };
      if (Math.abs(cos) <= .4 && !wet && this.cubeOf === null) { const f = cos / .4 * .5 + .5; dawn = [f * .3 + .7, f * f * .7 + .2, .2, (1 - (1 - Math.sin(f * Math.PI)) * .99) ** 2 * .85]; }
      if (deep !== null) { const w = A.water.dist || { start: 0, end: 60, color: [.27, .69, .96] }, k = .25 + .75 * day; sky.zenith = sky.horizon = w.color.map(v => v * k); dawn = null; fog = { start: w.start, end: w.end, color: sky.horizon }; } else if (wet && fog) { const d = A.weather.dist || { start: .23, end: .7 }, end = Math.max(90, fog.end); fog = { start: Math.min(fog.start, end * d.start), end: Math.min(fog.end, end * Math.max(d.end, .7)) }; }
    }
    const extra = []; if (W && L && !s.flatBackground && (!this.place || deep === null)) { const v = falling(W.kind, T, cam.pos, sub(cam.at, cam.pos), this.place?.roof || ((x, z) => { const X = Math.floor(x), Z = Math.floor(z); for (let y = Math.ceil(this.hi?.[1] ?? 0); y >= (this.lo?.[1] ?? 0); y--) if (this.world?.opaque(X, y, Z)) return y + 1; return this.lo?.[1] ?? 0; }), W.storm ? 1.25 : 1); if (v.length) extra.push(this.r.mesh(v, { key: 'rain', method: METHOD_BLEND, tex: await this.r.texture(this.stack, 'textures/environment/weather'), mersC: [0, 0, 1, 0], nk: 0 }, { sprite: true, two: true, noShadow: true })); }
    const night = Math.max(0, Math.min(1, 1 - (cos * 2 + .25))), level = take ? take.center[1] : 64, other = vv && (this.env.nether > .5 || this.env.end), clouds = this.cloudMap && !other && { map: this.cloudMap, reach: this.land ? Math.ceil(this.land.head.reach / 12) : 0, base: 192 - level, shift: ((take?.ticks0 || 0) / 20 + (s.from || 0) + t) * .6, center: take ? take.center : [0, 64, 0] }, ck = high * .9 + .1;
    this.r.render([...this.static, ...this.dynamic, ...extra], cam, { mode: s.mode, env: this.env, globals: this.globals, t: T, veil, deep: this.deep, endSky: this.endSky, ssaa: s.ssaa || 2, center: this.cast ? near(cam) : this.center, radius: this.cast ? 30 : this.radius, far: this.land ? Math.max(1000, this.land.head.reach * 1.5) : this.cast ? 1000 : 0, land: this.land, fog: vv && deep !== null ? null : fog, dayLight: day, background: s.background, bodies: this.bodies, sky, dawn, cube: this.cubeOf || null, stars: !other && (open || (vv && !s.flatBackground)) ? night * night * .5 * (1 - wet) : 0, clouds, cloudLight: ck * (wet ? .62 : 1), rain: wet, surface: deep, level, caustics: this.caustics, exposure: s.exposure, flatBackground: s.flatBackground }); for (const m of extra) this.r.free(m);
  }
  /** Height of the water above a point under water, else null. */
  surface(p) { const k = this.spec.take, q = k ? sub(p, sub(k.origin, k.center)) : p, T = this.place?.terrain, in1 = y => T ? T.variantAt([q[0], y, q[2]])?.fluid === 1 : this.wetAt?.(Math.floor(q[0]), Math.floor(y), Math.floor(q[2])); if (!in1(q[1])) return null; let y = Math.floor(q[1]); while (in1(y + 1)) y++; return p[1] - q[1] + y + .89 > p[1] ? p[1] - q[1] + y + .89 : null; }
}
/** Objects of a scene -> single blocks and the entities and items beside them. */
export async function gather(S, spec) {
  const cells = [], rest = [], block = (id, st, p, nbt) => { const name = id.replace('minecraft:', ''); if (!/^(air|structure_void)$/.test(name)) cells.push({ id, name, st: st || {}, p, nbt }); };
  for (const o of spec.objects || []) {
    const p = o.pos || [0, 0, 0]; if (o.block) for (let x = 0; x < (o.repeat?.[0] || 1); x++) for (let y = 0; y < (o.repeat?.[1] || 1); y++) for (let z = 0; z < (o.repeat?.[2] || 1); z++) block(o.block, o.states, [p[0] + x, p[1] + y, p[2] + z], o.nbt || o.open !== undefined ? { ...o.nbt, open: +(o.open ?? 0) } : undefined);
    if (o.structure) { const raw = await S.doc('structure', o.structure); if (!raw) { S.warn(`Struktur "${o.structure}" fehlt`); continue; } const t = readStructure(raw);
      for (let l = 0; l < t.layers.length; l++) for (let x = 0; x < t.size[0]; x++) for (let y = 0; y < t.size[1]; y++) for (let z = 0; z < t.size[2]; z++) { const i = t.at(x, y, z, l); if (i >= 0 && t.palette[i]) block(t.palette[i].id, t.palette[i].states, [p[0] + x, p[1] + y, p[2] + z], l ? undefined : t.nbt(x, y, z)); }
      for (const e of t.entities) if (S.cat.entity[e.id]) rest.push({ entity: e.id, pos: add(e.pos, p), yaw: e.yaw, query: e.query }); }
    if (o.entity || o.item) rest.push(o); if (o.entity && o.item) rest.push({ ...o, entity: undefined });
  } return { cells, rest };
}
const METHOD_BLEND = 4, near = c => add(c.pos, mulS(norm(sub(c.at, c.pos)), 18));
/** Terrain, mobs and camera helpers of a take; also used without a picture by the shader export. */
export async function stage(stack, blocks, spec, opt = {}) {
  const take = spec.take, { size, origin: o, center: c } = take, d = sub(o, c), terrain = await new Terrain(stack, blocks, { size, origin: o, palette: take.palette, data: await unpack(take), biomes: take.biomes }, opt).build(), cast = await new Cast(stack, blocks, take, opt).open();
  const col = (x, z, solid) => { const X = Math.floor(x - d[0]), Z = Math.floor(z - d[2]); if (X < 0 || Z < 0 || X >= size[0] || Z >= size[2]) return -c[1] + o[1]; for (let y = size[1] - 1; y >= 0; y--) { const v = terrain.variantAt([X, y, Z]); if (v && (v.r?.opaque || v.block || v.fluid || (!solid && v.leaf) || (v.e.full && !v.leaf))) return y + 1 + d[1]; } return d[1]; };
  return { terrain, cast, center: [0, 1, 0], radius: spec.camera?.radius || 10, size, rim: { x: [d[0], d[0] + size[0]], z: [d[2], d[2] + size[2]] }, ground: (x, z) => col(x, z, true), roof: (x, z) => col(x, z, false), solid: p => { const v = terrain.variantAt(sub(p, d)); return !!v && !!(v.r?.opaque || v.block || v.leaf || v.e.full || /stairs|slab|fence|wall|door|path|farmland|glass|pane/.test(v.e.name)); }, hero: (t, of) => cast.find(of || 'player')?.view(t + (spec.from || 0)), mob: (n, t) => { const a = cast.find(n); if (!a) return null; t += spec.from || 0; const s = [0, 0, 0], k = 9; for (let i = 0; i < k; i++) { const p = a.spot(t + (i - 4) * .1); p.forEach((v, j) => { s[j] += v / k; }); } s[1] += .7; return s; } };
}
function groundTex() { const n = 16, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const e = i % n === 0 || i < n; d.set(e ? [92, 97, 104, 255] : [112, 117, 124, 255], i * 4); } return { w: n, h: n, data: d }; }
export { lerpKeys };
