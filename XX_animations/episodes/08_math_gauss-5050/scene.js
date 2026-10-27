// Episode 08 - "Gauss and 5050" (Math Bites #6). Black background, yellow / light green / red / blue.
// Acts: A running-sum ticker (the slow way) | B the class + Gauss' stopwatch | C two staircases fit into a
// 100 x 101 rectangle | D area 10100, half = 5050 | E your turn: 1..1000 -> 500500.
// All numbers come from the sums computed below; event times come from timeline.json (build_audio.py).
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'h1', text: 'Add the numbers from one to one hundred. How long would that take you?' },
  { cue: 'h2', text: 'A teacher gave this task to a class, hoping for a quiet hour. Nine-year-old Gauss answered in seconds.' },
  { cue: 'h3', text: 'His trick: write the numbers twice, the second row backwards. Every column adds up to one hundred one.' },
  { cue: 'h4', text: 'One hundred columns make ten thousand one hundred. That counts everything twice, so take half: five thousand fifty.' },
  { cue: 'h5', text: 'Now you try: one to one thousand. A thousand times one thousand and one, divided by two: five hundred thousand five hundred. Follow for more.' },
]);

// ------------------------------------------------------------------ numbers (everything on screen derives from these)
const SUMS = [0];
for (let i = 1; i <= 1000; i++) SUMS[i] = SUMS[i - 1] + i;              // running sums 1, 3, 6, 10, 15 ...
const S100 = SUMS[100], S1000 = SUMS[1000];
const AREA = 100 * 101, PROD = 1000 * 1001;
if (S100 !== 5050 || S1000 !== 500500 || AREA !== 2 * S100 || PROD !== 2 * S1000) throw new Error('sum check failed');
const fmtT = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

const sm = k => k * k * (3 - 2 * k);
const win2 = (t, a, b, fi = .35, fo = .35) => prog(t, a, a + fi) * (1 - prog(t, b - fo, b));

// text made of parts, each part pops in at its own time; layout is fixed (monospace)
function popRuns(t, parts, cx, y, size, font = MONO, alpha = 1) {
  const w = parts.map(p => measure(p.s, size, 'bold', font));
  let x = cx - w.reduce((a, b) => a + b, 0) / 2;
  parts.forEach((p, i) => {
    if (t >= p.t && alpha > 0) {
      const { k, a } = popIn(t, p.t, .5);
      ctx.save(); ctx.globalAlpha *= a * alpha; ctx.translate(x + w[i] / 2, y); ctx.scale(k, k);
      text(p.s, 0, 0, { size, font, color: p.c, glow: p.c, glowBlur: 14 });
      ctx.restore();
    }
    x += w[i];
  });
}
function clockFace(cx, cy, r, color, minA, hourA) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 9; ctx.shadowColor = color; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * r * .82, cy - Math.cos(a) * r * .82);
    ctx.lineTo(cx + Math.sin(a) * r * .94, cy - Math.cos(a) * r * .94); ctx.stroke();
  }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(hourA) * r * .5, cy - Math.cos(hourA) * r * .5); ctx.stroke();
  ctx.lineWidth = 6; ctx.strokeStyle = Y;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(minA) * r * .8, cy - Math.cos(minA) * r * .8); ctx.stroke();
  ctx.restore();
  dot(cx, cy, 10, '#fff', 0);
}
function person(x, y, r, color, a = 1) {            // head + shoulders, no stickman
  ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y + r * 2.15, r * 1.35, r * 1.0, 0, Math.PI, 0); ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ the task, stays on top through A and B
function task(t) {
  const a = win2(t, -.1, E.task_out, .01, .5);
  if (a > 0) text('1 + 2 + 3 + … + 100', 540, 300, { size: 74, color: Y, glow: Y, glowBlur: 16, alpha: a });
}

