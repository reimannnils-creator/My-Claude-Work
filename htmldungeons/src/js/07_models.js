// Blockfiguren: Teile-Hierarchie, Baukästen für Held/Gegner/Bosse, Waffenmodelle und Animationen. Eigene Designs.

// Teil: { n, p (Elternindex), piv [x,y,z] relativ zum Eltern-Gelenk, off [x,y,z] Box-Mitte relativ zum Gelenk, s [w,h,d], c Farbe, em }
function mkDef(parts) {
  const def = { parts: [], idx: {} };
  for (const pt of parts) {
    const q = Object.assign({ p: -1, piv: [0, 0, 0], off: [0, 0, 0], s: null, c: '#ffffff', em: 0, hide: false }, pt);
    q.rgb = hexRGB(q.c);
    q.mat = q.m !== undefined ? (typeof q.m === 'string' ? (MAT[q.m] ?? -1) : q.m) : -1;
    if (typeof q.p === 'string') q.p = def.idx[q.p];
    def.idx[q.n] = def.parts.length;
    def.parts.push(q);
  }
  return def;
}
function mkRig(def) {
  const n = def.parts.length;
  const rig = { def, rot: new Float32Array(n * 3), pos: new Float32Array(n * 3), scl: new Float32Array(n).fill(1), world: [], attach: {} };
  for (let i = 0; i < n; i++) rig.world.push(M4.create());
  return rig;
}
function rigReset(rig) { rig.rot.fill(0); rig.pos.fill(0); rig.scl.fill(1); }
function setRot(rig, name, x, y, z) { const i = rig.def.idx[name]; if (i === undefined) return; rig.rot[i * 3] = x; rig.rot[i * 3 + 1] = y; rig.rot[i * 3 + 2] = z; }
function addRot(rig, name, x, y, z) { const i = rig.def.idx[name]; if (i === undefined) return; rig.rot[i * 3] += x; rig.rot[i * 3 + 1] += y; rig.rot[i * 3 + 2] += z; }
function setPos(rig, name, x, y, z) { const i = rig.def.idx[name]; if (i === undefined) return; rig.pos[i * 3] = x; rig.pos[i * 3 + 1] = y; rig.pos[i * 3 + 2] = z; }
function setScl(rig, name, s) { const i = rig.def.idx[name]; if (i !== undefined) rig.scl[i] = s; }

