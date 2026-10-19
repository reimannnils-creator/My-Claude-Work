// Bosse: Angriffsbibliothek, Boss-KI mit Phasen, Boss-Definitionen.

const BOSS_DEFS = {};
function regBoss(o) { BOSS_DEFS[o.id] = o; return o; }

// Angriffe: run(e, t, o) -> Dauer in s (Boss ist währenddessen beschäftigt)
const BOSS_ATTACKS = {
  slam(e, t, o = {}) { const r = (o.r || 4) * Math.max(1, e.scale * 0.7); e.atkInfo = { kind: 'slam', t: 0, dur: (o.w || 1.1) + 0.5 }; telegraph({ type: 'circle', x: e.x + Math.sin(e.yaw) * (o.off || 1.5), z: e.z + Math.cos(e.yaw) * (o.off || 1.5), y: e.y, r, dur: o.w || 1.1, src: e, onDone: (tg) => { FX.ring(tg.x, tg.y + 0.2, tg.z, 0.5, 30, { out: r * 3, life: 0.4, size: 0.3, col: o.col || [1, 0.85, 0.6] }); FX.debris(tg.x, tg.y, tg.z, 14, e.type.debris || [0.5, 0.45, 0.4], { speed: 5 }); for (const h of entitiesNear(tg.x, tg.z, r, (q) => q.team === TEAM.HERO)) dealDamage(h, e.dmg * (o.m || 1.4), { src: e, kind: 'melee', knock: 9, status: o.status }); AUDIO.play('slam', 1); G.shake = Math.max(G.shake, 0.5); } }); return (o.w || 1.1) + 0.7; },
  sweep(e, t, o = {}) { const r = (o.r || 5) * Math.max(1, e.scale * 0.6); e.face(t, 30); e.atkInfo = { kind: 'sweep', t: 0, dur: (o.w || 0.9) + 0.4 }; telegraph({ type: 'cone', x: e.x, z: e.z, y: e.y, r, ang: e.yaw, arc: (o.arc || 140) * Math.PI / 180, dur: o.w || 0.9, src: e, onDone: (tg) => { for (const h of entitiesNear(e.x, e.z, r, (q) => q.team === TEAM.HERO)) if (inShape(h, tg)) dealDamage(h, e.dmg * (o.m || 1.2), { src: e, kind: 'melee', knock: 8, status: o.status }); AUDIO.play('swingHeavy', 1); } }); return (o.w || 0.9) + 0.6; },
  charge(e, t, o = {}) { const ang = e.angleTo(t); e.yaw = ang; const len = o.len || 16; telegraph({ type: 'line', x: e.x, z: e.z, y: e.y, ang, len, w: (o.w2 || 2.4) * Math.max(1, e.scale * 0.6), dur: o.w || 1.0, src: e, onDone: () => { e.data.charge = { t: 0, dur: len / 22, dx: Math.sin(ang), dz: Math.cos(ang), hit: new Set() }; AUDIO.play('roar', 0.7, 1.3); } }); return (o.w || 1.0) + len / 22 + 0.5; },
  volley(e, t, o = {}) { e.castT = 0.01; const n = o.n || 3; for (let k = 0; k < n; k++) setTimeout(() => { if (!e.alive || !G.run) return; e.face(t, 99); e.shoot(Object.assign({ kind: 'orb', speed: 15, col: o.col || [1, 0.5, 0.2], size: 0.45, count: o.count || 5, spread: o.spread || 0.25, light: [4, 1.5, 0.7, 0.3], sound: 'magic', status: o.status }, o.proj || {})); }, 300 + k * (o.gap || 380)); return 0.5 + n * (o.gap || 0.38) / 1 * 0.001 * 1000 + 0.6; },
  rain(e, t, o = {}) { e.castT = 0.01; const n = o.n || 8; for (let k = 0; k < n; k++) setTimeout(() => { if (!e.alive || !G.run || !G.player) return; const p = G.player; const x = p.x + rnd.range(-5, 5) + (k === 0 ? 0 : 0), z = p.z + rnd.range(-5, 5); const y = G.run.world.groundAt(x, z, p.y + 6); telegraph({ type: 'circle', x, z, y, r: o.r || 2.2, dur: o.w || 1.2, col: o.col || [1, 0.45, 0.1], onDone: () => { explode(x, y, z, o.r || 2.2, e.dmg * (o.m || 1.1), { src: e, notTeam: TEAM.ENEMY, col: o.col || [1, 0.5, 0.2], status: o.status, knock: 5 }); } }); FX.add({ x, y: y + 16, z, vy: -12, life: (o.w || 1.2), size: 0.8, col: o.col || [1, 0.5, 0.2] }); }, k * (o.gap || 220)); return 1.4 + n * 0.22; },
  summon(e, t, o = {}) { e.castT = 0.01; AUDIO.play('summon', 1); const n = o.n || 3; for (let k = 0; k < n; k++) { const a = k / n * TAU + rnd(); const x = e.x + Math.cos(a) * 4, z = e.z + Math.sin(a) * 4; const id = Array.isArray(o.id) ? rnd.pick(o.id) : (o.id || 'moderling'); spawnEnemy(id, x, z, { spawnFx: true, aggro: true, noDrops: true, elite: o.elite && k === 0 }); } return 1.6; },
  nova(e, t, o = {}) { e.atkInfo = { kind: 'roar', t: 0, dur: 1.4 }; const rings = o.rings || 1; for (let k = 0; k < rings; k++) setTimeout(() => { if (!e.alive || !G.run) return; G.run.waves.push({ x: e.x, z: e.z, y: e.y, r: 0.5, speed: o.speed || 9, max: o.max || 18, dmg: e.dmg * (o.m || 0.9), col: o.col || [1, 0.4, 0.8], src: e, hit: new Set(), status: o.status }); AUDIO.play('whoosh', 1); }, 700 + k * 650); telegraph({ type: 'circle', x: e.x, z: e.z, y: e.y, r: 2.5, dur: 0.7, src: e, col: o.col || [1, 0.4, 0.8] }); return 1.2 + rings * 0.65; },
  beam(e, t, o = {}) { e.castT = 0.01; const dur = o.dur || 3, len = o.len || 14, rate = (o.rate || 1.1) * (rnd() < 0.5 ? 1 : -1); let ang = e.angleTo(t) - rate * dur * 0.4; telegraph({ type: 'line', x: e.x, z: e.z, y: e.y, ang, len, w: 1.6, dur: 0.9, src: e, col: o.col || [1, 0.3, 0.9], onDone: () => { G.run.beams.push({ e, ang, rate, t: 0, dur, len, dmg: e.dmg * (o.m || 0.35), col: o.col || [1, 0.4, 0.9] }); AUDIO.play('zap', 1); } }); return 0.9 + dur + 0.4; },
  spikes(e, t, o = {}) { const lines = o.lines || 3, base = e.angleTo(t); for (let l = 0; l < lines; l++) { const ang = base + (l - (lines - 1) / 2) * (o.spread || 0.35); ENEMY_SPELLS.fangs({ x: e.x, z: e.z, y: e.y, dmg: e.dmg * (o.m || 1), angleTo: () => ang, alive: true }, { x: e.x + Math.sin(ang) * 10, z: e.z + Math.cos(ang) * 10 }); } e.atkInfo = { kind: 'slam', t: 0, dur: 1.2 }; return 1.6; },
  leap(e, t, o = {}) { const tx = t.x, tz = t.z, ty = t.y; telegraph({ type: 'circle', x: tx, z: tz, y: ty, r: o.r || 3.5, dur: o.w || 1.3, col: [1, 0.3, 0.2], onDone: (tg) => { e.x = tx; e.z = tz; e.y = G.run.world.groundAt(tx, tz, ty + 4); explode(tx, e.y, tz, o.r || 3.5, e.dmg * (o.m || 1.5), { src: e, notTeam: TEAM.ENEMY, col: [0.8, 0.7, 0.6], knock: 10 }); G.shake = 0.7; } }); e.data.leapT = { t: 0, dur: o.w || 1.3, fx: e.x, fz: e.z, tx, tz }; return (o.w || 1.3) + 0.6; },
  spin(e, t, o = {}) { e.data.spin = { t: 0, dur: o.dur || 2.5 }; telegraph({ type: 'circle', x: e.x, z: e.z, y: e.y, r: (o.r || 3.5), dur: 0.8, src: e, follow: true }); return (o.dur || 2.5) + 1.0; },
  zone(e, t, o = {}) { e.castT = 0.01; const n = o.n || 3; for (let k = 0; k < n; k++) { const x = t.x + rnd.range(-4, 4), z = t.z + rnd.range(-4, 4), y = G.run.world.groundAt(x, z, t.y + 3); telegraph({ type: 'circle', x, z, y, r: o.r || 2.6, dur: 0.9, col: o.col || [0.4, 1, 0.2], onDone: () => spawnZone({ x, y, z, r: o.r || 2.6, life: o.life || 5, team: TEAM.HERO, tick: 0.5, decal: { type: 1, col: o.col || [0.4, 1, 0.2], a: 0.5, p: 1 }, onTick: (h) => { dealDamage(h, e.dmg * 0.25, { src: e, kind: o.kind || 'poison', noKnock: true, status: o.status }); } }) }); } return 1.4; },
  teleport(e, t, o = {}) { FXK.spawn(e.x, e.y, e.z, o.col || [0.8, 0.4, 1]); const room = G.run.bossRoom; const a = rnd() * TAU, d = rnd.range(3, room ? room.r * 0.7 : 8); const cx = room ? room.x : t.x, cz = room ? room.z : t.z; const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; const g = G.run.world.groundAt(x, z, e.y + 5); e.x = x; e.z = z; e.y = g; FXK.spawn(x, g, z, o.col || [0.8, 0.4, 1]); AUDIO.play('portal', 0.7); return 0.6; },
  breath(e, t, o = {}) { e.face(t, 99); e.atkInfo = { kind: 'breath', t: 0, dur: 2.4 }; const ang = e.yaw; telegraph({ type: 'cone', x: e.x, z: e.z, y: e.y, r: o.r || 9, ang, arc: 0.9, dur: 0.9, src: e, col: o.col || [1, 0.5, 1], onDone: () => { G.run.beams.push({ e, ang, rate: 0, t: 0, dur: 1.4, len: o.r || 9, dmg: e.dmg * 0.3, col: o.col || [1, 0.5, 1], cone: 0.9 }); AUDIO.play('fire', 1); } }); return 2.6; },
};

