// Episode 06 - "Pi from randomness" (Math Bites #4). Black background, yellow / light green / red / blue.
// Everything on screen (counts, estimates, plot) is computed from the seeded dart list below.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'z1', text: 'Here is a way to find pi with no circles to measure. Just luck.' },
  { cue: 'z2', text: 'Take a square with a quarter circle inside. Now throw darts at it, completely at random.' },
  { cue: 'z3', text: 'Count the darts that land inside the circle. Divide by all the darts, and multiply by four.' },
  { cue: 'z4', text: 'Ten darts: a rough guess. A thousand darts: getting closer. Twenty thousand: very close to three point one four.' },
  { cue: 'z5', text: 'Why does it work? The quarter circle covers exactly pi over four of the square. So the darts have to find pi.' },
  { cue: 'z6', text: 'Pi, from pure luck. Follow for more.' },
]);

// ------------------------------------------------------------------ the darts (deterministic)
const SEED = 9, NMAX = 20000;
const S = 730, X0 = 40, Y0 = 370;                    // square: x 40..770, y 370..1100
const DX = new Float32Array(NMAX), DY = new Float32Array(NMAX), IN = new Uint8Array(NMAX);
const PRE = new Int32Array(NMAX + 1);                // PRE[n] = darts inside among the first n
{
  const r = rng(SEED);
  for (let i = 0; i < NMAX; i++) {
    const x = r(), y = r();
    DX[i] = X0 + x * S; DY[i] = Y0 + (1 - y) * S;    // quarter circle centre = bottom-left corner
    IN[i] = x * x + y * y < 1 ? 1 : 0;
    PRE[i + 1] = PRE[i] + IN[i];
  }
}
const est = n => 4 * PRE[n] / n;
const f4 = v => v.toFixed(4), f5 = v => v.toFixed(5);

// time -> number of darts on the table
const lg = (a, b, k) => Math.round(Math.exp(lerp(Math.log(a), Math.log(b), k)));
function nOf(t) {
  if (t < E.darts_t0) return 0;
  if (t < E.darts_t0 + 10 * E.dart_dt) return Math.min(10, 1 + Math.floor((t - E.darts_t0) / E.dart_dt));
  if (t < E.ramp1_a) return 10;
  if (t < E.n1000) return lg(10, 1000, ease.inOut(prog(t, E.ramp1_a, E.n1000)));
  if (t < E.ramp2_a) return 1000;
  if (t < E.n20000) return lg(1000, 20000, ease.inOut(prog(t, E.ramp2_a, E.n20000)));
  return NMAX;
}

// ------------------------------------------------------------------ helpers
function runsLeft(runs, x, y, size, font = MONO) {   // runs: [{s,color,a}] left-aligned so digits never jump
  let cx = x;
  for (const r of runs) {
    const w = measure(r.s, size, 'bold', font);
    if (r.a > 0) text(r.s, cx, y, { size, font, color: r.color, glow: r.color, glowBlur: 12, align: 'left', alpha: r.a });
    cx += w;
  }
}
const show = (t, t0) => ease.out(prog(t, t0, t0 + .6));

function drawSquare(t) {
  const a = show(t, E.square);
  ctx.save(); ctx.globalAlpha *= a;
  ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 4; ctx.strokeRect(X0, Y0, S, S);
  ctx.restore();
  if (t >= E.arc) {                                   // quarter circle arc, drawn from the right corner to the top
    const p = ease.inOut(prog(t, E.arc, E.arc + 1.1));
    ctx.save(); ctx.strokeStyle = B; ctx.lineWidth = 8; ctx.shadowColor = B; ctx.shadowBlur = 14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(X0, Y0 + S, S, 0, -Math.PI / 2 * p, true); ctx.stroke(); ctx.restore();
  }
}

function drawDarts(t, n, alpha = 1) {
  if (n <= 0) return;
  const size = Math.max(2.6, 14.5 - 3.6 * Math.log10(n));
  ctx.save(); ctx.globalAlpha *= alpha;
  for (const [inside, col] of [[1, G], [0, R]]) {
    ctx.fillStyle = col;
    if (n <= 12) { ctx.shadowColor = col; ctx.shadowBlur = 10; }
    if (n <= 300) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (IN[i] !== inside) continue;
        let dy = 0, a = 1;
        if (i < 10) {                                   // the first ten fall in one by one
          const age = t - (E.darts_t0 + i * E.dart_dt), k = prog(age, 0, .3);
          dy = -110 * (1 - ease.in(k)); if (age < 0) continue;
        }
        ctx.moveTo(DX[i] + size, DY[i] + dy); ctx.arc(DX[i], DY[i] + dy, size, 0, 7);
      }
      ctx.fill();
    } else {
      const h = size / 2;
      for (let i = 0; i < n; i++) if (IN[i] === inside) ctx.fillRect(DX[i] - h, DY[i] - h, size, size);
    }
  }
  ctx.restore();
  for (let i = 0; i < Math.min(10, n); i++) {          // little landing ring
    const age = t - (E.darts_t0 + i * E.dart_dt + .3);
    if (age > 0 && age < .6) ring(DX[i], DY[i], E.darts_t0 + i * E.dart_dt + .3, t, IN[i] ? G : R, 40, .6, 4);
  }
}

