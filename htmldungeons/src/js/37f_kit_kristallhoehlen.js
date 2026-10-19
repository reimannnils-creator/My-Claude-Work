// Biom-Kit Kristallhöhlen: Kristallcluster und -blüten, Tropfsteine, Leuchtpilz-Familien, Loren, Stützbalken, Lampen, Tropfen.
// Meshes (Präfix kristall_), Ausstattung per regDress('kristallhoehlen'), Tropfen/Sporen über AMBIENT_FX.motes.

Object.assign(BIOMES.kristallhoehlen.env, { fogDen: 0.027, skyCol: [0.14, 0.14, 0.26], groundCol: [0.07, 0.07, 0.14], fogCol: [0.05, 0.05, 0.11] });

const KRISTALL_TONE = { blau: ['#5ad0ff', '#9be6ff', '#3a8ee0'], violett: ['#b26bff', '#d6a6ff', '#7a46d8'], rosa: ['#ff7ad0', '#ffb0e8', '#d04aa8'], gruen: ['#5affb0', '#a8ffd8', '#2cc880'] };
// Cluster: ein großer Kristall + Trabanten, leichte Neigung, heller Kern, Steinsockel mit Geröll
function kristallCluster(m, tone, big, seed) {
  const c = KRISTALL_TONE[tone];
  m.color('#4a4860').mat('stone'); m.sphere(0.5 * big, { seg: 8, rings: 4, sy: 0.4, noise: 0.35, seed });
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU * 1.1 + seed, d = i === 0 ? 0 : (0.22 + (i % 2) * 0.1) * big, h = (i === 0 ? 1.55 : 0.55 + ((i * 37 + seed) % 7) * 0.09) * big, r = (i === 0 ? 0.22 : 0.13 + (i % 3) * 0.02) * big;
    m.save().t(Math.cos(a) * d, 0.05, Math.sin(a) * d).ry(a).rz(i === 0 ? 0.04 : 0.2 + (i % 3) * 0.1);
    m.color(c[i % 3], 0.55).mat('crystal'); m.crystal(r, h, { seg: 6 });
    m.color(c[1], 1.0).mat('glow'); m.save().t(0, 0.08, 0); m.cyl(r * 0.25, r * 0.05, h * 0.55, 4, { caps: false }); m.restore();
    m.restore();
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + seed; m.color(c[2], 0.35).mat('crystal'); m.save().t(Math.cos(a) * 0.55 * big, 0.02, Math.sin(a) * 0.55 * big).ry(a).rz(0.5); m.crystal(0.05 * big, 0.28 * big, { seg: 5 }); m.restore(); }
  m.shadeByHeight(0, 0.5 * big, 0.3);
}
regMesh('kristall_cluster_blau', (m) => kristallCluster(m, 'blau', 1.0, 3));
regMesh('kristall_cluster_violett', (m) => kristallCluster(m, 'violett', 1.15, 5));
regMesh('kristall_cluster_rosa', (m) => kristallCluster(m, 'rosa', 0.8, 9));
regMesh('kristall_cluster_gruen', (m) => kristallCluster(m, 'gruen', 0.9, 11));

// Kristall-Blüte: Stängel aus Moos, Blütenblätter aus Kristall – süßes Detail
regMesh('kristall_bluete', (m) => {
  m.color('#3a7a68').mat('moss'); m.tube([[0, 0, 0], [0.04, 0.2, 0.02], [0, 0.4, 0]], [0.028, 0.02, 0.015], 5);
  m.save().t(0, 0.18, 0).rz(0.7); m.card(0.14, 0.1, { bend: 0.03 }); m.restore();
  m.save().t(0, 0.26, 0).ry(2).rz(-0.7); m.card(0.14, 0.1, { bend: 0.03 }); m.restore();
  m.save().t(0, 0.4, 0);
  for (let i = 0; i < 6; i++) { m.save().ry(i / 6 * TAU).rz(0.7).t(0, 0, 0); m.color(i % 2 ? '#9be6ff' : '#d6a6ff', 0.7).mat('crystal'); m.crystal(0.05, 0.26, { seg: 4 }); m.restore(); }
  m.color('#fff4b0', 1.2).mat('glow'); m.sphere(0.055, { seg: 6, rings: 4 });
  m.restore();
});

