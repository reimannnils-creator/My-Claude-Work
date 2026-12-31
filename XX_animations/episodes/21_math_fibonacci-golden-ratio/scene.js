// Episode 21 - "Fibonacci and the golden ratio" (Math Bites #11). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the sequence, the square tiling and its spiral (placement + arcs derived from the numbers),
// the neighbour ratios, phi = (1 + sqrt 5) / 2, and a sunflower made of seeds turned by the golden angle.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'f1', text: 'One plus one is two. One plus two is three. Keep adding the last two numbers.' },
  { cue: 'f2', text: 'Draw a square for every number, and they lock together into a spiral.' },
  { cue: 'f3', text: 'Now divide each number by the one before it. The answers swing back and forth, then settle on one point six one eight. The golden ratio.' },
  { cue: 'f4', text: 'A sunflower packs its seeds in spirals. Twenty-one one way, thirty-four the other. Both are Fibonacci numbers.' },
  { cue: 'f5', text: 'One simple rule, growing everywhere. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const FIB = [1, 1]; while (FIB.length < 16) FIB.push(FIB[FIB.length - 1] + FIB[FIB.length - 2]);
const PHI = (1 + Math.sqrt(5)) / 2, GOLDEN_ANGLE = 360 * (1 - 1 / PHI);
console.assert(FIB[10] === 89 && Math.abs(PHI - 1.6180339887) < 1e-9 && Math.abs(GOLDEN_ANGLE - 137.5077640) < 1e-6);
const COLS = [B, G, Y, R];

// square tiling: squares 1,1,2,3,5,8,13,21 placed up / left / down / right around the growing rectangle
function tiling(n) {
  const sq = [{ x: 0, y: 0, s: 1 }, { x: 1, y: 0, s: 1 }]; let bb = { x0: 0, y0: 0, x1: 2, y1: 1 };
  const dirs = ['up', 'left', 'down', 'right'];
  for (let k = 2; k < n; k++) {
    const s = FIB[k], d = dirs[(k - 2) % 4]; let q;
    if (d === 'up') q = { x: bb.x0, y: bb.y0 - s, s };
    else if (d === 'left') q = { x: bb.x0 - s, y: bb.y0, s };
    else if (d === 'down') q = { x: bb.x0, y: bb.y1, s };
    else q = { x: bb.x1, y: bb.y0, s };
    sq.push(q); bb = { x0: Math.min(bb.x0, q.x), y0: Math.min(bb.y0, q.y), x1: Math.max(bb.x1, q.x + s), y1: Math.max(bb.y1, q.y + s) };
  }
  return { sq, bb };
}
// smooth spiral through the squares: each quarter circle starts where the last one ended, with its centre on the line through the
// previous centre and end point (same turning direction).  The first centre / turning direction are found by trial.
function spiral(sq) {
  const corners = q => [[q.x, q.y], [q.x + q.s, q.y], [q.x + q.s, q.y + q.s], [q.x, q.y + q.s]];
  const onCorner = (p, q) => corners(q).some(c => Math.abs(c[0] - p[0]) < 1e-9 && Math.abs(c[1] - p[1]) < 1e-9);
  for (const sg of [1, -1]) for (const c0 of corners(sq[0])) for (const dir0 of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const arcs = []; let C0 = c0, st = [C0[0] + dir0[0] * sq[0].s, C0[1] + dir0[1] * sq[0].s], ok = onCorner(st, sq[0]);
    if (!ok) continue;
    for (let k = 0; k < sq.length && ok; k++) {
      const s = sq[k].s;
      if (k > 0) { const pc = arcs[k - 1].c, pe = arcs[k - 1].e, pr = arcs[k - 1].r, u = [(pe[0] - pc[0]) / pr, (pe[1] - pc[1]) / pr]; C0 = [pe[0] - u[0] * s, pe[1] - u[1] * s]; st = pe; if (!onCorner(C0, sq[k])) { ok = false; break; } }
      const v = [(st[0] - C0[0]) / s, (st[1] - C0[1]) / s], rv = [-sg * v[1], sg * v[0]];
      arcs.push({ c: C0, r: s, a0: Math.atan2(v[1], v[0]), sg, e: [C0[0] + rv[0] * s, C0[1] + rv[1] * s] });
      if (!onCorner(arcs[k].e, sq[k])) ok = false;
    }
    if (ok) return arcs;
  }
  throw new Error('no spiral');
}
const TIL = tiling(8), ARCS = spiral(TIL.sq);

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .5) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 320, { size: 70, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }

