// Cutscene-Engine: skriptbare In-Engine-Filme (async). Kamera mit Kurven/Handkamera/Wackeln, Schauspieler, Requisiten,
// Bühnen (eigene kleine Welten, danach Rückbau), Dialogboxen mit Porträt, Erzähltexte, Titelkarten, Boss-Banner,
// Letterbox, Schwarz-/Weißblenden, Zeitlupe, Licht/Umgebung/Nachbearbeitung als Überblendung, Musik- und Klangeffekte.
//
// API-Überblick (alles bisherige bleibt gültig, siehe ARCHITECTURE.md §5):
//   Kamera:  cam, move, path, orbit, follow, track, shake, kick, handheld, slowmo(s, dauer?)
//   Text:    say(wer, text, dauer?, {keep}), sayNoWait, narrate(text), title(k, n, s, dauer, {variant}), titleShow/titleHide,
//            bossTitle(def), chapter(spec), epilog(text, dauer), credits(liste), logo(an)
//   Bild:    letterbox/bars(an), fade(ziel, dauer) (global schwarz), black(ziel, dauer) (unter Texten), flash(farbe, stärke, dauer),
//            tint(farbe, stärke, dauer), env({...}, dauer), post({...}, dauer), tween(dauer, fn(k), kurve)
//   Ton:     music(name), musicFade(name, dauer), sfx(name, laut), intensity(v)
//   Welt:    actor(def, o) → CineActor, hero(o), prop(meshId, o) → CineProp, stage(baufunktion, o) → CineStage, unstage(),
//            hidePlayer, remove, ground, groundTop, wait, at(sek, fn), heroName(), fmt(text)

// ---------- Kurven ----------
const CUT_EASE = {
  linear: (t) => t, in: easeIn, out: easeOut, inOut: easeInOut, smooth,
  sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
  inSine: (t) => 1 - Math.cos(t * Math.PI / 2), outSine: (t) => Math.sin(t * Math.PI / 2),
  quad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  quint: (t) => (t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2),
  outQuint: (t) => 1 - Math.pow(1 - t, 5), inQuint: (t) => t * t * t * t * t,
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)), inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  smoother: (t) => t * t * t * (t * (t * 6 - 15) + 10),
};
function cutEase(e, def) { if (typeof e === 'function') return e; return CUT_EASE[e] || def || easeInOut; }
const _cutV = [0, 0, 0], _cutW = [0, 0, 0];
function cutLerp3(out, a, b, k) { out[0] = a[0] + (b[0] - a[0]) * k; out[1] = a[1] + (b[1] - a[1]) * k; out[2] = a[2] + (b[2] - a[2]) * k; return out; }
// Catmull-Rom in einen vorhandenen Vektor (ohne Neuanlage)
function cutSpline(out, pts, t) {
  const n = pts.length - 1;
  if (n <= 0) { out[0] = pts[0][0]; out[1] = pts[0][1]; out[2] = pts[0][2]; return out; }
  const ft = clamp(t, 0, 1) * n, i = Math.min(Math.floor(ft), n - 1), u = ft - i, u2 = u * u, u3 = u2 * u;
  const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n)];
  for (let k = 0; k < 3; k++) out[k] = 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3);
  return out;
}
function cutSplineN(vals, t) { // Zahlenreihe weich interpolieren (z. B. Sichtfeld entlang eines Pfades)
  const n = vals.length - 1; if (n <= 0) return vals[0];
  const ft = clamp(t, 0, 1) * n, i = Math.min(Math.floor(ft), n - 1), u = smooth(ft - i);
  return lerp(vals[i], vals[i + 1], u);
}

// ---------- Schauspieler ----------
class CineActor extends Entity {
  constructor(def, o = {}) {
    super({ x: o.x || 0, y: o.y || 0, z: o.z || 0, team: TEAM.NEUTRAL, hp: 9999, radius: 0.4, height: def.height || 1.8 });
    this.rig = mkRig(def); this.def = def; this.yaw = o.yaw || 0; this.scale = o.scale || 1; this.state = {}; this.walk = null; this.alpha = o.alpha ?? 1;
    this.emBoost = o.emBoost || 0; this.ground = o.ground !== false; this.solid = false; this.isActor = true; this.fly = !!o.fly;
    if (o.weapon) this.rig.attach.weapon = { bone: 'handR', boxes: weaponBoxes(o.weapon, o.weaponCol || {}), off: [0, -0.04, 0.02] };
    if (o.offhand) this.rig.attach.off = { bone: 'handL', boxes: weaponBoxes(o.offhand, o.weaponCol || {}), off: [0, -0.04, 0.02] };
    this.aura = o.aura || null; this.label = o.label || null;
    this.hover = o.hover || 0; this.bob = o.bob || 0; this.tint = o.tint || null; this.light = o.light || null; this.shadow = o.shadow !== false;
    this.glide = null; this.fadeA = null; this.grow = null; this.lookT = null; this.lookE = null; this.lookX = 0; this.lookY = 0; this.flash = 0;
    this.auraRate = o.auraRate ?? 0.5; this.onUpdate = o.update || null; this.forceWalk = -1; this.poseT = 0;
    this._as = { t: 0, walk: 0, phase: 0, atk: null, roll: -1, look: 0, lookY: 0 }; this._atk = { kind: '', p: 0, combo: 0 };
    this._dopt = { alpha: 1, emBoost: 0, flash: 0, tint: null }; this._lt = [0, 0, 0, 0, 0, 0, 0]; this._fk = [];
    if (o.pose) this.pose(o.pose);
  }
  update(dt) {
    dt *= CUTSCENE.ffMul;
    this.t += dt;
    let wk = 0;
    if (this.walk) {
      const W = this.walk, dx = W.x - this.x, dz = W.z - this.z, d = Math.hypot(dx, dz);
      if (d < 0.08) { this.walk = null; W.res(); }
      else { const s = Math.min(d, W.speed * dt); this.x += dx / d * s; this.z += dz / d * s; this.yaw = approachAngle(this.yaw, Math.atan2(dx, dz), dt * 10); wk = Math.min(1, W.speed / 4); }
    }
    const gl = this.glide;
    if (gl) {
      gl.t += dt; const k = gl.ease(clamp(gl.t / gl.dur, 0, 1));
      this.x = lerp(gl.x0, gl.x1, k); this.z = lerp(gl.z0, gl.z1, k); if (gl.y1 !== null) this.y = lerp(gl.y0, gl.y1, k) + (gl.arc ? Math.sin(k * Math.PI) * gl.arc : 0);
      if (gl.t >= gl.dur) { this.glide = null; gl.res(); }
    }
    if (this.ground && G.run && !this.fly && !(gl && gl.y1 !== null)) { const g = G.run.world.groundAt(this.x, this.z, this.y + 1.2); if (g > -15) this.y = lerp(this.y, g, Math.min(1, dt * 12)); }
    if (this.turnTo !== undefined) { this.yaw = approachAngle(this.yaw, this.turnTo, dt * (this.turnSpeed || 5)); }
    if (this.fadeA) { const f = this.fadeA; f.t += dt; this.alpha = lerp(f.a0, f.a1, clamp(f.t / f.dur, 0, 1)); if (f.t >= f.dur) { this.fadeA = null; f.res(); } }
    if (this.grow) { const g = this.grow; g.t += dt; this.scale = lerp(g.s0, g.s1, g.ease(clamp(g.t / g.dur, 0, 1))); if (g.t >= g.dur) { this.grow = null; g.res(); } }
    if (this.poseT > 0) { this.poseT -= dt; if (this.poseT <= 0) this.pose(null); }
    if (this.onUpdate) this.onUpdate(this, dt);
    if (this.forceWalk >= 0) wk = this.forceWalk;
    this.walkAmt = lerp(this.walkAmt, wk, dt * 8); this.walkPh += dt * (6 + 6 * this.walkAmt) * (this.walkAmt > 0.05 ? 1 : 0);
    // Kopf zum Blickziel drehen
    let ly = 0, lx = 0;
    const lt = this.lookE || this.lookT;
    if (lt) {
      const tx = this.lookE ? lt.x : lt[0], ty = this.lookE ? lt.y + (lt.height || 1.7) * (lt.scale || 1) * 0.85 : lt[1], tz = this.lookE ? lt.z : lt[2];
      const dx = tx - this.x, dz = tz - this.z, hy = this.y + this.height * this.scale * 0.85;
      ly = clamp(angDiff(this.yaw, Math.atan2(dx, dz)), -1.1, 1.1);
      lx = clamp(-Math.atan2(ty - hy, Math.hypot(dx, dz) + 0.01) * 0.7, -0.5, 0.45);
    }
    const kk = Math.min(1, dt * 6); this.lookY = lerp(this.lookY, ly, kk); this.lookX = lerp(this.lookX, lx, kk);
    const s = this.state, as = this._as;
    let atk = null;
    if (s.atk) { s.atk.t += dt; const p = s.atk.t / s.atk.dur; if (p > 1) s.atk = null; else { const a = this._atk; a.kind = s.atk.kind; a.p = p; a.combo = s.atk.combo || 0; atk = a; } }
    as.t = this.t; as.walk = this.walkAmt; as.phase = this.walkPh; as.atk = atk; as.roll = -1; as.look = this.lookX + (s.lookAdd || 0); as.lookY = this.lookY;
    animate(this.rig, as);
    if (s.flags && this.def.kind === 'humanoid') cutPoseExtra(this.rig, s.flags, this.t, this.walkAmt);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.5);
    const sc = this.scale;
    if (this.aura && this.alpha > 0.05 && rnd() < this.auraRate) FX.add({ x: this.x + rnd.range(-0.5, 0.5) * sc, y: this.y + this.hover + rnd.range(0, this.height * sc), z: this.z + rnd.range(-0.5, 0.5) * sc, vy: 1, life: 0.8, size: 0.15, col: this.aura, shape: 1 });
    // Licht im Update eintragen (der Run leert dynLights vor den Updates)
    const L = this.light || (this.aura ? this.aura : null);
    if (L && G.run && G.run.dynLights && this.alpha > 0.05) {
      const l = this._lt, r = this.light ? (this.light[3] || 5) : 5;
      l[0] = this.x; l[1] = this.y + this.hover + 1.4 * sc; l[2] = this.z; l[3] = r * sc; l[4] = L[0] * 1.5 * this.alpha; l[5] = L[1] * 1.5 * this.alpha; l[6] = L[2] * 1.5 * this.alpha;
      G.run.dynLights.push(l);
    }
  }
  walkTo(x, z, speed = 3) { return new Promise((res) => { this.walk = { x, z, speed, res }; }); }
  runTo(x, z) { return this.walkTo(x, z, 6.5); }
  // Gleiten (ohne Laufanimation, z. B. Schweben, Zurückgeschleudert werden). y = null → Bodenhöhe
  glideTo(x, y, z, dur = 1, ease = 'inOut', arc = 0) { return new Promise((res) => { this.glide = { x0: this.x, y0: this.y, z0: this.z, x1: x, y1: y, z1: z, t: 0, dur: Math.max(0.01, dur), ease: cutEase(ease), arc, res }; }); }
  fadeTo(a, dur = 1) { return new Promise((res) => { this.fadeA = { a0: this.alpha, a1: a, t: 0, dur: Math.max(0.01, dur), res }; }); }
  scaleTo(s, dur = 1, ease = 'inOut') { return new Promise((res) => { this.grow = { s0: this.scale, s1: s, t: 0, dur: Math.max(0.01, dur), ease: cutEase(ease), res }; }); }
  face(x, z) { if (x && typeof x === 'object') { z = x.z; x = x.x; } this.turnTo = Math.atan2(x - this.x, z - this.z); }
  faceNow(x, z) { if (x && typeof x === 'object') { z = x.z; x = x.x; } this.yaw = Math.atan2(x - this.x, z - this.z); this.turnTo = this.yaw; }
  lookAt(x, y, z) { if (x && typeof x === 'object') { this.lookE = x; this.lookT = null; } else if (x === null || x === undefined) { this.lookE = null; this.lookT = null; } else { this.lookT = [x, y, z]; this.lookE = null; } }
  // Haltung setzen (Flags der Animation: sit, kneel, cheer, wave, point, cast, hurt, dead, air, aim …); null = zurücksetzen
  pose(flags, dur = 0) {
    const as = this._as;
    for (const k of this._fk) delete as[k];
    this._fk.length = 0;
    this.state.flags = flags || null;
    if (flags) for (const k in flags) { as[k] = flags[k]; this._fk.push(k); }
    this.poseT = dur;
  }
  act(kind, dur = 0.6) { this.state.atk = { kind, t: 0, dur }; }
  finishAll() {
    if (this.walk) { this.x = this.walk.x; this.z = this.walk.z; const r = this.walk.res; this.walk = null; r(); }
    if (this.glide) { const g = this.glide; this.x = g.x1; this.z = g.z1; if (g.y1 !== null) this.y = g.y1; this.glide = null; g.res(); }
    if (this.fadeA) { this.alpha = this.fadeA.a1; const r = this.fadeA.res; this.fadeA = null; r(); }
    if (this.grow) { this.scale = this.grow.s1; const r = this.grow.res; this.grow = null; r(); }
  }
  draw(R) {
    if (this.hidden || this.alpha <= 0.01) return;
    const yo = this.hover + (this.bob ? Math.sin(this.t * 2.1) * this.bob : 0);
    const o = this._dopt; o.alpha = this.alpha; o.emBoost = this.emBoost; o.flash = this.flash; o.tint = this.tint;
    drawRig(R, this.rig, this.rootMatrix(_rootM, yo), o);
    if (this.shadow && G.run) {
      const gy = (this.fly || this.hover > 0.05) ? G.run.world.groundAt(this.x, this.z, this.y + 0.5) : this.y;
      if (gy > -15) R.pushDecal(this.x, gy + 0.03, this.z, 0.55 * this.scale * (this.def.sc ? Math.min(2.4, Math.max(1, this.def.sc * 0.8)) : 1), 0, 0, 0, 0, 0.45 * Math.min(1, this.alpha) / (1 + Math.max(0, this.y + yo - gy) * 0.3));
    }
  }
}

