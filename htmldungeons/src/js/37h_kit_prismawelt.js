// Biom-Kit Prismawelt: Glasblätter-Bäume, Monolithe, Lichtbänder, Regenbogenkristalle, Riesenpilze, Schwebfelsen, Windspiele.
// Meshes (Präfix prisma_), Ausstattung per regDress('prismawelt'), Funken über AMBIENT_FX.sparkles (gilt auch für den Splitterriss, siehe 37i).

Object.assign(BIOMES.prismawelt.env, { fogDen: 0.0075, sunCol: [1.2, 1.0, 1.3], skyCol: [0.5, 0.38, 0.72], groundCol: [0.26, 0.17, 0.36], wind: 0.45 });

const PRISMA_COLS = ['#ff7ad0', '#7ad8ff', '#b78aff', '#ffd27a', '#7affc8'];
// Glasblätter-Baum: gewundener Stamm, Kronen aus schimmernden Glaskarten (leuchtend), Kristallfrüchte
function prismaBaum(m, h, seed, hue) {
  m.color('#6a4aa8').mat('bark');
  const pts = [[0, 0, 0], [0.12 * h, 0.9 * h, 0.08 * h], [-0.08 * h, 1.8 * h, -0.1 * h], [0.05 * h, 2.6 * h, 0.05 * h]];
  m.tube(pts, (t) => (0.26 - t * 0.17) * h, 8);
  m.save().t(0, 0, 0); m.cyl(0.32 * h, 0.22 * h, 0.35 * h, 8, { noise: 0.2, seed }); m.restore();
  const arms = [[0.8, 1.9, 0.0, 0.9], [-0.7, 2.2, 0.4, 0.8], [0.1, 2.9, -0.7, 0.9]];
  arms.forEach(([x, y, z, k], i) => {
    m.color('#7a54b8').mat('bark'); m.tube([[0.05 * h, 1.7 * h, 0], [x * 0.5 * h, (y - 0.1) * h, z * 0.5 * h], [x * h, (y + 0.3) * h, z * h]], (t) => 0.09 * h * (1 - t * 0.6), 6);
    const cx = x * h, cy = (y + 0.45) * h, cz = z * h;
    m.save().t(cx, cy, cz);
    m.color(PRISMA_COLS[(hue + i) % 5], 0.1).mat('crystal').wind(0.7); m.foliage(0.95 * h, 12, { seed: seed + i, size: 0.55 * h, wind: 0.7 });
    m.color(PRISMA_COLS[(hue + i + 2) % 5], 0.15); m.foliage(0.7 * h, 6, { seed: seed + i + 5, size: 0.4 * h, wind: 0.8 });
    m.wind(0); m.restore();
  });
  m.save().t(0.05 * h, 2.75 * h, 0.05 * h);
  m.color(PRISMA_COLS[hue % 5], 0.12).mat('crystal').wind(0.6); m.foliage(1.2 * h, 18, { seed: seed + 9, size: 0.7 * h, wind: 0.6 }); m.wind(0);
  for (let k = 0; k < 4; k++) { const a = k * 1.6 + seed; m.color('#ffe6a0', 1.1).mat('glow'); m.save().t(Math.cos(a) * 0.7 * h, 0.1 * h * k - 0.2 * h, Math.sin(a) * 0.7 * h); m.sphere(0.06 * h, { seg: 6, rings: 4 }); m.restore(); }
  m.restore();
  m.shadeByHeight(0, 1.6 * h, 0.28);
}
regMesh('prisma_baum1', (m) => prismaBaum(m, 1.0, 3, 0));
regMesh('prisma_baum2', (m) => prismaBaum(m, 0.75, 8, 2));
regMesh('prisma_baum3', (m) => prismaBaum(m, 1.3, 13, 4));

