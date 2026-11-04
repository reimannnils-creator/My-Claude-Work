// Hindernisse in 6 Zonen-Varianten. Maße exakt nach HEIGHTS (src/core/config.js).
// Gefahren-Sprache für ALLE Zonen: rot/orange pulsierende Leuchtkanten + Warnstreifen an der
// dem Spieler zugewandten Seite (+Z), Spitzen mit glühenden Enden.
import * as THREE from 'three';
import { HEIGHTS } from '../../core/config.js';
import {
  cached, Parts, meshesFrom, roundedBox, extrudeShape, polyShape, crystalGeo,
  glowMat, metalMat, darkMat, stripeMat, chromeMat, rubberMat, TEX, patchVColorEmissive,
} from './common.js';

// ---------------------------------------------------------------- Zonen-Themen
const ZONE_IDS = ['sunreef', 'crystal', 'neon', 'ember', 'cloud', 'frost'];

function pulseMat(zone) {
  // Gefahren-Leuchtkante: geteilt pro Zone, pulsiert global (update setzt color-Skalar).
  return cached('mat|pulse|' + zone, () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true });
    m.userData.glow = true;
    return m;
  });
}

export function theme(zone) {
  if (!ZONE_IDS.includes(zone)) zone = 'sunreef';
  return cached('theme|' + zone, () => {
    const T = { id: zone, pulse: pulseMat(zone), glow: glowMat('obst'), metal: metalMat(), dark: darkMat(), chrome: chromeMat() };
    switch (zone) {
      case 'sunreef':
        T.body = new THREE.MeshStandardMaterial({ map: TEX.sand(), bumpMap: TEX.noise(), bumpScale: 2.2, roughness: 0.92, vertexColors: true });
        T.trim = new THREE.MeshStandardMaterial({ map: TEX.wood(), bumpMap: TEX.wood(), bumpScale: 1.5, roughness: 0.85, vertexColors: true });
        T.bodyC = '#f7e2b8'; T.trimC = '#cbb79c'; T.hz = '#ff4b33'; T.acc = '#2ff0d8';
        T.stripe = stripeMat('#ff6d4a', '#fff1dc');
        break;
      case 'crystal':
        T.body = new THREE.MeshStandardMaterial({ map: TEX.rock(), bumpMap: TEX.rock(), bumpScale: 3, roughness: 0.82, vertexColors: true });
        T.trim = patchVColorEmissive(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.12, metalness: 0.3, flatShading: true }), 'cryTrim');
        T.bodyC = '#6a5a9a'; T.trimC = '#c49bff'; T.hz = '#ff3b8e'; T.acc = '#b98cff';
        T.stripe = stripeMat('#ff3b8e', '#1c1430');
        break;
      case 'neon':
        T.body = new THREE.MeshStandardMaterial({ map: TEX.corrugated(), bumpMap: TEX.corrugated(), bumpScale: 3, roughness: 0.45, metalness: 0.55, vertexColors: true });
        T.trim = metalMat('neonTrim', { roughness: 0.35, metalness: 0.8 });
        T.bodyC = '#3a3f5c'; T.trimC = '#20222e'; T.hz = '#ff2a62'; T.acc = '#2ff3ff'; T.acc2 = '#ff2fd0';
        T.stripe = stripeMat('#ffd21e', '#131318');
        break;
      case 'ember':
        T.body = new THREE.MeshStandardMaterial({ map: TEX.metal(), bumpMap: TEX.metal(), bumpScale: 2, roughness: 0.5, metalness: 0.75, vertexColors: true });
        T.trim = metalMat('emberTrim', { roughness: 0.55, metalness: 0.85 });
        T.bodyC = '#6b625a'; T.trimC = '#2c2a28'; T.hz = '#ff4d12'; T.acc = '#ff8a1f';
        T.stripe = stripeMat('#ffc21e', '#141414');
        break;
      case 'cloud':
        T.body = new THREE.MeshPhysicalMaterial({ map: TEX.marble(), roughness: 0.22, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.15, vertexColors: true });
        T.trim = metalMat('gold', { roughness: 0.22, metalness: 1.0 });
        T.bodyC = '#ffffff'; T.trimC = '#f2c04f'; T.hz = '#ff3358'; T.acc = '#ffd98a';
        T.stripe = stripeMat('#ff3358', '#fff8f2');
        break;
      case 'frost':
        T.body = new THREE.MeshPhysicalMaterial({ map: TEX.ice(), bumpMap: TEX.ice(), bumpScale: 1.2, roughness: 0.12, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.08, emissive: '#2b7fc4', emissiveIntensity: 0.22, vertexColors: true });
        T.trim = new THREE.MeshStandardMaterial({ map: TEX.snow(), bumpMap: TEX.noise(), bumpScale: 2, roughness: 0.95, vertexColors: true });
        T.bodyC = '#bfe7ff'; T.trimC = '#ffffff'; T.hz = '#ff3247'; T.acc = '#8ff3ff';
        T.stripe = stripeMat('#ff3247', '#f4fbff');
        break;
    }
    return T;
  });
}

