// Boss "VEKTOR" (eigenes Design): schwebende Kampfmaschine mit gepanzertem Kern, großer roter
// Linse, rotierendem Panzer-Iris-Ring, zwei Kanonen-Armen und Triebwerken.
// Dazu: boss_mine, boss_laser, homing_reticle.
import * as THREE from 'three';
import { BEND_GLSL, bendUniform } from '../../core/bend.js';
import { TRACK_HALF_WIDTH } from '../../core/config.js';
import { createEmitter } from '../../fx/particles.js';
import {
  cached, Parts, roundedBox, extrudeShape, polyShape, crystalGeo,
  glowMat, metalMat, darkMat, chromeMat, stripeMat, lin,
} from './common.js';

// ---------------------------------------------------------------- Platzhalter-Materialien (werden pro Instanz ersetzt)
const ROLE = {
  armor: new THREE.MeshStandardMaterial({ name: 'armor' }),
  hull: new THREE.MeshStandardMaterial({ name: 'hull' }),
  glow: new THREE.MeshBasicMaterial({ name: 'glow' }),
  dark: new THREE.MeshStandardMaterial({ name: 'dark' }),
  flame: new THREE.MeshBasicMaterial({ name: 'flame' }),
};
const CRIM = '#a3142a', CRIM2 = '#c8243a', GUN = '#2a2e38', GUN2 = '#454b58', HOT = '#ff3a12', AMBER = '#ff9a2a';

function octagon(r) {
  const pts = [];
  for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i / 8) * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return polyShape(pts);
}
function sector(ri, ro, a0, a1) {
  const s = new THREE.Shape();
  s.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
  s.absarc(0, 0, ro, a0, a1, false);
  s.lineTo(Math.cos(a1) * ri, Math.sin(a1) * ri);
  s.absarc(0, 0, ri, a1, a0, true);
  s.closePath();
  return s;
}

