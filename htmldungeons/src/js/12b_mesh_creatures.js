// Kreatur-Meshes (Teil 1): Grundbausteine für organische Körper + Vierbeiner und Insekten.
// Die Baupläne in 07b_creatures.js rufen diese Funktionen zur Laufzeit auf. Jede Farb-/Optionsvariante wird einmal als Mesh
// registriert (ID 'cr_<art>_<hash>_<teil>') und danach nur noch instanziert gezeichnet. Maße in Einheitsgröße (scale 1);
// die Skalierung kommt über ms (Mesh-Skalierung) und die Gelenkpositionen im Bauplan.

// ---------- Register ----------
function crHash(o) { const s = typeof o === 'string' ? o : JSON.stringify(o); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
// Mesh einmalig registrieren; liefert die ID
function crReg(kind, key, part, fn) { const id = 'cr_' + kind + '_' + key + '_' + part; if (!MESHES[id]) regMesh(id, fn); return id; }

// ---------- Farben ----------
function crC(c) { return Array.isArray(c) ? [c[0], c[1], c[2]] : hexRGB(c); }
function crMul(c, k) { c = crC(c); return [c[0] * k, c[1] * k, c[2] * k]; }
function crMix(a, b, t) { a = crC(a); b = crC(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function crLum(c) { c = crC(c); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function crHSL(c) {
  c = crC(c); const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === c[0] ? (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0) : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4; h /= 6; }
  return [h, s, l];
}
function crShift(c, dh = 0, ds = 0, dl = 0) { const q = crHSL(c); return hsl(q[0] + dh, clamp(q[1] + ds, 0, 1), clamp(q[2] + dl, 0, 1)); }
function crSat(c) { return crHSL(c)[1]; }

// ---------- Nachbearbeitung ----------
// Vertexfarben ab Index i0 nach Position umfärben: fn(x,y,z,rgb,em) -> [r,g,b(,em)] | null
function crPaint(mb, i0, fn) {
  const P = mb.P, C = mb.C, n = mb.count, rgb = [0, 0, 0];
  for (let i = i0; i < n; i++) {
    rgb[0] = C[i * 4]; rgb[1] = C[i * 4 + 1]; rgb[2] = C[i * 4 + 2];
    const r = fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], rgb, C[i * 4 + 3]);
    if (r) { C[i * 4] = r[0]; C[i * 4 + 1] = r[1]; C[i * 4 + 2] = r[2]; if (r.length > 3) C[i * 4 + 3] = r[3]; }
  }
}
// Umgebungsverdeckung ab i0 multiplizieren: fn(x,y,z) -> Faktor
function crAO(mb, i0, fn) { const P = mb.P, X = mb.X; for (let i = i0; i < mb.count; i++) X[i * 3 + 2] *= clamp(fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), 0, 1); }
// Farbrauschen (fleckige Natur-Variation)
function crNoise(mb, i0, amt, freq = 6, seed = 1) { crPaint(mb, i0, (x, y, z, c) => { const f = 1 + (fbm3(x * freq + 3.1, y * freq, z * freq, seed, 2) - 0.5) * 2 * amt; return [c[0] * f, c[1] * f, c[2] * f]; }); }
// Wind-Gewicht ab i0 setzen: fn(x,y,z) -> 0..1
function crWind(mb, i0, fn) { const P = mb.P, X = mb.X; for (let i = i0; i < mb.count; i++) X[i * 3 + 1] = clamp(fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), 0, 1); }

// ---------- Kurven ----------
function crCat(a, b, c, d, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); }
// Schlüsselwerte K = [[t, w1, w2, …], …] (nach t sortiert) weich interpolieren -> [w1, w2, …]
function crKeys(K, t) {
  const n = K.length; if (t <= K[0][0]) return K[0].slice(1); if (t >= K[n - 1][0]) return K[n - 1].slice(1);
  let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++;
  const k0 = K[Math.max(0, i - 1)], k1 = K[i], k2 = K[i + 1], k3 = K[Math.min(n - 1, i + 2)];
  const u = (t - k1[0]) / ((k2[0] - k1[0]) || 1), out = [];
  for (let j = 1; j < k1.length; j++) out.push(crCat(k0[j], k1[j], k2[j], k3[j], u));
  return out;
}
// Quadratische Bézierkurve als Punktliste
function crBez(a, b, c, n = 6) { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1], u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]]); } return o; }
// Punkt auf Polylinie (t 0..1, gleichmäßig nach Index)
function crAlong(pts, t) { const f = clamp(t, 0, 1) * (pts.length - 1), i = Math.min(Math.floor(f), pts.length - 2), u = f - i, a = pts[i], b = pts[i + 1]; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; }