// Zusätzliche Kino-Haltungen für Humanoide (nach der Grundanimation). Werte true oder 0..1 (Stärke):
// bow (Verbeugung), talk (Gesten beim Sprechen), armsCross, raise (rechter Arm hoch), reach (beide Arme vor), pray, float (Schweben),
// headDown, lookUp, shield (Arme vors Gesicht), offer (Hände geöffnet), armsOut (weit ausgebreitet), stagger (taumeln), slump (erschöpft)
function cutPoseExtra(rig, f, t, walk) {
  const v = (n) => (f[n] === true ? 1 : +f[n] || 0);
  let k;
  if ((k = v('bow'))) { addRot(rig, 'torso', 0.55 * k, 0, 0); addRot(rig, 'head', 0.35 * k, 0, 0); addRot(rig, 'armL', 0.25 * k, 0, 0); addRot(rig, 'armR', 0.25 * k, 0, 0); }
  if ((k = v('talk')) && walk < 0.3) {
    const a = Math.sin(t * 3.1) * 0.5 + 0.5, b = Math.sin(t * 2.3 + 1.3) * 0.5 + 0.5;
    setRot(rig, 'armR', -0.35 - 0.45 * k * a, 0.25 * k * (b - 0.5), 0.12); setRot(rig, 'armL', -0.15 - 0.3 * k * b, 0, -0.1);
    addRot(rig, 'head', 0.06 * Math.sin(t * 4.3) * k, 0.1 * Math.sin(t * 1.7) * k, 0);
  }
  if ((k = v('armsCross'))) { setRot(rig, 'armL', -1.15 * k, 0, 0.95 * k); setRot(rig, 'armR', -1.05 * k, 0, -0.95 * k); }
  if ((k = v('raise'))) { setRot(rig, 'armR', -2.95 * k, 0, 0.12 * k); addRot(rig, 'head', -0.25 * k, 0, 0); addRot(rig, 'torso', -0.08 * k, 0, 0); }
  if ((k = v('reach'))) { setRot(rig, 'armL', -1.5 * k, 0, 0.18 * k); setRot(rig, 'armR', -1.5 * k, 0, -0.18 * k); addRot(rig, 'torso', 0.08 * k, 0, 0); }
  if ((k = v('pray'))) { setRot(rig, 'armL', -1.25 * k, 0, 0.62 * k); setRot(rig, 'armR', -1.25 * k, 0, -0.62 * k); addRot(rig, 'head', 0.38 * k, 0, 0); }
  if ((k = v('float'))) {
    const s = Math.sin(t * 1.9);
    setRot(rig, 'legL', 0.22 * k + s * 0.05, 0, -0.08 * k); setRot(rig, 'legR', 0.38 * k - s * 0.05, 0, 0.08 * k);
    addRot(rig, 'armL', 0, 0, -0.45 * k - s * 0.06); addRot(rig, 'armR', 0, 0, 0.45 * k + s * 0.06);
  }
  if ((k = v('headDown'))) addRot(rig, 'head', 0.48 * k, 0, 0);
  if ((k = v('lookUp'))) addRot(rig, 'head', -0.6 * k, 0, 0);
  if ((k = v('shield'))) { setRot(rig, 'armL', -2.05 * k, 0, 0.62 * k); setRot(rig, 'armR', -1.75 * k, 0, -0.5 * k); addRot(rig, 'torso', -0.18 * k, 0, 0); addRot(rig, 'head', 0.25 * k, 0, 0); }
  if ((k = v('offer'))) { setRot(rig, 'armL', -1.25 * k, 0, -0.08 * k); setRot(rig, 'armR', -1.25 * k, 0, 0.08 * k); addRot(rig, 'head', 0.22 * k, 0, 0); }
  if ((k = v('armsOut'))) { const s = Math.sin(t * 2) * 0.05; setRot(rig, 'armL', -0.35 * k, 0, -1.25 * k - s); setRot(rig, 'armR', -0.35 * k, 0, 1.25 * k + s); addRot(rig, 'head', -0.2 * k, 0, 0); }
  if ((k = v('stagger'))) { addRot(rig, 'torso', -0.28 * k, 0, 0.08 * k); addRot(rig, 'head', -0.22 * k, 0, 0); }
  if ((k = v('slump'))) { addRot(rig, 'torso', 0.35 * k, 0, 0); addRot(rig, 'head', 0.4 * k, 0, 0); setRot(rig, 'armL', 0.1 * k, 0, -0.05); setRot(rig, 'armR', 0.15 * k, 0, 0.05); }
}

// ---------- Requisiten (bewegliche Modelle in Szenen) ----------
// o: {x,y,z, ry, rx, rz, scale (Zahl|[x,y,z]), tint [r,g,b], em, alpha, spin (rad/s), bob, light [r,g,b,radius,yOff], h (Höhe für Sichtprüfung), update(p, dt)}
class CineProp extends Entity {
  constructor(mesh, o = {}) {
    super({ x: o.x || 0, y: o.y || 0, z: o.z || 0, team: TEAM.NEUTRAL, hp: 9999, radius: 0.3, height: o.h || 2 });
    this.mesh = mesh; this.ry = o.ry || 0; this.rx = o.rx || 0; this.rz = o.rz || 0; this.sc = o.scale ?? 1;
    this.tint = o.tint || [1, 1, 1]; this.em = o.em || 0; this.alpha = o.alpha ?? 1; this.spin = o.spin || 0; this.bob = o.bob || 0; this.bobF = o.bobF || 1.6;
    this.light = o.light || null; this.onUpdate = o.update || null; this.isProp = true; this.solid = false; this.flash = 0; this.shadow = o.shadow || 0;
    this.glide = null; this.fadeA = null; this.grow = null; this._lt = [0, 0, 0, 0, 0, 0, 0]; this.hidden = false; this.trail = o.trail || null;
  }
  get scaleN() { return Array.isArray(this.sc) ? this.sc[1] : this.sc; }
  update(dt) {
    dt *= CUTSCENE.ffMul;
    this.t += dt; this.ry += this.spin * dt;
    const gl = this.glide;
    if (gl) {
      gl.t += dt; const k = gl.ease(clamp(gl.t / gl.dur, 0, 1));
      this.x = lerp(gl.x0, gl.x1, k); this.y = lerp(gl.y0, gl.y1, k) + (gl.arc ? Math.sin(k * Math.PI) * gl.arc : 0); this.z = lerp(gl.z0, gl.z1, k);
      if (gl.t >= gl.dur) { this.glide = null; gl.res(); }
    }
    if (this.fadeA) { const f = this.fadeA; f.t += dt; this.alpha = lerp(f.a0, f.a1, clamp(f.t / f.dur, 0, 1)); if (f.t >= f.dur) { this.fadeA = null; f.res(); } }
    if (this.grow) { const g = this.grow; g.t += dt; const k = g.ease(clamp(g.t / g.dur, 0, 1)); this.sc = Array.isArray(g.s1) ? [lerp(g.s0[0], g.s1[0], k), lerp(g.s0[1], g.s1[1], k), lerp(g.s0[2], g.s1[2], k)] : lerp(g.s0, g.s1, k); if (g.t >= g.dur) { this.grow = null; g.res(); } }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2);
    if (this.onUpdate) this.onUpdate(this, dt);
    if (this.trail && this.alpha > 0.1 && !this.hidden && rnd() < (this.trail.rate || 0.8)) FX.add({ x: this.x + rnd.range(-0.1, 0.1), y: this.y + rnd.range(-0.1, 0.1), z: this.z + rnd.range(-0.1, 0.1), life: this.trail.life || 0.5, size: this.trail.size || 0.25, size2: 0.02, col: this.trail.col || [1, 0.5, 1], col2: this.trail.col2, shape: 1, drag: 2 });
    if (this.light && !this.hidden && this.alpha > 0.05 && G.run && G.run.dynLights) {
      const l = this._lt, L = this.light, s = this.scaleN;
      l[0] = this.x; l[1] = this.y + (L[4] || 0.5) * s; l[2] = this.z; l[3] = (L[3] || 6) * Math.max(0.3, s); l[4] = L[0] * this.alpha; l[5] = L[1] * this.alpha; l[6] = L[2] * this.alpha;
      G.run.dynLights.push(l);
    }
  }
  glideTo(x, y, z, dur = 1, ease = 'inOut', arc = 0) { return new Promise((res) => { this.glide = { x0: this.x, y0: this.y, z0: this.z, x1: x, y1: y, z1: z, t: 0, dur: Math.max(0.01, dur), ease: cutEase(ease), arc, res }; }); }
  fadeTo(a, dur = 1) { return new Promise((res) => { this.fadeA = { a0: this.alpha, a1: a, t: 0, dur: Math.max(0.01, dur), res }; }); }
  scaleTo(s, dur = 1, ease = 'inOut') { return new Promise((res) => { const s0 = Array.isArray(s) && !Array.isArray(this.sc) ? [this.sc, this.sc, this.sc] : this.sc; this.grow = { s0, s1: s, t: 0, dur: Math.max(0.01, dur), ease: cutEase(ease), res }; }); }
  finishAll() {
    if (this.glide) { const g = this.glide; this.x = g.x1; this.y = g.y1; this.z = g.z1; this.glide = null; g.res(); }
    if (this.fadeA) { this.alpha = this.fadeA.a1; const r = this.fadeA.res; this.fadeA = null; r(); }
    if (this.grow) { this.sc = this.grow.s1; const r = this.grow.res; this.grow = null; r(); }
  }
  draw(R) {
    if (this.hidden || this.alpha <= 0.01) return;
    const y = this.y + (this.bob ? Math.sin(this.t * this.bobF) * this.bob : 0), t = this.tint;
    const ids = Array.isArray(this.mesh) ? this.mesh : null;
    if (ids) { for (const id of ids) R.pushMeshAt(id, this.x, y, this.z, this.ry, this.sc, t[0], t[1], t[2], this.em, this.flash, this.alpha, this.rx, this.rz); }
    else R.pushMeshAt(this.mesh, this.x, y, this.z, this.ry, this.sc, t[0], t[1], t[2], this.em, this.flash, this.alpha, this.rx, this.rz);
    if (this.shadow && G.run) { const gy = G.run.world.groundAt(this.x, this.z, this.y + 1); if (gy > -15) R.pushDecal(this.x, gy + 0.03, this.z, this.shadow * this.scaleN, 0, 0, 0, 0, 0.4 * this.alpha); }
  }
}

