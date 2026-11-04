// DashGL – Geometrie (CPU-Daten + Versionszähler; GPU-Puffer legt der Renderer lazy an).
import { Vector3, Matrix4, Sphere, Box3 } from './math.js';

let geoId = 1;
export const disposeQueue = []; // vom Renderer abgearbeitet (GPU-Ressourcen freigeben)

export class Attribute {
  constructor(array, itemSize, normalized = false) {
    this.array = array;
    this.itemSize = itemSize;
    this.normalized = normalized;
    this.version = 0;
    this.usage = 'static'; // 'dynamic' -> DYNAMIC_DRAW
    this.updateRange = { offset: 0, count: -1 }; // in Komponenten; -1 = alles
  }
  get count() { return this.array.length / this.itemSize; }
  set needsUpdate(v) { if (v) this.version++; }
  setUsage(u) { this.usage = u === 'dynamic' || u === true ? 'dynamic' : 'static'; return this; }
  getX(i) { return this.array[i * this.itemSize]; }
  getY(i) { return this.array[i * this.itemSize + 1]; }
  getZ(i) { return this.array[i * this.itemSize + 2]; }
  getW(i) { return this.array[i * this.itemSize + 3]; }
  setX(i, x) { this.array[i * this.itemSize] = x; return this; }
  setY(i, y) { this.array[i * this.itemSize + 1] = y; return this; }
  setZ(i, z) { this.array[i * this.itemSize + 2] = z; return this; }
  setXY(i, x, y) { const o = i * this.itemSize; this.array[o] = x; this.array[o + 1] = y; return this; }
  setXYZ(i, x, y, z) { const o = i * this.itemSize; this.array[o] = x; this.array[o + 1] = y; this.array[o + 2] = z; return this; }
  setXYZW(i, x, y, z, w) { const o = i * this.itemSize; this.array[o] = x; this.array[o + 1] = y; this.array[o + 2] = z; this.array[o + 3] = w; return this; }
  clone() { const a = new Attribute(this.array.slice(), this.itemSize, this.normalized); a.usage = this.usage; return a; }
}

export class Geometry {
  constructor() {
    this.id = geoId++;
    this.attributes = {};
    this.index = null;
    this.boundingSphere = null;
    this.boundingBox = null;
    this.drawRange = { start: 0, count: Infinity };
    this.userData = {};
    this._struct = 0; // Änderungen an der Attribut-Menge
  }
  setAttribute(name, array, itemSize, normalized) {
    const a = array instanceof Attribute ? array : new Attribute(array, itemSize, normalized);
    this.attributes[name] = a;
    this._struct++;
    if (name === 'position') { this.boundingSphere = null; this.boundingBox = null; }
    return this;
  }
  getAttribute(name) { return this.attributes[name]; }
  hasAttribute(name) { return !!this.attributes[name]; }
  deleteAttribute(name) { delete this.attributes[name]; this._struct++; return this; }
  setIndex(idx) {
    if (idx === null) { this.index = null; this._struct++; return this; }
    if (idx instanceof Attribute) { this.index = idx; this._struct++; return this; }
    if (Array.isArray(idx)) {
      let mx = 0; for (let i = 0; i < idx.length; i++) if (idx[i] > mx) mx = idx[i];
      idx = mx > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
    }
    this.index = new Attribute(idx, 1);
    this._struct++;
    return this;
  }
  getIndex() { return this.index; }
  set needsUpdate(v) { if (v) { for (const k in this.attributes) this.attributes[k].version++; if (this.index) this.index.version++; } }
  get vertexCount() { const p = this.attributes.position; return p ? p.count : 0; }