/** Globale Puls-Animation der Gefahren-Leuchtkanten (einmal pro Frame reicht, mehrfach schadet nicht). */
let lastPulseT = -1;
export function updatePulse(t) {
  if (t === lastPulseT) return;
  lastPulseT = t;
  const k = 0.75 + 0.45 * (0.5 + 0.5 * Math.sin(t * 6.0));
  for (const z of ZONE_IDS) cached('mat|pulse|' + z, () => pulseMat(z)).color.setScalar(k);
}

// ---------------------------------------------------------------- Hilfen
const HZK = 3.2; // HDR-Faktor Gefahren-Glühen
const cyl = (r, h, s = 16, rt) => new THREE.CylinderGeometry(rt === undefined ? r : rt, r, h, s, 1);
const cylZ = (r, len, segZ) => { const g = new THREE.CylinderGeometry(r, r, len, 14, segZ); g.rotateX(Math.PI / 2); return g; };
const cylX = (r, len) => { const g = new THREE.CylinderGeometry(r, r, len, 18, 1); g.rotateZ(Math.PI / 2); return g; };

function chevronShape(w, h, t) {
  // "V" nach unten (Pfeilspitze unten)
  return polyShape([[-w, h], [-w + t, h], [0, -h + t * 1.2], [w - t, h], [w, h], [0, -h]]);
}
function sideChevron(w, h, t) {
  // ">" nach rechts
  return polyShape([[-w, h], [-w + t, h], [w, 0], [-w + t, -h], [-w, -h], [w - t, 0]]);
}

function rockCluster(P, T, x, y, z, s, n = 3, seed = 1) {
  for (let i = 0; i < n; i++) {
    const a = seed * 2.3 + i * 2.1;
    const g = crystalGeo(0.07 + 0.03 * ((i + seed) % 2), 0.2 + 0.08 * (i % 3), 0.05, 0.03, 6, 0.3);
    P.add(g, T.trim, { p: [x + Math.cos(a) * 0.08 * s, y, z + Math.sin(a) * 0.06 * s], r: [Math.sin(a) * 0.35, a, Math.cos(a) * 0.4], s, c: T.trimC });
  }
}
function icicles(P, T, x0, x1, y, z, n, maxLen) {
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * ((i + 0.5) / n);
    const len = maxLen * (0.45 + 0.55 * Math.abs(Math.sin(i * 12.9898 + x * 3)));
    const g = cyl(0.0, len, 7, 0.045);
    P.add(g, T.body, { p: [x, y - len / 2, z], c: '#d8f3ff' });
  }
}
function snowCap(P, T, w, d, y) {
  P.add(roundedBox(w, 0.12, d, 0.06, 3), T.trim, { p: [0, y, 0], c: T.trimC });
  for (let i = 0; i < 5; i++) {
    const g = new THREE.SphereGeometry(0.16, 12, 8);
    P.add(g, T.trim, { p: [-w / 2 + w * ((i + 0.5) / 5), y + 0.02, (i % 2 ? 0.08 : -0.06)], s: [1.4, 0.45, 1.1], c: T.trimC });
  }
}
function lavaPipeX(P, T, len, y, z, r = 0.08) {
  P.add(cylX(r, len), T.glow, { p: [0, y, z], c: '#ff7a1a', k: 2.6 });
  for (const x of [-len / 2 + 0.15, 0, len / 2 - 0.15]) {
    const g = new THREE.TorusGeometry(r + 0.012, 0.025, 6, 18); g.rotateY(Math.PI / 2);
    P.add(g, T.dark, { p: [x, y, z], c: '#2a2624' });
  }
}

