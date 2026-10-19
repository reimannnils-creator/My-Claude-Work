// Boss 5: Die Moorhexe – Brauerin der Fäulnis. Gebeugte Hexe mit Hakennase, Warzen, windschiefem Spitzhut, zerlumptem Moorgewand,
// Giftflaschen am Gürtel, knorrigem Stab mit Irrlicht-Laterne, schwebendem Brodelkessel und zwei Raben.
// Phasen: 60 % Kessel kocht über (Pilze, Schleim, mehr Blasen), 30 % „wird zum Sumpf“ (Unterleib löst sich in Moorranken auf, Haare wuchern).

{
  const SKIN = '#8fae68', SKIN2 = '#6f9050', ROBE = '#33472a', ROBE2 = '#1d2b1a', PURP = '#4a3262', HAT = '#2a2140', GLOW = '#b4ff3c', WOOD = '#4a3624', IRON = '#26262c';

  regMesh('b5h_robe', (m) => {
    m.color(ROBE).mat('robe');
    BS2.flute(m, [[0.36, 0.1], [0.5, -0.2], [0.7, -0.65], [0.86, -1.1], [0.98, -1.55], [1.06, -1.95], [1.1, -2.15]], 16, 6, 0.1, 5, '#3c5530', '#1e2c18');
    // Flicken und Moos
    m.color(PURP).mat('cloth'); for (const [a, y, s] of [[0.5, -1.0, 0.3], [2.2, -1.4, 0.34], [4.0, -0.8, 0.26], [5.3, -1.6, 0.3]]) { m.save().t(Math.cos(a) * (0.8 + (-y) * 0.1), y, Math.sin(a) * (0.8 + (-y) * 0.1)).ry(-a + Math.PI / 2); m.box(s, s * 1.1, 0.05, { bevel: 0.02 }); m.restore(); }
    // zerfranster Saum: hängende Lumpen
    m.color('#243820').mat('cloth').wind(0.8);
    for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; BS1.strand(m, [Math.cos(a) * 1.08, -2.0, Math.sin(a) * 1.08], 0.35 + hash3(k, 3, 1) * 0.45, 0.2, a + Math.PI / 2, 0.15); }
    m.wind(0).color('#5a7a2a').mat('moss'); for (let k = 0; k < 8; k++) { const a = k * 0.8; m.save().t(Math.cos(a) * 0.95, -1.9, Math.sin(a) * 0.95); BS1.blob(m, 0.2, 0.08, 0.2, { noise: 0.5, seed: k, hemi: true, seg: 8, rings: 3 }); m.restore(); }
    m.jitter(0.06, 3).shadeByHeight(-2.2, 0.1, 0.35);
  });
  regMesh('b5h_fuss', (m) => {
    m.color('#3a2a20').mat('leather');
    m.save().t(0, 0.12, 0.1); BS1.blob(m, 0.17, 0.12, 0.34, { seg: 8, rings: 6 }); m.restore();
    BS1.gtube(m, [[0, 0.14, 0.3], [0, 0.2, 0.5], [0, 0.38, 0.6]], (t) => 0.1 * (1 - t * 0.8), 6);
    m.color('#8a6a3a').mat('metal'); m.save().t(0, 0.2, 0.2); m.box(0.2, 0.06, 0.08); m.restore();
  });
  regMesh('b5h_torso', (m) => {
    m.color(ROBE).mat('robe');
    m.save().t(0, 0.5, 0); BS1.blob(m, 0.52, 0.62, 0.42, { noise: 0.1, seed: 4, seg: 14, rings: 10 }); m.restore();
    // Buckel
    m.color(ROBE2); m.save().t(0, 0.75, -0.36); BS1.blob(m, 0.4, 0.34, 0.3, { noise: 0.2, seed: 6, seg: 10, rings: 7 }); m.restore();
    // Schultertuch
    m.color('#5b3b78').mat('cloth');
    BS2.cloth(m, 5, 10, (k, i) => { const a = (i / 9 - 0.5) * 3.0; return [Math.sin(a) * (0.55 + k * 0.05), 1.0 - k * 0.2 - Math.abs(Math.sin(a)) * 0.05 * k + Math.cos(a) * 0.08, Math.cos(a) * (0.44 + k * 0.05) - 0.02]; }, { col2: '#34204a', grad: true, wind1: 0.5 });
    // Gürtel mit Flaschen und Kräuterbündeln
    m.color('#3a2a1c').mat('leather'); m.save().t(0, 0.08, 0); m.cyl(0.5, 0.54, 0.16, 14, { caps: false }); m.restore();
    m.color('#c8a050').mat('gold'); m.save().t(0, 0.08, 0.5); m.box(0.18, 0.18, 0.05, { bevel: 0.02 }); m.restore();
    const bottle = (x, z, col, ry, h) => { m.save().t(x, 0.0, z).ry(ry); m.color('#6a4a30').mat('leather'); m.cyl(0.015, 0.015, 0.2, 4); m.color('#c8d8c0').mat('crystal'); m.save().t(0, -0.3, 0); m.cyl(0.07, 0.07, h, 8); m.t(0, h, 0); m.cyl(0.07, 0.025, 0.08, 8); m.t(0, 0.08, 0); m.cyl(0.025, 0.025, 0.07, 6); m.restore(); m.color(col, 1.1).mat('glow'); m.save().t(0, -0.29, 0); m.cyl(0.055, 0.055, h * 0.85, 8); m.restore(); m.emissive(0); m.restore(); };
    bottle(0.3, 0.42, '#b4ff3c', 0.2, 0.2); bottle(0.45, 0.28, '#ff7ad8', 0.5, 0.17); bottle(-0.3, 0.44, '#7ad8ff', -0.2, 0.22); bottle(-0.46, 0.26, '#ffb43c', -0.5, 0.16);
    m.color('#6a8a30').mat('leaf'); for (let k = 0; k < 3; k++) { m.save().t(-0.1 + k * 0.1, -0.05, 0.5).rz(0.2 * (k - 1)); m.cone(0.04, 0.3, 5); m.restore(); }
    m.jitter(0.06, 5).shadeByHeight(0, 1.1, 0.25);
  });
  regMesh('b5h_kopf', (m) => {
    m.color(SKIN).mat('skin');
    m.save().t(0, 0.3, 0.04); BS1.blob(m, 0.3, 0.34, 0.3, { noise: 0.06, seed: 12, seg: 14, rings: 10, fn: (x, y, z) => 1 + Math.max(0, -y) * 0.0 + Math.max(0, z) * 0.05 }); m.restore();
    // Kinn
    m.color(SKIN2); m.save().t(0.0, 0.05, 0.22).rx(-0.5); BS1.blob(m, 0.12, 0.2, 0.1, { seg: 8, rings: 6 }); m.restore();
    m.color(SKIN); BS1.gtube(m, [[0, 0.3, 0.28], [0, 0.22, 0.46], [0.01, 0.1, 0.56], [0.0, 0.0, 0.52]], (t) => 0.075 * (1 - t * 0.6), 8, { noise: 0.15, seed: 3 });
    // Nasenwarze, Warzen
    m.color('#6f9a3a'); for (const [x, y, z, r] of [[0.015, 0.06, 0.55, 0.035], [-0.16, 0.22, 0.26, 0.03], [0.2, 0.12, 0.2, 0.028], [-0.08, 0.5, 0.2, 0.025]]) { m.save().t(x, y, z); m.sphere(r, { seg: 6, rings: 4 }); m.restore(); }
    // Augen
    m.color('#1a2410').mat('smooth'); for (const sx of [-1, 1]) { m.save().t(sx * 0.12, 0.38, 0.27); BS1.blob(m, 0.07, 0.05, 0.04, { seg: 8, rings: 5 }); m.restore(); }
    m.color(GLOW, 2.2).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 0.12, 0.38, 0.31); m.sphere(0.04, { seg: 7, rings: 5 }); m.restore(); } m.emissive(0);
    m.color(SKIN2).mat('skin'); for (const sx of [-1, 1]) { m.save().t(sx * 0.12, 0.45, 0.3).rz(sx * -0.25); m.box(0.16, 0.03, 0.05); m.restore(); }
    // Mund mit schiefem Grinsen und Zähnen
    m.color('#2a1810').mat('smooth'); m.save().t(0.02, 0.0, 0.3).rz(0.12); m.box(0.2, 0.025, 0.05); m.restore();
    m.color('#e0d8a8').mat('bone'); for (const x of [-0.05, 0.03, 0.09]) { m.save().t(x, 0.0, 0.32); m.box(0.025, 0.05, 0.02); m.restore(); }
    // Ohren
    m.color(SKIN); for (const sx of [-1, 1]) { m.save().t(sx * 0.31, 0.34, 0.0).rz(sx * -1.2).ry(sx * 0.2); m.cone(0.07, 0.3, 5); m.restore(); }
    m.jitter(0.05, 12);
  });
  regMesh('b5h_hut', (m) => {
    // Krempe + gebogene Spitze (Spitze eigenes Teil)
    m.color(HAT).mat('cloth');
    const rim = []; m.save().t(0, 0, 0); m.lathe([[0.74, -0.03], [0.62, 0.0], [0.45, 0.08], [0.36, 0.14]], 18); m.restore();
    BS1.gtube(m, [[0, 0.1, 0], [0, 0.5, 0], [0.0, 0.95, 0]], (t) => 0.4 - t * 0.17, 14, { noise: 0.05, seed: 3, caps: false });
    m.color('#6a8a30').mat('leather'); m.save().t(0, 0.15, 0); m.cyl(0.4, 0.37, 0.14, 14, { caps: false }); m.restore();
    m.color('#d4b050').mat('gold'); m.save().t(0, 0.22, 0.38); m.box(0.2, 0.2, 0.06, { bevel: 0.03 }); m.restore(); m.color('#2a2140'); m.save().t(0, 0.22, 0.42); m.box(0.1, 0.1, 0.04); m.restore();
    // Wellen der Krempe + hängende Anhänger
    m.color('#4a3a64').mat('cloth'); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; m.save().t(Math.cos(a) * 0.7, -0.05, Math.sin(a) * 0.7).ry(-a); m.cyl(0.04, 0.02, 0.06, 5); m.restore(); }
    m.color('#e6dfb0').mat('bone'); for (let k = 0; k < 3; k++) { const a = 0.8 + k * 1.9; m.save().t(Math.cos(a) * 0.66, -0.2, Math.sin(a) * 0.66); m.sphere(0.04, { seg: 6, rings: 4 }); m.restore(); }
    m.color('#b4ff3c', 1.3).mat('glow'); m.save().t(0.5, -0.12, 0.5); m.sphere(0.04, { seg: 6, rings: 4 }); m.restore(); m.emissive(0);
    m.jitter(0.05, 13);
  });
  regMesh('b5h_hutspitze', (m) => {
    m.color(HAT).mat('cloth');
    BS1.gtube(m, [[0, 0, 0], [0.0, 0.3, 0.0], [0.0, 0.6, -0.1], [0.0, 0.8, -0.3], [0.0, 0.85, -0.55]], (t) => 0.23 * (1 - t) + 0.01, 12, { noise: 0.05, seed: 4, caps: false });
    m.color('#b4ff3c', 1.4).mat('glow'); m.save().t(0, 0.84, -0.58); m.sphere(0.05, { seg: 6, rings: 4 }); m.restore(); m.emissive(0);
    m.jitter(0.05, 14);
  });
  regMesh('b5h_haar', (m) => {
    m.color('#8a9a80').mat('hair').wind(0.6);
    for (let k = 0; k < 9; k++) { const x = (k - 4) * 0.075; BS2.cloth(m, 9, 3, (r, i) => [x + (i - 1) * 0.04 + Math.sin(r * 1.2 + k) * 0.04, 0.55 - r * 0.28, -0.22 - r * 0.07 - Math.abs(k - 4) * 0.025 + (r > 6 ? Math.sin(t0(k) + r) * 0.04 : 0)], { col2: '#5a6a50', grad: true, wind0: 0.1, wind1: 1 }); }
    m.color('#4f7a2a').mat('leaf'); for (let k = 0; k < 5; k++) { m.save().t((k - 2) * 0.12, 0.4 - k % 2 * 0.2, -0.3).rz((k - 2) * 0.3); m.card(0.1, 0.45, { bend: 0.1, windTop: 0.9 }); m.restore(); }
    m.wind(0);
    function t0(k) { return k * 1.7; }
  });
  regMesh('b5h_arm', (m) => {
    m.color(ROBE).mat('robe');
    BS1.gtube(m, BS1.path([0, 0.08, 0], [0, -0.75, 0.05], 5, { wob: 0.03, seed: 2 }), (t) => 0.11 + t * 0.07, 8, { noise: 0.12, seed: 3 });
    m.color('#243820').mat('cloth').wind(0.6); for (let k = 0; k < 4; k++) BS1.strand(m, [(k - 1.5) * 0.06, -0.7, 0.0], 0.3 + k * 0.05, 0.08, k, 0.1); m.wind(0);
    m.jitter(0.05, 4);
  });
  regMesh('b5h_unterarm', (m) => {
    m.color(SKIN).mat('skin');
    BS1.gtube(m, BS1.path([0, 0.05, 0], [0, -0.8, 0.04], 5, { wob: 0.02, seed: 5 }), (t) => 0.075 - t * 0.02, 7, { noise: 0.2, seed: 4 });
    m.color('#3a2a1c').mat('leather'); m.save().t(0, -0.15, 0); m.cyl(0.1, 0.095, 0.2, 8, { caps: false }); m.restore();
    m.color('#c8a050').mat('gold'); for (const y of [-0.08, -0.22]) { m.save().t(0, y, 0); m.cyl(0.108, 0.108, 0.025, 8, { caps: false }); m.restore(); }
    m.jitter(0.05, 5);
  });
  regMesh('b5h_hand', (m) => {
    m.color(SKIN2).mat('skin'); m.save().t(0, -0.05, 0.02); BS1.blob(m, 0.07, 0.09, 0.05, { seg: 7, rings: 5 }); m.restore();
    m.color('#5a4a38').mat('bone'); for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.04; BS1.claw(m, [x, -0.1, 0.03], [x * 0.5, -1, 0.5], 0.28 - Math.abs(x) * 0.5, 0.014, 0.4, 5, [0, 0, 1], { col0: SKIN2, col1: '#4a3a2a', colAt: 0.55 }); }
    BS1.claw(m, [-0.06, -0.04, 0.03], [-0.8, -0.4, 0.6], 0.18, 0.015, 0.3, 5, [0, 1, 0]);
  });
  regMesh('b5h_stab', (m) => {
    m.color(WOOD).mat('wood');
    BS1.gtube(m, [[0, -1.5, 0], [0.03, -0.3, 0], [-0.02, 0.8, 0.02], [0.03, 1.6, 0], [0.0, 2.0, 0]], (t) => 0.06 + 0.02 * Math.sin(t * 12), 7, { noise: 0.3, seed: 5 });
    // Astgabel oben mit Laterne
    for (const sx of [-1, 1]) BS1.gtube(m, [[0, 1.8, 0], [sx * 0.2, 2.05, 0], [sx * 0.24, 2.4, 0]], (t) => 0.04 * (1 - t * 0.5), 6, { noise: 0.2 });
    m.color('#c8a050').mat('metal'); m.save().t(0, 2.45, 0); m.cyl(0.14, 0.17, 0.05, 8); m.restore(); m.save().t(0, 1.98, 0); m.cyl(0.17, 0.14, 0.05, 8); m.restore();
    m.color(GLOW, 1.8).mat('glow'); m.save().t(0, 2.2, 0); m.sphere(0.13, { seg: 9, rings: 6, sy: 1.25 }); m.restore(); m.color('#f0ffc0', 2.4); m.save().t(0, 2.2, 0); m.sphere(0.06, { seg: 6, rings: 4 }); m.restore(); m.emissive(0);
    m.color('#cfd8b8').mat('crystal'); for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; m.save().t(Math.cos(a) * 0.15, 2.2, Math.sin(a) * 0.15); m.cyl(0.012, 0.012, 0.45, 4); m.t(0, 0.22 - 0.22, 0); m.restore(); }
    // Schädel + Federn am Stab
    m.color('#e6dfb0').mat('bone'); m.save().t(0.05, 1.4, 0.07); BS1.blob(m, 0.09, 0.09, 0.09, { seg: 8, rings: 6 }); m.restore(); m.color('#1a1a1a'); for (const sx of [-1, 1]) { m.save().t(0.05 + sx * 0.03, 1.42, 0.14); m.sphere(0.02, { seg: 5, rings: 3 }); m.restore(); }
    m.color('#2a2a3a').mat('feather'); for (let k = 0; k < 3; k++) { m.save().t(0.0, 1.25 - k * 0.07, 0.04).rz(0.4 + k * 0.2).ry(k); m.card(0.06, 0.35, { bend: 0.05, windTop: 0.4 }); m.restore(); }
    m.jitter(0.05, 6);
  });
  regMesh('b5h_kessel', (m) => {
    m.color(IRON).mat('metal');
    m.lathe([[0.0, -0.55], [0.38, -0.5], [0.62, -0.25], [0.74, 0.1], [0.7, 0.4], [0.74, 0.5], [0.66, 0.5]], 16);
    m.save().t(0, 0.5, 0); m.torus(0.7, 0.05, 16, 6); m.restore();
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5; m.save().t(Math.cos(a) * 0.4, -0.5, Math.sin(a) * 0.4).rz(0.3).ry(-a); m.cyl(0.07, 0.04, 0.3, 6); m.restore(); }
    for (const sx of [-1, 1]) { m.save().t(sx * 0.78, 0.3, 0); m.torus(0.14, 0.03, 10, 5); m.restore(); }
    // Totenkopf-Zeichen + Nieten
    m.color('#8a8a92').mat('plate'); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; m.save().t(Math.cos(a) * 0.72, 0.42, Math.sin(a) * 0.72); m.sphere(0.025, { seg: 5, rings: 3 }); m.restore(); }
    m.color('#6a8a30').mat('smooth'); m.save().t(0, 0.1, 0.74); m.sphere(0.12, { seg: 8, rings: 5, sy: 1.2 }); m.restore();
    m.color(GLOW, 1.2).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 0.04, 0.12, 0.84); m.sphere(0.02, { seg: 5, rings: 3 }); m.restore(); } m.emissive(0);
    // Schleimtropfen am Rand
    m.color('#6cd028', 0.5).mat('slime'); for (let k = 0; k < 5; k++) { const a = k * 1.3; BS1.gtube(m, [[Math.cos(a) * 0.74, 0.5, Math.sin(a) * 0.74], [Math.cos(a) * 0.78, 0.2, Math.sin(a) * 0.78], [Math.cos(a) * 0.78, 0.05 - (k % 2) * 0.1, Math.sin(a) * 0.78]], 0.035, 5); } m.emissive(0);
    m.jitter(0.05, 7).shadeByHeight(-0.6, 0.6, 0.3);
  });
  regMesh('b5h_sud', (m) => {
    m.color(GLOW, 1.1).mat('glow'); m.save().t(0, 0.46, 0); m.cyl(0.66, 0.66, 0.06, 16); m.restore();
    m.color('#d0ff60', 1.6); for (let k = 0; k < 9; k++) { const a = k * 2.4, r = 0.1 + (k % 4) * 0.13; m.save().t(Math.cos(a) * r, 0.52 + (k % 3) * 0.03, Math.sin(a) * r); BS1.blob(m, 0.08 + (k % 3) * 0.03, 0.08, 0.08, { seg: 7, rings: 5 }); m.restore(); } m.emissive(0);
  });
  regMesh('b5h_sumpf', (m) => {
    // Phase 3: Moorlache mit Ranken und Blasen, wird unter die Hexe geblendet
    m.color('#2a3a1c').mat('slime'); m.save().t(0, 0.04, 0); m.cyl(1.9, 1.5, 0.08, 18, { rings: 1 }); m.restore();
    m.color('#6cd028', 0.6).mat('glow'); for (let k = 0; k < 12; k++) { const a = k * 2.1, r = 0.5 + (k % 5) * 0.28; m.save().t(Math.cos(a) * r, 0.1, Math.sin(a) * r); BS1.blob(m, 0.12 + (k % 3) * 0.05, 0.07, 0.12 + (k % 3) * 0.05, { seg: 8, rings: 4, hemi: true }); m.restore(); } m.emissive(0);
    m.color('#3c5a22').mat('leaf');
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, r0 = 0.8 + (k % 3) * 0.2; const pts = BS1.path([Math.cos(a) * r0, 0.1, Math.sin(a) * r0], [Math.cos(a + 0.3) * (r0 + 0.5), 1.1 + (k % 3) * 0.4, Math.sin(a + 0.3) * (r0 + 0.5)], 6, { bend: 0.3, side: [Math.cos(a + 1.5), 0.2, Math.sin(a + 1.5)], wob: 0.15, seed: k }); BS1.gtube(m, pts, (t) => 0.1 * (1 - t * 0.8), 6, { noise: 0.2, seed: k }); }
    m.jitter(0.06, 8);
  });
  regMesh('b5h_pilze', (m) => {
    // Phase 2: Giftpilze und Schleim auf dem Gewand
    for (let k = 0; k < 7; k++) { const a = k * 1.1, y = -0.3 - k * 0.22; const x = Math.cos(a) * (0.65 + (-y) * 0.2), z = Math.sin(a) * (0.65 + (-y) * 0.2); m.save().t(x, y, z).ry(-a).rz(-0.9); m.color('#ece0b8').mat('smooth'); m.cyl(0.03, 0.03, 0.14, 5); m.t(0, 0.14, 0); m.color(k % 2 ? '#c84a8a' : '#6cd028', 0.4).mat('smooth'); m.sphere(0.1 + (k % 3) * 0.025, { seg: 8, rings: 4, hemi: true }); m.restore(); }
    m.emissive(0);
  });
  regMesh('b5h_rabe', (m) => {
    m.color('#1c1c26').mat('feather');
    m.save().rx(0.1); BS1.blob(m, 0.16, 0.14, 0.3, { seg: 9, rings: 7 }); m.restore();
    m.save().t(0, 0.1, 0.28); BS1.blob(m, 0.1, 0.1, 0.1, { seg: 8, rings: 6 }); m.restore();
    m.color('#3a3a4a').mat('bone'); m.save().t(0, 0.09, 0.4).rx(Math.PI / 2 - 0.1); m.cone(0.04, 0.16, 5); m.restore();
    m.color('#ffd040', 1.2).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 0.05, 0.14, 0.34); m.sphere(0.018, { seg: 5, rings: 3 }); m.restore(); } m.emissive(0);
    m.color('#1c1c26').mat('feather'); m.save().t(0, 0.02, -0.28).rx(-0.3); m.card(0.2, 0.35, { bend: 0.05 }); m.restore();
  });
  regMesh('b5h_rflug', (m) => {
    m.color('#1c1c26').mat('feather'); for (let k = 0; k < 5; k++) { m.save().t(0.05 + k * 0.1, 0, -0.04 * k).rz(-1.55 + k * 0.1).ry(0); m.card(0.12, 0.45 - k * 0.04, { bend: 0.02, windTop: 0.2 }); m.restore(); }
    m.save().t(0.1, 0, 0).rz(-1.57); m.card(0.2, 0.3, {}); m.restore();
  });

  function hexeDef() {
    const P = [
      { n: 'root', piv: [0, 0, 0] },
      { n: 'hips', p: 'root', piv: [0, 2.15, 0] },
      { n: 'robe', p: 'hips', mesh: 'b5h_robe' },
      { n: 'shrooms', p: 'robe', mesh: 'b5h_pilze' },
      { n: 'footL', p: 'hips', piv: [-0.32, -2.1, 0.1], mesh: 'b5h_fuss' },
      { n: 'footR', p: 'hips', piv: [0.32, -2.1, 0.1], mesh: 'b5h_fuss', ms: [-1, 1, 1] },
      { n: 'torso', p: 'hips', piv: [0, 0.1, 0], mesh: 'b5h_torso' },
      { n: 'head', p: 'torso', piv: [0, 1.15, 0.18], mesh: 'b5h_kopf' },
      { n: 'hat', p: 'head', piv: [0, 0.62, -0.02], mesh: 'b5h_hut' },
      { n: 'hatTip', p: 'hat', piv: [0, 0.95, 0], mesh: 'b5h_hutspitze' },
      { n: 'hair', p: 'head', piv: [0, 0.5, 0], mesh: 'b5h_haar' },
    ];
    for (const sx of [-1, 1]) {
      const S = sx < 0 ? 'L' : 'R', ms = sx < 0 ? [-1, 1, 1] : undefined;
      P.push({ n: 'arm' + S, p: 'torso', piv: [sx * 0.55, 1.0, 0.0], mesh: 'b5h_arm', ms });
      P.push({ n: 'fore' + S, p: 'arm' + S, piv: [0, -0.78, 0.05], mesh: 'b5h_unterarm', ms });
      P.push({ n: 'hand' + S, p: 'fore' + S, piv: [0, -0.8, 0.03], mesh: 'b5h_hand', ms });
    }
    P.push({ n: 'staff', p: 'handR', piv: [0, -0.15, 0.08], mesh: 'b5h_stab' });
    P.push({ n: 'cauldron', p: 'root', mesh: 'b5h_kessel' }, { n: 'brew', p: 'cauldron', mesh: 'b5h_sud' });
    P.push({ n: 'bog', p: 'root', mesh: 'b5h_sumpf' });
    for (const k of [1, 2]) { P.push({ n: 'rav' + k, p: 'root', mesh: 'b5h_rabe' }, { n: 'rwL' + k, p: 'rav' + k, piv: [-0.1, 0.08, 0], mesh: 'b5h_rflug', ms: [-1, 1, 1] }, { n: 'rwR' + k, p: 'rav' + k, piv: [0.1, 0.08, 0], mesh: 'b5h_rflug' }); }
    const def = mkDef(P); def.kind = 'bs2Hexe'; def.height = 4.2; def.sc = 1; return def;
  }

  ANIMS.bs2Hexe = (rig, s) => {
    const S = BS1.st(rig), t = s.t || 0, w = clamp(s.walk || 0, 0, 1.3), ph = (s.phase || 0) * 0.6, ch = BS2.ch(S), ro = BS2.roar(s), phv = S.ph;
    const br = Math.sin(t * 1.8), sn = Math.sin(ph), cs = Math.cos(ph);
    let hipY = (Math.abs(cs) - 1) * 0.06 * w + br * 0.02, torso = 0.28 + 0.05 * w, headX = 0.15, headY = Math.sin(t * 0.6) * 0.2 * (1 - w) + Math.sin(t * 0.17) * 0.1, tw = 0;
    let aL = [-0.4, 0, -0.2 + br * 0.03], aR = [-0.5, 0, 0.2], fL = [-0.7, 0, 0], fR = [-0.9, 0, 0], staffX = -0.1, cx = -2.0, cy = 2.1, cz = 0.8, ct = 0, brewS = 1, sink = 0, squash = 1;
    if (ch) {
      const k = ch.k, id = ch.id;
      if (id === 'zone') { aL = [-1.3 * ch.wind * k - 0.4, 0, -0.5 * ch.wind * k]; fL = [-0.4, 0, 0]; torso += 0.2 * ch.u * k; ct = -0.9 * ch.u * k; cx += 0.9 * ch.u * k; brewS = 1 + 0.4 * ch.u * k; }
      else if (id === 'volley') { const th = easeOut(BS1.seg(ch.p, 0, 0.25)) * k; aR = [-1.55 * th - 0.5 * (1 - th), 0, 0.15]; fR = [-0.2 * th - 0.9 * (1 - th), 0, 0]; staffX = -1.2 * th; torso -= 0.15 * th; headX -= 0.1 * th; }
      else if (id === 'summon') { const up = ch.wind * k; aR = [-2.6 * up - 0.5 * (1 - up), 0, 0.3 * up]; fR = [-0.3 * up - 0.9 * (1 - up), 0, 0]; aL = [-2.2 * up - 0.4 * (1 - up), 0, -0.4 * up]; torso -= 0.25 * up; headX = -0.35 * up; brewS = 1 + 0.6 * up; cy += 0.5 * up; }
      else if (id === 'teleport') { squash = 1 - 0.7 * Math.sin(clamp(ch.p * 2, 0, 1) * Math.PI * 0.5) * (ch.p < 0.5 ? 1 : 0); tw = ch.p * TAU * 2 * (ch.p < 0.5 ? 1 : 0); }
      else if (id === 'rain') { const up = ch.wind * k; aL = [-2.6 * up, 0, -0.4 * up]; aR = [-2.6 * up, 0, 0.4 * up]; torso -= 0.3 * up; headX = -0.5 * up; ct = 0.6 * up; cy += 0.8 * up; brewS = 1 + 0.8 * up; }
      else if (id === 'nova') { const up = ch.u; aL = [-0.5 * up, 0, -1.4 * up]; aR = [-0.5 * up, 0, 1.4 * up]; torso -= 0.35 * up; headX = -0.55 * up; brewS = 1 + 1.0 * up; }
    }
    if (ro) { aL = [-0.5 * ro, 0, -1.3 * ro]; aR = [-0.5 * ro, 0, 1.3 * ro]; torso -= 0.3 * ro; headX -= 0.55 * ro; brewS += ro; }
    // Intro: Kessel-Blubbern, Hexe richtet sich kichernd auf
    const ip = BS1.introP(S.intro, 'cackle');
    if (ip >= 0) { const o = Math.sin(BS1.seg(ip, 0.3, 1) * Math.PI), q = Math.sin(t * 22) * 0.04 * o; aL = [-0.6 * o, 0, -1.1 * o]; aR = [-0.9 * o, 0, 1.1 * o]; torso -= 0.3 * o + q; headX -= 0.5 * o; brewS = 1 + o * 0.8; }
    if (s.dead > 0) { const a1 = easeInOut(BS1.dp(s, 0, 0.3)), a2 = easeIn(BS1.dp(s, 0.2, 0.85)); torso = 0.3 + 0.6 * a2; headX = 0.15 - 0.4 * a1 + 0.9 * a2; aL = [-0.9 * a1, 0, -0.8 * a1]; aR = [-0.9 * a1, 0, 0.8 * a1]; sink = 1.6 * a2; squash = 1 - 0.45 * a2; ct = 1.2 * a2; }
    // Phase 3: Unterleib löst sich auf
    const bog = clamp(phv - 1.2, 0, 1) * 1.6; sink += 0.5 * clamp(bog, 0, 1);
    setPos(rig, 'hips', 0, hipY - sink, 0); setScl(rig, 'hips', squash);
    setRot(rig, 'hips', 0, tw + Math.sin(ph) * 0.06 * w, Math.sin(ph) * 0.04 * w);
    setRot(rig, 'robe', Math.sin(t * 1.5) * 0.03, 0, Math.sin(t * 1.2) * 0.03 + sn * 0.05 * w);
    setRot(rig, 'footL', Math.max(0, sn) * 0.5 * w, 0, 0); setRot(rig, 'footR', Math.max(0, -sn) * 0.5 * w, 0, 0); setPos(rig, 'footL', 0, Math.max(0, sn) * 0.25 * w, sn * 0.2 * w); setPos(rig, 'footR', 0, Math.max(0, -sn) * 0.25 * w, -sn * 0.2 * w);
    setRot(rig, 'torso', torso, 0, 0); setRot(rig, 'head', headX, headY, Math.sin(t * 0.9) * 0.05);
    setRot(rig, 'hat', Math.sin(t * 1.2) * 0.04, 0, Math.sin(t * 0.9) * 0.05); setRot(rig, 'hatTip', 0.1 + Math.sin(t * 2.2) * 0.12 + w * 0.2, 0, Math.sin(t * 1.7) * 0.1);
    setRot(rig, 'hair', 0.1 + Math.sin(t * 1.3) * 0.05, 0, 0);
    setRot(rig, 'armL', aL[0], aL[1], aL[2]); setRot(rig, 'armR', aR[0], aR[1], aR[2]); setRot(rig, 'foreL', fL[0], 0, 0); setRot(rig, 'foreR', fR[0], 0, 0);
    setRot(rig, 'handL', -0.2, 0, 0); setRot(rig, 'handR', -0.2, 0, 0); setRot(rig, 'staff', -(torso + aR[0] + fR[0] - 0.2) - 0.1 + staffX + 0.1, 0, 0);
    // Kessel schwebt links neben ihr
    const kb = Math.sin(t * 1.4) * 0.12;
    setPos(rig, 'cauldron', cx, cy + kb - sink * 0.4, cz); setRot(rig, 'cauldron', ct, t * 0.2, Math.sin(t * 0.9) * 0.05 + (ct ? 0.3 * ct : 0));
    setScl(rig, 'cauldron', 1 + clamp(phv, 0, 1) * 0.15);
    setScl(rig, 'brew', brewS); setPos(rig, 'brew', 0, Math.sin(t * 7) * 0.012 + (brewS - 1) * 0.1, 0);
    BS2.em(rig, 'brew', 0.1 + phv * 0.2 + (brewS - 1) * 0.5);
    BS2.show(rig, 'shrooms', clamp(phv * 1.3, 0, 1)); BS2.show(rig, 'bog', easeOut(clamp(bog, 0, 1))); setRot(rig, 'bog', 0, t * 0.1, 0);
    // Raben kreisen
    for (const k of [1, 2]) {
      const a = t * (0.9 + k * 0.2) * (k === 1 ? 1 : -1) + k * 3, r = 3.2 + k * 0.5, fl = Math.sin(t * 12 + k * 2);
      setPos(rig, 'rav' + k, Math.cos(a) * r, 3.4 + k * 0.5 + Math.sin(t * 1.7 + k) * 0.35, Math.sin(a) * r); setRot(rig, 'rav' + k, 0, -a + (k === 1 ? 0 : Math.PI) + Math.PI / 2 * (k === 1 ? 1 : -1), 0.15);
      setRot(rig, 'rwL' + k, 0, 0, fl * 0.7); setRot(rig, 'rwR' + k, 0, 0, -fl * 0.7);
    }
    if (s.hurt > 0) { addRot(rig, 'torso', -0.14 * s.hurt, 0, 0); addRot(rig, 'head', -0.2 * s.hurt, 0, 0); }
  };

  const bub = (x, y, z, col) => FX.add({ x, y, z, vx: rnd.range(-0.2, 0.2), vy: rnd.range(0.5, 1.3), vz: rnd.range(-0.2, 0.2), life: rnd.range(0.8, 1.6), size: 0.1, size2: 0.03, col, add: true, a: 0.8, shape: 1, drag: 0.5 });
  BS1.boss('moorhexe', {
    def: hexeDef,
    deathSlow: 0.4,
    fx(e, dt) {
      const ph = e.data.b1ph || 0;
      if (rnd() < dt * (6 + ph * 6)) { const c = BS1.bone(e, 'brew', rnd.range(-0.5, 0.5), 0.55, rnd.range(-0.5, 0.5)); if (c) bub(c[0], c[1], c[2], [0.7, 1, 0.25]); }
      if (rnd() < dt * 3) { const c = BS1.bone(e, 'staff', 0, 2.35, 0); if (c) FX.add({ x: c[0], y: c[1], z: c[2], vx: rnd.range(-0.2, 0.2), vy: rnd.range(0.2, 0.7), vz: rnd.range(-0.2, 0.2), life: 1.2, size: 0.08, size2: 0.02, col: [0.8, 1, 0.4], shape: 1 }); }
      if (ph > 1.2 && rnd() < dt * 10) { const a = rnd() * TAU, r = rnd.range(0.4, 1.8); bub(e.x + Math.cos(a) * r, e.y + 0.1, e.z + Math.sin(a) * r, [0.45, 0.85, 0.2]); }
      if (ph > 0.5 && rnd() < dt * 2) { const c = BS1.bone(e, 'cauldron', rnd.range(-0.7, 0.7), 0.4, rnd.range(-0.7, 0.7)); if (c) FXK.smoke(c[0], c[1] + 0.3, c[2], 1, [0.5, 0.8, 0.3], 0.5); }
    },
    draw(e, R) {
      const ph = e.data.b1ph || 0, k = BS2.deadK(e);
      BS2.light(e, 'brew', 5.5 + ph, 0.7, 1.4, 0.3, 0, 1.0, 0, k);
      BS2.light(e, 'staff', 4, 0.7, 1.2, 0.3, 0, 2.2, 0, k);
      BS2.light(e, 'head', 2.2, 0.6, 1.0, 0.2, 0, 0.4, 0.5, k);
      if (ph > 1.2 && e.alive) R.pushDecal(e.x, e.y + 0.05, e.z, 2.6, 1, 0.3, 0.7, 0.15, 0.5);
    },
    death(e, d0, d1) {
      const cross = (v) => d0 < v && d1 >= v;
      if (cross(0.02)) { AUDIO.play('roar', 1, 1.4); for (let i = 0; i < 26; i++) { const c = BS1.bone(e, 'torso', rnd.range(-0.8, 0.8), rnd.range(0, 1.4), rnd.range(-0.6, 0.6)); if (c) bub(c[0], c[1], c[2], [0.7, 1, 0.25]); } }
      if (cross(0.5)) { G.shake = Math.max(G.shake, 0.4); AUDIO.play('slam', 0.8, 1.1); FXK.smoke(e.x, e.y + 1, e.z, 14, [0.4, 0.7, 0.25], 0.8); FX.debris(e.x, e.y + 1, e.z, 24, [[0.4, 0.55, 0.25], [0.2, 0.15, 0.3]], { speed: 5, s: 0.18 }); }
      if (cross(0.9)) { const c = BS1.bone(e, 'brew', 0, 0.6, 0); if (c) { FXK.magic(c[0], c[1], c[2], [0.7, 1, 0.25], 40); FX.ring(c[0], e.y + 0.3, c[2], 1, 36, { out: 8, life: 0.9, size: 0.3, col: [0.7, 1, 0.3] }); } AUDIO.play('heal', 0.9); }
    },
  });
  if (typeof ENEMIES !== 'undefined' && ENEMIES.boss_moorhexe) { ENEMIES.boss_moorhexe.height = 4.4; ENEMIES.boss_moorhexe.radius = 1.1; }
}
