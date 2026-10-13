// Levelgenerator – Gelände: Bäche/Lavaströme/Eisbäche quer über Gänge (mit Brücke, Quelle als Wasserfall, Abfluss mit Gitter),
// Schluchten (Abgrund mit Hängebrücke/Steinbrücke und Geländern), Wasserfälle an Raumklippen mit Becken, gefrorene Fälle.
// lgBake baut daraus Meshes (fallendes Wasser/Lava, Gischt) als statische Batches in world.statics.

function lgTerrain(C) {
  const { r, st } = C;
  const cands = C.corr.filter((c) => !c.side && !c.loop && c.sb - c.sa >= 9);
  r.shuffle(cands);
  // vorgemerkte flache Gänge zuerst
  cands.sort((a, b) => (C.flatLinks && C.flatLinks.has(b.b) ? 1 : 0) - (C.flatLinks && C.flatLinks.has(a.b) ? 1 : 0));
  const used = new Set();
  const tryKind = (kind) => { for (const c of cands) { if (used.has(c)) continue; if (lgCrossing(C, c, kind)) { used.add(c); return true; } } return false; };
  // Schluchten
  if (st.chasm && cands.length && r.chance(st.chasm)) {
    const n = cands.length > 3 && r.chance(0.4) ? 2 : 1;
    for (let i = 0; i < n; i++) if (!tryKind('schlucht')) break;
  }
  // Bäche / Lava / Eis
  if (st.river) {
    for (let i = 0; i < (st.river.max || 1); i++) {
      if (!r.chance(i ? st.river.chance * 0.6 : st.river.chance)) break;
      if (!tryKind(st.river.kind)) break;
    }
  }
  // Wasserfälle an Raumklippen
  if (st.falls && !st.island) {
    const rooms = r.shuffle(C.rooms.filter((ro) => ro.kind !== 'start' && !(ro.kind === 'end' && C.spec.boss) && ro.form !== 'hof' && ro.form !== 'arena'));
    let n = 0;
    for (const ro of rooms) { if (n >= 2 || !r.chance(st.falls.chance * (n ? 0.5 : 1))) continue; if (lgRoomFall(C, ro, st.falls.kind)) n++; }
  }
  // Inselwelten: Wasserfälle über den Inselrand ins Nichts
  if (st.falls && st.island && r.chance(st.falls.chance)) {
    for (const ro of r.shuffle(C.rooms.slice())) { if (ro.kind === 'start' || ro.kind === 'end') continue; if (lgIslandFall(C, ro, st.falls.kind)) break; }
  }
}

// Höhenprofil eines Gangs mit Plateau um s0..s1 neu berechnen
function lgPlateau(C, c, s0, s1, hc) {
  const { N, cidx, region, floor, ct, rooms } = C, ci = C.corr.indexOf(c), A = rooms[c.a], Bq = rooms[c.b];
  for (let k = 0; k < N; k++) {
    if (cidx[k] !== ci || region[k] !== 1000 + ci) continue;
    const s = ct[k];
    let h;
    if (s < s0) { const u = clamp((s - c.sa) / Math.max(1, s0 - c.sa), 0, 1); h = lerp(A.h, hc, u); }
    else if (s > s1) { const u = clamp((s - s1) / Math.max(1, c.sb - s1), 0, 1); h = lerp(hc, Bq.h, u); }
    else h = hc;
    floor[k] = Math.round(h);
  }
}

