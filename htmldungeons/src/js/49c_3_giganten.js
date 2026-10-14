// Paket enemies: Giganten als Mesh-Modelle: Steinbrecher, Eisgolem, Kristallgolem, Prismawächter und Waldschrat.
// Teilnamen wie golemDef (root torso core head armL armR fistL fistR legL legR handL handR), Animation 'cs_golem' = animGolem + Zusatzbewegung.

const CS_GM = {
  moos: { rock: '#8a8478', rock2: '#625e54', glow: '#ffb040', crack: '#ffa030', mat: 'stone', acc: '#5a7a3a', sc: 0.92, em: 0 },
  eis: { rock: '#8fb8dc', rock2: '#e4f2ff', glow: '#60e8ff', crack: '#8af4ff', mat: 'ice', acc: '#d8f4ff', sc: 0.95, em: 0.12 },
  kristall: { rock: '#30304a', rock2: '#4c4c74', glow: '#80e8ff', crack: '#60c0ff', mat: 'stone', acc: '#5aa0ff', sc: 0.95, em: 0 },
  prisma: { rock: '#6a5aa0', rock2: '#9a8ad0', glow: '#ff90f0', crack: '#ff90f0', mat: 'crystal', acc: '#80e8d8', sc: 0.95, em: 0.15 },
};

function csGemMesh(m, c1, c2, r, h, em) { // Rautenkristall (zwei Pyramiden), Mitte bei y=0
  m.color(c1, em).mat('crystal'); m.save().s(1, 1, 0.8); m.cone(r, h, 6, { flat: true }); m.save().rx(Math.PI); m.cone(r, h * 0.8, 6, { flat: true }); m.restore(); m.restore();
  m.color(c2, em * 1.4); m.save().t(0, h * 0.05, 0).s(0.5, 0.5, 0.4); m.cone(r, h * 0.9, 6, { flat: true }); m.restore();
}
function csGolemSpikes(m, S, st, n, r0, h0, seedBase) { // Zacken/Kristalle entlang einer Linie, Ursprung = Fuss des ersten
  for (let i = 0; i < n; i++) {
    const hh = h0 * (0.7 + ebH(i, seedBase, 3) * 0.7);
    m.save().t((ebH(i, seedBase, 1) - 0.5) * r0 * 2, 0, (ebH(i, seedBase, 2) - 0.5) * r0).rz((ebH(i, seedBase, 4) - 0.5) * 0.7).rx((ebH(i, seedBase, 5) - 0.5) * 0.6);
    if (st === 'eis') { m.color(S.acc, 0.35).mat('ice'); m.crystal(0.06 + ebH(i, seedBase, 6) * 0.04, hh, { seg: 5 }); }
    else if (st === 'kristall') { csCrystal(m, 0.07 + ebH(i, seedBase, 6) * 0.04, hh, '#2a3a8a', '#9ae8ff', 0.4, 1.8, i); }
    else if (st === 'prisma') { csCrystal(m, 0.07 + ebH(i, seedBase, 6) * 0.04, hh, i & 1 ? '#c060e0' : '#40c0b0', i & 1 ? '#ffc0ff' : '#c0fff0', 0.5, 1.7, i); }
    else { m.color('#6a665c').mat('stone'); m.cone(0.07, hh * 0.8, 5, { flat: true }); }
    m.restore();
  }
}

