// Geschichte (Prolog „intro“, Finale „finale“): Sprecher, Lieder und Modelle der Kino-Schauplätze.
// Modelle (Präfix cut_): Leuchtfeuer-Turm von Lichtwacht, Prismastein, Splitter, Fachwerkhäuser, Windmühle, Bäume, Felsen,
// Verderbniskristalle, Thronsaal (Thron, Säulen, Kohlenbecken, Banner), Festrequisiten (Tische, Wimpel, Lampions, Feuerstelle).
// Bühnenaufbau und Szenen: 51_cut_story_stage.js, 51_cut_story_intro.js, 51_cut_story_finale.js.

// ---------- Aussehen & Sprecher ----------
const CUT_LOOKS = {
  ida: { skin: '#e0b896', hair: '#ececec', shirt: '#6a2a3a', sleeve: '#7a3446', robe: '#5a2030', pants: '#3a2a2a', nose: '#d0a080', longHair: true, belt: '#c8a050', shoes: '#3a2418' },
  hilde: { skin: '#d8a07a', hair: '#8a3a1a', shirt: '#6a4a3a', pants: '#3a3030', belt: '#3a2a1a', armor: '#5a4a3a', longHair: true, nose: '#c08a6a', bulky: true },
  oswin: { skin: '#e8c0a0', hair: '#c8c8d8', beard: '#d8d8e8', shirt: '#4a3a8a', pants: '#2a2050', robe: '#4a3a8a', hat: 'spitz', hatCol: '#3a2a6a', nose: '#d8a888' },
  mara: { skin: '#a06a48', hair: '#2a1810', shirt: '#c08a3a', pants: '#4a3a2a', longHair: true, nose: '#8a5a3a', belt: '#7a4a2a' },
  wenna: { skin: '#f0c8a8', hair: '#c4552a', shirt: '#3a6a8a', pants: '#3a3a2a', hat: 'kappe', hatCol: '#2a4a6a', nose: '#e0b090' },
  morvaine: { skin: '#d8c8e8', hair: '#e8e0f0', longHair: true, eyes: '#ff60e0', eyeEm: 2.5, shirt: '#2a1a3a', robe: '#2a1a3a', crown: true, crownCol: '#ff60c0', crownGlow: '#ff60d0', shoulders: '#ff70d0', glowCore: '#ff60d0' },
};
const CUT_VILLAGERS = [
  { skin: '#e8b48e', hair: '#6a4020', shirt: '#7a9a3a', pants: '#4a3a2a', belt: '#5a3a20' },
  { skin: '#c88a64', hair: '#2a1a10', shirt: '#b8523a', pants: '#3a3a4a', longHair: true },
  { skin: '#f0c8a8', hair: '#d8b060', shirt: '#4a7ab0', pants: '#5a4a3a', hat: 'kappe', hatCol: '#8a3a2a' },
  { skin: '#8a5a3e', hair: '#141010', shirt: '#d0a040', pants: '#3a2a20', longHair: true },
  { skin: '#e0b090', hair: '#9a9a9a', beard: '#b0b0b0', shirt: '#5a6a4a', pants: '#3a3020' },
  { skin: '#d8a888', hair: '#a04a20', shirt: '#8a4a8a', pants: '#2a2a3a', belt: '#c8a050' },
  { skin: '#f0d0b8', hair: '#e8d070', shirt: '#3a8a7a', pants: '#4a3a3a', longHair: true },
  { skin: '#b07a58', hair: '#3a2418', shirt: '#9a6a3a', pants: '#2a3a4a', hat: 'kappe', hatCol: '#3a6a3a' },
];
cutSpeaker('Älteste Ida', { look: CUT_LOOKS.ida, col: '#b0485a', title: 'Hüterin von Lichtwacht', voice: 0.82, side: 'left' });
cutSpeaker('Hilde', { look: CUT_LOOKS.hilde, col: '#c8703a', title: 'Schmiedin', voice: 0.98, side: 'left' });
cutSpeaker('Oswin', { look: CUT_LOOKS.oswin, col: '#6a5ad0', title: 'Runenschmied', voice: 0.74, side: 'left' });
cutSpeaker('Mara', { look: CUT_LOOKS.mara, col: '#d09a30', title: 'Händlerin', voice: 1.12, side: 'left' });
cutSpeaker('Wenna', { look: CUT_LOOKS.wenna, col: '#3a8ac0', title: 'Kartografin', voice: 1.16, side: 'left' });
cutSpeaker('Morvaine', { look: CUT_LOOKS.morvaine, col: '#d83a92', title: 'die Splitterkönigin', voice: 0.58, side: 'left', angry: true, smile: false });
cutSpeaker('Dorfvolk', { look: CUT_VILLAGERS[0], col: '#7a9a3a', title: 'Lichtwacht', voice: 1.05, side: 'left' });

// Rig-Definitionen der Figuren (Modell-Pakete können über NPC_MODELS/ENEMY_MODELS eigene Modelle liefern)
function cutNpcDef(key, look) {
  const f = typeof NPC_MODELS !== 'undefined' && NPC_MODELS[key];
  if (f) { try { const d = f(Object.assign({ role: key }, look)); if (d) return d; } catch (e) { console.warn('NPC-Modell ' + key + ': ' + e.message); } }
  return humanoidDef(look);
}
function cutMorvaineDef() {
  const E = typeof ENEMIES !== 'undefined' && ENEMIES.boss_morvaine;
  if (E && typeof enemyRigDef === 'function') { try { return enemyRigDef(E); } catch (e) { /* Rückfall */ } }
  return humanoidDef({ scale: 2.0, skin: '#d8c8e8', shirt: '#2a1a3a', sleeve: '#3a2050', pants: '#1a1028', robe: '#2a1a3a', hat: 'krone', hatCol: '#ff60c0', eyes: '#ff60e0', eyeEm: 2.5, cape: '#7a1a4a', capeEm: 0.3, shoulders: '#ff70d0', shouldersEm: 0.6, glowCore: '#ff60d0', hair: '#e8e0f0', longHair: true });
}

// ---------- Lieder ----------
Object.assign(SONGS, {
  cut_prolog: { bpm: 64, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4], bell: true, lead: true, leadLen: 8, leadWave: 'sine', arp: [0, 2, 4, 2] },
  cut_morvaine: { bpm: 76, root: 46, scale: [0, 1, 3, 5, 6, 8, 10], prog: [0, 1, 5, 0], dark: true, toms: true, drums: 0.15, leadWave: 'sawtooth', arp: [0, 3, 1, 4] },
  cut_heil: { bpm: 70, root: 57, scale: [0, 2, 4, 7, 9], prog: [0, 4, 5, 3], bell: true, lead: true, leadWave: 'sine', leadLen: 6, arp: [0, 1, 2, 3, 4, 3, 2, 1] },
  cut_fest: { bpm: 120, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 3, 4, 0, 5, 3, 4, 4], bell: true, drums: 0.4, arp: [0, 2, 4, 2, 1, 3, 5, 3], leadWave: 'square' },
  cut_abspann: { bpm: 78, root: 52, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 5, 3, 4, 0, 5, 1, 4], bell: true, lead: true, leadLen: 6, leadWave: 'sine', arp: [0, 2, 1, 3, 2, 4] },
});

