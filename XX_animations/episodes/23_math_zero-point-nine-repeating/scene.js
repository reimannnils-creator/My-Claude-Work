// Episode 23 - "Is 0.999... equal to 1?" (Math Bites #13). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the digits of 1/3 by long division and of 3 x 1/3 digit by digit, the subtraction 10x - x digit by digit,
// and the gap 1 - 0.99...9 (n nines) = 1/10^n with exact integer arithmetic.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'n1', text: 'Is zero point nine nine nine, going on forever, equal to one?' },
  { cue: 'n2', text: 'Proof one. One third is zero point three three three. Multiply by three. Three thirds is zero point nine nine nine. And three thirds is just one.' },
  { cue: 'n3', text: 'Proof two. Call it x. Ten x is nine point nine nine nine. Subtract x, and the endless nines cancel. Nine x equals nine, so x is one.' },
  { cue: 'n4', text: 'Proof three. If they were different, there would be a gap between them. But the gap shrinks to zero. No gap means the same number.' },
  { cue: 'n5', text: 'Two ways to write one. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const ND = 8;                                                       // digits shown
const THIRD = (() => { const d = []; let r = 1; for (let i = 0; i < ND; i++) { r *= 10; d.push(Math.floor(r / 3)); r %= 3; } return d; })();   // 1/3 = 0.333...
const TIMES3 = THIRD.map(d => 3 * d);                               // every place: 3 x 3 = 9, no carries
const TENX = Array(ND).fill(9), X = Array(ND).fill(9), DIFF = TENX.map((d, i) => d - X[i]);   // 10x - x, place by place
const GAPS = [1, 2, 3, 4, 5].map(n => { const ones = 10n ** BigInt(n), nines = ones - 1n; return { n, nines: String(nines).padStart(n, '0'), gapNum: ones - nines, gapDen: ones }; });
console.assert(THIRD.every(d => d === 3) && TIMES3.every(d => d === 9) && DIFF.every(d => d === 0) && GAPS.every(g => g.gapNum === 1n));

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .5) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 320, { size: 70, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }
function frac(n, d, cx, cy, size, col = '#fff') {
  const w = Math.max(measure(String(n), size, 'bold', MONO), measure(String(d), size, 'bold', MONO)) + 14;
  text(String(n), cx, cy - size * .56, { size, color: col, font: MONO }); text(String(d), cx, cy + size * .56, { size, color: col, font: MONO });
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx - w / 2, cy); ctx.lineTo(cx + w / 2, cy); ctx.stroke(); ctx.restore();
}
// monospace row, char by char: parts = [{s, col, a}] (a = alpha per part)
function monoRow(parts, x, y, size) {
  const cw = size * .602; let cx = x;
  for (const p of parts) for (const ch of p.s) { if (ch !== ' ') text(ch, cx + cw / 2, y, { size, color: p.col || '#fff', font: MONO, alpha: p.a ?? 1, glow: p.glow || null, glowBlur: 12 }); cx += cw; }
}

// ------------------------------------------------------------------ scene A: the question
function sceneA(t) {
  header(t, 'IS IT TRUE?', Y, -1, 99);
  const d = clamp(Math.floor((t - E.digits0) / E.digit_dt) + 1, 0, 9);
  if (t >= E.digits0) {
    const k = ease.outBack(prog(t, E.digits0 + (d - 1) * E.digit_dt, E.digits0 + (d - 1) * E.digit_dt + .25));
    ctx.save(); ctx.translate(540, 620); ctx.scale(.96 + .04 * k, .96 + .04 * k);
    const s = '0.' + '9'.repeat(d) + (d >= 9 ? '…' : ''), size = 112, cw = size * .602, x0 = -((2 + 9 + 1) * cw) / 2;
    monoRow([{ s: '0.', col: '#fff' }, { s: '9'.repeat(d), col: Y, glow: Y }, { s: d >= 9 ? '…' : '', col: Y }], x0, 0, size);
    ctx.restore(); void s;
  }
  if (t >= E.eq) withPop(t, E.eq, 540, 840, () => textRuns([{ s: '= ', color: '#fff' }, { s: '1', color: G }, { s: ' ?', color: Y }], 0, 0, 170, MONO), .6);
}

