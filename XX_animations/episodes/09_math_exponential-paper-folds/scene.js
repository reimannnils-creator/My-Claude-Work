// Episode 09 - "Exponential growth: fold a sheet of paper 42 times" (Math Bites #7).
// Black background, yellow / light green / red / blue. thickness(n) = 0.1 mm * 2^n; every number on screen is computed below.
// Scenes: 1 folding the sheet (p1) | 2 linear bars, folds 1..10 (p2) | 3 log-scale tower with references (p2/p3)
//         4 linear bars, folds 1..30 (p3) | 5 linear bars, folds 40..42 vs the Moon (p4) | 6 conclusion card (p5)
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'p1', text: 'Take a sheet of paper, a tenth of a millimeter thick. Fold it in half: twice as thick. Again: four times. Again: eight.' },
  { cue: 'p2', text: 'This is exponential growth. Every step doubles. After seven folds you hold a thick notebook. After ten, the width of your hand. After twenty-three, taller than the tallest building in the world.' },
  { cue: 'p3', text: 'Thirty folds reach space. Doubling looks slow at first, then it explodes.' },
  { cue: 'p4', text: 'Forty-two folds, and the stack reaches past the Moon. Only forty-two.' },
  { cue: 'p5', text: 'That is why exponential growth beats our intuition. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const T0 = 1e-4;                                    // 0.1 mm in metres
const thick = n => T0 * Math.pow(2, n);            // metres after n folds
const LOG2 = Math.log10(2);
const BURJ = 828, SPACE = 100e3, MOON = 384400e3;  // metres (Burj Khalifa, Karman line, mean Moon distance)
const sep = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function fmt(m) {                                   // automatic unit: mm, m, km
  const mm = m * 1000;
  if (mm < 1000) return mm.toFixed(1) + ' mm';
  if (m < 1000) return m.toFixed(1) + ' m';
  const km = m / 1000;
  if (km < 1000) return km.toFixed(1) + ' km';
  return sep(km) + ' km';
}
const bump = (t, t0, rate = 7) => t < t0 ? 0 : Math.exp(-(t - t0) * rate);   // 1 -> 0 after t0 (for little scale pops)
const fade = (t, a, d = .5) => ease.out(prog(t, a, a + d));
const fadeOut = (t, a, d = .5) => 1 - prog(t, a, a + d);

function title(s, col, t0, y = 290, size = 72, a = 1) {
  const k = fade(t, t0) * a;
  if (k > 0) text(s, 540, y, { size, color: col, glow: col, glowBlur: 18, alpha: k });
}
let t;   // current time, set in draw()

// ------------------------------------------------------------------ scene 1: the sheet, folded in half three times (side view, thickness exaggerated)
const SH_L = 760, SH_H = 22, GROUND = 800;
function stackState(tt) {
  let j = 0, p = 0;
  for (let i = 0; i < 3; i++) {
    if (tt >= E.folds[i] + E.fold_dur[i]) j = i + 1;
    else { if (tt >= E.folds[i]) { j = i; p = (tt - E.folds[i]) / E.fold_dur[i]; } break; }
  }
  return { j, p };
}
function paperBlock(w, layers) {                    // white layers with thin dark gaps, drawn at (0,0) .. (w, layers*SH_H)
  ctx.fillStyle = '#f4f4f4'; ctx.fillRect(0, 0, w, layers * SH_H);
  ctx.fillStyle = '#000';
  for (let i = 1; i < layers; i++) ctx.fillRect(0, i * SH_H - 1.5, w, 3);
}
function scene1(tt) {
  title('ONE SHEET OF PAPER', Y, -1, 290, 72);
  text('folded in half, again and again', 540, 362, { size: 42, color: '#fff', alpha: .85 * fade(tt, .3) });
  const { j, p } = stackState(tt);
  const xs = [0, ...E.x2];                          // time at which fold j has landed
  const sc = 1 + .22 * bump(tt, xs[j]);
  ctx.save(); ctx.translate(540, 520); ctx.scale(sc, sc);
  textRuns([{ s: 'fold ', color: '#fff' }, { s: String(j), color: Y }], 0, 0, 110);
  ctx.restore();

  const len = SH_L / Math.pow(2, j), layers = Math.pow(2, j), hk = SH_H * layers, xl = 540 - len / 2;
  const phi = Math.PI * ease.inOut(clamp(p / .7)), shift = p > .7 ? len / 4 * ease.inOut((p - .7) / .3) : 0;
  line(100, GROUND + 3, 980, GROUND + 3, '#ffffff', 3, 0);
  ctx.save(); ctx.translate(shift, 0);
  ctx.save(); ctx.translate(xl, GROUND - hk); paperBlock(len / 2, layers); ctx.restore();                              // the half that stays
  ctx.save(); ctx.translate(xl + len / 2, GROUND - hk); ctx.rotate(-phi); paperBlock(len / 2, layers); ctx.restore();   // the half that folds over
  if (p > 0 || j > 0) line(xl + len / 2, GROUND - hk, xl + len / 2, GROUND, Y, 3, 8);                                    // the crease
  ctx.restore();
  text('drawing not to scale', 170, GROUND + 34, { size: 28, color: '#fff', alpha: .5 * fade(tt, .6), align: 'left' });

  // thickness readout (pulse when a fold has landed or when "a tenth of a millimeter" is spoken)
  const a = fade(tt, .15, .3);
  const v = 1 + .12 * (j === 0 ? bump(tt, E.thick_in) : bump(tt, xs[j]));
  text('thickness', 540, 882, { size: 38, color: '#fff', alpha: .8 * a });
  ctx.save(); ctx.translate(540, 962); ctx.scale(v, v); text(fmt(thick(j)), 0, 0, { size: 100, color: G, glow: G, glowBlur: 18, alpha: a }); ctx.restore();
  // doubling trail: 0.1 mm -> 0.2 mm -> 0.4 mm -> 0.8 mm
  const labels = [0, 1, 2, 3].map(i => fmt(thick(i))), arrow = ' → ', fs = 42;
  const ws = labels.map(s => measure(s, fs, 'bold', MONO)), wa = measure(arrow, fs, 'bold', MONO);
  let x = 540 - (ws.reduce((s, w) => s + w, 0) + 3 * wa) / 2;
  labels.forEach((s, i) => {
    if (i <= j && tt >= (i === 0 ? E.thick_in : xs[i])) text(s, x, 1052, { size: fs, font: MONO, align: 'left', color: i === j ? G : '#fff', alpha: i === j ? 1 : .6 });
    if (i < 3 && i < j && tt >= xs[i + 1]) text(arrow, x + ws[i], 1052, { size: fs, font: MONO, align: 'left', color: '#fff', alpha: .6 });
    x += ws[i] + wa;
  });
  // x2 pop at every landed fold
  E.x2.forEach(tk => {
    if (tt < tk || tt > tk + 1.2) return;
    ctx.save(); ctx.globalAlpha *= fadeOut(tt, tk + .7, .5);
    withPop(tt, tk, 830, 690, () => text('×2', 0, 0, { size: 150, color: Y, glow: Y, glowBlur: 24 }), .5);
    ctx.restore();
  });
}

// ------------------------------------------------------------------ scene 2: linear bars, folds 1..10  ("starts almost flat, then shoots up")
const BX0 = 110, BP = 92, BWD = 64, BASE = 1000, HMAX = 400;
const bh = n => HMAX * thick(n) / thick(10);
const bx = n => BX0 + (n - 1) * BP;
function sceneBars(tt) {
  title('EXPONENTIAL GROWTH', Y, E.p2_title, 290, 68);
  text('paper thickness after n folds', 540, 360, { size: 40, color: '#fff', alpha: .85 * fade(tt, E.p2_sub) });
  const an = fade(tt, E.p2_nums);
  line(BX0 - 50, BASE + 2, 1040, BASE + 2, '#ffffff', 3, 0);
  for (let n = 1; n <= 10; n++) {
    const t0 = E.bar0 + (n - 1) * E.bar_dt, hi = (n === 7 && tt >= E.b7) || (n === 10 && tt >= E.b10);
    text(String(n), bx(n), BASE + 42, { size: 40, color: hi ? Y : '#fff', alpha: .85 * an });
    if (tt < t0) continue;
    const h = bh(n) * ease.out(prog(tt, t0, t0 + .35)), col = hi ? Y : G;
    ctx.save(); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = hi ? 22 : 10;
    ctx.fillRect(bx(n) - BWD / 2, BASE - h, BWD, h); ctx.restore();
  }
  text('number of folds', 540, BASE + 92, { size: 34, color: '#fff', alpha: .55 * an });
  // every step doubles
  if (tt >= E.x2_big && tt < E.x2_big_end + .5) {
    ctx.save(); ctx.globalAlpha *= fadeOut(tt, E.x2_big_end, .4);
    withPop(tt, E.x2_big, 540, 480, () => textRuns([{ s: '×2', color: Y }, { s: '  every fold', color: '#fff' }], 0, 0, 84), .5);
    ctx.restore();
  }
  // notebook (fold 7) and hand (fold 10)
  if (tt >= E.notebook) {
    const x = bx(7), yTop = BASE - bh(7);
    withPop(tt, E.notebook, x, 845, () => { text('notebook', 0, -22, { size: 40, color: '#fff', stroke: '#000', strokeW: 10 }); text(fmt(thick(7)), 0, 24, { size: 40, color: B, stroke: '#000', strokeW: 10 }); }, .5);
    line(x, 885, x, yTop - 8, B, 3, 6);
  }
  if (tt >= E.hand) {
    const yTop = BASE - bh(10);
    ctx.save(); ctx.globalAlpha *= fade(tt, E.hand, .4);
    text('hand', 1030, yTop - 70, { size: 40, color: '#fff', align: 'right', stroke: '#000', strokeW: 10 });
    text(fmt(thick(10)), 1030, yTop - 26, { size: 40, color: B, align: 'right', stroke: '#000', strokeW: 10 });
    ctx.restore();
  }
}

// ------------------------------------------------------------------ scene 3: log-scale tower with reference heights
const TY0 = 1080, TDEC = 64, TAX = 200, TBX = 212, TBW = 50;
const yOf = m => TY0 - (Math.log10(m) + 4) * TDEC;
const yN = n => TY0 - n * LOG2 * TDEC;               // same thing for n folds (continuous)
const ANCH = [[0, 10], [E.tw_climb0, 10], [E.tw_n23, 23], [E.n30_0, 23], [E.n30, 30], [1e9, 30]];
function foldsAt(tt) {
  for (let i = 1; i < ANCH.length; i++) if (tt <= ANCH[i][0]) return lerp(ANCH[i - 1][1], ANCH[i][1], prog(tt, ANCH[i - 1][0], ANCH[i][0]));
  return 30;
}
function icon(kind, x, y, col) {
  ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 4; ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.lineJoin = 'round';
  if (kind === 'notebook') { ctx.strokeRect(x - 16, y - 22, 32, 44); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x - 16, y - 14 + i * 9.5, 3, 0, 7); ctx.fill(); } }
  else if (kind === 'hand') { ctx.beginPath(); ctx.roundRect(x - 18, y - 4, 36, 28, 8); ctx.stroke(); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 13 + i * 9, y - 4); ctx.lineTo(x - 13 + i * 9, y - 26 + (i === 1 || i === 2 ? -6 : 0)); ctx.stroke(); } }
  else if (kind === 'tower') { ctx.beginPath(); ctx.moveTo(x - 14, y + 4); ctx.lineTo(x - 6, y - 24); ctx.lineTo(x - 2, y - 24); ctx.lineTo(x, y - 62); ctx.lineTo(x + 2, y - 24); ctx.lineTo(x + 6, y - 24); ctx.lineTo(x + 14, y + 4); ctx.closePath(); ctx.stroke(); }
  else if (kind === 'moon') { ctx.beginPath(); ctx.arc(x, y, 26, 0, 7); ctx.fillStyle = '#ffffff22'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x - 8, y - 6, 6, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 9, y + 9, 4, 0, 7); ctx.stroke(); }
  else if (kind === 'space') { for (const [dx, dy, r] of [[-20, 6, 3], [-4, -8, 4], [14, 4, 3], [22, -10, 2.5], [4, 14, 2.5]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, 7); ctx.fill(); } }
  ctx.restore();
}
const MARKS = [
  { m: thick(7), name: 'notebook', val: fmt(thick(7)), col: B, t0: () => E.tw_in, icon: 'notebook' },
  { m: thick(10), name: 'hand', val: fmt(thick(10)), col: B, t0: () => E.tw_in, icon: 'hand' },
  { m: BURJ, name: 'Burj Khalifa', val: BURJ + ' m', col: B, t0: () => E.tw_in + .3, icon: 'tower' },
  { m: SPACE, name: 'edge of space', val: SPACE / 1000 + ' km', col: R, t0: () => E.space_show, icon: 'space' },
];
function marker(mk, tt) {
  const t0 = mk.t0(); if (tt < t0) return;
  const a = fade(tt, t0, .5), y = yOf(mk.m);
  ctx.save(); ctx.globalAlpha *= a;
  line(TBX + TBW, y, 1040, y, mk.col, 2, 0, [10, 10]);
  line(TBX + TBW, y, 334, y, mk.col, 4, 8);
  text(mk.name + '  ', 346, y, { size: 40, color: '#fff', align: 'left', stroke: '#000', strokeW: 10 });
  text(mk.val, 346 + measure(mk.name + '  ', 40), y, { size: 40, color: mk.col, align: 'left', stroke: '#000', strokeW: 10 });
  icon(mk.icon, 985, y - (mk.icon === 'tower' ? 4 : 0), mk.col);
  ctx.restore();
}
function sceneTower(tt) {
  line(TAX, TY0 + 10, TAX, 470, '#ffffff', 3, 0);
  for (let k = -4; k <= 5; k++) line(TAX - 10, yOf(Math.pow(10, k)), TAX, yOf(Math.pow(10, k)), '#ffffff', 3, 0);
  text('log scale: each tick = ×10', 346, 1040, { size: 36, color: '#fff', align: 'left', alpha: .6 });
  MARKS.forEach(mk => marker(mk, tt));
  const n = foldsAt(tt), k = Math.floor(n + 1e-6), yt = yN(n);
  ctx.save(); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 22; ctx.fillRect(TBX, yt, TBW, TY0 - yt + 4); ctx.restore();
  dot(TBX + TBW / 2, yt, 11, Y, 22);
  textRuns([{ s: 'fold ', color: '#fff' }, { s: String(k), color: Y }], 540, 322, 110);
  text(fmt(thick(k)), 540, 418, { size: 76, color: G, glow: G, glowBlur: 18 });
  if (tt >= E.burj_x) {   // the tip passes the Burj Khalifa
    ctx.save(); ctx.globalAlpha *= fadeOut(tt, E.space_show - .3, .4);
    withPop(tt, E.burj_x, 346, yOf(BURJ) + 50, () => text(fmt(thick(23)) + '  >  ' + BURJ + ' m', 0, 0, { size: 40, color: G, align: 'left', stroke: '#000', strokeW: 10 }), .5);
    ctx.restore();
    ring(TBX + TBW / 2, yN(23), E.burj_x, tt, Y, 80, 1.3, 5);
  }
  if (tt >= E.space_x) {  // ... and the edge of space
    withPop(tt, E.space_x, 346, yOf(SPACE) + 50, () => text(fmt(thick(30)) + '  >  ' + SPACE / 1000 + ' km', 0, 0, { size: 40, color: G, align: 'left', stroke: '#000', strokeW: 10 }), .5);
    ring(TBX + TBW / 2, yN(30), E.space_x, tt, R, 90, 1.4, 5);
  }
}