// ------------------------------------------------------------------ A: the slow way
function nAt(t) { let n = 0; for (const x of E.tick_times) if (t >= x) n++; return n; }
function sceneA(t) {
  const a = 1 - prog(t, E.a_out, E.a_out + .45);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  const n = nAt(t), S = SUMS[n];
  // last tick: small bump of the big number
  let bump = 0;
  for (const x of E.tick_times) if (t >= x && t < x + .12) bump = Math.max(bump, 1 - (t - x) / .12);
  if (n > 0) text(`${SUMS[n - 1]} + ${n} =`, 540, 440, { size: 70, font: MONO, color: B, glow: B, glowBlur: 10 });
  ctx.save(); ctx.translate(540, 615); ctx.scale(1 + .035 * bump, 1 + .035 * bump);
  text(String(S), 0, 0, { size: 230, font: MONO, color: G, glow: G, glowBlur: 22 });
  ctx.restore();
  // progress bar n / 100
  const bx = 90, bw = 900, by = 800, bh = 38;
  ctx.save(); ctx.strokeStyle = B; ctx.lineWidth = 5; ctx.globalAlpha *= .8; roundRect(bx, by - bh / 2, bw, bh, 19); ctx.stroke(); ctx.restore();
  if (n > 0) { ctx.save(); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 12; roundRect(bx + 4, by - bh / 2 + 4, Math.max(30, (bw - 8) * n / 100), bh - 8, 15); ctx.fill(); ctx.restore(); }
  text('1', bx, by + 62, { size: 46, color: '#fff', align: 'left', alpha: .75 });
  text('100', bx + bw, by + 62, { size: 46, color: '#fff', align: 'right', alpha: .75 });
  text(`${n} of 100`, 540, by + 62, { size: 52, color: '#fff', font: MONO });
  // stopwatch: one number per second
  const cy = 985, wa = 1;
  ctx.save(); ctx.translate(325, cy);
  ctx.strokeStyle = B; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, 46, 0, 7); ctx.stroke();
  ctx.lineCap = 'round'; ctx.strokeStyle = Y; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(rad(n * 6)) * 34, -Math.cos(rad(n * 6)) * 34); ctx.stroke();
  ctx.restore();
  text(fmtT(n), 395, cy, { size: 120, font: MONO, color: B, glow: B, glowBlur: 12, align: 'left', alpha: wa });
  const L = E.lab100;
  const slow = 1 - prog(t, L - .25, L);
  if (slow > 0) text('at 1 number per second', 540, 1075, { size: 46, color: '#fff', alpha: .85 * slow });
  if (t >= L + .12) withPop(t, L + .12, 540, 1075, () => text(`all 100 numbers: ${Math.floor(100 / 60)} min ${100 % 60} s`, 0, 0, { size: 52, color: R, glow: R, glowBlur: 12 }), .5);
  ctx.restore();
}

// ------------------------------------------------------------------ B1: the class, B2: Gauss' stopwatch
function sceneB1(t) {
  const a = win2(t, E.b1_in, E.b1_out, .4, .45);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  // teacher
  withPop(t, E.teacher, 775, 430, () => { person(0, 0, 40, Y); }, .6);
  if (t >= E.teacher) text('teacher', 775, 572, { size: 46, color: Y, alpha: ease.out(prog(t, E.teacher + .2, E.teacher + .6)) });
  // pupils 4 x 4
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const i = r * 4 + c, t0 = E.pupils0 + i * .08;
    if (t < t0) continue;
    const x = 640 + 90 * c, y = 640 + 105 * r, { k, a: pa } = popIn(t, t0, .45);
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); person(0, 0, 26, B, pa); ctx.restore();
  }
  if (t >= E.pupils0 + .8) text('class', 775, 1075, { size: 46, color: B, alpha: ease.out(prog(t, E.pupils0 + .8, E.pupils0 + 1.2)) });
  // clock sweeps one hour
  const k = ease.inOut(prog(t, E.clock0, E.clock1));
  const ca = ease.out(prog(t, E.b1_in + .2, E.b1_in + .8));
  ctx.save(); ctx.globalAlpha *= ca; clockFace(250, 660, 140, B, rad(360 * k), rad(30 * k)); ctx.restore();
  if (t >= E.hour_lab) withPop(t, E.hour_lab, 250, 880, () => text('1 hour', 0, 0, { size: 70, color: G, glow: G, glowBlur: 14 }), .5);
  ctx.restore();
}
function sceneB2(t) {
  const a = win2(t, E.b2_in, E.b2_out, .4, .45);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  text('GAUSS, age 9', 540, 410, { size: 66, color: G, glow: G, glowBlur: 14, alpha: ease.out(prog(t, E.gauss, E.gauss + .4)) });
  // stopwatch with a 10 s dial
  const cx = 540, cy = 655, R0 = 150;
  const run = prog(t, E.sw0, E.sw1), sec = 3 * ease.out(run);
  ctx.save();
  ctx.strokeStyle = B; ctx.lineWidth = 10; ctx.shadowColor = B; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(cx, cy, R0, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
  roundRect(cx - 28, cy - R0 - 40, 56, 28, 8); ctx.fillStyle = B; ctx.fill();
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const an = rad(i * 36);
    ctx.beginPath(); ctx.moveTo(cx + Math.sin(an) * R0 * .82, cy - Math.cos(an) * R0 * .82);
    ctx.lineTo(cx + Math.sin(an) * R0 * .94, cy - Math.cos(an) * R0 * .94); ctx.stroke();
  }
  const ha = rad(sec * 36);
  ctx.strokeStyle = Y; ctx.lineWidth = 8; ctx.shadowColor = Y; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(ha) * R0 * .8, cy - Math.cos(ha) * R0 * .8); ctx.stroke();
  ctx.restore();
  dot(cx, cy, 11, Y, 0);
  ring(cx, cy, E.sw1, t, G, 240, 1.0);
  if (t < E.sw0) text('0.0 s', 540, 868, { size: 112, font: MONO, color: B, alpha: ease.out(prog(t, E.gauss, E.gauss + .4)) });
  else if (t < E.sw1) text(sec.toFixed(1) + ' s', 540, 868, { size: 112, font: MONO, color: B });
  else withPop(t, E.sw1, 540, 868, () => text('3 s', 0, 0, { size: 124, font: MONO, color: G, glow: G, glowBlur: 18 }), .5);
  if (t >= E.ans) withPop(t, E.ans, 540, 1015, () => textRuns([{ s: 'answer: ', color: '#fff' }, { s: '?', color: Y }], 0, 0, 90), .6);
  ctx.restore();
}