// ---------- Kleine Bauhelfer ----------
function cutBx(m, x, y, z, w, h, d, o, ry = 0, rz = 0, rx = 0) { m.save().t(x, y, z); if (ry) m.ry(ry); if (rz) m.rz(rz); if (rx) m.rx(rx); m.box(w, h, d, o || {}); m.restore(); }
function cutCy(m, x, y, z, r0, r1, h, seg, o, rx = 0, rz = 0) { m.save().t(x, y, z); if (rx) m.rx(rx); if (rz) m.rz(rz); m.cyl(r0, r1, h, seg, o || {}); m.restore(); }
function cutSp(m, x, y, z, r, o) { m.save().t(x, y, z); m.sphere(r, o || {}); m.restore(); }

// ---------- Leuchtfeuer-Turm von Lichtwacht ----------
// Ursprung: Turmmitte am Boden. Laternenraum ab y≈7.35; Prismastein (eigenes Modell) bei y = CUT_PRISM_Y.
const CUT_PRISM_Y = 8.05;
regMesh('cut_turm', (m) => {
  // Sockel (achteckig, grob behauen)
  m.color('#8a8478', 0).mat('cobble'); m.cyl(2.55, 2.35, 0.75, 8, { flat: true });
  m.save().t(0, 0.75, 0); m.color('#a29a8a', 0); m.cyl(2.3, 2.15, 0.3, 8, { flat: true }); m.restore();
  // Schaft: helle Steinziegel, verjüngt
  m.color('#d8ccb4', 0).mat('brick');
  m.save().t(0, 1.05, 0); m.lathe([[1.78, 0], [1.7, 1.6], [1.58, 3.3], [1.45, 4.9], [1.36, 6.0]], 16); m.restore();
  const rAt = (y) => 1.78 - (y - 1.05) * 0.07;
  // Zierbänder
  m.color('#9a8f7c', 0).mat('stone');
  for (const y of [1.1, 3.0, 5.0]) { m.save().t(0, y, 0); m.torus(rAt(y) + 0.02, 0.11, 16, 5); m.restore(); }
  // Eingang: Bogentür mit Beschlägen, Stufen, Laterne
  m.color('#7c776c', 0).mat('cobble'); cutBx(m, 0, 0.12, rAt(0.5) + 0.55, 1.6, 0.24, 0.7, { bevel: 0.04 }); cutBx(m, 0, 0.36, rAt(0.6) + 0.3, 1.4, 0.24, 0.45, { bevel: 0.04 });
  m.color('#5a5448', 0).mat('stone'); m.save().t(0, 1.05, rAt(1.6) - 0.05); m.rx(Math.PI / 2); m.cyl(0.66, 0.66, 0.24, 12, { caps: true }); m.restore();
  m.color('#6b4428', 0).mat('plank'); cutBx(m, 0, 1.25, rAt(1.2) + 0.04, 1.0, 1.5, 0.14);
  m.save().t(0, 2.0, rAt(1.2) + 0.04); m.rx(Math.PI / 2); m.cyl(0.5, 0.5, 0.14, 10, { caps: true }); m.restore();
  m.color('#3a3530', 0).mat('metal'); for (const y of [0.85, 1.6]) cutBx(m, 0, y, rAt(1.2) + 0.13, 0.96, 0.07, 0.03);
  m.color('#e8c060', 0.3).mat('gold'); cutSp(m, 0.3, 1.3, rAt(1.2) + 0.15, 0.05, { seg: 6, rings: 4 });
  m.color('#2a2420', 0).mat('metal'); cutBx(m, 0.85, 2.15, rAt(2.1) + 0.12, 0.06, 0.06, 0.32);
  m.color('#ffd27a', 1.6).mat(-1); cutBx(m, 0.85, 1.95, rAt(2.1) + 0.26, 0.16, 0.22, 0.16, { bevel: 0.03 });
  // Fensterschlitze mit warmem Licht
  for (const [y, a] of [[2.6, Math.PI * 0.5], [2.6, -Math.PI * 0.5], [3.9, Math.PI], [4.2, 0.0], [5.4, Math.PI * 0.5], [5.6, -Math.PI * 0.75], [6.3, Math.PI * 0.25]]) {
    const r = rAt(y);
    m.save().ry(a).t(0, y, r - 0.02);
    m.color('#8f8676', 0).mat('stone'); m.box(0.42, 0.85, 0.14, { bevel: 0.03 });
    m.save().t(0, 0.47, 0); m.rx(Math.PI / 2); m.cyl(0.21, 0.21, 0.14, 8); m.restore();
    m.color('#ffcf73', 1.3).mat(-1); m.save().t(0, 0, 0.05); m.box(0.24, 0.62, 0.06); m.restore();
    m.restore();
  }
  // Efeu am Fuß
  m.color('#4a8a34', 0).mat('leaf').wind(0.25);
  for (const [a, y, s] of [[0.5, 1.4, 0.55], [2.4, 1.0, 0.7], [3.5, 1.9, 0.5], [5.2, 1.2, 0.6]]) { const r = rAt(y); m.save().t(Math.sin(a) * r, y, Math.cos(a) * r); m.foliage(s, 9, { seed: Math.floor(a * 10), size: 0.32 }); m.restore(); }
  m.wind(0);
  // Galerie: Holzboden auf Kragsteinen, Geländer
  const gy = 7.05;
  m.color('#8a7a64', 0).mat('stone');
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; m.save().ry(a).t(0, gy - 0.35, rAt(gy) + 0.2); m.box(0.24, 0.5, 0.5, { bevel: 0.04 }); m.restore(); }
  m.color('#7a5634', 0).mat('plank'); m.save().t(0, gy - 0.12, 0); m.cyl(2.25, 2.25, 0.24, 16, { caps: true }); m.restore();
  m.color('#5a3c22', 0).mat('wood');
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; cutCy(m, Math.sin(a) * 2.1, gy + 0.12, Math.cos(a) * 2.1, 0.05, 0.05, 0.7, 6); }
  m.save().t(0, gy + 0.82, 0); m.torus(2.1, 0.06, 20, 5); m.restore();
  m.save().t(0, gy + 0.45, 0); m.torus(2.1, 0.035, 20, 4); m.restore();
  // Laternenraum: Brüstung, Säulen, Ringbalken, Dach
  m.color('#cfc3ab', 0).mat('brick'); m.save().t(0, gy + 0.12, 0); m.cyl(1.3, 1.25, 0.45, 12, { caps: true }); m.restore();
  m.color('#e0b54a', 0.15).mat('gold'); m.save().t(0, gy + 0.6, 0); m.torus(1.27, 0.07, 14, 5); m.restore();
  m.color('#e8e0cc', 0).mat('marble');
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.26; m.save().t(Math.sin(a) * 1.15, gy + 0.55, Math.cos(a) * 1.15); m.cyl(0.1, 0.085, 1.65, 8); m.save().t(0, 1.6, 0); m.color('#d8a840', 0).mat('gold'); m.cyl(0.14, 0.14, 0.12, 8); m.restore(); m.restore(); }
  m.color('#d8a840', 0).mat('gold'); m.save().t(0, gy + 2.25, 0); m.torus(1.2, 0.12, 16, 6); m.restore();
  m.color('#36598c', 0).mat('shingle'); m.save().t(0, gy + 2.3, 0); m.cyl(1.85, 0.0001, 1.75, 12, { rings: 3 }); m.restore();
  m.color('#2a4670', 0).mat('shingle'); m.save().t(0, gy + 2.22, 0); m.cyl(1.9, 1.85, 0.12, 12); m.restore();
  m.color('#e8c050', 0.4).mat('gold'); cutSp(m, 0, gy + 4.12, 0, 0.16, { seg: 8, rings: 6 }); cutCy(m, 0, gy + 4.2, 0, 0.05, 0.0001, 0.7, 6);
  m.save().t(0, gy + 4.62, 0); m.rz(Math.PI / 4); m.color('#ffe9a0', 1.2); m.box(0.16, 0.16, 0.04); m.restore();
  // Feuerschale (der Prismastein sitzt darüber, eigenes Modell)
  m.color('#d8a840', 0.1).mat('gold'); m.save().t(0, gy + 0.55, 0); m.lathe([[0.08, 0], [0.32, 0.06], [0.55, 0.32], [0.66, 0.5], [0.58, 0.52], [0.42, 0.34]], 12); m.restore();
  m.color('#ffb050', 0.7).mat(-1); m.save().t(0, gy + 0.9, 0); m.disc(0.48, 12); m.restore();
  m.color('#c89838', 0).mat('gold');
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.save().ry(a).t(0, gy + 0.95, 0.42); m.rx(-0.35); m.cyl(0.04, 0.025, 0.55, 5); m.restore(); }
  // Banner von der Galerie (Wind am unteren Ende)
  for (const a of [Math.PI * 0.12, Math.PI * 1.12]) {
    m.save().ry(a).t(0, gy - 0.25, rAt(gy - 1) + 0.12);
    m.color('#2f5fa8', 0).mat('cloth'); m.save().s(1, -1, 1); m.card(0.95, 2.4, { windTop: 0.7, bend: 0.06 }); m.restore();
    m.color('#e6b84a', 0.15).mat('gold'); m.save().t(0, -0.9, 0.04).rz(Math.PI / 4); m.box(0.36, 0.36, 0.02); m.restore();
    m.color('#ffe9b0', 0.6); m.save().t(0, -0.9, 0.06).rz(Math.PI / 4); m.box(0.16, 0.16, 0.02); m.restore();
    m.color('#5a3c22', 0).mat('wood'); m.save().t(0, 0, 0.02).rz(Math.PI / 2); m.cyl(0.04, 0.04, 1.1, 6); m.restore();
    m.restore();
  }
  m.wind(0);
  m.jitter(0.05, 7); m.shadeByHeight(0, 2.5, 0.25);
});
// Prismastein: geschliffener Doppelkristall mit Begleitkristallen (Farbe über Tönung/Leuchten des Requisits)
regMesh('cut_prisma', (m) => {
  m.color('#effcff', 0.55).mat('crystal');
  m.cyl(0.0001, 0.42, 0.55, 6, { flat: true, caps: false });
  m.save().t(0, 0.55, 0); m.cyl(0.42, 0.37, 0.72, 6, { flat: true, caps: false }); m.restore();
  m.save().t(0, 1.27, 0); m.cyl(0.37, 0.0001, 0.6, 6, { flat: true, caps: false }); m.restore();
  m.color('#c8f2ff', 0.4);
  for (let i = 0; i < 4; i++) { m.save().ry(i * TAU / 4 + 0.4).t(0.3, 0.32, 0).rz(-0.55 - (i % 2) * 0.2); m.crystal(0.08, 0.5 + (i % 2) * 0.15); m.restore(); }
  m.color('#ffd8f8', 0.7); m.save().t(0, 0.62, 0); m.sphere(0.2, { seg: 6, rings: 4, flat: true }); m.restore();
});
// Verderbnis-Dornen um das Herz (wird beim Heilen ausgeblendet)
regMesh('cut_herzdornen', (m) => {
  m.color('#2a1428', 0).mat('crystal');
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU, up = (i % 3) - 1;
    m.save().ry(a).t(0, 0.7 + up * 0.35, 0.3).rx(1.1 + up * 0.25); m.cyl(0.08, 0.0001, 0.9 + (i % 2) * 0.35, 5, { flat: true }); m.restore();
  }
  m.color('#ff3aa0', 1.4); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; cutSp(m, Math.sin(a) * 0.55, 0.5 + (i % 2) * 0.5, Math.cos(a) * 0.55, 0.06, { seg: 5, rings: 3 }); }
});
// Splitter (klein, für Flugbahnen und Sammel-Orbit)
regMesh('cut_splitter', (m) => {
  m.color('#f2fdff', 1.5).mat('crystal');
  m.cyl(0.0001, 0.11, 0.16, 5, { flat: true, caps: false });
  m.save().t(0, 0.16, 0); m.cyl(0.11, 0.0001, 0.34, 5, { flat: true, caps: false }); m.restore();
  m.save().ry(1).t(0.07, 0.05, 0).rz(-0.6); m.cyl(0.05, 0.0001, 0.2, 4, { flat: true }); m.restore();
});

