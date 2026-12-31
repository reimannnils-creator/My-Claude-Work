// Episode 95 - "Minecraft, but it's GTA" (own parody, wish of @dannylumb6215). No assets of any other game:
// own wanted stars, own title, vanilla Minecraft block textures + own pixel-art villager and iron golem.
// He punches a villager for its bread -> stars -> the "iron police" -> a golem flings him into a hay bale -> escaped,
// but villagers never forget: his bread now costs 64 emeralds. Pure function of t; timing from timeline.json.
const E = TL.events, C = TL.cues;
const GY = 1250, B = 120, Z = 1.45, GS = 1300;             // world zoom around the ground line, ground on screen at GS
const VILLAGER = ['..ssssss..', '..ssssss..', '..bbbbbb..', '..esssse..', 'nnssssss..', 'nnssssss..', '..ssssss..', '..ssssss..', '.rrrrrrrr.', 'rrrrrrrrrr', 'rrhhhhhhrr', 'rrhhhhhhrr', 'rrrrrrrrrr', '.rrrrrrrr.', '.rrrrrrrr.', '.rrrrrrrr.', '.rrrrrrrr.', '.rrrrrrrr.', '.dddddddd.', '.dd....dd.'];
const GOLEM = ['.....gggggg.....', '.....gggggg.....', '.....gegge g.....'.replace(' ', ''), '.....ggnngg.....', '.....ggnngg.....', '....gggggggg....', '.gggggggggggggg.', 'gggvggggggggggvg', 'gg.gggggggggg.gg', 'gg.ggvgggggvg.gg', 'gg.gggggggggg.gg', 'gg.gggggggggg.gg', 'gg..gggggggg..gg', 'gg..gggggggg..gg', 'gg...gggggg...gg', 'gg...gggggg...gg', 'vg...gg..gg...gv', 'gg...gg..gg...gg', '.....gg..gg.....', '.....gg..gg.....', '.....dd..dd.....'];
let VIL, VIL_RED, VIL_ANGRY, GOL, READY = false;
function init() {
  const vp = { s: '#b5896a', b: '#3a2a1a', e: '#2e8b3a', n: '#9a6e4e', r: '#6b4a2e', h: '#8a6040', d: '#3e2a16' };
  VIL = makeSprite(VILLAGER, vp); VIL_RED = silhouette(VIL, '#ff2020');
  VIL_ANGRY = makeSprite(VILLAGER.map((r, i) => i === 2 ? '.bbb..bbb.' : i === 3 ? '..bsssb...'.padEnd(10, '.') : r), Object.assign({}, vp, { e: '#2e8b3a' }));
  GOL = makeSprite(GOLEM, { g: '#cfc6bb', e: '#b01e1e', n: '#a99f93', v: '#4f8f2f', d: '#8f877d' });
}
// ------------------------------------------------------------------ positions over time
const VX = 300;
function stickX(t) {
  if (t < E.walk0) return -250;
  if (t < E.hits[0] - .15) return lerp(-250, 170, ease.inOut(prog(t, E.walk0, E.hits[0] - .15)));
  if (t < E.run) return 170;
  if (t < E.fling) return lerp(170, -820, prog(t, E.run, E.fling));
  return lerp(-820, -1500, prog(t, E.fling, E.land));
}
function stickHip(t) {                                          // y of the hip (ground walk 1162, the fling arc, sitting in the hay)
  if (t >= E.fling && t < E.land) { const u = prog(t, E.fling, E.land); return 1162 - 450 * Math.sin(Math.PI * u) - 37 * u; }
  if (t >= E.land) return 1125;
  return 1162;
}
const golem1X = t => t < E.golem ? 1250 : t < E.run ? lerp(1250, 500, prog(t, E.golem, E.run)) : lerp(600, -300, prog(t, E.run, E.fling + .8));
const golem2X = t => t < E.star3 ? -1900 : lerp(-1700, -960, ease.out(prog(t, E.star3, E.fling - .1)));
function camX(t) {
  if (t < E.run) return lerp(40, 250, ease.inOut(prog(t, E.golem - .3, E.golem + 1.2)));
  if (t < E.land + .3) return lerp(250, stickX(t) + lerp(150, -60, ease.inOut(prog(t, E.star3, E.fling))), ease.inOut(prog(t, E.run, E.run + .6)));
  return -1500 - 60;
}
// ------------------------------------------------------------------ world
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#2bc0d6'); g.addColorStop(.6, '#ff8fc7'); g.addColorStop(1, '#ffd0a0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function house(x0, cols, rows, cx) {
  const sx = x => 540 + (x - cx);
  ctx.imageSmoothingEnabled = false;
  for (let c = 0; c < cols; c++) {
    const x = sx(x0 + c * B); if (x > W + B || x < -2 * B) continue;
    ctx.drawImage(tex('cobble', 120), x, GY - B, B + 1, B + 1);
    for (let r = 1; r < rows; r++) {
      const edge = c === 0 || c === cols - 1, win = !edge && r === 2 && c % 2 === 1;
      ctx.drawImage(tex(edge ? 'log' : win ? 'glass' : 'planks', 120), x, GY - (r + 1) * B, B + 1, B + 1);
      if (win) { ctx.fillStyle = 'rgba(40,40,60,.35)'; ctx.fillRect(x, GY - (r + 1) * B, B, B); ctx.drawImage(tex('glass', 120), x, GY - (r + 1) * B, B + 1, B + 1); }
    }
  }
  for (let k = 0; k <= Math.floor(cols / 2); k++) for (let c = k; c < cols - k; c++) {      // stepped roof
    const x = sx(x0 + c * B); if (x > W + B || x < -2 * B) continue;
    ctx.drawImage(tex('planks', 120), x, GY - rows * B - (k + 1) * B / 2, B + 1, B / 2 + 1);
    ctx.fillStyle = 'rgba(60,30,10,.35)'; ctx.fillRect(x, GY - rows * B - (k + 1) * B / 2, B + 1, B / 2 + 1);
  }
}
function drawWorld(t, cx) {
  const sx = x => 540 + (x - cx);
  house(420, 4, 4, cx); house(-760, 4, 3, cx); house(-1350, 3, 4, cx); house(1000, 4, 3, cx);
  for (const [c, r] of [[0, 0], [1, 0], [0, 1]]) ctx.drawImage(tex('hay', 120), sx(-1620 + c * B), GY - (r + 1) * B, B + 1, B + 1);   // hay bales
  ctx.imageSmoothingEnabled = false;
  for (let x = Math.floor((cx - 700) / B) * B; x < cx + 700; x += B) { ctx.drawImage(tex('grass', 120), sx(x), GY, B + 1, B + 1); for (let r = 1; r < 6; r++) ctx.drawImage(tex('dirt', 120), sx(x), GY + r * B, B + 1, B + 1); }
}
function sprite(img, x, y, k, flip, a = 1, bob = 0) {
  ctx.save(); ctx.globalAlpha *= a; ctx.imageSmoothingEnabled = false; ctx.translate(x, y - bob); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -img.width * k / 2, -img.height * k, img.width * k, img.height * k); ctx.restore();
}
function villager(t, cx) {
  let x = VX; for (const h of E.hits) if (t >= h) x += 26 * ease.out(prog(t, h, h + .15));
  const angry = t >= E.hits[0], red = E.hits.some(h => t >= h && t < h + .2);
  sprite(angry ? VIL_ANGRY : VIL, 540 + (x - cx), GY, 11, false);
  if (red) sprite(VIL_RED, 540 + (x - cx), GY, 11, false, .5);
  if (t < E.hits[2]) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.bread, 540 + (x - cx) - 75, GY - 150, 70, 70); ctx.restore(); }
  else if (t < E.grab) {                                         // the bread drops
    const u = prog(t, E.hits[2], E.grab), bx = 540 + (lerp(x - 40, 220, u) - cx), by = GY - 150 + 110 * u * u - 80 * Math.sin(Math.PI * u);
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.bread, bx - 35, by, 70, 70); ctx.restore();
  }
}
function golems(t, cx) {
  const step = (x0) => Math.abs(Math.sin(t * 6 + x0)) * 10;
  if (t >= E.golem) sprite(GOL, 540 + (golem1X(t) - cx), GY, 15, false, 1, t < E.fling + .8 ? step(0) : 0);
  if (t >= E.star3) sprite(GOL, 540 + (golem2X(t) - cx), GY, 15, true, 1, t < E.fling ? step(1) : 0);
}
// ------------------------------------------------------------------ the stickman
function hero(t, cx) {
  const x = 540 + (stickX(t) - cx), hip = stickHip(t);
  const running = t >= E.run && t < E.fling || t >= E.walk0 && t < E.hits[0] - .15;
  const ph = Math.sin(t * (t >= E.run ? 16 : 10));
  let pose = { lean: 3, armF: [14, 20], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] }, face = { eyes: 'dot', mouth: 'smile', look: 0 }, dir = 1;
  if (running) pose = { lean: t >= E.run ? 14 : 6, armF: [40 * ph, 30], armB: [-40 * ph, 30], legF: [35 * ph, 15], legB: [-35 * ph, 15] };
  for (const h of E.hits) if (t >= h - .1 && t < h + .1) pose = { lean: 8, armF: [90, 0], armB: [-20, 20], legF: [20, 0], legB: [-20, 0] };
  if (t >= E.hits[0]) face = { eyes: 'flat', mouth: 'smile', look: 0 };
  if (t >= E.golem + .5) face = { eyes: 'wide', mouth: 'o', look: 0 };
  if (t >= E.run) dir = -1;
  if (t >= E.fling && t < E.land) { pose = { lean: 0, armF: [160, 30], armB: [-160, -30], legF: [30, 40], legB: [-30, 40] }; face = { eyes: 'wide', mouth: 'big', look: 0 }; }
  if (t >= E.land) { pose = { lean: 0, armF: [60, 30], armB: [-60, 30], legF: [80, -80], legB: [70, -70] }; face = t >= E.glare + 1.5 ? { eyes: 'wide', mouth: 'o', look: 0 } : { eyes: 'happy', mouth: 'big', look: 0 }; }
  const holdBread = t >= E.grab && t < E.fling;
  return whiteStick({ x, y: hip, dir, pose, face, faceColor: '#111', item: it => { if (holdBread) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.bread, it.hand[0] - 30, it.hand[1] - 50, 64, 64); ctx.restore(); } } });
}
// ------------------------------------------------------------------ HUD: own wanted stars, title, trade card
function starPath(x, y, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
function stars(t) {
  if (t < E.star1 - .2) return;
  const times = [E.star1, E.star2, E.star3, E.star4, E.star5], gone = prog(t, E.escaped, E.escaped + .6);
  const a = prog(t, E.star1 - .2, E.star1) * (1 - prog(t, E.trade - .3, E.trade));
  ctx.save(); ctx.globalAlpha *= a;
  for (let i = 0; i < 5; i++) {
    const x = 1020 - (4 - i) * 92, y = 240, on = t >= times[i], pop = on ? 1 + .5 * (1 - prog(t, times[i], times[i] + .25)) : 1;
    const blink = on && gone === 0 && t >= E.star5 && Math.sin(t * 14) > 0 ? .55 : 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(pop, pop);
    starPath(0, 0, 38); ctx.lineWidth = 8; ctx.strokeStyle = '#000'; ctx.stroke();
    if (on) { ctx.fillStyle = gone > 0 ? `rgba(160,160,160,${1 - gone * .5})` : `rgba(255,214,10,${blink})`; ctx.fill(); }
    ctx.restore();
  }
  if (t >= E.escaped) mcText('ESCAPED!', 790, 320, { k: 5, color: '#7CFF6B', outline: true, alpha: prog(t, E.escaped, E.escaped + .3) * (1 - prog(t, E.glare + 1.2, E.glare + 1.6)) });
  ctx.restore();
}
function title(t) {
  const a = 1 - prog(t, C.g1.start + .2, C.g1.start + .6); if (a <= 0) return;
  const k = .9 + .1 * ease.outBack(prog(t, 0, .35));
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 360); ctx.scale(k, k);
  mcText('MINECRAFT', 0, -70, { k: 12, color: '#ffffff', outline: true });
  ctx.rotate(-.05); mcText('BUT IT\'S GTA', 0, 60, { k: 10, color: '#ff4fa3', outline: true });
  ctx.restore();
}
function glare(t) {                                              // "villagers never forget": the villager inset
  if (t < E.glare || t > E.trade + .2) return;
  const k = ease.outBack(prog(t, E.glare, E.glare + .3)) * (1 - prog(t, E.trade - .2, E.trade + .2));
  ctx.save(); ctx.translate(250, 560); ctx.scale(k, k);
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(0, 0, 170, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 8; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 166, 0, 7); ctx.clip(); sprite(VIL_ANGRY, 0, 230, 13, false);
  ctx.restore();
  if (k > .5) mcText('REMEMBERS', 250, 780, { k: 5, color: '#ff3b30', outline: true, alpha: k });
}
function trade(t) {
  if (t < E.trade) return;
  const k = ease.outBack(prog(t, E.trade, E.trade + .35)), shake = t >= E.price && t < E.price + .4 ? Math.sin(t * 80) * 10 * (1 - prog(t, E.price, E.price + .4)) : 0;
  ctx.save(); ctx.translate(540 + shake, 600); ctx.scale(k, k);
  ctx.fillStyle = '#c6c6c6'; ctx.fillRect(-400, -230, 800, 400); ctx.strokeStyle = '#000'; ctx.lineWidth = 8; ctx.strokeRect(-400, -230, 800, 400);
  ctx.fillStyle = '#fff'; ctx.fillRect(-396, -226, 792, 8); ctx.fillStyle = '#555'; ctx.fillRect(-396, 158, 792, 8);
  mcText('Farmer', 0, -165, { k: 6, color: '#404040' });
  ctx.fillStyle = '#8b8b8b'; ctx.fillRect(-340, -80, 200, 200); ctx.fillRect(140, -80, 200, 200);
  ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.emerald, -320, -60, 160, 160); ctx.drawImage(IMG.bread, 160, -60, 160, 160);
  const expensive = t >= E.price;
  mcText(expensive ? '64' : '1', -150, 105, { k: 8, color: expensive ? '#ff3b30' : '#ffffff', align: 'right', outline: true });
  mcText('6', 330, 105, { k: 8, color: '#ffffff', align: 'right', outline: true });
  ctx.fillStyle = '#404040'; ctx.beginPath(); ctx.moveTo(-60, -10); ctx.lineTo(40, -10); ctx.lineTo(40, -40); ctx.lineTo(100, 20); ctx.lineTo(40, 80); ctx.lineTo(40, 50); ctx.lineTo(-60, 50); ctx.closePath(); ctx.fill();
  if (expensive) { ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-350, -90); ctx.lineTo(-130, 130); ctx.stroke(); }
  ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 'g0', text: 'Minecraft, but it\'s GTA.' },
  { cue: 'g2', text: 'One star. Two stars. The village called the iron police.' },
  { cue: 'g4', text: 'Five stars. He escaped... but villagers never forget.' },
  { cue: 'g5', text: 'Now his bread costs sixty-four emeralds. Follow for part two!' },
]);
const SAY = [['g1', ['Sorry, buddy.', 'I need your bread!']], ['g3', ['Not the iron police!']]];

function draw(t) {
  if (!READY) { init(); READY = true; }
  const cx = camX(t);
  drawSky();
  ctx.save(); ctx.translate(540, GS); ctx.scale(Z, Z); ctx.translate(-540, -GY);
  drawWorld(t, cx); villager(t, cx); golems(t, cx);
  const J0 = hero(t, cx);
  ctx.restore();
  const sc = (x, y) => [540 + (x - 540) * Z, GS + (y - GY) * Z], J = { hd: sc(J0.hd[0], J0.hd[1]), headTop: sc(0, J0.headTop)[1] };
  if (t >= E.fling && t < E.fling + .3) { ctx.save(); ctx.globalAlpha = 1 - prog(t, E.fling, E.fling + .3); text('BONK', J.hd[0] + 80, J.hd[1] + 200, { size: 80, color: '#fff', stroke: '#000', strokeW: 10 }); ctx.restore(); }
  title(t); stars(t); glare(t); trade(t);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  followButton(t, E.follow, 1010, 'FOLLOW FOR PART 2!');
  drawCaptions(CAPS, t, { y: 1480, size: 72, maxW: 940, hi: '#FFE15A' });
}
