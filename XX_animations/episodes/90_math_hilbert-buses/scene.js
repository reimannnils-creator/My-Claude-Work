// Episode 90 - "Hilbert's Hotel Part 2: infinitely many buses" (Math Bites #37). Black background, yellow / light green / red / blue.
// Answer to @Biko_FF-11 under episode 10. The trick: hotel guest in room n -> room 2^n, bus k -> powers of the (k+1)-th prime.
// Rooms 1..36 are shown as a 6x6 grid; every occupant below is computed from that rule (asserted at load).
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'h0', text: 'You asked: what if infinitely many buses arrive, each with infinitely many guests?' },
  { cue: 'h1', text: 'The hotel is full. First, every guest moves to room two to the power of their room number.' },
  { cue: 'h2', text: 'Room one goes to two, room two to four, room three to eight.' },
  { cue: 'h3', text: 'Bus one gets the powers of three: three, nine, twenty-seven.' },
  { cue: 'h4', text: 'Bus two gets the powers of five. Every bus gets its own prime.' },
  { cue: 'h5', text: 'Powers of different primes never collide, so everyone gets a room.' },
  { cue: 'h6', text: 'And rooms like six, ten and twelve even stay empty!' },
  { cue: 'h7', text: 'Infinitely many buses, and the full hotel still has room. Follow for more!' },
]);

// ------------------------------------------------------------------ the maths (rooms 1..36)
const N = 36, PR = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31];          // PR[0] = hotel, PR[k] = bus k
const OWNER = {};                                                     // room -> { who: 0 hotel | k bus, p, e }
PR.forEach((p, who) => { for (let e = 1, r = p; r <= N; e++, r *= p) OWNER[r] = { who, p, e }; });
console.assert(Object.keys(OWNER).length === 18 && !OWNER[1] && !OWNER[6] && !OWNER[10] && !OWNER[12] && OWNER[32].e === 5 && OWNER[27].who === 1,
  'occupied rooms 1..36: powers of 2 (hotel) and of one odd prime each (buses); 6, 10, 12 and 1 stay empty');
const BUSCOL = who => who === 0 ? Y : who === 1 ? B : who === 2 ? G : who === 3 ? R : '#e8e8e8';
const form = n => { const o = OWNER[n]; return o.e === 1 ? String(o.p) : o.p + sup(o.e); };
const EMPTYF = { 6: '2·3', 10: '2·5', 12: '2²·3' };

// drop time of a bus guest into its room (bus 1: 3, 9, 27; bus 2: 5, 25; bus 3.. : the primes 7..31)
const DROP = { 3: E.d3, 9: E.d9, 27: E.d27, 5: E.d5, 25: E.d25 };
PR.slice(3).forEach((p, i) => { DROP[p] = E.prime0 + i * E.prime_dt; });
const DROP_D = .45;

// ------------------------------------------------------------------ geometry
const COLS = 6, PX = 150, PY = 110, TW = 136, TH = 98;
const pos = n => [540 + ((n - 1) % COLS - 2.5) * PX, 480 + Math.floor((n - 1) / COLS) * PY];
const DOT_DY = 18, DOT_R = 20;
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
const sm = k => k * k * (3 - 2 * k);

function header(t, s, col, a, b, size = 66, font = FONT) {
  const al = win(t, a, b, .35, .35);
  if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al, font });
}
function sub(t, s, col, a, b, size = 40, font = FONT) {
  const al = win(t, a, b, .35, .35);
  if (al > 0) text(s, 540, 366, { size, color: col, alpha: .92 * al, font });
}

