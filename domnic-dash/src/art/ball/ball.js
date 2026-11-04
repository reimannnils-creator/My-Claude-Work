// Domnic Dash – Kugel/Charakter (Implementierung). Öffentliche API über ./index.js:
//   createBall(skinId) → { object3d, setSkin(id), update(dt, st), dispose() }
//   renderSkinThumbnails(renderer, ids, size) → Promise<Map<id, dataURL>>
//
// Aufbau (object3d = Kugelmitte, GAMEPLAY setzt nur position):
//   object3d ─ squashG (Radius-Skalierung, Squash & Stretch, Menü-Hüpfer)
//            │   └ leanG (Lenk-Neigung, Homing-Haltung)
//            │       └ trickG (Trick-Drehungen)
//            │           ├ rollG ─ shell (rollende Hülle, Skin-Material, wirft Schatten)
//            │           ├ face  (nicht rollend: Visor + Augen vorn, Rücklicht hinten)
//            │           └ extrasG (Korona / Schatten-Aura)
//            ├ fxRoot (Schild, Dash, Magnet, x2, Homing-Ring, Schrumpf-Ring)
//            └ trail (Weltraum-Band, wandert mit st.scroll)
import * as E from '../../engine/index.js';
import { BALL_RADIUS, BALL_RADIUS_SHRUNK } from '../../core/config.js';
import { U, makeShellMaterial } from './shell.js';
import { SKIN_ART } from './skinDefs.js';
import { createFaceMaterial, applyFaceConfig, getFaceGeometry } from './face.js';
import { createExtra } from './extras.js';
import { createBallFX } from './fx.js';
import { createTrail } from './trail.js';

export { SKIN_ART };

const TAU = Math.PI * 2;
const MAX_ROLL_W = 15;          // sichtbare Roll-Winkelgeschwindigkeit (rad/s) – darüber wird gedeckelt (gegen Stroboskop)
const DEFAULT_ST = {};

// ─── geteilte Ressourcen ───
const shellCache = new Map();
let shellGeo = null;
function getShellGeometry() {
  if (!shellGeo) shellGeo = E.geo.sphere(1, 96, 64);
  return shellGeo;
}
export function getShellMaterial(id) {
  const key = SKIN_ART[id] ? id : 'domnic';
  let m = shellCache.get(key);
  if (!m) {
    const art = SKIN_ART[key];
    m = makeShellMaterial({ id: key, ...art.shell });
    shellCache.set(key, m);
  }
  return m;
}

