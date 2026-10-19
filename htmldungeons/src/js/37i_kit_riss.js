// Biom-Kit Splitterriss (Endlos-Modus): violette Risse, schwebende Trümmer, Kristallspitzen, Ringe, Obelisken.
// Meshes (Präfix riss_), Ausstattung per regDress('riss'), eigene Ambient-Funktion AMBIENT_FX.riss_splitter.

Object.assign(BIOMES.riss.env, { fogDen: 0.019, sunCol: [0.95, 0.65, 1.45], wind: 0.2 });
BIOMES.riss.ambient = 'riss_splitter';

// Schwebender Trümmerbrocken: Fels mit leuchtender Bruchfläche und Kristallsplittern
function rissBrocken(m, r, seed) {
  m.color('#3f3260').mat('stone'); m.rock(r, { seed, sy: 0.7, noise: 0.6 });
  m.save().t(0, -r * 0.4, 0); m.color('#2a2044'); m.cone(r * 0.7, -r * 1.1, 6, { noise: 0.4, seed: seed + 1 }); m.restore();
  m.color('#c070ff', 1.1).mat('glow'); m.save().t(r * 0.15, r * 0.35, 0).rz(-0.2); m.crystal(r * 0.18, r * 0.9, { seg: 5 }); m.restore();
  m.color('#ff7ad8', 0.8).mat('crystal'); m.save().t(-r * 0.4, r * 0.25, r * 0.2).rz(0.5); m.crystal(r * 0.1, r * 0.5, { seg: 4 }); m.restore();
  m.color('#a060ff', 1.0).mat('glow'); m.save().t(0, r * 0.1, 0); m.torus(r * 0.82, r * 0.025, 10, 4); m.restore();
  m.shadeByHeight(-r, r, 0.3);
}
regMesh('riss_splitter1', (m) => rissBrocken(m, 0.6, 3));
regMesh('riss_splitter2', (m) => rissBrocken(m, 0.9, 7));
regMesh('riss_splitter3', (m) => rissBrocken(m, 0.38, 11));

// Kristallspitze: hohe violette Spitzen mit Leuchtkern, Sockel aus Basalt
regMesh('riss_spitze', (m) => {
  m.color('#2a2044').mat('stone'); m.sphere(0.6, { seg: 8, rings: 3, sy: 0.35, noise: 0.35, seed: 4 });
  const L = [[0, 0, 0.2, 2.4, 0.04], [0.32, 0.1, 0.13, 1.4, 0.25], [-0.3, 0.14, 0.14, 1.6, -0.22], [0.1, -0.32, 0.1, 0.9, 0.3]];
  L.forEach(([x, z, r, h, tz], i) => { m.save().t(x, 0.05, z).rz(tz); m.color(i % 2 ? '#a060ff' : '#c070ff', 0.7).mat('crystal'); m.crystal(r, h, { seg: 6 }); m.color('#f0c0ff', 1.4).mat('glow'); m.save().t(0, 0.1, 0); m.cyl(r * 0.22, r * 0.04, h * 0.6, 4, { caps: false }); m.restore(); m.restore(); });
  m.shadeByHeight(0, 1.5, 0.3);
});

// Spalt im Boden: violett leuchtender Riss mit Splittern
regMesh('riss_spalt', (m) => {
  m.color('#120c20').mat('stone'); m.save().t(0, 0.01, 0); m.disc(1.0, 9); m.restore();
  const pts = [[-1.3, -0.1], [-0.7, 0.18], [-0.2, -0.12], [0.35, 0.22], [0.9, 0.0], [1.35, 0.14]];
  for (let k = 0; k < 2; k++) {
    m.color(k ? '#f0c0ff' : '#b050ff', k ? 1.8 : 1.3).mat('glow');
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], f = k ? 0.35 : 1, w0 = (0.15 - i * 0.02) * f, w1 = (0.15 - (i + 1) * 0.02) * f, y = 0.03 + k * 0.01;
      m.quadFlat([x0, y, z0 - w0], [x0, y, z0 + w0], [x1, y, z1 + w1], [x1, y, z1 - w1]);
    }
  }
  m.color('#c070ff', 1.0).mat('crystal'); for (let i = 1; i < 5; i++) { m.save().t(pts[i][0], 0.03, pts[i][1] + (i % 2 ? 0.2 : -0.2)).rz((i - 2.5) * 0.25); m.crystal(0.05, 0.22 + (i % 3) * 0.08, { seg: 4 }); m.restore(); }
});

