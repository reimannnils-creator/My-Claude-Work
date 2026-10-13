// Requisiten-Paket: Leuchtfeuer, Portal, Käfig, Runensäule, Gedenkstein, rissige Wand.
// Alle Meshes mit Präfix 'props_'. Ursprung jeweils Boden-Mitte.

// ---------------- Leuchtfeuer (Checkpoint) ----------------
// Sockel mit Kohlebecken; Glut, Flammen und Runenring sind eigene Meshes (Leuchten/Tönung je Zustand).
const PK_SHRINE = { bowlY: 1.5, coalY: 1.5, flameY: 1.52 };
regMesh('props_feuer_sockel', (m) => {
  // Bodenplatten rundum
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + 0.2, r = 1.0 + (i % 2) * 0.14;
    pkC(m, ['#8f8a80', '#9a948a', '#837e76'][i % 3], 'stone');
    m.save().t(Math.cos(a) * r, 0.0, Math.sin(a) * r).ry(a).rock(0.3 + (i % 3) * 0.05, { seed: 20 + i, sy: 0.22, noise: 0.35 }).restore();
  }
  // achteckige Stufen
  pkC(m, '#99948a', 'cobble'); m.cyl(0.88, 0.84, 0.22, 8, { flat: true });
  pkC(m, '#aca699', 'stone'); m.save().t(0, 0.22, 0).cyl(0.66, 0.62, 0.2, 8, { flat: true }).restore();
  // Säule
  pkC(m, '#b4ad9f', 'stone');
  m.lathe([[0.42, 0.42], [0.43, 0.46], [0.36, 0.5], [0.28, 0.58], [0.235, 0.72], [0.22, 0.98], [0.25, 1.04], [0.31, 1.09], [0.31, 1.16], [0.17, 1.2]], 8);
  pkC(m, '#b8873a', 'gold'); m.save().t(0, 1.12, 0).torus(0.315, 0.028, 16, 4).restore();
  m.save().t(0, 0.47, 0).torus(0.425, 0.022, 16, 4).restore();
  // Kohlebecken
  pkC(m, '#6a563f', 'metal');
  m.lathe([[0.12, 1.18], [0.3, 1.22], [0.48, 1.32], [0.6, 1.46], [0.66, 1.56], [0.67, 1.6], [0.61, 1.6], [0.52, 1.52], [0.38, 1.47], [0.0, 1.46]], 12);
  pkC(m, '#d1a24a', 'gold'); m.save().t(0, 1.585, 0).torus(0.655, 0.03, 20, 4).restore();
  // geschwungene Klauen
  pkC(m, '#5d4b37', 'metal');
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + TAU / 8, c = Math.cos(a), s = Math.sin(a);
    m.tube([[c * 0.2, 0.9, s * 0.2], [c * 0.36, 0.98, s * 0.36], [c * 0.5, 1.16, s * 0.5], [c * 0.6, 1.4, s * 0.6], [c * 0.69, 1.6, s * 0.69], [c * 0.74, 1.7, s * 0.74]], (t) => 0.055 * (1 - t * 0.7), 6);
    pkC(m, '#d1a24a', 'gold'); m.save().t(c * 0.74, 1.7, s * 0.74).sphere(0.035, { seg: 6, rings: 4 }).restore(); pkC(m, '#5d4b37', 'metal');
  }
  // Kerzen auf der unteren Stufe
  for (const [a, h] of [[0.9, 0.2], [2.7, 0.15], [4.6, 0.24], [5.4, 0.13]]) {
    const x = Math.cos(a) * 0.75, z = Math.sin(a) * 0.75;
    pkC(m, '#f1e6c8', 'smooth'); m.save().t(x, 0.22, z).cyl(0.045, 0.042, h, 8).restore();
    m.save().t(x, 0.22 + h - 0.02, z).torus(0.042, 0.012, 8, 3).restore();
    pkC(m, '#2a2220', -1); m.save().t(x, 0.22 + h, z).box(0.008, 0.03, 0.008).restore();
  }
  // Moos und Gras
  pkMoss(m, 0.62, 0.22, 0.35, 0.2, 0.25, 3); pkMoss(m, -0.5, 0.42, -0.4, 0.16, 0.3, 4); pkMoss(m, -0.8, 0.0, 0.5, 0.25, 0.3, 5);
  pkTuft(m, 0.95, 0.0, -0.35, 7, 0.28, 2); pkTuft(m, -0.75, 0.0, -0.8, 6, 0.24, 3); pkTuft(m, -0.2, 0.0, 1.05, 8, 0.3, 4);
  m.shadeByHeight(0, 1.0, 0.25);
});
// Kerzenpositionen (für Flämmchen beim Zeichnen)
function pkShrineCandles() { return [[0.9, 0.2], [2.7, 0.15], [4.6, 0.24], [5.4, 0.13]].map(([a, h]) => [Math.cos(a) * 0.75, 0.22 + h + 0.03, Math.sin(a) * 0.75]); }
regMesh('props_feuer_kohle', (m) => {
  const r = RNG(77);
  pkC(m, '#ff7a2e', 'lava'); m.save().t(0, 1.475, 0).disc(0.5, 12).restore();
  for (let i = 0; i < 13; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 0.4, hot = i % 3 !== 0;
    pkC(m, hot ? '#ff8a3a' : '#3a302c', hot ? 'lava' : 'stone');
    m.save().t(Math.cos(a) * d, 1.5 + r() * 0.04, Math.sin(a) * d).rock(0.09 + r() * 0.06, { seed: 40 + i, sy: 0.7 }).restore();
  }
});
regMesh('props_feuer_flamme', (m) => { pkC(m, '#ffffff', -1, 1); pkFlame(m, 8); pkGradY(m, 0, 0, 1, '#ffffff', '#d8d8d8', 1.0, 0.85); });
regMesh('props_feuer_runen', (m) => {
  pkC(m, '#ffffff', -1, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * TAU;
    m.save().t(Math.cos(a) * 0.6, 0.32, Math.sin(a) * 0.6).ry(Math.PI / 2 - a); pkGlyph(m, 100 + i, 0.15, 0.13, 0.03); m.restore();
  }
  // Ring auf der oberen Stufe
  m.save().t(0, 0.425, 0).torus(0.5, 0.015, 24, 3).restore();
});
// Wiederverwendbar (z. B. Verteidigungs-Totem): Leuchtfeuer an Position zeichnen. lit 0..1, t Zeit
function drawBeaconModel(R, x, y, z, lit, t, sc = 1, yaw = 0) {
  const M = pkM(0); M4.identity(M); M4.translate(M, x, y, z); if (yaw) M4.rotateY(M, yaw); if (sc !== 1) M4.scale(M, sc, sc, sc);
  R.pushMesh('props_feuer_sockel', M);
  const fl = 0.75 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23.7) * 0.08;
  if (lit > 0.01) R.pushMesh('props_feuer_kohle', M, 1, 1, 1, lit * (0.7 + fl * 0.4));
  else R.pushMesh('props_feuer_kohle', M, 0.24, 0.21, 0.2, 0);
  const rk = lit, pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
  R.pushMesh('props_feuer_runen', M, lerp(0.35, 1, rk), lerp(0.55, 0.62, rk), lerp(1, 0.25, rk), lerp(0.25 + pulse * 0.35, 1.2, rk));
  if (lit > 0.01) {
    const F = pkM(1);
    const tongues = PK_FLAMES;
    for (let i = 0; i < tongues.length; i++) {
      const [dx, dz, s, r, g, b, e, ph] = tongues[i];
      const k = Math.sin(t * (9 + i * 1.7) + ph), k2 = Math.sin(t * (5.3 + i) + ph * 2);
      const h = s * lit * (1 + 0.16 * k + 0.06 * k2), w = s * lit * (1 - 0.07 * k) * 0.95;
      M4.copy(F, M); M4.translate(F, dx + k2 * 0.02, PK_SHRINE.flameY, dz); M4.rotateY(F, t * (0.6 + i * 0.3) + ph); M4.rotateZ(F, k2 * 0.08);
      M4.scale(F, w, h * 0.85, w);
      R.pushMesh('props_feuer_flamme', F, r, g, b, e);
    }
    // Kerzenflämmchen
    const C = pkShrineCandles();
    for (let i = 0; i < C.length; i++) {
      const c = C[i]; const k = Math.sin(t * 14 + i * 2) * 0.15;
      M4.copy(F, M); M4.translate(F, c[0], c[1] - 0.02, c[2]); M4.scale(F, 0.12 * lit, 0.14 * lit * (1 + k), 0.12 * lit);
      R.pushMesh('props_feuer_flamme', F, 1, 0.75, 0.3, 1.6);
    }
  }
}
// Flammenzungen: dx, dz, Größe, Farbe rgb, Leuchten, Phase
const PK_FLAMES = [
  [0, 0, 0.95, 1, 0.42, 0.1, 1.5, 0], [-0.13, 0.06, 0.66, 1, 0.62, 0.16, 1.7, 1.3], [0.14, -0.05, 0.72, 1, 0.34, 0.08, 1.5, 2.1],
  [0.03, 0.15, 0.48, 1, 0.86, 0.38, 2.0, 3.2], [-0.04, -0.14, 0.8, 0.95, 0.3, 0.07, 1.4, 4.4], [0.0, 0.03, 0.42, 1, 0.95, 0.7, 2.4, 5.1],
];
// Gemeinsame Rechenmatrizen (keine Allokation pro Bild)
function pkM(i) { const a = pkM.pool || (pkM.pool = []); while (a.length <= i) a.push(M4.create()); return a[i]; }

