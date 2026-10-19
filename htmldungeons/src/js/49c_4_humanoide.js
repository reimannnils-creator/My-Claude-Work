// Paket enemies: Zusatzmodelle für die humanoiden Gegner. Jeder bekommt eigene Silhouettenmerkmale (Mesh-Anbauteile),
// damit nicht alle wie dieselbe Grundfigur wirken. Basis bleibt humanoidDef aus den Datendateien (ENEMIES[id].model).
// Neue Animationsart 'cs_hum' = animHumanoid + Zusatzbewegung (Schwebeteile, Partikel). Meshes 'cs_hx_*'.

function csAddParts(def, list) {
  const sc = def.sc || 1;
  for (const pt of list) {
    const q = Object.assign({ p: -1, piv: [0, 0, 0], off: [0, 0, 0], s: null, c: '#ffffff', em: 0, hide: false }, pt);
    q.piv = q.piv.map((v) => v * sc);
    q.ms = q.ms === undefined ? sc : (Array.isArray(q.ms) ? q.ms.map((v) => v * sc) : q.ms * sc);
    q.rgb = hexRGB(q.c); q.mat = -1;
    if (typeof q.p === 'string') q.p = def.idx[q.p];
    if (q.p === undefined) continue;
    def.idx[q.n] = def.parts.length; def.parts.push(q);
  }
}
// Gegner-Modell = Originaldefinition + Anbauteile. o: { orbit, fx, hide:[Teile], sway:[Teile] }
function csHumExtra(id, list, o = {}) {
  const base = ENEMIES[id] && ENEMIES[id].model; if (!base) return;
  ENEMY_MODELS[id] = () => {
    const d = base(); csAddParts(d, list);
    for (const h of (o.hide || [])) if (d.idx[h] !== undefined) d.parts[d.idx[h]].hide = true;
    d.kind = 'cs_hum'; d.csx = o; return d;
  };
}
// Stoffstreifen, die von y=0 nach unten hängen (Wind am freien Ende)
function csHang(m, n, rx, rz, w, h, y0 = 0, bend = 0.05) {
  for (let i = 0; i < n; i++) { const a = i / n * TAU; m.save().t(Math.cos(a) * rx, y0, Math.sin(a) * rz).ry(-a + Math.PI / 2).rx(Math.PI); m.card(w, h * (0.75 + ((i * 7) % 5) / 10), { bend, windTop: 0.9 }); m.restore(); }
}
function csPrismCols(i) { return [['#ff7aa0', '#ffd0e0'], ['#7ad8ff', '#d8f4ff'], ['#9aff9a', '#e0ffe0'], ['#ffe070', '#fff4c0'], ['#c090ff', '#ecd8ff']][i % 5]; }

// ---- Moderling: Moos, Pilze, Sporenbeulen, Lumpen ----
regMesh('cs_hx_mod_torso', (m) => {
  m.color('#4f5a38').mat('cloth').wind(0.8); csHang(m, 6, 0.24, 0.17, 0.12, 0.3, 0.06); m.wind(0);
  m.color('#3f6a2a').mat('moss'); m.save().t(0.3, 0.76, 0); ebEllip(m, 0.15, 0.05, 0.13, { seg: 8, rings: 4 }); m.restore();
  m.save().t(0.33, 0.79, 0.02); ebShroom(m, 0.08, 0.09, { cap: '#c8a040', spots: 3 }); m.restore();
  m.save().t(0.26, 0.79, -0.05).rz(-0.3); ebShroom(m, 0.05, 0.07, { cap: '#a8402a', spots: 2 }); m.restore();
  m.color('#b8ff60', 1.2).mat(-1);
  for (const [x, y, z, r] of [[-0.1, 0.5, -0.2, 0.07], [0.08, 0.38, -0.21, 0.055], [-0.2, 0.3, -0.19, 0.05]]) { m.save().t(x, y, z); ebEllip(m, r, r, r * 0.8, { seg: 7, rings: 5 }); m.restore(); }
  m.color('#2a3a1a').mat('smooth'); m.save().t(-0.12, 0.62, 0.18); ebEllip(m, 0.06, 0.03, 0.02); m.restore();
});
regMesh('cs_hx_mod_head', (m) => {
  m.color('#3f6a2a').mat('moss'); m.save().t(-0.08, 0.5, 0.0); ebEllip(m, 0.18, 0.06, 0.16, { seg: 8, rings: 4 }); m.restore();
  m.save().t(-0.1, 0.52, 0.02); ebShroom(m, 0.07, 0.08, { cap: '#d8c060', spots: 2 }); m.restore();
  m.color('#5a8a3a').mat('leaf').wind(0.8); for (let i = 0; i < 3; i++) { m.save().t(0.04 + i * 0.05, 0.5, -0.04).ry(i).rx(-0.4); m.blade(0.04, 0.16, 0.06); m.restore(); } m.wind(0);
});
csHumExtra('moderling', [
  { n: 'xT', p: 'torso', mesh: 'cs_hx_mod_torso' }, { n: 'xH', p: 'head', mesh: 'cs_hx_mod_head' },
], { fx: 'spore', fxP: [0.7, 1, 0.3] });

