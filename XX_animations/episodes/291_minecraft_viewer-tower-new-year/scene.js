// Episode 291: New Year's Eve tower. 2,270 subscribers = 227 blocks of packed ice (1 block = 10). Names are real commenters since the last tower.
const E = TL.events, C = TL.cues;
const NAMES = ['@alexis-f-z91', '@Ellis_mine', '@sargentmaxis', '@chelseadawn881', '@imjust89'];
const MORE = 22, N = 227;                          // different commenters since the last tower minus the five on it
const COLX = [-2.15, -1.15, .05, 1.25, 2.75], FZ = 9, NAMEDY = [-118, -58, -178, 0, -192];
// 227 blocks: five layers of 9 x 5 plus two on top; they drop into place from the sky, bottom layer first
const BLOCKS = (() => { const out = []; for (let y = 1; y <= 5; y++) for (let d = 0; d < 5; d++) for (let x = -4; x <= 4; x++) out.push({ x, y, z: 8 + d }); out.push({ x: -4, y: 6, z: 12 }, { x: 4, y: 6, z: 12 }); return out; })();
const tau = i => E.start + (E.end - E.start) * i / BLOCKS.length;
BLOCKS.forEach((b, i) => b.t = tau(i));
const height = (x, t) => BLOCKS.reduce((h, b) => (b.x === Math.round(x) && b.z === FZ && t >= b.t ? Math.max(h, b.y + 1) : h), 1);   // top of the column under a figure
const smoothH = (x, t) => { let s = 0; for (let k = 0; k < 6; k++) s += height(x, t - k * .045); return s / 6; };
let W0 = null, caps = null;
function setup() {
  if (W0) return;
  W0 = XM.build({ path: false, tree: [0, 18], cabin: [-10, 22], forest: 90, trees: [[-9, 12, 7], [9, 13, 8], [-7, 8, 6], [8, 7, 6]], lanterns: [[-5, 7], [5, 7]], presents: [[-2, 1, 12], [2, 1, 12, 'gold_block', 'red_wool'], [-1, 1, 11, 'lapis_block', 'white_wool', .8], [1, 1, 13], [3, 1, 11]] });
  caps = buildCaptions([{ cue: 'u0', text: 'Last tower of the year! Every block is 10 subscribers!' }, { cue: 'u1', text: '2270 subscribers! Thank you for this year!' }, { cue: 'u2', text: 'Happy New Year! Comment, and you could be in the first tower of 2027!' }]);
}
function rocket(k, x, y, col, n = 40, R = 260) {                  // one firework burst, k = seconds since it opened
  if (k <= 0 || k > 1.2) return;
  for (let i = 0; i < n; i++) { const g = i / n * 6.283, d = R * ease.out(Math.min(1, k / .6)) * (.5 + (i % 5) * .12); ctx.fillStyle = 'rgba(' + col + ',' + Math.max(0, 1 - k / 1.2) + ')'; ctx.fillRect(x + Math.cos(g) * d, y + Math.sin(g) * d + k * k * 90, 13, 13); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; XM.glow(x, y, R * .9, 'rgba(' + col + ',A)', Math.max(0, .35 - k * .5)); ctx.restore();
}
function draw(t) {
  setup();
  const placed = BLOCKS.filter(b => t >= b.t).length, building = t >= E.start && t < E.end + .1;
  const intro = ease.inOut(prog(t, 0, 1.4)), rise = ease.inOut(prog(t, E.start, E.end));
  const cam = { pos: [0, lerp(5.6, 6.3, intro) + .3 * rise, lerp(-9.6, -8.4, intro) - .4 * rise], yaw: 0, pitch: -.058, fov: 58 };
  XM.world3(W0, t, cam, () => {
    const m = new VG.Mesh();
    for (const b of BLOCKS) if (t >= b.t - .22) { const f = 1 - clamp((t - (b.t - .22)) / .22); m.v.push(...XM.cubeMesh(IMG.packed_ice, b.x, b.y + .5 + f * f * 4.5, b.z, .985, 0, (b.x + b.y + b.z) % 2 ? [1.0, 1.04, 1.16] : [1.12, 1.16, 1.3]).v); }
    if (m.v.length) VG.draw(m);
    VG.draw(VG.parts(W3.snowGolem({ arm: .7 + Math.sin(t * 5) * (t > E.reveal ? .45 : .12) }), { x: 5.4, y: 1, z: 11.4, yaw: Math.PI * 1.15, scale: 1.05 }));
  });
  // rockets in the night sky behind the tower
  for (const [t0, x, y, col] of [[.5, 180, 620, '255,90,90'], [2.2, 900, 560, '120,255,140'], [4.3, 260, 480, '150,190,255'], [6.0, 830, 640, '255,220,90']]) rocket(t - t0, x, y, col, 30, 180);
  XM.lightGlows(W0, t);
  // -------------------------------------------------------- commenters on top of the pile
  const names = [];
  COLX.forEach((x, i) => {
    const h = smoothH(x, t), falling = Math.abs(smoothH(x, t) - smoothH(x, t + .2)) > .08, cheer = t > E.reveal + i * .08;
    const hop = cheer ? Math.abs(Math.sin((t - E.reveal) * 6 + i)) * .28 : 0;
    const pose = falling ? XM.pose(t + i, { armF: [70, 25], armB: [-70, -25], legF: [18, -30], legB: [-18, -30] }) : cheer ? XM.pose(t, { armF: [150 + Math.sin(t * 13 + i) * 20, 20], armB: [-150 - Math.sin(t * 13 + i) * 20, -20] }) : XM.pose(t + i * .9, { armF: [i % 2 ? 140 + Math.sin(t * 8 + i) * 22 : 14, 18] });
    const m = XM.man(x, FZ, { t: t + i, pose, face: falling ? { eyes: 'happy', mouth: 'o' } : { eyes: cheer ? 'happy' : 'dot', mouth: cheer ? 'big' : 'smile', look: -x * 2 }, lift: h - 1 + hop, size: .95, dir: x > 0 ? -1 : 1, shadow: false, hat: true });
    names.push([NAMES[i], m.J.hd[0], m.J.hd[1] - 70 * m.s + NAMEDY[i]]);
  });
  // -------------------------------------------------------- the creator in front
  const w = XM.walk(t, t, -5.0, -2.2, 0, 1.2);
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 6 };
  if (building) { pose = XM.pose(t, { armF: [95 + Math.sin(t * 9) * 25, 25], armB: [-30, 30] }); }
  if (t >= E.reveal) { pose = XM.pose(t, { armF: [108 + Math.sin(t * 12) * 16, 14], armB: [-108 - Math.sin(t * 12) * 16, -14] }); face = { eyes: 'happy', mouth: 'big', look: 0 }; }
  const talk = XM.talk(t, 'u0') || XM.talk(t, 'u1') || XM.talk(t, 'u2'); if (talk) face.mouth = talk;
  XM.man(w.x, 4.6, { t, pose, face });
  // snow dust where a block has just landed (every 4th, to keep it readable)
  BLOCKS.forEach((b, i) => { const a = (t - b.t) / .35; if (i % 4 === 0 && a >= 0 && a < 1) { const p = VG.proj(b.x, b.y + 1, b.z - .5); XM.burst(p[0], p[1], a, 4, 50, 70, ['#cfe4ff', '#ffffff'], 18); } });
  XM.snow(t);
  // -------------------------------------------------------- reveal: tree star, fireworks
  if (t >= E.reveal) {
    const a = t - E.reveal; if (W0.tree) { const s = VG.proj(...W0.tree.star); ctx.save(); ctx.globalCompositeOperation = 'lighter'; XM.glow(s[0], s[1], 120 + 160 * ease.out(Math.min(1, a / .5)), 'rgba(255,225,120,A)', .75); ctx.restore(); }
    const COLS = ['255,90,90', '120,255,140', '255,220,90', '150,190,255', '255,160,60'];
    for (let i = 0; i < 16; i++) rocket(a - .1 - i * .5, 150 + (i * 347) % 790, 420 + (i * 181) % 330, COLS[i % 5], 40, 230 + (i % 3) * 50);
  }
  // -------------------------------------------------------- texts
  for (const [s, x, y] of names) { const me = false, k = me ? 4.6 : 3.3, wdt = s.length * 6 * k, nx = clamp(x, wdt / 2 + 14, W - wdt / 2 - 14), ny = (t < E.end ? Math.max(y, 420) : y) - (me ? 104 : 0); mcText(s, nx, ny, { k, color: me ? '#ffd23f' : '#ffffff', outline: true, alpha: prog(t, .6, 1.0) });
    if (me) { const ay = ny + 34 + Math.abs(Math.sin(t * 6)) * 14; ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - 26, ay); ctx.lineTo(x + 26, ay); ctx.lineTo(x, ay + 34); ctx.closePath(); ctx.stroke(); ctx.fill(); } }
  if (t < E.start) { const k = ease.outBack(prog(t, .1, .5)); ctx.save(); ctx.translate(540, 250); ctx.scale(k, k); mcText('LAST TOWER OF 2026', 0, -45, { k: 8, color: '#ffd23f', outline: true }); mcText('1 BLOCK = 10 SUBS', 0, 75, { k: 6, color: '#ffffff', outline: true }); ctx.restore(); }
  else if (t < E.thanks) { const pop = t < E.end ? 1 : 1 + .1 * Math.sin(Math.min(1, (t - E.end) / .35) * Math.PI); ctx.save(); ctx.translate(540, 240); ctx.scale(pop, pop); mcText(t >= E.reveal ? '2,270' : String(placed * 10).replace(/\B(?=(\d{3})+$)/, ','), 0, -10, { k: 19, color: '#ffd23f', outline: true }); ctx.restore(); mcText(t >= E.reveal ? 'SUBSCRIBERS!' : placed + ' / ' + N + ' BLOCKS', 540, 390, { k: t >= E.reveal ? 7 : 5, color: '#ffffff', outline: true }); }
  else if (t < E.year) { const k = ease.outBack(prog(t, E.thanks, E.thanks + .4)); ctx.save(); ctx.translate(540, 250); ctx.scale(k, k); ctx.fillStyle = 'rgba(16,0,16,.82)'; roundRect(-470, -100, 940, 220, 22); ctx.fill(); mcText('THANK YOU!', 0, -40, { k: 9, color: '#7CFF6B', outline: true }); mcText('AND ' + MORE + ' MORE COMMENTERS!', 0, 60, { k: 5.5, color: '#ffffff', outline: true }); ctx.restore(); }
  else { const k = ease.outBack(prog(t, E.year, E.year + .4)); ctx.save(); ctx.translate(540, 250); ctx.scale(k, k); mcText('HAPPY', 0, -90, { k: 11, color: '#ffffff', outline: true }); mcText('NEW YEAR!', 0, 30, { k: 13, color: '#ffd23f', outline: true }); ctx.restore(); followButton(t, E.year + .5, 1500, 'FOLLOW + COMMENT!'); }
  drawCaptions(caps, t, { y: 1660, size: 76, maxW: 940 });
  XM.mark();
}
