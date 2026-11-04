// DashGL – Mathe: Vektoren, Matrizen (spaltenweise), Quaternion, Farbe (linear), Hilfsfunktionen.
// Alle Methoden mutieren das Objekt und geben `this` zurück (außer Abfragen).

export const MathUtils = {
  clamp: (x, a, b) => (x < a ? a : x > b ? b : x),
  lerp: (a, b, t) => a + (b - a) * t,
  // Bildraten-unabhängiges Annähern: a -> b mit Rate lambda (1/s)
  damp: (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt)),
  smoothstep: (x, a, b) => {
    if (x <= a) return 0;
    if (x >= b) return 1;
    const t = (x - a) / (b - a);
    return t * t * (3 - 2 * t);
  },
  degToRad: (d) => d * (Math.PI / 180),
  radToDeg: (r) => r * (180 / Math.PI),
  randFloat: (a, b) => a + Math.random() * (b - a),
  randInt: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
  fract: (x) => x - Math.floor(x),
  // deterministischer Pseudo-Zufall 0..1 aus einer Zahl (eigene Mischfunktion)
  hash: (n) => {
    let h = Math.imul((Math.floor(n * 65537.13) | 0) ^ 0x5bd1e995, 0x27d4eb2d);
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca77); h ^= h >>> 13; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  },
};

// ---------------------------------------------------------------- Vector2
export class Vector2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  set(x, y) { this.x = x; this.y = y; return this; }
  setScalar(s) { this.x = this.y = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; return this; }
  clone() { return new Vector2(this.x, this.y); }
  add(v) { this.x += v.x; this.y += v.y; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; return this; }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  dot(v) { return this.x * v.x + this.y * v.y; }
  cross(v) { return this.x * v.y - this.y * v.x; }
  lengthSq() { return this.x * this.x + this.y * this.y; }
  length() { return Math.sqrt(this.lengthSq()); }
  normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y); }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; return this; }
  negate() { this.x = -this.x; this.y = -this.y; return this; }
  equals(v) { return v.x === this.x && v.y === this.y; }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; return a; }
  fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; return this; }
}

// ---------------------------------------------------------------- Vector3
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { this.x = this.y = this.z = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; return this; }
  addScalar(s) { this.x += s; this.y += s; this.z += s; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  length() { return Math.sqrt(this.lengthSq()); }
  setLength(l) { return this.normalize().multiplyScalar(l); }
  distanceToSquared(v) { const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z; return dx * dx + dy * dy + dz * dz; }
  distanceTo(v) { return Math.sqrt(this.distanceToSquared(v)); }
  normalize() { const l = this.length(); return l > 0 ? this.multiplyScalar(1 / l) : this; }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  cross(v) { return this.crossVectors(this, v); }
  crossVectors(a, b) {
    const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x;
    this.x = x; this.y = y; this.z = z; return this;
  }
  negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  min(v) { this.x = Math.min(this.x, v.x); this.y = Math.min(this.y, v.y); this.z = Math.min(this.z, v.z); return this; }
  max(v) { this.x = Math.max(this.x, v.x); this.y = Math.max(this.y, v.y); this.z = Math.max(this.z, v.z); return this; }
  // Punkt-Transformation (mit Translation und Perspektiv-Division)
  applyMatrix4(m) {
    const e = m.elements, x = this.x, y = this.y, z = this.z;
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    const iw = w !== 0 && w !== 1 ? 1 / w : 1;
    this.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) * iw;
    this.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) * iw;
    this.z = (e[2] * x + e[6] * y + e[10] * z + e[14]) * iw;
    return this;
  }
  // Richtung (ohne Translation), danach normiert
  transformDirection(m) {
    const e = m.elements, x = this.x, y = this.y, z = this.z;
    this.x = e[0] * x + e[4] * y + e[8] * z;
    this.y = e[1] * x + e[5] * y + e[9] * z;
    this.z = e[2] * x + e[6] * y + e[10] * z;
    return this.normalize();
  }
  applyQuaternion(q) {
    // v' = v + 2w(q×v) + 2 q×(q×v)
    const qx = q.x, qy = q.y, qz = q.z, qw = q.w, x = this.x, y = this.y, z = this.z;
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    this.x = x + qw * tx + qy * tz - qz * ty;
    this.y = y + qw * ty + qz * tx - qx * tz;
    this.z = z + qw * tz + qx * ty - qy * tx;
    return this;
  }
  setFromMatrixPosition(m) { const e = m.elements; return this.set(e[12], e[13], e[14]); }
  equals(v) { return v.x === this.x && v.y === this.y && v.z === this.z; }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; return a; }
  fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; return this; }
}