// ------------------------------------------------------------------ scene 4: linear bars, folds 1..30: slow at first, then it explodes
const LX0 = 60, LP = 31, LBW = 22, LBASE = 1000, LH = 520;
const lh = n => LH * Math.pow(2, n - 30);
const lx = n => LX0 + (n - 1) * LP + LBW / 2;
const lt0 = n => n <= 24 ? E.l_start + (n - 1) * E.l_dt : E.boom0 + (n - 25) * E.boom_dt;
const FLAT_N = Math.max(...[...Array(30).keys()].map(i => i + 1).filter(n => lh(n) < 1));   // last fold whose bar is under one pixel
function leftPair(x, y, label, value, col, size = 46) {
  text(label, x, y, { size, color: '#fff', align: 'left', stroke: '#000', strokeW: 10 });
  text(value, x + measure(label, size), y, { size, color: col, align: 'left', stroke: '#000', strokeW: 10 });
}
function sceneLin(tt) {
  title('SLOW AT FIRST', '#ffffff', E.lin_in + .3, 300, 78, fadeOut(tt, E.title2 - .05, .25));
  title('THEN IT EXPLODES', R, E.title2, 300, 78);
  line(LX0 - 20, LBASE + 2, 1030, LBASE + 2, '#ffffff', 3, 0);
  for (let n = 1; n <= 30; n++) {
    const t0 = lt0(n); if (tt < t0) continue;
    const g = n <= 24 ? ease.out(prog(tt, t0, t0 + .3)) : ease.outBack(prog(tt, t0, t0 + .45)), h = lh(n) * Math.min(g, 1.04);
    const x = lx(n) - LBW / 2, boom = n >= 25;
    if (n === 30 && tt >= E.split) {
      const s = ease.out(prog(tt, E.split, E.split + .5));
      ctx.save(); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 16; ctx.fillRect(x, LBASE - h / 2, LBW, h / 2); ctx.restore();
      ctx.save(); ctx.fillStyle = s > .5 ? Y : G; ctx.shadowColor = Y; ctx.shadowBlur = 24 * s; ctx.fillRect(x, LBASE - h, LBW, h / 2); ctx.restore();
    } else {
      ctx.save(); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = boom ? 18 : 6; ctx.fillRect(x, LBASE - h, LBW, h); ctx.restore();
    }
  }
  // "under one pixel" bracket over the flat start
  const fa = fade(tt, E.flat_note) * fadeOut(tt, E.title2 + .6, .5);
  if (fa > 0) {
    ctx.save(); ctx.globalAlpha *= fa;
    const xa = lx(1) - LBW / 2, xb = lx(FLAT_N) + LBW / 2, yb = LBASE - 50;
    line(xa, yb, xb, yb, '#ffffff', 3, 0); line(xa, yb, xa, yb + 16, '#ffffff', 3, 0); line(xb, yb, xb, yb + 16, '#ffffff', 3, 0);
    text(`folds 1 to ${FLAT_N}: under 1 pixel`, xa, yb - 36, { size: 40, color: '#fff', align: 'left', stroke: '#000', strokeW: 10 });
    ctx.restore();
  }
  // the last fold alone = everything before it
  if (tt >= E.split) {
    withPop(tt, E.split, 70, 555, () => { ctx.fillStyle = Y; ctx.fillRect(0, -17, 34, 34); leftPair(52, 0, 'this fold adds ', fmt(thick(29)), Y); }, .5);
    withPop(tt, E.split + .3, 70, 625, () => { ctx.fillStyle = G; ctx.fillRect(0, -17, 34, 34); leftPair(52, 0, 'stack before: ', fmt(thick(29)), G); }, .5);
    withPop(tt, E.leg2, 70, 700, () => text('exactly the same!', 0, 0, { size: 54, color: Y, align: 'left', glow: Y, glowBlur: 14, stroke: '#000', strokeW: 10 }), .5);
  }
  const la = fade(tt, E.lin_in + .3);
  text('fold 1', LX0, LBASE + 46, { size: 40, color: '#fff', align: 'left', alpha: .85 * la });
  text('fold 30', 1030, LBASE + 46, { size: 40, color: '#fff', align: 'right', alpha: .85 * la });
  text('linear scale', 540, LBASE + 46, { size: 36, color: '#fff', alpha: .5 * la });
}

