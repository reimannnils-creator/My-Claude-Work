// Bühnen der Geschichte (für C.stage): „Aldenmark“ – Hügelland mit Fluss, Feldern, Wald, Gebirge und dem Dorf Lichtwacht
// samt Leuchtfeuer-Turm – sowie der Thronsaal der Splitterkönigin. Dazu Umgebungs-Voreinstellungen und Kino-Effekte
// (Feuerwerk, Splitterflug, Verderbniskristalle, Lichtwelle).

// Umgebungen (Teilmengen von BIOMES[..].env) für C.env-Überblendungen
const CUT_ENV = {
  tag: { sunDir: [0.55, 0.5, 0.42], sunCol: [1.95, 1.62, 1.18], skyCol: [0.46, 0.57, 0.78], groundCol: [0.32, 0.28, 0.2], fogCol: [0.86, 0.85, 0.88], fogDen: 0.0068, zenith: [0.24, 0.46, 0.88], horizon: [0.98, 0.87, 0.74], stars: 0 },
  abend: { sunDir: [0.8, 0.2, 0.3], sunCol: [2.1, 1.2, 0.7], skyCol: [0.5, 0.38, 0.5], groundCol: [0.25, 0.16, 0.14], fogCol: [0.95, 0.62, 0.5], fogDen: 0.009, zenith: [0.2, 0.22, 0.48], horizon: [1.0, 0.55, 0.35], stars: 0.1 },
  nacht: { sunDir: [-0.35, 0.62, 0.45], sunCol: [0.42, 0.5, 0.88], skyCol: [0.13, 0.16, 0.32], groundCol: [0.05, 0.05, 0.08], fogCol: [0.1, 0.12, 0.24], fogDen: 0.012, zenith: [0.02, 0.03, 0.1], horizon: [0.13, 0.15, 0.32], stars: 1.0 },
  verderbt: { sunDir: [-0.3, 0.55, 0.5], sunCol: [0.85, 0.42, 0.95], skyCol: [0.24, 0.1, 0.26], groundCol: [0.08, 0.03, 0.08], fogCol: [0.16, 0.06, 0.16], fogDen: 0.013, zenith: [0.025, 0.01, 0.06], horizon: [0.24, 0.06, 0.2], stars: 0.7 },
  morgen: { sunDir: [0.75, 0.3, 0.28], sunCol: [2.15, 1.5, 0.98], skyCol: [0.5, 0.53, 0.72], groundCol: [0.3, 0.24, 0.2], fogCol: [1.0, 0.83, 0.72], fogDen: 0.0075, zenith: [0.28, 0.46, 0.86], horizon: [1.0, 0.74, 0.54], stars: 0 },
  fest: { sunDir: [-0.3, 0.6, 0.5], sunCol: [0.55, 0.58, 0.98], skyCol: [0.17, 0.19, 0.38], groundCol: [0.08, 0.06, 0.08], fogCol: [0.15, 0.15, 0.3], fogDen: 0.009, zenith: [0.03, 0.04, 0.15], horizon: [0.26, 0.21, 0.42], stars: 1.0 },
  thron: { sunDir: [0.2, 0.85, 0.35], sunCol: [1.05, 0.55, 1.0], skyCol: [0.3, 0.12, 0.3], groundCol: [0.12, 0.04, 0.1], fogCol: [0.22, 0.07, 0.2], fogDen: 0.018, zenith: [0.05, 0.01, 0.09], horizon: [0.45, 0.1, 0.34], stars: 0.8 },
  thronHell: { sunDir: [0.35, 0.8, 0.45], sunCol: [2.0, 1.75, 1.45], skyCol: [0.55, 0.6, 0.82], groundCol: [0.3, 0.26, 0.26], fogCol: [0.96, 0.86, 0.88], fogDen: 0.007, zenith: [0.3, 0.5, 0.9], horizon: [1.0, 0.86, 0.82], stars: 0 },
};
function cutEnv(name, extra) { return Object.assign(JSON.parse(JSON.stringify(CUT_ENV[name])), extra || {}); }

