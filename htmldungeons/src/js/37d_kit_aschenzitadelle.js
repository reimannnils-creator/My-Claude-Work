// Biom-Kit Aschenzitadelle: Basaltsäulen, Ketten-Galgen, Banner, Kohlebecken, Statuen, glühende Risse, Fackeln.
// Meshes (Präfix asche_), Ausstattung per regDress('aschenzitadelle'), Glut und Asche über AMBIENT_FX.embers.

Object.assign(BIOMES.aschenzitadelle.env, { fogDen: 0.017, sunCol: [1.45, 0.75, 0.5], wind: 0.35 });

// Basaltsäulen-Gruppe: sechseckige Säulen unterschiedlicher Höhe, Kanten mit Glutschimmer
regMesh('asche_basalt', (m) => {
  const cols = [[0, 0, 1.9], [0.5, 0.15, 1.3], [-0.45, 0.2, 1.0], [0.2, -0.5, 0.7], [-0.2, -0.45, 1.5], [0.65, -0.35, 0.5]];
  cols.forEach(([x, z, h], i) => {
    m.color(i % 2 ? '#3b363e' : '#2f2a33').mat('stone'); m.save().t(x, 0, z).ry(i * 0.3); m.cyl(0.26, 0.24, h, 6, { flat: true, noise: 0.05, seed: i });
    m.color('#463f48'); m.save().t(0, h, 0); m.cyl(0.24, 0.2, 0.06, 6, { flat: true }); m.restore();
    m.restore();
  });
  m.color('#ff7a2a', 0.8).mat('lava'); m.save().t(0.1, 0.0, 0.1); m.sphere(0.5, { seg: 8, rings: 3, sy: 0.08, noise: 0.2, seed: 2 }); m.restore();
  m.shadeByHeight(0, 1.8, 0.35); m.jitter(0.05, 3);
});

// Kohlebecken: Dreibein, Schale mit glühender Kohle und Funkenkern
regMesh('asche_kohlebecken', (m) => {
  m.color('#3a3a42').mat('metal');
  for (let i = 0; i < 3; i++) { m.save().ry(i / 3 * TAU).t(0.28, 0, 0).rz(0.22); m.cyl(0.035, 0.028, 0.95, 5); m.restore(); }
  m.save().t(0, 0.78, 0); m.lathe([[0.0, 0], [0.2, 0.02], [0.34, 0.13], [0.4, 0.22], [0.37, 0.22], [0.31, 0.14], [0.16, 0.05], [0, 0.04]], 12); m.restore();
  m.save().t(0, 0.86, 0); m.torus(0.37, 0.025, 12, 4); m.restore();
  m.color('#ff6a1a', 1.2).mat('lava'); m.save().t(0, 0.93, 0); m.sphere(0.3, { seg: 9, rings: 4, sy: 0.3, noise: 0.35, seed: 3 }); m.restore();
  m.color('#ffd060', 1.5).mat('glow'); m.save().t(0, 1.02, 0); m.sphere(0.12, { seg: 7, rings: 4, noise: 0.3, seed: 5 }); m.restore();
  m.color('#ff9a30', 1.4).mat('glow'); m.save().t(0, 1.05, 0); m.cone(0.16, 0.45, 7, { noise: 0.2, seed: 2 }); m.restore();
  m.color('#2a2a30').mat('metal'); m.save().t(0, 0.2, 0); m.torus(0.3, 0.018, 10, 4); m.restore();
});

// Banner an Pfahl: Wimpelbahn mit Wappen (Flamme), wehend
regMesh('asche_banner', (m) => {
  m.color('#2e2a30').mat('metal'); m.cyl(0.06, 0.07, 3.0, 7, { rings: 2 });
  m.save().t(0, 2.95, 0); m.sphere(0.1, { seg: 7, rings: 4 }); m.restore();
  m.save().t(0.45, 2.7, 0); m.box(0.9, 0.05, 0.05, { bevel: 0.015 }); m.restore();
  m.color('#9a2a22').mat('fabric').wind(1); m.save().t(0.45, 0.8, 0.0); m.card(0.7, 1.85, { bend: 0.1, windTop: 0.25 }); m.restore();
  m.color('#1d1a20').mat('fabric'); m.save().t(0.45, 0.8, 0.01); m.card(0.72, 0.1, { bend: 0.0, windTop: 0.0 }); m.restore();
  m.color('#ffb050', 0.8).mat('glow'); m.save().t(0.45, 1.9, 0.02); m.card(0.28, 0.5, { bend: 0.03, windTop: 0.25 }); m.restore();
  m.color('#9a2a22').mat('fabric'); for (let i = 0; i < 3; i++) { m.save().t(0.2 + i * 0.25, 0.8, 0.0); m.rz(Math.PI); m.card(0.2, 0.22, { bend: 0.05, windTop: 0.5 }); m.restore(); }
  m.wind(0); m.color('#3a3a42').mat('stone'); m.save().t(0, 0, 0); m.cyl(0.35, 0.3, 0.2, 7, { flat: true }); m.restore();
});

