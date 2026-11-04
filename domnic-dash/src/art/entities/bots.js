// Gegner-Bots (eigenes Design): freundlich-fiese Roboter mit LED-Augen.
// Angreifbare Bots: Orange/Graphit mit gelben LED-Augen. Stachel-Bot: Karmin/Chrom, rote Augen, glühende Spitzen.
// Alle schauen nach +Z (zum Spieler).
import * as THREE from 'three';
import {
  cached, Parts, meshesFrom, roundedBox, extrudeShape, polyShape,
  glowMat, paintMat, metalMat, chromeMat, rubberMat, darkMat, additiveMat,
} from './common.js';

const ORANGE = '#ff7a1f', ORANGE2 = '#ffa24a', GRAPH = '#2b2e37', GRAPH2 = '#3b3f4b', LED = '#ffd23a', LEDK = 3.6;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _mq = new THREE.Quaternion(), _mm = new THREE.Matrix4(), _ms = new THREE.Vector3(1, 1, 1);

/** Zylinder/Kegel zwischen zwei Punkten. */
function beam(P, mat, a, b, r0, r1, o = {}) {
  _a.set(...a); _b.set(...b);
  _d.subVectors(_b, _a);
  const len = _d.length();
  const g = new THREE.CylinderGeometry(r1 === undefined ? r0 : r1, r0, len, o.seg || 12, 1);
  _mq.setFromUnitVectors(_up, _d.normalize());
  _mm.compose(_a.add(_b).multiplyScalar(0.5), _mq, _ms);
  P.add(g, mat, { ...o, m: _mm.clone() });
}

function eyeShape(w, h, slant) {
  // Trapez-LED (schräg = "fies")
  return polyShape([[-w, h - slant], [w, h + slant], [w * 0.9, -h], [-w * 0.9, -h]]);
}

function animatedGroup(key, build, parent, opts) {
  const g = new THREE.Group();
  const built = cached('parts|' + key, () => build().build());
  meshesFrom(built, g, opts);
  parent.add(g);
  return g;
}

