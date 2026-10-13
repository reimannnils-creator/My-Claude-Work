// Held: Aussehen (Helden + Rüstungsoptik), Steuerung, Combos, Fernkampf, Rolle, Sprung, Trank, Artefakte, Tod.

// Spielbare Helden (eigene Figuren)
const HEROES = [
  { id: 'liora', name: 'Liora', desc: 'Kundschafterin aus Lichtwacht', skin: '#e8b48e', hair: '#c4552a', longHair: true, eyes: '#2a3a2a', shirt: '#3f7a5a', pants: '#4a3a2a', shoes: '#3a2a1a' },
  { id: 'brann', name: 'Brann', desc: 'Schmiedesohn mit großem Herz', skin: '#c88a64', hair: '#3a2418', beard: '#3a2418', eyes: '#1a1a1a', shirt: '#7a4a2a', pants: '#3a3a4a', shoes: '#2a1a10' },
  { id: 'kaito', name: 'Kaito', desc: 'Wanderer aus den Ostlanden', skin: '#e0b896', hair: '#141418', eyes: '#1a1a1a', shirt: '#2a4a8a', pants: '#2a2a3a', shoes: '#1a1a1a' },
  { id: 'mira', name: 'Mira', desc: 'Kräuterkundige mit flinken Händen', skin: '#8a5a3e', hair: '#1a1210', longHair: true, eyes: '#2a1a10', shirt: '#8a3a6a', pants: '#3a2a3a', shoes: '#2a1a20' },
  { id: 'tamsin', name: 'Tamsin', desc: 'Ehemalige Wache der Westmark', skin: '#f0c8a8', hair: '#e8d070', eyes: '#3a5a8a', shirt: '#6a6a7a', pants: '#3a4a5a', shoes: '#2a2a2a' },
  { id: 'oskar', name: 'Oskar', desc: 'Alter Abenteurer mit Hut', skin: '#d8a888', hair: '#c8c8c8', beard: '#d8d8d8', eyes: '#2a2a2a', shirt: '#5a4a3a', pants: '#4a3a2a', shoes: '#2a1a10' },
  { id: 'nia', name: 'Nia', desc: 'Junge Runenleserin', skin: '#6a4430', hair: '#e070a0', eyes: '#2a1a2a', shirt: '#3a6a8a', pants: '#2a3a4a', shoes: '#3a2a2a' },
  { id: 'fenn', name: 'Fenn', desc: 'Fährtenleser aus dem Nebelforst', skin: '#d0a080', hair: '#6a8a3a', eyes: '#2a3a1a', shirt: '#4a5a2a', pants: '#3a3020', shoes: '#2a2010' },
];

