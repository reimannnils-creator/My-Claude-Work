// Episode 27 - "1 + 1/2 + 1/4 + ... = 2" (Math Bites #15). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the pieces are cut from a unit square (half of what is left, alternating direction),
// their areas 2^-k, the partial sums 1 - 2^-n, and the staircase of partial sums 1 + ... + 2^-n = 2 - 2^-n.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 's1', text: 'What is one half, plus one quarter, plus one eighth, going on forever?' },
  { cue: 's2', text: 'Take a square. Fill half of it. Then half of what is left. Then half again.' },
  { cue: 's3', text: 'The pieces never overlap, and they never leave the square.' },
  { cue: 's4', text: 'So the whole sum is exactly one.' },
  { cue: 's5', text: 'Start with an extra one, and one plus one half plus one quarter, and so on, is exactly two.' },
  { cue: 's6', text: 'Infinitely many steps. A finite answer. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const NP = 10;
const PIECES = (() => {                                       // piece k = half of the region that is left; alternate left/top
  let R = { x: 0, y: 0, w: 1, h: 1 }; const out = [];
  for (let k = 0; k < NP; k++) {
    let p, rest;
    if (k % 2 === 0) { p = { x: R.x, y: R.y, w: R.w / 2, h: R.h }; rest = { x: R.x + R.w / 2, y: R.y, w: R.w / 2, h: R.h }; }
    else { p = { x: R.x, y: R.y, w: R.w, h: R.h / 2 }; rest = { x: R.x, y: R.y + R.h / 2, w: R.w, h: R.h / 2 }; }
    out.push({ ...p, area: p.w * p.h }); R = rest;
  }
  return out;
})();
const PART = PIECES.map((_, i) => PIECES.slice(0, i + 1).reduce((a, p) => a + p.area, 0));
console.assert(PIECES.every((p, i) => Math.abs(p.area - Math.pow(2, -(i + 1))) < 1e-12) && PART.every((s, i) => Math.abs(s - (1 - Math.pow(2, -(i + 1)))) < 1e-12));
const COLS = [B, G, Y, R];
const pieceTime = k => k === 0 ? E.pc1 : k === 1 ? E.pc2 : k === 2 ? E.pc3 : E.more0 + (k - 3) * E.more_dt;

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 320, { size: 66, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }
function frac(n, d, cx, cy, size, col = '#fff') {
  const w = Math.max(measure(String(n), size, 'bold', MONO), measure(String(d), size, 'bold', MONO)) + 14;
  text(String(n), cx, cy - size * .56, { size, color: col, font: MONO }); text(String(d), cx, cy + size * .56, { size, color: col, font: MONO });
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx - w / 2, cy); ctx.lineTo(cx + w / 2, cy); ctx.stroke(); ctx.restore();
}
function squareAt(t, cx, cy, side, tShow, dim) {                 // the unit square with the pieces cut so far
  ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.shadowColor = '#fff'; ctx.shadowBlur = 8; ctx.globalAlpha *= show(t, tShow, .5);
  ctx.strokeRect(cx - side / 2, cy - side / 2, side, side); ctx.restore();
  let n = 0;
  PIECES.forEach((p, k) => {
    const a = show(t, pieceTime(k), .4); if (a <= 0) return; n = k + 1;
    const x = cx - side / 2 + p.x * side, y = cy - side / 2 + p.y * side, w = p.w * side, h = p.h * side, col = COLS[k % 4];
    ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = col; ctx.globalAlpha *= .85 * (dim ?? 1); ctx.fillRect(x, y, w, h); ctx.globalAlpha /= .85 * (dim ?? 1);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h); ctx.restore();
    if (k < 3 && side > 450) { const lab = ['1/2', '1/4', '1/8'][k]; ctx.save(); ctx.globalAlpha *= a; text(lab, x + w / 2, y + h / 2, { size: k === 0 ? 90 : 66, color: '#000', font: MONO }); ctx.restore(); }
  });
  return n;
}

// ------------------------------------------------------------------ scene A: the question
function sceneA(t) {
  header(t, 'AN ENDLESS SUM', Y, -1, 99);
  const cy = 640, size = 92;
  const a1 = show(t, E.f1, .45), a2 = show(t, E.f2, .45), a3 = show(t, E.f3, .45);
  if (a1 > 0) { ctx.save(); ctx.globalAlpha *= a1; frac(1, 2, 250, cy, size, B); ctx.restore(); }
  if (a2 > 0) { ctx.save(); ctx.globalAlpha *= a2; text('+', 370, cy, { size, color: '#fff', font: MONO }); frac(1, 4, 490, cy, size, G); ctx.restore(); }
  if (a3 > 0) { ctx.save(); ctx.globalAlpha *= a3; text('+', 610, cy, { size, color: '#fff', font: MONO }); frac(1, 8, 730, cy, size, Y); text('+ …', 880, cy, { size, color: '#fff', font: MONO }); ctx.restore(); }
  if (t >= E.q) withPop(t, E.q, 540, 900, () => textRuns([{ s: '= ', color: '#fff' }, { s: '?', color: Y }], 0, 0, 170, MONO), .6);
}

