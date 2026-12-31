// Episode 136 (clean look v2) - the birthday paradox. 365-day dot calendar -> guess 183 (crossed out) -> 23 (50.7 %) -> people circle with all 253 pairs
// -> 57 people (99 %). HUD on top (people / chance / bar). Colours: white, gold = the answer, coral = the wrong guess, green = 99 %.
const E = TL.events, C = TL.cues;
const PR = (() => { const a = [0]; let q = 1; for (let i = 0; i < 90; i++) { q *= (365 - i) / 365; a.push(1 - q); } return a; })();
console.assert(Math.abs(PR[23] - .5073) < 2e-3 && Math.abs(PR[57] - .9901) < 2e-3, 'P(n)');
const PRf = n => { const i = Math.floor(n); return lerp(PR[i], PR[i + 1], n - i); };
const caps = cBuildCaps([
  { cue: 'b0', text: 'How many people do you need for a fifty-fifty chance of a shared birthday?' },
  { cue: 'b1', text: 'Most people guess one hundred eighty-three. Half of three hundred sixty-five.' },
  { cue: 'b2', text: 'The answer is only twenty-three.' },
  { cue: 'b3', text: 'Every pair of people is one chance for a match. Twenty-three people make two hundred fifty-three pairs.' },
  { cue: 'b4', text: 'With fifty-seven people, it is already ninety-nine percent.' },
  { cue: 'b5', text: 'Did you guess right? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const T_COL = t => ({ guess: CL.red, ans: CL.gold });
// ------------------------------------------------------------------ the numbers: people n(t), chance p(t)
const COLLAPSE = E.cross + .3;
function people(t) {
  if (t < E.guess) return 0;
  if (t < E.cross + .3) return Math.round(cCount(t, E.guess, E.guess + 1.3, 0, 183));
  if (t < E.ans) return Math.round(cCount(t, COLLAPSE, E.ans, 183, 23));
  if (t < E.ex) return 23;
  return cCount(t, E.ex, E.ex1, 23, 57);
}
function chance(t) {                                   // 0..1 or null while unknown
  if (t < E.ans) return null;
  if (t < E.ex) return PR[23] * ease.out(prog(t, E.ans, E.ans + .7));
  return PRf(people(t));
}
// ------------------------------------------------------------------ HUD
function hud(t) {
  const n = people(t), p = chance(t), a = show(t, E.grid, .5);
  const big = t >= E.ex ? CL.green : t >= E.ans ? CL.gold : t >= E.guess ? CL.red : CL.gray;
  ctx.save(); ctx.globalAlpha *= a;
  cText('PEOPLE', 150, 505, { size: 26, color: CL.gray, align: 'left', weight: '700' });
  cText('CHANCE OF A SHARED BIRTHDAY', 930, 505, { size: 26, color: CL.gray, align: 'right', weight: '700' });
  cMono(t < E.guess ? '–' : String(Math.round(n)), 150, 578, { size: 104, color: t >= E.ex ? CL.white : big, align: 'left' });
  cMono(p === null ? '?' : (p * 100).toFixed(p >= .95 ? 0 : 1) + '%', 930, 578, { size: 104, color: p === null ? CL.gray : (p >= .95 ? CL.green : CL.gold), align: 'right' });
  // bar
  const bx = 150, bw = 780, by = 640, bh = 26;
  cRect(bx, by, bw, bh, bh / 2, CL.faint, null);
  if (p !== null && p > 0) { ctx.save(); roundRect(bx, by, bw, bh, bh / 2); ctx.clip(); ctx.fillStyle = p >= .95 ? CL.green : CL.gold; ctx.fillRect(bx, by, bw * p, bh); ctx.restore(); }
  if (t >= E.half) { const k = show(t, E.half, .4); ctx.save(); ctx.globalAlpha *= k; cLine(bx + bw / 2, by - 12, bx + bw / 2, by + bh + 12, CL.white, 4); cMono('50 : 50', bx + bw / 2, by + bh + 42, { size: 30, color: CL.gray }); ctx.restore(); }
  ctx.restore();
}
// ------------------------------------------------------------------ the dot calendar
const COLS = 20, GX0 = 165, GX1 = 915, GY0 = 770, GY1 = 1215, SX = (GX1 - GX0) / (COLS - 1), SY = (GY1 - GY0) / 18;
const gridPos = i => [GX0 + (i % COLS) * SX, GY0 + Math.floor(i / COLS) * SY];
const N = 23, CX = 540, CY = 995, CR = 225;
const circPos = (i, n) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [CX + CR * Math.cos(a), CY + CR * Math.sin(a)]; };
function highlighted(t) {
  if (t < E.guess) return 0;
  if (t < COLLAPSE) return Math.floor(183 * ease.inOut(prog(t, E.guess, E.guess + 1.3)) + (t >= E.guess + 1.3 ? 0 : 0));
  if (t < E.ans) return Math.floor(lerp(183, 23, ease.inOut(prog(t, COLLAPSE, E.ans))));
  return 23;
}
function calendar(t) {
  const fadeOut = 1 - show(t, E.orbs, .45), h = highlighted(t);
  if (fadeOut <= 0) return;
  const hot = t >= E.ans ? CL.gold : CL.red;
  for (let i = 0; i < 365; i++) {
    const col = i % COLS, row = Math.floor(i / COLS), ta = E.grid + col * .012 + row * .03, k = ease.outBack(prog(t, ta, ta + .3));
    if (k <= 0) continue;
    let [x, y] = gridPos(i), r = 8 * k, c = '#4a4a50', a = fadeOut;
    if (i < h) { c = hot; r = 9.5 * k; }
    if (i < 23 && t >= E.orbs) {                      // the 23 chosen dots fly into the circle
      const u = ease.inOut(prog(t, E.orbs + .03 * i, E.orbs + .03 * i + .75)), [cx, cy] = circPos(i, N);
      x = lerp(x, cx, u); y = lerp(y, cy, u) - 90 * Math.sin(Math.PI * u); r = lerp(9.5, 13, u); a = 1; c = CL.gold;
    }
    ctx.save(); ctx.globalAlpha *= a; cDot(x, y, r, c, 1, i < h || (i < 23 && t >= E.orbs)); ctx.restore();
  }
  if (t >= E.half2 && t < E.cross) {                   // 365 / 2 = 183
    const k = show(t, E.half2, .35) * (1 - prog(t, E.cross - .1, E.cross + .1));
    ctx.save(); ctx.globalAlpha *= k; cRect(240, 940, 600, 96, 20, 'rgba(0,0,0,.82)', CL.red, 4); cMono('365 ÷ 2 = 183', 540, 990, { size: 56, color: CL.white }); ctx.restore();
  }
  if (t >= E.cross && t < COLLAPSE + .3) {             // the guess is crossed out
    const k = ease.outBack(prog(t, E.cross, E.cross + .25)) * (1 - prog(t, COLLAPSE + .1, COLLAPSE + .3));
    ctx.save(); ctx.globalAlpha *= clamp(k); ctx.translate(540, 990); ctx.scale(k, k); cLine(-120, -120, 120, 120, CL.red, 26); cLine(120, -120, -120, 120, CL.red, 26); ctx.restore();
  }
  if (t >= E.ans && t < E.orbs + .5) {                 // slam: 23
    const k = ease.out(prog(t, E.ans, E.ans + .25)), a = 1 - prog(t, E.orbs, E.orbs + .45);
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 990); const s = lerp(1.7, 1, k); ctx.scale(s, s);
    cText('23', 0, 0, { size: 320, color: CL.gold, stroke: '#000', strokeW: 26, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    cSparks(540, 990, E.ans, t, CL.gold, 22, 330, 3); cRing(540, 990, E.ans, t, CL.gold, 300);
  }
}
// ------------------------------------------------------------------ the people circle with all pairs
const PAIRS = []; for (let d = 1; d <= 11; d++) for (let i = 0; i < N; i++) PAIRS.push([i, (i + d) % N]);
console.assert(PAIRS.length === 253, 'pairs');
function chords(n, m, a, color = CL.white) {            // first m of the sorted 23-pairs, or all pairs of n > 23 people
  ctx.save(); ctx.lineCap = 'round';
  const path = () => {
    ctx.beginPath();
    if (n <= N) for (let k = 0; k < m; k++) { const [i, j] = PAIRS[k], p = circPos(i, n), q = circPos(j, n); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
    else { const L = Math.floor(n); for (let i = 0; i < L; i++) for (let j = i + 1; j < L; j++) { const p = circPos(i, n), q = circPos(j, n); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); } }
  };
  ctx.strokeStyle = color; ctx.lineWidth = n > N ? 1.8 : 2.4; ctx.globalAlpha = a * (n > N ? .3 : .42); path(); ctx.stroke();
  ctx.restore();
}
function circle(t) {
  const aC = show(t, E.orbs + .6, .4); if (aC <= 0) return;
  const n = t < E.ex ? N : cCount(t, E.ex, E.ex1, 23, 57), L = Math.ceil(n);
  const u = prog(t, E.pairs, E.cend), m = Math.min(253, Math.floor(253 * ease.inOut(u)));
  ctx.save(); ctx.globalAlpha *= aC;
  chords(n, m, 1);
  if (t >= E.c1 && t < E.pairs + .5) {                  // one pair = one chance
    const a = show(t, E.c1, .3) * (1 - prog(t, E.pairs + .2, E.pairs + .5)), [p, q] = [circPos(2, N), circPos(15, N)];
    ctx.save(); ctx.globalAlpha *= a; cLine(p[0], p[1], q[0], q[1], CL.gold, 8); ctx.restore();
    ctx.save(); ctx.globalAlpha *= a; cText('1 pair = 1 chance', 540, 1262, { size: 38, color: CL.gold, weight: '700' }); ctx.restore();
  }
  // the dots
  const r = lerp(13, 6.5, clamp((n - 23) / 34)), allGreen = ease.out(prog(t, E.ex1, E.ex1 + .5));
  for (let i = 0; i < L; i++) {
    const [x, y] = circPos(i, n), k = i < n - 1 ? 1 : clamp(n - i), base = i < N ? CL.gold : CL.white;
    ctx.save(); ctx.globalAlpha *= k; cDot(x, y, r, allGreen > .5 ? CL.green : base, 1, n < 30); ctx.restore();
  }
  // the pair counter in the middle
  if (t >= E.pairs) {
    const pairs = n <= N ? Math.round(253 * ease.inOut(u)) : Math.round(n * (n - 1) / 2);
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.88)'; ctx.beginPath(); ctx.arc(CX, CY, 118, 0, 7); ctx.fill(); ctx.restore();
    cMono(String(pairs), CX, CY - 14, { size: pairs > 999 ? 82 : 96, color: t >= E.ex1 ? CL.green : CL.gold });
    cText(pairs === 1 ? 'pair' : 'pairs', CX, CY + 58, { size: 34, color: CL.gray, weight: '700' });
  }
  if (t >= E.form && t < E.ex) {                         // 23 x 22 / 2
    const a = show(t, E.form, .4); ctx.save(); ctx.globalAlpha *= a; cMono('23 × 22 ÷ 2 = 253', 540, 1262, { size: 44, color: CL.gray }); ctx.restore();
  }
  if (t >= E.ex && t < E.ex1 + 1) { const a = show(t, E.ex, .3); ctx.save(); ctx.globalAlpha *= a * (1 - prog(t, E.ex1 + .6, E.ex1 + 1)); cText('+ 34 more people', 540, 1262, { size: 38, color: CL.white, weight: '700' }); ctx.restore(); }
  ctx.restore();
  if (t >= E.ex1) { cSparks(CX, CY, E.ex1, t, CL.green, 26, 380, 5); cRing(CX, CY, E.ex1, t, CL.green, 330); }
}
function draw(t) {
  cBg(t); cSeries();
  hud(t);
  cCam(t, () => { calendar(t); circle(t); }, 990, .045);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1345, () => cPill('COMMENT YOUR NUMBER', 0, 0, 800, 120, CL.gold, 46), .45);
  cHook(t, [[{ s: 'How many ' }, { s: 'people', c: CL.gold }, { s: ' for a' }], [{ s: 'shared ' }, { s: 'birthday', c: CL.gold }, { s: '?' }]], .1, { size: 80 });
  cDrawCaps(caps, t, { y: 1490, size: 100 });
  cWatermark();
}