// ---- Knochenschütze: Köcher, Knochenzacken, Schärpe ----
regMesh('cs_hx_ks_torso', (m) => {
  m.color('#6a4a2c').mat('leather'); m.save().t(0.12, 0.42, -0.24).rz(-0.35); m.cyl(0.075, 0.065, 0.5, 8); m.restore();
  m.color('#3a2818'); m.save().t(0.12, 0.42, -0.24).rz(-0.35).t(0, 0.5, 0); m.torus(0.07, 0.014, 8, 4); m.restore();
  for (let i = 0; i < 4; i++) { const sx = (i - 1.5) * 0.028; m.save().t(0.12 + 0.16 * 0.35 + sx, 0.78, -0.24 + (i % 2) * 0.02).rz(-0.35); m.color('#d8d0b8').mat('bone'); m.cyl(0.006, 0.006, 0.22, 4); m.color(i & 1 ? '#b84a30' : '#e8e0d0').mat('feather'); m.save().t(0, 0.2, 0); m.cone(0.025, 0.06, 4); m.restore(); m.restore(); }
  m.color('#e8e0c8').mat('bone');
  for (const s2 of [-1, 1]) for (let i = 0; i < 2; i++) { m.save().t(s2 * (0.28 + i * 0.03), 0.72 + i * 0.02, 0).rz(-s2 * (0.9 + i * 0.3)); m.cone(0.035 - i * 0.008, 0.2 - i * 0.05, 5); m.restore(); }
  m.color('#5a4a38').mat('cloth').wind(0.7); m.save().t(-0.22, 0.72, 0.15).rz(-0.6).rx(0.1); m.card(0.1, 0.55, { bend: 0.04, windTop: 0.9 }); m.restore(); m.wind(0);
  m.color('#e8e0c8').mat('bone'); m.save().t(-0.12, 0.08, 0.17); ebEllip(m, 0.05, 0.05, 0.03); m.restore();
});
csHumExtra('knochenschuetze', [{ n: 'xT', p: 'torso', mesh: 'cs_hx_ks_torso' }]);

// ---- Pilzling: grosser Fliegenpilzhut, Sporenbeutel ----
regMesh('cs_hx_pz_head', (m) => {
  ebShroom(m, 0.46, 0.0, { cap: '#c43a3a', gill: '#a0e060', gillEm: 0.9, spots: 9, spotCol: '#f8f0dc', stem: '#e8d8c0' });
  m.save().t(0.2, 0.05, 0.1).rz(-0.1); m.color('#f4ecd8').mat(-1); ebEllip(m, 0.05, 0.05, 0.05); m.restore();
  m.save().t(-0.3, 0.2, 0.2); ebShroom(m, 0.1, 0.06, { cap: '#e8c050', spots: 3 }); m.restore();
});
regMesh('cs_hx_pz_torso', (m) => {
  m.color('#c8d8a0', 0.5).mat('slime');
  for (const [x, y, z, r] of [[-0.2, 0.55, -0.22, 0.1], [0.12, 0.42, -0.23, 0.08], [-0.05, 0.28, -0.22, 0.07], [0.22, 0.6, -0.2, 0.06]]) { m.save().t(x, y, z); ebEllip(m, r, r, r * 0.8, { seg: 8, rings: 5 }); m.restore(); }
  m.color('#a0ff60', 1.4).mat(-1); for (const [x, y, z] of [[-0.2, 0.55, -0.3], [0.12, 0.42, -0.3]]) { m.save().t(x, y, z); m.sphere(0.03, { seg: 5, rings: 3 }); m.restore(); }
  m.save().t(-0.3, 0.72, 0.02).rz(0.4); ebShroom(m, 0.09, 0.1, { cap: '#a8402a', spots: 3 }); m.restore();
  m.save().t(0.3, 0.7, 0.05).rz(-0.4); ebShroom(m, 0.07, 0.08, { cap: '#d89a40', spots: 2 }); m.restore();
  m.color('#e8d8c0').mat('cloth').wind(0.7); csHang(m, 5, 0.2, 0.15, 0.1, 0.22, 0.06); m.wind(0);
});
csHumExtra('pilzling', [{ n: 'xH', p: 'head', piv: [0, 0.4, 0], mesh: 'cs_hx_pz_head' }, { n: 'xT', p: 'torso', mesh: 'cs_hx_pz_torso' }], { hide: ['cap'], fx: 'spore', fxP: [0.65, 1, 0.35], fxBone: 'xH' });

