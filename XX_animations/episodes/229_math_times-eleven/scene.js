// Episode 229 (clean look): times eleven trick 35x11=385; question 47x11 (517). Hub storm x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Times eleven trick: add the two digits and put the sum in the middle. Thirty-five times eleven is three, eight, five!' },
  { cue: 'x1', text: 'What is forty-seven times eleven? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      cText('35 × 11', 540, 680, { size: 170, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      if (t >= E.a) withPop(t, E.a, 540, 900, () => cRuns([{ s: '3 + 5 = ', c: CL.white }, { s: '8', c: CL.gold }], 0, 0, 110), .3);
      if (t >= E.b) withPop(t, E.b, 540, 1100, () => cRuns([{ s: '3 ', c: CL.white }, { s: '8', c: CL.gold }, { s: ' 5', c: CL.white }], 0, 0, 170), .3);
      if (t >= E.c) { cText('385', 540, 1330, { size: 230, color: CL.green, weight: '800', glow: CL.green, glowBlur: 30, alpha: show(t, E.c, .4) }); cSparks(540, 1330, E.c + .2, t, CL.green, 18, 300, 8); }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('47 × 11', 540, 800, { size: 160, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Times ' }, { s: '11', c: CL.gold }, { s: ' trick' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
