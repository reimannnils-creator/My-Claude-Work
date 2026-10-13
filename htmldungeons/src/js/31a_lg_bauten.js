// Levelgenerator – Bauwerke und Landmarken aus Blöcken (kollidierend), je Biom mit eigenem Material (LG_STYLE[..].mat).
// Im Raum: Steinkreis, Ruinenbogen, Säulenreihe, Mauerrest, Statuensockel, Brunnen, Obelisk, Felsvorsprung, Laterne, Kohlebecken,
// Banner, Steinmann, Stelzenhütte, Totem, Grubenstützen, Gleise, Prismaspitze. Auf Klippen: Turmstumpf, Zinnenmauer, Felsnadel.
// Alle Bauwerke laufen über lgStruct (Protokoll) – blockiert eines den Weg, nimmt lgFinish es zurück.

function lgReserve(C, x, z, rad, force) {
  const R = Math.ceil(rad);
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dz * dz > rad * rad + 0.6) continue;
    const xx = Math.floor(x) + dx, zz = Math.floor(z) + dz; if (xx < 0 || zz < 0 || xx >= C.W || zz >= C.D) continue;
    const k = zz * C.W + xx; if (C.floor[k] >= 0 && (force || !C.keep[k])) C.keep[k] |= 2;
  }
}
function lgClaim(C, x, z) { if (x >= 0 && z >= 0 && x < C.W && z < C.D) C.keep[z * C.W + x] |= 2; }
function lgFH(C, x, z) { const xx = Math.floor(x), zz = Math.floor(z); if (xx < 0 || zz < 0 || xx >= C.W || zz >= C.D) return -1; return C.floor[zz * C.W + xx]; }
// Säule 1x1 (optional Fuß + Kapitell)
function lgPillar(C, x, z, fh, h, mat, cap, base) {
  if (fh < 0) return;
  for (let y = fh; y < fh + h; y++) lgPut(C, x, y, z, y === fh && base ? C.st.mat.trim : mat);
  if (cap) lgPut(C, x, fh + h, z, cap);
  lgClaim(C, x, z);
}
function lgLight(C, x, y, z, rad, col) { C.lights.push([x, y, z, rad, col[0], col[1], col[2]]); }
// Kohlebecken: Sockel, Eisenschale, Glut – Licht + Feuerpunkt
function lgBrazier(C, x, z, fh) {
  const xx = Math.floor(x), zz = Math.floor(z); if (fh < 0) fh = lgFH(C, x, z); if (fh < 0) return;
  lgPut(C, xx, fh, zz, C.st.mat.trim); lgPut(C, xx, fh + 1, zz, B.METAL); lgPut(C, xx, fh + 2, zz, B.LANTERN);
  lgClaim(C, xx, zz);
  C.lights.push([xx + 0.5, fh + 3.3, zz + 0.5, 8, 2.0, 0.95, 0.4]); C.fires.push([xx + 0.5, fh + 3.05, zz + 0.5]);
  C.anchors.push({ k: 'feuer', x: xx + 0.5, y: fh + 3, z: zz + 0.5 });
}
// Natürliche Felssäule (Höhle), unten und oben dicker
function lgRockColumn(C, cx, cz, rad, fh, top) {
  const R = Math.ceil(rad * 1.6);
  for (let y = fh - 1; y < top; y++) {
    const t = (y - fh) / Math.max(1, top - fh), f = 0.72 + 0.5 * Math.pow(Math.abs(2 * t - 1), 2.2);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const x = Math.floor(cx) + dx, z = Math.floor(cz) + dz;
      const n = valueNoise2(x * 0.7 + y * 0.31, z * 0.7, C.nseed + 61);
      if (Math.hypot(dx, dz) > rad * f * (0.8 + 0.4 * n)) continue;
      if (lgFH(C, x, z) < 0 && C.wallH[z * C.W + x] > y) continue;
      lgPut(C, x, y, z, lgRock(C, x, y, z)); if (y === fh) lgClaim(C, x, z);
    }
  }
}
// Linie aus Blöcken zwischen zwei Punkten (für Balken, Stürze)
function lgLine(C, ax, ay, az, bx, by, bz, b) { const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), Math.abs(bz - az), 1); for (let i = 0; i <= n; i++) lgPut(C, Math.round(lerp(ax, bx, i / n)), Math.round(lerp(ay, by, i / n)), Math.round(lerp(az, bz, i / n)), b); }

