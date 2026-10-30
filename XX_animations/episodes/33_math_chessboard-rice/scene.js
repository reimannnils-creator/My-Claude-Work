// Episode 33 - "Math! 2^64 - 1 grains of rice" (Math Bites #19). Black background, yellow / light green / red / blue.
// Everything on screen is computed with exact BigInt arithmetic: the grains on every square (2^(k-1)), the total 2^64 - 1,
// and - with the stated assumptions - its mass and how many years of the world's rice harvest that is.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'r1', text: 'A chessboard has sixty-four squares. One grain of rice on the first, two on the second, four on the third.' },
  { cue: 'r2', text: 'Keep doubling on every square.' },
  { cue: 'r3', text: 'The last square alone holds more than nine quintillion grains.' },
  { cue: 'r4', text: 'In total, two to the sixty-fourth minus one. More than eighteen quintillion grains.' },
  { cue: 'r5', text: "That is hundreds of years of the entire world's rice harvest." },
  { cue: 'r6', text: 'Doubling beats everything. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths (exact)
const GR = Array.from({ length: 64 }, (_, k) => 2n ** BigInt(k));            // grains on square k+1
const TOTAL = GR.reduce((a, b) => a + b, 0n);
const group = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
console.assert(TOTAL === 2n ** 64n - 1n && group(TOTAL) === '18,446,744,073,709,551,615' && group(GR[63]) === '9,223,372,036,854,775,808' && GR[2] === 4n);
// assumptions, stated on screen: 25 mg per grain, world rice harvest about 520 million tonnes per year
const MG_PER_GRAIN = 25n, TONNES = TOTAL * MG_PER_GRAIN / 1000000000n;           // mg -> tonnes (1 t = 10^9 mg)
const HARVEST_T = 520000000n, YEARS = TONNES / HARVEST_T;
const COLS = [B, G, Y, R], colOf = k => COLS[Math.min(3, Math.floor(k / 16))];

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 290, { size: 60, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }
const CELL = 80, BX = 540 - 4 * CELL, BY = 370;
const cellXY = k => [BX + (k % 8) * CELL + CELL / 2, BY + Math.floor(k / 8) * CELL + CELL / 2];     // snake-free reading order, left to right
function cascadeN(t) {                                                           // how many squares are lit (accelerating)
  if (t < E.sq1) return 0; if (t < E.casc0) return t >= E.sq3 ? 3 : t >= E.sq2 ? 2 : 1;
  const k = prog(t, E.casc0, E.casc1); return 3 + Math.floor(61 * Math.pow(k, 1.6));
}
function board(t, dimLast) {
  const n = cascadeN(t);
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.globalAlpha *= show(t, E.board, .5);
  for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(BX, BY + i * CELL); ctx.lineTo(BX + 8 * CELL, BY + i * CELL); ctx.moveTo(BX + i * CELL, BY); ctx.lineTo(BX + i * CELL, BY + 8 * CELL); ctx.stroke(); }
  ctx.restore();
  for (let k = 0; k < 64; k++) {
    const [x, y] = cellXY(k), lit = k < n; if (!lit) continue;
    const a = k < 3 ? show(t, [E.sq1, E.sq2, E.sq3][k], .4) : 1, col = colOf(k);
    ctx.save(); ctx.globalAlpha = a * .85; ctx.fillStyle = col; ctx.fillRect(x - CELL / 2 + 3, y - CELL / 2 + 3, CELL - 6, CELL - 6); ctx.restore();
    if (k < 8) text(String(GR[k]), x, y, { size: k < 7 ? 40 : 36, color: '#000', font: MONO, alpha: a });
  }
  return n;
}

// ------------------------------------------------------------------ scenes
function sceneA(t) {
  header(t, 'A CHESSBOARD', Y, -1, 99);
  board(t);
  const n = cascadeN(t); if (n >= 1 && n <= 3) text(`square ${n}: ${GR[n - 1]} grain${n > 1 ? 's' : ''}`, 540, 1085, { size: 44, color: '#fff', font: MONO });
}
function sceneB(t) {
  header(t, 'KEEP DOUBLING', Y, C.r2.start, 99);
  const n = board(t), cur = Math.min(Math.max(n, 1), 64);
  text(`square ${cur}`, 540, 1058, { size: 40, color: colOf(cur - 1), font: MONO });
  const num = t >= E.last ? GR[63] : GR[cur - 1];
  text(group(num) + ' grains', 540, 1104, { size: cur >= 63 ? 36 : 44, color: '#fff', font: MONO });
  if (t >= E.last) { const [x, y] = cellXY(63); ring(x, y, E.last, t, R, 160, 1, 7); const k = .6 + .4 * Math.sin((t - E.last) * 6); ctx.save(); ctx.strokeStyle = R; ctx.lineWidth = 8; ctx.globalAlpha = k; ctx.strokeRect(x - CELL / 2, y - CELL / 2, CELL, CELL); ctx.restore(); }
}
function sceneC(t) {
  header(t, 'ALL SQUARES TOGETHER', Y, E.tot0 - .1, 99);
  const a = show(t, E.formula, .5); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: '2⁶⁴ − 1', color: Y }], 540, 560, 120, MONO); ctx.restore(); }
  const s = group(TOTAL), shown = Math.floor(s.length * ease.out(prog(t, E.number, E.number + 1.4)));
  if (t >= E.number) { text(s.slice(0, shown), 540, 760, { size: 48, color: G, font: MONO, glow: G, glowBlur: 12 }); }
  if (t >= E.number + 1.4) withPop(t, E.number + 1.4, 540, 880, () => text('18.4 quintillion grains', 0, 0, { size: 52, color: '#fff' }), .5);
}
function sceneD(t) {
  header(t, 'HOW MUCH IS THAT?', Y, E.mass - .1, 99);
  const a = show(t, E.mass, .5); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text(`at ${MG_PER_GRAIN} mg per grain`, 540, 470, { size: 42, color: '#fff', alpha: .8 }); textRuns([{ s: '≈ ' + group(TONNES / 1000000000n) + ' billion tonnes', color: B }], 540, 580, 58, MONO); ctx.restore(); }
  const b = show(t, E.mass + .8, .5); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; text('world rice harvest:', 540, 700, { size: 40, color: '#fff', alpha: .85 }); text('about ' + group(HARVEST_T / 1000000n) + ' million tonnes a year', 540, 756, { size: 40, color: '#fff', alpha: .85 }); ctx.restore(); }
  if (t >= E.years) { withPop(t, E.years, 540, 940, () => textRuns([{ s: '≈ ', color: '#fff' }, { s: String(YEARS), color: R }, { s: ' years', color: '#fff' }], 0, 0, 100, MONO), .6); }
}
function sceneE(t) {
  const a = show(t, E.dbl, .7); ctx.save(); ctx.globalAlpha *= a;
  text('DOUBLING', 540, 560, { size: 110, color: Y, glow: Y, glowBlur: 24 });
  textRuns([{ s: '1', color: B }, { s: ' → ', color: '#fff' }, { s: '2', color: G }, { s: ' → ', color: '#fff' }, { s: '4', color: Y }, { s: ' → ', color: '#fff' }, { s: '8', color: R }, { s: ' → …', color: '#fff' }], 540, 760, 70, MONO);
  ctx.restore();
  followPill(t, E.follow, 540, 980);
}

function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #19', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [sceneA, -1, C.r2.start + .5], [sceneB, C.r2.start, C.r4.start + .5], [sceneC, C.r4.start, C.r5.start + .5],
    [sceneD, C.r5.start, C.r6.start + .5], [sceneE, C.r6.start, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
