// Episode 147 (clean look, Math cliffhanger) - chessboard squares, part 1: 8x8 board, "64, right?" - but a 2x2, a 4x4 and the whole board are squares too. How many in total? Comment your number, answer (204) = episode 153.
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'c1', text: 'How many squares are on a chessboard? Sixty-four, right?' },
  { cue: 'c2', text: 'Wait. Look at this one. And this one. Those are squares too!' },
  { cue: 'c3', text: 'So how many are there in total? Comment your number. The answer comes in the next video!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const CS = 88, BX = 188, BY = 420;                                         // cell size, board origin
const SQ = [{ i: 1, j: 1, n: 2, t: E.sq1, c: CL.gold }, { i: 3, j: 2, n: 4, t: E.sq2, c: CL.green }, { i: 0, j: 0, n: 8, t: E.sq3, c: CL.white }];
function board(t) {
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const a = ease.out(prog(t, .3 + (i + j) * .035, .55 + (i + j) * .035)); if (a <= 0) continue;
    const flash = t >= E.sixty ? Math.exp(-(t - E.sixty - (i + j) * .02) * 5) * (t - E.sixty - (i + j) * .02 > 0 ? 1 : 0) : 0;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(BX + i * CS + CS / 2, BY + j * CS + CS / 2); ctx.scale(.7 + .3 * a, .7 + .3 * a);
    cRect(-CS / 2 + 3, -CS / 2 + 3, CS - 6, CS - 6, 9, (i + j) % 2 ? '#202024' : '#111114', flash > .05 ? CL.white : CL.dim, 3);
    if (flash > .02) cRect(-CS / 2 + 3, -CS / 2 + 3, CS - 6, CS - 6, 9, 'rgba(255,255,255,' + (flash * .5) + ')', null);
    ctx.restore();
  }
}
function outlines(t) {
  for (const q of SQ) {
    if (t < q.t) continue;
    const k = ease.outBack(prog(t, q.t, q.t + .35)), pu = .6 + .4 * Math.sin((t - q.t) * 6), x = BX + q.i * CS, y = BY + q.j * CS, s = q.n * CS;
    ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.scale(.85 + .15 * clamp(k), .85 + .15 * clamp(k)); ctx.translate(-s / 2, -s / 2); ctx.globalAlpha *= clamp(k * 1.6);
    ctx.fillStyle = q.c + '14'; roundRect(0, 0, s, s, 8); ctx.fill();
    cRect(0, 0, s, s, 8, null, q.c, 9 + 4 * pu); ctx.restore();
    cRing(x + s / 2, y + s / 2, q.t, t, q.c, 120 + q.n * 22); cSparks(x + s, y, q.t, t, q.c, 10, 150, q.n);
  }
}
function counter(t) {
  if (t < E.sixty - .1) return;
  const a = show(t, E.sixty - .1, .3), y = 1170;
  const n = Math.round(cCount(t, E.sixty, E.sixty + .8, 0, 64)), plus = t >= E.plus, k = ease.outBack(prog(t, E.plus, E.plus + .4));
  ctx.save(); ctx.globalAlpha *= a;
  const w64 = measure('64', 100, 'bold', CMONO), wp = plus ? measure(' + ', 100, 'bold', CMONO) + measure('?', 100, 'bold', CMONO) : 0, x0 = 540 - (w64 + wp) / 2;
  cMono(String(n), x0, y, { size: 100, color: CL.white, align: 'left' });
  if (plus) { cMono(' + ', x0 + w64, y, { size: 100, color: CL.gray, align: 'left' }); ctx.save(); ctx.translate(x0 + w64 + measure(' + ', 100, 'bold', CMONO) + measure('?', 100, 'bold', CMONO) / 2, y + Math.sin(t * 6) * 6); ctx.scale(.6 + .4 * clamp(k), .6 + .4 * clamp(k)); cMono('?', 0, 0, { size: 100, color: CL.gold }); ctx.restore(); }
  ctx.restore();
}
function draw(t) {
  cBg(t); cSeries();
  cHook(t, [[{ s: 'How many ' }, { s: 'squares', c: CL.gold }, { s: '?' }]], .1, { size: 96, y: 250 });
  cText('ON A CHESSBOARD', 540, 348, { size: 36, color: CL.gray, weight: '700', alpha: show(t, .5, .5) });
  cCam(t, () => { board(t); outlines(t); counter(t); }, 770, .03);
  ixcAsk(t, E.ask, { title: 'COMMENT YOUR NUMBER', opts: [{ l: '? SQUARES', c: CL.gold }], hs: [E.hA], foot: 'ANSWER IN THE NEXT VIDEO', footT: E.foot, y: 1300 });
  cDrawCaps(caps, t, { y: 1790, size: 100 });
  cWatermark();
}