// ------------------------------------------------------------------ scene 5: folds 40, 41, 42 against the Moon (linear)
const MBASE = 990, MH = 520, MXS = [220, 540, 860], MBW = 200;
const mh = n => MH * thick(n) / thick(42);
const MOON_H = MH * MOON / thick(42), MOON_Y = MBASE - MOON_H;
function sceneMoon(tt) {
  const only = tt >= E.only;
  if (!only) title('42 FOLDS', Y, E.t42, 290, 96);
  else { ctx.save(); ctx.translate(540, 290); const k = 1 + .12 * bump(tt, E.only, 6); ctx.scale(k, k); text('ONLY 42', 0, 0, { size: 104, color: Y, glow: Y, glowBlur: 24 }); ctx.restore(); }
  line(60, MBASE + 2, 1030, MBASE + 2, '#ffffff', 3, 0);
  [40, 41, 42].forEach((n, i) => {
    text('fold ' + n, MXS[i], MBASE + 46, { size: 44, color: n === 42 ? Y : '#fff', alpha: .9 * fade(tt, [E.b40, E.b41, E.b42][i]) });
  });
  // Moon line
  if (tt >= E.moon_line) {
    const a = fade(tt, E.moon_line, .5);
    ctx.save(); ctx.globalAlpha *= a;
    line(40, MOON_Y, 1040, MOON_Y, Y, 3, 6, [14, 10]);
    text('Moon  ', 50, MOON_Y - 36, { size: 44, color: '#fff', align: 'left', stroke: '#000', strokeW: 10 });
    text(sep(MOON / 1000) + ' km', 50 + measure('Moon  ', 44), MOON_Y - 36, { size: 44, color: Y, align: 'left', stroke: '#000', strokeW: 10 });
    icon('moon', 1015, MOON_Y - 44, Y);
    ctx.restore();
  }
  const vals = n => sep(thick(n) / 1000) + ' km';
  // bars 40 and 41
  [[40, E.b40], [41, E.b41]].forEach(([n, t0]) => {
    if (tt < t0) return;
    const h = mh(n) * ease.out(prog(tt, t0, t0 + .45)), x = MXS[n - 40] - MBW / 2;
    ctx.save(); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 14; ctx.fillRect(x, MBASE - h, MBW, h); ctx.restore();
    text(vals(n), MXS[n - 40], MBASE - h - 34, { size: 42, color: '#fff', alpha: fade(tt, t0 + .3, .3), stroke: '#000', strokeW: 10 });
  });
  if (tt >= E.short && tt < E.b42_x + .1) {
    ctx.save(); ctx.globalAlpha *= fadeOut(tt, E.b42_x - .3, .3);
    withPop(tt, E.short, MXS[1], MBASE - mh(41) - 90, () => text('not there yet', 0, 0, { size: 42, color: R, glow: R, glowBlur: 10, stroke: '#000', strokeW: 10 }), .5);
    ctx.restore();
  }
  // bar 42 climbs through the Moon line: green below, yellow above
  if (tt >= E.b42) {
    const p = clamp((tt - E.b42) / E.b42_d), h = mh(42) * p, x = MXS[2] - MBW / 2, over = h > MOON_H;
    ctx.save(); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 14; ctx.fillRect(x, MBASE - Math.min(h, MOON_H), MBW, Math.min(h, MOON_H)); ctx.restore();
    if (over) { ctx.save(); ctx.fillStyle = Y; ctx.shadowColor = Y; ctx.shadowBlur = 26; ctx.fillRect(x, MBASE - h, MBW, h - MOON_H); ctx.restore(); }
    if (tt >= E.b42_x) {
      ring(MXS[2], MOON_Y, E.b42_x, tt, Y, 150, 1.3, 6);
      withPop(tt, E.b42_x + .1, MXS[2], MBASE - mh(42) - 36, () => text(vals(42), 0, 0, { size: 42, color: Y, glow: Y, glowBlur: 12, stroke: '#000', strokeW: 10 }), .5);
      const d = sep((thick(42) - MOON) / 1000);
      withPop(tt, E.b42_x + .3, 50, MOON_Y + 50, () => text('+' + d + ' km past the Moon', 0, 0, { size: 42, color: G, align: 'left', stroke: '#000', strokeW: 10 }), .5);
    }
  }
}

