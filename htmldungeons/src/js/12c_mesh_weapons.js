// Waffenmodelle als echte Meshes (Paket „weapons“): Kern – Farben, Varianten, Zwischenspeicher, Formhelfer, Schmuck.
// Handkoordinaten: Griff am Ursprung, Klinge/Kopf entlang +Z, Schneiden-/Silhouettenebene XZ (dünn entlang Y),
// damit Waffen aus der Schrägsicht von oben gut lesbar sind. Bögen: Wurfarme entlang ±Y, Pfeilrichtung +Z, Sehne bei -Z.
// Schild: Vorderseite zeigt nach +Z. Fackel: Schaft schräg nach oben (+Y/+Z).
//
// Schnittstelle:
//   weaponMeshParts(art, col) -> [mx(meshId)]   (von weaponBoxes in 07c_weapons.js genutzt; zwischengespeichert)
//   WPN.meshId(art, col) -> Mesh-ID              (z. B. für Waffenständer/Deko: R.pushMeshAt(WPN.meshId('axt', {variant: 2}), …))
//   Fertige Standard-Meshes: wpn_<art>_<0..3> (Standardfarben), Geschosse: proj_* (siehe 12c_mesh_weapons_u.js, PROJ_MESH).
// Varianten: Definition.variant (0..3) > Stichwort im Namen > Hash(ID). Einzigartige Waffen: Sondermodell (WPN.uniques[id])
// oder reich verzierte, deterministische Sondervariante aus Art + Hash(id) mit Thema (Feuer, Frost, Sturm, …).

const WPN = {
  kinds: ['schwert', 'axt', 'hammer', 'dolche', 'speer', 'sense', 'stab', 'klauen', 'keule', 'faust', 'bogen', 'armbrust', 'langbogen', 'schild', 'fackel'],
  cache: new Map(), // Schlüssel -> Teileliste (mx)
  B: {},            // Baufunktionen je Art: (m, P, v, A) => void
  uniques: {},      // Sondermodelle je Waffen-ID: (m, P, A) => void
  glowDef: { stab: '#7fdcff', fackel: '#ffa040', klauen: '#d8e4ee' },
  built: {},        // Mesh-ID -> Dreiecke (Diagnose)
};

// ---------- Farben & Zufall ----------
function wpnHash(s) { s = String(s); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const wcMix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const wcMul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const wcLift = (a, t) => wcMix(a, [1, 1, 1], t);
function wcHue(c) { const mx0 = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), d = mx0 - mn; if (d < 1e-4) return { h: 0, s: 0, l: mx0 }; let h; if (mx0 === c[0]) h = ((c[1] - c[2]) / d + 6) % 6; else if (mx0 === c[1]) h = (c[2] - c[0]) / d + 2; else h = (c[0] - c[1]) / d + 4; return { h: h / 6, s: d / (mx0 || 1), l: mx0 }; }

// Palette aus col (metal, wood, acc, glow, em)
function wpnPal(kind, col) {
  const metal = hexRGB(col.metal || '#cfd6de'), wood = hexRGB(col.wood || '#6b4a2b'), acc = hexRGB(col.acc || '#e0b040');
  const glowGiven = !!col.glow;
  const glow = hexRGB(col.glow || WPN.glowDef[kind] || col.metal || '#cfd6de');
  const em = +col.em || 0;
  const accH = wcHue(acc);
  return {
    kind, metal, wood, acc, glow, em, glowGiven,
    edge: wcMul(wcLift(metal, 0.4), 1.08), // geschliffene Schneide
    dark: wcMul(metal, 0.52),             // dunkle Metallteile
    iron: wcMix(metal, [0.3, 0.31, 0.34], 0.6), // Beschläge, Nieten
    leather: wcMix(wood, [0.19, 0.1, 0.06], 0.6),
    wrap: wcMix(acc, [0.32, 0.14, 0.08], 0.55), // farbige Griffwicklung
    woodL: wcMul(wcLift(wood, 0.12), 1.1),
    woodD: wcMul(wood, 0.68),
    goldMat: accH.s > 0.35 && accH.h > 0.07 && accH.h < 0.19 ? 'gold' : 'metal',
    bone: [0.92, 0.88, 0.76],
    gem: glowGiven ? glow : [0.92, 0.16, 0.2],
    gemEm: glowGiven ? 0.9 + em : 0.35,
    glowEm: 1.2 + em,
    string: [0.94, 0.91, 0.84],
    unique: false, theme: null, h: 1, seed: 1,
  };
}

