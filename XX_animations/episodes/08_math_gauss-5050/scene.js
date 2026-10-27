// Episode 08 - "Gauss and 5050" (Math Bites #6). Black background, yellow / light green / red / blue.
// All numbers on screen are computed here (sums, pair counts, dot counts).
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'h1', text: 'Add up every number from one to one hundred. Fast.' },
  { cue: 'h2', text: 'The story goes that nine-year-old Gauss did it in seconds. One plus one hundred is one hundred one.' },
  { cue: 'h3', text: 'Two plus ninety-nine: one hundred one. Three plus ninety-eight: one hundred one.' },
  { cue: 'h4', text: 'Fifty pairs, each worth one hundred one. Fifty times one hundred one is five thousand fifty.' },
  { cue: 'h5', text: 'In general: n times n plus one, divided by two. Follow for more.' },
]);

// ------------------------------------------------------------------ the numbers
const N = 100;
const PAIRS = N / 2, PAIR_SUM = N + 1;
let TOTAL = 0; for (let i = 1; i <= N; i++) TOTAL += i;           // brute force 1 + 2 + ... + 100
if (TOTAL !== PAIRS * PAIR_SUM) throw new Error('pairing does not match the sum');
const tri = n => { let s = 0; for (let i = 1; i <= n; i++) s += i; return s; };
const NS = 10;                                                    // staircase size

const show = (t, t0) => ease.out(prog(t, t0, t0 + .6));
function runsC(runs, cx, y, size, font = FONT) {                   // centred as a whole, parts fade in separately
  const w = runs.map(r => measure(r.s, size, 'bold', font));
  let x = cx - w.reduce((a, b) => a + b, 0) / 2;
  runs.forEach((r, i) => {
    if (r.a > 0) text(r.s, x, y, { size, font, color: r.color, glow: r.color, glowBlur: r.blur ?? 14, align: 'left', alpha: r.a });
    x += w[i];
  });
}

// ------------------------------------------------------------------ scene A: pairing 1..100
const TOK = [1, 2, 3, '…', N - 2, N - 1, N];
const TX = TOK.map((_, i) => 540 + (i - 3) * 145), ROW = 700, BASE = ROW - 48;
const BIG = [[0, 6, 270, 'arc1', 'lab1'], [1, 5, 190, 'arc2', 'lab2'], [2, 4, 110, 'arc3', 'lab3']];

function ell(x1, x2, b, frac, color, lw, glow = 10, alpha = 1) {
  const cx = (x1 + x2) / 2, a = (x2 - x1) / 2, pts = [], n = 70;
  for (let i = 0; i <= n * frac; i++) { const th = Math.PI - Math.PI * i / n; pts.push([cx + a * Math.cos(th), BASE - b * Math.sin(th)]); }
  ctx.save(); ctx.globalAlpha *= alpha; polyline(pts, color, lw, glow); ctx.restore();
}
const nestP = p => { const hx = 145 * (51 - p) / 48; return [540 - hx, 540 + hx, 15 + 95 * hx / 145]; };   // pairs 4..50

