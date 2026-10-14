// Biom-Kit Moorgrund: Sumpf mit Trauerweiden, Schilf, Seerosen und Fröschen, Stegen, Irrlicht-Laternen und Hexenhütte. Meshes: moor_*

regMesh('moor_weide', (m) => {
  const R = RNG(81);
  m.color('#4a3a2a').mat('bark');
  m.tube([[0, 0, 0], [0.25, 1.0, 0.1], [0.05, 2.0, -0.1], [0.3, 2.9, 0.1]], (t) => 0.42 * (1 - t) + 0.12, 7);
  kxWurzeln(m, 0.4, 4, 0.5, 5);
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + 0.5; m.tube([[0.3, 2.6, 0.1], [0.3 + Math.cos(a) * 0.8, 3.1, 0.1 + Math.sin(a) * 0.8], [0.3 + Math.cos(a) * 1.5, 3.2, 0.1 + Math.sin(a) * 1.5]], (t) => 0.13 * (1 - t) + 0.03, 4); }
  // Krone: flache Kuppel
  m.save().t(0.3, 3.2, 0.1);
  kxKrone(m, 1.9, 4, ['#5f8f3a', '#6fa044', '#4f7f32'], 91, { sy: 0.55, noise: 0.3, cards: 6, wind: 0.3 });
  m.restore();
  // hängende Zweige: lange, schmale Karten mit Wind
  m.mat('leaf').wind(1);
  const cols = ['#6aa043', '#7ab04c', '#5a9038'];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU + R.range(-0.2, 0.2), d = R.range(0.9, 1.9);
    m.color(cols[i % 3]);
    m.save().t(0.3 + Math.cos(a) * d, 3.35 - Math.abs(d - 1.4) * 0.35, 0.1 + Math.sin(a) * d).ry(a + Math.PI / 2 + R.range(-0.4, 0.4)).rx(Math.PI);
    m.card(R.range(0.2, 0.34), R.range(1.2, 2.2), { bend: 0.04, windTop: 0.9 });
    m.restore();
  }
  m.shadeByHeight(0, 3.5, 0.45).jitter(0.05, 4);
});
regMesh('moor_knorrenbaum', (m) => {
  m.color('#3a2e22').mat('bark');
  // Mangroven-Stelzwurzeln
  const R = RNG(33);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + R.range(-0.2, 0.2), L = R.range(0.8, 1.2);
    m.tube([[Math.cos(a) * 0.15, 1.7, Math.sin(a) * 0.15], [Math.cos(a) * L * 0.6, 1.2, Math.sin(a) * L * 0.6], [Math.cos(a) * L, -0.05, Math.sin(a) * L]], (t) => 0.1 * (1 - t) + 0.035, 4);
  }
  m.tube([[0, 1.5, 0], [0.1, 2.5, 0.05], [-0.15, 3.4, 0], [0.1, 4.1, 0.1]], (t) => 0.3 * (1 - t) + 0.07, 6);
  for (let i = 0; i < 4; i++) { const a = i * 1.7, y = 3.0 + i * 0.3; m.tube([[0, y, 0], [Math.cos(a) * 0.7, y + 0.5, Math.sin(a) * 0.7], [Math.cos(a) * 1.5, y + 0.6, Math.sin(a) * 1.5]], (t) => 0.1 * (1 - t) + 0.02, 4); }
  m.save().t(0, 4.0, 0);
  kxKrone(m, 1.6, 4, ['#3f6a30', '#4a7a36', '#35602a'], 101, { sy: 0.7, noise: 0.4, cards: 6, wind: 0.25 });
  m.restore();
  // Moosbärte und Ranken
  m.color('#7a9a58').mat('leaf').wind(0.9);
  for (let i = 0; i < 6; i++) { const a = R() * TAU, d = R.range(0.5, 1.4); m.save().t(Math.cos(a) * d, 3.7, Math.sin(a) * d).ry(R() * TAU); m.card(0.18, R.range(0.7, 1.5), { windTop: 0.8 }); m.restore(); }
  m.color('#5f7a3a').mat('moss').wind(0); m.save().t(0, 1.9, 0); m.sphere(0.4, { seg: 6, rings: 3, hemi: true, noise: 0.5, seed: 3, sy: 0.5 }); m.restore();
  m.shadeByHeight(0, 3, 0.4).jitter(0.05, 7);
});
regMesh('moor_schilf', (m) => {
  const R = RNG(12), cols = ['#8aa24a', '#9ab455', '#7a9440', '#a8b860'];
  m.mat('leaf').wind(0.85);
  for (let i = 0; i < 12; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * 0.28, h = R.range(0.9, 1.9);
    m.color(cols[i % 4]);
    m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).ry(R() * TAU).rx(R.range(-0.18, 0.18));
    m.card(0.07, h, { bend: R.range(-0.25, 0.25), windTop: 0.9 });
    m.restore();
  }
  // Rohrkolben
  m.color('#5a3a22').mat('smooth').wind(0.6);
  for (let i = 0; i < 4; i++) { const a = R() * TAU, d = R() * 0.2, h = R.range(1.1, 1.6); m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d); m.color('#6a8a3a').mat('leaf'); m.tube([[0, 0, 0], [0.05, h * 0.9, 0.02]], 0.012, 3); m.color('#5a3a22').mat('smooth'); m.save().t(0.05, h * 0.62, 0.02); m.cyl(0.04, 0.04, 0.26, 5, { rings: 1 }); m.restore(); m.restore(); }
  m.shadeByHeight(0, 1.4, 0.4);
});
regMesh('moor_seerose', (m) => {
  m.color('#3f8a3a').mat('leaf').wind(0.1);
  m.save().t(0, 0.04, 0).ry(0.5); m.disc(0.42, 9); m.restore();
  m.color('#2f6e30'); m.save().t(0.1, 0.045, 0.1); m.disc(0.2, 7); m.restore();
  m.color('#f2a0c4').mat('cloth'); for (let i = 0; i < 6; i++) { m.save().t(0.12, 0.05, -0.08).ry(i / 6 * TAU).rz(-Math.PI / 2 + 0.7).t(0, 0.03, 0); m.card(0.09, 0.14, { bend: 0.02, windTop: 0.1 }); m.restore(); }
  m.color('#ffe27a', 0.3).mat('smooth'); m.save().t(0.12, 0.08, -0.08); m.disc(0.04, 5); m.restore();
  m.save().t(-0.45, 0.04, 0.35).ry(2); m.color('#3f8a3a').mat('leaf'); m.disc(0.24, 7); m.restore();
});
regMesh('moor_frosch', (m) => {
  // Frosch auf Seerosenblatt
  m.color('#3f8a3a').mat('leaf'); m.save().t(0, 0.04, 0); m.disc(0.46, 9); m.restore();
  m.save().t(0, 0.05, 0).ry(0.4);
  m.color('#6ab838').mat('skin');
  m.save().t(0, 0.1, 0).s(1, 0.8, 1.2); m.sphere(0.12, { seg: 6, rings: 4 }); m.restore();
  m.save().t(0, 0.17, 0.1); m.sphere(0.085, { seg: 6, rings: 4 }); m.restore();
  m.color('#fff2a0'); m.save().t(0, 0.08, 0.04).s(1, 0.7, 1); m.sphere(0.09, { seg: 5, rings: 3 }); m.restore();
  for (const s of [-1, 1]) {
    m.color('#6ab838'); m.save().t(s * 0.075, 0.24, 0.12); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore();
    m.color('#1a1a10'); m.save().t(s * 0.075, 0.255, 0.14); m.sphere(0.016, { seg: 4, rings: 3 }); m.restore();
    m.color('#5aa830'); m.save().t(s * 0.1, 0.05, -0.04).rz(s * 0.3).s(0.6, 0.5, 1.4); m.sphere(0.07, { seg: 5, rings: 3 }); m.restore();
    m.save().t(s * 0.07, 0.015, 0.14).s(1, 0.4, 1.3); m.sphere(0.05, { seg: 4, rings: 3 }); m.restore();
  }
  m.restore();
});
regMesh('moor_steg', (m) => {
  // Stegstück, Länge 2 entlang X
  m.color('#7a6040').mat('plank');
  for (let i = 0; i < 6; i++) { m.save().t(-0.9 + i * 0.36, 0.32 + (i % 2) * 0.01, 0).ry((i % 3 - 1) * 0.03); m.box(0.32, 0.06, 0.9); m.restore(); }
  m.color('#4a3a26').mat('wood');
  for (const x of [-1, 1]) for (const z of [-0.42, 0.42]) { m.save().t(x, -0.1, z); m.cyl(0.07, 0.06, 0.95, 5, { rings: 1 }); m.restore(); }
  for (const z of [-0.42, 0.42]) { m.save().t(0, 0.3, z); m.box(2.1, 0.07, 0.07); m.restore(); }
  m.color('#6a8a3a').mat('moss').wind(0); m.save().t(0.5, 0.36, 0.3); m.sphere(0.12, { seg: 5, rings: 3, hemi: true, sy: 0.5 }); m.restore();
  m.shadeByHeight(-0.1, 0.5, 0.3).jitter(0.07, 3);
});
regMesh('moor_laterne', (m) => {
  m.color('#3a2e22').mat('wood');
  m.tube([[0, 0, 0], [0.08, 0.9, 0], [0, 1.8, 0]], (t) => 0.07 - t * 0.02, 5);
  m.tube([[0, 1.7, 0], [0.2, 1.9, 0], [0.45, 1.8, 0]], 0.03, 4);
  m.save().t(0.45, 1.3, 0);
  m.color('#2a2a30').mat('metal'); m.cyl(0.005, 0.005, 0.5, 3, { caps: false });
  m.save().t(0, 0, 0); m.sphere(0.0001, { seg: 3, rings: 2 }); m.restore();
  m.color('#9cf0a0', 1.8).mat('glow'); m.save().t(0, -0.12, 0); m.sphere(0.17, { seg: 7, rings: 5, sy: 1.15 }); m.restore();
  m.color('#3a3a30', 0).mat('metal'); m.save().t(0, 0.07, 0); m.torus(0.1, 0.014, 8, 3); m.restore();
  m.restore();
  kxTuft(m, 5, 0.2, 0.3, 4);
  m.shadeByHeight(0, 1.8, 0.3);
});
regMesh('moor_huette', (m) => {
  // Hexenhütte auf Stelzen, schief
  const R = RNG(5);
  m.color('#4a3a26').mat('wood');
  for (const [x, z] of [[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]]) { m.save().t(x, 0, z); m.cyl(0.14, 0.11, 1.5, 6, { rings: 2, noise: 0.15, seed: x + z }); m.restore(); }
  m.save().t(0, 1.5, 0); m.color('#6a5236').mat('plank'); m.box(2.4, 0.14, 2.2);
  // Wände
  m.color('#7a6040').mat('plank');
  m.save().t(0, 0.14, 0); m.box(2.1, 1.5, 1.9); m.restore();
  m.color('#5a4630'); for (const x of [-1.05, 1.05]) for (const z of [-0.95, 0.95]) { m.save().t(x, 0.14, z); m.cyl(0.09, 0.09, 1.55, 5); m.restore(); }
  // Dach: schief, Moos
  m.save().t(0, 1.6, 0).rz(0.05); m.color('#5a4a3a').mat('thatch'); m.wedge(2.7, 1.3, 2.4); m.restore();
  m.color('#5a8a3a').mat('moss').wind(0); m.save().t(-0.4, 2.8, 0).s(1, 0.4, 1); m.sphere(0.5, { seg: 6, rings: 3, hemi: true, noise: 0.4, seed: 4 }); m.restore();
  // Schornstein mit Rauchfarbe
  m.color('#6a6a66').mat('brick'); m.save().t(0.7, 2.6, -0.4); m.box(0.35, 0.8, 0.35); m.restore();
  // Tür + Fenster mit warmem Licht
  m.color('#3a2a1a').mat('wood'); m.save().t(0, 0.14, 0.96); m.box(0.55, 1.0, 0.06); m.restore();
  m.color('#ffc860', 1.4).mat('glow'); m.save().t(0.65, 0.9, 0.97); m.box(0.4, 0.4, 0.04); m.restore();
  m.color('#5aff9a', 1.0).mat('glow'); m.save().t(-0.65, 0.9, 0.97); m.box(0.3, 0.3, 0.04); m.restore();
  // Treppe
  m.color('#6a5236').mat('plank'); for (let i = 0; i < 3; i++) { m.save().t(0, -1.2 + i * 0.4, 1.4 + (2 - i) * 0.3); m.box(0.8, 0.1, 0.3); m.restore(); }
  m.restore();
  // Kräuterbündel + Kessel am Boden
  m.color('#5a8a3a').mat('leaf').wind(0.6); for (const x of [-0.5, 0, 0.5]) { m.save().t(x, 1.45, 1.1).rx(Math.PI); m.card(0.14, 0.34, { windTop: 0.6 }); m.restore(); }
  m.save().t(1.4, 0, 1.2);
  m.color('#2a2a2e').mat('metal'); m.lathe([[0.18, 0.06], [0.3, 0.25], [0.32, 0.4], [0.26, 0.5]], 8);
  m.color('#7aff7a', 1.2).mat('glow'); m.save().t(0, 0.46, 0); m.disc(0.26, 8); m.restore();
  m.restore();
  m.shadeByHeight(0, 3, 0.35).jitter(0.05, 9);
});
regMesh('moor_stumpf', (m) => {
  m.color('#4a3a2a').mat('bark'); m.cyl(0.38, 0.3, 0.7, 7, { rings: 1, noise: 0.2, seed: 2, caps: false });
  kxWurzeln(m, 0.3, 3, 0.3, 4);
  m.color('#a88a60').mat('wood'); m.save().t(0, 0.7, 0); m.disc(0.3, 7); m.restore();
  m.color('#5f8a3a').mat('moss').wind(0); m.save().t(-0.1, 0.55, 0.28); m.sphere(0.2, { seg: 6, rings: 3, hemi: true, sy: 0.5, noise: 0.4, seed: 2 }); m.restore();
  // Baumpilze
  for (let i = 0; i < 3; i++) { m.color(['#e8d8b0', '#d8b880', '#f0e4c0'][i]).mat('smooth'); m.save().t(0.33, 0.15 + i * 0.2, 0.05).ry(0.1).rz(0.3); m.cyl(0.13 - i * 0.02, 0.1 - i * 0.02, 0.04, 6); m.restore(); }
  kxPilz(m, -0.45, -0.1, 0.9, '#9a4ab8', '#f0e0ff', '#e0d8e8', { glow: 0.3, face: true, seed: 3, spots: 3 });
  m.shadeByHeight(0, 0.8, 0.4).jitter(0.05, 2);
});
regMesh('moor_pilze', (m) => {
  kxPilz(m, 0, 0, 1.3, '#8a4ab8', '#f0e0ff', '#e0d8e8', { glow: 0.25, face: true, seed: 2, spots: 4 });
  kxPilz(m, 0.32, 0.1, 0.9, '#b88a30', '#fff0b0', '#e8dcc0', { seed: 5, ry: 0.7, tilt: 0.1, spots: 3 });
  kxPilz(m, -0.26, 0.24, 0.6, '#6a3a98', '#f0e0ff', '#e0d8e8', { glow: 0.2, face: true, seed: 7, ry: -0.5, spots: 2 });
  m.color('#4f7a30').mat('moss').wind(0); m.save().s(1, 0.3, 1); m.sphere(0.5, { seg: 7, rings: 3, hemi: true, noise: 0.5, seed: 8 }); m.restore();
  m.shadeByHeight(0, 0.5, 0.3);
});
regMesh('moor_heide', (m) => {
  // Heidekraut/Sumpfbusch mit lila Blüten
  const R = RNG(14);
  m.color('#4a7a3a').mat('leaf').wind(0.35);
  for (let i = 0; i < 3; i++) { m.color(['#4a7a3a', '#5a8a42', '#406a32'][i]); m.save().t(R.range(-0.3, 0.3), 0.25, R.range(-0.25, 0.25)); m.sphere(R.range(0.3, 0.4), { seg: 6, rings: 3, noise: 0.35, seed: 3 + i, sy: 0.8 }); m.restore(); }
  m.color('#5a8a42'); m.save().t(0, 0.3, 0); m.foliage(0.5, 4, { seed: 6, size: 0.3 }); m.restore();
  m.color('#b06ad8').mat('cloth').wind(0.3);
  for (let i = 0; i < 7; i++) { const a = R() * TAU, ph = R.range(0.2, 1.2); m.save().t(Math.cos(a) * Math.sin(ph) * 0.45, 0.25 + Math.cos(ph) * 0.38, Math.sin(a) * Math.sin(ph) * 0.45); m.sphere(0.04, { seg: 4, rings: 3 }); m.restore(); }
  m.shadeByHeight(0, 0.7, 0.4).jitter(0.06, 3);
});
regMesh('moor_findling', (m) => {
  m.color('#6a6e5e').mat('stone');
  m.save().t(0, 0.3, 0); m.rock(0.65, { seed: 7, sy: 0.7, seg: 8, rings: 5 }); m.restore();
  m.color('#5a8a3a').mat('moss').wind(0); m.save().t(0, 0.52, 0); m.sphere(0.5, { seg: 8, rings: 3, hemi: true, noise: 0.55, seed: 4, sy: 0.4 }); m.restore();
  m.save().t(0.55, 0.12, 0.3); m.sphere(0.25, { seg: 6, rings: 3, hemi: true, noise: 0.5, seed: 6, sy: 0.5 }); m.restore();
  m.color('#e8e0c8').mat('bone'); m.save().t(-0.55, 0.0, 0.35).rz(1.3); m.cyl(0.04, 0.05, 0.4, 5); m.restore();
  m.shadeByHeight(0, 0.9, 0.4).jitter(0.05, 3);
});

