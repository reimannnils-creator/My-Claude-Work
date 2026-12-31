// Episode 182 (clean look) - answer to 172: 10 cuts = 10*11/2 + 1 = 56; question: 20 cuts (211).
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'c0', text: 'You asked: how many pizza pieces with ten cuts?' },
  { cue: 'c1', text: 'Use n times n plus one, divided by two, plus one.' },
  { cue: 'c2', text: 'Ten times eleven is one hundred ten. Half of that is fifty-five. Plus one is fifty-six!' },
  { cue: 'c3', text: 'Ten cuts: fifty-six pieces.' },
  { cue: 'c4', text: 'How many pieces with twenty cuts? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.big) {
      const a = show(t, .15, .4) * (1 - prog(t, E.big - .05, E.big + .3));
      ctx.save(); ctx.globalAlpha *= a;
      cText('10 cuts', 540, 700, { size: 110, color: CL.white, weight: '800' });
      cRuns([{ s: 'n(n+1)', c: CL.white }, { s: ' / 2 + 1', c: CL.gold }], 540, 850, 100, { alpha: show(t, E.f, .4) });
      if (t >= E.s1) cRuns([{ s: '10 × 11', c: CL.white }, { s: ' = ', c: CL.gray }, { s: '110', c: CL.gold }], 540, 1030, 92, { alpha: show(t, E.s1, .3) });
      if (t >= E.s2) cRuns([{ s: '110 ÷ 2', c: CL.white }, { s: ' = ', c: CL.gray }, { s: '55', c: CL.gold }], 540, 1170, 92, { alpha: show(t, E.s2, .3) });
      if (t >= E.s3) cRuns([{ s: '55 + 1', c: CL.white }, { s: ' = ', c: CL.gray }, { s: '56', c: CL.green }], 540, 1310, 92, { alpha: show(t, E.s3, .3) });
      ctx.restore();
    } else if (t < E.q) {
      const a = show(t, E.big, .4) * (1 - prog(t, E.q - .3, E.q));
      ctx.save(); ctx.globalAlpha *= a;
      cText('56', 540, 860, { size: 420, color: CL.green, weight: '800', glow: CL.green, glowBlur: 26 });
      cText('pieces', 540, 1130, { size: 90, color: CL.gray });
      ctx.restore();
      cSparks(540, 860, E.big, t, CL.green, 18, 320, 9);
    } else {
      const q = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= q;
      cText('20 cuts', 540, 800, { size: 120, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1060); ctx.scale(p, p); cText('= ?', 0, 0, { size: 220, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 600, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: '10 pizza ' }, { s: 'cuts', c: CL.gold }]], .1, { size: 90 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
