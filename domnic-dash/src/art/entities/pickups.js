// Sammelobjekte: Splitter (shard), Prisma (prism), Power-ups (Glas-Orb mit 3D-Symbol).
import * as E from '../../engine/index.js';
import {
  cached, Parts, meshesFrom, crystalGeo, extrudeShape, roundedRectShape, polyShape, roundedBox, sectorShape,
  glowMat, chromeMat, lin, HOOK_VCOLOR_EMISSIVE,
} from './common.js';

// ---------------------------------------------------------------- Shard
const shardGeo = () => cached('geo|shard', () => crystalGeo(0.15, 0.27, 0.23, 0.06, 6, 0.4));
const shardMat = (color) => cached('mat|shard|' + (color || ''), () => new E.LitMaterial({
  color: color || '#5fe4ff', emissive: color || '#1fb4ff', emissiveIntensity: 1.1,
  roughness: 0.1, metalness: 0.1, flatShading: true, clearcoat: 0.8,
  rim: { color: '#b8fbff', power: 2.4, intensity: 1.3 },
}));

// Alle Splitter einer Farbe teilen sich EIN InstancedMesh (1 Draw-Call statt einem pro Splitter).
// Jeder Splitter bleibt ein eigenes, leeres Objekt (Position/Sichtbarkeit/Pooling wie bisher); die Instanz-Matrizen
// werden beim Rendern (updateMatrixWorld der Szene) aus allen sichtbaren Splittern neu geschrieben.
const SHARD_MAX = 512;
const _bm = new E.Matrix4(), _bp = new E.Vector3(), _br = new E.Vector3(), _bs = new E.Vector3();
function shardBatch(color) {
  return cached('batch|shard|' + (color || ''), () => {
    const mesh = new E.InstancedMesh(shardGeo(), shardMat(color), SHARD_MAX);
    mesh.name = 'shard-batch';
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.count = 0;
    const members = new Set();
    const baseUpdate = mesh.updateMatrixWorld;
    mesh.updateMatrixWorld = function (force) {
      baseUpdate.call(this, force);
      let n = 0;
      for (const m of members) {
        if (n >= SHARD_MAX) break;
        const r = m.root;
        if (!r.visible || !r.parent) continue;
        let q = r.parent, vis = true;
        while (q) { if (q.visible === false) { vis = false; break; } q = q.parent; }
        if (!vis) continue;
        const ps = r.position, rt = r.rotation, sc = r.scale;
        if (r.parent.parent) {
          // verschachtelt (z. B. Galerie): Eltern-Transformation einrechnen
          _bm.compose(_bp.set(ps.x, ps.y + m.bob, ps.z), _br.set(rt.x, rt.y + m.spin, rt.z), _bs.copy(sc)).premultiply(r.parent.matrixWorld);
          mesh.setMatrixAt(n, _bm);
        } else {
          mesh.setTransformAt(n, ps.x, ps.y + m.bob, ps.z, rt.x, rt.y + m.spin, rt.z, sc.x, sc.y, sc.z);
        }
        n++;
      }
      this.count = n;
      if (n) this.needsUpdate = true;
    };
    return { mesh, members };
  });
}

export function makeShard(opts) {
  const root = new E.Group();
  const mat = shardMat(opts.color);
  const batch = shardBatch(opts.color);
  const phase = Math.random() * Math.PI * 2;
  const member = { root, spin: phase, bob: 0 };
  batch.members.add(member);
  /** Sammel-Mesh einmalig in die oberste Ebene (Szene) hängen, in der dieser Splitter liegt. */
  function attach() {
    let top = root.parent;
    if (!top) return;
    while (top.parent) top = top.parent;
    if (batch.mesh.parent !== top) { if (batch.mesh.parent) batch.mesh.parent.remove(batch.mesh); top.add(batch.mesh); }
  }
  // schon beim ersten Matrix-Update der Szene (z. B. renderer.compile beim Vorwärmen) anhängen → Shader vorab gebaut
  const baseUMW = root.updateMatrixWorld;
  root.updateMatrixWorld = function (force) { baseUMW.call(this, force); if (!batch.mesh.parent) attach(); };
  return {
    object3d: root,
    update(dt, t) {
      if (batch.mesh.parent === null || batch.mesh.parent === undefined) attach();
      member.spin = t * 2.6 + phase;
      member.bob = Math.sin(t * 3.1 + phase) * 0.05;
      mat.emissiveIntensity = 1.05 + 0.4 * Math.sin(t * 5.0);
    },
    reset() { member.bob = 0; },
    dispose() { batch.members.delete(member); root.removeFromParent?.(); },
  };
}

