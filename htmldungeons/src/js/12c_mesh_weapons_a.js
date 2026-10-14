// Waffenmodelle, Teil A (Nahkampf): schwert axt hammer dolche speer sense stab klauen keule faust – je vier Varianten (0..3).
// Baufunktionen WPN.B[art] = (m, P, v, A): Griff am Ursprung, Klinge/Kopf entlang +Z, Schneidenebene XZ. Palette P siehe wpnPal().
// Anker für Schmuck einzigartiger Waffen: A.focus {p, dir, r}, A.wrap {z0, z1, r}, A.gems, A.runes, A.tips.

// ---------- kleine Helfer ----------
// Spitzenverlauf: 1 bis s, danach linear auf 0
const wmTip = (t, s = 0.8, k = 0) => (t < s ? 1 : Math.max(k, 1 - (t - s) / (1 - s)));
// Quader mit Fase an Position p (zentriert)
function wmBox(m, p, s, col, mat = 'metal', o = {}) {
  m.save().t(p[0], p[1], p[2]);
  if (o.ry) m.ry(o.ry); if (o.rz) m.rz(o.rz); if (o.rx) m.rx(o.rx);
  m.color(col).mat(mat).emissive(o.em || 0);
  m.box(s[0], s[1], s[2], { bevel: o.bevel ?? Math.min(s[0], s[1], s[2]) * 0.32 });
  m.restore();
}
// Kugel/Knauf
function wmBall(m, p, r, col, mat = 'metal', o = {}) { m.save().color(col).mat(mat).emissive(o.em || 0); wSph(m, p, r, { seg: o.seg || 8, rings: o.rings || 5, s: o.s }); m.restore(); }
// Zylinder entlang Z mit Farbe/Material
function wmCyl(m, z0, z1, r0, r1, col, mat = 'metal', seg = 8, em = 0) { m.save().color(col).mat(mat).emissive(em); zCyl(m, z0, z1, r0, r1, seg); m.restore(); }
// Zierring um die Z-Achse
function wmRing(m, z, R, r, col, mat = 'metal', seg = 12, em = 0) { m.save().color(col).mat(mat).emissive(em); zRing(m, z, R, r, seg, 5); m.restore(); }
// Drehkörper entlang Z (Profil [[r, dz]..])
function wmLathe(m, z0, prof, col, mat = 'metal', seg = 8, em = 0) { m.save().color(col).mat(mat).emissive(em); zLathe(m, z0, prof, seg); m.restore(); }
// Gebogene Röhre durch Punkte
function wmTube(m, pts, r, col, mat = 'metal', em = 0, seg = 5) { wTube(m, pts, r, seg, col, mat, { em }); }
// Parabel-/Kreisbogenpunkte
function wmArc(cx, cz, R, a0, a1, n) { const a = []; for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; a.push([cx + Math.sin(t) * R, cz + Math.cos(t) * R]); } return a; }
// Spiegelt einen halben Umriss (x >= 0, von oben nach unten) zu einem geschlossenen Umriss
function wmMirror(half) { const out = half.slice(); for (let i = half.length - 1; i >= 0; i--) if (half[i][0] > 0.0001) out.push([-half[i][0], half[i][1]]); return out; }
// Schwerer Klingenstreifen mit Runen (Fläche +Y)
function wmRunes(m, P, z0, z1, y, s = 0.05, x = 0) { wRunes(m, [x, y, z0], [x, y, z1], [0, 1, 0], s, P.runeCol || wcLift(P.glowGiven ? P.glow : P.acc, 0.4), P.runeEm || 1.3, P.h % 977 + 3); }
// Fokus/Anker setzen
function wmFocus(A, p, dir, r) { A.focus = { p, dir, r }; }
// Fassung mit Edelstein (Standardfarbe aus P)
function wmGem(m, P, p, r, axis = 'y', em) { wGem(m, p, r, r * 0.9, P.gem, em ?? P.gemEm + 0.3, { axis, seg: 6 }); }
// Schneidenfarben
const wmE = (P) => ({ col: P.metal, edge: P.edge, spine: P.dark });

