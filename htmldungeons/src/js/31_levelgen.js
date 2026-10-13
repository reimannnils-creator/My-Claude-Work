// Levelgenerator: Raumgraph → Raumformen (Lichtung, Höhle, Platz, Terrassen, Arena, Innenhof, Ruinenhalle, Teich) →
// geschwungene Wege → Gelände (Bäche, Lavaströme, Schluchten mit Brücken, Wasserfälle) → gestufte Klippen → Blöcke →
// Bauwerke (31a_lg_bauten.js) → Begehbarkeit + Erreichbarkeitsprüfung. Deterministisch aus dem Seed.
// Pflanzen, Felsen und Kristalle streuen die Mesh-Kits (35_dress.js) – hier entstehen nur Gelände und Bauwerke.
//
// Ergebnis L = { spec, bio, world, W, D, H, rooms, corr, floor, region, isCorr, walk, hmap, lights, fires, props, pools, rng }
//   floor[k]  begehbare Bodenhöhe (Oberkante) oder -1 (Mauer/Klippe/Abgrund)     region[k] Raum-ID | 1000+Gang | -2 Wasser/Lava
//   isCorr[k] 1 Gang, 2 Gangmitte (Weg)   walk[k] 0 nein, 1 ja, 2 Lava   hmap[k] Bodenhöhe bzw. Mauerhöhe
// Zusatzfelder (optional, für Kits/Deko): style, anchors [{k,x,y,z,r?,room?}], features [{k:'fall'|'bridge'|'bach'|'schlucht'|…}],
//   voidMask (Uint8, 1 = Abgrund), surfMask (Uint8: 1 Weg/Pflaster, 2 Bauwerk, 4 Flüssigkeit, 8 Brücke, 16 Abgrund).
// Räume: { id, x, z, r, h, main, kind ('start'|'room'|'side'|'end'), form, links, exits }.

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1);
  const qx = ax + dx * t, qz = az + dz * t;
  return [Math.hypot(px - qx, pz - qz), t];
}

const LG_SPAN = 230;   // angestrebte Ausdehnung des Raumbereichs (kompakte Anordnung)
const LG_MAXW = 360;   // harte Obergrenze der Weltgröße (vorher 220 – schnitt Räume ab)
const LG_MARGIN = 14;  // Rand um die Räume (Klippen, Türme, Schluchtenden)
const LG_H = 40;

// spec: {seed, biome, rooms, sideRooms, type, arena, boss, flat, bigEnd}
function generateLevel(spec) {
  const r = RNG(spec.seed);
  const bio = BIOMES[spec.biome] || BIOMES.auen;
  const st = typeof lgStyle === 'function' ? lgStyle(bio.id || spec.biome) : null;
  const C = { spec, r, bio, st, nseed: spec.seed % 9973, lights: [], fires: [], props: [], pools: [], anchors: [], features: [], jobs: [], structs: [], rec: null };
  const T0 = Date.now(), tm = (n) => { if (spec.debug) (C.tm || (C.tm = [])).push(n + ':' + (Date.now() - T0)); };
  lgLayout(C);
  lgHeights(C);
  lgCorridorPaths(C);
  lgAlloc(C);
  lgPrepRooms(C);
  lgRasterRooms(C);
  lgRasterCorr(C);
  lgLanes(C); tm('raster');
  for (const ro of C.rooms) { const F = LG_FORMS[ro.form]; if (F && F.build) F.build(C, ro); else lgTrail(C, ro); }
  if (typeof lgTerrain === 'function') lgTerrain(C);
  tm('formen'); lgCliffs(C); tm('klippen');
  lgWriteColumns(C); tm('saeulen');
  if (spec.debug) { lgWalk(C); C.dbgMissCols = lgReach(C).miss.map((x) => x.id + ':' + x.form); }
  // Bauwerke (Raumformen, Landmarken, Brücken, Lichter) – mit Protokoll, damit Blockaden zurückgenommen werden können
  for (const job of C.jobs) { lgStruct(C, job.tag || 'bau', job.fn, job.floor !== false); if (spec.debug) { lgWalk(C); const m = lgReach(C).miss; if (m.length) (C.dbgJob || (C.dbgJob = [])).push(job.tag + '>' + m.map((x) => x.id).join(',')); } }
  tm('jobs');
  if (typeof lgLandmarks === 'function') lgLandmarks(C);
  tm('marken');
  lgFinish(C); tm('fertig');
  const L = {
    spec, bio, world: C.world, W: C.W, D: C.D, H: C.H, rooms: C.rooms, corr: C.corr, floor: C.floor, region: C.region, isCorr: C.isCorr,
    walk: C.walk, hmap: C.hmap, lights: C.lights, fires: C.fires, props: C.props, pools: C.pools, rng: r,
    style: st ? st.id : bio.id, anchors: C.anchors, features: C.features, voidMask: C.voidM, surfMask: C.keep,
  };
  if (spec.debug) L.__C = C;
  if (typeof lgBake === 'function') { try { lgBake(L, C); } catch (e) { console.error('Levelgen-Meshes: ' + (e && e.message)); } }
  return L;
}