// ---------- Häuser von Lichtwacht ----------
// o: { w, d, h, wall, beam, roof, roofMat, stone (Steinwände statt Fachwerk), chimney, shutters, seed }
function cutHouse(m, o = {}) {
  const w = o.w || 4, d = o.d || 3.4, h = o.h || 2.5, b0 = 0.5, top = b0 + h, rh = o.rh || 2.1, ov = 0.45;
  // Fundament
  m.color(o.base || '#8a8478', 0).mat('cobble'); cutBx(m, 0, b0 / 2, 0, w + 0.3, b0, d + 0.3, { bevel: 0.07 });
  // Wände
  if (o.stone) { m.color(o.wall || '#bdb19a', 0).mat('brick'); } else { m.color(o.wall || '#efe2c4', 0).mat('smooth'); }
  cutBx(m, 0, b0 + h / 2, 0, w, h, d, { bevel: 0.03 });
  // Giebelwände (Dreieck)
  m.save().t(0, top, 0); m.extrude([[-w / 2, 0], [w / 2, 0], [0, rh * 0.94]], d - 0.04); m.restore();
  // Fachwerk oder Eckquader
  if (!o.stone) {
    m.color(o.beam || '#5a3b24', 0).mat('wood');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cutBx(m, sx * w / 2, b0 + h / 2, sz * d / 2, 0.2, h + 0.05, 0.2);
    for (const yy of [b0 + 0.06, top - 0.06, b0 + h * 0.52]) { cutBx(m, 0, yy, d / 2 + 0.03, w, 0.14, 0.08); cutBx(m, 0, yy, -d / 2 - 0.03, w, 0.14, 0.08); cutBx(m, w / 2 + 0.03, yy, 0, 0.08, 0.14, d); cutBx(m, -w / 2 - 0.03, yy, 0, 0.08, 0.14, d); }
    // Streben in den Eckfeldern (vorne/hinten), Ständer an den Seiten
    const ph = h * 0.46, pw = w * 0.2, ang = Math.atan2(pw, ph), len = Math.hypot(pw, ph);
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) cutBx(m, sx * (w / 2 - pw / 2 - 0.08), b0 + h * 0.76, sz * (d / 2 + 0.03), 0.1, len, 0.07, null, 0, sx * ang);
    for (const sx of [-1, 1]) { cutBx(m, sx * (w / 2 + 0.03), b0 + h / 2, 0, 0.07, h, 0.12); cutBx(m, sx * (w / 2 + 0.03), b0 + h * 0.26, d * 0.25, 0.07, Math.hypot(h * 0.46, d * 0.5), 0.1, null, 0, 0, Math.atan2(d * 0.5, h * 0.46)); }
    // Giebelbalken
    for (const sz of [-1, 1]) { cutBx(m, 0, top + rh * 0.42, sz * (d / 2 - 0.0), 0.12, rh * 0.84, 0.08); cutBx(m, 0, top + rh * 0.3, sz * (d / 2 + 0.02), w * 0.62, 0.1, 0.08); }
  } else {
    m.color('#a69a84', 0).mat('stone');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) cutBx(m, sx * w / 2, b0 + 0.3 + i * h / 4, sz * d / 2, i % 2 ? 0.38 : 0.28, h / 4 - 0.04, i % 2 ? 0.28 : 0.38, { bevel: 0.04 });
  }
  // Fenster (Rahmen, Sprossen, Licht, Blumenkasten, Läden)
  const win = (x, y, z, ry) => {
    m.save().t(x, y, z).ry(ry);
    m.color('#4a3220', 0).mat('wood'); m.box(0.78, 0.74, 0.08);
    m.color('#ffd889', 0.85).mat(-1); m.save().t(0, 0, 0.04); m.box(0.58, 0.54, 0.03); m.restore();
    m.color('#3a2818', 0).mat('wood'); m.save().t(0, 0, 0.065); m.box(0.05, 0.56, 0.03); m.box(0.58, 0.05, 0.03); m.restore();
    m.color(o.shutters || '#3f6f9c', 0).mat('plank'); m.save().t(-0.52, 0, 0.05).ry(-0.35); m.box(0.32, 0.72, 0.05, { bevel: 0.01 }); m.restore(); m.save().t(0.52, 0, 0.05).ry(0.35); m.box(0.32, 0.72, 0.05, { bevel: 0.01 }); m.restore();
    m.color('#6a4428', 0).mat('plank'); m.save().t(0, -0.46, 0.13); m.box(0.84, 0.16, 0.22, { bevel: 0.02 }); m.restore();
    m.color('#4f8a36', 0).mat('leaf').wind(0.3); m.save().t(0, -0.36, 0.13); m.foliage(0.28, 6, { seed: Math.floor(x * 7 + z * 3 + 11), size: 0.18 }); m.restore(); m.wind(0);
    m.mat(-1); for (let i = 0; i < 4; i++) { m.color(['#e84a4a', '#ffd040', '#f088c8', '#ffffff'][(i + Math.floor(x * 3)) & 3], 0.15); cutSp(m, -0.28 + i * 0.19, -0.27, 0.2, 0.06, { seg: 5, rings: 3 }); }
    m.restore();
  };
  win(-w * 0.27, b0 + h * 0.5, d / 2 + 0.05, 0); win(w * 0.27, b0 + h * 0.5, -d / 2 - 0.05, Math.PI);
  win(w / 2 + 0.05, b0 + h * 0.5, 0, Math.PI / 2); win(-w / 2 - 0.05, b0 + h * 0.5, 0, -Math.PI / 2);
  // Tür mit Vordach und Laterne
  m.color('#6b4426', 0).mat('plank'); cutBx(m, w * 0.22, b0 + 0.82, d / 2 + 0.06, 0.86, 1.64, 0.1);
  m.color('#3a3530', 0).mat('metal'); cutBx(m, w * 0.22, b0 + 0.5, d / 2 + 0.12, 0.8, 0.06, 0.03); cutBx(m, w * 0.22, b0 + 1.25, d / 2 + 0.12, 0.8, 0.06, 0.03);
  m.color('#e8c060', 0.3).mat('gold'); cutSp(m, w * 0.22 + 0.28, b0 + 0.85, d / 2 + 0.14, 0.045, { seg: 6, rings: 4 });
  m.color('#5a3b24', 0).mat('wood'); cutBx(m, w * 0.22, b0 + 1.82, d / 2 + 0.32, 1.25, 0.08, 0.6, null, 0, 0, 0.32);
  m.color('#2a2420', 0).mat('metal'); cutBx(m, w * 0.22 - 0.7, b0 + 1.6, d / 2 + 0.2, 0.05, 0.05, 0.3);
  m.color('#ffcf73', 1.5).mat(-1); cutBx(m, w * 0.22 - 0.7, b0 + 1.42, d / 2 + 0.32, 0.14, 0.2, 0.14, { bevel: 0.03 });
  // Dach: zwei Dachflächen mit Überstand, First
  const run = w / 2 + ov, ang = Math.atan2(rh, run), sl = Math.hypot(run, rh) + 0.12;
  m.color(o.roof || '#c9a04a', 0).mat(o.roofMat || 'thatch');
  for (const sx of [-1, 1]) cutBx(m, sx * run / 2, top + rh / 2 - 0.12, 0, sl, 0.24, d + 0.85, { bevel: 0.06 }, 0, -sx * ang);
  m.color(o.ridge || '#8a6a32', 0).mat(o.roofMat === 'shingle' ? 'shingle' : 'wood'); cutCy(m, 0, top + rh - 0.02, -(d + 0.9) / 2, 0.15, 0.15, d + 0.9, 8, null, Math.PI / 2);
  // Schornstein
  if (o.chimney !== false) {
    m.color('#8a7f70', 0).mat('cobble'); cutBx(m, -w * 0.24, top + rh * 0.62, -d * 0.18, 0.55, rh * 1.15, 0.55, { bevel: 0.05 });
    m.color('#5a5248', 0).mat('stone'); cutBx(m, -w * 0.24, top + rh * 1.2 + 0.05, -d * 0.18, 0.68, 0.14, 0.68, { bevel: 0.03 });
  }
  // Holzstapel / Fass an der Seite
  m.color('#7a5432', 0).mat('wood'); for (let i = 0; i < 3; i++) cutCy(m, -w / 2 - 0.35, b0 * 0.3 + 0.16 + i * 0.25, -d * 0.3 + (i % 2) * 0.12, 0.13, 0.13, 0.9, 7, null, Math.PI / 2);
  m.jitter(0.06, o.seed || 3); m.shadeByHeight(0, 1.2, 0.3);
}
regMesh('cut_haus_a', (m) => cutHouse(m, { seed: 1 }));
regMesh('cut_haus_b', (m) => cutHouse(m, { seed: 2, stone: true, roof: '#a8503a', roofMat: 'shingle', ridge: '#7a3a2a', shutters: '#2f6a3a', w: 3.8, d: 3.6, h: 2.3 }));
regMesh('cut_haus_c', (m) => cutHouse(m, { seed: 3, w: 4.8, d: 3.8, h: 2.8, rh: 2.4, roof: '#3e5f8e', roofMat: 'shingle', ridge: '#2a4060', wall: '#f2e6cc', beam: '#4a2e1a', shutters: '#9a3a2a' }));

