// Sammelobjekte: Splitter (shard), Prisma (prism), Power-ups (Glas-Orb mit 3D-Symbol).
import * as THREE from 'three';
import {
  cached, Parts, meshesFrom, crystalGeo, extrudeShape, roundedRectShape, polyShape, roundedBox,
  glowMat, chromeMat, patchRim, patchVColorEmissive, lin,
} from './common.js';

// ---------------------------------------------------------------- Shard
const shardGeo = () => cached('geo|shard', () => {
  const g = crystalGeo(0.15, 0.27, 0.23, 0.06, 6, 0.4);
  g.computeBoundingSphere();
  return g;
});
const shardMat = (color) => cached('mat|shard|' + (color || ''), () => {
  const m = new THREE.MeshStandardMaterial({
    color: color || '#38d8ff',
    emissive: color || '#0096d6', emissiveIntensity: 0.8, roughness: 0.14, metalness: 0.2, flatShading: true,
  });
  return patchRim(m, { color: '#7ff4ff', power: 3.0, strength: 0.9, key: 'shard' });
});

export function makeShard(opts) {
  const root = new THREE.Group();
  const mat = shardMat(opts.color);
  const mesh = new THREE.Mesh(shardGeo(), mat);
  root.add(mesh);
  const phase = Math.random() * Math.PI * 2;
  mesh.rotation.y = phase;
  return {
    object3d: root,
    update(dt, t) {
      mesh.rotation.y = t * 2.6 + phase;
      mesh.position.y = Math.sin(t * 3.1 + phase) * 0.05;
      mat.emissiveIntensity = 0.75 + 0.3 * Math.sin(t * 5.0);
    },
    reset() { mesh.position.y = 0; },
  };
}

// ---------------------------------------------------------------- Prism (Premium)
function gemGeo() {
  // Brillant-Schliff: Tafel, Krone, Rondiste, Pavillon. Facetten in Regenbogen-Farben.
  const sides = 8, rg = 0.3, rt = 0.17, yt = 0.24, yg = 0.04, yb = -0.42;
  const pos = [], col = [];
  const c = new THREE.Color();
  const P = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const push = (pts, hue, light = 0.6) => {
    c.setHSL(hue % 1, 1, light * 0.82);
    for (const p of pts) { pos.push(...p); col.push(c.r, c.g, c.b); }
  };
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2, am = (a0 + a1) / 2;
    const hue = i / sides;
    // Tafel
    push([[0, yt, 0], P(a1, rt, yt), P(a0, rt, yt)], hue, 0.62);
    // Krone (zwei Dreiecke pro Seite für mehr Glitzern)
    push([P(a0, rt, yt), P(am, rg, yg + 0.04), P(a0, rg, yg)], hue + 0.03, 0.6);
    push([P(a0, rt, yt), P(a1, rt, yt), P(am, rg, yg + 0.04)], hue + 0.06, 0.66);
    push([P(a1, rt, yt), P(a1, rg, yg), P(am, rg, yg + 0.04)], hue + 0.09, 0.6);
    // Rondiste
    push([P(a0, rg, yg), P(am, rg, yg + 0.04), P(a1, rg, yg)], hue + 0.05, 0.55);
    push([P(a0, rg, yg), P(a1, rg, yg), P(a1, rg, yg - 0.04)], hue + 0.05, 0.5);
    push([P(a0, rg, yg), P(a1, rg, yg - 0.04), P(a0, rg, yg - 0.04)], hue + 0.05, 0.5);
    // Pavillon
    push([P(a0, rg, yg - 0.04), P(a1, rg, yg - 0.04), [0, yb, 0]], hue + 0.12, 0.55);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.translate(0, 0.08, 0);
  return g;
}
function rainbowTorus(R, tube, seg = 96) {
  const g = new THREE.TorusGeometry(R, tube, 6, seg);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = g.attributes.position.getX(i), y = g.attributes.position.getY(i);
    c.setHSL((Math.atan2(y, x) / (Math.PI * 2) + 1) % 1, 1, 0.5).multiplyScalar(1.8);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
export function makePrism() {
  const root = new THREE.Group();
  const geo = cached('geo|prism', gemGeo);
  const mat = cached('mat|prism', () => patchVColorEmissive(new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.06, metalness: 0.25, flatShading: true,
    iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [200, 600],
    clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#ffffff', emissiveIntensity: 0.4,
  }), 'prism'));
  const gem = new THREE.Mesh(geo, mat);
  gem.scale.setScalar(1.05);
  root.add(gem);
  const ringGeo = cached('geo|prismRing', () => rainbowTorus(0.46, 0.009));
  const ringMat = glowMat('prismRing');
  const r1 = new THREE.Mesh(ringGeo, ringMat), r2 = new THREE.Mesh(ringGeo, ringMat);
  r1.rotation.x = Math.PI / 2 + 0.35; r2.rotation.x = Math.PI / 2 - 0.35;
  const rings = new THREE.Group(); rings.add(r1, r2); root.add(rings);
  const phase = Math.random() * 6;
  return {
    object3d: root,
    update(dt, t) {
      gem.rotation.y = t * 1.9 + phase;
      gem.position.y = Math.sin(t * 2.4 + phase) * 0.06;
      rings.rotation.y = -t * 1.3;
      r1.rotation.z = t * 2.0; r2.rotation.z = -t * 1.7;
      mat.emissiveIntensity = 0.35 + 0.15 * Math.sin(t * 4);
    },
    reset() {},
  };
}

