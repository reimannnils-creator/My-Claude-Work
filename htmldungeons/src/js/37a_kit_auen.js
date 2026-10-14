// Biom-Kit Auen (Grünwacht-Auen): sonnige Wiesen, Eichen und Birken, Blumen, Zäune, Heu, Bienenstöcke, Mühle.
// Enthält auch gemeinsame Bauhelfer (kx…) für die anderen Biom-Kits (37b/37c/37g). Meshes: auen_*

// ---------- Gemeinsame Bauhelfer ----------
// Entwicklungshilfe: zählt gesetzte Meshes (nur mit window.__DBG)
function kxDbg(D) { if (typeof window !== 'undefined' && window.__DBG) { const om = D.mesh.bind(D); window.__tally = {}; D.mesh = (id, ...a) => { window.__tally[id] = (window.__tally[id] || 0) + 1; om(id, ...a); }; } }
// Halmbüschel: n Halme in Kreis r, Höhe h
function kxTuft(m, n, r, h, seed, w = 0.07, lean = 0.12) {
  const R = RNG(seed);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * r, hh = h * (0.55 + R() * 0.65);
    m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).ry(R() * TAU).rx(R.range(-0.25, 0.25) - lean);
    m.blade(w * (0.8 + R() * 0.5), hh, lean * 0.5);
    m.restore();
  }
}
// Blume: Stängel + Blütenkranz + Mitte. Ursprung am Boden.
function kxFlower(m, x, z, h, petal, center, o = {}) {
  const n = o.petals || 5, ps = o.size || 0.11, R = RNG(o.seed || 1), lean = o.lean ?? R.range(-0.12, 0.12);
  m.save().t(x, 0, z);
  m.color(o.stem || '#4e8f3a').mat('leaf').wind(0.5);
  m.save().ry(R() * 3); m.card(0.03, h, { bend: lean, windTop: 0.5 }); m.restore();
  if (o.leaf !== false) { m.save().t(0, h * 0.3, 0).ry(R() * TAU).rz(-0.9); m.card(0.12, 0.16, { bend: 0.03, windTop: 0.5 }); m.restore(); }
  m.save().t(lean, h, 0).ry(R() * TAU).rx(o.tilt ?? -0.35);
  m.color(petal).wind(0.5).mat('cloth');
  for (let i = 0; i < n; i++) { m.save().ry(i / n * TAU).t(0.008, 0, 0).rz(-Math.PI / 2 + 0.45); m.card(ps * 1.4, ps * 1.5, { bend: 0.03, windTop: 0.5 }); m.restore(); }
  m.color(center, o.glow || 0).mat('smooth'); m.save().t(0, 0.012, 0); m.disc(ps * 0.4, 5); m.restore();
  m.restore();
  m.restore();
}
// Pilz mit optionalem Gesicht. Ursprung am Boden.
function kxPilz(m, x, z, s, cap, spot, stem, o = {}) {
  m.save().t(x, 0, z).s(s).ry(o.ry || 0).rx(o.tilt || 0);
  m.color(stem).mat('skin');
  m.lathe([[0.1, 0], [0.07, 0.15], [0.085, 0.32]], 7);
  m.color(cap, o.glow || 0).mat('cloth').wind(0);
  m.save().t(0, 0.3, 0).s(1, o.flat ? 0.55 : 0.8, 1);
  m.sphere(o.cr || 0.26, { seg: 8, rings: 3, hemi: true });
  m.restore();
  // Unterseite (Lamellen)
  m.color(o.under || '#e8d9b8').mat('smooth'); m.save().t(0, 0.3, 0); m.disc(o.cr || 0.26, 8); m.restore();
  if (spot) {
    m.color(spot, o.spotGlow || 0).mat('smooth');
    const R = RNG(o.seed || 5), ns = o.spots ?? 5;
    for (let i = 0; i < ns; i++) {
      const a = R() * TAU, ph = R.range(0.25, 1.0), rr = (o.cr || 0.26) * 1.0;
      const px = Math.sin(ph) * Math.cos(a) * rr, py = Math.cos(ph) * rr * (o.flat ? 0.55 : 0.8), pz = Math.sin(ph) * Math.sin(a) * rr;
      m.save().t(px, 0.3 + py, pz).s(1, 0.5, 1); m.sphere(0.03 + R() * 0.025, { seg: 4, rings: 2 }); m.restore();
    }
  }
  if (o.face) {
    // kleines Gesicht am Stiel: zwei Augen, Wangen
    m.color('#1c1410').mat('smooth');
    for (const sx of [-1, 1]) { m.save().t(sx * 0.032, 0.2, 0.068); m.sphere(0.014, { seg: 4, rings: 3 }); m.restore(); }
    m.color('#ee7a7a'); for (const sx of [-1, 1]) { m.save().t(sx * 0.055, 0.17, 0.06).s(1, 0.6, 0.5); m.sphere(0.014, { seg: 4, rings: 2 }); m.restore(); }
  }
  m.restore();
}
// Wurzelansatz: n kurze Wurzeln um den Stamm
function kxWurzeln(m, r, n, len, seed) {
  const R = RNG(seed);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R.range(-0.3, 0.3), L = len * (0.7 + R() * 0.6);
    m.tube([[Math.cos(a) * r * 0.5, 0.3, Math.sin(a) * r * 0.5], [Math.cos(a) * (r + L * 0.5), 0.1, Math.sin(a) * (r + L * 0.5)], [Math.cos(a) * (r + L), -0.02, Math.sin(a) * (r + L)]], (t) => 0.16 * (1 - t) + 0.025, 4);
  }
}
// Laubkrone aus Kugelballen + Blattkarten. cols: 3 Töne
function kxKrone(m, r, n, cols, seed, o = {}) {
  const R = RNG(seed), sy = o.sy || 0.85;
  m.mat('leaf');
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, ph = i === 0 ? 0 : R.range(0.2, 1.1), d = i === 0 ? 0 : r * R.range(0.45, 0.8);
    const px = Math.cos(a) * d * Math.sin(ph + 0.4), py = Math.cos(ph) * r * 0.5 * sy + (o.lift || 0), pz = Math.sin(a) * d * Math.sin(ph + 0.4);
    m.color(cols[i % cols.length]).wind(o.wind ?? 0.28);
    m.save().t(px, py, pz); m.sphere(r * R.range(0.5, 0.7), { seg: 6, rings: 4, noise: o.noise ?? 0.32, seed: seed + i, sy: 0.88 }); m.restore();
  }
  m.color(cols[1]); m.save().t(0, (o.lift || 0) + r * 0.1, 0);
  m.foliage(r * 0.95, o.cards ?? 9, { seed: seed + 3, size: r * 0.42, sy: sy, wind: 0.9 });
  m.restore();
}

