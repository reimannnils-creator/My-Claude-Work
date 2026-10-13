// Requisiten-Paket: gemeinsame Bauhelfer für Requisiten-Meshes (Präfix pk…). Nur Funktionsdeklarationen (überall nutzbar).

// Farbe + Material + Leuchten in einem Schritt (Leuchten wird immer gesetzt, damit es nicht „weitervererbt“ wird)
function pkC(m, hex, mat = -1, em = 0) { return m.color(hex, em).mat(mat); }

// Gewölbter Deckel / Halbzylinder: Achse X (Breite w), Bogen über Z (Tiefe d, zentriert) mit Höhe h. Ursprung unten-mittig.
function pkArch(m, w, d, h, seg = 10, o = {}) {
  const R = d / 2, x0 = -w / 2, x1 = w / 2, P = [];
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI, z = -Math.cos(a) * R, y = Math.sin(a) * h;
    let nz = z / (R * R), ny = y / (h * h); const l = Math.hypot(nz, ny) || 1;
    P.push([z, y, nz / l, ny / l]);
  }
  let len = 0;
  for (let i = 0; i < seg; i++) {
    const a = P[i], b = P[i + 1], sl = Math.hypot(b[0] - a[0], b[1] - a[1]);
    m.v(x0, a[1], a[0], 0, a[3], a[2], 0, len); m.v(x1, a[1], a[0], 0, a[3], a[2], w, len); m.v(x1, b[1], b[0], 0, b[3], b[2], w, len + sl);
    m.v(x0, a[1], a[0], 0, a[3], a[2], 0, len); m.v(x1, b[1], b[0], 0, b[3], b[2], w, len + sl); m.v(x0, b[1], b[0], 0, b[3], b[2], 0, len + sl);
    len += sl;
  }
  if (o.caps !== false) for (const [x, s] of [[x0, -1], [x1, 1]]) for (let i = 0; i < seg; i++) {
    const a = P[i], b = P[i + 1];
    m.v(x, 0, 0, s, 0, 0, 0, 0); m.v(x, a[1], a[0], s, 0, 0, a[0], a[1]); m.v(x, b[1], b[0], s, 0, 0, b[0], b[1]);
  }
  return m;
}
// Punkt + Normale auf dem Bogen von pkArch (Winkel a: 0 = hinten unten, PI = vorne unten)
function pkArchPt(d, h, a) { const R = d / 2, z = -Math.cos(a) * R, y = Math.sin(a) * h; let nz = z / (R * R), ny = y / (h * h); const l = Math.hypot(nz, ny) || 1; return [z, y, nz / l, ny / l]; }

// Halbkugel-Niete in Richtung dir ('z','-z','x','-x','y','-y')
function pkRivet(m, x, y, z, r = 0.025, dir = 'z') {
  m.save().t(x, y, z);
  if (dir === 'z') m.rx(Math.PI / 2); else if (dir === '-z') m.rx(-Math.PI / 2); else if (dir === 'x') m.rz(-Math.PI / 2); else if (dir === '-x') m.rz(Math.PI / 2); else if (dir === '-y') m.rx(Math.PI);
  m.sphere(r, { seg: 6, rings: 2, hemi: true });
  m.restore();
  return m;
}

// Runenzeichen in der XY-Ebene (Breite w, Höhe h), Strichtiefe t entlang Z (zentriert)
function pkGlyph(m, seed, w, h, t = 0.03) {
  const r = RNG(seed * 9973 + 17), sw = Math.max(0.012, w * 0.17);
  const sx = (r() - 0.5) * w * 0.3;
  m.save().t(sx, 0, 0).box(sw, h, t).restore();
  const n = 1 + r.int(0, 2);
  for (let i = 0; i < n; i++) {
    const y0 = (r() - 0.5) * h * 0.6, dir = r() < 0.5 ? -1 : 1, len = h * (0.32 + r() * 0.28), ang = dir * (0.55 + r() * 0.5);
    m.save().t(sx, y0, 0).rz(ang).t(0, len / 2, 0).box(sw, len, t).restore();
  }
  if (r() < 0.45) m.save().t(sx + (r() < 0.5 ? -1 : 1) * w * 0.32, (r() - 0.5) * h * 0.5, 0).box(sw * 1.3, sw * 1.3, t).restore();
  return m;
}

// Kette entlang eines Pfades (Punkte [[x,y,z],…]); Glieder abwechselnd um 90° gedreht
function pkChain(m, pts, link = 0.11, r = 0.016) {
  const seglen = []; let total = 0;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); seglen.push(l); total += l; }
  const step = link * 0.78, n = Math.max(1, Math.floor(total / step));
  for (let i = 0; i < n; i++) {
    let d = (i + 0.5) * step, s = 0;
    while (s < seglen.length - 1 && d > seglen[s]) { d -= seglen[s]; s++; }
    const a = pts[s], b = pts[s + 1], f = clamp(d / (seglen[s] || 1), 0, 1);
    const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], tl = Math.hypot(tx, ty, tz) || 1;
    m.save().t(a[0] + tx * f, a[1] + ty * f, a[2] + tz * f).ry(Math.atan2(tx, tz)).rx(-Math.asin(clamp(ty / tl, -1, 1)));
    if (i % 2) m.rz(Math.PI / 2);
    m.s(1, 1, 1.55).torus(link * 0.3, r, 6, 4).restore();
  }
  return m;
}

