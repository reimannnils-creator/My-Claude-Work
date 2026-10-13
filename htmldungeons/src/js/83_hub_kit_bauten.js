// Lager Lichtwacht – Gebäude-Baukasten: Fachwerkhäuser, Ältestenhaus, Schmiede, Gelehrtenturm, Marktstände, Kartenzelt,
// Leuchtfeuer, Windmühle, Stallungen, Brücke, Steg, Wachturm, Portalplatz.
// Ursprung: Mitte der Grundfläche am Boden, Vorderseite +z. Kollisionskern (Blöcke) = Grundfläche w x d in ganzen Metern,
// Putzwände liegen 5 cm außerhalb, damit die Kernblöcke vollständig verdeckt sind. Metadaten (Rauch, Lichter) in HUB_BAU.

HK.get = (id) => bakeInto.cache[id] || (bakeInto.cache[id] = buildMesh(id));
// Ein registriertes Mesh in den aktuellen Builder einfügen
HK.put = function (m, id, x, y, z, ry = 0, s = 1, tint = null) {
  const src = HK.get(id); if (!src) return m;
  m.save().t(x, y, z).ry(ry); if (Array.isArray(s)) m.s(s[0], s[1], s[2]); else if (s !== 1) m.s(s);
  m.add(src, tint); m.restore(); return m;
};
const HUB_BAU = {};
// Günstiger Fenster-Blumenkasten (viele Instanzen in Häusern)
regMesh('hub_blumenkasten_k', (m) => {
  HK.c(m, '#7a5232', 'plank'); HK.b(m, 0, 0, 0, 0.9, 0.18, 0.2);
  m.color('#4f9a3a', 0).mat('leaf'); for (let i = 0; i < 7; i++) { m.save().t(-0.36 + i * 0.12, 0.17, (i % 2 - 0.5) * 0.06).ry(i * 1.3); m.blade(0.1, 0.2, 0.08); m.restore(); }
  for (let i = 0; i < 6; i++) { HK.c(m, ['#ff5a6a', '#ffd040', '#ffffff', '#c870ff'][i % 4], 'leaf', 0.05); m.save().t(-0.3 + i * 0.12, 0.24 + (i % 2) * 0.05, (i % 3 - 1) * 0.04); m.sphere(0.05, { seg: 4, rings: 2 }); m.restore(); }
}); // id -> { w, d, core:[[x0,z0,x1,z1]...] lokal, rauch:[[x,y,z]], licht:[[x,y,z,r,cr,cg,cb]], glut:[[x,y,z]] }

// ---------- Fassadenteile ----------
HK.fenster = function (m, x, y, w, h, zf, o) {
  const lit = hash3(Math.round(x * 10), Math.round(y * 10), o.seed || 1) < (o.licht ?? 0.65);
  if (lit) HK.c(m, '#ffcf72', 'glow', o.em ?? 0.75); else HK.c(m, '#4a6680', 'smooth', 0.04);
  HK.b(m, x, y, zf - 0.01, w, h, 0.03);
  if (!lit) { HK.c(m, '#9ab8d0', -1, 0.08); m.save().t(x - w * 0.2, y + h * 0.62, zf + 0.008).rz(0.7); m.box(0.05, h * 0.5, 0.004); m.restore(); }
  HK.c(m, o.rahmen || '#3c281a', 'wood');
  HK.b(m, x, y - 0.075, zf + 0.04, w + 0.24, 0.075, 0.17);
  HK.b(m, x, y + h, zf + 0.02, w + 0.18, 0.09, 0.1);
  for (const s of [-1, 1]) HK.b(m, x + s * (w / 2 + 0.035), y, zf + 0.02, 0.07, h, 0.1);
  HK.b(m, x, y, zf + 0.01, 0.04, h, 0.05); HK.b(m, x, y + h * 0.56, zf + 0.01, w, 0.04, 0.05);
  if (o.laden) {
    const lc = o.laden;
    for (const s of [-1, 1]) {
      m.save().t(x + s * (w / 2 + 0.09), y, zf + 0.05).ry(-s * 0.32);
      HK.c(m, lc, 'plank'); HK.b(m, s * w / 4, 0, 0, w / 2, h, 0.04);
      HK.c(m, HK.shade(lc, 0.72), 'plank');
      for (const yy of [0.14, 0.78]) HK.b(m, s * w / 4, h * yy, 0.025, w / 2 - 0.05, 0.07, 0.02);
      HK.beamXY(m, s * 0.05, h * 0.22, s * (w / 2 - 0.05), h * 0.76, 0.025, 0.055, 0.02);
      HK.c(m, '#2a1a12', -1); m.save().t(s * w / 4, h * 0.47, 0.022).rz(Math.PI / 4); m.box(0.05, 0.05, 0.012); m.restore();
      m.restore();
    }
  }
  if (o.kasten && y > 0.6 && hash3(Math.round(x * 7), 3, o.seed || 1) < o.kasten) HK.put(m, 'hub_blumenkasten_k', x, y - 0.3, zf + 0.13, 0, [Math.max(0.6, (w + 0.15) / 0.9), 1, 1]);
};
HK.tuer = function (m, x, y0, w, h, zf, o) {
  HK.c(m, '#22150e', -1); HK.b(m, x, y0, zf - 0.01, w, h, 0.03);
  const n = Math.max(4, Math.round(w / 0.19)), dc = o.tuer || '#7a4a2a';
  for (let i = 0; i < n; i++) { HK.c(m, HK.shade(dc, 0.86 + hash3(i, 3, o.seed || 1) * 0.26), 'plank'); HK.b(m, x - w / 2 + (i + 0.5) * w / n, y0, zf + 0.012, w / n - 0.014, h - 0.05, 0.05); }
  HK.c(m, '#2e2a28', 'metal');
  for (const yy of [0.32, h - 0.48]) HK.b(m, x - w * 0.12, y0 + yy, zf + 0.045, w * 0.72, 0.065, 0.016);
  m.save().t(x + w * 0.3, y0 + h * 0.47, zf + 0.06).rx(Math.PI / 2); m.torus(0.06, 0.013, 8, 3); m.restore();
  HK.c(m, o.rahmen || '#3c281a', 'wood');
  for (const s of [-1, 1]) HK.b(m, x + s * (w / 2 + 0.06), y0, zf + 0.02, 0.12, h + 0.05, 0.13);
  HK.b(m, x, y0 + h, zf + 0.03, w + 0.36, 0.13, 0.15);
  HK.c(m, '#908b82', 'cobble'); HK.b(m, x, 0, zf + 0.32, w + 0.55, y0, 0.6, 0.04);
  if (o.vordach !== false) {
    const vw = w + 0.75;
    HK.c(m, o.dachCol || HUB_COL.ziegel, 'shingle'); m.save().t(x, y0 + h + 0.4, zf + 0.34).rx(0.45); m.box(vw, 0.07, 0.8, { bevel: 0.02 }); m.restore();
    HK.c(m, o.balken || HUB_COL.balken, 'wood');
    for (const s of [-1, 1]) HK.beam(m, [x + s * vw * 0.42, y0 + h - 0.2, zf + 0.04], [x + s * vw * 0.42, y0 + h + 0.32, zf + 0.62], 0.065);
  }
};
// Fachwerk einer Fläche: Fläche bei z = zf (schaut nach +z), x von -L/2..L/2, Geschoss von y0 bis y0+H.
// holes: [{k:'w', x, y, w, h} | {k:'d', x, w, h}] (y relativ zu y0)
HK.fachwerk = function (m, L, y0, H, zf, holes, o) {
  const t = 0.16, dp = 0.08, z = zf + dp / 2 - 0.015, r = RNG((o.seed || 1) * 31 + Math.round(L * 10) + Math.round(y0 * 7));
  HK.c(m, o.balken || HUB_COL.balken, 'wood');
  HK.b(m, 0, y0, z, L + 0.1, t, dp); HK.b(m, 0, y0 + H - t, z, L + 0.1, t, dp);
  const raw = [-L / 2 + t / 2, L / 2 - t / 2];
  for (const h of holes) raw.push(h.x - h.w / 2 - t / 2 - 0.05, h.x + h.w / 2 + t / 2 + 0.05);
  raw.sort((a, b) => a - b);
  const P = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const a = P[P.length - 1], b = raw[i]; if (b - a < t * 1.3) continue;
    const n = Math.floor((b - a) / 1.5); for (let k = 1; k <= n; k++) P.push(a + (b - a) * k / (n + 1));
    P.push(b);
  }
  for (const p of P) HK.b(m, p, y0 + t, z, t, H - 2 * t, dp);
  const yb = y0 + t, yt = y0 + H - t;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i] + t / 2, b = P[i + 1] - t / 2, mid = (a + b) / 2, bw = b - a;
    if (bw < 0.12) continue;
    const hole = holes.find((h) => h.x > a && h.x < b);
    if (hole) {
      if (hole.k === 'w') {
        const ys = y0 + hole.y, ye = ys + hole.h;
        HK.b(m, mid, ys - t - 0.04, z, bw + 0.02, t, dp);
        if (ye + 0.1 < yt - t) HK.b(m, mid, ye + 0.06, z, bw + 0.02, t * 0.9, dp);
        if (ys - t - 0.04 - yb > 0.38) { HK.beamXY(m, a + 0.04, yb, b - 0.04, ys - t - 0.04, z, t * 0.65, dp); HK.beamXY(m, a + 0.04, ys - t - 0.04, b - 0.04, yb, z, t * 0.65, dp); }
      } else if (y0 + hole.h + 0.1 < yt) HK.b(m, mid, y0 + hole.h + 0.08, z, bw + 0.02, t, dp);
    } else {
      const end = i === 0 || i === P.length - 2;
      if (end && bw > 0.45) {
        const outer = i === 0 ? a : b, inner = i === 0 ? b : a;
        HK.beamXY(m, outer, yb, inner, yb + (yt - yb) * 0.62, z, t * 0.8, dp);
        HK.b(m, mid, y0 + H * 0.66, z, bw + 0.02, t * 0.8, dp);
      } else if (bw > 0.55 && r() < 0.55) { HK.beamXY(m, a, yb, b, yt, z, t * 0.75, dp); HK.beamXY(m, a, yt, b, yb, z, t * 0.75, dp); }
      else HK.b(m, mid, y0 + H * 0.47, z, bw + 0.02, t * 0.8, dp);
    }
  }
  for (const h of holes) if (h.k === 'w') HK.fenster(m, h.x, y0 + h.y, h.w, h.h, zf, o); else HK.tuer(m, h.x, y0, h.w, h.h, zf, o);
};
// Fensterreihe automatisch: Länge L, Geschosshöhe H, Tür (x) optional
HK.loecher = function (L, H, erd, tuerX, o = {}) {
  const ww = o.fw || 0.72, wh = Math.min(1.05, H * 0.36), wy = erd ? Math.max(0.85, H * 0.36) : H * 0.3;
  const n = Math.max(1, Math.round((L - 0.3) / (o.abst || 1.65))), out = [];
  for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * L / n; if (tuerX !== undefined && Math.abs(x - tuerX) < 1.05) continue; out.push({ k: 'w', x, y: wy, w: ww, h: wh }); }
  if (tuerX !== undefined) out.push({ k: 'd', x: tuerX, w: 1.0, h: 2.05 });
  return out;
};
// Satteldach, First entlang x. o: len, d2 (halbe Tiefe an der Wand), y (Traufhöhe), k (Neigung), ov, ovx, typ ('stroh'|'ziegel'|'schiefer'), col, kamin [x,z]
HK.dach = function (m, o) {
  const a = Math.atan(o.k), d2 = o.d2, ov = o.ov ?? 0.45, yR = o.y + d2 * o.k, Lx = o.len + 2 * (o.ovx ?? 0.35);
  const run = d2 + ov, Ls = run / Math.cos(a) + 0.06, stroh = o.typ === 'stroh', T = stroh ? 0.4 : 0.13;
  const col = o.col || (stroh ? HUB_COL.stroh : o.typ === 'schiefer' ? HUB_COL.schiefer : HUB_COL.ziegel);
  const y0 = o.y - ov * o.k;
  for (const s of [-1, 1]) {
    const zm = s * run / 2, ym = (y0 + yR) / 2, ny = Math.cos(a), nz = s * Math.sin(a);
    m.save().t(0, ym + ny * T / 2, zm + nz * T / 2).rx(s * a);
    if (stroh) {
      HK.c(m, col, 'thatch'); m.box(Lx, T, Ls, { bevel: 0.13 });
      for (const f of [0.45]) { HK.c(m, HK.shade(col, 0.93 + f * 0.1), 'thatch'); m.save().t(0, T / 2 - 0.02, s * (Ls / 2 - Ls * f)); m.box(Lx + 0.05, 0.14, 0.34, { bevel: 0.06 }); m.restore(); }
      HK.c(m, HK.shade(col, 0.8), 'thatch'); m.save().t(0, -0.02, s * (Ls / 2 - 0.12)); m.box(Lx + 0.08, T + 0.08, 0.3, { bevel: 0.1 }); m.restore();
      if (o.moos) { HK.c(m, HUB_COL.moos, 'moss'); for (let i = 0; i < 3; i++) { const u = hash3(i, s, o.seed || 2); m.save().t((u - 0.5) * Lx * 0.8, T / 2, s * (Ls * (0.1 + hash3(s, i, 3) * 0.25))); m.sphere(0.35 + u * 0.25, { seg: 6, rings: 3, hemi: true, sy: 0.25, noise: 0.4, seed: i }); m.restore(); } }
    } else {
      HK.c(m, HK.shade(col, 0.6), 'wood'); m.box(Lx, T, Ls);
      const nr = Math.ceil(Ls / 0.36);
      for (let i = 0; i < nr; i++) {
        const zz = s * (Ls / 2 - (i + 0.5) * Ls / nr);
        HK.c(m, HK.shade(col, 0.86 + hash3(i, s, o.seed || 3) * 0.26), 'shingle');
        m.save().t(0, T / 2 + 0.035, zz).rx(-s * 0.075); m.box(Lx - 0.02, 0.055, Ls / nr + 0.09); m.restore();
      }
    }
    HK.c(m, o.ort || '#4a3020', 'wood');
    for (const sx of [-1, 1]) { m.save().t(sx * (Lx / 2 + 0.03), stroh ? -0.02 : 0.04, 0); m.box(0.07, T + (stroh ? 0.05 : 0.16), Ls + 0.04); m.restore(); }
    m.restore();
  }
  // First
  if (stroh) {
    HK.c(m, o.firstCol || '#8a7a46', 'thatch'); m.save().t(-Lx / 2 - 0.05, yR + T * 0.95, 0).rz(-Math.PI / 2); m.cyl(0.24, 0.24, Lx + 0.1, 8, { caps: true }); m.restore();
    HK.c(m, '#6a4a2a', 'wood');
    for (let x = -Lx / 2 + 0.35; x < Lx / 2 - 0.2; x += 0.55) for (const s of [-1, 1]) { m.save().t(x, yR + T + 0.12, 0).rx(s * 0.75); m.box(0.035, 0.03, 0.62); m.restore(); }
  } else {
    HK.c(m, HK.shade(col, 0.75), 'shingle'); m.save().t(-Lx / 2 - 0.04, yR + T + 0.07, 0).rz(-Math.PI / 2); m.cyl(0.12, 0.12, Lx + 0.08, 7, { caps: true }); m.restore();
  }
  // Giebelzier (gekreuzte Bretter)
  HK.c(m, o.ort || '#4a3020', 'wood');
  for (const sx of [-1, 1]) for (const s of [-1, 1]) { m.save().t(sx * (Lx / 2 + 0.03), yR + T * 0.6, 0).rx(s * (Math.PI / 2 - a)).t(0, 0.32, 0); m.box(0.06, 0.75, 0.13); m.restore(); }
  // Giebel (Putz + Fachwerk) an beiden Seiten
  const gh = d2 * o.k;
  for (const sx of [-1, 1]) {
    m.save().ry(sx * Math.PI / 2);
    const zf = o.len / 2;
    HK.c(m, o.putz || HUB_COL.putz[0], 'smooth'); m.save().t(0, o.y, zf - 0.05); m.extrude([[-d2, 0], [d2, 0], [0, gh]], 0.1); m.restore();
    HK.c(m, o.balken || HUB_COL.balken, 'wood');
    const z = zf + 0.03;
    const yc = o.y + gh * 0.42, wc = d2 * (1 - 0.42);
    HK.b(m, 0, o.y, z, 0.15, gh > 1.1 ? yc - o.y : gh - 0.1, 0.08);
    HK.b(m, 0, yc, z, wc * 2, 0.14, 0.08);
    for (const s of [-1, 1]) HK.beamXY(m, s * d2 * 0.75, o.y + 0.05, s * 0.12, yc, z, 0.12, 0.08);
    for (const s of [-1, 1]) HK.beamXY(m, s * (d2 - 0.05), o.y + 0.03, 0, yR - 0.05, z + 0.01, 0.17, 0.09);
    if (gh > 1.1) HK.fenster(m, 0, yc + 0.18, 0.42, Math.min(0.5, gh * 0.25), zf + 0.02, Object.assign({}, o, { laden: null, kasten: 0, licht: 0.8 }));
    m.restore();
  }
  // Schornstein
  if (o.kamin) {
    const [kx, kz] = o.kamin, top = yR + 0.85, yb = o.y - 0.4;
    HK.c(m, o.kaminCol || '#8a7d72', 'cobble'); HK.b(m, kx, yb, kz, 0.72, top - yb, 0.72, 0.05);
    HK.c(m, '#6e655e', 'stone'); HK.b(m, kx, top, kz, 0.9, 0.14, 0.9, 0.04);
    HK.c(m, '#a85a40', 'brick'); for (const s of [-1, 1]) { m.save().t(kx + s * 0.16, top + 0.14, kz); m.cyl(0.11, 0.09, 0.26, 7, { caps: false }); m.restore(); }
    HK.c(m, '#1e1816', -1); for (const s of [-1, 1]) { m.save().t(kx + s * 0.16, top + 0.38, kz); m.disc(0.09, 7); m.restore(); }
    return [kx, top + 0.45, kz];
  }
  return null;
};

