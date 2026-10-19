// Gegner: Register, Klasse, KI-Grundtypen, Elite-Eigenschaften, Beute.

const ENEMIES = {};
// def: {id, name, model:()=>def, hp, dmg, speed, radius, height, xp, ess, gold, ai, atk:{range,cd,windup,arc,kind,knock}, proj:{...}, fly, scale, resist:{fire,frost,poison}, weapon, anim:{}, knockRes, elite, boss, tags}
function regEnemy(o) {
  ENEMIES[o.id] = Object.assign({ hp: 30, dmg: 8, speed: 3, radius: 0.4, height: 1.8, xp: 6, ess: 1, gold: 1, ai: 'melee', atk: { range: 1.6, cd: 1.4, windup: 0.45, arc: 90, kind: 'slash', knock: 3 }, scale: 1, resist: {}, knockRes: 0, tags: [], loot: 0.05 }, o);
  return ENEMIES[o.id];
}
const _defCache = {};
// ENEMY_MODELS[id] (07_models.js) überschreibt type.model – so können Modell-Dateien Gegner neu gestalten, ohne die Datendateien zu ändern.
function enemyRigDef(type) { if (!_defCache[type.id]) _defCache[type.id] = (ENEMY_MODELS[type.id] || type.model)(); return _defCache[type.id]; }

// Elite-Eigenschaften (Verderbte)
const AFFIXES = {
  schnell: { name: 'Flink', apply(e) { e.speedMul *= 1.45; } },
  feurig: { name: 'Glühend', apply(e) { e.onHitPlayer = (p) => p.addStatus('burn', 3, e.dmg * 0.25, e); e.auraCol = [1, 0.5, 0.2]; } },
  eisig: { name: 'Eisig', apply(e) { e.onHitPlayer = (p) => p.addStatus('slow', 2, 1, e); e.auraCol = [0.6, 0.9, 1]; } },
  blitz: { name: 'Geladen', apply(e) { e.onDeathExtra = () => { for (const t of entitiesNear(e.x, e.z, 4, (x) => x.team === TEAM.HERO)) { FXK.lightning(e.x, e.y + 1, e.z, t.x, t.y + 1, t.z); dealDamage(t, e.dmg * 0.8, { src: e, kind: 'artifact', status: [['shock', 2, 1]] }); } }; e.auraCol = [0.7, 0.85, 1]; } },
  zaeh: { name: 'Zäh', apply(e) { e.maxHp *= 1.6; e.hp = e.maxHp; e.knockRes = Math.max(e.knockRes, 0.6); e.scale *= 1.1; } },
  heilend: { name: 'Erneuernd', apply(e) { e.regen = e.maxHp * 0.02; e.auraCol = [0.5, 1, 0.5]; } },
  explosiv: { name: 'Explosiv', apply(e) { e.onDeathExtra = () => { telegraph({ type: 'circle', x: e.x, z: e.z, y: e.y, r: 3, dur: 0.9, keep: true, onDone: () => explode(e.x, e.y, e.z, 3, e.dmg * 1.5, { team: TEAM.HERO, src: e }) }); }; e.auraCol = [1, 0.3, 0.2]; } },
  schildend: { name: 'Beschützer', apply(e) { e.shieldAura = true; e.auraCol = [1, 0.9, 0.4]; } },
  teleport: { name: 'Springend', apply(e) { e.teleporter = true; e.auraCol = [0.8, 0.4, 1]; } },
  vampir: { name: 'Blutdurstig', apply(e) { e.vamp = 0.5; e.auraCol = [0.9, 0.2, 0.3]; } },
};

