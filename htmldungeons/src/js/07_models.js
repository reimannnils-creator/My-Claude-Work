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
// Modell-Register zum Überschreiben: ENEMY_MODELS[gegnerId] = () => rigDef (gilt auch für Bosse), NPC_MODELS[schlüssel] = (o) => rigDef
const ENEMY_MODELS = {};
const NPC_MODELS = {};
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
// Liste aus bx(...)/mx(...) mit Basismatrix zeichnen (Waffen am Boden, verstaute Waffen, Vorschauen)
const _pm = M4.create();
function pushParts(R, parts, m0, o = {}) {
  const flash = o.flash || 0, alpha = o.alpha ?? 1, emB = o.emBoost || 0;
  for (const b of parts) {
    M4.copy(_pm, m0); M4.translate(_pm, b.o[0], b.o[1], b.o[2]);
    const c = b.rgb;
    if (b.mesh) {
      if (b.rot) { M4.rotateY(_pm, b.rot[1]); M4.rotateX(_pm, b.rot[0]); M4.rotateZ(_pm, b.rot[2]); }
      if (Array.isArray(b.ms)) M4.scale(_pm, b.ms[0], b.ms[1], b.ms[2]); else if (b.ms !== 1) M4.scale(_pm, b.ms, b.ms, b.ms);
      R.pushMesh(b.mesh, _pm, c[0], c[1], c[2], (b.em || 0) + emB, flash, alpha);
    } else {
      if (b.r) M4.rotateZ(_pm, b.r);
      M4.scale(_pm, b.s[0], b.s[1], b.s[2]);
      R.pushBox(_pm, c[0], c[1], c[2], (b.em || 0) + emB, flash, alpha, b.m ?? -1);
    }
  }
}
// Modell-Anhang (statt Box): mesh-ID, Versatz o, Skalierung ms (Zahl|[x,y,z]), Drehung rot [x,y,z], Tönung c, Leuchten em
function mx(mesh, o = [0, 0, 0], ms = 1, rot = null, c = '#ffffff', em = 0) { return { mesh, o, ms, rot, c, rgb: hexRGB(c), em }; }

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

// ---------- Animation ----------
// s: { walk (0..1 Stärke), phase, t (Zeit), atk: {kind, p(0..1), combo, side}, roll (0..1 oder -1), air, hurt (0..1), dead (0..1), cast (0..1), aim (0..1), spin }
// Erweiterbar: ANIMS[kind] = (rig, s) => {...} für neue Körperbaupläne (wird zuerst geprüft)
const ANIMS = {};
function animate(rig, s) {
  rigReset(rig);
  const k = rig.def.kind;
  if (ANIMS[k]) ANIMS[k](rig, s);
  else if (k === 'humanoid') animHumanoid(rig, s);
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