// ---------------------------------------------------------------- Vector4
export class Vector4 {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  setScalar(s) { this.x = this.y = this.z = this.w = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w !== undefined ? v.w : 1; return this; }
  clone() { return new Vector4(this.x, this.y, this.z, this.w); }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; this.w *= s; return this; }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; this.w += (v.w - this.w) * t; return this; }
  equals(v) { return v.x === this.x && v.y === this.y && v.z === this.z && v.w === this.w; }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; return a; }
}

// ---------------------------------------------------------------- Quaternion
export class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  identity() { return this.set(0, 0, 0, 1); }
  copy(q) { return this.set(q.x, q.y, q.z, q.w); }
  clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
  setFromAxisAngle(axis, angle) {
    const h = angle * 0.5, s = Math.sin(h);
    return this.set(axis.x * s, axis.y * s, axis.z * s, Math.cos(h));
  }
  // Euler XYZ (gleiche Reihenfolge wie Node3D.rotation: R = Rx·Ry·Rz)
  setFromEuler(e) {
    const cx = Math.cos(e.x / 2), sx = Math.sin(e.x / 2), cy = Math.cos(e.y / 2), sy = Math.sin(e.y / 2);
    const cz = Math.cos(e.z / 2), sz = Math.sin(e.z / 2);
    // qx·qy
    const ax = sx * cy, ay = cx * sy, az = sx * sy, aw = cx * cy;
    // (qx·qy)·qz
    return this.set(ax * cz + ay * sz, ay * cz - ax * sz, aw * sz + az * cz, aw * cz - az * sz);
  }
  setFromUnitVectors(a, b) {
    let w = a.dot(b) + 1;
    if (w < 1e-7) { // entgegengesetzt: beliebige Senkrechte
      w = 0;
      if (Math.abs(a.x) > Math.abs(a.z)) this.set(-a.y, a.x, 0, w); else this.set(0, -a.z, a.y, w);
    } else {
      this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, w);
    }
    return this.normalize();
  }
  multiply(q) { return this.multiplyQuaternions(this, q); }
  premultiply(q) { return this.multiplyQuaternions(q, this); }
  multiplyQuaternions(a, b) {
    const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
    const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
    const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w;
    const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
    return this.set(x, y, z, w);
  }
  invert() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  length() { return Math.hypot(this.x, this.y, this.z, this.w); }
  normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; this.w /= l; return this; }
  dot(q) { return this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w; }
  slerp(q, t) {
    let d = this.dot(q), bx = q.x, by = q.y, bz = q.z, bw = q.w;
    if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let k0, k1;
    if (d > 0.9995) { k0 = 1 - t; k1 = t; } else {
      const a = Math.acos(d), s = Math.sin(a);
      k0 = Math.sin((1 - t) * a) / s; k1 = Math.sin(t * a) / s;
    }
    this.set(this.x * k0 + bx * k1, this.y * k0 + by * k1, this.z * k0 + bz * k1, this.w * k0 + bw * k1);
    return this.normalize();
  }
}