// ---------------------------------------------------------------- obstacle_low
// Breite 2.0 (≤2.1), Tiefe ≤0.8, Höhe 0.95
function buildLow(T) {
  const P = new Parts();
  const H = HEIGHTS.lowBarrier; // 0.95
  const z = T.id;
  if (z === 'sunreef') {
    P.add(roundedBox(2.0, 0.72, 0.62, 0.09, 3), T.body, { p: [0, 0.36, 0], c: T.bodyC });
    P.add(cylX(0.13, 2.02), T.trim, { p: [0, H - 0.13, 0], c: T.trimC });
    for (const x of [-0.72, 0.72]) { const g = new THREE.TorusGeometry(0.135, 0.022, 6, 20); g.rotateY(Math.PI / 2); P.add(g, T.trim, { p: [x, H - 0.13, 0], c: '#e0c48c' }); }
    P.add(roundedBox(1.76, 0.2, 0.04, 0.02, 2), T.stripe, { p: [0, 0.34, 0.31], c: '#ffffff', uvs: 2.2 });
    P.add(roundedBox(1.8, 0.05, 0.05, 0.02, 2), T.pulse, { p: [0, 0.6, 0.315], c: T.hz, k: HZK });
    // Muscheln als Deko
    for (const [x, s] of [[-0.55, 1], [0.6, 0.8]]) P.add(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), T.body, { p: [x, 0.12, 0.31], r: [Math.PI / 2, 0, 0], s: [s, s, 0.5], c: '#ffb08a' });
  } else if (z === 'crystal') {
    P.add(roundedBox(2.0, 0.66, 0.66, 0.12, 3), T.body, { p: [0, 0.33, 0], c: T.bodyC });
    P.add(roundedBox(0.9, 0.3, 0.6, 0.1, 2), T.body, { p: [-0.45, 0.66, -0.02], r: [0, 0.1, 0.05], c: '#5a4c88' });
    P.add(roundedBox(0.8, 0.22, 0.58, 0.08, 2), T.body, { p: [0.5, 0.64, 0.02], r: [0, -0.1, -0.06], c: '#5a4c88' });
    rockCluster(P, T, -0.05, 0.72, 0, 0.95, 3, 1);
    rockCluster(P, T, 0.75, 0.72, 0.0, 0.7, 2, 3);
    P.add(roundedBox(1.76, 0.18, 0.04, 0.02, 2), T.stripe, { p: [0, 0.3, 0.335], uvs: 2.2 });
    P.add(roundedBox(1.84, 0.05, 0.05, 0.02, 2), T.pulse, { p: [0, 0.5, 0.34], c: T.hz, k: HZK });
  } else if (z === 'neon') {
    // Jersey-Barriere (Profil extrudiert entlang X)
    const prof = polyShape([[-0.38, 0], [0.38, 0], [0.38, 0.12], [0.2, 0.32], [0.14, 0.9], [-0.14, 0.9], [-0.2, 0.32], [-0.38, 0.12]]);
    const g = extrudeShape(prof, 2.0, 0.03, 2); g.rotateY(Math.PI / 2);
    P.add(g, T.body, { p: [0, 0, 0], c: '#3b3f55', uvs: 1.5 });
    P.add(roundedBox(1.98, 0.06, 0.2, 0.03, 2), T.glow, { p: [0, H - 0.03, 0], c: T.acc2, k: 3.4 });
    const ch = extrudeShape(sideChevron(0.09, 0.13, 0.06), 0.03, 0.0, 1);
    for (const x of [-0.6, -0.3, 0.3, 0.6]) P.add(ch, T.glow, { p: [x, 0.58, 0.168], r: [0.1, 0, x < 0 ? Math.PI : 0], c: T.acc, k: 3 });
    P.add(roundedBox(1.98, 0.14, 0.04, 0.02, 2), T.stripe, { p: [0, 0.18, 0.37], r: [-0.85, 0, 0], uvs: 2.2 });
    P.add(roundedBox(1.9, 0.045, 0.05, 0.02, 2), T.pulse, { p: [0, 0.34, 0.215], c: T.hz, k: HZK });
  } else if (z === 'ember') {
    P.add(roundedBox(2.0, 0.76, 0.6, 0.06, 3), T.body, { p: [0, 0.38, 0], c: T.bodyC });
    P.add(roundedBox(2.04, 0.08, 0.66, 0.03, 2), T.trim, { p: [0, 0.04, 0], c: T.trimC });
    lavaPipeX(P, T, 2.0, H - 0.085, -0.05);
    for (const x of [-0.8, 0.8]) P.add(roundedBox(0.12, 0.14, 0.14, 0.03, 2), T.trim, { p: [x, 0.79, -0.05], c: T.trimC });
    P.add(roundedBox(1.9, 0.26, 0.04, 0.02, 2), T.stripe, { p: [0, 0.38, 0.305], uvs: 2.2 });
    P.add(roundedBox(1.9, 0.05, 0.05, 0.02, 2), T.pulse, { p: [0, 0.7, 0.305], c: T.hz, k: HZK });
  } else if (z === 'cloud') {
    P.add(roundedBox(2.0, 0.16, 0.7, 0.04, 2), T.body, { p: [0, 0.08, 0], c: T.bodyC });
    const prof = [[0, 0], [0.09, 0], [0.09, 0.04], [0.06, 0.08], [0.1, 0.25], [0.11, 0.33], [0.07, 0.45], [0.05, 0.52], [0.08, 0.56], [0.08, 0.6], [0, 0.6]].map(([x, y]) => new THREE.Vector2(x, y));
    const bal = new THREE.LatheGeometry(prof, 14);
    for (let i = 0; i < 6; i++) P.add(bal, T.body, { p: [-0.8 + i * 0.32, 0.16, 0], c: '#f6f2ec' });
    P.add(roundedBox(2.04, 0.14, 0.42, 0.05, 3), T.body, { p: [0, 0.83, 0], c: T.bodyC });
    P.add(roundedBox(2.06, 0.035, 0.44, 0.015, 2), T.trim, { p: [0, 0.93, 0], c: T.trimC });
    P.add(roundedBox(2.06, 0.035, 0.72, 0.015, 2), T.trim, { p: [0, 0.165, 0], c: T.trimC });
    P.add(roundedBox(1.9, 0.1, 0.03, 0.01, 2), T.stripe, { p: [0, 0.08, 0.355], uvs: 3 });
    P.add(roundedBox(1.96, 0.045, 0.05, 0.02, 2), T.pulse, { p: [0, 0.8, 0.22], c: T.hz, k: HZK });
  } else { // frost
    P.add(roundedBox(2.0, 0.74, 0.64, 0.1, 3), T.body, { p: [0, 0.37, 0], c: T.bodyC });
    snowCap(P, T, 2.04, 0.68, 0.8);
    icicles(P, T, -0.85, 0.85, 0.74, 0.3, 7, 0.22);
    P.add(roundedBox(1.7, 0.16, 0.04, 0.02, 2), T.stripe, { p: [0, 0.22, 0.325], uvs: 2.4 });
    P.add(roundedBox(1.84, 0.05, 0.05, 0.02, 2), T.pulse, { p: [0, 0.42, 0.33], c: T.hz, k: HZK });
  }
  // Warnlichter an den Ecken (alle Zonen)
  for (const x of [-0.93, 0.93]) P.add(new THREE.SphereGeometry(0.05, 10, 8), T.pulse, { p: [x, H - 0.04, 0.24], c: T.hz, k: 4 });
  return P;
}

