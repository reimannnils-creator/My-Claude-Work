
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


function lavaFill(x, y, w, h, t) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); const c = ['#a3220a', '#d9480f', '#f77f00', '#ffb703']; for (let yy = y; yy < y + h; yy += 24) for (let xx = x; xx < x + w; xx += 24) { const v = Math.sin(xx * .05 + t * 1.6) + Math.sin(yy * .07 - t * 1.2 + xx * .02) + Math.sin((xx + yy) * .03 + t); ctx.fillStyle = c[Math.min(3, Math.max(0, Math.floor((v + 3) / 6 * 4)))]; ctx.fillRect(xx, yy, 25, 25); } ctx.restore(); }
function brickRect(x, y, w, h) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.imageSmoothingEnabled = false; const b = tex('bricks', 48); for (let yy = y; yy < y + h; yy += 48) for (let xx = x; xx < x + w; xx += 48) ctx.drawImage(b, xx, yy, 49, 49); ctx.restore(); }
function paper(x, y, rot, s = 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; roundRect(-110, -34, 220, 68, 14); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.font = '700 32px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Milk armor', 0, 0); ctx.restore(); }
function sparks(x, y, t, n = 14, spread = 120) { for (let i = 0; i < n; i++) { const k = (t * 1.4 + i * .173) % 1; ctx.globalAlpha = 1 - k; ctx.fillStyle = k < .5 ? '#ffd23f' : '#ff7a1a'; ctx.fillRect(x + Math.sin(i * 7.1) * spread * (.4 + k), y - k * 260, 12, 12); } ctx.globalAlpha = 1; }
function pit(u, cx, cy) { ctx.fillStyle = '#4a4a4a'; ctx.beginPath(); ctx.ellipse(cx, cy + 12, 210, 46, 0, 0, 7); ctx.fill(); ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, 170, 30, 0, 0, 7); ctx.clip(); lavaFill(cx - 180, cy - 40, 360, 80, u); ctx.restore(); ctx.strokeStyle = '#222'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(cx, cy, 170, 30, 0, 0, 7); ctx.stroke(); }
function cauldron(u, cx, top) {
  ctx.fillStyle = '#222'; for (const dx of [-150, 150]) ctx.fillRect(cx + dx - 18, top + 190, 36, 70);
  ctx.fillStyle = '#2f2f33'; ctx.beginPath(); ctx.moveTo(cx - 200, top); ctx.lineTo(cx + 200, top); ctx.quadraticCurveTo(cx + 230, top + 200, cx + 130, top + 215); ctx.lineTo(cx - 130, top + 215); ctx.quadraticCurveTo(cx - 230, top + 200, cx - 200, top); ctx.fill();
  ctx.fillStyle = '#4a4a50'; ctx.fillRect(cx - 205, top + 80, 410, 14);
  ctx.fillStyle = '#3d3d42'; ctx.beginPath(); ctx.ellipse(cx, top, 210, 42, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.ellipse(cx, top, 180, 32, 0, 0, 7); ctx.clip(); lavaFill(cx - 190, top - 40, 380, 80, u); ctx.restore();
  for (let i = 0; i < 4; i++) { const k = (u * .9 + i * .27) % 1; ctx.fillStyle = 'rgba(255,200,60,' + (1 - k) + ')'; ctx.beginPath(); ctx.arc(cx - 110 + i * 70, top - k * 90, 10 + (1 - k) * 8, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#e8453c'; roundRect(cx - 110, top + 100, 220, 70, 12); ctx.fill(); mcText('TRASH', cx, top + 135, { k: 5, color: '#fff', outline: true });
}
function castle(u, k) {
  const oy = (1 - k) * 700; ctx.save(); ctx.translate(0, oy);
  // moat
  lavaFill(300, 1120, 780, 90, u);
  // towers + wall
  const tw = (x) => { brickRect(x, 650, 130, 480); for (let i = 0; i < 3; i++) { ctx.fillStyle = '#7a3b2e'; ctx.fillRect(x - 6 + i * 50, 610, 36, 44); } ctx.fillStyle = '#b3261e'; ctx.beginPath(); ctx.moveTo(x - 20, 612); ctx.lineTo(x + 150, 612); ctx.lineTo(x + 65, 470); ctx.fill(); ctx.fillStyle = '#ffb703'; ctx.fillRect(x + 48, 760, 34, 60); ctx.fillRect(x + 48, 900, 34, 60); };
  tw(340); tw(900);
  brickRect(470, 810, 430, 320); for (let i = 0; i < 9; i++) { ctx.fillStyle = '#7a3b2e'; ctx.fillRect(470 + i * 49, 770, 30, 44); }
  brickRect(590, 560, 190, 250); ctx.fillStyle = '#b3261e'; ctx.beginPath(); ctx.moveTo(570, 562); ctx.lineTo(800, 562); ctx.lineTo(685, 400); ctx.fill();
  ctx.fillStyle = '#ffb703'; ctx.fillRect(660, 640, 50, 70);
  // gate
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.moveTo(615, 1130); ctx.lineTo(615, 980); ctx.arc(685, 980, 70, Math.PI, 0); ctx.lineTo(755, 1130); ctx.fill();
  ctx.strokeStyle = '#555'; ctx.lineWidth = 6; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(630 + i * 25, 920); ctx.lineTo(630 + i * 25, 1130); ctx.stroke(); }
  // lava chute
  ctx.fillStyle = '#2f2f33'; ctx.fillRect(1010, 690, 90, 40); ctx.fillStyle = '#ff7a1a'; ctx.fillRect(1030, 730, 50, 380); lavaFill(1030, 730, 50, 380, u * 1.8);
  // flag
  ctx.fillStyle = '#ddd'; ctx.fillRect(683, 340, 8, 70); ctx.fillStyle = '#e8453c'; ctx.beginPath(); ctx.moveTo(691, 342); for (let i = 0; i <= 8; i++) ctx.lineTo(691 + i * 12, 342 + Math.sin(u * 7 + i) * 6); for (let i = 8; i >= 0; i--) ctx.lineTo(691 + i * 12, 382 + Math.sin(u * 7 + i) * 6); ctx.fill();
  mcText('LAVA TRASH CASTLE', 700, 300, { k: 5, color: '#ffd23f', outline: true });
  sparks(940, 640, u, 10, 80); sparks(400, 600, u + .3, 10, 80);
  ctx.restore();
}
const milkGag = (n) => (u, t, K, R) => {
  white(); const tx = n === 3 ? 700 : 800, ty = n === 3 ? 1150 : (n === 2 ? 980 : 1190);
  const build = ease.outBack(prog(u, 0, .9));
  if (n === 1) pit(u, 800, 1190); else if (n === 2) { ctx.save(); ctx.translate(0, (1 - build) * 500); cauldron(u, 800, 980); ctx.restore(); } else castle(u, build);
  const th0 = R - 1.1, th1 = R - .25, held = u < th0, fly = prog(u, th0, th1), landed = u >= th1;
  const hx = 360, hy = 760;
  if (!landed) { const px = held ? hx + Math.sin(u * 5) * 6 : lerp(hx, tx, fly), py = held ? hy + Math.sin(u * 7) * 6 : lerp(hy, ty, fly) - Math.sin(fly * Math.PI) * 320; paper(px, py, held ? -.12 : fly * 6, 1 - fly * .5); }
  else { const a = u - th1; for (let i = 0; i < 14; i++) { const q = Math.min(1, a * 1.1 + i * .01); ctx.fillStyle = i % 2 ? '#ffd23f' : '#ff7a1a'; ctx.globalAlpha = 1 - q; ctx.fillRect(tx + Math.sin(i * 2.3) * 90 * q, ty - Math.abs(Math.cos(i * 1.7)) * 260 * q + 140 * q * q, 14, 14); } ctx.globalAlpha = 1; mcText('SSSS', tx, ty - 110 - a * 80, { k: 6, color: '#fff', outline: true, alpha: Math.max(0, 1 - a) }); }
  const no = u > th0 - .3;
  stk(K, { x: 200, y: 1160, s: n === 3 ? 2.2 : 2.5, pose: held ? { armF: [120, 30], armB: [-30, 20] } : (landed ? { armF: [150, 20], armB: [-150, -20] } : { armF: [60, 70] }), face: landed ? { eyes: 'flat', mouth: 'frown' } : { eyes: 'wide', mouth: 'flat' }, item: FX({ brow: 'angry', sweat: n === 3 && landed, t: u }) });
  if (no && u < R + (n === 1 ? 1.0 : 2.0)) K.bubble(200, 520, n === 1 ? 'NO.' : (n === 2 ? 'NO!!' : 'NOOO!!!'), 7 + n, Math.min(1, K0.pop(u, th0 - .3)));
  mcText('MILK ARMOR x' + n, 540, 1330, { k: 4, color: '#555', shadow: false, alpha: .8 });
};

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
  capsText: {"a0": " ", "i1": " ", "r1": "Thanks, E!", "i2": " ", "r2": "Oh no. Realistic physics.", "i3": " ", "r3": "Too heavy. Pharaoh problems.", "z0": "Drop your Christmas ideas in the comments for the next part!"},
  ideas: [
    { cue: 'i1', react: 'r1', name: '@amaradmane7075', text: "You need to press E to breathe", col: '#d62828', gag: (u, t, K, R) => {
      white(); const gone = Math.min(10, Math.floor(Math.max(0, u - .4) / .28)), low = prog(u, .4, 3.2), press = u > 3.5, back = prog(u, 3.6, 4.2);
      for (let i = 0; i < 10; i++) { const vis = press ? (i < Math.floor(back * 10) + 1) : i < 10 - gone; if (!vis) continue; ctx.strokeStyle = '#4aa3df'; ctx.fillStyle = 'rgba(180,225,255,.6)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(130 + i * 82, 520 + Math.sin(u * 5 + i) * 6, 30, 0, 7); ctx.fill(); ctx.stroke(); }
      mcText('AIR', 540, 610, { k: 4, color: '#4aa3df', outline: true });
      stk(K, { x: 300, y: 1160, pose: press ? { armF: [150, 20], armB: [-150, -20] } : { armF: [30, 30], armB: [-30, 30] }, face: press ? { eyes: 'happy', mouth: 'big' } : (low > .5 ? { eyes: 'wide', mouth: 'o', look: Math.sin(u * 12) * 5 } : { eyes: 'dot', mouth: 'flat' }), item: ({ head, s, d }) => { const hx = head[0], hy = head[1], R2 = L.head * s; if (!press) { ctx.fillStyle = 'rgba(70,110,255,' + (low * .6) + ')'; ctx.beginPath(); ctx.arc(hx, hy, R2, 0, 7); ctx.fill(); } FX({ sweat: low > .6 && !press, t: u })({ head, s, d }); } });
      if (u > 2.6) { const k = ease.outBack(prog(u, 2.6, 3.0)), dn = press ? 14 : 0, pul = press ? 1 : 1 + .06 * Math.sin(u * 10); ctx.save(); ctx.translate(780, 960 + dn); ctx.scale(k * pul, k * pul); ctx.fillStyle = '#555'; roundRect(-100, -100, 200, 200 - dn, 26); ctx.fill(); ctx.fillStyle = '#eee'; roundRect(-88, -92, 176, 176 - dn, 20); ctx.fill(); ctx.fillStyle = '#111'; ctx.font = '900 130px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('E', 0, -6); ctx.restore(); }
    } },
    { cue: 'i2', react: 'r2', name: '@erice5649', text: "Realistic physics and hot cocoa", col: '#8d6e63', gag: (u, t, K, R) => {
      white(); const G = 1160, N = 5, tip = 2.0; const pcs = [];
      for (let i = 0; i < N; i++) { let x = 760, y = G - 60 - i * 120, vx = 0, vy = 0, ang = 0, w = 0; if (u > tip) { vx = -(260 + i * 90); vy = -80 - i * 40; w = -3 - i; let tt = tip; const end = Math.min(u, tip + 3); while (tt < end) { const dt = 1 / 60; vy += 2400 * dt; x += vx * dt; y += vy * dt; ang += w * dt; if (y > G - 60) { y = G - 60; vy *= -.35; vx *= .8; w *= .7; if (Math.abs(vy) < 60) vy = 0; } tt += dt; } } else if (u > tip - .6) { ang = Math.sin(u * 30) * .02 * (u - tip + .6); } pcs.push([x, y, ang]); }
      const hurt = u > 3.4, fall = hurt ? ease.in(prog(u, 3.4, 3.9)) : 0;
      ctx.save(); ctx.translate(250, 1160); ctx.rotate(-Math.PI / 2 * fall); ctx.translate(-250, -1160);
      stk(K, { x: 250, y: 1160, pose: hurt ? { armF: [150, 20], armB: [-150, -20] } : { armF: [105, 30] }, face: hurt ? { eyes: 'x', mouth: 'open' } : (u > tip ? { eyes: 'wide', mouth: 'o' } : { eyes: 'happy', mouth: 'smile' }) });
      ctx.restore();
      if (!hurt) { const sip = Math.sin(u * 4) > .6 ? -12 : 0; K.item('hot_chocolate', 430, 780 + sip, 150, .15); for (let i = 0; i < 4; i++) { const q = ((u * .8 + i * .25) % 1); ctx.fillStyle = 'rgba(210,210,210,' + (.6 * (1 - q)) + ')'; ctx.beginPath(); ctx.arc(430 + Math.sin(i * 3 + u * 4) * 14, 700 - q * 120, 9 + q * 12, 0, 7); ctx.fill(); } } else { const a = u - 3.4; K.item('hot_chocolate', 430 + a * 300, 800 - a * 300 + a * a * 900, 150, a * 8); }
      ctx.imageSmoothingEnabled = false; pcs.forEach(([x, y, a]) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(tex('planks', 120), -60, -60, 121, 121); ctx.restore(); });
      mcText('REALISTIC PHYSICS', 540, 560, { k: 5, color: '#8d6e63', outline: true, alpha: prog(u, .1, .5) });
    } },
    { cue: 'i3', react: 'r3', name: '@BenLenardtheog', text: "Benben armor", col: '#c98a00', gag: (u, t, K, R) => {
      white(); const sq = ease.in(prog(u, 2.4, 3.1)), crash = u > 3.1, sy = 1 - .17 * sq;
      ctx.save(); ctx.translate(300, 1160); ctx.scale(1 + .08 * sq, sy); ctx.translate(-300, -1160);
      stk(K, { x: 300, y: 1160, pose: crash ? { armF: [30, 30], armB: [-30, 30] } : { armF: [120, 20], armB: [-120, -20] }, face: crash ? { eyes: 'x', mouth: 'open' } : (u > 2.4 ? { eyes: 'wide', mouth: 'flat' } : { eyes: 'happy', mouth: 'big' }),
        item: ({ head, s, d }) => { const hx = head[0], hy = head[1], R2 = L.head * s; if (u > .5) { ctx.save(); ctx.translate(0, -(1 - ease.out(prog(u, .5, .9))) * 500); ctx.fillStyle = '#ffc531'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(hx - R2 * 1.1, hy - R2 * .6); ctx.lineTo(hx + R2 * 1.1, hy - R2 * .6); ctx.lineTo(hx, hy - R2 * 2.3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); } if (u > 2.4) FX({ sweat: true, t: u })({ head, s, d }); } });
      if (u > 1.2) { ctx.save(); ctx.translate(0, -(1 - ease.out(prog(u, 1.2, 1.6))) * 500); ctx.fillStyle = '#ffc531'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(230, 1010); ctx.lineTo(370, 1010); ctx.lineTo(300, 800); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
      ctx.restore();
      if (u > 1.6 && u < 3.1) for (let i = 0; i < 8; i++) { const q = ((u * 1.3 + i * .125) % 1); ctx.fillStyle = 'rgba(255,230,120,' + (1 - q) + ')'; ctx.fillRect(220 + Math.sin(i * 5) * 140, 1000 - q * 380, 12, 12); }
      mcText('BENBEN ARMOR', 640, 520, { k: 6, color: '#c98a00', outline: true, alpha: prog(u, .3, .7) });
      if (crash) { const a = u - 3.1; for (let i = 0; i < 12; i++) { const q = Math.min(1, a * 1.4); ctx.fillStyle = 'rgba(160,160,160,' + (.7 * (1 - q)) + ')'; ctx.beginPath(); ctx.arc(300 + Math.sin(i * 2.3) * 300 * q, 1160 - Math.abs(Math.cos(i * 1.3)) * 60, 24 + q * 30, 0, 7); ctx.fill(); } }
    } },
  ],
});
const K0 = IK;