// ---- Sandling: Schal, Sandbrille, Wasserflasche ----
regMesh('cs_hx_sa_torso', (m) => {
  m.color('#c85a2a').mat('cloth'); m.save().t(0, 0.74, 0).s(1, 0.55, 0.8); m.torus(0.24, 0.07, 12, 6); m.restore();
  m.wind(0.9); m.save().t(0.1, 0.72, -0.2).rx(Math.PI - 0.15).rz(0.1); m.card(0.13, 0.6, { bend: 0.1, windTop: 1 }); m.restore();
  m.color('#e8a040'); m.save().t(-0.06, 0.7, -0.19).rx(Math.PI - 0.1).rz(-0.2); m.card(0.12, 0.45, { bend: 0.08, windTop: 1 }); m.restore(); m.wind(0);
  m.color('#6a4a2c').mat('leather'); m.save().t(-0.26, 0.12, 0.06).rz(0.1); ebEllip(m, 0.07, 0.1, 0.06, { seg: 8, rings: 5 }); m.restore();
  m.color('#3a2818'); m.save().t(-0.26, 0.2, 0.06); m.cyl(0.025, 0.03, 0.05, 6); m.restore();
  m.color('#e8d8a8').mat('rope'); m.save().t(0, 0.08, 0).s(1, 0.4, 0.8); m.torus(0.3, 0.025, 12, 4); m.restore();
});
regMesh('cs_hx_sa_head', (m) => {
  m.color('#3a2a1a').mat('leather'); m.save().t(0, 0.34, 0).s(1, 1, 0.95); m.torus(0.28, 0.025, 14, 4); m.restore();
  for (const s2 of [-1, 1]) { m.color('#2a1a10'); m.save().t(s2 * 0.1, 0.34, 0.265); ebEllip(m, 0.065, 0.065, 0.03, { seg: 8, rings: 4 }); m.restore(); m.color('#ffb040', 1.4).mat(-1); m.save().t(s2 * 0.1, 0.34, 0.285); ebEllip(m, 0.045, 0.045, 0.012, { seg: 8, rings: 4 }); m.restore(); }
});
csHumExtra('sandling', [{ n: 'xT', p: 'torso', mesh: 'cs_hx_sa_torso' }, { n: 'xH', p: 'head', mesh: 'cs_hx_sa_head' }], { fx: 'sand', fxP: [0.9, 0.75, 0.45] });