function hullParts() {
  const P = new Parts();
  const A = ROLE.armor, H = ROLE.hull, G = ROLE.glow, D = ROLE.dark;
  // Kern
  P.add(extrudeShape(octagon(1.12), 1.9, 0.16, 3), H, { c: GUN });
  P.add(new THREE.CylinderGeometry(0.74, 0.74, 0.12, 48).rotateX(Math.PI / 2), D, { p: [0, 0, 0.93], c: '#0b0c10' });
  P.add(new THREE.TorusGeometry(0.8, 0.08, 12, 64), H, { p: [0, 0, 0.98], c: GUN2 });
  P.add(new THREE.TorusGeometry(0.86, 0.018, 6, 64), G, { p: [0, 0, 1.0], c: HOT, k: 3 });
  // Rückenflosse
  const fin = polyShape([[-0.95, 0], [0.55, 0], [0.15, 0.62], [-0.55, 0.78], [-0.95, 0.5]]);
  const fg = extrudeShape(fin, 0.16, 0.04, 2); fg.rotateY(-Math.PI / 2);
  P.add(fg, A, { p: [0, 1.0, -0.1], c: CRIM });
  P.add(roundedBox(0.03, 0.05, 1.2, 0.01, 1), G, { p: [0, 1.62, -0.4], r: [0.22, 0, 0], c: HOT, k: 3 });
  // Schultern
  for (const s of [-1, 1]) {
    P.add(roundedBox(0.72, 1.06, 1.5, 0.2, 3), A, { p: [s * 1.22, 0, -0.05], c: CRIM });
    P.add(roundedBox(0.5, 0.36, 0.06, 0.03, 2), stripeMat('#ffc21e', '#141414'), { p: [s * 1.22, 0.22, 0.71], c: '#ffffff', uvs: 3 });
    P.add(roundedBox(0.05, 0.05, 1.3, 0.02, 1), G, { p: [s * 1.585, -0.3, -0.05], c: HOT, k: 3 });
    P.add(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 20).rotateZ(Math.PI / 2), H, { p: [s * 1.75, 0, 0], c: GUN2 });
    P.add(new THREE.SphereGeometry(0.06, 10, 8), G, { p: [s * 1.22, 0.56, 0.4], c: '#ff2020', k: 4 });
    // Dampf-Ventile oben
    for (let i = 0; i < 3; i++) P.add(roundedBox(0.36, 0.03, 0.06, 0.01, 1), G, { p: [s * 0.55, 1.08, -0.5 + i * 0.16], c: HOT, k: 1.6 });
  }
  // Kinn / Unterkiefer
  P.add(roundedBox(1.1, 0.3, 0.5, 0.12, 3), A, { p: [0, -0.92, 0.6], c: CRIM2 });
  for (let i = 0; i < 5; i++) P.add(roundedBox(0.1, 0.06, 0.04, 0.015, 1), G, { p: [-0.3 + i * 0.15, -0.92, 0.86], c: AMBER, k: 2.4 });
  // Heck-Triebwerksblock
  P.add(roundedBox(1.7, 1.1, 0.6, 0.16, 3), D, { p: [0, 0.05, -1.15], c: '#1d2028' });
  for (const s of [-1, 1]) {
    P.add(new THREE.CylinderGeometry(0.28, 0.32, 0.2, 24).rotateX(Math.PI / 2), H, { p: [s * 0.45, 0.05, -1.5], c: GUN2 });
    P.add(new THREE.CircleGeometry(0.22, 24).rotateY(Math.PI), G, { p: [s * 0.45, 0.05, -1.61], c: AMBER, k: 3.5 });
  }
  // Unterseite: Triebwerks-Gondeln
  for (const s of [-1, 1]) {
    P.add(new THREE.CylinderGeometry(0.3, 0.24, 0.62, 24), H, { p: [s * 0.68, -1.05, -0.25], c: GUN2 });
    P.add(new THREE.TorusGeometry(0.23, 0.035, 8, 24).rotateX(Math.PI / 2), G, { p: [s * 0.68, -1.37, -0.25], c: AMBER, k: 3 });
  }
  // Antennen
  P.add(new THREE.CylinderGeometry(0.015, 0.02, 0.6, 6), metalMat(), { p: [0.35, 1.35, -0.6], r: [-0.3, 0, 0.2], c: '#9aa0aa' });
  P.add(new THREE.SphereGeometry(0.04, 8, 6), G, { p: [0.41, 1.63, -0.69], c: '#ff2020', k: 4 });
  return P;
}
function irisPlateParts() {
  const P = new Parts();
  const g = extrudeShape(sector(0.9, 1.2, -0.42, 0.42), 0.22, 0.045, 2, 10);
  P.add(g, ROLE.armor, { c: CRIM2 });
  const edge = extrudeShape(sector(1.13, 1.17, -0.38, 0.38), 0.03, 0, 1, 10);
  P.add(edge, ROLE.glow, { p: [0, 0, 0.13], c: HOT, k: 2.6 });
  P.add(roundedBox(0.12, 0.08, 0.05, 0.02, 1), ROLE.dark, { p: [1.0, 0, 0.12], c: '#14151a' });
  return P;
}
function armParts() {
  const P = new Parts();
  const A = ROLE.armor, H = ROLE.hull, G = ROLE.glow;
  P.add(new THREE.SphereGeometry(0.38, 24, 16), H, { c: GUN2 });
  P.add(roundedBox(0.62, 0.68, 1.75, 0.18, 3), A, { p: [0.55, 0, 0.3], c: CRIM });
  P.add(roundedBox(0.66, 0.2, 0.9, 0.06, 2), stripeMat('#ffc21e', '#141414'), { p: [0.55, 0.28, 0.2], c: '#ffffff', uvs: 3 });
  P.add(roundedBox(0.04, 0.05, 1.5, 0.015, 1), G, { p: [0.87, -0.12, 0.3], c: HOT, k: 3 });
  P.add(roundedBox(0.04, 0.05, 1.5, 0.015, 1), G, { p: [0.23, -0.12, 0.3], c: HOT, k: 3 });
  return P;
}
function barrelParts() {
  const P = new Parts();
  const H = ROLE.hull, G = ROLE.glow, D = ROLE.dark;
  P.add(new THREE.CylinderGeometry(0.17, 0.2, 1.15, 24).rotateX(Math.PI / 2), H, { p: [0, 0, 0.55], c: GUN });
  for (let i = 0; i < 3; i++) P.add(new THREE.TorusGeometry(0.21, 0.035, 8, 24), D, { p: [0, 0, 0.25 + i * 0.22], c: '#14151a' });
  P.add(new THREE.TorusGeometry(0.2, 0.05, 10, 28), H, { p: [0, 0, 1.14], c: GUN2 });
  P.add(new THREE.TorusGeometry(0.15, 0.025, 8, 28), G, { p: [0, 0, 1.18], c: HOT, k: 3.4 });
  P.add(new THREE.CircleGeometry(0.14, 24), G, { p: [0, 0, 1.1], c: '#ff6a2a', k: 2.2 });
  return P;
}
function flameGeo() {
  return cached('geo|bossFlame', () => {
    const g = new THREE.ConeGeometry(0.21, 1.1, 20, 4, true);
    g.rotateX(Math.PI); // Spitze nach unten
    g.translate(0, -0.55, 0);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c1 = lin('#fff1b0', 3.2), c2 = lin('#ff5a12', 1.6);
    for (let i = 0; i < n; i++) {
      const t = Math.min(1, -g.attributes.position.getY(i) / 1.1);
      const k = (1 - t) * (1 - t);
      col[i * 3] = (c1.r * (1 - t) + c2.r * t) * k; col[i * 3 + 1] = (c1.g * (1 - t) + c2.g * t) * k; col[i * 3 + 2] = (c1.b * (1 - t) + c2.b * t) * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
}
function irisTexture() {
  return cached('tex|bossIris', () => {
    const W = 64, Hh = 64, data = new Uint8Array(W * Hh * 4);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const f = 1 - y / (Hh - 1); // 0 = Mitte, 1 = Rand
      const u = x / W;
      let r, g, b;
      if (f < 0.13) { r = 1; g = 0.92; b = 0.8; }
      else if (f < 0.21) { r = 0.14; g = 0.0; b = 0.0; }
      else if (f < 0.62) {
        const st = 0.72 + 0.28 * Math.sin(u * Math.PI * 2 * 26 + Math.sin(u * 40) * 0.6);
        const grad = 1 - (f - 0.21) / 0.41 * 0.5;
        r = 1 * st * grad; g = 0.22 * st * grad; b = 0.06 * st * grad;
      } else if (f < 0.7) { r = 0.12; g = 0.01; b = 0.0; }
      else { const k = 1 - (f - 0.7) / 0.3 * 0.55; r = 0.75 * k; g = 0.06 * k; b = 0.03 * k; }
      const i = (y * W + x) * 4;
      data[i] = r * 255; data[i + 1] = g * 255; data[i + 2] = b * 255; data[i + 3] = 255;
    }
    const t = new THREE.DataTexture(data, W, Hh);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });
}
function lensGeo() {
  return cached('geo|bossLens', () => {
    const r = 0.9, th = 0.86;
    const g = new THREE.SphereGeometry(r, 48, 18, 0, Math.PI * 2, 0, th);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, -r * Math.cos(th));
    return g;
  });
}

function instMeshes(key, buildFn, parent, map) {
  const built = cached('parts|boss|' + key, () => buildFn().build());
  for (const { geometry, material } of built) {
    const m = new THREE.Mesh(geometry, map.get(material) || material);
    const glow = material === ROLE.glow || material === ROLE.flame;
    m.castShadow = !glow;
    parent.add(m);
  }
}

export const BOSS_STATES = ['idle', 'attack', 'charge', 'hurt', 'overheat', 'defeated'];

export function makeBoss() {
  // Instanz-Materialien (Zustände ändern Emissive/Farben)
  const armor = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: '#ff2200', emissiveIntensity: 0 });
  const hull = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85, emissive: '#ff3300', emissiveIntensity: 0 });
  const dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true }); glow.userData.glow = true;
  const flame = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); flame.userData.glow = true;
  const lens = new THREE.MeshPhysicalMaterial({ color: '#1a0000', emissive: '#ffffff', emissiveMap: irisTexture(), emissiveIntensity: 2.6, roughness: 0.05, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.02 });
  const chargeMat = new THREE.MeshBasicMaterial({ color: lin('#ffd9a0', 4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); chargeMat.userData.glow = true;
  const map = new Map([[ROLE.armor, armor], [ROLE.hull, hull], [ROLE.glow, glow], [ROLE.dark, dark], [ROLE.flame, flame]]);
  const ownMaterials = [armor, hull, dark, glow, flame, lens, chargeMat];

  const root = new THREE.Group();
  root.name = 'boss_vektor';
  const rig = new THREE.Group(); root.add(rig);
  instMeshes('hull', hullParts, rig, map);

  // Linse / Auge
  const eye = new THREE.Group(); eye.position.set(0, 0, 0.93); rig.add(eye);
  const lensMesh = new THREE.Mesh(lensGeo(), lens); eye.add(lensMesh);
  const weakPoint = new THREE.Object3D(); weakPoint.name = 'weakPoint'; weakPoint.position.set(0, 0, 0.32); eye.add(weakPoint);

  // Panzer-Iris-Ring (6 Platten), rotiert um Z
  const ring = new THREE.Group(); ring.position.z = 0.98; rig.add(ring);
  const plates = [];
  for (let i = 0; i < 6; i++) {
    const holder = new THREE.Group(); holder.rotation.z = (i / 6) * Math.PI * 2;
    const plate = new THREE.Group(); holder.add(plate);
    instMeshes('plate', irisPlateParts, plate, map);
    ring.add(holder);
    plates.push({ holder, plate, vel: new THREE.Vector3(), spin: new THREE.Vector3() });
  }

  // Kanonen-Arme
  const arms = [], muzzles = [], chargeOrbs = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * 2.05, 0, 0); rig.add(pivot);
    const inner = new THREE.Group(); inner.scale.x = s; pivot.add(inner);
    instMeshes('arm', armParts, inner, map);
    const barrel = new THREE.Group(); barrel.position.set(0.55, -0.05, 1.05); inner.add(barrel);
    instMeshes('barrel', barrelParts, barrel, map);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, 1.3); barrel.add(muzzle);
    const orb = new THREE.Mesh(cached('geo|bossOrb', () => new THREE.SphereGeometry(0.24, 20, 14)), chargeMat);
    orb.position.set(0, 0, 1.25); orb.scale.setScalar(0.001); barrel.add(orb);
    arms.push({ pivot, barrel, s }); muzzles.push(muzzle); chargeOrbs.push(orb);
  }

  // Triebwerks-Flammen
  const flames = [];
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(flameGeo(), flame);
    f.position.set(s * 0.68, -1.38, -0.25);
    f.renderOrder = 3;
    rig.add(f); flames.push(f);
  }

  // Lokale Partikel (Funken, Dampf, Rauch)
  const em = createEmitter(400);
  rig.add(em.group);

  let state = 'idle', stateT = 0, plateSpin = 0, plateOpen = 0, charge = 0, recoil = [0, 0], damage = 0;
  let spinAngle = 0;
  const glowBase = 1;
  const tmp = new THREE.Vector3();

  function spawnSpark(x, y, z, n = 6) {
    for (let i = 0; i < n; i++) {
      const vx = (Math.random() - 0.5) * 8, vy = Math.random() * 6, vz = Math.random() * 5;
      em.add.spawn({ x, y, z, vx, vy, vz, life: 0.3 + Math.random() * 0.4, size0: 0.08, size1: 0.03, r: 3, g: 1.6, b: 0.5, a: 1, shape: 1, aux: 1.3, grav: 14, drag: 0.6 });
    }
    em.add.spawn({ x, y, z, life: 0.1, size0: 0.9, size1: 1.2, r: 3, g: 2, b: 1, a: 1, shape: 0 });
  }
  function spawnSteam(x, y, z) {
    em.norm.spawn({ x, y, z, vx: (Math.random() - 0.5) * 0.6, vy: 2 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 0.6, life: 0.9 + Math.random() * 0.6, size0: 0.35, size1: 1.6, r: 0.92, g: 0.92, b: 0.95, a: 0.5, shape: 3, rot: Math.random() * 6, spin: 0.8, grav: -0.5, drag: 1.2, fade: 1 });
  }
  function spawnSmoke(x, y, z) {
    em.norm.spawn({ x, y, z, vx: (Math.random() - 0.5) * 0.8, vy: 1.2 + Math.random(), vz: -0.5 - Math.random(), life: 1.4 + Math.random() * 0.8, size0: 0.5, size1: 2.2, r: 0.16, g: 0.14, b: 0.15, a: 0.7, shape: 3, rot: Math.random() * 6, spin: 0.6, grav: -0.8, drag: 1, fade: 1 });
  }

  function resetPose() {
    rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0);
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i];
      p.plate.position.set(0, 0, 0); p.plate.rotation.set(0, 0, 0); p.plate.visible = true;
    }
    for (const a of arms) { a.pivot.rotation.set(0, 0, 0); a.barrel.position.z = 1.05; }
    for (const o of chargeOrbs) o.scale.setScalar(0.001);
    eye.rotation.set(0, 0, 0);
    plateOpen = 0; charge = 0; recoil[0] = recoil[1] = 0;
    armor.emissiveIntensity = 0; hull.emissiveIntensity = 0;
    glow.color.setScalar(1); lens.emissive.set('#ffffff'); lens.emissiveIntensity = 2.6;
    em.clear();
  }

  const api = {
    object3d: root,
    weakPoint,
    muzzles,
    get state() { return state; },
    get charge() { return charge; },
    setState(s) {
      if (!BOSS_STATES.includes(s)) return;
      if (s === state && s !== 'hurt') return;
      if (state === 'defeated' && s !== 'defeated') resetPose();
      state = s; stateT = 0;
      if (s === 'hurt') { tmp.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.3) * 1.2, 1.0); spawnSpark(tmp.x, tmp.y, tmp.z, 14); }
      if (s === 'defeated') {
        for (const p of plates) {
          const a = p.holder.rotation.z + spinAngle;
          p.vel.set(Math.cos(a) * (2 + Math.random() * 2), Math.sin(a) * (2 + Math.random() * 2) + 2, 2 + Math.random() * 3);
          p.spin.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
        }
        spawnSpark(0, 0, 1, 24);
      }
    },
    /** 0..1 – mehr Rauch/Funken bei Schaden (optional). */
    setDamage(v) { damage = Math.max(0, Math.min(1, v)); },
    /** Weltposition einer Mündung (0 = links, 1 = rechts). */
    getMuzzleWorld(i, out = new THREE.Vector3()) { return muzzles[i].getWorldPosition(out); },
    update(dt, t) {
      stateT += dt;
      const S = state;
      // --- Schweben & Grundbewegung
      if (S !== 'defeated') {
        rig.position.y = Math.sin(t * 1.5) * 0.18;
        rig.rotation.z = Math.sin(t * 0.9) * 0.05;
        rig.rotation.x = Math.sin(t * 1.1) * 0.03;
        rig.position.x = 0;
      }
      // --- Ziele je Zustand
      let spinTarget = 0.6, openTarget = 0, eyeK = 2.6 + 0.3 * Math.sin(t * 3), glowK = glowBase, heat = 0;
      let chargeTarget = 0;
      lens.emissive.setRGB(1, 1, 1);
      if (S === 'attack') {
        spinTarget = 1.4; eyeK = 3.4; glowK = 1.25;
        for (let i = 0; i < 2; i++) {
          const ph = (stateT * 2.2 + i * 0.5) % 1;
          if (ph < dt * 2.2 + 1e-4) { recoil[i] = 1; tmp.set(arms[i].s * 2.6, -0.05, 2.5); spawnSpark(tmp.x, tmp.y, tmp.z, 4); }
        }
      } else if (S === 'charge') {
        chargeTarget = Math.min(1, stateT / 1.6);
        spinTarget = 1 + 7 * chargeTarget; eyeK = 2.6 + 5 * chargeTarget; glowK = 1 + 1.6 * chargeTarget;
        lens.emissive.setRGB(1, 1 + 0.6 * chargeTarget, 1 + 1.2 * chargeTarget);
        if (Math.random() < dt * 30 * chargeTarget) {
          const i = Math.random() < 0.5 ? 0 : 1, a = Math.random() * 6.28, r = 0.9;
          const mx = arms[i].s * 2.6, mz = 2.5;
          em.add.spawn({ x: mx + Math.cos(a) * r, y: -0.05 + Math.sin(a) * r, z: mz + (Math.random() - 0.5) * 0.4, vx: -Math.cos(a) * 3.5, vy: -Math.sin(a) * 3.5, vz: 0, life: 0.25, size0: 0.12, size1: 0.04, r: 3, g: 2.4, b: 1.4, a: 1, shape: 1, aux: 1.4 });
        }
      } else if (S === 'hurt') {
        const j = Math.exp(-stateT * 5) * 0.22;
        rig.position.x = (Math.random() - 0.5) * j; rig.position.y += (Math.random() - 0.5) * j;
        rig.rotation.z += (Math.random() - 0.5) * j * 0.6;
        const fl = stateT < 0.5 && Math.sin(stateT * 70) > 0;
        eyeK = fl ? 6 : 1.4; glowK = fl ? 2 : 0.8;
        if (fl) lens.emissive.setRGB(1.2, 1.4, 1.6);
        spinTarget = 2.5;
        if (stateT < 0.5 && Math.random() < dt * 25) spawnSpark((Math.random() - 0.5) * 2.4, (Math.random() - 0.3) * 1.6, 0.9 + Math.random() * 0.3, 5);
      } else if (S === 'overheat') {
        spinTarget = 0.15; openTarget = 1; heat = 0.75 + 0.25 * Math.sin(t * 9);
        eyeK = 1.6 + 0.9 * Math.sin(t * 12) * Math.sin(t * 7); glowK = 0.7;
        lens.emissive.setRGB(1.4, 1.1, 0.7);
        if (Math.random() < dt * 22) { const s = Math.random() < 0.5 ? -1 : 1; spawnSteam(s * (0.4 + Math.random() * 0.3), 1.1, -0.5 + Math.random() * 0.4); }
        if (Math.random() < dt * 8) { const s = Math.random() < 0.5 ? -1 : 1; spawnSteam(s * 1.6, 0.6, 0); }
      } else if (S === 'defeated') {
        spinTarget = 0; openTarget = 0;
        const k = Math.min(1, stateT / 2.8);
        const e = k * k * (3 - 2 * k);
        rig.rotation.z = 0.55 * e + Math.sin(stateT * 20) * 0.02 * (1 - k);
        rig.rotation.x = 0.35 * e;
        rig.position.y = -1.8 * e + Math.sin(stateT * 3) * 0.05;
        rig.position.x = (Math.random() - 0.5) * 0.06 * (1 - k);
        eyeK = Math.max(0.05, 2.6 * (1 - k)) * (Math.random() < 0.3 ? 0.2 : 1);
        glowK = Math.max(0.08, 1 - k) * (Math.random() < 0.25 ? 0.2 : 1);
        lens.emissive.setRGB(1, 0.8, 0.6);
        heat = 0.35 * (1 - k);
        for (const p of plates) {
          p.vel.y -= 9 * dt;
          p.plate.position.addScaledVector(p.vel, dt);
          p.plate.rotation.x += p.spin.x * dt; p.plate.rotation.y += p.spin.y * dt; p.plate.rotation.z += p.spin.z * dt;
          if (stateT > 2.5) p.plate.visible = false;
        }
        if (Math.random() < dt * 14) spawnSmoke((Math.random() - 0.5) * 2, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2);
        if (Math.random() < dt * 6) spawnSpark((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.5, 0.8, 6);
      }
      if (S !== 'defeated' && damage > 0 && Math.random() < dt * 10 * damage) spawnSmoke((Math.random() - 0.5) * 2, 0.8, -0.6);

      // --- Iris-Ring
      plateSpin += (spinTarget - plateSpin) * Math.min(1, dt * 3);
      spinAngle += plateSpin * dt;
      ring.rotation.z = spinAngle;
      plateOpen += (openTarget - plateOpen) * Math.min(1, dt * 4);
      if (S !== 'defeated') {
        for (const p of plates) { p.plate.position.set(plateOpen * 0.35, 0, plateOpen * 0.25); p.plate.rotation.set(0, -plateOpen * 0.7, 0); }
      }
      // --- Auge (schaut umher)
      if (S !== 'defeated') { eye.rotation.y = Math.sin(t * 0.7) * 0.12 + Math.sin(t * 2.3) * 0.04; eye.rotation.x = Math.sin(t * 0.9) * 0.08; }
      lens.emissiveIntensity = eyeK;
      glow.color.setScalar(glowK);
      // --- Hitze
      armor.emissiveIntensity = heat * 0.9;
      hull.emissiveIntensity = heat * 0.5;
      // --- Ladung
      charge += (chargeTarget - charge) * Math.min(1, dt * (chargeTarget > charge ? 6 : 3));
      for (let i = 0; i < 2; i++) {
        const o = chargeOrbs[i];
        const cs = charge > 0.01 ? charge * (1 + 0.15 * Math.sin(t * 40 + i)) : 0.001;
        o.scale.setScalar(cs);
        recoil[i] = Math.max(0, recoil[i] - dt * 5);
        arms[i].barrel.position.z = 1.05 - recoil[i] * 0.3;
        const droop = S === 'overheat' ? 0.25 : S === 'defeated' ? 0.5 * Math.min(1, stateT) : 0;
        const aim = S === 'charge' || S === 'attack' ? 0.08 : 0;
        arms[i].pivot.rotation.x += ((droop) - arms[i].pivot.rotation.x) * Math.min(1, dt * 4);
        arms[i].pivot.rotation.y += ((-arms[i].s * aim) - arms[i].pivot.rotation.y) * Math.min(1, dt * 4);
      }
      chargeMat.color.copy(lin('#ffd9a0', 3 + 3 * charge));
      // --- Triebwerke
      for (let i = 0; i < flames.length; i++) {
        let f = 0.85 + Math.random() * 0.3;
        if (S === 'defeated') f *= Math.random() < 0.5 ? 0.15 : 0.6 * (1 - Math.min(1, stateT / 3));
        if (S === 'charge') f *= 1.3;
        flames[i].scale.set(1, f, 1);
      }
      em.update(dt);
    },
    reset() { state = 'idle'; stateT = 0; plateSpin = 0.6; damage = 0; resetPose(); },
    dispose() {
      root.removeFromParent();
      for (const m of ownMaterials) m.dispose();
      em.add.material.dispose(); em.norm.material.dispose();
      em.add.geometry.dispose(); em.norm.geometry.dispose();
    },
  };
  return api;
}

