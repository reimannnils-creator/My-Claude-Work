// world.js - "Christmas morning": a snowy village at dawn and the cosy house inside. mcworld.js units (1 block), ground top y = 1,
// camera looks along +z. Everything small (bed, coffee machine, fireplace ...) is built from sub-block boxes.
const CW = {};
CW.DAWN = { sunny: [.92, .76, .76], shade: [.46, .54, .86] };
CW.ROOM = { sunny: [.60, .53, .58], shade: [.56, .50, .60] };
const paint16 = fn => { const c = canvasOf(16, 16), g = c.getContext('2d'); fn(g); return c; };
CW.images = () => {
  const win = paint16(g => { const gr = g.createLinearGradient(0, 0, 0, 16); gr.addColorStop(0, '#fff0b0'); gr.addColorStop(1, '#ffab3d'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#5a361c'; [[0, 0, 16, 2], [0, 14, 16, 2], [0, 0, 2, 16], [14, 0, 2, 16], [7, 0, 2, 16], [0, 7, 16, 2]].forEach(r => g.fillRect(...r)); });
  const dawn = paint16(g => { const gr = g.createLinearGradient(0, 0, 0, 16); gr.addColorStop(0, '#8fb4ff'); gr.addColorStop(.55, '#ffd0a8'); gr.addColorStop(.7, '#ffffff'); gr.addColorStop(1, '#dbe6ff'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16); });
  const hall = paint16(g => { const gr = g.createLinearGradient(0, 0, 0, 16); gr.addColorStop(0, '#ffcf7a'); gr.addColorStop(1, '#c96a2a'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16); });
  const flame = paint16(g => { g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#fff3b0'; g.fillRect(4, 6, 8, 10); });
  return Object.assign({}, IMG, { grass_side: IMG.grass_snow, win, dawn, flame, hall });
};
// a box given in world coordinates, split into cells so that texture coordinates stay inside one tile
CW.box = (w, tex, x0, y0, z0, x1, y1, z1, o = {}) => {
  for (let cx = Math.floor(x0 + 1e-6); cx < x1 - 1e-6; cx++) for (let cy = Math.floor(y0 + 1e-6); cy < y1 - 1e-6; cy++) for (let cz = Math.floor(z0 + 1e-6); cz < z1 - 1e-6; cz++)
    w.deco(cx, cy, cz, tex, [Math.max(0, x0 - cx), Math.max(0, y0 - cy), Math.max(0, z0 - cz), Math.min(1, x1 - cx), Math.min(1, y1 - cy), Math.min(1, z1 - cz)], o);
};
// the same box as a model part (for things that move)
CW.part = (imgs, tex, x0, y0, z0, x1, y1, z1) => ({ x0: x0 * 16, y0: y0 * 16, z0: z0 * 16, w: (x1 - x0) * 16, h: (y1 - y0) * 16, d: (z1 - z0) * 16, img: imgs[tex], region: [0, 0, 16, 16] });
const LOG = n => ({ top: n + '_top', side: n, bottom: n + '_top' });
const logOr = n => /_log$/.test(n) && !n.startsWith('stripped') ? LOG(n) : n;
// snow on the two steps of a roof stair
CW.stairSnow = (w, x, y, z, dir) => {
  const hi = { e: [.5, 0, 0, 1, .11, 1], w: [0, 0, 0, .5, .11, 1], s: [0, 0, .5, 1, .11, 1], n: [0, 0, 0, 1, .11, .5] }[dir];
  const lo = { e: [0, .5, 0, .5, .61, 1], w: [.5, .5, 0, 1, .61, 1], s: [0, .5, 0, 1, .61, .5], n: [0, .5, .5, 1, .61, 1] }[dir];
  w.deco(x, y + 1, z, 'snow', hi); w.deco(x, y, z, 'snow', lo);
};
// ---------------------------------------------------------------- houses
CW.house = (w, lights, o) => {
  const { x0, x1, z0, z1, h = 4, frame = 'spruce_log', fill = 'spruce_planks', roof = 'dark_oak_planks', gable = 'front', door, windows = [], chimney, open, smoke } = o;
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    if (!(x === x0 || x === x1 || z === z0 || z === z1)) continue;
    const corner = (x === x0 || x === x1) && (z === z0 || z === z1), post = (z === z0 || z === z1) ? (x - x0) % 3 === 0 : (z - z0) % 3 === 0;
    for (let y = 1; y <= h; y++) w.cube(x, y, z, logOr(corner || (post && y > 1) || y === h ? frame : y === 1 ? 'cobblestone' : fill));
  }
  for (const [x, y] of windows) {
    w.box(x, y, z0, 'win', [[0, 0, .1, 1, 1, 1]], { emit: true, cut: false });
    CW.box(w, 'dark_oak_planks', x - .08, y - .1, z0 - .12, x + 1.08, y + .03, z0 + .05); CW.box(w, 'snow', x - .06, y + .03, z0 - .11, x + 1.06, y + .1, z0 + .02);
    CW.box(w, 'dark_oak_planks', x - .08, y + 1, z0 - .06, x + 1.08, y + 1.12, z0 + .05);
    lights.push([x + .5, y + .4, z0 - .7, .5, 3.4]);
  }
  if (door !== undefined) {
    if (open) { w.del(door, 1, z0); w.del(door, 2, z0); w.box(door, 1, z0 + 1, 'hall', [[0, 0, 0, 1, 1, .1]], { emit: true }); w.box(door, 2, z0 + 1, 'hall', [[0, 0, 0, 1, 1, .1]], { emit: true });
      CW.box(w, 'spruce_door_bottom', door - .1, 1, z0 - .9, door + .04, 2, z0); CW.box(w, 'spruce_door_top', door - .1, 2, z0 - .9, door + .04, 3, z0); }
    else { w.box(door, 1, z0, 'spruce_door_bottom', [[0, 0, .14, 1, 1, 1]]); w.box(door, 2, z0, 'spruce_door_top', [[0, 0, .14, 1, 1, 1]]); }
    CW.box(w, 'glowstone', door + 1.1, 2.3, z0 - .28, door + 1.34, 2.62, z0 - .05, { emit: true }); CW.box(w, 'dark_oak_planks', door + 1.06, 2.62, z0 - .32, door + 1.38, 2.72, z0);
    lights.push([door + .9, 2.4, z0 - .9, .75, 4.2]);
    CW.box(w, 'green_wool', door - .05, 3.02, z0 - .14, door + 1.05, 3.18, z0); for (let i = 0; i < 4; i++) CW.box(w, i % 2 ? 'redstone_block' : 'gold_block', door + .08 + i * .27, 3.0, z0 - .18, door + .18 + i * .27, 3.1, z0 - .14);
  }
  let top = h + 1;
  if (gable === 'front') {
    for (let k = 0; ; k++) {
      const l = x0 - 1 + k, r = x1 + 1 - k, y = h + 1 + k; if (l > r) break; top = y;
      for (let z = z0 - 1; z <= z1 + 1; z++) {
        if (l === r) { w.slab(l, y, z, roof); w.deco(l, y, z, 'snow', [0, .5, 0, 1, .66, 1]); }
        else { w.stair(l, y, z, roof, 'e'); w.stair(r, y, z, roof, 'w'); CW.stairSnow(w, l, y, z, 'e'); CW.stairSnow(w, r, y, z, 'w'); }
      }
      for (let x = l + 1; x <= r - 1; x++) { w.cube(x, y, z0, logOr(k === 1 ? frame : fill)); w.cube(x, y, z1, fill); }
    }
    if (o.gableWindow) { const [x, y] = o.gableWindow; w.box(x, y, z0, 'win', [[0, 0, .1, 1, 1, 1]], { emit: true, cut: false }); lights.push([x + .5, y + .4, z0 - .7, .4, 3]); }
  } else {
    for (let k = 0; ; k++) {
      const f = z0 - 1 + k, b = z1 + 1 - k, y = h + 1 + k; if (f > b) break; top = y;
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        if (f === b) { w.slab(x, y, f, roof); w.deco(x, y, f, 'snow', [0, .5, 0, 1, .66, 1]); }
        else { w.stair(x, y, f, roof, 's'); w.stair(x, y, b, roof, 'n'); CW.stairSnow(w, x, y, f, 's'); CW.stairSnow(w, x, y, b, 'n'); }
      }
      for (let z = f + 1; z <= b - 1; z++) { w.cube(x0, y, z, fill); w.cube(x1, y, z, fill); }
    }
  }
  if (chimney) { const [cx, cz] = chimney; for (let y = h + 1; y <= top; y++) w.cube(cx, y, cz, 'bricks'); CW.box(w, 'snow', cx, top + 1, cz, cx + 1, top + 1.12, cz + 1); if (smoke) smoke.push([cx + .5, top + 1.3, cz + .5]); }
};
CW.church = (w, lights, x0, z0, smoke) => {
  CW.house(w, lights, { x0: x0 - 1, x1: x0 + 5, z0: z0 + 5, z1: z0 + 13, h: 5, frame: 'mossy_stone_bricks', fill: 'stone_bricks', roof: 'deepslate_tiles', windows: [[x0 + 4, 2], [x0 + 4, 3]] });
  for (let y = 1; y <= 13; y++) for (let x = x0; x <= x0 + 4; x++) for (let z = z0; z <= z0 + 4; z++) if (x === x0 || x === x0 + 4 || z === z0 || z === z0 + 4) w.cube(x, y, z, VG.hash(x * 7 + y, z, 5) > .82 ? 'mossy_stone_bricks' : y === 6 || y === 13 ? 'chiseled_stone_bricks' : 'stone_bricks');
  for (const y of [10, 11]) { for (const x of [x0 + 1, x0 + 2, x0 + 3]) { w.del(x, y, z0); w.box(x, y, z0 + 1, 'win', [[0, 0, 0, 1, 1, .1]], { emit: true }); } }
  CW.box(w, 'gold_block', x0 + 2.05, 10.3, z0 + .1, x0 + 2.95, 11.1, z0 + .7, { emit: true }); CW.box(w, 'gold_block', x0 + 1.85, 10.15, z0 + .05, x0 + 3.15, 10.35, z0 + .75, { emit: true }); CW.box(w, 'dark_oak_planks', x0 + 2.4, 11.1, z0 + .2, x0 + 2.6, 12, z0 + .5);
  CW.box(w, 'quartz_block_side', x0 + 1.4, 7.2, z0 - .1, x0 + 3.6, 9.4, z0); CW.box(w, 'black_concrete', x0 + 2.44, 8.3, z0 - .14, x0 + 2.56, 9.15, z0 - .1); CW.box(w, 'black_concrete', x0 + 2.5, 8.24, z0 - .14, x0 + 3.2, 8.36, z0 - .1);
  for (const y of [3, 4]) w.box(x0 + 2, y, z0, 'win', [[0, 0, .1, 1, 1, 1]], { emit: true, cut: false });
  w.box(x0 + 2, 1, z0, 'spruce_door_bottom', [[0, 0, .14, 1, 1, 1]]); w.box(x0 + 2, 2, z0, 'spruce_door_top', [[0, 0, .14, 1, 1, 1]]);
  for (let i = 0; i <= 2; i++) { const y = 14 + i * 2, a = x0 + i, b = x0 + 4 - i, c = z0 + i, d = z0 + 4 - i;
    for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) { if (x > a && x < b && z > c && z < d) continue; const dir = z === c ? 's' : z === d ? 'n' : x === a ? 'e' : 'w'; w.stair(x, y, z, 'deepslate_tiles', dir); CW.stairSnow(w, x, y, z, dir);
      if (i < 2) w.cube(x + (x === a ? 1 : x === b ? -1 : 0), y + 1, z + (z === c ? 1 : z === d ? -1 : 0), 'deepslate_tiles'); } }
  CW.box(w, 'deepslate_tiles', x0 + 2.2, 19, z0 + 2.2, x0 + 2.8, 21, z0 + 2.8); CW.box(w, 'gold_block', x0 + 2.4, 21, z0 + 2.4, x0 + 2.6, 22.4, z0 + 2.6, { emit: true }); CW.box(w, 'glowstone', x0 + 2.25, 22.4, z0 + 2.25, x0 + 2.75, 22.9, z0 + 2.75, { emit: true });
  lights.push([x0 + 2.5, 10.5, z0 - 1.2, .8, 6], [x0 + 2.5, 3, z0 - 1.5, .7, 5], [x0 + 2.5, 22.6, z0 + 2, .8, 4]);
};
CW.stall = (w, lights, x, z) => {
  for (const [dx, dz] of [[0, 0], [3, 0], [0, 2], [3, 2]]) CW.box(w, 'dark_oak_log', x + dx - .09, 1, z + dz - .09, x + dx + .09, 3.6, z + dz + .09);
  for (let i = 0; i < 8; i++) { const a = x - .3 + i * .45, c = i % 2 ? 'white_wool' : 'red_wool'; CW.box(w, c, a, 3.6, z - .45, a + .45, 3.82, z + 2.4); CW.box(w, c, a, 3.3, z - .5, a + .45, 3.62, z - .42); CW.box(w, 'snow', a, 3.82, z - .2, a + .45, 3.9, z + 2.2); }
  CW.box(w, 'spruce_planks', x, 1, z - .05, x + 3, 1.95, z + .55); CW.box(w, 'stripped_spruce_log', x - .05, 1.95, z - .1, x + 3.05, 2.08, z + .6);
  for (let i = 0; i < 5; i++) CW.box(w, ['red_wool', 'gold_block', 'lime_wool', 'orange_wool', 'red_wool'][i], x + .2 + i * .55, 2.08, z + .05, x + .5 + i * .55, 2.36, z + .35);
  w.box(x + 4, 1, z, { top: 'barrel_top', side: 'barrel_side', bottom: 'barrel_top' }, [[0, 0, 0, 1, 1, 1]], { cut: false });
  for (const dx of [.4, 2.6]) { CW.box(w, 'glowstone', x + dx - .14, 2.9, z - .42, x + dx + .14, 3.26, z - .14, { emit: true }); lights.push([x + dx, 2.9, z - .6, .8, 4]); }
};
CW.tree = XM.christmasTree;
// ---------------------------------------------------------------- the village
CW.village = imgs => {
  const w = new MW.World(), lights = [], smoke = [];
  const onSquare = (x, z) => Math.hypot(x, z - 32) < 7.4, onPath = (x, z) => (Math.abs(x) <= 1 && z < 26 && VG.hash(x, z, 37) > .025) || (z >= 7 && z <= 9 && x >= -9 && x <= 0 && VG.hash(x, z, 38) > .05);
  for (let x = -46; x <= 46; x++) for (let z = -20; z <= 72; z++) {
    const hh = MW.height(x, z), low = Math.min(hh, MW.height(x - 1, z), MW.height(x + 1, z), MW.height(x, z - 1), MW.height(x, z + 1));
    const top = onSquare(x, z) ? (VG.hash(x, z, 41) > .72 ? 'snow' : VG.hash(x, z, 42) > .5 ? 'stone_bricks' : 'cobblestone') : onPath(x, z) ? 'dirt_path_top' : null;
    w.cube(x, hh, z, top ? { top, side: 'dirt', bottom: 'dirt' } : { top: 'snow', side: 'grass_snow', bottom: 'dirt' });
    for (let y = Math.min(low, hh - 1); y < hh; y++) w.cube(x, y, z, 'dirt');
  }
  CW.house(w, lights, { x0: -11, x1: -6, z0: 9, z1: 14, h: 4, frame: 'spruce_log', fill: 'oak_planks', roof: 'dark_oak_planks', door: -8, open: true, windows: [[-10, 2]], gableWindow: [-9, 6], chimney: [-7, 12], smoke });
  CW.house(w, lights, { x0: 5, x1: 11, z0: 12, z1: 17, h: 4, frame: 'dark_oak_log', fill: 'bricks', roof: 'deepslate_tiles', gable: 'side', door: 6, windows: [[8, 2], [10, 2]], chimney: [9, 15], smoke });
  CW.house(w, lights, { x0: -14, x1: -8, z0: 23, z1: 29, h: 5, frame: 'stripped_spruce_log', fill: 'white_terracotta', roof: 'red_nether_bricks', door: -10, windows: [[-13, 2], [-13, 4], [-10, 4]], gableWindow: [-11, 7], chimney: [-9, 26], smoke });
  CW.house(w, lights, { x0: 9, x1: 14, z0: 24, z1: 30, h: 5, frame: 'spruce_log', fill: 'cherry_planks', roof: 'dark_oak_planks', door: 10, windows: [[12, 2], [12, 4], [10, 4]], chimney: [13, 27], smoke });
  CW.house(w, lights, { x0: -13, x1: -7, z0: 40, z1: 46, h: 4, frame: 'oak_log', fill: 'mud_bricks', roof: 'spruce_planks', gable: 'side', door: -9, windows: [[-12, 2], [-11, 2]], chimney: [-12, 43], smoke });
  CW.church(w, lights, 6, 41, smoke);
  CW.tree(w, 0, 33, lights);
  lights.push([-3, 3.5, 30, .9, 7, [1, .22, .18]], [3, 4.5, 30, .9, 7, [.25, .45, 1]], [0, 7, 29, .9, 8, [1, .7, .25]], [-2.5, 9, 31, .6, 5, [.2, 1, .4]]);
  for (const [dx, dz, a, b] of [[-3, -3, 'red_wool', 'white_wool'], [-1.6, -4, 'lapis_block', 'white_wool'], [1.8, -4, 'gold_block', 'red_wool'], [3.1, -2.6, 'lime_wool', 'red_wool'], [.2, -4.6, 'red_wool', 'gold_block']]) XM.present(w, Math.floor(dx), 1, Math.floor(33 + dz), a, b, 1);
  CW.stall(w, lights, -7, 19);
  // frozen pond with a stone rim
  for (let x = 2; x <= 9; x++) for (let z = 18; z <= 24; z++) { const d = Math.hypot((x - 5.5) / 3.6, (z - 21) / 3.2); if (d < .9) w.cube(x, 0, z, VG.hash(x, z, 55) > .7 ? 'packed_ice' : 'ice', { tint: [.9, 1, 1.1] }); else if (d < 1.15) w.slab(x, 1, z, 'mossy_cobblestone'); }
  for (const [x, z] of [[-3, 10], [3, 15], [-3, 23], [3, 27], [-6, 33], [6, 33], [-5, 38]]) XM.lantern(w, x, z, lights);
  // fences with snow, small spruces and bushes
  for (const [x, z, n] of [[2, 6, 3], [-6, 16, 3], [3, 9, 4]]) for (let i = 0; i < n; i++) { CW.box(w, 'spruce_planks', x + i + .4, 1, z + .4, x + i + .6, 2.05, z + .6); CW.box(w, 'spruce_planks', x + i, 1.45, z + .45, x + i + 1, 1.62, z + .55); CW.box(w, 'snow', x + i + .38, 2.05, z + .38, x + i + .62, 2.13, z + .62); }
  for (const [x, z, h] of [[-15, 8, 7], [14, 9, 8], [-16, 18, 9], [16, 19, 8], [15, 36, 9], [-17, 34, 8], [-4, 48, 9], [4, 52, 10], [-16, 47, 9], [17, 50, 9], [13, 5, 6], [-14, 2, 6]]) XM.spruce(w, x, z, h);
  for (let i = 0; i < 230; i++) { const x = Math.round((w.rnd() - .5) * 90), z = Math.round(w.rnd() * 84 - 14); if ((Math.abs(x) < 18 && z < 50) || (Math.abs(x) < 24 && z < 4)) continue; XM.spruce(w, x, z, 6 + Math.floor(w.rnd() * 4)); }
  // small snowy firs: green tiers that stay visible from above, a snow tuft on each
  for (const [x, z] of [[-6, 4], [6, 8], [-12, 17], [12, 20], [-5, 22]]) { const cx = x + .5, cz = z + .5; CW.box(w, 'spruce_log', cx - .1, 1, cz - .1, cx + .1, 1.3, cz + .1);
    [[.5, 1.26], [.4, 1.6], [.3, 1.94], [.19, 2.28], [.09, 2.62]].forEach(([r, y], k) => { CW.box(w, 'spruce_leaves', cx - r, y, cz - r, cx + r, y + .34, cz + r, { tint: [.24, .5, .32] }); const q = r * .55; CW.box(w, 'snow', cx - q, y + .34, cz - q, cx + q, y + .39, cz + q); }); }
  // a snowman and a sled with presents in front of the houses
  { const cx = 4.3, cz = 4.6; CW.box(w, 'snow', cx - .42, 1, cz - .42, cx + .42, 1.72, cz + .42); CW.box(w, 'snow', cx - .3, 1.72, cz - .3, cx + .3, 2.24, cz + .3); CW.box(w, 'snow', cx - .24, 2.24, cz - .24, cx + .24, 2.68, cz + .24);
    CW.box(w, 'black_concrete', cx - .14, 2.48, cz - .26, cx - .07, 2.56, cz - .24); CW.box(w, 'black_concrete', cx + .07, 2.48, cz - .26, cx + .14, 2.56, cz - .24); CW.box(w, 'orange_wool', cx - .04, 2.38, cz - .46, cx + .04, 2.45, cz - .24);
    CW.box(w, 'red_wool', cx - .31, 2.18, cz - .31, cx + .31, 2.3, cz + .31); CW.box(w, 'red_wool', cx + .08, 1.82, cz - .34, cx + .2, 2.2, cz - .3); for (const y of [1.85, 2.02]) CW.box(w, 'black_concrete', cx - .04, y, cz - .32, cx + .04, y + .07, cz - .3);
    CW.box(w, 'black_concrete', cx - .25, 2.68, cz - .25, cx + .25, 2.74, cz + .25); CW.box(w, 'black_concrete', cx - .16, 2.74, cz - .16, cx + .16, 3.04, cz + .16); }
  { const x = -5.2, z = 5.6; for (const dz of [0, .62]) { CW.box(w, 'dark_oak_planks', x, 1, z + dz, x + 1.5, 1.09, z + dz + .1); CW.box(w, 'dark_oak_planks', x + 1.42, 1.09, z + dz, x + 1.5, 1.32, z + dz + .1); }
    CW.box(w, 'spruce_planks', x + .1, 1.16, z - .03, x + 1.36, 1.27, z + .75); for (const dx of [.2, 1.15]) CW.box(w, 'dark_oak_planks', x + dx, 1.09, z + .03, x + dx + .1, 1.16, z + .69);
    CW.box(w, 'red_wool', x + .2, 1.27, z + .1, x + .72, 1.72, z + .62); CW.box(w, 'gold_block', x + .42, 1.27, z + .08, x + .5, 1.74, z + .64); CW.box(w, 'lapis_block', x + .82, 1.27, z + .18, x + 1.24, 1.6, z + .56); CW.box(w, 'white_wool', x + .99, 1.27, z + .16, x + 1.07, 1.62, z + .58); }
  return { w, lights, smoke, mesh: MW.build(w, imgs, { sunny: CW.DAWN.sunny, shade: CW.DAWN.shade, lights }),
    strings: [[[-6, 5.3, 8.9], [5, 5.6, 11.9], 1.1], [[-8, 6.2, 22.8], [9, 6.2, 23.8], 1.6], [[-7.5, 6, 39.8], [-.5, 13, 33], 1.0], [[8, 6.5, 40.8], [1.5, 13, 33], 1.0]] };
};
// ---------------------------------------------------------------- inside the house
CW.room = imgs => {
  const w = new MW.World(), lights = [], B = (...a) => CW.box(w, ...a);
  for (let x = -10; x <= 12; x++) for (let z = -8; z <= 7; z++) w.cube(x, 0, z, VG.hash(x, z, 3) > .55 ? 'spruce_planks' : 'oak_planks');
  // the view behind the back wall
  for (let x = -18; x <= 20; x++) for (let z = 8; z <= 34; z++) w.cube(x, 0, z, 'snow');
  CW.house(w, lights, { x0: -10, x1: -5, z0: 17, z1: 22, h: 3, frame: 'spruce_log', fill: 'oak_planks', windows: [[-9, 2], [-7, 2]], chimney: [-6, 20] });
  for (const [x, z, h] of [[-4, 14, 7], [-12, 13, 8], [2, 18, 8], [6, 15, 7], [-1, 24, 9], [-15, 24, 9], [9, 23, 8], [-7, 30, 9], [4, 29, 9], [13, 16, 8]]) XM.spruce(w, x, z, h);
  // back wall with posts, panelling and beam
  for (let x = -9; x <= 11; x++) for (let y = 1; y <= 6; y++) w.cube(x, y, 7, [-9, -3, 3, 5, 11].includes(x) ? LOG('spruce_log') : y === 6 ? LOG('dark_oak_log') : y <= 2 ? 'dark_oak_planks' : 'spruce_planks');
  for (let y = 1; y <= 6; y++) for (let z = -5; z <= 6; z++) { w.cube(-9, y, z, y <= 2 ? 'dark_oak_planks' : 'spruce_planks'); w.cube(11, y, z, y <= 2 ? 'dark_oak_planks' : 'spruce_planks'); }
  for (let x = -9; x <= 11; x++) for (let z = 1; z <= 7; z++) w.cube(x, 7, z, 'dark_oak_planks');
  for (const z of [2.2, 5.4]) B('dark_oak_log', -8, 6.45, z, 11, 7, z + .45);
  const window2 = (x, y) => { for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { w.del(x + dx, y + dy, 7); w.box(x + dx, y + dy, 7, 'glass', [[0, 0, .5, 1, 1, .56]]); }
    B('dark_oak_planks', x - .14, y - .14, 6.86, x + 2.14, y, 7); B('dark_oak_planks', x - .14, y + 2, 6.86, x + 2.14, y + 2.14, 7); B('dark_oak_planks', x - .14, y, 6.86, x, y + 2, 7); B('dark_oak_planks', x + 2, y, 6.86, x + 2.14, y + 2, 7); B('dark_oak_planks', x + .95, y, 6.94, x + 1.05, y + 2, 7);
    B('stripped_spruce_log', x - .25, y - .26, 6.6, x + 2.25, y - .14, 7); B('snow', x, y, 7.05, x + 2, y + .12, 7.4);
    for (const [dx, hh] of [[.15, .3], [1.75, .22]]) { B('white_concrete', x + dx, y - .14, 6.68, x + dx + .1, y - .14 + hh, 6.78); B('flame', x + dx + .025, y - .14 + hh, 6.705, x + dx + .075, y - .04 + hh, 6.755, { emit: true }); }
    lights.push([x + 1, y + 1, 6.3, .6, 4.6, [.38, .5, 1]], [x + 1, y - .05, 6.4, .35, 2.4]); };
  window2(-7, 3); window2(0, 3);
  // ---- bedroom
  for (const [x, z] of [[-8, 4.6], [-5.55, 4.6], [-8, 5.65], [-5.55, 5.65]]) B('dark_oak_planks', x, 1, z, x + .15, 1.25, z + .15);
  B('white_wool', -7.98, 1.38, 4.66, -5.42, 1.58, 5.78); B('spruce_planks', -7.98, 1.22, 4.66, -5.42, 1.4, 5.8);
  B('white_wool', -7.92, 1.58, 4.82, -7.32, 1.78, 5.62);
  B('dark_oak_planks', -8.14, 1, 4.55, -7.98, 2.35, 5.88); B('dark_oak_planks', -5.42, 1, 4.55, -5.27, 1.92, 5.88);
  B('barrel_side', -5.05, 1, 6.25, -4.25, 1.9, 7); B('barrel_top', -5.08, 1.9, 6.22, -4.22, 1.98, 7);
  B('glowstone', -4.8, 2.04, 6.42, -4.48, 2.42, 6.74, { emit: true }); B('dark_oak_planks', -4.86, 1.98, 6.36, -4.42, 2.04, 6.8); B('dark_oak_planks', -4.86, 2.42, 6.36, -4.42, 2.5, 6.8);
  lights.push([-4.6, 2.5, 5.9, .9, 5.2]);
  B('bookshelf', -4.1, 3.6, 6.55, -3.1, 4.6, 7); B('stripped_spruce_log', -4.2, 3.48, 6.5, -3, 3.6, 7);
  B('gold_block', -8.04, 3.16, 6.92, -7.16, 4.44, 7); B('light_blue_wool', -7.96, 3.24, 6.9, -7.24, 4.36, 6.92); B('snow', -7.96, 3.24, 6.88, -7.24, 3.56, 6.9);
  B('dark_oak_log', -7.64, 3.5, 6.86, -7.56, 3.66, 6.88); [[.26, 3.64], [.2, 3.8], [.14, 3.96], [.08, 4.1]].forEach(([r, y]) => B('green_wool', -7.6 - r, y, 6.85, -7.6 + r, y + .17, 6.88)); B('glowstone', -7.63, 4.25, 6.85, -7.57, 4.33, 6.88, { emit: true });
  B('red_wool', -7.7, 1, 2.4, -4.7, 1.03, 4.3); B('white_wool', -7.55, 1.03, 2.55, -4.85, 1.04, 4.15); B('red_wool', -7.4, 1.04, 2.7, -5.0, 1.05, 4.0);
  // ---- kitchen
  B('spruce_planks', -.8, 1, 6.05, 3, 1.88, 7); B('smooth_stone', -.9, 1.88, 5.96, 3.1, 2, 7);
  for (let i = 0; i < 5; i++) { B('dark_oak_planks', -.8 + i * .76, 1.1, 6.02, -.77 + i * .76, 1.82, 6.05); B('gold_block', -.5 + i * .76, 1.55, 6.01, -.38 + i * .76, 1.62, 6.05); }
  B('dark_oak_planks', 1.18, 2, 6.18, 1.64, 2.32, 6.6); B('iron_block', 1.22, 2.32, 6.22, 1.6, 2.4, 6.56); B('iron_block', 1.32, 2.4, 6.3, 1.5, 2.52, 6.48);
  B('polished_blackstone', 1.88, 2, 6.55, 2.56, 3.06, 6.96); B('polished_blackstone', 1.88, 2.72, 6.14, 2.56, 3.06, 6.55); B('iron_block', 2.12, 2.56, 6.22, 2.32, 2.72, 6.36);
  B('iron_block', 1.98, 2, 6.12, 2.46, 2.05, 6.55); B('redstone_block', 2.38, 2.82, 6.11, 2.48, 2.92, 6.14, { emit: true }); B('gold_block', 2.0, 2.84, 6.12, 2.2, 2.9, 6.14); B('iron_block', 1.86, 3.06, 6.12, 2.58, 3.12, 6.98);
  B('white_wool', -.65, 2, 6.25, -.05, 2.28, 6.8); B('red_wool', -.65, 2.28, 6.25, -.05, 2.34, 6.8); for (let i = 0; i < 3; i++) B('redstone_block', -.55 + i * .18, 2.34, 6.4, -.47 + i * .18, 2.42, 6.48);
  B('stripped_spruce_log', 2.35, 4.0, 6.65, 3, 4.1, 7); for (let i = 0; i < 3; i++) B(['red_terracotta', 'cyan_terracotta', 'brown_terracotta'][i], 2.4 + i * .2, 4.1, 6.72, 2.55 + i * .2, 4.38, 6.9);
  B('glowstone', .85, 5.5, 4.75, 1.2, 5.88, 5.1, { emit: true }); B('dark_oak_planks', .8, 5.88, 4.7, 1.25, 5.96, 5.15); B('iron_chain', 1.0, 5.96, 4.9, 1.06, 7, 4.96);
  lights.push([1.0, 5.3, 4.2, .85, 7.5, [1, .74, .46]]);
  // ---- front door: bright morning behind it (the door itself moves)
  w.del(4, 1, 7); w.del(4, 2, 7); w.del(4, 3, 7); B('dawn', 4, 1, 7.85, 5, 4, 7.95, { emit: true }); B('dark_oak_planks', 3.9, 3.95, 6.85, 5.1, 4.2, 7);
  // ---- fireplace
  for (let x = 6; x <= 8; x++) for (let y = 1; y <= 3; y++) if (!(x === 7 && y <= 2)) w.cube(x, y, 6, 'bricks');
  B('black_concrete', 7, 1, 6.92, 8, 3, 7); B('dark_oak_log', 7.08, 1, 6.25, 7.92, 1.16, 6.42); B('dark_oak_log', 7.14, 1.14, 6.45, 7.86, 1.3, 6.62);
  B('stripped_spruce_log', 5.82, 4, 5.8, 9.18, 4.16, 6.4); B('bricks', 6.35, 4.16, 6.55, 8.65, 7, 7); B('cobblestone', 5.9, 1, 5.55, 9.1, 1.12, 6);
  for (const [x, c] of [[6.15, 'red_wool'], [6.62, 'green_wool'], [8.3, 'red_wool']]) { B(c, x, 3.1, 5.86, x + .26, 3.72, 5.94); B(c, x, 3.1, 5.86, x + .42, 3.32, 5.94); B('white_wool', x - .03, 3.72, 5.84, x + .29, 3.88, 5.96); }
  for (const x of [6.0, 8.85]) { B('white_concrete', x, 4.16, 6.02, x + .12, 4.55, 6.14); B('flame', x + .03, 4.55, 6.05, x + .09, 4.66, 6.11, { emit: true }); }
  for (let i = 0; i < 13; i++) { const x = 5.85 + i * .26, y = 3.96 - (i % 2) * .08; B('spruce_leaves', x, y, 5.76, x + .24, y + .16, 5.86, { tint: [.3, .6, .34] }); if (i % 3 === 1) B('redstone_block', x + .08, y + .04, 5.74, x + .16, y + .12, 5.76, { emit: true }); }
  lights.push([7.5, 1.7, 5.2, .92, 7.0, [1, .5, .18]], [6.0, 4.6, 5.6, .35, 2.4], [8.9, 4.6, 5.6, .35, 2.4]);
  B('white_wool', 6.2, 1, 3.9, 8.6, 1.025, 5.4); B('red_wool', 6.34, 1.025, 4.04, 8.46, 1.035, 5.26);
  // ---- indoor tree with ornaments and presents
  const tx = 9.75, tz = 5.55; B('spruce_log', tx - .12, 1, tz - .12, tx + .12, 1.5, tz + .12);
  [[1.05, 1.5], [.9, 1.95], [.74, 2.4], [.58, 2.85], [.42, 3.3], [.26, 3.75]].forEach(([r, y], k) => {
    B('spruce_leaves', tx - r, y, tz - r, tx + r, y + .45, tz + r, { tint: [.26, .56, .32] });
    for (let i = 0; i < 4; i++) { const x = tx - r + .12 + i * (2 * r - .24) / 3, c = ['redstone_block', 'gold_block', 'lapis_block', 'glowstone'][(i + k) % 4]; B(c, x - .07, y + .08 + (i % 2) * .14, tz - r - .07, x + .07, y + .22 + (i % 2) * .14, tz - r, { emit: c === 'glowstone' || c === 'gold_block' }); }
  });
  B('gold_block', tx - .2, 4.25, tz - .06, tx + .2, 4.4, tz + .06, { emit: true }); B('gold_block', tx - .06, 4.2, tz - .06, tx + .06, 4.6, tz + .06, { emit: true });
  lights.push([tx - .3, 2.4, tz - 1.4, .6, 3.6, [1, .3, .2]], [tx, 3.6, tz - 1.2, .6, 3.6, [1, .75, .3]], [tx - .9, 1.6, tz - 1, .4, 3, [.3, .5, 1]]);
  for (const [x, z, s, a, b] of [[8.95, 4.6, .5, 'red_wool', 'gold_block'], [9.7, 4.15, .62, 'lapis_block', 'white_wool'], [10.3, 4.8, .46, 'lime_wool', 'red_wool']]) { B(a, x - s / 2, 1, z - s / 2, x + s / 2, 1 + s * .85, z + s / 2); B(b, x - .05, 1, z - s / 2 - .02, x + .05, 1.01 + s * .85, z + s / 2 + .02); B(b, x - .14, 1 + s * .85, z - .06, x + .14, 1.07 + s * .85, z + .06); }
  return { w, lights, mesh: MW.build(w, imgs, { sunny: CW.ROOM.sunny, shade: CW.ROOM.shade, lights }), strings: [[[-8.8, 6.1, 6.9], [-3, 6.1, 6.9], .55], [[-3, 6.1, 6.9], [3, 6.1, 6.9], .55], [[5, 6.1, 6.9], [11, 6.1, 6.9], .55]] };
};
