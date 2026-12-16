// Episode 187 (clean look) - Benford: first digits 1..9 as bars (30.1, 17.6, 12.5, 9.7, 7.9, 6.7, 5.8, 5.1, 4.6 percent); question: second most common (2).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'b0', text: 'Which digit do numbers start with most often?' },
  { cue: 'b1', text: 'It is one! About thirty percent.' },
  { cue: 'b2', text: 'Second most common? Comment your digit!' },
], 3, 14);
const BV = [30.1, 17.6, 12.5, 9.7, 7.9, 6.7, 5.8, 5.1, 4.6];
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    const base = 1160, bw = 82, gap = 18, tot = 9 * bw + 8 * gap, x0 = 540 - tot / 2;
    const k = show(t, .2, .4);
    // axis
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = CL.faint; ctx.fillRect(x0 - 10, base, tot + 20, 5);
    ctx.restore();
    for (let i = 0; i < 9; i++) {
      const x = x0 + i * (bw + gap) + bw / 2;
      const tt = E.bars + .1 + .12 * i;
      const g = t < E.bars ? 0 : ease.out(prog(t, tt, tt + .55));
      const hh = BV[i] / 30.1 * 560 * g;
      const hot = i === 0 && t >= E.one, sec = i === 1 && t >= E.sec;
      const col = hot ? CL.gold : sec ? CL.white : CL.gray;
      if (hh > 1) cRect(x - bw / 2, base - hh, bw, hh, 12, hot ? '#3a2e00' : CL.dim, col, 5);
      cText(String(i + 1), x, base + 62, { size: 66, color: hot ? CL.gold : CL.white, weight: '800' });
      if (g > .85) cText(BV[i].toFixed(0) + '%', x, base - hh - 36, { size: 38, color: col, weight: '700', alpha: g });
    }
    if (t < E.bars) {
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 880); ctx.scale(p, p); cText('?', 0, 0, { size: 420, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 30 }); ctx.restore();
      cText('first digit', 540, 1100, { size: 90, color: CL.white, weight: '800', alpha: show(t, .5, .4) });
    }
    if (t >= E.one) cSparks(x0 + bw / 2, base - 560, E.one + .4, t, CL.gold, 18, 300, 8);
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('2ND DIGIT?', 0, 0, 560, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Most common ' }, { s: 'first digit', c: CL.gold }, { s: '?' }]], .1, { size: 84 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