// ------------------------------------------------------------------ scene 6: the conclusion
function sceneEnd(tt) {
  title('EXPONENTIAL GROWTH', Y, E.p5_title, 275, 68);
  // x2 x2 x2 x2 ... x2
  const items = ['×2', '×2', '×2', '×2', '…', '×2'];
  items.forEach((s, i) => {
    const t0 = i < 4 ? E.row0 + i * E.row_dt : i === 4 ? E.row0 + 4 * E.row_dt : E.row0 + 5 * E.row_dt;
    withPop(tt, t0, 540 + (i - 2.5) * 140, 366, () => text(s, 0, 0, { size: 84, color: i === 4 ? '#fff' : Y, glow: i === 4 ? null : Y, glowBlur: 16 }), .45);
  });
  withPop(tt, E.times, 540, 446, () => textRuns([{ s: '42 times', color: '#fff' }, { s: '  =  ', color: '#fff' }, { s: sep(Math.pow(2, 42)), color: G }], 0, 0, 46, MONO), .5);
  // intuition vs reality
  if (tt >= E.intuition) {
    withPop(tt, E.intuition, 540, 575, () => { text('your intuition', 0, 0, { size: 40, color: B }); text('42 × 0.1 mm = ' + (42 * 0.1).toFixed(1) + ' mm', 0, 56, { size: 58, color: '#fff' }); }, .5);
  }
  if (tt >= E.reality) {
    withPop(tt, E.reality, 540, 725, () => {
      text('reality', 0, 0, { size: 40, color: G });
      text('4.4 trillion × 0.1 mm', 0, 54, { size: 50, color: '#fff' });
      text(fmt(thick(42)), 0, 130, { size: 92, color: G, glow: G, glowBlur: 20 });
      text('past the Moon', 0, 198, { size: 48, color: Y });
    }, .5);
  }
  followPill(tt, E.follow, 540, 1052);
}

// ------------------------------------------------------------------ main
function draw(tt) {
  t = tt;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #7', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(tt, [   // each scene fades out while the next one fades in (end = next start + .3), no black gaps
    [scene1, -1, C.p2.start + .2],
    [sceneBars, C.p2.start - .1, E.tw_in + .3],
    [sceneTower, E.tw_in, E.lin_in + .3],
    [sceneLin, E.lin_in, E.s5_in + .3],
    [sceneMoon, E.s5_in, E.s6_in + .3],
    [sceneEnd, E.s6_in, TL.total + 1],
  ], .3);

  drawCaptions(caps, tt, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
