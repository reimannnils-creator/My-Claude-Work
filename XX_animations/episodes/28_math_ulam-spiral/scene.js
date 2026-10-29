// Episode 28 - "The Ulam spiral" (Math Bites #16). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the square spiral positions, a prime sieve, the prime density of every diagonal (the richest
// ones are highlighted), and Euler's polynomial n^2 + n + 41 (40 primes in a row) on a spiral that starts at 41.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'u1', text: 'In nineteen sixty-three, a mathematician got bored in a meeting, and started doodling.' },
  { cue: 'u2', text: 'He wrote the numbers in a square spiral, and circled every prime.' },
  { cue: 'u3', text: 'Primes should look random. But they line up along diagonals.' },
  { cue: 'u4', text: 'Euler found that n squared plus n plus forty-one gives primes for forty numbers in a row.' },
  { cue: 'u5', text: 'Why some diagonals are so rich in primes is still only partly understood.' },
  { cue: 'u6', text: 'Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const N = 41 * 41;
const POS = (() => {                                                // index i (1-based) -> grid position, 1 in the centre, 2 to its right, 3 above 2, ...
  const pos = [null, [0, 0]]; let x = 0, y = 0, dx = 1, dy = 0, n = 1, step = 1;
  while (n < N) { for (let r = 0; r < 2; r++) { for (let k = 0; k < step; k++) { if (n >= N) break; x += dx; y += dy; n++; pos[n] = [x, y]; } [dx, dy] = [-dy, dx]; } step++; }
  return pos;
})();
const SIEVE = (() => { const s = new Uint8Array(N + 50).fill(1); s[0] = s[1] = 0; for (let i = 2; i * i < s.length; i++) if (s[i]) for (let j = i * i; j < s.length; j += i) s[j] = 0; return s; })();
const isPrime = n => !!SIEVE[n];
// richest diagonals of the spiral that starts at 1 (cells x-y = c or x+y = c, at least 25 long)
const DIAGS = (() => {
  const cnt = {}; for (let i = 1; i <= N; i++) { const [x, y] = POS[i]; for (const [k, c] of [['d', x - y], ['a', x + y]]) { const key = k + c; cnt[key] = cnt[key] || { kind: k, c, len: 0, pr: 0 }; cnt[key].len++; if (isPrime(i)) cnt[key].pr++; } }
  return Object.values(cnt).filter(o => o.len >= 25).sort((a, b) => b.pr / b.len - a.pr / a.len).slice(0, 6);
})();
// Euler's polynomial on the spiral that starts at 41: index of the value n^2+n+41 is n^2+n+1
const EULER = Array.from({ length: 41 }, (_, n) => ({ n, v: n * n + n + 41, idx: n * n + n + 1 }));
console.assert(EULER.slice(0, 40).every(o => isPrime(o.v)) && !isPrime(EULER[40].v) && EULER[40].v === 41 * 41);
console.assert(EULER.slice(0, 40).every(o => POS[o.idx][0] === POS[o.idx][1]));       // all on the main diagonal
const COLS = [B, G, Y, R];

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
const CELL = 20, CX = 540, CY = 700;
const gp = (i) => [CX + POS[i][0] * CELL, CY - POS[i][1] * CELL];
function diagEnds(d) {                                               // end points of a diagonal clipped to the 41 x 41 grid (x right, y up)
  const lo = -20, hi = 20; let xa, xb, f;
  if (d.kind === 'd') { f = x => x - d.c; xa = Math.max(lo, lo + d.c); xb = Math.min(hi, hi + d.c); } else { f = x => d.c - x; xa = Math.max(lo, d.c - hi); xb = Math.min(hi, d.c - lo); }
  return [[CX + xa * CELL, CY - f(xa) * CELL], [CX + xb * CELL, CY - f(xb) * CELL]];
}
function head(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 250, { size: 46, color: col, glow: col, glowBlur: 14 }); ctx.restore(); } }

// ------------------------------------------------------------------ scene A: the doodle (7 x 7, numbers 1..49)
function sceneA(t) {
  head(t, '1963', Y, -1, 99);
  const C7 = 108, cx = 540, cy = 700;
  for (let i = 1; i <= 49; i++) {
    const t0 = E.doodle0 + (i - 1) * E.doodle_dt, a = show(t, t0, .25); if (a <= 0) continue;
    const x = cx + POS[i][0] * C7, y = cy - POS[i][1] * C7, pr = isPrime(i), ct = E.circle0 + (pr ? PRIMES49.indexOf(i) * E.circle_dt : 0), ca = pr ? show(t, ct, .3) : 0;
    ctx.save(); ctx.globalAlpha *= a; text(String(i), x, y, { size: 42, color: ca > .5 ? Y : '#fff', font: MONO, alpha: ca > .5 ? 1 : .85 }); ctx.restore();
    if (ca > 0) { ctx.save(); ctx.globalAlpha *= ca; ctx.strokeStyle = Y; ctx.lineWidth = 5; ctx.shadowColor = Y; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(x, y, 38 * (.7 + .3 * ca), 0, 7); ctx.stroke(); ctx.restore(); }
  }
}
const PRIMES49 = []; for (let i = 2; i <= 49; i++) if (isPrime(i)) PRIMES49.push(i);