// Monolith: dreiteilig, die oberen Teile schweben; Runenbänder leuchten
regMesh('prisma_monolith', (m) => {
  m.color('#6a5aa8').mat('stone'); m.save().t(0, 0, 0); m.cyl(0.8, 0.6, 0.35, 7, { noise: 0.1, seed: 2 }); m.restore();
  m.color('#8a78c8').mat('marble'); m.save().t(0, 0.35, 0); m.box(0.7, 1.2, 0.5, { bevel: 0.1 }); m.restore();
  m.save().t(0, 1.75, 0).ry(0.2); m.box(0.62, 1.0, 0.44, { bevel: 0.1 }); m.restore();
  m.save().t(0, 2.9, 0).ry(0.45); m.box(0.5, 0.8, 0.36, { bevel: 0.09 }); m.restore();
  for (let i = 0; i < 3; i++) { m.color(PRISMA_COLS[i], 1.2).mat('glow'); m.save().t(0, 0.55 + i * 0.35, 0.26 - i * 0.01); m.box(0.32 - i * 0.04, 0.06, 0.04); m.restore(); }
  m.color('#7ad8ff', 1.3).mat('rune'); m.save().t(0, 2.05, 0.2).ry(0.2); m.box(0.18, 0.5, 0.03); m.restore();
  m.color('#ff7ad0', 1.3); m.save().t(0, 3.15, 0.15).ry(0.45); m.crystal(0.07, 0.3, { seg: 4 }); m.restore();
  m.color('#ffd27a', 1.0).mat('glow'); m.save().t(0, 3.9, 0); m.sphere(0.13, { seg: 8, rings: 5 }); m.restore();
  m.shadeByHeight(0, 1.4, 0.3);
});

// Lichtband: Regenbogenbogen aus leuchtenden Röhren, Pfosten mit Kristallen
regMesh('prisma_lichtband', (m) => {
  m.color('#8a78c8').mat('marble');
  for (const sx of [-1, 1]) { m.save().t(sx * 1.4, 0, 0); m.cyl(0.14, 0.18, 0.5, 7); m.color('#ffd27a', 0.6).mat('gold'); m.save().t(0, 0.5, 0); m.sphere(0.12, { seg: 7, rings: 4 }); m.restore(); m.color('#8a78c8').mat('marble'); m.restore(); }
  const cols = ['#ff5a6a', '#ffa84a', '#ffe85a', '#5affa0', '#5ab8ff', '#b26bff'];
  cols.forEach((c, i) => {
    const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push([-1.4 + 2.8 * t, 0.62 + Math.sin(t * Math.PI) * (1.8 - i * 0.1), -0.1 + i * 0.04]); }
    m.color(c, 1.2).mat('glow'); m.tube(pts, 0.035, 5);
  });
  m.color('#ffffff', 1.0).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 1.4, 0.62, 0); m.sphere(0.2, { seg: 8, rings: 5, noise: 0.2, seed: 3 }); m.restore(); }
});

// Regenbogenkristall: Gruppe in wechselnden Farben auf Sockel
regMesh('prisma_kristall', (m) => {
  m.color('#9a8ab8').mat('stone'); m.sphere(0.5, { seg: 8, rings: 3, sy: 0.35, noise: 0.35, seed: 5 });
  for (let i = 0; i < 6; i++) { const a = i * 1.1; m.save().t(Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2).ry(a).rz(0.1 + i * 0.06); m.color(PRISMA_COLS[i % 5], 0.7).mat('crystal'); m.crystal(0.13 - i * 0.008, 1.2 - i * 0.13, { seg: 5 }); m.restore(); }
  m.color('#ffffff', 1.0).mat('glow'); m.save().t(0, 0.1, 0); m.cyl(0.04, 0.01, 0.8, 4, { caps: false }); m.restore();
});

// Riesen-Blume mit schaukelnden Blütenblättern
regMesh('prisma_blume', (m) => {
  m.color('#3a9a78').mat('leaf'); m.tube([[0, 0, 0], [0.08, 0.35, 0], [0, 0.7, 0.05]], [0.03, 0.022, 0.02], 5);
  m.wind(0.4); m.save().t(0, 0.25, 0).rz(0.9); m.card(0.22, 0.14, { bend: 0.05 }); m.restore(); m.wind(0);
  m.save().t(0, 0.7, 0.05);
  for (let i = 0; i < 7; i++) { m.save().ry(i / 7 * TAU).rz(1.0); m.color(PRISMA_COLS[i % 3], 0.5).mat('fabric').wind(0.5); m.card(0.16, 0.26, { bend: 0.04 }); m.restore(); }
  m.wind(0); m.color('#fff0a0', 1.2).mat('glow'); m.sphere(0.07, { seg: 7, rings: 4 }); m.restore();
});