// ---------- Fachwerkhaus ----------
// o: w, d, h1, h2, jetty, dach, dachCol, k, putz, putz2, balken, laden, tuerX, kamin [x,z], seed, kasten, moos, sockel
HK.haus = function (m, o) {
  const w = o.w, d = o.d, h1 = o.h1 || 3.15, h2 = o.h2 || 0, jt = h2 ? (o.jetty ?? 0.3) : 0, sock = 0.36;
  const putz = o.putz || HUB_COL.putz[0];
  HK.c(m, '#8e8980', 'cobble'); HK.b(m, 0, 0, 0, w + 0.3, sock + 0.04, d + 0.3, 0.06);
  if (o.steinEG) { HK.c(m, '#a29b8e', 'cobble'); HK.b(m, 0, sock, 0, w + 0.14, h1 - sock, d + 0.14, 0.04); }
  else { HK.c(m, putz, 'smooth'); HK.b(m, 0, sock, 0, w + 0.1, h1 - sock, d + 0.1); }
  if (h2) {
    HK.c(m, o.putz2 || putz, 'smooth'); HK.b(m, 0, h1, 0, w + 0.1, h2, d + 0.1 + 2 * jt);
    HK.c(m, o.balken || HUB_COL.balken, 'wood');
    for (const s of [-1, 1]) for (let x = -w / 2 + 0.2; x <= w / 2 - 0.15; x += 0.48) HK.b(m, x, h1 - 0.14, s * (d / 2 + 0.05 + jt / 2), 0.12, 0.15, jt + 0.06);
    HK.b(m, 0, h1 - 0.02, 0, w + 0.14, 0.16, d + 0.16 + 2 * jt);
  }
  const faces = [['v', 0, w, d], ['h', Math.PI, w, d], ['r', Math.PI / 2, d, w], ['l', -Math.PI / 2, d, w]];
  for (const [fn, ry, L, D] of faces) {
    m.save().ry(ry);
    // Läden und Blumenkästen nur an der Schauseite, Rückseite/Giebelseiten schlichter
    const fo = Object.assign({}, o, fn === 'v' ? {} : { laden: fn === 'h' ? null : o.laden, kasten: 0 });
    const holes1 = o.loecher1 && o.loecher1[fn] ? o.loecher1[fn] : HK.loecher(L, h1 - sock, true, fn === 'v' ? (o.tuerX ?? 0) : undefined, { abst: fn === 'v' ? 1.9 : fn === 'h' ? 2.3 : 2.7 });
    if (!o.steinEG) HK.fachwerk(m, L, sock, h1 - sock, D / 2 + 0.05, holes1, fo);
    else for (const h of holes1) if (h.k === 'w') HK.fenster(m, h.x, sock + h.y, h.w, h.h, D / 2 + 0.07, fo); else HK.tuer(m, h.x, sock, h.w, h.h, D / 2 + 0.07, fo);
    if (h2) {
      const side = fn === 'r' || fn === 'l';
      const L2 = side ? L + 2 * jt : L, z2 = D / 2 + 0.05 + (side ? 0 : jt);
      HK.fachwerk(m, L2, h1 + 0.14, h2 - 0.14, z2, HK.loecher(L2, h2, false, undefined, { abst: side ? 2.6 : fn === 'v' ? 1.8 : 2.2 }), Object.assign({}, fo, { laden: fn === 'v' ? o.laden : null }));
    }
    m.restore();
  }
  const top = h1 + h2, d2 = d / 2 + 0.05 + jt;
  const rauch = HK.dach(m, { len: w + 0.1, d2, y: top, k: o.k || 0.9, ov: o.ov ?? 0.45, ovx: 0.35, typ: o.dach, col: o.dachCol, putz: o.putz2 || putz, balken: o.balken, kamin: o.kamin, seed: o.seed, moos: o.moos, laden: null, ort: o.ort });
  // Wandlaterne neben der Tür
  if (o.laterne !== false) HK.put(m, 'hub_laterne_wand', (o.tuerX ?? 0) + 0.95, 1.95, d / 2 + 0.06);
  m.jitter(0.035, o.seed || 1).shadeByHeight(0, 1.4, 0.3);
  return rauch;
};
// Haustypen (Grundfläche gerade Meter, Mitte auf ganzen Koordinaten bei geraden Maßen)
const HUB_HAUSTYPEN = {
  hub_haus_a: { w: 6, d: 5, h1: 3.2, dach: 'stroh', putz: '#f1e6cc', balken: '#5b3a24', laden: '#3f7a4a', tuerX: -0.9, kamin: [1.6, -0.6], seed: 3, kasten: 0.7, moos: true },
  hub_haus_b: { w: 6, d: 4, h1: 2.75, h2: 2.35, jetty: 0.3, dach: 'ziegel', putz: '#efe0c0', putz2: '#f4ecd8', balken: '#4e3220', laden: '#3c5ea8', tuerX: 0.9, kamin: [-1.7, 0.3], seed: 7, kasten: 0.5 },
  hub_haus_c: { w: 5, d: 5, h1: 3.2, dach: 'schiefer', putz: '#ead8bc', balken: '#5b3a24', laden: '#a8473a', tuerX: 0, kamin: [1.4, 0.5], seed: 11, kasten: 0.8, k: 1.05, steinEG: false },
  hub_haus_d: { w: 7, d: 5, h1: 2.8, h2: 2.4, jetty: 0.28, dach: 'stroh', putz: '#f4ecd8', putz2: '#efe0c0', balken: '#5e3b22', laden: '#7a4a8a', tuerX: -1.2, kamin: [2.2, -0.6], seed: 17, kasten: 0.6, moos: true },
  hub_haus_e: { w: 6, d: 4, h1: 3.2, dach: 'ziegel', dachCol: '#b8583a', putz: '#e8dcc8', balken: '#4a2e1c', laden: '#c08a2a', tuerX: 1.2, kamin: [-1.8, 0], seed: 23, kasten: 0.9, steinEG: true },
  hub_haus_f: { w: 5, d: 4, h1: 2.7, h2: 2.2, jetty: 0.25, dach: 'schiefer', putz: '#f1e6cc', balken: '#5b3a24', laden: '#3f7a4a', tuerX: 0.5, kamin: [-1.2, 0.2], seed: 29, kasten: 0.7, k: 1.1 },
};
for (const id in HUB_HAUSTYPEN) {
  const o = HUB_HAUSTYPEN[id];
  HUB_BAU[id] = { w: o.w, d: o.d, core: [[-o.w / 2, -o.d / 2, o.w / 2, o.d / 2]], rauch: [], licht: [[(o.tuerX ?? 0) + 0.95, 2.1, o.d / 2 + 0.45, 6, 1.5, 1.05, 0.5]] };
  regMesh(id, (m) => { HK.haus(m, o); });
}
// Rauch-Metadaten auch ohne Bauen kennen (Schornsteinlage ist deterministisch)
for (const id in HUB_HAUSTYPEN) {
  const o = HUB_HAUSTYPEN[id]; if (!o.kamin) continue;
  const top = (o.h1 || 3.15) + (o.h2 || 0), d2 = o.d / 2 + 0.05 + ((o.h2 ? (o.jetty ?? 0.3) : 0));
  HUB_BAU[id].rauch = [[o.kamin[0], top + d2 * (o.k || 0.9) + 0.85 + 0.45, o.kamin[1]]];
}