// Aussehen aus Held + Rüstungsteilen zusammensetzen
function heroLookOpts(hero, eq) {
  const o = { skin: hero.skin, hair: hero.hair, longHair: hero.longHair, beard: hero.beard, eyes: hero.eyes, shirt: hero.shirt, pants: hero.pants, shoes: hero.shoes, sleeve: hero.shirt, nose: null, extra: [] };
  const hs = 0.56;
  const lookOf = (k) => { const it = eq && eq[k]; if (!it) return null; const set = DB.sets[it.ref]; return set && set.look ? set.look[k] || null : null; };
  const H = lookOf('helm'), C = lookOf('chest'), Lg = lookOf('legs'), Bt = lookOf('boots');
  if (C) {
    if (C.shirt) o.shirt = C.shirt; o.sleeve = C.sleeve || C.shirt || o.shirt; o.shirtMat = C.mat || 'cloth'; o.sleeveMat = C.sleeveMat || C.mat || 'cloth';
    if (C.shoulders) { o.shoulders = C.shoulders; o.shouldersMat = C.shouldersMat || 'plate'; o.shouldersEm = C.em || 0; }
    if (C.cape) { o.cape = C.cape; o.capeEm = C.capeEm || 0; }
    if (C.robe) o.robe = C.robe;
    if (C.plate) { o.armor = C.plate; o.armorMat = C.plateMat || 'plate'; o.armorEm = C.em || 0; }
    if (C.belt) o.belt = C.belt;
    if (C.glow) o.glowCore = C.glow;
    if (C.pack) o.pack = C.pack;
  }
  if (Lg) { if (Lg.pants) o.pants = Lg.pants; o.pantsMat = Lg.mat || 'cloth'; }
  if (Bt) { if (Bt.shoes) o.shoes = Bt.shoes; o.shoesMat = Bt.mat || 'leather'; }
  if (H) {
    const st = H.style || 'helm';
    if (st === 'helm') { o.helmet = H.col; o.helmetMat = H.mat || 'plate'; o.helmetEm = H.em || 0; if (H.crest) o.crest = H.crest; else o.crest = H.col; }
    else if (st === 'hood') {
      const c = H.col;
      o.extra.push({ n: 'hoodTop', p: 'head', piv: [0, hs, 0], off: [0, 0.03, -0.02], s: [hs * 1.18, 0.1, hs * 1.16], c, m: H.mat || 'cloth' });
      o.extra.push({ n: 'hoodBack', p: 'head', piv: [0, hs / 2, -hs / 2], off: [0, 0.02, -0.04], s: [hs * 1.18, hs * 1.12, 0.08], c, m: H.mat || 'cloth' });
      o.extra.push({ n: 'hoodL', p: 'head', piv: [-hs / 2, hs / 2, 0], off: [-0.04, 0.03, -0.02], s: [0.08, hs * 1.1, hs * 1.12], c, m: H.mat || 'cloth' });
      o.extra.push({ n: 'hoodR', p: 'head', piv: [hs / 2, hs / 2, 0], off: [0.04, 0.03, -0.02], s: [0.08, hs * 1.1, hs * 1.12], c, m: H.mat || 'cloth' });
      if (H.tip) o.extra.push({ n: 'hoodTip', p: 'head', piv: [0, hs, -hs / 2], off: [0, 0.05, -0.12], s: [hs * 0.4, 0.14, 0.26], c, m: H.mat || 'cloth' });
      o.hair = null;
    } else if (st === 'hat') { o.hat = 'spitz'; o.hatCol = H.col; }
    else if (st === 'cap') { o.hat = 'kappe'; o.hatCol = H.col; }
    else if (st === 'crown') { o.hat = 'krone'; o.hatCol = H.col; }
    else if (st === 'horns') { o.helmet = H.col; o.helmetMat = H.mat || 'plate'; o.horns = H.col2 || '#e8e0d0'; o.crest = H.col; }
    else if (st === 'mask') { o.extra.push({ n: 'mask', p: 'head', piv: [0, hs * 0.3, hs / 2], off: [0, 0, 0.03], s: [hs * 1.02, hs * 0.42, 0.06], c: H.col, m: H.mat || 'cloth', em: H.em || 0 }); }
    else if (st === 'band') { o.extra.push({ n: 'band', p: 'head', piv: [0, hs * 0.78, 0], off: [0, 0, 0], s: [hs * 1.06, 0.1, hs * 1.06], c: H.col, m: 'cloth', em: H.em || 0 }); }
    else if (st === 'visor') { o.helmet = H.col; o.helmetMat = 'plate'; o.extra.push({ n: 'visor', p: 'head', piv: [0, hs * 0.5, hs / 2], off: [0, 0, 0.04], s: [hs * 1.04, hs * 0.18, 0.06], c: H.col2 || '#202020', em: H.em || 0 }); }
    else if (st === 'antlers') { o.extra.push({ n: 'antL', p: 'head', piv: [-hs * 0.4, hs, 0], off: [-0.1, 0.2, 0], s: [0.06, 0.4, 0.06], c: H.col, m: 'wood' }, { n: 'antR', p: 'head', piv: [hs * 0.4, hs, 0], off: [0.1, 0.2, 0], s: [0.06, 0.4, 0.06], c: H.col, m: 'wood' }, { n: 'antL2', p: 'head', piv: [-hs * 0.4, hs + 0.25, 0], off: [-0.16, 0.06, 0], s: [0.2, 0.05, 0.05], c: H.col, m: 'wood' }, { n: 'antR2', p: 'head', piv: [hs * 0.4, hs + 0.25, 0], off: [0.16, 0.06, 0], s: [0.2, 0.05, 0.05], c: H.col, m: 'wood' }); }
    if (H.feather) o.extra.push({ n: 'feather', p: 'head', piv: [hs * 0.3, hs + 0.05, -0.05], off: [0, 0.18, -0.08], s: [0.05, 0.38, 0.12], c: H.feather, m: 'feather' });
  }
  return o;
}
const heroDefCache = {};
function heroDef(hero, eq) {
  const o = heroLookOpts(hero, eq);
  const key = JSON.stringify(o);
  if (!heroDefCache[key]) heroDefCache[key] = humanoidDef(o);
  return heroDefCache[key];
}
function weaponAttach(it, side = 'R') {
  if (!it) return null;
  const b = itemBase(it); if (!b) return null;
  const col = b.col || {};
  return { bone: 'hand' + side, boxes: weaponBoxes(b.model, col), off: [0, -0.04, 0.02], rot: [0, 0, 0] };
}

