// Kreatur-Baupläne (Vierbeiner, Insekten, Flieger, Schleime, Geister, Golems, Drachen, Baumwesen) und ihre Animationen.
// Die Körper sind echte Modelle (Meshes aus 12b_mesh_creatures*.js, je Farbvariante einmal gebaut und instanziert).
// Ruhepose = alle Gelenkdrehungen 0. Teilnamen sind Vertrag (Animationen anderer Pakete greifen darauf zu); neue Teile sind ergänzt.

// Gelenkposition skalieren / spiegeln
function crV(v, sc, mx = 1) { return [v[0] * sc * mx, v[1] * sc, v[2] * sc]; }
// Pro-Figur-Zufallsversatz (damit Rudel nicht im Gleichtakt atmen/wedeln)
function crSeed(rig) { if (rig._cs === undefined) rig._cs = Math.random() * 20; return rig._cs; }
// Glatte Angriffsphasen aus p (0..1): Ausholen bis a, Schlag bis b, Erholung danach
function crPhase(p, a = 0.5, b = 0.7) { const wind = smooth(clamp(p / a, 0, 1)), hit = smooth(clamp((p - a) / Math.max(0.01, b - a), 0, 1)), rec = smooth(clamp((p - b) / Math.max(0.01, 1 - b), 0, 1)); return [wind * (1 - hit), hit * (1 - rec), rec]; }

// ---------- Vierbeiner (Wolf, Hund, Fuchs, Eber, Lama) ----------
// o: {col, col2, eyes, eyeEm, tusks, scale, species: 'hund'|'fuchs'|'eber'|'lama' (ohne: Hauer -> Eber, sonst Hund), maneEm}
function quadDef(o = {}) {
  const sc = o.scale || 1, M = crQuadMeshes(o), S = M.S, mir = [-sc, sc, sc];
  const P = [
    { n: 'root', piv: [0, S.rootY * sc, 0] },
    { n: 'body', p: 'root', mesh: M.body, ms: sc },
    { n: 'mane', p: 'root', mesh: M.mane, ms: sc },
    { n: 'head', p: 'root', piv: crV(S.neckPiv, sc), mesh: M.head, ms: sc },
    { n: 'snout', p: 'head', piv: crV(S.snoutPiv, sc), mesh: M.snout, ms: sc },
    { n: 'jaw', p: 'snout', piv: [0, -0.03 * S.snoutW * S.headS * sc, 0.01 * sc], mesh: M.jaw, ms: sc },
    { n: 'earL', p: 'head', piv: crV(S.earPiv, sc, -1), mesh: M.ear, ms: mir },
    { n: 'earR', p: 'head', piv: crV(S.earPiv, sc), mesh: M.ear, ms: sc },
    { n: 'eyeL', p: 'head', piv: crV(S.eyePiv, sc, -1), mesh: M.eye, ms: mir, mr: [0, -0.42, 0] },
    { n: 'eyeR', p: 'head', piv: crV(S.eyePiv, sc), mesh: M.eye, ms: sc, mr: [0, 0.42, 0] },
    { n: 'tail', p: 'root', piv: crV(S.tailPiv, sc), mesh: M.tail, ms: sc },
  ];
  const legs = [];
  for (const [nm, x, front, tro, gal] of [['lFL', -1, true, 0, 0], ['lFR', 1, true, Math.PI, 0.55], ['lBL', -1, false, Math.PI, Math.PI], ['lBR', 1, false, 0, Math.PI + 0.55]]) {
    const pv = front ? S.legF : S.legB, g = crQuadLegGeo(S, front);
    P.push({ n: nm, p: 'root', piv: [x * pv[0] * sc, pv[1] * sc, pv[2] * sc], mesh: front ? M.legF : M.legB, ms: x < 0 ? mir : sc });
    P.push({ n: nm + '2', p: nm, piv: [0, -g.U * sc, g.ux * sc], mesh: front ? M.legF2 : M.legB2, ms: x < 0 ? mir : sc });
    legs.push({ n: nm, n2: nm + '2', front, tro, gal, side: x });
  }
  if (M.tusk) { const w = S.snoutW * S.headS; P.push({ n: 'tuskL', p: 'snout', piv: [-0.05 * w * sc, -0.03 * sc, S.snoutL * 0.62 * sc], mesh: M.tusk, ms: mir }, { n: 'tuskR', p: 'snout', piv: [0.05 * w * sc, -0.03 * sc, S.snoutL * 0.62 * sc], mesh: M.tusk, ms: sc }); }
  const def = mkDef(P);
  def.height = (S.rootY + S.neckPiv[1] + S.hy + S.cr[1]) * sc; def.kind = 'quad'; def.sc = sc; def.species = M.sp; def.rootY = S.rootY; def.qLegs = legs;
  return def;
}