// ---------------------------------------------------------------- boss_mine (~1.0, Ursprung Boden)
const minePulse = () => cached('mat|minePulse', () => { const m = new THREE.MeshBasicMaterial({ vertexColors: true }); m.userData.glow = true; return m; });
function mineParts() {
  const P = new Parts();
  const R = 0.36, cy = 0.5;
  P.add(new THREE.SphereGeometry(R, 32, 20), metalMat('mine', { roughness: 0.35, metalness: 0.8 }), { p: [0, cy, 0], c: '#2b2e36' });
  P.add(new THREE.CylinderGeometry(R + 0.015, R + 0.015, 0.12, 40, 1, true), stripeMat('#ffc21e', '#141414'), { p: [0, cy + 0.12, 0], c: '#ffffff', uvs: 4 });
  const band = new THREE.TorusGeometry(R + 0.01, 0.035, 8, 48); band.rotateX(Math.PI / 2);
  P.add(band, minePulse(), { p: [0, cy - 0.04, 0], c: '#ff1a1a', k: 3.4 });
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7]];
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const d of dirs) {
    v.set(...d).normalize();
    q.setFromUnitVectors(up, v);
    const base = v.clone().multiplyScalar(R + 0.04).add(new THREE.Vector3(0, cy, 0));
    m.compose(base, q, new THREE.Vector3(1, 1, 1));
    P.add(new THREE.CylinderGeometry(0.035, 0.05, 0.12, 10), chromeMat(), { m: m.clone(), c: '#dfe3ea' });
    const tip = v.clone().multiplyScalar(R + 0.12).add(new THREE.Vector3(0, cy, 0));
    m.compose(tip, q, new THREE.Vector3(1, 1, 1));
    P.add(new THREE.SphereGeometry(0.04, 10, 8), minePulse(), { m: m.clone(), c: '#ff3020', k: 3 });
  }
  // Unterteil (Landefüße)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    P.add(roundedBox(0.08, 0.2, 0.08, 0.02, 1), darkMat(), { p: [Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2], r: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], c: '#1d1f25' });
  }
  return P;
}
let lastMineT = -1;
export function makeMine() {
  const root = new THREE.Group();
  const inner = new THREE.Group(); root.add(inner);
  const built = cached('parts|mine', () => mineParts().build());
  for (const { geometry, material } of built) { const m = new THREE.Mesh(geometry, material); m.castShadow = !material.userData.glow; inner.add(m); }
  const phase = Math.random() * 6;
  return {
    object3d: root,
    update(dt, t) {
      if (t !== lastMineT) { lastMineT = t; const k = 0.5 + 0.5 * Math.sin(t * 9); minePulse().color.setScalar(0.35 + 1.1 * k * k); }
      const s = 1 + 0.04 * Math.sin(t * 9 + phase);
      inner.scale.setScalar(s);
      inner.rotation.y = t * 0.8 + phase;
    },
    reset() {},
  };
}

