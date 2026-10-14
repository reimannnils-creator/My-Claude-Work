// Boss 8 (Endboss): Morvaine, die Splitterkönigin – Herrin der Aschenzitadelle. Hohe, bleiche Gestalt im nachtschwarzen Gewand mit
// glühenden Magenta-Nähten, Panzerkorsett mit Splitterherz, Schulterkristallen, langem weißem Haar, schwebender Splitterkrone und Zepter.
// Vier Phasen: 70 % Splitterflügel wachsen, 40 % Krone glüht + Heiligenschein-Ring, 15 % Splitterwirbel, Augen weißglühend, Königin schwebt hoch.

{
  const DARK = '#241438', VIOL = '#4e2a82', PINK = '#ff56c4', MAG = '#c01e84', SKIN = '#ecdcf2', HAIR = '#f6eeff', SILV = '#bdb4d8', WHITE = '#fff0fa';

  const blade = (m, w, len, d) => m.extrude([[0, 0], [w * 0.5, len * 0.12], [w * 0.42, len * 0.7], [0, len], [-w * 0.34, len * 0.66], [-w * 0.5, len * 0.1]], d);

  regMesh('b8m_kleid', (m) => {
    m.color(DARK).mat('robe');
    BS2.flute(m, [[0.34, 0.1], [0.44, -0.2], [0.6, -0.7], [0.8, -1.3], [1.02, -1.85], [1.2, -2.1], [1.28, -2.18]], 20, 8, 0.09, 4, '#2a1840', '#4a1a60');
    // leuchtende Nähte
    m.color(PINK, 1.3).mat('glow');
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2, pts = []; for (let j = 0; j <= 6; j++) { const y = -0.1 - j * 0.33, r = 0.5 + j * 0.1; pts.push([Math.cos(a) * r, y, Math.sin(a) * r]); } BS1.gtube(m, pts, 0.016, 4, { caps: false }); }
    m.emissive(0);
    // Splittersaum
    for (let k = 0; k < 22; k++) { const a = k / 22 * TAU, r = 1.22; m.color(k % 3 ? MAG : '#e060d0', 0.5).mat('crystal'); BS2.shard(m, [Math.cos(a) * r, -2.1, Math.sin(a) * r], [Math.cos(a) * 0.3, -0.7, Math.sin(a) * 0.3], 0.3 + hash3(k, 3, 1) * 0.35, 0.07, 4); }
    m.emissive(0);
    m.jitter(0.05, 4).shadeByHeight(-2.2, 0.2, 0.3);
  });
  regMesh('b8m_schleppe', (m) => {
    m.color(DARK).mat('cloth').wind(0.8);
    BS2.cloth(m, 8, 7, (r, i) => { const x = (i - 3) * (0.12 + r * 0.06); return [x, -0.2 - r * 0.28, -0.5 - r * 0.22 - Math.abs(x) * 0.2 + Math.sin(r + i) * 0.05]; }, { col2: '#6a1a70', grad: true, wind0: 0.2, wind1: 1 });
    m.wind(0);
  });
  regMesh('b8m_mieder', (m) => {
    m.color(DARK).mat('plate'); m.save().t(0, 0.55, 0); BS1.blob(m, 0.46, 0.6, 0.34, { noise: 0.04, seed: 6, seg: 14, rings: 10, fn: (x, y, z) => 1 - Math.max(0, -y) * 0.25 + Math.max(0, y) * 0.12 }); m.restore();
    // Panzerplatten mit Magentakante
    m.color('#3a1f5a').mat('plate'); for (let k = 0; k < 3; k++) { m.save().t(0, 0.28 + k * 0.28, 0.3 - k * 0.02).rx(-0.15); m.box(0.6 - k * 0.08, 0.2, 0.1, { bevel: 0.04 }); m.restore(); }
    m.color(PINK, 1.2).mat('glow'); for (let k = 0; k < 3; k++) { m.save().t(0, 0.37 + k * 0.28, 0.34 - k * 0.02); m.box(0.5 - k * 0.07, 0.018, 0.02); m.restore(); } m.emissive(0);
    // Gürtel + Schmuckschließe
    m.color(SILV).mat('metal'); m.save().t(0, 0.05, 0); m.cyl(0.36, 0.4, 0.14, 14, { caps: false }); m.restore(); m.save().t(0, 0.07, 0.38); m.box(0.16, 0.2, 0.06, { bevel: 0.03 }); m.restore();
    // Halskragen aus Splittern
    for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.4; m.color(k % 2 ? MAG : '#7a3ab0', 0.4).mat('crystal'); BS2.shard(m, [Math.sin(a) * 0.3, 1.05, -Math.cos(a) * 0.12 - 0.12], [Math.sin(a) * 0.9, 1, -0.5], 0.55 + Math.cos(a * 1.3) * 0.35, 0.06, 4); }
    m.emissive(0);
    m.jitter(0.05, 6).shadeByHeight(0, 1.2, 0.3);
  });
  regMesh('b8m_kern', (m) => { m.color(PINK, 2.0).mat('glow'); m.save().t(0, 0, 0); m.sphere(0.16, { seg: 8, rings: 6, sy: 1.4, flat: true }); m.restore(); m.color(WHITE, 2.4); m.sphere(0.07, { seg: 6, rings: 4 }); m.color(SILV).mat('metal'); m.save().rx(Math.PI / 2); m.torus(0.2, 0.025, 12, 5); m.restore(); m.emissive(0); });
  regMesh('b8m_kopf', (m) => {
    m.color(SKIN).mat('skin');
    m.save().t(0, 0.26, 0.02); BS1.blob(m, 0.24, 0.3, 0.25, { noise: 0.02, seed: 9, seg: 14, rings: 10, fn: (x, y, z) => 1 - Math.max(0, -y) * 0.28 }); m.restore();
    m.save().t(0, 0.02, 0.1).rx(0.2); BS1.blob(m, 0.09, 0.13, 0.08, { seg: 8, rings: 5 }); m.restore(); // Kinn
    BS1.gtube(m, [[0, 0.05, -0.02], [0, -0.15, -0.02], [0, -0.3, -0.04]], 0.1, 8, { caps: false });
    m.color('#1a0c28').mat('smooth'); for (const sx of [-1, 1]) { m.save().t(sx * 0.1, 0.32, 0.2).rz(sx * -0.2); BS1.blob(m, 0.065, 0.035, 0.03, { seg: 8, rings: 5 }); m.restore(); m.save().t(sx * 0.1, 0.38, 0.21).rz(sx * -0.25); m.box(0.12, 0.018, 0.03); m.restore(); }
    m.color(PINK, 2.6).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 0.1, 0.32, 0.225).rz(sx * -0.2); BS1.blob(m, 0.05, 0.022, 0.02, { seg: 8, rings: 5 }); m.restore(); } m.emissive(0);
    m.color('#5a1a50').mat('smooth'); m.save().t(0, 0.09, 0.24); m.box(0.09, 0.02, 0.03); m.restore();
    m.color(SKIN); for (const sx of [-1, 1]) { m.save().t(sx * 0.25, 0.3, 0).rz(sx * -1.25); m.cone(0.045, 0.22, 4); m.restore(); }
    m.color('#3a2a52').mat('plate'); m.save().t(0, 0.26, 0.0); m.rx(0.0); m.cyl(0.0001, 0.0001, 0.001, 3); m.restore();
    m.jitter(0.03, 9);
  });
  regMesh('b8m_haar', (m) => {
    m.color(HAIR).mat('hair').wind(0.7);
    m.save().t(0, 0.34, -0.02); BS1.blob(m, 0.27, 0.27, 0.27, { noise: 0.08, seed: 3, seg: 12, rings: 8, hemi: true }); m.restore();
    for (let k = 0; k < 11; k++) { const x = (k - 5) * 0.055; BS2.cloth(m, 10, 3, (r, i) => [x * (1 + r * 0.12) + (i - 1) * 0.035 + Math.sin(r * 0.9 + k) * 0.05, 0.4 - r * 0.28, -0.25 - r * 0.07 - Math.abs(k - 5) * 0.015], { col2: '#d8c0f0', grad: true, wind0: 0.1, wind1: 1 }); }
    m.wind(0);
    m.color(MAG, 0.5).mat('crystal'); for (let k = 0; k < 3; k++) BS2.shard(m, [(k - 1) * 0.1, 0.2 - k * 0.5, -0.28], [0, -1, -0.15], 0.28, 0.035, 4); m.emissive(0);
  });
  regMesh('b8m_krone', (m) => {
    m.color(SILV).mat('metal'); m.save().t(0, 0, 0); m.cyl(0.3, 0.3, 0.06, 14, { caps: false }); m.restore();
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, h = 0.55 + hash3(k, 5, 1) * 0.5 + (Math.sin(a) < -0.6 ? 0.35 : 0); m.color(k % 2 ? PINK : MAG, 0.7).mat('crystal'); BS2.shard(m, [Math.cos(a) * 0.28, 0.02, Math.sin(a) * 0.28], [Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2 - 0.08], h, 0.06 + (k % 3) * 0.015, 5); }
    m.color(WHITE, 1.8).mat('glow'); m.save().t(0, 0.1, 0.32); BS2.shard(m, [0, 0, 0], [0, 1, 0.1], 0.55, 0.07, 5); m.restore(); m.emissive(0);
  });
  regMesh('b8m_schulter', (m) => {
    m.color(DARK).mat('plate'); m.save().t(0, 0.05, 0); BS1.blob(m, 0.3, 0.2, 0.3, { seg: 10, rings: 6 }); m.restore();
    for (let k = 0; k < 5; k++) { const a = (k - 2) * 0.38; m.color(k % 2 ? PINK : '#a040e0', 0.6).mat('crystal'); BS2.shard(m, [0.1 + Math.sin(a) * 0.12, 0.15, Math.cos(a) * 0.1 - 0.05], [0.5 + Math.abs(a) * 0.3, 1.2 - Math.abs(a) * 0.5, a * 0.9], 0.6 + (k === 2 ? 0.55 : 0) - Math.abs(a) * 0.2, 0.09, 5); }
    m.emissive(0);
  });
  regMesh('b8m_arm', (m) => {
    m.color(DARK).mat('cloth'); BS1.gtube(m, BS1.path([0, 0.08, 0], [0, -0.78, 0.03], 5, { wob: 0.02, seed: 4 }), (t) => 0.13 + t * 0.03, 8, { noise: 0.05 });
    m.color(PINK, 0.6).mat('glow'); m.save().t(0, -0.2, 0); m.cyl(0.14, 0.14, 0.02, 9, { caps: false }); m.restore(); m.emissive(0);
  });
  regMesh('b8m_unterarm', (m) => {
    // Handschuh-Stulpe mit Splitterspitzen
    m.color(DARK).mat('cloth'); BS1.gtube(m, [[0, 0.05, 0], [0, -0.4, 0.02], [0, -0.82, 0.03]], (t) => 0.09 + t * 0.045, 8, { noise: 0.04 });
    m.color(SILV).mat('metal'); m.save().t(0, -0.45, 0); m.cyl(0.12, 0.15, 0.4, 8, { caps: false }); m.restore();
    m.color(PINK, 0.8).mat('crystal'); for (let k = 0; k < 3; k++) BS2.shard(m, [0, -0.3 - k * 0.12, -0.12], [0, 0.4, -1], 0.3 - k * 0.05, 0.04, 4); m.emissive(0);
  });
  regMesh('b8m_hand', (m) => {
    m.color(SKIN).mat('skin'); m.save().t(0, -0.06, 0.02); BS1.blob(m, 0.07, 0.09, 0.05, { seg: 7, rings: 5 }); m.restore();
    m.color(MAG).mat('crystal'); for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.04; BS1.claw(m, [x, -0.12, 0.03], [x * 0.4, -1, 0.5], 0.3, 0.014, 0.3, 5, [0, 0, 1], { col0: SKIN, col1: PINK, colAt: 0.4 }); }
  });
  regMesh('b8m_zepter', (m) => {
    m.color('#1a1028').mat('metal'); BS1.gtube(m, [[0, -1.3, 0], [0, 0.4, 0], [0, 1.9, 0]], 0.045, 7, { noise: 0.05 });
    m.color(SILV).mat('metal'); for (const y of [-0.3, 0.9]) { m.save().t(0, y, 0); m.cyl(0.07, 0.07, 0.08, 8); m.restore(); }
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; m.color(MAG, 0.5).mat('crystal'); BS2.shard(m, [Math.cos(a) * 0.06, 1.9, Math.sin(a) * 0.06], [Math.cos(a) * 0.8, 1, Math.sin(a) * 0.8], 0.55, 0.06, 5); }
    m.color(PINK, 2).mat('glow'); BS2.shard(m, [0, 1.85, 0], [0.05, 1, 0], 1.0, 0.12, 6); m.color(WHITE, 2.4); BS2.shard(m, [0, 1.95, 0], [0.05, 1, 0], 0.6, 0.06, 6); m.emissive(0);
  });
  regMesh('b8m_fluegel', (m) => { // Splitterflügel: Fächer aus flachen Klingen
    for (let k = 0; k < 8; k++) {
      const a = 0.25 + k * 0.3, L = 2.5 + (k === 2 || k === 3 ? 0.9 : 0) - k * 0.1;
      m.color(k % 3 === 0 ? PINK : k % 3 === 1 ? '#a040e0' : MAG, 0.12).mat('crystal');
      m.save().t(0.1 + k * 0.03, 0.1 - k * 0.1, -0.1 - k * 0.02).rz(-a * 0.2).ry(0); m.rx(0); m.save().rz(-1.2 + a * 1.0).ry(-0.35 - k * 0.04); blade(m, 0.4 - k * 0.02, L, 0.06); m.restore(); m.restore();
    }
    m.emissive(0);
  });
  const orbShard = (seed, h) => (m) => { m.color(PINK, 1.0).mat('crystal'); m.save().t(0, -h * 0.5, 0); m.cyl(0.001, h * 0.2, h * 0.5, 5, { caps: false, flat: true }); m.t(0, h * 0.5, 0); m.cyl(h * 0.2, 0.001, h * 0.5, 5, { caps: false, flat: true }); m.restore(); m.color(WHITE, 2).mat('glow'); m.sphere(h * 0.07, { seg: 5, rings: 3 }); m.emissive(0); m.jitter(0.1, seed); };
  regMesh('b8m_spl1', orbShard(3, 0.9)); regMesh('b8m_spl2', orbShard(5, 0.65)); regMesh('b8m_spl3', orbShard(8, 0.45));
  regMesh('b8m_ring', (m) => { // Heiligenschein aus Splittern, hinter dem Kopf
    for (let k = 0; k < 20; k++) { const a = k / 20 * TAU, h = 0.7 + (k % 2) * 0.35; m.color(k % 2 ? PINK : '#c070f0', 0.3).mat('crystal'); BS2.shard(m, [Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0], [Math.cos(a), Math.sin(a), 0], h, 0.07, 4); }
    m.color(PINK, 1).mat('glow'); m.torus(1.0, 0.02, 24, 4); m.emissive(0);
  });
  regMesh('b8m_aura', (m) => { // Phase 4: Wirbel aus langen Splittern
    for (let k = 0; k < 18; k++) { const a = k / 18 * TAU, y = Math.sin(k * 1.7) * 0.9; m.color(k % 3 ? PINK : WHITE, 0.9).mat('crystal'); BS2.shard(m, [Math.cos(a) * 1.5, y, Math.sin(a) * 1.5], [-Math.sin(a) * 0.7, 0.35 * (k % 2 ? 1 : -1), Math.cos(a) * 0.7], 0.9 + (k % 3) * 0.3, 0.07, 4); }
    m.emissive(0);
  });

  function queenDef() {
    const P = [
      { n: 'root', piv: [0, 0, 0] },
      { n: 'hov', p: 'root', piv: [0, 2.3, 0] },
      { n: 'gown', p: 'hov', mesh: 'b8m_kleid' },
      { n: 'train', p: 'hov', mesh: 'b8m_schleppe' },
      { n: 'torso', p: 'hov', piv: [0, 0.05, 0], mesh: 'b8m_mieder' },
      { n: 'core', p: 'torso', piv: [0, 0.78, 0.36], mesh: 'b8m_kern' },
      { n: 'head', p: 'torso', piv: [0, 1.32, 0.0], mesh: 'b8m_kopf' },
      { n: 'hair', p: 'head', piv: [0, 0.15, 0], mesh: 'b8m_haar' },
      { n: 'crown', p: 'head', piv: [0, 0.62, 0], mesh: 'b8m_krone' },
      { n: 'halo', p: 'torso', piv: [0, 1.7, -0.7], mesh: 'b8m_ring' },
      { n: 'wingL', p: 'torso', piv: [-0.2, 1.0, -0.3], mesh: 'b8m_fluegel', ms: [-1, 1, 1] },
      { n: 'wingR', p: 'torso', piv: [0.2, 1.0, -0.3], mesh: 'b8m_fluegel' },
      { n: 'aura', p: 'torso', piv: [0, 0.6, 0], mesh: 'b8m_aura' },
    ];
    for (const sx of [-1, 1]) {
      const S = sx < 0 ? 'L' : 'R', ms = sx < 0 ? [-1, 1, 1] : undefined;
      P.push({ n: 'pad' + S, p: 'torso', piv: [sx * 0.55, 1.15, 0], mesh: 'b8m_schulter', ms });
      P.push({ n: 'arm' + S, p: 'torso', piv: [sx * 0.52, 1.1, 0], mesh: 'b8m_arm', ms });
      P.push({ n: 'fore' + S, p: 'arm' + S, piv: [0, -0.78, 0.03], mesh: 'b8m_unterarm', ms });
      P.push({ n: 'hand' + S, p: 'fore' + S, piv: [0, -0.82, 0.03], mesh: 'b8m_hand', ms });
    }
    P.push({ n: 'scepter', p: 'handR', piv: [0, -0.12, 0.06], mesh: 'b8m_zepter' });
    for (let k = 1; k <= 8; k++) P.push({ n: 'spl' + k, p: 'root', mesh: 'b8m_spl' + (1 + (k % 3)) });
    const def = mkDef(P); def.kind = 'bs2Queen'; def.height = 4.8; def.sc = 1; return def;
  }

  ANIMS.bs2Queen = (rig, s) => {
    const S = BS1.st(rig), t = s.t || 0, w = clamp(s.walk || 0, 0, 1.3), ph = (s.phase || 0) * 0.5, ch = BS2.ch(S), ro = BS2.roar(s), phv = S.ph;
    const br = Math.sin(t * 1.6), sn = Math.sin(ph);
    const hi = clamp(phv - 2, 0, 1);
    let hovY = 0.12 + br * 0.08 + hi * 0.9 + Math.abs(Math.cos(ph)) * 0.04 * w, lean = 0.1 * w, torso = 0.02, headX = -0.02, headY = Math.sin(t * 0.5) * 0.1, squash = 1, wingO = 0.2 + clamp(phv, 0, 1) * 0.3;
    let aL = [-0.18 + br * 0.02, 0, -0.28], aR = [-0.35, 0, 0.2], fL = [-0.35, 0, 0], fR = [-0.7, 0, 0], scX = -0.12, orbR = 2.5, orbY = 0, orbS = 1, tw = 0;
    if (ch) {
      const k = ch.k, id = ch.id;
      if (id === 'volley') { const th = easeOut(BS1.seg(ch.p, 0.05, 0.3)) * k; aL = [-1.5 * th - 0.18 * (1 - th), 0, -0.2]; fL = [-0.15, 0, 0]; aR = [-1.0 * th - 0.35 * (1 - th), 0, 0.3]; fR = [-0.5, 0, 0]; torso = 0.1 * th; orbS = 1 + 2 * th; }
      else if (id === 'sweep') { const wd = ch.wind, hit = ch.hit; tw = lerp(0.9 * wd, -1.0, hit) * k; aR = [-1.3 * Math.max(wd, hit) * k - 0.35 * (1 - k), lerp(0.9 * wd, -0.7, hit) * k, 0.4 * k]; fR = [-0.25, 0, 0]; scX = -1.4 * k - 0.12; torso = 0.1 * hit * k; }
      else if (id === 'summon') { const up = ch.wind * k; aR = [-2.7 * up - 0.35 * (1 - up), 0, 0.25 * up]; aL = [-2.2 * up - 0.18 * (1 - up), 0, -0.4 * up]; fR = [-0.25, 0, 0]; headX = -0.4 * up; hovY += 0.5 * up; orbS = 1 + 4 * up; orbR = 2.5 + 0.8 * up; scX = -0.2; wingO += 0.5 * up; }
      else if (id === 'beam') { const o = ch.wind * k; aR = [-1.5 * o - 0.35 * (1 - o), 0, 0.15]; aL = [-1.5 * o - 0.18 * (1 - o), 0, -0.15]; fR = fL = [-0.1, 0, 0]; scX = -1.45 * o - 0.12; lean += 0.15 * o; wingO += 0.5 * o; orbS = 1 + 3 * o; hovY += 0.2 * o; }
      else if (id === 'rain') { const up = ch.wind * k; aL = [-2.6 * up, 0, -0.45 * up]; aR = [-2.6 * up, 0, 0.45 * up]; headX = -0.45 * up; orbY = 3.0 * up; orbS = 1 + 3 * up; hovY += 0.7 * up; wingO += 0.6 * up; }
      else if (id === 'nova') { const up = ch.u; aL = [-0.5 * up, 0, -1.5 * up]; aR = [-0.5 * up, 0, 1.5 * up]; headX = -0.5 * up; torso = -0.12 * up; wingO += 0.8 * up; orbR = 2.5 + 2 * up; orbS = 1 + 4 * up; hovY += 0.6 * up; }
      else if (id === 'teleport') { squash = 1 - 0.8 * Math.sin(clamp(ch.p * 2, 0, 1) * Math.PI * 0.5) * (ch.p < 0.5 ? 1 : 0); tw = ch.p * TAU * 2 * (ch.p < 0.5 ? 1 : 0); }
      else if (id === 'leap') { const crouch = ch.wind * (1 - ch.hit), air = Math.sin(clamp(ch.hit, 0, 1) * Math.PI); hovY += (-0.5 * crouch + 2.2 * air) * k; torso += 0.2 * crouch * k; wingO += 0.7 * air; aL = [-0.9 * air, 0, -1.0 * air]; aR = [-0.9 * air, 0, 1.0 * air]; }
    }
    if (ro) { aL = [-0.5 * ro, 0, -1.4 * ro]; aR = [-0.5 * ro, 0, 1.4 * ro]; headX = -0.5 * ro; torso = -0.1 * ro; wingO += 0.8 * ro; hovY += 0.5 * ro; orbS += 3 * ro; orbR = 2.5 + ro; }
    // Intro: Thron-Erwachen – schwebt herab, hebt das Zepter
    const ip = BS1.introP(S.intro, 'arise');
    if (ip >= 0) { const d = easeOut(BS1.seg(ip, 0, 0.55)), o = Math.sin(BS1.seg(ip, 0.5, 1) * Math.PI); hovY += 2.4 * (1 - d); headX += 0.4 * (1 - d) - 0.4 * o; aR = [-2.5 * o - 0.35 * (1 - o), 0, 0.3 * o]; aL = [-0.9 * o, 0, -1.2 * o]; wingO += 0.7 * o + 0.3 * (1 - d); orbS = 1 + 3 * o; orbR = lerp(0.8, 2.5, d); }
    if (s.dead > 0) { const a1 = easeInOut(BS1.dp(s, 0, 0.3)), a2 = easeIn(BS1.dp(s, 0.25, 0.9)), a3 = BS1.dp(s, 0.5, 1); hovY -= 1.2 * a2; torso = 0.5 * a2; headX = -0.4 * a1 + 0.8 * a2; aL = [-0.6 * a1, 0, -0.9 * a1]; aR = [-0.6 * a1, 0, 0.9 * a1]; squash = 1 - 0.4 * a2; orbR = 2.5 + 5 * a3; orbS = 1 + 3 * a1; wingO = 0.2 * (1 - a2); scX = -0.12 + 1.2 * a2; }
    setPos(rig, 'hov', 0, hovY, 0); setScl(rig, 'hov', squash); setRot(rig, 'hov', lean, tw + Math.sin(t * 0.3) * 0.04, Math.sin(t * 0.8) * 0.03);
    setRot(rig, 'gown', -lean * 0.4 + sn * 0.05 * w, 0, Math.sin(t * 1.1) * 0.03); setRot(rig, 'train', 0.1 + w * 0.3 + Math.sin(t * 1.3) * 0.05, 0, 0);
    setRot(rig, 'torso', torso, 0, 0); setRot(rig, 'head', headX, headY, 0); setRot(rig, 'hair', 0.1 + hi * 0.5 + Math.sin(t * 1.4) * 0.05, 0, 0);
    setRot(rig, 'crown', 0, t * 0.5, 0); setPos(rig, 'crown', 0, 0.08 + Math.sin(t * 2) * 0.03 + clamp(phv - 1, 0, 1) * 0.08, 0);
    setRot(rig, 'armL', aL[0], aL[1], aL[2]); setRot(rig, 'armR', aR[0], aR[1], aR[2]); setRot(rig, 'foreL', fL[0], 0, 0); setRot(rig, 'foreR', fR[0], 0, 0); setRot(rig, 'handL', -0.15, 0, 0); setRot(rig, 'handR', -0.15, 0, 0);
    setRot(rig, 'scepter', -(torso + aR[0] + fR[0] - 0.15) + scX + 0.12, 0, 0);
    setRot(rig, 'padL', aL[0] * 0.15, 0, aL[2] * 0.25); setRot(rig, 'padR', aR[0] * 0.15, 0, aR[2] * 0.25);
    // Phasenteile
    const wg = easeOut(clamp(phv, 0, 1)) * (1 + clamp(phv - 1, 0, 1) * 0.25), fl = Math.sin(t * 1.6) * 0.06;
    BS2.show(rig, 'wingL', wg); BS2.show(rig, 'wingR', wg);
    setRot(rig, 'wingL', 0, 0.25 - wingO * 0.8 + fl, 0.1 + wingO * 0.2); setRot(rig, 'wingR', 0, -0.25 + wingO * 0.8 - fl, -0.1 - wingO * 0.2);
    BS2.show(rig, 'halo', easeOut(clamp(phv - 1, 0, 1))); setRot(rig, 'halo', 0, 0, t * 0.25);
    BS2.show(rig, 'aura', easeOut(hi)); setRot(rig, 'aura', 0, t * (1.2 + hi), 0);
    setScl(rig, 'core', 1 + Math.pow(Math.max(0, Math.sin(t * (2 + phv))), 5) * 0.2 + phv * 0.08); setRot(rig, 'core', 0, t, 0);
    BS2.em(rig, 'crown', 0.15 + clamp(phv - 1, 0, 1) * 0.5); BS2.em(rig, 'core', 0.2 + phv * 0.25);
    const nSp = phv > 2.2 ? 8 : phv > 1.2 ? 6 : phv > 0.4 ? 5 : 4;
    for (let k = 1; k <= 8; k++) {
      const a = t * (0.8 + k * 0.08) * orbS * 0.6 * (k % 2 ? 1 : -1) + k * (TAU / 8), r = orbR * (0.8 + (k % 3) * 0.17);
      setPos(rig, 'spl' + k, Math.cos(a) * r, 2.5 + Math.sin(t * 1.2 + k * 2) * 0.4 + (k % 3) * 0.4 + orbY + hi * 0.8, Math.sin(a) * r); setRot(rig, 'spl' + k, Math.sin(t + k) * 0.5, t * 1.6, 0.4);
      BS2.show(rig, 'spl' + k, k <= nSp ? 1 : 0);
    }
    if (s.hurt > 0) { addRot(rig, 'torso', -0.08 * s.hurt, 0, 0); addRot(rig, 'head', -0.15 * s.hurt, 0, 0); }
  };

  const sparkF = (x, y, z, c) => FX.add({ x, y, z, vx: rnd.range(-0.5, 0.5), vy: rnd.range(0.2, 1), vz: rnd.range(-0.5, 0.5), life: rnd.range(1, 2), size: 0.1, size2: 0.02, col: c, shape: 1, drag: 0.6 });
  BS1.boss('morvaine', {
    def: queenDef,
    deathSlow: 0.4,
    fx(e, dt) {
      const ph = e.data.b1ph || 0, pc = ph > 2 ? [1, 0.9, 1] : [1, 0.35, 0.8];
      if (rnd() < dt * (4 + ph * 4)) { const c = BS1.bone(e, 'crown', rnd.range(-0.3, 0.3), rnd.range(0, 0.9), rnd.range(-0.3, 0.3)); if (c) sparkF(c[0], c[1], c[2], pc); }
      if (rnd() < dt * (3 + ph * 3)) { const c = BS1.bone(e, 'gown', rnd.range(-1, 1), -2.1, rnd.range(-1, 1)); if (c) sparkF(c[0], c[1], c[2], [0.8, 0.3, 1]); }
      if (ph > 0.3 && rnd() < dt * 5) { const c = BS1.bone(e, rnd() < 0.5 ? 'wingL' : 'wingR', rnd.range(0.5, 2.5) * (rnd() < 0.5 ? 1 : -1), rnd.range(0, 2), -rnd.range(0, 0.4)); if (c) sparkF(c[0], c[1], c[2], pc); }
      if (ph > 2 && rnd() < dt * 14) { const a = rnd() * TAU, r = rnd.range(1.5, 4); FX.add({ x: e.x + Math.cos(a) * r, y: e.y + rnd.range(0.2, 4), z: e.z + Math.sin(a) * r, vx: -Math.sin(a) * 4, vz: Math.cos(a) * 4, life: 0.9, size: 0.08, size2: 0.14, col: [1, 0.5, 0.9], add: true, a: 0.7, shape: 1 }); }
    },
    draw(e, R) {
      const ph = e.data.b1ph || 0, k = BS2.deadK(e), hot = clamp(ph - 2, 0, 1);
      BS2.light(e, 'core', 6 + ph * 2, 1.6, 0.4 + hot * 0.6, 1.1 + hot * 0.4, 0, 0, 0.5, k);
      BS2.light(e, 'crown', 4 + ph, 1.5, 0.5 + hot * 0.5, 1.2, 0, 0.5, 0, k * (0.6 + ph * 0.2));
      if (e.alive) R.pushDecal(e.x, e.y + 0.05, e.z, 2.8 + ph * 0.6, 4, 1, 0.3, 0.8, 0.4);
    },
    death(e, d0, d1) {
      const cross = (v) => d0 < v && d1 >= v;
      if (cross(0.02)) { AUDIO.play('roar', 1, 1.1); for (let i = 0; i < 34; i++) { const c = BS1.bone(e, 'torso', rnd.range(-1, 1), rnd.range(0, 2.2), rnd.range(-1, 1)); if (c) sparkF(c[0], c[1], c[2], [1, 0.4, 0.85]); } }
      if (cross(0.5)) { G.shake = Math.max(G.shake, 0.9); AUDIO.play('slam', 1, 0.8); FXK.dust(e.x, e.y + 0.2, e.z, 20); FX.debris(e.x, e.y + 1.5, e.z, 46, [[1, 0.35, 0.8], [0.7, 0.3, 1], [0.15, 0.1, 0.25]], { speed: 7, s: 0.26 }); }
      if (cross(0.9)) { const c = BS1.bone(e, 'core'); if (c) { FXK.magic(c[0], c[1], c[2], [1, 0.4, 0.85], 50); FX.ring(c[0], e.y + 0.3, c[2], 1, 44, { out: 11, life: 1.1, size: 0.34, col: [1, 0.5, 0.9] }); FX.ring(c[0], e.y + 1.2, c[2], 1, 30, { out: 7, life: 1.0, size: 0.26, col: [1, 0.9, 1] }); } AUDIO.play('heal', 1); }
    },
  });
  if (typeof ENEMIES !== 'undefined' && ENEMIES.boss_morvaine) { ENEMIES.boss_morvaine.height = 5.0; ENEMIES.boss_morvaine.radius = 1.2; }
}