// ---------- Bühne: eine kleine eigene Welt für eine Szene ----------
// Baut Gelände aus Blöcken + Modell-Deko (Dresser), eigene Umgebung (Licht, Nebel, Himmel), eigene Entitäten.
// Wird von C.stage() aktiviert (G.run wird getauscht) und beim Ende der Szene vollständig zurückgebaut.
class CineStage {
  constructor(o = {}) {
    const W = o.W || 64, H = o.H || 40, D = o.D || 64;
    const bio = BIOMES[o.biome] || BIOMES.auen;
    this.kind = 'stage'; this.isStage = true; this.bio = bio; this.title = o.name || '';
    this.spec = { id: 'stage_' + (o.id || 'szene'), name: o.name || '', seed: o.seed || 7, chapter: 0, biome: bio.id };
    const pal = Object.assign({}, bio.pal || {}, o.pal || {});
    this.world = new VoxelWorld(W, H, D, pal); this.world.seed = o.seed || 7;
    this.env = JSON.parse(JSON.stringify(Object.assign({}, bio.env, o.env || {}))); this.env.sunDir = V3.norm(this.env.sunDir);
    this.envTint = (o.tint || bio.tint || [1, 1, 1]).slice();
    this.entities = []; this.dynLights = []; this.staticLights = []; this.fires = []; this.props = []; this.pickups = []; this.allies = [];
    this.projectiles = []; this.zones = []; this.telegraphs = []; this.waves = []; this.beams = []; this.stuck = []; this.domes = [];
    this.emitters = []; this.L = null; this.time = 0; this.texSeed = o.seed || 7; this.revives = 0; this.threat = 1; this.done = new Set();
    this.objDef = { name: this.title, lines: () => [], portalOpen: () => true };
    this.stats = { kills: 0, elites: 0, chests: 0, deaths: 0, potions: 0, artifacts: 0, gold: 0, items: [], lore: 0, secrets: 0, xp: 0 };
    this.dresser = null;
  }
  // ---- Aufbau ----
  set(x, y, z, b) { this.world.set(x, y, z, b); }
  fill(x0, y0, z0, x1, y1, z1, b) { this.world.fill(x0, y0, z0, x1, y1, z1, b); }
  // Geländehöhe je Spalte: fn(x, z) → Höhe oder {h, top, mid, deep}. Standard: Gras auf Erde auf Stein
  terrain(fn, o = {}) {
    const w = this.world;
    for (let z = 0; z < w.D; z++) for (let x = 0; x < w.W; x++) {
      const r = fn(x, z); if (r === null || r === undefined) continue;
      const h = Math.min(w.H - 2, Math.max(0, Math.round(typeof r === 'number' ? r : r.h)));
      const top = (r && r.top) || o.top || B.GRASS, mid = (r && r.mid) || o.mid || B.DIRT, deep = (r && r.deep) || o.deep || B.STONE;
      for (let y = 0; y < h; y++) w.data[(y * w.D + z) * w.W + x] = y === h - 1 ? top : y >= h - 4 ? mid : deep;
    }
    for (const c of w.chunks) c.dirty = true; w.waterDirty = true;
  }
  top(x, z) { return this.world.columnTop(Math.floor(x), Math.floor(z)); }
  groundAt(x, z) { return this.world.groundAt(x, z, this.world.H); }
  // Modell-Deko (35_dress.js): fn(D) – nach dem Gelände aufrufen
  dress(fn) {
    const D = this.dresser || (this.dresser = new Dresser(this, { seed: 3 }));
    try { fn(D); } catch (e) { console.error('Bühnen-Deko: ' + (e && e.message)); }
    return D;
  }
  light(x, y, z, r, cr, cg, cb) { const l = [x, y, z, r, cr, cg, cb]; this.staticLights.push(l); return l; }
  fire(x, y, z, o = {}) { this.fires.push([x, y, z, o.size || 1, o.col || null]); }
  // Requisit (beweglich) direkt auf die Bühne
  prop(mesh, o = {}) { const p = new CineProp(mesh, o); if (o.y === undefined) p.y = this.groundAt(p.x, p.z); this.entities.push(p); return p; }
  // Pro-Bild-Effekte (Partikel, Licht): fn(stage, dt)
  emit(fn) { this.emitters.push(fn); return fn; }
  finalize() {
    if (this.dresser) { this.dresser.finish(); this.dresser = null; }
    this.world.remesh(G.R);
  }
  // ---- Laufzeit (Schnittstelle wie Run) ----
  update(dt) {
    this.time += dt;
    this.dynLights.length = 0;
    for (const e of this.entities) e.update(dt);
    if (this.entities.some((e) => e.remove)) this.entities = this.entities.filter((e) => !e.remove);
    for (const f of this.emitters) f(this, dt);
    const c = G.cam ? G.cam.target : null;
    for (const f of this.fires) {
      if (c && Math.hypot(f[0] - c[0], f[2] - c[2]) > 45) continue;
      const s = f[3];
      if (rnd() < 0.6) FX.add({ x: f[0] + rnd.range(-0.2, 0.2) * s, y: f[1], z: f[2] + rnd.range(-0.2, 0.2) * s, vy: 1.8 * s, life: 0.6, size: 0.24 * s, size2: 0.03, col: f[4] || [1, 0.75, 0.3], col2: [1, 0.25, 0.05] });
      if (rnd() < 0.08) FX.add({ x: f[0], y: f[1] + 0.6 * s, z: f[2], vx: rnd.range(-0.3, 0.3), vy: 2.5, vz: rnd.range(-0.3, 0.3), life: 1.6, size: 0.05, col: [1, 0.6, 0.2], shape: 0, drag: 0.5 });
    }
  }
  draw(R) {
    for (const l of this.staticLights) R.addLight(l[0], l[1], l[2], l[3], l[4], l[5], l[6]);
    for (const l of this.dynLights) R.addLight(l[0], l[1], l[2], l[3], l[4], l[5], l[6]);
    UI.beginLabels();
    for (const e of this.entities) {
      if (G.cam && !G.cam.sphereVisible(e.x, e.y + e.height / 2, e.z, Math.max(e.height * (e.scaleN || e.scale || 1), 2))) continue;
      e.draw(R);
    }
    UI.endLabels();
  }
  // Kompatibilität mit Code, der einen Run erwartet
  endRoom() { return { x: this.world.W / 2, z: this.world.D / 2, h: 0, r: 8, id: 0, kind: 'end' }; }
  questLines() { return []; } questMarkers() { return []; } isExplored() { return true; }
  markDone() { } addGold() { } addShards() { } addXP() { } dropLoot() { } objectiveEvent() { } portalOpen() { return true; }
  dispose() { if (this.world && G.R) this.world.dispose(G.R); }
}

