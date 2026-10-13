// Levelgenerator: Räume + Korridore -> Höhenfeld -> Blöcke, Deko, Schlüsselorte. Deterministisch aus dem Seed.

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1);
  const qx = ax + dx * t, qz = az + dz * t;
  return [Math.hypot(px - qx, pz - qz), t];
}

// spec: {seed, biome, rooms, sideRooms, type, arena, boss, flat, size}
function generateLevel(spec) {
  const r = RNG(spec.seed);
  const bio = BIOMES[spec.biome];
  const nMain = spec.rooms || 7;
  // --- Räume im freien Raum platzieren ---
  const rooms = [];
  let ang = r.range(0, TAU), x = 0, z = 0;
  for (let i = 0; i < nMain; i++) {
    let rad = i === 0 ? 7 : r.range(6.5, 10.5);
    if (i === nMain - 1 && (spec.boss || spec.bigEnd)) rad = spec.boss ? 15 : 12;
    if (spec.arena && i === nMain - 1) rad = Math.max(rad, 12);
    let placed = false;
    for (let tries = 0; tries < 40 && i > 0; tries++) {
      const a = ang + r.range(-1.0, 1.0) * (tries < 20 ? 1 : 2);
      const prev = rooms[i - 1];
      const d = prev.r + rad + r.range(7, 13);
      const nx = prev.x + Math.cos(a) * d, nz = prev.z + Math.sin(a) * d;
      if (rooms.every((o) => Math.hypot(o.x - nx, o.z - nz) > o.r + rad + 5)) { x = nx; z = nz; ang = a; placed = true; break; }
    }
    if (i > 0 && !placed) { const prev = rooms[i - 1]; const d = prev.r + rad + 12; x = prev.x + Math.cos(ang) * d; z = prev.z + Math.sin(ang) * d; }
    rooms.push({ id: i, x, z, r: rad, main: true, h: 0, kind: i === 0 ? 'start' : i === nMain - 1 ? 'end' : 'room', links: [] });
  }
  // Nebenräume
  const nSide = spec.sideRooms ?? r.int(1, 3);
  for (let s = 0; s < nSide; s++) {
    for (let tries = 0; tries < 30; tries++) {
      const base = rooms[r.int(1, Math.max(1, nMain - 2))];
      const a = r.range(0, TAU), rad = r.range(4.5, 6.5), d = base.r + rad + r.range(6, 10);
      const nx = base.x + Math.cos(a) * d, nz = base.z + Math.sin(a) * d;
      if (rooms.every((o) => Math.hypot(o.x - nx, o.z - nz) > o.r + rad + 4)) {
        const ro = { id: rooms.length, x: nx, z: nz, r: rad, main: false, h: 0, kind: 'side', parent: base.id, links: [] };
        rooms.push(ro); break;
      }
    }
  }
  // Korridore
  const corr = [];
  for (let i = 1; i < nMain; i++) corr.push({ a: i - 1, b: i, w: (bio.cave ? r.range(3, 4.5) : r.range(3.5, 5.5)) });
  for (const ro of rooms) if (!ro.main) corr.push({ a: ro.parent, b: ro.id, w: r.range(2.6, 3.4), side: true });
  // Weltgröße
  let minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9;
  for (const ro of rooms) { minX = Math.min(minX, ro.x - ro.r); minZ = Math.min(minZ, ro.z - ro.r); maxX = Math.max(maxX, ro.x + ro.r); maxZ = Math.max(maxZ, ro.z + ro.r); }
  const M = 12;
  const W = Math.min(220, Math.ceil(maxX - minX + M * 2)), D = Math.min(220, Math.ceil(maxZ - minZ + M * 2)), H = 40;
  for (const ro of rooms) { ro.x = ro.x - minX + M; ro.z = ro.z - minZ + M; }
  // Höhen
  let h = 6;
  for (const ro of rooms) {
    if (ro.main) { if (ro.id > 0) h = clamp(h + r.int(-2, 3), 4, 15); ro.h = h; }
  }
  for (const ro of rooms) if (!ro.main) ro.h = clamp(rooms[ro.parent].h + r.int(-1, 2), 4, 16);
  for (const c of corr) { const A = rooms[c.a], Bq = rooms[c.b]; c.ax = A.x; c.az = A.z; c.bx = Bq.x; c.bz = Bq.z; c.L = Math.hypot(Bq.x - A.x, Bq.z - A.z); A.links.push(c); Bq.links.push(c); }

  const world = new VoxelWorld(W, H, D, bio.pal);
  world.seed = spec.seed;
  const N = W * D;
  const floor = new Int16Array(N).fill(-1); // begehbare Bodenhöhe (Oberkante)
  const region = new Int16Array(N).fill(-1);
  const isCorr = new Uint8Array(N);
  const nseed = spec.seed % 9973;
  for (let zz = 0; zz < D; zz++) for (let xx = 0; xx < W; xx++) {
    const px = xx + 0.5, pz = zz + 0.5;
    let best = -1, bestPri = -1e9, bh = 0;
    for (const ro of rooms) {
      const dx = px - ro.x, dz = pz - ro.z, d = Math.hypot(dx, dz);
      if (d > ro.r * 1.3 + 2) continue;
      const a = Math.atan2(dz, dx);
      const wob = spec.flat || ro.kind === 'end' && spec.boss ? 1 : 0.82 + 0.36 * valueNoise2(Math.cos(a) * 2 + ro.id * 7, Math.sin(a) * 2, nseed);
      const rr = ro.r * wob;
      if (d < rr && rr - d > bestPri) { bestPri = rr - d; best = ro.id; bh = ro.h; }
    }
    if (best >= 0) { floor[zz * W + xx] = bh; region[zz * W + xx] = best; continue; }
    let bc = null, bcd = 1e9, bt = 0;
    for (const c of corr) {
      const [ds, t] = segDist(px, pz, c.ax, c.az, c.bx, c.bz);
      const w = c.w * (0.85 + 0.3 * valueNoise2(px * 0.15, pz * 0.15, nseed + 3));
      if (ds < w / 2 && ds < bcd) { bcd = ds; bc = c; bt = t; }
    }
    if (bc) {
      const A = rooms[bc.a], Bq = rooms[bc.b];
      const s0 = A.r / bc.L, s1 = 1 - Bq.r / bc.L;
      const u = clamp((bt - s0) / Math.max(0.05, s1 - s0), 0, 1);
      floor[zz * W + xx] = Math.round(lerp(A.h, Bq.h, smooth(u)));
      region[zz * W + xx] = 1000 + corr.indexOf(bc);
      isCorr[zz * W + xx] = bcd < 1.0 ? 2 : 1;
    }
  }
  // Bodenrauschen in Räumen (nicht in Boss-/Arenaräumen)
  if (!bio.cave && !spec.flat) for (let i = 0; i < N; i++) {
    if (floor[i] < 0 || isCorr[i] || region[i] < 0) continue;
    const ro = rooms[region[i]];
    if (!ro || ro.kind === 'end' || ro.kind === 'start') continue;
    const xx = i % W, zz = (i / W) | 0;
    const d = Math.hypot(xx + 0.5 - ro.x, zz + 0.5 - ro.z) / ro.r;
    if (d > 0.45) { const n = fbm2(xx * 0.12, zz * 0.12, nseed + 9, 3); if (n > 0.62) floor[i] += 1; }
  }
  // Abstand/Nachbarhöhe für Wände (Mehrquellen-BFS)
  const near = new Int16Array(N).fill(-1), dist = new Float32Array(N).fill(1e9);
  const q = new Int32Array(N); let qh = 0, qt = 0;
  for (let i = 0; i < N; i++) if (floor[i] >= 0) { near[i] = floor[i]; dist[i] = 0; q[qt++] = i; }
  while (qh < qt) {
    const i = q[qh++], xx = i % W, zz = (i / W) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = xx + dx, nz = zz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
      const j = nz * W + nx; if (dist[j] <= dist[i] + 1) continue;
      dist[j] = dist[i] + 1; near[j] = near[i]; q[qt++] = j;
    }
  }
  // Blöcke setzen
  const wallH = new Int16Array(N);
  for (let zz = 0; zz < D; zz++) for (let xx = 0; xx < W; xx++) {
    const i = zz * W + xx;
    const n1 = fbm2(xx * 0.09, zz * 0.09, nseed + 21, 3);
    if (floor[i] >= 0) {
      const fh = floor[i];
      for (let y = 0; y < fh; y++) world.set(xx, y, zz, y < fh - 3 ? bio.deep : bio.under);
      let top = bio.ground;
      if (isCorr[i] === 2 || (isCorr[i] && n1 > 0.55)) top = bio.path;
      else if (n1 > 0.62) top = bio.ground2;
      world.set(xx, fh - 1, zz, top);
    } else {
      const d = dist[i], base = near[i] < 0 ? 8 : near[i];
      const add = bio.cave ? 9 + n1 * 8 + Math.min(d, 4) : 2 + n1 * 5 + Math.min(d * 0.7, 5);
      const wh = Math.min(H - 2, Math.round(base + add));
      wallH[i] = wh;
      for (let y = 0; y < wh; y++) world.set(xx, y, zz, y === wh - 1 ? bio.wallTop : (y > wh - 3 && !bio.cave ? bio.under : bio.wall));
    }
  }
  // Teiche / Lava
  const pools = [];
  for (const ro of rooms) {
    if (ro.kind === 'start' || (ro.kind === 'end' && (spec.boss || spec.arena))) continue;
    const chance = bio.liquid === B.LAVA ? 0.45 : spec.biome === 'moorgrund' ? 0.9 : 0.35;
    if (!r.chance(chance)) continue;
    const a = r.range(0, TAU), off = ro.r * r.range(0.25, 0.5), pr = r.range(1.8, Math.min(4, ro.r * 0.45));
    const px = ro.x + Math.cos(a) * off, pz = ro.z + Math.sin(a) * off;
    pools.push({ x: px, z: pz, r: pr, lava: bio.liquid === B.LAVA });
    for (let zz = Math.floor(pz - pr - 1); zz <= pz + pr + 1; zz++) for (let xx = Math.floor(px - pr - 1); xx <= px + pr + 1; xx++) {
      if (xx < 1 || zz < 1 || xx >= W - 1 || zz >= D - 1) continue;
      const i = zz * W + xx;
      if (floor[i] < 0 || isCorr[i] === 2) continue;
      if (Math.hypot(xx + 0.5 - px, zz + 0.5 - pz) > pr * (0.8 + 0.4 * valueNoise2(xx * 0.5, zz * 0.5, nseed))) continue;
      const fh = floor[i];
      if (bio.liquid === B.ICE) { world.set(xx, fh - 1, zz, B.ICE); continue; }
      world.set(xx, fh - 1, zz, bio.liquid); world.set(xx, fh - 2, zz, bio.under);
      floor[i] = fh - 1; // Fläche liegt tiefer (watbar)
      isCorr[i] = 0; region[i] = -2;
    }
  }
  // Deko
  const lights = [], fires = [], props = [];
  const reserved = new Uint8Array(N);
  const reserve = (cx, cz, rad) => { for (let zz = Math.floor(cz - rad); zz <= cz + rad; zz++) for (let xx = Math.floor(cx - rad); xx <= cx + rad; xx++) if (xx >= 0 && zz >= 0 && xx < W && zz < D) reserved[zz * W + xx] = 1; };
  for (const ro of rooms) reserve(ro.x, ro.z, ro.kind === 'end' ? ro.r * 0.7 : 2.5);
  const decoDensity = spec.decoDensity ?? 0.05;
  for (let zz = 1; zz < D - 1; zz++) for (let xx = 1; xx < W - 1; xx++) {
    const i = zz * W + xx;
    if (floor[i] >= 0) {
      if (isCorr[i] || reserved[i] || region[i] < 0) continue;
      const ro = rooms[region[i]];
      const dc = Math.hypot(xx + 0.5 - ro.x, zz + 0.5 - ro.z) / ro.r;
      if (dc < 0.35) continue;
      const roll = r();
      if (roll < decoDensity * (0.5 + dc)) {
        const kind = r.pick(bio.deco);
        const fn = DECO[kind];
        if (!fn) continue;
        const res = fn(world, xx, floor[i], zz, r, bio);
        if (res && res.light) lights.push(res.light);
        if (res && res.fire) fires.push(res.fire);
        if (res && res.prop) props.push({ k: res.prop, x: xx + r.range(0.2, 0.8), y: floor[i], z: zz + r.range(0.2, 0.8), s: r.range(0.7, 1.3), c: r.int(0, 3) });
        else reserve(xx, zz, 1);
      } else if (roll < decoDensity * 3 && (bio.deco.includes('tallgrass') || bio.deco.includes('flowers') || bio.deco.includes('reed'))) {
        props.push({ k: r.pick(['grass', 'grass', 'flower', bio.deco.includes('reed') ? 'reed' : 'grass']), x: xx + r.range(0.1, 0.9), y: floor[i], z: zz + r.range(0.1, 0.9), s: r.range(0.6, 1.2), c: r.int(0, 3) });
      }
    } else if (!bio.cave && bio.trees > 0 && dist[i] > 1 && dist[i] < 9 && r() < bio.trees * 2.2) {
      const kind = r.pick(bio.deco.filter((k) => /tree|pine|willow|cactus/.test(k)).concat(['rock']));
      const fn = DECO[kind]; if (fn) fn(world, xx, wallH[i], zz, r, bio);
    } else if (bio.cave && dist[i] > 1 && dist[i] < 4 && r() < 0.025) {
      const res = DECO.crystal(world, xx, wallH[i], zz, r, bio); if (res && res.light) lights.push(res.light);
    }
  }
  // Höhlen-/Zitadellenlichter entlang des Weges
  if (bio.lights >= 2) for (const ro of rooms) {
    const n = Math.max(2, Math.round(ro.r / 3));
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU + r.range(0, 0.5), px = Math.floor(ro.x + Math.cos(a) * ro.r * 0.85), pz = Math.floor(ro.z + Math.sin(a) * ro.r * 0.85);
      if (px < 1 || pz < 1 || px >= W - 1 || pz >= D - 1) continue;
      const i = pz * W + px; if (floor[i] < 0 || reserved[i]) continue;
      const res = (spec.biome === 'kristallhoehlen' ? DECO.crystal : DECO.brazier)(world, px, floor[i], pz, r, bio);
      if (res && res.light) lights.push(res.light); if (res && res.fire) fires.push(res.fire);
    }
  }
  // Begehbarkeit
  const walk = new Uint8Array(N), hmap = new Int16Array(N);
  for (let i = 0; i < N; i++) {
    const xx = i % W, zz = (i / W) | 0;
    if (floor[i] < 0) { hmap[i] = wallH[i]; continue; }
    hmap[i] = floor[i];
    const clear = world.clearAt(xx + 0.5, zz + 0.5, floor[i], 1.8);
    const lq = world.get(xx, floor[i] - 1, zz);
    walk[i] = clear ? (lq === B.LAVA ? 2 : 1) : 0;
  }
  return { spec, bio, world, W, D, H, rooms, corr, floor, region, isCorr, walk, hmap, lights, fires, props, pools, rng: r };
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
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (L.walk[(pz + dz) * L.W + px + dx] !== 1) ok = false;
    if (!ok) continue;
    if (avoid.some((p) => Math.hypot(p[0] - px, p[1] - pz) < 2.5)) continue;
    return [px + 0.5, L.floor[k], pz + 0.5];
  }
  const k = Math.floor(z) * L.W + Math.floor(x);
  return [Math.floor(x) + 0.5, L.floor[k] >= 0 ? L.floor[k] : L.hmap[k], Math.floor(z) + 0.5];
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