// ---------- Flächen ----------
// Gitterfläche f(u,v) -> [x,y,z], u ∈ [0,1] ringsum (geschlossen wenn wrap), v ∈ [0,1] entlang. Glatte Normalen aus Nachbarpunkten.
// o: {wrap, ref(u,v)->Mittelpunkt (Normalen zeigen davon weg), flip, uu, vv (UV-Kacheln)}
function crSurf(mb, nu, nv, f, o = {}) {
  const wrap = o.wrap !== false, G = [], N = [];
  for (let j = 0; j <= nv; j++) { const row = []; for (let i = 0; i <= nu; i++) row.push(f(wrap && i === nu ? 0 : i / nu, j / nv)); G.push(row); }
  for (let j = 0; j <= nv; j++) {
    const row = [];
    for (let i = 0; i <= nu; i++) {
      const iL = i > 0 ? i - 1 : (wrap ? nu - 1 : 0), iR = i < nu ? i + 1 : (wrap ? 1 : nu);
      const jD = Math.max(0, j - 1), jU = Math.min(nv, j + 1);
      const a = G[j][iR], b = G[j][iL], c = G[jU][i], d = G[jD][i];
      const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let n = [dv[1] * du[2] - dv[2] * du[1], dv[2] * du[0] - dv[0] * du[2], dv[0] * du[1] - dv[1] * du[0]];
      const l = Math.hypot(n[0], n[1], n[2]);
      if (l < 1e-10) { row.push(null); continue; }
      n = [n[0] / l, n[1] / l, n[2] / l];
      if (o.flip) n = [-n[0], -n[1], -n[2]];
      if (o.ref) { const r = o.ref(i / nu, j / nv), p = G[j][i]; if ((p[0] - r[0]) * n[0] + (p[1] - r[1]) * n[1] + (p[2] - r[2]) * n[2] < 0) n = [-n[0], -n[1], -n[2]]; }
      row.push(n);
    }
    N.push(row);
  }
  // Pole (entartete Normalen): Mittel der Nachbarreihe bzw. Richtung vom Bezugspunkt
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) if (!N[j][i]) {
    const jj = j === 0 ? 1 : j === nv ? nv - 1 : j; let s = [0, 0, 0];
    for (let k = 0; k <= nu; k++) { const q = N[jj][k]; if (q) { s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; } }
    const l = Math.hypot(s[0], s[1], s[2]); N[j][i] = l > 1e-6 ? [s[0] / l, s[1] / l, s[2] / l] : [0, j === 0 ? -1 : 1, 0];
  }
  const uu = o.uu || 2, vv = o.vv || 2;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    for (const k of [0, 2, 1, 0, 3, 2]) { const a = q[k][0], b = q[k][1], p = G[b][a], n = N[b][a]; mb.v(p[0], p[1], p[2], n[0], n[1], n[2], a / nu * uu, b / nv * vv); }
  }
  return mb;
}
// Loft entlang einer Achse (Standard Z): sec(t) -> [x, y, z, rx, ry, oben, unten]; runde Enden (cap0/cap1), Querschnitt-Ellipse
function crLoft(mb, nu, nv, sec, o = {}) {
  const m = o.m || 4, c0 = o.cap0 !== false, c1 = o.cap1 !== false;
  const capF = (t) => { if ((t < 0.5 && !c0) || (t >= 0.5 && !c1)) return 1; return Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), m)), 1 / m); };
  const tv = (v) => o.even ? v : (c0 && c1 ? 0.5 - 0.5 * Math.cos(Math.PI * v) : c0 ? 1 - Math.cos(Math.PI * 0.5 * v) : c1 ? Math.sin(Math.PI * 0.5 * v) : v);
  const ctr = (v) => { const s = sec(tv(v)); return [s[0], s[1], s[2]]; };
  return crSurf(mb, nu, nv, (u, v) => {
    const t = tv(v), s = sec(t), f = capF(t), a = u * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const ry = (sa > 0 ? (s[5] ?? 1) : (s[6] ?? 1)) * s[4];
    const sq = o.sq || 1, cx = Math.sign(ca) * Math.pow(Math.abs(ca), sq), sy = Math.sign(sa) * Math.pow(Math.abs(sa), sq);
    const w = o.wob ? 1 + o.wob(a, t) : 1;
    return [s[0] + cx * s[3] * f * w, s[1] + sy * ry * f * w, s[2]];
  }, { ref: (u, v) => ctr(v), uu: o.uu, vv: o.vv });
}
// Ellipsoid
function crEll(mb, x, y, z, rx, ry, rz, o = {}) {
  mb.save().t(x, y, z); if (o.ry) mb.ry(o.ry); if (o.rx) mb.rx(o.rx); if (o.rz) mb.rz(o.rz);
  mb.s(rx, ry, rz).sphere(1, { seg: o.seg || 12, rings: o.rings || 8, noise: o.noise, seed: o.seed, flat: o.flat, hemi: o.hemi });
  mb.restore(); return mb;
}
// Zacke/Fellbüschel (flach schattiert): Basis b, Spitze t, Breite w, Dicke d, Farbverlauf cb -> ct (+ Leuchten emB/emT)
function crSpike(mb, b, t, w, d, cb, ct, up = [0, 1, 0]) {
  const ax = V3.norm(V3.sub(t, b)); let sd = V3.cross(ax, up); if (Math.hypot(sd[0], sd[1], sd[2]) < 1e-4) sd = V3.cross(ax, [1, 0, 0]); sd = V3.norm(sd);
  const nn = V3.norm(V3.cross(sd, ax));
  const p = (a, k) => [b[0] + sd[0] * a + nn[0] * k, b[1] + sd[1] * a + nn[1] * k, b[2] + sd[2] * a + nn[2] * k];
  const A = p(w, 0), B = p(0, d), C = p(-w, 0), D = p(0, -d);
  const cs = [cb || mb.col, cb || mb.col, ct || mb.col];
  mb.triFlat(A, B, t, [0, 0], [1, 0], [0.5, 1], cs); mb.triFlat(B, C, t, [0, 0], [1, 0], [0.5, 1], cs);
  mb.triFlat(C, D, t, [0, 0], [1, 0], [0.5, 1], cs); mb.triFlat(D, A, t, [0, 0], [1, 0], [0.5, 1], cs);
  return mb;
}
// Gebogenes Horn/Kralle/Zahn als Röhre (spitz zulaufend)
function crHorn(mb, pts, r0, r1 = 0.002, seg = 7) { return mb.tube(pts, (t) => lerp(r0, r1, Math.pow(t, 0.85)), seg); }
// Auge (schaut entlang +Z): r Radius, col Iris-/Leuchtfarbe, em Leuchten; o.sclera = weißes Cartoon-Auge
function crEyeMesh(mb, r, col, em = 0, o = {}) {
  const c = crC(col), glow = em > 0.05;
  mb.mat(-1);
  if (o.sclera) {
    mb.save().color(o.scleraCol || [0.96, 0.95, 0.9], 0); mb.s(1, o.sy || 1, 0.8).sphere(r, { seg: 12, rings: 8 }); mb.restore();
    mb.save().t(0, -r * 0.05, r * 0.5).color(glow ? crMix(c, [1, 1, 1], 0.2) : c, glow ? em : 0); mb.s(1, (o.sy || 1) * 1.05, 0.55).sphere(r * 0.62, { seg: 10, rings: 6 }); mb.restore();
    if (!glow) { mb.save().t(0, -r * 0.05, r * 0.72).color([0.02, 0.02, 0.03], 0); mb.s(1, 1.1, 0.4).sphere(r * 0.34, { seg: 8, rings: 5 }); mb.restore(); }
  } else if (glow) {
    mb.save().color(crMul(c, 0.85), em * 0.8); mb.s(1, o.sy || 1, 0.75).sphere(r, { seg: 10, rings: 7 }); mb.restore();
    mb.save().t(0, 0, r * 0.45).color(crMix(c, [1, 1, 1], 0.6), em * 1.25); mb.s(1, o.sy || 1, 0.55).sphere(r * 0.62, { seg: 8, rings: 5 }); mb.restore();
    if (o.slit) { mb.save().t(0, 0, r * 0.74).color([0.05, 0.02, 0.02], 0); mb.s(0.22, 0.9, 0.3).sphere(r * 0.7, { seg: 6, rings: 4 }); mb.restore(); }
  } else {
    mb.save().color(c, 0); mb.s(1, o.sy || 1, 0.85).sphere(r, { seg: 10, rings: 7 }); mb.restore();
    mb.save().t(0, 0, r * 0.55).color(crMix(c, [0.45, 0.3, 0.15], 0.35), 0); mb.s(1, o.sy || 1, 0.5).sphere(r * 0.62, { seg: 8, rings: 5 }); mb.restore();
    mb.save().t(0, 0, r * 0.78).color([0.01, 0.01, 0.01], 0); mb.s(1, 1, 0.4).sphere(r * 0.36, { seg: 6, rings: 4 }); mb.restore();
  }
  // Glanzpunkt
  mb.save().t(r * 0.3, r * 0.38, r * 0.8).color([1, 1, 1], 1.6); mb.sphere(r * 0.16, { seg: 6, rings: 3 }); mb.restore();
  return mb;
}
// Mehrere Glieder-Röhren mit Kugelgelenken: pts, Radien
function crLimb(mb, pts, r0, r1, seg = 8, joint = true) {
  mb.tube(pts, (t) => lerp(r0, r1, t), seg);
  if (joint) { mb.save().t(pts[0][0], pts[0][1], pts[0][2]).sphere(r0 * 1.02, { seg, rings: 5 }).restore(); }
  return mb;
}

