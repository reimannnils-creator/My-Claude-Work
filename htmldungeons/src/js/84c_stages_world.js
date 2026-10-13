// Bühnenwelt für Titel & Heldenauswahl: Heldenlager auf einer Klippe über Aldenmark in der Abenddämmerung.
// Gelände = Höhenfeld-Mesh (keine Blöcke), Tal mit Feldern, Fluss, Dörfern, Burg, Gebirge, Wolken, Prisma-Leuchten.
// Koordinaten: Lagerfeuer bei (0,0,0), Klippenkante bei z≈+10, Talboden y≈-40, Burg bei (28,·,165).

// ---------- Höhenfeld ----------
const STG_RIVER = [[-300, 360], [-210, 300], [-150, 250], [-95, 205], [-60, 168], [-30, 132], [-8, 98], [8, 70], [30, 50], [70, 40], [130, 52], [200, 78], [300, 96]];
function stgRiverDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < STG_RIVER.length - 1; i++) {
    const a = STG_RIVER[i], b = STG_RIVER[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    const ex = a[0] + dx * t - x, ez = a[1] + dz * t - z, d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
function stgEdgeZ(x) { const ax = Math.max(0, Math.abs(x) - 20); return 9.6 + Math.sin(x * 0.075 + 0.6) * 2.2 + Math.sin(x * 0.19 + 2) * 0.8 - ax * ax * 0.045; }
function stgPlateau(x, z) {
  let h = (fbm2(x * 0.06 + 10, z * 0.06 + 3, 7, 3) - 0.5) * 1.6;
  h += smooth(clamp((-z - 9) / 26, 0, 1)) * 9 * (0.55 + 0.8 * valueNoise2(x * 0.04, z * 0.04, 9));
  h += smooth(clamp((Math.abs(x) - 20) / 26, 0, 1)) * 4 * (0.4 + valueNoise2(x * 0.05, z * 0.05, 4));
  const d = Math.hypot(x * 0.8, z * 0.95);
  h *= smooth(clamp((d - 8) / 11, 0, 1)) * 0.92 + 0.08;
  return h;
}
function stgValley(x, z) {
  let h = -40 + (fbm2(x * 0.011 + 5, z * 0.011 + 9, 21, 4) - 0.5) * 16;
  h += 15 * Math.exp(-((x - 28) ** 2 + (z - 165) ** 2) / 900);          // Burghügel
  h += 8 * Math.exp(-((x + 34) ** 2 + (z - 96) ** 2) / 420);            // Mühlenhügel
  const m = z - 260; if (m > 0) h += m * 0.2 + Math.max(0, fbm2(x * 0.014, z * 0.014, 33, 4) - 0.32) * m * 0.75; // Gebirge
  const sx = Math.abs(x) - 230; if (sx > 0) h += sx * 0.45 * (0.6 + valueNoise2(x * 0.02, z * 0.02, 8));
  const rd = stgRiverDist(x, z);
  if (rd < 22) h = lerp(Math.min(h, -44.2), h, smooth(clamp((rd - 4) / 18, 0, 1)));
  return h;
}
function stgH(x, z) {
  const e = stgEdgeZ(x), t = (z - e) / 10;
  if (t <= 0) return stgPlateau(x, z);
  const v = stgValley(x, z);
  if (t >= 1) return v;
  const top = stgPlateau(x, e), f = 1 - Math.pow(1 - t, 2.6);
  return lerp(top, v, f) + Math.sin(t * Math.PI) * (valueNoise2(x * 0.35, z * 0.35 + top, 3) - 0.5) * 3.2;
}

// ---------- Geländefarben ----------
const STG_COL = {
  grass: [hexRGB('#5c8a32'), hexRGB('#7ea644'), hexRGB('#98b04e'), hexRGB('#6b9a3c')], dry: hexRGB('#b0a456'), dirt: hexRGB('#8b6c4a'), dirt2: hexRGB('#6e5038'),
  rock: [hexRGB('#857a6e'), hexRGB('#6f665d'), hexRGB('#9a8b78'), hexRGB('#7a7066')], snow: hexRGB('#eef0f6'), vgrass: hexRGB('#6f9a45'), vgrass2: hexRGB('#88a850'),
  mtn: hexRGB('#6e6a78'), forest: hexRGB('#3f6a3a'), sand: hexRGB('#c4ae7c'),
};
// Wege im Lager (Polylinien in XZ)
const STG_PATHS = [[[0, 0], [-4, -4], [-7.5, -6.5], [-11, -7]], [[0, 0], [5, -3], [9, -5.5], [12.5, -6]], [[0, 0], [0.5, 5], [-0.5, 8.4]], [[0, 0], [-2.5, -6], [-3, -12], [-5, -20]]];
function stgPathDist(x, z) {
  let best = 1e9;
  for (const P of STG_PATHS) for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z));
  }
  return best;
}
function stgGroundCol(x, y, z, ny, out) {
  const n1 = fbm2(x * 0.08, z * 0.08, 41, 3), n2 = valueNoise2(x * 0.5, z * 0.5, 43);
  let c;
  if (y < -24 || z > stgEdgeZ(x) + 10) {
    // Tal: Wiesen, Flussufer, Gebirge mit Schnee
    const g = fbm2(x * 0.02, z * 0.02, 51, 3);
    c = mixRGB(STG_COL.vgrass, STG_COL.vgrass2, g);
    const rd = stgRiverDist(x, z); if (rd < 9) c = mixRGB(STG_COL.sand, c, smooth(clamp((rd - 3) / 6, 0, 1)));
    if (y > -5) c = mixRGB(c, STG_COL.mtn, smooth(clamp((y + 5) / 18, 0, 1)));
    if (ny < 0.75) c = mixRGB(c, STG_COL.mtn, smooth(clamp((0.75 - ny) * 3, 0, 1)) * 0.8);
    if (y > 32 + n1 * 12) c = mixRGB(c, STG_COL.snow, smooth(clamp((y - 32 - n1 * 12) / 10, 0, 1)) * (ny > 0.45 ? 1 : 0.4));
  } else {
    const gi = n1 * 3.0, i0 = Math.floor(gi) % 4, i1 = (i0 + 1) % 4;
    c = mixRGB(STG_COL.grass[i0], STG_COL.grass[i1], gi - Math.floor(gi));
    c = mixRGB(c, STG_COL.dry, smooth(clamp((valueNoise2(x * 0.11, z * 0.11, 47) - 0.62) * 4, 0, 1)) * 0.7);
    // Lagerplatz und Wege: festgetretene Erde
    const d = Math.hypot(x, z * 1.1), camp = 1 - smooth(clamp((d - 5.6 - n2 * 1.2) / 1.6, 0, 1));
    const pd = stgPathDist(x, z), path = 1 - smooth(clamp((pd - 0.55 - n2 * 0.5) / 0.6, 0, 1));
    const dirt = Math.max(camp, path * 0.95);
    if (dirt > 0) c = mixRGB(c, mixRGB(STG_COL.dirt, STG_COL.dirt2, n2), dirt);
  }
  // Fels an steilen Stellen, Schichtbänder
  if (ny < 0.66 && y > -46) {
    const band = Math.floor((y + n2 * 1.5) / 2.3), rc = STG_COL.rock[((band % 4) + 4) % 4];
    const k = smooth(clamp((0.66 - ny) * 5, 0, 1));
    c = mixRGB(c, mixRGB(rc, STG_COL.rock[2], n2 * 0.5), k);
  }
  const j = 0.94 + n2 * 0.12;
  out[0] = c[0] * j; out[1] = c[1] * j; out[2] = c[2] * j;
  return out;
}
// Gitter: dicht im Lager, nach außen gröber
function stgAxis(d0, d1, step, out0, out1, g) {
  const a = [], left = [];
  let v = d0, s = step * 1.5;
  while (v > out0) { v = Math.max(out0, v - s); s *= g; left.push(v); }
  left.reverse(); for (const x of left) a.push(x);
  for (let i = 0; d0 + i * step <= d1 + 1e-6; i++) a.push(d0 + i * step);
  v = a[a.length - 1]; s = step * 1.5;
  while (v < out1) { v = Math.min(out1, v + s); s *= g; a.push(v); }
  return a;
}
function stgBuildTerrain(m) {
  const xs = stgAxis(-46, 46, 1.0, -380, 380, 1.17), zs = stgAxis(-44, 22, 1.0, -170, 560, 1.12);
  const NX = xs.length, NZ = zs.length, H = new Float32Array(NX * NZ), Nn = new Float32Array(NX * NZ * 3), C = new Float32Array(NX * NZ * 3);
  const col = [0, 0, 0];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = stgH(xs[i], zs[j]);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = xs[i], z = zs[j], e = Math.max(0.25, Math.min(xs[Math.min(NX - 1, i + 1)] - x, x - xs[Math.max(0, i - 1)]) || 0.5) * 0.5;
    const hx = (stgH(x + e, z) - stgH(x - e, z)) / (2 * e), hz = (stgH(x, z + e) - stgH(x, z - e)) / (2 * e);
    const l = Math.hypot(hx, 1, hz), k = (j * NX + i) * 3;
    Nn[k] = -hx / l; Nn[k + 1] = 1 / l; Nn[k + 2] = -hz / l;
    stgGroundCol(x, H[j * NX + i], z, Nn[k + 1], col); C[k] = col[0]; C[k + 1] = col[1]; C[k + 2] = col[2];
  }
  const vert = (i, j) => {
    const k = j * NX + i, x = xs[i], z = zs[j], y = H[k], steep = Nn[k * 3 + 1] < 0.7;
    m.v(x, y, z, Nn[k * 3], Nn[k * 3 + 1], Nn[k * 3 + 2], steep ? (x + z) * 0.35 : x * 0.35, steep ? y * 0.35 : z * 0.35, 1, [C[k * 3], C[k * 3 + 1], C[k * 3 + 2]], 0);
  };
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const x = xs[i], z = zs[j], near = Math.abs(x) < 60 && z > -60 && z < 40;
    const ny = (Nn[(j * NX + i) * 3 + 1] + Nn[((j + 1) * NX + i + 1) * 3 + 1]) * 0.5;
    m.mat(near ? (ny < 0.7 ? 'stone' : stgPathDist(x, z) < 0.9 || Math.hypot(x, z) < 6 ? 'dirt' : 'moss') : -1);
    // Diagonale wechseln -> weniger Streifen
    if ((i + j) % 2) { vert(i, j); vert(i, j + 1); vert(i + 1, j + 1); vert(i, j); vert(i + 1, j + 1); vert(i + 1, j); }
    else { vert(i, j); vert(i, j + 1); vert(i + 1, j); vert(i + 1, j); vert(i, j + 1); vert(i + 1, j + 1); }
  }
  m.mat(-1);
}