// Tropfstein: Stalagmiten-Gruppe mit Kalkringen und nasser Spitze
regMesh('kristall_tropf', (m) => {
  const L = [[0, 0, 0.3, 1.6, 4], [0.38, 0.1, 0.2, 0.9, 7], [-0.3, 0.22, 0.18, 0.7, 9], [0.14, -0.34, 0.14, 0.5, 2]];
  L.forEach(([x, z, r, h, s]) => {
    m.color('#6a6678').mat('stone'); m.save().t(x, 0, z); m.cyl(r, 0.02, h, 8, { rings: 5, noise: 0.22, seed: s });
    m.color('#8d8aa0'); m.save().t(0, h * 0.35, 0); m.torus(r * 0.65, r * 0.1, 8, 4); m.restore();
    m.color('#cfd6ee', 0.15).mat('smooth'); m.save().t(0, h * 0.9, 0); m.sphere(r * 0.12, { seg: 5, rings: 3 }); m.restore();
    m.restore();
  });
  m.color('#585468').mat('stone'); m.sphere(0.55, { seg: 8, rings: 3, sy: 0.25, noise: 0.35, seed: 6 });
  m.shadeByHeight(0, 1.4, 0.35);
});

// Leuchtpilz-Familie: drei Pilze verschiedener Größe, Lamellen, Sporenpunkte
function kristallPilz(m, hue, seed) {
  const caps = [[0, 0, 0.32, 0.56, 0], [0.3, 0.1, 0.19, 0.34, 0.2], [-0.16, 0.26, 0.13, 0.22, -0.25]];
  caps.forEach(([x, z, r, h, tilt], i) => {
    m.save().t(x, 0, z).rz(tilt);
    m.color('#d8d0e8').mat('moss'); m.cyl(r * 0.3, r * 0.22, h, 7, { rings: 2, noise: 0.1, seed: seed + i });
    m.save().t(0, h * 0.92, 0);
    m.color(hue, 0.9).mat('glow'); m.sphere(r, { seg: 10, rings: 5, hemi: true, sy: 0.75, noise: 0.08, seed: seed + i });
    m.color('#ffffff', 0.9); for (let k = 0; k < 4; k++) { const a = k * 1.7 + i; m.save().t(Math.cos(a) * r * 0.55, r * 0.5, Math.sin(a) * r * 0.55); m.sphere(r * 0.1, { seg: 5, rings: 3 }); m.restore(); }
    m.restore(); m.restore();
  });
  m.color('#2f5f5a').mat('moss'); m.sphere(0.4, { seg: 8, rings: 3, sy: 0.18, noise: 0.3, seed });
}
regMesh('kristall_pilz_cyan', (m) => kristallPilz(m, '#4ff0e0', 3));
regMesh('kristall_pilz_rosa', (m) => kristallPilz(m, '#ff6ad8', 8));

// Lore mit Erzbrocken, Rädern und Holzkasten
regMesh('kristall_lore', (m) => {
  m.color('#6b4a2b').mat('plank'); m.save().t(0, 0.28, 0); m.box(1.0, 0.5, 0.62, { bevel: 0.05 }); m.restore();
  m.color('#5a5f6c').mat('metal');
  for (const sx of [-1, 1]) { m.save().t(0, 0.28, sx * 0.32); m.box(1.05, 0.5, 0.04, { bevel: 0.015 }); m.restore(); }
  m.save().t(0, 0.5, 0); m.box(1.08, 0.05, 0.68, { bevel: 0.02 }); m.restore();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.save().t(sx * 0.32, 0.14, sz * 0.36).rx(Math.PI / 2); m.cyl(0.14, 0.14, 0.06, 10); m.color('#3a3d46'); m.cyl(0.05, 0.05, 0.08, 6); m.color('#5a5f6c'); m.restore(); }
  m.color('#3f3a4a').mat('stone'); for (let i = 0; i < 4; i++) { m.save().t(-0.3 + i * 0.2, 0.55, (i % 2 - 0.5) * 0.2); m.rock(0.16, { seed: i + 2 }); m.restore(); }
  m.color('#5ad0ff', 0.6).mat('crystal'); m.save().t(0.1, 0.52, 0.02).rz(0.2); m.crystal(0.07, 0.34, { seg: 5 }); m.restore();
  m.color('#b26bff', 0.6); m.save().t(-0.2, 0.52, -0.1).rz(-0.3); m.crystal(0.06, 0.28, { seg: 5 }); m.restore();
  m.save().t(0, 0.02, 0); m.shadeByHeight(0, 0.6, 0.25); m.restore();
});

