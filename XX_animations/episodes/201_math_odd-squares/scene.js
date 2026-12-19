// Episode 201 (clean look) - odd numbers add up to squares: 1, 1+3=4, 1+3+5=9, 1+3+5+7=16; question: 1+3+...+19 (100).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'm0', text: 'Add odd numbers: one, three, five, seven. Always a square!' },
  { cue: 'm1', text: 'One plus three, up to nineteen? Comment your answer!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const TS = [E.o1, E.o3, E.o5, E.o7];
const EQ = [['1', '1'], ['1 + 3', '4'], ['1 + 3 + 5', '9'], ['1 + 3 + 5 + 7', '16']];
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      const C = 100, X0 = 340, Y0 = 520;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const k = Math.max(r, c), tt = TS[k] + .05 * (r + c); if (t < tt) continue;
        const u = ease.outBack(prog(t, tt, tt + .3));
        const col = k % 2 === 0 ? CL.gold : CL.white;
        ctx.save(); ctx.translate(X0 + c * C + C / 2, Y0 + r * C + C / 2); ctx.scale(u, u);
        cRect(-C / 2 + 4, -C / 2 + 4, C - 8, C - 8, 10, col, null); ctx.restore();
      }
      EQ.forEach(([l, r], i) => {
        if (t < TS[i] + .15) return;
        withPop(t, TS[i] + .15, 540, 1010 + i * 100, () => cRuns([{ s: l + ' = ', c: CL.white }, { s: r, c: CL.gold }, { s: ' = ' + (i + 1) + '²', c: CL.gray }], 0, 0, 62), .3);
      });
      if (t >= E.sq) { const k = show(t, E.sq, .4); ctx.save(); ctx.globalAlpha *= k; cText('ALWAYS A SQUARE', 540, 1450, { size: 70, color: CL.green, weight: '800' }); ctx.restore(); }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('1 + 3 + 5 + … + 19', 540, 820, { size: 84, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR ANSWER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Odd numbers make ' }, { s: 'squares', c: CL.gold }]], .1, { size: 68 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
