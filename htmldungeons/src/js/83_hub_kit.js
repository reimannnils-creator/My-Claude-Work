// Lager Lichtwacht – Mesh-Baukasten des Dorfes: Helfer, Natur (Bäume, Büsche, Blumen, Felsen, Schilf), Kleinkram und Ausstattung.
// Alle Mesh-IDs mit Präfix 'hub_'. Gebäude: 83_hub_kit_bauten.js, Aufbau/Leben: 82_hub.js und 83_hub_welt.js.

const HK = {
  // Farbe + Material + Leuchten in einem Schritt (Leuchten wird immer gesetzt, damit es nicht weitervererbt wird)
  c(m, col, mat, em = 0) { m.color(col, em).mat(mat === undefined ? -1 : mat); return m; },
  // Quader mit Unterkante bei y (MB.box ist zentriert)
  b(m, x, y, z, w, h, d, bev = 0, o) { m.save().t(x, y + h / 2, z); m.box(w, h, d, bev ? Object.assign({ bevel: bev }, o || {}) : (o || {})); m.restore(); return m; },
  // um Y gedrehter Quader, Unterkante bei y
  br(m, x, y, z, w, h, d, ry, bev = 0) { m.save().t(x, y + h / 2, z).ry(ry); m.box(w, h, d, bev ? { bevel: bev } : {}); m.restore(); return m; },
  // Balken in der XY-Ebene (Fachwerk, Streben): von (x0,y0) nach (x1,y1) bei z, Dicke th, Tiefe dep
  beamXY(m, x0, y0, x1, y1, z, th, dep) { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); m.save().t((x0 + x1) / 2, (y0 + y1) / 2, z).rz(Math.atan2(dy, dx)); m.box(L, th, dep); m.restore(); return m; },
  // Balken zwischen zwei 3D-Punkten (Querschnitt th x tw)
  beam(m, a, b, th, tw = th, bev = 0) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 0.001;
    m.save().t((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).ry(Math.atan2(dx, dz)).rx(-Math.atan2(dy, Math.hypot(dx, dz)));
    m.box(tw, th, L, bev ? { bevel: bev } : {}); m.restore(); return m;
  },
  // Rundholz zwischen zwei Punkten
  pole(m, a, b, r, seg = 6) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 0.001;
    m.save().t(a[0], a[1], a[2]).ry(Math.atan2(dx, dz)).rx(Math.PI / 2 - Math.atan2(dy, Math.hypot(dx, dz)));
    m.cyl(r, r, L, seg, { caps: true }); m.restore(); return m;
  },
  mix(a, b, t) { return mixRGB(hexRGB(a), hexRGB(b), t); },
  shade(a, f) { return scaleRGB(hexRGB(a), f); },
  // Hängender Stoff (Banner, Wäsche) in der XY-Ebene: oben (y=0) fest, nach unten (−h) freier im Wind.
  // o: {cols:[[r,g,b]...] Streifen je Spalte | col, tail:'gerade'|'spitz'|'schwalbe', windK, rows, colsN}
  cloth(m, w, h, o = {}) {
    const nx = o.colsN || 3, ny = o.rows || 4, wk = o.windK ?? 1, tail = o.tail || 'gerade';
    const base = hexRGB(o.col || '#c04040');
    const P = (i, j) => {
      const u = i / nx, v = j / ny; let x = (u - 0.5) * w, y = -v * h;
      if (tail === 'spitz') y -= (1 - Math.abs(u - 0.5) * 2) * h * 0.22 * v;
      if (tail === 'schwalbe') y -= Math.abs(u - 0.5) * 2 * h * 0.22 * v;
      return [x, y, Math.sin(u * 3.1 + v * 2) * 0.02 * v];
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = o.stripe ? hexRGB(o.stripe[(i + (o.stripeRow ? j : 0)) % o.stripe.length]) : base;
      const f = 0.92 + ((i * 7 + j * 3) % 5) * 0.03, col = [c[0] * f, c[1] * f, c[2] * f];
      const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], wv = [j / ny, j / ny, (j + 1) / ny, (j + 1) / ny];
      const uv = [[i / nx * w, j / ny * h], [(i + 1) / nx * w, j / ny * h], [(i + 1) / nx * w, (j + 1) / ny * h], [i / nx * w, (j + 1) / ny * h]];
      for (const k of [0, 1, 2, 0, 2, 3]) m.v(q[k][0], q[k][1], q[k][2], 0, 0, 1, uv[k][0], uv[k][1], 1, col, wv[k] * wk);
    }
    return m;
  },
  // Durchhängendes Seil/Leine von a nach b (Parabel), liefert Stützpunkte
  sag(a, b, s, n = 8) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * s, lerp(a[2], b[2], t)]); } return pts; },
  // Ring aus kleinen Steinen (Brunnen, Feuerstelle, Beeteinfassung)
  stoneRing(m, R, n, sz, seed, col = '#8e8a80') {
    for (let i = 0; i < n; i++) { const a = i / n * TAU, f = 0.85 + hash3(i, seed, 1) * 0.3; HK.c(m, HK.shade(col, 0.85 + hash3(i, seed, 2) * 0.3), 'stone'); m.save().t(Math.cos(a) * R, sz * 0.35, Math.sin(a) * R).ry(-a); m.rock(sz * f, { seed: seed + i, sy: 0.75, seg: 5, rings: 3 }); m.restore(); }
    return m;
  },
};
const HUB_COL = {
  holz: '#7a5232', holzD: '#5a3a22', holzH: '#a8784a', balken: '#5b3a24', putz: ['#f1e6cc', '#efe0c0', '#f4ecd8', '#ead8bc', '#e8dcc8'],
  stroh: '#c9a25a', strohD: '#a8843e', ziegel: '#a8473a', ziegelD: '#8a3a30', schiefer: '#4f5c78', moos: '#6a8a4a',
  stein: '#9a958a', steinD: '#76726a', eisen: '#4a4c54', messing: '#d4a548', glas: '#ffd27a', blau: '#3c5ea8', gold: '#e8b84a',
  laub: ['#4f9a3a', '#5fae44', '#3f8a32', '#6ab84c'], herbst: ['#e08a2a', '#d4622a', '#e8b03a', '#c84a2a'], kirsch: ['#f2a6c4', '#f7bfd5', '#e98fb3', '#fbd0e0'],
  birke: ['#9cc44a', '#b8d45a', '#d8d860'], tanne: ['#2f6a3a', '#3a7a42', '#28583a'],
};