// Querung eines Gangs: kind = 'wasser' | 'lava' | 'eis' | 'schlucht'
function lgCrossing(C, c, kind) {
  const { r, W, D, floor, region, keep, voidM, rooms } = C;
  const A = rooms[c.a], Bq = rooms[c.b], len = c.sb - c.sa;
  const sc = c.sa + len * r.range(0.4, 0.6);
  const p = c.pts, n = p.length / 3;
  let q = 1; while (q < n - 1 && p[q * 3 + 2] < sc) q++;
  const px = p[q * 3], pz = p[q * 3 + 1];
  const tx0 = p[q * 3 + 3] - p[q * 3 - 3], tz0 = p[q * 3 + 4] - p[q * 3 - 2], tl = Math.hypot(tx0, tz0) || 1;
  // Querrichtung mit leichter Schräge, Gangrichtung achsnah runden (sauberere Brücken)
  let ta = Math.atan2(tz0 / tl, tx0 / tl); ta = Math.round(ta / (Math.PI / 4)) * (Math.PI / 4);
  const tx = Math.cos(ta), tz = Math.sin(ta), nx = -tz, nz = tx;
  const chasm = kind === 'schlucht';
  const halfU = chasm ? r.range(1.6, 2.6) : r.range(1.2, 1.9);   // halbe Breite des Bands (entlang des Gangs)
  const bridgeHalf = Math.max(2, c.w * 0.5 + 0.6);                // halbe Brückenbreite (quer)
  const plat = halfU + 2.4;
  const dh = Math.abs(A.h - Bq.h);
  const fail = (w) => { if (C.spec.debug) (C.dbgX || (C.dbgX = [])).push(kind + ':' + w); return false; };
  if (dh > (len - plat * 2) * 0.5) return fail('steil' + dh + '/' + len.toFixed(0));
  const hc = Math.round(lerp(A.h, Bq.h, (sc - c.sa) / len));
  // Bandlänge je Seite: bis kurz vor Räume, max. ~10 Zellen in die Mauer
  const reach = (sg) => {
    let v = 0;
    for (; v < bridgeHalf + 12; v += 0.5) {
      const x = px + nx * v * sg, z = pz + nz * v * sg; if (x < 3 || z < 3 || x >= W - 3 || z >= D - 3) break;
      let bad = false;
      for (let u = -halfU - 1.5; u <= halfU + 1.5; u += 0.5) { const k = Math.floor(z + tz * u) * W + Math.floor(x + tx * u); if (region[k] >= 0 && region[k] < 1000) { bad = true; break; } if (region[k] >= 1000 && region[k] !== 1000 + C.corr.indexOf(c)) { bad = true; break; } }
      if (bad) break;
    }
    return v - 1;
  };
  const vPos = Math.min(reach(1), bridgeHalf + r.range(5, 10)), vNeg = Math.min(reach(-1), bridgeHalf + r.range(5, 10));
  if (vPos < bridgeHalf + 2 || vNeg < bridgeHalf + 2) return fail('eng' + vPos.toFixed(1) + '/' + vNeg.toFixed(1) + '/' + bridgeHalf.toFixed(1));
  lgPlateau(C, c, sc - plat, sc + plat, hc);
  const ci = C.corr.indexOf(c);
  const band = [], deck = [], rails = [], inB = new Set();
  const R = Math.ceil(Math.max(vPos, vNeg) + 2);
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const x = Math.floor(px) + dx, z = Math.floor(pz) + dz; if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1) continue;
    const ox = x + 0.5 - px, oz = z + 0.5 - pz, u = ox * tx + oz * tz, v = ox * nx + oz * nz;
    const k = z * W + x;
    if (region[k] >= 0 && region[k] < 1000) continue;
    const wob = chasm ? (valueNoise2(x * 0.35, z * 0.35, C.nseed + 51) - 0.5) * 1.2 : (valueNoise2(x * 0.4, z * 0.4, C.nseed + 52) - 0.5) * 0.6;
    const inBand = Math.abs(u) <= halfU + wob && v <= vPos && v >= -vNeg;
    const inDeck = Math.abs(u) <= halfU + 0.8 && Math.abs(v) <= bridgeHalf;
    if (inDeck) { deck.push(k); if (Math.abs(v) > bridgeHalf - 1) rails.push(k); }
    else if (Math.abs(v) <= bridgeHalf && Math.abs(u) <= halfU + 2.6 && floor[k] >= 0) keep[k] |= 1; // Auffahrt frei halten
    if (inBand) { band.push([k, v]); inB.add(k); }
  }
  if (band.length < 8) return fail('band');
  const M = C.st.mat;
  if (chasm) {
    const isDeck = new Set(deck);
    for (const [k] of band) { if (isDeck.has(k)) continue; voidM[k] = 1; floor[k] = -1; region[k] = -1; C.isCorr[k] = 0; keep[k] |= 16; }
    for (const k of deck) { floor[k] = hc; region[k] = 1000 + ci; C.isCorr[k] = C.isCorr[k] || 1; keep[k] |= 8; C.surf[k] = M.plank; if (inB.has(k)) { C.colBot[k] = hc - 2; C.faceB[k] = M.wood; C.faceY[k] = hc - 2; } }
  } else {
    // Wasser-/Lava-/Eisrinne: auch in der Mauer (Schlucht mit Bach), Deckzellen bekommen später die Brücke
    for (const [k] of band) {
      if (floor[k] < 0) { floor[k] = hc; region[k] = -2; }
      else floor[k] = hc;
      if (kind === 'eis') { C.surf[k] = B.ICE; keep[k] |= 4; continue; }
      keep[k] &= ~4; lgSetLiquid(C, k, kind);
    }
    // Ufer
    const sh = lgShoreBlock(C, kind);
    for (const [k] of band) { const x = k % W, z = (k / W) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (z + dz) * W + x + dx; if (floor[j] >= 0 && !(keep[j] & 4) && !C.surf[j] && C.isCorr[j] !== 2) C.surf[j] = sh; } }
    C.pools.push({ x: px, z: pz, r: halfU, lava: kind === 'lava', river: true });
  }
  // Quelle (Wasserfall) am einen Ende, Abfluss am anderen
  const srcSide = r.chance(0.5) ? 1 : -1;
  const vEnd = srcSide > 0 ? vPos : vNeg;
  if (!chasm) {
    const fallH = r.int(5, 8);
    for (let t = 0.5; t <= 3.5; t += 0.5) for (let u = -halfU - 1; u <= halfU + 1; u += 0.5) {
      const x = Math.floor(px + nx * (vEnd + t) * srcSide + tx * u), z = Math.floor(pz + nz * (vEnd + t) * srcSide + tz * u), k = z * W + x;
      if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1 || floor[k] >= 0) continue;
      C.fixH[k] = hc + fallH;
    }
    const fx = px + nx * (vEnd + 0.5) * srcSide, fz = pz + nz * (vEnd + 0.5) * srcSide;
    const liq = kind === 'lava' ? 'lava' : kind === 'eis' ? 'eis' : 'wasser';
    if (liq !== 'eis') C.features.push({ k: 'fall', x: fx, z: fz, nx: -nx * srcSide, nz: -nz * srcSide, y0: hc - 0.25, y1: hc + fallH - 0.15, w: halfU * 2, liquid: liq });
    C.jobs.push({ tag: 'quelle', floor: false, fn: () => lgFallTop(C, fx, fz, -nx * srcSide, -nz * srcSide, halfU, hc + fallH, liq) });
    if (liq === 'lava') { for (let s = -1; s <= 1; s++) C.lights.push([px + nx * s * vEnd * 0.6, hc + 1, pz + nz * s * vEnd * 0.6, 9, 2.2, 0.85, 0.3]); C.lights.push([fx, hc + fallH * 0.5, fz, 9, 2.4, 0.9, 0.3]); }
    // Abfluss: Gitter
    const vOut = srcSide > 0 ? vNeg : vPos;
    if (liq === 'wasser') C.jobs.push({ tag: 'gitter', floor: false, fn: () => {
      for (let u = -halfU - 0.5; u <= halfU + 0.5; u += 0.5) {
        const x = Math.floor(px - nx * (vOut + 0.6) * srcSide + tx * u), z = Math.floor(pz - nz * (vOut + 0.6) * srcSide + tz * u), k = z * W + x;
        if (floor[k] >= 0) continue;
        for (let y = hc - 1; y < hc + 2; y++) lgPut(C, x, y, z, (x + z) % 2 ? B.METAL : (y === hc + 1 ? M.trim : 0));
      }
    } });
  }
  // Brücke
  C.features.push({ k: 'bridge', x: px, z: pz, tx, tz, len: halfU * 2 + 2, w: bridgeHalf * 2, kind });
  C.jobs.push({ tag: 'bruecke', fn: () => lgBridge(C, { deck, rails, band, inB, px, pz, tx, tz, nx, nz, halfU, bridgeHalf, hc, kind, ci }) });
  // Geländer an Gangrändern zum Abgrund
  if (chasm) C.jobs.push({ tag: 'gelaender', fn: () => {
    const isDeck = new Set(deck);
    for (let dz = -R - 2; dz <= R + 2; dz++) for (let dx = -R - 2; dx <= R + 2; dx++) {
      const x = Math.floor(px) + dx, z = Math.floor(pz) + dz; if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1) continue;
      const k = z * W + x; if (floor[k] < 0 || isDeck.has(k) || (keep[k] & 1)) continue;
      let nearVoid = false; for (let ez = -1; ez <= 1; ez++) for (let ex = -1; ex <= 1; ex++) if (voidM[(z + ez) * W + x + ex]) nearVoid = true;
      if (!nearVoid) continue;
      const fh = floor[k], post = (x + z) % 2 === 0;
      if (post) { lgPut(C, x, fh, z, M.wood); lgPut(C, x, fh + 1, z, M.wood); } else lgPut(C, x, fh + 1, z, M.plank);
      keep[k] |= 2;
    }
  } });
  C.features.push({ k: chasm ? 'schlucht' : 'bach', x: px, z: pz, nx, nz, a: -vNeg, b: vPos, w: halfU * 2, kind });
  return true;
}
// Brückenbau
function lgBridge(C, o) {
  const { W, floor, keep, region, isCorr } = C, M = C.st.mat;
  const { deck, rails, hc, kind, ci, inB } = o;
  const isRail = new Set(rails);
  const stone = M.plank !== B.PLANKS || C.bio.id === 'aschenzitadelle' || C.bio.id === 'riss' || C.bio.id === 'prismawelt' || kind === 'lava';
  const dmat = stone ? M.trim : M.plank, rmat = stone ? M.wall : M.wood;
  for (const k of deck) {
    const x = k % W, z = (k / W) | 0;
    let y;
    if (kind === 'schlucht') {
      y = hc - 1; lgPut(C, x, y, z, dmat);
      if (isRail.has(k) || (x + z) % 3 === 0) lgPut(C, x, y - 1, z, rmat);
      floor[k] = hc;
    } else {
      // gewölbt: Deck eine Stufe über dem Ufer, Flüssigkeit fließt darunter
      y = hc; lgPut(C, x, y, z, dmat);
      if (kind !== 'eis' && inB.has(k)) lgPut(C, x, y - 1, z, kind === 'lava' ? B.LAVA : B.WATER);
      if (isRail.has(k)) lgPut(C, x, y - 1, z, rmat);
      floor[k] = hc + 1; C.liq[k] = 0;
    }
    region[k] = 1000 + ci; isCorr[k] = 1; keep[k] |= 8;
    if (isRail.has(k)) {
      const fy = floor[k];
      if ((x + z) % 2 === 0) { lgPut(C, x, fy, z, rmat); lgPut(C, x, fy + 1, z, rmat); if ((x * 3 + z) % 4 === 0 && kind !== 'schlucht') lgPut(C, x, fy + 2, z, B.LANTERN); }
      else lgPut(C, x, fy + 1, z, stone ? M.trim : M.plank);
      keep[k] |= 2;
    }
  }
  // Auffahrten: Treppenstufe vor dem gewölbten Deck
  if (kind !== 'schlucht') for (const sg of [-1, 1]) {
    for (let v = -o.bridgeHalf + 0.5; v <= o.bridgeHalf - 0.5; v += 0.5) {
      const x = Math.floor(o.px + o.tx * (o.halfU + 0.9) * sg + o.nx * v), z = Math.floor(o.pz + o.tz * (o.halfU + 0.9) * sg + o.nz * v), k = z * W + x;
      if (floor[k] >= 0 && !(keep[k] & 12)) C.surf[k] = M.stair;
    }
  }
  // Laternen an Steinbrücken
  if (stone) for (const k of rails) { const x = k % W, z = (k / W) | 0; if ((x * 3 + z) % 4 === 0 && (x + z) % 2 === 0 && kind !== 'schlucht') C.lights.push([x + 0.5, floor[k] + 2.6, z + 0.5, 6, 1.7, 1.1, 0.5]); }
}
// Kante oben am Fall: Rinne mit Flüssigkeit (bzw. Eiskaskade)
function lgFallTop(C, fx, fz, dx, dz, halfU, top, liq) {
  const { W } = C, nx = -dz, nz = dx;
  for (let t = 0.5; t <= 3.5; t += 0.5) for (let u = -halfU + 0.3; u <= halfU - 0.3; u += 0.5) {
    const x = Math.floor(fx - dx * t + nx * u), z = Math.floor(fz - dz * t + nz * u), k = z * W + x;
    if (C.floor[k] >= 0 || C.voidM[k]) continue;
    const h = C.wallH[k]; if (h < top - 1) continue;
    if (liq === 'eis') { lgPut(C, x, h - 1, z, B.ICE); continue; }
    lgPut(C, x, h - 1, z, liq === 'lava' ? B.LAVA : B.WATER); lgPut(C, x, h - 2, z, C.bio.under);
  }
  if (liq === 'eis') {
    // gefrorener Fall: Eis an der Klippenwand bis zum Boden
    for (let u = -halfU + 0.3; u <= halfU - 0.3; u += 0.5) {
      const x = Math.floor(fx + nx * u), z = Math.floor(fz + nz * u), k = z * W + x;
      if (C.floor[k] >= 0 || C.voidM[k]) continue;
      for (let y = C.floor[C.wnear[k]] - 1; y < C.wallH[k]; y++) if (hash3(x, y, z, 11) < 0.85) lgPut(C, x, y, z, B.ICE);
    }
  }
}
// Wasserfall an einer Raumklippe mit Becken
function lgRoomFall(C, ro, kind) {
  const { r, W, D, floor, region, keep } = C;
  const g = lgBiggestGap(ro); if (g.half < 0.6) return false;
  const a = g.a + r.range(-0.4, 0.4) * g.half, e = ro.r * lgEdge(ro, a);
  const dx = Math.cos(a), dz = Math.sin(a), nx = -dz, nz = dx;
  const halfU = r.range(1.0, 1.6), fallH = r.int(6, 9);
  // Mauer dahinter muss tief genug sein (keine Gänge/Räume)
  for (let t = 0; t <= 6; t += 0.5) for (let u = -halfU - 1.5; u <= halfU + 1.5; u += 0.5) {
    const x = Math.floor(ro.x + dx * (e + 1 + t) + nx * u), z = Math.floor(ro.z + dz * (e + 1 + t) + nz * u);
    if (x < 2 || z < 2 || x >= W - 2 || z >= D - 2) return false;
    const k = z * W + x; if (floor[k] >= 0 && region[k] !== ro.id) return false;
  }
  // Becken im Raum, Klippe dahinter senkrecht
  const pc = [ro.x + dx * (e - 1.6), ro.z + dz * (e - 1.6)];
  const pr = halfU + 1.1;
  let cells = 0;
  for (let zz = Math.floor(pc[1] - pr - 1); zz <= pc[1] + pr + 1; zz++) for (let xx = Math.floor(pc[0] - pr - 1); xx <= pc[0] + pr + 1; xx++) {
    const k = zz * W + xx; if (region[k] !== ro.id || (keep[k] & 1)) continue;
    if (Math.hypot(xx + 0.5 - pc[0], zz + 0.5 - pc[1]) > pr * (0.85 + 0.3 * valueNoise2(xx * 0.6, zz * 0.6, C.nseed + 3))) continue;
    floor[k] = ro.h; cells++;
    if (kind === 'eis') { C.surf[k] = B.ICE; keep[k] |= 4; } else lgSetLiquid(C, k, kind);
  }
  if (cells < 4) return false;
  // Ufer
  const sh = lgShoreBlock(C, kind);
  for (let zz = Math.floor(pc[1] - pr - 2); zz <= pc[1] + pr + 2; zz++) for (let xx = Math.floor(pc[0] - pr - 2); xx <= pc[0] + pr + 2; xx++) { const k = zz * W + xx; if (region[k] === ro.id && !(keep[k] & 4) && !C.surf[k]) { let nb = false; for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (keep[(zz + oz) * W + xx + ox] & 4) nb = true; if (nb) C.surf[k] = sh; } }
  for (let t = 0; t <= 3.5; t += 0.5) for (let u = -halfU - 1; u <= halfU + 1; u += 0.5) {
    const x = Math.floor(ro.x + dx * (e + t) + nx * u), z = Math.floor(ro.z + dz * (e + t) + nz * u), k = z * W + x;
    if (floor[k] < 0) C.fixH[k] = ro.h + fallH;
  }
  // Fallkante: erste Mauerzelle hinter dem Becken suchen
  let fe = e; for (let t = 0; t < 4; t += 0.25) { const x = Math.floor(ro.x + dx * (e + t)), z = Math.floor(ro.z + dz * (e + t)); if (floor[z * W + x] < 0) { fe = e + t; break; } }
  const fx = ro.x + dx * fe, fz = ro.z + dz * fe;
  if (kind !== 'eis') C.features.push({ k: 'fall', x: fx, z: fz, nx: -dx, nz: -dz, y0: ro.h - 0.25, y1: ro.h + fallH - 0.15, w: halfU * 2, liquid: kind });
  C.jobs.push({ tag: 'fallkante', floor: false, fn: () => lgFallTop(C, fx + dx * 0.5, fz + dz * 0.5, -dx, -dz, halfU, ro.h + fallH, kind) });
  if (kind === 'lava') { C.lights.push([fx - dx, ro.h + fallH * 0.5, fz - dz, 10, 2.4, 0.9, 0.3]); C.lights.push([pc[0], ro.h + 1, pc[1], 8, 2.0, 0.8, 0.3]); }
  C.pools.push({ x: pc[0], z: pc[1], r: pr, lava: kind === 'lava' });
  C.anchors.push({ k: 'wasserfall', x: fx, y: ro.h, z: fz, room: ro.id });
  return true;
}
// Inselrand-Fall (Prisma): Rinne über den Rand ins Leere
function lgIslandFall(C, ro, kind) {
  const { r, W, D, floor, region, keep, voidM } = C;
  const g = lgBiggestGap(ro); if (g.half < 0.6) return false;
  const a = g.a, dx = Math.cos(a), dz = Math.sin(a), nx = -dz, nz = dx, e = ro.r * lgEdge(ro, a);
  const halfU = 1.0;
  // Rinne vom Raum nach außen bis zum Abgrund
  const cells = [];
  for (let t = e - 3; t < e + 6; t += 0.5) for (let u = -halfU; u <= halfU; u += 0.5) {
    const x = Math.floor(ro.x + dx * t + nx * u), z = Math.floor(ro.z + dz * t + nz * u); if (x < 2 || z < 2 || x >= W - 2 || z >= D - 2) return false;
    const k = z * W + x; if (keep[k] & 1) return false; if (floor[k] >= 0 && region[k] !== ro.id) return false; cells.push([k, t]);
  }
  let fe = 0;
  for (const [k, t] of cells) { if (floor[k] < 0) { floor[k] = ro.h; region[k] = -2; voidM[k] = 0; } lgSetLiquid(C, k, kind === 'lava' ? 'lava' : 'wasser'); fe = Math.max(fe, t); }
  C.features.push({ k: 'fall', x: ro.x + dx * (fe + 0.6), z: ro.z + dz * (fe + 0.6), nx: dx, nz: dz, y0: ro.h - 14, y1: ro.h - 0.2, w: halfU * 2 + 0.6, liquid: kind, out: true });
  return true;
}