  computeVertexNormals() {
    const pos = this.attributes.position.array, n = new Float32Array(pos.length);
    const idx = this.index ? this.index.array : null;
    const tc = idx ? idx.length : pos.length / 3;
    for (let t = 0; t < tc; t += 3) {
      const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const e1x = pos[b * 3] - ax, e1y = pos[b * 3 + 1] - ay, e1z = pos[b * 3 + 2] - az;
      const e2x = pos[c * 3] - ax, e2y = pos[c * 3 + 1] - ay, e2z = pos[c * 3 + 2] - az;
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      for (const v of [a, b, c]) { n[v * 3] += nx; n[v * 3 + 1] += ny; n[v * 3 + 2] += nz; }
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
    this.setAttribute('normal', n, 3);
    return this;
  }

  computeBounds() {
    const p = this.attributes.position;
    const box = this.boundingBox || (this.boundingBox = new Box3());
    box.makeEmpty();
    const c = new Vector3();
    if (!p || p.count === 0) { this.boundingSphere = new Sphere(c, 0); return this; }
    const a = p.array, s = p.itemSize, v = new Vector3();
    for (let i = 0; i < a.length; i += s) box.expandByPoint(v.set(a[i], a[i + 1], s > 2 ? a[i + 2] : 0));
    box.getCenter(c);
    let r2 = 0;
    for (let i = 0; i < a.length; i += s) {
      const dx = a[i] - c.x, dy = a[i + 1] - c.y, dz = (s > 2 ? a[i + 2] : 0) - c.z;
      const d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d;
    }
    this.boundingSphere = new Sphere(c, Math.sqrt(r2));
    return this;
  }
  computeBoundingSphere() { return this.computeBounds(); }
  computeBoundingBox() { return this.computeBounds(); }

  applyMatrix4(m) {
    const p = this.attributes.position;
    if (p) { const a = p.array, v = new Vector3(); for (let i = 0; i < a.length; i += 3) { v.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(m); a[i] = v.x; a[i + 1] = v.y; a[i + 2] = v.z; } p.version++; }
    const n = this.attributes.normal;
    if (n) {
      const nm = new Matrix4().makeNormalMatrix(m), a = n.array, v = new Vector3();
      for (let i = 0; i < a.length; i += 3) { v.set(a[i], a[i + 1], a[i + 2]).transformDirection(nm); a[i] = v.x; a[i + 1] = v.y; a[i + 2] = v.z; }
      n.version++;
    }
    // Spiegelung (negative Determinante) -> Dreiecks-Umlauf drehen
    if (m.determinant() < 0) this._flipWinding();
    this.boundingSphere = null; this.boundingBox = null;
    return this;
  }
  _flipWinding() {
    if (this.index) { const a = this.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } this.index.version++; return; }
    for (const k in this.attributes) {
      const at = this.attributes[k], s = at.itemSize, a = at.array;
      for (let i = 0; i < a.length; i += s * 3) for (let j = 0; j < s; j++) { const t = a[i + s + j]; a[i + s + j] = a[i + 2 * s + j]; a[i + 2 * s + j] = t; }
      at.version++;
    }
  }
  translate(x, y, z) { return this.applyMatrix4(new Matrix4().makeTranslation(x, y, z)); }
  rotateX(a) { return this.applyMatrix4(new Matrix4().makeRotationX(a)); }
  rotateY(a) { return this.applyMatrix4(new Matrix4().makeRotationY(a)); }
  rotateZ(a) { return this.applyMatrix4(new Matrix4().makeRotationZ(a)); }
  scale(x, y = x, z = x) { return this.applyMatrix4(new Matrix4().makeScale(x, y, z)); }
  center() { this.computeBounds(); const c = this.boundingBox.getCenter(new Vector3()); return this.translate(-c.x, -c.y, -c.z); }

  clone() {
    const g = new Geometry();
    for (const k in this.attributes) g.attributes[k] = this.attributes[k].clone();
    if (this.index) g.index = this.index.clone();
    g.drawRange = { ...this.drawRange };
    if (this.boundingSphere) g.boundingSphere = this.boundingSphere.clone();
    if (this.boundingBox) g.boundingBox = this.boundingBox.clone();
    return g;
  }
  toNonIndexed() {
    if (!this.index) return this.clone();
    const idx = this.index.array, g = new Geometry();
    for (const k in this.attributes) {
      const at = this.attributes[k], s = at.itemSize, src = at.array;
      const out = new src.constructor(idx.length * s);
      for (let i = 0; i < idx.length; i++) for (let j = 0; j < s; j++) out[i * s + j] = src[idx[i] * s + j];
      g.setAttribute(k, out, s, at.normalized);
    }
    return g;
  }
  // Vertex-Farben füllen (linear)
  setColor(c) {
    const n = this.vertexCount, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    this.setAttribute('color', a, 3);
    return this;
  }
  static merge(list) {
    const g = new Geometry();
    const names = Object.keys(list[0].attributes);
    const anyIndexed = list.some((x) => x.index);
    let total = 0, totalIdx = 0;
    for (const x of list) { total += x.vertexCount; totalIdx += x.index ? x.index.count : x.vertexCount; }
    for (const k of names) {
      const s = list[0].attributes[k].itemSize, out = new Float32Array(total * s);
      let o = 0;
      for (const x of list) {
        const at = x.attributes[k];
        if (!at || at.itemSize !== s) throw new Error('Geometry.merge: Attribut "' + k + '" fehlt oder passt nicht');
        out.set(at.array, o); o += at.array.length;
      }
      g.setAttribute(k, out, s, list[0].attributes[k].normalized);
    }
    if (anyIndexed) {
      const idx = total > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);
      let o = 0, base = 0;
      for (const x of list) {
        if (x.index) { const a = x.index.array; for (let i = 0; i < a.length; i++) idx[o++] = a[i] + base; }
        else for (let i = 0; i < x.vertexCount; i++) idx[o++] = i + base;
        base += x.vertexCount;
      }
      g.setIndex(idx);
    }
    return g;
  }
  dispose() { disposeQueue.push(this); }
}

