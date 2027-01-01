// Runs inside Mojang's server: builds the set, lets the game's own AI move the mobs and writes down every tick.
import { world, system } from '@minecraft/server';
import { config as C } from './config.js';
import { generate } from './far.js';
import { enter } from './player.js';

const say = (kind, x) => console.warn(`PACKLAB ${kind} ${JSON.stringify(x)}`); let dim;
const chunked = (kind, a, n) => { for (let i = 0; i < a.length; i += n) say(kind, a.slice(i, i + n)); };
const r3 = v => Math.round(v * 1000) / 1000, quiet = f => { try { return f(); } catch { return undefined; } };
let X = 0, Z = 0; const [SX, SZ] = C.size || [0, 0], area = () => [X - (SX >> 1), Z - (SZ >> 1)];

system.afterEvents.scriptEventReceive.subscribe(e => { if (e.id === 'packlab:go') { const p = JSON.parse(e.message || '{}'), s = world.getDefaultSpawnLocation(); X = Math.round(p.x ?? s.x); Z = Math.round(p.z ?? s.z); load(); } });
if (C.far) generate(C.far, C.dimension); else system.runTimeout(() => { dim = world.getDimension(C.dimension || 'overworld'); say('READY', { seed: String(world.seed) }); }, 10);

// Groups along a flight: each gets its own loaded patch of land a while before the camera comes, and leaves when it has passed.
function follow() {
  C.route.forEach((s, i) => {
    if (!s.state && t >= s.open) { s.state = 1; const y = dim.heightRange.min; world.tickingAreaManager.createTickingArea('route' + i, { dimension: dim, from: { x: s.area[0], y, z: s.area[1] }, to: { x: s.area[2], y, z: s.area[3] } }).catch(e => say('NOTE', `Gruppe ${i}: ${e.message || e}`)); s.zone = { location: { x: s.area[0], y, z: s.area[1] }, volume: { x: s.area[2] - s.area[0], y: 500, z: s.area[3] - s.area[1] } }; }
    if (s.state === 1 && t >= s.spawn) { const there = quiet(() => dim.isChunkLoaded({ x: s.mobs[0]?.at[0] ?? s.area[0], y: 64, z: s.mobs[0]?.at[2] ?? s.area[1] })); if (!there && t < s.close) return; if (!there) { s.state = 3; return say('NOTE', `Gruppe ${i}: Gelände wurde nicht rechtzeitig geladen`); }
      s.state = 2; for (const c of s.commands || []) try { dim.runCommand(c); } catch (e) { say('NOTE', `Befehl "${c}": ${e.message || e}`); }
      for (const m of s.mobs) { let [x, y, z] = m.at; const solid = y => quiet(() => { const b = dim.getBlock({ x, y, z }); return b && !b.isAir && !b.isLiquid && !/grass$|flower|fern|snow_layer|carpet|roots|sprouts|litter|petals/.test(b.typeId); }); for (let k = 0; k < 6 && solid(y); k++) y++; const id = m.type.includes(':') ? m.type : 'minecraft:' + m.type, e = quiet(() => dim.spawnEntity(id, { x, y, z }, m.event ? { spawnEvent: m.event } : undefined)); if (!e) { say('NOTE', `"${id}" lässt sich nicht erzeugen`); continue; } if (m.yaw !== undefined) quiet(() => e.setRotation({ x: 0, y: m.yaw })); for (const c of m.trigger ? [].concat(m.trigger) : []) quiet(() => e.triggerEvent(c)); quiet(() => e.addTag('route' + i)); who(e); } }
    if (s.state === 2 && t >= s.close) { s.state = 3; for (const e of dim.getEntities({ tags: ['route' + i] })) quiet(() => e.remove()); quiet(() => world.tickingAreaManager.removeTickingArea('route' + i)); }
  });
  return C.route.filter(s => s.state === 1 || s.state === 2).map(s => s.zone);
}
function load() { // a ticking area holds 100 chunks, so a large set needs several
  const [ax, az] = area(), step = 144; let n = 0;
  for (let x = ax - 16; x < ax + SX + 16; x += step) for (let z = az - 16; z < az + SZ + 16; z += step) quiet(() => dim.runCommand(`tickingarea add ${x} 0 ${z} ${Math.min(x + step - 1, ax + SX + 15)} 0 ${Math.min(z + step - 1, az + SZ + 15)} pl${n++} true`));
  for (const r of ['dodaylightcycle false', 'doweathercycle false', `domobspawning ${C.spawning ? 'true' : 'false'}`, 'domobgriefing false', 'dofiretick false', 'randomtickspeed 0', 'sendcommandfeedback false']) quiet(() => dim.runCommand('gamerule ' + r)); if (C.route) { quiet(() => dim.runCommand(`time set ${C.clock ?? 1000}`)); quiet(() => dim.runCommand('weather ' + (C.weather || 'clear'))); say('SET', { origin: [0, 0, 0], size: [0, 0, 0], center: [0, 0, 0], biomes: { names: [], cells: [], step: 4 } }); on = true; return; }
  if (C.empty) quiet(() => dim.runCommand('kill @e[type=!player]')); quiet(() => dim.runCommand(`time set ${C.clock ?? 1000}`)); quiet(() => dim.runCommand('weather ' + (C.weather || 'clear')));
  let wait = 0; // much of the End is empty, so there a loaded chunk is enough
  const h = system.runInterval(() => { let ok = true; for (let x = 0; x < SX && ok; x += 16) for (let z = 0; z < SZ && ok; z += 16) ok = !!top(ax + x, az + z) || ((C.void || dim.id === 'minecraft:the_end') && !!quiet(() => dim.isChunkLoaded({ x: ax + x, y: 64, z: az + z }) && dim.getBlock({ x: ax + x, y: 64, z: az + z }))); if (!ok && wait++ < 120) return; system.clearRun(h); if (!ok) return say('FAIL', 'Gelände wurde nicht geladen'); system.runTimeout(stage, 40); }, 10);
}
// a chunk that is not there yet answers with a placeholder at the build limit
const top = (x, z) => quiet(() => { const b = dim.getTopmostBlock({ x: Math.floor(x), z: Math.floor(z) }); return b && b.typeId && (b.y < dim.heightRange.max - 1 || b.typeId === 'minecraft:bedrock') ? b : undefined; });
const ground = (x, z) => { let b = top(x, z); while (b && /leaves|_log$|_wood$|vine|mushroom_block/.test(b.typeId)) b = quiet(() => b.below()); return b; };