// ---- Aschenpriester: Aschemantel, Gebetskette, schwebende Glut ----
regMesh('cs_hx_ap_torso', (m) => {
  m.color('#4a3a38').mat('cloth');
  for (const s2 of [-1, 1]) for (let i = 0; i < 3; i++) { m.save().t(s2 * (0.27 - i * 0.02), 0.72 - i * 0.1, 0).s(1, 0.4, 1).rz(s2 * -0.3); ebEllip(m, 0.17 - i * 0.015, 0.09, 0.19 - i * 0.015, { seg: 9, rings: 5 }); m.restore(); }
  m.color('#ff7a20', 1.6).mat(-1); for (const s2 of [-1, 1]) for (let i = 0; i < 3; i++) { m.save().t(s2 * (0.27 - i * 0.02), 0.68 - i * 0.1, 0.14); m.s(1, 0.12, 0.5); m.sphere(0.12 - i * 0.015, { seg: 7, rings: 3 }); m.restore(); }
  m.color('#2a1a14').mat('rope'); m.tube(ebBez([-0.17, 0.74, 0.12], [0, 0.4, 0.26], [0.17, 0.74, 0.12], 8), 0.01, 4);
  for (let i = 1; i < 7; i++) { const t = i / 8, u = 1 - t; const x = u * u * -0.17 + 2 * u * t * 0 + t * t * 0.17, y = u * u * 0.74 + 2 * u * t * 0.4 + t * t * 0.74, z = 0.12 * u * u + 0.26 * 2 * u * t + 0.12 * t * t; m.color(i % 2 ? '#ff8a30' : '#4a2a1a', i % 2 ? 1.4 : 0).mat(-1); m.save().t(x, y - 0.01, z); m.sphere(0.022, { seg: 6, rings: 4 }); m.restore(); }
  m.color('#5a2a1a').mat('cloth').wind(0.8); csHang(m, 4, 0.18, 0.14, 0.09, 0.34, 0.06); m.wind(0);
});
regMesh('cs_hx_ap_head', (m) => {
  m.wind(0.9);
  for (let i = 0; i < 3; i++) { m.save().t((i - 1) * 0.1, 0.54, -0.12); ebFlame(m, 0.2 + (i === 1) * 0.1, 0.1, { cards: 2, k: 4, seed: i + 2, colB: '#fff0a0', colM: '#ff8a20', colT: '#c02808', em: 2.2, wind: 0.9 }); m.restore(); }
  m.wind(0);
});
regMesh('cs_hx_ap_ember', (m) => { m.color('#ffd070', 3).mat(-1); m.sphere(0.05, { seg: 6, rings: 4 }); ebFlame(m, 0.16, 0.08, { cards: 2, k: 4, seed: 1, colB: '#fff0a0', colM: '#ff8a20', colT: '#c02808', em: 2.2 }); });
csHumExtra('aschenpriester', [
  { n: 'xT', p: 'torso', mesh: 'cs_hx_ap_torso' }, { n: 'xH', p: 'head', mesh: 'cs_hx_ap_head' }, { n: 'orbit', p: 'root', piv: [0, 0.8, 0] },
  { n: 'em0', p: 'orbit', piv: [0.55, 0.2, 0], mesh: 'cs_hx_ap_ember' }, { n: 'em1', p: 'orbit', piv: [-0.3, 0.0, 0.5], mesh: 'cs_hx_ap_ember' }, { n: 'em2', p: 'orbit', piv: [-0.3, 0.35, -0.5], mesh: 'cs_hx_ap_ember' },
], { orbit: 1.3, fx: 'ash', fxP: [1, 0.55, 0.2], light: [1, 0.5, 0.15] });

// ---- Frostling: Eiszacken, Eiszapfenbart ----
regMesh('cs_hx_fr_torso', (m) => {
  m.color('#cfeaff', 0.4).mat('ice');
  for (const s2 of [-1, 1]) for (let i = 0; i < 3; i++) { m.save().t(s2 * (0.3 + i * 0.01), 0.74 + i * 0.01, (i - 1) * 0.1).rz(-s2 * (0.5 + i * 0.35)).rx((i - 1) * 0.3); m.crystal(0.045 - i * 0.006, 0.26 - i * 0.04, { seg: 5 }); m.restore(); }
  for (let i = 0; i < 5; i++) { m.save().t((i - 2) * 0.1, 0.55 + (i % 2) * 0.12, -0.2).rx(-1.1).rz((i - 2) * 0.2); m.crystal(0.04, 0.22 + (i === 2) * 0.12, { seg: 5 }); m.restore(); }
  m.color('#f0f8ff', 0.2).mat('fur'); m.save().t(0, 0.74, 0).s(1, 0.5, 0.75); m.torus(0.25, 0.06, 12, 5); m.restore();
});
regMesh('cs_hx_fr_head', (m) => {
  m.color('#d8f2ff', 0.5).mat('ice');
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5; m.save().t(Math.sin(a) * 0.2, 0.5, Math.cos(a) * 0.1).rz(-a * 0.6).rx(-0.1); m.crystal(0.04, 0.2 + (i === 2) * 0.1, { seg: 5 }); m.restore(); }
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.05; m.save().t(x, 0.08, 0.25 - Math.abs(i - 2) * 0.01); m.s(1, -1, 1); m.cone(0.016, 0.1 + (i === 2) * 0.06 + (i & 1) * 0.02, 5); m.restore(); }
});
csHumExtra('frostling', [{ n: 'xT', p: 'torso', mesh: 'cs_hx_fr_torso' }, { n: 'xH', p: 'head', mesh: 'cs_hx_fr_head' }], { fx: 'frost', fxP: [0.75, 0.92, 1] });

