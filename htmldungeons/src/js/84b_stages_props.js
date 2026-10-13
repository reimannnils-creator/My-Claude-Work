// Bühnen-Modelle (Titel & Heldenauswahl): Lager auf der Klippe, Ferne von Aldenmark, Heldenkreis.
// Alle IDs mit Präfix 'ttl_'. Werden beim ersten Gebrauch gebaut (regMesh) und meist in statische Batches gebacken.

// ---------- kleine Helfer ----------
// Vertexfarben nach Normalenrichtung einfärben (Moos/Schnee auf Oberseiten), ab Vertex i0
function stgTopTint(m, i0, col, thr = 0.55, amt = 1) {
  const c = hexRGB(col);
  for (let i = i0; i < m.count; i++) {
    const ny = m.N[i * 3 + 1]; if (ny < thr) continue;
    const k = clamp((ny - thr) / (1 - thr) * 1.6, 0, 1) * amt;
    m.C[i * 4] = lerp(m.C[i * 4], c[0], k); m.C[i * 4 + 1] = lerp(m.C[i * 4 + 1], c[1], k); m.C[i * 4 + 2] = lerp(m.C[i * 4 + 2], c[2], k);
  }
}
// Farbverlauf nach Höhe (lokal) ab Vertex i0: unten col0, oben col1 (multiplikativ)
function stgGradY(m, i0, y0, y1, f0, f1) {
  for (let i = i0; i < m.count; i++) { const t = clamp((m.P[i * 3 + 1] - y0) / (y1 - y0 || 1), 0, 1), f = lerp(f0, f1, t); m.C[i * 4] *= f; m.C[i * 4 + 1] *= f; m.C[i * 4 + 2] *= f; }
}
const stgHex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');

// ---------- Felsen ----------
for (let k = 0; k < 4; k++) {
  regMesh('ttl_rock' + k, (m) => {
    m.color(['#7c756c', '#857a6c', '#6f6d6a', '#8a8070'][k]).mat('stone');
    m.rock(1, { seed: 11 + k * 7, sy: [0.62, 0.8, 0.5, 0.95][k], noise: 0.5, seg: 9, rings: 6 });
    m.jitter(0.09, 3 + k); stgTopTint(m, 0, '#6f8a3e', 0.62, 0.85); m.shadeByHeight(-0.6, 0.6, 0.35);
  });
}
// Klippenfels: hoch, kantig, geschichtet
for (let k = 0; k < 3; k++) {
  regMesh('ttl_crag' + k, (m) => {
    const r = RNG(91 + k * 13);
    for (let i = 0; i < 4; i++) {
      const s = 1 - i * 0.18;
      m.save().t(r.range(-0.25, 0.25), i * 1.15, r.range(-0.25, 0.25)).ry(r.range(0, 3));
      m.color(stgHex([0.46 + r() * 0.08, 0.42 + r() * 0.06, 0.38 + r() * 0.05])).mat('stone');
      m.rock(1.25 * s, { seed: 40 + k * 9 + i, sy: 0.75, noise: 0.45, seg: 8, rings: 5 });
      m.restore();
    }
    m.jitter(0.08, 7 + k); stgTopTint(m, 0, '#718c40', 0.7, 0.9); m.shadeByHeight(-1, 4, 0.4);
  });
}
// Kiesel/Steinchen-Gruppe
regMesh('ttl_pebbles', (m) => {
  const r = RNG(5);
  for (let i = 0; i < 7; i++) { m.save().t(r.range(-0.6, 0.6), 0, r.range(-0.6, 0.6)).ry(r() * 3); m.color(stgHex([0.5 + r() * 0.15, 0.48 + r() * 0.12, 0.44 + r() * 0.1])).mat('stone'); m.rock(r.range(0.08, 0.2), { seed: i + 3, sy: 0.6, seg: 6, rings: 4 }); m.restore(); }
});