// Schienenstück (2 Einheiten) mit Schwellen
regMesh('kristall_schienen', (m) => {
  m.color('#5a3f28').mat('wood'); for (let i = 0; i < 5; i++) { m.save().t(0, 0.03, -0.8 + i * 0.4); m.box(0.8, 0.06, 0.12, { bevel: 0.015 }); m.restore(); }
  m.color('#7a7f8a').mat('metal'); for (const sx of [-1, 1]) { m.save().t(sx * 0.3, 0.08, 0); m.box(0.05, 0.05, 2.1, { bevel: 0.01 }); m.restore(); }
});

// Stützbalken: zwei Pfosten + Querbalken (Torbogen, 2.4 breit) mit Hängelampe
regMesh('kristall_stuetze', (m) => {
  m.color('#6b4a2b').mat('wood');
  for (const sx of [-1, 1]) { m.save().t(sx * 1.1, 0, 0).rz(-sx * 0.02); m.box(0.24, 2.4, 0.24, { bevel: 0.05 }); m.restore(); m.save().t(sx * 0.85, 1.7, 0).rz(-sx * 0.8); m.box(0.12, 0.7, 0.14, { bevel: 0.03 }); m.restore(); }
  m.color('#7c5a38'); m.save().t(0, 2.35, 0); m.box(2.7, 0.22, 0.26, { bevel: 0.05 }); m.restore();
  m.save().t(-0.6, 2.35, 0.0); m.cyl(0.01, 0.01, 0.3, 4); m.save().t(0, -0.24, 0); m.color('#3b3b44').mat('metal'); m.box(0.14, 0.03, 0.14); m.color('#ffc468', 1.1).mat('glow'); m.save().t(0, 0.03, 0); m.box(0.1, 0.14, 0.1, { bevel: 0.02 }); m.restore(); m.restore(); m.restore();
  m.color('#3a7a68').mat('moss'); m.save().t(0.9, 2.25, 0); m.sphere(0.2, { seg: 7, rings: 3, sy: 0.4, noise: 0.3, seed: 4 }); m.restore();
});

// Erzbrocken-Haufen und Kistchen mit Spitzhacke
regMesh('kristall_erz', (m) => {
  m.color('#4a4860').mat('stone'); m.rock(0.35, { seed: 7 }); m.save().t(0.32, 0, 0.1); m.rock(0.2, { seed: 8 }); m.restore();
  m.color('#ffd27a', 0.5).mat('gold'); for (let i = 0; i < 5; i++) { m.save().t(Math.cos(i * 1.3) * 0.22, 0.2 + (i % 2) * 0.08, Math.sin(i * 1.3) * 0.2); m.sphere(0.06, { seg: 5, rings: 3, noise: 0.3, seed: i }); m.restore(); }
  m.color('#6b4a2b').mat('wood'); m.save().t(-0.55, 0.05, 0.2).rz(1.2).ry(0.5); m.cyl(0.02, 0.02, 0.6, 5); m.save().t(0, 0.6, 0); m.color('#7a7f8a').mat('metal'); m.rz(Math.PI / 2); m.cyl(0.03, 0.01, 0.4, 5); m.restore(); m.restore();
});

