// Blockwelt: Blocktypen, Speicher, Mesher (mit Umgebungsverdeckung), Kollision, Strahlverfolgung.

const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, SAND: 5, SANDSTONE: 6, SNOW: 7, ICE: 8, WOOD: 9, LEAVES: 10,
  PLANKS: 11, BRICK: 12, MOSS: 13, MUD: 14, CRYSTAL: 15, LAVA: 16, WATER: 17, DARK: 18, LANTERN: 19, PATH: 20,
  BARRIER: 21, GOLD: 22, PRISMGRASS: 23, PRISMSTONE: 24, ROOF: 25, CLOTH: 26, BONE: 27, ASH: 28, REDROCK: 29,
  DARKGRASS: 30, SWAMPGRASS: 31, FLOWERS: 32, LEAVES2: 33, CLOTH2: 34, METAL: 35, RUNE: 36, PINKLEAVES: 37, GLOWMOSS: 38,
};
// Basis-Palette (Biome überschreiben einzelne Farben)
const BLOCK_DEF = [];
function defBlock(id, o) { BLOCK_DEF[id] = Object.assign({ top: null, side: '#888888', bottom: null, v: 0.08, em: 0, solid: true, liquid: false, opaque: true }, o); }
defBlock(B.AIR, { solid: false, opaque: false });
defBlock(B.GRASS, { top: '#6fb83f', side: '#7a5a3a', v: 0.10 });
defBlock(B.DIRT, { side: '#7a5a3a' });
defBlock(B.STONE, { side: '#8a8d92', v: 0.07 });
defBlock(B.COBBLE, { side: '#77797d', v: 0.16 });
defBlock(B.SAND, { side: '#e3cf8f', v: 0.05 });
defBlock(B.SANDSTONE, { top: '#e7cf95', side: '#d6b878', v: 0.06 });
defBlock(B.SNOW, { top: '#f4f8ff', side: '#c8d2e0', v: 0.03 });
defBlock(B.ICE, { side: '#9fd4f0', v: 0.05, em: 0.05 });
defBlock(B.WOOD, { top: '#a07a4a', side: '#6b4a2b', v: 0.08 });
defBlock(B.LEAVES, { side: '#4f9a37', v: 0.14 });
defBlock(B.PLANKS, { side: '#b48a55', v: 0.07 });
defBlock(B.BRICK, { side: '#8e8f96', v: 0.08 });
defBlock(B.MOSS, { top: '#5f8f45', side: '#6d7a64', v: 0.14 });
defBlock(B.MUD, { side: '#5a4a38', v: 0.07 });
defBlock(B.CRYSTAL, { side: '#7fd7ff', v: 0.08, em: 0.9 });
defBlock(B.LAVA, { side: '#ff7a1a', v: 0.12, em: 1.2, solid: false, liquid: true, opaque: false });
defBlock(B.WATER, { side: '#3a8fd0', v: 0.03, solid: false, liquid: true, opaque: false });
defBlock(B.DARK, { side: '#2f2a3a', v: 0.08 });
defBlock(B.LANTERN, { side: '#ffd27a', v: 0.03, em: 1.3 });
defBlock(B.PATH, { top: '#a88a5c', side: '#7a5a3a', v: 0.10 });
defBlock(B.BARRIER, { side: '#c45cff', v: 0.05, em: 1.0 });
defBlock(B.GOLD, { side: '#e8b830', v: 0.06, em: 0.15 });
defBlock(B.PRISMGRASS, { top: '#7fe0c8', side: '#6a5aa0', v: 0.10 });
defBlock(B.PRISMSTONE, { side: '#8a7ac8', v: 0.09 });
defBlock(B.ROOF, { side: '#a8433a', v: 0.08 });
defBlock(B.CLOTH, { side: '#d8d2c0', v: 0.05 });
defBlock(B.BONE, { side: '#e6e0cc', v: 0.05 });
defBlock(B.ASH, { side: '#4a4446', v: 0.10 });
defBlock(B.REDROCK, { top: '#d9884e', side: '#b8613a', v: 0.08 });
defBlock(B.DARKGRASS, { top: '#3f6a3a', side: '#4a3a2c', v: 0.12 });
defBlock(B.SWAMPGRASS, { top: '#6b7a3a', side: '#4a3f2c', v: 0.12 });
defBlock(B.FLOWERS, { top: '#7cc24a', side: '#7a5a3a', v: 0.12 });
defBlock(B.LEAVES2, { side: '#d98a2a', v: 0.15 });
defBlock(B.CLOTH2, { side: '#3a6ac8', v: 0.05 });
defBlock(B.METAL, { side: '#9aa4b0', v: 0.04 });
defBlock(B.RUNE, { side: '#4a4a66', v: 0.06, em: 0.0 });
defBlock(B.PINKLEAVES, { side: '#f2a0c8', v: 0.12 });
defBlock(B.GLOWMOSS, { top: '#58e0a0', side: '#3a5a50', v: 0.12, em: 0.35 });

