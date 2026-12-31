// Episode 153 (clean look, series YOU DECIDE / Math answer to 147) - squares on a chessboard: size k has (9-k)^2 positions: 64 + 49 + 36 + 25 + 16 + 9 + 4 + 1 = 204. Pure function of t.
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'd1', text: "Yesterday's question: how many squares are on a chessboard?" },
  { cue: 'd2', text: 'Sixty-four small ones. Forty-nine of size two. Thirty-six of size three.' },
  { cue: 'd3', text: 'And so on, down to one big square.' },
  { cue: 'd4', text: 'Add them all up: two hundred four! Did you guess right? Comment below!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const CS = 88, BX = 188, BY = 420, COLS = [CL.white, CL.gold, CL.green, '#7DD3FC', '#C4B5FD', '#FDA4AF', '#FDBA74', CL.white];
const CNT = k => (9 - k) * (9 - k);
const sizeAt = t => { let k = 0; for (let i = 0; i < 8; i++) if (t >= E.ks[i]) k = i + 1; return k; };
const sumTo = k => { let s = 0; for (let i = 1; i <= k; i++) s += CNT(i); return s; };
function board(t) {
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const a = ease.out(prog(t, .3 + (i + j) * .035, .55 + (i + j) * .035)); if (a <= 0) continue;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(BX + i * CS + CS / 2, BY + j * CS + CS / 2); ctx.scale(.7 + .3 * a, .7 + .3 * a);
    cRect(-CS / 2 + 3, -CS / 2 + 3, CS - 6, CS - 6, 9, (i + j) % 2 ? '#202024' : '#111114', CL.dim, 3); ctx.restore();
  }
}
// every k x k position as a faint outline (the lattice shows HOW MANY there are), the first one bright
function sizes(t) {
  const k = sizeAt(t); if (!k) return;
  const t0 = E.ks[k - 1], col = COLS[k - 1], a = ease.out(prog(t, t0, t0 + .3)), n = 9 - k;
  ctx.save();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const d = (i + j) * .02, aa = clamp((t - t0 - d) * 6); if (aa <= 0) continue;
    cRect(BX + i * CS + 5, BY + j * CS + 5, k * CS - 10, k * CS - 10, 8, col + '10', col, 3, aa * (k === 1 ? .0 : (k >= 7 ? 1 : .5)));
  }
  const pu = .6 + .4 * Math.sin((t - t0) * 6);
  if (k > 1) cRect(BX + 5, BY + 5, k * CS - 10, k * CS - 10, 8, col + (k >= 7 ? '10' : '33'), col, 9 + 3 * pu, a);
  else { ctx.globalAlpha = a * .9; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) cRect(BX + i * CS + 3, BY + j * CS + 3, CS - 6, CS - 6, 9, col + '22', col, 3); }
  ctx.restore();
  cRing(BX + k * CS / 2, BY + k * CS / 2, t0, t, col, 100 + k * 40); cSparks(BX + k * CS, BY, t0, t, col, 10, 150, k);
}
function counter(t) {
  const k = sizeAt(t); if (!k) return;
  const t0 = E.ks[k - 1], col = COLS[k - 1], u = ease.out(prog(t, t0, t0 + .3));
  ctx.save(); ctx.globalAlpha *= clamp(u * 1.5);
  cMono(k + ' x ' + k + ':  ' + CNT(k), 540, 1190 + (1 - u) * 14, { size: 66, color: col });
  ctx.restore();
  const prev = sumTo(k - 1), cur = sumTo(k), v = Math.round(lerp(prev, cur, ease.out(prog(t, t0 + .05, t0 + .3)))), fin = t >= E.fin;
  cText('TOTAL', 540, 1262, { size: 32, color: CL.gray, weight: '700' });
  const pop = fin ? 1 + .12 * Math.exp(-(t - E.fin) * 6) * Math.cos((t - E.fin) * 20) : 1;
  ctx.save(); ctx.translate(540, 1370); ctx.scale(pop, pop); cMono(String(v), 0, 0, { size: 130, color: fin ? CL.gold : CL.white }); ctx.restore();
  if (fin) { cRing(540, 1370, E.fin, t, CL.gold, 300); cSparks(540, 1370, E.fin, t, CL.gold, 18, 260, 11); }
}
function draw(t) {
  cBg(t); cSeries();
  ixcBack(t, .25, E.back1, { line1: 'YESTERDAY', value: 'HOW MANY SQUARES?', y: 175 });
  cHook(t, [[{ s: 'Count ' }, { s: 'every', c: CL.gold }, { s: ' size' }]], .3, { size: 92, y: 320 });
  cCam(t, () => { board(t); sizes(t); counter(t); }, 770, .025);
  cDrawCaps(caps, t, { y: 1700, size: 100 });
  cWatermark();
}
