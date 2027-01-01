// Episode 295: answer to 287. A 55 x 55 square of 3025 dots; the k-th border (width k) holds exactly k^3 dots.
const E = TL.events;
const caps = cBuildCaps([{ cue: 'm0', text: "All cubes from 1 to 10. It is a perfect square! First add 1 to 10: 55. Then square it. 3025!" }, { cue: 'm1', text: "And all cubes up to 100? Comment your answer!" }], 3, 16);
const PAL = ['#FFC531', '#5CE08A', '#FF6154', '#5AA9FF', '#C58BFF', '#FF9F43', '#3DD6C6', '#FF7EB6', '#F4F4F2', '#FFC531'];
const GS = 15.4, SX = 540 - 55 * GS / 2, SY = 560, EDGE = [0, 1, 3, 6, 10, 15, 21, 28, 36, 45, 55];
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .1, E.q + .3));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .92;
    let total = 0, top = 0;
    for (let k = 1; k <= 10; k++) {                              // border k grows outwards
      const t0 = .1 + (k - 1) * (E.square - .5) / 10, a = ease.out(prog(t, t0, t0 + .35)); if (a <= 0) continue;
      top = k; total += k * k * k;
      const e0 = EDGE[k - 1], e1 = EDGE[k]; ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = PAL[k - 1];
      for (let y = 0; y < e1; y++) for (let x = y < e0 ? e0 : 0; x < e1; x++) ctx.fillRect(SX + x * GS, SY + y * GS, GS - 3, GS - 3);
      ctx.restore();
    }
    if (t >= E.add && t < E.sq) { const a = ease.outBack(prog(t, E.add, E.add + .35)); cRect(540 - 470 * a, 905, 940 * a, 150, 28, 'rgba(0,0,0,.93)', CL.white, 6); cText('1+2+...+10 = 55', 540, 983, { size: 82 * a, weight: '800' }); }
    if (t >= E.sq) { const a = ease.outBack(prog(t, E.sq, E.sq + .35)); cText('55', 540, SY - 45, { size: 80 * a, weight: '800', color: CL.gold }); cText('55', SX - 55, SY + 27.5 * GS, { size: 70 * a, weight: '800', color: CL.gold }); cRing(540, SY + 27.5 * GS, E.sq, t, CL.white, 620); }
    if (t >= E.res) { const a = ease.outBack(prog(t, E.res, E.res + .4)); cText('55² = 3025', 540, 1480, { size: 130 * a, weight: '800', color: CL.gold }); cSparks(540, 1480, E.res + .1, t, CL.gold, 40, 460, 3); }
    else if (top) { cText('1³ + ... + ' + top + '³', 540, 1450, { size: 62, color: CL.gray }); cText(String(total), 540, 1545, { size: 110, weight: '800' }); }
    ctx.restore();
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const s = 1 + .04 * Math.sin(t * 5); ctx.translate(540, 900); ctx.scale(s, s);
      cText('1³ + 2³', 0, -190, { size: 130, weight: '800' }); cText('+ ... + 100³', 0, -20, { size: 120, weight: '800' }); cText('= ?', 0, 220, { size: 240, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    }
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: '1³ + 2³ + ... + ' }, { s: '10³', c: CL.gold }], [{ s: 'is a square!' }]], .02, { size: 74, y: 235 });
  else cHook(t, [[{ s: 'Up to ' }, { s: '100³', c: CL.gold }, { s: '?' }], [{ s: 'Comment your answer!' }]], E.q + .05, { size: 76, y: 235 });
  cDrawCaps(caps, t, { y: 1680, size: 76 });
  cWatermark();
}