const CONFETTI_COLS = [[1, .35, .5], [1, .85, .3], [.4, .8, 1], [.55, 1, .5], [.8, .5, 1], [1, .6, .25]];
function confettiBurst(x, y, z, n, sc) { for (const c of CONFETTI_COLS) FX.debris(x, y, z, n, c, { speed: 4.5, s: 0.09 * sc }); }
class Enemy extends Entity {
  constructor(type, x, y, z, o = {}) {
    const run = G.run || {};
    const lv = o.level || run.enemyLevel || 1;
    const hpMul = (run.enemyHp || 1) * (o.hpMul || 1), dmgMul = (run.enemyDmg || 1) * (o.dmgMul || 1);
    super({ x, y, z, team: TEAM.ENEMY, hp: type.hp * hpMul, radius: type.radius * (type.scale || 1), height: type.height * (type.scale || 1), fly: !!type.fly, knockRes: type.knockRes });
    this.type = type; this.lv = lv; this.dmg = type.dmg * dmgMul; this.baseSpeed = type.speed * rnd.range(0.92, 1.08);
    this.scale = type.scale || 1; this.boss = !!type.boss; this.elite = !!o.elite;
    this.rig = mkRig(enemyRigDef(type));
    if (type.weapon) this.rig.attach.weapon = { bone: 'handR', boxes: weaponBoxes(type.weapon, type.weaponCol || {}), off: [0, -0.04, 0.02] };
    if (type.offhand) this.rig.attach.off = { bone: 'handL', boxes: weaponBoxes(type.offhand, type.weaponCol || {}), off: [0, -0.04, 0.02] };
    this.state = 'idle'; this.stT = rnd.range(0, 1); this.atkCd = rnd.range(0.5, 1.5); this.atkT = -1; this.atkInfo = null;
    this.target = null; this.home = [x, z]; this.aggro = o.aggro || false; this.aggroR = type.aggroR || 14; this.wander = [x, z];
    this.ai = ENEMY_AI[type.ai] || ENEMY_AI.melee; this.data = {}; this.spawnT = o.spawnFx ? 0.6 : 0;
    this.affixes = [];
    if (this.elite) {
      this.maxHp *= 2.6; this.hp = this.maxHp; this.dmg *= 1.35; this.scale *= 1.15; this.radius *= 1.15; this.height *= 1.15;
      const keys = Object.keys(AFFIXES); const n = o.affixes || 1 + (lv > 6 ? 1 : 0);
      for (let i = 0; i < n; i++) { const k = rnd.pick(keys); if (!this.affixes.includes(k)) { this.affixes.push(k); AFFIXES[k].apply(this); } }
      this.auraCol = this.auraCol || [0.7, 0.3, 1];
    }
    if (type.init) type.init(this);
    if (o.spawnFx) { FXK.spawn(x, y, z, this.elite ? [0.8, 0.3, 1] : [0.6, 0.4, 1]); this.invuln = 0.4; }
  }
  get name() { return (this.elite ? 'Verderbte(r) ' : '') + this.type.name; }
  update(dt) {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt; if (this.hurtT > 0) this.hurtT -= dt; if (this.invuln > 0) this.invuln -= dt;
    if (!this.alive) { this.deadT += dt; if (this.deadT > (this.boss ? 1.6 : 0.2)) this.remove = true; if (!this.fly) this.physics(dt, 0, 0); else this.y -= dt * 3; return; }
    if (this.spawnT > 0) { this.spawnT -= dt; this.physics(dt, 0, 0); this.animateE(dt, 0); return; }
    this.tickStatus(dt);
    if (this.regen) this.heal(this.regen * dt);
    if (G.cutscene) { this.physics(dt, 0, 0); this.animateE(dt, 0); return; }
    // Ziel wählen
    const p = G.player;
    const tgt = this.pickTarget();
    this.target = tgt;
    if (tgt && !this.aggro) { const d = this.dist(tgt); if (d < this.aggroR || this.hp < this.maxHp) { this.aggro = true; this.onAggro(); } }
    this.atkCd -= dt * (this.has('slow') ? 0.6 : 1);
    let mv = [0, 0];
    if (this.canAct()) mv = this.ai.update(this, dt) || [0, 0];
    else if (this.atkInfo && this.atkInfo.tg) { /* Angriff unterbrochen */ }
    const sp = this.baseSpeed * this.moveMul();
    // Trennung von anderen Gegnern
    let sx = 0, sz = 0;
    for (const o of this.run.entities) {
      if (o === this || !o.alive || o.team !== this.team || o.fly !== this.fly) continue;
      const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), m = this.radius + o.radius;
      if (d < m && d > 0.001) { sx += dx / d * (m - d); sz += dz / d * (m - d); }
    }
    this.physics(dt, mv[0] * sp + sx * 4, mv[1] * sp + sz * 4);
    if (this.fly && this.type.hover !== undefined) { const g = this.world.groundAt(this.x, this.z, this.y + 4); const ty = g + this.type.hover + Math.sin(this.t * 2) * 0.3; this.y = lerp(this.y, ty, 1 - Math.exp(-dt * 3)); }
    this.animateE(dt, Math.hypot(mv[0], mv[1]) * this.moveMul());
  }
  pickTarget() {
    let best = G.player && G.player.alive && !G.player.has('invis') ? G.player : null, bd = best ? this.dist(best) : 1e9;
    for (const a of this.run.allies) { if (!a.alive || a.untargetable) continue; const d = this.dist(a); if (d < bd - 2) { bd = d; best = a; } }
    return best;
  }
  onAggro() { if (this.type.onAggro) this.type.onAggro(this); if (this.teleporter) this.data.tpT = 3; }
  // Bewegung zu einem Punkt (Flussfeld bei Spielerziel, sonst direkt)
  steerTo(tx, tz, useFlow = true) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return [0, 0];
    if (useFlow && !this.fly && this.target === G.player && d > 2.2) {
      const f = this.run.flow.dir(this.x, this.z);
      if (f) { this.yaw = approachAngle(this.yaw, Math.atan2(f[0], f[1]), G.dt * 8); return f; }
    }
    this.yaw = approachAngle(this.yaw, Math.atan2(dx, dz), G.dt * 8);
    return [dx / d, dz / d];
  }
  face(t, rate = 10) { if (t) this.yaw = approachAngle(this.yaw, this.angleTo(t), G.dt * rate); }
  // Nahkampfangriff mit Warnung
  meleeAttack(a = this.type.atk) {
    const ang = this.yaw;
    const r = (a.range || 1.6) * this.scale + 0.3;
    this.atkInfo = { kind: a.kind || 'slash', t: 0, dur: a.windup + 0.35 };
    this.atkT = 0;
    const tg = telegraph({ type: a.arc >= 300 ? 'circle' : 'cone', x: this.x, z: this.z, y: this.y, r, ang, arc: (a.arc || 90) * Math.PI / 180, dur: a.windup, src: this, follow: true,
      onDone: (tg) => {
        this.atkInfo.t = a.windup;
        AUDIO.play('swing', posVol(this) * 0.8, 0.8);
        for (const e of this.run.entities) {
          if (!e.alive || e.team === this.team || e.team === TEAM.NEUTRAL) continue;
          tg.ang = this.yaw;
          if (inShape(e, tg) && Math.abs(e.y - this.y) < 2.5) { const dd = dealDamage(e, this.dmg * (a.mult || 1), { src: this, kind: 'melee', knock: a.knock || 3 }); if (dd > 0 && e.isPlayer && this.onHitPlayer) this.onHitPlayer(e); if (dd > 0 && this.vamp) this.heal(dd * this.vamp); }
        }
        if (a.aoe) { FX.ring(this.x, this.y + 0.15, this.z, 0.5, 22, { out: a.range * 3, life: 0.35, size: 0.22, col: [1, 0.8, 0.6] }); AUDIO.play('slam', posVol(this) * 0.7); G.shake = Math.max(G.shake, 0.15 * posVol(this)); }
      } });
    this.atkInfo.tg = tg;
    this.atkCd = a.cd * rnd.range(0.85, 1.2);
    if (G.settings && G.settings.telegraphSound !== false) AUDIO.play('telegraph', posVol(this) * 0.5);
  }
  shoot(a = this.type.proj, tx, ty, tz) {
    const t = this.target; if (!t) return;
    tx = tx ?? t.x; ty = ty ?? t.y + t.height * 0.5; tz = tz ?? t.z;
    const sx = this.x + Math.sin(this.yaw) * 0.5, sy = this.y + this.height * 0.7, sz = this.z + Math.cos(this.yaw) * 0.5;
    const sp = a.speed || 18;
    // Vorhalt
    const d = Math.hypot(tx - sx, tz - sz), tt = d / sp;
    if (a.lead !== false && t.vx !== undefined) { tx += (t.vx || 0) * tt * 0.6; tz += (t.vz || 0) * tt * 0.6; }
    let dx = tx - sx, dy = ty - sy, dz = tz - sz; const L = Math.hypot(dx, dy, dz) || 1;
    const n = a.count || 1;
    for (let i = 0; i < n; i++) {
      const off = n > 1 ? (i - (n - 1) / 2) * (a.spread || 0.2) : 0, c = Math.cos(off), s = Math.sin(off);
      const vx = (dx * c + dz * s) / L * sp, vz = (-dx * s + dz * c) / L * sp;
      spawnProjectile({ x: sx, y: sy, z: sz, vx, vy: dy / L * sp + (a.grav ? a.grav * tt * 0.5 : 0), vz, grav: a.grav || 0, team: TEAM.ENEMY, dmg: this.dmg * (a.mult || 1), src: this, kind: a.kind || 'arrow', trail: a.col, size: a.size, status: a.status, knock: a.knock ?? 2, homing: a.homing || 0, life: a.life || 3, light: a.light, arrowCol: a.arrowCol,
        onHit: (e) => { if (e.isPlayer && this.onHitPlayer) this.onHitPlayer(e); if (a.onHit) a.onHit(e, this); }, onEnd: a.onEnd ? (p) => a.onEnd(p, this) : null });
    }
    AUDIO.play(a.sound || 'arrow', posVol(this) * 0.6, a.kind === 'arrow' ? 1 : 0.7);
  }
  onHurt(d, o) {
    AUDIO.play('enemyHurt', posVol(this) * 0.6, this.type.pitch || 1);
    if (!this.aggro) { this.aggro = true; this.onAggro(); }
    if (this.type.onHurt) this.type.onHurt(this, d, o);
    if (this.data && this.boss && G.run.bossBar === this) { /* Bossleiste aktualisiert sich selbst */ }
  }
  onDeath(src) {
    AUDIO.play('enemyDie', posVol(this), this.type.pitch || 1);
    confettiBurst(this.x, this.y + this.height * 0.5, this.z, this.boss ? 14 : 4, Math.max(1, this.scale));
    if (this.onDeathExtra) this.onDeathExtra();
    if (this.type.onDeath) this.type.onDeath(this, src);
    this.run.onEnemyKilled(this, src);
  }
  animateE(dt, walk) {
    this.walkAmt = lerp(this.walkAmt, walk, 1 - Math.exp(-dt * 8));
    this.walkPh += dt * (5 + this.walkAmt * 5) * (this.walkAmt > 0.05 ? 1 : 0.2);
    let atk = null;
    if (this.atkInfo) {
      this.atkInfo.t += dt;
      const p = this.atkInfo.t / this.atkInfo.dur;
      if (p > 1) this.atkInfo = null; else atk = { kind: this.atkInfo.kind, p: clamp(p, 0, 1), combo: 0 };
    }
    const anim = this.type.anim || {};
    animate(this.rig, Object.assign({ t: this.t, walk: this.walkAmt, phase: this.walkPh, atk, hurt: Math.max(0, this.hurtT / 0.25), dead: this.alive ? 0 : this.deadT, cast: this.castT > 0 ? Math.min(1, this.castT) : 0, fuse: this.fuse || 0, air: !this.onGround && !this.fly, roll: -1, aim: this.aimT || 0 }, anim));
  }
  draw(R) {
    const m = this.rootMatrix(_rootM, this.type.yOff || 0);
    const spawnA = this.spawnT > 0 ? 1 - this.spawnT / 0.6 : 1;
    const deathA = this.alive ? 1 : (this.boss ? 1 - clamp((this.deadT - 0.9) / 0.7, 0, 1) : 1 - clamp(this.deadT / 0.12, 0, 1));
    drawRig(R, this.rig, m, { flash: this.flash > 0 ? 0.8 : (this.fuse > 0 && Math.sin(this.t * 30) > 0 ? 0.7 : 0), alpha: Math.min(spawnA, deathA), emBoost: this.elite ? 0.12 : 0 });
    if (this.alive) R.pushDecal(this.x, this.world.groundAt(this.x, this.z, this.y + 0.5) + 0.03, this.z, this.radius * 1.4, 0, 0, 0, 0, this.fly ? 0.3 : 0.45);
    if (this.alive && this.auraCol) {
      const c = this.auraCol;
      R.pushDecal(this.x, this.y + 0.04, this.z, this.radius * 2.2, 4, c[0], c[1], c[2], 0.5);
      if (rnd() < 0.3) FX.add({ x: this.x + rnd.range(-0.5, 0.5) * this.scale, y: this.y + rnd.range(0, this.height), z: this.z + rnd.range(-0.5, 0.5) * this.scale, vy: 1.2, life: 0.7, size: 0.14, col: c, shape: 1 });
      this.run.dynLights.push([this.x, this.y + 1, this.z, 4, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8]);
    }
  }
}

