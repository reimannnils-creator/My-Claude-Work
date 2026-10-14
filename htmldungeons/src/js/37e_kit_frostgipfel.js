// Biom-Kit Frostgipfel: verschneite Tannen, Eiszapfen, Zelte, Steinmännchen, Schneemänner, Gebetsfahnen, Laternen.
// Meshes (Präfix frost_), Ausstattung per regDress('frostgipfel'), Schneefall über AMBIENT_FX.snow. Alles in Welt-Einheiten.

Object.assign(BIOMES.frostgipfel.env, { fogDen: 0.0105, sunCol: [1.45, 1.45, 1.6], skyCol: [0.52, 0.62, 0.84], groundCol: [0.4, 0.44, 0.56], wind: 0.5 });

// Tanne mit Schneelast: Stamm + 4 Etagen, je Etage ein dunkler Kegel und eine weiße Haube
function frostTanne(m, h, seed, snowy) {
  m.color('#5a4030').mat('bark'); m.cyl(0.2 * h, 0.12 * h, 1.1 * h, 8, { rings: 3, noise: 0.15, seed });
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1), r = (1.25 - f * 0.85) * h, y = (0.7 + i * 0.78) * h, th = 1.25 * h;
    m.save().t(0, y, 0).ry(i * 0.7);
    m.color(i % 2 ? '#2f5d4a' : '#376a52').mat('leaf').wind(0.15 + f * 0.25);
    m.cone(r, th, 9 + (i < 2 ? 2 : 0), { noise: 0.12, seed: seed + i });
    m.wind(0);
    if (snowy) { m.color('#f2f7ff').mat('snow'); m.save().t(0, th * 0.34, 0); m.cone(r * 0.72, th * 0.7, 9, { noise: 0.2, seed: seed + 9 + i }); m.restore(); }
    m.restore();
  }
  m.color('#f6faff').mat('snow'); m.save().t(0, (0.7 + tiers * 0.78) * h - 0.15 * h, 0); m.cone(0.22 * h, 0.7 * h, 7); m.restore();
  m.shadeByHeight(0, 1.4 * h, 0.35); m.jitter(0.05, seed);
}
regMesh('frost_tanne1', (m) => frostTanne(m, 1.0, 3, true));
regMesh('frost_tanne2', (m) => frostTanne(m, 0.7, 8, true));
regMesh('frost_tanne3', (m) => frostTanne(m, 1.35, 12, true));

// Eiszapfen-Gruppe: aufragende Eisspitzen in Blau-Weiß mit Leuchtkern
regMesh('frost_eisspitzen', (m) => {
  const spikes = [[0, 0, 0.9, 1.7], [0.3, 0.12, 0.5, 1.0], [-0.28, 0.1, 0.55, 1.15], [0.12, -0.3, 0.4, 0.7], [-0.15, -0.22, 0.32, 0.55]];
  spikes.forEach(([x, z, r, h], i) => {
    m.save().t(x, 0, z).rz((i - 2) * 0.07).rx((i % 3 - 1) * 0.06);
    m.color(i % 2 ? '#a6dcf6' : '#cdeeff', 0.12).mat('ice'); m.crystal(r * 0.34, h, { seg: 5 });
    m.color('#ffffff', 0.5).mat('glow'); m.save().t(0, 0.05, 0); m.cyl(r * 0.07, 0.01, h * 0.55, 4, { caps: false }); m.restore();
    m.restore();
  });
  m.color('#f2f7ff').mat('snow'); m.sphere(0.42, { seg: 8, rings: 4, sy: 0.35, noise: 0.2, seed: 2 });
  m.shadeByHeight(0, 1.2, 0.25);
});