// Boss-KI: wählt Angriffe aus der aktuellen Phase
ENEMY_AI.boss = {
  update(e, dt) {
    const t = e.target, B = e.type.bossDef; if (!t) return [0, 0];
    if (!e.data.init) { e.data.init = true; e.data.phase = 0; e.data.busy = 1.5; e.data.cds = {}; }
    // Phasenwechsel
    const hpf = e.hp / e.maxHp;
    const nextPhase = B.phases.findIndex((p, i) => i > e.data.phase && hpf <= p.hp);
    if (nextPhase > 0) {
      e.data.phase = nextPhase; e.data.busy = 2.2; e.invuln = 1.8; e.atkInfo = { kind: 'roar', t: 0, dur: 2 };
      AUDIO.play('roar', 1, 0.9); G.shake = 0.8; FX.ring(e.x, e.y + 0.5, e.z, 1, 40, { out: 12, life: 0.6, size: 0.35, col: B.col || [1, 0.4, 0.4] });
      UI.toast(B.phases[nextPhase].msg || `${B.name} wird wütend!`, 'warn');
      const ph = B.phases[nextPhase]; if (ph.onEnter) ph.onEnter(e); if (ph.speed) e.speedMul = ph.speed;
    }
    // laufende Spezialbewegungen
    if (e.data.charge) { const C = e.data.charge; C.t += dt; for (const o of entitiesNear(e.x, e.z, 1.8 * e.scale, (x) => x.team === TEAM.HERO)) if (!C.hit.has(o.id)) { C.hit.add(o.id); dealDamage(o, e.dmg * 1.4, { src: e, kind: 'melee', knock: 12 }); } if (C.t > C.dur) e.data.charge = null; else return [C.dx * 3.6, C.dz * 3.6]; }
    if (e.data.spin) { const S2 = e.data.spin; S2.t += dt; e.yaw += dt * 12; e.atkInfo = { kind: 'tail', t: (S2.t % 0.6) / 0.6, dur: 1 }; if ((S2.tick = (S2.tick || 0) - dt) <= 0) { S2.tick = 0.3; for (const o of entitiesNear(e.x, e.z, 3.5 * Math.max(1, e.scale * 0.6), (x) => x.team === TEAM.HERO)) dealDamage(o, e.dmg * 0.5, { src: e, kind: 'melee', knock: 6 }); FX.ring(e.x, e.y + 1, e.z, 2, 12, { out: 4, life: 0.3, size: 0.2, col: [1, 1, 0.9] }); } if (S2.t > S2.dur) e.data.spin = null; else { const d = Math.hypot(t.x - e.x, t.z - e.z) || 1; return [(t.x - e.x) / d * 0.8, (t.z - e.z) / d * 0.8]; } }
    if (e.data.leapT) { const L = e.data.leapT; L.t += dt; const k = clamp(L.t / L.dur, 0, 1); e.x = lerp(L.fx, L.tx, k); e.z = lerp(L.fz, L.tz, k); e.y += Math.sin(k * Math.PI) * 0.2; if (k >= 1) e.data.leapT = null; return [0, 0]; }
    e.data.busy -= dt;
    for (const k in e.data.cds) e.data.cds[k] -= dt;
    if (e.data.busy > 0) { if (!e.atkInfo) e.face(t, 3); return [0, 0]; }
    const ph = B.phases[e.data.phase];
    const d = e.dist(t);
    const opts = ph.attacks.filter((a) => (e.data.cds[a.id + a.k] || 0) <= 0 && d >= (a.min || 0) && d <= (a.max || 99));
    if (opts.length && rnd() < 0.8) {
      const a = rnd.weighted(opts, (x) => x.w || 1);
      e.data.cds[a.id + a.k] = a.cd || 4;
      e.face(t, 99);
      const dur = BOSS_ATTACKS[a.id](e, t, a);
      e.data.busy = dur * (ph.speed ? 1 / ph.speed : 1);
      return [0, 0];
    }
    // annähern / Abstand halten
    if (d > (B.keep || 3)) return e.steerTo(t.x, t.z);
    e.face(t, 4); return [0, 0];
  },
};