// ------------------------------------------------------------------ scene B: the square fills up
function sceneB(t) {
  header(t, 'HALF OF WHAT IS LEFT', Y, E.sq - .1, E.one - .2);
  const cx = 540, cy = 740, side = 600, n = squareAt(t, cx, cy, side, E.sq);
  if (n > 0) {
    const k = Math.min(n, NP);
    text(n <= 3 ? ['1/2', '1/2 + 1/4', '1/2 + 1/4 + 1/8'][n - 1] + ' = ' + PART[n - 1].toFixed(n < 3 ? 2 : 3) : `${n} pieces = ${PART[k - 1].toFixed(5)}`, 540, 1090, { size: 48, color: '#fff', font: MONO });
  }
  if (t >= E.one) withPop(t, E.one, 540, 320, () => textRuns([{ s: '1/2 + 1/4 + 1/8 + … = ', color: '#fff' }, { s: '1', color: G }], 0, 0, 56, MONO), .6);
  if (t >= E.one) ring(540, 740, E.one + .1, t, G, 380, 1, 7);
}

// ------------------------------------------------------------------ scene C: plus the extra one
function sceneC(t) {
  header(t, 'ONE MORE ONE', Y, E.extra - .1, 99);
  const s = 380, y = 640, x1 = 290, x2 = 790, a = show(t, E.extra, .5);
  // the extra square (left): just "1"
  ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#fff'; ctx.globalAlpha *= .22; ctx.fillRect(x1 - s / 2, y - s / 2, s, s); ctx.globalAlpha /= .22; ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.strokeRect(x1 - s / 2, y - s / 2, s, s);
  text('1', x1, y, { size: 150, color: '#fff', font: MONO }); ctx.restore();
  // the filled square (right), all pieces
  ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.globalAlpha *= a; ctx.strokeRect(x2 - s / 2, y - s / 2, s, s); ctx.restore();
  ctx.save(); ctx.globalAlpha *= show(t, E.terms, .6);
  PIECES.forEach((p, k) => { ctx.fillStyle = COLS[k % 4]; ctx.globalAlpha = .85 * show(t, E.terms, .6); ctx.fillRect(x2 - s / 2 + p.x * s, y - s / 2 + p.y * s, p.w * s, p.h * s); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(x2 - s / 2 + p.x * s, y - s / 2 + p.y * s, p.w * s, p.h * s); });
  ctx.restore();
  const b = show(t, E.terms, .5); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; text('+', 540, y, { size: 110, color: '#fff', font: MONO }); ctx.restore(); }
  const ta = show(t, E.terms + .2, .6); if (ta > 0) { ctx.save(); ctx.globalAlpha *= ta; textRuns([{ s: '1', color: '#fff' }, { s: ' + 1/2 + 1/4 + … ', color: B }], 540, 960, 60, MONO); ctx.restore(); }
  if (t >= E.two) { withPop(t, E.two, 540, 1060, () => textRuns([{ s: '= ', color: '#fff' }, { s: '2', color: G }], 0, 0, 120, MONO), .6); ring(540, 1060, E.two + .1, t, G, 200, 1, 7); }
}

// ------------------------------------------------------------------ scene D: the staircase of partial sums
function sceneD(t) {
  header(t, 'EVERY STEP GETS CLOSER', Y, E.bars0 - .1, 99);
  const x0 = 140, bw = 70, gap = 12, yb = 1010, hmax = 520, ys = v => yb - (v - 1) * hmax;   // value 1..2
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0 - 20, yb); ctx.lineTo(x0 + 10 * (bw + gap), yb); ctx.stroke(); ctx.restore();
  const fa = show(t, E.finite, .5);
  for (let n = 1; n <= NP; n++) {
    const a = ease.out(prog(t, E.bars0 + (n - 1) * E.bar_dt, E.bars0 + (n - 1) * E.bar_dt + .25)); if (a <= 0) continue;
    const S = 2 - Math.pow(2, -n), x = x0 + (n - 1) * (bw + gap), h = (S - 1) * hmax * a;
    ctx.save(); ctx.fillStyle = COLS[n % 4]; ctx.globalAlpha = .9; ctx.fillRect(x, yb - h, bw, h); ctx.restore();
    if (n <= 3) text(S.toFixed(n === 1 ? 1 : n === 2 ? 2 : 3), x + bw / 2, yb - h - 30, { size: 30, color: '#fff', font: MONO, alpha: a });
  }
  if (fa > 0) { ctx.save(); ctx.globalAlpha *= fa; line(x0 - 20, ys(2), x0 + 10 * (bw + gap) + 10, ys(2), G, 5, 14, [16, 12]); text('2', x0 - 50, ys(2), { size: 56, color: G, font: MONO, glow: G, glowBlur: 14 }); ctx.restore(); }
  if (t >= E.finite + .3 && t < E.follow) { ctx.save(); ctx.globalAlpha *= 1 - prog(t, E.follow - .25, E.follow); withPop(t, E.finite + .3, 540, 1100, () => textRuns([{ s: 'sum = ', color: '#fff' }, { s: '2', color: G }], 0, 0, 80, MONO), .6); ctx.restore(); }
  followPill(t, E.follow, 540, 1100);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #15', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [sceneA, -1, C.s2.start + .5], [sceneB, C.s2.start, C.s5.start + .5], [sceneC, C.s5.start, C.s6.start + .5], [sceneD, C.s6.start, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