// ---------------------------------------------------------------- Prism (Premium)
function gemGeo() {
  // Brillant-Schliff: Tafel, Krone, Rondiste, Pavillon. Facetten in Regenbogen-Farben.
  const sides = 8, rg = 0.3, rt = 0.17, yt = 0.24, yg = 0.04, yb = -0.42;
  const pos = [], col = [];
  const c = new E.Color();
  const P = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const push = (pts, hue, light = 0.6) => {
    c.setHSL(hue % 1, 0.95, light * 0.8);
    for (const p of pts) { pos.push(...p); col.push(c.r, c.g, c.b); }
  };
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2, am = (a0 + a1) / 2;
    const hue = i / sides;
    push([[0, yt, 0], P(a1, rt, yt), P(a0, rt, yt)], hue, 0.66);
    push([P(a0, rt, yt), P(am, rg, yg + 0.04), P(a0, rg, yg)], hue + 0.03, 0.6);
    push([P(a0, rt, yt), P(a1, rt, yt), P(am, rg, yg + 0.04)], hue + 0.06, 0.66);
    push([P(a1, rt, yt), P(a1, rg, yg), P(am, rg, yg + 0.04)], hue + 0.09, 0.6);
    push([P(a0, rg, yg), P(am, rg, yg + 0.04), P(a1, rg, yg)], hue + 0.05, 0.55);
    push([P(a0, rg, yg), P(a1, rg, yg), P(a1, rg, yg - 0.04)], hue + 0.05, 0.5);
    push([P(a0, rg, yg), P(a1, rg, yg - 0.04), P(a0, rg, yg - 0.04)], hue + 0.05, 0.5);
    push([P(a0, rg, yg - 0.04), P(a1, rg, yg - 0.04), [0, yb, 0]], hue + 0.12, 0.55);
  }
  const g = new E.Geometry();
  // Umlauf nach außen sicherstellen (Dreiecke mit Normale zur Mitte umdrehen)
  for (let t = 0; t < pos.length; t += 9) {
    const ax = pos[t], ay = pos[t + 1], az = pos[t + 2];
    const e1 = [pos[t + 3] - ax, pos[t + 4] - ay, pos[t + 5] - az], e2 = [pos[t + 6] - ax, pos[t + 7] - ay, pos[t + 8] - az];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const m = [(ax + pos[t + 3] + pos[t + 6]) / 3, (ay + pos[t + 4] + pos[t + 7]) / 3 - 0.0, (az + pos[t + 5] + pos[t + 8]) / 3];
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) {
      for (let k = 0; k < 3; k++) { const tmp = pos[t + 3 + k]; pos[t + 3 + k] = pos[t + 6 + k]; pos[t + 6 + k] = tmp; }
    }
  }
  g.setAttribute('position', new Float32Array(pos), 3);
  g.setAttribute('color', new Float32Array(col), 3);
  g.setAttribute('uv', new Float32Array((pos.length / 3) * 2), 2);
  g.computeVertexNormals();
  g.translate(0, 0.08, 0);
  g.computeBounds();
  return g;
}
function rainbowTorus(R, tube, seg = 96) {
  const g = E.geo.torus(R, tube, 6, seg);
  const p = g.attributes.position.array, n = g.vertexCount, col = new Float32Array(n * 3), c = new E.Color();
  for (let i = 0; i < n; i++) {
    c.setHSL((Math.atan2(p[i * 3 + 1], p[i * 3]) / (Math.PI * 2) + 1) % 1, 1, 0.5).multiplyScalar(1.8);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', col, 3);
  return g;
}
// Schillern: blickwinkelabhängige Regenbogen-Verschiebung (Dünnschicht-Anmutung, selbst formuliert)
const HOOK_IRID = {
  uniforms: { uIrid: { value: 0.9 } },
  fragment: `
    float fr = 1.0 - max(dot(N, normalize(vViewDir)), 0.0);
    vec3 irid = 0.5 + 0.5 * cos(6.2831 * (fr * 1.4 + uTime * 0.12 + vec3(0.0, 0.33, 0.67)));
    emissive = emissive * vColor + irid * (0.15 + fr * fr) * uIrid;`,
};
export function makePrism() {
  const root = new E.Group();
  const geo = cached('geo|prism', gemGeo);
  const mat = cached('mat|prism', () => new E.LitMaterial({
    vertexColors: true, roughness: 0.06, metalness: 0.25, flatShading: true,
    clearcoat: 1, emissive: '#ffffff', emissiveIntensity: 0.35, hooks: HOOK_IRID,
  }));
  const gem = new E.Mesh(geo, mat);
  gem.scale.setScalar(1.05);
  root.add(gem);
  const ringGeo = cached('geo|prismRing', () => rainbowTorus(0.46, 0.009));
  const ringMat = glowMat('prismRing');
  const r1 = new E.Mesh(ringGeo, ringMat), r2 = new E.Mesh(ringGeo, ringMat);
  r1.rotation.x = Math.PI / 2 + 0.35; r2.rotation.x = Math.PI / 2 - 0.35;
  const rings = new E.Group(); rings.add(r1, r2); root.add(rings);
  const phase = Math.random() * 6;
  return {
    object3d: root,
    update(dt, t) {
      gem.rotation.y = t * 1.9 + phase;
      gem.position.y = Math.sin(t * 2.4 + phase) * 0.06;
      rings.rotation.y = -t * 1.3;
      r1.rotation.z = t * 2.0; r2.rotation.z = -t * 1.7;
      mat.emissiveIntensity = 0.32 + 0.12 * Math.sin(t * 4);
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

const symbolMat = () => cached('mat|puSymbol', () => new E.LitMaterial({
  vertexColors: true, roughness: 0.3, metalness: 0.12, clearcoat: 0.8, emissive: '#ffffff', emissiveIntensity: 0.32, hooks: HOOK_VCOLOR_EMISSIVE,
}));
const symbolGlowMat = () => glowMat('puGlow');

function horseshoe() {
  const R = 0.21, r = 0.095, L = 0.1;
  const s = new E.Shape();
  s.moveTo(-R, L); s.lineTo(-R, 0);
  s.arc(0, 0, R, Math.PI, Math.PI * 2, true);
  s.lineTo(R, L); s.lineTo(r, L); s.lineTo(r, 0);
  s.arc(0, 0, r, Math.PI * 2, Math.PI, false);
  s.lineTo(-r, L);
  return { shape: s, R, r, L };
}
function shieldShape(w, h) {
  const s = new E.Shape();
  s.moveTo(-w, h * 0.55);
  s.quadraticCurveTo(0, h * 0.75, w, h * 0.55);
  s.lineTo(w, h * 0.05);
  s.quadraticCurveTo(w * 0.95, -h * 0.55, 0, -h);
  s.quadraticCurveTo(-w * 0.95, -h * 0.55, -w, h * 0.05);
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

function buildSymbol(kind) {
  const P = new Parts();
  const sm = symbolMat(), gm = symbolGlowMat(), cm = chromeMat();
  const col = PU_COLORS[kind];
  if (kind === 'pu_magnet') {
    const { shape, R, r, L } = horseshoe();
    P.add(extrudeShape(shape, 0.15, 0.025, 2, 24), sm, { p: [0, -0.03, 0], c: col });
    const tip = roundedBox(R - r + 0.035, 0.1, 0.16, 0.025, 2);
    P.add(tip, cm, { p: [-(R + r) / 2, L + 0.02, 0], c: '#e8eef5' });
    P.add(tip, cm, { p: [(R + r) / 2, L + 0.02, 0], c: '#e8eef5' });
    const spark = E.geo.octahedron(0.03);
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
    P.add(extrudeShape(sectorShape(0.1, 0.075, 0.045, 0.105, Math.PI * 0.95, -Math.PI * 0.22), 0.11, 0.022, 2, 20), sm, { c: col });
    P.add(extrudeShape(roundedRectShape(0.06, 0.21, 0.015), 0.11, 0.022, 2), sm, { p: [0.105, -0.07, 0], r: [0, 0, -0.78], c: col });
    P.add(extrudeShape(roundedRectShape(0.21, 0.06, 0.02), 0.11, 0.022, 2), sm, { p: [0.11, -0.15, 0], c: col });
  } else if (kind === 'pu_dash') {
    const bolt = () => polyShape([[-0.03, 0.29], [0.15, 0.29], [0.04, 0.06], [0.15, 0.06], [-0.09, -0.3], [-0.01, -0.03], [-0.13, -0.03]]);
    P.add(extrudeShape(bolt(), 0.1, 0.022, 2), sm, { c: '#fff2b8' });
    P.add(extrudeShape(bolt(), 0.03, 0.0, 1), gm, { p: [0.0, 0.0, -0.075], s: [1.12, 1.08, 1], c: col, k: 3 });
    const st = roundedBox(0.16, 0.022, 0.022, 0.01, 1);
    P.add(st, gm, { p: [-0.2, 0.12, 0], c: '#e7c8ff', k: 2.5 });
    P.add(st, gm, { p: [-0.24, 0.04, 0], c: '#e7c8ff', k: 2.5 });
    P.add(st, gm, { p: [-0.21, -0.04, 0], c: '#e7c8ff', k: 2.5 });
  } else if (kind === 'pu_megashard') {
    const big = crystalGeo(0.11, 0.24, 0.2, 0.05, 6, 0.4);
    const sm2 = cached('mat|megaCrystal', () => new E.LitMaterial({
      vertexColors: true, emissive: '#0a8fd0', emissiveIntensity: 1.0, roughness: 0.1, metalness: 0.2, flatShading: true,
      rim: { color: '#bff8ff', power: 2.2, intensity: 0.8 },
    }));
    P.add(big, sm2, { p: [0, 0.02, 0], c: '#59e4ff' });
    P.add(big, sm2, { p: [-0.13, -0.06, 0.02], r: [0, 0, 0.55], s: 0.6, c: '#59e4ff' });
    P.add(big, sm2, { p: [0.13, -0.07, -0.02], r: [0, 1, -0.5], s: 0.55, c: '#59e4ff' });
    P.add(big, sm2, { p: [0.02, -0.12, 0.1], r: [0.8, 0, 0.2], s: 0.42, c: '#59e4ff' });
  }
  return P;
}

// Glas: fast durchsichtig, Fresnel-Rand wird deckend (Hook hebt alpha am Rand an)
const HOOK_GLASS = {
  fragment: `
    float gfr = pow(1.0 - max(dot(N, normalize(vViewDir)), 0.0), 2.4);
    alpha = clamp(alpha + gfr * 0.75, 0.0, 1.0);`,
};
const orbGeo = () => cached('geo|puOrb', () => E.geo.sphere(0.46, 40, 24));
const orbMat = (kind) => cached('mat|puOrb|' + kind, () => {
  const col = new E.Color(PU_COLORS[kind]);
  return new E.LitMaterial({
    color: col.clone().lerp(new E.Color('#ffffff'), 0.55), transparent: true, opacity: 0.06, depthWrite: false,
    roughness: 0.04, metalness: 0.0, clearcoat: 1, envIntensity: 1.3,
    rim: { color: PU_COLORS[kind], power: 3.0, intensity: 1.6 }, hooks: HOOK_GLASS,
  });
});
const haloGeo = () => cached('geo|puHalo', () => E.geo.torus(0.56, 0.008, 5, 96));
const haloMat = (kind) => cached('mat|puHalo|' + kind, () => {
  const m = new E.UnlitMaterial({ color: lin(PU_COLORS[kind], 2.2) });
  m.userData.glow = true;
  return m;
});

export function makePowerup(kind) {
  const root = new E.Group();
  const inner = new E.Group();
  root.add(inner);
  const symbol = new E.Group();
  const built = cached('parts|sym|' + kind, () => buildSymbol(kind).build());
  meshesFrom(built, symbol, { cast: false });
  symbol.scale.setScalar(1.3);
  inner.add(symbol);
  const orb = new E.Mesh(orbGeo(), orbMat(kind));
  orb.renderOrder = 2;
  inner.add(orb);
  const halo = new E.Mesh(haloGeo(), haloMat(kind));
  inner.add(halo);
  const phase = Math.random() * 6;
  return {
    object3d: root,
    update(dt, t) {
      inner.position.y = Math.sin(t * 2.2 + phase) * 0.07;
      symbol.rotation.y = Math.sin(t * 1.6 + phase) * 0.75;
      halo.rotation.set(Math.PI / 2 + 0.35 + 0.15 * Math.sin(t * 0.9 + phase), t * 1.4, 0.2 * Math.sin(t * 0.7));
      orb.scale.setScalar(1 + 0.035 * Math.sin(t * 5 + phase));
    },
    reset() { inner.position.y = 0; },
  };
}