// Schockwellen-Ringe und Strahlen (vom Run aktualisiert)
function updateBossFx(dt) {
  const run = G.run;
  for (const w of run.waves) {
    w.r += w.speed * dt;
    if (w.r > w.max) { w.dead = true; continue; }
    for (const h of entitiesNear(w.x, w.z, w.r + 1, (q) => q.team === TEAM.HERO)) {
      const d = Math.hypot(h.x - w.x, h.z - w.z);
      if (Math.abs(d - w.r) < 0.7 && !w.hit.has(h.id) && h.y - w.y < 0.9) { w.hit.add(h.id); dealDamage(h, w.dmg, { src: w.src, kind: 'artifact', knock: 6, status: w.status }); }
    }
    for (let i = 0; i < 6; i++) { const a = rnd() * TAU; FX.add({ x: w.x + Math.cos(a) * w.r, y: w.y + 0.3, z: w.z + Math.sin(a) * w.r, vy: 1, life: 0.3, size: 0.3, col: w.col, shape: 1 }); }
  }
  run.waves = run.waves.filter((w) => !w.dead);
  for (const b of run.beams) {
    b.t += dt; b.ang += b.rate * dt;
    if (b.t > b.dur || !b.e.alive) { b.dead = true; continue; }
    const e = b.e, sx = e.x, sz = e.z, fx = Math.sin(b.ang), fz = Math.cos(b.ang);
    b.tick = (b.tick || 0) - dt;
    for (const h of entitiesNear(sx, sz, b.len, (q) => q.team === TEAM.HERO)) {
      const dx = h.x - sx, dz = h.z - sz, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      const ok = b.cone ? (along > 0 && Math.abs(angDiff(b.ang, Math.atan2(dx, dz))) < b.cone / 2) : (along > 0 && along < b.len && side < 0.9);
      if (ok && b.tick <= 0) dealDamage(h, b.dmg, { src: e, kind: 'artifact', noKnock: true });
    }
    if (b.tick <= 0) b.tick = 0.25;
    for (let i = 0; i < 10; i++) { const u = rnd() * b.len, sp = b.cone ? (rnd() - 0.5) * b.cone * u : 0; FX.add({ x: sx + Math.sin(b.ang + (b.cone ? sp / Math.max(u, 1) : 0)) * u, y: e.y + 1.2 + rnd.range(-0.3, 0.3), z: sz + Math.cos(b.ang + (b.cone ? sp / Math.max(u, 1) : 0)) * u, life: 0.2, size: 0.35, size2: 0.05, col: b.col, shape: 1 }); }
    run.dynLights.push([sx + fx * b.len * 0.5, e.y + 1.2, sz + fz * b.len * 0.5, b.len * 0.7, b.col[0] * 2, b.col[1] * 2, b.col[2] * 2]);
  }
  run.beams = run.beams.filter((b) => !b.dead);
}

