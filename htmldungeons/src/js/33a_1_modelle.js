// Missions-Modelle (Paket „missions“, Präfix mis_): Leuchtfeuer-Turm, Ritual-Totems, Feuerschalen, Brücke, Schatzkarren,
// Rätselsäulen, Pferch, Fallen, Siegeltore, Sammelobjekte, zerbrechliche Kisten/Fässer, Arena- und Ereignis-Requisiten.
// Alle Meshes werden beim ersten Gebrauch einmal gebaut und danach nur noch instanziert (R.pushMeshAt).

// ---------- kleine Bauhelfer ----------
function misRing(m, R, y, r = 0.035, seg = 14) { m.save().t(0, y, 0); m.torus(R, r, seg, 5); m.restore(); }
function misCandle(m, x, z, h = 0.22, y = 0) {
  m.save().t(x, y, z);
  m.color('#efe4c4', 0).mat('smooth'); m.cyl(0.045, 0.04, h, 6);
  m.color('#d8c8a0', 0); m.save().t(0, h * 0.55, 0.035).s(0.6, 1.4, 0.6); m.sphere(0.03, { seg: 4, rings: 3 }); m.restore(); // Wachstropfen
  m.color('#ffd27a', 2.4).mat(-1); m.save().t(0, h + 0.05, 0); m.sphere(0.035, { seg: 5, rings: 4, sy: 1.7 }); m.restore();
  m.restore();
}
function misRivet(m, x, y, z, r = 0.03) { m.save().t(x, y, z); m.sphere(r, { seg: 5, rings: 3 }); m.restore(); }
// Band zwischen zwei Linienzügen (für Mond, Welle): pts außen/innen in XY, Tiefe entlang Z
function misStrip(m, outer, inner, depth = 0.05) {
  const z0 = -depth / 2, z1 = depth / 2;
  for (let i = 0; i < outer.length - 1; i++) {
    const a = outer[i], b = outer[i + 1], c = inner[i + 1], d = inner[i];
    m.quadFlat([a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1], [d[0], d[1], z1]);
    m.quadFlat([d[0], d[1], z0], [c[0], c[1], z0], [b[0], b[1], z0], [a[0], a[1], z0]);
    m.quadFlat([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]);
    m.quadFlat([c[0], c[1], z0], [d[0], d[1], z0], [d[0], d[1], z1], [c[0], c[1], z1]);
  }
  const e0 = [outer[0], inner[0]], e1 = [outer[outer.length - 1], inner[inner.length - 1]];
  for (const [a, b] of [e0, e1]) m.quadFlat([a[0], a[1], z0], [a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0]);
}
function misPoly(n, r, ph = 0) { const out = []; for (let i = 0; i < n; i++) { const a = ph + i / n * TAU; out.push([Math.cos(a) * r, Math.sin(a) * r]); } return out; }
// Kleines Banner (hängt von y nach unten, unten flattert es)
function misBanner(m, x, y, z, w, h, col, emblem, emCol) {
  m.save().t(x, y, z);
  m.color(col, 0).mat('fabric').wind(0.9);
  m.save().s(1, -1, 1); m.card(w, h, { bend: 0.06, windTop: 0.9 }); m.restore();
  // Zackenkante unten
  m.save().t(0, -h, 0); m.s(1, -1, 1); for (let i = 0; i < 3; i++) { const xx = -w / 2 + w / 6 + i * w / 3; m.triFlat([xx - w / 6, 0, 0.06], [xx + w / 6, 0, 0.06], [xx, 0.16, 0.06]); } m.restore();
  if (emblem) { m.color(emCol || '#f2c040', 0.35).mat('gold').wind(0.6); m.save().t(0, -h * 0.42, 0.035); m.rx(Math.PI / 2); m.cyl(w * 0.22, w * 0.22, 0.02, 10); m.restore(); }
  m.wind(0);
  m.restore();
}

// ---------- Leuchtfeuer-Turm (Ziel „verteidigen“) ----------
regMesh('mis_leuchtturm', (m) => {
  // Stufensockel aus behauenem Stein
  m.color('#857f75', 0).mat('cobble'); m.cyl(1.5, 1.42, 0.26, 8, { flat: true });
  m.color('#968f84').mat('stone'); m.save().t(0, 0.26, 0); m.cyl(1.2, 1.12, 0.28, 8, { flat: true }); m.restore();
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * TAU, rr = 1.3;
    m.save().t(Math.cos(a) * rr, 0.36, Math.sin(a) * rr).ry(-a + Math.PI / 2);
    m.color(['#8d877c', '#7c766c', '#9a9388'][i % 3]).mat('stone'); m.box(0.5, 0.2, 0.26, { bevel: 0.05 });
    m.restore();
  }
  // Runenplatten (glimmen golden)
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + Math.PI / 8;
    m.save().t(Math.cos(a) * 1.13, 0.4, Math.sin(a) * 1.13).ry(-a + Math.PI / 2);
    m.color('#ffd27a', 0.9).mat('rune'); m.box(0.26, 0.14, 0.03);
    m.restore();
  }
  // Steinsäule (gedrechselt)
  m.color('#a29b8f', 0).mat('brick');
  m.save().t(0, 0.54, 0); m.lathe([[0.66, 0], [0.6, 0.14], [0.46, 0.28], [0.4, 0.5], [0.37, 1.55], [0.44, 1.7], [0.52, 1.86], [0.52, 1.98]], 10); m.restore();
  // Metallbänder
  m.color('#585c63').mat('metal'); misRing(m, 0.4, 1.25, 0.045); misRing(m, 0.385, 1.95, 0.045);
  // Holzstreben schräg nach oben
  m.color('#6b4a2b').mat('wood');
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + Math.PI / 4;
    const c = Math.cos(a), s = Math.sin(a);
    m.tube([[c * 0.98, 0.55, s * 0.98], [c * 0.82, 1.3, s * 0.82], [c * 0.6, 2.1, s * 0.6], [c * 0.52, 2.55, s * 0.52]], (t) => 0.085 - t * 0.02, 7);
    m.color('#585c63').mat('metal'); misRivet(m, c * 0.82, 1.3, s * 0.82, 0.05); m.color('#6b4a2b').mat('wood');
  }
  // Feuerschale
  m.color('#4b4f56').mat('metal');
  m.save().t(0, 2.5, 0); m.lathe([[0.2, 0], [0.55, 0.08], [0.82, 0.3], [0.9, 0.44], [0.84, 0.47], [0.6, 0.26], [0.0, 0.2]], 14); m.restore();
  m.color('#c09a50').mat('gold'); misRing(m, 0.88, 2.95, 0.05, 18);
  // Zacken am Rand
  m.color('#4b4f56').mat('metal');
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.save().t(Math.cos(a) * 0.86, 2.94, Math.sin(a) * 0.86).rz(Math.cos(a) * -0.35).rx(Math.sin(a) * 0.35); m.cone(0.07, 0.28, 5); m.restore(); }
  // Glut
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.15 + (i % 3) * 0.17; m.color(i % 2 ? '#3a2620' : '#2e1e18', 0).mat('stone'); m.save().t(Math.cos(a) * r, 2.82, Math.sin(a) * r); m.rock(0.13, { seed: 20 + i }); m.restore(); }
  m.color('#ff8a3a', 1.6).mat(-1); for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.4, r = 0.1 + (i % 2) * 0.25; m.save().t(Math.cos(a) * r, 2.86, Math.sin(a) * r); m.sphere(0.07, { seg: 5, rings: 3 }); m.restore(); }
  m.color('#000000', 0);
  // Querbalken mit Lichtwacht-Bannern (blau mit goldener Sonne)
  m.color('#5a3e24').mat('wood'); m.save().t(0, 2.32, 0); m.box(2.3, 0.12, 0.14, { bevel: 0.03 }); m.restore();
  m.color('#585c63').mat('metal'); m.save().t(-1.1, 2.32, 0); m.box(0.08, 0.18, 0.18); m.restore(); m.save().t(1.1, 2.32, 0); m.box(0.08, 0.18, 0.18); m.restore();
  misBanner(m, -0.85, 2.26, 0.09, 0.46, 1.05, '#2a4a8e', true, '#f2c040');
  misBanner(m, 0.85, 2.26, 0.09, 0.46, 1.05, '#2a4a8e', true, '#f2c040');
  misBanner(m, -0.85, 2.26, -0.09, 0.46, 1.05, '#24407a', false);
  misBanner(m, 0.85, 2.26, -0.09, 0.46, 1.05, '#24407a', false);
  // Kerzen und Opfergaben am Sockel
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; misCandle(m, Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0.16 + (i % 3) * 0.06, 0.54); }
  m.color('#c8a060', 0).mat('wicker'); m.save().t(0.95, 0.54, 0.5); m.cyl(0.16, 0.2, 0.18, 8); m.restore();
  m.color('#d24a3a').mat('smooth'); for (let i = 0; i < 3; i++) { m.save().t(0.9 + i * 0.07, 0.75, 0.48 + (i % 2) * 0.06); m.sphere(0.06, { seg: 6, rings: 4 }); m.restore(); }
  m.shadeByHeight(0, 1.0, 0.35);
});
regMesh('mis_leuchtturm_kristall', (m) => {
  m.color('#ffe6a0', 1.7).mat('crystal');
  m.save().t(0, -0.45, 0); m.crystal(0.2, 0.9, { seg: 6 }); m.restore();
  m.save().t(0, 0.1, 0).rx(Math.PI); m.crystal(0.16, 0.55, { seg: 6 }); m.restore();
  m.color('#fff4d0', 1.2);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.save().t(Math.cos(a) * 0.3, -0.1, Math.sin(a) * 0.3).rz(Math.cos(a) * 0.5).rx(Math.sin(a) * -0.5); m.crystal(0.07, 0.32); m.restore(); }
});