// ---------- Windmühle ----------
regMesh('cut_muehle', (m) => {
  m.color('#8a8478', 0).mat('cobble'); m.cyl(2.0, 1.9, 0.5, 10, { flat: true });
  m.color('#ece0c4', 0).mat('smooth'); m.save().t(0, 0.5, 0); m.lathe([[1.75, 0], [1.6, 2], [1.35, 4.2], [1.2, 5.2]], 12); m.restore();
  m.color('#5a3b24', 0).mat('wood'); for (const y of [0.55, 2.6, 5.6]) { m.save().t(0, y, 0); m.torus(1.75 - (y - 0.5) * 0.105, 0.06, 12, 4); m.restore(); }
  m.color('#6b4426', 0).mat('plank'); cutBx(m, 0, 1.3, 1.68, 0.8, 1.5, 0.12);
  m.color('#ffd889', 0.7).mat(-1); cutBx(m, 0, 3.6, 1.42, 0.4, 0.5, 0.1); cutBx(m, 1.3, 2.4, 0.3, 0.1, 0.5, 0.4);
  m.color('#9a4a32', 0).mat('shingle'); m.save().t(0, 5.65, 0); m.cyl(1.55, 0.0001, 1.8, 10, { rings: 2 }); m.restore();
  m.color('#5a3b24', 0).mat('wood'); cutCy(m, 0, 6.0, 0.9, 0.18, 0.18, 0.9, 8, null, Math.PI / 2);
  m.jitter(0.05, 4); m.shadeByHeight(0, 1.5, 0.25);
});
regMesh('cut_muehle_rad', (m) => { // in XY-Ebene, dreht um Z
  m.color('#5a3b24', 0).mat('wood'); m.save().rx(Math.PI / 2); m.cyl(0.28, 0.28, 0.3, 8); m.restore();
  for (let i = 0; i < 4; i++) {
    m.save().rz(i * Math.PI / 2);
    m.color('#5a3b24', 0).mat('wood'); cutBx(m, 0, 2.2, 0.1, 0.14, 4.3, 0.1);
    m.color('#e8dcc0', 0).mat('cloth'); m.save().t(0.36, 0.7, 0.12); m.card(0.6, 3.5, { windTop: 0 }); m.restore();
    m.color('#6b4a2c', 0).mat('wood'); for (let k = 0; k < 5; k++) cutBx(m, 0.36, 0.9 + k * 0.75, 0.15, 0.62, 0.05, 0.04);
    m.restore();
  }
});

