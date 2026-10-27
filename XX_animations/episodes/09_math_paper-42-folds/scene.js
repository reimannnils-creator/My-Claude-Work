// Episode 09 - "42 folds" (Math Bites #7). Black background, yellow / light green / red / blue.
// thickness(n) = 0.1 mm * 2^n, drawn on a logarithmic axis: every fold adds the same height (log10 2 = 0.301 decades).
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'p1', text: 'Take a sheet of paper, one tenth of a millimeter thick. Fold it in half. Again. And again.' },
  { cue: 'p2', text: 'Every fold doubles the thickness. Seven folds: a thick notebook. Ten: as wide as your hand. Twenty-three: taller than the tallest building in the world.' },
  { cue: 'p3', text: 'Thirty folds: you are in space. And forty-two folds? Farther than the Moon.' },
  { cue: 'p4', text: 'Forty-two. The answer to life, the universe, and everything.' },
  { cue: 'p5', text: 'In real life, nobody can fold paper more than about twelve times. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths (every number on screen comes from here)
const T0 = 1e-4;                                    // 0.1 mm in metres
const thick = n => T0 * Math.pow(2, n);             // metres after n folds
const LOG2 = Math.log10(2);
const sep = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function fmt(m) {                                   // automatic unit: mm, cm, m, km, thousand km
  const mm = m * 1000;
  if (mm < 100) return mm.toFixed(1) + ' mm';
  if (mm < 1000) return (mm / 10).toFixed(1) + ' cm';
  if (m < 1000) return m.toFixed(1) + ' m';
  const km = m / 1000;
  if (km < 1000) return km.toFixed(1) + ' km';
  if (km < 100000) return sep(km) + ' km';
  return (km / 1000).toFixed(1) + ' thousand km';
}
const BURJ = 828, KARMAN = 100e3, MOON = 384400e3;  // metres

// vertical log axis: y(1e-4 m) = Y0, DEC pixels per decade
const Y0 = 1065, DEC = (1065 - 500) / 12.8, AX = 200, BX = 212, BW = 50;
const yOf = m => Y0 - (Math.log10(m) + 4) * DEC;
const yN = n => Y0 - n * LOG2 * DEC;                // same thing for n folds (continuous)

// fold counter: piecewise linear through the narration anchors (reaches 7 / 10 / 23 / 30 / 42 as the number is spoken)
const ANCH = [
  [E.ax_in, 3], [E.dbl_end, 6], [E.n7 - .15, 6], [E.n7_end, 7],
  [E.n10 - .75, 7], [E.n10_end, 10],
  [E.n23 - .5, 10], [E.n23_end, 23],
  [E.p3_start + .1, 23], [E.n30_end, 30],
  [E.n42_start, 30], [E.n42_end, 42],
];
function foldsAt(t) {
  if (t <= ANCH[0][0]) return ANCH[0][1];
  for (let i = 1; i < ANCH.length; i++) if (t <= ANCH[i][0]) return lerp(ANCH[i - 1][1], ANCH[i][1], prog(t, ANCH[i - 1][0], ANCH[i][0]));
  return ANCH[ANCH.length - 1][1];
}

// ------------------------------------------------------------------ scene 1: the sheet, folded in half three times (side view, thickness exaggerated)
const SH_L = 720, SH_H = 18, GROUND = 840;
function paperBlock(w, layers) {                    // white layers with thin dark gaps, drawn at (0,0) .. (w, layers*SH_H)
  ctx.fillStyle = '#f4f4f4'; ctx.fillRect(0, 0, w, layers * SH_H);
  ctx.fillStyle = '#000';
  for (let i = 1; i < layers; i++) ctx.fillRect(0, i * SH_H - 1, w, 2);
}
function scene1(t) {
  const ft = [E.fold1, E.fold2, E.fold3], d = E.fold_dur;
  let j = 0, p = 0;
  for (let i = 0; i < 3; i++) { if (t >= ft[i] + d) j = i + 1; else { if (t >= ft[i]) { j = i; p = (t - ft[i]) / d; } break; } }
  const len = SH_L / Math.pow(2, j), layers = Math.pow(2, j), hk = SH_H * layers, xl = 540 - len / 2;
  const phi = Math.PI * ease.inOut(clamp(p / .7)), shift = p > .7 ? len / 4 * ease.inOut((p - .7) / .3) : 0;
  text('42 FOLDS', 540, 300, { size: 128, color: Y, glow: Y, glowBlur: 22 });
  text('of a 0.1 mm sheet of paper', 540, 392, { size: 42, color: '#fff', alpha: .85 });
  line(100, GROUND + 3, 980, GROUND + 3, '#ffffff', 3, 0); ctx.save(); ctx.restore();
  ctx.save(); ctx.translate(shift, 0);
  ctx.save(); ctx.translate(xl, GROUND - hk); paperBlock(len / 2, layers); ctx.restore();           // the half that stays
  ctx.save(); ctx.translate(xl + len / 2, GROUND - hk); ctx.rotate(-phi); paperBlock(len / 2, layers); ctx.restore();   // the half that folds over
  if (p > 0 || j > 0) line(xl + len / 2, GROUND - hk, xl + len / 2, GROUND, Y, 3, 8);                                 // the crease
  ctx.restore();
  // thickness label (exaggerated drawing: the real sheet is 0.1 mm)
  const a = ease.out(prog(t, E.tenth, E.tenth + .7));
  const th = fmt(thick(j + (p >= 1 ? 1 : 0)));
  text('thickness', 540, GROUND + 66, { size: 34, color: '#fff', alpha: .8 * a });
  text(th, 540, GROUND + 128, { size: 78, color: G, glow: G, glowBlur: 16, alpha: a });
  text('(drawing not to scale)', 540, GROUND + 182, { size: 26, color: '#fff', alpha: .45 * a });
}

// ------------------------------------------------------------------ the log axis scene (p2, p3, p5)
const DECADES = ['0.1 mm', '1 mm', '1 cm', '10 cm', '1 m', '10 m', '100 m', '1 km', '10 km', '100 km', '1 000 km', '10 000 km', '100 000 km'];
function axis(alpha) {
  ctx.save(); ctx.globalAlpha *= alpha;
  line(AX, Y0 + 6, AX, 500, '#ffffff', 3, 0);
  DECADES.forEach((s, i) => {
    const y = Y0 - i * DEC;
    line(AX - 10, y, AX, y, '#ffffff', 3, 0);
    text(s, AX - 16, y, { size: 24, color: '#fff', align: 'right', alpha: .8 });
  });
  ctx.restore();
}
function bar(n) {
  const yt = yN(n);
  ctx.save(); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 22;
  ctx.fillRect(BX, yt, BW, Y0 - yt + 4); ctx.restore();
  dot(BX + BW / 2, yt, 11, Y, 22);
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
// reference markers: height from real values (see verify_numbers.py), label = name + value
const MARKS = [
  { key: 'notebook', m: thick(7), name: 'notebook', col: B, t0: E.notebook, icon: 'notebook', iy: 0 },
  { key: 'hand', m: thick(10), name: 'hand', col: B, t0: E.hand, icon: 'hand', iy: 0 },
  { key: 'burj', m: BURJ, name: 'Burj Khalifa', col: B, t0: E.burj, icon: 'tower', iy: 0, exact: '828 m' },
  { key: 'space', m: KARMAN, name: 'edge of space', col: R, t0: E.space, icon: 'space', iy: 0, exact: '100 km' },
  { key: 'moon', m: MOON, name: 'Moon', col: Y, t0: E.moon_show, icon: 'moon', iy: 0, exact: sep(384400) + ' km' },
];
function marker(mk, t, alpha = 1) {
  if (t < mk.t0) return;
  const a = ease.out(prog(t, mk.t0, mk.t0 + .6)) * alpha, y = yOf(mk.m);
  ctx.save(); ctx.globalAlpha *= a;
  line(BX + BW, y, 1040, y, mk.col, 2, 0, [10, 10]);   // level line across the screen
  line(BX + BW, y, 334, y, mk.col, 4, 8);
  text(mk.name + '  ', 346, y, { size: 30, color: '#fff', align: 'left', stroke: '#000', strokeW: 10 });
  const w = measure(mk.name + '  ', 30);
  text(mk.exact || fmt(mk.m), 346 + w, y, { size: 30, color: mk.col, align: 'left', stroke: '#000', strokeW: 10 });
  icon(mk.icon, 985, y - (mk.icon === 'tower' ? 4 : 0), mk.col);
  ctx.restore();
}
function readout(n) {
  const k = Math.floor(n + 1e-6), m = thick(k);
  textRuns([{ s: 'fold ', color: '#fff' }, { s: String(k), color: Y }], 540, 322, 110);
  text(fmt(m), 540, 424, { size: 74, color: G, glow: G, glowBlur: 18 });
  if (m / 1000 >= 100000) text('= ' + sep(m / 1000) + ' km', 540, 474, { size: 32, color: '#fff', alpha: .85, font: MONO });
  return k;
}

function scene2(t) {   // p2 + p3: the counter races, references appear
  const a = ease.out(prog(t, E.ax_in, E.ax_in + .6));
  axis(a);
  const n = foldsAt(t);
  ctx.save(); ctx.globalAlpha *= a; bar(n); readout(n); ctx.restore();
  const dbl = ease.out(prog(t, E.dbl - .2, E.dbl + .4)) * (1 - prog(t, E.n7 - .1, E.n7 + .3));
  if (dbl > 0) { text('× 2', 700, 610, { size: 120, color: Y, glow: Y, glowBlur: 20, alpha: dbl }); text('every fold', 700, 690, { size: 44, color: '#fff', alpha: dbl }); }
  MARKS.forEach(mk => marker(mk, t));
  if (t >= E.moon) {   // the tip passes the Moon line by 55,405 km (about 2.6 px on this log axis)
    const al = ease.out(prog(t, E.moon, E.moon + .7));
    text('+' + sep(thick(42) / 1000 - MOON / 1000) + ' km farther', 346, yOf(MOON) + 44, { size: 32, color: G, glow: G, glowBlur: 10, align: 'left', alpha: al, stroke: '#000', strokeW: 10 });
    ring(BX + BW / 2, yN(42), E.moon, t, Y, 70, 1.4, 5);
  }
  if (t >= E.space && t < E.moon_show) ring(BX + BW / 2, yN(30), E.space, t, R, 60, 1.2, 5);
}

// ------------------------------------------------------------------ scene 4: the joke
function scene4(t) {
  withPop(t, E.forty2 - .05, 540, 600, () => text('42', 0, 0, { size: 460, color: Y, glow: Y, glowBlur: 36 }), .9);
  text('the answer to life,', 540, 880, { size: 56, color: '#fff', alpha: ease.out(prog(t, E.answer, E.answer + .5)) });
  text('the universe, and everything', 540, 950, { size: 56, color: '#fff', alpha: ease.out(prog(t, E.universe, E.universe + .5)) });
  const s = ease.out(prog(t, E.source, E.source + .8));
  text('Douglas Adams, The Hitchhiker\'s Guide to the Galaxy', 540, 1035, { size: 28, color: B, alpha: .9 * s });
}

// ------------------------------------------------------------------ scene 5: reality check
function scene5(t) {
  const k = ease.inOut(prog(t, E.drop, E.drop + 1.0)), n = lerp(42, 12, k);
  axis(1);
  bar(n); readout(n);
  marker({ ...MARKS[4], t0: -9 }, t, .45 * (1 - k * .4));
  const a = ease.out(prog(t, E.twelve, E.twelve + .7));
  const y = yOf(thick(12));
  if (a > 0) {
    ctx.save(); ctx.globalAlpha *= a;
    line(BX + BW, y, 334, y, Y, 4, 8);
    text('record: 12 folds', 346, y - 18, { size: 34, color: Y, glow: Y, glowBlur: 10, align: 'left', stroke: '#000', strokeW: 10 });
    text('Britney Gallivan, 2002', 346, y + 24, { size: 28, color: '#fff', align: 'left', alpha: .85, stroke: '#000', strokeW: 10 });
    ctx.restore();
  }
  text('in real life', 700, 610, { size: 64, color: R, glow: R, glowBlur: 14, alpha: ease.out(prog(t, E.drop, E.drop + .6)) });
  followPill(t, E.follow, 640, 1075);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #7', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [   // each scene fades out while the next one fades in (end = next start + .5), no black gaps
    [scene1, -1, C.p2.start + .4],
    [scene2, C.p2.start - .1, C.p4.start + .4],
    [scene4, C.p4.start - .1, C.p5.start + .4],
    [scene5, C.p5.start - .1, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