// ---------- Ritual-Totem (Ziel „ritual“) ----------
regMesh('mis_ritualtotem', (m) => {
  // Sockel aus dunklen Steinen und Kristallsplittern
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.2; m.color(i % 2 ? '#3e3846' : '#4a4452', 0).mat('stone'); m.save().t(Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55); m.rock(0.32, { seed: 40 + i, sy: 0.6 }); m.restore(); }
  m.color('#b050ff', 1.1).mat('crystal');
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.7; m.save().t(Math.cos(a) * 0.72, 0.05, Math.sin(a) * 0.72).rz(Math.cos(a) * -0.45).rx(Math.sin(a) * 0.45); m.crystal(0.08, 0.5 + (i % 2) * 0.25); m.restore(); }
  // Pfahl
  m.color('#4a3426', 0).mat('bark'); m.cyl(0.3, 0.24, 3.0, 9, { rings: 5, noise: 0.16, seed: 3 });
  // Geschnitzte Fratzen
  const faces = [[0.75, '#6a4a30', 0], [1.55, '#5e4028', 0.5], [2.35, '#6e5034', -0.4]];
  for (const [y, col, ry] of faces) {
    m.save().t(0, y, 0).ry(ry);
    m.color(col, 0).mat('wood'); m.box(0.64, 0.58, 0.6, { bevel: 0.07 });
    // Brauen (Keil) und Augen (glühend)
    m.color('#3a2818'); m.save().t(0, 0.14, 0.29).rx(-0.3); m.box(0.5, 0.08, 0.1); m.restore();
    m.color('#d060ff', 1.8).mat(-1); m.save().t(-0.14, 0.05, 0.305); m.box(0.12, 0.07, 0.03); m.restore(); m.save().t(0.14, 0.05, 0.305); m.box(0.12, 0.07, 0.03); m.restore();
    m.color('#1a1010', 0).mat(-1); m.save().t(0, -0.15, 0.305); m.box(0.32, 0.1, 0.03); m.restore();
    m.color('#e8dcc0').mat('bone'); for (const zx of [-0.11, -0.04, 0.04, 0.11]) { m.save().t(zx, -0.12, 0.31); m.cone(0.025, -0.06, 4); m.restore(); }
    // Ohren/Flügel
    m.color(col).mat('wood'); m.save().t(-0.38, 0.05, 0).rz(0.4); m.box(0.16, 0.3, 0.12); m.restore(); m.save().t(0.38, 0.05, 0).rz(-0.4); m.box(0.16, 0.3, 0.12); m.restore();
    m.restore();
  }
  // Seilwicklungen mit Federn
  m.color('#8a6a44', 0).mat('rope'); misRing(m, 0.29, 1.12, 0.04); misRing(m, 0.27, 1.95, 0.04);
  m.color('#2a2030').mat('feather').wind(0.7);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.3; m.save().t(Math.cos(a) * 0.3, 1.1, Math.sin(a) * 0.3).ry(-a + Math.PI / 2).s(1, -1, 1); m.card(0.1, 0.42, { bend: 0.06, windTop: 0.8 }); m.restore(); }
  m.wind(0);
  // Hörner
  m.color('#e8dcc0').mat('bone');
  for (const sx of [-1, 1]) m.tube([[sx * 0.2, 2.75, 0], [sx * 0.55, 3.05, -0.05], [sx * 0.75, 3.45, -0.2], [sx * 0.7, 3.8, -0.38]], (t) => 0.1 * (1 - t) + 0.015, 7);
  // Schädel
  m.save().t(0, 3.08, 0.05);
  m.color('#ece2c8').mat('bone'); m.sphere(0.27, { seg: 10, rings: 7, sy: 0.92 });
  m.save().t(0, -0.2, 0.08); m.box(0.3, 0.12, 0.22, { bevel: 0.03 }); m.restore();
  m.color('#1a0a20', 0).mat(-1); m.save().t(-0.1, 0.02, 0.22); m.sphere(0.07, { seg: 6, rings: 4 }); m.restore(); m.save().t(0.1, 0.02, 0.22); m.sphere(0.07, { seg: 6, rings: 4 }); m.restore();
  m.color('#e070ff', 2.2); m.save().t(-0.1, 0.02, 0.26); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore(); m.save().t(0.1, 0.02, 0.26); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore();
  m.restore();
  m.color('#000', 0);
  // Kerzen ringsum
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.6; misCandle(m, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.14 + (i % 3) * 0.07, 0); }
  m.jitter(0.06, 7);
  m.shadeByHeight(0, 1.2, 0.4);
});

// ---------- Feuerschale (Ziel „fackeln“) ----------
regMesh('mis_feuerschale', (m) => {
  m.color('#7d776d', 0).mat('stone');
  m.lathe([[0.55, 0], [0.52, 0.12], [0.36, 0.2], [0.3, 0.32], [0.26, 0.85], [0.33, 0.95], [0.42, 1.02], [0.42, 1.08]], 10);
  m.color('#ffb050', 0.7).mat('rune'); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; m.save().t(Math.cos(a) * 0.275, 0.6, Math.sin(a) * 0.275).ry(-a + Math.PI / 2); m.box(0.1, 0.18, 0.02); m.restore(); }
  m.color('#3e4248', 0).mat('metal');
  m.save().t(0, 1.08, 0); m.lathe([[0.18, 0], [0.45, 0.05], [0.66, 0.22], [0.7, 0.34], [0.64, 0.36], [0.44, 0.18], [0, 0.14]], 12); m.restore();
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); m.tube([[c * 0.36, 0.98, s * 0.36], [c * 0.62, 1.2, s * 0.62], [c * 0.74, 1.5, s * 0.74], [c * 0.66, 1.62, s * 0.66]], (t) => 0.05 - t * 0.03, 6); }
  m.color('#c09a50').mat('gold'); misRing(m, 0.68, 1.42, 0.035, 16);
  for (let i = 0; i < 7; i++) { const a = i * 2.3, r = 0.12 + (i % 3) * 0.14; m.color(i % 2 ? '#2e2420' : '#3a2c26').mat('stone'); m.save().t(Math.cos(a) * r, 1.3, Math.sin(a) * r); m.rock(0.12, { seed: 60 + i }); m.restore(); }
  m.shadeByHeight(0, 0.6, 0.35);
});
regMesh('mis_feuerschale_glut', (m) => {
  m.color('#ff7a2a', 1.8).mat(-1);
  for (let i = 0; i < 8; i++) { const a = i * 1.7, r = 0.08 + (i % 3) * 0.13; m.save().t(Math.cos(a) * r, 1.36, Math.sin(a) * r); m.sphere(0.08, { seg: 5, rings: 3, noise: 0.3, seed: i }); m.restore(); }
  m.color('#ffd060', 2.4); m.save().t(0, 1.42, 0); m.sphere(0.16, { seg: 6, rings: 4, sy: 0.5 }); m.restore();
});

