// Biom-Kit Nebelforst: dunkler Nebelwald mit Riesenbäumen, Pilzfamilien, Laternen, Farn und Steinmännchen. Meshes: nebel_*

regMesh('nebel_riesenbaum', (m) => {
  const R = RNG(61);
  m.color('#4a3626').mat('bark');
  m.cyl(0.95, 0.55, 6.5, 9, { rings: 3, noise: 0.2, seed: 3 });
  // Stützwurzeln
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + R.range(-0.2, 0.2), L = R.range(1.0, 1.6);
    m.tube([[Math.cos(a) * 0.5, 1.6, Math.sin(a) * 0.5], [Math.cos(a) * (0.9 + L * 0.45), 0.5, Math.sin(a) * (0.9 + L * 0.45)], [Math.cos(a) * (0.9 + L), -0.05, Math.sin(a) * (0.9 + L)]], (t) => 0.4 * (1 - t) + 0.05, 4);
  }
  // Äste
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.4, y = 5.3 + i * 0.45;
    m.tube([[0, y, 0], [Math.cos(a) * 0.9, y + 0.5, Math.sin(a) * 0.9], [Math.cos(a) * 2.0, y + 0.9, Math.sin(a) * 2.0]], (t) => 0.3 * (1 - t) + 0.05, 5);
  }
  // Moos auf der Wetterseite + Astlöcher
  m.color('#4f7f3c').mat('moss').wind(0);
  for (let i = 0; i < 4; i++) { m.save().t(0.45, 0.8 + i * 1.2, 0.5).ry(R.range(0, 1.2)).s(1, 0.8, 0.7); m.sphere(R.range(0.28, 0.45), { seg: 6, rings: 3, noise: 0.45, seed: i }); m.restore(); }
  m.color('#1a1210').mat('smooth'); m.save().t(0, 2.4, 0.9).s(1, 1.4, 0.5); m.sphere(0.22, { seg: 6, rings: 4 }); m.restore();
  // Krone: dunkel, schwer
  m.save().t(0, 6.6, 0);
  kxKrone(m, 3.4, 6, ['#2a5a38', '#336a40', '#244e32'], 71, { sy: 0.8, noise: 0.35, cards: 10, wind: 0.22 });
  m.restore();
  // hängende Flechten / Ranken
  m.color('#6a8f58').mat('leaf').wind(0.8);
  for (let i = 0; i < 6; i++) { const a = R() * TAU, d = R.range(1.2, 2.6); m.save().t(Math.cos(a) * d, 6.3, Math.sin(a) * d).ry(R() * TAU); m.card(0.2, R.range(0.8, 1.6), { bend: 0.1, windTop: 0.2 }); m.restore(); }
  // Leuchtpilze am Stamm
  kxPilz(m, 0.9, 0.5, 1.1, '#3fe0b8', '#d8fff0', '#cfe8e0', { glow: 0.7, spotGlow: 0.8, flat: true, seed: 3 });
  m.shadeByHeight(0, 4.5, 0.45).jitter(0.05, 3);
});
regMesh('nebel_fichte', (m) => {
  m.color('#3e2c20').mat('bark'); m.cyl(0.24, 0.1, 5.4, 6, { rings: 1, noise: 0.15, seed: 2 });
  const cols = ['#1f4a30', '#285a38', '#1c4228'];
  m.mat('leaf').wind(0.15);
  for (let i = 0; i < 5; i++) {
    const y = 1.3 + i * 0.85, r = 1.45 - i * 0.24;
    m.color(cols[i % 3]);
    m.save().t(0, y, 0).ry(i * 0.7); m.cyl(r, 0.04, 1.15, 7, { rings: 1, noise: 0.35, seed: 5 + i, caps: false }); m.restore();
  }
  // Moosbärte
  
  m.shadeByHeight(0, 4.5, 0.4).jitter(0.05, 4);
});
regMesh('nebel_totbaum', (m) => {
  m.color('#3a3028').mat('bark');
  m.tube([[0, 0, 0], [0.12, 1.2, 0.05], [-0.1, 2.3, 0.1], [0.05, 3.3, 0]], (t) => 0.34 * (1 - t) + 0.06, 6);
  kxWurzeln(m, 0.3, 3, 0.5, 8);
  const R = RNG(17);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3, y = 1.6 + i * 0.4, L = 1.1 - i * 0.1;
    m.tube([[0, y, 0], [Math.cos(a) * L * 0.6, y + 0.45, Math.sin(a) * L * 0.6], [Math.cos(a) * L * 1.3, y + 1.0 + R() * 0.4, Math.sin(a) * L * 1.3]], (t) => 0.1 * (1 - t) + 0.015, 4);
  }
  // Baumpilze (Konsolen) am Stamm
  
  m.color('#5f8f45').mat('moss'); m.save().t(0, 0.3, 0.2); m.sphere(0.3, { seg: 6, rings: 3, hemi: true, noise: 0.5, seed: 3, sy: 0.5 }); m.restore();
  // Krähe? kleine Eule als süßes Detail
  m.save().t(-0.55, 3.0, 0.1);
  m.color('#8a7660').mat('feather'); m.sphere(0.2, { seg: 6, rings: 4, sy: 1.2 });
  m.color('#c4b496'); m.save().t(0, -0.04, 0.12).s(1, 1.1, 0.5); m.sphere(0.14, { seg: 5, rings: 3 }); m.restore();
  m.color('#ffe27a', 0.7).mat('smooth'); for (const s of [-1, 1]) { m.save().t(s * 0.085, 0.08, 0.15); m.sphere(0.055, { seg: 5, rings: 3 }); m.restore(); }
  m.color('#101010'); for (const s of [-1, 1]) { m.save().t(s * 0.085, 0.08, 0.2); m.sphere(0.026, { seg: 4, rings: 2 }); m.restore(); }
  m.color('#e8a030'); m.save().t(0, 0.02, 0.18).rx(Math.PI / 2); m.cyl(0.03, 0.0, 0.07, 4); m.restore();
  m.color('#8a7660').mat('feather'); for (const s of [-1, 1]) { m.save().t(s * 0.13, 0.2, 0).rz(s * -0.3); m.cone(0.045, 0.1, 3); m.restore(); }
  m.restore();
  m.shadeByHeight(0, 2.5, 0.4).jitter(0.05, 2);
});
regMesh('nebel_farn', (m) => {
  const R = RNG(5), cols = ['#2f7a3e', '#3b8d48', '#276a35'];
  m.mat('leaf').wind(0.8);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + R.range(-0.2, 0.2), L = R.range(0.6, 1.0);
    m.color(cols[i % 3]);
    m.save().ry(a).rz(-0.95 - R() * 0.35);
    m.save().rz(-Math.PI / 2); m.card(0.26, L, { bend: -0.22, windTop: 0.7 }); m.restore();
    m.save().t(L * 0.5, 0.0, 0).rz(-Math.PI / 2).ry(0.9); m.card(0.2, L * 0.5, { bend: -0.12, windTop: 0.7 }); m.restore();
    m.restore();
  }
  m.shadeByHeight(0, 0.5, 0.4);
});
regMesh('nebel_pilzfamilie', (m) => {
  kxPilz(m, 0, 0, 1.5, '#c8553a', '#fff4dc', '#f0e8d4', { face: true, seed: 2, spots: 4 });
  kxPilz(m, 0.34, 0.12, 1.0, '#d8703a', '#fff4dc', '#f0e8d4', { face: true, seed: 5, ry: 0.7, tilt: 0.12, spots: 3 });
  kxPilz(m, -0.28, 0.26, 0.6, '#b8483a', '#fff4dc', '#f0e8d4', { seed: 7, ry: -0.5, tilt: -0.1, spots: 2 });
  m.color('#3b7a40').mat('moss').wind(0); m.save().s(1, 0.3, 1); m.sphere(0.5, { seg: 7, rings: 3, hemi: true, noise: 0.5, seed: 8 }); m.restore();
  m.shadeByHeight(0, 0.5, 0.3);
});
regMesh('nebel_leuchtpilz', (m) => {
  const R = RNG(8);
  for (let i = 0; i < 3; i++) {
    const a = R() * TAU, d = R.range(0.05, 0.34), s = R.range(0.5, 1.3);
    kxPilz(m, Math.cos(a) * d, Math.sin(a) * d, s, i % 2 ? '#38d8c0' : '#58b8f0', i % 2 ? '#d8fff4' : '#e0f4ff', '#c4e8e8', { glow: 0.9, spotGlow: 1.0, flat: i % 3 === 0, seed: i, spots: 2, ry: R() * 3, tilt: R.range(-0.2, 0.2), under: '#6af0d0' });
  }
});
regMesh('nebel_riesenpilz', (m) => {
  m.color('#eadfc8').mat('skin');
  m.lathe([[0.42, 0], [0.22, 1.0], [0.26, 2.0]], 8);
  // Ring am Stiel
  m.color('#d8cbb0'); m.save().t(0, 1.35, 0); m.torus(0.26, 0.05, 8, 3); m.restore();
  m.color('#9a3a8a').mat('cloth'); m.save().t(0, 1.95, 0).s(1, 0.75, 1); m.sphere(1.35, { seg: 10, rings: 4, hemi: true, noise: 0.08, seed: 3 }); m.restore();
  m.color('#e9d8c0').mat('smooth'); m.save().t(0, 1.95, 0); m.disc(1.35, 10); m.restore();
  m.color('#f6e8ff').mat('smooth'); const R = RNG(4);
  for (let i = 0; i < 6; i++) { const a = R() * TAU, ph = R.range(0.2, 1.2); m.save().t(Math.sin(ph) * Math.cos(a) * 1.33, 1.95 + Math.cos(ph) * 1.0, Math.sin(ph) * Math.sin(a) * 1.33).s(1, 0.5, 1); m.sphere(R.range(0.09, 0.18), { seg: 5, rings: 3 }); m.restore(); }
  // Fenstergucker: kleines Gesicht
  m.color('#1c1410'); for (const s of [-1, 1]) { m.save().t(s * 0.14, 1.0, 0.21); m.sphere(0.04, { seg: 4, rings: 3 }); m.restore(); }
  m.color('#e87a8a'); for (const s of [-1, 1]) { m.save().t(s * 0.22, 0.9, 0.17).s(1, 0.6, 0.5); m.sphere(0.04, { seg: 4, rings: 2 }); m.restore(); }
  m.shadeByHeight(0, 2.5, 0.35);
  kxPilz(m, 0.85, 0.5, 1.2, '#c8553a', '#fff4dc', '#f0e8d4', { face: true, seed: 3, spots: 3 });
});
regMesh('nebel_laterne', (m) => {
  m.color('#3a2c22').mat('wood');
  m.cyl(0.07, 0.06, 1.7, 6, { rings: 1, noise: 0.1, seed: 2 });
  // Galgen-Arm
  m.tube([[0, 1.55, 0], [0.18, 1.78, 0], [0.42, 1.78, 0]], 0.035, 5);
  m.color('#2a2a30').mat('metal'); m.save().t(0.42, 1.78, 0); m.cyl(0.008, 0.008, -0.12, 4, { caps: false }); m.restore();
  m.save().t(0.42, 1.5, 0);
  m.color('#2a2a30').mat('metal'); m.box(0.22, 0.04, 0.22); m.save().t(0, 0.3, 0); m.box(0.24, 0.04, 0.24); m.restore();
  for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) { m.save().t(x, 0, z); m.cyl(0.012, 0.012, 0.3, 4); m.restore(); }
  m.color('#ffc860', 1.6).mat('glow'); m.save().t(0, 0.15, 0); m.sphere(0.1, { seg: 6, rings: 4 }); m.restore();
  m.color('#2a2a30', 0).mat('metal'); m.save().t(0, 0.34, 0); m.cone(0.17, 0.12, 4); m.restore();
  m.restore();
  m.shadeByHeight(0, 1.8, 0.3);
  kxTuft(m, 6, 0.25, 0.3, 3);
});
regMesh('nebel_stamm', (m) => {
  m.color('#4a3626').mat('bark');
  m.save().t(0, 0.4, 0).rz(Math.PI / 2); m.cyl(0.4, 0.34, 3.0, 8, { rings: 2, noise: 0.2, seed: 6 }); m.restore();
  m.color('#cba26e').mat('wood'); m.save().t(1.5, 0.4, 0).rz(Math.PI / 2).t(0, 0.0, 0); m.disc(0.34, 10); m.restore();
  m.color('#5a8f45').mat('moss').wind(0); m.save().t(-0.3, 0.75, 0.05).s(1, 0.4, 0.8); m.sphere(0.75, { seg: 7, rings: 3, hemi: true, noise: 0.5, seed: 2 }); m.restore();
  kxPilz(m, 0.5, 0.2, 0.9, '#f0c850', '#fff0b0', '#efe6d0', { glow: 0.2, seed: 3, flat: true, ry: 1 });
  m.save().t(-0.9, 0.5, 0.35); kxPilz(m, 0, 0, 0.8, '#38d8c0', '#d8fff4', '#c4e8e8', { glow: 0.8, spotGlow: 0.8, flat: true }); m.restore();
  m.shadeByHeight(0, 1, 0.4).jitter(0.05, 6);
});
regMesh('nebel_findling', (m) => {
  m.color('#6a6e68').mat('stone');
  m.save().t(0, 0.45, 0); m.rock(0.9, { seed: 21, sy: 0.85, seg: 8, rings: 5 }); m.restore();
  m.color('#757a72'); m.save().t(0.9, 0.18, 0.3); m.rock(0.38, { seed: 22 }); m.restore();
  m.color('#4f7f3c').mat('moss').wind(0); m.save().t(0, 0.88, -0.05); m.sphere(0.65, { seg: 8, rings: 3, hemi: true, noise: 0.55, seed: 3, sy: 0.4 }); m.restore();
  m.save().t(-0.7, 0.35, 0.4); m.sphere(0.3, { seg: 7, rings: 3, hemi: true, noise: 0.5, seed: 5, sy: 0.5 }); m.restore();
  // Efeuranke
  m.color('#2f7a3e').mat('leaf').wind(0.4); for (let i = 0; i < 3; i++) { m.save().t(0.2 - i * 0.3, 0.7 - i * 0.1, 0.8).ry(0.2 * i).rx(0.2); m.card(0.2, 0.22, { windTop: 0.3 }); m.restore(); }
  m.shadeByHeight(0, 1.3, 0.45).jitter(0.05, 3);
});
regMesh('nebel_steinmann', (m) => {
  // Steinmännchen: gestapelte Steine, Mützchen aus Moos, Gesicht
  m.color('#7a7d78').mat('stone');
  const st = [[0.34, 0.13, 0.28], [0.27, 0.12, 0.34], [0.2, 0.1, 0.4], [0.15, 0.09, 0.44]];
  let y = 0.0;
  st.forEach(([r, h, off], i) => { m.color(['#7a7d78', '#6a6e68', '#858880', '#757a72'][i]); m.save().t(i % 2 ? 0.02 : -0.02, y + h * 0.7, 0).ry(i); m.sphere(r, { seg: 6, rings: 3, sy: 0.55, noise: 0.2, seed: i + 3, flat: true }); m.restore(); y += h * 1.05; });
  m.color('#1c1410').mat('smooth'); for (const s of [-1, 1]) { m.save().t(s * 0.05, y - 0.04, 0.12); m.sphere(0.017, { seg: 5, rings: 3 }); m.restore(); }
  m.color('#5f8f45').mat('moss'); m.save().t(0, y + 0.04, 0); m.sphere(0.11, { seg: 7, rings: 4, hemi: true, sy: 0.7, noise: 0.3, seed: 2 }); m.restore();
  m.color('#ffe27a', 1.2).mat('glow'); m.save().t(0, y + 0.16, 0); m.sphere(0.03, { seg: 5, rings: 4 }); m.restore();
  m.shadeByHeight(0, 0.6, 0.4);
});
regMesh('nebel_schild', (m) => {
  m.color('#4a3626').mat('wood'); m.cyl(0.06, 0.05, 1.3, 6, { noise: 0.12, seed: 3 });
  m.color('#7d6446').mat('plank'); m.save().t(0, 1.1, 0.05).rz(0.06); m.box(0.7, 0.4, 0.05); m.restore();
  m.color('#e8e0c8').mat('smooth'); m.save().t(0, 1.12, 0.09).rz(0.06); m.sphere(0.1, { seg: 7, rings: 5, sy: 1.0 }); m.restore();
  m.color('#1c1410'); for (const s of [-1, 1]) { m.save().t(s * 0.04, 1.14, 0.18).rz(0.06); m.sphere(0.025, { seg: 5, rings: 3 }); m.restore(); }
  m.save().t(0, 1.04, 0.19).rz(0.06); m.box(0.05, 0.02, 0.01); m.restore();
  // Spinnennetz-Fetzen
  m.color('#e8e8e8').mat('smooth').wind(0.3); m.save().t(0.3, 1.25, 0.1); m.card(0.2, 0.2, { windTop: 0.3 }); m.restore();
  kxTuft(m, 5, 0.2, 0.3, 4);
  m.shadeByHeight(0, 1.3, 0.3).jitter(0.05, 1);
});

