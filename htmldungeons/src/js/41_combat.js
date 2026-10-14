// Kampf: Schadensberechnung, Geschosse, Flächeneffekte (Zonen), Angriffswarnungen, Standard-Angriffe.

// o: {src, kind:'melee'|'ranged'|'artifact'|'fire'|'poison'|'soul'|'thorns'|'env'|'explosion', crit, knock, kx, kz, status:[[name,t,v]], noHooks, noKnock, color, final, pierceShield}
function dealDamage(target, amount, o = {}) {
  if (!target || !target.alive || amount <= 0) return 0;
  if (target.invuln > 0 && o.kind !== 'env') return 0;
  const src = o.src || null;
  let dmg = amount;
  const isHero = target.team === TEAM.HERO && target.isPlayer;
  const S = G.stats;
  // Spieler greift an: Hooks + Stärke
  let ctx = null;
  if (src && src.isPlayer && !o.noHooks) {
    if (src.has('strength')) dmg *= 1.25;
    if (target.has('shock')) dmg *= 1.15;
    ctx = { G, src, target, dmg, kind: o.kind || 'melee', crit: !!o.crit, final: !!o.final, x: target.x, z: target.z };
    fireHooks(S, 'onHit', ctx);
    if (ctx.crit) fireHooks(S, 'onCrit', ctx);
    dmg = ctx.dmg;
  } else if (src && src.team === TEAM.HERO && src.isCompanion && S) dmg *= 1 + S.companionDmg;
  if (src && src.team === TEAM.ENEMY && src.has('weak')) dmg *= 0.7;
  if (isHero) {
    if (target.rolling && o.kind !== 'env') return 0;
    if (S && S.evade > 0 && (o.kind === 'melee') && rnd() < S.evade) { UI.floatText(target.x, target.y + 2.1, target.z, 'Ausgewichen', '#bfe8ff', 0.8); fireHooks(S, 'onDodge', { G, src, target }); return 0; }
    let red = S ? S.red : 0;
    if (o.kind === 'fire' && S) red += S.fireRes * (1 - red);
    if (o.kind === 'poison' && S) red += S.poisonRes * (1 - red);
    if (o.kind === 'ranged' && S) red += S.projRes * (1 - red);
    if (target.has('fortify')) red += 0.3 * (1 - red);
    dmg *= 1 - clamp(red, 0, 0.85);
    dmg *= G.run && G.run.diffTaken ? G.run.diffTaken : 1;
    const hctx = { G, src, target, dmg, kind: o.kind };
    if (!o.noHooks) fireHooks(S, 'onHurt', hctx);
    dmg = hctx.dmg;
    if (target.has('shield') && !o.pierceShield) { const sh = target.status.shield; const ab = Math.min(sh.v, dmg); sh.v -= ab; dmg -= ab; if (sh.v <= 0) delete target.status.shield; if (ab > 0) FXK.sparkle(target.x, target.y + 1, target.z, [1, 0.9, 0.4], 4); }
  } else if (target.team === TEAM.ENEMY) {
    dmg *= target.dmgTakenMul || 1;
  }
  if (dmg <= 0) return 0;
  target.hp -= dmg;
  target.flash = 0.12; target.hurtT = 0.25; target.lastHitBy = src;
  // Rückstoß
  if (!o.noKnock && (o.knock || 0) > 0) {
    let kx = o.kx, kz = o.kz;
    if (kx === undefined && src) { const d = Math.hypot(target.x - src.x, target.z - src.z) || 1; kx = (target.x - src.x) / d; kz = (target.z - src.z) / d; }
    if (kx !== undefined) {
      const k = o.knock * (1 - (target.knockRes || 0)) * (src && src.isPlayer && S ? 1 + S.knock : 1);
      target.kx += kx * k; target.kz += kz * k;
      if (k > 3 && target.onGround && !target.boss) target.vy = Math.min(5, k * 0.5);
    }
  }
  if (o.status) for (const s of o.status) target.addStatus(s[0], s[1], s[2], src);
  // Anzeigen
  if (G.settings && G.settings.dmgNumbers !== false) {
    const col = o.color || (isHero ? '#ff5050' : o.crit ? '#ffd23f' : '#ffffff');
    UI.floatText(target.x + rnd.range(-0.3, 0.3), target.y + target.height + 0.2, target.z + rnd.range(-0.3, 0.3), (o.crit ? '✦ ' : '') + Math.max(1, Math.round(dmg)), col, o.crit ? 1.35 : (isHero ? 1.0 : 0.9));
  }
  if (isHero) {
    G.hurtFlash = Math.min(1, (G.hurtFlash || 0) + clamp(dmg / target.maxHp * 4, 0.25, 0.8));
    AUDIO.play('hurt', 0.8);
    G.shake = Math.max(G.shake, Math.min(0.4, dmg / target.maxHp * 2));
    if (S && S.thorns > 0 && src && src.alive && o.kind === 'melee') dealDamage(src, amount * S.thorns, { src: target, kind: 'thorns', noHooks: true, color: '#c8ff9a' });
    if (target.hp / target.maxHp < 0.3 && !target._lowFired) { target._lowFired = true; fireHooks(S, 'onLowHp', { G, target }); }
    if (target.hp / target.maxHp > 0.5) target._lowFired = false;
  } else {
    AUDIO.play(o.crit ? 'crit' : 'hit', posVol(target), o.kind === 'melee' ? 1 : 1.2);
  }
  if (target.onHurt) target.onHurt(dmg, o);
  if (target.hp <= 0) {
    target.die(src);
    if (src && src.isPlayer && !o.noHooks) fireHooks(S, 'onKill', { G, src, target, kind: o.kind, x: target.x, z: target.z, y: target.y });
    else if (src && src.isCompanion && G.player) fireHooks(S, 'onKill', { G, src: G.player, target, kind: 'companion', x: target.x, z: target.z, y: target.y });
  }
  return dmg;
}
function posVol(e) { if (!G.player) return 0.6; const d = Math.hypot(e.x - G.player.x, e.z - G.player.z); return clamp(1.1 - d / 30, 0.05, 1); }