// ---------- Bäume ----------
function auenEiche(m, k) {
  const big = k === 1, H = big ? 2.6 : 2.1, R = RNG(40 + k);
  m.color('#6a4a2e').mat('bark');
  m.cyl(0.36, 0.2, H, 8, { rings: 3, noise: 0.22, seed: 4 + k });
  kxWurzeln(m, 0.34, 5, 0.38, 7 + k);
  // Äste
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + k, hy = H - 0.5 + i * 0.1;
    m.tube([[0, hy, 0], [Math.cos(a) * 0.5, hy + 0.5, Math.sin(a) * 0.5], [Math.cos(a) * 1.1, hy + 0.95, Math.sin(a) * 1.1]], (t) => 0.13 * (1 - t) + 0.03, 6);
  }
  m.save().t(0, H + 0.2, 0);
  kxKrone(m, big ? 2.1 : 1.8, big ? 6 : 5, ['#4f9a38', '#5fae42', '#3f8a32'], 11 + k, { lift: 0.3 });
  m.restore();
  // kleine Äpfel
  if (big) { m.color('#d83a30').mat('smooth'); for (let i = 0; i < 3; i++) { const a = R() * TAU, d = R.range(0.7, 1.5); m.save().t(Math.cos(a) * d, H + R.range(0.1, 0.9), Math.sin(a) * d); m.sphere(0.07, { seg: 5, rings: 4 }); m.restore(); } }
  m.shadeByHeight(0, 2.2, 0.35).jitter(0.05, 3);
}
regMesh('auen_eiche1', (m) => auenEiche(m, 1));
regMesh('auen_eiche2', (m) => auenEiche(m, 2));
regMesh('auen_birke', (m) => {
  m.color('#e9e4d6').mat('bark');
  m.tube([[0, 0, 0], [0.08, 1.4, 0.03], [-0.05, 2.8, 0.0], [0.1, 3.9, 0.05]], (t) => 0.17 * (1 - t) + 0.05, 6, { caps: true });
  // dunkle Rindenmale
  m.color('#2e2a26').mat('smooth');
  for (let i = 0; i < 9; i++) { const y = 0.3 + i * 0.38, a = i * 2.4; m.save().t(Math.cos(a) * 0.15 * (1 - y / 5), y, Math.sin(a) * 0.15 * (1 - y / 5)).ry(-a); m.box(0.1, 0.035, 0.03); m.restore(); }
  // Äste
  m.color('#ddd8c8').mat('bark');
  for (let i = 0; i < 3; i++) { const a = i * 2.3 + 0.6, y = 2.2 + i * 0.5; m.tube([[0, y, 0], [Math.cos(a) * 0.4, y + 0.4, Math.sin(a) * 0.4], [Math.cos(a) * 0.8, y + 0.8, Math.sin(a) * 0.8]], (t) => 0.06 * (1 - t) + 0.02, 5); }
  m.save().t(0.05, 3.4, 0);
  kxKrone(m, 1.5, 5, ['#8cc84a', '#a2d85a', '#76b840'], 21, { sy: 1.15, lift: 0.1, noise: 0.4 });
  m.restore();
  m.shadeByHeight(0, 2, 0.3).jitter(0.05, 5);
});