const cast = new Map(); let count = 0, on = false, t = 0, frames = [], heroes = [];
const COMP = ['variant', 'mark_variant', 'skin_id', 'color', 'scale'], FLAG = ['is_baby', 'is_sheared', 'is_tamed', 'is_saddled', 'is_charged', 'is_chested', 'is_ignited', 'is_stunned', 'is_shaking', 'is_illager_captain', 'onfire'];
function traits(e) { const p = {}; for (const c of COMP) { const v = quiet(() => e.getComponent('minecraft:' + c)?.value); if (v !== undefined) p[c] = v; } for (const c of FLAG) if (quiet(() => e.getComponent('minecraft:' + c))) p[c] = 1; const h = quiet(() => e.getComponent('minecraft:health')); if (h) { p.health = Math.round(h.currentValue); p.max_health = Math.round(h.effectiveMax); }
  const ride = quiet(() => e.getComponent('minecraft:riding')?.entityRidingOn); if (ride) p.riding = who(ride); if (e.nameTag) p.name = e.nameTag; for (const k of C.properties?.[e.typeId] || []) { const v = quiet(() => e.getProperty(k)); if (v !== undefined) (p.properties ||= {})[k] = v; }
  const it = quiet(() => e.getComponent('minecraft:item')?.itemStack); if (it) p.item = it.typeId; const q = quiet(() => e.getComponent('minecraft:equippable')); if (q) for (const s of ['Mainhand', 'Offhand', 'Head', 'Chest', 'Legs', 'Feet']) { const i = quiet(() => q.getEquipment(s)); if (i) (p.equipment ||= {})[s.toLowerCase()] = i.typeId; } return p; }
function who(e) { let c = cast.get(e.id); if (!c) { c = { n: count++, last: '' }; cast.set(e.id, c); say('WHO', { n: c.n, type: e.typeId, t, name: e.typeId === 'minecraft:player' ? e.name : undefined }); } return c.n; }

