
const HE = TL.events;
let TER = null;
const flashTex = (name) => W3.c('fl' + name, () => { const c = canvasOf(16, 16), g = c.getContext('2d'); g.drawImage(IMG[name], 0, 0); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, 0, 16, 16); return c; });
function setup() {
  if (VG.ready) return;
  const fl = [flashTex('tnt_top'), flashTex('tnt_side')];
  VG.init(VG.collect([W3.grassTop(), W3.grassSide(), W3.pigAtlas(), ...fl]));
  TER = buildTerrains();
}
const groundY = (th, x, z) => (setup(), 1) + TER[th].height(Math.floor(x), Math.floor(z));
function sky(t, kind) {
  const P = { day: ['#4f9dff', '#bfe0ff'], night: ['#070d24', '#2a3b78'], warm: ['#ff9a4d', '#ffe3b8'] }[kind || 'day'];
  const g = ctx.createLinearGradient(0, 0, 0, H * .62); g.addColorStop(0, P[0]); g.addColorStop(1, P[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (kind === 'night') { for (let i = 0; i < 70; i++) { const x = (i * 211) % 1080, y = (i * 97) % 760; ctx.fillStyle = 'rgba(255,255,255,' + (.4 + .5 * Math.abs(Math.sin(t * 2 + i))) + ')'; ctx.fillRect(x, y, 5, 5); } ctx.fillStyle = '#f4f1d6'; ctx.fillRect(820, 330, 90, 90); ctx.fillStyle = '#d6d2b0'; ctx.fillRect(840, 350, 20, 20); }
  else { ctx.fillStyle = kind === 'warm' ? '#fff2b0' : '#fff7c0'; ctx.fillRect(780, 360, 100, 100); ctx.fillStyle = 'rgba(255,255,255,.9)'; [[80, 520, 300, 62], [140, 470, 180, 44], [640, 600, 340, 70], [700, 550, 190, 46], [330, 700, 260, 56]].forEach(([x, y, w, h], i) => { const xx = ((x + t * (10 + i * 3)) % (W + 500)) - 300; ctx.fillRect(xx, y, w, h); ctx.fillRect(xx + 30, y - h * .6, w * .6, h * .7); }); }
}
function stage(t, o = {}) {
  setup(); sky(t, o.sky);
  const cam = o.cam || { pos: [Math.sin(t * .35) * .35, 2.25, -1.4], yaw: Math.sin(t * .35) * .03, pitch: .11, fov: 80 };
  VG.begin(cam, undefined, o.fog || [34, 80]); VG.draw(TER[o.theme || 'grass'].mesh, 'ter' + (o.theme || 'grass'));
  for (const m of (o.ents || [])) VG.draw(m); VG.blit();
}
function stand(K, th, wx, wz, o = {}) {
  const gy = groundY(th || 'grass', wx, wz), p0 = VG.proj(wx, gy, wz), p1 = VG.proj(wx, gy + 1.8, wz), s = (p0[1] - p0[1] + (p0[1] - p1[1])) / 250;
  ctx.save(); ctx.globalAlpha = .22; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(p0[0], p0[1], 70 * s, 18 * s, 0, 0, 7); ctx.fill(); ctx.restore();
  K.stick(Object.assign({ x: p0[0], y: p0[1] - 24 * s, s }, o)); return { p0, s };
}
const cubeParts = (top, side, size = 1) => [{ x0: -8 * size, y0: 0, z0: -8 * size, w: 16 * size, h: 16 * size, d: 16 * size, faceTex: W3.full(side, { top: { img: top, r: [0, 0, 16, 16] } }) }];
const ent = (th, parts, x, z, o = {}) => VG.parts(parts, Object.assign({ x, y: groundY(th, x, z) + (o.dy || 0), z, yaw: o.yaw ?? Math.PI }, o));
const CX = .9, CZ = 5.6, SX = -1.0, SZ = 3.7;

function buildTerrains() {
  const ex = h => [...VG.tree(-9, 11, h, 'oak', 5), ...VG.tree(10, 13, h, 'oak', 6), ...VG.tree(-14, 18, h, 'oak', 5), ...VG.tree(14, 22, h, 'oak', 5), ...VG.tree(-6, 26, h, 'oak', 6), ...VG.tree(6, 30, h, 'oak', 5), ...VG.tree(-18, 8, h, 'oak', 5), ...VG.tree(20, 6, h, 'oak', 5)];
  return { grass: VG.terrain({ top: IMG.grass_top, side: W3.grassSide(), dirt: IMG.dirt, tint: [.47, .75, .35], radius: 40, clear: 9, extra: ex }) };
}

const draw = ideasShow({
  intro: 'a0', outro: 'z0', followLabel: 'FOLLOW + COMMENT!',
  introBg: (t) => { stage(t, { ents: [ent('grass', W3.snowGolem({ arm: .7 + Math.sin(t * 8) * .3 }), CX, CZ, { yaw: Math.PI + .25 }), ent('grass', W3.creeper({ swing: Math.sin(t * 8) * .5 }), CX + 2.3, CZ - .6, { yaw: Math.PI + .3 })] }); },
  introHero: { x: -999, y: 0 },
  introAfter: (t) => stand(IK, 'grass', SX, SZ, { face: { eyes: 'happy', mouth: 'big' }, pose: { armF: [150 + Math.sin(t * 9) * 25, 20], armB: [-30, 20] } }),
  outroBg: (t) => { stage(t, { ents: [ent('grass', cubeParts(IMG.lapis_block, IMG.lapis_block), CX - .6, CZ), ent('grass', cubeParts(IMG.diamond_block, IMG.diamond_block), CX + .7, CZ + .3), ent('grass', W3.snowGolem({ pumpkin: false, hatY: 29 }), CX + 2.2, CZ - .5, { yaw: Math.PI - .4 })] }); stand(IK, 'grass', SX, SZ, { face: { eyes: 'happy', mouth: 'big' }, pose: { armF: [150 + Math.sin(t * 9) * 20, 10], armB: [-30, 20] } }); },
  outroHero: { x: -999, y: 0 },
  title: [['ANIMATING', 9, '#ffffff'], ['YOUR BEST', 8, '#ffe14d'], ['MINECRAFT', 9, '#ffffff'], ['IDEAS #1', 12, '#ff6a3d']],
  outroLines: [['DROP YOUR', 9, '#ffffff'], ['IDEAS!', 16, '#ff6a3d'], ['NEXT: CHRISTMAS', 6, '#2fa845']],
  capsText: { a0: 'Animating your best Minecraft ideas!', i1: 'Use creative mode and a netherite pickaxe!', i2: 'Add a mod and use an orbital strike cannon!', i3: 'TNT! A lot of TNT!', i4: "The fastest pickaxe is gold. But it's the weakest.", i5: 'Bro... what about netherite?', i6: 'Why is iron B, and wood F, and gold better?', i7: 'Diamond or lapis?', i8: 'Copper wins, then emerald!', z0: 'Drop your ideas in the comments. Next up: the Christmas edition!' },
  ideas: [
    { cue: 'i1', name: '@doorsforever12', text: 'use creative mode and give urself a netherite pickaxe and get enchantments to it', bg3d: true, gag: (u, t, K) => {
      const gone = u > 1.9; stage(t, { ents: gone ? [] : [ent('grass', cubeParts(IMG.bedrock, IMG.bedrock), CX, CZ)] });
      const p = VG.proj(CX, 1.5, CZ), sw = Math.sin(u * 14);
      if (!gone) K.item('npick', p[0] - 130 + sw * 20, p[1] - 70 - Math.abs(sw) * 40, 230, -.7 + sw * .45);
      if (!gone && u > .4) sparkles(p[0], p[1], u, 3, 7, 130, '#ffffff'); if (gone) blast(p[0], p[1], 1.9, u, [tex('bedrock', 50)], 5);
      stand(K, 'grass', SX, SZ, { pose: { armF: [110 + sw * 25, 10] }, face: gone ? { eyes: 'happy', mouth: 'big' } : { eyes: 'flat', mouth: 'flat' } });
      mcText(gone ? 'BROKEN!' : 'CREATIVE MODE', 540, 640, { k: 10, color: gone ? '#7CFF6B' : '#ffe14d', outline: true });
    } },
    { cue: 'i2', name: '@cynthiakaley7370', text: 'add a mod and use an a orbital strike cannon', bg3d: true, gag: (u, t, K) => {
      const gone = u > 1.5; stage(t, { sky: u > 1.5 && u < 1.7 ? 'warm' : 'day', ents: gone ? [] : [ent('grass', cubeParts(IMG.bedrock, IMG.bedrock), CX, CZ)] }); const p = VG.proj(CX, 1.5, CZ);
      if (u > .5 && u < 1.5) { const k = prog(u, .5, 1.5); ctx.fillStyle = 'rgba(255,60,60,' + (.4 + .5 * k) + ')'; ctx.fillRect(p[0] - 14 - k * 20, 0, 28 + k * 40, p[1]); ctx.fillStyle = '#fff'; ctx.fillRect(p[0] - 5, 0, 10 + k * 14, p[1]); }
      if (gone) { if (u < 1.75) { ctx.fillStyle = 'rgba(255,255,255,' + (1.75 - u) * 3 + ')'; ctx.fillRect(0, 0, W, H); } blast(p[0], p[1], 1.5, u, [tex('bedrock', 50)], 9); }
      stand(K, 'grass', SX, SZ, { pose: { armF: gone ? [30, 30] : [150, 0], armB: gone ? [-30, 20] : [-150, 0] }, face: gone ? { eyes: 'x', mouth: 'o' } : { eyes: 'wide', mouth: 'o' } });
      mcText('ORBITAL STRIKE', 540, 640, { k: 9, color: '#ff5a4a', outline: true, alpha: u > .5 ? 1 : 0 });
    } },
    { cue: 'i3', name: '@Tessjami20', text: 'TNT but you have to put a lot', bg3d: true, gag: (u, t, K) => {
      const pos = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [1, 0, 1], [-1, 0, -1], [1, 0, -1], [-1, 0, 1], [0, 1, 1], [0, 1, -1]], n = Math.min(pos.length, 1 + Math.floor(u / .16)), boom = u > 2.0;
      const ents = boom ? [] : pos.slice(0, n).map((q, i) => { const fl = Math.floor((u + i * .1) * 6) % 2 === 0 && u > 1; return ent('grass', cubeParts(fl ? flashTex('tnt_top') : IMG.tnt_top, fl ? flashTex('tnt_side') : IMG.tnt_side), CX + q[0], CZ + q[2], { dy: q[1] }); });
      stage(t, { ents }); const p = VG.proj(CX, 1.5, CZ);
      if (boom) { if (u < 2.2) { ctx.fillStyle = 'rgba(255,200,80,' + (2.2 - u) * 4 + ')'; ctx.fillRect(0, 0, W, H); } blast(p[0], p[1], 2.0, u, [tex('tnt_side', 50)], 6); blast(p[0] - 160, p[1] + 20, 2.05, u, [tex('tnt_side', 50)], 7); blast(p[0] + 160, p[1] + 30, 2.1, u, [tex('tnt_side', 50)], 8); mcText('LAG!!', 540, 700, { k: 16, color: '#ff5a4a', outline: true }); }
      stand(K, 'grass', SX, SZ, { pose: { armF: [150, 90], armB: [-150, -90] }, face: boom ? { eyes: 'x', mouth: 'o' } : { eyes: 'wide', mouth: 'o', look: Math.sin(u * 12) * 5 } });
      if (!boom) mcText('FPS: ' + Math.max(2, 60 - n * 5), 540, 640, { k: 8, color: '#ffe14d', outline: true });
    } },
    { cue: 'i4', name: '@Liv3rLov3r', text: "Fastest pickaxe is gold but it's the weakest", bg3d: true, gag: (u, t, K) => {
      const al = [u < .55, u < .95, u < 1.35], xs = [-1, 0, 1]; stage(t, { ents: xs.map((dx, i) => al[i] ? ent('grass', cubeParts(IMG.stone, IMG.stone), CX + dx * 1.05, CZ) : null).filter(Boolean) });
      [.55, .95, 1.35].forEach((t0, i) => { const p = VG.proj(CX + xs[i] * 1.05, 1.5, CZ); if (u >= t0) blast(p[0], p[1], t0, u, [tex('stone', 50)], 3 + i); });
      const broke = u > 1.8, sw = Math.sin(u * 30), px = 540, py = 600;
      if (!broke) K.item('gpick', px + sw * 14, py + Math.abs(sw) * 40, 250, -.5 + sw * .5); else for (let i = 0; i < 5; i++) K.item('gold_ingot', px + (i - 2) * 70 * (u - 1.8) * 3, py + 200 * (u - 1.8) * (u - 1.8) * 6 - 120 * (u - 1.8), 60, i * 2 + u * 10, Math.max(0, 1 - (u - 1.8) * 1.4));
      K.px(px - 80, py + 160, 160, 14, '#000'); K.px(px - 78, py + 162, Math.max(0, 156 * (1 - u / 1.8)), 10, u < 1.1 ? '#58d65a' : '#e8453c');
      stand(K, 'grass', SX, SZ, { pose: { armF: broke ? [30, 30] : [110, 10] }, face: broke ? { eyes: 'x', mouth: 'frown' } : { eyes: 'happy', mouth: 'big' } });
      mcText(broke ? 'WEAKEST' : 'FASTEST', 540, 800, { k: 12, color: broke ? '#ff5a4a' : '#ffd60a', outline: true });
    } },
    { cue: 'i5', name: '@totallybananadude', text: 'Bro... what about netherite', bg3d: true, gag: (u, t, K) => {
      stage(t, { sky: 'night', ents: [ent('grass', cubeParts(IMG.netherite_block, IMG.netherite_block), CX, CZ, { dy: .15 + Math.sin(u * 4) * .08, yaw: Math.PI + u * 1.2 })] }); const p = VG.proj(CX, 2.3, CZ);
      sparkles(p[0], p[1], u, 5, 10, 170, '#c58bff'); K.item('npick', p[0], p[1] - 190 - Math.sin(u * 3) * 14, 250, Math.sin(u * 2) * .3);
      stand(K, 'grass', SX, SZ, { pose: { armF: [70, 40], armB: [-70, -40] }, face: { eyes: 'flat', mouth: 'flat' } });
      mcText('NETHERITE', 540, 640, { k: 12, color: '#c58bff', outline: true, alpha: Math.min(1, K.pop(u, .6)) });
    } },
    { cue: 'i6', name: '@sans_the_skeleton0', text: 'Why is IRON B. and Wood F AND GOLD IS BETTER??', bg3d: true, gag: (u, t, K) => {
      stage(t, {}); const rows = [['S', '#ff6b6b'], ['A', '#ffa94d'], ['B', '#ffe066'], ['C', '#8ce99a'], ['F', '#74c0fc']];
      rows.forEach(([l, c], i) => { const y = 520 + i * 130; K.px(110, y, 860, 118, 'rgba(30,30,30,.92)'); K.px(110, y, 118, 118, c); mcText(l, 169, y + 59, { k: 11, color: '#111', shadow: false }); });
      const put = (n, row, t0, x) => { if (u >= t0) K.item(n, x, 520 + row * 130 + 59 + (u < t0 + .3 ? -(1 - (u - t0) / .3) * 60 : 0), 90); };
      put('gold_ingot', 1, .5, 330); put('iron_ingot', 2, .9, 330); put('wpick', 4, 1.3, 330);
      if (u > 2.0) { mcText('?!', 700, 650, { k: 14, color: '#ff5a4a', outline: true }); mcText('??', 700, 910, { k: 14, color: '#ff5a4a', outline: true }); }
      stand(K, 'grass', 1.6, SZ, { dir: -1, pose: { armF: u > 1.6 ? [170, 80 + Math.sin(u * 10) * 20] : [40, 30] }, face: { eyes: 'wide', mouth: 'o' } });
    } },
    { cue: 'i7', name: '@Airbus67', text: 'Diamond or lapis', bg3d: true, gag: (u, t, K) => {
      const a = Math.sin(u * 5) * .06, big = u > 2.0, sw = u > 1.0 && u < 2.0, sz = big ? 1.5 : 1, xA = sw ? 2.2 : .5, xB = sw ? .5 : 2.2;
      stage(t, { ents: [ent('grass', cubeParts(IMG.diamond_block, IMG.diamond_block, sz), xA, CZ, { dy: .1 + a, yaw: Math.PI + u }), ent('grass', cubeParts(IMG.lapis_block, IMG.lapis_block, sz), xB, CZ, { dy: .1 - a, yaw: Math.PI - u })] });
      stand(K, 'grass', SX, SZ, { pose: { armF: [100, 10], armB: [-100, -10] }, face: big ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'o', look: Math.sin(u * 5) * 8 } });
      if (big) mcText('BOTH!', 540, 640, { k: 14, color: '#ffffff', outline: true, alpha: Math.min(1, K.pop(u, 2.0)) });
    } },
    { cue: 'i8', name: '@jianbaggay', text: 'Hello copper wins then emerald', bg3d: true, gag: (u, t, K) => {
      const ents = []; for (let i = 0; i < 3; i++) ents.push(ent('grass', cubeParts(IMG.copper_block, IMG.copper_block), CX, CZ, { dy: i })); for (let i = 0; i < 2; i++) ents.push(ent('grass', cubeParts(IMG.emerald_block, IMG.emerald_block), CX - 1.05, CZ, { dy: i })); ents.push(ent('grass', cubeParts(IMG.stone, IMG.stone), CX + 1.05, CZ));
      stage(t, { sky: 'warm', ents }); const p1 = VG.proj(CX, 4.4, CZ), p2 = VG.proj(CX - 1.05, 3.4, CZ);
      mcText('1', p1[0], p1[1], { k: 14, color: '#ffd60a', outline: true }); mcText('2', p2[0], p2[1], { k: 12, color: '#e8e8e8', outline: true });
      for (let i = 0; i < 30; i++) { const x = (i * 83) % 1080, y = ((i * 191 + u * 500) % 1500) + 300; K.px(x, y, 14, 14, ['#ff5a4a', '#ffd60a', '#58d65a', '#4aa3df'][i % 4]); }
      stand(K, 'grass', SX, SZ, { pose: { armF: [160, 10 + Math.sin(u * 12) * 20], armB: [-160, -10] }, face: { eyes: 'happy', mouth: 'big' } });
    } },
  ],
});