// ---------- Brücke (Ziel „bruecke“) ----------
regMesh('mis_brueckenpfosten', (m) => {
  m.color('#5e4228', 0).mat('wood'); m.cyl(0.17, 0.14, 1.7, 8, { rings: 3, noise: 0.12, seed: 5 });
  m.save().t(0, 1.7, 0); m.cone(0.15, 0.18, 8); m.restore();
  m.color('#585c63').mat('metal'); misRing(m, 0.165, 0.3, 0.03, 10); misRing(m, 0.15, 1.45, 0.03, 10);
  m.color('#a08458').mat('rope'); for (let k = 0; k < 4; k++) misRing(m, 0.17, 1.05 + k * 0.06, 0.03, 10);
  m.save().t(0.1, 1.1, 0.08); m.tube([[0, 0, 0], [0.12, -0.2, 0.08], [0.1, -0.45, 0.12]], 0.025, 5); m.restore();
  m.color('#6a6e74').mat('stone'); m.save().t(0, 0.05, 0); m.rock(0.3, { seed: 9, sy: 0.4 }); m.restore();
});
regMesh('mis_bruecke_segment', (m) => {
  // 1 m langer Abschnitt (entlang Z), 3 m breit
  const cols = ['#9a7348', '#8a6640', '#a87c4e'];
  for (let i = 0; i < 3; i++) {
    m.save().t((i - 1) * 0.04, -0.04 + (i % 2) * 0.012, -0.33 + i * 0.33).ry((i - 1) * 0.025);
    m.color(cols[i], 0).mat('plank'); m.box(3.1, 0.08, 0.29, { bevel: 0.02 });
    m.color('#585c63').mat('metal'); misRivet(m, -1.2, 0.045, 0, 0.025); misRivet(m, 1.2, 0.045, 0, 0.025);
    m.restore();
  }
  m.color('#5a3e24').mat('wood'); for (const sx of [-1.15, 1.15]) { m.save().t(sx, -0.16, 0); m.box(0.16, 0.16, 1.02); m.restore(); }
  // Geländer: Pfosten + Seile
  for (const sx of [-1.5, 1.5]) {
    m.color('#5e4228').mat('wood'); m.save().t(sx, -0.1, -0.5); m.cyl(0.055, 0.05, 1.05, 6); m.restore();
    m.color('#a08458').mat('rope');
    m.tube([[sx, 0.88, -0.5], [sx, 0.8, -0.25], [sx, 0.78, 0], [sx, 0.8, 0.25], [sx, 0.88, 0.5]], 0.03, 5, { caps: false });
    m.tube([[sx, 0.45, -0.5], [sx, 0.38, 0], [sx, 0.45, 0.5]], 0.022, 4, { caps: false });
    m.tube([[sx, 0.4, 0], [sx * 0.97, 0.15, 0], [sx * 0.95, -0.02, 0]], 0.018, 4, { caps: false });
  }
});
regMesh('mis_bruecke_kaputt', (m) => {
  // abgerissene Planken, die am Seil in die Tiefe hängen
  const pl = [[-0.9, 1.25, '#8a6640'], [0.1, 1.45, '#9a7348'], [0.95, 1.1, '#7e5c38']];
  for (const [x, a, col] of pl) {
    m.color('#a08458', 0).mat('rope'); m.tube([[x - 0.3, 0, 0], [x - 0.32, -0.25, 0.05], [x - 0.3, -0.5, 0.12]], 0.022, 4);
    m.tube([[x + 0.3, 0, 0], [x + 0.33, -0.3, 0.04], [x + 0.3, -0.62, 0.1]], 0.022, 4);
    m.save().t(x, -0.6, 0.12).rx(a).rz((x * 0.2)); m.color(col).mat('plank'); m.box(0.8, 0.07, 0.28, { bevel: 0.015 }); m.restore();
  }
  m.color('#5a3e24').mat('wood'); m.save().t(0, -0.05, 0); m.box(3.0, 0.14, 0.18); m.restore();
});
regMesh('mis_teil_planken', (m) => {
  const cols = ['#a87c4e', '#9a7348', '#8a6640', '#b08854'];
  for (let i = 0; i < 4; i++) { m.save().t((i % 2) * 0.04 - 0.02, 0.05 + i * 0.075, (i - 1.5) * 0.02).ry((i - 1.5) * 0.06); m.color(cols[i], 0).mat('plank'); m.box(1.25, 0.07, 0.24, { bevel: 0.015 }); m.restore(); }
  m.color('#a08458').mat('rope'); for (const x of [-0.38, 0.38]) { m.save().t(x, 0.17, 0).rz(Math.PI / 2).s(1, 1, 0.75); m.torus(0.19, 0.025, 12, 4); m.restore(); }
  m.color('#585c63').mat('metal'); m.save().t(0.2, 0.36, 0.05).rz(0.2); m.box(0.32, 0.05, 0.06); m.restore(); m.save().t(0.35, 0.37, 0.05); m.box(0.07, 0.12, 0.1); m.restore();
});
regMesh('mis_teil_seil', (m) => {
  m.color('#b09468', 0).mat('rope');
  for (let k = 0; k < 4; k++) { m.save().t(0, 0.06 + k * 0.08, 0); m.torus(0.3 - k * 0.015, 0.05, 16, 5); m.restore(); }
  m.tube([[0.28, 0.3, 0], [0.36, 0.18, 0.12], [0.42, 0.04, 0.3], [0.5, 0.03, 0.5]], 0.04, 5);
  m.color('#6a6e74').mat('metal'); m.save().t(0.52, 0.06, 0.55); m.torus(0.08, 0.02, 10, 4); m.restore();
});
regMesh('mis_teil_beschlag', (m) => {
  m.color('#8a6640', 0).mat('plank'); m.save().t(0, 0.25, 0); m.box(0.62, 0.5, 0.48, { bevel: 0.03 }); m.restore();
  m.color('#585c63').mat('metal');
  for (const x of [-0.31, 0.31]) { m.save().t(x, 0.25, 0); m.box(0.04, 0.52, 0.5); m.restore(); }
  m.save().t(0, 0.52, 0.0); m.box(0.5, 0.06, 0.12); m.restore();
  // herausragende Beschläge und Nägel
  for (let i = 0; i < 4; i++) { m.save().t(-0.18 + i * 0.12, 0.6, -0.08 + (i % 2) * 0.12).rz((i - 1.5) * 0.25); m.box(0.05, 0.22, 0.03); m.restore(); }
  m.color('#9aa0a8'); for (let i = 0; i < 6; i++) { m.save().t(-0.2 + i * 0.08, 0.51, 0.14); m.cyl(0.01, 0.01, 0.08, 4); m.restore(); }
  m.color('#3a3e44'); m.save().t(0.12, 0.62, -0.1).rz(1.1); m.cyl(0.03, 0.03, 0.4, 6); m.restore(); m.save().t(0.27, 0.72, -0.1); m.box(0.16, 0.08, 0.08); m.restore();
});

