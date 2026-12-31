// Episode 179 (clean look) - rule of 72: years to double = 72 / rate; 6% = 12, 9% = 8, 12% = 6; question: 8% (9 years).
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'r0', text: 'How long does money take to double?' },
  { cue: 'r1', text: 'Divide seventy-two by the interest rate.' },
  { cue: 'r2', text: 'At six percent: seventy-two divided by six is twelve years.' },
  { cue: 'r3', text: 'At nine percent: eight years. At twelve percent: six years.' },
  { cue: 'r4', text: 'How many years to double at eight percent? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.f) {
      const a = show(t, .15, .4) * (1 - prog(t, E.f - .05, E.f + .3));
      ctx.save(); ctx.globalAlpha *= a;
      cText('$100', 250, 860, { size: 130, color: CL.white, weight: '800' });
      cText('→', 540, 860, { size: 120, color: CL.gray });
      cText('$200', 830, 860, { size: 130, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 24 });
      cText('how many years?', 540, 1080, { size: 80, color: CL.gray });
      ctx.restore();
    } else if (t < E.q) {
      const a = show(t, E.f, .4) * (1 - prog(t, E.q - .3, E.q));
      ctx.save(); ctx.globalAlpha *= a;
      cRuns([{ s: '72', c: CL.gold }, { s: ' ÷ ', c: CL.gray }, { s: 'rate', c: CL.white }], 540, 720, 130);
      cText('= years to double', 540, 840, { size: 62, color: CL.gray });
      const rows = [['6%', '12', E.six, E.ans], ['9%', '8', E.nine, E.nine + .8], ['12%', '6', E.tw, E.tw + .8]];
      rows.forEach(([r, y, t0, t1], i) => {
        if (t < t0) return;
        const yy = 1000 + i * 150;
        ctx.save(); ctx.globalAlpha *= show(t, t0, .3);
        cRuns([{ s: r, c: CL.white }, { s: '  →  ', c: CL.gray }, { s: t >= t1 ? y + ' years' : '72 ÷ ' + r.replace('%', ''), c: t >= t1 ? CL.green : CL.gold }], 540, yy, 90);
        ctx.restore();
      });
      ctx.restore();
    } else {
      const q = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= q;
      cText('8%', 540, 800, { size: 300, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ? years', 0, 0, { size: 130, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 600, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Double your ' }, { s: 'money', c: CL.gold }]], .1, { size: 90 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
