// Episode 26 - "Pascal's triangle hides the Fibonacci numbers" (Math Bites #14). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the triangle by addition, the slanted-line sums C(n-k, k), and the check against Fibonacci.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'p1', text: "Pascal's triangle. Every number is the sum of the two above it." },
  { cue: 'p2', text: 'Now add the numbers along the slanted lines.' },
  { cue: 'p3', text: 'One. One. Two. Three. Five. Eight. Thirteen. The Fibonacci numbers.' },
  { cue: 'p4', text: 'Each slanted line adds up to the two lines before it. That is exactly the Fibonacci rule.' },
  { cue: 'p5', text: 'Two famous patterns, hiding in one triangle. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const NR = 10;
const TRI = []; for (let r = 0; r < NR; r++) { const row = [1]; for (let k = 1; k <= r; k++) row.push((TRI[r - 1][k - 1] || 0) + (TRI[r - 1][k] || 0)); TRI.push(row); }
// slanted ("shallow") diagonal d = cells (row d-k, column k), k = 0 .. floor(d/2)
const DIAG = Array.from({ length: NR }, (_, d) => { const cells = []; for (let k = 0; k <= Math.floor(d / 2); k++) cells.push([d - k, k]); return { d, cells, sum: cells.reduce((a, [r, k]) => a + TRI[r][k], 0) }; });
const FIB = [1, 1]; while (FIB.length < NR) FIB.push(FIB[FIB.length - 1] + FIB[FIB.length - 2]);
console.assert(DIAG.every((g, i) => g.sum === FIB[i]) && DIAG.every((g, i) => i < 2 || g.sum === DIAG[i - 1].sum + DIAG[i - 2].sum) && TRI[4][2] === 6 && TRI[3][1] + TRI[3][2] === 6);
const COLS = [B, G, Y, R];

// ------------------------------------------------------------------ layout
const Y0 = 400, DY = 66, DX = 88;
const cellXY = (r, k) => [540 + (k - r / 2) * DX, Y0 + r * DY];
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
const diagTime = d => d < 7 ? E.diag0 + d * E.diag_dt : E.diag7 + (d - 7) * .35;

function header(t) {
  const items = [['PASCAL\'S TRIANGLE', -1, E.slant - .1], ['SLANTED SUMS', E.slant - .1, E.r13 - .1]];
  for (const [s, a, b] of items) { const al = win(t, a, b, .35, .35); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 320, { size: 66, color: Y, glow: Y, glowBlur: 16 }); ctx.restore(); } }
  const al2 = win(t, E.r13 - .1, E.both - .1, .35, .35);
  if (al2 > 0) {
    ctx.save(); ctx.globalAlpha *= al2;
    if (t < E.rule) { const k = t < E.r21 ? 0 : t < E.r34 ? 1 : 2, i = [6, 7, 8][k]; textRuns([{ s: DIAG[i - 2].sum + ' + ' + DIAG[i - 1].sum + ' = ', color: '#fff' }, { s: String(DIAG[i].sum), color: COLS[i % 4] }], 540, 320, 72, MONO); }
    else textRuns([{ s: 'F(n) = F(n-1) + F(n-2)', color: G }], 540, 320, 56, MONO);
    ctx.restore();
  }
  const al3 = show(t, E.both, .5); if (al3 > 0) { ctx.save(); ctx.globalAlpha *= al3; textRuns([{ s: 'PASCAL', color: B }, { s: '  +  ', color: '#fff' }, { s: 'FIBONACCI', color: G }], 540, 320, 60); ctx.restore(); }
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #14', 540, 146, { size: 30, color: Y, alpha: .75 });
  header(t);
  // the triangle
  const ex = show(t, E.ex, .5);
  for (let r = 0; r < NR; r++) {
    const a = ease.outBack(prog(t, E.rows0 + r * E.row_dt, E.rows0 + r * E.row_dt + .4)); if (a <= 0) continue;
    for (let k = 0; k <= r; k++) {
      const [x, y] = cellXY(r, k); let col = '#fff', glow = null, al = clamp(a * 1.4);
      const parent = ex > 0 && ((r === 3 && (k === 1 || k === 2))), child = ex > 0 && r === 4 && k === 2;
      if (parent) { col = Y; glow = Y; } if (child) { col = G; glow = G; }
      ctx.save(); ctx.translate(x, y); ctx.scale(.7 + .3 * a, .7 + .3 * a); ctx.globalAlpha *= al * (t > E.slant && !(DIAG.some((g, d) => t >= diagTime(d) && g.cells.some(([cr, ck]) => cr === r && ck === k))) ? .55 : 1);
      text(String(TRI[r][k]), 0, 0, { size: 40, color: col, font: MONO, glow, glowBlur: 14 }); ctx.restore();
    }
  }
  if (ex > 0 && t < E.slant) {                                               // 3 + 3 = 6
    const [x1, y1] = cellXY(3, 1), [x2, y2] = cellXY(3, 2), [x3, y3] = cellXY(4, 2);
    ctx.save(); ctx.globalAlpha *= ex; line(x1, y1 + 24, x3 - 8, y3 - 26, Y, 4, 8); line(x2, y2 + 24, x3 + 8, y3 - 26, Y, 4, 8); ctx.restore();
    ring(x3, y3, E.ex + .2, t, G, 70, .8, 5);
  }
  // slanted lines + sums
  for (const g of DIAG) {
    const t0 = diagTime(g.d), a = show(t, t0, .4); if (a <= 0) continue;
    const col = COLS[g.d % 4], first = cellXY(g.cells[0][0], g.cells[0][1]), last = cellXY(g.cells[g.cells.length - 1][0], g.cells[g.cells.length - 1][1]);
    ctx.save(); ctx.globalAlpha *= a;
    const dx = last[0] - first[0], dy = last[1] - first[1], n = Math.hypot(dx, dy) || 1;
    if (g.cells.length > 1) { ctx.save(); ctx.globalAlpha *= .55; line(first[0] - dx / n * 26, first[1] - dy / n * 26, last[0] + dx / n * 26, last[1] + dy / n * 26, col, 4, 10); ctx.restore(); }
    for (const [r, k] of g.cells) { const [x, y] = cellXY(r, k); text(String(TRI[r][k]), x, y, { size: 40, color: col, font: MONO, stroke: '#000', strokeW: 9 }); }
    const [lx, ly] = cellXY(g.d, 0); withPop(t, t0 + .1, lx - 78, ly, () => text(String(g.sum), 0, 0, { size: 46, color: col, font: MONO, glow: col, glowBlur: 14, align: 'right' }), .4);
    ctx.restore();
    if (g.d === 6) ring(lx - 78, ly, t0 + .1, t, col, 70, .7, 5);
  }
  if (t >= E.both) {                                                         // both patterns glow together
    const k = .5 + .5 * Math.sin((t - E.both) * 3);
    for (const g of DIAG) { const [lx, ly] = cellXY(g.d, 0); ctx.save(); ctx.globalAlpha = .25 * k; dot(lx - 130 + 0, ly, 0, G, 0); ctx.restore(); }
  }
  followPill(t, E.follow, 540, 1075);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