// ---------- Schatzkarren (Ziel „schatz“) ----------
regMesh('mis_karren', (m) => {
  m.color('#8a6640', 0).mat('plank');
  m.save().t(0, 0.78, 0); m.box(1.36, 0.1, 2.1, { bevel: 0.02 }); m.restore();
  for (const sx of [-0.66, 0.66]) { m.save().t(sx, 1.04, 0); m.color('#9a7348'); m.box(0.08, 0.44, 2.1, { bevel: 0.015 }); m.restore(); }
  for (const sz of [-1.03, 1.03]) { m.save().t(0, 1.0, sz); m.color('#7e5c38'); m.box(1.3, 0.36, 0.08, { bevel: 0.015 }); m.restore(); }
  m.color('#5a3e24').mat('wood');
  for (const sx of [-0.68, 0.68]) for (const sz of [-1.04, 1.04]) { m.save().t(sx, 1.0, sz); m.box(0.12, 0.6, 0.12); m.restore(); }
  m.color('#585c63').mat('metal');
  for (const sx of [-0.69, 0.69]) for (const sz of [-1.05, 1.05]) { m.save().t(sx, 1.26, sz); m.box(0.15, 0.08, 0.15); m.restore(); }
  for (const sz of [-0.5, 0.5]) { m.save().t(0, 1.12, sz); m.box(1.42, 0.05, 0.05); m.restore(); }
  // Achsen und Deichsel
  m.color('#4a3220').mat('wood'); for (const sz of [-0.62, 0.62]) { m.save().t(0, 0.46, sz); m.box(1.7, 0.1, 0.1); m.restore(); }
  for (const sx of [-0.42, 0.42]) m.tube([[sx, 0.74, 1.0], [sx * 0.95, 0.76, 1.6], [sx * 0.85, 0.78, 2.3]], 0.05, 6);
  m.save().t(0, 0.78, 2.25); m.box(0.9, 0.08, 0.08); m.restore();
  // Laternenstange hinten
  m.save().t(-0.66, 1.2, -1.04); m.cyl(0.035, 0.03, 0.9, 6); m.restore();
  m.save().t(-0.66, 2.08, -1.04).rz(-0.5); m.cyl(0.025, 0.025, 0.3, 5); m.restore();
  m.color('#3e4248').mat('metal'); m.save().t(-0.52, 1.88, -1.04); m.cyl(0.09, 0.07, 0.2, 6, { caps: true }); m.restore();
  m.save().t(-0.52, 2.08, -1.04); m.cone(0.11, 0.1, 6); m.restore();
  m.color('#ffd27a', 2.2).mat(-1); m.save().t(-0.52, 1.98, -1.04); m.sphere(0.06, { seg: 6, rings: 4 }); m.restore();
  m.color('#000', 0);
  // Plane hinten zusammengerollt
  m.color('#c8b890').mat('fabric'); m.save().t(0, 1.32, -0.85).rz(Math.PI / 2); m.cyl(0.13, 0.13, 1.3, 9); m.restore();
  m.color('#a08458').mat('rope'); for (const x of [-0.4, 0.4]) { m.save().t(x, 1.32, -0.85).rz(Math.PI / 2); m.torus(0.135, 0.02, 10, 4); m.restore(); }
  m.jitter(0.05, 3);
});
regMesh('mis_karren_rad', (m) => {
  m.save().rz(Math.PI / 2);
  m.color('#5a3e24', 0).mat('wood'); m.torus(0.42, 0.06, 16, 6);
  m.color('#585c63').mat('metal'); m.torus(0.46, 0.025, 16, 4);
  m.color('#6b4a2b').mat('wood'); m.save().t(0, -0.08, 0); m.cyl(0.1, 0.1, 0.16, 8); m.restore();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.save().ry(a).t(0.22, 0, 0); m.box(0.4, 0.05, 0.05); m.restore(); }
  m.restore();
});
regMesh('mis_goldhaufen', (m) => {
  m.color('#e0b030', 0.12).mat('gold'); m.save().t(0, 0.05, 0); m.sphere(0.55, { seg: 10, rings: 6, sy: 0.5, noise: 0.25, seed: 4 }); m.restore();
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996, r = 0.12 + Math.sqrt(i / 34) * 0.48, y = 0.05 + Math.sqrt(Math.max(0, 1 - (r / 0.62) ** 2)) * 0.27;
    m.save().t(Math.cos(a) * r, y, Math.sin(a) * r).rx(Math.sin(i) * 0.6).rz(Math.cos(i * 1.3) * 0.6);
    m.color(i % 4 ? '#f2c840' : '#ffd860', 0.18); m.cyl(0.075, 0.075, 0.018, 8); m.restore();
  }
  const gems = [['#e8384a', 0.25, 0.28, 0.1], ['#3a7aff', -0.22, 0.25, -0.18], ['#3adf7a', 0.05, 0.33, -0.3]];
  for (const [c, x, y, z] of gems) { m.color(c, 0.5).mat('gem'); m.save().t(x, y, z); m.sphere(0.075, { seg: 6, rings: 4, flat: true }); m.restore(); }
  // Pokal
  m.color('#f0c848', 0.15).mat('gold'); m.save().t(-0.15, 0.22, 0.2).rz(0.25); m.lathe([[0.07, 0], [0.03, 0.03], [0.025, 0.12], [0.1, 0.2], [0.11, 0.28], [0.09, 0.28]], 8); m.restore();
});
regMesh('mis_truhe_klein', (m) => {
  m.color('#7a4a2a', 0).mat('plank'); m.save().t(0, 0.2, 0); m.box(0.7, 0.4, 0.46, { bevel: 0.02 }); m.restore();
  m.save().t(0, 0.4, 0).rz(Math.PI / 2).s(1, 1, 1); m.color('#8a5a32'); m.cyl(0.23, 0.23, 0.7, 10, { caps: true }); m.restore();
  m.color('#c09a50').mat('gold'); for (const x of [-0.26, 0.26]) { m.save().t(x, 0.32, 0); m.box(0.06, 0.5, 0.5); m.restore(); }
  m.save().t(0, 0.36, 0.24); m.box(0.12, 0.14, 0.04); m.restore();
});

