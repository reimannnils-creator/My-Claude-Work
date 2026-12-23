// Episode 249 (clean look): 9 x 7 finger trick = 63; question 9 x 4. Voice coral.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Nine times seven on your fingers! Fold down the seventh finger: six on the left, three on the right. Sixty-three!' },
  { cue: 'x1', text: 'Your turn: nine times four. Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    const hs = [150, 215, 250, 220, 130], XS = i => i < 5 ? 118 + i * 90 : 602 + (i - 5) * 90, BY = 1090;
    const asking = t >= E.q, fold = asking ? 0 : ease.inOut(prog(t, E.a, E.a + .45));
    const hand = (base, mir) => { ctx.fillStyle = '#E9E5DA'; roundRect(base - 46, BY - 40, 452, 170, 70); ctx.fill(); ctx.beginPath(); ctx.moveTo(base + 60, BY + 100); ctx.lineTo(base + 300, BY + 100); ctx.lineTo(base + 270, BY + 250); ctx.lineTo(base + 90, BY + 250); ctx.closePath(); ctx.fill(); };
    for (let h = 0; h < 2; h++) { const k = ease.outBack(prog(t, .15 + h * .12, .6 + h * .12)); ctx.save(); ctx.translate(0, (1 - k) * 700); hand(h ? 602 : 118, h);
      for (let j = 0; j < 5; j++) { const i = h * 5 + j, len = hs[h ? 4 - j : j], folded = i === 6, f = folded ? fold : 0, L2 = len * (1 - .72 * f), x = XS(i);
        const onL = !asking && t >= E.b && i < 6, onR = !asking && t >= E.c && i > 6, col = folded && f > .5 ? '#6b665c' : (onL ? CL.gold : onR ? CL.green : '#F4F1E8');
        const wig = !asking && t < E.a ? Math.sin(t * 7 + i * .9) * 6 : 0;
        ctx.strokeStyle = '#111'; ctx.lineCap = 'round'; ctx.lineWidth = 80; ctx.beginPath(); ctx.moveTo(x, BY); ctx.lineTo(x, BY - L2 - wig); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 68; ctx.beginPath(); ctx.moveTo(x, BY + 10); ctx.lineTo(x, BY - L2 - wig); ctx.stroke();
        cText(String(i + 1), x, BY - L2 - wig - 72, { size: 46, color: folded && f > .5 ? CL.gold : CL.gray, weight: '800', alpha: k }); }
      ctx.restore(); }
    if (!asking) {
      cText('9 × 7', 540, 500, { size: 160, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      if (t >= E.b) withPop(t, E.b, 300, 1420, () => cText('6', 0, 0, { size: 150, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 24 }), .3);
      if (t >= E.c) withPop(t, E.c, 780, 1420, () => cText('3', 0, 0, { size: 150, color: CL.green, weight: '800', glow: CL.green, glowBlur: 24 }), .3);
      if (t >= E.z) { withPop(t, E.z, 540, 660, () => cRuns([{ s: '= ', c: CL.white }, { s: '6', c: CL.gold }, { s: '3', c: CL.green }], 0, 0, 150), .35); cSparks(540, 660, E.z + .2, t, CL.gold, 22, 340, 8); }
    } else { const k = show(t, E.q, .4); ctx.save(); ctx.globalAlpha *= k; cText('9 × 4', 540, 500, { size: 180, color: CL.white, weight: '800' }); const p = 1 + .06 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 670); ctx.scale(p, p); cText('= ?', 0, 0, { size: 160, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore(); ctx.restore(); }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: '9 finger', c: CL.gold }, { s: ' trick' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
