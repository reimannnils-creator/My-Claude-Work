// Episode 231 (clean look): riddle 17 sheep all but 9 run away -> 9. Hub coral x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'A farmer has seventeen sheep. All but nine run away. How many are left?' },
  { cue: 'x1', text: 'Nine! All but nine means nine stay. Did you fall for it? Comment!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    ctx.save();
    const sheep = (i, k) => { const col = i % 6, row = Math.floor(i / 6), x = 190 + col * 140, y = 760 + row * 150; const run = i >= 9 ? ease.in(prog(t, E.b + .2, E.b + 1.6)) : 0; const px = x + run * 1100, a = 1 - run * .2;
      if (px > 1200) return; ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = CL.white; for (const [dx, dy] of [[-22, -8], [22, -8], [0, -22], [-12, 10], [14, 12]]) { ctx.beginPath(); ctx.arc(px + dx, y + dy, 26, 0, 7); ctx.fill(); } ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(px + 4, y + 2, 17, 0, 7); ctx.fill(); ctx.fillStyle = CL.white; ctx.fillRect(px - 2, y - 2, 5, 5); ctx.fillRect(px + 10, y - 2, 5, 5); ctx.restore(); };
    if (t >= E.a) { const k = show(t, E.a, .5); ctx.globalAlpha *= k; for (let i = 0; i < 17; i++) sheep(i, k); ctx.globalAlpha = 1; }
    cText('17', 540, 620, { size: 150, color: CL.white, weight: '800', alpha: show(t, .3, .4) * (t < E.b ? 1 : .35) });
    if (t >= E.b) cText('ALL BUT 9 RUN AWAY', 540, 1170, { size: 62, color: CL.red, weight: '800', alpha: show(t, E.b, .4) });
    if (t >= E.c) { cText('9', 540, 1330, { size: 260, color: CL.green, weight: '800', glow: CL.green, glowBlur: 30, alpha: show(t, E.c, .3) }); cSparks(540, 1330, E.c + .2, t, CL.green, 18, 300, 8); }
    ctx.restore();
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR ANSWER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: 'sheep', c: CL.gold }, { s: ' riddle' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