// ---------- Boss-Definitionen ----------
function bossEnemy(id, o) { return regEnemy(Object.assign({ id: 'boss_' + id, ai: 'boss', boss: true, knockRes: 0.95, xp: 400, ess: 30, gold: 120, aggroR: 40, loot: 1 }, o)); }

regBoss({ id: 'dornenwaechter', name: 'Der Dornenwächter', title: 'Hüter des alten Hains', col: [0.7, 1, 0.3], song: 'boss', keep: 3,
  phases: [
    { hp: 1, attacks: [{ id: 'slam', w: 3, cd: 3, max: 6 }, { id: 'sweep', w: 3, cd: 3, max: 6, k: 'a' }, { id: 'spikes', w: 2, cd: 5, min: 3, lines: 3 }] },
    { hp: 0.66, msg: 'Der Dornenwächter ruft seine Brut!', attacks: [{ id: 'slam', w: 2, cd: 3, max: 6 }, { id: 'spikes', w: 3, cd: 4, lines: 5 }, { id: 'summon', w: 2, cd: 10, id2: 0, n: 3, idList: true, idp: 'moderling' }, { id: 'zone', w: 2, cd: 7, col: [0.5, 0.8, 0.2], kind: 'poison', status: [['poison', 2, 3]] }] },
    { hp: 0.33, msg: 'Dornen brechen aus dem Boden!', speed: 1.25, attacks: [{ id: 'spikes', w: 3, cd: 3, lines: 7, spread: 0.5 }, { id: 'nova', w: 2, cd: 7, col: [0.6, 1, 0.3], rings: 2 }, { id: 'slam', w: 2, cd: 3, max: 6 }, { id: 'summon', w: 1, cd: 12, n: 4 }] },
  ] });
