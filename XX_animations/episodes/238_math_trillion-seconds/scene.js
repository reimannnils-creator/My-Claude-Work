// Episode 238 (clean look): million seconds 11 days, billion seconds 32 years, trillion seconds? (31,700 years). Hub cedar x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'One million seconds is only eleven days. One billion seconds is thirty-two years!' },
  { cue: 'x1', text: 'So how long is one trillion seconds? Guess and comment!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    ctx.save(); const bar = (y, w, col, lab, val, t0) => { const k = ease.out(prog(t, t0, t0 + .6)); if (k <= 0) return; ctx.globalAlpha = k; cText(lab, 540, y - 70, { size: 54, color: CL.gray, weight: '800' }); ctx.fillStyle = col; roundRect(540 - w * k / 2, y - 30, w * k, 60, 14); ctx.fill(); cText(val, 540, y + 100, { size: 100, color: col, weight: '800' }); ctx.globalAlpha = 1; };
    bar(640, 120, CL.white, '1,000,000 SECONDS', '11 DAYS', E.a);
    bar(960, 520, CL.gold, '1,000,000,000 SECONDS', '32 YEARS', E.b);
    if (t >= E.q) { const k = show(t, E.q, .4); ctx.globalAlpha = k; cText('1,000,000,000,000 s', 540, 1250, { size: 62, color: CL.gray, weight: '800' }); const p = 1 + .06 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 1380); ctx.scale(p, p); cText('= ?', 0, 0, { size: 190, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore(); ctx.globalAlpha = 1; }
    ctx.restore();
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR GUESS?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'A ' }, { s: 'trillion', c: CL.gold }, { s: ' seconds' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