// ---------------------------------------------------------------- Power-ups
export const PU_COLORS = {
  pu_magnet: '#ff3d63',
  pu_shield: '#3d9bff',
  pu_multiplier: '#ffc531',
  pu_dash: '#b35cff',
  pu_megashard: '#1fe3ff',
};

const symbolMat = () => cached('mat|puSymbol', () => patchVColorEmissive(new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.3, metalness: 0.15, emissive: '#ffffff', emissiveIntensity: 0.3,
}), 'puSym'));
const symbolGlowMat = () => glowMat('puGlow');

function horseshoe() {
  const R = 0.21, r = 0.095, L = 0.1;
  const s = new THREE.Shape();
  s.moveTo(-R, L); s.lineTo(-R, 0);
  s.absarc(0, 0, R, Math.PI, Math.PI * 2, false);
  s.lineTo(R, L); s.lineTo(r, L); s.lineTo(r, 0);
  s.absarc(0, 0, r, Math.PI * 2, Math.PI, true);
  s.lineTo(-r, L); s.closePath();
  return { shape: s, R, r, L };
}
function shieldShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w, h * 0.55);
  s.quadraticCurveTo(0, h * 0.75, w, h * 0.55);
  s.lineTo(w, h * 0.05);
  s.quadraticCurveTo(w * 0.95, -h * 0.55, 0, -h);
  s.quadraticCurveTo(-w * 0.95, -h * 0.55, -w, h * 0.05);
  s.closePath();
  return s;
}
function starShape(ro, ri, n = 5) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 + (i / (n * 2)) * Math.PI * 2;
    const r = i % 2 ? ri : ro;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return polyShape(pts);
}
function annulusSector(cx, cy, ro, ri, a0, a1) {
  const s = new THREE.Shape();
  s.moveTo(cx + Math.cos(a0) * ro, cy + Math.sin(a0) * ro);
  s.absarc(cx, cy, ro, a0, a1, a1 < a0);
  s.lineTo(cx + Math.cos(a1) * ri, cy + Math.sin(a1) * ri);
  s.absarc(cx, cy, ri, a1, a0, a1 >= a0);
  s.closePath();
  return s;
}

