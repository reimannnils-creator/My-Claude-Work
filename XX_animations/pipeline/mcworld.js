// mcworld.js - Minecraft-like world on top of voxelgl.js: full blocks, slabs, stairs, cross plants, thin boxes,
// ambient occlusion per vertex, sun shadows, warm light / cool shade and mixed stone palettes.
// Needs engine.js, mckit.js, voxelgl.js. Units: 1 block = 1.0, y up, camera looks along +z.
const MW = {};
MW.key = (x, y, z) => (x + 200) + (y + 20) * 512 + (z + 100) * 512 * 256;
MW.TINT = { grass: [.50, .78, .34], oak: [.40, .70, .24], birch: [.54, .68, .34], bush: [.36, .62, .22], water: [.30, .55, .95] };

MW.World = class {
  constructor() { this.m = new Map(); this.seed = 1; this.extra = []; }
  // extra box inside a cell that may already hold a block (ribbons, ornaments, snow caps); box coords 0..1 within cell x,y,z
  deco(x, y, z, tex, box, o = {}) { this.extra.push(Object.assign({ x, y, z, tex, shape: 'box', boxes: [box], cut: true }, o)); }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  // b = {tex: name | {top, side, bottom}, shape, dir, up, tint, emit, noao}
  set(x, y, z, b) { this.m.set(MW.key(x, y, z), Object.assign({ x, y, z, shape: 'cube' }, b)); }
  get(x, y, z) { return this.m.get(MW.key(x, y, z)); }
  del(x, y, z) { this.m.delete(MW.key(x, y, z)); }
  solid(x, y, z) { const b = this.m.get(MW.key(x, y, z)); return !!b && b.shape === 'cube' && !b.cut; }
  opaque(x, y, z) { const b = this.m.get(MW.key(x, y, z)); return !!b && b.shape === 'cube' && !b.cut && !String(b.tex).endsWith('leaves'); }   // leaves have holes: never hide neighbour faces behind them
  cube(x, y, z, tex, o = {}) { this.set(x, y, z, Object.assign({ tex }, o)); }
  slab(x, y, z, tex, up = false, o = {}) { this.set(x, y, z, Object.assign({ tex, shape: 'slab', up }, o)); }
  stair(x, y, z, tex, dir, up = false, o = {}) { this.set(x, y, z, Object.assign({ tex, shape: 'stair', dir, up }, o)); }  // dir = side where the high half is
  plant(x, y, z, tex, tint) { this.set(x, y, z, { tex, shape: 'cross', tint, cut: true }); }
  box(x, y, z, tex, boxes, o = {}) { this.set(x, y, z, Object.assign({ tex, shape: 'box', boxes, cut: true }, o)); }
  fill(x0, y0, z0, x1, y1, z1, fn) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) fn(x, y, z); }
};

MW.boxes = (b) => {
  if (b.shape === 'cube') return [[0, 0, 0, 1, 1, 1]];
  if (b.shape === 'box') return b.boxes;
  if (b.shape === 'slab') return [b.up ? [0, .5, 0, 1, 1, 1] : [0, 0, 0, 1, .5, 1]];
  if (b.shape === 'stair') {
    const base = b.up ? [0, .5, 0, 1, 1, 1] : [0, 0, 0, 1, .5, 1], y0 = b.up ? 0 : .5, y1 = b.up ? .5 : 1;
    const step = { n: [0, y0, 0, 1, y1, .5], s: [0, y0, .5, 1, y1, 1], w: [0, y0, 0, .5, y1, 1], e: [.5, y0, 0, 1, y1, 1] }[b.dir];
    return [base, step];
  }
  return [];
};