function sceneA(t) {
  // title = hook (first frame), then it moves to the top
  const k = ease.inOut(prog(t, E.row_in - .2, E.row_in + .9));
  const tout = 1 - prog(t, E.arc2, E.arc2 + .8);
  const title = [1, 2, 3, '…', N].join(' + ');
  text(title, 540, lerp(600, 285, k), { size: lerp(74, 40, k), color: Y, glow: Y, glowBlur: 12, alpha: tout });
  text('= ?', 540, 740, { size: 150, color: '#fff', glow: '#fff', glowBlur: 16, alpha: (1 - k) * tout });
  const fastOut = 1 - prog(t, E.row_in - .3, E.row_in + .2);
  ctx.save(); ctx.globalAlpha *= fastOut;
  withPop(t, E.fast, 540, 920, () => text('FAST', 0, 0, { size: 130, color: R, glow: R, glowBlur: 18 }), .7);
  ctx.restore();

  // row of numbers
  TOK.forEach((v, i) => {
    const t0 = E.row_in + .2 + i * .12;
    withPop(t, t0, TX[i], ROW, () => {
      if (v === '…') { text('…', 0, -6, { size: 66, color: '#fff', alpha: .8 }); return; }
      const pi = i < 3 ? i : 6 - i;                              // which big pair this token belongs to
      const when = [E.arc1, E.arc2, E.arc3][pi];
      const on = t >= when ? ease.out(prog(t, when, when + .5)) : 0;
      ctx.save();
      ctx.fillStyle = on > 0 ? `rgba(124,255,107,${.14 * on})` : 'rgba(62,166,255,.10)';
      roundRect(-60, -48, 120, 96, 18); ctx.fill();
      ctx.strokeStyle = on > .5 ? G : B; ctx.lineWidth = 5; ctx.shadowColor = on > .5 ? G : B; ctx.shadowBlur = 10; ctx.stroke();
      ctx.restore();
      text(String(v), 0, 3, { size: 54, color: '#fff', font: MONO });
    }, .5);
  });

  // the three named pairs: arcs and labels 101
  BIG.forEach(([i, j, b, ka, kl]) => {
    const f = ease.inOut(prog(t, E[ka], E[ka] + .9));
    if (f > 0) ell(TX[i], TX[j], b, f, G, 7, 12);
    if (t >= E[kl]) withPop(t, E[kl], 540, BASE - b - 34, () => text(String(PAIR_SUM), 0, 0, { size: 50, color: G, glow: G, glowBlur: 14 }), .6);
  });
  // the remaining 47 arcs fill in quickly (pairs 4..50)
  const fillK = prog(t, E.fill, E.fill + .8);
  const shown = 3 + Math.floor(fillK * (PAIRS - 3) + 1e-9);
  const col = t >= E.each ? G : B, flash = t >= E.each ? 1 - prog(t, E.each, E.each + .8) : 0;
  for (let p = 4; p <= PAIRS; p++) {
    const tp = E.fill + (p - 4) / (PAIRS - 4) * .8;
    if (t < tp) continue;
    const [x1, x2, b] = nestP(p);
    ell(x1, x2, b, 1, col, 1.6, 4 * flash, .9 * ease.out(prog(t, tp, tp + .25)));
  }
  if (t >= E.fill) {
    const a = show(t, E.fill);
    text(String(shown), 530, 800, { size: 64, color: G, glow: G, glowBlur: 12, align: 'right', alpha: a, font: MONO });
    text(' pairs', 530, 800, { size: 56, color: '#fff', align: 'left', alpha: a });
  }

  // one line per named pair
  const rows = [[1, E.lab1], [2, E.lab2], [3, E.lab3]];
  const rowsA = 1 - prog(t, E.fill, E.fill + .5);
  rows.forEach(([a, t0], r) => {
    if (t < t0) return;
    const b = N + 1 - a;
    ctx.save(); ctx.globalAlpha *= rowsA;
    withPop(t, t0, 540, 830 + r * 62, () => textRuns([{ s: `${a} + ${b} = `, color: '#fff' }, { s: String(a + b), color: G }], 0, 0, 46, MONO), .5);
    ctx.restore();
  });

  // 50 x 101 = 5050
  if (t >= E.e50) {
    const runs = [
      { s: String(PAIRS), color: G, a: show(t, E.e50) },
      { s: ` × ${PAIR_SUM}`, color: G, a: show(t, E.e101) },
      { s: ` = ${PAIRS * PAIR_SUM}`, color: G, a: show(t, E.e5050), blur: 24 },
    ];
    const sc = 1 + .05 * ease.outBack(prog(t, E.e5050, E.e5050 + .7));
    ctx.save(); ctx.translate(540, 930); ctx.scale(sc, sc); runsC(runs, 0, 0, 100, MONO); ctx.restore();
  }
}