// ---------- Ältestenhaus (Ida): großes Haus mit Laube, Glockengiebel und Bannern ----------
regMesh('hub_aeltestenhaus', (m) => {
  const o = { w: 8, d: 6, h1: 2.9, h2: 2.5, jetty: 0.32, dach: 'ziegel', dachCol: '#9a3e34', putz: '#f4ecd8', putz2: '#efe2c4', balken: '#4a2c1a', laden: '#2f4f9a', tuerX: 0, kamin: [-2.6, -0.8], seed: 41, kasten: 1, k: 0.95, laterne: false };
  HK.haus(m, o);
  // Laube (Vorbau mit Säulen) vor der Tür
  const zf = o.d / 2 + 0.05, pz = zf + 1.7;
  HK.c(m, '#8e8980', 'cobble'); HK.b(m, 0, 0, zf + 0.85, 4.2, 0.3, 1.8, 0.05);
  HK.c(m, '#a08a68', 'plank'); HK.b(m, 0, 0.3, zf + 0.85, 4.0, 0.05, 1.7);
  HK.c(m, '#6a4628', 'wood');
  for (const x of [-1.8, 1.8]) { m.save().t(x, 0.35, pz - 0.05); m.cyl(0.13, 0.11, 2.5, 8, { caps: true }); m.restore(); HK.b(m, x, 0.3, pz - 0.05, 0.34, 0.12, 0.34, 0.03); HK.b(m, x, 2.75, pz - 0.05, 0.34, 0.12, 0.34, 0.03); HK.beam(m, [x, 2.4, pz - 0.05], [x, 2.85, pz - 0.45], 0.08); }
  HK.b(m, 0, 2.85, pz - 0.05, 4.3, 0.16, 0.18);
  // Geländer
  for (const s of [-1, 1]) { HK.b(m, s * 1.25, 0.95, pz - 0.05, 1.1, 0.07, 0.08); for (let k = 0; k < 5; k++) HK.b(m, s * (0.8 + k * 0.22), 0.35, pz - 0.05, 0.05, 0.6, 0.05); }
  // Pultdach der Laube
  HK.c(m, '#9a3e34', 'shingle'); m.save().t(0, 3.18, zf + 0.92).rx(0.32); m.box(4.6, 0.1, 2.1, { bevel: 0.03 }); m.restore();
  HK.c(m, '#4a2c1a', 'wood'); m.save().t(0, 3.1, zf + 1.93); m.box(4.6, 0.12, 0.08); m.restore();
  // Banner rechts/links der Laube
  for (const s of [-1, 1]) { m.save().t(s * 2.45, 4.9, zf + 0.42); HK.c(m, '#3a2a1a', 'wood'); m.save().t(-0.55, 0.05, 0).rz(-Math.PI / 2); m.cyl(0.03, 0.03, 1.1, 5); m.restore(); HK.cloth(m, 0.9, 1.7, { col: '#a8322e', tail: 'spitz', rows: 5, colsN: 3, windK: 0.8 }); m.save().t(0, -0.8, 0.03); HK.emblem(m, 0.2, '#f0c860', 0.25); m.restore(); m.restore(); }
  // Glöckchen im Giebel & Wappenschild über der Tür
  // Zwerchgiebel mit Glockennische über der Laube
  m.save().t(0, 5.15, zf - 0.55);
  HK.c(m, '#efe2c4', 'smooth'); HK.b(m, 0, 0, 0, 2.3, 1.55, 1.7);
  HK.c(m, '#4a2c1a', 'wood'); for (const s of [-1, 1]) HK.b(m, s * 1.08, 0, 0.86, 0.15, 1.55, 0.08); HK.b(m, 0, 0, 0.86, 2.3, 0.15, 0.08); HK.b(m, 0, 1.42, 0.86, 2.3, 0.15, 0.08);
  HK.c(m, '#24160e', -1); HK.b(m, 0, 0.2, 0.84, 0.95, 1.05, 0.04);
  HK.c(m, '#4a2c1a', 'wood'); HK.b(m, 0, 1.1, 0.8, 0.95, 0.08, 0.12);
  HK.put(m, 'hub_glocke', 0, 0.55, 0.72, 0, 0.6);
  HK.c(m, '#9a3e34', 'shingle'); m.save().t(0, 1.5, 0.1); m.wedge(2.9, 1.15, 2.0); m.restore();
  HK.c(m, '#efe2c4', 'smooth'); m.save().t(0, 1.5, 0.87); m.extrude([[-1.15, 0], [1.15, 0], [0, 0.95]], 0.06); m.restore();
  HK.c(m, '#4a2c1a', 'wood'); m.save().t(0, 1.5, 0.92); HK.b(m, 0, 0, 0, 0.12, 0.85, 0.06); m.restore();
  m.restore();
  m.save().t(0, 2.62, zf + 0.12); HK.c(m, '#3c5ea8', 'wood'); m.extrude([[-0.38, 0.35], [0.38, 0.35], [0.38, -0.05], [0, -0.42], [-0.38, -0.05]], 0.06); m.t(0, 0, 0.04); HK.emblem(m, 0.18, '#f0c860', 0.4); m.restore();
  // Laternen an der Laube
  for (const s of [-1, 1]) HK.put(m, 'hub_laterne_haengend', s * 1.5, 2.15, pz - 0.05);
  m.shadeByHeight(0, 1.0, 0.25);
});
HUB_BAU.hub_aeltestenhaus = { w: 8, d: 6, core: [[-4, -3, 4, 3]], stufe: [[0, 3.95, 2.1, 0.9, 0.35]], obstKreis: [[-1.8, 4.8, 0.2], [1.8, 4.8, 0.2]], rauch: [[-2.6, 2.9 + 2.5 + (3.05 + 0.32) * 0.95 + 1.3, -0.8]], licht: [[-1.5, 2.0, 4.8, 6, 1.6, 1.1, 0.5], [1.5, 2.0, 4.8, 6, 1.6, 1.1, 0.5]] };

// ---------- Schmiede (Hilde): Werkstatt mit offenem Vordach, Esse, Kamin ----------
regMesh('hub_amboss', (m) => {
  HK.c(m, '#5e4430', 'bark'); m.cyl(0.36, 0.32, 0.55, 9, { noise: 0.1, seed: 2, rings: 2 });
  HK.c(m, '#c89a62', 'wood'); m.save().t(0, 0.55, 0); m.disc(0.32, 9); m.restore();
  HK.c(m, '#3a3c44', 'metal');
  m.save().t(0, 0.55, 0);
  m.lathe([[0.2, 0], [0.13, 0.12], [0.1, 0.22], [0.16, 0.28], [0.0, 0.28]], 4);
  HK.b(m, 0.02, 0.28, 0, 0.62, 0.15, 0.24, 0.03);
  m.save().t(0.33, 0.355, 0).rz(-Math.PI / 2); m.cone(0.075, 0.32, 8); m.restore();
  HK.b(m, -0.33, 0.3, 0, 0.1, 0.11, 0.2, 0.02);
  m.restore();
  HK.c(m, '#585a62', 'metal'); m.save().t(0.05, 0.99, 0.05).rz(0.3); HK.b(m, 0, 0, 0, 0.06, 0.06, 0.18); HK.c(m, '#6a4628', 'wood'); m.t(0.0, 0.03, -0.25).rx(Math.PI / 2); m.cyl(0.02, 0.02, 0.4, 5); m.restore();
  HK.c(m, '#ff9a3a', 'metal', 0.9); m.save().t(-0.12, 0.99, -0.02).ry(0.4); m.box(0.32, 0.03, 0.06); m.restore();
});
regMesh('hub_schleifstein', (m) => {
  HK.c(m, '#6a4628', 'wood'); for (const s of [-1, 1]) { HK.beam(m, [s * 0.25, 0, -0.35], [s * 0.2, 0.75, 0], 0.07); HK.beam(m, [s * 0.25, 0, 0.35], [s * 0.2, 0.75, 0], 0.07); }
  HK.b(m, 0, 0.12, -0.35, 0.56, 0.06, 0.06); HK.b(m, 0, 0.12, 0.35, 0.56, 0.06, 0.06);
  HK.c(m, '#a8a090', 'stone'); m.save().t(-0.08, 0.8, 0).rz(-Math.PI / 2); m.cyl(0.42, 0.42, 0.16, 14, { caps: true }); m.restore();
  HK.c(m, '#3a3a40', 'metal'); m.save().t(-0.3, 0.8, 0).rz(-Math.PI / 2); m.cyl(0.03, 0.03, 0.6, 5); m.restore();
  HK.c(m, '#6a4628', 'wood'); HK.b(m, 0.33, 0.62, 0, 0.04, 0.2, 0.04); m.save().t(0.33, 0.6, 0).rz(-Math.PI / 2); m.cyl(0.025, 0.025, 0.18, 4); m.restore();
  HK.c(m, '#7a5232', 'wood'); m.save().t(0, 0.0, 0.0); m.lathe([[0.22, 0], [0.24, 0.2], [0.2, 0.2]], 8); m.restore();
});
regMesh('hub_blasebalg', (m) => {
  // Gestell, zwei Bretter (Birnenform) mit Lederbalg dazwischen, Düse zur Esse (−z)
  HK.c(m, '#6a4628', 'wood'); HK.b(m, 0, 0, -0.3, 0.1, 0.55, 0.1); HK.b(m, 0, 0, 0.45, 0.1, 0.55, 0.1); HK.b(m, 0, 0.5, 0.05, 0.12, 0.08, 0.9);
  const pear = [[0, -0.5], [0.3, -0.35], [0.36, 0.0], [0.26, 0.38], [0.08, 0.5], [-0.08, 0.5], [-0.26, 0.38], [-0.36, 0.0], [-0.3, -0.35]];
  for (const [y, c] of [[0.6, '#7a4a2e'], [0.86, '#8a5a34']]) { HK.c(m, c, 'plank'); m.save().t(0, y, 0.05).rx(-Math.PI / 2); m.extrude(pear, 0.05); m.restore(); }
  HK.c(m, '#5a3420', 'leather'); m.save().t(0, 0.73, 0.08).rx(-Math.PI / 2).s(0.93, 0.93, 1); m.extrude(pear, 0.22); m.restore();
  HK.c(m, '#3a3a40', 'metal'); m.save().t(0, 0.68, -0.42).rx(-Math.PI / 2); m.cone(0.06, 0.4, 6); m.restore();
  HK.c(m, '#6a4628', 'wood'); HK.beam(m, [0, 0.9, 0.5], [0, 1.15, 1.0], 0.05);
});
regMesh('hub_werkzeugwand', (m) => {
  HK.c(m, '#7a5232', 'plank'); HK.b(m, 0, 0, 0, 1.6, 0.9, 0.05);
  HK.c(m, '#4a2e1c', 'wood'); HK.b(m, 0, 0.75, 0.04, 1.65, 0.06, 0.05);
  const tool = (x, k) => {
    m.save().t(x, 0.72, 0.07);
    HK.c(m, '#6a4628', 'wood'); m.save().t(0, -0.58, 0); m.cyl(0.02, 0.02, 0.55, 5); m.restore();
    HK.c(m, '#4a4c54', 'metal');
    if (k === 0) HK.b(m, 0, -0.08, 0, 0.2, 0.08, 0.08);
    else if (k === 1) { for (const s of [-1, 1]) HK.beamXY(m, 0, -0.55, s * 0.04, 0, 0, 0.025, 0.025); }
    else if (k === 2) { m.extrude([[0, 0], [0.16, -0.02], [0.14, -0.18], [0, -0.12]], 0.02); }
    else { m.save().t(0, -0.05, 0).rz(Math.PI / 2); m.torus(0.08, 0.015, 8, 3); m.restore(); }
    m.restore();
  };
  [-0.6, -0.3, 0.0, 0.3, 0.6].forEach((x, i) => tool(x, i % 4));
});
regMesh('hub_schmiede', (m) => {
  // Werkstatt (hinten): 6 x 4, Mitte bei z = -2
  m.save().t(0, 0, -2);
  HK.haus(m, { w: 6, d: 4, h1: 3.3, dach: 'ziegel', dachCol: '#8a4434', putz: '#e6d6b8', balken: '#3e2616', laden: '#6a3a2a', tuerX: 1.6, seed: 51, kasten: 0.4, laterne: false, k: 0.8 });
  m.restore();
  // Vordach auf Pfosten (Pultdach) – deckt den Arbeitsplatz
  HK.c(m, '#5a3a22', 'wood');
  for (const x of [-2.9, 0.2, 2.9]) { HK.b(m, x, 0, 3.3, 0.22, 2.75, 0.22, 0.03); HK.c(m, '#8e8980', 'cobble'); HK.b(m, x, 0, 3.3, 0.38, 0.22, 0.38, 0.04); HK.c(m, '#5a3a22', 'wood'); HK.beam(m, [x, 2.3, 3.3], [x, 2.85, 2.7], 0.09); }
  HK.b(m, 0, 2.75, 3.3, 6.3, 0.2, 0.22);
  for (let x = -2.9; x <= 2.95; x += 0.96) HK.beam(m, [x, 3.45, 0.05], [x, 2.88, 3.55], 0.1, 0.12);
  HK.c(m, '#8a4434', 'shingle');
  const a = Math.atan2(0.62, 3.6), L = Math.hypot(0.62, 3.6) + 0.35;
  m.save().t(0, 3.32, 1.88).rx(a); m.box(6.8, 0.12, L, { bevel: 0.03 }); m.restore();
  for (let i = 0; i < 9; i++) { HK.c(m, HK.shade('#8a4434', 0.86 + hash3(i, 2, 5) * 0.26), 'shingle'); m.save().t(0, 3.32, 1.88).rx(a).t(0, 0.09, -L / 2 + (i + 0.5) * L / 9).rx(-0.07); m.box(6.78, 0.05, L / 9 + 0.08); m.restore(); }
  // Boden aus Steinplatten unter dem Vordach
  HK.c(m, '#8a857a', 'cobble'); HK.b(m, 0, 0, 1.75, 6.2, 0.06, 3.4);
  // Esse: Steinherd mit Glut, Haube und hohem Kamin (links)
  const ex = -1.7, ez = 1.0;
  HK.c(m, '#857d74', 'cobble'); HK.b(m, ex, 0, ez, 1.9, 0.95, 1.4, 0.08);
  HK.c(m, '#6e665e', 'stone'); HK.b(m, ex, 0.95, ez, 2.0, 0.12, 1.5, 0.04);
  HK.c(m, '#2a2220', 'stone'); HK.b(m, ex, 0.98, ez + 0.05, 1.2, 0.12, 0.8);
  HK.c(m, '#ff7a24', 'lava', 1.6); for (let i = 0; i < 9; i++) { m.save().t(ex - 0.45 + (i % 3) * 0.45 + hash3(i, 1, 1) * 0.1, 1.06, ez - 0.2 + Math.floor(i / 3) * 0.25); m.rock(0.13, { seed: 70 + i, sy: 0.6 }); m.restore(); }
  HK.c(m, '#ffd070', -1, 2.4); m.save().t(ex, 1.1, ez + 0.05); m.sphere(0.2, { seg: 6, rings: 3, hemi: true, sy: 0.5 }); m.restore();
  // Haube
  HK.c(m, '#7d756c', 'cobble');
  m.save().t(ex, 2.0, ez - 0.1).ry(Math.PI / 4); m.cyl(1.15, 0.55, 1.0, 4, { caps: false }); m.restore();
  for (const s of [-1, 1]) HK.b(m, ex + s * 0.85, 0.95, ez - 0.55, 0.22, 1.1, 0.22, 0.03);
  HK.b(m, ex, 2.95, ez - 0.1, 0.85, 3.6, 0.85, 0.05);
  HK.c(m, '#6a625a', 'stone'); HK.b(m, ex, 6.5, ez - 0.1, 1.05, 0.16, 1.05, 0.04);
  HK.c(m, '#1e1816', -1); HK.b(m, ex, 6.62, ez - 0.1, 0.6, 0.05, 0.6);
  for (let i = 0; i < 6; i++) { HK.c(m, HK.shade('#9a6a50', 0.85 + hash3(i, 4, 4) * 0.3), 'brick'); HK.b(m, ex + (hash3(i, 1, 9) - 0.5) * 0.7, 3.2 + i * 0.55, ez - 0.1 + (i % 2 ? 0.43 : -0.43), 0.28, 0.12, 0.04); }
  // Ausstattung
  HK.put(m, 'hub_blasebalg', ex - 1.45, 0, ez + 0.2, Math.PI / 2);
  HK.put(m, 'hub_amboss', 0.5, 0.06, 2.1, 0.25);
  HK.put(m, 'hub_fass_wasser', -0.35, 0.06, 2.55, 0, 0.85);
  HK.put(m, 'hub_kohlen', ex + 0.4, 0.06, ez + 1.15, 0, 0.8);
  HK.put(m, 'hub_werkzeugwand', 1.0, 1.1, 0.12);
  HK.put(m, 'hub_waffenstaender', 2.25, 0.06, 0.55, 0, 0.9);
  HK.put(m, 'hub_schleifstein', 2.25, 0.06, 2.5, -0.5);
  HK.put(m, 'hub_holzstapel', -3.5, 0, -2.2, Math.PI / 2, 0.9);
  HK.put(m, 'hub_rundschild', 0.2, 1.65, 3.18, 0, 0.8);
  // Zunftschild am Pfosten: Amboss-Symbol
  m.save().t(2.9, 2.25, 3.55);
  HK.c(m, '#3a3a40', 'metal'); HK.b(m, 0.35, 0.38, 0, 0.75, 0.05, 0.05); for (const x of [0.15, 0.6]) HK.b(m, x, 0.0, 0, 0.02, 0.38, 0.02);
  HK.c(m, '#8a5a34', 'plank'); HK.b(m, 0.38, -0.55, 0, 0.75, 0.55, 0.06, 0.02);
  HK.c(m, '#2e3036', 'metal'); m.save().t(0.38, -0.3, 0.04); m.extrude([[-0.22, 0.06], [0.24, 0.06], [0.14, -0.02], [0.06, -0.02], [0.08, -0.12], [0.14, -0.16], [-0.14, -0.16], [-0.08, -0.12], [-0.06, -0.02], [-0.16, -0.02]], 0.03); m.restore();
  m.restore();
  m.jitter(0.03, 52).shadeByHeight(0, 1.2, 0.3);
});
HUB_BAU.hub_schmiede = { w: 6, d: 4, core: [[-3, -4, 3, 0]], obst: [[-1.7, 1.0, 1.0, 0.75], [-3.15, 1.2, 0.4, 0.4], [0.5, 2.1, 0.45, 0.45], [2.25, 0.55, 0.9, 0.35], [2.25, 2.5, 0.45, 0.45], [-0.35, 2.55, 0.4, 0.4], [-2.9, 3.3, 0.2, 0.2], [0.2, 3.3, 0.2, 0.2], [2.9, 3.3, 0.2, 0.2]], rauch: [[-1.7, 6.9, 0.9]], glut: [[-1.7, 1.15, 1.05]], licht: [[-1.7, 1.8, 1.4, 8, 2.6, 1.15, 0.4]] };