// ---------- Bäume ----------
function stgPineInto(m, seed, h, col) {
  const r = RNG(seed);
  m.color('#5b3f2b').mat('bark'); m.cyl(0.2 * h / 7, 0.09 * h / 7, h * 0.42, 7, { caps: false, noise: 0.2, seed });
  const base = hexRGB(col || '#33603f');
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = h * (0.16 + t * 0.6), rr = lerp(1.75, 0.5, t) * h / 7, hh = h * lerp(0.3, 0.36, t);
    const f = lerp(0.82, 1.18, t) * (0.92 + r() * 0.16);
    m.save().t(r.range(-0.06, 0.06), y, r.range(-0.06, 0.06)).ry(r() * 3);
    m.color([base[0] * f, base[1] * f, base[2] * f]).mat('leaf').wind(0.08 + t * 0.12);
    m.cyl(rr, 0.03, hh, 9, { caps: false, rings: 2, noise: 0.35, seed: seed + i });
    // hängender Rand (dunkler)
    m.color([base[0] * f * 0.72, base[1] * f * 0.72, base[2] * f * 0.72]); m.save().t(0, -hh * 0.06, 0); m.cyl(rr * 1.04, rr * 0.82, hh * 0.14, 9, { caps: false, noise: 0.35, seed: seed + i + 9 }); m.restore();
    m.restore();
  }
  m.wind(0);
}
regMesh('ttl_pine0', (m) => { stgPineInto(m, 3, 7, '#2f5c3c'); m.jitter(0.06, 2); });
regMesh('ttl_pine1', (m) => { stgPineInto(m, 17, 9, '#365f37'); m.jitter(0.06, 4); });
regMesh('ttl_pine2', (m) => { stgPineInto(m, 29, 6, '#2b5246'); m.jitter(0.06, 6); });
// Ferner Baum (sehr einfach): Kegel + Kugelkrone
regMesh('ttl_ftree0', (m) => { m.color('#3f6a3a').mat(-1); m.cone(1.5, 4.8, 6); m.jitter(0.12, 3); });
regMesh('ttl_ftree1', (m) => { m.color('#4b7a3a').mat(-1); m.save().t(0, 2.2, 0); m.sphere(1.8, { seg: 6, rings: 4, flat: true, sy: 0.85 }); m.restore(); m.color('#4a3626'); m.cyl(0.25, 0.2, 1.2, 4, { caps: false }); m.jitter(0.12, 5); });
// Großer Laubbaum (rahmt die Szene): knorriger Stamm, Äste, wolkige Krone in Herbstgold
function stgOakInto(m, seed, crown) {
  const r = RNG(seed);
  m.color('#5e4330').mat('bark');
  m.tube([[0, -0.3, 0], [0.05, 1.2, 0.05], [-0.1, 2.6, 0.1], [0.1, 3.8, -0.05]], (t) => lerp(0.62, 0.36, t), 10);
  // Wurzeln
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r() * 0.5; m.tube([[0, 0.5, 0], [Math.cos(a) * 0.7, 0.15, Math.sin(a) * 0.7], [Math.cos(a) * 1.25, -0.15, Math.sin(a) * 1.25]], (t) => lerp(0.26, 0.05, t), 6); }
  const tips = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + r() * 0.8, l = r.range(2.2, 3.4), up = r.range(1.6, 2.8);
    const p0 = [0.05, 3.2 + r() * 0.6, 0], p1 = [Math.cos(a) * l * 0.5, p0[1] + up * 0.6, Math.sin(a) * l * 0.5], p2 = [Math.cos(a) * l, p0[1] + up, Math.sin(a) * l];
    m.tube([p0, p1, p2], (t) => lerp(0.3, 0.08, t), 7); tips.push(p2, p1);
  }
  const cols = crown.map(hexRGB);
  m.mat('leaf').wind(0.35);
  // wolkige Krone aus vielen Ballen, außen heller
  for (let i = 0; i < tips.length; i++) {
    const p = tips[i], s = (i % 2 ? 1.3 : 1.7) * r.range(0.85, 1.15);
    for (let q = 0; q < 3; q++) {
      const c = cols[(i + q) % cols.length], f = 0.9 + q * 0.12;
      m.save().t(p[0] + r.range(-0.7, 0.7), p[1] + 0.2 + q * 0.35, p[2] + r.range(-0.7, 0.7)); m.color([c[0] * f, c[1] * f, c[2] * f]);
      m.sphere(s * (1 - q * 0.18), { seg: 8, rings: 6, noise: 0.5, seed: seed + i * 5 + q, flat: true, sy: 0.72 }); m.restore();
    }
  }
  m.save().t(0, 6.6, 0); m.color(cols[1]); m.sphere(2.2, { seg: 10, rings: 7, noise: 0.45, seed: seed + 50, flat: true, sy: 0.75 }); m.restore();
  // Blätter-Fransen (Karten), hell und farbig
  for (let i = 0; i < tips.length; i++) { const p = tips[i], c = cols[(i + 2) % cols.length]; m.save().t(p[0], p[1] + 0.1, p[2]); m.color([c[0] * 1.15, c[1] * 1.15, c[2] * 1.1]); m.foliage(1.9, 9, { seed: seed + i * 3, size: 0.85 }); m.restore(); }
  m.wind(0);
}
regMesh('ttl_oak', (m) => { stgOakInto(m, 21, ['#f0a632', '#ffc845', '#e0702c', '#d8952e']); m.jitter(0.08, 9); m.shadeByHeight(-0.3, 5, 0.3); });
regMesh('ttl_oak_green', (m) => { stgOakInto(m, 33, ['#6aa83e', '#86bc48', '#5a9a3a', '#a8c050']); m.jitter(0.07, 11); m.shadeByHeight(-0.3, 5, 0.3); });
// Busch
for (let k = 0; k < 2; k++) {
  regMesh('ttl_bush' + k, (m) => {
    const r = RNG(70 + k), base = hexRGB(k ? '#4d7a34' : '#5f8a3a');
    m.mat('leaf').wind(0.25);
    for (let i = 0; i < 4; i++) { const f = 0.85 + r() * 0.3; m.save().t(r.range(-0.5, 0.5), 0.35 + r() * 0.2, r.range(-0.5, 0.5)); m.color([base[0] * f, base[1] * f, base[2] * f]); m.sphere(r.range(0.45, 0.65), { seg: 7, rings: 5, noise: 0.5, seed: i + k * 9, flat: true, sy: 0.8 }); m.restore(); }
    if (k === 0) { m.color('#e8d44a', 0.15).wind(0.3); for (let i = 0; i < 6; i++) { m.save().t(r.range(-0.6, 0.6), 0.75 + r() * 0.2, r.range(-0.6, 0.6)); m.sphere(0.06, { seg: 5, rings: 3 }); m.restore(); } m.emissive(0); }
    m.wind(0);
  });
}
// Blumen-Tupfer (Stängel + Blütenkarten)
for (let k = 0; k < 3; k++) {
  regMesh('ttl_flowers' + k, (m) => {
    const r = RNG(120 + k), pc = ['#f2d24a', '#e8618a', '#9aa8ff'][k];
    for (let i = 0; i < 9; i++) {
      const x = r.range(-0.5, 0.5), z = r.range(-0.5, 0.5), h = r.range(0.22, 0.42);
      m.save().t(x, 0, z).ry(r() * 3);
      m.color('#4f7f30').mat(-1).wind(0); m.v(-0.012, 0, 0, 0, 0, 1, 0, 0, 0.7); m.v(0.012, 0, 0, 0, 0, 1, 1, 0, 0.7); m.v(0, h, 0, 0, 0, 1, 0.5, 1, 1, null, 0.8);
      m.t(0, h, 0); m.color(pc, 0.12).wind(0.8);
      for (let p = 0; p < 5; p++) { m.save().ry(p / 5 * TAU).rx(-1.1); m.card(0.07, 0.09, { windTop: 0.8 }); m.restore(); }
      m.color('#ffe9a0', 0.3); m.sphere(0.025, { seg: 5, rings: 3 }); m.emissive(0);
      m.restore();
    }
  });
}