// Ketten-Galgen mit Käfig (Käfig schwingt leicht im Wind) – Statist am Wegesrand
regMesh('asche_galgen', (m) => {
  m.color('#2e2a30').mat('metal');
  m.cyl(0.1, 0.12, 3.2, 7, { rings: 3, noise: 0.05, seed: 3 });
  m.save().t(0, 3.1, 0).rz(-Math.PI / 2 + 0.0); m.cyl(0.08, 0.08, 1.6, 6); m.restore();
  m.save().t(0.3, 2.7, 0).rz(-0.75); m.cyl(0.05, 0.05, 0.9, 5); m.restore();
  m.color('#5a5560').mat('chain'); for (let i = 0; i < 8; i++) { m.save().t(1.5, 3.0 - i * 0.12, 0).ry(i % 2 ? 0 : Math.PI / 2); m.torus(0.05, 0.013, 6, 3); m.restore(); }
  m.save().t(1.5, 1.7, 0);
  m.color('#3a363e').mat('metal'); m.cyl(0.32, 0.32, 0.03, 8); m.save().t(0, 0.9, 0); m.cyl(0.18, 0.18, 0.03, 8); m.restore();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.save().t(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3); m.cyl(0.016, 0.014, 0.9, 4); m.restore(); }
  m.color('#e8dcc0').mat('bone'); m.save().t(0, 0.1, 0); m.sphere(0.12, { seg: 7, rings: 5 }); m.restore(); m.save().t(0.08, 0.02, 0.05); m.capsule(0.03, 0.2, 5); m.restore();
  m.restore();
  m.color('#3a3a42').mat('stone'); m.sphere(0.5, { seg: 8, rings: 3, sy: 0.4, noise: 0.25, seed: 4 });
});

// Statue eines Aschenritters auf Sockel: Helm, Schulterplatten, Schwert, Schild; angeschlagen
regMesh('asche_statue', (m) => {
  m.color('#4a454c').mat('stone'); m.box(1.1, 0.4, 1.1, { bevel: 0.06 }); m.save().t(0, 0.4, 0); m.box(0.9, 0.18, 0.9, { bevel: 0.05 }); m.restore();
  m.color('#5b565e').mat('marble');
  m.save().t(0, 0.58, 0);
  for (const sx of [-1, 1]) { m.save().t(sx * 0.14, 0, 0); m.cyl(0.1, 0.08, 0.75, 7); m.restore(); }
  m.save().t(0, 0.72, 0); m.box(0.5, 0.65, 0.3, { bevel: 0.08 }); m.restore();
  m.save().t(0, 1.2, 0); for (const sx of [-1, 1]) { m.save().t(sx * 0.3, 0, 0); m.sphere(0.15, { seg: 8, rings: 5, noise: 0.1, seed: 2 }); m.restore(); } m.restore();
  m.save().t(0, 1.4, 0); m.cyl(0.14, 0.14, 0.12, 8); m.save().t(0, 0.1, 0); m.sphere(0.19, { seg: 10, rings: 6 }); m.restore();
  m.color('#2a262c'); m.save().t(0, 0.2, 0.15); m.box(0.2, 0.04, 0.04); m.restore();
  m.color('#5b565e'); m.save().t(0, 0.38, 0); m.cone(0.05, 0.25, 4); m.restore(); m.restore();
  // Schwert, in die Erde gestützt
  m.color('#6a6570').mat('metal'); m.save().t(0.3, 0.1, 0.25); m.box(0.07, 1.4, 0.03, { bevel: 0.01 }); m.save().t(0, 1.4, 0); m.wedge(0.07, 0.12, 0.03); m.restore(); m.restore();
  m.color('#3a363e'); m.save().t(0.3, 0.65, 0.25); m.box(0.32, 0.05, 0.06, { bevel: 0.015 }); m.restore();
  m.color('#4a454c').mat('plate'); m.save().t(-0.38, 1.0, 0.1).ry(0.3); m.cyl(0.26, 0.2, 0.05, 6); m.restore();
  m.restore();
  m.color('#ff7a2a', 0.5).mat('glow'); m.save().t(0, 1.55, 0.12); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore();
  m.shadeByHeight(0, 2.2, 0.3); m.jitter(0.04, 5);
});