// ---------- Gelehrtenturm (Oswin): Rundturm mit Balkon, Kristallspitze, Bibliotheks-Anbau ----------
regMesh('hub_buecherregal', (m) => {
  HK.c(m, '#5a3a24', 'wood'); HK.b(m, 0, 0, 0, 1.4, 2.0, 0.4); HK.c(m, '#3a2414', 'wood'); HK.b(m, 0, 0.08, 0.02, 1.28, 1.86, 0.38);
  HK.c(m, '#6a4628', 'plank'); for (let i = 0; i < 4; i++) HK.b(m, 0, 0.08 + i * 0.47, 0.04, 1.3, 0.04, 0.36);
  const cols = ['#7a2a2a', '#2a4a7a', '#2f6a3a', '#6a3a7a', '#8a6a2a', '#3a3a3a', '#a85a2a'];
  for (let i = 0; i < 4; i++) { let x = -0.6; let k = 0; while (x < 0.58) { const bw = 0.05 + hash3(i, k, 7) * 0.05, bh = 0.26 + hash3(k, i, 8) * 0.14; HK.c(m, cols[(i * 3 + k) % cols.length], 'leather'); m.save().t(x + bw / 2, 0.12 + i * 0.47, 0.06).rz(hash3(k, i, 2) < 0.12 ? 0.25 : 0); m.box(bw - 0.006, bh, 0.26); m.restore(); x += bw; k++; } }
});
regMesh('hub_turm', (m) => {
  const R = 2.38, H = 8.6;
  HK.c(m, '#8c877e', 'cobble'); m.lathe([[R + 0.35, 0], [R + 0.3, 0.55], [R + 0.08, 0.7], [R, 0.7]], 16);
  HK.c(m, '#a39d92', 'cobble'); m.save().t(0, 0.6, 0); m.cyl(R, R - 0.2, H - 0.6, 16, { caps: false }); m.restore();
  // Gesimsbänder
  HK.c(m, '#857f76', 'stone'); for (const y of [3.4, 6.0]) { m.save().t(0, y, 0); m.cyl(R + 0.08 - (y / H) * 0.2, R + 0.08 - (y / H) * 0.2, 0.18, 16, { caps: false }); m.restore(); }
  // Fenster (Bogenfenster) auf drei Ebenen
  const win = (a, y, w, h, lit) => {
    const rr = R - (y / H) * 0.2 + 0.02;
    m.save().ry(a).t(0, y, rr);
    if (lit) HK.c(m, '#ffd27a', 'glow', 0.8); else HK.c(m, '#4a6680', 'smooth', 0.05);
    HK.b(m, 0, 0, -0.02, w, h, 0.04); m.save().t(0, h, -0.02).rx(Math.PI / 2); m.cyl(w / 2, w / 2, 0.04, 8, { caps: true }); m.restore();
    HK.c(m, '#6e675e', 'stone'); HK.b(m, 0, -0.1, 0.04, w + 0.3, 0.1, 0.16); for (const s of [-1, 1]) HK.b(m, s * (w / 2 + 0.07), 0, 0.03, 0.14, h, 0.12);
    m.save().t(0, h, 0.03).rx(Math.PI / 2); m.torus(w / 2 + 0.07, 0.07, 8, 3); m.restore();
    HK.c(m, '#3a2a1a', 'wood'); HK.b(m, 0, 0, 0.01, 0.04, h + w / 2, 0.04); HK.b(m, 0, h * 0.5, 0.01, w, 0.04, 0.04);
    m.restore();
  };
  win(0.9, 1.3, 0.6, 0.9, true); win(-0.9, 1.3, 0.6, 0.9, false); win(Math.PI, 1.5, 0.6, 0.9, true);
  win(0.3, 4.0, 0.55, 0.95, true); win(-1.6, 4.0, 0.55, 0.95, true); win(2.3, 4.1, 0.55, 0.9, false);
  win(0, 6.6, 0.5, 0.85, true); win(2.1, 6.6, 0.5, 0.85, true); win(-2.1, 6.6, 0.5, 0.85, false);
  // Tür (Bogen) vorne mit Treppe
  m.save().t(0, 0.7, R + 0.02);
  HK.c(m, '#22150e', -1); HK.b(m, 0, 0, -0.05, 1.1, 1.8, 0.04);
  for (let i = 0; i < 5; i++) { HK.c(m, HK.shade('#6a3a22', 0.85 + hash3(i, 9, 1) * 0.3), 'plank'); HK.b(m, -0.44 + i * 0.22, 0, -0.02, 0.21, 1.75, 0.05); }
  m.save().t(0, 1.75, -0.02).rx(Math.PI / 2); HK.c(m, '#6a3a22', 'plank'); m.cyl(0.55, 0.55, 0.05, 9, { caps: true }); m.restore();
  HK.c(m, '#3a3a40', 'metal'); for (const y of [0.35, 1.3]) HK.b(m, -0.15, y, 0.02, 0.8, 0.06, 0.02);
  HK.c(m, '#7e786e', 'stone'); for (const s of [-1, 1]) HK.b(m, s * 0.68, 0, 0.0, 0.22, 1.78, 0.2); m.save().t(0, 1.75, 0.0).rx(Math.PI / 2); m.torus(0.66, 0.11, 10, 3); m.restore();
  HK.c(m, '#7ad8ff', 'rune', 1.0); m.save().t(0, 2.45, 0.08); m.extrude([[0, 0.12], [0.1, 0], [0, -0.12], [-0.1, 0]], 0.03); m.restore();
  m.restore();
  HK.c(m, '#8e8980', 'cobble'); for (let i = 0; i < 3; i++) HK.b(m, 0, i * 0.23, R + 0.35 + (2 - i) * 0.32, 1.7 - i * 0.1, 0.23, 0.36 + (2 - i) * 0.02, 0.04);
  // Balkon (Holzkranz) auf 6 m
  const by = 6.15;
  HK.c(m, '#7a5232', 'plank'); m.save().t(0, by, 0); m.lathe([[R + 0.95, 0], [R + 0.95, 0.1], [R - 0.3, 0.1], [R - 0.3, 0]], 18); m.restore();
  HK.c(m, '#5a3a22', 'wood');
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; m.save().ry(a); HK.beam(m, [0, by - 0.9, R - 0.15], [0, by - 0.02, R + 0.8], 0.09); HK.b(m, 0, by + 0.1, R + 0.88, 0.07, 0.85, 0.07); m.restore(); }
  for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; m.save().ry(a); HK.b(m, 0, by + 0.1, R + 0.88, 0.035, 0.8, 0.035); m.restore(); }
  m.save().t(0, by + 0.92, 0); m.torus(R + 0.88, 0.05, 24, 4); m.restore();
  m.save().t(0, by + 0.42, 0); m.torus(R + 0.88, 0.03, 24, 3); m.restore();
  HK.put(m, 'hub_teleskop', 1.2, by + 0.1, R + 0.45, 0.6, 0.8);
  HK.put(m, 'hub_buecher1', -1.4, by + 0.1, R + 0.35, 0.4, 0.8);
  // Kegeldach (Schiefer) mit Traufe
  HK.c(m, '#2a1a12', 'wood'); m.save().t(0, H, 0); m.cyl(R - 0.1, R - 0.1, 0.25, 16, { caps: false }); m.restore();
  const rows = 9, rH = 3.9;
  for (let i = 0; i < rows; i++) {
    const t0 = i / rows, t1 = (i + 1) / rows, r0 = (R + 0.6) * (1 - t0) + 0.05, r1 = (R + 0.6) * (1 - t1) + 0.05;
    HK.c(m, HK.shade(HUB_COL.schiefer, 0.85 + hash3(i, 5, 2) * 0.3), 'shingle');
    m.save().t(0, H - 0.3 + t0 * rH, 0); m.cyl(r0 + 0.06, r1, rH / rows + 0.1, 16, { caps: false }); m.restore();
  }
  HK.c(m, HUB_COL.schiefer, 'shingle'); m.save().t(0, H - 0.3, 0); m.lathe([[R - 0.2, 0], [R + 0.66, 0], [R + 0.66, 0.08]], 16); m.restore();
  // Spitze mit schwebendem Kristall und Runenring
  HK.c(m, HUB_COL.messing, 'gold', 0.1); m.save().t(0, H - 0.3 + rH, 0); m.cyl(0.08, 0.03, 0.9, 6); m.t(0, 0.3, 0); m.sphere(0.12, { seg: 8, rings: 5 }); m.restore();
  HK.c(m, '#8ae0ff', 'crystal', 1.3); m.save().t(0, H + rH + 0.85, 0); m.crystal(0.18, 0.9); m.s(1, -1, 1); m.crystal(0.18, 0.4); m.restore();
  HK.c(m, '#7ad8ff', 'rune', 1.2); m.save().t(0, H + rH + 1.05, 0).rx(0.35); m.torus(0.42, 0.025, 18, 3); m.restore();
  // Erker-Vorbau: Gauben am Dach
  for (const a of [0.8, -2.0]) { m.save().ry(a).t(0, H + 0.3, R - 0.3); HK.c(m, '#e8dcc4', 'smooth'); HK.b(m, 0, 0, 0, 0.9, 0.9, 0.9); HK.c(m, '#ffd27a', 'glow', 0.8); HK.b(m, 0, 0.18, 0.46, 0.42, 0.5, 0.02); HK.c(m, '#3c281a', 'wood'); HK.b(m, 0, 0.12, 0.48, 0.55, 0.06, 0.06); HK.c(m, HUB_COL.schiefer, 'shingle'); m.save().t(0, 0.9, 0.05); m.wedge(1.2, 0.55, 1.15); m.restore(); m.restore(); }
  // Bibliotheks-Anbau links (4 x 4, Mitte x = -4)
  m.save().t(-4.0, 0, 0);
  HK.haus(m, { w: 4, d: 4, h1: 3.2, dach: 'schiefer', putz: '#ebe0ca', balken: '#4a3020', laden: '#4a3a8a', tuerX: 0, seed: 61, kasten: 1, laterne: true, k: 0.95 });
  m.restore();
  // Ranken am Turm
  HK.c(m, '#3f8a32', 'leaf');
  for (let k = 0; k < 2; k++) { const a0 = -0.4 + k * 2.6; const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([Math.sin(a0 + t * 0.9) * (R + 0.05), 0.6 + t * 4.2, Math.cos(a0 + t * 0.9) * (R + 0.05)]); } m.tube(pts, 0.03, 4); for (let i = 1; i < 10; i++) { const p = pts[i]; m.save().t(p[0] * 1.02, p[1], p[2] * 1.02); m.color(i % 2 ? '#4f9a3a' : '#5fae44', 0).wind(0.3); m.foliage(0.28, 4, { seed: k * 20 + i, size: 0.24, wind: 0.5 }); m.wind(0); m.restore(); } }
  m.jitter(0.035, 63).shadeByHeight(0, 1.6, 0.3);
});
HUB_BAU.hub_turm = { w: 5, d: 5, core: [[-2, -1, 2, 1], [-1, -2, 1, -1], [-1, 1, 1, 2], [-6, -2, -2, 2]], rauch: [], licht: [[0, 1.8, 3.2, 7, 0.9, 1.1, 1.8], [0, 13.6, 0, 9, 0.8, 1.4, 2.0]] };

