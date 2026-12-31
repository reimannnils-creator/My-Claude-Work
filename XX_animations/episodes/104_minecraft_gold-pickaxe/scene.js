// Episode 104 - "POV: you think the gold pickaxe is the best" (POV series after 99 / 103).
// Golden pickaxe: fastest mining speed, but wood-level harvesting (iron ore drops nothing) and durability 32.
// Like-gag in the middle (right after the LIKE click the pickaxe breaks), comment question at the end.
const E = TL.events, C = TL.cues;
const B = 160, FLOOR = 1250, CEIL = FLOOR - 2 * B, ORE_X = 690, S = 1.3, HERO_X = 470, Z = 1.35, GS = 1300;
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
function drawWorld(t) {
  ctx.imageSmoothingEnabled = false;
  for (let y = CEIL - 8 * B; y < H + 2 * B; y += B) for (let x = -360; x < W + 200; x += B) {
    if (y >= CEIL && y < FLOOR && x < ORE_X) continue;
    ctx.drawImage(tex('stone', B), x, y, B + 1, B + 1);
  }
  ctx.fillStyle = '#17141a'; ctx.fillRect(-360, CEIL, ORE_X + 360, 2 * B);
  const g = ctx.createRadialGradient(300, FLOOR - 160, 20, 300, FLOOR - 160, 520); g.addColorStop(0, 'rgba(255,200,120,.35)'); g.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g; ctx.fillRect(-360, CEIL, ORE_X + 360, 2 * B);
  // lower block: stone (fast with gold), upper block: iron ore (no drop with gold)
  for (const [y, name, a, b] of [[FLOOR - B, 'stone', E.s0, E.sbreak], [CEIL, 'ironore', E.i0, E.ibreak]]) {
    ctx.drawImage(tex('stone', B), ORE_X, y, B + 1, B + 1);
    if (t < b) { ctx.drawImage(tex(name, B), ORE_X, y, B + 1, B + 1); if (t >= a) ctx.drawImage(tex('ds' + Math.min(9, Math.floor(10 * prog(t, a, b))), B), ORE_X, y, B + 1, B + 1); }
    else { ctx.fillStyle = '#17141a'; ctx.fillRect(ORE_X, y, B + 1, B + 1); }
  }
  for (let x = -360; x < W + 200; x += B) ctx.drawImage(tex('stone', B), x, FLOOR, B + 1, B + 1);
}
function chips(t, t0, y, col) {
  const age = t - t0; if (age < 0 || age > .8) return;
  const r = rng(Math.floor(t0 * 10));
  for (let i = 0; i < 16; i++) { const vx = (r() - .5) * 600, vy = -200 - r() * 500, s = 14 + r() * 14; ctx.fillStyle = i % 3 ? '#7a7a7a' : col; ctx.globalAlpha = 1 - age / .8; ctx.fillRect(ORE_X + B / 2 + vx * age, y + B / 2 + vy * age + 1400 * age * age, s, s); }
  ctx.globalAlpha = 1;
}
function swing(t) {
  if (t >= E.s0 && t < E.sbreak) return Math.sin((t - E.s0) * 40);
  if (t >= E.i0 && t < E.ibreak) return Math.sin((t - E.i0) * 30);
  return null;
}
function hero(t) {
  const sw = swing(t), broken = t >= E.snap;
  let face = { eyes: 'happy', mouth: 'big', look: 6 }, pose = { lean: 4, armF: [40, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] };
  if (sw !== null) pose = { lean: 8, armF: [60 + 55 * sw, 20], armB: [30, 30], legF: [14, 0], legB: [-10, 0] };
  if (t >= E.ibreak) face = { eyes: 'wide', mouth: 'o', look: 0 };
  if (t >= C.g2.start - .1 && t < C.g3.start) { face = { eyes: 'wide', mouth: 'big', look: -10 * Math.sin(t * 6) }; pose = { lean: 0, armF: [140, 40], armB: [-140, -40], legF: [6, 0], legB: [-6, 0] }; }
  if (t >= C.g3.start) face = { eyes: 'flat', mouth: 'frown', look: 0 };
  if (t >= E.snap) { face = { eyes: 'wide', mouth: 'o', look: 0 }; pose = { lean: 0, armF: [80, 10], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; }
  if (t >= C.g6.start) face = { eyes: 'flat', mouth: 'frown', look: 0 };
  return whiteStick({ x: HERO_X, y: FLOOR - 42 * 2 * S, s: S, dir: 1, pose, face, faceColor: '#111', item: it => {
    if (broken) { if (t < E.snap + .7) { const u = t - E.snap; for (let k = 0; k < 10; k++) { const a = k * .63; ctx.fillStyle = k % 2 ? '#f5d142' : '#8a6a1a'; ctx.globalAlpha = 1 - u / .7; ctx.fillRect(it.hand[0] + Math.cos(a) * 300 * u, it.hand[1] - 40 + Math.sin(a) * 300 * u + 600 * u * u, 18, 18); } ctx.globalAlpha = 1; } return; }
    ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(-.3 + (sw ?? 0) * .7); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.gpick, -16, -100, 110, 110); ctx.restore();
  } });
}
function hook(t) {
  const a = 1 - prog(t, E.i0 - .2, E.i0 + .1); if (a <= 0) return;
  const k = .9 + .1 * ease.outBack(prog(t, 0, .3));
  ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 360); ctx.scale(k, k);
  mcText('POV: YOU THINK GOLD', 0, -50, { k: 7, color: '#ffffff', outline: true }); mcText('IS THE BEST', 0, 50, { k: 9, color: '#f5d142', outline: true });
  ctx.restore();
  if (t >= E.s0) mcText('SPEED: FASTEST!', 540, 560, { k: 6, color: '#7CFF6B', outline: true, alpha: show(t, E.s0) * a });
}
function texts(t) {
  if (t >= E.sbreak && t < E.i0) mcText('+1 COBBLESTONE', 700, 1000 - 80 * prog(t, E.sbreak, E.sbreak + 1), { k: 5, color: '#ffffff', outline: true, alpha: 1 - prog(t, E.i0 - .4, E.i0) });
  if (t >= E.ibreak && t < C.g3.start) mcText('+0 IRON', 700, 820 - 100 * prog(t, E.ibreak, E.ibreak + 1.2), { k: 7, color: '#ff4b3a', outline: true });
  if (t >= E.rule && t < C.g4.start + .2) {
    const k = ease.outBack(prog(t, E.rule, E.rule + .3)) * (1 - prog(t, C.g4.start - .1, C.g4.start + .2));
    ctx.save(); ctx.translate(540, 560); ctx.scale(k, k);
    ctx.fillStyle = 'rgba(16,0,16,.92)'; ctx.fillRect(-420, -190, 840, 380); ctx.strokeStyle = '#3a1a82'; ctx.lineWidth = 8; ctx.strokeRect(-414, -184, 828, 368);
    mcText('Iron Ore needs:', 0, -120, { k: 6, color: '#ffffff' });
    ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.gpick, -330, -60, 160, 160); ctx.drawImage(IMG.spick, 170, -60, 160, 160);
    mcText('X', -250, 150, { k: 9, color: '#ff3b30', outline: true, alpha: show(t, E.rule + .4) }); mcText('OK', 250, 150, { k: 8, color: '#7CFF6B', outline: true, alpha: show(t, E.sx) });
    ctx.restore();
  }
  if (t >= E.likein && t < E.snap + .6) {
    const a = show(t, E.likein) * (1 - prog(t, E.snap + .2, E.snap + .6)), on = t >= E.click, p = on ? 1 + .25 * (1 - prog(t, E.click, E.click + .25)) : 1;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 520); ctx.scale(p, p);
    ctx.fillStyle = on ? '#3EA6FF' : '#2a2a2a'; ctx.shadowColor = '#3EA6FF'; ctx.shadowBlur = on ? 30 : 0; roundRect(-190, -60, 380, 120, 60); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#3EA6FF'; ctx.lineWidth = 6; ctx.stroke(); text(on ? 'LIKED!' : 'LIKE', 0, 4, { size: 60, color: '#fff' }); ctx.restore();
    const cu = ease.inOut(prog(t, E.likein + .3, E.click)), cx = lerp(900, 560, cu), cy = lerp(800, 540, cu), sc = t >= E.click && t < E.click + .12 ? .85 : 1;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(cx, cy); ctx.scale(2.6 * sc, 2.6 * sc); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.3, 13.2); ctx.lineTo(7.4, 20); ctx.lineTo(10, 18.8); ctx.lineTo(7, 12.3); ctx.lineTo(12.5, 12.2); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke(); ctx.restore();
  }
  if (t >= E.n32) { const p = ease.outBack(prog(t, E.n32, E.n32 + .35)); ctx.save(); ctx.translate(540, 520); ctx.scale(p, p); mcText('DURABILITY: 32', 0, 0, { k: 8, color: '#f5d142', outline: true }); ctx.restore(); }
}
const CAPS = buildCaptions([
  { cue: 'g1', text: 'And it really is the fastest. But then: iron ore.' },
  { cue: 'g3', text: 'Gold mines like wood. Iron ore needs at least a stone pickaxe.' },
  { cue: 'g4', text: 'Hit like if you fell for gold too.' },
  { cue: 'g6', text: 'Gold lasts only thirty-two blocks. Which pickaxe is your favorite? Comment below!' },
]);
const SAY = [['g0', ['Gold pickaxe! The fastest', 'pickaxe in the game!']], ['g2', ['Where is my iron?!']], ['g5', ['And now it broke?!']]];
function draw(t) {
  ctx.fillStyle = '#0b0a0d'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(540, GS); ctx.scale(Z, Z); ctx.translate(-600, -FLOOR);
  drawWorld(t); chips(t, E.sbreak, FLOOR - B, '#9a9a9a'); chips(t, E.ibreak, CEIL, '#d8af93');
  const J0 = hero(t);
  ctx.restore();
  const J = { hd: [540 + (J0.hd[0] - 600) * Z, GS + (J0.hd[1] - FLOOR) * Z], headTop: GS + (J0.headTop - FLOOR) * Z };
  hook(t); texts(t);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  followButton(t, E.cmt, 680, 'COMMENT BELOW!');
  drawCaptions(CAPS, t, { y: 1500, size: 72, maxW: 940, hi: '#FFE15A' });
}
