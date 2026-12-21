// Episode 233 (clean look): paper folding doubles thickness; 10 folds = 10 cm; 42 folds reach the moon. Hub sage x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Fold a sheet of paper in half, again and again. Each fold doubles the thickness. After ten folds it is already ten centimeters!' },
  { cue: 'x1', text: 'After forty-two folds it would reach the moon! Would you believe it? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q); ctx.save(); ctx.globalAlpha *= a;
      for (let i = 0; i < 10; i++) { const ti = lerp(E.a + .2, E.c, i / 9), k = ease.outBack(prog(t, ti, ti + .4)); if (k <= 0) continue; const h = Math.max(10, 560 * Math.pow(2, i) / 1024) * k, x = 100 + i * 90; ctx.fillStyle = i === 9 ? CL.gold : CL.white; ctx.fillRect(x, 1250 - h, 70, h); cText(String(i + 1), x + 35, 1295, { size: 36, color: CL.gray, weight: '800', alpha: k }); }
      cText('FOLDS', 540, 1380, { size: 40, color: CL.gray, weight: '800', alpha: show(t, E.a, .4) });
      if (t >= E.b) cText('×2 EACH FOLD', 540, 640, { size: 92, color: CL.gold, weight: '800', alpha: show(t, E.b, .4) });
      if (t >= E.c) cText('10 FOLDS = 10 cm', 540, 760, { size: 84, color: CL.white, weight: '800', alpha: show(t, E.c, .4) });
      ctx.restore();
    } else { const k = show(t, E.q, .5); ctx.save(); ctx.globalAlpha *= k; ctx.fillStyle = '#d9d9d6'; ctx.beginPath(); ctx.arc(540, 800, 190, 0, 7); ctx.fill(); ctx.fillStyle = '#b4b4b0'; for (const [x, y, r] of [[480, 740, 38], [610, 850, 52], [590, 700, 24], [470, 880, 30]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
      cText('42 FOLDS', 540, 1160, { size: 130, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 24 }); cText('= THE MOON', 540, 1290, { size: 100, color: CL.white, weight: '800' }); ctx.restore(); }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YES OR NO?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Fold paper ' }, { s: '42', c: CL.gold }, { s: ' times' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
