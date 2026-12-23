// Winter night version of the lava trash castle (world from the approved test scene demo_walk_castle).
const F = 27;                                   // front of the castle wall (z)
function buildCastle(imgs) {
  const w = new MW.World();
  MW.ground(w, -46, 46, -24, 82);
  // ---- path to the bridge, pond
  const pathX = z => Math.round(Math.sin(z * .23) * 1.3 * Math.max(0, 1 - z / 17));
  for (let z = -18; z <= F - 9; z++) for (let dx = -1; dx <= 1; dx++) { const x = pathX(z) + dx; if (dx === 0 || VG.hash(x, z, 31) > .3) w.cube(x, 0, z, VG.hash(x, z, 33) > .8 ? { top: 'gravel', side: 'dirt', bottom: 'dirt' } : { top: 'dirt_path_top', side: 'dirt', bottom: 'dirt' }); }
  for (let x = -16; x <= -8; x++) for (let z = 8; z <= 17; z++) { const d = Math.hypot((x + 12) / 3.6, (z - 12.5) / 4.2); if (d < 1) w.set(x, 0, z, { tex: 'water', shape: 'box', boxes: [[0, 0, 0, 1, .82, 1]], tint: MW.TINT.water, liquid: true, cut: true }); else if (d < 1.3 && VG.hash(x, z, 40) > .4) w.cube(x, 0, z, VG.hash(x, z, 41) > .5 ? 'gravel' : 'mossy_cobblestone'); }
  // ---- moat with stone rim
  for (let x = -14; x <= 14; x++) for (let z = F - 8; z <= F + 13; z++) {
    const inner = Math.abs(x) <= 11 && z >= F - 2 && z <= F + 10, outer = Math.abs(x) <= 13 && z >= F - 7 && z <= F + 12;
    if (inner) continue; if (outer) w.set(x, 0, z, { tex: 'lava', shape: 'box', boxes: [[0, 0, 0, 1, .97, 1]], emit: true, liquid: true, cut: true });
    else if (Math.abs(x) <= 14 && z >= F - 2) w.slab(x, 1, z, VG.hash(x, z, 50) > .7 ? 'mossy_cobblestone' : 'cobblestone');
  }
  // ---- stone palette
  const stone = (x, y, z) => { const r = VG.hash(x * 7 + y * 13, z * 3 + y, 61); return r < .64 ? 'stone_bricks' : r < .78 ? 'cracked_stone_bricks' : r < (y < 5 ? .97 : .84) ? 'mossy_stone_bricks' : 'polished_andesite'; };
  const S = (x, y, z) => w.cube(x, y, z, stone(x, y, z));
  // ---- plinth (foundation) with a stepped front edge
  w.fill(-11, 0, F - 2, 11, 1, F + 10, (x, y, z) => w.cube(x, y, z, VG.hash(x, y * 5 + z, 70) > .7 ? 'mossy_cobblestone' : 'cobblestone'));
  for (let x = -11; x <= 11; x++) if (Math.abs(x) > 1) w.stair(x, 2, F - 2, 'stone_bricks', 's');
  // ---- curtain wall
  for (let x = -7; x <= 7; x++) for (let y = 2; y <= 8; y++) S(x, y, F);
  for (let x = -7; x <= 7; x++) { w.cube(x, 2, F, 'deepslate_tiles'); w.stair(x, 8, F - 1, 'stone_bricks', 's', true); w.cube(x, 9, F - 1, stone(x, 9, F)); w.cube(x, 9, F, 'spruce_planks');
    if (Math.abs(x) % 2 === 1) { w.cube(x, 10, F - 1, stone(x, 10, F)); w.slab(x, 11, F - 1, 'stone_bricks'); } else w.slab(x, 10, F - 1, 'stone_bricks'); }
  for (const x of [-5, 5]) { for (let y = 2; y <= 6; y++) S(x, y, F - 1); w.stair(x, 7, F - 1, 'stone_bricks', 's'); w.stair(x, 2, F - 2, 'deepslate_tiles', 's'); }
  for (const x of [-4, 4]) for (const y of [4, 5]) { w.cube(x, y, F, 'black_concrete'); w.box(x, y, F - 1, 'iron_bars', [[0, 0, .9, 1, 1, .96]]); }
  for (const x of [-4, 4]) { w.slab(x, 3, F - 1, 'stone_bricks', true); w.stair(x, 6, F - 1, 'stone_bricks', 's', true); }
  // ---- gatehouse
  for (let x = -3; x <= 3; x++) for (let y = 2; y <= 11; y++) for (let z = F - 2; z <= F; z++) if (z === F - 2 || Math.abs(x) === 3) S(x, y, z);
  w.fill(-1, 2, F - 2, 1, 5, F - 2, (x, y, z) => w.del(x, y, z));
  w.del(0, 6, F - 2); w.stair(-1, 6, F - 2, 'deepslate_tiles', 'w', true); w.stair(1, 6, F - 2, 'deepslate_tiles', 'e', true); w.slab(0, 6, F - 2, 'deepslate_tiles', true);
  w.cube(-2, 6, F - 2, 'chiseled_stone_bricks'); w.cube(2, 6, F - 2, 'chiseled_stone_bricks'); w.cube(0, 7, F - 2, 'chiseled_stone_bricks');
  w.fill(-1, 2, F, 1, 6, F, (x, y, z) => w.cube(x, y, z, 'black_concrete'));
  for (let x = -1; x <= 1; x++) w.box(x, 5, F - 2, 'iron_bars', [[0, 0, .45, 1, 1, .52]]);
  for (const x of [-2, 2]) { w.box(x, 4, F - 3, 'glowstone', [[.28, .1, .5, .72, .62, .94]], { emit: true }); w.box(x, 5, F - 3, 'dark_oak_log', [[.4, -.38, .66, .6, .1, .8]]); }
  for (let x = -3; x <= 3; x++) { w.stair(x, 10, F - 3, 'stone_bricks', 's', true); w.cube(x, 11, F - 3, stone(x, 11, F)); if (Math.abs(x) % 2 === 1) w.cube(x, 12, F - 3, stone(x, 12, F)); else w.slab(x, 12, F - 3, 'stone_bricks'); }
  for (let k = 0; k <= 3; k++) for (let z = F - 2; z <= F; z++) { const y = 12 + k; w.stair(-3 + k, y, z, 'dark_oak_planks', 'e'); w.stair(3 - k, y, z, 'dark_oak_planks', 'w'); for (let x = -2 + k; x <= 2 - k; x++) if (z === F - 2) w.cube(x, y, z, 'spruce_planks'); }
  w.cube(0, 13, F - 2, 'glowstone', { emit: true });
  // banners on the gatehouse
  for (const x of [-2, 2]) { for (let y = 7; y <= 9; y++) w.box(x, y, F - 3, 'red_wool', [[.12, 0, .86, .88, 1, .97]]); w.box(x, 8, F - 3, 'white_wool', [[.3, .2, .83, .7, .8, .87]]); }
  // ---- round towers
  const tower = (cx, cz, top, R) => {
    const n = Math.ceil(R) + 1;
    for (let y = 2; y <= top; y++) for (let dx = -n; dx <= n; dx++) for (let dz = -n; dz <= n; dz++) { const d = Math.hypot(dx, dz); if (d <= R && d > R - 1.35) { if (y === 2 || y === top) w.cube(cx + dx, y, cz + dz, 'deepslate_tiles'); else S(cx + dx, y, cz + dz); } }
    for (let dx = -n; dx <= n; dx++) for (let dz = -n; dz <= n; dz++) { const d = Math.hypot(dx, dz);
      if (d > R && d <= R + .9) { const dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'w' : 'e') : (dz > 0 ? 'n' : 's'); w.stair(cx + dx, 2, cz + dz, 'cobblestone', dir); w.stair(cx + dx, top - 1, cz + dz, 'stone_bricks', dir, true); w.cube(cx + dx, top, cz + dz, stone(cx + dx, top, cz + dz)); if ((dx + dz) % 2 === 0) w.slab(cx + dx, top + 1, cz + dz, 'stone_bricks'); } }
    const fz = cz - Math.floor(R);
    for (const y of [5, 9]) { w.cube(cx, y, fz, 'glowstone', { emit: true }); w.cube(cx, y + 1, fz, 'glowstone', { emit: true }); w.box(cx, y, fz - 1, 'iron_bars', [[0, 0, .92, 1, 1, .97]]); w.box(cx, y + 1, fz - 1, 'iron_bars', [[0, 0, .92, 1, 1, .97]]); w.slab(cx, y - 1, fz - 1, 'stone_bricks', true); w.stair(cx, y + 2, fz - 1, 'stone_bricks', 's', true); }
    // conical roof made of stairs
    let y = top + 1;
    for (const r of [R + .9, R + .2, R - .4, R - 1.1, R - 1.7, R - 2.2]) {
      if (r < .2) break;
      for (let dx = -n - 1; dx <= n + 1; dx++) for (let dz = -n - 1; dz <= n + 1; dz++) { const d = Math.hypot(dx, dz); if (d > r + .3) continue;
        const dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'w' : 'e') : (dz > 0 ? 'n' : 's'), roof = VG.hash(cx + dx, y * 9 + cz + dz, 81) > .25 ? 'red_nether_bricks' : 'dark_oak_planks';
        if (d > r - .75) w.stair(cx + dx, y, cz + dz, roof, dir); else w.cube(cx + dx, y, cz + dz, roof); }
      y++;
    }
    for (let k = 0; k < 3; k++) w.box(cx, y + k, cz, 'dark_oak_log', [[.38, 0, .38, .62, 1, .62]]);
    const s = cx > 0 ? 1 : -1;
    for (let k = 1; k <= 2; k++) w.box(cx + s * k, y + 2, cz, 'red_wool', [[0, .1, .45, 1, .9, .55]]); w.box(cx + s, y + 1, cz, 'red_wool', [[0, .4, .45, 1, 1, .55]]);
  };
  tower(-9, F + 1, 12, 2.6); tower(9, F + 1, 12, 2.6); tower(-8, F + 9, 13, 2.2); tower(8, F + 9, 13, 2.2);
  // ---- keep behind
  for (let x = -4; x <= 4; x++) for (let y = 2; y <= 17; y++) for (let z = F + 5; z <= F + 9; z++) if (Math.abs(x) === 4 || z === F + 5) { if (Math.abs(x) === 4 && (z === F + 5 || z === F + 9)) w.cube(x, y, z, 'deepslate_tiles'); else S(x, y, z); }
  for (const x of [-2, 0, 2]) for (const y of [11, 14]) { w.cube(x, y, F + 5, 'glowstone', { emit: true }); w.cube(x, y + 1, F + 5, 'glowstone', { emit: true }); w.box(x, y, F + 4, 'iron_bars', [[0, 0, .92, 1, 1, .97]]); w.box(x, y + 1, F + 4, 'iron_bars', [[0, 0, .92, 1, 1, .97]]); w.slab(x, y - 1, F + 4, 'stone_bricks', true); w.stair(x, y + 2, F + 4, 'stone_bricks', 's', true); }
  for (let x = -5; x <= 5; x++) w.stair(x, 17, F + 4, 'stone_bricks', 's', true);
  for (let k = 0; k <= 5; k++) for (let z = F + 4; z <= F + 10; z++) { const y = 18 + k; w.stair(-5 + k, y, z, 'red_nether_bricks', 'e'); w.stair(5 - k, y, z, 'red_nether_bricks', 'w'); if (z === F + 5) for (let x = -4 + k; x <= 4 - k; x++) w.cube(x, y, z, 'spruce_planks'); }
  for (let z = F + 4; z <= F + 10; z++) w.slab(0, 23, z, 'dark_oak_planks');
  // ---- drawbridge with rails and chains
  for (let z = F - 8; z <= F - 2; z++) { for (let x = -1; x <= 1; x++) w.set(x, 1, z, { tex: 'spruce_planks', shape: 'slab' }); for (const x of [-2, 2]) { w.box(x, 1, z, 'dark_oak_log', [[.35, 0, .35, .65, 1.25, .65]]); w.box(x, 2, z, 'dark_oak_log', [[.42, -.05, 0, .58, .12, 1]]); } }
  for (const x of [-1, 1]) for (let k = 0; k <= 8; k++) w.box(x, 2, F - 3 - Math.floor(k / 2), 'deepslate_tiles', [[x < 0 ? .1 : .8, (k % 2) * .5 + .1 + (8 - k) * .28, .2, x < 0 ? .2 : .9, (k % 2) * .5 + .5 + (8 - k) * .28, .3]]);
  // ---- lantern posts along the path
  for (const [x, z] of [[-3, 6], [3, 11], [-3, 16], [3, 19]]) { w.box(x, 1, z, 'dark_oak_log', [[.38, 0, .38, .62, 1, .62]]); w.box(x, 2, z, 'dark_oak_log', [[.38, 0, .38, .62, 1, .62]]); w.box(x, 3, z, 'glowstone', [[.24, 0, .24, .76, .55, .76]], { emit: true }); w.box(x, 4, z, 'dark_oak_planks', [[.16, -.45, .16, .84, -.3, .84]]); }
  // ---- nature
  for (const [x, z, t, h] of [[-12, 20, 'oak', 5], [-17, 27, 'spruce', 9], [-15, 36, 'spruce', 8], [-19, 17, 'birch', 6], [12, 17, 'birch', 6], [16, 24, 'oak', 6], [17, 33, 'spruce', 9], [15, 42, 'spruce', 8], [-9, 46, 'oak', 6], [7, 48, 'spruce', 9], [-2, 52, 'spruce', 8], [-22, 40, 'oak', 6], [22, 14, 'oak', 5], [-11, 3, 'birch', 5], [10, 7, 'oak', 5]]) MW.tree(w, x, z, t, h);
  for (let i = 0; i < 150; i++) { const x = Math.round((w.rnd() - .5) * 90), z = Math.round(30 + w.rnd() * 48); if (Math.abs(x) < 19 && z < 46) continue; MW.tree(w, x, z, w.rnd() < .6 ? 'spruce' : (w.rnd() < .5 ? 'oak' : 'birch'), 5 + Math.floor(w.rnd() * 4)); }
  for (const [x, z] of [[-6, 9], [6, 6], [7, 14], [-7, 19], [6, 19], [-5, 3], [11, 11], [-14, 7], [-15, 18], [14, 20], [-4, 20], [4, 2]]) MW.bush(w, x, z);
  // ---- winter: snow instead of grass, no flowers, darker leaves, snow caps, lava and window light
  for (const [k, b] of w.m) {
    if (b.shape === 'cross') { w.m.delete(k); continue; }
    if (b.tex && b.tex.top === 'grass_top') { b.tex = { top: 'snow', side: 'grass_snow', bottom: 'dirt' }; b.topTint = undefined; }
    if (typeof b.tex === 'string' && b.tex.endsWith('leaves')) b.tint = [.30, .48, .36];
  }
  for (const b of [...w.m.values()]) {
    if (b.y < 5 || w.get(b.x, b.y + 1, b.z)) continue;
    if (b.shape === 'cube') XM.snowCap(w, b.x, b.y, b.z, .8);
    else if (b.shape === 'stair' && !b.up) { const hi = { n: [0, 0, 0, 1, .1, .5], s: [0, 0, .5, 1, .1, 1], w: [0, 0, 0, .5, .1, 1], e: [.5, 0, 0, 1, .1, 1] }[b.dir]; w.deco(b.x, b.y + 1, b.z, 'snow', hi); }
  }
  const lights = [];
  for (const b of w.m.values()) {
    if (b.tex === 'lava' && (b.x * 7 + b.z * 3) % 5 === 0) lights.push([b.x + .5, 1.35, b.z + .5, .55, 4.5]);
    if (b.tex === 'glowstone' && b.emit && b.y >= 3 && !w.get(b.x, b.y, b.z - 1)) lights.push([b.x + .5, b.y + .5, b.z - .35, .5, 3.6]);
  }
  for (const [x, z] of [[-3, 6], [3, 11], [-3, 16], [3, 19]]) lights.push([x + .5, 3.3, z + .5, .9, 5.5]);
  return { mesh: MW.build(w, imgs, { sunny: XM.NIGHT.sunny, shade: XM.NIGHT.shade, lights }), lights, key: 'castle' };
}
