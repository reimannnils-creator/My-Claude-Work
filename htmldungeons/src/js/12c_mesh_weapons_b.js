// Waffenmodelle, Teil B: bogen langbogen armbrust schild fackel (je vier Varianten) und Geschosse proj_*.
// Bögen: Wurfarme entlang ±Y, Pfeilrichtung +Z, Sehne bei -Z. Armbrust: Schaft entlang Z, Wurfarme entlang ±X.
// Schild: Vorderseite zeigt nach +Z. Fackel: Schaft schräg nach oben (+Y/+Z).

// ---------- Bogen ----------
// Wurfarm als Röhre: H Länge, depth Rückbiegung der Spitze, rec Rückschwung (Reflex), thick Radius am Griff
function wmLimbPts(sg, H, depth, rec, z0 = 0.05) {
  const pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([0, sg * (0.06 + (H - 0.06) * t), z0 - depth * t * t + rec * Math.pow(Math.max(0, t - 0.7) / 0.3, 2)]); }
  return pts;
}
function wmBow(m, P, v, A, o) {
  m.emissive(0);
  const gm = P.goldMat, H = o.H, depth = o.depth * [1, 0.85, 1, 1][v], rec = [0, 0.1, 0.03, 0.06][v] * o.recK;
  const glowStr = v === 3;
  const limbCol = v === 3 ? wcMix(P.wood, P.metal, 0.3) : P.wood;
  for (const sg of [1, -1]) {
    const pts = wmLimbPts(sg, H, depth, rec);
    wTube(m, pts, (t) => o.r * (1 - 0.55 * t) + 0.006, 6, limbCol, v === 1 ? 'bone' : 'wood', {});
    // Sehnenbelag (hellere dünne Röhre auf der Innenseite)
    if (v === 2) { wTube(m, pts.map((p) => [p[0], p[1], p[2] - o.r * 0.55]), (t) => 0.009 * (1 - t * 0.6) + 0.003, 4, P.acc, 'leather', {}); for (const t of [0.35, 0.6]) { const p = pts[Math.round(t * 12)]; wmRing2(m, p, o.r * (1 - 0.55 * t) + 0.012, P.metal); } }
    const tip = pts[12];
    wmBall(m, [tip[0], tip[1] + sg * 0.01, tip[2]], 0.02, P.acc, v === 1 ? 'bone' : gm);
    if (v === 1) { const p = pts[10]; wmBall(m, [p[0], p[1], p[2]], 0.026, P.acc, 'bone', { s: [1, 1.8, 1] }); }
  }
  // Griff
  m.save().t(0, -0.1, 0.05).color(P.wrap).mat('leather'); m.cyl(o.r * 1.12, o.r * 1.12, 0.2, 7, {}); m.restore();
  for (const y of [-0.1, 0.1]) { m.save().t(0, y, 0.05).rx(Math.PI / 2).color(P.acc).mat(gm); m.torus(o.r * 1.12, 0.008, 8, 4); m.restore(); }
  wmBox(m, [0.0, 0.0, 0.02 + o.r], [0.035, 0.12, 0.03], P.woodD, 'wood', { bevel: 0.01 }); // Pfeilauflage
  const tipZ = wmLimbPts(1, H, depth, rec)[12][2], tipY = H;
  // Sehne
  wTube(m, [[0, tipY, tipZ], [0, 0, tipZ - 0.005], [0, -tipY, tipZ]], 0.0045, 3, P.string, 'rope', { em: glowStr ? 1.2 : 0 });
  wmBox(m, [0, 0, tipZ - 0.004], [0.014, 0.03, 0.016], P.acc, gm, { bevel: 0.004 }); // Nockpunkt
  if (v === 2) wmBall(m, [0, 0.0, 0.03 + o.r], 0.016, P.glow, 'gem', { em: 0.6 });
  if (v === 3) {
    // Elfenbogen: Flügelbügel, Blätter, Edelstein
    for (const sg of [1, -1]) {
      wTube(m, [[0, sg * 0.12, 0.08], [0, sg * 0.22, 0.17], [0, sg * 0.34, 0.2], [0, sg * 0.46, 0.15]], 0.011, 5, P.acc, gm, { em: 0.3 });
      wLeaf(m, [0, sg * 0.3, 0.19], [0, sg * 0.5, 0.8], 0.14, [0.45, 0.78, 0.28], 0.5);
      wLeaf(m, [0, sg * 0.22, 0.17], [0.3, sg * 0.3, 0.9], 0.1, [0.32, 0.66, 0.24], 0.5);
    }
    wGem(m, [0, 0, 0.1], 0.03, 0.03, P.gem, P.gemEm + 0.8, { axis: 'z', seg: 6 });
    A.gems.length = 0;
  }
  A.focus = { p: [0, 0, 0.08], dir: [0, 0, 1], r: 0.18 };
  A.wrap = { z0: -0.1, z1: 0.1, r: 0.03 };
}
function wmRing2(m, p, r, col) { m.save().t(p[0], p[1], p[2]).rx(Math.PI / 2).color(col).mat('metal'); m.torus(r, 0.007, 8, 4); m.restore(); }
WPN.B.bogen = (m, P, v, A) => wmBow(m, P, v, A, { H: 0.6, depth: 0.17, r: 0.034, recK: 1 });
WPN.B.langbogen = (m, P, v, A) => wmBow(m, P, v, A, { H: 0.86, depth: 0.2, r: 0.038, recK: 1.1 });

