// Episode 171 (clean look) - perfect numbers: 6 = 1 + 2 + 3, 28 = 1 + 2 + 4 + 7 + 14, then 496 and 8128; question: is 12 perfect (no: 1+2+3+4+6 = 16).
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'p0', text: 'Six is a perfect number. Why?' },
  { cue: 'p1', text: 'Its divisors are one, two, and three.' },
  { cue: 'p2', text: 'Add them: one plus two plus three is six!' },
  { cue: 'p3', text: 'The next perfect number is twenty-eight.' },
  { cue: 'p4', text: 'One, two, four, seven, fourteen. They add up to twenty-eight!' },
  { cue: 'p5', text: 'Then come four hundred ninety-six, and eight thousand one hundred twenty-eight.' },
  { cue: 'p6', text: 'Is twelve a perfect number? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function chips(t, vals, times, y, size, done) {
  const w = size * 1.5, gap = 24, n = vals.length, tot = n * w + (n - 1) * gap;
  vals.forEach((v, i) => {
    if (t < times[i]) return;
    const x = 540 - tot / 2 + i * (w + gap) + w / 2;
    withPop(t, times[i], x, y, () => { cRect(-w / 2, -size / 2, w, size, 18, done ? '#1c3a1c' : CL.dim, done ? CL.green : CL.gold, 5); cText(String(v), 0, 0, { size: size * .62, color: CL.white, weight: '800' }); }, .35);
  });
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    // Phase A: 6
    if (t < E.n28) {
      const a = show(t, .15, .4) * (1 - prog(t, E.n28 - .05, E.n28 + .3));
      ctx.save(); ctx.globalAlpha *= a;
      const eq = t >= E.eq;
      cText('6', 540, 820, { size: 360, color: eq ? CL.green : CL.gold, weight: '800', glow: eq ? CL.green : CL.gold, glowBlur: 24 });
      chips(t, [1, 2, 3], [E.c1, E.c2, E.c3], 1130, 130, eq);
      if (t >= E.sum) { const s = show(t, E.sum, .4); ctx.save(); ctx.globalAlpha *= s; cRuns([{ s: '1 + 2 + 3', c: CL.white }, { s: ' = ', c: CL.gray }, { s: '6', c: CL.green }], 540, 1290, 100); ctx.restore(); }
      ctx.restore();
      if (eq) cSparks(540, 820, E.eq, t, CL.green, 18, 300, 6);
    } else if (t < E.list) { // Phase B: 28
      const a = show(t, E.n28, .4) * (1 - prog(t, E.list - .05, E.list + .3));
      ctx.save(); ctx.globalAlpha *= a;
      const ad = t >= E.add;
      cText('28', 540, 800, { size: 320, color: ad ? CL.green : CL.gold, weight: '800', glow: ad ? CL.green : CL.gold, glowBlur: 24 });
      chips(t, [1, 2, 4, 7, 14], [E.a1, E.a2, E.a4, E.a7, E.a14], 1090, 128, ad);
      if (ad) { const s = show(t, E.add, .4); ctx.save(); ctx.globalAlpha *= s; cRuns([{ s: '1+2+4+7+14', c: CL.white }, { s: ' = ', c: CL.gray }, { s: '28', c: CL.green }], 540, 1260, 80); ctx.restore(); }
      ctx.restore();
      if (ad) cSparks(540, 800, E.add, t, CL.green, 18, 300, 8);
    } else if (t < E.q) { // Phase C: list
      const a = show(t, E.list, .4) * (1 - prog(t, E.q - .3, E.q));
      ctx.save(); ctx.globalAlpha *= a;
      cText('PERFECT NUMBERS', 540, 640, { size: 64, color: CL.gray, weight: '700' });
      cText('6', 540, 820, { size: 150, color: CL.gold, weight: '800' });
      cText('28', 540, 980, { size: 150, color: CL.gold, weight: '800' });
      if (t >= E.l496) cText('496', 540, 1140, { size: 150, color: CL.white, weight: '800', alpha: show(t, E.l496, .3) });
      if (t >= E.l8128) cText('8128', 540, 1300, { size: 150, color: CL.white, weight: '800', alpha: show(t, E.l8128, .3) });
      ctx.restore();
    } else { // Phase D
      const q = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= q;
      cText('12', 540, 840, { size: 340, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1170); ctx.scale(p, p); cText('perfect?', 0, 0, { size: 130, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YES OR NO?', 0, 0, 600, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'A ' }, { s: 'perfect', c: CL.gold }, { s: ' number?' }]], .1, { size: 90 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
