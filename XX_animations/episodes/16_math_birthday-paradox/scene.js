// Episode 16 - "The birthday paradox" (Math Bites #9). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the 23 birthdays (seeded random), the 253 pairs, the probability curve
// P(n) = 1 - 365!/((365-n)! 365^n) and the pair counts C(n,2).
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'b1', text: 'How many people must be in a room, before two of them probably share a birthday?' },
  { cue: 'b2', text: 'Not three hundred sixty-five. Not even one hundred eighty-three. Only twenty-three.' },
  { cue: 'b3', text: 'It is not about people, it is about pairs. Twenty-three people form two hundred fifty-three pairs, and every pair is a chance.' },
  { cue: 'b4', text: 'With twenty-three people, the chance is fifty point seven percent. With fifty, ninety-seven percent. With seventy, ninety-nine point nine.' },
  { cue: 'b5', text: 'Our intuition counts people. Probability counts pairs. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths (all computed here)
const probMatch = n => { let q = 1; for (let i = 0; i < n; i++) q *= (365 - i) / 365; return 1 - q; };
const pairsOf = n => n * (n - 1) / 2;
const MONTHS = [['JAN', 31], ['FEB', 28], ['MAR', 31], ['APR', 30], ['MAY', 31], ['JUN', 30], ['JUL', 31], ['AUG', 31], ['SEP', 30], ['OCT', 31], ['NOV', 30], ['DEC', 31]];
const dayName = d => { let m = 0; while (d >= MONTHS[m][1]) { d -= MONTHS[m][1]; m++; } return MONTHS[m][0] + ' ' + (d + 1); };
const hue = d => `hsl(${(d / 365 * 320).toFixed(1)},88%,62%)`;
// 23 random birthdays with exactly one matching pair, found late (so the first twelve people are all different)
const PEOPLE = (() => {
  for (let seed = 1; seed < 100000; seed++) {
    const r = rng(seed), b = []; for (let i = 0; i < 23; i++) b.push(Math.floor(r() * 365));
    const pairs = []; for (let i = 0; i < 23; i++) for (let j = i + 1; j < 23; j++) if (b[i] === b[j]) pairs.push([i, j]);
    if (pairs.length === 1 && pairs[0][1] >= 17) return { seed, b, pair: pairs[0] };
  }
})();
const N_PAIRS = pairsOf(23);
console.assert(N_PAIRS === 253 && Math.abs(probMatch(23) - .5073) < 1e-3);

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .6) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 300, { size: 70, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }

// ------------------------------------------------------------------ scene A: people in a room, birthdays on a 365-day bar
const SPEC = { x0: 150, x1: 930, y: 915 };
const specX = d => SPEC.x0 + d / 364 * (SPEC.x1 - SPEC.x0);
function sceneA(t) {
  header(t, 'SAME BIRTHDAY?', Y, -1, 99);
  ctx.save(); ctx.strokeStyle = B; ctx.lineWidth = 6; ctx.shadowColor = B; ctx.shadowBlur = 12; ctx.fillStyle = 'rgba(62,166,255,.07)';
  roundRect(110, 385, 860, 330, 30); ctx.fill(); ctx.stroke(); ctx.restore();
  let n = 0;
  for (let k = 0; k < E.n_people; k++) {
    const t0 = E.people0 + k * E.people_dt; if (t < t0) continue; n++;
    const x = 215 + 130 * (k % 6) + (k % 2 ? 12 : -12), y = 480 + 135 * Math.floor(k / 6);
    withPop(t, t0, x, y, () => dot(0, 0, 36, hue(PEOPLE.b[k]), 14), .45);
    const ta = t0 + .35;                                       // the birthday tick on the bar
    if (t >= ta) { const a = show(t, ta, .4); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = hue(PEOPLE.b[k]); ctx.fillRect(specX(PEOPLE.b[k]) - 4, SPEC.y - 34, 8, 68); ctx.restore(); }
  }
  // the bar of 365 days (colour = birthday)
  const g = ctx.createLinearGradient(SPEC.x0, 0, SPEC.x1, 0); for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `hsl(${(i / 12 * 320)},88%,55%)`);
  ctx.save(); ctx.globalAlpha *= .5; ctx.fillStyle = g; ctx.fillRect(SPEC.x0, SPEC.y - 12, SPEC.x1 - SPEC.x0, 24); ctx.restore();
  text('JAN 1', SPEC.x0, SPEC.y + 62, { size: 32, color: '#fff', alpha: .7, align: 'left', font: MONO });
  text('DEC 31', SPEC.x1, SPEC.y + 62, { size: 32, color: '#fff', alpha: .7, align: 'right', font: MONO });
  text('365 possible birthdays', 540, SPEC.y + 62, { size: 34, color: '#fff', alpha: .85 });
  text(`${n} ${n === 1 ? 'person' : 'people'}`, 540, 800, { size: 64, color: '#fff', font: MONO });
}

