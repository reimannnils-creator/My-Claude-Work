// Episode 193 (clean look) - Collatz rule (even: halve, odd: triple + 1); question: from 7, how many steps to reach 1 (16).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'z0', text: 'Even? Halve it. Odd? Triple it, plus one.' },
  { cue: 'z1', text: 'Start with seven. How many steps to reach one? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.seven - .1) {
      const a = 1 - prog(t, E.seven - .3, E.seven);
      ctx.save(); ctx.globalAlpha *= a;
      withPop(t, E.even - .1, 540, 760, () => { cRect(-380, -110, 760, 220, 24, CL.dim, CL.gold, 6); cRuns([{ s: 'even', c: CL.white }, { s: '  ÷ 2', c: CL.gold }], 0, 4, 100); }, .4);
      withPop(t, E.odd - .1, 540, 1060, () => { cRect(-380, -110, 760, 220, 24, CL.dim, CL.gold, 6); cRuns([{ s: 'odd', c: CL.white }, { s: '  × 3 + 1', c: CL.gold }], 0, 4, 100); }, .4);
      ctx.restore();
    } else {
      const k = show(t, E.seven, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('7', 300, 850, { size: 300, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 24 });
      cText('→', 540, 850, { size: 160, color: CL.gray, weight: '800' });
      cText('1', 780, 850, { size: 300, color: CL.white, weight: '800' });
      if (t >= E.how) {
        const p = 1 + .06 * Math.sin(t * 5);
        ctx.save(); ctx.translate(540, 1150); ctx.scale(p, p); cText('? steps', 0, 0, { size: 150, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      }
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('HOW MANY STEPS?', 0, 0, 700, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Every number reaches ' }, { s: '1', c: CL.gold }, { s: '?' }]], .1, { size: 80 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