// ---------------------------------------------------------------- boss_laser
const BEAM_VERT = /* glsl */`
${BEND_GLSL}
varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = dd_bend(modelMatrix * vec4(position, 1.0));
  vec4 mv = viewMatrix * wp;
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = /* glsl */`
uniform vec3 uColor; uniform float uIntensity; uniform float uTime; uniform float uPow;
varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() {
  float f = abs(dot(normalize(vN), normalize(vV)));
  float a = pow(f, uPow);
  float flick = 0.8 + 0.2 * sin(vUv.y * 90.0 - uTime * 70.0) * sin(vUv.y * 23.0 + uTime * 31.0);
  float ends = smoothstep(0.0, 0.02, vUv.y) * smoothstep(1.0, 0.98, vUv.y);
  gl_FragColor = vec4(uColor * uIntensity * flick, a * ends);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function beamMaterial(color, intensity, pow) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uBend: bendUniform, uColor: { value: new THREE.Color(color) }, uIntensity: { value: intensity }, uTime: { value: 0 }, uPow: { value: pow } },
    vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  m.userData.glow = true;
  return m;
}
function laserEmitterParts(beamY) {
  const P = new Parts();
  const D = darkMat(), M = metalMat(), G = glowMat('laser');
  const px = TRACK_HALF_WIDTH + 0.45;
  for (const s of [-1, 1]) {
    const h = beamY + 0.45;
    P.add(roundedBox(0.5, h, 0.5, 0.08, 2), D, { p: [s * px, h / 2, 0], c: '#202229' });
    P.add(roundedBox(0.52, 0.18, 0.52, 0.04, 2), stripeMat('#ffc21e', '#141414'), { p: [s * px, 0.12, 0], c: '#ffffff', uvs: 3 });
    P.add(new THREE.CylinderGeometry(0.2, 0.26, 0.4, 24).rotateZ(Math.PI / 2), M, { p: [s * (px - 0.35), beamY, 0], c: '#5a606c' });
    P.add(new THREE.TorusGeometry(0.17, 0.035, 8, 24).rotateY(Math.PI / 2), G, { p: [s * (px - 0.56), beamY, 0], c: '#ff2030', k: 4 });
    P.add(new THREE.SphereGeometry(0.06, 10, 8), G, { p: [s * px, h + 0.02, 0], c: '#ff2030', k: 4 });
  }
  // Bodenwarnlinie unter dem Strahl
  for (let i = 0; i < 14; i++) {
    const x = -TRACK_HALF_WIDTH + 0.3 + i * ((2 * TRACK_HALF_WIDTH - 0.6) / 13);
    P.add(roundedBox(0.36, 0.015, 0.1, 0.005, 1), G, { p: [x, 0.012, 0], c: '#ff1a2a', k: 2.2 });
  }
  return P;
}
export function makeLaser(opts) {
  const high = opts.height === 'high';
  const y0 = high ? 0.75 : 0.0, y1 = high ? 1.35 : 0.6;
  const beamY = (y0 + y1) / 2, halfT = (y1 - y0) / 2;
  const root = new THREE.Group();
  const built = cached('parts|laser|' + (high ? 'h' : 'l'), () => laserEmitterParts(beamY).build());
  for (const { geometry, material } of built) { const m = new THREE.Mesh(geometry, material); m.castShadow = !material.userData.glow; root.add(m); }
  const len = 2 * (TRACK_HALF_WIDTH + 0.45 - 0.6);
  const beamGroup = new THREE.Group(); beamGroup.position.y = beamY; root.add(beamGroup);
  const geo = (r) => cached('geo|beam|' + r, () => { const g = new THREE.CylinderGeometry(r, r, len, 24, 1, true); g.rotateZ(Math.PI / 2); return g; });
  const core = new THREE.Mesh(geo(0.07), beamMaterial('#fff0f4', 5, 0.6));
  const mid = new THREE.Mesh(geo(halfT * 0.55), beamMaterial('#ff2a3c', 3.2, 1.6));
  const outer = new THREE.Mesh(geo(halfT), beamMaterial('#ff1030', 1.6, 3.0));
  core.renderOrder = 5; mid.renderOrder = 4; outer.renderOrder = 3;
  beamGroup.add(outer, mid, core);
  const mats = [core.material, mid.material, outer.material];
  let mode = 'fire';
  return {
    object3d: root,
    setState(s) { mode = s; beamGroup.visible = s !== 'off'; },
    update(dt, t) {
      const warn = mode === 'warn';
      const j = 0.9 + Math.random() * 0.2;
      for (const m of mats) m.uniforms.uTime.value = t;
      if (warn) {
        const on = Math.sin(t * 30) > 0 ? 1 : 0.3;
        core.scale.set(1, 0.4, 0.4); mid.visible = false; outer.visible = false;
        mats[0].uniforms.uIntensity.value = 3 * on;
      } else {
        mid.visible = outer.visible = true;
        core.scale.set(1, j, j); mid.scale.set(1, 0.95 + Math.random() * 0.1, 0.95 + Math.random() * 0.1); outer.scale.set(1, j, j);
        mats[0].uniforms.uIntensity.value = 5 * j;
        mats[1].uniforms.uIntensity.value = 3.2 * j;
        mats[2].uniforms.uIntensity.value = 1.6 + 0.4 * Math.sin(t * 25);
      }
    },
    reset() { mode = 'fire'; beamGroup.visible = true; },
    dispose() { root.removeFromParent(); for (const m of mats) m.dispose(); },
  };
}

