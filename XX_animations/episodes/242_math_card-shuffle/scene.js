// Episode 242 (clean look): 52! orderings, more than atoms on Earth. Hub verse x0,x1.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Shuffle a deck of cards. That exact order has probably never existed before, in the whole history of the world!' },
  { cue: 'x1', text: 'There are more ways to order fifty-two cards than atoms on Earth. Do you believe it? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    const card = (x, y, a, i) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = CL.white; ctx.strokeStyle = '#333'; ctx.lineWidth = 3; roundRect(-70, -100, 140, 200, 16); ctx.fill(); ctx.stroke(); ctx.fillStyle = i % 2 ? CL.red : '#111'; ctx.font = '800 56px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(['A', 'K', 'Q', 'J', '10', '7', '3'][i % 7], 0, -34); ctx.font = '72px sans-serif'; ctx.fillText(['♠', '♥', '♣', '♦'][i % 4], 0, 40); ctx.restore(); };
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q); ctx.save(); ctx.globalAlpha *= a;
      const mix = prog(t, E.a, E.b + .6);
      for (let i = 0; i < 13; i++) { const slot = (i * 5 + Math.floor(mix * 7) * 3) % 13, k = ease.outBack(prog(t, .2 + i * .04, .6 + i * .04)); if (k <= 0) continue; const x = 540 + (slot - 6) * 62, wob = Math.sin(t * 9 + i * 2) * 90 * Math.sin(Math.min(1, mix) * Math.PI); card(x, 960 + Math.abs(slot - 6) * 14 + wob, (slot - 6) * .07, i); }
      cText('1 SHUFFLE', 540, 640, { size: 110, color: CL.white, weight: '800', alpha: show(t, E.a, .4) });
      if (t >= E.c) cText('NEVER SEEN BEFORE', 540, 1280, { size: 78, color: CL.gold, weight: '800', alpha: show(t, E.c, .4) });
      ctx.restore();
    } else {
      const k = show(t, E.q, .4); ctx.save(); ctx.globalAlpha *= k;
      cText('52 CARDS', 540, 650, { size: 110, color: CL.white, weight: '800' });
      cText('80000000000000000000', 540, 850, { size: 70, color: CL.gold, weight: '800', alpha: show(t, E.q + .2, .4) });
      cText('00000000000000000000', 540, 940, { size: 70, color: CL.gold, weight: '800', alpha: show(t, E.q + .5, .4) });
      cText('00000000000000000000', 540, 1030, { size: 70, color: CL.gold, weight: '800', alpha: show(t, E.q + .8, .4) });
      cText('00000000 ORDERS', 540, 1120, { size: 70, color: CL.gold, weight: '800', alpha: show(t, E.q + 1.1, .4) });
      if (t >= E.z) { cText('> ATOMS ON EARTH', 540, 1300, { size: 80, color: CL.green, weight: '800', glow: CL.green, glowBlur: 24, alpha: show(t, E.z, .3) }); cSparks(540, 1300, E.z + .2, t, CL.green, 20, 340, 8); }
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YES OR NO?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Shuffle a ' }, { s: 'deck', c: CL.gold }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