// ---- Eisschütze: Pelzkragen, Köcher mit Eispfeilen, Eiszapfen an der Kapuze ----
regMesh('cs_hx_es_torso', (m) => {
  m.color('#e8f0f8').mat('fur'); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.save().t(Math.cos(a) * 0.22, 0.74, Math.sin(a) * 0.17); ebEllip(m, 0.09, 0.07, 0.08, { seg: 6, rings: 4 }); m.restore(); }
  m.color('#5a7898').mat('leather'); m.save().t(-0.12, 0.4, -0.24).rz(0.3); m.cyl(0.07, 0.06, 0.45, 8); m.restore();
  for (let i = 0; i < 4; i++) { m.save().t(-0.12 - 0.14 * 0.3 + (i - 1.5) * 0.026, 0.84, -0.24).rz(0.3); m.color('#c8e8ff', 0.5).mat('ice'); m.cyl(0.007, 0.007, 0.22, 4); m.color('#fff', 0.6).mat(-1); m.save().t(0, 0.2, 0); m.cone(0.025, 0.06, 4); m.restore(); m.restore(); }
  m.color('#f4faff', 0.2).mat('snow'); for (const s2 of [-1, 1]) { m.save().t(s2 * 0.28, 0.76, 0); ebEllip(m, 0.1, 0.03, 0.12, { seg: 7, rings: 3 }); m.restore(); }
});
regMesh('cs_hx_es_head', (m) => {
  m.color('#d8f2ff', 0.5).mat('ice');
  for (const s2 of [-1, 1]) for (let i = 0; i < 3; i++) { m.save().t(s2 * (0.22 + i * 0.015), 0.3 - i * 0.06, 0.05 - i * 0.08).s(1, -1, 1); m.cone(0.018, 0.1 + i * 0.03, 5); m.restore(); }
  m.color('#f4faff', 0.2).mat('snow'); m.save().t(0, 0.55, -0.02); ebEllip(m, 0.2, 0.05, 0.19, { seg: 8, rings: 3 }); m.restore();
});
csHumExtra('eisschuetze', [{ n: 'xT', p: 'torso', mesh: 'cs_hx_es_torso' }, { n: 'xH', p: 'head', mesh: 'cs_hx_es_head' }], { fx: 'frost', fxP: [0.8, 0.95, 1] });

// ---- Moorleiche: Schilf, Ranken, Entengrütze, Moder ----
regMesh('cs_hx_ml_torso', (m) => {
  m.color('#4a6a2a').mat('leaf').wind(0.8);
  for (let i = 0; i < 6; i++) { const x = -0.3 + i * 0.12; m.save().t(x, 0.74 - (i & 1) * 0.1, 0.1 - (i % 3) * 0.1).rx(Math.PI + 0.1).rz((i - 3) * 0.08); m.blade(0.07, 0.5 + (i % 3) * 0.12, 0.05); m.restore(); }
  m.wind(0.6).color('#3a5a2a'); m.save().t(0, 0.7, 0).rx(Math.PI); for (let i = 0; i < 3; i++) { m.save().t(0, 0, 0).ry(i * 2.1); m.card(0.1, 0.3, { bend: 0.1 }); m.restore(); } m.restore(); m.wind(0);
  m.color('#3a4a24').mat('moss'); m.save().t(0.2, 0.74, 0.02); ebEllip(m, 0.14, 0.05, 0.13, { seg: 7, rings: 4 }); m.restore();
  m.color('#4a3a28').mat('bark'); m.tube([[-0.28, 0.7, 0.1], [0.0, 0.5, 0.2], [0.28, 0.3, 0.12], [0.1, 0.1, 0.2]], 0.022, 5);
  m.color('#6a8a3a').mat('leaf').wind(0.5); for (let i = 0; i < 4; i++) { m.save().t(-0.1 + i * 0.1, 0.48 - i * 0.12, 0.22).ry(i).rx(-0.3); m.card(0.08, 0.1, { bend: 0.03 }); m.restore(); } m.wind(0);
});
regMesh('cs_hx_ml_head', (m) => {
  m.color('#3f6a2a').mat('moss'); for (let i = 0; i < 3; i++) { m.save().t((i - 1) * 0.13, 0.5, -0.04 + (i & 1) * 0.08); ebEllip(m, 0.09, 0.04, 0.08, { seg: 7, rings: 4 }); m.restore(); }
  m.color('#6aa03a').mat('leaf'); m.save().t(0.06, 0.54, 0.06).rx(0.1); ebEllip(m, 0.1, 0.012, 0.09, { seg: 8, rings: 2 }); m.restore();
  m.color('#e8c8d8', 0.2).mat('smooth'); m.save().t(0.06, 0.56, 0.06); ebEllip(m, 0.025, 0.02, 0.025); m.restore();
  m.color('#5a7a2a', 0.3).mat('slime'); m.tube([[0.1, 0.1, 0.24], [0.1, 0.0, 0.26], [0.1, -0.1, 0.25]], 0.012, 4);
});
csHumExtra('moorleiche', [{ n: 'xT', p: 'torso', mesh: 'cs_hx_ml_torso' }, { n: 'xH', p: 'head', mesh: 'cs_hx_ml_head' }], { fx: 'bog', fxP: [0.45, 0.6, 0.25] });

