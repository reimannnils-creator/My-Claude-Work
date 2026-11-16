// Episode 55 - "Math! 1/89 hides the Fibonacci numbers" (Math Bites #28). Black background, yellow / light green / red / blue.
// 1/89 = sum of F_n / 10^(n+1): F_1 = 1 at the second decimal place, F_2 at the third, ... (checked below with exact BigInt arithmetic).
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'f1', text: 'One divided by eighty-nine looks random. But it hides the Fibonacci numbers.' },
  { cue: 'f2', text: 'Write the Fibonacci numbers: one, one, two, three, five, eight, thirteen. Shift each one place further to the right.' },
  { cue: 'f3', text: 'Add them up, and the sum is one over eighty-nine.' },
  { cue: 'f4', text: 'Zero point zero one one two three five eight. The digits follow Fibonacci, until thirteen starts to carry over.' },
  { cue: 'f5', text: 'It works because the endless Fibonacci sum is exactly one over eighty-nine. Follow for more.' },
]);
const FIB = [1, 1, 2, 3, 5, 8, 13];
const DIGITS = String(10n ** 24n / 89n).padStart(24, '0');                 // decimals of 1/89
console.assert(DIGITS.startsWith('01123595505617977528'), 'digits of 1/89 ' + DIGITS);
{ let s = 0n; const N = 60n; for (let k = 1; k <= 40; k++) { let a = 0n, b = 1n; for (let i = 0; i < k; i++) [a, b] = [b, a + b]; s += a * 10n ** (N - BigInt(k + 1)); } console.assert(s / 10n ** (N - 30n) === 10n ** 30n / 89n, 'sum of F_k / 10^(k+1) equals 1/89'); }
const COL = [Y, G, B, Y, G, B, R];
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const X0 = 250, XD = 330, CW = 52, RY = k => 430 + k * 76;
const colX = c => XD + (c - 1) * CW;                                          // x of decimal place c (1-based)
function sceneA(t) {
  withPop(t, E.big, 540, 620, () => textRuns([{ s: '1', color: Y }, { s: ' ÷ ', color: '#888' }, { s: '89', color: Y }], 0, 0, 190, MONO), .6);
  const a = show(t, E.big + .5); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text('= 0.01123595505617…', 540, 830, { size: 52, color: '#fff', font: MONO }); text('looks random', 540, 920, { size: 48, color: '#aaa' }); ctx.restore(); }
  const b = show(t, E.fib); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; text('FIBONACCI?', 540, 1030, { size: 64, color: G, glow: G, glowBlur: 14 }); ctx.restore(); }
}
function sceneB(t) {
  text('FIBONACCI, SHIFTED', 540, 330, { size: 56, color: Y, glow: Y, glowBlur: 14, alpha: show(t, E.row0 - .3) });
  FIB.forEach((f, k) => {
    const t0 = lerp(E.row0, E.row1, k / 6), a = show(t, t0); if (a <= 0) return; const s = String(f), last = k + 2;       // last digit sits at decimal place k+2
    ctx.save(); ctx.globalAlpha *= a;
    text(k === 0 ? '0.' : '0.', X0, RY(k), { size: 56, color: '#555', font: MONO, align: 'left' });
    for (let j = 0; j < s.length; j++) text(s[j], colX(last - s.length + 1 + j), RY(k), { size: 56, color: COL[k], font: MONO });
    ctx.restore();
  });
  const L = show(t, E.sumline, .3); if (L > 0) { ctx.save(); ctx.globalAlpha *= L; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(X0 - 10, RY(6) + 36); ctx.lineTo(colX(9) + 50, RY(6) + 36); ctx.stroke(); ctx.restore(); }
  if (t >= E.sumline) {                                                      // result row: digits appear one by one, the 8 becomes a 9 when 13 carries
    const n = Math.min(7, Math.floor(7 * prog(t, E.dig0, E.dig1) + .999)), carried = t >= E.carry, ry = RY(6) + 100;
    text('0.', X0, ry, { size: 56, color: '#555', font: MONO, align: 'left' });
    const res = '0112358';
    for (let j = 0; j < (t >= E.dig0 ? n : 0); j++) { let ch = res[j], col = G; if (j === 6 && carried) { ch = '9'; col = R; } text(ch, colX(j + 1 - 0) - 0, ry, { size: 56, color: col, font: MONO, glow: j === 6 && carried ? R : null, glowBlur: 16 }); }
    const e = show(t, E.eq); if (e > 0) text('= 1 / 89', 540, ry + 90, { size: 60, color: Y, font: MONO, alpha: e, glow: Y, glowBlur: 14 });
    if (carried) { const c = show(t, E.carry); ctx.save(); ctx.globalAlpha *= c; ctx.strokeStyle = R; ctx.lineWidth = 6; roundRect(colX(7) - 36, RY(6) - 40, CW * 2 + 18, 80, 14); ctx.stroke(); ctx.restore(); }
  }
}
function sceneC(t) {
  withPop(t, E.formula, 540, 640, () => { textRuns([{ s: '1/89', color: Y }, { s: ' = ', color: '#888' }, { s: 'Σ', color: G }], 0, -60, 120, MONO); textRuns([{ s: 'F', color: B }, { s: 'n', color: '#fff' }, { s: ' / 10', color: '#fff' }, { s: 'n+1', color: '#fff' }], 0, 80, 90, MONO); }, .6);
  followPill(t, E.follow, 540, 1000);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #28', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.f2.start + .3], [sceneB, C.f2.start, C.f5.start + .3], [sceneC, C.f5.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
