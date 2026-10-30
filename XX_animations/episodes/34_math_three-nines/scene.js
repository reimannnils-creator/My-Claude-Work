// Episode 34 - "The biggest number with three nines" (Math Bites #20). Black background, yellow / light green / red / blue.
// Everything on screen is computed: 999, 99^9, 9^99 with exact BigInt arithmetic, and 9^(9^9) from its logarithm
// (digit count and leading digits).  The bars use a logarithmic scale of the number of digits.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'n1', text: 'What is the biggest number you can write with three nines? No plus, no times. Only nines, and powers.' },
  { cue: 'n2', text: 'Most people say nine hundred ninety-nine.' },
  { cue: 'n3', text: 'But ninety-nine to the power of nine is bigger. Over nine hundred quadrillion.' },
  { cue: 'n4', text: 'Nine to the power of ninety-nine is bigger still. It has ninety-five digits.' },
  { cue: 'n5', text: 'But the winner is nine to the power of nine to the power of nine. A number with over three hundred sixty-nine million digits.' },
  { cue: 'n6', text: 'Same three nines. Unimaginably bigger. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const group = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const V1 = 999n, V2 = 99n ** 9n, V3 = 9n ** 99n;
const EXP = 9 ** 9;                                              // 9^(9^9) = 9^387420489
const LOG = EXP * Math.log10(9), DIG4 = Math.floor(LOG) + 1, MANT = Math.pow(10, LOG - Math.floor(LOG));
const dg = v => String(v).length;
console.assert(EXP === 387420489 && V1 < V2 && V2 < V3 && dg(V1) === 3 && dg(V2) === 18 && dg(V3) === 95 && DIG4 === 369693100 && Math.abs(MANT - 4.2812) < .01 && group(V2) === '913,517,247,483,640,899');
const sci = v => { const s = String(v); return s[0] + '.' + s.slice(1, 3) + ' × 10' + String(s.length - 1).split('').map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]).join(''); };
const LMAX = Math.log10(DIG4 + 1), barW = d => Math.max(14, Math.log10(d + 1) / LMAX * 800);
const COLS = [Y, B, G, R];

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
// "9", "99^9", "9^99", "9^9^9": base and (stacked) exponents drawn as real superscripts, left aligned at x
function expr(levels, x, y, size, col) {                          // levels = [base, exp, expexp?]
  const bw = measure(levels[0], size, 'bold', MONO); text(levels[0], x, y, { size, color: col, font: MONO, align: 'left', glow: col, glowBlur: 12 });
  if (levels[1]) { const s1 = size * .62, ex = x + bw + 4, ey = y - size * .42; text(levels[1], ex, ey, { size: s1, color: '#fff', font: MONO, align: 'left' });
    if (levels[2]) { const s2 = size * .46, e2x = ex + measure(levels[1], s1, 'bold', MONO) + 4; text(levels[2], e2x, ey - s1 * .72, { size: s2, color: '#fff', font: MONO, align: 'left' }); } }
}

// ------------------------------------------------------------------ scene A: the question
function sceneA(t) {
  const head = win(t, -1, 99, .4, .4); if (head > 0) { ctx.save(); ctx.globalAlpha *= head; text('THREE NINES', 540, 320, { size: 66, color: Y, glow: Y, glowBlur: 16 }); ctx.restore(); }
  E.nines.forEach((t0, i) => withPop(t, t0, 330 + i * 210, 640, () => text('9', 0, 0, { size: 300, color: Y, font: MONO, glow: Y, glowBlur: 26 }), .5));
  const a = show(t, E.nosigns, .5); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text('+', 330, 930, { size: 150, color: R, font: MONO }); text('×', 540, 930, { size: 150, color: R, font: MONO }); ctx.strokeStyle = R; ctx.lineWidth = 12; ctx.lineCap = 'round'; for (const x of [330, 540]) { ctx.beginPath(); ctx.moveTo(x - 70, 990); ctx.lineTo(x + 70, 870); ctx.stroke(); } ctx.restore(); }
  const b = show(t, E.powers, .5); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; expr(['9', '9'], 700, 960, 140, G); ctx.restore(); text('powers are allowed', 540, 1060, { size: 40, color: G, alpha: b }); }
}

// ------------------------------------------------------------------ scene B: the ladder
const ROW = [430, 610, 790, 990];
function row(t, i, t0, tv, levels, valText, digText, digits, col, tAnim) {
  const a = show(t, t0, .5); if (a <= 0) return; const y = ROW[i];
  ctx.save(); ctx.globalAlpha *= a;
  expr(levels, 90, y, 110, col);
  const va = show(t, tv, .5); if (va > 0) { ctx.save(); ctx.globalAlpha *= va; text(valText, 960, y - 16, { size: valText.length > 18 ? 34 : 44, color: '#fff', font: MONO, align: 'right' }); text(digText, 960, y + 30, { size: 38, color: col, align: 'right' }); ctx.restore(); }
  const bw = barW(digits) * (va > 0 ? ease.out(prog(t, tv, tv + .8)) : 0);
  ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.fillRect(90, y + 62, bw, 18); ctx.restore();
}
function sceneB(t) {
  row(t, 0, E.r1, E.r1 + .3, ['999'], '999', '3 digits', 3, COLS[0]);
  row(t, 1, E.r2, E.v2, ['99', '9'], group(V2), '18 digits', 18, COLS[1]);
  row(t, 2, E.r3, E.v3, ['9', '99'], sci(V3), '95 digits', 95, COLS[2]);
  // the tower: first 9^9 = 387,420,489, then the digit counter races up to 369,693,100
  const a = show(t, E.r4, .5);
  if (a > 0) {
    const y = ROW[3]; ctx.save(); ctx.globalAlpha *= a; expr(['9', '9', '9'], 90, y + 10, 110, COLS[3]); ctx.restore();
    const ia = show(t, E.inner, .5); if (ia > 0 && t < E.v4) { ctx.save(); ctx.globalAlpha *= ia; text('9⁹ = ' + group(EXP), 960, y, { size: 44, color: '#fff', font: MONO, align: 'right' }); ctx.restore(); }
    if (t >= E.v4) {
      const k = ease.in(prog(t, E.v4, E.v4_end)), n = Math.floor(DIG4 * k);
      text(t >= E.v4_end ? sci0() : group(n) + ' …', 960, y - 16, { size: t >= E.v4_end ? 34 : 44, color: '#fff', font: MONO, align: 'right' });
      text(group(t >= E.v4_end ? DIG4 : n) + ' digits', 960, y + 30, { size: 38, color: COLS[3], align: 'right' });
      ctx.save(); ctx.fillStyle = COLS[3]; ctx.shadowColor = COLS[3]; ctx.shadowBlur = 14; ctx.fillRect(90, y + 72, barW(n), 18); ctx.restore();
      if (t >= E.v4_end) ring(540, y, E.v4_end, t, R, 420, 1.1, 7);
    }
  }
  if (t >= E.same) {
    const b = show(t, E.same, .6) * (1 - prog(t, E.follow - .3, E.follow)); ctx.save(); ctx.globalAlpha *= b; text('same three nines', 540, 1125, { size: 52, color: Y, glow: Y, glowBlur: 14 }); ctx.restore();
  }
  followPill(t, E.follow, 540, 1105);
}
const sci0 = () => MANT.toFixed(2) + ' × 10^' + group(Math.floor(LOG));

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #20', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.n2.start + .5], [sceneB, C.n2.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
