// Episode 285 (clean look): Kaprekar's routine, 3524 -> 3087 -> 8352 -> 6174. The same four digit cards fly into new places.
const E = TL.events;
const caps = cBuildCaps([{ cue: 'y0', text: "Pick any four digits. Say three, five, two, four. Biggest order minus smallest order. Do it again. And again. Six thousand one hundred seventy-four!" }, { cue: 'y1', text: "Almost every number ends there. Try yours and comment!" }], 3, 16);
const ROWS = [[E.s1, '5432', '2345', '3087'], [E.s2, '8730', '0378', '8352'], [E.s3, '8532', '2358', '6174']];
function card(d, x, y, k, color, a = 1) {
  if (k <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(k, k); cRect(-62, -80, 124, 160, 22, '#111114', color, 5); cText(d, 0, 6, { size: 112, weight: '800', color }); ctx.restore();
}
const X = i => 372 + i * 140;
function draw(t) {
  cBg(t); cSeries();
  const gold = prog(t, E.gold, E.gold + .4), ask = ease.inOut(prog(t, E.q - .1, E.q + .4));
  cCam(t, () => {
    const up = ease.inOut(prog(t, E.s1 - .3, E.s1));
    const sy = lerp(830, 470, up);
    if (ask < 1) {
      for (let i = 0; i < 4; i++) card('3524'[i], X(i) - 30, sy + Math.sin(t * 4 + i) * 6 * (1 - up), t < E.pick ? 0 : ease.outBack(prog(t, E.pick + i * .22, E.pick + i * .22 + .3)) * (1 - .25 * up), CL.white);
      if (t < E.pick) for (let i = 0; i < 4; i++) card('?', X(i) - 30, sy, ease.outBack(prog(t, .05 + i * .08, .35 + i * .08)), CL.gold);
      ROWS.forEach(([t0, a, b, r], n) => {
        const y = 640 + n * 250, k = prog(t, t0, t0 + .5); if (k <= 0) return;
        const prev = n ? ROWS[n - 1][3] : '3524', py = n ? y - 250 : sy;
        const used = [0, 0, 0, 0];
        for (let i = 0; i < 4; i++) { let j = 0; while (used[j] || prev[j] !== a[i]) j++; used[j] = 1; const u = ease.inOut(prog(t, t0 + i * .05, t0 + .4 + i * .05)); const x = lerp(n ? 715 + j * 64 : X(j) - 30, 100 + i * 58, u), yy = lerp(py, y, u) - Math.sin(Math.PI * u) * 60; ctx.save(); ctx.translate(x, yy); cText(a[i], 0, 0, { size: 92, weight: '800' }); ctx.restore(); }
        const m = ease.outBack(prog(t, t0 + .45, t0 + .7)), e = ease.outBack(prog(t, t0 + .65, t0 + .9));
        if (m > 0) cText('−' + b, 468, y, { size: 80 * m, weight: '700', color: CL.gray });
        if (e > 0) { cText('=', 642, y, { size: 74 * e, weight: '700', color: CL.gold }); const last = n === 2; for (let i = 0; i < 4; i++) cText(r[i], 715 + i * 64, y, { size: (last ? 108 + 6 * Math.sin(t * 8 + i) * gold : 92) * e, weight: '800', color: last ? CL.gold : CL.white, glow: last ? CL.gold : null, glowBlur: 26 }); }
      });
      if (gold > 0) { cRing(812, 1140, E.gold + .05, t, CL.gold, 420); cSparks(820, 1140, E.gold + .05, t, CL.gold, 46, 520, 3); cSparks(260, 420, E.gold + .5, t, CL.green, 24, 280, 5); cSparks(840, 430, E.gold + .8, t, CL.red, 24, 280, 9); }
    }
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; ctx.fillStyle = 'rgba(0,0,0,.9)'; ctx.fillRect(-100, 330, 1280, 1160);
      const s = 1 + .04 * Math.sin(t * 5); ctx.translate(540, 830); ctx.scale(s, s); cText('6174', 0, 0, { size: 340, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 40 }); ctx.restore();
      for (let i = 0; i < 4; i++) card('?', X(i) - 30, 1150 + Math.sin(t * 5 + i) * 14, ask, CL.white, ask);
    }
  }, 900, .025);
  if (t < E.q) cHook(t, [[{ s: 'Pick ' }, { s: '4 digits', c: CL.gold }], [{ s: 'You will land here' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: 'Try ' }, { s: 'yours!', c: CL.gold }], [{ s: 'Comment the steps' }]], E.q + .1, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1600, size: 82 });
  cWatermark();
}