function readout(t, n) {
  if (n <= 0) return;
  const k = PRE[n];
  text('darts ', 50, 268, { size: 42, color: '#fff', align: 'left', alpha: .9 });
  text(String(n), 50 + measure('darts ', 42), 268, { size: 42, color: '#fff', align: 'left' });
  const ins = show(t, E.r_inside);
  text('inside ' + k, 1030, 268, { size: 42, color: G, align: 'right', glow: G, glowBlur: 10, alpha: ins });
  const w = measure('4 × 20000 / 20000 = 3.1415', 52, 'bold', MONO), x0 = 540 - w / 2;
  runsLeft([
    { s: '4 × ', color: '#fff', a: show(t, E.r_mult) },
    { s: String(k), color: G, a: show(t, E.r_inside) },
    { s: ' / ', color: '#fff', a: show(t, E.r_div) },
    { s: String(n), color: '#fff', a: show(t, E.r_div) },
    { s: ' = ', color: '#fff', a: show(t, E.r_res) },
    { s: f4(est(n)), color: Y, a: show(t, E.r_res) },
  ], x0, 330, 52);
}

// ------------------------------------------------------------------ convergence plot (estimate vs log N)
const PX = 810, PY = 410, PW = 225, PH = 290, YMIN = 2.6, YMAX = 3.7;
const lx = n => PX + PW * (Math.log(n) - Math.log(5)) / (Math.log(NMAX) - Math.log(5));
const ly = v => PY + PH * (1 - (clamp(v, YMIN, YMAX) - YMIN) / (YMAX - YMIN));
const PLOT_N = Array.from({ length: 90 }, (_, j) => Math.round(5 * Math.pow(NMAX / 5, j / 89)));
function plot(t, n) {
  if (n < 5) return;
  const a = show(t, E.r_res);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  text('estimate', PX + PW / 2, PY - 26, { size: 28, color: '#fff', alpha: .85 });
  ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(PX, PY); ctx.lineTo(PX, PY + PH); ctx.lineTo(PX + PW, PY + PH); ctx.stroke();
  line(PX, ly(Math.PI), PX + PW, ly(Math.PI), G, 3, 8, [10, 8]);
  text('π', PX + PW + 2, ly(Math.PI) - 20, { size: 28, color: G, align: 'right' });
  for (const [v, lab] of [[10, '10'], [1000, '1k'], [NMAX, '20k']]) text(lab, lx(v), PY + PH + 24, { size: 24, color: '#fff', alpha: .7 });
  const pts = PLOT_N.filter(m => m <= n).map(m => [lx(m), ly(est(m))]);
  pts.push([lx(n), ly(est(n))]);
  polyline(pts, Y, 4, 8);
  const last = pts[pts.length - 1];
  dot(last[0], last[1], 7, Y, 14);
  ctx.restore();
}

// right column milestones: the estimate when the voice says "ten", "a thousand", "twenty thousand"
function milestones(t) {
  const rows = [[10, E.n10, '10 darts'], [1000, E.n1000, '1000 darts'], [NMAX, E.n20000, '20000 darts']];
  rows.forEach(([n, t0, lab], i) => {
    if (t < t0) return;
    const y = 790 + i * 100, a = show(t, t0 + .2);
    text(lab, 925, y, { size: 30, color: '#fff', alpha: .75 * a });
    text(f4(est(n)), 925, y + 42, { size: 46, color: i === 2 ? G : Y, glow: i === 2 ? G : Y, glowBlur: 10, alpha: a, font: MONO });
  });
}

