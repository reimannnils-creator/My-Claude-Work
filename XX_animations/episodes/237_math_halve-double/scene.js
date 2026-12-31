// Episode 237 (clean look): halve and double 16x35=560; question 25x48 (1200). Hub ballad x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Halve one number and double the other. Sixteen times thirty-five becomes eight times seventy, then four times one hundred forty: five hundred sixty!' },
  { cue: 'x1', text: 'Your turn: twenty-five times forty-eight. Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q); ctx.save(); ctx.globalAlpha *= a;
      withPop(t, .3, 540, 640, () => cRuns([{ s: '16 × 35', c: CL.white }], 0, 0, 130), .3);
      if (t >= E.b) withPop(t, E.b, 540, 830, () => cRuns([{ s: '8 × 70', c: CL.gold }], 0, 0, 130), .3);
      if (t >= E.c) withPop(t, E.c, 540, 1020, () => cRuns([{ s: '4 × 140', c: CL.gold }], 0, 0, 130), .3);
      if (t >= E.a) cText('÷2   ×2', 540, 1160, { size: 60, color: CL.gray, weight: '800', alpha: show(t, E.a, .3) });
      if (t >= E.z) { cText('560', 540, 1340, { size: 250, color: CL.green, weight: '800', glow: CL.green, glowBlur: 30, alpha: show(t, E.z, .3) }); cSparks(540, 1340, E.z + .2, t, CL.green, 20, 320, 8); }
      ctx.restore();
    } else { const k = show(t, E.q, .4); ctx.save(); ctx.globalAlpha *= k; cText('25 × 48', 540, 800, { size: 190, color: CL.white, weight: '800' }); const p = 1 + .06 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore(); ctx.restore(); }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Halve and ' }, { s: 'double', c: CL.gold }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