MW.TORCH = [1, .62, .26];                          // default colour of block light; lights may carry their own as 6th entry
MW.build = function (world, imgs, opts = {}) {
  const SUNC = opts.sunny || [1.14, 1.09, .98], SHADE = opts.shade || [.74, .80, .95], LIGHTS = opts.lights || [];
  const out = [], sun = (() => { const v = [-.45, .78, -.43], l = Math.hypot(...v); return v.map(q => q / l); })();
  const rect = (name, u0, v0, u1, v1) => VG.rect(imgs[name], [u0 * 16, v0 * 16, Math.max(.5, (u1 - u0) * 16), Math.max(.5, (v1 - v0) * 16)]);
  const lit = (x, y, z) => { for (let t = .35; t < 16; t += .45) { if (world.solid(Math.floor(x + sun[0] * t), Math.floor(y + sun[1] * t), Math.floor(z + sun[2] * t))) return false; } return true; };
  const S = VG.S, e = .004;
  const push = (P, r, C, flipDiag) => {
    const u0 = (r.x + e) / S, u1 = (r.x + r.w - e) / S, v0 = (r.y + e) / S, v1 = (r.y + r.h - e) / S, UV = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of (flipDiag ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3])) out.push(P[i][0], P[i][1], P[i][2], UV[i][0], UV[i][1], C[i][0], C[i][1], C[i][2]);
  };
  // face definitions: normal, corner order (tl, tr, br, bl) from box coords, uv from box coords, base shade
  const F = [
    { n: [0, 1, 0], sh: 1.0, k: 'top', c: (a) => [[a[0], a[4], a[2]], [a[3], a[4], a[2]], [a[3], a[4], a[5]], [a[0], a[4], a[5]]], uv: a => [a[0], a[2], a[3], a[5]] },
    { n: [0, -1, 0], sh: .55, k: 'bottom', c: (a) => [[a[0], a[1], a[5]], [a[3], a[1], a[5]], [a[3], a[1], a[2]], [a[0], a[1], a[2]]], uv: a => [a[0], a[2], a[3], a[5]] },
    { n: [0, 0, -1], sh: .84, k: 'side', c: (a) => [[a[3], a[4], a[2]], [a[0], a[4], a[2]], [a[0], a[1], a[2]], [a[3], a[1], a[2]]], uv: a => [1 - a[3], 1 - a[4], 1 - a[0], 1 - a[1]] },
    { n: [0, 0, 1], sh: .80, k: 'side', c: (a) => [[a[0], a[4], a[5]], [a[3], a[4], a[5]], [a[3], a[1], a[5]], [a[0], a[1], a[5]]], uv: a => [a[0], 1 - a[4], a[3], 1 - a[1]] },
    { n: [-1, 0, 0], sh: .68, k: 'side', c: (a) => [[a[0], a[4], a[2]], [a[0], a[4], a[5]], [a[0], a[1], a[5]], [a[0], a[1], a[2]]], uv: a => [a[2], 1 - a[4], a[5], 1 - a[1]] },
    { n: [1, 0, 0], sh: .68, k: 'side', c: (a) => [[a[3], a[4], a[5]], [a[3], a[4], a[2]], [a[3], a[1], a[2]], [a[3], a[1], a[5]]], uv: a => [1 - a[5], 1 - a[4], 1 - a[2], 1 - a[1]] },
  ];
  for (const b of [...world.m.values(), ...world.extra]) {
    const names = typeof b.tex === 'string' ? { top: b.tex, side: b.tex, bottom: b.tex } : b.tex, tint = b.tint || [1, 1, 1];
    if (b.shape === 'cross') {
      const sunny = lit(b.x + .5, b.y + 1.05, b.z + .5), k = sunny ? 1 : .68, r = rect(names.side, 0, 0, 1, 1), C = [0, 1, 2, 3].map(i => tint.map(c => c * k * (i < 2 ? 1.05 : .7)));
      for (const [ax, az, bx, bz] of [[.12, .12, .88, .88], [.88, .12, .12, .88]]) {
        const P = [[b.x + ax, b.y + 1, b.z + az], [b.x + bx, b.y + 1, b.z + bz], [b.x + bx, b.y, b.z + bz], [b.x + ax, b.y, b.z + az]];
        push(P, r, C, false);
      }
      continue;
    }
    for (const a of MW.boxes(b)) {
      for (const f of F) {
        const [nx, ny, nz] = f.n;
        const onEdge = (nx === 1 && a[3] === 1) || (nx === -1 && a[0] === 0) || (ny === 1 && a[4] === 1) || (ny === -1 && a[1] === 0) || (nz === 1 && a[5] === 1) || (nz === -1 && a[2] === 0);
        if (onEdge && world.opaque(b.x + nx, b.y + ny, b.z + nz)) continue;
        if (onEdge && b.liquid) { const nb = world.get(b.x + nx, b.y + ny, b.z + nz); if (nb && nb.liquid) continue; }
        if (ny === -1 && b.y <= 0) continue;
        const uv = f.uv(a), r = rect(names[f.k] || names.side, uv[0], uv[1], uv[2], uv[3]);
        const P = f.c(a).map(p => [b.x + p[0], b.y + p[1], b.z + p[2]]);
        const mid = [0, 1, 2].map(i => (P[0][i] + P[1][i] + P[2][i] + P[3][i]) / 4);
        const tt = f.k === 'top' ? (b.topTint || tint) : tint;
        const AO = [], C = [];
        for (let i = 0; i < 4; i++) {
          const p = P[i];
          // ambient occlusion: the three neighbour cells around this vertex, in the layer in front of the face
          const base = [Math.floor(mid[0] + nx * .05), Math.floor(mid[1] + ny * .05), Math.floor(mid[2] + nz * .05)];
          if (onEdge) { base[0] = b.x + nx; base[1] = b.y + ny; base[2] = b.z + nz; }
          const axes = [0, 1, 2].filter(k => f.n[k] === 0), d = axes.map(k => (p[k] > mid[k] ? 1 : -1));
          const at = (du, dv) => { const q = base.slice(); q[axes[0]] += du; q[axes[1]] += dv; return world.solid(q[0], q[1], q[2]) ? 1 : 0; };
          const s1 = at(d[0], 0), s2 = at(0, d[1]), c = at(d[0], d[1]), ao = b.emit ? 3 : (s1 && s2 ? 0 : 3 - s1 - s2 - c);
          AO.push(ao);
          const q = [0, 1, 2].map(k => p[k] + (mid[k] - p[k]) * .18 + f.n[k] * .03);
          const sunny = f.n[0] * sun[0] + f.n[1] * sun[1] + f.n[2] * sun[2] > 0 && lit(q[0], q[1], q[2]);
          const k = b.emit ? 1.25 : f.sh * [.52, .70, .85, 1.0][ao], warm = b.emit ? [1, .95, .8] : (sunny ? SUNC : SHADE);
          const add = [0, 0, 0];                                   // block light from lanterns, windows and the tree (like torch light)
          if (!b.emit) for (const [lx, ly, lz, str, rad, col] of LIGHTS) { const dx = lx - q[0], dy = ly - q[1], dz = lz - q[2]; if (Math.abs(dx) > rad || Math.abs(dz) > rad) continue; const d = Math.hypot(dx, dy, dz); if (d >= rad || dx * f.n[0] + dy * f.n[1] + dz * f.n[2] < -.05) continue; const a = 1 - d / rad; { const v = a * a * str, cc = col || MW.TORCH; add[0] += v * cc[0]; add[1] += v * cc[1]; add[2] += v * cc[2]; } }
          for (let c = 0; c < 3; c++) add[c] = Math.min(add[c], 1.2);
          C.push([tt[0] * k * (warm[0] + add[0]), tt[1] * k * (warm[1] + add[1]), tt[2] * k * (warm[2] + add[2])]);
        }
        push(P, r, C, AO[0] + AO[2] < AO[1] + AO[3]);
      }
    }
  }
  return new Float32Array(out);
};

