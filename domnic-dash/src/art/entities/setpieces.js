// Set-Pieces: Turbo-Pad, Sprungfeder, Schanze, Looping. "Hilfreich"-Farbsprache: Cyan/Limette.
import * as THREE from 'three';
import { patchShader } from '../../core/bend.js';
import { TRACK_HALF_WIDTH } from '../../core/config.js';
import {
  cached, Parts, meshesFrom, roundedBox, extrudeShape, polyShape, TEX,
  glowMat, paintMat, metalMat, darkMat, chromeMat, stripeMat, rubberMat, lin,
} from './common.js';

const CYAN = '#2ff3ff', LIME = '#9dff3a', WHITE = '#ffffff';

// ---------------------------------------------------------------- speedpad (2.0 × 2.4, flach)
const padArrowMat = () => cached('mat|padArrows', () => {
  const tex = TEX.chevron().clone();
  tex.repeat.set(1, 2.6);
  tex.needsUpdate = true;
  const m = new THREE.MeshBasicMaterial({ map: tex, color: lin(CYAN, 2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  m.userData.glow = true;
  return m;
});
function speedpadStatic() {
  const P = new Parts();
  const dark = darkMat(), glow = glowMat('set');
  P.add(roundedBox(2.0, 0.07, 2.4, 0.03, 2, 1, 1, 3), dark, { p: [0, 0.035, 0], c: '#1a1d26' });
  P.add(roundedBox(1.74, 0.02, 2.14, 0.01, 1, 1, 1, 3), dark, { p: [0, 0.07, 0], c: '#0c1018' });
  P.add(roundedBox(0.06, 0.04, 2.3, 0.02, 2, 1, 1, 3), glow, { p: [-0.94, 0.075, 0], c: CYAN, k: 3.4 });
  P.add(roundedBox(0.06, 0.04, 2.3, 0.02, 2, 1, 1, 3), glow, { p: [0.94, 0.075, 0], c: CYAN, k: 3.4 });
  P.add(roundedBox(1.82, 0.04, 0.06, 0.02, 2), glow, { p: [0, 0.075, 1.14], c: WHITE, k: 2.2 });
  P.add(roundedBox(1.82, 0.04, 0.06, 0.02, 2), glow, { p: [0, 0.075, -1.14], c: WHITE, k: 2.2 });
  for (const x of [-0.94, 0.94]) for (const z of [-1.14, 1.14]) P.add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), chromeMat(), { p: [x, 0.08, z], c: '#d8dde4' });
  return P;
}
export function makeSpeedpad() {
  const root = new THREE.Group();
  const built = cached('parts|speedpad', () => speedpadStatic().build());
  meshesFrom(built, root, { cast: false, receive: true });
  const geo = cached('geo|padPlane', () => { const g = new THREE.PlaneGeometry(1.7, 2.1, 1, 4); g.rotateX(-Math.PI / 2); return g; });
  const mat = padArrowMat();
  const arrows = new THREE.Mesh(geo, mat);
  arrows.position.y = 0.085;
  arrows.renderOrder = 1;
  root.add(arrows);
  return {
    object3d: root,
    update(dt, t) {
      mat.map.offset.y = -((t * 1.8) % 1);
      mat.color.copy(lin(CYAN, 2.2 + 0.6 * Math.sin(t * 10)));
    },
    reset() {},
  };
}

// ---------------------------------------------------------------- spring (1.8 × 1.8, setState('fire'))
const PAD_REST = 0.3;
function springBase() {
  const P = new Parts();
  P.add(roundedBox(1.8, 0.2, 1.8, 0.07, 3), stripeMat('#ffd21e', '#16161a'), { p: [0, 0.1, 0], c: WHITE, uvs: 2.2 });
  P.add(new THREE.CylinderGeometry(0.8, 0.8, 0.04, 40), darkMat(), { p: [0, 0.2, 0], c: '#121318' });
  for (const x of [-0.75, 0.75]) for (const z of [-0.75, 0.75]) {
    P.add(new THREE.CylinderGeometry(0.07, 0.08, 0.06, 14), glowMat('set'), { p: [x, 0.22, z], c: LIME, k: 3.2 });
  }
  return P;
}
function springCoil() {
  const P = new Parts();
  const turns = 4.5, R = 0.48, Hc = 0.18;
  class Helix extends THREE.Curve { getPoint(u, out = new THREE.Vector3()) { const a = u * turns * Math.PI * 2; return out.set(Math.cos(a) * R, u * Hc, Math.sin(a) * R); } }
  P.add(new THREE.TubeGeometry(new Helix(), 120, 0.035, 8, false), chromeMat(), { c: '#e0e4ea' });
  return P;
}
function springPad() {
  const P = new Parts();
  P.add(new THREE.CylinderGeometry(0.74, 0.7, 0.1, 40), paintMat(), { p: [0, 0, 0], c: '#f2f5f8' });
  P.add(new THREE.CylinderGeometry(0.6, 0.6, 0.02, 40), darkMat(), { p: [0, 0.055, 0], c: '#20242c' });
  const ring = new THREE.TorusGeometry(0.66, 0.025, 6, 48); ring.rotateX(Math.PI / 2);
  P.add(ring, glowMat('set'), { p: [0, 0.06, 0], c: LIME, k: 3.4 });
  // Pfeil nach oben (liegend, zeigt nach -Z)
  const arrow = polyShape([[0, 0.34], [0.28, 0.04], [0.11, 0.04], [0.11, -0.3], [-0.11, -0.3], [-0.11, 0.04], [-0.28, 0.04]]);
  const ag = extrudeShape(arrow, 0.02, 0, 1); ag.rotateX(-Math.PI / 2);
  P.add(ag, glowMat('set'), { p: [0, 0.07, 0], c: LIME, k: 3 });
  return P;
}
export function makeSpring() {
  const root = new THREE.Group();
  meshesFrom(cached('parts|springBase', () => springBase().build()), root, { cast: true, receive: true });
  const coil = new THREE.Group();
  meshesFrom(cached('parts|springCoil', () => springCoil().build()), coil, { cast: true });
  coil.position.y = 0.2;
  root.add(coil);
  const pad = new THREE.Group();
  meshesFrom(cached('parts|springPad', () => springPad().build()), pad, { cast: true });
  root.add(pad);
  let fireT = -1, y = PAD_REST, vy = 0;
  const apply = () => {
    pad.position.y = y;
    coil.scale.y = Math.max(0.15, (y - 0.05 - 0.2) / 0.18);
  };
  apply();
  return {
    object3d: root,
    setState(s) { if (s === 'fire') { fireT = 0; vy = 22; } else { fireT = -1; y = PAD_REST; vy = 0; apply(); } },
    update(dt, t) {
      if (fireT >= 0) {
        fireT += dt;
        // gedämpfte Feder um die Ruhelage
        const k = 160, c = 7;
        const steps = 3, h = dt / steps;
        for (let i = 0; i < steps; i++) { const a = -k * (y - PAD_REST) - c * vy; vy += a * h; y += vy * h; }
        if (y > 1.05) { y = 1.05; vy = Math.min(vy, 0); }
        if (fireT > 2.0) { fireT = -1; y = PAD_REST; vy = 0; }
        apply();
      } else {
        pad.position.y = PAD_REST + Math.sin(t * 5) * 0.012;
      }
    },
    reset() { fireT = -1; y = PAD_REST; vy = 0; apply(); },
  };
}

// ---------------------------------------------------------------- ramp (2.2 breit, 6 lang, steigt nach -Z bis 1.6)
function wedgeGeo(W, Lz, H, n) {
  // Keil mit Unterteilung entlang Z: Oberseite, zwei Seiten, Rückwand (bei -Z).
  const pos = [], nor = [], uv = [], idx = [];
  const hw = W / 2;
  const zAt = (i) => Lz / 2 - (i / n) * Lz;        // +L/2 … -L/2
  const yAt = (i) => (i / n) * H;
  const slopeN = new THREE.Vector3(0, Lz, H).normalize(); // Normale der Rampenfläche (zeigt nach oben/+Z)
  // Oberseite
  let b = 0;
  for (let i = 0; i <= n; i++) for (const x of [-hw, hw]) { pos.push(x, yAt(i), zAt(i)); nor.push(slopeN.x, slopeN.y, slopeN.z); uv.push(x + hw, (i / n) * Math.hypot(Lz, H)); }
  for (let i = 0; i < n; i++) { const a = b + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  // Seiten
  for (const s of [-1, 1]) {
    b = pos.length / 3;
    for (let i = 0; i <= n; i++) { pos.push(s * hw, 0, zAt(i), s * hw, yAt(i), zAt(i)); nor.push(s, 0, 0, s, 0, 0); uv.push(-zAt(i), 0, -zAt(i), yAt(i)); }
    for (let i = 0; i < n; i++) { const a = b + i * 2; if (s > 0) idx.push(a, a + 2, a + 3, a, a + 3, a + 1); else idx.push(a, a + 3, a + 2, a, a + 1, a + 3); }
  }
  // Rückwand bei -Z
  b = pos.length / 3;
  pos.push(-hw, 0, -Lz / 2, hw, 0, -Lz / 2, hw, H, -Lz / 2, -hw, H, -Lz / 2);
  for (let k = 0; k < 4; k++) nor.push(0, 0, -1);
  uv.push(0, 0, W, 0, W, H, 0, H);
  idx.push(b, b + 3, b + 2, b, b + 2, b + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
function rampParts() {
  const P = new Parts();
  const W = 2.2, L = 6, H = 1.6, n = 12;
  const ang = Math.atan2(H, L);
  const slope = (z) => H * (L / 2 - z) / L; // Höhe bei z
  P.add(wedgeGeo(W, L, H, n), paintMat('ramp', { roughness: 0.5 }), { c: '#e9edf2' });
  // Lauffläche (dunkler Grip-Belag), leicht über der Keil-Oberfläche
  const deck = wedgeGeo(W - 0.3, L - 0.1, H - 0.03, n);
  P.add(deck, darkMat(), { p: [0, 0.035, -0.0], c: '#1a1e27' });
  // Leuchtkanten entlang der Seiten (fein unterteilt)
  const strip = roundedBox(0.07, 0.05, Math.hypot(L, H), 0.02, 2, 1, 1, n);
  for (const x of [-W / 2 + 0.07, W / 2 - 0.07]) P.add(strip, glowMat('set'), { p: [x, H / 2 + 0.03, 0], r: [ang, 0, 0], c: LIME, k: 3.2 });
  // Chevrons auf der Fläche (zeigen nach -Z)
  const chev = polyShape([[-0.5, -0.18], [0, 0.14], [0.5, -0.18], [0.5, -0.02], [0, 0.3], [-0.5, -0.02]]);
  const cg = extrudeShape(chev, 0.02, 0, 1); cg.rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const z = 2.0 - i * 1.35;
    P.add(cg, glowMat('set'), { p: [0, slope(z) + 0.05, z], r: [ang, 0, 0], c: WHITE, k: 2.2 - i * 0.1 });
  }
  // Abwurfkante oben
  P.add(roundedBox(W, 0.1, 0.12, 0.04, 2), glowMat('set'), { p: [0, H + 0.02, -L / 2 + 0.06], c: LIME, k: 3.6 });
  // Seitenstreben (Fachwerk-Optik)
  for (let i = 1; i < 6; i++) {
    const z = L / 2 - i;
    const h = slope(z);
    for (const s of [-1, 1]) P.add(roundedBox(0.04, h * 0.85, 0.08, 0.015, 1), metalMat(), { p: [s * (W / 2 + 0.02), h * 0.45, z], c: '#7a818e' });
  }
  for (const s of [-1, 1]) P.add(roundedBox(0.05, 0.08, L, 0.02, 2, 1, 1, n), metalMat(), { p: [s * (W / 2 + 0.02), 0.04, 0], c: '#7a818e' });
  return P;
}
export function makeRamp() {
  const root = new THREE.Group();
  meshesFrom(cached('parts|ramp', () => rampParts().build()), root, { cast: true, receive: true });
  return { object3d: root, update() {}, reset() {} };
}

// ---------------------------------------------------------------- loop (Radius 6, über alle 3 Spuren)
const loopTime = { value: 0 };
const chaseMat = () => cached('mat|chase', () => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.userData.glow = true;
  m.onBeforeCompile = (shader) => {
    patchShader(shader, m);
    shader.uniforms.uChaseT = loopTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float phase;\nvarying float vPhase;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPhase = phase;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uChaseT;\nvarying float vPhase;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ch = fract(vPhase * 12.0 - uChaseT * 1.6);
        diffuseColor.rgb *= 0.35 + 1.4 * smoothstep(0.55, 1.0, ch);`);
  };
  m.customProgramCacheKey = () => 'chase';
  return m;
});

function ringBand(R, x0, x1, segA, segX, inward, a0 = 0, a1 = Math.PI * 2) {
  // Zylinder-Band um die X-Achse, Mittelpunkt (0, 6, 0). θ = 0 unten (y = 6 - R).
  const pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= segX; j++) {
    const x = x0 + (x1 - x0) * (j / segX);
    for (let i = 0; i <= segA; i++) {
      const th = a0 + (a1 - a0) * (i / segA);
      const c = Math.cos(th), s = Math.sin(th);
      pos.push(x, 6 - R * c, -R * s);
      const k = inward ? 1 : -1;
      nor.push(0, c * k, s * k);
      uv.push(x, (th * R));
    }
  }
  const row = segA + 1;
  for (let j = 0; j < segX; j++) for (let i = 0; i < segA; i++) {
    const a = j * row + i, b = a + 1, c2 = a + row, d = c2 + 1;
    if (inward) idx.push(a, c2, d, a, d, b); else idx.push(a, d, c2, a, b, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
function ringSide(R0, R1, x, segA, facing) {
  // Ringscheibe (Seitenwand) bei x, Normale facing (±1 in X)
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= segA; i++) {
    const th = (i / segA) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
    pos.push(x, 6 - R0 * c, -R0 * s, x, 6 - R1 * c, -R1 * s);
    nor.push(facing, 0, 0, facing, 0, 0);
  }
  for (let i = 0; i < segA; i++) { const a = i * 2; if (facing > 0) idx.push(a, a + 3, a + 2, a, a + 1, a + 3); else idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
function loopParts() {
  const P = new Parts();
  P.extraAttrs = ['phase'];
  const HW = TRACK_HALF_WIDTH;           // 4.2
  const RIN = 5.97, ROUT = 6.4, SEG = 160;
  const road = cached('mat|loopRoad', () => new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX.noise(), roughness: 0.75, metalness: 0.1 }));
  const shell = paintMat('loop', { roughness: 0.42 });
  const metal = metalMat();
  P.add(ringBand(RIN, -HW + 0.25, HW - 0.25, SEG, 4, true), road, { c: '#3a3f4e', uv: 'keep' });
  P.add(ringBand(ROUT, -HW - 0.05, HW + 0.05, SEG, 4, false), shell, { c: '#e9edf4' });
  for (const s of [-1, 1]) {
    // Seitenwände + erhöhte Bande (Leitplanke)
    P.add(ringSide(5.45, ROUT, s * (HW + 0.05), SEG, s), shell, { c: '#dfe4ec' });
    P.add(ringSide(5.45, RIN, s * (HW - 0.25), SEG, -s), metal, { c: '#8f97a6' });
    P.add(ringBand(5.45, s > 0 ? HW - 0.25 : -HW - 0.05, s > 0 ? HW + 0.05 : -HW + 0.25, SEG, 1, true), shell, { c: '#f4f6fa' });
    // Lichterkette auf der Bande (Lauflicht)
    for (let i = 0; i < 96; i++) {
      const th = (i / 96) * Math.PI * 2, R = 5.42;
      P.add(new THREE.SphereGeometry(0.06, 8, 6), chaseMat(), { p: [s * (HW - 0.1), 6 - R * Math.cos(th), -R * Math.sin(th)], c: i % 2 ? CYAN : '#ff2fd0', k: 3.2, attrs: { phase: i / 96 } });
    }
  }
  // Spurmarkierungen auf der Innenfläche (gestrichelt) + Randlinien
  const lineR = RIN - 0.012;
  for (const x of [-1.2, 1.2]) {
    for (let i = 0; i < 64; i++) {
      const a0 = (i / 64) * Math.PI * 2, a1 = a0 + (Math.PI * 2 / 64) * 0.55;
      P.add(ringBand(lineR, x - 0.06, x + 0.06, 3, 1, true, a0, a1), glowMat('set'), { c: WHITE, k: 1.6, uv: 'keep' });
    }
  }
  for (const x of [-HW + 0.45, HW - 0.45]) P.add(ringBand(lineR, x - 0.05, x + 0.05, SEG, 1, true), glowMat('set'), { c: CYAN, k: 2.6, uv: 'keep' });
  // Außenrippen
  for (let i = 0; i < 16; i++) {
    const th = (i / 16) * Math.PI * 2 + Math.PI / 16, R = ROUT + 0.12;
    P.add(roundedBox(2 * HW + 0.5, 0.28, 0.45, 0.08, 2), metal, { p: [0, 6 - R * Math.cos(th), -R * Math.sin(th)], r: [-th, 0, 0], c: '#9aa3b2' });
  }
  // Stützpfeiler links/rechts bis zur Ring-Mitte
  for (const s of [-1, 1]) {
    const x = s * (HW + 0.75);
    P.add(roundedBox(0.6, 6.4, 0.9, 0.12, 3, 1, 4, 1), shell, { p: [x, 3.2, 0], c: '#e3e8ef' });
    P.add(roundedBox(0.7, 0.4, 2.6, 0.1, 2, 1, 1, 2), metal, { p: [x, 0.2, 0], c: '#59606d' });
    P.add(roundedBox(0.9, 0.5, 0.7, 0.1, 2), metal, { p: [s * (HW + 0.45), 6, 0], c: '#8b93a1' });
    P.add(roundedBox(0.06, 5.2, 0.06, 0.02, 2), glowMat('set'), { p: [x + s * 0.31, 3.1, 0.3], c: CYAN, k: 2.6 });
  }
  return P;
}
export function makeLoop() {
  const root = new THREE.Group();
  meshesFrom(cached('parts|loop', () => loopParts().build()), root, { cast: true, receive: true });
  return {
    object3d: root,
    update(dt, t) { loopTime.value = t; },
    reset() {},
  };
}
