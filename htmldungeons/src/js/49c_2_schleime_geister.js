// Paket enemies: Schleime (Sumpfschleim, Schleimchen, Giftspucker, Glutling), Geister (Splitterling, Irrlicht)
// und ortsfeste Spawner (Verderbniskristall, Gegnernest) als Mesh-Modelle.
// Animationsarten: 'cs_slime', 'cs_wraith', 'cs_spawner'. Baukasten: eb* aus 49b_0_beast_kit.js.

// ---------------------------------------------------------------------
// SCHLEIME
// ---------------------------------------------------------------------
// Kuppel mit flachem Boden, Unterkante bei y=0, Höhe H, Radius R. col(u,v,p) liefert Vertexfarben.
function csBlobF(R, H, wob = 0) {
  return (u, v) => {
    const th = v * Math.PI, a = u * TAU, sn = Math.sin(th);
    const y = H * 0.5 * (1 - Math.cos(th));
    const rr = R * Math.pow(sn, 0.8) * (1 + wob * Math.sin(a * 3 + v * 5) * sn);
    return [Math.cos(a) * rr, Math.pow(y / H, 1.08) * H, Math.sin(a) * rr];
  };
}
// Punkt auf der Vorderseite (z>0) der Kuppel in Höhe y, seitlich x
function csBlobFront(R, H, x, y, inset = 0.97) {
  const th = Math.acos(clamp(1 - 2 * Math.pow(y / H, 1 / 1.08), -1, 1)), rr = R * Math.pow(Math.sin(th), 0.8);
  return [x, y, Math.sqrt(Math.max(0.0004, rr * rr - x * x)) * inset];
}
function csBlob(m, R, H, c0, c1, o = {}) {
  const a = hexRGB(c0), b = hexRGB(c1), seed = o.seed || 3;
  ebSurf(m, 18, 12, csBlobF(R, H, o.wob || 0.03), {
    out: () => [0, H * 0.45, 0],
    col: (u, v, p) => {
      let c = ebMix(a, b, ebSS(0.05, 0.95, v) * 0.85 + (ebBlot(p, 4, seed) - 0.5) * 0.4);
      c = ebMul(c, 0.78 + 0.22 * ebSS(0, 0.3, v));
      // helle Gelkante knapp über dem Boden
      const rim = ebSS(0.12, 0.3, v) * (1 - ebSS(0.3, 0.5, v));
      c = ebMix(c, ebMul(b, 1.25), rim * 0.3);
      return o.col ? o.col(u, v, p, c) : [c[0], c[1], c[2], o.em ?? 0.05];
    },
    ao: (u, v) => 0.7 + 0.3 * ebSS(0, 0.35, v),
  });
}
// Glanzlichter auf dem Gel
function csGelShine(m, R, H, n = 1) {
  m.color('#ffffff', 1.1).mat(-1);
  m.save().t(-R * 0.42, H * 0.78, R * 0.4).rx(-0.5).ry(0.5); ebEllip(m, R * 0.14, R * 0.07, R * 0.05, { seg: 8, rings: 4 }); m.restore();
  if (n > 1) { m.save().t(-R * 0.62, H * 0.58, R * 0.34).rx(-0.2).ry(0.9); ebEllip(m, R * 0.05, R * 0.05, R * 0.03, { seg: 6, rings: 4 }); m.restore(); }
}
function csSlimeEye(m, r, o = {}) {
  m.save().color('#f8f8ee', o.em || 0).mat('smooth'); ebEllip(m, r, r * 1.08, r * 0.8, { seg: 10, rings: 7 });
  m.color(o.pupil || '#14161a', 0).save().t(0, -r * 0.05, r * 0.5); ebEllip(m, r * 0.58, r * 0.66, r * 0.4, { seg: 8, rings: 5 }); m.restore();
  m.color('#ffffff', 1.6).mat(-1).save().t(r * 0.2, r * 0.25, r * 0.82); m.sphere(r * 0.17, { seg: 6, rings: 4 }); m.restore();
  m.restore();
}