// ---------- Armbrust ----------
WPN.B.armbrust = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat;
  // Schaft: Holz mit Kolbenkappe
  const stock = wLoftStock(m, P, v);
  // Schiene und Bolzen
  wmBox(m, [0, 0.052, 0.2], [0.03, 0.02, 0.62], P.dark, 'metal', { bevel: 0.006 });
  // Wurfarme
  const span = [0.34, 0.4, 0.34, 0.37][v], z = 0.5;
  for (const sg of [1, -1]) {
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([sg * (0.04 + (span - 0.04) * t), 0.01, z + 0.03 * Math.sin(t * 1.2) - 0.1 * t * t * (v === 1 ? 0.6 : 1)]); }
    wTube(m, pts, (t) => (v === 1 ? 0.024 : 0.019) * (1 - 0.5 * t) + 0.005, 6, v === 1 ? P.metal : P.wood, v === 1 ? 'metal' : 'wood', {});
    const tip = pts[8];
    wmBall(m, [tip[0], tip[1], tip[2]], 0.02, P.acc, gm);
    wTube(m, [[tip[0], 0.012, tip[2]], [sg * 0.05, 0.012, 0.2], [0, 0.012, 0.18]], 0.0042, 3, P.string, 'rope', { em: 0 });
  }
  wmBox(m, [0, 0.02, 0.185], [0.04, 0.05, 0.05], P.iron, 'metal', { bevel: 0.01 }); // Nuss
  // Bügel vorne
  m.save().t(0, 0, 0.6).color(P.iron).mat('metal'); m.torus(0.05, 0.011, 10, 4); m.restore();
  // Abzug
  wmBox(m, [0, -0.07, 0.1], [0.018, 0.06, 0.03], P.iron, 'metal', { bevel: 0.006 });
  wmBox(m, [0, -0.1, 0.07], [0.012, 0.012, 0.09], P.iron, 'metal', { bevel: 0.004 });
  if (v === 0) {
      wmBox(m, [0, -0.03, 0.0], [0.07, 0.045, 0.14], P.wrap, 'leather', { bevel: 0.015 });
  } else if (v === 1) {
    // Winde hinten
    m.save().t(0, 0.05, -0.2).color(P.iron).mat('metal'); m.rx(Math.PI / 2); m.cyl(0.035, 0.035, 0.1, 8, {}); m.restore();
    wmTube(m, [[0.0, 0.0, -0.22], [0.09, 0.0, -0.22], [0.12, 0.0, -0.3]], 0.011, P.dark, 'metal');
    wmBall(m, [0.12, 0.0, -0.31], 0.022, P.acc, gm);
    for (const s of [-1, 1]) wmBox(m, [s * 0.18, 0.012, z + 0.02], [0.03, 0.04, 0.05], P.acc, gm, { bevel: 0.008 });
  } else if (v === 2) {
    // Magazin: Köcher oben mit Bolzen
    wmBox(m, [0, 0.12, 0.15], [0.07, 0.11, 0.32], P.woodD, 'wood', { bevel: 0.02 });
    wmBox(m, [0, 0.19, 0.15], [0.05, 0.015, 0.28], P.iron, 'metal', { bevel: 0.004 });
    wmTube(m, [[0.05, 0.1, 0.05], [0.1, 0.0, 0.06], [0.08, -0.06, 0.12]], 0.008, P.acc, gm); // Hebel
  } else {
    wmBox(m, [0, 0.04, 0.05], [0.09, 0.03, 0.12], P.acc, gm, { bevel: 0.01, em: 0.2 });
    wGem(m, [0, 0.07, 0.05], 0.03, 0.03, P.gem, P.gemEm + 0.8, { axis: 'y' });
    for (const s of [-1, 1]) wTube(m, [[s * 0.04, 0.05, 0.3], [s * 0.05, 0.05, 0.4], [s * 0.04, 0.05, 0.55]], 0.006, 4, P.glow, 'glow', { em: P.glowEm });
    wmRunes(m, P, 0.1, 0.45, 0.065, 0.04);
  }
  A.focus = { p: [0, 0.05, 0.3], dir: [0, 0, 1], r: 0.14 };
  A.wrap = { z0: -0.1, z1: 0.0, r: 0.03 };
  A.tips.push({ p: [span, 0.01, z - 0.1], dir: [1, 0, 0] }, { p: [-span, 0.01, z - 0.1], dir: [-1, 0, 0] });
};
// Schaft (Holzkörper) als Loft mit sanftem Profil
function wLoftStock(m, P, v) {
  const secs = [];
  const prof = [[-0.24, 0.06, 0.085], [-0.16, 0.05, 0.1], [-0.05, 0.036, 0.07], [0.1, 0.03, 0.05], [0.35, 0.03, 0.045], [0.52, 0.028, 0.04]];
  for (const [z, hw, hh] of prof) {
    const pts = [[hw, 0], [hw * 0.7, hh * 0.7], [0, hh * 0.45], [-hw * 0.7, hh * 0.7], [-hw, 0], [-hw * 0.7, -hh], [0, -hh * 1.05], [hw * 0.7, -hh]];
    secs.push({ z, pts, c: P.wood });
  }
  m.save().color(P.wood).mat('wood'); wLoft(m, secs, { cap0: true, cap1: true }); m.restore();
  wmBox(m, [0, 0, -0.245], [0.13, 0.18, 0.02], P.dark, 'metal', { bevel: 0.006 });
  return secs;
}

