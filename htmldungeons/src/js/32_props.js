// Interaktive Objekte und Aufsammelbares.
// Modelle (Meshes, Präfix 'props_') liegen in 32a_props_*.js; hier nur Logik, Animation und Zeichnen.

// Meshes vorab bauen (beim Levelaufbau statt mitten im Spiel)
function pkPreload(ids) { if (G.R) for (const id of ids) G.R.getMesh(id); }
// Nähe zum Spieler (für Partikel/Lichter nur in der Nähe)
function pkNear(o, d = 26) { const p = G.player; return !p || Math.abs(p.x - o.x) + Math.abs(p.z - o.z) < d * 1.4 && Math.hypot(p.x - o.x, p.z - o.z) < d; }
function pkBackOut(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
// Welt -> lokale Koordinaten eines um yaw gedrehten Objekts
function pkLocal(o, wx, wz) { const dx = wx - o.x, dz = wz - o.z, c = Math.cos(o.yaw), s = Math.sin(o.yaw); return [dx * c - dz * s, dx * s + dz * c]; }
// lokale -> Welt-Koordinaten
function pkWorld(o, lx, lz) { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; }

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
  update(dt) {
    super.update(dt); if (this.done) this.open = Math.min(1, this.open + dt * 3);
    this.chestFx(dt);
  }
  get tierKey() { return this.tier === 'gold' ? 'g' : this.tier === 'cursed' ? 'v' : 'n'; }
  get tierCol() { return this.tier === 'gold' ? [1, 0.82, 0.35] : this.tier === 'cursed' ? [0.78, 0.36, 1] : [1, 0.86, 0.5]; }
  // Visuelles: Öffnungs-Effekte, Glitzern, Fluch-Nebel (nur Optik, keine Spiellogik)
  chestFx(dt) {
    if (this.vt === undefined) { this.vt = -1; const k = this.tierKey; pkPreload(['props_truhe_' + k + '_korpus', 'props_truhe_' + k + '_deckel', 'props_truhe_' + k + '_schatz']); if (k === 'v') pkPreload(['props_truhe_v_auge', 'props_truhe_v_ketten']); }
    if (this.done) {
      if (this.vt < 0) { this.vt = this.open >= 1 ? 99 : 0; if (this.vt === 0) this.openBurst(); }
      else this.vt += dt;
    }
    if (!pkNear(this)) return;
    const c = this.tierCol, [fx, fz] = pkWorld(this, 0, 0.05);
    if (!this.done) {
      const rate = this.tier === 'gold' ? 5 : this.tier === 'cursed' ? 0 : 1.6;
      if (rnd() < dt * rate) FX.add({ x: fx + rnd.range(-0.5, 0.5), y: this.y + 0.75 + rnd() * 0.3, z: fz + rnd.range(-0.4, 0.4), vy: 0.4, life: 0.8, size: 0.13, size2: 0.0, col: [1, 0.95, 0.7], col2: c, shape: 0, spin: 3, drag: 1 });
      if (this.tier === 'cursed' && rnd() < dt * 5) FX.add({ x: fx + rnd.range(-0.55, 0.55), y: this.y + rnd.range(0.1, 0.6), z: fz + rnd.range(-0.4, 0.4), vy: rnd.range(0.3, 0.8), vx: rnd.range(-0.15, 0.15), life: 1.6, size: 0.18, size2: 0.45, col: [0.55, 0.2, 0.8], col2: [0.12, 0.04, 0.18], a: 0.55, add: rnd() < 0.5, shape: 1, drag: 0.5 });
    } else if (this.vt < 1.6) {
      // Schatz-Funkeln während die Beute herausspringt
      if (rnd() < dt * 30) FX.add({ x: fx + rnd.range(-0.35, 0.35), y: this.y + 0.7, z: fz + rnd.range(-0.2, 0.2), vy: rnd.range(1.5, 3.5), vx: rnd.range(-0.6, 0.6), vz: rnd.range(-0.6, 0.6), life: 0.8, size: 0.12, size2: 0.02, col: [1, 1, 0.8], col2: c, shape: 0, spin: 5, grav: 4, drag: 0.5 });
    }
  }
  openBurst() {
    const c = this.tierCol, [fx, fz] = pkWorld(this, 0, 0.1);
    FX.burst(fx, this.y + 0.75, fz, 26, { speed: 3.2, life: 0.9, size: 0.16, size2: 0.02, col: [1, 1, 0.85], col2: c, grav: 3, drag: 1.5, shape: 0, up: 1.2 });
    FX.ring(fx, this.y + 0.75, fz, 0.35, 18, { out: 3, vy: 1.2, life: 0.6, size: 0.18, col: c, col2: [1, 1, 1] });
    FX.add({ x: fx, y: this.y + 0.9, z: fz, life: 0.35, size: 2.2, size2: 0.4, col: c, a: 0.8, shape: 1 });
    if (this.tier === 'cursed') {
      FX.debris(fx, this.y + 0.6, fz, 14, [[0.29, 0.24, 0.35], [0.45, 0.2, 0.6]], { speed: 4, s: 0.07, em: 0.4 });
      FXK.smoke(fx, this.y + 0.6, fz, 10, [0.3, 0.12, 0.4], 0.5);
    }
    G.shake = Math.max(G.shake || 0, 0.08);
  }
  draw(R) {
    const k = this.tierKey, sc = this.tier === 'gold' ? 1.1 : 1, C = PK_CHEST, t = this.t, vt = this.vt ?? -1;
    const M = pkM(0); M4.identity(M); M4.translate(M, this.x, this.y, this.z); M4.rotateY(M, this.yaw);
    // Wackeln beim Öffnen, Zucken der verfluchten Truhe
    let wob = 0, lidRattle = 0;
    if (this.done && vt >= 0 && vt < 0.4) wob = Math.sin(vt * 55) * 0.035 * (1 - vt / 0.4);
    if (this.tier === 'cursed' && !this.done) { const fit = Math.sin(t * 0.8 + this.x) > 0.93; if (fit) { wob = Math.sin(t * 38) * 0.018; lidRattle = Math.max(0, Math.sin(t * 26)) * 0.07; } else wob = Math.sin(t * 2.4) * 0.006; }
    if (wob) M4.rotateZ(M, wob);
    if (sc !== 1) M4.scale(M, sc, sc, sc);
    R.pushMesh('props_truhe_' + k + '_korpus', M);
    // Deckel am Gelenk (hinten oben)
    const L = pkM(1); M4.copy(L, M); M4.translate(L, 0, C.yT, -C.D / 2);
    const ang = this.open > 0 ? 1.92 * pkBackOut(this.open) : lidRattle;
    M4.rotateX(L, -ang);
    R.pushMesh('props_truhe_' + k + '_deckel', L);
    // Schatz im Inneren (sinkt, während die Beute herausfliegt)
    if (this.open > 0.01) {
      const tk = this.done ? clamp(1 - (vt - 0.12) / 0.9, 0, 1) : 1;
      if (tk > 0.01) { const S = pkM(2); M4.copy(S, M); M4.translate(S, 0, C.y0 + 0.05, 0); M4.scale(S, 1, tk, 1); R.pushMesh('props_truhe_' + k + '_schatz', S, 1, 1, 1, 0.25 + 0.25 * Math.sin(t * 6)); }
    }
    if (k === 'v') {
      // Auge folgt dem Spieler, blinzelt; nach dem Öffnen geschlossen
      const E = pkM(2); M4.copy(E, M); M4.translate(E, 0, C.yT - 0.2, C.D / 2 + 0.035);
      const p = G.player; let ey = 0, ep = 0;
      if (p && !this.done) { const l = pkLocal(this, p.x, p.z); ey = clamp(Math.atan2(l[0], l[1]), -0.75, 0.75); ep = clamp(Math.atan2((p.y + 1.4) - (this.y + 0.42), Math.hypot(l[0], l[1])), -0.4, 0.5); }
      else ey = Math.sin(t * 0.7) * 0.5;
      M4.rotateY(E, ey); M4.rotateX(E, -ep);
      const blink = this.done ? 0.12 : (Math.sin(t * 0.9 + this.z) > 0.985 ? 0.15 : 1);
      M4.scale(E, 1, blink, 1);
      R.pushMesh('props_truhe_v_auge', E, 1, 1, 1, this.done ? 0 : 0.2);
      if (!this.done) R.pushMesh('props_truhe_v_ketten', M, 1, 1, 1, 0.25 + 0.25 * Math.sin(t * 3));
    }
    // Lichter
    const c = this.tierCol;
    if (!this.done) {
      if (this.tier === 'gold') R.addLight(this.x, this.y + 1.2, this.z, 4.5, 1.1 * c[0], 0.9 * c[1], 0.5 * c[2]);
      else if (this.tier === 'cursed') R.addLight(this.x, this.y + 1.0, this.z, 4.5, 0.9 * c[0], 0.5 * c[1], 1.2 * c[2]);
      R.pushDecal(this.x, this.y + 0.04, this.z, 1.15 * sc, 4, c[0], c[1], c[2], 0.28 + 0.1 * Math.sin(t * 3));
    } else if (vt >= 0 && vt < 1.5) {
      const f = 1 - vt / 1.5;
      R.addLight(this.x, this.y + 1.3, this.z, 7 * f + 2, 2.6 * f * c[0], 2.4 * f * c[1], 1.6 * f * c[2]);
      R.pushParticle(this.x, this.y + 1.0, this.z, 1.6 * f, c[0], c[1], c[2], 0.35 * f, true, 1);
    }
    R.pushDecal(this.x, this.y + 0.03, this.z, 0.95 * sc, 0, 0, 0, 0, 0.45);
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
  update(dt) {
    super.update(dt);
    if (this.fk === undefined) { this.fk = this.lit ? 1 : 0; if (!this.yaw) this.yaw = hash3(Math.round(this.x), Math.round(this.z), 5) * TAU; pkPreload(['props_feuer_sockel', 'props_feuer_kohle', 'props_feuer_flamme', 'props_feuer_runen']); }
    else if (this.lit && this.fk < 1) this.fk = Math.min(1, this.fk + dt * 1.3);
    if (!pkNear(this, 30)) return;
    const y = this.y + PK_SHRINE.flameY;
    if (this.fk > 0.05) {
      // Funken, Glutflocken, Rauch
      if (rnd() < dt * 14 * this.fk) FX.add({ x: this.x + rnd.range(-0.25, 0.25), y: y + 0.3, z: this.z + rnd.range(-0.25, 0.25), vx: rnd.range(-0.5, 0.5), vy: rnd.range(2, 3.6), vz: rnd.range(-0.5, 0.5), life: rnd.range(0.7, 1.3), size: 0.07, size2: 0.01, col: [1, 0.9, 0.45], col2: [1, 0.25, 0.05], shape: 0, spin: 6, drag: 0.6, grav: -0.5 });
      if (rnd() < dt * 8 * this.fk) FX.add({ x: this.x + rnd.range(-0.2, 0.2), y: y + 0.2, z: this.z + rnd.range(-0.2, 0.2), vy: 1.4, life: 0.6, size: 0.3, size2: 0.05, col: [1, 0.7, 0.25], col2: [1, 0.2, 0.05], shape: 1 });
      if (rnd() < dt * 2.5) FX.add({ x: this.x + rnd.range(-0.15, 0.15), y: y + 1.0, z: this.z + rnd.range(-0.15, 0.15), vy: 0.9, vx: rnd.range(-0.2, 0.2), life: 2.2, size: 0.35, size2: 0.9, col: [0.32, 0.29, 0.28], a: 0.3, add: false, shape: 1, drag: 0.3 });
    } else if (rnd() < dt * 1.2) {
      // kalter Rauchfaden und blaue Funken als Hinweis
      FX.add({ x: this.x + rnd.range(-0.2, 0.2), y: y + 0.05, z: this.z + rnd.range(-0.2, 0.2), vy: 0.5, life: 2.5, size: 0.2, size2: 0.6, col: [0.45, 0.47, 0.55], a: 0.28, add: false, shape: 1, drag: 0.2 });
      FX.add({ x: this.x + rnd.range(-0.5, 0.5), y: this.y + 0.5, z: this.z + rnd.range(-0.5, 0.5), vy: 0.6, life: 1.4, size: 0.08, col: [0.5, 0.7, 1], shape: 1, drag: 0.2 });
    }
  }
  draw(R) {
    const fk = this.fk === undefined ? (this.lit ? 1 : 0) : this.fk, k = easeOut(fk), t = this.t;
    drawBeaconModel(R, this.x, this.y, this.z, k, t, 1, this.yaw || 0);
    const fl = 0.85 + Math.sin(t * 13) * 0.1 + Math.sin(t * 7.3) * 0.08;
    if (k > 0.01) {
      R.addLight(this.x, this.y + 2.3, this.z, 6 + 4 * k, 2.4 * k * fl, 1.35 * k * fl, 0.5 * k * fl);
      R.pushParticle(this.x, this.y + PK_SHRINE.flameY + 0.45, this.z, 1.5 * k * fl, 1, 0.5, 0.15, 0.28, true, 1);
    } else R.addLight(this.x, this.y + 1.2, this.z, 3.2, 0.25, 0.4, 0.9);
    // Aktivierungswelle
    if (this.lit && fk < 1) R.pushDecal(this.x, this.y + 0.05, this.z, 0.8 + fk * 3.2, 4, 1, 0.8, 0.4, 1 - fk);
    const c = k > 0.5 ? [1, 0.7, 0.3] : [0.45, 0.6, 1];
    R.pushDecal(this.x, this.y + 0.05, this.z, 1.9, 5, c[0], c[1], c[2], 0.25 + k * 0.35);
  }
}

// --- Portal (Levelende / Rückkehr) ---
class Portal extends Prop {
  constructor(x, y, z, o = {}) { super('portal', x, y, z, o); this.interact = this.enter; this.iRange = 2.8; this.color = o.color || [0.5, 0.8, 1]; }
  get canInteract() { return !G.run || G.run.portalOpen(); }
  get prompt() { return this.label || 'Portal betreten'; }
  enter(p) { if (this.onEnter) return this.onEnter(p); G.run.completeLevel(); }
  update(dt) {
    super.update(dt);
    const open = !G.run || G.run.portalOpen();
    if (this.ok === undefined) { this.ok = open ? 1 : 0; pkPreload(['props_portal_rahmen', 'props_portal_runen', 'props_portal_kristall', 'props_portal_flaeche', 'props_portal_wirbel', 'props_portal_siegel']); }
    const was = this.ok;
    this.ok = clamp(this.ok + (open ? 1 : -1) * dt * 0.9, 0, 1);
    if (was < 1 && this.ok >= 1 && pkNear(this, 40)) { const c = this.color; FXK.levelUp(this.x, this.y + 0.3, this.z); FX.ring(this.x, this.y + PK_PORTAL.cy, this.z, 0.4, 30, { out: 6, vy: 0, life: 0.7, size: 0.3, col: c, col2: [1, 1, 1] }); }
    if (!pkNear(this, 32)) return;
    const k = this.ok, c = this.color, P = PK_PORTAL, cs = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    const toW = (lx, ly, lz) => [this.x + lx * cs + lz * sn, this.y + ly, this.z - lx * sn + lz * cs];
    if (k > 0.05) {
      // Funken, die in den Wirbel gezogen werden
      for (let i = 0; i < 2; i++) if (rnd() < dt * 18 * k) {
        const a = rnd() * TAU, r = rnd.range(0.85, 1.15), lx = Math.cos(a) * r, ly = P.cy + Math.sin(a) * r * P.sy, lz = rnd.range(-0.25, 0.25);
        const vlx = -lx * 1.1 - Math.sin(a) * 1.4, vly = -(ly - P.cy) * 1.1 + Math.cos(a) * 1.4 * P.sy;
        const w = toW(lx, ly, lz);
        FX.add({ x: w[0], y: w[1], z: w[2], vx: vlx * cs, vy: vly, vz: -vlx * sn, life: 0.75, size: 0.12, size2: 0.02, col: [1, 1, 1], col2: c, shape: 1, drag: 0.2 });
      }
      if (rnd() < dt * 6 * k) { const w = toW(rnd.range(-1.6, 1.6), 0.25, rnd.range(-0.7, 0.7)); FX.add({ x: w[0], y: w[1], z: w[2], vy: rnd.range(0.6, 1.4), life: 2, size: 0.09, col: c, col2: [1, 1, 1], shape: 1, drag: 0 }); }
    }
    if (k < 0.95 && rnd() < dt * 5) {
      // geschlossen: dunkler Dunst im Bogen
      const w = toW(rnd.range(-0.9, 0.9), rnd.range(0.4, 2.8), rnd.range(-0.2, 0.2));
      FX.add({ x: w[0], y: w[1], z: w[2], vy: 0.25, vx: rnd.range(-0.2, 0.2), life: 2.4, size: 0.4, size2: 0.9, col: [0.24, 0.2, 0.3], a: 0.35 * (1 - k), add: false, shape: 1, drag: 0.2 });
    }
  }
  draw(R) {
    const open = !G.run || G.run.portalOpen();
    const k = smooth(this.ok === undefined ? (open ? 1 : 0) : this.ok), c = this.color, t = this.t, P = PK_PORTAL;
    const M = pkM(0); M4.identity(M); M4.translate(M, this.x, this.y, this.z); M4.rotateY(M, this.yaw);
    R.pushMesh('props_portal_rahmen', M);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    R.pushMesh('props_portal_runen', M, lerp(0.42, c[0], k), lerp(0.44, c[1], k), lerp(0.52, c[2], k), lerp(0.06, 1.3 + pulse * 0.5, k));
    const F = pkM(1);
    M4.copy(F, M); M4.translate(F, 0, 4.2 + Math.sin(t * 1.6) * 0.08, 0); M4.rotateY(F, t * (0.3 + k * 1.2));
    R.pushMesh('props_portal_kristall', F, lerp(0.5, c[0], k), lerp(0.52, c[1], k), lerp(0.6, c[2], k), lerp(0.1, 1.6, k));
    R.pushMesh('props_portal_flaeche', M, lerp(0.07, c[0] * 0.85, k), lerp(0.06, c[1] * 0.85, k), lerp(0.09, c[2] * 0.85, k), lerp(0.15, 1.1 + pulse * 0.25, k));
    if (k > 0.01) {
      // Wirbel: je Seite zwei gegenläufige Schichten
      for (const sz of [1, -1]) for (const [z, s, sp, mix, em] of PK_PORTAL_SWIRL) {
        M4.copy(F, M); M4.translate(F, 0, P.cy, sz * z); M4.scale(F, s * k, s * k * P.sy, 1); M4.rotateZ(F, t * sp * sz);
        R.pushMesh('props_portal_wirbel', F, lerp(c[0], 1, mix), lerp(c[1], 1, mix), lerp(c[2], 1, mix), em);
      }
      R.addLight(this.x, this.y + 1.9, this.z, 11 * k, c[0] * 2.4 * k, c[1] * 2.4 * k, c[2] * 2.4 * k);
      const [gx, gz] = pkWorld(this, 0, 0);
      R.pushParticle(gx, this.y + P.cy, gz, 2.4 * k, c[0], c[1], c[2], 0.22 * k, true, 1);
    }
    if (k < 0.99) {
      M4.copy(F, M); M4.translate(F, 0, P.cy, 0); M4.rotateZ(F, t * 0.15); M4.scale(F, 1 - k, 1 - k, 1);
      R.pushMesh('props_portal_siegel', F, 0.85, 0.28, 0.45, (0.5 + 0.35 * Math.sin(t * 1.7)) * (1 - k));
    }
    R.pushDecal(this.x, this.y + 0.25, this.z, 2.1, 5, lerp(0.35, c[0], k), lerp(0.35, c[1], k), lerp(0.42, c[2], k), 0.2 + 0.5 * k);
  }
}
// Wirbelschichten: z-Versatz, Größe, Drehtempo, Weißanteil, Leuchten
const PK_PORTAL_SWIRL = [[0.03, 1.0, 1.4, 0.15, 1.3], [0.07, 0.7, -2.3, 0.55, 1.6]];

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
  const pushBoxes = (boxes, m0) => pushParts(R, boxes, m0);
  if (it.kind === 'melee' || it.kind === 'ranged') { const m0 = M4.create(); M4.copy(m0, base); M4.rotateX(m0, -Math.PI / 2); M4.translate(m0, 0, 0, -0.45); M4.scale(m0, 0.8, 0.8, 0.8); pushBoxes(weaponBoxes(b.model, Object.assign({ variant: b.variant || 0, id: b.id }, b.col || {})), m0); }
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

// Testhilfe (Entwicklung): Klassen über window.__game.G.propKit erreichbar
G.propKit = { Prop, Chest, Shrine, Portal, Cage, RunePillar, LoreStone, CrackedWall, Pickup, drawItemModel };