// ---------- zusätzliche Modelle ----------
regMesh('ttl_grass', (m) => {
  const r = RNG(3);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, d = r() * 0.16;
    m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).ry(r() * TAU);
    m.color(stgHex([0.36 + r() * 0.12, 0.55 + r() * 0.14, 0.2 + r() * 0.08])).mat(-1); m.blade(0.07, 0.28 + r() * 0.22, 0.05 + r() * 0.1);
    m.restore();
  }
});
regMesh('ttl_grass_dry', (m) => {
  const r = RNG(8);
  for (let i = 0; i < 8; i++) { const a = r() * TAU, d = r() * 0.18; m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).ry(r() * TAU); m.color(stgHex([0.62 + r() * 0.1, 0.58 + r() * 0.1, 0.3])).mat(-1); m.blade(0.06, 0.3 + r() * 0.25, 0.12); m.restore(); }
  m.color('#e8e0c0', 0.05); for (let i = 0; i < 3; i++) { m.save().t(r.range(-0.1, 0.1), 0.42 + r() * 0.1, r.range(-0.1, 0.1)); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore(); }
});
regMesh('ttl_fern', (m) => {
  const r = RNG(4); m.mat('leaf');
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r() * 0.4; m.save().ry(a).rx(-0.75 - r() * 0.3); m.color(stgHex([0.27 + r() * 0.06, 0.5 + r() * 0.1, 0.22])); m.card(0.2, 0.62, { bend: 0.16, windTop: 0.9 }); m.restore(); }
});
regMesh('ttl_anvil', (m) => {
  m.color('#5e432d').mat('bark'); m.cyl(0.26, 0.22, 0.42, 9, { noise: 0.1, seed: 2 });
  m.color('#4a4c52').mat('metal');
  m.save().t(0, 0.42, 0); m.box(0.2, 0.14, 0.16, { bevel: 0.02 }); m.restore();
  m.save().t(0, 0.56, 0); m.box(0.46, 0.12, 0.2, { bevel: 0.025 }); m.restore();
  m.save().t(0.28, 0.6, 0).rz(-Math.PI / 2); m.cone(0.07, 0.2, 6); m.restore();
  m.color('#9aa0a8'); m.save().t(0, 0.621, 0); m.box(0.4, 0.01, 0.16); m.restore();
});
regMesh('ttl_quiver', (m) => {
  m.color('#6a4026').mat('leather'); m.cyl(0.08, 0.1, 0.62, 9); m.color('#c49a4a').mat('gold'); for (const y of [0.08, 0.55]) { m.save().t(0, y, 0); m.torus(0.095, 0.012, 9, 3); m.restore(); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.save().t(Math.cos(a) * 0.04, 0.6, Math.sin(a) * 0.04).rz(Math.cos(a) * 0.08); m.color('#8a6a46').mat('wood'); m.cyl(0.008, 0.008, 0.18, 4, { caps: false }); m.t(0, 0.18, 0); m.color(i % 2 ? '#e8e0d0' : '#c43a2e').mat('feather'); m.card(0.05, 0.1); m.ry(Math.PI / 2); m.card(0.05, 0.1); m.restore(); }
});
regMesh('ttl_hat', (m) => {
  // Breitkrempiger Wanderhut mit Band und Feder
  m.color('#5a4232').mat('fabric');
  m.lathe([[0.0, 0], [0.46, -0.01], [0.5, 0.02], [0.44, 0.04], [0.3, 0.05], [0.27, 0.2], [0.22, 0.32], [0.0, 0.3]], 14);
  m.color('#3a2a20').mat('leather'); m.save().t(0, 0.08, 0); m.cyl(0.29, 0.28, 0.07, 14, { caps: false }); m.restore();
  m.color('#c8443a').mat('feather').wind(0.4); m.save().t(0.24, 0.12, -0.08).rz(-0.6).rx(-0.3); m.card(0.06, 0.34, { bend: 0.06 }); m.restore(); m.wind(0);
});
regMesh('ttl_pipe', (m) => {
  m.color('#5a3a22').mat('wood'); m.tube([[0, 0, 0], [0, -0.02, 0.12], [0, -0.06, 0.2]], 0.012, 5); m.save().t(0, -0.08, 0.2); m.cyl(0.03, 0.035, 0.07, 7); m.restore();
  m.color('#ff7a2a', 1.4).mat(-1); m.save().t(0, -0.012, 0.2); m.disc(0.024, 7); m.restore(); m.emissive(0);
});
regMesh('ttl_runebook', (m) => {
  m.color('#3a2a5a').mat('leather'); m.save().t(-0.13, 0, 0).rz(0.18); m.box(0.25, 0.03, 0.32, { bevel: 0.01 }); m.restore(); m.save().t(0.13, 0, 0).rz(-0.18); m.box(0.25, 0.03, 0.32, { bevel: 0.01 }); m.restore();
  m.color('#f2e8cc').mat('paper'); m.save().t(-0.12, 0.025, 0).rz(0.16); m.box(0.22, 0.025, 0.29); m.restore(); m.save().t(0.12, 0.025, 0).rz(-0.16); m.box(0.22, 0.025, 0.29); m.restore();
  m.color('#9ad8ff', 1.6).mat(-1); for (const [x, z] of [[-0.12, -0.06], [-0.1, 0.05], [0.11, -0.04], [0.13, 0.07]]) { m.save().t(x, 0.042, z); m.box(0.08, 0.004, 0.012); m.restore(); }
  m.emissive(0); m.color('#e8b84a').mat('gold'); m.save().t(0, -0.02, 0); m.box(0.03, 0.035, 0.33); m.restore();
});
regMesh('ttl_herbbasket', (m) => {
  m.color('#a88350').mat('wicker'); m.lathe([[0.0, 0], [0.2, 0], [0.26, 0.08], [0.28, 0.2], [0.27, 0.22], [0.0, 0.22]], 12);
  m.color('#7a5a36').mat('wood'); m.save().t(0, 0.22, 0).rx(Math.PI / 2); m.torus(0.25, 0.02, 12, 4); m.restore();
  m.tube([[-0.24, 0.22, 0], [-0.18, 0.46, 0], [0, 0.54, 0], [0.18, 0.46, 0], [0.24, 0.22, 0]], 0.018, 5);
  const r = RNG(6); m.mat('leaf').wind(0.3);
  for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r() * 0.16; m.save().t(Math.cos(a) * d, 0.2, Math.sin(a) * d).ry(r() * 3).rx(-0.3 + r() * 0.6); m.color(r.pick(['#5f9a3a', '#7ab048', '#4a8a5a', '#9a6ac8'])); m.card(0.12, 0.22, { bend: 0.05 }); m.ry(1.57); m.card(0.12, 0.22, { bend: 0.05 }); m.restore(); }
  m.wind(0); m.color('#e8d24a', 0.2); for (let i = 0; i < 4; i++) { m.save().t(r.range(-0.12, 0.12), 0.36 + r() * 0.06, r.range(-0.12, 0.12)); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore(); } m.emissive(0);
});
regMesh('ttl_cushion', (m) => {
  m.color('#7a3a6a').mat('fabric'); m.save().t(0, 0.09, 0).s(1, 0.42, 1); m.sphere(0.36, { seg: 12, rings: 6 }); m.restore();
  m.color('#e8b84a').mat('gold'); for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) { m.save().t(x, 0.08, z); m.sphere(0.04, { seg: 5, rings: 3 }); m.restore(); }
  m.color('#5a2a4e').mat('fabric'); m.save().t(0, 0.002, 0); m.disc(0.55, 14); m.restore();
});
regMesh('ttl_paperlantern', (m) => {
  m.color('#5a3a22').mat('wood'); m.cyl(0.025, 0.02, 1.25, 5); m.save().t(0, 1.22, 0).rz(-1.2); m.cyl(0.018, 0.015, 0.36, 4); m.restore();
  m.save().t(0.32, 1.12, 0);
  m.color('#ffb860', 1.5).mat('paper'); m.lathe([[0.0, -0.22], [0.1, -0.2], [0.15, -0.1], [0.16, 0], [0.15, 0.1], [0.1, 0.18], [0.0, 0.2]], 10);
  m.emissive(0); m.color('#3a2a1e').mat('wood'); for (const y of [-0.2, 0.18]) { m.save().t(0, y, 0); m.cyl(0.1, 0.1, 0.03, 10); m.restore(); }
  m.color('#c8302a').mat('cloth'); m.save().t(0, -0.36, 0); m.cyl(0.01, 0.03, 0.14, 5); m.restore();
  m.restore();
});
regMesh('ttl_mat', (m) => {
  m.color('#b89a62').mat('wicker'); m.save().t(0, 0.012, 0); m.box(1.0, 0.025, 0.7, { bevel: 0.01 }); m.restore();
  m.color('#7a3a2e').mat('fabric'); for (const z of [-0.3, 0.3]) { m.save().t(0, 0.027, z); m.box(1.0, 0.006, 0.05); m.restore(); }
});
regMesh('ttl_tripod', (m) => {
  m.color('#4e3a28').mat('wood');
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.3; m.tube([[Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95], [0, 1.65, 0]], 0.035, 5); }
  m.color('#2e2a28').mat('metal'); m.tube([[0, 1.62, 0], [0, 1.1, 0]], 0.008, 4, { caps: false });
  m.save().t(0, 0.78, 0); m.add(buildMesh('ttl_kettle')); m.restore();
});
regMesh('ttl_pack', (m) => {
  m.color('#7a5a3a').mat('leather'); m.save().t(0, 0.3, 0); m.box(0.5, 0.6, 0.3, { bevel: 0.08 }); m.restore();
  m.color('#6a4a2e'); m.save().t(0, 0.42, 0.16); m.box(0.4, 0.3, 0.06, { bevel: 0.03 }); m.restore();
  m.save().t(-0.3, 0.68, 0).rz(-Math.PI / 2); m.color('#3a5a7a').mat('fabric'); m.cyl(0.11, 0.11, 0.6, 9); m.restore();
  m.color('#c49a4a').mat('gold'); m.save().t(0, 0.42, 0.2); m.box(0.06, 0.06, 0.02); m.restore();
  m.color('#5a4030').mat('leather'); for (const x of [-0.16, 0.16]) { m.save().t(x, 0.3, -0.16); m.box(0.05, 0.56, 0.02); m.restore(); }
  m.color('#3a3a3e').mat('metal'); m.save().t(0.27, 0.25, 0).rz(0.2); m.cyl(0.05, 0.05, 0.14, 8); m.restore();
});
regMesh('ttl_seatrock', (m) => { m.color('#8a8074').mat('stone'); m.save().s(1, 0.75, 1); m.rock(0.42, { seed: 21, sy: 0.9, noise: 0.35, seg: 9, rings: 6 }); m.restore(); m.jitter(0.06, 3); stgTopTint(m, 0, '#6f8a3e', 0.8, 0.5); });
regMesh('ttl_mug', (m) => { m.color('#8a6038').mat('plank'); m.cyl(0.05, 0.055, 0.12, 8); m.color('#3a3532').mat('metal'); m.save().t(0, 0.06, 0); m.torus(0.056, 0.008, 8, 3); m.restore(); m.color('#5a3a22').mat('wood'); m.tube([[0.05, 0.09, 0], [0.09, 0.06, 0], [0.05, 0.025, 0]], 0.01, 4); });
regMesh('ttl_spear', (m) => {
  m.color('#7a5636').mat('wood'); m.cyl(0.025, 0.022, 2.3, 6);
  m.color('#c9d2dc').mat('metal'); m.save().t(0, 2.3, 0); m.lathe([[0.02, 0], [0.06, 0.08], [0.045, 0.24], [0, 0.36]], 4); m.restore();
  m.color('#b03a2e').mat('cloth').wind(0.6); m.save().t(0, 2.2, 0); m.card(0.12, 0.25); m.restore(); m.wind(0);
});
regMesh('ttl_kiteshield', (m) => {
  m.color('#3a5a9a').mat('plate'); m.extrude([[0, -0.55], [0.32, -0.1], [0.34, 0.32], [0, 0.42], [-0.34, 0.32], [-0.32, -0.1]], 0.05);
  m.color('#e3c45a').mat('gold'); m.save().t(0, 0, 0.03); m.extrude([[0, -0.4], [0.05, 0], [0, 0.3], [-0.05, 0]], 0.02); m.restore();
  m.save().t(0, 0.08, 0.03); m.extrude([[-0.22, -0.03], [0.22, -0.03], [0.22, 0.03], [-0.22, 0.03]], 0.02); m.restore();
});
// Wimpelkette: Seil mit Durchhang, dreieckige Fähnchen (Wind)
regMesh('ttl_bunting', (m) => {
  const L = 6, N = 11, sag = 0.55, P = (u) => [u * L - L / 2, -Math.sin(u * Math.PI) * sag, 0];
  m.color('#b9a27a').mat('rope'); const pts = []; for (let i = 0; i <= 12; i++) pts.push(P(i / 12)); m.tube(pts, 0.012, 4, { caps: false });
  const cols = ['#c8352e', '#e8bd52', '#2f6fae', '#3f8a4a', '#e8e0d0'];
  m.mat('cloth');
  for (let i = 0; i < N; i++) { const u = (i + 0.7) / (N + 0.4), p = P(u), q = P(u + 0.05); m.color(cols[i % cols.length]); const a = [p[0], p[1], 0], b = [q[0], q[1], 0], c = [(p[0] + q[0]) / 2, p[1] - 0.32, 0.02]; m.v(a[0], a[1], a[2], 0, 0, 1, 0, 0, 1, null, 0.15); m.v(b[0], b[1], b[2], 0, 0, 1, 1, 0, 1, null, 0.15); m.v(c[0], c[1], c[2], 0, 0, 1, 0.5, 1, 1, null, 1); }
});
regMesh('ttl_firewood', (m) => {
  const r = RNG(14);
  for (let i = 0; i < 6; i++) { const row = i < 3 ? 0 : 1, x = (i % 3 - 1) * 0.17 + row * 0.08; m.save().t(x, 0.08 + row * 0.15, 0).rx(Math.PI / 2).ry(r() * 3); m.color(stgHex([0.42 + r() * 0.1, 0.3 + r() * 0.06, 0.2])).mat('bark'); m.cyl(0.08, 0.075, 0.8, 7, { noise: 0.15, seed: i }); m.restore(); m.save().t(x, 0.08 + row * 0.15, 0.4).rx(Math.PI / 2); m.color('#c8a070').mat('wood'); m.disc(0.075, 7); m.restore(); }
  m.color('#9a8060').mat('rope'); m.save().t(0.04, 0.16, 0.0).rz(Math.PI / 2); m.torus(0.26, 0.015, 10, 3); m.restore();
});
regMesh('ttl_bucket', (m) => {
  m.color('#8a6440').mat('plank'); m.lathe([[0, 0], [0.18, 0], [0.22, 0.34], [0.2, 0.34], [0.16, 0.03], [0, 0.03]], 12);
  m.color('#3a3532').mat('metal'); for (const y of [0.06, 0.28]) { m.save().t(0, y, 0); m.torus(0.19 + y * 0.1, 0.012, 12, 3); m.restore(); }
  m.tube([[-0.21, 0.32, 0], [-0.12, 0.5, 0], [0.12, 0.5, 0], [0.21, 0.32, 0]], 0.01, 4, { caps: false });
  m.color('#5a8ab8', 0.15).mat(-1); m.save().t(0, 0.29, 0); m.disc(0.2, 12); m.restore(); m.emissive(0);
});
regMesh('ttl_rug', (m) => {
  m.color('#8a2e2a').mat('fabric'); m.save().t(0, 0.012, 0); m.box(1.6, 0.02, 1.0, { bevel: 0.01 }); m.restore();
  m.color('#e0b84a').mat('fabric'); for (const z of [-0.42, 0.42]) { m.save().t(0, 0.024, z); m.box(1.5, 0.006, 0.06); m.restore(); }
  m.color('#2e4a7a'); m.save().t(0, 0.025, 0).ry(Math.PI / 4); m.box(0.4, 0.006, 0.4); m.restore();
  m.color('#e0b84a'); for (let i = 0; i < 9; i++) for (const x of [-0.8, 0.8]) { m.save().t(x + Math.sign(x) * 0.05, 0.01, -0.45 + i * 0.11); m.box(0.1, 0.008, 0.02); m.restore(); }
  // Karte, Kompass und Dolch
  m.save().t(0.3, 0.028, 0.1).ry(0.3); m.color('#e7d6ad').mat('paper'); m.plane(0.5, 0.36); m.color('#6b9a52').mat(-1); m.save().t(-0.05, 0.002, 0); m.disc(0.08, 6); m.restore(); m.color('#b3352c'); m.save().t(0.1, 0.003, 0.06); m.disc(0.018, 5); m.restore(); m.restore();
  m.save().t(-0.35, 0.04, -0.15); m.color('#c9a24a').mat('gold'); m.cyl(0.06, 0.06, 0.025, 10); m.color('#f2ead0').mat(-1); m.save().t(0, 0.026, 0); m.disc(0.05, 10); m.restore(); m.color('#c43a2e'); m.save().t(0, 0.03, 0).ry(0.7); m.box(0.008, 0.004, 0.08); m.restore(); m.restore();
  m.save().t(-0.25, 0.035, 0.25).ry(-0.4); m.color('#c9d2dc').mat('metal'); m.box(0.03, 0.012, 0.26, { bevel: 0.004 }); m.color('#4a3022').mat('leather'); m.save().t(0, 0, -0.18); m.box(0.03, 0.025, 0.1); m.restore(); m.color('#d1a440').mat('gold'); m.save().t(0, 0, -0.13); m.box(0.1, 0.02, 0.02); m.restore(); m.restore();
});
regMesh('ttl_plantsword', (m) => {
  m.save().rz(0.08).rx(-0.06);
  m.color('#c9d2dc').mat('metal'); m.save().t(0, 0.35, 0); m.box(0.08, 0.9, 0.02, { bevel: 0.006 }); m.restore();
  m.color('#d1a440').mat('gold'); m.save().t(0, 0.82, 0); m.box(0.32, 0.045, 0.06, { bevel: 0.01 }); m.restore();
  m.color('#5a2e22').mat('leather'); m.save().t(0, 0.84, 0); m.cyl(0.024, 0.024, 0.18, 6); m.restore();
  m.color('#d1a440').mat('gold'); m.save().t(0, 1.04, 0); m.sphere(0.04, { seg: 7, rings: 4 }); m.restore();
  m.color('#b03a2e').mat('cloth').wind(0.7); m.save().t(0.02, 0.78, 0.02).rz(0.2); m.card(0.06, -0.4, { bend: 0.05 }); m.restore(); m.wind(0);
  m.restore();
  m.color('#6a5038').mat('dirt'); m.save().s(1, 0.4, 1); m.sphere(0.14, { seg: 7, rings: 3, hemi: true, noise: 0.4, seed: 3 }); m.restore();
});
regMesh('ttl_fallenlog', (m) => {
  m.save().t(-1.6, 0.3, 0).rz(-Math.PI / 2 + 0.03); m.color('#5e4330').mat('bark'); m.cyl(0.32, 0.26, 3.3, 11, { caps: false, noise: 0.18, seed: 9, rings: 4 }); m.restore();
  m.save().t(-1.6, 0.3, 0).rz(Math.PI / 2); m.color('#b88a5a').mat('wood'); m.disc(0.3, 11); m.restore();
  m.save().t(1.7, 0.27, 0).rz(-Math.PI / 2); m.color('#a87a4a').mat('wood'); m.disc(0.25, 11); m.restore();
  m.color('#6b8f3a').mat('moss'); for (const [x, s] of [[-0.8, 0.28], [0.4, 0.22], [1.2, 0.18]]) { m.save().t(x, 0.52, 0.04).s(1.4, 0.45, 1); m.sphere(s, { seg: 7, rings: 4, noise: 0.4, seed: x * 10 }); m.restore(); }
  m.color('#5e4330').mat('bark'); m.tube([[0.5, 0.45, 0.1], [0.7, 0.9, 0.3], [0.8, 1.2, 0.35]], [0.08, 0.04, 0.015], 5);
  for (const [x, z] of [[-0.3, 0.33], [-0.1, 0.36], [0.9, 0.3]]) { m.save().t(x, 0.3, z).rx(1.2); m.color('#e8dcc0').mat(-1); m.cyl(0.02, 0.018, 0.06, 5, { caps: false }); m.t(0, 0.06, 0); m.color('#d8a03a'); m.sphere(0.05, { seg: 6, rings: 3, hemi: true }); m.restore(); }
  m.jitter(0.05, 4);
});
regMesh('ttl_leaves', (m) => {
  // herabgefallenes Laub (flache Karten am Boden)
  const r = RNG(41); m.mat('leaf');
  for (let i = 0; i < 22; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 1.4; m.save().t(Math.cos(a) * d, 0.015 + r() * 0.02, Math.sin(a) * d).ry(r() * TAU).rx(-Math.PI / 2 + r.range(-0.2, 0.2)); m.color(r.pick(['#e8902c', '#f2b83a', '#c85a24', '#d8a03a', '#a8502a'])); m.card(0.12, 0.16, { bend: 0.02, windTop: 0 }); m.restore(); }
});
regMesh('ttl_twigs', (m) => {
  const r = RNG(43); m.color('#5e4330').mat('bark');
  for (let i = 0; i < 5; i++) { const a = r() * TAU, x = r.range(-0.5, 0.5), z = r.range(-0.5, 0.5), l = r.range(0.25, 0.55); m.tube([[x, 0.03, z], [x + Math.cos(a) * l * 0.5, 0.05, z + Math.sin(a) * l * 0.5], [x + Math.cos(a + 0.4) * l, 0.03, z + Math.sin(a + 0.4) * l]], 0.018, 4); }
  for (let i = 0; i < 4; i++) { m.save().t(r.range(-0.5, 0.5), 0, r.range(-0.5, 0.5)).ry(r() * 3); m.color(stgHex([0.5 + r() * 0.1, 0.48, 0.44])).mat('stone'); m.rock(r.range(0.05, 0.1), { seed: i + 9, sy: 0.6, seg: 6, rings: 4 }); m.restore(); }
});
regMesh('ttl_mushrooms', (m) => {
  const r = RNG(45);
  for (let i = 0; i < 5; i++) { const x = r.range(-0.2, 0.2), z = r.range(-0.2, 0.2), h = r.range(0.06, 0.16), s = r.range(0.05, 0.1); m.save().t(x, 0, z).rz(r.range(-0.2, 0.2)); m.color('#efe4c8').mat(-1); m.cyl(s * 0.3, s * 0.25, h, 6, { caps: false }); m.t(0, h, 0); m.color(i % 2 ? '#d8452e' : '#c88a3a'); m.sphere(s, { seg: 8, rings: 4, hemi: true, sy: 0.7 }); m.color('#fff6e0', 0.05); for (let k = 0; k < 3; k++) { m.save().t(r.range(-s * 0.5, s * 0.5), s * 0.55, r.range(-s * 0.5, s * 0.5)); m.sphere(s * 0.14, { seg: 4, rings: 2 }); m.restore(); } m.emissive(0); m.restore(); }
});
regMesh('ttl_stepstone', (m) => {
  const r = RNG(47); m.color(stgHex([0.56, 0.53, 0.5])).mat('stone');
  m.save().s(1, 0.28, 0.8); m.sphere(0.32, { seg: 9, rings: 4, hemi: true, noise: 0.25, seed: 5, flat: true }); m.restore();
  m.color('#6f8a3e').mat('moss'); m.save().t(0.18, 0.05, 0.1).s(1, 0.3, 1); m.sphere(0.08, { seg: 5, rings: 3, noise: 0.3, seed: 2 }); m.restore();
  m.jitter(0.06, 3);
});
regMesh('ttl_ash', (m) => {
  // Ascheschicht und verkohlte Reste um die Feuerstelle (flach, unregelmäßig)
  const r = RNG(49), N = 20;
  for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU, r0 = 1.55 + Math.sin(i * 1.7) * 0.18, r1 = 1.55 + Math.sin((i + 1) * 1.7) * 0.18; m.color(stgHex([0.25 + r() * 0.05, 0.22, 0.2])).mat('dirt'); m.triFlat([0, 0.012, 0], [Math.cos(a1) * r1, 0.008, Math.sin(a1) * r1], [Math.cos(a0) * r0, 0.008, Math.sin(a0) * r0]); }
  m.color('#1c1714').mat(-1); for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r.range(0.9, 1.4); m.save().t(Math.cos(a) * d, 0.03, Math.sin(a) * d).ry(r() * 3); m.box(r.range(0.08, 0.2), 0.04, 0.05, { bevel: 0.01 }); m.restore(); }
});
// Lagerhund, eingerollt am Feuer (atmet, wird dynamisch gezeichnet)
regMesh('ttl_dog', (m) => {
  m.color('#a8743a').mat('fur');
  m.save().t(0, 0.17, 0).s(1.35, 0.6, 0.95); m.sphere(0.28, { seg: 12, rings: 8 }); m.restore();
  m.color('#e8d8c0'); m.save().t(0.12, 0.13, 0.14).s(1.2, 0.6, 0.6); m.sphere(0.16, { seg: 10, rings: 6 }); m.restore();
  // Kopf auf den Pfoten
  m.color('#a8743a'); m.save().t(0.34, 0.14, 0.12); m.sphere(0.13, { seg: 10, rings: 7 }); m.restore();
  m.color('#e8d8c0'); m.save().t(0.45, 0.1, 0.16).rz(-0.2).s(1.3, 0.75, 0.85); m.sphere(0.07, { seg: 8, rings: 5 }); m.restore();
  m.color('#1a1210').mat(-1); m.save().t(0.53, 0.115, 0.17); m.sphere(0.022, { seg: 6, rings: 4 }); m.restore();
  for (const z of [0.07, 0.19]) { m.save().t(0.42, 0.18, z); m.box(0.045, 0.008, 0.02); m.restore(); }
  m.color('#6a4422').mat('fur'); for (const z of [0.03, 0.22]) { m.save().t(0.3, 0.24, z).rx(z < 0.1 ? -0.5 : 0.5).rz(0.5); m.extrude([[-0.05, 0], [0.05, 0], [0, 0.11]], 0.025); m.restore(); }
  // Vorderpfoten
  m.color('#e8d8c0'); for (const z of [0.08, 0.2]) { m.save().t(0.5, 0.04, z).s(1.6, 0.7, 1); m.sphere(0.045, { seg: 7, rings: 4 }); m.restore(); }
  // Schwanz um den Körper gelegt
  m.color('#a8743a'); m.tube([[-0.34, 0.12, 0], [-0.32, 0.08, 0.22], [-0.1, 0.06, 0.3], [0.15, 0.05, 0.28]], (t) => lerp(0.06, 0.035, t), 7);
  m.color('#f2ead8'); m.save().t(0.17, 0.05, 0.28); m.sphere(0.04, { seg: 7, rings: 4 }); m.restore();
  m.jitter(0.04, 5);
});
// Steinbrücke (Bogen) für den Fluss im Tal
regMesh('ttl_bridge', (m) => {
  const N = 10, L = 14, W = 3.2, H = 2.2;
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N, x0 = (u0 - 0.5) * L, x1 = (u1 - 0.5) * L, y0 = Math.sin(u0 * Math.PI) * H, y1 = Math.sin(u1 * Math.PI) * H;
    m.color(i % 2 ? '#9a9084' : '#8a8276').mat('cobble');
    m.quadFlat([x0, y0 + 0.5, -W / 2], [x0, y0 + 0.5, W / 2], [x1, y1 + 0.5, W / 2], [x1, y1 + 0.5, -W / 2]);
    m.mat('stone').color('#7a7268');
    for (const z of [-W / 2, W / 2]) { m.quadFlat([x0, y0 + 0.5, z], [x1, y1 + 0.5, z], [x1, y1 - 0.9, z], [x0, y0 - 0.9, z]); m.quadFlat([x0, y0 + 0.5, z], [x0, y0 + 1.1, z], [x1, y1 + 1.1, z], [x1, y1 + 0.5, z]); }
  }
  m.color('#6a6258').mat('stone'); for (const x of [-L / 2 - 0.4, L / 2 + 0.4]) { m.save().t(x, -1.5, 0); m.box(1.6, 3, W + 0.4, { bevel: 0.1 }); m.restore(); }
});
// Kleines Fachwerkhaus (Ferne) und Bauernhof
for (let k = 0; k < 3; k++) {
  regMesh('ttl_house' + k, (m) => {
    const w = [3.6, 4.4, 3.0][k], d = [3.0, 3.4, 2.6][k], h = [2.6, 3.2, 2.3][k];
    m.color(['#e6d6b8', '#d8c8a8', '#c8b898'][k]).mat('plank'); m.save().t(0, h / 2, 0); m.box(w, h, d, { bevel: 0.03 }); m.restore();
    m.color('#5e3e2a').mat('wood'); for (const x of [-w / 2, 0, w / 2]) { m.save().t(x, h / 2, d / 2 + 0.01); m.box(0.14, h, 0.06); m.restore(); } m.save().t(0, h * 0.55, d / 2 + 0.02); m.box(w, 0.12, 0.06); m.restore();
    m.color(['#9a3a2a', '#4a5a7a', '#7a4a2a'][k]).mat('shingle'); m.save().t(0, h - 0.05, 0).ry(Math.PI / 2); m.wedge(d + 0.7, 1.9, w + 0.5); m.restore();
    m.color('#7a6a5a').mat('stone'); m.save().t(w * 0.28, h + 0.6, -d * 0.15); m.box(0.4, 1.6, 0.4); m.restore();
    m.color('#ffc860', 2.2).mat(-1); m.save().t(-w * 0.25, h * 0.35, d / 2 + 0.04); m.box(0.5, 0.55, 0.05); m.restore(); m.save().t(w * 0.25, h * 0.72, d / 2 + 0.04); m.box(0.4, 0.4, 0.05); m.restore(); m.emissive(0);
  });
}
// Ferne Wolken (von unten angeleuchtet)
for (let k = 0; k < 3; k++) {
  regMesh('ttl_cloud' + k, (m) => {
    const r = RNG(200 + k), n = 9 + k * 3, W = 18 + k * 6;
    for (let i = 0; i < n; i++) {
      const u = r.range(-1, 1), x = u * W, z = r.range(-6, 6), s = r.range(4, 8) * (1.1 - Math.abs(u) * 0.6), y = r.range(-0.5, 2.5) * (1 - Math.abs(u) * 0.5);
      m.save().t(x, y, z).s(1.25, 0.5, 0.9); m.color('#fff0e6', 0.55).mat(-1); m.sphere(s, { seg: 9, rings: 6, noise: 0.22, seed: i + k * 9 }); m.restore();
    }
    // unten warm, oben kühl
    for (let i = 0; i < m.count; i++) { const y = m.P[i * 3 + 1], t = clamp((y + 2) / 9, 0, 1); m.C[i * 4] *= lerp(1.0, 0.62, t); m.C[i * 4 + 1] *= lerp(0.55, 0.5, t); m.C[i * 4 + 2] *= lerp(0.42, 0.82, t); }
  });
}
// Schwebende Prisma-Splitter (ferne Himmelsinseln aus Kristall)
for (let k = 0; k < 3; k++) {
  regMesh('ttl_shard' + k, (m) => {
    const r = RNG(300 + k);
    m.color(['#9ad8ff', '#d0a0ff', '#8affd8'][k], 0.9).mat('crystal');
    m.save().rx(Math.PI); m.crystal(1.4, 7 + k * 2, { seg: 6 }); m.restore();
    for (let i = 0; i < 4; i++) { m.save().t(r.range(-1.2, 1.2), r.range(-1, 1), r.range(-1.2, 1.2)).rz(r.range(-0.8, 0.8)).rx(r.range(-0.6, 0.6)); m.crystal(0.6, 2.6 + r() * 2, { seg: 5 }); m.restore(); }
    m.color('#6a6070', 0).mat('stone'); m.save().t(0, 0.4, 0).s(1, 0.5, 1); m.rock(2.0, { seed: 9 + k, noise: 0.5 }); m.restore();
  });
}
// Wasser (Fluss als Band)
function stgBuildRiver(m) {
  m.color('#86b8e0', 0.38).mat(-1);
  const pts = []; for (let i = 0; i < STG_RIVER.length - 1; i++) for (let s = 0; s < 6; s++) { const a = STG_RIVER[i], b = STG_RIVER[i + 1], t = s / 6; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
  pts.push(STG_RIVER[STG_RIVER.length - 1]);
  const Y = -42.6;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, w = 3.2 + Math.sin(i * 0.7) * 0.8;
    const pp = pts[i + 2] || q, dx2 = pp[0] - q[0], dz2 = pp[1] - q[1], l2 = Math.hypot(dx2, dz2) || 1, nx2 = -dz2 / l2, nz2 = dx2 / l2;
    const A = [p[0] + nx * w, Y, p[1] + nz * w], B = [p[0] - nx * w, Y, p[1] - nz * w], C = [q[0] - nx2 * w, Y, q[1] - nz2 * w], D = [q[0] + nx2 * w, Y, q[1] + nz2 * w];
    m.quadFlat(A, B, C, D);
  }
}
// Felder (Flicken mit Furchen) im Tal
function stgBuildFields(m) {
  const r = RNG(77), cols = ['#d8b85a', '#c9a848', '#7aa64a', '#5f8f3e', '#8a6a48', '#a88a58', '#9ab85a', '#b8a0d0'];
  let n = 0;
  for (let tries = 0; tries < 900 && n < 70; tries++) {
    const cx = r.range(-170, 190), cz = r.range(40, 235);
    if (Math.hypot(cx - 28, cz - 165) < 34 || Math.hypot(cx + 34, cz - 96) < 14 || stgRiverDist(cx, cz) < 14) continue;
    const ang = 0.35 + r.range(-0.25, 0.25), w = r.range(14, 26), d = r.range(10, 18), ca = Math.cos(ang), sa = Math.sin(ang);
    let ok = true, hmin = 1e9, hmax = -1e9;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const x = cx + (u * w * ca - v * d * sa) / 2, z = cz + (u * w * sa + v * d * ca) / 2, h = stgH(x, z); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); if (z < stgEdgeZ(x) + 14) ok = false; }
    if (!ok || hmax - hmin > 6 || hmax > -22) continue;
    n++;
    const base = hexRGB(r.pick(cols)), dark = [base[0] * 0.8, base[1] * 0.8, base[2] * 0.8], NS = 6, NU = 4;
    for (let s = 0; s < NS; s++) for (let q = 0; q < NU; q++) {
      const pt = (a, b) => { const u = (a / NU - 0.5) * w, v = (b / NS - 0.5) * d, x = cx + u * ca - v * sa, z = cz + u * sa + v * ca; return [x, stgH(x, z) + 0.35, z]; };
      m.color(s % 2 ? base : dark).mat(-1);
      m.quadFlat(pt(q, s), pt(q, s + 1), pt(q + 1, s + 1), pt(q + 1, s));
    }
    // Hecke am Rand
    if (r() < 0.6) { m.color('#3f6a34').mat(-1); for (let q = 0; q < NU; q++) { const a = (q / NU - 0.5) * w, b = ((q + 1) / NU - 0.5) * w, v = -d / 2; const p0 = [cx + a * ca - v * sa, 0, cz + a * sa + v * ca], p1 = [cx + b * ca - v * sa, 0, cz + b * sa + v * ca]; p0[1] = stgH(p0[0], p0[2]); p1[1] = stgH(p1[0], p1[2]); m.quadFlat([p0[0], p0[1], p0[2]], [p0[0], p0[1] + 1.2, p0[2]], [p1[0], p1[1] + 1.2, p1[2]], [p1[0], p1[1], p1[2]]); } }
  }
}

