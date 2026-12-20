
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
  const ex = h => [...VG.tree(-9, 11, h, 'spruce', 6), ...VG.tree(10, 13, h, 'spruce', 7), ...VG.tree(-14, 18, h, 'spruce', 6), ...VG.tree(14, 22, h, 'spruce', 6), ...VG.tree(-6, 26, h, 'spruce', 7), ...VG.tree(6, 30, h, 'spruce', 6), ...VG.tree(-18, 8, h, 'spruce', 6), ...VG.tree(20, 6, h, 'spruce', 6), ...VG.tree(-3, 16, h, 'spruce', 5), ...VG.tree(4, 19, h, 'spruce', 6)];
  return { snow: VG.terrain({ top: IMG.snow, side: IMG.grass_snow, dirt: IMG.dirt, tint: [1, 1, 1], radius: 40, clear: 9, extra: ex }) };
}
const flakes = (u) => { for (let i = 0; i < 46; i++) { const x = (i * 97 + u * 40) % 1100, y = ((i * 211 + u * 260) % 1500) + 300; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x, y, 8, 8); } };
const NS = { theme: 'snow', sky: 'night' };

const draw = ideasShow({
  intro: 'a0', outro: 'z0', followLabel: 'FOLLOW + COMMENT!',
  introBg: (t) => { stage(t, Object.assign({ ents: [ent('snow', W3.snowGolem({ pumpkin: false, hatY: 29, arm: .7 + Math.sin(t * 8) * .3 }), CX, CZ, { yaw: Math.PI + .25 }), ent('snow', W3.tree(0, 0), CX - 2.6, CZ + 1.5, { scale: .5 })] }, NS)); flakes(t); },
  introHero: { x: -999, y: 0 }, introAfter: (t) => stand(IK, 'snow', SX, SZ, { face: { eyes: 'happy', mouth: 'big' }, pose: { armF: [150 + Math.sin(t * 9) * 25, 20], armB: [-30, 20] } }),
  outroBg: (t) => { stage(t, Object.assign({ ents: [ent('snow', [W3.present(0, 0, 0, 'red', 12)], CX - .3, CZ), ent('snow', [W3.present(0, 0, 0, 'green', 12)], CX + .6, CZ + .4), ent('snow', W3.snowGolem({ pumpkin: false, hatY: 29 }), CX + 1.9, CZ - .3, { yaw: Math.PI - .4 })] }, NS)); flakes(t); stand(IK, 'snow', SX, SZ, { face: { eyes: 'happy', mouth: 'big' }, pose: { armF: [150 + Math.sin(t * 9) * 20, 10], armB: [-30, 20] } }); },
  outroHero: { x: -999, y: 0 },
  title: [['ANIMATING', 9, '#ffffff'], ['YOUR CHRISTMAS', 6, '#ff4d4d'], ['MINECRAFT', 9, '#ffffff'], ['IDEAS', 12, '#2fa845']],
  outroLines: [['DROP YOUR', 9, '#ffffff'], ['IDEAS!', 16, '#ff4d4d'], ['NEXT: PART TWO', 6, '#2fa845']],
  capsText: { a0: 'Animating your Christmas Minecraft ideas!', x1: 'Snow golems should wear Santa hats.', x2: 'Creepers should explode into presents.', x3: 'Cookies should heal you.', x4: 'Reindeer should be pigs.', x5: 'Christmas trees should drop presents when you shake them.', z0: 'Drop your Christmas ideas in the comments. We animate them next!' },
  ideas: [
    { cue: 'x1', name: 'CHRISTMAS IDEA #1', text: 'Snow golems should wear Santa hats', col: '#4aa3df', bg3d: true, gag: (u, t, K) => {
      const hy = u < .6 ? 120 : u < 1.1 ? lerp(120, 29, ease.in((u - .6) / .5)) : 29 + Math.abs(Math.sin((u - 1.1) * 10)) * 5 * Math.exp(-(u - 1.1) * 3);
      stage(t, Object.assign({ ents: [ent('snow', W3.snowGolem({ pumpkin: false, hatY: hy, arm: u > 1.2 ? .9 + Math.sin(u * 12) * .35 : .6 }), CX, CZ, { yaw: Math.PI + .15, scale: 1.15 })] }, NS)); flakes(u);
      stand(K, 'snow', SX, SZ, { pose: { armF: u > 1.3 ? [150, 0] : [40, 30] }, face: u > 1.3 ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'smile' } });
      if (u > 1.5) mcText('HO HO HO!', 540, 640, { k: 11, color: '#ff4d4d', outline: true, alpha: Math.min(1, K.pop(u, 1.5)) });
    } },
    { cue: 'x2', name: 'CHRISTMAS IDEA #2', text: 'Creepers should explode into presents', col: '#e8453c', bg3d: true, gag: (u, t, K) => {
      const ex = 1.55, boom = u >= ex, cz = lerp(CZ + 3, CZ, ease.out(prog(u, 0, ex))), fl = u > .8 && Math.floor(u * 10) % 2 === 0, ents = [];
      if (!boom) ents.push(ent('snow', W3.creeper({ swing: Math.sin(u * 9) * .5 }), CX, cz, { yaw: Math.PI, scale: 1.2 + (u > .9 ? (u - .9) * .35 : 0), tint: fl ? [2.2, 2.2, 2.2] : [1, 1, 1] }));
      if (boom) for (let i = 0; i < 10; i++) { const a = i * 2.4, v = 1.4 + (i % 3) * .5, tt = u - ex, k2 = Math.min(1, tt * 1.7), px = CX + Math.cos(a) * v * k2, pz = CZ + Math.sin(a) * v * k2 * .8, py = Math.max(0, 3.2 * tt * (1.0 - tt) * 2.2); ents.push(ent('snow', [W3.present(0, 0, 0, i % 2 ? 'green' : 'red', 10)], px, pz, { dy: py, yaw: Math.PI + tt * 3 + i })); }
      stage(t, Object.assign({ ents }, NS)); flakes(u);
      if (boom && u < ex + .15) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - (u - ex) / .15) + ')'; ctx.fillRect(0, 0, W, H); }
      stand(K, 'snow', SX, SZ, { pose: boom ? { armF: [150, 0], armB: [-150, 0] } : { armF: [100, 70], armB: [-60, 70] }, face: boom ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'o' } });
    } },
    { cue: 'x3', name: 'CHRISTMAS IDEA #3', text: 'Cookies should heal you', col: '#c8923a', bg3d: true, gag: (u, t, K) => {
      stage(t, Object.assign({ ents: [] }, NS)); flakes(u); const eaten = u > 1.1, n = eaten ? Math.min(10, 3 + Math.floor((u - 1.3) / .11)) : 3;
      for (let i = 0; i < 10; i++) K.heart(540 - 5 * 78 + 10 + i * 78, 640, 10, i < n ? 1 : 0);
      if (!eaten) K.item('cookie', 640, lerp(800, 960, prog(u, 0, 1.1)) + Math.sin(u * 8) * 8, 260, .2 * Math.sin(u * 5)); else if (u < 1.35) K.item('cookie', 640, 960, 260 * (1 - (u - 1.1) / .25), 0);
      if (eaten) sparkles(560, 940, u, 3, 8, 200, '#ff7070');
      stand(K, 'snow', 0, SZ, { pose: eaten ? { armF: [150, 0], armB: [-30, 20] } : { armF: [90, 60] }, face: eaten ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'open' } });
      if (eaten && n === 10) mcText('FULL HEALTH!', 540, 770, { k: 8, color: '#d41f1f', outline: true });
    } },
    { cue: 'x4', name: 'CHRISTMAS IDEA #4', text: 'Reindeer should be pigs', col: '#f4a9b5', bg3d: true, gag: (u, t, K) => {
      const gx = lerp(-4.5, 5.0, prog(u, 0, 2.7)), sw = Math.sin(u * 12) * .6, z = CZ + .6;
      const red = { img: IMG.red_wool, region: [0, 0, 16, 16] }, wh = { img: IMG.white_wool, region: [0, 0, 16, 16] };
      const sleigh = [Object.assign({ x0: -20, y0: 3, z0: -6, w: 40, h: 8, d: 12 }, red), Object.assign({ x0: -22, y0: 11, z0: -6, w: 6, h: 8, d: 12 }, red), Object.assign({ x0: -18, y0: 0, z0: -4, w: 36, h: 2, d: 2 }, wh), Object.assign({ x0: -18, y0: 0, z0: 2, w: 36, h: 2, d: 2 }, wh), W3.present(-8, 11, 0, 'green', 7), W3.present(6, 11, 0, 'red', 7)];
      stage(t, Object.assign({ cam: { pos: [0, 2.3, -1.4], yaw: 0, pitch: .11, fov: 80 }, ents: [ent('snow', W3.pig({ antlers: true, swing: sw }), gx + 2.1, z, { yaw: Math.PI / 2, scale: 1.3 }), ent('snow', W3.pig({ antlers: true, swing: -sw }), gx + 3.3, z, { yaw: Math.PI / 2, scale: 1.3 }), ent('snow', sleigh, gx, z, { yaw: Math.PI / 2, scale: 1.3 })] }, NS)); flakes(u);
      stand(K, 'snow', SX, SZ, { pose: { armF: [150, 0], armB: [-150, 0] }, face: { eyes: 'happy', mouth: 'big' } });
      if (u > 1.4) mcText('HO HO HOG!', 540, 640, { k: 11, color: '#ffe14d', outline: true });
    } },
    { cue: 'x5', name: 'CHRISTMAS IDEA #5', text: 'Christmas trees should drop presents when you shake them', col: '#2fa845', bg3d: true, gag: (u, t, K) => {
      const shake = u > .3 && u < 2.4 ? Math.sin(u * 32) * .06 : 0, ents = [ent('snow', W3.tree(0, 0), CX + 1.0 + shake, CZ + .3, { scale: .62 })];
      for (let i = 0; i < 7; i++) { const t0 = 1.0 + i * .2; if (u < t0) continue; const a = u - t0, y = Math.max(0, 4.4 - 9.8 * a * a / 2 * 1.4), ang = i * 2.1, r = 1.1 + (i % 3) * .35; ents.push(ent('snow', [W3.present(0, 0, 0, i % 2 ? 'green' : 'red', 10)], CX + 1.0 + Math.cos(ang) * r, CZ + .3 + Math.sin(ang) * r * .7, { dy: y, yaw: Math.PI + i })); }
      stage(t, Object.assign({ ents }, NS)); flakes(u);
      stand(K, 'snow', SX, SZ, { pose: u < 2.4 ? { armF: [70 + Math.sin(u * 32) * 25, 0], armB: [-70 - Math.sin(u * 32) * 25, 0] } : { armF: [150, 0], armB: [-150, 0] }, face: u < 2.4 ? { eyes: 'dot', mouth: 'flat' } : { eyes: 'happy', mouth: 'big' } });
    } },
  ],
});