// ---------- Raumgraph ----------
function lgSpan(rooms, nx, nz, rad) {
  let a = nx - rad, b = nz - rad, c = nx + rad, d = nz + rad;
  for (const o of rooms) { a = Math.min(a, o.x - o.r); b = Math.min(b, o.z - o.r); c = Math.max(c, o.x + o.r); d = Math.max(d, o.z + o.r); }
  return Math.max(c - a, d - b);
}
function lgLayout(C) {
  const { spec, r, st } = C;
  const nMain = spec.rooms || 7;
  const rr = st ? st.roomR : [6.5, 10.5], gap = st ? st.gap : [7, 13];
  const rooms = [];
  let ang = r.range(0, TAU);
  for (let i = 0; i < nMain; i++) {
    let rad = i === 0 ? 7.5 : r.range(rr[0], rr[1]);
    const last = i === nMain - 1;
    if (last && (spec.boss || spec.bigEnd)) rad = spec.boss ? 15 : 12.5;
    if (spec.arena && last) rad = Math.max(rad, 12.5);
    let x = 0, z = 0;
    if (i > 0) {
      const prev = rooms[i - 1];
      let best = null, bestS = 1e9;
      for (let tries = 0; tries < 48; tries++) {
        const a = ang + r.range(-1, 1) * (tries < 20 ? 1 : 2);
        const d = prev.r + rad + r.range(gap[0], gap[1]);
        const nx = prev.x + Math.cos(a) * d, nz = prev.z + Math.sin(a) * d;
        if (!rooms.every((o) => Math.hypot(o.x - nx, o.z - nz) > o.r + rad + 5)) continue;
        const sp = lgSpan(rooms, nx, nz, rad);
        if (sp <= LG_SPAN) { best = [nx, nz, a]; break; }
        if (sp < bestS) { bestS = sp; best = [nx, nz, a]; }
      }
      if (!best) { const d = prev.r + rad + 12; best = [prev.x + Math.cos(ang) * d, prev.z + Math.sin(ang) * d, ang]; }
      [x, z, ang] = best;
      // sanfter Zug zur Mitte, damit die Kette nicht ausfranst
      if (i > 2) { let mx = 0, mz = 0; for (const o of rooms) { mx += o.x; mz += o.z; } mx /= rooms.length; mz /= rooms.length; const toC = Math.atan2(mz - z, mx - x); ang += angDiff(ang, toC) * 0.18; }
    }
    rooms.push({ id: i, x, z, r: rad, main: true, h: 0, kind: i === 0 ? 'start' : last ? 'end' : 'room', links: [], exits: [] });
  }
  // Nebenräume
  const nSide = spec.sideRooms ?? r.int(1, 3);
  for (let s = 0; s < nSide; s++) {
    let best = null, bestS = 1e9;
    for (let tries = 0; tries < 40; tries++) {
      const base = rooms[r.int(1, Math.max(1, nMain - 2))];
      const a = r.range(0, TAU), rad = r.range(4.8, 7), d = base.r + rad + r.range(6, 10);
      const nx = base.x + Math.cos(a) * d, nz = base.z + Math.sin(a) * d;
      if (!rooms.every((o) => Math.hypot(o.x - nx, o.z - nz) > o.r + rad + 4)) continue;
      const sp = lgSpan(rooms, nx, nz, rad);
      if (sp <= LG_SPAN) { best = [nx, nz, rad, base]; break; }
      if (sp < bestS) { bestS = sp; best = [nx, nz, rad, base]; }
    }
    if (best) rooms.push({ id: rooms.length, x: best[0], z: best[1], r: best[2], main: false, h: 0, kind: 'side', parent: best[3].id, links: [], exits: [] });
  }
  // Notfall: zu große Ausdehnung → Anordnung um den Schwerpunkt stauchen
  const span = lgSpan(rooms, rooms[0].x, rooms[0].z, rooms[0].r);
  const maxSpan = LG_MAXW - LG_MARGIN * 2;
  if (span > maxSpan) {
    const f = maxSpan / span; let mx = 0, mz = 0; for (const o of rooms) { mx += o.x; mz += o.z; } mx /= rooms.length; mz /= rooms.length;
    for (const o of rooms) { o.x = mx + (o.x - mx) * f; o.z = mz + (o.z - mz) * f; o.r *= Math.max(0.8, f); }
  }
  // Gänge: Hauptkette, Nebenräume, gelegentlich eine Abkürzung (Schleife)
  const corr = [];
  const cw = st ? st.corrW : [3.5, 5.5];
  for (let i = 1; i < nMain; i++) corr.push({ a: i - 1, b: i, w: r.range(cw[0], cw[1]) });
  for (const ro of rooms) if (!ro.main) corr.push({ a: ro.parent, b: ro.id, w: r.range(2.8, 3.6), side: true });
  if (nMain >= 5 && r.chance(st ? st.loops : 0.4)) {
    let bestPair = null, bd = 1e9;
    for (let i = 1; i < nMain - 2; i++) for (let j = i + 2; j < nMain - 1; j++) {
      const A = rooms[i], Bq = rooms[j], d = Math.hypot(A.x - Bq.x, A.z - Bq.z) - A.r - Bq.r;
      if (d > 5 && d < 16 && d < bd) { bd = d; bestPair = [i, j]; }
    }
    if (bestPair) corr.push({ a: bestPair[0], b: bestPair[1], w: r.range(2.8, 3.6), loop: true });
  }
  // Normalisieren, Weltgröße
  let minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9;
  for (const ro of rooms) { minX = Math.min(minX, ro.x - ro.r); minZ = Math.min(minZ, ro.z - ro.r); maxX = Math.max(maxX, ro.x + ro.r); maxZ = Math.max(maxZ, ro.z + ro.r); }
  const M = LG_MARGIN;
  C.W = Math.min(LG_MAXW, Math.ceil(maxX - minX + M * 2)); C.D = Math.min(LG_MAXW, Math.ceil(maxZ - minZ + M * 2)); C.H = LG_H;
  for (const ro of rooms) { ro.x = ro.x - minX + M; ro.z = ro.z - minZ + M; }
  C.rooms = rooms; C.corr = corr;
}
function lgHeights(C) {
  const { r, rooms, corr, st } = C;
  const hv = st ? st.hVar : [-2, 3];
  const gapOf = (A, Bq) => Math.max(2, Math.hypot(A.x - Bq.x, A.z - Bq.z) - A.r - Bq.r);
  let h = st ? st.h0 : 6;
  // Gänge für Querungen (Bach, Schlucht) vormerken: dort nur kleine Höhenunterschiede
  const flat = new Set();
  if (st) { const nf = (st.chasm ? 1 + (r.chance(0.4) ? 1 : 0) : 0) + (st.river ? (st.river.max || 1) : 0); for (let i = 0; i < nf; i++) flat.add(r.int(1, Math.max(1, rooms.filter((x) => x.main).length - 1))); }
  C.flatLinks = flat;
  for (const ro of rooms) {
    if (!ro.main) continue;
    if (ro.id > 0) { const prev = rooms[ro.id - 1], md = flat.has(ro.id) ? 1 : Math.max(1, Math.floor(gapOf(prev, ro) * 0.45)); h = clamp(h + clamp(r.int(hv[0], hv[1]), -md, md), 3, 15); }
    ro.h = h;
  }
  for (const ro of rooms) if (!ro.main) { const P = rooms[ro.parent], md = Math.max(1, Math.floor(gapOf(P, ro) * 0.45)); ro.h = clamp(P.h + clamp(r.int(-2, 3), -md, md), 3, 16); }
  // Schleifen nur behalten, wenn der Höhenunterschied begehbar bleibt
  for (let i = corr.length - 1; i >= 0; i--) { const c = corr[i]; if (c.loop && Math.abs(rooms[c.a].h - rooms[c.b].h) > gapOf(rooms[c.a], rooms[c.b]) * 0.45) corr.splice(i, 1); }
  for (const c of corr) { const A = rooms[c.a], Bq = rooms[c.b]; c.ax = A.x; c.az = A.z; c.bx = Bq.x; c.bz = Bq.z; c.L = Math.hypot(Bq.x - A.x, Bq.z - A.z); A.links.push(c); Bq.links.push(c); }
}
// Catmull-Rom in 2D
function lgCat(p, i, t) {
  const n = p.length - 1, p0 = p[Math.max(i - 1, 0)], p1 = p[i], p2 = p[Math.min(i + 1, n)], p3 = p[Math.min(i + 2, n)];
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}
function lgCorridorPaths(C) {
  const { r, rooms, st } = C;
  const meander = st ? st.meander : 0.14, angular = st && st.corrStyle === 'winkel';
  for (const c of C.corr) {
    const A = rooms[c.a], Bq = rooms[c.b];
    const dx = Bq.x - A.x, dz = Bq.z - A.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    let ctrl;
    if (angular && r.chance(0.6)) {
      // Winkelgang (Zitadelle): zwei gerade Stücke mit Knick
      const t = r.range(0.4, 0.6), off = r.range(-0.22, 0.22) * L;
      ctrl = [[A.x, A.z], [A.x + dx * t + nx * off, A.z + dz * t + nz * off], [Bq.x, Bq.z]];
    } else {
      const k = L > 34 ? 3 : 2, m = meander * L * (c.side || c.loop ? 0.7 : 1);
      ctrl = [[A.x, A.z]];
      let prevOff = 0;
      for (let j = 1; j <= k; j++) { let off = r.range(-1, 1) * m; if (Math.sign(off) === Math.sign(prevOff) && r.chance(0.6)) off = -off; prevOff = off; const t = j / (k + 1); ctrl.push([A.x + dx * t + nx * off, A.z + dz * t + nz * off]); }
      ctrl.push([Bq.x, Bq.z]);
    }
    const pts = []; let s = 0, px = ctrl[0][0], pz = ctrl[0][1];
    const n = ctrl.length - 1, per = Math.ceil(L * 2.2 / n);
    for (let i = 0; i < n; i++) for (let q = (i ? 1 : 0); q <= per; q++) {
      const t = q / per;
      const p = angular && ctrl.length === 3 ? [lerp(ctrl[i][0], ctrl[i + 1][0], t), lerp(ctrl[i][1], ctrl[i + 1][1], t)] : lgCat(ctrl, i, t);
      s += Math.hypot(p[0] - px, p[1] - pz); px = p[0]; pz = p[1];
      pts.push(p[0], p[1], s);
    }
    c.pts = pts; c.len = s; c.ctrl = ctrl;
  }
}
function lgAlloc(C) {
  const { W, D, H, bio } = C, N = W * D;
  C.N = N;
  C.world = new VoxelWorld(W, H, D, bio.pal);
  C.world.seed = C.spec.seed;
  C.wd = C.world.data;
  C.floor = new Int16Array(N).fill(-1);
  C.region = new Int16Array(N).fill(-1);
  C.isCorr = new Uint8Array(N);
  C.surf = new Uint8Array(N);    // Oberflächenblock (0 = Standard)
  C.faceB = new Uint8Array(N);   // Material der Säulenseite (Stützmauern, Brückenpfeiler …)
  C.faceY = new Int16Array(N);   // ab dieser Höhe
  C.keep = new Uint8Array(N);    // 1 frei halten, 2 Bauwerk, 4 Flüssigkeit, 8 Brücke, 16 Abgrund
  C.liq = new Uint8Array(N);     // Flüssigkeitsblock auf Bodenhöhe
  C.voidM = new Uint8Array(N);
  C.wallH = new Int16Array(N);
  C.fixH = new Int16Array(N).fill(-1); // erzwungene Mauerhöhe (Wasserfall-Kante, Hofmauer …)
  C.wallB = new Uint8Array(N);   // Mauermaterial-Überschreibung
  C.colBot = new Int16Array(N);  // Säulenunterkante (Brücken über Abgründen)
  C.cbest = new Float32Array(N).fill(1e9);
  C.cidx = new Int16Array(N).fill(-1);
  C.ct = new Float32Array(N);
}
// Raumrand als Polarfunktion (64 Stützstellen); Ausgänge werden auf <= 0.9 r begrenzt (Sperren in 80_run greifen bei 0.95 r).
function lgEdge(ro, a) {
  const e = ro.edgeBins; if (!e) return 1;
  const f = ((a / TAU) % 1 + 1) % 1 * 64, i = Math.floor(f), t = f - i;
  return e[i & 63] * (1 - t) + e[(i + 1) & 63] * t;
}
function lgInRoom(ro, x, z) { const dx = x - ro.x, dz = z - ro.z, d = Math.hypot(dx, dz); return d < ro.r * lgEdge(ro, Math.atan2(dz, dx)); }
function lgPrepRooms(C) {
  const { rooms, corr, r } = C;
  if (typeof lgAssignForms === 'function') lgAssignForms(C); else for (const ro of rooms) ro.form = 'lichtung';
  // Ausgänge aus den Gangkurven
  for (const c of corr) {
    const A = rooms[c.a], Bq = rooms[c.b], p = c.pts, n = p.length / 3;
    let ia = 0; for (; ia < n; ia++) if (Math.hypot(p[ia * 3] - A.x, p[ia * 3 + 1] - A.z) > A.r * 0.92) break;
    let ib = n - 1; for (; ib > 0; ib--) if (Math.hypot(p[ib * 3] - Bq.x, p[ib * 3 + 1] - Bq.z) > Bq.r * 0.92) break;
    ia = Math.min(ia, n - 1); ib = Math.max(ib, 0);
    A.exits.push({ c, a: Math.atan2(p[ia * 3 + 1] - A.z, p[ia * 3] - A.x), x: p[ia * 3], z: p[ia * 3 + 1], w: c.w });
    Bq.exits.push({ c, a: Math.atan2(p[ib * 3 + 1] - Bq.z, p[ib * 3] - Bq.x), x: p[ib * 3], z: p[ib * 3 + 1], w: c.w });
  }
  for (const ro of rooms) {
    const F = LG_FORMS[ro.form] || LG_FORMS.lichtung;
    if (F.init) F.init(C, ro);
    const e = new Float32Array(64);
    for (let i = 0; i < 64; i++) {
      const a = i / 64 * TAU;
      let v = C.spec.flat || (ro.kind === 'end' && C.spec.boss) ? 1 : F.edge(C, ro, a);
      for (const ex of ro.exits) { const half = (ex.w * 0.5 + 1.5) / ro.r; if (Math.abs(angDiff(a, ex.a)) < half) v = Math.min(v, 0.9); }
      e[i] = clamp(v, 0.6, 1.3);
    }
    ro.edgeBins = e;
  }
}
function lgRasterRooms(C) {
  const { W, D, rooms, floor, region } = C;
  const pri = new Float32Array(W * D).fill(-1e9);
  for (const ro of rooms) {
    const R = ro.r * 1.32 + 1;
    const x0 = Math.max(0, Math.floor(ro.x - R)), x1 = Math.min(W - 1, Math.ceil(ro.x + R)), z0 = Math.max(0, Math.floor(ro.z - R)), z1 = Math.min(D - 1, Math.ceil(ro.z + R));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - ro.x, dz = z + 0.5 - ro.z, d = Math.hypot(dx, dz);
      const rr = ro.r * lgEdge(ro, Math.atan2(dz, dx));
      const k = z * W + x;
      if (d < rr && rr - d > pri[k]) { pri[k] = rr - d; region[k] = ro.id; floor[k] = ro.h; }
    }
  }
}
function lgRasterCorr(C) {
  const { W, D, corr, rooms, floor, region, isCorr, cbest, cidx, ct, nseed } = C;
  for (let ci = 0; ci < corr.length; ci++) {
    const c = corr[ci], p = c.pts, n = p.length / 3;
    for (let q = 0; q < n; q++) {
      const sx = p[q * 3], sz = p[q * 3 + 1], s = p[q * 3 + 2];
      const hw = c.w * (0.85 + 0.3 * valueNoise2(s * 0.15, ci * 3.7, nseed + 3)) * 0.5;
      const x0 = Math.max(0, Math.floor(sx - hw)), x1 = Math.min(W - 1, Math.floor(sx + hw)), z0 = Math.max(0, Math.floor(sz - hw)), z1 = Math.min(D - 1, Math.floor(sz + hw));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const k = z * W + x; if (region[k] >= 0 && region[k] < 1000) continue;
        const dd = Math.hypot(x + 0.5 - sx, z + 0.5 - sz);
        if (dd < hw && dd < cbest[k]) { cbest[k] = dd; cidx[k] = ci; ct[k] = s; }
      }
    }
    // Ein-/Austrittsstellen (Bogenlänge), für die Höhenrampe
    const A = rooms[c.a], Bq = rooms[c.b];
    let sa = 0, sb = c.len;
    for (let q = 0; q < n; q++) if (!lgInRoom(A, p[q * 3], p[q * 3 + 1])) { sa = p[q * 3 + 2]; break; }
    for (let q = n - 1; q >= 0; q--) if (!lgInRoom(Bq, p[q * 3], p[q * 3 + 1])) { sb = p[q * 3 + 2]; break; }
    c.sa = sa; c.sb = Math.max(sb, sa + 1);
  }
  for (let k = 0; k < W * D; k++) {
    const ci = cidx[k]; if (ci < 0 || (region[k] >= 0 && region[k] < 1000)) continue;
    const c = corr[ci], A = rooms[c.a], Bq = rooms[c.b];
    const u = clamp((ct[k] - c.sa) / (c.sb - c.sa), 0, 1), e = lerp(u, smooth(u), 0.5);
    floor[k] = Math.round(lerp(A.h, Bq.h, e));
    region[k] = 1000 + ci;
    isCorr[k] = cbest[k] < (c.w > 4.2 ? 1.25 : 0.95) ? 2 : 1;
  }
}
// Freizuhaltende Bahnen: Mitte ↔ Ausgänge (Bauwerke weichen aus, Terrassen bleiben dort eben)
function lgLanes(C) {
  const { W, D, rooms, keep, region } = C;
  const end = rooms.find((x) => x.kind === 'end');
  for (const ro of rooms) {
    const cr = ro.kind === 'end' ? Math.max(3.5, ro.r * (C.spec.boss ? 0.5 : 0.4)) : ro.kind === 'start' ? 4.5 : 3.2;
    const R = ro.r * 1.35 + 2;
    const x0 = Math.max(0, Math.floor(ro.x - R)), x1 = Math.min(W - 1, Math.ceil(ro.x + R)), z0 = Math.max(0, Math.floor(ro.z - R)), z1 = Math.min(D - 1, Math.ceil(ro.z + R));
    // Portalplatz hinter dem Endraum (80_run: 0.55 r in Laufrichtung)
    let pp = null;
    if (ro === end) { const prev = rooms[Math.max(0, ro.id - 1)], pa = Math.atan2(ro.x - prev.x, ro.z - prev.z); pp = [ro.x + Math.sin(pa) * ro.r * 0.55, ro.z + Math.cos(pa) * ro.r * 0.55]; ro.portalSpot = pp; }
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const k = z * W + x; if (region[k] !== ro.id && region[k] < 1000) continue;
      const px = x + 0.5, pz = z + 0.5;
      let lane = Math.hypot(px - ro.x, pz - ro.z) < cr;
      if (!lane && pp && Math.hypot(px - pp[0], pz - pp[1]) < 3) lane = true;
      if (!lane && ro.kind === 'start' && Math.hypot(px - ro.x - 2.5, pz - ro.z) < 2.5) lane = true;
      if (!lane) for (const ex of ro.exits) {
        const ux = ex.x - ro.x, uz = ex.z - ro.z, l = Math.hypot(ux, uz) || 1;
        const tx = ex.x + ux / l * 2, tz = ex.z + uz / l * 2;
        if (segDist(px, pz, ro.x, ro.z, tx, tz)[0] < Math.max(1.7, ex.w * 0.38)) { lane = true; break; }
      }
      if (lane) keep[k] |= 1;
    }
  }
}
// Pfad von den Ausgängen zur Mitte (für naturbelassene Räume)
function lgTrail(C, ro, blk) {
  const { W, D, region, surf, keep, nseed, bio } = C;
  const b = blk || (C.st ? C.st.path : bio.path);
  const R = ro.r * 1.2;
  const x0 = Math.max(0, Math.floor(ro.x - R)), x1 = Math.min(W - 1, Math.ceil(ro.x + R)), z0 = Math.max(0, Math.floor(ro.z - R)), z1 = Math.min(D - 1, Math.ceil(ro.z + R));
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const k = z * W + x; if (region[k] !== ro.id || surf[k]) continue;
    const px = x + 0.5, pz = z + 0.5;
    const wob = 0.8 + 0.9 * valueNoise2(px * 0.35, pz * 0.35, nseed + 41);
    let on = Math.hypot(px - ro.x, pz - ro.z) < 1.6 * wob;
    if (!on) for (const ex of ro.exits) { if (segDist(px, pz, ro.x, ro.z, ex.x, ex.z)[0] < 0.75 * wob) { on = true; break; } }
    if (on) { surf[k] = b; keep[k] |= 1; }
  }
}