// ---------------- Portal ----------------
// Torbogen: Innenweite 2*1.15, Kämpfer bei y=2.0, Podest 0.22 hoch. Ebene XY, Durchgang entlang Z.
const PK_PORTAL = { a: 1.15, ys: 2.0, yd: 0.22, cy: 1.72, sy: 1.22 };
function pkPortalOutline(a, ys, yd, n = 14) {
  const pts = [[-a, yd], [a, yd], [a, (yd + ys) * 0.5]];
  for (let i = 0; i <= n; i++) { const th = i / n * Math.PI; pts.push([Math.cos(th) * a, ys + Math.sin(th) * a]); }
  pts.push([-a, (yd + ys) * 0.5]);
  return pts;
}
regMesh('props_portal_rahmen', (m) => {
  const a = 1.15, ys = 2.0, yd = 0.22, r = RNG(31);
  const tones = ['#a19b91', '#948f86', '#aaa59b', '#8d887f', '#9c968b'];
  // Podest und Stufen
  pkC(m, '#8a857d', 'cobble'); m.save().t(0, yd / 2, 0).box(3.9, yd, 1.7, { bevel: 0.05 }).restore();
  pkC(m, '#7f7a72', 'cobble'); for (const sz of [-1, 1]) m.save().t(0, 0.06, sz * 1.06).box(3.0, 0.12, 0.44, { bevel: 0.03 }).restore();
  // Pfeiler aus gestapelten Blöcken
  for (const sx of [-1, 1]) {
    const px = sx * 1.43;
    pkC(m, '#8e897f', 'stone'); m.save().t(px, yd + 0.14, 0).box(0.8, 0.28, 0.92, { bevel: 0.05 }).restore();
    let y = yd + 0.28;
    const hs = [0.46, 0.42, 0.46];
    for (let i = 0; i < 3; i++) {
      const h = hs[i], w = [0.6, 0.54, 0.62][i];
      pkC(m, tones[(i + (sx > 0 ? 2 : 0)) % tones.length], 'stone');
      m.save().t(px + (r() - 0.5) * 0.03, y + h / 2, 0).ry((r() - 0.5) * 0.06).box(w, h - 0.02, 0.74, { bevel: 0.045 }).restore();
      y += h;
    }
    pkC(m, '#a39d92', 'stone'); m.save().t(px, ys - 0.06, 0).box(0.78, 0.16, 0.9, { bevel: 0.04 }).restore();
  }
  // Bogensteine (Keilsteine) mit erhabenen Stirnflächen
  const N = 9, ri = a, g = 0.014;
  for (let i = 0; i < N; i++) {
    const key = i === (N >> 1), ro = key ? 1.86 : 1.65;
    const t0 = i / N * Math.PI + g, t1 = (i + 1) / N * Math.PI - g;
    const P = (rr, th) => [Math.cos(th) * rr, ys + Math.sin(th) * rr];
    const poly = [P(ri, t0), P(ro, t0), P(ro, t1), P(ri, t1)];
    pkC(m, key ? '#b3ada2' : tones[i % tones.length], 'stone');
    m.extrude(poly, key ? 0.84 : 0.72);
    // Stirnfläche (leicht eingerückt, hervorstehend)
    const ins = 0.04, dt = ins / ((ri + ro) / 2);
    const poly2 = [P(ri + ins, t0 + dt), P(ro - ins, t0 + dt), P(ro - ins, t1 - dt), P(ri + ins, t1 - dt)];
    pkC(m, key ? '#c2bcb0' : tones[(i + 2) % tones.length], 'stone');
    m.extrude(poly2, key ? 0.9 : 0.77);
  }
  // Schlussstein-Wappen
  pkC(m, '#c9a24a', 'gold');
  for (const sz of [-1, 1]) { m.save().t(0, ys + 1.5, sz * 0.46).rx(Math.PI / 2).torus(0.17, 0.035, 16, 4).restore(); m.save().t(0, ys + 1.5, sz * 0.455).rx(Math.PI / 2).cyl(0.06, 0.06, 0.02, 8).restore(); }
  // Moos, Ranken, Geröll
  pkMoss(m, -0.55, ys + 1.5, 0.05, 0.3, 0.3, 7); pkMoss(m, 0.95, ys + 1.15, -0.1, 0.26, 0.35, 8); pkMoss(m, -1.43, ys + 0.03, 0.2, 0.28, 0.3, 9);
  pkMoss(m, 1.5, yd + 0.27, 0.35, 0.22, 0.3, 10);
  pkVine(m, [Math.cos(2.55) * 1.66, ys + Math.sin(2.55) * 1.66, 0.36], 1.2, 2);
  pkVine(m, [Math.cos(0.45) * 1.66, ys + Math.sin(0.45) * 1.66, 0.36], 0.8, 5);
  pkVine(m, [Math.cos(1.2) * 1.62, ys + Math.sin(1.2) * 1.62, -0.36], 0.9, 6);
  for (const [x, z, s, sd] of [[-1.95, 0.6, 0.22, 3], [2.0, -0.5, 0.26, 4], [1.9, 0.75, 0.16, 5], [-2.05, -0.7, 0.2, 6]]) { pkC(m, '#8a857c', 'stone'); m.save().t(x, 0.05, z).rock(s, { seed: sd }).restore(); }
  pkTuft(m, -1.9, 0.0, 0.2, 8, 0.3, 11); pkTuft(m, 2.0, 0.0, 0.1, 7, 0.28, 12); pkTuft(m, 1.2, 0.0, -0.95, 6, 0.25, 13);
  m.jitter(0.035, 5);
  m.shadeByHeight(0, 1.2, 0.22);
});
regMesh('props_portal_runen', (m) => {
  const a = 1.15, ys = 2.0, yd = 0.22;
  pkC(m, '#ffffff', -1, 1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [y, sd] of [[0.82, 1], [1.38, 2]]) {
    m.save().t(sx * 1.43, y, sz * 0.385); if (sz < 0) m.ry(Math.PI); pkGlyph(m, sd * 7 + (sx > 0 ? 3 : 0) + (sz > 0 ? 11 : 0), 0.22, 0.28, 0.025); m.restore();
  }
  for (const i of [1, 3, 5, 7]) for (const sz of [-1, 1]) {
    const th = (i + 0.5) / 9 * Math.PI;
    m.save().t(Math.cos(th) * 1.4, ys + Math.sin(th) * 1.4, sz * 0.392).rz(th - Math.PI / 2); pkGlyph(m, 40 + i * 3 + (sz > 0 ? 1 : 0), 0.17, 0.22, 0.02); m.restore();
  }
  // leuchtende Kante innen am Bogen (vorne und hinten)
  for (const sz of [-1, 1]) {
    const pts = [[-a + 0.02, yd + 0.02, sz * 0.385]];
    for (let i = 0; i <= 16; i++) { const th = Math.PI - i / 16 * Math.PI; pts.push([Math.cos(th) * (a - 0.02), ys + Math.sin(th) * (a - 0.02), sz * 0.385]); }
    pts.push([a - 0.02, yd + 0.02, sz * 0.385]);
    m.tube(pts, 0.022, 4);
  }
});
regMesh('props_portal_kristall', (m) => {
  pkC(m, '#ffffff', 'crystal', 1);
  m.cyl(0.17, 0.0001, 0.3, 6, { flat: true, caps: false });
  m.save().s(1, -1, 1).cyl(0.17, 0.0001, 0.2, 6, { flat: true, caps: false }).restore();
});
regMesh('props_portal_flaeche', (m) => {
  pkC(m, '#ffffff', -1, 1);
  pkFan(m, [0, 1.55], pkPortalOutline(1.19, 2.0, 0.22, 18), '#ffffff', '#6a6a6a', 1.25, 0.7);
});
regMesh('props_portal_wirbel', (m) => {
  // Spiralarme in der XY-Ebene (Radius ~1), Farbverlauf hell innen
  const arms = 5, N = 16;
  for (let k = 0; k < arms; k++) {
    const th0 = k / arms * TAU;
    for (let j = 0; j < N; j++) {
      const q = (j0) => { const f = j0 / N, rr = 0.05 + f * 1.0, th = th0 + f * 2.7, w = 0.03 + Math.sin(f * Math.PI) * 0.14; const cx = Math.cos(th) * rr, cy = Math.sin(th) * rr, nx = -Math.sin(th + 0.5), ny = Math.cos(th + 0.5); return [[cx - nx * w, cy - ny * w], [cx + nx * w, cy + ny * w], f]; };
      const A = q(j), B = q(j + 1);
      const col = (f) => { const v = 1 - f * 0.45; return [v, v, v]; };
      const ca = col(A[2]), cb = col(B[2]);
      m.em = 1.2 - A[2] * 0.5; m.v(A[0][0], A[0][1], 0, 0, 0, 1, 0, 0, 1, ca); m.v(A[1][0], A[1][1], 0, 0, 0, 1, 1, 0, 1, ca);
      m.em = 1.2 - B[2] * 0.5; m.v(B[1][0], B[1][1], 0, 0, 0, 1, 1, 1, 1, cb);
      m.em = 1.2 - A[2] * 0.5; m.v(A[0][0], A[0][1], 0, 0, 0, 1, 0, 0, 1, ca);
      m.em = 1.2 - B[2] * 0.5; m.v(B[1][0], B[1][1], 0, 0, 0, 1, 1, 1, 1, cb); m.v(B[0][0], B[0][1], 0, 0, 0, 1, 0, 1, 1, cb);
    }
  }
  m.em = 0;
});
regMesh('props_portal_siegel', (m) => {
  pkC(m, '#ffffff', -1, 1);
  m.save().rx(Math.PI / 2).torus(0.95, 0.035, 36, 4).restore();
  m.save().rx(Math.PI / 2).torus(0.62, 0.025, 28, 4).restore();
  for (let i = 0; i < 8; i++) { const th = i / 8 * TAU; m.save().t(Math.cos(th) * 0.79, Math.sin(th) * 0.79, 0).rz(th - Math.PI / 2); pkGlyph(m, 70 + i, 0.14, 0.18, 0.06); m.restore(); }
  for (let i = 0; i < 3; i++) m.save().rz(i / 3 * Math.PI).box(1.2, 0.035, 0.05).restore();
  m.save().rx(Math.PI / 2).torus(0.16, 0.03, 14, 4).restore();
});
