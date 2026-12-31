// Episode 239 (clean look): birthday paradox 23 people 50%, 57 people 99%. Hub shimmer x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Birthday paradox: in a room of just twenty-three people, it is fifty-fifty that two share a birthday!' },
  { cue: 'x1', text: 'With fifty-seven people it is ninety-nine percent. Do you know someone with your birthday? Comment!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    ctx.save(); const n = t < E.q ? 23 : 57, col = 12, rows = Math.ceil(n / col);
    for (let i = 0; i < n; i++) { const ti = (t < E.q ? lerp(.3, E.a + .5, i / 23) : E.q + i * .02), k = ease.outBack(prog(t, ti, ti + .3)); if (k <= 0) continue; const x = 540 + (i % col - (col - 1) / 2) * 76, y = 700 + Math.floor(i / col) * 84 * (n > 23 ? .75 : 1); ctx.fillStyle = (i === 3 || i === 17) && t >= E.b && t < E.q ? CL.gold : CL.white; ctx.beginPath(); ctx.arc(x, y, 26 * k * (n > 23 ? .8 : 1), 0, 7); ctx.fill(); }
    if (t >= E.b && t < E.q) cText('50 %', 540, 1180, { size: 230, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 28, alpha: show(t, E.b, .3) });
    if (t >= E.q) cText('99 %', 540, 1280, { size: 230, color: CL.green, weight: '800', glow: CL.green, glowBlur: 28, alpha: show(t, E.c, .3) });
    ctx.restore();
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR BIRTHDAY?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: 'birthday', c: CL.gold }, { s: ' paradox' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
