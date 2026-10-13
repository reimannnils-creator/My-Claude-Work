// Kamerasteuerung: 3rd-Person (Standard), Isometrisch, Kino (Cutscenes).

class CameraController {
  constructor(cam) {
    this.cam = cam;
    this.mode = 'third'; // 'third' | 'iso'
    this.yaw = Math.PI; this.pitch = 0.42; this.dist = 7.5; this.distT = 7.5;
    this.isoYaw = Math.PI * 0.75; this.isoPitch = 0.92; this.isoDist = 17;
    this.pos = [0, 10, 10]; this.tgt = [0, 0, 0]; this.aim = 0;
    this.cine = null; // {pos, target, fov, roll}
    this.fov = 55; this.shakeT = 0; this.blend = 0; this.blendFrom = null;
  }
  setMode(m) { this.mode = m; }
  // Vorwärtsrichtung (für Bewegung relativ zur Kamera)
  moveBasis() {
    const y = this.mode === 'iso' ? this.isoYaw : this.yaw;
    return { fx: -Math.sin(y), fz: -Math.cos(y), rx: Math.cos(y), rz: -Math.sin(y) };
  }
  update(dt, player, world) {
    const cam = this.cam, S = G.settings || {};
    if (this.cine) {
      const c = this.cine;
      cam.pos = c.pos.slice(); cam.target = c.target.slice(); cam.fov = (c.fov || 50) * Math.PI / 180; cam.roll = c.roll || 0;
      this.pos = cam.pos.slice(); this.tgt = cam.target.slice();
      this.applyShake(dt);
      return;
    }
    cam.roll = 0;
    if (!player) return;
    const sens = (S.sens || 1) * 0.0026;
    if (this.mode === 'third') {
      if (INPUT.locked || INPUT.usingPad) {
        this.yaw -= INPUT.dx * sens; this.pitch += INPUT.dy * sens * (S.invertY ? -1 : 1);
        this.yaw -= INPUT.padLook[0] * dt * 2.6 * (S.sens || 1); this.pitch += INPUT.padLook[1] * dt * 1.8 * (S.sens || 1) * (S.invertY ? -1 : 1);
      }
      this.pitch = clamp(this.pitch, -0.35, 1.25);
      if (INPUT.wheel) this.distT = clamp(this.distT + INPUT.wheel * 0.8, 3.5, 13);
      this.aim = lerp(this.aim, player.aiming ? 1 : 0, 1 - Math.exp(-dt * 10));
      const dist = lerp(this.distT, 3.6, this.aim);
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
      cam.fov = lerp(S.fov || 62, 48, this.aim) * Math.PI / 180;
    } else {
      if (INPUT.wheel) this.isoDist = clamp(this.isoDist + INPUT.wheel * 1.2, 10, 28);
      const cp = Math.cos(this.isoPitch), sp = Math.sin(this.isoPitch);
      const back = [Math.sin(this.isoYaw) * cp, sp, Math.cos(this.isoYaw) * cp];
      const tx = player.x, ty = player.y + 0.8 - (player.stepY || 0), tz = player.z;
      const k = 1 - Math.exp(-dt * 7);
      this.tgt = [lerp(this.tgt[0], tx, k), lerp(this.tgt[1], ty, k), lerp(this.tgt[2], tz, k)];
      if (Math.hypot(this.tgt[0] - tx, this.tgt[2] - tz) > 10) this.tgt = [tx, ty, tz];
      this.pos = [this.tgt[0] + back[0] * this.isoDist, this.tgt[1] + back[1] * this.isoDist, this.tgt[2] + back[2] * this.isoDist];
      cam.pos = this.pos.slice(); cam.target = this.tgt.slice(); cam.fov = 38 * Math.PI / 180;
    }
    // Übergang aus Cutscene
    if (this.blend > 0 && this.blendFrom) {
      const b = easeInOut(this.blend);
      cam.pos = V3.lerp(cam.pos, this.blendFrom.pos, b); cam.target = V3.lerp(cam.target, this.blendFrom.target, b);
      this.blend = Math.max(0, this.blend - dt * 1.5);
    }
    this.applyShake(dt);
  }
  applyShake(dt) {
    const s = G.shake * ((G.settings && G.settings.shake === false) ? 0 : 1);
    if (s > 0.001) {
      const t = G.time * 40;
      const ox = (valueNoise2(t, 0, 1) - 0.5) * s, oy = (valueNoise2(t, 5, 2) - 0.5) * s, oz = (valueNoise2(t, 9, 3) - 0.5) * s;
      this.cam.pos = [this.cam.pos[0] + ox, this.cam.pos[1] + oy, this.cam.pos[2] + oz];
    }
    G.shake = Math.max(0, G.shake - dt * 1.8);
  }
  startCine(c) { this.cine = c; }
  endCine() { if (this.cine) { this.blendFrom = { pos: this.cine.pos.slice(), target: this.cine.target.slice() }; this.blend = 1; } this.cine = null; }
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