class Player extends Entity {
  constructor(prof, x, y, z) {
    super({ x, y, z, team: TEAM.HERO, hp: 100, radius: 0.38, height: 1.85 });
    this.isPlayer = true; this.prof = prof;
    this.hero = HEROES.find((h) => h.id === prof.hero) || HEROES[0];
    this.combo = -1; this.atkT = 0; this.atkDur = 0; this.atkHit = false; this.queued = false; this.comboReset = 0;
    this.rollT = -1; this.rollCdT = 0; this.rollCharges = 1; this.rollDir = [0, 1]; this.rolling = false; this.sinceRoll = 9;
    this.aiming = false; this.charge = 0; this.reloadT = 0; this.ammo = 20; this.ammoT = 0; this.shotCd = 0;
    this.potionCd = 0; this.ess = 30; this.artCd = [0, 0, 0]; this.plunge = false; this.moveT = 0;
    this.downed = false; this.downT = 0; this.interactTgt = null; this.stepT = 0; this.lastMove = [0, 0];
    this.buffs = {}; this.kills = 0;
    this.refreshLook();
    this.applyStats(true);
  }
  refreshLook() {
    const eq = this.prof.equip;
    this.rig = mkRig(heroDef(this.hero, eq));
    this.rig.attach.weapon = weaponAttach(eq.melee, 'R');
    const mb = eq.melee && DB.melee[eq.melee.ref];
    this.rig.attach.weapon2 = mb && mb.dual ? weaponAttach(eq.melee, 'L') : null;
    this.rig.attach.bow = null;
    this.stowedBow = eq.ranged ? weaponAttach(eq.ranged, 'L') : null;
  }
  applyStats(full = false) {
    const S = computeStats(this.prof);
    G.stats = S;
    const ratio = this.maxHp ? this.hp / this.maxHp : 1;
    this.maxHp = Math.round(S.maxHp);
    this.hp = full ? this.maxHp : clamp(Math.round(this.maxHp * ratio), 1, this.maxHp);
    this.ammo = Math.min(this.ammo, S.ammoMax); if (full) this.ammo = S.ammoMax;
    this.rollCharges = Math.min(this.rollCharges, S.rollCharges); if (full) this.rollCharges = S.rollCharges;
    this.ess = Math.min(this.ess, S.essMax);
  }
  get S() { return G.stats; }
  meleeBase() { const it = this.prof.equip.melee; return it ? DB.melee[it.ref] : null; }
  rangedBase() { const it = this.prof.equip.ranged; return it ? DB.ranged[it.ref] : null; }
  addEssence(n) { const S = this.S; this.ess = Math.min(S.essMax, this.ess + n * (1 + S.essGain)); }