// ---------- Lagerfeuer ----------
regMesh('ttl_firepit', (m) => {
  // Steinkranz
  const r = RNG(9);
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * TAU + r() * 0.2;
    m.save().t(Math.cos(a) * 0.82, 0.05, Math.sin(a) * 0.82).ry(-a);
    m.color(stgHex([0.42 + r() * 0.1, 0.4 + r() * 0.08, 0.38 + r() * 0.07])).mat('stone'); m.rock(r.range(0.2, 0.27), { seed: i + 2, sy: 0.75, seg: 7, rings: 4 });
    m.restore();
  }
  stgGradY(m, 0, 0, 0.25, 0.55, 1);
  // Asche und Glut
  m.save().t(0, 0.02, 0); m.color('#2a2421').mat('dirt'); m.disc(0.72, 14); m.restore();
  m.color('#ff6a1a', 1.2).mat(-1);
  for (let i = 0; i < 14; i++) { m.save().t(r.range(-0.4, 0.4), 0.04, r.range(-0.4, 0.4)).ry(r() * 3); m.box(r.range(0.08, 0.16), 0.05, r.range(0.06, 0.12), { bevel: 0.02 }); m.restore(); }
  m.emissive(0);
  // Scheite (Tipi), unten verkohlt
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.3;
    m.save().t(Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42).ry(-a + Math.PI / 2).rz(0.0).rx(0);
    m.save().rz(-(Math.PI / 2 - 1.05)); // zur Mitte geneigt
    m.restore();
    m.restore();
    const p0 = [Math.cos(a) * 0.55, 0.04, Math.sin(a) * 0.55], p1 = [Math.cos(a) * 0.05, 0.62, Math.sin(a) * 0.05];
    m.color('#6b4b32').mat('bark'); m.tube([p0, V3.lerp(p0, p1, 0.5), p1], 0.075, 6);
    m.color('#1c1714').mat(-1); m.tube([V3.lerp(p0, p1, 0.55), p1, V3.lerp(p0, p1, 1.08)], 0.079, 6);
    m.color('#ff7a2a', 0.9); m.save().t(...V3.lerp(p0, p1, 0.6)); m.sphere(0.06, { seg: 5, rings: 3 }); m.restore(); m.emissive(0);
  }
});
// Flammenzunge (Leuchten), Kern
regMesh('ttl_flame', (m) => { m.color('#ff8a2a', 2.1).mat(-1); m.lathe([[0, 0], [0.2, 0.07], [0.26, 0.24], [0.21, 0.45], [0.13, 0.66], [0.05, 0.86], [0, 1]], 8); });
regMesh('ttl_flame_core', (m) => { m.color('#ffe9a0', 2.5).mat(-1); m.lathe([[0, 0], [0.13, 0.06], [0.16, 0.2], [0.12, 0.4], [0.05, 0.62], [0, 0.75]], 7); });
// Sitzbaumstamm
regMesh('ttl_seatlog', (m) => {
  m.save().t(-1, 0.26, 0).rz(-Math.PI / 2); m.color('#6a4a32').mat('bark'); m.cyl(0.27, 0.25, 2.0, 10, { caps: false, noise: 0.12, seed: 4, rings: 3 }); m.restore();
  for (const [x, r0] of [[-1, 0.27], [1, 0.25]]) { m.save().t(x, 0.26, 0).rz(x < 0 ? Math.PI / 2 : -Math.PI / 2); m.color('#c79a68').mat('wood'); m.disc(r0 * 0.96, 10); m.color('#9a7048'); m.save().t(0, 0.002, 0); m.torus(r0 * 0.55, 0.012, 10, 3); m.restore(); m.restore(); }
  // Moos und Pilzchen
  m.color('#6b8f3a').mat('moss'); m.save().t(0.3, 0.46, -0.05).s(1, 0.4, 1); m.sphere(0.2, { seg: 6, rings: 4, noise: 0.4, seed: 3 }); m.restore();
  for (const [x, z, s] of [[-0.6, 0.24, 1], [-0.5, 0.26, 0.7]]) { m.save().t(x, 0.3, z).s(s); m.color('#e8dcc0').mat(-1); m.cyl(0.025, 0.02, 0.09, 5, { caps: false }); m.t(0, 0.09, 0); m.color('#c4482c'); m.sphere(0.06, { seg: 6, rings: 3, hemi: true }); m.restore(); }
  m.jitter(0.05, 3);
});
regMesh('ttl_stump', (m) => {
  m.color('#62452f').mat('bark'); m.cyl(0.36, 0.3, 0.55, 10, { caps: false, noise: 0.15, seed: 7 });
  m.save().t(0, 0.55, 0); m.color('#c49866').mat('wood'); m.disc(0.3, 10); m.color('#93693f'); m.save().t(0, 0.003, 0); m.torus(0.18, 0.012, 10, 3); m.torus(0.09, 0.01, 8, 3); m.restore(); m.restore();
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; m.color('#62452f').mat('bark'); m.tube([[Math.cos(a) * 0.2, 0.25, Math.sin(a) * 0.2], [Math.cos(a) * 0.45, 0.02, Math.sin(a) * 0.45]], [0.11, 0.05], 5); }
});