// Kleiner Schneemann mit Mohrrübe, Schal (Wind), Stöckchenarmen und Kohleknöpfen
regMesh('frost_schneemann', (m) => {
  m.color('#f4f8ff').mat('snow');
  m.save().t(0, 0.3, 0); m.sphere(0.34, { seg: 12, rings: 8 }); m.restore();
  m.save().t(0, 0.78, 0); m.sphere(0.25, { seg: 12, rings: 8 }); m.restore();
  m.save().t(0, 1.14, 0); m.sphere(0.19, { seg: 12, rings: 8 }); m.restore();
  m.color('#1d1d24').mat('stone');
  for (const sx of [-1, 1]) { m.save().t(sx * 0.07, 1.2, 0.16); m.sphere(0.026, { seg: 6, rings: 4 }); m.restore(); }
  for (let i = 0; i < 3; i++) { m.save().t(0, 0.88 - i * 0.13, 0.24 - i * 0.012); m.sphere(0.028, { seg: 6, rings: 4 }); m.restore(); }
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.35; m.save().t(Math.sin(a) * 0.075, 1.07 - Math.abs(i - 2) * 0.012, 0.17); m.sphere(0.014, { seg: 5, rings: 3 }); m.restore(); }
  m.color('#ff8a2a').mat('smooth'); m.save().t(0, 1.14, 0.17).rx(Math.PI / 2); m.cone(0.04, 0.22, 7); m.restore();
  m.color('#5a4030').mat('wood');
  for (const sx of [-1, 1]) { m.save().t(sx * 0.2, 0.84, 0).rz(-sx * 1.05); m.cyl(0.018, 0.012, 0.42, 5); m.save().t(0, 0.3, 0).rz(sx * 0.7); m.cyl(0.01, 0.006, 0.12, 4); m.restore(); m.restore(); }
  // Mütze
  m.color('#c8323c').mat('cloth'); m.save().t(0, 1.3, 0); m.cyl(0.19, 0.13, 0.12, 10); m.save().t(0, 0.12, 0); m.sphere(0.13, { seg: 10, rings: 5, hemi: true }); m.restore(); m.restore();
  m.color('#f4f8ff').mat('fur'); m.save().t(0, 1.29, 0); m.torus(0.17, 0.03, 12, 5); m.restore();
  m.color('#f4f8ff'); m.save().t(0, 1.46, 0); m.sphere(0.04, { seg: 6, rings: 4 }); m.restore();
  // Schal mit flatterndem Ende
  m.color('#2f7fd0').mat('cloth'); m.save().t(0, 0.99, 0); m.torus(0.2, 0.045, 12, 5); m.restore();
  m.wind(1); m.save().t(0.1, 0.97, 0.17).rz(0.15); m.card(0.1, 0.3, { bend: 0.05, windTop: 0 }); m.restore(); m.wind(0);
  m.shadeByHeight(0, 1, 0.2);
});

// Zelt: Wollplanen über zwei Stangen, Eingangsklappe weht, Bodenstreifen
regMesh('frost_zelt', (m) => {
  m.color('#b64a3a').mat('fabric'); m.save().t(0, 0, 0); m.wedge(1.9, 1.35, 2.3); m.restore();
  m.color('#e9dcc2').mat('fabric'); m.save().t(0, 0.02, 1.16); m.wedge(1.0, 1.1, 0.05); m.restore();
  m.color('#2b1d1a').mat('fabric'); m.save().t(0, 0.02, 1.19); m.wedge(0.7, 0.9, 0.02); m.restore();
  m.color('#f4f8ff').mat('snow'); m.save().t(0, 1.2, 0); m.box(0.2, 0.2, 2.2, { bevel: 0.08 }); m.restore();
  // Schneelast an den Seiten
  for (const sx of [-1, 1]) { m.save().t(sx * 0.82, 0.12, 0).rz(sx * 0.0); m.box(0.5, 0.2, 2.2, { bevel: 0.09 }); m.restore(); }
  m.color('#6b4a2b').mat('wood');
  for (const sz of [-1, 1]) { m.save().t(0, 0, sz * 1.2); m.cyl(0.04, 0.04, 1.55, 6); m.restore(); }
  m.color('#e9dcc2').mat('fabric'); m.wind(1); m.save().t(0, 0.95, 1.2); m.card(0.28, 0.4, { bend: 0.1, windTop: 1 }); m.restore(); m.wind(0);
  // Fellrolle
  m.color('#8a6a4a').mat('fur'); m.save().t(1.25, 0.14, 0.6).rz(Math.PI / 2); m.cyl(0.14, 0.14, 0.7, 9); m.restore();
  m.shadeByHeight(0, 1.4, 0.3);
});

