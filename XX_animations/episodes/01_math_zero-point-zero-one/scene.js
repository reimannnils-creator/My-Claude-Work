// Episode 01 - "0.000...1" (math). Black background, yellow / light green / red / blue.
const Y = '#FFD60A', G = '#7CFF6B', R = '#FF3B30', B = '#3EA6FF';
const E = TL.events;
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = n => String(n).split('').map(d => SUP[+d]).join('');

const caps = buildCaptions([
  { cue: 'm1', text: 'Zero point zero zero zero, with infinitely many zeros, and then a one at the end. How big is that number?' },
  { cue: 'm2', text: "Trick question! Infinite zeros never end, so there's nowhere to put the one. That number is exactly zero." },
  { cue: 'm3', text: 'Now the weird part. Zero point nine nine nine, repeating forever, is exactly one.' },
  { cue: 'm4', text: "Here's why. One third is zero point three three three. Multiply by three, and you get zero point nine nine nine. But three thirds is also just... one." },
  { cue: 'm5', text: 'The gap shrinks below any size you can name. That vanishing sliver is called an infinitesimal, and it powers all of calculus.' },
  { cue: 'm6', text: 'Next time: does pi hide inside every river? Follow for more math magic!' },
]);

// ------------------------------------------------------------------ helpers
const win = (t, a, b, fi = .2, fo = .25) => prog(t, a, a + fi) * (1 - prog(t, b - fo, b));
function burst(x, y, t0, t, color, n = 30, speed = 520, life = .9, seed = 1) {
  const age = t - t0;
  if (age < 0 || age > life) return;
  const r = rng(seed);
  ctx.save();
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, v = speed * (.35 + r() * .65), sz = 5 + r() * 9;
    ctx.globalAlpha = 1 - age / life;
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * v * age, y + Math.sin(a) * v * age + 260 * age * age, sz * (1 - age / life * .5), 0, 7);
    ctx.fill();
  }
  ctx.restore();
}
function ring(x, y, t0, t, color, maxR = 220, life = .7, lw = 10) {
  const age = t - t0;
  if (age < 0 || age > life) return;
  const k = age / life;
  ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = color; ctx.lineWidth = lw * (1 - k * .6);
  ctx.shadowColor = color; ctx.shadowBlur = 20;
  ctx.beginPath(); ctx.arc(x, y, maxR * ease.out(k), 0, 7); ctx.stroke(); ctx.restore();
}
function textRuns(runs, cx, y, size, font = MONO, extra = {}) {
  const w = runs.map(r => measure(r.s, size, 'bold', font));
  let x = cx - w.reduce((a, b) => a + b, 0) / 2;
  runs.forEach((r, i) => {
    text(r.s, x, y, { size, font, color: r.color, glow: r.glow ?? r.color, align: 'left', ...extra });
    x += w[i];
  });
}
// "0.000..." style row that zooms out to fit as more digits arrive
function digitRow(prefix, glyph, times, t, x0, y, size, color, maxW) {
  const n = times.filter(z => z <= t).length;
  const m = Math.min(n, 600), cw = size * .602;
  const full = (prefix.length + m + (n > 5 ? 1 : 0)) * cw;
  const sc = Math.min(1, maxW / full);
  ctx.save();
  ctx.translate(x0, y); ctx.scale(sc, sc);
  ctx.font = `bold ${size}px ${MONO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (sc > .2) { ctx.shadowColor = color; ctx.shadowBlur = 24; }
  ctx.fillText(prefix + glyph.repeat(m) + (n > 5 ? '…' : ''), 0, 0);
  if (n > 0 && n <= 600 && t - times[n - 1] < .18) {
    ctx.fillStyle = '#fff';
    ctx.fillText(glyph, (prefix.length + m - 1) * cw, 0);
  }
  ctx.restore();
  return { n, sc, w: full * sc };
}

// ------------------------------------------------------------------ host stickman
const POSES = {
  idle: { armF: [12, 14], armB: [-12, 12], lean: 0 },
  think: { armF: [38, 132], armB: [-10, 10], lean: 3 },
  shrug: { armF: [55, 70], armB: [-55, -70], lean: -2 },
  point: { armF: [98, 4], armB: [-12, 10], lean: 4 },
  cheer: { armF: [158, 8], armB: [-158, -8], lean: 0 },
  wave: { armF: [150, 25], armB: [-12, 10], lean: 0 },
};
const FACES = {
  smile: { eyes: 'dot', mouth: 'smile' }, flat: { eyes: 'dot', mouth: 'flat' }, wow: { eyes: 'wide', mouth: 'o' },
  big: { eyes: 'happy', mouth: 'big' }, hmm: { eyes: 'dot', mouth: 'frown' },
};
const HOST_KF = [
  [0, 'idle', 'smile'],
  [cue('m1').speech[0] + .5, 'think', 'flat'],
  [E.red1_in, 'think', 'wow'],
  [E.q_in, 'shrug', 'hmm'],
  [cue('m2').speech[0], 'cheer', 'big'],
  [cue('m2').speech[0] + 1.2, 'point', 'smile'],
  [E.m2_flicker, 'shrug', 'hmm'],
  [E.m2_snap, 'cheer', 'big'],
  [cue('m3').speech[0], 'point', 'smile'],
  [E.m3_eq, 'cheer', 'big'],
  [cue('m4').speech[0], 'point', 'smile'],
  [E.m4_x3, 'shrug', 'wow'],
  [E.m4_one, 'cheer', 'big'],
  [cue('m5').speech[0], 'think', 'flat'],
  [E.m5_word, 'point', 'smile'],
  [E.m5_calc, 'cheer', 'big'],
  [cue('m6').speech[0], 'wave', 'big'],
  [E.m6_follow, 'point', 'smile'],
];
function hostPose(t) {
  let i = 0;
  while (i + 1 < HOST_KF.length && HOST_KF[i + 1][0] <= t) i++;
  const cur = HOST_KF[i], prev = HOST_KF[Math.max(0, i - 1)];
  const k = i === 0 ? 1 : ease.inOut(prog(t, cur[0], cur[0] + .35));
  const a = POSES[prev[1]], b = POSES[cur[1]];
  const mix = (p, q) => p.map((v, j) => lerp(v, q[j], k));
  return { pose: { armF: mix(a.armF, b.armF), armB: mix(a.armB, b.armB), lean: lerp(a.lean, b.lean, k) }, face: FACES[cur[2]], name: cur[1] };
}
function host(t) {
  const { pose, face, name } = hostPose(t);
  const speaking = Object.values(TL.cues).some(c => c.speech && t >= c.speech[0] && t <= c.speech[1]);
  pose.lean += Math.sin(t * 2.1) * 1.2 + (speaking ? Math.sin(t * 8) * 1.2 : 0);
  if (name === 'wave') pose.armF[0] += Math.sin(t * 11) * 14;
  if (name === 'cheer') pose.air = Math.abs(Math.sin(t * 8)) * 12;
  drawStick({ x: 175, y: 1545, s: 1.25, color: Y, lw: 9, glow: 14, pose, face });
}

// ------------------------------------------------------------------ scene 1: 0.000...1
function scene1(t) {
  const m = cue('m1'), s0 = m.speech[0];
  const hook = 1 - prog(t, s0 + .2, s0 + .6);
  if (hook > 0) {
    ctx.save(); ctx.globalAlpha = hook;
    ctx.translate(540, 640); ctx.scale(1 + (1 - hook) * .25, 1 + (1 - hook) * .25);
    text('0.000…', -400, 0, { size: 190, font: MONO, color: Y, glow: Y, align: 'left' });
    text('1', 286, 0, { size: 190, font: MONO, color: R, glow: R, align: 'left' });
    ctx.restore();
  }
  const rowA = prog(t, s0 + .3, s0 + .6);
  if (rowA > 0) {
    ctx.save();
    const dim = 1 - .7 * prog(t, E.q_in, E.q_in + .3);
    ctx.globalAlpha *= rowA * dim;
    const r = digitRow('0.', '0', E.zeros, t, 80, 640, 190, Y, 760);
    // brace under the row: "infinitely many zeros"
    const ba = prog(t, s0 + 1.95, s0 + 2.3) * (1 - prog(t, E.red1_out, E.red1_out + .3));
    if (ba > 0 && r.n > 8) {
      ctx.globalAlpha *= ba;
      glowLine([[80 + 230 * r.sc, 760], [80 + 230 * r.sc, 780], [80 + r.w, 780], [80 + r.w, 760]], B, 7, 12);
      text('infinitely many zeros', 80 + (r.w + 230 * r.sc) / 2, 835, { size: 52, color: B, glow: B });
    }
    ctx.restore();
  }
  // the red 1 that gets pushed out of the picture
  if (t >= E.red1_in) {
    const k = ease.outBack(prog(t, E.red1_in, E.red1_in + .3));
    const out = Math.max(0, t - E.red1_out);
    const x = 950 + out * out * 3400 + (out === 0 ? Math.sin(t * 70) * 5 : 0);
    if (x < 1500) {
      ctx.save();
      ctx.translate(x, 640 - out * out * 200); ctx.rotate(out * 7); ctx.scale(k, k);
      text('1', 0, 0, { size: 260, font: MONO, color: R, glow: R });
      ctx.restore();
    }
    ring(950, 640, E.red1_in, t, R, 170);
  }
  if (t >= E.q_in) {
    const k = ease.outElastic(prog(t, E.q_in, E.q_in + .6));
    ctx.save(); ctx.translate(540, 800); ctx.scale(k, k); ctx.rotate(Math.sin(t * 6) * .05);
    text('?', 0, 0, { size: 520, color: Y, glow: Y, glowBlur: 50 });
    ctx.restore();
  }
}

// ------------------------------------------------------------------ scene 2: number line, zoom toward 0
function scene2(t) {
  const m = cue('m2'), s0 = m.speech[0];
  const th = prog(t, s0, s0 + .15) * (1 - prog(t, s0 + .85, s0 + 1.1));
  if (th > 0) text('TRICK QUESTION!', 540, 420, { size: 84, color: Y, glow: Y, alpha: th });
  const X0 = 140, AX = 700, SC = 560, AY = 700;
  const z = t < E.m2_zoom0 ? 0 : E.m2_zk * Math.pow(t - E.m2_zoom0, 3);
  const snapK = ease.in(prog(t, E.m2_snap, E.m2_snap + .22));
  glowLine([[90, AY], [990, AY]], B, 6, 10);
  // tick conveyor: ticks at 10^-j slide away from 0 as we zoom
  const j0 = Math.max(0, Math.floor(z) - 1);
  for (let j = j0; j <= Math.floor(z) + 7; j++) {
    const x = X0 + SC * Math.pow(10, z - j);
    if (x > 1000 || x < X0 + 4) continue;
    glowLine([[x, AY - 22], [x, AY + 22]], B, 5, 8);
    if (x - X0 > 90) text(j === 0 ? '1' : '10⁻' + sup(j), x, AY + 70, { size: 38, color: B, alpha: .9 });
  }
  glowCircle(X0, AY, 20, Y, 30);
  text('0', X0, AY + 74, { size: 64, color: Y, glow: Y });
  if (t < E.m2_snap + .25) {
    const fl = t > E.m2_flicker && t < E.m2_snap ? .35 + .65 * Math.abs(Math.sin((t - E.m2_flicker) * 14)) : 1;
    const dx = lerp(AX, X0, snapK), nz = Math.floor(z);
    ctx.save(); ctx.globalAlpha *= fl;
    glowCircle(dx, AY, 24, R, 40);
    const val = nz <= 4 ? '0.' + '0'.repeat(nz) + '1' : '10⁻' + sup(nz);
    if (snapK < .5) text(val, dx, AY - 85, { size: 54, font: MONO, color: R, glow: R });
    ctx.restore();
    if (t > E.m2_flicker && t < E.m2_snap && snapK === 0) text('?', AX + 150, AY - 150, { size: 130, color: Y, glow: Y, alpha: .9 });
  }
  if (z > 0.3 && t < E.m2_snap) {
    const f = Math.floor(z), zoom = f < 6 ? '×' + Math.pow(10, f).toLocaleString('en-US') : '×10' + sup(f);
    text('ZOOM ' + zoom, 540, 500, { size: 54, color: B, glow: B });
  }
  ring(X0, AY, E.m2_snap + .2, t, Y, 240, .8);
  burst(X0, AY, E.m2_snap + .2, t, Y, 36, 560, .9, 4);
  if (t >= E.m2_eq) {
    const k = ease.outBack(prog(t, E.m2_eq, E.m2_eq + .35));
    ctx.save(); ctx.translate(540, 940); ctx.scale(k, k);
    textRuns([{ s: '0.000…1', color: R }, { s: ' = ', color: '#fff' }, { s: '0', color: G }], 0, 0, 100);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ scene 3: 0.999... = 1
function scene3(t) {
  digitRow('0.', '9', E.nines, t, 80, 520, 190, Y, 800);
  if (t >= E.m3_eq) {
    const k = ease.outBack(prog(t, E.m3_eq, E.m3_eq + .4));
    ctx.save(); ctx.translate(540, 820); ctx.scale(k, k);
    textRuns([{ s: '= ', color: '#fff' }, { s: '1', color: G }], 0, 0, 330);
    ctx.restore();
    burst(540, 820, E.m3_eq, t, G, 44, 640, 1, 7);
    ring(540, 820, E.m3_eq, t, G, 330, .9);
  }
}

// ------------------------------------------------------------------ scene 4: thirds
function scene4(t) {
  const CX = 540, CY = 450, RR = 215;
  const cols = [B, G, Y];
  const ghost = prog(t, cue('m4').speech[0] + .5, cue('m4').speech[0] + .9);
  const times = [E.m4_sec1, E.m4_sec2, E.m4_sec3];
  const sector = (i, r) => {
    ctx.beginPath(); ctx.moveTo(CX, CY);
    ctx.arc(CX, CY, r, rad(-90 + 120 * i), rad(-90 + 120 * (i + 1))); ctx.closePath();
  };
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.globalAlpha *= ghost * .3; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; sector(i, RR); ctx.stroke();
    ctx.restore();
    if (t >= times[i]) {
      const k = ease.outBack(prog(t, times[i], times[i] + .35));
      ctx.save();
      ctx.fillStyle = cols[i]; ctx.shadowColor = cols[i]; ctx.shadowBlur = 26;
      ctx.lineWidth = 9; ctx.strokeStyle = '#000';
      sector(i, RR * k); ctx.fill(); ctx.stroke();
      ctx.restore();
      const a = rad(-90 + 120 * i + 60);
      if (k > .6) text('0.333…', CX + Math.cos(a) * RR * .6, CY + Math.sin(a) * RR * .6, { size: 50, font: MONO, color: '#04110a' });
    }
  }
  if (t >= E.m4_one) {
    ctx.save(); ctx.globalAlpha *= ease.out(prog(t, E.m4_one, E.m4_one + .3));
    glowCircle(CX, CY, RR + 14, G, 40, false, 10);
    ctx.restore();
    burst(CX, CY, E.m4_one, t, G, 44, 680, 1, 11);
  }
  if (t >= E.m4_x3 && t < E.m4_sum + .3) {
    const k = ease.outBack(prog(t, E.m4_x3, E.m4_x3 + .3));
    ctx.save(); ctx.translate(925, 450); ctx.scale(k, k); ctx.rotate(Math.sin(t * 9) * .06);
    text('×3', 0, 0, { size: 150, color: R, glow: R });
    ctx.restore();
  }
  const rows = [
    [E.m4_third, [{ s: '1/3', color: B }, { s: ' = 0.333…', color: '#fff' }], 790],
    [E.m4_sum, [{ s: '3 × 0.333…', color: Y }, { s: ' = 0.999…', color: '#fff' }], 870],
    [E.m4_three, [{ s: '3/3', color: G }, { s: ' = 1', color: '#fff' }], 950],
  ];
  for (const [tt, runs, y] of rows) {
    if (t < tt) continue;
    const k = ease.outBack(prog(t, tt, tt + .3));
    ctx.save(); ctx.translate(540, y); ctx.scale(k, k);
    textRuns(runs, 0, 0, 58); ctx.restore();
  }
}

// ------------------------------------------------------------------ scene 5: gap -> infinitesimal -> calculus
function scene5(t) {
  const barsA = 1 - prog(t, E.m5_sliver - .1, E.m5_sliver + .25);
  if (barsA > 0) {
    ctx.save(); ctx.globalAlpha *= barsA;
    const x0 = 120, Wd = 840;
    E.m5_bar.forEach((tb, i) => {
      if (t < tb) return;
      const k = ease.out(prog(t, tb, tb + .35)), y = 400 + i * 118, gap = Wd * Math.pow(10, -(i + 1));
      ctx.save(); ctx.globalAlpha *= k;
      ctx.fillStyle = Y; ctx.shadowColor = Y; ctx.shadowBlur = 14;
      ctx.fillRect(x0, y - 28, (Wd - gap) * k, 56);
      ctx.fillStyle = R; ctx.shadowColor = R; ctx.shadowBlur = 24;
      ctx.fillRect(x0 + Wd - gap, y - 36, Math.max(gap, 4), 72);
      ctx.restore();
      text('gap = ' + (i === 0 ? '0.1' : '0.' + '0'.repeat(i) + '1'), x0, y - 60, { size: 40, font: MONO, align: 'left', color: '#fff', alpha: .85 * k });
    });
    if (t >= E.m5_bar_end) {
      const k = ease.outBack(prog(t, E.m5_bar_end, E.m5_bar_end + .35));
      ctx.save(); ctx.translate(540, 900); ctx.scale(k, k);
      text('gap → 0', 0, 0, { size: 84, color: G, glow: G }); ctx.restore();
    }
    ctx.restore();
  }
  // the vanishing sliver
  const sliverA = win(t, E.m5_sliver, E.m5_graph + .1, .3, .35);
  if (sliverA > 0) {
    ctx.save(); ctx.globalAlpha *= sliverA;
    const pulse = 1 + .25 * Math.sin(t * 9);
    for (let i = 0; i < 4; i++) {
      const age = ((t - E.m5_sliver) * 1.1 + i / 4) % 1;
      ctx.save(); ctx.globalAlpha *= 1 - age; ctx.strokeStyle = R; ctx.lineWidth = 4; ctx.shadowColor = R; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(540, 520, 20 + age * 190, 0, 7); ctx.stroke(); ctx.restore();
    }
    glowCircle(540, 520, 9 * pulse, R, 36);
    text('dx', 640, 470, { size: 70, font: MONO, color: R, glow: R, alpha: .9 });
    if (t >= E.m5_word) {
      const k = ease.outBack(prog(t, E.m5_word, E.m5_word + .4));
      ctx.save(); ctx.translate(540, 830); ctx.scale(k, k);
      text('infinitesimal', 0, 0, { size: 112, color: G, glow: G }); ctx.restore();
    }
    ctx.restore();
  }
  // tangent
  if (t >= E.m5_graph) {
    const a = win(t, E.m5_graph, 1e9, .3, 0);
    ctx.save(); ctx.globalAlpha *= a;
    const gx0 = 150, gy0 = 960, gw = 780, gh = 590, xr = 2.4, yr = 5.76;
    const X = x => gx0 + x / xr * gw, Yp = y => gy0 - y / yr * gh;
    glowLine([[gx0, Yp(0)], [gx0 + gw + 20, Yp(0)]], '#ffffff55', 4, 0);
    glowLine([[gx0, Yp(0) + 10], [gx0, Yp(yr) - 20]], '#ffffff55', 4, 0);
    const reveal = prog(t, E.m5_graph, E.m5_graph + .5);
    const pts = [];
    for (let x = 0; x <= xr * reveal + 1e-6; x += .02) pts.push([X(x), Yp(x * x)]);
    glowLine(pts, B, 10, 16);
    const h = t < E.m5_h0 ? 1.3 : 1.3 * Math.pow(1 - ease.inOut(prog(t, E.m5_h0, E.m5_h0 + 1.9)), 2) + .0004;
    const slope = 2 + h, done = h < .02;
    const lineCol = done ? G : R;
    glowLine([[X(.25), Yp(1 + slope * (.25 - 1))], [X(2.25), Yp(1 + slope * (2.25 - 1))]], lineCol, done ? 9 : 6, 14);
    glowCircle(X(1), Yp(1), 15, Y, 24);
    glowCircle(X(1 + h), Yp((1 + h) * (1 + h)), done ? 8 : 15, R, 24);
    text('dx = ' + h.toFixed(3), 150, 330, { size: 48, font: MONO, align: 'left', color: R, glow: R });
    text('slope = ' + slope.toFixed(3), 150, 395, { size: 48, font: MONO, align: 'left', color: done ? G : Y, glow: done ? G : Y });
    if (t >= E.m5_calc) {
      const k = ease.outBack(prog(t, E.m5_calc, E.m5_calc + .4));
      ctx.save(); ctx.translate(700, 560); ctx.scale(k, k);
      text('dy/dx', 0, 0, { size: 120, color: G, glow: G }); ctx.restore();
      burst(700, 560, E.m5_calc, t, G, 34, 560, .9, 9);
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------------ scene 6: teaser (pi in rivers) + follow
function scene6(t) {
  const reveal = prog(t, E.m6_river, E.m6_river + 1.6);
  const xs = [];
  for (let x = 110; x <= 110 + 860 * reveal; x += 5)
    xs.push([x, 500 + 125 * Math.sin((x - 110) / 860 * Math.PI * 5) + 40 * Math.sin((x - 110) / 860 * Math.PI * 11 + 1)]);
  if (xs.length > 1) {
    glowLine(xs, B, 18, 26);
    glowLine(xs, '#BFE3FF', 4, 0);
    ctx.save(); ctx.setLineDash([22, 18]);
    glowLine([[110, 500], [110 + 860 * reveal, 500]], Y, 6, 12);
    ctx.restore();
  }
  if (reveal > .95) {
    text('river length', 300, 690, { size: 44, color: B, glow: B });
    text('÷', 540, 690, { size: 60, color: '#fff' });
    text('straight distance', 790, 690, { size: 44, color: Y, glow: Y });
  }
  if (t >= E.m6_pi) {
    const k = ease.outElastic(prog(t, E.m6_pi, E.m6_pi + .6));
    ctx.save(); ctx.translate(540, 810); ctx.scale(k, k);
    text('= π ?', 0, 0, { size: 150, color: G, glow: G });
    ctx.restore();
  }
  if (t >= E.m6_follow) {
    const k = ease.outBack(prog(t, E.m6_follow, E.m6_follow + .4));
    const pulse = 1 + .045 * Math.sin((t - E.m6_follow) * 7);
    ctx.save(); ctx.translate(540, 965); ctx.scale(k * pulse, k * pulse);
    ctx.fillStyle = R; ctx.shadowColor = R; ctx.shadowBlur = 34;
    roundRect(-230, -62, 460, 124, 62); ctx.fill();
    ctx.shadowBlur = 0;
    text('FOLLOW', 0, 3, { size: 68, color: '#fff' });
    ctx.restore();
    ring(540, 965, E.m6_follow, t, R, 300, .8);
  }
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #1', 540, 146, { size: 30, color: Y, alpha: .75 });
  const scenes = [
    [scene1, 0, cue('m1').end + .05],
    [scene2, cue('m2').start - .05, cue('m2').end + .1],
    [scene3, cue('m3').start - .05, cue('m3').end + .1],
    [scene4, cue('m4').start - .05, cue('m4').end + .15],
    [scene5, cue('m5').start - .05, cue('m5').end + .35],
    [scene6, cue('m6').start - .05, TL.total + 1],
  ];
  for (const [fn, a, b] of scenes) {
    const al = t < a ? 0 : prog(t, a, a + .22) * (1 - prog(t, b - .25, b));
    if (al <= 0) continue;
    ctx.save(); ctx.globalAlpha = al; fn(t); ctx.restore();
  }
  host(t);
  drawCaptions(caps, t, { y: 1110, size: 70, maxW: 940, hi: Y });
}
