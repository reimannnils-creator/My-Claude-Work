// Requisiten-Paket: Truhen (normal, gold, verflucht) – Korpus, Deckel (Gelenk am Ursprung), Schatz, Auge, Ketten.
// Maße (Truhenkoordinaten, Ursprung Boden-Mitte, Vorderseite +Z):
//   Korpus 1.06 x 0.62 x 0.70, Deckelgelenk bei (0, 0.62, -0.35), Deckel 0.27 hoch.

function pkChestTheme(kind) {
  if (kind === 'gold') return {
    kind, wood: '#2f56b8', woodMat: 'fabric', wood2: '#f2c443', rimMat: 'gold', lining: '#6a1424', liningMat: 'fabric',
    metal: '#e9b532', metalMat: 'ornate', trim: '#fff1a8', trimMat: 'gold', gem: '#ff3a5a', gem2: '#46b4ff',
  };
  if (kind === 'cursed') return {
    kind, wood: '#3e2b4a', woodMat: 'plank', wood2: '#57406a', rimMat: 'plank', lining: '#120a18', liningMat: 'wood',
    metal: '#2b2533', metalMat: 'metal', trim: '#e3d7bd', trimMat: 'bone', gem: '#c45cff', glow: '#c45cff',
  };
  return {
    kind: 'normal', wood: '#a0632f', woodMat: 'plank', wood2: '#c07c3c', rimMat: 'plank', lining: '#3b2516', liningMat: 'wood',
    metal: '#4e535d', metalMat: 'metal', trim: '#dcaa45', trimMat: 'gold', gem: '#3ad07a',
  };
}
const PK_CHEST = { W: 1.06, D: 0.7, y0: 0.07, yT: 0.62, lidW: 1.08, lidD: 0.72, rim: 0.07, ah: 0.2 };