// ---------- Landmarken ----------
// build(C, ro, x, z, a, o): a = Winkel zur Raummitte (radial), o.small für Mittelstücke
const LG_MARKS = {
  steinkreis: { size: 3.6, minR: 8, build(C, ro, x, z) {
    const r = C.r, M = C.st.mat, n = r.int(6, 8), rad = r.range(2.6, 3.3), ph = r.range(0, TAU), fh0 = lgFH(C, x, z);
    const tops = [];
    for (let i = 0; i < n; i++) {
      if (r.chance(0.15)) { tops.push(null); continue; }
      const a = ph + i / n * TAU, px = Math.floor(x + Math.cos(a) * rad), pz = Math.floor(z + Math.sin(a) * rad), fh = lgFH(C, px, pz);
      if (fh < 0 || Math.abs(fh - fh0) > 1) { tops.push(null); continue; }
      const h = r.chance(0.2) ? 1 : r.int(2, 4);
      for (let y = fh; y < fh + h; y++) lgPut(C, px, y, pz, y === fh + h - 1 && C.bio.id === 'nebelforst' && r.chance(0.5) ? B.GLOWMOSS : (r.chance(0.3) ? C.st.rock2 : M.trim));
      lgClaim(C, px, pz); tops.push(h >= 3 ? [px, fh + h, pz] : null);
    }
    // Decksteine (Trilithen)
    for (let i = 0; i < n; i++) { const a = tops[i], b = tops[(i + 1) % n]; if (a && b && a[1] === b[1] && r.chance(0.5)) lgLine(C, a[0], a[1], a[2], b[0], b[1], b[2], M.trim); }
    // Altarstein
    if (fh0 >= 0) { lgPut(C, Math.floor(x), fh0, Math.floor(z), M.wall); lgClaim(C, Math.floor(x), Math.floor(z)); if (C.bio.id === 'nebelforst') { lgPut(C, Math.floor(x), fh0 + 1, Math.floor(z), B.GLOWMOSS); lgLight(C, x, fh0 + 2, z, 6, [0.4, 1.2, 0.8]); } }
  } },
  bogen: { size: 2.6, build(C, ro, x, z, a) {
    const r = C.r, M = C.st.mat, t = a + Math.PI / 2, span = r.int(3, 4), fh0 = lgFH(C, x, z);
    const ax = Math.round(x + Math.cos(t) * span / 2), az = Math.round(z + Math.sin(t) * span / 2), bx = Math.round(x - Math.cos(t) * span / 2), bz = Math.round(z - Math.sin(t) * span / 2);
    const fa = lgFH(C, ax, az), fb = lgFH(C, bx, bz); if (fa < 0 || fb < 0 || Math.abs(fa - fb) > 1) return;
    const h = r.int(5, 6), broken = r.chance(0.35), top = Math.max(fa, fb) + h;
    lgPillar(C, ax, az, fa, top - fa, M.pillar, 0, true);
    lgPillar(C, bx, bz, fb, broken ? r.int(2, 3) : top - fb, M.pillar, 0, true);
    if (!broken) { lgLine(C, ax, top, az, bx, top, bz, M.trim); lgPut(C, Math.round((ax + bx) / 2), top + 1, Math.round((az + bz) / 2), M.cap); }
    else { lgPut(C, ax, top, az, M.trim); const mx = Math.round(lerp(ax, bx, 0.34)), mz = Math.round(lerp(az, bz, 0.34)); lgPut(C, mx, top, mz, M.trim); }
    // Trümmer
    if (broken) { const dx = Math.round(Math.cos(a)), dz = Math.round(Math.sin(a)); const fx = bx + dx, fz = bz + dz; if (lgFH(C, fx, fz) === fb && !(C.keep[fz * C.W + fx] & 1)) { lgPut(C, fx, fb, fz, M.pillar); lgClaim(C, fx, fz); } }
  } },
  saeulen: { size: 3.2, build(C, ro, x, z, a) {
    const r = C.r, M = C.st.mat, t = a + Math.PI / 2, n = r.int(3, 4), fh0 = lgFH(C, x, z);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 2, px = Math.round(x + Math.cos(t) * o), pz = Math.round(z + Math.sin(t) * o), fh = lgFH(C, px, pz);
      if (fh < 0 || Math.abs(fh - fh0) > 1 || (C.keep[pz * C.W + px] & 1)) { pts.push(null); continue; }
      const full = r.chance(0.6), h = full ? 5 : r.int(1, 3);
      lgPillar(C, px, pz, fh, h, M.pillar, full ? M.cap : 0, true); pts.push(full ? [px, fh + 5, pz] : null);
    }
    for (let i = 0; i + 1 < n; i++) if (pts[i] && pts[i + 1] && pts[i][1] === pts[i + 1][1]) lgLine(C, pts[i][0], pts[i][1] + 1, pts[i][2], pts[i + 1][0], pts[i + 1][1] + 1, pts[i + 1][2], M.trim);
  } },
  mauer: { size: 3.5, build(C, ro, x, z, a) {
    const r = C.r, M = C.st.mat, t = a + Math.PI / 2, len = r.int(5, 8), fh0 = lgFH(C, x, z), win = r.int(1, len - 2);
    for (let i = 0; i < len; i++) {
      const o = i - (len - 1) / 2, px = Math.round(x + Math.cos(t) * o), pz = Math.round(z + Math.sin(t) * o), fh = lgFH(C, px, pz);
      if (fh < 0 || Math.abs(fh - fh0) > 1 || (C.keep[pz * C.W + px] & 1)) continue;
      const edgeF = Math.min(i, len - 1 - i), h = clamp(Math.round(1 + edgeF * 1.2 + r.range(-0.8, 0.8)), 1, 4);
      for (let y = fh; y < fh + h; y++) { if (i === win && y === fh + 1 && h >= 3) continue; lgPut(C, px, y, pz, hash3(px, y, pz, 3) < 0.3 ? M.wall2 : M.wall); }
      if (h >= 3 && (i % 2 === 0)) lgPut(C, px, fh + h, pz, M.trim);
      lgClaim(C, px, pz);
    }
  } },
  sockel: { size: 1.8, build(C, ro, x, z, a, o = {}) {
    const M = C.st.mat, cx = Math.floor(x), cz = Math.floor(z), fh = lgFH(C, cx, cz); if (fh < 0) return;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const f = lgFH(C, cx + dx, cz + dz); if (f < 0) continue; for (let y = f; y <= fh; y++) lgPut(C, cx + dx, y, cz + dz, M.trim); lgClaim(C, cx + dx, cz + dz); }
    lgPut(C, cx, fh + 1, cz, M.wall);
    // Wächterfigur aus Blöcken: Körper, Schultern quer zur Blickrichtung, Kopf
    const fx = Math.round(Math.sin(a)), fz = Math.round(-Math.cos(a));
    lgPut(C, cx, fh + 2, cz, M.pillar); lgPut(C, cx, fh + 3, cz, M.pillar);
    if (!o.small || C.r.chance(0.6)) { lgPut(C, cx + fx, fh + 3, cz + fz, M.pillar); lgPut(C, cx - fx, fh + 3, cz - fz, M.pillar); }
    lgPut(C, cx, fh + 4, cz, M.cap);
    if (M.accent === B.LANTERN || M.accent === B.CRYSTAL || M.accent === B.GLOWMOSS) { lgPut(C, cx - fx, fh + 4, cz - fz, M.accent); lgLight(C, cx - fx + 0.5, fh + 5, cz - fz + 0.5, 6, C.st.lightCol ? C.st.lightCol[0] : [1.6, 1.1, 0.5]); }
  } },
  brunnen: { size: 2.6, build(C, ro, x, z, a, o = {}) {
    const M = C.st.mat, cx = Math.floor(x), cz = Math.floor(z), fh = lgFH(C, cx, cz); if (fh < 0) return;
    const lava = lgPondKind(C) === 'lava', liq = lava ? B.LAVA : B.WATER;
    if (o.big) {
      // Springbrunnen 5x5: Becken, Mittelsäule mit Schale
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const rim = Math.max(Math.abs(dx), Math.abs(dz)) === 2, x2 = cx + dx, z2 = cz + dz;
        if (lgFH(C, x2, z2) < 0) continue;
        lgClaim(C, x2, z2);
        if (rim) { if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue; lgPut(C, x2, fh, z2, M.trim); }
        else if (dx || dz) lgPut(C, x2, fh, z2, liq);
      }
      for (const [dx, dz] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) { lgPut(C, cx + dx, fh, cz + dz, M.wall); lgPut(C, cx + dx, fh + 1, cz + dz, M.cap); }
      lgPut(C, cx, fh, cz, M.wall); lgPut(C, cx, fh + 1, cz, M.trim);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) lgPut(C, cx + dx, fh + 2, cz + dz, M.trim);
      lgPut(C, cx, fh + 2, cz, liq);
      C.features.push({ k: 'spout', x: cx + 0.5, z: cz + 0.5, y0: fh + 0.8, y1: fh + 2.8, lava });
      C.pools.push({ x: cx + 0.5, z: cz + 0.5, r: 1.6, lava, fountain: true });
      if (lava) lgLight(C, cx + 0.5, fh + 3, cz + 0.5, 8, [2.0, 0.8, 0.3]);
      return;
    }
    // Ziehbrunnen 3x3 mit Dach
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (lgFH(C, cx + dx, cz + dz) < 0) continue; lgClaim(C, cx + dx, cz + dz); if (dx || dz) lgPut(C, cx + dx, fh, cz + dz, M.trim); }
    lgPut(C, cx, fh - 1, cz, liq); lgPut(C, cx, fh - 2, cz, liq);
    const ax = C.r.chance(0.5);
    for (const s of [-1, 1]) { const px = cx + (ax ? s : 0), pz = cz + (ax ? 0 : s); lgPut(C, px, fh + 1, pz, M.wood); lgPut(C, px, fh + 2, pz, M.wood); }
    for (let s = -1; s <= 1; s++) lgPut(C, cx + (ax ? s : 0), fh + 3, cz + (ax ? 0 : s), M.roof);
  } },
  obelisk: { size: 1.6, build(C, ro, x, z, a, o = {}) {
    const r = C.r, M = C.st.mat, cx = Math.floor(x), cz = Math.floor(z), fh = lgFH(C, cx, cz); if (fh < 0) return;
    const rune = C.bio.id === 'riss' || C.bio.id === 'nebelforst' || C.bio.id === 'prismawelt';
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const f = lgFH(C, cx + dx, cz + dz); if (f < 0) continue; lgPut(C, cx + dx, fh, cz + dz, M.trim); lgClaim(C, cx + dx, cz + dz); }
    const h = o.small ? r.int(3, 4) : r.int(4, 6);
    for (let y = fh + 1; y <= fh + h; y++) lgPut(C, cx, y, cz, rune && (y - fh) % 2 === 0 ? B.RUNE : (y === fh + 1 ? M.wall : M.pillar));
    lgPut(C, cx, fh + h + 1, cz, M.accent);
    if (M.accent === B.LANTERN || M.accent === B.CRYSTAL || M.accent === B.GLOWMOSS || M.accent === B.ICE) lgLight(C, cx + 0.5, fh + h + 2, cz + 0.5, 6, C.st.lightCol ? r.pick(C.st.lightCol) : [1.6, 1.15, 0.55]);
  } },
  felsen: { size: 2.4, build(C, ro, x, z) {
    const r = C.r, rad = r.range(1.6, 2.4), hmax = r.int(2, 4), fh0 = lgFH(C, x, z);
    const R = Math.ceil(rad);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const px = Math.floor(x) + dx, pz = Math.floor(z) + dz, fh = lgFH(C, px, pz);
      if (fh < 0 || (C.keep[pz * C.W + px] & 1)) continue;
      const d = Math.hypot(dx, dz) / (rad * (0.75 + 0.5 * valueNoise2(px * 0.6, pz * 0.6, C.nseed + 71)));
      if (d > 1) continue;
      const h = Math.max(1, Math.round(hmax * Math.sqrt(1 - d * d)));
      for (let y = fh; y < fh0 + h; y++) lgPut(C, px, y, pz, y === fh0 + h - 1 && !C.st.cave && C.bio.id !== 'glutschlucht' ? C.st.wallTop : lgRock(C, px, y, pz));
      lgClaim(C, px, pz);
    }
  } },
  laterne: { size: 0.8, build(C, ro, x, z, a, o = {}) {
    const M = C.st.mat, cx = Math.floor(x), cz = Math.floor(z), fh = lgFH(C, cx, cz); if (fh < 0) return;
    const post = o.stone ? M.trim : M.wood;
    lgPut(C, cx, fh, cz, post); lgPut(C, cx, fh + 1, cz, post); lgPut(C, cx, fh + 2, cz, M.glow === B.CRYSTAL ? B.CRYSTAL : B.LANTERN);
    lgClaim(C, cx, cz);
    lgLight(C, cx + 0.5, fh + 3, cz + 0.5, 7, M.glow === B.CRYSTAL && C.st.lightCol ? C.st.lightCol[0] : C.bio.id === 'nebelforst' ? [1.3, 1.2, 0.6] : [1.7, 1.15, 0.55]);
    C.anchors.push({ k: 'laterne', x: cx + 0.5, y: fh + 2.5, z: cz + 0.5 });
  } },
  kohlebecken: { size: 2.2, build(C, ro, x, z, a) {
    const t = a + Math.PI / 2;
    for (const s of [-1.5, 1.5]) { const px = x + Math.cos(t) * s, pz = z + Math.sin(t) * s; const k = Math.floor(pz) * C.W + Math.floor(px); if (C.floor[k] >= 0 && !(C.keep[k] & 1)) lgBrazier(C, px, pz, C.floor[k]); }
  } },
  banner: { size: 1.2, build(C, ro, x, z, a) {
    const M = C.st.mat, cx = Math.floor(x), cz = Math.floor(z), fh = lgFH(C, cx, cz); if (fh < 0) return;
    lgPut(C, cx, fh, cz, M.trim);
    for (let y = fh + 1; y <= fh + 5; y++) lgPut(C, cx, y, cz, B.METAL);
    lgPut(C, cx, fh + 6, cz, M.cap);
    const fx = Math.round(Math.cos(a + Math.PI / 2)), fz = Math.round(Math.sin(a + Math.PI / 2));
    for (let y = fh + 3; y <= fh + 5; y++) lgPut(C, cx + fx, y, cz + fz, M.banner);
    lgPut(C, cx + fx, fh + 2, cz + fz, y2b(M));
    lgClaim(C, cx, cz);
  } },
  steinmann: { size: 1.2, build(C, ro, x, z) {
    const r = C.r, cx = Math.floor(x), cz = Math.floor(z), fh = lgFH(C, cx, cz); if (fh < 0) return;
    const h = r.int(2, 4);
    for (let i = 0; i < h; i++) { const ox = i > 0 && r.chance(0.3) ? r.pick([-1, 1]) : 0; lgPut(C, cx + (i === h - 1 ? 0 : 0), fh + i, cz, i === h - 1 ? B.SNOW : C.st.mat.trim); if (i === 0 && ox) { lgPut(C, cx + ox, fh, cz, C.st.mat.trim); lgClaim(C, cx + ox, cz); } }
    lgClaim(C, cx, cz);
  } },
  stelzenhuette: { size: 3.1, minR: 8, build(C, ro, x, z, a) {
    const M = C.st.mat, cx = Math.floor(x) - 1, cz = Math.floor(z) - 1, fh = lgFH(C, x, z); if (fh < 0) return;
    for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) if (lgFH(C, cx + dx, cz + dz) < 0) return;
    const door = Math.floor(C.r.range(0, 4));
    for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) {
      const px = cx + dx, pz = cz + dz, f = lgFH(C, px, pz), corner = (dx === 0 || dx === 3) && (dz === 0 || dz === 3), rim = dx === 0 || dx === 3 || dz === 0 || dz === 3;
      for (let y = f; y < fh + 1; y++) if (corner) lgPut(C, px, y, pz, M.wood);
      lgPut(C, px, fh + 1, pz, M.plank);
      if (rim) for (let y = fh + 2; y <= fh + 3; y++) { const isDoor = (door === 0 && dz === 0 && dx === 1) || (door === 1 && dz === 3 && dx === 2) || (door === 2 && dx === 0 && dz === 2) || (door === 3 && dx === 3 && dz === 1); if (isDoor && y === fh + 2) continue; lgPut(C, px, y, pz, corner ? M.wood : M.plank); }
      lgPut(C, px, fh + 4, pz, M.roof);
      lgClaim(C, px, pz);
    }
    for (let dz = 1; dz < 3; dz++) for (let dx = 1; dx < 3; dx++) lgPut(C, cx + dx, fh + 5, cz + dz, M.roof);
    lgPut(C, cx + 1, fh + 3, cz + 1, B.LANTERN); lgLight(C, cx + 2, fh + 3, cz + 2, 6, [1.6, 1.1, 0.5]);
  } },
  totem: { size: 0.8, build(C, ro, x, z, a) {
    const M = C.st.mat, cx = Math.floor(x), cz = Math.floor(z), fh = lgFH(C, cx, cz); if (fh < 0) return;
    const h = C.r.int(3, 4);
    for (let y = fh; y < fh + h; y++) lgPut(C, cx, y, cz, (y - fh) % 2 ? B.PLANKS : M.wood);
    lgPut(C, cx, fh + h, cz, B.BONE);
    const fx = Math.round(Math.cos(a + Math.PI / 2)), fz = Math.round(Math.sin(a + Math.PI / 2));
    lgPut(C, cx + fx, fh + h - 1, cz + fz, M.wood); lgPut(C, cx - fx, fh + h - 1, cz - fz, M.wood);
    lgClaim(C, cx, cz);
  } },
  stuetzbalken: { size: 2.4, build(C, ro, x, z, a) {
    const M = C.st.mat, t = a + Math.PI / 2, span = 2;
    const ax = Math.round(x + Math.cos(t) * span), az = Math.round(z + Math.sin(t) * span), bx = Math.round(x - Math.cos(t) * span), bz = Math.round(z - Math.sin(t) * span);
    const fa = lgFH(C, ax, az), fb = lgFH(C, bx, bz); if (fa < 0 || fb < 0) return;
    const top = Math.max(fa, fb) + 5;
    lgPillar(C, ax, az, fa, top - fa, M.wood, 0); lgPillar(C, bx, bz, fb, top - fb, M.wood, 0);
    lgLine(C, ax, top, az, bx, top, bz, M.plank);
    lgPut(C, Math.round(x), top - 1, Math.round(z), B.LANTERN); lgLight(C, Math.round(x) + 0.5, top - 1.5, Math.round(z) + 0.5, 7, [1.6, 1.1, 0.5]);
  } },
  gleise: { size: 1, build(C, ro, x, z, a) {
    const t = a + Math.PI / 2, len = Math.round(ro.r * 0.9);
    for (let i = -len; i <= len; i++) { const px = Math.round(x + Math.cos(t) * i * 0.7), pz = Math.round(z + Math.sin(t) * i * 0.7), k = pz * C.W + px; if (lgFH(C, px, pz) < 0 || (C.keep[k] & 6)) continue; lgPut(C, px, C.floor[k] - 1, pz, i % 2 ? B.PLANKS : B.METAL); }
  } },
  spitze: { size: 2, build(C, ro, x, z) {
    const r = C.r, M = C.st.mat, fh = lgFH(C, x, z); if (fh < 0) return;
    const h = r.int(7, 10), ph = r.range(0, TAU);
    for (let y = 0; y < h; y++) {
      const t = y / h, rad = lerp(1.6, 0.5, t), ox = Math.cos(ph + t * 4) * t * 1.2, oz = Math.sin(ph + t * 4) * t * 1.2;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { if (Math.hypot(dx - ox, dz - oz) > rad) continue; const px = Math.floor(x) + dx, pz = Math.floor(z) + dz; if (lgFH(C, px, pz) < 0 && y === 0) continue; lgPut(C, px, fh + y, pz, y % 3 === 2 ? M.trim : M.pillar); if (y === 0) lgClaim(C, px, pz); }
    }
    const tx = Math.floor(x + Math.cos(ph + 4) * 1.2), tz = Math.floor(z + Math.sin(ph + 4) * 1.2);
    lgPut(C, tx, fh + h, tz, M.accent); lgLight(C, tx + 0.5, fh + h + 1, tz + 0.5, 7, C.st.lightCol ? r.pick(C.st.lightCol) : [1.4, 0.7, 1.6]);
  } },
};
function y2b(M) { return M.cap; }