// ---------- Aldenmark mit Lichtwacht ----------
const CUT_AL = { W: 96, D: 96, H: 46, cx: 48, cz: 44, plat: 13 };
function cutRiverZ(x) { return 80 + Math.sin(x * 0.09) * 4 + Math.sin(x * 0.031 + 1) * 3; }
function cutSegDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1); return Math.hypot(px - ax - dx * t, pz - az - dz * t); }
function cutAlLayout() {
  const L = CUT_AL, cx = L.cx, cz = L.cz;
  const roads = [
    [[cx, cz + 12], [cx + 0.5, cz + 22], [cx + 1, cutRiverZ(cx + 1) - 2.5]],
    [[cx - 5, cz + 10], [cx - 14, cz + 13], [cx - 24, cz + 16]],
    [[cx + 5, cz + 8], [cx + 16, cz + 5], [cx + 32, cz + 3], [cx + 46, cz + 4]],
    [[cx + 1, cutRiverZ(cx + 1) + 2.5], [cx + 3, 95]],
  ];
  const fields = [[10, 56, 30, 70, 'weizen'], [62, 58, 84, 70, 'weizen'], [16, 30, 32, 40, 'gemuese'], [70, 28, 86, 36, 'weizen']];
  const houses = [[200, 10.5, 'cut_haus_a'], [236, 11, 'cut_haus_c'], [272, 10.5, 'cut_haus_b'], [306, 11, 'cut_haus_a'], [340, 10.5, 'cut_haus_c'], [16, 10.5, 'cut_haus_b'],
    [124, 14.5, 'cut_haus_a'], [56, 14.5, 'cut_haus_c'], [160, 11.5, 'cut_haus_b'], [258, 17, 'cut_haus_a'], [320, 17.5, 'cut_haus_b']].map(([a, r, id], i) => {
    const x = cx + Math.cos(a * Math.PI / 180) * r, z = cz + Math.sin(a * Math.PI / 180) * r;
    return { id, x, z, ry: Math.atan2(cx - x, cz - z) + (i % 3 - 1) * 0.12 };
  });
  return { roads, fields, houses, square: [cx, cz + 9], mill: [cx - 25, cz + 17], well: [cx + 6.5, cz + 2] };
}
function cutAlHeight(x, z) {
  const L = CUT_AL;
  let h = 7 + fbm2(x * 0.035, z * 0.035, 3) * 7.5;
  if (z < 26) { const k = 26 - z; h += k * 0.78 + valueNoise2(x * 0.09, z * 0.09, 7) * k * 0.42; }
  const d = Math.hypot(x - L.cx, z - L.cz);
  h = lerp(L.plat, h, smooth(clamp((d - 15) / 9, 0, 1)));
  const dz = Math.abs(z - cutRiverZ(x));
  if (dz < 5.5) h = lerp(Math.min(h, 7.4), h, clamp((dz - 3.4) / 2.1, 0, 1));
  return h;
}
// o: { seed } → liefert Infos (Positionen) für die Szenen; S.al = info
function cutBuildAldenmark(S, o = {}) {
  const L = CUT_AL, cx = L.cx, cz = L.cz, P = L.plat, lay = cutAlLayout();
  const roadD = (x, z) => { let m = 99; for (const r of lay.roads) for (let i = 0; i < r.length - 1; i++) m = Math.min(m, cutSegDist(x, z, r[i][0], r[i][1], r[i + 1][0], r[i + 1][1])); return m; };
  const inField = (x, z) => { for (const f of lay.fields) if (x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3]) return f; return null; };
  const sqD = (x, z) => Math.min(Math.hypot(x - lay.square[0], z - lay.square[1]) - 5.6, Math.hypot(x - cx, z - cz) - 3.8);
  const W = S.world.W, D = S.world.D, road = new Uint8Array(W * D);
  S.terrain((x, z) => {
    const fx = x + 0.5, fz = z + 0.5;
    let h = Math.round(cutAlHeight(fx, fz)), top = B.GRASS, mid = B.DIRT, deep = B.STONE;
    const dz = Math.abs(fz - cutRiverZ(fx));
    if (dz < 3.4) { h = 5; top = B.SAND; mid = B.SAND; }
    else if (h > 27) { top = B.SNOW; mid = B.STONE; }
    else if (h > 19 && valueNoise2(x * 0.3, z * 0.3, 5) > 0.45) { top = B.STONE; mid = B.STONE; }
    else if (dz < 4.6) { top = B.SAND; }
    else if (sqD(fx, fz) < 0) { top = B.COBBLE; road[z * W + x] = 2; }
    else if (roadD(fx, fz) < 1.25) { top = B.PATH; road[z * W + x] = 1; }
    else { const f = inField(fx, fz); if (f) { top = f[4] === 'weizen' ? (z % 3 === 0 ? B.DIRT : B.SAND) : (x % 2 === 0 ? B.DIRT : B.GRASS); road[z * W + x] = 3; } else if (valueNoise2(x * 0.15, z * 0.15, 2) > 0.72) top = B.FLOWERS; }
    return { h, top, mid, deep };
  });
  // Wasser im Flussbett
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (Math.abs(z + 0.5 - cutRiverZ(x + 0.5)) < 3.4) { S.set(x, 5, z, B.WATER); S.set(x, 6, z, B.WATER); }
  const info = { cx, cz, ty: P, prismY: P + CUT_PRISM_Y, tower: [cx, P, cz], square: [lay.square[0], P, lay.square[1]], houses: [], lay, chimneys: [] };
  S.al = info;
  const gy = (x, z) => S.world.columnTop(Math.floor(x), Math.floor(z));
  S.dress((Dr) => {
    Dr.mesh('cut_turm', cx, P, cz, 0.3, 1);
    Dr.block(cx, cz, 4);
    for (const h of lay.houses) {
      const y = gy(h.x, h.z); Dr.mesh(h.id, h.x, y, h.z, h.ry, 1); Dr.block(h.x, h.z, 3.2); info.houses.push([h.x, y, h.z, h.ry]);
      const w = h.id === 'cut_haus_c' ? 4.8 : h.id === 'cut_haus_b' ? 3.8 : 4, d = h.id === 'cut_haus_c' ? 3.8 : h.id === 'cut_haus_b' ? 3.6 : 3.4, hh = h.id === 'cut_haus_c' ? 2.8 : h.id === 'cut_haus_b' ? 2.3 : 2.5, rh = h.id === 'cut_haus_c' ? 2.4 : 2.1;
      const lx = -w * 0.24, lz = -d * 0.18, c = Math.cos(h.ry), s = Math.sin(h.ry);
      info.chimneys.push([h.x + lx * c + lz * s, y + 0.5 + hh + rh * 1.2 + 0.2, h.z - lx * s + lz * c]);
      // Kisten, Fässer, Blumen vor dem Haus
      const fx = h.x + Math.sin(h.ry) * 2.6 + Math.cos(h.ry) * 1.6, fz = h.z + Math.cos(h.ry) * 2.6 - Math.sin(h.ry) * 1.6;
      Dr.mesh(Dr.rng() < 0.5 ? 'cut_fass' : 'cut_kiste', fx, gy(fx, fz), fz, Dr.rng() * TAU, 0.9);
      Dr.mesh('cut_blumen', fx - Math.cos(h.ry) * 0.9, gy(fx, fz), fz + Math.sin(h.ry) * 0.9, 0, 1.2);
    }
    // Platz: Laternen, Brunnen, Fahnen
    const [sx, sz] = lay.square;
    for (const [dx, dz] of [[-6.2, -3.5], [6.2, -3.5], [-6.2, 4.2], [6.2, 4.2]]) { Dr.mesh('cut_laterne', sx + dx, P, sz + dz, dx < 0 ? 0 : Math.PI, 1); S.light(sx + dx + (dx < 0 ? 0.5 : -0.5), P + 2.2, sz + dz, 7, 1.9, 1.3, 0.6); }
    Dr.mesh('cut_brunnen', lay.well[0], P, lay.well[1], 0.4, 1); Dr.block(lay.well[0], lay.well[1], 1.6);
    for (const dx of [-3.6, 3.6]) Dr.mesh('cut_fahne', sx + dx, gy(sx + dx, sz + 6.4), sz + 6.4, dx < 0 ? Math.PI : 0, 1);
    // Windmühle
    const [mx, mz] = lay.mill, my = gy(mx, mz); info.mill = [mx, my, mz, 0.6];
    Dr.mesh('cut_muehle', mx, my, mz, 0.6, 1); Dr.block(mx, mz, 3);
    // Brücke über den Fluss
    const bz = cutRiverZ(cx + 1); Dr.mesh('cut_bruecke', cx + 1, 7, bz, 0, 1);
    // Zäune an den Feldern
    for (const f of lay.fields) {
      for (let x = f[0] + 1.5; x < f[2]; x += 3) { for (const z of [f[1] - 0.3, f[3] + 0.6]) if (roadD(x, z) > 1.6) Dr.mesh('cut_zaun', x, gy(x, z), z, 0, 1); }
      for (let z = f[1] + 1.5; z < f[3]; z += 3) { for (const x of [f[0] - 0.3, f[2] + 0.6]) if (roadD(x, z) > 1.6) Dr.mesh('cut_zaun', x, gy(x, z), z, Math.PI / 2, 1); }
    }
    // Wälder, Bäume, Felsen
    const free = (x, z, r) => { const k = Math.floor(z) * W + Math.floor(x); return !road[k] && Math.abs(z - cutRiverZ(x)) > 5 && Math.hypot(x - cx, z - cz) > 13; };
    Dr.scatter({ ids: ['cut_tanne'], density: 0.5, step: 2, scale: [0.9, 1.5], avoid: 1.2, reserve: 1.4, area: (x, z) => free(x, z) && z < 30 && gy(x, z) < 30 });
    Dr.scatter({ ids: ['cut_eiche', 'cut_eiche', 'cut_tanne'], density: 0.45, step: 2, scale: [0.85, 1.35], avoid: 1.5, reserve: 1.6, tint: 0.12, area: (x, z) => free(x, z) && ((x > 74 && z < 58) || (x < 14 && z > 30) || (z > 86)) });
    Dr.scatter({ fn: (Dd, x, y, z, r, sc, ry) => Dd.mesh('cut_eiche', x, y, z, ry, sc, { tint: r() < 0.3 ? [1.35, 0.95, 0.5] : r() < 0.5 ? [1.2, 1.05, 0.6] : null }), density: 0.06, step: 2, scale: [0.8, 1.2], avoid: 2, reserve: 2, area: (x, z) => free(x, z) && !inField(x, z) });
    Dr.scatter({ ids: ['cut_fels'], density: 0.05, step: 2, scale: [0.6, 1.6], avoid: 1.5, reserve: 1, tilt: 0.2, area: (x, z) => free(x, z) && !inField(x, z) });
    Dr.scatter({ ids: ['cut_busch'], density: 0.08, scale: [0.7, 1.3], avoid: 1, reserve: 0.8, area: (x, z) => !road[Math.floor(z) * W + Math.floor(x)] && Math.abs(z - cutRiverZ(x)) > 4 && gy(x, z) < 22 && !inField(x, z) });
    Dr.scatter({ ids: ['cut_blumen'], density: 0.1, scale: [0.8, 1.4], avoid: 0, area: (x, z) => !road[Math.floor(z) * W + Math.floor(x)] && gy(x, z) < 20 && !inField(x, z) });
    Dr.scatter({ ids: ['dress_kiesel'], density: 0.08, scale: [0.8, 1.6], avoid: 0, area: (x, z) => road[Math.floor(z) * W + Math.floor(x)] === 1 || Math.abs(Math.abs(z - cutRiverZ(x)) - 3.8) < 0.8 });
    // Gras und Felder
    Dr.grass({ density: 2.6, colors: ['#5fa040', '#76b84c', '#4f8a34', '#8ac858'], h: [0.25, 0.55], area: (x, z) => !road[z * W + x] && gy(x, z) < 24 && Math.abs(z - cutRiverZ(x)) > 4.4 });
    Dr.grass({ density: 7, colors: ['#e0c050', '#d8b040', '#ecd070'], tip: '#fff0a0', h: [0.5, 0.85], w: 0.06, area: (x, z) => road[z * W + x] === 3 && inField(x + 0.5, z + 0.5)[4] === 'weizen' && z % 3 !== 0 });
  });
  // Licht: Leuchtfeuer, Fensterschein
  info.towerLight = S.light(cx, P + CUT_PRISM_Y + 2.6, cz, 18, 1.5, 1.2, 0.8);
  // Windmühlenflügel (dreht sich)
  const m = info.mill, fy = m[3];
  info.rotor = S.prop('cut_muehle_rad', { x: m[0] + Math.sin(fy) * 1.45, y: m[1] + 6.0, z: m[2] + Math.cos(fy) * 1.45, ry: fy, update: (p, dt) => { p.rz += dt * (p.speed ?? 0.55); } });
  // Rauch aus Schornsteinen, Pollen bei Tag, Glühwürmchen bei Nacht
  S.smoke = 1;
  S.emit((st, dt) => {
    if (st.smoke > 0) for (const c of info.chimneys) if (rnd() < dt * 2.2 * st.smoke) FX.add({ x: c[0] + rnd.range(-0.1, 0.1), y: c[1], z: c[2] + rnd.range(-0.1, 0.1), vx: 0.35 + rnd.range(-0.1, 0.1), vy: 0.7, vz: rnd.range(-0.1, 0.1), life: 4, size: 0.35, size2: 1.4, col: [0.62, 0.6, 0.6], add: false, a: 0.35, shape: 1, drag: 0.1 });
    const t = G.cam ? G.cam.target : [cx, P, cz];
    if (st.motes && rnd() < dt * 14) { const n = st.motes === 'gluehen'; FX.add({ x: t[0] + rnd.range(-14, 14), y: t[1] + rnd.range(-1, 5), z: t[2] + rnd.range(-14, 14), vx: rnd.range(-0.3, 0.3), vy: n ? rnd.range(-0.1, 0.2) : 0.15, vz: rnd.range(-0.3, 0.3), life: 4, size: n ? 0.1 : 0.06, col: n ? [0.9, 1, 0.45] : [1, 0.97, 0.8], shape: 1, drag: 0 }); }
  });
  S.motes = o.motes || 'pollen';
  return info;
}