// ---------- Schild ----------
WPN.B.schild = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat;
  const face = (poly, depth, col, mat, em = 0) => { m.save().color(col).mat(mat).emissive(em); m.extrude(poly, depth, {}); m.restore(); };
  const rim = (poly, z, col, mat = 'metal', r = 0.014) => { wmTube(m, poly.concat([poly[0]]).map((p) => [p[0], p[1], z]), r, col, mat, 0, 5); };
  const circ = (R, n, sx = 1, sy = 1) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * TAU; a.push([Math.cos(t) * R * sx, Math.sin(t) * R * sy]); } return a; };
  // Armriemen und Griff hinten
  wmBox(m, [0, 0.1, -0.06], [0.24, 0.05, 0.02], P.leather, 'leather', { bevel: 0.006 }); wmBox(m, [0, -0.1, -0.06], [0.24, 0.05, 0.02], P.leather, 'leather', { bevel: 0.006 });
  m.save().t(-0.06, -0.01, -0.08).rz(Math.PI / 2).color(P.iron).mat('metal'); m.cyl(0.014, 0.014, 0.12, 6, {}); m.restore();
  if (v === 0) {
    const poly = circ(0.3, 14); face(poly, 0.06, P.wood, 'plank');
    for (const x of [-0.15, 0, 0.15]) wmBox(m, [x, 0, 0.032], [0.008, 0.55, 0.008], P.woodD, 'wood', { bevel: 0.002 });
    rim(poly, 0.03, P.iron, 'metal', 0.016); rim(poly.map((p) => [p[0] * 0.55, p[1] * 0.55]), 0.032, P.iron, 'metal', 0.008);
    m.save().t(0, 0, 0.032).rx(Math.PI / 2).color(P.metal).mat('metal'); m.lathe([[0.1, 0], [0.095, 0.04], [0.06, 0.075], [0.0001, 0.085]], 10); m.restore();
    wmBall(m, [0, 0, 0.12], 0.02, P.acc, gm);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; wmBall(m, [Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.036], 0.014, P.acc, gm); }
    A.focus = { p: [0, 0, 0.12], dir: [0, 0, 1], r: 0.14 };
  } else if (v === 1) {
    const poly = [[-0.27, 0.34], [0.27, 0.34], [0.28, 0.08], [0.2, -0.18], [0, -0.4], [-0.2, -0.18], [-0.28, 0.08]];
    face(poly, 0.05, P.metal, 'metal');
    const cx = wcMul(P.acc, 0.95);
    wmBox(m, [0, 0.0, 0.03], [0.1, 0.62, 0.014], cx, gm, { bevel: 0.004 }); wmBox(m, [0, 0.12, 0.03], [0.46, 0.1, 0.014], cx, gm, { bevel: 0.004 });
    rim(poly, 0.028, P.acc, gm, 0.018);
    wGem(m, [0, 0.12, 0.05], 0.045, 0.04, P.gem, P.gemEm + 0.4, { axis: 'z' });
    for (const [x, y] of [[-0.2, 0.28], [0.2, 0.28], [-0.18, -0.08], [0.18, -0.08], [0, -0.3]]) wmBall(m, [x, y, 0.03], 0.016, P.acc, gm);
    A.focus = { p: [0, 0.12, 0.05], dir: [0, 0, 1], r: 0.16 };
  } else if (v === 2) {
    const poly = [[-0.26, 0.5], [-0.14, 0.58], [0.14, 0.58], [0.26, 0.5], [0.28, -0.4], [-0.28, -0.4]];
    face(poly, 0.07, P.wood, 'plank');
    for (const y of [0.4, 0.05, -0.28]) wmBox(m, [0, y, 0.04], [0.58, 0.07, 0.016], P.iron, 'metal', { bevel: 0.005 });
    for (const x of [-0.18, 0, 0.18]) wmBox(m, [x, 0.08, 0.04], [0.01, 0.98, 0.01], P.woodD, 'wood', { bevel: 0.002 });
    rim(poly, 0.036, P.iron, 'metal', 0.018);
    wmBox(m, [0, 0.4, 0.05], [0.2, 0.05, 0.02], P.dark, 'metal', { bevel: 0.006 }); // Sehschlitz
    for (const [x, y] of [[-0.22, 0.4], [0.22, 0.4], [-0.22, 0.05], [0.22, 0.05], [-0.22, -0.28], [0.22, -0.28]]) wmBall(m, [x, y, 0.05], 0.016, P.acc, gm);
    m.save().t(0, -0.1, 0.04).color(P.metal).mat('metal'); m.rx(Math.PI / 2); m.lathe([[0.07, 0], [0.065, 0.03], [0.0001, 0.06]], 8); m.restore();
    A.focus = { p: [0, -0.1, 0.09], dir: [0, 0, 1], r: 0.14 };
  } else {
    const poly = [[0, 0.42], [0.22, 0.2], [0.26, -0.05], [0.12, -0.3], [0, -0.42], [-0.12, -0.3], [-0.26, -0.05], [-0.22, 0.2]];
    face(poly, 0.06, P.dark, 'metal');
    rim(poly, 0.032, P.acc, gm, 0.02);
    m.save().t(0, 0.0, 0.03).rx(Math.PI / 2 * 0).color(P.glow).mat('crystal').emissive(P.glowEm); m.rx(-Math.PI / 2); m.crystal(0.09, 0.2, { seg: 6 }); m.restore();
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const R = 0.2; wSpike(m, [Math.cos(a) * R, Math.sin(a) * R * 1.1 - 0.02, 0.035], [Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.8], 0.09, 0.016, P.acc, { mat: gm, seg: 4 }); }
    wRunes(m, [0, 0.38, 0.034], [0, 0.22, 0.034], [0, 0, 1], 0.04, P.runeCol || wcLift(P.glow, 0.4), P.runeEm || 1.3, 4);
    A.focus = { p: [0, 0, 0.14], dir: [0, 0, 1], r: 0.16 };
  }
  A.wrap = null;
};

