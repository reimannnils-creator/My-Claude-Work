// Geometrie-Baukasten für prozedurale Deko (DashGL): Primitive werden transformiert, eingefärbt
// (Vertex-Farben, Leuchtkraft "aGlow", Wind-Gewicht "aSway") und zu EINER Geometrie verschmolzen.
// Ergebnis passt zu propMaterial() (src/world/materials.js) und lässt sich instanzieren.
import * as E from '../engine/index.js';
import { noise3, hash1 } from './util.js';

const _m = new E.Matrix4();
const _r = new E.Vector3();
const _s = new E.Vector3();
const _p = new E.Vector3();
const _c = new E.Color();

const toColor = (c) => (c instanceof E.Color ? _c.copy(c) : _c.set(c));

export class Geo {
  constructor({ uv = false } = {}) { this.parts = []; this.uv = uv; }

  /**
   * @param g Geometry (wird verbraucht)
   * @param o { pos:[x,y,z], rot:[x,y,z], scale:n|[x,y,z], color, colorFn(x,y,z,nx,ny,nz)->Farbe,
   *            jitter (Helligkeits-Streuung pro Dreieck), glow | glowFn, sway | swayFn, flat (bool) }
   */
  add(g, o = {}) {
    let geo = g.index ? g.toNonIndexed() : g;
    if (o.pos || o.rot || o.scale) {
      _r.set(...(o.rot || [0, 0, 0]));
      const sc = o.scale ?? 1;
      if (typeof sc === 'number') _s.set(sc, sc, sc); else _s.set(...sc);
      _p.set(...(o.pos || [0, 0, 0]));
      _m.compose(_p, _r, _s);
      geo.applyMatrix4(_m);
    }
    if (o.matrix) geo.applyMatrix4(o.matrix);
    if (o.flat || !geo.attributes.normal) geo.computeVertexNormals();
    const pos = geo.attributes.position.array, nor = geo.attributes.normal.array;
    const n = pos.length / 3;
    const col = new Float32Array(n * 3), glow = new Float32Array(n), sway = new Float32Array(n);
    const base = toColor(o.color ?? 0xffffff).clone();
    const jitter = o.jitter ?? 0;
    const seed = o.seed ?? Math.floor(Math.random() * 1000);
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      let c = base;
      if (o.colorFn) c = toColor(o.colorFn(x, y, z, nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], i));
      let k = 1;
      if (jitter) k = 1 + (hash1(Math.floor(i / 3) * 7 + seed * 131) - 0.5) * 2 * jitter;
      col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
      glow[i] = o.glowFn ? o.glowFn(x, y, z) : (o.glow ?? 0);
      sway[i] = o.swayFn ? o.swayFn(x, y, z) : (o.sway ?? 0);
    }
    geo.setAttribute('color', col, 3);
    geo.setAttribute('aGlow', glow, 1);
    geo.setAttribute('aSway', sway, 1);
    if (this.uv) {
      if (!geo.attributes.uv) geo.setAttribute('uv', new Float32Array(n * 2), 2);
    } else if (geo.attributes.uv) geo.deleteAttribute('uv');
    for (const k of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'color', 'aGlow', 'aSway', 'uv'].includes(k)) geo.deleteAttribute(k);
    }
    this.parts.push(geo);
    return this;
  }

  build() {
    if (!this.parts.length) return new E.Geometry();
    const g = E.Geometry.merge(this.parts);
    this.parts = [];
    g.computeBounds();
    return g;
  }
}

// ---------- Primitive (Ursprung mittig, wie E.geo) ----------

/** Box, entlang Z in Abschnitte <= seg unterteilt (wichtig für die Curved-World-Biegung). */
export function longBox(w, h, len, seg = 2) {
  return E.geo.box(w, h, len, 1, 1, Math.max(1, Math.ceil(len / seg)));
}

