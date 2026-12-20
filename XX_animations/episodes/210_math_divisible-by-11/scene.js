// Episode 210 (clean look) - divisibility by 11: alternate + and - the digits; 121 -> 1-2+1 = 0; question 918082 (9-1+8-0+8-2 = 22 -> yes).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'd0', text: 'Alternate plus and minus the digits. Zero? Divisible by eleven!' },
  { cue: 'd1', text: 'Is nine one eight zero eight two divisible by eleven? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      cText('121', 540, 700, { size: 220, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      if (t >= E.ex) withPop(t, E.ex, 540, 960, () => cRuns([{ s: '1 − 2 + 1', c: CL.white }], 0, 0, 100), .35);
      if (t >= E.zero) withPop(t, E.zero, 540, 1140, () => cRuns([{ s: '= ', c: CL.gray }, { s: '0', c: CL.gold }], 0, 0, 130), .35);
      if (t >= E.div) { const k = show(t, E.div, .4); ctx.save(); ctx.globalAlpha *= k; cRuns([{ s: '121 = 11 × 11', c: CL.green }], 540, 1320, 84); ctx.restore(); cSparks(540, 1320, E.div + .2, t, CL.green, 14, 260, 6); }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('918082', 540, 780, { size: 200, color: CL.white, weight: '800' });
      cText('÷ 11 ?', 540, 1040, { size: 170, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 24 });
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YES OR NO?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: '11', c: CL.gold }, { s: ' trick' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