// ---------------------------------------------------------------- obstacle_arch
// Panel 2.2 breit, Unterkante y = 0.75, Oberkante 3.6
function buildArch(T) {
  const P = new Parts();
  const yb = HEIGHTS.highBarBottom, yt = HEIGHTS.highBarTop;
  const z = T.id;
  const panelH = yt - (yb + 0.28), panelY = yb + 0.28 + panelH / 2;
  // Unterer Gefahrenbalken (Streifen) – Unterkante exakt bei 0.75
  P.add(roundedBox(2.2, 0.28, 0.42, 0.06, 3), T.stripe, { p: [0, yb + 0.14, 0], c: '#ffffff', uvs: 2.4 });
  P.add(roundedBox(2.12, 0.055, 0.06, 0.025, 2), T.pulse, { p: [0, yb + 0.035, 0.2], c: T.hz, k: HZK + 0.6 });
  // Pfosten (dünn, am Spurrand)
  const postX = 1.02;
  if (z === 'sunreef') {
    P.add(roundedBox(2.2, panelH, 0.32, 0.1, 3), T.body, { p: [0, panelY, -0.02], c: T.bodyC });
    P.add(roundedBox(1.8, panelH - 0.42, 0.06, 0.04, 2), T.body, { p: [0, panelY + 0.02, 0.15], c: '#efd6a6' });
    for (const x of [-postX, postX]) P.add(cyl(0.09, yt + 0.12, 12), T.trim, { p: [x, (yt + 0.12) / 2, -0.02], c: T.trimC });
    P.add(cylX(0.1, 2.5), T.trim, { p: [0, yt + 0.02, -0.02], c: T.trimC });
  } else if (z === 'crystal') {
    P.add(roundedBox(2.2, panelH, 0.34, 0.14, 3), T.body, { p: [0, panelY, -0.02], c: T.bodyC });
    for (const x of [-postX, postX]) P.add(crystalGeo(0.1, yt / 2, yt / 2, yt / 2 - 0.22, 6, 0.0), T.trim, { p: [x, yt / 2, -0.02], c: T.trimC });
    rockCluster(P, T, -0.5, yt - 0.05, 0, 1.3, 3, 2);
    rockCluster(P, T, 0.55, yt - 0.05, 0, 1.0, 2, 5);
  } else if (z === 'neon') {
    P.add(roundedBox(2.2, panelH, 0.26, 0.05, 2), T.trim, { p: [0, panelY, -0.04], c: T.trimC });
    const scr = cached('mat|neonScreen', () => new THREE.MeshBasicMaterial({ map: TEX.panelGlow(), color: new THREE.Color(1.6, 1.6, 1.6) }));
    scr.userData.glow = true;
    P.add(new THREE.PlaneGeometry(1.9, panelH - 0.3), scr, { p: [0, panelY, 0.095], uv: 'keep' });
    // Neon-Rahmen
    P.add(roundedBox(2.0, 0.04, 0.04, 0.02, 2), T.glow, { p: [0, panelY + panelH / 2 - 0.1, 0.11], c: T.acc, k: 3.2 });
    P.add(roundedBox(0.04, panelH - 0.2, 0.04, 0.02, 2), T.glow, { p: [-0.98, panelY, 0.11], c: T.acc, k: 3.2 });
    P.add(roundedBox(0.04, panelH - 0.2, 0.04, 0.02, 2), T.glow, { p: [0.98, panelY, 0.11], c: T.acc, k: 3.2 });
    for (const x of [-postX, postX]) P.add(roundedBox(0.12, yt, 0.16, 0.03, 2), T.metal, { p: [x, yt / 2, -0.06], c: '#3a3d48' });
  } else if (z === 'ember') {
    P.add(roundedBox(2.2, panelH, 0.3, 0.04, 2, 1, 6, 1), T.body, { p: [0, panelY, -0.02], c: T.bodyC });
    const shut = cached('mat|shutter', () => new THREE.MeshStandardMaterial({ map: TEX.corrugated(), bumpMap: TEX.corrugated(), bumpScale: 4, roughness: 0.5, metalness: 0.7, vertexColors: true }));
    const sg = new THREE.PlaneGeometry(1.86, panelH - 0.3);
    const uv = sg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 1.2, uv.getX(i) * 0.3);
    P.add(sg, shut, { p: [0, panelY, 0.135], c: '#8a7f75', uv: 'keep' });
    for (const x of [-postX, postX]) P.add(roundedBox(0.16, yt, 0.22, 0.03, 2), T.trim, { p: [x, yt / 2, -0.02], c: T.trimC });
    lavaPipeX(P, T, 2.3, yt - 0.02, 0.06, 0.07);
  } else if (z === 'cloud') {
    P.add(roundedBox(2.2, panelH, 0.3, 0.06, 3), T.body, { p: [0, panelY, -0.02], c: T.bodyC });
    P.add(roundedBox(1.9, panelH - 0.3, 0.04, 0.02, 2), T.trim, { p: [0, panelY, 0.14], s: [1, 1, 1], c: T.trimC });
    P.add(roundedBox(1.8, panelH - 0.4, 0.06, 0.02, 2), T.body, { p: [0, panelY, 0.15], c: '#fbf8f4' });
    for (const x of [-postX, postX]) {
      P.add(cyl(0.085, yt, 16), T.body, { p: [x, yt / 2, -0.02], c: '#f8f4ee' });
      P.add(cyl(0.12, 0.08, 16), T.trim, { p: [x, yt + 0.02, -0.02], c: T.trimC });
      P.add(cyl(0.12, 0.08, 16), T.trim, { p: [x, 0.04, -0.02], c: T.trimC });
    }
  } else { // frost
    P.add(roundedBox(2.2, panelH, 0.34, 0.12, 3), T.body, { p: [0, panelY, -0.02], c: T.bodyC });
    snowCap(P, T, 2.26, 0.4, yt - 0.02);
    for (const x of [-postX, postX]) P.add(roundedBox(0.14, yt, 0.2, 0.05, 2), T.body, { p: [x, yt / 2, -0.04], c: '#cdefff' });
  }
  // "Darunter durchrollen"-Hinweis: zwei leuchtende Abwärts-Chevrons
  const ch = extrudeShape(chevronShape(0.32, 0.13, 0.1), 0.03, 0, 1);
  const front = z === 'neon' ? 0.13 : z === 'cloud' ? 0.2 : 0.17;
  P.add(ch, T.pulse, { p: [0, yb + 0.95, front], c: T.hz, k: HZK });
  P.add(ch, T.pulse, { p: [0, yb + 0.62, front], c: T.hz, k: HZK * 0.8 });
  return P;
}

