// Geometrie-Baukasten für prozedurale Deko: Primitive werden transformiert, eingefärbt
// (Vertex-Farben, Leuchtkraft "aGlow", Wind-Gewicht "aSway") und zu EINER Geometrie verschmolzen.
// Ergebnis passt zu propMaterial() (src/world/materials.js) und lässt sich instanzieren.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise3, hash1 } from './util.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

function toColor(c) {
  if (c instanceof THREE.Color) return _c.copy(c);
  return _c.set(c);
}

export class Geo {
  constructor({ uv = false } = {}) { this.parts = []; this.uv = uv; }

  /**
   * @param g BufferGeometry (wird verbraucht)
   * @param o { pos:[x,y,z], rot:[x,y,z], scale:n|[x,y,z], color, colorFn(x,y,z,nx,ny,nz)->Color|hex,
   *            jitter (Helligkeits-Streuung pro Dreieck), glow (0..n) | glowFn, sway | swayFn, flat (bool) }
   */
  add(g, o = {}) {
    let geo = g.index ? g.toNonIndexed() : g;
    if (g !== geo) g.dispose();
    if (o.pos || o.rot || o.scale) {
      _e.set(...(o.rot || [0, 0, 0]));
      _q.setFromEuler(_e);
      const sc = o.scale ?? 1;
      if (typeof sc === 'number') _s.set(sc, sc, sc); else _s.set(...sc);
      _p.set(...(o.pos || [0, 0, 0]));
      _m.compose(_p, _q, _s);
      geo.applyMatrix4(_m);
    }
    if (o.matrix) geo.applyMatrix4(o.matrix);
    if (o.flat) geo.computeVertexNormals();
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    const n = pos.count;
    const col = new Float32Array(n * 3), glow = new Float32Array(n), sway = new Float32Array(n);
    const base = toColor(o.color ?? 0xffffff).clone();
    const jitter = o.jitter ?? 0;
    const seed = o.seed ?? Math.random() * 1000;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      let c = base;
      if (o.colorFn) c = toColor(o.colorFn(x, y, z, nor.getX(i), nor.getY(i), nor.getZ(i), i)).clone();
      let k = 1;
      if (jitter) k = 1 + (hash1(Math.floor(i / 3) * 7 + (seed | 0) * 131) - 0.5) * 2 * jitter;
      col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
      glow[i] = o.glowFn ? o.glowFn(x, y, z) : (o.glow ?? 0);
      sway[i] = o.swayFn ? o.swayFn(x, y, z) : (o.sway ?? 0);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    if (this.uv) {
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    } else geo.deleteAttribute('uv');
    for (const k of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'color', 'aGlow', 'aSway', 'uv'].includes(k)) geo.deleteAttribute(k);
    }
    geo.morphAttributes = {};
    geo.clearGroups();
    this.parts.push(geo);
    return this;
  }

  /** Andere Geo (bereits gebaut) mit Matrix übernehmen */
  addBuilt(geo, o = {}) {
    const g = geo.clone();
    if (o.pos || o.rot || o.scale) {
      _e.set(...(o.rot || [0, 0, 0])); _q.setFromEuler(_e);
      const sc = o.scale ?? 1;
      if (typeof sc === 'number') _s.set(sc, sc, sc); else _s.set(...sc);
      _p.set(...(o.pos || [0, 0, 0]));
      _m.compose(_p, _q, _s); g.applyMatrix4(_m);
    }
    this.parts.push(g);
    return this;
  }

  build() {
    if (!this.parts.length) return new THREE.BufferGeometry();
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// ---------- Primitive ----------

/** Box, entlang Z in Abschnitte <= seg unterteilt (wichtig für die Curved-World-Biegung). */
export function longBox(w, h, len, seg = 2) {
  return new THREE.BoxGeometry(w, h, len, 1, 1, Math.max(1, Math.ceil(len / seg)));
}

/** Zylinder entlang Z (z. B. Rohr/Stange), unterteilt */
export function longCyl(r, len, radial = 8, seg = 2) {
  const g = new THREE.CylinderGeometry(r, r, len, radial, Math.max(1, Math.ceil(len / seg)), false);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Organischer Fels: verrauschtes Ikosaeder, flach schattiert */
export function rockGeo(radius = 1, detail = 1, seed = 1, amp = 0.35, freq = 1.3, squash = [1, 1, 1]) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = noise3(x * freq + seed * 3.1, y * freq + seed * 1.7, z * freq + seed * 5.3) - 0.5;
    const n2 = noise3(x * freq * 2.7 + seed, y * freq * 2.7, z * freq * 2.7) - 0.5;
    const k = 1 + n * amp * 2 + n2 * amp * 0.6;
    p.setXYZ(i, x * k * radius * squash[0], y * k * radius * squash[1], z * k * radius * squash[2]);
  }
  g.computeVertexNormals();
  return g;
}