// ------------------------------------------------------------------ hook: the comment + the buses
function commentCard(t) {
  const k = ease.outBack(prog(t, -.2, .25));
  ctx.save(); ctx.translate(540, 560); ctx.scale(k, k);
  ctx.fillStyle = '#1e1e1e'; roundRect(-450, -100, 900, 200, 24); ctx.fill();
  ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
  dot(-385, -45, 30, '#7a5cff', 0); text('B', -385, -43, { size: 32, color: '#fff' });
  text('@Biko_FF-11', -335, -48, { size: 32, color: '#aaa', align: 'left', weight: '600' });
  text('what if infinity buses witch each', -410, 18, { size: 40, color: '#fff', align: 'left', weight: '600' });
  text('have infinity guests comes?', -410, 68, { size: 40, color: '#fff', align: 'left', weight: '600' });
  ctx.restore();
}
function bus(x, y, col, label, t) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = col === Y ? 'rgba(255,214,10,.16)' : col === B ? 'rgba(62,166,255,.16)' : col === G ? 'rgba(124,255,107,.16)' : 'rgba(255,59,48,.16)';
  ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 12;
  roundRect(-120, -62, 240, 112, 20); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
  for (let i = 0; i < 4; i++) {                                        // windows with guests
    ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 3; roundRect(-100 + i * 50, -46, 40, 40, 8); ctx.stroke();
    dot(-80 + i * 50, -24 + 2 * Math.sin(t * 8 + i), 11, col, 8);
  }
  text(label, 0, 26, { size: 30, color: '#fff' });
  for (const wx of [-70, 70]) { dot(wx, 54, 20, '#111', 0); ctx.strokeStyle = '#bbb'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(wx, 54, 18, 0, 7); ctx.stroke(); }
  ctx.restore();
}
function sceneHook(t) {
  text('HILBERT\'S HOTEL', 540, 292, { size: 80, color: Y, glow: Y, glowBlur: 16 });
  text('PART 2', 540, 372, { size: 50, color: '#fff', alpha: .9 });
  commentCard(t);
  const cols = [B, G, R];
  for (let i = 0; i < 3; i++) {
    const t0 = E.bus0 + i * E.bus_dt;
    if (t < t0) continue;
    const k = ease.out(prog(t, t0, t0 + .8)), bounce = 4 * Math.sin(Math.PI * clamp((t - t0 - .8) / .3)) * (t > t0 + .8 && t < t0 + 1.1);
    bus(lerp(-200, 220 + i * 300, k), 850 - bounce, cols[i], 'BUS ' + (i + 1), t);
  }
  if (t >= E.bus0 + 1.2) text('…', 1010, 860, { size: 70, color: '#fff', alpha: show(t, E.bus0 + 1.2) });
  if (t >= E.each) withPop(t, E.each, 540, 1015, () => textRuns([{ s: '∞', color: Y }, { s: ' buses  ×  ', color: '#fff' }, { s: '∞', color: Y }, { s: ' guests', color: '#fff' }], 0, 0, 58), .5);
}

// ------------------------------------------------------------------ the grid
function tile(n, t, occ, emptyHi) {
  const [x, y] = pos(n);
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = occ ? tint(occ.col, .10 + .08 * occ.a) : 'rgba(255,255,255,.04)';
  roundRect(-TW / 2, -TH / 2, TW, TH, 14); ctx.fill();
  if (emptyHi > 0) { ctx.strokeStyle = R; ctx.lineWidth = 5; ctx.shadowColor = R; ctx.shadowBlur = 10 + 14 * emptyHi; }
  else if (occ && occ.a > .5) { ctx.strokeStyle = occ.col; ctx.lineWidth = 4; ctx.shadowColor = occ.col; ctx.shadowBlur = 8 + 18 * (occ.flash || 0); }
  else { ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 3; }
  ctx.stroke(); ctx.shadowBlur = 0;
  // the label: room number, later the prime power (h5) or the factors of an empty room (h6)
  const fk = OWNER[n] ? show(t, E.forms + .04 * (n % 7), .3) : 0;
  const ek = EMPTYF[n] ? show(t, E['e' + n], .3) : 0;
  if (ek > 0) {
    text(String(n), 0, -22, { size: 30, color: '#fff', font: MONO, alpha: .85 * (1 - ek) });
    text(EMPTYF[n], 0, -22 + 6 * (1 - ek), { size: 32, color: R, font: MONO, alpha: ek });
    text('empty', 0, 22, { size: 26, color: R, alpha: ek });
  } else {
    text(String(n), 0, -22, { size: 30, color: '#fff', font: MONO, alpha: .85 * (1 - fk) });
    if (fk > 0) text(form(n), 0, -22, { size: 32, color: OWNER[n] ? BUSCOL(OWNER[n].who) : '#fff', font: MONO, alpha: fk });
  }
  ctx.restore();
}
const tint = (col, a) => col === Y ? `rgba(255,214,10,${a})` : col === B ? `rgba(62,166,255,${a})` : col === G ? `rgba(124,255,107,${a})` : col === R ? `rgba(255,59,48,${a})` : `rgba(232,232,232,${a})`;

