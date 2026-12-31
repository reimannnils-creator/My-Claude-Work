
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
  const ex = h => { const L = []; for (let x = -7; x <= 8; x++) for (let z = 5; z <= 6; z++) L.push({ x, y: h(x, z), z, top: IMG.lava, side: IMG.lava });
    return [...L, ...VG.tree(-9, 11, h, 'spruce', 6), ...VG.tree(10, 13, h, 'spruce', 7), ...VG.tree(-14, 18, h, 'spruce', 6), ...VG.tree(14, 22, h, 'spruce', 6), ...VG.tree(-6, 26, h, 'spruce', 7), ...VG.tree(6, 30, h, 'spruce', 6), ...VG.tree(-18, 8, h, 'spruce', 6), ...VG.tree(20, 6, h, 'spruce', 6)]; };
  return { snow: VG.terrain({ top: IMG.snow, side: IMG.grass_snow, dirt: IMG.dirt, tint: [1, 1, 1], radius: 40, clear: 9, extra: ex }) };
}
const flakes = (u) => { for (let i = 0; i < 46; i++) { const x = (i * 97 + u * 40) % 1100, y = ((i * 211 + u * 260) % 1500) + 300; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x, y, 8, 8); } };
const NS = { theme: 'snow', sky: 'night' };

const draw = ideasShow({
  intro: 'a0', outro: 'z0', followLabel: 'FOLLOW + COMMENT!',
  introBg: (t) => { stage(t, Object.assign({ ents: [ent('snow', W3.snowGolem({ pumpkin: false, hatY: 29, arm: .7 + Math.sin(t * 8) * .3 }), CX, CZ - 1.8, { yaw: Math.PI + .25 }), ent('snow', W3.enderman(), CX + 1.7, CZ - 1.0, { yaw: Math.PI - .3, scale: .8 })] }, NS)); flakes(t); },
  introHero: { x: -999, y: 0 }, introAfter: (t) => stand(IK, 'snow', SX, SZ, { face: { eyes: 'happy', mouth: 'big' }, pose: { armF: [150 + Math.sin(t * 9) * 25, 20], armB: [-30, 20] } }),
  outroBg: (t) => { stage(t, Object.assign({ ents: [ent('snow', [W3.present(0, 0, 0, 'red', 12)], CX - .3, CZ - 1.5), ent('snow', W3.snowGolem({ pumpkin: false, hatY: 29 }), CX + 1.5, CZ - 1.6, { yaw: Math.PI - .4 })] }, NS)); flakes(t); stand(IK, 'snow', SX, SZ, { face: { eyes: 'wide', mouth: 'o' }, pose: { armF: [60, 90], armB: [-20, 20] } }); },
  outroHero: { x: -999, y: 0 },
  title: [['ANIMATING', 9, '#ffffff'], ['YOUR CHRISTMAS', 6, '#ff4d4d'], ['MINECRAFT IDEAS', 7, '#ffffff'], ['PART 2', 12, '#2fa845']],
  outroLines: [['YOUR IDEA', 9, '#ffffff'], ['NEXT?', 16, '#ff4d4d'], ['COMMENT IT!', 7, '#2fa845']],
  capsText: { a0: 'Animating your Christmas Minecraft ideas, part two!', y1: 'Frost Walker should turn lava into candy canes.', y2: 'Santa Steve should climb down chimneys.', y3: 'Hot chocolate should give Speed Two.', y4: 'You should be able to make snow angels.', y5: 'Endermen should steal your presents.', z0: 'Want to see your idea? Drop it in the comments!' },
  ideas: [
    { cue: 'y1', name: 'CHRISTMAS IDEA #6', text: 'Frost Walker should turn lava into candy canes', col: '#e8453c', bg3d: true, gag: (u, t, K) => {
      const gx = lerp(-2.3, 3.4, prog(u, .2, 2.8)), ents = [ent('snow', W3.snowGolem({ pumpkin: false, hatY: 29, arm: .9 + Math.sin(u * 9) * .4 }), gx, 5.6, { yaw: Math.PI / 2, dy: .05 + Math.abs(Math.sin(u * 9)) * .06 })];
      for (let x = -3; x <= Math.floor(gx) - 0; x++) for (const zz of [5.5, 6.5]) ents.push(VG.parts([{ x0: -8, y0: 0, z0: -8, w: 16, h: 1.5, d: 16, faceTex: W3.full(IMG.candy_block, { top: { img: IMG.candy_block, r: [0, 0, 16, 16] } }) }], { x: x + .5, y: groundY('snow', x, zz) + .01, z: zz, yaw: 0 }));
      stage(t, Object.assign({ cam: { pos: [0, 2.4, -1.2], yaw: 0, pitch: .12, fov: 80 }, ents }, NS)); flakes(u);
      stand(K, 'snow', SX, SZ, { pose: { armF: [150, 0], armB: [-150, 0] }, face: { eyes: 'happy', mouth: 'big' } });
      mcText('NO BURN!', 540, 640, { k: 11, color: '#7CFF6B', outline: true, alpha: u > 1.4 ? 1 : 0 });
    } },
    { cue: 'y2', name: 'CHRISTMAS IDEA #7', text: 'Santa Steve should climb down chimneys', col: '#a63a34', bg3d: true, gag: (u, t, K) => {
      const sink = ease.out(prog(u, .2, 1.1)), cy = groundY('snow', CX, CZ), gy = lerp(2.6, 3.5 - 1.3, sink) - 1 + 1;
      const brick = []; for (let i = 0; i < 3; i++) brick.push(ent('snow', cubeParts(IMG.bricks, IMG.bricks), CX, CZ, { dy: i }));
      const fl = u > 1.1 ? Math.sin(u * 16) * .5 : .6;
      stage(t, Object.assign({ ents: [ent('snow', W3.snowGolem({ pumpkin: false, hatY: 29, arm: 1.6 + fl }), CX, CZ, { dy: lerp(3.3, 2.1, sink), yaw: Math.PI, scale: .85 }), ...brick] }, NS)); flakes(u);
      const p = VG.proj(CX, 5.2, CZ); if (u > 1.4) K.bubble(p[0] - 40, p[1] - 90, 'HO HO NO!', 9, Math.min(1, K.pop(u, 1.4, .2)));
      stand(K, 'snow', SX, SZ, { pose: { armF: [40, 30] }, face: { eyes: 'wide', mouth: 'o' } });
      if (u > 2.0) { const q = VG.proj(CX + 1.6, 1, CZ); K.gift(q[0], q[1] - 40 - Math.abs(Math.sin((u - 2) * 8)) * 60 * Math.exp(-(u - 2) * 2), 120, '#d62828', '#ffd60a'); }
    } },
    { cue: 'y3', name: 'CHRISTMAS IDEA #8', text: 'Hot chocolate should give Speed Two', col: '#7a4422', bg3d: true, gag: (u, t, K) => {
      stage(t, Object.assign({ ents: [] }, NS)); flakes(u); const drink = u > 1.0, run = u > 1.4, wx = run ? Math.sin(u * 13) * 1.7 : 0;
      if (!drink) { K.item('hot_chocolate', 640, 860 + Math.sin(u * 4) * 10, 330, 0); }
      if (run) for (let i = 0; i < 14; i++) K.px(((i * 173 - u * 1500) % 1300 + 1300) % 1300 - 100, 700 + i * 55, 240, 8, 'rgba(120,200,255,.6)');
      stand(K, 'snow', wx, SZ + 1, { pose: run ? { lean: 20, armF: [-40, 0], armB: [-120, 0], legF: [Math.sin(u * 30) * 40, 0], legB: [-Math.sin(u * 30) * 40, 0] } : { armF: drink ? [150, 0] : [90, 40] }, dir: run && Math.cos(u * 13) < 0 ? -1 : 1, face: run ? { eyes: 'wide', mouth: 'big' } : { eyes: 'happy', mouth: 'big' } });
      if (run) mcText('SPEED II', 540, 680, { k: 14, color: '#2a9dff', outline: true, alpha: Math.min(1, K.pop(u, 1.4)) });
    } },
    { cue: 'y4', name: 'CHRISTMAS IDEA #9', text: 'You should be able to make snow angels', col: '#6fb8e8', bg3d: true, gag: (u, t, K) => {
      stage(t, Object.assign({ ents: [] }, NS)); flakes(u); const gy = 1.02, lie = u > .3 && u < 2.2, sw = Math.sin(u * 10), cx = 0, cz = 4.6;
      if (u >= 2.2) { const P = (x, z) => VG.proj(cx + x * 1.7, gy, cz + z * 1.7); ctx.fillStyle = 'rgba(150,185,225,.85)'; const poly = pts => { ctx.beginPath(); pts.forEach(([x, z], i) => { const q = P(x, z); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fill(); };
        poly([[-.16, -.9], [.16, -.9], [.18, .3], [-.18, .3]]); const circ = []; for (let i = 0; i < 14; i++) circ.push([Math.cos(i / 14 * 6.28) * .18, .55 + Math.sin(i / 14 * 6.28) * .18]); poly(circ);
        for (const s of [-1, 1]) { poly([[s * .15, .1], [s * .95, .45], [s * 1.0, -.15], [s * .2, -.2]]); poly([[s * .12, -.9], [s * .55, -1.3], [s * .65, -.9], [s * .2, -.6]]); } }
      const p0 = VG.proj(cx, gy, cz);
      if (lie) { ctx.save(); ctx.translate(p0[0], p0[1]); ctx.rotate(Math.PI / 2); K.stick({ x: 0, y: 0, s: 1.2, pose: { armF: [90 + sw * 70, 0], armB: [-90 - sw * 70, 0], legF: [sw * 30, 0], legB: [-sw * 30, 0] }, face: { eyes: 'happy', mouth: 'big' } }); ctx.restore(); }
      else stand(K, 'snow', u >= 2.2 ? -1.4 : 0, u >= 2.2 ? SZ : 4.6, { pose: u >= 2.2 ? { armF: [150, 0], armB: [-150, 0] } : { armF: [40, 30] }, face: { eyes: 'happy', mouth: 'big' } });
      if (u > 2.4) mcText('ANGEL!', 760, 760, { k: 11, color: '#2a9dff', outline: true, alpha: Math.min(1, K.pop(u, 2.4)) });
    } },
    { cue: 'y5', name: 'CHRISTMAS IDEA #10', text: 'Endermen should steal your presents', col: '#6b3fa0', bg3d: true, gag: (u, t, K) => {
      const gone = u > 1.7, ex = gone ? CX : lerp(CX + 5, CX + .9, ease.out(prog(u, .1, 1.1))), ents = [];
      if (!gone) ents.push(ent('snow', W3.enderman({ arms: -.5 }), ex, CZ, { yaw: Math.PI + .3, scale: .85 }));
      ents.push(ent('snow', [W3.present(0, 0, 0, 'red', 12)], gone ? CX + 5 : ex - .8, CZ - .2, { dy: gone ? -9 : .1 + (u > 1.1 ? .55 : 0) }));
      stage(t, Object.assign({ sky: 'night', ents }, NS)); flakes(u);
      if (u > 1.1) { const p = VG.proj(CX + 1.2, 2, CZ); for (let i = 0; i < 24; i++) { const a = u - 1.7; if (a > 0 && a < 1) { ctx.fillStyle = 'rgba(209,123,255,' + Math.max(0, 1 - a) + ')'; ctx.fillRect(p[0] + Math.sin(i * 5.3) * 90 * (1 + a), p[1] - ((i * 37 + a * 300) % 260), 12, 12); } } }
      stand(K, 'snow', SX, SZ, { pose: gone ? { armF: [30, 30], armB: [-30, 30] } : { armF: [100, 10], armB: [-20, 20] }, face: gone ? { eyes: 'dot', mouth: 'frown' } : { eyes: 'wide', mouth: 'o' } });
      if (gone) mcText('MY PRESENT!', 540, 640, { k: 10, color: '#ff6a6a', outline: true, alpha: Math.min(1, K.pop(u, 1.9)) });
    } },
  ],
});