// Glühender Riss im Boden: gezackte Lavastreifen, leicht erhaben, Glutschein
regMesh('asche_riss', (m) => {
  m.color('#1c181d').mat('stone'); m.save().t(0, 0.01, 0); m.disc(0.9, 9); m.restore();
  const pts = [[-1.2, 0.0], [-0.6, 0.15], [-0.1, -0.1], [0.5, 0.2], [1.1, 0.05]];
  m.color('#ff5a1a', 1.3).mat('lava');
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], w0 = 0.12 - i * 0.015, w1 = 0.12 - (i + 1) * 0.015;
    m.quadFlat([x0, 0.03, z0 - w0], [x0, 0.03, z0 + w0], [x1, 0.03, z1 + w1], [x1, 0.03, z1 - w1]);
  }
  m.color('#ffd060', 1.6).mat('glow');
  for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1]; m.quadFlat([x0, 0.04, z0 - 0.03], [x0, 0.04, z0 + 0.03], [x1, 0.04, z1 + 0.03], [x1, 0.04, z1 - 0.03]); }
  m.color('#ff7a2a', 1.0).mat('lava'); m.save().t(0.25, 0.03, 0.35); m.quadFlat([-0.4, 0.03, 0], [0, 0.03, 0.07], [0.4, 0.03, 0.2], [0, 0.03, -0.05]); m.restore();
});

// Gebrochene Säule, Schädelhaufen, Fackelständer
regMesh('asche_saeule', (m) => {
  m.color('#4f4a52').mat('stone'); m.cyl(0.55, 0.5, 0.25, 8, { flat: true });
  m.save().t(0, 0.25, 0); m.cyl(0.38, 0.36, 1.9, 10, { rings: 4, noise: 0.05, seed: 3 }); m.restore();
  m.color('#5f5a62'); m.save().t(0, 2.1, 0); m.cyl(0.36, 0.3, 0.3, 7, { noise: 0.45, seed: 6, flat: true }); m.restore();
  m.color('#3a363e'); m.save().t(0.8, 0, 0.3).ry(0.4); m.cyl(0.36, 0.36, 0.7, 10); m.restore();
  m.save().t(1.1, 0.0, -0.4); m.rock(0.2, { seed: 4 }); m.restore();
  m.color('#e0742a', 0.35).mat('lava'); m.save().t(0, 0.4, 0.37); m.box(0.04, 1.0, 0.02); m.restore();
  m.shadeByHeight(0, 2, 0.3);
});
regMesh('asche_schaedel', (m) => {
  m.color('#cfc6ac').mat('bone');
  for (let i = 0; i < 4; i++) { m.save().t(Math.cos(i * 1.7) * 0.22, 0.1 + (i === 3 ? 0.17 : 0), Math.sin(i * 1.7) * 0.2).ry(i); m.sphere(0.12, { seg: 8, rings: 5, sy: 0.9 }); m.save().t(0, -0.04, 0.09); m.box(0.1, 0.06, 0.08, { bevel: 0.02 }); m.restore(); m.color('#1a1618'); m.save().t(0.04, 0.02, 0.1); m.sphere(0.025, { seg: 4, rings: 3 }); m.restore(); m.save().t(-0.04, 0.02, 0.1); m.sphere(0.025, { seg: 4, rings: 3 }); m.restore(); m.color('#cfc6ac'); m.restore(); }
  m.color('#e8e0c8').mat('bone'); for (let i = 0; i < 3; i++) { m.save().t(-0.3 + i * 0.1, 0.05, 0.3).rz(Math.PI / 2).ry(i * 0.9); m.cyl(0.025, 0.025, 0.35, 5); m.restore(); }
});
regMesh('asche_fackel', (m) => {
  m.color('#3a3a42').mat('metal'); m.cyl(0.04, 0.05, 1.3, 6);
  m.save().t(0, 1.3, 0); m.lathe([[0.06, 0], [0.14, 0.14], [0.15, 0.17], [0.0, 0.17]], 8); m.restore();
  m.color('#ff8a2a', 1.4).mat('glow'); m.save().t(0, 1.5, 0); m.cone(0.11, 0.38, 6, { noise: 0.2, seed: 3 }); m.restore();
  m.color('#ffd060', 1.6); m.save().t(0, 1.5, 0); m.cone(0.055, 0.25, 5); m.restore();
  m.color('#3a3a42').mat('stone'); m.sphere(0.25, { seg: 7, rings: 3, sy: 0.35, noise: 0.3, seed: 2 });
});
regMesh('asche_truemmer', (m) => {
  m.color('#3f3a42').mat('stone'); m.rock(0.45, { seed: 14, sy: 0.6 }); m.save().t(0.5, 0, 0.15); m.rock(0.28, { seed: 15 }); m.restore(); m.save().t(-0.3, 0, 0.4); m.rock(0.22, { seed: 16 }); m.restore();
  m.color('#ff7a2a', 0.7).mat('lava'); m.save().t(0.1, 0.05, 0.3); m.sphere(0.1, { seg: 5, rings: 3, noise: 0.3, seed: 2 }); m.restore();
  m.color('#2a262c'); m.save().t(0, 0.0, 0); m.sphere(0.7, { seg: 8, rings: 3, sy: 0.08, noise: 0.3, seed: 9 }); m.restore();
});

