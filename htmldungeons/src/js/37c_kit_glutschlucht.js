// Biom-Kit Glutschlucht: rote Canyons mit Kakteen, Felstürmen, Lavaspalten, Knochen, Fackeln und Glutkristallen. Meshes: glut_*

// Kaktusarm: Rohr, das seitlich abgeht und nach oben biegt
function gtArm(m, y, a, L, up, r) {
  const c = Math.cos(a), s = Math.sin(a);
  m.tube([[0, y, 0], [c * L * 0.8, y + 0.02, s * L * 0.8], [c * L, y + up * 0.4, s * L], [c * L * 1.02, y + up, s * L * 1.02]], r, 6, { caps: true });
}
regMesh('glut_kaktus', (m) => {
  m.color('#4f9a4a').mat('leaf');
  m.tube([[0, 0, 0], [0.02, 1.0, 0], [-0.02, 2.0, 0.02], [0, 2.7, 0]], (t) => 0.27 - t * 0.04, 8, { caps: true });
  m.color('#5aa854'); gtArm(m, 1.2, 0.2, 0.65, 0.9, 0.15); gtArm(m, 1.7, 3.3, 0.55, 0.7, 0.13);
  // Rippen als helle Streifen
  m.color('#78c470').mat('smooth'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.save().t(Math.cos(a) * 0.255, 0.05, Math.sin(a) * 0.255).ry(-a); m.box(0.015, 2.5, 0.02); m.restore(); }
  // Stacheln-Pünktchen
  m.color('#f4ecc8').mat('smooth'); const R = RNG(4);
  for (let i = 0; i < 14; i++) { const a = R() * TAU, y = R.range(0.3, 2.5); m.save().t(Math.cos(a) * 0.26, y, Math.sin(a) * 0.26).ry(-a); m.box(0.02, 0.02, 0.06); m.restore(); }
  // Blüte
  m.color('#ff6aa8').mat('cloth'); for (let i = 0; i < 5; i++) { m.save().t(0, 2.72, 0).ry(i / 5 * TAU).rz(-Math.PI / 2 + 0.7); m.card(0.1, 0.14, { windTop: 0.2 }); m.restore(); }
  m.color('#ffe27a', 0.3).mat('smooth'); m.save().t(0, 2.74, 0); m.disc(0.05, 5); m.restore();
  m.shadeByHeight(0, 2.6, 0.3).jitter(0.04, 3);
});
regMesh('glut_kugelkaktus', (m) => {
  const R = RNG(9);
  for (const [x, z, r, c, fl] of [[0, 0, 0.36, '#4f9a4a', '#ff7ab0'], [0.5, 0.2, 0.22, '#5aa854', '#ffd84a'], [-0.35, 0.3, 0.17, '#468a44', '#ff7ab0']]) {
    m.color(c).mat('leaf'); m.save().t(x, r * 0.85, z).s(1, 0.9, 1); m.sphere(r, { seg: 8, rings: 5 }); m.restore();
    m.color(fl).mat('cloth'); for (let i = 0; i < 5; i++) { m.save().t(x, r * 1.7, z).ry(i / 5 * TAU).rz(-Math.PI / 2 + 0.6); m.card(r * 0.4, r * 0.5, { windTop: 0.2 }); m.restore(); }
  }
  m.shadeByHeight(0, 0.7, 0.3);
});
regMesh('glut_agave', (m) => {
  const R = RNG(5), cols = ['#6aa890', '#5a9a82', '#78b8a0'];
  m.mat('leaf').wind(0.1);
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * TAU + R.range(-0.2, 0.2), tilt = 0.25 + (i % 3) * 0.3, L = 0.7 + (i % 3) * 0.1;
    m.color(cols[i % 3]);
    m.save().ry(a).rz(-Math.PI / 2 + tilt); m.card(0.2, L, { bend: -0.1, windTop: 0.1 }); m.restore();
  }
  m.color('#e8d8a0').mat('smooth'); m.save().t(0, 0, 0); m.tube([[0, 0.2, 0], [0.04, 1.0, 0], [0, 1.5, 0.02]], 0.02, 4); m.restore();
  m.color('#ffe27a').mat('cloth'); for (let i = 0; i < 4; i++) { m.save().t(0, 1.1 + i * 0.12, 0).ry(i * 1.6).t(0.05, 0, 0); m.sphere(0.04, { seg: 4, rings: 3 }); m.restore(); }
  m.shadeByHeight(0, 0.8, 0.35);
});
regMesh('glut_felsturm', (m) => {
  // Roter Felsturm mit Schichten
  const cols = ['#b4583a', '#c26a44', '#a64c32', '#cc7a50', '#b95f3c'];
  const R = RNG(17);
  let y = 0;
  const rr = [1.0, 0.82, 0.7, 0.56, 0.62, 0.46, 0.38];
  rr.forEach((r, i) => {
    const h = 0.7 + R() * 0.5;
    m.color(cols[i % 5]).mat('stone');
    m.save().t(R.range(-0.04, 0.04), y, R.range(-0.04, 0.04)).ry(R() * 3);
    m.cyl(r, rr[i + 1] ? rr[i + 1] * 1.06 : r * 0.7, h, 7, { rings: 1, noise: 0.18, seed: i + 3, flat: true });
    m.restore();
    y += h * 0.92;
  });
  m.color('#c4764a'); m.save().t(0, y - 0.05, 0).s(1, 0.55, 1); m.sphere(0.4, { seg: 6, rings: 3, hemi: true, noise: 0.3, seed: 2 }); m.restore();
  // Geröll am Fuß
  m.color('#a64c32'); for (const [x, z, r] of [[1.0, 0.4, 0.3], [-0.9, 0.5, 0.25], [0.4, -1.0, 0.22]]) { m.save().t(x, r * 0.3, z); m.rock(r, { seed: x * 7 + 3, seg: 6, rings: 3 }); m.restore(); }
  m.shadeByHeight(0, y, 0.45);
});
regMesh('glut_findling', (m) => {
  m.color('#b8603c').mat('stone');
  m.save().t(0, 0.35, 0); m.rock(0.7, { seed: 12, sy: 0.8, seg: 8, rings: 5 }); m.restore();
  m.color('#c47446'); m.save().t(0.75, 0.18, 0.2); m.rock(0.34, { seed: 13, seg: 6, rings: 3 }); m.restore();
  m.color('#a14c30'); m.save().t(-0.6, 0.12, -0.35); m.rock(0.25, { seed: 14, seg: 6, rings: 3 }); m.restore();
  // Sandschicht
  m.color('#d8b078').mat('sand'); m.save().t(0.05, 0.03, 0.1); m.sphere(0.9, { seg: 8, rings: 3, hemi: true, sy: 0.06, noise: 0.2, seed: 2 }); m.restore();
  m.shadeByHeight(0, 0.9, 0.4).jitter(0.06, 5);
});
regMesh('glut_knochen', (m) => {
  // Rippenbogen eines großen Tieres, halb im Sand, mit Schädel
  m.color('#e6dcc0').mat('bone');
  m.tube([[-1.2, 0.0, 0], [-1.0, 0.3, 0], [0.4, 0.4, 0.05], [1.4, 0.2, 0.05]], (t) => 0.1 - t * 0.04, 5);
  for (let i = 0; i < 5; i++) {
    const x = -0.7 + i * 0.35, s = 1 - Math.abs(i - 2) * 0.12;
    m.tube([[x, 0.35, 0.05], [x, 0.9 * s, 0.35 * s], [x + 0.05, 1.05 * s, 0.7 * s], [x + 0.1, 0.5 * s, 0.95 * s]], (t) => 0.06 * (1 - t) + 0.015, 4);
    m.tube([[x, 0.35, 0.05], [x, 0.85 * s, -0.3 * s], [x + 0.05, 0.95 * s, -0.6 * s]], (t) => 0.06 * (1 - t) + 0.015, 4);
  }
  m.save().t(2.0, 0.0, 0.5).ry(0.4);
  m.save().t(0, 0.28, 0).s(1.2, 0.9, 1); m.sphere(0.32, { seg: 7, rings: 5 }); m.restore();
  m.save().t(0.32, 0.17, 0).s(1.4, 0.7, 0.8); m.sphere(0.17, { seg: 6, rings: 4 }); m.restore();
  m.color('#241810').mat('smooth'); for (const s of [-1, 1]) { m.save().t(0.05, 0.38, s * 0.14); m.sphere(0.07, { seg: 5, rings: 3 }); m.restore(); }
  m.color('#e6dcc0').mat('bone'); for (const s of [-1, 1]) { m.save().t(-0.15, 0.5, s * 0.2).rz(-s * 0.4).rx(s * 0.5); m.cone(0.06, 0.35, 5); m.restore(); }
  m.restore();
  m.color('#d8b078').mat('sand'); m.save().t(0, 0.0, 0.2); m.sphere(1.8, { seg: 8, rings: 3, hemi: true, sy: 0.05, noise: 0.2, seed: 3 }); m.restore();
  m.shadeByHeight(0, 1.1, 0.35);
});
regMesh('glut_schaedelpfahl', (m) => {
  // Kleiner Totempfahl mit Schädel und Federn
  m.color('#7a5230').mat('wood'); m.cyl(0.09, 0.07, 1.5, 6, { rings: 1, noise: 0.15, seed: 2 });
  m.color('#d8c8a0').mat('bone'); m.save().t(0, 1.58, 0); m.s(1.1, 0.95, 1); m.sphere(0.17, { seg: 7, rings: 5 }); m.restore();
  m.save().t(0, 1.5, 0.06); m.box(0.14, 0.1, 0.1); m.restore();
  m.color('#2a1a10').mat('smooth'); for (const s of [-1, 1]) { m.save().t(s * 0.065, 1.6, 0.14); m.sphere(0.045, { seg: 5, rings: 3 }); m.restore(); }
  m.color('#c84030').mat('cloth').wind(0.6); m.save().t(0, 1.2, 0.1).rx(0.2); m.card(0.2, 0.55, { windTop: 0.9 }); m.restore();
  m.color('#e8c040').mat('feather').wind(0.5); for (const s of [-1, 1]) { m.save().t(s * 0.16, 1.66, 0).rz(-s * 0.5); m.card(0.07, 0.38, { windTop: 0.4 }); m.restore(); }
  // Fackelschale oben
  m.color('#ff9a2a', 1.8).mat('glow'); m.save().t(0, 1.9, 0); m.cone(0.08, 0.28, 5); m.restore();
  m.color('#3a2a22').mat('metal'); m.save().t(0, 1.78, 0); m.cyl(0.1, 0.06, 0.1, 6); m.restore();
  m.color('#b8603c').mat('stone'); m.save().t(0, 0.05, 0); m.rock(0.22, { seed: 3, seg: 6, rings: 3 }); m.restore();
  m.shadeByHeight(0, 1.6, 0.3);
});
regMesh('glut_lavariss', (m) => {
  // Glühende Spalte: Zickzack-Riss mit heller Mitte (flach auf dem Boden)
  const R = RNG(7);
  const pts = []; let x = -1.3, z = 0;
  for (let i = 0; i < 8; i++) { pts.push([x, 0.02, z]); x += 0.38 + R() * 0.12; z += R.range(-0.25, 0.25); }
  m.color('#2a1410').mat('stone'); m.tube(pts.map((p) => [p[0], 0.0, p[2]]), (t) => 0.2 * Math.sin(t * Math.PI) + 0.05, 5);
  m.color('#ff6a1a', 1.6).mat('glow'); m.tube(pts.map((p) => [p[0], 0.03, p[2]]), (t) => 0.1 * Math.sin(t * Math.PI) + 0.02, 4);
  m.color('#ffd060', 2.2).mat('glow'); m.tube(pts.map((p) => [p[0], 0.05, p[2]]), (t) => 0.035 * Math.sin(t * Math.PI) + 0.01, 3);
  // Randbrocken
  m.color('#6a3020').mat('stone'); for (let i = 0; i < 5; i++) { const p = pts[1 + i]; m.save().t(p[0] + R.range(-0.3, 0.3), 0.04, p[2] + (i % 2 ? 0.3 : -0.3)); m.rock(R.range(0.07, 0.13), { seed: i, seg: 5, rings: 3 }); m.restore(); }
});
regMesh('glut_glutkristall', (m) => {
  m.color('#7a3a28').mat('stone'); m.save().t(0, 0.05, 0); m.rock(0.4, { seed: 5, seg: 6, rings: 3, sy: 0.5 }); m.restore();
  const R = RNG(3);
  for (const [x, z, h, rx, rz, c] of [[0, 0, 0.9, 0, 0.1, '#ff7a30'], [0.2, 0.1, 0.6, 0.35, -0.3, '#ffa040'], [-0.2, 0.05, 0.5, -0.3, 0.4, '#ff5a28'], [0.05, -0.2, 0.45, -0.4, -0.1, '#ffb858']]) {
    m.color(c, 1.1).mat('crystal'); m.save().t(x, 0.1, z).rx(rx).rz(rz); m.crystal(0.1, h, { seg: 5 }); m.restore();
  }
  m.shadeByHeight(0, 0.9, 0.2);
});
regMesh('glut_dornbusch', (m) => {
  // Vertrocknetes Gestrüpp: Zweige + Steppenläufer-Kugel
  m.color('#8a6a40').mat('wood');
  const R = RNG(11);
  for (let i = 0; i < 9; i++) {
    const a = R() * TAU, h = R.range(0.5, 0.9), L = R.range(0.25, 0.5);
    m.tube([[0, 0, 0], [Math.cos(a) * L * 0.5, h * 0.6, Math.sin(a) * L * 0.5], [Math.cos(a) * L, h, Math.sin(a) * L]], (t) => 0.025 * (1 - t) + 0.006, 3);
  }
  m.color('#c8a060').mat('thatch'); for (let i = 0; i < 7; i++) { const a = R() * TAU, d = R.range(0.15, 0.4); m.save().t(Math.cos(a) * d, R.range(0.4, 0.85), Math.sin(a) * d).ry(R() * TAU); m.card(0.15, 0.2, { windTop: 0.4 }); m.restore(); }
  m.shadeByHeight(0, 0.9, 0.3);
});
regMesh('glut_bogen', (m) => {
  // Ruinen-Sandsteinbogen (selten, nur an Wänden)
  m.color('#d4b078').mat('brick');
  for (const x of [-1.1, 1.1]) { m.save().t(x, 0, 0); m.box(0.7, 2.4, 0.7); m.restore(); }
  m.save().t(-1.1, 2.4, 0); m.box(0.8, 0.2, 0.8); m.restore();
  m.save().t(1.1, 2.4, 0); m.box(0.8, 0.2, 0.8); m.restore();
  // Bogenstein
  for (let i = 0; i < 6; i++) { const a = Math.PI * (i + 0.5) / 6; m.save().t(Math.cos(a) * 1.1, 2.45 + Math.sin(a) * 0.9, 0).rz(a - Math.PI / 2); m.box(0.3, 0.3, 0.7); m.restore(); }
  // Hieroglyphen-Glühen
  m.color('#ff9a40', 1.2).mat('glow'); for (const [y, s] of [[1.6, 1], [1.2, -1], [0.8, 1]]) { m.save().t(-1.1, y, 0.36); m.box(0.24, 0.06, 0.02); m.restore(); }
  // Abgebrochene Säule daneben
  m.color('#c8a068').mat('brick'); m.save().t(2.6, 0, 0.4); m.cyl(0.3, 0.28, 1.0, 7, { rings: 1, flat: true }); m.restore();
  m.color('#d4b078'); m.save().t(3.0, 0.15, 0.9).rz(1.4); m.cyl(0.26, 0.26, 0.9, 7, { flat: true }); m.restore();
  m.shadeByHeight(0, 3, 0.4).jitter(0.06, 4);
});

