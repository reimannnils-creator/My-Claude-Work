// world3d.js - Minecraft 3D dioramas + original mob models for the "Animating your ideas" format.
// Needs engine.js, mckit.js, mc3d.js (drawBoxes). Textures come from the episode's textures.list (IMG[name]).
// Own painted textures (textures_own/*.png) are loaded as IMG.santa_hat, IMG.present_red_side ... (path own/<name>.png).
// All model coordinates are texels (1 block = 16), y up, front = +z.  Pure functions of t.
const W3 = {};
W3.cache = {};
W3.c = (key, fn) => W3.cache[key] || (W3.cache[key] = fn());
W3.grassTop = () => W3.c('gt', () => tint(IMG.grass_top, '#79c05a'));
W3.grassSide = () => W3.c('gs', () => {
  const o = canvasOf(16, 16), g = o.getContext('2d'); g.drawImage(IMG.grass_side, 0, 0); g.drawImage(tint(IMG.grass_side_overlay, '#79c05a'), 0, 0); return o;
});
W3.leaves = () => W3.c('lv', () => tint(IMG.oak_leaves, '#5fa83a'));
W3.full = (img, extra = {}) => Object.assign({ front: { img, r: [0, 0, 16, 16] }, back: { img, r: [0, 0, 16, 16] }, right: { img, r: [0, 0, 16, 16] }, left: { img, r: [0, 0, 16, 16] }, top: { img, r: [0, 0, 16, 16] } }, extra);
// one block at grid position (gx, gy, gz); side/top = canvas or image, size = block edge in texels
W3.block = (gx, gy, gz, top, side, o = {}) => {
  const s = o.size ?? 16, ox = o.ox ?? 0, oy = o.oy ?? 0, oz = o.oz ?? 0;
  return { x0: gx * 16 + ox - s / 2 + 8, y0: gy * 16 + oy, z0: gz * 16 + oz - s / 2 + 8, w: s, h: o.h ?? s, d: s, faceTex: W3.full(side, { top: { img: top, r: [0, 0, 16, 16] } }) };
};
W3.grassBlock = (gx, gy, gz) => W3.block(gx, gy, gz, W3.grassTop(), W3.grassSide());
W3.snowBlock = (gx, gy, gz) => W3.block(gx, gy, gz, IMG.snow, IMG.grass_snow);
// flat platform (n x n), top layer + dirt below; theme 'grass' | 'snow' | 'sand' | 'lava' | 'night'
W3.platform = (n = 7, theme = 'grass') => W3.c('pf' + n + theme, () => {
  const parts = [], h = (n - 1) / 2;
  for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) {
    const gx = x - h, gz = z - h;
    if (theme === 'snow') { parts.push(W3.snowBlock(gx, -1, gz)); }
    else if (theme === 'sand') { parts.push(W3.block(gx, -1, gz, IMG.sand, IMG.sand)); }
    else if (theme === 'lava') { parts.push(W3.block(gx, -1, gz, IMG.lava, IMG.lava)); }
    else if (theme === 'cobble') { parts.push(W3.block(gx, -1, gz, IMG.cobblestone, IMG.cobblestone)); }
    else parts.push(W3.grassBlock(gx, -1, gz));
  }
  return parts;
});
// original mob models -------------------------------------------------------------------------------------------------
// opts: { x, z (texel offset), y, yaw, wob (rad), parts: extra } ; returns parts array
W3.shift = (parts, dx, dy, dz) => parts.map(p => {
  const q = Object.assign({}, p, { x0: p.x0 + dx, y0: p.y0 + dy, z0: p.z0 + dz });
  if (p.swingZ) q.swingZ = Object.assign({}, p.swingZ, { cx: p.swingZ.cx + dx, cy: p.swingZ.cy + dy });
  if (p.swingX) q.swingX = Object.assign({}, p.swingX, { cy: p.swingX.cy + dy, cz: p.swingX.cz + dz });
  return q;
});
W3.snowGolem = (o = {}) => {
  const img = IMG.snow_golem, arm = o.arm ?? .7, parts = [];
  parts.push({ x0: -6, y0: 0, z0: -6, w: 12, h: 12, d: 12, u: 0, v: 36, img });
  parts.push({ x0: -5, y0: 11, z0: -5, w: 10, h: 10, d: 10, u: 0, v: 16, img });
  parts.push({ x0: 5, y0: 17, z0: -1, w: 12, h: 2, d: 2, u: 32, v: 0, img, swingZ: { cx: 5, cy: 18, a: arm } });
  parts.push({ x0: -17, y0: 17, z0: -1, w: 12, h: 2, d: 2, u: 32, v: 0, img, swingZ: { cx: -5, cy: 18, a: -arm } });
  if (o.pumpkin !== false) {
    parts.push({ x0: -5, y0: 20, z0: -5, w: 10, h: 10, d: 10, faceTex: W3.full(IMG.pumpkin_side, { front: { img: IMG.carved_pumpkin, r: [0, 0, 16, 16] }, top: { img: IMG.pumpkin_top, r: [0, 0, 16, 16] } }) });
  } else parts.push({ x0: -4, y0: 21, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0, img });
  if (o.hatY !== undefined) parts.push(...W3.santaHat(0, o.hatY, 0, o.pumpkin === false ? 8 : 10));
  return parts;
};
// Santa hat from wool boxes (own look): brim, three red steps, pompom
W3.santaHat = (cx, y, cz, w = 8) => {
  const red = { img: IMG.red_wool, region: [0, 0, 16, 16] }, white = { img: IMG.white_wool, region: [0, 0, 16, 16] };
  const b = (x0, y0, z0, ww, h, dd, m) => Object.assign({ x0: cx + x0, y0: y + y0, z0: cz + z0, w: ww, h, d: dd }, m);
  const k = w / 8;
  return [b(-5 * k, 0, -5 * k, 10 * k, 2, 10 * k, white), b(-4 * k, 2, -4 * k, 8 * k, 3, 8 * k, red), b(-3 * k, 5, -3 * k, 6 * k, 3, 6 * k, red),
    b(-2 * k, 8, -2 * k, 4 * k, 3, 4 * k, red), b(-1 * k, 11, 0, 3 * k, 3, 3 * k, white)];
};
W3.creeper = (o = {}) => {
  const img = IMG.creeper, sw = o.swing ?? 0, parts = [];
  parts.push({ x0: -4, y0: 18, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0, img });
  parts.push({ x0: -4, y0: 6, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16, img });
  const leg = (x0, z0, a) => ({ x0, y0: 0, z0, w: 4, h: 6, d: 4, u: 0, v: 16, img, swingX: { cy: 6, cz: z0 + 2, a } });
  parts.push(leg(-4, 2, sw), leg(0, 2, -sw), leg(-4, -6, -sw), leg(0, -6, sw));
  return parts;
};
W3.enderman = (o = {}) => {
  const img = IMG.enderman, parts = [], a = o.arms ?? 0;
  parts.push({ x0: -4, y0: 38, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0, img });
  parts.push({ x0: -4, y0: 26, z0: -2, w: 8, h: 12, d: 4, u: 32, v: 16, img });
  parts.push({ x0: 4, y0: 8, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0, img, swingX: { cy: 36, cz: 0, a } });
  parts.push({ x0: -6, y0: 8, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0, img, swingX: { cy: 36, cz: 0, a } });
  parts.push({ x0: -3, y0: -4, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0, img });
  parts.push({ x0: 1, y0: -4, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0, img });
  return parts;
};
// pig: body texture is stored rotated; we build a small atlas once (w10 h8 d16 box at u0 v0)
W3.pigAtlas = () => W3.c('pigatlas', () => {
  const o = canvasOf(64, 24), g = o.getContext('2d'); g.imageSmoothingEnabled = false; const src = IMG.pig;
  const put = (sx, sy, sw, sh, dx, dy, rot) => { g.save(); g.translate(dx, dy); if (rot) { g.rotate(rot > 0 ? Math.PI / 2 : -Math.PI / 2); g.translate(rot > 0 ? 0 : -sw, rot > 0 ? -sh : 0); } g.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh); g.restore(); };
  // layout for w=10,h=8,d=16 (u0,v0): front(16,16,10,8) back(42,16,10,8) right(0,16,16,8) left(26,16,16,8) top(16,0,10,16)
  put(46, 8, 10, 8, 16, 16, 0); put(36, 8, 10, 8, 42, 16, 0);
  put(28, 16, 8, 16, 26, 16, 1); put(46, 16, 8, 16, 0, 16 + 0, -1);
  put(36, 16, 10, 16, 16, 0, 0);
  return o;
});
W3.pig = (o = {}) => {
  const img = IMG.pig, sw = o.swing ?? 0, parts = [];
  parts.push({ x0: -4, y0: 8, z0: 6, w: 8, h: 8, d: 8, u: 0, v: 0, img });
  parts.push({ x0: -2, y0: 9, z0: 14, w: 4, h: 3, d: 1, u: 16, v: 16, img });
  parts.push({ x0: -5, y0: 6, z0: -8, w: 10, h: 8, d: 16, u: 0, v: 0, img: W3.pigAtlas() });
  const leg = (x0, z0, a) => ({ x0, y0: 0, z0, w: 4, h: 6, d: 4, u: 0, v: 16, img, swingX: { cy: 6, cz: z0 + 2, a } });
  parts.push(leg(-5, 3, sw), leg(1, 3, -sw), leg(-5, -7, -sw), leg(1, -7, sw));
  if (o.antlers) { const wood = { img: IMG.oak_planks, region: [0, 0, 16, 16] }; for (const sx of [-3, 2]) { parts.push(Object.assign({ x0: sx, y0: 16, z0: 9, w: 1.5, h: 6, d: 1.5 }, wood)); parts.push(Object.assign({ x0: sx - 2, y0: 20, z0: 9, w: 5, h: 1.5, d: 1.5 }, wood)); } }
  return parts;
};
W3.tree = (gx, gz, h = 5, christmas = true) => {
  const parts = [];
  for (let i = 0; i < 2; i++) parts.push(W3.block(gx, i, gz, IMG.spruce_log_top, IMG.spruce_log));
  const leaves = christmas ? IMG.christmas_leaves : IMG.spruce_leaves;
  const rows = [[2, 2], [1, 3], [1, 4], [0, 5]];
  rows.forEach(([r, y]) => { for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) if (Math.abs(x) + Math.abs(z) <= r + (r > 0 ? 0 : 0) + (r === 2 ? 1 : 0)) parts.push(W3.block(gx + x, y - 0, gz + z, leaves, leaves)); });
  parts.push(W3.block(gx, 6, gz, IMG.gold_block, IMG.gold_block, { size: 8, oy: 0 }));
  return parts;
};
W3.present = (x, y, z, color = 'red', s = 8, rot = 0) => ({ x0: x - s / 2, y0: y, z0: z - s / 2, w: s, h: s, d: s, faceTex: W3.full(IMG['present_' + color + '_side'], { top: { img: IMG['present_' + color + '_top'], r: [0, 0, 16, 16] } }) });
// draw a diorama: camera yaw/pitch, extra parts; returns {proj}
W3.draw = (cx, cy, T, o) => {
  const parts = [...(o.platform === false ? [] : W3.platform(o.n ?? 7, o.theme ?? 'grass')), ...(o.parts || [])];
  return drawBoxes(cx, cy, T, parts, { yaw: o.yaw ?? -32, pitch: o.pitch ?? 24, scale: 1, outline: o.outline ?? .05, flash: o.flash || 0, img: IMG.stone });
};
// pixel sky with drifting clouds (2D backdrop behind a diorama)
W3.sky = (t, top = '#6fb7ff', bottom = '#cfeaff', clouds = true) => {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bottom); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (!clouds) return; ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.85)';
  [[100, 560, 260, 60], [160, 520, 160, 40], [700, 700, 300, 70], [760, 660, 180, 40], [380, 900, 240, 56]].forEach(([x, y, w, h], i) => {
    const xx = ((x + t * (14 + i * 4)) % (W + 400)) - 250; ctx.fillRect(xx, y, w, h); ctx.fillRect(xx + 30, y - h * .6, w * .6, h * .7);
  });
  ctx.restore();
};