// ======================================================================
// Vierbeiner (quadDef): Arten hund (Wolf/Hund), fuchs, eber, lama
// ======================================================================
function crQuadSpecies(o) {
  if (o.species) return o.species;
  return o.tusks ? 'eber' : 'hund';
}
// Artparameter (Einheitsgröße, Koordinaten relativ zum Wurzelgelenk; Boden bei -rootY)
function crQuadSpec(sp) {
  const S = {
    sp, rootY: 0.62, zb: -0.52, zf: 0.5,
    // Rumpf-Schlüssel: [t, y, rx, ry, unten]
    body: [[0, 0.07, 0.13, 0.14, 1], [0.2, 0.06, 0.16, 0.17, 1], [0.45, 0.07, 0.14, 0.15, 0.75], [0.72, 0.03, 0.18, 0.21, 1.08], [1, 0.07, 0.15, 0.17, 1]],
    neckPiv: [0, 0.14, 0.4], neckTop: [0, 0.08, 0.12], neckR: 0.12, headS: 1, snoutL: 0.2, snoutW: 1, snoutPiv: [0, 0.075, 0.27],
    ear: 'spitz', earH: 0.14, earW: 0.058, earPiv: [0.07, 0.185, 0.13], eyePiv: [0.06, 0.12, 0.255], eyeR: 0.028,
    tail: 'busch', tailR: 0.075, tailLen: 1, tailPiv: [0, 0.1, -0.5],
    legF: [0.12, -0.04, 0.3], legB: [0.11, -0.02, -0.3], legT: 1, foot: 'pfote', ridge: 1, ruff: 1, wool: 0,
  };
  if (sp === 'fuchs') {
    S.body = S.body.map((k) => [k[0], k[1], k[2] * 0.85, k[3] * 0.88, k[4]]); S.legT = 0.8; S.snoutL = 0.24; S.snoutW = 0.85;
    S.earH = 0.19; S.earW = 0.07; S.tailR = 0.11; S.tailLen = 1.25; S.ridge = 0.3; S.ruff = 0.6; S.neckR = 0.1;
  } else if (sp === 'eber') {
    S.body = [[0, 0.04, 0.17, 0.18, 1], [0.22, 0.06, 0.21, 0.21, 1], [0.5, 0.06, 0.22, 0.22, 0.95], [0.76, 0.1, 0.24, 0.26, 1], [1, 0.08, 0.2, 0.23, 1]];
    S.zb = -0.5; S.zf = 0.46; S.neckPiv = [0, 0.1, 0.36]; S.neckTop = [0, 0.02, 0.14]; S.neckR = 0.17; S.headS = 1.25; S.snoutL = 0.27; S.snoutW = 1.15; S.snoutPiv = [0, 0.03, 0.31];
    S.ear = 'schlapp'; S.earH = 0.13; S.earW = 0.07; S.earPiv = [0.09, 0.17, 0.12]; S.eyePiv = [0.085, 0.105, 0.27]; S.eyeR = 0.022;
    S.tail = 'kringel'; S.legT = 1.25; S.foot = 'huf'; S.ridge = 0; S.ruff = 0; S.legF = [0.14, -0.06, 0.28]; S.legB = [0.13, -0.04, -0.3];
  } else if (sp === 'lama') {
    S.rootY = 0.7; S.body = [[0, 0.1, 0.15, 0.16, 1], [0.25, 0.1, 0.18, 0.18, 1], [0.5, 0.1, 0.18, 0.17, 0.95], [0.75, 0.1, 0.18, 0.19, 1], [1, 0.12, 0.15, 0.16, 1]];
    S.neckPiv = [0, 0.18, 0.4]; S.neckTop = [0, 0.48, 0.12]; S.neckR = 0.085; S.headS = 0.85; S.snoutL = 0.13; S.snoutW = 1.05;
    S.ear = 'banane'; S.earH = 0.17; S.earW = 0.04; S.tail = 'puschel'; S.foot = 'zehe'; S.legT = 0.85; S.ridge = 0; S.ruff = 0; S.wool = 1;
    S.legF = [0.11, -0.02, 0.3]; S.legB = [0.11, -0.02, -0.32];
  }
  // Kopfmaße und davon abgeleitete Gelenke (Schnauze, Augen, Ohren liegen auf der Schädeloberfläche)
  const hs = S.headS; S.hy = S.neckTop[1] + 0.02 * hs; S.hz = S.neckTop[2] + 0.05 * hs; S.cr = [0.115 * hs, 0.1 * hs, 0.12 * hs];
  S.snoutPiv = [0, S.hy - 0.025 * hs, S.hz + 0.1 * hs];
  const ex = 0.52 * S.cr[0], ey = 0.2;
  S.eyePiv = [ex, S.hy + ey * S.cr[1], S.hz + S.cr[2] * Math.sqrt(Math.max(0.05, 1 - 0.27 - ey * ey)) - S.eyeR * 0.45];
  const ax = (S.ear === 'schlapp' ? 0.78 : 0.6), az = -0.3;
  S.earPiv = [ax * S.cr[0], S.hy + S.cr[1] * Math.sqrt(Math.max(0.05, 1 - ax * ax - az * az)) - 0.012, S.hz + az * S.cr[2]];
  return S;
}
// Farbsatz
function crQuadCols(o, sp) {
  const c = crC(o.col || '#8a8a90'), c2 = crC(o.col2 || o.col || '#8a8a90');
  const dark = crMul(c, 0.6), lum2 = crLum(c2), lum = crLum(c);
  const fire = (o.maneEm ?? ((crSat(c2) > 0.6 && lum < 0.25 && lum2 > 0.25) ? 0.9 : 0));
  const belly = sp === 'eber' ? crMix(c, [0.85, 0.75, 0.65], 0.25) : sp === 'lama' ? crMix(c, [1, 1, 1], 0.1) : (lum2 > lum ? c2 : crMix(c, [1, 1, 1], 0.35));
  return {
    c, c2, dark, belly, fire,
    back: crMul(c, 0.78), nose: sp === 'eber' ? [0.42, 0.26, 0.24] : [0.06, 0.05, 0.05],
    inner: sp === 'eber' ? [0.45, 0.28, 0.26] : crMix([0.55, 0.35, 0.33], c, 0.35),
    claw: [0.16, 0.14, 0.12], tooth: [0.95, 0.92, 0.82], mouth: [0.35, 0.08, 0.1], tongue: [0.85, 0.42, 0.45],
    hoof: [0.13, 0.11, 0.1], tusk: crC(o.tusks || '#f0e8d8'),
  };
}
// Liefert die Mesh-IDs eines Vierbeiners (registriert sie bei Bedarf)
function crQuadMeshes(o) {
  const sp = crQuadSpecies(o), S = crQuadSpec(sp), K = crQuadCols(o, sp);
  const key = crHash([sp, o.col, o.col2, o.maneEm]);
  const R = (part, fn) => crReg('q', key, part, fn);
  const M = { S, sp };
  M.body = R('body', (mb) => crQuadBody(mb, S, K));
  M.mane = (S.ruff || sp === 'eber' || sp === 'lama' || K.fire) ? R('mane', (mb) => crQuadMane(mb, S, K)) : null;
  M.head = R('head', (mb) => crQuadHead(mb, S, K));
  M.snout = R('snout', (mb) => crQuadSnout(mb, S, K));
  M.jaw = R('jaw', (mb) => crQuadJaw(mb, S, K));
  M.ear = R('ear', (mb) => crQuadEar(mb, S, K));
  M.tail = R('tail', (mb) => crQuadTail(mb, S, K));
  M.legF = R('legF', (mb) => crQuadLeg(mb, S, K, true, false));
  M.legF2 = R('legF2', (mb) => crQuadLeg(mb, S, K, true, true));
  M.legB = R('legB', (mb) => crQuadLeg(mb, S, K, false, false));
  M.legB2 = R('legB2', (mb) => crQuadLeg(mb, S, K, false, true));
  const ek = crHash([o.eyes || '#202020', o.eyeEm || 0, S.eyeR]);
  M.eye = crReg('eye', ek, 'a', (mb) => crEyeMesh(mb, S.eyeR, o.eyes || '#202020', o.eyeEm || 0, { slit: (o.eyeEm || 0) > 1.5 }));
  if (o.tusks) M.tusk = crReg('q', crHash([o.tusks]), 'tusk', (mb) => { mb.color(crC(o.tusks)).mat('bone'); crHorn(mb, [[0, 0, 0], [0.025, 0.025, 0.012], [0.035, 0.065, -0.005], [0.022, 0.1, -0.04]], 0.019, 0.003, 7); crPaint(mb, 0, (x, y, z, c) => (y < 0.012 ? crMul(c, 0.75) : null)); });
  return M;
}
// Querschnitt des Rumpfs bei t (0 hinten .. 1 vorne)
function crQuadSec(S, t) { const k = crKeys(S.body, t); return [0, k[0], lerp(S.zb, S.zf, t), k[1], k[2], 1, k[3]]; }
// Oberflächenpunkt des Rumpfs (Winkel a: 0 = +X, π/2 = oben)
function crQuadSurf(S, t, a, out = 0) {
  const s = crQuadSec(S, t), m = 4, f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), m)), 1 / m);
  const ry = (Math.sin(a) > 0 ? 1 : s[6]) * s[4];
  return [Math.cos(a) * (s[3] * f + out), s[1] + Math.sin(a) * (ry * f + out), s[2]];
}
function crQuadBody(mb, S, K) {
  mb.color(K.c).mat(S.wool ? 'fur' : 'fur').uvs(1.6);
  crLoft(mb, 18, 22, (t) => crQuadSec(S, t), { uu: 3, vv: 3 });
  // Gegenschattierung: Rücken dunkler, Bauch heller, Fleckenrauschen
  crPaint(mb, 0, (x, y, z, c) => {
    const s = crQuadSec(S, clamp((z - S.zb) / (S.zf - S.zb), 0, 1)), dy = (y - s[1]) / (s[4] || 1);
    const back = smooth(clamp((dy - 0.45) / 0.55, 0, 1)), bel = smooth(clamp((-dy - 0.2) / 0.6, 0, 1));
    let r = crMix(c, K.back, back * 0.8); r = crMix(r, K.belly, bel * (S.sp === 'eber' ? 0.4 : 0.85));
    return r;
  });
  crNoise(mb, 0, 0.07, 5, 3);
  const n0 = mb.count;
  // Fell: Rückenkamm, Flanken, Brust-/Bauchfransen
  if (S.ridge) {
    for (let i = 0; i < 16; i++) {
      const t = 0.12 + i / 15 * 0.8, b = crQuadSurf(S, t, Math.PI / 2 + (hash3(i, 1, 7) - 0.5) * 0.5, -0.012);
      const L = (0.05 + hash3(i, 2, 7) * 0.035) * S.ridge * (0.8 + 0.4 * Math.sin(t * Math.PI));
      crSpike(mb, b, [b[0] + (hash3(i, 3, 7) - 0.5) * 0.04, b[1] + L * 0.55, b[2] - L * 1.1], 0.035, 0.012, K.back, crMix(K.back, K.c, 0.6));
    }
  }
  if (!S.wool && S.sp !== 'eber') {
    for (let i = 0; i < 14; i++) { // Flanken-Büschel
      const side = i % 2 ? 1 : -1, t = 0.25 + hash3(i, 4, 9) * 0.6, a = side > 0 ? 0.25 + hash3(i, 5, 9) * 0.6 : Math.PI - 0.25 - hash3(i, 5, 9) * 0.6;
      const b = crQuadSurf(S, t, a, -0.01), L = 0.045 + hash3(i, 6, 9) * 0.03;
      crSpike(mb, b, [b[0] + side * L * 0.35, b[1] - L * 0.1, b[2] - L], 0.03, 0.01, K.c, crMix(K.c, K.belly, 0.3));
    }
    for (let i = 0; i < 10; i++) { // Bauchfransen
      const t = 0.42 + i / 9 * 0.45, a = -Math.PI / 2 + (i % 2 ? 0.5 : -0.5) + (hash3(i, 7, 9) - 0.5) * 0.3;
      const b = crQuadSurf(S, t, a, -0.012), L = 0.05 + hash3(i, 8, 9) * 0.03;
      crSpike(mb, b, [b[0] * 1.1, b[1] - L, b[2] - L * 0.6], 0.03, 0.01, K.belly, crMix(K.belly, [1, 1, 1], 0.15));
    }
  }
  if (S.wool) { // Wollbüschel (Lama)
    mb.mat('fur');
    for (let i = 0; i < 46; i++) {
      const t = 0.06 + hash3(i, 1, 3) * 0.88, a = -0.5 + hash3(i, 2, 3) * (Math.PI + 1.0), b = crQuadSurf(S, t, a, -0.025);
      const r = 0.055 + hash3(i, 3, 3) * 0.035; mb.color(crMix(K.c, [1, 1, 1], hash3(i, 4, 3) * 0.12));
      crEll(mb, b[0], b[1], b[2], r, r * 0.85, r, { seg: 7, rings: 5 });
    }
  }
  mb.jitter(0.05, 7);
  crAO(mb, 0, (x, y) => 0.62 + 0.38 * clamp((y + 0.18) / 0.3, 0, 1));
  return mb;
}
function crQuadMane(mb, S, K) {
  const fire = K.fire;
  if (S.sp === 'eber') { // Borstenkamm über Nacken und Rücken
    mb.mat('hair');
    for (let i = 0; i < 26; i++) {
      const t = 0.42 + i / 25 * 0.6, b = crQuadSurf(S, Math.min(t, 0.99), Math.PI / 2 + (hash3(i, 1, 2) - 0.5) * 0.7, -0.02);
      const L = (0.08 + hash3(i, 2, 2) * 0.06) * (0.6 + 0.6 * smooth(clamp((t - 0.42) / 0.4, 0, 1)));
      crSpike(mb, b, [b[0] + (hash3(i, 3, 2) - 0.5) * 0.06, b[1] + L, b[2] - L * 0.7], 0.03, 0.012, crMul(K.c2, 0.8), crMix(K.c2, [0.8, 0.75, 0.7], 0.25));
    }
    mb.jitter(0.08, 3);
    return mb;
  }
  if (S.sp === 'lama') { // Wollkragen am Halsansatz
    mb.mat('fur');
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, r = 0.13, b = [Math.cos(a) * r, S.neckPiv[1] + 0.06 + Math.sin(a) * r * 0.8, S.neckPiv[2] + 0.02]; mb.color(crMix(K.c, [1, 1, 1], hash3(i, 2, 5) * 0.15)); crEll(mb, b[0], b[1], b[2], 0.065, 0.06, 0.065, { seg: 7, rings: 5 }); }
    return mb;
  }
  // Halskrause aus Fellzacken (zwei Lagen) + Brustlatz
  mb.mat('fur');
  const cx = 0, cy = S.neckPiv[1] + 0.02, cz = S.neckPiv[2] - 0.02;
  const cb = fire ? crMul(K.c2, 0.6) : crMix(K.c, K.c2, 0.5), ct = fire ? crMix(K.c2, [1, 0.9, 0.5], 0.5) : crMix(K.c2, [1, 1, 1], 0.1);
  if (S.ruff) for (let L = 0; L < 2; L++) for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU + L * 0.2, ca = Math.cos(a), sa = Math.sin(a); if (sa < -0.75) continue;
    const r = (0.15 + L * 0.02) * S.ruff + 0.02, b = [cx + ca * r * 0.85, cy + sa * r, cz - L * 0.05];
    const len = (0.11 + hash3(i, L, 4) * 0.05) * S.ruff;
    crSpike(mb, b, [b[0] + ca * len * 0.45, b[1] + sa * len * 0.3 - len * 0.15, b[2] - len * 0.85], 0.05 * S.ruff, 0.016, cb, ct);
  }
  for (let i = 0; i < 9; i++) { // Brustlatz
    const x = (i - 4) * 0.032, b = [x, S.neckPiv[1] - 0.12 + Math.abs(x) * 0.4, S.neckPiv[2] + 0.06 - Math.abs(x) * 0.3], len = 0.1 + hash3(i, 9, 4) * 0.05;
    crSpike(mb, b, [b[0] * 1.2, b[1] - len, b[2] + len * 0.15], 0.035, 0.014, crMix(K.belly, K.c2, 0.5), crMix(K.belly, [1, 1, 1], 0.2));
  }
  if (fire) crPaint(mb, 0, (x, y, z, c) => [c[0] * 1.05, c[1], c[2], fire * clamp((c[0] - 0.3) * 1.6, 0, 1)]);
  mb.jitter(0.07, 5);
  return mb;
}
function crQuadHead(mb, S, K) {
  const hs = S.headS, nt = S.neckTop;
  mb.color(K.c).mat('fur').uvs(1.5);
  // Hals (vom Rumpf in den Kopf), Schädel, Wangen, Stirnwulst
  crLimb(mb, [[0, -0.04, -0.07], [nt[0] * 0.5, nt[1] * 0.45 - 0.01, nt[2] * 0.45], [nt[0], nt[1], nt[2]]], S.neckR, S.neckR * 0.82, 10, true);
  const hy = nt[1] + 0.02 * hs, hz = nt[2] + 0.05 * hs;
  crEll(mb, 0, hy, hz, 0.115 * hs, 0.1 * hs, 0.12 * hs, { seg: 14, rings: 10 });
  crEll(mb, 0.068 * hs, hy - 0.045 * hs, hz + 0.03 * hs, 0.065 * hs, 0.06 * hs, 0.075 * hs, { seg: 10, rings: 7 });
  crEll(mb, -0.068 * hs, hy - 0.045 * hs, hz + 0.03 * hs, 0.065 * hs, 0.06 * hs, 0.075 * hs, { seg: 10, rings: 7 });
  crEll(mb, 0, hy + 0.045 * hs, hz + 0.07 * hs, 0.09 * hs, 0.03 * hs, 0.05 * hs, { seg: 10, rings: 6 });
  // Stirnzeichnung dunkler, Kehle heller
  crPaint(mb, 0, (x, y, z, c) => { const top = smooth(clamp((y - hy - 0.03 * hs) / (0.07 * hs), 0, 1)) * smooth(clamp(1 - Math.abs(x) / (0.06 * hs), 0, 1)); const thr = smooth(clamp((hy - 0.04 * hs - y) / (0.06 * hs), 0, 1)); return crMix(crMix(c, K.back, top * 0.7), K.belly, thr * 0.7); });
  crNoise(mb, 0, 0.06, 7, 5);
  // Wangenfell
  if (S.sp !== 'lama') for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) {
    const b = [sd * 0.1 * hs, hy - (0.02 + i * 0.022) * hs, hz - 0.01 * hs], L = (0.06 + i * 0.008) * hs;
    crSpike(mb, b, [b[0] + sd * L * 0.6, b[1] - L * 0.3, b[2] - L * 0.8], 0.026, 0.01, K.c, crMix(K.c, K.belly, 0.5));
  }
  if (S.sp === 'lama') { // Stirnschopf
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; mb.color(crMix(K.c, [1, 1, 1], 0.15)); crEll(mb, Math.cos(a) * 0.04, hy + 0.09 * hs, hz + Math.sin(a) * 0.04, 0.04, 0.035, 0.04, { seg: 6, rings: 4 }); }
  }
  mb.jitter(0.04, 9);
  crAO(mb, 0, (x, y) => 0.75 + 0.25 * clamp((y - nt[1] + 0.08) / 0.15, 0, 1));
  return mb;
}
function crQuadSnout(mb, S, K) {
  const L = S.snoutL, w = S.snoutW * S.headS;
  mb.color(K.c).mat('fur').uvs(1.5);
  crLoft(mb, 12, 9, (t) => [0, -0.004 * t, t * L, lerp(0.068, 0.042, t) * w, lerp(0.058, 0.035, t) * w, 0.85, 1], { cap0: false, m: 3 });
  crPaint(mb, 0, (x, y, z, c) => { const top = smooth(clamp((y - 0.02 * w) / (0.03 * w), 0, 1)) * smooth(clamp(z / L, 0, 1)); const low = smooth(clamp((-y - 0.01) / 0.03, 0, 1)); return crMix(crMix(c, K.back, top * 0.5), K.belly, low * 0.6); });
  if (S.sp === 'eber') { // Rüsselscheibe mit Nasenlöchern
    mb.save().t(0, -0.004, L - 0.005).rx(Math.PI / 2).color(K.nose).mat('skin'); mb.cyl(0.05 * w, 0.046 * w, 0.03, 12); mb.restore();
    for (const sd of [-1, 1]) { mb.save().t(sd * 0.018 * w, 0, L + 0.026).color([0.12, 0.06, 0.06]).mat(-1); mb.s(0.7, 1, 0.4).sphere(0.012 * w, { seg: 6, rings: 4 }); mb.restore(); }
  } else {
    mb.save().color(K.nose).mat('smooth'); crEll(mb, 0, 0.025 * w, L + 0.004, 0.034 * w, 0.026 * w, 0.028 * w, { seg: 10, rings: 6 });
    for (const sd of [-1, 1]) { mb.color([0.01, 0.01, 0.01]).mat(-1); crEll(mb, sd * 0.014 * w, 0.02 * w, L + 0.03 * w, 0.008, 0.006, 0.005, { seg: 5, rings: 3 }); }
    mb.color([1, 1, 1], 0.6); crEll(mb, 0.01, 0.042 * w, L + 0.018, 0.009, 0.005, 0.006, { seg: 5, rings: 3 }); mb.emissive(0); mb.restore();
    // obere Fangzähne
    mb.save().color(K.tooth).mat('bone'); for (const sd of [-1, 1]) crHorn(mb, [[sd * 0.03 * w, -0.025 * w, L * 0.72], [sd * 0.031 * w, -0.045 * w, L * 0.74], [sd * 0.03 * w, -0.06 * w, L * 0.73]], 0.008, 0.001, 5); mb.restore();
  }
  // Schnurrhaar-Punkte
  if (S.sp === 'hund' || S.sp === 'fuchs') { mb.color(K.dark).mat(-1); for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) crEll(mb, sd * 0.05 * w, 0.005 * w - i * 0.008, L * (0.55 + i * 0.08), 0.004, 0.004, 0.004, { seg: 4, rings: 3 }); }
  mb.jitter(0.035, 4);
  return mb;
}
function crQuadJaw(mb, S, K) {
  const L = S.snoutL * 0.92, w = S.snoutW * S.headS;
  mb.color(K.belly).mat('fur');
  crLoft(mb, 12, 8, (t) => [0, -0.012 * w, t * L, lerp(0.05, 0.03, t) * w, lerp(0.024, 0.018, t) * w, 0.6, 1], { cap0: false, m: 3 });
  crPaint(mb, 0, (x, y, z, c) => (y > -0.012 * w + 0.004 ? K.mouth : null)); // Maulinneres
  mb.save().color(K.tongue).mat('skin'); crEll(mb, 0, 0.002, L * 0.5, 0.03 * w, 0.011, L * 0.42, { seg: 10, rings: 6 }); mb.restore();
  mb.save().color(K.tooth).mat('bone');
  for (const sd of [-1, 1]) crHorn(mb, [[sd * 0.024 * w, -0.004, L * 0.78], [sd * 0.025 * w, 0.012, L * 0.8], [sd * 0.024 * w, 0.026, L * 0.79]], 0.007, 0.001, 5);
  for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) crEll(mb, sd * (0.034 - i * 0.002) * w * (1 - i * 0.08), 0.0, L * (0.25 + i * 0.12), 0.006, 0.008, 0.008, { seg: 5, rings: 3 });
  mb.restore();
  return mb;
}
function crQuadEar(mb, S, K) {
  const h = S.earH * S.headS, w = S.earW * S.headS;
  mb.mat('fur');
  if (S.ear === 'schlapp') { // Schlappohr (Eber): flaches Blatt nach außen/vorn
    mb.save().rz(-1.1).rx(0.35).color(K.c);
    crLoft(mb, 10, 8, (t) => [0, 0, t * h, w * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * 0.9, 0.012 + 0.01 * (1 - t), 1, 1], { m: 2, cap0: false });
    mb.restore();
    crPaint(mb, 0, (x, y, z, c) => (y > 0.004 ? crMix(c, K.inner, 0.5) : null));
  } else if (S.ear === 'banane') { // Lama: lang, nach innen gebogen
    mb.color(K.c); mb.tube([[0, 0, 0], [0.012, h * 0.45, 0.0], [0.0, h * 0.85, 0.006], [-0.012, h, 0.0]], (t) => w * (0.95 - 0.75 * t), 7);
    mb.color(K.inner); mb.save().t(0.004, 0, w * 0.55); mb.tube([[0, 0.01, 0], [0.01, h * 0.45, 0.0], [0.0, h * 0.8, 0.004]], (t) => w * (0.55 - 0.45 * t), 5); mb.restore();
  } else { // Spitzohr: Kegel mit hellem Innenfell
    mb.save().rz(-0.18).rx(-0.12).color(K.c);
    mb.save().s(1, 1, 0.5).cone(w, h, 8).restore();
    // Innenseite (Vorderseite des Kegels) in Innenfarbe
    crPaint(mb, 0, (x, y, z, c) => { const r = w * (1 - y / h); return z > r * 0.12 && Math.abs(x) < r * 0.8 && y < h * 0.85 ? K.inner : null; });
    mb.mat('fur'); for (let i = 0; i < 3; i++) crSpike(mb, [(i - 1) * w * 0.32, 0.01, w * 0.5], [(i - 1) * w * 0.18, h * 0.45, w * 0.32], w * 0.16, 0.006, crMix(K.belly, [1, 1, 1], 0.2), K.belly);
    // dunkle Ohrspitze
    crPaint(mb, 0, (x, y, z, c) => (y > h * 0.72 ? crMix(c, K.dark, 0.6) : null));
    mb.restore();
  }
  mb.jitter(0.04, 2);
  return mb;
}
function crQuadTail(mb, S, K) {
  const R = S.tailR, Ln = S.tailLen;
  mb.mat('fur');
  if (S.tail === 'kringel') { // dünnes Ringelschwänzchen mit Quaste
    const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10, a = t * 4.2; pts.push([Math.sin(a) * 0.03 * t, -0.02 - t * 0.12 + Math.cos(a) * 0.03 * t, -t * 0.06 - 0.02]); }
    mb.color(K.c); mb.tube(pts, (t) => 0.016 * (1 - t * 0.5), 6);
    const e = pts[pts.length - 1]; for (let i = 0; i < 5; i++) crSpike(mb, e, [e[0] + (i - 2) * 0.012, e[1] - 0.05, e[2] - 0.015], 0.012, 0.006, K.c2, crMul(K.c2, 0.7));
    return mb;
  }
  if (S.tail === 'puschel') { // kurzer Wollpuschel
    mb.color(K.c); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; crEll(mb, Math.cos(a) * 0.035, -0.05 + Math.sin(a) * 0.035, -0.05, 0.05, 0.05, 0.05, { seg: 7, rings: 5 }); }
    crEll(mb, 0, -0.05, -0.08, 0.055, 0.06, 0.05, { seg: 8, rings: 5 }); mb.jitter(0.05, 3); return mb;
  }
  // buschige Rute: Röhre mit dickem Verlauf + Fellzacken, Spitze heller
  const pts = [[0, 0, 0], [0, 0.03 * Ln, -0.1 * Ln], [0, 0.0, -0.22 * Ln], [0, -0.07 * Ln, -0.34 * Ln], [0, -0.17 * Ln, -0.42 * Ln], [0, -0.26 * Ln, -0.45 * Ln]];
  const rr = (t) => R * (0.35 + 0.75 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04)), 0.6));
  const smoothPts = []; for (let i = 0; i <= 14; i++) smoothPts.push(splinePoint(pts, i / 14));
  mb.color(K.c); mb.tube(smoothPts, rr, 9);
  for (let i = 0; i < 22; i++) {
    const t = 0.15 + hash3(i, 1, 5) * 0.8, p = splinePoint(pts, t), p2 = splinePoint(pts, Math.min(1, t + 0.08)), a = hash3(i, 2, 5) * TAU;
    const d = V3.norm(V3.sub(p2, p)), r = rr(t) * 0.9, b = [p[0] + Math.cos(a) * r * 0.8, p[1] + Math.sin(a) * r * 0.8, p[2]];
    crSpike(mb, b, [b[0] + Math.cos(a) * r * 0.5 + d[0] * 0.07, b[1] + Math.sin(a) * r * 0.5 + d[1] * 0.07, b[2] + d[2] * 0.07], 0.03, 0.01, K.c, K.c);
  }
  // Spitze in Zweitfarbe (Feuer leuchtet)
  const tipZ = -0.34 * Ln;
  crPaint(mb, 0, (x, y, z, c) => { const k = smooth(clamp((tipZ - z) / (0.08 * Ln), 0, 1)) * smooth(clamp((-0.04 * Ln - y) / (0.08 * Ln), 0, 1)); return k > 0 ? [lerp(c[0], K.c2[0], k), lerp(c[1], K.c2[1], k), lerp(c[2], K.c2[2], k), K.fire * k] : null; });
  crPaint(mb, 0, (x, y, z, c) => { const top = smooth(clamp((y - 0.02) / 0.05, 0, 1)); return top > 0 ? crMix(c, K.back, top * 0.5) : null; });
  mb.jitter(0.06, 6);
  return mb;
}
// Bein: front/back, lower (unteres Segment inkl. Pfote/Huf). Ursprung = Gelenk.
function crQuadLegGeo(S, front) {
  const piv = front ? S.legF : S.legB, H = S.rootY + piv[1]; // Gelenkhöhe über Boden
  return front ? { H, U: H * 0.43, ux: -0.02 } : { H, U: H * 0.38, ux: 0.07 };
}
function crQuadLeg(mb, S, K, front, lower) {
  const T = S.legT, g = crQuadLegGeo(S, front), H = g.H, U = g.U;
  mb.color(K.c).mat('fur').uvs(1.6);
  if (!lower) {
    if (front) {
      crEll(mb, 0, -0.03, 0.0, 0.07 * T, 0.13, 0.095 * T, { seg: 10, rings: 7 });
      crLimb(mb, [[0, -0.05, 0.01], [0, -U * 0.6, -0.005], [0, -U, g.ux]], 0.056 * T, 0.045 * T, 9, false);
    } else {
      crEll(mb, 0, -0.06, 0.02, 0.08 * T, 0.15, 0.12 * T, { seg: 10, rings: 7 });
      crLimb(mb, [[0, -0.1, 0.03], [0, -U * 0.6, 0.06], [0, -U, g.ux]], 0.06 * T, 0.046 * T, 9, false);
      if (S.sp !== 'eber' && S.sp !== 'lama') for (let i = 0; i < 4; i++) { const b = [0, -0.06 - i * 0.04, -0.08 * T]; crSpike(mb, b, [b[0], b[1] - 0.05, b[2] - 0.06], 0.035 * T, 0.012, K.c, crMix(K.c, K.belly, 0.4)); }
    }
    mb.save().t(0, -U, g.ux).sphere((front ? 0.045 : 0.046) * T, { seg: 8, rings: 5 }).restore();
    crPaint(mb, 0, (x, y, z, c) => crMix(c, K.belly, smooth(clamp((-y - U * 0.4) / (U * 0.6), 0, 1)) * 0.25));
    mb.jitter(0.04, 3);
    return mb;
  }
  const L = H - U, hoof = S.foot === 'huf', zehe = S.foot === 'zehe';
  let foot;
  if (front) {
    const w = [0, -L * 0.62, 0.012]; foot = [0, -L + 0.03, 0.035];
    crLimb(mb, [[0, 0, 0], [0, -L * 0.3, 0.004], w], 0.043 * T, 0.033 * T, 8, true);
    crLimb(mb, [w, [0, (w[1] + foot[1]) / 2, 0.022], foot], 0.032 * T, 0.03 * T, 8, true);
  } else {
    const hk = [0, -L * 0.42, -0.11]; foot = [0, -L + 0.03, -0.065];
    crLimb(mb, [[0, 0, 0], [0, -L * 0.2, -0.05], hk], 0.046 * T, 0.032 * T, 8, true);
    crLimb(mb, [hk, [0, (hk[1] + foot[1]) / 2, -0.09], foot], 0.03 * T, 0.028 * T, 8, true);
  }
  // Socken/untere Partie dunkler bzw. heller (Fuchs dunkle Läufe)
  const sockC = S.sp === 'fuchs' ? K.dark : S.sp === 'lama' ? K.c2 : crMix(K.c, K.belly, 0.25);
  crPaint(mb, 0, (x, y, z, c) => crMix(c, sockC, smooth(clamp((-y - L * 0.45) / (L * 0.4), 0, 1)) * (S.sp === 'fuchs' ? 0.8 : 0.6)));
  const fz = foot[2], fy = -L;
  if (hoof) { // gespaltener Huf + Afterklauen
    mb.color(K.hoof).mat('bone');
    for (const sd of [-1, 1]) { mb.save().t(sd * 0.017 * T, fy, fz + 0.008).ry(sd * 0.15); mb.s(1, 1, 1.25).cyl(0.026 * T, 0.019 * T, 0.06, 8); mb.restore(); }
    for (const sd of [-1, 1]) crEll(mb, sd * 0.03 * T, fy + 0.075, fz - 0.03, 0.01, 0.014, 0.01, { seg: 5, rings: 3 });
  } else if (zehe) { // Lama: zwei gepolsterte Zehen mit Nägeln
    for (const sd of [-1, 1]) { mb.color(K.c2).mat('skin'); crEll(mb, sd * 0.018 * T, fy + 0.018, fz + 0.02, 0.022 * T, 0.02, 0.04 * T, { seg: 8, rings: 5 }); mb.color(K.claw).mat('bone'); crEll(mb, sd * 0.018 * T, fy + 0.02, fz + 0.055, 0.012, 0.01, 0.014, { seg: 5, rings: 3 }); }
  } else { // Pfote mit Zehen und Krallen
    mb.color(sockC).mat('fur');
    crEll(mb, 0, fy + 0.024, fz + 0.012, 0.046 * T, 0.026, 0.055 * T, { seg: 10, rings: 6 });
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.022 * T, z = fz + 0.055 * T - Math.abs(i - 1.5) * 0.01;
      mb.color(sockC).mat('fur'); crEll(mb, x, fy + 0.018, z, 0.016 * T, 0.017, 0.02 * T, { seg: 6, rings: 4 });
      mb.color(K.claw).mat('bone'); crHorn(mb, [[x, fy + 0.02, z + 0.012], [x, fy + 0.012, z + 0.03], [x, fy + 0.002, z + 0.036]], 0.006, 0.001, 4);
    }
  }
  mb.jitter(0.04, 5);
  crAO(mb, 0, (x, y) => 0.7 + 0.3 * clamp((y + L) / 0.12, 0, 1));
  return mb;
}