// ---- Sumpfhexe: Fläschchen-Bandelier, Frosch, Kräuter ----
regMesh('cs_hx_mh_torso', (m) => {
  m.color('#4a3220').mat('leather'); m.tube([[-0.28, 0.76, 0.08], [0, 0.4, 0.2], [0.26, 0.08, 0.1]], 0.025, 5);
  const fl = [[-0.14, 0.58, 0.23, '#8aff5a'], [0.0, 0.42, 0.27, '#c070ff'], [0.14, 0.26, 0.24, '#ffb050']];
  for (const [x, y, z, c] of fl) { m.color('#d8e8d8', 0).mat('smooth'); m.save().t(x, y - 0.03, z); m.cyl(0.04, 0.05, 0.05, 8); m.restore(); m.color(c, 1.3).mat(-1); m.save().t(x, y - 0.06, z); ebEllip(m, 0.05, 0.06, 0.05, { seg: 8, rings: 5 }); m.restore(); m.color('#6a4a2a').mat('wood'); m.save().t(x, y + 0.04, z); m.cyl(0.018, 0.02, 0.04, 6); m.restore(); }
  m.color('#5a8a3a').mat('leaf').wind(0.7); for (let i = 0; i < 4; i++) { m.save().t(0.22, 0.14, 0.1 + i * 0.01).rx(Math.PI - 0.2).rz(0.3 * (i - 1.5)); m.blade(0.06, 0.3, 0.05); m.restore(); } m.wind(0);
  m.color('#e8e0c8').mat('bone'); m.save().t(0.24, 0.05, 0.12); ebEllip(m, 0.04, 0.04, 0.035); m.restore();
  // Frosch auf der Schulter
  m.save().t(-0.3, 0.8, 0.02);
  m.color('#5aa03a').mat('skin'); ebEllip(m, 0.07, 0.05, 0.08, { seg: 8, rings: 5 });
  m.save().t(0, 0.04, 0.06); ebEllip(m, 0.05, 0.04, 0.045, { seg: 7, rings: 4 }); m.restore();
  for (const s2 of [-1, 1]) { m.color('#f0e8a0', 0.2).mat(-1); m.save().t(s2 * 0.032, 0.08, 0.07); m.sphere(0.02, { seg: 6, rings: 4 }); m.restore(); m.color('#101010'); m.save().t(s2 * 0.032, 0.085, 0.085); m.sphere(0.01, { seg: 5, rings: 3 }); m.restore(); }
  m.restore();
});
csHumExtra('moorhexe_min', [{ n: 'xT', p: 'torso', mesh: 'cs_hx_mh_torso' }], { fx: 'bog', fxP: [0.5, 1, 0.3] });

// ---- Prismling: wachsende Kristalle ----
regMesh('cs_hx_pl_torso', (m) => {
  for (let i = 0; i < 6; i++) { const cc = csPrismCols(i), a = (i - 2.5) * 0.35; m.save().t(Math.sin(a) * 0.22, 0.2 + (i % 3) * 0.14, -0.17).rx(-0.7 - (i % 2) * 0.3).rz(a * 0.6); csCrystal(m, 0.05 + (i % 3) * 0.012, 0.3 + (i % 2) * 0.16, cc[0], cc[1], 0.5, 1.9, i); m.restore(); }
  for (const s2 of [-1, 1]) for (let i = 0; i < 2; i++) { const cc = csPrismCols(i + (s2 > 0 ? 2 : 0)); m.save().t(s2 * 0.31, 0.73, i * 0.08 - 0.04).rz(-s2 * (0.5 + i * 0.4)); csCrystal(m, 0.045, 0.22, cc[0], cc[1], 0.5, 1.9, i + 5); m.restore(); }
});
regMesh('cs_hx_pl_head', (m) => {
  for (let i = 0; i < 3; i++) { const cc = csPrismCols(i + 1); m.save().t((i - 1) * 0.09, 0.5, -0.03).rz((i - 1) * -0.3); csCrystal(m, 0.04, 0.2 + (i === 1) * 0.1, cc[0], cc[1], 0.6, 2.0, i); m.restore(); }
});
csHumExtra('prismling', [{ n: 'xT', p: 'torso', mesh: 'cs_hx_pl_torso' }, { n: 'xH', p: 'head', mesh: 'cs_hx_pl_head' }], { fx: 'prism' });