// ---------- Büsche, Blumen, Gras ----------
regMesh('auen_busch', (m) => {
  m.color('#478f34').mat('leaf').wind(0.25);
  const R = RNG(31), cols = ['#4a9436', '#5aa642', '#3d8230'];
  for (let i = 0; i < 3; i++) { m.color(cols[i % 3]); m.save().t(R.range(-0.35, 0.35), 0.3 + R() * 0.1, R.range(-0.3, 0.3)); m.sphere(R.range(0.34, 0.46), { seg: 6, rings: 3, noise: 0.35, seed: 3 + i, sy: 0.85 }); m.restore(); }
  m.color('#5aa642'); m.save().t(0, 0.35, 0); m.foliage(0.6, 5, { seed: 8, size: 0.34 }); m.restore();
  // Beeren
  m.color('#c4263a').mat('smooth').wind(0);
  for (let i = 0; i < 5; i++) { const a = R() * TAU, ph = R.range(0.2, 1.2); m.save().t(Math.cos(a) * Math.sin(ph) * 0.5, 0.3 + Math.cos(ph) * 0.4, Math.sin(a) * Math.sin(ph) * 0.5); m.sphere(0.04, { seg: 4, rings: 2 }); m.restore(); }
  m.shadeByHeight(0, 0.8, 0.4).jitter(0.05, 2);
});
function auenBlumen(m, pal, seed, n) {
  const R = RNG(seed);
  kxTuft(m, 6, 0.28, 0.32, seed, 0.06);
  m.color('#5aa642').mat('leaf');
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * 0.3, c = pal[i % pal.length];
    kxFlower(m, Math.cos(a) * d, Math.sin(a) * d, R.range(0.25, 0.5), c[0], c[1], { seed: seed + i, size: R.range(0.08, 0.12), petals: c[2] || 5 });
  }
  m.shadeByHeight(0, 0.4, 0.25);
}
regMesh('auen_blumen_bunt', (m) => auenBlumen(m, [['#f0587a', '#ffd84a'], ['#ffe14a', '#e88a20'], ['#ffffff', '#f6c630', 6], ['#ff8a3a', '#7a3a10', 6], ['#b57cf0', '#ffe27a']], 2, 5));
regMesh('auen_blumen_blau', (m) => auenBlumen(m, [['#5a8cf0', '#ffe27a'], ['#ffffff', '#f6c630', 6], ['#7ab4ff', '#fff2a0'], ['#f6a0c8', '#ffd84a']], 9, 5));
regMesh('auen_sonnenblume', (m) => {
  m.color('#4e8f3a').mat('leaf').wind(0.45);
  m.tube([[0, 0, 0], [0.05, 0.6, 0], [0.12, 1.2, 0]], (t) => 0.035 - t * 0.012, 6);
  for (let i = 0; i < 3; i++) { m.save().t(0.03 * i, 0.3 + i * 0.28, 0).ry(i * 2.1).rz(-0.8); m.card(0.3, 0.32, { bend: 0.1, windTop: 0.6 }); m.restore(); }
  m.save().t(0.12, 1.2, 0).rz(-1.2).rx(0).ry(0);
  m.color('#ffc82a').mat('cloth').wind(0.4);
  for (let i = 0; i < 12; i++) { m.save().ry(i / 12 * TAU).t(0.12, 0, 0).rz(-Math.PI / 2 + 0.1); m.card(0.14, 0.24, { windTop: 0.4 }); m.restore(); }
  m.color('#5a3416').mat('smooth').wind(0);
  m.save().t(0, 0.02, 0).s(1, 0.55, 1); m.sphere(0.2, { seg: 7, rings: 4 }); m.restore();
  m.restore();
  m.shadeByHeight(0, 1.2, 0.25);
});
regMesh('auen_hochgras', (m) => {
  const cols = ['#6fb446', '#82c850', '#5aa03c'];
  for (let k = 0; k < 3; k++) { m.color(cols[k]).mat('leaf').wind(0.9); kxTuft(m, 9, 0.22, 0.85, 50 + k, 0.09, 0.22); }
  // Ähren
  m.color('#d8c880').mat('smooth'); const R = RNG(4);
  for (let i = 0; i < 4; i++) { const a = R() * TAU, d = R() * 0.18; m.save().t(Math.cos(a) * d, 0.65, Math.sin(a) * d).rz(R.range(-0.2, 0.2)); m.cyl(0.018, 0.012, 0.16, 5, { caps: false }); m.restore(); }
  m.shadeByHeight(0, 0.9, 0.35);
});