// ---------- Rätselsäulen (Ziel „raetsel“) ----------
regMesh('mis_raetselsaeule', (m) => {
  m.color('#8a8a96', 0).mat('marble');
  m.lathe([[0.6, 0], [0.58, 0.1], [0.48, 0.16], [0.46, 0.26], [0.4, 0.3]], 8);
  m.save().t(0, 1.25, 0); m.box(0.62, 1.9, 0.62, { bevel: 0.05 }); m.restore();
  m.color('#9a9aa8'); m.save().t(0, 2.27, 0); m.box(0.82, 0.18, 0.82, { bevel: 0.04 }); m.restore();
  m.save().t(0, 2.36, 0); m.cyl(0.42, 0.001, 0.4, 4, { flat: true }); m.restore();
  // Vertiefung für das Symbol
  m.color('#2a2a34').mat('stone'); m.save().t(0, 1.5, 0.3); m.box(0.48, 0.48, 0.04); m.restore();
  m.color('#b4a070').mat('gold'); m.save().t(0, 1.5, 0.31).rx(Math.PI / 2); m.torus(0.27, 0.025, 16, 4); m.restore();
  // Rillen an den Seiten
  m.color('#6a6a78').mat('stone'); for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { m.save().t(sx * 0.315, 0.7 + k * 0.5, 0); m.box(0.02, 0.3, 0.3); m.restore(); }
  // Moos am Fuß
  m.color('#5a7a3a').mat('moss'); for (let i = 0; i < 4; i++) { const a = i * 1.7; m.save().t(Math.cos(a) * 0.45, 0.28, Math.sin(a) * 0.45); m.sphere(0.12, { seg: 5, rings: 3, sy: 0.4, noise: 0.4, seed: i }); m.restore(); }
  m.shadeByHeight(0, 1.0, 0.3);
});
regMesh('mis_symbol_sonne', (m) => {
  m.color('#ffffff', 0).mat(-1);
  m.extrude(misPoly(12, 0.09), 0.05);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const c = Math.cos(a), s = Math.sin(a), px = -s, py = c; m.extrude([[c * 0.12 + px * 0.035, s * 0.12 + py * 0.035], [c * 0.2, s * 0.2], [c * 0.12 - px * 0.035, s * 0.12 - py * 0.035]], 0.04); }
});
regMesh('mis_symbol_mond', (m) => {
  m.color('#ffffff', 0).mat(-1);
  const o = [], i2 = [];
  for (let k = 0; k <= 12; k++) { const a = -2.2 + k / 12 * 4.4; o.push([Math.cos(a + Math.PI) * 0.18, Math.sin(a + Math.PI) * 0.18]); const b = -1.75 + k / 12 * 3.5; i2.push([Math.cos(b + Math.PI) * 0.14 + 0.08, Math.sin(b + Math.PI) * 0.14]); }
  misStrip(m, o, i2, 0.05);
});
regMesh('mis_symbol_stern', (m) => {
  m.color('#ffffff', 0).mat(-1);
  const pts = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i / 10 * TAU, r = i % 2 ? 0.08 : 0.2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  m.extrude(pts, 0.05);
});
regMesh('mis_symbol_welle', (m) => {
  m.color('#ffffff', 0).mat(-1);
  for (const yo of [0.07, -0.07]) {
    const o = [], i2 = [];
    for (let k = 0; k <= 14; k++) { const x = -0.2 + k / 14 * 0.4, y = yo + Math.sin(k / 14 * TAU * 1.25) * 0.045; o.push([x, y + 0.025]); i2.push([x, y - 0.025]); }
    misStrip(m, o, i2, 0.05);
  }
});
regMesh('mis_symbol_blatt', (m) => {
  m.color('#ffffff', 0).mat(-1);
  const pts = []; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; pts.push([Math.cos(a) * 0.09, Math.sin(a) * 0.2]); }
  m.save().rz(-0.6); m.extrude(pts, 0.05); m.save().t(0, -0.27, 0); m.box(0.025, 0.14, 0.04); m.restore(); m.restore();
});
regMesh('mis_sequenzstein', (m) => {
  m.color('#77737f', 0).mat('stone'); m.save().t(0, 0.22, 0); m.box(1.3, 0.44, 0.9, { bevel: 0.06 }); m.restore();
  m.color('#8a8692').mat('marble'); m.save().t(0, 0.5, 0); m.box(1.1, 0.14, 0.75, { bevel: 0.04 }); m.restore();
  m.color('#5a5662').mat('stone'); m.save().t(0, 0.72, -0.1); m.box(0.9, 0.36, 0.2, { bevel: 0.04 }); m.restore();
  // Halter + Kugel
  m.color('#b49a60').mat('gold'); m.save().t(0, 0.64, 0.12); m.cyl(0.14, 0.18, 0.08, 10); m.restore();
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; m.tube([[Math.cos(a) * 0.15, 0.7, 0.12 + Math.sin(a) * 0.15], [Math.cos(a) * 0.2, 0.85, 0.12 + Math.sin(a) * 0.2], [Math.cos(a) * 0.12, 0.98, 0.12 + Math.sin(a) * 0.12]], 0.018, 4); }
  m.color('#a0e0ff', 0.9).mat('crystal'); m.save().t(0, 0.9, 0.12); m.sphere(0.17, { seg: 10, rings: 7 }); m.restore();
  // fünf Symbolmulden in der Rückwand
  m.color('#3a3644', 0).mat(-1); for (let i = 0; i < 5; i++) { m.save().t(-0.32 + i * 0.16, 0.76, 0.0); m.box(0.1, 0.1, 0.02); m.restore(); }
  m.shadeByHeight(0, 0.6, 0.3);
});

// ---------- Pferch mit Gefangenen (Ziel „geleit“) ----------
regMesh('mis_pferch', (m) => {
  const R = 1.9, n = 20;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + Math.PI / 2;
    if (Math.abs(angDiff(a, Math.PI / 2)) < 0.42) continue; // Tor bei +Z
    const h = 1.65 + ((i * 7) % 5) * 0.08;
    m.save().t(Math.cos(a) * R, 0, Math.sin(a) * R).rz(Math.cos(a) * 0.04).rx(-Math.sin(a) * 0.04);
    m.color(['#6b4a2b', '#5e4026', '#735034'][i % 3], 0).mat('bark'); m.cyl(0.13, 0.12, h, 7, { noise: 0.12, seed: i });
    m.color('#a88a62').mat('wood'); m.save().t(0, h, 0); m.cone(0.12, 0.26, 7); m.restore();
    m.restore();
  }
  m.color('#a08458').mat('rope');
  for (const y of [0.45, 1.3]) { m.save().t(0, y, 0); for (let k = 0; k < 18; k++) { const a0 = k / 18 * TAU + Math.PI / 2, a1 = (k + 1) / 18 * TAU + Math.PI / 2; if (Math.abs(angDiff(a0, Math.PI / 2)) < 0.4 || Math.abs(angDiff(a1, Math.PI / 2)) < 0.4) continue; m.tube([[Math.cos(a0) * (R + 0.12), 0, Math.sin(a0) * (R + 0.12)], [Math.cos(a1) * (R + 0.12), 0, Math.sin(a1) * (R + 0.12)]], 0.03, 4, { caps: false }); } m.restore(); }
  // Torpfosten
  m.color('#4a3220').mat('wood'); for (const sx of [-0.78, 0.78]) { m.save().t(sx, 0, R * 0.95); m.cyl(0.16, 0.15, 2.1, 8); m.restore(); }
  m.save().t(0, 2.05, R * 0.95); m.box(1.9, 0.18, 0.2, { bevel: 0.03 }); m.restore();
  m.color('#ece2c8').mat('bone'); m.save().t(0, 2.32, R * 0.95 + 0.05); m.sphere(0.16, { seg: 8, rings: 6, sy: 0.9 }); m.restore();
  m.color('#1a1010').mat(-1); for (const sx of [-0.06, 0.06]) { m.save().t(sx, 2.33, R * 0.95 + 0.18); m.sphere(0.04, { seg: 5, rings: 3 }); m.restore(); }
  // Stroh am Boden
  m.color('#c8a860').mat('thatch'); for (let i = 0; i < 7; i++) { const a = i * 2.1, r = 0.3 + (i % 3) * 0.4; m.save().t(Math.cos(a) * r, 0.02, Math.sin(a) * r); m.sphere(0.35, { seg: 6, rings: 3, sy: 0.18, noise: 0.4, seed: i }); m.restore(); }
  m.jitter(0.05, 11);
});
regMesh('mis_pferch_tor', (m) => {
  // Drehpunkt links (x=0), Tor reicht bis x=1.5
  m.color('#6b4a2b', 0).mat('plank');
  for (let i = 0; i < 5; i++) { m.save().t(0.15 + i * 0.3, 0.85, 0); m.box(0.24, 1.6 - (i % 2) * 0.1, 0.08, { bevel: 0.02 }); m.restore(); }
  m.color('#5a3e24').mat('wood'); for (const y of [0.35, 1.35]) { m.save().t(0.75, y, 0.07); m.box(1.5, 0.12, 0.06); m.restore(); }
  m.save().t(0.75, 0.85, 0.07).rz(0.62); m.box(1.7, 0.1, 0.05); m.restore();
  m.color('#585c63').mat('metal'); for (const y of [0.35, 1.35]) { m.save().t(0.05, y, 0.1); m.box(0.18, 0.08, 0.04); m.restore(); }
  m.color('#3a3e44'); m.save().t(1.42, 0.9, 0.12); m.box(0.16, 0.22, 0.1); m.restore();
});