function pkChestBody(m, T) {
  const W = 1.06, D = 0.7, y0 = 0.07, yT = 0.62, H = yT - y0;
  const gold = T.kind === 'gold', cursed = T.kind === 'cursed';
  // Füße
  pkC(m, T.metal, T.metalMat);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    m.save().t(sx * (W / 2 - 0.08), 0, sz * (D / 2 - 0.08));
    if (gold) { m.t(0, 0.055, 0).sphere(0.075, { seg: 8, rings: 5 }); }
    else if (cursed) { pkC(m, T.trim, T.trimMat); m.ry(sx * sz > 0 ? 0.6 : -0.6); for (const k of [-1, 0, 1]) m.save().t(k * 0.045, 0.02, 0.05).rx(1.2).cone(0.025, 0.11, 5).restore(); m.t(0, 0.04, 0).sphere(0.06, { seg: 7, rings: 4 }); pkC(m, T.metal, T.metalMat); }
    else m.t(0, y0 / 2 + 0.005, 0).box(0.16, y0 + 0.01, 0.16, { bevel: 0.025 });
    m.restore();
  }
  // Korpus (oben offen) + Innenfutter
  pkC(m, T.wood, T.woodMat); m.save().t(0, y0 + H / 2, 0).box(W, H, D, { bevel: 0.025, skipTop: true }).restore();
  pkC(m, T.lining, T.liningMat); m.save().t(0, y0 + 0.05 + (H - 0.06) / 2, 0).box(W - 0.09, H - 0.06, D - 0.09, { skipTop: true }).restore();
  // Randbretter
  pkC(m, T.wood2, T.rimMat);
  for (const sz of [-1, 1]) m.save().t(0, yT - 0.012, sz * (D / 2 - 0.0225)).box(W, 0.03, 0.05).restore();
  for (const sx of [-1, 1]) m.save().t(sx * (W / 2 - 0.0225), yT - 0.012, 0).box(0.05, 0.03, D - 0.09).restore();
  // Eckbeschläge
  pkC(m, T.metal, T.metalMat);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.save().t(sx * (W / 2 - 0.03), y0 + H / 2, sz * (D / 2 - 0.03)).box(0.1, H + 0.02, 0.1, { bevel: 0.022 }).restore();
  // Bänder rundum
  for (const y of [y0 + 0.07, yT - 0.07]) m.save().t(0, y, 0).box(W + 0.024, 0.055, D + 0.024, { skipTop: true, skipBottom: true }).restore();
  // senkrechte Beschläge vorne/hinten
  for (const sx of [-0.28, 0.28]) for (const sz of [-1, 1]) m.save().t(sx, y0 + H / 2, sz * (D / 2 + 0.012)).box(0.085, H, 0.022).restore();
  // Nieten (vorne)
  for (const sx of [-0.28, 0.28]) for (const y of [y0 + 0.07, yT - 0.07]) pkRivet(m, sx, y, D / 2 + 0.026, 0.024, 'z');
  // Griffe an den Seiten
  for (const sx of [-1, 1]) {
    m.save().t(sx * (W / 2 + 0.02), yT - 0.2, 0).box(0.025, 0.1, 0.2, { bevel: 0.008 }).restore();
    m.save().t(sx * (W / 2 + 0.045), yT - 0.25, 0).rz(Math.PI / 2).rx(0.25 * sx).torus(0.08, 0.016, 10, 4).restore();
  }
  // Schloss
  if (cursed) {
    // Augenhöhle aus Knochen, darin sitzt das (separat gezeichnete) Auge
    pkC(m, '#0c0610', -1); m.save().t(0, yT - 0.2, D / 2 + 0.01).rx(Math.PI / 2).cyl(0.085, 0.085, 0.02, 12).restore();
    pkC(m, T.trim, T.trimMat); m.save().t(0, yT - 0.2, D / 2 + 0.025).rx(Math.PI / 2).torus(0.095, 0.028, 14, 5).restore();
    for (const k of [-1, 1]) m.save().t(k * 0.13, yT - 0.2, D / 2 + 0.03).rz(k * -0.5).cone(0.03, 0.12, 5).restore();
    // violette Runenrisse vorne
    pkC(m, T.glow, -1, 1.4);
    for (const [gx, gs] of [[-0.42, 3], [0.42, 8]]) { m.save().t(gx, y0 + H * 0.45, D / 2 + 0.014); pkGlyph(m, gs, 0.12, 0.2, 0.012); m.restore(); }
  } else {
    pkC(m, T.trim, T.trimMat);
    m.save().t(0, yT - 0.17, D / 2 + 0.014); m.extrude([[-0.1, 0.11], [0.1, 0.11], [0.11, -0.02], [0, -0.13], [-0.11, -0.02]], 0.028); m.restore();
    pkC(m, '#120d0b', -1);
    m.save().t(0, yT - 0.155, D / 2 + 0.03).rx(Math.PI / 2).cyl(0.022, 0.022, 0.006, 8).restore();
    m.save().t(0, yT - 0.19, D / 2 + 0.03).box(0.018, 0.05, 0.006).restore();
    if (gold) {
      // Edelsteine: groß über dem Schloss, klein auf den Eckbeschlägen
      pkC(m, T.gem, 'gem', 0.5); m.save().t(0, y0 + 0.17, D / 2 + 0.03).s(1, 1, 0.55).sphere(0.05, { seg: 8, rings: 5 }).restore();
      pkC(m, T.gem2, 'gem', 0.5);
      for (const sx of [-1, 1]) m.save().t(sx * (W / 2 - 0.03), y0 + H / 2, D / 2 + 0.025).s(1, 1, 0.5).sphere(0.032, { seg: 6, rings: 4 }).restore();
      // goldene Zierranken auf den Stoffflächen
      pkC(m, T.metal, T.metalMat);
      for (const sx of [-1, 1]) m.save().t(sx * 0.42, y0 + H * 0.5, D / 2 + 0.006).rx(Math.PI / 2).torus(0.07, 0.012, 12, 3).restore();
    }
  }
  m.shadeByHeight(0, yT, 0.3);
}