// ---------- Meshes: fallendes Wasser/Lava ----------
function lgFallMesh(m, f, seed) {
  const lava = f.liquid === 'lava';
  const H = f.y1 - f.y0, cols = Math.max(3, Math.round(f.w * 2.2)), rows = Math.max(4, Math.round(H * 1.4));
  const a = Math.atan2(f.nx, f.nz); // +Z lokal = in den Raum
  const base = hexRGB(lava ? '#ff7a1e' : '#9fd8f4'), hi = hexRGB(lava ? '#ffd27a' : '#f2fbff');
  m.save().t(f.x, f.y0, f.z).ry(a).mat(lava ? 'lava' : -1);
  // zwei Schichten: hinten dichter Vorhang, vorne helle Strähnen
  for (let layer = 0; layer < 2; layer++) {
    const off = layer * 0.14, wl = f.w * (layer ? 0.92 : 1);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const u0 = (i / cols - 0.5) * wl, u1 = ((i + 1) / cols - 0.5) * wl;
      const v0 = j / rows, v1 = (j + 1) / rows;
      // Bogen: oben schießt das Wasser etwas vor
      const zf = (v) => off + (f.out ? 0.6 * (1 - v) : 0.35 * Math.pow(v, 0.6)) + 0.05;
      const y0 = (1 - v1) * H, y1 = (1 - v0) * H;
      const strand = hash3(i, layer, seed, 7);
      if (layer && strand < 0.45) continue;
      const t = clamp(strand * 0.7 + (1 - v0) * 0.1, 0, 1);
      const c = [lerp(base[0], hi[0], t), lerp(base[1], hi[1], t), lerp(base[2], hi[2], t)];
      m.color('#ffffff', lava ? 1.7 : (layer ? 0.55 : 0.32)); m.col = c;
      const w0 = layer ? 0.5 : 0.25, w1 = j === rows - 1 ? 0 : w0;
      const n = [0, 0.3, 1];
      m.v(u0, y0, zf(v1), n[0], n[1], n[2], 0, v1, 1, null, w0); m.v(u1, y0, zf(v1), n[0], n[1], n[2], 1, v1, 1, null, w0); m.v(u1, y1, zf(v0), n[0], n[1], n[2], 1, v0, 1, null, w1);
      m.v(u0, y0, zf(v1), n[0], n[1], n[2], 0, v1, 1, null, w0); m.v(u1, y1, zf(v0), n[0], n[1], n[2], 1, v0, 1, null, w1); m.v(u0, y1, zf(v0), n[0], n[1], n[2], 0, v0, 1, null, w1);
    }
  }
  // Gischt / Glutschaum am Fuß
  if (!f.out) {
    m.color(lava ? '#ffb050' : '#ffffff', lava ? 1.5 : 0.6).wind(0.7).mat(-1);
    const nb = Math.round(f.w * 4 + 3);
    for (let i = 0; i < nb; i++) {
      const u = (hash3(i, 1, seed, 3) - 0.5) * f.w * 1.2, z = 0.3 + hash3(i, 2, seed, 3) * 0.9, s = 0.18 + hash3(i, 3, seed, 3) * 0.28;
      m.save().t(u, 0.15 + s * 0.3, z); m.sphere(s, { seg: 6, rings: 4, noise: 0.3, seed: i + seed, sy: 0.7 }); m.restore();
    }
  }
  m.restore();
}
function lgSpoutMesh(m, f, seed) {
  const lava = f.lava;
  m.save().t(f.x, f.y0, f.z).mat(lava ? 'lava' : -1).color(lava ? '#ffb040' : '#bfeaff', lava ? 1.6 : 0.5).wind(0.4);
  // vier Strahlen aus der Schale ins Becken
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.3;
    const pts = []; for (let t = 0; t <= 1.001; t += 0.25) pts.push([Math.cos(a) * (0.35 + t * 0.75), (f.y1 - f.y0) * (1 - t * t) + 0.1, Math.sin(a) * (0.35 + t * 0.75)]);
    m.tube(pts, (t) => 0.07 + t * 0.05, 5);
  }
  m.restore();
}
function lgBake(L, C) {
  if (typeof G === 'undefined' || !G || !G.R || typeof MB !== 'function') return;
  const falls = L.features.filter((f) => f.k === 'fall' || f.k === 'spout');
  if (!falls.length) return;
  const st = L.world.statics || (L.world.statics = []);
  falls.forEach((f, i) => {
    const m = new MB();
    if (f.k === 'fall') lgFallMesh(m, f, i + 1); else lgSpoutMesh(m, f, i + 1);
    const g = G.R.createStatic(m); if (g) st.push(g);
  });
}