// ---------- Geschosse ----------
// o: {x,y,z, vx,vy,vz, team, dmg, src, kind, radius, life, grav, pierce, homing, status, knock, onHit(target, p), onEnd(p), trail:[r,g,b], light, scale, crit}
function spawnProjectile(o) {
  const p = Object.assign({ radius: 0.25, life: 3, grav: 0, pierce: 0, hit: new Set(), kind: 'arrow', knock: 1.5, t: 0, alive: true, homing: 0, scale: 1 }, o);
  G.run.projectiles.push(p);
  return p;
}
function updateProjectiles(dt) {
  const run = G.run, w = run.world;
  for (const p of run.projectiles) {
    if (!p.alive) continue;
    p.t += dt;
    if (p.t > p.life) { p.alive = false; if (p.onEnd) p.onEnd(p); continue; }
    if (p.homing > 0) {
      const tgt = p.team === TEAM.HERO ? nearestEnemy(p.x, p.z, 10, (e) => !p.hit.has(e.id)) : G.player;
      if (tgt && tgt.alive) {
        const dx = tgt.x - p.x, dy = tgt.y + tgt.height * 0.5 - p.y, dz = tgt.z - p.z, L = Math.hypot(dx, dy, dz) || 1;
        const sp = Math.hypot(p.vx, p.vy, p.vz);
        const k = clamp(p.homing * dt, 0, 1);
        p.vx = lerp(p.vx, dx / L * sp, k); p.vy = lerp(p.vy, dy / L * sp, k); p.vz = lerp(p.vz, dz / L * sp, k);
      }
    }
    p.vy -= p.grav * dt;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt, nz = p.z + p.vz * dt;
    // Blockkollision
    const L = Math.hypot(nx - p.x, ny - p.y, nz - p.z);
    if (L > 0) {
      const hit = w.raycast(p.x, p.y, p.z, (nx - p.x) / L, (ny - p.y) / L, (nz - p.z) / L, L);
      if (hit) {
        p.x = p.x + (nx - p.x) * (hit.t / L); p.y = p.y + (ny - p.y) * (hit.t / L); p.z = p.z + (nz - p.z) * (hit.t / L);
        p.alive = false; if (p.onEnd) p.onEnd(p);
        if (p.kind === 'arrow' || p.kind === 'bolt') { FXK.dust(p.x, p.y, p.z, 3); AUDIO.play('arrowHit', posVol(p) * 0.6); run.stuck.push({ x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, t: 0 }); }
        else FXK.hit(p.x, p.y, p.z, p.trail || [1, 0.6, 0.3]);
        continue;
      }
    }
    p.x = nx; p.y = ny; p.z = nz;
    // Schild-Kuppeln blocken Gegnergeschosse
    if (p.team === TEAM.ENEMY && run.domes.some((d) => Math.hypot(d.x - p.x, d.z - p.z) < d.r && d.t > 0)) { p.alive = false; FXK.sparkle(p.x, p.y, p.z, [1, 0.9, 0.4], 6); AUDIO.play('shield', 0.4); continue; }
    // Trefferprüfung
    for (const e of run.entities) {
      if (!e.alive || e.team === p.team || e.team === TEAM.NEUTRAL && !e.hittable || p.hit.has(e.id)) continue;
      if (e.targetable === false) continue;
      if (Math.hypot(e.x - p.x, e.z - p.z) > e.radius + p.radius) continue;
      if (p.y < e.y - 0.2 || p.y > e.y + e.height + 0.3) continue;
      p.hit.add(e.id);
      const L2 = Math.hypot(p.vx, p.vz) || 1;
      dealDamage(e, p.dmg, { src: p.src, kind: p.dmgKind || (p.kind === 'arrow' || p.kind === 'bolt' ? 'ranged' : 'artifact'), knock: p.knock, kx: p.vx / L2, kz: p.vz / L2, status: p.status, crit: p.crit, color: p.color });
      if (p.onHit) p.onHit(e, p);
      if (p.pierce-- <= 0) { p.alive = false; if (p.onEnd) p.onEnd(p); break; }
    }
    // Spur
    if (p.trail && rnd() < 0.8) FX.add({ x: p.x, y: p.y, z: p.z, life: 0.25, size: 0.12 * p.scale, size2: 0.02, col: p.trail, a: 0.8, shape: 1 });
    if (p.light) run.dynLights.push([p.x, p.y, p.z, p.light[0], p.light[1], p.light[2], p.light[3]]);
  }
  run.projectiles = run.projectiles.filter((p) => p.alive);
}
function drawProjectiles(R) {
  for (const p of G.run.projectiles) {
    const yaw = Math.atan2(p.vx, p.vz), pitch = -Math.atan2(p.vy, Math.hypot(p.vx, p.vz));
    const m = R.tmpM;
    if (typeof drawProjMesh === 'function' && drawProjMesh(R, p, yaw, pitch)) continue; // Geschossmeshes (12c_mesh_weapons_b.js)
    if (p.kind === 'arrow' || p.kind === 'bolt') {
      M4.identity(m); M4.translate(m, p.x, p.y, p.z); M4.rotateY(m, yaw); M4.rotateX(m, pitch);
      const _b = M4.create(); M4.copy(_b, m); M4.scale(_b, 0.05, 0.05, p.kind === 'bolt' ? 0.6 : 0.8);
      const c = p.arrowCol || [0.55, 0.4, 0.25];
      R.pushBox(_b, c[0], c[1], c[2], p.glow || 0, 0, 1, MAT.wood);
      M4.copy(_b, m); M4.translate(_b, 0, 0, 0.42); M4.scale(_b, 0.09, 0.09, 0.12); R.pushBox(_b, 0.75, 0.78, 0.82, p.glow || 0);
      M4.copy(_b, m); M4.translate(_b, 0, 0, -0.38); M4.scale(_b, 0.14, 0.02, 0.14); R.pushBox(_b, 0.95, 0.95, 0.95, 0);
    } else {
      const c = p.trail || [1, 0.5, 0.2], s = (p.size || 0.35) * p.scale;
      R.pushCube(p.x, p.y, p.z, s, s, s, c[0], c[1], c[2], 1.5, G.time * 5, 1, G.time * 3);
      R.pushParticle(p.x, p.y, p.z, s * 2.2, c[0], c[1], c[2], 0.6, true, 1);
    }
  }
  // steckende Pfeile
  for (const s of G.run.stuck) {
    const yaw = Math.atan2(s.vx, s.vz), pitch = -Math.atan2(s.vy, Math.hypot(s.vx, s.vz));
    const m = R.tmpM; M4.identity(m); M4.translate(m, s.x, s.y, s.z); M4.rotateY(m, yaw); M4.rotateX(m, pitch); M4.translate(m, 0, 0, -0.3);
    if (typeof PROJ_MESH !== 'undefined' && R.pushMesh(PROJ_MESH.pfeil, m, 1, 1, 1, 0, 0, s.t > 8 ? 1 - (s.t - 8) / 2 : 1)) continue; // Pfeilmesh
    M4.scale(m, 0.05, 0.05, 0.6);
    R.pushBox(m, 0.55, 0.4, 0.25, 0, 0, s.t > 8 ? 1 - (s.t - 8) / 2 : 1);
  }
}