// ----- Sumpfschleim (und Schleimchen) -----
const CS_SW = { R: 0.56, H: 0.95 };
regMesh('cs_sw_body', (m) => {
  const { R, H } = CS_SW;
  m.color('#4f7f35').mat('slime');
  csBlob(m, R, H, '#1f4018', '#4f8a2e', { seed: 5 });
  csGelShine(m, R, H, 2);
  // Blasen im Gel (schimmern durch die Oberfläche)
  m.color('#d8f6a0', 0.6).mat(-1);
  for (const [x, y, z, r] of [[0.28, 0.35, 0.35, 0.07], [-0.34, 0.28, 0.22, 0.05], [0.12, 0.62, -0.38, 0.06], [-0.2, 0.5, -0.4, 0.045]]) { m.save().t(x, y, z); ebEllip(m, r, r, r * 0.6, { seg: 7, rings: 5 }); m.restore(); }
  // verschluckter Schädel schaut seitlich heraus
  m.save().t(0.47, 0.44, -0.2).ry(-1.0).rz(0.3);
  m.color('#e8e0c8', 0).mat('bone'); ebEllip(m, 0.15, 0.13, 0.14, { seg: 9, rings: 6 });
  m.color('#1a1a14').mat(-1); for (const s2 of [-1, 1]) { m.save().t(s2 * 0.06, 0.01, 0.11); ebEllip(m, 0.036, 0.04, 0.03, { seg: 6, rings: 4 }); m.restore(); }
  m.color('#e8e0c8').mat('bone'); m.save().t(0, -0.1, 0.07); ebEllip(m, 0.08, 0.04, 0.07, { seg: 7, rings: 4 }); m.restore();
  m.restore();
  // Moos- und Entengrützflecken
  m.color('#3a5a22').mat('moss'); for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4; m.save().t(Math.cos(a) * 0.24, H * 0.9 - (i & 1) * 0.06, Math.sin(a) * 0.24).rx(0.1 * i); ebEllip(m, 0.1, 0.025, 0.08, { seg: 7, rings: 3 }); m.restore(); }
});
regMesh('cs_sw_top', (m) => { // Aufsatz: kleine Pilze, Schilf, Blätter
  m.save().t(-0.1, 0, 0.05); ebShroom(m, 0.13, 0.11, { cap: '#c03a3a', spots: 5, stem: '#efe4cc' }); m.restore();
  m.save().t(0.16, -0.02, -0.08).rz(-0.2); ebShroom(m, 0.08, 0.08, { cap: '#d89a3a', spots: 3, stem: '#efe4cc' }); m.restore();
  m.color('#5a8a2e').mat('leaf').wind(0.8);
  for (let i = 0; i < 5; i++) { const a = i * 1.3; m.save().t(0.05 + Math.cos(a) * 0.12, -0.02, Math.sin(a) * 0.12).ry(a).rx(-0.5 - (i % 2) * 0.3); m.blade(0.05, 0.3 + (i % 3) * 0.06, 0.12); m.restore(); }
  m.wind(0).color('#6a4a2a').mat('wood'); m.save().t(0.14, -0.02, 0.1).rx(0.1); m.cyl(0.008, 0.008, 0.38, 5); m.color('#4a2e1a'); m.save().t(0, 0.28, 0); m.cyl(0.03, 0.03, 0.12, 7); m.restore(); m.restore();
});
regMesh('cs_sw_eye', (m) => csSlimeEye(m, 0.1));
regMesh('cs_sw_mouth', (m) => {
  m.color('#1e3016').mat('smooth');
  m.tube(ebBez([-0.1, 0, 0], [0, -0.05, 0.02], [0.1, 0, 0], 6), (t) => 0.012 * Math.sin(Math.PI * t) + 0.004, 5);
});
function csSlimeBase(P, pre, R, H, eyeX, eyeY, opts = {}) {
  const eP = csBlobFront(R, H, eyeX, eyeY);
  const parts = [
    { n: 'root', piv: [0, 0, 0] },
    { n: 'body', p: 'root', mesh: pre + 'body' },
    { n: 'eyeL', p: 'body', piv: [-eP[0], eP[1], eP[2]], mesh: pre + 'eye', mr: [-0.1, 0.0, 0] },
    { n: 'eyeR', p: 'body', piv: [eP[0], eP[1], eP[2]], mesh: pre + 'eye', mr: [-0.1, 0.0, 0] },
  ];
  return parts;
}
function csSchleimDef() {
  const { R, H } = CS_SW, P = csSlimeBase({}, 'cs_sw_', R, H, 0.2, 0.52);
  const mp = csBlobFront(R, H, 0, 0.3);
  P.push({ n: 'mouth', p: 'body', piv: [0, mp[1], mp[2] * 1.0], mesh: 'cs_sw_mouth' });
  P.push({ n: 'top', p: 'body', piv: [0, H * 0.93, 0], mesh: 'cs_sw_top' });
  return ebDef('cs_slime', P, { height: 1.0, hop: 0.45 });
}
ENEMY_MODELS.schleim = csSchleimDef;
ENEMY_MODELS.schleim_klein = csSchleimDef;

// ----- Giftspucker: gelbgrüner Säureschleim mit Pusteln und grossem Maul -----
const CS_GS = { R: 0.5, H: 0.9 };
regMesh('cs_gs_body', (m) => {
  const { R, H } = CS_GS;
  m.color('#a8c640').mat('slime');
  csBlob(m, R, H, '#5a7a1c', '#a8c43a', { seed: 11, em: 0.08 });
  csGelShine(m, R, H, 2);
  // Giftpusteln: violett mit leuchtender Spitze
  const pu = [[0.36, 0.55, 0.32, 0.11], [-0.4, 0.5, 0.24, 0.09], [0.0, 0.84, -0.26, 0.13], [0.4, 0.38, -0.26, 0.08], [-0.32, 0.72, -0.2, 0.08], [0.22, 0.8, 0.26, 0.07]];
  for (const [x, y, z, r] of pu) {
    m.save().t(x, y, z).ry(Math.atan2(x, z)).rx(-0.4);
    m.color('#7a3a98', 0.35).mat('slime'); ebEllip(m, r, r, r * 0.85, { seg: 9, rings: 6 });
    m.color('#e8ff70', 1.4).mat(-1); m.save().t(0, r * 0.2, r * 0.7); ebEllip(m, r * 0.38, r * 0.38, r * 0.2, { seg: 6, rings: 4 }); m.restore();
    m.restore();
  }
  // Tropfen am Boden-Rand
  m.color('#b8d850', 0.2).mat('slime');
  for (const [x, z] of [[0.38, 0.3], [-0.42, 0.1], [0.1, -0.5]]) { m.save().t(x, 0.0, z); ebEllip(m, 0.1, 0.03, 0.09, { seg: 8, rings: 3 }); m.restore(); }
});
regMesh('cs_gs_eye', (m) => csSlimeEye(m, 0.085, { pupil: '#3a1a00' }));
regMesh('cs_gs_mouth', (m) => { // Maulhöhle mit Zunge und Giftfaden, Ursprung in der Maulmitte, schaut nach +z
  m.color('#2a0e3a').mat('smooth'); m.save().t(0, 0, -0.02); ebEllip(m, 0.17, 0.12, 0.08, { seg: 12, rings: 8 }); m.restore();
  m.color('#c03a7a').mat('skin'); m.save().t(0, -0.06, 0.02).rx(-0.3); ebEllip(m, 0.09, 0.03, 0.09, { seg: 8, rings: 4 }); m.restore();
  m.color('#e8ffe0').mat('bone'); for (const s2 of [-0.1, -0.035, 0.035, 0.1]) { m.save().t(s2, 0.1, 0.03).rx(Math.PI); m.cone(0.016, 0.05, 4); m.restore(); }
  m.color('#b8e848', 0.9).mat('slime'); m.tube([[0.05, -0.1, 0.05], [0.055, -0.19, 0.06], [0.05, -0.26, 0.055]], (t) => 0.014 * (1 - t * 0.6), 5);
  m.save().t(0.05, -0.27, 0.055); m.sphere(0.025, { seg: 6, rings: 4 }); m.restore();
});
regMesh('cs_gs_crest', (m) => { // Giftkamm auf dem Kopf
  m.color('#5a2a78', 0.3).mat('slime');
  for (let i = 0; i < 4; i++) { m.save().t((i - 1.5) * 0.09, 0, -0.02 + Math.abs(i - 1.5) * 0.04).rz((i - 1.5) * -0.2); m.cone(0.045, 0.2 + (i === 1 || i === 2) * 0.1, 6); m.restore(); }
  m.color('#e8ff70', 1.8).mat(-1); for (let i = 0; i < 4; i++) { m.save().t((i - 1.5) * 0.09 + (i - 1.5) * 0.03, 0.2 + (i === 1 || i === 2) * 0.1, -0.02 + Math.abs(i - 1.5) * 0.04); m.sphere(0.02, { seg: 5, rings: 3 }); m.restore(); }
});
function csGiftspuckerDef() {
  const { R, H } = CS_GS, P = csSlimeBase({}, 'cs_gs_', R, H, 0.17, 0.62);
  const mp = csBlobFront(R, H, 0, 0.34);
  P.push({ n: 'mouth', p: 'body', piv: [0, mp[1], mp[2] * 0.98], mesh: 'cs_gs_mouth' });
  P.push({ n: 'top', p: 'body', piv: [0, H * 0.96, -0.02], mesh: 'cs_gs_crest' });
  return ebDef('cs_slime', P, { height: 1.0, hop: 0.35, puff: 1 });
}
ENEMY_MODELS.giftspucker = csGiftspuckerDef;

