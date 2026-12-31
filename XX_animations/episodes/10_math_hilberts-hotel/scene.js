// Episode 10 - "Hilbert's hotel" (Math Bites #8). Black background, yellow / light green / red / blue.
// Rooms 1..6 are visible, the sixth is cut by the right screen edge (the hotel goes on forever).
// Every guest position is computed from the room number it moves from / to.
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'i1', text: 'Imagine a hotel with infinitely many rooms. And every single room is full.' },
  { cue: 'i2', text: 'A new guest arrives. Normally: sorry, no vacancy. But Hilbert\'s hotel has a trick.' },
  { cue: 'i3', text: 'Everyone moves one room up. Room one goes to room two, room two to room three, and so on, forever.' },
  { cue: 'i4', text: 'Room one is free. The new guest moves in. A full hotel, with a free room.' },
  { cue: 'i5', text: 'Even infinitely many new guests fit. Everyone moves to double their room number, and all the odd rooms are free.' },
  { cue: 'i6', text: 'Infinity is strange. Follow for more.' },
]);

// ------------------------------------------------------------------ geometry
const NR = 6, PITCH = 190, RX = n => 105 + PITCH * (n - 1);      // room n -> x centre
const DOOR_Y = 710, GUEST_Y = 722, LANE_Y = 470, NUM_Y = 585;
const SIGN = { x: 590, y: LANE_Y, w: 440, h: 90 };
const STOP_X = SIGN.x - SIGN.w / 2 - 34 - 4;                     // where the new guest bumps against the sign
const sm = k => k * k * (3 - 2 * k);                             // smoothstep
const show = (t, t0) => ease.out(prog(t, t0, t0 + .6));
const winA = (t, a, b, fi = .4, fo = .4) => (a <= 0 ? 1 : prog(t, a, a + fi)) * (1 - prog(t, b - fo, b));

// ------------------------------------------------------------------ pieces
function door(n, t, free) {
  const x = RX(n);
  ctx.save(); ctx.translate(x, DOOR_Y);
  const f = free;
  ctx.fillStyle = f > 0 ? `rgba(124,255,107,${.08 + .10 * f})` : 'rgba(62,166,255,.10)';
  roundRect(-75, -100, 150, 200, 16); ctx.fill();
  ctx.strokeStyle = f > 0.5 ? G : B; ctx.lineWidth = f > .5 ? 7 : 5; ctx.shadowColor = f > .5 ? G : B; ctx.shadowBlur = f > .5 ? 16 : 8;
  ctx.stroke(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff99'; ctx.beginPath(); ctx.arc(48, 12, 6, 0, 7); ctx.fill();
  if (f > 0) text('free', 0, 70, { size: 36, color: G, alpha: f });
  ctx.restore();
  text(String(n), x, NUM_Y, { size: 50, color: '#fff', font: MONO, alpha: .9 });
}
function guest(x, y, label, col, alpha = 1, r = 34) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha;
  dot(x, y, r, col, 14);
  text(String(label), x, y + 2, { size: label === '+' ? 48 : 34, color: '#000', font: MONO });
  ctx.restore();
}
function sign(t) {
  const out = 1 - prog(t, C.i5.start - .1, C.i5.start + .4);
  if (t < E.sign || out <= 0) return;
  const green = t >= E.free1 && t < E.full_t;
  const col = green ? G : R, label = green ? 'VACANCY' : 'NO VACANCY';
  const pop = ease.outBack(prog(t, E.sign, E.sign + .5));
  const flash = [E.bump1, E.bump2, E.full_t, E.free1].reduce((a, b) => Math.max(a, t >= b && t < b + .5 ? 1 - (t - b) / .5 : 0), 0);
  ctx.save(); ctx.globalAlpha *= out * clamp(pop * 1.4); ctx.translate(SIGN.x, SIGN.y); ctx.scale(pop, pop);
  ctx.fillStyle = col === R ? 'rgba(255,59,48,.16)' : 'rgba(124,255,107,.16)';
  ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.shadowColor = col; ctx.shadowBlur = 16 + 24 * flash;
  roundRect(-SIGN.w / 2, -SIGN.h / 2, SIGN.w, SIGN.h, 20); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  text(label, 0, 3, { size: 56, color: col, glow: col, glowBlur: 12 + 16 * flash });
  ctx.restore();
}
function titleText(t, s, col, a0, a1, y = 290, size = 80) {
  const a = winA(t, a0, a1);
  if (a > 0) text(s, 540, y, { size, color: col, glow: col, glowBlur: 14, alpha: a });
}