// ---------------------------------------------------------------- bot_crawler (~1.5 breit, 0.9 hoch)
function crawlerBody() {
  const P = new Parts();
  const paint = paintMat(), dark = darkMat(), glow = glowMat('bot');
  const dome = new THREE.SphereGeometry(0.5, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  P.add(dome, paint, { p: [0, 0.4, 0], s: [1.1, 0.8, 1.0], c: ORANGE });
  // Panzer-Rippen
  for (const z of [-0.17, 0.1]) {
    const rc = Math.sqrt(0.25 - z * z) / 0.5 + 0.012;
    const t = new THREE.TorusGeometry(0.5, 0.025, 6, 40, Math.PI);
    P.add(t, paint, { p: [0, 0.4, z], s: [1.1 * rc, 0.8 * rc, 1], c: ORANGE2 });
  }
  P.add(new THREE.CylinderGeometry(0.5, 0.42, 0.18, 32), dark, { p: [0, 0.33, 0], s: [1.1, 1, 1], c: GRAPH });
  // Gesichtsplatte
  P.add(roundedBox(0.62, 0.24, 0.16, 0.07, 3), dark, { p: [0, 0.5, 0.43], r: [-0.25, 0, 0], c: '#14161c' });
  // Brauen (V-förmig = fies)
  P.add(roundedBox(0.2, 0.05, 0.08, 0.02, 2), paint, { p: [-0.14, 0.65, 0.44], r: [-0.3, 0, -0.32], c: GRAPH2 });
  P.add(roundedBox(0.2, 0.05, 0.08, 0.02, 2), paint, { p: [0.14, 0.65, 0.44], r: [-0.3, 0, 0.32], c: GRAPH2 });
  // Antenne
  beam(P, metalMat(), [0, 0.72, -0.15], [0.05, 0.86, -0.2], 0.015, 0.012, { c: '#9aa0aa', seg: 6 });
  P.add(new THREE.SphereGeometry(0.035, 10, 8), glow, { p: [0.05, 0.875, -0.2], c: '#ff5a2a', k: 4 });
  // Rücken-Lüfter
  P.add(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 18), dark, { p: [0, 0.72, -0.28], r: [-0.6, 0, 0], c: GRAPH });
  P.add(new THREE.CylinderGeometry(0.08, 0.08, 0.052, 18), glow, { p: [0, 0.72, -0.28], r: [-0.6, 0, 0], c: '#ff8a2a', k: 2.2 });
  return P;
}
function crawlerEyes() {
  const P = new Parts();
  const glow = glowMat('bot');
  const e = extrudeShape(eyeShape(0.08, 0.045, 0.02), 0.03, 0.008, 1);
  P.add(e, glow, { p: [-0.13, 0, 0], r: [0, 0, 0], c: LED, k: LEDK });
  P.add(e, glow, { p: [0.13, 0, 0], s: [-1, 1, 1], c: LED, k: LEDK });
  return P;
}
function crawlerLeg() {
  const P = new Parts();
  const dark = darkMat(), paint = paintMat(), metal = metalMat();
  beam(P, metal, [0, 0, 0], [0.26, 0.2, 0], 0.045, 0.04, { c: '#7d838f' });
  P.add(new THREE.SphereGeometry(0.065, 12, 10), paint, { p: [0.26, 0.2, 0], c: ORANGE });
  beam(P, dark, [0.26, 0.2, 0], [0.34, -0.33, 0], 0.05, 0.02, { c: GRAPH });
  P.add(new THREE.SphereGeometry(0.03, 8, 6), glowMat('bot'), { p: [0.34, -0.345, 0], c: '#ff8a3a', k: 2.5 });
  return P;
}
function crawlerMandible() {
  const P = new Parts();
  P.add(new THREE.ConeGeometry(0.04, 0.2, 8), metalMat(), { p: [0, -0.06, 0.06], r: [1.2, 0, 0], c: '#c9ced6' });
  return P;
}
export function makeCrawler() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  animatedGroup('crawlerBody', crawlerBody, body);
  const eyes = animatedGroup('crawlerEyes', crawlerEyes, body, { cast: false });
  eyes.position.set(0, 0.52, 0.505); eyes.rotation.x = -0.25;
  const mands = [];
  for (const s of [-1, 1]) {
    const m = animatedGroup('crawlerMand', crawlerMandible, body);
    m.position.set(0.12 * s, 0.36, 0.42);
    mands.push(m);
  }
  const legs = [];
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(0.47 * side, 0.38, -0.3 + i * 0.3);
    pivot.scale.x = side;
    pivot.rotation.y = (i - 1) * 0.35 * side;
    animatedGroup('crawlerLeg', crawlerLeg, pivot);
    root.add(pivot);
    legs.push({ pivot, side, base: (i - 1) * 0.35, ph: ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI });
  }
  const phase = Math.random() * 10;
  let blink = 0;
  return {
    object3d: root,
    update(dt, t) {
      const w = 9;
      for (const L of legs) {
        const s = Math.sin(t * w + L.ph + phase);
        L.pivot.rotation.y = (L.base + s * 0.28) * L.side;
        L.pivot.rotation.z = Math.max(0, Math.cos(t * w + L.ph + phase)) * 0.3 * L.side;
      }
      body.position.y = Math.abs(Math.sin(t * w + phase)) * 0.03;
      body.rotation.z = Math.sin(t * w * 0.5 + phase) * 0.03;
      const mo = 0.15 + 0.15 * Math.sin(t * 7 + phase);
      mands[0].rotation.y = mo; mands[1].rotation.y = -mo;
      blink = (t + phase) % 3.2;
      eyes.scale.y = blink < 0.12 ? 0.15 : 1;
    },
    reset() { eyes.scale.y = 1; },
  };
}