function csGolemReg(st) {
  const S = CS_GM[st], pre = 'cs_gm_' + st + '_', c1 = hexRGB(S.rock), c2 = hexRGB(S.rock2), cg = hexRGB(S.glow), ck = hexRGB(S.crack), ca = hexRGB(S.acc);
  const stoneCol = (p, v) => ebMix(c1, c2, clamp(ebBlot(p, 3.5, 7) * 1.3 - 0.15, 0, 1));
  // ---- Torso: Ursprung Hüfte, Höhe 1.2 ----
  regMesh(pre + 'torso', (m) => {
    m.color(S.rock).mat(S.mat);
    ebSurf(m, 22, 14, (u, v) => {
      const a = u * TAU, k = 0.7; let sn = Math.sin(a), cs = Math.cos(a); sn = Math.sign(sn) * Math.pow(Math.abs(sn), k); cs = Math.sign(cs) * Math.pow(Math.abs(cs), k);
      const cap = 1 - ebSS(0.93, 1, v) * 0.9;
      const rx = (0.46 + 0.2 * Math.sin(Math.PI * clamp(v * 1.05, 0, 1)) + 0.1 * v) * cap, rz = (0.33 + 0.1 * Math.sin(Math.PI * clamp(v, 0, 1))) * cap;
      return [sn * rx, v * 1.2, cs * rz];
    }, { out: () => [0, 0.6, 0], col: (u, v, p) => {
      const crack = Math.abs(ebBlot(p, 4.2, 5) - 0.5) + Math.abs(ebBlot(p, 8, 9) - 0.5) * 0.3;
      let c = stoneCol(p, v);
      if (Math.abs(Math.sin(p[1] * 10 + ebBlot(p, 3, 2) * 4)) < 0.05) c = ebMul(c, 0.55);
      if (crack < 0.035 && v > 0.05 && v < 0.95) return [ck[0], ck[1], ck[2], 1.4];
      if (st === 'moos' && Math.cos(u * TAU) > 0.3 && v > 0.7) c = ebMix(c, ca, 0.7);
      if (st === 'eis') c = ebMix(c, hexRGB('#ffffff'), ebSS(0.6, 1, ebBlot(p, 6, 3)) * 0.6);
      return [c[0], c[1], c[2], S.em];
    }, ao: (u, v) => 0.65 + 0.35 * ebSS(0, 0.4, v) });
    // Schulterfelsen
    for (const s2 of [-1, 1]) {
      m.save().t(s2 * 0.76, 1.08, 0); m.color(S.rock).mat(S.mat); m.rock(0.4, { seed: 4 + s2, sy: 0.85, noise: 0.45 });
      m.color(S.rock2); m.save().t(0, 0.1, 0).s(0.8, 0.6, 0.8); m.rock(0.3, { seed: 9 + s2, sy: 0.8 }); m.restore();
      if (st === 'moos') { m.color(S.acc).mat('moss'); m.save().t(0, 0.22, 0); ebEllip(m, 0.3, 0.09, 0.28, { seg: 8, rings: 4 }); m.restore(); m.save().t(s2 * 0.08, 0.28, 0.02); ebShroom(m, 0.1, 0.1, { cap: s2 < 0 ? '#c03a3a' : '#d8a040', spots: 3 }); m.restore(); }
      m.save().t(0, 0.18, 0); csGolemSpikes(m, S, st, st === 'moos' ? 2 : 4, 0.2, 0.34, 10 + s2); m.restore();
      m.restore();
    }
    // Rückenzacken
    m.save().t(0, 0.9, -0.34); csGolemSpikes(m, S, st, 6, 0.4, st === 'moos' ? 0.3 : 0.6, 21); m.restore();
    // Gürtelband
    m.color(S.rock2).mat(S.mat); m.save().t(0, 0.06, 0).s(1, 0.5, 0.78); m.torus(0.5, 0.07, 14, 5); m.restore();
    // Brustrahmen für den Kern
    m.color(S.rock2).mat(S.mat);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.save().t(Math.cos(a) * 0.22, 0.65 + Math.sin(a) * 0.22, 0.4).rz(a - Math.PI / 2).rx(-0.3); m.cone(0.06, 0.12, 4, { flat: true }); m.restore(); }
    if (st === 'moos') { // Ranken über der Brust
      m.color('#3f6a2a').mat('leaf').wind(0.5);
      for (let i = 0; i < 3; i++) { m.save().t(-0.4 + i * 0.35, 1.1, 0.3).rx(0.05); m.tube([[0, 0, 0], [0.04, -0.2, 0.06], [-0.02, -0.4 - i * 0.1, 0.05]], 0.012, 4); m.restore(); m.save().t(-0.4 + i * 0.35, 0.7 - i * 0.1, 0.36); m.card(0.1, 0.12, { bend: 0.2 }); m.restore(); }
      m.wind(0);
    }
    m.jitter(0.07, 3);
  });
  // ---- Kern ----
  regMesh(pre + 'core', (m) => { csGemMesh(m, S.glow, '#ffffff', 0.16, 0.26, 2.4); m.color(S.glow, 1.2).mat('glow'); m.sphere(0.2, { seg: 10, rings: 8 }); });
  // ---- Kopf: Ursprung Nacken ----
  regMesh(pre + 'head', (m) => {
    m.color(S.rock).mat(S.mat);
    m.save().t(0, 0.06, 0.02); m.box(0.62, 0.46, 0.56, { bevel: 0.09 }); m.restore();
    m.color(S.rock2); m.save().t(0, 0.4, 0.06); m.box(0.7, 0.14, 0.5, { bevel: 0.05 }); m.restore();       // Brauenwulst
    m.color(S.rock); m.save().t(0, 0.0, 0.2); m.box(0.5, 0.18, 0.36, { bevel: 0.05 }); m.restore();         // Kiefer
    m.color('#14100e').mat(-1); m.save().t(0, 0.12, 0.3); m.box(0.3, 0.05, 0.05); m.restore();             // Mundschlitz
    for (const s2 of [-1, 1]) {
      m.color(S.glow, 2.6).mat(-1); m.save().t(s2 * 0.15, 0.31, 0.33).rz(s2 * -0.2); ebEllip(m, 0.075, 0.034, 0.03, { seg: 8, rings: 4 }); m.restore();
      m.color(S.rock2).mat(S.mat); m.save().t(s2 * 0.34, 0.26, 0.0).rz(s2 * -0.3); m.rock(0.12, { seed: 3, sy: 0.9 }); m.restore();   // Ohrbrocken
    }
    m.color(S.rock2).mat(S.mat); m.save().t(0, 0.22, 0.34).rx(-0.4); m.cone(0.07, 0.14, 4, { flat: true }); m.restore(); // Nase
    if (st === 'moos') {
      m.color(S.acc).mat('moss'); m.save().t(0, 0.56, -0.02); ebEllip(m, 0.3, 0.07, 0.26, { seg: 8, rings: 4 }); m.restore();
      m.color('#6a4a2b').mat('bark'); m.save().t(0.05, 0.58, 0); m.cyl(0.025, 0.018, 0.24, 5); m.restore();
      m.color('#5aa03a').mat('leaf').wind(0.9); m.save().t(0.05, 0.84, 0); m.foliage(0.14, 7, { seed: 5, size: 0.14, wind: 0.9 }); m.restore(); m.wind(0);
    } else if (st === 'eis') {
      m.save().t(0, 0.46, -0.04); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.45; m.save().t(Math.sin(a) * 0.3, 0, Math.cos(a) * -0.05).rz(-a * 0.7); m.color('#d8f2ff', 0.4).mat('ice'); m.crystal(0.05, 0.22 + (i === 2) * 0.12, { seg: 5 }); m.restore(); } m.restore();
    } else if (st === 'kristall') {
      m.save().t(0, 0.46, -0.04); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.45; m.save().t(Math.sin(a) * 0.28, 0, 0).rz(-a * 0.8); csCrystal(m, 0.06, 0.24 + (i === 2) * 0.16, '#2a3a8a', '#9ae8ff', 0.5, 2.0, i); m.restore(); } m.restore();
    } else {
      for (const s2 of [-1, 1]) { m.save().t(s2 * 0.26, 0.4, 0).rz(-s2 * 0.6); csCrystal(m, 0.06, 0.3, '#c060e0', '#ffc0ff', 0.6, 2.0, 3); m.restore(); }
    }
    m.jitter(0.06, 5);
  });
  // ---- Arm: Ursprung Schulter, Länge 1.25 abwärts ----
  regMesh(pre + 'arm', (m) => {
    m.color(S.rock).mat(S.mat);
    m.save().t(0, -1.2, 0); m.cyl(0.21, 0.3, 1.15, 9, { noise: 0.16, rings: 4, seed: 3, flat: true }); m.restore();
    m.color(S.rock2); m.save().t(0, -0.6, 0).s(1, 0.4, 1); m.torus(0.28, 0.06, 12, 5); m.restore();                  // Ellbogenband
    m.save().t(0, -1.12, 0.0); m.rock(0.28, { seed: 11, sy: 0.7, noise: 0.4 }); m.restore();                             // Handgelenkmasse
    if (st === 'moos') { m.color(S.acc).mat('moss'); m.save().t(0, -0.25, 0.1); ebEllip(m, 0.2, 0.1, 0.14, { seg: 7, rings: 4 }); m.restore(); }
    else { m.save().t(0.1, -0.8, 0).rz(-1.2); csGolemSpikes(m, S, st, 3, 0.1, 0.3, 30); m.restore(); }
    m.jitter(0.06, 7);
  });
  // ---- Faust: Ursprung = Mitte ----
  regMesh(pre + 'fist', (m) => {
    m.color(S.rock).mat(S.mat); m.rock(0.34, { seed: 6, sy: 0.9, noise: 0.35 });
    m.color(S.rock2); for (let i = 0; i < 4; i++) { m.save().t((i - 1.5) * 0.15, -0.05, 0.28).rx(-0.2); m.rock(0.1, { seed: i + 2, sy: 0.9 }); m.restore(); }
    m.save().t(0, 0.2, 0); csGolemSpikes(m, S, st, st === 'moos' ? 1 : 3, 0.12, 0.2, 41); m.restore();
    m.jitter(0.06, 9);
  });
  // ---- Bein: Ursprung Hüfte, Länge 1.0 abwärts ----
  regMesh(pre + 'leg', (m) => {
    m.color(S.rock).mat(S.mat);
    m.save().t(0, -0.92, 0); m.cyl(0.25, 0.3, 0.9, 8, { noise: 0.15, rings: 4, seed: 5, flat: true }); m.restore();
    m.save().t(0, -0.5, 0.2); m.rock(0.2, { seed: 8, sy: 0.9, noise: 0.4 }); m.restore();               // Kniefelsen
    m.color(S.rock2); m.save().t(0, -1.0, 0.1); m.box(0.62, 0.22, 0.82, { bevel: 0.07 }); m.restore();   // Fuss
    for (let i = -1; i <= 1; i++) { m.save().t(i * 0.2, -0.95, 0.55).rx(-0.3); m.rock(0.09, { seed: i + 20, sy: 0.9 }); m.restore(); }
    if (st === 'moos') { m.color(S.acc).mat('moss'); m.save().t(0, -0.1, 0); ebEllip(m, 0.26, 0.06, 0.24, { seg: 7, rings: 3 }); m.restore(); }
    m.jitter(0.06, 13);
  });
  if (st === 'prisma') regMesh(pre + 'halo', (m) => {
    m.color('#ff90f0', 1.6).mat('glow'); m.torus(0.5, 0.03, 20, 5);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.save().t(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5).rz(0); csCrystal(m, 0.05, 0.24, i & 1 ? '#c060e0' : '#40c0b0', i & 1 ? '#ffc0ff' : '#c0fff0', 0.8, 2.2, i); m.restore(); }
  });
}
for (const st in CS_GM) csGolemReg(st);