// ------------------------------------------------------------------ the hotel
function hotel(t) {
  // titles
  titleText(t, 'HILBERT\'S HOTEL', Y, 0, C.i2.start + .5);
  text('infinitely many rooms', 540, 360, { size: 42, color: '#fff', alpha: .85 * winA(t, .3, C.i2.start + .5) });
  titleText(t, 'THE TRICK', G, E.trick, E.labn, 290, 84);
  titleText(t, 'n → n + 1', G, E.labn, C.i5.start + .2, 290, 96);
  titleText(t, '∞ new guests', B, C.i5.start + .1, E.jump0 + .1, 290, 84);
  titleText(t, 'n → 2n', G, E.jump0 - .05, C.i6.start - .1, 290, 96);

  // which rooms are free (green glow)
  const freeAmt = n => {
    let f = 0;
    if (n === 1 && t >= E.free1) f = Math.max(f, prog(t, E.free1, E.free1 + .4) * (1 - prog(t, E.movein + .6, E.movein + .9)));
    if (n % 2 === 1 && t >= E.oddfree) {
      const k = (n + 1) / 2, arr = E.drop0 + (k - 1) * E.drop_dt + E.drop_d;
      f = Math.max(f, prog(t, E.oddfree, E.oddfree + .4) * (1 - prog(t, arr - .3, arr)));
    }
    return f;
  };
  for (let n = 1; n <= NR; n++) door(n, t, freeAmt(n));
  sign(t);

  // arrows n -> n+1 under the row, drawn with the wave
  const arrA = 1 - prog(t, E.free1 + .5, E.free1 + 1.2);
  if (arrA > 0) {
    ctx.save(); ctx.globalAlpha *= arrA;
    for (let n = 1; n <= NR; n++) {
      const s0 = E.wave0 + (n - 1) * E.wave_dt, p = sm(prog(t, s0, s0 + E.wave_d));
      if (p <= 0) continue;
      const x0 = RX(n), x1 = RX(n + 1), y0 = 835, cy = 925, pts = [];
      for (let i = 0; i <= 24 * p; i++) { const u = i / 24, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; pts.push([a * x0 + b * (x0 + x1) / 2 + c * x1, a * y0 + b * cy + c * y0]); }
      polyline(pts, G, 5, 8);
      if (p > .98) { const q = pts[pts.length - 1]; ctx.save(); ctx.fillStyle = G; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0] - 22, q[1] - 6); ctx.lineTo(q[0] - 8, q[1] - 22); ctx.closePath(); ctx.fill(); ctx.restore(); }
      const lt = n === 1 ? E.lab12 : n === 2 ? E.lab23 : E.labn + (n - 3) * .2;
      if (t >= lt) withPop(t, lt, (x0 + x1) / 2, 905, () => text(`${n} → ${n + 1}`, 0, 0, { size: 36, color: G }), .5);
    }
    ctx.restore();
  }

  // guests, phase 1..4 (before the doubling)
  const dbl = t >= C.i5.start;
  if (!dbl) {
    for (let n = 1; n <= NR; n++) {
      const t0 = E.guests + (n - 1) * .12;
      if (t < t0) continue;
      const s0 = E.wave0 + (n - 1) * E.wave_dt, p = sm(prog(t, s0, s0 + E.wave_d));
      const pp = popIn(t, t0, .5);
      ctx.save(); ctx.globalAlpha *= pp.a;
      const x = RX(n) + PITCH * p;
      ctx.translate(x, GUEST_Y); ctx.scale(pp.k, pp.k); ctx.translate(-x, -GUEST_Y);
      guest(x, GUEST_Y, p <= 0 ? n : p >= 1 ? n + 1 : '', Y);
      ctx.restore();
    }
    // the new guest (blue); walks in, bumps twice, later moves into room 1 (light green)
    if (t >= E.enter) {
      let x = lerp(-60, STOP_X, ease.out(prog(t, E.enter, E.enter + .9))), y = LANE_Y, col = B, lab = '+';
      for (const b of [E.bump1, E.bump2]) x -= 44 * Math.sin(Math.PI * prog(t, b, b + .5));
      if (t >= E.movein) {
        const k = sm(prog(t, E.movein, E.movein + .9));
        x = lerp(STOP_X, RX(1), k); y = lerp(LANE_Y, GUEST_Y, k);
        if (k >= 1) { col = G; lab = '1'; }
      }
      if (t < C.i5.start) guest(x, y, lab, col);
    }
  } else {
    // phase 5: every guest in room m jumps to room 2m; new guests drop into the odd rooms
    for (let m = 1; m <= NR; m++) {
      const s0 = E.jump0 + (m - 1) * E.jump_dt, p = sm(prog(t, s0, s0 + E.jump_d));
      const x = RX(m) + (RX(2 * m) - RX(m)) * p, y = GUEST_Y - (50 + 22 * m) * Math.sin(Math.PI * p);
      const lab = p <= 0 ? m : p >= 1 ? 2 * m : '';
      if (m === 1) { guest(x, y, lab, G, 1 - prog(t, C.i5.start, C.i5.start + .5)); guest(x, y, lab, Y, prog(t, C.i5.start, C.i5.start + .5)); }
      else guest(x, y, lab, Y);
    }
    for (let k = 1; k <= NR; k++) {
      const t0 = E.newq + (k - 1) * .12;
      if (t < t0) continue;
      const s0 = E.drop0 + (k - 1) * E.drop_dt, p = sm(prog(t, s0, s0 + E.drop_d));
      const pp = popIn(t, t0, .5);
      const x = RX(k) + (RX(2 * k - 1) - RX(k)) * p, y = lerp(LANE_Y, GUEST_Y, p);
      ctx.save(); ctx.globalAlpha *= pp.a; ctx.translate(x, y); ctx.scale(pp.k, pp.k); ctx.translate(-x, -y);
      guest(x, y, '+', B); ctx.restore();
    }
  }

  // i4 payoff words
  const f1 = show(t, E.full_t), f2 = show(t, E.free_t), o = 1 - prog(t, C.i5.start - .2, C.i5.start + .3);
  if (f1 > 0) { ctx.save(); ctx.globalAlpha *= o; withPop(t, E.full_t, 540, 940, () => text('a full hotel', 0, 0, { size: 76, color: R, glow: R, glowBlur: 14 }), .6); ctx.restore(); }
  if (f2 > 0) { ctx.save(); ctx.globalAlpha *= o; withPop(t, E.free_t, 540, 1030, () => text('+ a free room', 0, 0, { size: 64, color: G, glow: G, glowBlur: 14 }), .6); ctx.restore(); }
}

// ------------------------------------------------------------------ finale
function finale(t) {
  const a = show(t, E.inf_big);
  if (a <= 0) return;
  const s = lerp(.85, 1, ease.outBack(prog(t, E.inf_big, E.inf_big + .8)));
  ctx.save(); ctx.translate(540, 520); ctx.scale(s, s); text('∞', 0, 0, { size: 400, color: Y, glow: Y, glowBlur: 30, alpha: a }); ctx.restore();
  withPop(t, E.l1, 540, 790, () => textRuns([{ s: '∞ + 1 = ', color: '#fff' }, { s: '∞', color: G }], 0, 0, 76, MONO), .6);
  withPop(t, E.l2, 540, 890, () => textRuns([{ s: '∞ + ∞ = ', color: '#fff' }, { s: '∞', color: G }], 0, 0, 76, MONO), .6);
  followPill(t, E.follow, 540, 1010);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #8', 540, 146, { size: 30, color: Y, alpha: .75 });
  const ha = 1 - prog(t, C.i6.start - .2, C.i6.start + .5);
  if (ha > 0) { ctx.save(); ctx.globalAlpha *= ha; hotel(t); ctx.restore(); }
  finale(t);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