// =====================================================================================
// SCHWERT: 0 Kurzschwert, 1 Breitschwert, 2 Säbel, 3 Edelklinge
// =====================================================================================
WPN.B.schwert = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat;
  const E = wmE(P);
  if (v === 0) {
    wGrip(m, -0.13, 0.1, 0.027, P.wrap, 'leather', 5);
    wmBall(m, [0, 0, -0.15], 0.042, P.acc, gm);
    wmBox(m, [0, 0, 0.115], [0.3, 0.05, 0.05], P.acc, gm, { bevel: 0.016 });
    wmBall(m, [0.15, 0, 0.115], 0.027, P.acc, gm); wmBall(m, [-0.15, 0, 0.115], 0.027, P.acc, gm);
    m.mat('metal'); wBlade(m, Object.assign({ z0: 0.135, len: 0.76, w: (t) => 0.1 * (1 - 0.18 * t) * wmTip(t, 0.8), th: () => 0.032, sec: 'fuller', fuller: [0.04, 0.72], n: 8, em: P.em, edgeEm: P.em }, E));
    wmFocus(A, [0, 0, 0.55], [0, 0, 1], 0.12);
  } else if (v === 1) {
    wGrip(m, -0.2, 0.1, 0.03, P.leather, 'leather', 6);
    wmLathe(m, -0.25, [[0.05, 0], [0.056, 0.03], [0.05, 0.06], [0.0001, 0.065]], P.acc, gm, 10);
    wmCyl(m, 0.1, 0.13, 0.036, 0.036, P.dark, 'metal', 8);
    wmTube(m, [[-0.22, 0, 0.1], [-0.11, 0, 0.14], [0, 0, 0.15], [0.11, 0, 0.14], [0.22, 0, 0.1]], 0.016, P.acc, gm);
    wmBall(m, [0.23, 0, 0.095], 0.03, P.acc, gm); wmBall(m, [-0.23, 0, 0.095], 0.03, P.acc, gm);
    wmBox(m, [0, 0, 0.17], [0.07, 0.045, 0.06], P.dark, 'metal', { bevel: 0.015 });
    m.mat('metal'); wBlade(m, Object.assign({ z0: 0.18, len: 0.88, w: (t) => 0.158 * (1 - 0.28 * t) * wmTip(t, 0.84), th: () => 0.04, sec: 'fuller', fuller: [0.02, 0.8], n: 9, em: P.em, edgeEm: P.em, gCol: P.dark }, E));
    wmFocus(A, [0, 0, 0.62], [0, 0, 1], 0.14);
    A.gems.push({ p: [0, 0, 0.17], r: 0.03, axis: 'y' });
  } else if (v === 2) {
    wGrip(m, -0.13, 0.1, 0.026, P.wrap, 'leather', 5);
    wmBall(m, [0, 0, -0.15], 0.04, P.acc, gm);
    wmTube(m, [[-0.13, 0, 0.115], [0, 0, 0.13], [0.13, 0, 0.115]], 0.014, P.acc, gm);
    wmTube(m, [[0.13, 0, 0.115], [0.145, 0, 0.0], [0.11, 0, -0.1], [0.03, 0, -0.14]], 0.011, P.acc, gm);
    wmTube(m, [[-0.02, 0, -0.14], [-0.03, -0.02, -0.22], [-0.01, -0.03, -0.3]], 0.009, P.leather, 'rope', 0.0);
    m.mat('metal'); wBlade(m, Object.assign({ z0: 0.13, len: 0.84, w: (t) => 0.115 * (1 - 0.35 * t) * wmTip(t, 0.88), th: (t) => 0.03 * (1 - 0.4 * t), sec: 'single', bend: (t) => -0.19 * t * t, n: 12, em: P.em, edgeEm: P.em }, E));
    wmFocus(A, [-0.06, 0, 0.55], [0, 0, 1], 0.1);
  } else {
    wGrip(m, -0.18, 0.1, 0.027, P.wrap, 'leather', 6);
    wmLathe(m, -0.24, [[0.001, 0], [0.04, 0.02], [0.048, 0.05], [0.03, 0.08], [0.001, 0.09]], P.acc, gm, 8);
    const half = [[0, 0.2], [0.06, 0.14], [0.17, 0.21], [0.28, 0.2], [0.21, 0.12], [0.13, 0.085], [0.05, 0.07]];
    const poly = wmMirror(half);
    m.save().color(P.acc).mat(gm).emissive(0.05);
    wSlab(m, poly, [0, 0.12], { th: 0.045, edge: 0.016, bev: 0.025, col: P.acc, edgeCol: wcLift(P.acc, 0.2), em: 0.05 });
    m.restore();
    wGem(m, [0, 0.03, 0.125], 0.034, 0.03, P.gem, P.gemEm + 0.4, { axis: 'y', seg: 6 });
    wGem(m, [0, -0.03, 0.125], 0.034, 0.03, P.gem, P.gemEm + 0.4, { axis: '-y', seg: 6 });
    m.mat('metal'); wBlade(m, Object.assign({ z0: 0.2, len: 0.92, w: (t) => 0.105 * (1 - 0.25 * t) * wmTip(t, 0.86), th: () => 0.036, sec: 'dia', n: 8, em: P.em, edgeEm: P.em + 0.1 }, E));
    wmRunes(m, P, 0.34, 0.92, 0.02, 0.045);
    wmFocus(A, [0, 0, 0.7], [0, 0, 1], 0.14);
    A.wrap = { z0: -0.16, z1: 0.08, r: 0.028 };
  }
};

// =====================================================================================
// AXT: 0 Handbeil, 1 Streitaxt (zwei Schneiden), 2 Bartaxt, 3 Mondaxt
// =====================================================================================
WPN.B.axt = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat, len = [0.98, 1.12, 1.05, 1.15][v];
  // Schaft
  m.save().color(P.wood).mat('wood'); zCyl(m, -0.14, len, 0.03, 0.026, 8); m.restore();
  wGrip(m, -0.12, 0.32, 0.034, P.wrap, 'leather', 7);
  wmBall(m, [0, 0, -0.15], 0.042, P.dark, 'metal');
  // Schaftbeschläge
  wmCyl(m, len - 0.34, len - 0.2, 0.034, 0.034, P.iron, 'metal', 8);
  const hz = len - 0.27; // Kopfhöhe (Mitte)
  const head = (pts, c, edgeIdx, th = 0.058) => {
    m.save().color(P.metal).mat('metal').emissive(0);
    wSlab(m, pts, c, { th, edge: (i) => (edgeIdx.includes(i) ? 0.008 : th * 0.85), bev: (i) => (edgeIdx.includes(i) ? 0.012 : 0.026), col: P.metal, edgeCol: (i) => (edgeIdx.includes(i) ? P.edge : P.metal), em: P.em, edgeEm: (i) => (edgeIdx.includes(i) ? P.em : P.em) });
    m.restore();
  };
  if (v === 0) {
    const pts = [[0.04, hz + 0.14], [0.12, hz + 0.2], [0.26, hz + 0.27], [0.36, hz + 0.3], [0.38, hz + 0.0], [0.36, hz - 0.3], [0.26, hz - 0.25], [0.12, hz - 0.17], [0.04, hz - 0.12], [-0.06, hz - 0.06], [-0.1, hz + 0.0], [-0.06, hz + 0.08]];
    head(pts, [0.12, hz], [3, 4, 5]);
    wmCyl(m, hz - 0.12, hz + 0.12, 0.05, 0.05, P.iron, 'metal', 8);
    wmBox(m, [0.06, 0.036, hz + 0.18], [0.06, 0.012, 0.02], P.edge, 'metal', { bevel: 0.004 });
    wmFocus(A, [0.26, 0, hz], [1, 0, 0], 0.1);
  } else if (v === 1) {
    const R = [[0.04, hz + 0.13], [0.14, hz + 0.19], [0.28, hz + 0.33], [0.4, hz + 0.37], [0.43, hz + 0.0], [0.4, hz - 0.37], [0.28, hz - 0.33], [0.14, hz - 0.19], [0.04, hz - 0.13]];
    const pts = R.concat(R.slice().reverse().filter((p) => p[0] > 0.05).map((p) => [-p[0], p[1]])); // gespiegelt
    head(pts, [0, hz], [3, 4, 5, pts.length - 5, pts.length - 4, pts.length - 3], 0.06);
    wmCyl(m, hz - 0.14, hz + 0.14, 0.055, 0.055, P.iron, 'metal', 8);
    wmBall(m, [0, 0, hz + 0.0], 0.06, P.acc, gm);
    wSpike(m, [0, 0, len - 0.03], [0, 0, 1], 0.22, 0.026, P.metal, { seg: 6 });
    wmFocus(A, [0.28, 0, hz], [1, 0, 0], 0.12);
  } else if (v === 2) {
    // Bartaxt: Schneide zieht sich tief nach unten
    const pts = [[0.04, hz + 0.2], [0.18, hz + 0.24], [0.33, hz + 0.3], [0.37, hz + 0.08], [0.33, hz - 0.2], [0.26, hz - 0.46], [0.16, hz - 0.4], [0.1, hz - 0.28], [0.03, hz - 0.2], [-0.05, hz - 0.04], [-0.06, hz + 0.08]];
    head(pts, [0.12, hz - 0.02], [2, 3, 4, 5], 0.055);
    wmCyl(m, hz - 0.2, hz + 0.2, 0.046, 0.046, P.iron, 'metal', 8);
    for (let i = 0; i < 3; i++) wmBall(m, [0.12 + i * 0.07, 0.034, hz + 0.05 - i * 0.07], 0.016, P.acc, gm);
    wSpike(m, [-0.04, 0, hz + 0.02], [-1, 0.05, 0.2], 0.16, 0.022, P.dark, { seg: 5 });
    wmFocus(A, [0.24, 0, hz], [1, 0, 0], 0.1);
  } else {
    // Mondaxt: zwei Sicheln mit Edelstein
    const mk = (sg) => {
      const inner = [], outer = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8, a = (-1.05 + 2.1 * t); const x0 = 0.04 + 0.0, rr = 0.34; inner.push([sg * (0.06 + Math.cos(a) * rr * 0.9), hz + Math.sin(a) * rr]); outer.push([sg * (0.06 + Math.cos(a) * rr * 0.9 + (0.17 + 0.08 * Math.cos(a * 1.4)) * Math.cos(a) * 1.0), hz + Math.sin(a) * rr * 1.18]); }
      m.save().color(P.metal).mat('metal').emissive(0);
      wCrescent(m, inner, outer, { th: 0.05, edge: 0.008, f: 0.5, col: P.metal, spine: P.dark, edgeCol: P.edge, em: P.em, edgeEm: P.em + 0.1 });
      m.restore();
    };
    mk(1); mk(-1);
    wmCyl(m, hz - 0.1, hz + 0.1, 0.05, 0.05, P.acc, gm, 8);
    wGem(m, [0, 0.04, hz], 0.05, 0.04, P.gem, P.gemEm + 0.5, { axis: 'y' }); wGem(m, [0, -0.04, hz], 0.05, 0.04, P.gem, P.gemEm + 0.5, { axis: '-y' });
    wSpike(m, [0, 0, len - 0.03], [0, 0, 1], 0.24, 0.024, P.acc, { mat: gm, seg: 6 });
    wmRunes(m, P, 0.4, 0.8, 0.0, 0.0001);
    wmFocus(A, [0, 0, hz], [0, 1, 0], 0.16);
  }
  A.wrap = A.wrap || { z0: 0.35, z1: len - 0.4, r: 0.03 };
};