const _bm = M4.create();
// Zeichnet die Figur. root: Weltmatrix; opts: {flash, alpha, tint:[r,g,b], emBoost}
function drawRig(R, rig, root, opts = {}) {
  const def = rig.def, P = def.parts;
  const flash = opts.flash || 0, alpha = opts.alpha ?? 1, tint = opts.tint, emB = opts.emBoost || 0;
  for (let i = 0; i < P.length; i++) {
    const pt = P[i], W = rig.world[i];
    M4.copy(W, pt.p >= 0 ? rig.world[pt.p] : root);
    M4.translate(W, pt.piv[0] + rig.pos[i * 3], pt.piv[1] + rig.pos[i * 3 + 1], pt.piv[2] + rig.pos[i * 3 + 2]);
    const ry = rig.rot[i * 3 + 1], rx = rig.rot[i * 3], rz = rig.rot[i * 3 + 2];
    if (ry) M4.rotateY(W, ry); if (rx) M4.rotateX(W, rx); if (rz) M4.rotateZ(W, rz);
    if (rig.scl[i] !== 1) M4.scale(W, rig.scl[i], rig.scl[i], rig.scl[i]);
    if (pt.hide) continue;
    let c = pt.rgb;
    if (opts.colors && opts.colors[pt.n]) c = opts.colors[pt.n];
    if (tint) c = [c[0] * tint[0], c[1] * tint[1], c[2] * tint[2]];
    if (pt.mesh) {
      // Echtes Modell: mesh = Mesh-ID (oder Liste), ms = Skalierung (Zahl|[x,y,z]), mr = Drehung [x,y,z], c = Tönung
      M4.copy(_bm, W); M4.translate(_bm, pt.off[0], pt.off[1], pt.off[2]);
      if (pt.mr) { M4.rotateY(_bm, pt.mr[1]); M4.rotateX(_bm, pt.mr[0]); M4.rotateZ(_bm, pt.mr[2]); }
      if (pt.ms !== undefined) { if (Array.isArray(pt.ms)) M4.scale(_bm, pt.ms[0], pt.ms[1], pt.ms[2]); else M4.scale(_bm, pt.ms, pt.ms, pt.ms); }
      if (Array.isArray(pt.mesh)) { for (const id of pt.mesh) R.pushMesh(id, _bm, c[0], c[1], c[2], pt.em + emB, flash, alpha); }
      else R.pushMesh(pt.mesh, _bm, c[0], c[1], c[2], pt.em + emB, flash, alpha);
      if (!pt.s) continue;
    }
    if (!pt.s) continue;
    M4.copy(_bm, W); M4.translate(_bm, pt.off[0], pt.off[1], pt.off[2]); M4.scale(_bm, pt.s[0], pt.s[1], pt.s[2]);
    R.pushBox(_bm, c[0], c[1], c[2], pt.em + emB, flash, alpha, pt.mat);
  }
  // Anhänge (Waffen usw.) an Gelenken
  for (const key in rig.attach) {
    const a = rig.attach[key]; if (!a) continue;
    const pi = def.idx[a.bone]; if (pi === undefined) continue;
    const base = rig.world[pi];
    for (const b of a.boxes) {
      M4.copy(_bm, base);
      if (a.off) M4.translate(_bm, a.off[0], a.off[1], a.off[2]);
      if (a.rot) { M4.rotateY(_bm, a.rot[1]); M4.rotateX(_bm, a.rot[0]); M4.rotateZ(_bm, a.rot[2]); }
      if (a.scale) M4.scale(_bm, a.scale, a.scale, a.scale);
      M4.translate(_bm, b.o[0], b.o[1], b.o[2]);
      const c = b.rgb;
      if (b.mesh) { // Modell-Anhang (mx): rot [x,y,z], ms Skalierung
        if (b.rot) { M4.rotateY(_bm, b.rot[1]); M4.rotateX(_bm, b.rot[0]); M4.rotateZ(_bm, b.rot[2]); }
        if (Array.isArray(b.ms)) M4.scale(_bm, b.ms[0], b.ms[1], b.ms[2]); else if (b.ms !== 1) M4.scale(_bm, b.ms, b.ms, b.ms);
        R.pushMesh(b.mesh, _bm, c[0], c[1], c[2], (b.em || 0) + (a.em || 0) + emB, flash, alpha);
        continue;
      }
      if (b.r) M4.rotateZ(_bm, b.r);
      M4.scale(_bm, b.s[0], b.s[1], b.s[2]);
      R.pushBox(_bm, c[0], c[1], c[2], (b.em || 0) + (a.em || 0), flash, alpha, b.m ?? -1);
    }
  }
}
// Position eines Gelenks in Weltkoordinaten (nach drawRig gültig)
function boneWorld(rig, name, lx = 0, ly = 0, lz = 0) { const i = rig.def.idx[name]; if (i === undefined) return null; return M4.transformPoint(rig.world[i], lx, ly, lz); }

function bx(o, s, c, em = 0, r = 0, m) { return { o, s, c, rgb: hexRGB(c), em, r, m: m === undefined ? -1 : (typeof m === 'string' ? MAT[m] : m) }; }
// Modell-Anhang (statt Box): mesh-ID, Versatz o, Skalierung ms (Zahl|[x,y,z]), Drehung rot [x,y,z], Tönung c, Leuchten em
function mx(mesh, o = [0, 0, 0], ms = 1, rot = null, c = '#ffffff', em = 0) { return { mesh, o, ms, rot, c, rgb: hexRGB(c), em }; }