// ---------- Marktstände ----------
HK.stand = function (m, v) {
  const W = 2.8, D = 1.4, cols = [['#c0392b', '#f4ead6'], ['#2e6fb0', '#f4ead6'], ['#2f8a4a', '#f2e2b0'], ['#d08a1a', '#fff4dc']][v % 4];
  // Theke
  HK.c(m, '#9a6a3e', 'plank'); HK.b(m, 0, 0.92, 0.35, W, 0.08, 0.75, 0.02);
  HK.c(m, '#7a5232', 'plank'); HK.b(m, 0, 0.0, 0.7, W - 0.1, 0.92, 0.06);
  HK.c(m, '#5a3a22', 'wood'); for (let x = -W / 2 + 0.25; x < W / 2; x += 0.55) HK.b(m, x, 0.05, 0.74, 0.07, 0.82, 0.03);
  HK.b(m, 0, 0.45, 0.74, W - 0.1, 0.06, 0.03);
  // Pfosten
  for (const sx of [-1, 1]) { HK.b(m, sx * (W / 2 - 0.06), 0, 0.72, 0.12, 2.35, 0.12, 0.02); HK.b(m, sx * (W / 2 - 0.06), 0, -0.55, 0.12, 2.75, 0.12, 0.02); }
  // Regal hinten
  HK.c(m, '#7a5232', 'plank'); for (const y of [0.9, 1.45]) HK.b(m, 0, y, -0.45, W - 0.3, 0.05, 0.35);
  // Stoffdach (Streifen) – Pultdach nach vorne geneigt
  const a = Math.atan2(0.5, 1.6), L = Math.hypot(0.5, 1.6) + 0.35, ns = 8;
  m.save().t(0, 2.55, 0.1).rx(a);
  for (let i = 0; i < ns; i++) { HK.c(m, i % 2 ? cols[0] : cols[1], 'fabric'); HK.b(m, -W / 2 - 0.15 + (i + 0.5) * (W + 0.3) / ns, 0, 0, (W + 0.3) / ns + 0.004, 0.04, L); }
  m.restore();
  // Behang (Wimpelkante) vorne mit Wind
  m.save().t(0, 2.55 - Math.sin(a) * L / 2 + 0.02, 0.1 + Math.cos(a) * L / 2);
  for (let i = 0; i < 10; i++) { m.save().t(-W / 2 - 0.1 + (i + 0.5) * (W + 0.2) / 10, 0, 0); HK.cloth(m, (W + 0.2) / 10 - 0.01, 0.3, { col: i % 2 ? cols[0] : cols[1], tail: 'spitz', rows: 2, colsN: 1, windK: 0.6 }); m.restore(); }
  m.restore();
  // Ware auf der Theke
  const y = 1.0;
  if (v === 0) { HK.put(m, 'hub_apfelkiste', -0.75, y, 0.35, 0.1, 0.85); HK.put(m, 'hub_kuerbisse', 0.5, y, 0.3, 0.6, 0.7); HK.put(m, 'hub_kiste', 1.0, 0, 1.1, 0.3, 0.8); HK.put(m, 'hub_saecke', -1.6, 0, 0.9, 0.4, 0.8); }
  else if (v === 1) { HK.put(m, 'hub_brotkorb', -0.7, y, 0.35, 0.3); HK.put(m, 'hub_kaese', 0.35, y, 0.35, 0.2, 0.9); HK.put(m, 'hub_brotkorb', 0.95, y, 0.4, 1.4, 0.8); HK.put(m, 'hub_fass', -1.65, 0, 0.6, 0, 0.9); }
  else if (v === 2) { HK.put(m, 'hub_traenke', -0.55, y, 0.35, 0); HK.put(m, 'hub_stoffballen', 0.85, y, 0.35, 0.1, 0.75); HK.put(m, 'hub_kristall_violett', 0.2, y, 0.3, 0.3, 0.45); HK.put(m, 'hub_kiste', -1.7, 0, 0.9, 0.5, 0.75); HK.put(m, 'hub_fass', 1.75, 0, 0.75, 0, 0.85); }
  else { HK.put(m, 'hub_buecher0', -0.6, y, 0.35, 0.4); HK.put(m, 'hub_rundschild', 0.6, y + 0.4, 0.35, -0.2, 0.7); HK.put(m, 'hub_saecke', 1.75, 0, 0.6, 0.2, 0.75); }
  // Regalware
  const jar = ['#c87a3a', '#6a9a4a', '#d8c070', '#8a4a8a', '#4a7ab0'];
  for (let i = 0; i < 7; i++) for (const yy of [0.95, 1.5]) { HK.c(m, jar[(i + Math.round(yy * 3)) % 5], 'smooth', 0.05); m.save().t(-1.05 + i * 0.35, yy, -0.45); m.lathe([[0.07, 0], [0.09, 0.08], [0.08, 0.2], [0.05, 0.24], [0.06, 0.28]], 7); m.restore(); }
  // Schild oben
  HK.c(m, '#8a5a34', 'plank'); HK.b(m, 0, 2.62, -0.62, 1.4, 0.38, 0.06, 0.02);
  HK.c(m, cols[0], 'cloth', 0.1); HK.b(m, 0, 2.7, -0.58, 1.0, 0.06, 0.02); HK.b(m, 0, 2.86, -0.58, 0.7, 0.05, 0.02);
  m.jitter(0.04, 80 + v).shadeByHeight(0, 1.0, 0.3);
};
for (let v = 0; v < 4; v++) regMesh('hub_stand' + v, (m) => HK.stand(m, v));

// ---------- Kartenzelt (Wenna): Pavillon mit gestreiftem Spitzdach ----------
regMesh('hub_kartenzelt', (m) => {
  const R = 2.6, h = 2.55, top = 4.3, n = 8;
  HK.c(m, '#5a3a22', 'wood'); m.cyl(0.09, 0.07, top + 0.4, 8);
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; m.save().t(Math.cos(a) * R, 0, Math.sin(a) * R); m.cyl(0.07, 0.06, h, 6); m.t(0, h, 0); HK.c(m, HUB_COL.messing, 'gold'); m.sphere(0.09, { seg: 6, rings: 4 }); HK.c(m, '#5a3a22', 'wood'); m.restore(); }
  // Dachbahnen
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU + 0.5 / n * TAU, a1 = (i + 1) / n * TAU + 0.5 / n * TAU;
    const p0 = [Math.cos(a0) * (R + 0.15), h - 0.05, Math.sin(a0) * (R + 0.15)], p1 = [Math.cos(a1) * (R + 0.15), h - 0.05, Math.sin(a1) * (R + 0.15)], pt = [0, top, 0];
    const c = hexRGB(i % 2 ? '#2e5a9a' : '#f2e8cc');
    // leicht durchhängende Bahn (2 Reihen)
    const mid0 = [p0[0] * 0.55, lerp(p0[1], top, 0.45) - 0.12, p0[2] * 0.55], mid1 = [p1[0] * 0.55, lerp(p1[1], top, 0.45) - 0.12, p1[2] * 0.55];
    m.color(c, 0).mat('fabric');
    m.quadFlat(p0, mid0, mid1, p1); m.triFlat(mid0, pt, mid1);
  }
  // Behang mit Zacken (Wind)
  for (let i = 0; i < n * 3; i++) { const a = (i + 0.5) / (n * 3) * TAU + 0.5 / n * TAU; m.save().t(Math.cos(a) * (R + 0.16), h - 0.04, Math.sin(a) * (R + 0.16)).ry(-a + Math.PI / 2); HK.cloth(m, 2 * Math.PI * (R + 0.16) / (n * 3) + 0.02, 0.32, { col: i % 2 ? '#e8b84a' : '#2e5a9a', tail: 'spitz', rows: 2, colsN: 1, windK: 0.7 }); m.restore(); }
  // Wimpel oben
  HK.c(m, HUB_COL.messing, 'gold'); m.save().t(0, top + 0.4, 0); m.sphere(0.1, { seg: 7, rings: 4 }); m.restore();
  m.save().t(0.05, top + 0.38, 0).rz(-Math.PI / 2); HK.cloth(m, 0.24, 0.9, { col: '#c0392b', tail: 'schwalbe', rows: 4, colsN: 2, windK: 1 }); m.restore();
  // Spannseile mit Heringen
  HK.c(m, '#b8a888', 'rope');
  for (let i = 0; i < n; i += 2) { const a = (i + 0.5) / n * TAU, c = Math.cos(a), s = Math.sin(a); m.tube([[c * R, h - 0.1, s * R], [c * (R + 0.9), 1.0, s * (R + 0.9)], [c * (R + 1.5), 0.05, s * (R + 1.5)]], 0.012, 3); HK.c(m, '#6a4628', 'wood'); m.save().t(c * (R + 1.5), 0, s * (R + 1.5)); m.cyl(0.04, 0.03, 0.25, 4); m.restore(); HK.c(m, '#b8a888', 'rope'); }
  // Teppich
  HK.c(m, '#8a2a2a', 'fabric'); HK.b(m, 0, 0.0, 0, 3.6, 0.03, 2.6, 0.01); HK.c(m, '#e8b84a', 'fabric'); HK.b(m, 0, 0.005, 0, 3.4, 0.03, 2.4); HK.c(m, '#3a5a8a', 'fabric'); HK.b(m, 0, 0.01, 0, 3.1, 0.03, 2.1);
  // Ausstattung: Rollenfass, Globus, Truhe, Kompassständer
  m.save().t(-1.9, 0, -1.2);
  HK.put(m, 'hub_fass', 0, 0, 0, 0, 0.8);
  for (let i = 0; i < 6; i++) { HK.c(m, i % 2 ? '#efe2c0' : '#e2d2a8', 'paper'); m.save().t(Math.cos(i) * 0.12, 0.7, Math.sin(i) * 0.12).rx(0.15 * Math.sin(i * 2)).rz(0.15 * Math.cos(i * 3)); m.cyl(0.045, 0.045, 0.45, 6); HK.c(m, '#a8322e', 'cloth'); m.t(0, 0.2, 0); m.cyl(0.05, 0.05, 0.03, 6, { caps: false }); m.restore(); }
  m.restore();
  m.save().t(1.9, 0, -1.3);
  HK.c(m, '#5a3a22', 'wood'); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; HK.beam(m, [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [0, 0.7, 0], 0.05); }
  HK.c(m, HUB_COL.messing, 'gold', 0.05); m.save().t(0, 1.05, 0).rz(0.4); m.torus(0.36, 0.025, 14, 3); m.restore();
  HK.c(m, '#3a7ab0', 'smooth'); m.save().t(0, 1.05, 0); m.sphere(0.32, { seg: 12, rings: 8 }); m.restore();
  HK.c(m, '#6aa84a', 'smooth'); for (let i = 0; i < 5; i++) { const u = i * 1.3, v = 0.4 + (i % 3) * 0.4; m.save().t(Math.cos(u) * Math.sin(v) * 0.31, 1.05 + Math.cos(v) * 0.31, Math.sin(u) * Math.sin(v) * 0.31); m.sphere(0.1, { seg: 5, rings: 3, sy: 0.5 }); m.restore(); }
  m.restore();
  m.save().t(1.95, 0, 1.2).ry(-0.6);
  HK.c(m, '#7a4a2a', 'wood'); HK.b(m, 0, 0, 0, 0.9, 0.55, 0.55, 0.03); HK.c(m, '#8a5a34', 'wood'); m.save().t(0, 0.55, 0).rz(Math.PI / 2).t(0, -0.45, 0); m.cyl(0.27, 0.27, 0.9, 10, { caps: true }); m.restore();
  HK.c(m, HUB_COL.messing, 'gold'); for (const x of [-0.3, 0.3]) HK.b(m, x, 0, 0, 0.06, 0.84, 0.57); HK.b(m, 0, 0.35, 0.28, 0.12, 0.14, 0.03);
  m.restore();
  m.jitter(0.03, 91);
});
HUB_BAU.hub_kartenzelt = { w: 5, d: 5, core: [], obst: [[0, 0, 0.15, 0.15], [-1.9, -1.2, 0.4, 0.4], [1.9, -1.3, 0.35, 0.35], [1.95, 1.2, 0.5, 0.4]].concat([0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i + 0.5) / 8 * TAU; return [Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.12, 0.12]; })), licht: [[0, 2.3, 0, 7, 1.6, 1.25, 0.8]] };