// ------------------------------------------------------------------ C/D: the two staircases and the rectangle
const PX = 7, BW = 6, X0 = 190, YB1 = 700;
function geom(t) {
  const m = sm(prog(t, E.stretch0, E.stretch1));
  return { u: lerp(3.5, 6.5, m), yb2: lerp(1090, 1085, m) };
}
function stairs(t) {
  const { u, yb2 } = geom(t);
  const fade = 1 - prog(t, E.rect_out, E.rect_out + .5);
  if (fade <= 0 || t < E.st0) return;
  const fl = sm(prog(t, E.flip0, E.flip1));
  const bluA = 1 - .88 * sm(prog(t, E.half, E.half + .6));
  ctx.save(); ctx.globalAlpha *= fade;
  // blue copy: first ascending (a second copy of the first row), then mirrored to run backwards
  ctx.fillStyle = B;
  for (let n = 1; n <= 100; n++) {
    const rise = ease.out(prog(t, E.bl0 + .005 * n, E.bl0 + .005 * n + .4));
    if (rise <= 0) continue;
    const idx = lerp(n, 101 - n, fl), h = n * u * rise, x = X0 + (idx - 1) * PX;
    ctx.globalAlpha = fade * bluA * (fl > 0 && fl < 1 ? .8 : 1);
    ctx.fillRect(x, yb2 - h, BW, h);
  }
  // yellow first row; later every column drops onto its blue partner (101 - j)
  ctx.fillStyle = Y;
  const kdList = [];
  for (let j = 1; j <= 100; j++) {
    const rise = ease.out(prog(t, E.st0 + .006 * j, E.st0 + .006 * j + .4));
    if (rise <= 0) { kdList.push(0); continue; }
    const kd = sm(prog(t, E.drop0 + .003 * j, E.drop0 + .003 * j + .45)); kdList.push(kd);
    const target = yb2 - (101 - j) * u, bottom = lerp(YB1, target, kd), h = j * u * rise;
    ctx.globalAlpha = fade;
    ctx.fillRect(X0 + (j - 1) * PX, bottom - h, BW, h);
  }
  // green sweep: every column adds up to 101
  if (t >= E.sweep0 && t < E.sweep1 + .8) {
    const c = 100 * prog(t, E.sweep0, E.sweep1), top = yb2 - 101 * u;
    ctx.fillStyle = G;
    for (let j = 1; j <= 100; j++) {
      const w = clamp(1 - Math.abs(c - j) / 7) * kdList[j - 1] * (1 - prog(t, E.sweep1, E.sweep1 + .8));
      if (w <= 0) continue;
      ctx.globalAlpha = fade * .75 * w; ctx.fillRect(X0 + (j - 1) * PX, top, BW, yb2 - top);
    }
  }
  ctx.restore();
}
function brackets(t) {
  const { u, yb2 } = geom(t), top = yb2 - 101 * u;
  const fade = (1 - prog(t, E.rect_out, E.rect_out + .5)) * (1 - prog(t, E.half + .3, E.half + .9) * .0);
  if (fade <= 0) return;
  ctx.save(); ctx.globalAlpha *= fade;
  const a1 = ease.out(prog(t, E.br_top, E.br_top + .5));
  if (a1 > 0) {
    line(X0, 408, X0 + 700 * a1, 408, G, 6, 10);
    line(X0, 396, X0, 420, G, 6, 10); if (a1 > .98) line(X0 + 700, 396, X0 + 700, 420, G, 6, 10);
    withPop(t, E.br_top, 540, 366, () => text('100', 0, 0, { size: 54, font: MONO, color: G, glow: G, glowBlur: 12 }), .5);
  }
  const a2 = ease.out(prog(t, E.br_side, E.br_side + .5));
  if (a2 > 0) {
    const bx = X0 + 700 + 18, bot = yb2;
    line(bx, bot, bx, bot - (bot - top) * a2, B, 6, 10);
    line(bx - 12, bot, bx + 12, bot, B, 6, 10); if (a2 > .98) line(bx - 12, top, bx + 12, top, B, 6, 10);
    withPop(t, E.br_side, 975, (top + bot) / 2, () => text('101', 0, 0, { size: 54, font: MONO, color: B, glow: B, glowBlur: 12 }), .5);
  }
  ctx.restore();
}
function sceneC(t) {
  // headings
  const h1 = win2(t, E.head, E.drop0 + .1, .4, .4);
  if (h1 > 0) text('GAUSS\'S TRICK', 540, 290, { size: 84, color: Y, glow: Y, glowBlur: 16, alpha: h1 });
  const h2 = win2(t, E.drop0 + .3, E.c_out, .4, .5);
  if (h2 > 0) text('EVERY COLUMN', 540, 290, { size: 84, color: G, glow: G, glowBlur: 16, alpha: h2 });
  // row labels
  const wi = win2(t, E.st0 + .3, E.flip0 + .3, .4, .3);
  if (wi > 0) text('1, 2, 3, … 100', X0, 425, { size: 50, font: MONO, color: Y, align: 'left', alpha: wi });
  const l1 = win2(t, E.bl0 + .4, E.flip0 + .4, .4, .3);
  if (l1 > 0) text('1, 2, 3, … 100', X0, 800, { size: 50, font: MONO, color: B, align: 'left', alpha: l1 });
  const l2 = win2(t, E.flip0 + .4, E.drop0 + .1, .4, .3);
  if (l2 > 0) text('100, 99, … 1', X0 + 700, 800, { size: 50, font: MONO, color: B, align: 'right', alpha: l2 });
  // sample columns during the sweep
  if (t >= E.sweep0 && t < E.c_out) {
    const ks = E.samples, i = Math.min(ks.length - 1, Math.floor(prog(t, E.sweep0, E.sweep1) * ks.length));
    const k = ks[i], o = 1 - prog(t, E.c_out - .4, E.c_out);
    textRuns([{ s: `${k} + ${101 - k} = `, color: '#fff' }, { s: String(k + (101 - k)), color: G }], 540, 440, 62, MONO, { alpha: o });
  }
  if (t >= E.big101 && t < E.c_out) {
    const o = 1 - prog(t, E.c_out - .4, E.c_out);
    ctx.save(); ctx.globalAlpha *= o;
    withPop(t, E.big101, 540, 615, () => text(String(101), 0, 0, { size: 230, font: MONO, color: G, glow: G, glowBlur: 26 }), .6);
    ring(540, 615, E.big101, t, G, 150, 1.0);
    ctx.restore();
  }
}
function sceneD(t) {
  const fade = 1 - prog(t, E.rect_out, E.rect_out + .5);
  if (fade <= 0 || t < E.br_top) return;
  ctx.save(); ctx.globalAlpha *= fade;
  // heading: 100 x 101 = 10100  ->  2 x sum = 10100  ->  10100 / 2
  const p1 = win2(t, E.br_top, E.twice_head, .01, .25);
  if (p1 > 0) popRuns(t, [
    { s: '100', c: G, t: E.br_top }, { s: ' × ', c: '#fff', t: E.br_top + .3 },
    { s: '101', c: B, t: E.br_side }, { s: ` = ${AREA}`, c: Y, t: E.area }], 540, 290, 72, MONO, p1);
  const p2 = win2(t, E.twice_head, E.half_head, .3, .25);
  if (p2 > 0) popRuns(t, [{ s: '2', c: Y, t: 0 }, { s: ' × ', c: '#fff', t: 0 }, { s: 'sum', c: G, t: 0 }, { s: ` = ${AREA}`, c: Y, t: 0 }], 540, 290, 72, MONO, p2);
  const p3 = win2(t, E.half_head, E.rect_out, .3, .5);
  if (p3 > 0) popRuns(t, [{ s: String(AREA), c: Y, t: 0 }, { s: ' ÷ 2', c: G, t: 0 }], 540, 290, 72, MONO, p3);
  // the two copies of the sum
  const tw = { size: 44, font: MONO, color: '#fff', stroke: '#000', strokeW: 10 };
  const la = 1 - prog(t, E.half, E.half + .5);
  if (t >= E.lab1) withPop(t, E.lab1, 640, 560, () => text('1 + 2 + … + 100', 0, 0, tw), .5);
  if (t >= E.lab2 && la > 0) { ctx.save(); ctx.globalAlpha *= la; withPop(t, E.lab2, 420, 985, () => text('100 + … + 2 + 1', 0, 0, tw), .5); ctx.restore(); }
  // the answer, counted up inside the half that was thrown away
  if (t >= E.res) {
    const v = Math.round(S100 * ease.out(prog(t, E.res, E.res + .7)));
    const o = 1 - prog(t, E.res_out, E.res_out + .4);
    ctx.save(); ctx.globalAlpha *= o;
    const pop = 1 + .06 * Math.sin(Math.PI * prog(t, E.res + .7, E.res + 1.1));
    ctx.translate(385, 965); ctx.scale(pop, pop);
    text(String(v), 0, 0, { size: 170, font: MONO, color: Y, glow: Y, glowBlur: 28 });
    ctx.restore();
    ring(385, 965, E.res + .7, t, Y, 260, 1.1);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ E: your turn
function sceneE(t) {
  if (t < E.turn) return;
  const o = ease.out(prog(t, E.turn, E.turn + .4));
  ctx.save(); ctx.globalAlpha *= o;
  withPop(t, E.turn, 540, 290, () => text('YOUR TURN', 0, 0, { size: 88, color: G, glow: G, glowBlur: 18 }), .5);
  ctx.restore();
  if (t >= E.task) withPop(t, E.task, 540, 410, () => text('1 + 2 + … + 1000', 0, 0, { size: 72, color: Y, glow: Y, glowBlur: 14 }), .5);
  // countdown 3 - 2 - 1
  for (let i = 0; i < 3; i++) {
    const a = E.cd0 + i * E.cd_dt, b = a + E.cd_dt;
    if (t < a || t >= b) continue;
    const k = (t - a) / E.cd_dt, fadeEnd = i === 2 ? 1 - prog(t, b - .2, b) : 1;
    ctx.save(); ctx.globalAlpha *= clamp(k * 8) * fadeEnd;
    ctx.translate(540, 740); const s = lerp(1.15, 1, ease.out(clamp(k * 4))); ctx.scale(s, s);
    ctx.strokeStyle = B; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.shadowColor = B; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(0, 0, 160, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (1 - k)); ctx.stroke(); ctx.shadowBlur = 0;
    text(String(3 - i), 0, 8, { size: 260, font: MONO, color: Y, glow: Y, glowBlur: 22 });
    ctx.restore();
  }
  // the formula: 1000 x 1001 = 1001000, / 2 = 500500
  popRuns(t, [{ s: '1000', c: G, t: E.f1000 }, { s: ' × ', c: '#fff', t: E.fx }, { s: '1001', c: B, t: E.f1001 }], 540, 540, 112);
  popRuns(t, [{ s: `${PROD} `, c: '#fff', t: E.fprod }, { s: '÷ 2 =', c: G, t: E.fdiv }], 540, 660, 76);
  if (t >= E.fres) {
    const v = Math.round(S1000 * ease.out(prog(t, E.fres, E.fres + 1.3)));
    const pop = 1 + .05 * Math.sin(Math.PI * prog(t, E.fres + 1.3, E.fres + 1.7));
    ctx.save(); ctx.translate(540, 840); ctx.scale(pop, pop);
    text(String(v), 0, 0, { size: 200, font: MONO, color: Y, glow: Y, glowBlur: 30 });
    ctx.restore();
    ring(540, 840, E.fres + 1.3, t, Y, 300, 1.2);
  }
  followPill(t, E.follow, 540, 1040);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #6', 540, 146, { size: 30, color: Y, alpha: .75 });
  task(t);
  sceneA(t);
  sceneB1(t);
  sceneB2(t);
  stairs(t);
  brackets(t);
  sceneC(t);
  sceneD(t);
  sceneE(t);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