// ---------- Zelte ----------
regMesh('ttl_tent', (m) => {
  const W = 2.5, L = 3.3, H = 1.95, x = W / 2, z = L / 2;
  const canvas = hexRGB('#dccca4'), hem = hexRGB('#a8372c');
  // Dachbahnen (leicht durchhängend, unterteilt)
  m.mat('cloth');
  for (const s of [-1, 1]) {
    const N = 6;
    for (let i = 0; i < N; i++) {
      const z0 = -z + i / N * L, z1 = -z + (i + 1) / N * L;
      const sag = (zz) => Math.sin((zz + z) / L * Math.PI) * 0.06;
      const A = [s * x, 0.02, z0], B = [0, H - sag(z0) * 0.3, z0], C = [0, H - sag(z1) * 0.3, z1], D = [s * x, 0.02, z1];
      const mid = (p, q) => [(p[0] + q[0]) / 2 - s * 0.05 * (p === A ? 1 : 1) * 0, (p[1] + q[1]) / 2 - sag((p[2] + q[2]) / 2), (p[2] + q[2]) / 2];
      const AB = mid(A, B), DC = mid(D, C); AB[0] -= s * 0.06; DC[0] -= s * 0.06;
      const f = 0.94 + ((i % 2) ? 0.06 : 0);
      m.color([canvas[0] * f, canvas[1] * f, canvas[2] * f]);
      m.quadFlat(A, AB, DC, D); m.quadFlat(AB, B, C, DC);
    }
    // Saum
    m.color(hem); m.quadFlat([s * (x + 0.02), 0.02, -z], [s * (x - 0.08), 0.2, -z], [s * (x - 0.08), 0.2, z], [s * (x + 0.02), 0.02, z]);
  }
  // Rückgiebel geschlossen
  m.color([canvas[0] * 0.86, canvas[1] * 0.86, canvas[2] * 0.86]); m.triFlat([-x, 0.02, -z], [x, 0.02, -z], [0, H, -z]);
  // Innenraum dunkel + offene Klappen vorne
  m.color('#2e241b').mat(-1); m.triFlat([-x * 0.8, 0.02, z - 0.25], [x * 0.8, 0.02, z - 0.25], [0, H * 0.82, z - 0.25]);
  m.mat('cloth').color([canvas[0] * 0.9, canvas[1] * 0.9, canvas[2] * 0.9]);
  m.triFlat([0, H, z], [-x, 0.02, z], [-x * 0.35, 0.04, z + 0.55]); m.triFlat([0, H, z], [x * 0.35, 0.04, z + 0.55], [x, 0.02, z]);
  // Stangen und First
  m.color('#6e4f33').mat('wood');
  for (const zz of [-z - 0.04, z + 0.04]) { m.save().t(0, 0, zz); m.cyl(0.045, 0.04, H + 0.25, 6); m.restore(); }
  m.save().t(0, H + 0.02, -z - 0.15).rx(Math.PI / 2); m.cyl(0.04, 0.04, L + 0.3, 6); m.restore();
  // Abspannseile + Heringe
  m.color('#b9a27a').mat('rope');
  for (const zz of [-1, 1]) for (const s of [-1, 1]) { const top = [0, H + 0.1, zz * (z + 0.04)], peg = [s * 0.9, 0.0, zz * (z + 1.0)]; m.tube([top, peg], 0.012, 4, { caps: false }); m.save().t(...peg).color('#7a5a3a').mat('wood'); m.cyl(0.03, 0.02, 0.18, 4); m.restore(); m.color('#b9a27a').mat('rope'); }
  // Schlafrolle innen
  m.save().t(0.25, 0.12, z - 0.7).rz(Math.PI / 2); m.color('#7a3a2e').mat('fabric'); m.cyl(0.12, 0.12, 0.8, 8); m.restore();
});
// Rundes Kommandozelt (Pavillon) mit Streifen
regMesh('ttl_pavilion', (m) => {
  const R = 2.4, WH = 1.75, seg = 16, cA = hexRGB('#e6d6b0'), cB = hexRGB('#9c2a2e');
  m.mat('cloth');
  for (let i = 0; i < seg; i++) {
    if (i === 4) continue; // Eingang
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, c = i % 2 ? cA : cB;
    m.color(c);
    const p = (a, y, r) => [Math.cos(a) * r, y, Math.sin(a) * r];
    m.quadFlat(p(a0, 0, R), p(a0, WH, R), p(a1, WH, R), p(a1, 0, R));
  }
  // Eingangsvorhänge (zurückgebunden)
  const ea = 4 / seg * TAU, eb = 5 / seg * TAU, p = (a, y, r) => [Math.cos(a) * r, y, Math.sin(a) * r];
  m.color(cB); m.triFlat(p(ea, WH, R), p(ea, 0, R), p(ea + 0.12, 0.6, R + 0.08)); m.color(cA); m.triFlat(p(eb, WH, R), p(eb - 0.12, 0.6, R + 0.08), p(eb, 0, R));
  m.color('#241a14').mat(-1); m.quadFlat(p(ea, 0.01, R * 0.7), p(ea, WH * 0.9, R * 0.7), p(eb, WH * 0.9, R * 0.7), p(eb, 0.01, R * 0.7));
  // Dach
  m.mat('cloth');
  const RT = R + 0.35, TOP = WH + 1.9;
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, c = i % 2 ? cB : cA;
    m.color(c); const am = (a0 + a1) / 2;
    m.triFlat(p(a0, WH - 0.05, RT), [0, TOP, 0], p(a1, WH - 0.05, RT));
    // Zackenbehang
    m.color(i % 2 ? cA : cB); m.triFlat(p(a0, WH - 0.05, RT), p(a1, WH - 0.05, RT), p(am, WH - 0.42, RT + 0.02));
  }
  // Mittelstange, Goldknauf
  m.color('#6e4f33').mat('wood'); m.save().t(0, TOP - 0.1, 0); m.cyl(0.05, 0.04, 1.1, 6); m.restore();
  m.color('#e8b84a').mat('gold'); m.save().t(0, TOP + 1.05, 0); m.sphere(0.11, { seg: 8, rings: 6 }); m.restore();
  // Seile
  m.color('#b9a27a').mat('rope');
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.2; if (Math.abs(angDiff(a, (ea + eb) / 2)) < 0.4) continue; m.tube([p(a, WH - 0.1, RT), p(a, 0, RT + 1.2)], 0.012, 4, { caps: false }); m.save().t(...p(a, 0, RT + 1.2)).color('#7a5a3a').mat('wood'); m.cyl(0.03, 0.02, 0.18, 4); m.restore(); m.color('#b9a27a').mat('rope'); }
});