AMBIENT_FX.nebel_leben = (run, p, dt) => {
  // Glühwürmchen mit sanftem Blau-/Grün
  if (rnd() < dt * 14) { const g = rnd() < 0.7; FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0.3, 3.2), z: p.z + rnd.range(-14, 14), vx: rnd.range(-0.3, 0.3), vy: rnd.range(-0.1, 0.2), vz: rnd.range(-0.3, 0.3), life: 3.5, size: 0.085, col: g ? [0.7, 1, 0.45] : [0.4, 0.95, 0.85], shape: 1, drag: 0 }); }
  // Sporen
  if (rnd() < dt * 6) FX.add({ x: p.x + rnd.range(-12, 12), y: p.y + rnd.range(0.2, 1.5), z: p.z + rnd.range(-12, 12), vx: rnd.range(-0.1, 0.1), vy: rnd.range(0.08, 0.25), vz: rnd.range(-0.1, 0.1), life: 5, size: 0.04, col: [0.8, 1, 0.9], shape: 1, drag: 0.1, a: 0.6 });
  // treibende Nebelfetzen
  if (rnd() < dt * 1.6) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0.2, 0.9), z: p.z + rnd.range(-14, 14), vx: rnd.range(0.2, 0.5), life: 6, size: 1.6, size2: 2.4, col: [0.62, 0.72, 0.72], add: false, a: 0.08, shape: 1, drag: 0 });
};
BIOMES.nebelforst.ambient = 'nebel_leben';
Object.assign(BIOMES.nebelforst.env, { fogDen: 0.019, sunCol: [1.0, 1.05, 1.05] });