// Kartentisch (für die Requisite MapTable)
regMesh('hub_kartentisch', (m) => {
  HK.c(m, '#6a4628', 'wood');
  for (const sx of [-1, 1]) { m.save().t(sx * 0.95, 0, 0); m.lathe([[0.16, 0], [0.12, 0.08], [0.07, 0.15], [0.09, 0.4], [0.06, 0.62], [0.1, 0.72], [0.12, 0.78]], 8); m.restore(); HK.b(m, sx * 0.95, 0.0, 0, 0.18, 0.08, 1.2, 0.02); }
  HK.b(m, 0, 0.3, 0, 1.9, 0.08, 0.1);
  HK.c(m, '#8a5a34', 'plank'); HK.b(m, 0, 0.78, 0, 2.5, 0.09, 1.5, 0.03);
  HK.c(m, '#5a3a22', 'wood'); HK.b(m, 0, 0.75, 0, 2.6, 0.06, 1.6, 0.02);
  // Karte (Pergament) mit gemalten Regionen
  HK.c(m, '#ecdcb0', 'paper'); HK.b(m, 0, 0.87, 0, 2.15, 0.012, 1.25);
  const reg = [['#7cc44a', -0.6, -0.25, 0.42], ['#3e8a3a', -0.2, 0.25, 0.36], ['#d87a3a', 0.35, -0.3, 0.32], ['#dfe8f0', 0.75, 0.1, 0.3], ['#6a7a4a', 0.25, 0.32, 0.3], ['#9a7ad8', -0.75, 0.32, 0.25], ['#6a3a5a', 0.85, -0.38, 0.2]];
  reg.forEach(([c, x, z, r], i) => { HK.c(m, c, 'paper'); m.save().t(x, 0.878 + i * 0.0006, z).s(1, 1, 0.75); m.rock(r, { seed: 30 + i, sy: 0.02, noise: 0.5 }); m.restore(); });
  HK.c(m, '#4a8ad0', 'paper'); m.tube([[-1.0, 0.882, 0.1], [-0.4, 0.882, 0.0], [0.1, 0.882, 0.1], [0.6, 0.882, -0.05], [1.0, 0.882, 0.0]], 0.02, 3);
  HK.c(m, '#6a3a22', -1); for (let i = 0; i < 8; i++) { m.save().t(-0.8 + i * 0.22, 0.882, -0.45 + Math.sin(i * 1.3) * 0.3); m.box(0.08, 0.004, 0.02); m.restore(); }
  // Spielfiguren / Marker
  [['#c0392b', -0.55, -0.2], ['#2e6fb0', 0.3, 0.28], ['#f0c040', 0.7, -0.15], ['#2f8a4a', -0.15, 0.2]].forEach(([c, x, z], i) => { HK.c(m, c, 'smooth', 0.15); m.save().t(x, 0.88, z); m.cyl(0.035, 0.025, 0.08, 6); m.t(0, 0.1, 0); m.sphere(0.04, { seg: 6, rings: 4 }); m.restore(); });
  // Kompass, Kerze, Schriftrollen, Tintenfass
  HK.c(m, HUB_COL.messing, 'gold', 0.1); m.save().t(0.85, 0.88, 0.45); m.cyl(0.12, 0.12, 0.03, 12); HK.c(m, '#f4ecd8', 'paper'); m.t(0, 0.031, 0); m.disc(0.1, 12); HK.c(m, '#c0392b', -1); m.box(0.02, 0.005, 0.16); m.restore();
  HK.c(m, '#f4f0e0', 'smooth'); m.save().t(-1.05, 0.88, 0.55); m.cyl(0.04, 0.04, 0.22, 6); HK.c(m, '#ffd070', -1, 2.2); m.t(0, 0.23, 0); m.sphere(0.03, { seg: 5, rings: 3, sy: 1.8 }); m.restore();
  HK.c(m, '#8a8a90', 'metal'); m.save().t(-1.05, 0.875, 0.55); m.cyl(0.08, 0.08, 0.02, 8); m.restore();
  HK.c(m, '#e8dab0', 'paper'); for (const [x, z, a] of [[1.0, -0.5, 0.3], [-0.95, -0.52, -0.2]]) { m.save().t(x, 0.92, z).ry(a).rz(Math.PI / 2).t(0, -0.25, 0); m.cyl(0.05, 0.05, 0.5, 7); m.restore(); }
  HK.c(m, '#1a1a2a', 'smooth'); m.save().t(0.55, 0.88, 0.58); m.cyl(0.05, 0.04, 0.07, 7); m.restore(); HK.c(m, '#f0f0f0', 'feather'); m.save().t(0.55, 0.92, 0.58).rz(0.4); m.card(0.05, 0.28); m.restore();
});

// ---------- Leuchtfeuer: Steinsockel, vier Pfeiler, Bronzebecken ----------
regMesh('hub_leuchtfeuer', (m) => {
  // Stufen (achteckig)
  [[3.1, 0, 0.32, '#9c968c'], [2.65, 0.32, 0.32, '#aaa49a'], [2.2, 0.64, 0.36, '#b4aea2']].forEach(([r, y, h, c]) => { HK.c(m, c, 'cobble'); m.save().t(0, y, 0).ry(Math.PI / 8); m.cyl(r, r, h, 8, { caps: true }); m.restore(); HK.c(m, HK.shade(c, 0.85), 'stone'); m.save().t(0, y + h - 0.04, 0).ry(Math.PI / 8); m.cyl(r + 0.04, r + 0.04, 0.06, 8, { caps: false }); m.restore(); });
  // Runenring auf der obersten Stufe
  HK.c(m, '#ffcf5a', 'rune', 1.1); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; m.save().ry(-a).t(0, 1.005, 1.75); m.box(0.18, 0.012, 0.06); if (i % 2) { m.t(0, 0, 0.1); m.box(0.05, 0.012, 0.12); } m.restore(); }
  // Säule (achteckig, verjüngt) mit Gesims
  HK.c(m, '#a8a296', 'cobble'); m.save().t(0, 1.0, 0).ry(Math.PI / 8); m.cyl(1.05, 0.85, 2.6, 8, { caps: false }); m.restore();
  HK.c(m, '#8e887e', 'stone'); m.save().t(0, 3.5, 0).ry(Math.PI / 8); m.cyl(1.0, 1.25, 0.3, 8, { caps: true }); m.restore();
  // Vier Strebepfeiler
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + Math.PI / 4;
    m.save().ry(a);
    HK.c(m, '#9e988e', 'cobble'); HK.b(m, 0, 1.0, 1.35, 0.5, 2.3, 0.5, 0.06);
    HK.beam(m, [0, 3.2, 1.35], [0, 3.75, 0.95], 0.42, 0.42);
    HK.c(m, HUB_COL.messing, 'gold', 0.15); m.save().t(0, 3.32, 1.35); m.sphere(0.2, { seg: 8, rings: 5 }); m.t(0, 0.18, 0); m.cone(0.09, 0.35, 6); m.restore();
    // Sonnenwappen am Pfeiler
    m.save().t(0, 2.1, 1.62); HK.emblem(m, 0.2, '#e8b84a', 0.5); m.restore();
    m.restore();
  }
  // Bronzebecken
  HK.c(m, '#b07a38', 'gold', 0.08); m.save().t(0, 3.75, 0); m.lathe([[0.5, 0], [0.9, 0.12], [1.45, 0.45], [1.7, 0.78], [1.75, 0.85], [1.55, 0.85], [1.3, 0.6], [0.6, 0.45]], 16); m.restore();
  HK.c(m, '#d8a848', 'gold', 0.15); m.save().t(0, 4.6, 0); m.torus(1.68, 0.07, 20, 5); m.restore();
  // Sonnenstrahlen am Beckenrand
  HK.c(m, '#e8b84a', 'gold', 0.3); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; m.save().ry(-a).t(0, 4.32, 1.62).rx(0.5); m.extrude([[-0.12, 0], [0.12, 0], [0, 0.42]], 0.05); m.restore(); }
  // Glut im Becken
  HK.c(m, '#3a2a22', 'stone'); m.save().t(0, 4.2, 0); m.disc(1.4, 14); m.restore();
  HK.c(m, '#ff8a2a', 'lava', 1.8); for (let i = 0; i < 14; i++) { const a = i * 2.39, d = Math.sqrt(i / 14) * 1.1; m.save().t(Math.cos(a) * d, 4.25, Math.sin(a) * d); m.rock(0.22, { seed: 90 + i, sy: 0.6 }); m.restore(); }
  HK.c(m, '#4a3428', 'bark'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; HK.beam(m, [Math.cos(a) * 1.1, 4.3, Math.sin(a) * 1.1], [Math.cos(a) * 0.15, 4.9, Math.sin(a) * 0.15], 0.16); }
  // Ketten mit Bannern unter dem Becken
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU;
    m.save().ry(-a).t(0, 4.55, 1.62);
    HK.c(m, '#3a3a40', 'metal'); for (let k = 0; k < 4; k++) { m.save().t(0, -0.12 - k * 0.11, 0).rx(k % 2 ? Math.PI / 2 : 0).rz(Math.PI / 2); m.torus(0.045, 0.012, 6, 3); m.restore(); }
    m.save().t(0, -0.55, 0.05); HK.cloth(m, 0.55, 1.15, { col: i % 2 ? '#2f4f9a' : '#a8322e', tail: 'spitz', rows: 4, colsN: 2, windK: 0.7 }); m.t(0, -0.45, 0.03); HK.emblem(m, 0.13, '#f0c860', 0.3); m.restore();
    m.restore();
  }
  m.jitter(0.035, 101).shadeByHeight(0, 1.5, 0.3);
});
HUB_BAU.hub_leuchtfeuer = { obstKreis: [[0, 0, 2.25]], licht: [[0, 6.2, 0, 22, 3.0, 1.75, 0.75], [0, 1.6, 0, 7, 1.2, 0.8, 0.4]], flamme: [0, 4.4, 0] };
// Flammenschichten (werden pro Bild animiert gezeichnet): Zungen aus Drehkörpern
HK.zunge = (h, r) => [[r * 0.45, 0], [r, h * 0.16], [r * 0.92, h * 0.36], [r * 0.6, h * 0.58], [r * 0.26, h * 0.8], [r * 0.06, h * 0.95], [0, h]];
regMesh('hub_flamme', (m) => {
  m.wind(0.3);
  HK.c(m, '#ff5a14', -1, 1.25); m.lathe(HK.zunge(1.25, 0.95), 10);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + 0.3, d = 0.62 + (i % 2) * 0.18, h = 0.65 + ((i * 37) % 5) * 0.13;
    HK.c(m, i % 2 ? '#ff6a18' : '#ff8a24', -1, 1.4);
    m.save().t(Math.cos(a) * d, 0, Math.sin(a) * d).rz(-Math.cos(a) * 0.32).rx(Math.sin(a) * 0.32); m.lathe(HK.zunge(h, 0.3), 6); m.restore();
  }
  m.wind(0);
});
regMesh('hub_flamme_kern', (m) => {
  HK.c(m, '#ffb030', -1, 1.9); m.lathe(HK.zunge(1.05, 0.62), 8);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; HK.c(m, '#ffc848', -1, 2.0); m.save().t(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3); m.lathe(HK.zunge(0.7, 0.25), 6); m.restore(); }
  HK.c(m, '#fff0b0', -1, 2.6); m.save().t(0, 0.02, 0); m.lathe(HK.zunge(0.55, 0.32), 6); m.restore();
});