// ---------- Spinne / Käfer (viele Beine) ----------
function bugDef(o = {}) {
  const sc = o.scale || 1, c = o.col || '#3a3036', c2 = o.col2 || '#5a3a3a';
  const legs = o.legs || 8;
  const P = [
    { n: 'root', piv: [0, 0.38 * sc, 0] },
    { n: 'body', p: 'root', piv: [0, 0, -0.1 * sc], off: [0, 0.02, -0.25 * sc], s: [0.7 * sc, 0.48 * sc, 0.8 * sc], c },
    { n: 'shell', p: 'body', piv: [0, 0.24 * sc, -0.25 * sc], off: [0, 0.04, 0], s: [0.6 * sc, 0.12 * sc, 0.7 * sc], c: c2, em: o.shellEm || 0 },
    { n: 'head', p: 'root', piv: [0, 0, 0.18 * sc], off: [0, 0, 0.16 * sc], s: [0.44 * sc, 0.36 * sc, 0.34 * sc], c },
  ];
  const eyes = o.eyeCount || 4;
  for (let i = 0; i < eyes; i++) {
    const ex = ((i % 2) ? 1 : -1) * (0.08 + 0.08 * Math.floor(i / 2)) * sc, ey = (0.06 + 0.07 * Math.floor(i / 2)) * sc;
    P.push({ n: 'eye' + i, p: 'head', piv: [ex, ey, 0.34 * sc], s: [0.07 * sc, 0.07 * sc, 0.02], c: o.eyes || '#ff3030', em: o.eyeEm ?? 1.2 });
  }
  if (o.pincers) P.push({ n: 'pinL', p: 'head', piv: [-0.12 * sc, -0.12 * sc, 0.3 * sc], off: [0, 0, 0.1 * sc], s: [0.06 * sc, 0.06 * sc, 0.22 * sc], c: o.pincers }, { n: 'pinR', p: 'head', piv: [0.12 * sc, -0.12 * sc, 0.3 * sc], off: [0, 0, 0.1 * sc], s: [0.06 * sc, 0.06 * sc, 0.22 * sc], c: o.pincers });
  const per = legs / 2;
  for (let i = 0; i < per; i++) for (const side of [-1, 1]) {
    const z = (0.18 - i * (0.5 / Math.max(per - 1, 1))) * sc;
    P.push({ n: `leg${side < 0 ? 'L' : 'R'}${i}`, p: 'root', piv: [side * 0.3 * sc, 0.02, z], off: [side * 0.3 * sc, 0.08 * sc, 0], s: [0.6 * sc, 0.07 * sc, 0.07 * sc], c });
    P.push({ n: `shin${side < 0 ? 'L' : 'R'}${i}`, p: `leg${side < 0 ? 'L' : 'R'}${i}`, piv: [side * 0.58 * sc, 0.12 * sc, 0], off: [0, -0.2 * sc, 0], s: [0.07 * sc, 0.46 * sc, 0.07 * sc], c });
  }
  const def = mkDef(P); def.height = 0.8 * sc; def.kind = 'bug'; def.sc = sc; def.legs = per; return def;
}

// ---------- Flieger (Fledermaus, Irrlicht-Vogel) ----------
function flyerDef(o = {}) {
  const sc = o.scale || 1, c = o.col || '#4a3a5a', w = o.wing || '#6a4a7a';
  const P = [
    { n: 'root', piv: [0, 1.6 * sc, 0] },
    { n: 'body', p: 'root', s: [0.34 * sc, 0.36 * sc, 0.4 * sc], c },
    { n: 'head', p: 'root', piv: [0, 0.2 * sc, 0.12 * sc], off: [0, 0.08 * sc, 0.06 * sc], s: [0.3 * sc, 0.26 * sc, 0.26 * sc], c },
    { n: 'eyeL', p: 'head', piv: [-0.07 * sc, 0.1 * sc, 0.2 * sc], s: [0.06 * sc, 0.05 * sc, 0.02], c: o.eyes || '#ffdd40', em: 1 },
    { n: 'eyeR', p: 'head', piv: [0.07 * sc, 0.1 * sc, 0.2 * sc], s: [0.06 * sc, 0.05 * sc, 0.02], c: o.eyes || '#ffdd40', em: 1 },
    { n: 'earL', p: 'head', piv: [-0.1 * sc, 0.2 * sc, 0.06 * sc], off: [0, 0.07, 0], s: [0.06 * sc, 0.14 * sc, 0.05 * sc], c },
    { n: 'earR', p: 'head', piv: [0.1 * sc, 0.2 * sc, 0.06 * sc], off: [0, 0.07, 0], s: [0.06 * sc, 0.14 * sc, 0.05 * sc], c },
    { n: 'wingL', p: 'root', piv: [-0.17 * sc, 0.08 * sc, 0], off: [-0.36 * sc, 0, 0], s: [0.72 * sc, 0.04, 0.42 * sc], c: w, em: o.wingEm || 0 },
    { n: 'wingL2', p: 'wingL', piv: [-0.72 * sc, 0, 0], off: [-0.25 * sc, 0, -0.04], s: [0.5 * sc, 0.035, 0.32 * sc], c: w, em: o.wingEm || 0 },
    { n: 'wingR', p: 'root', piv: [0.17 * sc, 0.08 * sc, 0], off: [0.36 * sc, 0, 0], s: [0.72 * sc, 0.04, 0.42 * sc], c: w, em: o.wingEm || 0 },
    { n: 'wingR2', p: 'wingR', piv: [0.72 * sc, 0, 0], off: [0.25 * sc, 0, -0.04], s: [0.5 * sc, 0.035, 0.32 * sc], c: w, em: o.wingEm || 0 },
  ];
  const def = mkDef(P); def.height = 1.9 * sc; def.kind = 'flyer'; def.sc = sc; return def;
}

