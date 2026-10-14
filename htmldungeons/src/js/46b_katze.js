// Katzen: niedliches Mesh-Modell (4 Fellfarben), Verhalten (sitzen, schlafen, umherstreifen, dem Helden nachschauen).
// Einsatz: Lager (spawnWildlife), Titelbühne (84d_stages_run.js). Klasse Katze ist eine Entity (neutral, nicht angreifbar).

const KATZE_FELL = {
  orange: { fur: '#e8913a', fur2: '#b45e1c', belly: '#fff0dc', nose: '#e88a8a', iris: '#78d058', ear: '#f0a8a0' },
  grau: { fur: '#8c919a', fur2: '#5a5f68', belly: '#e8ecf0', nose: '#e8a0a8', iris: '#e8c040', ear: '#e8b0b8' },
  schwarz: { fur: '#2e2c34', fur2: '#1c1a20', belly: '#f0eef0', nose: '#d08088', iris: '#f0d040', ear: '#7a5a64' },
  weiss: { fur: '#f6f2ec', fur2: '#d8c8b0', belly: '#ffffff', nose: '#f0a0a8', iris: '#58a8e8', ear: '#f8c0c8' },
};

// ---- Meshes (Blick nach +Z, Y oben; Maße in Einheiten, Katze ≈ 0,5 hoch) ----
function katzeMesh(id, part, V) {
  if (MESHES[id]) return id;
  regMesh(id, (m) => {
    const fur = V.fur, fur2 = V.fur2;
    const S = (x, y, z, fn) => { m.save().s(x, y, z); fn(); m.restore(); };
    if (part === 'body') {
      m.color(fur).mat('fur'); m.save().t(0, 0.0, 0.17); S(1, 0.9, 1.5, () => m.sphere(0.125, { seg: 14, rings: 10 })); m.restore();
      m.color(V.belly).mat('fur'); m.save().t(0, -0.055, 0.2); S(0.8, 0.5, 1.4, () => m.sphere(0.11, { seg: 10, rings: 7 })); m.restore();
      m.color(fur2).mat('fur'); for (let i = 0; i < 5; i++) { m.save().t(0, 0.055, 0.04 + i * 0.075); S(0.92, 0.3, 0.11, () => m.sphere(0.125, { seg: 10, rings: 6 })); m.restore(); }
    } else if (part === 'head') {
      m.color(fur).mat('fur'); m.save().t(0, 0.045, 0.02); S(1.14, 0.96, 1, () => m.sphere(0.12, { seg: 16, rings: 12 })); m.restore();
      for (const sx of [-1, 1]) { m.save().t(sx * 0.095, -0.012, 0.045); S(1, 0.8, 1, () => m.sphere(0.05, { seg: 8, rings: 6 })); m.restore(); } // Backen
      m.color(V.belly).mat('fur'); m.save().t(0, -0.02, 0.1); S(1.15, 0.8, 0.95, () => m.sphere(0.05, { seg: 10, rings: 7 })); m.restore();
      m.color(V.nose).mat(-1); m.save().t(0, 0.008, 0.147); S(1.3, 0.85, 0.8, () => m.sphere(0.014, { seg: 7, rings: 5 })); m.restore();
      m.color('#3a2020').mat(-1); m.save().t(0, -0.012, 0.145); m.tube([[0, 0, 0], [0, -0.012, 0.003]], 0.0025, 4); m.restore();
      for (const sx of [-1, 1]) { m.save().t(sx * 0.0, -0.025, 0.14); m.tube([[0, 0, 0], [sx * 0.018, -0.01, -0.002], [sx * 0.034, -0.004, -0.008]], 0.0025, 4, { caps: false }); m.restore(); }
      m.color(fur2).mat('fur'); for (const x of [-0.034, 0, 0.034]) { m.save().t(x, 0.145, 0.045).rx(-0.4); S(0.35, 1, 0.3, () => m.sphere(0.03, { seg: 6, rings: 4 })); m.restore(); } // Stirnzeichnung
      for (const sx of [-1, 1]) { m.save().t(sx * 0.1, 0.03, 0.045); S(0.4, 0.2, 1, () => m.sphere(0.05, { seg: 6, rings: 4 })); m.restore(); }
    } else if (part === 'eye') {
      m.color('#ffffff').mat(-1); S(0.8, 1, 0.55, () => m.sphere(0.03, { seg: 10, rings: 7 }));
      m.color(V.iris, 0.15).mat(-1); m.save().t(0, -0.001, 0.008); S(0.74, 0.96, 0.5, () => m.sphere(0.027, { seg: 10, rings: 7 })); m.restore();
      m.color('#14101a').mat(-1); m.save().t(0, -0.001, 0.014); S(0.5, 1.0, 0.45, () => m.sphere(0.02, { seg: 8, rings: 6 })); m.restore();
      m.color('#ffffff', 0.5).mat(-1); m.save().t(0.008, 0.012, 0.022); m.sphere(0.007, { seg: 5, rings: 4 }); m.restore();
      m.save().t(-0.006, -0.012, 0.02); m.sphere(0.003, { seg: 4, rings: 3 }); m.restore();
    } else if (part === 'closed') {
      m.color('#2a1a1a').mat(-1); m.tube([[-0.026, -0.004, 0], [-0.012, -0.014, 0.004], [0.012, -0.014, 0.004], [0.026, -0.004, 0]], 0.0035, 4, { caps: false });
      m.color(fur2).mat('fur'); for (const dx of [-0.012, 0, 0.012]) m.tube([[dx, -0.015, 0.003], [dx * 1.5, -0.028, 0.002]], 0.0016, 3);
    } else if (part === 'ear') {
      m.color(fur).mat('fur'); m.save().s(1, 1, 0.5); m.cone(0.052, 0.1, 5); m.restore();
      m.color(V.ear).mat(-1); m.save().t(0, 0.004, 0.011).s(0.62, 0.8, 0.3); m.cone(0.045, 0.085, 5); m.restore();
    } else if (part === 'whisk') {
      m.color('#f6f2ec').mat(-1);
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { m.save().t(sx * 0.03, -0.022 + i * 0.008, 0.136); m.tube([[0, 0, 0], [sx * 0.05, (i - 1) * 0.012 + 0.002, -0.004], [sx * 0.1, (i - 1) * 0.02 - 0.006, -0.018]], 0.0016, 3, { caps: false }); m.restore(); }
    } else if (part.startsWith('tail')) {
      const k = +part[4], r0 = 0.032 - k * 0.0035, r1 = 0.032 - (k + 1) * 0.0035, last = k === 2;
      m.color(fur).mat('fur'); m.tube([[0, 0, 0], [0, 0, -0.07], [0, 0, -0.14]], (t) => lerp(r0, r1, t), 8, { caps: false });
      m.save().t(0, 0, -0.14); m.sphere(r1, { seg: 8, rings: 5 }); m.restore();
      if (k === 0) { m.save().t(0, 0, 0); m.sphere(r0, { seg: 8, rings: 5 }); m.restore(); }
      m.color(fur2).mat('fur'); for (const z of [-0.045, -0.1]) { m.save().t(0, 0, z); m.torus(lerp(r0, r1, -z / 0.14) * 1.04, 0.0085, 10, 4); m.restore(); }
      if (last) { m.color(V.belly === V.fur ? fur2 : V.belly).mat('fur'); m.save().t(0, 0, -0.155); m.sphere(0.024, { seg: 8, rings: 5 }); m.restore(); }
    } else if (part === 'legF') {
      m.color(fur).mat('fur'); m.tube([[0, 0, 0], [0, -0.1, 0.002], [0, -0.17, 0.004]], 0.029, 7, { caps: false });
      m.color(V.belly).mat('fur'); m.save().t(0, -0.172, 0.014); S(1, 0.75, 1.3, () => m.sphere(0.034, { seg: 8, rings: 6 })); m.restore();
      m.color(V.ear).mat(-1); for (const x of [-0.011, 0.011]) { m.save().t(x, -0.18, 0.04); m.sphere(0.006, { seg: 4, rings: 3 }); m.restore(); }
    } else if (part === 'legB') {
      m.color(fur).mat('fur'); m.save().t(0, -0.025, -0.005); S(1, 1.2, 1.35, () => m.sphere(0.058, { seg: 10, rings: 7 })); m.restore();
      m.tube([[0, -0.05, 0.0], [0, -0.11, 0.015], [0, -0.17, 0.0]], 0.024, 7, { caps: false });
      m.color(V.belly).mat('fur'); m.save().t(0, -0.172, 0.022); S(1, 0.75, 1.5, () => m.sphere(0.034, { seg: 8, rings: 6 })); m.restore();
    }
  });
  return id;
}

