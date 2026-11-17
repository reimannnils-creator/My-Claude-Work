// Episode 59 - "Math! Odd numbers add up to squares" (Math Bites #30). Black background, yellow / light green / red / blue.
// 1 + 3 + 5 + 7 = 16 = 4^2; every L-shaped border around an n x n square holds 2n + 1 cells, so the next square is (n+1) x (n+1).
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'q1', text: 'One plus three plus five plus seven equals sixteen. That is four squared.' },
  { cue: 'q2', text: 'Add the first odd numbers, and you always get a square number.' },
  { cue: 'q3', text: 'Why? Start with one square. Add an L-shaped border of three squares: now it is a two by two square.' },
  { cue: 'q4', text: 'Add an L of five: three by three. An L of seven: four by four.' },
  { cue: 'q5', text: 'Each new L has exactly two more squares than the last one. So the first n odd numbers always make an n by n square. Follow for more.' },
]);
for (let n = 1; n <= 12; n++) { let s = 0; for (let k = 1; k <= n; k++) s += 2 * k - 1; console.assert(s === n * n, 'odd sum ' + n); }
console.assert(1 + 3 + 5 + 7 === 16 && (n => n * n + (2 * n + 1) === (n + 1) * (n + 1))(5), 'L border has 2n+1 cells');
const COL = [Y, G, B, R], show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const header = (t, s, t0) => { const a = show(t, t0, .4); if (a > 0) text(s, 540, 330, { size: 60, color: Y, glow: Y, glowBlur: 14, alpha: a }); };
function sceneA(t) {
  header(t, 'ODD NUMBERS', E.sum - .2);
  const a = show(t, E.sum); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: '1', color: Y }, { s: ' + ', color: '#888' }, { s: '3', color: G }, { s: ' + ', color: '#888' }, { s: '5', color: B }, { s: ' + ', color: '#888' }, { s: '7', color: R }], 540, 600, 96, MONO); ctx.restore(); }
  const b = show(t, E.sq4); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; textRuns([{ s: '= 16 = ', color: '#fff' }, { s: '4²', color: G }], 540, 760, 100, MONO); ctx.restore(); }
}
function sceneB(t) {
  header(t, 'ALWAYS A SQUARE', E.tab - .2);
  const rows = [['1', 1], ['1 + 3', 2], ['1 + 3 + 5', 3], ['1 + 3 + 5 + 7', 4]];
  rows.forEach(([s, n], i) => { const a = show(t, lerp(E.tab, E.tab1 + .3, i / 3)); if (a <= 0) return; const y = 520 + i * 120; ctx.save(); ctx.globalAlpha *= a;
    text(s, 560, y, { size: 62, color: '#fff', font: MONO, align: 'right' }); textRuns([{ s: '= ' + n * n + ' = ', color: '#888' }, { s: n + '²', color: COL[i] }], 790, y, 62, MONO); ctx.restore(); });
}
function sceneC(t) {
  header(t, 'WHY? L-SHAPES', E.sq1 - .6);
  const X0 = 340, Y0 = 430, S = 100, G0 = 8, tm = [E.sq1, E.l3, E.l5, E.l7];
  for (let n = 1; n <= 4; n++) {
    const t0 = tm[n - 1]; if (t < t0) continue; const cells = []; for (let c = 0; c < n; c++) cells.push([n - 1, c]); for (let r = 0; r < n - 1; r++) cells.push([r, n - 1]);
    cells.forEach(([r, c], i) => { const k = ease.outBack(prog(t, t0 + i * .1, t0 + i * .1 + .3)); if (k <= 0) return; ctx.save(); ctx.translate(X0 + c * S + S / 2, Y0 + r * S + S / 2); ctx.scale(k, k); ctx.fillStyle = COL[n - 1]; ctx.shadowColor = COL[n - 1]; ctx.shadowBlur = 10; roundRect(-S / 2 + G0 / 2, -S / 2 + G0 / 2, S - G0, S - G0, 12); ctx.fill(); ctx.restore(); });
  }
  [[E.sz2, '1 + 3 = 4 = 2²'], [E.sz3, '1 + 3 + 5 = 9 = 3²'], [E.sz4, '1 + 3 + 5 + 7 = 16 = 4²']].forEach(([t0, s], i) => { const a = show(t, t0), b = i < 2 ? 1 - show(t, [E.l5, E.l7, E.two][i] - .3, .3) * 0 : 1; if (a > 0) { const last = i === 2 || t < [E.l5, E.l7, 99][i] ? 1 : 0; if (last) text(s, 540, 890, { size: 50, color: COL[i + 1], font: MONO, alpha: a }); } });
  if (t >= E.l3 && t < E.sq1 + 99) { const lab = t >= E.l7 ? '+7' : t >= E.l5 ? '+5' : '+3'; const k = 1; text(lab, 880, 480, { size: 70, color: t >= E.l7 ? R : t >= E.l5 ? B : G, font: MONO, alpha: k }); }
  const f = show(t, E.formula); if (f > 0) { ctx.save(); ctx.globalAlpha *= f; textRuns([{ s: '1+3+…+(2n−1)', color: Y }, { s: ' = ', color: '#888' }, { s: 'n²', color: G }], 540, 990, 58, MONO); ctx.restore(); }
  followPill(t, E.follow, 540, 1090);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #30', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.q2.start + .3], [sceneB, C.q2.start, C.q3.start + .3], [sceneC, C.q3.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