// ---------------------------------------------------------------- obstacle_wall
// 2.2 breit, 4.2 hoch, Länge L (2…14), mittig in Z
function buildWall(T, L) {
  const P = new Parts();
  const W = 2.2, H = HEIGHTS.wall;
  const segZ = Math.max(2, Math.ceil(L / 0.9));
  const z = T.id;
  const fz = L / 2; // Front (zum Spieler)
  const stripY = 3.95;
  const zStrip = (w, h, d, y, x, mat, o) => P.add(roundedBox(w, h, d, Math.min(w, h, 0.04) / 2.2, 2, 1, 1, Math.max(2, Math.ceil(d / 0.9))), mat, { p: [x, y, 0], ...o });
  if (z === 'sunreef') {
    P.add(roundedBox(W, H - 0.25, L, 0.14, 3, 1, 3, segZ), T.body, { p: [0, (H - 0.25) / 2, 0], c: T.bodyC });
    // eingeschnittene Rillen (dunklere Bänder)
    for (const y of [1.0, 2.1, 3.2]) zStrip(W + 0.02, 0.08, L - 0.3, y, 0, T.body, { c: '#d9bf92' });
    // Treibholz-Balken auf dem Dach
    zStrip(0.3, 0.25, L + 0.1, H - 0.125, -0.55, T.trim, { c: T.trimC });
    zStrip(0.3, 0.25, L + 0.1, H - 0.125, 0.55, T.trim, { c: T.trimC });
  } else if (z === 'crystal') {
    P.add(roundedBox(W, H - 0.2, L, 0.22, 3, 1, 3, segZ), T.body, { p: [0, (H - 0.2) / 2, 0], c: T.bodyC });
    zStrip(0.05, 0.05, L - 0.4, 1.4, W / 2 + 0.005, T.glow, { c: T.acc, k: 2.6 });
    zStrip(0.05, 0.05, L - 0.4, 1.4, -W / 2 - 0.005, T.glow, { c: T.acc, k: 2.6 });
    const n = Math.max(1, Math.round(L / 3));
    for (let i = 0; i < n; i++) rockCluster(P, T, (i % 2 ? 0.45 : -0.45), H - 0.25, -L / 2 + (i + 0.5) * (L / n), 1.0 + (i % 2) * 0.3, 3, i + 1);
  } else if (z === 'neon') {
    // Container auf Fahrgestell
    const hue = ['#3a3f66', '#5a2a55', '#24505e', '#3b3b46'][Math.round(L) % 4];
    P.add(roundedBox(W, H - 0.55, L, 0.05, 2, 1, 2, segZ), T.body, { p: [0, 0.55 + (H - 0.55) / 2, 0], c: hue, uvs: 1 });
    P.add(roundedBox(W - 0.2, 0.42, L - 0.3, 0.05, 2, 1, 1, segZ), T.trim, { p: [0, 0.29, 0], c: '#181a22' });
    const nW = Math.max(2, Math.floor(L / 1.6));
    for (let i = 0; i < nW; i++) {
      const zz = -L / 2 + 0.6 + (i / (nW - 1)) * (L - 1.2);
      for (const x of [-0.75, 0.75]) {
        const wg = cylX(0.2, 0.18);
        P.add(wg, rubberMat(), { p: [x, 0.2, zz], c: '#1a1a1e' });
        P.add(cylX(0.12, 0.2), T.glow, { p: [x, 0.2, zz], c: T.acc, k: 1.8 });
      }
    }
    zStrip(0.05, 0.06, L - 0.2, H - 0.05, W / 2 - 0.03, T.glow, { c: T.acc, k: 3 });
    zStrip(0.05, 0.06, L - 0.2, H - 0.05, -W / 2 + 0.03, T.glow, { c: T.acc, k: 3 });
    zStrip(0.04, 0.12, L - 0.6, 2.1, W / 2 + 0.01, T.glow, { c: T.acc2, k: 2.8 });
    zStrip(0.04, 0.12, L - 0.6, 2.1, -W / 2 - 0.01, T.glow, { c: T.acc2, k: 2.8 });
    // Front: Scheinwerfer
    for (const x of [-0.65, 0.65]) P.add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 18).rotateX(Math.PI / 2), T.glow, { p: [x, 0.95, fz + 0.02], c: '#fff2d0', k: 4 });
  } else if (z === 'ember') {
    P.add(roundedBox(W, H - 0.3, L, 0.08, 3, 1, 3, segZ), T.body, { p: [0, 0.3 + (H - 0.3) / 2, 0], c: T.bodyC, uvs: 0.7 });
    P.add(roundedBox(W - 0.15, 0.32, L - 0.2, 0.04, 2, 1, 1, segZ), T.trim, { p: [0, 0.16, 0], c: T.trimC });
    // Lava-Rohre entlang beider Seiten
    for (const x of [-W / 2 - 0.06, W / 2 + 0.06]) {
      P.add(cylZ(0.09, L - 0.4, segZ), T.glow, { p: [x, 1.25, 0], c: '#ff7417', k: 2.6 });
      const n = Math.max(2, Math.ceil(L / 2));
      for (let i = 0; i <= n; i++) {
        const g = new THREE.TorusGeometry(0.1, 0.03, 6, 16);
        P.add(g, T.dark, { p: [x, 1.25, -L / 2 + 0.2 + (i / n) * (L - 0.4)], c: '#2b2725' });
      }
    }
    zStrip(W + 0.04, 0.1, L + 0.02, H - 0.05, 0, T.trim, { c: '#3a3530' });
  } else if (z === 'cloud') {
    P.add(roundedBox(W, H - 0.3, L, 0.1, 3, 1, 3, segZ), T.body, { p: [0, 0.15 + (H - 0.3) / 2, 0], c: T.bodyC, uvs: 0.5 });
    zStrip(W + 0.08, 0.15, L + 0.08, 0.075, 0, T.body, { c: '#f3eee8' });
    zStrip(W + 0.1, 0.16, L + 0.1, H - 0.08, 0, T.trim, { c: T.trimC });
    const n = Math.max(1, Math.round(L / 2.2));
    for (let i = 0; i <= n; i++) {
      const zz = -L / 2 + 0.25 + (i / n) * (L - 0.5);
      P.add(roundedBox(W + 0.06, H - 0.5, 0.16, 0.04, 2), T.trim, { p: [0, H / 2, zz], c: T.trimC });
    }
  } else { // frost
    P.add(roundedBox(W, H - 0.2, L, 0.25, 3, 1, 3, segZ), T.body, { p: [0, (H - 0.2) / 2, 0], c: T.bodyC, uvs: 0.6 });
    zStrip(W + 0.1, 0.22, L + 0.1, H - 0.12, 0, T.trim, { c: T.trimC });
    zStrip(0.04, 0.04, L - 0.5, 1.8, W / 2 + 0.005, T.glow, { c: T.acc, k: 2.2 });
    zStrip(0.04, 0.04, L - 0.5, 1.8, -W / 2 - 0.005, T.glow, { c: T.acc, k: 2.2 });
    icicles(P, T, -0.95, 0.95, H - 0.22, fz + 0.04, 8, 0.4);
  }
  // Front (zum Spieler): großes Warnfeld + Leuchtrahmen + Lauflicht-Kanten oben
  const fw = W - 0.3;
  P.add(roundedBox(fw, 0.5, 0.05, 0.03, 2), T.stripe, { p: [0, 0.75, fz + 0.02], c: '#ffffff', uvs: 2 });
  P.add(roundedBox(fw, 0.5, 0.05, 0.03, 2), T.stripe, { p: [0, 3.45, fz + 0.02], c: '#ffffff', uvs: 2 });
  P.add(roundedBox(fw + 0.06, 0.06, 0.06, 0.03, 2), T.pulse, { p: [0, 1.05, fz + 0.04], c: T.hz, k: HZK });
  P.add(roundedBox(fw + 0.06, 0.06, 0.06, 0.03, 2), T.pulse, { p: [0, 3.15, fz + 0.04], c: T.hz, k: HZK });
  P.add(roundedBox(0.06, 2.16, 0.06, 0.03, 2), T.pulse, { p: [-fw / 2, 2.1, fz + 0.04], c: T.hz, k: HZK });
  P.add(roundedBox(0.06, 2.16, 0.06, 0.03, 2), T.pulse, { p: [fw / 2, 2.1, fz + 0.04], c: T.hz, k: HZK });
  // "X"-Sperrzeichen
  const bar = roundedBox(0.16, 1.9, 0.04, 0.03, 2);
  P.add(bar, T.pulse, { p: [0, 2.1, fz + 0.035], r: [0, 0, 0.55], c: T.hz, k: HZK * 0.9 });
  P.add(bar, T.pulse, { p: [0, 2.1, fz + 0.035], r: [0, 0, -0.55], c: T.hz, k: HZK * 0.9 });
  // obere Positionslichter entlang der Dachkanten (zeigen Länge)
  const nL = Math.max(1, Math.floor(L / 1.5));
  for (let i = 0; i <= nL; i++) {
    const zz = -L / 2 + 0.2 + (i / nL) * (L - 0.4);
    for (const x of [-W / 2 + 0.06, W / 2 - 0.06]) P.add(new THREE.SphereGeometry(0.055, 8, 6), T.pulse, { p: [x, stripY + 0.27, zz], c: T.hz, k: 3.5 });
  }
  return P;
}