// =====================================================================================
// HAMMER: 0 Schmiedehammer, 1 Kriegshammer (Spitze), 2 Steinbrecher, 3 Donnerhammer
// =====================================================================================
WPN.B.hammer = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat, len = [1.02, 1.1, 1.15, 1.18][v];
  m.save().color(P.wood).mat('wood'); zCyl(m, -0.14, len, 0.034, 0.03, 8); m.restore();
  wGrip(m, -0.12, 0.38, 0.038, P.wrap, 'leather', 7);
  wmBall(m, [0, 0, -0.15], 0.05, P.dark, 'metal');
  const hz = len - 0.12;
  if (v === 0) {
    wmBox(m, [0, 0, hz], [0.44, 0.22, 0.24], P.metal, 'metal', { bevel: 0.035, em: P.em });
    wmBox(m, [0.235, 0, hz], [0.04, 0.25, 0.27], P.dark, 'metal', { bevel: 0.012 }); wmBox(m, [-0.235, 0, hz], [0.04, 0.25, 0.27], P.dark, 'metal', { bevel: 0.012 });
    wmBox(m, [0, 0, hz], [0.14, 0.26, 0.28], P.iron, 'metal', { bevel: 0.025 });
    wmBox(m, [0, 0.12, hz], [0.2, 0.02, 0.08], P.acc, gm, { bevel: 0.006 });
    wmCyl(m, hz - 0.2, hz - 0.12, 0.04, 0.04, P.iron, 'metal');
  } else if (v === 1) {
    wmBox(m, [0.1, 0, hz], [0.36, 0.2, 0.22], P.metal, 'metal', { bevel: 0.03, em: P.em });
    wmBox(m, [0.3, 0, hz], [0.04, 0.23, 0.25], P.dark, 'metal', { bevel: 0.01 });
    wSpike(m, [-0.08, 0, hz], [-1, 0, 0], 0.34, 0.06, P.metal, { seg: 4 });
    wmBox(m, [0, 0, hz], [0.14, 0.24, 0.26], P.iron, 'metal', { bevel: 0.025 });
    wSpike(m, [0, 0, len + 0.1], [0, 0, 1], 0.2, 0.034, P.metal, { seg: 4 });
    wmBall(m, [0, 0, len], 0.05, P.acc, gm);
    for (let i = 0; i < 4; i++) wmBall(m, [0.22, 0.12 * (i % 2 ? 1 : -1) * 0.9, hz + (i < 2 ? 0.07 : -0.07)], 0.018, P.acc, gm);
  } else if (v === 2) {
    m.save().color(P.metal).mat('stone').emissive(0).t(0, 0, hz);
    m.box(0.58, 0.34, 0.34, { bevel: 0.05 });
    m.restore();
    m.save().t(0, 0, hz).color(P.metal).mat('stone'); m.rock(0.2, { seg: 6, rings: 4, noise: 0.35, seed: 4, sy: 0.9 }); m.restore();
    wmBox(m, [0.22, 0, hz], [0.045, 0.37, 0.37], P.iron, 'metal', { bevel: 0.012 }); wmBox(m, [-0.22, 0, hz], [0.045, 0.37, 0.37], P.iron, 'metal', { bevel: 0.012 });
    wmBox(m, [0, 0, hz], [0.14, 0.38, 0.38], P.iron, 'metal', { bevel: 0.02 });
    for (const s of [-1, 1]) { wmBall(m, [s * 0.31, 0, hz + 0.08], 0.03, P.acc, 'metal'); wmBall(m, [s * 0.31, 0, hz - 0.08], 0.03, P.acc, 'metal'); }
    wmRing(m, 0.5, 0.036, 0.012, P.iron, 'metal');
  } else {
    // Donnerhammer: Trommelkopf mit Ringen, Leuchtkern
    m.save().t(0.25, 0, hz).rz(Math.PI / 2).color(P.metal).mat('metal').emissive(0); m.cyl(0.15, 0.15, 0.5, 10, {}); m.restore();
    for (const s of [-1, 1]) { m.save().t(s * 0.25, 0, hz).rz(-s * Math.PI / 2).color(P.dark).mat('metal'); m.cyl(0.18, 0.15, 0.07, 10, {}); m.restore(); wGem(m, [s * 0.335, 0, hz], 0.075, 0.06, P.gem, P.gemEm + 0.7, { axis: s > 0 ? 'x' : '-x' }); }
    for (const dx of [-0.1, 0.1]) { wmRingX(m, dx, hz, 0.165, 0.016, P.acc, gm); }
    wmCyl(m, hz - 0.28, hz - 0.16, 0.05, 0.04, P.iron, 'metal');
    wmFocus(A, [0, 0, hz], [0, 1, 0], 0.2);
    A.gems.length = 0; A.gems.push({ p: [0, 0.16, hz], r: 0.04, axis: 'y' });
    for (let i = 0; i < 3; i++) wmBox(m, [0, 0.15, hz + (i - 1) * 0.09], [0.4, 0.012, 0.03], P.glow, 'glow', { em: 1.4, bevel: 0.004 });
  }
  A.wrap = { z0: 0.4, z1: len - 0.4, r: 0.034 };
};
// Ring um die X-Achse (Hammerkopf)
function wmRingX(m, x, z, R, r, col, mat, em = 0) { m.save().t(x, 0, z).rz(Math.PI / 2).color(col).mat(mat).emissive(em); m.torus(R, r, 12, 5); m.restore(); }