// ------------------------------------------------------------------ scene A: 1 1 2 3 5 8 13 ...
function boxPos(i) { return i < 6 ? [540 + (i - 2.5) * 150, 560] : [540 + (i - 8) * 150, 740]; }
function sceneA(t) {
  header(t, 'FIBONACCI', Y, -1, 99);
  let last = -1;
  for (let i = 0; i < 11; i++) {
    const t0 = E.boxes[i]; if (t < t0) continue; last = i;
    const [x, y] = boxPos(i), col = i < 2 ? Y : COLS[i % 4];
    const hot = i >= 2 && t < t0 + .5;
    withPop(t, t0, x, y, () => {
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = hot ? 28 : 12;
      roundRect(-62, -62, 124, 124, 22); ctx.fill(); ctx.stroke(); ctx.restore();
      text(String(FIB[i]), 0, 4, { size: FIB[i] > 99 ? 46 : 62, color: '#fff', font: MONO, glow: col, glowBlur: 12 });
    }, .45);
    if (i >= 2 && hot) for (const j of [i - 2, i - 1]) { const [px, py] = boxPos(j); ring(px, py, t0, t, Y, 90, .5, 5); }
  }
  if (last >= 2) { const a = FIB[last - 2], b = FIB[last - 1], c = FIB[last]; textRuns([{ s: a + ' + ' + b + ' = ', color: '#fff' }, { s: String(c), color: COLS[last % 4] }], 540, 930, 84, MONO); }
}

// ------------------------------------------------------------------ scene B: squares -> spiral
const SU = 22, SCX = 540 - (TIL.bb.x0 + TIL.bb.x1) / 2 * SU, SCY = 700 - (TIL.bb.y0 + TIL.bb.y1) / 2 * SU;
function drawSquares(t, u, cx, cy, labels, tstart, dt, always) {
  TIL.sq.forEach((q, k) => {
    const t0 = tstart + k * dt, a = always ? 1 : show(t, t0, .35); if (a <= 0) return;
    const col = COLS[k % 4]; ctx.save(); ctx.globalAlpha *= a;
    ctx.fillStyle = col; ctx.globalAlpha *= .16; ctx.fillRect(cx + q.x * u, cy + q.y * u, q.s * u, q.s * u); ctx.globalAlpha /= .16;
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, u / 6); ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.strokeRect(cx + q.x * u, cy + q.y * u, q.s * u, q.s * u);
    if (labels && q.s >= 2) text(String(q.s), cx + (q.x + q.s / 2) * u, cy + (q.y + q.s / 2) * u, { size: Math.min(88, q.s * u * .5), color: '#fff', font: MONO, glow: col, glowBlur: 10 });
    ctx.restore();
  });
}
function drawSpiral(u, cx, cy, frac, lw, col = Y) {
  const pts = []; const total = ARCS.length * 30, n = Math.floor(total * frac);
  for (let k = 0; k < ARCS.length; k++) for (let j = 0; j <= 30; j++) {
    if (k * 30 + j > n) break; const a = ARCS[k], th = a.a0 + a.sg * j / 30 * Math.PI / 2;
    pts.push([cx + (a.c[0] + Math.cos(th) * a.r) * u, cy + (a.c[1] + Math.sin(th) * a.r) * u]);
  }
  polyline(pts, col, lw, 16);
}
function sceneB(t) {
  header(t, 'SQUARES TO SPIRAL', Y, C.f2.start, 99);
  drawSquares(t, SU, SCX, SCY, true, E.squares0, E.square_dt, false);
  const fr = prog(t, E.spiral0, E.spiral1); if (fr > 0) drawSpiral(SU, SCX, SCY, fr, 9);
  const nsq = Math.min(8, Math.floor((t - E.squares0) / E.square_dt) + 1);
  if (nsq > 0) text(FIB.slice(0, nsq).join('  '), 540, 1020, { size: 44, color: '#fff', font: MONO, alpha: .85 });
}

// ------------------------------------------------------------------ scene C: ratios of neighbours
const PC = { x0: 170, x1: 940, y0: 1000, y1: 520, n: 12 };
const rx = n => PC.x0 + (n - 1) / (PC.n - 1) * (PC.x1 - PC.x0), ry = r => PC.y0 - (r - 1) * (PC.y0 - PC.y1);
const ratio = n => FIB[n] / FIB[n - 1];            // n = 1..12  ->  F(n+1)/F(n) with FIB 0-indexed (FIB[0]=F1)
function sceneC(t) {
  header(t, 'RATIO OF NEIGHBOURS', Y, C.f3.start, 99);
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(PC.x0, PC.y1 - 20); ctx.lineTo(PC.x0, PC.y0); ctx.lineTo(PC.x1 + 10, PC.y0); ctx.stroke(); ctx.restore();
  for (const r of [1, 1.5, 2]) { text(r.toFixed(1), PC.x0 - 14, ry(r), { size: 32, color: '#fff', alpha: .8, align: 'right', font: MONO }); if (r > 1) line(PC.x0, ry(r), PC.x1, ry(r), '#ffffff', 2, 0, [10, 12]); }
  for (let n = 1; n <= PC.n; n += 1) text(String(n), rx(n), PC.y0 + 38, { size: 28, color: '#fff', alpha: .7, font: MONO });
  const pts = []; let lastN = 0;
  for (let n = 1; n <= PC.n; n++) if (t >= E.ratios[n - 1]) { pts.push([rx(n), ry(ratio(n))]); lastN = n; }
  // phi line
  const pa = show(t, E.phi_line, .7); if (pa > 0) { ctx.save(); ctx.globalAlpha *= pa; line(PC.x0, ry(PHI), PC.x1, ry(PHI), G, 4, 10, [14, 10]); ctx.restore(); }
  polyline(pts, B, 6, 12);
  pts.forEach(([x, y], i) => withPop(t, E.ratios[i], x, y, () => dot(0, 0, 14, i === lastN - 1 ? '#fff' : B, 14), .35));
  if (lastN) {
    const n = lastN, ln = `${FIB[n]} / ${FIB[n - 1]} = ${ratio(n).toFixed(n < 5 ? 3 : 5)}`;
    text(ln, 540, 1080, { size: 50, color: '#fff', font: MONO, glow: B, glowBlur: 10 });
  }
  if (t >= E.phi) withPop(t, E.phi, 540, 412, () => textRuns([{ s: 'φ = ', color: '#fff' }, { s: PHI.toFixed(7), color: G }], 0, 0, 56, MONO), .6);
  if (t >= E.phi + .2) { const a = show(t, E.phi + .2, .6); text('THE GOLDEN RATIO', 540, 472, { size: 36, color: G, alpha: a, glow: G, glowBlur: 12 }); }
}

