// Episode 131 (neon style) - Why does learning feel slower over time? skill = ln(1 + hours). First hour +0.69, tenth hour +0.10, but unbounded (no ceiling).
const E = TL.events, C = TL.cues;
console.assert(Math.abs(Math.log(2) - Math.log(1)) > .69 && Math.abs(Math.log(11) - Math.log(10)) < .1, 'steps');
const caps = buildWordCaps([
  { cue: 'c0', text: 'Why does learning feel slower over time?' },
  { cue: 'c1', text: 'At the start, every hour of practice adds a lot.' },
  { cue: 'c2', text: 'Later, the same hour adds only a little. The curve flattens.' },
  { cue: 'c3', text: 'But a logarithm never stops rising. It has no ceiling.' },
  { cue: 'c4', text: 'You are not slowing down. Progress just gets harder to see.' },
], 3, 14);
const BOX = { x: 150, y: 560, w: 800, h: 600 }, XR = [0, 17], YR = [0, 3.1], f = x => Math.log(1 + x), M = nMap(BOX, XR, YR);
// how far the curve is drawn (hours), keyed to the narration
const KF = [[E.curve, 0], [E.lot, 3], [E.later, 4], [E.same, 10], [E.flat, 11], [E.never, 11], [E.noceil + .2, 14]];
function tipX(t) {
  if (t <= KF[0][0]) return 0;
  for (let i = 1; i < KF.length; i++) if (t <= KF[i][0]) { const [a, xa] = KF[i - 1], [b, xb] = KF[i]; return lerp(xa, xb, ease.inOut(prog(t, a, b)) * .5 + prog(t, a, b) * .5); }
  return 14;
}
const CROSS = (() => { for (let t = 0; t < TL.total; t += .01) if (tipX(t) >= Math.exp(2.5) - 1) return t; return TL.total; })();
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function step(t, t0, a, b, color, lw = 9) {   // one hour of practice: go right, then up
  const k = prog(t, t0, t0 + .7); if (k <= 0) return;
  const x0 = M.X(a), x1 = M.X(b), y0 = M.Y(f(a)), y1 = M.Y(f(b)), kh = clamp(k * 2), kv = clamp(k * 2 - 1);
  nStroke(() => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(lerp(x0, x1, kh), y0); if (kv > 0) ctx.lineTo(x1, lerp(y0, y1, kv)); }, color, lw);
}
function draw(t) {
  nBg(t);
  text('MATH BITES', W / 2, 108, { size: 30, font: NFONT, color: NEON.cyan, alpha: .55, weight: '600' });
  const ax = show(t, E.axes, .6);
  nAxes(BOX, XR, YR, 'hours of practice', 'skill', ax);
  if (ax > .3) nText('y = ln(1 + x)', BOX.x + BOX.w - 6, BOX.y + BOX.h - 70, { size: 44, color: NEON.dim, glow: null, align: 'right', alpha: show(t, E.axes + .3), weight: '600', font: NMONO });
  const tx = tipX(t);
  if (tx > 0) {
    nCurve(f, BOX, XR, YR, NEON.cyan, tx, 9);
    nDot(M.X(tx), M.Y(f(tx)), 15, NEON.white);
  }
  const gone = 1 - show(t, E.feel, .5);   // clutter fades when the closing message starts
  // first hour: big step
  step(t, E.st1, 0, 1, NEON.lime);
  if (t >= E.v1) withPop(t, E.v1, M.X(1) + 130, M.Y(.35) + 10, () => nText('+0.69', 0, 0, { size: 74, color: NEON.lime, glowBlur: 30 }), .4);
  // tenth hour: tiny step
  ctx.save(); ctx.globalAlpha *= gone; step(t, E.st2, 9, 10, NEON.red, 8); ctx.restore();
  if (t >= E.v2 && gone > 0) withPop(t, E.v2, M.X(10) + 70, M.Y(1.62), () => { ctx.globalAlpha *= gone; nText('+0.10', 0, 0, { size: 68, color: NEON.red, glowBlur: 28 }); nText('same hour', 0, 62, { size: 34, color: NEON.dim, glow: null, weight: '600' }); }, .4);
  // ceiling that is not one
  if (t >= E.ceil) {
    const k = show(t, E.ceil, .6) * gone, cy = M.Y(2.5);
    nLine(BOX.x, cy, BOX.x + BOX.w * show(t, E.ceil, .6), cy, NEON.gold, 4, gone, [18, 14]);
    nText('ceiling?', BOX.x + 6, cy - 34, { size: 40, color: NEON.gold, align: 'left', glow: null, alpha: k, weight: '600' });
    ctx.save(); ctx.globalAlpha *= gone; nBurst(M.X(Math.exp(2.5) - 1), cy, CROSS, t, NEON.gold, 190); ctx.restore();
  }
  if (t >= E.noceil) {
    const k = show(t, E.noceil, .5);
    const e = XR[1], q = nPts(f, BOX, XR, YR, 14 + (e - 14) * k, 40, 14).filter(Boolean);
    nStroke(() => { ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); }, NEON.cyan, 7, .7 * k, [16, 14]);
    nText('no ceiling', W / 2, BOX.y - 70, { size: 62, color: NEON.cyan, alpha: k * gone, glowBlur: 34 });
  }
  // what it feels like vs what is real
  if (t >= E.feel) {
    const k = show(t, E.feel, .5), y = M.Y(f(9)), x0 = M.X(9), x1 = M.X(14);
    nLine(x0, y, lerp(x0, x1, k), y, NEON.red, 6, 1, [16, 12]);
    nText('feels flat', M.X(11.6), y + 62, { size: 46, color: NEON.red, alpha: k, glow: null, weight: '600' });
  }
  if (t >= E.real) {
    const k = show(t, E.real, .5);
    nText('still rising ↗', W / 2, BOX.y - 70, { size: 62, color: NEON.lime, alpha: k, glowBlur: 34 });
  }
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1340, () => nPill('FOLLOW FOR MORE MATH', 0, 0, 760, 120, NEON.mag, 1, 46), .45);
  nHook(t, [[{ s: 'Why does ' }, { s: 'learning', c: NEON.cyan }], [{ s: 'feel ' }, { s: 'slower', c: NEON.mag }, { s: ' over time?' }]], .1, { size: 76 });
  nBloom(.55);
  drawWordCaps(caps, t, { y: 1480, size: 100, hi: NEON.cyan });
  nWatermark(t);
}
