// Interaktive Objekte und Aufsammelbares.

class Prop {
  constructor(kind, x, y, z, o = {}) {
    this.kind = kind; this.x = x; this.y = y; this.z = z; this.done = false; this.t = rnd() * 10; this.alive = true;
    this.yaw = o.yaw || 0; this.id = o.id || (kind + '_' + Math.round(x) + '_' + Math.round(z)); Object.assign(this, o);
  }
  get prompt() { return 'Benutzen'; }
  update(dt) { this.t += dt; }
  draw(R) { }
}

// --- Truhe ---
class Chest extends Prop {
  constructor(x, y, z, o = {}) { super('chest', x, y, z, o); this.tier = o.tier || 'normal'; this.open = 0; this.interact = this.doOpen; }
  get prompt() { return this.tier === 'gold' ? 'Goldtruhe öffnen' : this.tier === 'cursed' ? 'Verfluchte Truhe öffnen' : 'Truhe öffnen'; }
  doOpen(p) {
    if (this.done) return;
    this.done = true; AUDIO.play('chest', 0.9);
    G.run.markDone(this.id);
    if (this.tier === 'cursed') {
      UI.toast('Die Truhe war verflucht! Besiege die Wächter.', 'warn');
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; spawnEnemy(rnd.pick(G.run.bio.enemies), this.x + Math.cos(a) * 3, this.z + Math.sin(a) * 3, { spawnFx: true, aggro: true, elite: i === 0 }); }
    }
    G.run.stats.chests++;
    const n = this.tier === 'gold' ? 4 : this.tier === 'cursed' ? 4 : 2;
    G.run.dropLoot(this.x, this.y + 0.8, this.z, { items: n, gold: this.tier === 'gold' ? 60 : 20, minRarity: this.tier === 'gold' ? 1 : this.tier === 'cursed' ? 1 : 0, food: rnd() < 0.4 ? 1 : 0, arrows: rnd() < 0.5 ? 1 : 0 });
    if (G.run.onChest) G.run.onChest(this);
  }
  update(dt) { super.update(dt); if (this.done) this.open = Math.min(1, this.open + dt * 3); }
  draw(R) {
    const m = R.tmpM, c = this.tier === 'gold' ? [0.9, 0.7, 0.2] : this.tier === 'cursed' ? [0.35, 0.2, 0.45] : [0.55, 0.36, 0.2];
    const trim = this.tier === 'gold' ? [1, 0.9, 0.5] : this.tier === 'cursed' ? [0.7, 0.3, 1] : [0.75, 0.7, 0.6];
    const base = M4.create(); M4.identity(base); M4.translate(base, this.x, this.y, this.z); M4.rotateY(base, this.yaw);
    const b1 = M4.create(); M4.copy(b1, base); M4.translate(b1, 0, 0.32, 0); M4.scale(b1, 1.0, 0.64, 0.7); R.pushBox(b1, c[0], c[1], c[2], 0, 0, 1, MAT.wood);
    const lid = M4.create(); M4.copy(lid, base); M4.translate(lid, 0, 0.64, -0.35); M4.rotateX(lid, -this.open * 1.7); M4.translate(lid, 0, 0.13, 0.35); M4.scale(lid, 1.04, 0.28, 0.74); R.pushBox(lid, c[0] * 1.1, c[1] * 1.1, c[2] * 1.1, 0, 0, 1, MAT.wood);
    const lk = M4.create(); M4.copy(lk, base); M4.translate(lk, 0, 0.58, 0.37); M4.scale(lk, 0.16, 0.2, 0.06); R.pushBox(lk, trim[0], trim[1], trim[2], this.tier === 'cursed' ? 1 : 0.2);
    for (const sx of [-0.45, 0.45]) { const st = M4.create(); M4.copy(st, base); M4.translate(st, sx, 0.4, 0); M4.scale(st, 0.08, 0.82, 0.74); R.pushBox(st, trim[0] * 0.8, trim[1] * 0.8, trim[2] * 0.8, 0, 0, 1, MAT.plate); }
    if (!this.done) { R.pushDecal(this.x, this.y + 0.04, this.z, 1.1, 4, trim[0], trim[1], trim[2], 0.35); if (rnd() < 0.05) FXK.sparkle(this.x, this.y + 1, this.z, trim, 1); }
    R.pushDecal(this.x, this.y + 0.03, this.z, 0.9, 0, 0, 0, 0, 0.4);
  }
}