// ---------- Windmühle ----------
regMesh('hub_muehle', (m) => {
  const H = 7.4;
  HK.c(m, '#8e8980', 'cobble'); m.save().ry(Math.PI / 8); m.cyl(2.45, 2.35, 0.5, 8, { caps: true }); m.restore();
  HK.c(m, '#a8a194', 'cobble'); m.save().t(0, 0.5, 0).ry(Math.PI / 8); m.cyl(2.25, 2.0, 2.4, 8, { caps: false }); m.restore();
  // Holzschindel-Oberteil
  const rows = 8;
  for (let i = 0; i < rows; i++) { const t0 = i / rows, t1 = (i + 1) / rows; HK.c(m, HK.shade('#8a6440', 0.86 + hash3(i, 1, 4) * 0.26), 'shingle'); m.save().t(0, 2.9 + t0 * (H - 2.9), 0).ry(Math.PI / 8); m.cyl(2.0 - t0 * 0.65 + 0.05, 2.0 - t1 * 0.65, (H - 2.9) / rows + 0.08, 8, { caps: false }); m.restore(); }
  HK.c(m, '#e8dcc4', 'smooth'); m.save().t(0, 2.85, 0).ry(Math.PI / 8); m.cyl(2.08, 2.04, 0.15, 8, { caps: false }); m.restore();
  // Galerie
  HK.c(m, '#7a5232', 'plank'); m.save().t(0, 3.0, 0).ry(Math.PI / 8); m.cyl(2.75, 2.75, 0.1, 8, { caps: true }); m.restore();
  HK.c(m, '#5a3a22', 'wood'); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; m.save().ry(a); HK.b(m, 0, 3.1, 2.62, 0.06, 0.75, 0.06); m.restore(); if (i % 2 === 0) { m.save().ry(a); HK.beam(m, [0, 2.3, 2.0], [0, 3.0, 2.6], 0.08); m.restore(); } }
  m.save().t(0, 3.85, 0).ry(Math.PI / 8); m.torus(2.68, 0.045, 8, 3); m.restore();
  // Haube
  HK.c(m, '#6a4a30', 'shingle'); m.save().t(0, H, 0); m.sphere(1.55, { seg: 12, rings: 6, hemi: true, sy: 0.85 }); m.restore();
  HK.c(m, '#4a3020', 'wood'); m.save().t(0, H - 0.05, 0); m.cyl(1.58, 1.58, 0.18, 12, { caps: false }); m.restore();
  HK.c(m, '#e8b84a', 'gold', 0.1); m.save().t(0, H + 1.3, 0); m.sphere(0.12, { seg: 6, rings: 4 }); m.restore();
  // Achse
  HK.c(m, '#4a3020', 'wood'); m.save().t(0, H + 0.2, 0.5).rx(Math.PI / 2); m.cyl(0.18, 0.15, 1.6, 8); m.restore();
  // Tür, Fenster, Stufen
  m.save().t(0, 0.5, 2.18);
  HK.c(m, '#22150e', -1); HK.b(m, 0, 0, -0.02, 1.0, 1.8, 0.04);
  for (let i = 0; i < 5; i++) { HK.c(m, HK.shade('#5a8a5a', 0.85 + hash3(i, 7, 1) * 0.3), 'plank'); HK.b(m, -0.4 + i * 0.2, 0, 0.0, 0.19, 1.75, 0.05); }
  HK.c(m, '#3c281a', 'wood'); for (const s of [-1, 1]) HK.b(m, s * 0.56, 0, 0.02, 0.12, 1.85, 0.12); HK.b(m, 0, 1.85, 0.02, 1.3, 0.12, 0.14);
  m.restore();
  HK.c(m, '#8e8980', 'cobble'); HK.b(m, 0, 0, 2.7, 1.4, 0.25, 0.7, 0.04);
  for (const [a, y] of [[1.3, 1.6], [-1.6, 4.6], [0.4, 5.6]]) { m.save().ry(a).t(0, y, 2.0 - (y - 2.9) * 0.1); HK.c(m, '#ffd27a', 'glow', 0.6); HK.b(m, 0, 0, 0, 0.45, 0.6, 0.04); HK.c(m, '#3c281a', 'wood'); HK.b(m, 0, -0.06, 0.03, 0.6, 0.06, 0.1); HK.b(m, 0, 0.6, 0.03, 0.6, 0.06, 0.1); HK.b(m, 0, 0, 0.03, 0.04, 0.6, 0.05); m.restore(); }
  HK.put(m, 'hub_saecke', 1.4, 0.5, 2.1, 0.3, 0.9);
  m.jitter(0.04, 111).shadeByHeight(0, 1.2, 0.3);
});
regMesh('hub_muehle_fluegel', (m) => {
  // Ursprung = Nabe, Flügel in der XY-Ebene
  HK.c(m, '#4a3020', 'wood'); m.save().rx(Math.PI / 2).t(0, -0.2, 0); m.cyl(0.28, 0.24, 0.4, 8); m.restore();
  for (let i = 0; i < 4; i++) {
    m.save().rz(i * Math.PI / 2 + 0.12);
    HK.c(m, '#6a4a30', 'wood'); HK.b(m, 0, 0, 0.12, 0.14, 5.4, 0.1);
    HK.c(m, '#8a6a48', 'wood');
    for (let k = 1; k <= 8; k++) HK.b(m, 0.38, k * 0.62, 0.12, 0.75, 0.05, 0.05);
    for (const x of [0.12, 0.75]) HK.b(m, x, 0.4, 0.12, 0.05, 5.0, 0.05);
    HK.c(m, '#efe6d2', 'fabric'); m.save().t(0.43, 0.6, 0.08); for (let k = 0; k < 4; k++) { const c = hexRGB(k % 2 ? '#efe6d2' : '#e6dcc6'); m.color(c, 0).mat('fabric'); m.quadFlat([0.0, k * 1.15, 0], [0.6, k * 1.15, 0.02], [0.6, (k + 1) * 1.15, 0.02], [0.0, (k + 1) * 1.15, 0]); } m.restore();
    m.restore();
  }
});
HUB_BAU.hub_muehle = { obstKreis: [[0, 0, 2.3]], fluegel: [0, 7.6, 1.35], licht: [[0, 2.4, 3.0, 5, 1.4, 1.0, 0.5]] };

// ---------- Stallungen: lange Scheune, vorne offen mit Boxen ----------
regMesh('hub_stall', (m) => {
  const w = 10, d = 5, h = 3.0;
  HK.c(m, '#8e8980', 'cobble'); HK.b(m, 0, 0, -1.5, w + 0.3, 0.4, 2.3, 0.05);
  // Rückwand & Seiten (Bretter)
  const wall = (L, H2, z, ry) => { m.save().ry(ry); const n = Math.round(L / 0.3); for (let i = 0; i < n; i++) { HK.c(m, HK.shade('#8a5a34', 0.84 + hash3(i, Math.round(z * 10), 3) * 0.3), 'plank'); HK.b(m, -L / 2 + (i + 0.5) * L / n, 0.35, z, L / n - 0.02, H2 - 0.35, 0.08); } m.restore(); };
  wall(w + 0.1, h, -d / 2 - 0.05, 0);
  wall(d + 0.1, h, w / 2 + 0.05, Math.PI / 2); wall(d + 0.1, h, w / 2 + 0.05, -Math.PI / 2);
  // Innenwand verdeckt den Kollisionskern
  HK.c(m, '#6a4428', 'plank'); HK.b(m, 0, 0.0, -0.45, w - 0.05, h, 0.1);
  // Ständer, Rähm, Streben
  HK.c(m, '#4e3220', 'wood');
  for (let i = 0; i <= 4; i++) { const x = -w / 2 + i * w / 4; HK.b(m, x, 0, d / 2, 0.22, h, 0.22, 0.03); HK.b(m, x, 0, -d / 2, 0.2, h, 0.2); if (i > 0 && i < 4) { HK.beam(m, [x - 0.7, h - 0.15, d / 2], [x, h - 0.85, d / 2], 0.1); HK.beam(m, [x + 0.7, h - 0.15, d / 2], [x, h - 0.85, d / 2], 0.1); } }
  HK.b(m, 0, h - 0.15, d / 2, w + 0.3, 0.24, 0.24);
  // Boxen-Trennwände und Halbtüren
  for (let i = 1; i < 4; i++) { const x = -w / 2 + i * w / 4; HK.c(m, '#7a5232', 'plank'); HK.b(m, x, 0, 1.0, 0.08, 1.35, 2.9, 0.02); HK.c(m, '#4e3220', 'wood'); HK.b(m, x, 1.35, 1.0, 0.12, 0.1, 2.95); }
  for (let i = 0; i < 4; i++) {
    const x0 = -w / 2 + i * w / 4, open = i === 1 || i === 3;
    m.save().t(x0 + 0.12, 0.05, d / 2 + 0.05).ry(open ? -1.2 : 0);
    HK.c(m, i % 2 ? '#9a3a2e' : '#7a5232', 'plank'); HK.b(m, w / 8 - 0.1, 0, 0, w / 4 - 0.35, 1.25, 0.07);
    HK.c(m, '#e8e0cc', 'wood'); HK.beamXY(m, 0.1, 0.1, w / 4 - 0.4, 1.15, 0.04, 0.09, 0.02); HK.b(m, w / 8 - 0.1, 0.05, 0.04, w / 4 - 0.4, 0.09, 0.02); HK.b(m, w / 8 - 0.1, 1.1, 0.04, w / 4 - 0.4, 0.09, 0.02);
    m.restore();
    // Heu und Raufe in der Box
    HK.c(m, '#d8b860', 'thatch'); m.save().t(x0 + w / 8, 0.05, 0.3); m.sphere(0.7, { seg: 8, rings: 4, hemi: true, sy: 0.45, noise: 0.35, seed: i }); m.restore();
    HK.c(m, '#5a3a22', 'wood'); HK.b(m, x0 + w / 8, 1.2, -0.25, 1.2, 0.08, 0.35); for (let k = 0; k < 6; k++) HK.b(m, x0 + w / 8 - 0.5 + k * 0.2, 1.2, -0.08, 0.03, 0.55, 0.03);
    HK.c(m, '#d8b860', 'thatch'); m.save().t(x0 + w / 8, 1.3, -0.25); m.box(1.1, 0.4, 0.3, { bevel: 0.1 }); m.restore();
  }
  // Boden in den Boxen: Stroh
  HK.c(m, '#c8a858', 'thatch'); HK.b(m, 0, 0.0, 1.0, w - 0.1, 0.05, 2.9);
  // Dach (Stroh, First entlang x)
  HK.dach(m, { len: w + 0.1, d2: d / 2 + 0.12, y: h, k: 0.7, ov: 0.55, ovx: 0.45, typ: 'stroh', col: '#c4a05a', putz: '#8a5a34', balken: '#4e3220', moos: true, seed: 121 });
  // Heuboden-Luke im Giebel, Laterne, Hufeisen
  HK.put(m, 'hub_laterne_haengend', -2.5, 2.15, d / 2 + 0.1); HK.put(m, 'hub_laterne_haengend', 2.5, 2.15, d / 2 + 0.1);
  HK.c(m, '#5a5a62', 'metal'); m.save().t(0, 2.55, d / 2 + 0.14); m.torus(0.13, 0.03, 10, 3); m.restore();
  m.jitter(0.04, 122).shadeByHeight(0, 1.2, 0.3);
});
HUB_BAU.hub_stall = { w: 10, d: 5, core: [[-5, -2.5, 5, -0.5]], obst: [[-5, 1.0, 0.15, 1.5], [5, 1.0, 0.15, 1.5], [-2.5, 1.0, 0.08, 1.45], [0, 1.0, 0.08, 1.45], [2.5, 1.0, 0.08, 1.45], [-5, 2.5, 0.15, 0.15], [5, 2.5, 0.15, 0.15]], licht: [[-2.5, 2.0, 3.0, 5, 1.4, 1.0, 0.5], [2.5, 2.0, 3.0, 5, 1.4, 1.0, 0.5]] };

// ---------- Brücke (über den Bach, entlang z) ----------
regMesh('hub_bruecke', (m) => {
  const L = 8.6, Wd = 3.9;
  // Bohlen
  const n = Math.round(L / 0.32);
  for (let i = 0; i < n; i++) { HK.c(m, HK.shade('#9a6a3e', 0.84 + hash3(i, 1, 5) * 0.3), 'plank'); m.save().t((hash3(i, 2, 5) - 0.5) * 0.06, 0.0, -L / 2 + (i + 0.5) * L / n).rx((hash3(i, 3, 5) - 0.5) * 0.03); m.box(Wd + 0.15, 0.08, L / n - 0.025); m.restore(); }
  // Tragbalken & Bogen
  HK.c(m, '#5a3a22', 'wood');
  for (const s of [-1, 1]) {
    HK.b(m, s * (Wd / 2 - 0.1), -0.32, 0, 0.24, 0.28, L);
    const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([s * (Wd / 2 - 0.12), -1.6 + Math.sin(t * Math.PI) * 1.25, -L / 2 + 0.6 + t * (L - 1.2)]); }
    m.tube(pts, 0.16, 6);
    for (let i = 1; i < 10; i += 2) { const p = pts[i]; HK.b(m, p[0], p[1], p[2], 0.14, -p[1] - 0.3, 0.14); }
  }
  // Geländer
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 4; i++) { const z = -L / 2 + 0.3 + i * (L - 0.6) / 4; HK.c(m, '#6a4628', 'wood'); HK.b(m, s * (Wd / 2 + 0.02), -0.1, z, 0.16, 1.15, 0.16, 0.03); HK.c(m, '#4a3020', 'wood'); m.save().t(s * (Wd / 2 + 0.02), 1.05, z); m.cone(0.12, 0.14, 4); m.restore(); }
    HK.c(m, '#7a5232', 'wood'); HK.b(m, s * (Wd / 2 + 0.02), 0.92, 0, 0.12, 0.1, L - 0.5, 0.03);
    for (let i = 0; i < 4; i++) { const z0 = -L / 2 + 0.3 + i * (L - 0.6) / 4, z1 = z0 + (L - 0.6) / 4; HK.beam(m, [s * (Wd / 2 + 0.02), 0.1, z0 + 0.1], [s * (Wd / 2 + 0.02), 0.85, z1 - 0.1], 0.07); }
  }
  // Pfosten-Laternen an den Enden
  for (const s of [-1, 1]) for (const e of [-1, 1]) if (s === e) { HK.c(m, '#5a3a22', 'wood'); HK.b(m, s * (Wd / 2 + 0.02), 1.0, e * (L / 2 - 0.3), 0.12, 0.85, 0.12); HK.b(m, s * (Wd / 2 - 0.2), 1.78, e * (L / 2 - 0.3), 0.5, 0.07, 0.07); HK.put(m, 'hub_laterne_haengend', s * (Wd / 2 - 0.4), 1.3, e * (L / 2 - 0.3)); }
  m.jitter(0.04, 131);
});
HUB_BAU.hub_bruecke = { licht: [[1.3, 1.6, -4.0, 6, 1.5, 1.05, 0.5], [-1.3, 1.6, 4.0, 6, 1.5, 1.05, 0.5]] };