// ---------------- Natur ----------------
HK.tree = function (m, o) {
  const r = RNG(o.seed * 7919 + 3), H = o.h, R = o.r, cr = o.crown;
  HK.c(m, o.bark, 'bark'); m.wind(0);
  m.cyl(R, R * 0.6, H, o.lite ? 6 : 9, { rings: o.lite ? 2 : 4, noise: 0.22, seed: o.seed, caps: false });
  if (!o.lite) for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + r() * 0.6, c = Math.cos(a), s = Math.sin(a); m.tube([[c * R * 0.45, 0.6, s * R * 0.45], [c * R * 1.05, 0.16, s * R * 1.05], [c * R * 1.75, -0.06, s * R * 1.75]], (t) => R * 0.42 * (1 - t) + 0.03, 5, { caps: false }); }
  const blobs = [[0, H + cr * 0.45, 0, cr * 0.72]];
  const n = o.blobs || 6;
  for (let i = 0; i < n - 1; i++) { const a = i / (n - 1) * TAU + r() * 0.7, d = cr * (0.5 + r() * 0.25); blobs.push([Math.cos(a) * d, H + cr * (-0.05 + r() * 0.45), Math.sin(a) * d, cr * (0.42 + r() * 0.2)]); }
  // Äste
  if (!o.lite) for (let i = 1; i < blobs.length; i += 1) { const b = blobs[i]; if (i % 2 === 0 && n > 4) continue; m.tube([[0, H * 0.72, 0], [b[0] * 0.45, H * 0.9 + (b[1] - H) * 0.3, b[2] * 0.45], [b[0] * 0.8, b[1] - b[3] * 0.3, b[2] * 0.8]], (t) => R * 0.42 * (1 - t * 0.7), 5, { caps: false }); }
  m.mat('leaf');
  blobs.forEach((b, i) => {
    const col = hexRGB(o.leaves[(i + o.seed) % o.leaves.length]);
    m.color(col, 0).wind(o.wind ?? 0.35);
    m.save().t(b[0], b[1], b[2]);
    m.sphere(b[3], { seg: o.lite ? 6 : 8, rings: o.lite ? 4 : 6, noise: 0.38, seed: o.seed * 13 + i, sy: o.sy || 0.82 });
    if (!o.lite) m.color(scaleRGB(col, 1.08), 0), m.foliage(b[3] * 1.02, o.cards || 9, { seed: o.seed * 7 + i, size: b[3] * 0.62, wind: 0.7 });
    if (o.dots) { HK.c(m, o.dots[i % o.dots.length], 'leaf'); for (let k = 0; k < 5; k++) { const u = hash3(i, k, o.seed), v = hash3(k, i, o.seed + 1); const th = u * TAU, ph = 0.3 + v * 1.2; m.save().t(Math.cos(th) * Math.sin(ph) * b[3] * 0.9, Math.cos(ph) * b[3] * 0.72, Math.sin(th) * Math.sin(ph) * b[3] * 0.9); m.sphere(b[3] * 0.11, { seg: 4, rings: 3 }); m.restore(); } m.mat('leaf'); }
    m.restore();
  });
  m.wind(0);
  m.jitter(0.07, o.seed + 2).shadeByHeight(-0.1, H + cr * 1.1, 0.5);
};
HK.pine = function (m, o) {
  const H = o.h;
  HK.c(m, '#5a3d28', 'bark'); m.cyl(0.24, 0.12, H * 0.5, 7, { rings: 2, noise: 0.2, seed: o.seed, caps: false });
  m.mat('leaf');
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, rr = o.r * (1 - t * 0.78), y = H * (0.18 + t * 0.62);
    m.color(o.leaves[i % o.leaves.length], 0).wind(0.25);
    m.save().t(0, y, 0).ry(i * 0.7); m.cyl(rr, 0.02, H * 0.36 * (1 - t * 0.35), 9, { rings: 2, noise: 0.35, seed: o.seed + i * 3, flat: true }); m.restore();
  }
  m.wind(0);
  m.jitter(0.08, o.seed).shadeByHeight(0, H, 0.5);
};
[[0, 2.6, 0.34, 2.3, 6], [1, 3.0, 0.38, 2.6, 7], [2, 2.2, 0.3, 2.0, 5]].forEach(([v, h, r, cr, bl]) => {
  regMesh('hub_eiche' + v, (m) => HK.tree(m, { seed: 11 + v * 5, h, r, crown: cr, blobs: bl, bark: '#5e4430', leaves: HUB_COL.laub }));
  regMesh('hub_herbst' + v, (m) => HK.tree(m, { seed: 31 + v * 7, h: h * 0.95, r, crown: cr * 0.95, blobs: bl, bark: '#5a3e2c', leaves: HUB_COL.herbst }));
  // Fern-Varianten (Hügelwald): wenige Dreiecke
  regMesh('hub_eiche_f' + v, (m) => HK.tree(m, { seed: 11 + v * 5, h, r, crown: cr, blobs: Math.min(bl, 5), bark: '#5e4430', leaves: HUB_COL.laub, lite: true }));
  regMesh('hub_herbst_f' + v, (m) => HK.tree(m, { seed: 31 + v * 7, h: h * 0.95, r, crown: cr * 0.95, blobs: Math.min(bl, 5), bark: '#5a3e2c', leaves: HUB_COL.herbst, lite: true }));
});
[0, 1].forEach((v) => {
  regMesh('hub_kirsche' + v, (m) => HK.tree(m, { seed: 51 + v * 9, h: 2.0 + v * 0.4, r: 0.26, crown: 1.9 + v * 0.3, blobs: 5 + v, bark: '#4a3028', leaves: HUB_COL.kirsch, dots: ['#ffffff', '#ffe0ec'], sy: 0.75 }));
  regMesh('hub_birke' + v, (m) => HK.tree(m, { seed: 71 + v * 3, h: 3.0 + v * 0.5, r: 0.2, crown: 1.4 + v * 0.2, blobs: 5, bark: '#e6e0d2', leaves: HUB_COL.birke, sy: 1.1, wind: 0.45 }));
  regMesh('hub_tanne' + v, (m) => HK.pine(m, { seed: 91 + v * 5, h: 5.2 + v * 1.4, r: 1.5 + v * 0.3, leaves: HUB_COL.tanne }));
});
// Dorflinde: großer Versammlungsbaum
regMesh('hub_linde', (m) => HK.tree(m, { seed: 7, h: 3.3, r: 0.75, crown: 4.4, blobs: 10, bark: '#5a4232', leaves: ['#5aa040', '#4c9236', '#68b048', '#7cba50'], cards: 12, sy: 0.78, dots: ['#f4e8a0', '#e8f0b0'] }));

// Büsche
for (let v = 0; v < 3; v++) regMesh('hub_busch' + v, (m) => {
  const r = RNG(200 + v); m.mat('leaf');
  const n = 3 + v;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + r(), d = i ? 0.35 + r() * 0.2 : 0, s = 0.42 + r() * 0.22; const col = hexRGB(HUB_COL.laub[(i + v) % 4]); m.color(col, 0).wind(0.3); m.save().t(Math.cos(a) * d, s * 0.7, Math.sin(a) * d); m.sphere(s, { seg: 6, rings: 4, noise: 0.4, seed: v * 9 + i, sy: 0.85 }); m.color(scaleRGB(col, 1.1), 0); m.foliage(s, 4, { seed: v * 5 + i, size: s * 0.6, wind: 0.6 }); m.restore(); }
  if (v === 2) { for (let k = 0; k < 9; k++) { HK.c(m, k % 2 ? '#f05a7a' : '#ffffff', 'leaf'); const a = k * 2.3, h = 0.45 + hash3(k, 3, 1) * 0.45; m.save().t(Math.cos(a) * 0.5, h, Math.sin(a) * 0.5); m.sphere(0.07, { seg: 4, rings: 2 }); m.restore(); } }
  m.wind(0); m.jitter(0.06, v).shadeByHeight(0, 1.0, 0.45);
});
// Blumen (Farbvarianten)
const HUB_BLUMEN = [['#ff5a5a', '#ffd040'], ['#ffd23a', '#fff4a0'], ['#8a6aff', '#ffffff'], ['#ffffff', '#ffe060'], ['#ff8ac8', '#ffffff'], ['#5ab0ff', '#ffffff']];
HUB_BLUMEN.forEach((cc, v) => regMesh('hub_blumen' + v, (m) => {
  const r = RNG(300 + v);
  m.color('#4f8f3a', 0).mat('leaf');
  for (let i = 0; i < 6; i++) { const a = r() * TAU, d = r() * 0.26; m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).ry(r() * TAU); m.blade(0.08, 0.16 + r() * 0.12, 0.05); m.restore(); }
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU, d = r() * 0.24, h = 0.2 + r() * 0.2, x = Math.cos(a) * d, z = Math.sin(a) * d;
    m.color('#5a9a40', 0).mat('leaf'); m.save().t(x, 0, z).ry(r() * TAU); m.blade(0.035, h, 0.04); m.restore();
    m.wind(0.5); HK.c(m, i % 3 === 2 ? cc[1] : cc[0], 'leaf', 0.06); m.save().t(x + 0.02, h, z + 0.02).ry(r() * TAU); m.sphere(0.065, { seg: 5, rings: 2, sy: 0.5 }); m.restore(); m.wind(0);
  }
}));
// Grasbüschel (hoch)
regMesh('hub_gras', (m) => { const r = RNG(41); for (let i = 0; i < 12; i++) { const a = r() * TAU, d = r() * 0.18; m.color(r() < 0.5 ? '#6aa844' : '#82b84e', 0).mat('leaf'); m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).ry(r() * TAU); m.blade(0.08, 0.35 + r() * 0.35, 0.12); m.restore(); } });
// Farn
regMesh('hub_farn', (m) => { HK.c(m, '#4a8a36', 'leaf'); m.wind(0); for (let i = 0; i < 7; i++) { m.save().ry(i / 7 * TAU + 0.3).rx(-0.75); m.card(0.22, 0.75, { bend: 0.22, windTop: 0.8 }); m.restore(); } m.jitter(0.1, 4); });
// Felsen
for (let v = 0; v < 3; v++) regMesh('hub_stein' + v, (m) => {
  HK.c(m, ['#8f8a80', '#9a948a', '#7e7a74'][v], 'stone'); m.rock(0.55 + v * 0.15, { seed: 400 + v * 3, sy: 0.65 });
  HK.c(m, '#86817a', 'stone'); m.save().t(0.55, 0, 0.25); m.rock(0.3, { seed: 410 + v }); m.restore();
  HK.c(m, '#6a9a44', 'moss'); m.save().t(-0.1, 0.28 + v * 0.06, 0); m.sphere(0.32, { seg: 6, rings: 3, hemi: true, sy: 0.35, noise: 0.3, seed: v }); m.restore();
  m.jitter(0.08, v).shadeByHeight(0, 0.8, 0.4);
});
regMesh('hub_kiesel', (m) => { for (let i = 0; i < 4; i++) { HK.c(m, HK.shade('#9a958c', 0.8 + i * 0.08), 'stone'); m.save().t(Math.cos(i * 2.1) * 0.22, 0, Math.sin(i * 2.1) * 0.2); m.rock(0.09 + i * 0.03, { seed: 450 + i, seg: 5, rings: 3 }); m.restore(); } });
// Schilf mit Rohrkolben
regMesh('hub_schilf', (m) => {
  const r = RNG(77);
  for (let i = 0; i < 10; i++) { const a = r() * TAU, d = r() * 0.3; m.color(r() < 0.5 ? '#6a8a3a' : '#7e9a46', 0).mat('leaf'); m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).ry(r() * TAU); m.blade(0.06, 0.8 + r() * 0.6, 0.15); m.restore(); }
  for (let i = 0; i < 3; i++) { const a = i * 1.7, d = 0.12 + i * 0.05, h = 1.0 + i * 0.15; HK.c(m, '#7a9a4a', 'leaf'); m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d); m.cyl(0.012, 0.01, h, 3, { caps: false }); HK.c(m, '#6a4028', 'fur'); m.wind(0.4); m.t(0, h - 0.05, 0); m.cyl(0.04, 0.035, 0.24, 5, { caps: true }); m.wind(0); m.restore(); }
});
// Seerose
regMesh('hub_seerose', (m) => {
  for (let i = 0; i < 3; i++) { const a = i * 2.2; HK.c(m, i ? '#4a8a3a' : '#5a9a44', 'leaf'); m.save().t(Math.cos(a) * 0.3, 0.01 * i, Math.sin(a) * 0.28).ry(a); m.disc(0.24 - i * 0.03, 9); m.restore(); }
  HK.c(m, '#ffc0d8', 'leaf', 0.08); for (let k = 0; k < 6; k++) { m.save().t(0, 0.02, 0).ry(k / 6 * TAU).rx(-0.6); m.card(0.06, 0.12, { windTop: 0 }); m.restore(); }
  HK.c(m, '#ffe060', -1, 0.2); m.save().t(0, 0.04, 0); m.sphere(0.03, { seg: 4, rings: 2 }); m.restore();
});
// Pilze
regMesh('hub_pilze', (m) => {
  [[0, 0, 0.28], [0.2, 0.1, 0.2], [-0.15, 0.15, 0.16]].forEach(([x, z, h], i) => {
    HK.c(m, '#f0e6d0', 'smooth'); m.save().t(x, 0, z); m.cyl(0.04, 0.035, h, 6, { caps: false });
    HK.c(m, i === 1 ? '#c8902a' : '#d8402a', 'smooth'); m.t(0, h - 0.02, 0); m.sphere(0.11 - i * 0.015, { seg: 8, rings: 3, hemi: true, sy: 0.7 });
    HK.c(m, '#ffffff', -1); for (let k = 0; k < 3; k++) { m.save().t(Math.cos(k * 2.1) * 0.06, 0.05, Math.sin(k * 2.1) * 0.06); m.sphere(0.017, { seg: 4, rings: 2 }); m.restore(); }
    m.restore();
  });
});