// ------------------------------------------------------------------ scene D: sunflower
const N_SEED = 520, SF = { x: 540, y: 700, R: 330 };
const SEED = []; for (let i = 0; i < N_SEED; i++) { const r = SF.R * Math.sqrt((i + .5) / N_SEED), a = rad(i * GOLDEN_ANGLE); SEED.push([SF.x + Math.cos(a) * r, SF.y + Math.sin(a) * r]); }
function sceneD(t) {
  header(t, 'A SUNFLOWER', Y, C.f4.start, 99);
  const grow = ease.inOut(prog(t, E.seeds0, E.seeds1)), nShow = Math.floor(N_SEED * grow);
  const m = t >= E.arms34 ? 34 : t >= E.arms21 ? 21 : 0, hl = m ? ease.out(prog(t, m === 34 ? E.arms34 : E.arms21, (m === 34 ? E.arms34 : E.arms21) + .5)) : 0;
  for (let i = 0; i < nShow; i++) {
    const [x, y] = SEED[i], rr = 5.8 + 3.8 * Math.sqrt((i + .5) / N_SEED);
    let col = '#fff', al = .85;
    if (m) { col = COLS[(i % m) % 4]; al = lerp(.85, .95, hl); if (hl < 1) col = hl > .5 ? col : '#fff'; }
    ctx.globalAlpha = al; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (t < E.arms21) text(`each new seed turns ${GOLDEN_ANGLE.toFixed(1)}°`, 540, 1085, { size: 46, color: '#fff', alpha: show(t, E.seeds0 + .5, .6) * .9 });
  else if (t < E.both) { const k = m === 34 ? 34 : 21; withPop(t, m === 34 ? E.arms34 : E.arms21, 540, 1085, () => textRuns([{ s: k + ' ', color: Y }, { s: 'spirals one way'.replace('one way', m === 34 ? 'the other way' : 'one way'), color: '#fff' }], 0, 0, 52), .4); }
  if (t >= E.both) { const a = show(t, E.both, .6); ctx.save(); ctx.globalAlpha *= a;
    const seq = FIB.slice(4, 11); let x = 540 - 3 * 125; seq.forEach((v, i) => { const hot = v === 21 || v === 34; text(String(v), x + i * 125, 1085, { size: hot ? 60 : 44, color: hot ? Y : '#fff', alpha: hot ? 1 : .6, font: MONO, glow: hot ? Y : null, glowBlur: 14 }); });
    ctx.restore(); }
}

// ------------------------------------------------------------------ scene E: the rule
function sceneE(t) {
  const a = show(t, E.rule, .8);
  ctx.save(); ctx.globalAlpha *= a;
  textRuns([{ s: 'F(n) = ', color: '#fff' }, { s: 'F(n-1)', color: B }, { s: ' + ', color: '#fff' }, { s: 'F(n-2)', color: G }], 540, 460, 60, MONO);
  ctx.restore();
  const eu = 15, ex = 540 - (TIL.bb.x0 + TIL.bb.x1) / 2 * eu, ey = 760 - (TIL.bb.y0 + TIL.bb.y1) / 2 * eu;
  ctx.save(); ctx.globalAlpha *= a; drawSquares(t, eu, ex, ey, false, 0, 0, true); drawSpiral(eu, ex, ey, 1, 7); ctx.restore();
  followPill(t, E.follow, 540, 1040);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #11', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [sceneA, -1, C.f2.start + .5], [sceneB, C.f2.start, C.f3.start + .5], [sceneC, C.f3.start, C.f4.start + .5],
    [sceneD, C.f4.start, C.f5.start + .5], [sceneE, C.f5.start, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
