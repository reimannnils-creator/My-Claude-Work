// The player of a take: Mojang's own simulated player walks a given way with the game's physics. The look is the "mouse" and is written down as it is given.
import { ItemStack, GameMode } from '@minecraft/server';
import * as gametest from '@minecraft/server-gametest';

const RAD = Math.PI / 180, wrap = a => ((a + 180) % 360 + 360) % 360 - 180, quiet = f => { try { return f(); } catch { return undefined; } };
const PASS = /^minecraft:(air|.*(grass|fern|flower|sapling|rail|torch|carpet|sign|button|pressure_plate|tulip|orchid|allium|bluet|daisy|poppy|dandelion|cornflower|lily_of_the_valley|bush|vine|snow_layer|wheat|carrots|potatoes|beetroot))$/;

/** o: {name, at, yaw, held, armor, mode, way}; env: {dim, origin: {x, y, z}, ground(x, z), note(text), swing(), player(name)}. Returns {e, name, look(): [yaw, pitch], tick()}.
 * Way step: {to, sprint, sneak, look, held, jump, swing, wait, command, chat, attack, use}. command runs as this player, attack takes a player name or an entity id. */
export function enter(o, env) {
  const { dim, origin: C } = env, spot = (x, z, y) => ({ x: C.x + x + .5, y: y ?? (env.ground(C.x + x, C.z + z)?.y ?? C.y - 1) + 1, z: C.z + z + .5 }), start = spot(...(o.at || [0, 0])), name = o.name || 'Steve';
  const p = gametest.spawnSimulatedPlayer({ dimension: dim, ...start }, name, GameMode[o.mode || 'Survival'] ?? GameMode.Survival), full = i => i.includes(':') ? i : 'minecraft:' + i;
  if (o.held) try { p.setItem(new ItemStack(full(o.held), 1), 0, true); } catch (e) { env.note(`Hand "${o.held}": ${e.message || e}`); }
  const eq = quiet(() => p.getComponent('minecraft:equippable')); ['Head', 'Chest', 'Legs', 'Feet'].forEach((s, i) => { const a = o.armor?.[i]?.item || o.armor?.[i]; if (a) try { eq.setEquipment(s, new ItemStack(full(a), 1)); } catch (e) { env.note(`Rüstung "${a}": ${e.message || e}`); } });
  let yaw = o.yaw ?? 0, pitch = o.pitch ?? 8, vy = 0, vp = 0, wish = [yaw, pitch], step = 0, wait = 0, path = null, sprint = false, stuck = 0, last = null, goal = null, watch = null; const way = o.way || [];
  const aim = q => { const l = p.location, d = [q.x - l.x, q.y - l.y - 1.62, q.z - l.z]; return [Math.atan2(-d[0], d[2]) / RAD, -Math.atan2(d[1], Math.hypot(d[0], d[2])) / RAD]; };
  const seen = new Map(), key = (x, y, z) => x + ',' + y + ',' + z, at = (x, y, z) => { const k = key(x, y, z); let v = seen.get(k); if (v === undefined) { const b = quiet(() => dim.getBlock({ x, y, z })), n = b?.typeId || ''; v = !b ? 3 : b.isLiquid ? 2 : PASS.test(n) ? 0 : /farmland|cactus|fire|magma|fence|wall|_pane|glass$|berry_bush|leaves/.test(n) ? 3 : /_path$/.test(n) ? 4 : 1; seen.set(k, v); } return v; }; // 0 free, 1 floor, 2 liquid, 3 keep off, 4 street
  const stand = (x, y, z) => { for (const d of [0, 1, -1, -2]) { const f = at(x, y + d - 1, z); if ((f === 1 || f === 4) && !at(x, y + d, z) && !at(x, y + d + 1, z) && (d < 1 || !at(x, y + d + 1, z))) return [y + d, f]; } return null; };
  function search(from, to) { // shortest way on foot, streets first, away from walls and edges
    const A = [Math.floor(from.x), Math.floor(from.y + .3), Math.floor(from.z)], X = Math.floor(to.x), Z = Math.floor(to.z), open = [[0, ...A]], cost = new Map([[key(...A), 0]]), back = new Map(); let n = 0;
    while (open.length && n++ < 9000) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [, x, y, z] = open[m]; open[m] = open[open.length - 1]; open.pop(); const k = key(x, y, z); if (x === X && z === Z) { const L = [[x, y, z]]; let c = k; while (back.has(c)) { L.unshift(back.get(c)); c = key(...back.get(c)); } return L; }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const s = stand(x + dx, y, z + dz); if (!s) continue; if (dx && dz) { const u = stand(x + dx, y, z), v = stand(x, y, z + dz); if (!u || !v || u[0] !== y || v[0] !== y || s[0] !== y) continue; }
        let c = (dx && dz ? 1.414 : 1) * (s[1] === 4 ? 1 : 1.6) + Math.abs(s[0] - y) * 1.2; for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!stand(x + dx + ex, s[0], z + dz + ez)) c += .6;
        const q = key(x + dx, s[0], z + dz), g = cost.get(k) + c; if (g < (cost.get(q) ?? 1e9) - 1e-6) { cost.set(q, g); back.set(q, [x, y, z]); open.push([g + Math.hypot(X - x - dx, Z - z - dz), x + dx, s[0], z + dz]); }
      }
    } return null;
  }
  function route(to) {
    const l = p.location, L = search(l, to); if (!L) env.note(`Spieler: kein freier Weg nach ${Math.floor(to.x - C.x)}, ${Math.floor(to.z - C.z)}, er geht geradeaus`);
    let pts = [{ x: l.x, y: l.y, z: l.z }, ...(L || []).slice(1, -1).map(([x, y, z]) => ({ x: x + .5, y, z: z + .5 })), to]; const free = pts.map(q => { const X = Math.floor(q.x), Y = Math.floor(q.y + .3), Z = Math.floor(q.z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (stand(X + a, Y, Z + b)?.[0] !== Y) return false; return true; });
    for (let r = 0; r < 3; r++) pts = pts.map((q, i) => free[i] && i && i < pts.length - 1 ? { x: (pts[i - 1].x + q.x * 2 + pts[i + 1].x) / 4, y: q.y, z: (pts[i - 1].z + q.z * 2 + pts[i + 1].z) / 4 } : q); // corners rounded like someone who looks ahead
    const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); return { pts, s, at: 0 };
  }
  const along = (r, d) => { const L = r.pts, k = Math.min(r.s[r.s.length - 1], d); let i = 1; while (i < L.length - 1 && r.s[i] < k) i++; const f = Math.max(0, Math.min(1, (k - r.s[i - 1]) / (r.s[i] - r.s[i - 1] || 1))), a = L[i - 1], b = L[i]; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }; };
  const wall = (dx, dz) => { const l = p.location, b = quiet(() => dim.getBlock({ x: l.x + dx * .75, y: l.y + .05, z: l.z + dz * .75 })), a = quiet(() => b.above(1)), up = quiet(() => b.above(2)); return b && !b.isLiquid && !PASS.test(b.typeId) && !/slab|stairs|farmland|path/.test(b.typeId) && (!a || PASS.test(a.typeId)) && (!up || PASS.test(up.typeId)); };
  function next() { // one entry of the way after the other
    if (step >= way.length) { p.stopMoving(); path = null; return false; } const w = Array.isArray(way[step]) ? { to: way[step] } : way[step]; step++;
    if (w.sneak !== undefined) p.isSneaking = !!w.sneak; if (w.look !== undefined) watch = w.look; if (w.held) quiet(() => p.setItem(new ItemStack(full(w.held), 1), 0, true)); if (w.jump) p.jump(); if (w.swing) { p.attack(); env.swing(); }
    if (w.command) try { p.runCommand(w.command.replace(/^\//, '')); } catch (e) { env.note(`${name}: Befehl "${w.command}": ${e.message || e}`); }
    if (w.chat) try { p.chat(w.chat); env.said(w.chat); } catch (e) { env.note(`${name}: Chat: ${e.message || e}`); }
    if (w.attack) { const m = env.player(w.attack) || quiet(() => dim.getEntities({ type: full(w.attack), location: p.location, closest: 1 })[0]); if (m) { try { p.attackEntity(m); env.swing(); } catch (e) { env.note(`${name}: Angriff: ${e.message || e}`); } } else env.note(`${name}: kein Ziel "${w.attack}"`); }
    if (w.use) try { p.useItemInSlot(p.selectedSlotIndex ?? 0); env.swing(); } catch (e) { env.note(`${name}: Benutzen: ${e.message || e}`); }
    if (w.to) { path = route(goal = spot(...w.to)); sprint = !!w.sprint; stuck = 0; } else { path = null; p.stopMoving(); p.isSprinting = false; } wait = Math.round((w.wait ?? (w.to ? 0 : w.jump ? .7 : w.swing || w.attack || w.use ? .3 : 0)) * 20); return true;
  }
  function tick() {
    const l = p.location; if (path) {
      let best = 1e9, at = path.at; for (let d = path.at; d <= Math.min(path.at + 3, path.s[path.s.length - 1]) + .01; d += .1) { const q = along(path, d), e = Math.hypot(q.x - l.x, q.z - l.z); if (e < best) { best = e; at = d; } } path.at = at; const end = path.s[path.s.length - 1];
      if (end - at < .35) { path = null; } else {
        const go = along(path, at + .9), far = along(path, at + 4), dx = go.x - l.x, dz = go.z - l.z, n = Math.hypot(dx, dz) || 1; if (p.isSprinting !== sprint) p.isSprinting = sprint; p.move(dx / n, dz / n, 1);
        const moved = last ? Math.hypot(l.x - last.x, l.z - last.z) : 1; stuck = moved < .03 ? stuck + 1 : 0; if (p.isOnGround && (wall(dx / n, dz / n) || stuck > 3)) p.jump(); if (stuck && stuck % 12 === 0) { seen.clear(); path = route(goal); } if (stuck > 60) { env.note(`Spieler hängt fest bei ${Math.round(l.x - C.x)}, ${Math.round(l.z - C.z)}`); path = null; }
        if (end - at > 1.2) wish = [Math.atan2(-(far.x - l.x), far.z - l.z) / RAD, Math.max(-12, Math.min(22, 7 - Math.atan2(far.y - l.y, 4) / RAD * .5))];
      }
    }
    if (!path) { if (wait > 0) wait--; else while (next() && !path && !wait); }
    if (watch) { if (typeof watch === 'string') { const m = env.player(watch) || quiet(() => dim.getEntities({ type: full(watch), location: l, closest: 1 })[0]); if (m) wish = aim({ ...m.location, y: m.location.y + .8 }); } else if (watch.length === 2) wish = watch; else wish = aim({ x: C.x + watch[0], y: C.y + watch[1], z: C.z + watch[2] }); }
    const h = 1 / 20, k = 34, c = 11; vy += (wrap(wish[0] - yaw) * k - vy * c) * h; vp += ((wish[1] - pitch) * k - vp * c) * h; yaw = wrap(yaw + vy * h); pitch = Math.max(-89, Math.min(89, pitch + vp * h)); quiet(() => p.setBodyRotation(yaw)); last = { ...l };
  }
  return { e: p, name, look: () => [yaw, pitch], tick };
}