// ---------- Steg mit Boot ----------
regMesh('hub_steg', (m) => {
  const L = 4.6, Wd = 2.05;
  for (let i = 0; i < 14; i++) { HK.c(m, HK.shade('#8a6038', 0.82 + hash3(i, 1, 7) * 0.32), 'plank'); HK.b(m, 0, -0.06, -0.3 + (i + 0.5) * L / 14, Wd + (hash3(i, 2, 7) - 0.5) * 0.12, 0.08, L / 14 - 0.03); }
  HK.c(m, '#4a3020', 'wood'); for (const s of [-1, 1]) { HK.b(m, s * (Wd / 2 - 0.1), -0.25, L / 2 - 0.3, 0.14, 0.18, L); for (const z of [0.6, 2.2, 3.9]) { m.save().t(s * (Wd / 2), -1.6, z); m.cyl(0.11, 0.1, 2.0, 7, { noise: 0.1, seed: z * 10 }); m.restore(); } }
  HK.c(m, '#5a3a22', 'wood'); m.save().t(Wd / 2, 0, 3.9); m.cyl(0.11, 0.1, 0.7, 7); m.restore();
  HK.c(m, '#b8a888', 'rope'); m.save().t(Wd / 2, 0.45, 3.9); m.torus(0.13, 0.03, 9, 3); m.restore(); m.save().t(-0.5, 0.06, 3.6); m.torus(0.16, 0.045, 10, 3); m.t(0, 0.06, 0); m.torus(0.13, 0.04, 10, 3); m.restore();
  HK.put(m, 'hub_fass', -0.55, 0.0, 1.2, 0, 0.75);
  HK.put(m, 'hub_kiste', 0.45, 0.0, 0.5, 0.3, 0.7);
  // Angel
  HK.c(m, '#8a6a4a', 'wood'); HK.beam(m, [-0.6, 0.0, 3.8], [-1.3, 1.6, 5.8], 0.025);
  HK.c(m, '#e8e8e8', 'rope'); m.save().t(-1.3, -0.1, 5.8); m.cyl(0.004, 0.004, 1.7, 3); m.restore();
  HK.c(m, '#e84a3a', 'smooth'); m.save().t(-1.3, -0.12, 5.8); m.sphere(0.04, { seg: 5, rings: 3 }); m.restore();
});

// ---------- Wachturm (Holz, Plattform, Glocke) ----------
regMesh('hub_wachturm', (m) => {
  const s0 = 1.25, s1 = 0.95, H = 4.6;
  HK.c(m, '#5a3a22', 'wood');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { HK.pole(m, [sx * s0, 0, sz * s0], [sx * s1, H + 2.3, sz * s1], 0.13, 7); HK.c(m, '#8e8980', 'cobble'); HK.b(m, sx * s0, 0, sz * s0, 0.45, 0.3, 0.45, 0.05); HK.c(m, '#5a3a22', 'wood'); }
  for (const y of [1.4, 3.0]) { const k = y / (H + 2.3), s = lerp(s0, s1, k); for (let i = 0; i < 4; i++) { m.save().ry(i * Math.PI / 2); HK.beam(m, [-s, y, s], [s, y + 1.3, s], 0.09); HK.b(m, 0, y - 0.05, s, s * 2, 0.12, 0.12); m.restore(); } }
  // Plattform
  const sp = lerp(s0, s1, H / (H + 2.3)) + 0.35;
  HK.c(m, '#8a6038', 'plank'); HK.b(m, 0, H, 0, sp * 2 + 0.2, 0.12, sp * 2 + 0.2, 0.02);
  HK.c(m, '#6a4628', 'wood'); for (let i = 0; i < 4; i++) { m.save().ry(i * Math.PI / 2); HK.b(m, 0, H + 0.95, sp, sp * 2 + 0.2, 0.1, 0.1); for (let k = 0; k < 7; k++) HK.b(m, -sp + 0.1 + k * (sp * 2 - 0.2) / 6, H + 0.1, sp, 0.07, 0.85, 0.07); m.restore(); }
  // Dach
  HK.c(m, '#8a4434', 'shingle'); m.save().t(0, H + 2.3, 0).ry(Math.PI / 4); m.cyl(sp * 1.65, 0.05, 1.6, 4, { caps: true }); m.restore();
  HK.c(m, '#e8b84a', 'gold', 0.1); m.save().t(0, H + 3.9, 0); m.sphere(0.1, { seg: 6, rings: 4 }); m.restore();
  // Glocke
  HK.c(m, '#4a3020', 'wood'); HK.b(m, 0, H + 2.05, 0, 1.5, 0.1, 0.1);
  HK.put(m, 'hub_glocke', 0, H + 1.45, 0, 0, 0.9);
  // Leiter
  HK.c(m, '#7a5232', 'wood'); for (const x of [-0.3, 0.3]) HK.beam(m, [x, 0, s0 + 0.6], [x, H, sp - 0.1], 0.07);
  for (let k = 0; k < 13; k++) { const t = (k + 0.5) / 13; HK.b(m, 0, t * H - 0.02, lerp(s0 + 0.6, sp - 0.1, t), 0.6, 0.05, 0.05); }
  // Wimpel
  m.save().t(0, H + 4.0, 0); HK.c(m, '#3a3a40', 'metal'); m.cyl(0.02, 0.02, 0.6, 4); m.t(0.03, 0.55, 0).rz(-Math.PI / 2); HK.cloth(m, 0.2, 0.7, { col: '#2f4f9a', tail: 'schwalbe', rows: 3, colsN: 2, windK: 1 }); m.restore();
  m.jitter(0.04, 141).shadeByHeight(0, 1.0, 0.3);
});
HUB_BAU.hub_wachturm = { obst: [[-1.25, -1.25, 0.25, 0.25], [1.25, -1.25, 0.25, 0.25], [-1.25, 1.25, 0.25, 0.25], [1.25, 1.25, 0.25, 0.25]] };

// ---------- Portalplatz: Steinkreis mit Stufen, Feuerschalen ----------
regMesh('hub_feuerschale', (m) => {
  HK.c(m, '#8e8980', 'cobble'); m.save().ry(Math.PI / 8); m.cyl(0.45, 0.4, 0.3, 8); m.restore();
  HK.c(m, '#3a3a40', 'metal'); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; HK.beam(m, [Math.cos(a) * 0.32, 0.3, Math.sin(a) * 0.32], [Math.cos(a) * 0.12, 1.35, Math.sin(a) * 0.12], 0.05); }
  HK.c(m, '#5a4a40', 'metal'); m.save().t(0, 1.25, 0); m.lathe([[0.15, 0], [0.42, 0.18], [0.5, 0.32], [0.45, 0.32], [0.3, 0.2]], 10); m.restore();
  HK.c(m, '#ff8a2a', 'lava', 1.6); for (let i = 0; i < 5; i++) { m.save().t(Math.cos(i * 1.3) * 0.18, 1.48, Math.sin(i * 1.3) * 0.18); m.rock(0.12, { seed: 150 + i }); m.restore(); }
});
regMesh('hub_portalplatz', (m) => {
  HK.c(m, '#9a948a', 'cobble'); m.save().ry(Math.PI / 12); m.cyl(4.3, 4.3, 0.05, 12, { caps: true }); m.restore();
  HK.c(m, '#b0aa9e', 'marble'); m.save().ry(Math.PI / 12); m.cyl(3.3, 3.3, 0.1, 12, { caps: true }); m.restore();
  HK.c(m, '#e8b84a', 'rune', 0.9); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; m.save().ry(-a).t(0, 0.105, 2.85); m.box(0.5, 0.01, 0.08); m.restore(); }
  // Steinkreis-Menhire
  for (const a of [-2.3, -1.6, 1.6, 2.3]) { m.save().ry(a).t(0, 0, 3.9); HK.put(m, 'hub_menhir', 0, 0, 0, 0, 0.75); m.restore(); }
  m.jitter(0.04, 161);
});
HUB_BAU.hub_portalplatz = { obstKreis: [-2.3, -1.6, 1.6, 2.3].map((a) => [Math.sin(a) * 3.9, Math.cos(a) * 3.9, 0.5]) };

// ---------- Rundbank um die Dorflinde ----------
regMesh('hub_rundbank', (m) => {
  const n = 8, r0 = 0.95, r1 = 1.4;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    m.save().ry(-a);
    HK.c(m, HK.shade('#9a6a3e', 0.9 + hash3(i, 1, 3) * 0.2), 'plank'); HK.b(m, 0, 0.42, (r0 + r1) / 2, 2 * Math.tan(Math.PI / n) * r1 * 0.98, 0.06, r1 - r0);
    HK.c(m, '#6a4628', 'wood'); HK.b(m, 0, 0, r1 - 0.12, 0.08, 0.42, 0.08); HK.b(m, 0, 0, r0 + 0.1, 0.08, 0.42, 0.08);
    HK.c(m, '#8a5a34', 'plank'); m.save().t(0, 0.62, r1 + 0.02).rx(-0.15); m.box(2 * Math.tan(Math.PI / n) * r1, 0.28, 0.05); m.restore();
    m.restore();
  }
  m.jitter(0.04, 171);
});
// ---------- Wäscheleine (4 m entlang x) mit Wäsche im Wind ----------
regMesh('hub_waescheleine', (m) => {
  HK.c(m, '#6a4628', 'wood');
  for (const x of [-1.9, 1.9]) { HK.b(m, x, 0, 0, 0.1, 2.05, 0.1); HK.b(m, x, 1.95, 0, 0.08, 0.06, 0.5); }
  HK.c(m, '#d8d0bc', 'rope');
  const pts = HK.sag([-1.9, 1.98, 0], [1.9, 1.98, 0], 0.18, 10);
  m.tube(pts, 0.012, 3);
  const teile = [[-1.3, '#e8e4da', 0.55, 0.75], [-0.6, '#4a6aa8', 0.45, 0.55], [0.05, '#c85a4a', 0.5, 0.7], [0.75, '#f0e8c8', 0.7, 0.9], [1.4, '#6a9a5a', 0.38, 0.5]];
  for (const [x, c, w, h] of teile) {
    const t = (x + 1.9) / 3.8, y = 1.98 - Math.sin(t * Math.PI) * 0.18;
    m.save().t(x, y, 0.0); HK.cloth(m, w, h, { col: c, rows: 3, colsN: 2, windK: 0.9, tail: 'gerade' }); m.restore();
    HK.c(m, '#a07a4a', 'wood'); for (const s of [-1, 1]) { m.save().t(x + s * w * 0.35, y + 0.02, 0.01); m.box(0.025, 0.08, 0.03); m.restore(); }
  }
});
for (let v = 0; v < 4; v++) HUB_BAU['hub_stand' + v] = { obst: [[0, 0.45, 1.4, 0.3], [-1.34, -0.55, 0.12, 0.12], [1.34, -0.55, 0.12, 0.12]].concat(v === 0 ? [[1.0, 1.1, 0.3, 0.3], [-1.6, 0.9, 0.45, 0.35]] : v === 1 ? [[-1.65, 0.6, 0.35, 0.35]] : v === 2 ? [[-1.7, 0.9, 0.3, 0.3], [1.75, 0.75, 0.35, 0.35]] : [[1.75, 0.6, 0.4, 0.35]]) };
// ---------- Oswins Runensockel mit schwebendem Kristall ----------
regMesh('hub_runensockel', (m) => {
  HK.c(m, '#8c877e', 'cobble'); m.save().ry(Math.PI / 6); m.cyl(0.55, 0.5, 0.2, 6); m.restore();
  HK.c(m, '#a39d92', 'marble'); m.save().t(0, 0.2, 0).ry(Math.PI / 6); m.cyl(0.36, 0.28, 0.75, 6, { caps: false }); m.t(0, 0.75, 0); m.cyl(0.32, 0.42, 0.16, 6); m.restore();
  HK.c(m, '#7ad8ff', 'rune', 1.0); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.PI / 6; m.save().ry(-a).t(0, 0.55, 0.3); m.box(0.08, 0.22, 0.02); m.restore(); }
  HK.c(m, '#6a9a44', 'moss'); m.save().t(0.1, 0.18, 0.1); m.sphere(0.3, { seg: 6, rings: 3, hemi: true, sy: 0.3, noise: 0.4, seed: 3 }); m.restore();
});
regMesh('hub_schwebekristall', (m) => {
  HK.c(m, '#9ae6ff', 'crystal', 1.1); m.crystal(0.16, 0.55, { seg: 6 }); m.save().s(1, -1, 1); m.crystal(0.16, 0.35, { seg: 6 }); m.restore();
  HK.c(m, '#c8f4ff', 'crystal', 1.4); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; m.save().t(Math.cos(a) * 0.32, 0.15 + i * 0.08, Math.sin(a) * 0.32).rz(0.4).rx(0.3 * i); m.crystal(0.05, 0.18, { seg: 4 }); m.restore(); }
});
regMesh('hub_runenring', (m) => { HK.c(m, '#7ad8ff', 'rune', 1.2); m.torus(0.48, 0.02, 20, 3); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.save().ry(-a).t(0, 0, 0.48); m.box(0.07, 0.07, 0.015); m.restore(); } });
