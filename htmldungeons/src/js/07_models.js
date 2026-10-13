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
// Echte Mesh-Figur (Teile in 12a_mesh_humanoid*.js, je Aussehen einmal gebaut). Alle alten Optionen bleiben gültig:
//   skin, shirt, sleeve, pants, shoes, hair, longHair, beard, scale, head, thin, bulky, longArms, robe, hood, hoodOpen, hoodFace, hoodMat,
//   hat ('spitz'|'kappe'|'krone'), hatCol, horns, cape, capeEm, eyes, eyeEm, nose, shoulders(+Mat/Em), belt, armor(+Mat/Em), helmet(+Mat/Em),
//   crest, pack, ribs, glowCore, skinMat, shirtMat, sleeveMat, pantsMat, shoesMat, extra (zusätzliche Teile wie bisher)
// Neu (optional): hairStyle (kurz lang zopf pony dutt knoten irokese glatze kranz locken stachel bob puffs seite), beardStyle (voll lang kinn schnurr),
//   fem, ears ('rund'|'spitz'|false), jaw, mouth (laecheln ernst grimmig), age, stubble (Farbe), browW, sleeves ('lang'|'kurz'), gloves, glovesMat,
//   bracers, bracersMat, neck ('v'|'schnur'|'rund'), trim, apron, pendant, helmStyle (siehe 12a_mesh_humanoid_gear.js), helmCol2, feather,
//   hoodTip, hoodRim, capeLining, capeTrim, robeTrim, robeMat, pouch, buckle, packRoll, hornKind (stier widder teufel), hatStar, hatBand,
//   crownEm, crownVelvet, hairLen, skeleton
// Gelenke (Vertrag): root hips torso head eyeL eyeR lidL lidR browL browR nose hair hairBack beard armL elbowL handL armR elbowR handR
//   legL shinL footL legR shinR footR + Zubehör (hood hoodFace helmet crest visor hornL hornR mask band bandTail antL antR feather
//   hatBrim hatTop hatTip cap crown cape cape2 cape3 robe padL padR belt chest pack core).
const HUM_HELM_STYLES = { helm: 1, horns: 1, visor: 1, fluegel: 1, schaedel: 1, kapuzenhelm: 1, turban: 1, federhut: 1, kranz: 1, tiara: 1, muetze: 1, mask: 1, band: 1, antlers: 1 };
const HUM_FULL_HELMS = { helm: 1, horns: 1, visor: 1, fluegel: 1, schaedel: 1, kapuzenhelm: 1 };
const HUM_TALL_HAIR = { dutt: 1, knoten: 1, puffs: 1, irokese: 1, stachel: 1, locken: 1 };
function humanoidDef(o = {}) {
  const sc = o.scale || 1;
  const leg = 0.72 * sc, torsoH = 0.78 * sc, headS = (o.head || 0.56) * sc, hsF = headS / 0.56;
  const bw0 = o.bulky ? 0.82 : o.thin ? 0.42 : 0.6, bd0 = o.bulky ? 0.48 : o.thin ? 0.26 : 0.34;
  const lw0 = o.thin ? 0.14 : o.bulky ? 0.3 : 0.24, aw0 = o.thin ? 0.13 : o.bulky ? 0.32 : 0.22, arm0 = o.longArms ? 0.92 : 0.72;
  const fem = !!(o.fem ?? (o.longHair && !o.beard && !o.thin && !o.bulky));
  const B = { bw: bw0, bd: bd0, lw: lw0, aw: aw0, arm: arm0, leg: 0.72, th: 1, elb: Math.round(arm0 * 0.46 * 1000) / 1000, fem, thin: !!o.thin, bulky: !!o.bulky };
  const kind = o.skeleton || o.skinMat === 'bone' ? 'skelett' : o.skinMat === 'crystal' ? 'kristall' : o.skinMat === 'cloth' ? 'puppe' : 'mensch';
  const skin = o.skin || '#e0b090', shirt = o.shirt || '#4a7ac8', sleeve = o.sleeve || shirt, pants = o.pants || '#3a3f55', shoes = o.shoes || '#3a2a20';
  const shirtMat = o.shirtMat || 'cloth', sleeveMat = o.sleeveMat || shirtMat, pantsMat = o.pantsMat || 'cloth', shoesMat = o.shoesMat || 'leather';
  const bone = kind === 'skelett' ? skin : null;
  const seed = parseInt(humHash(String(skin) + shirt + (o.hair || '') + pants), 36) || 7;
  const pick = (arr, k = 0) => arr[Math.floor(seed / Math.pow(3, k)) % arr.length];
  // Kopfbedeckung bestimmen (alte Optionen helmet/hat/hood + neuer helmStyle)
  let helmStyle = o.helmStyle || (o.helmet ? 'helm' : null);
  let hat = o.hat || (helmStyle === 'hat' ? 'spitz' : helmStyle === 'cap' ? 'kappe' : helmStyle === 'crown' ? 'krone' : null);
  const hatCol = o.hatCol || o.helmet;
  let hood = o.hood || (helmStyle === 'hood' ? (o.helmet || '#4a5a3a') : null);
  if (helmStyle === 'hat' || helmStyle === 'cap' || helmStyle === 'crown' || helmStyle === 'hood') helmStyle = null;
  if (helmStyle && !HUM_HELM_STYLES[helmStyle]) helmStyle = 'helm'; // unbekannter Stil → Helm
  const fullHelm = !!(helmStyle && HUM_FULL_HELMS[helmStyle]);
  const hatLike = !!hat || !!(helmStyle && { turban: 1, federhut: 1, muetze: 1 }[helmStyle]);
  // Frisur
  let hairStyle = o.hair ? (o.hairStyle || (o.longHair ? 'lang' : pick(['kurz', 'kurz', 'seite', 'stachel', 'kurz', 'locken'], 1))) : null;
  if (kind === 'puppe' || kind === 'kristall' || kind === 'skelett') hairStyle = null;
  if (hairStyle && hatLike && HUM_TALL_HAIR[hairStyle]) hairStyle = hairStyle === 'locken' ? 'bob' : 'kurz';
  const hairCap = !!hairStyle && !hood && !fullHelm;
  const backStyle = hairStyle && { lang: 1, pony: 1, zopf: 1 }[hairStyle] && !hood && helmStyle !== 'visor' ? hairStyle : null;
  const ears = kind === 'mensch' && o.ears !== false && !(hairCap && { lang: 1, bob: 1 }[hairStyle]) ? (o.ears || 'rund') : null;
  const beardStyle = o.beard && kind === 'mensch' ? (o.beardStyle || (hat === 'spitz' ? 'lang' : pick(['voll', 'voll', 'kinn', 'schnurr'], 2))) : null;
  const skinMat = kind === 'kristall' ? 'crystal' : (o.skinMat || 'skin');
  const shortSleeve = o.sleeves === 'kurz';

  const P = [];
  const at = (s) => [s[0] * hsF, s[1] * hsF, s[2] * hsF];
  P.push({ n: 'root', piv: [0, leg, 0] });
  P.push({ n: 'hips', p: 'root', mesh: humMesh('hips', { B, pants, mat: pantsMat, kind, bone }), ms: sc });
  P.push({ n: 'torso', p: 'root', mesh: humMesh('torso', { B, shirt, mat: shirtMat, skin, neck: o.neck || null, cape: o.cape || null, capeEm: o.capeEm || 0, kind, bone, trim: o.trim || null, apron: o.apron || null, rag: kind === 'skelett' && pants !== skin ? pants : null }), ms: sc });
  // Kopf + Gesicht
  const jaw = o.jaw ?? (fem ? 0.24 : o.bulky ? 0.1 : 0.17);
  P.push({ n: 'head', p: 'torso', piv: [0, torsoH, 0], mesh: humMesh('head', { skin, mat: skinMat, jaw, ears, nose: !o.nose, kind, fem, mouth: o.mouth || null, age: o.age ? 1 : 0, stubble: o.stubble || null }), ms: hsF });
  const hoodShade = !!hood && !o.hoodOpen;
  if (kind !== 'skelett' || o.eyeEm) {
    const eyeMesh = humMesh('eye', { iris: o.eyes || '#20242c', em: o.eyeEm || 0, kind: kind === 'puppe' ? 'knopf' : '' });
    for (const sx of [-1, 1]) {
      const f = humFace(sx * HUM_FACE.eyeAz, HUM_FACE.eyeEl, hoodShade ? 0.035 : kind === 'skelett' ? -0.035 : 0.0, jaw);
      P.push({ n: sx < 0 ? 'eyeL' : 'eyeR', p: 'head', piv: at(f.p), mesh: eyeMesh, ms: hsF * (kind === 'skelett' ? 0.75 : 1), mr: [f.rx, f.ry, 0] });
    }
  }
  if (kind === 'mensch' && !(o.eyeEm > 0)) {
    const lidMesh = humMesh('lid', { skin, mat: skinMat, fem });
    for (const sx of [-1, 1]) { const f = humFace(sx * HUM_FACE.eyeAz, HUM_FACE.eyeEl, 0.0, jaw); P.push({ n: sx < 0 ? 'lidL' : 'lidR', p: 'head', piv: at(f.p), mesh: lidMesh, ms: hsF, mr: [f.rx, f.ry, 0] }); }
  }
  if (kind === 'mensch' && !hoodShade) {
    const browMesh = humMesh('brow', { col: o.hair && o.hair !== skin ? (o.beard && o.age ? o.beard : o.hair) : '#3a2a20', w: o.browW || (o.age ? 1.5 : fem ? 0.75 : 1) });
    for (const sx of [-1, 1]) { const f = humFace(sx * HUM_FACE.browAz, HUM_FACE.browEl, 0.004, jaw); P.push({ n: sx < 0 ? 'browL' : 'browR', p: 'head', piv: at(f.p), mesh: browMesh, ms: sx < 0 ? [-hsF, hsF, hsF] : hsF, mr: [f.rx, f.ry, 0] }); }
  }
  if (o.nose && kind === 'mensch' && helmStyle !== 'mask') { const f = humFace(0, -0.12, -0.012, jaw); P.push({ n: 'nose', p: 'head', piv: at(f.p), mesh: humMesh('bignose', { col: o.nose }), ms: hsF }); }
  if (hairCap) P.push({ n: 'hair', p: 'head', mesh: humMesh('hair', { col: o.hair, style: hairStyle, skin }), ms: hsF });
  if (backStyle) P.push({ n: 'hairBack', p: 'head', piv: at(HUM_HAIRBACK[backStyle]), mesh: humMesh('hairback', { col: o.hair, style: backStyle, len: o.hairLen || null }), ms: hsF });
  if (beardStyle && helmStyle !== 'mask') P.push({ n: 'beard', p: 'head', mesh: humMesh('beard', { col: o.beard, style: beardStyle, jaw }), ms: hsF });
  // Kapuze
  if (hood) {
    P.push({ n: 'hood', p: 'head', mesh: humMesh('hood', { col: hood, mat: o.hoodMat || 'cloth', tip: !!o.hoodTip, rim: o.hoodRim || null }), ms: hsF });
    P.push({ n: 'hoodFace', p: 'head', mesh: humMesh('hoodface', { col: o.hoodFace || '#1a1418' }), ms: hsF, hide: !hoodShade });
  }
  // Hüte
  if (hat === 'spitz') {
    const hc = hatCol || '#3a2a5a';
    P.push({ n: 'hatBrim', p: 'head', piv: at([0, 0.53, -0.01]), mesh: humMesh('hat', { col: hc, part: 'brim', band: o.hatBand || null }), ms: hsF });
    P.push({ n: 'hatTop', p: 'head', piv: at([0, 0.535, -0.01]), mesh: humMesh('hat', { col: hc, part: 'top', star: o.hatStar || null }), ms: hsF });
    P.push({ n: 'hatTip', p: 'hatTop', piv: at([0, 0.33, 0]), mesh: humMesh('hat', { col: hc, part: 'tip' }), ms: hsF });
  } else if (hat === 'kappe') P.push({ n: 'cap', p: 'head', mesh: humMesh('cap', { col: hatCol || '#a33' }), ms: hsF });
  else if (hat === 'krone') P.push({ n: 'crown', p: 'head', mesh: humMesh('crown', { col: hatCol || '#e8b830', em: o.crownEm ?? 0.3, gem: o.helmCol2 || null, velvet: o.crownVelvet || null }), ms: hsF });
  // Helme und andere Kopfbedeckungen
  let horns = o.horns;
  if (helmStyle) {
    const hcol = o.helmet || hatCol || '#a0a4ac', hm = o.helmetMat || 'plate', hem = o.helmetEm || 0;
    if (helmStyle === 'mask') P.push({ n: 'mask', p: 'head', mesh: humMesh('mask', { col: hcol, col2: o.helmCol2 || null, mat: o.helmetMat || 'cloth', em: hem }), ms: hsF });
    else if (helmStyle === 'band') {
      P.push({ n: 'band', p: 'head', mesh: humMesh('band', { col: hcol, em: hem, gem: o.helmCol2 || null }), ms: hsF });
      P.push({ n: 'bandTail', p: 'head', piv: at(humHP(Math.PI, 0.48, 1.08)), mesh: humMesh('band', { col: hcol, part: 'tail' }), ms: hsF });
    } else if (helmStyle === 'antlers') {
      P.push({ n: 'band', p: 'head', mesh: humMesh('band', { col: o.helmCol2 || '#6a4a2a', em: hem }), ms: hsF });
      const am = humMesh('antler', { col: hcol });
      for (const sx of [-1, 1]) P.push({ n: sx < 0 ? 'antL' : 'antR', p: 'head', piv: at(humHP(sx * 0.5, 0.95, 1.05)), mesh: am, ms: sx < 0 ? [-hsF, hsF, hsF] : hsF });
    } else P.push({ n: 'helmet', p: 'head', mesh: humMesh('helm', { style: helmStyle, col: hcol, col2: o.helmCol2 || null, mat: hm, em: hem }), ms: hsF });
    if (helmStyle === 'visor') P.push({ n: 'visor', p: 'head', mesh: humMesh('visor', { col: o.helmCol2 || '#141414', em: hem }), ms: hsF });
    if (helmStyle === 'kapuzenhelm' && !hood) P.push({ n: 'hood', p: 'head', mesh: humMesh('hood', { col: o.helmCol2 || '#4a3a2a', mat: 'cloth', tip: false }), ms: hsF * 1.06 });
    if ((helmStyle === 'helm' || helmStyle === 'horns' || helmStyle === 'fluegel') && o.crest && o.crest !== hcol) P.push({ n: 'crest', p: 'head', piv: at([0, 0.62, 0]), mesh: humMesh('crest', { col: o.crest }), ms: hsF });
    if (helmStyle === 'horns' && !horns) horns = o.helmCol2 || '#e8e0d0';
  }
  if (horns) { const big = helmStyle === 'horns', hk = o.hornKind || (big ? 'stier' : 'teufel'); const hm = humMesh('horn', { col: horns, kind: hk }); for (const sx of [-1, 1]) P.push({ n: sx < 0 ? 'hornL' : 'hornR', p: 'head', piv: at(humHP(sx * (big ? 1.2 : 0.7), big ? 0.42 : 0.75, big ? 1.15 : 1.0)), mesh: hm, ms: sx < 0 ? [-hsF, hsF, hsF] : hsF }); }
  const feather = o.feather || (helmStyle === 'federhut' ? '#c84a30' : null);
  if (feather) {
    const fp = hat === 'spitz' ? [0.21, 0.58, -0.06] : helmStyle === 'federhut' ? [0.22, 0.6, -0.05] : hat === 'krone' ? [0.18, 0.66, -0.12] : humHP(0.95, 0.55, 1.17);
    P.push({ n: 'feather', p: 'head', piv: at(fp), mesh: humMesh('feather', { col: feather, len: 0.42 }), ms: hsF, mr: [-0.55, 0, -0.35] });
  }
  // Arme
  const sw = bw0 * sc / 2 + aw0 * sc / 2 - 0.015 * sc;
  const armorArm = sleeveMat === 'plate' || sleeveMat === 'gold';
  const gloves = o.gloves || (armorArm ? sleeve : null), glovesMat = o.glovesMat || (armorArm ? sleeveMat : 'leather');
  const bracers = o.bracers || (armorArm ? sleeve : null), bracersMat = o.bracersMat || (armorArm ? sleeveMat : 'leather');
  const smat2 = skinMat === 'crystal' ? 'crystal' : skinMat === 'cloth' ? 'cloth' : 'skin';
  const uarm = humMesh('uarm', { B, sleeve, mat: sleeveMat, skin, short: shortSleeve, kind, bone });
  const farm = humMesh('farm', { B, sleeve, mat: sleeveMat, skin, short: shortSleeve, bracer: bracers, bmat: bracersMat, smat: smat2, kind, bone });
  const hand = humMesh('hand', { skin, glove: gloves, gmat: glovesMat, s: Math.round(Math.pow(aw0 / 0.22, 0.55) * 100) / 100, smat: smat2, kind });
  for (const sx of [-1, 1]) {
    const S = sx < 0 ? 'L' : 'R', ms = sx < 0 ? [-sc, sc, sc] : sc;
    P.push({ n: 'arm' + S, p: 'torso', piv: [sx * sw, torsoH - 0.08 * sc, 0], mesh: uarm, ms });
    P.push({ n: 'elbow' + S, p: 'arm' + S, piv: [0, -B.elb * sc, 0], mesh: farm, ms });
    P.push({ n: 'hand' + S, p: 'elbow' + S, piv: [0, -(arm0 - 0.1 - B.elb) * sc, 0], mesh: hand, ms });
  }
  // Beine
  const thigh = humMesh('thigh', { B, pants, mat: pantsMat, kind, bone }), shin = humMesh('shin', { B, pants, mat: pantsMat, shoes, smat: shoesMat, kind, bone }), foot = humMesh('foot', { B, shoes, smat: shoesMat, kind, bone });
  for (const sx of [-1, 1]) {
    const S = sx < 0 ? 'L' : 'R', ms = sx < 0 ? [-sc, sc, sc] : sc;
    P.push({ n: 'leg' + S, p: 'root', piv: [sx * bw0 * sc / 4, 0, 0], mesh: thigh, ms });
    P.push({ n: 'shin' + S, p: 'leg' + S, piv: [0, -leg * 0.5, 0], mesh: shin, ms });
    P.push({ n: 'foot' + S, p: 'shin' + S, piv: [0, -(leg * 0.5 - 0.07 * sc), 0.03 * sc], mesh: foot, ms });
  }
  // Kleidungsschichten
  if (o.robe) P.push({ n: 'robe', p: 'root', piv: [0, 0.02 * sc, 0], mesh: humMesh('robe', { B, col: o.robe, mat: o.robeMat || 'robe', trim: o.robeTrim || null }), ms: sc });
  if (o.cape) {
    const L = [0.42, 0.45, 0.44], Wd = [bw0 * 0.92, bw0 * 1.04, bw0 * 1.14, bw0 * 1.24], cz = -(0.205 * bd0 / 0.34 + 0.012) * sc;
    for (let k = 0; k < 3; k++) P.push({ n: k ? 'cape' + (k + 1) : 'cape', p: k === 0 ? 'torso' : (k === 1 ? 'cape' : 'cape2'), piv: k === 0 ? [0, 0.73 * sc, cz] : [0, -L[k - 1] * sc, 0], mesh: humMesh('cape', { col: o.cape, lin: o.capeLining || null, trim: o.capeTrim || null, em: o.capeEm || 0, w0: Wd[k], w1: Wd[k + 1], len: L[k], k, last: k === 2 }), ms: sc });
  }
  if (o.shoulders) { const pm = humMesh('pad', { col: o.shoulders, mat: o.shouldersMat || 'plate', em: o.shouldersEm || 0, B }); for (const sx of [-1, 1]) P.push({ n: sx < 0 ? 'padL' : 'padR', p: sx < 0 ? 'armL' : 'armR', mesh: pm, ms: sx < 0 ? [-sc, sc, sc] : sc }); }
  if (o.armor) P.push({ n: 'chest', p: 'torso', mesh: humMesh('chest', { B, col: o.armor, mat: o.armorMat || 'plate', em: o.armorEm || 0 }), ms: sc });
  if (o.belt) P.push({ n: 'belt', p: 'torso', piv: [0, 0.08 * sc, 0], mesh: humMesh('belt', { B, col: o.belt, buckle: o.buckle || null, pouch: o.pouch || null }), ms: sc });
  if (o.pack) P.push({ n: 'pack', p: 'torso', piv: [0, torsoH * 0.5, -bd0 * sc / 2], mesh: humMesh('pack', { B, col: o.pack, roll: o.packRoll || null }), ms: sc });
  if (o.glowCore || o.pendant) { const g = !!o.glowCore, y = g ? 0.55 : 0.62; P.push({ n: 'core', p: 'torso', piv: [0, y * sc, (humTorsoZ(B, y) + (g ? 0.012 : 0.02)) * sc], mesh: humMesh('core', { col: o.glowCore || o.pendant }), ms: sc * (g ? 1 : 0.42) }); }
  if (o.extra) for (const e of o.extra) P.push(e);
  const def = mkDef(P);
  def.height = leg + torsoH + headS; def.kind = 'humanoid'; def.sc = sc; def.leg = leg; def.torsoH = torsoH;
  def.hum = { robe: !!o.robe, cape: !!o.cape, fem, bulky: !!o.bulky, thin: !!o.thin, kind, hsF };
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