// =====================================================================================
// DOLCHE: 0 Zwillingsklinge, 1 Krummdolch, 2 Stilett, 3 Kristalldolch
// =====================================================================================
WPN.B.dolche = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat, E = wmE(P);
  wGrip(m, -0.09, 0.07, 0.022, P.wrap, 'leather', 4, 6);
  if (v === 0) {
    wmBall(m, [0, 0, -0.105], 0.033, P.acc, gm);
    wmBox(m, [0, 0, 0.085], [0.17, 0.04, 0.035], P.acc, gm, { bevel: 0.012 });
    m.mat('metal'); wBlade(m, Object.assign({ z0: 0.1, len: 0.42, w: (t) => 0.066 * (1 - 0.3 * t) * wmTip(t, 0.7), th: () => 0.024, sec: 'fuller', fuller: [0.05, 0.6], n: 6, em: P.em, edgeEm: P.em }, E));
  } else if (v === 1) {
    wmBall(m, [0, 0, -0.105], 0.03, P.acc, gm);
    wmTube(m, [[-0.07, 0, 0.07], [0, 0, 0.09], [0.07, 0, 0.07]], 0.012, P.acc, gm);
    m.mat('metal'); wBlade(m, Object.assign({ z0: 0.09, len: 0.46, w: (t) => 0.075 * (1 - 0.4 * t) * wmTip(t, 0.82), th: () => 0.024, sec: 'single', bend: (t) => -0.12 * t * t * t - 0.04 * t, n: 9, em: P.em, edgeEm: P.em }, E));
  } else if (v === 2) {
    wmBall(m, [0, 0, -0.1], 0.03, P.dark, 'metal');
    wmRing(m, 0.075, 0.05, 0.01, P.acc, gm, 10);
    wmBox(m, [0, 0, 0.08], [0.1, 0.03, 0.026], P.dark, 'metal', { bevel: 0.01 });
    m.mat('metal'); wBlade(m, Object.assign({ z0: 0.09, len: 0.5, w: (t) => 0.036 * (1 - 0.6 * t) * wmTip(t, 0.9), th: () => 0.03, sec: 'dia', n: 6, em: P.em, edgeEm: P.em }, E));
  } else {
    wmBall(m, [0, 0, -0.105], 0.03, P.acc, gm);
    for (const s of [-1, 1]) wLeaf(m, [s * 0.025, 0, 0.07], [s * 0.9, 0, 0.45], 0.1, wcMix(P.acc, [0.4, 0.8, 0.5], 0.4), 0.2);
    wmBox(m, [0, 0, 0.082], [0.05, 0.04, 0.035], P.acc, gm, { bevel: 0.01 });
    m.save().color(P.glow).mat('crystal').emissive(P.glowEm * 0.8); m.t(0, 0, 0.1).rx(Math.PI / 2); m.crystal(0.04, 0.46, { seg: 4 }); m.restore();
    wmFocus(A, [0, 0, 0.3], [0, 0, 1], 0.09);
  }
  if (v < 3) wmFocus(A, [0, 0, 0.3], [0, 0, 1], 0.09);
};