function stage() {
  let r = C.seed_mobs ?? 7; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (const m of C.mobs || []) for (let i = 0; i < (m.count || 1); i++) for (let tries = 0; tries < 30; tries++) {
    const [dx, dz] = m.at || [0, 0], a = rnd() * 6.283, R = m.at && (m.count || 1) === 1 && !m.radius ? 0 : Math.sqrt(rnd()) * (m.radius ?? 8), x = X + dx + Math.cos(a) * R, z = Z + dz + Math.sin(a) * R, b = ground(x, z); if (!b || (R && tries < 29 && !(m.water ? b.isLiquid : /(grass_block|grass_path|dirt|sand|gravel|snow|stone|podzol|mycelium|mud|moss_block|clay|nylium|netherrack|terracotta|deepslate|tuff)$/.test(b.typeId)))) continue; // on natural ground, not on a roof
    const id = m.type.includes(':') ? m.type : 'minecraft:' + m.type, e = quiet(() => dim.spawnEntity(id, { x, y: m.y ?? b.y + 1 + (m.above || 0), z }, m.event ? { spawnEvent: m.event } : undefined)); if (!e) { say('NOTE', `"${id}" lässt sich nicht erzeugen`); break; }
    quiet(() => e.setRotation({ x: 0, y: m.yaw ?? rnd() * 360 - 180 })); for (const c of m.trigger ? [].concat(m.trigger) : []) quiet(() => e.triggerEvent(c)); if (m.tag) e.addTag(m.tag); if (m.name) e.nameTag = m.name; who(e); break;
  }
  const o = { x: X, y: (ground(X, Z)?.y ?? 63) + 1, z: Z }; for (const c of C.commands || []) { try { dim.runCommand(`execute positioned ${o.x} ${o.y} ${o.z} run ${c.replace(/^\//, '')}`); } catch (e) { say('NOTE', `Befehl "${c}": ${e.message || e}`); } }
  for (const P of C.players || []) try { let h; h = enter(P, { dim, origin: { x: X, y: o.y, z: Z }, ground: (x, z) => ground(x, z), note: x => say('NOTE', x), swing: () => on && say('EVENT', { t, type: 'swing', n: who(h.e) }), said: m => on && say('EVENT', { t, type: 'chat', n: who(h.e), text: m }), player: n => heroes.find(q => q.name === n)?.e }); heroes.push(h); } catch (e) { say('NOTE', `Spieler ${P.name || ''}: ${e.message || e}`); }
  system.runTimeout(survey, C.warmup ?? 60);
}
function survey() { // terrain: from below the lowest surface to above the highest leaf, chunk by chunk
  const [ax, az] = area(); let lo = 1e9, hi = -1e9; for (let x = 0; x < SX; x += 2) for (let z = 0; z < SZ; z += 2) { let b = top(ax + x, az + z); if (!b) continue; hi = Math.max(hi, b.y); while (b && (b.isLiquid || /leaves|_log$|grass$|kelp|ice$|vine|mushroom/.test(b.typeId))) b = quiet(() => b.below()); if (b) lo = Math.min(lo, b.y); }
  lo = Math.max(dim.heightRange.min, C.y?.[0] ?? lo - 3); hi = C.y?.[1] ?? hi + 3; const SY = hi - lo + 1, pal = new Map(), names = [], jobs = []; for (let x = 0; x < SX; x += 16) for (let z = 0; z < SZ; z += 16) jobs.push([x, z]);
  const biomes = [], bn = []; for (let x = 0; x < SX; x += 4) for (let z = 0; z < SZ; z += 4) { const b = quiet(() => dim.getBiome({ x: ax + x, y: Math.min(hi, (top(ax + x, az + z)?.y ?? 64) + 1), z: az + z }).id) || 'minecraft:plains'; let i = bn.indexOf(b); if (i < 0) i = bn.push(b) - 1; biomes.push(i); }
  say('SET', { origin: [ax, lo, az], size: [SX, SY, SZ], center: [X, (ground(X, Z)?.y ?? 63) + 1, Z], biomes: { names: bn, cells: biomes, step: 4 } });
  const h = system.runInterval(() => {
    const j = jobs.shift(); if (!j) { system.clearRun(h); names.forEach((n, i) => say('PAL', [i, ...n])); say('TERRAIN', {}); on = true; return; }
    const out = []; let last = -1, n = 0, wet; for (let x = j[0]; x < Math.min(SX, j[0] + 16); x++) for (let z = j[1]; z < Math.min(SZ, j[1] + 16); z++) for (let y = 0; y < SY; y++) {
      const b = quiet(() => dim.getBlock({ x: ax + x, y: lo + y, z: az + z })); let i = 0; if (b && b.typeId !== 'minecraft:air') { const p = b.permutation, st = p.getAllStates(), w = b.isWaterlogged ? 1 : 0, k = b.typeId + JSON.stringify(st) + w; i = pal.get(k); if (i === undefined) { i = names.push([b.typeId, st, w]); pal.set(k, i); } }
      if (i === last) n++; else { if (n) out.push(last, n); last = i; n = 1; } }
    out.push(last, n); say('ROW', [j[0], j[1], 0]); chunked('RLE', out, 3000); }, 1);
}
world.afterEvents.entityHurt.subscribe(e => { if (on) say('EVENT', { t, type: 'hurt', n: who(e.hurtEntity), by: e.damageSource.damagingEntity ? who(e.damageSource.damagingEntity) : undefined, cause: e.damageSource.cause, damage: e.damage }); });
world.afterEvents.entityDie.subscribe(e => { if (on) say('EVENT', { t, type: 'die', n: quiet(() => who(e.deadEntity)), cause: e.damageSource.cause }); });
world.afterEvents.entityHitEntity.subscribe(e => { if (on) say('EVENT', { t, type: 'attack', n: who(e.damagingEntity), on: quiet(() => who(e.hitEntity)) }); });
world.afterEvents.dataDrivenEntityTrigger?.subscribe(e => { if (on) say('EVENT', { t, type: 'trigger', n: quiet(() => who(e.entity)), name: e.eventId }); });
world.afterEvents.explosion.subscribe(e => { if (on) say('EVENT', { t, type: 'explosion', n: e.source && quiet(() => who(e.source)), blocks: e.getImpactedBlocks().length }); });
world.afterEvents.projectileHitBlock.subscribe(e => { if (on) say('EVENT', { t, type: 'projectile_hit', n: quiet(() => who(e.projectile)), at: [e.location.x, e.location.y, e.location.z].map(r3) }); });