// ------------------------------------------------------------------ scene B: 365? 183? only 23
function sceneB(t) {
  header(t, 'HOW MANY?', Y, 0, 99);
  const item = (s, y, size, col, t0, ts) => {
    if (t < t0) return;
    const struck = ts !== undefined && t >= ts;
    withPop(t, t0, 540, y, () => {
      text(s, 0, 0, { size, color: struck ? '#777' : col, glow: struck ? null : col, glowBlur: 20, font: MONO });
      if (struck) { const w = measure(s, size, 'bold', MONO) + 60, k = ease.out(prog(t, ts, ts + .25)); line(-w / 2, 0, -w / 2 + w * k, 0, R, 14, 16); }
    }, .5);
  };
  item('365', 500, 200, '#fff', E.n365, E.strike1);
  item('183', 710, 200, '#fff', E.n183, E.strike2);
  if (t >= E.n23) {
    withPop(t, E.n23, 540, 960, () => text('23', 0, 0, { size: 300, color: Y, glow: Y, glowBlur: 40, font: MONO }), .7);
    ring(540, 960, E.n23, t, Y, 330, 1.2, 8);
  }
}

// ------------------------------------------------------------------ scene C: 23 people, 253 pairs
const CC = { x: 540, y: 640, R: 270 };
const posC = i => [CC.x + CC.R * Math.cos(-Math.PI / 2 + i * 2 * Math.PI / 23), CC.y + CC.R * Math.sin(-Math.PI / 2 + i * 2 * Math.PI / 23)];
const ALL_PAIRS = []; for (let i = 0; i < 23; i++) for (let j = i + 1; j < 23; j++) ALL_PAIRS.push([i, j]);
function sceneC(t) {
  header(t, 'PAIRS', B, E.circle - .1, 99);
  const k = ease.inOut(prog(t, E.pairs0, E.pairs1)), shown = Math.round(N_PAIRS * k);
  ctx.save(); ctx.strokeStyle = 'rgba(62,166,255,.28)'; ctx.lineWidth = 2.5; ctx.beginPath();
  for (let p = 0; p < shown; p++) { const [i, j] = ALL_PAIRS[p], a = posC(i), b = posC(j); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke(); ctx.restore();
  const mt = t >= E.match, [mi, mj] = PEOPLE.pair;
  if (mt) {                                                    // the one real match in this room
    const a = posC(mi), b = posC(mj), pulse = .6 + .4 * Math.sin((t - E.match) * 7);
    line(a[0], a[1], b[0], b[1], Y, 8, 22 * pulse + 6);
    ring(a[0], a[1], E.match, t, Y, 70, 1, 5); ring(b[0], b[1], E.match, t, Y, 70, 1, 5);
  }
  for (let i = 0; i < 23; i++) {
    const t0 = E.circle + i * .09; if (t < t0) continue; const [x, y] = posC(i);
    const big = mt && (i === mi || i === mj);
    withPop(t, t0, x, y, () => dot(0, 0, big ? 30 : 22, hue(PEOPLE.b[i]), big ? 22 : 10), .4);
  }
  if (t >= E.circle + 1.2) text('23 people', 540, 975, { size: 48, color: '#fff', alpha: .9 });
  if (t >= E.pairs0 - .1) text(`${shown} pairs`, 540, 1040, { size: 72, color: shown === N_PAIRS ? G : B, glow: shown === N_PAIRS ? G : B, glowBlur: 16, font: MONO });
  if (mt) withPop(t, E.match, 540, 1095, () => textRuns([{ s: 'same day: ', color: '#fff' }, { s: dayName(PEOPLE.b[mi]), color: Y }], 0, 0, 44, MONO), .5);
}

// ------------------------------------------------------------------ scene D: the probability curve
const PL = { x0: 160, x1: 950, y0: 1010, y1: 430, nmax: 70 };
const px = n => PL.x0 + n / PL.nmax * (PL.x1 - PL.x0), py = p => PL.y0 - p * (PL.y0 - PL.y1);
function curveN(t) {   // how far the curve is drawn: it reaches 23, 50, 70 together with the spoken numbers
  const K = [[E.curve0, 0], [E.m23, 23], [E.m50, 50], [E.m70, 70]];
  if (t <= K[0][0]) return 0; if (t >= K[3][0]) return 70;
  for (let i = 0; i < 3; i++) if (t < K[i + 1][0]) return lerp(K[i][1], K[i + 1][1], prog(t, K[i][0], K[i + 1][0]));
  return 70;
}
function sceneD(t) {
  header(t, 'CHANCE OF A MATCH', Y, 0, 99);
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(PL.x0, PL.y1 - 20); ctx.lineTo(PL.x0, PL.y0); ctx.lineTo(PL.x1 + 10, PL.y0); ctx.stroke(); ctx.restore();
  for (const [p, lab] of [[0, '0%'], [.5, '50%'], [1, '100%']]) { text(lab, PL.x0 - 14, py(p), { size: 32, color: '#fff', alpha: .8, align: 'right', font: MONO }); if (p) line(PL.x0, py(p), PL.x1, py(p), '#ffffff', 2, 0, [10, 12]); }
  for (let n = 0; n <= 70; n += 10) text(String(n), px(n), PL.y0 + 38, { size: 32, color: '#fff', alpha: .8, font: MONO });
  text('people in the room', (PL.x0 + PL.x1) / 2, PL.y0 + 90, { size: 32, color: '#fff', alpha: .6 });
  const nn = curveN(t), pts = []; for (let n = 0; n <= nn + 1e-9; n += .5) pts.push([px(n), py(probMatch(n))]);
  if (nn > 0) { const last = Math.min(nn, 70); pts.push([px(last), py(probMatch(last))]); polyline(pts, G, 9, 16); dot(px(last), py(probMatch(last)), 11, '#fff', 14); }
  const mk = (n, t0, col, lx, ly, align) => {
    if (t < t0) return; const x = px(n), y = py(probMatch(n)), pp = probMatch(n);
    line(x, PL.y0, x, y, col, 3, 0, [8, 10]);
    withPop(t, t0, x, y, () => dot(0, 0, 16, col, 20), .5);
    withPop(t, t0, lx, ly, () => textRuns([{ s: n + ' people: ', color: '#fff' }, { s: (pp * 100).toFixed(1) + '%', color: col }], 0, 0, 44, MONO), .5);
  };
  mk(23, E.m23, Y, 640, 780, 'c'); mk(50, E.m50, B, 385, 480, 'c'); mk(70, E.m70, R, 700, 385, 'c');
}

// ------------------------------------------------------------------ scene E: people vs pairs
function sceneE(t) {
  header(t, 'PEOPLE VS PAIRS', Y, 0, 99);
  const L = 140, MAXW = 800, bar = (y, label, n, col, t0, t1) => {
    const k = ease.out(prog(t, t0, t1)); if (k <= 0) return;
    const w = MAXW * (n / N_PAIRS) * k, a = clamp(k * 2);
    ctx.save(); ctx.globalAlpha *= a;
    text(label, L, y - 62, { size: 46, color: '#fff', align: 'left' });
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 16; roundRect(L, y - 28, Math.max(14, w), 56, 14); ctx.fill(); ctx.shadowBlur = 0;
    text(String(Math.round(n * k)), L + Math.max(14, w) + 18, y + 2, { size: 54, color: col, align: 'left', font: MONO, glow: col, glowBlur: 12 });
    ctx.restore();
  };
  bar(560, 'people (intuition)', 23, B, E.bar_people, E.bar_people + .8);
  bar(800, 'pairs (probability)', N_PAIRS, G, E.bar_pairs, E.bar_pairs + 1.1);
  followPill(t, E.follow, 540, 990);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #9', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [sceneA, -1, C.b2.start + .5], [sceneB, C.b2.start, C.b3.start + .5], [sceneC, C.b3.start, C.b4.start + .5],
    [sceneD, C.b4.start, C.b5.start + .5], [sceneE, C.b5.start, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
