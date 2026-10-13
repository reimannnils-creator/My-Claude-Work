// Boss 1: Der Dornenwächter – Hüter des alten Hains. Riesiges, gebeugtes Baumwesen aus Borke, Wurzeln, Moos und Dornen,
// mit leuchtendem Herzsamen in der Brusthöhle und einer Blätterkrone. Phasen: 66 % Saftadern + Blüten, 33 % Dornenkrone + rote Augen.

{
  const BARK = '#5a3c25', BARK2 = '#6e4b2e', BARKD = '#3b2716', MOSS = '#5e8e2c', MOSS2 = '#7aa83a', LEAF = '#478f2c', LEAF2 = '#6aae3a';
  const THORN = '#6b2342', THORNT = '#e0809c', GLOW = '#d4ff58', CAV = '#140c06';

  // Becken: Wurzelknoten
  regMesh('b1d_becken', (m) => {
    m.color(BARK).mat('bark');
    BS1.blob(m, 0.95, 0.6, 0.78, { noise: 0.32, seed: 11, seg: 16, rings: 9 });
    m.color(BARKD);
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * TAU + 0.3, c = Math.cos(a), s = Math.sin(a);
      BS1.gtube(m, BS1.path([c * 0.55, 0.38, s * 0.45], [c * 1.02, -0.25, s * 0.82], 6, { bend: 0.22, side: [c, 0.3, s], seed: k }), (t) => 0.17 - t * 0.09, 7, { noise: 0.3, seed: k + 3 });
    }
    m.color(MOSS).mat('moss');
    m.save().t(0.05, 0.32, 0.12); BS1.blob(m, 0.72, 0.2, 0.55, { noise: 0.5, seed: 4, hemi: true, seg: 14, rings: 4 }); m.restore();
    m.jitter(0.07, 3).shadeByHeight(-0.6, 0.4, 0.35);
  });

  // Oberschenkel (Ursprung Hüfte, nach unten)
  regMesh('b1d_ober', (m) => {
    m.color(BARK2).mat('bark');
    BS1.gtube(m, BS1.path([0, 0.2, 0], [0, -1.02, 0.1], 7, { bend: 0.08, side: [0, 0, 1], wob: 0.08, seed: 2 }), (t) => 0.45 - t * 0.12, 11, { noise: 0.32, seed: 5 });
    m.color(BARK); m.save().t(0, -0.98, 0.1); BS1.blob(m, 0.36, 0.34, 0.36, { noise: 0.45, seed: 9, seg: 12, rings: 8 }); m.restore();
    // Rindenwülste
    m.color('#7d5836');
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; BS1.gtube(m, BS1.path([Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42], [Math.cos(a + 0.4) * 0.34, -0.9, Math.sin(a + 0.4) * 0.34 + 0.08], 5, { wob: 0.06, seed: k }), 0.06, 5, { noise: 0.4, seed: k }); }
    m.color(THORN).mat('bone');
    BS1.thorn(m, [0.38, -0.35, 0.05], [1, 0.25, 0.1], 0.32, 0.07);
    BS1.thorn(m, [-0.36, -0.6, 0.1], [-1, 0.15, 0.2], 0.28, 0.06);
    BS1.thorn(m, [0.05, -0.5, -0.38], [0.1, 0.2, -1], 0.3, 0.065);
    m.color(MOSS2).mat('moss'); m.save().t(0.05, -0.15, 0.3).rx(1.2); BS1.blob(m, 0.22, 0.08, 0.3, { noise: 0.6, seed: 6, hemi: true, seg: 10, rings: 3 }); m.restore();
    m.jitter(0.06, 7).shadeByHeight(-1.1, 0.2, 0.3);
  });

  // Unterschenkel (stammartig, unten breiter)
  regMesh('b1d_unter', (m) => {
    m.color(BARK2).mat('bark');
    BS1.gtube(m, BS1.path([0, 0.05, 0], [0, -0.86, -0.02], 6, { wob: 0.05, seed: 8 }), (t) => 0.33 + t * t * 0.16, 11, { noise: 0.3, seed: 12 });
    m.color('#7d5836');
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.2; BS1.gtube(m, BS1.path([Math.cos(a) * 0.32, -0.02, Math.sin(a) * 0.32], [Math.cos(a) * 0.47, -0.82, Math.sin(a) * 0.47], 4, { seed: k + 20 }), 0.055, 5, { noise: 0.3, seed: k }); }
    BS1.fungus(m, [0.36, -0.55, 0.12], 0.13, 0.3);
    BS1.fungus(m, [0.32, -0.42, 0.22], 0.09, 0.6);
    m.color(MOSS).mat('moss'); m.save().t(-0.2, -0.75, 0.32).rx(1.4); BS1.blob(m, 0.24, 0.07, 0.18, { noise: 0.6, seed: 2, hemi: true, seg: 10, rings: 3 }); m.restore();
    m.jitter(0.06, 8).shadeByHeight(-0.9, 0.1, 0.3);
  });

  // Fuß: gespreizte Wurzelzehen (Boden bei y ≈ -0.03)
  regMesh('b1d_fuss', (m) => {
    m.color(BARK).mat('bark');
    m.save().t(0, 0.06, 0); BS1.blob(m, 0.52, 0.24, 0.55, { noise: 0.35, seed: 3, seg: 12, rings: 7 }); m.restore();
    m.color(BARKD);
    const toes = [[-0.55, 1.05], [0, 1.15], [0.55, 1.05], [2.45, 0.7], [-2.45, 0.7], [Math.PI, 0.6]];
    toes.forEach(([a, L], k) => {
      const c = Math.sin(a), s = Math.cos(a);
      BS1.gtube(m, [[c * 0.15, 0.16, s * 0.15], [c * L * 0.45, 0.14, s * L * 0.45], [c * L * 0.75, 0.04, s * L * 0.75], [c * L, -0.03, s * L]], (t) => 0.2 * (1 - t * 0.8), 7, { noise: 0.35, seed: k + 1, col1: '#2a1c10', colAt: 0.5 });
    });
    m.jitter(0.06, 4).shadeByHeight(-0.05, 0.35, 0.35);
  });

  // Unterer Stamm (Rumpf)
  regMesh('b1d_rumpf', (m) => {
    m.color(BARK2).mat('bark');
    BS1.gtube(m, BS1.path([0, -0.1, 0], [0, 1.38, 0.06], 6, { wob: 0.05, seed: 4 }), (t) => 0.8 + t * 0.14, 15, { noise: 0.28, seed: 14, caps: false });
    m.color('#80593a');
    for (let k = 0; k < 11; k++) { const a = k / 11 * TAU; const r0 = 0.83, r1 = 0.95; BS1.gtube(m, BS1.path([Math.cos(a) * r0, -0.05, Math.sin(a) * r0], [Math.cos(a + 0.15) * r1, 1.3, Math.sin(a + 0.15) * r1 + 0.06], 5, { wob: 0.08, seed: k + 7 }), (t) => 0.07 + Math.sin(t * Math.PI) * 0.03, 5, { noise: 0.4, seed: k }); }
    BS1.fungus(m, [-0.85, 0.45, 0.25], 0.22, -0.4);
    BS1.fungus(m, [-0.88, 0.62, 0.05], 0.16, -0.2);
    BS1.fungus(m, [-0.8, 0.3, 0.4], 0.12, -0.7, '#f0d090', '#c08040');
    m.color(MOSS).mat('moss'); m.save().t(0.35, 0.95, 0.72).rx(1.3).rz(-0.3); BS1.blob(m, 0.42, 0.1, 0.32, { noise: 0.6, seed: 8, hemi: true, seg: 12, rings: 3 }); m.restore();
    // kleine leuchtende Pilze am Rücken
    m.color('#b8ff70', 1.2).mat('glow');
    for (let k = 0; k < 4; k++) { const a = Math.PI * 1.5 + (k - 1.5) * 0.25; m.save().t(Math.cos(a) * 0.92, 0.2 + k * 0.09, Math.sin(a) * 0.92); m.cyl(0.02, 0.02, 0.1, 5); m.t(0, 0.1, 0).s(1, 0.5, 1); m.sphere(0.06, { seg: 7, rings: 3, hemi: true }); m.restore(); }
    m.emissive(0);
    m.jitter(0.06, 5).shadeByHeight(-0.1, 1.2, 0.25);
  });

  // Oberer Stamm / Brust mit Höhle, Schulterknorren, Rückendornen, Ranken
  regMesh('b1d_brust', (m) => {
    m.color(BARK2).mat('bark');
    m.save().t(0, 0.85, 0); BS1.blob(m, 1.18, 0.98, 0.88, { noise: 0.24, seed: 21, seg: 20, rings: 13, fn: (x, y, z) => 1 + Math.max(0, y) * 0.12 - Math.max(0, z) * Math.max(0, 0.3 - Math.abs(y)) * 0.25 }); m.restore();
    // Schulterknorren
    for (const sx of [-1, 1]) {
      m.color(BARK).mat('bark');
      m.save().t(sx * 1.05, 1.32, 0.02); BS1.blob(m, 0.6, 0.52, 0.58, { noise: 0.42, seed: 30 + sx, seg: 14, rings: 9 }); m.restore();
      m.color(MOSS2).mat('moss');
      m.save().t(sx * 1.05, 1.62, 0.0); BS1.blob(m, 0.5, 0.2, 0.48, { noise: 0.6, seed: 33 + sx, hemi: true, seg: 14, rings: 4 }); m.restore();
      BS1.fungus(m, [sx * 1.55, 1.18, 0.22], 0.17, sx * 0.8);
      BS1.fungus(m, [sx * 1.5, 1.32, -0.12], 0.12, sx * 1.1);
      // Blätterbüschel auf den Schultern
      m.color(LEAF).mat('leaf').wind(0.7); m.save().t(sx * 0.95, 1.85, -0.15); m.foliage(0.45, 10, { seed: 40 + sx, size: 0.38, wind: 0.8 }); m.restore(); m.wind(0);
    }
    // Brusthöhle: dunkle Vertiefung, Borkenrand, Rippenäste
    m.color(CAV).mat('bark'); m.save().t(0, 0.75, 0.62); BS1.blob(m, 0.52, 0.56, 0.26, { seg: 14, rings: 9 }); m.restore();
    m.color('#7a5432');
    const rim = []; for (let k = 0; k <= 16; k++) { const a = k / 16 * TAU; rim.push([Math.cos(a) * 0.56, 0.75 + Math.sin(a) * 0.62, 0.74 + Math.abs(Math.cos(a)) * -0.08]); }
    BS1.gtube(m, rim, 0.13, 8, { noise: 0.5, seed: 4, caps: false });
    m.color(BARKD);
    for (const x of [-0.27, 0, 0.27]) BS1.gtube(m, BS1.path([x * 0.9, 1.28, 0.78], [x * 0.9, 0.22, 0.78], 6, { bend: 0.16, side: [0, 0, 1], wob: 0.05, seed: (x * 10) | 0 }), (t) => 0.07 - Math.sin(t * Math.PI) * 0.015, 6, { noise: 0.3 });
    // Dornenranke als Spirale
    m.color('#3d4a22').mat('leaf');
    const vine = []; for (let k = 0; k <= 26; k++) { const t = k / 26, a = t * TAU * 1.25 + 0.6; vine.push([Math.cos(a) * 1.2, 0.12 + t * 1.25, Math.sin(a) * 0.92]); }
    BS1.gtube(m, vine, 0.055, 6, { noise: 0.3 });
    m.color(THORN).mat('bone');
    for (let k = 2; k < 26; k += 3) { const p = vine[k], d = V3.norm([p[0], 0.3, p[2]]); BS1.thorn(m, p, d, 0.16, 0.035, 5); }
    // Rückendornen
    for (let k = 0; k < 7; k++) {
      const y = 0.35 + k * 0.2, x = (k % 2 ? 0.22 : -0.22) * (1 - k * 0.05), z = -0.82 + Math.sin(k * 0.5) * 0.04;
      const L = 0.55 + (k % 3) * 0.12;
      BS1.claw(m, [x, y, z], [x * 0.8, 0.55, -1], L, 0.11, 0.25, 7, [0, 1, 0], { col0: THORN, col1: THORNT, colAt: 0.55 });
    }
    // hängende Moos- und Rankenstränge
    m.color('#557a28').mat('moss');
    for (let k = 0; k < 9; k++) { const a = Math.PI * 1.15 + k * 0.22; BS1.strand(m, [Math.cos(a) * 1.1, 1.45 - (k % 3) * 0.15, Math.sin(a) * 0.82], 0.55 + (k % 4) * 0.18, 0.14, a, 0.25); }
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) BS1.strand(m, [sx * (1.35 + k * 0.1), 1.05, -0.2 + k * 0.18], 0.45 + k * 0.12, 0.12, sx * 0.4, 0.1);
    m.jitter(0.06, 9).shadeByHeight(-0.1, 1.9, 0.3);
  });

  // Herzsamen (pulsiert, leuchtet)
  regMesh('b1d_herz', (m) => {
    m.color(GLOW, 2.3).mat('glow');
    BS1.blob(m, 0.24, 0.31, 0.2, { noise: 0.25, seed: 2, seg: 12, rings: 8 });
    m.color('#fff6b0', 2.6); m.save().t(0.04, 0.08, 0.12); m.sphere(0.08, { seg: 8, rings: 5 }); m.restore();
    m.emissive(0).color('#2e1e10').mat('bark');
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4; const pts = []; for (let j = 0; j <= 8; j++) { const t = j / 8, aa = a + t * 2.2; pts.push([Math.cos(aa) * 0.27, -0.34 + t * 0.68, Math.sin(aa) * 0.22]); } BS1.gtube(m, pts, 0.03, 5); }
  });

  // Saftadern (ab Phase 2): leuchtende Linien über die Brust
  regMesh('b1d_adern', (m) => {
    m.color('#b8ff48', 1.9).mat('glow');
    const surf = (a, y) => { const yy = (y - 0.85) / 0.98; const k = Math.sqrt(Math.max(0.05, 1 - yy * yy)) * 1.06 * (1 + Math.max(0, yy) * 0.12); return [Math.sin(a) * 1.18 * k, y, Math.cos(a) * 0.88 * k]; };
    for (let v = 0; v < 9; v++) {
      const pts = []; let a = (v - 4) * 0.42 + (v % 2 ? 0.08 : -0.06), y = 0.75 + (v % 3 - 1) * 0.35;
      for (let j = 0; j < 9; j++) { pts.push(surf(a, y)); a += (v < 4 ? -1 : v > 4 ? 1 : (j % 2 ? 0.5 : -0.5)) * 0.16; y += (v % 2 ? 0.1 : -0.08) + Math.sin(j * 1.7 + v) * 0.06; }
      BS1.gtube(m, pts, (t) => 0.045 * (1 - t * 0.7), 5);
    }
  });

  // Dornenkrone (ab Phase 3): bricht aus Rücken und Schultern hervor, Spitzen glühen
  regMesh('b1d_dornen3', (m) => {
    const list = [[-0.9, 1.5, -0.3, -0.6, 1, -0.5, 1.2], [0.9, 1.5, -0.3, 0.6, 1, -0.5, 1.2], [-0.5, 1.2, -0.7, -0.4, 0.8, -1, 1.1], [0.5, 1.2, -0.7, 0.4, 0.8, -1, 1.1], [0, 1.55, -0.6, 0, 1, -0.6, 1.3],
      [-1.3, 1.0, 0.1, -1, 0.4, 0.2, 0.9], [1.3, 1.0, 0.1, 1, 0.4, 0.2, 0.9], [-0.3, 0.6, -0.85, -0.3, 0.3, -1, 0.9], [0.35, 0.8, -0.85, 0.3, 0.35, -1, 0.85], [0, 0.35, -0.8, 0, 0.1, -1, 0.7]];
    list.forEach(([x, y, z, dx, dy, dz, L], k) => {
      m.color(THORN).mat('bone').emissive(0);
      BS1.claw(m, [x, y, z], [dx, dy, dz], L, 0.15, 0.22, 7, [0, 1, 0], { col0: '#4a1830', col1: '#ff4a8a', colAt: 0.45 });
      const d = V3.norm([dx, dy, dz]);
      m.color('#ff5a9a', 2.2).mat('glow'); m.save().t(x + d[0] * L * 0.92, y + d[1] * L * 0.92, z + d[2] * L * 0.92); m.sphere(0.035, { seg: 6, rings: 4 }); m.restore();
    });
    m.emissive(0);
  });

  // Kopf: Borkengesicht mit Brauenwulst, Augenhöhlen, Astnase, Mund
  regMesh('b1d_kopf', (m) => {
    m.color(BARK2).mat('bark');
    m.save().t(0, 0.4, 0.05); BS1.blob(m, 0.62, 0.52, 0.56, { noise: 0.3, seed: 41, seg: 16, rings: 11, fn: (x, y, z) => 1 + Math.max(0, z) * 0.08 - Math.max(0, -y) * 0.1 }); m.restore();
    m.color('#7a5634');
    BS1.gtube(m, [[-0.55, 0.52, 0.36], [-0.3, 0.62, 0.55], [0, 0.6, 0.62], [0.3, 0.62, 0.55], [0.55, 0.52, 0.36]], (t) => 0.1 + Math.sin(t * Math.PI) * 0.05, 9, { noise: 0.5, seed: 3 });
    m.color(CAV);
    for (const sx of [-1, 1]) { m.save().t(sx * 0.22, 0.42, 0.5); BS1.blob(m, 0.14, 0.1, 0.08, { seg: 10, rings: 6 }); m.restore(); }
    m.color(BARK);
    BS1.gtube(m, [[0, 0.5, 0.56], [0, 0.4, 0.66], [0.02, 0.28, 0.76], [0.05, 0.2, 0.8]], (t) => 0.1 * (1 - t * 0.6), 8, { noise: 0.4, seed: 7 });
    for (const sx of [-1, 1]) { m.save().t(sx * 0.4, 0.26, 0.38); BS1.blob(m, 0.2, 0.16, 0.16, { noise: 0.5, seed: 50 + sx, seg: 10, rings: 7 }); m.restore(); }
    m.color('#1a0e06'); m.save().t(0, 0.1, 0.46); BS1.blob(m, 0.34, 0.11, 0.14, { seg: 12, rings: 6 }); m.restore();
    m.color('#d6c49a').mat('bone');
    for (let k = 0; k < 6; k++) { const x = (k - 2.5) * 0.09; BS1.thorn(m, [x, 0.2, 0.52 - Math.abs(x) * 0.25], [0, -1, 0.15], 0.1 + (k % 2) * 0.04, 0.03, 5); }
    // Blattohren
    m.color(LEAF2).mat('leaf').wind(0.5);
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { m.save().t(sx * 0.58, 0.45 + k * 0.08, -0.05 - k * 0.08).ry(sx * (1.3 + k * 0.2)).rz(sx * -0.6); m.card(0.2, 0.42 - k * 0.06, { bend: 0.06, windTop: 0.6 }); m.restore(); }
    m.wind(0).color(MOSS).mat('moss'); m.save().t(0, 0.78, -0.05); BS1.blob(m, 0.5, 0.16, 0.45, { noise: 0.6, seed: 12, hemi: true, seg: 12, rings: 4 }); m.restore();
    m.jitter(0.06, 13).shadeByHeight(0, 0.9, 0.25);
  });

  // Augen (grün) und Zornaugen (rot, Phase 3)
  const eyes = (col, em, s) => (m) => {
    m.color(col, em).mat('glow');
    for (const sx of [-1, 1]) { m.save().t(sx * 0.22, 0.42, 0.55).rz(sx * -0.25); BS1.blob(m, 0.085 * s, 0.05 * s, 0.05, { seg: 10, rings: 6 }); m.restore(); m.save().t(sx * 0.22, 0.425, 0.585); m.color('#ffffe0', em + 0.4); m.sphere(0.025 * s, { seg: 6, rings: 4 }); m.color(col, em); m.restore(); }
  };
  regMesh('b1d_augen', eyes(GLOW, 2.4, 1));
  regMesh('b1d_augen3', eyes('#ff3a6a', 2.8, 1.25));

  // Unterkiefer mit Holzzähnen und Moosbart
  regMesh('b1d_kiefer', (m) => {
    m.color(BARK).mat('bark');
    m.save().t(0, -0.06, 0.18); BS1.blob(m, 0.4, 0.14, 0.3, { noise: 0.4, seed: 61, seg: 12, rings: 7 }); m.restore();
    m.color('#d6c49a').mat('bone');
    for (let k = 0; k < 5; k++) { const x = (k - 2) * 0.1; BS1.thorn(m, [x, 0.0, 0.38 - Math.abs(x) * 0.3], [0, 1, 0.1], 0.09 + (k % 2) * 0.04, 0.03, 5); }
    m.color('#4f7428').mat('moss');
    for (let k = 0; k < 11; k++) { const x = (k - 5) * 0.07; BS1.strand(m, [x, -0.14, 0.3 - Math.abs(x) * 0.4], 0.45 + Math.sin(k * 2.3) * 0.15 + 0.15, 0.13, 0.1 * (k - 5), 0.2); }
    m.color(BARKD).mat('bark');
    for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.14; BS1.gtube(m, BS1.path([x, -0.12, 0.25], [x * 1.4, -0.75 - (k % 2) * 0.15, 0.35], 5, { bend: 0.1, side: [0, 0, 1], wob: 0.1, seed: k }), (t) => 0.035 * (1 - t * 0.8), 5); }
    m.jitter(0.06, 14);
  });

  // Krone: Astgeweih mit Laub, Blüten und Leuchtfrüchten
  const BR = [[-0.55, 0.85, -0.2, 1.25], [0.6, 0.9, -0.15, 1.3], [-0.25, 1.05, -0.55, 1.15], [0.3, 1.0, -0.6, 1.1], [0.0, 1.15, 0.15, 0.9], [-0.9, 0.55, 0.15, 0.95], [0.95, 0.5, 0.1, 0.95]];
  const tips = [];
  regMesh('b1d_krone', (m) => {
    tips.length = 0;
    BR.forEach(([dx, dy, dz, L], k) => {
      const d = V3.norm([dx, dy, dz]), end = [d[0] * L, d[1] * L, d[2] * L];
      m.color(BARK2).mat('bark');
      const pts = BS1.path([0, 0, 0], end, 6, { bend: 0.18, side: [0, 1, 0], wob: 0.1, seed: k + 5 });
      BS1.gtube(m, pts, (t) => 0.13 * (1 - t * 0.7), 7, { noise: 0.3, seed: k });
      const mid = pts[3];
      const d2 = V3.norm([d[0] + (k % 2 ? 0.6 : -0.6), d[1] + 0.3, d[2] + 0.2]);
      const end2 = [mid[0] + d2[0] * L * 0.55, mid[1] + d2[1] * L * 0.55, mid[2] + d2[2] * L * 0.55];
      BS1.gtube(m, BS1.path(mid, end2, 4, { wob: 0.06, seed: k + 9 }), (t) => 0.07 * (1 - t * 0.7), 6, { noise: 0.3 });
      tips.push(end, end2);
    });
    // Laub
    tips.forEach((p, k) => {
      m.color(k % 3 ? LEAF : LEAF2).mat('leaf').wind(0.8);
      m.save().t(p[0], p[1] + 0.05, p[2]); m.foliage(k % 2 ? 0.42 : 0.55, k % 2 ? 11 : 15, { seed: 70 + k, size: k % 2 ? 0.36 : 0.44, sy: 0.8, wind: 0.85 }); m.restore();
    });
    m.color('#3d7a26'); m.save().t(0, 0.35, -0.1); m.foliage(0.6, 14, { seed: 99, size: 0.45, wind: 0.6 }); m.restore();
    m.wind(0);
    // Blüten (rosa/weiß)
    for (let k = 0; k < 16; k++) { const p = tips[k % tips.length], a = k * 2.4; m.color(k % 3 ? '#f6c2d8' : '#fff4f8', 0.25).mat('smooth'); m.save().t(p[0] + Math.cos(a) * 0.35, p[1] + 0.1 + Math.sin(k) * 0.2, p[2] + Math.sin(a) * 0.35); m.sphere(0.07, { seg: 6, rings: 4 }); m.color('#ffe070', 0.6); m.t(0, 0.04, 0); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore(); }
    // Leuchtfrüchte an Stielen
    for (const k of [0, 3, 6, 9]) { const p = tips[k]; m.color('#2e4a18', 0).mat('leaf'); BS1.gtube(m, [[p[0], p[1] - 0.05, p[2]], [p[0] + 0.05, p[1] - 0.35, p[2]]], 0.015, 4); m.color('#ffe46a', 1.7).mat('glow'); m.save().t(p[0] + 0.05, p[1] - 0.48, p[2]); BS1.blob(m, 0.1, 0.14, 0.1, { seg: 8, rings: 6 }); m.restore(); }
    m.emissive(0);
    m.jitter(0.05, 15);
  });

  // Zusätzliche Blüten (ab Phase 2, wachsen auf)
  regMesh('b1d_bluete', (m) => {
    for (let k = 0; k < 14; k++) {
      const p = BR[k % BR.length], d = V3.norm([p[0], p[1], p[2]]), L = p[3] * (0.55 + (k % 3) * 0.18), a = k * 1.9;
      const c = [d[0] * L + Math.cos(a) * 0.3, d[1] * L + 0.15, d[2] * L + Math.sin(a) * 0.3];
      m.color(k % 2 ? '#ff8ab8' : '#ffd0e4', 0.7).mat('smooth');
      for (let q = 0; q < 5; q++) { const b = q / 5 * TAU; m.save().t(c[0] + Math.cos(b) * 0.07, c[1], c[2] + Math.sin(b) * 0.07).s(1, 0.45, 1); m.sphere(0.065, { seg: 6, rings: 3 }); m.restore(); }
      m.color('#fff070', 1.6); m.save().t(c[0], c[1] + 0.03, c[2]); m.sphere(0.04, { seg: 6, rings: 3 }); m.restore();
    }
    m.emissive(0);
  });

  // Oberarm
  regMesh('b1d_arm', (m) => {
    m.color(BARK2).mat('bark');
    BS1.gtube(m, BS1.path([0, 0.15, 0], [0, -1.3, 0.04], 7, { wob: 0.1, seed: 31 }), (t) => 0.37 - t * 0.06, 10, { noise: 0.3, seed: 33 });
    m.color(BARK); m.save().t(0, -1.25, 0.04); BS1.blob(m, 0.33, 0.3, 0.33, { noise: 0.45, seed: 35, seg: 11, rings: 7 }); m.restore();
    m.color('#3d4a22').mat('leaf');
    const sp = []; for (let k = 0; k <= 14; k++) { const t = k / 14, a = t * TAU * 1.6; sp.push([Math.cos(a) * 0.38, -0.1 - t * 1.0, Math.sin(a) * 0.38]); }
    BS1.gtube(m, sp, 0.04, 5);
    m.color(THORN).mat('bone');
    for (let k = 2; k < 14; k += 3) { const p = sp[k]; BS1.thorn(m, p, [p[0], 0.2, p[2]], 0.14, 0.03, 5); }
    m.jitter(0.06, 16).shadeByHeight(-1.4, 0.2, 0.25);
  });

  // Unterarm (keulenartig, Dornenreihe außen)
  regMesh('b1d_uarm', (m) => {
    m.color(BARK2).mat('bark');
    BS1.gtube(m, BS1.path([0, 0.08, 0], [0, -1.22, 0.08], 7, { wob: 0.08, seed: 37 }), (t) => 0.3 + t * t * 0.14, 10, { noise: 0.32, seed: 38 });
    m.color('#80593a');
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.5; BS1.gtube(m, BS1.path([Math.cos(a) * 0.3, -0.05, Math.sin(a) * 0.3], [Math.cos(a + 0.3) * 0.42, -1.1, Math.sin(a + 0.3) * 0.42 + 0.08], 5, { wob: 0.05, seed: k + 40 }), 0.05, 5, { noise: 0.4 }); }
    for (let k = 0; k < 5; k++) { const y = -0.2 - k * 0.22, r = 0.32 + (k / 5) * 0.12; BS1.claw(m, [r * 0.95, y, -0.05], [1, 0.45, -0.25], 0.36 + k * 0.05, 0.075, 0.2, 6, [0, 1, 0], { col0: THORN, col1: THORNT, colAt: 0.5 }); }
    for (let k = 0; k < 3; k++) { const y = -0.4 - k * 0.3; BS1.claw(m, [0.05, y, -0.36 - k * 0.03], [0.2, 0.4, -1], 0.26, 0.06, 0.15, 6, [0, 1, 0], { col0: THORN, col1: THORNT, colAt: 0.5 }); }
    m.color(LEAF).mat('leaf').wind(0.6); m.save().t(-0.25, -0.15, 0.2); m.foliage(0.28, 6, { seed: 5, size: 0.28 }); m.restore(); m.wind(0);
    m.color('#557a28').mat('moss'); for (let k = 0; k < 4; k++) BS1.strand(m, [-0.32 + k * 0.05, -0.5 - k * 0.1, 0.18 - k * 0.1], 0.35 + k * 0.08, 0.1, -1.2, 0.15);
    m.jitter(0.06, 17).shadeByHeight(-1.3, 0.1, 0.25);
  });

  // Klauenhand: Knorren mit vier Astkrallen und Daumen
  regMesh('b1d_hand', (m) => {
    m.color(BARK).mat('bark');
    m.save().t(0, -0.12, 0.04); BS1.blob(m, 0.42, 0.3, 0.38, { noise: 0.4, seed: 51, seg: 12, rings: 8 }); m.restore();
    m.color(BARK2);
    for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.2; BS1.claw(m, [x, -0.25, 0.12], [x * 0.45, -1, 0.42], 0.95 - Math.abs(x) * 0.4, 0.11, 0.35, 7, [0, 0, 1], { col0: BARK2, col1: '#8a3050', colAt: 0.55, noise: 0.25 }); }
    BS1.claw(m, [-0.34, -0.12, 0.22], [-0.3, -0.6, 1], 0.6, 0.1, 0.3, 7, [0, 1, 0], { col0: BARK2, col1: '#8a3050', colAt: 0.55, noise: 0.25 });
    m.color(MOSS).mat('moss'); m.save().t(0.05, 0.05, -0.1); BS1.blob(m, 0.28, 0.08, 0.24, { noise: 0.6, seed: 52, hemi: true, seg: 10, rings: 3 }); m.restore();
    m.jitter(0.06, 18);
  });

  // ---------- Rig ----------
  function dornDef() {
    const P = [
      { n: 'root', piv: [0, 1.95, 0] },
      { n: 'becken', p: 'root', mesh: 'b1d_becken' },
      { n: 'legL', p: 'root', piv: [-0.72, -0.1, 0], mesh: 'b1d_ober', ms: [-1, 1, 1] },
      { n: 'shinL', p: 'legL', piv: [0, -1.0, 0.1], mesh: 'b1d_unter', ms: [-1, 1, 1] },
      { n: 'footL', p: 'shinL', piv: [0, -0.82, -0.02], mesh: 'b1d_fuss', ms: [-1, 1, 1] },
      { n: 'legR', p: 'root', piv: [0.72, -0.1, 0], mesh: 'b1d_ober' },
      { n: 'shinR', p: 'legR', piv: [0, -1.0, 0.1], mesh: 'b1d_unter' },
      { n: 'footR', p: 'shinR', piv: [0, -0.82, -0.02], mesh: 'b1d_fuss' },
      { n: 'torso', p: 'root', piv: [0, 0.15, 0], mesh: 'b1d_rumpf' },
      { n: 'chest', p: 'torso', piv: [0, 1.15, 0.05], mesh: 'b1d_brust' },
      { n: 'core', p: 'chest', piv: [0, 0.75, 0.7], mesh: 'b1d_herz' },
      { n: 'veins', p: 'chest', piv: [0, 0, 0], mesh: 'b1d_adern' },
      { n: 'thorns3', p: 'chest', piv: [0, 0.85, 0], off: [0, -0.85, 0], mesh: 'b1d_dornen3' },
      { n: 'head', p: 'chest', piv: [0, 1.45, 0.42], mesh: 'b1d_kopf' },
      { n: 'eyes', p: 'head', piv: [0, 0.42, 0.5], off: [0, -0.42, -0.5], mesh: 'b1d_augen' },
      { n: 'eyes3', p: 'head', piv: [0, 0.42, 0.5], off: [0, -0.42, -0.5], mesh: 'b1d_augen3' },
      { n: 'jaw', p: 'head', piv: [0, 0.12, 0.22], mesh: 'b1d_kiefer' },
      { n: 'crown', p: 'head', piv: [0, 0.72, -0.05], mesh: 'b1d_krone' },
      { n: 'bloom', p: 'crown', piv: [0, 0.6, -0.1], off: [0, -0.6, 0.1], mesh: 'b1d_bluete' },
      { n: 'armL', p: 'chest', piv: [-1.28, 1.3, 0.05], mesh: 'b1d_arm', ms: [-1, 1, 1] },
      { n: 'foreL', p: 'armL', piv: [0, -1.25, 0.05], mesh: 'b1d_uarm', ms: [-1, 1, 1] },
      { n: 'handL', p: 'foreL', piv: [0, -1.2, 0.08], mesh: 'b1d_hand', ms: [-1, 1, 1] },
      { n: 'armR', p: 'chest', piv: [1.28, 1.3, 0.05], mesh: 'b1d_arm' },
      { n: 'foreR', p: 'armR', piv: [0, -1.25, 0.05], mesh: 'b1d_uarm' },
      { n: 'handR', p: 'foreR', piv: [0, -1.2, 0.08], mesh: 'b1d_hand' },
    ];
    const def = mkDef(P); def.kind = 'bs1Dorn'; def.height = 5.4; def.sc = 1;
    return def;
  }

  // ---------- Animation ----------
  // Ruhehaltung + Gang, darüber Angriffe, Phasenteile, Intro (Erwachen), Tod
  const DORMANT = { root: [0, 0, 0], legL: [-1.25, 0, -0.15], legR: [-1.25, 0, 0.15], shinL: [2.0, 0, 0], shinR: [2.0, 0, 0], footL: [-0.75, 0, 0], footR: [-0.75, 0, 0],
    torso: [0.75, 0, 0], chest: [0.35, 0, 0], head: [0.55, 0, 0], armL: [-0.9, 0, 0.75], armR: [-0.9, 0, -0.75], foreL: [-1.3, 0.3, 0], foreR: [-1.3, -0.3, 0], crown: [0.3, 0, 0] };
  ANIMS.bs1Dorn = (rig, s) => {
    const S = BS1.st(rig), t = s.t || 0, w = s.walk || 0, ph = (s.phase || 0) * 0.55;
    const sw = Math.sin(ph) * 0.42 * w;
    const br = Math.sin(t * 1.3);
    // Gang
    setRot(rig, 'legL', sw - 0.06, 0, 0.04); setRot(rig, 'legR', -sw - 0.06, 0, -0.04);
    const kL = Math.max(0, -Math.cos(ph)) * 0.7 * w, kR = Math.max(0, Math.cos(ph)) * 0.7 * w;
    setRot(rig, 'shinL', kL + 0.08, 0, 0); setRot(rig, 'shinR', kR + 0.08, 0, 0);
    setRot(rig, 'footL', -(sw - 0.06) - kL - 0.08, 0, 0); setRot(rig, 'footR', -(-sw - 0.06) - kR - 0.08, 0, 0);
    setPos(rig, 'root', 0, (Math.abs(Math.cos(ph)) - 1) * 0.12 * w + br * 0.02, 0);
    setRot(rig, 'root', 0, Math.sin(ph) * 0.06 * w, Math.sin(ph) * 0.05 * w);
    setRot(rig, 'torso', 0.12 + 0.06 * w, -Math.sin(ph) * 0.1 * w, 0);
    setRot(rig, 'chest', 0.14 + br * 0.025, 0, 0);
    setRot(rig, 'head', -0.22 - br * 0.02, Math.sin(t * 0.37) * 0.18 * (1 - w), Math.sin(t * 0.5) * 0.04);
    setRot(rig, 'jaw', 0.06 + Math.max(0, Math.sin(t * 0.8)) * 0.05, 0, 0);
    setRot(rig, 'crown', Math.sin(t * 0.9) * 0.03, 0, Math.sin(t * 0.7 + 1) * 0.04);
    setRot(rig, 'armL', -sw * 0.55 - 0.15 + br * 0.03, 0, -0.16 - br * 0.02); setRot(rig, 'armR', sw * 0.55 - 0.15 + br * 0.03, 0, 0.16 + br * 0.02);
    setRot(rig, 'foreL', -0.35 - Math.max(0, sw) * 0.3, 0, 0); setRot(rig, 'foreR', -0.35 - Math.max(0, -sw) * 0.3, 0, 0);
    setRot(rig, 'handL', -0.2, 0, 0); setRot(rig, 'handR', -0.2, 0, 0);
    // Herzschlag, Phasenteile
    const phv = S.ph, beat = Math.pow(Math.max(0, Math.sin(t * (2.4 + phv * 1.4))), 6);
    setScl(rig, 'core', 1 + beat * (0.1 + phv * 0.05) + phv * 0.08);
    setScl(rig, 'veins', Math.max(0.001, clamp(phv, 0, 1)));
    setScl(rig, 'bloom', Math.max(0.001, clamp(phv * 1.2, 0, 1)));
    setScl(rig, 'thorns3', Math.max(0.001, easeOut(clamp(phv - 1, 0, 1))));
    const red = clamp((phv - 1.4) * 3, 0, 1);
    setScl(rig, 'eyes', Math.max(0.001, 1 - red)); setScl(rig, 'eyes3', Math.max(0.001, red));
    // Angriffe
    const a = s.atk, act = S.act;
    if (a && a.p >= 0 && a.p <= 1) {
      const p = a.p;
      if (a.kind === 'slam') {
        const up = easeInOut(BS1.seg(p, 0, 0.56)), dn = easeIn(BS1.seg(p, 0.56, 0.7)), rec = easeInOut(BS1.seg(p, 0.82, 1)), k = 1 - rec;
        const arm = lerp(lerp(0, -2.7, up), -1.15, dn) * k;
        addRot(rig, 'armL', arm, 0, 0.25 * up * (1 - dn) * k); addRot(rig, 'armR', arm, 0, -0.25 * up * (1 - dn) * k);
        addRot(rig, 'foreL', (lerp(-0.6 * up, 0.15, dn)) * k, 0, 0); addRot(rig, 'foreR', (lerp(-0.6 * up, 0.15, dn)) * k, 0, 0);
        addRot(rig, 'torso', lerp(-0.3 * up, 0.45, dn) * k, 0, 0); addRot(rig, 'chest', lerp(-0.15 * up, 0.25, dn) * k, 0, 0);
        addRot(rig, 'head', lerp(-0.3 * up, 0.25, dn) * k, 0, 0); addRot(rig, 'jaw', 0.45 * dn * k, 0, 0);
        const cr = dn * k; setPos(rig, 'root', 0, -0.38 * cr, 0.1 * cr);
        addRot(rig, 'legL', -0.35 * cr, 0, 0); addRot(rig, 'legR', -0.35 * cr, 0, 0); addRot(rig, 'shinL', 0.6 * cr, 0, 0); addRot(rig, 'shinR', 0.6 * cr, 0, 0); addRot(rig, 'footL', -0.25 * cr, 0, 0); addRot(rig, 'footR', -0.25 * cr, 0, 0);
      } else if (a.kind === 'sweep') {
        const wd = easeInOut(BS1.seg(p, 0, 0.55)), hit = easeOut(BS1.seg(p, 0.55, 0.74)), rec = easeInOut(BS1.seg(p, 0.8, 1)), k = 1 - rec;
        const tw = lerp(0.85 * wd, -1.0, hit) * k;
        addRot(rig, 'torso', 0.1 * hit * k, tw * 0.55, 0); addRot(rig, 'chest', 0, tw * 0.45, 0);
        addRot(rig, 'armR', -1.25 * Math.max(wd, hit) * k, lerp(0.7 * wd, -0.6, hit) * k, 0.5 * wd * (1 - hit) * k);
        addRot(rig, 'foreR', -0.3 * k, 0, 0); addRot(rig, 'armL', -0.4 * k, 0, -0.3 * k);
        addRot(rig, 'head', 0, -tw * 0.4, 0); addRot(rig, 'jaw', 0.3 * hit * k, 0, 0);
        setPos(rig, 'root', 0, -0.15 * wd * k, 0);
      } else if (a.kind === 'roar') {
        const stomp = act && act.id === 'nova';
        const u = Math.sin(clamp(p, 0, 1) * Math.PI), shake = Math.sin(t * 38) * 0.03 * u;
        if (stomp) {
          // Druckwelle: Arme hoch, dann beide Klauen in den Boden
          const up = easeInOut(BS1.seg(p, 0, 0.38)), dn = easeIn(BS1.seg(p, 0.38, 0.5)), rec = easeInOut(BS1.seg(p, 0.75, 1)), k = 1 - rec;
          addRot(rig, 'armL', lerp(-2.5 * up, -0.9, dn) * k, 0, lerp(-0.6 * up, -0.2, dn) * k); addRot(rig, 'armR', lerp(-2.5 * up, -0.9, dn) * k, 0, lerp(0.6 * up, 0.2, dn) * k);
          addRot(rig, 'torso', lerp(-0.25 * up, 0.5, dn) * k, 0, 0); addRot(rig, 'jaw', 0.6 * Math.max(up, dn) * k, 0, 0); addRot(rig, 'head', -0.35 * up * k, 0, 0);
          setPos(rig, 'root', 0, -0.32 * dn * k, 0); addRot(rig, 'shinL', 0.5 * dn * k, 0, 0); addRot(rig, 'shinR', 0.5 * dn * k, 0, 0); addRot(rig, 'legL', -0.3 * dn * k, 0, 0); addRot(rig, 'legR', -0.3 * dn * k, 0, 0);
        } else {
          addRot(rig, 'armL', -0.7 * u, 0, -1.25 * u); addRot(rig, 'armR', -0.7 * u, 0, 1.25 * u);
          addRot(rig, 'foreL', -0.5 * u, 0, 0); addRot(rig, 'foreR', -0.5 * u, 0, 0); addRot(rig, 'handL', -0.6 * u, 0, 0); addRot(rig, 'handR', -0.6 * u, 0, 0);
          addRot(rig, 'torso', -0.22 * u, shake, 0); addRot(rig, 'chest', -0.25 * u, 0, shake); addRot(rig, 'head', -0.45 * u, 0, 0); addRot(rig, 'jaw', 0.75 * u, 0, 0);
          addRot(rig, 'crown', shake * 3, 0, shake * 4);
        }
      }
    } else if (act) {
      const p = BS1.actP(act), u = Math.sin(p * Math.PI);
      if (act.id === 'summon') {
        // Arme gen Himmel, Krone bebt, dann in den Boden rammen
        const up = easeInOut(BS1.seg(p, 0, 0.45)), dn = easeIn(BS1.seg(p, 0.45, 0.6)), k = 1 - easeInOut(BS1.seg(p, 0.75, 1));
        addRot(rig, 'armL', lerp(-2.8 * up, -0.7, dn) * k, 0, -0.35 * up * k); addRot(rig, 'armR', lerp(-2.8 * up, -0.7, dn) * k, 0, 0.35 * up * k);
        addRot(rig, 'torso', lerp(-0.3 * up, 0.5, dn) * k, 0, 0); addRot(rig, 'head', -0.5 * up * k, 0, 0); addRot(rig, 'jaw', 0.5 * up * k, 0, 0);
        addRot(rig, 'crown', Math.sin(t * 30) * 0.06 * up * k, 0, 0); setPos(rig, 'root', 0, -0.3 * dn * k, 0);
      } else if (act.id === 'zone') {
        // Sporenatem: nach vorn gebeugt, Maul weit auf
        addRot(rig, 'torso', 0.3 * u, 0, 0); addRot(rig, 'chest', 0.15 * u, 0, 0); addRot(rig, 'head', 0.1 * u, Math.sin(t * 3) * 0.2 * u, 0); addRot(rig, 'jaw', 0.8 * u, 0, 0);
        addRot(rig, 'armL', -0.5 * u, 0, -0.6 * u); addRot(rig, 'armR', -0.5 * u, 0, 0.6 * u);
      }
    }
    if (s.hurt > 0) { addRot(rig, 'chest', -0.12 * s.hurt, 0, 0); addRot(rig, 'head', -0.15 * s.hurt, 0, 0); }
    // Intro: Erwachen aus der Starre
    const ip = BS1.introP(S.intro, 'wake');
    if (ip >= 0) {
      const rise = easeInOut(BS1.seg(ip, 0.32, 0.72)), k = 1 - rise;
      for (const n in DORMANT) { const d = DORMANT[n]; addRot(rig, n, d[0] * k, d[1] * k, d[2] * k); }
      setPos(rig, 'root', 0, -1.05 * k + Math.sin(t * 40) * 0.02 * BS1.seg(ip, 0.15, 0.32) * k, 0);
      const ro = Math.sin(BS1.seg(ip, 0.72, 1) * Math.PI);
      addRot(rig, 'armL', -0.7 * ro, 0, -1.2 * ro); addRot(rig, 'armR', -0.7 * ro, 0, 1.2 * ro); addRot(rig, 'head', -0.5 * ro, 0, 0); addRot(rig, 'jaw', 0.8 * ro, 0, 0); addRot(rig, 'chest', -0.3 * ro, 0, 0);
      const eo = BS1.seg(ip, 0.12, 0.2); setScl(rig, 'eyes', Math.max(0.001, eo * (1 + Math.sin(eo * Math.PI) * 0.4)));
    }
    // Tod: taumeln, auf die Knie, nach vorn kippen
    if (s.dead > 0) {
      const d = s.dead, a1 = easeInOut(BS1.seg(d, 0, 0.3)), a2 = easeIn(BS1.seg(d, 0.25, 0.75)), a3 = easeOut(BS1.seg(d, 0.65, 1.0));
      addRot(rig, 'torso', -0.25 * a1 * (1 - a2) + 0.9 * a2 + 0.25 * a3, 0, 0.1 * a1);
      addRot(rig, 'chest', 0.3 * a2, 0, 0); addRot(rig, 'head', -0.4 * a1 + 0.9 * a2, 0.3 * a2, 0); addRot(rig, 'jaw', 0.6 * a1, 0, 0);
      addRot(rig, 'armL', -0.8 * a1 * (1 - a2) - 0.3 * a2, 0, -0.5 * a1); addRot(rig, 'armR', -0.8 * a1 * (1 - a2) - 0.3 * a2, 0, 0.5 * a1);
      addRot(rig, 'legL', -1.2 * a2, 0, -0.1 * a2); addRot(rig, 'legR', -1.2 * a2, 0, 0.1 * a2); addRot(rig, 'shinL', 1.9 * a2, 0, 0); addRot(rig, 'shinR', 1.9 * a2, 0, 0);
      setPos(rig, 'root', 0, -1.05 * a2 - 0.5 * a3, 0.3 * a3);
      addRot(rig, 'root', 0.25 * a3, 0, 0.08 * a3);
      setScl(rig, 'eyes', Math.max(0.001, 1 - a2)); setScl(rig, 'eyes3', 0.001); setScl(rig, 'core', Math.max(0.3, 1 - a3 * 0.7));
    }
  };

  // ---------- Instanz: Effekte, Licht, Tod ----------
  const leaf = (x, y, z, col) => FX.add({ x, y, z, vx: rnd.range(-0.8, 0.8), vy: rnd.range(-0.2, 0.4), vz: rnd.range(-0.8, 0.8), life: rnd.range(2, 3.5), size: 0.13, size2: 0.1, col, add: false, a: 0.95, shape: 0, grav: 0.9, drag: 1.2, spin: rnd.range(-3, 3) });
  BS1.boss('dornenwaechter', {
    def: dornDef,
    deathSlow: 0.38,
    fx(e, dt) {
      const ph = e.data.b1ph || 0;
      // fallendes Laub aus der Krone
      if (rnd() < dt * (2.5 + ph * 2)) { const c = BS1.bone(e, 'crown', rnd.range(-1, 1), rnd.range(0.2, 1), rnd.range(-0.8, 0.6)); if (c) leaf(c[0], c[1], c[2], rnd() < 0.2 ? [0.85, 0.65, 0.2] : ph > 1.5 && rnd() < 0.5 ? [0.95, 0.35, 0.55] : [0.32, 0.6, 0.2]); }
      // Sporen um das Herz
      if (rnd() < dt * (3 + ph * 6)) { const c = BS1.bone(e, 'core', rnd.range(-0.5, 0.5), rnd.range(-0.5, 0.5), 0.3); if (c) FX.add({ x: c[0], y: c[1], z: c[2], vx: rnd.range(-0.3, 0.3), vy: rnd.range(0.4, 1.2), vz: rnd.range(-0.3, 0.3), life: 1.6, size: 0.07, size2: 0.02, col: ph > 1.5 ? [1, 0.4, 0.6] : [0.8, 1, 0.35], shape: 1, drag: 0.6 }); }
      // Schritte: Staub + leichtes Beben
      const sp = Math.floor((e.walkPh * 0.55) / Math.PI + 0.5);
      if (e._b1step !== undefined && sp !== e._b1step && e.walkAmt > 0.3) {
        const f = BS1.bone(e, sp % 2 ? 'footR' : 'footL', 0, 0, 0.3);
        if (f) { FXK.dust(f[0], f[1] + 0.1, f[2], 6); }
        if (G.player && e.dist(G.player) < 14) G.shake = Math.max(G.shake, 0.12);
        AUDIO.play('land', posVol(e) * 0.7, 0.5);
      }
      e._b1step = sp;
    },
    onAct(e, id) {
      if (id === 'summon') { for (let i = 0; i < 24; i++) { const c = BS1.bone(e, 'crown', rnd.range(-1, 1), rnd.range(0, 1.2), rnd.range(-1, 1)); if (c) leaf(c[0], c[1], c[2], [0.35, 0.65, 0.2]); } }
    },
    draw(e, R) {
      const ph = e.data.b1ph || 0, run = e.run;
      if (!run || !e.alive && e.deadT > 1.2) return;
      const c = BS1.bone(e, 'core');
      if (c) { const k = e.alive ? 1 : 1 - clamp(e.deadT / 1.2, 0, 1); const red = clamp(ph - 1.3, 0, 1); run.dynLights.push([c[0], c[1], c[2] + 0.4, (6 + ph * 2) * k, lerp(1.1, 1.6, red) * k, lerp(1.6, 0.5, red) * k, lerp(0.4, 0.6, red) * k]); }
      const hd = BS1.bone(e, 'crown', 0, 0.4, 0);
      if (hd && ph > 0.3) run.dynLights.push([hd[0], hd[1], hd[2], 4 + ph, 1.4, 1.0, 1.2]);
    },
    death(e, d0, d1) {
      const cross = (v) => d0 < v && d1 >= v;
      if (cross(0.02)) { AUDIO.play('roar', 1, 0.6); for (let i = 0; i < 40; i++) { const c = BS1.bone(e, 'crown', rnd.range(-1.2, 1.2), rnd.range(0, 1.4), rnd.range(-1, 1)); if (c) leaf(c[0], c[1], c[2], rnd() < 0.5 ? [0.8, 0.55, 0.2] : [0.35, 0.6, 0.2]); } }
      if (cross(0.62)) { G.shake = Math.max(G.shake, 0.7); AUDIO.play('slam', 1, 0.7); FXK.dust(e.x, e.y + 0.2, e.z + 1, 20); FX.debris(e.x, e.y + 0.5, e.z, 26, [[0.35, 0.24, 0.14], [0.3, 0.5, 0.18]], { speed: 5, s: 0.22 }); }
      if (cross(0.95)) { const c = BS1.bone(e, 'core'); if (c) { FXK.magic(c[0], c[1], c[2], [0.8, 1, 0.3], 40); FX.ring(c[0], e.y + 0.3, c[2], 1, 36, { out: 7, life: 0.9, size: 0.3, col: [0.8, 1, 0.4] }); } AUDIO.play('heal', 0.9); }
      if (d1 > 0.95 && rnd() < 0.5) { const c = BS1.bone(e, 'core'); if (c) FX.add({ x: c[0] + rnd.range(-0.6, 0.6), y: c[1], z: c[2] + rnd.range(-0.6, 0.6), vy: rnd.range(1.5, 3), life: 1.5, size: 0.12, col: [0.8, 1, 0.4], shape: 1 }); }
    },
  });
  BS1.dornDef = dornDef;
}