AMBIENT_FX.moor_leben = (run, p, dt) => {
  // Irrlichter: größere, grünliche Funken
  if (rnd() < dt * 10) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0.3, 2.5), z: p.z + rnd.range(-14, 14), vx: rnd.range(-0.3, 0.3), vy: rnd.range(-0.1, 0.25), vz: rnd.range(-0.3, 0.3), life: 3.5, size: 0.085, col: [0.7, 1, 0.5], shape: 1, drag: 0 });
  // Sumpfgas-Blasen steigen
  if (rnd() < dt * 4) FX.add({ x: p.x + rnd.range(-12, 12), y: p.y + 0.1, z: p.z + rnd.range(-12, 12), vy: rnd.range(0.3, 0.7), life: 2.2, size: 0.06, col: [0.8, 1, 0.7], add: false, a: 0.5, shape: 1, drag: 0 });
  // Mücken
  if (rnd() < dt * 3) FX.add({ x: p.x + rnd.range(-10, 10), y: p.y + rnd.range(0.5, 2.2), z: p.z + rnd.range(-10, 10), vx: rnd.range(-1, 1), vy: rnd.range(-0.3, 0.3), vz: rnd.range(-1, 1), life: 2, size: 0.03, col: [0.2, 0.2, 0.15], add: false, shape: 1, drag: 0.5 });
  // Bodennebel
  if (rnd() < dt * 2) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0.1, 0.6), z: p.z + rnd.range(-14, 14), vx: rnd.range(0.1, 0.4), life: 6, size: 1.6, size2: 2.6, col: [0.6, 0.7, 0.55], add: false, a: 0.09, shape: 1, drag: 0 });
};
BIOMES.moorgrund.ambient = 'moor_leben';
Object.assign(BIOMES.moorgrund.env, { fogDen: 0.021 });