// ---------- Waffen (in Handkoordinaten: Griff am Ursprung, Klinge entlang +Z) ----------
// Erweiterbar: WEAPON_MODELS[kind] = (col) => [bx(...), ...]; ICON_PAINT[kind] = (P) => {...} (P: px, line, rect, col, metal, wood, acc, glow, dark)
const WEAPON_MODELS = {};
const ICON_PAINT = {};
function weaponBoxes(kind, col = {}) {
  if (WEAPON_MODELS[kind]) return WEAPON_MODELS[kind](col);
  const metal = col.metal || '#cfd6de', wood = col.wood || '#6b4a2b', acc = col.acc || '#e0b040', em = col.em || 0, glow = col.glow || metal;
  switch (kind) {
    case 'schwert': return [bx([0, 0, 0], [0.09, 0.09, 0.28], wood), bx([0, 0, 0.17], [0.34, 0.08, 0.07], acc), bx([0, 0, 0.62], [0.12, 0.05, 0.84], metal, em), bx([0, 0, 1.06], [0.08, 0.05, 0.1], metal, em)];
    case 'axt': return [bx([0, 0, 0.3], [0.08, 0.08, 1.0], wood), bx([0.16, 0, 0.72], [0.3, 0.06, 0.34], metal, em), bx([0.3, 0, 0.72], [0.06, 0.06, 0.46], glow, em)];
    case 'hammer': return [bx([0, 0, 0.35], [0.09, 0.09, 1.1], wood), bx([0, 0, 0.95], [0.46, 0.34, 0.3], metal, em), bx([0, 0, 0.95], [0.5, 0.12, 0.12], acc, em)];
    case 'dolche': return [bx([0, 0, 0], [0.07, 0.07, 0.18], wood), bx([0, 0, 0.1], [0.18, 0.06, 0.05], acc), bx([0, 0, 0.36], [0.08, 0.04, 0.44], metal, em)];
    case 'speer': return [bx([0, 0, 0.5], [0.07, 0.07, 1.9], wood), bx([0, 0, 1.55], [0.14, 0.05, 0.3], metal, em), bx([0, 0, 1.36], [0.18, 0.06, 0.06], acc)];
    case 'sense': return [bx([0, 0, 0.45], [0.07, 0.07, 1.6], wood), bx([-0.3, 0, 1.2], [0.62, 0.05, 0.12], metal, em), bx([-0.62, 0, 1.08], [0.1, 0.05, 0.22], metal, em)];
    case 'stab': return [bx([0, 0, 0.45], [0.08, 0.08, 1.5], wood), bx([0, 0, 1.25], [0.22, 0.22, 0.22], glow, 1.2 + em), bx([0, 0, 1.08], [0.16, 0.16, 0.08], acc)];
    case 'klauen': return [bx([0, 0, 0.05], [0.16, 0.12, 0.2], metal), bx([-0.06, 0, 0.3], [0.03, 0.03, 0.34], glow, em), bx([0.06, 0, 0.3], [0.03, 0.03, 0.34], glow, em), bx([0, 0, 0.32], [0.03, 0.03, 0.38], glow, em)];
    case 'bogen': return [bx([0, 0, 0], [0.06, 0.06, 0.16], wood), bx([0, 0.32, 0.06], [0.06, 0.5, 0.06], wood), bx([0, -0.32, 0.06], [0.06, 0.5, 0.06], wood), bx([0, 0.58, 0.14], [0.05, 0.12, 0.05], acc), bx([0, -0.58, 0.14], [0.05, 0.12, 0.05], acc), bx([0, 0, -0.12], [0.02, 1.2, 0.02], '#eeeeee', em)];
    case 'armbrust': return [bx([0, 0, 0.2], [0.1, 0.1, 0.6], wood), bx([0, 0, 0.45], [0.7, 0.06, 0.08], metal), bx([0, 0.04, 0.3], [0.03, 0.03, 0.5], '#dddddd', em)];
    case 'langbogen': return [bx([0, 0, 0], [0.06, 0.06, 0.18], wood), bx([0, 0.45, 0.08], [0.06, 0.7, 0.06], wood), bx([0, -0.45, 0.08], [0.06, 0.7, 0.06], wood), bx([0, 0, -0.1], [0.02, 1.7, 0.02], '#eeeeee', em)];
    case 'schild': return [bx([0, 0, 0.05], [0.55, 0.65, 0.08], wood), bx([0, 0, 0.1], [0.2, 0.2, 0.06], metal)];
    case 'fackel': return [bx([0, 0, 0.25], [0.08, 0.08, 0.5], wood), bx([0, 0, 0.55], [0.14, 0.14, 0.14], '#ffb040', 1.6)];
    case 'keule': return [bx([0, 0, 0.3], [0.1, 0.1, 0.8], wood), bx([0, 0, 0.72], [0.24, 0.24, 0.34], wood)];
    default: return [bx([0, 0, 0.4], [0.1, 0.1, 0.8], metal)];
  }
}