// ----- Glutling: Lavaschleim mit Kruste, glühenden Rissen und Flammenschopf -----
const CS_GL = { R: 0.46, H: 0.82 };
regMesh('cs_gl_body', (m) => {
  const { R, H } = CS_GL;
  m.color('#2a1812').mat('lava');
  csBlob(m, R, H, '#ff7a1a', '#3a1c14', { seed: 2, em: 0, col: (u, v, p, c) => {
    // dunkle Kruste oben, Glut in den Rissen und nahe dem Boden
    const crack = Math.abs(ebBlot(p, 4.5, 8) - 0.5) + Math.abs(ebBlot(p, 9, 3) - 0.5) * 0.35;
    const hot = (1 - ebSS(0.0, 0.3, v)) * 0.8 + (crack < 0.055 ? 1 : 0);
    const crust = ebMix(hexRGB('#2a1812'), hexRGB('#58301e'), ebBlot(p, 7, 4));
    if (hot > 0.55) { const g = ebMix(hexRGB('#e03a08'), hexRGB('#ff9a30'), clamp(hot - 0.5, 0, 1)); return [g[0], g[1], g[2], 0.9 + hot * 0.5]; }
    return [crust[0], crust[1], crust[2], 0.02];
  } });
  // glühende Brocken
  m.color('#ffb040', 1.8).mat(-1);
  for (const [x, y, z] of [[0.3, 0.3, 0.3], [-0.34, 0.45, 0.12], [0.1, 0.7, -0.26]]) { m.save().t(x, y, z); ebEllip(m, 0.06, 0.04, 0.05, { seg: 6, rings: 4 }); m.restore(); }
  // Lavatropfen am Rand
  m.color('#ff8a20', 1.6).mat('lava');
  for (const [x, z] of [[0.4, 0.28], [-0.4, 0.2], [0.05, -0.48]]) { m.save().t(x, 0.0, z); ebEllip(m, 0.09, 0.03, 0.08, { seg: 8, rings: 3 }); m.restore(); }
});
regMesh('cs_gl_eye', (m) => { // wütender, leuchtender Schlitz
  m.color('#fff0b0', 2.0).mat(-1); m.save().rz(0.0); ebEllip(m, 0.085, 0.05, 0.03, { seg: 8, rings: 5 }); m.restore();
  m.color('#3a0a00', 0).mat(-1); m.save().t(0, -0.005, 0.02); ebEllip(m, 0.03, 0.04, 0.02, { seg: 6, rings: 4 }); m.restore();
});
regMesh('cs_gl_flame', (m) => {
  ebFlame(m, 0.5, 0.38, { cards: 4, k: 7, seed: 3, colB: '#fff4b0', colM: '#ff9a20', colT: '#d02808', em: 2.2, wind: 0.8 });
  m.save().t(0.12, 0.04, 0.06); ebFlame(m, 0.3, 0.22, { cards: 3, k: 5, seed: 7, colB: '#ffe080', colM: '#ff7a10', colT: '#c02008', em: 2.0, wind: 0.8 }); m.restore();
});
regMesh('cs_gl_hot', (m) => { // Überhitzungshülle (nur beim Zünden sichtbar)
  m.color('#fff0b0', 1.6).mat(-1); ebSurf(m, 14, 10, csBlobF(CS_GL.R * 1.06, CS_GL.H * 1.04, 0.0), { out: () => [0, CS_GL.H * 0.45, 0] });
});
function csGlutlingDef() {
  const { R, H } = CS_GL, P = csSlimeBase({}, 'cs_gl_', R, H, 0.16, 0.55);
  P[2].mr = [-0.1, 0, 0.35]; P[3].mr = [-0.1, 0, -0.35];
  P.push({ n: 'top', p: 'body', piv: [0, H * 0.96, 0], mesh: 'cs_gl_flame' });
  P.push({ n: 'hot', p: 'body', mesh: 'cs_gl_hot' });
  return ebDef('cs_slime', P, { height: 0.9, hop: 0.5, fire: 1 });
}
ENEMY_MODELS.glutling = csGlutlingDef;