system.runInterval(() => {
  if (!on) return; const [ax, az] = area(), row = [t], seen = new Set();
  for (const zone of C.route ? follow() : [{ location: { x: ax, y: dim.heightRange.min, z: az }, volume: { x: SX, y: 500, z: SZ } }]) for (const e of quiet(() => dim.getEntities(zone)) || []) { if (seen.has(e.id)) continue; seen.add(e.id); const me = heroes.find(h => h.e.id === e.id); if (e.typeId === 'minecraft:player' && !me) continue; const p = quiet(() => e.location); if (!p) continue; const n = who(e), L = me && me.look(), v = me ? { x: -Math.sin(L[0] * Math.PI / 180) * Math.cos(L[1] * Math.PI / 180), y: -Math.sin(L[1] * Math.PI / 180), z: Math.cos(L[0] * Math.PI / 180) * Math.cos(L[1] * Math.PI / 180) } : e.getViewDirection(), b = me ? { y: L[0] } : e.getRotation(), f = [e.isOnGround, e.isInWater, e.isSneaking, e.isSprinting, e.isSwimming, e.isSleeping, e.isClimbing, e.isFalling, !!quiet(() => e.target)].reduce((s, x, i) => s | (x ? 1 << i : 0), 0);
    row.push([n, r3(p.x), r3(p.y), r3(p.z), Math.round(b.y * 10) / 10, Math.round(Math.atan2(-v.x, v.z) * 572.96) / 10, Math.round(-Math.asin(Math.max(-1, Math.min(1, v.y))) * 572.96) / 10, f]); const c = cast.get(e.id), s = JSON.stringify(traits(e)); if (s !== c.last) { c.last = s; say('TRAIT', [t, n, JSON.parse(s)]); } }
  frames.push(row); if (frames.length >= 5) { say('TICKS', frames); frames = []; }
  for (const h of heroes) try { h.tick(); } catch (e) { say('NOTE', `Spieler ${h.name}: ${e.message || e}`); h.tick = () => {}; }
  const cue = (C.cues || []).filter(q => q.tick === t); for (const q of cue) { const o = { x: X, y: (ground(X, Z)?.y ?? 63) + 1, z: Z }; try { dim.runCommand(`execute positioned ${o.x} ${o.y} ${o.z} run ${q.command.replace(/^\//, '')}`); } catch (e) { say('NOTE', `Befehl "${q.command}": ${e.message || e}`); } }
  if (++t > C.ticks) { on = false; if (frames.length) say('TICKS', frames); say('DONE', { t }); }
}, 1);