// ---------- Schleim / Würfelwesen ----------
function slimeDef(o = {}) {
  const sc = o.scale || 1, c = o.col || '#6ad06a';
  const P = [
    { n: 'root', piv: [0, 0.5 * sc, 0] },
    { n: 'core', p: 'root', s: [0.5 * sc, 0.5 * sc, 0.5 * sc], c: o.core || c, em: o.coreEm || 0.2 },
    { n: 'shell', p: 'root', s: [0.98 * sc, 0.98 * sc, 0.98 * sc], c, em: o.em || 0 },
    { n: 'eyeL', p: 'root', piv: [-0.2 * sc, 0.12 * sc, 0.5 * sc], s: [0.14 * sc, 0.16 * sc, 0.03], c: o.eyes || '#1a1a1a', em: o.eyeEm || 0 },
    { n: 'eyeR', p: 'root', piv: [0.2 * sc, 0.12 * sc, 0.5 * sc], s: [0.14 * sc, 0.16 * sc, 0.03], c: o.eyes || '#1a1a1a', em: o.eyeEm || 0 },
    { n: 'mouth', p: 'root', piv: [0, -0.16 * sc, 0.5 * sc], s: [0.24 * sc, 0.07 * sc, 0.03], c: '#1a1a1a' },
  ];
  const def = mkDef(P); def.height = 1.0 * sc; def.kind = 'slime'; def.sc = sc; def.alphaShell = true; return def;
}

// ---------- Geist / schwebende Robe ----------
function wraithDef(o = {}) {
  const sc = o.scale || 1, c = o.col || '#3a3a5a';
  const P = [
    { n: 'root', piv: [0, 0.9 * sc, 0] },
    { n: 'robe', p: 'root', off: [0, 0, 0], s: [0.7 * sc, 1.0 * sc, 0.5 * sc], c },
    { n: 'tatter', p: 'root', piv: [0, -0.5 * sc, 0], off: [0, -0.18 * sc, 0], s: [0.5 * sc, 0.36 * sc, 0.36 * sc], c: o.col2 || c },
    { n: 'head', p: 'root', piv: [0, 0.5 * sc, 0], off: [0, 0.26 * sc, 0], s: [0.56 * sc, 0.56 * sc, 0.56 * sc], c: o.hood || c },
    { n: 'face', p: 'head', piv: [0, 0.26 * sc, 0.28 * sc], s: [0.42 * sc, 0.34 * sc, 0.03], c: '#0a0a12' },
    { n: 'eyeL', p: 'head', piv: [-0.1 * sc, 0.3 * sc, 0.3 * sc], s: [0.08 * sc, 0.06 * sc, 0.02], c: o.eyes || '#60f0ff', em: 1.6 },
    { n: 'eyeR', p: 'head', piv: [0.1 * sc, 0.3 * sc, 0.3 * sc], s: [0.08 * sc, 0.06 * sc, 0.02], c: o.eyes || '#60f0ff', em: 1.6 },
    { n: 'armL', p: 'root', piv: [-0.42 * sc, 0.4 * sc, 0], off: [0, -0.3 * sc, 0], s: [0.18 * sc, 0.6 * sc, 0.18 * sc], c },
    { n: 'armR', p: 'root', piv: [0.42 * sc, 0.4 * sc, 0], off: [0, -0.3 * sc, 0], s: [0.18 * sc, 0.6 * sc, 0.18 * sc], c },
    { n: 'handR', p: 'armR', piv: [0, -0.6 * sc, 0] },
    { n: 'handL', p: 'armL', piv: [0, -0.6 * sc, 0] },
  ];
  const def = mkDef(P); def.height = 1.8 * sc; def.kind = 'wraith'; def.sc = sc; return def;
}