// ---------- Zonen (Flächeneffekte) ----------
// o: {x,y,z, r, life, team (betroffenes Team), tick, onTick(e, zone), onUpdate(zone,dt), decal:{type,col:[r,g,b],a}, follow:entity, particles:fn}
function spawnZone(o) { const z = Object.assign({ t: 0, tick: 0.5, acc: 0, life: 3, alive: true }, o); G.run.zones.push(z); return z; }
function updateZones(dt) {
  for (const z of G.run.zones) {
    z.t += dt;
    if (z.follow) { z.x = z.follow.x; z.z = z.follow.z; z.y = z.follow.y; if (!z.follow.alive) z.t = z.life; }
    if (z.t >= z.life) { z.alive = false; if (z.onEnd) z.onEnd(z); continue; }
    if (z.onUpdate) z.onUpdate(z, dt);
    z.acc += dt;
    if (z.acc >= z.tick && z.onTick) {
      z.acc -= z.tick;
      for (const e of G.run.entities) {
        if (!e.alive) continue;
        if (z.team !== undefined && e.team !== z.team) continue;
        if (Math.hypot(e.x - z.x, e.z - z.z) <= z.r + e.radius * 0.5 && Math.abs(e.y - z.y) < 3) z.onTick(e, z);
      }
    }
    if (z.particles) z.particles(z, dt);
  }
  G.run.zones = G.run.zones.filter((z) => z.alive);
}
function drawZones(R) {
  for (const z of G.run.zones) {
    if (!z.decal) continue;
    const fade = Math.min(1, z.t / 0.2) * Math.min(1, (z.life - z.t) / 0.4);
    const c = z.decal.col;
    R.pushDecal(z.x, z.y + 0.04, z.z, z.r, z.decal.type ?? 4, c[0], c[1], c[2], (z.decal.a ?? 0.8) * fade, z.decal.p ?? 1, z.decal.ang || 0, z.decal.arc || 0);
  }
}

