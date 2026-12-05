// Episode 136 (neon style) - the birthday paradox: P(shared birthday) reaches 50.7 % with only 23 people (253 pairs) and 99 % with 57.
const E = TL.events, C = TL.cues;
const PR = (() => { const a = [0]; let q = 1; for (let i = 0; i < 80; i++) { q *= (365 - i) / 365; a.push(1 - q); } return a; })();
console.assert(Math.abs(PR[23] - .5073) < 2e-3 && Math.abs(PR[57] - .9901) < 2e-3, 'P(n)');
const f = x => { const i = Math.floor(x), k = x - i; return lerp(PR[i], PR[Math.min(80, i + 1)], k); };
const caps = buildWordCaps([
  { cue: 'b0', text: 'How many people do you need for a fifty-fifty chance of a shared birthday?' },
  { cue: 'b1', text: 'Most people guess one hundred eighty-three. Half of three hundred sixty-five.' },
  { cue: 'b2', text: 'The answer is only twenty-three.' },
  { cue: 'b3', text: 'Every pair of people is one chance for a match. Twenty-three people make two hundred fifty-three pairs.' },
  { cue: 'b4', text: 'With fifty-seven people, it is already ninety-nine percent.' },
  { cue: 'b5', text: 'Did you guess right? Comment your number!' },
], 3, 14);
const BOX = { x: 150, y: 560, w: 780, h: 600 }, XR = [0, 70], YR = [0, 1], M = nMap(BOX, XR, YR);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
// how far the curve is drawn (number of people)
function tipX(t) {
  if (t < E.curve) return 0;
  if (t < E.ans + .3) return lerp(0, 23, ease.inOut(prog(t, E.curve, E.ans + .3)));
  if (t < E.c57) return 23;
  return lerp(23, 57, ease.inOut(prog(t, E.c57, E.pct + .2)));
}
// the circle of 23 people with all 253 pairs, sorted by distance so it grows evenly
const N = 23, CX = 540, CY = 850, CR = 290;
const ORB = Array.from({ length: N }, (_, i) => { const a = -Math.PI / 2 + 2 * Math.PI * i / N; return [CX + CR * Math.cos(a), CY + CR * Math.sin(a)]; });
const PAIRS = []; for (let d = 1; d <= 11; d++) for (let i = 0; i < N; i++) { const j = (i + d) % N; PAIRS.push([i, j]); }
console.assert(PAIRS.length === 253 || console.log('pairs', PAIRS.length), 'pairs');
const OC = [NEON.cyan, NEON.mag, NEON.lime, NEON.gold, NEON.violet];
function circle(t, dim) {
  const aOrb = show(t, E.orbs, .3) * (1 - show(t, E.back - .15, .35));
  if (aOrb <= 0) return;
  ctx.save(); ctx.globalAlpha *= aOrb;
  const u = prog(t, E.pairs, E.cend), m = Math.min(PAIRS.length, Math.floor(PAIRS.length * ease.inOut(u)));
  if (m > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const [w, a, col] of [[9, .035, NEON.violet], [2.4, .32, NEON.cyan]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha *= 1; ctx.beginPath();
      for (let k = 0; k < m; k++) { const [i, j] = PAIRS[k]; ctx.moveTo(ORB[i][0], ORB[i][1]); ctx.lineTo(ORB[j][0], ORB[j][1]); }
      const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * a; ctx.stroke(); ctx.globalAlpha = a0;
    }
    ctx.restore();
  }
  // one highlighted pair first: "one chance for a match"
  if (t >= E.c1) { const a = show(t, E.c1, .3) * (1 - prog(t, E.pairs + .3, E.pairs + .8)); nLine(ORB[2][0], ORB[2][1], ORB[15][0], ORB[15][1], NEON.lime, 8, a); }
  ORB.forEach((p, i) => { const k = ease.outBack(prog(t, E.orbs + .035 * i, E.orbs + .035 * i + .25)); if (k > 0) nOrb(p[0], p[1], 21 * k, OC[i % OC.length], '', 1); });
  // counter in the middle
  const pc = Math.round(253 * ease.inOut(u));
  if (t >= E.pairs) {
    ctx.save(); ctx.fillStyle = 'rgba(2,3,10,.82)'; ctx.beginPath(); ctx.arc(CX, CY, 138, 0, 7); ctx.fill(); ctx.restore();
    nText(String(pc), CX, CY - 22, { size: 120, color: NEON.lime, glowBlur: 34 });
    nText('pairs', CX, CY + 66, { size: 44, color: NEON.dim, glow: null, weight: '600' });
  } else nText('23', CX, CY, { size: 130, color: NEON.cyan, alpha: show(t, E.orbs + .6, .3), glowBlur: 34 });
  ctx.restore();
}
function chart(t) {
  const aCh = 1 - show(t, E.orbs, .3) + show(t, E.back + .2, .5);
  ctx.save(); ctx.globalAlpha *= aCh;
  const ax = show(t, E.axes, .6);
  nAxes(BOX, XR, YR, 'people', 'chance', ax);
  // y labels
  for (const [v, s] of [[0, '0%'], [1, '100%']]) nText(s, BOX.x - 14, M.Y(v), { size: 30, color: NEON.dim, glow: null, align: 'right', alpha: ax, weight: '600' });
  // the 50 % line
  if (t >= E.half) { const k = show(t, E.half, .6); nLine(BOX.x, M.Y(.5), BOX.x + BOX.w * k, M.Y(.5), NEON.gold, 4, 1, [18, 14]); nText('50%', BOX.x - 14, M.Y(.5), { size: 36, color: NEON.gold, glow: null, align: 'right', alpha: k, weight: '700' }); }
  // the common guess: 183, far off the right edge
  if (t >= E.guess && t < E.curve + .6) {
    const k = 1 - prog(t, E.curve, E.curve + .6), kk = show(t, E.guess, .4);
    ctx.save(); ctx.globalAlpha *= k;
    withPop(t, E.guess, BOX.x + BOX.w - 120, M.Y(.5) - 82, () => nText('183 ?', 0, 0, { size: 84, color: NEON.red, glowBlur: 30 }), .4);
    nLine(BOX.x + BOX.w - 170, M.Y(.5) + 4, BOX.x + BOX.w + 4, M.Y(.5) + 4, NEON.red, 6, kk);
    if (t >= E.half2) nText('365 ÷ 2', BOX.x + BOX.w - 120, M.Y(.5) + 64, { size: 40, color: NEON.red, glow: null, alpha: show(t, E.half2, .3), weight: '600' });
    ctx.restore();
  }
  const tx = tipX(t);
  if (tx > 0) {
    nCurve(f, BOX, XR, YR, NEON.cyan, tx, 9, 1, 0, 140);
    nDot(M.X(tx), M.Y(f(tx)), 14, NEON.white);
  }
  if (t >= E.ans) {                                 // 23 people: 50.7 %
    const k = show(t, E.ans, .4), x = M.X(23), y = M.Y(PR[23]);
    nLine(x, M.Y(0), x, y, NEON.lime, 5, k, [10, 12]);
    withPop(t, E.ans, x, y, () => nDot(0, 0, 20, NEON.lime), .4);
    nBurst(x, y, E.ans, t, NEON.lime, 160);
    withPop(t, E.ans + .15, x + 88, M.Y(.2), () => { nText('23', 0, 0, { size: 96, color: NEON.lime, glowBlur: 34 }); nText('people', 0, 66, { size: 38, color: NEON.dim, glow: null, weight: '600' }); }, .4);
    withPop(t, E.ans + .3, x - 10, y - 74, () => nText('50.7%', 0, 0, { size: 52, color: NEON.lime, glow: null, weight: '700' }), .4);
  }
  if (t >= E.pct) {                                 // 57 people: 99 %
    const k = show(t, E.pct, .4), x = M.X(57), y = M.Y(PR[57]);
    nLine(x, M.Y(0), x, y, NEON.mag, 5, k, [10, 12]);
    withPop(t, E.pct, x, y, () => nDot(0, 0, 20, NEON.mag), .4);
    nBurst(x, y, E.pct, t, NEON.mag, 150);
    withPop(t, E.pct + .1, x + 88, M.Y(.62), () => { nText('57', 0, 0, { size: 84, color: NEON.mag, glowBlur: 34 }); }, .4);
    withPop(t, E.pct + .15, x + 90, y + 66, () => nText('99%', 0, 0, { size: 62, color: NEON.mag, glow: null, weight: '800' }), .4);
  }
  ctx.restore();
}
function draw(t) {
  nBg(t);
  text('MATH BITES', W / 2, 108, { size: 30, font: NFONT, color: NEON.cyan, alpha: .55, weight: '600' });
  chart(t);
  circle(t);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1330, () => nPill('COMMENT YOUR NUMBER', 0, 0, 800, 120, NEON.mag, 1, 46), .45);
  nHook(t, [[{ s: 'How many ' }, { s: 'people', c: NEON.cyan }, { s: ' for a' }], [{ s: 'shared ' }, { s: 'birthday', c: NEON.mag }, { s: '?' }]], .1, { size: 80 });
  nBloom(.55);
  drawWordCaps(caps, t, { y: 1480, size: 100, hi: NEON.cyan });
  nWatermark(t);
}