bossEnemy('dornenwaechter', { name: 'Der Dornenwächter', model: () => treantDef({ scale: 1.5, col: '#5a3a24', leaf: '#3f8a2a', glow: '#c8ff50', thorn: '#a03a5a' }), hp: 1300, dmg: 16, speed: 2.4, radius: 1.6, height: 5.4, debris: [[0.35, 0.25, 0.15], [0.3, 0.6, 0.2]] });
BOSS_DEFS.dornenwaechter.enemy = 'boss_dornenwaechter';

regBoss({ id: 'spinnerin', name: 'Die Schattenspinnerin', title: 'Königin des Nebelforsts', col: [0.7, 0.4, 1], song: 'boss', keep: 5,
  phases: [
    { hp: 1, attacks: [{ id: 'leap', w: 3, cd: 6, min: 4, r: 3.5 }, { id: 'volley', w: 3, cd: 4, col: [0.95, 0.95, 0.95], proj: { onHit: (o) => o.addStatus('webbed', 1.2, 1) }, count: 3, n: 2 }, { id: 'sweep', w: 2, cd: 3, max: 5, arc: 120 }] },
    { hp: 0.6, msg: 'Junge Spinnen schlüpfen!', attacks: [{ id: 'summon', w: 3, cd: 9, n: 4, id: 'summon', idList: true }, { id: 'zone', w: 3, cd: 6, col: [0.5, 1, 0.3], status: [['poison', 2, 4]] }, { id: 'leap', w: 2, cd: 5, min: 4 }, { id: 'volley', w: 2, cd: 4, count: 5 }] },
    { hp: 0.3, msg: 'Die Spinnerin rast!', speed: 1.3, attacks: [{ id: 'leap', w: 3, cd: 3.5, min: 3 }, { id: 'zone', w: 2, cd: 5, n: 4, status: [['poison', 2, 5]] }, { id: 'volley', w: 2, cd: 3, count: 7, n: 3 }] },
  ] });
bossEnemy('spinnerin', { name: 'Die Schattenspinnerin', model: () => bugDef({ scale: 3.2, col: '#2a2236', col2: '#5a3a7a', eyes: '#d060ff', eyeCount: 6, pincers: '#4a2a5a', shellEm: 0.2 }), hp: 1500, dmg: 18, speed: 4.2, radius: 2.2, height: 2.8, debris: [[0.2, 0.15, 0.25]] });
BOSS_DEFS.spinnerin.enemy = 'boss_spinnerin';

