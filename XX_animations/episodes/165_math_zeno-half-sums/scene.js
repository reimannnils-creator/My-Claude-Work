// Episode 165 (clean look) - Zeno: 1/2 + 1/4 + 1/8 + ... fills a bar to exactly 1; question: does 1/2 + 1/3 + 1/4 + ... also stop? (no - it grows beyond every limit)
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'z0', text: 'Walk to the wall: first half of the way, then half of the rest.' },
  { cue: 'z1', text: 'One half. Then one quarter.' },
  { cue: 'z2', text: 'Then one eighth, one sixteenth, and so on.' },
  { cue: 'z3', text: 'You never stop adding, but the pieces get tiny.' },
  { cue: 'z4', text: 'Together they fill the whole square. Forever, the sum is exactly one!' },
  { cue: 'z5', text: 'So infinitely many numbers can add up to a finite number.' },
  { cue: 'z6', text: 'Does one half plus one third plus one quarter, forever, also stop? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const BX = 120, BY = 800, BW = 840, BH = 300;
// piece k (1-based) occupies [1 - 2^-(k-1), 1 - 2^-k] of the bar; appear time per piece
const T = [E.half, E.quarter, E.eighth, E.sixteenth];
for (let k = 4; k < 12; k++) T.push(E.rest + .15 + (k - 4) * .12);
const COL = [CL.gold, CL.white, CL.gold, CL.white];
function bar(t) {
  if (t >= E.q) return;
  const a = show(t, .15, .4) * (1 - prog(t, E.q - .3, E.q));
  ctx.save(); ctx.globalAlpha *= a;
  cRect(BX, BY, BW, BH, 10, null, CL.gray, 5);
  cText('WALL', BX + BW + 5, BY + BH + 44, { size: 34, color: CL.gray, align: 'right' }); cText('START', BX, BY + BH + 44, { size: 34, color: CL.gray, align: 'left' });
  let sum = 0;
  for (let k = 1; k <= 12; k++) {
    const t0 = T[k - 1]; if (t < t0) break;
    const w = BW * Math.pow(.5, k), x = BX + BW * (1 - Math.pow(.5, k - 1)), u = ease.out(prog(t, t0, t0 + .35));
    cRect(x + 3, BY + 3, Math.max(2, (w - 6) * u), BH - 6, 6, k % 2 ? CL.gold : CL.white, null, 0, k > 4 ? .9 : 1);
    if (k <= 3 && u > .5) cText(['1/2', '1/4', '1/8', '1/16'][k - 1], x + w / 2, BY + BH / 2, { size: k < 3 ? 80 : 44, color: '#000', weight: '800' });
    sum += Math.pow(.5, k) * u;
  }
  if (t >= E.full) { const g = show(t, E.full, .6); ctx.save(); ctx.globalAlpha *= g; cRect(BX, BY, BW, BH, 10, null, CL.green, 8); ctx.restore(); cSparks(BX + BW / 2, BY + BH / 2, E.full + .9, t, CL.green, 24, 420, 9); cRing(BX + BW / 2, BY + BH / 2, E.full + .9, t, CL.green, 380); }
  // running sum
  const done = t >= E.full + .6;
  const sumTxt = done ? '= 1' : ' ';
  cRuns([{ s: '1/2 + 1/4 + 1/8 + 1/16 + \u2026', c: CL.white }, { s: done ? '  = 1' : '', c: CL.green }], 540, 1260, 46);
  if (t >= E.tiny) cText('pieces: ' + Math.min(99, 4 + Math.floor((t - E.tiny) * 12)) + '\u2026', 540, 650, { size: 64, color: CL.gold });
  ctx.restore(); void sum; void sumTxt;
}
function question(t) {
  if (t < E.q) return;
  const a = show(t, E.q, .4);
  ctx.save(); ctx.globalAlpha *= a;
  cRuns([{ s: '1/2 + 1/3 + 1/4 + 1/5 \u2026', c: CL.white }], 540, 860, 72);
  const p = 1 + .06 * Math.sin(t * 5);
  ctx.save(); ctx.translate(540, 1060); ctx.scale(p, p); cText('= ?', 0, 0, { size: 200, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
  ctx.restore();
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => { bar(t); question(t); }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YES OR NO?', 0, 0, 560, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Infinite sum' }], [{ s: '= ', c: CL.white }, { s: '1', c: CL.gold }, { s: '?' }]], .1, { size: 84 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
