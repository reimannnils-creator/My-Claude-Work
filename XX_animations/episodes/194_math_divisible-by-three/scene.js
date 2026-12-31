// Episode 194 (clean look) - digit sum test for divisibility by 3: 12345 -> 15 yes; question 7654321 (digit sum 28 -> no).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 't0', text: 'Add the digits. Divisible by three?' },
  { cue: 't1', text: 'Is seven six five four three two one divisible by three? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      cText('12345', 540, 800, { size: 230, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      if (t >= E.add + .4) cText('1+2+3+4+5 = 15', 540, 1020, { size: 90, color: CL.gold, weight: '800', alpha: show(t, E.add + .4, .4) });
      if (t >= E.sum) { cText('15 ÷ 3 ✓', 540, 1180, { size: 110, color: CL.green, weight: '800', alpha: show(t, E.sum, .4), glow: CL.green, glowBlur: 20 }); cSparks(540, 1180, E.sum, t, CL.green, 14, 240, 6); }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('7654321', 540, 840, { size: 200, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1130); ctx.scale(p, p); cText('÷ 3 ?', 0, 0, { size: 170, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YES OR NO?', 0, 0, 600, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Divisible by ' }, { s: '3', c: CL.gold }, { s: '? Fast test' }]], .1, { size: 84 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