// ---------- Klippen / Mauern ----------
function lgCliffs(C) {
  const { W, D, N, floor, voidM, wallH, fixH, st, nseed, region } = C;
  // Chamfer-Abstand (1 / 1.41) zur nächsten Bodenzelle + deren Index
  const dist = new Float32Array(N).fill(1e9), near = new Int32Array(N).fill(-1);
  for (let k = 0; k < N; k++) if (floor[k] >= 0) { dist[k] = 0; near[k] = k; }
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const k = z * W + x; let dk = dist[k]; if (dk === 0) continue; let nk = near[k], j, v;
    if (x > 0) { j = k - 1; v = dist[j] + 1; if (v < dk) { dk = v; nk = near[j]; } }
    if (z > 0) {
      j = k - W; v = dist[j] + 1; if (v < dk) { dk = v; nk = near[j]; }
      if (x > 0) { j = k - W - 1; v = dist[j] + 1.414; if (v < dk) { dk = v; nk = near[j]; } }
      if (x < W - 1) { j = k - W + 1; v = dist[j] + 1.414; if (v < dk) { dk = v; nk = near[j]; } }
    }
    dist[k] = dk; near[k] = nk;
  }
  for (let z = D - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
    const k = z * W + x; let dk = dist[k]; if (dk === 0) continue; let nk = near[k], j, v;
    if (x < W - 1) { j = k + 1; v = dist[j] + 1; if (v < dk) { dk = v; nk = near[j]; } }
    if (z < D - 1) {
      j = k + W; v = dist[j] + 1; if (v < dk) { dk = v; nk = near[j]; }
      if (x < W - 1) { j = k + W + 1; v = dist[j] + 1.414; if (v < dk) { dk = v; nk = near[j]; } }
      if (x > 0) { j = k + W - 1; v = dist[j] + 1.414; if (v < dk) { dk = v; nk = near[j]; } }
    }
    dist[k] = dk; near[k] = nk;
  }
  C.wdist = dist; C.wnear = near;
  // Höchster Boden im Umkreis 2 (damit keine Mauer niedriger ist als ein benachbarter Boden → keine Abkürzungen über Mauern)
  const tmp = new Int16Array(N), fmax = new Int16Array(N);
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { let m = -1; for (let d = -2; d <= 2; d++) { const xx = x + d; if (xx >= 0 && xx < W) m = Math.max(m, floor[z * W + xx]); } tmp[z * W + x] = m; }
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { let m = -1; for (let d = -2; d <= 2; d++) { const zz = z + d; if (zz >= 0 && zz < D) m = Math.max(m, tmp[zz * W + x]); } fmax[z * W + x] = m; }
  const tiers = st ? st.cliff : [[1.6, 2], [3.4, 4], [5.6, 6], [99, 8]];
  const far = st ? st.cliffFar : 0.25;
  const island = st && st.island;
  const seats = [[1.6, 2], [2.6, 3], [3.6, 4], [4.6, 5], [6, 7], [99, 8]];
  const last0 = tiers.length > 1 ? tiers[tiers.length - 2][0] : 6;
  for (let k = 0; k < N; k++) {
    if (floor[k] >= 0 || voidM[k]) continue;
    const x = k % W, z = (k / W) | 0, d = dist[k];
    const nk = near[k];
    const hn = nk >= 0 ? floor[nk] : 8;
    const base = Math.max(hn, fmax[k]);
    if (fixH[k] >= 0) { wallH[k] = Math.min(C.H - 2, Math.max(fixH[k], base + 2)); continue; }
    const n1 = fbm2(x * 0.05, z * 0.05, nseed + 21, 2), n2 = valueNoise2(x * 0.08, z * 0.08, nseed + 33);
    if (island && d > (st.islandRim || 2.6) + (n1 - 0.5) * 1.2) { voidM[k] = 1; continue; }
    const rid = nk >= 0 ? region[nk] : -1, ro = rid >= 0 && rid < 1000 ? C.rooms[rid] : null;
    const tt = ro && ro.form === 'arena' && !st.cave ? seats : tiers;
    let add = 0, last = tt[tt.length - 1], ti = 0;
    for (; ti < tt.length; ti++) { const t = tt[ti]; if (d <= t[0] + (ti ? (n1 - 0.5) * 2.4 : 0)) { add = t[1]; break; } }
    if (!add) add = last[1] + Math.min(Math.floor(Math.max(0, d - last0 + (n1 - 0.5) * 4) / 5) * Math.round(far * 12), 6);
    if (ti > 1 || (st && st.cave && ti > 0)) add += Math.round((n2 - 0.5) * (st && st.cave ? 5 : 2.6));
    if (d < 2.5) add = Math.max(add, 2);
    wallH[k] = Math.min(C.H - 2, Math.round(base + Math.max(2, add)));
  }
}
// Gesteinsblock einer Klippe in Höhe y (Schichten, Flecken)
function lgRock(C, x, y, z, so) {
  const st = C.st, bio = C.bio;
  if (!st) return bio.wall;
  if (st.strata) { const o = so ?? Math.floor(valueNoise2(x * 0.08, z * 0.08, C.nseed + 5) * 3); return st.strata[((y + o) >> 1) % st.strata.length]; }
  const h = hash3(x >> 1, y >> 1, z >> 1, C.nseed + 77);
  return h < st.rockMix[0] ? st.rock2 : h < st.rockMix[1] ? st.rock3 : st.rock;
}
function lgWriteColumns(C) {
  const { W, D, H, N, floor, wallH, voidM, surf, liq, faceB, faceY, isCorr, keep, wallB, bio, st, nseed, wd } = C;
  const under = bio.under, deep = bio.deep, wallTop = st ? st.wallTop : bio.wallTop;
  const dirtCap = st ? st.dirtCap : 2;
  // Inselmodus: Unterseite verjüngt sich (schwebende Inseln)
  let bottom = null;
  if (st && st.island) {
    const vd = new Float32Array(N).fill(1e9);
    for (let k = 0; k < N; k++) if (voidM[k]) vd[k] = 0;
    for (let pass = 0; pass < 2; pass++) for (let q = 0; q < N; q++) {
      const k = pass ? N - 1 - q : q, x = k % W, z = (k / W) | 0; if (!vd[k]) continue;
      const s = pass ? 1 : -1;
      const nx = x + s, nz = z + s;
      if (nx >= 0 && nx < W) vd[k] = Math.min(vd[k], vd[z * W + nx] + 1);
      if (nz >= 0 && nz < D) vd[k] = Math.min(vd[k], vd[nz * W + x] + 1);
    }
    bottom = new Int16Array(N);
    for (let k = 0; k < N; k++) { const x = k % W, z = (k / W) | 0; const top = floor[k] >= 0 ? floor[k] : wallH[k]; bottom[k] = Math.max(0, Math.round(top - 3 - vd[k] * 1.7 - valueNoise2(x * 0.3, z * 0.3, nseed + 8) * 4)); }
  }
  const set = (x, y, z, b) => { wd[(y * D + z) * W + x] = b; };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const k = z * W + x;
    if (voidM[k]) continue;
    const y0 = Math.max(bottom ? bottom[k] : 0, C.colBot[k]);
    if (floor[k] >= 0) {
      const fh = floor[k];
      const L = liq[k];
      const solidTop = L ? fh : fh; // Boden-Oberkante; Flüssigkeit sitzt AUF dem Boden (y = fh)
      for (let y = y0; y < solidTop - 1; y++) set(x, y, z, faceB[k] && y >= faceY[k] ? faceB[k] : y < solidTop - 4 ? deep : under);
      let top = surf[k];
      if (!top) {
        const n1 = fbm2(x * 0.09, z * 0.09, nseed + 21, 3);
        if (isCorr[k] === 2 || (isCorr[k] && n1 > 0.55)) top = st ? st.path : bio.path;
        else if (n1 > 0.62) top = st ? st.ground2 : bio.ground2;
        else top = st ? st.ground : bio.ground;
      }
      if (solidTop - 1 >= y0) set(x, solidTop - 1, z, top);
      if (L && fh < H) set(x, fh, z, L);
    } else {
      const wh = wallH[k];
      const wb = wallB[k];
      const so = st && st.strata ? Math.floor(valueNoise2(x * 0.08, z * 0.08, nseed + 5) * 3) : 0;
      for (let y = y0; y < wh; y++) {
        let b;
        if (y === wh - 1) b = wb ? (st && st.wallCapB ? st.wallCapB : wb) : wallTop;
        else if (wb) b = wb;
        else if (y >= wh - 1 - dirtCap && !(st && st.cave)) b = under;
        else b = lgRock(C, x, y, z, so);
        set(x, y, z, b);
      }
    }
  }
}