// ---------------------------------------------------------------- Bau-Hilfe
class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, w) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); return this.p.length / 3 - 1; }
  t(a, b, c) { this.i.push(a, b, c); }
  build() {
    const g = new Geometry();
    g.setAttribute('position', new Float32Array(this.p), 3);
    g.setAttribute('normal', new Float32Array(this.n), 3);
    g.setAttribute('uv', new Float32Array(this.u), 2);
    if (this.i.length) g.setIndex(this.i);
    g.computeBounds();
    return g;
  }
}
// Flache Dreiecke ohne Index (für facettierte Formen); Umlauf wird nach außen (vom Zentrum weg) korrigiert
function flatFromTris(tris, center = [0, 0, 0]) {
  const b = new Builder();
  for (const [A, B, C] of tris) {
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const m = [(A[0] + B[0] + C[0]) / 3 - center[0], (A[1] + B[1] + C[1]) / 3 - center[1], (A[2] + B[2] + C[2]) / 3 - center[2]];
    let P = [A, B, C];
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { P = [A, C, B]; n = n.map((x) => -x); }
    const l = Math.hypot(...n) || 1;
    const uvs = [[0, 0], [1, 0], [0.5, 1]];
    const ids = P.map((p, k) => b.v(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, uvs[k][0], uvs[k][1]));
    b.t(ids[0], ids[1], ids[2]);
  }
  return b.build();
}

// Gitter-Fläche: Mittelpunkt c, Normale n, Achsen U/V (U×V = n), Koordinatenlisten us/vs (−0.5..0.5 → Kante)
function face(b, c, n, U, V, w, h, us, vs, map) {
  const base = b.p.length / 3, nu = us.length, nv = vs.length;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = us[i], bb = vs[j];
    let x = c[0] + U[0] * a * w + V[0] * bb * h, y = c[1] + U[1] * a * w + V[1] * bb * h, z = c[2] + U[2] * a * w + V[2] * bb * h;
    let nx = n[0], ny = n[1], nz = n[2];
    if (map) { const r = map(x, y, z); x = r[0]; y = r[1]; z = r[2]; nx = r[3]; ny = r[4]; nz = r[5]; }
    b.v(x, y, z, nx, ny, nz, a + 0.5, bb + 0.5);
  }
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
    const A = base + j * nu + i, B = A + 1, C = A + nu + 1, D = A + nu;
    b.t(A, B, C); b.t(A, C, D);
  }
}
const lin = (n) => { const a = []; for (let i = 0; i <= n; i++) a.push(i / n - 0.5); return a; };
const BOX_FACES = [
  // n, U, V, Größen-Achsen (u, v, Tiefe)
  [[1, 0, 0], [0, 0, -1], [0, 1, 0], 2, 1, 0],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0], 2, 1, 0],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1], 0, 2, 1],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1], 0, 2, 1],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0], 0, 1, 2],
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0], 0, 1, 2],
];

function box(w = 1, h = 1, d = 1, sx = 1, sy = 1, sz = 1) {
  const b = new Builder(), size = [w, h, d], seg = [sx, sy, sz];
  for (const [n, U, V, ua, va, da] of BOX_FACES) {
    const c = [n[0] * size[da] / 2, n[1] * size[da] / 2, n[2] * size[da] / 2];
    face(b, c, n, U, V, size[ua], size[va], lin(seg[ua]), lin(seg[va]));
  }
  return b.build();
}