// ---------- Humanoide ----------
// o: {skin, shirt, pants, shoes, hair, scale, head, thin, bulky, robe, hood, hat, cape, eyes, eyeEm, beard, shoulders, belt, armor, helmet}
function humanoidDef(o = {}) {
  const sc = o.scale || 1;
  const leg = 0.72 * sc, torsoH = 0.78 * sc, headS = (o.head || 0.56) * sc;
  const bw = (o.bulky ? 0.82 : o.thin ? 0.42 : 0.6) * sc, bd = (o.bulky ? 0.48 : o.thin ? 0.26 : 0.34) * sc;
  const lw = (o.thin ? 0.14 : o.bulky ? 0.3 : 0.24) * sc, aw = (o.thin ? 0.13 : o.bulky ? 0.32 : 0.22) * sc;
  const armL = (o.longArms ? 0.92 : 0.72) * sc;
  const P = [
    { n: 'root', piv: [0, leg, 0] },
    { n: 'torso', p: 'root', piv: [0, 0, 0], off: [0, torsoH / 2, 0], s: [bw, torsoH, bd], c: o.shirt || '#4a7ac8', m: o.shirtMat || 'cloth' },
    { n: 'head', p: 'torso', piv: [0, torsoH, 0], off: [0, headS / 2, 0], s: [headS, headS, headS], c: o.skin || '#e0b090', m: o.skinMat || 'skin' },
    { n: 'armL', p: 'torso', piv: [-(bw / 2 + aw / 2), torsoH - 0.08 * sc, 0], off: [0, -armL / 2 + 0.06 * sc, 0], s: [aw, armL, aw], c: o.sleeve || o.shirt || '#4a7ac8', m: o.sleeveMat || o.shirtMat || 'cloth' },
    { n: 'armR', p: 'torso', piv: [(bw / 2 + aw / 2), torsoH - 0.08 * sc, 0], off: [0, -armL / 2 + 0.06 * sc, 0], s: [aw, armL, aw], c: o.sleeve || o.shirt || '#4a7ac8', m: o.sleeveMat || o.shirtMat || 'cloth' },
    { n: 'handL', p: 'armL', piv: [0, -armL + 0.1 * sc, 0], off: [0, 0, 0], s: [aw * 1.02, 0.14 * sc, aw * 1.02], c: o.skin || '#e0b090' },
    { n: 'handR', p: 'armR', piv: [0, -armL + 0.1 * sc, 0], off: [0, 0, 0], s: [aw * 1.02, 0.14 * sc, aw * 1.02], c: o.skin || '#e0b090' },
    { n: 'legL', p: 'root', piv: [-bw / 4, 0, 0], off: [0, -leg / 2, 0], s: [lw, leg, lw * 1.05], c: o.pants || '#3a3f55', m: o.pantsMat || 'cloth' },
    { n: 'legR', p: 'root', piv: [bw / 4, 0, 0], off: [0, -leg / 2, 0], s: [lw, leg, lw * 1.05], c: o.pants || '#3a3f55', m: o.pantsMat || 'cloth' },
    { n: 'footL', p: 'legL', piv: [0, -leg + 0.07 * sc, 0.03 * sc], off: [0, 0, 0], s: [lw * 1.08, 0.14 * sc, lw * 1.3], c: o.shoes || '#3a2a20', m: o.shoesMat || 'leather' },
    { n: 'footR', p: 'legR', piv: [0, -leg + 0.07 * sc, 0.03 * sc], off: [0, 0, 0], s: [lw * 1.08, 0.14 * sc, lw * 1.3], c: o.shoes || '#3a2a20', m: o.shoesMat || 'leather' },
  ];
  const hs = headS;
  // Augen
  const eyeC = o.eyes || '#20242c';
  P.push({ n: 'eyeL', p: 'head', piv: [-hs * 0.2, hs * 0.5, hs / 2 + 0.005], off: [0, 0, 0], s: [hs * 0.16, hs * 0.13, 0.03], c: eyeC, em: o.eyeEm || 0 });
  P.push({ n: 'eyeR', p: 'head', piv: [hs * 0.2, hs * 0.5, hs / 2 + 0.005], off: [0, 0, 0], s: [hs * 0.16, hs * 0.13, 0.03], c: eyeC, em: o.eyeEm || 0 });
  if (o.hair) {
    P.push({ n: 'hair', p: 'head', piv: [0, hs, 0], off: [0, -hs * 0.12, -hs * 0.06], s: [hs * 1.06, hs * 0.3, hs * 0.96], c: o.hair, m: 'hair' });
    P.push({ n: 'hairBack', p: 'head', piv: [0, hs * 0.5, -hs / 2], off: [0, 0.02, -0.02], s: [hs * 1.04, hs * (o.longHair ? 1.1 : 0.7), 0.08], c: o.hair, m: 'hair' });
  }
  if (o.beard) P.push({ n: 'beard', p: 'head', piv: [0, hs * 0.2, hs / 2], off: [0, -0.04, 0.03], s: [hs * 0.8, hs * 0.45, 0.08], c: o.beard });
  if (o.nose) P.push({ n: 'nose', p: 'head', piv: [0, hs * 0.38, hs / 2], off: [0, -0.04, 0.05], s: [hs * 0.18, hs * 0.32, 0.12], c: o.nose });
  if (o.hood) P.push({ n: 'hood', p: 'head', piv: [0, hs / 2, 0], off: [0, 0.04, -0.03], s: [hs * 1.14, hs * 1.12, hs * 1.12], c: o.hood, m: o.hoodMat || 'cloth' }, { n: 'hoodFace', p: 'head', piv: [0, hs * 0.45, hs * 0.5], off: [0, 0, 0.01], s: [hs * 0.82, hs * 0.66, 0.06], c: o.hoodFace || '#1a1418', hide: !!o.hoodOpen });
  if (o.helmet) P.push({ n: 'helmet', p: 'head', piv: [0, hs * 0.62, 0], off: [0, 0.06, 0], s: [hs * 1.12, hs * 0.56, hs * 1.12], c: o.helmet, m: o.helmetMat || 'plate', em: o.helmetEm || 0 }, { n: 'crest', p: 'head', piv: [0, hs * 0.95, 0], off: [0, 0.08, 0], s: [0.08, 0.16, hs * 0.9], c: o.crest || o.helmet });
  if (o.hat === 'spitz') P.push({ n: 'hatBrim', p: 'head', piv: [0, hs, 0], off: [0, 0.02, 0], s: [hs * 1.6, 0.06, hs * 1.6], c: o.hatCol || '#3a2a5a' }, { n: 'hatTop', p: 'head', piv: [0, hs + 0.05, 0], off: [0, 0.22, -0.05], s: [hs * 0.8, 0.44, hs * 0.8], c: o.hatCol || '#3a2a5a' }, { n: 'hatTip', p: 'head', piv: [0, hs + 0.5, -0.1], off: [0, 0.1, -0.06], s: [hs * 0.4, 0.24, hs * 0.4], c: o.hatCol || '#3a2a5a' });
  if (o.hat === 'kappe') P.push({ n: 'cap', p: 'head', piv: [0, hs, 0], off: [0, 0.05, 0.02], s: [hs * 1.1, 0.14, hs * 1.15], c: o.hatCol || '#a33' });
  if (o.hat === 'krone') P.push({ n: 'crown', p: 'head', piv: [0, hs, 0], off: [0, 0.08, 0], s: [hs * 1.05, 0.18, hs * 1.05], c: o.hatCol || '#e8b830', em: 0.3 });
  if (o.horns) P.push({ n: 'hornL', p: 'head', piv: [-hs * 0.5, hs * 0.85, 0], off: [-0.08, 0.12, 0], s: [0.1, 0.32, 0.1], c: o.horns }, { n: 'hornR', p: 'head', piv: [hs * 0.5, hs * 0.85, 0], off: [0.08, 0.12, 0], s: [0.1, 0.32, 0.1], c: o.horns });
  if (o.robe) P.push({ n: 'robe', p: 'root', piv: [0, 0.02, 0], off: [0, -leg * 0.45, 0], s: [bw * 1.12, leg * 0.92, bd * 1.25], c: o.robe, m: 'robe' });
  if (o.cape) P.push({ n: 'cape', p: 'torso', piv: [0, torsoH - 0.02, -bd / 2 - 0.02], off: [0, -(torsoH + leg * 0.7) / 2, -0.02], s: [bw * 0.98, torsoH + leg * 0.7, 0.05], c: o.cape, em: o.capeEm || 0, m: 'cloth' });
  if (o.shoulders) P.push({ n: 'padL', p: 'armL', piv: [0, 0.02, 0], off: [-0.03, 0.02, 0], s: [aw * 1.5, 0.16, aw * 1.5], c: o.shoulders, m: o.shouldersMat || 'plate', em: o.shouldersEm || 0 }, { n: 'padR', p: 'armR', piv: [0, 0.02, 0], off: [0.03, 0.02, 0], s: [aw * 1.5, 0.16, aw * 1.5], c: o.shoulders, m: o.shouldersMat || 'plate', em: o.shouldersEm || 0 });
  if (o.belt) P.push({ n: 'belt', p: 'torso', piv: [0, 0.08, 0], off: [0, 0, 0], s: [bw * 1.04, 0.1, bd * 1.08], c: o.belt, m: 'leather' });
  if (o.armor) P.push({ n: 'chest', p: 'torso', piv: [0, torsoH * 0.55, bd / 2], off: [0, 0, 0.01], s: [bw * 0.8, torsoH * 0.6, 0.06], c: o.armor, m: o.armorMat || 'plate', em: o.armorEm || 0 });
  if (o.pack) P.push({ n: 'pack', p: 'torso', piv: [0, torsoH * 0.5, -bd / 2], off: [0, 0, -0.1], s: [bw * 0.7, torsoH * 0.6, 0.2], c: o.pack });
  if (o.ribs) P.push({ n: 'ribs', p: 'torso', piv: [0, torsoH * 0.5, bd / 2], off: [0, 0, 0.005], s: [bw * 0.7, torsoH * 0.5, 0.03], c: o.ribs });
  if (o.glowCore) P.push({ n: 'core', p: 'torso', piv: [0, torsoH * 0.55, bd / 2], off: [0, 0, 0.02], s: [0.2 * sc, 0.2 * sc, 0.05], c: o.glowCore, em: 1.5 });
  if (o.extra) for (const e of o.extra) P.push(e);
  const def = mkDef(P);
  def.height = leg + torsoH + headS; def.kind = 'humanoid'; def.sc = sc; def.leg = leg; def.torsoH = torsoH;
  return def;
}