// ---------- Oberfläche der Zwischensequenzen (eigene DOM-Ebene #cut) ----------
const CUT_TYPE_SPEED = 46; // Zeichen pro Sekunde (Schreibmaschine)
const CUTUI = {
  root: null, ty: null, credits: null, skipVis: 0,
  init() {
    if (this.root && document.contains(this.root)) return;
    const ui = document.getElementById('ui'); if (!ui) return;
    const r = this.root = document.createElement('div'); r.id = 'cut';
    r.innerHTML = `
      <div class="cut-grade"></div>
      <div class="cut-black"></div>
      <div class="cut-bars"><div class="cb t"></div><div class="cb b"></div></div>
      <div class="cut-narr"><div class="nt"></div></div>
      <div class="cut-title"><div class="emb"><span></span></div><div class="k"><span></span></div><div class="n"></div><div class="s"></div><div class="o"></div></div>
      <div class="cut-boss"><div class="band"></div><div class="bt"></div><div class="bn"></div><div class="bs"></div></div>
      <div class="cut-epi"><div class="et"></div></div>
      <div class="cut-logo"><div class="lg"></div><div class="ls">DIE SPLITTER VON ALDENMARK</div></div>
      <div class="cut-cred"><div class="roll"></div></div>
      <div class="cut-dlg"><div class="pf"><img alt=""><i></i></div><div class="bx"><div class="np"><b></b><span></span></div><div class="tx"><span class="v"></span><span class="h"></span></div><div class="nx"></div></div></div>
      <div class="cut-flash"></div>
      <div class="cut-skip"><svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15"></circle><circle class="fg" cx="18" cy="18" r="15"></circle></svg><span><b>Halten</b> überspringen<i> · <b>Tippen</b> weiter</i></span></div>`;
    ui.insertBefore(r, document.getElementById('screens') || null);
    const q = (s) => r.querySelector(s);
    this.e = {
      black: q('.cut-black'), grade: q('.cut-grade'), flash: q('.cut-flash'), narr: q('.cut-narr'), narrT: q('.cut-narr .nt'),
      title: q('.cut-title'), tEmb: q('.cut-title .emb span'), tK: q('.cut-title .k span'), tN: q('.cut-title .n'), tS: q('.cut-title .s'), tO: q('.cut-title .o'),
      boss: q('.cut-boss'), bT: q('.cut-boss .bt'), bN: q('.cut-boss .bn'), bS: q('.cut-boss .bs'),
      epi: q('.cut-epi'), epiT: q('.cut-epi .et'), logo: q('.cut-logo'), logoC: q('.cut-logo .lg'), cred: q('.cut-cred'), roll: q('.cut-cred .roll'),
      dlg: q('.cut-dlg'), pImg: q('.cut-dlg .pf img'), pf: q('.cut-dlg .pf'), npN: q('.cut-dlg .np b'), npT: q('.cut-dlg .np span'), txV: q('.cut-dlg .tx .v'), txH: q('.cut-dlg .tx .h'), nx: q('.cut-dlg .nx'),
      skip: q('.cut-skip'), ring: q('.cut-skip .fg'),
    };
  },
  on(el, v) { if (el) el.classList.toggle('on', !!v); },
  setActive(v) { if (this.root) this.root.classList.toggle('active', !!v); },
  // Letterbox (Höhe in vh, animiert)
  bars(on, h = 11.5) { if (!this.root) return; this.root.style.setProperty('--lb', on ? h + 'vh' : '0vh'); this.root.classList.toggle('lbon', !!on); },
  _anim(el, a, dur, color) {
    return new Promise((res) => {
      if (!el) { res(); return; }
      if (color) el.style.background = color;
      el.style.transition = dur > 0 ? `opacity ${dur}s ease` : 'none'; el.style.opacity = a;
      if (dur <= 0) res(); else setTimeout(res, dur * 1000 + 20);
    });
  },
  black(a, dur = 0.6) { return this._anim(this.e && this.e.black, a, dur); },
  tint(color, a, dur = 0.5) { return this._anim(this.e && this.e.flash, a, dur, color); },
  flash(color = '#ffffff', a = 0.9, dur = 0.6) { const el = this.e && this.e.flash; if (!el) return; el.style.background = color; el.style.transition = 'none'; el.style.opacity = a; void el.offsetWidth; el.style.transition = `opacity ${dur}s cubic-bezier(.2,.7,.3,1)`; el.style.opacity = 0; },
  grade(v) { if (this.e) this.e.grade.style.opacity = v; },
  // Erzähltext: Wörter blenden nacheinander ein
  narr(text, o = {}) {
    const E = this.e; if (!E) return;
    if (!text) { E.narr.classList.remove('on'); return; }
    let i = 0; const words = String(text).split(/\s+/);
    E.narrT.innerHTML = words.map((w) => `<span style="animation-delay:${(i++ * 0.06).toFixed(2)}s">${w}</span>`).join(' ');
    E.narr.classList.toggle('big', !!o.big); E.narr.classList.toggle('top', !!o.top);
    E.narr.classList.remove('on'); void E.narr.offsetWidth; E.narr.classList.add('on');
  },
  // Titelkarte; o: {variant:'level'|'prolog'|'chapter', emblem:'III', obj:'Ziel …', col:'#..'}
  title(k, n, s, o = {}) {
    const E = this.e; if (!E) return;
    if (!n) { E.title.classList.remove('on'); return; }
    E.tK.textContent = k || ''; E.tN.textContent = n; E.tS.textContent = s || ''; E.tO.textContent = o.obj || ''; E.tEmb.textContent = o.emblem || '';
    E.title.className = 'cut-title' + (o.variant ? ' v-' + o.variant : '') + (o.emblem ? ' hasemb' : '') + (k ? '' : ' nok') + (o.obj ? ' hasobj' : '');
    if (o.col) E.title.style.setProperty('--tc', o.col); else E.title.style.removeProperty('--tc');
    void E.title.offsetWidth; E.title.classList.add('on');
  },
  boss(name, title, col, sub) {
    const E = this.e; if (!E) return;
    if (!name) { E.boss.classList.remove('on'); return; }
    E.bT.textContent = title || ''; E.bN.textContent = name; E.bS.textContent = sub || '';
    E.boss.style.setProperty('--bc', col || '#ff5a5a');
    E.boss.classList.remove('on'); void E.boss.offsetWidth; E.boss.classList.add('on');
  },
  epi(text) {
    const E = this.e; if (!E) return;
    if (!text) { E.epi.classList.remove('on'); return; }
    E.epiT.textContent = text; E.epi.classList.remove('on'); void E.epi.offsetWidth; E.epi.classList.add('on');
  },
  logo(on, sub) {
    const E = this.e; if (!E) return;
    if (on && !E.logoC.firstChild && typeof drawPixelLogo === 'function') { try { const c = drawPixelLogo('HTML DUNGEONS', 7); E.logoC.appendChild(c); } catch (e) { E.logoC.textContent = 'HTML DUNGEONS'; } }
    if (sub) E.logo.querySelector('.ls').textContent = sub;
    E.logo.classList.toggle('on', !!on);
  },
  // Dialog mit Porträt (sp = aufgelöster Sprecher)
  dialog(sp, text) {
    const E = this.e; if (!E) return;
    if (!sp) { E.dlg.classList.remove('on'); this.ty = null; return; }
    const url = cutPortrait(sp);
    if (url) { if (E.pImg._u !== url) { E.pImg.src = url; E.pImg._u = url; } E.dlg.classList.remove('noport'); } else E.dlg.classList.add('noport');
    E.npN.textContent = sp.name || ''; E.npT.textContent = sp.title || '';
    E.dlg.style.setProperty('--sc', sp.col || '#c8a050');
    E.dlg.classList.toggle('left', sp.side !== 'right'); E.dlg.classList.toggle('right', sp.side === 'right');
    E.txV.textContent = ''; E.txH.textContent = text; E.nx.classList.remove('on');
    const was = E.dlg.classList.contains('on');
    if (!was) { void E.dlg.offsetWidth; E.dlg.classList.add('on'); } else { E.dlg.classList.remove('pop'); void E.dlg.offsetWidth; E.dlg.classList.add('pop'); }
    this.ty = { full: text, n: 0, shown: 0, voice: sp.voice || 1, blip: 0 };
  },
  typing() { return !!(this.ty && this.ty.shown < this.ty.full.length); },
  finishTyping() { if (!this.ty) return; this.ty.n = this.ty.full.length; this.tick(0); },
  tick(dt) {
    const T = this.ty, E = this.e; if (!T || !E) return;
    if (T.shown < T.full.length) {
      T.n += dt * CUT_TYPE_SPEED * (/[.,!?…–]/.test(T.full[T.shown] || '') ? 0.35 : 1);
      const k = Math.min(T.full.length, Math.floor(T.n));
      if (k !== T.shown) {
        T.shown = k; E.txV.textContent = T.full.slice(0, k); E.txH.textContent = T.full.slice(k);
        if ((T.blip = (T.blip + 1) % 3) === 0 && /\w/.test(T.full[k - 1] || '')) cutVoice(T.voice);
        if (k >= T.full.length) E.nx.classList.add('on');
      }
    }
  },
  credits(html, build) {
    const E = this.e; if (!E) return;
    if (!html) { E.cred.classList.remove('on'); this.crd = null; return; }
    E.roll.innerHTML = html; E.roll.style.transform = 'translate3d(0,0,0)';
    if (build) { try { build(E.roll); } catch (e) { console.warn('Abspann: ' + e.message); } }
    E.cred.classList.add('on');
    this.crd = { y: 0, h: E.roll.scrollHeight, vh: E.cred.clientHeight || window.innerHeight };
  },
  creditsY(y) { if (this.e) this.e.roll.style.transform = `translate3d(0,${(-y).toFixed(1)}px,0)`; },
  skip(p, show, dialog) {
    const E = this.e; if (!E) return;
    E.skip.classList.toggle('on', !!show); E.skip.classList.toggle('dlg', !!dialog);
    E.ring.style.strokeDashoffset = String(94.25 * (1 - clamp(p, 0, 1)));
  },
  clearAll() {
    const E = this.e; if (!E) return;
    for (const k of ['narr', 'title', 'boss', 'epi', 'logo', 'cred', 'dlg', 'skip']) E[k].classList.remove('on');
    this.ty = null; this.crd = null; this.bars(false);
    E.black.style.transition = 'none'; E.black.style.opacity = 0; E.flash.style.transition = 'none'; E.flash.style.opacity = 0; E.grade.style.opacity = '';
    this.setActive(false);
  },
};