/** Kristall-Prisma (sechseckig, Spitze oben), Basis bei y=0 */
export function crystalGeo(r = 0.4, h = 2, tip = 0.5, sides = 6) {
  const pts = [new THREE.Vector2(0, -0.2), new THREE.Vector2(r, 0), new THREE.Vector2(r * 0.92, h), new THREE.Vector2(0, h + tip * h * 0.5 + r)];
  const g = new THREE.LatheGeometry(pts, sides);
  return g;
}

/** Kegelstumpf (Basis y=0) */
export function cone(rBottom, rTop, h, radial = 8, hSeg = 1) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, radial, hSeg);
  g.translate(0, h / 2, 0);
  return g;
}

/** Kugel-Klecks (Low-Poly) */
export function blob(r = 1, detail = 1, seed = 0, amp = 0.15) {
  return rockGeo(r, detail, seed, amp, 1.1);
}

/** Torus-Segment/Bogen in XY-Ebene */
export function arc(radius, tube, arcAngle = Math.PI, radial = 8, tubular = 24) {
  return new THREE.TorusGeometry(radius, tube, radial, tubular, arcAngle);
}

/** Gekrümmter Stamm (Palme): Röhre entlang einer Kurve */
export function curvedTrunk(height, bend, r0, r1, seg = 8, radial = 7) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    pts.push(new THREE.Vector3(bend * t * t, height * t, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  // Radius entlang der Höhe verjüngen
  const p = g.attributes.position;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    tmp.set(p.getX(i), p.getY(i), p.getZ(i));
    const t = Math.min(1, Math.max(0, tmp.y / height));
    const c = curve.getPointAt(t);
    const r = r0 + (r1 - r0) * t;
    // Ringe: Abstand zum Kurvenpunkt skalieren
    tmp.sub(c).multiplyScalar(r).add(c);
    p.setXYZ(i, tmp.x, tmp.y, tmp.z);
  }
  g.computeVertexNormals();
  return { geo: g, top: curve.getPointAt(1) };
}

/** Wedel / Blatt: flaches, gebogenes Dreiecksband (doppelseitig über zwei Flächen) */
export function frond(len = 3, width = 0.7, droop = 1.2, seg = 6) {
  const pos = [];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = t * len;
    const y = -droop * t * t;
    const w = width * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (1 - t * 0.35);
    pos.push(x, y, -w, x, y + w * 0.25, 0, x, y, w);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 3, b = (i + 1) * 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    // Rückseite
    idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Ebenes Gitter in XZ mit variabler Z-Teilung (fein nah, grob fern), für Boden/Wasser */
export function groundGrid(width, zNear, zFar, cols, nearStep = 2, farStep = 10) {
  const zs = [];
  let z = zNear;
  while (z > zFar) {
    zs.push(z);
    const t = Math.min(1, (zNear - z) / (zNear - zFar));
    z -= nearStep + (farStep - nearStep) * t * t;
  }
  zs.push(zFar);
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < zs.length; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = -width / 2 + (width * i) / cols;
      pos.push(x, 0, zs[j]);
      uv.push(i / cols, j / (zs.length - 1));
    }
  }
  const row = cols + 1;
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Senkrechtes Band (z. B. Wasserfall) in XY, unterteilt in Y */
export function vStrip(w, h, segY = 8) {
  const g = new THREE.PlaneGeometry(w, h, 1, segY);
  g.translate(0, -h / 2, 0);
  return g;
}
