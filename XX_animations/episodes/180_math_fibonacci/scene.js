// Episode 180 (clean look) - Fibonacci: add the last two numbers: 1 1 2 3 5 8 13 21 34, next 55.
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'b0', text: 'Fibonacci: add the last two numbers.' },
  { cue: 'b1', text: 'One plus one is two. One plus two is three.' },
  { cue: 'b2', text: 'Two plus three is five. Three plus five is eight.' },
  { cue: 'b3', text: 'Then thirteen, twenty-one, thirty-four.' },
  { cue: 'b4', text: 'What comes after thirty-four? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const SEQ = [[1, 0], [1, 0], [2, 'o'], [3, 's2'], [5, 's3'], [8, 's4'], [13, 'n13'], [21, 'n21'], [34, 'n34']];
const TT = [.2, .5, E.s1, E.s2, E.s3, E.s4, E.n13, E.n21, E.n34];
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q) {
      const a = show(t, .15, .4) * (1 - prog(t, E.q - .3, E.q));
      ctx.save(); ctx.globalAlpha *= a;
      const n = TT.filter(x => t >= x).length, vis = SEQ.slice(0, n);
      const last = vis.slice(-4), size = 130, w = 230;
      last.forEach(([v], i) => {
        const idx = n - last.length + i, x = 540 + (i - (last.length - 1) / 2) * (w + 10), isNew = idx === n - 1;
        const hi = isNew && idx >= 2;
        cRect(x - w / 2, 800, w, 170, 24, hi ? '#2a2410' : CL.faint, hi ? CL.gold : CL.dim, 5);
        cText(String(v), x, 885, { size: v > 99 ? 90 : size, color: hi ? CL.gold : CL.white, weight: '800' });
      });
      if (n >= 3) { const [x, y] = [vis[n - 3][0], vis[n - 2][0]]; cRuns([{ s: String(x), c: CL.white }, { s: ' + ', c: CL.gray }, { s: String(y), c: CL.white }, { s: ' = ', c: CL.gray }, { s: String(x + y), c: CL.gold }], 540, 1120, 100); }
      cText('1  1  2  3  5  8  13  21  34'.split('  ').slice(0, n).join('  '), 540, 1300, { size: 50, color: CL.gray });
      ctx.restore();
    } else {
      const q = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= q;
      cRuns([{ s: '21 + 34', c: CL.white }], 540, 800, 150);
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1080); ctx.scale(p, p); cText('= ?', 0, 0, { size: 220, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 600, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Fibonacci ' }, { s: 'numbers', c: CL.gold }]], .1, { size: 90 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