// ---------- Findling, Zaun, Heu, Wegweiser, Bienenstock, Stumpf ----------
regMesh('auen_findling', (m) => {
  m.color('#8e9094').mat('stone');
  m.save().t(0, 0.28, 0); m.rock(0.62, { seed: 5, sy: 0.78, seg: 7, rings: 4 }); m.restore();
  m.color('#9a9ca0'); m.save().t(0.62, 0.12, 0.2); m.rock(0.28, { seed: 8, sy: 0.7 }); m.restore();
  m.save().t(-0.5, 0.1, -0.3); m.rock(0.2, { seed: 2 }); m.restore();
  // Moos-Haube
  m.color('#5f9a3c').mat('moss').wind(0);
  m.save().t(0.02, 0.5, 0); m.sphere(0.42, { seg: 7, rings: 3, hemi: true, noise: 0.5, seed: 4, sy: 0.35 }); m.restore();
  m.save().t(0.55, 0.2, 0.2); m.sphere(0.2, { seg: 6, rings: 3, hemi: true, noise: 0.5, seed: 6, sy: 0.4 }); m.restore();
  // Blümchen auf dem Moos
  kxFlower(m, -0.12, 0.1, 0.1, '#ffffff', '#f6c630', { size: 0.05, leaf: false, seed: 3 }); m.save().t(0, 0.55, 0); m.restore();
  m.shadeByHeight(0, 0.9, 0.4).jitter(0.05, 7);
});
regMesh('auen_zaun', (m) => {
  m.color('#a98458').mat('plank');
  for (const x of [-1, 0, 1]) { m.save().t(x, 0, 0); m.cyl(0.07, 0.06, 0.78, 6, { rings: 2, noise: 0.15, seed: x + 4 }); m.save().t(0, 0.78, 0).s(1, 0.5, 1); m.sphere(0.075, { seg: 6, rings: 4, hemi: true }); m.restore(); m.restore(); }
  m.color('#b99468');
  for (const y of [0.3, 0.58]) { m.save().t(0, y, 0.05); m.box(2.15, 0.1, 0.05); m.restore(); m.save().t(0, y + 0.02, -0.05); m.restore(); }
  m.color('#5aa642').mat('leaf').wind(0.5); kxTuft(m, 6, 0.2, 0.3, 4); m.save().t(1, 0, 0); kxTuft(m, 5, 0.18, 0.28, 5); m.restore(); m.save().t(-1, 0, 0); kxTuft(m, 5, 0.18, 0.28, 6); m.restore();
  m.shadeByHeight(0, 0.8, 0.3).jitter(0.05, 2);
});
regMesh('auen_heuballen', (m) => {
  m.color('#e4c45a').mat('thatch');
  m.save().t(0, 0.42, 0).rz(Math.PI / 2); m.cyl(0.42, 0.42, 0.8, 12, { rings: 3, noise: 0.08, seed: 3 }); m.restore();
  // abstehende Halme
  m.color('#f0d470'); const R = RNG(9);
  for (let i = 0; i < 12; i++) { m.save().t(R.range(-0.38, 0.38), 0.42 + R.range(-0.2, 0.42), R.range(-0.2, 0.2)).ry(R() * TAU).rx(R.range(-0.5, 0.5)); m.blade(0.03, 0.18, 0.04); m.restore(); }
  // Schnüre
  m.color('#8a5a30').mat('rope');
  for (const x of [-0.2, 0.2]) { m.save().t(x, 0.42, 0).rz(0); m.torus(0.43, 0.02, 10, 3); m.restore(); }
  m.shadeByHeight(0, 0.9, 0.35).jitter(0.07, 4);
});
regMesh('auen_wegweiser', (m) => {
  m.color('#8a6540').mat('wood');
  m.cyl(0.07, 0.06, 1.5, 7, { rings: 2, noise: 0.12, seed: 3 });
  m.save().t(0, 1.5, 0).s(1, 0.8, 1); m.sphere(0.075, { seg: 6, rings: 4, hemi: true }); m.restore();
  const board = (y, ry, len, col) => {
    m.save().t(0, y, 0).ry(ry);
    m.color(col).mat('plank'); m.box(len, 0.2, 0.05);
    m.save().t(len / 2, 0, 0).ry(Math.PI / 4).s(1, 1, 0.3); m.cyl(0.14, 0.14, 0.05, 4, { caps: true }); m.restore();
    m.color('#3a2412').mat('smooth'); m.save().t(0, 0, 0.03); m.box(len * 0.55, 0.035, 0.012); m.restore(); m.save().t(-0.05, 0, -0.03); m.box(len * 0.55, 0.035, 0.012); m.restore();
    m.restore();
  };
  board(1.28, 0.3, 0.8, '#b8905a'); board(0.98, -2.7, 0.7, '#a98458');
  m.color('#5aa642').mat('leaf').wind(0.5); kxTuft(m, 7, 0.22, 0.28, 3);
  m.shadeByHeight(0, 1.5, 0.3).jitter(0.05, 3);
});
regMesh('auen_bienenstock', (m) => {
  // Holztisch mit Strohkorb
  m.color('#8a6540').mat('wood');
  for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25]]) { m.save().t(x, 0, z); m.cyl(0.04, 0.035, 0.45, 5); m.restore(); }
  m.save().t(0, 0.45, 0); m.box(0.8, 0.05, 0.64); m.restore();
  m.color('#e6bf55').mat('thatch');
  m.save().t(0, 0.5, 0);
  m.lathe([[0.27, 0], [0.31, 0.08], [0.32, 0.18], [0.28, 0.3], [0.2, 0.4], [0.1, 0.46], [0.03, 0.5]], 12);
  m.restore();
  // Strohringe
  m.color('#c8a040').mat('rope');
  for (const [y, r] of [[0.58, 0.32], [0.68, 0.32], [0.8, 0.29], [0.9, 0.22]]) { m.save().t(0, y, 0); m.torus(r, 0.014, 10, 3); m.restore(); }
  m.color('#2a1a0c').mat('smooth'); m.save().t(0, 0.56, 0.3).s(1, 1, 0.4); m.sphere(0.05, { seg: 8, rings: 5 }); m.restore();
  // Bienen
  m.color('#ffcc22', 0.15).mat('smooth'); const R = RNG(12);
  for (let i = 0; i < 6; i++) { const a = R() * TAU, d = R.range(0.2, 0.55); m.save().t(Math.cos(a) * d, 0.7 + R() * 0.4, Math.sin(a) * d); m.sphere(0.022, { seg: 5, rings: 4, sy: 0.8 }); m.color('#2a1a0c'); m.t(0.02, 0, 0); m.sphere(0.014, { seg: 4, rings: 3 }); m.restore(); m.color('#ffcc22', 0.15); }
  // Honigtöpfchen
  m.color('#d89a2a').mat('smooth'); m.save().t(0.25, 0.5, -0.1); m.lathe([[0.06, 0], [0.09, 0.05], [0.09, 0.1], [0.05, 0.14], [0.06, 0.16]], 8); m.restore();
  m.shadeByHeight(0, 1, 0.3).jitter(0.05, 6);
});
regMesh('auen_stumpf', (m) => {
  m.color('#6a4a2e').mat('bark');
  m.cyl(0.36, 0.3, 0.42, 10, { rings: 2, noise: 0.18, seed: 5, caps: false });
  kxWurzeln(m, 0.3, 4, 0.25, 3);
  m.color('#d0a870').mat('wood'); m.save().t(0, 0.42, 0); m.disc(0.3, 10); m.restore();
  m.color('#a88050'); for (const r of [0.2, 0.1]) { m.save().t(0, 0.425, 0); m.torus(r, 0.008, 8, 3); m.restore(); }
  m.color('#5fa03c').mat('moss').wind(0); m.save().t(0.12, 0.3, 0.26); m.sphere(0.14, { seg: 6, rings: 3, hemi: true, sy: 0.5, noise: 0.4, seed: 2 }); m.restore();
  kxPilz(m, -0.32, 0.12, 0.7, '#d85a3a', '#ffffff', '#efe6d0', { face: true, ry: 0.6, seed: 3 });
  kxPilz(m, -0.42, -0.1, 0.45, '#e07a4a', '#ffffff', '#efe6d0', { seed: 4, spots: 3 });
  m.shadeByHeight(0, 0.5, 0.4).jitter(0.05, 2);
});

