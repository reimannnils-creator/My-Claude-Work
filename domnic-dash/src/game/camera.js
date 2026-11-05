// Kamera-Rig: Verfolgung im Lauf, Menü-Ansichten, Looping-/Boss-/QTE-/Crash-Kamerafahrten, Screenshake, FOV-Kick.
import { CAMERA, BALL_RADIUS } from '../core/config.js';
import { setBendReference } from '../core/bend.js';
import { TUNE } from './tuning.js';

// Menü-Einstellungen: dist/h = Abstand/Höhe zur Kugel, shift = seitlicher Versatz des Blickziels
// (negativ → Kugel rechts im Bild), az = Grund-Azimut, amp = Pendel-Amplitude, fov
// sx/sy (optional) = gewünschte Bildschirmposition der Kugel in NDC (-1..1, +y = oben) – unabhängig vom
// Seitenverhältnis; abgestimmt auf das UI-Layout (Kugeln: Bühne links oben, Shop/Missionen: Panel rechts).
const MENU_VIEWS = {
  main: { dist: 4.7, h: 1.25, shift: 0, lookY: 0.62, az: 0.0, amp: 0.32, fov: 52 },
  skins: { dist: 5.4, h: 0.5, sx: -0.5, sy: 0.45, az: 0.32, amp: 0.1, fov: 44 },
  shop: { dist: 5.0, h: 0.8, sx: -0.64, sy: 0.02, az: 0.3, amp: 0.12, fov: 48 },
  missions: { dist: 5.0, h: 0.9, sx: -0.64, sy: 0.02, az: 0.22, amp: 0.12, fov: 48 },
  other: { dist: 7.0, h: 2.6, shift: 0, lookY: 1.6, az: 0.15, amp: 0.25, fov: 58 },
};