// --- Leuchtfeuer (Checkpoint) ---
class Shrine extends Prop {
  constructor(x, y, z, o = {}) { super('shrine', x, y, z, o); this.lit = !!o.lit; this.interact = this.activate; this.iRange = 2.6; }
  get prompt() { return this.lit ? 'Leuchtfeuer (aktiv)' : 'Leuchtfeuer entzünden'; }
  activate(p) {
    if (this.lit) { if (G.run.checkpoint !== this) { G.run.checkpoint = this; UI.toast('Rückkehrpunkt gesetzt'); } return; }
    this.lit = true; G.run.checkpoint = this; G.run.markDone(this.id);
    AUDIO.play('bell', 0.8); FXK.levelUp(this.x, this.y, this.z);
    p.heal(p.maxHp * 0.3);
    UI.toast('Leuchtfeuer entzündet – Rückkehrpunkt gesetzt', 'good');
    G.run.autosave && G.run.autosave();
  }
  draw(R) {
    const fl = this.lit;
    R.pushCube(this.x, this.y + 0.2, this.z, 1.4, 0.4, 1.4, 0.5, 0.5, 0.55, 0, 0, 1, 0, MAT.stone);
    R.pushCube(this.x, this.y + 0.9, this.z, 0.5, 1.0, 0.5, 0.55, 0.55, 0.6, 0, 0, 1, 0, MAT.stone);
    R.pushCube(this.x, this.y + 1.55, this.z, 0.9, 0.3, 0.9, 0.45, 0.45, 0.5, 0, 0, 1, 0, MAT.stone);
    const c = fl ? [1, 0.75, 0.3] : [0.4, 0.5, 0.7];
    R.pushCube(this.x, this.y + 1.95, this.z, 0.4, 0.4, 0.4, c[0], c[1], c[2], fl ? 1.8 : 0.4, this.t, 1, this.t * 0.7);
    if (fl) { G.run.dynLights.push([this.x, this.y + 2.2, this.z, 9, 2.2, 1.4, 0.6]); if (rnd() < 0.4) FX.add({ x: this.x + rnd.range(-0.2, 0.2), y: this.y + 2.1, z: this.z + rnd.range(-0.2, 0.2), vy: 1.6, life: 0.7, size: 0.2, size2: 0.02, col: [1, 0.8, 0.3], col2: [1, 0.3, 0.1] }); }
    R.pushDecal(this.x, this.y + 0.42, this.z, 1.6, 5, c[0], c[1], c[2], fl ? 0.7 : 0.3);
  }
}

// --- Portal (Levelende / Rückkehr) ---
class Portal extends Prop {
  constructor(x, y, z, o = {}) { super('portal', x, y, z, o); this.interact = this.enter; this.iRange = 2.8; this.color = o.color || [0.5, 0.8, 1]; }
  get canInteract() { return !G.run || G.run.portalOpen(); }
  get prompt() { return this.label || 'Portal betreten'; }
  enter(p) { if (this.onEnter) return this.onEnter(p); G.run.completeLevel(); }
  draw(R) {
    const open = !G.run || G.run.portalOpen();
    const c = open ? this.color : [0.3, 0.3, 0.35];
    const base = M4.create(); M4.identity(base); M4.translate(base, this.x, this.y, this.z); M4.rotateY(base, this.yaw);
    const box = (x, y, z, sx, sy, sz, col, em, mat = MAT.stone) => { const m = M4.create(); M4.copy(m, base); M4.translate(m, x, y, z); M4.scale(m, sx, sy, sz); R.pushBox(m, col[0], col[1], col[2], em, 0, 1, mat); };
    box(-1.5, 1.8, 0, 0.6, 3.6, 0.7, [0.45, 0.45, 0.5], 0); box(1.5, 1.8, 0, 0.6, 3.6, 0.7, [0.45, 0.45, 0.5], 0); box(0, 3.75, 0, 3.6, 0.6, 0.8, [0.42, 0.42, 0.48], 0);
    box(-1.5, 3.0, 0.38, 0.3, 0.3, 0.05, c, 1.5, -1); box(1.5, 3.0, 0.38, 0.3, 0.3, 0.05, c, 1.5, -1); box(0, 3.75, 0.42, 0.4, 0.3, 0.05, c, 1.5, -1);
    if (open) {
      box(0, 1.75, 0, 2.4, 3.3, 0.08, c, 0.9 + Math.sin(this.t * 3) * 0.2, MAT.glow);
      G.run && G.run.dynLights.push([this.x, this.y + 1.8, this.z, 10, c[0] * 2, c[1] * 2, c[2] * 2]);
      if (rnd() < 0.6) { const a = rnd() * TAU; FX.add({ x: this.x + Math.cos(this.yaw) * rnd.range(-1.1, 1.1), y: this.y + rnd.range(0.2, 3.3), z: this.z - Math.sin(this.yaw) * rnd.range(-1.1, 1.1), vy: 0.5, vx: Math.sin(a) * 0.3, life: 1, size: 0.15, col: c, col2: [1, 1, 1] }); }
    }
    R.pushDecal(this.x, this.y + 0.04, this.z, 2.4, 5, c[0], c[1], c[2], open ? 0.7 : 0.25);
  }
}