function csGolemDef(st) {
  const S = CS_GM[st], sc = S.sc, pre = 'cs_gm_' + st + '_';
  const P = [
    { n: 'root', piv: [0, 1.0 * sc, 0] },
    { n: 'torso', p: 'root', mesh: pre + 'torso', ms: sc },
    { n: 'core', p: 'torso', piv: [0, 0.65 * sc, 0.4 * sc], mesh: pre + 'core', ms: sc },
    { n: 'head', p: 'torso', piv: [0, 1.2 * sc, 0.1 * sc], mesh: pre + 'head', ms: sc },
    { n: 'armL', p: 'torso', piv: [-0.85 * sc, 1.05 * sc, 0], mesh: pre + 'arm', ms: sc },
    { n: 'armR', p: 'torso', piv: [0.85 * sc, 1.05 * sc, 0], mesh: pre + 'arm', ms: [-sc, sc, sc] },
    { n: 'fistL', p: 'armL', piv: [0, -1.25 * sc, 0], mesh: pre + 'fist', ms: sc },
    { n: 'fistR', p: 'armR', piv: [0, -1.25 * sc, 0], mesh: pre + 'fist', ms: sc },
    { n: 'legL', p: 'root', piv: [-0.35 * sc, 0, 0], mesh: pre + 'leg', ms: sc },
    { n: 'legR', p: 'root', piv: [0.35 * sc, 0, 0], mesh: pre + 'leg', ms: sc },
    { n: 'handR', p: 'armR', piv: [0, -1.3 * sc, 0] },
    { n: 'handL', p: 'armL', piv: [0, -1.3 * sc, 0] },
  ];
  if (st === 'prisma') P.push({ n: 'halo', p: 'head', piv: [0, 1.0 * sc, 0], mesh: pre + 'halo', ms: sc });
  const def = mkDef(P); def.height = 2.8 * sc; def.kind = 'cs_golem'; def.sc = sc; def.style = st; return def;
}
ENEMY_MODELS.steinbrecher = () => csGolemDef('moos');
ENEMY_MODELS.eisgolem = () => csGolemDef('eis');
ENEMY_MODELS.kristallgolem = () => csGolemDef('kristall');
ENEMY_MODELS.prismawaechter = () => csGolemDef('prisma');

