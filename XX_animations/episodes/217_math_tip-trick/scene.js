// Episode 217 (clean look) - 15% tip trick: 10% + half of it. Example 60 -> 6 + 3 = 9. Question: 15% of 80 (12).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 't0', text: 'Fifteen percent tip: take ten percent, then add half of that.' },
  { cue: 't1', text: 'What is fifteen percent of eighty? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      cText('15% of 60', 540, 700, { size: 150, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      if (t >= E.a) withPop(t, E.a, 540, 920, () => cRuns([{ s: '10% = ', c: CL.white }, { s: '6', c: CL.gold }], 0, 0, 100), .3);
      if (t >= E.b) withPop(t, E.b, 540, 1070, () => cRuns([{ s: 'half = ', c: CL.white }, { s: '3', c: CL.gold }], 0, 0, 100), .3);
      if (t >= E.c) { const k = show(t, E.c, .4); ctx.save(); ctx.globalAlpha *= k; cRuns([{ s: '6 + 3 = ', c: CL.white }, { s: '9', c: CL.green }], 540, 1260, 120); ctx.restore(); cSparks(540, 1260, E.c + .3, t, CL.green, 14, 260, 6); }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('15% of 80', 540, 800, { size: 140, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: '15% tip', c: CL.gold }, { s: ' trick' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