// ---------- Bauwerke mit Protokoll ----------
function lgPut(C, x, y, z, b) {
  if (x < 0 || z < 0 || x >= C.W || z >= C.D || y < 0 || y >= C.H) return;
  const i = (y * C.D + z) * C.W + x;
  if (C.rec) C.rec.push(i, C.wd[i]);
  C.wd[i] = b;
}
function lgGet(C, x, y, z) { if (x < 0 || z < 0 || x >= C.W || z >= C.D || y < 0) return B.STONE; if (y >= C.H) return 0; return C.wd[(y * C.D + z) * C.W + x]; }
function lgStruct(C, tag, fn, onFloor = true) {
  const rec = []; C.rec = rec;
  const nL = C.lights.length, nF = C.fires.length, nA = C.anchors.length;
  try { fn(C); } catch (e) { console.error('Levelgen-Bauwerk ' + tag + ': ' + (e && e.message)); }
  C.rec = null;
  if (rec.length) C.structs.push({ tag, rec, onFloor, lights: [nL, C.lights.length], fires: [nF, C.fires.length], anchors: [nA, C.anchors.length] });
}
function lgUndo(C, s) {
  for (let i = s.rec.length - 2; i >= 0; i -= 2) C.wd[s.rec[i]] = s.rec[i + 1];
  for (const [arr, rg] of [[C.lights, s.lights], [C.fires, s.fires], [C.anchors, s.anchors]]) for (let i = rg[0]; i < rg[1]; i++) arr[i] = null;
  s.undone = true;
}