let globalTime = 0;
function damp(cur, target, rate, dt) { return target + (cur - target) * Math.exp(-rate * dt); }
function smooth01(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

/** Radius der Kugel für einen Schrumpf-Wert (0..1) – hilfreich für GAMEPLAY (position.y am Boden). */
export function ballRadius(shrink = 0) { return BALL_RADIUS + (BALL_RADIUS_SHRUNK - BALL_RADIUS) * smooth01(shrink); }

export function createBall(skinId = 'domnic') {
  const object3d = new E.Group();
  object3d.name = 'ball';
  const squashG = new E.Group();
  const leanG = new E.Group();
  const trickG = new E.Group();
  const rollG = new E.Group();
  const extrasG = new E.Group();
  object3d.add(squashG);
  squashG.add(leanG);
  leanG.add(trickG);
  trickG.add(rollG, extrasG);

  const shell = new E.Mesh(getShellGeometry(), getShellMaterial(skinId));
  shell.castShadow = true;
  shell.receiveShadow = false;
  shell.name = 'ball-shell';
  rollG.add(shell);

  const { material: faceMat, uniforms: faceU } = createFaceMaterial(U.time);
  const face = new E.Mesh(getFaceGeometry(), faceMat);
  face.renderOrder = 1;
  face.name = 'ball-face';
  trickG.add(face);

  const fxRoot = new E.Group();
  fxRoot.name = 'ball-fx-root';
  object3d.add(fxRoot);
  const fx = createBallFX(U.time);
  fxRoot.add(fx.group);

  const trail = createTrail(U.time);
  object3d.add(trail.mesh);

  // ─── Zustand ───
  let skin = null;
  let art = SKIN_ART.domnic;
  const extrasPool = new Map();
  let localTime = 0;
  let roll = 0, menuRollBase = -0.35;
  let R = BALL_RADIUS, shrinkS = 0;
  let sq = 0, sqv = 0, prevAir = false, prevY = null, vy = 0;
  let leanS = 0, homingS = 0;
  let trickKind = null, trickT = 0, trickActive = false, lastTrickInput = null;
  let blinkT = 1.5, blinkPhase = -1, doubleBlink = false;
  const look = new E.Vector2(), lookTarget = new E.Vector2();
  let saccadeT = 0;
  const mood = [0, 0, 0, 0];
  const moodTarget = [0, 0, 0, 0];
  let rearPhase = 0, invulnClock = 0;
  let hopT = 2.0, hopPhase = -1;
  let menuHappyT = 0;

  function setSkin(id) {
    const key = SKIN_ART[id] ? id : 'domnic';
    if (key === skin) return;
    skin = key;
    art = SKIN_ART[key];
    shell.material = getShellMaterial(key);
    applyFaceConfig(faceU, art.face, art.accent);
    // Extras austauschen (pro Instanz gepoolt)
    for (let i = extrasG.children.length - 1; i >= 0; i--) extrasG.remove(extrasG.children[i]);
    for (const kind of art.extras || []) {
      let e = extrasPool.get(kind);
      if (!e) { e = createExtra(kind); extrasPool.set(kind, e); }
      extrasG.add(e);
    }
    trail.setColors(art.accent, art.accent2);
    fx.setAccent(art.accent, art.accent2);
  }
  setSkin(skinId);

  function update(dt, st = DEFAULT_ST) {
    if (!(dt >= 0)) dt = 0;
    dt = Math.min(dt, 0.1);
    localTime += dt;
    // st.noClock: diese Instanz treibt die gemeinsame Shader-Uhr nicht (z. B. Vorschaubild-Kugel)
    if (!st.noClock) {
      if (localTime > globalTime) globalTime = localTime;
      U.time.value = globalTime % 3600;
    }
    const t = localTime;
    const menu = !!st.menu;
    const speed = st.speed || 0;
    const scroll = st.scroll ?? speed * dt;

    // ── Radius / Schrumpfen ──
    shrinkS = damp(shrinkS, st.shrink || 0, 18, dt);
    R = ballRadius(shrinkS);

    // ── Rollen ──
    const homingOn = !!st.homing;
    homingS = damp(homingS, homingOn ? 1 : 0, homingOn ? 14 : 6, dt);
    let w = 0;
    if (menu) {
      menuRollBase = damp(menuRollBase, -0.35, 2, dt);
      roll = damp(roll, menuRollBase + 0.12 * Math.sin(t * 0.6), 3, dt);
    } else {
      const wPhys = speed / Math.max(R, 0.05);
      w = MAX_ROLL_W * Math.tanh(wPhys / MAX_ROLL_W) + homingS * 14;
      roll -= w * dt;
      if (roll < -TAU * 64) roll += TAU * 64;
      menuRollBase = roll - Math.round(roll / TAU) * TAU;
    }
    rollG.rotation.x = roll;
    const blur = Math.min(0.8, Math.abs(w) * Math.max(dt, 1 / 120) * 0.7);
    U.blur.value = blur;
    U.blurN.value = blur < 0.05 ? 1 : Math.min(5, 2 + Math.floor(blur / 0.08));

    // ── Squash & Stretch ──
    let air = !!st.airborne;
    let hopY = 0;
    if (menu) {
      hopT -= dt;
      if (hopPhase < 0 && hopT <= 0) { hopPhase = 0; hopT = 2.6 + Math.random() * 2.2; }
      if (hopPhase >= 0) {
        hopPhase += dt / 0.42;
        if (hopPhase >= 1) { hopPhase = -1; menuHappyT = 0.9; } else { hopY = 4 * 0.13 * hopPhase * (1 - hopPhase); air = true; }
      }
    }
    const y = object3d.position.y;
    if (prevY !== null && dt > 0) vy = damp(vy, (y - prevY) / dt, 20, dt);
    prevY = y;
    if (air && !prevAir) sqv -= menu ? 3.5 : 6.5;
    if (!air && prevAir) sqv += menu ? 5.0 : 7.5 + Math.min(4, Math.abs(vy) * 0.25);
    prevAir = air;
    const sqTarget = air && !menu ? -Math.min(0.1, Math.abs(vy) * 0.008) : 0;
    const acc = -260 * (sq - sqTarget) - 15 * sqv;
    sqv += acc * dt;
    sq += sqv * dt;
    sq = Math.max(-0.28, Math.min(0.32, sq));
    const sy = 1 - sq, sxz = 1 + sq * 0.5;
    squashG.scale.set(R * sxz, R * sy, R * sxz);
    const hurt = st.hurt || 0;
    squashG.position.set(hurt > 0.02 ? (Math.random() - 0.5) * hurt * 0.07 : 0, (sy - 1) * R + hopY, 0);

    // ── Neigung / Haltung ──
    leanS = damp(leanS, Math.max(-1, Math.min(1, st.lean || 0)), 12, dt);
    if (menu) {
      leanG.rotation.set(0.04 * Math.sin(t * 0.9), 0.16 * Math.sin(t * 0.45) + look.x * 0.12, 0.05 * Math.sin(t * 1.1));
    } else {
      leanG.rotation.set(-homingS * 0.35 - 0.05, -leanS * 0.32, -leanS * 0.22);
    }

    // ── Tricks ──
    const tr = st.trick || null;
    if (tr && tr !== lastTrickInput) { trickKind = tr; trickT = 0; trickActive = true; }
    lastTrickInput = tr;
    trickG.rotation.set(0, 0, 0);
    if (trickActive) {
      trickT += dt / 0.55;
      if (trickT >= 1) {
        if (tr && tr === trickKind) trickT -= 1; // gedrückt halten → weiterdrehen
        else { trickActive = false; trickT = 1; }
      }
      const a = trickActive ? easeInOut(Math.min(1, trickT)) * TAU : 0;
      switch (trickKind) {
        case 'flipF': trickG.rotation.x = -a; break;
        case 'flipB': trickG.rotation.x = a; break;
        case 'spinL': trickG.rotation.y = a; break;
        case 'spinR': trickG.rotation.y = -a; break;
        case 'twirl': trickG.rotation.z = a; trickG.rotation.y = Math.sin(a * 0.5) * 0.6; break;
        default: break;
      }
    }

    // ── Gesicht: Stimmung, Blinzeln, Blick ──
    let m = st.mood || 'normal';
    if (hurt > 0.3) m = 'hurt';
    else if (m === 'normal') {
      if (homingOn || st.dash) m = 'focused';
      else if (menu && menuHappyT > 0) m = 'happy';
      else if (trickActive) m = 'happy';
    }
    menuHappyT -= dt;
    moodTarget[0] = m === 'happy' ? 1 : 0;
    moodTarget[1] = m === 'hurt' ? 1 : 0;
    moodTarget[2] = m === 'focused' ? 1 : 0;
    moodTarget[3] = m === 'dizzy' ? 1 : 0;
    for (let i = 0; i < 4; i++) mood[i] = damp(mood[i], moodTarget[i], 12, dt);
    faceU.uMood.value.set(mood[0], mood[1], mood[2], mood[3]);

    blinkT -= dt;
    if (blinkPhase < 0 && blinkT <= 0) {
      blinkPhase = 0;
      doubleBlink = Math.random() < 0.18;
      blinkT = 1.8 + Math.random() * 3.4;
    }
    let blink = 0;
    if (blinkPhase >= 0) {
      blinkPhase += dt / 0.15;
      blink = Math.sin(Math.min(1, blinkPhase) * Math.PI);
      if (blinkPhase >= 1) {
        if (doubleBlink) { doubleBlink = false; blinkPhase = 0; } else blinkPhase = -1;
      }
    }
    if (m === 'dizzy' || m === 'hurt') blink *= 0.3;
    if (st.blink !== undefined) blink = st.blink;   // optionale Vorgabe (z. B. Vorschaubilder)
    faceU.uBlink.value = blink;

    if (menu) {
      saccadeT -= dt;
      if (saccadeT <= 0) {
        saccadeT = 0.9 + Math.random() * 2.2;
        const r = Math.random();
        if (r < 0.45) lookTarget.set(0, 0); else lookTarget.set((Math.random() * 2 - 1) * 0.9, (Math.random() * 2 - 1) * 0.6);
      }
    } else {
      lookTarget.set(leanS * 0.95, homingOn ? -0.3 : 0);
    }
    if (st.lookX !== undefined) lookTarget.x = st.lookX;
    if (st.lookY !== undefined) lookTarget.y = st.lookY;
    look.x = damp(look.x, lookTarget.x, 16, dt);
    look.y = damp(look.y, lookTarget.y, 16, dt);
    faceU.uLook.value.copy(look);

    // ── Rücklicht ──
    const dashLv = fx.levels.dash;
    rearPhase = (rearPhase + dt * (1.5 + speed * 0.12)) % 7;
    faceU.uRear.value.set(0.75 + 0.35 * Math.min(1, speed / 40), rearPhase - 1.0, dashLv, Math.sin(t * 4));
    faceU.uFaceGlow.value = 1 + dashLv * 0.25;
    faceU.uHurtF.value = hurt;

    // ── globale Shader-Werte ──
    U.hurt.value = hurt;
    U.glow.value = 1 + 0.35 * dashLv;

    // ── Unverwundbarkeits-Blinken ──
    let bodyVisible = true;
    if (st.invuln) { invulnClock += dt; bodyVisible = (invulnClock * 12) % 1 < 0.62; } else invulnClock = 0;
    shell.visible = face.visible = extrasG.visible = bodyVisible;

    // ── Effekte ──
    fxRoot.position.copy(squashG.position);
    fxRoot.scale.setScalar(R);
    fx.update(dt, st, roll, t);

    // ── Trail ── (Weltraum: Drehung von object3d ausgleichen, falls GAMEPLAY es dreht)
    trail.mesh.rotation.set(-object3d.rotation.x, -object3d.rotation.y, -object3d.rotation.z);
    const p = object3d.position;
    const anchorY = p.y + squashG.position.y - R * 0.4;
    trail.update(dt, menu ? 0 : scroll, p.x, anchorY, p.z, p.x, p.y, p.z,
      !menu && speed > 2, 4.2 + 3.0 * dashLv, R * (0.85 + 0.5 * dashLv), 1.1 + 0.6 * dashLv);
  }

  function dispose() {
    faceMat.dispose();
    fx.dispose();
    trail.dispose();
    object3d.removeFromParent();
  }

  return {
    object3d,
    setSkin,
    update,
    dispose,
    get skin() { return skin; },
    get radius() { return R; },
    /** Optional: alle Effekt-Shader vorab kompilieren (vermeidet Ruckler beim ersten Schild/Dash). */
    warmup(renderer, scene, camera) {
      const vis = [];
      fx.group.traverse((o) => { vis.push([o, o.visible]); o.visible = true; });
      vis.push([trail.mesh, trail.mesh.visible]); trail.mesh.visible = true;
      try { renderer.compile(scene, camera); } finally { for (const [o, v] of vis) o.visible = v; }
    },
    /** Optional: alle 13 Skin-Shader vorab kompilieren (z. B. im Ladebildschirm). */
    warmupSkins(renderer, scene, camera) {
      const cur = skin;
      for (const id of Object.keys(SKIN_ART)) { shell.material = getShellMaterial(id); renderer.compile(scene, camera); }
      skin = null; setSkin(cur);
    },
  };
}