// ---------------- Kleinkram ----------------
regMesh('hub_fass', (m) => {
  HK.c(m, '#8a5a34', 'wood');
  const prof = []; for (let i = 0; i <= 6; i++) { const t = i / 6; prof.push([0.3 + Math.sin(t * Math.PI) * 0.055, t * 0.92]); }
  m.lathe(prof, 12);
  HK.c(m, '#a07040', 'plank'); m.save().t(0, 0.88, 0); m.disc(0.3, 12); m.restore();
  HK.c(m, '#3e3e44', 'metal'); for (const y of [0.1, 0.46, 0.82]) { const rr = 0.3 + Math.sin(y / 0.92 * Math.PI) * 0.055 + 0.008; m.save().t(0, y, 0); m.torus(rr, 0.022, 12, 4); m.restore(); }
  m.jitter(0.05, 3).shadeByHeight(0, 0.9, 0.35);
});
regMesh('hub_fass_wasser', (m) => {
  HK.c(m, '#7a5232', 'wood');
  const prof = []; for (let i = 0; i <= 5; i++) { const t = i / 5; prof.push([0.38 + Math.sin(t * Math.PI) * 0.04, t * 0.7]); }
  m.lathe(prof, 12);
  HK.c(m, '#2f6a9a', 'smooth', 0.12); m.save().t(0, 0.6, 0); m.disc(0.37, 12); m.restore();
  HK.c(m, '#3e3e44', 'metal'); for (const y of [0.1, 0.6]) { m.save().t(0, y, 0); m.torus(0.39 + Math.sin(y / 0.7 * Math.PI) * 0.04, 0.02, 12, 4); m.restore(); }
  m.shadeByHeight(0, 0.7, 0.35);
});
regMesh('hub_kiste', (m) => {
  HK.c(m, '#b48a58', 'plank'); HK.b(m, 0, 0, 0, 0.68, 0.6, 0.68, 0.02);
  HK.c(m, '#7a5230', 'wood');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) HK.b(m, sx * 0.33, 0, sz * 0.33, 0.07, 0.62, 0.07);
  for (const y of [0.0, 0.56]) { for (const s of [-1, 1]) { HK.b(m, 0, y, s * 0.33, 0.7, 0.07, 0.07); HK.b(m, s * 0.33, y, 0, 0.07, 0.07, 0.7); } }
  for (const s of [-1, 1]) HK.beamXY(m, -0.3, 0.06, 0.3, 0.54, s * 0.345, 0.07, 0.03);
  m.jitter(0.06, 5).shadeByHeight(0, 0.6, 0.3);
});
regMesh('hub_sack', (m) => {
  HK.c(m, '#cdb488', 'fabric'); m.save().t(0, 0.3, 0); m.sphere(0.28, { seg: 9, rings: 6, sy: 1.15, noise: 0.15, seed: 3 }); m.restore();
  m.save().t(0, 0.58, 0); m.cyl(0.1, 0.13, 0.14, 7, { caps: true }); m.restore();
  HK.c(m, '#7a5a34', 'rope'); m.save().t(0, 0.6, 0); m.torus(0.105, 0.025, 8, 4); m.restore();
  m.jitter(0.05, 2).shadeByHeight(0, 0.7, 0.4);
});
regMesh('hub_saecke', (m) => {
  const one = buildMesh('hub_sack');
  m.save().t(0, 0, 0); m.add(one); m.restore();
  m.save().t(0.48, 0, 0.1).ry(0.6).s(0.9); m.add(one, [0.95, 0.92, 0.85]); m.restore();
  m.save().t(0.2, 0.42, 0.05).rz(1.35).s(0.85); m.add(one, [1.05, 1.0, 0.92]); m.restore();
});
// Zaun (2 m entlang x)
regMesh('hub_zaun', (m) => {
  const r = RNG(5);
  HK.c(m, HUB_COL.holz, 'wood');
  for (const x of [-1, 1]) { m.save().t(x, 0, 0).rz((r() - 0.5) * 0.08); HK.b(m, 0, -0.1, 0, 0.13, 1.1, 0.13); HK.c(m, '#8a6440', 'wood'); m.save().t(0, 1.0, 0); m.cone(0.09, 0.1, 4); m.restore(); HK.c(m, HUB_COL.holz, 'wood'); m.restore(); }
  HK.c(m, '#8a6038', 'wood');
  HK.beamXY(m, -1.05, 0.42, 1.05, 0.45, 0.07, 0.1, 0.06); HK.beamXY(m, -1.05, 0.78, 1.05, 0.76, 0.07, 0.1, 0.06);
  m.jitter(0.06, 7).shadeByHeight(0, 1, 0.3);
});
regMesh('hub_lattenzaun', (m) => {
  HK.c(m, '#e6dcc4', 'wood');
  HK.b(m, 0, 0.18, 0, 2.0, 0.08, 0.05); HK.b(m, 0, 0.58, 0, 2.0, 0.08, 0.05);
  for (let i = 0; i < 9; i++) { const x = -0.92 + i * 0.23, h = 0.8 + Math.sin(i * 1.7) * 0.03; HK.b(m, x, 0, 0.045, 0.1, h, 0.035); m.save().t(x, h, 0.045).rz(Math.PI / 4); m.box(0.07, 0.07, 0.035); m.restore(); }
  m.jitter(0.04, 9).shadeByHeight(0, 0.9, 0.35);
});
// Laternenmast (Licht bei lokal [0.62, 2.12, 0])
HK.lantern = function (m, glow = 1.6) {
  HK.c(m, '#2e2a28', 'metal'); m.save().t(0, 0.26, 0).ry(Math.PI / 4); m.cone(0.2, 0.16, 4); m.restore();
  m.save().t(0, 0.44, 0); m.torus(0.04, 0.012, 6, 3); m.restore();
  HK.b(m, 0, -0.04, 0, 0.26, 0.05, 0.26);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) HK.b(m, sx * 0.11, -0.02, sz * 0.11, 0.025, 0.3, 0.025);
  HK.c(m, HUB_COL.glas, 'glow', glow); HK.b(m, 0, 0, 0, 0.19, 0.25, 0.19);
  HK.c(m, '#fff4c0', -1, glow * 1.3); m.save().t(0, 0.07, 0); m.sphere(0.04, { seg: 5, rings: 3, sy: 1.6 }); m.restore();
};
regMesh('hub_laterne', (m) => {
  HK.c(m, '#8a857c', 'cobble'); HK.b(m, 0, 0, 0, 0.42, 0.32, 0.42, 0.05);
  HK.c(m, '#4e3626', 'wood'); HK.b(m, 0, 0.3, 0, 0.17, 2.4, 0.17, 0.02);
  HK.b(m, 0.3, 2.42, 0, 0.78, 0.1, 0.1); HK.beamXY(m, 0.05, 2.05, 0.4, 2.42, 0, 0.07, 0.07);
  HK.c(m, '#e8b84a', 'gold'); m.save().t(0, 2.7, 0); m.sphere(0.07, { seg: 6, rings: 4 }); m.restore();
  HK.c(m, '#2e2a28', 'metal'); m.save().t(0.62, 2.34, 0); m.cyl(0.01, 0.01, 0.1, 3, { caps: false }); m.restore();
  m.save().t(0.62, 1.95, 0); HK.lantern(m); m.restore();
  m.shadeByHeight(0, 1.2, 0.3);
});
regMesh('hub_laterne_haengend', (m) => { HK.c(m, '#2e2a28', 'metal'); m.save().t(0, 0.42, 0); m.cyl(0.01, 0.01, 0.25, 3, { caps: false }); m.restore(); HK.lantern(m, 1.4); });
regMesh('hub_laterne_wand', (m) => {
  HK.c(m, '#2e2a28', 'metal'); HK.b(m, 0, 0.3, -0.02, 0.12, 0.3, 0.04); HK.beamXY(m, 0, 0.55, 0, 0.55, 0.15, 0.04, 0.3);
  m.save().t(0, 0.1, 0.3); HK.lantern(m, 1.4); m.restore();
});
// Bank mit Lehne
regMesh('hub_bank', (m) => {
  HK.c(m, '#9a6a3e', 'plank');
  for (let i = 0; i < 3; i++) HK.b(m, 0, 0.4, -0.12 + i * 0.13, 1.6, 0.05, 0.12);
  for (let i = 0; i < 2; i++) { m.save().t(0, 0.62 + i * 0.16, -0.24 - i * 0.03).rx(-0.18); m.box(1.6, 0.1, 0.04); m.restore(); }
  HK.c(m, '#6a4628', 'wood');
  for (const x of [-0.65, 0.65]) { HK.b(m, x, 0, 0.12, 0.08, 0.42, 0.08); HK.beamXY(m, x, 0, x, 0.9, -0.24, 0.08, 0.08); m.save().t(x, 0.42, -0.06); m.box(0.08, 0.06, 0.44); m.restore(); m.save().t(x, 0.62, -0.02); m.box(0.07, 0.05, 0.42); m.restore(); HK.b(m, x, 0.42, 0.14, 0.06, 0.2, 0.06); }
  m.jitter(0.05, 4).shadeByHeight(0, 0.9, 0.3);
});
// Sitzstamm (Baumstamm als Sitz)
regMesh('hub_sitzstamm', (m) => {
  HK.c(m, '#5e4430', 'bark'); m.save().t(-0.75, 0.21, 0).rz(-Math.PI / 2); m.cyl(0.22, 0.2, 1.5, 9, { caps: false, noise: 0.12, rings: 2, seed: 4 }); m.restore();
  HK.c(m, '#c89a62', 'wood'); for (const [x, r, s] of [[-0.75, 0.22, -1], [0.75, 0.2, 1]]) { m.save().t(x, 0.21, 0).rz(s * Math.PI / 2); m.disc(r, 9); m.restore(); }
  HK.c(m, '#a0784a', 'plank'); HK.b(m, 0, 0.37, 0, 1.2, 0.06, 0.24);
  m.shadeByHeight(0, 0.45, 0.4);
});
// Banner am Mast (Stoff mit Wind, Wappen: Sonne/Leuchtfeuer)
HK.emblem = function (m, s, col, em = 0.4) {
  const pts = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, rr = i % 2 ? s * 0.55 : s; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  HK.c(m, col, 'gold', em); m.extrude(pts, 0.02);
  HK.c(m, '#fff0b0', -1, em * 1.5); m.save().t(0, 0, 0.012); m.disc(0.001, 3); m.restore(); m.save().rx(Math.PI / 2); m.cyl(s * 0.38, s * 0.38, 0.05, 10, { caps: true }); m.restore();
};
[['blau', '#2f4f9a', '#e8b84a'], ['rot', '#a8322e', '#f0c860'], ['gruen', '#2f7a4a', '#f0d070']].forEach(([n, c1, c2]) => regMesh('hub_banner_' + n, (m) => {
  HK.c(m, '#4a3626', 'wood'); m.cyl(0.06, 0.045, 4.2, 7, { caps: true });
  HK.c(m, '#8a857c', 'cobble'); HK.b(m, 0, 0, 0, 0.36, 0.22, 0.36, 0.04);
  HK.c(m, '#3a3a40', 'metal'); m.save().t(0, 3.95, 0); m.rz(Math.PI / 2).t(0, -0.55, 0); m.cyl(0.03, 0.03, 1.1, 5); m.restore();
  HK.c(m, HUB_COL.gold, 'gold', 0.1); m.save().t(0, 4.2, 0); m.sphere(0.09, { seg: 7, rings: 5 }); m.restore(); m.save().t(0, 4.28, 0); m.cone(0.05, 0.18, 6); m.restore();
  m.save().t(0, 3.92, 0.035); HK.cloth(m, 0.95, 1.8, { col: c1, stripe: [c1, c1, c1, c1], tail: 'schwalbe', rows: 5, colsN: 4, windK: 1.0 }); m.restore();
  HK.c(m, c2, 'cloth'); m.save().t(0, 3.75, 0.04); m.box(0.95, 0.1, 0.02); m.restore();
  m.save().t(0, 3.0, 0.06); HK.emblem(m, 0.24, c2, 0.25); m.restore();
  m.save().t(0, 3.0, 0.01).ry(Math.PI); HK.emblem(m, 0.24, c2, 0.25); m.restore();
}));
// Wegweiser
regMesh('hub_wegweiser', (m) => {
  HK.c(m, '#5a3e28', 'wood'); HK.b(m, 0, 0, 0, 0.14, 2.3, 0.14, 0.02);
  HK.c(m, '#3a3a40', 'metal'); m.save().t(0, 2.3, 0).ry(Math.PI / 4); m.cone(0.16, 0.18, 4); m.restore();
  [['#b88a50', 1.95, 0.3], ['#9a7a4a', 1.6, 2.2], ['#a88050', 1.25, -1.9]].forEach(([c, y, a]) => {
    HK.c(m, c, 'plank'); m.save().t(0, y, 0).ry(a); m.t(0.42, 0, 0.08); m.extrude([[-0.45, -0.11], [0.32, -0.11], [0.48, 0], [0.32, 0.11], [-0.45, 0.11]], 0.05);
    HK.c(m, '#4a3626', -1); m.save().t(-0.05, 0, 0.03); m.box(0.5, 0.025, 0.01); m.restore(); m.restore();
  });
  m.shadeByHeight(0, 1.2, 0.3);
});
// Handkarren mit Ladung
regMesh('hub_karren', (m) => {
  HK.c(m, '#9a6a3e', 'plank'); HK.b(m, 0, 0.55, 0, 1.3, 0.08, 0.95, 0.01);
  for (const s of [-1, 1]) { HK.b(m, 0, 0.6, s * 0.46, 1.3, 0.3, 0.05); HK.b(m, s * 0.63, 0.6, 0, 0.05, 0.3, 0.95); }
  HK.c(m, '#6a4628', 'wood'); for (const s of [-1, 1]) HK.beam(m, [0.6, 0.6, s * 0.35], [1.75, 0.35, s * 0.32], 0.07);
  for (const s of [-1, 1]) {
    m.save().t(-0.15, 0.42, s * 0.55).rx(Math.PI / 2).t(0, -0.04, 0);
    HK.c(m, '#5a3e28', 'wood'); m.torus(0.38, 0.045, 14, 4); m.cyl(0.08, 0.08, 0.09, 8);
    for (let k = 0; k < 6; k++) { m.save().ry(k / 6 * TAU).t(0.2, 0.045, 0); m.box(0.36, 0.035, 0.035); m.restore(); }
    HK.c(m, '#3a3a40', 'metal'); m.torus(0.4, 0.02, 14, 3);
    m.restore();
  }
  HK.c(m, '#3a3a40', 'metal'); m.save().t(-0.15, 0.42, -0.6).rx(Math.PI / 2); m.cyl(0.03, 0.03, 1.2, 5); m.restore();
  HK.c(m, '#6a4628', 'wood'); HK.b(m, -0.5, 0, 0, 0.07, 0.55, 0.07);
  const sack = buildMesh('hub_sack'); m.save().t(-0.25, 0.62, 0.15).ry(0.4).s(0.8); m.add(sack); m.restore(); m.save().t(0.25, 0.62, -0.15).rz(0.3).s(0.75); m.add(sack, [0.9, 0.95, 0.9]); m.restore();
  HK.c(m, '#d8b860', 'thatch'); HK.b(m, 0.25, 0.63, 0.22, 0.5, 0.3, 0.4, 0.06);
  m.jitter(0.05, 8).shadeByHeight(0, 1, 0.3);
});
// Heu
regMesh('hub_heu', (m) => { HK.c(m, '#d8b860', 'thatch'); HK.b(m, 0, 0, 0, 1.1, 0.55, 0.65, 0.08); HK.c(m, '#8a6a3a', 'rope'); for (const x of [-0.25, 0.25]) { HK.b(m, x, -0.005, 0, 0.04, 0.565, 0.665); } m.jitter(0.06, 1).shadeByHeight(0, 0.6, 0.35); });
regMesh('hub_heurolle', (m) => { HK.c(m, '#d4b058', 'thatch'); m.save().t(-0.55, 0.55, 0).rz(-Math.PI / 2); m.cyl(0.55, 0.55, 1.1, 12, { caps: true }); m.restore(); HK.c(m, '#c4a04a', 'thatch'); for (const x of [-0.56, 0.56]) { m.save().t(x, 0.55, 0).rz(Math.PI / 2); m.torus(0.3, 0.06, 10, 3); m.restore(); } m.jitter(0.07, 3).shadeByHeight(0, 1.1, 0.35); });
// Holzstapel
regMesh('hub_holzstapel', (m) => {
  const rows = [[5, 0.12], [4, 0.33], [3, 0.53], [2, 0.72]];
  rows.forEach(([n, y], j) => { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.23; const rr = 0.1 + hash3(i, j, 3) * 0.02; HK.c(m, HK.shade('#5e4430', 0.9 + hash3(i, j, 1) * 0.2), 'bark'); m.save().t(x, y, -0.5).rx(Math.PI / 2); m.cyl(rr, rr, 1.0, 7, { caps: false }); m.restore(); HK.c(m, HK.shade('#d0a06a', 0.9 + hash3(i, j, 2) * 0.15), 'wood'); for (const z of [-0.5, 0.5]) { m.save().t(x, y, z).rx(Math.PI / 2); m.disc(rr, 7); m.restore(); } } });
  m.shadeByHeight(0, 0.9, 0.35);
});
// Blumenkasten (für Fenster)
regMesh('hub_blumenkasten', (m) => {
  HK.c(m, '#7a5232', 'plank'); HK.b(m, 0, 0, 0, 0.9, 0.2, 0.22, 0.01);
  HK.c(m, '#4a3322', 'dirt'); HK.b(m, 0, 0.19, 0, 0.84, 0.02, 0.17);
  const r = RNG(9);
  for (let i = 0; i < 8; i++) { const x = -0.36 + i * 0.1 + r() * 0.04; m.color('#4f9a3a', 0).mat('leaf'); m.save().t(x, 0.2, (r() - 0.5) * 0.1).ry(r() * TAU); m.blade(0.08, 0.18, 0.06); m.restore(); }
  for (let i = 0; i < 7; i++) { const x = -0.34 + i * 0.11; HK.c(m, ['#ff5a6a', '#ffd040', '#ffffff', '#c870ff'][i % 4], 'leaf', 0.05); m.save().t(x, 0.27 + (i % 2) * 0.05, (i % 3 - 1) * 0.04); m.sphere(0.055, { seg: 5, rings: 3 }); m.restore(); }
  m.wind(0);
});
// Tontöpfe mit Pflanzen
regMesh('hub_toepfe', (m) => {
  [[0, 0, 0.22, '#c86a3e'], [0.35, 0.1, 0.16, '#b85a34'], [0.12, 0.32, 0.13, '#d47a48']].forEach(([x, z, s, c], i) => {
    HK.c(m, c, 'smooth'); m.save().t(x, 0, z); m.lathe([[s * 0.7, 0], [s * 0.85, s * 0.9], [s, s * 1.2], [s * 1.05, s * 1.3], [s * 0.9, s * 1.3]], 10);
    HK.c(m, '#3e2c20', 'dirt'); m.t(0, s * 1.2, 0); m.disc(s * 0.9, 10);
    m.color(i === 1 ? '#5a9a3a' : '#4a8a34', 0).mat('leaf'); m.foliage(s * 1.1, 6, { seed: i + 3, size: s * 1.2, wind: 0.5 });
    if (i !== 1) { HK.c(m, i ? '#ff7aa8' : '#ff4a4a', 'leaf'); for (let k = 0; k < 4; k++) { m.save().t(Math.cos(k * 1.6) * s * 0.6, s * 0.7, Math.sin(k * 1.6) * s * 0.6); m.sphere(0.04, { seg: 4, rings: 3 }); m.restore(); } }
    m.restore();
  });
});
// Vogelscheuche
regMesh('hub_vogelscheuche', (m) => {
  HK.c(m, '#6a4a2e', 'wood'); m.cyl(0.05, 0.045, 2.1, 6); HK.b(m, 0, 1.45, 0, 1.6, 0.08, 0.08);
  HK.c(m, '#4a6a9a', 'cloth'); HK.b(m, 0, 0.95, 0, 0.62, 0.62, 0.3, 0.06); for (const s of [-1, 1]) { m.save().t(s * 0.5, 1.45, 0).rz(Math.PI / 2); m.cyl(0.12, 0.1, 0.42, 7, { caps: false }); m.restore(); }
  HK.c(m, '#b0482e', 'fabric'); HK.b(m, 0.12, 1.15, 0.155, 0.16, 0.16, 0.01);
  HK.c(m, '#e0c060', 'thatch'); for (const s of [-1, 1]) { m.save().t(s * 0.8, 1.45, 0).rz(s * Math.PI / 2); for (let k = 0; k < 4; k++) { m.save().ry(k * 1.6); m.blade(0.1, 0.18, 0.04); m.restore(); } m.restore(); }
  for (let k = 0; k < 6; k++) { m.save().t(-0.2 + k * 0.08, 0.66, 0.1).rx(Math.PI); m.blade(0.08, 0.2, 0.03); m.restore(); }
  HK.c(m, '#d8c49a', 'fabric'); m.save().t(0, 1.82, 0); m.sphere(0.24, { seg: 8, rings: 6, sy: 1.05 }); m.restore();
  HK.c(m, '#2a2020', -1); for (const s of [-1, 1]) HK.b(m, s * 0.08, 1.85, 0.22, 0.06, 0.06, 0.03); HK.b(m, 0, 1.72, 0.22, 0.16, 0.02, 0.02);
  HK.c(m, '#c8a050', 'thatch'); m.save().t(0, 1.98, 0); m.cyl(0.42, 0.4, 0.04, 12); m.cone(0.22, 0.34, 10); m.restore();
  HK.c(m, '#a03a2a', 'cloth'); m.save().t(0, 2.03, 0); m.cyl(0.215, 0.2, 0.06, 10, { caps: false }); m.restore();
  m.jitter(0.05, 3);
});
// Bienenkorb
regMesh('hub_bienenkorb', (m) => {
  HK.c(m, '#6a4a2e', 'wood'); HK.b(m, 0, 0, 0, 0.7, 0.55, 0.7, 0.02); HK.c(m, '#8a6440', 'plank'); HK.b(m, 0, 0.55, 0, 0.8, 0.05, 0.8);
  HK.c(m, '#d4aa58', 'wicker'); m.save().t(0, 0.6, 0); const p = []; for (let i = 0; i <= 6; i++) { const t = i / 6; p.push([0.32 * Math.cos(t * Math.PI / 2 * 0.95) + 0.02, t * 0.62]); } m.lathe(p, 12);
  for (let i = 1; i < 6; i++) { const t = i / 6; m.save().t(0, t * 0.62, 0); m.torus(0.32 * Math.cos(t * Math.PI / 2 * 0.95) + 0.025, 0.02, 12, 3); m.restore(); }
  HK.c(m, '#2a2018', -1); m.save().t(0, 0.04, 0.3); m.box(0.12, 0.08, 0.04); m.restore(); m.restore();
});
// Ruderboot (liegt auf y=0 Wasserlinie)
regMesh('hub_boot', (m) => {
  HK.c(m, '#8a5a32', 'plank');
  m.save().t(0, 0.32, 0).s(0.62, -0.42, 1.55); m.sphere(1, { seg: 14, rings: 5, hemi: true }); m.restore();
  HK.c(m, '#5a3a22', 'wood'); m.save().t(0, 0.32, 0).s(0.62, 1, 1.55); m.torus(1, 0.04, 20, 4); m.restore();
  HK.c(m, '#a0744a', 'plank'); for (const z of [-0.5, 0.35]) HK.b(m, 0, 0.18, z, 1.05, 0.05, 0.24);
  HK.c(m, '#3a7ab0', 'smooth'); HK.b(m, 0, 0.28, 0, 0.1, 0.02, 0.02);
  HK.c(m, '#b08a5a', 'wood'); for (const s of [-1, 1]) { HK.beam(m, [s * 0.45, 0.34, -0.1], [s * 1.3, 0.05, 0.6], 0.04); m.save().t(s * 1.3, 0.05, 0.6).ry(s * 0.6); m.box(0.04, 0.02, 0.4); m.restore(); }
  m.jitter(0.05, 3).shadeByHeight(-0.1, 0.4, 0.4);
});
// Tisch und Hocker
regMesh('hub_tisch', (m) => { HK.c(m, '#9a6a3e', 'plank'); HK.b(m, 0, 0.72, 0, 1.4, 0.07, 0.8, 0.015); HK.c(m, '#6a4628', 'wood'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) HK.b(m, sx * 0.6, 0, sz * 0.32, 0.08, 0.72, 0.08); HK.b(m, 0, 0.2, 0, 1.2, 0.06, 0.06); m.shadeByHeight(0, 0.8, 0.3); });
regMesh('hub_hocker', (m) => { HK.c(m, '#5e4430', 'bark'); m.cyl(0.2, 0.18, 0.4, 8, { caps: false }); HK.c(m, '#c89a62', 'wood'); m.save().t(0, 0.4, 0); m.disc(0.18, 8); m.restore(); });
// Feuerstelle (Flammen kommen dynamisch dazu)
regMesh('hub_feuerstelle', (m) => {
  HK.stoneRing(m, 0.62, 10, 0.2, 31);
  HK.c(m, '#2a2422', 'dirt'); m.save().t(0, 0.02, 0); m.disc(0.55, 10); m.restore();
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; HK.c(m, '#4a3424', 'bark'); HK.beam(m, [Math.cos(a) * 0.45, 0.05, Math.sin(a) * 0.45], [Math.cos(a) * 0.05, 0.32, Math.sin(a) * 0.05], 0.09); }
  HK.c(m, '#ff7a2a', 'lava', 1.2); for (let i = 0; i < 5; i++) { m.save().t(Math.cos(i * 1.3) * 0.15, 0.06, Math.sin(i * 1.3) * 0.15); m.rock(0.08, { seed: i, seg: 5, rings: 3 }); m.restore(); }
});
// Kleines Abenteurerzelt (offen nach +z)
regMesh('hub_zelt', (m) => {
  const w = 2.0, h = 1.6, d = 2.4, a = Math.atan2(h, w / 2), L = Math.hypot(h, w / 2);
  for (const s of [-1, 1]) { HK.c(m, s < 0 ? '#d8ccb0' : '#cfc2a4', 'fabric'); m.save().t(s * w / 4, h / 2, 0).rz(-s * (Math.PI / 2 - a)); m.box(0.04, L, d, {}); m.restore(); }
  HK.c(m, '#a8322e', 'fabric'); for (const s of [-1, 1]) { m.save().t(s * w / 4 * 1.01, h / 2, 0).rz(-s * (Math.PI / 2 - a)); m.box(0.045, L * 0.12, d * 1.001); m.restore(); }
  HK.c(m, '#d0c4a6', 'fabric'); m.save().t(0, 0, -d / 2); m.extrude([[-w / 2, 0], [w / 2, 0], [0, h]], 0.03); m.restore();
  for (const s of [-1, 1]) { HK.c(m, '#d8ccb0', 'fabric'); m.save().t(s * 0.62, 0, d / 2 + 0.25).ry(s * 0.9); m.extrude([[0, 0], [s * 0.55, 0], [0, h * 0.95]], 0.03); m.restore(); }
  HK.c(m, '#6a4628', 'wood'); for (const z of [-d / 2 - 0.05, d / 2 + 0.05]) HK.b(m, 0, 0, z, 0.06, h + 0.15, 0.06); HK.b(m, 0, h + 0.02, 0, 0.06, 0.06, d + 0.2);
  HK.c(m, '#b8a888', 'rope'); for (const s of [-1, 1]) for (const z of [-d / 2 - 0.05, d / 2 + 0.05]) HK.beam(m, [0, h + 0.1, z], [s * 0.9, 0.02, z + Math.sign(z) * 0.6], 0.015);
  HK.c(m, '#5a6a8a', 'fabric'); HK.b(m, 0, 0.01, -0.1, 0.8, 0.08, 1.7, 0.03); HK.c(m, '#d8d0c0', 'fabric'); HK.b(m, 0, 0.06, -0.85, 0.5, 0.1, 0.25, 0.04);
  m.jitter(0.04, 2).shadeByHeight(0, h, 0.35);
});
// Menhir mit Runen
regMesh('hub_menhir', (m) => {
  HK.c(m, '#8a8a92', 'stone'); m.save().s(0.55, 1, 0.45); m.rock(1.0, { seed: 21, sy: 2.4, noise: 0.3, seg: 7, rings: 6 }); m.restore();
  HK.c(m, '#7ad8ff', 'rune', 1.1); for (let i = 0; i < 4; i++) { const y = 0.6 + i * 0.45; HK.b(m, 0, y, 0.38 - i * 0.05, 0.22, 0.04, 0.03); HK.b(m, (i % 2 ? 0.07 : -0.07), y - 0.12, 0.39 - i * 0.05, 0.04, 0.18, 0.03); }
  HK.c(m, '#6a9a44', 'moss'); m.save().t(0.05, 0.12, 0); m.sphere(0.42, { seg: 7, rings: 3, hemi: true, sy: 0.4, noise: 0.3, seed: 2 }); m.restore();
});
// Wassertrog
regMesh('hub_trog', (m) => { HK.c(m, '#7a5232', 'plank'); HK.b(m, 0, 0.1, 0, 1.6, 0.35, 0.55, 0.02); HK.c(m, '#2f6a9a', 'smooth', 0.1); HK.b(m, 0, 0.4, 0, 1.5, 0.02, 0.45); HK.c(m, '#5a3a22', 'wood'); for (const x of [-0.65, 0.65]) HK.b(m, x, 0, 0, 0.1, 0.12, 0.6); });
// Zielscheibe auf Gestell (Front +z)
regMesh('hub_zielscheibe', (m) => {
  HK.c(m, '#6a4628', 'wood'); for (const s of [-1, 1]) HK.beam(m, [s * 0.5, 0, 0.15], [s * 0.2, 1.7, 0], 0.07); HK.beam(m, [0, 0, -0.6], [0, 1.5, 0], 0.07);
  m.save().t(0, 1.15, 0.05).rx(Math.PI / 2 - 0.12);
  HK.c(m, '#d8b860', 'thatch'); m.cyl(0.6, 0.6, 0.18, 16);
  [[0.56, '#f0ead8'], [0.44, '#c03a2e'], [0.32, '#f0ead8'], [0.2, '#3a6ac8'], [0.09, '#f0c040']].forEach(([r, c], i) => { HK.c(m, c, 'cloth'); m.save().t(0, 0.185 + i * 0.002, 0); m.disc(r, 16); m.restore(); });
  HK.c(m, '#8a6a4a', 'wood'); for (let k = 0; k < 3; k++) { m.save().t(Math.cos(k * 2.2) * 0.2, 0.18, Math.sin(k * 2.2) * 0.18).rx(-0.1 * k); m.cyl(0.012, 0.012, 0.45, 4); HK.c(m, '#f0f0f0', 'feather'); m.t(0, 0.35, 0); m.card(0.06, 0.1); m.ry(Math.PI / 2); m.card(0.06, 0.1); HK.c(m, '#8a6a4a', 'wood'); m.restore(); }
  m.restore();
});
// Waffenständer (Front +z)
regMesh('hub_waffenstaender', (m) => {
  HK.c(m, '#6a4628', 'wood');
  for (const x of [-0.8, 0.8]) { HK.b(m, x, 0, 0, 0.1, 1.4, 0.1); HK.b(m, x, 0, 0, 0.12, 0.08, 0.6); }
  HK.b(m, 0, 1.25, 0, 1.7, 0.08, 0.1); HK.b(m, 0, 0.3, 0.05, 1.7, 0.06, 0.25);
  const sword = (x, c, rot) => { m.save().t(x, 0.32, 0.12).rz(rot).rx(-0.12); HK.c(m, '#c8ccd4', 'metal'); HK.b(m, 0, 0.3, 0, 0.07, 0.9, 0.02); m.save().t(0, 1.2, 0).rz(Math.PI / 4); m.box(0.05, 0.05, 0.021); m.restore(); HK.c(m, '#6a5a3a', 'metal'); HK.b(m, 0, 0.2, 0, 0.26, 0.05, 0.05); HK.c(m, c, 'leather'); HK.b(m, 0, 0, 0, 0.045, 0.2, 0.045); HK.c(m, HUB_COL.messing, 'gold'); m.save().t(0, -0.01, 0); m.sphere(0.04, { seg: 5, rings: 3 }); m.restore(); m.restore(); };
  sword(-0.55, '#5a3020', 0.05); sword(-0.3, '#2a3a6a', -0.04); sword(-0.08, '#6a2020', 0.03);
  m.save().t(0.25, 0.32, 0.12).rz(-0.05); HK.c(m, '#7a5232', 'wood'); m.cyl(0.025, 0.025, 1.15, 5); HK.c(m, '#b8bcc4', 'metal'); m.save().t(0.0, 0.95, 0); m.extrude([[0, 0.2], [0.18, 0.12], [0.2, -0.08], [0, -0.02]], 0.03); m.restore(); m.restore();
  for (const [x, h] of [[0.5, 1.75], [0.65, 1.85]]) { m.save().t(x, 0.32, 0.12).rz(-0.08); HK.c(m, '#8a6440', 'wood'); m.cyl(0.02, 0.02, h, 5); HK.c(m, '#c8ccd4', 'metal'); m.t(0, h, 0); m.cone(0.045, 0.22, 5); m.restore(); }
  m.jitter(0.04, 6);
});
// Rundschild (Front +z)
regMesh('hub_rundschild', (m) => {
  m.save().rx(Math.PI / 2);
  HK.c(m, '#3c5ea8', 'wood'); m.cyl(0.4, 0.4, 0.05, 14);
  HK.c(m, '#e8d8b0', 'wood'); for (let k = 0; k < 4; k++) { m.save().t(0, 0.052, 0).ry(k * Math.PI / 2 + 0.785); m.t(0.2, 0, 0); m.box(0.4, 0.004, 0.12); m.restore(); }
  HK.c(m, '#5a5a62', 'metal'); m.save().t(0, 0.05, 0); m.torus(0.39, 0.025, 16, 4); m.sphere(0.09, { seg: 8, rings: 4, hemi: true, sy: 0.7 }); m.restore();
  m.restore();
});
// Kohlehaufen
regMesh('hub_kohlen', (m) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, d = (i % 3) * 0.15; HK.c(m, HK.shade('#2e2a2a', 0.8 + (i % 4) * 0.12), 'stone'); m.save().t(Math.cos(a) * d, 0.06 + (i < 3 ? 0.12 : 0), Math.sin(a) * d); m.rock(0.13, { seed: 500 + i, sy: 0.8 }); m.restore(); } });
// Bücherstapel
for (let v = 0; v < 3; v++) regMesh('hub_buecher' + v, (m) => {
  const r = RNG(600 + v), cols = ['#7a2a2a', '#2a4a7a', '#2f6a3a', '#6a3a7a', '#8a6a2a', '#3a3a3a'];
  let y = 0; const n = 3 + v * 2;
  for (let i = 0; i < n; i++) {
    const w = 0.3 + r() * 0.12, d = 0.22 + r() * 0.08, h = 0.05 + r() * 0.05, a = (r() - 0.5) * 0.6;
    m.save().t((r() - 0.5) * 0.05, y, (r() - 0.5) * 0.05).ry(a);
    HK.c(m, cols[(i + v) % cols.length], 'leather'); HK.b(m, 0, 0, 0, w, h, d, 0.008);
    HK.c(m, '#efe4c8', 'paper'); HK.b(m, 0.012, h * 0.15, 0, w - 0.02, h * 0.7, d + 0.004);
    HK.c(m, HUB_COL.messing, 'gold'); HK.b(m, -w / 2 + 0.03, h * 0.3, 0, 0.015, h * 0.42, d + 0.006);
    m.restore(); y += h;
  }
});
// Lesepult mit offenem Buch und Kerze (Front +z)
regMesh('hub_pult', (m) => {
  HK.c(m, '#5a3a24', 'wood');
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; HK.beam(m, [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [0, 0.35, 0], 0.06); }
  m.cyl(0.06, 0.05, 1.0, 7);
  m.save().t(0, 1.05, 0).rx(0.45); HK.b(m, 0, -0.03, 0, 0.62, 0.05, 0.46, 0.01);
  for (const s of [-1, 1]) { HK.c(m, '#f4ead0', 'paper', 0.12); m.save().t(s * 0.14, 0.03, 0).rz(-s * 0.08); m.box(0.27, 0.025, 0.36); m.restore(); }
  HK.c(m, '#6a2a2a', 'leather'); HK.b(m, 0, 0, 0, 0.6, 0.02, 0.4);
  HK.c(m, '#3a3040', -1); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) HK.b(m, s * 0.14, 0.045, -0.12 + i * 0.055, 0.2, 0.004, 0.012);
  HK.c(m, '#e8b84a', 'gold', 0.3); HK.b(m, 0, 0.03, 0.02, 0.02, 0.01, 0.38);
  m.restore();
  HK.c(m, '#f4f0e0', 'smooth'); m.save().t(0.36, 0.95, -0.1); m.cyl(0.035, 0.035, 0.2, 6); HK.c(m, '#ffd070', -1, 2.2); m.t(0, 0.2, 0); m.sphere(0.03, { seg: 5, rings: 3, sy: 1.8 }); m.restore();
  HK.c(m, '#8a8a90', 'metal'); m.save().t(0.36, 0.93, -0.1); m.cyl(0.07, 0.07, 0.02, 8); m.restore();
});
// Kristallgruppe (leuchtend)
[['', '#7ad8ff'], ['_violett', '#c08aff']].forEach(([s, c]) => regMesh('hub_kristall' + s, (m) => {
  HK.c(m, '#6a6a78', 'stone'); m.rock(0.35, { seed: 9, sy: 0.5 });
  [[0, 0, 0, 0.13, 0.9], [0.18, 0.1, 0.4, 0.08, 0.55], [-0.15, -0.05, -0.35, 0.09, 0.62], [0.05, 0.16, -0.2, 0.06, 0.4]].forEach(([x, z, tilt, r, h], i) => {
    HK.c(m, i ? c : '#ffffff', 'crystal', i ? 0.9 : 0.6); if (i === 0) m.color(c, 1.0);
    m.save().t(x, 0.12, z).rz(tilt).rx(tilt * 0.5); m.crystal(r, h); m.restore();
  });
}));
// Teleskop (Messing)
regMesh('hub_teleskop', (m) => {
  HK.c(m, '#5a3a24', 'wood'); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; HK.beam(m, [Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4], [0, 1.1, 0], 0.045); }
  HK.c(m, HUB_COL.messing, 'gold', 0.05); m.save().t(0, 1.15, 0).rx(-0.9); m.t(0, -0.4, 0); m.cyl(0.07, 0.05, 1.1, 10); m.t(0, 1.1, 0); m.cyl(0.08, 0.08, 0.08, 10); m.restore();
});
// Apfelkiste (offen)
regMesh('hub_apfelkiste', (m) => {
  HK.c(m, '#a07a4a', 'plank'); HK.b(m, 0, 0, 0, 0.7, 0.32, 0.5, 0.01);
  const r = RNG(12); for (let i = 0; i < 12; i++) { const x = -0.26 + (i % 4) * 0.17 + (r() - 0.5) * 0.03, z = -0.15 + Math.floor(i / 4) * 0.15; HK.c(m, r() < 0.75 ? '#d8302a' : '#8ac83a', 'smooth'); m.save().t(x, 0.36 + r() * 0.03, z); m.sphere(0.075, { seg: 6, rings: 4 }); m.restore(); }
});
regMesh('hub_brotkorb', (m) => {
  HK.c(m, '#b8884a', 'wicker'); m.lathe([[0.22, 0], [0.3, 0.12], [0.34, 0.22], [0.3, 0.22]], 12); m.save().t(0, 0.02, 0); m.disc(0.22, 10); m.restore();
  for (let i = 0; i < 4; i++) { HK.c(m, i % 2 ? '#c8883a' : '#b07028', 'smooth'); m.save().t(Math.cos(i * 1.6) * 0.12, 0.24, Math.sin(i * 1.6) * 0.1).ry(i * 1.6).rz(Math.PI / 2); m.capsule(0.07, 0.28, 7); m.restore(); }
});
regMesh('hub_kaese', (m) => { for (let i = 0; i < 3; i++) { HK.c(m, '#e8c040', 'smooth'); m.save().t(i === 2 ? 0.08 : (i - 0.5) * 0.36, i === 2 ? 0.14 : 0, 0); m.cyl(0.17, 0.17, 0.13, 12); HK.c(m, '#c89a2a', 'smooth'); m.cyl(0.175, 0.175, 0.02, 12, { caps: false }); m.restore(); } });
regMesh('hub_traenke', (m) => {
  HK.c(m, '#7a5232', 'plank'); HK.b(m, 0, 0, 0, 0.8, 0.04, 0.24);
  [['#ff4a5a', 0.2], ['#4ab0ff', 0.17], ['#6aff6a', 0.22], ['#ffb03a', 0.16], ['#c06aff', 0.19]].forEach(([c, h], i) => {
    const x = -0.32 + i * 0.16; m.save().t(x, 0.04, 0);
    HK.c(m, c, 'crystal', 0.55); m.lathe([[0.04, 0], [0.06, 0.03], [0.065, h * 0.55], [0.03, h * 0.8], [0.022, h]], 8);
    HK.c(m, '#8a6440', 'wood'); m.t(0, h, 0); m.cyl(0.022, 0.026, 0.04, 6); m.restore();
  });
});
regMesh('hub_stoffballen', (m) => { ['#a83a3a', '#3a6aa8', '#e0c050', '#4a8a4a'].forEach((c, i) => { HK.c(m, c, 'fabric'); m.save().t(-0.45, 0.1 + (i > 2 ? 0.2 : 0), -0.22 + (i % 3) * 0.22).rz(-Math.PI / 2); m.cyl(0.1, 0.1, 0.9, 10); m.restore(); }); });
regMesh('hub_kuerbisse', (m) => {
  [[0, 0, 0.26], [0.38, 0.1, 0.2], [-0.1, 0.36, 0.17]].forEach(([x, z, s], i) => {
    HK.c(m, i === 2 ? '#e8b030' : '#e07820', 'smooth'); m.save().t(x, s * 0.75, z);
    const p = []; for (let k = 0; k <= 6; k++) { const t = k / 6; p.push([Math.sin(t * Math.PI) * s * 1.15 + 0.01, (t - 0.5) * s * 1.5]); }
    for (let k = 0; k < 6; k++) { m.save().ry(k / 6 * TAU).t(s * 0.22, 0, 0).s(0.6, 1, 0.8); m.lathe(p, 5); m.restore(); }
    HK.c(m, '#4a6a2a', 'wood'); m.t(0, s * 0.7, 0); m.cyl(0.03, 0.02, 0.1, 5); m.restore();
  });
});
// Hochbeete (2.4 x 1.0) mit Pflanzen
HK.bed = function (m, kind, seed) {
  HK.c(m, '#7a5232', 'plank'); for (const s of [-1, 1]) { HK.b(m, 0, 0, s * 0.48, 2.4, 0.3, 0.06); HK.b(m, s * 1.17, 0, 0, 0.06, 0.3, 1.0); }
  HK.c(m, '#4a3324', 'dirt'); HK.b(m, 0, 0, 0, 2.3, 0.28, 0.9);
  const r = RNG(seed);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) {
    const x = -0.95 + i * 0.27 + (r() - 0.5) * 0.05, z = (j - 0.5) * 0.45 + (r() - 0.5) * 0.05, y = 0.28;
    m.save().t(x, y, z).ry(r() * TAU);
    if (kind === 'kohl') { HK.c(m, j ? '#6aa84a' : '#5a9a44', 'leaf'); m.sphere(0.12, { seg: 6, rings: 4, sy: 0.85, noise: 0.25, seed: i }); m.color('#7cba58', 0); m.foliage(0.13, 4, { seed: i + j, size: 0.14, wind: 0.2 }); }
    else if (kind === 'karotte') { m.color('#5aa040', 0).mat('leaf'); for (let k = 0; k < 4; k++) { m.save().ry(k * 1.6); m.blade(0.06, 0.25, 0.08); m.restore(); } HK.c(m, '#f08a2a', 'smooth'); m.save().t(0, 0.02, 0); m.sphere(0.04, { seg: 5, rings: 2, hemi: true }); m.restore(); }
    else if (kind === 'salat') { m.color(i % 2 ? '#9ad05a' : '#7ec04a', 0).mat('leaf'); m.foliage(0.12, 6, { seed: i * 3 + j, size: 0.15, wind: 0.2 }); m.sphere(0.08, { seg: 5, rings: 3, sy: 0.7 }); }
    else if (kind === 'kuerbis') { if ((i + j) % 2 === 0) { HK.c(m, '#e07820', 'smooth'); m.save().t(0, 0.1, 0); m.sphere(0.14, { seg: 8, rings: 5, sy: 0.75 }); m.restore(); } m.color('#4a8a34', 0).mat('leaf'); m.foliage(0.14, 4, { seed: i + j * 7, size: 0.18, wind: 0.3 }); }
    else if (kind === 'bohnen') { if (j === 0 && i % 2 === 0) { HK.c(m, '#8a6a4a', 'wood'); m.save().t(0, 0, 0.22); m.cyl(0.015, 0.012, 1.2, 4); m.color('#4a9a3a', 0).mat('leaf'); for (let k = 0; k < 4; k++) { m.save().t(0, 0.25 + k * 0.25, 0); m.foliage(0.1, 3, { seed: i + k, size: 0.14, wind: 0.5 }); m.restore(); } m.restore(); } }
    m.restore();
  }
  m.jitter(0.05, seed);
};
['kohl', 'karotte', 'salat', 'kuerbis', 'bohnen'].forEach((k, i) => regMesh('hub_beet_' + k, (m) => HK.bed(m, k, 700 + i)));
regMesh('hub_sonnenblume', (m) => {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.3, z = (i % 2) * 0.15, h = 1.4 + i * 0.25;
    HK.c(m, '#5a8a34', 'leaf'); m.save().t(x, 0, z); m.cyl(0.025, 0.02, h, 5, { caps: false });
    for (let k = 0; k < 2; k++) { m.save().t(0, h * (0.35 + k * 0.25), 0).ry(k * 2.5).rx(-0.8); m.card(0.16, 0.24, { bend: 0.06, windTop: 0.4 }); m.restore(); }
    m.wind(0.25); m.t(0, h, 0).rx(0.5);
    HK.c(m, '#f8c820', 'leaf', 0.05); for (let k = 0; k < 10; k++) { m.save().ry(k / 10 * TAU).rx(-Math.PI / 2 + 0.2); m.t(0, 0.06, 0); m.card(0.07, 0.15, { windTop: 0.25 }); m.restore(); }
    HK.c(m, '#5a3a1a', 'wicker'); m.save().rx(Math.PI / 2).t(0, -0.02, 0); m.cyl(0.08, 0.08, 0.04, 10); m.restore(); m.wind(0);
    m.restore();
  }
});
// Weizenfeld-Fleck (1 x 1)
regMesh('hub_weizen', (m) => {
  const r = RNG(808);
  for (let i = 0; i < 16; i++) {
    const x = (r() - 0.5) * 0.95, z = (r() - 0.5) * 0.95, h = 0.75 + r() * 0.25;
    m.color(r() < 0.5 ? '#d8b850' : '#e4c860', 0).mat('thatch'); m.save().t(x, 0, z).ry(r() * TAU); m.blade(0.05, h, 0.06);
    m.wind(1); HK.c(m, '#e8c868', 'thatch'); m.save().t(0.0, h - 0.04, 0.06).rx(0.25); m.cyl(0.022, 0.008, 0.17, 4, { caps: false }); m.restore(); m.wind(0); m.restore();
  }
});
// Seilwinde-Brunnen
regMesh('hub_brunnen', (m) => {
  HK.c(m, '#9a958a', 'cobble');
  m.lathe([[1.0, 0], [1.04, 0.08], [1.0, 0.8], [0.96, 0.86], [0.78, 0.86], [0.74, 0.8], [0.74, 0.3]], 16);
  HK.c(m, '#a8a398', 'stone'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; m.save().t(Math.cos(a) * 0.88, 0.86, Math.sin(a) * 0.88).ry(-a); m.box(0.3, 0.12, 0.44); m.restore(); }
  HK.c(m, '#2a5a8a', 'smooth', 0.18); m.save().t(0, 0.42, 0); m.disc(0.76, 14); m.restore();
  HK.c(m, '#5a3e28', 'wood'); for (const s of [-1, 1]) { HK.b(m, s * 0.92, 0.6, 0, 0.16, 1.9, 0.16, 0.02); HK.beamXY(m, s * 0.92, 2.0, s * 0.5, 2.45, 0, 0.08, 0.1); }
  // Dach
  const roofW = 2.4, half = 0.9, rise = 0.7, a = Math.atan2(rise, half), L = Math.hypot(rise, half) + 0.15;
  HK.c(m, HUB_COL.ziegel, 'shingle'); for (const s of [-1, 1]) { m.save().t(0, 2.48 + rise / 2 - 0.05, s * half / 2).rx(s * a).t(0, 0.04, 0); m.box(roofW, 0.07, L, { bevel: 0.03 }); m.restore(); }
  HK.c(m, '#6a3028', 'shingle'); m.save().t(-roofW / 2, 2.48 + rise, 0).rz(-Math.PI / 2); m.cyl(0.07, 0.07, roofW, 6); m.restore();
  HK.c(m, '#6a4a2e', 'wood'); for (const s of [-1, 1]) { m.save().t(s * roofW / 2 * 0.98, 2.42, 0); m.extrude([[-half, 0], [half, 0], [0, rise * 0.95]].map(([zz, yy]) => [zz, yy]), 0.05); m.restore(); }
  // Kurbelwelle, Seil, Eimer
  HK.c(m, '#7a5a3a', 'wood'); m.save().t(-0.95, 1.65, 0).rz(-Math.PI / 2); m.cyl(0.06, 0.06, 1.9, 7); m.restore();
  HK.c(m, '#3a3a40', 'metal'); HK.b(m, 1.02, 1.6, 0.0, 0.04, 0.04, 0.3); HK.b(m, 1.02, 1.6, 0.28, 0.04, 0.25, 0.04);
  HK.c(m, '#b8a888', 'rope'); m.save().t(0, 1.6, 0).rz(Math.PI / 2); m.torus(0.08, 0.03, 8, 4); m.restore(); m.save().t(0.1, 1.15, 0); m.cyl(0.015, 0.015, 0.45, 4); m.restore();
  HK.c(m, '#8a6440', 'wood'); m.save().t(0.1, 0.92, 0); m.lathe([[0.12, 0], [0.15, 0.22], [0.14, 0.22]], 9); HK.c(m, '#3a3a40', 'metal'); m.t(0, 0.1, 0); m.torus(0.135, 0.012, 9, 3); m.restore();
  m.jitter(0.05, 6).shadeByHeight(0, 1.2, 0.35);
});
// Glocke (für Wachturm)
regMesh('hub_glocke', (m) => { HK.c(m, '#c89a3a', 'gold', 0.05); m.lathe([[0.3, 0], [0.26, 0.08], [0.18, 0.3], [0.16, 0.42], [0.08, 0.5], [0, 0.5]], 12); HK.c(m, '#5a5a60', 'metal'); m.save().t(0, 0.05, 0); m.sphere(0.06, { seg: 5, rings: 3 }); m.restore(); });
// Strohdach-Unterstand-Klotz zum Sitzen / Waschzuber
regMesh('hub_zuber', (m) => { HK.c(m, '#8a5a34', 'wood'); m.lathe([[0.45, 0], [0.5, 0.35], [0.52, 0.4], [0.48, 0.4]], 14); HK.c(m, '#3a3a40', 'metal'); m.save().t(0, 0.08, 0); m.torus(0.465, 0.018, 14, 3); m.t(0, 0.22, 0); m.torus(0.49, 0.018, 14, 3); m.restore(); HK.c(m, '#4a8ac0', 'smooth', 0.1); m.save().t(0, 0.32, 0); m.disc(0.48, 14); m.restore(); HK.c(m, '#e8e4d8', 'fabric'); m.save().t(0.1, 0.33, 0.05); m.sphere(0.2, { seg: 6, rings: 3, hemi: true, sy: 0.4, noise: 0.3, seed: 4 }); m.restore(); });