// ---- Prismahüter: schwebende Prismenkugeln und Rückenflügel aus Kristall ----
regMesh('cs_hx_hu_orb', (m) => { m.color('#c8f8ff', 2.0).mat(-1); m.sphere(0.07, { seg: 8, rings: 6 }); m.color('#80e8d8', 1.0).mat('crystal'); m.save().t(0, 0, 0).s(1, 1.5, 1); m.sphere(0.12, { seg: 6, rings: 4, flat: true }); m.restore(); });
regMesh('cs_hx_hu_back', (m) => {
  for (const s2 of [-1, 1]) for (let i = 0; i < 3; i++) { const cc = csPrismCols(i * 2 + (s2 > 0 ? 1 : 0)); m.save().t(s2 * 0.1, 0.55 + i * 0.05, -0.2).rz(-s2 * (0.9 + i * 0.3)).rx(-0.3); csCrystal(m, 0.05, 0.38 - i * 0.05, cc[0], cc[1], 0.6, 1.9, i); m.restore(); }
});
csHumExtra('hueter', [
  { n: 'xT', p: 'torso', mesh: 'cs_hx_hu_back' }, { n: 'orbit', p: 'root', piv: [0, 0.55, 0] },
  { n: 'ob0', p: 'orbit', piv: [0.6, 0, 0], mesh: 'cs_hx_hu_orb' }, { n: 'ob1', p: 'orbit', piv: [-0.3, 0.1, 0.52], mesh: 'cs_hx_hu_orb' }, { n: 'ob2', p: 'orbit', piv: [-0.3, -0.1, -0.52], mesh: 'cs_hx_hu_orb' },
], { orbit: 1.1, fx: 'prism', light: [0.5, 0.9, 1] });

// ---- Aschenritter: Glutumhang, Schulterdornen, Brustzeichen ----
regMesh('cs_hx_ar_torso', (m) => {
  m.color('#2e2830').mat('cloth').wind(0.8); m.save().t(0, 0.78, -0.22).rx(Math.PI + 0.12); m.card(0.7, 1.05, { bend: 0.12, windTop: 1 }); m.restore(); m.wind(0);
  m.color('#ff6a20', 1.6).mat(-1); m.save().t(0, -0.2, -0.3); m.s(1, 1, 1); m.box(0.66, 0.025, 0.02); m.restore();
  m.color('#3a3438').mat('plate');
  for (const s2 of [-1, 1]) for (let i = 0; i < 3; i++) { m.save().t(s2 * (0.32 + i * 0.015), 0.82 - i * 0.03, (i - 1) * 0.1).rz(-s2 * (0.7 + i * 0.25)); m.cone(0.04, 0.2 - i * 0.025, 5); m.restore(); }
  m.color('#ff6a20', 1.8).mat(-1); m.save().t(0, 0.5, 0.2); m.torus(0.08, 0.012, 12, 4); m.restore();
  m.color('#c03020', 1.2); m.save().t(0, 0.5, 0.205); m.sphere(0.03, { seg: 6, rings: 4 }); m.restore();
});
csHumExtra('aschenritter', [{ n: 'xT', p: 'torso', mesh: 'cs_hx_ar_torso' }], { fx: 'ash', fxP: [1, 0.5, 0.2], light: [1, 0.45, 0.12] });