export function createCameraRig(G) {
  const { E } = G;
  const cam = G.camera;
  const pos = new E.Vector3(0, 2, 6), look = new E.Vector3(0, 0.6, 0);
  const dPos = new E.Vector3(), dLook = new E.Vector3();
  const tmp = new E.Vector3(), lookArg = new E.Vector3();
  // zuletzt gesetzte Kamera-Basis (für eigene Bildschirm-Projektion, ohne Matrix-API)
  const basis = { px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 };
  const rig = {
    mode: 'menu', menuView: 'main', trauma: 0, roll: 0, fov: 52, t: 0, landY: 0, landV: 0,
    loopW: 0, bossW: 0, nudgeX: 0, kick: 0, snap: true,
  };

  const shakeOn = () => G.save.data.settings?.cameraShake !== false && !G.save.data.settings?.reducedMotion;
  rig.addTrauma = (a) => { if (shakeOn()) rig.trauma = Math.min(1, rig.trauma + a); };
  rig.land = (impact) => { if (!G.save.data.settings?.reducedMotion) rig.landV -= Math.min(4, impact); };
  rig.nudge = (dir) => { rig.nudgeX += dir * 0.25; };
  rig.fovKick = (a) => { rig.kick = Math.max(rig.kick, a); };
  rig.setMenuView = (v) => { rig.menuView = MENU_VIEWS[v] ? v : 'main'; };
  rig.setMode = (m, snap = false) => { rig.mode = m; if (snap) rig.snap = true; };

  const noise = (t, a, b, c) => Math.sin(t * a) * 0.5 + Math.sin(t * b + 1.3) * 0.3 + Math.sin(t * c + 2.1) * 0.2;
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

  function menuTarget(dt) {
    const v = MENU_VIEWS[rig.menuView] || MENU_VIEWS.main;
    const bp = G.ballPos;
    const az = v.az + Math.sin(rig.t * 0.23) * v.amp;
    // Kamera vor der Kugel (Kugel blickt im Menü zur Kamera, +Z), Strecke im Hintergrund
    dPos.set(bp.x + Math.sin(az) * v.dist, BALL_RADIUS + v.h, bp.z + Math.cos(az) * v.dist);
    // rechts-Vektor in der Ebene: (fwdX, fwdZ) → rechts = (-fwdZ, fwdX)
    let fx = bp.x - dPos.x, fz = bp.z - dPos.z;
    const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    if (v.sx !== undefined) {
      // Blickziel so versetzen, dass die Kugel bei (sx, sy) im Bild steht (passt sich dem Seitenverhältnis an)
      const D = Math.hypot(fl, dPos.y - bp.y);
      const t = Math.tan((v.fov * Math.PI) / 360), aspect = cam.aspect || 16 / 9;
      const ox = -v.sx * D * t * aspect;
      dLook.set(bp.x - fz * ox, bp.y - v.sy * D * t, bp.z + fx * ox);
    } else {
      dLook.set(bp.x, v.lookY, bp.z);
      dLook.x += -fz * v.shift; dLook.z += fx * v.shift; // shift < 0 → Blickziel links → Kugel rechts im Bild
    }
    return v.fov;
  }

  function runTarget() {
    const p = G.p, run = G.run, boss = G.boss;
    const by = Math.max(0, p.y - BALL_RADIUS);
    const air = p.launch ? 0.55 : 0.42;
    let extraH = 0, extraD = 0, lookUp = 0;
    if (boss.active && boss.phase !== 'warning') { extraH = 0.9 * rig.bossW; extraD = 1.6 * rig.bossW; lookUp = 1.7 * rig.bossW; }
    dPos.set(p.x * 0.72 + rig.nudgeX, CAMERA.height + by * air + extraH, CAMERA.distance + extraD);
    dLook.set(p.x * 0.86, 0.9 + by * 0.62 + lookUp, -CAMERA.lookAhead);
    let fov = CAMERA.fov + Math.max(0, (run.speed - 22) / 32) * 4;
    fov += (CAMERA.dashFov - CAMERA.fov) * Math.min(1, Math.max(0, (run.dashMul - 1) / 0.7));
    fov += rig.kick * 8;
    // Looping: seitliche Kamerafahrt
    if (rig.loopW > 0.001) {
      const w = rig.loopW * rig.loopW * (3 - 2 * rig.loopW);
      // vor der offenen Seite des Loopings, Blick hinein; Blickziel folgt halb der Kugel
      const bp = G.ballPos;
      // genau seitlich in Höhe der Ring-Mitte: der nahe Stützpfeiler (x ≈ 5, z = 0, bis y 6.4) verdeckt so nur den
      // Einfahrtspunkt ganz unten, die nahe Seitenschiene umschließt die Kugelbahn im Bild vollständig
      tmp.set(13, 6.0, 0.6);
      dPos.lerp(tmp, w);
      tmp.set(bp.x * 0.5, 6 + (bp.y - 6) * 0.3, -0.3 + bp.z * 0.3);
      dLook.lerp(tmp, w);
      fov += (70 - fov) * w;
    }
    return fov;
  }

  rig.update = (dt, dtReal) => {
    rig.t += dtReal;
    const st = G.state, run = G.run, boss = G.boss;
    let fov = CAMERA.fov;
    let rate = 6, rateX = 9;
    rig.loopW += ((G.sets.loop ? 1 : 0) - rig.loopW) * damp(G.sets.loop ? 5 : 3.2, dtReal);
    rig.bossW += ((boss.active && boss.phase !== 'warning' ? 1 : 0) - rig.bossW) * damp(1.5, dtReal);
    rig.kick = Math.max(0, rig.kick - dtReal * 2.2);
    rig.nudgeX *= Math.exp(-dtReal * 10);

    if (st === 'menu') { fov = menuTarget(dtReal); rate = 2.6; rateX = 2.6; }
    else if (st === 'countdown' && G.countdown && !G.countdown.resume) { fov = runTarget(); rate = 3.2; rateX = 3.2; }
    else if (run.crash || st === 'reviveOffer') {
      const bp = G.ballPos;
      dPos.set(bp.x + 3.2, 2.1, 4.6); dLook.set(bp.x, bp.y + 0.2, bp.z - 0.5); fov = 55; rate = 2.5; rateX = 2.5;
    } else if (st === 'gameover') {
      const bp = G.ballPos, a = rig.t * 0.18;
      dPos.set(bp.x + Math.sin(a) * 6, 2.5, bp.z + Math.cos(a) * 6); dLook.set(bp.x, bp.y + 0.3, bp.z); fov = 54; rate = 1.6; rateX = 1.6;
    } else if (boss.strike || boss.qte) {
      const bp = G.ballPos;
      boss.worldPos(tmp);
      if (boss.strike) { dPos.set(bp.x * 0.6 + 2.2, bp.y + 1.3, bp.z + 5.4); dLook.copy(tmp).lerp(bp, 0.45); fov = 60; rate = 5; rateX = 5; }
      else {
        // QTE: Boss in der Bildmitte unter der Wisch-Anzeige (oben), Kugel im Vordergrund unten
        // (Blick knapp über die Waagerechte → Kugel fest im unteren Drittel, Boss je nach Höhe knapp unter der Mitte)
        dPos.set(bp.x * 0.5, bp.y + 1.6, 5.5);
        dLook.set(tmp.x * 0.6 + bp.x * 0.4, bp.y + 1.6 + 0.06 * (5.5 - tmp.z), tmp.z);
        fov = 56; rate = 3; rateX = 3;
      }
    } else {
      fov = runTarget();
      if (rig.loopW > 0.05) { rate = 4; rateX = 4; }
    }

    if (rig.snap) { pos.copy(dPos); look.copy(dLook); rig.fov = fov; rig.snap = false; }
    else {
      pos.x += (dPos.x - pos.x) * damp(rateX, dtReal);
      pos.y += (dPos.y - pos.y) * damp(rate, dtReal);
      pos.z += (dPos.z - pos.z) * damp(rate, dtReal);
      look.lerp(dLook, damp(rate * 1.3, dtReal));
      rig.fov += (fov - rig.fov) * damp(4, dtReal);
    }

    // Landungs-Wackler (Feder-Dämpfer)
    rig.landV += (-rig.landY * 120 - rig.landV * 14) * dtReal;
    rig.landY += rig.landV * dtReal * 0.06;

    // Roll bei Spurwechsel
    const rollT = st === 'run' || st === 'countdown' ? -G.p.lean * 0.045 : 0;
    rig.roll += (rollT - rig.roll) * damp(8, dtReal);

    cam.position.copy(pos);
    cam.position.y += rig.landY;
    let shakeRoll = 0;
    if (rig.trauma > 0) {
      const s = rig.trauma * rig.trauma * TUNE.shakeMax;
      const t = rig.t * 32;
      cam.position.x += s * noise(t, 1.0, 2.3, 4.1);
      cam.position.y += s * noise(t, 1.3, 2.9, 3.7) * 0.8;
      shakeRoll = s * 0.12 * noise(t, 0.9, 2.1, 3.3);
      rig.trauma = Math.max(0, rig.trauma - dtReal * 1.6);
    }
    // Roll über den up-Vektor (Kamera blickt grob entlang -Z)
    const roll = rig.roll + shakeRoll;
    cam.up.set(-Math.sin(roll), Math.cos(roll), 0);
    lookArg.set(look.x, look.y + rig.landY * 0.5, look.z);
    cam.lookAt(lookArg);
    computeBasis(cam.position.x, cam.position.y, cam.position.z, lookArg.x, lookArg.y, lookArg.z);
    if (Math.abs(cam.fov - rig.fov) > 0.01) { cam.fov = rig.fov; cam.updateProjectionMatrix(); }
    setBendReference(cam.position.z, 5.0);
  };

  function computeBasis(px, py, pz, lx, ly, lz) {
    let fx = lx - px, fy = ly - py, fz = lz - pz;
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    // rechts = f × (0,1,0) = (-fz, 0, fx)
    let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    // oben = r × f
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    Object.assign(basis, { px, py, pz, fx, fy, fz, rx, ry: 0, rz, ux, uy, uz });
  }

  /** Projiziert einen Weltpunkt auf den Bildschirm (CSS-Pixel). null, wenn hinter der Kamera. */
  rig.project = (x, y, z) => {
    const b = basis;
    const dx = x - b.px, dy = y - b.py, dz = z - b.pz;
    const cz = dx * b.fx + dy * b.fy + dz * b.fz;
    if (cz <= 0.05) return null;
    const cx = dx * b.rx + dz * b.rz;
    const cy = dx * b.ux + dy * b.uy + dz * b.uz;
    const t = Math.tan((cam.fov * Math.PI) / 360);
    const w = window.innerWidth, h = window.innerHeight, aspect = cam.aspect || w / h;
    const nx = cx / (cz * t * aspect), ny = cy / (cz * t);
    return { x: (nx * 0.5 + 0.5) * w, y: (-ny * 0.5 + 0.5) * h };
  };

  return rig;
}
