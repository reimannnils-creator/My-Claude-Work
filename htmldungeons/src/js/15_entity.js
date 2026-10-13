// Spielzustand G, Entitäten-Basis, Physik gegen die Blockwelt, Zustände.

const TEAM = { NEUTRAL: 0, HERO: 1, ENEMY: 2 };
const G = {
  R: null, cam: null, camCtl: null, run: null, profile: null, settings: null,
  time: 0, dt: 0, realDt: 0, mode: 'boot', hitstop: 0, shake: 0, timeScale: 1, paused: false,
  stats: null, // berechnete Spielerwerte
};
const GRAV = 30, STEP = 1.05;
let ENT_ID = 1;

// Zustände: Dauer t, Stärke v
const STATUS = {
  burn: { name: 'Brennend', col: [1, 0.5, 0.15], bad: true, icon: '🔥' },
  poison: { name: 'Vergiftet', col: [0.4, 0.9, 0.2], bad: true, icon: '☠' },
  slow: { name: 'Verlangsamt', col: [0.5, 0.8, 1], bad: true, icon: '❄' },
  freeze: { name: 'Eingefroren', col: [0.6, 0.9, 1], bad: true, icon: '❄' },
  stun: { name: 'Betäubt', col: [1, 1, 0.5], bad: true, icon: '✦' },
  shock: { name: 'Geschockt', col: [0.7, 0.85, 1], bad: true, icon: 'ϟ' },
  weak: { name: 'Geschwächt', col: [0.6, 0.5, 0.7], bad: true, icon: '↓' },
  chained: { name: 'Gefesselt', col: [0.7, 0.7, 0.7], bad: true, icon: '⛓' },
  webbed: { name: 'Eingesponnen', col: [0.9, 0.9, 0.9], bad: true, icon: '#' },
  soulsick: { name: 'Seelenkrank', col: [0.4, 1, 0.9], bad: true, icon: '◌' },
  strength: { name: 'Stärke', col: [1, 0.4, 0.3], bad: false, icon: '⚔' },
  haste: { name: 'Eile', col: [0.6, 1, 0.8], bad: false, icon: '»' },
  shield: { name: 'Schild', col: [1, 0.9, 0.4], bad: false, icon: '◈' },
  regen: { name: 'Regeneration', col: [0.5, 1, 0.5], bad: false, icon: '+' },
  invis: { name: 'Schattenhülle', col: [0.5, 0.4, 0.8], bad: false, icon: '◐' },
  fortify: { name: 'Gestärkt', col: [0.9, 0.8, 0.5], bad: false, icon: '▣' },
  artificing: { name: 'Reliktrausch', col: [0.9, 0.5, 1], bad: false, icon: '✧' },
};