// Frostbite (26.4 'Deep Freeze'): zombie body with overlay layers; arms/legs swing around the shoulder/hip
W3.frostbite = (o = {}) => {
  const img = o.img || IMG.frostbite, zombie = !!o.zombie, sw = o.swing ?? 0, ar = o.armR ?? -1.45, al = o.armL ?? -1.45;
  const b = (x0, y0, z0, w, h, d, u, v, extra) => Object.assign({ x0, y0, z0, w, h, d, u, v, img }, extra);
  // zombie.png has no overlay layers and no own left limbs (the game mirrors the right ones); the Frostbite has both
  const pair = (x0, y0, z0, w, h, d, u, v, u2, v2, g, extra) => zombie ? [b(x0, y0, z0, w, h, d, u, v, extra)] : [b(x0, y0, z0, w, h, d, u, v, extra), b(x0, y0, z0, w, h, d, u2, v2, Object.assign({ inflate: g }, extra))];
  return [
    ...pair(-4, 24, -4, 8, 8, 8, 0, 0, 32, 0, .5),
    ...pair(-4, 12, -2, 8, 12, 4, 16, 16, 16, 32, .25),
    ...pair(-8, 12, -2, 4, 12, 4, 40, 16, 40, 32, .25, { swingX: { cy: 22, cz: 0, a: ar } }),
    ...pair(4, 12, -2, 4, 12, 4, zombie ? 40 : 32, zombie ? 16 : 48, 48, 48, .25, { swingX: { cy: 22, cz: 0, a: al } }),
    ...pair(-4, 0, -2, 4, 12, 4, 0, 16, 0, 32, .25, { swingX: { cy: 12, cz: 0, a: sw } }),
    ...pair(0, 0, -2, 4, 12, 4, zombie ? 0 : 16, zombie ? 16 : 48, 0, 48, .25, { swingX: { cy: 12, cz: 0, a: -sw } }),
  ];
};

W3.villager = (o = {}) => {
  const img = IMG.villager, parts = [];
  parts.push({ x0: -4, y0: 24, z0: -4, w: 8, h: 10, d: 8, u: 0, v: 0, img });
  parts.push({ x0: -1, y0: 25, z0: 4, w: 2, h: 4, d: 2, u: 24, v: 0, img });
  parts.push({ x0: -4, y0: 12, z0: -3, w: 8, h: 12, d: 6, u: 16, v: 20, img });
  parts.push({ x0: -4.4, y0: 1, z0: -3.4, w: 8.8, h: 19, d: 6.8, u: 0, v: 38, img });
  parts.push({ x0: -4, y0: 15, z0: 2.5, w: 8, h: 4, d: 4, u: 44, v: 22, img });
  return parts;
};