// ---------- Banner (8 Bewegungsbilder je Farbe) ----------
function stgBannerFrame(m, k, base, emb, w = 1.15, h = 2.7) {
  const NX = 5, NY = 12, ph = k / 8 * TAU;
  const disp = (u, v) => { // u 0..1 quer, v 0 oben .. 1 unten
    const a = Math.pow(v, 1.15);
    return [Math.sin(ph + v * 3.4 + u * 1.2) * 0.07 * a, 0, Math.sin(ph + v * 2.6 + u * 2.2) * 0.26 * a + Math.sin(ph * 2 + u * 4 + v * 5) * 0.035 * a];
  };
  const P = (u, v, off = 0) => { const d = disp(u, v); return [(u - 0.5) * w + d[0], -v * h + d[1], d[2] + off]; };
  const cut = (u) => 1 - 0.16 * (1 - Math.abs(u - 0.5) * 2); // Schwalbenschwanz
  const cB = hexRGB(base);
  m.mat('cloth');
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const u0 = i / NX, u1 = (i + 1) / NX, v0 = j / NY, v1 = (j + 1) / NY;
    const vb0 = Math.min(v1, cut(u0)), vb1 = Math.min(v1, cut(u1));
    if (v0 >= Math.max(cut(u0), cut(u1))) continue;
    const f = 0.9 + 0.1 * Math.cos(ph + v0 * 3.4 + u0 * 1.2) * Math.min(1, v0 * 2);
    m.color([cB[0] * f, cB[1] * f, cB[2] * f]);
    m.quadFlat(P(u0, Math.min(v0, vb0)), P(u0, vb0), P(u1, vb1), P(u1, Math.min(v0, vb1)));
  }
  // Goldborte oben
  m.color(emb).mat('gold');
  for (let i = 0; i < NX; i++) { const u0 = i / NX, u1 = (i + 1) / NX; m.quadFlat(P(u0, 0, 0.012), P(u0, 0.06, 0.012), P(u1, 0.06, 0.012), P(u1, 0, 0.012)); m.quadFlat(P(u1, 0, -0.012), P(u1, 0.06, -0.012), P(u0, 0.06, -0.012), P(u0, 0, -0.012)); }
  // Wappen: Prisma-Raute mit Strahlen (beidseitig)
  const em = [[0.5, 0.22], [0.66, 0.38], [0.5, 0.58], [0.34, 0.38]];
  for (const off of [0.014, -0.014]) {
    const q = em.map(([u, v]) => P(u, v, off));
    m.color(emb, 0.15).mat('gold'); if (off > 0) m.quadFlat(q[0], q[1], q[2], q[3]); else m.quadFlat(q[3], q[2], q[1], q[0]);
    const inner = em.map(([u, v]) => P(0.5 + (u - 0.5) * 0.5, 0.4 + (v - 0.4) * 0.5, off * 1.4));
    m.color('#ffffff', 0.25); if (off > 0) m.quadFlat(inner[0], inner[1], inner[2], inner[3]); else m.quadFlat(inner[3], inner[2], inner[1], inner[0]);
    for (const [u, v, du, dv] of [[0.5, 0.14, 0, -0.06], [0.75, 0.38, 0.08, 0], [0.25, 0.38, -0.08, 0], [0.5, 0.66, 0, 0.06]]) {
      const a = P(u - 0.015 + (dv ? 0 : 0), v - (du ? 0.012 : 0), off), b = P(u + 0.015, v + (du ? 0.012 : 0), off), c = P(u + du, v + dv, off);
      m.color(emb, 0.1); if (off > 0) m.triFlat(a, b, c); else m.triFlat(b, a, c);
    }
  }
  m.emissive(0);
}
for (let k = 0; k < 8; k++) {
  regMesh('ttl_banner_r' + k, (m) => stgBannerFrame(m, k, '#a3232d', '#e8bd52'));
  regMesh('ttl_banner_b' + k, (m) => stgBannerFrame(m, k, '#2a4f9a', '#e6edf5'));
  regMesh('ttl_banner_g' + k, (m) => stgBannerFrame(m, k, '#2f6b3a', '#e8bd52', 0.9, 2.1));
  // Wimpel (dreieckig, waagrecht wehend)
  regMesh('ttl_pennant' + k, (m) => {
    const ph = k / 8 * TAU, L = 1.25, H = 0.42, N = 8;
    m.mat('cloth');
    const P = (u, v) => [u * L, -v * H * (1 - u * 0.92) - Math.sin(ph + u * 4) * 0.04 * u, Math.sin(ph + u * 3.2) * 0.16 * u];
    for (let i = 0; i < N; i++) { const u0 = i / N, u1 = (i + 1) / N; m.color(i % 2 ? '#e8bd52' : '#b02a30'); m.quadFlat(P(u0, 0), P(u0, 1), P(u1, 1), P(u1, 0)); }
  });
}
// Bannermast mit Querholz, Steinsockel, Goldspitzen
regMesh('ttl_bannerpole', (m) => {
  const H = 6.4;
  m.color('#5e432d').mat('wood'); m.cyl(0.08, 0.065, H, 8);
  m.save().t(-0.72, H - 0.25, 0).rz(-Math.PI / 2); m.cyl(0.045, 0.045, 1.44, 6); m.restore();
  m.color('#e3b54a').mat('gold');
  for (const x of [-0.75, 0.75]) { m.save().t(x, H - 0.25, 0); m.sphere(0.07, { seg: 6, rings: 4 }); m.restore(); }
  m.save().t(0, H, 0); m.cone(0.09, 0.4, 6); m.restore();
  m.save().t(0, H - 0.5, 0); m.torus(0.085, 0.025, 8, 4); m.restore();
  // Sockel
  const r = RNG(31);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.save().t(Math.cos(a) * 0.32, 0.1, Math.sin(a) * 0.32); m.color(stgHex([0.45 + r() * 0.1, 0.43 + r() * 0.08, 0.4 + r() * 0.06])).mat('stone'); m.rock(r.range(0.18, 0.26), { seed: i + 5, sy: 0.8, seg: 6, rings: 4 }); m.restore(); }
});

// ---------- Lichter ----------
regMesh('ttl_lanternpost', (m) => {
  m.color('#5a3f2b').mat('wood'); m.cyl(0.075, 0.06, 2.3, 7);
  m.save().t(0, 2.2, 0.25); m.box(0.08, 0.08, 0.6, { bevel: 0.015 }); m.restore();
  m.color('#2e2a28').mat('metal'); m.save().t(0, 2.12, 0.5); m.cyl(0.008, 0.008, 0.12, 4, { caps: false }); m.restore();
  m.save().t(0, 1.66, 0.5);
  stgLanternInto(m);
  m.restore();
});
function stgLanternInto(m) {
  m.color('#2b2724').mat('metal');
  m.box(0.26, 0.04, 0.26, { bevel: 0.01 });
  for (const [x, z] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]]) { m.save().t(x, 0.02, z); m.box(0.025, 0.36, 0.025); m.restore(); }
  m.save().t(0, 0.38, 0); m.cone(0.2, 0.16, 4); m.restore();
  m.save().t(0, 0.54, 0); m.torus(0.04, 0.012, 8, 4); m.restore();
  m.color('#ffc860', 1.9).mat(-1); m.save().t(0, 0.2, 0); m.box(0.18, 0.3, 0.18); m.restore(); m.emissive(0);
}
regMesh('ttl_lantern', (m) => stgLanternInto(m));

