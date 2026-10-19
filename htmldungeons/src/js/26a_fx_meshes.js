// Effekt-Modelle (Paket items_core): kurzlebige Meshes für Effekte, Verzauberungen und Artefakte (EFX.mesh/orbit/bolt/root).
// Alle klein (unter 400 Dreiecke), einmal gebaut, instanziert. Farbe wird per Tönung (col) gemischt.
regMesh('fx_klinge', (m) => { // Orbital-Klinge: schmale, gebogene Schneide mit Leuchtkante
  m.color('#e8f0ff', 0.35).mat('metal');
  m.save().rz(-Math.PI / 2).t(0, -0.05, 0); m.extrude([[-0.02, 0], [0.12, 0.06], [0.5, 0.0], [0.12, -0.06]], 0.03); m.restore();
  m.save().color('#ffffff', 1.2).t(0, 0, 0); m.box(0.5, 0.012, 0.012); m.restore();
  m.color('#6a4a2b').mat('leather'); m.save().t(-0.14, 0, 0).rz(Math.PI / 2); m.cyl(0.03, 0.03, 0.14, 6); m.restore();
  m.color('#e0b040').mat('gold'); m.save().t(-0.05, 0, 0); m.box(0.03, 0.1, 0.035, { bevel: 0.008 }); m.restore();
});
regMesh('fx_eisdorn', (m) => { // Eisdorn: Kristallspitze mit Nebenzacken
  m.color('#bfe9ff', 0.4).mat('ice');
  m.save().ry(0.3); m.cyl(0.26, 0.05, 1.05, 6, { flat: true, caps: false, noise: 0.08, seed: 3 }); m.t(0, 1.05, 0); m.cone(0.07, 0.38, 6); m.restore();
  m.color('#e8f8ff', 0.6);
  for (let i = 0; i < 3; i++) { m.save().ry(i * 2.1 + 0.4).t(0.22, 0, 0).rz(-0.35); m.cyl(0.11, 0.02, 0.55, 5, { flat: true, caps: false }); m.t(0, 0.55, 0); m.cone(0.03, 0.18, 5); m.restore(); }
  m.shadeByHeight(0, 1, 0.3);
});
regMesh('fx_dorn', (m) => { // Dornenranke aus der Erde (Falle)
  m.color('#6a8a3a').mat('bark');
  m.save().rz(0.12); m.tube([[0, 0, 0], [0.05, 0.4, 0.02], [-0.03, 0.8, 0], [0.06, 1.1, 0.03]], (t) => 0.1 * (1 - t) + 0.015, 6); m.restore();
  m.color('#cdd68a');
  for (let i = 0; i < 5; i++) { m.save().t(0.02, 0.18 + i * 0.2, 0).ry(i * 1.9).rz(-1.1); m.cone(0.04, 0.2, 5); m.restore(); }
  m.color('#4fa03a').mat('leaf'); m.save().t(0.04, 0.55, 0).rz(0.7).s(0.5); m.card(0.4, 0.3, {}); m.restore();
  m.shadeByHeight(0, 1.1, 0.3);
});
regMesh('fx_lichtsaeule', (m) => { // Lichtsäule: durchscheinender Zylinder, oben schmaler
  m.color('#fff4c8', 1.5).mat(-1);
  m.cyl(0.55, 0.3, 7, 10, { caps: false });
  m.color('#ffffff', 2); m.cyl(0.25, 0.1, 7.5, 8, { caps: false });
});
regMesh('fx_ranke', (m) => { // Ranken, die einen Gegner umschlingen
  m.color('#4f8f3a').mat('leaf');
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * TAU, pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6, aa = a + t * 3.4; pts.push([Math.cos(aa) * (0.5 - t * 0.12), t * 1.7, Math.sin(aa) * (0.5 - t * 0.12)]); }
    m.tube(pts, (t) => 0.07 * (1 - t * 0.6), 5);
  }
  m.color('#8fd05a'); for (let k = 0; k < 5; k++) { m.save().ry(k * 1.3).t(0.45, 0.25 + k * 0.28, 0).rz(-0.6).s(0.6); m.card(0.3, 0.22, {}); m.restore(); }
  m.shadeByHeight(0, 1.7, 0.25);
});
regMesh('fx_kette', (m) => { // Kettenring aus Gliedern
  m.color('#9aa2ac').mat('metal');
  const n = 10;
  for (let i = 0; i < n; i++) { const a = i / n * TAU; m.save().t(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55).ry(-a); if (i % 2) m.rx(Math.PI / 2); m.torus(0.1, 0.028, 8, 5); m.restore(); }
  m.color('#e0b040').mat('gold'); m.save().t(0, 0.0, 0.55); m.sphere(0.07, {}); m.restore();
});
regMesh('fx_eisblock', (m) => { // Eisblock um einen Gegner
  m.color('#aee0ff', 0.45).mat('ice');
  m.save().t(0, 0.9, 0).s(1, 1.4, 1); m.sphere(0.8, { seg: 7, rings: 5, noise: 0.18, seed: 5, flat: true }); m.restore();
  m.color('#e8f8ff', 0.7); for (let i = 0; i < 5; i++) { m.save().ry(i * 1.26).t(0.55, 0, 0).rz(-0.3); m.crystal(0.14, 0.7); m.restore(); }
});
regMesh('fx_schildplatte', (m) => { // Schwebende Schildplatte (goldener Rundschild-Ausschnitt)
  m.color('#ffe28a', 0.5).mat('gold');
  m.save().rx(Math.PI / 2); m.cyl(0.26, 0.2, 0.05, 7, { rings: 1 }); m.restore();
  m.color('#fff6d0', 1.0); m.save().t(0, 0, 0.03).rx(Math.PI / 2); m.cyl(0.11, 0.09, 0.03, 7); m.restore();
});
regMesh('fx_marke', (m) => { // Jagdmarke: schwebende Raute mit Ring
  m.color('#ff7a5a', 1.4).mat(-1);
  m.save().s(1, 1.5, 1); m.cyl(0.0001, 0.2, 0.2, 4, { caps: false }); m.t(0, 0.2, 0).rx(Math.PI); m.cyl(0.0001, 0.2, 0.2, 4, { caps: false }); m.restore();
  m.color('#ffd0a0', 1.0); m.save().t(0, 0.2, 0).rx(Math.PI / 2); m.torus(0.28, 0.02, 12, 4); m.restore();
});
regMesh('fx_meteor', (m) => { // Sternschnuppe: glühender Fels mit Feuerschweif
  m.color('#5a3a2a').mat('stone'); m.save().t(0, 0.6, 0); m.rock(0.5, { seed: 8, noise: 0.45 }); m.restore();
  m.color('#ff8a2a', 1.6).mat(-1); m.save().t(0, 0.6, 0); m.sphere(0.36, { seg: 8, rings: 5, noise: 0.25, seed: 2 }); m.restore();
  m.color('#ffd060', 1.4); m.save().t(0, 1.1, 0); m.cyl(0.4, 0.05, 2.2, 8, { caps: false }); m.restore();
  m.color('#ff5a1a', 1.1); m.save().t(0, 1.0, 0); m.cyl(0.55, 0.1, 2.8, 8, { caps: false }); m.restore();
});
regMesh('fx_banner', (m) => { // Kriegsbanner: Stange mit wehendem Tuch und Wimpelspitze
  m.color('#6a4a2b').mat('wood'); m.cyl(0.05, 0.04, 2.2, 7, { rings: 2 });
  m.color('#e0b040').mat('gold'); m.save().t(0, 2.2, 0); m.sphere(0.07, {}); m.restore();
  m.color('#c8302a').mat('cloth').wind(0.9); m.save().t(0.02, 1.95, 0); m.card(0.7, 0.55, { bend: 0.15, windTop: 0.4 }); m.restore();
  m.color('#ffd060', 0.6).mat('cloth').wind(0.9); m.save().t(0.02, 1.75, 0.005); m.card(0.7, 0.07, { bend: 0.15, windTop: 0.4 }); m.restore();
  m.wind(0).color('#8a6a44').mat('stone'); m.save().t(0, 0.08, 0); m.cyl(0.2, 0.26, 0.16, 8); m.restore();
});