// ------------------------------------------------------------------ scene B: proof one (1/3)
function digitsRow(digs, y, colFn, x = 410, size = 70) {
  const cw = size * .602; monoRow([{ s: '0.', col: '#fff' }], x, y, size);
  digs.forEach((v, i) => { const c = colFn(i); if (c) monoRow([{ s: String(v), col: c.col, a: c.a, glow: c.col }], x + (2 + i) * cw, y, size); });
  monoRow([{ s: '…', col: '#fff' }], x + (2 + digs.length) * cw, y, size);
}
function sceneB(t) {
  header(t, 'PROOF 1', Y, E.head1, 99);
  const a1 = show(t, E.third, .6);
  if (a1 > 0) { ctx.save(); ctx.globalAlpha *= a1; frac(1, 3, 240, 520, 66, B); text('=', 340, 520, { size: 70, color: '#fff', font: MONO }); digitsRow(THIRD, 520, i => ({ col: B, a: 1 })); ctx.restore(); }
  const ta = show(t, E.times, .5);
  if (ta > 0) { ctx.save(); ctx.globalAlpha *= ta; text('×3', 420, 650, { size: 84, color: R, glow: R, glowBlur: 16, font: MONO }); for (const x of [240, 700]) { line(x, 590, x, 700, R, 5, 8); ctx.save(); ctx.fillStyle = R; ctx.beginPath(); ctx.moveTo(x - 14, 696); ctx.lineTo(x + 14, 696); ctx.lineTo(x, 722); ctx.fill(); ctx.restore(); } ctx.restore(); }
  if (t >= E.nines) {
    const a = show(t, E.nines, .5); ctx.save(); ctx.globalAlpha *= a; frac(3, 3, 240, 830, 66, G); text('=', 340, 830, { size: 70, color: '#fff', font: MONO });
    digitsRow(TIMES3, 830, i => { const tt = E.nines + .1 + i * .1; return t >= tt ? { col: Y, a: 1 } : null; }); ctx.restore();
  }
  if (t >= E.three_thirds) withPop(t, E.three_thirds, 540, 990, () => textRuns([{ s: '3/3 = ', color: '#fff' }, { s: '1', color: G }, { s: '   so   0.999… = 1', color: Y }], 0, 0, 54, MONO), .6);
}

// ------------------------------------------------------------------ scene C: proof two (10x - x)
function sceneC(t) {
  header(t, 'PROOF 2', Y, E.head2, 99);
  const S = 62, cw = S * .602, X0 = 215, Ya = 560, Yb = 470, Yc = 700;
  const cdt = (E.cancel1 - E.cancel0) / ND, cancelled = i => t >= E.cancel0 + i * cdt;
  const tailCol = i => cancelled(i) ? { col: R, a: .35 } : { col: Y, a: 1 };
  const row = (lab, whole, digs, y, a, tail) => {
    ctx.save(); ctx.globalAlpha *= a;
    monoRow([{ s: lab, col: '#fff' }, { s: ' = ', col: '#fff' }, { s: whole + '.', col: '#fff' }], X0, y, S);
    const xd = X0 + (lab.length + 3 + 2) * cw;
    digs.forEach((v, i) => { const c = tail(i); monoRow([{ s: String(v), col: c.col, a: c.a }], xd + i * cw, y, S); });
    monoRow([{ s: '…', col: '#fff' }], xd + ND * cw, y, S); ctx.restore();
  };
  row(' x ', '0', X, Ya, show(t, E.x, .5), tailCol);
  row('10x', '9', TENX, Yb, show(t, E.ten, .5), tailCol);
  const sa = show(t, E.sub, .5);
  if (sa > 0) {
    ctx.save(); ctx.globalAlpha *= sa; text('−', X0 - 60, Ya, { size: 70, color: R, font: MONO, glow: R, glowBlur: 12 });
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(X0 - 20, 610); ctx.lineTo(X0 + (3 + 3 + 2 + ND + 1) * cw, 610); ctx.stroke(); ctx.restore();
  }
  if (t >= E.cancel0 - .05 && t < E.nine_x) {
    ctx.save(); monoRow([{ s: ' 9x = 9.', col: '#fff' }], X0, Yc, S);
    const xd = X0 + (3 + 3 + 2) * cw; DIFF.forEach((v, i) => { if (cancelled(i)) monoRow([{ s: String(v), col: G, glow: G }], xd + i * cw, Yc, S); });
    if (t > E.cancel1 - .05) monoRow([{ s: '…', col: '#fff' }], xd + ND * cw, Yc, S); ctx.restore();
  }
  if (t >= E.nine_x) { const a = show(t, E.nine_x, .5); ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: '9x = ', color: '#fff' }, { s: '9', color: G }], 540, Yc, 76, MONO); ctx.restore(); }
  if (t >= E.x_one) withPop(t, E.x_one, 540, 880, () => textRuns([{ s: 'x = ', color: '#fff' }, { s: '1', color: G }], 0, 0, 120, MONO), .6);
  if (t >= E.x_one) ring(540, 880, E.x_one + .1, t, G, 150, 1, 6);
}

