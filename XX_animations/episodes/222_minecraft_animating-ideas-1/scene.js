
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
  const exg = h => [...VG.tree(-9, 11, h, 'oak', 5), ...VG.tree(10, 13, h, 'oak', 6), ...VG.tree(-14, 18, h, 'oak', 5), ...VG.tree(14, 22, h, 'oak', 5), ...VG.tree(-6, 26, h, 'oak', 6), ...VG.tree(6, 30, h, 'oak', 5), ...VG.tree(-18, 8, h, 'oak', 5), ...VG.tree(20, 6, h, 'oak', 5)];
  const exs = h => [...VG.tree(-9, 11, h, 'spruce', 6), ...VG.tree(10, 13, h, 'spruce', 7), ...VG.tree(-14, 18, h, 'spruce', 6), ...VG.tree(14, 22, h, 'spruce', 6), ...VG.tree(-6, 26, h, 'spruce', 7), ...VG.tree(-18, 8, h, 'spruce', 6), ...VG.tree(20, 6, h, 'spruce', 6)];
  return { grass: VG.terrain({ top: IMG.grass_top, side: W3.grassSide(), dirt: IMG.dirt, tint: [.47, .75, .35], radius: 40, clear: 9, extra: exg }),
           snow: VG.terrain({ top: IMG.snow, side: IMG.grass_snow, dirt: IMG.dirt, tint: [1, 1, 1], radius: 40, clear: 9, extra: exs }) };
}
const white = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); };
const stk = (K, o = {}) => K.stick(Object.assign({ x: 540, y: 1160, s: 2.5 }, o));
const FX = (o = {}) => ({ head, s, d }) => {
  const hx = head[0], hy = head[1], R = L.head * s, ey = hy - 6 * s, e1 = hx + d * 7 * s + (o.look || 0) * s, e2 = hx + d * 19 * s + (o.look || 0) * s;
  ctx.save(); ctx.lineCap = 'round';
  if (o.soot) { ctx.fillStyle = 'rgba(40,40,40,' + o.soot + ')'; ctx.beginPath(); ctx.arc(hx, hy, R, 0, 7); ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 4 * s; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(hx + i * 9 * s, hy - R + 2 * s); ctx.lineTo(hx + i * 14 * s + Math.sin(i * 3) * 5 * s, hy - R - 16 * s); ctx.stroke(); } }
  ctx.strokeStyle = '#111'; ctx.lineWidth = 4.5 * s;
  if (o.brow === 'angry') { for (const [x, sg] of [[e1, 1], [e2, -1]]) { ctx.beginPath(); ctx.moveTo(x - 7 * s * sg * d, ey - 15 * s); ctx.lineTo(x + 7 * s * sg * d, ey - 8 * s); ctx.stroke(); } }
  if (o.brow === 'worried') { for (const [x, sg] of [[e1, -1], [e2, 1]]) { ctx.beginPath(); ctx.moveTo(x - 7 * s * sg * d, ey - 15 * s); ctx.lineTo(x + 7 * s * sg * d, ey - 8 * s); ctx.stroke(); } }
  if (o.brow === 'up') { for (const x of [e1, e2]) { ctx.beginPath(); ctx.arc(x, ey - 14 * s, 7 * s, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); } }
  if (o.tears) { ctx.fillStyle = '#4aa3df'; for (const x of [e1, e2]) for (let i = 0; i < 3; i++) { const a = ((o.t || 0) * 1.6 + i / 3) % 1; ctx.globalAlpha = 1 - a; ctx.beginPath(); ctx.arc(x + (i - 1) * 3 * s, ey + 8 * s + a * 48 * s, 4 * s, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
  if (o.sweat) { ctx.fillStyle = '#7cc7ff'; const a = ((o.t || 0) * 1.3) % 1; ctx.beginPath(); ctx.ellipse(hx + R * .95, hy - R * .5 + a * 20 * s, 5 * s, 8 * s, 0, 0, 7); ctx.fill(); }
  if (o.blush) { ctx.fillStyle = 'rgba(255,90,120,.45)'; for (const x of [e1 - 2 * s, e2 + 2 * s]) { ctx.beginPath(); ctx.ellipse(x, ey + 17 * s, 8 * s, 5 * s, 0, 0, 7); ctx.fill(); } }
  if (o.fire) { for (let i = 0; i < 9; i++) { const k = ((o.t || 0) * 3 + i * .37) % 1; ctx.fillStyle = k < .5 ? '#ffd23f' : '#ff7a1a'; ctx.globalAlpha = 1 - k; const sz = (14 - k * 8) * s; ctx.fillRect(hx - R + i * (2 * R / 8) - sz / 2, hy - R - k * 40 * s, sz, sz); } ctx.globalAlpha = 1; }
  ctx.restore();
};
const fire = (x, y, t, n = 10, sz = 26) => { for (let i = 0; i < n; i++) { const k = (t * 3 + i * .37) % 1; ctx.fillStyle = k < .5 ? '#ffd23f' : '#ff7a1a'; ctx.globalAlpha = 1 - k; const q = sz * (1 - k * .5); ctx.fillRect(x + Math.sin(i * 5) * 20 - q / 2, y - k * 90, q, q); } ctx.globalAlpha = 1; };

const SZ2 = 3.9;
const draw = ideasShow({
  intro: 'a0', outro: 'z0',
  introBg: (t) => { stage(t, { ents: [ent('grass', W3.snowGolem({ arm: .7 + Math.sin(t * 8) * .3 }), CX + 1.6, CZ, { yaw: Math.PI + .3 }), ent('grass', W3.creeper({ swing: Math.sin(t * 8) * .5 }), CX - 1.3, CZ + 1, { yaw: Math.PI - .4 })] }); },
  introHero: { x: -999, y: 0 },
  introAfter: (t) => stand(IK, 'grass', .0, SZ2, { face: { eyes: 'happy', mouth: 'big' }, pose: { armF: [140 + Math.sin(t * 9) * 25, 20], armB: [-30, 20] } }),
  titleDraw: (t, k) => { const a = ['ANIMATING', 'your', 'MINECRAFT', 'IDEAS'], y = [-130, -30, 80, 190], sz = [118, 78, 150, 130];
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    a.forEach((w, i) => { ctx.font = (i === 2 ? '900 ' : 'italic 800 ') + sz[i] + 'px "Comic Sans MS", "Chalkboard SE", "DejaVu Sans", sans-serif'; ctx.lineWidth = 22; ctx.strokeStyle = '#111'; ctx.strokeText(w, 0, y[i] + Math.sin(t * 5 + i) * 4); ctx.fillStyle = i === 2 ? '#c9c9c9' : '#fff'; ctx.fillText(w, 0, y[i] + Math.sin(t * 5 + i) * 4); });
    ctx.restore(); },
  title: [],
  outroBg: (t) => { white(); },
  outroDraw: (t, u, TO) => {
    const k = ease.outBack(prog(u, 0, .3)); ctx.save(); ctx.translate(540, 360); ctx.scale(k, k); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 7; roundRect(-450, -90, 900, 180, 34); ctx.fill(); ctx.stroke();
    IK.circle(-370, -20, 46, '#e8453c'); ctx.fillStyle = '#fff'; ctx.font = '800 48px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('X', -370, -18);
    ctx.textAlign = 'left'; ctx.fillStyle = '#777'; ctx.font = '600 34px sans-serif'; ctx.fillText('@xx_animations', -300, -58); ctx.fillStyle = '#111'; ctx.font = '700 52px sans-serif'; ctx.fillText('What is your Christmas idea?', -300, 6); ctx.restore();
    const a = u, shrink = u > 3.0 ? Math.max(.12, 1 - (u - 3.0) * 1.2) : 1, spin = u > 3.0 ? (u - 3.0) * 9 : 0;
    ctx.save(); ctx.translate(540, 1000 + (1 - shrink) * 300); ctx.rotate(spin); ctx.scale(shrink, shrink); ctx.translate(-540, -1000);
    stk(IK, { x: 540, y: 1000, s: 2.4, pose: a > 1.8 ? { armF: [140, 40], armB: [-140, -40] } : { armF: [40, 30], armB: [-20, 30] }, face: a > 1.8 ? { eyes: 'wide', mouth: 'o', look: Math.sin(a * 14) * 6 } : { eyes: 'dot', mouth: 'flat' }, item: FX({ sweat: a > 1.0, brow: a > 1.8 ? 'worried' : null, t: a }) }); ctx.restore();
    if (u > 1.9 && u < 3.1) IK.bubble(540, 560, 'I HAVE NO IDEAS!', 7, Math.min(1, K0.pop(u, 1.9)));
    followButton(t, TO + 1.2, 1500, 'FOLLOW + COMMENT!'); },
  capsText: { a0: 'Animating your Minecraft ideas!', i1: 'Creepers should knock first.', r1: 'At least he knocked.', i2: 'Endermen should say sorry when you look at them.', r2: "Aww. It's okay, buddy.", i3: 'Villagers should go on strike.', r3: 'But I need bread!', i4: 'Torches should be hot.', r4: 'Ow! Ow! Ow! Why is it hot?!', i5: 'Pigs should oink when you eat porkchops.', r5: "I'm sorry, Kevin.", i6: 'Snow golems should melt when you hug them.', r6: "I'm so sorry!", i7: 'Beds should have a snooze button.', r7: 'Five more minutes.', z0: 'Drop your Christmas ideas in the comments for the next part!' },
  ideas: [
    { cue: 'i1', react: 'r1', name: 'MINECRAFT IDEA #1', text: 'Creepers should knock first', col: '#3fa82f', gag: (u, t, K, R) => {
      setup(); white(); const boom = u > R - .3, cx = lerp(1350, 800, ease.out(prog(u, .3, R - 1.9))), hiss = u > R - 1.1 && !boom;
      if (!boom) VG.sprite(W3.creeper({ swing: u < R - 1.9 ? Math.sin(u * 9) * .5 : 0 }), { x: cx, y: 1330, ppb: 270, yaw: Math.PI - .5, sx: 1 + (hiss ? (u - R + 1.1) * .5 : 0), sy: 1 + (hiss ? (u - R + 1.1) * .25 : 0), tint: hiss && Math.floor(u * 12) % 2 === 0 ? [2.4, 2.4, 2.4] : undefined });
      if (u > R - 1.9 && u < R - 1.1) K.bubble(cx - 40, 800, 'KNOCK KNOCK', 7, 1);
      if (boom) { const a = u - R + .3; if (a < .15) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - a / .15) + ')'; ctx.fillRect(0, 0, W, H); } blast(800, 1150, R - .3, u, [tex('stone', 50)], 5); }
      stk(K, { x: 400, face: boom ? { eyes: 'flat', mouth: 'flat' } : (u > R - 1.9 ? { eyes: 'wide', mouth: 'o', look: 6 } : { eyes: 'dot', mouth: 'smile', look: 6 }), pose: boom ? { armF: [30, 30], armB: [-30, 30] } : { armF: [40, 30] }, item: FX({ soot: boom ? .65 : 0, t: u }) });
      if (boom) for (let i = 0; i < 6; i++) { const q = ((u - R + .3) * .8 + i * .17) % 1; ctx.fillStyle = 'rgba(70,70,70,' + (.5 * (1 - q)) + ')'; ctx.beginPath(); ctx.arc(420 + Math.sin(i * 3) * 80, 850 - q * 260, 40 + q * 50, 0, 7); ctx.fill(); }
    } },
    { cue: 'i2', react: 'r2', name: 'MINECRAFT IDEA #2', text: 'Endermen should say sorry when you look at them', col: '#6b3fa0', bg3d: true, gag: (u, t, K, R) => {
      const ez = lerp(12, 7.2, ease.out(prog(u, .2, R - 1.8))), gone = u > R - .5, bow = u > R - 1.6 && !gone ? Math.sin((u - R + 1.6) * 5) * .02 : 0;
      stage(t, { sky: 'night', ents: gone ? [] : [ent('grass', W3.enderman({ arms: -.3 }), CX + .4, ez, { yaw: Math.PI + .15, scale: 1.0, dy: bow })] });
      const p = VG.proj(CX + .4, groundY('grass', CX, ez) + 3.2, ez);
      if (u > R - 1.7 && !gone) K.bubble(p[0] - 70, p[1] - 30, Math.floor(u * 3) % 2 ? 'SORRY!' : 'SORRY!!', 7, 1);
      if (gone) for (let i = 0; i < 26; i++) { const a = u - R + .5; if (a < .8) { ctx.fillStyle = 'rgba(209,123,255,' + (1 - a / .8) + ')'; ctx.fillRect(p[0] + Math.sin(i * 5.3) * 110 * (1 + a), p[1] + 80 + Math.cos(i * 3.1) * 140 - a * 120, 14, 14); } }
      stand(K, 'grass', SX, SZ, { pose: gone ? { armF: [150, 0], armB: [-30, 20] } : { armF: [40, 30] }, face: gone ? { eyes: 'happy', mouth: 'big' } : { eyes: 'wide', mouth: 'flat', look: 8 }, item: FX({ blush: gone, brow: gone ? 'up' : null, t: u }) });
    } },
    { cue: 'i3', react: 'r3', name: 'MINECRAFT IDEA #3', text: 'Villagers should go on strike', col: '#8d6e63', bg3d: true, gag: (u, t, K, R) => {
      const turn = u > R - 1.2 ? Math.PI : Math.PI + .25, shake = Math.floor(u * 4) % 2 ? .3 : -.3;
      stage(t, { ents: [ent('grass', W3.villager(), CX, CZ + 1.0, { yaw: u > R - 2.2 ? turn : Math.PI + shake * .3, scale: 1.25 }), ent('grass', [{ x0: -10, y0: 30, z0: -1, w: 20, h: 11, d: 2, region: [0, 0, 16, 16], img: IMG.planks }, { x0: -1, y0: 0, z0: -1, w: 2, h: 30, d: 2, region: [0, 0, 16, 16], img: IMG.planks }], CX + 1.0, CZ + .8, { yaw: Math.PI, scale: 1.2 })] });
      const q = VG.proj(CX + 1.0, groundY('grass', CX, CZ) + 2.5, CZ + .8); mcText('NO TRADES', q[0], q[1], { k: 4, color: '#8b0000', shadow: false });
      K.item('emerald', 700, 700 + Math.sin(u * 8) * 10, 130, .2 * Math.sin(u * 6));
      stand(K, 'grass', SX, SZ, { pose: u > R - 1 ? { armF: [150, 20], armB: [-150, -20] } : { armF: [90, 20] }, face: u > R - 1 ? { eyes: 'wide', mouth: 'open' } : { eyes: 'dot', mouth: 'smile' }, item: FX({ sweat: u > R - 1.5, tears: u > R, brow: u > R - 1 ? 'worried' : null, t: u }) });
      if (u > R) K.item('bread', 560, 800 + Math.sin(u * 7) * 12, 150, 0);
    } },
    { cue: 'i4', react: 'r4', name: 'MINECRAFT IDEA #4', text: 'Torches should be hot', col: '#e8923a', gag: (u, t, K, R) => {
      white(); const hot = u > R - 1.6, ow = u > R - .4, jump = ow ? Math.abs(Math.sin(u * 14)) * 90 : 0;
      stk(K, { x: 540 + (ow ? Math.sin(u * 18) * 60 : 0), y: 1160 - jump, pose: ow ? { armF: [160, 20], armB: [-160, -20] } : { armF: [150, 10], armB: [-30, 20] }, face: ow ? { eyes: 'x', mouth: 'open' } : (hot ? { eyes: 'wide', mouth: 'o' } : { eyes: 'happy', mouth: 'big' }), item: FX({ fire: ow, brow: hot ? 'worried' : null, sweat: hot, t: u }) });
      const tx = 540 + (ow ? Math.sin(u * 18) * 60 : 0) + 110, ty = 760 - jump;
      if (!ow) { K.item('torch', tx, ty, 220, .12); fire(tx - 4, ty - 120, u, 8, 30); if (hot) { ctx.fillStyle = 'rgba(255,60,30,.5)'; ctx.beginPath(); ctx.arc(tx - 20, ty + 60, 50, 0, 7); ctx.fill(); } }
      else { K.item('torch', 900 + (u - R + .4) * 200, 500 + 900 * (u - R + .4) * (u - R + .4) - 400 * (u - R + .4), 180, u * 6); fire(540, 960 - jump, u, 14, 34); }
    } },
    { cue: 'i5', react: 'r5', name: 'MINECRAFT IDEA #5', text: 'Pigs should oink when you eat porkchops', col: '#f4a9b5', bg3d: true, gag: (u, t, K, R) => {
      const pz = u > R - 1.2 ? lerp(CZ + 1.4, SZ + .9, ease.in(prog(u, R - 1.2, R + .6))) : CZ + 1.4;
      stage(t, { ents: [ent('grass', W3.pig({ swing: 0 }), CX - .2, pz, { yaw: Math.PI + (u > R - 1.2 ? 0 : .5), scale: 1.5 })] });
      const q = VG.proj(CX - .2, groundY('grass', CX, CZ) + 1.9, pz); if (u > .6) { mcText('KEVIN', q[0], q[1] - 20, { k: 5, color: '#fff', outline: true }); }
      if (u > R - 2.4 && u < R - .9) K.bubble(q[0] + 50, q[1] - 110, 'OINK?', 8, 1);
      const bite = Math.floor(u * 4) % 2;
      stand(K, 'grass', SX, SZ, { pose: { armF: [130, 40] }, face: u > R - 1 ? { eyes: 'flat', mouth: 'frown', look: 6 } : { eyes: 'dot', mouth: bite ? 'big' : 'smile', look: 6 }, item: FX({ sweat: u > R - 1.3, brow: u > R - 1 ? 'worried' : null, t: u }) });
      const hp = VG.proj(SX, groundY('grass', SX, SZ) + 1.7, SZ); if (u < R + 3) K.item('porkchop', hp[0] + 90, hp[1] + 10, 140, .3);
    } },
    { cue: 'i6', react: 'r6', name: 'MINECRAFT IDEA #6', text: 'Snow golems should melt when you hug them', col: '#6fb8e8', bg3d: true, gag: (u, t, K, R) => {
      const hug = u > R - 1.6, melt = hug ? Math.min(1, (u - R + 1.6) / 1.3) : 0, gx = CX - .1;
      stage(t, { theme: 'snow', sky: 'night', ents: [ent('snow', W3.snowGolem({ arm: .7 + Math.sin(u * 5) * .2 }), gx, CZ, { yaw: Math.PI + .1, scale: 1.3, sy: 1 - melt * .86, sx: 1 + melt * .7 })] });
      const q = VG.proj(gx, groundY('snow', gx, CZ) + .05, CZ); if (melt > 0) { ctx.fillStyle = 'rgba(120,190,240,.75)'; ctx.beginPath(); ctx.ellipse(q[0], q[1], 40 + melt * 120, 10 + melt * 24, 0, 0, 7); ctx.fill(); }
      const wx = hug ? lerp(SX, gx - .9, ease.out(prog(u, R - 2.0, R - 1.2))) : SX;
      stand(K, 'snow', wx, SZ + (hug ? 1.7 : 0), { pose: hug ? { armF: [100, 70], armB: [-100, -70] } : { armF: [40, 30] }, face: u > R - .5 ? { eyes: 'wide', mouth: 'frown' } : (hug ? { eyes: 'happy', mouth: 'big' } : { eyes: 'dot', mouth: 'smile' }), item: FX({ tears: u > R - .3, brow: u > R - .5 ? 'worried' : null, t: u }) });
      if (u > R - .2) { const pp = VG.proj(gx, groundY('snow', gx, CZ) + .8, CZ); K.item('carved_pumpkin', pp[0], pp[1], 100, 0); }
    } },
    { cue: 'i7', react: 'r7', name: 'MINECRAFT IDEA #7', text: 'Beds should have a snooze button', col: '#d62828', gag: (u, t, K, R) => {
      white(); const ring = u > .5, hit = ring && Math.floor(u * 2.2) % 2 === 1 && (u % .9) > .45;
      K.px(120, 1180, 840, 40, '#8f5a2b'); K.px(120, 1220, 60, 160, '#6b3f1d'); K.px(900, 1220, 60, 160, '#6b3f1d'); K.px(120, 1000, 30, 220, '#6b3f1d');
      ctx.save(); ctx.translate(560, 1150); ctx.rotate(-Math.PI / 2); stk(K, { x: 0, y: 0, s: 1.9, pose: { armF: [90, 0], armB: [-90, 0] }, face: u > R ? { eyes: 'flat', mouth: 'smile' } : { eyes: 'flat', mouth: 'flat' } }); ctx.restore();
      K.px(150, 1100, 780, 90, '#d62828'); K.px(150, 1100, 780, 14, '#ec4a52'); K.px(150, 1176, 780, 14, '#8c1520'); K.px(150, 1020, 140, 80, '#f4f6f8');
      const bx = 780, by = 940; const sh = ring && !hit ? Math.sin(u * 40) * 6 : 0;
      ctx.save(); ctx.translate(bx + sh, by); ctx.fillStyle = '#e8453c'; ctx.beginPath(); ctx.arc(-46, -50, 26, 0, 7); ctx.arc(46, -50, 26, 0, 7); ctx.fill(); K.circle(0, 0, 78, '#fff'); ctx.strokeStyle = '#111'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, 78, 0, 7); ctx.stroke(); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -46); ctx.moveTo(0, 0); ctx.lineTo(32, 10); ctx.stroke(); ctx.restore();
      if (ring && !hit) mcText('RING!', bx + 30, by - 160, { k: 7, color: '#ff4d4d', outline: true });
      const pr = hit ? .75 : 1; K.px(bx - 110, 1040, 220, 28 * pr, '#2a2a2a'); ctx.fillStyle = '#e8453c'; roundRect(bx - 90, 1000 + (hit ? 20 : 0), 180, 48 * pr, 14); ctx.fill(); mcText('SNOOZE', bx, 1022 + (hit ? 20 : 0), { k: 4, color: '#fff', shadow: false });
      for (let i = 0; i < 3; i++) { const q = ((u * .6 + i / 3) % 1); mcText('Z', 330 + i * 50, 960 - q * 220, { k: 6 + i * 2, color: '#6fb8e8', outline: true, alpha: 1 - q }); }
    } },
  ],
});
const K0 = IK;