// ---------------------------------------------------------------- Matrix4
// Spaltenweise: elements[spalte * 4 + zeile]
export class Matrix4 {
  constructor() { this.elements = new Float32Array(16); this.elements[0] = this.elements[5] = this.elements[10] = this.elements[15] = 1; }
  identity() { const e = this.elements; e.fill(0); e[0] = e[5] = e[10] = e[15] = 1; return this; }
  set(...v) { // Eingabe zeilenweise (lesbarer), Speicherung spaltenweise
    const e = this.elements;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = v[r * 4 + c];
    return this;
  }
  copy(m) { this.elements.set(m.elements); return this; }
  clone() { return new Matrix4().copy(this); }
  fromArray(a, o = 0) { for (let i = 0; i < 16; i++) this.elements[i] = a[o + i]; return this; }
  toArray(a = [], o = 0) { for (let i = 0; i < 16; i++) a[o + i] = this.elements[i]; return a; }
  multiply(m) { return this.multiplyMatrices(this, m); }
  premultiply(m) { return this.multiplyMatrices(m, this); }
  multiplyMatrices(a, b) {
    const A = a.elements, B = b.elements, e = this.elements;
    const a00 = A[0], a10 = A[1], a20 = A[2], a30 = A[3], a01 = A[4], a11 = A[5], a21 = A[6], a31 = A[7];
    const a02 = A[8], a12 = A[9], a22 = A[10], a32 = A[11], a03 = A[12], a13 = A[13], a23 = A[14], a33 = A[15];
    for (let c = 0; c < 4; c++) {
      const b0 = B[c * 4], b1 = B[c * 4 + 1], b2 = B[c * 4 + 2], b3 = B[c * 4 + 3];
      e[c * 4] = a00 * b0 + a01 * b1 + a02 * b2 + a03 * b3;
      e[c * 4 + 1] = a10 * b0 + a11 * b1 + a12 * b2 + a13 * b3;
      e[c * 4 + 2] = a20 * b0 + a21 * b1 + a22 * b2 + a23 * b3;
      e[c * 4 + 3] = a30 * b0 + a31 * b1 + a32 * b2 + a33 * b3;
    }
    return this;
  }
  makeTranslation(x, y, z) {
    if (x && x.x !== undefined) { z = x.z; y = x.y; x = x.x; }
    this.identity(); const e = this.elements; e[12] = x; e[13] = y; e[14] = z; return this;
  }
  makeRotationX(a) { this.identity(); const c = Math.cos(a), s = Math.sin(a), e = this.elements; e[5] = c; e[6] = s; e[9] = -s; e[10] = c; return this; }
  makeRotationY(a) { this.identity(); const c = Math.cos(a), s = Math.sin(a), e = this.elements; e[0] = c; e[2] = -s; e[8] = s; e[10] = c; return this; }
  makeRotationZ(a) { this.identity(); const c = Math.cos(a), s = Math.sin(a), e = this.elements; e[0] = c; e[1] = s; e[4] = -s; e[5] = c; return this; }
  makeRotationAxis(axis, a) {
    const c = Math.cos(a), s = Math.sin(a), t = 1 - c, x = axis.x, y = axis.y, z = axis.z;
    return this.set(
      t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0,
      t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0,
      t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0,
      0, 0, 0, 1);
  }
  makeScale(x, y, z) { this.identity(); const e = this.elements; e[0] = x; e[5] = y === undefined ? x : y; e[10] = z === undefined ? x : z; return this; }
  // M = T · Rx · Ry · Rz · S  (rot = Euler in Radiant als {x,y,z})
  compose(pos, rot, scale) {
    const cx = Math.cos(rot.x), sx = Math.sin(rot.x), cy = Math.cos(rot.y), sy = Math.sin(rot.y);
    const cz = Math.cos(rot.z), sz = Math.sin(rot.z);
    const e = this.elements, kx = scale.x, ky = scale.y, kz = scale.z;
    e[0] = cy * cz * kx; e[1] = (cx * sz + sx * sy * cz) * kx; e[2] = (sx * sz - cx * sy * cz) * kx; e[3] = 0;
    e[4] = -cy * sz * ky; e[5] = (cx * cz - sx * sy * sz) * ky; e[6] = (sx * cz + cx * sy * sz) * ky; e[7] = 0;
    e[8] = sy * kz; e[9] = -sx * cy * kz; e[10] = cx * cy * kz; e[11] = 0;
    e[12] = pos.x; e[13] = pos.y; e[14] = pos.z; e[15] = 1;
    return this;
  }
  // wie compose, aber Drehung aus Quaternion
  composeQuaternion(pos, q, scale) {
    const x = q.x, y = q.y, z = q.z, w = q.w, e = this.elements;
    const xx = x * x * 2, yy = y * y * 2, zz = z * z * 2, xy = x * y * 2, xz = x * z * 2, yz = y * z * 2;
    const wx = w * x * 2, wy = w * y * 2, wz = w * z * 2;
    e[0] = (1 - yy - zz) * scale.x; e[1] = (xy + wz) * scale.x; e[2] = (xz - wy) * scale.x; e[3] = 0;
    e[4] = (xy - wz) * scale.y; e[5] = (1 - xx - zz) * scale.y; e[6] = (yz + wx) * scale.y; e[7] = 0;
    e[8] = (xz + wy) * scale.z; e[9] = (yz - wx) * scale.z; e[10] = (1 - xx - yy) * scale.z; e[11] = 0;
    e[12] = pos.x; e[13] = pos.y; e[14] = pos.z; e[15] = 1;
    return this;
  }
  // Euler XYZ aus der (unskalierten) Rotation dieser Matrix
  extractEuler(out) {
    const e = this.elements;
    const lx = Math.hypot(e[0], e[1], e[2]) || 1, ly = Math.hypot(e[4], e[5], e[6]) || 1, lz = Math.hypot(e[8], e[9], e[10]) || 1;
    const r00 = e[0] / lx, r01 = e[4] / ly, r02 = e[8] / lz, r11 = e[5] / ly, r12 = e[9] / lz, r21 = e[6] / ly, r22 = e[10] / lz;
    const sy = Math.max(-1, Math.min(1, r02));
    out.y = Math.asin(sy);
    if (Math.abs(sy) < 0.9999999) { out.x = Math.atan2(-r12, r22); out.z = Math.atan2(-r01, r00); }
    else { out.x = Math.atan2(r21, r11); out.z = 0; }
    return out;
  }
  // Determinante und Inverse über 2×2-Unterdeterminanten
  invert() {
    const m = this.elements;
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const s0 = a00 * a11 - a01 * a10, s1 = a00 * a12 - a02 * a10, s2 = a00 * a13 - a03 * a10;
    const s3 = a01 * a12 - a02 * a11, s4 = a01 * a13 - a03 * a11, s5 = a02 * a13 - a03 * a12;
    const c5 = a22 * a33 - a23 * a32, c4 = a21 * a33 - a23 * a31, c3 = a21 * a32 - a22 * a31;
    const c2 = a20 * a33 - a23 * a30, c1 = a20 * a32 - a22 * a30, c0 = a20 * a31 - a21 * a30;
    const det = s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0;
    if (det === 0) return this.identity();
    const id = 1 / det;
    m[0] = (a11 * c5 - a12 * c4 + a13 * c3) * id;
    m[1] = (-a01 * c5 + a02 * c4 - a03 * c3) * id;
    m[2] = (a31 * s5 - a32 * s4 + a33 * s3) * id;
    m[3] = (-a21 * s5 + a22 * s4 - a23 * s3) * id;
    m[4] = (-a10 * c5 + a12 * c2 - a13 * c1) * id;
    m[5] = (a00 * c5 - a02 * c2 + a03 * c1) * id;
    m[6] = (-a30 * s5 + a32 * s2 - a33 * s1) * id;
    m[7] = (a20 * s5 - a22 * s2 + a23 * s1) * id;
    m[8] = (a10 * c4 - a11 * c2 + a13 * c0) * id;
    m[9] = (-a00 * c4 + a01 * c2 - a03 * c0) * id;
    m[10] = (a30 * s4 - a31 * s2 + a33 * s0) * id;
    m[11] = (-a20 * s4 + a21 * s2 - a23 * s0) * id;
    m[12] = (-a10 * c3 + a11 * c1 - a12 * c0) * id;
    m[13] = (a00 * c3 - a01 * c1 + a02 * c0) * id;
    m[14] = (-a30 * s3 + a31 * s1 - a32 * s0) * id;
    m[15] = (a20 * s3 - a21 * s1 + a22 * s0) * id;
    return this;
  }
  determinant() { return this.clone().__det(); }
  __det() {
    const m = this.elements;
    const s0 = m[0] * m[5] - m[1] * m[4], s1 = m[0] * m[6] - m[2] * m[4], s2 = m[0] * m[7] - m[3] * m[4];
    const s3 = m[1] * m[6] - m[2] * m[5], s4 = m[1] * m[7] - m[3] * m[5], s5 = m[2] * m[7] - m[3] * m[6];
    const c5 = m[10] * m[15] - m[11] * m[14], c4 = m[9] * m[15] - m[11] * m[13], c3 = m[9] * m[14] - m[10] * m[13];
    const c2 = m[8] * m[15] - m[11] * m[12], c1 = m[8] * m[14] - m[10] * m[12], c0 = m[8] * m[13] - m[9] * m[12];
    return s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0;
  }
  transpose() {
    const e = this.elements; let t;
    t = e[1]; e[1] = e[4]; e[4] = t; t = e[2]; e[2] = e[8]; e[8] = t; t = e[3]; e[3] = e[12]; e[12] = t;
    t = e[6]; e[6] = e[9]; e[9] = t; t = e[7]; e[7] = e[13]; e[13] = t; t = e[11]; e[11] = e[14]; e[14] = t;
    return this;
  }
  // Normalenmatrix (inverse Transponierte des 3×3-Teils) als mat4
  makeNormalMatrix(m) {
    const s = m.elements, e = this.elements;
    const a = s[0], b = s[1], c = s[2], d = s[4], f = s[5], g = s[6], h = s[8], i = s[9], j = s[10];
    const A = f * j - g * i, B = g * h - d * j, C = d * i - f * h;
    let det = a * A + b * B + c * C;
    det = det !== 0 ? 1 / det : 0;
    // inverse(M3)^T: Kofaktoren / det
    e[0] = A * det; e[1] = (c * i - b * j) * det; e[2] = (b * g - c * f) * det; e[3] = 0;
    e[4] = B * det; e[5] = (a * j - c * h) * det; e[6] = (c * d - a * g) * det; e[7] = 0;
    e[8] = C * det; e[9] = (b * h - a * i) * det; e[10] = (a * f - b * d) * det; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    // bisher: Inverse (spaltenweise) -> transponieren
    let t;
    t = e[1]; e[1] = e[4]; e[4] = t; t = e[2]; e[2] = e[8]; e[8] = t; t = e[6]; e[6] = e[9]; e[9] = t;
    return this;
  }
  makePerspective(fovDeg, aspect, near, far, zoom = 1) {
    const f = zoom / Math.tan(fovDeg * Math.PI / 360), e = this.elements, nf = 1 / (near - far);
    e.fill(0);
    e[0] = f / aspect; e[5] = f; e[10] = (far + near) * nf; e[11] = -1; e[14] = 2 * far * near * nf;
    return this;
  }
  makeOrthographic(l, r, t, b, n, f) {
    const e = this.elements; e.fill(0);
    e[0] = 2 / (r - l); e[5] = 2 / (t - b); e[10] = -2 / (f - n);
    e[12] = -(r + l) / (r - l); e[13] = -(t + b) / (t - b); e[14] = -(f + n) / (f - n); e[15] = 1;
    return this;
  }
  // Rotationsmatrix, deren +Z-Achse von target nach eye zeigt (Kamera blickt entlang -Z auf target)
  makeLookAt(eye, target, up) {
    let zx = eye.x - target.x, zy = eye.y - target.y, zz = eye.z - target.z;
    let l = Math.hypot(zx, zy, zz);
    if (l === 0) { zz = 1; l = 1; }
    zx /= l; zy /= l; zz /= l;
    let xx = up.y * zz - up.z * zy, xy = up.z * zx - up.x * zz, xz = up.x * zy - up.y * zx;
    l = Math.hypot(xx, xy, xz);
    if (l < 1e-6) { // up parallel zur Blickrichtung: Ersatz-Achse nehmen
      const ax = Math.abs(zy) > 0.9 ? 0 : 0, ay = Math.abs(zy) > 0.9 ? 0 : 1, az = Math.abs(zy) > 0.9 ? 1 : 0;
      xx = ay * zz - az * zy; xy = az * zx - ax * zz; xz = ax * zy - ay * zx;
      l = Math.hypot(xx, xy, xz) || 1;
    }
    xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const e = this.elements;
    e[0] = xx; e[1] = xy; e[2] = xz; e[4] = yx; e[5] = yy; e[6] = yz; e[8] = zx; e[9] = zy; e[10] = zz;
    return this;
  }
  getMaxScaleOnAxis() {
    const e = this.elements;
    return Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
  }
  equals(m) { for (let i = 0; i < 16; i++) if (this.elements[i] !== m.elements[i]) return false; return true; }
}