// Abgerundeter Quader: Gitter auf der Box, dann auf "innere Box + Radius" projiziert (exakte Normalen)
function roundedBox(w = 1, h = 1, d = 1, radius = 0.1, smoothness = 3) {
  radius = Math.min(radius, w / 2, h / 2, d / 2);
  const b = new Builder(), size = [w, h, d], inner = [w / 2 - radius, h / 2 - radius, d / 2 - radius];
  const coords = (axis) => { // Koordinaten (−0.5..0.5) mit gleichmäßigen Winkeln im Rundungsbereich
    const L = size[axis], inn = inner[axis], out = [];
    for (let k = smoothness; k >= 1; k--) out.push(-(inn + radius * Math.tan((k / smoothness) * Math.PI / 4)) / L);
    if (inn > 1e-6) { out.push(-inn / L); out.push(inn / L); } else out.push(0);
    for (let k = 1; k <= smoothness; k++) out.push((inn + radius * Math.tan((k / smoothness) * Math.PI / 4)) / L);
    return out;
  };
  const map = (x, y, z) => {
    const cx = Math.max(-inner[0], Math.min(inner[0], x)), cy = Math.max(-inner[1], Math.min(inner[1], y)), cz = Math.max(-inner[2], Math.min(inner[2], z));
    let nx = x - cx, ny = y - cy, nz = z - cz; const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    return [cx + nx * radius, cy + ny * radius, cz + nz * radius, nx, ny, nz];
  };
  for (const [n, U, V, ua, va, da] of BOX_FACES) {
    const c = [n[0] * size[da] / 2, n[1] * size[da] / 2, n[2] * size[da] / 2];
    face(b, c, n, U, V, size[ua], size[va], coords(ua), coords(va), map);
  }
  return b.build();
}

function plane(w = 1, d = 1, ws = 1, ds = 1) {
  const b = new Builder();
  face(b, [0, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, -1], w, d, lin(ws), lin(ds));
  return b.build();
}
function planeXY(w = 1, h = 1, ws = 1, hs = 1) {
  const b = new Builder();
  face(b, [0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], w, h, lin(ws), lin(hs));
  return b.build();
}

function sphere(r = 1, wSeg = 32, hSeg = 16, phiStart = 0, phiLen = Math.PI * 2, thetaStart = 0, thetaLen = Math.PI) {
  wSeg = Math.max(3, wSeg | 0); hSeg = Math.max(2, hSeg | 0);
  const b = new Builder(), thetaEnd = Math.min(Math.PI, thetaStart + thetaLen);
  for (let i = 0; i <= hSeg; i++) {
    const v = i / hSeg, th = thetaStart + v * thetaLen, st = Math.sin(th), ct = Math.cos(th);
    for (let j = 0; j <= wSeg; j++) {
      const u = j / wSeg, ph = phiStart + u * phiLen;
      const nx = -Math.cos(ph) * st, ny = ct, nz = Math.sin(ph) * st;
      b.v(r * nx, r * ny, r * nz, nx, ny, nz, u, 1 - v);
    }
  }
  const row = wSeg + 1;
  for (let i = 0; i < hSeg; i++) for (let j = 0; j < wSeg; j++) {
    const a = i * row + j, bb = a + row, c = bb + 1, d = a + 1;
    if (i !== 0 || thetaStart > 0) b.t(a, bb, d);
    if (i !== hSeg - 1 || thetaEnd < Math.PI) b.t(bb, c, d);
  }
  return b.build();
}