// =====================================================================================
// SPEER: 0 Jagdspeer, 1 Flügelspeer, 2 Dreizack, 3 Glefe
// =====================================================================================
WPN.B.speer = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat, E = wmE(P);
  const top = v === 3 ? 1.6 : 1.5;
  m.save().color(P.wood).mat('wood'); zCyl(m, -0.45, top, 0.026, 0.022, 7); m.restore();
  wGrip(m, 0.0, 0.34, 0.03, P.wrap, 'leather', 6);
  wmLathe(m, -0.5, [[0.0001, 0], [0.03, 0.02], [0.034, 0.06], [0.026, 0.1]], P.iron, 'metal', 6);
  if (v === 0) {
    wmCyl(m, top - 0.1, top + 0.04, 0.032, 0.026, P.iron, 'metal', 8);
    wmRing(m, top - 0.14, 0.032, 0.01, P.acc, gm);
    m.mat('metal'); wBlade(m, Object.assign({ z0: top + 0.02, len: 0.36, w: (t) => 0.1 * Math.sin(Math.min(1, t * 1.15 + 0.15) * Math.PI * 0.62 + 0.2) * (1 - t * 0.2) * wmTip(t, 0.9), th: () => 0.03, sec: 'fuller', fuller: [0.05, 0.6], n: 8, em: P.em, edgeEm: P.em }, E));
    // Quaste
    for (let i = 0; i < 3; i++) wmTube(m, [[0, 0, top - 0.16], [(i - 1) * 0.04, -0.03, top - 0.25], [(i - 1) * 0.06, -0.05, top - 0.34]], 0.008, P.acc, 'cloth', 0, 4);
  } else if (v === 1) {
    wmCyl(m, top - 0.12, top + 0.02, 0.034, 0.028, P.iron, 'metal', 8);
    m.mat('metal'); wBlade(m, Object.assign({ z0: top + 0.0, len: 0.42, w: (t) => 0.07 * (1 - 0.3 * t) * wmTip(t, 0.86), th: () => 0.03, sec: 'dia', n: 7, em: P.em, edgeEm: P.em }, E));
    for (const s of [-1, 1]) {
      const inner = [], outer = [];
      for (let i = 0; i <= 5; i++) { const t = i / 5; inner.push([s * 0.03, top + 0.02 + t * 0.22]); outer.push([s * (0.03 + 0.12 * Math.sin(t * 2.4) * (1 - t * 0.5) + 0.005), top + 0.0 + t * 0.2 - 0.06 * Math.sin(t * 3)]); }
      m.save().color(P.metal).mat('metal'); wCrescent(m, inner, outer, { th: 0.026, edge: 0.006, f: 0.45, col: P.metal, spine: P.dark, edgeCol: P.edge, em: P.em }); m.restore();
    }
    for (const s of [-1, 1]) wmTube(m, [[s * 0.03, 0, top - 0.04], [s * 0.1, 0, top - 0.12], [s * 0.12, 0, top - 0.2]], 0.01, P.acc, gm);
  } else if (v === 2) {
    wmCyl(m, top - 0.14, top + 0.02, 0.034, 0.03, P.iron, 'metal', 8);
    wmRing(m, top - 0.1, 0.034, 0.01, P.acc, gm);
    const prong = (x, len, lean) => { m.mat('metal'); wBlade(m, Object.assign({ z0: top, len, w: (t) => 0.044 * (1 - 0.4 * t) * wmTip(t, 0.8), th: () => 0.026, sec: 'dia', bend: (t) => x * (1 - 0.25 * t) + lean * t * t, n: 6, em: P.em, edgeEm: P.em }, E)); };
    prong(0, 0.5, 0); prong(0.11, 0.38, 0.0); prong(-0.11, 0.38, 0.0);
    wmTube(m, [[-0.11, 0, top + 0.0], [-0.06, 0, top + 0.07], [0, 0, top + 0.09], [0.06, 0, top + 0.07], [0.11, 0, top + 0.0]], 0.015, P.metal, 'metal');
    for (const s of [-1, 1]) wSpike(m, [s * 0.11, 0, top + 0.28], [s * 0.7, 0, -0.5], 0.08, 0.012, P.edge, { seg: 4 });
  } else {
    wmCyl(m, top - 0.12, top + 0.04, 0.034, 0.03, P.acc, gm, 8);
    wmRing(m, top - 0.16, 0.034, 0.01, P.iron, 'metal');
    const inner = [], outer = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; inner.push([-0.02 - 0.03 * t * t + 0.0, top + t * 0.62]); outer.push([-0.02 + (0.12 * Math.sin(Math.PI * t * 0.95 + 0.12)) * (1 - 0.1 * t) * wmTip(t, 0.7, 0.05), top + t * 0.62 - 0.0]); }
    // Glefe: gebogener Rücken links, breite Schneide rechts
    for (let i = 0; i <= 10; i++) { const t = i / 10; inner[i] = [-0.04 * Math.sin(t * 1.6), top + 0.02 + t * 0.6]; outer[i] = [0.13 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (1 - 0.15 * t) + 0.0, top + 0.02 + t * 0.6 + 0.0]; }
    m.save().color(P.metal).mat('metal'); wCrescent(m, inner, outer, { th: 0.034, edge: 0.007, f: 0.6, col: P.metal, spine: P.dark, edgeCol: P.edge, em: P.em, edgeEm: P.em + 0.1 }); m.restore();
    wGem(m, [0, 0.03, top + 0.1], 0.03, 0.03, P.gem, P.gemEm + 0.5, { axis: 'y' }); wGem(m, [0, -0.03, top + 0.1], 0.03, 0.03, P.gem, P.gemEm + 0.5, { axis: '-y' });
    wSpike(m, [-0.01, 0, top + 0.6], [0, 0, 1], 0.1, 0.014, P.edge, { seg: 4 });
    wmTube(m, [[0.02, 0, top - 0.05], [0.09, 0, top - 0.14], [0.06, 0, top - 0.26]], 0.008, P.acc, 'cloth', 0, 4);
    wmRunes(m, P, top + 0.15, top + 0.5, 0.02, 0.04, 0.03);
  }
  wmFocus(A, [0, 0, top + 0.25], [0, 0, 1], 0.12);
  A.wrap = { z0: 0.38, z1: top - 0.4, r: 0.028 };
};