// ---------- Golem / großer Koloss ----------
function golemDef(o = {}) {
  const sc = o.scale || 1, c = o.col || '#8a8478', c2 = o.col2 || '#5a7a3a', g = o.glow || '#ffb040';
  const P = [
    { n: 'root', piv: [0, 1.0 * sc, 0] },
    { n: 'torso', p: 'root', off: [0, 0.6 * sc, 0], s: [1.3 * sc, 1.2 * sc, 0.8 * sc], c },
    { n: 'moss', p: 'torso', piv: [0, 1.2 * sc, 0], off: [0, 0.06, 0], s: [1.36 * sc, 0.2 * sc, 0.86 * sc], c: c2 },
    { n: 'core', p: 'torso', piv: [0, 0.65 * sc, 0.4 * sc], s: [0.34 * sc, 0.34 * sc, 0.06], c: g, em: 1.6 },
    { n: 'head', p: 'torso', piv: [0, 1.2 * sc, 0.1 * sc], off: [0, 0.25 * sc, 0.08 * sc], s: [0.6 * sc, 0.5 * sc, 0.55 * sc], c },
    { n: 'eyeL', p: 'head', piv: [-0.13 * sc, 0.28 * sc, 0.36 * sc], s: [0.12 * sc, 0.08 * sc, 0.02], c: g, em: 1.6 },
    { n: 'eyeR', p: 'head', piv: [0.13 * sc, 0.28 * sc, 0.36 * sc], s: [0.12 * sc, 0.08 * sc, 0.02], c: g, em: 1.6 },
    { n: 'armL', p: 'torso', piv: [-0.85 * sc, 1.05 * sc, 0], off: [0, -0.6 * sc, 0], s: [0.45 * sc, 1.25 * sc, 0.45 * sc], c },
    { n: 'armR', p: 'torso', piv: [0.85 * sc, 1.05 * sc, 0], off: [0, -0.6 * sc, 0], s: [0.45 * sc, 1.25 * sc, 0.45 * sc], c },
    { n: 'fistL', p: 'armL', piv: [0, -1.25 * sc, 0], off: [0, -0.05, 0], s: [0.55 * sc, 0.42 * sc, 0.55 * sc], c: o.fist || c },
    { n: 'fistR', p: 'armR', piv: [0, -1.25 * sc, 0], off: [0, -0.05, 0], s: [0.55 * sc, 0.42 * sc, 0.55 * sc], c: o.fist || c },
    { n: 'legL', p: 'root', piv: [-0.35 * sc, 0, 0], off: [0, -0.5 * sc, 0], s: [0.45 * sc, 1.0 * sc, 0.5 * sc], c },
    { n: 'legR', p: 'root', piv: [0.35 * sc, 0, 0], off: [0, -0.5 * sc, 0], s: [0.45 * sc, 1.0 * sc, 0.5 * sc], c },
    { n: 'handR', p: 'armR', piv: [0, -1.3 * sc, 0] },
    { n: 'handL', p: 'armL', piv: [0, -1.3 * sc, 0] },
  ];
  if (o.spikes) for (let i = 0; i < 5; i++) P.push({ n: 'sp' + i, p: 'torso', piv: [(i - 2) * 0.26 * sc, 1.2 * sc, -0.2 * sc], off: [0, 0.18 * sc, 0], s: [0.12 * sc, 0.36 * sc + (i % 2) * 0.15 * sc, 0.12 * sc], c: o.spikes, em: o.spikeEm || 0 });
  const def = mkDef(P); def.height = 2.8 * sc; def.kind = 'golem'; def.sc = sc; return def;
}