function grid(t) {
  const moving = t >= E.move, mk = m => sm(prog(t, E.move + .04 * m, E.move + .04 * m + E.move_d));
  const flash = n => t >= E.check ? Math.max(0, 1 - Math.abs(t - E.check - .03 * (n % 9) - .25) / .35) : 0;
  const emptyHi = n => (!OWNER[n] && t >= E.allempty) ? show(t, E.allempty + .02 * n, .3) : EMPTYF[n] ? show(t, E['e' + n], .3) : 0;
  const dots = [];
  for (let n = 1; n <= N; n++) {
    const appear = popIn(t, E.full + .05 + .022 * (n - 1), .4);
    let occ = null;
    if (!moving || mk(n) <= 0) {                                       // the original guest is still in room n
      if (t >= E.full) { occ = { col: Y, a: appear.a }; dots.push([...pos(n), Y, appear.a, appear.k]); }
    }
    const o = OWNER[n];
    if (o && o.who === 0 && moving && mk(o.e) >= 1) occ = { col: Y, a: 1, flash: flash(n) };
    if (o && o.who > 0 && t >= DROP[n] + DROP_D) occ = { col: BUSCOL(o.who), a: 1, flash: flash(n) };
    if (t >= E.full) {
      ctx.save(); ctx.globalAlpha *= appear.a; tile(n, t, occ, emptyHi(n)); ctx.restore();
    }
    if (o && o.who === 0 && moving && mk(o.e) >= 1) dots.push([...pos(n), Y, 1, 1 + .25 * flash(n)]);
    if (o && o.who > 0 && t >= DROP[n]) {                              // bus guest drops in from above
      const k = ease.in(prog(t, DROP[n], DROP[n] + DROP_D)), [x, y] = pos(n);
      dots.push([x, lerp(400, y, k), BUSCOL(o.who), prog(t, DROP[n], DROP[n] + .15), 1 + .25 * flash(n) + .3 * (1 - prog(t, DROP[n] + DROP_D, DROP[n] + DROP_D + .25)) * (k >= 1)]);
    }
  }
  // the simultaneous move n -> 2^n: guests 1..5 land inside the grid, 6.. leave for rooms 64, 128, ...
  if (moving) {
    for (let m = 1; m <= N; m++) {
      const k = mk(m);
      if (k <= 0 || k >= 1) continue;
      const [x0, y0] = pos(m);
      if (m <= 5) {
        const [x1, y1] = pos(2 ** m), lift = 60 + 25 * m;
        dots.push([lerp(x0, x1, k), lerp(y0, y1, k) - lift * Math.sin(Math.PI * k), Y, 1, 1]);
      } else dots.push([lerp(x0, 1150, k), lerp(y0, 380, k), Y, 1 - k, 1 - .4 * k]);
    }
  }
  for (const [x, y, col, a, s] of dots) {
    if (a <= 0) continue;
    ctx.save(); ctx.globalAlpha *= a; dot(x, y + DOT_DY, DOT_R * s, col, 14); ctx.restore();
  }
  // h2: the three examples as glowing trails 1 -> 2, 2 -> 4, 3 -> 8
  const trA = 1 - prog(t, C.h3.start - .1, C.h3.start + .4);
  if (trA > 0) [[1, E.tr1], [2, E.tr2], [3, E.tr3]].forEach(([m, t0], i) => {        // the examples, written in the sub line
    if (t >= t0) withPop(t, t0 + .1, 540 + (i - 1) * 250, 366, () => text(`${m} → ${2 ** m}`, 0, 0, { size: 44, color: Y, font: MONO, glow: Y, glowBlur: 10, alpha: trA }), .4);
  });
  if (trA > 0) [[1, E.tr1], [2, E.tr2], [3, E.tr3]].forEach(([m, t0]) => {
    if (t < t0) return;
    const p = sm(prog(t, t0, t0 + .6)), [x0, y0] = pos(m), [x1, y1] = pos(2 ** m), lift = 42, pts = [];
    for (let i = 0; i <= 30 * p; i++) { const u = i / 30; pts.push([lerp(x0, x1, u), lerp(y0, y1, u) - lift * Math.sin(Math.PI * u) + DOT_DY]); }
    ctx.save(); ctx.globalAlpha *= trA; polyline(pts, Y, 6, 14);
    if (p > .02 && p < 1) { const q = pts[pts.length - 1]; dot(q[0], q[1], 12, '#fff', 20); }
    ctx.restore();
  });
}

