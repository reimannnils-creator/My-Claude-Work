// Episode 232 (clean look): 35 squared = 3x4 | 25 = 1225; question 75 squared (5625). Hub onyx x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Squaring a number that ends in five: thirty-five squared. Three times four is twelve, then add twenty-five: twelve twenty-five!' },
  { cue: 'x1', text: 'Your turn: seventy-five squared. Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q); ctx.save(); ctx.globalAlpha *= a;
      cText('35²', 540, 680, { size: 210, color: CL.white, weight: '800', alpha: show(t, .3, .4) });
      if (t >= E.b) withPop(t, E.b, 540, 930, () => cRuns([{ s: '3 × 4 = ', c: CL.white }, { s: '12', c: CL.gold }], 0, 0, 100), .3);
      if (t >= E.c) withPop(t, E.c, 540, 1070, () => cRuns([{ s: 'then ', c: CL.gray }, { s: '25', c: CL.gold }], 0, 0, 100), .3);
      if (t >= E.z) { cText('1225', 540, 1310, { size: 260, color: CL.green, weight: '800', glow: CL.green, glowBlur: 30, alpha: show(t, E.z, .3) }); cSparks(540, 1310, E.z + .2, t, CL.green, 20, 320, 8); }
      ctx.restore();
    } else { const k = show(t, E.q, .4); ctx.save(); ctx.globalAlpha *= k; cText('75²', 540, 800, { size: 230, color: CL.white, weight: '800' }); const p = 1 + .06 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore(); ctx.restore(); }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Square numbers ending in ' }, { s: '5', c: CL.gold }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