ANIMS.cs_slime = (rig, s) => {
  const d = rig.def, st = ebSt(rig, s), t = (s.t || 0) + st.seed, w = s.walk || 0, A = ebAtk(rig, s);
  const fuse = s.fuse || 0, aim = s.aim || 0, cast = s.cast || 0, dead = s.dead || 0;
  const hop = Math.abs(Math.sin((s.phase || 0) * 0.8)) * w, air = s.air ? 1 : 0;
  const jump = hop * (d.hop || 0.4) + (A ? Math.sin(A.p * Math.PI) * 0.7 : 0) + air * 0.1;
  const squash = A ? (A.wind * (1 - A.strike)) : 0;
  const charge = Math.max(aim, cast);
  const idle = Math.sin(t * 3.6) * 0.035;
  setPos(rig, 'root', 0, jump, 0);
  // Gestauchter Körper am Boden (flach), gestreckt in der Luft
  const bs = 1 + idle - squash * 0.12 + hop * 0.04 + charge * (d.puff ? 0.18 : 0.06) + fuse * 0.35 + (fuse > 0 ? Math.sin(t * 40) * 0.03 * fuse : 0);
  setScl(rig, 'body', bs * (1 - Math.min(1, dead) * 0.9));
  setRot(rig, 'body', Math.sin(t * 2.1) * 0.03 + Math.sin((s.phase || 0) * 0.8) * 0.07 * w, 0, Math.sin(t * 2.7) * 0.03 + Math.cos((s.phase || 0) * 0.8) * 0.05 * w);
  const wob = Math.sin(t * 4.3 + 1) * 0.08 + hop * 0.12 + charge * 0.12;
  setScl(rig, 'top', 1 + wob); setPos(rig, 'top', 0, wob * 0.05, 0);
  setRot(rig, 'top', Math.sin(t * 2.2) * 0.08, t * 0.0, Math.sin(t * 1.7) * 0.08);
  // Blinzeln + Blick
  const blink = (Math.sin(t * 0.9 + st.seed) > 0.985 || (s.hurt || 0) > 0.3) ? 0.15 : 1;
  setScl(rig, 'eyeL', blink); setScl(rig, 'eyeR', blink);
  setScl(rig, 'mouth', d.puff ? 0.85 + charge * 0.9 + (A ? A.wind * 0.5 : 0) : 1 + squash * 0.5);
  if (d.fire) { setScl(rig, 'hot', fuse > 0 ? 0.5 + fuse * 0.7 + Math.sin(t * 40) * 0.08 : 0.001); setScl(rig, 'top', (1 + wob + Math.sin(t * 17) * 0.1) * (1 + fuse * 1.5)); }
  if (s.hurt > 0) addRot(rig, 'body', -0.25 * s.hurt, 0, 0.15 * s.hurt);
  // Funken des Glutlings, Giftdampf des Spuckers
  if (ebFxOk(rig) && !dead) {
    if (d.fire && ebEvery(st, 'sp', 5 + fuse * 40) > 0) { const p = ebWorld(rig, 'top', 0, 0.35, 0); if (p) FX.add({ x: p[0], y: p[1], z: p[2], vx: rnd.range(-0.8, 0.8), vy: rnd.range(1, 2.4), vz: rnd.range(-0.8, 0.8), life: rnd.range(0.3, 0.7), size: 0.05, size2: 0, col: [1, 0.6, 0.15], add: true }); }
    if (d.fire) { const p = ebWorld(rig, 'body', 0, 0.5, 0); if (p) ebLight(rig, p[0], p[1], p[2], 2.6 + fuse * 3, 1.0 + fuse, 0.4 + fuse * 0.2, 0.1); }
  }
};

// ---------------------------------------------------------------------
// GEISTER
// ---------------------------------------------------------------------
const CS_SPL = { robe: '#3a2c68', robe2: '#6a4aa8', hood: '#54408c', eye: '#ff90ff', crys: '#c070ff', crys2: '#ffb0ff', trim: '#8a6ad0' };
regMesh('cs_spl_robe', (m) => { // schwebende Robe, Ursprung = Körpermitte
  const c1 = hexRGB(CS_SPL.robe), c2 = hexRGB(CS_SPL.robe2);
  m.color(CS_SPL.robe).mat('robe');
  const RP = [[0, 0.46], [0.25, 0.4], [0.5, 0.27], [0.75, 0.26], [0.88, 0.31], [0.96, 0.2], [1, 0.1]];
  ebSurf(m, 16, 12, (u, v) => { // v: 0 Saum unten -> 1 Hals
    const a = u * TAU, y = -0.62 + v * 1.12; let r = 0.1;
    for (let i = 0; i < RP.length - 1; i++) if (v >= RP[i][0] && v <= RP[i + 1][0]) { const k = (v - RP[i][0]) / (RP[i + 1][0] - RP[i][0]); r = lerp(RP[i][1], RP[i + 1][1], k * k * (3 - 2 * k)); }
    if (v < 0.1) r += 0.04 * Math.sin(a * 7) * (1 - v / 0.1);
    return [Math.cos(a) * r, y, Math.sin(a) * r * 0.8];
  }, { out: () => [0, 0, 0], col: (u, v, p) => {
    let c = ebMix(c1, c2, ebSS(0.2, 1.0, v) * 0.6 + ebBlot(p, 4, 3) * 0.3);
    const fold = 0.85 + 0.15 * Math.sin(u * TAU * 7);
    c = ebMul(c, fold * (0.55 + 0.45 * ebSS(0, 0.35, v)));
    if (v < 0.1) return [c[0], c[1], c[2], 0.5 * (1 - v / 0.1)];
    return c;
  }, ao: (u, v) => 0.6 + 0.4 * ebSS(0, 0.5, v) });
  // Gürtel mit Kristallschnalle
  m.color(CS_SPL.trim).mat('gold'); m.save().t(0, -0.04, 0); m.torus(0.285, 0.022, 14, 5); m.restore();
  m.color(CS_SPL.crys, 1.2).mat('crystal'); m.save().t(0, -0.04, 0.24).rx(Math.PI / 2); m.crystal(0.05, 0.1, { seg: 5 }); m.restore();
  // Brustkristall
  m.color(CS_SPL.crys2, 1.8).mat('crystal'); m.save().t(0, 0.2, 0.26).rx(Math.PI / 2 - 0.2); m.cone(0.06, 0.14, 6, { flat: true }); m.save().rx(Math.PI); m.cone(0.06, 0.1, 6, { flat: true }); m.restore(); m.restore();
});
regMesh('cs_spl_hem', (m) => { // zerfetzter Saum aus Fetzen und Kristallsplittern, hängt von y=0 nach unten
  m.color(CS_SPL.robe).mat('robe').wind(0.9);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.save().t(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.2).ry(-a + Math.PI / 2); m.card(0.14, 0.3 + (i % 3) * 0.1, { bend: 0.2 }); m.restore(); }
  m.wind(0).color(CS_SPL.crys, 1.0).mat('crystal');
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; m.save().t(Math.cos(a) * 0.2, -0.08, Math.sin(a) * 0.16).rx(Math.PI + Math.sin(a) * 0.3).rz(Math.cos(a) * 0.3); m.crystal(0.035, 0.14 + (i & 1) * 0.07, { seg: 5 }); m.restore(); }
});
regMesh('cs_spl_head', (m) => { // Kapuze mit Leerengesicht
  m.color(CS_SPL.hood).mat('robe');
  m.lathe([[0.0, -0.14], [0.17, -0.12], [0.22, -0.02], [0.21, 0.1], [0.14, 0.2], [0.05, 0.26], [0, 0.27]], 14);
  m.color(CS_SPL.robe2); m.save().t(0, 0.05, 0.04).s(1, 1.1, 1); m.torus(0.17, 0.035, 12, 5); m.restore();
  m.color('#08040e').mat(-1); m.save().t(0, 0.04, 0.13); ebEllip(m, 0.14, 0.16, 0.11, { seg: 12, rings: 8 }); m.restore();
  for (const s2 of [-1, 1]) { m.color(CS_SPL.eye, 2.6).mat(-1); m.save().t(s2 * 0.065, 0.07, 0.215).rz(s2 * -0.3); ebEllip(m, 0.045, 0.022, 0.02, { seg: 8, rings: 4 }); m.restore(); }
  // Kristallhörner
  m.color(CS_SPL.crys, 1.0).mat('crystal');
  for (const s2 of [-1, 1]) { m.save().t(s2 * 0.15, 0.2, -0.02).rz(-s2 * 0.6).rx(-0.2); m.crystal(0.04, 0.22, { seg: 5 }); m.restore(); }
  m.save().t(0, 0.26, -0.03).rx(-0.3); m.crystal(0.045, 0.2, { seg: 5 }); m.restore();
});
regMesh('cs_spl_arm', (m) => { // Ärmel + Klauenhand, Ursprung Schulter, hängt nach unten
  m.color(CS_SPL.robe).mat('robe');
  m.sphere(0.075, { seg: 8, rings: 5 });
  m.lathe([[0.075, 0], [0.085, -0.15], [0.09, -0.3], [0.15, -0.5], [0.13, -0.56], [0.0, -0.56]], 10);
  m.color(CS_SPL.trim).mat('gold'); m.save().t(0, -0.53, 0).s(1, 0.3, 1); m.torus(0.135, 0.02, 10, 4); m.restore();
  m.color('#9a88c0').mat('skin'); m.save().t(0, -0.6, 0); ebEllip(m, 0.05, 0.06, 0.04, { seg: 8, rings: 5 }); m.restore();
  m.color(CS_SPL.crys2, 1.2).mat('crystal');
  for (let i = -1; i <= 1; i++) { m.save().t(i * 0.032, -0.64, 0.015).rx(Math.PI - 0.25).rz(i * 0.2); m.crystal(0.014, 0.1 + (i === 0) * 0.03, { seg: 4 }); m.restore(); }
});
regMesh('cs_spl_shard', (m) => { m.color(CS_SPL.crys, 1.2).mat('crystal'); m.crystal(0.05, 0.22, { seg: 5 }); m.color(CS_SPL.crys2, 1.8); m.save().t(0, 0.2, 0); m.cone(0.025, 0.05, 5); m.restore(); });
function csSplitterlingDef() {
  const P = [
    { n: 'root', piv: [0, 0.95, 0] },
    { n: 'robe', p: 'root', mesh: 'cs_spl_robe' },
    { n: 'tatter', p: 'root', piv: [0, -0.55, 0], mesh: 'cs_spl_hem' },
    { n: 'head', p: 'root', piv: [0, 0.5, 0.03], mesh: 'cs_spl_head' },
    { n: 'armL', p: 'root', piv: [-0.33, 0.38, 0], mesh: 'cs_spl_arm' },
    { n: 'armR', p: 'root', piv: [0.33, 0.38, 0], mesh: 'cs_spl_arm', ms: [-1, 1, 1] },
    { n: 'handL', p: 'armL', piv: [0, -0.6, 0] },
    { n: 'handR', p: 'armR', piv: [0, -0.6, 0] },
    { n: 'orbit', p: 'root', piv: [0, 0.15, 0] },
  ];
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; P.push({ n: 'shard' + i, p: 'orbit', piv: [Math.cos(a) * 0.62, Math.sin(i * 2.1) * 0.12, Math.sin(a) * 0.62], mesh: 'cs_spl_shard', mr: [0.5 * Math.cos(a), -a, 0.6] }); }
  return ebDef('cs_wraith', P, { height: 1.8, bob: 0.12 });
}
ENEMY_MODELS.splitterling = csSplitterlingDef;

