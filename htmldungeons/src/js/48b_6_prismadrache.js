// Boss 7: Der Prismadrache – Sammler des Lichts. Vierbeiniger Drache mit indigoblauem Schuppenpanzer, hellem Bauch, Hals und Schwanz aus Gliedern,
// Prismakristall-Kamm und -Hörnern, Flügeln mit regenbogenfarbenen Kristallmembranen und leuchtendem Brustjuwel.
// Phasen: 60 % hebt ab (schwebt, schlägt mit den Flügeln), 30 % „Licht in allen Farben“ (Kristalle und Membranen wandern durch den Regenbogen).

{
  const BODY = '#5a48b4', BODY2 = '#43368c', BELLY = '#cba6f4', DARK = '#2a2060', WHITE = '#f4eeff';

  // Röhre entlang +Z mit Rückenplatten
  const seg = (m, len, r0, r1, seed, spine = 0.18) => {
    m.color(BODY).mat('scale');
    BS1.gtube(m, [[0, 0, 0], [0, 0, len * 0.5], [0, 0, len]], (t) => lerp(r0, r1, t), 12, { noise: 0.08, seed, caps: false });
    m.color(BELLY).mat('smooth'); m.save().t(0, -r0 * 0.55, len * 0.5).s(1, 0.5, 1); m.cyl(r0 * 0.7, r1 * 0.7, 0.01, 4); m.restore();
    m.color(BODY2).mat('scale'); m.save().t(0, r0 * 0.95, len * 0.5); BS1.blob(m, 0.16, spine, len * 0.42, { seg: 8, rings: 5, hemi: true }); m.restore();
    m.jitter(0.05, seed).shadeByHeight(-r0, r0, 0.3);
  };

  regMesh('b7d_becken', (m) => {
    m.color(BODY).mat('scale'); BS1.blob(m, 1.05, 1.0, 1.35, { noise: 0.06, seed: 3, seg: 18, rings: 12 });
    m.color(BELLY).mat('smooth'); m.save().t(0, -0.7, 0.05); BS1.blob(m, 0.62, 0.4, 1.1, { seg: 12, rings: 6 }); m.restore();
    m.color(BODY2).mat('scale'); for (let k = 0; k < 4; k++) { m.save().t(0, 0.95 - k * 0.02, 0.7 - k * 0.45); BS1.blob(m, 0.18, 0.2, 0.2, { seg: 6, rings: 4 }); m.restore(); }
    m.jitter(0.05, 3).shadeByHeight(-1, 1, 0.3);
  });
  regMesh('b7d_mitte', (m) => { m.color(BODY).mat('scale'); m.save().t(0, 0, 0.55); BS1.blob(m, 0.98, 0.92, 0.95, { noise: 0.06, seed: 5, seg: 16, rings: 10 }); m.restore(); m.color(BELLY).mat('smooth'); m.save().t(0, -0.62, 0.55); BS1.blob(m, 0.58, 0.36, 0.85, { seg: 10, rings: 6 }); m.restore(); m.color(BODY2).mat('scale'); m.save().t(0, 0.9, 0.55); BS1.blob(m, 0.2, 0.22, 0.4, { seg: 6, rings: 4 }); m.restore(); m.jitter(0.05, 5).shadeByHeight(-1, 1, 0.3); });
  regMesh('b7d_brust', (m) => {
    m.color(BODY).mat('scale'); m.save().t(0, 0.05, 0.55); BS1.blob(m, 1.08, 1.02, 1.3, { noise: 0.06, seed: 7, seg: 18, rings: 12 }); m.restore();
    m.color(BELLY).mat('smooth'); m.save().t(0, -0.7, 0.6); BS1.blob(m, 0.66, 0.42, 1.0, { seg: 12, rings: 6 }); m.restore();
    // Brustpanzerplatten + Fassung für das Juwel
    m.color(DARK).mat('plate'); m.save().t(0, 0.05, 1.28); m.torus(0.3, 0.07, 14, 6); m.restore();
    m.color(BODY2).mat('scale'); for (let k = 0; k < 3; k++) { m.save().t(0, 1.0 - k * 0.05, 0.9 - k * 0.45); BS1.blob(m, 0.22, 0.26, 0.24, { seg: 6, rings: 4 }); m.restore(); }
    m.jitter(0.05, 7).shadeByHeight(-1, 1, 0.3);
  });
  regMesh('b7d_juwel', (m) => { m.color(WHITE, 1.4).mat('crystal'); m.save().t(0, 0.05, 1.3); m.sphere(0.22, { seg: 8, rings: 6, sy: 1.25, flat: true }); m.restore(); m.emissive(0); });
  regMesh('b7d_hals1', (m) => seg(m, 0.95, 0.62, 0.52, 11, 0.2));
  regMesh('b7d_hals2', (m) => seg(m, 0.95, 0.52, 0.44, 12, 0.18));
  regMesh('b7d_hals3', (m) => seg(m, 0.9, 0.44, 0.4, 13, 0.16));
  regMesh('b7d_kopf', (m) => {
    m.color(BODY).mat('scale');
    m.save().t(0, 0.0, 0.35); BS1.blob(m, 0.48, 0.42, 0.62, { noise: 0.05, seed: 21, seg: 14, rings: 10 }); m.restore();
    // Schnauze
    BS1.gtube(m, [[0, -0.02, 0.6], [0, -0.04, 1.0], [0, -0.08, 1.45]], (t) => 0.3 - t * 0.12, 10, { noise: 0.05, seed: 3 });
    m.color(BODY2); m.save().t(0, 0.3, 0.55); BS1.blob(m, 0.25, 0.12, 0.7, { seg: 8, rings: 5, noise: 0.2, seed: 4 }); m.restore();
    // Augenwülste + Augen
    m.color(DARK).mat('scale'); for (const sx of [-1, 1]) { m.save().t(sx * 0.33, 0.22, 0.52).rz(sx * -0.3); BS1.blob(m, 0.17, 0.09, 0.22, { seg: 8, rings: 5 }); m.restore(); }
    // Nüstern, Zähne oben
    m.color('#1a1440'); for (const sx of [-1, 1]) { m.save().t(sx * 0.1, 0.06, 1.45); m.sphere(0.04, { seg: 6, rings: 4 }); m.restore(); }
    m.color(WHITE).mat('bone'); for (let k = 0; k < 6; k++) for (const sx of [-1, 1]) { m.save().t(sx * (0.18 - k * 0.012), -0.14, 0.55 + k * 0.17); m.rx(Math.PI); m.cone(0.035, 0.14 + (k % 2) * 0.04, 4); m.restore(); }
    // Wangenfächer
    m.color(BODY2).mat('scale'); for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { m.save().t(sx * 0.42, 0.0 - k * 0.07, 0.05 - k * 0.1).rz(sx * (-1.2 - k * 0.2)).ry(sx * 0.4); m.cone(0.07, 0.5 - k * 0.1, 4, { flat: true }); m.restore(); }
    m.jitter(0.05, 21);
  });
  regMesh('b7d_augen', (m) => { m.color('#7affff', 2.2).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 0.32, 0.23, 0.6); BS1.blob(m, 0.065, 0.04, 0.09, { seg: 8, rings: 5 }); m.restore(); } m.emissive(0); });
  regMesh('b7d_hoerner', (m) => { // Prismahörner (weiß, getönt)
    m.color(WHITE, 0.4).mat('crystal');
    for (const sx of [-1, 1]) { BS2.shard(m, [sx * 0.22, 0.3, 0.1], [sx * 0.35, 0.55, -1], 1.3, 0.1, 6); BS2.shard(m, [sx * 0.36, 0.18, 0.2], [sx * 0.9, 0.3, -0.6], 0.8, 0.075, 5); BS2.shard(m, [sx * 0.1, 0.36, 0.3], [sx * 0.1, 0.8, -0.5], 0.7, 0.06, 5); }
    BS2.shard(m, [0, 0.38, 0.55], [0, 1, 0.1], 0.5, 0.07, 5);
    m.emissive(0);
  });
  regMesh('b7d_kiefer', (m) => {
    m.color(BODY2).mat('scale'); BS1.gtube(m, [[0, 0, 0.1], [0, -0.02, 0.5], [0, 0.0, 0.95], [0, 0.03, 1.28]], (t) => 0.22 - t * 0.12, 9, { noise: 0.05, seed: 5 });
    m.color(BELLY).mat('smooth'); m.save().t(0, -0.1, 0.55); BS1.blob(m, 0.16, 0.06, 0.5, { seg: 8, rings: 4 }); m.restore();
    m.color(WHITE).mat('bone'); for (let k = 0; k < 5; k++) for (const sx of [-1, 1]) { m.save().t(sx * 0.12, 0.08, 0.35 + k * 0.2); m.cone(0.03, 0.12 + (k % 2) * 0.04, 4); m.restore(); }
    m.color('#ff7ad8', 0.6).mat('glow'); m.save().t(0, 0.1, 0.6); BS1.blob(m, 0.1, 0.02, 0.4, { seg: 6, rings: 3 }); m.restore(); m.emissive(0);
    m.jitter(0.05, 22);
  });
  // Schwanzglieder entlang -Z: wir spiegeln Z, damit die Röhre nach hinten läuft
  const tailSeg = (k, r0, r1) => (m) => { m.save().s(1, 1, -1); seg(m, 1.15, r0, r1, 30 + k, 0.22 - k * 0.025); m.restore(); };
  regMesh('b7d_schwanz1', tailSeg(1, 0.78, 0.66)); regMesh('b7d_schwanz2', tailSeg(2, 0.66, 0.54)); regMesh('b7d_schwanz3', tailSeg(3, 0.54, 0.42)); regMesh('b7d_schwanz4', tailSeg(4, 0.42, 0.3)); regMesh('b7d_schwanz5', tailSeg(5, 0.3, 0.18));
  regMesh('b7d_faecher', (m) => { // Prisma-Fächer am Schwanzende
    for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.32; m.color(WHITE, 0.3).mat('crystal'); BS2.shard(m, [0, 0, -0.1], [Math.sin(a), Math.cos(a * 2) * 0.1, -Math.cos(a)], 1.4 - Math.abs(k - 3) * 0.2, 0.1, 5); }
    m.emissive(0);
  });
  const prism = (n, h) => (m) => {
    m.color(WHITE, 0.45).mat('crystal'); BS2.shard(m, [0, 0, 0], [0, 1, -0.15], h, 0.17, 6);
    for (let k = 0; k < n; k++) { const a = k / n * TAU + 0.5; BS2.shard(m, [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1], [Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7 - 0.2], h * 0.55, 0.09, 5); }
    m.emissive(0);
  };
  regMesh('b7d_prisma1', prism(4, 1.0)); regMesh('b7d_prisma2', prism(3, 0.75));
  // Beine
  regMesh('b7d_vbein', (m) => {
    m.color(BODY).mat('scale'); BS1.gtube(m, BS1.path([0, 0.15, 0], [0, -0.9, 0.12], 6, { wob: 0.03, seed: 3 }), (t) => 0.38 - t * 0.12, 10, { noise: 0.08, seed: 4 });
    m.color(BODY2); m.save().t(0, -0.9, 0.12); BS1.blob(m, 0.24, 0.22, 0.24, { seg: 8, rings: 5 }); m.restore(); m.jitter(0.05, 4).shadeByHeight(-1, 0.2, 0.3);
  });
  regMesh('b7d_vunter', (m) => {
    m.color(BODY2).mat('scale'); BS1.gtube(m, BS1.path([0, 0.05, 0], [0, -0.8, -0.1], 6, { wob: 0.02, seed: 5 }), (t) => 0.22 - t * 0.04, 9, { noise: 0.08, seed: 6 });
    m.color(WHITE, 0.3).mat('crystal'); BS2.shard(m, [0, -0.3, -0.18], [0, 0.4, -1], 0.35, 0.06, 5); m.emissive(0); m.jitter(0.05, 6);
  });
  regMesh('b7d_fuss', (m) => {
    m.color(BODY).mat('scale'); m.save().t(0, 0.08, 0.22); BS1.blob(m, 0.3, 0.12, 0.44, { seg: 9, rings: 5, noise: 0.08, seed: 2 }); m.restore();
    m.color(WHITE).mat('bone'); for (let k = 0; k < 3; k++) BS1.claw(m, [(k - 1) * 0.16, 0.08, 0.55], [0, -0.2, 1], 0.32, 0.055, 0.15, 5, [0, 1, 0], { col0: BODY, col1: WHITE, colAt: 0.35 });
    m.jitter(0.05, 7);
  });
  regMesh('b7d_hbein', (m) => {
    m.color(BODY).mat('scale'); m.save().t(0, -0.3, 0); BS1.blob(m, 0.52, 0.72, 0.52, { noise: 0.06, seed: 8, seg: 12, rings: 8 }); m.restore();
    BS1.gtube(m, [[0, -0.5, 0], [0, -0.7, 0.05]], 0.26, 8, { caps: false });
    m.jitter(0.05, 8).shadeByHeight(-1, 0.3, 0.3);
  });
  // Flügel: Oberarm + Unterarm mit Fingern; Membranen als eigene Teile (getönt)
  regMesh('b7d_arm', (m) => {
    m.color(BODY).mat('scale'); BS1.gtube(m, [[-0.1, 0, 0], [0.8, 0.05, 0], [1.6, 0, 0], [2.2, 0, 0]], (t) => 0.3 - t * 0.12, 9, { noise: 0.06, seed: 4 });
    m.color(BODY2); m.save().t(0, 0, 0); BS1.blob(m, 0.4, 0.36, 0.4, { seg: 9, rings: 6 }); m.restore();
    m.color(WHITE, 0.3).mat('crystal'); BS2.shard(m, [1.0, 0.25, 0], [0.2, 1, 0.2], 0.5, 0.07, 5); m.emissive(0); m.jitter(0.05, 9);
  });
  const FA = [0.1, 0.72, 1.36, 2.0], FL = [4.6, 4.8, 4.2, 3.2];
  regMesh('b7d_unterarm', (m) => {
    m.color(BODY2).mat('scale'); BS1.gtube(m, [[-0.05, 0, 0], [1.2, 0.03, 0], [2.4, 0, 0]], (t) => 0.2 - t * 0.08, 8, { noise: 0.05, seed: 5 });
    m.color(WHITE, 0.2).mat('bone'); BS1.claw(m, [2.35, 0.0, 0.0], [0.3, 0.8, 0.5], 0.45, 0.06, 0.3, 5, [0, 0, 1]); m.emissive(0);
    for (let k = 0; k < FA.length; k++) { const a = FA[k]; m.color(k % 2 ? BODY2 : BODY).mat('scale'); BS1.gtube(m, [[2.4, 0, 0], [2.4 + Math.cos(a) * FL[k] * 0.5, 0.02, -Math.sin(a) * FL[k] * 0.5], [2.4 + Math.cos(a) * FL[k], 0, -Math.sin(a) * FL[k]]], (t) => 0.075 - t * 0.055, 6); }
    m.jitter(0.05, 10);
  });
  // vier Membranfelder (weiß, Tönung zur Laufzeit). Felder liegen zwischen den Fingern, Hinterkante gezackt
  const panel = (k) => (m) => {
    const a0 = k === 0 ? FA[0] : FA[k - 1], a1 = FA[k], L0 = FL[Math.max(0, k - 1)], L1 = FL[k];
    const P0 = [2.4, 0, 0];
    const A = [2.4 + Math.cos(a0) * L0 * 0.97, 0, -Math.sin(a0) * L0 * 0.97], B = [2.4 + Math.cos(a1) * L1 * 0.97, 0, -Math.sin(a1) * L1 * 0.97];
    m.color(WHITE, 0.5).mat('crystal');
    const rows = 4, cols = 5;
    if (k === 0) { // vorderstes Feld: Wurzel + Oberarm-Segel
      BS2.cloth(m, 3, 5, (r, i) => [lerp(0.2, 2.4, i / 4), 0.0, -r * 0.35 * (1 + i * 0.1)], { uvw: 3, uvh: 1, ao: 0 });
    }
    BS2.cloth(m, rows, cols, (r, i) => { const u = r / (rows - 1), v = i / (cols - 1); const e0 = [lerp(P0[0], A[0], u), 0, lerp(P0[2], A[2], u)], e1 = [lerp(P0[0], B[0], u), 0, lerp(P0[2], B[2], u)]; const bulge = Math.sin(v * Math.PI) * 0.12 * Math.sin(u * Math.PI); return [lerp(e0[0], e1[0], v) - (u === 1 ? Math.sin(v * Math.PI) * 0.35 : 0), bulge, lerp(e0[2], e1[2], v) + (u === 1 ? Math.sin(v * Math.PI) * 0.25 : 0)]; }, { uvw: 2, uvh: 2, ao: 0 });
    m.emissive(0);
  };
  for (let k = 0; k < 4; k++) regMesh('b7d_feld' + k, panel(k));
  // Hinterfeld: von der letzten Fingerspitze zurück zum Körper
  regMesh('b7d_feld4', (m) => {
    const T3 = [2.4 + Math.cos(FA[3]) * FL[3] * 0.97, 0, -Math.sin(FA[3]) * FL[3] * 0.97], Bp = [-2.05, 0, -2.3], W = [2.4, 0, 0], E = [0.1, 0, 0];
    m.color(WHITE, 0.5).mat('crystal');
    BS2.cloth(m, 5, 6, (r, i) => { const u = r / 4, v = i / 5; const a = [lerp(W[0], T3[0], u), 0, lerp(W[2], T3[2], u)], b = [lerp(E[0], Bp[0], u), 0, lerp(E[2], Bp[2], u)]; return [lerp(a[0], b[0], v), Math.sin(v * Math.PI) * 0.15 * Math.sin(u * Math.PI), lerp(a[2], b[2], v) + (u > 0.8 ? Math.sin(v * Math.PI * 3) * 0.25 : 0)]; }, { uvw: 2, uvh: 2, ao: 0 });
    m.emissive(0);
  });
  regMesh('b7d_rueckenspitzen', (m) => { for (let k = 0; k < 6; k++) { m.color(WHITE, 0.4).mat('crystal'); BS2.shard(m, [0, 0.9, 0.4 - k * 0.45], [0, 1, -0.5], 0.5 - k * 0.04, 0.1, 5); } m.emissive(0); });

  function drakeDef() {
    const P = [
      { n: 'root', piv: [0, 0, 0] },
      { n: 'body', p: 'root', piv: [0, 2.25, 0] },
      { n: 'pelvis', p: 'body', mesh: 'b7d_becken' },
      { n: 'waist', p: 'body', piv: [0, 0, 1.1], mesh: 'b7d_mitte' },
      { n: 'chest', p: 'waist', piv: [0, 0.0, 1.2], mesh: 'b7d_brust' },
      { n: 'gem', p: 'chest', mesh: 'b7d_juwel' },
      { n: 'n1', p: 'chest', piv: [0, 0.4, 1.4], mesh: 'b7d_hals1' },
      { n: 'n2', p: 'n1', piv: [0, 0, 0.95], mesh: 'b7d_hals2' },
      { n: 'n3', p: 'n2', piv: [0, 0, 0.95], mesh: 'b7d_hals3' },
      { n: 'head', p: 'n3', piv: [0, 0, 0.9], mesh: 'b7d_kopf' },
      { n: 'eyes', p: 'head', mesh: 'b7d_augen' },
      { n: 'horns', p: 'head', mesh: 'b7d_hoerner' },
      { n: 'jaw', p: 'head', piv: [0, -0.2, 0.3], mesh: 'b7d_kiefer' },
      { n: 'pr1', p: 'waist', piv: [0, 0.0, 0.2], mesh: 'b7d_prisma1' },
      { n: 'pr2', p: 'chest', piv: [0, 0.0, 0.3], mesh: 'b7d_prisma1' },
      { n: 'pr3', p: 'body', piv: [0, 0.0, -0.2], mesh: 'b7d_prisma2' },
      { n: 'pr4', p: 'chest', piv: [0, 0.0, 0.9], mesh: 'b7d_prisma2' },
      { n: 'pr5', p: 'body', piv: [0, 0.0, -0.9], mesh: 'b7d_prisma2' },
    ];
    // Schwanz (nach hinten)
    P.push({ n: 't1', p: 'body', piv: [0, 0.1, -1.1], mesh: 'b7d_schwanz1' });
    for (let k = 2; k <= 5; k++) P.push({ n: 't' + k, p: 't' + (k - 1), piv: [0, 0, -1.15], mesh: 'b7d_schwanz' + k });
    P.push({ n: 'fan', p: 't5', piv: [0, 0, -1.1], mesh: 'b7d_faecher' });
    for (const sx of [-1, 1]) {
      const S = sx < 0 ? 'L' : 'R', ms = sx < 0 ? [-1, 1, 1] : undefined;
      P.push({ n: 'fl' + S, p: 'chest', piv: [sx * 0.85, -0.5, 0.5], mesh: 'b7d_vbein', ms });
      P.push({ n: 'fs' + S, p: 'fl' + S, piv: [0, -0.9, 0.12], mesh: 'b7d_vunter', ms });
      P.push({ n: 'ff' + S, p: 'fs' + S, piv: [0, -0.8, -0.1], mesh: 'b7d_fuss', ms });
      P.push({ n: 'hl' + S, p: 'body', piv: [sx * 0.95, -0.35, -0.5], mesh: 'b7d_hbein', ms });
      P.push({ n: 'hs' + S, p: 'hl' + S, piv: [0, -0.75, 0.05], mesh: 'b7d_vunter', ms: sx < 0 ? [-1.1, 1.15, 1.1] : [1.1, 1.15, 1.1] });
      P.push({ n: 'hf' + S, p: 'hs' + S, piv: [0, -0.92, -0.12], mesh: 'b7d_fuss', ms: sx < 0 ? [-1.2, 1.2, 1.2] : 1.2 });
      P.push({ n: 'wa' + S, p: 'chest', piv: [sx * 0.8, 0.85, 0.35], mesh: 'b7d_arm', ms });
      P.push({ n: 'wf' + S, p: 'wa' + S, piv: [sx < 0 ? -2.2 : 2.2, 0, 0], mesh: 'b7d_unterarm', ms });
      for (let k = 0; k < 5; k++) P.push({ n: 'pan' + k + S, p: 'wf' + S, mesh: 'b7d_feld' + k, ms });
    }
    P.push({ n: 'spikes', p: 'body', piv: [0, 0, 0.4], mesh: 'b7d_rueckenspitzen' });
    const def = mkDef(P); def.kind = 'bs2Drake'; def.height = 5; def.sc = 1; return def;
  }

  ANIMS.bs2Drake = (rig, s) => {
    const S = BS1.st(rig), t = s.t || 0, w = clamp(s.walk || 0, 0, 1.3), ph = (s.phase || 0) * 0.5, ch = BS2.ch(S), ro = BS2.roar(s), phv = S.ph;
    const br = Math.sin(t * 1.4), sn = Math.sin(ph), cs = Math.cos(ph);
    const air = easeInOut(clamp(phv, 0, 1)); // ab Phase 2 in der Luft
    let bodyY = (Math.abs(cs) - 1) * 0.08 * w + br * 0.03 + air * (1.6 + Math.sin(t * 2.4) * 0.25), pitch = -0.05, neck = 0, nHead = 0.0, nYaw = Math.sin(t * 0.5) * 0.15 * (1 - w), jaw = 0.05 + Math.max(0, Math.sin(t * 0.9)) * 0.04, tailYaw = Math.sin(t * 1.1) * 0.15, tailUp = 0;
    let flap = 0, spread = 0.0, tw = 0, crouch = 0, legT = 0;
    let fLeg = { L: [-sn * 0.5 * w, Math.max(0, sn) * 0.7 * w], R: [sn * 0.5 * w, Math.max(0, -sn) * 0.7 * w] }, hLeg = { L: [sn * 0.5 * w, Math.max(0, -sn) * 0.7 * w], R: [-sn * 0.5 * w, Math.max(0, sn) * 0.7 * w] };
    let wingOpen = air, wingSpd = 2.6 + air * 2;
    if (ch) {
      const k = ch.k, id = ch.id;
      if (id === 'breath') { const o = ch.wind * k; nHead = -0.4 * o; neck = -0.45 * o; jaw = 0.05 + 0.75 * Math.sin(clamp(ch.p * 1.6, 0, 1) * Math.PI * 0.5) * k; pitch = -0.25 * o; wingOpen = Math.max(wingOpen, 0.6 * o); }
      else if (id === 'sweep' || id === 'slam') { const wd = ch.wind, hit = ch.hit; tw = lerp(0.7 * wd, -0.8, hit) * k; fLeg.R[0] = lerp(-1.3 * wd, 0.5, hit) * k; fLeg.R[1] = 0.4 * wd * k; neck = 0.2 * hit * k; nYaw += lerp(0.4 * wd, -0.6, hit) * k; jaw = 0.4 * hit * k; if (id === 'slam') { fLeg.L[0] = lerp(-1.3 * wd, 0.5, hit) * k; pitch = lerp(-0.3 * wd, 0.2, hit) * k; } }
      else if (id === 'spin') { tw = t * 12 * ch.hold; wingOpen = Math.max(wingOpen, 0.7); tailYaw += Math.sin(t * 14) * 0.5; }
      else if (id === 'rain' || id === 'summon' || id === 'nova') { const up = id === 'nova' ? ch.u : ch.wind * k; pitch = -0.5 * up; nHead = -0.5 * up; neck = -0.4 * up; wingOpen = Math.max(wingOpen, up); wingSpd += up * 3; jaw = 0.05 + 0.8 * up; bodyY += 0.9 * up; crouch = -0.0; tailUp = 0.4 * up; }
      else if (id === 'beam') { const o = ch.wind * k; pitch = -0.2 * o; nHead = 0.1 * o; wingOpen = Math.max(wingOpen, 0.8 * o); jaw = 0.05 + 0.6 * o; bodyY += 0.5 * o; }
    }
    if (ro) { pitch -= 0.5 * ro; nHead -= 0.5 * ro; neck -= 0.4 * ro; jaw = 0.05 + 0.9 * ro; wingOpen = Math.max(wingOpen, ro); wingSpd += 3 * ro; bodyY += 0.5 * ro; }
    const ip = BS1.introP(S.intro, 'perch');
    if (ip >= 0) { const o = Math.sin(BS1.seg(ip, 0.4, 1) * Math.PI), l = 1 - BS1.seg(ip, 0, 0.45); pitch -= 0.5 * o; nHead -= 0.6 * o; neck -= 0.4 * o; jaw = 0.05 + 0.9 * o; wingOpen = Math.max(wingOpen, o); wingSpd += 2 * o; bodyY += 4.5 * l + 0.4 * o; nYaw += l * 0.3; }
    if (s.dead > 0) { const a1 = easeInOut(BS1.dp(s, 0, 0.3)), a2 = easeIn(BS1.dp(s, 0.2, 0.9)); bodyY = lerp(bodyY, -1.1, a2); pitch = 0.3 * a2; nHead = 0.6 * a2 - 0.3 * a1; neck = 0.3 * a2; jaw = 0.05 + 0.8 * a1; wingOpen = Math.max(0, wingOpen * (1 - a2)); crouch = a2 * 0.6; tailYaw = 0.4 * a2; }
    // Boden-/Luftbeine
    const fl = (S2, sg) => { const a = fLeg[S2]; setRot(rig, 'fl' + S2, a[0] - air * 0.6 + crouch, 0, sg * (0.05 + air * 0.2)); setRot(rig, 'fs' + S2, a[1] + air * 0.8 + 0.1, 0, 0); setRot(rig, 'ff' + S2, -(a[0] - air * 0.6) - a[1] - air * 0.8 - 0.1 + 0.1 + air * 0.4, 0, 0); };
    const hl = (S2, sg) => { const a = hLeg[S2]; setRot(rig, 'hl' + S2, 0.5 + a[0] - air * 0.5 + crouch * 0.6, 0, sg * 0.04); setRot(rig, 'hs' + S2, -1.05 - a[1] + air * 0.5, 0, 0); setRot(rig, 'hf' + S2, 0.55 - a[0] + a[1] * 0.6 + air * 0.3, 0, 0); };
    fl('L', -1); fl('R', 1); hl('L', -1); hl('R', 1);
    setPos(rig, 'body', 0, bodyY, 0); setRot(rig, 'body', pitch * 0.5, tw * 0.5 + Math.sin(ph) * 0.05 * w, Math.sin(ph) * 0.03 * w);
    setRot(rig, 'waist', pitch * 0.3, tw * 0.3 + Math.sin(t * 0.8) * 0.02, 0); setRot(rig, 'chest', pitch * 0.3 + br * 0.01, tw * 0.3, 0);
    // Hals: S-Kurve
    setRot(rig, 'n1', -0.75 + neck * 0.8, nYaw * 0.4, 0); setRot(rig, 'n2', 0.45 + neck * 0.6, nYaw * 0.4, 0); setRot(rig, 'n3', 0.35 + neck * 0.4 + nHead * 0.3, nYaw * 0.3, 0); setRot(rig, 'head', 0.2 + nHead * 0.7, nYaw * 0.3, 0);
    setRot(rig, 'jaw', jaw, 0, 0);
    // Schwanz
    for (let k = 1; k <= 5; k++) { const sw = Math.sin(t * 1.6 - k * 0.7) * 0.1 + tailYaw * (k * 0.3); setRot(rig, 't' + k, tailUp * 0.3 - 0.04 + Math.sin(t * 1.3 - k) * 0.03, sw, 0); }
    setRot(rig, 'fan', 0, 0, t * 0.8 * 0);
    // Flügel
    const fp = Math.sin(t * wingSpd), fp2 = Math.sin(t * wingSpd - 0.9);
    for (const sg of [1, -1]) {
      const S2 = sg > 0 ? 'R' : 'L';
      const open = wingOpen, fold = 1 - open;
      const flapA = open * (0.1 + (air > 0.1 || ro || ch ? 1 : 0.3) * fp * 0.55) + (1 - open) * br * 0.02;
      setRot(rig, 'wa' + S2, 0, sg * (fold * 1.45 + open * 0.2), sg * (fold * 0.5 + 0.12 + flapA + open * 0.3));
      setRot(rig, 'wf' + S2, 0, sg * (-fold * 2.7 + open * 0.0), sg * (fold * 0.1 + open * (0.1 + fp2 * 0.4) - open * 0.1));
      for (let k = 0; k < 5; k++) { BS2.show(rig, 'pan' + k + S2, 0.35 + 0.65 * open); }
    }
    // Phasenteile und Regenbogen
    const hh = t * (0.1 + clamp(phv - 1, 0, 1) * 0.25), rain = clamp(phv - 0.9, 0, 1);
    for (let k = 0; k < 5; k++) for (const S2 of ['L', 'R']) BS2.tint(rig, 'pan' + k + S2, BS2.hue(0.55 + k * 0.12 + (rain ? hh : 0) + (S2 === 'L' ? 0.04 : 0), 1 + rain * 0.3, 0.45 + rain * 0.25));
    const cn = { pr1: 0.0, pr2: 0.18, pr3: 0.35, pr4: 0.5, pr5: 0.7, horns: 0.85, fan: 0.1, spikes: 0.3 };
    for (const k in cn) BS2.tint(rig, k, BS2.hue(cn[k] + hh * (1 + rain), 1.15, 0.65));
    BS2.tint(rig, 'gem', BS2.hue(hh * 2, 1.4, 0.5)); BS2.tint(rig, 'eyes', rain > 0.5 ? [1.4, 0.5, 1.2] : [1, 1, 1]);
    BS2.show(rig, 'spikes', clamp(phv * 1.2, 0, 1));
    BS2.show(rig, 'pr4', clamp(phv + 0.5, 0, 1)); BS2.show(rig, 'pr5', clamp(phv, 0, 1));
    for (const k of ['pr1', 'pr2', 'pr3', 'pr4', 'pr5']) { const i = rig.def.idx[k]; rig.scl[i] = Math.max(0.001, rig.scl[i] * (1 + Math.sin(t * 3 + i) * 0.04 + rain * 0.25)); }
    BS2.em(rig, 'gem', 0.3 + Math.pow(Math.max(0, Math.sin(t * 2.4)), 4) * 0.6 + phv * 0.3);
    BS2.em(rig, 'pan0L', 0.25 + rain * 0.4); BS2.em(rig, 'pan0R', 0.25 + rain * 0.4); for (let k = 1; k < 5; k++) for (const S2 of ['L', 'R']) BS2.em(rig, 'pan' + k + S2, 0.25 + rain * 0.4);
    if (s.hurt > 0) { addRot(rig, 'chest', -0.08 * s.hurt, 0, 0); addRot(rig, 'head', -0.15 * s.hurt, 0, 0); }
  };

  const glint = (x, y, z, c) => FX.add({ x, y, z, vx: rnd.range(-0.5, 0.5), vy: rnd.range(0.3, 1), vz: rnd.range(-0.5, 0.5), life: rnd.range(0.8, 1.5), size: 0.1, size2: 0.02, col: c, shape: 1, drag: 0.6 });
  BS1.boss('prismadrache', {
    def: drakeDef,
    deathSlow: 0.4,
    fx(e, dt) {
      const ph = e.data.b1ph || 0, T = e.t * (0.2 + ph * 0.2);
      if (rnd() < dt * (5 + ph * 8)) { const c = BS1.bone(e, ['pr1', 'pr2', 'pr3', 'horns', 'fan'][(rnd() * 5) | 0], rnd.range(-0.2, 0.2), rnd.range(0, 0.8), rnd.range(-0.3, 0.3)); if (c) glint(c[0], c[1], c[2], BS2.hue(rnd(), 1, 0.7)); }
      if (ph > 0.3 && rnd() < dt * 8) { const c = BS1.bone(e, rnd() < 0.5 ? 'wfL' : 'wfR', rnd.range(0.5, 2.5), 0, -rnd.range(0, 2.5)); if (c) glint(c[0], c[1], c[2], BS2.hue(rnd(), 1.2, 0.6)); }
      BS2.steps(e, ['ffL', 'ffR'], 0.5, 0.1, 0.7);
      if (ph > 0.5 && ph < 3 && e.alive) { e._b7w = (e._b7w || 0) - dt; if (e._b7w <= 0) { e._b7w = 0.4; FXK.dust(e.x + rnd.range(-3, 3), e.y + 0.1, e.z + rnd.range(-3, 3), 3); } }
    },
    draw(e, R) {
      const ph = e.data.b1ph || 0, k = BS2.deadK(e), hh = e.t * 0.3;
      const c1 = BS2.hue(hh, 1.5, 0.7), c2 = BS2.hue(hh + 0.5, 1.5, 0.7);
      BS2.light(e, 'gem', 6 + ph * 2, c1[0], c1[1], c1[2], 0, 0, 1.3, k);
      BS2.light(e, 'head', 3.5, c2[0], c2[1], c2[2], 0, 0.2, 1.4, k * (0.5 + ph * 0.25));
      if (ph > 0.9) BS2.light(e, 'wfL', 4, c2[0], c2[1], c2[2], 1, 0, -1, k);
    },
    death(e, d0, d1) {
      const cross = (v) => d0 < v && d1 >= v;
      if (cross(0.02)) { AUDIO.play('roar', 1, 0.8); for (let i = 0; i < 30; i++) { const c = BS1.bone(e, 'chest', rnd.range(-1, 1), rnd.range(0, 1.6), rnd.range(-1, 1.5)); if (c) glint(c[0], c[1], c[2], BS2.hue(rnd(), 1.3, 0.7)); } }
      if (cross(0.55)) { G.shake = Math.max(G.shake, 0.8); AUDIO.play('slam', 1, 0.6); FXK.dust(e.x, e.y + 0.2, e.z + 1, 24); FX.debris(e.x, e.y + 0.8, e.z, 40, [[0.45, 0.35, 0.8], [1, 0.5, 0.85], [0.5, 0.9, 1]], { speed: 6, s: 0.24 }); }
      if (cross(0.9)) { const c = BS1.bone(e, 'gem'); if (c) { FXK.magic(c[0], c[1], c[2], [1, 0.7, 1], 44); FX.ring(c[0], e.y + 0.3, c[2], 1, 40, { out: 9, life: 1.0, size: 0.3, col: [1, 0.7, 1] }); } AUDIO.play('heal', 0.9); }
    },
  });
  if (typeof ENEMIES !== 'undefined' && ENEMIES.boss_prismadrache) { ENEMIES.boss_prismadrache.height = 5.2; ENEMIES.boss_prismadrache.radius = 2.4; }
}