// --- Käfig mit Gefangenem ---
class Cage extends Prop {
  constructor(x, y, z, o = {}) {
    super('cage', x, y, z, o); this.interact = this.free; this.iRange = 2.4;
    const looks = VILLAGER_LOOKS; this.look = o.look || looks[Math.floor(rnd() * looks.length)];
    this.rig = mkRig(humanoidDef(this.look)); this.pt = rnd() * 10;
  }
  get prompt() { return 'Gefangene befreien'; }
  get canInteract() { return !this.done; }
  free(p) {
    if (this.done) return;
    const near = enemiesNear(this.x, this.z, 7).length;
    if (near > 0) { UI.toast('Erst die Wachen besiegen!', 'warn'); AUDIO.play('deny', 0.5); return; }
    this.done = true; G.run.markDone(this.id); AUDIO.play('quest', 0.8); FX.debris(this.x, this.y + 1, this.z, 12, [0.5, 0.5, 0.55], { speed: 4 });
    const v = new Villager(this.x, this.y, this.z, { look: this.look, follow: true, cheer: 1.5 });
    G.run.entities.push(v); G.run.allies.push(v);
    UI.floatText(this.x, this.y + 2.4, this.z, rnd.pick(['Danke!', 'Endlich frei!', 'Du bist meine Rettung!', 'Hurra!']), '#ffffff', 1);
    G.run.objectiveEvent('rescue', this);
  }
  draw(R) {
    this.pt += G.dt;
    if (!this.done) {
      const m = M4.create(); M4.identity(m); M4.translate(m, this.x, this.y, this.z);
      animate(this.rig, { t: this.pt, walk: 0, wave: Math.sin(this.pt * 0.7) > 0.3 });
      drawRig(R, this.rig, m, {});
      for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8], [0, -0.8], [0, 0.8], [-0.8, 0], [0.8, 0]]) R.pushCube(this.x + dx, this.y + 1.2, this.z + dz, 0.1, 2.4, 0.1, 0.35, 0.35, 0.38, 0, 0, 1, 0, MAT.plate);
      R.pushCube(this.x, this.y + 2.45, this.z, 1.8, 0.15, 1.8, 0.3, 0.3, 0.33, 0, 0, 1, 0, MAT.plate);
      R.pushCube(this.x, this.y + 0.06, this.z, 1.8, 0.12, 1.8, 0.3, 0.3, 0.33, 0, 0, 1, 0, MAT.plate);
      R.pushDecal(this.x, this.y + 0.15, this.z, 1.5, 4, 1, 0.9, 0.4, 0.4);
    }
  }
}