// ---------- Fallen ----------
regMesh('mis_stachelplatte', (m) => {
  m.color('#5a5650', 0).mat('metal'); m.save().t(0, 0.02, 0); m.box(0.96, 0.08, 0.96, { bevel: 0.025 }); m.restore();
  m.color('#3a3632').mat('stone'); for (const sx of [-0.5, 0.5]) { m.save().t(sx, 0.01, 0); m.box(0.06, 0.06, 1.02); m.restore(); } for (const sz of [-0.5, 0.5]) { m.save().t(0, 0.01, sz); m.box(1.02, 0.06, 0.06); m.restore(); }
  m.color('#141210').mat(-1); for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { m.save().t(i * 0.28, 0.062, k * 0.28); m.disc(0.065, 8); m.restore(); }
  m.color('#8a8478').mat('metal'); for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) misRivet(m, x, 0.06, z, 0.035);
});
regMesh('mis_stacheln', (m) => {
  m.color('#c8ccd2', 0).mat('metal');
  for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { m.save().t(i * 0.28, 0, k * 0.28); m.cyl(0.06, 0.05, 0.12, 6); m.t(0, 0.12, 0); m.cone(0.055, 0.5 + ((i + k + 2) % 3) * 0.06, 6); m.restore(); }
  m.color('#7a2a20'); for (let i = 0; i < 3; i++) { m.save().t(-0.28 + i * 0.28, 0.52, 0.28 - i * 0.28); m.sphere(0.03, { seg: 4, rings: 3 }); m.restore(); }
});
regMesh('mis_pfeilwerfer', (m) => {
  // Steinsockel mit Fratze, schießt entlang +Z
  m.color('#6e6a62', 0).mat('cobble'); m.save().t(0, 0.4, 0); m.box(0.9, 0.8, 0.9, { bevel: 0.05 }); m.restore();
  m.color('#807a70').mat('stone'); m.save().t(0, 1.12, 0); m.box(0.82, 0.66, 0.8, { bevel: 0.08 }); m.restore();
  // Gesicht vorn
  m.color('#5a564e'); m.save().t(0, 1.3, 0.4).rx(-0.25); m.box(0.7, 0.12, 0.14); m.restore();
  m.color('#ff5a30', 1.2).mat(-1); for (const sx of [-0.18, 0.18]) { m.save().t(sx, 1.2, 0.41); m.box(0.12, 0.06, 0.02); m.restore(); }
  m.color('#141210', 0); m.save().t(0, 0.94, 0.41); m.box(0.4, 0.18, 0.02); m.restore();
  m.color('#3e4248').mat('metal'); for (const sx of [-0.12, 0, 0.12]) { m.save().t(sx, 0.94, 0.38).rx(Math.PI / 2); m.cyl(0.045, 0.045, 0.16, 6); m.restore(); }
  // Hörner/Kamm oben
  m.color('#d8ccb0').mat('bone'); for (const sx of [-1, 1]) m.tube([[sx * 0.3, 1.42, 0], [sx * 0.48, 1.62, -0.05], [sx * 0.5, 1.85, -0.18]], (t) => 0.07 * (1 - t) + 0.01, 6);
  m.color('#5a7a3a').mat('moss'); m.save().t(0.2, 1.46, -0.2); m.sphere(0.2, { seg: 6, rings: 3, sy: 0.35, noise: 0.4, seed: 2 }); m.restore();
  m.shadeByHeight(0, 0.9, 0.35);
});
regMesh('mis_fass', (m) => {
  m.save().t(0, -0.45, 0);
  m.color('#8a6038', 0).mat('plank'); m.lathe([[0.32, 0], [0.38, 0.12], [0.42, 0.3], [0.43, 0.45], [0.42, 0.6], [0.38, 0.78], [0.32, 0.9]], 12);
  m.color('#6a4628'); m.disc(0.32, 12); m.save().t(0, 0.9, 0); m.disc(0.32, 12); m.restore();
  m.save().s(1, -1, 1); m.disc(0.32, 12); m.restore();
  m.color('#4a4e54').mat('metal'); misRing(m, 0.385, 0.13, 0.025, 14); misRing(m, 0.43, 0.42, 0.025, 14); misRing(m, 0.385, 0.77, 0.025, 14);
  m.restore();
  m.jitter(0.05, 13);
});
regMesh('mis_fass_explosiv', (m) => {
  m.save().t(0, -0.45, 0);
  m.color('#9a2a22', 0).mat('plank'); m.lathe([[0.32, 0], [0.38, 0.12], [0.42, 0.3], [0.43, 0.45], [0.42, 0.6], [0.38, 0.78], [0.32, 0.9]], 12);
  m.color('#5a1a14'); m.disc(0.32, 12); m.save().t(0, 0.9, 0); m.disc(0.32, 12); m.restore(); m.save().s(1, -1, 1); m.disc(0.32, 12); m.restore();
  m.color('#3a3e44').mat('metal'); misRing(m, 0.385, 0.13, 0.03, 14); misRing(m, 0.385, 0.77, 0.03, 14);
  m.color('#ffd040', 1.2).mat(-1);
  for (const a of [0, Math.PI]) { m.save().ry(a).t(0, 0.45, 0.43); m.extrude([[0, 0.12], [0.09, -0.07], [-0.09, -0.07]], 0.02); m.restore(); }
  m.color('#e8d8a0', 0).mat('rope'); m.tube([[0, 0.9, 0], [0.05, 1.0, 0.03], [0.12, 1.05, 0.0]], 0.02, 4);
  m.restore();
});
regMesh('mis_fassrampe', (m) => {
  // Gestell mit Rampe – Fässer rollen entlang +Z heraus
  m.color('#5a3e24', 0).mat('wood');
  for (const sx of [-0.75, 0.75]) { m.save().t(sx, 0.9, -0.6); m.box(0.14, 1.8, 0.14); m.restore(); m.save().t(sx, 0.55, 0.4); m.box(0.14, 1.1, 0.14); m.restore(); }
  m.save().t(0, 1.75, -0.6); m.box(1.7, 0.14, 0.16); m.restore();
  m.color('#8a6640').mat('plank'); m.save().t(0, 0.58, 0.15).rx(0.42); m.box(1.5, 0.08, 1.6, { bevel: 0.015 }); m.restore();
  for (const sx of [-0.68, 0.68]) { m.save().t(sx, 0.72, 0.15).rx(0.42); m.box(0.06, 0.2, 1.6); m.restore(); }
  // gestapelte Fässer
  const fb = buildMesh('mis_fass');
  if (fb) { for (const [x, y, z] of [[-0.35, 1.15, -0.55], [0.35, 1.15, -0.55], [0, 1.85, -0.55]]) { m.save().t(x, y, z).rz(Math.PI / 2); m.add(fb); m.restore(); } }
  m.color('#a08458').mat('rope'); m.tube([[-0.75, 1.5, -0.45], [0, 1.35, -0.2], [0.75, 1.5, -0.45]], 0.03, 5);
});