// ----- Irrlicht: leuchtende Flamme mit Gesicht, Ring und Funken -----
regMesh('cs_ir_core', (m) => {
  m.color('#e8fcff', 3.0).mat(-1); m.sphere(0.2, { seg: 14, rings: 10 });
  m.color('#7ad8ff', 1.4).mat('glow'); m.sphere(0.27, { seg: 14, rings: 10 });
  // Gesicht
  m.color('#10304a', 0).mat(-1);
  for (const s2 of [-1, 1]) { m.save().t(s2 * 0.085, 0.03, 0.235).rz(s2 * 0.2); ebEllip(m, 0.036, 0.055, 0.03, { seg: 8, rings: 5 }); m.restore(); }
  m.save().t(0, -0.07, 0.25); ebEllip(m, 0.05, 0.022, 0.025, { seg: 8, rings: 4 }); m.restore();
  m.color('#ffffff', 2.5).mat(-1); for (const s2 of [-1, 1]) { m.save().t(s2 * 0.085 + 0.012, 0.05, 0.255); m.sphere(0.012, { seg: 5, rings: 3 }); m.restore(); }
});
regMesh('cs_ir_tail', (m) => { // Flammenschweif nach unten
  m.save().s(1, -1, 1);
  ebFlame(m, 0.75, 0.4, { cards: 5, k: 8, seed: 4, colB: '#e8ffff', colM: '#60d0ff', colT: '#2a58ff', em: 2.2, wind: 0.9 });
  m.restore();
});
regMesh('cs_ir_flick', (m) => { ebFlame(m, 0.34, 0.2, { cards: 3, k: 5, seed: 9, colB: '#ffffff', colM: '#90e8ff', colT: '#3a70ff', em: 2.4, wind: 0.9 }); });
regMesh('cs_ir_ring', (m) => {
  m.color('#9ae8ff', 1.6).mat('glow'); m.torus(0.4, 0.018, 20, 5);
  m.color('#ffffff', 2.4).mat(-1); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.save().t(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4); m.sphere(0.04, { seg: 6, rings: 4 }); m.restore(); }
});
function csIrrlichtDef() {
  const P = [
    { n: 'root', piv: [0, 0.65, 0] },
    { n: 'body', p: 'root', mesh: 'cs_ir_core' },
    { n: 'tatter', p: 'root', piv: [0, -0.12, -0.02], mesh: 'cs_ir_tail' },
    { n: 'orbit', p: 'root', mesh: 'cs_ir_ring' },
    { n: 'flickA', p: 'root', piv: [0.06, 0.18, -0.02], mesh: 'cs_ir_flick', mr: [0, 0, -0.4] },
    { n: 'flickB', p: 'root', piv: [-0.08, 0.17, 0], mesh: 'cs_ir_flick', mr: [0, 0, 0.5], ms: 0.8 },
  ];
  return ebDef('cs_wraith', P, { height: 1.2, bob: 0.2, wisp: 1 });
}
ENEMY_MODELS.irrlicht = csIrrlichtDef;

