// Episode 271: weekly recap tower, 1,150 (20.12.) -> 1,920 (27.12.) = 770 new subscribers, 1 block = 10. Names are real commenters of 26./27.12. who asked to be in the tower.
const E = TL.events, C = TL.cues;
const NAMES = ['@HalloweenMaisie', '@Therollysduo', '@AceWareFr', '@pumpkin-v5g', '@andreavitanyi3078'];
const MORE = 48, N = 77;                          // 35 different commenters since the last tower minus the five on it
const COLX = [-2.15, -1.15, .05, 1.25, 2.75], FZ = 9, NAMEDY = [-118, -58, -178, 0, -192];
// 77 blocks: 9x4 + 7x4 + 5x2 + 3, mined from the top, front row first
const BLOCKS = (() => { const out = []; [[1, 4, 4], [2, 3, 4], [3, 2, 2]].forEach(([y, hw, depth]) => { for (let x = -hw; x <= hw; x++) for (let d = 0; d < depth; d++) out.push({ x, y, z: 8 + d }); }); out.push({ x: -5, y: 1, z: 8 }, { x: 5, y: 1, z: 8 }, { x: 0, y: 4, z: 8 }); out.sort((a, b) => b.y - a.y || a.z - b.z || a.x - b.x); return out; })();
const tau = i => E.start + (E.end - E.start) * i / BLOCKS.length;
BLOCKS.forEach((b, i) => b.t = tau(i));
const height = (x, t) => BLOCKS.reduce((h, b) => (b.x === Math.round(x) && b.z === FZ && t < b.t ? Math.max(h, b.y + 1) : h), 1);   // top of the column under a figure
const smoothH = (x, t) => { let s = 0; for (let k = 0; k < 6; k++) s += height(x, t - k * .045); return s / 6; };
let W0 = null, caps = null;
function setup() {
  if (W0) return;
  W0 = XM.build({ path: false, tree: [0, 17], cabin: [-9, 21], forest: 90, trees: [[-9, 12, 7], [9, 13, 8], [-7, 8, 6], [8, 7, 6]], lanterns: [[-5, 7], [5, 7]], presents: [[-2, 1, 12], [2, 1, 12, 'gold_block', 'red_wool'], [-1, 1, 11, 'lapis_block', 'white_wool', .8], [1, 1, 13], [3, 1, 11]] });
  caps = buildCaptions([{ cue: 'u0', text: 'Every ten new subscribers, I mine one block!' }, { cue: 'u1', text: 'Seven hundred and seventy new subscribers in one week! You are amazing!' }, { cue: 'u2', text: "Halloween Maisie, you're in the tower! Comment, and you're next!" }]);
}
const swing = (t, t0) => { const k = (((t - t0) / .3) % 1 + 1) % 1; return k < .6 ? ease.inOut(k / .6) : 1 - ease.in((k - .6) / .4); };
function draw(t) {
  setup();
  const mined = BLOCKS.filter(b => t >= b.t).length, mining = t >= E.start && t < E.end + .1;
  const intro = ease.inOut(prog(t, 0, 1.4)), rev = ease.inOut(prog(t, E.end - .6, E.reveal + 1.2));
  const cam = { pos: [0, lerp(5.9, 4.6, intro) - .25 * rev, lerp(-7.2, -5.2, intro) + 1.0 * rev], yaw: 0, pitch: -.068 + .02 * rev, fov: 58 };
  XM.world3(W0, t, cam, () => {
    const m = new VG.Mesh();
    for (const b of BLOCKS) if (t < b.t) m.v.push(...XM.cubeMesh(IMG.packed_ice, b.x, b.y + .5, b.z, .985, 0, (b.x + b.y + b.z) % 2 ? [1.0, 1.04, 1.16] : [1.12, 1.16, 1.3]).v);
    if (m.v.length) VG.draw(m);
    VG.draw(VG.parts(W3.snowGolem({ arm: .7 + Math.sin(t * 5) * (t > E.reveal ? .45 : .12) }), { x: 3.3, y: 1, z: 12.2, yaw: Math.PI * 1.15, scale: 1.05 }));
  });
  XM.lightGlows(W0, t);
  // -------------------------------------------------------- commenters on top of the pile
  const names = [];
  COLX.forEach((x, i) => {
    const h = smoothH(x, t), falling = Math.abs(smoothH(x, t) - smoothH(x, t + .2)) > .08, cheer = t > E.reveal + i * .08;
    const hop = cheer ? Math.abs(Math.sin((t - E.reveal) * 6 + i)) * .28 : 0;
    const pose = falling ? XM.pose(t + i, { armF: [150, 25], armB: [-150, -25], legF: [18, -30], legB: [-18, -30] }) : cheer ? XM.pose(t, { armF: [150 + Math.sin(t * 13 + i) * 20, 20], armB: [-150 - Math.sin(t * 13 + i) * 20, -20] }) : XM.pose(t + i * .9, { armF: [i % 2 ? 140 + Math.sin(t * 8 + i) * 22 : 14, 18] });
    const m = XM.man(x, FZ, { t: t + i, pose, face: falling ? { eyes: 'wide', mouth: 'o' } : { eyes: cheer ? 'happy' : 'dot', mouth: cheer ? 'big' : 'smile', look: -x * 2 }, lift: h - 1 + hop, size: .72, dir: x > 0 ? -1 : 1, shadow: false, hat: true });
    names.push([NAMES[i], m.J.hd[0], m.J.hd[1] - 70 * m.s + NAMEDY[i]]);
  });
  // -------------------------------------------------------- the miner
  const w = XM.walk(t, t, -5.0, -2.3, 0, 1.2);
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 6 };
  if (mining) { const k = swing(t, E.start); pose = XM.pose(t, { armF: [lerp(55, 140, k), lerp(10, 40, k)], armB: [25 - 40 * k, 30], lean: lerp(14, -3, k), legF: [16, -14], legB: [-14, -6] }); face = { eyes: 'flat', mouth: k < .3 ? 'open' : 'flat', look: 7 }; }
  if (t >= E.reveal) { pose = XM.pose(t, { armF: [150 + Math.sin(t * 12) * 18, 20], armB: [-40, 30] }); face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  const talk = XM.talk(t, 'u0') || XM.talk(t, 'u1') || XM.talk(t, 'u2'); if (talk) face.mouth = talk;
  const me = XM.man(w.x, 6.6, { t, pose, face });
  if (t < E.reveal) { const h = me.J.armF[2], el = me.J.armF[1], a = Math.atan2(h[1] - el[1], h[0] - el[0]); XM.item('iron_pickaxe', h[0] + Math.cos(a) * 34 * me.s, h[1] + Math.sin(a) * 34 * me.s, 110 * me.s, a + Math.PI / 4); }
  // snow chunks of every freshly mined block
  for (const b of BLOCKS) { const a = (t - b.t) / .45; if (a >= 0 && a < 1) { const p = VG.proj(b.x, b.y + .5, b.z - .4); XM.burst(p[0], p[1], a, 6, 90, 120, ['#cfe4ff', '#8fb8f5', '#ffffff'], 30); } }
  XM.snow(t);
  // -------------------------------------------------------- reveal: tree star, fireworks
  if (t >= E.reveal) {
    const a = t - E.reveal; if (W0.tree) { const s = VG.proj(...W0.tree.star); ctx.save(); ctx.globalCompositeOperation = 'lighter'; XM.glow(s[0], s[1], 120 + 160 * ease.out(Math.min(1, a / .5)), 'rgba(255,225,120,A)', .75); ctx.restore(); }
    for (const [t0, x, y, col] of [[.4, 210, 420, '255,90,90'], [1.0, 860, 330, '120,255,140'], [1.55, 500, 520, '255,220,90'], [2.3, 300, 300, '150,190,255'], [2.9, 800, 480, '255,120,230']]) { const k = a - t0; if (k > 0 && k < 1.1) for (let i = 0; i < 38; i++) { const g = i / 38 * 6.28, d = 250 * ease.out(Math.min(1, k / .6)) * (.55 + (i % 5) * .11); ctx.fillStyle = 'rgba(' + col + ',' + (1 - k / 1.1) + ')'; ctx.fillRect(x + Math.cos(g) * d, y + Math.sin(g) * d + k * k * 90, 13, 13); } }
  }
  // -------------------------------------------------------- texts
  for (const [s, x, y] of names) { const me = s === NAMES[0] && t >= TL.cues.u2.speech[0] - .1, k = me ? 4.6 : 3.3, wdt = s.length * 6 * k, nx = clamp(x, wdt / 2 + 14, W - wdt / 2 - 14), ny = (t < E.end ? Math.max(y, 420) : y) - (me ? 104 : 0); mcText(s, nx, ny, { k, color: me ? '#ffd23f' : '#ffffff', outline: true, alpha: prog(t, .6, 1.0) });
    if (me) { const ay = ny + 34 + Math.abs(Math.sin(t * 6)) * 14; ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - 26, ay); ctx.lineTo(x + 26, ay); ctx.lineTo(x, ay + 34); ctx.closePath(); ctx.stroke(); ctx.fill(); } }
  if (t < E.start) { const k = ease.outBack(prog(t, .1, .5)); ctx.save(); ctx.translate(540, 250); ctx.scale(k, k); mcText('770 NEW SUBS!', 0, -45, { k: 11, color: '#ffd23f', outline: true }); mcText('1 BLOCK = 10 SUBS', 0, 75, { k: 6, color: '#ffffff', outline: true }); ctx.restore(); }
  else if (t < E.thanks) { const pop = t < E.end ? 1 : 1 + .1 * Math.sin(Math.min(1, (t - E.end) / .35) * Math.PI); ctx.save(); ctx.translate(540, 240); ctx.scale(pop, pop); if (t >= E.reveal) { mcText('1,920', 0, -10, { k: 19, color: '#ffd23f', outline: true }); } else mcText('+' + mined * 10 + ' SUBS', 0, 0, { k: 13, color: mined >= N ? '#7CFF6B' : '#ffd23f', outline: true }); ctx.restore(); mcText(t >= E.reveal ? 'SUBSCRIBERS!' : mined + ' / ' + N + ' BLOCKS', 540, 360, { k: t >= E.reveal ? 7 : 5, color: '#ffffff', outline: true }); }
  else { const k = ease.outBack(prog(t, E.thanks, E.thanks + .4)); ctx.save(); ctx.translate(540, 250); ctx.scale(k, k); ctx.fillStyle = 'rgba(16,0,16,.82)'; roundRect(-470, -100, 940, 220, 22); ctx.fill(); mcText('THANK YOU!', 0, -40, { k: 9, color: '#7CFF6B', outline: true }); mcText('AND ' + MORE + ' MORE COMMENTERS!', 0, 60, { k: 5.5, color: '#ffffff', outline: true }); ctx.restore(); followButton(t, E.thanks + .5, 1500, 'FOLLOW + COMMENT!'); }
  if (t >= C.u2.speech[0] - .1) XM.card(t - C.u2.speech[0] + .1, '@HalloweenMaisie', 'Can I be in the next tower? I suscribed', '#f39c12', 520);
  drawCaptions(caps, t, { y: 1660, size: 76, maxW: 940 });
  XM.mark();
}