// ---------- Klippen-Landmarken (stehen auf/aus der Mauer) ----------
const LG_CLIFF = {
  turm: { size: 2.4, build(C, x, z) {
    const r = C.r, M = C.st.mat, rad = r.range(1.9, 2.5), R = Math.ceil(rad);
    let base = 0; for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const k = (Math.floor(z) + dz) * C.W + Math.floor(x) + dx; base = Math.max(base, C.wallH[k]); }
    const top = Math.min(C.H - 3, base + r.int(4, 7)), brk = r.range(0, TAU), broken = r.chance(0.6);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dz); if (d > rad) continue;
      const px = Math.floor(x) + dx, pz = Math.floor(z) + dz;
      const ang = Math.atan2(dz, dx), rim = d > rad - 1.1;
      let h = top - (broken ? Math.round(Math.max(0, Math.cos(ang - brk)) * 3) : 0);
      for (let y = 0; y < h; y++) lgPut(C, px, y, pz, rim && (y === top - 3 || y === base + 1) && (dx === 0 || dz === 0) ? B.DARK : y % 4 === 3 && rim ? M.trim : M.wall);
      if (rim && (Math.round(ang * 4) % 2 === 0) && h === top) lgPut(C, px, h, pz, M.trim);
      C.wallH[pz * C.W + px] = Math.max(C.wallH[pz * C.W + px], h);
    }
  } },
  mauer: { size: 1, build(C, x, z, ro) {
    // Zinnenmauer entlang des Raumrands auf der Klippe (Bogen von ~70°)
    const r = C.r, M = C.st.mat, a0 = Math.atan2(z - ro.z, x - ro.x), d0 = Math.hypot(x - ro.x, z - ro.z), span = r.range(0.7, 1.2);
    let last = -1;
    for (let s = -span / 2; s <= span / 2; s += 0.6 / d0) {
      const a = a0 + s, px = Math.floor(ro.x + Math.cos(a) * d0), pz = Math.floor(ro.z + Math.sin(a) * d0), k = pz * C.W + px;
      if (k === last || px < 1 || pz < 1 || px >= C.W - 1 || pz >= C.D - 1) continue; last = k;
      if (C.floor[k] >= 0 || C.voidM[k]) continue;
      const base = C.wallH[k], h = 2 + ((px + pz) % 2);
      for (let y = base; y < base + h; y++) lgPut(C, px, y, pz, y === base + h - 1 ? M.trim : M.wall);
      C.wallH[k] = base + h;
    }
  } },
  felsnadel: { size: 2.2, build(C, x, z) {
    const r = C.r, rad = r.range(1.4, 2.3), R = Math.ceil(rad + 1);
    let base = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) base = Math.max(base, C.wallH[(Math.floor(z) + dz) * C.W + Math.floor(x) + dx]);
    const top = Math.min(C.H - 2, base + r.int(6, 11)), cap = C.bio.id === 'glutschlucht';
    for (let y = 0; y < top; y++) {
      const t = y / top, rr = rad * (1 - t * 0.45) + (cap && y >= top - 2 ? 0.9 : 0);
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const px = Math.floor(x) + dx, pz = Math.floor(z) + dz; if (C.floor[pz * C.W + px] >= 0) continue;
        if (Math.hypot(dx, dz) > rr * (0.85 + 0.3 * valueNoise2(px * 0.8, y * 0.4 + pz * 0.8, C.nseed + 9))) continue;
        lgPut(C, px, y, pz, y === top - 1 ? C.st.wallTop : lgRock(C, px, y, pz));
        if (y === top - 1) C.wallH[pz * C.W + px] = Math.max(C.wallH[pz * C.W + px], top);
      }
    }
  } },
  obelisk: { size: 1.5, build(C, x, z) {
    const cx = Math.floor(x), cz = Math.floor(z), base = C.wallH[cz * C.W + cx], M = C.st.mat;
    for (let y = base; y < base + 5; y++) lgPut(C, cx, y, cz, y === base ? M.trim : M.pillar);
    lgPut(C, cx, base + 5, cz, M.accent);
    C.wallH[cz * C.W + cx] = base + 6;
  } },
  steinmann: { size: 1, build(C, x, z) { const cx = Math.floor(x), cz = Math.floor(z), base = C.wallH[cz * C.W + cx]; lgPut(C, cx, base, cz, C.st.mat.trim); lgPut(C, cx, base + 1, cz, C.st.mat.trim); lgPut(C, cx, base + 2, cz, B.SNOW); } },
  totem: { size: 1, build(C, x, z) { const cx = Math.floor(x), cz = Math.floor(z), base = C.wallH[cz * C.W + cx]; for (let y = base; y < base + 3; y++) lgPut(C, cx, y, cz, C.st.mat.wood); lgPut(C, cx, base + 3, cz, B.BONE); } },
};