// ---------------------------------------------------------------- bot_flyer (Ursprung Mitte, Unterkante ≥ 0.9 bei y=1.5)
function flyerBody() {
  const P = new Parts();
  const paint = paintMat(), dark = darkMat(), metal = metalMat(), glow = glowMat('bot');
  P.add(new THREE.SphereGeometry(0.38, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), paint, { c: ORANGE });
  P.add(new THREE.SphereGeometry(0.38, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), dark, { c: GRAPH });
  P.add(new THREE.TorusGeometry(0.38, 0.03, 8, 48), chromeMat(), { r: [Math.PI / 2, 0, 0], c: '#d5dae2' });
  // Augenhöhle
  P.add(new THREE.CylinderGeometry(0.2, 0.22, 0.12, 32), dark, { p: [0, 0.03, 0.32], r: [Math.PI / 2, 0, 0], c: '#121318' });
  // Braue (fies)
  P.add(roundedBox(0.36, 0.07, 0.12, 0.03, 2), paint, { p: [0, 0.25, 0.3], r: [-0.4, 0, 0], c: ORANGE2 });
  // Arme zu den Rotoren
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    beam(P, metal, [x * 0.24, 0.05, z * 0.16], [x * 0.6, 0.12, z * 0.4], 0.04, 0.035, { c: '#8a909b' });
    P.add(new THREE.CylinderGeometry(0.075, 0.085, 0.13, 16), dark, { p: [x * 0.62, 0.14, z * 0.41], c: GRAPH2 });
    P.add(new THREE.TorusGeometry(0.08, 0.012, 6, 20), glow, { p: [x * 0.62, 0.1, z * 0.41], r: [Math.PI / 2, 0, 0], c: LED, k: 2.4 });
  }
  // Stachel unten + Antenne
  P.add(new THREE.ConeGeometry(0.07, 0.2, 10), metal, { p: [0, -0.46, 0], r: [Math.PI, 0, 0], c: '#9da3ad' });
  P.add(new THREE.SphereGeometry(0.03, 8, 6), glow, { p: [0, -0.565, 0], c: '#ff4a2a', k: 4 });
  beam(P, metal, [0.08, 0.34, -0.1], [0.14, 0.52, -0.16], 0.013, 0.01, { c: '#9aa0aa', seg: 6 });
  P.add(new THREE.SphereGeometry(0.03, 8, 6), glow, { p: [0.14, 0.535, -0.16], c: '#ff5a2a', k: 4 });
  return P;
}
function flyerEye() {
  const P = new Parts();
  const glow = glowMat('bot');
  P.add(new THREE.TorusGeometry(0.13, 0.035, 10, 36), glow, { c: LED, k: LEDK });
  P.add(new THREE.CircleGeometry(0.1, 28), glow, { p: [0, 0, -0.01], c: '#ff9a1a', k: 1.4 });
  P.add(new THREE.CircleGeometry(0.05, 20), glow, { p: [0, 0, 0.005], c: '#1a0a00', k: 1 });
  P.add(new THREE.CircleGeometry(0.018, 10), glow, { p: [0.025, 0.03, 0.01], c: '#ffffff', k: 3 });
  return P;
}
function rotor() {
  const P = new Parts();
  const dark = darkMat();
  P.add(roundedBox(0.6, 0.014, 0.07, 0.006, 1), dark, { r: [0.12, 0, 0], c: '#1d1f25' });
  P.add(roundedBox(0.07, 0.014, 0.6, 0.006, 1), dark, { r: [0, 0, 0.12], c: '#1d1f25' });
  P.add(new THREE.SphereGeometry(0.04, 10, 8), chromeMat(), { c: '#d0d5dc' });
  return P;
}
const blurMat = () => additiveMat('rotorBlur', { opacity: 0.22 });
export function makeFlyer() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  animatedGroup('flyerBody', flyerBody, body);
  const eye = animatedGroup('flyerEye', flyerEye, body, { cast: false });
  eye.position.set(0, 0.03, 0.39);
  const rotors = [];
  const discGeo = cached('geo|rotorDisc', () => {
    const g = new THREE.CircleGeometry(0.31, 32); g.rotateX(-Math.PI / 2);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const x = g.attributes.position.getX(i), z = g.attributes.position.getZ(i); const r = Math.hypot(x, z) / 0.31; const v = 0.15 + 0.85 * r * r; col[i * 3] = v; col[i * 3 + 1] = v; col[i * 3 + 2] = v * 1.05; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const r = animatedGroup('rotor', rotor, body);
    r.position.set(x * 0.62, 0.22, z * 0.41);
    const disc = new THREE.Mesh(discGeo, blurMat());
    disc.position.set(x * 0.62, 0.225, z * 0.41);
    body.add(disc);
    rotors.push(r);
  }
  const phase = Math.random() * 10;
  return {
    object3d: root,
    update(dt, t) {
      for (let i = 0; i < rotors.length; i++) rotors[i].rotation.y = t * (38 + i * 3) * (i % 2 ? 1 : -1);
      body.position.y = Math.sin(t * 3 + phase) * 0.06;
      body.rotation.z = Math.sin(t * 1.7 + phase) * 0.12;
      body.rotation.x = 0.12 + Math.sin(t * 2.3 + phase) * 0.05;
      const b = (t + phase) % 2.7;
      eye.scale.y = b < 0.1 ? 0.12 : 1;
      eye.position.x = Math.sin(t * 0.9 + phase) * 0.03;
    },
    reset() { eye.scale.y = 1; },
  };
}