// ---------- Drache (Endgegner-Kreatur) ----------
function dragonDef(o = {}) {
  const sc = o.scale || 1, c = o.col || '#7a5ad0', c2 = o.col2 || '#e070c0', g = o.glow || '#80ffff';
  const P = [
    { n: 'root', piv: [0, 2.2 * sc, 0] },
    { n: 'body', p: 'root', s: [1.4 * sc, 1.1 * sc, 2.4 * sc], c },
    { n: 'belly', p: 'body', piv: [0, -0.5 * sc, 0], s: [1.0 * sc, 0.16 * sc, 2.0 * sc], c: c2 },
    { n: 'neck1', p: 'root', piv: [0, 0.3 * sc, 1.1 * sc], off: [0, 0.3 * sc, 0.25 * sc], s: [0.6 * sc, 0.8 * sc, 0.6 * sc], c },
    { n: 'neck2', p: 'neck1', piv: [0, 0.7 * sc, 0.35 * sc], off: [0, 0.3 * sc, 0.15 * sc], s: [0.5 * sc, 0.7 * sc, 0.5 * sc], c },
    { n: 'head', p: 'neck2', piv: [0, 0.65 * sc, 0.2 * sc], off: [0, 0.1 * sc, 0.35 * sc], s: [0.8 * sc, 0.6 * sc, 1.0 * sc], c },
    { n: 'jaw', p: 'head', piv: [0, -0.25 * sc, 0.1 * sc], off: [0, -0.06 * sc, 0.35 * sc], s: [0.7 * sc, 0.16 * sc, 0.8 * sc], c: c2 },
    { n: 'eyeL', p: 'head', piv: [-0.3 * sc, 0.2 * sc, 0.6 * sc], s: [0.1 * sc, 0.1 * sc, 0.1 * sc], c: g, em: 2 },
    { n: 'eyeR', p: 'head', piv: [0.3 * sc, 0.2 * sc, 0.6 * sc], s: [0.1 * sc, 0.1 * sc, 0.1 * sc], c: g, em: 2 },
    { n: 'hornL', p: 'head', piv: [-0.25 * sc, 0.3 * sc, -0.2 * sc], off: [0, 0.1, -0.25 * sc], s: [0.12 * sc, 0.12 * sc, 0.6 * sc], c: c2 },
    { n: 'hornR', p: 'head', piv: [0.25 * sc, 0.3 * sc, -0.2 * sc], off: [0, 0.1, -0.25 * sc], s: [0.12 * sc, 0.12 * sc, 0.6 * sc], c: c2 },
    { n: 'wingL', p: 'root', piv: [-0.7 * sc, 0.45 * sc, 0.3 * sc], off: [-1.2 * sc, 0, 0], s: [2.4 * sc, 0.08, 1.4 * sc], c: c2, em: 0.25 },
    { n: 'wingL2', p: 'wingL', piv: [-2.4 * sc, 0, 0], off: [-0.8 * sc, 0, -0.2 * sc], s: [1.6 * sc, 0.06, 1.1 * sc], c: c2, em: 0.35 },
    { n: 'wingR', p: 'root', piv: [0.7 * sc, 0.45 * sc, 0.3 * sc], off: [1.2 * sc, 0, 0], s: [2.4 * sc, 0.08, 1.4 * sc], c: c2, em: 0.25 },
    { n: 'wingR2', p: 'wingR', piv: [2.4 * sc, 0, 0], off: [0.8 * sc, 0, -0.2 * sc], s: [1.6 * sc, 0.06, 1.1 * sc], c: c2, em: 0.35 },
    { n: 'tail1', p: 'root', piv: [0, 0, -1.2 * sc], off: [0, 0, -0.5 * sc], s: [0.6 * sc, 0.5 * sc, 1.0 * sc], c },
    { n: 'tail2', p: 'tail1', piv: [0, 0, -1.0 * sc], off: [0, 0, -0.5 * sc], s: [0.4 * sc, 0.35 * sc, 1.0 * sc], c },
    { n: 'tail3', p: 'tail2', piv: [0, 0, -1.0 * sc], off: [0, 0, -0.4 * sc], s: [0.25 * sc, 0.25 * sc, 0.8 * sc], c: c2, em: 0.5 },
  ];
  for (const [nm, x, z] of [['lFL', -1, 1], ['lFR', 1, 1], ['lBL', -1, -1], ['lBR', 1, -1]])
    P.push({ n: nm, p: 'root', piv: [x * 0.6 * sc, -0.4 * sc, z * 0.8 * sc], off: [0, -0.7 * sc, 0], s: [0.38 * sc, 1.4 * sc, 0.42 * sc], c });
  for (let i = 0; i < 4; i++) P.push({ n: 'spine' + i, p: 'body', piv: [0, 0.55 * sc, (0.8 - i * 0.55) * sc], off: [0, 0.15 * sc, 0], s: [0.12 * sc, 0.32 * sc, 0.3 * sc], c: g, em: 1.0 });
  const def = mkDef(P); def.height = 4 * sc; def.kind = 'dragon'; def.sc = sc; return def;
}

