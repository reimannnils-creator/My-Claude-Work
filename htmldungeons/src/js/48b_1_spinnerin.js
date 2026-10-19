// Boss 2: Die Schattenspinnerin – Königin des Nebelforsts. Riesige Webspinne mit schimmerndem Panzer, acht gegliederten Beinen,
// sechs Augen, Giftklauen und leuchtender Sanduhr auf dem Hinterleib. Phasen: 60 % Eisäcke + Spinnenbrut, 30 % Raserei (rote Augen, Dornenkamm).

{
  const _bm2 = M4.create();
  const _b2m = (x, y, z, sy) => { M4.identity(_bm2); M4.translate(_bm2, x, y, z); M4.scale(_bm2, 1, sy, 1); return _bm2; };
  const SH = '#3a2d54', SH2 = '#57427c', VIO = '#9a64e0', GLOW = '#d070ff', BONE = '#d8cfe6', HAIR = '#16101e';
  const LF = 1.7, LT = 3.3;   // Länge Schenkel / Schiene
  const ALPHA = [0.95, 0.38, -0.28, -0.82]; // Winkel der Beinpaare (vorn → hinten)

  // Haarborsten ringsum auf einer Röhre entlang +X
  const bristles = (m, x0, x1, r, n, seed) => {
    m.color(HAIR).mat('fur');
    for (let k = 0; k < n; k++) { const x = lerp(x0, x1, hash3(k, seed, 1)), a = hash3(k, seed, 2) * TAU; BS1.thorn(m, [x, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9], [0.35, Math.cos(a), Math.sin(a)], 0.2 + hash3(k, seed, 3) * 0.16, 0.012, 4); }
  };

  regMesh('b2s_schenkel', (m) => {
    m.color(SH).mat('smooth');
    BS1.gtube(m, [[-0.1, 0, 0], [0.5, 0.02, 0], [1.1, 0.0, 0], [LF, 0, 0]], (t) => 0.27 - t * 0.09, 9, { noise: 0.12, seed: 3, col0: SH2, col1: SH, colAt: 0.3 });
    m.color(VIO).mat('glow').emissive(0.5);
    for (const x of [0.45, 1.15]) { m.save().t(x, 0, 0).rz(-Math.PI / 2); m.cyl(0.235 - x * 0.05, 0.235 - x * 0.05, 0.07, 9, { caps: false }); m.restore(); }
    m.emissive(0).color(SH2).mat('smooth'); m.save().t(LF, 0, 0); BS1.blob(m, 0.17, 0.17, 0.17, { seg: 9, rings: 6, noise: 0.15, seed: 2 }); m.restore();
    bristles(m, 0.1, LF - 0.1, 0.2, 14, 5);
    m.jitter(0.05, 2).shadeByHeight(-0.3, 0.3, 0.2);
  });
  regMesh('b2s_schiene', (m) => {
    m.color(SH2).mat('smooth');
    BS1.gtube(m, [[-0.05, 0, 0], [0.7, 0.02, 0], [1.6, 0, 0], [2.4, 0, 0], [LT, 0, 0]], (t) => 0.15 * (1 - t * 0.85) + 0.012, 8, { noise: 0.1, seed: 6, col0: SH2, col1: '#6a4a8c', colAt: 0.55 });
    m.color(VIO).mat('glow').emissive(0.6);
    for (const x of [0.5, 1.2, 1.9]) { m.save().t(x, 0, 0).rz(-Math.PI / 2); m.cyl(0.14 - x * 0.04, 0.14 - x * 0.04, 0.06, 8, { caps: false }); m.restore(); }
    m.emissive(0).color(BONE).mat('bone'); BS1.thorn(m, [LT - 0.05, 0, 0], [1, -0.1, 0], 0.22, 0.03, 5);
    bristles(m, 0.1, LT - 0.5, 0.12, 12, 9);
    m.jitter(0.05, 4);
  });

  const surfAbd = (x, z, k = 1.02) => { const p = BS2.top(1.15, 1.0, 1.55, x, z + 1.2, k); return [p[0], p[1] + 0.1, z * k - 1.2 * (k - 1)]; };
  regMesh('b2s_hinterleib', (m) => {
    m.color(SH).mat('smooth');
    m.save().t(0, 0.1, -1.2); BS1.blob(m, 1.15, 1.0, 1.55, { noise: 0.14, seed: 11, seg: 18, rings: 13, fn: (x, y, z) => 1 - Math.max(0, -z) * 0.22 + Math.max(0, z) * 0.05 }); m.restore();
    // Hautfalten / Segmentringe
    m.color(SH2).mat('smooth');
    for (let k = 0; k < 6; k++) { const z = -0.3 - k * 0.4; const rr = Math.sqrt(Math.max(0.1, 1 - ((z + 1.2) / 1.55) ** 2)); const pts = []; for (let j = 0; j <= 18; j++) { const a = j / 18 * Math.PI; pts.push([Math.cos(a) * 1.16 * rr * 1.0, 0.1 + Math.sin(a) * 1.0 * rr * 1.0, z]); } BS1.gtube(m, pts, 0.045, 5, { caps: false }); }
    // Spinnwarzen
    m.color('#4a3a60').mat('smooth');
    for (const sx of [-1, 1]) { m.save().t(sx * 0.24, -0.15, -2.62).rx(Math.PI / 2 + 0.3); m.cyl(0.14, 0.07, 0.45, 8); m.restore(); }
    m.save().t(0, 0.05, -2.7).rx(Math.PI / 2); m.cyl(0.12, 0.06, 0.4, 8); m.restore();
    // Fäden
    m.color('#e8e4f4').mat('paper');
    for (let k = 0; k < 6; k++) BS1.strand(m, [(k - 2.5) * 0.12, -0.1, -2.95], 0.9 + (k % 3) * 0.35, 0.05, k * 0.4, 0.1);
    // Borsten
    m.color(HAIR).mat('fur');
    for (let k = 0; k < 46; k++) { const x = (hash3(k, 7, 1) - 0.5) * 1.8, z = -0.2 - hash3(k, 7, 2) * 2.1, p = surfAbd(x, z, 1.0); BS1.thorn(m, p, [x * 0.5, 1, z * 0.1 - 0.2], 0.18 + hash3(k, 7, 3) * 0.14, 0.014, 4); }
    m.jitter(0.06, 3).shadeByHeight(-0.9, 1.1, 0.35);
  });
  // leuchtende Sanduhr / Muster
  regMesh('b2s_muster', (m) => {
    m.color(GLOW, 1.5).mat('glow');
    const spot = (x, z, rx, rz) => { const p = surfAbd(x, z, 1.015); m.save().t(p[0], p[1], p[2]); const n = V3.norm([x / 1.15, 1, (z + 1.2) / 1.55]); BS1.alignY(m, n[0] * 0.8, n[1], n[2] * 0.8); BS1.blob(m, rx, 0.05, rz, { seg: 10, rings: 4 }); m.restore(); };
    spot(0, -0.55, 0.28, 0.2); spot(0, -0.98, 0.14, 0.12); spot(0, -1.42, 0.14, 0.12); spot(0, -1.95, 0.3, 0.24);
    for (const sx of [-1, 1]) { spot(sx * 0.45, -0.75, 0.13, 0.1); spot(sx * 0.62, -1.2, 0.15, 0.11); spot(sx * 0.5, -1.7, 0.13, 0.1); spot(sx * 0.2, -2.3, 0.1, 0.08);
      const pts = []; for (let j = 0; j <= 8; j++) { const t = j / 8; pts.push(surfAbd(sx * (0.3 + Math.sin(t * Math.PI) * 0.5), -0.5 - t * 1.9, 1.018)); } BS1.gtube(m, pts, 0.028, 5, { caps: false }); }
    m.emissive(0);
  });
  // Eisäcke (ab Phase 2): helle, schimmernde Gespinstkugeln auf dem Rücken
  regMesh('b2s_eier', (m) => {
    const sacs = [[0.45, -0.7, 0.28], [-0.5, -1.0, 0.32], [0.1, -1.6, 0.3], [0.6, -1.8, 0.24], [-0.4, -2.0, 0.26]];
    sacs.forEach(([x, z, r], k) => {
      const p = surfAbd(x, z, 1.02);
      m.color('#cfc4e8', 0.25).mat('smooth'); m.save().t(p[0], p[1] + r * 0.4, p[2]); BS1.blob(m, r, r * 1.1, r, { noise: 0.12, seed: k, seg: 10, rings: 7 });
      m.color('#9a6adc', 1.0).mat('glow'); m.t(0, 0, 0); BS1.blob(m, r * 0.55, r * 0.6, r * 0.55, { seg: 8, rings: 5 });
      m.restore();
      m.color('#efeaf8').mat('paper'); for (let q = 0; q < 4; q++) { const a = q * 1.6 + k; m.save().t(p[0] + Math.cos(a) * r * 0.5, p[1] + r * 0.2, p[2] + Math.sin(a) * r * 0.5).ry(a); m.card(0.1, r * 1.6, { bend: 0.05 }); m.restore(); }
    });
    m.emissive(0);
  });
  // Spinnenbrut (Phase 2): winzige Spinnen auf dem Hinterleib
  regMesh('b2s_brut', (m) => {
    [[-0.6, -0.5, 0.5], [0.7, -1.3, -0.4], [-0.3, -2.1, 1.2], [0.2, -1.1, 2.2]].forEach(([x, z, rot], k) => {
      const p = surfAbd(x, z, 1.02); m.save().t(p[0], p[1] + 0.02, p[2]).ry(rot).s(0.8, 0.8, 0.8);
      m.color('#241a30').mat('smooth'); m.save().t(0, 0.1, 0); BS1.blob(m, 0.1, 0.08, 0.14, { seg: 8, rings: 5 }); m.restore(); m.save().t(0, 0.1, 0.16); BS1.blob(m, 0.07, 0.06, 0.07, { seg: 7, rings: 4 }); m.restore();
      m.color(GLOW, 2).mat('glow'); for (const sx of [-1, 1]) { m.save().t(sx * 0.03, 0.13, 0.22); m.sphere(0.016, { seg: 5, rings: 3 }); m.restore(); }
      m.emissive(0).color('#32264a').mat('smooth');
      for (let q = 0; q < 4; q++) for (const sx of [-1, 1]) BS1.gtube(m, [[sx * 0.06, 0.1, 0.1 - q * 0.06], [sx * 0.2, 0.2, 0.12 - q * 0.07], [sx * 0.3, 0.0, 0.14 - q * 0.08]], 0.01, 4);
      m.restore();
    });
  });
  // Kopf mit Augenwulst, Maulplatte
  regMesh('b2s_kopfplatte', (m) => {
    m.color(SH2).mat('smooth'); BS1.blob(m, 0.6, 0.4, 0.45, { noise: 0.12, seed: 31, seg: 14, rings: 9, fn: (x, y, z) => 1 + Math.max(0, z) * 0.06 });
    m.color(SH).mat('smooth'); m.save().t(0, -0.12, 0.3); BS1.blob(m, 0.4, 0.2, 0.3, { seg: 10, rings: 6 }); m.restore();
    // Stirnhörnchen
    m.color(VIO).mat('bone'); for (const sx of [-1, 1]) BS1.claw(m, [sx * 0.3, 0.32, 0.1], [sx * 0.5, 1, 0.2], 0.4, 0.06, 0.25, 6, [0, 0, 1], { col0: SH2, col1: '#c8a0f0', colAt: 0.5 });
    m.color(HAIR).mat('fur'); for (let k = 0; k < 14; k++) { const a = (k / 14 - 0.5) * 2.2; BS1.thorn(m, [Math.sin(a) * 0.55, 0.15 + (k % 2) * 0.08, Math.cos(a) * 0.4], [Math.sin(a), 0.6, 0.8], 0.2, 0.014, 4); }
    m.jitter(0.05, 31);
  });
  const eyes = (col, em, k) => (m) => {
    em = em * 0.5;
    m.color(col, em).mat('glow');
    [[0.2, 0.08, 0.38, 0.14], [0.4, 0.2, 0.28, 0.095], [0.12, 0.28, 0.34, 0.075], [0.5, 0.06, 0.2, 0.07], [0.3, 0.3, 0.22, 0.06], [0.58, 0.14, 0.1, 0.05]].forEach(([x, y, z, r]) => {
      for (const sx of [-1, 1]) { m.save().t(sx * x, y, z); m.sphere(r * k, { seg: 8, rings: 6 }); m.restore(); }
    });
    m.color('#fff', em + 0.4); for (const sx of [-1, 1]) { m.save().t(sx * 0.2, 0.1, 0.5); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore(); }
  };
  regMesh('b2s_augen', eyes(GLOW, 2.4, 1));
  regMesh('b2s_augen3', eyes('#ff3a50', 3, 1.3));
  regMesh('b2s_thorax', (m) => {
    m.color(SH).mat('smooth');
    BS1.blob(m, 0.95, 0.62, 1.0, { noise: 0.14, seed: 21, seg: 18, rings: 12, fn: (x, y, z) => 1 - Math.max(0, z) * 0.15 });
    // Rückenplatten / Grat
    m.color(SH2).mat('smooth');
    for (let k = 0; k < 4; k++) { m.save().t(0, 0.52 - k * 0.04, 0.45 - k * 0.3).rx(-0.15); BS1.blob(m, 0.5 - k * 0.04, 0.12, 0.2, { seg: 10, rings: 5, noise: 0.15, seed: k }); m.restore(); }
    m.color(VIO).mat('glow').emissive(0.9);
    const rid = []; for (let k = 0; k <= 8; k++) rid.push([0, 0.63 - k * 0.012, 0.75 - k * 0.2]); BS1.gtube(m, rid, 0.04, 5, { caps: false });
    m.emissive(0).color(HAIR).mat('fur');
    for (let k = 0; k < 44; k++) { const a = hash3(k, 4, 1) * TAU, u = hash3(k, 4, 2), x = Math.cos(a) * 0.9 * Math.sqrt(u), z = Math.sin(a) * 0.9 * Math.sqrt(u); BS1.thorn(m, [x, 0.6 * Math.sqrt(Math.max(0.05, 1 - u)), z], [x * 0.4, 1, z * 0.4 - 0.2], 0.2 + hash3(k, 4, 3) * 0.16, 0.014, 4); }
    m.jitter(0.06, 21).shadeByHeight(-0.6, 0.7, 0.35);
  });
  // Giftklauen
  regMesh('b2s_klaue', (m) => {
    m.color(SH2).mat('smooth'); BS1.gtube(m, [[0, 0.1, 0], [0, -0.15, 0.08], [0, -0.45, 0.14]], (t) => 0.17 - t * 0.04, 8, { noise: 0.1, seed: 4 });
    m.color('#e0d2f4').mat('bone'); BS1.claw(m, [0, -0.42, 0.14], [0, -1, 0.35], 0.75, 0.1, 0.45, 7, [1, 0, 0], { col0: '#9a88b8', col1: '#f6eeff', colAt: 0.5 });
    m.color(GLOW, 1.8).mat('glow'); m.save().t(0, -1.12, 0.46); m.sphere(0.05, { seg: 6, rings: 4 }); m.restore(); m.emissive(0);
  });
  regMesh('b2s_taster', (m) => {
    m.color(SH2).mat('smooth'); BS1.gtube(m, [[0, 0, 0], [0.04, -0.2, 0.18], [0.05, -0.45, 0.28], [0.04, -0.62, 0.22]], (t) => 0.1 - t * 0.04, 7, { noise: 0.1 });
    m.color('#a888d0'); m.save().t(0.04, -0.66, 0.22); m.sphere(0.08, { seg: 7, rings: 5 }); m.restore();
  });
  // Seidenfaden (Auftritt)
  regMesh('b2s_faden', (m) => { m.color('#f0ecf8').mat('paper'); m.card(0.06, 1, {}); m.ry(Math.PI / 2); m.card(0.06, 1, {}); });
  // Rückenkamm Phase 3
  regMesh('b2s_kamm', (m) => {
    for (let k = 0; k < 7; k++) { const z = -0.1 - k * 0.38, y = 0.78 - k * 0.04 + surfAbd(0, z, 1)[1] - 0.7; m.color(SH).mat('bone'); BS1.claw(m, [0, surfAbd(0, z, 1)[1], z], [0, 1, -0.5], 0.55 + (k % 3) * 0.1, 0.1, 0.2, 7, [1, 0, 0], { col0: '#3a2a50', col1: '#ff4a6a', colAt: 0.5 }); m.color('#ff4a6a', 2.2).mat('glow'); m.save().t(0, surfAbd(0, z, 1)[1] + 0.52 + (k % 3) * 0.1, z - 0.28); m.sphere(0.04, { seg: 5, rings: 3 }); m.restore(); m.emissive(0); }
  });

  function spinDef() {
    const P = [
      { n: 'root', piv: [0, 0, 0] },
      { n: 'body', p: 'root', piv: [0, 1.55, 0] },
      { n: 'thorax', p: 'body', mesh: 'b2s_thorax' },
      { n: 'head', p: 'thorax', piv: [0, 0.08, 0.88], mesh: 'b2s_kopfplatte' },
      { n: 'eyes', p: 'head', piv: [0, 0.14, 0.14], mesh: 'b2s_augen' },
      { n: 'eyes3', p: 'head', piv: [0, 0.14, 0.14], mesh: 'b2s_augen3' },
      { n: 'fangL', p: 'head', piv: [-0.26, -0.18, 0.5], mesh: 'b2s_klaue' },
      { n: 'fangR', p: 'head', piv: [0.26, -0.18, 0.5], mesh: 'b2s_klaue', ms: [-1, 1, 1] },
      { n: 'palpL', p: 'head', piv: [-0.48, -0.15, 0.38], mesh: 'b2s_taster' },
      { n: 'palpR', p: 'head', piv: [0.48, -0.15, 0.38], mesh: 'b2s_taster', ms: [-1, 1, 1] },
      { n: 'abd', p: 'body', piv: [0, 0.18, -0.8], mesh: 'b2s_hinterleib' },
      { n: 'pattern', p: 'abd', mesh: 'b2s_muster' },
      { n: 'sacs', p: 'abd', mesh: 'b2s_eier' },
      { n: 'brood', p: 'abd', mesh: 'b2s_brut' },
      { n: 'crest', p: 'abd', mesh: 'b2s_kamm' },
    ];
    const zs = [0.62, 0.3, -0.05, -0.42];
    for (let i = 0; i < 4; i++) for (const sg of [1, -1]) {
      const S = sg > 0 ? 'R' : 'L', ms = sg > 0 ? undefined : [-1, 1, 1];
      P.push({ n: 'f' + S + i, p: 'body', piv: [sg * 0.62, -0.05, zs[i]], mesh: 'b2s_schenkel', ms });
      P.push({ n: 't' + S + i, p: 'f' + S + i, piv: [sg * LF, 0, 0], mesh: 'b2s_schiene', ms });
    }
    const def = mkDef(P); def.kind = 'bs2Spin'; def.height = 3; def.sc = 1; return def;
  }

  const PHI = 1.05;
  const limb = (rig, S, i, sg, swing, lift, extraT, yawX) => {
    const a = ALPHA[i] + swing;
    setRot(rig, 'f' + S + i, 0, sg > 0 ? -a + (yawX || 0) : a - (yawX || 0), sg * lift);
    setRot(rig, 't' + S + i, 0, 0, -sg * (PHI + lift - (extraT || 0)));
  };
  ANIMS.bs2Spin = (rig, s) => {
    const S = BS1.st(rig), t = s.t || 0, w = clamp(s.walk || 0, 0, 1.2), ph = (s.phase || 0) * 0.62, ch = BS2.ch(S), ro = BS2.roar(s), phv = S.ph;
    const br = Math.sin(t * 1.7), A = ch ? ch.id : '';
    const L = {}; // je Bein: swing, lift, tib, yaw
    for (let i = 0; i < 4; i++) for (const sg of [1, -1]) {
      const off = ((i + (sg > 0 ? 0 : 1)) % 2) * Math.PI;
      L[(sg > 0 ? 'R' : 'L') + i] = { sg, i, swing: Math.sin(ph + off) * 0.3 * w + Math.sin(t * 1.1 + i * 1.7 + sg) * 0.03 * (1 - w), lift: 0.85 + Math.max(0, Math.cos(ph + off)) * 0.5 * w + Math.sin(t * 0.9 + i) * 0.03, tib: 0, yaw: 0 };
    }
    let bodyY = -Math.abs(Math.cos(ph)) * 0.07 * w + br * 0.02, bodyZ = 0, bx = 0, headX = 0, fang = 0.1 + Math.max(0, Math.sin(t * 0.8)) * 0.05, abdX = -0.06 + br * 0.015, abdY = 0, glow = 1;
    const all = (f) => { for (const k in L) f(L[k]); };
    const front = (f) => { for (const k of ['R0', 'L0', 'R1', 'L1']) f(L[k]); };
    if (ch) {
      const k = ch.k;
      if (A === 'leap') {
        const crouch = ch.wind * (1 - ch.hit), air = Math.sin(clamp(ch.hit, 0, 1) * Math.PI);
        bodyY += (-0.65 * crouch + 1.7 * air) * k; bx = (-0.2 * crouch + 0.25 * air) * k; abdX += 0.3 * crouch * k;
        all((l) => { l.lift += (-0.25 * crouch + 0.7 * air) * k; l.tib += 0.3 * crouch * k; });
        fang += 0.5 * air * k;
      } else if (A === 'volley') {
        const o = Math.sin(clamp(ch.p * 6, 0, 1) * Math.PI) * 0.0 + ch.wind * k;
        bx = -0.35 * o; headX = 0.25 * o; fang += 0.8 * o; bodyY -= 0.1 * o; abdX -= 0.4 * o;
        for (const q of ['R0', 'L0']) { L[q].lift += 0.9 * o; L[q].swing += 0.25 * o * (q[0] === 'R' ? -1 : 1); }
        headX += Math.sin(t * 14) * 0.03 * o;
      } else if (A === 'sweep' || A === 'spikes') {
        const sw = (ch.hit > 0 ? lerp(-0.5, 0.9, ch.hit) : -0.5 * ch.wind) * k;
        L.R0.lift += (0.9 * ch.wind) * k; L.R0.swing += sw * 1.1; L.L0.lift += (0.9 * ch.wind) * k; L.L0.swing -= sw * 1.1;
        L.R0.tib += 0.5 * ch.wind * k; L.L0.tib += 0.5 * ch.wind * k;
        bx = (-0.25 * ch.wind + 0.35 * ch.hit) * k; bodyY -= 0.15 * ch.hit * k; fang += 0.6 * ch.hit * k;
      } else if (A === 'summon') {
        const sh = Math.sin(t * 26) * 0.04 * ch.u * k;
        abdX -= (0.55 * ch.wind) * k; bodyZ = 0; bx = -0.3 * ch.wind * k; bodyY += (0.35 * ch.wind + sh) * k;
        all((l) => { l.lift += 0.2 * ch.wind * k + sh * 3; });
        front((l) => { l.lift += 0.4 * ch.wind * k; });
      } else if (A === 'zone') {
        bodyY -= 0.45 * ch.u * k; headX = 0.35 * ch.u * k; fang += 0.7 * ch.u * k; abdX += 0.25 * ch.u * k;
        all((l) => { l.lift -= 0.15 * ch.u * k; });
      } else if (A === 'nova' || A === 'teleport' || A === 'spin' || A === 'beam' || A === 'rain' || A === 'breath' || A === 'charge') {
        const up = ch.id === 'nova' ? ch.u : ch.wind * k;
        bx = -0.5 * up; headX = 0.3 * up; fang += 0.9 * up; bodyY += 0.15 * up;
        for (const q of ['R0', 'L0', 'R1', 'L1']) L[q].lift += 1.0 * up;
        if (ch.id === 'charge') { all((l) => { l.swing += Math.sin(t * 28 + l.i) * 0.22 * ch.hit; }); bx = 0.1 * ch.hit; bodyY -= 0.15 * ch.hit; }
      }
    }
    if (ro) { bx -= 0.55 * ro; headX += 0.2 * ro; fang += 0.9 * ro; bodyY += 0.1 * ro; for (const q of ['R0', 'L0', 'R1', 'L1']) { L[q].lift += 1.1 * ro; L[q].swing += Math.sin(t * 20) * 0.1 * ro; } }
    // Intro: am Faden herabgelassen, Beine angezogen
    const ip = BS1.introP(S.intro, 'drop');
    if (ip >= 0) {
      const lnd = easeOut(BS1.seg(ip, 0.62, 0.82)), air = 1 - lnd;
      setPos(rig, 'root', 0, 8 * (1 - easeInOut(BS1.seg(ip, 0, 0.62))), 0);
      all((l) => { l.lift += 0.8 * air; l.tib += 0.9 * air + Math.sin(t * 5 + l.i) * 0.15 * air; });
      bodyY -= 0.4 * lnd * (1 - BS1.seg(ip, 0.82, 0.95)); bx -= 0.5 * air;
      const r2 = Math.sin(BS1.seg(ip, 0.82, 1) * Math.PI); front((l) => { l.lift += 1.0 * r2; }); bx -= 0.5 * r2; fang += 0.9 * r2;
    }
    // Tod: Beine kippen nach oben, Körper sackt ab
    if (s.dead > 0) {
      const a1 = easeInOut(BS1.dp(s, 0, 0.45)), a2 = easeIn(BS1.dp(s, 0.3, 0.9));
      bodyY = -1.0 * a2 - 0.1 * a1; bx = -0.2 * a1; abdX = 0.3 * a2; headX = 0.3 * a1;
      all((l) => { l.lift = lerp(l.lift, 1.1 + l.i * 0.1, a1); l.tib = 1.4 * a2 + 0.4 * a1; l.swing += Math.sin(t * 30 + l.i) * 0.04 * (1 - a2); });
      fang = 0.9 * a1; glow = Math.max(0.0, 1 - a2 * 1.1);
    }
    for (const k in L) { const l = L[k]; limb(rig, k[0], k[1], l.sg, l.swing, l.lift, l.tib); }
    setPos(rig, 'body', 0, bodyY, bodyZ); setRot(rig, 'body', bx, 0, 0);
    setRot(rig, 'head', headX, Math.sin(t * 0.6) * 0.06, 0);
    setRot(rig, 'abd', abdX + bx * -0.3, abdY, 0);
    setRot(rig, 'fangL', fang, 0, 0.1 - fang * 0.2); setRot(rig, 'fangR', fang, 0, -0.1 + fang * 0.2);
    setRot(rig, 'palpL', Math.sin(t * 2.3) * 0.15, 0, 0); setRot(rig, 'palpR', Math.sin(t * 2.3 + 1) * 0.15, 0, 0);
    // Phasenteile
    const red = clamp((phv - 1.4) * 3, 0, 1);
    BS2.show(rig, 'sacs', clamp(phv * 1.3, 0, 1)); BS2.show(rig, 'brood', clamp((phv - 0.2) * 1.4, 0, 1)); BS2.show(rig, 'crest', easeOut(clamp(phv - 1, 0, 1)));
    BS2.show(rig, 'eyes', (1 - red) * glow + 0.001); BS2.show(rig, 'eyes3', red * glow + 0.001);
    BS2.em(rig, 'pattern', 0.1 + glow * (0.5 + Math.sin(t * (2 + phv * 2)) * 0.2) + phv * 0.2);
    if (s.hurt > 0) { setRot(rig, 'body', bx - 0.12 * s.hurt, 0, 0); }
  };

  const wisp = (x, y, z, col) => FX.add({ x, y, z, vx: rnd.range(-0.3, 0.3), vy: rnd.range(0.2, 0.7), vz: rnd.range(-0.3, 0.3), life: rnd.range(1.4, 2.4), size: 0.18, size2: 0.02, col, shape: 1, drag: 0.6 });
  BS1.boss('spinnerin', {
    def: spinDef,
    deathSlow: 0.4,
    fx(e, dt) {
      const ph = e.data.b1ph || 0, rage = ph > 1.4;
      if (rnd() < dt * (3 + ph * 3)) { const c = BS1.bone(e, 'abd', rnd.range(-0.8, 0.8), 1.0, rnd.range(-2.2, -0.6)); if (c) wisp(c[0], c[1], c[2], rage ? [1, 0.4, 0.5] : [0.85, 0.45, 1]); }
      if (rnd() < dt * 4) { const c = BS1.bone(e, 'fangL', 0, -1.1, 0.46); if (c) FX.add({ x: c[0], y: c[1], z: c[2], vy: -1.5, life: 0.7, size: 0.07, size2: 0.02, col: [0.6, 1, 0.3], shape: 1, grav: 1 }); }
      BS2.steps(e, ['tL3', 'tR3'], 0.62, 0.0, 0.3);
      const sp = Math.floor((e.walkPh * 0.62) / Math.PI + 0.5);
      if (e._b2s !== undefined && sp !== e._b2s && e.walkAmt > 0.3) AUDIO.play('step', posVol(e) * 0.5, 1.6);
      e._b2s = sp;
    },
    draw(e, R) {
      const ph = e.data.b1ph || 0, run = e.run, k = BS2.deadK(e); if (!run) return;
      const red = clamp(ph - 1.3, 0, 1);
      BS2.light(e, 'abd', 5 + ph, lerp(0.9, 1.4, red), lerp(0.4, 0.2, red), lerp(1.3, 0.5, red), 0, 0.8, -1.4, k);
      BS2.light(e, 'head', 3.5, lerp(0.8, 1.4, red), lerp(0.3, 0.2, red), lerp(1.2, 0.4, red), 0, 0.2, 1.0, k);
      const I = e.data.b1intro;
      if (I && I.kind === 'drop' && I.t < I.dur * 0.7) { const p = e.rig.def.idx.root, y = e.rig.pos[p * 3 + 1]; R.pushMesh('b2s_faden', _b2m(e.x, e.y + y + 1.8, e.z, 14), 1, 1, 1, 0.4, 0, 0.9); }
    },
    death(e, d0, d1) {
      const cross = (v) => d0 < v && d1 >= v;
      if (cross(0.02)) { AUDIO.play('roar', 1, 0.7); for (let i = 0; i < 20; i++) { const c = BS1.bone(e, 'abd', rnd.range(-1, 1), 0.8, rnd.range(-2.4, -0.5)); if (c) wisp(c[0], c[1], c[2], [0.85, 0.45, 1]); } }
      if (cross(0.55)) { G.shake = Math.max(G.shake, 0.6); AUDIO.play('slam', 1, 0.7); FXK.dust(e.x, e.y + 0.2, e.z, 16); FX.debris(e.x, e.y + 0.5, e.z, 22, [[0.2, 0.15, 0.3], [0.5, 0.3, 0.7]], { speed: 5, s: 0.2 }); }
      if (cross(0.9)) { const c = BS1.bone(e, 'abd', 0, 0.9, -1.4); if (c) { FXK.magic(c[0], c[1], c[2], [0.85, 0.45, 1], 36); FX.ring(c[0], e.y + 0.3, c[2], 1, 30, { out: 6, life: 0.8, size: 0.3, col: [0.85, 0.45, 1] }); } AUDIO.play('heal', 0.9); }
    },
  });
}