AMBIENT_FX.glut_leben = (run, p, dt) => {
  // Staub im Wind
  if (rnd() < dt * 6) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0.2, 2), z: p.z + rnd.range(-14, 14), vx: rnd.range(0.8, 1.8), vy: rnd.range(-0.05, 0.15), life: 3.5, size: 0.28, col: [0.95, 0.75, 0.5], add: false, a: 0.18, shape: 1, drag: 0 });
  // Glutfunken
  if (rnd() < dt * 5) FX.add({ x: p.x + rnd.range(-12, 12), y: p.y + rnd.range(0.1, 1.2), z: p.z + rnd.range(-12, 12), vx: rnd.range(-0.3, 0.6), vy: rnd.range(0.7, 1.6), life: 2.6, size: 0.06, col: [1, 0.55, 0.15], col2: [0.8, 0.15, 0.05], shape: 1, drag: 0 });
  // Hitzeflimmer-Schleier
  if (rnd() < dt * 1.5) FX.add({ x: p.x + rnd.range(-12, 12), y: p.y + rnd.range(0.2, 0.8), z: p.z + rnd.range(-12, 12), vy: 0.3, life: 4, size: 1.8, size2: 2.6, col: [1, 0.85, 0.65], add: false, a: 0.05, shape: 1, drag: 0 });
};
BIOMES.glutschlucht.ambient = 'glut_leben';