// ---------- Sprecher & Porträts ----------
// CUT_SPEAKERS[name] = { look:{skin,hair,longHair,beard,eyes,eyeEm,hat,hatCol,hood,robe,shirt,crown…}, col:'#…' (Farbe des Namensschilds), title, voice (Tonhöhe), side:'left'|'right', style }
const CUT_SPEAKERS = {};
function cutSpeaker(name, def) { CUT_SPEAKERS[name] = def; return def; }
const HERO_FEMALE = { liora: 1, mira: 1, tamsin: 1, nia: 1 };
function cutHero() { const id = (G.profile && G.profile.hero) || (G.player && G.player.hero && G.player.hero.id) || 'liora'; return HEROES.find((h) => h.id === id) || HEROES[0]; }
// Platzhalter in Texten: {name} = Heldenname, {Held} = Held/Heldin, {held} = held/heldin
function cutFmt(text) {
  if (!text || text.indexOf('{') < 0) return text;
  const h = cutHero(), f = !!HERO_FEMALE[h.id];
  return text.replace(/\{name\}/g, h.name).replace(/\{Held\}/g, f ? 'Heldin' : 'Held').replace(/\{held\}/g, f ? 'heldin' : 'held').replace(/\{ein\}/g, f ? 'eine' : 'ein').replace(/\{Ein\}/g, f ? 'Eine' : 'Ein')
    .replace(/\{den\}/g, f ? 'die' : 'den').replace(/\{der\}/g, f ? 'die' : 'der').replace(/\{Hüter\}/g, f ? 'Hüterin' : 'Hüter').replace(/\{sie\}/g, f ? 'sie' : 'er').replace(/\{ihr\}/g, f ? 'ihr' : 'ihm');
}
function cutResolveSpeaker(who) {
  if (who && typeof who === 'object') return who;
  if (!who || who === 'Erzähler' || who === 'Erzählerin') return { narr: true };
  const name = cutFmt(who);
  if (CUT_SPEAKERS[name]) return Object.assign({ name }, CUT_SPEAKERS[name]);
  const h = cutHero();
  if (name === h.name || who === '{name}') return { name: h.name, title: h.desc, look: h, col: '#5fb8e8', voice: HERO_FEMALE[h.id] ? 1.18 : 0.92, side: 'right', hero: true };
  const run = G.run;
  if (run && run.npcs) for (const k in run.npcs) { const n = run.npcs[k]; if (n && n.name === name) return { name, title: n.title || '', look: n.look, col: '#c8a050' }; }
  return { name, col: '#b0a080' };
}
// Porträt (Canvas → Datenbild), zwischengespeichert je Aussehen
const _cutPortraits = {};
function cutPortrait(sp) {
  if (!sp || sp.noPortrait) return null;
  const key = JSON.stringify([sp.style || '', sp.look || null, sp.col || '', sp.name || '']);
  if (_cutPortraits[key]) return _cutPortraits[key];
  let url = null;
  try { url = paintCutPortrait(sp); } catch (e) { console.warn('Porträt: ' + e.message); }
  _cutPortraits[key] = url; return url;
}
function paintCutPortrait(sp) {
  const S = 160, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), L = sp.look || {}, col = hexRGB(sp.col || '#c8a050');
  const css = (h, f = 1, a = 1) => { const v = hexRGB(h); return `rgba(${Math.round(clamp(v[0] * f, 0, 1) * 255)},${Math.round(clamp(v[1] * f, 0, 1) * 255)},${Math.round(clamp(v[2] * f, 0, 1) * 255)},${a})`; };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // Hintergrund: Farbverlauf in Sprecherfarbe, Lichtstrahlen, Funken
  const bg = g.createRadialGradient(S * 0.5, S * 0.42, 8, S * 0.5, S * 0.5, S * 0.75);
  bg.addColorStop(0, `rgb(${Math.round(col[0] * 200 + 40)},${Math.round(col[1] * 200 + 40)},${Math.round(col[2] * 200 + 40)})`);
  bg.addColorStop(0.55, `rgb(${Math.round(col[0] * 90 + 18)},${Math.round(col[1] * 90 + 16)},${Math.round(col[2] * 90 + 22)})`);
  bg.addColorStop(1, '#0d0a10'); g.fillStyle = bg; g.fillRect(0, 0, S, S);
  g.save(); g.globalAlpha = 0.12; g.fillStyle = '#ffffff';
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2; g.beginPath(); g.moveTo(S * 0.5, S * 0.4); g.lineTo(S * 0.5 + Math.cos(a - 0.09) * S, S * 0.4 + Math.sin(a - 0.09) * S); g.lineTo(S * 0.5 + Math.cos(a + 0.09) * S, S * 0.4 + Math.sin(a + 0.09) * S); g.closePath(); g.fill(); }
  g.restore();
  if (sp.style === 'narr') { // Erzähler: aufgeschlagenes Buch mit Leuchten
    g.fillStyle = '#e8dcc0'; g.beginPath(); g.moveTo(30, 110); g.quadraticCurveTo(55, 92, 80, 104); g.lineTo(80, 64); g.quadraticCurveTo(55, 52, 30, 70); g.fill();
    g.beginPath(); g.moveTo(130, 110); g.quadraticCurveTo(105, 92, 80, 104); g.lineTo(80, 64); g.quadraticCurveTo(105, 52, 130, 70); g.fill();
    g.strokeStyle = '#8a6f4c'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(40, 76 + i * 8); g.lineTo(72, 72 + i * 8); g.moveTo(88, 72 + i * 8); g.lineTo(120, 76 + i * 8); g.stroke(); }
    return c.toDataURL();
  }
  const skin = L.skin || '#e0b090', hair = L.hair || null, eyes = L.eyes || '#20242c';
  const body = L.robe || L.shirt || '#4a6a8a', trim = L.shoulders || L.belt || L.hatCol || sp.col || '#c8a050';
  const cx = S * 0.5;
  // lange Haare hinter dem Kopf
  if (hair && L.longHair) { g.fillStyle = css(hair, 0.85); rr(cx - 46, 46, 92, 92, 26); g.fill(); }
  // Schultern / Oberkörper
  const sg = g.createLinearGradient(0, 112, 0, S); sg.addColorStop(0, css(body, 1.15)); sg.addColorStop(1, css(body, 0.6));
  g.fillStyle = sg; g.beginPath(); g.moveTo(cx - 70, S); g.quadraticCurveTo(cx - 64, 118, cx - 30, 116); g.lineTo(cx + 30, 116); g.quadraticCurveTo(cx + 64, 118, cx + 70, S); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 3; g.stroke();
  // Kragen / Zierborte
  g.fillStyle = css(trim, 1.05); g.beginPath(); g.moveTo(cx - 30, 116); g.lineTo(cx, 138); g.lineTo(cx + 30, 116); g.lineTo(cx + 22, 114); g.lineTo(cx, 130); g.lineTo(cx - 22, 114); g.closePath(); g.fill();
  if (L.shoulders) { g.fillStyle = css(L.shoulders); rr(cx - 70, 122, 34, 22, 10); g.fill(); rr(cx + 36, 122, 34, 22, 10); g.fill(); }
  if (L.glowCore) { const gc = g.createRadialGradient(cx, 146, 1, cx, 146, 14); gc.addColorStop(0, '#ffffff'); gc.addColorStop(0.4, css(L.glowCore)); gc.addColorStop(1, css(L.glowCore, 1, 0)); g.fillStyle = gc; g.fillRect(cx - 16, 130, 32, 30); }
  // Hals
  g.fillStyle = css(skin, 0.78); g.fillRect(cx - 13, 100, 26, 20);
  // Kapuze (hinten)
  if (L.hood) { g.fillStyle = css(L.hood, 0.9); rr(cx - 50, 20, 100, 104, 34); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.stroke(); }
  // Kopf (abgerundeter Würfel mit Licht von links oben)
  const hx = cx - 38, hy = 28, hw = 76, hh = 78;
  const hg = g.createLinearGradient(hx, hy, hx + hw, hy + hh); hg.addColorStop(0, css(skin, 1.12)); hg.addColorStop(0.6, css(skin, 1)); hg.addColorStop(1, css(skin, 0.78));
  g.fillStyle = hg; rr(hx, hy, hw, hh, 18); g.fill(); g.strokeStyle = 'rgba(20,10,10,0.6)'; g.lineWidth = 3; g.stroke();
  // Wangen
  g.fillStyle = 'rgba(230,110,110,0.22)'; g.beginPath(); g.ellipse(cx - 22, 82, 9, 6, 0, 0, TAU); g.ellipse(cx + 22, 82, 9, 6, 0, 0, TAU); g.fill();
  // Augen
  const glow = (L.eyeEm || 0) > 0.5;
  for (const sx of [-1, 1]) {
    const ex = cx + sx * 16;
    if (glow) { const eg = g.createRadialGradient(ex, 66, 1, ex, 66, 14); eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.3, css(eyes)); eg.addColorStop(1, css(eyes, 1, 0)); g.fillStyle = eg; g.fillRect(ex - 14, 52, 28, 28); }
    g.fillStyle = glow ? '#ffffff' : '#f4f0ea'; rr(ex - 8, 60, 16, 12, 4); g.fill();
    g.fillStyle = glow ? css(eyes, 1.2) : css(eyes); rr(ex - 4 + sx, 61, 9, 11, 3); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(ex - 2 + sx, 62, 3, 3);
    // Brauen
    g.strokeStyle = hair ? css(hair, 0.7) : 'rgba(40,20,20,0.7)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - 9, 55 - (sp.angry ? sx * -2 : 0)); g.lineTo(ex + 8, 54 + (sp.angry ? sx * 3 : 0)); g.stroke();
  }
  // Nase und Mund
  g.fillStyle = css(L.nose || skin, L.nose ? 1 : 0.82); rr(cx - 6, 70, 12, 14, 4); g.fill();
  g.strokeStyle = 'rgba(90,30,30,0.75)'; g.lineWidth = 3; g.beginPath(); if (sp.smile !== false) g.arc(cx, 86, 9, 0.25, Math.PI - 0.25); else { g.moveTo(cx - 8, 92); g.lineTo(cx + 8, 92); } g.stroke();
  // Bart
  if (L.beard) { g.fillStyle = css(L.beard); g.beginPath(); g.moveTo(hx + 6, 80); g.quadraticCurveTo(cx, 128, hx + hw - 6, 80); g.lineTo(hx + hw - 10, 92); g.quadraticCurveTo(cx, 118, hx + 10, 92); g.closePath(); g.fill(); g.fillRect(cx - 14, 84, 28, 6); }
  // Haare
  if (hair && !L.hood) {
    g.fillStyle = css(hair); g.beginPath(); g.moveTo(hx - 4, 64); g.quadraticCurveTo(hx - 2, hy - 10, cx, hy - 8); g.quadraticCurveTo(hx + hw + 2, hy - 10, hx + hw + 4, 64); g.lineTo(hx + hw - 6, 48); g.quadraticCurveTo(cx + 10, 44, cx - 6, 36); g.quadraticCurveTo(cx - 20, 48, hx + 6, 50); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = css(hair, 1.35, 0.7); g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 20, 30); g.quadraticCurveTo(cx - 2, 24, cx + 18, 30); g.stroke();
    if (L.longHair) { g.fillStyle = css(hair, 0.95); rr(hx - 8, 54, 12, 66, 6); g.fill(); rr(hx + hw - 4, 54, 12, 66, 6); g.fill(); }
  }
  if (L.hood) { g.fillStyle = css(L.hood); g.beginPath(); g.moveTo(hx - 10, 110); g.quadraticCurveTo(hx - 12, 16, cx, 14); g.quadraticCurveTo(hx + hw + 12, 16, hx + hw + 10, 110); g.lineTo(hx + hw - 2, 108); g.quadraticCurveTo(hx + hw + 2, 34, cx, 32); g.quadraticCurveTo(hx - 2, 34, hx + 2, 108); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.stroke(); }
  // Kopfbedeckung
  const hat = L.hat, hc = L.hatCol || '#3a2a5a';
  if (hat === 'spitz') { g.fillStyle = css(hc); g.beginPath(); g.ellipse(cx, hy + 4, 62, 12, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(cx - 36, hy + 2); g.quadraticCurveTo(cx - 10, -10, cx + 26, -6); g.quadraticCurveTo(cx + 8, 4, cx + 36, hy + 2); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.stroke(); g.fillStyle = css(trim, 1.2); g.fillRect(cx - 34, hy - 6, 68, 6); }
  else if (hat === 'kappe') { g.fillStyle = css(hc); g.beginPath(); g.moveTo(hx - 2, hy + 18); g.quadraticCurveTo(cx, hy - 22, hx + hw + 2, hy + 18); g.closePath(); g.fill(); g.fillStyle = css(hc, 0.75); g.beginPath(); g.ellipse(cx + 18, hy + 18, 34, 7, 0, 0, TAU); g.fill(); }
  else if (hat === 'krone' || L.crown) {
    const cc = L.crownCol || hc || '#e8b830';
    g.fillStyle = css(cc); g.beginPath(); g.moveTo(hx - 2, hy + 8);
    for (let i = 0; i <= 6; i++) { const x = hx - 2 + i * (hw + 4) / 6; g.lineTo(x, hy + 8 - (i % 2 ? 6 : 24 + (i === 3 ? 10 : 0))); }
    g.lineTo(hx + hw + 2, hy + 8); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.stroke();
    if (L.crownGlow) { g.save(); g.globalCompositeOperation = 'lighter'; const kg = g.createRadialGradient(cx, hy - 8, 2, cx, hy - 8, 46); kg.addColorStop(0, css(L.crownGlow, 1, 0.9)); kg.addColorStop(1, css(L.crownGlow, 1, 0)); g.fillStyle = kg; g.fillRect(cx - 50, hy - 50, 100, 70); g.restore(); }
    g.fillStyle = '#ffffff'; for (const dx of [-24, 0, 24]) { g.beginPath(); g.arc(cx + dx, hy + 1, 3, 0, TAU); g.fill(); }
  }
  // Glanzlicht und Rand-Vignette
  g.fillStyle = 'rgba(255,255,255,0.10)'; rr(hx + 6, hy + 4, 30, 18, 8); g.fill();
  const vg = g.createRadialGradient(cx, cx, S * 0.42, cx, cx, S * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = vg; g.fillRect(0, 0, S, S);
  return c.toDataURL();
}

// ---------- Klang ----------
function cutVoice(pitch = 1) {
  if (!AUDIO.ctx || AUDIO.muted) return;
  const t = AUDIO.now(), f = 300 * pitch * (0.85 + Math.random() * 0.3);
  AUDIO.osc('triangle', f, t, 0.05, 0.022, AUDIO.sfx, { a: 0.004, r: 0.05, lp: 1800 });
}
// Filmische Klangeffekte (synthetisch). CUT_SFX[name](lautstärke)
const CUT_SFX = {
  shatter(v) { const A = AUDIO, t = A.now(); for (let i = 0; i < 16; i++) A.osc('sine', 1600 + Math.random() * 4200, t + Math.random() * 0.3, 0.5, 0.05 * v, null, { a: 0.002, r: 0.25 + Math.random() * 0.7, rev: 0.8 }); A.noise(t, 0.8, 0.7 * v, null, { f: 6000, fTo: 1400, q: 0.7, rev: 0.6 }); A.osc('sine', 95, t, 1.0, 0.7 * v, null, { slide: 32, rev: 0.4 }); },
  boom(v) { const A = AUDIO, t = A.now(); A.osc('sine', 72, t, 1.8, 0.9 * v, null, { slide: 24, rev: 0.6 }); A.noise(t, 2.0, 0.6 * v, null, { type: 'lowpass', f: 900, fTo: 40, a: 0.01, rev: 0.7 }); },
  riser(v, d = 2.6) { const A = AUDIO, t = A.now(); A.noise(t, d, 0.3 * v, null, { f: 250, fTo: 6500, q: 2.2, a: d * 0.9, rev: 0.5 }); A.osc('sawtooth', 110, t, d, 0.05 * v, null, { slide: 520, a: d * 0.85, r: 0.3, lp: 1800, rev: 0.5 }); },
  chime(v) { const A = AUDIO, t = A.now(); [1047, 1319, 1568, 2093, 2637].forEach((f, i) => A.osc('sine', f, t + i * 0.07, 1.4, 0.05 * v, null, { a: 0.004, r: 1.4, rev: 0.9 })); },
  wind(v, d = 5) { const A = AUDIO, t = A.now(); A.noise(t, d, 0.22 * v, null, { f: 380, fTo: 900, q: 0.7, a: d * 0.35, rev: 0.4 }); A.noise(t + 0.4, d, 0.12 * v, null, { f: 1400, fTo: 700, q: 1.2, a: d * 0.4 }); },
  heal(v) { const A = AUDIO, t = A.now(); [220, 277.2, 329.6, 440, 554.4].forEach((f, i) => { A.osc('sawtooth', f, t + i * 0.05, 3.2, 0.03 * v, null, { a: 0.9, r: 2.6, lp: 500, lpTo: 3200, rev: 0.9, detune: (i % 2 ? 6 : -6) }); }); A.osc('sine', 880, t + 0.6, 2.4, 0.05 * v, null, { a: 0.4, r: 2, rev: 0.9 }); },
  dark(v) { const A = AUDIO, t = A.now(); [55, 58.3, 82.4].forEach((f) => A.osc('sawtooth', f, t, 3, 0.07 * v, null, { a: 1.2, r: 2.2, lp: 400, rev: 0.6 })); A.noise(t, 3, 0.15 * v, null, { type: 'lowpass', f: 300, a: 1, rev: 0.5 }); },
  firework(v) { const A = AUDIO, t = A.now(), d = 0.55 + Math.random() * 0.3; A.osc('sine', 700 + Math.random() * 300, t, d, 0.03 * v, null, { slide: 2400, a: 0.05, r: d }); A.noise(t + d, 0.7, 0.45 * v, null, { type: 'lowpass', f: 2400, fTo: 160, a: 0.003, rev: 0.6 }); for (let i = 0; i < 6; i++) A.noise(t + d + 0.15 + Math.random() * 0.5, 0.05, 0.12 * v, null, { f: 4000 + Math.random() * 3000, q: 2 }); },
  cheer(v) { const A = AUDIO, t = A.now(); for (let i = 0; i < 5; i++) A.noise(t + i * 0.05, 2.4, 0.09 * v, null, { f: 700 + i * 380, q: 3.5, a: 0.35, rev: 0.5 }); for (let i = 0; i < 4; i++) A.osc('triangle', 380 + Math.random() * 300, t + Math.random() * 0.8, 0.5, 0.025 * v, null, { slide: 700 + Math.random() * 400, a: 0.08, r: 0.4, rev: 0.4 }); },
  heartbeat(v) { const A = AUDIO, t = A.now(); A.osc('sine', 62, t, 0.25, 0.7 * v, null, { slide: 40 }); A.osc('sine', 58, t + 0.28, 0.25, 0.5 * v, null, { slide: 38 }); },
  impact(v) { const A = AUDIO, t = A.now(); A.osc('sine', 110, t, 0.7, 0.6 * v, null, { slide: 35 }); A.noise(t, 0.9, 0.5 * v, null, { type: 'lowpass', f: 2200, fTo: 120, rev: 0.5 }); A.osc('triangle', 900, t, 0.5, 0.05 * v, null, { slide: 300, rev: 0.6 }); },
  whoosh(v) { const A = AUDIO, t = A.now(); A.noise(t, 0.9, 0.3 * v, null, { f: 300, fTo: 3000, q: 1.2, a: 0.35, rev: 0.4 }); },
  sparkle(v) { const A = AUDIO, t = A.now(); for (let i = 0; i < 6; i++) A.osc('sine', 2000 + Math.random() * 2500, t + i * 0.06, 0.3, 0.03 * v, null, { a: 0.003, r: 0.3, rev: 0.8 }); },
  gong(v) { const A = AUDIO, t = A.now(); [110, 164.8, 220.5, 277].forEach((f, i) => A.osc('sine', f, t, 4, (0.18 - i * 0.035) * v, null, { a: 0.005, r: 3.8, rev: 0.9 })); },
};
// Lieder für Zwischensequenzen (09_audio.js: SONGS)
Object.assign(SONGS, {
  cut_bossintro: { bpm: 120, root: 45, scale: [0, 1, 3, 5, 7, 8, 10], prog: [0, 0, 5, 6], dark: true, drums: 0.5, toms: true, leadWave: 'sawtooth', arp: [0, 2, 1, 3] },
});

// ---------- Steuerung ----------
const CUTSCENE = {
  scripts: {}, active: null, waits: [], tweens: [], skipHold: 0, actors: [], seen: {}, holdT: 0, ffMul: 1, ffTo: 0,
  reg(id, fn, o = {}) { this.scripts[id] = { fn, o }; },
  isPlaying() { return !!this.active; },
  async play(id, params = {}) {
    const S = this.scripts[id]; if (!S) { console.warn('Cutscene fehlt', id); return; }
    if (G.noCutscenes && !params.force) return; // Testmodus (tools/shot.cjs)
    if (this.active) await this.active.promise;
    CUTUI.init();
    const C = this.makeCtx(id, params);
    this.active = C; G.cutscene = true; UI.syncBlock(); INPUT.exitLock();
    HUD.show(false); UI.setPrompt(null); CUTUI.setActive(true); this.startT = 0;
    this.ffTo = +params.ff || 0; this.ffMul = 1; // Test: params.ff = Sekunden im Schnellvorlauf (x10)
    const po = G.R ? G.R.post : {};
    C.saved = { post: { exposure: po.exposure, sat: po.sat, bloom: po.bloom, vignette: po.vignette, threshold: po.threshold }, hidden: G.player ? !!G.player.hiddenCine : false, intensity: AUDIO.targetIntensity };
    const prevSong = AUDIO.song ? AUDIO.song.name : null;
    C.promise = (async () => {
      try { await S.fn(C, params); } catch (e) { if (e !== CUT_SKIP) console.error('Cutscene-Fehler', id, e); }
      await this.cleanup(C, prevSong, S.o);
    })();
    await C.promise;
    if (G.profile) G.profile.flags['cut_' + id] = true;
  },
  async cleanup(C, prevSong, o) {
    C.ended = true;
    for (const t of this.tweens) t.res();
    this.tweens = [];
    // Bühnen zurückbauen (Original-Welt wiederherstellen)
    while (C.stages.length) this.exitStage(C);
    for (const a of C.actors) { a.remove = true; if (G.run) G.run.entities = G.run.entities.filter((e) => e !== a); }
    for (let i = C.restores.length - 1; i >= 0; i--) { try { C.restores[i](); } catch (e) { console.warn(e); } }
    UI.subtitle(null); UI.titleCard(null); UI.letterbox(false);
    G.camCtl.endCine(C.blendOut || 0.9); G.timeScale = 1;
    if (G.R) Object.assign(G.R.post, C.saved.post);
    if (G.player) G.player.hiddenCine = C.saved.hidden;
    if (C.musicFaded && AUDIO.ctx) { try { AUDIO.music.gain.cancelScheduledValues(AUDIO.now()); } catch (e) { /* egal */ } AUDIO.applyVolume(); }
    if (C.skipped) { UI.fadeSet(1); CUTUI.clearAll(); await UI.fadeTo(0, 0.4); }
    else { CUTUI.clearAll(); if (C.fadedOut) await UI.fadeTo(0, 0.6); }
    this.active = null; this.waits = []; G.cutscene = false; this.ffMul = 1; this.ffTo = 0;
    if (G.mode === 'level' || G.mode === 'hub') HUD.show(true);
    if (o.restoreSong !== false && prevSong && C.changedSong) AUDIO.setSong(prevSong);
    if (C.changedIntensity) AUDIO.setIntensity(C.saved.intensity);
    UI.syncBlock();
  },
  update(dt) {
    if (!this.active) return;
    const C = this.active;
    this.ffMul = this.ffTo > 0 && this.startT < this.ffTo ? 10 : 1; dt *= this.ffMul;
    this.startT += dt;
    // Überspringen (Halten) bzw. Weiter (Tippen)
    const holding = INPUT.down('skip') || INPUT.keys.has('Mouse0');
    if (holding) { this.skipHold += dt; if (this.skipHold > 0.8 && !C.skipped && C.skippable !== false) this.skip(); }
    else { if (this.skipHold > 0 && this.skipHold < 0.32) this.advance(); this.skipHold = 0; }
    if (INPUT.hit('confirm') && !INPUT.down('skip')) this.advance();
    CUTUI.skip(this.skipHold / 0.8, (this.startT < 3.5 || this.skipHold > 0.05) && C.skippable !== false && !C.skipped, !!C.sayRes);
    CUTUI.tick(dt);
    for (const w of this.waits) { w.t -= dt; if (w.t <= 0) { w.done = true; w.res(); } }
    if (this.waits.some((w) => w.done)) this.waits = this.waits.filter((w) => !w.done);
    for (const tw of this.tweens) { tw.t += dt; const k = clamp(tw.t / tw.dur, 0, 1); tw.fn(tw.ease(k)); if (k >= 1) { tw.done = true; tw.res(); } }
    if (this.tweens.some((t) => t.done)) this.tweens = this.tweens.filter((t) => !t.done);
    if (C.camAnim) C.camAnim(dt);
    if (C.creditsAnim) C.creditsAnim(dt);
    // Auf Bühnen gibt es keinen Spieler – Kamera selbst nachführen
    if (!G.player && G.run && G.mode !== 'title') G.camCtl.update(dt, null, G.run.world);
  },
  advance() {
    const C = this.active; if (!C) return;
    if (CUTUI.typing()) { CUTUI.finishTyping(); return; }
    if (C.sayRes) { const r = C.sayRes; C.sayRes = null; r(); }
  },
  skip() {
    const C = this.active; if (!C) return;
    C.skipped = true; UI.fadeSet(1);
    for (const w of this.waits) w.res();
    this.waits = [];
    for (const t of this.tweens) { try { t.fn(t.ease(1)); } catch (e) { /* egal */ } t.res(); }
    this.tweens = [];
    for (const a of C.actors) if (a.finishAll) a.finishAll();
    if (C.sayRes) { const r = C.sayRes; C.sayRes = null; r(); }
    if (C.camRes) { const r = C.camRes; C.camRes = null; r(); }
    if (C.creditsRes) { const r = C.creditsRes; C.creditsRes = null; r(); }
  },
  // ---- Bühnen ----
  enterStage(C, st) {
    const prev = { run: G.run, player: G.player, fxList: FX.list, fxCubes: FX.cubes, tex: G.run ? (G.run.isStage ? G.run.texSeed : G.run.kind === 'level' ? G.run.spec.seed : 3) : 3, stage: st };
    FX.list = []; FX.cubes = [];
    G.run = st; G.player = null;
    buildTextures(G.R.gl, st.world.pal, st.texSeed || 7);
    st.world.remesh(G.R);
    C.stages.push(prev);
    return st;
  },
  exitStage(C) {
    const prev = C.stages.pop(); if (!prev) return;
    const st = prev.stage;
    C.actors = C.actors.filter((a) => !st.entities.includes(a));
    try { if (st.dispose) st.dispose(); else if (st.world) st.world.dispose(G.R); } catch (e) { console.warn(e); }
    G.run = prev.run; G.player = prev.player; FX.list = prev.fxList; FX.cubes = prev.fxCubes;
    if (G.run && G.run.world) buildTextures(G.R.gl, G.run.world.pal, prev.tex);
  },
  makeCtx(id, params) {
    const self = this;
    const camC = () => G.camCtl.cine || G.camCtl.setCine(G.cam.pos[0], G.cam.pos[1], G.cam.pos[2], G.cam.target[0], G.cam.target[1], G.cam.target[2], (G.cam.fov || 0.96) * 180 / Math.PI, 0);
    const C = {
      id, params, actors: [], stages: [], restores: [], skipped: false, camAnim: null, fadedOut: false,
      check() { if (C.skipped) throw CUT_SKIP; },
      wait(s) { if (C.skipped) return Promise.reject(CUT_SKIP); return new Promise((res) => self.waits.push({ t: s, res })).then(() => C.check()); },
      // Funktion nach s Sekunden (ohne Warten), wird beim Überspringen nicht mehr ausgeführt
      at(s, fn) { self.waits.push({ t: s, res: () => { if (!C.skipped && !C.ended) { try { fn(); } catch (e) { console.warn('Szene: ' + e.message); } } } }); },
      // Allgemeine Überblendung: fn(k) mit k = 0..1 über dur Sekunden (Echtzeit)
      tween(dur, fn, ease = 'inOut') {
        if (C.skipped) { try { fn(1); } catch (e) { /* egal */ } return Promise.resolve(); }
        return new Promise((res) => self.tweens.push({ t: 0, dur: Math.max(0.001, dur), fn, ease: cutEase(ease), res }));
      },
      // --- Kamera ---
      cam(pos, target, fov = 50, roll = 0) { G.camCtl.setCine(pos[0], pos[1], pos[2], target[0], target[1], target[2], fov, roll); C.camAnim = null; },
      move(pos, target, dur, o = {}) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        const c0 = camC();
        const p0 = c0.pos.slice(), t0 = c0.target.slice(), f0 = c0.fov || 50, f1 = o.fov ?? f0, r0 = c0.roll || 0, r1 = o.roll ?? r0;
        let t = 0; const ease = cutEase(o.ease, easeInOut);
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => { t += dt; const k = ease(clamp(t / dur, 0, 1)); cutLerp3(_cutV, p0, pos, k); cutLerp3(_cutW, t0, target, k); G.camCtl.setCine(_cutV[0], _cutV[1], _cutV[2], _cutW[0], _cutW[1], _cutW[2], lerp(f0, f1, k), lerp(r0, r1, k)); if (t >= dur) { C.camAnim = null; C.camRes = null; res(); } }; }).then(() => C.check());
      },
      // Kamerafahrt entlang Spline; targets: Punktliste oder fester Punkt; o.fov: Zahl oder Liste; o.roll: Zahl oder Liste
      path(points, targets, dur, o = {}) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        let t = 0; const ease = cutEase(o.ease, (x) => x), multi = Array.isArray(targets[0]);
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => { t += dt; const k = ease(clamp(t / dur, 0, 1)); cutSpline(_cutV, points, k); if (multi) cutSpline(_cutW, targets, k); else { _cutW[0] = targets[0]; _cutW[1] = targets[1]; _cutW[2] = targets[2]; } const fov = Array.isArray(o.fov) ? cutSplineN(o.fov, k) : (o.fov || 50), roll = Array.isArray(o.roll) ? cutSplineN(o.roll, k) : (o.roll || 0); G.camCtl.setCine(_cutV[0], _cutV[1], _cutV[2], _cutW[0], _cutW[1], _cutW[2], fov, roll); if (t >= dur) { C.camAnim = null; C.camRes = null; res(); } }; }).then(() => C.check());
      },
      orbit(center, radius, height, a0, a1, dur, o = {}) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        let t = 0; const ease = cutEase(o.ease, easeInOut);
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => { t += dt; const k = ease(clamp(t / dur, 0, 1)); const a = lerp(a0, a1, k); const c = typeof center === 'function' ? center() : center; const rr = Array.isArray(radius) ? lerp(radius[0], radius[1], k) : radius, hh = Array.isArray(height) ? lerp(height[0], height[1], k) : height; G.camCtl.setCine(c[0] + Math.sin(a) * rr, c[1] + hh, c[2] + Math.cos(a) * rr, c[0], c[1] + (o.lookY ?? 1.2), c[2], Array.isArray(o.fov) ? lerp(o.fov[0], o.fov[1], k) : (o.fov || 50), o.roll || 0); if (t >= dur) { C.camAnim = null; C.camRes = null; res(); } }; }).then(() => C.check());
      },
      follow(actor, off, lookOff, dur, fov = 50) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        let t = 0;
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => { t += dt; G.camCtl.setCine(actor.x + off[0], actor.y + off[1], actor.z + off[2], actor.x + lookOff[0], actor.y + lookOff[1], actor.z + lookOff[2], fov); if (t >= dur) { C.camAnim = null; C.camRes = null; res(); } }; }).then(() => C.check());
      },
      // Weiches Verfolgen (gedämpft); off relativ zur Blickrichtung des Ziels, wenn o.local
      track(actor, off, lookOff, dur, o = {}) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        let t = 0; const c0 = camC(); const P = c0.pos.slice(), T = c0.target.slice(); const damp = o.damp || 4; let fov = c0.fov || 50;
        return new Promise((res) => { C.camRes = res; C.camAnim = (dt) => {
          t += dt; const yaw = o.local ? actor.yaw : 0, s = Math.sin(yaw), c = Math.cos(yaw);
          const ox = o.local ? off[0] * c + off[2] * s : off[0], oz = o.local ? -off[0] * s + off[2] * c : off[2];
          const k = 1 - Math.exp(-dt * damp);
          P[0] = lerp(P[0], actor.x + ox, k); P[1] = lerp(P[1], actor.y + off[1], k); P[2] = lerp(P[2], actor.z + oz, k);
          T[0] = lerp(T[0], actor.x + lookOff[0], k * 1.5); T[1] = lerp(T[1], actor.y + lookOff[1], k * 1.5); T[2] = lerp(T[2], actor.z + lookOff[2], k * 1.5);
          fov = lerp(fov, o.fov || fov, k);
          G.camCtl.setCine(P[0], P[1], P[2], T[0], T[1], T[2], fov, o.roll || 0);
          if (dur > 0 && t >= dur) { C.camAnim = null; C.camRes = null; res(); }
        }; }).then(() => C.check());
      },
      shake(v) { G.shake = Math.max(G.shake, v); },
      kick(v, decay = 1.6) { G.camCtl.kick(v, decay); },
      handheld(v) { G.camCtl.handheld = v; },
      // Zeitlupe: sofort oder weich über dur Sekunden
      slowmo(s, dur = 0) { if (!dur) { G.timeScale = s; return Promise.resolve(); } const s0 = G.timeScale; return C.tween(dur, (k) => { G.timeScale = lerp(s0, s, k); }, 'sine'); },
      // Kamera aus Blöcken heben (Mindestabstand über dem Gelände)
      safe(p, clear = 1.2) { const w = G.run && G.run.world; if (!w) return p; const top = w.columnTop(Math.floor(p[0]), Math.floor(p[2])); if (top >= w.H) return p; if (p[1] < top + clear) p[1] = top + clear; return p; },
      // --- Text ---
      async say(who, text, dur, o = {}) {
        if (C.skipped) throw CUT_SKIP;
        const sp = cutResolveSpeaker(who); text = cutFmt(text);
        let d;
        if (sp.narr) { CUTUI.dialog(null); CUTUI.narr(text, o); d = dur || clamp(text.length * 0.06 + 1.6, 2.6, 10); }
        else { CUTUI.narr(null); CUTUI.dialog(sp, text); d = (dur || clamp(text.length * 0.05 + 1.4, 2.4, 9)) + text.length / CUT_TYPE_SPEED * 0.6; }
        await new Promise((res) => { C.sayRes = res; self.waits.push({ t: d, res }); });
        C.sayRes = null; C.check();
        if (!o.keep) { if (sp.narr) CUTUI.narr(null); else CUTUI.dialog(null); }
        if (o.pause !== 0) await C.wait(o.pause ?? (sp.narr ? 0.45 : 0.12));
      },
      narrate(text, dur, o = {}) { return C.say(null, text, dur, o); },
      // Erzähltext ohne Warten (läuft parallel zu Kamerafahrten), verschwindet nach dur Sekunden
      caption(text, dur = 4, o = {}) {
        if (C.skipped) return;
        const tok = (C._capTok = (C._capTok || 0) + 1);
        CUTUI.dialog(null); CUTUI.narr(cutFmt(text), o);
        C.at(dur, () => { if (C._capTok === tok) CUTUI.narr(null); });
      },
      // Hintergrund-Versprechen (Kamerafahrt, Gang …) ohne Warten starten – Abbruch beim Überspringen wird geschluckt
      go(pr) { if (pr && pr.catch) pr.catch(() => { }); return pr; },
      sayNoWait(who, text) { const sp = cutResolveSpeaker(who); text = cutFmt(text); if (!text) { CUTUI.narr(null); CUTUI.dialog(null); return; } if (sp.narr) CUTUI.narr(text); else CUTUI.dialog(sp, text); },
      hideText() { CUTUI.narr(null); CUTUI.dialog(null); },
      async title(k, n, s, dur = 3.2, o = {}) { CUTUI.title(cutFmt(k), cutFmt(n), cutFmt(s), o); await C.wait(dur); CUTUI.title(null); await C.wait(0.6); },
      titleShow(k, n, s, o = {}) { CUTUI.title(cutFmt(k), cutFmt(n), cutFmt(s), o); },
      titleHide() { CUTUI.title(null); },
      // Boss-Einblendung aus BOSS_DEFS (name, title, col)
      bossTitle(B, o = {}) { if (!B) { CUTUI.boss(null); return; } const c = B.col || [1, 0.4, 0.4]; CUTUI.boss(B.name, o.title ?? B.title, o.css || rgbCss([Math.min(1, c[0] * 1.05), Math.min(1, c[1] * 1.05), Math.min(1, c[2] * 1.05)]), o.sub || ''); },
      async epilog(text, dur = 5) { CUTUI.epi(cutFmt(text)); await C.wait(dur); CUTUI.epi(null); await C.wait(0.9); },
      logo(on, sub) { CUTUI.logo(on, sub); },
      // Abspann: html-Inhalt rollt mit speed px/s; wartet bis zum Ende (oder Überspringen)
      // o.build(rollEl): nach dem Einsetzen des HTML aufrufen (z. B. Logo-Canvas einhängen); endet, wenn das letzte Element mittig steht
      credits(html, speed = 48, o = {}) {
        if (C.skipped) return Promise.reject(CUT_SKIP);
        CUTUI.credits(html, o.build);
        const cr = CUTUI.crd; let y = -(cr.vh * 0.98);
        return new Promise((res) => { C.creditsRes = res; C.creditsAnim = (dt) => { const fast = INPUT.down('confirm') || INPUT.down('attack') ? 4 : 1; y += dt * speed * fast; CUTUI.creditsY(y); if (y > cr.h - cr.vh * 0.62) { C.creditsAnim = null; C.creditsRes = null; res(); } }; }).then(() => { C.creditsAnim = null; C.check(); });
      },
      letterbox(on) { CUTUI.bars(on); },
      bars(on, h) { CUTUI.bars(on, h); },
      async fade(to, dur = 0.8) { if (C.skipped) throw CUT_SKIP; await UI.fadeTo(to, dur); C.fadedOut = to > 0.5; C.check(); },
      // Schwarzblende unterhalb der Texte (Erzähltext auf Schwarz)
      async black(to, dur = 0.8) { if (C.skipped) throw CUT_SKIP; await CUTUI.black(to, dur); C.check(); },
      flash(col = '#ffffff', a = 0.9, dur = 0.6) { if (!C.skipped) CUTUI.flash(col, a, dur); },
      async tint(col, a, dur = 0.6) { if (C.skipped) throw CUT_SKIP; await CUTUI.tint(col, a, dur); C.check(); },
      grade(v) { CUTUI.grade(v); },
      // Umgebung (Himmel, Sonne, Nebel) überblenden: o = Teilmenge von env
      env(o, dur = 1.5, ease = 'sine') {
        const run = G.run; if (!run || !run.env) return Promise.resolve();
        const env = run.env;
        if (!run.isStage && !C._envSaved) { C._envSaved = true; const keep = JSON.parse(JSON.stringify(env)); const r0 = run; C.restores.push(() => { if (r0.env) Object.assign(r0.env, keep); }); }
        const from = {};
        for (const k in o) from[k] = Array.isArray(env[k]) ? env[k].slice() : env[k];
        const to = Object.assign({}, o); if (to.sunDir) to.sunDir = V3.norm(to.sunDir);
        return C.tween(dur, (q) => { for (const k in to) { const a = from[k], b = to[k]; if (Array.isArray(b)) { if (!Array.isArray(env[k])) env[k] = b.slice(); for (let i = 0; i < b.length; i++) env[k][i] = lerp(a ? a[i] : b[i], b[i], q); } else env[k] = lerp(a ?? b, b, q); } if (to.sunDir) { const n = V3.norm(env.sunDir); env.sunDir[0] = n[0]; env.sunDir[1] = n[1]; env.sunDir[2] = n[2]; } }, ease);
      },
      // Nachbearbeitung überblenden: {exposure, sat, bloom, vignette, threshold}; wird am Ende zurückgesetzt
      post(o, dur = 1, ease = 'sine') {
        const po = G.R.post, from = {}; for (const k in o) from[k] = po[k];
        return C.tween(dur, (q) => { for (const k in o) po[k] = lerp(from[k], o[k], q); }, ease);
      },
      // Farbton der Szene (Run.envTint) überblenden
      tintEnv(rgb, dur = 1) { const run = G.run; if (!run) return Promise.resolve(); const t0 = (run.envTint || (run.bio && run.bio.tint) || [1, 1, 1]).slice(); if (!run.isStage && !C._tintSaved) { C._tintSaved = true; const keep = run.envTint; C.restores.push(() => { run.envTint = keep; }); } run.envTint = t0.slice(); return C.tween(dur, (q) => { for (let i = 0; i < 3; i++) run.envTint[i] = lerp(t0[i], rgb[i], q); }); },
      // --- Ton ---
      music(name) { AUDIO.setSong(name); C.changedSong = true; },
      musicFade(name, dur = 1.6) {
        C.changedSong = true;
        if (!AUDIO.ctx) { AUDIO.setSong(name); return; }
        const g = AUDIO.music.gain, t = AUDIO.now(), v = AUDIO.vol.music * 0.6; C.musicFaded = true;
        try { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.0001, t + dur * 0.5); g.linearRampToValueAtTime(v, t + dur); } catch (e) { /* egal */ }
        C.at(dur * 0.5, () => AUDIO.setSong(name));
      },
      intensity(v) { AUDIO.setIntensity(v); C.changedIntensity = true; },
      sfx(name, v = 1, x) { if (C.skipped) return; if (CUT_SFX[name]) { if (AUDIO.ctx && !AUDIO.muted) CUT_SFX[name](v, x); } else AUDIO.play(name, v); },
      // --- Schauspieler & Requisiten ---
      actor(def, o = {}) {
        const a = new CineActor(typeof def === 'function' ? def() : def, o);
        if (G.run) { if (o.y === undefined) a.y = G.run.world.groundAt(a.x, a.z, 40); G.run.entities.push(a); }
        C.actors.push(a); return a;
      },
      hero(o = {}) { const p = G.player; const prof = G.profile; const hero = p ? p.hero : cutHero(); const a = C.actor(heroDef(hero, prof ? prof.equip : {}), Object.assign({ x: p ? p.x : 0, z: p ? p.z : 0, yaw: p ? p.yaw : 0 }, o)); if (prof && prof.equip.melee) a.rig.attach.weapon = weaponAttach(prof.equip.melee, 'R'); a.isHero = true; return a; },
      prop(mesh, o = {}) { const p = new CineProp(mesh, o); if (G.run) { if (o.y === undefined) p.y = G.run.world.groundAt(p.x, p.z, 40); G.run.entities.push(p); } C.actors.push(p); return p; },
      hidePlayer(h = true) { if (G.player) G.player.hiddenCine = h; },
      // Entität der aktuellen Welt für die Dauer der Szene ausblenden (z. B. echten NPC durch Schauspieler ersetzen)
      stash(e) { const run = G.run; if (!e || !run) return; run.entities = run.entities.filter((x) => x !== e); C.restores.push(() => { if (!run.entities.includes(e)) run.entities.push(e); }); },
      remove(a) { a.remove = true; if (G.run) G.run.entities = G.run.entities.filter((e) => e !== a); },
      ground(x, z, y = 40) { return G.run ? G.run.world.groundAt(x, z, y) : 0; },
      groundTop(x, z) { return G.run ? G.run.world.columnTop(Math.floor(x), Math.floor(z)) : 0; },
      heroName() { return cutHero().name; },
      fmt: cutFmt,
      // Zustand zurücksetzen, wenn die Szene endet (auch beim Überspringen)
      onEnd(fn) { C.restores.push(fn); },
      // --- Bühnen ---
      // build(S) baut die Welt (S = CineStage); o: {W,H,D, biome, pal, env, tint, seed, name, run (fertiger Run statt Neubau)}
      async stage(build, o = {}) {
        if (C.skipped) throw CUT_SKIP;
        let st = null;
        try {
          if (o.run) { st = typeof o.run === 'function' ? o.run() : o.run; st.isStage = true; st.texSeed = o.seed || 3; if (st.world && !st.world.statics) st.world.statics = []; if (!st.dynLights) st.dynLights = []; if (!st.dispose) st.dispose = () => st.world.dispose(G.R); }
          else st = new CineStage(o);
          if (build) build(st);
          if (st.finalize) st.finalize();
          self.enterStage(C, st);
        } catch (e) { console.error('Bühne: ' + (e && e.message), e); if (st && C.stages.length && C.stages[C.stages.length - 1].stage === st) self.exitStage(C); st = null; }
        C.check();
        return st;
      },
      unstage() { if (C.stages.length) self.exitStage(C); },
      get stageRun() { return C.stages.length ? C.stages[C.stages.length - 1].stage : null; },
    };
    return C;
  },
};
const CUT_SKIP = { skip: true };

