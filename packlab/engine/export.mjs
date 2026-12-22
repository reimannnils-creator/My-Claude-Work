// A scene without a picture: terrain, mobs and camera as plain numbers for the shader-pack renderer and the sound. stdin: {base, spec, w, h, times, out, java, score}
// score: only what the sound needs, i.e. camera and cues
import { writeFileSync, openSync, writeSync, closeSync } from 'fs';
import { Stack } from './stack.js';
import { Blocks } from './blocks.js';
import { Entity } from './entity.js';
import { Terrain, fromCells } from './terrain.js';
import { stage, gather, extrude } from './scene.js';
import { cameraAt, dayAt, sight } from './camera.js';
import { placer } from './cast.js';
import { meadow } from './uidata.js';
import { add, sub } from './mat.js';

let inp = ''; for await (const c of process.stdin) inp += c; const { base, w, h, times, out, java = true, score = false, ...rest } = JSON.parse(inp); let spec = rest.spec;
const S = await new Stack(base).init(), B = new Blocks(S), opt = { mode: spec.mode, time: dayAt(spec, 0), settings: { ...S.index.settings, ...spec.settings }, armor: spec.armor, held: spec.held, javaWater: java, biome: spec.biome };
if (spec.meadow) spec = { ...meadow(spec.meadow), ...spec };
let T, cast = null, ctx, rim, shift, center; const actors = [], own = [], take = spec.take;
async function put(o) { if (o.entity) { const make = () => Entity.create(S, B, o.entity, { ...opt, ...o, cue: (kind, e, t) => own.push({ t: +t.toFixed(3), id: o.entity.includes(':') ? o.entity : 'minecraft:' + o.entity, at: o.pos || [0, 0, 0], kind, effect: e.effect, locator: e.locator }) }), e = await make(); if (e) actors.push({ e, o, make }); } else if (o.item) { const { Items } = await import('./uiitems.js'), I = new Items(S), p = await I.path(o.item.includes(':') ? o.item : 'minecraft:' + o.item), t = p && await S.rgba(p); if (t) actors.push({ o, parts: [{ quads: extrude(t).map(q => ({ ...q, p: q.p.map(p => [p[0] - .5, p[1], p[2]]) })), tex: p, method: 'alpha_test_ss' }] }); else S.warn(`Item "${o.item}": Icon ist nicht auflösbar`); } }
if (take) { const s = await stage(S, B, spec, opt); T = s.terrain; cast = s.cast; ctx = s; rim = s.rim; shift = sub(take.origin, take.center); center = take.center; for (const o of spec.objects || []) await put(o); }
else { // single things stand on a meadow; Java shaders need a world around them
  const all = await gather(S, spec), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const c of all.cells) c.p.forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v + 1); }); for (const o of all.rest) (o.pos || [0, 0, 0]).forEach((v, i) => { lo[i] = Math.min(lo[i], v - .5 * +(i !== 1)); hi[i] = Math.max(hi[i], v + (i === 1 ? 1.6 : .5)); }); if (lo[0] > hi[0]) { lo.fill(0); hi.fill(1); }
  const C = lo.map((v, i) => (v + hi[i]) / 2), R = Math.max(.6, Math.hypot(...hi.map((v, i) => v - lo[i])) / 2); let cells = all.cells; if (spec.ground !== false) { const y = Math.floor(lo[1]) - 1, X = Math.floor(C[0]), Z = Math.floor(C[2]), n = spec.groundSize || 80; const g = []; for (let x = -n; x < n; x++) for (let z = -n; z < n; z++) { g.push({ id: spec.groundBlock || 'minecraft:grass_block', st: {}, p: [X + x, y, Z + z] }); } cells = [...g, ...cells]; }
  const vol = fromCells(cells.length ? cells : [{ id: 'minecraft:air', st: {}, p: [0, 0, 0] }]); T = await new Terrain(S, B, vol, opt).build(); shift = vol.origin; center = [0, 100, 0]; for (const o of all.rest) await put(o); ctx = { center: C, radius: R }; rim = { x: [vol.origin[0], vol.origin[0] + vol.size[0]], z: [vol.origin[2], vol.origin[2] + vol.size[2]] };
}
ctx.warn = m => S.warn(m); const cam = t => spec.freeCamera || cameraAt(spec, t, ctx), far = spec.fog || Math.max(32, Math.min(256, sight(spec, ctx, rim, w / h)));
const files = {}, dump = (name, a) => { writeFileSync(`${out}/${name}.bin`, new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); files[name] = { type: a.constructor.name, n: a.length }; };
if (!score) for (const [k, a] of Object.entries(T.quads.columns())) dump('t_' + k, a);
const fd = openSync(`${out}/actors.bin`, 'w'); let at = 0; const frames = [];
for (const t of times) {
  const c = cam(t), draws = []; if (cast) cast.eye = c.pos; const list = cast ? await cast.at(t + (spec.from || 0)) : [];
  for (const a of actors) { if (a.e) { if (t < a.e.t - 1e-6) a.e = await a.make(); a.e.advance(Math.max(t, 1 / 30)); } const p = a.o.pos || [0, 0, 0]; list.push({ id: a.o.entity || 'minecraft:item', n: -1, pos: p, yaw: a.o.yaw || 0, scale: a.o.scale || 1, roll: 0, parts: a.e ? a.e.parts() : a.parts }); }
  if (score) { frames.push({ t, cam: c }); continue; }
  let n = 0; const pos = [], uv = [], nor = []; for (const d of list) { const { point: P, dir: N } = placer(d), q0 = sub(d.pos, shift), L1 = T.lightAt(add(q0, [0, .1, 0])), L2 = T.lightAt(add(q0, [0, .9, 0])), light = [Math.max(L1[0], L2[0]) * 16, Math.max(L1[1], L2[1]) * 16];
    for (const p of d.parts) { if (!p.quads.length) continue; draws.push({ id: d.id, n: d.n, first: n, count: p.quads.length, tex: p.tex, flip: p.flip, method: p.method, color: p.color || [1, 1, 1], overlay: p.overlay, uvAnim: p.uvAnim, glow: p.glow, light, pos: d.pos }); for (const q of p.quads) { for (let i = 0; i < 4; i++) { const v = P(q.p[i]); pos.push(v[0], v[1], v[2]); uv.push(q.uv[i][0], q.uv[i][1]); } const m = N(q.n); nor.push(m[0], m[1], m[2]); n++; } } }
  const buf = new Float32Array(n * 23); buf.set(pos, 0); buf.set(uv, n * 12); buf.set(nor, n * 20); if (n) writeSync(fd, new Uint8Array(buf.buffer)); const e = sub(c.pos, shift), v = T.variantAt(e), bi = T.biomeAt(e[0], e[2]); frames.push({ t, cam: c, time: dayAt(spec, t), at, n, draws, eye: T.lightAt(e), fluid: v?.fluid || 0, biome: bi?.id, temperature: bi?.t, downfall: bi?.d }); at += n * 92;
}
closeSync(fd);
writeFileSync(`${out}/scene.json`, JSON.stringify({ files, quads: T.quads.n, mats: T.quads.mats.map(m => ({ tex: m.tex, method: m.method, mask: !!m.mask, actor: !!m.actor, flip: m.flip || null })), palette: T.set.palette.map(p => ({ id: p.id, states: p.states, wet: p.wet })), light: T.vars.filter(v => v.r?.light).map(v => [v.i, v.r.light]), shift, center, far, frames, cues: [...(cast?.cues || []), ...own], warnings: S.notes(), size: T.set.size }));