// ---------------------------------------------------------------- obstacle_spikes
// 2.1 × 1.2, Höhe 0.45
function buildSpikes(T) {
  const P = new Parts();
  const z = T.id;
  const H = HEIGHTS.spikes;
  const baseH = 0.09;
  P.add(roundedBox(2.1, baseH, 1.2, 0.035, 2), T.stripe, { p: [0, baseH / 2, 0], c: '#ffffff', uvs: 2.6 });
  P.add(roundedBox(1.86, 0.03, 0.98, 0.015, 2), z === 'cloud' ? T.body : T.dark, { p: [0, baseH + 0.005, 0], c: z === 'cloud' ? '#efe9e2' : '#26262c' });
  P.add(roundedBox(2.0, 0.035, 0.035, 0.015, 2), T.pulse, { p: [0, baseH - 0.01, 0.6], c: T.hz, k: HZK });
  const spikeH = H - baseH - 0.005;
  const nx = 5, nz = 3;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -0.8 + i * 0.4 + (j % 2 ? 0.1 : -0.1), zz = -0.36 + j * 0.36;
    const h = spikeH * (0.88 + 0.12 * ((i + j) % 2));
    const y0 = baseH + 0.02;
    if (z === 'crystal') {
      P.add(crystalGeo(0.075, h * 0.8, 0.03, 0.02, 6, 0.2), T.trim, { p: [x, y0 + 0.03, zz], r: [0.1 * (j - 1), i, 0.12 * (i - 2) / 2], c: T.trimC });
    } else {
      const mat = z === 'sunreef' ? T.body : z === 'cloud' ? T.trim : z === 'frost' ? T.body : T.chrome;
      const col = z === 'sunreef' ? '#ff9a6b' : z === 'cloud' ? T.trimC : z === 'frost' ? '#d6f2ff' : z === 'ember' ? '#3a3633' : '#d8dde6';
      P.add(cyl(0.11, h * 0.82, 10, 0.0), mat, { p: [x, y0 + h * 0.41 - 0.02, zz], c: col });
    }
    // glühende Spitze (Gefahr)
    P.add(cyl(0.035, h * 0.24, 8, 0.0), T.pulse, { p: [x, y0 + h * 0.86 - 0.02, zz], c: z === 'ember' ? '#ff8a1a' : T.hz, k: 3.2 });
  }
  return P;
}

