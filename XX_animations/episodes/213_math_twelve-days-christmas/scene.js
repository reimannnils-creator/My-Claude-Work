// Episode 213 (clean look) - Twelve Days of Christmas: gifts per day 1, 3, 6, 10, 15 ... (triangular numbers), total over 12 days = 364; day twelve = 78.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'c0', text: 'Twelve days of Christmas. Gifts per day: one, three, six, ten, and so on.' },
  { cue: 'c1', text: 'Three hundred sixty-four gifts! How many on day twelve? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const DAYS = [['1', '1', E.d1], ['2', '3', E.d2], ['3', '6', E.d3], ['4', '10', E.d4]];
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.tot - .1) {
      const a = 1 - prog(t, E.tot - .3, E.tot);
      ctx.save(); ctx.globalAlpha *= a;
      DAYS.forEach(([d, g, tt], i) => withPop(t, tt, 540, 680 + i * 140, () => cRuns([{ s: 'DAY ' + d + '  ', c: CL.white }, { s: '→ ', c: CL.gray }, { s: g + (g === '1' ? ' gift' : ' gifts'), c: CL.gold }], 0, 0, 84), .3));
      if (t >= E.more) cText('⋮', 540, 1280, { size: 90, color: CL.gray, weight: '800', alpha: show(t, E.more) });
      ctx.restore();
    } else if (t < E.q - .1) {
      const a = show(t, E.tot, .4) * (1 - prog(t, E.q - .3, E.q));
      ctx.save(); ctx.globalAlpha *= a;
      cText('12 DAYS', 540, 760, { size: 110, color: CL.white, weight: '800' });
      cText('364', 540, 1040, { size: 300, color: CL.green, weight: '800', glow: CL.green, glowBlur: 30 });
      ctx.restore(); cSparks(540, 1040, E.tot + .2, t, CL.green, 20, 320, 8);
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('DAY 12', 540, 780, { size: 150, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1080); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Twelve Days of ' }, { s: 'Christmas', c: CL.gold }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