regDress('kristallhoehlen', (D) => {
  const lights = D.run.L && D.run.L.lights, cl = [[0.4, 0.85, 1.4], [0.8, 0.45, 1.4], [1.4, 0.5, 1.0], [0.4, 1.4, 0.8]];
  const tones = ['blau', 'violett', 'rosa', 'gruen'];
  D.grass({ density: 1.4, colors: ['#2f6a5a', '#3a8070', '#274f60'], h: [0.1, 0.3], w: 0.06, tip: [0.4, 0.9, 0.85], em: 0.25, on: 'walk', minWall: 1 });
  let li = 0;
  // Kristalle: an den Wänden, leuchtende Lichtquellen sparsam
  for (let t = 0; t < 4; t++) {
    D.scatter({
      on: 'wallEdge', density: 0.07, avoid: 0.5, max: 14, fn: (d, x, y, z, r, sc, ry) => {
        d.mesh('kristall_cluster_' + tones[t], x, y, z, ry, 0.9 + r() * 0.7, { rz: r.range(-0.1, 0.1) }); d.block(x, z, 1);
        if (lights && li++ % 3 === 0 && li < 40) lights.push([x, y + 1, z, 5.5, cl[t][0], cl[t][1], cl[t][2]]);
      },
    });
  }
  D.scatter({ ids: ['kristall_cluster_blau', 'kristall_cluster_violett', 'kristall_cluster_rosa'], on: 'wall', density: 0.004, scale: [1.0, 1.8], avoid: 0, minWall: 0 });
  D.scatter({ ids: ['kristall_bluete'], on: 'edge', density: 0.09, scale: [0.8, 1.3], avoid: 0.4, tint: 0.1 });
  D.scatter({ ids: ['kristall_bluete'], on: 'walk', density: 0.012, scale: [0.8, 1.2], avoid: 0.4 });
  D.scatter({ ids: ['kristall_tropf'], on: 'wallEdge', density: 0.09, scale: [0.8, 1.5], avoid: 0.8, reserve: 0.8, tint: 0.08 });
  D.scatter({ ids: ['kristall_tropf'], on: 'wallDeep', density: 0.01, scale: [1.2, 2.0], avoid: 0 });
  // Leuchtpilz-Familien mit Licht
  for (const id of ['kristall_pilz_cyan', 'kristall_pilz_rosa']) {
    D.scatter({
      ids: [id], on: 'edge', density: 0.05, avoid: 1.2, reserve: 1, scale: [0.8, 1.4], max: 18, fn: (d, x, y, z, r, sc, ry) => {
        d.mesh(id, x, y, z, ry, sc); d.block(x, z, 1);
        if (lights && li++ % 2 === 0 && li < 40) lights.push([x, y + 0.5, z, 3.5, id.endsWith('cyan') ? 0.3 : 1.0, id.endsWith('cyan') ? 1.0 : 0.35, id.endsWith('cyan') ? 0.9 : 0.9]);
      },
    });
  }
  D.scatter({ ids: ['kristall_erz'], on: 'edge', density: 0.025, scale: [0.9, 1.3], avoid: 1, reserve: 0.8, max: 8 });
  // Bergbau: Lore + Schienen, Stützbalken in Gängen
  D.scatter({
    on: 'corr', density: 0.02, avoid: 2.5, max: 4, fn: (d, x, y, z, r, sc, ry) => {
      const a = r() < 0.5 ? 0 : Math.PI / 2;
      d.mesh('kristall_schienen', x, y, z, a, 1.2); d.mesh('kristall_schienen', x + Math.sin(a) * 2.2, d.topAt(x + Math.sin(a) * 2.2, z + Math.cos(a) * 2.2), z + Math.cos(a) * 2.2, a, 1.2);
      d.mesh('kristall_lore', x, y + 0.08, z, a + Math.PI / 2, 1.05); d.block(x, z, 1.6);
    },
  });
  D.scatter({ ids: ['kristall_stuetze'], on: 'corr', density: 0.015, avoid: 2.5, max: 6, ry: 0, reserve: 1, area: (x, z) => D.wallDist[z * D.W + x] <= 2 });
});

// Höhlenluft: Tropfen von der Decke mit Platsch, schwebende Sporen und Kristallfunken
AMBIENT_FX.motes = (run, p, dt) => {
  if (rnd() < dt * 9) FX.add({ x: p.x + rnd.range(-12, 12), y: p.y + rnd.range(0.4, 4), z: p.z + rnd.range(-12, 12), vx: rnd.range(-0.1, 0.1), vy: rnd.range(0.08, 0.3), vz: rnd.range(-0.1, 0.1), life: 4, size: 0.06, size2: 0.01, col: rnd() < 0.5 ? [0.45, 0.85, 1] : [0.8, 0.55, 1], shape: 1, drag: 0 });
  if (rnd() < dt * 2.2) {
    const x = p.x + rnd.range(-10, 10), z = p.z + rnd.range(-10, 10), y0 = p.y + 7, g = (G.run && G.run.world && G.run.world.groundAt) ? G.run.world.groundAt(x, z, p.y + 8) : p.y;
    FX.add({ x, y: y0, z, vy: -9, life: Math.max(0.2, (y0 - (typeof g === 'number' ? g : p.y)) / 9), size: 0.05, size2: 0.04, col: [0.7, 0.9, 1], shape: 0, add: false, a: 0.85, drag: 0 });
  }
};
