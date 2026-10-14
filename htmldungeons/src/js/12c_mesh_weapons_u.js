// Waffenmodelle, Teil U: Sondermodelle einzigartiger Waffen (WPN.uniques[id] = (m, P, A) => void).
// Alle anderen einzigartigen Waffen nutzen die Hash-Regel: Variante der Art + Thema-Schmuck (wpnOrnament).

// Sonnenklinge: Flammenklinge mit Sonnenscheibe als Parierstange
WPN.uniques.sonnenklinge = (m, P, A) => {
  m.emissive(0);
  const gold = P.metal, E = { col: P.metal, edge: wcLift(P.metal, 0.5), spine: P.dark };
  wGrip(m, -0.2, 0.12, 0.03, P.wrap, 'leather', 6);
  wmBall(m, [0, 0, -0.23], 0.05, P.acc, 'gold', { em: 0.5 });
  wmRing(m, -0.2, 0.034, 0.01, P.acc, 'gold', 8, 0.3);
  // Sonnenscheibe
  m.save().t(0, 0, 0.15); m.save().color(P.acc).mat('gold').emissive(0.35); m.rx(Math.PI / 2); m.torus(0.1, 0.02, 16, 5); m.restore();
  m.save().color(wcLift(P.glow, 0.2)).mat('glow').emissive(1.3); m.rx(Math.PI / 2); m.sphere(0.075, { seg: 10, rings: 6 }); m.restore();
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, long = i % 2 === 0; wSpike(m, [Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11], [Math.cos(a), 0, Math.sin(a)], long ? 0.17 : 0.1, long ? 0.02 : 0.014, P.acc, { mat: 'gold', em: 0.5, seg: 4 }); }
  m.restore();
  // Flammenklinge: geschwungene Breite
  m.mat('metal');
  wBlade(m, Object.assign({ z0: 0.2, len: 0.98, w: (t) => (0.1 + 0.035 * Math.sin(t * 17)) * (1 - 0.35 * t) * wmTip(t, 0.88), th: () => 0.036, sec: 'fuller', fuller: [0.04, 0.8], n: 16, em: 0.55, edgeEm: 0.9, gCol: P.glow, gEm: 1.5 }, E));
  for (let i = 0; i < 5; i++) { const z = 0.45 + i * 0.14; wFlame(m, [0.0, 0.02, z], [0.15 * (i % 2 ? 1 : -1), 1, 0.25], 0.12, 0.022, [1, 0.5, 0.12], [1, 0.9, 0.5], { seg: 5, em: 1.8 }); }
  wGem(m, [0, 0.03, 0.15], 0.03, 0.03, [1, 0.8, 0.3], 1.8, { axis: 'y' });
  A.focus = { p: [0, 0, 0.6], dir: [0, 0, 1], r: 0.12 };
};