// ---------- Vorräte ----------
regMesh('ttl_crate', (m) => {
  m.color('#9a7348').mat('plank'); m.save().t(0, 0.35, 0); m.box(0.7, 0.7, 0.7, { bevel: 0.02 }); m.restore();
  m.color('#6a4c2e').mat('wood');
  for (const s of [-1, 1]) for (const t of [-1, 1]) { m.save().t(s * 0.33, 0.35, t * 0.33); m.box(0.07, 0.72, 0.07); m.restore(); m.save().t(0, 0.35 + s * 0.33, t * 0.33); m.box(0.72, 0.07, 0.07); m.restore(); m.save().t(t * 0.33, 0.35 + s * 0.33, 0); m.box(0.07, 0.07, 0.72); m.restore(); }
  m.save().t(0, 0.35, 0.36).rz(0.78); m.box(0.9, 0.07, 0.03); m.restore();
  m.jitter(0.05, 4);
});
regMesh('ttl_barrel', (m) => {
  m.color('#8a6038').mat('plank');
  m.lathe([[0.0, 0], [0.3, 0], [0.36, 0.25], [0.38, 0.45], [0.36, 0.65], [0.3, 0.9], [0.0, 0.9]], 12);
  m.color('#3a3532').mat('metal');
  for (const y of [0.14, 0.76]) { m.save().t(0, y, 0); m.torus(0.345, 0.022, 12, 4); m.restore(); }
  m.save().t(0, 0.45, 0); m.torus(0.385, 0.02, 12, 4); m.restore();
  m.jitter(0.05, 6);
});
regMesh('ttl_sack', (m) => {
  m.color('#b59a6a').mat('fabric'); m.save().t(0, 0.3, 0); m.sphere(0.34, { seg: 9, rings: 6, sy: 0.9, noise: 0.15, seed: 4 }); m.restore();
  m.save().t(0, 0.6, 0); m.cyl(0.11, 0.07, 0.14, 7); m.t(0, 0.14, 0); m.sphere(0.1, { seg: 7, rings: 4, noise: 0.3, seed: 2 }); m.restore();
  m.color('#7a5a3a').mat('rope'); m.save().t(0, 0.62, 0); m.torus(0.1, 0.02, 8, 4); m.restore();
});
regMesh('ttl_chest', (m) => {
  m.color('#7a4e2c').mat('plank'); m.save().t(0, 0.25, 0); m.box(0.9, 0.5, 0.55, { bevel: 0.02 }); m.restore();
  m.save().t(-0.45, 0.5, 0).rz(-Math.PI / 2); m.cyl(0.275, 0.275, 0.9, 10, { caps: true }); m.restore();
  m.color('#c79a3a').mat('gold');
  for (const x of [-0.36, 0.36]) { m.save().t(x, 0.5, 0); m.box(0.07, 0.03, 0.6); m.restore(); m.save().t(x, 0.5, 0).rz(Math.PI / 2); m.torus(0.28, 0.022, 10, 4); m.restore(); m.save().t(x, 0.25, 0); m.box(0.07, 0.52, 0.58); m.restore(); }
  m.save().t(0, 0.42, 0.29); m.box(0.12, 0.16, 0.04, { bevel: 0.01 }); m.restore();
});
regMesh('ttl_woodpile', (m) => {
  const r = RNG(12);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) {
    const x = (i - (3 - row) / 2) * 0.32, y = 0.15 + row * 0.27;
    m.save().t(x, y, -0.6).rx(Math.PI / 2).ry(r() * 3); m.color('#6a4a32').mat('bark'); m.cyl(0.15, 0.14, 1.2, 7, { caps: false, noise: 0.1, seed: i + row }); m.restore();
    for (const zz of [-0.6, 0.6]) { m.save().t(x, y, zz).rx(zz < 0 ? -Math.PI / 2 : Math.PI / 2); m.color('#c7996a').mat('wood'); m.disc(0.14, 7); m.restore(); }
  }
});
regMesh('ttl_axestump', (m) => {
  m.add(buildMesh('ttl_stump'));
  m.save().t(0.05, 0.6, 0).rz(0.35);
  m.color('#6e4f33').mat('wood'); m.save().t(0, 0.05, 0); m.cyl(0.03, 0.028, 0.75, 6); m.restore();
  m.color('#9aa3ad').mat('metal'); m.save().t(0, 0.02, 0.07); m.box(0.035, 0.22, 0.2, { bevel: 0.01 }); m.restore();
  m.restore();
});
regMesh('ttl_bedroll', (m) => {
  m.save().t(-0.45, 0.13, 0).rz(-Math.PI / 2); m.color('#7c3328').mat('fabric'); m.cyl(0.13, 0.13, 0.9, 9); m.restore();
  m.color('#e0cfa8').mat('fabric'); m.save().t(-0.46, 0.13, 0).rz(-Math.PI / 2); m.disc(0.12, 9); m.restore();
  m.color('#4a3426').mat('leather'); for (const x of [-0.25, 0.25]) { m.save().t(x, 0.13, 0).rz(Math.PI / 2); m.torus(0.135, 0.018, 9, 3); m.restore(); }
  m.save().t(0.15, 0.01, 0.6); m.color('#6b3a2a').mat('fabric'); m.box(1.3, 0.04, 0.85, { bevel: 0.015 }); m.restore();
});
regMesh('ttl_kettle', (m) => {
  m.color('#2c2a2b').mat('metal');
  m.lathe([[0, 0], [0.16, 0.01], [0.22, 0.1], [0.22, 0.2], [0.17, 0.28], [0.08, 0.3], [0.07, 0.33], [0, 0.33]], 10);
  m.tube([[0.18, 0.12, 0], [0.3, 0.2, 0], [0.36, 0.3, 0]], [0.035, 0.03, 0.02], 5);
  m.save().t(0, 0.28, 0).rx(Math.PI / 2); m.torus(0.17, 0.012, 10, 3); m.restore();
});
regMesh('ttl_rack', (m) => {
  m.color('#6a4a30').mat('wood');
  for (const x of [-0.9, 0.9]) { m.save().t(x, 0, 0); m.tube([[0, 0, -0.35], [0, 1.25, 0]], 0.04, 5); m.tube([[0, 0, 0.35], [0, 1.25, 0]], 0.04, 5); m.restore(); }
  m.save().t(-1.0, 1.1, 0).rz(-Math.PI / 2); m.cyl(0.04, 0.04, 2.0, 6); m.restore();
  // Schwerter (angelehnt)
  for (let i = 0; i < 3; i++) {
    const x = -0.55 + i * 0.5;
    m.save().t(x, 0.02, 0.25).rx(-0.22);
    m.color('#c9d2dc').mat('metal'); m.save().t(0, 0.42, 0); m.box(0.07, 0.75, 0.018, { bevel: 0.006 }); m.restore(); m.save().t(0, 0.8, 0); m.cone(0.037, 0.12, 4); m.restore();
    m.color('#d1a440').mat('gold'); m.save().t(0, 0.04, 0); m.box(0.24, 0.035, 0.05, { bevel: 0.01 }); m.restore();
    m.color('#4a3022').mat('leather'); m.save().t(0, -0.1, 0); m.cyl(0.022, 0.022, 0.13, 5); m.restore();
    m.restore();
  }
  // Speer
  m.save().t(0.8, 0, -0.15).rx(0.18).rz(-0.08); m.color('#7a5a38').mat('wood'); m.cyl(0.025, 0.025, 2.2, 5); m.t(0, 2.2, 0); m.color('#c9d2dc').mat('metal'); m.cone(0.06, 0.28, 4); m.restore();
  // Rundschild angelehnt
  m.save().t(-0.3, 0.42, -0.42).rx(1.35); m.color('#8a3a2a').mat('plank'); m.cyl(0.42, 0.42, 0.05, 12); m.color('#c9a24a').mat('gold'); m.t(0, 0.05, 0); m.torus(0.4, 0.025, 12, 4); m.sphere(0.08, { seg: 8, rings: 4, hemi: true }); m.restore();
});
regMesh('ttl_cart', (m) => {
  m.color('#8a6440').mat('plank'); m.save().t(0, 0.72, 0); m.box(2.2, 0.12, 1.3, { bevel: 0.02 }); m.restore();
  for (const z of [-0.62, 0.62]) { m.save().t(0, 0.95, z); m.box(2.2, 0.36, 0.06, { bevel: 0.01 }); m.restore(); }
  m.save().t(-1.08, 0.95, 0); m.box(0.06, 0.36, 1.3); m.restore();
  m.color('#5e432d').mat('wood');
  for (const z of [-0.45, 0.45]) m.tube([[0.9, 0.72, z], [1.9, 0.5, z * 0.6], [2.6, 0.1, z * 0.4]], 0.045, 5);
  // Räder
  for (const z of [-0.74, 0.74]) {
    m.save().t(-0.2, 0.55, z).rx(Math.PI / 2);
    m.color('#5a3e28').mat('wood'); m.torus(0.5, 0.05, 16, 5);
    for (let i = 0; i < 6; i++) { m.save().ry(i / 6 * Math.PI); m.box(0.92, 0.04, 0.05); m.restore(); }
    m.color('#3a3532').mat('metal'); m.save().t(0, -0.06, 0); m.cyl(0.09, 0.09, 0.12, 8); m.restore();
    m.restore();
  }
  m.jitter(0.05, 8);
});
regMesh('ttl_maptable', (m) => {
  m.color('#7a5636').mat('plank'); m.save().t(0, 0.78, 0); m.box(1.4, 0.07, 0.9, { bevel: 0.015 }); m.restore();
  m.color('#5e432d').mat('wood'); for (const [x, z] of [[-0.6, -0.36], [0.6, -0.36], [-0.6, 0.36], [0.6, 0.36]]) { m.save().t(x, 0, z); m.cyl(0.04, 0.035, 0.76, 5); m.restore(); }
  // Karte
  m.save().t(0.05, 0.818, 0).ry(0.12); m.color('#e7d6ad').mat('paper'); m.plane(0.95, 0.66);
  m.color('#6b9a52').mat(-1); m.save().t(-0.15, 0.002, 0.05); m.disc(0.16, 7); m.restore(); m.save().t(0.2, 0.002, -0.12); m.disc(0.11, 6); m.restore();
  m.color('#4f7fb0'); m.save().t(0.05, 0.003, 0.18).ry(0.4); m.plane(0.6, 0.03); m.restore();
  m.color('#b3352c'); m.save().t(0.28, 0.004, 0.16); m.disc(0.025, 6); m.restore();
  m.restore();
  // Kerze, Tintenfass, Kompass
  m.save().t(-0.52, 0.815, 0.28); m.color('#efe6cf').mat(-1); m.cyl(0.04, 0.04, 0.16, 7); m.t(0, 0.16, 0); m.color('#ffd27a', 2.2); m.cone(0.025, 0.07, 5); m.emissive(0); m.restore();
  m.save().t(0.52, 0.815, -0.26); m.color('#24304a').mat('gem'); m.cyl(0.05, 0.04, 0.07, 7); m.color('#f4f0e6').mat('feather'); m.tube([[0, 0.05, 0], [0.04, 0.2, 0.02], [0.08, 0.3, 0.05]], [0.008, 0.025, 0.004], 4); m.restore();
});
regMesh('ttl_signpost', (m) => {
  m.color('#6a4a30').mat('wood'); m.cyl(0.07, 0.06, 2.1, 6);
  m.color('#9a7348').mat('plank');
  m.save().t(0.42, 1.75, 0).rz(0.04); m.extrude([[-0.5, -0.12], [0.38, -0.12], [0.52, 0], [0.38, 0.12], [-0.5, 0.12]], 0.05); m.restore();
  m.save().t(-0.38, 1.42, 0).ry(Math.PI + 0.3).rz(-0.05); m.extrude([[-0.45, -0.11], [0.34, -0.11], [0.47, 0], [0.34, 0.11], [-0.45, 0.11]], 0.05); m.restore();
});
regMesh('ttl_rail', (m) => {
  m.color('#6a4a30').mat('wood');
  for (const x of [-1, 1]) { m.save().t(x, 0, 0).rz(x * 0.03); m.cyl(0.07, 0.06, 1.15, 6); m.restore(); }
  m.save().t(-1.05, 1.0, 0).rz(-Math.PI / 2 + 0.02); m.cyl(0.05, 0.05, 2.1, 6); m.restore();
  m.save().t(-1.05, 0.55, 0.01).rz(-Math.PI / 2 - 0.04); m.cyl(0.045, 0.045, 2.1, 6); m.restore();
});