const KATZE_DEFS = {};
function katzeDef(v) {
  if (KATZE_DEFS[v]) return KATZE_DEFS[v];
  const V = KATZE_FELL[v] || KATZE_FELL.orange, M = (p) => katzeMesh('kz_' + v + '_' + p, p, V);
  const P = [{ n: 'root', piv: [0, 0, 0] },
    { n: 'body', p: 'root', piv: [0, 0.2, -0.13], mesh: M('body') },
    { n: 'head', p: 'body', piv: [0, 0.07, 0.36], mesh: M('head') },
    { n: 'eyeL', p: 'head', piv: [-0.052, 0.07, 0.108], mesh: M('eye'), mr: [0, -0.35, 0] }, { n: 'eyeR', p: 'head', piv: [0.052, 0.07, 0.108], mesh: M('eye'), mr: [0, 0.35, 0] },
    { n: 'closedL', p: 'head', piv: [-0.052, 0.07, 0.115], mesh: M('closed'), mr: [0, -0.35, 0] }, { n: 'closedR', p: 'head', piv: [0.052, 0.07, 0.115], mesh: M('closed'), mr: [0, 0.35, 0] },
    { n: 'earL', p: 'head', piv: [-0.078, 0.13, 0.0], mesh: M('ear'), mr: [0.05, 0.25, 0.28] }, { n: 'earR', p: 'head', piv: [0.078, 0.13, 0.0], mesh: M('ear'), mr: [0.05, -0.25, -0.28] },
    { n: 'whisk', p: 'head', piv: [0, 0.045, 0], mesh: M('whisk') },
    { n: 'tail1', p: 'body', piv: [0, 0.03, -0.02], mesh: M('tail0') }, { n: 'tail2', p: 'tail1', piv: [0, 0, -0.14], mesh: M('tail1') }, { n: 'tail3', p: 'tail2', piv: [0, 0, -0.14], mesh: M('tail2') },
    { n: 'legFL', p: 'body', piv: [-0.072, -0.03, 0.3], mesh: M('legF') }, { n: 'legFR', p: 'body', piv: [0.072, -0.03, 0.3], mesh: M('legF') },
    { n: 'legBL', p: 'body', piv: [-0.09, -0.01, 0.03], mesh: M('legB') }, { n: 'legBR', p: 'body', piv: [0.09, -0.01, 0.03], mesh: M('legB') }];
  const def = mkDef(P); def.height = 0.45; def.kind = 'katze'; def.sc = 1;
  return (KATZE_DEFS[v] = def);
}