// Innenhof: Zinnenmauern, Torpfosten, Ecktürme
function lgCourtWalls(C, ro) {
  const { W, D, wdist, wnear, region, floor, voidM, wallH } = C, M = C.st.mat;
  const top = ro.h + 4, R = ro.r * 1.35 + 4;
  const x0 = Math.max(0, Math.floor(ro.x - R)), x1 = Math.min(W - 1, Math.ceil(ro.x + R)), z0 = Math.max(0, Math.floor(ro.z - R)), z1 = Math.min(D - 1, Math.ceil(ro.z + R));
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const k = z * W + x; if (floor[k] >= 0 || voidM[k]) continue;
    const nk = wnear[k]; if (nk < 0 || region[nk] !== ro.id || wdist[k] > 2.6) continue;
    const merlon = wdist[k] <= 1.6 && (x + z) % 2 === 0;
    const h = top + (merlon ? 1 : 0);
    for (let y = 0; y < h; y++) lgPut(C, x, y, z, y === top - 1 ? M.trim : y === h - 1 && merlon ? M.trim : (hash3(x, y, z, 5) < 0.18 ? M.wall2 : M.wall));
    for (let y = h; y < Math.min(C.H, wallH[k] + 1); y++) lgPut(C, x, y, z, 0);
    wallH[k] = h;
  }
  // Torpfosten neben den Ausgängen
  for (const ex of ro.exits) {
    const nx = -Math.sin(ex.a), nz = Math.cos(ex.a);
    for (const s of [-1, 1]) {
      for (let o = ex.w * 0.5 + 0.4; o < ex.w * 0.5 + 3; o += 0.5) {
        const px = Math.floor(ex.x + nx * o * s), pz = Math.floor(ex.z + nz * o * s); if (px < 1 || pz < 1 || px >= W - 1 || pz >= D - 1) break;
        const k = pz * W + px; if (floor[k] >= 0) continue; if (voidM[k]) break;
        for (let y = 0; y < top + 2; y++) lgPut(C, px, y, pz, M.trim);
        lgPut(C, px, top + 2, pz, M.cap); wallH[k] = top + 3;
        break;
      }
    }
  }
  // Ecktürme
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, d = ro.r * lgEdge(ro, a) + 2.2, cx = ro.x + Math.cos(a) * d, cz = ro.z + Math.sin(a) * d, rad = 2.1;
    let ok = true;
    for (let dz = -3; dz <= 3 && ok; dz++) for (let dx = -3; dx <= 3; dx++) { const px = Math.floor(cx) + dx, pz = Math.floor(cz) + dz; if (px < 1 || pz < 1 || px >= W - 1 || pz >= D - 1 || floor[pz * W + px] >= 0 || voidM[pz * W + px]) { if (Math.hypot(dx, dz) <= rad + 0.5) { ok = false; break; } } }
    if (!ok) continue;
    const tt = top + 3;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const dd = Math.hypot(dx, dz); if (dd > rad) continue;
      const px = Math.floor(cx) + dx, pz = Math.floor(cz) + dz, rim = dd > rad - 1.1;
      const h = tt + (rim && (dx + dz) % 2 === 0 ? 1 : 0);
      for (let y = 0; y < h; y++) lgPut(C, px, y, pz, (rim && y === top + 1 && (dx === 0 || dz === 0)) ? B.DARK : y === tt - 1 ? M.trim : M.wall);
      wallH[pz * W + px] = h;
    }
  }
}