// ------------------------------------------------------------------ nature
MW.height = (x, z) => {                       // flat meadow in the middle, rolling hills further away
  const edge = Math.max((Math.abs(x) - 17) / 9, (z - 42) / 9, 0), a = Math.min(1, edge);
  return Math.round(a * a * (2 + VG.noise(x / 9, z / 9, 5) * 9 + VG.noise(x / 4, z / 4, 8) * 2.5));
};
MW.ground = function (w, x0, x1, z0, z1) {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const h = MW.height(x, z), low = Math.min(h, MW.height(x - 1, z), MW.height(x + 1, z), MW.height(x, z - 1), MW.height(x, z + 1));
    w.cube(x, h, z, { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, { topTint: MW.TINT.grass.map(c => c * (.93 + VG.hash(x, z, 4) * .12)) });
    for (let y = Math.min(low, h - 1); y < h; y++) w.cube(x, y, z, h > 6 && VG.hash(x, y + z, 2) < .5 ? 'stone' : 'dirt');
  }
};
MW.tree = function (w, x, z, type = 'oak', h = 5) {
  const y0 = MW.height(x, z) + 1, log = { oak: ['oak_log_top', 'oak_log'], birch: ['birch_log_top', 'birch_log'], spruce: ['spruce_log_top', 'spruce_log'] }[type];
  const leaf = type + '_leaves', tint = { oak: MW.TINT.oak, birch: MW.TINT.birch, spruce: [.32, .52, .32] }[type];
  const L = (dx, dy, dz, t = leaf) => { if (!w.get(x + dx, y0 + dy, z + dz)) w.cube(x + dx, y0 + dy, z + dz, t, { tint }); };
  for (let i = 0; i < h; i++) w.cube(x, y0 + i, z, { top: log[0], side: log[1], bottom: log[0] });
  if (type === 'spruce') {
    for (const [dy, r] of [[h - 5, 3], [h - 4, 2], [h - 3, 2], [h - 2, 1], [h - 1, 2], [h, 1], [h + 1, 0]]) if (dy >= 1) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.abs(dx) + Math.abs(dz) <= r + (r > 1 ? 1 : 0)) L(dx, dy, dz);
  } else {
    for (const [dy, r] of [[h - 3, 2], [h - 2, 3], [h - 1, 2], [h, 1]]) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (dx * dx + dz * dz <= r * r + .5 && (dx * dx + dz * dz < r * r - .5 || w.rnd() > .35)) L(dx, dy, dz);
    L(0, h + 1, 0);
  }
};
MW.bush = function (w, x, z) {
  const y = MW.height(x, z) + 1, kind = () => w.rnd() < .25 ? 'flowering_azalea_leaves' : (w.rnd() < .5 ? 'azalea_leaves' : 'oak_leaves');
  const put = (dx, dy, dz) => { const t = kind(); w.cube(x + dx, y + dy, z + dz, t, { tint: t === 'oak_leaves' ? MW.TINT.bush : [1, 1, 1] }); };
  put(0, 0, 0); if (w.rnd() < .7) put(1, 0, 0); if (w.rnd() < .5) put(0, 0, 1); if (w.rnd() < .35) put(0, 1, 0);
};
MW.meadow = function (w, x0, x1, z0, z1, skip) {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    if (skip && skip(x, z)) continue; const y = MW.height(x, z) + 1; if (w.get(x, y, z)) continue;
    const g = w.get(x, y - 1, z); if (!g || !g.tex || g.tex.top !== 'grass_top') continue;
    const r = VG.hash(x, z, 11);
    if (r < .13) w.plant(x, y, z, 'short_grass', MW.TINT.grass.map(c => c * 1.1));
    else if (r < .16) w.plant(x, y, z, 'fern', MW.TINT.grass.map(c => c * 1.05));
    else if (r < .185) w.plant(x, y, z, ['poppy', 'dandelion', 'cornflower', 'oxeye_daisy'][Math.floor(VG.hash(x, z, 12) * 4)], [1, 1, 1]);
  }
};
MW.clouds = function (w) {
  for (let x = -60; x <= 60; x += 1) for (let z = 40; z <= 90; z += 1) if (VG.noise(x / 11, z / 6, 21) > .68) w.box(x, 30, z, 'cloud', [[0, 0, 0, 1, .6, 1]], { emit: true, liquid: true, tint: [.82, .86, .92] });
};
