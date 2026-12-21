// Episode 227 (clean look): 1089 trick with 852; question 731. Hub storm x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Pick three digits going down, like eight five two. Flip it and subtract. Flip the answer and add. Always one zero eight nine!' },
  { cue: 'x1', text: 'Try seven three one. What do you get? Comment your result!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      withPop(t, .3, 540, 700, () => cText('852', 0, 0, { size: 220, color: CL.white, weight: '800' }), .3);
      if (t >= E.b) withPop(t, E.b, 540, 930, () => cRuns([{ s: '852 − 258 = ', c: CL.white }, { s: '594', c: CL.gold }], 0, 0, 84), .3);
      if (t >= E.c) withPop(t, E.c, 540, 1070, () => cRuns([{ s: '594 + 495 = ', c: CL.white }, { s: '1089', c: CL.green }], 0, 0, 84), .3);
      if (t >= E.z) { cText('ALWAYS 1089', 540, 1280, { size: 130, color: CL.green, weight: '800', glow: CL.green, glowBlur: 30, alpha: show(t, E.z, .4) }); cSparks(540, 1280, E.z + .2, t, CL.green, 20, 320, 8); }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('731', 540, 800, { size: 260, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR RESULT?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: '1089', c: CL.gold }, { s: ' trick' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