// ---------- Verteilung ----------
function lgLandmarks(C) {
  const { r, st, rooms } = C;
  for (const ro of rooms) {
    // Krönung der obersten Terrasse
    if (ro.topSlot) {
      const [x, z, a] = ro.topSlot, kind = r.pick(['obelisk', 'sockel', 'kohlebecken', Object.keys(st.marks).find((k) => k === 'spitze') || 'obelisk']);
      if (lgCellFree(C, x, z, ro, LG_MARKS[kind].size * 0.7)) lgStruct(C, 'terrassenmal', () => LG_MARKS[kind].build(C, ro, x, z, a + Math.PI));
    }
    let n = ro.kind === 'start' ? 1 : Math.round(ro.r / 4.6) + (r.chance(0.35) ? 1 : 0);
    if (ro.form === 'arena' || ro.form === 'halle' || ro.form === 'hof') n = Math.min(n, 1);
    if (ro.kind === 'end' && C.spec.boss) n = 0;
    for (let i = 0, tries = 0; i < n && tries < 10; tries++) {
      const kind = lgPick(r, st.marks); if (!kind || !LG_MARKS[kind]) break;
      const Mk = LG_MARKS[kind];
      if (Mk.minR && ro.r < Mk.minR) continue;
      const s = lgEdgeSlot(C, ro, Mk.size > 2.5 ? 0.5 : 0.6, Mk.size > 2.5 ? 0.62 : 0.82, 0.6); if (!s) continue;
      if (!lgCellFree(C, s[0], s[1], ro, Mk.size)) continue;
      lgStruct(C, 'mal_' + kind, () => Mk.build(C, ro, s[0], s[1], s[2] + Math.PI));
      lgReserve(C, s[0], s[1], Mk.size);
      i++;
    }
    // Klippen-Landmarke
    if (!st.island && Object.keys(st.cliffMarks).length && r.chance(ro.kind === 'side' ? 0.3 : 0.6)) {
      const kind = lgPick(r, st.cliffMarks); const Mk = LG_CLIFF[kind]; if (!Mk) continue;
      for (let t = 0; t < 12; t++) {
        const a = r.range(0, TAU); if (lgExitGap(ro, a) < 0.7) continue;
        const d = ro.r * lgEdge(ro, a) + (kind === 'mauer' ? 2.2 : r.range(3.5, 5.5)), x = ro.x + Math.cos(a) * d, z = ro.z + Math.sin(a) * d;
        if (!lgWallFree(C, x, z, Mk.size + 0.8)) continue;
        lgStruct(C, 'klippe_' + kind, () => Mk.build(C, x, z, ro), false);
        break;
      }
    }
  }
  lgLights(C);
  lgCorridorMarks(C);
}
function lgWallFree(C, x, z, rad) {
  const R = Math.ceil(rad);
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dz * dz > rad * rad + 0.5) continue;
    const px = Math.floor(x) + dx, pz = Math.floor(z) + dz; if (px < 1 || pz < 1 || px >= C.W - 1 || pz >= C.D - 1) return false;
    const k = pz * C.W + px; if (C.floor[k] >= 0 || C.voidM[k] || C.wdist[k] < 1.2) return false;
  }
  return true;
}
// Lichter je Stil: Kristalladern (Höhlen), Kohlebecken (Zitadelle/Riss), Laternen (Wald/Moor)
function lgLights(C) {
  const { r, st, rooms, W, D, floor, region } = C;
  if (st.lights === 'kristall') {
    for (const ro of rooms) {
      const n = Math.max(2, Math.round(ro.r / 3.2));
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + r.range(0, 0.6);
        // vom Rand nach außen die erste Mauerzelle suchen
        let hit = null, last = null;
        for (let d = ro.r * 0.6; d < ro.r * 1.5 + 3; d += 0.5) {
          const x = Math.floor(ro.x + Math.cos(a) * d), z = Math.floor(ro.z + Math.sin(a) * d); if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1) break;
          const k = z * W + x; if (floor[k] >= 0) last = [x, z, floor[k]]; else if (last && !C.voidM[k]) { hit = [x, z]; break; } else if (C.voidM[k]) break;
        }
        if (!hit || !last) continue;
        const col = st.lightCol ? st.lightCol[(i + ro.id) % st.lightCol.length] : [0.5, 1.1, 1.6];
        lgStruct(C, 'kristallader', () => {
          // Ader aus Kristallblöcken in der Wand
          const [hx, hz] = hit, fy = last[2];
          for (let j = 0; j < 5; j++) { const y = fy + r.int(0, 3), ox = r.int(-1, 1), oz = r.int(-1, 1), x = hx + ox, z = hz + oz; const k = z * W + x; if (x < 0 || z < 0 || x >= W || z >= D || floor[k] >= 0 || C.voidM[k] || y >= C.wallH[k]) continue; lgPut(C, x, y, z, B.CRYSTAL); }
          lgLight(C, (hx + last[0]) / 2 + 0.5, fy + 1.6, (hz + last[1]) / 2 + 0.5, 7, col);
          C.anchors.push({ k: 'kristall', x: last[0] + 0.5, y: fy, z: last[1] + 0.5, room: ro.id, wx: hx + 0.5, wz: hz + 0.5 });
        }, false);
      }
    }
  } else if (st.lights === 'feuer') {
    for (const ro of rooms) {
      if (ro.form === 'arena' || ro.form === 'halle') continue; // haben eigene Becken
      const n = Math.max(2, Math.round(ro.r / 3.6));
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + r.range(0, 0.5); if (lgExitGap(ro, a) < 0.45) continue;
        const d = ro.r * lgEdge(ro, a) * 0.84, x = ro.x + Math.cos(a) * d, z = ro.z + Math.sin(a) * d;
        if (!lgCellFree(C, x, z, ro, 0.5)) continue;
        lgStruct(C, 'becken', () => lgBrazier(C, x, z, lgFH(C, x, z)));
        lgReserve(C, x, z, 0.8);
      }
    }
  }
}
// Gang-Ausstattung: Laternen am Wegrand, Wandlaternen, Grubenstützen
function lgCorridorMarks(C) {
  const { r, st, W, D, floor, keep } = C;
  for (const c of C.corr) {
    const p = c.pts, n = p.length / 3;
    const step = st.lights === 'laterne' ? 13 : st.lights === 'feuer' ? 10 : st.id === 'kristallhoehlen' ? 11 : 0;
    if (!step) continue;
    let next = c.sa + step * 0.6, side = r.chance(0.5) ? 1 : -1;
    for (let q = 1; q < n; q++) {
      const s = p[q * 3 + 2]; if (s < next || s > c.sb - 2) continue;
      next = s + step * r.range(0.8, 1.2); side = -side;
      const x = p[q * 3], z = p[q * 3 + 1], tx = x - p[q * 3 - 3], tz = z - p[q * 3 - 2], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
      if (st.id === 'kristallhoehlen' && r.chance(0.7)) {
        // Grubenstütze quer über den Gang (Balken 5 hoch)
        const a = Math.atan2(tz, tx);
        lgStruct(C, 'stuetze', () => {
          let ends = [];
          for (const sg of [-1, 1]) { for (let o = 1; o < c.w; o += 0.5) { const px = Math.floor(x + nx * o * sg), pz = Math.floor(z + nz * o * sg); if (px < 1 || pz < 1 || px >= W - 1 || pz >= D - 1) break; const k = pz * W + px; if (floor[k] < 0) { const bx = Math.floor(x + nx * (o - 0.5) * sg), bz = Math.floor(z + nz * (o - 0.5) * sg); ends.push([bx, bz]); break; } } }
          if (ends.length < 2) return;
          const fa = lgFH(C, ends[0][0], ends[0][1]), fb = lgFH(C, ends[1][0], ends[1][1]); if (fa < 0 || fb < 0) return;
          const top = Math.max(fa, fb) + 5;
          lgPillar(C, ends[0][0], ends[0][1], fa, top - fa, C.st.mat.wood, 0); lgPillar(C, ends[1][0], ends[1][1], fb, top - fb, C.st.mat.wood, 0);
          lgLine(C, ends[0][0], top, ends[0][1], ends[1][0], top, ends[1][1], C.st.mat.plank);
          if (r.chance(0.5)) { lgPut(C, Math.floor(x), top - 1, Math.floor(z), B.LANTERN); lgLight(C, Math.floor(x) + 0.5, top - 1.5, Math.floor(z) + 0.5, 7, [1.6, 1.1, 0.5]); }
        });
        continue;
      }
      // Rand suchen
      let edge = null, wall = null;
      for (let o = 0.5; o < c.w + 1; o += 0.5) {
        const px = Math.floor(x + nx * o * side), pz = Math.floor(z + nz * o * side); if (px < 1 || pz < 1 || px >= W - 1 || pz >= D - 1) break;
        const k = pz * W + px; if (floor[k] >= 0 && !(C.keep[k] & 12)) edge = [px, pz, k]; else if (floor[k] < 0) { if (!C.voidM[k]) wall = [px, pz, k]; break; }
      }
      if (st.lights === 'feuer' && wall && edge) {
        // Wandlaterne in die Mauer eingelassen
        lgStruct(C, 'wandlaterne', () => { const y = floor[edge[2]] + 2; if (y < C.wallH[wall[2]]) { lgPut(C, wall[0], y, wall[1], B.LANTERN); lgPut(C, wall[0], y - 1, wall[1], B.METAL); lgLight(C, (wall[0] + edge[0]) / 2 + 0.5, y + 0.5, (wall[1] + edge[1]) / 2 + 0.5, 7, [1.9, 0.9, 0.4]); } }, false);
      } else if (edge && !(keep[edge[2]] & 1) && wall) {
        lgStruct(C, 'weglaterne', () => LG_MARKS.laterne.build(C, null, edge[0] + 0.5, edge[1] + 0.5, 0));
      }
    }
  }
}