// ---------- Angriffswarnungen (Gegner) ----------
// o: {type:'circle'|'cone'|'line', x,z,y, r, ang, arc, len, w, dur, col, onDone(tg), src}
function telegraph(o) {
  const tg = Object.assign({ t: 0, dur: 1, col: [1, 0.25, 0.15], alive: true }, o);
  if (tg.y === undefined) tg.y = G.run.world.groundAt(tg.x, tg.z, (o.src ? o.src.y : 20) + 1.5);
  G.run.telegraphs.push(tg);
  return tg;
}
function updateTelegraphs(dt) {
  for (const tg of G.run.telegraphs) {
    tg.t += dt;
    if (tg.src && (!tg.src.alive || tg.src.has('stun') || tg.src.has('freeze')) && !tg.keep) { tg.alive = false; continue; }
    if (tg.follow && tg.src) { tg.x = tg.src.x; tg.z = tg.src.z; }
    if (tg.t >= tg.dur) { tg.alive = false; if (tg.onDone) tg.onDone(tg); }
  }
  G.run.telegraphs = G.run.telegraphs.filter((t) => t.alive);
}
function drawTelegraphs(R) {
  for (const tg of G.run.telegraphs) {
    const p = clamp(tg.t / tg.dur, 0, 1), c = tg.col, a = 0.85;
    if (tg.type === 'circle') R.pushDecal(tg.x, tg.y + 0.05, tg.z, tg.r, 1, c[0], c[1], c[2], a, p);
    else if (tg.type === 'cone') R.pushDecal(tg.x, tg.y + 0.05, tg.z, tg.r, 2, c[0], c[1], c[2], a, p, tg.ang, tg.arc);
    else if (tg.type === 'line') R.pushDecal(tg.x, tg.y + 0.05, tg.z, tg.w || 1.5, 3, c[0], c[1], c[2], a, p, tg.ang, tg.len);
  }
}
// Prüft, ob ein Ziel in einer Warnform steht
function inShape(e, tg) {
  const dx = e.x - tg.x, dz = e.z - tg.z, d = Math.hypot(dx, dz);
  if (tg.type === 'circle') return d <= tg.r + e.radius;
  if (tg.type === 'cone') { if (d > tg.r + e.radius) return false; const a = Math.atan2(dx, dz); return Math.abs(angDiff(tg.ang, a)) <= tg.arc / 2 + 0.15; }
  if (tg.type === 'line') { const fx = Math.sin(tg.ang), fz = Math.cos(tg.ang); const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); return along >= -0.5 && along <= tg.len && side <= (tg.w || 1.5) / 2 + e.radius; }
  return false;
}