// Steinmännchen mit kleinem roten Fähnchen
regMesh('frost_steinmann', (m) => {
  const st = [[0.42, 0.22, '#8d95a3'], [0.34, 0.2, '#a2a9b6'], [0.27, 0.18, '#7e8796'], [0.2, 0.16, '#b0b6c2'], [0.13, 0.12, '#8d95a3']];
  let y = 0;
  st.forEach(([r, h, c], i) => { m.color(c).mat('stone'); m.save().t(i % 2 ? 0.03 : -0.03, y, i % 2 ? -0.02 : 0.03); m.sphere(r, { seg: 8, rings: 5, sy: h / r, noise: 0.18, seed: i + 3 }); m.restore(); y += h * 1.6; });
  m.color('#f4f8ff').mat('snow'); m.save().t(0, 0.05, 0); m.sphere(0.5, { seg: 8, rings: 3, sy: 0.18, noise: 0.15, seed: 4 }); m.restore();
  m.color('#6b4a2b').mat('wood'); m.save().t(0, y - 0.05, 0); m.cyl(0.015, 0.012, 0.5, 5); m.restore();
  m.color('#d8402e').mat('fabric').wind(1); m.save().t(0, y + 0.22, 0); m.card(0.2, 0.13, { bend: 0.04, windTop: 1 }); m.restore(); m.wind(0);
});

// Gebetsfahnen-Leine zwischen zwei Pfosten (Länge ~2.6), Wimpel in fünf Farben wehen
regMesh('frost_fahnen', (m) => {
  m.color('#6b4a2b').mat('wood');
  for (const sx of [-1, 1]) { m.save().t(sx * 1.3, 0, 0).rz(-sx * 0.04); m.cyl(0.06, 0.04, 2.1, 6, { rings: 2, noise: 0.1, seed: 5 }); m.restore(); m.color('#f4f8ff').mat('snow'); m.save().t(sx * 1.3, 0, 0); m.sphere(0.22, { seg: 7, rings: 3, sy: 0.4, noise: 0.2, seed: 6 }); m.restore(); m.color('#6b4a2b').mat('wood'); }
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([-1.3 + t * 2.6, 1.95 - Math.sin(t * Math.PI) * 0.28, 0]); }
  m.color('#d8d0c0').mat('rope'); m.tube(pts, 0.012, 4);
  const cols = ['#3a78d8', '#f4f0e8', '#d8402e', '#3fa860', '#f0c030'];
  for (let i = 0; i < 9; i++) { const p = pts[i] || pts[8]; if (i === 0) continue; const q = pts[i]; m.color(cols[i % 5]).mat('fabric').wind(1); m.save().t(q[0] - 0.14, q[1] - 0.02, 0); m.rz(0.0); m.card(0.26, -0.34, { bend: 0.06, windTop: 0 }); m.restore(); }
  m.wind(0);
});

// Laterne auf Pfahl mit Schneehäubchen (Leuchtkörper)
regMesh('frost_laterne', (m) => {
  m.color('#4a3a30').mat('wood'); m.cyl(0.06, 0.05, 1.5, 6, { rings: 2 });
  m.save().t(0, 1.45, 0).rz(0.0); m.box(0.5, 0.05, 0.05, { bevel: 0.015 }); m.restore();
  m.color('#3b3b44').mat('metal'); m.save().t(0.22, 1.18, 0); m.cyl(0.012, 0.012, 0.27, 4); m.restore();
  m.save().t(0.22, 0.9, 0);
  m.color('#3b3b44').mat('metal'); m.box(0.2, 0.04, 0.2, { bevel: 0.01 });
  m.color('#ffc468', 1.0).mat('glow'); m.save().t(0, 0.04, 0); m.box(0.15, 0.2, 0.15, { bevel: 0.03 }); m.restore();
  m.color('#3b3b44').mat('metal'); m.save().t(0, 0.24, 0); m.cone(0.16, 0.12, 4); m.restore();
  m.color('#f4f8ff').mat('snow'); m.save().t(0, 0.3, 0); m.sphere(0.1, { seg: 7, rings: 3, sy: 0.5, noise: 0.15, seed: 2 }); m.restore();
  m.restore();
  m.color('#f4f8ff').mat('snow'); m.save().t(0, 0, 0); m.sphere(0.3, { seg: 8, rings: 3, sy: 0.3, noise: 0.2, seed: 4 }); m.restore();
});