/** Zylinder entlang Z (Rohr/Stange), unterteilt */
export function longCyl(r, len, radial = 8, seg = 2) {
  const g = E.geo.cylinder(r, r, len, radial, Math.max(1, Math.ceil(len / seg)), false);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Organischer Fels: verrauschte Ikosaeder-Kugel, facettiert */
export function rockGeo(radius = 1, detail = 1, seed = 1, amp = 0.35, freq = 1.3, squash = [1, 1, 1]) {
  const g = E.geo.icosphere(1, detail, false);
  const p = g.attributes.position.array;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    const n = noise3(x * freq + seed * 3.1, y * freq + seed * 1.7, z * freq + seed * 5.3) - 0.5;
    const n2 = noise3(x * freq * 2.7 + seed, y * freq * 2.7, z * freq * 2.7) - 0.5;
    const k = 1 + n * amp * 2 + n2 * amp * 0.6;
    p[i] = x * k * radius * squash[0]; p[i + 1] = y * k * radius * squash[1]; p[i + 2] = z * k * radius * squash[2];
  }
  g.computeVertexNormals();
  return g;
}

/** Kristall-Prisma (Spitze oben), Basis bei y=0 */
export function crystalGeo(r = 0.4, h = 2, tip = 0.5, sides = 6) {
  return E.geo.lathe([[0.0001, -0.2], [r, 0], [r * 0.92, h], [0.0001, h + tip * h * 0.5 + r]], sides);
}

/** Kegelstumpf (Basis y=0) */
export function cone(rBottom, rTop, h, radial = 8, hSeg = 1) {
  const g = E.geo.cylinder(rTop, rBottom, h, radial, hSeg);
  g.translate(0, h / 2, 0);
  return g;
}

/** Gekrümmter, sich verjüngender Stamm (Palme): Ringe entlang x = bend·t², y = h·t */
export function curvedTrunk(height, bend, r0, r1, seg = 8, radial = 7) {
  const pos = [], idx = [];
  const P = (t) => [bend * t * t, height * t];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const [cx, cy] = P(t);
    // Tangente → Ring-Ebene senkrecht dazu
    const tx = 2 * bend * t, ty = height;
    const tl = Math.hypot(tx, ty);
    const nx = ty / tl, ny = -tx / tl; // Normale in der XY-Ebene
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(cx + nx * ca * r, cy + ny * ca * r, sa * r);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
    idx.push(a, c, b, b, c, d);
  }
  const g = new E.Geometry();
  g.setAttribute('position', new Float32Array(pos), 3);
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geo: g, top: { x: P(1)[0], y: P(1)[1] } };
}

/** Wedel / Blatt: gebogenes Band, beidseitig (Unterseite eigene Dreiecke) */
export function frond(len = 3, width = 0.7, droop = 1.2, seg = 6) {
  const pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = t * len, y = -droop * t * t;
    const w = width * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (1 - t * 0.35);
    pos.push(x, y, -w, x, y + w * 0.25, 0, x, y, w);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 3, b = (i + 1) * 3;
    idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const g = new E.Geometry();
  g.setAttribute('position', new Float32Array(pos), 3);
  g.setIndex(idx);
  return g.toNonIndexed().computeVertexNormals();
}

/** Dreieck(e) aus Punktliste [x,y,z,…] (nicht indiziert), beidseitig */
export function tris(points, doubleSided = true) {
  const p = points.slice();
  if (doubleSided) for (let i = 0; i < points.length; i += 9) p.push(points[i], points[i + 1], points[i + 2], points[i + 6], points[i + 7], points[i + 8], points[i + 3], points[i + 4], points[i + 5]);
  const g = new E.Geometry();
  g.setAttribute('position', new Float32Array(p), 3);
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
  const pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j < zs.length; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = -width / 2 + (width * i) / cols;
      pos.push(x, 0, zs[j]); nor.push(0, 1, 0);
      uv.push(i / cols, j / (zs.length - 1));
    }
  }
  const row = cols + 1;
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new E.Geometry();
  g.setAttribute('position', new Float32Array(pos), 3);
  g.setAttribute('normal', new Float32Array(nor), 3);
  g.setAttribute('uv', new Float32Array(uv), 2);
  g.setIndex(idx);
  g.computeBounds();
  return g;
}

/** Senkrechtes Band (z. B. Wasserfall) in XY, oben bei y=0, nach unten h, unterteilt in Y */
export function vStrip(w, h, segY = 8) {
  const g = E.geo.planeXY(w, h, 1, segY);
  g.translate(0, -h / 2, 0);
  return g;
}