// ---------- Begehbarkeit, Erreichbarkeit ----------
function lgWalk(C) {
  const { W, N, floor, wallH, world } = C;
  const walk = C.walk || (C.walk = new Uint8Array(N)), hmap = C.hmap || (C.hmap = new Int16Array(N));
  for (let k = 0; k < N; k++) {
    const x = k % W, z = (k / W) | 0;
    if (floor[k] < 0) { hmap[k] = C.voidM[k] ? 0 : wallH[k]; walk[k] = 0; continue; }
    hmap[k] = floor[k];
    const clear = world.clearAt(x + 0.5, z + 0.5, floor[k], 1.8);
    const lq = world.get(x, floor[k], z), lq2 = world.get(x, floor[k] - 1, z);
    walk[k] = clear ? (lq === B.LAVA || lq2 === B.LAVA ? 2 : 1) : 0;
  }
}
function lgReach(C) {
  const { W, D, N, walk, hmap, rooms } = C;
  const seen = new Uint8Array(N), q = new Int32Array(N);
  let qh = 0, qt = 0;
  const st = rooms[0], s0 = Math.floor(st.z) * W + Math.floor(st.x);
  if (walk[s0] === 1) { seen[s0] = 1; q[qt++] = s0; }
  while (qh < qt) {
    const i = q[qh++], x = i % W, z = (i / W) | 0, h = hmap[i];
    if (x > 0) { const j = i - 1; if (!seen[j] && walk[j] === 1 && Math.abs(hmap[j] - h) <= 1) { seen[j] = 1; q[qt++] = j; } }
    if (x < W - 1) { const j = i + 1; if (!seen[j] && walk[j] === 1 && Math.abs(hmap[j] - h) <= 1) { seen[j] = 1; q[qt++] = j; } }
    if (z > 0) { const j = i - W; if (!seen[j] && walk[j] === 1 && Math.abs(hmap[j] - h) <= 1) { seen[j] = 1; q[qt++] = j; } }
    if (z < D - 1) { const j = i + W; if (!seen[j] && walk[j] === 1 && Math.abs(hmap[j] - h) <= 1) { seen[j] = 1; q[qt++] = j; } }
  }
  const miss = [];
  for (const ro of rooms) {
    let ok = false;
    for (let dz = -4; dz <= 4 && !ok; dz++) for (let dx = -4; dx <= 4; dx++) { if (dx * dx + dz * dz > 16) continue; const k = (Math.floor(ro.z) + dz) * W + Math.floor(ro.x) + dx; if (k >= 0 && k < N && seen[k]) { ok = true; break; } }
    if (!ok) miss.push(ro);
  }
  return { seen, miss };
}
// Notreparatur: Gang entlang der Kurve begehbar machen (Stufen <= 1, Raum darüber frei)
function lgCarve(C, c) {
  const { W, D, H, floor, wd, rooms } = C;
  const p = c.pts, n = p.length / 3, A = rooms[c.a], Bq = rooms[c.b];
  let prevH = A.h;
  for (let q = 0; q < n; q++) {
    const sx = p[q * 3], sz = p[q * 3 + 1], s = p[q * 3 + 2];
    const u = clamp((s - c.sa) / (c.sb - c.sa), 0, 1);
    let h = Math.round(lerp(A.h, Bq.h, u)); h = clamp(h, prevH - 1, prevH + 1); prevH = h;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = Math.floor(sx) + dx, z = Math.floor(sz) + dz; if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1) continue;
      const k = z * W + x;
      if (lgInRoom(A, x + 0.5, z + 0.5) || lgInRoom(Bq, x + 0.5, z + 0.5)) {
        // im Raum: nur Hindernisse entfernen
        if (floor[k] >= 0) for (let y = floor[k]; y < Math.min(H, floor[k] + 3); y++) { const i = (y * D + z) * W + x; if (wd[i] && BLOCK_DEF[wd[i]].solid) wd[i] = 0; }
        continue;
      }
      for (let y = 0; y < h; y++) { const i = (y * D + z) * W + x; if (!wd[i] || !BLOCK_DEF[wd[i]].solid) wd[i] = y === h - 1 ? (C.st ? C.st.path : C.bio.path) : C.bio.under; }
      { const i = ((h - 1) * D + z) * W + x; wd[i] = C.st ? C.st.path : C.bio.path; }
      for (let y = h; y < H; y++) wd[(y * D + z) * W + x] = 0;
      floor[k] = h; C.voidM[k] = 0; C.liq[k] = 0;
      if (C.region[k] < 0 || C.region[k] === -2) C.region[k] = 1000 + C.corr.indexOf(c);
      if (!C.isCorr[k]) C.isCorr[k] = 1;
    }
  }
}
function lgFinish(C) {
  lgWalk(C);
  let res = lgReach(C);
  if (C.spec.debug) C.dbgMiss = res.miss.map((x) => x.id + ':' + x.form);
  if (res.miss.length) {
    // 1) Bauwerke auf begehbarem Boden zurücknehmen (jüngste zuerst), bis alles erreichbar ist
    for (let i = C.structs.length - 1; i >= 0 && res.miss.length; i--) {
      const s = C.structs[i]; if (!s.onFloor || s.undone) continue;
      lgUndo(C, s); lgWalk(C); res = lgReach(C);
    }
    // 2) Notfalls Gänge freischneiden
    for (let guard = 0; guard < 4 && res.miss.length; guard++) {
      for (const ro of res.miss) for (const c of ro.links) lgCarve(C, c);
      lgWalk(C); res = lgReach(C);
    }
    if (res.miss.length) console.warn('Levelgen: unerreichbare Räume ' + res.miss.map((x) => x.id).join(','));
  }
  C.lights = C.lights.filter(Boolean); C.fires = C.fires.filter(Boolean); C.anchors = C.anchors.filter(Boolean);
  // Gestrandete Inseln (unerreichbare begehbare Zellen) als 'blockiert' markieren – Gegner/Truhen landen nie dort
  for (let k = 0; k < C.N; k++) if (C.walk[k] === 1 && !res.seen[k]) C.walk[k] = 0;
}