// ---------- Thronsaal der Splitterkönigin ----------
const CUT_TH = { W: 48, D: 62, H: 34, cx: 24, F: 4 };
function cutBuildThrone(S) {
  const T = CUT_TH, cx = T.cx, F = T.F;
  S.terrain((x, z) => {
    const fx = x + 0.5, fz = z + 0.5, n = valueNoise2(x * 0.25, z * 0.25, 4);
    if (x <= 5 || x >= 42) return { h: 17 + Math.round(n * 7 + (z % 9 < 2 ? 3 : 0)), top: B.BRICK, mid: B.DARK, deep: B.DARK };
    if (z <= 5) return { h: 27, top: B.BRICK, mid: B.DARK, deep: B.DARK };
    if (z >= 58) return { h: 10 + Math.round(n * 9), top: B.ASH, mid: B.DARK, deep: B.DARK };
    if ((x >= 8 && x <= 9) || (x >= 38 && x <= 39)) return { h: 3, top: B.LAVA, mid: B.DARK, deep: B.DARK };
    const ax = Math.abs(fx - cx);
    if (ax < 9 && z < 18) { const h = z < 12 ? 7 : z < 15 ? 6 : 5; return { h, top: z < 12 && ax < 4 ? B.RUNE : B.BRICK, mid: B.DARK, deep: B.DARK }; }
    let top = B.BRICK;
    if (ax < 2.6) top = B.COBBLE; else if (n > 0.66) top = B.ASH; else if ((x + z) % 7 === 0) top = B.DARK;
    return { h: F, top, mid: B.DARK, deep: B.DARK };
  });
  // Rundes Fenster in der Rückwand
  for (let y = 10; y < 26; y++) for (let x = cx - 8; x <= cx + 8; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - 18) < 6.2) for (let z = 0; z <= 5; z++) S.set(x, y, z, 0);
  const info = { cx, F, throne: [cx, 7, 10.2], heartY: 12.6, hero: [cx, F, 33], morv: [cx, F, 25.5], crystals: [] };
  S.th = info;
  S.dress((Dr) => {
    Dr.mesh('cut_thron', cx, 7, 10.2, 0, 1.15);
    for (const z of [19, 28, 37, 46, 55]) for (const sx of [-1, 1]) {
      const broken = (z === 37 && sx < 0) || (z === 55 && sx > 0) || (z === 46 && sx > 0);
      Dr.mesh(broken ? 'cut_saeule_bruch' : 'cut_saeule', cx + sx * 11.5, F, z, sx < 0 ? 0 : Math.PI, 1, {});
    }
    for (const z of [14, 23, 32, 41, 50]) { Dr.mesh('cut_banner_dunkel', 6.15, 15.5, z, Math.PI / 2, 1); Dr.mesh('cut_banner_dunkel', 41.85, 15.5, z, -Math.PI / 2, 1); }
    for (const [x, z] of [[11, 18], [37, 22], [12, 40], [36, 46], [14, 53], [33, 54]]) Dr.mesh('cut_ketten', x, 17, z, 0, 1);
    for (const [x, z, s, r] of [[7.2, 14, 1.3, 0.3], [40.8, 18, 1.1, 2], [7.0, 31, 1.4, 1], [40.9, 35, 1.2, 4], [7.3, 49, 1.0, 5], [40.6, 52, 1.3, 2.4], [20, 57, 1.5, 0.4], [29, 57.5, 1.2, 3]]) Dr.mesh('cut_vkristall', x, F, z, r, s);
    for (let i = 0; i < 18; i++) { const x = 11 + Dr.rng() * 26, z = 20 + Dr.rng() * 36; if (Math.abs(x - cx) > 3.2) Dr.custom(x, z, (m) => { m.t(x, F, z); m.color('#3a3036', 0).mat('stone'); m.rock(0.2 + Dr.rng() * 0.35, { seed: i * 7 + 3 }); }); }
  });
  // Kohlenbecken mit rosa Feuer
  for (const [x, y, z] of [[cx - 7.5, 6, 15.5], [cx + 7.5, 6, 15.5], [cx - 4.2, F, 26], [cx + 4.2, F, 26], [cx - 4.2, F, 40], [cx + 4.2, F, 40]]) {
    S.prop('cut_kohlenbecken', { x, y, z, ry: 0.3 }); S.fire(x, y + 1.5, z, { size: 0.8, col: [1, 0.45, 0.85] }); S.light(x, y + 2.2, z, 8, 2.2, 0.7, 1.8);
  }
  S.light(cx, 9.5, 10, 10, 2.2, 0.6, 1.8);
  S.light(8.5, 4, 22, 9, 2.4, 0.9, 0.3); S.light(38.5, 4, 22, 9, 2.4, 0.9, 0.3); S.light(8.5, 4, 44, 9, 2.4, 0.9, 0.3); S.light(38.5, 4, 44, 9, 2.4, 0.9, 0.3);
  // Asche fällt, Glut steigt aus der Lava
  S.ash = 1;
  S.emit((st, dt) => {
    const t = G.cam ? G.cam.target : [cx, F, 30];
    if (rnd() < dt * 22 * st.ash) FX.add({ x: t[0] + rnd.range(-12, 12), y: t[1] + rnd.range(5, 10), z: t[2] + rnd.range(-12, 12), vx: rnd.range(-0.2, 0.3), vy: -0.6, vz: rnd.range(-0.2, 0.2), life: 7, size: 0.07, col: [0.55, 0.5, 0.55], add: false, a: 0.6, shape: 0, drag: 0, spin: 2 });
    if (rnd() < dt * 10 * st.ash) { const sx = rnd() < 0.5 ? 9 : 39; FX.add({ x: sx + rnd.range(-0.4, 0.4), y: 3.2, z: rnd.range(8, 56), vy: rnd.range(1, 2.2), vx: rnd.range(-0.2, 0.2), life: 2.4, size: 0.08, col: [1, 0.55, 0.2], shape: 0, drag: 0.3 }); }
  });
  return info;
}