// ---------------------------------------------------------------- Color (linear)
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const NAMED = { white: 0xffffff, black: 0x000000, red: 0xff0000, green: 0x00ff00, blue: 0x0000ff, yellow: 0xffff00, cyan: 0x00ffff, magenta: 0xff00ff, orange: 0xff8800, gray: 0x808080, grey: 0x808080 };

export class Color {
  constructor(r, g, b) { this.r = 1; this.g = 1; this.b = 1; if (r !== undefined) this.set(r, g, b); }
  // sRGB-Eingabe (Hex, CSS-String, Color oder 3 Zahlen 0..1)
  set(r, g, b) {
    if (g !== undefined && typeof r === 'number') return this.setRGB(r, g, b);
    if (r instanceof Color) return this.copy(r);
    if (typeof r === 'number') return this.setHex(r);
    if (typeof r === 'string') return this.setStyle(r);
    if (r && r.r !== undefined) return this.setLinear(r.r, r.g, r.b);
    return this;
  }
  setHex(hex) {
    hex = Math.floor(hex);
    return this.setRGB(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  }
  setRGB(r, g, b) { this.r = srgbToLin(r); this.g = srgbToLin(g); this.b = srgbToLin(b); return this; }
  setLinear(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  setScalar(s) { this.r = this.g = this.b = s; return this; }
  setStyle(s) {
    s = s.trim().toLowerCase();
    if (s[0] === '#') {
      let h = s.slice(1);
      if (h.length === 3 || h.length === 4) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return this.setHex(parseInt(h.slice(0, 6), 16));
    }
    let m = /^rgba?\(([^)]*)\)/.exec(s);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean);
      const ch = (v) => (v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v) / 255);
      return this.setRGB(ch(p[0]), ch(p[1]), ch(p[2]));
    }
    m = /^hsla?\(([^)]*)\)/.exec(s);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean);
      return this.setHSL(parseFloat(p[0]) / 360, parseFloat(p[1]) / 100, parseFloat(p[2]) / 100);
    }
    if (NAMED[s] !== undefined) return this.setHex(NAMED[s]);
    return this;
  }
  // HSL im sRGB-Raum, Ergebnis linear
  setHSL(h, s, l) {
    h = ((h % 1) + 1) % 1;
    const f = (n) => {
      const k = (n + h * 12) % 12;
      return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    return this.setRGB(f(0), f(8), f(4));
  }
  getHSL(out = {}) {
    const r = linToSrgb(this.r), g = linToSrgb(this.g), b = linToSrgb(this.b);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (mx !== mn) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    out.h = h; out.s = s; out.l = l; return out;
  }
  offsetHSL(dh, ds, dl) { const o = this.getHSL(); return this.setHSL(o.h + dh, Math.min(1, Math.max(0, o.s + ds)), Math.min(1, Math.max(0, o.l + dl))); }
  copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  clone() { return new Color().copy(this); }
  lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
  lerpColors(a, b, t) { return this.copy(a).lerp(b, t); }
  multiply(c) { this.r *= c.r; this.g *= c.g; this.b *= c.b; return this; }
  multiplyScalar(s) { this.r *= s; this.g *= s; this.b *= s; return this; }
  add(c) { this.r += c.r; this.g += c.g; this.b += c.b; return this; }
  addScalar(s) { this.r += s; this.g += s; this.b += s; return this; }
  getHex() {
    const q = (v) => Math.max(0, Math.min(255, Math.round(linToSrgb(Math.max(0, Math.min(1, v))) * 255)));
    return (q(this.r) << 16) | (q(this.g) << 8) | q(this.b);
  }
  getHexString() { return this.getHex().toString(16).padStart(6, '0'); }
  getStyle() { return '#' + this.getHexString(); }
  luminance() { return this.r * 0.2126 + this.g * 0.7152 + this.b * 0.0722; }
  equals(c) { return c.r === this.r && c.g === this.g && c.b === this.b; }
  toArray(a = [], o = 0) { a[o] = this.r; a[o + 1] = this.g; a[o + 2] = this.b; return a; }
}
Color.srgbToLinear = srgbToLin;
Color.linearToSrgb = linToSrgb;