// ------------------------------------------------------------------ scene B: the big spiral, primes, diagonals
function spiralDots(t, upto, primeUpto, alpha, startVal = 1, all = true) {
  ctx.save(); ctx.globalAlpha *= alpha;
  for (let i = 1; i <= N; i++) {
    if (i > upto) break; const [x, y] = gp(i), v = startVal + i - 1;
    if (i <= primeUpto && isPrime(v)) { ctx.fillStyle = Y; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 7); ctx.fill(); }
    else { ctx.globalAlpha = alpha * .22; ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 2, 4, 4); ctx.globalAlpha = alpha; }
  }
  ctx.restore();
}
function sceneB(t) {
  head(t, 'THE ULAM SPIRAL', Y, C.u2.start, E.base - .3);
  const up = Math.floor(N * ease.inOut(prog(t, E.big0, E.big1))), pu = Math.floor(N * ease.inOut(prog(t, E.primes0, E.primes1)));
  if (t >= E.big0) {
    spiralDots(t, up, pu, 1);
    if (t < E.primes0) { const pts = []; for (let i = 1; i <= Math.min(up, 400); i++) pts.push(gp(i)); polyline(pts, B, 3, 6); }
  }
  DIAGS.forEach((d, k) => {
    const a = show(t, E.diag0 + k * E.diag_dt, .5); if (a <= 0) return; const col = COLS[k % 4];
    const [p0, p1] = diagEnds(d); ctx.save(); ctx.globalAlpha *= a * .85; line(p0[0], p0[1], p1[0], p1[1], col, 8, 14); ctx.restore();
  });
  if (t >= E.random && t < E.diag0 - .1) { const a = show(t, E.random, .4) * (1 - prog(t, E.diag0 - .4, E.diag0 - .1)); text('random?', 540, 1135, { size: 46, color: '#fff', alpha: a * .85 }); }
}

// ------------------------------------------------------------------ scene D: Euler's polynomial on the spiral that starts at 41
function sceneD(t) {
  head(t, 'n² + n + 41', G, E.formula - .1, E.why - .2);
  const a = show(t, E.base, .6);
  if (a > 0) {
    spiralDots(t, N, N, a, 41);
    ctx.save(); ctx.globalAlpha *= a; text('41', CX + 34, CY - 26, { size: 34, color: '#fff', font: MONO }); ctx.restore();
    const shown = EULER.slice(0, 40).filter((o, n) => t >= E.euler0 + n * E.euler_dt), last = shown[shown.length - 1];
    if (shown.length) {
      const pts = shown.map(o => gp(o.idx)); ctx.save(); ctx.globalAlpha = .5; line(gp(1)[0] - 20, gp(1)[1] + 20, last ? gp(last.idx)[0] : 0, last ? gp(last.idx)[1] : 0, G, 6, 10); ctx.restore();
      for (const o of shown) { const [x, y] = gp(o.idx); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
      void pts;
      if (t < E.n40) text(`${shown.length} primes in a row`, 540, 1115, { size: 50, color: G, font: MONO, glow: G, glowBlur: 12 });
    }
    if (t >= E.n40) { const o = EULER[40], [x, y] = gp(o.idx); withPop(t, E.n40, x, y, () => { ctx.fillStyle = R; ctx.shadowColor = R; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill(); }, .4); withPop(t, E.n40, 540, 1115, () => textRuns([{ s: 'n = 40:  ', color: '#fff' }, { s: '1681 = 41 × 41', color: R }], 0, 0, 44, MONO), .5); }
  }
}

// ------------------------------------------------------------------ scene E: why?
function sceneE(t) {
  head(t, 'WHY?', Y, E.why, 99);
  spiralDots(t, N, N, .9, 1);
  DIAGS.forEach((d, k) => {
    const col = COLS[k % 4], pulse = .45 + .4 * Math.sin(t * 3 + k);
    const [p0, p1] = diagEnds(d); ctx.save(); ctx.globalAlpha = pulse; line(p0[0], p0[1], p1[0], p1[1], col, 8, 14); ctx.restore();
  });
  withPop(t, E.why + .2, 540, 700, () => { ctx.save(); text('?', 0, 0, { size: 420, color: '#fff', alpha: .3, glow: Y, glowBlur: 30 }); ctx.restore(); }, .8);
  followPill(t, E.follow, 540, 1080);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #16', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [sceneA, -1, C.u2.start + .4], [sceneB, C.u2.start, C.u4.start + .5], [sceneD, C.u4.start, C.u5.start + .5], [sceneE, C.u5.start, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
