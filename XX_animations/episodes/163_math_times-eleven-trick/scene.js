// Episode 163 (clean look) - times-eleven trick: 23 x 11: split the digits, the sum goes in the middle -> 253; 78 x 11: 7 + 8 = 15, carry the 1 -> 858; then 45 x 11 = ? (495).
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'b0', text: 'Multiply by eleven in your head. Twenty-three times eleven.' },
  { cue: 'b1', text: 'Split the digits: two and three.' },
  { cue: 'b2', text: 'Add them: two plus three is five.' },
  { cue: 'b3', text: 'Put the five in the middle. Two hundred fifty-three!' },
  { cue: 'b4', text: 'Seventy-eight times eleven. Seven plus eight is fifteen.' },
  { cue: 'b5', text: 'Write the five, carry the one. Eight hundred fifty-eight!' },
  { cue: 'b6', text: 'Now you try: forty-five times eleven? Comment your answer!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const YD = 900, YS = 1190, SZ = 230;
function trick(t, c) {
  if (t < c.tin || t >= c.tout) return;
  const a = show(t, c.tin, .4) * (1 - show(t, c.tout - .35, .35));
  const L = Math.floor(c.v / 10), Rr = c.v % 10, sum = L + Rr, units = sum % 10, tens = Math.floor(sum / 10);
  ctx.save(); ctx.globalAlpha *= a;
  cRuns([{ s: String(c.v) }, { s: ' \u00d7 11', c: CL.gold }], 540, 560, 130);
  const sp = ease.inOut(prog(t, c.tsplit, c.tsplit + .5)), co = ease.inOut(prog(t, c.tdrop + .3, c.tdrop + .9));
  const dx = lerp(lerp(66, 215, sp), 130, co);
  const done = t >= c.tdone, col = done ? CL.green : CL.white;
  // carry: the tens digit flies to the left digit
  let ld = L, pulse = 1;
  if (tens && t >= c.tcarry + .5) { ld = L + 1; pulse = 1 + .25 * (1 - prog(t, c.tcarry + .5, c.tcarry + .85)); }
  ctx.save(); ctx.translate(540 - dx, YD); ctx.scale(pulse, pulse); cText(String(ld), 0, 0, { size: SZ, color: tens && t >= c.tcarry + .5 ? CL.gold : col, weight: '800', glow: done ? CL.green : null, glowBlur: 22 }); ctx.restore();
  cText(String(Rr), 540 + dx, YD, { size: SZ, color: col, weight: '800', glow: done ? CL.green : null, glowBlur: 22 });
  // sum row
  if (t >= c.tsum) {
    const sa = show(t, c.tsum, .35) * (1 - prog(t, c.tdrop + .3, c.tdrop + .6));
    ctx.save(); ctx.globalAlpha *= sa; cText(L + ' + ' + Rr + ' =', 400, YS, { size: 92, color: CL.white }); ctx.restore();
    const ux = tens ? 740 : 720, tx = 665, dr = ease.inOut(prog(t, c.tdrop, c.tdrop + .55));
    // units digit: sits in the row, then drops into the gap
    const px = lerp(ux, 540, dr), py = lerp(YS, YD, dr), ps = lerp(92, SZ, dr);
    if (tens && t < c.tdrop - .01) cText(String(tens), tx + 8, YS, { size: 92, color: CL.gold, alpha: sa, glow: CL.gold, glowBlur: 14 });
    if (tens && t >= c.tdrop - .01) { const u = ease.inOut(prog(t, c.tcarry, c.tcarry + .5)); if (u < 1) cText(String(tens), lerp(tx + 8, 540 - dx, u), lerp(YS, YD - 40, u), { size: lerp(92, 150, u), color: CL.gold, glow: CL.gold, glowBlur: 20 }); }
    cText(String(units), px, py, { size: ps, color: dr > .98 && done ? CL.green : CL.gold, weight: '800', glow: dr > .98 && done ? CL.green : CL.gold, glowBlur: 18 });
  }
  if (t >= c.tdone) { cSparks(540, YD, c.tdone, t, CL.green, 22, 380, c.v); cRing(540, YD, c.tdone, t, CL.green, 340); }
  ctx.restore();
}
const CA = { v: 23, tin: E.inA, tout: E.outA, tsplit: E.splitA, tsum: E.sumA, tdrop: E.dropA, tcarry: 1e9, tdone: E.doneA };
const CB = { v: 78, tin: E.inB, tout: E.outB, tsplit: E.splitB, tsum: E.sumB, tdrop: E.dropB, tcarry: E.carryB, tdone: E.doneB };
function lastQ(t) {
  if (t < E.inC) return;
  const a = show(t, E.inC, .4);
  ctx.save(); ctx.globalAlpha *= a;
  cRuns([{ s: '45' }, { s: ' \u00d7 11', c: CL.gold }], 540, 560, 130);
  const p = 1 + .08 * Math.sin(t * 5);
  ctx.save(); ctx.translate(540, YD); ctx.scale(p, p); cText('?', 0, 0, { size: 330, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 30 }); ctx.restore();
  ctx.restore();
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => { trick(t, CA); trick(t, CB); lastQ(t); }, 960, .04);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR ANSWER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Multiply by' }], [{ s: '11', c: CL.gold }, { s: ' in your head' }]], .1, { size: 84 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
