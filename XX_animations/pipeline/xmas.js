// xmas.js - a snowy Christmas Eve in the Minecraft voxel world (mcworld.js + motion.js) plus helpers for the 3D shorts.
// Needs engine.js, mckit.js, world3d.js, voxelgl.js, motion.js, mcworld.js.  Ground surface is y = 1, camera looks along +z.
const XM = { GY: 1 };
XM.NIGHT = { sunny: [.74, .80, 1.02], shade: [.50, .58, .88] };

// ---------------------------------------------------------------- world parts
XM.ground = (w, x0, x1, z0, z1, pathX) => {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const h = MW.height(x, z), low = Math.min(h, MW.height(x - 1, z), MW.height(x + 1, z), MW.height(x, z - 1), MW.height(x, z + 1));
    const onPath = pathX && Math.abs(x - pathX(z)) <= 1 && z < 14 && (x === pathX(z) || VG.hash(x, z, 31) > .35) && VG.hash(x, z, 37) > .22;
    w.cube(x, h, z, onPath ? { top: 'dirt_path_top', side: 'dirt', bottom: 'dirt' } : { top: 'snow', side: 'grass_snow', bottom: 'dirt' });
    for (let y = Math.min(low, h - 1); y < h; y++) w.cube(x, y, z, 'dirt');
  }
};
XM.snowCap = (w, x, y, z, k = 1) => { if (!w.get(x, y + 1, z) && VG.hash(x * 3 + y, z * 7 - y, 71) < k) w.deco(x, y + 1, z, 'snow', [0, 0, 0, 1, .13, 1]); };
XM.spruce = (w, x, z, h) => {
  const y0 = MW.height(x, z) + 1, leaves = [];
  const L = (dx, dy, dz) => { if (!w.get(x + dx, y0 + dy, z + dz)) { w.cube(x + dx, y0 + dy, z + dz, 'spruce_leaves', { tint: [.30, .50, .34] }); leaves.push([x + dx, y0 + dy, z + dz]); } };
  for (let i = 0; i < h; i++) w.cube(x, y0 + i, z, { top: 'spruce_log_top', side: 'spruce_log', bottom: 'spruce_log_top' });
  for (const [dy, r] of [[h - 5, 3], [h - 4, 2], [h - 3, 2], [h - 2, 1], [h - 1, 2], [h, 1], [h + 1, 0]]) if (dy >= 1) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.abs(dx) + Math.abs(dz) <= r + (r > 1 ? 1 : 0)) L(dx, dy, dz);
  for (const [a, b, c] of leaves) XM.snowCap(w, a, b, c, .85);
};
// the big decorated tree; pushes warm light sources into lights[]
XM.christmasTree = (w, x, z, lights) => {
  const y0 = MW.height(x, z) + 1, leaves = [], radii = [4.3, 3.3, 3.6, 2.6, 2.8, 1.9, 2.0, 1.2, .9, 0];
  w.cube(x, y0, z, { top: 'spruce_log_top', side: 'spruce_log', bottom: 'spruce_log_top' }); w.cube(x, y0 + 1, z, { top: 'spruce_log_top', side: 'spruce_log', bottom: 'spruce_log_top' });
  radii.forEach((r, i) => { const y = y0 + 2 + i; for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) if (Math.hypot(dx, dz) <= r + .15) { w.cube(x + dx, y, z + dz, 'spruce_leaves', { tint: [.24, .52, .30] }); leaves.push([x + dx, y, z + dz]); } });
  for (const [a, b, c] of leaves) XM.snowCap(w, a, b, c, .55);
  const COL = ['red_wool', 'gold_block', 'red_wool', 'lapis_block', 'gold_block', 'white_wool'];
  leaves.forEach(([a, b, c]) => {
    if (w.get(a, b, c - 1)) return; const r = VG.hash(a * 11 + b, b * 5 + c, 82);
    if (r < .24) w.deco(a, b, c - 1, COL[Math.floor(VG.hash(a, b, 83) * COL.length)], [.28, .2, .7, .72, .66, 1.0], { tint: [1.1, 1.1, 1.1] });
    else if (r < .44) { w.deco(a, b, c - 1, 'glowstone', [.38, .38, .84, .62, .62, 1.0], { emit: true }); if (r < .34) lights.push([a + .5, b + .5, c - .3, .28, 2.4]); }
  });
  const sy = y0 + 2 + radii.length;
  w.deco(x, sy, z, 'glowstone', [.2, .25, .3, .8, .85, .7], { emit: true }); w.deco(x, sy, z, 'gold_block', [-.15, .45, .4, 1.15, .65, .6], { emit: true }); w.deco(x, sy, z, 'gold_block', [.4, -.1, .4, .6, 1.3, .6], { emit: true });
  lights.push([x + .5, sy + .5, z - .4, 1.0, 6]);
  lights.push([x + .5, y0 + 3, z - 4.2, .55, 6]);
  return { star: [x + .5, sy + .5, z + .5] };
};
XM.present = (w, x, y, z, a = 'red_wool', b = 'white_wool', size = 1) => {
  const s = .38 * size;
  w.deco(x, y, z, a, [.5 - s, 0, .5 - s, .5 + s, 1.7 * s, .5 + s]);
  w.deco(x, y, z, b, [.5 - .06, 0, .5 - s - .02, .5 + .06, 1.72 * s, .5 + s + .02]); w.deco(x, y, z, b, [.5 - s - .02, 0, .5 - .06, .5 + s + .02, 1.72 * s, .5 + .06]);
  w.deco(x, y, z, b, [.5 - .18, 1.7 * s, .5 - .09, .5 + .18, 1.7 * s + .14, .5 + .09]);
};
XM.lantern = (w, x, z, lights, h = 2) => {
  for (let y = 1; y <= h; y++) w.box(x, y, z, 'dark_oak_log', [[.38, 0, .38, .62, 1, .62]]);
  w.box(x, h + 1, z, 'glowstone', [[.24, 0, .24, .76, .52, .76]], { emit: true }); w.deco(x, h + 1, z, 'dark_oak_planks', [.14, .52, .14, .86, .66, .86]); w.deco(x, h + 1, z, 'snow', [.14, .66, .14, .86, .76, .86]);
  lights.push([x + .5, h + 1.3, z + .5, .95, 5.5]);
};
XM.cabin = (w, cx, cz, lights) => {
  const log = { top: 'spruce_log_top', side: 'spruce_log', bottom: 'spruce_log_top' };
  for (let x = cx - 3; x <= cx + 3; x++) for (let z = cz; z <= cz + 4; z++) if (x === cx - 3 || x === cx + 3 || z === cz || z === cz + 4) for (let y = 1; y <= 3; y++) w.cube(x, y, z, log);
  for (const y of [1, 2]) w.cube(cx, y, cz, 'dark_oak_planks');
  w.deco(cx, 1, cz - 1, 'gold_block', [.72, .85, .92, .84, .97, 1.0]);
  for (const x of [cx - 2, cx + 2]) { w.cube(x, 2, cz, 'glowstone', { emit: true }); w.deco(x, 2, cz - 1, 'dark_oak_log', [.45, 0, .94, .55, 1, 1.0]); w.deco(x, 2, cz - 1, 'dark_oak_log', [0, .45, .94, 1, .55, 1.0]); lights.push([x + .5, 2.5, cz - .7, .8, 4.5]); }
  for (let k = 0; k <= 3; k++) {
    const y = 4 + k;
    for (let z = cz - 1; z <= cz + 5; z++) { w.stair(cx - 4 + k, y, z, 'spruce_planks', 'e'); w.stair(cx + 4 - k, y, z, 'spruce_planks', 'w'); XM.snowCap(w, cx - 4 + k, y, z, 1); XM.snowCap(w, cx + 4 - k, y, z, 1); }
    for (let x = cx - 3 + k; x <= cx + 3 - k; x++) { w.cube(x, y, cz, 'spruce_planks'); w.cube(x, y, cz + 4, 'spruce_planks'); }
  }
  w.cube(cx, 5, cz, 'glowstone', { emit: true });
  for (let z = cz - 1; z <= cz + 5; z++) { w.slab(cx, 8, z, 'dark_oak_planks'); XM.snowCap(w, cx, 8, z, 1); }
  for (let y = 4; y <= 8; y++) w.cube(cx + 2, y, cz + 2, 'cobblestone');
  return { smoke: [cx + 2.5, 9.2, cz + 2.5] };
};
// ---------------------------------------------------------------- world assembly
XM.build = (cfg = {}) => {
  const frame = n => { const c = canvasOf(16, 16); c.getContext('2d').drawImage(IMG[n], 0, 0); return c; };
  const imgs = Object.assign({}, IMG, { grass_side: IMG.grass_snow });
  VG.init(Object.values(imgs).filter(i => i && i.width && i.width <= 64 && i.height <= 64));
  const w = new MW.World(), lights = [], pathX = cfg.pathX || (z => 0), info = {};
  XM.ground(w, -40, 40, -14, 60, cfg.path === false ? null : pathX);
  if (cfg.tree) info.tree = XM.christmasTree(w, cfg.tree[0], cfg.tree[1], lights);
  if (cfg.cabin) info.cabin = XM.cabin(w, cfg.cabin[0], cfg.cabin[1], lights);
  for (const [x, z] of cfg.lanterns || []) XM.lantern(w, x, z, lights);
  for (const p of cfg.presents || []) XM.present(w, ...p);
  for (const [x, z, h] of cfg.trees || []) XM.spruce(w, x, z, h);
  for (let i = 0; i < (cfg.forest ?? 120); i++) { const x = Math.round((w.rnd() - .5) * 78), z = Math.round(25 + w.rnd() * 34); if (cfg.tree && Math.hypot(x - cfg.tree[0], z - cfg.tree[1]) < 9) continue; XM.spruce(w, x, z, 5 + Math.floor(w.rnd() * 5)); }
  for (const [x, z] of cfg.bushes || []) { const y = MW.height(x, z) + 1; w.cube(x, y, z, 'spruce_leaves', { tint: [.3, .48, .34] }); XM.snowCap(w, x, y, z, 1); }
  if (cfg.extra) cfg.extra(w, lights);
  info.mesh = MW.build(w, imgs, { sunny: XM.NIGHT.sunny, shade: XM.NIGHT.shade, lights });
  info.lights = lights;
  return info;
};
// ---------------------------------------------------------------- drawing
XM.sky = (t) => {
  const g = ctx.createLinearGradient(0, 0, 0, H * .66); g.addColorStop(0, '#0a1136'); g.addColorStop(.42, '#24307a'); g.addColorStop(.74, '#7b5396'); g.addColorStop(1, '#e79a82'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(17); for (let i = 0; i < 130; i++) { const x = r() * W, y = r() * H * .36, s = 3 + Math.floor(r() * 3) * 2, tw = .55 + .45 * Math.sin(t * (1.5 + r() * 3) + r() * 7); ctx.fillStyle = 'rgba(255,255,255,' + tw * (1 - y / (H * .42)) + ')'; ctx.fillRect(x, y, s, s); }
  ctx.fillStyle = '#eef0d8'; ctx.fillRect(850, 120, 110, 110); ctx.fillStyle = '#cfd3bd'; for (const [x, y] of [[870, 140], [920, 170], [885, 200], [930, 130]]) ctx.fillRect(x, y, 22, 22);
};
XM.world3 = (world, t, cam, objs) => { XM.sky(t); VG.begin(cam, undefined, [42, 92]); VG.draw(world.mesh, world.key || 'xm'); if (objs) objs(); VG.blit(); };
XM.shadow = (x, z, r, a = .3) => { const p = VG.proj(x, XM.GY + .01, z), q = VG.proj(x + r, XM.GY, z), rr = Math.abs(q[0] - p[0]); ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#0c1440'; ctx.beginPath(); ctx.ellipse(p[0], p[1], rr, rr * .24, 0, 0, 7); ctx.fill(); ctx.restore(); };
XM.hat = (J, s, d = 1) => {
  const x = J.hd[0], y = J.hd[1], r = L.head * s;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - r * .9, y - r * .62); ctx.quadraticCurveTo(x - d * r * .15, y - r * 2.2, x - d * r * 1.45, y - r * 1.45); ctx.quadraticCurveTo(x - d * r * .55, y - r * 1.55, x + r * .86, y - r * .66); ctx.closePath();
  ctx.fillStyle = '#d7262b'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6 * s; ctx.stroke(); ctx.fill();
  ctx.strokeStyle = '#111'; ctx.lineWidth = r * .46 + 5 * s; ctx.beginPath(); ctx.moveTo(x - r * .9, y - r * .6); ctx.quadraticCurveTo(x, y - r * 1.05, x + r * .9, y - r * .62); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = r * .42; ctx.stroke();
  ctx.beginPath(); ctx.arc(x - d * r * 1.5, y - r * 1.38, r * .3, 0, 7); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 4 * s; ctx.stroke(); ctx.fill();
  ctx.restore();
};
XM.man = (x, z, o = {}) => {
  const gy = XM.GY + (o.lift || 0), p0 = VG.proj(x, gy, z), p1 = VG.proj(x, gy + 1.8 * (o.size || 1), z), s = (p0[1] - p1[1]) / 250;
  if (o.shadow !== false) XM.shadow(x, z, .36 * (o.size || 1));
  ctx.save(); if (o.fall) { ctx.translate(p0[0], p0[1]); ctx.rotate(-Math.PI / 2 * o.fall); ctx.translate(-p0[0], -p0[1] - 14 * s * o.fall); }
  const J = whiteStick({ x: p0[0], y: p0[1] - 5 * s, s, dir: o.dir || 1, faceColor: '#111', color: o.color || '#fff', headFill: o.color || '#fff', pose: o.pose || Motion.idle(o.t || 0), face: o.face || {} });
  if (o.hat !== false) XM.hat(J, s, o.dir || 1);
  ctx.restore();
  return { J, s, p0 };
};
XM.pose = (t, o) => Object.assign(Motion.idle(t), o);
XM.mix = (a, b, k) => { const o = {}; for (const key in a) o[key] = Motion.mix(a[key], b[key] === undefined ? a[key] : b[key], clamp(k)); return o; };
XM.walk = (u, t, x0, x1, t0 = 0, t1 = .95) => {
  const m = Motion.travel(u, t0, t1, .25), x = lerp(x0, x1, m.p), cyc = 1.8 * (L.thigh + L.shin) / 250 * 1.8;
  return { x, amt: m.amt, pose: Motion.move(t, Math.abs(x - x0) / cyc, m.amt) };
};
XM.talk = (t, cueId) => { const sp = TL.cues[cueId] && TL.cues[cueId].speech; return sp && t >= sp[0] && t <= sp[1] ? (Math.floor(t * 9) % 2 ? 'open' : 'o') : null; };
XM.item = (name, x, y, size, rot = 0) => { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(x, y); ctx.rotate(rot); const s = Math.max(16, Math.round(size / 16) * 16); ctx.drawImage(tex(name, s), -size / 2, -size / 2, size, size); ctx.restore(); };
// textured cube in the world (centre, edge length e, rotation in the screen plane)
XM.cubeMesh = (img, x, y, z, e, a = 0, tint) => VG.parts([{ x0: -8, y0: -8, z0: -8, w: 16, h: 16, d: 16, img, region: [0, 0, 16, 16], swingZ: { cx: 0, cy: 0, a } }], { x, y, z, scale: e, yaw: 0, tint });
XM.cube = (img, x, y, z, e, a = 0, tint) => VG.draw(XM.cubeMesh(img, x, y, z, e, a, tint));
XM.glow = (x, y, r, col, a) => { const g = ctx.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); };
XM.lightGlows = (world, t) => { ctx.save(); ctx.globalCompositeOperation = 'lighter'; world.lights.forEach(([x, y, z, str, rad], i) => { if (str < .5 || z < VG.cam.pos[2] + 2) return; const p = VG.proj(x, y, z); if (p[2] <= 0) return; XM.glow(p[0], p[1], 520 * str / Math.max(3, p[2]) * (1 + .06 * Math.sin(t * 7 + i)), 'rgba(255,170,70,A)', .42); }); ctx.restore(); };
XM.snow = (t, amount = 1) => {
  for (const [seed, n, size, speed, alpha] of [[3, 110, 5, 70, .65], [8, 45, 9, 130, .85], [12, 10, 17, 230, .55]]) {
    const r = rng(seed); ctx.fillStyle = 'rgba(255,255,255,' + alpha * amount + ')';
    for (let i = 0; i < n; i++) { const x = r() * (W + 200) - 100, y0 = r() * H, v = speed * (.7 + r() * .6), sz = size * (.6 + r() * .8); ctx.fillRect(x + Math.sin(t * (.8 + r()) + i) * 34, (y0 + t * v) % (H + 40) - 20, sz, sz); }
  }
};
XM.burst = (x, y, a, n, spread, up, cols, size = 20) => { if (a < 0 || a > 1) return; const r = rng(n * 7 + 3); for (let i = 0; i < n; i++) { const vx = (r() - .5) * 2 * spread, vy = -(.35 + r() * .65) * up, s = size * (.5 + r() * .8) * (1 - a * .6); ctx.fillStyle = cols[i % cols.length]; ctx.globalAlpha = 1 - a * a; ctx.fillRect(x + vx * a - s / 2, y + vy * a + up * 1.1 * a * a - s / 2, s, s); } ctx.globalAlpha = 1; };
XM.card = (u, name, text, col, y0 = 300) => {
  const k = ease.outBack(prog(u, 0, .35)), y = y0 - (1 - k) * 520;
  ctx.save(); ctx.translate(540, y); ctx.font = '700 48px sans-serif';
  const lines = []; let cur = ''; for (const q of text.split(' ')) { if (ctx.measureText(cur + ' ' + q).width > 740 && cur) { lines.push(cur); cur = q; } else cur = cur ? cur + ' ' + q : q; } lines.push(cur);
  const h = 130 + lines.length * 56;
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; ctx.fillStyle = '#fff'; roundRect(-460, -96, 920, h, 34); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-378, -22, 46, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 48px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((name.replace('@', '')[0] || '?').toUpperCase(), -378, -20);
  ctx.textAlign = 'left'; ctx.fillStyle = '#777'; ctx.font = '600 34px sans-serif'; ctx.fillText(name, -308, -54); ctx.fillStyle = '#111'; ctx.font = '700 48px sans-serif';
  lines.forEach((l, j) => ctx.fillText(l, -308, 0 + j * 56));
  ctx.restore();
};
XM.tag = (txt, y, col, a, k = 6) => { if (a <= 0) return; mcText(txt, 540, y, { k, color: col, outline: true, alpha: Math.min(1, a) }); };
XM.bubble = (x, y, text, k = 1) => bubble(Array.isArray(text) ? text : [text], x, y, k);
XM.flash = (t, c, len = .13) => { const a = Math.abs(t - c); if (a < len) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - a / len) * .9 + ')'; ctx.fillRect(0, 0, W, H); } };
XM.mark = () => mcText('XX_ANIMATIONS', 540, 1845, { k: 4, color: '#ffffff', alpha: .7, shadow: false });