// --- Runensäule (Schalter) ---
class RunePillar extends Prop {
  constructor(x, y, z, o = {}) { super('pillar', x, y, z, o); this.interact = this.activate; this.on = false; this.col = o.col || [0.4, 0.8, 1]; }
  get prompt() { return this.on ? 'Runensäule (aktiv)' : 'Runensäule aktivieren'; }
  get canInteract() { return !this.on; }
  activate() { if (this.on) return; this.on = true; this.done = true; G.run.markDone(this.id); AUDIO.play('magic', 0.8); FXK.levelUp(this.x, this.y, this.z); G.run.objectiveEvent('pillar', this); }
  draw(R) {
    R.pushCube(this.x, this.y + 1.3, this.z, 0.8, 2.6, 0.8, 0.4, 0.4, 0.48, 0, 0, 1, 0, MAT.rune);
    const c = this.on ? this.col : [0.25, 0.25, 0.3];
    for (let i = 0; i < 3; i++) R.pushCube(this.x, this.y + 0.6 + i * 0.75, this.z + 0.42, 0.3, 0.3, 0.05, c[0], c[1], c[2], this.on ? 1.5 : 0.1);
    R.pushCube(this.x, this.y + 2.9, this.z, 0.4, 0.4, 0.4, c[0], c[1], c[2], this.on ? 2 : 0.2, this.t * (this.on ? 2 : 0.3), 1, this.t);
    if (this.on) G.run.dynLights.push([this.x, this.y + 2.8, this.z, 7, c[0] * 2, c[1] * 2, c[2] * 2]);
    R.pushDecal(this.x, this.y + 0.04, this.z, 1.3, 5, c[0], c[1], c[2], this.on ? 0.6 : 0.2);
  }
}

// --- Lore-Stein / Schild ---
class LoreStone extends Prop {
  constructor(x, y, z, o = {}) { super('lore', x, y, z, o); this.interact = this.read; this.text = o.text || '…'; this.title = o.title || 'Inschrift'; }
  get prompt() { return 'Lesen'; }
  read() { if (!this.done) { this.done = false; G.run.stats.lore++; G.run.markDone(this.id); } UI.showLore(this.title, this.text); AUDIO.play('uiOpen', 0.6); }
  draw(R) {
    R.pushCube(this.x, this.y + 0.7, this.z, 1.0, 1.4, 0.35, 0.5, 0.5, 0.55, 0, this.yaw, 1, 0, MAT.stone);
    R.pushCube(this.x, this.y + 0.8, this.z, 0.7, 0.8, 0.38, 0.4, 0.75, 0.9, 0.5 + Math.sin(this.t * 2) * 0.3, this.yaw, 1, 0, MAT.rune);
  }
}

// --- Rissige Wand (zerstörbar, führt zu Geheimraum) ---
class CrackedWall extends Prop {
  constructor(x, y, z, o = {}) { super('crack', x, y, z, o); this.hp = 3; this.blocks = o.blocks || []; this.hittable = true; }
  hitBy(p) {
    if (this.done) return;
    this.hp--; FX.debris(this.x, this.y + 1, this.z, 6, [0.5, 0.5, 0.5], { speed: 3 }); AUDIO.play('hit', 0.6, 0.7);
    if (this.hp <= 0) { this.done = true; G.run.markDone(this.id); for (const b of this.blocks) G.run.world.set(b[0], b[1], b[2], 0); G.run.world.remesh(G.R, 99); AUDIO.play('explode', 0.6); UI.toast('Ein geheimer Durchgang!', 'good'); G.run.stats.secrets++; G.run.objectiveEvent('secret', this); G.run.rebuildWalk(); }
  }
  draw(R) {
    if (this.done) return;
    if (rnd() < 0.03) FX.add({ x: this.x + rnd.range(-0.5, 0.5), y: this.y + rnd.range(0.3, 2), z: this.z + rnd.range(-0.5, 0.5), vy: -0.5, life: 0.8, size: 0.06, col: [0.6, 0.55, 0.5], add: false, a: 0.6, grav: 4, shape: 0 });
  }
}