// Riesenpilz mit leuchtenden Punkten
regMesh('prisma_pilz', (m) => {
  m.color('#f0e0f8').mat('smooth'); m.cyl(0.28, 0.2, 1.3, 9, { rings: 3, noise: 0.08, seed: 3 });
  m.save().t(0, 1.2, 0); m.color('#d65ad0').mat('smooth'); m.sphere(0.95, { seg: 12, rings: 6, hemi: true, sy: 0.65, noise: 0.05, seed: 2 });
  m.color('#ffe6a0', 0.9).mat('glow'); for (let i = 0; i < 7; i++) { const a = i * 2.2, r = 0.5 + (i % 3) * 0.12; m.save().t(Math.cos(a) * r, 0.35 + (i % 2) * 0.1, Math.sin(a) * r).rx(0.0); m.sphere(0.09, { seg: 6, rings: 4 }); m.restore(); }
  m.restore();
  m.color('#b04ab0').mat('smooth'); m.save().t(0, 1.15, 0); m.cyl(0.55, 0.3, 0.08, 10); m.restore();
  m.color('#6aa84a').mat('moss'); m.sphere(0.4, { seg: 8, rings: 3, sy: 0.2, noise: 0.3, seed: 3 });
  m.shadeByHeight(0, 1.2, 0.25);
});

// Schwebfelsen mit Kristallkrone und kleinem Gras (hängt in der Luft; höhe wird beim Platzieren addiert)
regMesh('prisma_schwebfels', (m) => {
  m.color('#8a78b8').mat('stone'); m.sphere(0.8, { seg: 9, rings: 5, sy: 0.55, noise: 0.35, seed: 4 });
  m.save().t(0, -0.1, 0); m.color('#6a5a98'); m.cone(0.7, -0.9, 7, { noise: 0.3, seed: 6 }); m.restore();
  m.color('#7ad870').mat('moss'); m.save().t(0, 0.35, 0); m.sphere(0.65, { seg: 9, rings: 3, sy: 0.22, noise: 0.15, seed: 7 }); m.restore();
  m.color('#7ad8ff', 0.7).mat('crystal'); m.save().t(0.1, 0.4, 0).rz(0.1); m.crystal(0.12, 0.7, { seg: 5 }); m.restore();
  m.color('#ff7ad0', 0.7); m.save().t(-0.25, 0.38, 0.1).rz(-0.3); m.crystal(0.08, 0.4, { seg: 5 }); m.restore();
});

// Windspiel: Pfosten mit hängenden Kristall-Tropfen (Wind)
regMesh('prisma_windspiel', (m) => {
  m.color('#8a78c8').mat('marble'); m.cyl(0.07, 0.09, 1.9, 7);
  m.save().t(0, 1.85, 0); m.torus(0.35, 0.03, 12, 5); m.restore();
  m.color('#ffd27a', 0.6).mat('gold'); m.save().t(0, 1.9, 0); m.sphere(0.09, { seg: 7, rings: 4 }); m.restore();
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, L = 0.4 + (i % 3) * 0.15; m.wind(0.5); m.color('#d8d0e8').mat('rope'); m.save().t(Math.cos(a) * 0.35, 1.85, Math.sin(a) * 0.35); m.cyl(0.006, 0.006, L, 3); m.save().t(0, -L, 0).rz(Math.PI); m.color(PRISMA_COLS[i], 0.9).mat('crystal'); m.crystal(0.06, 0.2, { seg: 4 }); m.restore(); m.restore(); }
  m.wind(0);
});

// Laterne: Pfahl mit schwebender Leuchtkugel
regMesh('prisma_laterne', (m) => {
  m.color('#8a78c8').mat('marble'); m.cyl(0.1, 0.14, 0.3, 7); m.cyl(0.05, 0.06, 1.3, 7);
  m.color('#ffd27a', 0.7).mat('gold'); m.save().t(0, 1.25, 0); m.torus(0.17, 0.025, 10, 4); m.restore();
  m.color('#fff0c0', 1.4).mat('glow'); m.save().t(0, 1.45, 0); m.sphere(0.15, { seg: 9, rings: 6 }); m.restore();
});