ANIMS.cs_wraith = (rig, s) => {
  const d = rig.def, st = ebSt(rig, s), t = (s.t || 0) + st.seed, A = ebAtk(rig, s), dead = s.dead || 0;
  const cast = Math.max(s.cast || 0, s.aim || 0), w = s.walk || 0;
  const up = Math.max(cast, A ? Math.sin(A.p * Math.PI) : 0);
  setPos(rig, 'root', 0, Math.sin(t * 2) * (d.bob || 0.12) + (d.wisp ? 0 : 0.1), 0);
  setRot(rig, 'root', 0.12 * w + (d.wisp ? 0 : -up * 0.15), Math.sin(t * 0.7) * 0.15, Math.sin(t * 1.3) * 0.05);
  setRot(rig, 'tatter', Math.sin(t * 3.2) * 0.14, Math.sin(t * 1.1) * 0.2, Math.cos(t * 2.6) * 0.14);
  setRot(rig, 'robe', Math.sin(t * 1.9) * 0.03, 0, Math.sin(t * 1.6) * 0.03);
  setRot(rig, 'head', -0.1 * up + Math.sin(t * 1.5) * 0.04, Math.sin(t * 0.9) * 0.18 * (1 - up), 0);
  setRot(rig, 'armL', -0.5 - up * 1.9 + Math.sin(t * 2) * 0.15, 0, -0.18 - up * 0.35);
  setRot(rig, 'armR', -0.5 - up * 1.9 + Math.cos(t * 2) * 0.15, 0, 0.18 + up * 0.35);
  // Kristallsplitter / Funken kreisen, bei Zauber schneller und enger
  setRot(rig, 'orbit', 0, t * (1.2 + cast * 3.5), d.wisp ? Math.sin(t * 1.7) * 0.3 : 0);
  setScl(rig, 'orbit', 1 - cast * 0.15);
  for (let i = 0; i < 5; i++) addRot(rig, 'shard' + i, Math.sin(t * 2 + i) * 0.2, 0, 0);
  if (d.wisp) {
    const pulse = 1 + Math.sin(t * 6) * 0.06 + cast * 0.3;
    setScl(rig, 'body', pulse);
    setScl(rig, 'flickA', 0.85 + Math.sin(t * 13) * 0.15 + cast * 0.3); setScl(rig, 'flickB', 0.85 + Math.sin(t * 11 + 2) * 0.15);
    setRot(rig, 'flickA', Math.sin(t * 5) * 0.2, 0, -0.4); setRot(rig, 'flickB', Math.sin(t * 4.3) * 0.2, 0, 0.5);
    if (ebFxOk(rig) && !dead) {
      if (ebEvery(st, 'sp', 8) > 0) { const p = ebWorld(rig, 'body', rnd.range(-0.2, 0.2), -0.2, rnd.range(-0.2, 0.2)); if (p) FX.add({ x: p[0], y: p[1], z: p[2], vx: rnd.range(-0.3, 0.3), vy: -rnd.range(0.2, 0.8), vz: rnd.range(-0.3, 0.3), life: rnd.range(0.5, 1.0), size: 0.07, size2: 0, col: [0.5, 0.85, 1], add: true }); }
      const p = ebWorld(rig, 'body', 0, 0, 0); if (p) ebLight(rig, p[0], p[1], p[2], 4.2 + cast * 2, 0.4, 0.8, 1.0);
    }
  } else if (ebFxOk(rig) && !dead && ebEvery(st, 'sp', 4) > 0) {
    const p = ebWorld(rig, 'orbit', rnd.range(-0.6, 0.6), rnd.range(-0.2, 0.3), rnd.range(-0.6, 0.6)); if (p) FX.add({ x: p[0], y: p[1], z: p[2], vy: 0.3, life: 0.6, size: 0.06, size2: 0, col: [0.85, 0.5, 1], add: true });
  }
  if (dead > 0) { const k = Math.min(dead, 1); setScl(rig, 'root', Math.max(0.01, 1 - k * 0.95)); setRot(rig, 'root', 0, k * 7, 0); }
  if (s.hurt > 0) addRot(rig, 'root', -0.25 * s.hurt, 0, 0);
};