// ---------- KI-Grundtypen ----------
// Jede KI: update(e, dt) -> Bewegungsrichtung [x,z] (0..1)
const ENEMY_AI = {
  idleWander(e, dt) {
    e.stT -= dt;
    if (e.stT <= 0) { e.stT = rnd.range(2, 4); const a = rnd() * TAU; e.wander = [e.home[0] + Math.cos(a) * 3, e.home[1] + Math.sin(a) * 3]; }
    const d = Math.hypot(e.wander[0] - e.x, e.wander[1] - e.z);
    if (d < 0.5) return [0, 0];
    return V3.scale(e.steerTo(e.wander[0], e.wander[1], false).concat(0), 0.35).slice(0, 2);
  },
  melee: {
    update(e, dt) {
      const t = e.target; if (!t || !e.aggro) return ENEMY_AI.idleWander(e, dt);
      if (e.teleporter) { e.data.tpT = (e.data.tpT || 3) - dt; if (e.data.tpT <= 0 && e.dist(t) > 4) { e.data.tpT = 4; FXK.spawn(e.x, e.y, e.z); const a = rnd() * TAU; const nx = t.x + Math.cos(a) * 2.5, nz = t.z + Math.sin(a) * 2.5; const g = e.world.groundAt(nx, nz, t.y + 2); if (Math.abs(g - t.y) < 2) { e.x = nx; e.z = nz; e.y = g; FXK.spawn(e.x, e.y, e.z); } } }
      const d = e.dist(t), A = e.type.atk;
      if (e.atkInfo) { e.face(t, 3); return [0, 0]; }
      if (d < (A.range * e.scale + t.radius + 0.2) && e.atkCd <= 0) { e.face(t, 30); e.meleeAttack(A); return [0, 0]; }
      if (d < A.range * e.scale * 0.8) { e.face(t); return [0, 0]; }
      return e.steerTo(t.x, t.z);
    },
  },
  ranged: {
    update(e, dt) {
      const t = e.target; if (!t || !e.aggro) return ENEMY_AI.idleWander(e, dt);
      const d = e.dist(t), pr = e.type.proj, keep = e.type.keep || 9;
      e.face(t, 6);
      if (e.aimT > 0) { e.aimT += dt / (pr.windup || 0.7); if (e.aimT >= 1) { e.aimT = 0; if (e.world.lineOfSight(e.x, e.y + 1.4, e.z, t.x, t.y + 1, t.z)) e.shoot(pr); e.atkCd = (pr.cd || 2) * rnd.range(0.8, 1.2); } return [0, 0]; }
      if (d < keep + 6 && e.atkCd <= 0 && e.world.lineOfSight(e.x, e.y + 1.4, e.z, t.x, t.y + 1, t.z)) { e.aimT = 0.01; if (pr.tele) telegraph({ type: 'line', x: e.x, z: e.z, y: e.y, ang: e.angleTo(t), len: Math.min(d + 2, 16), w: 0.8, dur: pr.windup || 0.7, src: e, col: [1, 0.6, 0.2] }); return [0, 0]; }
      if (d < keep * 0.6) { const dx = e.x - t.x, dz = e.z - t.z, L = Math.hypot(dx, dz) || 1; return [dx / L * 0.8, dz / L * 0.8]; }
      if (d > keep) return e.steerTo(t.x, t.z);
      // seitlich ausweichen
      e.data.strafe = e.data.strafe || (rnd() < 0.5 ? 1 : -1); if (rnd() < dt * 0.4) e.data.strafe *= -1;
      const a = e.angleTo(t) + Math.PI / 2 * e.data.strafe; return [Math.sin(a) * 0.5, Math.cos(a) * 0.5];
    },
  },
  bomber: {
    update(e, dt) {
      const t = e.target; if (!t || !e.aggro) return ENEMY_AI.idleWander(e, dt);
      const d = e.dist(t);
      if (e.fuse > 0) {
        e.fuse += dt / (e.type.fuseT || 1.2);
        if (e.fuse >= 1 && e.alive) { const r = e.type.blast || 3; explode(e.x, e.y + 0.5, e.z, r, e.dmg * 2.2, { src: e, notTeam: TEAM.ENEMY, col: e.type.blastCol }); e.noDrops = e.type.noDropOnBlast; e.die(null); }
        return d > 1.2 ? V3.scale(e.steerTo(t.x, t.z).concat(0), 0.3).slice(0, 2) : [0, 0];
      }
      if (d < 2.2) { e.fuse = 0.01; AUDIO.play('fire', posVol(e) * 0.6); telegraph({ type: 'circle', x: e.x, z: e.z, y: e.y, r: e.type.blast || 3, dur: e.type.fuseT || 1.2, src: e, follow: true }); return [0, 0]; }
      return e.steerTo(t.x, t.z);
    },
  },
  caster: {
    update(e, dt) {
      const t = e.target; if (!t || !e.aggro) return ENEMY_AI.idleWander(e, dt);
      const d = e.dist(t), keep = e.type.keep || 8;
      e.face(t, 5);
      if (e.castT > 0) { e.castT += dt; if (e.castT > (e.type.castT || 1.2)) { e.castT = 0; } return [0, 0]; }
      if (e.atkCd <= 0 && d < keep + 8) {
        e.castT = 0.01; e.atkCd = (e.type.cd || 4) * rnd.range(0.8, 1.2);
        const spell = e.type.spell || 'circle';
        (ENEMY_SPELLS[spell] || ENEMY_SPELLS.circle)(e, t);
        return [0, 0];
      }
      if (d < keep * 0.6) { const dx = e.x - t.x, dz = e.z - t.z, L = Math.hypot(dx, dz) || 1; return [dx / L * 0.7, dz / L * 0.7]; }
      if (d > keep + 3) return e.steerTo(t.x, t.z);
      return [0, 0];
    },
  },
  leaper: {
    update(e, dt) {
      const t = e.target; if (!t || !e.aggro) return ENEMY_AI.idleWander(e, dt);
      const d = e.dist(t), A = e.type.atk;
      if (e.data.leap) { const L = e.data.leap; L.t += dt; if (L.t > L.dur) { e.data.leap = null; e.atkCd = A.cd; } return [L.dx * 2.6, L.dz * 2.6]; }
      if (e.data.crouch > 0) { e.data.crouch -= dt; e.face(t, 20); if (e.data.crouch <= 0) { const a = e.yaw; e.data.leap = { t: 0, dur: 0.45, dx: Math.sin(a), dz: Math.cos(a) }; e.vy = 7; AUDIO.play('jump', posVol(e) * 0.6, 0.7); e.data.hitDone = false; } return [0, 0]; }
      if (e.data.leap === null && !e.onGround) return [0, 0];
      if (d < (A.leapR || 7) && d > 2 && e.atkCd <= 0) { e.data.crouch = A.windup || 0.5; telegraph({ type: 'line', x: e.x, z: e.z, y: e.y, ang: e.angleTo(t), len: 6, w: 1.2, dur: A.windup || 0.5, src: e, follow: true }); return [0, 0]; }
      if (d < 1.6 && e.atkCd <= 0) { e.face(t, 30); e.meleeAttack(A); return [0, 0]; }
      return e.steerTo(t.x, t.z);
    },
  },
  flyer: {
    update(e, dt) {
      const t = e.target; if (!t || !e.aggro) { e.data.a = (e.data.a || 0) + dt; return [Math.cos(e.data.a) * 0.3, Math.sin(e.data.a) * 0.3]; }
      const d = e.dist(t);
      e.data.orbit = (e.data.orbit || rnd() * TAU) + dt * 1.2;
      if (e.data.dive) { const D = e.data.dive; D.t += dt; if (D.t > 0.6) { e.data.dive = null; e.atkCd = e.type.atk.cd; } if (!D.hit && d < 1.2) { D.hit = true; dealDamage(t, e.dmg, { src: e, kind: 'melee', knock: 2 }); if (e.onHitPlayer && t.isPlayer) e.onHitPlayer(t); } e.y = lerp(e.y, t.y + 1, dt * 6); return e.steerTo(t.x, t.z, false); }
      if (e.atkCd <= 0 && d < 7) { e.data.dive = { t: 0, hit: false }; AUDIO.play('whoosh', posVol(e) * 0.5); return [0, 0]; }
      if (e.type.proj && e.atkCd <= 0 && d < 12) { e.face(t, 20); e.shoot(e.type.proj); e.atkCd = e.type.proj.cd || 2.5; }
      const tx = t.x + Math.cos(e.data.orbit) * 5, tz = t.z + Math.sin(e.data.orbit) * 5;
      return e.steerTo(tx, tz, false);
    },
  },
  brute: {
    update(e, dt) {
      const t = e.target; if (!t || !e.aggro) return ENEMY_AI.idleWander(e, dt);
      const d = e.dist(t), A = e.type.atk;
      if (e.atkInfo) { e.face(t, 1.5); return [0, 0]; }
      if (e.data.charge) { const C = e.data.charge; C.t += dt; if (C.t > 1.1) { e.data.charge = null; e.atkCd = 1.5; } for (const o of entitiesNear(e.x, e.z, 1.6, (x) => x.team === TEAM.HERO)) { if (!C.hit.has(o.id)) { C.hit.add(o.id); dealDamage(o, e.dmg * 1.2, { src: e, kind: 'melee', knock: 10 }); } } return [C.dx * 2.4, C.dz * 2.4]; }
      if (e.type.charge && d > 5 && d < 12 && e.atkCd <= 0 && (e.data.chT = (e.data.chT || 0) - dt) <= 0) {
        e.data.chT = 6; e.atkCd = 99; const ang = e.angleTo(t);
        telegraph({ type: 'line', x: e.x, z: e.z, y: e.y, ang, len: 12, w: 2, dur: 0.8, src: e, onDone: () => { e.data.charge = { t: 0, dx: Math.sin(ang), dz: Math.cos(ang), hit: new Set() }; AUDIO.play('roar', posVol(e) * 0.5, 1.4); } });
        e.yaw = ang; return [0, 0];
      }
      if (d < A.range * e.scale + t.radius + 0.4 && e.atkCd <= 0) { e.face(t, 30); e.meleeAttack(A); return [0, 0]; }
      return e.steerTo(t.x, t.z);
    },
  },
  summoner: {
    update(e, dt) {
      const t = e.target; if (!t || !e.aggro) return ENEMY_AI.idleWander(e, dt);
      e.face(t, 4);
      const d = e.dist(t);
      if (e.castT > 0) { e.castT += dt; if (e.castT > 1.4) e.castT = 0; return [0, 0]; }
      const mine = e.run.entities.filter((x) => x.alive && x.summoner === e).length;
      if (e.atkCd <= 0 && mine < (e.type.maxMinions || 4)) {
        e.castT = 0.01; e.atkCd = (e.type.cd || 6);
        AUDIO.play('summon', posVol(e) * 0.7);
        for (let i = 0; i < (e.type.minionCount || 2); i++) { const a = rnd() * TAU; const nx = e.x + Math.cos(a) * 2, nz = e.z + Math.sin(a) * 2; const m = spawnEnemy(e.type.minion || 'moderling', nx, nz, { spawnFx: true, aggro: true, noDrops: true }); if (m) m.summoner = e; }
        return [0, 0];
      }
      if (e.type.spell && e.atkCd > 2 && (e.data.spT = (e.data.spT || 3) - dt) <= 0) { e.data.spT = 4; (ENEMY_SPELLS[e.type.spell] || ENEMY_SPELLS.circle)(e, t); }
      if (d < 6) { const dx = e.x - t.x, dz = e.z - t.z, L = Math.hypot(dx, dz) || 1; return [dx / L * 0.8, dz / L * 0.8]; }
      if (d > 12) return e.steerTo(t.x, t.z);
      return [0, 0];
    },
  },
  turret: { update(e, dt) { const t = e.target; if (!t) return [0, 0]; e.face(t, 3); if (e.atkCd <= 0 && e.dist(t) < 16) { e.shoot(e.type.proj); e.atkCd = e.type.proj.cd || 2; } return [0, 0]; } },
  passive: { update(e, dt) { return ENEMY_AI.idleWander(e, dt); } },
};
ENEMY_AI.melee.update.bind(ENEMY_AI.melee);