  update(dt) {
    const S = this.S, run = this.run;
    this.t += dt;
    this.tickStatus(dt);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.flash > 0) this.flash -= dt; if (this.hurtT > 0) this.hurtT -= dt;
    if (!this.alive) { this.deadT += dt; this.physics(dt, 0, 0); return; }
    // Regeneration / Nachschub
    if (S.regen > 0 && (G.time - (this.lastHurt || -99)) > 3) this.heal(S.regen * dt);
    this.ess = Math.min(S.essMax, this.ess + S.essRegen * dt);
    this.ammoT += dt * S.ammoRegen;
    if (this.ammoT > 1.6) { this.ammoT = 0; if (this.ammo < S.ammoMax) this.ammo++; }
    this.potionCd = Math.max(0, this.potionCd - dt);
    for (let i = 0; i < 3; i++) this.artCd[i] = Math.max(0, this.artCd[i] - dt * (this.has('artificing') ? 1.6 : 1));
    if (this.rollCharges < S.rollCharges) { this.rollCdT += dt; if (this.rollCdT >= S.rollCd) { this.rollCdT = 0; this.rollCharges++; } }
    this.sinceRoll += dt; this.shotCd = Math.max(0, this.shotCd - dt); this.reloadT = Math.max(0, this.reloadT - dt);
    fireHooks(S, 'onTick', { G, p: this, dt });
    if (G.cutscene || G.uiBlock) { this.walkAmt = lerp(this.walkAmt, 0, dt * 8); this.physics(dt, 0, 0); this.animate(dt, 0); return; }