class Entity {
  constructor(o = {}) {
    this.id = ENT_ID++;
    this.x = o.x || 0; this.y = o.y || 0; this.z = o.z || 0;
    this.vx = 0; this.vy = 0; this.vz = 0; this.kx = 0; this.kz = 0;
    this.yaw = o.yaw || 0; this.radius = o.radius || 0.4; this.height = o.height || 1.8;
    this.team = o.team ?? TEAM.NEUTRAL; this.maxHp = o.hp || 20; this.hp = this.maxHp;
    this.alive = true; this.dead = false; this.deadT = 0; this.onGround = false; this.inLiquid = 0;
    this.status = {}; this.flash = 0; this.hurtT = 0; this.t = rnd() * 10; this.walkPh = 0; this.walkAmt = 0;
    this.rig = null; this.anim = { t: 0, walk: 0, phase: 0, atk: null, roll: -1 };
    this.solid = true; this.mass = o.mass || 1; this.fly = !!o.fly; this.noGrav = !!o.noGrav;
    this.speedMul = 1; this.remove = false; this.scale = o.scale || 1; this.invuln = 0;
    this.lastHitBy = null; this.knockRes = o.knockRes || 0; this.boss = false; this.elite = false;
  }
  get run() { return G.run; }
  get world() { return G.run.world; }
  dist(o) { return Math.hypot(o.x - this.x, o.z - this.z); }
  dist3(o) { return Math.hypot(o.x - this.x, (o.y + o.height * 0.5) - (this.y + this.height * 0.5), o.z - this.z); }
  angleTo(o) { return Math.atan2(o.x - this.x, o.z - this.z); }
  fwd() { return [Math.sin(this.yaw), Math.cos(this.yaw)]; }
  has(s) { return this.status[s] && this.status[s].t > 0; }
  addStatus(name, t, v = 1, src = null) {
    if (!this.alive) return;
    if (STATUS[name] && STATUS[name].bad && this.team === TEAM.HERO && G.stats) t *= 1 - G.stats.statusRes;
    if (STATUS[name] && STATUS[name].bad && this.boss && (name === 'freeze' || name === 'stun' || name === 'chained')) t *= 0.35;
    const cur = this.status[name];
    if (!cur || cur.t < t || cur.v < v) this.status[name] = { t: Math.max(t, cur ? cur.t : 0), v: Math.max(v, cur ? cur.v : 0), src, tick: 0 };
  }
  clearBad() { for (const k in this.status) if (STATUS[k] && STATUS[k].bad) delete this.status[k]; }
  moveMul() {
    let m = this.speedMul;
    if (this.has('slow')) m *= 0.55; if (this.has('freeze') || this.has('stun') || this.has('chained') || this.has('webbed')) m = 0;
    if (this.has('haste')) m *= 1.35; if (this.inLiquid === 1) m *= 0.65; if (this.inLiquid === 2) m *= 0.5;
    return m;
  }
  canAct() { return this.alive && !this.has('freeze') && !this.has('stun'); }
  // Statuseffekte ticken
  tickStatus(dt) {
    for (const k in this.status) {
      const s = this.status[k];
      s.t -= dt;
      if (s.t <= 0) { delete this.status[k]; continue; }
      s.tick -= dt;
      if (s.tick <= 0) {
        s.tick = 0.5;
        if (k === 'burn') { dealDamage(this, s.v * 0.5, { src: s.src, kind: 'fire', noKnock: true, color: '#ff8a30', noHooks: true }); FXK.smoke(this.x, this.y + this.height * 0.8, this.z, 2, [0.3, 0.3, 0.3], 0.3); }
        if (k === 'poison') dealDamage(this, s.v * 0.5, { src: s.src, kind: 'poison', noKnock: true, color: '#8aff40', noHooks: true });
        if (k === 'soulsick') dealDamage(this, s.v * 0.5, { src: s.src, kind: 'soul', noKnock: true, color: '#60ffe0', noHooks: true });
        if (k === 'regen' && this.alive) this.heal(s.v * 0.5);
      }
      if (k === 'burn' && rnd() < dt * 12) FX.add({ x: this.x + rnd.range(-0.3, 0.3), y: this.y + rnd.range(0.2, this.height), z: this.z + rnd.range(-0.3, 0.3), vy: 2, life: 0.4, size: 0.18, col: [1, 0.7, 0.2], col2: [1, 0.2, 0.05], shape: 1 });
      if (k === 'poison' && rnd() < dt * 6) FX.add({ x: this.x + rnd.range(-0.3, 0.3), y: this.y + rnd.range(0.3, this.height), z: this.z + rnd.range(-0.3, 0.3), vy: 0.8, life: 0.6, size: 0.12, col: [0.4, 1, 0.2], shape: 1 });
      if ((k === 'freeze' || k === 'slow') && rnd() < dt * 5) FX.add({ x: this.x + rnd.range(-0.4, 0.4), y: this.y + rnd.range(0.2, this.height), z: this.z + rnd.range(-0.4, 0.4), vy: -0.3, life: 0.6, size: 0.1, col: [0.7, 0.9, 1], shape: 0 });
      if (k === 'stun' && rnd() < dt * 8) { const a = G.time * 6; FX.add({ x: this.x + Math.cos(a) * 0.4, y: this.y + this.height + 0.2, z: this.z + Math.sin(a) * 0.4, life: 0.3, size: 0.12, col: [1, 1, 0.5], shape: 0 }); }
      if (k === 'shock' && rnd() < dt * 6) FX.add({ x: this.x + rnd.range(-0.4, 0.4), y: this.y + rnd.range(0.2, this.height), z: this.z + rnd.range(-0.4, 0.4), life: 0.15, size: 0.18, col: [0.7, 0.85, 1], shape: 0 });
      if (k === 'strength' && rnd() < dt * 4) FX.add({ x: this.x + rnd.range(-0.4, 0.4), y: this.y + 0.2, z: this.z + rnd.range(-0.4, 0.4), vy: 2, life: 0.6, size: 0.1, col: [1, 0.3, 0.2], shape: 0 });
      if (k === 'shield' && rnd() < dt * 4) FX.add({ x: this.x + rnd.range(-0.6, 0.6), y: this.y + rnd.range(0.2, this.height), z: this.z + rnd.range(-0.6, 0.6), life: 0.4, size: 0.1, col: [1, 0.9, 0.4], shape: 0 });
    }
  }
  heal(n) {
    if (!this.alive || n <= 0) return 0;
    const old = this.hp; this.hp = Math.min(this.maxHp, this.hp + n);
    const d = this.hp - old;
    if (d >= 1 && this.team === TEAM.HERO) UI.floatText(this.x, this.y + this.height + 0.3, this.z, '+' + Math.round(d), '#7dff7a', 0.9);
    return d;
  }
  // Physik: Bewegung mit Kollision, Schwerkraft, Flüssigkeiten
  physics(dt, wx, wz) {
    const w = this.world;
    // Rückstoß abbauen
    const kd = Math.max(0, 1 - dt * 8);
    this.kx *= kd; this.kz *= kd;
    const mx = (wx + this.kx) * dt, mz = (wz + this.kz) * dt;
    if (this.fly) {
      this.x += mx; this.z += mz;
      this.x = clamp(this.x, 1, w.W - 1); this.z = clamp(this.z, 1, w.D - 1);
      return;
    }
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(mz)) / 0.3));
    for (let s = 0; s < steps; s++) {
      this.tryMove(mx / steps, 0);
      this.tryMove(0, mz / steps);
    }
    // Schwerkraft
    if (!this.noGrav) {
      this.vy -= GRAV * dt;
      if (this.inLiquid === 1) this.vy = Math.max(this.vy, -4);
      this.y += this.vy * dt;
      const g = this.groundUnder();
      if (this.y <= g) {
        if (!this.onGround && this.vy < -8) this.onLand(-this.vy);
        if (g - this.y < 0.6 || this.vy <= 0) { this.y = Math.max(this.y, g - 0.0) ; }
        this.y = g; this.vy = Math.max(0, this.vy); this.onGround = true;
      } else this.onGround = this.y - g < 0.02;
      // Schritt-Glättung nach oben
      if (this.stepY && this.stepY > 0) this.stepY = Math.max(0, this.stepY - dt * 6);
    }
    // Kopf an Decke
    if (this.vy > 0 && !w.clearAt(this.x, this.z, this.y, this.height)) this.vy = 0;
    const lq = w.liquidAt(this.x, this.y + 0.3, this.z);
    this.inLiquid = lq;
    if (lq === 2) this.onLava(dt);
    if (this.y < -12) this.onVoid();
  }
  groundUnder() {
    const w = this.world, r = this.radius * 0.7;
    let g = -50;
    for (const [ox, oz] of [[0, 0], [r, r], [-r, r], [r, -r], [-r, -r]]) g = Math.max(g, w.groundAt(this.x + ox, this.z + oz, this.y + 0.55));
    return g;
  }
  tryMove(dx, dz) {
    if (!dx && !dz) return;
    const w = this.world, r = this.radius;
    const nx = this.x + dx, nz = this.z + dz;
    let maxG = -50;
    const pts = [[r, r], [-r, r], [r, -r], [-r, -r], [r, 0], [-r, 0], [0, r], [0, -r]];
    for (const [ox, oz] of pts) {
      const cx = nx + ox, cz = nz + oz;
      const stepH = this.onGround || this.fly ? STEP : 0.35;
      const g = w.groundAt(cx, cz, this.y + stepH + 0.01);
      if (g > this.y + stepH + 0.01) return;
      if (!w.clearAt(cx, cz, Math.max(g, this.y), this.height * 0.95)) return;
      maxG = Math.max(maxG, g);
    }
    // Gegner meiden Lava, wenn sie nicht hineingeschubst werden
    if (this.team === TEAM.ENEMY && !this.fly && Math.abs(this.kx) + Math.abs(this.kz) < 1) {
      if (w.liquidAt(nx, maxG - 0.5, nz) === 2) return;
      if (maxG < this.y - 2.5 && this.onGround && !this.jumper) return;
    }
    this.x = nx; this.z = nz;
    if (maxG > this.y && this.onGround) { this.stepY = (this.stepY || 0) + (maxG - this.y); this.y = maxG; }
  }
  onLand(v) { }
  onLava(dt) { if (!this._lavaT || G.time - this._lavaT > 0.5) { this._lavaT = G.time; dealDamage(this, this.maxHp * 0.06 + 4, { kind: 'fire', color: '#ff7a2a', noKnock: true }); this.addStatus('burn', 3, 4); this.vy = 7; } }
  onVoid() { this.die(null); }
  hurt(amount, o) { }
  die(src) {
    if (!this.alive) return;
    this.alive = false; this.dead = true; this.deadT = 0; this.hp = 0;
    this.onDeath(src);
  }
  onDeath(src) { }
  update(dt) { }
  draw(R) { }
  // Rendering-Hilfe: Wurzelmatrix
  rootMatrix(m, yOff = 0) {
    M4.identity(m); M4.translate(m, this.x, this.y + yOff - (this.stepY || 0), this.z); M4.rotateY(m, this.yaw);
    if (this.scale !== 1) M4.scale(m, this.scale, this.scale, this.scale);
    return m;
  }
}
const _rootM = M4.create();

// Entitäten in Umkreis
function entitiesNear(x, z, r, filter) {
  const out = [];
  if (!G.run) return out;
  for (const e of G.run.entities) { if (!e.alive) continue; if (Math.hypot(e.x - x, e.z - z) - e.radius > r) continue; if (filter && !filter(e)) continue; out.push(e); }
  return out;
}
function enemiesNear(x, z, r) { return entitiesNear(x, z, r, (e) => e.team === TEAM.ENEMY && e.targetable !== false); }
function nearestEnemy(x, z, r, filter) {
  let best = null, bd = r;
  for (const e of G.run.entities) { if (!e.alive || e.team !== TEAM.ENEMY || e.targetable === false) continue; if (filter && !filter(e)) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < bd) { bd = d; best = e; } }
  return best;
}