function pkChestLid(m, T) {
  const W = 1.08, D = 0.72, rim = 0.07, ah = 0.2;
  const gold = T.kind === 'gold', cursed = T.kind === 'cursed';
  // Unterseite (sichtbar beim Öffnen)
  pkC(m, T.lining, T.liningMat); m.save().t(0, -0.003, D / 2).rx(Math.PI).plane(W - 0.03, D - 0.03).restore();
  // Rahmen + Wölbung
  pkC(m, T.wood, T.woodMat); m.save().t(0, rim / 2, D / 2).box(W, rim, D, { bevel: 0.02, skipBottom: true }).restore();
  pkC(m, gold ? T.wood : T.wood2, T.woodMat); m.save().t(0, rim - 0.004, D / 2); pkArch(m, W - 0.02, D - 0.02, ah, 12); m.restore();
  // Beschläge
  pkC(m, T.metal, T.metalMat);
  m.save().t(0, 0.022, D / 2).box(W + 0.022, 0.04, D + 0.022, { skipTop: true, skipBottom: true }).restore();
  for (const sx of [-0.28, 0.28]) {
    m.save().t(sx, rim - 0.004, D / 2); pkArch(m, 0.085, D + 0.026, ah + 0.018, 12); m.restore();
    for (const sz of [0, 1]) m.save().t(sx, rim / 2, sz * D + (sz ? 0.012 : -0.012)).box(0.085, rim, 0.022).restore();
    pkRivet(m, sx, rim * 0.5, D + 0.024, 0.022, 'z');
  }
  for (const sx of [-1, 1]) { m.save().t(sx * (W / 2 - 0.02), rim - 0.004, D / 2); pkArch(m, 0.04, D + 0.02, ah + 0.012, 12); m.restore(); }
  if (!cursed) {
    // Überfall-Lasche über dem Schloss
    pkC(m, T.trim, T.trimMat); m.save().t(0, -0.025, D + 0.016).box(0.1, 0.14, 0.024, { bevel: 0.01 }).restore();
    pkRivet(m, 0, 0.02, D + 0.03, 0.02, 'z');
  }
  if (gold) {
    // Krone als Zierde oben
    const top = rim + ah + 0.01;
    pkC(m, T.metal, T.metalMat); m.save().t(0, top, D / 2).cyl(0.11, 0.12, 0.07, 12, { caps: true }).restore();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.save().t(Math.cos(a) * 0.1, top + 0.07, D / 2 + Math.sin(a) * 0.1).cone(0.03, 0.09, 5).restore(); }
    pkC(m, T.gem, 'gem', 0.6); m.save().t(0, top + 0.1, D / 2).sphere(0.045, { seg: 8, rings: 5 }).restore();
    pkC(m, T.gem2, 'gem', 0.5); for (const sx of [-0.28, 0.28]) m.save().t(sx, rim + ah * 0.98 + 0.02, D / 2).sphere(0.03, { seg: 6, rings: 4 }).restore();
    // goldene Stirnplatte vorne
    pkC(m, T.metal, T.metalMat); m.save().t(0, rim / 2, D + 0.006).box(0.34, rim * 0.8, 0.012).restore();
  }
  if (cursed) {
    // Hörner an den vorderen Ecken, Stacheln auf den Bändern
    pkC(m, T.trim, T.trimMat);
    for (const sx of [-1, 1]) m.tube([[sx * 0.46, rim + 0.02, D - 0.06], [sx * 0.56, rim + 0.12, D - 0.02], [sx * 0.6, rim + 0.26, D - 0.1], [sx * 0.55, rim + 0.36, D - 0.2]], (t) => 0.05 * (1 - t) + 0.006, 6);
    for (const sx of [-0.28, 0.28]) for (const a of [0.55, 1.57, 2.6]) { const p = pkArchPt(D + 0.026, ah + 0.018, a); m.save().t(sx, rim - 0.004 + p[1], D / 2 + p[0]).rx(Math.atan2(p[2], p[3])).cone(0.025, 0.08, 5).restore(); }
    const g = pkArchPt(D - 0.02, ah, 2.25);
    pkC(m, T.glow, -1, 1.4); m.save().t(0, rim - 0.004 + g[1], D / 2 + g[0]).rx(Math.atan2(-g[3], g[2])); pkGlyph(m, 21, 0.14, 0.12, 0.02); m.restore();
  }
}