function icosphere(r = 1, detail = 0, flat = false) {
  const t = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map((p) => { const l = Math.hypot(...p); return [p[0] / l, p[1] / l, p[2] / l]; });
  // Flächen über Nachbarschaft bestimmen: alle Tripel mit Kantenlänge = Minimum
  const edge = Math.hypot(V[0][0] - V[1][0], V[0][1] - V[1][1], V[0][2] - V[1][2]);
  const near = (a, b) => Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - edge) < 1e-6;
  const F = [];
  for (let a = 0; a < 12; a++) for (let b2 = a + 1; b2 < 12; b2++) for (let c = b2 + 1; c < 12; c++)
    if (near(V[a], V[b2]) && near(V[b2], V[c]) && near(V[a], V[c])) F.push([a, b2, c]);
  const n = (detail | 0) + 1, tris = [];
  for (const [ia, ib, ic] of F) {
    let A = V[ia], B = V[ib], C = V[ic];
    const cr = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
    if (cr[0] * A[0] + cr[1] * A[1] + cr[2] * A[2] < 0) { const tmp = B; B = C; C = tmp; }
    const P = (i, j) => {
      const x = A[0] + (B[0] - A[0]) * i / n + (C[0] - A[0]) * j / n, y = A[1] + (B[1] - A[1]) * i / n + (C[1] - A[1]) * j / n, z = A[2] + (B[2] - A[2]) * i / n + (C[2] - A[2]) * j / n;
      const l = Math.hypot(x, y, z); return [x / l * r, y / l * r, z / l * r];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j + i < n; j++) {
      tris.push([P(i, j), P(i + 1, j), P(i, j + 1)]);
      if (i + j + 1 < n) tris.push([P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
    }
  }
  if (flat) return flatFromTris(tris);
  const b = new Builder();
  for (const T of tris) {
    const ids = T.map((p) => {
      const l = Math.hypot(...p) || 1, nx = p[0] / l, ny = p[1] / l, nz = p[2] / l;
      return b.v(p[0], p[1], p[2], nx, ny, nz, 0.5 + Math.atan2(nx, nz) / (2 * Math.PI), 0.5 + Math.asin(Math.max(-1, Math.min(1, ny))) / Math.PI);
    });
    // Naht-Korrektur der u-Koordinate
    const us = ids.map((k) => b.u[k * 2]);
    const mx = Math.max(...us);
    ids.forEach((k, q) => { if (mx - us[q] > 0.5) b.u[k * 2] += 1; });
    b.t(ids[0], ids[1], ids[2]);
  }
  return b.build();
}

function cylinder(rTop = 1, rBottom = 1, h = 1, radial = 24, heightSeg = 1, openEnded = false, thetaStart = 0, thetaLen = Math.PI * 2) {
  radial = Math.max(3, radial | 0); heightSeg = Math.max(1, heightSeg | 0);
  const b = new Builder(), slope = (rBottom - rTop) / h;
  for (let i = 0; i <= heightSeg; i++) {
    const v = i / heightSeg, y = h / 2 - v * h, r = rTop + (rBottom - rTop) * v;
    for (let j = 0; j <= radial; j++) {
      const u = j / radial, th = thetaStart + u * thetaLen, s = Math.sin(th), c = Math.cos(th);
      const l = Math.hypot(1, slope);
      b.v(r * s, y, r * c, s / l, slope / l, c / l, u, 1 - v);
    }
  }
  const row = radial + 1;
  for (let i = 0; i < heightSeg; i++) for (let j = 0; j < radial; j++) {
    const a = i * row + j, bb = a + row, c = bb + 1, d = a + 1;
    b.t(a, bb, d); b.t(bb, c, d);
  }
  if (!openEnded) {
    for (const top of [true, false]) {
      const r = top ? rTop : rBottom; if (r <= 0) continue;
      const y = top ? h / 2 : -h / 2, ny = top ? 1 : -1, base = b.p.length / 3;
      b.v(0, y, 0, 0, ny, 0, 0.5, 0.5);
      for (let j = 0; j <= radial; j++) {
        const th = thetaStart + (j / radial) * thetaLen, s = Math.sin(th), c = Math.cos(th);
        b.v(r * s, y, r * c, 0, ny, 0, 0.5 + s * 0.5, 0.5 + c * 0.5 * ny);
      }
      for (let j = 0; j < radial; j++) top ? b.t(base, base + 1 + j, base + 2 + j) : b.t(base, base + 2 + j, base + 1 + j);
    }
  }
  return b.build();
}
const cone = (r = 1, h = 1, radial = 24) => cylinder(0, r, h, radial, 1, false);

// Ring in der XY-Ebene um die Z-Achse (R = Ringradius, tube = Rohrradius)
function torus(R = 1, tube = 0.3, radialSeg = 12, tubularSeg = 48, arc = Math.PI * 2) {
  const b = new Builder();
  for (let i = 0; i <= radialSeg; i++) {
    const v = (i / radialSeg) * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v);
    for (let j = 0; j <= tubularSeg; j++) {
      const u = (j / tubularSeg) * arc, cu = Math.cos(u), su = Math.sin(u);
      b.v((R + tube * cv) * cu, (R + tube * cv) * su, tube * sv, cv * cu, cv * su, sv, j / tubularSeg, i / radialSeg);
    }
  }
  const row = tubularSeg + 1;
  for (let i = 0; i < radialSeg; i++) for (let j = 0; j < tubularSeg; j++) {
    const a = i * row + j, bb = a + 1, c = a + row + 1, d = a + row;
    b.t(a, bb, d); b.t(bb, c, d);
  }
  return b.build();
}