// ---------------------------------------------------------------------
// Waldschrat: knorriger Baumriese mit Gesicht im Stamm, Blätterkrone, Pilzen und Ranken
// ---------------------------------------------------------------------
const CS_WL = { bark: '#4a3324', bark2: '#6a4a30', moss: '#4a7a2e', leaf: '#2f6a3a', leaf2: '#5aa040', glow: '#c0ff60', thorn: '#8a3a5a' };
regMesh('cs_wl_torso', (m) => { // Ursprung Hüfte, Höhe 1.6 (vor Skalierung)
  const c1 = hexRGB(CS_WL.bark), c2 = hexRGB(CS_WL.bark2), cm = hexRGB(CS_WL.moss);
  m.color(CS_WL.bark).mat('bark');
  ebSurf(m, 24, 16, (u, v) => {
    const a = u * TAU, prof = 0.5 + 0.12 * Math.sin(Math.PI * clamp(v * 1.2, 0, 1)) + 0.06 * Math.pow(1 - v, 4) * 2 - 0.06 * v;
    const r = prof * (1 + 0.07 * Math.sin(a * 9 + v * 3) + 0.05 * Math.sin(a * 5 - v * 6)) * (1 - ebSS(0.94, 1, v) * 0.7);
    return [Math.cos(a) * r * 1.05, v * 1.6, Math.sin(a) * r * 0.9];
  }, { out: () => [0, 0.8, 0], col: (u, v, p) => {
    let c = ebMix(c1, c2, ebSS(0.3, 0.9, Math.abs(Math.sin(u * TAU * 9))) * 0.55 + ebBlot(p, 4, 3) * 0.3);
    const front = ebSS(0.5, 1, Math.sin(u * TAU)); // +z-Seite
    if (v > 0.55 && Math.cos(u * TAU) > 0.2 && front < 0.5) c = ebMix(c, cm, 0.7 * ebSS(0.55, 0.9, v));
    return ebMul(c, 0.6 + 0.4 * ebSS(0, 0.3, v));
  }, ao: (u, v) => 0.6 + 0.4 * ebSS(0, 0.35, v) });
  // Gesicht: dunkle Höhle, Augen, Brauenäste, Maul mit Holzzähnen
  m.color('#160e08').mat(-1); m.save().t(0, 1.08, 0.43); ebEllip(m, 0.32, 0.22, 0.12, { seg: 12, rings: 8 }); m.restore();
  m.save().t(0, 0.78, 0.45); ebEllip(m, 0.2, 0.12, 0.1, { seg: 10, rings: 6 }); m.restore();
  for (const s2 of [-1, 1]) {
    m.color(CS_WL.glow, 2.6).mat(-1); m.save().t(s2 * 0.15, 1.12, 0.53).rz(s2 * -0.25); ebEllip(m, 0.08, 0.04, 0.03, { seg: 8, rings: 4 }); m.restore();
    m.color(CS_WL.bark2).mat('bark'); m.save().t(s2 * 0.03, 1.27, 0.5).rz(-s2 * 0.5).ry(s2 * 0.2); m.tube([[0, 0, 0], [s2 * 0.12, 0.03, 0.02], [s2 * 0.26, -0.03, 0]], (t) => 0.035 * (1 - t * 0.6), 5); m.restore();
  }
  m.color('#d8c8a0').mat('wood'); for (let i = -2; i <= 2; i++) { m.save().t(i * 0.075, 0.87, 0.52).rx(Math.PI + 0.1); m.cone(0.016, 0.07 + (i & 1) * 0.03, 4); m.restore(); }
  // Astlöcher, Pilze, Moos, Wurzelfuss
  m.color('#241608').mat(-1); for (const [x, y, z] of [[-0.42, 0.4, 0.28], [0.4, 0.55, -0.3]]) { m.save().t(x, y, z).ry(Math.atan2(x, z)); ebEllip(m, 0.08, 0.1, 0.04, { seg: 8, rings: 5 }); m.restore(); }
  m.save().t(-0.5, 0.45, 0.1).ry(-1.4).rx(0.1); ebBracket(m, 0.22, { col: '#b8885a', rim: '#f0dcb0' }); m.restore();
  m.save().t(-0.46, 0.7, -0.16).ry(-2.2); ebBracket(m, 0.16, { col: '#c8a060', rim: '#f4e4b8' }); m.restore();
  m.save().t(0.4, 0.3, 0.25).ry(0.9); ebShroom(m, 0.1, 0.12, { cap: '#c03a3a', spots: 4 }); m.restore();
  m.save().t(0.47, 0.34, 0.12).ry(1.1).rz(-0.4); ebShroom(m, 0.06, 0.09, { cap: '#d8a040', spots: 3 }); m.restore();
  m.color(CS_WL.moss).mat('moss'); for (let i = 0; i < 6; i++) { const a = 3.4 + i * 0.6; m.save().t(Math.cos(a) * 0.5, 0.15 + (i % 3) * 0.3, Math.sin(a) * 0.45).ry(-a); ebEllip(m, 0.06, 0.12 + (i & 1) * 0.1, 0.1, { seg: 6, rings: 4 }); m.restore(); }
  // Wurzelkragen unten
  m.color(CS_WL.bark).mat('bark');
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; m.tube([[Math.cos(a) * 0.4, 0.25, Math.sin(a) * 0.36], [Math.cos(a) * 0.6, 0.1, Math.sin(a) * 0.55], [Math.cos(a) * 0.78, 0.0, Math.sin(a) * 0.7]], (t) => 0.09 * (1 - t * 0.7) + 0.015, 5); }
  // verderbte Dornen
  m.color(CS_WL.thorn).mat('smooth');
  for (let i = 0; i < 7; i++) { const a = 3.7 + i * 0.5; m.save().t(Math.cos(a) * 0.5, 0.9 + (i % 3) * 0.2, Math.sin(a) * 0.46).ry(-a + Math.PI / 2).rz(-Math.PI / 2 + 0.3); m.cone(0.035, 0.2, 5); m.restore(); }
  m.jitter(0.05, 3);
});
regMesh('cs_wl_crown', (m) => { // Ursprung Stammspitze
  m.color(CS_WL.bark).mat('bark');
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; m.tube([[0, -0.1, 0], [Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4], [Math.cos(a) * 0.8, 0.5 + (i & 1) * 0.2, Math.sin(a) * 0.8]], (t) => 0.13 * (1 - t * 0.6) + 0.02, 6); }
  m.mat('leaf').wind(0.85);
  const cl = [[0, 0.85, 0, 0.8], [0.75, 0.5, 0.6, 0.6], [-0.7, 0.45, 0.45, 0.65], [0.1, 0.4, -0.8, 0.6], [-0.65, 0.5, -0.6, 0.55], [0.3, 1.3, 0.1, 0.55], [-0.3, 1.2, -0.2, 0.5]];
  cl.forEach((q, i) => { m.color(i & 1 ? CS_WL.leaf : '#3f7a3a'); m.save().t(q[0], q[1], q[2]); m.foliage(q[3], 34, { seed: i + 3, size: 0.3, sy: 0.9, wind: 0.9 }); m.restore(); m.color(CS_WL.leaf2); m.save().t(q[0], q[1] + 0.1, q[2]); m.foliage(q[3] * 0.7, 14, { seed: i + 13, size: 0.26, sy: 0.9, wind: 0.9 }); m.restore(); });
  // leuchtende Waldbeeren
  m.wind(0.2).color('#d8ff70', 1.6).mat(-1);
  for (let i = 0; i < 8; i++) { const a = i * 2.1, r2 = 0.5 + (i % 3) * 0.35; m.save().t(Math.cos(a) * r2, 0.5 + (i % 4) * 0.2, Math.sin(a) * r2); m.sphere(0.05, { seg: 6, rings: 4 }); m.restore(); }
  m.wind(0);
});
regMesh('cs_wl_arm', (m) => { // Ast-Arm: Ursprung Schulter, Länge 1.5 abwärts, Klaue am Ende
  m.color(CS_WL.bark).mat('bark');
  m.save().t(0, 0, 0); m.sphere(0.24, { seg: 9, rings: 6, noise: 0.15, seed: 3 }); m.restore();
  m.tube([[0, 0, 0], [-0.05, -0.45, 0.06], [0.03, -0.95, 0.1], [0, -1.4, 0.16]], (t) => 0.2 - t * 0.06, 8, { noise: 0.1 });
  m.color(CS_WL.bark2); m.save().t(0.04, -0.6, 0.04); m.sphere(0.2, { seg: 8, rings: 5, noise: 0.35, seed: 9 }); m.restore();
  // Fingeräste
  m.color('#3a2818');
  for (let i = -1; i <= 1; i++) m.tube([[0, -1.38, 0.15], [i * 0.1, -1.55, 0.3], [i * 0.17, -1.62, 0.5]], (t) => 0.05 * (1 - t * 0.85) + 0.006, 5);
  m.color(CS_WL.thorn).mat('smooth'); for (let i = -1; i <= 1; i++) { m.save().t(i * 0.17, -1.62, 0.5).rx(Math.PI / 2 + 0.2); m.cone(0.016, 0.1, 4); m.restore(); }
  // Seitentriebe mit Blättern
  m.color('#4a3324').mat('bark');
  for (let i = 0; i < 3; i++) { const y = -0.35 - i * 0.3, s2 = i & 1 ? 1 : -1; m.save().t(0, y, 0.05); m.tube([[0, 0, 0], [s2 * 0.2, -0.05, 0.02], [s2 * 0.36, 0.08, 0]], (t) => 0.03 * (1 - t * 0.7), 4); m.restore(); m.save().t(s2 * 0.36, y + 0.08, 0.05).mat('leaf').wind(0.9).color(CS_WL.leaf); m.foliage(0.14, 6, { seed: i + 2, size: 0.15, wind: 0.9 }); m.restore(); }
  m.wind(0);
  m.color(CS_WL.thorn).mat('smooth'); for (let i = 0; i < 4; i++) { m.save().t(0.1 * (i & 1 ? 1 : -1), -0.5 - i * 0.2, -0.12).rx(-Math.PI / 2 - 0.2).rz(i & 1 ? -0.5 : 0.5); m.cone(0.03, 0.15, 4); m.restore(); }
});
regMesh('cs_wl_leg', (m) => { // Wurzelbein: Ursprung Hüfte, 1.1 abwärts
  m.color(CS_WL.bark).mat('bark');
  m.tube([[0, 0, 0], [0.04, -0.4, 0.03], [-0.03, -0.8, 0.0], [0, -1.05, 0.05]], (t) => 0.26 - t * 0.07, 8);
  m.color(CS_WL.bark2); m.save().t(0.02, -0.45, 0.2); m.sphere(0.16, { seg: 7, rings: 5, noise: 0.35, seed: 4 }); m.restore();
  m.color('#3a2818');
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.5; m.tube([[0, -0.95, 0.03], [Math.cos(a) * 0.3, -1.05, Math.sin(a) * 0.3 + 0.05], [Math.cos(a) * 0.55, -1.09, Math.sin(a) * 0.55 + 0.05]], (t) => 0.09 * (1 - t * 0.75) + 0.012, 5); }
  m.color(CS_WL.moss).mat('moss'); m.save().t(0, -0.1, 0); ebEllip(m, 0.26, 0.06, 0.24, { seg: 7, rings: 3 }); m.restore();
});
regMesh('cs_wl_vines', (m) => { // hängende Ranken am Kronenansatz
  m.mat('leaf').wind(0.8).color('#3f6a2a');
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, L = 0.6 + (i % 3) * 0.3; m.save().t(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5).ry(-a); m.tube([[0, 0, 0], [0.03, -L * 0.5, 0.05], [0, -L, 0.02]], 0.014, 4); m.card(0.1, 0.14, { bend: 0.1 }); m.save().t(0.02, -L * 0.5, 0.05); m.card(0.1, 0.14, { bend: 0.1 }); m.restore(); m.restore(); }
  m.wind(0);
});
function csWaldschratDef() {
  const sc = 0.75;
  const P = [
    { n: 'root', piv: [0, 1.1 * sc, 0] },
    { n: 'torso', p: 'root', mesh: 'cs_wl_torso', ms: sc },
    { n: 'crown', p: 'torso', piv: [0, 1.6 * sc, 0], mesh: 'cs_wl_crown', ms: sc },
    { n: 'vines', p: 'torso', piv: [0, 1.55 * sc, 0], mesh: 'cs_wl_vines', ms: sc },
    { n: 'head', p: 'torso', piv: [0, 1.2 * sc, 0.4 * sc] },
    { n: 'armL', p: 'torso', piv: [-0.75 * sc, 1.4 * sc, 0], mesh: 'cs_wl_arm', ms: sc },
    { n: 'armR', p: 'torso', piv: [0.75 * sc, 1.4 * sc, 0], mesh: 'cs_wl_arm', ms: [-sc, sc, sc] },
    { n: 'legL', p: 'root', piv: [-0.35 * sc, 0, 0], mesh: 'cs_wl_leg', ms: sc },
    { n: 'legR', p: 'root', piv: [0.35 * sc, 0, 0], mesh: 'cs_wl_leg', ms: [-sc, sc, sc] },
    { n: 'handR', p: 'armR', piv: [0, -1.6 * sc, 0] },
    { n: 'handL', p: 'armL', piv: [0, -1.6 * sc, 0] },
  ];
  const def = mkDef(P); def.height = 3.0 * sc; def.kind = 'cs_golem'; def.sc = sc; def.style = 'baum'; return def;
}
ENEMY_MODELS.waldschrat = csWaldschratDef;