regDress('glutschlucht', (D) => {
  kxDbg(D);
  D.grass({ density: 1.2, colors: ['#b8a460', '#c8b070', '#a89450'], h: [0.15, 0.35], tip: '#e0c880', on: 'walk' });
  const patch = (sc, th, off) => (x, z) => valueNoise2(x * sc + off, z * sc, 13) > th;
  D.scatter({ ids: ['glut_kaktus', 'glut_kugelkaktus', 'glut_agave'], on: 'edge', density: 0.07, scale: [0.85, 1.3], avoid: 1.2, reserve: 0.8, tint: 0.07 });
  D.scatter({ ids: ['glut_dornbusch', 'glut_agave'], on: 'walk', density: 0.04, scale: [0.8, 1.3], avoid: 0, jitter: 0.45, area: patch(0.1, 0.45, 0) });
  D.scatter({ ids: ['glut_findling'], on: 'edge', density: 0.04, scale: [0.7, 1.3], avoid: 1.8, reserve: 1.3 });
  D.scatter({ ids: ['glut_knochen'], on: 'edge', density: 0.008, scale: [0.9, 1.2], avoid: 3, reserve: 2.2 });
  D.scatter({ ids: ['glut_schaedelpfahl'], on: 'edge', density: 0.01, scale: 1, avoid: 3, reserve: 1, max: 6 });
  D.scatter({ ids: ['glut_glutkristall'], on: 'lavaEdge', density: 0.25, scale: [0.9, 1.4], avoid: 0.8, reserve: 0.6 });
  D.scatter({ ids: ['glut_lavariss'], on: 'walk', density: 0.015, scale: [0.9, 1.4], avoid: 1.5, jitter: 0.3, area: (x, z) => D.wallDist[z * D.W + x] >= 2 });
  // Felsen und Türme auf den Mauern
  D.scatter({ ids: ['glut_felsturm'], on: 'wallEdge', density: 0.05, scale: [0.8, 1.5], avoid: 0, reserve: 1.6, tint: 0.07 });
  D.scatter({ ids: ['glut_felsturm'], on: 'wallDeep', density: 0.015, scale: [1, 1.8], avoid: 0, reserve: 1.6, tint: 0.07 });
  D.scatter({ ids: ['glut_kaktus', 'glut_kugelkaktus', 'glut_dornbusch'], on: 'wall', density: 0.03, scale: [1, 1.5], avoid: 0, tint: 0.07 });
  D.scatter({ ids: ['glut_findling'], on: 'wall', density: 0.012, scale: [1, 1.8], avoid: 0 });
  D.scatter({ ids: ['glut_bogen'], on: 'wallDeep', density: 0.006, scale: 1, avoid: 0, reserve: 3, max: 2 });
});