// ---- Posen: Zahlenwerte, die weich ineinander übergehen ----
const KATZE_POSEN = {
  //            Körperhöhe  Neigung  Kopf-Neigung  Vorderbeine(x)  Hinterbeine(x)  Beinlänge  Schwanz hoch  Augen zu
  steh: { by: 0.2, brx: 0.0, hrx: 0.0, fx: 0, bx: 0, fl: 1, bl: 1, tail: 0.5, close: 0, bz: 0 },
  sitz: { by: 0.085, brx: -0.82, hrx: 0.78, fx: 0.82, bx: -1.2, fl: 1.28, bl: 0.9, tail: -0.25, close: 0, bz: -0.07 },
  schlaf: { by: 0.075, brx: 0.0, hrx: 0.95, fx: -1.5, bx: -1.6, fl: 0.55, bl: 0.5, tail: -1.0, close: 1, bz: 0 },
};

class Katze extends Entity {
  constructor(x, y, z, o = {}) {
    super({ x, y, z, team: TEAM.NEUTRAL, hp: 999, radius: 0.18, height: 0.45 });
    this.variant = o.fell || 'orange'; this.scale = o.scale || 1.35; this.rig = mkRig(katzeDef(this.variant));
    this.untargetable = true; this.solid = false; this.isKatze = true; this.name = o.name || 'Katze';
    this.home = [x, z]; this.roam = o.roam ?? 5; this.stage = !!o.stage; this.mode = o.mode || 'sitz'; this.modeT = rnd.range(3, 8);
    this.cur = Object.assign({}, KATZE_POSEN[this.mode === 'geh' ? 'steh' : this.mode]); this.yaw = o.yaw ?? rnd() * TAU; this.goal = null; this.blink = 3 + rnd() * 3; this.blinkT = 0; this.earT = 2 + rnd() * 3; this.earSide = 1;
    this.look = 0; this.lookH = 0; this.zz = 0; this.meowT = 0;
  }
  setMode(m, dur) { this.mode = m; this.modeT = dur; }
  update(dt) {
    this.t += dt; const run = G.run, world = run && run.world, pl = G.player;
    const mode = this.mode; let walkSpeed = 0;
    // Entscheidungen
    this.modeT -= dt;
    const dP = pl ? Math.hypot(pl.x - this.x, pl.z - this.z) : 99;
    if (!this.stage && pl && dP < 1.5 && mode !== 'geh' && G.mode !== 'title') { this.pickGoal(world, true); this.setMode('geh', 2.5); }
    else if (this.modeT <= 0) {
      if (mode === 'geh') this.setMode(rnd() < 0.55 ? 'sitz' : 'schlaf', mode === 'geh' ? rnd.range(6, 14) : 8);
      else if (mode === 'sitz') { if (!this.stage && rnd() < 0.5) { this.pickGoal(world); this.setMode('geh', rnd.range(3, 6)); } else this.setMode(rnd() < 0.5 ? 'schlaf' : 'sitz', rnd.range(8, 20)); }
      else this.setMode(rnd() < 0.7 ? 'sitz' : 'schlaf', rnd.range(10, 25));
    }
    // Bewegung
    if (this.mode === 'geh' && this.goal) {
      const dx = this.goal[0] - this.x, dz = this.goal[1] - this.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { this.goal = null; this.setMode('sitz', rnd.range(6, 14)); }
      else { walkSpeed = (this.modeT > 0 && dP < 2.2 ? 2.6 : 1.1); const nx = this.x + dx / d * walkSpeed * dt, nz = this.z + dz / d * walkSpeed * dt; if (this.canStand(world, nx, nz)) { this.x = nx; this.z = nz; } else { this.goal = null; this.setMode('sitz', 4); }
        this.yaw = approachAngle(this.yaw, Math.atan2(dx, dz), dt * 7); }
    } else if (this.mode === 'geh') this.setMode('sitz', 5);
    if (world && world.groundAt) { const gy = world.groundAt(this.x, this.z, this.y + 1.2); if (gy > -10 && gy < 900) this.y = lerp(this.y, gy, Math.min(1, dt * 14)); }
    // Blick zum Helden (sitzend)
    let wantLook = 0, wantLookH = 0;
    if (pl && this.mode === 'sitz' && dP < 6) { let a = Math.atan2(pl.x - this.x, pl.z - this.z) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); wantLook = clamp(a, -0.9, 0.9); wantLookH = clamp((pl.y + 1.2 - (this.y + 0.35)) / Math.max(dP, 1), -0.2, 0.4); if (Math.abs(a) > 1.2) this.yaw = approachAngle(this.yaw, Math.atan2(pl.x - this.x, pl.z - this.z), dt * 1.2); }
    this.look = lerp(this.look, wantLook, Math.min(1, dt * 4)); this.lookH = lerp(this.lookH, wantLookH, Math.min(1, dt * 4));
    this.animate(dt, walkSpeed);
  }
  canStand(world, x, z) {
    if (!world) return true;
    const gy = world.groundAt ? world.groundAt(x, z, this.y + 1.0) : this.y;
    if (gy < -10 || gy > 900 || Math.abs(gy - this.y) > 0.75) return false;
    if (world.liquidAt && world.liquidAt(x, gy + 0.1, z)) return false;
    if (world.clearAt && !world.clearAt(x, z, gy, 0.5)) return false;
    return true;
  }
  pickGoal(world, flee) {
    for (let i = 0; i < 12; i++) {
      let a = rnd() * TAU, d = rnd.range(1.5, this.roam), tx = this.home[0] + Math.cos(a) * d, tz = this.home[1] + Math.sin(a) * d;
      if (flee && G.player) { const dx = this.x - G.player.x, dz = this.z - G.player.z, l = Math.hypot(dx, dz) || 1; tx = this.x + dx / l * 3 + rnd.range(-1, 1); tz = this.z + dz / l * 3 + rnd.range(-1, 1); }
      if (this.canStand(world, tx, tz)) { this.goal = [tx, tz]; return; }
    }
    this.goal = null;
  }
  animate(dt, walkSpeed) {
    const rig = this.rig, k = Math.min(1, dt * (this.mode === 'schlaf' ? 3 : 5)), tgt = KATZE_POSEN[this.mode === 'geh' ? 'steh' : this.mode], c = this.cur;
    for (const key in tgt) c[key] = lerp(c[key], tgt[key], k);
    const t = this.t, atm = walkSpeed > 0.05 ? 1 : 0; this.walkAmt = lerp(this.walkAmt, atm, Math.min(1, dt * 8)); this.walkPh += dt * (walkSpeed > 1.8 ? 14 : 9) * atm;
    const w = this.walkAmt, ph = this.walkPh, sw = Math.sin(ph) * 0.7 * w, br = Math.sin(t * (this.mode === 'schlaf' ? 1.4 : 2.2)) * (this.mode === 'schlaf' ? 0.012 : 0.006);
    rigReset(rig);
    setPos(rig, 'body', 0, c.by - 0.2 + br + Math.abs(Math.sin(ph)) * 0.012 * w, c.bz);
    setRot(rig, 'body', c.brx, 0, 0);
    setRot(rig, 'head', c.hrx - this.lookH * 0.8 - c.brx * 0.0, this.look * 0.7 * (this.mode === 'sitz' ? 1 : 0), this.mode === 'schlaf' ? 0.35 : Math.sin(t * 0.7) * 0.03 * (this.mode === 'sitz' ? 1 : 0));
    // Beine
    setRot(rig, 'legFL', c.fx + sw, 0, 0); setRot(rig, 'legFR', c.fx - sw, 0, 0); setRot(rig, 'legBL', c.bx - sw, 0, 0); setRot(rig, 'legBR', c.bx + sw, 0, 0);
    setScl(rig, 'legFL', c.fl); setScl(rig, 'legFR', c.fl); setScl(rig, 'legBL', c.bl); setScl(rig, 'legBR', c.bl);
    if (this.mode === 'schlaf') { setPos(rig, 'legFL', 0.01, 0.07, -0.03); setPos(rig, 'legFR', -0.01, 0.07, -0.03); setPos(rig, 'legBL', 0.02, 0.0, 0); setPos(rig, 'legBR', -0.02, 0.0, 0); }
    // Schwanz: sanftes Wedeln (wach), Einrollen (Schlaf)
    const wag = this.mode === 'schlaf' ? 0.0 : Math.sin(t * (this.mode === 'sitz' ? 1.3 : 3.2)) * (this.mode === 'sitz' ? 0.35 : 0.22);
    const lift = c.tail;
    if (this.mode === 'schlaf' || c.tail < -0.5) { const cu = clamp(-c.tail, 0, 1); setRot(rig, 'tail1', 0, -1.1 * cu + wag, 0); setRot(rig, 'tail2', 0, -0.9 * cu, 0); setRot(rig, 'tail3', 0, -0.8 * cu, 0); }
    else { setRot(rig, 'tail1', lift * 0.9 - 0.2 + (this.mode === 'sitz' ? 0.0 : 0), wag, 0); setRot(rig, 'tail2', lift * 0.35 + Math.sin(t * 2.4 + 1) * 0.12, wag * 0.8, 0); setRot(rig, 'tail3', lift * 0.2 + Math.sin(t * 2.4 + 2) * 0.16, wag * 0.6, 0); }
    // Ohren zucken
    this.earT -= dt; if (this.earT <= 0 && this.mode !== 'schlaf') { this.earT = 2.5 + rnd() * 4; this.earSide = rnd() < 0.5 ? -1 : 1; this.earZ = 1; }
    this.earZ = Math.max(0, (this.earZ || 0) - dt * 5); const tw = Math.sin(this.earZ * 12) * this.earZ * 0.35;
    addRot(rig, 'earL', 0, 0, (this.earSide < 0 ? tw : 0) + (this.mode === 'schlaf' ? 0.25 : 0)); addRot(rig, 'earR', 0, 0, (this.earSide > 0 ? -tw : 0) - (this.mode === 'schlaf' ? 0.25 : 0));
    // Blinzeln / Schlafaugen
    this.blink -= dt; if (this.blink <= 0 && this.mode !== 'schlaf') { this.blink = 2.5 + rnd() * 4; this.blinkT = 0.14; }
    this.blinkT = Math.max(0, this.blinkT - dt);
    const closed = Math.max(c.close, this.blinkT > 0 ? 1 : 0), open = closed > 0.5 ? 0.02 : 1;
    setScl(rig, 'eyeL', open); setScl(rig, 'eyeR', open); setScl(rig, 'closedL', closed > 0.5 ? 1 : 0.02); setScl(rig, 'closedR', closed > 0.5 ? 1 : 0.02);
    // Schlaf-Bläschen
    if (this.mode === 'schlaf') { this.zz -= dt; if (this.zz <= 0) { this.zz = 1.6; FX.add({ x: this.x + 0.1, y: this.y + 0.35, z: this.z, vx: 0.1, vy: 0.28, vz: 0, life: 2.4, size: 0.07, size2: 0.14, col: [0.85, 0.9, 1], add: false, a: 0.55, shape: 1, drag: 0.2 }); } }
  }
  draw(R) {
    const sc = this.scale, m = M4.create(); M4.identity(m); M4.translate(m, this.x, this.y, this.z); M4.rotateY(m, this.yaw); M4.scale(m, sc, sc, sc);
    drawRig(R, this.rig, m, {});
    R.pushDecal(this.x, this.y + 0.03, this.z, 0.26 * sc, 0, 0, 0, 0, 0.4);
  }
}

// Lager: drei Katzen an ihren Lieblingsplätzen (Markt, Schmiede, Platz)
function spawnWildlife(run) {
  if (!run || run.kind !== 'hub' || !run.hubCenter) return;
  const [cx, base, cz] = run.hubCenter, w = run.world;
  const spots = [{ at: [11.0, -11.6], fell: 'orange', mode: 'sitz', name: 'Pfote' }, { at: [-11.8, -5.6], fell: 'schwarz', mode: 'schlaf', name: 'Russ' }, { at: [2.4, 5.8], fell: 'grau', mode: 'geh', name: 'Mitzi' }];
  for (const s of spots) {
    for (let i = 0; i < 20; i++) {
      const x = cx + s.at[0] + (i ? rnd.range(-1.5, 1.5) : 0), z = cz + s.at[1] + (i ? rnd.range(-1.5, 1.5) : 0), y = w.groundAt(x, z, base + 4);
      if (y < -10 || y > 900 || Math.abs(y - base) > 2.5) continue;
      if (w.clearAt && !w.clearAt(x, z, y, 0.5)) continue;
      const k = new Katze(x, y, z, { fell: s.fell, mode: s.mode, name: s.name, roam: 5 }); run.entities.push(k); break;
    }
  }
}