// ------------------------------------------------------------------ title card (z1) = the hook, visible at t=0
function title(t) {
  const out = 1 - prog(t, E.square + .3, E.square + 1.0);
  if (out <= 0) return;
  ctx.save(); ctx.globalAlpha *= out;
  textRuns([{ s: 'π', color: Y }, { s: ' = ?', color: '#fff' }], 540, 640, 230);
  text('with random darts', 540, 830, { size: 58, color: '#fff', alpha: .9 });
  withPop(t, E.luck, 540, 960, () => text('just luck', 0, 0, { size: 88, color: G, glow: G, glowBlur: 16 }), .8);
  ctx.restore();
}

// ------------------------------------------------------------------ z5: why it works
function why(t) {
  const a = show(t, E.shade), out = 1 - prog(t, C.z6.start - .3, C.z6.start + .4);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= out;
  // shaded quarter circle
  ctx.save(); ctx.globalAlpha *= a * (.22 + .06 * Math.sin((t - E.shade) * 2.2));
  ctx.fillStyle = B; ctx.beginPath(); ctx.moveTo(X0, Y0 + S); ctx.arc(X0, Y0 + S, S, 0, -Math.PI / 2, true); ctx.closePath(); ctx.fill(); ctx.restore();
  const t1 = show(t, E.pi4), t2 = show(t, E.find);
  const p = 1 - t2;
  text('quarter circle = π/4', 540, 272, { size: 56, color: B, glow: B, glowBlur: 12, alpha: t1 * p });
  text('of the square', 540, 336, { size: 44, color: '#fff', alpha: t1 * p });
  text('π / 4', X0 + S * .32, Y0 + S * .66, { size: 120, color: '#fff', glow: B, glowBlur: 18, alpha: t1 });
  text('square = 1 × 1', X0 + S * .5, Y0 + 40, { size: 34, color: '#fff', alpha: .7 * t1 });
  // numbers from the real darts next to the exact fraction
  const n = NMAX, frac = PRE[n] / n;
  if (t2 > 0) {
    text('4 × k / N ≈ π', 540, 272, { size: 60, color: Y, glow: Y, glowBlur: 12, alpha: t2 });
    text('so the darts find π', 540, 336, { size: 44, color: G, alpha: t2 });
  }
  const c = show(t, E.pi4 + .4);
  text('darts inside', 925, 440, { size: 28, color: '#fff', alpha: .75 * c });
  text('k / N', 925, 480, { size: 30, color: G, alpha: c });
  text(f5(frac), 925, 535, { size: 44, color: G, glow: G, glowBlur: 10, alpha: c, font: MONO });
  text('exact', 925, 640, { size: 28, color: '#fff', alpha: .75 * c });
  text('π / 4', 925, 680, { size: 30, color: B, alpha: c });
  text(f5(Math.PI / 4), 925, 735, { size: 44, color: B, glow: B, glowBlur: 10, alpha: c, font: MONO });
  ctx.restore();
}

// ------------------------------------------------------------------ z6: payoff
function finale(t) {
  const a = show(t, E.pi_big);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  const s = lerp(.85, 1, ease.outBack(prog(t, E.pi_big, E.pi_big + .8)));
  ctx.save(); ctx.translate(540, 520); ctx.scale(s, s);
  text('π', 0, 0, { size: 380, color: Y, glow: Y, glowBlur: 30 });
  ctx.restore();
  ctx.restore();
  const v = show(t, E.values);
  text('our darts (20000)', 300, 790, { size: 34, color: '#fff', alpha: .8 * v });
  text(f4(est(NMAX)), 300, 860, { size: 74, color: Y, glow: Y, glowBlur: 14, alpha: v, font: MONO });
  text('true value', 790, 790, { size: 34, color: '#fff', alpha: .8 * v });
  text(f4(Math.PI), 790, 860, { size: 74, color: G, glow: G, glowBlur: 14, alpha: v, font: MONO });
  text('≈', 545, 860, { size: 74, color: '#fff', alpha: v });
  followPill(t, E.follow, 540, 1010);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #4', 540, 146, { size: 30, color: Y, alpha: .75 });
  const n = nOf(t);
  const main = 1 - prog(t, C.z6.start - .3, C.z6.start + .4);
  if (main > 0) {
    ctx.save(); ctx.globalAlpha *= main;
    drawSquare(t);
    const sh = 1 - .65 * show(t, E.shade);              // darts step back while the quarter circle is explained
    drawDarts(t, n, sh);
    const ro = 1 - prog(t, C.z5.start - .1, C.z5.start + .5);
    ctx.save(); ctx.globalAlpha *= ro; readout(t, n); plot(t, n); milestones(t); ctx.restore();
    ctx.restore();
  }
  title(t);
  why(t);
  finale(t);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