// ---------- Kino-Effekte ----------
// Feuerwerk über einer Bühne: fw.launch(x, y, z, farbe, höhe)
function cutFireworks(S) {
  const list = [];
  S.emit((st, dt) => {
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i]; r.t += dt;
      if (!r.burst) {
        r.y += r.vy * dt; r.vy = Math.max(2, r.vy - 6 * dt);
        FX.add({ x: r.x + rnd.range(-0.05, 0.05), y: r.y, z: r.z, vy: -1, life: 0.6, size: 0.12, size2: 0.02, col: [1, 0.8, 0.5], shape: 0, drag: 1 });
        if (r.t >= r.fuse) {
          r.burst = true; r.bt = 0;
          const n = 46, c = r.col, c2 = [Math.min(1, c[0] * 0.6 + 0.4), Math.min(1, c[1] * 0.6 + 0.4), Math.min(1, c[2] * 0.6 + 0.4)];
          for (let k = 0; k < n; k++) { const a = rnd() * TAU, e = rnd.range(-1, 1), sp = rnd.range(5, 7.5), q = Math.sqrt(1 - e * e); FX.add({ x: r.x, y: r.y, z: r.z, vx: Math.cos(a) * q * sp, vy: e * sp, vz: Math.sin(a) * q * sp, life: rnd.range(1.3, 2.0), size: 0.26, size2: 0.04, col: c2, col2: c, grav: 2.2, drag: 1.1, shape: 1 }); }
          FX.add({ x: r.x, y: r.y, z: r.z, life: 0.35, size: 4, size2: 6, col: c, a: 0.5, shape: 1 });
          if (CUTSCENE.active && !CUTSCENE.active.skipped && AUDIO.ctx && !AUDIO.muted) CUT_SFX.firework(0.5);
        }
      } else {
        r.bt += dt; const k = Math.max(0, 1 - r.bt / 0.8);
        if (k > 0 && st.dynLights) { const l = r.l; l[0] = r.x; l[1] = r.y; l[2] = r.z; l[3] = 22; l[4] = r.col[0] * 3 * k; l[5] = r.col[1] * 3 * k; l[6] = r.col[2] * 3 * k; st.dynLights.push(l); }
        if (r.bt > 2.2) list.splice(i, 1);
      }
    }
  });
  return {
    launch(x, y, z, col, h = 16) { if (list.length < 12) list.push({ x, y, z, col: col || hsl(rnd(), 0.9, 0.6), vy: h * 1.25, fuse: 0.95 + rnd() * 0.25, t: 0, burst: false, l: [0, 0, 0, 0, 0, 0, 0] }); },
  };
}
// Verderbniskristall als wachsendes Requisit (Startgröße 0); liefert das Requisit
function cutCorruption(C, x, z, sc = 1, o = {}) {
  const y = o.y ?? C.ground(x, z);
  const p = C.prop(o.mesh || 'cut_vkristall', { x, y, z, ry: rnd() * TAU, scale: 0.001, light: o.light === false ? null : [1.4, 0.3, 1.1, 6 * sc, 1], tint: [1, 1, 1] });
  p.target = sc; return p;
}
// Lichtwelle über den Boden (Ringe aus Partikeln)
function cutLightWave(x, y, z, r, col = [1, 0.95, 0.7]) {
  FX.ring(x, y + 0.4, z, r, Math.min(64, Math.round(r * 3)), { out: 6, life: 1.2, size: 0.55, col, vy: 0.6 });
  FX.ring(x, y + 1.2, z, r * 0.8, Math.min(48, Math.round(r * 2)), { out: 4, life: 1.0, size: 0.35, col: [1, 1, 1], vy: 1.2 });
}