regBoss({ id: 'sandkoloss', name: 'Der Sandkoloss', title: 'Herr der Dünen', col: [1, 0.8, 0.4], song: 'boss', keep: 3,
  phases: [
    { hp: 1, attacks: [{ id: 'slam', w: 3, cd: 3, max: 6, r: 4.5 }, { id: 'charge', w: 2, cd: 7, min: 6 }, { id: 'rain', w: 2, cd: 7, n: 6, col: [0.9, 0.7, 0.4] }] },
    { hp: 0.6, msg: 'Ein Sandsturm zieht auf!', attacks: [{ id: 'nova', w: 3, cd: 6, col: [1, 0.8, 0.4], rings: 2 }, { id: 'charge', w: 2, cd: 6, min: 5 }, { id: 'rain', w: 2, cd: 6, n: 10, col: [0.9, 0.7, 0.4] }, { id: 'slam', w: 2, cd: 3, max: 6, r: 5 }] },
    { hp: 0.3, msg: 'Der Koloss zerfällt – und wird schneller!', speed: 1.35, attacks: [{ id: 'charge', w: 3, cd: 4, min: 4 }, { id: 'nova', w: 2, cd: 5, rings: 3, col: [1, 0.8, 0.4] }, { id: 'summon', w: 1, cd: 12, id: 'summon', n: 3 }] },
  ] });
bossEnemy('sandkoloss', { name: 'Der Sandkoloss', model: () => golemDef({ scale: 1.7, col: '#d6b878', col2: '#b8613a', glow: '#ffcf60', spikes: '#e7cf95' }), hp: 1800, dmg: 20, speed: 2.6, radius: 1.8, height: 4.8, debris: [[0.85, 0.72, 0.45]] });
BOSS_DEFS.sandkoloss.enemy = 'boss_sandkoloss';

regBoss({ id: 'eisherold', name: 'Der Eisherold', title: 'Stimme des ewigen Winters', col: [0.6, 0.9, 1], song: 'boss', keep: 7,
  phases: [
    { hp: 1, attacks: [{ id: 'volley', w: 3, cd: 3.5, col: [0.6, 0.9, 1], status: [['slow', 2, 1]], count: 5 }, { id: 'nova', w: 2, cd: 6, col: [0.6, 0.9, 1], status: [['slow', 3, 1]] }, { id: 'teleport', w: 1, cd: 6, col: [0.6, 0.9, 1] }] },
    { hp: 0.6, msg: 'Der Herold ruft den Frost!', attacks: [{ id: 'beam', w: 3, cd: 8, col: [0.6, 0.9, 1] }, { id: 'summon', w: 2, cd: 10, n: 3, id: 'summon' }, { id: 'volley', w: 2, cd: 3, count: 7, col: [0.6, 0.9, 1] }, { id: 'teleport', w: 1, cd: 5 }] },
    { hp: 0.3, msg: 'Ein Schneesturm tobt!', speed: 1.3, attacks: [{ id: 'rain', w: 3, cd: 5, n: 12, col: [0.7, 0.9, 1], status: [['slow', 2, 1]] }, { id: 'beam', w: 2, cd: 6, col: [0.6, 0.9, 1], dur: 4 }, { id: 'nova', w: 2, cd: 5, rings: 3, col: [0.6, 0.9, 1] }] },
  ] });
bossEnemy('eisherold', { name: 'Der Eisherold', model: () => humanoidDef({ scale: 1.9, skin: '#b8d8f0', shirt: '#d8ecff', sleeve: '#a8c8f0', pants: '#6a8ab0', robe: '#c8e0ff', hat: 'krone', hatCol: '#80d8ff', eyes: '#60f0ff', eyeEm: 2, cape: '#5a8ad0', capeEm: 0.2, shoulders: '#e8f4ff', glowCore: '#80f0ff' }), weapon: 'stab', weaponCol: { glow: '#80e8ff', wood: '#a0c0e0' }, hp: 1600, dmg: 19, speed: 2.8, radius: 1.0, height: 4.6, debris: [[0.8, 0.9, 1]] });
BOSS_DEFS.eisherold.enemy = 'boss_eisherold';

