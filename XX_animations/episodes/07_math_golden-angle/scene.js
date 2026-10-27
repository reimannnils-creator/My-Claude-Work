// Episode 07 - "The golden angle" (Math Bites #5). Black background, yellow / light green / red / blue.
// Everything is computed: seed n of a sunflower sits at radius c*sqrt(n) and angle n*alpha (Vogel's model, 1979).
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'g1', text: 'Why do sunflower seeds turn by exactly one hundred thirty seven point five degrees?' },
  { cue: 'g2', text: 'Each new seed grows a little further out, and turns a little. Turn by one hundred twenty degrees, and you get three ugly spokes.' },
  { cue: 'g3', text: 'One hundred eighty degrees: two spokes. Ninety degrees: four. Simple fractions always leave gaps.' },
  { cue: 'g4', text: 'But the golden angle, three hundred sixty degrees divided by phi squared, is as far from any simple fraction as an angle can be. So the seeds pack perfectly.' },
  { cue: 'g5', text: 'Count the spirals, and you always find Fibonacci numbers. Twenty-one one way, thirty-four the other.' },
  { cue: 'g6', text: 'Nature found the most irrational angle there is. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths (all numbers on screen come from here)
const PHI = (1 + Math.sqrt(5)) / 2;
const GA = 2 * Math.PI / (PHI * PHI);              // golden angle in radians = 360 deg / phi^2
const GA_DEG = GA * 180 / Math.PI;                 // 137.50776405...
const trunc = (v, d) => (Math.floor(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d);
const TAU = Math.PI * 2;
const CX = 540, CY = 690, RD = 340;                // stage: disc centre and radius (content stays inside y 250..1100)

// ------------------------------------------------------------------ Vogel flower
// o: r0,r1 dot radius at the centre / rim, col: css colour or fn(n), alpha, grow: number of newest seeds drawn bigger (pop)
function flower(cx, cy, R, N, alpha, nShown, o = {}) {
  const c = R / Math.sqrt(N), k = Math.floor(nShown), r0 = o.r0 ?? 5, r1 = o.r1 ?? 7;
  ctx.save(); ctx.globalAlpha *= (o.alpha ?? 1);
  for (let n = 1; n <= k; n++) {
    const r = c * Math.sqrt(n), a = n * alpha + (o.rot || 0);
    const pop = n === k ? Math.max(.35, nShown - k + .35) : 1;
    ctx.fillStyle = typeof o.col === 'function' ? o.col(n, k) : (o.col || Y);
    ctx.beginPath(); ctx.arc(cx + r * Math.cos(a), cy + r * Math.sin(a), (r0 + (r1 - r0) * Math.sqrt(n / N)) * pop, 0, 7); ctx.fill();
  }
  ctx.restore();
}
const sweepN = (t, t0, dur, N, n0 = 1) => t < t0 ? 0 : n0 + (N - n0) * (1 - Math.pow(1 - prog(t, t0, t0 + dur), 2));

// arm bookkeeping for "colour by n mod m": rank[r] = place of residue r when the last m seeds are sorted by angle
function armRank(N, m, alpha) {
  const s = [];
  for (let n = N - m + 1; n <= N; n++) s.push({ r: n % m, a: ((n * alpha) % TAU + TAU) % TAU, n });
  s.sort((p, q) => p.a - q.a);
  const rank = new Array(m); s.forEach((e, i) => { rank[e.r] = i; });
  return { rank, tips: s };
}
function armPalette(m) {                               // neighbouring arms never share a colour (4 colours, seam fixed)
  const P = [Y, B, G, R], col = [];
  for (let k = 0; k < m; k++) {
    let c = P[k % 4];
    if (k === m - 1) c = P.find(x => x !== col[k - 1] && x !== col[0]);
    col.push(c);
  }
  return col;
}

const label = (s, col, y, size, t0, t, extra = {}) => text(s, 540, y, { size, color: col, glow: col, glowBlur: 12, alpha: ease.out(prog(t, t0, t0 + .6)), ...extra });
const header = (s, col, t0, t, size = 110) => text(s, 540, 300, { size, color: col, glow: col, glowBlur: 18, alpha: ease.out(prog(t, t0, t0 + .5)) });

// ------------------------------------------------------------------ scene 1: hook, 137.5 degrees, the sunflower grows
function scene1(t) {
  const n = sweepN(t, E.sweep0, E.sweep1 - E.sweep0, 900, 260);
  flower(CX, CY, RD, 900, GA, n, { r0: 4.5, r1: 7, col: (i, k) => i > k - 28 && k < 900 ? G : Y });
  text('137.5°', 540, 300, { size: 124, color: Y, glow: Y, glowBlur: 22 });
  label('the golden angle', G, 1075, 54, E.golden_label, t);
}

// ------------------------------------------------------------------ scene 2a: the rule, seed by seed
function scene2a(t) {
  const c2 = 64, steps = E.c_nsteps;
  label('radius  =  c · √n', G, 292, 54, E.c_start + .5, t);
  label('angle  =  n · α', B, 360, 54, E.c_start + 2.1, t);
  const cnt = Math.min(steps, Math.floor((t - E.c_step0) / E.c_dt) + 1);
  const pos = n => [CX + c2 * Math.sqrt(n) * Math.cos(n * GA), CY + 30 + c2 * Math.sqrt(n) * Math.sin(n * GA)];
  for (let n = 1; n <= cnt; n++) {
    const [x, y] = pos(n), age = t - (E.c_step0 + (n - 1) * E.c_dt), k = ease.outBack(prog(age, 0, .4));
    ctx.save(); ctx.globalAlpha *= n === cnt ? .9 : .28; line(CX, CY + 30, x, y, '#ffffff', n === cnt ? 4 : 2, 0, [8, 8]); ctx.restore();
    if (n >= 2) {   // the turn between the previous ray and this one
      ctx.save(); ctx.strokeStyle = B; ctx.lineWidth = 5; ctx.globalAlpha *= n === cnt ? 1 : .35;
      ctx.beginPath(); ctx.arc(CX, CY + 30, 46 + 4 * (n % 3), (n - 1) * GA, n * GA); ctx.stroke(); ctx.restore();
    }
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); dot(0, 0, 15, n === cnt ? G : Y, n === cnt ? 18 : 6); ctx.restore();
    const ux = (x - CX) / Math.hypot(x - CX, y - CY - 30 || 1), uy = (y - CY - 30) / Math.hypot(x - CX, y - CY - 30 || 1);
    text(String(n), x + ux * 34, y + uy * 34, { size: 30, color: '#fff', alpha: .8 * clamp(k) });
  }
  dot(CX, CY + 30, 6, '#fff', 0);
  label('α = ' + trunc(GA_DEG, 1) + '°', Y, 1075, 56, E.c_start + 2.1, t);
}

// ------------------------------------------------------------------ scene 2b: 120 degrees -> three spokes
function scene2b(t) {
  flower(CX, CY, RD, 900, rad(120), sweepN(t, E.s120_sweep, 1.1, 900), { r0: 4.5, r1: 7, col: R });
  header('α = 120°', R, E.a120_label, t);
  label('3 spokes, big gaps', R, 1075, 54, E.spokes3, t);
}

// ------------------------------------------------------------------ scene 3: 180 -> 2 spokes, 90 -> 4 spokes, then the recap row
function scene3(t) {
  const f180 = 1 - prog(t, E.a90 - .1, E.a90 + .2), f90 = prog(t, E.a90 - .1, E.a90) * (1 - prog(t, E.fractions - .4, E.fractions));
  if (f180 > 0 && t < E.a90 + .2) {
    flower(CX, CY, RD, 900, rad(180), sweepN(t, E.a180_sweep, .9, 900), { r0: 4.5, r1: 7, col: R, alpha: f180 });
    ctx.save(); ctx.globalAlpha *= f180; header('α = 180°', R, E.a180, t); label('2 spokes', R, 1075, 54, E.spokes2, t); ctx.restore();
  }
  if (t >= E.a90 - .1 && t < E.fractions) {
    flower(CX, CY, RD, 900, rad(90), sweepN(t, E.a90_sweep, .9, 900), { r0: 4.5, r1: 7, col: R, alpha: f90 });
    ctx.save(); ctx.globalAlpha *= f90; header('α = 90°', R, E.a90, t); label('4 spokes', R, 1075, 54, E.spokes4, t); ctx.restore();
  }
  if (t >= E.fractions - .1) {   // recap row: three simple fractions of a turn, three gappy flowers
    const a = ease.out(prog(t, E.fractions, E.fractions + .7));
    ctx.save(); ctx.globalAlpha *= a;
    [[120, '1/3'], [180, '1/2'], [90, '1/4']].forEach(([d, fr], i) => {
      const x = 190 + 350 * i, y = 700;
      flower(x, y, 150, 500, rad(d), 500, { r0: 2.2, r1: 3.6, col: R });
      text(d + '°', x, 905, { size: 50, color: R, glow: R, glowBlur: 10 });
      text(fr + ' turn', x, 965, { size: 38, color: '#fff', alpha: .85 });
    });
    ctx.restore();
    text('simple fractions', 540, 292, { size: 66, color: Y, glow: Y, glowBlur: 14, alpha: a });
    label('= gaps', R, 365, 64, E.gaps, t);
  }
}

// ------------------------------------------------------------------ scene 4a: the maths of the golden angle
function scene4a(t) {
  flower(CX, CY, RD, 900, GA, 900, { r0: 4.5, r1: 7, col: Y, alpha: .13 });
  header('the golden angle', Y, E.g4_title, t, 76);
  if (t >= E.phi_def) withPop(t, E.phi_def, 540, 470, () => textRuns([{ s: 'φ  =  ', color: '#fff' }, { s: '(1 + √5) / 2', color: B }], 0, 0, 60), .7);
  if (t >= E.phi_def + .9) text('=  ' + trunc(PHI, 7) + '…', 540, 545, { size: 58, color: G, glow: G, glowBlur: 12, font: MONO, alpha: ease.out(prog(t, E.phi_def + .9, E.phi_def + 1.6)) });
  if (t >= E.f_div) withPop(t, E.f_div, 540, 690, () => textRuns([{ s: '360°  ÷  φ²', color: '#fff' }], 0, 0, 64), .7);
  if (t >= E.f_phi2) text('(φ² = ' + trunc(PHI * PHI, 7) + '…)', 540, 765, { size: 36, color: '#fff', alpha: .75 * ease.out(prog(t, E.f_phi2, E.f_phi2 + .6)), font: MONO });
  if (t >= E.f_result) withPop(t, E.f_result, 540, 880, () => textRuns([{ s: '=  ', color: '#fff' }, { s: trunc(GA_DEG, 4) + '…°', color: Y }], 0, 0, 80, MONO), .8);
}

// ------------------------------------------------------------------ scene 4b: nearby angles break the packing, the golden angle does not
function scene4b(t) {
  const N = 700, panels = [[137.0, R, 'gaps'], [GA_DEG, G, 'no gaps'], [138.0, R, 'gaps']];
  const k = prog(t, E.cmp_in, E.cmp_in + .8), dim = 1 - .6 * ease.out(prog(t, E.perfect, E.perfect + .6));
  text('a tiny change in the angle', 540, 292, { size: 54, color: '#fff', alpha: ease.out(k) });
  text('ruins the packing', 540, 358, { size: 54, color: R, glow: R, glowBlur: 10, alpha: ease.out(k) });
  panels.forEach(([d, col, verdict], i) => {
    const x = 190 + 350 * i, y = 700, good = i === 1;
    ctx.save(); ctx.globalAlpha *= ease.out(k) * (good ? 1 : dim);
    flower(x, y, 158, N, rad(d), sweepN(t, E.cmp_in, 1.0, N), { r0: 2.4, r1: 4.0, col: good ? Y : '#ff6a60' });
    text(good ? trunc(GA_DEG, 4) + '°' : d.toFixed(1) + '°', x, 905, { size: good ? 42 : 48, color: col, glow: col, glowBlur: 10 });
    if (t >= E.cmp_bad) text(verdict, x, 965, { size: 42, color: col, alpha: ease.out(prog(t, good ? E.perfect : E.cmp_bad, (good ? E.perfect : E.cmp_bad) + .6)) });
    ctx.restore();
    if (good && t >= E.perfect) {
      const a = ease.out(prog(t, E.perfect, E.perfect + .6));
      ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = G; ctx.lineWidth = 5; ctx.shadowColor = G; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(x, y, 176, 0, 7); ctx.stroke(); ctx.restore();
    }
  });
  label('perfect packing', G, 1075, 56, E.perfect + .2, t);
}

// ------------------------------------------------------------------ scene 5: count the spirals, 21 and 34
const N5 = 200, R5 = 268, CY5 = 732, ARM0 = { 21: 60, 34: 80 };   // N5 / ARM0 verified with verify_arms.py
const ARMS = { 21: armRank(N5, 21, GA), 34: armRank(N5, 34, GA) };
const PAL = { 21: armPalette(21), 34: armPalette(34) };
function armColour(m) { return n => n < ARM0[m] ? '#4a4a4a' : PAL[m][ARMS[m].rank[n % m]]; }
function armLines(m, alpha, nShown) {   // one curve through the seeds n, n+m, n+2m, ... of every residue: the spiral arms
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const c = R5 / Math.sqrt(N5);
  for (let r = 0; r < m; r++) {
    let n = ARM0[m]; while (n % m !== r) n++;
    ctx.strokeStyle = PAL[m][ARMS[m].rank[r]]; ctx.beginPath();
    for (let first = true; n <= nShown; n += m, first = false) {
      const q = c * Math.sqrt(n), x = CX + q * Math.cos(n * GA), y = CY5 + q * Math.sin(n * GA);
      first ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
function armNumbers(m, t0, per, t, col) {   // numbers 1..m around the rim, one by one: the count is visible on screen
  ARMS[m].tips.forEach((e, k) => {
    const age = t - (t0 + k * per);
    if (age < 0) return;
    const a = e.a, r = R5 + (m === 21 ? 38 : 34);
    text(String(k + 1), CX + r * Math.cos(a), CY5 + r * Math.sin(a), { size: m === 21 ? 30 : 24, color: col, alpha: ease.out(prog(age, 0, .25)), font: MONO });
  });
}
function scene5(t) {
  const n = sweepN(t, E.s5_start + .1, .9, N5);
  const a21 = ease.out(prog(t, E.m21, E.m21 + .5)) * (1 - ease.out(prog(t, E.m34, E.m34 + .5))), a34 = ease.out(prog(t, E.m34, E.m34 + .5));
  const base = 1 - ease.out(prog(t, E.m21, E.m21 + .5));
  const o = { r0: 6, r1: 10 };
  if (base > 0) flower(CX, CY5, R5, N5, GA, n, { ...o, col: Y, alpha: base });
  if (a21 > 0) { armLines(21, a21, N5); flower(CX, CY5, R5, N5, GA, n, { ...o, col: armColour(21), alpha: a21 }); }
  if (a34 > 0) { armLines(34, a34, N5); flower(CX, CY5, R5, N5, GA, n, { ...o, col: armColour(34), alpha: a34 }); }
  // header: Fibonacci strip, then the big counts
  const fibs = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55], fa = ease.out(prog(t, E.fib_strip, E.fib_strip + .6)) * (1 - ease.out(prog(t, E.m21 - .1, E.m21 + .3)));
  if (fa > 0) {
    const runs = fibs.map((f, i) => ({ s: f + (i < fibs.length - 1 ? '  ' : ''), color: f === 21 || f === 34 ? G : '#fff' }));
    textRuns(runs, 540, 292, 50, MONO, { alpha: fa });
    text('Fibonacci numbers', 540, 350, { size: 40, color: Y, alpha: fa });
  }
  const h21 = ease.out(prog(t, E.m21, E.m21 + .5)) * (1 - ease.out(prog(t, E.m34 - .1, E.m34 + .3)));
  if (h21 > 0) textRuns([{ s: '21', color: G }, { s: ' spirals', color: '#fff' }], 540, 286, 96, FONT, { alpha: h21 });
  const h34 = ease.out(prog(t, E.m34, E.m34 + .5));
  if (h34 > 0) textRuns([{ s: '34', color: G }, { s: ' spirals', color: '#fff' }], 540, 286, 96, FONT, { alpha: h34 });
  if (t >= E.m21) { ctx.save(); ctx.globalAlpha *= 1 - ease.out(prog(t, E.m34 - .1, E.m34 + .3)); armNumbers(21, E.m21 + .1, .045, t, '#fff'); ctx.restore(); }
  if (t >= E.m34) armNumbers(34, E.m34 + .1, .022, t, '#fff');
  if (t >= E.m21) {
    const lab = t < E.m34 - .1 ? 'colour = n mod 21' : 'colour = n mod 34';
    text(lab, 540, 1082, { size: 44, color: '#fff', alpha: .9 * ease.out(prog(t, t < E.m34 - .1 ? E.m21 : E.m34, (t < E.m34 - .1 ? E.m21 : E.m34) + .5)) });
  }
  if (t >= E.m21) text('first ' + N5 + ' seeds · arms drawn from the outer ring', 540, 358, { size: 28, color: '#fff', alpha: .6 * ease.out(prog(t, E.m21 + .3, E.m21 + 1)) });
}

// ------------------------------------------------------------------ scene 6: end card
function scene6(t) {
  const a = ease.out(prog(t, E.g6_start, E.g6_start + .9));
  flower(CX, 690, 280, 900, GA, 900, { r0: 3.8, r1: 5.8, col: (i) => i > 880 ? G : Y, alpha: a, rot: (t - E.g6_start) * .05 });
  text('the most irrational', 540, 280, { size: 58, color: Y, glow: Y, glowBlur: 14, alpha: ease.out(prog(t, E.g6_start + .2, E.g6_start + .9)) });
  text('angle', 540, 340, { size: 58, color: Y, glow: Y, glowBlur: 14, alpha: ease.out(prog(t, E.g6_start + .2, E.g6_start + .9)) });
  if (t >= E.irr + .5) {
    const k = ease.out(prog(t, E.irr + .5, E.irr + 1.2));
    textRuns([{ s: 'φ  =  1 + 1/(1 + 1/(1 + 1/(1 + …)))', color: '#fff' }], 540, 1000, 34, MONO, { alpha: k });
  }
  followPill(t, E.follow, 540, 1075);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #5', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [   // each scene fades out while the next one fades in (end = next start + .5), no black gaps
    [scene1, -1, C.g2.start + .4],
    [scene2a, C.g2.start - .1, E.s120_sweep + .2],
    [scene2b, E.s120_sweep - .3, C.g3.start + .4],
    [scene3, C.g3.start - .1, C.g4.start + .4],
    [scene4a, C.g4.start - .1, E.cmp_in + .2],
    [scene4b, E.cmp_in - .3, C.g5.start + .4],
    [scene5, C.g5.start - .1, C.g6.start + .4],
    [scene6, C.g6.start - .1, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