function sceneGrid(t) {
  header(t, 'THE HOTEL IS FULL', R, C.h1.start - .1, E.rule);
  header(t, 'room n → room 2ⁿ', Y, E.rule, C.h3.start + .1, 64, MONO);
  sub(t, 'guests 6, 7, 8, … → rooms 64, 128, 256, …', '#fff', E.move + .5, E.tr1 + .1, 34, MONO);
  header(t, 'BUS 1 → 3ⁿ', B, C.h3.start, C.h4.start + .1, 72, MONO);
  sub(t, '3, 9, 27, 81, …', B, E.bus1 + .3, C.h4.start + .1, 40, MONO);
  header(t, 'BUS 2 → 5ⁿ', G, C.h4.start, E.own + .1, 72, MONO);
  sub(t, '5, 25, 125, …', G, E.bus2 + .3, E.own + .1, 40, MONO);
  header(t, 'EVERY BUS: ITS OWN PRIME', '#fff', E.own, C.h5.start + .1, 56);
  sub(t, '3 · 5 · 7 · 11 · 13 · 17 · 19 · …', '#fff', E.own + .2, C.h5.start + .1, 38, MONO);
  header(t, 'NO COLLISIONS', G, C.h5.start, E.check + .1);
  sub(t, '2ᵃ ≠ 3ᵇ ≠ 5ᶜ ≠ 7ᵈ ≠ …', '#fff', E.forms + .2, E.check + .1, 40, MONO);
  header(t, 'EVERYONE GETS A ROOM ✓', G, E.check, C.h6.start + .1, 58);
  header(t, 'AND STILL EMPTY ROOMS!', R, C.h6.start, TL.total + 1, 60);
  sub(t, 'mixed primes = nobody', R, E.e6, TL.total + 1, 40);
  grid(t);
}

// ------------------------------------------------------------------ finale
function sceneEnd(t) {
  withPop(t, E.fin, 540, 520, () => textRuns([{ s: '∞', color: Y }, { s: ' × ', color: '#fff' }, { s: '∞', color: B }], 0, 0, 220, FONT), .7);
  if (t >= E.fin + .3) text('guests', 540, 680, { size: 54, color: '#fff', alpha: show(t, E.fin + .3) });
  if (t >= E.still) withPop(t, E.still, 540, 830, () => text('STILL ROOM', 0, 0, { size: 96, color: G, glow: G, glowBlur: 24 }), .6);
  followPill(t, E.follow, 540, 1010);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #37', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneHook, -1, C.h1.start + .3], [sceneGrid, C.h1.start, C.h7.start + .3], [sceneEnd, C.h7.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