// Wegweiser-Schild mit Pfeilen
regMesh('frost_schild', (m) => {
  m.color('#5a4030').mat('wood'); m.cyl(0.05, 0.05, 1.15, 6);
  m.color('#8a6a4a').mat('plank');
  m.save().t(0.12, 0.9, 0).rz(0.06); m.box(0.55, 0.15, 0.04, { bevel: 0.015 }); m.save().t(0.3, 0, 0); m.wedge(0.15, 0.15, 0.04); m.restore(); m.restore();
  m.save().t(-0.1, 0.66, 0).rz(-0.08); m.box(0.5, 0.15, 0.04, { bevel: 0.015 }); m.restore();
  m.color('#3a2a20').mat('wood'); for (let i = 0; i < 3; i++) { m.save().t(0.0 + i * 0.12 - 0.05, 0.9 + (i - 1) * 0.008, 0.025); m.box(0.07, 0.03, 0.01); m.restore(); }
  m.color('#f4f8ff').mat('snow'); m.save().t(0.1, 0.995, 0); m.box(0.5, 0.05, 0.06, { bevel: 0.02 }); m.restore();
  m.save().t(0, 0, 0); m.sphere(0.25, { seg: 7, rings: 3, sy: 0.3, noise: 0.2, seed: 3 }); m.restore();
});

// Verschneiter Fels, Schneehaufen, Holzstapel
regMesh('frost_fels', (m) => {
  m.color('#7d8696').mat('stone'); m.rock(0.8, { seed: 21, sy: 0.75 });
  m.save().t(0.65, 0, 0.25); m.color('#8d95a5'); m.rock(0.4, { seed: 22 }); m.restore();
  m.color('#f2f7ff').mat('snow'); m.save().t(0, 0.34, 0); m.sphere(0.65, { seg: 9, rings: 4, hemi: true, sy: 0.55, noise: 0.25, seed: 23 }); m.restore();
  m.shadeByHeight(0, 1, 0.25); m.jitter(0.05, 4);
});
regMesh('frost_schneehaufen', (m) => {
  m.color('#f2f7ff').mat('snow'); m.sphere(0.7, { seg: 9, rings: 5, sy: 0.35, noise: 0.25, seed: 31 });
  m.save().t(0.55, 0, 0.2); m.sphere(0.4, { seg: 8, rings: 4, sy: 0.4, noise: 0.25, seed: 32 }); m.restore();
  m.color('#cfe6fb'); m.save().t(-0.3, 0.12, 0.3); m.sphere(0.12, { seg: 6, rings: 3, noise: 0.2, seed: 5 }); m.restore();
  m.shadeByHeight(0, 0.4, 0.15);
});
regMesh('frost_holz', (m) => {
  m.color('#7a5636').mat('bark');
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { m.save().t(-0.5 + i * 0.24 + r * 0.12, 0.1 + r * 0.19, 0).rx(Math.PI / 2); m.color(((i + r) % 2) ? '#7a5636' : '#8e6a44'); m.cyl(0.1, 0.1, 0.8, 7, { noise: 0.06, seed: i + r }); m.save().t(0, 0.4, 0); m.color('#d8b078').mat('wood'); m.disc(0.09, 7); m.restore(); m.restore(); }
  m.color('#f4f8ff').mat('snow'); m.save().t(0, 0.58, 0); m.box(0.95, 0.07, 0.75, { bevel: 0.03 }); m.restore();
});