function disc(r = 1, seg = 32) {
  const b = new Builder();
  b.v(0, 0, 0, 0, 1, 0, 0.5, 0.5);
  for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); b.v(r * c, 0, -r * s, 0, 1, 0, 0.5 + c / 2, 0.5 + s / 2); }
  for (let j = 0; j < seg; j++) b.t(0, j + 1, j + 2);
  return b.build();
}
function ring(inner = 0.5, outer = 1, seg = 32) {
  const b = new Builder(), k = inner / outer;
  for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    b.v(inner * c, 0, -inner * s, 0, 1, 0, 0.5 + c * k / 2, 0.5 + s * k / 2);
    b.v(outer * c, 0, -outer * s, 0, 1, 0, 0.5 + c / 2, 0.5 + s / 2);
  }
  for (let j = 0; j < seg; j++) { const a = j * 2, bb = a + 1, c = a + 3, d = a + 2; b.t(a, bb, c); b.t(a, c, d); }
  return b.build();
}

// Drehkörper um Y. points: [[r, y], …] von unten nach oben. normals2: optionale Profil-Normalen [[nr, ny], …]
function lathe(points, segments = 24, phiStart = 0, phiLen = Math.PI * 2, normals2 = null) {
  const P = points.map((p) => (Array.isArray(p) ? p : [p.x, p.y]));
  const N = normals2 || P.map((p, i) => {
    const a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)];
    let dr = c[0] - a[0], dy = c[1] - a[1]; const l = Math.hypot(dr, dy) || 1;
    return [dy / l, -dr / l];
  });
  const b = new Builder();
  let len = 0; const acc = [0];
  for (let i = 1; i < P.length; i++) { len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); acc.push(len); }
  for (let i = 0; i < P.length; i++) for (let j = 0; j <= segments; j++) {
    const u = j / segments, ph = phiStart + u * phiLen, s = Math.sin(ph), c = Math.cos(ph);
    b.v(P[i][0] * s, P[i][1], P[i][0] * c, N[i][0] * s, N[i][1], N[i][0] * c, u, len ? acc[i] / len : 0);
  }
  const row = segments + 1;
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * row + j, bb = a + row, c = bb + 1, d = a + 1;
    b.t(a, d, bb); b.t(bb, d, c);
  }
  return b.build();
}

function capsule(r = 0.5, len = 1, capSeg = 8, radial = 16) {
  const pts = [], nrm = [];
  for (let i = 0; i <= capSeg; i++) { const a = -Math.PI / 2 + (i / capSeg) * Math.PI / 2; pts.push([Math.cos(a) * r, Math.sin(a) * r - len / 2]); nrm.push([Math.cos(a), Math.sin(a)]); }
  for (let i = 0; i <= capSeg; i++) { const a = (i / capSeg) * Math.PI / 2; pts.push([Math.cos(a) * r, Math.sin(a) * r + len / 2]); nrm.push([Math.cos(a), Math.sin(a)]); }
  return lathe(pts, radial, 0, Math.PI * 2, nrm);
}