// ---------------------------------------------------------------- bot_spiked (~1.4 breit, 1.3 hoch) – NICHT angreifbar
const CRIMSON = '#b0122c';
function spikedBody() {
  const P = new Parts();
  const paint = paintMat(), dark = darkMat(), glow = glowMat('bot');
  P.add(new THREE.SphereGeometry(0.45, 32, 20), paint, { p: [0, 0.62, 0], c: CRIMSON });
  // Panzerbänder
  P.add(new THREE.TorusGeometry(0.455, 0.035, 8, 48), dark, { p: [0, 0.62, 0], r: [Math.PI / 2, 0, 0], c: '#1d1d22' });
  P.add(new THREE.TorusGeometry(0.47, 0.018, 6, 48), glowMat('botRed'), { p: [0, 0.62, 0], r: [Math.PI / 2, 0, 0], c: '#ff2626', k: 3.2 });
  // Visier mit rotem Schlitz-Auge
  P.add(roundedBox(0.5, 0.2, 0.2, 0.08, 3), dark, { p: [0, 0.74, 0.36], r: [-0.15, 0, 0], c: '#121216' });
  // Zahn-Kiefer
  for (let i = 0; i < 5; i++) P.add(new THREE.ConeGeometry(0.035, 0.09, 4), chromeMat(), { p: [-0.16 + i * 0.08, 0.5, 0.41], r: [Math.PI + 0.2, 0, 0], c: '#e8ecf2' });
  P.add(roundedBox(0.44, 0.06, 0.1, 0.025, 2), dark, { p: [0, 0.545, 0.39], c: '#1d1d22' });
  // Füße
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    beam(P, metalMat(), [Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2], [Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42], 0.06, 0.05, { c: '#5a5e68' });
    P.add(roundedBox(0.2, 0.06, 0.24, 0.025, 2), dark, { p: [Math.cos(a) * 0.43, 0.03, Math.sin(a) * 0.43], r: [0, -a, 0], c: '#202228' });
  }
  return P;
}
function spikedEye() {
  const P = new Parts();
  const glow = glowMat('botRed');
  const e = extrudeShape(eyeShape(0.075, 0.03, 0.025), 0.03, 0.006, 1);
  P.add(e, glow, { p: [-0.1, 0, 0], c: '#ff2a1a', k: 4.5 });
  P.add(e, glow, { p: [0.1, 0, 0], s: [-1, 1, 1], c: '#ff2a1a', k: 4.5 });
  return P;
}
function spikeShell() {
  const P = new Parts();
  const chrome = chromeMat(), glow = glowMat('botRed');
  const N = 46;
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const rr = Math.sqrt(1 - y * y);
    const th = ga * i;
    const d = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
    if (d.y < -0.35) continue;                 // keine Stacheln in den Boden
    if (d.z > 0.62 && d.y < 0.55 && d.y > -0.2) continue;  // Gesicht frei lassen
    const base = d.clone().multiplyScalar(0.4), tip = d.clone().multiplyScalar(0.7), mid = d.clone().multiplyScalar(0.64);
    beam(P, chrome, [base.x, base.y + 0.62, base.z], [mid.x, mid.y + 0.62, mid.z], 0.075, 0.02, { c: '#dfe3ea', seg: 8 });
    beam(P, glow, [mid.x, mid.y + 0.62, mid.z], [tip.x, tip.y + 0.62, tip.z], 0.021, 0.0, { c: '#ff3a1a', k: 4, seg: 6 });
  }
  return P;
}
export function makeSpiked() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  animatedGroup('spikedBody', spikedBody, body);
  const shell = animatedGroup('spikeShell', spikeShell, body);
  shell.position.y = 0.62; shell.children.forEach((m) => { m.position.y = -0.62; });
  const eye = animatedGroup('spikedEye', spikedEye, body, { cast: false });
  eye.position.set(0, 0.75, 0.465); eye.rotation.x = -0.15;
  const phase = Math.random() * 10;
  return {
    object3d: root,
    update(dt, t) {
      shell.rotation.y = Math.sin(t * 1.4 + phase) * 0.35;
      const s = 1 + 0.06 * Math.max(0, Math.sin(t * 4 + phase));
      shell.scale.setScalar(s);
      body.position.y = Math.abs(Math.sin(t * 5 + phase)) * 0.03;
      body.rotation.z = Math.sin(t * 2.5 + phase) * 0.05;
      eye.scale.y = 0.75 + 0.25 * Math.sin(t * 9 + phase);
    },
    reset() {},
  };
}

