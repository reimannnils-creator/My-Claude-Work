// Boss 6: Der Echofresser – was in der Tiefe singt. Blinder, gebückter Höhlenkoloss mit schiefergrauer Plattenhaut, riesigen
// Schalltrichter-Ohren, einem Rundmaul aus gegenläufig drehenden Zahnringen, Knöchelgang auf Fäusten und singenden Kristallen am Rücken.
// Phasen: 60 % Kristalle wachsen und leuchten, 30 % ohrenbetäubendes Echo (Ringe fliegen aus dem Maul, Kristalle lodern, Ohren spannen).

{
  const HIDE = '#6a67a6', HIDE2 = '#4f4c88', PLATE = '#8d8ac4', CRY = '#62d0f8', GLOW = '#7fe4ff', TOOTH = '#d4ecff', DEEP = '#0c1030';

  const plates = (m, n, rx, ry, rz, seed, y0 = 0, sz = 0.3) => {
    m.color(PLATE).mat('stone');
    for (let k = 0; k < n; k++) { const u = hash3(k, seed, 1), v = hash3(k, seed, 2), a = u * TAU, h = (v - 0.5) * 1.6, rr = Math.sqrt(Math.max(0.05, 1 - h * h)); const p = [Math.cos(a) * rx * rr, y0 + h * ry, Math.sin(a) * rz * rr]; const nn = V3.norm([p[0] / rx, h, p[2] / rz]); m.save().t(p[0], p[1], p[2]); BS1.alignY(m, nn[0], nn[1], nn[2]); BS1.blob(m, sz * (0.7 + hash3(k, seed, 3) * 0.6), sz * 0.3, sz * (0.7 + hash3(k, seed, 4) * 0.5), { noise: 0.3, seed: k, seg: 7, rings: 4 }); m.restore(); }
  };

  regMesh('b6e_becken', (m) => {
    m.color(HIDE).mat('skin'); BS1.blob(m, 0.95, 0.6, 0.8, { noise: 0.16, seed: 3, seg: 14, rings: 9 });
    plates(m, 9, 0.95, 0.6, 0.8, 4, 0, 0.3);
    m.jitter(0.06, 3).shadeByHeight(-0.6, 0.6, 0.3);
  });
  regMesh('b6e_ober', (m) => {
    m.color(HIDE).mat('skin'); BS1.gtube(m, BS1.path([0, 0.1, 0], [0, -0.85, 0.12], 6, { wob: 0.05, seed: 2 }), (t) => 0.52 - t * 0.12, 11, { noise: 0.16, seed: 5 });
    plates(m, 7, 0.48, 0.5, 0.48, 6, -0.4, 0.22);
    m.jitter(0.06, 5).shadeByHeight(-1, 0.1, 0.3);
  });
  regMesh('b6e_unter', (m) => {
    m.color(HIDE2).mat('skin'); BS1.gtube(m, BS1.path([0, 0.05, 0], [0, -0.85, -0.05], 6, { wob: 0.05, seed: 3 }), (t) => 0.38 + t * 0.1, 10, { noise: 0.16, seed: 7 });
    m.color(CRY, 0.3).mat('crystal'); BS2.shard(m, [0.3, -0.3, 0.1], [1, 0.6, 0.1], 0.4, 0.08, 5); BS2.shard(m, [-0.3, -0.5, 0.0], [-1, 0.5, 0.1], 0.35, 0.07, 5);
    m.jitter(0.06, 7);
  });
  regMesh('b6e_fuss', (m) => {
    m.color(HIDE).mat('skin'); m.save().t(0, 0.18, 0.15); BS1.blob(m, 0.52, 0.22, 0.65, { noise: 0.14, seed: 3, seg: 10, rings: 6 }); m.restore();
    m.color(TOOTH).mat('bone'); for (let k = 0; k < 3; k++) BS1.claw(m, [(k - 1) * 0.25, 0.14, 0.62], [0, -0.1, 1], 0.4, 0.09, 0.1, 6, [0, 1, 0], { col0: HIDE, col1: TOOTH, colAt: 0.4 });
    m.jitter(0.06, 8);
  });
  regMesh('b6e_rumpf', (m) => {
    m.color(HIDE).mat('skin'); m.save().t(0, 0.55, 0); BS1.blob(m, 1.05, 0.9, 0.95, { noise: 0.12, seed: 10, seg: 16, rings: 11 }); m.restore();
    // Rückenplatten als gestaffelte Bänder
    m.color(PLATE).mat('stone');
    for (let k = 0; k < 5; k++) { const y = 0.2 + k * 0.3, pts = []; for (let j = 0; j <= 12; j++) { const a = -1.6 + j / 12 * 3.2; pts.push([Math.sin(a) * (1.06 - k * 0.04) * (1 - Math.abs(a) * 0.04), y, -Math.cos(a) * (0.98 - k * 0.04)]); } BS1.gtube(m, pts, 0.1, 6, { noise: 0.2, seed: k + 5, caps: false }); }
    m.jitter(0.06, 10).shadeByHeight(-0.3, 1.5, 0.3);
  });
  regMesh('b6e_brust', (m) => {
    m.color(HIDE).mat('skin'); m.save().t(0, 0.6, 0); BS1.blob(m, 1.5, 1.0, 1.15, { noise: 0.1, seed: 12, seg: 18, rings: 12, fn: (x, y, z) => 1 + Math.max(0, y) * 0.1 }); m.restore();
    plates(m, 16, 1.45, 0.95, 1.1, 14, 0.6, 0.38);
    // Schultermassive
    for (const sx of [-1, 1]) { m.color(HIDE2).mat('skin'); m.save().t(sx * 1.35, 0.85, 0); BS1.blob(m, 0.65, 0.6, 0.62, { noise: 0.2, seed: 17 + sx, seg: 12, rings: 8 }); m.restore(); }
    m.jitter(0.06, 12).shadeByHeight(-0.4, 1.7, 0.3);
  });
  const cluster = (seed, n, h) => (m) => {
    m.color(CRY, 0.7).mat('crystal');
    BS2.shard(m, [0, -0.1, 0], [0, 1, 0.05], h, 0.2, 6);
    for (let k = 0; k < n; k++) { const a = k / n * TAU + seed, t = 0.35 + hash3(k, seed, 1) * 0.35; BS2.shard(m, [Math.cos(a) * 0.13, -0.05, Math.sin(a) * 0.13], [Math.cos(a) * 0.8, 1, Math.sin(a) * 0.8], h * t, 0.1 + hash3(k, seed, 2) * 0.05, 5); }
    m.color(HIDE2).mat('stone'); m.save().t(0, -0.05, 0); BS1.blob(m, 0.34, 0.14, 0.34, { noise: 0.3, seed, seg: 8, rings: 4, hemi: true }); m.restore();
    m.emissive(0);
  };
  regMesh('b6e_kristall1', cluster(1, 6, 1.7)); regMesh('b6e_kristall2', cluster(2, 5, 1.3)); regMesh('b6e_kristall3', cluster(3, 5, 1.0));
  regMesh('b6e_kopf', (m) => {
    m.color(HIDE).mat('skin');
    m.save().t(0, 0.1, 0.1); BS1.blob(m, 0.95, 0.85, 0.9, { noise: 0.1, seed: 21, seg: 16, rings: 11 }); m.restore();
    // Maulrahmen: dicker Steinring mit Zacken
    m.color(PLATE).mat('stone'); m.save().t(0, 0.0, 0.82).rx(Math.PI / 2); m.torus(0.62, 0.16, 18, 8); m.restore();
    m.color(TOOTH).mat('bone'); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; m.save().t(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.95).ry(0); BS1.alignY(m, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.9); m.cone(0.06, 0.28 + (k % 2) * 0.1, 5, { flat: true }); m.restore(); }
    // dunkler Schlund mit Leuchten
    m.color(DEEP).mat('smooth'); m.save().t(0, 0.0, 0.62); BS1.blob(m, 0.58, 0.58, 0.32, { seg: 12, rings: 8 }); m.restore();
    // Sinnesgruben über dem Maul
    m.color(GLOW, 1.6).mat('glow'); for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.32; m.save().t(Math.sin(a) * 0.7, 0.68 + Math.cos(a * 2) * 0.05, 0.62 * Math.cos(a)); m.sphere(0.05, { seg: 6, rings: 4 }); m.restore(); } m.emissive(0);
    m.color(CRY, 0.3).mat('crystal'); for (let k = 0; k < 3; k++) BS2.shard(m, [(k - 1) * 0.3, 0.85, -0.1], [(k - 1) * 0.4, 1, -0.3], 0.55 + (k === 1 ? 0.3 : 0), 0.09, 5); m.emissive(0);
    m.jitter(0.06, 21).shadeByHeight(-0.7, 1, 0.3);
  });
  regMesh('b6e_ring1', (m) => { // äußerer Zahnring
    m.color(TOOTH).mat('bone'); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; m.save().t(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0); BS1.alignY(m, -Math.cos(a) * 0.5, -Math.sin(a) * 0.5, 0.8); m.cone(0.07, 0.3, 5, { flat: true }); m.restore(); }
    m.color(PLATE).mat('stone'); m.torus(0.5, 0.035, 16, 5);
  });
  regMesh('b6e_ring2', (m) => {
    m.color('#a8d4f0', 0.4).mat('crystal'); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.2; m.save().t(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0); BS1.alignY(m, -Math.cos(a) * 0.4, -Math.sin(a) * 0.4, 0.9); m.cone(0.055, 0.24, 5, { flat: true }); m.restore(); }
    m.emissive(0);
  });
  regMesh('b6e_kern', (m) => { m.color(GLOW, 2).mat('glow'); m.sphere(0.2, { seg: 10, rings: 7 }); m.color('#ffffff', 2.4); m.sphere(0.1, { seg: 8, rings: 5 }); m.emissive(0); });
  regMesh('b6e_ohr', (m) => {
    // Schalltrichter: flache Schüssel auf kurzem Stiel, Rippen aus Kristall
    m.color(HIDE2).mat('skin'); BS1.gtube(m, [[0, -0.1, 0], [0.25, 0, 0], [0.5, 0.15, 0]], (t) => 0.16 - t * 0.04, 8, { noise: 0.1 });
    m.save().t(0.55, 0.2, 0).rz(-0.7);
    m.lathe([[0.04, 0], [0.4, 0.06], [0.8, 0.28], [1.05, 0.62], [0.98, 0.64], [0.74, 0.34], [0.38, 0.1], [0.0, 0.03]], 18);
    m.color(PLATE).mat('stone'); m.save().t(0, 0.63, 0); m.torus(1.0, 0.045, 18, 5); m.restore();
    m.restore();
    m.save().t(0.55, 0.2, 0).rz(-0.7); m.color(GLOW, 0.8).mat('glow');
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; BS1.gtube(m, [[Math.cos(a) * 0.08, 0.05, Math.sin(a) * 0.08], [Math.cos(a) * 0.45, 0.1, Math.sin(a) * 0.45], [Math.cos(a) * 0.82, 0.3, Math.sin(a) * 0.82]], 0.018, 4, { caps: false }); }
    m.emissive(0); m.restore();
    m.jitter(0.05, 22);
  });
  regMesh('b6e_arm', (m) => {
    m.color(HIDE).mat('skin'); BS1.gtube(m, BS1.path([0, 0.1, 0], [0, -1.25, 0.1], 7, { wob: 0.08, seed: 31 }), (t) => 0.46 - t * 0.06, 11, { noise: 0.16, seed: 33 });
    plates(m, 8, 0.45, 0.65, 0.45, 34, -0.55, 0.2);
    m.jitter(0.06, 31).shadeByHeight(-1.3, 0.2, 0.3);
  });
  regMesh('b6e_uarm', (m) => {
    m.color(HIDE2).mat('skin'); BS1.gtube(m, BS1.path([0, 0.05, 0], [0, -1.2, 0.1], 7, { wob: 0.06, seed: 37 }), (t) => 0.38 + t * t * 0.18, 11, { noise: 0.16, seed: 38 });
    m.color(PLATE).mat('stone'); for (let k = 0; k < 4; k++) { m.save().t(0, -0.2 - k * 0.28, 0.0); m.cyl(0.46 + k * 0.04, 0.46 + k * 0.04, 0.12, 10, { caps: false, noise: 0.15 }); m.restore(); }
    m.color(CRY, 0.3).mat('crystal'); for (let k = 0; k < 3; k++) BS2.shard(m, [0, -0.35 - k * 0.3, -0.4], [0.1, 0.5, -1], 0.4, 0.08, 5); m.emissive(0);
    m.jitter(0.06, 37);
  });
  regMesh('b6e_hand', (m) => {
    m.color(HIDE).mat('skin'); m.save().t(0, -0.2, 0.05); BS1.blob(m, 0.55, 0.42, 0.5, { noise: 0.14, seed: 51, seg: 12, rings: 8 }); m.restore();
    m.color(PLATE).mat('stone'); for (let k = 0; k < 4; k++) { m.save().t((k - 1.5) * 0.28, -0.35, 0.38); BS1.blob(m, 0.16, 0.14, 0.14, { noise: 0.3, seed: k, seg: 7, rings: 5 }); m.restore(); }
    m.color(TOOTH).mat('bone'); for (let k = 0; k < 4; k++) BS1.claw(m, [(k - 1.5) * 0.26, -0.4, 0.45], [0, -0.45, 1], 0.5, 0.085, 0.15, 6, [0, 1, 0], { col0: HIDE, col1: TOOTH, colAt: 0.35 });
    m.jitter(0.06, 51);
  });

  function echoDef() {
    const P = [
      { n: 'root', piv: [0, 0, 0] },
      { n: 'hips', p: 'root', piv: [0, 1.55, 0] },
      { n: 'pelvis', p: 'hips', mesh: 'b6e_becken' },
      { n: 'torso', p: 'hips', piv: [0, 0.25, 0], mesh: 'b6e_rumpf' },
      { n: 'chest', p: 'torso', piv: [0, 0.85, 0.05], mesh: 'b6e_brust' },
      { n: 'cry1', p: 'chest', piv: [0, 1.4, -0.7], mesh: 'b6e_kristall1' },
      { n: 'cry2', p: 'chest', piv: [-0.75, 1.3, -0.5], mesh: 'b6e_kristall2' },
      { n: 'cry3', p: 'chest', piv: [0.8, 1.25, -0.5], mesh: 'b6e_kristall3' },
      { n: 'cry4', p: 'chest', piv: [-1.3, 1.5, 0.1], mesh: 'b6e_kristall3' },
      { n: 'cry5', p: 'chest', piv: [1.3, 1.5, 0.1], mesh: 'b6e_kristall2' },
      { n: 'head', p: 'chest', piv: [0, 1.1, 0.9], mesh: 'b6e_kopf' },
      { n: 'ring1', p: 'head', piv: [0, 0, 0.9], mesh: 'b6e_ring1' },
      { n: 'ring2', p: 'head', piv: [0, 0, 0.78], mesh: 'b6e_ring2' },
      { n: 'throat', p: 'head', piv: [0, 0, 0.62], mesh: 'b6e_kern' },
      { n: 'earL', p: 'head', piv: [-0.8, 0.45, -0.2], mesh: 'b6e_ohr', ms: [-1, 1, 1] },
      { n: 'earR', p: 'head', piv: [0.8, 0.45, -0.2], mesh: 'b6e_ohr' },
    ];
    for (const sx of [-1, 1]) {
      const S = sx < 0 ? 'L' : 'R', ms = sx < 0 ? [-1, 1, 1] : undefined;
      P.push({ n: 'arm' + S, p: 'chest', piv: [sx * 1.5, 0.95, 0.1], mesh: 'b6e_arm', ms });
      P.push({ n: 'fore' + S, p: 'arm' + S, piv: [0, -1.3, 0.1], mesh: 'b6e_uarm', ms });
      P.push({ n: 'hand' + S, p: 'fore' + S, piv: [0, -1.25, 0.1], mesh: 'b6e_hand', ms });
      P.push({ n: 'leg' + S, p: 'hips', piv: [sx * 0.7, -0.15, 0], mesh: 'b6e_ober', ms });
      P.push({ n: 'shin' + S, p: 'leg' + S, piv: [0, -0.9, 0.1], mesh: 'b6e_unter', ms });
      P.push({ n: 'foot' + S, p: 'shin' + S, piv: [0, -0.9, -0.05], mesh: 'b6e_fuss', ms });
    }
    const def = mkDef(P); def.kind = 'bs2Echo'; def.height = 4.4; def.sc = 1; return def;
  }

  ANIMS.bs2Echo = (rig, s) => {
    const S = BS1.st(rig), t = s.t || 0, w = clamp(s.walk || 0, 0, 1.3), ph = (s.phase || 0) * 0.55, ch = BS2.ch(S), ro = BS2.roar(s), phv = S.ph;
    const br = Math.sin(t * 1.3), sn = Math.sin(ph), cs = Math.cos(ph);
    let hipY = -Math.abs(cs) * 0.12 * w + br * 0.03, torso = 0.55, chestX = 0.1, headX = -0.2, headY = Math.sin(t * 0.5) * 0.2 * (1 - w), mouth = 0.15 + Math.max(0, Math.sin(t * 0.9)) * 0.1, earS = 0, ringSp = 1, thr = 0.3;
    // Knöchelgang: Arme schwingen gegenläufig zu den Beinen
    let aL = [0.25 - sn * 0.5 * w, 0, -0.08], aR = [0.25 + sn * 0.5 * w, 0, 0.08], fL = [-0.2 - Math.max(0, sn) * 0.5 * w, 0, 0], fR = [-0.2 - Math.max(0, -sn) * 0.5 * w, 0, 0];
    let lg = { L: [-sn * 0.5 * w, Math.max(0, -cs) * 0.9 * w], R: [sn * 0.5 * w, Math.max(0, cs) * 0.9 * w] }, crouch = 0, tw = 0, cry = 0;
    if (ch) {
      const k = ch.k, id = ch.id;
      if (id === 'slam' || id === 'spikes') {
        const up = ch.wind, dn = ch.hit; const a = lerp(-2.6 * up + 0.25 * (1 - up), 0.1, dn) * k + 0.25 * (1 - k); aL = [a, 0, 0.3 * up * (1 - dn) * k]; aR = [a, 0, -0.3 * up * (1 - dn) * k]; fL = fR = [lerp(-0.4 * up, -0.1, dn) * k - 0.2, 0, 0];
        torso = 0.55 + (lerp(-0.7 * up, 0.35, dn)) * k; headX = lerp(-0.3 * up, 0.35, dn) * k - 0.2; crouch = dn * k * 0.4; mouth = 0.5 * dn * k + 0.15;
      } else if (id === 'sweep') {
        const wd = ch.wind, hit = ch.hit; tw = lerp(0.8 * wd, -0.9, hit) * k; aR = [-1.1 * Math.max(wd, hit) * k + 0.25 * (1 - k), lerp(0.7 * wd, -0.6, hit) * k, 0.4 * k]; torso = 0.55 - 0.2 * wd * k;
      } else if (id === 'charge') {
        const f = ch.wind * k; torso = 0.55 + 0.35 * f; headX = -0.4 * f; aL = [0.5 * f + 0.25 * (1 - f), 0, -0.1]; aR = [0.5 * f + 0.25 * (1 - f), 0, 0.1]; hipY -= 0.3 * f; mouth = 0.4 * f + 0.15;
        if (ch.hit > 0 && ch.hit < 1) { const q = Math.sin(t * 22); lg = { L: [q * 0.9, Math.max(0, -q) * 1.1], R: [-q * 0.9, Math.max(0, q) * 1.1] }; aL = [-q * 1.1, 0, -0.1]; aR = [q * 1.1, 0, 0.1]; hipY += Math.abs(q) * 0.2; }
      } else if (id === 'nova' || id === 'summon') { // Aufbäumen + Schrei
        const up = ch.id === 'nova' ? ch.u : ch.wind * k; torso = 0.55 - 1.0 * up; headX = -0.2 - 0.5 * up; aL = [0.25 - 1.3 * up, 0, -0.9 * up]; aR = [0.25 - 1.3 * up, 0, 0.9 * up]; mouth = 0.15 + 0.85 * up; earS = up; ringSp = 1 + 5 * up; thr = 1.5 * up + 0.3; cry = up; hipY += 0.2 * up;
      } else if (id === 'rain' || id === 'beam') {
        const up = ch.wind * k; torso = 0.55 - (id === 'rain' ? 0.9 : 0.2) * up; headX = (id === 'rain' ? -0.6 : 0.2) * up - 0.2; aL = [0.25 - 0.8 * up, 0, -0.5 * up]; aR = [0.25 - 0.8 * up, 0, 0.5 * up]; mouth = 0.15 + 0.85 * up; earS = up; ringSp = 1 + 7 * up; thr = 0.3 + 2 * up; cry = up;
      }
    }
    if (ro) { torso = 0.55 - 0.9 * ro; headX = -0.2 - 0.6 * ro; aL = [0.25 - 1.2 * ro, 0, -0.8 * ro]; aR = [0.25 - 1.2 * ro, 0, 0.8 * ro]; mouth = 0.15 + 0.85 * ro; earS = Math.max(earS, ro); ringSp += 4 * ro; thr += 1.2 * ro; cry = Math.max(cry, ro); }
    // Intro: aus der Decke herabgleiten? – hier: lauschendes Aufrichten
    const ip = BS1.introP(S.intro, 'listen');
    if (ip >= 0) { const o = Math.sin(BS1.seg(ip, 0.5, 1) * Math.PI), l = 1 - BS1.seg(ip, 0.0, 0.5); torso = 0.55 + 0.5 * l - 0.8 * o; headX = -0.2 + 0.3 * l - 0.5 * o; earS = 0.6 * (1 - l) + o; mouth = 0.15 + 0.8 * o; aL = [0.25 - 1.1 * o + 0.2 * l, 0, -0.7 * o]; aR = [0.25 - 1.1 * o + 0.2 * l, 0, 0.7 * o]; cry = o; ringSp += 4 * o; thr += o; hipY -= 0.3 * l; }
    if (s.dead > 0) { const a1 = easeInOut(BS1.dp(s, 0, 0.3)), a2 = easeIn(BS1.dp(s, 0.25, 0.85)); torso = 0.55 - 0.3 * a1 + 1.0 * a2; headX = -0.4 * a1 + 0.5 * a2; aL = [0.25 - 0.6 * a1 - 0.2 * a2, 0, -0.6 * a1]; aR = [0.25 - 0.6 * a1 - 0.2 * a2, 0, 0.6 * a1]; crouch = a2 * 1.1; hipY -= 0.9 * a2; mouth = 0.15 + 0.8 * a1; earS = 0.3 * a1; thr = 0.3 * (1 - a2); cry = 0; }
    const legP = (S2, sg) => { setRot(rig, 'leg' + S2, lg[S2][0] - crouch * 0.6, 0, sg * 0.03); setRot(rig, 'shin' + S2, lg[S2][1] + crouch * 1.2 + 0.2, 0, 0); setRot(rig, 'foot' + S2, -(lg[S2][0] - crouch * 0.6) - (lg[S2][1] + crouch * 1.2 + 0.2) + 0.1, 0, 0); };
    legP('L', -1); legP('R', 1);
    setPos(rig, 'hips', 0, hipY, 0); setRot(rig, 'hips', 0, tw * 0.4 + Math.sin(ph) * 0.06 * w, Math.sin(ph) * 0.04 * w);
    setRot(rig, 'torso', torso * 0.6, tw * 0.6, 0); setRot(rig, 'chest', chestX + torso * 0.4 + br * 0.015, tw * 0.4, 0);
    setRot(rig, 'head', headX, headY, 0);
    setRot(rig, 'armL', aL[0], aL[1], aL[2]); setRot(rig, 'armR', aR[0], aR[1], aR[2]); setRot(rig, 'foreL', fL[0], 0, 0); setRot(rig, 'foreR', fR[0], 0, 0); setRot(rig, 'handL', -0.1 - aL[0] * 0.5, 0, 0); setRot(rig, 'handR', -0.1 - aR[0] * 0.5, 0, 0);
    // Ohren spannen sich auf, Zahnringe gegenläufig, Schlund glüht
    const ep = 0.15 + earS * 0.5 + clamp(phv - 1, 0, 1) * 0.25 + Math.sin(t * 2.5) * 0.03;
    setRot(rig, 'earL', 0, ep, 0.0); setRot(rig, 'earR', 0, -ep, 0.0);
    const sp = t * ringSp; S.rs = (S.rs || 0); setRot(rig, 'ring1', 0, 0, sp * 0.9); setRot(rig, 'ring2', 0, 0, -sp * 1.3);
    const mo = mouth; setScl(rig, 'ring1', 0.8 + mo * 0.5); setScl(rig, 'ring2', 0.7 + mo * 0.7); setScl(rig, 'throat', 0.5 + thr * 0.9 + Math.sin(t * 6) * 0.05);
    BS2.em(rig, 'throat', 0.2 + thr * 0.6);
    // Kristalle wachsen mit den Phasen und flammen bei Schreien auf
    const grow = [0.5 + phv * 0.4, 0.4 + phv * 0.5, 0.3 + phv * 0.5, clamp(phv * 1.2 - 0.3, 0, 1), clamp(phv * 1.2 - 0.5, 0, 1)];
    for (let k = 0; k < 5; k++) { const g = grow[k] * (1 + cry * 0.25 + Math.sin(t * 7 + k) * 0.03 * (1 + phv)); BS2.show(rig, 'cry' + (k + 1), g); }
    if (s.hurt > 0) { addRot(rig, 'chest', -0.1 * s.hurt, 0, 0); addRot(rig, 'head', -0.12 * s.hurt, 0, 0); }
  };

  const note = (x, y, z) => FX.add({ x, y, z, vx: rnd.range(-0.4, 0.4), vy: rnd.range(0.4, 1), vz: rnd.range(-0.4, 0.4), life: rnd.range(1, 1.8), size: 0.1, size2: 0.02, col: [0.5, 0.9, 1], shape: 1, drag: 0.5 });
  BS1.boss('echofresser', {
    def: echoDef,
    deathSlow: 0.4,
    fx(e, dt) {
      const ph = e.data.b1ph || 0;
      if (rnd() < dt * (3 + ph * 4)) { const c = BS1.bone(e, 'cry' + (1 + ((rnd() * 5) | 0)), 0, rnd.range(0.2, 1.4), 0); if (c) note(c[0], c[1], c[2]); }
      if (e.atkInfo || (e.data.b1a && ['nova', 'beam', 'rain'].includes(e.data.b1a.id))) if (rnd() < dt * 4) { const c = BS1.bone(e, 'throat', 0, 0, 0.4); if (c) FX.ring(c[0], c[1], c[2], 0.3, 14, { out: 3, life: 0.4, size: 0.12, col: [0.5, 0.9, 1] }); }
      BS2.steps(e, ['footL', 'footR'], 0.55, 0.14, 0.8);
    },
    onAct(e, id) { if (id === 'nova' || id === 'summon') { setTimeout(() => { if (!e.alive) return; const c = BS1.bone(e, 'throat', 0, 0, 0.6); if (c) { FX.ring(c[0], c[1], c[2], 0.6, 30, { out: 6, life: 0.7, size: 0.2, col: [0.5, 0.9, 1] }); AUDIO.play('whoosh', posVol(e), 0.5); } }, 650); } },
    draw(e, R) {
      const ph = e.data.b1ph || 0, k = BS2.deadK(e);
      BS2.light(e, 'throat', 6 + ph, 0.35, 0.9, 1.5, 0, 0, 0.6, k);
      BS2.light(e, 'cry1', 5 + ph * 2, 0.3, 0.8, 1.4, 0, 0.8, 0, k * (0.6 + ph * 0.3));
    },
    death(e, d0, d1) {
      const cross = (v) => d0 < v && d1 >= v;
      if (cross(0.02)) { AUDIO.play('roar', 1, 0.5); for (let i = 0; i < 24; i++) { const c = BS1.bone(e, 'chest', rnd.range(-1.4, 1.4), rnd.range(0, 2), rnd.range(-1, 1)); if (c) note(c[0], c[1], c[2]); } }
      if (cross(0.55)) { G.shake = Math.max(G.shake, 0.8); AUDIO.play('slam', 1, 0.6); FXK.dust(e.x, e.y + 0.2, e.z + 1, 22); FX.debris(e.x, e.y + 0.8, e.z, 36, [[0.35, 0.35, 0.55], [0.4, 0.8, 1]], { speed: 6, s: 0.24 }); }
      if (cross(0.9)) { const c = BS1.bone(e, 'throat'); if (c) { FXK.magic(c[0], c[1], c[2], [0.5, 0.9, 1], 40); FX.ring(c[0], e.y + 0.3, c[2], 1, 36, { out: 9, life: 0.9, size: 0.3, col: [0.5, 0.9, 1] }); } AUDIO.play('heal', 0.9); }
    },
  });
  if (typeof ENEMIES !== 'undefined' && ENEMIES.boss_echofresser) { ENEMIES.boss_echofresser.height = 4.6; ENEMIES.boss_echofresser.radius = 1.9; }
}