// ---------- Varianten-Stichworte (Name/ID der Definition) ----------
const WPN_VARKEY = {
  schwert: [/kurz|gladius|dienst/, /breit|groß|gross|zweihand|bastard|lang|ritter/, /säbel|saebel|krumm|sichel|katana|wüsten|wuesten|ost/, /rune|edel|könig|koenig|heilig|licht|kristall/],
  axt: [/beil|hand|wurf/, /doppel|streit|krieg|zwei/, /bart|nord|fels|holzfäll|holzfaell/, /rune|sichel|mond|kristall/],
  hammer: [/schmied|werk/, /kriegs|streit|picke|pick/, /stein|fels|groß|gross|riesen|klotz/, /rune|donner|sturm|stern/],
  dolche: [/zwilling|dolch|kurz/, /krumm|sichel|kralle|haken/, /stilett|nadel|zahn|gift|parier/, /rune|kristall|schatten|seelen/],
  speer: [/jagd|wurf/, /flügel|fluegel|krieg|wacht/, /dreizack|gabel|fisch|zack/, /lanze|rune|hellebard|glefe|sichel/],
  sense: [/ernte|bauer|feld/, /doppel|zwilling/, /seele|tod|schatten|grab|geist/, /mond|sichel|kristall|stern/],
  stab: [/wander|hirt|pilger|kampf/, /kristall|prisma|juwel/, /wurzel|druid|natur|rank|wald|moor|sumpf/, /rune|stern|mond|erz|könig|koenig/],
  klauen: [/eisen|stahl/, /knochen|bestie|wolf|bär|baer|tier/, /sichel|haken|krumm/, /kristall|rune|geist/],
  keule: [/holz|knüppel|knueppel|ast/, /stachel|nagel|dorn/, /kolben|flansch|streit/, /morgen|stern|knochen/],
  faust: [/band|wickel|binde/, /eisen|panzer|stahl/, /bär|baer|tatze|kralle|pranke/, /rune|glut|stern|kristall/],
  bogen: [/jagd|alt|kurz|einfach/, /reflex|horn|sehnen|schwung/, /jäger|jaeger|verbund|schütz|schuetz|eisen|krieg/, /rune|elfen|mond|wind|stern/],
  langbogen: [/eibe|lang|alt/, /horn|reflex/, /krieg|wacht|schütz|schuetz/, /rune|mond|stern|elfen/],
  armbrust: [/leicht|jagd|hand/, /schwer|winde|belager/, /repetier|schnell|mehrfach|salve/, /rune|harpun|kristall|zier/],
  schild: [/rund|holz|buckler|faust/, /wappen|ritter|heraldik|wacht/, /turm|wand|bollwerk|pavese/, /dorn|stachel|rune|kristall/],
  fackel: [/fackel|holz|einfach/, /eisen|korb|wacht/, /knochen|schädel|schaedel/, /kristall|geist|magie|irr/],
};
// Themen für einzigartige Waffen (Schmuck)
const WPN_THEMES = [
  ['frost', /frost|eis|schnee|kälte|kaelte|winter|gletscher|reif|polar/],
  ['sturm', /sturm|blitz|donner|gewitter|funkenflug|orkan|wind|himmelsriss/],
  ['feuer', /feuer|flamm|glut|brand|lava|asche|phönix|phoenix|drachen|inferno|hitze|sonne|esse/],
  ['gift', /gift|moor|sumpf|säure|saeure|pest|seuche|schleim|toxin|nessel|faul/],
  ['natur', /natur|wald|dorn|rank|blatt|wurzel|blüte|bluete|moos|hain|eiche|auen|bienen|wild/],
  ['schatten', /schatten|nacht|seele|tod|fluch|finster|dunkel|leere|grab|geist|nebel|verderb|morvaine/],
  ['licht', /licht|heilig|stern|mond|morgen|dämmer|daemmer|strahl|segen|himmel|engel|glanz/],
  ['kristall', /kristall|prisma|juwel|edelstein|glas|spiegel|echo|regenbogen/],
  ['knochen', /knochen|schädel|schaedel|gebein|skelett|zahn|fang/],
];
function wpnThemeOf(text, P) {
  const s = (text || '').toLowerCase();
  for (const [t, re] of WPN_THEMES) if (re.test(s)) return t;
  if (!P.glowGiven && !P.em) return ['arkan', 'licht', 'kristall', 'feuer'][P.h % 4];
  const c = wcHue(P.glow);
  if (c.s < 0.18) return c.l > 0.7 ? 'licht' : 'schatten';
  const h = c.h;
  if (h < 0.09 || h > 0.95) return 'feuer';
  if (h < 0.17) return 'licht';
  if (h < 0.25) return 'gift';
  if (h < 0.45) return 'natur';
  if (h < 0.6) return 'frost';
  if (h < 0.7) return 'sturm';
  if (h < 0.8) return 'arkan';
  return 'schatten';
}
function wpnDef(id) {
  if (!id || typeof DB === 'undefined') return null;
  return (DB.melee && DB.melee[id]) || (DB.ranged && DB.ranged[id]) || null;
}
function wpnVariantOf(kind, col, def) {
  if (def && typeof def.variant === 'number') return ((def.variant % 4) + 4) % 4;
  if (!def && typeof col.variant === 'number' && (col.variant || !col.id)) return ((col.variant % 4) + 4) % 4;
  const keys = WPN_VARKEY[kind];
  const text = ((def && def.name) || '') + ' ' + (col.id || '');
  if (keys && text.trim()) { const s = text.toLowerCase(); for (let i = 0; i < 4; i++) if (keys[i].test(s)) return i; }
  if (col.id) return wpnHash(col.id + kind) % 4;
  return wpnHash([col.metal, col.wood, col.acc, col.glow, col.em].join('|')) % 4;
}