// ---------- Mühle (selten, groß, nur an Wänden) ----------
regMesh('auen_muehle', (m) => {
  m.color('#d8cdb0').mat('plank');
  m.cyl(1.35, 0.95, 3.4, 12, { rings: 3, noise: 0.03, seed: 2 });
  m.color('#a89c80').mat('brick'); m.save().t(0, 0, 0); m.cyl(1.42, 1.35, 0.5, 12); m.restore();
  m.color('#a83a30').mat('shingle'); m.save().t(0, 3.35, 0); m.cyl(1.2, 0.1, 1.5, 12, { rings: 2 }); m.restore();
  m.color('#7a2a22'); m.save().t(0, 3.35, 0); m.torus(1.15, 0.07, 12, 3); m.restore();
  // Tür + Fenster
  m.color('#6a4a2e').mat('wood'); m.save().t(0, 0, 1.28); m.box(0.7, 1.2, 0.18); m.save().t(0, 1.2, 0).s(1, 0.5, 1); m.cyl(0.35, 0.35, 0.18, 8); m.restore(); m.restore();
  m.color('#ffe9a0', 0.6).mat('smooth'); m.save().t(0, 2.1, 1.1).rx(Math.PI / 2); m.cyl(0.2, 0.2, 0.1, 8); m.restore();
  m.color('#6a4a2e').mat('wood'); m.save().t(0, 2.1, 1.12).rx(Math.PI / 2); m.torus(0.22, 0.03, 8, 3); m.restore();
  // Flügelachse
  m.save().t(0, 2.9, 1.15);
  m.color('#5a3a20').mat('wood'); m.save().rx(Math.PI / 2); m.cyl(0.12, 0.12, 0.6, 8); m.restore();
  m.save().t(0, 0, 0.55).rz(0.5).wind(0);
  for (let i = 0; i < 4; i++) {
    m.save().rz(i * Math.PI / 2);
    m.color('#6a4a2e').mat('wood'); m.save().t(0, 1.0, 0); m.box(0.1, 2.1, 0.08); m.restore();
    m.color('#f2ead4').mat('fabric').wind(0.15);
    m.save().t(0.3, 1.25, 0.04).rx(0.18); m.box(0.5, 1.4, 0.03); m.restore();
    m.color('#5a3a20').mat('wood'); for (const y of [0.7, 1.2, 1.7]) { m.save().t(0.3, y, 0.05); m.box(0.5, 0.05, 0.05); m.restore(); }
    m.restore();
  }
  m.restore();
  m.restore();
  // Mehlsäcke
  m.color('#e8dcc0').mat('fabric'); for (const [x, z, r] of [[1.6, 1.0, 0.5], [1.9, 0.6, -0.4]]) { m.save().t(x, 0.0, z).ry(r); m.lathe([[0.18, 0], [0.24, 0.12], [0.24, 0.3], [0.16, 0.44], [0.08, 0.5]], 8); m.restore(); }
  m.shadeByHeight(0, 3.6, 0.3).jitter(0.04, 1);
});

