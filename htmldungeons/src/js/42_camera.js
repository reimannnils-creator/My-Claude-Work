// Kamerasteuerung: 3rd-Person (Standard), Isometrisch, Kino (Cutscenes).
// Kino-Modus: startCine({pos,target,fov,roll}) bzw. setCine(...) (ohne Neuanlage pro Bild), weiches Zurückblenden (endCine(dauer)),
// Kinowackeln mit Rollanteil (cineShake), Handkamera-Drift (handheld), Blende des Sichtfelds beim Übergang.

class CameraController {
  constructor(cam) {
    this.cam = cam;
    this.mode = 'third'; // 'third' | 'iso'
    this.yaw = Math.PI; this.pitch = 0.42; this.dist = 7.5; this.distT = 7.5;
    this.isoYaw = Math.PI * 0.75; this.isoPitch = 0.92; this.isoDist = 17;
    this.pos = [0, 10, 10]; this.tgt = [0, 0, 0]; this.aim = 0;
    this.cine = null; // {pos, target, fov, roll}
    this.cineBuf = { pos: [0, 10, 10], target: [0, 0, 0], fov: 50, roll: 0 }; // wiederverwendeter Kino-Zustand (setCine)
    this.fov = 55; this.shakeT = 0; this.blend = 0; this.blendFrom = null; this.blendDur = 0.67;
    this.handheld = 0;     // Stärke der Handkamera-Drift (Meter), nur im Kino-Modus
    this.cineShake = 0;    // zusätzliches Kinowackeln (klingt ab), mit leichtem Rollen
    this.cineShakeDecay = 1.6;
    this.rt = 0;           // Echtzeit-Uhr für Rauschen (unabhängig von Zeitlupe)
  }
  setMode(m) { this.mode = m; }
  // Vorwärtsrichtung (für Bewegung relativ zur Kamera)
  moveBasis() {
    const y = this.mode === 'iso' ? this.isoYaw : this.yaw;
    return { fx: -Math.sin(y), fz: -Math.cos(y), rx: Math.cos(y), rz: -Math.sin(y) };
  }
  update(dt, player, world) {
    const cam = this.cam, S = G.settings || {};
    this.rt += dt;
    if (this.cine) {
      const c = this.cine, cp = cam.pos, ct = cam.target;
      cp[0] = c.pos[0]; cp[1] = c.pos[1]; cp[2] = c.pos[2];
      ct[0] = c.target[0]; ct[1] = c.target[1]; ct[2] = c.target[2];
      cam.fov = (c.fov || 50) * Math.PI / 180; cam.roll = c.roll || 0;
      // Handkamera: langsame, organische Drift von Position und Blickpunkt
      if (this.handheld > 0.0001) {
        const t = this.rt * 0.45, h = this.handheld;
        cp[0] += (valueNoise2(t, 1.3, 11) - 0.5) * h; cp[1] += (valueNoise2(t, 4.1, 12) - 0.5) * h * 0.7; cp[2] += (valueNoise2(t, 7.7, 13) - 0.5) * h;
        ct[0] += (valueNoise2(t * 0.8, 2.2, 14) - 0.5) * h * 0.6; ct[1] += (valueNoise2(t * 0.8, 5.5, 15) - 0.5) * h * 0.5; ct[2] += (valueNoise2(t * 0.8, 9.9, 16) - 0.5) * h * 0.6;
        cam.roll += (valueNoise2(t * 0.6, 3.3, 17) - 0.5) * h * 0.02;
      }
      // Kinowackeln (Einschläge, Brüllen): hochfrequent + Rollen
      if (this.cineShake > 0.001 && !(G.settings && G.settings.shake === false)) {
        const s = this.cineShake, t = this.rt * 32;
        cp[0] += (valueNoise2(t, 0.5, 21) - 0.5) * s; cp[1] += (valueNoise2(t, 3.5, 22) - 0.5) * s; cp[2] += (valueNoise2(t, 6.5, 23) - 0.5) * s;
        ct[0] += (valueNoise2(t, 8.5, 24) - 0.5) * s * 0.5; ct[1] += (valueNoise2(t, 9.5, 25) - 0.5) * s * 0.5;
        cam.roll += (valueNoise2(t * 0.7, 2.5, 26) - 0.5) * s * 0.06;
      }
      this.cineShake = Math.max(0, this.cineShake - dt * this.cineShakeDecay * Math.max(0.3, this.cineShake));
      this.pos[0] = cp[0]; this.pos[1] = cp[1]; this.pos[2] = cp[2];
      this.tgt[0] = ct[0]; this.tgt[1] = ct[1]; this.tgt[2] = ct[2];
      this.applyShake(dt);
      return;
    }
    cam.roll = 0;
    if (!player) return;
    const sens = (S.sens || 1) * 0.0026;
    if (this.mode === 'third') {
      if (INPUT.locked || INPUT.usingPad || INPUT.touchMode) {
        this.yaw -= INPUT.dx * sens; this.pitch += INPUT.dy * sens * (S.invertY ? -1 : 1);
        this.yaw -= INPUT.padLook[0] * dt * 2.6 * (S.sens || 1); this.pitch += INPUT.padLook[1] * dt * 1.8 * (S.sens || 1) * (S.invertY ? -1 : 1);
      }
      this.pitch = clamp(this.pitch, -0.35, 1.25);
      if (INPUT.wheel) this.distT = clamp(this.distT + INPUT.wheel * 0.8, 3.5, 13);
      this.aim = lerp(this.aim, player.aiming ? 1 : 0, 1 - Math.exp(-dt * 10));
      const dist = lerp(this.distT * (S.camDist || 1), 3.6, this.aim);
      this.dist = lerp(this.dist, dist, 1 - Math.exp(-dt * 8));
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const back = [Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp];
      const right = [Math.cos(this.yaw), 0, -Math.sin(this.yaw)];
      const sh = 0.55 * this.aim + 0.25;
      const tx = player.x + right[0] * sh, ty = player.y + 1.65 + this.aim * 0.1 - (player.stepY || 0), tz = player.z + right[2] * sh;
      // gedämpftes Folgen
      const k = 1 - Math.exp(-dt * 14);
      this.tgt = [lerp(this.tgt[0], tx, k), lerp(this.tgt[1], ty, 1 - Math.exp(-dt * 8)), lerp(this.tgt[2], tz, k)];
      if (Math.hypot(this.tgt[0] - tx, this.tgt[2] - tz) > 6) this.tgt = [tx, ty, tz];
      let d = this.dist;
      // Kollision
      const hit = world.raycast(this.tgt[0], this.tgt[1], this.tgt[2], back[0], back[1], back[2], d + 0.3);
      if (hit) d = Math.max(0.6, hit.t - 0.35);
      this.pos = [this.tgt[0] + back[0] * d, this.tgt[1] + back[1] * d, this.tgt[2] + back[2] * d];
      cam.pos = this.pos.slice();
      cam.target = [this.tgt[0] - back[0] * 4, this.tgt[1] - back[1] * 4 + 0.2, this.tgt[2] - back[2] * 4];
      cam.fov = lerp(S.fov || 72, (S.fov || 72) * 0.78, this.aim) * Math.PI / 180;
    } else {
      if (INPUT.wheel) this.isoDist = clamp(this.isoDist + INPUT.wheel * 1.2, 10, 28);
      const cp = Math.cos(this.isoPitch), sp = Math.sin(this.isoPitch);
      const back = [Math.sin(this.isoYaw) * cp, sp, Math.cos(this.isoYaw) * cp];
      const tx = player.x, ty = player.y + 0.8 - (player.stepY || 0), tz = player.z;
      const k = 1 - Math.exp(-dt * 7);
      this.tgt = [lerp(this.tgt[0], tx, k), lerp(this.tgt[1], ty, k), lerp(this.tgt[2], tz, k)];
      if (Math.hypot(this.tgt[0] - tx, this.tgt[2] - tz) > 10) this.tgt = [tx, ty, tz];
      const idist = this.isoDist * (S.camDist || 1);
      this.pos = [this.tgt[0] + back[0] * idist, this.tgt[1] + back[1] * idist, this.tgt[2] + back[2] * idist];
      cam.pos = this.pos.slice(); cam.target = this.tgt.slice(); cam.fov = (S.fov ? S.fov * 0.55 : 38) * Math.PI / 180;
    }
    // Übergang aus Cutscene (Position, Blickpunkt und Sichtfeld weich zurückblenden)
    if (this.blend > 0 && this.blendFrom) {
      const b = easeInOut(this.blend);
      cam.pos = V3.lerp(cam.pos, this.blendFrom.pos, b); cam.target = V3.lerp(cam.target, this.blendFrom.target, b);
      if (this.blendFrom.fov) cam.fov = lerp(cam.fov, this.blendFrom.fov * Math.PI / 180, b);
      if (this.blendFrom.roll) cam.roll = this.blendFrom.roll * b;
      this.blend = Math.max(0, this.blend - dt / Math.max(0.05, this.blendDur));
    }
    this.applyShake(dt);
  }
  applyShake(dt) {
    const s = G.shake * ((G.settings && G.settings.shake === false) ? 0 : 1);
    if (s > 0.001) {
      const t = this.rt * 40, p = this.cam.pos;
      p[0] += (valueNoise2(t, 0, 1) - 0.5) * s; p[1] += (valueNoise2(t, 5, 2) - 0.5) * s; p[2] += (valueNoise2(t, 9, 3) - 0.5) * s;
    }
    G.shake = Math.max(0, G.shake - dt * 1.8);
  }
  startCine(c) { this.cine = c; }
  // Kino-Kamera ohne Neuanlage von Objekten setzen (für Kamerafahrten pro Bild)
  setCine(px, py, pz, tx, ty, tz, fov = 50, roll = 0) {
    const c = this.cineBuf;
    c.pos[0] = px; c.pos[1] = py; c.pos[2] = pz; c.target[0] = tx; c.target[1] = ty; c.target[2] = tz; c.fov = fov; c.roll = roll;
    this.cine = c; return c;
  }
  // Kino beenden; dur = Dauer der Rückblende zur Spielkamera (Standard 0.67 s)
  endCine(dur) {
    if (this.cine) { this.blendFrom = { pos: this.cine.pos.slice(), target: this.cine.target.slice(), fov: this.cine.fov || 50, roll: this.cine.roll || 0 }; this.blend = 1; this.blendDur = dur || 0.67; }
    this.cine = null; this.handheld = 0; this.cineShake = 0;
  }
  // Kinowackeln anstoßen (zusätzlich zu G.shake)
  kick(v, decay = 1.6) { this.cineShake = Math.max(this.cineShake, v); this.cineShakeDecay = decay; }
  // Zielpunkt in der Welt (Bildschirmmitte im 3rd-Person-Modus, Mauszeiger im Iso-Modus)
  aimPoint(player, world) {
    const cam = this.cam;
    let ray;
    if (this.mode === 'iso' && !INPUT.usingPad) ray = cam.ray(INPUT.mx, INPUT.my, window.innerWidth, window.innerHeight);
    else ray = cam.ray(window.innerWidth / 2, window.innerHeight / 2, window.innerWidth, window.innerHeight);
    // erst Gegner entlang des Strahls (Zielhilfe)
    let best = null, bt = 60;
    for (const e of G.run.entities) {
      if (!e.alive || e.team !== TEAM.ENEMY || e.targetable === false) continue;
      const cx = e.x - ray.o[0], cy = e.y + e.height * 0.55 - ray.o[1], cz = e.z - ray.o[2];
      const t = cx * ray.d[0] + cy * ray.d[1] + cz * ray.d[2];
      if (t < 1 || t > bt) continue;
      const px = ray.o[0] + ray.d[0] * t - e.x, py = ray.o[1] + ray.d[1] * t - (e.y + e.height * 0.55), pz = ray.o[2] + ray.d[2] * t - e.z;
      if (Math.hypot(px, py, pz) < e.radius + 0.6 + t * 0.01) { bt = t; best = e; }
    }
    const hit = world.raycast(ray.o[0], ray.o[1], ray.o[2], ray.d[0], ray.d[1], ray.d[2], 80);
    const wt = hit ? hit.t : 60;
    if (best && bt < wt + 0.5) return { x: best.x, y: best.y + best.height * 0.55, z: best.z, ent: best };
    const t = wt;
    return { x: ray.o[0] + ray.d[0] * t, y: ray.o[1] + ray.d[1] * t, z: ray.o[2] + ray.d[2] * t, ent: null };
  }
}