// =====================================================================================
// SENSE: 0 Erntesense, 1 Doppelsense, 2 Seelensense, 3 Mondsichel
// =====================================================================================
WPN.B.sense = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat, top = 1.3;
  // leicht gebogener Schaft
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([0.04 * Math.sin(t * Math.PI), 0, -0.3 + t * (top + 0.3)]); }
  wTube(m, pts, 0.026, 7, P.wood, 'wood', {});
  wGrip(m, -0.1, 0.2, 0.034, P.wrap, 'leather', 6);
  wmTube(m, [[0.0, 0, 0.55], [0.1, 0, 0.58], [0.2, -0.0, 0.5]], 0.018, P.wood, 'wood', 0, 5); // Nebengriff
  wmBall(m, [0.21, 0, 0.5], 0.026, P.woodL, 'wood');
  wmBall(m, [0, 0, -0.32], 0.035, P.dark, 'metal');
  wmCyl(m, top - 0.12, top + 0.02, 0.035, 0.03, P.iron, 'metal', 8);
  const blade = (sg, R, th, wmax, spine, mat) => {
    const inner = [], outer = [], n = 12, th0 = v === 1 ? 1.15 : 1.35, zc = top - R * 0.3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = t * th0, w = wmax * (1 - t * 0.85) * (t > 0.85 ? (1 - t) / 0.15 + 0.1 : 1);
      inner.push([sg * (Math.sin(a) * R * 0.95), zc + Math.cos(a) * R * 0.9 - R * 0.9 + 0.12]);
      outer.push([sg * (Math.sin(a) * (R * 0.95 - w * 0.9)), zc + Math.cos(a) * (R * 0.9 - w) - R * 0.9 + 0.12 - w * 0.0]);
    }
    m.save().color(P.metal).mat(mat || 'metal');
    wCrescent(m, inner, outer, { th, edge: 0.007, f: 0.55, col: spine || P.metal, spine: P.dark, edgeCol: P.edge, em: P.em, edgeEm: P.em + 0.1 });
    m.restore();
  };
  if (v === 0) {
    blade(-1, 0.66, 0.026, 0.14);
    wmBox(m, [-0.02, 0, top + 0.1], [0.07, 0.04, 0.08], P.iron, 'metal', { bevel: 0.01 });
    wmFocus(A, [-0.4, 0, top - 0.05], [-1, 0, 0], 0.12);
  } else if (v === 1) {
    blade(-1, 0.58, 0.028, 0.12); blade(1, 0.58, 0.028, 0.12);
    wmBall(m, [0, 0, top + 0.12], 0.045, P.acc, gm); wSpike(m, [0, 0, top + 0.14], [0, 0, 1], 0.22, 0.02, P.metal, { seg: 5 });
    wmFocus(A, [0, 0, top + 0.1], [0, 1, 0], 0.18);
  } else if (v === 2) {
    blade(-1, 0.72, 0.03, 0.17, P.dark);
    // Schädel am Schaftkopf, Fetzen im Wind
    m.save().t(0, 0, top + 0.1).color(P.bone).mat('bone'); m.sphere(0.055, { seg: 8, rings: 5, sy: 0.9 }); m.restore();
    wmBox(m, [0, 0.0, top + 0.055], [0.05, 0.05, 0.03], P.bone, 'bone', { bevel: 0.01 });
    for (const s of [-1, 1]) wGem(m, [s * 0.024, 0.036, top + 0.115], 0.014, 0.012, P.gem, 2.2, { axis: 'y', seg: 4 });
    for (let i = 0; i < 3; i++) { m.save().t((i - 1) * 0.03, 0.0, top - 0.1).color(wcMix(P.dark, [0.15, 0.1, 0.2], 0.5)).mat('cloth').wind(0.9); m.rx(-Math.PI / 2).card(0.06, 0.3 + i * 0.05, {}); m.restore(); }
    wmFocus(A, [-0.45, 0, top - 0.1], [-1, 0, 0], 0.14);
  } else {
    blade(-1, 0.7, 0.03, 0.17);
    wmRing(m, top + 0.05, 0.075, 0.011, P.acc, gm, 14);
    wGem(m, [0, 0.0, top + 0.05], 0.04, 0.04, P.gem, P.gemEm + 0.8, { axis: 'y' });
    wmRunes(m, P, 0.4, 1.0, 0.026, 0.045, 0.0);
    wmFocus(A, [-0.4, 0, top], [-1, 0, 0], 0.16);
    A.tips.push({ p: [0, 0, top + 0.16], dir: [0, 0, 1] });
  }
  A.wrap = { z0: 0.25, z1: top - 0.3, r: 0.03 };
};

// =====================================================================================
// STAB: 0 Wanderstab, 1 Prismastab, 2 Wurzelstab, 3 Runenstab
// =====================================================================================
WPN.B.stab = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat, gl = P.glow, top = 1.32;
  wmBall(m, [0, 0, -0.3], 0.03, P.dark, 'metal');
  if (v === 0) {
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([0.015 * Math.sin(t * 7), 0.012 * Math.sin(t * 5 + 1), -0.3 + t * 1.75]); }
    wTube(m, pts, (t) => 0.026 + 0.004 * Math.sin(t * 9), 7, P.wood, 'wood', {});
    wGrip(m, 0.2, 0.6, 0.032, P.wrap, 'leather', 7);
    wmBall(m, [0.0, 0, 1.46], 0.06, P.woodL, 'wood');
    wmRing(m, 1.38, 0.04, 0.012, P.iron, 'metal');
    // Beutel und Kürbisflasche
    wmTube(m, [[0.0, 0, 1.28], [0.07, 0.01, 1.22], [0.08, 0.02, 1.15]], 0.006, P.leather, 'rope', 0, 4);
    wmBall(m, [0.085, 0.02, 1.08], 0.055, P.wrap, 'leather', { s: [1, 1, 1.25] });
    wmFocus(A, [0, 0, 1.45], [0, 0, 1], 0.12);
  } else if (v === 1) {
    wmTube(m, [[0, 0, -0.3], [0, 0, 0.55], [0, 0, 1.25]], 0.026, P.wood, 'wood', 0, 7);
    wGrip(m, 0.2, 0.6, 0.032, P.wrap, 'leather', 6);
    wmLathe(m, 1.12, [[0.03, 0], [0.05, 0.05], [0.04, 0.12], [0.02, 0.15]], P.acc, gm, 8);
    m.save().t(0, 0, 1.28).color(gl).mat('crystal').emissive(P.glowEm); m.rx(Math.PI / 2); m.crystal(0.075, 0.38, { seg: 6 }); m.restore();
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; wmTube(m, [[Math.cos(a) * 0.045, Math.sin(a) * 0.045, 1.2], [Math.cos(a) * 0.085, Math.sin(a) * 0.085, 1.35], [Math.cos(a) * 0.06, Math.sin(a) * 0.06, 1.5]], 0.01, P.acc, gm, 0.1, 4); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.save().t(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 1.42 + i * 0.04).color(wcLift(gl, 0.3)).mat('crystal').emissive(P.glowEm + 0.3); m.rx(Math.PI / 2); m.crystal(0.02, 0.09, { seg: 4 }); m.restore(); }
    wmFocus(A, [0, 0, 1.4], [0, 0, 1], 0.14);
  } else if (v === 2) {
    // Wurzelstab: verdrehte Äste, die einen Leuchtkern halten
    wmTube(m, [[0, 0, -0.3], [0.02, 0.01, 0.5], [-0.01, 0, 1.15]], 0.028, P.wood, 'bark', 0, 7);
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; wTube(m, wHelix(0.95, 1.55, 0.05 + 0.025 * Math.sin(k), 1.0, 14, a), (t) => 0.02 * (1 - t * 0.6), 5, P.wood, 'bark', {}); }
    wmBall(m, [0, 0, 1.3], 0.075, gl, 'glow', { em: P.glowEm + 0.2 });
    for (let i = 0; i < 5; i++) { const a = i * 1.26; wLeaf(m, [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.62 + i * 0.12], [Math.cos(a), Math.sin(a), 0.4], 0.12, i % 2 ? [0.3, 0.62, 0.2] : [0.45, 0.76, 0.26], 0.6); }
    wGrip(m, 0.15, 0.5, 0.032, P.wrap, 'leather', 5);
    wmFocus(A, [0, 0, 1.3], [0, 0, 1], 0.14);
  } else {
    wmTube(m, [[0, 0, -0.3], [0, 0, 1.2]], 0.026, P.wood, 'wood', 0, 7);
    wGrip(m, 0.15, 0.55, 0.032, P.wrap, 'leather', 6);
    wmRing(m, 0.7, 0.036, 0.012, P.acc, gm);
    wmLathe(m, 1.15, [[0.03, 0], [0.055, 0.04], [0.045, 0.1], [0.02, 0.14]], P.acc, gm, 8);
    wmRingX(m, 0, 1.43, 0.14, 0.014, P.acc, gm, 0.3);
    wGem(m, [0, 0, 1.43], 0.065, 0.08, P.gem, P.gemEm + 1.1, { axis: 'y' }); wGem(m, [0, 0, 1.43], 0.065, 0.08, P.gem, P.gemEm + 1.1, { axis: '-y' });
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; wmBall(m, [Math.cos(a) * 0.17, 0, 1.43 + Math.sin(a) * 0.17], 0.018, gl, 'glow', { em: P.glowEm }); }
    wmRunes(m, P, 0.75, 1.1, 0.0, 0.0001);
    wmFocus(A, [0, 0, 1.43], [0, 1, 0], 0.16);
  }
  A.wrap = A.wrap || { z0: 0.2, z1: 0.6, r: 0.03 };
};