// ------------------------------------------------------------------ scene B: the general formula, staircase of dots
const PITCH = 48, GX = 300, GY = 490, CX = GX + NS * PITCH / 2, CY = GY + (NS - 1) * PITCH / 2;
const dotXY = (c, r) => [GX + c * PITCH, GY + r * PITCH];
function sceneB(t) {
  // line 1: sum -> general formula
  const a1 = 1 - prog(t, E.form - .1, E.form + .3);
  text(`1 + 2 + ... + ${NS}`.replace('...', '…'), 540, 290, { size: 62, color: Y, glow: Y, glowBlur: 12, alpha: show(t, E.stair) * a1 });
  runsC([
    { s: 'n(n + 1)', color: G, a: show(t, E.form), blur: 18 },
    { s: ' / 2', color: G, a: show(t, E.half), blur: 18 },
  ], 540, 290, 92);
  const g = show(t, E.gen);
  runsC([
    { s: 'n = 100:  ', color: '#fff', a: g },
    { s: `${N} × ${N + 1} / 2 = `, color: '#fff', a: g },
    { s: String(tri(N)), color: G, a: g, blur: 18 },
  ], 540, 372, 44, FONT);

  const rotT = ease.inOut(prog(t, E.rot, E.rot + .9)), th = Math.PI * rotT;
  // yellow staircase 1 + 2 + ... + 10
  let yellow = 0;
  for (let r = 0; r < NS; r++) {
    const t0 = E.stair + r * .06;
    for (let c = 0; c <= r; c++) {
      yellow++;
      const [x, y] = dotXY(c, r);
      withPop(t, t0, x, y, () => dot(0, 0, 17, Y, 10), .45);
    }
  }
  // rotated copy (blue) completes the rectangle
  const dim = 1 - .72 * show(t, E.half);
  if (t >= E.rot) {
    ctx.save(); ctx.globalAlpha *= clamp((t - E.rot) / .15) * dim;
    for (let r = 0; r < NS; r++) for (let c = 0; c <= r; c++) {
      const [x, y] = dotXY(c, r), dx = x - CX, dy = y - CY;
      const rx = CX + dx * Math.cos(th) - dy * Math.sin(th), ry = CY + dx * Math.sin(th) + dy * Math.cos(th);
      dot(rx, ry, 17, B, 10);
    }
    ctx.restore();
  }
  // rectangle frame and its sides
  const fr = show(t, E.rot + .9);
  if (fr > 0) {
    ctx.save(); ctx.globalAlpha *= fr; ctx.setLineDash([12, 10]);
    ctx.strokeStyle = G; ctx.lineWidth = 4; ctx.shadowColor = G; ctx.shadowBlur = 8;
    ctx.strokeRect(GX - 30, GY - 30, NS * PITCH + 60, (NS - 1) * PITCH + 60);
    ctx.restore();
    text(String(NS + 1), CX, GY - 52, { size: 36, color: G, alpha: fr });
    text(String(NS), GX - 56, CY, { size: 36, color: G, align: 'right', alpha: fr });
  }
  // counting line
  const eq = [
    { s: `${NS} × ${NS + 1}`, color: '#fff', a: show(t, E.form) },
    { s: ` / 2 = `, color: '#fff', a: show(t, E.half) },
    { s: String(tri(NS)), color: G, a: show(t, E.half), blur: 20 },
  ];
  runsC(eq, 540, 990, 58, MONO);
  followPill(t, E.follow, 540, 1085);
  return yellow;
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #6', 540, 146, { size: 30, color: Y, alpha: .75 });
  const aA = 1 - prog(t, C.h5.start - .1, C.h5.start + .5), aB = prog(t, C.h5.start, C.h5.start + .6);
  if (aA > 0) { ctx.save(); ctx.globalAlpha *= aA; sceneA(t); ctx.restore(); }
  if (aB > 0) { ctx.save(); ctx.globalAlpha *= aB; sceneB(t); ctx.restore(); }
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