// ---------------------------------------------------------------- homing_reticle
const reticleMat = () => cached('mat|reticle', () => {
  const m = new THREE.MeshBasicMaterial({ color: lin('#38ffc8', 3.2), transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  m.userData.glow = true;
  return m;
});
const reticleMat2 = () => cached('mat|reticle2', () => {
  const m = new THREE.MeshBasicMaterial({ color: lin('#c8fff0', 2.6), transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  m.userData.glow = true;
  return m;
});
export function makeReticle() {
  const root = new THREE.Group();
  const outer = new THREE.Group(), inner = new THREE.Group(), ptrs = new THREE.Group();
  root.add(outer, inner, ptrs);
  const arcG = cached('geo|retArc', () => {
    const gs = [];
    for (let i = 0; i < 4; i++) gs.push(new THREE.RingGeometry(0.62, 0.7, 20, 1, i * Math.PI / 2 + 0.18, Math.PI / 2 - 0.36));
    const P = new Parts();
    for (const g of gs) P.add(g, reticleMat(), { uv: 'keep' });
    return P.build()[0].geometry;
  });
  outer.add(new THREE.Mesh(arcG, reticleMat()));
  const innerG = cached('geo|retInner', () => {
    const P = new Parts();
    P.add(new THREE.RingGeometry(0.4, 0.43, 48), reticleMat2(), { uv: 'keep' });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; P.add(new THREE.PlaneGeometry(0.035, 0.14), reticleMat2(), { p: [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], r: [0, 0, a + Math.PI / 2], uv: 'keep' }); }
    P.add(new THREE.CircleGeometry(0.05, 16), reticleMat2(), { uv: 'keep' });
    return P.build()[0].geometry;
  });
  inner.add(new THREE.Mesh(innerG, reticleMat2()));
  const triG = cached('geo|retTri', () => new THREE.ShapeGeometry(polyShape([[0, 0], [0.13, 0.12], [-0.13, 0.12]])));
  const tris = [];
  for (let i = 0; i < 4; i++) {
    const h = new THREE.Group(); h.rotation.z = i * Math.PI / 2 + Math.PI / 4;
    const m = new THREE.Mesh(triG, reticleMat()); h.add(m); ptrs.add(h); tris.push(m);
  }
  root.traverse((o) => { if (o.isMesh) { o.renderOrder = 999; o.frustumCulled = false; } });
  return {
    object3d: root,
    update(dt, t) {
      outer.rotation.z = t * 1.6;
      inner.rotation.z = -t * 2.6;
      const r = 0.82 + 0.1 * Math.sin(t * 9);
      for (const m of tris) m.position.y = r;
      const s = 1 + 0.06 * Math.sin(t * 9);
      outer.scale.setScalar(s);
    },
    reset() {},
  };
}
