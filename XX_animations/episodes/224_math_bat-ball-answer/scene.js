// Episode 224 (clean look): bat and ball answer, 5 cents; 10 cents gives 1.20; new question pen and cap 3.30 (cap 15 cents). Hub storm x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Bat and ball: the ball costs five cents, not ten. Ten cents would make the total one dollar twenty.' },
  { cue: 'x1', text: 'New one: a pen and a cap cost three thirty. The pen costs three dollars more. How much is the cap? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      cText('BAT + BALL = $1.10', 540, 640, { size: 84, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      cText('BAT = BALL + $1', 540, 760, { size: 84, color: CL.gray, weight: '800', alpha: show(t, .5, .4) });
      if (t >= E.a) { withPop(t, E.a, 540, 960, () => cRuns([{ s: 'BALL = ', c: CL.white }, { s: '5¢', c: CL.green }], 0, 0, 150), .3); cSparks(540, 960, E.a + .2, t, CL.green, 14, 260, 6); }
      if (t >= E.b) {
        withPop(t, E.b, 540, 1170, () => cRuns([{ s: '10¢?', c: CL.red }], 0, 0, 110), .3);
        if (t >= E.c) withPop(t, E.c, 540, 1310, () => cRuns([{ s: '1.10 + 0.10 = ', c: CL.white }, { s: '1.20 ✗', c: CL.red }], 0, 0, 78), .3);
      }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('PEN + CAP = $3.30', 540, 760, { size: 90, color: CL.white, weight: '800' });
      cText('PEN = CAP + $3', 540, 880, { size: 90, color: CL.gray, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1170); ctx.scale(p, p); cText('CAP = ?', 0, 0, { size: 200, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Bat and ball: ' }, { s: '5 cents', c: CL.gold }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