// ---------- Allgemeine Cutscenes ----------
// Boss-Auftritt: Kamerafahrt vom Helden zum Boss, Brüllen mit Wackeln/Blitz, Namensbanner aus BOSS_DEFS, Rückfahrt.
CUTSCENE.reg('bossIntro', async (C, p) => {
  const e = p.boss, B = p.def || {}, pl = G.player;
  if (!e || !pl) return;
  e.invuln = 99; C.onEnd(() => { e.invuln = 0; CUTUI.boss(null); });
  C.letterbox(true);
  const H = Math.max(2, e.height || 3);
  const dx0 = pl.x - e.x, dz0 = pl.z - e.z, dl = Math.hypot(dx0, dz0) || 1, ux = dx0 / dl, uz = dz0 / dl; // Boss → Held
  e.yaw = Math.atan2(ux, uz);
  const rx = uz, rz = -ux; // rechts aus Sicht des Bosses
  const bc = B.col || [1, 0.4, 0.4];
  // 1) Über die Schulter des Helden auf den Boss
  C.cam(C.safe([pl.x + ux * 3.4 - rx * 1.3, pl.y + 2.3, pl.z + uz * 3.4 - rz * 1.3]), [e.x, e.y + H * 0.55, e.z], 58);
  C.handheld(0.12);
  C.sfx('dark', 0.5); C.intensity(0.55);
  C.go(C.post({ vignette: (C.saved.post.vignette || 0.5) * 1.35, sat: (C.saved.post.sat || 1) * 0.92 }, 1.2));
  await C.wait(0.35);
  // Der Boden bebt, bevor der Boss sich zeigt
  C.shake(0.18); C.sfx('boom', 0.35);
  await C.move(C.safe([pl.x + ux * 2.2 + rx * 1.6, pl.y + 1.5, pl.z + uz * 2.2 + rz * 1.6]), [pl.x - ux * 0.2, pl.y + 1.55, pl.z - uz * 0.2], 0.8, { fov: 38, ease: 'quad' });
  // 2) Schnelle Fahrt vor das Gesicht des Bosses
  const near = 3.2 + H * 0.85;
  await C.move(C.safe([e.x + ux * near + rx * near * 0.32, e.y + H * 0.42, e.z + uz * near + rz * near * 0.32]), [e.x, e.y + H * 0.78, e.z], 1.5, { fov: 40, ease: 'quint' });
  // 3) Brüllen
  e.atkInfo = { kind: 'roar', t: 0, dur: 2 }; C.sfx('roar'); C.sfx('impact', 0.7); C.shake(0.5); C.kick(0.35, 0.9);
  C.flash(rgbCss(bc), 0.35, 0.7);
  FX.ring(e.x, e.y + 0.4, e.z, 1.2, 36, { out: 10, life: 0.7, size: 0.35, col: bc });
  FXK.sparkle(e.x, e.y + H * 0.6, e.z, bc, 18);
  C.slowmo(0.55); C.slowmo(1, 1.2);
  C.bossTitle(B, { sub: G.run && G.run.spec ? G.run.spec.name : '' });
  // 4) Langsame Umrundung
  const a0 = Math.atan2(ux + rx * 0.32, uz + rz * 0.32);
  await C.orbit([e.x, e.y, e.z], near * 1.12, H * 0.38, a0, a0 + 0.42, 2.4, { lookY: H * 0.72, fov: 42, ease: 'sine' });
  CUTUI.boss(null);
  C.go(C.post({ vignette: C.saved.post.vignette, sat: C.saved.post.sat }, 0.8));
  // 5) Zurück in die Spielansicht (hinter den Helden)
  C.handheld(0);
  const back = [pl.x + ux * 6.5, pl.y + 3.6, pl.z + uz * 6.5];
  await C.move(C.safe(back), [lerp(pl.x, e.x, 0.5), pl.y + 1.4, lerp(pl.z, e.z, 0.5)], 0.9, { fov: 56, ease: 'quad' });
  G.camCtl.yaw = Math.atan2(ux, uz); G.camCtl.pitch = 0.42;
  C.letterbox(false);
  e.invuln = 0;
}, { restoreSong: false });

