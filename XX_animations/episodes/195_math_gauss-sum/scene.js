// Episode 195 (clean look) - Gauss: 1+2+...+100 = 50 pairs of 101 = 5050; question: 1+...+200 (20100).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'g0', text: 'Add one to one hundred. Pair the ends: one hundred one, fifty times!' },
  { cue: 'g1', text: 'What is one to two hundred? Comment your answer!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      cText('1 + 2 + 3 + … + 100', 540, 640, { size: 84, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      const P = [['1 + 100', 0], ['2 + 99', 1], ['3 + 98', 2]];
      P.forEach(([s, i]) => {
        const tt = E.pair + .1 + .3 * i; if (t < tt) return;
        withPop(t, tt, 540, 800 + i * 120, () => cRuns([{ s: s, c: CL.white }, { s: ' = ', c: CL.gray }, { s: '101', c: CL.gold }], 0, 0, 80), .3);
      });
      if (t >= E.pair + 1.0) cText('⋮', 540, 1160, { size: 80, color: CL.gray, weight: '800', alpha: show(t, E.pair + 1.0) });
      if (t >= E.fifty) { const k = show(t, E.fifty, .4); ctx.save(); ctx.globalAlpha *= k; cRuns([{ s: '101 × 50 = ', c: CL.white }, { s: '5050', c: CL.green }], 540, 1260, 96); ctx.restore(); cSparks(540, 1260, E.fifty + .4, t, CL.green, 14, 260, 6); }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('1 + 2 + … + 200', 540, 820, { size: 96, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR ANSWER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Add ' }, { s: '1 to 100', c: CL.gold }, { s: ' in 5 seconds' }]], .1, { size: 80 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