// ---------- Fackel ----------
WPN.B.fackel = (m, P, v, A) => {
  m.emissive(0);
  const gm = P.goldMat, d = V3.norm([0, 0.28, 0.96]);
  const at = (t) => [d[0] * t, d[1] * t, d[2] * t];
  m.save().color(P.wood).mat('wood'); wAlignY(m, d); m.cyl(0.026, 0.032, 0.62, 7, {}); m.restore();
  m.save().color(P.wrap).mat('leather'); wAlignY(m, d); m.t(0, 0.02, 0); m.cyl(0.036, 0.036, 0.2, 7, {}); m.restore();
  const hp = at(0.6);
  if (v === 0) {
    m.save().t(hp[0], hp[1], hp[2]).color(wcMix(P.leather, [0.1, 0.07, 0.05], 0.5)).mat('cloth'); wAlignY(m, d); m.lathe([[0.034, -0.02], [0.062, 0.05], [0.07, 0.12], [0.045, 0.17], [0.0001, 0.18]], 8); m.restore();
    for (let i = 0; i < 3; i++) wmRing3(m, hp, d, 0.04 + i * 0.045, 0.058 + (i === 1 ? 0.01 : 0), P.iron);
    wFlame(m, at(0.72), d, 0.32, 0.075, [1, 0.5, 0.1], [1, 0.9, 0.45], { seg: 7, em: 1.8 });
  } else if (v === 1) {
    // Eisenkorb mit Glut
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; wmTube(m, [at(0.58), V3.add(at(0.66), [Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0]), V3.add(at(0.8), [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.0])], 0.008, P.iron, 'metal', 0, 4); }
    wmTube(m, wmCircle(at(0.8), 0.1, 14), 0.01, P.iron, 'metal', 0, 4);
    wmBall(m, at(0.7), 0.06, [0.5, 0.15, 0.05], 'lava', { em: 1.2 });
    wFlame(m, at(0.74), d, 0.36, 0.085, [1, 0.45, 0.08], [1, 0.9, 0.4], { seg: 7, em: 1.9 });
  } else if (v === 2) {
    m.save().t(hp[0], hp[1], hp[2] + 0.02).color(P.bone).mat('bone'); m.sphere(0.075, { seg: 8, rings: 6, sy: 0.9 }); m.restore();
    wmBox(m, V3.add(hp, [0, -0.03, 0.06]), [0.07, 0.05, 0.04], P.bone, 'bone', { bevel: 0.01 });
    for (const s of [-1, 1]) wGem(m, V3.add(hp, [s * 0.03, 0.02, 0.07]), 0.016, 0.012, [0.5, 1, 0.5], 2.0, { axis: 'z', seg: 4 });
    wFlame(m, V3.add(hp, [0, 0.06, 0.03]), d, 0.34, 0.07, [0.4, 1, 0.45], [0.85, 1, 0.8], { seg: 7, em: 1.7 });
  } else {
    wmLathe2(m, at(0.58), d, [[0.03, 0], [0.07, 0.04], [0.05, 0.1]], P.acc, gm);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; wmTube(m, [V3.add(at(0.62), [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0]), V3.add(at(0.74), [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0]), V3.add(at(0.86), [Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0])], 0.01, P.acc, gm, 0.2, 4); }
    wmBall(m, at(0.76), 0.07, [0.5, 0.8, 1], 'glow', { em: 1.8 });
    wFlame(m, at(0.8), d, 0.3, 0.06, [0.35, 0.6, 1], [0.8, 0.95, 1], { seg: 7, em: 1.9 });
  }
  A.focus = { p: at(0.7), dir: d, r: 0.12 };
};
function wmCircle(c, R, n) { const a = []; for (let i = 0; i <= n; i++) { const t = i / n * TAU; a.push([c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R, c[2]]); } return a; }
function wmRing3(m, p, d, h, R, col) { const q = V3.add(p, V3.scale(d, h)); m.save().t(q[0], q[1], q[2]); wAlignY(m, d); m.color(col).mat('metal'); m.torus(R, 0.008, 10, 4); m.restore(); }
function wmLathe2(m, p, d, prof, col, mat) { m.save().t(p[0], p[1], p[2]); wAlignY(m, d); m.color(col).mat(mat); m.lathe(prof, 8); m.restore(); }