function buildSymbol(kind) {
  const P = new Parts();
  const sm = symbolMat(), gm = symbolGlowMat(), cm = chromeMat();
  const col = PU_COLORS[kind];
  if (kind === 'pu_magnet') {
    const { shape, R, r, L } = horseshoe();
    const g = extrudeShape(shape, 0.15, 0.025, 2, 24);
    P.add(g, sm, { p: [0, -0.03, 0], c: col });
    const tip = roundedBox(R - r + 0.035, 0.1, 0.16, 0.025, 2);
    P.add(tip, cm, { p: [-(R + r) / 2, L + 0.02, 0], c: '#e8eef5' });
    P.add(tip, cm, { p: [(R + r) / 2, L + 0.02, 0], c: '#e8eef5' });
    // kleine Feldlinien-Funken über den Polen
    const spark = new THREE.OctahedronGeometry(0.03, 0);
    P.add(spark, gm, { p: [-(R + r) / 2, L + 0.14, 0], c: '#ffd0dc', k: 3 });
    P.add(spark, gm, { p: [(R + r) / 2, L + 0.14, 0], c: '#cfe4ff', k: 3 });
  } else if (kind === 'pu_shield') {
    P.add(extrudeShape(shieldShape(0.2, 0.26), 0.1, 0.03, 2, 16), sm, { c: col });
    P.add(extrudeShape(shieldShape(0.135, 0.18), 0.06, 0.02, 2, 16), cm, { p: [0, 0.01, 0.045], c: '#dfeaff' });
    P.add(extrudeShape(starShape(0.075, 0.032), 0.04, 0.012, 1), gm, { p: [0, 0.03, 0.08], c: '#bfe0ff', k: 3.2 });
  } else if (kind === 'pu_multiplier') {
    const bar = extrudeShape(roundedRectShape(0.055, 0.25, 0.02), 0.11, 0.022, 2);
    P.add(bar, sm, { p: [-0.12, -0.03, 0], r: [0, 0, Math.PI / 4], c: '#ffffff' });
    P.add(bar, sm, { p: [-0.12, -0.03, 0], r: [0, 0, -Math.PI / 4], c: '#ffffff' });
    // "2" aus Bogen + Diagonale + Fußbalken
    const two = [
      extrudeShape(annulusSector(0.1, 0.075, 0.105, 0.045, Math.PI * 0.95, -Math.PI * 0.22), 0.11, 0.022, 2, 20),
      extrudeShape(roundedRectShape(0.06, 0.21, 0.015), 0.11, 0.022, 2),
      extrudeShape(roundedRectShape(0.21, 0.06, 0.02), 0.11, 0.022, 2),
    ];
    P.add(two[0], sm, { p: [0, 0, 0], c: col });
    P.add(two[1], sm, { p: [0.105, -0.07, 0], r: [0, 0, -0.78], c: col });
    P.add(two[2], sm, { p: [0.11, -0.15, 0], c: col });
  } else if (kind === 'pu_dash') {
    const bolt = polyShape([[-0.03, 0.29], [0.15, 0.29], [0.04, 0.06], [0.15, 0.06], [-0.09, -0.3], [-0.01, -0.03], [-0.13, -0.03]]);
    P.add(extrudeShape(bolt, 0.1, 0.022, 2), sm, { p: [0, 0, 0], c: '#fff6c0' });
    P.add(extrudeShape(bolt, 0.03, 0.0, 1), gm, { p: [0.0, 0.0, -0.075], s: [1.12, 1.08, 1], c: col, k: 3 });
    // Speed-Streifen
    const st = roundedBox(0.16, 0.022, 0.022, 0.01, 1);
    P.add(st, gm, { p: [-0.2, 0.12, 0], c: '#e7c8ff', k: 2.5 });
    P.add(st, gm, { p: [-0.24, 0.04, 0], c: '#e7c8ff', k: 2.5 });
    P.add(st, gm, { p: [-0.21, -0.04, 0], c: '#e7c8ff', k: 2.5 });
  } else if (kind === 'pu_megashard') {
    const big = crystalGeo(0.11, 0.24, 0.2, 0.05, 6, 0.4);
    const sm2 = cached('mat|megaCrystal', () => patchRim(new THREE.MeshStandardMaterial({
      vertexColors: true, emissive: '#18d6ff', emissiveIntensity: 1.6, roughness: 0.1, metalness: 0.3, flatShading: true,
    }), { color: '#e0ffff', power: 2, strength: 1.2, key: 'mega' }));
    P.add(big, sm2, { p: [0, 0.02, 0], c: '#a9fbff' });
    P.add(big, sm2, { p: [-0.13, -0.06, 0.02], r: [0, 0, 0.55], s: 0.6, c: '#a9fbff' });
    P.add(big, sm2, { p: [0.13, -0.07, -0.02], r: [0, 1, -0.5], s: 0.55, c: '#a9fbff' });
    P.add(big, sm2, { p: [0.02, -0.12, 0.1], r: [0.8, 0, 0.2], s: 0.42, c: '#a9fbff' });
  }
  return P;
}

const orbGeo = () => cached('geo|puOrb', () => new THREE.SphereGeometry(0.46, 40, 24));
const orbMat = (kind) => cached('mat|puOrb|' + kind, () => {
  const col = new THREE.Color(PU_COLORS[kind]);
  const m = new THREE.MeshPhysicalMaterial({
    color: col.clone().lerp(new THREE.Color('#ffffff'), 0.5), transparent: true, opacity: 0.08,
    roughness: 0.03, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false,
    envMapIntensity: 1.2, specularIntensity: 1,
  });
  return patchRim(m, { color: PU_COLORS[kind], power: 3.2, strength: 1.5, key: 'orb' });
});
const haloGeo = () => cached('geo|puHalo', () => new THREE.TorusGeometry(0.56, 0.008, 5, 96));
const haloMat = (kind) => cached('mat|puHalo|' + kind, () => {
  const m = new THREE.MeshBasicMaterial({ color: lin(PU_COLORS[kind], 2.0) });
  m.userData.glow = true;
  return m;
});
const bandGeo = () => cached('geo|puBand', () => {
  const P = new Parts();
  P.add(new THREE.TorusGeometry(0.465, 0.03, 10, 64), chromeMat(), { r: [Math.PI / 2, 0, 0], c: '#dfe6ee' });
  return P.build();
});

export function makePowerup(kind) {
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const symbol = new THREE.Group();
  const built = cached('parts|sym|' + kind, () => buildSymbol(kind).build());
  meshesFrom(built, symbol, { cast: false });
  symbol.scale.setScalar(1.3);
  inner.add(symbol);
  const orb = new THREE.Mesh(orbGeo(), orbMat(kind));
  orb.renderOrder = 2;
  inner.add(orb);
  const halo = new THREE.Mesh(haloGeo(), haloMat(kind));
  inner.add(halo);
  const phase = Math.random() * 6;
  return {
    object3d: root,
    update(dt, t) {
      inner.position.y = Math.sin(t * 2.2 + phase) * 0.07;
      symbol.rotation.y = Math.sin(t * 1.6 + phase) * 0.75;
      halo.rotation.set(Math.PI / 2 + 0.35 + 0.15 * Math.sin(t * 0.9 + phase), t * 1.4, 0.2 * Math.sin(t * 0.7));
      const s = 1 + 0.035 * Math.sin(t * 5 + phase);
      orb.scale.setScalar(s);
    },
    reset() { inner.position.y = 0; },
  };
}
