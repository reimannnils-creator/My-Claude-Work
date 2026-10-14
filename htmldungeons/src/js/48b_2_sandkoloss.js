// Boss 3: Der Sandkoloss – Herr der Dünen. Ein zusammengesetzter Wächter aus uraltem Sandstein-Mauerwerk mit Goldbeschlägen,
// leuchtenden Runen, offenem Brustkorb mit Sanduhr-Kern, Maske mit Kopfschmuck und kreisenden Felsbrocken.
// Phasen: 60 % Sturm (Runen glühen, Brocken kreisen weiter), 30 % Zerfall (Brustpanzer sprengt ab, Risse, Kern frei).

{
  const SAND = '#cdb083', SAND2 = '#ad8a56', SANDL = '#e2cd9e', RUST = '#b4623a', GOLD = '#c99a30', GLOW = '#ffa826', DARK = '#2a1c10';

  // Quader mit Fase, leicht verdreht (Mauerwerk-Optik)
  const slab = (m, x, y, z, w, h, d, seed, o = {}) => {
    const j = (k) => hash3(seed, k, 5) - 0.5;
    m.save().t(x, y, z).ry(j(1) * (o.tw ?? 0.2)).rz(j(2) * 0.07).rx(j(3) * 0.05);
    const c = m.col, f = 0.9 + hash3(seed, 9, 1) * 0.2; m.col = [c[0] * f, c[1] * f, c[2] * f];
    m.box(w, h, d, { bevel: Math.min(w, h, d) * (o.bev ?? 0.2) }); m.col = c; m.restore();
  };
  // kleine leuchtende Glyphe (Rune) auf einer Fläche, Normale +Z lokal
  const rune = (m, x, y, z, ry, s, seed = 1, rx = 0) => {
    m.save().t(x, y, z).ry(ry).rx(rx); m.color(GLOW, 1.5).mat('glow');
    const n = 3 + ((hash3(seed, 2, 3) * 3) | 0);
    for (let k = 0; k < n; k++) { const horiz = hash3(seed, k, 4) > 0.5; m.save().t((hash3(seed, k, 5) - 0.5) * s, (hash3(seed, k, 6) - 0.5) * s, 0); m.box(horiz ? s * 0.55 : s * 0.12, horiz ? s * 0.12 : s * 0.55, 0.03); m.restore(); }
    m.save(); m.box(s * 0.2, s * 0.2, 0.035); m.restore(); m.emissive(0); m.restore();
  };
  // Zackenband (Gold)
  const goldBand = (m, y, r, h = 0.12, seg = 14) => { m.color(GOLD).mat('gold'); m.save().t(0, y, 0); m.cyl(r, r, h, seg, { caps: false }); m.restore(); };

  regMesh('b3k_becken', (m) => {
    m.color(SAND2).mat('stone');
    m.save().t(0, 0.05, 0); BS1.blob(m, 0.95, 0.5, 0.7, { noise: 0.2, seed: 3, seg: 14, rings: 8 }); m.restore();
    slab(m, 0, -0.15, 0.05, 1.7, 0.45, 1.15, 1, { bev: 0.25 });
    slab(m, -0.85, 0.05, 0, 0.5, 0.55, 0.9, 2); slab(m, 0.85, 0.05, 0, 0.5, 0.55, 0.9, 3);
    goldBand(m, 0.2, 0.98, 0.16, 16); m.color(GOLD, 0.3);
    m.color(GOLD).mat('gold'); m.save().t(0, 0.28, 0.72); m.box(0.4, 0.4, 0.1, { bevel: 0.04 }); m.restore();
    m.color(GLOW, 2).mat('glow'); m.save().t(0, 0.28, 0.79); m.sphere(0.1, { seg: 8, rings: 5 }); m.restore(); m.emissive(0);
    // Lendentuch (vorn zwei Bahnen, hinten eine)
    m.color(RUST).mat('cloth').wind(0.6);
    BS2.cloth(m, 6, 5, (k, i) => [-0.38 + i * 0.19 + Math.sin(k * 1.2 + i) * 0.03 * k, 0.15 - k * 0.2 - (i === 2 ? 0.0 : Math.abs(i - 2) * 0.02 * k), 0.78 + k * 0.03], { col2: '#8a3a2a', grad: true, wind1: 0.7 });
    BS2.cloth(m, 6, 6, (k, i) => [-0.55 + i * 0.22, 0.15 - k * 0.22, -0.7 - k * 0.04 + Math.sin(i + k) * 0.03], { col2: '#8a3a2a', grad: true, wind1: 0.9 });
    m.wind(0); m.color(GOLD).mat('gold'); for (let k = 0; k < 5; k++) { m.save().t(-0.38 + k * 0.19, -1.05 + Math.abs(k - 2) * 0.01, 0.8); m.box(0.07, 0.08, 0.03); m.restore(); }
    m.jitter(0.06, 3).shadeByHeight(-0.5, 0.6, 0.3);
  });
  regMesh('b3k_ober', (m) => {
    m.color(SAND).mat('stone');
    slab(m, 0, -0.15, 0, 0.95, 0.5, 0.95, 11, { bev: 0.28 });
    slab(m, 0.02, -0.62, 0.02, 0.85, 0.55, 0.85, 12, { bev: 0.28 });
    slab(m, -0.02, -1.05, 0.03, 0.78, 0.45, 0.78, 13, { bev: 0.3 });
    m.color(SAND2); m.save().t(0, -0.55, 0); BS1.blob(m, 0.42, 0.7, 0.42, { noise: 0.25, seed: 5, seg: 10, rings: 7 }); m.restore();
    goldBand(m, -0.4, 0.5, 0.1, 12);
    rune(m, 0, -0.62, 0.44, 0, 0.26, 4);
    m.color(RUST).mat('cloth'); m.save().t(0.3, -0.35, 0.46).rz(0.1); m.card(0.14, 0.45, { bend: 0.05, windTop: 0.5 }); m.restore();
    m.jitter(0.06, 5).shadeByHeight(-1.3, 0.1, 0.3);
  });
  regMesh('b3k_unter', (m) => {
    m.color(SAND).mat('stone');
    slab(m, 0, -0.2, 0, 0.72, 0.5, 0.72, 21, { bev: 0.28 });
    slab(m, 0.01, -0.65, 0.02, 0.8, 0.5, 0.8, 22, { bev: 0.28 });
    slab(m, 0, -0.98, 0.03, 0.7, 0.28, 0.7, 23, { bev: 0.3 });
    m.color(GOLD).mat('gold'); m.save().t(0, -0.45, 0.4); m.box(0.5, 0.65, 0.1, { bevel: 0.05 }); m.restore();
    rune(m, 0, -0.45, 0.46, 0, 0.22, 6);
    // Sandrinnsal
    m.color(SANDL).mat('stone'); for (let k = 0; k < 3; k++) { m.save().t(-0.3 + k * 0.28, -1.05, 0.38).rx(0.3); m.cyl(0.07, 0.01, 0.2, 5); m.restore(); }
    m.jitter(0.06, 8).shadeByHeight(-1.2, 0.1, 0.3);
  });
  regMesh('b3k_fuss', (m) => {
    m.color(SAND2).mat('stone');
    slab(m, 0, 0.12, 0.2, 1.05, 0.28, 1.3, 31, { bev: 0.3 });
    slab(m, 0, 0.14, 0.9, 0.95, 0.24, 0.45, 32, { bev: 0.3 }); slab(m, -0.34, 0.08, 1.05, 0.36, 0.2, 0.5, 33); slab(m, 0.34, 0.08, 1.05, 0.36, 0.2, 0.5, 34);
    m.color(SANDL); m.save().t(0, 0.1, 0.1); BS1.blob(m, 0.62, 0.17, 0.75, { noise: 0.3, seed: 5, seg: 10, rings: 5, hemi: true }); m.restore();
    m.color(GOLD).mat('gold'); m.save().t(0, 0.25, 0.75); m.box(0.8, 0.1, 0.12, { bevel: 0.03 }); m.restore();
    m.jitter(0.06, 9).shadeByHeight(0, 0.4, 0.3);
  });
  regMesh('b3k_rumpf', (m) => {
    // Bauch: drei versetzte Steinringe um einen dunklen, von Sand durchströmten Kern
    m.color(DARK).mat('stone'); m.save().t(0, 0.4, 0); BS1.blob(m, 0.62, 0.55, 0.5, { seg: 10, rings: 6 }); m.restore();
    m.color(GLOW, 0.8).mat('glow'); for (let k = 0; k < 8; k++) { m.save().t(Math.sin(k * 2.4) * 0.45, 0.12 + k * 0.1, 0.42 + Math.cos(k) * 0.06); m.sphere(0.07, { seg: 6, rings: 4 }); m.restore(); } m.emissive(0);
    m.color(SAND).mat('stone');
    for (let k = 0; k < 3; k++) { const y = 0.12 + k * 0.32; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 0.5; slab(m, Math.cos(a) * 0.78, y, Math.sin(a) * 0.6, 0.55, 0.32, 0.5, 41 + k * 6 + i, { bev: 0.3 }); m.save(); m.restore(); } }
    goldBand(m, 0.0, 0.85, 0.1, 14);
    m.jitter(0.07, 11).shadeByHeight(-0.1, 1.0, 0.3);
  });
  regMesh('b3k_brust', (m) => {
    m.color(SAND).mat('stone');
    // Rückenmasse und Flanken
    slab(m, 0, 0.75, -0.3, 2.5, 1.4, 0.95, 51, { bev: 0.22, tw: 0.04 });
    slab(m, -1.1, 0.6, 0.15, 0.7, 1.1, 0.8, 52); slab(m, 1.1, 0.6, 0.15, 0.7, 1.1, 0.8, 53);
    slab(m, 0, 1.5, -0.05, 2.1, 0.45, 1.15, 54, { bev: 0.3, tw: 0.05 });
    m.color(SAND2); m.save().t(0, 0.85, -0.5); BS1.blob(m, 1.2, 0.8, 0.5, { noise: 0.3, seed: 8, seg: 14, rings: 8 }); m.restore();
    // Brusthöhle
    m.color(DARK).mat('stone'); m.save().t(0, 0.75, 0.15); BS1.blob(m, 0.7, 0.7, 0.45, { seg: 12, rings: 8 }); m.restore();
    // Rippenbögen
    m.color(SANDL).mat('bone');
    for (let k = 0; k < 4; k++) { const y = 0.35 + k * 0.28, pts = []; for (let j = 0; j <= 8; j++) { const a = -1.25 + j / 8 * 2.5; pts.push([Math.sin(a) * 0.82, y + Math.cos(a * 1.4) * 0.05, 0.12 + Math.cos(a) * 0.5]); } BS1.gtube(m, pts, 0.07, 6, { noise: 0.25, seed: k }); }
    // Rückenrunen + Kamm
    rune(m, 0, 1.05, -0.8, Math.PI, 0.4, 8); rune(m, -0.6, 0.6, -0.8, Math.PI, 0.3, 9); rune(m, 0.6, 0.6, -0.8, Math.PI, 0.3, 10);
    m.color(SANDL).mat('stone'); for (let k = 0; k < 5; k++) { m.save().t((k - 2) * 0.35, 1.4, -0.8).rx(-0.5); m.cone(0.13 - Math.abs(k - 2) * 0.015, 0.55 - Math.abs(k - 2) * 0.06, 5, { flat: true }); m.restore(); }
    // Schulterfassungen
    for (const sx of [-1, 1]) { m.color(GOLD).mat('gold'); m.save().t(sx * 1.55, 1.3, 0); m.rz(sx * 0.3); m.cyl(0.46, 0.46, 0.14, 12, { caps: true }); m.restore(); }
    // Kragen (Goldene Ringe)
    goldBand(m, 1.64, 0.95, 0.12, 14);
    m.jitter(0.06, 13).shadeByHeight(-0.2, 1.8, 0.3);
  });
  // abspringender Brustpanzer (zwei Hälften), in Phase 3 verschwunden
  const plate = (sx) => (m) => {
    m.color(SAND).mat('stone');
    slab(m, sx * 0.4, 0.95, 0.62, 0.85, 1.25, 0.28, 60 + sx, { bev: 0.3, tw: 0.04 });
    slab(m, sx * 0.4, 0.3, 0.58, 0.7, 0.4, 0.26, 62 + sx);
    m.color(GOLD).mat('gold'); m.save().t(sx * 0.4, 0.95, 0.78); m.box(0.7, 0.06, 0.04); m.restore(); m.save().t(sx * 0.4, 1.35, 0.78); m.box(0.7, 0.06, 0.04); m.restore();
    m.save().t(sx * 0.08, 0.95, 0.78); m.box(0.05, 1.1, 0.04); m.restore();
    rune(m, sx * 0.42, 0.95, 0.78, 0, 0.36, 15 + sx); rune(m, sx * 0.42, 0.55, 0.74, 0, 0.2, 18 + sx);
    m.jitter(0.06, 14);
  };
  regMesh('b3k_plL', plate(-1)); regMesh('b3k_plR', plate(1));
  regMesh('b3k_kern', (m) => {
    // Sanduhr: zwei Kegel, glühend, mit kreisendem Sandring
    m.color(GLOW, 2.2).mat('glow');
    m.save().t(0, 0.05, 0); m.cyl(0.0001, 0.32, 0.32, 10, { caps: false }); m.restore(); m.save().t(0, -0.37, 0); m.cyl(0.32, 0.0001, 0.32, 10, { caps: false }); m.restore();
    m.color('#fff0b0', 2.6); m.save().t(0, -0.02, 0); m.sphere(0.08, { seg: 8, rings: 5 }); m.restore();
    m.color(GOLD, 0.6).mat('gold'); for (const y of [0.4, -0.4]) { m.save().t(0, y, 0); m.cyl(0.36, 0.36, 0.05, 10); m.restore(); }
    m.color(SANDL, 0.8).mat('glow'); const ring = []; for (let k = 0; k <= 22; k++) { const a = k / 22 * TAU; ring.push([Math.cos(a) * 0.5, Math.sin(a * 3) * 0.05, Math.sin(a) * 0.5]); } BS1.gtube(m, ring, 0.025, 4, { caps: false });
    m.emissive(0);
  });
  regMesh('b3k_kopf', (m) => {
    m.color(SAND).mat('stone');
    slab(m, 0, 0.45, 0, 0.95, 0.95, 0.9, 71, { bev: 0.25, tw: 0.02 });
    slab(m, 0, 0.12, 0.1, 0.8, 0.3, 0.75, 72, { bev: 0.3 });  // Kiefer
    m.color(SAND2); slab(m, 0, 0.8, 0.38, 1.0, 0.22, 0.35, 73, { bev: 0.4 }); // Brauenwulst
    m.color(DARK); for (const sx of [-1, 1]) { m.save().t(sx * 0.26, 0.58, 0.45); m.box(0.28, 0.14, 0.12, { bevel: 0.03 }); m.restore(); }
    m.color(GLOW, 2.6).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 0.26, 0.58, 0.5).rz(sx * -0.15); m.box(0.22, 0.07, 0.04); m.restore(); } m.emissive(0);
    m.color(SAND2).mat('stone'); m.save().t(0, 0.38, 0.5).rx(0.2); m.wedge(0.2, 0.3, 0.2); m.restore();
    // Mundgitter
    m.color(DARK).mat('stone'); m.save().t(0, 0.14, 0.5); m.box(0.55, 0.14, 0.08); m.restore();
    m.color(SANDL).mat('bone'); for (let k = 0; k < 5; k++) { m.save().t((k - 2) * 0.11, 0.14, 0.55); m.box(0.045, 0.14, 0.04); m.restore(); }
    // Ohrenplatten + Goldbeschläge
    m.color(GOLD).mat('gold'); for (const sx of [-1, 1]) { m.save().t(sx * 0.52, 0.45, 0.02); m.box(0.08, 0.6, 0.55, { bevel: 0.03 }); m.restore(); m.save().t(sx * 0.2, 0.9, 0.38); m.box(0.3, 0.05, 0.08); m.restore(); }
    m.save().t(0, 0.73, 0.5); m.box(0.12, 0.2, 0.06); m.restore();
    m.jitter(0.06, 15).shadeByHeight(0, 1, 0.25);
  });
  regMesh('b3k_schmuck', (m) => {
    // Kopfschmuck: hoch zulaufende Krone mit Sonnenscheibe und Seitenflügeln
    m.color('#2f6a8a').mat('cloth');
    m.save().t(0, 0.02, -0.05); m.cyl(0.62, 0.45, 0.35, 12, { caps: false }); m.restore();
    m.color(GOLD).mat('gold'); m.save().t(0, 0.34, -0.05); m.lathe([[0.46, 0], [0.4, 0.2], [0.32, 0.55], [0.22, 0.95], [0.1, 1.2], [0.0, 1.28]], 12); m.restore();
    for (let k = 0; k < 3; k++) { m.save().t(0, 0.5 + k * 0.28, -0.05); m.cyl(0.35 - k * 0.07, 0.35 - k * 0.07, 0.05, 12, { caps: false }); m.restore(); }
    m.color('#2f6a8a').mat('cloth'); for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) { m.save().t(sx * 0.6, 0.15 - k * 0.1, -0.1).ry(sx * 0.4).rz(sx * (0.5 + k * 0.25)); m.box(0.5, 0.12, 0.08, { bevel: 0.03 }); m.restore(); }
    m.color(GLOW, 2.4).mat('glow'); m.save().t(0, 0.62, 0.3); m.sphere(0.13, { seg: 10, rings: 6, sy: 1.3 }); m.restore();
    m.color('#ffe9a0', 2.6); m.save().t(0, 0.62, 0.38); m.sphere(0.06, { seg: 6, rings: 4 }); m.restore(); m.emissive(0);
    m.color(RUST).mat('cloth').wind(0.9); for (const sx of [-1, 1]) { m.save().t(sx * 0.5, 0.2, -0.3).rz(sx * 0.2); m.rx(-0.1); m.card(0.25, 1.1, { bend: -0.15, windTop: 0.9 }); m.restore(); } m.wind(0);
    m.jitter(0.05, 16);
  });
  regMesh('b3k_schulter', (m) => {
    m.color(SAND2).mat('stone');
    m.save().t(0, 0.18, 0); BS1.blob(m, 0.72, 0.52, 0.66, { noise: 0.3, seed: 31, seg: 12, rings: 8 }); m.restore();
    slab(m, 0, 0.55, 0, 0.9, 0.3, 0.8, 81, { bev: 0.3 });
    m.color(GOLD).mat('gold'); m.save().t(0, 0.35, 0); m.cyl(0.74, 0.7, 0.1, 12, { caps: false }); m.restore();
    m.color(SANDL).mat('stone'); for (let k = 0; k < 4; k++) { const a = (k - 1.5) * 0.55; m.save().t(Math.sin(a) * 0.55, 0.62, Math.cos(a) * 0.5 - 0.15).rz(Math.sin(a) * 0.6).rx(-0.3); m.cone(0.13, 0.5, 5, { flat: true }); m.restore(); }
    rune(m, 0, 0.2, 0.68, 0, 0.3, 17);
    m.jitter(0.06, 17);
  });
  regMesh('b3k_arm', (m) => {
    m.color(SAND).mat('stone');
    slab(m, 0, -0.35, 0, 0.78, 0.7, 0.78, 91, { bev: 0.3 }); slab(m, 0, -0.95, 0.02, 0.72, 0.6, 0.72, 92, { bev: 0.3 }); slab(m, 0, -1.4, 0.04, 0.66, 0.4, 0.66, 93, { bev: 0.3 });
    goldBand(m, -0.7, 0.42, 0.1, 12); m.color(SANDL).mat('stone');
    for (let k = 0; k < 3; k++) { m.save().t(0.0, -0.4 - k * 0.45, -0.4).rx(-0.5); m.cone(0.09, 0.35, 5, { flat: true }); m.restore(); }
    rune(m, 0, -0.95, 0.4, 0, 0.24, 19);
    m.jitter(0.06, 19).shadeByHeight(-1.6, 0, 0.3);
  });
  regMesh('b3k_uarm', (m) => {
    m.color(SAND2).mat('stone');
    slab(m, 0, -0.45, 0, 1.0, 0.9, 1.0, 101, { bev: 0.28 }); slab(m, 0, -1.15, 0.03, 1.1, 0.7, 1.1, 102, { bev: 0.28 });
    m.color(GOLD).mat('gold'); m.save().t(0, -0.1, 0); m.cyl(0.58, 0.54, 0.14, 12, { caps: false }); m.restore(); m.save().t(0, -0.82, 0); m.cyl(0.62, 0.58, 0.1, 12, { caps: false }); m.restore();
    rune(m, 0, -0.5, 0.52, 0, 0.3, 21); rune(m, 0.54, -0.9, 0, Math.PI / 2, 0.3, 22);
    m.color(SANDL).mat('stone'); for (let k = 0; k < 4; k++) { m.save().t(-0.3 + k * 0.2, -0.55, -0.5).rx(-0.6); m.cone(0.08, 0.35, 5, { flat: true }); m.restore(); }
    m.jitter(0.06, 21).shadeByHeight(-1.6, 0, 0.3);
  });
  regMesh('b3k_faust', (m) => {
    m.color(SAND).mat('stone');
    slab(m, 0, -0.35, 0, 1.05, 0.8, 1.0, 111, { bev: 0.3 });
    for (let k = 0; k < 4; k++) slab(m, (k - 1.5) * 0.26, -0.8, 0.45, 0.24, 0.35, 0.28, 112 + k, { bev: 0.3 });
    slab(m, -0.55, -0.4, 0.3, 0.3, 0.45, 0.35, 117, { bev: 0.3 });
    m.color(GOLD).mat('gold'); m.save().t(0, -0.55, 0.52); m.box(1.0, 0.12, 0.12, { bevel: 0.04 }); m.restore();
    m.color(GLOW, 1.4).mat('glow'); for (let k = 0; k < 4; k++) { m.save().t((k - 1.5) * 0.26, -0.55, 0.6); m.sphere(0.05, { seg: 5, rings: 3 }); m.restore(); } m.emissive(0);
    m.jitter(0.06, 23);
  });
  const orb = (seed, r) => (m) => {
    m.color(SAND2).mat('stone'); m.rock(r, { seed, noise: 0.6, sy: 0.85, seg: 9, rings: 6 });
    m.color(GLOW, 1.8).mat('glow'); m.save().t(r * 0.2, r * 0.1, r * 0.8); m.box(r * 0.5, r * 0.1, r * 0.1); m.restore(); m.emissive(0);
    m.color(GOLD).mat('gold'); m.save().t(0, -r * 0.1, 0); m.cyl(r * 0.95, r * 0.95, r * 0.08, 9, { caps: false }); m.restore();
    m.jitter(0.08, seed);
  };
  regMesh('b3k_fels1', orb(3, 0.5)); regMesh('b3k_fels2', orb(5, 0.38)); regMesh('b3k_fels3', orb(8, 0.3));
  regMesh('b3k_risse', (m) => {
    m.color('#ffd060', 2).mat('glow');
    const crack = (x, y, z, n, s, seed) => { const pts = [[x, y, z]]; for (let k = 1; k <= n; k++) pts.push([pts[k - 1][0] + (hash3(seed, k, 1) - 0.5) * s, pts[k - 1][1] - s * 0.8, z + (hash3(seed, k, 2) - 0.2) * 0.05]); BS1.gtube(m, pts, 0.025, 4, { caps: false }); };
    crack(-0.3, 1.2, 0.75, 6, 0.28, 1); crack(0.55, 1.4, 0.74, 5, 0.25, 2); crack(0.1, 0.2, 0.55, 4, 0.2, 3);
    m.emissive(0);
  });

  const H = { hips: 2.2, legU: 1.25, legL: 1.1 };
  function golemDefK() {
    const P = [
      { n: 'root', piv: [0, 0, 0] },
      { n: 'hips', p: 'root', piv: [0, H.hips, 0] },
      { n: 'pelvis', p: 'hips', mesh: 'b3k_becken' },
      { n: 'torso', p: 'hips', piv: [0, 0.25, 0], mesh: 'b3k_rumpf' },
      { n: 'chest', p: 'torso', piv: [0, 0.95, 0], mesh: 'b3k_brust' },
      { n: 'core', p: 'chest', piv: [0, 0.8, 0.3], mesh: 'b3k_kern' },
      { n: 'plL', p: 'chest', piv: [0, 0, 0], mesh: 'b3k_plL' },
      { n: 'plR', p: 'chest', piv: [0, 0, 0], mesh: 'b3k_plR' },
      { n: 'cracks', p: 'chest', piv: [0, 0, 0], mesh: 'b3k_risse' },
      { n: 'head', p: 'chest', piv: [0, 1.75, 0.0], mesh: 'b3k_kopf' },
      { n: 'crown', p: 'head', piv: [0, 0.82, 0], mesh: 'b3k_schmuck' },
    ];
    for (const sx of [-1, 1]) {
      const S = sx < 0 ? 'L' : 'R', ms = sx < 0 ? [-1, 1, 1] : undefined;
      P.push({ n: 'pad' + S, p: 'chest', piv: [sx * 1.55, 1.25, 0], mesh: 'b3k_schulter', ms });
      P.push({ n: 'arm' + S, p: 'chest', piv: [sx * 1.55, 1.25, 0], mesh: 'b3k_arm', ms });
      P.push({ n: 'fore' + S, p: 'arm' + S, piv: [0, -1.55, 0.02], mesh: 'b3k_uarm', ms });
      P.push({ n: 'hand' + S, p: 'fore' + S, piv: [0, -1.5, 0.04], mesh: 'b3k_faust', ms });
      P.push({ n: 'leg' + S, p: 'hips', piv: [sx * 0.75, -0.05, 0], mesh: 'b3k_ober', ms });
      P.push({ n: 'shin' + S, p: 'leg' + S, piv: [0, -1.28, 0.03], mesh: 'b3k_unter', ms });
      P.push({ n: 'foot' + S, p: 'shin' + S, piv: [0, -1.1, 0], mesh: 'b3k_fuss', ms });
    }
    P.push({ n: 'orb1', p: 'root', mesh: 'b3k_fels1' }, { n: 'orb2', p: 'root', mesh: 'b3k_fels2' }, { n: 'orb3', p: 'root', mesh: 'b3k_fels3' }, { n: 'orb4', p: 'root', mesh: 'b3k_fels2' }, { n: 'orb5', p: 'root', mesh: 'b3k_fels3' });
    const def = mkDef(P); def.kind = 'bs2Golem'; def.height = 5.6; def.sc = 1; return def;
  }

  ANIMS.bs2Golem = (rig, s) => {
    const S = BS1.st(rig), t = s.t || 0, w = clamp(s.walk || 0, 0, 1.3), ph = (s.phase || 0) * 0.5, ch = BS2.ch(S), ro = BS2.roar(s), phv = S.ph;
    const br = Math.sin(t * 1.2), sn = Math.sin(ph), cs = Math.cos(ph);
    const sw = sn * 0.42 * w;
    let hipY = (Math.abs(cs) - 1) * 0.1 * w + br * 0.02, torso = 0.05 + 0.05 * w, chestX = br * 0.015, headX = -0.08, headY = Math.sin(t * 0.4) * 0.15 * (1 - w), jaw = 0;
    let aL = [-sw * 0.6 - 0.06, 0, -0.12], aR = [sw * 0.6 - 0.06, 0, 0.12], fL = [-0.3, 0, 0], fR = [-0.3, 0, 0];
    let lg = { L: [sw, Math.max(0, -cs) * 0.7 * w], R: [-sw, Math.max(0, cs) * 0.7 * w] }, crouch = 0, twist = 0, lean = 0, orbR = 3.1, orbH = 0, orbSp = 1, rise = 0;
    if (ch) {
      const k = ch.k, id = ch.id;
      if (id === 'slam' || id === 'spikes') {
        const up = ch.wind, dn = ch.hit;
        const a = lerp(-2.7 * up, -1.0, dn) * k; aL = [a, 0, 0.25 * up * (1 - dn) * k]; aR = [a, 0, -0.25 * up * (1 - dn) * k]; fL = fR = [lerp(-0.5 * up, 0.1, dn) * k, 0, 0];
        torso = lerp(-0.28 * up, 0.5, dn) * k; headX = lerp(-0.3 * up, 0.3, dn) * k; crouch = dn * k * 0.4; hipY -= 0.15 * up * k;
      } else if (id === 'sweep') {
        const wd = ch.wind, hit = ch.hit; twist = lerp(0.9 * wd, -1.0, hit) * k; aR = [-1.2 * Math.max(wd, hit) * k, lerp(0.8 * wd, -0.6, hit) * k, 0.4 * k]; aL = [-0.4 * k, 0, -0.3 * k]; torso = 0.1 * hit * k; hipY -= 0.15 * wd * k;
      } else if (id === 'charge') {
        const f = ch.wind * k; lean = 0.55 * f; aL = [0.9 * f, 0, -0.2]; aR = [0.9 * f, 0, 0.2]; fL = fR = [-0.4 * f, 0, 0]; headX = 0.4 * f; hipY -= 0.35 * f;
        if (ch.hit > 0 && ch.hit < 1) { const q = Math.sin(t * 22); lg = { L: [q * 0.7, Math.max(0, -q) * 1.0], R: [-q * 0.7, Math.max(0, q) * 1.0] }; hipY += Math.abs(q) * 0.15; }
      } else if (id === 'rain') {
        const up = ch.wind * k; aL = [-2.7 * up, 0, -0.5 * up]; aR = [-2.7 * up, 0, 0.5 * up]; torso = -0.3 * up; headX = -0.45 * up; orbR = lerp(3.1, 4.8, up); orbH = 3.0 * up; orbSp = 1 + 2.5 * up; jaw = 0.4 * up;
      } else if (id === 'summon') {
        const up = ch.wind * k; aL = [-0.9 * up, 0, -1.4 * up]; aR = [-0.9 * up, 0, 1.4 * up]; torso = -0.15 * up; headX = -0.4 * up; orbSp = 1 + 2 * up; orbR = 3.1 + 1.2 * up;
      } else if (id === 'nova') {
        const up = easeInOut(BS1.seg(ch.p, 0, 0.35)), dn = easeIn(BS1.seg(ch.p, 0.35, 0.5)), kk = 1 - easeInOut(BS1.seg(ch.p, 0.75, 1));
        aL = [lerp(-2.5 * up, -0.9, dn) * kk, 0, -0.5 * up * kk]; aR = [lerp(-2.5 * up, -0.9, dn) * kk, 0, 0.5 * up * kk]; torso = lerp(-0.25 * up, 0.5, dn) * kk; crouch = dn * kk * 0.5; headX = -0.35 * up * kk;
      }
    }
    if (ro) { aL = [-0.7 * ro, 0, -1.25 * ro]; aR = [-0.7 * ro, 0, 1.25 * ro]; torso = -0.22 * ro; headX = -0.45 * ro; jaw = 0.5 * ro; orbSp += ro * 2; chestX -= 0.2 * ro; }
    // Intro: aus dem Sand aufsteigen
    const ip = BS1.introP(S.intro, 'rise');
    if (ip >= 0) {
      rise = (1 - easeInOut(BS1.seg(ip, 0.05, 0.7))) * 3.6; const rr = Math.sin(BS1.seg(ip, 0.72, 1) * Math.PI);
      aL = [-0.7 * rr, 0, -1.2 * rr]; aR = [-0.7 * rr, 0, 1.2 * rr]; headX = -0.4 * rr + 0.5 * (1 - BS1.seg(ip, 0.3, 0.6)); torso += -0.2 * rr + 0.4 * (1 - BS1.seg(ip, 0.35, 0.7)); jaw = 0.4 * rr;
      orbR = lerp(0.6, 3.1, BS1.seg(ip, 0.3, 0.8)); orbH = (1 - BS1.seg(ip, 0.3, 0.8)) * -1;
    }
    // Tod: auseinanderfallen
    let fall = 0;
    if (s.dead > 0) { const a1 = easeInOut(BS1.dp(s, 0, 0.3)), a2 = easeIn(BS1.dp(s, 0.25, 0.85)); fall = a2; torso = -0.2 * a1 + 0.6 * a2; headX = -0.4 * a1 + 0.9 * a2; aL = [-0.8 * a1 * (1 - a2) - 0.4 * a2, 0, -0.4 * a1]; aR = [-0.8 * a1 * (1 - a2) - 0.4 * a2, 0, 0.4 * a1]; crouch = a2 * 1.2; hipY -= 1.0 * a2; jaw = 0.5 * a1; }
    // Setzen
    const legP = (S2, sg) => { setRot(rig, 'leg' + S2, lg[S2][0] - 0.05 - crouch * 0.6 + lean * 0.3, 0, sg * 0.03); setRot(rig, 'shin' + S2, lg[S2][1] + crouch * 1.1 + 0.05, 0, 0); setRot(rig, 'foot' + S2, -(lg[S2][0] - 0.05 - crouch * 0.6) - (lg[S2][1] + crouch * 1.1) - 0.05, 0, 0); };
    legP('L', -1); legP('R', 1);
    setPos(rig, 'hips', 0, hipY - rise, 0); setRot(rig, 'hips', lean * 0.5 + (fall ? 0.3 * fall : 0), Math.sin(ph) * 0.05 * w, Math.sin(ph) * 0.03 * w);
    setRot(rig, 'torso', torso * 0.6 + lean * 0.6, twist * 0.55 - Math.sin(ph) * 0.08 * w, 0);
    setRot(rig, 'chest', chestX + torso * 0.4 + lean * 0.3, twist * 0.45, 0);
    setRot(rig, 'head', headX, headY - twist * 0.4, 0);
    setRot(rig, 'crown', Math.sin(t * 1.1) * 0.02 - lean * 0.2, 0, 0);
    setRot(rig, 'armL', aL[0], aL[1], aL[2]); setRot(rig, 'armR', aR[0], aR[1], aR[2]);
    setRot(rig, 'foreL', fL[0] - 0.15, 0, 0); setRot(rig, 'foreR', fR[0] - 0.15, 0, 0);
    setRot(rig, 'handL', -0.15, 0, 0); setRot(rig, 'handR', -0.15, 0, 0);
    // Schulterpanzer folgen dem Arm leicht
    setRot(rig, 'padL', aL[0] * 0.35, 0, aL[2] * 0.4); setRot(rig, 'padR', aR[0] * 0.35, 0, aR[2] * 0.4);
    // Brustpanzer: Phase 2 öffnet, Phase 3 abgesprengt
    const open = clamp(phv, 0, 1) * 0.35 + clamp(phv - 1, 0, 1) * 4;
    const gone = clamp(phv - 1.05, 0, 1);
    setPos(rig, 'plL', -open * 0.4, open * 0.1, open * 0.5 + gone * 3); setRot(rig, 'plL', 0, -open * 0.15, open * 0.1 + gone * 1.5);
    setPos(rig, 'plR', open * 0.4, open * 0.1, open * 0.5 + gone * 3); setRot(rig, 'plR', 0, open * 0.15, -open * 0.1 - gone * 1.5);
    if (gone > 0.98) { BS2.show(rig, 'plL', 0); BS2.show(rig, 'plR', 0); }
    const beat = Math.pow(Math.max(0, Math.sin(t * (2 + phv * 1.2))), 6);
    setScl(rig, 'core', 1 + beat * 0.12 + phv * 0.12); setRot(rig, 'core', 0, t * (0.6 + phv), 0);
    BS2.show(rig, 'cracks', clamp(phv - 0.9, 0, 1));
    // Kreisende Felsen (zerfallen ab Phase 3 stärker, mehr Brocken)
    const nOrb = phv > 1.2 ? 5 : phv > 0.4 ? 4 : 3;
    for (let k = 1; k <= 5; k++) {
      const a = t * (0.7 + k * 0.12) * orbSp * (k % 2 ? 1 : -1) + k * 1.3, rr = orbR * (0.75 + (k % 3) * 0.2), y = 2.6 + Math.sin(t * 0.8 + k * 2) * 0.4 + (k % 3) * 0.5 + orbH + (k > 2 ? 0.9 : 0);
      setPos(rig, 'orb' + k, Math.cos(a) * rr, y - rise, Math.sin(a) * rr); setRot(rig, 'orb' + k, t * 0.5 * k, t * 0.7, 0);
      BS2.show(rig, 'orb' + k, k <= nOrb ? 1 : 0);
    }
    BS2.em(rig, 'core', 0.2 + phv * 0.3);
    if (s.hurt > 0) { addRot(rig, 'chest', -0.1 * s.hurt, 0, 0); addRot(rig, 'head', -0.12 * s.hurt, 0, 0); }
  };

  const sand = (x, y, z, v) => FX.add({ x, y, z, vx: rnd.range(-1, 1) * v, vy: rnd.range(0.2, 1.2), vz: rnd.range(-1, 1) * v, life: rnd.range(0.9, 1.7), size: 0.1, size2: 0.2, col: [0.86, 0.72, 0.42], add: false, a: 0.7, shape: 0, grav: 0.5, drag: 1.2 });
  BS1.boss('sandkoloss', {
    def: golemDefK,
    deathSlow: 0.4,
    fx(e, dt) {
      const ph = e.data.b1ph || 0;
      // Sandrieseln aus Fugen, Wirbel um die Füße
      if (rnd() < dt * (6 + ph * 6)) { const c = BS1.bone(e, rnd() < 0.5 ? 'chest' : 'torso', rnd.range(-1, 1), rnd.range(0, 1.2), rnd.range(-0.7, 0.8)); if (c) sand(c[0], c[1], c[2], 0.3); }
      if (rnd() < dt * (4 + ph * 4)) { const c = BS1.bone(e, rnd() < 0.5 ? 'footL' : 'footR', rnd.range(-0.4, 0.4), 0.1, rnd.range(0, 1)); if (c) sand(c[0], c[1], c[2], 0.8); }
      if (ph > 0.3 && rnd() < dt * 8) { const a = rnd() * TAU, r = rnd.range(2, 6); FX.add({ x: e.x + Math.cos(a) * r, y: e.y + rnd.range(0.3, 3), z: e.z + Math.sin(a) * r, vx: -Math.sin(a) * 4, vz: Math.cos(a) * 4, life: 1.1, size: 0.07, size2: 0.14, col: [0.9, 0.75, 0.45], add: false, a: 0.55, shape: 0 }); }
      BS2.steps(e, ['footL', 'footR'], 0.5, 0.14, 0.8);
    },
    draw(e, R) {
      const ph = e.data.b1ph || 0, k = BS2.deadK(e);
      BS2.light(e, 'core', 7 + ph * 2, 1.8, 1.0 + ph * 0.1, 0.25, 0, 0, 0.5, k);
      BS2.light(e, 'head', 3, 1.4, 0.8, 0.2, 0, 0.5, 0.5, k * (0.6 + ph * 0.2));
    },
    death(e, d0, d1) {
      const cross = (v) => d0 < v && d1 >= v;
      if (cross(0.02)) { AUDIO.play('roar', 1, 0.5); for (let i = 0; i < 30; i++) { const c = BS1.bone(e, 'chest', rnd.range(-1.3, 1.3), rnd.range(0, 1.8), rnd.range(-0.6, 0.8)); if (c) sand(c[0], c[1], c[2], 1.2); } }
      if (cross(0.55)) { G.shake = Math.max(G.shake, 0.8); AUDIO.play('slam', 1, 0.6); FXK.dust(e.x, e.y + 0.2, e.z + 1, 26); FX.debris(e.x, e.y + 0.8, e.z, 36, [[0.85, 0.72, 0.45], [0.7, 0.55, 0.3]], { speed: 6, s: 0.26 }); }
      if (cross(0.9)) { const c = BS1.bone(e, 'core'); if (c) { FXK.magic(c[0], c[1], c[2], [1, 0.7, 0.2], 40); FX.ring(c[0], e.y + 0.3, c[2], 1, 36, { out: 8, life: 0.9, size: 0.3, col: [1, 0.8, 0.3] }); } AUDIO.play('heal', 0.9); }
      if (d1 > 0.9 && rnd() < 0.5) { const c = BS1.bone(e, 'core'); if (c) sand(c[0] + rnd.range(-1, 1), c[1], c[2] + rnd.range(-1, 1), 0.6); }
    },
  });
  if (typeof ENEMIES !== 'undefined' && ENEMIES.boss_sandkoloss) { ENEMIES.boss_sandkoloss.height = 5.6; ENEMIES.boss_sandkoloss.radius = 1.9; }
}