// ---------- Bäume, Felsen, Pflanzen ----------
regMesh('cut_eiche', (m) => {
  m.color('#5e4128', 0).mat('bark');
  m.tube([[0, -0.2, 0], [0.05, 1.2, 0.02], [0.18, 2.4, -0.05]], (t) => 0.36 * (1 - t) + 0.16, 8);
  for (const [a, l] of [[0.4, 1.2], [2.5, 1.0], [4.4, 1.3]]) m.tube([[0.1, 1.9, 0], [Math.cos(a) * l * 0.6, 2.4, Math.sin(a) * l * 0.6], [Math.cos(a) * l, 3.0, Math.sin(a) * l]], (t) => 0.12 * (1 - t) + 0.04, 6);
  for (const a of [0, 2.1, 4.2]) m.tube([[0, 0.25, 0], [Math.cos(a) * 0.45, 0.02, Math.sin(a) * 0.45], [Math.cos(a) * 0.7, -0.1, Math.sin(a) * 0.7]], (t) => 0.16 * (1 - t) + 0.04, 5);
  m.shadeByHeight(-0.2, 2, 0.4);
  const greens = ['#4f9a38', '#5fae42', '#447f30', '#69b84a', '#3f7a2c'];
  m.mat('leaf').wind(0.35);
  for (const [x, y, z, r, i] of [[0, 3.4, 0, 1.45, 0], [0.9, 3.0, 0.4, 1.0, 1], [-0.85, 3.1, -0.3, 1.05, 2], [0.2, 3.0, -0.95, 0.95, 3], [-0.2, 4.1, 0.3, 0.95, 4], [0.5, 2.9, 0.9, 0.8, 1]]) {
    m.color(greens[i], 0); cutSp(m, x, y, z, r, { seg: 9, rings: 6, noise: 0.28, seed: 3 + i * 5, sy: 0.82 });
    m.color(greens[(i + 2) % 5], 0); m.save().t(x, y + 0.1, z); m.foliage(r * 1.05, 8, { seed: 11 + i, size: r * 0.55 }); m.restore();
  }
  m.wind(0); m.jitter(0.07, 5);
});
regMesh('cut_tanne', (m) => {
  m.color('#4a3220', 0).mat('bark'); m.cyl(0.2, 0.08, 4.6, 7);
  const tiers = [[0.7, 1.6, 1.5], [1.5, 1.35, 1.35], [2.3, 1.1, 1.2], [3.05, 0.82, 1.05], [3.75, 0.52, 0.95]];
  tiers.forEach(([y, r, h], i) => { m.color(['#2f6a3a', '#357442', '#2a5e34', '#3a7c46', '#2f6a3a'][i], 0).mat('leaf').wind(0.12 + i * 0.05); m.save().t(0, y, 0); m.cyl(r, 0.04, h, 9, { noise: 0.35, seed: 7 + i, rings: 2 }); m.restore(); });
  m.wind(0); m.jitter(0.08, 9); m.shadeByHeight(0, 2.5, 0.3);
});
regMesh('cut_baum_tot', (m) => {
  m.color('#2a2230', 0).mat('bark');
  m.tube([[0, -0.2, 0], [0.2, 1.0, 0.1], [-0.1, 2.0, -0.05], [0.25, 3.0, 0.1]], (t) => 0.3 * (1 - t) + 0.05, 7);
  for (const [a, y, l] of [[0.6, 1.5, 1.2], [2.6, 2.0, 1.0], [4.2, 2.5, 0.9], [5.4, 1.2, 0.8]]) m.tube([[0, y, 0], [Math.cos(a) * l * 0.5, y + 0.5, Math.sin(a) * l * 0.5], [Math.cos(a) * l, y + 0.4, Math.sin(a) * l], [Math.cos(a) * l * 1.2, y + 0.9, Math.sin(a) * l * 1.2]], (t) => 0.09 * (1 - t) + 0.02, 5);
  m.color('#ff4ab0', 1.2).mat('crystal');
  for (const [a, y, l] of [[0.6, 2.3, 1.2], [2.6, 2.4, 1.0], [4.2, 2.9, 0.9]]) { m.save().t(Math.cos(a) * l * 1.2, y, Math.sin(a) * l * 1.2); m.crystal(0.08, 0.35); m.restore(); }
  m.jitter(0.06, 2);
});
regMesh('cut_fels', (m) => {
  m.color('#8c877c', 0).mat('stone'); m.rock(0.95, { seed: 21 }); m.save().t(0.8, 0, 0.4); m.rock(0.5, { seed: 22 }); m.restore(); m.save().t(-0.6, 0, 0.5); m.rock(0.35, { seed: 23 }); m.restore();
  m.color('#5a8a3a', 0).mat('moss'); m.save().t(0.05, 0.55, 0); m.sphere(0.55, { seg: 8, rings: 4, hemi: true, sy: 0.35, noise: 0.3, seed: 4 }); m.restore();
  m.jitter(0.08, 3);
});
regMesh('cut_busch', (m) => {
  m.color('#3f7a2e', 0).mat('leaf').wind(0.3); cutSp(m, 0, 0.35, 0, 0.45, { seg: 8, rings: 5, noise: 0.35, seed: 9, sy: 0.8 });
  m.color('#57923c', 0); m.save().t(0, 0.4, 0); m.foliage(0.55, 10, { seed: 4, size: 0.4 }); m.restore();
  m.mat(-1).wind(0.2); for (let i = 0; i < 6; i++) { const a = i * 1.7; m.color(i % 2 ? '#ffe070' : '#ff8ab0', 0.2); cutSp(m, Math.cos(a) * 0.38, 0.45 + (i % 3) * 0.12, Math.sin(a) * 0.38, 0.06, { seg: 5, rings: 3 }); }
  m.wind(0); m.jitter(0.08, 6);
});
regMesh('cut_blumen', (m) => {
  m.mat('leaf').wind(0.5);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = 0.12 + (i % 3) * 0.1, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.28 + (i % 4) * 0.07;
    m.color('#4f8a34', 0); cutCy(m, x, 0, z, 0.012, 0.01, h, 4);
    m.color(['#ff6a8a', '#ffd84a', '#ffffff', '#a07aff', '#ff9a40'][i % 5], 0.12).mat('cloth'); m.save().t(x, h, z); m.sphere(0.055, { seg: 6, rings: 3, sy: 0.6 }); m.restore(); m.mat('leaf');
  }
  m.wind(0);
});