// Gebrochene Säule mit Runenband
regMesh('riss_saeule', (m) => {
  m.color('#3a2f5a').mat('marble'); m.cyl(0.55, 0.5, 0.22, 8, { flat: true });
  m.save().t(0, 0.22, 0); m.cyl(0.36, 0.34, 1.7, 10, { rings: 4, noise: 0.06, seed: 3 }); m.restore();
  m.color('#4d3f78'); m.save().t(0, 1.9, 0); m.cyl(0.35, 0.28, 0.35, 7, { noise: 0.5, seed: 8, flat: true }); m.restore();
  m.color('#c070ff', 1.2).mat('rune'); for (let i = 0; i < 3; i++) { m.save().t(0, 0.5 + i * 0.4, 0).ry(i * 0.9); m.save().t(0, 0, 0.35); m.box(0.16, 0.08, 0.03); m.restore(); m.restore(); }
  m.color('#3a2f5a').mat('marble'); m.save().t(0.85, 0, 0.3).ry(0.4).rz(0.0); m.cyl(0.34, 0.34, 0.6, 10); m.restore();
  m.shadeByHeight(0, 2, 0.3);
});

// Schwebender Runenring mit Kern (Tor-artig, Dreh über Wind-Schimmer)
regMesh('riss_ring', (m) => {
  m.color('#4d3f78').mat('stone'); m.save().t(0, 1.3, 0).rx(Math.PI / 2); m.torus(0.9, 0.14, 14, 7); m.restore();
  m.color('#c070ff', 1.3).mat('rune'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.save().t(Math.cos(a) * 0.9, 1.3 + Math.sin(a) * 0.9, 0.15).rz(a); m.box(0.07, 0.16, 0.03); m.restore(); }
  m.color('#e8b0ff', 1.6).mat('glow'); m.save().t(0, 1.3, 0); m.sphere(0.2, { seg: 9, rings: 6 }); m.restore();
  m.color('#a060ff', 0.9).mat('glow'); m.save().t(0, 1.3, 0).rx(Math.PI / 2); m.torus(0.5, 0.02, 12, 4); m.restore();
  m.color('#2a2044').mat('stone'); m.sphere(0.45, { seg: 8, rings: 3, sy: 0.3, noise: 0.3, seed: 6 });
});

// Obelisk: dunkler Spitzpfeiler mit leuchtender Rune
regMesh('riss_obelisk', (m) => {
  m.color('#241a3a').mat('stone'); m.box(0.9, 0.3, 0.9, { bevel: 0.06 });
  m.save().t(0, 0.3, 0); m.cyl(0.4, 0.26, 2.2, 4, { flat: true }); m.restore();
  m.save().t(0, 2.5, 0); m.cone(0.26, 0.5, 4); m.restore();
  m.color('#c070ff', 1.4).mat('rune'); m.save().t(0, 1.3, 0.3); m.box(0.12, 0.7, 0.03); m.restore(); m.save().t(0, 1.5, 0.3); m.box(0.4, 0.1, 0.03); m.restore();
  m.color('#e8b0ff', 1.6).mat('glow'); m.save().t(0, 3.2, 0); m.sphere(0.12, { seg: 8, rings: 5 }); m.restore();
  m.shadeByHeight(0, 2.5, 0.3);
});

// Glutfels mit Riss (violette Lava)
regMesh('riss_glut', (m) => {
  m.color('#241a3a').mat('stone'); m.rock(0.5, { seed: 22, sy: 0.7 }); m.save().t(0.45, 0, 0.1); m.rock(0.25, { seed: 23 }); m.restore();
  m.color('#c040ff', 1.4).mat('lava'); m.save().t(0, 0.2, 0.3); m.box(0.05, 0.4, 0.04); m.restore(); m.save().t(0.1, 0.35, 0.33).rz(0.6); m.box(0.04, 0.2, 0.03); m.restore();
});