// ---------------------------------------------------------------- interne Hilfen für den Renderer
export class Sphere {
  constructor(center = new Vector3(), radius = 0) { this.center = center; this.radius = radius; }
  copy(s) { this.center.copy(s.center); this.radius = s.radius; return this; }
  clone() { return new Sphere().copy(this); }
}
export class Box3 {
  constructor() { this.min = new Vector3(Infinity, Infinity, Infinity); this.max = new Vector3(-Infinity, -Infinity, -Infinity); }
  makeEmpty() { this.min.setScalar(Infinity); this.max.setScalar(-Infinity); return this; }
  expandByPoint(p) { this.min.min(p); this.max.max(p); return this; }
  getCenter(out) { return out.addVectors(this.min, this.max).multiplyScalar(0.5); }
  getSize(out) { return out.subVectors(this.max, this.min); }
  isEmpty() { return this.max.x < this.min.x; }
  clone() { const b = new Box3(); b.min.copy(this.min); b.max.copy(this.max); return b; }
}

// Sichtpyramide aus Projektions·View-Matrix (6 Ebenen, normiert)
export class Frustum {
  constructor() { this.p = new Float32Array(24); }
  // Ebenen = Zeile 3 ± Zeile i (ohne Allokation)
  setFromMatrix(m) {
    const e = m.elements, p = this.p;
    for (let k = 0; k < 6; k++) {
      const i = k >> 1, s = (k & 1) ? -1 : 1;
      const x = e[3] + s * e[i], y = e[7] + s * e[4 + i], z = e[11] + s * e[8 + i], w = e[15] + s * e[12 + i];
      const l = Math.hypot(x, y, z) || 1;
      p[k * 4] = x / l; p[k * 4 + 1] = y / l; p[k * 4 + 2] = z / l; p[k * 4 + 3] = w / l;
    }
    return this;
  }
  intersectsSphere(cx, cy, cz, r) {
    const p = this.p;
    for (let k = 0; k < 24; k += 4) if (p[k] * cx + p[k + 1] * cy + p[k + 2] * cz + p[k + 3] < -r) return false;
    return true;
  }
}
