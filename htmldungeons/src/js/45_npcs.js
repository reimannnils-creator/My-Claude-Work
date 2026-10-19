// Verbündete und NPCs: Dorfbewohner, Begleiter (Wolf, Golem, Fuchs, Biene …), Lager-Figuren.

const VILLAGER_LOOKS = [
  { skin: '#e0b090', hair: '#6a3a1a', shirt: '#a85a3a', pants: '#4a3a2a', robe: '#8a6a4a', nose: '#d09a7a' },
  { skin: '#c88a64', hair: '#2a1a10', shirt: '#4a7a3a', pants: '#3a3a2a', nose: '#b07a54', beard: '#2a1a10' },
  { skin: '#f0c8a8', hair: '#d8c070', shirt: '#6a5aa0', pants: '#3a3050', robe: '#5a4a8a', nose: '#e0b090', longHair: true },
  { skin: '#8a5a3e', hair: '#1a1210', shirt: '#c08a3a', pants: '#5a3a2a', nose: '#7a4a2e' },
  { skin: '#e8b48e', hair: '#a8a8a8', shirt: '#3a6a8a', pants: '#2a3a4a', nose: '#d8a07e', beard: '#c0c0c0', hat: 'kappe', hatCol: '#7a4a2a' },
  { skin: '#d0a080', hair: '#c4552a', shirt: '#8a3a4a', pants: '#3a2a2a', robe: '#7a3040', nose: '#c08a6a', longHair: true },
];

class Villager extends Entity {
  constructor(x, y, z, o = {}) {
    super({ x, y, z, team: TEAM.HERO, hp: 60, radius: 0.36, height: 1.8 });
    this.look = o.look || rnd.pick(VILLAGER_LOOKS);
    this.rig = mkRig(humanoidDef(this.look)); this.follow = !!o.follow; this.cheer = o.cheer || 0; this.untargetable = !o.targetable;
    this.isVillager = true; this.name = o.name || 'Dorfbewohner';
  }
  update(dt) {
    this.t += dt; this.tickStatus(dt);
    if (this.flash > 0) this.flash -= dt;
    if (!this.alive) { this.deadT += dt; if (this.deadT > 2) this.remove = true; this.physics(dt, 0, 0); return; }
    let mv = [0, 0];
    this.cheer = Math.max(0, this.cheer - dt);
    const p = G.player;
    if (this.follow && p && this.cheer <= 0) {
      const tx = this.escortTarget ? this.escortTarget[0] : p.x, tz = this.escortTarget ? this.escortTarget[1] : p.z;
      const d = Math.hypot(tx - this.x, tz - this.z);
      if (d > (this.escortTarget ? 0.5 : 3)) { mv = [(tx - this.x) / d, (tz - this.z) / d]; this.yaw = approachAngle(this.yaw, Math.atan2(mv[0], mv[1]), dt * 8); }
      if (d > 25 && !this.escortTarget) { this.x = p.x - Math.sin(p.yaw) * 2; this.z = p.z - Math.cos(p.yaw) * 2; this.y = p.y; }
    }
    const sp = (this.escortTarget ? 2.2 : 5.0) * this.moveMul();
    this.physics(dt, mv[0] * sp, mv[1] * sp);
    this.walkAmt = lerp(this.walkAmt, Math.hypot(mv[0], mv[1]), dt * 8); this.walkPh += dt * 9 * this.walkAmt;
    animate(this.rig, { t: this.t, walk: this.walkAmt, phase: this.walkPh, cheer: this.cheer > 0, hurt: Math.max(0, this.hurtT / 0.25), dead: this.alive ? 0 : this.deadT, wave: this.waving, sit: this.sitting, point: this.pointing });
  }
  draw(R) { drawRig(R, this.rig, this.rootMatrix(_rootM), { flash: this.flash > 0 ? 0.6 : 0, alpha: this.alive ? 1 : 1 - clamp(this.deadT - 1, 0, 1) }); R.pushDecal(this.x, this.y + 0.03, this.z, 0.5, 0, 0, 0, 0, 0.45); }
}