// ---------- Zäune, Laternen, Brunnen, Brücke ----------
regMesh('cut_zaun', (m) => { // 3 m lang entlang X
  m.color('#7a5634', 0).mat('wood');
  for (const x of [-1.5, 0, 1.5]) cutBx(m, x, 0.5, 0, 0.14, 1.0, 0.14, { bevel: 0.03 });
  for (const y of [0.4, 0.78]) cutBx(m, 0, y, 0.06, 3.1, 0.1, 0.06, null, 0, (y - 0.6) * 0.06);
  m.jitter(0.08, 2);
});
regMesh('cut_laterne', (m) => {
  m.color('#3a3028', 0).mat('metal'); m.cyl(0.16, 0.12, 0.2, 8); cutCy(m, 0, 0.2, 0, 0.06, 0.05, 2.5, 6);
  cutBx(m, 0.25, 2.62, 0, 0.6, 0.06, 0.06); cutBx(m, 0.5, 2.5, 0, 0.04, 0.2, 0.04);
  m.save().t(0.5, 2.05, 0); m.color('#2a2420', 0); m.cyl(0.16, 0.12, 0.06, 6); m.save().t(0, 0.42, 0); m.cyl(0.2, 0.0001, 0.18, 6); m.restore();
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; cutBx(m, Math.sin(a) * 0.14, 0.24, Math.cos(a) * 0.14, 0.03, 0.38, 0.03); }
  m.color('#ffcf73', 1.8).mat(-1); m.save().t(0, 0.06, 0); m.cyl(0.12, 0.1, 0.36, 6); m.restore(); m.restore();
});
regMesh('cut_brunnen', (m) => {
  m.color('#9a9284', 0).mat('cobble'); m.cyl(1.0, 1.0, 0.8, 12, { noBottom: true }); m.color('#3a6a8a', 0.1).mat(-1); m.save().t(0, 0.62, 0); m.disc(0.85, 12); m.restore();
  m.color('#5a3b24', 0).mat('wood'); for (const sx of [-1, 1]) cutBx(m, sx * 0.85, 1.4, 0, 0.14, 1.6, 0.14); cutCy(m, -0.9, 2.05, 0, 0.07, 0.07, 1.8, 6, null, 0, -Math.PI / 2);
  m.color('#a8503a', 0).mat('shingle'); m.save().t(0, 2.2, 0); m.wedge(2.3, 0.7, 1.3); m.restore();
  m.color('#6b4a2c', 0).mat('wood'); cutCy(m, 0, 1.2, 0, 0.16, 0.13, 0.28, 8);
  m.jitter(0.06, 8);
});
regMesh('cut_bruecke', (m) => { // Steinbogen, 8 m entlang Z
  m.color('#9a9284', 0).mat('cobble');
  for (let i = 0; i < 9; i++) { const t = i / 8, y = Math.sin(t * Math.PI) * 1.0; cutBx(m, 0, y + 0.2, -4 + i, 2.6, 0.4, 1.02, { bevel: 0.04 }); }
  for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 8, y = Math.sin(t * Math.PI) * 1.0; cutBx(m, sx * 1.2, y + 0.65, -4 + i, 0.25, 0.5, 1.0, { bevel: 0.03 }); }
  m.color('#8a8274', 0).mat('stone'); for (const z of [-2.6, 2.6]) cutBx(m, 0, -0.8, z, 2.4, 2.2, 1.0, { bevel: 0.05 });
  m.jitter(0.07, 12); m.shadeByHeight(-1.5, 1, 0.35);
});
regMesh('cut_fahne', (m) => {
  m.color('#5a3b24', 0).mat('wood'); m.cyl(0.07, 0.05, 4.2, 6); m.color('#e0b04a', 0.2).mat('gold'); cutSp(m, 0, 4.25, 0, 0.1, { seg: 6, rings: 4 });
  m.save().t(0.62, 3.0, 0).rz(-Math.PI / 2); m.color('#2f5fa8', 0).mat('cloth'); m.card(1.1, 1.15, { windTop: 0.8, bend: 0.1 }); m.restore();
  m.color('#e6b84a', 0.2).mat('gold'); m.save().t(0.55, 3.0, 0.03).rz(Math.PI / 4); m.box(0.3, 0.3, 0.02); m.restore();
});

// ---------- Verderbnis ----------
regMesh('cut_vkristall', (m) => {
  const cr = (x, z, h, r, tx, tz, col, em) => { m.color(col, em).mat('crystal'); m.save().t(x, -0.1, z).rx(tx).rz(tz); m.crystal(r, h, { seg: 5 }); m.restore(); };
  cr(0, 0, 2.2, 0.36, 0, 0, '#3a1a44', 0.25); cr(0.45, 0.2, 1.4, 0.24, 0.2, -0.45, '#4a1e54', 0.3); cr(-0.4, 0.25, 1.6, 0.26, 0.25, 0.4, '#3a1a44', 0.25);
  cr(0.1, -0.45, 1.1, 0.2, -0.45, 0.1, '#5a2464', 0.35); cr(-0.25, -0.3, 0.8, 0.16, -0.3, 0.5, '#ff4ab0', 1.4); cr(0.35, -0.2, 0.7, 0.14, -0.2, -0.6, '#ff6ac8', 1.3);
  m.color('#ff4ab0', 1.5).mat(-1); for (const [x, y, z] of [[0, 2.05, 0], [0.75, 1.2, 0.25], [-0.68, 1.4, 0.4]]) cutSp(m, x, y, z, 0.07, { seg: 5, rings: 3 });
  m.color('#1e1424', 0).mat('stone'); m.rock(0.55, { seed: 31, sy: 0.4 });
});
regMesh('cut_vranke', (m) => {
  m.color('#2a1830', 0).mat('bark');
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1, pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([Math.cos(a + t * 2.2) * (0.3 + t * 0.6), t * 1.8 + Math.sin(t * 6 + k) * 0.15, Math.sin(a + t * 2.2) * (0.3 + t * 0.6)]); }
    m.tube(pts, (t) => 0.12 * (1 - t) + 0.02, 6);
    m.color('#ff4ab0', 1.2).mat('crystal'); m.save().t(pts[6][0], pts[6][1], pts[6][2]); m.crystal(0.05, 0.22); m.restore(); m.color('#2a1830', 0).mat('bark');
    for (let i = 1; i < 6; i++) { const p = pts[i]; m.save().t(p[0], p[1], p[2]).ry(i * 1.3).rz(1.1); m.cyl(0.03, 0.0001, 0.18, 4); m.restore(); }
  }
});