// ---------------------------------------------------------------- bot_roller (Rad ~1.2 Ø, kommt entgegen)
const WR = 0.61; // Rad-Außenradius
function wheel() {
  const P = new Parts();
  const rub = rubberMat(), chrome = chromeMat(), glow = glowMat('bot'), paint = paintMat();
  const tire = new THREE.TorusGeometry(0.5, 0.105, 14, 64); tire.rotateY(Math.PI / 2);
  P.add(tire, rub, { c: '#1b1c20' });
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    P.add(roundedBox(0.2, 0.05, 0.07, 0.02, 1), rub, { p: [0, Math.cos(a) * 0.585, Math.sin(a) * 0.585], r: [-a, 0, 0], c: '#232428' });
  }
  const rim = new THREE.TorusGeometry(0.4, 0.035, 10, 64); rim.rotateY(Math.PI / 2);
  P.add(rim, chrome, { c: '#cfd4dc' });
  const rimG = new THREE.TorusGeometry(0.375, 0.014, 6, 64); rimG.rotateY(Math.PI / 2);
  P.add(rimG, glow, { c: '#ff8a1f', k: 3.2 });
  // Felgen-Speichen (asymmetrisch → Drehung sichtbar)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    P.add(roundedBox(0.05, 0.1, 0.045, 0.015, 1), paint, { p: [0.0, Math.cos(a) * 0.44, Math.sin(a) * 0.44], r: [-a, 0, 0], c: ORANGE });
  }
  return P;
}
function rollerBody() {
  const P = new Parts();
  const paint = paintMat(), dark = darkMat(), glow = glowMat('bot');
  P.add(new THREE.SphereGeometry(0.3, 28, 18), paint, { c: ORANGE });
  P.add(new THREE.SphereGeometry(0.305, 28, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), dark, { c: GRAPH });
  // Achs-Kappen seitlich
  for (const s of [-1, 1]) {
    P.add(new THREE.CylinderGeometry(0.16, 0.18, 0.12, 24), dark, { p: [s * 0.3, 0, 0], r: [0, 0, Math.PI / 2], c: GRAPH2 });
    P.add(new THREE.TorusGeometry(0.12, 0.018, 6, 24), glow, { p: [s * 0.365, 0, 0], r: [0, Math.PI / 2, 0], c: LED, k: 2.6 });
    P.add(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 12), chromeMat(), { p: [s * 0.38, 0, 0], r: [0, 0, Math.PI / 2], c: '#d0d5dc' });
  }
  // Visier
  P.add(roundedBox(0.4, 0.13, 0.14, 0.05, 3), dark, { p: [0, 0.06, 0.24], r: [-0.1, 0, 0], c: '#111217' });
  P.add(roundedBox(0.16, 0.045, 0.08, 0.02, 2), paint, { p: [-0.1, 0.17, 0.25], r: [-0.2, 0, -0.35], c: GRAPH2 });
  P.add(roundedBox(0.16, 0.045, 0.08, 0.02, 2), paint, { p: [0.1, 0.17, 0.25], r: [-0.2, 0, 0.35], c: GRAPH2 });
  // Kamm-Finne
  P.add(roundedBox(0.04, 0.12, 0.26, 0.02, 2), paint, { p: [0, 0.31, -0.04], c: ORANGE2 });
  return P;
}
function rollerEyes() {
  const P = new Parts();
  const e = extrudeShape(eyeShape(0.06, 0.03, 0.016), 0.02, 0.006, 1);
  P.add(e, glowMat('bot'), { p: [-0.085, 0, 0], c: LED, k: LEDK });
  P.add(e, glowMat('bot'), { p: [0.085, 0, 0], s: [-1, 1, 1], c: LED, k: LEDK });
  return P;
}
export function makeRoller() {
  const root = new THREE.Group();
  const wh = animatedGroup('rollerWheel', wheel, root);
  wh.position.y = WR;
  const body = new THREE.Group(); body.position.y = WR; root.add(body);
  animatedGroup('rollerBody', rollerBody, body);
  const eyes = animatedGroup('rollerEyes', rollerEyes, body, { cast: false });
  eyes.position.set(0, 0.07, 0.315); eyes.rotation.x = -0.1;
  const phase = Math.random() * 10;
  return {
    object3d: root,
    update(dt, t, ctx) {
      const v = (ctx && ctx.rollSpeed) || 9; // m/s eigene Rollgeschwindigkeit
      wh.rotation.x += dt * v / WR;
      body.rotation.x = -0.12 + Math.sin(t * 6 + phase) * 0.04;
      body.position.y = WR + Math.abs(Math.sin(t * 12 + phase)) * 0.015;
      const b = (t + phase) % 3;
      eyes.scale.y = b < 0.1 ? 0.15 : 1;
    },
    reset() { wh.rotation.x = 0; eyes.scale.y = 1; },
  };
}