regDress('riss', (D) => {
  const lights = D.run.L && D.run.L.lights;
  D.grass({ density: 0.6, colors: ['#3a2a5a', '#4a3a78', '#5a3a98'], h: [0.1, 0.25], w: 0.05, tip: [0.8, 0.4, 1], em: 0.35, on: 'walk' });
  D.scatter({ ids: ['riss_spitze'], on: 'wallEdge', density: 0.1, scale: [0.8, 1.5], avoid: 0.8, reserve: 1, tint: 0.1 });
  D.scatter({ ids: ['riss_spitze'], on: 'wallDeep', density: 0.015, scale: [1.2, 2.0], avoid: 0 });
  D.scatter({ ids: ['riss_saeule'], on: 'wallEdge', density: 0.035, scale: [0.9, 1.2], avoid: 1, reserve: 1.2, max: 8 });
  D.scatter({ ids: ['riss_glut'], on: 'edge', density: 0.03, scale: [0.8, 1.3], avoid: 0.8, reserve: 0.6, max: 14 });
  D.scatter({ ids: ['riss_spalt'], on: 'walk', density: 0.012, scale: [0.8, 1.5], avoid: 0, minWall: 1, max: 14 });
  D.scatter({
    ids: ['riss_obelisk'], on: 'edge', density: 0.012, avoid: 3, reserve: 1.2, max: 4, scale: [0.9, 1.2], fn: (d, x, y, z, r, sc, ry) => {
      d.mesh('riss_obelisk', x, y, z, ry, sc); if (lights) lights.push([x, y + 3, z, 7, 0.9, 0.4, 1.4]);
    },
  });
  D.scatter({
    ids: ['riss_ring'], on: 'wallEdge', density: 0.012, avoid: 2.5, reserve: 1.5, max: 3, scale: [1.0, 1.3], fn: (d, x, y, z, r, sc, ry) => {
      d.mesh('riss_ring', x, y, z, ry, sc); if (lights) lights.push([x, y + 1.6, z, 6, 0.9, 0.4, 1.4]);
    },
  });
  // Schwebende Trümmer über Wänden und über Leerräumen
  D.scatter({ ids: ['riss_splitter1', 'riss_splitter2', 'riss_splitter3'], on: 'wall', density: 0.05, avoid: 0, minWall: 0, max: 26, yOff: 3.2, scale: [0.8, 1.6], tilt: 0.3 });
  D.scatter({ ids: ['riss_splitter3', 'riss_splitter1'], on: 'edge', density: 0.02, avoid: 1.5, max: 10, yOff: 2.2, scale: [0.6, 1.0], tilt: 0.25 });
});

// Rissluft: violette Funken steigen auf, Splitter treiben waagerecht, gelegentlich ein greller Blitzpunkt
AMBIENT_FX.riss_splitter = (run, p, dt) => {
  if (rnd() < dt * 20) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(0.2, 5), z: p.z + rnd.range(-14, 14), vx: rnd.range(-0.3, 0.3), vy: rnd.range(0.2, 0.8), vz: rnd.range(-0.3, 0.3), life: 2.8, size: 0.07, size2: 0.01, col: rnd() < 0.5 ? [0.75, 0.35, 1] : [1, 0.5, 0.9], shape: 1, drag: 0 });
  if (rnd() < dt * 5) FX.add({ x: p.x + rnd.range(-14, 14), y: p.y + rnd.range(1, 4), z: p.z + rnd.range(-14, 14), vx: rnd.range(0.4, 1.2), vy: rnd.range(-0.1, 0.1), vz: rnd.range(-0.4, 0.4), life: 3.5, size: 0.14, size2: 0.02, col: [0.6, 0.3, 0.95], shape: 0, drag: 0, spin: rnd.range(-3, 3) });
  if (rnd() < dt * 1.2) FX.add({ x: p.x + rnd.range(-10, 10), y: p.y + rnd.range(0.5, 3), z: p.z + rnd.range(-10, 10), life: 0.25, size: 0.4, size2: 0, col: [1, 0.85, 1], shape: 1, drag: 0 });
};