// ---------------------------------------------------------------- obstacle_mover
// 2.0 breit, 2.2 hoch
function buildMover(T) {
  const P = new Parts();
  const z = T.id;
  const W = 2.0, H = 2.2, D = 1.0;
  const bodyMat = T.body, bodyC = z === 'neon' ? '#3d2f5c' : z === 'ember' ? '#6b5f55' : T.bodyC;
  P.add(roundedBox(W, H - 0.28, D, 0.14, 3), bodyMat, { p: [0, 0.28 + (H - 0.28) / 2, 0], c: bodyC });
  P.add(roundedBox(W - 0.2, 0.2, D - 0.16, 0.06, 2), T.dark, { p: [0, 0.18, 0], c: '#202229' });
  for (const x of [-0.65, 0.65]) for (const zz of [-0.28, 0.28]) {
    P.add(cyl(0.13, 0.08, 16), T.dark, { p: [x, 0.07, zz], c: '#2a2c33' });
    P.add(cyl(0.1, 0.02, 16), T.glow, { p: [x, 0.025, zz], c: T.acc || '#7ff', k: 3 });
  }
  if (z === 'cloud') P.add(roundedBox(W + 0.04, 0.08, D + 0.04, 0.03, 2), T.trim, { p: [0, H - 0.04, 0], c: T.trimC });
  if (z === 'frost') snowCap(P, T, W, D, H - 0.04);
  if (z === 'crystal') rockCluster(P, T, 0.4, H - 0.05, 0, 1.0, 3, 4);
  if (z === 'sunreef') P.add(cylX(0.1, W + 0.1), T.trim, { p: [0, H - 0.1, 0.0], c: T.trimC });
  if (z === 'ember') lavaPipeX(P, T, W, H - 0.25, D / 2 + 0.05, 0.06);
  if (z === 'neon') { P.add(roundedBox(W - 0.1, 0.05, 0.05, 0.02, 2), T.glow, { p: [0, H - 0.12, D / 2 + 0.01], c: T.acc2, k: 3 }); }
  // Front: Warnstreifen + seitliche Pfeile "◀ ▶" (bewegt sich seitlich)
  P.add(roundedBox(W - 0.24, 0.24, 0.04, 0.02, 2), T.stripe, { p: [0, 0.52, D / 2 + 0.01], c: '#ffffff', uvs: 2.2 });
  const ch = extrudeShape(sideChevron(0.13, 0.2, 0.09), 0.03, 0, 1);
  for (const [x, flip] of [[-0.32, 1], [-0.58, 1], [0.32, 0], [0.58, 0]]) P.add(ch, T.pulse, { p: [x, 1.35, D / 2 + 0.02], r: [0, 0, flip ? Math.PI : 0], c: T.hz, k: HZK });
  P.add(roundedBox(W - 0.1, 0.05, 0.05, 0.02, 2), T.pulse, { p: [0, 0.78, D / 2 + 0.02], c: T.hz, k: HZK });
  // seitliche Leuchtkanten
  for (const x of [-W / 2 - 0.005, W / 2 + 0.005]) P.add(roundedBox(0.04, H - 0.6, 0.06, 0.02, 2), T.pulse, { p: [x, 1.3, D / 2 - 0.1], c: T.hz, k: HZK });
  return P;
}

// ---------------------------------------------------------------- Fabrik
export function makeObstacle(kind, opts) {
  const zone = ZONE_IDS.includes(opts.zone) ? opts.zone : 'sunreef';
  const T = theme(zone);
  const root = new THREE.Group();
  let key, fn;
  if (kind === 'obstacle_low') { key = 'low'; fn = () => buildLow(T); }
  else if (kind === 'obstacle_arch') { key = 'arch'; fn = () => buildArch(T); }
  else if (kind === 'obstacle_spikes') { key = 'spikes'; fn = () => buildSpikes(T); }
  else if (kind === 'obstacle_mover') { key = 'mover'; fn = () => buildMover(T); }
  else {
    const L = Math.max(2, Math.min(14, Math.round((opts.length || 4) * 2) / 2));
    key = 'wall' + L; fn = () => buildWall(T, L);
  }
  const built = cached('parts|' + kind + '|' + zone + '|' + key, () => fn().build());
  meshesFrom(built, root, { cast: true, receive: kind === 'obstacle_wall' || kind === 'obstacle_arch' });
  return {
    object3d: root,
    update(dt, t) { updatePulse(t); },
    reset() {},
  };
}