regDress('frostgipfel', (D) => {
  // Bodenverzierung: kurze Schneebüschel und blasse Eisgräser
  D.grass({ density: 1.6, colors: ['#dbe8f6', '#c4d8ee', '#eaf2fb'], h: [0.12, 0.28], w: 0.06, tip: [0.95, 0.98, 1] });
  D.scatter({ ids: ['frost_schneehaufen'], on: 'walk', density: 0.02, scale: [0.5, 1.0], avoid: 0 });
  // Tannenwald an Rändern und in den Wänden
  D.scatter({ ids: ['frost_tanne1', 'frost_tanne2', 'frost_tanne3'], on: 'wallEdge', density: 0.14, scale: [0.85, 1.25], reserve: 1.2, avoid: 0.8, tint: 0.08 });
  D.scatter({ ids: ['frost_tanne2', 'frost_tanne3'], on: 'edge', density: 0.045, scale: [0.7, 1.0], reserve: 1.2, avoid: 1.2, tint: 0.08 });
  D.scatter({ ids: ['frost_tanne3', 'frost_tanne1'], on: 'wallDeep', density: 0.025, scale: [1.0, 1.5], avoid: 0, tint: 0.1 });
  D.scatter({ ids: ['frost_fels'], on: 'wallEdge', density: 0.05, scale: [0.8, 1.5], avoid: 1, reserve: 1, tilt: 0.08 });
  D.scatter({ ids: ['frost_eisspitzen'], on: 'wallEdge', density: 0.06, scale: [0.8, 1.4], avoid: 1, reserve: 1 });
  D.scatter({ ids: ['frost_eisspitzen'], on: 'water', density: 0.012, scale: [0.9, 1.3], avoid: 2 });
  // Süße Details
  D.scatter({ ids: ['frost_schneemann'], on: 'open', density: 0.012, scale: [0.8, 1.15], avoid: 2, reserve: 1.5, max: 8 });
  D.scatter({ ids: ['frost_steinmann'], on: 'edge', density: 0.03, scale: [0.8, 1.25], avoid: 1.5, reserve: 1, max: 10 });
  D.scatter({ ids: ['frost_fahnen'], on: 'edge', density: 0.02, scale: [0.9, 1.2], avoid: 2.5, reserve: 2, max: 6 });
  D.scatter({ ids: ['frost_schild'], on: 'corr', density: 0.02, scale: [0.9, 1.1], avoid: 2, reserve: 1, max: 5 });
  // Lager: Zelt + Holz + Laterne (mit Licht)
  const lights = D.run.L && D.run.L.lights;
  D.scatter({
    on: 'wallEdge', density: 0.03, avoid: 2.5, max: 4, fn: (d, x, y, z, r, sc, ry) => {
      d.mesh('frost_zelt', x, y, z, ry, 1.05); d.block(x, z, 2.4);
      const a = ry + 1.9; d.mesh('frost_holz', x + Math.cos(a) * 1.9, d.topAt(x + Math.cos(a) * 1.9, z + Math.sin(a) * 1.9), z + Math.sin(a) * 1.9, ry, 0.9);
      const lx = x + Math.cos(ry + 3.6) * 1.8, lz = z + Math.sin(ry + 3.6) * 1.8, ly = d.topAt(lx, lz);
      d.mesh('frost_laterne', lx, ly, lz, ry, 1);
      if (lights) lights.push([lx + 0.2, ly + 1.2, lz, 6, 1.5, 1.1, 0.6]);
    },
  });
  D.scatter({
    on: 'edge', density: 0.012, avoid: 3, max: 6, fn: (d, x, y, z, r, sc, ry) => {
      d.mesh('frost_laterne', x, y, z, ry, 1.05); d.block(x, z, 1);
      if (lights) lights.push([x + 0.2, y + 1.2, z, 6, 1.5, 1.1, 0.6]);
    },
  });
});

// Schneefall: größere und kleinere Flocken mit Windverwehung, gelegentlich ein Glitzern
AMBIENT_FX.snow = (run, p, dt) => {
  const e = (G.run && run.bio && run.bio.env) || BIOMES.frostgipfel.env, w = (e.wind || 0.5);
  let n = dt * 70; n = Math.floor(n) + (rnd() < n % 1 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const big = rnd() < 0.2;
    FX.add({ x: p.x + rnd.range(-18, 18), y: p.y + rnd.range(7, 12), z: p.z + rnd.range(-18, 18), vx: w * 1.2 + rnd.range(-0.4, 0.4), vy: big ? -1.1 : -1.7, vz: rnd.range(-0.4, 0.4), life: 6, size: big ? 0.12 : 0.065, col: [1, 1, 1], add: false, a: big ? 0.9 : 0.75, shape: 0, drag: 0, spin: rnd.range(-1, 1) });
  }
  if (rnd() < dt * 5) FX.add({ x: p.x + rnd.range(-12, 12), y: p.y + rnd.range(0.3, 2.5), z: p.z + rnd.range(-12, 12), vy: 0.05, life: 0.9, size: 0.12, size2: 0, col: [0.8, 0.95, 1], shape: 1, drag: 0 });
};