regDress('moorgrund', (D) => {
  kxDbg(D);
  D.grass({ density: 4, colors: ['#5f7a38', '#6f8a40', '#566f32', '#7f9a48'], h: [0.2, 0.5], tip: '#a6b860' });
  const patch = (sc, th, off) => (x, z) => valueNoise2(x * sc + off, z * sc, 11) > th;
  D.scatter({ ids: ['moor_heide'], on: 'walk', density: 0.06, scale: [0.9, 1.5], avoid: 0, area: patch(0.1, 0.5, 0), jitter: 0.45 });
  D.scatter({ ids: ['moor_schilf'], on: 'shore', density: 0.5, scale: [0.9, 1.5], avoid: 0, jitter: 0.45 });
  D.scatter({ ids: ['moor_schilf'], on: 'edge', density: 0.06, scale: [0.9, 1.4], avoid: 0, jitter: 0.45, area: patch(0.12, 0.5, 20) });
  D.scatter({ ids: ['moor_pilze'], on: 'edge', density: 0.025, scale: [0.9, 1.3], avoid: 1.2, reserve: 1 });
  D.scatter({ ids: ['moor_findling'], on: 'edge', density: 0.025, scale: [0.7, 1.2], avoid: 2, reserve: 1.4 });
  D.scatter({ ids: ['moor_stumpf'], on: 'edge', density: 0.02, scale: [0.9, 1.3], avoid: 1.6, reserve: 1.2 });
  // Seerosen und Frösche auf dem Wasser
  const wy = (d, x, z) => d.topAt(x, z) - 0.12;
  D.scatter({ on: 'water', density: 0.14, avoid: 0, jitter: 0.4, fn: (d, x, y, z, r) => { d.mesh(r() < 0.18 ? 'moor_frosch' : 'moor_seerose', x, wy(d, x, z), z, r() * TAU, r.range(0.9, 1.5)); } });
  D.scatter({ ids: ['moor_schilf'], on: 'water', density: 0.03, scale: [0.9, 1.5], avoid: 0, fn: (d, x, y, z, r, sc) => { d.mesh('moor_schilf', x, wy(d, x, z), z, r() * TAU, sc); } });
  // Stege am Ufer
  D.scatter({ on: 'shore', density: 0.04, avoid: 2, reserve: 1.5, jitter: 0.1, max: 12, fn: (d, x, y, z, r) => { d.mesh('moor_steg', x, d.groundY(x, z) - 0.1, z, r() < 0.5 ? 0 : Math.PI / 2, 1); } });
  // Irrlicht-Laternen mit Licht
  const L = D.run.L;
  D.scatter({ on: 'edge', density: 0.012, avoid: 6, reserve: 5, max: 8, fn: (d, x, y, z) => {
    const gy = d.groundY(x, z); d.mesh('moor_laterne', x, gy, z, 0, 1);
    if (L && L.lights && L.lights.length < 30) L.lights.push([x + 0.45, gy + 1.3, z, 7, 0.6, 1.5, 0.7]);
  } });
  // Bäume
  D.scatter({ ids: ['moor_weide', 'moor_knorrenbaum', 'moor_weide'], on: 'wallEdge', density: 0.035, scale: [0.9, 1.4], avoid: 0, reserve: 2, tint: 0.08 });
  D.scatter({ ids: ['moor_weide', 'moor_knorrenbaum'], on: 'wallDeep', density: 0.02, scale: [1, 1.6], avoid: 0, reserve: 2, tint: 0.08 });
  D.scatter({ ids: ['moor_weide', 'moor_knorrenbaum'], on: 'blocked', density: 0.02, scale: [0.9, 1.3], avoid: 0, reserve: 1.5 });
  D.scatter({ ids: ['moor_huette'], on: 'wallDeep', density: 0.006, scale: 1, avoid: 0, reserve: 4, max: 2 });
  D.scatter({ ids: ['moor_schilf', 'moor_heide', 'moor_pilze'], on: 'wall', density: 0.012, scale: [1, 1.5], avoid: 0, jitter: 0.45 });
  D.scatter({ ids: ['moor_findling'], on: 'wall', density: 0.005, scale: [1, 1.8], avoid: 0 });
});
