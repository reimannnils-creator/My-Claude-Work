// Episode 60 - "Math! 142857, the cyclic number" (Math Bites #31). Black background, yellow / light green / red / blue.
// 1/7 = 0.142857 142857...; 142857 x 2..6 are rotations of the same six digits; 142857 x 7 = 999999 = 10^6 - 1 (all checked below).
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'k1', text: 'One divided by seven is zero point one four two eight five seven, repeating.' },
  { cue: 'k2', text: 'Now multiply one four two eight five seven by two, three, four, five, and six.' },
  { cue: 'k3', text: 'The same six digits come back, just rotated.' }, { cue: 'k4', text: 'But multiply by seven, and you get nine nine nine nine nine nine.' },
  { cue: 'k5', text: 'That is why one over seven repeats: seven times one four two eight five seven is one million minus one. Follow for more.' },
]);
const N = 142857;
console.assert(String(10n ** 12n / 7n).padStart(12, '0') === '142857142857', '1/7 digits');
for (let m = 2; m <= 6; m++) console.assert([...String(N * m)].sort().join('') === [...String(N)].sort().join('') && (String(N) + String(N)).includes(String(N * m)), 'rotation x' + m);
console.assert(N * 7 === 999999 && 7 * N === 10 ** 6 - 1, 'x7');
const DC = { 1: Y, 4: G, 2: B, 8: R, 5: '#c77dff', 7: '#ffffff' };
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function digits(s, x, y, size, alpha = 1, glow = null) { const cw = size * .62; [...s].forEach((d, i) => text(d, x + (i - (s.length - 1) / 2) * cw, y, { size, color: glow || DC[d], font: MONO, alpha, glow: glow, glowBlur: glow ? 18 : 0 })); }
function sceneA(t) {
  withPop(t, E.seven, 540, 560, () => textRuns([{ s: '1', color: Y }, { s: ' ÷ ', color: '#888' }, { s: '7', color: Y }], 0, 0, 190, MONO), .6);
  const a = show(t, E.dec); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text('= 0.', 250, 780, { size: 64, color: '#fff', font: MONO, align: 'left' }); digits('142857', 650, 780, 64); digits('142857', 650 + 6 * 40, 780, 64, .45); text('…', 1040, 780, { size: 64, color: '#888', font: MONO }); ctx.restore(); }
}
function sceneB(t) {
  text('MULTIPLY 142857', 540, 330, { size: 56, color: Y, glow: Y, glowBlur: 14, alpha: show(t, E.mul0 - .6) });
  const rows = [1, 2, 3, 4, 5, 6, 7];
  rows.forEach((m, i) => {
    const t0 = m === 1 ? E.mul0 - .5 : m === 7 ? E.x7 : lerp(E.mul0, E.mul1, (m - 2) / 4), a = show(t, t0); if (a <= 0) return; const y = 440 + i * 95, nines = m === 7 && t >= E.nines;
    ctx.save(); ctx.globalAlpha *= a; text('× ' + m, 320, y, { size: 56, color: '#aaa', font: MONO, align: 'right' }); text('=', 400, y, { size: 56, color: '#555', font: MONO });
    digits(String(N * m), 700, y, 64, 1, nines ? R : null); ctx.restore();
  });
  const s = show(t, E.same); if (s > 0 && t < E.x7) { ctx.save(); ctx.globalAlpha *= s; text('same digits, rotated', 540, 1075, { size: 46, color: G, glow: G, glowBlur: 12 }); ctx.restore(); }
}
function sceneC(t) {
  header(t);
  const a = show(t, E.f1); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: '7 × 142857', color: Y }, { s: ' = ', color: '#888' }, { s: '999999', color: R }], 540, 520, 62, MONO); ctx.restore(); }
  const b = show(t, E.f2); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; textRuns([{ s: '999999', color: R }, { s: ' = ', color: '#888' }, { s: '10⁶ − 1', color: G }], 540, 660, 62, MONO); ctx.restore(); }
  const c = show(t, E.f2 + 1.2); if (c > 0) { ctx.save(); ctx.globalAlpha *= c; textRuns([{ s: '1/7', color: Y }, { s: ' = ', color: '#888' }, { s: '142857', color: G }, { s: ' / ', color: '#888' }, { s: '999999', color: R }], 540, 820, 54, MONO); ctx.restore(); }
  followPill(t, E.follow, 540, 1010);
}
function header(t) { const a = show(t, E.why, .4); if (a > 0) text('WHY IT REPEATS', 540, 330, { size: 56, color: Y, glow: Y, glowBlur: 14, alpha: a }); }
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #31', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.k2.start + .3], [sceneB, C.k2.start, C.k5.start + .3], [sceneC, C.k5.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