// ---------------------------------------------------------------------
// SPAWNER (ortsfest, animiert)
// ---------------------------------------------------------------------
function csCrystal(m, r, h, cBase, cTip, em0, em1, seed = 1) {
  // sechseckiger Kristall mit Spitze, Farbverlauf nach oben, Ursprung unten-mittig
  const a = hexRGB(cBase), b = hexRGB(cTip), seg = 6;
  const prof = [[0, 0, 0.0], [r, h * 0.05, 0.1], [r * 0.95, h * 0.62, 0.55], [r * 0.45, h * 0.86, 0.85], [0.0, h, 1.0]];
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, P0 = prof[k], P1 = prof[k + 1];
    const q = (aa, P) => [Math.cos(aa) * P[0] * (1 + 0.06 * Math.sin(aa * 3 + seed)), P[1], Math.sin(aa) * P[0] * (1 + 0.06 * Math.sin(aa * 3 + seed))];
    const cc = (P) => { const c = ebMix(a, b, P[2] * (0.85 + 0.15 * Math.sin(i * 2.3 + seed))); return [c[0], c[1], c[2], lerp(em0, em1, P[2])]; };
    m.triFlat(q(a0, P0), q(a0, P1), q(a1, P1), [0, 0], [0, 1], [1, 1], [cc(P0), cc(P1), cc(P1)]);
    if (k < prof.length - 2) m.triFlat(q(a0, P0), q(a1, P1), q(a1, P0), [0, 0], [1, 1], [1, 0], [cc(P0), cc(P1), cc(P0)]);
  }
}
regMesh('cs_vk_base', (m) => { // geborstener Sockel mit Dornenwurzeln
  m.color('#2e2236').mat('stone'); m.rock(1.0, { seed: 3, sy: 0.38, noise: 0.5 });
  m.color('#3e2e4a'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4; m.save().t(Math.cos(a) * 0.85, 0.02, Math.sin(a) * 0.85).ry(a); m.rock(0.28 + (i & 1) * 0.1, { seed: i + 5, sy: 0.7 }); m.restore(); }
  // dunkle Dornenranken am Boden
  m.color('#241630').mat('bark');
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2, r2 = 1.45 + (i % 3) * 0.2; m.tube([[Math.cos(a) * 0.6, 0.2, Math.sin(a) * 0.6], [Math.cos(a + 0.2) * (r2 * 0.75), 0.18, Math.sin(a + 0.2) * (r2 * 0.75)], [Math.cos(a + 0.35) * r2, 0.05, Math.sin(a + 0.35) * r2]], (t) => 0.07 * (1 - t) + 0.01, 5); }
  m.color('#c060ff', 1.0).mat(-1);
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2, r2 = 1.0 + (i % 3) * 0.12; m.save().t(Math.cos(a + 0.1) * r2, 0.2, Math.sin(a + 0.1) * r2); ebEllip(m, 0.05, 0.015, 0.14, { seg: 6, rings: 3 }); m.restore(); }
  // kleine Kristallkeime im Sockel
  m.mat('crystal'); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 1.1; m.save().t(Math.cos(a) * 0.6, 0.12, Math.sin(a) * 0.6).rz(Math.cos(a) * 0.5).rx(Math.sin(a) * 0.5); csCrystal(m, 0.08, 0.3 + (i & 1) * 0.12, '#5a2a8a', '#d890ff', 0.4, 1.4, i); m.restore(); }
});
regMesh('cs_vk_main', (m) => { csCrystal(m, 0.5, 2.5, '#4a1a7a', '#f0b0ff', 0.5, 2.1, 1); });
regMesh('cs_vk_side', (m) => { csCrystal(m, 0.3, 1.5, '#5a2090', '#e090ff', 0.5, 1.9, 2); });
regMesh('cs_vk_core', (m) => { m.color('#ffe0ff', 3.0).mat(-1); m.sphere(0.22, { seg: 10, rings: 8 }); m.color('#e070ff', 1.5).mat('glow'); m.sphere(0.34, { seg: 10, rings: 8 }); });
regMesh('cs_vk_shard', (m) => { csCrystal(m, 0.08, 0.36, '#6a30a0', '#ffc0ff', 0.8, 2.2, 4); });
function csVerderbniskristallDef() {
  const P = [
    { n: 'root', piv: [0, 0, 0] },
    { n: 'base', p: 'root', mesh: 'cs_vk_base' },
    { n: 'c1', p: 'root', piv: [0, 0.3, 0], mesh: 'cs_vk_main' },
    { n: 'c2', p: 'root', piv: [0.55, 0.25, 0.25], mesh: 'cs_vk_side', mr: [0.15, 0, -0.35] },
    { n: 'c3', p: 'root', piv: [-0.5, 0.25, -0.3], mesh: 'cs_vk_side', mr: [-0.2, 0, 0.4], ms: 0.9 },
    { n: 'c4', p: 'root', piv: [-0.2, 0.25, 0.55], mesh: 'cs_vk_side', mr: [0.4, 0, 0.2], ms: 0.7 },
    { n: 'core', p: 'root', piv: [0, 1.5, 0], mesh: 'cs_vk_core' },
    { n: 'orbit', p: 'root', piv: [0, 1.5, 0] },
  ];
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; P.push({ n: 'shard' + i, p: 'orbit', piv: [Math.cos(a) * 1.0, Math.sin(i * 1.7) * 0.45, Math.sin(a) * 1.0], mesh: 'cs_vk_shard', mr: [Math.cos(a) * 0.6, -a, 0.4] }); }
  return ebDef('cs_spawner', P, { height: 3.2, orbitY: 1.5, pulse: 1 });
}
ENEMY_MODELS.verderbniskristall = csVerderbniskristallDef;

regMesh('cs_nest_base', (m) => { // Reisignest aus Ästen, Moos und Lehm mit Knochen
  m.color('#5a4630').mat('dirt'); m.save().s(1, 0.4, 1); m.sphere(0.8, { seg: 12, rings: 6, hemi: true, noise: 0.25, seed: 2 }); m.restore();
  m.color('#6a4a2c').mat('wood');
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399, r = 0.78 + (i % 4) * 0.06, y = 0.12 + (i % 5) * 0.09, L = 0.55 + (i % 3) * 0.2;
    m.save().t(Math.cos(a) * r, y, Math.sin(a) * r).ry(-a + Math.PI / 2 + (i % 2 ? 0.3 : -0.3)).rz(Math.PI / 2 + (i % 3 - 1) * 0.15).t(0, -L / 2, 0);
    m.color(i % 3 ? '#6a4a2c' : '#8a6a42'); m.cyl(0.04, 0.03, L, 5);
    m.restore();
  }
  m.color('#4a7a2a').mat('moss'); for (let i = 0; i < 7; i++) { const a = i * 0.9; m.save().t(Math.cos(a) * 0.9, 0.34 + (i & 1) * 0.06, Math.sin(a) * 0.9); ebEllip(m, 0.18, 0.07, 0.16, { seg: 7, rings: 4 }); m.restore(); }
  m.color('#e6dcc0').mat('bone');
  for (const [a, r] of [[0.5, 0.9], [2.3, 0.95], [4.1, 0.88]]) { m.save().t(Math.cos(a) * r, 0.42, Math.sin(a) * r).ry(a).rz(0.9); m.cyl(0.035, 0.03, 0.4, 5); m.save().t(0, 0.4, 0); m.sphere(0.05, { seg: 6, rings: 4 }); m.restore(); m.restore(); }
  // Schleimfäden
  m.color('#9ad050', 0.4).mat('slime');
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.5; m.tube([[Math.cos(a) * 0.5, 0.36, Math.sin(a) * 0.5], [Math.cos(a) * 0.62, 0.5, Math.sin(a) * 0.62], [Math.cos(a + 0.2) * 0.74, 0.3, Math.sin(a + 0.2) * 0.74]], 0.018, 5); }
});
regMesh('cs_nest_egg', (m) => { // fleckiges, leuchtendes Ei, Ursprung unten
  const a = hexRGB('#c8b888'), b = hexRGB('#78b040');
  ebSurf(m, 12, 10, (u, v) => { const th = v * Math.PI, rr = 0.2 * Math.sin(th) * (1 + 0.15 * Math.cos(th)); return [Math.cos(u * TAU) * rr, 0.2 - 0.27 * Math.cos(th), Math.sin(u * TAU) * rr]; },
    { out: () => [0, 0.2, 0], col: (u, v, p) => { const n = ebBlot(p, 10, 6); const sp = n > 0.6; const c = sp ? hexRGB('#4a8a2a') : ebMix(a, b, ebSS(0.4, 1, 1 - v) * 0.5); return [c[0], c[1], c[2], sp ? 0.7 : 0.1 + 0.3 * ebSS(0.5, 1, 1 - v)]; } });
  m.color('#fff8d0', 1.0).mat(-1); m.save().t(-0.06, 0.34, 0.1); ebEllip(m, 0.04, 0.02, 0.02, { seg: 6, rings: 4 }); m.restore();
});
regMesh('cs_nest_tendril', (m) => { // pulsierende Schleimranke
  m.color('#7ab040', 0.5).mat('slime'); m.tube(ebBez([0, 0, 0], [0.06, 0.25, 0], [-0.04, 0.5, 0.05], 7), (t) => 0.04 * (1 - t * 0.7) + 0.006, 6);
  m.color('#d8ff80', 1.6).mat(-1); m.save().t(-0.04, 0.5, 0.05); m.sphere(0.03, { seg: 6, rings: 4 }); m.restore();
});
function csNestDef() {
  const P = [
    { n: 'root', piv: [0, 0, 0] },
    { n: 'base', p: 'root', mesh: 'cs_nest_base' },
    { n: 'egg0', p: 'root', piv: [0.0, 0.3, 0.05], mesh: 'cs_nest_egg', ms: 1.25 },
    { n: 'egg1', p: 'root', piv: [0.3, 0.28, -0.18], mesh: 'cs_nest_egg', ms: 1.0, mr: [0.2, 0, -0.3] },
    { n: 'egg2', p: 'root', piv: [-0.28, 0.28, -0.2], mesh: 'cs_nest_egg', ms: 1.1, mr: [-0.2, 0, 0.3] },
    { n: 'tend0', p: 'root', piv: [0.4, 0.35, 0.4], mesh: 'cs_nest_tendril' },
    { n: 'tend1', p: 'root', piv: [-0.45, 0.35, 0.3], mesh: 'cs_nest_tendril', mr: [0, 2, 0] },
    { n: 'tend2', p: 'root', piv: [0.05, 0.35, -0.55], mesh: 'cs_nest_tendril', mr: [0, 4, 0] },
  ];
  return ebDef('cs_spawner', P, { height: 1.2, nest: 1 });
}
ENEMY_MODELS.nest = csNestDef;