// Begleiter, die kämpfen. kind: wolf | golem | fox | bee | prickle | wobble | llama | spirit
const COMPANIONS = {
  wolf: { name: 'Wolf', model: () => quadDef({ col: '#d8d8dc', col2: '#c0c0c8', eyes: '#3a3a3a' }), hp: 40, dmg: 6, speed: 7, range: 1.4, cd: 0.9, radius: 0.4, height: 0.9 },
  golem: { name: 'Steingolem', model: () => golemDef({ scale: 0.7, col: '#9a948a', col2: '#6a8a4a', glow: '#ffd070' }), hp: 160, dmg: 18, speed: 3.8, range: 2.2, cd: 1.6, radius: 0.8, height: 2.1, slam: true },
  fox: { name: 'Geisterfuchs', model: () => quadDef({ col: '#80e0ff', col2: '#c0f4ff', eyes: '#ffffff', eyeEm: 1, scale: 0.75 }), hp: 50, dmg: 5, speed: 7.5, range: 1.3, cd: 0.8, radius: 0.35, height: 0.8, ghost: true },
  bee: { name: 'Biene', model: () => flyerDef({ col: '#f0c030', wing: '#e8f0ff', eyes: '#1a1a1a', scale: 0.45 }), hp: 10, dmg: 3, speed: 8, range: 1.0, cd: 0.6, radius: 0.25, height: 0.5, fly: true, life: 12 },
  prickle: { name: 'Stachling', model: () => slimeDef({ col: '#6aa040', eyes: '#1a1a1a', scale: 0.6 }), hp: 60, dmg: 7, speed: 5.5, range: 1.4, cd: 1.0, radius: 0.35, height: 0.6, thorns: true },
  wobble: { name: 'Wackelstein', model: () => slimeDef({ col: '#a0a0b0', core: '#80d0ff', coreEm: 1, eyes: '#202030', scale: 0.7 }), hp: 120, dmg: 4, speed: 4.5, range: 1.4, cd: 1.4, radius: 0.4, height: 0.7, taunt: true },
  llama: { name: 'Lama', model: () => quadDef({ col: '#e8e0d0', col2: '#c8b8a0', eyes: '#2a2a2a', scale: 1.1 }), hp: 70, dmg: 6, speed: 6, range: 7, cd: 1.6, radius: 0.45, height: 1.4, spit: true },
  spirit: { name: 'Geisterlicht', model: () => wraithDef({ col: '#60c0ff', hood: '#80e0ff', eyes: '#ffffff', scale: 0.5 }), hp: 25, dmg: 5, speed: 7, range: 1.2, cd: 0.7, radius: 0.3, height: 0.9, fly: true, life: 10 },
};
const _compDefs = {};
class Companion extends Entity {
  constructor(kind, x, y, z, o = {}) {
    const C = COMPANIONS[kind];
    super({ x, y, z, team: TEAM.HERO, hp: C.hp * (1 + (G.stats ? G.stats.companionHp : 0)) * (o.power || 1), radius: C.radius, height: C.height, fly: C.fly });
    this.kind = kind; this.C = C; this.isCompanion = true; this.life = o.life || C.life || 0; this.power = o.power || 1; this.permanent = !!o.permanent;
    if (!_compDefs[kind]) _compDefs[kind] = C.model();
    this.rig = mkRig(_compDefs[kind]); this.atkCd = 0; this.atkInfo = null; this.target = null; this.slot = o.slot;
    FXK.spawn(x, y, z, [0.5, 0.8, 1]);
  }
  update(dt) {
    this.t += dt; this.tickStatus(dt); if (this.flash > 0) this.flash -= dt;
    if (!this.alive) { this.deadT += dt; if (this.deadT > 1.2) this.remove = true; return; }
    if (this.life > 0) { this.life -= dt; if (this.life <= 0) { FXK.smoke(this.x, this.y + 0.5, this.z, 6, [0.8, 0.8, 0.9]); this.remove = true; this.alive = false; return; } }
    const p = G.player; let mv = [0, 0];
    this.atkCd -= dt;
    if (!this.target || !this.target.alive || this.dist(this.target) > 14) this.target = nearestEnemy(this.x, this.z, 12);
    const t = this.target;
    if (t && !G.cutscene) {
      const d = this.dist(t);
      this.yaw = approachAngle(this.yaw, this.angleTo(t), dt * 10);
      if (this.C.spit && d < this.C.range && this.atkCd <= 0) { this.atkCd = this.C.cd; spawnProjectile({ x: this.x, y: this.y + 1.2, z: this.z, vx: Math.sin(this.yaw) * 16, vy: 1, vz: Math.cos(this.yaw) * 16, grav: 4, team: TEAM.HERO, dmg: this.C.dmg * this.power * this.dmgScale(), src: this, kind: 'orb', trail: [0.9, 0.9, 0.8], size: 0.2 }); }
      else if (d < this.C.range + t.radius && this.atkCd <= 0) {
        this.atkCd = this.C.cd; this.atkInfo = { t: 0 };
        const dmg = this.C.dmg * this.power * this.dmgScale();
        if (this.C.slam) { explode(this.x + Math.sin(this.yaw) * 1.2, this.y, this.z + Math.cos(this.yaw) * 1.2, 2.2, dmg, { src: this, team: TEAM.ENEMY, col: [0.8, 0.7, 0.5], knock: 6 }); }
        else dealDamage(t, dmg, { src: this, kind: 'melee', knock: 2 });
        if (this.C.ghost) t.addStatus('slow', 1.5, 1);
      } else if (d > this.C.range * 0.8) mv = [(t.x - this.x) / d, (t.z - this.z) / d];
    } else if (p) {
      const d = this.dist(p);
      if (d > 3) { mv = [(p.x - this.x) / d, (p.z - this.z) / d]; this.yaw = approachAngle(this.yaw, Math.atan2(mv[0], mv[1]), dt * 8); }
      if (d > 22) { this.x = p.x - Math.sin(p.yaw) * 1.5; this.z = p.z - Math.cos(p.yaw) * 1.5; this.y = p.y + (this.fly ? 1.5 : 0); }
    }
    if (this.C.taunt) for (const e of enemiesNear(this.x, this.z, 6)) if (rnd() < dt) e.target = this;
    const sp = this.C.speed * this.moveMul();
    this.physics(dt, mv[0] * sp, mv[1] * sp);
    if (this.fly) { const g = this.world.groundAt(this.x, this.z, this.y + 3); this.y = lerp(this.y, g + 1.2, dt * 4); }
    this.walkAmt = lerp(this.walkAmt, Math.hypot(mv[0], mv[1]), dt * 8); this.walkPh += dt * 10 * this.walkAmt;
    let atk = null; if (this.atkInfo) { this.atkInfo.t += dt / 0.4; if (this.atkInfo.t > 1) this.atkInfo = null; else atk = { kind: this.C.slam ? 'slam' : 'punch', p: this.atkInfo.t }; }
    animate(this.rig, { t: this.t, walk: this.walkAmt, phase: this.walkPh, atk, dead: 0 });
  }
  dmgScale() { return powerMult(G.profile ? G.profile.level * 1.6 : 1) ; }
  onDeath() { FXK.smoke(this.x, this.y + 0.5, this.z, 8); if (this.permanent) this.respawnT = 15; }
  draw(R) {
    drawRig(R, this.rig, this.rootMatrix(_rootM), { flash: this.flash > 0 ? 0.6 : 0, alpha: this.C.ghost ? 0.7 : 1, emBoost: this.C.ghost ? 0.4 : 0 });
    R.pushDecal(this.x, this.world.groundAt(this.x, this.z, this.y + 0.5) + 0.03, this.z, this.radius * 1.5, 0, 0, 0, 0, 0.4);
    if (this.hp < this.maxHp) R.pushDecal(this.x, this.y + 0.05, this.z, this.radius * 1.8, 4, 0.4, 0.8, 1, 0.35);
  }
}
function summonCompanion(kind, o = {}) {
  const p = G.player; if (!p) return null;
  const a = rnd() * TAU, x = p.x + Math.cos(a) * 1.5, z = p.z + Math.sin(a) * 1.5;
  const c = new Companion(kind, x, G.run.world.groundAt(x, z, p.y + 2) + (COMPANIONS[kind].fly ? 1.2 : 0), z, o);
  G.run.entities.push(c); G.run.allies.push(c);
  AUDIO.play('summon', 0.6);
  return c;
}

// Lager-NPC mit Dialog/Handlung
class NPC extends Villager {
  constructor(x, y, z, o = {}) {
    super(x, y, z, { look: o.look, name: o.name });
    this.role = o.role; this.title = o.title || ''; this.lines = o.lines || []; this.onTalk = o.onTalk; this.yaw = o.yaw || 0; this.home = [x, z]; this.homeYaw = this.yaw;
    this.interact = (p) => { this.yaw = this.angleTo(p); if (this.onTalk) this.onTalk(this, p); };
  }
  get prompt() { return 'Sprechen mit ' + this.name; }
  update(dt) {
    super.update(dt);
    const p = G.player;
    if (p && this.dist(p) < 4) this.yaw = approachAngle(this.yaw, this.angleTo(p), dt * 4);
    else this.yaw = approachAngle(this.yaw, this.homeYaw, dt * 2);
    this.x = this.home[0]; this.z = this.home[1];
  }
  draw(R) {
    super.draw(R);
    if (this.role && G.player && this.dist(G.player) < 9) UI.worldLabel(this, this.name, this.title, this.questMark);
  }
}