// ---------- Bausteine ----------
function explode(x, y, z, r, dmg, o = {}) {
  FXK.explosion(x, y, z, r, o.col || [1, 0.6, 0.2]);
  AUDIO.play('explode', G.player ? clamp(1.2 - Math.hypot(x - G.player.x, z - G.player.z) / 30, 0.1, 1) : 0.6);
  G.shake = Math.max(G.shake, clamp(0.6 - (G.player ? Math.hypot(x - G.player.x, z - G.player.z) / 25 : 0), 0, 0.6));
  G.run.dynLights.push([x, y + 1, z, r * 3, 3, 1.5, 0.5, 0.3]);
  for (const e of G.run.entities) {
    if (!e.alive) continue;
    if (o.team !== undefined && e.team !== o.team) continue;
    if (o.notTeam !== undefined && e.team === o.notTeam) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    if (d > r + e.radius || Math.abs(e.y - y) > r + 1) continue;
    const f = 1 - clamp(d / (r + e.radius), 0, 1) * 0.5;
    dealDamage(e, dmg * f, { src: o.src, kind: o.kind || 'explosion', knock: o.knock ?? 8, kx: (e.x - x) / (d || 1), kz: (e.z - z) / (d || 1), status: o.status, color: o.color });
  }
}
function chainLightning(from, first, dmg, jumps, o = {}) {
  let cur = first, hit = new Set(), px = from.x, py = from.y + 1.2, pz = from.z;
  for (let i = 0; i <= jumps && cur; i++) {
    hit.add(cur.id);
    FXK.lightning(px, py, pz, cur.x, cur.y + cur.height * 0.6, cur.z, o.col);
    dealDamage(cur, dmg * Math.pow(0.85, i), { src: o.src || from, kind: o.kind || 'artifact', status: [['shock', 2, 1]], color: '#c8e0ff', noHooks: o.noHooks ?? true });
    px = cur.x; py = cur.y + cur.height * 0.6; pz = cur.z;
    const team = cur.team;
    cur = null; let bd = o.range || 6;
    for (const e of G.run.entities) { if (!e.alive || e.team !== team || hit.has(e.id) || e.targetable === false) continue; const d = Math.hypot(e.x - px, e.z - pz); if (d < bd) { bd = d; cur = e; } }
  }
  AUDIO.play('zap', 0.7);
}
// Nahkampf-Schwung: trifft alle im Bogen
function meleeSweep(src, range, arcDeg, dmg, o = {}) {
  const hits = [];
  const a0 = src.yaw, half = arcDeg * Math.PI / 360;
  for (const e of G.run.entities) {
    if (!e.alive || e === src || e.team === src.team || e.team === TEAM.NEUTRAL && !e.hittable || e.targetable === false) continue;
    const dx = e.x - src.x, dz = e.z - src.z, d = Math.hypot(dx, dz);
    if (d > range + e.radius) continue;
    if (Math.abs(e.y - src.y) > 2.2 + (e.height > 3 ? e.height * 0.5 : 0)) continue;
    if (arcDeg < 360 && d > 0.6 && Math.abs(angDiff(a0, Math.atan2(dx, dz))) > half) continue;
    hits.push(e);
  }
  for (const e of hits) {
    const d = Math.hypot(e.x - src.x, e.z - src.z) || 1;
    dealDamage(e, dmg, Object.assign({ src, kind: 'melee', kx: (e.x - src.x) / d, kz: (e.z - src.z) / d }, o));
  }
  return hits;
}