regDress('nebelforst', (D) => {
  kxDbg(D);
  D.grass({ density: 4, colors: ['#2f6a3a', '#3a7a44', '#275a34', '#4a8a3c'], h: [0.18, 0.45], tip: '#6fb050' });
  const patch = (sc, th, off) => (x, z) => valueNoise2(x * sc + off, z * sc, 9) > th;
  D.scatter({ ids: ['nebel_farn'], on: 'walk', density: 0.4, scale: [0.9, 1.6], avoid: 0, jitter: 0.45, area: patch(0.1, 0.4, 0) });
  D.scatter({ ids: ['nebel_farn'], on: 'edge', density: 0.3, scale: [1, 1.7], avoid: 0, jitter: 0.4 });
  D.scatter({ ids: ['nebel_leuchtpilz'], on: 'edge', density: 0.04, scale: [0.9, 1.3], avoid: 0.8, reserve: 0.8 });
  D.scatter({ ids: ['nebel_pilzfamilie'], on: 'edge', density: 0.03, scale: [0.9, 1.3], avoid: 1.2, reserve: 1 });
  D.scatter({ ids: ['nebel_findling'], on: 'edge', density: 0.025, scale: [0.7, 1.2], avoid: 2, reserve: 1.4 });
  D.scatter({ ids: ['nebel_stamm'], on: 'edge', density: 0.012, scale: [0.9, 1.2], avoid: 2.5, reserve: 1.5 });
  D.scatter({ ids: ['nebel_steinmann'], on: 'edge', density: 0.01, scale: [0.9, 1.3], avoid: 1.5, reserve: 0.8 });
  D.scatter({ ids: ['nebel_schild'], on: 'edge', density: 0.006, scale: 1, avoid: 2.5, reserve: 1 });
  // Laternen mit echtem Licht (wenige)
  const L = D.run.L;
  D.scatter({ on: 'edge', density: 0.012, avoid: 6, reserve: 6, max: 8, fn: (d, x, y, z) => {
    const gy = d.groundY(x, z); d.mesh('nebel_laterne', x, gy, z, 0, 1);
    if (L && L.lights && L.lights.length < 30) L.lights.push([x + 0.42, gy + 1.7, z, 7, 1.7, 1.2, 0.55]);
  } });
  // Bäume: Riesen dünn gesät, Fichten und Tote dazwischen
  D.scatter({ ids: ['nebel_riesenbaum'], on: 'wallEdge', density: 0.012, scale: [0.9, 1.4], avoid: 0, reserve: 3, tint: 0.08 });
  D.scatter({ ids: ['nebel_riesenbaum'], on: 'wallDeep', density: 0.004, scale: [1, 1.6], avoid: 0, reserve: 3 });
  D.scatter({ ids: ['nebel_fichte', 'nebel_fichte', 'nebel_fichte', 'nebel_fichte', 'nebel_fichte', 'nebel_totbaum'], on: 'wallEdge', density: 0.1, scale: [0.9, 1.4], avoid: 0, reserve: 1.2, tint: 0.08 });
  D.scatter({ ids: ['nebel_fichte', 'nebel_fichte', 'nebel_fichte', 'nebel_totbaum'], on: 'wallDeep', density: 0.04, scale: [1, 1.6], avoid: 0, reserve: 1.2, tint: 0.08 });
  D.scatter({ ids: ['nebel_riesenpilz'], on: 'wallEdge', density: 0.004, scale: [0.9, 1.3], avoid: 0, reserve: 2 });
  D.scatter({ ids: ['nebel_farn', 'nebel_leuchtpilz', 'nebel_pilzfamilie'], on: 'wall', density: 0.008, scale: [1, 1.5], avoid: 0, jitter: 0.45 });
  D.scatter({ ids: ['nebel_findling'], on: 'wall', density: 0.004, scale: [1, 1.8], avoid: 0 });
});