// --- Aufsammelbares ---
class Pickup {
  constructor(kind, x, y, z, o = {}) {
    this.kind = kind; this.x = x; this.y = y; this.z = z; this.vx = o.vx ?? rnd.range(-2.5, 2.5); this.vy = o.vy ?? rnd.range(5, 8); this.vz = o.vz ?? rnd.range(-2.5, 2.5);
    this.t = 0; this.alive = true; this.item = o.item || null; this.amount = o.amount || 1; this.delay = o.delay ?? 0.45; this.ground = false;
    this.id = o.id;
  }
  update(dt) {
    this.t += dt;
    const w = G.run.world, p = G.player;
    if (!this.ground) {
      this.vy -= GRAV * 0.8 * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
      const g = w.groundAt(this.x, this.z, this.y + 0.5);
      if (this.y <= g) { this.y = g; if (this.vy < -3) this.vy *= -0.3; else { this.ground = true; this.vy = 0; } this.vx *= 0.5; this.vz *= 0.5; }
      if (!w.clearAt(this.x, this.z, this.y, 0.3)) { this.vx = -this.vx; this.vz = -this.vz; }
    }
    if (!p || !p.alive || this.t < this.delay) return;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    const magnet = this.kind === 'essence' ? 6 : this.kind === 'gold' ? 3.5 : this.kind === 'item' ? 1.3 : 2.2;
    if (d < magnet && Math.abs(p.y - this.y) < 3) {
      if (this.kind !== 'item') { const k = clamp(dt * 9, 0, 1); this.x = lerp(this.x, p.x, k); this.z = lerp(this.z, p.z, k); this.y = lerp(this.y, p.y + 1, k); this.ground = true; }
      if (d < (this.kind === 'item' ? 1.3 : 0.7)) this.collect(p);
    }
  }
  collect(p) {
    const run = G.run;
    switch (this.kind) {
      case 'gold': run.addGold(this.amount); AUDIO.play('coin', 0.5); break;
      case 'essence': p.addEssence(this.amount); AUDIO.play('essence', 0.5); FXK.essence(p.x, p.y + 1, p.z); break;
      case 'food': p.heal(p.maxHp * 0.25 * this.amount); AUDIO.play('heal', 0.6); UI.toast('Etwas Essbares: +Leben', 'good'); break;
      case 'arrows': p.ammo = Math.min(G.stats.ammoMax, p.ammo + 8); AUDIO.play('pickup', 0.5); UI.toast('+8 Pfeile'); break;
      case 'shards': run.addShards(this.amount); AUDIO.play('magic', 0.5); UI.toast('+' + this.amount + ' Splitter', 'good'); break;
      case 'quest': run.objectiveEvent('collect', this); AUDIO.play('quest', 0.6); break;
      case 'item': run.collectItem(this.item); break;
    }
    this.alive = false;
    if (this.id) run.markDone(this.id);
  }
  draw(R) {
    const bob = Math.sin(this.t * 3) * 0.08 + (this.ground ? 0.25 : 0);
    const y = this.y + bob;
    switch (this.kind) {
      case 'gold': R.pushCube(this.x, y, this.z, 0.22, 0.22, 0.06, 1, 0.8, 0.2, 0.4, this.t * 3, 1, 0, MAT.gold); break;
      case 'essence': R.pushParticle(this.x, y + 0.3, this.z, 0.35, 0.4, 1, 0.9, 0.9, true, 1); R.pushParticle(this.x, y + 0.3, this.z, 0.12, 1, 1, 1, 1, true, 1); break;
      case 'food': R.pushCube(this.x, y, this.z, 0.3, 0.3, 0.3, 0.85, 0.2, 0.2, 0.1, this.t, 1, 0, -1); R.pushCube(this.x, y + 0.2, this.z, 0.05, 0.12, 0.05, 0.35, 0.6, 0.2); break;
      case 'arrows': R.pushCube(this.x, y, this.z, 0.4, 0.1, 0.1, 0.6, 0.45, 0.3, 0, this.t, 1, 0, MAT.wood); R.pushCube(this.x, y + 0.1, this.z, 0.4, 0.1, 0.1, 0.6, 0.45, 0.3, 0, this.t + 0.3, 1, 0, MAT.wood); break;
      case 'shards': R.pushCube(this.x, y + 0.1, this.z, 0.18, 0.4, 0.18, 0.5, 0.95, 1, 1.4, this.t * 2, 1, 0.3, MAT.crystal); break;
      case 'quest': R.pushCube(this.x, y + 0.3, this.z, 0.3, 0.3, 0.3, 1, 0.85, 0.4, 1.4, this.t * 2, 1, this.t, MAT.crystal); R.pushDecal(this.x, this.y + 0.04, this.z, 0.9, 4, 1, 0.85, 0.4, 0.6); G.run.dynLights.push([this.x, this.y + 1, this.z, 5, 1.6, 1.2, 0.5]); break;
      case 'item': {
        const c = hexRGB(RARITY[this.item.rarity].col);
        drawItemModel(R, this.item, this.x, y + 0.45, this.z, this.t * 1.5);
        R.pushDecal(this.x, this.y + 0.04, this.z, 0.8, 4, c[0], c[1], c[2], 0.8);
        if (this.item.rarity >= 1) { for (let i = 0; i < 6; i++) R.pushParticle(this.x, this.y + 0.4 + i * 0.5, this.z, 0.28 - i * 0.03, c[0], c[1], c[2], 0.25 * (1 - i / 7), true, 1); if (rnd() < 0.2) FX.add({ x: this.x + rnd.range(-0.2, 0.2), y: this.y + 0.3, z: this.z + rnd.range(-0.2, 0.2), vy: 1.5, life: 0.8, size: 0.08, col: c, shape: 0 }); }
        break;
      }
    }
  }
}
// Kleine 3D-Darstellung eines Gegenstands (Boden / Vorschau)
function drawItemModel(R, it, x, y, z, rot) {
  const b = itemBase(it) || {};
  const base = M4.create(); M4.identity(base); M4.translate(base, x, y, z); M4.rotateY(base, rot);
  const pushBoxes = (boxes, m0) => { for (const bb of boxes) { const m = M4.create(); M4.copy(m, m0); M4.translate(m, bb.o[0], bb.o[1], bb.o[2]); if (bb.r) M4.rotateZ(m, bb.r); M4.scale(m, bb.s[0], bb.s[1], bb.s[2]); R.pushBox(m, bb.rgb[0], bb.rgb[1], bb.rgb[2], bb.em || 0, 0, 1, bb.m ?? -1); } };
  if (it.kind === 'melee' || it.kind === 'ranged') { const m0 = M4.create(); M4.copy(m0, base); M4.rotateX(m0, -Math.PI / 2); M4.translate(m0, 0, 0, -0.45); M4.scale(m0, 0.8, 0.8, 0.8); pushBoxes(weaponBoxes(b.model, b.col || {}), m0); }
  else if (ARMOR_KINDS.includes(it.kind)) {
    const L = (b.look && b.look[it.kind]) || {};
    const col = hexRGB(L.col || L.shirt || L.pants || L.shoes || '#888888');
    const mat = MAT[L.mat] ?? MAT.cloth;
    if (it.kind === 'helm') { const m = M4.create(); M4.copy(m, base); M4.scale(m, 0.55, 0.45, 0.55); R.pushBox(m, col[0], col[1], col[2], L.em || 0, 0, 1, mat); }
    else if (it.kind === 'chest') { const m = M4.create(); M4.copy(m, base); M4.scale(m, 0.6, 0.7, 0.35); R.pushBox(m, col[0], col[1], col[2], 0, 0, 1, mat); if (L.shoulders) { const sc = hexRGB(L.shoulders); for (const sx of [-0.38, 0.38]) { const m2 = M4.create(); M4.copy(m2, base); M4.translate(m2, sx, 0.3, 0); M4.scale(m2, 0.25, 0.15, 0.3); R.pushBox(m2, sc[0], sc[1], sc[2], 0, 0, 1, MAT.plate); } } }
    else if (it.kind === 'legs') { for (const sx of [-0.13, 0.13]) { const m = M4.create(); M4.copy(m, base); M4.translate(m, sx, 0, 0); M4.scale(m, 0.22, 0.65, 0.24); R.pushBox(m, col[0], col[1], col[2], 0, 0, 1, mat); } }
    else { for (const sx of [-0.15, 0.15]) { const m = M4.create(); M4.copy(m, base); M4.translate(m, sx, -0.1, 0.05); M4.scale(m, 0.22, 0.22, 0.34); R.pushBox(m, col[0], col[1], col[2], 0, 0, 1, mat); } }
  } else if (it.kind === 'artifact') { const c = hexRGB(b.col || '#ffffff'); R.pushCube(x, y, z, 0.32, 0.32, 0.32, c[0], c[1], c[2], 0.8, rot, 1, rot * 0.7, MAT.crystal); }
  else if (it.kind === 'talisman') { R.pushCube(x, y, z, 0.3, 0.3, 0.08, 1, 0.85, 0.4, 0.6, rot, 1, 0, MAT.gold); R.pushCube(x, y + 0.2, z, 0.04, 0.2, 0.04, 0.5, 0.4, 0.3); }
  else if (it.kind === 'book') { R.pushCube(x, y, z, 0.4, 0.12, 0.3, 0.5, 0.25, 0.7, 0.4, rot, 1, 0, MAT.leather); R.pushCube(x, y + 0.07, z, 0.36, 0.03, 0.27, 0.95, 0.9, 0.8, 0, rot); }
}