// ---------- Thronsaal der Splitterkönigin ----------
regMesh('cut_thron', (m) => {
  m.color('#2a2230', 0).mat('marble');
  cutBx(m, 0, 0.25, 0, 3.4, 0.5, 2.6, { bevel: 0.06 }); cutBx(m, 0, 0.65, -0.2, 2.6, 0.3, 2.0, { bevel: 0.05 });
  cutBx(m, 0, 1.15, -0.1, 1.6, 0.7, 1.3, { bevel: 0.06 });
  m.color('#5a1a40', 0).mat('fabric'); cutBx(m, 0, 1.55, 0.0, 1.4, 0.14, 1.1, { bevel: 0.05 });
  m.color('#2a2230', 0).mat('marble'); cutBx(m, 0, 3.0, -0.72, 1.7, 3.6, 0.36, { bevel: 0.08 });
  for (const sx of [-1, 1]) { cutBx(m, sx * 0.9, 1.85, -0.1, 0.3, 0.55, 1.3, { bevel: 0.05 }); m.color('#ff60c0', 0.9).mat('crystal'); cutSp(m, sx * 0.9, 2.18, 0.45, 0.13, { seg: 6, rings: 4, flat: true }); m.color('#2a2230', 0).mat('marble'); }
  // Kristallkrone der Lehne
  for (let i = 0; i < 7; i++) {
    const t = i / 6 - 0.5, h = 1.6 + (1 - Math.abs(t) * 2) * 1.4;
    m.color(i % 2 ? '#3a1a44' : '#ff4ab0', i % 2 ? 0.3 : 1.2).mat('crystal'); m.save().t(t * 2.0, 4.4, -0.75).rz(-t * 0.7); m.crystal(0.16 + (i % 2) * 0.05, h, { seg: 5 }); m.restore();
  }
  m.color('#e0b04a', 0.25).mat('gold'); cutBx(m, 0, 4.7, -0.52, 0.5, 0.5, 0.08, null, 0, Math.PI / 4);
  m.color('#ff60e0', 1.6).mat(-1); cutBx(m, 0, 4.7, -0.47, 0.24, 0.24, 0.06, null, 0, Math.PI / 4);
  m.jitter(0.05, 13);
});
regMesh('cut_saeule', (m) => {
  m.color('#3a3238', 0).mat('marble');
  m.lathe([[0.9, 0], [0.9, 0.3], [0.75, 0.42], [0.7, 0.6], [0.62, 0.62]], 10);
  m.save().t(0, 0.6, 0); m.cyl(0.55, 0.5, 7.0, 10, { caps: false, rings: 3 }); m.restore();
  m.color('#2e282e', 0); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; cutBx(m, Math.sin(a) * 0.52, 4.1, Math.cos(a) * 0.52, 0.1, 6.8, 0.1, null, a); }
  m.color('#3a3238', 0); m.save().t(0, 7.6, 0); m.lathe([[0.5, 0], [0.75, 0.3], [0.9, 0.5], [0.9, 0.8], [0, 0.8]], 10); m.restore();
  m.color('#ff4ab0', 1.0).mat('crystal'); m.save().t(0, 6.2, 0.5).rx(0.6); m.crystal(0.12, 0.6); m.restore();
  m.color('#5a1a40', 0).mat('cloth').wind(0.3); m.save().t(0, 7.2, 0.58).s(1, -1, 1); m.card(0.8, 2.6, { windTop: 0.6 }); m.restore(); m.wind(0);
  m.color('#ff70d0', 0.7).mat(-1); m.save().t(0, 6.1, 0.62).rz(Math.PI / 4); m.box(0.26, 0.26, 0.02); m.restore();
  m.jitter(0.05, 4); m.shadeByHeight(0, 3, 0.35);
});
regMesh('cut_saeule_bruch', (m) => {
  m.color('#3a3238', 0).mat('marble');
  m.lathe([[0.9, 0], [0.9, 0.3], [0.75, 0.42], [0.7, 0.6], [0.62, 0.62]], 10);
  m.save().t(0, 0.6, 0); m.cyl(0.55, 0.52, 2.6, 10, { caps: false, noise: 0.08, seed: 3 }); m.restore();
  m.save().t(0, 3.2, 0).rz(0.2); m.cyl(0.52, 0.3, 0.6, 7, { flat: true, noise: 0.4, seed: 5 }); m.restore();
  m.save().t(1.9, 0.55, 0.4).rz(Math.PI / 2 - 0.05).ry(0.3); m.cyl(0.5, 0.48, 2.6, 10, { noise: 0.06, seed: 6 }); m.restore();
  m.color('#2a2228', 0).mat('stone'); for (let i = 0; i < 5; i++) { m.save().t(-0.8 + i * 0.6, 0.05, 1.0 + (i % 2) * 0.4); m.rock(0.22 + (i % 3) * 0.08, { seed: 40 + i }); m.restore(); }
  m.jitter(0.05, 5);
});
regMesh('cut_kohlenbecken', (m) => {
  m.color('#2a2228', 0).mat('metal'); m.lathe([[0.4, 0], [0.18, 0.1], [0.14, 0.9], [0.5, 1.15], [0.7, 1.45], [0.6, 1.5], [0.2, 1.3]], 10);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.save().ry(a).t(0, 0.5, 0.3).rx(0.5); m.cyl(0.05, 0.03, 0.7, 5); m.restore(); }
  m.color('#ff60c0', 1.2).mat('crystal'); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; m.save().t(Math.sin(a) * 0.3, 1.3, Math.cos(a) * 0.3).rx(Math.cos(a) * 0.3).rz(-Math.sin(a) * 0.3); m.crystal(0.08, 0.35); m.restore(); }
  m.color('#ff8ad8', 1.6).mat(-1); m.save().t(0, 1.4, 0); m.disc(0.5, 10); m.restore();
});
regMesh('cut_banner_dunkel', (m) => {
  m.color('#2a2228', 0).mat('metal'); cutCy(m, -0.75, 0, 0, 0.05, 0.05, 1.5, 6, null, 0, -Math.PI / 2);
  m.color('#4a1238', 0).mat('cloth').wind(0.5); m.save().s(1, -1, 1); m.card(1.3, 3.4, { windTop: 0.5, bend: 0.08 }); m.restore(); m.wind(0);
  m.color('#ff60c0', 0.9).mat(-1); m.save().t(0, -1.2, 0.03).rz(Math.PI / 4); m.box(0.5, 0.5, 0.02); m.restore();
  m.color('#1a0c18', 0).mat(-1); m.save().t(0, -1.2, 0.04).rz(Math.PI / 4); m.box(0.28, 0.28, 0.02); m.restore();
  m.color('#ff60c0', 0.9).mat(-1); m.save().t(0, -1.2, 0.05); m.box(0.08, 0.34, 0.02); m.restore();
  m.color('#e0b04a', 0.2).mat('gold'); for (let i = 0; i < 5; i++) cutBx(m, -0.52 + i * 0.26, -3.35, 0.02, 0.12, 0.2, 0.02, null, 0, Math.PI / 4);
});
regMesh('cut_ketten', (m) => {
  m.color('#3a3438', 0).mat('chain');
  for (let i = 0; i < 9; i++) { m.save().t(0, -i * 0.3, 0).ry(i % 2 ? Math.PI / 2 : 0).rx(Math.PI / 2); m.torus(0.12, 0.035, 8, 4); m.restore(); }
});