// Mesh-ID für eine Waffe bestimmen und (einmalig) registrieren
WPN.meshId = function (kind, col = {}) {
  if (!WPN.B[kind]) return null;
  const def = wpnDef(col.id);
  const v = wpnVariantOf(kind, col, def);
  const uniq = !!(def && def.unique) || !!col.unique;
  const special = uniq && col.id && WPN.uniques[col.id] ? col.id : null;
  const ck = wpnHash([col.metal, col.wood, col.acc, col.glow, col.em].join('|')).toString(36);
  const id = 'wpn_' + kind + '_' + v + (uniq ? '_u' + (special ? '_' + special : '_' + wpnHash(col.id || ck).toString(36)) : '') + '_' + ck;
  if (!MESHES[id]) {
    const P = wpnPal(kind, col);
    if (uniq) {
      P.unique = true; P.h = wpnHash(col.id || ck); P.seed = P.h % 997 + 1;
      P.theme = col.theme || wpnThemeOf(((def && def.name) || '') + ' ' + (col.id || '') + ' ' + ((def && def.desc) || ''), P);
      P.special = special;
      P.runeCol = wcMul(wcLift(P.glowGiven ? P.glow : P.acc, 0.35), 1.15);
      P.runeEm = Math.max(1.3, P.em + 1.1);
      if (!P.glowGiven) { P.gem = P.theme === 'frost' ? [0.5, 0.85, 1] : P.theme === 'natur' ? [0.4, 0.95, 0.4] : P.theme === 'schatten' ? [0.75, 0.35, 1] : P.theme === 'gift' ? [0.6, 1, 0.3] : [1, 0.55, 0.2]; }
      P.gemEm = Math.max(1.1, P.em + 0.9);
    } else P.seed = (wpnHash(id) % 997) + 1;
    regMesh(id, (m) => wpnBuild(m, kind, v, P));
  }
  return id;
};
function wpnBuild(m, kind, v, P) {
  const A = { gems: [], runes: [], focus: null, wrap: null, tips: [] };
  const fn = P.special ? WPN.uniques[P.special] : WPN.B[kind];
  m.uvs(2.2);
  if (P.special) fn(m, P, A); else fn(m, P, v, A);
  if (P.unique && !P.special) wpnOrnament(m, P, A);
  m.jitter(0.03, P.seed);
}
// Teileliste für weaponBoxes (zwischengespeichert, wird pro Bild ggf. mehrfach abgefragt)
function weaponMeshParts(kind, col = {}) {
  const key = kind + '|' + (col.variant ?? '') + '|' + (col.id || '') + '|' + (col.metal || '') + '|' + (col.wood || '') + '|' + (col.acc || '') + '|' + (col.glow || '') + '|' + (col.em || 0) + '|' + (col.unique ? 1 : 0) + '|' + (col.theme || '');
  let parts = WPN.cache.get(key);
  if (parts !== undefined) return parts;
  const id = WPN.meshId(kind, col);
  parts = id ? [mx(id)] : null;
  WPN.cache.set(key, parts);
  return parts;
}