// Freien Punkt nahe (x,z) in einem Raum finden
function findSpot(L, x, z, rad, r, minDist = 0, avoid = []) {
  for (let i = 0; i < 60; i++) {
    const a = r.range(0, TAU), d = minDist + r.range(0, rad);
    const px = Math.floor(x + Math.cos(a) * d), pz = Math.floor(z + Math.sin(a) * d);
    if (px < 1 || pz < 1 || px >= L.W - 1 || pz >= L.D - 1) continue;
    const k = pz * L.W + px;
    if (L.walk[k] !== 1) continue;
    let ok = true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (pz + dz) * L.W + px + dx; if (L.walk[j] !== 1 || Math.abs(L.floor[j] - L.floor[k]) > 1) ok = false; }
    if (!ok) continue;
    if (L.surfMask && (L.surfMask[k] & 12)) continue; // nicht auf Brücken/in Flüssigkeit
    if (avoid.some((p) => Math.hypot(p[0] - px, p[1] - pz) < 2.5)) continue;
    return [px + 0.5, L.floor[k], pz + 0.5];
  }
  // Rückfall: nächste begehbare Zelle spiralförmig suchen
  const cx = Math.floor(x), cz = Math.floor(z);
  for (let rr = 0; rr < 12; rr++) for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== rr) continue;
    const px = cx + dx, pz = cz + dz; if (px < 1 || pz < 1 || px >= L.W - 1 || pz >= L.D - 1) continue;
    const k = pz * L.W + px; if (L.walk[k] === 1) return [px + 0.5, L.floor[k], pz + 0.5];
  }
  const k = cz * L.W + cx;
  return [cx + 0.5, L.floor[k] >= 0 ? L.floor[k] : L.hmap[k], cz + 0.5];
}