// Schatz im Inneren (Ursprung Boden der Innenseite)
function pkChestTreasure(m, T) {
  const r = RNG(T.kind === 'gold' ? 9 : T.kind === 'cursed' ? 13 : 5);
  const hx = 0.47, hz = 0.29, hy = T.kind === 'gold' ? 0.28 : 0.2;
  pkC(m, '#f3c645', 'gold', 0.12); m.save().s(hx / 0.42, hy / 0.42, hz / 0.42).sphere(0.42, { seg: 12, rings: 4, hemi: true, noise: 0.22, seed: 4 }).restore();
  const n = T.kind === 'gold' ? 12 : 8;
  pkC(m, '#ffd85a', 'gold', 0.18);
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * hx * 1.5, z = (r() - 0.5) * hz * 1.5, q = 1 - (x / hx) ** 2 - (z / hz) ** 2;
    if (q <= 0.05) continue;
    m.save().t(x, Math.sqrt(q) * hy + 0.004, z).rx((r() - 0.5) * 1.2).rz((r() - 0.5) * 1.2).cyl(0.055, 0.055, 0.012, 10).restore();
  }
  pkC(m, T.gem, 'gem', 0.7); m.save().t(0.12, hy * 0.75, 0.04).rz(0.4).crystal(0.05, 0.16).restore();
  if (T.kind === 'gold') {
    pkC(m, T.gem2, 'gem', 0.7); m.save().t(-0.2, hy * 0.6, -0.05).rz(-0.5).crystal(0.04, 0.13).restore();
    // kleine Krone auf dem Haufen
    pkC(m, '#ffd040', 'gold', 0.15); m.save().t(-0.05, hy * 0.92, 0.02).rz(0.25).rx(-0.2).cyl(0.075, 0.08, 0.06, 10, { caps: false });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.save().t(Math.cos(a) * 0.075, 0.06, Math.sin(a) * 0.075).cone(0.022, 0.06, 4).restore(); }
    m.restore();
  }
  if (T.kind === 'cursed') {
    // kleiner Schädel
    pkC(m, '#e8dcc4', 'bone'); m.save().t(-0.18, hy * 0.7, 0.04).rz(0.3);
    m.sphere(0.07, { seg: 8, rings: 6 }); m.save().t(0, -0.05, 0.02).box(0.07, 0.04, 0.06, { bevel: 0.01 }).restore();
    pkC(m, '#120814', -1); for (const k of [-1, 1]) m.save().t(k * 0.026, 0.0, 0.058).s(1, 1, 0.5).sphere(0.018, { seg: 6, rings: 3 }).restore();
    m.restore();
  }
}

// Auge des verfluchten Schlosses (Ursprung Augenmitte, Blick +Z)
function pkCursedEye(m) {
  pkC(m, '#f1e8f2', 'smooth'); m.sphere(0.072, { seg: 12, rings: 8 });
  pkC(m, '#b44cff', -1, 1.6); m.save().t(0, 0, 0.052).s(1, 1, 0.45).sphere(0.04, { seg: 10, rings: 6 }).restore();
  pkC(m, '#ffe0ff', -1, 2.2); m.save().t(0.014, 0.014, 0.07).sphere(0.008, { seg: 5, rings: 3 }).restore();
  pkC(m, '#0a040c', -1); m.save().t(0, 0, 0.066).s(0.45, 1, 0.4).sphere(0.024, { seg: 8, rings: 4 }).restore();
}

// Ketten um die verfluchte Truhe (zwei Schlaufen über Korpus und Deckel)
function pkCursedChains(m) {
  const D = 0.7, yT = 0.62;
  pkC(m, '#4a3d58', 'chain', 0.25);
  for (const x of [-0.17, 0.17]) {
    const pts = [[x, 0.1, D / 2 + 0.05], [x, yT + 0.03, D / 2 + 0.06]];
    for (let i = 1; i < 8; i++) { const a = Math.PI - i / 8 * Math.PI, p = pkArchPt(D + 0.06, 0.25, a); pts.push([x, yT + 0.07 + p[1] - 0.01, p[0]]); }
    pts.push([x, yT + 0.03, -D / 2 - 0.06], [x, 0.1, -D / 2 - 0.05]);
    pkChain(m, pts, 0.1, 0.015);
  }
  // Querkette vorne mit Vorhängeschloss
  pkChain(m, [[-0.5, 0.36, D / 2 + 0.07], [-0.2, 0.3, D / 2 + 0.09], [0.2, 0.3, D / 2 + 0.09], [0.5, 0.36, D / 2 + 0.07]], 0.1, 0.015);
  pkC(m, '#3a3046', 'metal', 0.1); m.save().t(0.32, 0.22, D / 2 + 0.11).box(0.11, 0.12, 0.05, { bevel: 0.02 }).restore();
  pkC(m, '#c45cff', -1, 1.6); m.save().t(0.32, 0.22, D / 2 + 0.137).box(0.025, 0.04, 0.008).restore();
  pkC(m, '#4a3d58', 'chain', 0.25); m.save().t(0.32, 0.3, D / 2 + 0.11).rz(Math.PI / 2).rx(Math.PI / 2).torus(0.04, 0.012, 10, 4).restore();
}

for (const kind of ['normal', 'gold', 'cursed']) {
  const k = kind[0];
  regMesh('props_truhe_' + k + '_korpus', (m) => pkChestBody(m, pkChestTheme(kind)));
  regMesh('props_truhe_' + k + '_deckel', (m) => pkChestLid(m, pkChestTheme(kind)));
  regMesh('props_truhe_' + k + '_schatz', (m) => pkChestTreasure(m, pkChestTheme(kind)));
}
regMesh('props_truhe_v_auge', (m) => pkCursedEye(m));
regMesh('props_truhe_v_ketten', (m) => pkCursedChains(m));