// ---------- Formhelfer (lokale Koordinaten; respektieren den Transformationsstapel von m) ----------
// Dreieck mit Farbe und Leuchten je Ecke, flache Normale, UV planar nach Hauptachse
function wTri(m, a, b, c, ca, cb, cc, ea, eb, ec) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * nx + ny * ny + nz * nz < 1e-14) return;
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  const uv = az >= ax && az >= ay ? (p) => [p[0], p[1]] : ay >= ax ? (p) => [p[0], p[2]] : (p) => [p[2], p[1]];
  m.triFlat(a, b, c, uv(a), uv(b), uv(c), ca || cb || cc ? [ca || m.col, cb || m.col, cc || m.col] : null);
  const C = m.C, i = C.length - 12, e0 = ea ?? m.em;
  C[i + 3] = e0; C[i + 7] = eb ?? e0; C[i + 11] = ec ?? e0;
}
// Dreieck, dessen Normale in Richtung dir zeigt
function wTriO(m, a, b, c, dir, ca, cb, cc, ea, eb, ec) {
  const n = V3.cross(V3.sub(b, a), V3.sub(c, a));
  if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) wTri(m, a, c, b, ca, cc, cb, ea, ec, eb);
  else wTri(m, a, b, c, ca, cb, cc, ea, eb, ec);
}
// Loft: Querschnitte (gegen den Uhrzeigersinn in XY) entlang Z. secs: [{z, x?, y?, pts:[[x,y]..], c|cs, e|es}]
function wLoft(m, secs, o = {}) {
  const n = secs[0].pts.length;
  const P = (s, i) => { const p = s.pts[i % n]; return [p[0] + (s.x || 0), p[1] + (s.y || 0), s.z]; };
  const C = (s, i) => (s.cs ? s.cs[i % n] : s.c);
  const E = (s, i) => (s.es ? s.es[i % n] : s.e);
  for (let k = 0; k < secs.length - 1; k++) {
    const A = secs[k], B = secs[k + 1];
    for (let i = 0; i < n; i++) {
      const a = P(A, i), b = P(A, i + 1), c = P(B, i + 1), d = P(B, i);
      wTri(m, a, b, c, C(A, i), C(A, i + 1), C(B, i + 1), E(A, i), E(A, i + 1), E(B, i + 1));
      wTri(m, a, c, d, C(A, i), C(B, i + 1), C(B, i), E(A, i), E(B, i + 1), E(B, i));
    }
  }
  const cap = (s, sg) => {
    let cx = 0, cy = 0; for (const p of s.pts) { cx += p[0] / n; cy += p[1] / n; }
    const c = [cx + (s.x || 0), cy + (s.y || 0), s.z];
    for (let i = 0; i < n; i++) wTriO(m, c, P(s, i), P(s, i + 1), [0, 0, sg], C(s, i), C(s, i), C(s, i + 1), E(s, i), E(s, i), E(s, i + 1));
  };
  if (o.cap0) cap(secs[0], -1);
  if (o.cap1) cap(secs[secs.length - 1], 1);
}
// Klinge entlang +Z (Breite X, Dicke Y). o: {z0, len, w(t), th(t), sec:'hex'|'dia'|'fuller'|'single', bend(t)->x, n, col, edge, spine, fuller:[t0,t1], gCol, gEm, em, edgeEm, bev}
function wBlade(m, o) {
  const n = o.n || 10, secs = [];
  const C = o.col, E = o.edge || o.col, S = o.spine || o.col, em = o.em || 0, ee = o.edgeEm ?? em;
  for (let k = 0; k <= n; k++) {
    const t = k / n, w = Math.max(0, o.w(t)), h = Math.max(0, (o.th ? o.th(t) : 0.034 * (1 - t * 0.5)) / 2);
    const x = o.bend ? o.bend(t) : 0, z = o.z0 + o.len * t, b = Math.min(w * (o.bev || 0.28), 0.03);
    let pts, cs, es;
    if (o.sec === 'dia') { pts = [[w / 2, 0], [0, h], [-w / 2, 0], [0, -h]]; cs = [E, C, E, C]; es = [ee, em, ee, em]; }
    else if (o.sec === 'single') { pts = [[w / 2, 0], [w / 2 - b * 1.6, h], [-w / 2, h * 0.8], [-w / 2, -h * 0.8], [w / 2 - b * 1.6, -h]]; cs = [E, C, S, S, C]; es = [ee, em, em, em, em]; }
    else if (o.sec === 'fuller') {
      const f = o.fuller || [0.05, 0.6];
      const fk = t >= f[0] && t <= f[1] ? Math.min(1, Math.min(t - f[0], f[1] - t) / 0.07 + 0.15) : 0;
      const g = w * 0.18, gd = h * 0.62 * Math.min(1, fk), G = o.gCol || wcMul(C, 0.68), ge = lerp(em, o.gEm ?? em, Math.min(1, fk));
      pts = [[w / 2, 0], [w / 2 - b, h], [g, h], [0, h - gd], [-g, h], [-w / 2 + b, h], [-w / 2, 0], [-w / 2 + b, -h], [-g, -h], [0, -h + gd], [g, -h], [w / 2 - b, -h]];
      cs = [E, C, C, fk > 0 ? G : C, C, C, E, C, C, fk > 0 ? G : C, C, C]; es = [ee, em, em, ge, em, em, ee, em, em, ge, em, em];
    } else { pts = [[w / 2, 0], [w / 2 - b, h], [-w / 2 + b, h], [-w / 2, 0], [-w / 2 + b, -h], [w / 2 - b, -h]]; cs = [E, C, C, E, C, C]; es = [ee, em, em, ee, em, em]; }
    secs.push({ z, x, y: o.bendY ? o.bendY(t) : 0, pts, cs, es });
  }
  wLoft(m, secs, { cap0: true });
}
// Platte in der XZ-Ebene (Dicke Y) mit geschliffener Kante.
// pts: Umriss [[x,z],..] (von c aus sternförmig), c: [x,z] Fächermitte. o: {th, edge (Zahl|Array|fn(i)), bev (Zahl|Array|fn(i)), col, edgeCol (Farbe|fn(i)), em, edgeEm, y}
function wSlab(m, pts, c, o) {
  const n = pts.length, th = o.th, y0 = o.y || 0;
  const ed =(i) => (typeof o.edge === 'function' ? o.edge(i) : Array.isArray(o.edge) ? o.edge[i] : (o.edge ?? th * 0.25));
  const bv = (i) => (typeof o.bev === 'function' ? o.bev(i) : Array.isArray(o.bev) ? o.bev[i] : (o.bev ?? 0.03));
  const C0 = o.col, ce = (i) => (typeof o.edgeCol === 'function' ? o.edgeCol(i) : (o.edgeCol || C0));
  const em = o.em || 0, ee = (i) => (typeof o.edgeEm === 'function' ? o.edgeEm(i) : (o.edgeEm ?? em));
  const inner = pts.map((p, i) => { const dx = c[0] - p[0], dz = c[1] - p[1], L = Math.hypot(dx, dz) || 1, k = Math.min(bv(i), L * 0.85) / L; return [p[0] + dx * k, p[1] + dz * k]; });
  const T = th / 2;
  for (const sg of [1, -1]) {
    const up = [0, sg, 0], cc = [c[0], y0 + sg * T, c[1]];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = inner[i], b = inner[j], A = pts[i], B = pts[j];
      const ia = [a[0], y0 + sg * T, a[1]], ib = [b[0], y0 + sg * T, b[1]];
      const oa = [A[0], y0 + sg * ed(i) / 2, A[1]], ob = [B[0], y0 + sg * ed(j) / 2, B[1]];
      wTriO(m, cc, ia, ib, up, C0, C0, C0, em, em, em);
      wTriO(m, ia, oa, ob, up, C0, ce(i), ce(j), em, ee(i), ee(j));
      wTriO(m, ia, ob, ib, up, C0, ce(j), C0, em, ee(j), em);
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = pts[i], B = pts[j], hi = ed(i) / 2, hj = ed(j) / 2;
    if (hi + hj < 0.002) continue;
    const out = [(A[0] + B[0]) / 2 - c[0], 0, (A[1] + B[1]) / 2 - c[1]];
    wTriO(m, [A[0], y0 + hi, A[1]], [B[0], y0 + hj, B[1]], [B[0], y0 - hj, B[1]], out, ce(i), ce(j), ce(j), ee(i), ee(j), ee(j));
    wTriO(m, [A[0], y0 + hi, A[1]], [B[0], y0 - hj, B[1]], [A[0], y0 - hi, A[1]], out, ce(i), ce(j), ce(i), ee(i), ee(j), ee(i));
  }
}
// Sichel-/Bandklinge in der XZ-Ebene: inner (Rücken, dick) und outer (Schneide, dünn) sind gleich lange Polylinien [[x,z],..].
// o: {th (Zahl|fn(i)), edge (Schneidendicke), f (Anteil flacher Teil 0..1), col, spine, edgeCol, em, edgeEm, y}
function wCrescent(m, inner, outer, o) {
  const n = inner.length, y0 = o.y || 0, f = o.f ?? 0.55;
  const thI = (i) => (typeof o.th === 'function' ? o.th(i) : o.th) / 2, thO = (i) => (typeof o.edge === 'function' ? o.edge(i) : (o.edge ?? 0.006)) / 2;
  const C = o.col, S = o.spine || o.col, E = o.edgeCol || o.col, em = o.em || 0, ee = o.edgeEm ?? em;
  const M = inner.map((p, i) => [lerp(p[0], outer[i][0], f), lerp(p[1], outer[i][1], f)]);
  const P3 = (p, y) => [p[0], y0 + y, p[1]];
  for (const sg of [1, -1]) {
    const up = [0, sg, 0];
    for (let i = 0; i < n - 1; i++) {
      const j = i + 1;
      const a = P3(inner[i], sg * thI(i)), b = P3(inner[j], sg * thI(j)), c = P3(M[j], sg * thI(j)), d = P3(M[i], sg * thI(i));
      wTriO(m, a, b, c, up, S, S, C, em, em, em); wTriO(m, a, c, d, up, S, C, C, em, em, em);
      const e = P3(outer[j], sg * thO(j)), g = P3(outer[i], sg * thO(i));
      wTriO(m, d, c, e, up, C, C, E, em, em, ee); wTriO(m, d, e, g, up, C, E, E, em, ee, ee);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const j = i + 1;
    const out = [inner[i][0] - M[i][0], 0, inner[i][1] - M[i][1]];
    wTriO(m, P3(inner[i], thI(i)), P3(inner[j], thI(j)), P3(inner[j], -thI(j)), out, S, S, S, em, em, em);
    wTriO(m, P3(inner[i], thI(i)), P3(inner[j], -thI(j)), P3(inner[i], -thI(i)), out, S, S, S, em, em, em);
    if (thO(i) + thO(j) > 0.002) {
      const out2 = [outer[i][0] - M[i][0], 0, outer[i][1] - M[i][1]];
      wTriO(m, P3(outer[i], thO(i)), P3(outer[j], thO(j)), P3(outer[j], -thO(j)), out2, E, E, E, ee, ee, ee);
      wTriO(m, P3(outer[i], thO(i)), P3(outer[j], -thO(j)), P3(outer[i], -thO(i)), out2, E, E, E, ee, ee, ee);
    }
  }
  for (const [i, j] of [[0, 1], [n - 1, n - 2]]) {
    const dir = [inner[i][0] - inner[j][0] + outer[i][0] - outer[j][0], 0, inner[i][1] - inner[j][1] + outer[i][1] - outer[j][1]];
    const q = [P3(inner[i], thI(i)), P3(M[i], thI(i)), P3(outer[i], thO(i)), P3(outer[i], -thO(i)), P3(M[i], -thI(i)), P3(inner[i], -thI(i))];
    for (let k = 1; k < 5; k++) wTriO(m, q[0], q[k], q[k + 1], dir, S, C, C, em, em, em);
  }
}
// Zylinder/Drehkörper entlang Z
function zCyl(m, z0, z1, r0, r1, seg = 8, o = {}) { m.save().t(0, 0, z0).rx(Math.PI / 2); m.cyl(r0, r1, z1 - z0, seg, o); m.restore(); }
function zLathe(m, z0, prof, seg = 8) { m.save().t(0, 0, z0).rx(Math.PI / 2); m.lathe(prof, seg); m.restore(); } // prof: [[r, dz], ..]
function zRing(m, z, R, r, seg = 10, side = 4) { m.save().t(0, 0, z).rx(Math.PI / 2); m.torus(R, r, seg, side); m.restore(); }
function wSph(m, p, r, o = {}) { m.save().t(p[0], p[1], p[2]); if (o.s) m.s(o.s[0], o.s[1], o.s[2]); m.sphere(r, Object.assign({ seg: 8, rings: 5 }, o)); m.restore(); }
// lokale Y-Achse in Richtung dir drehen (für Formen entlang Y)
function wAlignY(m, dir) { const d = V3.norm(dir); m.ry(Math.atan2(d[0], d[2])); m.rx(Math.acos(clamp(d[1], -1, 1))); return m; }
// Griff mit Wicklungsrillen entlang Z
function wGrip(m, z0, z1, r, col, mat = 'leather', ridges = 5, seg = 7) {
  m.save().color(col).mat(mat);
  const prof = [[r * 0.92, 0]]; const L = z1 - z0;
  for (let i = 0; i < ridges; i++) { const a = (i + 0.25) / ridges * L, b = (i + 0.75) / ridges * L; prof.push([r * 1.08, a], [r * 0.96, b]); }
  prof.push([r * 0.92, L]);
  zLathe(m, z0, prof, seg);
  m.restore();
}
// Edelstein (Brillantschliff), Achse +Y (axis 'z' | 'x' | 'y' | Vektor)
function wGem(m, p, r, h, col, em = 0.8, o = {}) {
  const seg = o.seg || 6;
  m.save().t(p[0], p[1], p[2]);
  if (o.axis === 'z') m.rx(Math.PI / 2); else if (o.axis === '-z') m.rx(-Math.PI / 2); else if (o.axis === 'x') m.rz(-Math.PI / 2); else if (o.axis === '-x') m.rz(Math.PI / 2); else if (o.axis === '-y') m.rx(Math.PI); else if (Array.isArray(o.axis)) wAlignY(m, o.axis);
  if (o.s) m.s(o.s[0], o.s[1], o.s[2]);
  const top = wcMul(wcLift(col, 0.45), 1.15), mid = col, low = wcMul(col, 0.6), tr = r * 0.55, ty = h * 0.42;
  const ring = (rr, y, off = 0) => { const a = []; for (let i = 0; i < seg; i++) { const t = (i + off) / seg * TAU; a.push([Math.cos(t) * rr, y, Math.sin(t) * rr]); } return a; };
  const G = ring(r, 0), Tt = ring(tr, ty, 0.5);
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    wTriO(m, [0, ty, 0], Tt[i], Tt[j], [0, 1, 0], top, top, top, em * 1.25, em * 1.25, em * 1.25);
    wTriO(m, G[i], G[j], Tt[i], [G[i][0] + G[j][0], 0.5, G[i][2] + G[j][2]], mid, mid, top, em, em, em * 1.2);
    wTriO(m, G[j], Tt[j], Tt[i], [G[j][0] + Tt[i][0], 0.7, G[j][2] + Tt[i][2]], mid, top, top, em, em * 1.2, em * 1.2);
    wTriO(m, [0, -h, 0], G[j], G[i], [G[i][0] + G[j][0], -0.6, G[i][2] + G[j][2]], low, mid, mid, em * 0.8, em, em);
  }
  m.restore();
}
// Niete/Knauf-Halbkugel (Achse +Y oder wie bei wGem)
function wStud(m, p, r, col, o = {}) {
  m.save().t(p[0], p[1], p[2]);
  if (o.axis === 'z') m.rx(Math.PI / 2); else if (o.axis === '-z') m.rx(-Math.PI / 2); else if (o.axis === 'x') m.rz(-Math.PI / 2); else if (o.axis === '-x') m.rz(Math.PI / 2); else if (o.axis === '-y') m.rx(Math.PI); else if (Array.isArray(o.axis)) wAlignY(m, o.axis);
  m.color(col).mat(o.mat || 'metal');
  if (o.em !== undefined) m.emissive(o.em);
  m.lathe([[r, -r * 0.2], [r * 0.95, r * 0.25], [r * 0.6, r * 0.62], [0.0001, r * 0.75]], o.seg || 6);
  m.restore();
}
// Kegelstachel entlang dir
function wSpike(m, p, dir, len, r, col, o = {}) {
  m.save().t(p[0], p[1], p[2]); wAlignY(m, dir); m.color(col).mat(o.mat || 'metal'); if (o.em !== undefined) m.emissive(o.em);
  m.cyl(r, 0.0001, len, o.seg || 5, { caps: false }); m.restore();
}
// Leuchtrunen: Glyphen entlang a->b auf einer Fläche mit Normale nrm
const WPN_RUNES = [
  [[0, -0.5, 0, 0.5], [0, 0.5, 0.36, 0.18], [0, 0.12, 0.36, -0.18]], [[0, -0.5, 0, 0.5], [-0.34, 0.16, 0, 0.5], [0.34, 0.16, 0, 0.5]],
  [[-0.3, -0.5, 0.3, 0.5], [0.3, -0.5, -0.3, 0.5]], [[-0.3, -0.5, -0.3, 0.5], [0.3, -0.5, 0.3, 0.5], [-0.3, 0.5, 0.3, -0.5]],
  [[0.32, 0.5, -0.3, 0], [-0.3, 0, 0.32, -0.5]], [[0, -0.5, 0, 0.5], [0, 0, 0.32, 0.34], [0, 0, -0.32, 0.34]],
  [[0, -0.5, 0, 0.5], [-0.3, -0.1, 0.3, 0.25]], [[-0.3, 0.5, 0, -0.5], [0, -0.5, 0.3, 0.5], [-0.18, 0, 0.18, 0]],
  [[0, -0.5, 0, 0.5], [0, 0.5, 0.32, 0.25], [0.32, 0.25, 0, 0]], [[-0.32, 0.3, 0.32, -0.3], [-0.32, -0.3, 0.32, 0.3], [0, -0.5, 0, 0.5]],
];
function wRunes(m, a, b, nrm, size, col, em, seed = 1, o = {}) {
  const d = V3.sub(b, a), L = Math.hypot(d[0], d[1], d[2]); if (L < size * 0.6) return;
  const u = V3.scale(d, 1 / L), n = V3.norm(nrm), v = V3.norm(V3.cross(n, u)), lift = o.lift ?? 0.0025;
  const cnt = Math.max(1, Math.floor(L / (size * 1.15))), step = L / cnt, th = size * (o.thick || 0.14);
  for (let g = 0; g < cnt; g++) {
    const rune = WPN_RUNES[Math.floor(hash3(g, seed, 7) * WPN_RUNES.length)];
    const c0 = V3.add(a, V3.add(V3.scale(u, (g + 0.5) * step), V3.scale(n, lift)));
    for (const s of rune) {
      // Glyphe steht quer zur Laufrichtung (Höhe entlang v, Breite entlang u)
      const P0 = V3.add(c0, V3.add(V3.scale(u, s[0] * size * 0.62), V3.scale(v, s[1] * size)));
      const P1 = V3.add(c0, V3.add(V3.scale(u, s[2] * size * 0.62), V3.scale(v, s[3] * size)));
      const sd = V3.scale(V3.norm(V3.cross(n, V3.sub(P1, P0))), th / 2);
      const q0 = V3.add(P0, sd), q1 = V3.sub(P0, sd), q2 = V3.sub(P1, sd), q3 = V3.add(P1, sd);
      wTriO(m, q0, q1, q2, n, col, col, col, em, em, em); wTriO(m, q0, q2, q3, n, col, col, col, em, em, em);
    }
  }
}
// Flamme entlang dir (zweischichtig, leuchtend, Spitze im Wind)
function wFlame(m, base, dir, len, r, outer, inner, o = {}) {
  const seg = o.seg || 7, w = o.wind ?? 0.6, emO = o.em ?? 1.7;
  const layer = (L, R, col, em, tw) => {
    const n0 = m.count;
    m.save().t(base[0], base[1], base[2]); wAlignY(m, dir); m.ry(tw).color(col).mat(o.mat ?? 'glow').emissive(em);
    m.lathe([[0.0001, -R * 0.35], [R * 0.75, L * 0.06], [R, L * 0.26], [R * 0.78, L * 0.5], [R * 0.4, L * 0.76], [0.0001, L]], seg);
    m.restore();
    const d = V3.norm(dir);
    for (let i = n0; i < m.count; i++) {
      const t = clamp(((m.P[i * 3] - base[0]) * d[0] + (m.P[i * 3 + 1] - base[1]) * d[1] + (m.P[i * 3 + 2] - base[2]) * d[2]) / L, 0, 1);
      m.X[i * 3 + 1] = t * t * w; m.C[i * 4 + 3] = em * (1.1 - t * 0.45);
    }
  };
  layer(len, r, outer, emO, 0);
  layer(len * 0.66, r * 0.55, inner, emO + 0.8, 0.4);
}
// Röhre mit Leuchten/Farbe (Wrapper)
function wTube(m, pts, r, seg, col, mat, o = {}) { m.save().color(col).mat(mat || 'metal'); if (o.em !== undefined) m.emissive(o.em); m.tube(pts, r, seg, o); m.restore(); }
// Schraubenlinie um die Z-Achse (Ranken, Zierdraht)
function wHelix(z0, z1, r, turns, n = 18, ph = 0) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, a = ph + t * turns * TAU; pts.push([Math.cos(a) * r, Math.sin(a) * r, lerp(z0, z1, t)]); } return pts; }
// Blatt (doppelseitige Karte mit Wind)
function wLeaf(m, p, dir, size, col, wind = 0.7) {
  m.save().t(p[0], p[1], p[2]); wAlignY(m, dir); m.color(col).mat('leaf').wind(wind);
  const s = size, pts = [[0, 0], [s * 0.32, s * 0.35], [s * 0.22, s * 0.75], [0, s], [-s * 0.22, s * 0.75], [-s * 0.32, s * 0.35]];
  const n0 = m.count, c2 = wcMul(wcLift(col, 0.15), 1.08);
  for (let i = 1; i < pts.length - 1; i++) { const a = pts[0], b = pts[i], c = pts[i + 1]; wTri(m, [a[0], a[1], 0], [b[0], b[1], 0.012 * Math.min(i, 5 - i)], [c[0], c[1], 0.012 * Math.min(i + 1, 4 - i)], col, c2, c2, 0, 0, 0); }
  for (let i = n0; i < m.count; i++) if (i % 3 === (n0 % 3)) m.X[i * 3 + 1] = wind * 0.2; // Blattansatz ruhiger
  m.restore();
}