ANIMS.cs_golem = (rig, s) => {
  animGolem(rig, s);
  const d = rig.def, st = ebSt(rig, s), t = (s.t || 0) + st.seed, dead = s.dead || 0, A = ebAtk(rig, s);
  const charge = A ? A.wind : 0;
  // Kern pulsiert, beim Ausholen heller
  setScl(rig, 'core', 1 + Math.sin(t * 2.4) * 0.1 + charge * 0.35 + (s.hurt || 0) * 0.3);
  if (d.style === 'prisma') {
    setRot(rig, 'halo', Math.sin(t * 1.3) * 0.12, t * 1.1, Math.cos(t * 0.9) * 0.12); setPos(rig, 'halo', 0, Math.sin(t * 1.7) * 0.06, 0);
  }
  if (d.style === 'baum') {
    const w = s.walk || 0;
    setRot(rig, 'crown', Math.sin(t * 0.9) * 0.04 + 0.05 * w, Math.sin(t * 0.6) * 0.05, Math.sin(t * 1.1) * 0.04);
    setRot(rig, 'vines', Math.sin(t * 1.3) * 0.05, 0, Math.sin(t * 1.7) * 0.05);
    if (ebFxOk(rig) && !dead && ebEvery(st, 'lf', 1.6) > 0) { const p = ebWorld(rig, 'crown', rnd.range(-0.8, 0.8), 0.6, rnd.range(-0.8, 0.8)); if (p) FX.add({ x: p[0], y: p[1], z: p[2], vx: rnd.range(-0.3, 0.3), vy: -rnd.range(0.4, 0.9), vz: rnd.range(-0.3, 0.3), life: 1.6, size: 0.07, size2: 0.05, col: [0.45, 0.75, 0.25], add: false, a: 0.9, grav: 0.2 }); }
  } else if (ebFxOk(rig) && !dead) {
    const rate = d.style === 'prisma' ? 5 : d.style === 'moos' ? 0.8 : 2.5;
    if (ebEvery(st, 'sp', rate) > 0) {
      const col = d.style === 'eis' ? [0.7, 0.92, 1] : d.style === 'kristall' ? [0.5, 0.85, 1] : d.style === 'prisma' ? (rnd() < 0.5 ? [1, 0.6, 0.95] : [0.5, 1, 0.9]) : [1, 0.65, 0.25];
      const p = ebWorld(rig, 'torso', rnd.range(-0.5, 0.5), rnd.range(0.2, 1.4), rnd.range(-0.3, 0.3)); if (p) FX.add({ x: p[0], y: p[1], z: p[2], vy: rnd.range(0.2, 0.7), life: rnd.range(0.6, 1.2), size: 0.06, size2: 0, col, add: true });
    }
    const p = ebWorld(rig, 'core', 0, 0, 0.2); if (p && d.style !== 'moos') ebLight(rig, p[0], p[1], p[2], 3.5, 0.5, 0.8, 1.0);
  }
};
