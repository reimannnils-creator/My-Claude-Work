// Boss 4: Der Eisherold – Stimme des ewigen Winters. Schwebende Gestalt in gefurchtem Frostgewand, Panzer aus Eiskristall,
// hohle Maske mit leuchtenden Augen, Zackenkrone, Kriegshorn in der Rechten, Kristallstab in der Linken, kreisende Eissplitter.
// Phasen: 60 % Eisflügel + mehr Splitter, 30 % Schneesturm (Krone und Augen lodern, Flügel weit, Wirbel um den Körper).

{
  const ICE = '#86aee8', ICE2 = '#4a7cc8', DEEP = '#1f3a78', WHITE = '#f0fbff', GLOW = '#6fe6ff', NAVY = '#1b2a54', SILV = '#c8d4e8';

  const flute = BS2.flute;

  regMesh('b4e_robe', (m) => {
    m.color(ICE).mat('robe');
    flute(m, [[0.42, 0.1], [0.5, -0.15], [0.62, -0.55], [0.8, -1.0], [0.98, -1.5], [1.08, -1.95], [0.9, -2.25], [0.55, -2.5], [0.2, -2.7], [0.0, -2.8]], 18, 7, 0.07, 3, '#27458f', '#a8d8ff');
    // Gürtel mit Kristallschließe
    m.color(DEEP).mat('plate'); m.save().t(0, 0.02, 0); m.cyl(0.46, 0.5, 0.22, 14, { caps: false }); m.restore();
    m.color(WHITE, 0.4).mat('crystal'); m.save().t(0, 0.1, 0.5); m.rx(0.3); BS2.shard(m, [0, 0, 0], [0, 1, 0.2], 0.35, 0.08, 4); m.restore();
    m.jitter(0.05, 3).shadeByHeight(-2.8, 0.2, 0.35);
  });
  regMesh('b4e_saum', (m) => {
    // Eiszapfen-Kranz am Saum
    m.color(WHITE).mat('crystal');
    for (let k = 0; k < 22; k++) { const a = k / 22 * TAU, r = 0.78 + (k % 2) * 0.1; BS2.shard(m, [Math.cos(a) * r, 0.1, Math.sin(a) * r], [Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35], 0.55 + hash3(k, 2, 1) * 0.55, 0.07 + (k % 3) * 0.02, 5); }
    m.color(ICE2).mat('crystal'); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.2; BS2.shard(m, [Math.cos(a) * 0.5, 0.2, Math.sin(a) * 0.5], [Math.cos(a) * 0.15, -1, Math.sin(a) * 0.15], 0.9 + hash3(k, 3, 1) * 0.5, 0.1, 5); }
    m.jitter(0.06, 5);
  });
  regMesh('b4e_band', (m) => {
    // wehende Frostbänder
    m.color(WHITE).mat('cloth').wind(0.8);
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.5; BS2.cloth(m, 7, 3, (r, i) => [Math.cos(a) * (0.6 + r * 0.12) + (i - 1) * 0.08 * Math.sin(a + 1.5), -0.1 - r * 0.45, Math.sin(a) * (0.6 + r * 0.12) + (i - 1) * 0.08 * Math.cos(a + 1.5) + Math.sin(r * 1.3 + k) * 0.06], { col2: ICE2, grad: true, wind1: 1 }); }
  });
  regMesh('b4e_brust', (m) => {
    m.color(ICE2).mat('plate');
    m.save().t(0, 0.62, 0); BS1.blob(m, 0.62, 0.68, 0.46, { noise: 0.1, seed: 4, seg: 14, rings: 10, fn: (x, y, z) => 1 + Math.max(0, y) * 0.15 - Math.abs(x) * 0.03 }); m.restore();
    // Kristallplatten
    m.color(ICE).mat('crystal');
    for (let k = 0; k < 3; k++) { m.save().t(0, 0.35 + k * 0.28, 0.4 - k * 0.03).rx(-0.2); m.box(0.7 - k * 0.1, 0.2, 0.14, { bevel: 0.04 }); m.restore(); }
    for (const sx of [-1, 1]) { m.save().t(sx * 0.32, 0.65, 0.4).rz(sx * -0.3); m.box(0.18, 0.55, 0.12, { bevel: 0.04 }); m.restore(); }
    m.color(DEEP).mat('plate'); m.save().t(0, 0.2, 0); m.cyl(0.52, 0.56, 0.2, 14, { caps: false }); m.restore();
    // Sigil
    m.color(GLOW, 1.6).mat('glow'); m.save().t(0, 0.68, 0.5); BS1.blob(m, 0.12, 0.16, 0.06, { seg: 8, rings: 6 }); m.restore();
    m.color(GLOW, 1.1); const rg = []; for (let k = 0; k <= 16; k++) { const a = k / 16 * TAU; rg.push([Math.cos(a) * 0.26, 0.68 + Math.sin(a) * 0.3, 0.47]); } BS1.gtube(m, rg, 0.015, 4, { caps: false }); m.emissive(0);
    // Kragen: Fächer aus Eiskristallen hinter dem Nacken
    m.color(WHITE).mat('crystal');
    for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.32; BS2.shard(m, [Math.sin(a) * 0.35, 1.08, -0.22], [Math.sin(a) * 1.1, 0.7 + Math.cos(a * 1.5) * 0.3, -0.8], 0.55 + Math.cos(a * 2) * 0.4, 0.07, 5); }
    m.jitter(0.05, 4).shadeByHeight(0, 1.3, 0.3);
  });
  regMesh('b4e_schulter', (m) => {
    m.color(ICE).mat('crystal');
    m.save().t(0, 0.1, 0); BS1.blob(m, 0.38, 0.28, 0.34, { noise: 0.15, seed: 6, seg: 10, rings: 7 }); m.restore();
    for (let k = 0; k < 4; k++) { const a = (k - 1.5) * 0.45; BS2.shard(m, [Math.sin(a) * 0.2 + 0.1, 0.25, Math.cos(a) * 0.15], [0.5, 1, Math.sin(a)], 0.55 + (k % 2) * 0.25, 0.1, 5); }
    m.color(DEEP).mat('plate'); m.save().t(0, -0.05, 0); m.cyl(0.36, 0.3, 0.1, 10, { caps: false }); m.restore();
    m.jitter(0.05, 6);
  });
  regMesh('b4e_arm', (m) => {
    m.color(ICE).mat('cloth');
    BS1.gtube(m, BS1.path([0, 0.08, 0], [0, -0.85, 0.05], 5, { wob: 0.02, seed: 4 }), (t) => 0.17 + t * 0.03, 8, { noise: 0.08, seed: 3 });
    m.color(WHITE).mat('crystal'); m.save().t(0, -0.85, 0.05); BS1.blob(m, 0.2, 0.14, 0.2, { seg: 8, rings: 5 }); m.restore();
    m.jitter(0.05, 7);
  });
  regMesh('b4e_unterarm', (m) => {
    // ausgestellter Ärmel
    m.color(ICE).mat('cloth').wind(0.5);
    flute(m, [[0.17, 0.05], [0.2, -0.3], [0.27, -0.65], [0.36, -0.95], [0.4, -1.1]], 10, 5, 0.1, 5, ICE, '#9cc8f2');
    m.wind(0).color(DEEP).mat('plate'); m.save().t(0, -0.2, 0); m.cyl(0.19, 0.22, 0.14, 10, { caps: false }); m.restore();
    m.color(WHITE).mat('crystal'); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; BS2.shard(m, [Math.cos(a) * 0.4, -1.05, Math.sin(a) * 0.4], [Math.cos(a) * 0.5, -1, Math.sin(a) * 0.5], 0.25 + (k % 2) * 0.1, 0.045, 4); }
    m.jitter(0.05, 8);
  });
  regMesh('b4e_hand', (m) => {
    m.color('#dff0ff').mat('smooth'); m.save().t(0, -0.1, 0.02); BS1.blob(m, 0.13, 0.15, 0.1, { seg: 8, rings: 6 }); m.restore();
    for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.07; BS1.claw(m, [x, -0.2, 0.04], [x * 0.5, -1, 0.35], 0.38 - Math.abs(x) * 0.5, 0.025, 0.3, 5, [0, 0, 1], { col0: '#dff0ff', col1: '#7fd8ff', colAt: 0.5 }); }
    BS1.claw(m, [-0.12, -0.1, 0.05], [-0.7, -0.5, 0.6], 0.26, 0.026, 0.3, 5, [0, 1, 0]);
  });
  regMesh('b4e_kopf', (m) => {
    m.color('#dbeeff').mat('crystal');
    m.save().t(0, 0.28, 0); BS1.blob(m, 0.3, 0.38, 0.32, { noise: 0.06, seed: 9, seg: 14, rings: 10, fn: (x, y, z) => 1 - Math.max(0, -y) * 0.15 }); m.restore();
    // Gesichtsleere
    m.color('#0b1226').mat('smooth'); m.save().t(0, 0.26, 0.17); BS1.blob(m, 0.21, 0.26, 0.15, { seg: 10, rings: 8 }); m.restore();
    m.color(GLOW, 2.2).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 0.1, 0.3, 0.3).rz(sx * -0.2); BS1.blob(m, 0.065, 0.032, 0.03, { seg: 8, rings: 5 }); m.restore(); } m.emissive(0);
    // Wangenplatten, Kinnspitze
    m.color(ICE).mat('plate'); for (const sx of [-1, 1]) { m.save().t(sx * 0.27, 0.15, 0.1).rz(sx * 0.2); m.box(0.08, 0.3, 0.3, { bevel: 0.03 }); m.restore(); }
    m.color(WHITE).mat('crystal'); BS2.shard(m, [0, 0.02, 0.28], [0, -0.6, 0.8], 0.28, 0.05, 4);
    m.jitter(0.05, 9).shadeByHeight(-0.1, 0.7, 0.25);
  });
  regMesh('b4e_krone', (m) => {
    // Eiskrone: Reif aus Zacken, mittig hoch
    m.color(DEEP).mat('plate'); m.save().t(0, 0, 0); m.cyl(0.34, 0.31, 0.1, 14, { caps: false }); m.restore();
    m.color(WHITE).mat('crystal');
    for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU, c = Math.abs(Math.sin(a * 0.5 + 0.2)); BS2.shard(m, [Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3], [Math.cos(a) * 0.15, 1, Math.sin(a) * 0.15 - (Math.sin(a) < 0 ? 0.25 : 0)], 0.45 + hash3(k, 7, 1) * 0.5 + (Math.sin(a) < -0.5 ? 0.3 : 0), 0.06, 5); }
    m.color(GLOW, 1.6).mat('glow'); m.save().t(0, 0.1, 0.34); m.rx(0.2); BS2.shard(m, [0, 0, 0], [0, 1, 0], 0.55, 0.08, 6); m.restore(); m.emissive(0);
    m.jitter(0.05, 10);
  });
  regMesh('b4e_haar', (m) => {
    m.color('#e8f6ff').mat('cloth').wind(0.9);
    for (let k = 0; k < 7; k++) { const x = (k - 3) * 0.1; BS2.cloth(m, 8, 3, (r, i) => [x + (i - 1) * 0.05, 0.5 - r * 0.3, -0.25 - r * 0.12 - Math.abs(k - 3) * 0.03 + Math.sin(r * 1.1 + k) * 0.05], { col2: ICE2, grad: true, wind0: 0.1, wind1: 1 }); }
  });
  regMesh('b4e_horn', (m) => {
    // Kriegshorn: geschwungene Röhre mit Schallbecher
    m.color(ICE).mat('crystal');
    const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12, a = t * 2.4; pts.push([Math.sin(a) * 0.45 * (1 - t * 0.1), t * 0.2, -Math.cos(a) * 0.45 + 0.45 + t * 0.75]); }
    BS1.gtube(m, pts, (t) => 0.05 + t * t * 0.35, 10, { noise: 0.06, seed: 4, col0: '#dff0ff', col1: ICE2, colAt: 0.3 });
    const e = pts[pts.length - 1];
    m.color(GLOW, 1.2).mat('glow'); m.save().t(e[0], e[1], e[2] + 0.02); m.disc ? m.disc(0.28, 12) : m.sphere(0.2, { seg: 8, rings: 4 }); m.restore(); m.emissive(0);
    m.color(DEEP).mat('plate'); for (const t of [0.3, 0.6]) { const p = pts[Math.round(t * 12)]; m.save().t(p[0], p[1], p[2]); m.sphere(0.08 + t * 0.12, { seg: 8, rings: 5 }); m.restore(); }
    m.jitter(0.05, 11);
  });
  regMesh('b4e_stab', (m) => {
    m.color(SILV).mat('metal');
    BS1.gtube(m, [[0, -1.6, 0], [0, -0.2, 0], [0, 1.4, 0], [0, 1.8, 0]], 0.045, 7, { noise: 0.1 });
    m.color(DEEP).mat('plate'); for (const y of [-0.5, 0.6]) { m.save().t(0, y, 0); m.cyl(0.075, 0.075, 0.1, 8); m.restore(); }
    m.color(WHITE, 0.3).mat('crystal'); for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; BS2.shard(m, [Math.cos(a) * 0.06, 1.7, Math.sin(a) * 0.06], [Math.cos(a) * 0.9, 1, Math.sin(a) * 0.9], 0.5, 0.06, 5); }
    m.color(GLOW, 2).mat('glow'); m.save().t(0, 2.1, 0); BS2.shard(m, [0, -0.3, 0], [0, 1, 0], 0.9, 0.12, 6); m.restore(); m.emissive(0);
    m.color(ICE2, 0.4).mat('crystal'); m.save().t(0, 1.95, 0).rx(0.3); m.torus(0.28, 0.025, 14, 5); m.restore();
  });
  const spl = (seed, h) => (m) => { m.color(WHITE, 0.5).mat('crystal'); BS2.shard(m, [0, -h * 0.5, 0], [0, 1, 0], h, 0.1 + h * 0.04, 5); m.color(GLOW, 1.4).mat('glow'); m.save().t(0, 0, 0); m.sphere(0.05, { seg: 5, rings: 3 }); m.restore(); m.emissive(0); m.jitter(0.06, seed); };
  regMesh('b4e_spl1', spl(3, 0.9)); regMesh('b4e_spl2', spl(5, 0.65)); regMesh('b4e_spl3', spl(8, 0.45));
  regMesh('b4e_fluegel', (m) => {
    // Eisflügel: strahlenförmige Kristallspeichen
    for (let k = 0; k < 7; k++) { const a = -0.1 + k * 0.28, L = 2.2 - Math.abs(k - 2) * 0.28 + (k === 2 ? 0.4 : 0); m.color(k % 2 ? ICE : WHITE, 0.2).mat('crystal'); BS2.shard(m, [0.1, 0.05 - k * 0.05, -0.1], [Math.cos(a) * 1.0, Math.sin(a) * 1.1 + 0.2, -0.45], L, 0.11 - k * 0.006, 5); }
    m.color(ICE2, 0.2).mat('crystal'); for (let k = 0; k < 5; k++) { const a = 0.05 + k * 0.3; BS2.shard(m, [0.35, 0.0, -0.15], [Math.cos(a) * 1.0, Math.sin(a) * 1.2 + 0.2, -0.45], 1.3 - k * 0.1, 0.07, 4); }
    m.jitter(0.05, 12);
  });
  regMesh('b4e_sturm', (m) => {
    // Phase 3: Frostring aus Splittern um die Taille
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; m.color(k % 2 ? WHITE : ICE, 0.6).mat('crystal'); BS2.shard(m, [Math.cos(a) * 1.4, Math.sin(k * 2.1) * 0.5, Math.sin(a) * 1.4], [Math.cos(a) * 0.4, 0.3, Math.sin(a) * 0.4], 0.5 + (k % 3) * 0.2, 0.07, 4); }
  });

  function heroldDef() {
    const P = [
      { n: 'root', piv: [0, 0, 0] },
      { n: 'hov', p: 'root', piv: [0, 2.75, 0] },
      { n: 'robe', p: 'hov', mesh: 'b4e_robe' },
      { n: 'hem', p: 'robe', piv: [0, -0.25, 0], mesh: 'b4e_saum' },
      { n: 'bands', p: 'hov', mesh: 'b4e_band' },
      { n: 'torso', p: 'hov', piv: [0, 0.05, 0], mesh: 'b4e_brust' },
      { n: 'head', p: 'torso', piv: [0, 1.32, 0.02], mesh: 'b4e_kopf' },
      { n: 'crown', p: 'head', piv: [0, 0.62, 0], mesh: 'b4e_krone' },
      { n: 'hair', p: 'head', piv: [0, 0.4, 0], mesh: 'b4e_haar' },
      { n: 'wingL', p: 'torso', piv: [-0.25, 1.0, -0.3], mesh: 'b4e_fluegel', ms: [-1, 1, 1] },
      { n: 'wingR', p: 'torso', piv: [0.25, 1.0, -0.3], mesh: 'b4e_fluegel' },
      { n: 'storm', p: 'torso', piv: [0, 0.5, 0], mesh: 'b4e_sturm' },
    ];
    for (const sx of [-1, 1]) {
      const S = sx < 0 ? 'L' : 'R', ms = sx < 0 ? [-1, 1, 1] : undefined;
      P.push({ n: 'pad' + S, p: 'torso', piv: [sx * 0.72, 1.1, 0], mesh: 'b4e_schulter', ms });
      P.push({ n: 'arm' + S, p: 'torso', piv: [sx * 0.7, 1.05, 0], mesh: 'b4e_arm', ms });
      P.push({ n: 'fore' + S, p: 'arm' + S, piv: [0, -0.85, 0.05], mesh: 'b4e_unterarm', ms });
      P.push({ n: 'hand' + S, p: 'fore' + S, piv: [0, -1.08, 0.03], mesh: 'b4e_hand', ms });
    }
    P.push({ n: 'horn', p: 'handR', piv: [0, -0.1, 0.1], mesh: 'b4e_horn', mr: [0.0, 0.3, 0] });
    P.push({ n: 'staff', p: 'handL', piv: [0, -0.15, 0.05], mesh: 'b4e_stab' });
    for (let k = 1; k <= 6; k++) P.push({ n: 'spl' + k, p: 'root', mesh: 'b4e_spl' + (1 + (k % 3)) });
    const def = mkDef(P); def.kind = 'bs2Herald'; def.height = 4.8; def.sc = 1; return def;
  }

  ANIMS.bs2Herald = (rig, s) => {
    const S = BS1.st(rig), t = s.t || 0, w = clamp(s.walk || 0, 0, 1.3), ch = BS2.ch(S), ro = BS2.roar(s), phv = S.ph;
    const br = Math.sin(t * 1.5);
    let hovY = br * 0.12 + 0.1, lean = 0.12 * w, torso = 0.0, headX = -0.05, headY = Math.sin(t * 0.5) * 0.12, tw = 0;
    let aL = [-0.25 + br * 0.03, 0, -0.18], aR = [-0.3 + br * 0.03, 0, 0.18], fL = [-0.2, 0, 0], fR = [-0.55, 0, 0];
    let spR = 2.2, spY = 0, spS = 1, squash = 1, robeSw = 0, hornUp = 0, stab = 0;
    if (ch) {
      const k = ch.k, id = ch.id;
      if (id === 'volley') { // Stab nach vorn stoßen
        const th = easeOut(BS1.seg(ch.p, 0.05, 0.3)) * k; aL = [-1.4 * th - 0.25, 0, -0.1]; fL = [-0.2 * th, 0, 0]; torso = 0.15 * th; lean += 0.1 * th; stab = th;
      } else if (id === 'nova' || id === 'summon') { // Arme weit, Brüllen, Horn
        const up = ch.id === 'nova' ? ch.u : ch.wind * k; aL = [-0.6 * up, 0, -1.5 * up]; aR = [-0.6 * up, 0, 1.5 * up]; torso = -0.15 * up; headX = -0.4 * up; spR = 2.2 + 1.2 * up; spS = 1 + 1.5 * up; hovY += 0.5 * up;
      } else if (id === 'beam' || id === 'breath') { // Horn blasen
        const hb = ch.wind * k; aR = [-2.0 * hb - 0.3 * (1 - hb), 0, 0.3 * hb]; fR = [-1.75 * hb - 0.55 * (1 - hb), 0, 0]; headX = -0.25 * hb; torso = -0.12 * hb; aL = [-0.6 * hb, 0, -0.7 * hb]; hornUp = hb; spS = 1 + hb * 1.5;
      } else if (id === 'rain') {
        const up = ch.wind * k; aL = [-2.7 * up, 0, -0.35 * up]; aR = [-2.7 * up, 0, 0.35 * up]; headX = -0.5 * up; spY = 3.2 * up; spS = 1 + 2.5 * up; hovY += 0.35 * up; torso = -0.2 * up;
      } else if (id === 'teleport') { squash = 1 - 0.8 * Math.sin(clamp(ch.p * 2, 0, 1) * Math.PI * 0.5) * (ch.p < 0.5 ? 1 : 0); }
    }
    if (ro) { aL = [-0.5 * ro, 0, -1.4 * ro]; aR = [-0.5 * ro, 0, 1.4 * ro]; headX = -0.4 * ro; torso = -0.15 * ro; hovY += 0.35 * ro; spS += 1.5 * ro; }
    // Intro: aus dem Schneetreiben absenken, Arme öffnen
    const ip = BS1.introP(S.intro, 'descend');
    if (ip >= 0) { const d = easeOut(BS1.seg(ip, 0.0, 0.6)), o = Math.sin(BS1.seg(ip, 0.55, 1) * Math.PI); hovY += 3.0 * (1 - d); headX += 0.5 * (1 - d); aL = [-0.5 * o, 0, -1.4 * o - 0.4 * (1 - d)]; aR = [-0.5 * o, 0, 1.4 * o + 0.4 * (1 - d)]; spR = lerp(0.4, 2.2, d); spS = 1 + o * 1.5; }
    // Tod: zerfällt, sinkt
    if (s.dead > 0) { const a1 = easeInOut(BS1.dp(s, 0, 0.35)), a2 = easeIn(BS1.dp(s, 0.2, 0.9)); hovY -= 1.4 * a2; torso = 0.5 * a2; headX = -0.4 * a1 + 0.6 * a2; aL = [-0.7 * a1, 0, -0.9 * a1]; aR = [-0.7 * a1, 0, 0.9 * a1]; spS = 1 + 3 * a1; squash = 1 - 0.55 * a2; }
    setPos(rig, 'hov', 0, hovY, 0); setRot(rig, 'hov', lean, Math.sin(t * 0.3) * 0.05, Math.sin(t * 0.8) * 0.03);
    setScl(rig, 'hov', squash);
    setRot(rig, 'robe', -lean * 0.5 + Math.sin(t * 1.3) * 0.03, 0, Math.sin(t * 1.1) * 0.04);
    setRot(rig, 'hem', Math.sin(t * 1.8) * 0.04, t * 0.3, Math.sin(t * 1.5) * 0.04);
    setRot(rig, 'torso', torso, tw, 0); setRot(rig, 'head', headX, headY, 0); setRot(rig, 'crown', Math.sin(t * 1.1) * 0.03, 0, 0); setRot(rig, 'hair', 0.1 + Math.sin(t * 1.3) * 0.05, 0, 0);
    setRot(rig, 'armL', aL[0], aL[1], aL[2]); setRot(rig, 'armR', aR[0], aR[1], aR[2]);
    setRot(rig, 'foreL', fL[0], 0, 0); setRot(rig, 'foreR', fR[0], 0, 0); setRot(rig, 'handL', stab * 0.2 - 0.1, 0, 0); setRot(rig, 'handR', -0.2, 0, 0);
    setRot(rig, 'staff', -(torso + aL[0] + fL[0] + stab * 0.2 - 0.1) - 0.1 + stab * 1.2, 0, 0);
    setRot(rig, 'horn', hornUp * -0.3, 0, 0);
    setRot(rig, 'padL', aL[0] * 0.2, 0, aL[2] * 0.3); setRot(rig, 'padR', aR[0] * 0.2, 0, aR[2] * 0.3);
    // Phasen
    const wg = easeOut(clamp(phv, 0, 1)) * (1 + clamp(phv - 1, 0, 1) * 0.35);
    BS2.show(rig, 'wingL', wg); BS2.show(rig, 'wingR', wg);
    setRot(rig, 'wingL', 0, 0.15 + Math.sin(t * 0.9) * 0.05, 0.08 * Math.sin(t * 1.2)); setRot(rig, 'wingR', 0, -0.15 - Math.sin(t * 0.9) * 0.05, -0.08 * Math.sin(t * 1.2));
    BS2.show(rig, 'storm', clamp(phv - 1, 0, 1)); setRot(rig, 'storm', 0, t * (1.2 + phv), 0);
    const nSp = phv > 1.2 ? 6 : phv > 0.4 ? 4 : 3;
    for (let k = 1; k <= 6; k++) {
      const a = t * (0.9 + k * 0.1) * spS * 0.7 + k * (TAU / 6), r = spR * (0.8 + (k % 3) * 0.18);
      setPos(rig, 'spl' + k, Math.cos(a) * r, 2.4 + Math.sin(t * 1.3 + k * 2) * 0.35 + (k % 3) * 0.5 + spY, Math.sin(a) * r); setRot(rig, 'spl' + k, Math.sin(t + k) * 0.4, t * 1.5, 0.3);
      BS2.show(rig, 'spl' + k, k <= nSp ? 1 : 0);
    }
    BS2.em(rig, 'crown', 0.1 + phv * 0.25);
    if (s.hurt > 0) { addRot(rig, 'torso', -0.1 * s.hurt, 0, 0); addRot(rig, 'head', -0.14 * s.hurt, 0, 0); }
  };

  const flake = (x, y, z, col) => FX.add({ x, y, z, vx: rnd.range(-0.5, 0.5), vy: rnd.range(-0.4, 0.2), vz: rnd.range(-0.5, 0.5), life: rnd.range(1.4, 2.6), size: 0.09, size2: 0.05, col, add: true, a: 0.9, shape: 1, grav: 0.2, drag: 0.8 });
  BS1.boss('eisherold', {
    def: heroldDef,
    deathSlow: 0.4,
    fx(e, dt) {
      const ph = e.data.b1ph || 0;
      if (rnd() < dt * (8 + ph * 8)) { const c = BS1.bone(e, 'hem', rnd.range(-1, 1), -0.8, rnd.range(-1, 1)); if (c) flake(c[0], c[1], c[2], [0.8, 0.95, 1]); }
      if (rnd() < dt * (3 + ph * 3)) { const c = BS1.bone(e, 'crown', rnd.range(-0.3, 0.3), rnd.range(0.2, 0.9), rnd.range(-0.3, 0.3)); if (c) flake(c[0], c[1], c[2], [0.5, 0.95, 1]); }
      if (ph > 1 && rnd() < dt * 18) { const a = rnd() * TAU, r = rnd.range(1.5, 5); FX.add({ x: e.x + Math.cos(a) * r, y: e.y + rnd.range(0.5, 5), z: e.z + Math.sin(a) * r, vx: -Math.sin(a) * 5, vz: Math.cos(a) * 5, vy: -0.5, life: 1.0, size: 0.07, size2: 0.12, col: [0.9, 0.97, 1], add: false, a: 0.7, shape: 1 }); }
    },
    draw(e, R) {
      const ph = e.data.b1ph || 0, k = BS2.deadK(e);
      BS2.light(e, 'torso', 6, 0.4, 0.9, 1.4, 0, 0.7, 0.5, k);
      BS2.light(e, 'crown', 4 + ph * 2, 0.5, 1.0, 1.5 + ph * 0.3, 0, 0.4, 0, k);
      if (e.alive) R.pushDecal(e.x, e.y + 0.05, e.z, 2.6 + ph * 0.8, 4, 0.6, 0.9, 1, 0.35);
    },
    death(e, d0, d1) {
      const cross = (v) => d0 < v && d1 >= v;
      if (cross(0.02)) { AUDIO.play('roar', 1, 1.3); for (let i = 0; i < 30; i++) { const c = BS1.bone(e, 'torso', rnd.range(-1, 1), rnd.range(0, 2), rnd.range(-1, 1)); if (c) flake(c[0], c[1], c[2], [0.7, 0.95, 1]); } }
      if (cross(0.45)) { G.shake = Math.max(G.shake, 0.5); AUDIO.play('slam', 0.9, 1.2); FXK.dust(e.x, e.y + 0.2, e.z, 14); FX.debris(e.x, e.y + 1.2, e.z, 34, [[0.75, 0.9, 1], [0.5, 0.75, 0.95]], { speed: 6, s: 0.2 }); }
      if (cross(0.9)) { const c = BS1.bone(e, 'torso', 0, 0.7, 0.5); if (c) { FXK.magic(c[0], c[1], c[2], [0.5, 0.95, 1], 40); FX.ring(c[0], e.y + 0.3, c[2], 1, 36, { out: 8, life: 0.9, size: 0.3, col: [0.6, 0.95, 1] }); } AUDIO.play('heal', 0.9); }
    },
  });
  if (typeof ENEMIES !== 'undefined' && ENEMIES.boss_eisherold) { ENEMIES.boss_eisherold.height = 5.4; ENEMIES.boss_eisherold.radius = 1.2; }
}