regDress('aschenzitadelle', (D) => {
  const lights = D.run.L && D.run.L.lights;
  D.grass({ density: 0.5, colors: ['#3a3236', '#4a3d3a', '#5a3a2a'], h: [0.1, 0.25], w: 0.05, tip: [0.8, 0.32, 0.12], em: 0.2, on: 'walk' });
  D.scatter({ ids: ['asche_basalt'], on: 'wallEdge', density: 0.1, scale: [0.9, 1.5], avoid: 0.8, reserve: 1, tint: 0.1 });
  D.scatter({ ids: ['asche_basalt'], on: 'wallDeep', density: 0.015, scale: [1.2, 2.0], avoid: 0 });
  D.scatter({ ids: ['asche_saeule'], on: 'wallEdge', density: 0.05, scale: [0.9, 1.2], avoid: 1, reserve: 1.2, max: 14 });
  D.scatter({ ids: ['asche_truemmer'], on: 'edge', density: 0.04, scale: [0.7, 1.3], avoid: 0.8, reserve: 0.6 });
  D.scatter({ ids: ['asche_schaedel'], on: 'edge', density: 0.03, scale: [0.8, 1.2], avoid: 0.5, max: 12 });
  D.scatter({ ids: ['asche_riss'], on: 'walk', density: 0.012, scale: [0.8, 1.6], avoid: 0, minWall: 1, max: 14 });
  D.scatter({ ids: ['asche_riss'], on: 'room', density: 0.006, scale: [1.2, 2.0], avoid: 0, max: 8 });
  // Banner und Statuen als Wandschmuck, Kohlebecken/Fackeln mit Licht
  D.scatter({ ids: ['asche_banner'], on: 'edge', density: 0.025, scale: [0.95, 1.2], avoid: 2, reserve: 1, max: 12 });
  D.scatter({ ids: ['asche_statue'], on: 'wallEdge', density: 0.02, scale: [0.95, 1.2], avoid: 2, reserve: 1.5, max: 6 });
  D.scatter({ ids: ['asche_galgen'], on: 'edge', density: 0.012, scale: [1.0, 1.2], avoid: 2.5, reserve: 1.5, max: 4, area: (x, z) => D.wallDist[z * D.W + x] === 1 });
  D.scatter({
    on: 'edge', density: 0.03, avoid: 2.5, max: 10, fn: (d, x, y, z, r, sc, ry) => {
      d.mesh('asche_kohlebecken', x, y, z, ry, 1.05); d.block(x, z, 1);
      if (lights) lights.push([x, y + 1.3, z, 7, 1.7, 0.85, 0.4]);
    },
  });
  D.scatter({
    on: 'wallEdge', density: 0.04, avoid: 1.5, max: 10, fn: (d, x, y, z, r, sc, ry) => {
      d.mesh('asche_fackel', x, y, z, ry, 1.0); d.block(x, z, 0.8);
      if (lights) lights.push([x, y + 1.6, z, 5, 1.5, 0.75, 0.3]);
    },
  });
});

// Glut und Asche: aufsteigende Funken, trudelnde graue Ascheflocken
AMBIENT_FX.embers = (run, p, dt) => {
  const w = 0.35;
  if (rnd() < dt * 18) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0, 1.5), z: p.z + rnd.range(-14, 14), vx: rnd.range(-0.2, 0.6) + w, vy: rnd.range(0.8, 2.2), vz: rnd.range(-0.4, 0.4), life: 3.2, size: 0.065, size2: 0.01, col: rnd() < 0.5 ? [1, 0.55, 0.15] : [1, 0.8, 0.3], col2: [0.6, 0.15, 0.05], shape: 0, drag: 0 });
  if (rnd() < dt * 26) FX.add({ x: p.x + rnd.range(-16, 16), y: p.y + rnd.range(5, 10), z: p.z + rnd.range(-16, 16), vx: rnd.range(0.2, 0.9) + w, vy: rnd.range(-1.0, -0.5), vz: rnd.range(-0.3, 0.3), life: 7, size: 0.07, size2: 0.05, col: [0.32, 0.29, 0.3], add: false, a: 0.7, shape: 0, drag: 0, spin: rnd.range(-2, 2) });
};
