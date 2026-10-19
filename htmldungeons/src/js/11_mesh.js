// Mesh-Baukasten: prozedurale 3D-Modelle (keine Dateien). Grundformen, Transformationsstapel, Farben, Materialien, Wind.
// Vertexformat (32 Byte): pos f32x3 | normal i8x4 | uv f32x2 | farbe u8x4 (rgb + Leuchten) | extra u8x4 (Materialebene+1, Wind, AO, frei)

const MESH_STRIDE = 32;

// 3D-Value-Noise (für Felsen, Rinde, Unebenheiten)
function noise3(x, y, z, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = smooth(xf), v = smooth(yf), w = smooth(zf);
  const h = (a, b, c) => hash3(a, b, c, seed);
  const x00 = lerp(h(xi, yi, zi), h(xi + 1, yi, zi), u), x10 = lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u);
  const x01 = lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), x11 = lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}
function fbm3(x, y, z, seed = 0, oct = 3) { let a = 0.5, f = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f, seed + i * 13); n += a; a *= 0.5; f *= 2.1; } return s / n; }

class MB {
  constructor() {
    this.P = []; this.N = []; this.U = []; this.C = []; this.X = [];
    this.m = M4.create(); this.stack = []; this.nm = null;
    this.col = [1, 1, 1]; this.em = 0; this.matL = -1; this.windW = 0; this.aoV = 1; this.uvScale = 1;
  }
  // ---- Zustand ----
  color(c, em) { this.col = hexRGB(c); if (em !== undefined) this.em = em; return this; }
  emissive(e) { this.em = e; return this; }
  mat(name) { this.matL = name == null || name === -1 ? -1 : (typeof name === 'string' ? (MAT[name] ?? -1) : name); return this; }
  wind(w) { this.windW = clamp(w, 0, 1); return this; }
  ao(a) { this.aoV = clamp(a, 0, 1); return this; }
  uvs(s) { this.uvScale = s; return this; }
  // ---- Transformationsstapel ----
  save() { this.stack.push({ m: M4.copy(M4.create(), this.m), col: this.col, em: this.em, matL: this.matL, windW: this.windW, aoV: this.aoV, uvScale: this.uvScale }); return this; }
  restore() { const s = this.stack.pop(); if (s) { this.m = s.m; this.col = s.col; this.em = s.em; this.matL = s.matL; this.windW = s.windW; this.aoV = s.aoV; this.uvScale = s.uvScale; this.nm = null; } return this; }
  t(x, y, z) { M4.translate(this.m, x, y, z); this.nm = null; return this; }
  rx(a) { M4.rotateX(this.m, a); this.nm = null; return this; }
  ry(a) { M4.rotateY(this.m, a); this.nm = null; return this; }
  rz(a) { M4.rotateZ(this.m, a); this.nm = null; return this; }
  s(x, y = x, z = x) { M4.scale(this.m, x, y, z); this.nm = null; return this; }
  normalMat() {
    if (this.nm) return this.nm;
    const inv = M4.invert(M4.create(), this.m) || M4.create();
    // Transponierte der Inversen (3x3)
    this.nm = [inv[0], inv[4], inv[8], inv[1], inv[5], inv[9], inv[2], inv[6], inv[10]];
    return this.nm;
  }
  // Einen Vertex in lokalen Koordinaten hinzufügen
  v(x, y, z, nx, ny, nz, u = 0, w = 0, ao = 1, col = null, wind = null) {
    const m = this.m;
    this.P.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
    const q = this.normalMat();
    // q enthält die Zeilen der Inversen; Normale = transponierte Inverse * n
    const tx = q[0] * nx + q[3] * ny + q[6] * nz, ty = q[1] * nx + q[4] * ny + q[7] * nz, tz = q[2] * nx + q[5] * ny + q[8] * nz;
    const l = Math.hypot(tx, ty, tz) || 1;
    this.N.push(tx / l, ty / l, tz / l);
    this.U.push(u * this.uvScale, w * this.uvScale);
    const c = col || this.col;
    this.C.push(c[0], c[1], c[2], this.em);
    this.X.push(this.matL, wind == null ? this.windW : wind, ao * this.aoV);
    return this;
  }
  get count() { return this.P.length / 3; }
  // Dreieck aus 3 lokalen Punkten (flache Normale)
  triFlat(a, b, c, uvA = [0, 0], uvB = [1, 0], uvC = [0, 1], cols) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.v(a[0], a[1], a[2], nx, ny, nz, uvA[0], uvA[1], 1, cols && cols[0]);
    this.v(b[0], b[1], b[2], nx, ny, nz, uvB[0], uvB[1], 1, cols && cols[1]);
    this.v(c[0], c[1], c[2], nx, ny, nz, uvC[0], uvC[1], 1, cols && cols[2]);
    return this;
  }
  quadFlat(a, b, c, d, uvs) { const u = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]]; this.triFlat(a, b, c, u[0], u[1], u[2]); this.triFlat(a, c, d, u[0], u[2], u[3]); return this; }

  // ---- Grundformen (lokal, Einheitsgrößen über Parameter) ----
  // Quader mit optionaler Fase (bevel 0..0.5 relativ)
  box(w = 1, h = 1, d = 1, o = {}) {
    const x = w / 2, y = h / 2, z = d / 2, b = Math.min(o.bevel || 0, Math.min(w, h, d) * 0.45);
    if (!b) {
      const F = [[[x, -y, -z], [x, y, -z], [x, y, z], [x, -y, z], [1, 0, 0], d, h], [[-x, -y, z], [-x, y, z], [-x, y, -z], [-x, -y, -z], [-1, 0, 0], d, h],
        [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z], [0, 1, 0], w, d], [[-x, -y, z], [-x, -y, -z], [x, -y, -z], [x, -y, z], [0, -1, 0], w, d],
        [[x, -y, z], [x, y, z], [-x, y, z], [-x, -y, z], [0, 0, 1], w, h], [[-x, -y, -z], [-x, y, -z], [x, y, -z], [x, -y, -z], [0, 0, -1], w, h]];
      for (const [a, bb, c, dd, n, uw, uh] of F) {
        if (o.skipBottom && n[1] < 0) continue; if (o.skipTop && n[1] > 0) continue;
        const uv = [[0, 0], [0, uh], [uw, uh], [uw, 0]];
        const ao0 = o.aoBottom && n[1] === 0 ? o.aoBottom : 1;
        const pts = [a, bb, c, dd];
        const add = (i) => { const p = pts[i]; this.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[i][0], uv[i][1], p[1] < 0 ? ao0 : 1); };
        add(0); add(1); add(2); add(0); add(2); add(3);
      }
      return this;
    }
    // Abgerundeter Quader: 4x4-Gitter je Seite, Punkte auf den inneren Quader geklemmt und um 'b' nach außen geschoben
    const ix = x - b, iy = y - b, iz = z - b, H = [x, y, z], I = [ix, iy, iz];
    const FACES = [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]]; // Achse, Vorzeichen, u-Achse, v-Achse
    const ts = [-1, -1, 1, 1], tin = [0, 1, 1, 0];
    for (const [ax, sg, ua, va] of FACES) {
      if (o.skipBottom && ax === 1 && sg < 0) continue; if (o.skipTop && ax === 1 && sg > 0) continue;
      const P = [];
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const q = [0, 0, 0];
        q[ax] = sg * H[ax];
        q[ua] = ts[i] * (tin[i] ? I[ua] : H[ua]);
        q[va] = ts[j] * (tin[j] ? I[va] : H[va]);
        const c = [clamp(q[0], -ix, ix), clamp(q[1], -iy, iy), clamp(q[2], -iz, iz)];
        let nx = q[0] - c[0], ny = q[1] - c[1], nz = q[2] - c[2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const ao0 = o.aoBottom && q[1] < 0 ? o.aoBottom : 1;
        P.push([c[0] + nx * b, c[1] + ny * b, c[2] + nz * b, nx, ny, nz, q[ua], q[va], ao0]);
      }
      const add = (p) => this.v(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8]);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const a = P[j * 4 + i], bb = P[j * 4 + i + 1], c = P[(j + 1) * 4 + i + 1], d = P[(j + 1) * 4 + i];
        add(a); add(bb); add(c); add(a); add(c); add(d);
      }
    }
    return this;
  }
  // Zylinder entlang Y von y=0 bis y=h; r0 unten, r1 oben
  cyl(r0 = 0.5, r1 = 0.5, h = 1, seg = 10, o = {}) {
    const caps = o.caps ?? true, flat = !!o.flat, nz = o.noise || 0, rings = o.rings || 1, seed = o.seed || 0;
    const ring = (i, k) => { const a = i / seg * TAU; const t = k / rings; const r = lerp(r0, r1, t) * (1 + (nz ? (noise3(Math.cos(a) * 2, t * h * 2, Math.sin(a) * 2, seed) - 0.5) * nz : 0)); return [Math.cos(a) * r, t * h, Math.sin(a) * r, a]; };
    const slope = (r0 - r1) / h;
    for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) {
      const a = ring(i, k), b = ring(i + 1, k), c = ring(i + 1, k + 1), d = ring(i, k + 1);
      if (flat) { this.quadFlat([a[0], a[1], a[2]], [d[0], d[1], d[2]], [c[0], c[1], c[2]], [b[0], b[1], b[2]], [[i / seg * 4, k / rings * h], [i / seg * 4, (k + 1) / rings * h], [(i + 1) / seg * 4, (k + 1) / rings * h], [(i + 1) / seg * 4, k / rings * h]]); continue; }
      const nrm = (p) => { const l = Math.hypot(p[0], p[2]) || 1; const nx = Math.cos(p[3]), nzz = Math.sin(p[3]); const ny = slope; const L = Math.hypot(nx, ny, nzz); return [nx / L, ny / L, nzz / L]; };
      const pts = [a, d, c, a, c, b], uvk = [[i, k], [i, k + 1], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i + 1, k]];
      for (let q = 0; q < 6; q++) { const p = pts[q], n = nrm(p); this.v(p[0], p[1], p[2], n[0], n[1], n[2], uvk[q][0] / seg * 4 * Math.max(r0, r1) * 2, uvk[q][1] / rings * h); }
    }
    if (caps) {
      for (const [y, r, s] of [[0, r0, -1], [h, r1, 1]]) {
        if (r <= 0.001) continue;
        if (o.noBottom && s < 0) continue;
        for (let i = 0; i < seg; i++) {
          const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
          const p0 = [Math.cos(a0) * r, y, Math.sin(a0) * r], p1 = [Math.cos(a1) * r, y, Math.sin(a1) * r];
          if (s > 0) { this.v(0, y, 0, 0, 1, 0, 0.5, 0.5); this.v(p1[0], y, p1[2], 0, 1, 0, 0.5 + p1[0], 0.5 + p1[2]); this.v(p0[0], y, p0[2], 0, 1, 0, 0.5 + p0[0], 0.5 + p0[2]); }
          else { this.v(0, y, 0, 0, -1, 0, 0.5, 0.5); this.v(p0[0], y, p0[2], 0, -1, 0, 0.5 + p0[0], 0.5 + p0[2]); this.v(p1[0], y, p1[2], 0, -1, 0, 0.5 + p1[0], 0.5 + p1[2]); }
        }
      }
    }
    return this;
  }
  cone(r = 0.5, h = 1, seg = 10, o = {}) { return this.cyl(r, 0.0001, h, seg, Object.assign({ caps: true }, o)); }
  // Kugel/Ellipsoid um den Ursprung; o: {seg, rings, noise, seed, flat, hemi}
  sphere(r = 0.5, o = {}) {
    const seg = o.seg || 12, rings = o.rings || 8, nz = o.noise || 0, seed = o.seed || 0, sy = o.sy || 1, hemi = !!o.hemi;
    const pt = (i, k) => {
      const th = (hemi ? 0.5 + 0.5 * k / rings : k / rings) * Math.PI, ph = i / seg * TAU;
      let x = Math.sin(th) * Math.cos(ph), y = -Math.cos(th), z = Math.sin(th) * Math.sin(ph);
      let rr = r;
      if (nz) rr *= 1 + (fbm3(x * 1.8 + 7, y * 1.8, z * 1.8, seed, 3) - 0.5) * nz;
      return [x * rr, y * rr * sy, z * rr, x, y, z];
    };
    for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) {
      const a = pt(i, k), b = pt(i + 1, k), c = pt(i + 1, k + 1), d = pt(i, k + 1);
      if (o.flat || nz) { this.triFlat([a[0], a[1], a[2]], [c[0], c[1], c[2]], [b[0], b[1], b[2]], [i / seg, k / rings], [(i + 1) / seg, (k + 1) / rings], [(i + 1) / seg, k / rings]); this.triFlat([a[0], a[1], a[2]], [d[0], d[1], d[2]], [c[0], c[1], c[2]], [i / seg, k / rings], [i / seg, (k + 1) / rings], [(i + 1) / seg, (k + 1) / rings]); continue; }
      const add = (p, u, w) => this.v(p[0], p[1], p[2], p[3], p[4] / sy, p[5], u * 3, w * 2);
      add(a, i / seg, k / rings); add(c, (i + 1) / seg, (k + 1) / rings); add(b, (i + 1) / seg, k / rings);
      add(a, i / seg, k / rings); add(d, i / seg, (k + 1) / rings); add(c, (i + 1) / seg, (k + 1) / rings);
    }
    return this;
  }
  // Kapsel entlang Y (Gesamthöhe h)
  capsule(r = 0.3, h = 1, seg = 10, o = {}) {
    const mid = Math.max(0, h - 2 * r);
    this.save().t(0, r, 0); this.sphere(r, Object.assign({ seg, rings: 4, hemi: true }, o)); this.restore();
    this.save().t(0, r + mid, 0).s(1, -1, 1); this.sphere(r, Object.assign({ seg, rings: 4, hemi: true }, o)); this.restore();
    if (mid > 0) { this.save().t(0, r, 0); this.cyl(r, r, mid, seg, { caps: false }); this.restore(); }
    return this;
  }
  // Torus in XZ-Ebene
  torus(R = 0.5, r = 0.1, seg = 16, side = 6) {
    for (let i = 0; i < seg; i++) for (let j = 0; j < side; j++) {
      const P = (a, b) => { const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); return [[(R + r * cb) * ca, r * sb, (R + r * cb) * sa], [cb * ca, sb, cb * sa]]; };
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, b0 = j / side * TAU, b1 = (j + 1) / side * TAU;
      const q = [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
      for (const k of [0, 2, 1, 0, 3, 2]) this.v(q[k][0][0], q[k][0][1], q[k][0][2], q[k][1][0], q[k][1][1], q[k][1][2], (k === 1 || k === 2 ? 1 : 0), (k >= 2 ? 1 : 0));
    }
    return this;
  }
  // Rotationskörper: Profil [[r, y], ...] von unten nach oben
  lathe(profile, seg = 12, o = {}) {
    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      const dy = y1 - y0, dr = r1 - r0, L = Math.hypot(dy, dr) || 1;
      const ny = -dr / L, nr = dy / L;
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
        const P = (r, y, a) => [Math.cos(a) * r, y, Math.sin(a) * r];
        const N = (a) => [Math.cos(a) * nr, ny, Math.sin(a) * nr];
        const pts = [[P(r0, y0, a0), N(a0), i, k], [P(r1, y1, a0), N(a0), i, k + 1], [P(r1, y1, a1), N(a1), i + 1, k + 1], [P(r0, y0, a1), N(a1), i + 1, k]];
        for (const q of [0, 1, 2, 0, 2, 3]) { const p = pts[q]; if (o.flat) { } this.v(p[0][0], p[0][1], p[0][2], p[1][0], p[1][1], p[1][2], p[2] / seg * 4, p[3] / profile.length * 2); }
      }
    }
    return this;
  }
  // Extrudiertes Polygon (XY-Umriss, Tiefe entlang Z, zentriert)
  extrude(poly, depth = 0.2, o = {}) {
    const n = poly.length, z0 = -depth / 2, z1 = depth / 2;
    // Deckel (Fächer – für konvexe oder sternförmige Umrisse)
    let cx = 0, cy = 0; for (const p of poly) { cx += p[0] / n; cy += p[1] / n; }
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      this.triFlat([cx, cy, z1], [a[0], a[1], z1], [b[0], b[1], z1], [cx, cy], [a[0], a[1]], [b[0], b[1]]);
      this.triFlat([cx, cy, z0], [b[0], b[1], z0], [a[0], a[1], z0], [cx, cy], [b[0], b[1]], [a[0], a[1]]);
      this.quadFlat([a[0], a[1], z0], [a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0]);
    }
    return this;
  }
  // Doppelseitige Fläche (Blätter, Stoff), in XY, Mittelpunkt unten-mittig
  card(w = 1, h = 1, o = {}) {
    const x = w / 2; const bend = o.bend || 0;
    const pts = [[-x, 0, 0], [x, 0, 0], [x, h, bend], [-x, h, bend]];
    const wb = o.windTop ?? this.windW;
    const add = (p, u, v, wv) => this.v(p[0], p[1], p[2], 0, 0, 1, u, v, 1, null, wv);
    add(pts[0], 0, 0, 0); add(pts[1], 1, 0, 0); add(pts[2], 1, 1, wb); add(pts[0], 0, 0, 0); add(pts[2], 1, 1, wb); add(pts[3], 0, 1, wb);
    return this;
  }
  // Grashalm (schmales Dreieck, Wind an der Spitze)
  blade(w = 0.06, h = 0.4, lean = 0.1) {
    const c0 = this.col, c1 = [this.col[0] * 1.25, this.col[1] * 1.25, this.col[2] * 1.15];
    this.v(-w / 2, 0, 0, 0, 0.3, 1, 0, 0, 0.7, c0, 0); this.v(w / 2, 0, 0, 0, 0.3, 1, 1, 0, 0.7, c0, 0); this.v(0, h, lean, 0, 0.3, 1, 0.5, 1, 1, c1, 1);
    return this;
  }
  // Fels: verrauschte Kugel, kantig
  rock(r = 0.5, o = {}) { return this.sphere(r, Object.assign({ seg: o.seg || 7, rings: o.rings || 5, noise: o.noise ?? 0.55, seed: o.seed || 1, sy: o.sy ?? 0.7, flat: true }, o)); }
  // Kristall: sechseckiges Prisma mit Spitze
  crystal(r = 0.2, h = 1, o = {}) { this.cyl(r, r * 0.9, h * 0.75, o.seg || 6, { caps: false, flat: true }); this.save().t(0, h * 0.75, 0); this.cyl(r * 0.9, 0.0001, h * 0.25, o.seg || 6, { caps: false, flat: true }); this.restore(); return this; }
  // Waagrechte Fläche (Normale +Y), zentriert
  plane(w = 1, d = 1) { const x = w / 2, z = d / 2; this.v(-x, 0, -z, 0, 1, 0, 0, 0); this.v(-x, 0, z, 0, 1, 0, 0, d); this.v(x, 0, z, 0, 1, 0, w, d); this.v(-x, 0, -z, 0, 1, 0, 0, 0); this.v(x, 0, z, 0, 1, 0, w, d); this.v(x, 0, -z, 0, 1, 0, w, 0); return this; }
  // Scheibe in XZ (Normale +Y)
  disc(r = 0.5, seg = 12) { for (let i = 0; i < seg; i++) { const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU; this.v(0, 0, 0, 0, 1, 0, 0.5, 0.5); this.v(Math.cos(a1) * r, 0, Math.sin(a1) * r, 0, 1, 0, 0.5 + Math.cos(a1) * r, 0.5 + Math.sin(a1) * r); this.v(Math.cos(a0) * r, 0, Math.sin(a0) * r, 0, 1, 0, 0.5 + Math.cos(a0) * r, 0.5 + Math.sin(a0) * r); } return this; }
  // Keil / Dachprisma: Grundfläche w x d, First entlang Z in Höhe h
  wedge(w = 1, h = 0.5, d = 1) {
    const x = w / 2, z = d / 2;
    this.quadFlat([-x, 0, -z], [-x, 0, z], [0, h, z], [0, h, -z], [[0, 0], [d, 0], [d, h * 1.4], [0, h * 1.4]]);
    this.quadFlat([x, 0, z], [x, 0, -z], [0, h, -z], [0, h, z], [[0, 0], [d, 0], [d, h * 1.4], [0, h * 1.4]]);
    this.triFlat([-x, 0, z], [x, 0, z], [0, h, z], [0, 0], [w, 0], [w / 2, h]);
    this.triFlat([x, 0, -z], [-x, 0, -z], [0, h, -z], [0, 0], [w, 0], [w / 2, h]);
    return this;
  }
  // Röhre entlang eines Pfades (Hörner, Äste, Schwänze, Ranken). pts: [[x,y,z],...], r: Zahl | Array | (t)=>Zahl
  tube(pts, r = 0.1, seg = 8, o = {}) {
    const n = pts.length; if (n < 2) return this;
    const rad = (k) => typeof r === 'function' ? r(k / (n - 1)) : Array.isArray(r) ? r[k] : r;
    const T = [], Nn = [], Bn = [];
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
      const t = V3.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); T.push(t);
    }
    // Paralleltransport des Rahmens
    let up = Math.abs(T[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let nn = V3.norm(V3.cross(up, T[0]));
    for (let k = 0; k < n; k++) {
      if (k > 0) { const b0 = V3.cross(T[k - 1], T[k]); if (Math.hypot(b0[0], b0[1], b0[2]) > 1e-5) { nn = V3.norm(V3.cross(T[k], V3.cross(nn, T[k]))); } }
      const bb = V3.norm(V3.cross(T[k], nn)); Nn.push(nn); Bn.push(bb);
    }
    const ring = (k, i) => { const a = i / seg * TAU, c = Math.cos(a), s2 = Math.sin(a), R = rad(k), p = pts[k], N = Nn[k], Bv = Bn[k]; const nx = N[0] * c + Bv[0] * s2, ny = N[1] * c + Bv[1] * s2, nz = N[2] * c + Bv[2] * s2; return [p[0] + nx * R, p[1] + ny * R, p[2] + nz * R, nx, ny, nz]; };
    let len = 0;
    for (let k = 0; k < n - 1; k++) {
      const seglen = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1], pts[k + 1][2] - pts[k][2]);
      for (let i = 0; i < seg; i++) {
        const a = ring(k, i), b = ring(k, i + 1), c = ring(k + 1, i + 1), d = ring(k + 1, i);
        const U = [i / seg * 2, (i + 1) / seg * 2], V = [len, len + seglen];
        const add = (p, u, v) => this.v(p[0], p[1], p[2], p[3], p[4], p[5], u, v);
        add(a, U[0], V[0]); add(b, U[1], V[0]); add(c, U[1], V[1]); add(a, U[0], V[0]); add(c, U[1], V[1]); add(d, U[0], V[1]);
      }
      len += seglen;
    }
    if (o.caps !== false) for (const [k, sg] of [[0, -1], [n - 1, 1]]) {
      if (rad(k) < 0.002) continue;
      const p = pts[k], t = T[k];
      for (let i = 0; i < seg; i++) { const a = ring(k, i), b = ring(k, i + 1); this.v(p[0], p[1], p[2], t[0] * sg, t[1] * sg, t[2] * sg, 0.5, 0.5); this.v(a[0], a[1], a[2], t[0] * sg, t[1] * sg, t[2] * sg, 0, 0); this.v(b[0], b[1], b[2], t[0] * sg, t[1] * sg, t[2] * sg, 1, 0); }
    }
    return this;
  }
  // Blätterbüschel: viele gekreuzte Karten um eine Kugel verteilt (Wind an den Spitzen)
  foliage(r = 1, count = 18, o = {}) {
    const seed = o.seed || 3, sz = o.size || r * 0.7, base = this.col;
    for (let i = 0; i < count; i++) {
      const u = hash3(i, seed, 1), v = hash3(i, seed, 2), w = hash3(i, seed, 3);
      const th = u * TAU, ph = Math.acos(1 - 2 * (0.15 + v * 0.75));
      const px = Math.sin(ph) * Math.cos(th) * r * 0.75, py = Math.cos(ph) * r * 0.6 * (o.sy || 1), pz = Math.sin(ph) * Math.sin(th) * r * 0.75;
      const f = 0.82 + w * 0.36; const c = [base[0] * f, base[1] * f, base[2] * f];
      const save = this.col; this.col = c;
      this.save().t(px, py - sz * 0.3, pz).ry(th + w).rx(-0.5 + v * 0.6); this.card(sz, sz, { bend: sz * 0.2, windTop: o.wind ?? 0.8 }); this.ry(Math.PI / 2); this.card(sz, sz, { bend: sz * 0.2, windTop: o.wind ?? 0.8 }); this.restore();
      this.col = save;
    }
    return this;
  }
  // Ein anderes Mesh (Builder) mit aktueller Transformation einfügen; tint [r,g,b] multipliziert die Farben
  add(other, tint = null) {
    const n = other.count, m = this.m, q = this.normalMat(), P = this.P, N = this.N, U = this.U, C = this.C, X = this.X;
    const oP = other.P, oN = other.N, oU = other.U, oC = other.C, oX = other.X, us = 1;
    const tr = tint ? tint[0] : 1, tg = tint ? tint[1] : 1, tb = tint ? tint[2] : 1;
    for (let i = 0; i < n; i++) {
      const x = oP[i * 3], y = oP[i * 3 + 1], z = oP[i * 3 + 2];
      P.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      const nx = oN[i * 3], ny = oN[i * 3 + 1], nz = oN[i * 3 + 2];
      const tx = q[0] * nx + q[3] * ny + q[6] * nz, ty = q[1] * nx + q[4] * ny + q[7] * nz, tz = q[2] * nx + q[5] * ny + q[8] * nz;
      const l = Math.hypot(tx, ty, tz) || 1;
      N.push(tx / l, ty / l, tz / l);
      U.push(oU[i * 2] * us, oU[i * 2 + 1] * us);
      C.push(oC[i * 4] * tr, oC[i * 4 + 1] * tg, oC[i * 4 + 2] * tb, oC[i * 4 + 3]);
      X.push(oX[i * 3], oX[i * 3 + 1], oX[i * 3 + 2]);
    }
    return this;
  }
  // Vertexfarben nach Höhe abdunkeln (unten dunkler)
  shadeByHeight(y0, y1, k = 0.35) { for (let i = 0; i < this.count; i++) { const y = this.P[i * 3 + 1]; const f = 1 - k * (1 - clamp((y - y0) / (y1 - y0 || 1), 0, 1)); this.X[i * 3 + 2] *= f; } return this; }
  // Zufällige Farbvariation pro Dreieck
  jitter(amount = 0.08, seed = 1) { for (let t = 0; t < this.count / 3; t++) { const f = 1 + (hash3(t, seed, 5) - 0.5) * 2 * amount; for (let k = 0; k < 3; k++) { const i = (t * 3 + k) * 4; this.C[i] *= f; this.C[i + 1] *= f; this.C[i + 2] *= f; } } return this; }
  bounds() { let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < this.P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], this.P[i + k]); mx[k] = Math.max(mx[k], this.P[i + k]); } return { min: mn, max: mx, r: Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2, c: [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2] }; }
  // Packen in das GPU-Format
  pack() {
    const n = this.count, buf = new ArrayBuffer(n * MESH_STRIDE), f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8ClampedArray(buf);
    for (let i = 0; i < n; i++) {
      const o = i * 8, b = i * 32;
      f[o] = this.P[i * 3]; f[o + 1] = this.P[i * 3 + 1]; f[o + 2] = this.P[i * 3 + 2];
      i8[b + 12] = Math.round(this.N[i * 3] * 127); i8[b + 13] = Math.round(this.N[i * 3 + 1] * 127); i8[b + 14] = Math.round(this.N[i * 3 + 2] * 127); i8[b + 15] = 0;
      f[o + 4] = this.U[i * 2]; f[o + 5] = this.U[i * 2 + 1];
      u8[b + 24] = this.C[i * 4] * 200; u8[b + 25] = this.C[i * 4 + 1] * 200; u8[b + 26] = this.C[i * 4 + 2] * 200; u8[b + 27] = this.C[i * 4 + 3] * 100;
      u8[b + 28] = this.X[i * 3] + 1; u8[b + 29] = this.X[i * 3 + 1] * 255; u8[b + 30] = this.X[i * 3 + 2] * 255; u8[b + 31] = 0;
    }
    return { buf, count: n };
  }
}

// Register: MESHES[id] = Baufunktion (mb) => void. Wird beim ersten Gebrauch gebaut und hochgeladen.
const MESHES = {};
const MESH_INFO = {};
function regMesh(id, fn) { MESHES[id] = fn; }
function buildMesh(id) {
  const fn = MESHES[id]; if (!fn) return null;
  const mb = new MB(); fn(mb);
  MESH_INFO[id] = mb.bounds();
  return mb;
}
// Ein Mesh einmalig mit einer Transformation in einen Sammel-Builder backen
function bakeInto(target, id, x, y, z, ry = 0, sc = 1, o = {}) {
  let src = bakeInto.cache[id];
  if (!src) { src = buildMesh(id); if (!src) return; bakeInto.cache[id] = src; }
  target.save().t(x, y, z).ry(ry);
  if (o.rx) target.rx(o.rx); if (o.rz) target.rz(o.rz);
  if (Array.isArray(sc)) target.s(sc[0], sc[1], sc[2]); else target.s(sc);
  target.add(src, o.tint || null);
  target.restore();
}
bakeInto.cache = {};