// ---------- Verteilung ----------
AMBIENT_FX.auen_leben = (run, p, dt) => {
  // Pollen
  if (rnd() < dt * 9) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0.4, 3), z: p.z + rnd.range(-14, 14), vx: rnd.range(0.1, 0.4), vy: rnd.range(-0.05, 0.1), vz: rnd.range(-0.2, 0.2), life: 5, size: 0.05, col: [1, 0.95, 0.7], shape: 1, drag: 0 });
  // Schmetterlinge (flatternde bunte Punkte)
  if (rnd() < dt * 0.9) { const c = [[1, 0.5, 0.7], [1, 0.85, 0.3], [0.5, 0.75, 1]][(rnd() * 3) | 0]; FX.add({ x: p.x + rnd.range(-11, 11), y: p.y + rnd.range(0.6, 1.8), z: p.z + rnd.range(-11, 11), vx: rnd.range(-0.5, 0.5), vy: rnd.range(0.0, 0.25), vz: rnd.range(-0.5, 0.5), life: 6, size: 0.1, col: c, shape: 1, drag: 0.2, add: false, a: 0.95 }); }
  // Bienen
  if (rnd() < dt * 0.6) FX.add({ x: p.x + rnd.range(-10, 10), y: p.y + rnd.range(0.4, 1.3), z: p.z + rnd.range(-10, 10), vx: rnd.range(-1, 1), vy: rnd.range(-0.2, 0.3), vz: rnd.range(-1, 1), life: 3, size: 0.045, col: [1, 0.8, 0.15], shape: 1, drag: 0.6 });
};
BIOMES.auen.ambient = 'auen_leben';
Object.assign(BIOMES.auen.env, { sunCol: [1.85, 1.62, 1.3], fogDen: 0.0075 });