    const ctl = G.camCtl;
    const mv = INPUT.moveVec();
    const basis = ctl.moveBasis();
    let wx = (basis.rx * mv[0] - basis.fx * mv[1]), wz = (basis.rz * mv[0] - basis.fz * mv[1]);
    const ml = Math.hypot(wx, wz); if (ml > 1) { wx /= ml; wz /= ml; }
    const moving = ml > 0.1;
    let speed = S.speed * this.moveMul();
    if (this.combo >= 0 && this.atkT < this.atkDur) speed *= 0.35;
    if (this.aiming) speed *= 0.55;
    if (this.has('haste')) speed *= 1.0;
    // Zielen / Fernkampf
    const rb = this.rangedBase();
    const wantAim = INPUT.down('ranged') && rb && this.canAct() && this.rollT < 0;
    if (wantAim && !this.aiming) { this.aiming = true; this.charge = 0; if (rb.charge > 0) AUDIO.play('bowDraw', 0.6); }
    let aimPt = null;
    if (this.aiming || (this.combo >= 0)) aimPt = ctl.aimPoint(this, this.world);
    if (this.aiming) {
      this.charge = Math.min(1, this.charge + dt / Math.max(0.05, rb.charge || 0.01) * (1 + S.atkSpeed));
      if (aimPt) this.yaw = approachAngle(this.yaw, Math.atan2(aimPt.x - this.x, aimPt.z - this.z), dt * 14);
      if (!INPUT.down('ranged') || (rb.charge === 0 && INPUT.hit('ranged'))) { this.fireRanged(aimPt); this.aiming = false; }
      if (rb.charge === 0 && this.charge >= 1 && INPUT.down('ranged') && this.shotCd <= 0) { this.fireRanged(aimPt); }
    }
    // Nahkampf
    if (INPUT.hit('attack') && this.canAct() && !this.aiming && this.rollT < 0) {
      if (!this.onGround && !this.plunge && this.vy < 6) this.startPlunge();
      else if (this.combo < 0 || this.atkT >= this.atkDur * 0.55) this.startAttack();
      else this.queued = true;
    }
    if (this.combo >= 0) this.updateAttack(dt, aimPt);
    // Rolle
    if (INPUT.hit('roll') && this.rollCharges > 0 && this.canAct() && this.rollT < 0) this.startRoll(moving ? [wx / Math.max(ml, 0.01), wz / Math.max(ml, 0.01)] : this.fwd());
    if (this.rollT >= 0) {
      this.rollT += dt / 0.38;
      speed = 0;
      const rs = 13 * (1 - this.rollT * 0.5);
      if (this.rollT >= 1) { this.rollT = -1; this.rolling = false; }
      this.physics(dt, this.rollDir[0] * rs, this.rollDir[1] * rs);
    }
    // Sprung
    if (INPUT.hit('jump') && this.onGround && this.canAct() && this.rollT < 0) { this.vy = 10.5; this.onGround = false; AUDIO.play('jump', 0.5); FXK.dust(this.x, this.y, this.z, 4); }
    // Trank / Artefakte / Interaktion
    if (INPUT.hit('potion')) this.drinkPotion();
    for (let i = 0; i < 3; i++) if (INPUT.hit('relic' + (i + 1))) this.useArtifact(i);
    this.findInteract();
    if (INPUT.hit('interact') && this.interactTgt) { this.interactTgt.interact(this); }
    // Bewegung
    if (this.rollT < 0) {
      const tvx = wx * speed, tvz = wz * speed;
      const acc = 1 - Math.exp(-dt * (this.onGround ? 16 : 5));
      this.vx = lerp(this.vx, tvx, acc); this.vz = lerp(this.vz, tvz, acc);
      this.physics(dt, this.vx, this.vz);
      if (moving && !this.aiming && !(this.combo >= 0 && this.atkT < this.atkDur)) this.yaw = approachAngle(this.yaw, Math.atan2(wx, wz), dt * 13);
    }
    if (moving) { this.moveT += dt; this.lastMove = [wx, wz]; } else this.moveT = 0;
    // Schritte
    if (this.onGround && moving && this.rollT < 0) { this.stepT -= dt * speed; if (this.stepT <= 0) { this.stepT = 2.4; AUDIO.play('step', 0.25); if (this.inLiquid) FX.burst(this.x, this.y + 0.2, this.z, 3, { speed: 1.5, life: 0.4, size: 0.12, col: [0.7, 0.85, 1], add: false, a: 0.6, grav: 8 }); } }
    this.animate(dt, moving ? Math.min(1, Math.hypot(this.vx, this.vz) / 4) : Math.min(1, Math.hypot(this.vx, this.vz) / 4));
  }
  onLand(v) {
    AUDIO.play('land', 0.5); FXK.dust(this.x, this.y, this.z, 6);
    if (this.plunge) {
      this.plunge = false;
      const S = this.S, mb = this.meleeBase(), it = this.prof.equip.melee;
      const dmg = (it ? itemStats(it).dmg : 6) * 1.4 * (1 + S.melee + S.jumpDmg);
      meleeSweep(this, 2.8, 360, dmg, { knock: 7 });
      FX.ring(this.x, this.y + 0.15, this.z, 0.6, 26, { out: 7, life: 0.4, size: 0.25, col: [1, 0.9, 0.7] });
      G.shake = Math.max(G.shake, 0.25); AUDIO.play('slam', 0.6);
      fireHooks(S, 'onJumpAttack', { G, p: this, x: this.x, z: this.z, y: this.y });
    }
  }
  startPlunge() { this.plunge = true; this.vy = -16; AUDIO.play('swingHeavy', 0.6); }
  startAttack() {
    const mb = this.meleeBase();
    const fam = mb ? MELEE_FAM[mb.fam] : MELEE_FAM.faust;
    const combo = (mb && mb.combo) || fam.combo;
    if (this.combo >= 0 && this.atkT < this.atkDur + 0.35 && this.combo < combo.length - 1) this.combo++;
    else this.combo = 0;
    const step = combo[this.combo];
    const spd = (mb ? mb.speed : 1) * (1 + this.S.atkSpeed) * (this.has('haste') ? 1.25 : 1);
    this.atkDur = step.t / spd; this.atkT = 0; this.atkHit = false; this.queued = false;
    this.atkStep = step; this.atkFinal = this.combo === combo.length - 1;
    // Zielhilfe: zum nächsten Gegner im Vorwärtsbereich drehen
    const range = (mb ? mb.range : 1.8) * (step.r || 1) + 1.8;
    let best = null, bs = 1e9;
    for (const e of this.run.entities) {
      if (!e.alive || e.team !== TEAM.ENEMY || e.targetable === false) continue;
      const d = this.dist(e); if (d > range) continue;
      const a = Math.abs(angDiff(this.yaw, this.angleTo(e)));
      const sc = d + a * 2.2;
      if (a < 1.6 && sc < bs) { bs = sc; best = e; }
    }
    if (best) this.yaw = this.angleTo(best);
    else if (G.camCtl.mode === 'third' && !INPUT.down('up') && !INPUT.down('down') && !INPUT.down('left') && !INPUT.down('right') && Math.hypot(...INPUT.padMove) < 0.1) { this.yaw = G.camCtl.yaw + Math.PI; }
    else if (G.camCtl.mode === 'iso' && !INPUT.usingPad) { const ap = G.camCtl.aimPoint(this, this.world); this.yaw = Math.atan2(ap.x - this.x, ap.z - this.z); }
    AUDIO.play(fam.heavy ? 'swingHeavy' : 'swing', 0.7, 1 + this.combo * 0.06);
    // kleiner Vorwärtsschritt
    const f = this.fwd(); this.kx += f[0] * 3.5; this.kz += f[1] * 3.5;
  }
  updateAttack(dt, aimPt) {
    this.atkT += dt;
    const p = this.atkT / this.atkDur;
    if (!this.atkHit && p >= 0.42) {
      this.atkHit = true;
      const mb = this.meleeBase(), it = this.prof.equip.melee, S = this.S, st = this.atkStep;
      const fam = mb ? MELEE_FAM[mb.fam] : MELEE_FAM.faust;
      let dmg = (it ? itemStats(it).dmg : 5) * (st.m || 1) * (1 + S.melee);
      if (this.sinceRoll < 1.2 && S.flags.afterRoll) dmg *= 1 + S.flags.afterRoll;
      const crit = rnd() < S.crit + S.meleeCrit;
      if (crit) dmg *= S.critMult;
      const range = (mb ? mb.range : 1.8) * (st.r || 1), arc = st.arc || (mb ? mb.arc : 100);
      const hits = meleeSweep(this, range, arc, dmg, { crit, knock: (mb ? mb.knock : 2) * (this.atkFinal ? 1.8 : 1), final: this.atkFinal });
      if (st.aoe) { FX.ring(this.x + this.fwd()[0] * 1.2, this.y + 0.15, this.z + this.fwd()[1] * 1.2, 0.4, 22, { out: st.aoe * 3, life: 0.35, size: 0.22, col: [1, 0.9, 0.7] }); G.shake = Math.max(G.shake, 0.18); const ax = this.x + this.fwd()[0] * 1.2, az = this.z + this.fwd()[1] * 1.2; for (const e of enemiesNear(ax, az, st.aoe)) if (!hits.includes(e)) dealDamage(e, dmg * 0.6, { src: this, kind: 'melee', knock: 4 }); AUDIO.play('slam', 0.4); }
      if (hits.length) { G.hitstop = Math.max(G.hitstop, crit || this.atkFinal ? 0.07 : 0.035); if (S.lifesteal > 0) this.heal(dmg * hits.length * S.lifesteal); }
      if (this.atkFinal) fireHooks(S, 'onFinal', { G, p: this, hits, dmg, x: this.x + this.fwd()[0] * 1.5, z: this.z + this.fwd()[1] * 1.5, y: this.y });
      // Waffenspur
      const f = this.fwd();
      for (let i = 0; i < 8; i++) { const a = this.yaw + (i / 7 - 0.5) * (Math.min(arc, 200) * Math.PI / 180); FX.add({ x: this.x + Math.sin(a) * range * 0.75, y: this.y + 1.0, z: this.z + Math.cos(a) * range * 0.75, life: 0.18, size: 0.25, size2: 0.05, col: (mb && mb.trail) || [1, 1, 0.9], a: 0.7, shape: 1 }); }
    }
    if (this.atkT >= this.atkDur) {
      if (this.queued) { this.queued = false; this.startAttack(); }
      else if (this.atkT > this.atkDur + 0.4) this.combo = -1;
    }
  }
  fireRanged(aimPt) {
    const rb = this.rangedBase(), it = this.prof.equip.ranged, S = this.S;
    if (!rb || this.ammo <= 0) { if (this.ammo <= 0) { UI.toast('Keine Pfeile!', 'warn'); AUDIO.play('deny', 0.5); } return; }
    if (rb.reload && this.reloadT > 0) return;
    const ch = rb.charge > 0 ? this.charge : 1;
    if (rb.charge > 0 && ch < 0.25) return;
    this.ammo--;
    const sx = this.x + Math.sin(this.yaw) * 0.5, sy = this.y + 1.35, sz = this.z + Math.cos(this.yaw) * 0.5;
    let tx, ty, tz;
    if (aimPt) { tx = aimPt.x; ty = aimPt.y; tz = aimPt.z; } else { tx = sx + Math.sin(this.yaw) * 20; ty = sy; tz = sz + Math.cos(this.yaw) * 20; }
    let dx = tx - sx, dy = ty - sy, dz = tz - sz; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    if (G.camCtl.mode === 'iso') { dy = clamp(dy, -0.25, 0.25); }
    const sp = (rb.speed || 34) * (0.6 + 0.4 * ch);
    const crit = rnd() < S.crit + S.rangedCrit;
    let dmg = itemStats(it).dmg * (0.45 + 0.55 * ch) * (1 + S.ranged) * (crit ? S.critMult : 1);
    const ctx = { G, p: this, dmg, extra: 0, dir: [dx, dy, dz], pierce: rb.pierce || 0, fire: false, status: [], crit, charge: ch };
    fireHooks(S, 'onShoot', ctx);
    const shots = (rb.shots || 1) + ctx.extra;
    for (let i = 0; i < shots; i++) {
      const off = shots > 1 ? (i - (shots - 1) / 2) * (rb.spread || 0.12) : 0;
      const c = Math.cos(off), s = Math.sin(off);
      const vx = (dx * c + dz * s) * sp, vz = (-dx * s + dz * c) * sp;
      spawnProjectile({ x: sx, y: sy, z: sz, vx, vy: dy * sp + 1.0, vz, grav: rb.proj === 'bolt' ? 4 : 9, team: TEAM.HERO, dmg: ctx.dmg, src: this, kind: rb.proj || 'arrow', pierce: ctx.pierce, knock: 2.5, crit, status: ctx.status.length ? ctx.status : undefined, trail: ctx.trail || (ch >= 1 ? [1, 1, 0.8] : null), arrowCol: ctx.arrowCol, glow: ctx.glow || 0, homing: ctx.homing || 0, onHit: ctx.onHit, onEnd: ctx.onEnd, light: ctx.light });
    }
    this.charge = 0; this.shotCd = rb.charge === 0 ? (rb.reload || 0.5) / (1 + S.atkSpeed) : 0.15;
    if (rb.reload) this.reloadT = rb.reload / (1 + S.atkSpeed);
    AUDIO.play('arrow', 0.7, rb.proj === 'bolt' ? 0.8 : 1);
  }
  startRoll(dir) {
    this.rollT = 0; this.rolling = true; this.rollDir = dir; this.rollCharges--; this.rollCdT = 0; this.combo = -1; this.aiming = false;
    this.yaw = Math.atan2(dir[0], dir[1]); this.sinceRoll = 0; this.invuln = Math.max(this.invuln, 0.32);
    AUDIO.play('roll', 0.6); FXK.dust(this.x, this.y, this.z, 5);
    fireHooks(this.S, 'onRoll', { G, p: this, dir });
  }
  drinkPotion() {
    if (this.potionCd > 0) { AUDIO.play('deny', 0.4); return; }
    const S = this.S;
    this.heal(this.maxHp * S.potionHeal); this.addStatus('regen', 3, this.maxHp * 0.05);
    this.potionCd = S.potionCd * S.potionCdMult;
    AUDIO.play('potion', 0.8); FXK.magic(this.x, this.y + 1, this.z, [1, 0.3, 0.4], 14);
    fireHooks(S, 'onPotion', { G, p: this });
    G.run.stats.potions++;
  }
  useArtifact(i) {
    const it = this.prof.equip['art' + i]; if (!it) return;
    const d = DB.artifacts[it.ref]; if (!d || !d.use) return;
    if (this.artCd[i] > 0) { AUDIO.play('deny', 0.4); return; }
    if (this.ess < d.cost) { UI.toast('Zu wenig Essenz', 'warn'); AUDIO.play('deny', 0.4); return; }
    const S = this.S;
    const ctx = { G, p: this, it, tier: it.tier || 1, dmg: itemStats(it).dmg * (1 + S.artifact + S.relicDmg || 0), S, aim: G.camCtl.aimPoint(this, this.world), slot: i };
    const ok = d.use(ctx);
    if (ok === false) return;
    this.ess -= d.cost;
    this.artCd[i] = d.cd * (1 - S.cd);
    fireHooks(S, 'onArtifact', { G, p: this, art: d, it });
    G.run.stats.artifacts++;
  }
  findInteract() {
    let best = null, bd = 2.4;
    for (const pr of this.run.props) { if (!pr.interact || pr.done || pr.canInteract === false) continue; const d = Math.hypot(pr.x - this.x, pr.z - this.z); if (d < (pr.iRange || bd)) { if (d < bd || pr.iRange) { bd = d; best = pr; } } }
    for (const e of this.run.entities) { if (!e.alive || !e.interact || e === this) continue; const d = this.dist(e); if (d < bd) { bd = d; best = e; } }
    this.interactTgt = best;
  }
  onHurt(d) { this.lastHurt = G.time; this.combo = Math.min(this.combo, 0) < 0 ? -1 : this.combo; }
  die(src) {
    if (!this.alive) return;
    super.die(src);
    this.aiming = false; this.combo = -1;
    AUDIO.play('enemyDie', 0.8, 0.7);
    G.run.onPlayerDeath();
  }
  onDeath() { }
  revive(x, y, z) {
    this.alive = true; this.dead = false; this.hp = this.maxHp; this.x = x; this.y = y; this.z = z; this.vy = 0; this.status = {}; this.invuln = 2;
    FXK.levelUp(x, y, z); AUDIO.play('heal', 0.8);
  }
  animate(dt, walk) {
    this.walkAmt = lerp(this.walkAmt, walk, 1 - Math.exp(-dt * 10));
    this.walkPh += dt * (6 + this.walkAmt * 6) * (this.walkAmt > 0.05 ? 1 : 0);
    const st = this.combo >= 0 && this.atkT <= this.atkDur ? { kind: this.atkStep.k, p: this.atkT / this.atkDur, combo: this.combo } : null;
    const rbAim = this.aiming;
    animate(this.rig, {
      t: this.t, walk: this.walkAmt, phase: this.walkPh, atk: st, roll: this.rollT, air: !this.onGround && this.rollT < 0, hurt: Math.max(0, this.hurtT / 0.25),
      dead: this.alive ? 0 : this.deadT, aim: rbAim ? 0.4 + this.charge * 0.6 : 0, hold: !rbAim, cheer: this.cheer,
    });
    // Waffenwechsel-Optik: beim Zielen Bogen in der linken Hand
    this.rig.attach.bow = rbAim ? this.stowedBow : null;
    if (rbAim) { this.rig.attach.weapon2 = null; }
    else { const mb = this.meleeBase(); this.rig.attach.weapon2 = mb && mb.dual ? weaponAttach(this.prof.equip.melee, 'L') : null; }
  }
  draw(R) {
    if (this.hiddenCine) return;
    const m = this.rootMatrix(_rootM);
    const hidden = this.has('invis');
    drawRig(R, this.rig, m, { flash: this.flash > 0 ? 0.6 : 0, alpha: this.alive ? (hidden ? 0.45 : 1) : 1 - clamp((this.deadT - 1.5) / 1, 0, 1) });
    if (!this.aiming && this.stowedBow) {
      // Bogen auf dem Rücken
      const ti = this.rig.def.idx.torso, W = this.rig.world[ti];
      const bm = M4.create(); M4.copy(bm, W); M4.translate(bm, 0.05, this.rig.def.torsoH * 0.55, -0.24); M4.rotateZ(bm, 0.7); M4.rotateY(bm, Math.PI / 2);
      for (const b of this.stowedBow.boxes) { const m2 = M4.create(); M4.copy(m2, bm); M4.translate(m2, b.o[0], b.o[1], b.o[2]); M4.scale(m2, b.s[0], b.s[1], b.s[2]); R.pushBox(m2, b.rgb[0], b.rgb[1], b.rgb[2], b.em, 0, 1, b.m); }
    }
    R.pushDecal(this.x, this.y + 0.03, this.z, 0.55, 0, 0, 0, 0, 0.5);
    // Zielkreis im Iso-Modus
    if (G.camCtl.mode === 'iso' && this.aiming) { const a = G.camCtl.aimPoint(this, this.world); R.pushDecal(a.x, a.y + 0.05, a.z, 0.6, 4, 1, 1, 1, 0.6); }
  }
}