// ---------- Siegeltor (Raumsperre) ----------
regMesh('mis_siegelpfeiler', (m) => {
  m.color('#4e4858', 0).mat('stone'); m.save().t(0, 0.15, 0); m.box(0.8, 0.3, 0.8, { bevel: 0.05 }); m.restore();
  m.color('#5e5868').mat('brick'); m.save().t(0, 1.75, 0); m.box(0.56, 2.9, 0.56, { bevel: 0.05 }); m.restore();
  m.color('#4e4858').mat('stone'); m.save().t(0, 3.3, 0); m.box(0.76, 0.24, 0.76, { bevel: 0.05 }); m.restore();
  m.color('#c45cff', 1.6).mat(-1);
  for (const sz of [-0.29, 0.29]) for (let k = 0; k < 3; k++) { m.save().t(0, 0.95 + k * 0.8, sz); m.box(0.18, 0.18, 0.02); m.save().rz(Math.PI / 4); m.box(0.12, 0.12, 0.025); m.restore(); m.restore(); }
  m.color('#e8b0ff', 1.4).mat('crystal'); m.save().t(0, 3.42, 0); m.crystal(0.12, 0.5); m.restore();
});
regMesh('mis_siegelbogen', (m) => {
  // 1 m breit (entlang X), wird auf Öffnungsbreite skaliert
  m.color('#5e5868', 0).mat('brick'); m.save().t(0, 0, 0); m.box(1.0, 0.36, 0.5); m.restore();
  m.color('#c45cff', 1.3).mat(-1); m.save().t(0, 0, 0.26); m.box(0.98, 0.05, 0.02); m.restore(); m.save().t(0, 0, -0.26); m.box(0.98, 0.05, 0.02); m.restore();
});
regMesh('mis_siegel_rune', (m) => {
  m.color('#ffffff', 0).mat(-1);
  m.save().rx(Math.PI / 2); m.torus(0.55, 0.04, 24, 4); m.torus(0.42, 0.025, 20, 4); m.restore();
  const pts = []; for (let i = 0; i < 12; i++) { const a = Math.PI / 2 + i / 12 * TAU, r = i % 2 ? 0.14 : 0.36; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  m.extrude(pts, 0.03);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.save().t(Math.cos(a) * 0.485, Math.sin(a) * 0.485, 0).rz(a); m.box(0.07, 0.03, 0.03); m.restore(); }
});

// ---------- Sammelobjekte ----------
regMesh('mis_kraut', (m) => {
  m.color('#3f8a3a', 0).mat('leaf').wind(0.5);
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; m.save().ry(a).rx(-0.7 - (i % 2) * 0.25); m.card(0.16, 0.42, { bend: 0.1, windTop: 0.5 }); m.restore(); }
  m.color('#4f9a44'); m.wind(0.7); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.3; m.tube([[0, 0, 0], [Math.cos(a) * 0.08, 0.3, Math.sin(a) * 0.08], [Math.cos(a) * 0.14, 0.55, Math.sin(a) * 0.14]], 0.015, 4); m.color('#9ff0ff', 1.3).mat('glow'); m.save().t(Math.cos(a) * 0.15, 0.55, Math.sin(a) * 0.15); m.sphere(0.06, { seg: 6, rings: 4, sy: 1.3 }); m.restore(); m.color('#4f9a44', 0).mat('leaf'); }
  m.wind(0);
  m.color('#e8e0d0').mat('smooth'); m.save().t(0.18, 0, -0.1); m.cyl(0.02, 0.025, 0.1, 5); m.restore(); m.color('#c84a3a'); m.save().t(0.18, 0.11, -0.1); m.sphere(0.06, { seg: 6, rings: 3, hemi: true }); m.restore();
});
regMesh('mis_sternsplitter', (m) => {
  m.color('#ffd86a', 1.3).mat('crystal');
  m.save().t(0, -0.25, 0); m.crystal(0.12, 0.6); m.restore();
  m.save().t(0, -0.05, 0).rx(Math.PI); m.crystal(0.1, 0.35); m.restore();
  m.color('#fff2b0', 1.0); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; m.save().t(Math.cos(a) * 0.12, -0.15, Math.sin(a) * 0.12).rz(Math.cos(a) * 0.6).rx(Math.sin(a) * -0.6); m.crystal(0.05, 0.25); m.restore(); }
  m.color('#c09a50', 0).mat('gold'); m.save().t(0, -0.05, 0); m.torus(0.17, 0.018, 14, 4); m.restore();
});
regMesh('mis_erbstueck', (m) => {
  m.color('#6a2a3a', 0).mat('fabric'); m.save().t(0, 0.06, 0); m.box(0.5, 0.12, 0.4, { bevel: 0.04 }); m.restore();
  m.color('#c8a040', 0.1).mat('ornate'); m.save().t(0, 0.22, 0); m.box(0.32, 0.2, 0.24, { bevel: 0.03 }); m.restore();
  m.save().t(0, 0.34, 0); m.box(0.34, 0.06, 0.26, { bevel: 0.02 }); m.restore();
  m.color('#4ac0ff', 0.8).mat('gem'); m.save().t(0, 0.23, 0.125); m.sphere(0.045, { seg: 6, rings: 4, flat: true }); m.restore();
  m.color('#e8384a', 0.6); for (const x of [-0.12, 0.12]) { m.save().t(x, 0.37, 0.0); m.sphere(0.03, { seg: 5, rings: 3, flat: true }); m.restore(); }
});

// ---------- zerbrechliche Kisten, Fässer, Urnen ----------
regMesh('mis_kiste', (m) => {
  m.save().t(0, 0.42, 0);
  m.color('#a07a4a', 0).mat('plank'); m.box(0.84, 0.84, 0.84, { bevel: 0.02 });
  m.color('#6e5030').mat('wood');
  const e = 0.43;
  for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e]]) { m.save().t(x, 0, z); m.box(0.1, 0.88, 0.1); m.restore(); }
  for (const y of [-e, e]) { for (const z of [-e, e]) { m.save().t(0, y, z); m.box(0.88, 0.1, 0.1); m.restore(); } for (const x of [-e, e]) { m.save().t(x, y, 0); m.box(0.1, 0.1, 0.88); m.restore(); } }
  for (const z of [-0.43, 0.43]) { m.save().t(0, 0, z).rz(0.78); m.box(1.1, 0.09, 0.05); m.restore(); }
  m.color('#585c63').mat('metal'); for (const [x, y] of [[-0.3, 0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, -0.3]]) misRivet(m, x, y, 0.45, 0.025);
  m.restore();
  m.jitter(0.06, 21);
});
regMesh('mis_urne', (m) => {
  m.color('#b0643a', 0).mat('smooth'); m.lathe([[0.16, 0], [0.26, 0.08], [0.32, 0.25], [0.3, 0.45], [0.2, 0.6], [0.15, 0.68], [0.19, 0.74]], 12);
  m.color('#6a3018'); misRing(m, 0.32, 0.27, 0.02, 14); misRing(m, 0.27, 0.48, 0.015, 14);
  m.color('#e8c890'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.save().t(Math.cos(a) * 0.322, 0.36, Math.sin(a) * 0.322).ry(-a + Math.PI / 2); m.box(0.07, 0.07, 0.01); m.restore(); }
  m.color('#8a4a2a'); m.save().t(0, 0.74, 0); m.cyl(0.2, 0.08, 0.06, 10); m.restore(); m.save().t(0, 0.8, 0); m.sphere(0.04, { seg: 6, rings: 4 }); m.restore();
});