regDress('auen', (D) => {
  kxDbg(D);
  D.grass({ density: 7, colors: ['#5fa83e', '#76bc48', '#6aae44', '#86c850'], h: [0.25, 0.6], tip: '#a8dc62' });
  // Blumenwiesen in Flecken (Rauschen)
  const patch = (sc, th, off) => (x, z) => valueNoise2(x * sc + off, z * sc, 7) > th;
  D.scatter({ ids: ['auen_blumen_bunt'], on: 'walk', density: 0.1, scale: [1.0, 1.7], avoid: 0, area: patch(0.11, 0.62, 0), jitter: 0.45 });
  D.scatter({ ids: ['auen_blumen_blau'], on: 'walk', density: 0.1, scale: [1.0, 1.7], avoid: 0, area: patch(0.11, 0.64, 40), jitter: 0.45 });
  D.scatter({ ids: ['auen_hochgras'], on: 'walk', density: 0.1, scale: [0.8, 1.3], avoid: 0, tint: 0.1 });
  D.scatter({ ids: ['auen_sonnenblume'], on: 'edge', density: 0.06, scale: [0.9, 1.3], avoid: 0.8, reserve: 0.5 });
  D.scatter({ ids: ['auen_busch'], on: 'edge', density: 0.03, scale: [0.8, 1.3], avoid: 1, reserve: 1, tint: 0.08 });
  D.scatter({ ids: ['auen_findling'], on: 'edge', density: 0.01, scale: [0.7, 1.3], avoid: 1.5, reserve: 1.2 });
  D.scatter({ ids: ['auen_stumpf'], on: 'edge', density: 0.015, scale: [0.8, 1.2], avoid: 1.5, reserve: 1 });
  D.scatter({ ids: ['auen_heuballen'], on: 'edge', density: 0.012, scale: [0.9, 1.1], avoid: 2, reserve: 1.4 });
  D.scatter({ ids: ['auen_bienenstock'], on: 'edge', density: 0.007, scale: [0.9, 1.1], avoid: 2.5, reserve: 1.5 });
  D.scatter({ ids: ['auen_wegweiser'], on: 'edge', density: 0.007, scale: 1, avoid: 3, reserve: 1.5 });
  // Zaunstücke entlang der Wand
  D.scatter({ on: 'edge', density: 0.025, avoid: 1.5, reserve: 1.4, jitter: 0.1, fn: (d, x, y, z, r) => { d.mesh('auen_zaun', x, d.groundY(x, z), z, r() < 0.5 ? 0 : Math.PI / 2, 1); } });
  // Bäume: an Wänden, auf den Kuppen
  D.scatter({ ids: ['auen_eiche1', 'auen_eiche2', 'auen_birke'], on: 'wallEdge', density: 0.07, scale: [0.85, 1.35], avoid: 0, reserve: 1.6, tint: 0.08, jitter: 0.3 });
  D.scatter({ ids: ['auen_eiche1', 'auen_eiche2', 'auen_birke', 'auen_birke'], on: 'wallDeep', density: 0.02, scale: [0.9, 1.5], avoid: 0, reserve: 1.4, tint: 0.1 });
  D.scatter({ ids: ['auen_busch'], on: 'wall', density: 0.015, scale: [0.9, 1.5], avoid: 0, tint: 0.08 });
  D.scatter({ ids: ['auen_blumen_bunt', 'auen_blumen_blau', 'auen_hochgras'], on: 'wall', density: 0.07, scale: [1, 1.5], avoid: 0, jitter: 0.45 });
  D.scatter({ ids: ['auen_findling'], on: 'wall', density: 0.01, scale: [1, 1.8], avoid: 0 });
  D.scatter({ ids: ['auen_muehle'], on: 'wallDeep', density: 0.01, scale: 1, avoid: 0, reserve: 3.5, max: 2 });
});