// ------------------------------------------------------------------ scene D: proof three (the gap)
function sceneD(t) {
  header(t, 'PROOF 3', Y, E.head3, 99);
  const x0 = 120, x1 = 960, ny = 560, px = v => x0 + (v - .9) / .1 * (x1 - x0);
  const na = show(t, E.diff - .4, .6);
  if (na > 0) {
    ctx.save(); ctx.globalAlpha *= na; line(x0, ny, x1 + 30, ny, '#ffffff', 5, 0);
    for (const v of [.9, .95, 1]) { line(px(v), ny - 16, px(v), ny + 16, '#fff', 4, 0); text(v === 1 ? '1' : v.toFixed(2), px(v), ny + 52, { size: 34, color: v === 1 ? G : '#fff', font: MONO, alpha: .85 }); }
    dot(px(1), ny, 14, G, 18); text('1', px(1), ny - 56, { size: 50, color: G, font: MONO });
    const A = px(.9975); dot(A, ny, 14, Y, 18); text('0.999…', A - 140, ny - 56, { size: 46, color: Y, font: MONO });
    ctx.restore();
  }
  const ga = show(t, E.gap, .5);
  if (ga > 0) {
    const A = px(.9975), B1 = px(1); ctx.save(); ctx.globalAlpha *= ga; ctx.strokeStyle = R; ctx.lineWidth = 7; ctx.shadowColor = R; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.moveTo(A, ny + 100); ctx.lineTo(A, ny + 120); ctx.lineTo(B1, ny + 120); ctx.lineTo(B1, ny + 100); ctx.stroke(); ctx.shadowBlur = 0;
    text('a gap?', (A + B1) / 2, ny + 168, { size: 48, color: R }); ctx.restore();
  }
  GAPS.forEach((g, i) => {
    const t0 = E.rows0 + i * E.rows_dt, a = show(t, t0, .4); if (a <= 0) return;
    const y = 790 + i * 58, gv = Number(g.gapNum) / Number(g.gapDen), w = gv * 4400;
    ctx.save(); ctx.globalAlpha *= a;
    monoRow([{ s: '0.' + g.nines, col: Y }], 120, y, 38);
    monoRow([{ s: 'gap ' + (gv).toFixed(g.n), col: '#fff' }], 120 + 9 * 38 * .602 + 20, y, 38);
    ctx.fillStyle = R; ctx.shadowColor = R; ctx.shadowBlur = 12; ctx.fillRect(700, y - 14, Math.max(w, .6) * (w < 1 ? 1 : 1) * .5, 28); ctx.restore();
  });
  if (t >= E.nogap) { withPop(t, E.nogap, 540, 1100, () => textRuns([{ s: 'gap = 0', color: G }, { s: '  so  ', color: '#fff' }, { s: '0.999… = 1', color: Y }], 0, 0, 52, MONO), .6); }
}

// ------------------------------------------------------------------ scene E: two ways to write one
function sceneE(t) {
  const a = show(t, E.both, .7);
  ctx.save(); ctx.globalAlpha *= a; text('1', 540, 470, { size: 230, color: G, glow: G, glowBlur: 30, font: MONO }); ctx.restore();
  const b = show(t, E.both + .5, .7); ctx.save(); ctx.globalAlpha *= b; textRuns([{ s: '= ', color: '#fff' }, { s: '1.000…', color: B }], 540, 700, 84, MONO); ctx.restore();
  const c = show(t, E.both + 1.0, .7); ctx.save(); ctx.globalAlpha *= c; textRuns([{ s: '= ', color: '#fff' }, { s: '0.999…', color: Y }], 540, 830, 84, MONO); ctx.restore();
  followPill(t, E.follow, 540, 1000);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #13', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [sceneA, -1, C.n2.start + .5], [sceneB, C.n2.start, C.n3.start + .5], [sceneC, C.n3.start, C.n4.start + .5],
    [sceneD, C.n4.start, C.n5.start + .5], [sceneE, C.n5.start, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