// =====================================================================================
// Geschossmeshes: Spitze zeigt nach +Z, Mitte im Ursprung (Länge ca. 0.9 für Pfeile)
// =====================================================================================
const PROJ_MESH = {
  pfeil: 'proj_pfeil', pfeil_feuer: 'proj_pfeil_feuer', bolzen: 'proj_bolzen', wurfaxt: 'proj_wurfaxt',
  zauberkugel: 'proj_zauberkugel', eiszapfen: 'proj_eiszapfen', knochen: 'proj_knochen', dorn: 'proj_dorn',
};
function wmFletch(m, z0, len, h, cols) {
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * TAU + 0.5, ca = Math.cos(a), sa = Math.sin(a), c = cols[k % cols.length];
    const p = (r, z) => [ca * r, sa * r, z];
    wTri(m, p(0.012, z0), p(0.012, z0 + len), p(0.012 + h, z0 + len * 0.85), c, c, c, 0, 0, 0);
    wTri(m, p(0.012, z0), p(0.012 + h, z0 + len * 0.85), p(0.012 + h * 0.7, z0 - 0.0), c, c, c, 0, 0, 0);
    wTri(m, p(0.012, z0), p(0.012 + h, z0 + len * 0.85), p(0.012, z0 + len), c, c, c, 0, 0, 0);
    wTri(m, p(0.012, z0), p(0.012 + h * 0.7, z0), p(0.012 + h, z0 + len * 0.85), c, c, c, 0, 0, 0);
  }
}
regMesh('proj_pfeil', (m) => {
  m.uvs(2);
  m.save().color([0.62, 0.46, 0.3]).mat('wood'); zCyl(m, -0.45, 0.36, 0.012, 0.012, 5); m.restore();
  m.save().color([0.82, 0.86, 0.9]).mat('metal'); zCyl(m, 0.34, 0.4, 0.014, 0.022, 6); m.restore();
  m.save().color([0.88, 0.92, 0.96]).mat('metal'); zCyl(m, 0.4, 0.5, 0.022, 0.0001, 6); m.restore();
  wSpike(m, [0.0, 0.0, 0.36], [0, 0, -1], 0.0, 0.0, [1, 1, 1]);
  wmFletch(m, -0.46, 0.2, 0.05, [[0.95, 0.95, 0.92], [0.95, 0.95, 0.92], [0.8, 0.22, 0.2]]);
  m.save().color([0.8, 0.22, 0.2]).mat('cloth'); zCyl(m, 0.28, 0.3, 0.014, 0.014, 5); m.restore();
});
regMesh('proj_pfeil_feuer', (m) => {
  m.uvs(2);
  m.save().color([0.5, 0.36, 0.24]).mat('wood'); zCyl(m, -0.45, 0.36, 0.012, 0.012, 5); m.restore();
  m.save().color([0.25, 0.2, 0.18]).mat('cloth'); zCyl(m, 0.3, 0.46, 0.03, 0.02, 6); m.restore();
  m.save().color([0.7, 0.72, 0.76]).mat('metal'); zCyl(m, 0.46, 0.52, 0.02, 0.0001, 6); m.restore();
  wmFletch(m, -0.46, 0.2, 0.05, [[0.95, 0.5, 0.2], [0.95, 0.5, 0.2], [0.35, 0.3, 0.28]]);
  wFlame(m, [0, 0, 0.36], [0, 0.1, 1], 0.3, 0.075, [1, 0.45, 0.1], [1, 0.9, 0.5], { seg: 6, em: 1.9 });
});
regMesh('proj_bolzen', (m) => {
  m.uvs(2);
  m.save().color([0.5, 0.38, 0.26]).mat('wood'); zCyl(m, -0.3, 0.26, 0.016, 0.016, 5); m.restore();
  m.save().color([0.75, 0.78, 0.82]).mat('metal'); zCyl(m, 0.24, 0.3, 0.018, 0.034, 6); m.restore();
  m.save().color([0.85, 0.88, 0.92]).mat('metal'); zCyl(m, 0.3, 0.44, 0.034, 0.0001, 6); m.restore();
  for (const s of [-1, 1]) { const c = [0.25, 0.2, 0.18]; wTri(m, [s * 0.016, 0, -0.3], [s * 0.016, 0, -0.14], [s * 0.07, 0, -0.14], c, c, c, 0, 0, 0); wTri(m, [s * 0.016, 0, -0.3], [s * 0.07, 0, -0.14], [s * 0.016, 0, -0.14], c, c, c, 0, 0, 0); }
});
regMesh('proj_wurfaxt', (m) => {
  m.uvs(2);
  m.save().color([0.55, 0.38, 0.22]).mat('wood'); zCyl(m, -0.28, 0.24, 0.024, 0.02, 6); m.restore();
  const hz = 0.18, pts = [[0.03, hz + 0.1], [0.17, hz + 0.16], [0.26, hz + 0.0], [0.17, hz - 0.18], [0.03, hz - 0.1], [-0.03, hz]];
  m.save().color([0.7, 0.74, 0.8]).mat('metal'); wSlab(m, pts, [0.08, hz], { th: 0.045, edge: (i) => (i === 2 ? 0.006 : 0.04), bev: 0.02, col: [0.6, 0.64, 0.7], edgeCol: [0.92, 0.95, 1] }); m.restore();
  wmBall(m, [0, 0, -0.29], 0.03, [0.45, 0.32, 0.2], 'leather');
});
regMesh('proj_zauberkugel', (m) => {
  m.save().color([1, 1, 1]).mat('glow').emissive(1.8); m.sphere(0.2, { seg: 8, rings: 6 }); m.restore();
  m.save().color([1, 1, 1]).mat('glow').emissive(0.9).s(1.35, 1.35, 1.35); m.sphere(0.2, { seg: 7, rings: 5 }); m.restore();
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; m.save().t(Math.cos(a) * 0.2, Math.sin(a) * 0.2, -0.08).rx(0); wSpike(m, [0, 0, 0], [Math.cos(a) * 0.4, Math.sin(a) * 0.4, -1], 0.26, 0.05, [1, 1, 1], { mat: 'glow', em: 1.5, seg: 4 }); m.restore(); }
});
regMesh('proj_eiszapfen', (m) => {
  m.uvs(2);
  m.save().color([0.7, 0.92, 1]).mat('ice').emissive(0.5); m.rx(Math.PI / 2); m.t(0, -0.3, 0); m.crystal(0.07, 0.7, { seg: 5 }); m.restore();
  m.save().color([0.9, 0.98, 1]).mat('ice').emissive(0.9); m.rx(Math.PI / 2); m.t(0, -0.1, 0); m.crystal(0.035, 0.4, { seg: 4 }); m.restore();
  m.save().color([0.8, 0.95, 1]).mat('ice').emissive(0.4).t(0, 0, -0.36).rx(-Math.PI / 2); m.cyl(0.08, 0.03, 0.12, 5, {}); m.restore();
});
regMesh('proj_knochen', (m) => {
  m.uvs(2);
  m.save().color([0.93, 0.89, 0.78]).mat('bone'); zCyl(m, -0.3, 0.3, 0.026, 0.026, 6); m.restore();
  for (const z of [-0.32, 0.32]) for (const s of [-1, 1]) { m.save().color([0.95, 0.92, 0.82]).mat('bone'); wSph(m, [s * 0.03, 0, z], 0.04, { seg: 6, rings: 4 }); m.restore(); }
  m.save().color([0.88, 0.84, 0.72]).mat('bone'); zCyl(m, 0.3, 0.42, 0.026, 0.0001, 5); m.restore();
});
regMesh('proj_dorn', (m) => {
  m.uvs(2);
  m.save().color([0.38, 0.52, 0.2]).mat('bark'); zCyl(m, -0.2, 0.2, 0.03, 0.02, 5); m.restore();
  m.save().color([0.78, 0.82, 0.5]).mat('bark'); zCyl(m, 0.2, 0.46, 0.02, 0.0001, 5); m.restore();
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; wLeaf(m, [Math.cos(a) * 0.03, Math.sin(a) * 0.03, -0.2], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, -0.8], 0.14, [0.35, 0.7, 0.25], 0.4); }
  wmBall(m, [0, 0, -0.22], 0.035, [0.9, 0.5, 0.7], 'glow', { em: 0.8 });
});
// Testhilfe (Entwicklung): window.__gear.WPN.meshId(art, col), window.__gear.weaponBoxes, PROJ_MESH
if (typeof window !== 'undefined') window.__gear = { WPN, PROJ_MESH, weaponBoxes };
// Hook für 41_combat.js drawProjectiles: zeichnet Geschosse als Mesh. true = erledigt.
function drawProjMesh(R, p, yaw, pitch) {
  let id = null, tint = null, sc = 1;
  if (p.kind === 'arrow') { id = p.glow > 0.6 ? PROJ_MESH.pfeil_feuer : PROJ_MESH.pfeil; tint = p.arrowCol; }
  else if (p.kind === 'bolt') { id = PROJ_MESH.bolzen; tint = p.arrowCol; sc = 1.05; }
  else if (p.kind === 'axe' || p.kind === 'wurfaxt') id = PROJ_MESH.wurfaxt;
  else if (p.kind === 'icicle' || p.kind === 'eiszapfen' || p.kind === 'frost') id = PROJ_MESH.eiszapfen;
  else if (p.kind === 'bone' || p.kind === 'knochen') id = PROJ_MESH.knochen;
  else if (p.kind === 'thorn' || p.kind === 'dorn') id = PROJ_MESH.dorn;
  else return false;
  const m = R.tmpM; M4.identity(m); M4.translate(m, p.x, p.y, p.z); M4.rotateY(m, yaw); M4.rotateX(m, pitch);
  if (id === PROJ_MESH.wurfaxt || id === PROJ_MESH.knochen) M4.rotateZ(m, G.time * 14);
  if (sc !== 1) M4.scale(m, sc, sc, sc);
  const t = (id === PROJ_MESH.pfeil || id === PROJ_MESH.bolzen) && tint ? [Math.min(1, tint[0] * 1.5 + 0.3), Math.min(1, tint[1] * 1.5 + 0.3), Math.min(1, tint[2] * 1.5 + 0.3)] : [1, 1, 1];
  return R.pushMesh(id, m, t[0], t[1], t[2], p.glow || 0);
}