// Flussfeld (BFS) vom Ziel aus über begehbare Zellen; Höhensprünge > 1 sind nicht erlaubt.
class FlowField {
  constructor(L) { this.L = L; this.dist = new Float32Array(L.W * L.D); this.tx = -1; this.tz = -1; this.q = new Int32Array(L.W * L.D); }
  compute(tx, tz, maxD = 40) {
    const L = this.L, W = L.W, D = L.D, dist = this.dist, q = this.q;
    dist.fill(1e9);
    const sx = clamp(Math.floor(tx), 0, W - 1), sz = clamp(Math.floor(tz), 0, D - 1);
    this.tx = tx; this.tz = tz;
    let qh = 0, qt = 0;
    dist[sz * W + sx] = 0; q[qt++] = sz * W + sx;
    while (qh < qt) {
      const i = q[qh++], d = dist[i];
      if (d > maxD) continue;
      const x = i % W, z = (i / W) | 0, h = L.hmap[i];
      for (let k = 0; k < 8; k++) {
        const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dz = [0, 0, 1, -1, 1, -1, 1, -1][k];
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
        const j = nz * W + nx;
        if (L.walk[j] !== 1 || Math.abs(L.hmap[j] - h) > 1) continue;
        if (k >= 4 && (L.walk[z * W + nx] !== 1 || L.walk[nz * W + x] !== 1)) continue;
        const nd = d + (k >= 4 ? 1.414 : 1);
        if (nd < dist[j]) { dist[j] = nd; q[qt++] = j; }
      }
    }
  }
  // Richtung bergab im Feld
  dir(x, z) {
    const L = this.L, W = L.W, ix = Math.floor(x), iz = Math.floor(z);
    if (ix < 0 || iz < 0 || ix >= W || iz >= L.D) return null;
    const i = iz * W + ix; let best = this.dist[i], bx = 0, bz = 0;
    if (best >= 1e9) return null;
    for (let k = 0; k < 8; k++) {
      const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dz = [0, 0, 1, -1, 1, -1, 1, -1][k];
      const nx = ix + dx, nz = iz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= L.D) continue;
      const d = this.dist[nz * W + nx];
      if (d < best) { best = d; bx = dx; bz = dz; }
    }
    if (!bx && !bz) return null;
    const l = Math.hypot(bx, bz); return [bx / l, bz / l];
  }
  at(x, z) { const W = this.L.W, ix = Math.floor(x), iz = Math.floor(z); if (ix < 0 || iz < 0 || ix >= W || iz >= this.L.D) return 1e9; return this.dist[iz * W + ix]; }
}
