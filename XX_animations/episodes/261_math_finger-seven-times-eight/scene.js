// Episode 261 (clean look): 7 x 8 on the fingers (6-10 method) = 56; question 8 x 9. Voice storm.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'Seven times eight on your fingers! Touch finger seven to finger eight. Five fingers at the bottom: fifty. Three times two on top: six. Fifty-six!' },
  { cue: 'x1', text: 'Your turn: eight times nine. Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const FY = n => 1200 - (n - 6) * 118;                       // finger 6 (thumb) at the bottom, 10 (little finger) on top
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    const asking = t >= E.q, touch = asking ? 0 : ease.inOut(prog(t, E.a, E.a + .55)) , low = !asking && t >= E.b, top = !asking && t >= E.c;
    for (let h = 0; h < 2; h++) {
      const k = ease.outBack(prog(t, .1 + h * .12, .6 + h * .12)), dir = h ? -1 : 1, baseX = h ? 870 : 210, mine = h ? 8 : 7;
      ctx.save(); ctx.translate(-dir * (1 - k) * 600, 0);
      // forearm, palm and the fingers: 6 = thumb (short, thick), 8 = middle finger (longest), 10 = little finger (small)
      const LEN = { 6: 400, 7: 466, 8: 490, 9: 462, 10: 408 }, TH = { 6: 104, 7: 92, 8: 94, 9: 90, 10: 78 };
      const mx = x => h ? 1080 - x : x, skin = '#F4F1E8';
      const capsule = (x0, y0, x1, y1, w, col) => { ctx.lineCap = 'round'; ctx.strokeStyle = '#111'; ctx.lineWidth = w + 12; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
      capsule(mx(-120), 1420, mx(110), 1090, 170, '#E4DFD2');
      ctx.fillStyle = '#E4DFD2'; ctx.strokeStyle = '#111'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(mx(-60), FY(10) - 20); ctx.quadraticCurveTo(mx(150), FY(10) - 70, mx(232), FY(10)); ctx.lineTo(mx(240), FY(7)); ctx.quadraticCurveTo(mx(235), FY(6) + 75, mx(120), FY(6) + 66); ctx.quadraticCurveTo(mx(0), FY(6) + 90, mx(-70), FY(6) + 40); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let n = 10; n >= 6; n--) {
        const touching = n === mine, wig = !asking && t < E.a ? Math.sin(t * 6 + n + h) * 8 : 0;
        const tipX = mx(LEN[n]) + dir * wig, tipY = FY(n) + (n === 6 ? 26 : 0);
        const tx = lerp(tipX, 540 - dir * 42, touching ? touch : 0), ty = lerp(tipY, 1023, touching ? touch : 0);
        const isLow = low && n <= mine, isTop = top && n > mine, col = isLow ? CL.gold : isTop ? CL.green : skin;
        const bx = mx(n === 6 ? 150 : 205), by = FY(n) - (n === 6 ? 18 : 0);
        capsule(bx, by, tx, ty, TH[n], col);
        // nail at the tip, number on the finger just behind it
        const an = Math.atan2(ty - by, tx - bx);
        ctx.save(); ctx.translate(tx, ty); ctx.rotate(an); ctx.fillStyle = 'rgba(255,255,255,.55)'; roundRect(-4, -TH[n] * .24, TH[n] * .36, TH[n] * .48, TH[n] * .18); ctx.fill(); ctx.restore();
        cText(String(n), tx - Math.cos(an) * 56, ty - Math.sin(an) * 56 + 2, { size: 48, color: '#111', weight: '800' });
      }
      ctx.restore(); }
    if (!asking) {
      cText('7 × 8', 540, 480, { size: 160, color: CL.white, weight: '800', alpha: show(t, .2, .4) });
      if (touch > .98) { cRing(540, 1023, E.a + .55, t, CL.gold, 150); cSparks(540, 1023, E.a + .55, t, CL.gold, 14, 220, 3); }
      if (low) withPop(t, E.b, 280, 1400, () => cText(t >= E.fifty ? '50' : '5 ↓', 0, 0, { size: 140, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 24 }), .3);
      if (top) withPop(t, E.c, 790, 1400, () => cText(t >= E.six ? '6' : '3 × 2', 0, 0, { size: t >= E.six ? 140 : 110, color: CL.green, weight: '800', glow: CL.green, glowBlur: 24 }), .3);
      if (t >= E.z) { withPop(t, E.z, 540, 640, () => cRuns([{ s: '50', c: CL.gold }, { s: ' + ', c: CL.white }, { s: '6', c: CL.green }, { s: ' = 56', c: CL.white }], 0, 0, 116), .35); cSparks(540, 640, E.z + .2, t, CL.gold, 22, 340, 8); }
    } else {
      const k = show(t, E.q, .4); ctx.save(); ctx.globalAlpha *= k;
      cText('8 × 9', 540, 480, { size: 180, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 650); ctx.scale(p, p); cText('= ?', 0, 0, { size: 150, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore(); ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1400, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: '7 × 8', c: CL.gold }, { s: ' finger trick' }]], .1, { size: 68 });
  cDrawCaps(caps, t, { y: 1570, size: 96 });
  cWatermark();
}