// =====================================================================================
// KLAUEN: 0 Eisenklauen, 1 Knochenklauen, 2 Sichelklauen, 3 Kristallklauen
// =====================================================================================
WPN.B.klauen = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat, E = wmE(P);
  // Handschutz: Querspange + Riemen
  wmBox(m, [0, 0, 0.02], [0.17, 0.06, 0.1], v === 1 ? P.bone : v === 3 ? P.acc : P.iron, v === 1 ? 'bone' : v === 3 ? gm : 'metal', { bevel: 0.025 });
  wmBox(m, [0, 0, -0.045], [0.15, 0.07, 0.04], P.leather, 'leather', { bevel: 0.012 });
  wmBall(m, [0, 0, -0.08], 0.03, P.dark, 'metal');
  for (const x of [-0.06, 0, 0.06]) wmBall(m, [x, 0.036, 0.04], 0.014, P.acc, gm);
  const n = v === 2 ? 2 : 3;
  for (let i = 0; i < n; i++) {
    const x = n === 3 ? (i - 1) * 0.062 : (i - 0.5) * 0.1, L = (v === 2 ? 0.46 : 0.4) - (i === 1 && n === 3 ? 0 : 0.04);
    if (v === 0) { m.mat('metal'); wBlade(m, Object.assign({ z0: 0.07, len: L, w: (t) => 0.05 * (1 - t) + 0.002, th: () => 0.022, sec: 'dia', bend: (t) => x + (i - 1) * 0.015 * t, n: 6, em: P.em, edgeEm: P.em }, E)); }
    else if (v === 1) { m.mat('bone'); wBlade(m, { z0: 0.07, len: L, w: (t) => 0.055 * (1 - t) + 0.002, th: () => 0.03, sec: 'dia', bend: (t) => x - (i - 1) * 0.02 * t, bendY: (t) => 0, n: 7, col: P.bone, edge: wcLift(P.bone, 0.2), em: 0, edgeEm: 0 }); }
    else if (v === 2) {
      const inner = [], outer = [];
      for (let k = 0; k <= 8; k++) { const t = k / 8; inner.push([x + 0.0 + 0.0, 0.07 + t * L]); outer.push([x + 0.0, 0.07 + t * L]); }
      const R = L * 0.9, pi = [], po = [];
      for (let k = 0; k <= 9; k++) { const t = k / 9, a = t * 1.15; pi.push([x + (1 - Math.cos(a)) * R * 0.55, 0.08 + Math.sin(a) * R]); po.push([x + (1 - Math.cos(a)) * R * 0.55 - (0.085 * (1 - t) + 0.003), 0.08 + Math.sin(a) * R - 0.0]); }
      m.save().color(P.metal).mat('metal'); wCrescent(m, pi, po, { th: 0.03, edge: 0.006, f: 0.55, col: P.metal, spine: P.dark, edgeCol: P.edge, em: P.em, edgeEm: P.em + 0.1 }); m.restore();
    } else { m.save().t(x, 0, 0.07).rx(Math.PI / 2 - (i - 1) * 0.0).color(wcLift(P.glow, 0.15)).mat('crystal').emissive(P.glowEm * 0.8); m.crystal(0.026 + (i === 1 ? 0.01 : 0), L * 0.92, { seg: 4 }); m.restore(); }
  }
  if (v === 1) { wmTube(m, [[-0.09, 0.0, -0.03], [-0.1, 0.05, -0.1], [-0.05, 0.1, -0.16]], 0.012, wcMix(P.leather, [0.7, 0.6, 0.5], 0.3), 'fur', 0, 4); }
  wmFocus(A, [0, 0, 0.3], [0, 0, 1], 0.08);
};