// ---------- Baumwesen (Dornenwächter) ----------
function treantDef(o = {}) {
  const sc = o.scale || 1, bark = o.col || '#6b4a2b', leaf = o.leaf || '#4f9a37', g = o.glow || '#c0ff60';
  const P = [
    { n: 'root', piv: [0, 1.1 * sc, 0] },
    { n: 'torso', p: 'root', off: [0, 0.8 * sc, 0], s: [1.2 * sc, 1.6 * sc, 0.9 * sc], c: bark },
    { n: 'crown', p: 'torso', piv: [0, 1.6 * sc, 0], off: [0, 0.5 * sc, 0], s: [2.2 * sc, 1.1 * sc, 2.0 * sc], c: leaf },
    { n: 'crown2', p: 'crown', piv: [0, 0.9 * sc, 0], off: [0.2 * sc, 0.3 * sc, -0.1 * sc], s: [1.4 * sc, 0.7 * sc, 1.3 * sc], c: leaf },
    { n: 'face', p: 'torso', piv: [0, 1.15 * sc, 0.46 * sc], s: [0.8 * sc, 0.5 * sc, 0.04], c: '#2a1a10' },
    { n: 'eyeL', p: 'torso', piv: [-0.2 * sc, 1.22 * sc, 0.48 * sc], s: [0.14 * sc, 0.1 * sc, 0.03], c: g, em: 1.6 },
    { n: 'eyeR', p: 'torso', piv: [0.2 * sc, 1.22 * sc, 0.48 * sc], s: [0.14 * sc, 0.1 * sc, 0.03], c: g, em: 1.6 },
    { n: 'armL', p: 'torso', piv: [-0.75 * sc, 1.4 * sc, 0], off: [0, -0.7 * sc, 0], s: [0.38 * sc, 1.5 * sc, 0.38 * sc], c: bark },
    { n: 'armR', p: 'torso', piv: [0.75 * sc, 1.4 * sc, 0], off: [0, -0.7 * sc, 0], s: [0.38 * sc, 1.5 * sc, 0.38 * sc], c: bark },
    { n: 'clawL', p: 'armL', piv: [0, -1.5 * sc, 0], off: [0, -0.2 * sc, 0.1], s: [0.5 * sc, 0.4 * sc, 0.2 * sc], c: o.thorn || '#8a3a5a' },
    { n: 'clawR', p: 'armR', piv: [0, -1.5 * sc, 0], off: [0, -0.2 * sc, 0.1], s: [0.5 * sc, 0.4 * sc, 0.2 * sc], c: o.thorn || '#8a3a5a' },
    { n: 'legL', p: 'root', piv: [-0.35 * sc, 0, 0], off: [0, -0.55 * sc, 0], s: [0.5 * sc, 1.1 * sc, 0.5 * sc], c: bark },
    { n: 'legR', p: 'root', piv: [0.35 * sc, 0, 0], off: [0, -0.55 * sc, 0], s: [0.5 * sc, 1.1 * sc, 0.5 * sc], c: bark },
    { n: 'handR', p: 'armR', piv: [0, -1.6 * sc, 0] },
    { n: 'handL', p: 'armL', piv: [0, -1.6 * sc, 0] },
  ];
  for (let i = 0; i < 6; i++) P.push({ n: 'th' + i, p: 'torso', piv: [((i % 3) - 1) * 0.45 * sc, (0.3 + Math.floor(i / 3) * 0.6) * sc, (i % 2 ? 0.46 : -0.46) * sc], off: [0, 0, (i % 2 ? 0.1 : -0.1) * sc], s: [0.08 * sc, 0.08 * sc, 0.25 * sc], c: o.thorn || '#8a3a5a' });
  const def = mkDef(P); def.height = 3.6 * sc; def.kind = 'golem'; def.sc = sc; return def;
}