// Rohr entlang einer Kurve fn(t∈0..1) → Vector3; radius Zahl oder fn(t)
function tube(fn, tubularSeg = 64, radius = 0.1, radialSeg = 8, closed = false) {
  const n = tubularSeg, P = [], T = [];
  for (let i = 0; i <= n; i++) P.push(fn(closed ? (i % n) / n : i / n).clone());
  for (let i = 0; i <= n; i++) {
    const a = closed ? P[(i - 1 + n) % n] : P[Math.max(0, i - 1)], c = closed ? P[(i + 1) % n] : P[Math.min(n, i + 1)];
    T.push(new Vector3().subVectors(c, a).normalize());
  }
  // rotationsminimierende Rahmen (parallel transportiert)
  const N = [], B = [];
  const t0 = T[0], ax = Math.abs(t0.x), ay = Math.abs(t0.y), az = Math.abs(t0.z);
  const seed = ax <= ay && ax <= az ? new Vector3(1, 0, 0) : ay <= az ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1);
  N[0] = new Vector3().crossVectors(t0, seed).cross(t0).normalize();
  for (let i = 1; i <= n; i++) {
    const nn = N[i - 1].clone().addScaledVector(T[i], -N[i - 1].dot(T[i])).normalize();
    N[i] = nn.lengthSq() > 0 ? nn : N[i - 1].clone();
  }
  if (closed) { // Verdrehung gleichmäßig verteilen
    const last = N[n], first = N[0];
    let ang = Math.acos(Math.max(-1, Math.min(1, last.dot(first))));
    if (new Vector3().crossVectors(last, first).dot(T[0]) < 0) ang = -ang;
    for (let i = 1; i <= n; i++) {
      const a = ang * i / n, c = Math.cos(a), s = Math.sin(a), bi = new Vector3().crossVectors(T[i], N[i]);
      N[i] = N[i].clone().multiplyScalar(c).addScaledVector(bi, s).normalize();
    }
  }
  for (let i = 0; i <= n; i++) B[i] = new Vector3().crossVectors(T[i], N[i]);
  const b = new Builder();
  for (let i = 0; i <= n; i++) {
    const r = typeof radius === 'function' ? radius(i / n) : radius;
    for (let j = 0; j <= radialSeg; j++) {
      const v = (j / radialSeg) * Math.PI * 2, c = Math.cos(v), s = Math.sin(v);
      const nx = c * N[i].x + s * B[i].x, ny = c * N[i].y + s * B[i].y, nz = c * N[i].z + s * B[i].z;
      b.v(P[i].x + r * nx, P[i].y + r * ny, P[i].z + r * nz, nx, ny, nz, i / n, j / radialSeg);
    }
  }
  const row = radialSeg + 1;
  for (let i = 0; i < n; i++) for (let j = 0; j < radialSeg; j++) {
    const a = i * row + j, bb = a + row, c = bb + 1, d = a + 1;
    b.t(a, d, bb); b.t(bb, d, c);
  }
  return b.build();
}

function octahedron(r = 1) {
  const V = [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]], T = [];
  for (const x of [0, 1]) for (const y of [2, 3]) for (const z of [4, 5]) T.push([V[x], V[y], V[z]]);
  return flatFromTris(T);
}

// Facettierter Kristall: Spitze oben/unten, Gürtel dazwischen
function crystal(r = 0.5, h = 1.5, sides = 6) {
  const top = [0, h / 2, 0], bot = [0, -h / 2, 0], up = [], lo = [], T = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2, a2 = a + Math.PI / sides * 0.15;
    up.push([Math.sin(a) * r, h * 0.16, Math.cos(a) * r]);
    lo.push([Math.sin(a2) * r * 0.9, -h * 0.1, Math.cos(a2) * r * 0.9]);
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    T.push([top, up[i], up[j]]);
    T.push([up[i], lo[i], up[j]]); T.push([up[j], lo[i], lo[j]]);
    T.push([bot, lo[j], lo[i]]);
  }
  return flatFromTris(T, [0, 0.02 * h, 0]);
}

// Catmull-Rom-Kurve durch Punkte (Vector3[]) -> fn(t∈0..1) → Vector3, z. B. für geo.tube
export function catmullRom(points, closed = false, tension = 0.5) {
  const n = points.length, out = new Vector3();
  const P = (i) => (closed ? points[((i % n) + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  return (t) => {
    const segs = closed ? n : n - 1;
    const f = Math.max(0, Math.min(1, t)) * segs;
    let i = Math.floor(f); if (i >= segs) i = segs - 1;
    const u = f - i, u2 = u * u, u3 = u2 * u;
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const k = tension;
    // Hermite mit Tangenten k·(p[i+1] − p[i−1])
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const c = (a0, a1, a2, a3) => h00 * a1 + h10 * k * (a2 - a0) + h01 * a2 + h11 * k * (a3 - a1);
    return out.set(c(p0.x, p1.x, p2.x, p3.x), c(p0.y, p1.y, p2.y, p3.y), c(p0.z, p1.z, p2.z, p3.z)).clone();
  };
}

export const geoBasic = { box, roundedBox, sphere, icosphere, cylinder, cone, torus, plane, planeXY, disc, ring, capsule, lathe, tube, octahedron, crystal };
export { Builder };