regBoss({ id: 'moorhexe', name: 'Die Moorhexe', title: 'Brauerin der Fäulnis', col: [0.5, 1, 0.3], song: 'boss', keep: 7,
  phases: [
    { hp: 1, attacks: [{ id: 'zone', w: 3, cd: 5, status: [['poison', 2, 4]] }, { id: 'volley', w: 2, cd: 4, col: [0.5, 1, 0.3], proj: { homing: 1.2 }, count: 3 }, { id: 'teleport', w: 2, cd: 5, col: [0.5, 1, 0.3] }] },
    { hp: 0.6, msg: 'Der Kessel brodelt über!', attacks: [{ id: 'summon', w: 3, cd: 9, n: 4, id: 'summon' }, { id: 'zone', w: 2, cd: 4, n: 4 }, { id: 'rain', w: 2, cd: 6, n: 8, col: [0.5, 1, 0.3], status: [['poison', 3, 4]] }, { id: 'teleport', w: 1, cd: 4 }] },
    { hp: 0.3, msg: 'Die Hexe wird zum Sumpf!', speed: 1.3, attacks: [{ id: 'nova', w: 2, cd: 5, rings: 2, col: [0.5, 1, 0.3], status: [['poison', 2, 4]] }, { id: 'zone', w: 3, cd: 3, n: 5 }, { id: 'volley', w: 2, cd: 3, count: 6, proj: { homing: 1.5 } }] },
  ] });
bossEnemy('moorhexe', { name: 'Die Moorhexe', model: () => humanoidDef({ scale: 1.7, skin: '#8aa86a', shirt: '#3a4a2a', sleeve: '#4a5a32', pants: '#2a3020', robe: '#3a4a2a', hat: 'spitz', hatCol: '#2a2a3a', nose: '#7a985a', eyes: '#c0ff40', eyeEm: 2, hair: '#5a6a5a', longHair: true, belt: '#6a4a2a' }), weapon: 'stab', weaponCol: { glow: '#a0ff40', wood: '#4a3a2a' }, hp: 1700, dmg: 18, speed: 3, radius: 0.9, height: 4.0, debris: [[0.4, 0.6, 0.2]] });
BOSS_DEFS.moorhexe.enemy = 'boss_moorhexe';

regBoss({ id: 'echofresser', name: 'Der Echofresser', title: 'Was in der Tiefe singt', col: [0.5, 0.8, 1], song: 'boss', keep: 4,
  phases: [
    { hp: 1, attacks: [{ id: 'nova', w: 3, cd: 5, col: [0.5, 0.8, 1], rings: 2 }, { id: 'charge', w: 2, cd: 6, min: 5 }, { id: 'slam', w: 2, cd: 3, max: 6 }] },
    { hp: 0.6, msg: 'Die Kristalle beginnen zu singen!', attacks: [{ id: 'rain', w: 3, cd: 6, n: 10, col: [0.5, 0.85, 1] }, { id: 'nova', w: 2, cd: 4, rings: 3, col: [0.5, 0.8, 1] }, { id: 'beam', w: 2, cd: 8, col: [0.5, 0.8, 1] }] },
    { hp: 0.3, msg: 'Ein ohrenbetäubendes Echo!', speed: 1.3, attacks: [{ id: 'nova', w: 3, cd: 3.5, rings: 4, col: [0.6, 0.9, 1] }, { id: 'charge', w: 2, cd: 5, min: 4 }, { id: 'summon', w: 1, cd: 10, id: 'summon', n: 4 }] },
  ] });
bossEnemy('echofresser', { name: 'Der Echofresser', model: () => golemDef({ scale: 1.6, col: '#3a3a5a', col2: '#5a8ad0', glow: '#80e0ff', spikes: '#80d8ff', spikeEm: 1 }), hp: 2000, dmg: 21, speed: 2.8, radius: 1.7, height: 4.5, debris: [[0.5, 0.8, 1], [0.25, 0.25, 0.35]] });
BOSS_DEFS.echofresser.enemy = 'boss_echofresser';

regBoss({ id: 'prismadrache', name: 'Der Prismadrache', title: 'Sammler des Lichts', col: [1, 0.5, 1], song: 'boss', keep: 6,
  phases: [
    { hp: 1, attacks: [{ id: 'breath', w: 3, cd: 6, max: 10, col: [1, 0.5, 1] }, { id: 'sweep', w: 2, cd: 4, max: 6, arc: 150 }, { id: 'spin', w: 1, cd: 9, max: 5 }] },
    { hp: 0.6, msg: 'Der Drache steigt auf!', attacks: [{ id: 'rain', w: 3, cd: 5, n: 12, col: [1, 0.5, 1] }, { id: 'breath', w: 2, cd: 6, col: [0.5, 0.9, 1] }, { id: 'summon', w: 1, cd: 12, id: 'summon', n: 3 }, { id: 'nova', w: 2, cd: 6, col: [1, 0.5, 1] }] },
    { hp: 0.3, msg: 'Licht in allen Farben!', speed: 1.3, attacks: [{ id: 'beam', w: 3, cd: 6, col: [1, 0.6, 1], dur: 4 }, { id: 'rain', w: 2, cd: 4, n: 14, col: [0.6, 0.8, 1] }, { id: 'breath', w: 2, cd: 5 }, { id: 'spin', w: 1, cd: 8 }] },
  ] });