// Schwarzstern: Stab mit schwebendem schwarzem Stern und kreisenden Ringen
WPN.uniques.schwarzstern = (m, P, A) => {
  m.emissive(0);
  wmBall(m, [0, 0, -0.3], 0.035, P.dark, 'metal');
  wTube(m, [[0, 0, -0.3], [0.01, 0, 0.6], [0, 0, 1.15]], 0.026, 7, P.wood, 'wood', {});
  wGrip(m, 0.1, 0.5, 0.032, P.wrap, 'leather', 6);
  wmRing(m, 0.7, 0.036, 0.012, P.acc, 'metal', 10, 0.3);
  wmLathe(m, 1.1, [[0.03, 0], [0.06, 0.04], [0.05, 0.1], [0.02, 0.14]], P.metal, 'metal', 8);
  // Klauen halten den Kern
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; wTube(m, [[Math.cos(a) * 0.05, Math.sin(a) * 0.05, 1.22], [Math.cos(a) * 0.11, Math.sin(a) * 0.11, 1.36], [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 1.52]], (t) => 0.014 * (1 - 0.7 * t), 5, P.metal, 'metal', {}); }
  const c = [0, 0, 1.38];
  wmBall(m, c, 0.085, [0.05, 0.03, 0.09], 'glow', { em: 0.4 });
  for (let i = 0; i < 3; i++) { m.save().t(c[0], c[1], c[2]).rz(i * 1.05).rx(0.9 + i * 0.45).color(P.glow).mat('glow').emissive(P.glowEm + 0.3); m.torus(0.15 + i * 0.03, 0.007, 20, 4); m.restore(); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; wSpike(m, V3.add(c, [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1]), [Math.cos(a), 0, Math.sin(a)], 0.09, 0.016, P.acc, { mat: 'glow', em: 1.5, seg: 4 }); }
  wGem(m, [0, 0.0, 1.38], 0.05, 0.05, P.glow, 2.0, { axis: 'y' }); wGem(m, [0, 0.0, 1.38], 0.05, 0.05, P.glow, 2.0, { axis: '-y' });
  A.focus = { p: c, dir: [0, 0, 1], r: 0.1 };
  A.wrap = { z0: 0.1, z1: 0.5, r: 0.03 };
};

// Mondwisper: Elfen-Langbogen aus hellem Holz mit Mondsichel-Griff und leuchtender Sehne
WPN.uniques.mondwisper = (m, P, A) => {
  m.emissive(0);
  const H = 0.9, depth = 0.22;
  for (const sg of [1, -1]) {
    const pts = wmLimbPts(sg, H, depth, 0.12, 0.06);
    wTube(m, pts, (t) => 0.03 * (1 - 0.6 * t) + 0.006, 6, P.wood, 'wood', {});
    wTube(m, pts.map((p) => [p[0], p[1] + sg * 0.0, p[2] + 0.012]), (t) => 0.008 * (1 - t * 0.7) + 0.002, 4, P.glow, 'glow', { em: 1.2 });
    wLeaf(m, pts[8], [0, sg * 0.5, 0.8], 0.14, [0.7, 0.88, 1], 0.5);
    wLeaf(m, pts[5], [0.3, sg * 0.4, 0.9], 0.1, [0.6, 0.8, 0.98], 0.5);
    const tip = pts[12]; wmBall(m, [tip[0], tip[1] + sg * 0.015, tip[2]], 0.022, P.acc, 'gold', { em: 0.6 });
  }
  m.save().t(0, -0.1, 0.06).color(P.wrap).mat('leather'); m.cyl(0.034, 0.034, 0.2, 7, {}); m.restore();
  // Mondsichel am Griff
  const inner = [], outer = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, a = -1.2 + 2.4 * t; inner.push([0.0, 0.0]); inner[i] = [Math.sin(a) * 0.17, 0.06 + Math.cos(a) * 0.17]; outer[i] = [Math.sin(a) * 0.12, 0.06 + Math.cos(a) * 0.12 + 0.0]; }
  m.save().rx(-Math.PI / 2).rz(Math.PI / 2).color(P.acc).mat('gold').emissive(0.5);
  wCrescent(m, inner.map((p) => [p[0], p[1] - 0.06]), outer.map((p) => [p[0], p[1] - 0.06]), { th: 0.03, edge: 0.01, f: 0.5, col: P.acc, spine: P.acc, edgeCol: wcLift(P.acc, 0.3), em: 0.5 });
  m.restore();
  wGem(m, [0, 0, 0.1], 0.03, 0.03, P.glow, 1.8, { axis: 'z' });
  const tipZ = wmLimbPts(1, H, depth, 0.12, 0.06)[12][2];
  wTube(m, [[0, H, tipZ], [0, 0, tipZ - 0.005], [0, -H, tipZ]], 0.0045, 3, P.glow, 'glow', { em: 1.6 });
  A.focus = { p: [0, 0, 0.08], dir: [0, 0, 1], r: 0.2 };
};
