// Episode 207 (clean look) - bat and ball: total 1.10, bat = ball + 1.00 -> ball 5 cents (not 10). Question only; reveal tomorrow.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'b0', text: 'A bat and a ball cost one dollar ten. The bat costs one dollar more.' },
  { cue: 'b1', text: 'How much is the ball? Comment your answer!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      withPop(t, E.e1, 540, 740, () => cRuns([{ s: 'BAT + BALL', c: CL.white }, { s: ' = ', c: CL.gray }, { s: '$1.10', c: CL.gold }], 0, 0, 92), .35);
      withPop(t, E.e2, 540, 960, () => cRuns([{ s: 'BAT', c: CL.white }, { s: ' = ', c: CL.gray }, { s: 'BALL + $1.00', c: CL.gold }], 0, 0, 92), .35);
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('BALL', 540, 780, { size: 150, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1080); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR ANSWER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Bat and ball: ' }, { s: 'the trap', c: CL.gold }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