// ---------- Fest in Lichtwacht ----------
regMesh('cut_tisch', (m) => { // 4 m lang entlang X, mit Bänken und Speisen
  m.color('#8a6038', 0).mat('plank'); cutBx(m, 0, 0.82, 0, 4.0, 0.1, 1.0, { bevel: 0.02 });
  m.color('#6a4628', 0).mat('wood'); for (const sx of [-1.7, 1.7]) for (const sz of [-0.35, 0.35]) cutBx(m, sx, 0.4, sz, 0.1, 0.8, 0.1);
  for (const sz of [-0.95, 0.95]) { cutBx(m, 0, 0.45, sz, 3.8, 0.08, 0.36, { bevel: 0.02 }); for (const sx of [-1.6, 1.6]) cutBx(m, sx, 0.22, sz, 0.08, 0.44, 0.3); }
  m.color('#efe6d2', 0).mat('cloth'); cutBx(m, 0, 0.88, 0, 3.6, 0.02, 0.6);
  for (let i = 0; i < 6; i++) {
    const x = -1.5 + i * 0.6, sz = i % 2 ? 0.2 : -0.2;
    m.color('#d8d0c0', 0).mat('smooth'); m.save().t(x, 0.9, sz); m.cyl(0.15, 0.13, 0.03, 10); m.restore();
    m.color('#a8682a', 0).mat('wood'); m.save().t(x + 0.18, 0.9, -sz * 1.2); m.cyl(0.06, 0.07, 0.17, 7); m.restore();
    m.color('#f2e8c8', 0.05).mat('smooth'); m.save().t(x + 0.18, 1.07, -sz * 1.2); m.disc(0.055, 7); m.restore();
  }
  m.color('#c88a3a', 0).mat('smooth'); cutSp(m, -0.6, 1.02, 0, 0.22, { seg: 8, rings: 5, sy: 0.55 }); cutSp(m, 0.9, 1.0, 0.05, 0.18, { seg: 8, rings: 5, sy: 0.6 });
  m.color('#b04a30', 0); cutSp(m, 0.3, 1.0, -0.05, 0.16, { seg: 8, rings: 5, sy: 0.8 });
  for (let i = 0; i < 5; i++) { m.color(['#e84a3a', '#ffd040', '#8acd48', '#e86a2a', '#c84ad8'][i], 0).mat('smooth'); cutSp(m, 1.35 + (i % 2) * 0.12, 0.98 + Math.floor(i / 2) * 0.06, -0.12 + i * 0.06, 0.06, { seg: 6, rings: 4 }); }
  m.color('#ffe9a0', 1.6).mat(-1); for (const x of [-1.2, 0.0, 1.2]) cutCy(m, x, 0.9, 0, 0.035, 0.035, 0.22, 6);
  m.jitter(0.05, 3);
});
regMesh('cut_wimpel', (m) => { // Wimpelkette 8 m entlang X zwischen zwei Masten
  m.color('#6a4628', 0).mat('wood'); for (const sx of [-4, 4]) cutCy(m, sx, 0, 0, 0.08, 0.06, 3.6, 6);
  const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([-4 + t * 8, 3.4 - Math.sin(t * Math.PI) * 0.7, 0]); }
  m.color('#e8dcc0', 0).mat('rope'); m.tube(pts, 0.025, 4, { caps: false });
  const cols = ['#e84a4a', '#ffd040', '#3a8ad0', '#6acd48', '#f08ac8', '#ff9a30'];
  m.mat('cloth');
  for (let i = 1; i < 12; i++) { const p = pts[i]; m.color(cols[i % cols.length], 0.1); m.save().t(p[0], p[1] - 0.02, 0).s(1, -1, 1); m.wind(0.6); m.triFlat([-0.22, 0, 0], [0.22, 0, 0], [0, 0.5, 0.02]); m.wind(0); m.restore(); }
});
regMesh('cut_lampions', (m) => { // Lampionkette 8 m entlang X
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([-4 + t * 8, 3.6 - Math.sin(t * Math.PI) * 0.8, 0]); }
  m.color('#3a3028', 0).mat('rope'); m.tube(pts, 0.02, 4, { caps: false });
  for (let i = 1; i < 10; i++) { const p = pts[i]; m.color(['#ffb04a', '#ff6a4a', '#ffe070', '#ff8ac8'][i % 4], 1.5).mat('paper'); m.save().t(p[0], p[1] - 0.32, 0); m.sphere(0.2, { seg: 8, rings: 6, sy: 1.25 }); m.restore(); m.color('#2a2420', 0).mat(-1); cutCy(m, p[0], p[1] - 0.1, 0, 0.07, 0.07, 0.06, 6); }
});
regMesh('cut_feuerstelle', (m) => {
  m.color('#7a766c', 0).mat('stone'); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; m.save().t(Math.sin(a) * 1.0, 0, Math.cos(a) * 1.0); m.rock(0.24, { seed: 50 + i, sy: 0.6 }); m.restore(); }
  m.color('#5a3b22', 0).mat('bark'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.save().ry(a).t(0, 0.05, 0.35).rx(-0.95); m.cyl(0.09, 0.07, 1.1, 6); m.restore(); }
  m.color('#ff8a30', 1.6).mat(-1); m.save().t(0, 0.05, 0); m.sphere(0.4, { seg: 7, rings: 4, hemi: true, sy: 0.5 }); m.restore();
  m.color('#2a1a10', 0).mat('dirt'); m.save().t(0, 0.01, 0); m.disc(0.9, 10); m.restore();
});
regMesh('cut_fass', (m) => {
  m.color('#8a5a30', 0).mat('plank'); m.lathe([[0.36, 0], [0.42, 0.25], [0.44, 0.5], [0.42, 0.75], [0.36, 1.0]], 12); m.save().t(0, 1.0, 0); m.disc(0.36, 12); m.restore();
  m.color('#3a3530', 0).mat('metal'); for (const y of [0.12, 0.88]) { m.save().t(0, y, 0); m.torus(0.4, 0.025, 12, 4); m.restore(); }
});
regMesh('cut_kiste', (m) => {
  m.color('#9a6a3a', 0).mat('plank'); cutBx(m, 0, 0.4, 0, 0.8, 0.8, 0.8, { bevel: 0.03 });
  m.color('#6a4628', 0).mat('wood'); for (const s of [-1, 1]) { cutBx(m, s * 0.41, 0.4, 0, 0.04, 0.82, 0.12); cutBx(m, 0, 0.4, s * 0.41, 0.82, 0.12, 0.04); }
});