bossEnemy('prismadrache', { name: 'Der Prismadrache', model: () => dragonDef({ scale: 1.1, col: '#7a5ad0', col2: '#f070c0', glow: '#80ffff' }), hp: 2300, dmg: 23, speed: 3.2, radius: 2.4, height: 5, debris: [[0.6, 0.4, 0.9], [1, 0.5, 0.8]], anim: {} });
BOSS_DEFS.prismadrache.enemy = 'boss_prismadrache';

regBoss({ id: 'morvaine', name: 'Morvaine, die Splitterkönigin', title: 'Herrin der Aschenzitadelle', col: [1, 0.3, 0.6], song: 'finalboss', keep: 6,
  phases: [
    { hp: 1, attacks: [{ id: 'volley', w: 3, cd: 3.5, col: [1, 0.3, 0.6], count: 5, n: 3 }, { id: 'teleport', w: 2, cd: 5, col: [1, 0.3, 0.6] }, { id: 'sweep', w: 2, cd: 3, max: 5 }] },
    { hp: 0.7, msg: 'Morvaine ruft ihre Garde!', attacks: [{ id: 'summon', w: 2, cd: 10, id: 'summon', n: 4, elite: true }, { id: 'beam', w: 3, cd: 7, col: [1, 0.3, 0.6] }, { id: 'rain', w: 2, cd: 6, n: 10, col: [1, 0.3, 0.6] }, { id: 'teleport', w: 1, cd: 4 }] },
    { hp: 0.4, msg: 'Die Splitterkrone glüht!', speed: 1.25, attacks: [{ id: 'nova', w: 3, cd: 4, rings: 3, col: [1, 0.3, 0.6] }, { id: 'beam', w: 2, cd: 6, dur: 4, col: [1, 0.4, 0.8] }, { id: 'leap', w: 2, cd: 6, min: 4 }, { id: 'volley', w: 2, cd: 3, count: 7 }] },
    { hp: 0.15, msg: 'Morvaine entfesselt die ganze Macht des Splitters!', speed: 1.45, attacks: [{ id: 'rain', w: 3, cd: 3, n: 14, col: [1, 0.3, 0.6] }, { id: 'nova', w: 2, cd: 3.5, rings: 4 }, { id: 'beam', w: 2, cd: 5, dur: 3 }, { id: 'summon', w: 1, cd: 10, n: 3, elite: true }] },
  ] });
bossEnemy('morvaine', { name: 'Morvaine', model: () => humanoidDef({ scale: 2.0, skin: '#d8c8e8', shirt: '#2a1a3a', sleeve: '#3a2050', pants: '#1a1028', robe: '#2a1a3a', hat: 'krone', hatCol: '#ff60c0', eyes: '#ff60e0', eyeEm: 2.5, cape: '#7a1a4a', capeEm: 0.3, shoulders: '#ff70d0', shouldersEm: 0.6, glowCore: '#ff60d0', hair: '#e8e0f0', longHair: true }), weapon: 'stab', weaponCol: { glow: '#ff60d0', wood: '#2a1a3a', em: 0.6 }, hp: 3200, dmg: 26, speed: 3.2, radius: 1.0, height: 4.8, debris: [[1, 0.4, 0.8], [0.3, 0.2, 0.4]] });
BOSS_DEFS.morvaine.enemy = 'boss_morvaine';

// Beschwörungen der Bosse nutzen das Biom der Mission
const _origSummon = BOSS_ATTACKS.summon;
BOSS_ATTACKS.summon = (e, t, o = {}) => _origSummon(e, t, Object.assign({}, o, { id: G.run && G.run.bio.enemies.length ? G.run.bio.enemies.filter((x) => ENEMIES[x] && !ENEMIES[x].boss) : 'moderling' }));
for (const B of Object.values(BOSS_DEFS)) { const E = ENEMIES[B.enemy]; if (E) E.bossDef = B; }