// ---------- Vierbeiner (Wolf, Eber) ----------
function quadDef(o = {}) {
  const sc = o.scale || 1, c = o.col || '#8a8a90', c2 = o.col2 || c;
  const legH = 0.42 * sc, bl = 0.95 * sc, bw = 0.42 * sc, bh = 0.4 * sc;
  const P = [
    { n: 'root', piv: [0, legH + bh / 2, 0] },
    { n: 'body', p: 'root', off: [0, 0, 0], s: [bw, bh, bl], c },
    { n: 'mane', p: 'root', piv: [0, 0.04, bl * 0.25], off: [0, 0, 0], s: [bw * 1.2, bh * 1.2, bl * 0.35], c: c2 },
    { n: 'head', p: 'root', piv: [0, bh * 0.35, bl / 2 + 0.05 * sc], off: [0, 0.02, 0.14 * sc], s: [0.36 * sc, 0.32 * sc, 0.34 * sc], c },
    { n: 'snout', p: 'head', piv: [0, -0.04 * sc, 0.3 * sc], off: [0, 0, 0.06 * sc], s: [0.2 * sc, 0.16 * sc, 0.18 * sc], c: c2 },
    { n: 'earL', p: 'head', piv: [-0.11 * sc, 0.18 * sc, 0.08 * sc], off: [0, 0.06 * sc, 0], s: [0.08 * sc, 0.14 * sc, 0.06 * sc], c },
    { n: 'earR', p: 'head', piv: [0.11 * sc, 0.18 * sc, 0.08 * sc], off: [0, 0.06 * sc, 0], s: [0.08 * sc, 0.14 * sc, 0.06 * sc], c },
    { n: 'eyeL', p: 'head', piv: [-0.1 * sc, 0.06 * sc, 0.31 * sc], s: [0.06 * sc, 0.05 * sc, 0.02], c: o.eyes || '#202020', em: o.eyeEm || 0 },
    { n: 'eyeR', p: 'head', piv: [0.1 * sc, 0.06 * sc, 0.31 * sc], s: [0.06 * sc, 0.05 * sc, 0.02], c: o.eyes || '#202020', em: o.eyeEm || 0 },
    { n: 'tail', p: 'root', piv: [0, bh * 0.3, -bl / 2], off: [0, 0, -0.18 * sc], s: [0.1 * sc, 0.1 * sc, 0.4 * sc], c: c2 },
  ];
  for (const [nm, x, z] of [['lFL', -1, 1], ['lFR', 1, 1], ['lBL', -1, -1], ['lBR', 1, -1]])
    P.push({ n: nm, p: 'root', piv: [x * bw * 0.32, -bh / 2, z * bl * 0.36], off: [0, -legH / 2, 0], s: [0.13 * sc, legH, 0.13 * sc], c });
  if (o.tusks) P.push({ n: 'tuskL', p: 'snout', piv: [-0.1 * sc, -0.02, 0.06], off: [0, 0.05, 0], s: [0.04, 0.14, 0.04], c: o.tusks }, { n: 'tuskR', p: 'snout', piv: [0.1 * sc, -0.02, 0.06], off: [0, 0.05, 0], s: [0.04, 0.14, 0.04], c: o.tusks });
  const def = mkDef(P); def.height = legH + bh + 0.3 * sc; def.kind = 'quad'; def.sc = sc; return def;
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

// ---------- Animation ----------
// s: { walk (0..1 Stärke), phase, t (Zeit), atk: {kind, p(0..1), combo, side}, roll (0..1 oder -1), air, hurt (0..1), dead (0..1), cast (0..1), aim (0..1), spin }
function animate(rig, s) {
  rigReset(rig);
  const k = rig.def.kind;
  if (k === 'humanoid') animHumanoid(rig, s);
  else if (k === 'quad') animQuad(rig, s);
  else if (k === 'bug') animBug(rig, s);
  else if (k === 'flyer') animFlyer(rig, s);
  else if (k === 'slime') animSlime(rig, s);
  else if (k === 'wraith') animWraith(rig, s);
  else if (k === 'golem') animGolem(rig, s);
  else if (k === 'dragon') animDragon(rig, s);
}

function animHumanoid(rig, s) {
  const t = s.t || 0, w = s.walk || 0, ph = s.phase || 0;
  const sw = Math.sin(ph) * 0.85 * w;
  // Atmen
  const br = Math.sin(t * 2.2) * 0.025 * (1 - w);
  setRot(rig, 'legL', sw, 0, 0); setRot(rig, 'legR', -sw, 0, 0);
  setRot(rig, 'armL', -sw * 0.8 + br, 0, -0.06); setRot(rig, 'armR', sw * 0.8 - br, 0, 0.06);
  setPos(rig, 'root', 0, Math.abs(Math.cos(ph)) * 0.06 * w + br * 0.5, 0);
  setRot(rig, 'torso', w * 0.08, 0, 0);
  setRot(rig, 'head', -w * 0.06 + (s.look || 0), s.lookY || 0, 0);
  if (s.zombie) { setRot(rig, 'armL', -1.45 + Math.sin(t * 3) * 0.08, 0, 0.1); setRot(rig, 'armR', -1.45 + Math.cos(t * 3) * 0.08, 0, -0.1); }
  if (s.hold) { setRot(rig, 'armR', -0.35 + sw * 0.4, 0, 0.08); }
  if (s.bowHold) { setRot(rig, 'armL', -0.25 + sw * 0.4, 0, 0); }
  // Angriff
  const a = s.atk;
  if (a && a.p >= 0 && a.p <= 1) {
    const p = a.p;
    const wind = p < 0.35 ? p / 0.35 : 1, strike = p < 0.35 ? 0 : p < 0.6 ? (p - 0.35) / 0.25 : 1, rec = p > 0.6 ? (p - 0.6) / 0.4 : 0;
    const e = easeOut(strike);
    switch (a.kind) {
      case 'slash': { // seitlicher Hieb, abwechselnd
        const dir = a.combo % 2 === 0 ? 1 : -1;
        const yaw = lerp(1.2 * dir * wind, -1.1 * dir, e) * (1 - rec);
        setRot(rig, 'armR', lerp(-0.4, -1.5, wind) * (1 - rec) + (-1.4 * e * (1 - rec)) * 0.2, 0, lerp(0, 1.1, wind) * (1 - e) * (1 - rec));
        setRot(rig, 'torso', 0.1, yaw * 0.6, 0);
        addRot(rig, 'armR', 0, yaw * 0.7, 0);
        break;
      }
      case 'overhead': { // von oben
        const ang = lerp(-2.9 * wind, -0.6, e) * (1 - rec) + (-0.3) * rec;
        setRot(rig, 'armR', ang, 0, 0.1); setRot(rig, 'armL', ang * 0.9, 0, -0.1);
        setRot(rig, 'torso', lerp(-0.2 * wind, 0.45, e) * (1 - rec), 0, 0);
        break;
      }
      case 'thrust': { // Stich
        const ext = e * (1 - rec);
        setRot(rig, 'armR', -1.55, 0, 0); setPos(rig, 'armR', 0, 0, lerp(-0.25 * wind, 0.35, ext));
        setRot(rig, 'torso', 0.15 * ext, -0.2 * ext, 0);
        setRot(rig, 'armL', -0.8 * ext, 0, 0);
        break;
      }
      case 'spin': { // Rundumschlag
        setRot(rig, 'armR', -1.5 * (1 - rec), 0, 0.3); setRot(rig, 'armL', -1.2 * (1 - rec), 0, -0.3);
        setRot(rig, 'root', 0, -strike * TAU * (1 - rec * 0) + wind * 0.6, 0);
        break;
      }
      case 'stab2': { // Doppeldolche, schnell
        const side = a.combo % 2 === 0;
        setRot(rig, side ? 'armR' : 'armL', lerp(-0.6, -1.6, e) * (1 - rec), 0, 0);
        setPos(rig, side ? 'armR' : 'armL', 0, 0, 0.25 * e * (1 - rec));
        setRot(rig, 'torso', 0, (side ? -0.3 : 0.3) * e * (1 - rec), 0);
        break;
      }
      case 'shoot': { // Bogen ziehen/schießen
        setRot(rig, 'armL', -1.55, 0.05, 0); setRot(rig, 'armR', -1.5, -0.25 - 0.3 * (s.draw || 0), 0);
        setPos(rig, 'armR', 0, 0, -0.18 * (s.draw || 0));
        setRot(rig, 'torso', 0, -0.25, 0);
        break;
      }
      case 'cast': { // Zauber
        const up = Math.sin(p * Math.PI);
        setRot(rig, 'armL', -2.6 * up, 0, -0.4 * up); setRot(rig, 'armR', -2.6 * up, 0, 0.4 * up);
        setRot(rig, 'head', -0.3 * up, 0, 0);
        break;
      }
      case 'punch': {
        setRot(rig, 'armR', lerp(-0.3, -1.6, e) * (1 - rec), 0, 0); setPos(rig, 'armR', 0, 0, 0.2 * e * (1 - rec));
        break;
      }
    }
  }
  if (s.aim > 0) { setRot(rig, 'armL', -1.55, 0.05, 0); setRot(rig, 'armR', -1.5, -0.25 - 0.3 * s.aim, 0); setPos(rig, 'armR', 0, 0, -0.18 * s.aim); setRot(rig, 'torso', 0, -0.2, 0); }
  if (s.cast > 0) { const up = s.cast; setRot(rig, 'armL', -2.5 * up, 0, -0.5 * up); setRot(rig, 'armR', -2.5 * up, 0, 0.5 * up); }
  if (s.air) { setRot(rig, 'legL', -0.5, 0, 0); setRot(rig, 'legR', 0.3, 0, 0); addRot(rig, 'armL', -0.4, 0, -0.3); }
  if (s.roll >= 0 && s.roll <= 1) { setRot(rig, 'root', s.roll * TAU, 0, 0); setPos(rig, 'root', 0, -0.35 * Math.sin(s.roll * Math.PI), 0); setRot(rig, 'legL', -1.2, 0, 0); setRot(rig, 'legR', -1.2, 0, 0); setRot(rig, 'armL', -1.0, 0, 0); setRot(rig, 'armR', -1.0, 0, 0); }
  if (s.hurt > 0) { addRot(rig, 'torso', -0.35 * s.hurt, 0, 0); addRot(rig, 'head', -0.3 * s.hurt, 0, 0); }
  if (s.dead > 0) { const d = easeOut(Math.min(s.dead * 2, 1)); setRot(rig, 'root', -1.5 * d, 0, 0.2 * d); setPos(rig, 'root', 0, -0.55 * d, -0.2 * d); }
  if (s.cheer) { const c = Math.abs(Math.sin(t * 6)); setRot(rig, 'armL', -2.8, 0, -0.3 - c * 0.2); setRot(rig, 'armR', -2.8, 0, 0.3 + c * 0.2); setPos(rig, 'root', 0, c * 0.2, 0); }
  if (s.sit) { setRot(rig, 'legL', -1.5, 0, -0.1); setRot(rig, 'legR', -1.5, 0, 0.1); setPos(rig, 'root', 0, -0.45, 0); }
  if (s.kneel) { setRot(rig, 'legL', -1.5, 0, 0); setRot(rig, 'legR', 0.2, 0, 0); setPos(rig, 'root', 0, -0.32, 0); setRot(rig, 'head', 0.4, 0, 0); }
  if (s.wave) { setRot(rig, 'armR', -2.6, 0, 0.3 + Math.sin(t * 9) * 0.35); }
  if (s.point) { setRot(rig, 'armR', -1.6, 0.3, 0); }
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