function animQuad(rig, s) {
  const w = s.walk || 0, ph = (s.phase || 0) * 1.4, t = s.t || 0;
  const a = Math.sin(ph) * 0.8 * w;
  setRot(rig, 'lFL', a, 0, 0); setRot(rig, 'lBR', a, 0, 0); setRot(rig, 'lFR', -a, 0, 0); setRot(rig, 'lBL', -a, 0, 0);
  setRot(rig, 'tail', 0.4 + Math.sin(t * 6) * 0.2, Math.sin(t * 8) * 0.4, 0);
  setPos(rig, 'root', 0, Math.abs(Math.sin(ph)) * 0.05 * w, 0);
  if (s.atk && s.atk.p >= 0 && s.atk.p <= 1) { const p = s.atk.p; const l = p < 0.4 ? -p : (p - 0.4) * 1.5; setRot(rig, 'root', -0.3 * Math.sin(p * Math.PI), 0, 0); setRot(rig, 'head', -0.5 * Math.sin(p * Math.PI) + l * 0, 0, 0); setPos(rig, 'root', 0, 0.2 * Math.sin(p * Math.PI), 0.3 * Math.sin(p * Math.PI)); }
  if (s.dead > 0) { const d = easeOut(Math.min(s.dead * 2, 1)); setRot(rig, 'root', 0, 0, 1.5 * d); setPos(rig, 'root', 0, -0.3 * d, 0); }
  if (s.hurt > 0) setRot(rig, 'head', -0.4 * s.hurt, 0, 0);
}
function animBug(rig, s) {
  const w = s.walk || 0, ph = (s.phase || 0) * 2, t = s.t || 0, n = rig.def.legs;
  for (let i = 0; i < n; i++) for (const side of ['L', 'R']) {
    const o = (i + (side === 'L' ? 0 : 1)) % 2 ? 0 : Math.PI;
    const sgn = side === 'L' ? -1 : 1;
    setRot(rig, `leg${side}${i}`, 0, Math.sin(ph + o) * 0.35 * w, sgn * (0.35 + Math.max(0, Math.cos(ph + o)) * 0.3 * w));
    setRot(rig, `shin${side}${i}`, 0, 0, sgn * -0.5);
  }
  setPos(rig, 'root', 0, Math.abs(Math.sin(ph * 2)) * 0.03 * w, 0);
  setRot(rig, 'body', Math.sin(t * 3) * 0.04, 0, 0);
  if (s.fuse > 0) { const f = s.fuse; setScl(rig, 'body', 1 + Math.sin(t * 30) * 0.06 * f + f * 0.12); }
  if (s.atk && s.atk.p >= 0 && s.atk.p <= 1) { const p = Math.sin(s.atk.p * Math.PI); setRot(rig, 'head', -0.5 * p, 0, 0); setRot(rig, 'pinL', 0, -0.5 * p, 0); setRot(rig, 'pinR', 0, 0.5 * p, 0); setPos(rig, 'root', 0, 0.15 * p, 0.2 * p); }
  if (s.air) setPos(rig, 'root', 0, 0.1, 0);
  if (s.dead > 0) { const d = easeOut(Math.min(s.dead * 2, 1)); setRot(rig, 'root', 0, 0, Math.PI * d); setPos(rig, 'root', 0, 0.1 * d, 0); }
}
function animFlyer(rig, s) {
  const t = s.t || 0, f = Math.sin(t * 14) * 0.9;
  setRot(rig, 'wingL', 0, 0, f); setRot(rig, 'wingR', 0, 0, -f);
  setRot(rig, 'wingL2', 0, 0, f * 0.5); setRot(rig, 'wingR2', 0, 0, -f * 0.5);
  setPos(rig, 'root', 0, Math.sin(t * 3) * 0.15 + (s.hover || 0), 0);
  if (s.atk && s.atk.p >= 0 && s.atk.p <= 1) setRot(rig, 'root', Math.sin(s.atk.p * Math.PI) * 0.8, 0, 0);
  if (s.dead > 0) { const d = Math.min(s.dead * 2, 1); setPos(rig, 'root', 0, -1.4 * easeIn(d), 0); setRot(rig, 'root', 0, 0, 2 * d); }
}
function animSlime(rig, s) {
  const t = s.t || 0, w = s.walk || 0;
  const hop = Math.abs(Math.sin((s.phase || 0) * 0.8));
  const sq = 1 + Math.sin(t * 5) * 0.04 - hop * 0.12 * w;
  setPos(rig, 'root', 0, hop * 0.5 * w, 0);
  setScl(rig, 'shell', sq);
  if (s.atk && s.atk.p >= 0) setPos(rig, 'root', 0, Math.sin(s.atk.p * Math.PI) * 1.0, 0);
  if (s.dead > 0) setScl(rig, 'root', Math.max(0.01, 1 - s.dead));
}
function animWraith(rig, s) {
  const t = s.t || 0;
  setPos(rig, 'root', 0, Math.sin(t * 2) * 0.15 + 0.3, 0);
  setRot(rig, 'tatter', Math.sin(t * 4) * 0.2, 0, Math.cos(t * 3) * 0.2);
  setRot(rig, 'armL', -0.5 + Math.sin(t * 2) * 0.2, 0, -0.2); setRot(rig, 'armR', -0.5 + Math.cos(t * 2) * 0.2, 0, 0.2);
  if (s.cast > 0 || (s.atk && s.atk.p >= 0 && s.atk.p <= 1)) { const up = s.cast || Math.sin(s.atk.p * Math.PI); setRot(rig, 'armL', -2.4 * up, 0, -0.4); setRot(rig, 'armR', -2.4 * up, 0, 0.4); }
  if (s.dead > 0) { setScl(rig, 'root', Math.max(0.01, 1 - s.dead)); setRot(rig, 'root', 0, s.dead * 6, 0); }
}
function animGolem(rig, s) {
  const t = s.t || 0, w = s.walk || 0, ph = (s.phase || 0) * 0.7;
  const sw = Math.sin(ph) * 0.5 * w;
  setRot(rig, 'legL', sw, 0, 0); setRot(rig, 'legR', -sw, 0, 0);
  setRot(rig, 'armL', -sw * 0.6 + Math.sin(t * 1.5) * 0.05, 0, -0.1); setRot(rig, 'armR', sw * 0.6 - Math.sin(t * 1.5) * 0.05, 0, 0.1);
  setPos(rig, 'root', 0, Math.abs(Math.cos(ph)) * 0.08 * w, 0);
  setRot(rig, 'torso', 0.06 * w + Math.sin(t * 1.5) * 0.02, 0, 0);
  const a = s.atk;
  if (a && a.p >= 0 && a.p <= 1) {
    const p = a.p, wind = p < 0.5 ? easeInOut(p / 0.5) : 1, hit = p < 0.5 ? 0 : easeOut(Math.min((p - 0.5) / 0.15, 1)), rec = p > 0.75 ? (p - 0.75) / 0.25 : 0;
    if (a.kind === 'slam') { const ang = lerp(-2.9 * wind, -0.3, hit) * (1 - rec); setRot(rig, 'armL', ang, 0, 0); setRot(rig, 'armR', ang, 0, 0); setRot(rig, 'torso', lerp(-0.3 * wind, 0.5, hit) * (1 - rec), 0, 0); }
    else if (a.kind === 'sweep') { setRot(rig, 'armR', -1.4 * (1 - rec), 0, 0.2); setRot(rig, 'torso', 0, lerp(1.0 * wind, -1.2, hit) * (1 - rec), 0); }
    else if (a.kind === 'roar' || a.kind === 'cast') { const u = Math.sin(p * Math.PI); setRot(rig, 'armL', -2.2 * u, 0, -0.6 * u); setRot(rig, 'armR', -2.2 * u, 0, 0.6 * u); setRot(rig, 'head', -0.5 * u, 0, 0); setRot(rig, 'torso', -0.25 * u, 0, 0); }
    else { const u = Math.sin(p * Math.PI); setRot(rig, 'armR', -1.6 * u, 0, 0); setPos(rig, 'armR', 0, 0, 0.4 * u); }
  }
  if (s.hurt > 0) addRot(rig, 'torso', -0.15 * s.hurt, 0, 0);
  if (s.dead > 0) { const d = easeOut(Math.min(s.dead * 1.2, 1)); setRot(rig, 'root', -1.4 * d, 0, 0.1 * d); setPos(rig, 'root', 0, -0.8 * d, -0.5 * d); }
}
function animDragon(rig, s) {
  const t = s.t || 0, w = s.walk || 0, fly = s.fly || 0;
  const f = Math.sin(t * (fly ? 5 : 1.2)) * (fly ? 0.7 : 0.12);
  setRot(rig, 'wingL', 0, 0, f + 0.15); setRot(rig, 'wingR', 0, 0, -f - 0.15);
  setRot(rig, 'wingL2', 0, 0, f * 0.6); setRot(rig, 'wingR2', 0, 0, -f * 0.6);
  setRot(rig, 'tail1', 0, Math.sin(t * 1.3) * 0.25, 0); setRot(rig, 'tail2', 0, Math.sin(t * 1.3 + 0.8) * 0.3, 0); setRot(rig, 'tail3', 0, Math.sin(t * 1.3 + 1.6) * 0.35, 0);
  setRot(rig, 'neck1', -0.15 + Math.sin(t) * 0.05, 0, 0); setRot(rig, 'neck2', 0.25, 0, 0); setRot(rig, 'head', 0.2, 0, 0);
  const a = Math.sin((s.phase || 0) * 0.8) * 0.5 * w;
  setRot(rig, 'lFL', a, 0, 0); setRot(rig, 'lBR', a, 0, 0); setRot(rig, 'lFR', -a, 0, 0); setRot(rig, 'lBL', -a, 0, 0);
  setPos(rig, 'root', 0, fly * 3 + Math.sin(t * 2) * 0.1 * fly, 0);
  const at = s.atk;
  if (at && at.p >= 0 && at.p <= 1) {
    const u = Math.sin(at.p * Math.PI);
    if (at.kind === 'breath') { setRot(rig, 'neck1', -0.5 * u, 0, 0); setRot(rig, 'head', 0.4 * u, 0, 0); setRot(rig, 'jaw', 0.6 * u, 0, 0); }
    else if (at.kind === 'roar') { setRot(rig, 'neck1', -0.7 * u, 0, 0); setRot(rig, 'head', -0.5 * u, 0, 0); setRot(rig, 'jaw', 0.7 * u, 0, 0); }
    else if (at.kind === 'tail') { setRot(rig, 'root', 0, at.p * TAU, 0); }
    else { setRot(rig, 'root', -0.3 * u, 0, 0); setRot(rig, 'lFL', -1.2 * u, 0, 0); setRot(rig, 'lFR', -1.2 * u, 0, 0); }
  }
  if (s.dead > 0) { const d = easeOut(Math.min(s.dead, 1)); setPos(rig, 'root', 0, -1.4 * d, 0); setRot(rig, 'root', 0, 0, 0.6 * d); setRot(rig, 'neck1', 0.8 * d, 0, 0); }
}