// Zaubersprüche von Gegnern
const ENEMY_SPELLS = {
  circle(e, t) { // Kreis unter dem Ziel
    const x = t.x, z = t.z;
    telegraph({ type: 'circle', x, z, y: t.y, r: 2.2, dur: 1.1, col: e.type.spellCol || [0.8, 0.3, 1], onDone: () => { FXK.magic(x, t.y + 0.3, z, e.type.spellCol || [0.8, 0.3, 1], 20); for (const o of entitiesNear(x, z, 2.2, (q) => q.team === TEAM.HERO)) dealDamage(o, e.dmg * 1.3, { src: e, kind: 'artifact', knock: 3, status: e.type.spellStatus }); AUDIO.play('magic', posVol(e) * 0.7); } });
    AUDIO.play('magic', posVol(e) * 0.4);
  },
  fangs(e, t) { // Reihe aus dem Boden
    const ang = e.angleTo(t);
    telegraph({ type: 'line', x: e.x, z: e.z, y: e.y, ang, len: 12, w: 1.4, dur: 0.9, col: [1, 0.5, 0.2], onDone: () => { for (let i = 1; i < 12; i++) { const x = e.x + Math.sin(ang) * i, z = e.z + Math.cos(ang) * i; setTimeout(() => { if (!G.run) return; const y = G.run.world.groundAt(x, z, e.y + 3); FX.debris(x, y, z, 3, [0.5, 0.45, 0.4], { speed: 2, up: 1.5 }); for (const o of entitiesNear(x, z, 0.9, (q) => q.team === TEAM.HERO)) dealDamage(o, e.dmg, { src: e, kind: 'artifact', knock: 4 }); }, i * 40); } AUDIO.play('slam', posVol(e) * 0.5); } });
  },
  bolt(e, t) { e.shoot({ kind: 'orb', speed: 12, col: e.type.spellCol || [0.8, 0.4, 1], size: 0.4, homing: 1.5, life: 4, light: [5, 1.2, 0.6, 1.4], sound: 'magic', status: e.type.spellStatus }); },
  heal(e) { FXK.magic(e.x, e.y + 1, e.z, [0.4, 1, 0.5], 20); for (const o of entitiesNear(e.x, e.z, 7, (q) => q.team === TEAM.ENEMY)) { o.heal(o.maxHp * 0.25); FXK.sparkle(o.x, o.y + 1, o.z, [0.4, 1, 0.5], 4); } AUDIO.play('heal', posVol(e) * 0.6); },
  shieldAllies(e) { for (const o of entitiesNear(e.x, e.z, 8, (q) => q.team === TEAM.ENEMY && q !== e)) o.addStatus('fortify', 5, 1); FXK.magic(e.x, e.y + 1, e.z, [1, 0.9, 0.4], 16); },
  frostNova(e) { telegraph({ type: 'circle', x: e.x, z: e.z, y: e.y, r: 4, dur: 1.0, col: [0.5, 0.8, 1], src: e, onDone: () => { FX.ring(e.x, e.y + 0.2, e.z, 0.5, 30, { out: 10, life: 0.5, size: 0.25, col: [0.7, 0.9, 1] }); for (const o of entitiesNear(e.x, e.z, 4, (q) => q.team === TEAM.HERO)) dealDamage(o, e.dmg, { src: e, kind: 'artifact', status: [['slow', 3, 1]] }); AUDIO.play('ice', posVol(e)); } }); },
  meteor(e, t) { const x = t.x + rnd.range(-1, 1), z = t.z + rnd.range(-1, 1); telegraph({ type: 'circle', x, z, y: t.y, r: 2.5, dur: 1.3, col: [1, 0.4, 0.1], onDone: () => explode(x, t.y, z, 2.5, e.dmg * 1.6, { src: e, notTeam: TEAM.ENEMY, status: [['burn', 3, e.dmg * 0.2]] }) }); },
  poisonCloud(e, t) { const x = t.x, z = t.z, y = t.y; telegraph({ type: 'circle', x, z, y, r: 2.6, dur: 0.8, col: [0.4, 1, 0.2], onDone: () => spawnZone({ x, y, z, r: 2.6, life: 4, team: TEAM.HERO, tick: 0.5, decal: { type: 1, col: [0.3, 0.9, 0.2], a: 0.5, p: 1 }, onTick: (o) => { o.addStatus('poison', 2, e.dmg * 0.4, e); }, particles: (zz) => { if (rnd() < 0.5) FX.add({ x: zz.x + rnd.range(-2, 2), y: zz.y + 0.3, z: zz.z + rnd.range(-2, 2), vy: 0.6, life: 1, size: 0.5, size2: 0.9, col: [0.4, 0.9, 0.2], add: false, a: 0.35 }); } }) }); },
  web(e, t) { e.shoot({ kind: 'orb', speed: 14, col: [0.95, 0.95, 0.95], size: 0.3, sound: 'whoosh', onHit: (o) => o.addStatus('webbed', 1.6, 1) }); },
};

function spawnEnemy(id, x, z, o = {}) {
  const type = ENEMIES[id]; if (!type) { console.warn('Unbekannter Gegner', id); return null; }
  const run = G.run;
  const y = o.y ?? run.world.groundAt(x, z, (o.yHint ?? 40));
  const e = new Enemy(type, x, y + (type.fly ? (type.hover || 2) : 0), z, o);
  if (o.noDrops) e.noDrops = true;
  run.entities.push(e);
  if (e.boss) { run.bossBar = e; }
  return e;
}