// ---------- Schmuck für einzigartige Waffen (deterministisch aus Thema + Hash) ----------
// Ankerpunkte, die die Baufunktionen setzen: A.focus {p, dir, r}, A.wrap {z0, z1, r}, A.gems [{p, r, axis}], A.runes [{a, b, n, s}], A.tips [{p, dir}]
function wpnOrnament(m, P, A) {
  const R = RNG(P.h), th = P.theme, gl = P.glowGiven ? P.glow : P.gem;
  // Leuchtrunen
  let k = 0; for (const r of A.runes) wRunes(m, r.a, r.b, r.n, r.s, P.runeCol, P.runeEm, P.h % 1000 + k++);
  // Edelsteine in vorgesehenen Fassungen
  for (const g of A.gems) wGem(m, g.p, g.r, g.h || g.r * 0.85, P.gem, P.gemEm, { axis: g.axis || 'y', seg: 6 });
  // Zierdraht/Ranke um den Griff
  if (A.wrap) {
    const W = A.wrap;
    if (th === 'natur' || th === 'gift') {
      wTube(m, wHelix(W.z0, W.z1, W.r + 0.006, 2.2, 22, R() * TAU), 0.009, 5, th === 'gift' ? [0.35, 0.5, 0.18] : [0.25, 0.55, 0.2], 'bark');
    } else wTube(m, wHelix(W.z0, W.z1, W.r + 0.004, 3, 24, R() * TAU), 0.0055, 4, wcMul(P.acc, 1.1), P.goldMat, { em: th === 'licht' ? 0.4 : 0.1 });
  }
  const F = A.focus; if (!F) return;
  const d = V3.norm(F.dir || [0, 0, 1]);
  const side = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : V3.norm(V3.cross(d, [0, 1, 0]));
  const up = V3.norm(V3.cross(side, d));
  const around = (i, n, rr, tilt = 0.5) => { const a = (i + 0.5) / n * TAU + R() * 0.3; const ca = Math.cos(a), sa = Math.sin(a); const off = V3.add(V3.scale(side, ca * rr), V3.scale(up, sa * rr)); return { p: V3.add(F.p, off), dir: V3.norm(V3.add(V3.scale(V3.norm(off), 1 - tilt), V3.scale(d, tilt))) }; };
  const r0 = F.r || 0.1;
  switch (th) {
    case 'feuer': {
      for (let i = 0; i < 3; i++) { const q = around(i, 3, r0 * 0.75, 0.75); wFlame(m, q.p, q.dir, r0 * (0.9 + R() * 0.5), r0 * 0.22, [1, 0.42, 0.1], [1, 0.9, 0.45], { seg: 6, em: 1.6 }); }
      break;
    }
    case 'frost': {
      for (let i = 0; i < 5; i++) { const q = around(i, 5, r0 * 0.6, 0.35 + R() * 0.3); m.save().t(q.p[0], q.p[1], q.p[2]); wAlignY(m, q.dir); m.color([0.62, 0.88, 1]).mat('ice').emissive(0.35); m.crystal(r0 * 0.12, r0 * (0.7 + R() * 0.6), { seg: 5 }); m.restore(); }
      break;
    }
    case 'sturm': {
      for (let i = 0; i < 2; i++) {
        const q = around(i, 2, r0 * 0.7, 0.85), pts = [q.p]; let p = q.p;
        for (let s = 0; s < 4; s++) { p = V3.add(p, V3.add(V3.scale(q.dir, r0 * 0.45), V3.scale(side, (s % 2 ? -1 : 1) * r0 * 0.18))); pts.push(p); }
        wTube(m, pts, 0.011, 4, [0.75, 0.88, 1.2], 'glow', { em: 2.0 });
      }
      wSph(m, V3.add(F.p, V3.scale(up, r0 * 0.15)), r0 * 0.16, { seg: 6, rings: 4 });
      break;
    }
    case 'natur': {
      for (let i = 0; i < 5; i++) { const q = around(i, 5, r0 * 0.55, 0.3); wLeaf(m, q.p, q.dir, r0 * (0.6 + R() * 0.3), i % 2 ? [0.32, 0.68, 0.22] : [0.45, 0.78, 0.25], 0.6); }
      wSph(m, F.p, r0 * 0.12, { seg: 6, rings: 4 });
      break;
    }
    case 'schatten': {
      for (let i = 0; i < 4; i++) { const q = around(i, 4, r0 * 0.6, 0.45); const e = V3.add(q.p, V3.scale(q.dir, r0 * 1.1)), mid = V3.add(V3.lerp(q.p, e, 0.5), V3.scale(d, r0 * 0.25)); wTube(m, [q.p, mid, e], (t) => 0.022 * (1 - t) + 0.001, 5, [0.2, 0.14, 0.26], 'metal'); }
      wGem(m, F.p, r0 * 0.2, r0 * 0.18, [0.75, 0.35, 1], 1.6, { axis: 'y' });
      break;
    }
    case 'licht': {
      m.save().t(F.p[0], F.p[1], F.p[2]); wAlignY(m, d); m.color(wcMul(P.acc, 1.15)).mat(P.goldMat).emissive(0.6); m.torus(r0 * 0.95, 0.012, 14, 4); m.restore();
      for (let i = 0; i < 6; i++) { const q = around(i, 6, r0 * 0.95, 0); wSpike(m, q.p, q.dir, r0 * 0.35, 0.016, wcMul(P.acc, 1.1), { mat: P.goldMat, em: 0.5, seg: 4 }); }
      break;
    }
    case 'gift': {
      for (let i = 0; i < 3; i++) { const q = around(i, 3, r0 * 0.6, 0.2); wSph(m, V3.add(q.p, [0, -r0 * 0.15, 0]), r0 * 0.11, { seg: 6, rings: 4, s: [1, 1.5, 1] }); }
      for (let i = 0; i < 4; i++) { const q = around(i + 0.5, 4, r0 * 0.5, 0.5); wSpike(m, q.p, q.dir, r0 * 0.5, 0.018, [0.3, 0.42, 0.16], { mat: 'bark' }); }
      break;
    }
    case 'kristall': {
      for (let i = 0; i < 4; i++) { const q = around(i, 4, r0 * 0.5, 0.55); m.save().t(q.p[0], q.p[1], q.p[2]); wAlignY(m, q.dir); m.color(wcLift(gl, 0.2)).mat('crystal').emissive(0.9); m.crystal(r0 * 0.13, r0 * (0.6 + R() * 0.5), { seg: 6 }); m.restore(); }
      break;
    }
    case 'knochen': {
      for (let i = 0; i < 4; i++) { const q = around(i, 4, r0 * 0.6, 0.35); const e = V3.add(q.p, V3.scale(q.dir, r0 * 0.9)); wTube(m, [q.p, V3.lerp(q.p, e, 0.6), e], (t) => 0.024 * (1 - t * 0.8), 5, P.bone, 'bone'); }
      break;
    }
    default: { // arkan: zwei sich kreuzende Ringe + schwebender Stein
      for (let i = 0; i < 2; i++) { m.save().t(F.p[0], F.p[1], F.p[2]); wAlignY(m, d); m.rx(0.9 * (i ? 1 : -1)).color(wcMul(P.acc, 1.1)).mat(P.goldMat).emissive(0.3); m.torus(r0 * 0.85, 0.01, 14, 4); m.restore(); }
      wGem(m, F.p, r0 * 0.18, r0 * 0.2, gl, 1.5, { axis: d });
    }
  }
  // Spitzen-Glanz (z. B. leuchtende Spitzen an Stäben)
  for (const t of A.tips) wGem(m, t.p, 0.03, 0.04, gl, 1.4, { axis: t.dir, seg: 4 });
}