// ---------- Ferne: Burg, Dörfer, Windmühle ----------
regMesh('ttl_castle', (m) => {
  const stone = hexRGB('#8e8794'), roof = hexRGB('#3a4778'), win = '#ffcf7a';
  const tower = (x, z, r, h, roofH) => {
    m.save().t(x, 0, z); m.color(stone).mat('stone'); m.cyl(r * 1.05, r, h, 10, { caps: false });
    m.save().t(0, h, 0); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; m.save().t(Math.cos(a) * r, 0.5, Math.sin(a) * r); m.box(0.9, 1.0, 0.9); m.restore(); } m.restore();
    m.color(roof).mat('shingle'); m.save().t(0, h + 0.4, 0); m.cone(r * 1.25, roofH, 10); m.restore();
    m.color('#e3b54a').mat('gold'); m.save().t(0, h + 0.4 + roofH, 0); m.cyl(0.08, 0.08, 1.6, 4); m.restore();
    m.color(win, 2.0).mat(-1); for (let i = 0; i < 3; i++) { const a = i * 2.1 + x; m.save().t(Math.cos(a) * r, h * (0.45 + i * 0.15), Math.sin(a) * r).ry(-a); m.box(0.12, 0.9, 0.6); m.restore(); } m.emissive(0);
    m.restore();
  };
  // Mauerring
  m.color(stone).mat('stone');
  const C = [[-14, -10], [14, -10], [14, 10], [-14, 10]];
  for (let i = 0; i < 4; i++) {
    const a = C[i], b = C[(i + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    m.save().t((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2).ry(-ang); m.save().t(0, 4.5, 0); m.box(len, 9, 2.2); m.restore();
    for (let k = 0; k < len / 2; k++) { m.save().t(-len / 2 + 1 + k * 2, 9.5, 0); m.box(1.0, 1.0, 2.3); m.restore(); }
    m.restore();
  }
  // Tor
  m.color('#2a2228').mat(-1); m.save().t(0, 2.5, 11.15); m.box(4, 5, 0.3); m.restore();
  for (const [x, z] of C) tower(x, z, 2.8, 13, 6);
  // Bergfried
  m.color(stone).mat('stone'); m.save().t(-2, 0, -2); m.save().t(0, 10, 0); m.box(11, 20, 10, { bevel: 0.2 }); m.restore();
  m.color(roof).mat('shingle'); m.save().t(0, 20, 0); m.wedge(12, 6, 11); m.restore();
  m.color(win, 2.0).mat(-1); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { m.save().t(-3.6 + i * 2.4, 9 + j * 5, 5.05); m.box(0.7, 1.4, 0.15); m.restore(); } m.emissive(0);
  m.restore();
  tower(5, -4, 2.4, 30, 9);
  tower(-6, 4, 1.8, 22, 6);
  m.jitter(0.04, 3);
});
regMesh('ttl_village', (m) => {
  const r = RNG(77);
  for (let i = 0; i < 9; i++) {
    const x = r.range(-14, 14), z = r.range(-10, 10), w = r.range(3, 5), d = r.range(3, 4.5), h = r.range(2.5, 3.5), ry = r() * 3;
    m.save().t(x, 0, z).ry(ry);
    m.color(stgHex([0.85, 0.78, 0.66].map((v) => v * (0.85 + r() * 0.2)))).mat('plank'); m.save().t(0, h / 2, 0); m.box(w, h, d); m.restore();
    m.color(r() < 0.5 ? '#8a3a2a' : '#4a5a7a').mat('shingle'); m.save().t(0, h, 0).ry(Math.PI / 2); m.wedge(d + 0.6, 1.8, w + 0.6); m.restore();
    m.color('#ffc860', 2.2).mat(-1); m.save().t(w * 0.2, h * 0.45, d / 2 + 0.05); m.box(0.6, 0.6, 0.1); m.restore(); m.emissive(0);
    m.restore();
  }
});
regMesh('ttl_mill', (m) => {
  m.color('#d8cbb0').mat('plank'); m.lathe([[2.2, 0], [1.6, 8], [0.0, 8.01]], 8);
  m.color('#6a3a2a').mat('shingle'); m.save().t(0, 8, 0); m.cone(2.0, 2.4, 8); m.restore();
  m.color('#ffc860', 2.0).mat(-1); m.save().t(0, 3, 1.95); m.box(0.6, 0.9, 0.2); m.restore(); m.emissive(0);
});
regMesh('ttl_millblades', (m) => {
  m.color('#e8dcc4').mat('cloth');
  for (let i = 0; i < 4; i++) { m.save().rz(i / 4 * TAU); m.save().t(0, 2.6, 0); m.box(0.12, 5, 0.12); m.restore(); m.save().t(0.45, 3.0, 0); m.box(0.8, 3.8, 0.04); m.restore(); m.restore(); }
});

// ---------- Vögel ----------
regMesh('ttl_bird_body', (m) => {
  m.color('#2a2630').mat('feather');
  m.save().rx(Math.PI / 2).t(0, -0.22, 0); m.capsule(0.07, 0.44, 7); m.restore();
  m.save().t(0, 0.04, 0.22); m.sphere(0.065, { seg: 7, rings: 5 }); m.restore();
  m.color('#e0a83a'); m.save().t(0, 0.04, 0.3).rx(Math.PI / 2); m.cone(0.02, 0.07, 4); m.restore();
  m.color('#2a2630'); m.triFlat([0, 0, -0.2], [-0.09, 0, -0.38], [0.09, 0, -0.38]);
});
regMesh('ttl_bird_wing', (m) => {
  m.color('#34303c').mat('feather');
  m.triFlat([0, 0, 0.09], [0.5, 0, -0.02], [0, 0, -0.1]); m.triFlat([0.5, 0, -0.02], [0.62, 0, -0.12], [0.3, 0, -0.1]); m.triFlat([0, 0, -0.1], [0.5, 0, -0.02], [0.3, 0, -0.1]);
});