ANIMS.cs_spawner = (rig, s) => {
  const d = rig.def, st = ebSt(rig, s), t = (s.t || 0) + st.seed, dead = s.dead || 0, e = rig.ent;
  const hot = e && e.aggro ? clamp(1 - (e.data && e.data.spawnT !== undefined ? e.data.spawnT : 3) / (d.nest ? 5 : 6), 0, 1) : 0;
  const hurt = s.hurt || 0, rate = 1.6 + hot * 5;
  if (d.pulse) {
    const pu = Math.sin(t * rate) * (0.025 + hot * 0.04);
    setScl(rig, 'c1', 1 + pu + hurt * 0.05); setScl(rig, 'c2', 1 + Math.sin(t * rate + 1.2) * 0.03); setScl(rig, 'c3', 1 + Math.sin(t * rate + 2.4) * 0.03); setScl(rig, 'c4', 1 + Math.sin(t * rate + 3.6) * 0.03);
    setScl(rig, 'core', 0.9 + Math.sin(t * rate * 1.5) * 0.15 + hot * 0.7);
    setPos(rig, 'core', 0, Math.sin(t * 1.3) * 0.08, 0); setPos(rig, 'orbit', 0, Math.sin(t * 1.3) * 0.08, 0);
    setRot(rig, 'orbit', 0, t * (0.7 + hot * 2.5), 0);
    for (let i = 0; i < 6; i++) { setRot(rig, 'shard' + i, Math.sin(t * 2 + i) * 0.35, t * 1.5 + i, 0); setPos(rig, 'shard' + i, 0, Math.sin(t * 1.6 + i * 1.3) * 0.12, 0); }
    if (ebFxOk(rig) && !dead) {
      const p = ebWorld(rig, 'core', 0, 0, 0);
      if (p) { ebLight(rig, p[0], p[1], p[2], 5 + hot * 3, 0.9 + hot * 0.4, 0.35, 1.2); if (ebEvery(st, 'sp', 3 + hot * 14) > 0) FX.add({ x: p[0] + rnd.range(-0.6, 0.6), y: p[1] + rnd.range(-1, 1), z: p[2] + rnd.range(-0.6, 0.6), vy: rnd.range(0.3, 1.0), life: rnd.range(0.7, 1.3), size: 0.09, size2: 0, col: [0.85, 0.4, 1], add: true }); }
    }
  } else if (d.nest) {
    for (let i = 0; i < 3; i++) { const k = 1 + Math.sin(t * (1.8 + hot * 4) + i * 2.1) * (0.04 + hot * 0.05) + hurt * 0.08; setScl(rig, 'egg' + i, k); setRot(rig, 'egg' + i, Math.sin(t * 7 + i * 3) * 0.04 * (0.3 + hot * 2), 0, Math.sin(t * 6.3 + i) * 0.04 * (0.3 + hot * 2)); }
    for (let i = 0; i < 3; i++) { setRot(rig, 'tend' + i, Math.sin(t * 1.5 + i * 2) * 0.25, 0, Math.cos(t * 1.8 + i) * 0.25); setScl(rig, 'tend' + i, 1 + hot * 0.4); }
    if (ebFxOk(rig) && !dead) { const p = ebWorld(rig, 'egg0', 0, 0.2, 0); if (p) { ebLight(rig, p[0], p[1] + 0.4, p[2], 2.6 + hot * 2, 0.5, 0.9, 0.2); if (ebEvery(st, 'sp', 1.5 + hot * 8) > 0) FX.add({ x: p[0] + rnd.range(-0.3, 0.3), y: p[1], z: p[2] + rnd.range(-0.3, 0.3), vy: rnd.range(0.3, 0.8), life: 0.9, size: 0.07, size2: 0, col: [0.6, 1, 0.3], add: true }); } }
  }
  if (hurt > 0) setPos(rig, 'root', Math.sin(t * 60) * 0.03 * hurt, 0, 0);
  if (dead > 0) setScl(rig, 'root', Math.max(0.01, 1 - Math.min(1, dead) * 0.95));
};
