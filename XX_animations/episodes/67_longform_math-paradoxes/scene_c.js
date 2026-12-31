// Episode 67 - Part C: chapters 8-10 (Hilbert's hotel, chessboard rice, manhole covers), outro, thumbnail, frame dispatcher.
// ---------------------------------------------------------------------------------------------------------------------- 8 Hilbert's hotel
const RX = i => 140 + 170 * i;
const GCOL = ['#ffd0a0', '#a8dcff', '#c7f0c0', '#ffc2d6', '#e5c9ff', '#ffe08a', '#b5ead7', '#ffb7b2'];
function guestIcon(x, y, col, k = 1, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.globalAlpha *= o.a ?? 1; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(-34, 56); ctx.quadraticCurveTo(-34, 14, 0, 14); ctx.quadraticCurveTo(34, 14, 34, 56); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -16, 26, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-9, -20, 3.5, 0, 7); ctx.arc(9, -20, 3.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -12, 9, .2 * Math.PI, .8 * Math.PI); ctx.lineWidth = 3; ctx.stroke();
  if (o.bag) { ctx.fillStyle = '#8a5a2b'; ctx.lineWidth = 4; roundRect(38, 26, 42, 32, 6); ctx.fill(); ctx.stroke(); } ctx.restore();
}
function roomBox(i, free, a = 1) {
  const x = RX(i); ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, 535); ctx.fillStyle = '#1c1a14'; ctx.strokeStyle = free ? G : '#8a7a5a'; ctx.lineWidth = free ? 9 : 6; if (free) { ctx.shadowColor = G; ctx.shadowBlur = 20; }
  roundRect(-72, -110, 144, 220, 10); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0; ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(52, 44, 7, 0, 7); ctx.fill(); ctx.restore();
  text(String(i + 1), x, 395, { size: 46, color: free ? G : '#fff', weight: '900', alpha: a });
}
function ch8(t) {
  const d = E.p8, g = GU[7], c = CH[7];
  bg(t, BGC[7]);
  headline(t, [[c.card1 - .2, "HILBERT'S HOTEL", Y], [d.full, 'NO VACANCY!', R], [d.yes, 'ROOM FOR ONE MORE!', G], [d.inf, 'EVEN INFINITELY MANY!', G]]);
  const ph2 = t >= d.inf - .2, a1 = 1 - show(t, d.inf - .3, .4), a2 = show(t, d.inf - .1, .4), sh = ease.inOut(prog(t, d.next, d.next + 1.5)), dbl = ease.inOut(prog(t, d.double + .4, d.double + 2.0)), odd = ease.inOut(prog(t, d.odd + .3, d.odd + 1.8));
  lfCountdown(t, g[0], g[1], 1500, 260, { color: ACC[7] });
  const ax = ph2 ? a2 : a1;
  for (let i = 0; i < 8; i++) roomBox(i, ph2 ? (t >= d.odd && i % 2 === 0) : (t >= d.free && i === 0), clamp(pop(t, d.full - .5 + i * .1, .35)) * ax);
  if (t >= d.full - .3 && ax > 0) { text('· · ·', 1440, 540, { size: 60, color: '#ccc', weight: '900', alpha: ax }); text('∞', 1565, 545, { size: 150, color: Y, weight: '900', glow: Y, glowBlur: 22, alpha: ax }); }
  if (!ph2) {
    ctx.save(); ctx.globalAlpha *= a1;
    for (let k = 0; k < 8; k++) { const kk = pop(t, d.full + k * .12, .35); if (kk <= 0) continue; const x = RX(k) + sh * 170, aa = k === 7 ? 1 - prog(sh, .5, 1) : 1; guestIcon(x, 560, GCOL[k], kk, { a: aa }); }
    const nk = pop(t, d.arrive, .5), inRoom = ease.inOut(prog(t, d.free + .2, d.free + 1.2));
    if (nk > 0) { const nx = lerp(-60, 140, ease.out(prog(t, d.arrive, d.arrive + 1.0))); guestIcon(nx, lerp(790, 560, inRoom), '#4cc9f0', 1.05, { bag: inRoom < .5 }); if (t >= d.q && t < d.yes) text('?', 140, 700, { size: 100, color: Y, weight: '900', glow: Y, glowBlur: 18, stroke: '#000', strokeW: 12 }); }
    if (t >= d.move) { const a = show(t, d.move + .3, .4); for (let i = 0; i < 7; i++) { ctx.save(); ctx.globalAlpha *= a * (1 - show(t, d.free - .3, .4)); arrowTo(RX(i) + 55, 345, RX(i + 1) - 55, 345, Y, 6); ctx.restore(); } mono('ROOM n → ROOM n+1', X0, 860, 50, Y, { alpha: show(t, d.move + .3, .4) * (1 - show(t, d.inf - .4, .3)) }); }
    if (t >= d.free) withPop(t, d.free + .2, RX(0), 330, () => text('FREE!', 0, 0, { size: 52, color: G, stroke: '#000', strokeW: 12, weight: '900', glow: G, glowBlur: 16 }), .4);
    ctx.restore();
  } else {
    ctx.save(); ctx.globalAlpha *= a2;
    for (let k = 0; k < 8; k++) { const tgt = 2 * (k + 1) - 1, x = RX(k) + dbl * ((tgt <= 7 ? RX(tgt) : 1530 + (tgt - 8) * 20) - RX(k)), aa = tgt > 7 ? 1 - prog(dbl, .5, 1) : 1; guestIcon(x, 560, GCOL[k], 1, { a: aa }); }
    for (let m = 0; m < 8; m++) { const kk = pop(t, d.double + .1 + m * .08, .35), tx = 2 * m <= 7 ? RX(2 * m) : 1530, aa = 2 * m > 7 ? 1 - prog(odd, .5, 1) : 1; if (kk > 0) guestIcon(lerp(RX(m), tx, odd), lerp(765, 560, odd), '#4cc9f0', 1 * kk, { a: aa * (t >= d.double + .1 ? 1 : 0) }); }
    mono('ROOM n → ROOM 2n', X0, 885, 50, Y, { alpha: show(t, d.double, .4) });
    if (t >= d.odd) withPop(t, d.odd, RX(3), 330, () => text('ALL ODD ROOMS ARE FREE!', 0, 0, { size: 46, color: G, stroke: '#000', strokeW: 12, weight: '900', glow: G, glowBlur: 16 }), .4);
    ctx.restore();
  }
}
MOOD[7] = [[0, 'idle'], [E.p8.q, 'think'], [E.p8.yes, 'cheer'], [E.p8.inf, 'shock'], [E.p8.life, 'cheer']];
// ---------------------------------------------------------------------------------------------------------------------- 9 chessboard rice
const BX9 = 110, BY9 = 200, CS9 = 76, HEAT = s => (s - 1) / 63;
function rice(x, y, k = 1, rot = 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k); ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 2.8, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
function ch9(t) {
  const d = E.p9, g = GU[8], c = CH[8];
  bg(t, BGC[8]);
  headline(t, [[c.card1 - .2, 'ONE GRAIN, TWO, FOUR…', Y], [d.nine, '9.2 QUINTILLION GRAINS!', R], [d.sq32, 'SQUARE 32: 2 BILLION', Y], [d.int_, 'DOUBLING BEATS YOUR INTUITION', G]]);
  const t4 = d.dbl + .5, tE = Math.max(t4 + 1.4, Math.min(d.q - .25, t4 + 4.0)), tS = s => s === 1 ? d.first + .4 : s === 2 ? d.second + .25 : s === 3 ? d.dbl : t4 + (s - 4) / 60 * (tE - t4);
  let cur = 0; for (let s = 1; s <= 64; s++) if (t >= tS(s)) cur = s;
  ctx.fillStyle = '#3a2a14'; roundRect(BX9 - 14, BY9 - 14, 8 * CS9 + 28, 8 * CS9 + 28, 14); ctx.fill();
  for (let s = 1; s <= 64; s++) {
    const r = Math.floor((s - 1) / 8), cc = (s - 1) % 8, x = BX9 + cc * CS9, y = BY9 + r * CS9, lit = t >= tS(s), k = lit ? pop(t, tS(s), .3) : 0;
    ctx.fillStyle = (r + cc) % 2 ? '#8a6a3c' : '#d9c8a0'; ctx.fillRect(x, y, CS9, CS9);
    if (lit) { ctx.fillStyle = `rgba(255,${Math.round(150 - 110 * HEAT(s))},${Math.round(60 - 30 * HEAT(s))},${.18 + .62 * HEAT(s)})`; ctx.fillRect(x, y, CS9, CS9);
      ctx.save(); ctx.translate(x + CS9 / 2, y + CS9 / 2); ctx.scale(Math.min(1.2, k), Math.min(1.2, k));
      if (s <= 6) { const n = 2 ** (s - 1), rr = rng(s * 7); for (let i = 0; i < n; i++) rice((rr() - .5) * 46, (rr() - .5) * 46, 1, rr() * 3.14); } else text('2' + sup(s - 1), 0, 3, { size: 24, color: '#fff', weight: '900', stroke: '#000', strokeW: 6 });
      ctx.restore(); }
  }
  if (t >= d.sq32) { const x = BX9 + 7 * CS9, y = BY9 + 3 * CS9; ctx.save(); ctx.strokeStyle = Y; ctx.lineWidth = 7; ctx.shadowColor = Y; ctx.shadowBlur = 16; ctx.globalAlpha *= show(t, d.sq32, .3) * (1 - show(t, d.int_ - .3, .3)); ctx.strokeRect(x, y, CS9, CS9); ctx.restore(); }
  { const x = BX9 + 7 * CS9, y = BY9 + 7 * CS9; if (t >= d.q) { ctx.save(); ctx.strokeStyle = t >= d.nine ? R : Y; ctx.lineWidth = 8; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 18; ctx.globalAlpha *= .6 + .4 * Math.sin(t * 8); ctx.strokeRect(x, y, CS9, CS9); ctx.restore(); } }
  // counter
  const big = n => BigInt(2) ** BigInt(n - 1);
  if (cur > 0 && t < d.q) { text('SQUARE ' + cur, 1220, 268, { size: 44, color: '#ddd', weight: '800' }); mono(fmt(big(cur)), 1220, 335, cur > 40 ? 46 : 62, Y); } else if (t >= d.q && t < d.nine) { text('SQUARE 64', 1220, 268, { size: 44, color: '#ddd', weight: '800' }); mono('= ?', 1220, 335, 80 * (1 + .06 * Math.sin((t - d.q) * 8)), Y); }
  lfCountdown(t, g[0], g[1], 1300, 640, { color: ACC[8] });
  if (t >= d.nine) { text('SQUARE 64', 1220, 268, { size: 44, color: '#ddd', weight: '800' }); mono(fmt(big(64)), 1220, 335, 46, R, { alpha: show(t, d.nine, .3) }); withPop(t, d.nine + .4, 1220, 430, () => text('= 9.2 QUINTILLION', 0, 0, { size: 62, color: R, stroke: '#000', strokeW: 14, glow: R, glowBlur: 22, weight: '900' }), .5); }
  if (t >= d.whole) mono('ALL 64: ' + fmt(2n ** 64n - 1n), 1220, 515, 33, '#fff', { alpha: show(t, d.whole, .3) });
  if (t >= d.years && t < d.sq32 - .3) { ctx.save(); ctx.globalAlpha *= show(t, d.years, .4) * (1 - show(t, d.sq32 - .5, .3)); text('HUNDREDS OF YEARS OF', 1220, 640, { size: 48, color: G, weight: '900' }); text("THE WORLD'S RICE HARVEST", 1220, 700, { size: 48, color: G, weight: '900' }); ctx.restore(); }
  if (t >= d.sq32 && t < d.int_ - .3) { ctx.save(); ctx.globalAlpha *= show(t, d.sq32, .4) * (1 - show(t, d.int_ - .5, .3)); text('SQUARE 32', 1220, 625, { size: 44, color: Y, weight: '900' }); mono(fmt(2n ** 31n), 1220, 700, 66, Y); text('… JUST THE MIDDLE OF THE BOARD', 1220, 770, { size: 36, color: '#ddd', weight: '700', alpha: show(t, d.middle, .4) }); ctx.restore(); }
  if (t >= d.int_) {                                                                       // a pile of rice that grows with every doubling
    const a = show(t, d.int_, .5), h = 20 + 215 * ease.in(prog(t, d.int_ + .3, d.mountain + 2.5)), bx = 1220, by = 890; ctx.save(); ctx.globalAlpha *= a;
    ctx.fillStyle = '#f2ead3'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(bx - 330, by); ctx.quadraticCurveTo(bx - 70, by - h * .2, bx, by - h); ctx.quadraticCurveTo(bx + 70, by - h * .2, bx + 330, by); ctx.closePath(); ctx.fill(); ctx.stroke();
    const rr = rng(99); for (let i = 0; i < 160; i++) { const px = bx + (rr() - .5) * 620, py = by - rr() * h * .95; if (py < by - 6 && Math.abs(px - bx) < 320 * (1 - (by - py) / h)) rice(px, py, 1.2, rr() * 3.14); }
    text('63 DOUBLINGS', bx, 585, { size: 52, color: Y, weight: '900', alpha: show(t, d.mountain, .4) }); if (t >= d.mountain + 1.5) text('= A MOUNTAIN OF RICE', bx, 640, { size: 44, color: G, weight: '900', alpha: show(t, d.mountain + 1.5, .4) }); ctx.restore();
  }
}
MOOD[8] = [[0, 'idle'], [E.p9.q, 'think'], [E.p9.nine, 'shock'], [E.p9.int_, 'idle'], [E.p9.farmer, 'cheer']];
// ---------------------------------------------------------------------------------------------------------------------- 10 manholes
function sideView(t, cx, cy, d) {                                                           // cross-section: a lid resting on the ledge of a hole; seen along the diagonal the opening is 1.414x wider
  const w0 = 200, w1 = w0 * Math.SQRT2, widen = ease.inOut(prog(t, d.tilt + .2, d.tilt + 1.0)), ow = lerp(w0, w1, widen), tf = d.tilt + 1.2, fy = Math.max(0, t - tf), drop = Math.min(300, 1300 * fy * fy / 2), done = drop >= 300;
  ctx.save(); ctx.fillStyle = '#5b5f66'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.fillRect(cx - 330, cy, 330 - ow / 2, 70); ctx.strokeRect(cx - 330, cy, 330 - ow / 2, 70); ctx.fillRect(cx + ow / 2, cy, 330 - ow / 2, 70); ctx.strokeRect(cx + ow / 2, cy, 330 - ow / 2, 70);
  ctx.fillStyle = '#0b0b10'; ctx.fillRect(cx - ow / 2, cy + 70, ow, 270); ctx.strokeStyle = '#8a8f98'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx - ow / 2, cy + 70); ctx.lineTo(cx - ow / 2, cy + 340); ctx.moveTo(cx + ow / 2, cy + 70); ctx.lineTo(cx + ow / 2, cy + 340); ctx.stroke();
  ctx.fillStyle = '#9aa0a8'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; const ly = cy - 26 + drop; ctx.save(); ctx.translate(cx, ly + 13); ctx.rotate(done ? .04 : Math.min(.25, fy * .5)); roundRect(-125, -13, 250, 26, 6); ctx.fill(); ctx.stroke(); ctx.restore();
  text('LID', cx, cy - 70 + (drop > 0 ? 0 : 0), { size: 34, color: '#ccc', weight: '800', alpha: 1 - prog(drop, 0, 80) }); ctx.restore();
  return done;
}
function ch10(t) {
  const d = E.p10, g = GU[9], c = CH[9];
  bg(t, BGC[9]);
  headline(t, [[c.card1 - .2, 'WHY ARE MANHOLE COVERS ROUND?', Y], [d.because, 'A SQUARE COVER CAN FALL IN!', R], [d.circle, 'A CIRCLE NEVER CAN!', G]]);
  const pA = 1 - show(t, d.because - .2, .4);
  if (pA > 0) { ctx.save(); ctx.globalAlpha *= pA; const k = pop(t, c.card1 + .3, .5), k2 = pop(t, c.card1 + .6, .5); photo('manhole_square', 430, 500, 330 * k, { rot: -.06 }); photo('manhole_round', 1230, 500, 330 * k2, { rot: .1 }); text('SQUARE', 430, 720, { size: 44, color: '#ddd', font: MONO, alpha: k }); text('ROUND', 1230, 720, { size: 44, color: '#ddd', font: MONO, alpha: k2 }); lfCountdown(t, g[0], g[1], 830, 540, { color: ACC[9] }); ctx.restore(); }
  const L1 = show(t, d.because - .1, .4) * (1 - show(t, d.diag - .2, .3)), L2 = show(t, d.diag, .4) * (1 - show(t, d.tilt - .2, .3)), L3 = show(t, d.tilt, .4);
  if (L1 > 0) { ctx.save(); ctx.globalAlpha *= L1; sideView(0, 430, 470, d); text('SQUARE COVER ON ITS LEDGE', 430, 850, { size: 36, color: '#ddd', weight: '700' }); ctx.restore(); }
  if (L2 > 0) {                                                                                 // top view: side 1, diagonal 1.414
    ctx.save(); ctx.globalAlpha *= L2; const s = 260, cx = 430, cy = 520; ctx.fillStyle = '#3a3f48'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.fillRect(cx - s / 2, cy - s / 2, s, s); ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
    const dg = ease.out(prog(t, d.diag + .3, d.diag + 1.3)); line(cx - s / 2, cy - s / 2, cx - s / 2 + s * dg, cy - s / 2 + s * dg, Y, 9, 14);
    text('1', cx, cy + s / 2 + 40, { size: 56, color: '#fff', weight: '900' }); text('SIDE', cx, cy + s / 2 + 90, { size: 32, color: '#ccc', weight: '700' }); if (dg > .8) { text('1.414', cx + s / 2 + 110, cy - 10, { size: 64, color: Y, weight: '900', glow: Y, glowBlur: 16 }); text('DIAGONAL', cx + s / 2 + 110, cy + 42, { size: 32, color: Y, weight: '700' }); } ctx.restore();
  }
  if (L3 > 0) { ctx.save(); ctx.globalAlpha *= L3; const done = sideView(t, 430, 470, d); text('TURN IT DIAGONALLY…', 430, 850, { size: 36, color: Y, weight: '800', alpha: 1 - prog(t, d.tilt + 1.2, d.tilt + 1.6) }); if (done) withPop(t, d.tilt + 1.2 + Math.sqrt(2 * 300 / 1300), 430, 400, () => text('CLANG!', 0, 0, { size: 96, color: R, stroke: '#000', strokeW: 16, glow: R, glowBlur: 24, weight: '900', rot: -.08 }), .4); ctx.restore(); }
  const R1 = show(t, d.circle, .5);
  if (pA > 0 && t >= d.because - .2) { ctx.save(); ctx.globalAlpha *= (1 - R1) * show(t, d.because, .3); photo('manhole_round', 1230, 500, 330, { rot: .1 }); text('ROUND', 1230, 720, { size: 44, color: '#ddd', font: MONO }); ctx.restore(); }
  else if (t >= d.because - .2 && R1 < 1) { ctx.save(); ctx.globalAlpha *= (1 - R1) * show(t, d.because, .3); photo('manhole_round', 1230, 500, 330, { rot: .1 }); text('ROUND', 1230, 720, { size: 44, color: '#ddd', font: MONO }); ctx.restore(); }
  if (R1 > 0) {                                                                                    // constant width: a rotating diameter always has the same length
    ctx.save(); ctx.globalAlpha *= R1; const cx = 1230, cy = 500, r = 160, a = (t - d.circle) * 1.1; ctx.fillStyle = '#6d727a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke();
    line(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, Y, 9, 14); dot(cx - Math.cos(a) * r, cy - Math.sin(a) * r, 11, Y); dot(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 11, Y);
    text('SAME WIDTH', cx, cy + r + 70, { size: 44, color: Y, weight: '900' }); text('IN EVERY DIRECTION', cx, cy + r + 120, { size: 36, color: Y, weight: '700' }); if (t >= d.never) withPop(t, d.never, cx, cy + r + 200, () => text('IT NEVER FALLS IN ✓', 0, 0, { size: 52, color: G, stroke: '#000', strokeW: 12, weight: '900', glow: G, glowBlur: 16 }), .4); ctx.restore();
  }
}
MOOD[9] = [[0, 'idle'], [E.p10.q, 'think'], [E.p10.because, 'shock'], [E.p10.circle, 'idle']];
function holeStick(t) {                                                                        // Stick falls through the square cover (p10c): the lid drops, he follows, then his head peeks out of the hole
  const d = E.p10, f = Math.max(0, t - d.hole), y = STY + Math.min(1600, 2600 * f * f / 2), lidT = d.hole - .9;
  if (t < d.hole) { ctx.save(); ctx.fillStyle = '#9aa0a8'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.globalAlpha *= show(t, lidT, .3); roundRect(STX - 85, STY - 4, 170, 20, 5); ctx.fill(); ctx.stroke(); ctx.restore(); host(t, 9, { mood: 'shock' }); return; }
  if (f < .95) { ctx.save(); ctx.fillStyle = '#9aa0a8'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.translate(STX, STY + Math.min(1600, 2600 * f * f / 2) + 6); ctx.rotate(f * 3); roundRect(-85, -10, 170, 20, 5); ctx.fill(); ctx.stroke(); ctx.restore(); host(t, 9, { mood: 'shock', y: y }); return; }
  ctx.save(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(STX, 940, 120, 26, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#8a8f98'; ctx.lineWidth = 6; ctx.stroke(); ctx.beginPath(); ctx.rect(0, 0, W, 945); ctx.clip(); host(t, 9, { mood: 'cry', y: 940 + 150 - Math.min(1, (f - .95) * 3) * 0 }); ctx.restore();
}
// ---------------------------------------------------------------------------------------------------------------------- intro / outro / thumbnail
const OUT_T = [['254 > 226', 'PIZZA'], ['50 KG', 'WATERMELONS'], ['3 SOCKS', 'DARK DRAWER'], ['SWITCH = 2/3', 'MONTY HALL'], ['23 PEOPLE', 'BIRTHDAYS'], ['0.999… = 1', 'REPEATING'], ['15.9 CM', 'THE ROPE'], ['∞ + 1', 'HOTEL'], ['9.2 × 10' + sup(18), 'RICE'], ['√2 = 1.414', 'MANHOLES']];
function outro(t) {
  const d = E.outro; bg(t, '#2a1230');
  OUT_T.forEach(([v, l], i) => { const t0 = d.o1 + .3 + i * .28, k = pop(t, t0, .35); if (t < t0) return; const c = i % 5, r = Math.floor(i / 5), x = 110 + c * 340, y = 105 + r * 165; ctx.save(); ctx.translate(x + 150, y + 75); ctx.scale(k, k); lfPanel(-150, -75, 300, 150, { fill: 'rgba(0,0,0,.55)', stroke: ACC[i] }); text(String(i + 1), -112, -38, { size: 46, color: ACC[i], weight: '900' }); text(v, 10, 4, { size: v.length > 9 ? 34 : 44, color: '#fff', weight: '900' }); text(l, 0, 48, { size: 26, color: '#bbb', weight: '700' }); ctx.restore(); });
  const m = t >= d.o2 ? 'dizzy' : 'shock'; ctx.save(); brainIcon(300, 735, 2.3, 1, { t }); ctx.restore();
  host(t, 0, { x: 300, y: 1040, s: 1.35, mood: t >= d.o4 ? 'cheer' : m, dir: 1 });
  sayBubble(t, C, 'o2', ['Completely.', 'Send help.'], 300, 655, { size: 44 }); sayBubble(t, C, 'o4', ['Watch out for', 'square manholes!'], 300, 655, { size: 44 });
  if (t >= d.o3) { commentPrompt(t, d.o3 + .2, 660, { x: 1160, title: 'WRITE ITS NUMBER: 1–10', chips: [] }); subscribeCTA(t, d.o3i[2][0] - .2, 1160, 880, { click: 1.3 }); }
}
function thumb() {                                                                              // thumbnail (render with --stills -1, scale to 1280x720)
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(W * .45, H * .4, 80, W * .45, H * .4, 1300); g.addColorStop(0, '#5a1d7a'); g.addColorStop(.55, '#25103a'); g.addColorStop(1, '#050208'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text('10', 335, 290, { size: 420, color: Y, weight: '900', glow: Y, glowBlur: 40, stroke: '#000', strokeW: 30 });
  text('MATH', 1170, 150, { size: 175, color: '#fff', weight: '900', stroke: '#000', strokeW: 28 }); text('PARADOXES', 1170, 318, { size: 160, color: '#fff', weight: '900', stroke: '#000', strokeW: 28 });
  text('THAT MELT YOUR BRAIN', 1150, 480, { size: 80, color: R, weight: '900', glow: R, glowBlur: 24, stroke: '#000', strokeW: 20 });
  brainIcon(1750, 145, 3.3, .9, { t: 0 });
  photo('pizza', 250, 830, 330, { rot: .2 }); photo('watermelon', 600, 840, 250, { rot: -.12 }); photo('sock_red', 810, 830, 110, { rot: .3 }); photo('sock_blue', 940, 850, 135, { rot: -.2 }); photo('manhole_round', 1190, 830, 300, { rot: .1 }); photo('manhole_square', 1480, 830, 290, { rot: -.08 });
  drawStick({ x: 1790, y: 1070, s: 2.2, dir: -1, color: '#fff', outline: '#000', outlineW: 5, lw: 9, headFill: '#fff', faceColor: '#111', pose: { lean: -3, armF: [128, 12], armB: [-128, -12], legF: [8, 6], legB: [-8, 6] }, face: { eyes: 'x', mouth: 'o', look: 0 } });
}
// ---------------------------------------------------------------------------------------------------------------------- frame
const CHFN = [ch1, ch2, ch3, ch4, ch5, ch6, ch7, ch8, ch9, ch10];
const BUBBLES = [['p1e', ['I have been lied', 'to my whole life.']], ['p2d', ['My brain just', 'left the chat.']], ['p3d', ['So the washing', 'machine is cheating.']], ['p4e', ['So the goat is', 'the hero of this story.']], ['p5d', ['So at every party,', 'someone has my birthday.', 'Awkward.']], ['h2', ['I got zero. But', 'I was very confident.']], ['p6d', ['That feels like', 'cheating.']], ['p7d', ['The Earth is just a', 'very big basketball.']], ['p8d', ['Infinity is not a number.', 'Infinity is a lifestyle.']], ['p9d', ['Never play chess', 'with a rice farmer.']], ['p10c', ['Whoa! Help!', 'I am in the hole!']]];
function draw(t) {
  if (t < 0) { thumb(); return; }
  const ci = (() => { for (let i = 9; i >= 0; i--) if (t >= CH[i].t0) return i; return -1; })(), outroT = t >= E.outro.o1, endT = t >= E.outro.end;
  if (endT) bg(t, '#2a1230');
  else if (outroT) outro(t);
  else if (ci < 0) { intro(t); host(t, 0, { mood: t >= E.intro.in3 && t < E.intro.in4 ? 'shock' : 'idle' }); hsay(t, 'in3', ['Is it going', 'to hurt?']); }
  else { CHFN[ci](t); if (ci === 9 && t >= E.p10.hole - .9) holeStick(t); else host(t, ci); for (const [id, lines] of BUBBLES) if (!(id === 'p10c' && false)) hsay(t, id, lines, id === 'p10c' ? { top: STY - 20 } : {}); }
  if (!outroT && ci >= 0) { const c = CH[ci]; lfCard(t, c.t0, c.card1, ci + 1, TITLES[ci], { style: 'math', color: ACC[ci], size: 92 }); }
  if (!endT && (ci >= 0 || outroT)) brainMeter(t, outroT);
  lfHUD(t, { index: outroT || ci < 0 ? -1 : ci, count: 10, chapters: CH, style: 'math', color: Y });
  lfCaptions(caps, t);
  if (endT) { lfEndScreen(t, E.outro.end, { l1: '10 MORE PARADOXES', l2: 'MATH BITES', l3: 'SUBSCRIBE' }); ctx.save(); ctx.globalAlpha *= ease.out(prog(t, E.outro.end, E.outro.end + .5)); host(t, 0, { x: 1560, y: 1065, s: 1.45, mood: 'cheer', dir: -1 }); ctx.restore(); }
}