// Level-Anfang: Kranfahrt vom Ziel über den Weg zum Helden, Kapitelkarte mit Kapitel, Levelname und Ziel.
CUTSCENE.reg('levelIntro', async (C, p) => {
  const run = G.run, pl = G.player;
  if (!run || !run.L || !pl) return;
  const L = run.L, spec = run.spec || {}, ch = spec.chapter ? CHAPTERS[spec.chapter - 1] : null;
  const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  C.letterbox(true);
  const end = run.endRoom(), st = L.rooms[0];
  const mid = L.rooms[Math.floor(L.rooms.length / 2)] || st;
  const lift = (x, y, z, cl = 3) => C.safe([x, y, z], cl);
  const hy = Math.max(st.h, mid.h, end.h);
  const back = [pl.x - Math.sin(pl.yaw) * 6.5, pl.y + 3.1, pl.z - Math.cos(pl.yaw) * 6.5];
  // seitlicher Versatz für eine schöne Kurve
  const sx = (end.z - st.z), sz = -(end.x - st.x), sl = Math.hypot(sx, sz) || 1;
  const ox = sx / sl * 7, oz = sz / sl * 7;
  const pts = [
    lift(end.x + ox + 4, end.h + 15, end.z + oz + 4, 6),
    lift(lerp(end.x, mid.x, 0.5) + ox, hy + 17, lerp(end.z, mid.z, 0.5) + oz, 7),
    lift(mid.x + ox * 0.6, mid.h + 13, mid.z + oz * 0.6, 6),
    lift(lerp(mid.x, st.x, 0.6) + ox * 0.4, st.h + 9, lerp(mid.z, st.z, 0.6) + oz * 0.4, 5),
    lift(back[0], back[1], back[2], 1.5),
  ];
  const tg = [[end.x, end.h + 1, end.z], [lerp(end.x, mid.x, 0.6), mid.h + 1, lerp(end.z, mid.z, 0.6)], [mid.x, mid.h + 1, mid.z], [lerp(mid.x, pl.x, 0.6), pl.y + 1, lerp(mid.z, pl.z, 0.6)], [pl.x + Math.sin(pl.yaw) * 4, pl.y + 1.4, pl.z + Math.cos(pl.yaw) * 4]];
  await C.fade(0, 0.01);
  C.cam(pts[0], tg[0], 54);
  C.handheld(0.05);
  C.sfx('wind', 0.3, 7);
  C.go(C.black(1, 0.01).then(() => C.black(0, 1.1)));
  let kick = p.kicker || '', emb = '';
  if (spec.rift) { kick = 'Splitterriss'; emb = String(spec.depth || ''); }
  else if (ch) { kick = `Kapitel ${ch.n} · ${ch.name}`; emb = ROM[ch.n - 1] || String(ch.n); }
  else if (spec.secret) { kick = 'Geheimer Ort'; emb = '?'; }
  const objName = run.objDef && run.objDef.name ? run.objDef.name : '';
  const lvTxt = ch && spec.idx ? `Level ${spec.idx} von ${ch.levels.length}` : '';
  C.at(0.7, () => CUTUI.title(kick, p.name || spec.name, p.sub || spec.desc || '', { variant: 'level', emblem: emb, obj: [lvTxt, objName ? 'Ziel: ' + objName : ''].filter(Boolean).join('  ·  ') }));
  C.at(5.6, () => CUTUI.title(null));
  if (ch) C.sfx('chime', 0.5);
  await C.path(pts, tg, 7.2, { ease: 'sine', fov: [54, 50, 52, 56, 58] });
  CUTUI.title(null);
  C.handheld(0);
  G.camCtl.yaw = pl.yaw + Math.PI; G.camCtl.pitch = 0.42;
  C.letterbox(false);
  await C.wait(0.25);
});
