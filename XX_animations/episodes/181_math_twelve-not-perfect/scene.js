// Episode 181 (clean look) - answer to 171: 12 is not perfect (1+2+3+4+6 = 16); 6, 28, 496; question: is 30 perfect (no, 42).
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'p0', text: 'You voted no: twelve is not perfect.' },
  { cue: 'p1', text: 'Its divisors are one, two, three, four, and six.' },
  { cue: 'p2', text: 'They add up to sixteen, not twelve!' },
  { cue: 'p3', text: 'Perfect numbers are rare: six, twenty-eight, four hundred ninety-six.' },
  { cue: 'p4', text: 'Is thirty a perfect number? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function chips(t, vals, times, y, size, col) {
  const w = size * 1.4, gap = 20, n = vals.length, tot = n * w + (n - 1) * gap;
  vals.forEach((v, i) => {
    if (t < times[i]) return;
    const x = 540 - tot / 2 + i * (w + gap) + w / 2;
    withPop(t, times[i], x, y, () => { cRect(-w / 2, -size / 2, w, size, 18, CL.dim, col, 5); cText(String(v), 0, 0, { size: size * .6, color: CL.white, weight: '800' }); }, .35);
  });
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.list) {
      const a = show(t, .15, .4) * (1 - prog(t, E.list - .05, E.list + .3));
      ctx.save(); ctx.globalAlpha *= a;
      const bad = t >= E.six;
      cText('12', 540, 780, { size: 330, color: bad ? CL.red : CL.white, weight: '800', glow: bad ? CL.red : null, glowBlur: 20 });
      chips(t, [1, 2, 3, 4, 6], [E.c1, E.c2, E.c3, E.c4, E.c6], 1060, 120, bad ? CL.red : CL.gold);
      if (t >= E.sum) { const s = show(t, E.sum, .4); ctx.save(); ctx.globalAlpha *= s; cRuns([{ s: '1+2+3+4+6', c: CL.white }, { s: ' = ', c: CL.gray }, { s: '16', c: CL.red }], 540, 1230, 90); if (bad) cText('not 12!', 540, 1330, { size: 70, color: CL.red, weight: '800' }); ctx.restore(); }
      ctx.restore();
    } else if (t < E.q) {
      const a = show(t, E.list, .4) * (1 - prog(t, E.q - .3, E.q));
      ctx.save(); ctx.globalAlpha *= a;
      cText('PERFECT NUMBERS', 540, 640, { size: 64, color: CL.gray, weight: '700' });
      cText('6', 540, 840, { size: 160, color: CL.gold, weight: '800' });
      if (t >= E.l28) cText('28', 540, 1010, { size: 160, color: CL.gold, weight: '800', alpha: show(t, E.l28, .3) });
      if (t >= E.l496) cText('496', 540, 1180, { size: 160, color: CL.white, weight: '800', alpha: show(t, E.l496, .3) });
      ctx.restore();
    } else {
      const q = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= q;
      cText('30', 540, 840, { size: 340, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1170); ctx.scale(p, p); cText('perfect?', 0, 0, { size: 130, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YES OR NO?', 0, 0, 600, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Is 12 ' }, { s: 'perfect', c: CL.gold }, { s: '?' }]], .1, { size: 90 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
