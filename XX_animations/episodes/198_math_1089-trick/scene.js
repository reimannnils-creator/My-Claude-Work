// Episode 198 (clean look) - the 1089 trick: 532 - 235 = 297, 297 + 792 = 1089 (always, for any 3-digit number with different outer digits); question: comment your number.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'h0', text: 'Pick a three-digit number. Reverse it and subtract. Reverse and add.' },
  { cue: 'h1', text: 'Always one thousand eighty-nine! Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.res - .1) {
      const a = 1 - prog(t, E.res - .3, E.res);
      ctx.save(); ctx.globalAlpha *= a;
      cText('532', 540, 720, { size: 220, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      if (t >= E.sub) cRuns([{ s: '532 − 235 = ', c: CL.white }, { s: '297', c: CL.gold }], 540, 940, 90), 0;
      if (t >= E.add) cRuns([{ s: '297 + 792 = ', c: CL.white }, { s: '?', c: CL.gold }], 540, 1100, 90);
      ctx.restore();
    } else {
      const k = show(t, E.res, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('1089', 540, 880, { size: 300, color: CL.green, weight: '800', glow: CL.green, glowBlur: 30 });
      cText('always!', 540, 1120, { size: 120, color: CL.gold, weight: '800' });
      ctx.restore();
      cSparks(540, 880, E.res + .1, t, CL.green, 20, 320, 8);
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: '1089', c: CL.gold }, { s: ' trick' }]], .1, { size: 80 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