// ---- Trainingspuppe: Pfahl, Strohbüschel, Zielscheibe ----
regMesh('cs_hx_tp_post', (m) => {
  m.color('#6a4a2a').mat('wood'); m.save().t(0, -0.72, -0.26); m.cyl(0.07, 0.08, 1.9, 8); m.restore();
  m.save().t(0, 0.4, -0.26).rz(Math.PI / 2).t(0, -0.3, 0); m.cyl(0.04, 0.04, 0.6, 6); m.restore();
  m.color('#8a8a8a').mat('metal'); m.save().t(0, -0.72, -0.26); ebEllip(m, 0.18, 0.04, 0.18, { seg: 10, rings: 3 }); m.restore();
  m.color('#e0c060').mat('thatch'); for (let i = 0; i < 7; i++) { m.save().t(Math.cos(i) * 0.1, -0.28, Math.sin(i) * 0.08 - 0.02).rx(Math.PI - 0.3).rz((i - 3) * 0.15); m.blade(0.05, 0.22, 0.05); m.restore(); }
});
regMesh('cs_hx_tp_target', (m) => {
  const cols = ['#f4ecd8', '#c03a3a', '#f4ecd8', '#c03a3a'];
  for (let i = 0; i < 4; i++) { m.color(cols[i]).mat('cloth'); m.save().t(0, 0.42, 0.185 + i * 0.004); m.rx(Math.PI / 2); m.disc(0.2 - i * 0.045, 14); m.restore(); }
});
regMesh('cs_hx_tp_straw', (m) => { m.color('#e0c060').mat('thatch').wind(0.5); for (let i = 0; i < 6; i++) { m.save().t(0, 0, 0).ry(i * 1.05).rx(0.5 + (i % 2) * 0.3); m.blade(0.05, 0.16, 0.04); m.restore(); } m.wind(0); });
csHumExtra('trainingspuppe', [
  { n: 'xP', p: 'root', piv: [0, 0, 0], mesh: 'cs_hx_tp_post' }, { n: 'xS', p: 'torso', mesh: 'cs_hx_tp_target' },
  { n: 'xN', p: 'torso', piv: [0, 0.76, 0], mesh: 'cs_hx_tp_straw' }, { n: 'xA', p: 'handL', mesh: 'cs_hx_tp_straw' }, { n: 'xB', p: 'handR', mesh: 'cs_hx_tp_straw' },
]);

// ---------------------------------------------------------------------
// Animation: animHumanoid + schwebende Teile + Partikel
// ---------------------------------------------------------------------
ANIMS.cs_hum = (rig, s) => {
  animHumanoid(rig, s);
  const d = rig.def, o = d.csx; if (!o) return;
  const st = ebSt(rig, s), t = (s.t || 0) + st.seed, dead = s.dead || 0;
  if (o.orbit) {
    setRot(rig, 'orbit', 0, t * o.orbit, 0); setPos(rig, 'orbit', 0, Math.sin(t * 1.6) * 0.06, 0);
    for (let i = 0; i < 3; i++) { setPos(rig, 'ob' + i, 0, Math.sin(t * 2 + i * 2) * 0.08, 0); setRot(rig, 'ob' + i, t * 2, t, 0); setRot(rig, 'em' + i, Math.sin(t * 3 + i) * 0.2, 0, Math.cos(t * 2.5 + i) * 0.2); }
  }
  if (!ebFxOk(rig) || dead > 0) return;
  const P = o.fxP || [1, 1, 1];
  if (o.fx) {
    const rate = { spore: 3, ash: 4, frost: 3, sand: 3, bog: 1.8, prism: 4 }[o.fx] || 2;
    if (ebEvery(st, 'fx', rate) > 0) {
      const bone = o.fxBone || 'torso', p = ebWorld(rig, bone, rnd.range(-0.25, 0.25), rnd.range(0.0, 0.6), rnd.range(-0.2, 0.2));
      if (p) {
        let col = P;
        if (o.fx === 'prism') { const c = csPrismCols((Math.random() * 5) | 0)[0]; col = hexRGB(c); }
        const up = o.fx === 'frost' || o.fx === 'bog' ? -0.1 : o.fx === 'sand' ? 0.1 : o.fx === 'ash' ? 0.7 : 0.5;
        FX.add({ x: p[0], y: p[1], z: p[2], vx: rnd.range(-0.3, 0.3), vy: up + rnd.range(-0.1, 0.4), vz: rnd.range(-0.3, 0.3), life: rnd.range(0.7, 1.4), size: o.fx === 'bog' ? 0.06 : 0.05, size2: 0, col, add: o.fx !== 'sand' && o.fx !== 'bog' });
      }
    }
  }
  if (o.light && (s.t * 10 | 0) % 1 === 0) { const p = ebWorld(rig, 'torso', 0, 0.4, 0); if (p) ebLight(rig, p[0], p[1] + 0.2, p[2], 2.6, o.light[0], o.light[1], o.light[2]); }
};