const CHUNK = 16;

class VoxelWorld {
  constructor(W, H, D, palette = {}) {
    this.W = W; this.H = H; this.D = D;
    this.data = new Uint8Array(W * H * D);
    this.cw = Math.ceil(W / CHUNK); this.cd = Math.ceil(D / CHUNK);
    this.chunks = [];
    for (let cz = 0; cz < this.cd; cz++) for (let cx = 0; cx < this.cw; cx++) {
      this.chunks.push({ x0: cx * CHUNK, z0: cz * CHUNK, mesh: null, dirty: true, cx: cx * CHUNK + CHUNK / 2, cy: H / 2, cz: cz * CHUNK + CHUNK / 2, r: Math.hypot(CHUNK / 2, H / 2, CHUNK / 2) });
    }
    this.water = null; this.waterDirty = true;
    this.statics = []; // gebackene Modell-Batches (Renderer.createStatic)
    this.setPalette(palette);
    this.seed = 1;
  }
  setPalette(pal) {
    this.pal = [];
    for (let i = 0; i < BLOCK_DEF.length; i++) {
      const d = BLOCK_DEF[i]; if (!d) continue;
      const o = pal[i] || {};
      const side = hexRGB(o.side || d.side);
      this.pal[i] = { top: hexRGB(o.top || d.top || o.side || d.side), side, bottom: hexRGB(o.bottom || d.bottom || o.side || d.side), v: o.v ?? d.v, em: o.em ?? d.em, solid: d.solid, liquid: d.liquid, opaque: d.opaque };
    }
  }
  idx(x, y, z) { return (y * this.D + z) * this.W + x; }
  inside(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.W && y < this.H && z < this.D; }
  get(x, y, z) { if (x < 0 || z < 0 || x >= this.W || z >= this.D) return B.STONE; if (y < 0) return B.STONE; if (y >= this.H) return 0; return this.data[(y * this.D + z) * this.W + x]; }
  set(x, y, z, b) {
    if (!this.inside(x, y, z)) return;
    const i = this.idx(x, y, z);
    if (this.data[i] === b) return;
    const old = this.data[i];
    this.data[i] = b;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const mark = (a, c) => { if (a >= 0 && c >= 0 && a < this.cw && c < this.cd) this.chunks[c * this.cw + a].dirty = true; };
    mark(cx, cz);
    const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
    if (lx === 0) mark(cx - 1, cz); if (lx === CHUNK - 1) mark(cx + 1, cz);
    if (lz === 0) mark(cx, cz - 1); if (lz === CHUNK - 1) mark(cx, cz + 1);
    if (old === B.WATER || b === B.WATER) this.waterDirty = true;
  }
  fill(x0, y0, z0, x1, y1, z1, b) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, b); }
  solid(x, y, z) { const b = this.get(x, y, z); return b !== 0 && BLOCK_DEF[b].solid; }
  opaqueAt(x, y, z) { const b = this.get(x, y, z); return b !== 0 && BLOCK_DEF[b].opaque; }
  // Höchster fester Block einer Spalte (Oberkante), -1 wenn keiner
  columnTop(x, z) {
    if (x < 0 || z < 0 || x >= this.W || z >= this.D) return this.H;
    for (let y = this.H - 1; y >= 0; y--) { const b = this.data[(y * this.D + z) * this.W + x]; if (b && BLOCK_DEF[b].solid) return y + 1; }
    return 0;
  }
  // Boden unter einer Position: Oberkante des höchsten festen Blocks unterhalb von fromY
  groundAt(fx, fz, fromY) {
    const x = Math.floor(fx), z = Math.floor(fz);
    if (x < 0 || z < 0 || x >= this.W || z >= this.D) return 999;
    let y = Math.min(this.H - 1, Math.floor(fromY));
    for (; y >= 0; y--) { const b = this.data[(y * this.D + z) * this.W + x]; if (b && BLOCK_DEF[b].solid) return y + 1; }
    return -20;
  }
  liquidAt(fx, fy, fz) { const b = this.get(Math.floor(fx), Math.floor(fy), Math.floor(fz)); return b === B.WATER ? 1 : b === B.LAVA ? 2 : 0; }
  // Ist der Raum [y, y+h] in dieser Spalte frei?
  clearAt(fx, fz, y, h) {
    const x = Math.floor(fx), z = Math.floor(fz);
    if (x < 0 || z < 0 || x >= this.W || z >= this.D) return false;
    const y0 = Math.max(0, Math.floor(y + 0.02)), y1 = Math.min(this.H - 1, Math.floor(y + h - 0.02));
    for (let yy = y0; yy <= y1; yy++) { const b = this.data[(yy * this.D + z) * this.W + x]; if (b && BLOCK_DEF[b].solid) return false; }
    return true;
  }
  // DDA-Strahl: liefert {t, x,y,z, nx,ny,nz} oder null
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
    const tdx = dx ? Math.abs(1 / dx) : 1e9, tdy = dy ? Math.abs(1 / dy) : 1e9, tdz = dz ? Math.abs(1 / dz) : 1e9;
    let tx = dx ? ((sx > 0 ? x + 1 - ox : ox - x) * tdx) : 1e9;
    let ty = dy ? ((sy > 0 ? y + 1 - oy : oy - y) * tdy) : 1e9;
    let tz = dz ? ((sz > 0 ? z + 1 - oz : oz - z) * tdz) : 1e9;
    let t = 0, nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < 400 && t <= maxT; i++) {
      if (y >= 0 && y < this.H && this.solid(x, y, z)) return { t, x, y, z, nx, ny, nz };
      if (tx < ty && tx < tz) { t = tx; tx += tdx; x += sx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { t = ty; ty += tdy; y += sy; nx = 0; ny = -sy; nz = 0; }
      else { t = tz; tz += tdz; z += sz; nx = 0; ny = 0; nz = -sz; }
      if (y < -2 && sy < 0) return { t, x, y, z, nx, ny, nz };
    }
    return null;
  }
  lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
    if (L < 0.01) return true;
    const h = this.raycast(ax, ay, az, dx / L, dy / L, dz / L, L);
    return !h;
  }

  // ---- Meshing ----
  buildChunk(ch, out) {
    // Meshing in feinen Zellen (VOX je Einheit): jede grobe Zelle ergibt VOX³ kleine Blöcke. Daten bleiben grob.
    const { W, H, D } = this;
    const x0 = ch.x0, z0 = ch.z0, x1 = Math.min(W, x0 + CHUNK), z1 = Math.min(D, z0 + CHUNK);
    const f32 = out.f32, i8 = out.i8, u8 = out.u8;
    const SH = VOX_SH, FW = W << SH, FH = H << SH, FD = D << SH, INV = 1 / VOX;
    let n = 0; // Anzahl Vertices
    const pal = this.pal, data = this.data;
    const seed = this.seed;
    const occ = (x, y, z) => { if (y < 0) return 1; if (y >= FH) return 0; if (x < 0 || z < 0 || x >= FW || z >= FD) return 1; const b = data[((y >> SH) * D + (z >> SH)) * W + (x >> SH)]; return b && BLOCK_DEF[b].opaque ? 1 : 0; };
    const emit = (px, py, pz, nx, ny, nz, r, g, b, em, ao, layer) => {
      const o = n * 6; // 24 Byte = 6 floats
      f32[o] = px; f32[o + 1] = py; f32[o + 2] = pz;
      const bo = n * 24;
      i8[bo + 12] = nx * 127; i8[bo + 13] = ny * 127; i8[bo + 14] = nz * 127; i8[bo + 15] = 0;
      u8[bo + 16] = r; u8[bo + 17] = g; u8[bo + 18] = b; u8[bo + 19] = em;
      u8[bo + 20] = ao; u8[bo + 21] = layer; u8[bo + 22] = 0; u8[bo + 23] = 0;
      n++;
    };
    const AO = [110, 160, 210, 255];
    const FACES = [
      { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
      { n: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
      { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
      { n: [0, -1, 0], c: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
      { n: [0, 0, 1], c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
      { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
    ];
    let ymax = 0;
    const fx0 = x0 << SH, fx1 = x1 << SH, fz0 = z0 << SH, fz1 = z1 << SH;
    for (let y = 0; y < FH; y++) for (let z = fz0; z < fz1; z++) for (let x = fx0; x < fx1; x++) {
      const bid = data[((y >> SH) * D + (z >> SH)) * W + (x >> SH)];
      if (!bid || bid === B.WATER) continue;
      const P = pal[bid];
      const isLiquid = bid === B.LAVA;
      ymax = Math.max(ymax, y + 1);
      const hv = hash3(x, y, z, seed);
      const hv2 = hash3(x >> 2, y >> 2, z >> 2, seed + 7);
      for (let fi = 0; fi < 6; fi++) {
        const F = FACES[fi];
        const nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2];
        if (isLiquid) { if (fi !== 2) continue; if (occ(nx, ny, nz) || (ny < FH && data[((ny >> SH) * D + (nz >> SH)) * W + (nx >> SH)] === B.LAVA)) continue; }
        else if (occ(nx, ny, nz)) continue;
        if (n + 6 > out.max) return n;
        let vv = 1 + (hv - 0.5) * 2 * P.v * 0.6 + (hv2 - 0.5) * P.v * 0.4;
        if (fi === 3) vv *= 0.85;
        const cv = clamp(vv * 128, 0, 255);
        const em = Math.round(clamp(P.em * (0.8 + hv * 0.4), 0, 2) * 120);
        const layer = TEX.blockLayer[bid * 3 + (fi === 2 ? 0 : fi === 3 ? 2 : 1)];
        const aos = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) {
          const c = F.c[k];
          const tx = c[0] * 2 - 1, ty = c[1] * 2 - 1, tz = c[2] * 2 - 1;
          let s1, s2, cc;
          if (F.n[0]) { s1 = occ(nx, y + ty, z); s2 = occ(nx, y, z + tz); cc = occ(nx, y + ty, z + tz); }
          else if (F.n[1]) { s1 = occ(x + tx, ny, z); s2 = occ(x, ny, z + tz); cc = occ(x + tx, ny, z + tz); }
          else { s1 = occ(x + tx, y, nz); s2 = occ(x, y + ty, nz); cc = occ(x + tx, y + ty, nz); }
          aos[k] = (s1 && s2) ? 0 : 3 - (s1 + s2 + cc);
        }
        const topOff = isLiquid ? -0.18 * VOX : 0;
        const V = F.c.map((c) => [(x + c[0]) * INV, (y + c[1] + (c[1] ? topOff : 0)) * INV, (z + c[2]) * INV]);
        const order = (aos[0] + aos[2] > aos[1] + aos[3]) ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
        for (const k of order) emit(V[k][0], V[k][1], V[k][2], F.n[0], F.n[1], F.n[2], cv, cv, cv, em, AO[aos[k]], layer);
      }
    }
    const yh = ymax * INV;
    ch.cy = yh / 2; ch.r = Math.hypot(CHUNK / 2, yh / 2 + 1, CHUNK / 2);
    return n;
  }
  buildWater(out) {
    const { W, H, D, data } = this;
    let n = 0;
    const f32 = out.f32, u8 = out.u8, i8 = out.i8;
    const col = this.pal[B.WATER].side;
    for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      if (data[(y * D + z) * W + x] !== B.WATER) continue;
      if (y + 1 < H && data[((y + 1) * D + z) * W + x] === B.WATER) continue;
      if (n + 6 > out.max) break;
      const yy = y + 0.82;
      const v = [[x, yy, z], [x, yy, z + 1], [x + 1, yy, z + 1], [x + 1, yy, z]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const o = n * 6, bo = n * 24;
        f32[o] = v[k][0]; f32[o + 1] = v[k][1]; f32[o + 2] = v[k][2];
        i8[bo + 12] = 0; i8[bo + 13] = 127; i8[bo + 14] = 0;
        u8[bo + 16] = col[0] * 255; u8[bo + 17] = col[1] * 255; u8[bo + 18] = col[2] * 255; u8[bo + 19] = 255;
        u8[bo + 20] = 255;
        n++;
      }
    }
    return n;
  }
  // Baut alle schmutzigen Chunks (max. maxPerFrame) neu
  remesh(renderer, maxPerFrame = 999) {
    if (!VoxelWorld.scratch) {
      const max = 480000; const buf = new ArrayBuffer(max * 24); // feine Blöcke: ca. 4× so viele Flächen wie früher
      VoxelWorld.scratch = { buf, f32: new Float32Array(buf), i8: new Int8Array(buf), u8: new Uint8ClampedArray(buf), max };
    }
    const S = VoxelWorld.scratch;
    let done = 0;
    for (const ch of this.chunks) {
      if (!ch.dirty) continue;
      if (done >= maxPerFrame) break;
      const n = this.buildChunk(ch, S);
      renderer.freeMesh(ch.mesh);
      ch.mesh = n ? renderer.createMesh(new Uint8Array(S.buf, 0, n * 24).slice(), n) : null;
      ch.dirty = false; done++;
    }
    if (this.waterDirty) {
      const n = this.buildWater(S);
      renderer.freeMesh(this.water);
      this.water = n ? renderer.createMesh(new Uint8Array(S.buf, 0, n * 24).slice(), n) : null;
      this.waterDirty = false;
    }
    return done;
  }
  dispose(renderer) { for (const ch of this.chunks) renderer.freeMesh(ch.mesh); renderer.freeMesh(this.water); for (const st of this.statics) renderer.freeMesh(st); this.statics.length = 0; }
}
