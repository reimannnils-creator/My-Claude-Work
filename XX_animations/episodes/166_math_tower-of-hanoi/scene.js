// Episode 166 (clean look) - Tower of Hanoi: 1 disk = 1 move, 2 = 3, 3 = 7 (real solutions are replayed), n disks = 2^n - 1; 64 disks = 18,446,744,073,709,551,615 moves; question: 10 disks (1023).
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 't0', text: 'Tower of Hanoi: move all disks to the last peg. A big disk never goes on a small one.' },
  { cue: 't1', text: 'One disk: one move.' },
  { cue: 't2', text: 'Two disks: three moves. Three disks: seven moves.' },
  { cue: 't3', text: 'Every new disk doubles the moves, plus one.' },
  { cue: 't4', text: 'So n disks need two to the n, minus one moves.' },
  { cue: 't5', text: 'Sixty-four disks need eighteen quintillion moves. At one move per second, that is hundreds of billions of years.' },
  { cue: 't6', text: 'How many moves for ten disks? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const PX = [220, 540, 860], BASE = 1160, DH = 46, DCOL = [CL.gold, CL.white, CL.green];
const hmoves = (n, a = 0, b = 2, c = 1) => n === 0 ? [] : [...hmoves(n - 1, a, c, b), [a, b], ...hmoves(n - 1, c, b, a)];
const dw = d => 90 + 80 * d;
function pegs(t, n, ta, tb, alpha) {
  const mv = hmoves(n), p = clamp((t - ta) / (tb - ta)) * mv.length, k = Math.min(mv.length, Math.floor(p)), f = k >= mv.length ? 0 : p - k;
  const st = [[], [], []]; for (let i = n - 1; i >= 0; i--) st[0].push(i);
  for (let j = 0; j < k; j++) { const d = st[mv[j][0]].pop(); st[mv[j][1]].push(d); }
  let lift = null;
  if (k < mv.length && f > 0) { const [a, b] = mv[k], d = st[a].pop(), u = f, x = lerp(PX[a], PX[b], ease.inOut(clamp((u - .25) / .5))), up = u < .25 ? u / .25 : (u > .75 ? (1 - u) / .25 : 1); lift = { d, x, y: BASE - st[a].length * DH - 0 - up * 0, up, b }; lift.y = lerp(BASE - (st[a].length) * DH - DH, 760, ease.inOut(up)); if (u > .5) lift.y = lerp(BASE - st[b].length * DH - DH, 760, ease.inOut(up)); }
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.fillStyle = CL.dim; ctx.fillRect(100, BASE, 880, 14);
  for (const x of PX) { ctx.fillStyle = CL.gray; ctx.fillRect(x - 8, 800, 16, BASE - 800); }
  st.forEach((s, i) => s.forEach((d, j) => cRect(PX[i] - dw(d) / 2, BASE - (j + 1) * DH, dw(d), DH - 6, 12, DCOL[d], null)));
  if (lift) cRect(lift.x - dw(lift.d) / 2, lift.y, dw(lift.d), DH - 6, 12, DCOL[lift.d], null);
  ctx.restore();
  return k + (f > .85 ? 1 : 0);
}
function phase(t) {
  let n = 0, ta = 0, tb = 1, label = '', cnt = 0, a = 1;
  if (t < E.m1) { n = 3; ta = tb = 1e9; label = '3 disks'; }
  else if (t < E.m2) { n = 1; ta = E.m1; tb = E.m1b; label = '1 disk'; }
  else if (t < E.m3a) { n = 2; ta = E.m2; tb = E.m2b; label = '2 disks'; }
  else if (t < E.end) { n = 3; ta = E.m3a; tb = E.m3b; label = '3 disks'; }
  else return;
  a = show(t, .15, .4) * (1 - prog(t, E.end - .05, E.end + .35));
  cnt = pegs(t, n, ta, tb, a);
  ctx.save(); ctx.globalAlpha *= a;
  if (t >= E.m1) cRuns([{ s: label, c: CL.white }, { s: '   moves: ', c: CL.gray }, { s: String(cnt), c: CL.gold }], 540, 620, 78);
  ctx.restore();
}
function after(t) {
  if (t < E.seq) return;
  const a = show(t, E.seq, .4) * (1 - prog(t, E.big - .3, E.big));
  if (a > 0) {
    ctx.save(); ctx.globalAlpha *= a;
    const vals = ['1', '3', '7', '15', '31'], tt = [E.seq + .1, E.seq + .5, E.seq + .9, E.d2 + .3, E.d2 + .8];
    const runs = []; vals.forEach((v, i) => { if (t >= tt[i]) { if (runs.length) runs.push({ s: '  \u2192  ', c: CL.gray }); runs.push({ s: v, c: i < 3 ? CL.white : CL.gold }); } });
    cRuns(runs, 540, 800, 78);
    cText('\u00d7 2 + 1', 540, 930, { size: 70, color: CL.gold, alpha: show(t, E.d2, .3) });
    if (t >= E.fm) { const f = show(t, E.fm, .4); ctx.save(); ctx.globalAlpha *= f; cRuns([{ s: '2', c: CL.green }, { s: 'n', c: CL.green }, { s: ' \u2212 1', c: CL.white }], 540, 1120, 150); ctx.restore(); }
    ctx.restore();
  }
  if (t >= E.big && t < E.q) {
    const b = show(t, E.big, .4) * (1 - prog(t, E.q - .3, E.q));
    ctx.save(); ctx.globalAlpha *= b;
    cRuns([{ s: '64 disks', c: CL.white }], 540, 760, 88);
    const big = '18,446,744,073,709,551,615', k = Math.floor(clamp((t - E.big) / 1.6) * big.length);
    cMono(big.slice(0, k), 540, 940, { size: 46, color: CL.gold });
    cText('moves', 540, 1010, { size: 60, color: CL.gray });
    if (t >= E.years) { const y = show(t, E.years, .4); ctx.save(); ctx.globalAlpha *= y; cRuns([{ s: '\u2248 585 BILLION YEARS', c: CL.red }], 540, 1170, 72); ctx.restore(); }
    ctx.restore();
  }
  if (t >= E.q) {
    const q = show(t, E.q, .4);
    ctx.save(); ctx.globalAlpha *= q;
    cRuns([{ s: '10 disks', c: CL.white }], 540, 800, 100);
    const p = 1 + .06 * Math.sin(t * 5);
    ctx.save(); ctx.translate(540, 1050); ctx.scale(p, p); cText('= ?', 0, 0, { size: 200, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
    ctx.restore();
  }
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => { phase(t); after(t); }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 600, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Tower of ' }, { s: 'Hanoi', c: CL.gold }]], .1, { size: 90 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