// ---------- Aufbau der Bühne ----------
// Liefert { statics:[MB...], dyn: { banners, lanterns, pennants, ... } }
const STG_SEATS = [];   // Sitzplätze der Helden (Bogen um das Feuer, zur Klippe hin)
(function () { const r = 4.4; for (let i = 0; i < 8; i++) { const th = (-98 + i * 28) * Math.PI / 180; STG_SEATS.push({ th, x: Math.sin(th) * r, z: Math.cos(th) * r }); } })();
function stgLayout() {
  const L = { banners: [], lanterns: [], pennants: [], lights: [], mills: [], shards: [], clouds: [], auroras: [], items: [], smokes: [], mists: [] };
  const R0 = RNG(1234);
  const near = new MB(), mid = new MB(), far = new MB(), terr = new MB(), grass = new MB();
  const bake = (mb, id, x, z, ry = 0, sc = 1, o = {}) => { const y = (o.y ?? stgH(x, z)) + (o.dy || 0); bakeInto(mb, id, x, y, z, ry, sc, o); return y; };
  stgBuildTerrain(terr);
  // Fluss, Felder
  stgBuildRiver(far); stgBuildFields(far);
  // Lagerfeuer-Stelle
  bake(near, 'ttl_ash', 0, 0, 0, 1);
  bake(near, 'ttl_firepit', 0, 0, 0.3, 1.1);
  // Trittsteine auf den Wegen
  for (const P of STG_PATHS) for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 0.9; d < l; d += 1.1 + R0() * 0.6) { const t = d / l, x = lerp(a[0], b[0], t) + R0.range(-0.25, 0.25), z = lerp(a[1], b[1], t) + R0.range(-0.25, 0.25); if (Math.hypot(x, z) < 6.2) continue; bake(near, 'ttl_stepstone', x, z, R0() * TAU, R0.range(0.8, 1.2), { dy: -0.02 }); } }
  bake(near, 'ttl_tripod', 0, 0, 0.5, 1.0);
  // Sitzplätze + persönliche Gegenstände (Reihenfolge = HEROES: liora brann kaito mira tamsin oskar nia fenn)
  const S = STG_SEATS, seatY = [];
  const place = (i, id, f, side, ry = 0, sc = 1, o) => { const s = S[i], ox = Math.sin(s.th), oz = Math.cos(s.th), rx = Math.cos(s.th), rz = -Math.sin(s.th); const x = s.x + ox * f + rx * side, z = s.z + oz * f + rz * side; return bake(near, id, x, z, s.th + ry, sc, o); };
  // Sitzhöhe je Platz (Oberkante)
  place(0, 'ttl_seatrock', 0.1, 0, 0, 1.0); seatY[0] = 0.5;      // Liora: Felsen
  place(0, 'ttl_quiver', 0.2, 0.7, 0.2, 1, { rx: 0.35 });
  place(1, 'ttl_stump', 0.1, 0, 0, 0.95); seatY[1] = 0.52;       // Brann: Stumpf, Amboss
  place(1, 'ttl_anvil', 0.15, -0.95, 0.4, 1);
  place(2, 'ttl_mat', 0.1, 0, 0, 1); seatY[2] = 0.03;            // Kaito: Matte, Papierlaterne
  place(2, 'ttl_paperlantern', 0.6, -0.75, Math.PI, 1);
  place(3, 'ttl_crate', 0.15, 0, 0.2, 0.72); seatY[3] = 0.5;     // Mira: Kiste, Kräuterkorb
  place(3, 'ttl_herbbasket', -0.1, 0.8, 0.5, 1);
  place(4, 'ttl_barrel', 0.12, 0, 0.3, 0.62); seatY[4] = 0.56;   // Tamsin: Fass, Speer, Schild
  place(4, 'ttl_spear', 0.55, 0.85, 0, 1, { rz: 0.12 });
  place(4, 'ttl_kiteshield', 0.1, -0.8, -0.5, 1, { dy: 0.45, rx: -0.3 });
  place(5, 'ttl_seatlog', 0.15, 0.25, Math.PI / 2, 0.55); seatY[5] = 0.5; // Oskar: Baumstamm, Gepäck
  place(5, 'ttl_pack', 0.45, -0.85, 0.3, 1);
  place(6, 'ttl_cushion', 0.05, 0, 0, 1); seatY[6] = 0.16;       // Nia: Kissen
  place(6, 'ttl_pebbles', 0.3, 0.8, 0, 0.6);
  place(7, 'ttl_seatlog', 0.15, -0.2, Math.PI / 2, 0.55); seatY[7] = 0.5;  // Fenn: Baumstamm, Köcher
  place(7, 'ttl_quiver', 0.25, -0.8, 0, 1, { rx: -0.3 });
  place(3, 'ttl_mug', -0.5, -0.4, 0, 1); place(1, 'ttl_mug', -0.45, 0.4, 0, 1); place(6, 'ttl_mug', -0.4, -0.5, 0, 1);
  L.seatY = seatY;
  // Zelte und Pavillon
  const tents = [[-10.4, -1.5, 1.35], [-8.8, -9.2, 0.75], [10.6, -8.6, -0.55], [-15.5, -5.5, 1.5]];
  for (const [x, z, ry] of tents) bake(near, 'ttl_tent', x, z, ry, 1.05);
  bake(near, 'ttl_pavilion', 11.2, -1.2, -1.75, 1.0);
  L.lights.push([11.2, 1.4, -1.2, 6, 1.6, 1.0, 0.5], [-10.4, 1.0, -1.5, 4, 1.4, 0.8, 0.4]);
  // Bannermasten an der Klippe und bei den Zelten
  const poles = [[-6.8, 7.4, 'r', 0.15], [7.2, 6.9, 'b', -0.2], [-12.6, 2.6, 'g', 0.8], [14.2, 1.6, 'r', -0.9], [-3.6, -16.5, 'b', 0.05]];
  for (const [x, z, c, ry] of poles) { const y = bake(near, 'ttl_bannerpole', x, z, ry, 1); L.banners.push({ x, y, z, ry, c, ph: R0() * 8 }); }
  // Wimpelketten zwischen den Masten
  const bunt = (a, b, h) => { const pa = poles[a], pb = poles[b], dx = pb[0] - pa[0], dz = pb[1] - pa[1], len = Math.hypot(dx, dz), x = (pa[0] + pb[0]) / 2, z = (pa[1] + pb[1]) / 2; bakeInto(near, 'ttl_bunting', x, stgH(pa[0], pa[1]) + h, z, -Math.atan2(dz, dx), [len / 6, 1, 1]); };
  bunt(0, 1, 5.2); bunt(2, 0, 4.6);
  // Wimpel auf Zelten
  L.pennants.push({ x: 11.2, y: stgH(11.2, -1.2) + 5.65 + 1.05, z: -1.2, ry: 0.3 });
  // Laternenpfähle an den Wegen
  for (const [x, z, ry] of [[-6.4, -3.2, 0.8], [7.6, -2.4, -0.9], [1.6, 7.6, Math.PI], [-3.2, -11, 0.2], [-7.4, 6.8, 2.6]]) { const y = bake(near, 'ttl_lanternpost', x, z, ry, 1); const lx = x + Math.sin(ry) * 0.5, lz = z + Math.cos(ry) * 0.5; L.lanterns.push([lx, y + 1.9, lz]); }
  // Kartentisch, Waffenständer, Karren, Vorräte
  bake(near, 'ttl_maptable', 8.0, 2.4, -1.2, 1);
  bake(near, 'ttl_rack', 7.4, -5.6, -0.4, 1);
  bake(near, 'ttl_cart', -6.5, -12.5, 0.4, 1.0);
  bake(near, 'ttl_woodpile', -8.2, 2.6, 1.1, 1); bake(near, 'ttl_axestump', -6.6, 3.8, 0.3, 1);
  for (const [id, x, z, ry, sc] of [['ttl_crate', 9.6, -4.2, 0.2, 1], ['ttl_crate', 10.3, -3.6, 0.9, 0.8], ['ttl_barrel', 8.9, -3.2, 0, 1], ['ttl_sack', 9.0, -4.9, 0.5, 1], ['ttl_sack', 9.6, -5.4, 1.4, 0.9], ['ttl_chest', 12.4, 1.8, -1.9, 1],
    ['ttl_barrel', -11.9, 1.4, 0, 0.9], ['ttl_crate', -12.6, 0.5, 0.4, 0.9], ['ttl_sack', -7.6, -10.6, 0.3, 1], ['ttl_crate', -5.2, -14.0, 0.5, 1], ['ttl_bedroll', -9.4, -4.4, 1.2, 1], ['ttl_bedroll', 9.2, -10.6, -0.3, 1],
    ['ttl_signpost', -4.4, -15.5, 0.3, 1], ['ttl_firewood', -1.7, -1.5, 0.5, 1], ['ttl_bucket', 2.1, -1.9, 0, 1], ['ttl_rug', -2.9, -3.0, 0.35, 1], ['ttl_plantsword', 3.6, -4.2, 0.4, 1],
    ['ttl_fallenlog', -5.4, -5.6, 0.75, 1], ['ttl_pebbles', 1.4, -3.2, 0, 0.8], ['ttl_pebbles', -3.6, 1.0, 1, 0.7], ['ttl_sack', -2.0, -3.9, 0.2, 0.8], ['ttl_lantern', -3.4, -2.4, 0.3, 1]]) bake(near, id, x, z, ry, sc);
  L.lights.push([-3.4, 0.45, -2.4, 3.5, 1.2, 0.85, 0.4]);
  // Geländer an der Aussichtskante
  for (const x of [-4.5, -2.3, 2.3, 4.5]) { const z = stgEdgeZ(x) - 0.9; bake(near, 'ttl_rail', x, z, 0, 1); }
  // Felsen an der Klippenkante (Abbruch, Brocken)
  for (let x = -40; x <= 40; x += 2.6 + R0() * 2.2) {
    if (Math.abs(x) < 5.5) continue;
    const z = stgEdgeZ(x) + R0.range(-0.3, 1.6), k = R0.int(0, 2);
    bake(mid, 'ttl_crag' + k, x, z, R0() * TAU, R0.range(0.9, 1.6), { dy: -R0.range(1.5, 3.5) });
    if (R0() < 0.6) bake(mid, 'ttl_rock' + R0.int(0, 3), x + R0.range(-1.5, 1.5), z - R0.range(0.8, 2), R0() * TAU, R0.range(0.5, 1.1), { dy: -0.3 });
  }
  // Klippenwand: große Felsen weiter unten
  for (let i = 0; i < 46; i++) { const x = R0.range(-55, 55), z = stgEdgeZ(x) + R0.range(2, 9); bake(mid, 'ttl_crag' + R0.int(0, 2), x, z, R0() * TAU, R0.range(1.6, 3.2), { dy: -1 }); }
  // Bäume: Eiche als Rahmen, Kiefernwald dahinter
  bake(mid, 'ttl_oak', -13.5, 6.2, 0.4, 1.15); bake(mid, 'ttl_oak_green', 17.5, -9.5, 2.1, 1.2); bake(mid, 'ttl_oak', 19.5, 4.5, 1.2, 0.95);
  for (let i = 0; i < 90; i++) {
    const a = R0.range(-2.4, 2.4) + Math.PI, d = R0.range(17, 46), x = Math.sin(a) * d * 1.15, z = Math.cos(a) * d * 0.9 - 4;
    if (z > stgEdgeZ(x) - 3) continue;
    if (Math.hypot(x + 3.6, z + 16.5) < 4 || stgPathDist(x, z) < 2) continue;
    bake(mid, 'ttl_pine' + R0.int(0, 2), x, z, R0() * TAU, R0.range(0.8, 1.35), { dy: -0.2 });
  }
  // Büsche, Farne, Blumen, Felsen im Lager
  const avoid = (x, z) => Math.hypot(x, z * 1.1) < 6.8 || stgPathDist(x, z) < 1.1 || z > stgEdgeZ(x) - 0.8 || tents.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 2.6) || Math.hypot(x - 11.2, z + 1.2) < 3.4;
  for (let i = 0; i < 70; i++) {
    const x = R0.range(-26, 26), z = R0.range(-22, 12); if (avoid(x, z)) continue;
    const pick = R0();
    if (pick < 0.3) bake(mid, 'ttl_bush' + R0.int(0, 1), x, z, R0() * TAU, R0.range(0.7, 1.3));
    else if (pick < 0.5) bake(mid, 'ttl_fern', x, z, R0() * TAU, R0.range(0.8, 1.3));
    else if (pick < 0.78) bake(mid, 'ttl_flowers' + R0.int(0, 2), x, z, R0() * TAU, R0.range(0.8, 1.4));
    else bake(mid, 'ttl_rock' + R0.int(0, 3), x, z, R0() * TAU, R0.range(0.35, 0.9), { dy: -0.15 });
  }
  // Laub unter den Eichen, Zweige, Pilze
  for (let i = 0; i < 9; i++) bake(mid, 'ttl_leaves', -13.5 + R0.range(-3, 3), 6.2 + R0.range(-3, 3), R0() * TAU, R0.range(0.8, 1.3), { dy: 0.0 });
  for (let i = 0; i < 6; i++) bake(mid, 'ttl_leaves', 19.5 + R0.range(-3, 3), 4.5 + R0.range(-3, 3), R0() * TAU, R0.range(0.8, 1.3));
  for (let i = 0; i < 4; i++) bake(near, 'ttl_leaves', R0.range(-7, 7), R0.range(-8, 2), R0() * TAU, R0.range(0.5, 0.8));
  for (let i = 0; i < 14; i++) { const a = R0() * TAU, d = R0.range(5.6, 8.5), x = Math.sin(a) * d, z = Math.cos(a) * d * 0.9; if (z > stgEdgeZ(x) - 1) continue; bake(near, 'ttl_twigs', x, z, R0() * TAU, R0.range(0.8, 1.3)); }
  for (const [x, z] of [[-14.2, 4.6], [-12.4, 7.8], [-11, -3.2], [12.6, -3.4], [18.4, 3.0], [-9.6, 1.0], [-6.2, -5.4]]) bake(near, 'ttl_mushrooms', x, z, R0() * TAU, R0.range(0.9, 1.4));
  // Grasbüschel (dicht)
  for (let i = 0; i < 1500; i++) {
    const x = R0.range(-30, 30), z = R0.range(-28, 12); if (avoid(x, z) && !(Math.hypot(x, z * 1.1) > 5.8 && R0() < 0.25)) continue;
    const y = stgH(x, z); if (y > 6) continue;
    bakeInto(grass, R0() < 0.22 ? 'ttl_grass_dry' : 'ttl_grass', x, y - 0.02, z, R0() * TAU, R0.range(0.8, 1.5));
  }
  // ---- Tal: Burg, Dörfer, Mühle, Wälder ----
  bake(far, 'ttl_castle', 28, 165, -0.25, 0.85, { dy: -1.5 });
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, x = 28 + Math.cos(a) * 15, z = 165 + Math.sin(a) * 11; bake(far, 'ttl_crag' + (i % 3), x, z, a, R0.range(2.4, 3.4), { dy: -3 }); }
  const houses = (cx, cz, n, rad, seed) => { const r = RNG(seed); for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (stgRiverDist(x, z) < 7) continue; const k = r.int(0, 2), ry = r() * TAU, sc = r.range(0.9, 1.2), y = bake(far, 'ttl_house' + k, x, z, ry, sc, { dy: -0.3 }); if (r() < 0.45) { const w = [3.6, 4.4, 3.0][k], d = [3.0, 3.4, 2.6][k], h = [2.6, 3.2, 2.3][k], lx = w * 0.28 * sc, lz = -d * 0.15 * sc; L.smokes.push([x + lx * Math.cos(ry) + lz * Math.sin(ry), y + (h + 1.4) * sc, z - lx * Math.sin(ry) + lz * Math.cos(ry), r() * 10]); } } };
  houses(-52, 122, 14, 16, 5); houses(78, 210, 12, 15, 6); houses(10, 190, 10, 14, 7); houses(-110, 175, 8, 12, 8); houses(48, 82, 6, 9, 9);
  const my = bake(far, 'ttl_mill', -34, 96, 0.2, 1.0, { dy: -0.4 }); L.mills.push({ x: -34 - Math.sin(0.2) * 1.95, y: my + 6.6, z: 96 - Math.cos(0.2) * 1.95, ry: 0.2 });
  for (let i = 0; i < 1100; i++) {
    // Waldflecken über Rauschen
    const x = R0.range(-260, 260), z = R0.range(24, 300);
    if (fbm2(x * 0.012, z * 0.012, 61, 3) < 0.53) continue;
    if (stgRiverDist(x, z) < 10 || Math.hypot(x - 28, z - 165) < 30 || z < stgEdgeZ(x) + 12) continue;
    const y = stgH(x, z); if (y > 20) continue;
    bake(far, R0() < 0.55 ? 'ttl_ftree0' : 'ttl_ftree1', x, z, R0() * TAU, R0.range(1.1, 2.0), { dy: -0.5 });
  }
  // Talnebel (große, weiche Schwaden)
  for (let i = 0; i < 26; i++) { const x = R0.range(-160, 200), z = R0.range(50, 260); L.mists.push([x, stgH(x, z) + R0.range(3, 7), z, R0.range(28, 52), R0() * 10]); }
  // Wege im Tal (Dorf - Burg - Klippenfuß) und Brücke
  const road = (pts, w) => {
    const P = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 8; k++) P.push([lerp(pts[i][0], pts[i + 1][0], k / 8), lerp(pts[i][1], pts[i + 1][1], k / 8)]);
    P.push(pts[pts.length - 1]); far.color('#a88a62').mat(-1);
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2;
      if (stgRiverDist(a[0], a[1]) < 5 || stgRiverDist(b[0], b[1]) < 5) continue;
      const q = (x, z) => [x, stgH(x, z) + 0.3, z];
      far.quadFlat(q(a[0] + nx, a[1] + nz), q(a[0] - nx, a[1] - nz), q(b[0] - nx, b[1] - nz), q(b[0] + nx, b[1] + nz));
    }
  };
  road([[-52, 122], [-30, 133], [0, 150], [28, 165]], 2.6); road([[28, 165], [60, 190], [78, 210]], 2.4); road([[-52, 122], [-40, 80], [-10, 40]], 2.2);
  { const ang = Math.atan2(150 - 122, 0 + 52); bakeInto(far, 'ttl_bridge', -30, -42.6, 133, -ang, 1); }
  // Himmel: Wolken, Prisma-Leuchten, Splitter
  for (const [x, y, z, k, s] of [[-170, 52, 330, 0, 1.6], [-60, 66, 380, 1, 1.9], [90, 48, 310, 2, 1.5], [200, 70, 360, 0, 1.8], [-250, 34, 260, 1, 1.4], [40, 92, 420, 2, 2.2], [150, 30, 240, 1, 1.1]]) L.clouds.push({ x, y, z, k, s });
  L.auroras.push({ x: 10, y: 44, z: 230, k: 0, ry: 0.15, L: 280 }, { x: 110, y: 58, z: 270, k: 1, ry: -0.45, L: 200 }, { x: -80, y: 62, z: 280, k: 2, ry: 0.4, L: 220 });
  L.shards.push({ x: -34, y: 30, z: 215, k: 0, s: 1.9, ph: 0 }, { x: -22, y: 42, z: 226, k: 1, s: 1.1, ph: 2 }, { x: -48, y: 24, z: 205, k: 2, s: 0.9, ph: 4 }, { x: -28, y: 18, z: 198, k: 1, s: 0.6, ph: 1 });
  return { L, statics: [terr, grass, near, mid, far] };
}