// =====================================================================================
// KEULE: 0 Holzknüppel, 1 Stachelkeule, 2 Kolben, 3 Morgenstern
// =====================================================================================
WPN.B.keule = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat;
  wGrip(m, -0.12, 0.3, 0.032, P.wrap, 'leather', 6);
  wmBall(m, [0, 0, -0.14], 0.042, P.dark, 'metal');
  if (v === 0) {
    wmLathe(m, 0.0, [[0.028, 0], [0.038, 0.2], [0.06, 0.4], [0.085, 0.58], [0.075, 0.72], [0.045, 0.8], [0.0001, 0.82]], P.wood, 'bark', 9);
    wmBall(m, [0.07, 0.03, 0.55], 0.02, P.woodD, 'bark'); wmBall(m, [-0.06, -0.05, 0.42], 0.018, P.woodD, 'bark');
    wmRing(m, 0.3, 0.036, 0.01, P.iron, 'rope');
    wmFocus(A, [0, 0, 0.62], [0, 0, 1], 0.1);
  } else if (v === 1) {
    wmLathe(m, 0.0, [[0.03, 0], [0.04, 0.2], [0.07, 0.42], [0.09, 0.62], [0.07, 0.78], [0.0001, 0.84]], P.wood, 'wood', 9);
    for (let i = 0; i < 12; i++) { const z = 0.4 + (i % 4) * 0.12, a = i * 2.4 + (i % 4); const rr = 0.07 + (z - 0.4) * 0.05; wSpike(m, [Math.cos(a) * rr * 0.8, Math.sin(a) * rr * 0.8, z], [Math.cos(a), Math.sin(a), 0.15], 0.09, 0.016, P.metal, { seg: 5 }); }
    wmRing(m, 0.36, 0.066, 0.014, P.iron, 'metal'); wmRing(m, 0.7, 0.088, 0.014, P.iron, 'metal');
    wmFocus(A, [0, 0, 0.62], [0, 0, 1], 0.12);
  } else if (v === 2) {
    wmCyl(m, 0.0, 0.58, 0.03, 0.03, P.metal, 'metal', 8);
    wmLathe(m, 0.55, [[0.04, 0], [0.09, 0.05], [0.11, 0.14], [0.1, 0.22], [0.06, 0.28], [0.0001, 0.3]], P.metal, 'metal', 8, 0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.save().t(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.7).rz(a - Math.PI / 2); m.color(P.metal).mat('metal'); m.box(0.014, 0.1, 0.16, { bevel: 0.004 }); m.restore(); }
    wmRing(m, 0.53, 0.04, 0.012, P.acc, gm);
    wmBall(m, [0, 0, 0.88], 0.02, P.acc, gm);
    wmFocus(A, [0, 0, 0.7], [0, 0, 1], 0.12);
  } else {
    wmCyl(m, 0.0, 0.46, 0.03, 0.03, P.wood, 'wood', 8);
    wmRing(m, 0.46, 0.042, 0.014, P.acc, gm); wmRing(m, 0.14, 0.04, 0.012, P.acc, gm);
    wmBall(m, [0, 0, 0.66], 0.15, P.metal, 'metal', { seg: 9, rings: 6 });
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0.7, 0.7, 0.2], [-0.7, 0.7, 0.2], [0.7, -0.7, 0.2], [-0.7, -0.7, 0.2], [0.6, 0.0, -0.7], [-0.6, 0, -0.7]];
    for (const d of dirs) { const dn = V3.norm(d); wSpike(m, [dn[0] * 0.14, dn[1] * 0.14, 0.66 + dn[2] * 0.14], d, 0.11, 0.028, P.edge, { seg: 5 }); }
    wGem(m, [0.0, 0.15, 0.7], 0.04, 0.04, P.gem, P.gemEm + 0.6, { axis: 'y' });
    wmFocus(A, [0, 0, 0.66], [0, 0, 1], 0.17);
  }
  A.wrap = { z0: 0.0, z1: 0.3, r: 0.03 };
};

// =====================================================================================
// FAUST: 0 Wickelbinden, 1 Eisenfäuste, 2 Bärentatzen, 3 Runenhandschuhe
// =====================================================================================
WPN.B.faust = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat;
  // Handgelenk-Manschette
  if (v === 0) {
    for (let i = 0; i < 5; i++) wmRing(m, -0.07 + i * 0.03, 0.062 - Math.abs(i - 2) * 0.004, 0.012, i % 2 ? P.wood : wcMul(P.wood, 0.9), 'cloth', 10);
    wmRing(m, 0.055, 0.075, 0.012, P.acc, 'cloth', 10);
    for (let i = 0; i < 4; i++) wmBall(m, [(i - 1.5) * 0.04, 0.062, 0.12], 0.03, P.wood, 'cloth', { s: [1, 1, 1] });
    wmTube(m, [[0.07, 0.0, -0.1], [0.12, 0.02, -0.2], [0.1, 0.02, -0.3]], 0.012, P.acc, 'cloth', 0, 4);
    wmFocus(A, [0, 0, 0.14], [0, 0, 1], 0.08);
  } else if (v === 1) {
    wmCyl(m, -0.09, 0.06, 0.072, 0.075, P.metal, 'plate', 10);
    wmRing(m, -0.08, 0.075, 0.012, P.acc, gm); wmRing(m, 0.05, 0.078, 0.012, P.acc, gm);
    wmBox(m, [0, 0.0, 0.135], [0.2, 0.1, 0.07], P.metal, 'plate', { bevel: 0.02 });
    for (let i = 0; i < 4; i++) { wmBox(m, [(i - 1.5) * 0.05, 0.0, 0.18], [0.04, 0.09, 0.03], P.dark, 'metal', { bevel: 0.01 }); wSpike(m, [(i - 1.5) * 0.05, 0.0, 0.2], [0, 0.1, 1], 0.045, 0.016, P.edge, { seg: 4 }); }
    wmFocus(A, [0, 0, 0.16], [0, 0, 1], 0.1);
  } else if (v === 2) {
    wmCyl(m, -0.1, 0.05, 0.07, 0.08, P.wood, 'fur', 9);
    wmBall(m, [0, 0, 0.12], 0.1, P.wood, 'fur', { s: [1.1, 0.95, 1.05] });
    for (let i = 0; i < 4; i++) { wmBall(m, [(i - 1.5) * 0.05, 0.0, 0.2], 0.034, wcMul(P.wood, 0.9), 'fur'); wSpike(m, [(i - 1.5) * 0.05, 0.0, 0.225], [0, 0.0, 1], 0.1, 0.016, P.bone, { mat: 'bone', seg: 5 }); }
    wmFocus(A, [0, 0, 0.2], [0, 0, 1], 0.1);
  } else {
    wmCyl(m, -0.09, 0.06, 0.07, 0.074, P.metal, 'metal', 10);
    wmRing(m, -0.07, 0.076, 0.012, P.acc, gm, 12, 0.2); wmRing(m, 0.05, 0.08, 0.012, P.acc, gm, 12, 0.2);
    wmBox(m, [0, 0, 0.14], [0.2, 0.11, 0.075], P.metal, 'metal', { bevel: 0.022 });
    for (let i = 0; i < 4; i++) wGem(m, [(i - 1.5) * 0.05, 0.062, 0.14], 0.016, 0.012, P.gem, P.gemEm + 0.7, { axis: 'y', seg: 4 });
    wGem(m, [0, 0.06, 0.0], 0.04, 0.035, P.gem, P.gemEm + 1.0, { axis: 'y' });
    for (const s of [-1, 1]) wSpike(m, [s * 0.08, 0.0, 0.0], [s * 1, 0.1, 0.7], 0.13, 0.02, P.acc, { mat: gm, seg: 4, em: 0.3 });
    wmFocus(A, [0, 0, 0.16], [0, 0, 1], 0.1);
  }
};