regDress('prismawelt', (D) => {
  const lights = D.run.L && D.run.L.lights;
  D.grass({ density: 2.0, colors: ['#7ae09a', '#9af0b8', '#5acba8', '#c0f0a0'], h: [0.2, 0.45], w: 0.07, tip: [1, 0.85, 1], em: 0.1 });
  D.scatter({ ids: ['prisma_blume'], on: 'walk', density: 0.05, scale: [0.7, 1.3], avoid: 0, tint: 0.1 });
  D.scatter({ ids: ['prisma_baum1', 'prisma_baum2', 'prisma_baum3'], on: 'wallEdge', density: 0.16, scale: [0.9, 1.25], reserve: 1.2, avoid: 0.8, tint: 0.1 });
  D.scatter({ ids: ['prisma_baum2', 'prisma_baum1'], on: 'edge', density: 0.025, scale: [0.7, 0.95], reserve: 1.3, avoid: 1.2, tint: 0.1 });
  D.scatter({ ids: ['prisma_baum3', 'prisma_baum1'], on: 'wallDeep', density: 0.035, scale: [1.0, 1.4], avoid: 0 });
  D.scatter({ ids: ['prisma_kristall'], on: 'wallEdge', density: 0.06, scale: [0.9, 1.6], avoid: 0.8, reserve: 0.8 });
  D.scatter({ ids: ['prisma_pilz'], on: 'edge', density: 0.025, scale: [0.6, 1.1], avoid: 1.5, reserve: 1.2, max: 10 });
  D.scatter({
    ids: ['prisma_monolith'], on: 'open', density: 0.004, scale: [0.9, 1.2], avoid: 3, reserve: 1.2, max: 3, fn: (d, x, y, z, r, sc, ry) => {
      d.mesh('prisma_monolith', x, y, z, ry, sc); if (lights) lights.push([x, y + 2, z, 7, 0.9, 0.7, 1.4]);
    },
  });
  D.scatter({ ids: ['prisma_lichtband'], on: 'edge', density: 0.012, scale: [1.0, 1.3], avoid: 3, reserve: 1.5, max: 5, area: (x, z) => D.wallDist[z * D.W + x] === 1 });
  D.scatter({ ids: ['prisma_windspiel'], on: 'edge', density: 0.015, scale: [0.9, 1.2], avoid: 1.5, reserve: 0.8, max: 5 });
  D.scatter({
    on: 'edge', density: 0.012, avoid: 3, max: 5, fn: (d, x, y, z, r, sc, ry) => { d.mesh('prisma_laterne', x, y, z, ry, 1); d.block(x, z, 1); if (lights) lights.push([x, y + 1.5, z, 6, 1.4, 1.2, 1.0]); },
  });
  // Schwebfelsen hoch über den Wänden
  D.scatter({ on: 'wall', density: 0.01, avoid: 0, max: 10, minWall: 0, fn: (d, x, y, z, r) => { d.mesh('prisma_schwebfels', x, y + 2.5 + r() * 4, z, r() * TAU, 0.7 + r() * 0.9); } });
});

// Prismafunken: bunte Funken, die träge aufsteigen, dazu gelegentlich Blütenblätter im Wind
AMBIENT_FX.sparkles = (run, p, dt) => {
  if (rnd() < dt * 22) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0.3, 6), z: p.z + rnd.range(-14, 14), vx: rnd.range(-0.15, 0.15), vy: rnd.range(0.15, 0.5), vz: rnd.range(-0.15, 0.15), life: 2.6, size: 0.075, size2: 0.01, col: hsl(rnd(), 0.8, 0.72), shape: 1, drag: 0 });
  if (rnd() < dt * 3) FX.add({ x: p.x + rnd.range(-12, 12), y: p.y + rnd.range(4, 8), z: p.z + rnd.range(-12, 12), vx: rnd.range(0.2, 0.8), vy: -0.7, vz: rnd.range(-0.3, 0.3), life: 7, size: 0.1, size2: 0.08, col: hsl(0.85 + rnd() * 0.15, 0.7, 0.8), shape: 0, add: false, a: 0.85, drag: 0, spin: rnd.range(-2, 2) });
};