// Stilisierte Flammenzunge (Drehkörper, Höhe 1, Radius ~0.22), Spitze oben
function pkFlame(m, seg = 8) { return m.lathe([[0, 0], [0.13, 0.04], [0.21, 0.16], [0.22, 0.3], [0.17, 0.5], [0.1, 0.72], [0.035, 0.9], [0, 1.0]], seg); }

// Vertexfarben (und optional Leuchten) ab Vertex 'from' nach Höhe verlaufen lassen (c0 unten → c1 oben)
function pkGradY(m, from, y0, y1, c0, c1, e0, e1) {
  const a = hexRGB(c0), b = hexRGB(c1);
  for (let i = from; i < m.count; i++) {
    const k = clamp((m.P[i * 3 + 1] - y0) / ((y1 - y0) || 1), 0, 1);
    m.C[i * 4] = lerp(a[0], b[0], k); m.C[i * 4 + 1] = lerp(a[1], b[1], k); m.C[i * 4 + 2] = lerp(a[2], b[2], k);
    if (e0 !== undefined) m.C[i * 4 + 3] = lerp(e0, e1, k);
  }
  return m;
}
// Vertexfarben ab 'from' radial (Abstand zur Y-Achse bzw. zu cx/cy in XY) verlaufen lassen
function pkGradR(m, from, r0, r1, c0, c1, e0, e1, plane = 'xz', cx = 0, cy = 0) {
  const a = hexRGB(c0), b = hexRGB(c1);
  for (let i = from; i < m.count; i++) {
    const x = m.P[i * 3], y = m.P[i * 3 + 1], z = m.P[i * 3 + 2];
    const d = plane === 'xy' ? Math.hypot(x - cx, y - cy) : Math.hypot(x - cx, z - cy);
    const k = clamp((d - r0) / ((r1 - r0) || 1), 0, 1);
    m.C[i * 4] = lerp(a[0], b[0], k); m.C[i * 4 + 1] = lerp(a[1], b[1], k); m.C[i * 4 + 2] = lerp(a[2], b[2], k);
    if (e0 !== undefined) m.C[i * 4 + 3] = lerp(e0, e1, k);
  }
  return m;
}

// Flaches Vieleck (Fächer) in der XY-Ebene, Normale +Z; Mittelpunkt c=[x,y], Randpunkte pts; Farben Mitte/Rand
function pkFan(m, c, pts, colC, colE, emC = 0, emE = 0) {
  const cc = hexRGB(colC), ce = hexRGB(colE), n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const s = m.em;
    m.em = emC; m.v(c[0], c[1], 0, 0, 0, 1, c[0], c[1], 1, cc);
    m.em = emE; m.v(a[0], a[1], 0, 0, 0, 1, a[0], a[1], 1, ce); m.v(b[0], b[1], 0, 0, 0, 1, b[0], b[1], 1, ce);
    m.em = s;
  }
  return m;
}

// Ein Grasbüschel aus Halmen (für Bodenstücke an Requisiten)
function pkTuft(m, x, y, z, n = 7, h = 0.25, seed = 1, col = '#5f9a3a') {
  const r = RNG(seed * 131 + 7);
  m.save().color(col, 0).mat(-1).wind(1);
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * 0.08; m.save().t(x + Math.cos(a) * d, y, z + Math.sin(a) * d).ry(r() * TAU); m.blade(0.05 + r() * 0.03, h * (0.6 + r() * 0.6), 0.04 + r() * 0.08); m.restore(); }
  m.restore();
  return m;
}

// Moosfleck (flache Halbkugel) – r Radius, sy Höhe
function pkMoss(m, x, y, z, r = 0.2, sy = 0.3, seed = 1, col = '#5d8f36') {
  m.save().color(col, 0).mat('moss').t(x, y, z).s(1, sy, 1).sphere(r, { seg: 7, rings: 3, hemi: true, noise: 0.35, seed }).restore();
  return m;
}

// Ranke (hängend, mit Wind) von p0 nach unten, mit kleinen Blättern
function pkVine(m, p0, len, seed = 1, col = '#4c8a34') {
  const r = RNG(seed * 71 + 3), pts = [];
  for (let i = 0; i <= 5; i++) { const k = i / 5; pts.push([p0[0] + Math.sin(k * 3 + seed) * 0.06, p0[1] - k * len, p0[2] + 0.02 + k * 0.05]); }
  m.save().color(col, 0).mat('bark');
  // Wind nimmt nach unten zu: zwei Abschnitte
  m.wind(0.15); m.tube(pts.slice(0, 3), 0.02, 4, { caps: false });
  m.wind(0.6); m.tube(pts.slice(2), (t) => 0.02 * (1 - t * 0.6), 4);
  m.color(col).mat('leaf').wind(0.8);
  for (let i = 1; i < pts.length; i++) { const p = pts[i]; m.save().t(p[0], p[1], p[2]).ry(r() * TAU).rx(0.3); m.card(0.1, 0.12, { bend: 0.03, windTop: 0.9 }); m.restore(); }
  m.restore();
  return m;
}