// ---------- Arena, Signalfeuer, Ereignisse ----------
regMesh('mis_arenabanner', (m) => {
  m.color('#3e2c1e', 0).mat('wood'); m.cyl(0.08, 0.07, 3.4, 7);
  m.save().t(0, 3.0, 0.05); m.box(1.1, 0.08, 0.08); m.restore();
  m.color('#3a3e44').mat('metal'); for (const sx of [-0.55, 0.55]) { m.save().t(sx, 3.0, 0.05); m.cone(0.05, 0.16, 5); m.restore(); }
  misBanner(m, 0, 2.96, 0.1, 0.95, 1.7, '#8a2228', true, '#e8dcc0');
  m.color('#ece2c8', 0).mat('bone'); m.save().t(0, 3.5, 0); m.sphere(0.17, { seg: 8, rings: 6 }); m.restore();
  for (const sx of [-1, 1]) m.tube([[sx * 0.12, 3.55, 0], [sx * 0.3, 3.7, -0.02], [sx * 0.34, 3.92, -0.1]], (t) => 0.05 * (1 - t) + 0.01, 5);
  m.color('#1a1010').mat(-1); for (const sx of [-0.06, 0.06]) { m.save().t(sx, 3.5, 0.15); m.sphere(0.04, { seg: 5, rings: 3 }); m.restore(); }
  m.color('#6a6e74').mat('stone'); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.save().t(Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22); m.rock(0.2, { seed: 70 + i, sy: 0.6 }); m.restore(); }
});
regMesh('mis_signalfeuer', (m) => {
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.color(i % 2 ? '#6e6a62' : '#7e786e', 0).mat('stone'); m.save().t(Math.cos(a) * 1.0, 0.1, Math.sin(a) * 1.0); m.rock(0.26, { seed: 80 + i, sy: 0.6 }); m.restore(); }
  m.color('#5e4228').mat('bark');
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2, r = 0.7; m.tube([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r * 0.5, 0.8, Math.sin(a) * r * 0.5], [Math.cos(a) * 0.08, 1.7, Math.sin(a) * 0.08]], (t) => 0.1 - t * 0.04, 6); }
  m.color('#7a5a3a').mat('wood'); for (let i = 0; i < 5; i++) { const a = i * 1.3; m.save().t(Math.cos(a) * 0.3, 0.18, Math.sin(a) * 0.3).ry(a).rz(Math.PI / 2 - 0.2); m.cyl(0.06, 0.05, 0.7, 6); m.restore(); }
  m.color('#c8a860').mat('thatch'); m.save().t(0, 0.3, 0); m.sphere(0.4, { seg: 7, rings: 4, sy: 0.5, noise: 0.4, seed: 5 }); m.restore();
  // Pfahl mit Horn und Lichtwacht-Wimpel
  m.color('#4a3220').mat('wood'); m.save().t(1.45, 0, 0.4); m.cyl(0.07, 0.06, 2.6, 7); m.restore();
  m.color('#e8dcc0').mat('bone'); m.tube([[1.5, 1.6, 0.45], [1.68, 1.75, 0.5], [1.76, 1.98, 0.48], [1.7, 2.15, 0.4]], (t) => 0.03 + t * 0.07, 7);
  m.color('#c09a50').mat('gold'); m.save().t(1.71, 2.15, 0.4); m.torus(0.1, 0.015, 10, 4); m.restore();
  misBanner(m, 1.55, 2.55, 0.42, 0.5, 0.9, '#2a4a8e', true, '#f2c040');
  m.shadeByHeight(0, 0.6, 0.3);
});
regMesh('mis_fluchobelisk', (m) => {
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.color('#2e2836', 0).mat('stone'); m.save().t(Math.cos(a) * 0.65, 0.1, Math.sin(a) * 0.65); m.rock(0.3, { seed: 90 + i, sy: 0.6 }); m.restore(); }
  m.color('#2a2433').mat('marble'); m.lathe([[0.55, 0], [0.5, 0.25], [0.36, 0.35], [0.3, 2.6], [0.0001, 3.2]], 4, { flat: true });
  m.color('#c040ff', 1.6).mat(-1);
  for (let f = 0; f < 4; f++) { const a = f / 4 * TAU + Math.PI / 4; m.save().ry(-a).t(0, 0, 0.33 - 0.01); for (let k = 0; k < 4; k++) { m.save().t(0, 0.7 + k * 0.5, -0.02 * k).rz(k * 0.6); m.box(0.14, 0.04, 0.02); m.box(0.04, 0.14, 0.02); m.restore(); } m.restore(); }
  m.color('#4a4e54', 0).mat('chain'); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; m.save().t(Math.cos(a) * 0.45, 1.5 + Math.sin(a * 2) * 0.12, Math.sin(a) * 0.45).ry(-a).rx(i % 2 ? Math.PI / 2 : 0); m.torus(0.08, 0.02, 8, 4); m.restore(); }
});
regMesh('mis_goldsack', (m) => {
  m.color('#8a6a3a', 0).mat('fabric'); m.save().t(0, 0.28, 0); m.sphere(0.3, { seg: 9, rings: 6, sy: 1.0, noise: 0.15, seed: 3 }); m.restore();
  m.save().t(0, 0.58, 0); m.cone(0.12, 0.18, 7); m.restore();
  m.color('#a08458').mat('rope'); m.save().t(0, 0.56, 0); m.torus(0.1, 0.025, 10, 4); m.restore();
  m.color('#f2c840', 0.3).mat('gold'); for (let i = 0; i < 5; i++) { m.save().t(0.12 + i * 0.03, 0.62 + i * 0.03, 0.1).rx(0.5).rz(i * 0.4); m.cyl(0.05, 0.05, 0.014, 7); m.restore(); }
  m.color('#e8c840', 0.25); m.save().t(0, 0.3, 0.29); m.extrude([[0, 0.08], [0.05, 0], [0, -0.08], [-0.05, 0]], 0.02); m.restore();
});
regMesh('mis_anschlagbrett', (m) => {
  m.color('#5e4228', 0).mat('wood'); for (const sx of [-0.7, 0.7]) { m.save().t(sx, 0, 0); m.cyl(0.08, 0.07, 2.2, 7); m.restore(); }
  m.color('#8a6640').mat('plank'); m.save().t(0, 1.35, 0); m.box(1.6, 1.0, 0.08, { bevel: 0.02 }); m.restore();
  m.color('#7a3a2a').mat('shingle'); m.save().t(0, 2.05, 0).ry(Math.PI / 2); m.wedge(0.6, 0.32, 1.9); m.restore();
  const posters = [[-0.45, 1.4, 0.06, '#e8dcc0'], [0.05, 1.33, -0.04, '#ddd0b0'], [0.5, 1.42, 0.08, '#e8dcc0']];
  for (const [x, y, r, c] of posters) {
    m.save().t(x, y, 0.05).rz(r);
    m.color(c).mat('paper'); m.box(0.38, 0.5, 0.01);
    m.color('#3a2a20').mat(-1); m.save().t(0, 0.04, 0.008); m.box(0.2, 0.2, 0.005); m.restore();
    m.save().t(0, -0.15, 0.008); m.box(0.26, 0.03, 0.005); m.restore(); m.save().t(0, -0.2, 0.008); m.box(0.22, 0.02, 0.005); m.restore();
    m.color('#b02a2a', 0.2).mat(-1); m.save().t(0.12, -0.2, 0.012); m.sphere(0.035, { seg: 6, rings: 3, sy: 0.4 }); m.restore();
    m.color('#000', 0);
    m.restore();
  }
});
regMesh('mis_fallstein', (m) => { m.color('#7a746a', 0).mat('stone'); m.rock(0.55, { seed: 17 }); m.save().t(0.3, 0.15, 0.1); m.rock(0.3, { seed: 18 }); m.restore(); m.jitter(0.08, 2); });
regMesh('mis_kobold_ohren', (m) => {
  m.color('#7ab04a', 0).mat('skin');
  for (const sx of [-1, 1]) { m.save().t(sx * 0.18, 0, 0).rz(sx * -1.1); m.cone(0.07, 0.3, 6); m.restore(); }
  m.color('#e8b830', 0.4).mat('gold'); for (const sx of [-1, 1]) { m.save().t(sx * 0.27, -0.05, 0.02); m.torus(0.035, 0.01, 8, 3); m.restore(); }
});
