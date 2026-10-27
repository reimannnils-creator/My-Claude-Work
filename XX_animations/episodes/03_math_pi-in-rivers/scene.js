// Episode 03 - "pi in rivers" (calm math, no host). Black background, yellow / light green / red / blue.
// The rivers are sine-generated curves: direction angle theta(s) = omega * sin(2 pi k s).
// Their length ratio (channel length / valley length) is computed live from the drawn points.
const E = TL.events, C = TL.cues;
const CYR = 700;   // valley axis of the river scenes

function river(omegaDeg, waves, width, n, fixedScale) {
  const w = rad(omegaDeg); let x = 0, y = 0;
  const raw = [[0, 0]];
  for (let i = 1; i <= n; i++) {
    const th = w * Math.sin(2 * Math.PI * waves * i / n);
    x += Math.cos(th) / n; y += Math.sin(th) / n; raw.push([x, y]);
  }
  const valley = x, ratio = 1 / valley;                  // channel length is 1
  const sc = fixedScale ?? width / valley;
  const ys = raw.map(p => p[1]), yoff = (Math.min(...ys) + Math.max(...ys)) / 2;
  const x0 = fixedScale ? 540 - valley * sc / 2 : 90;
  return { pts: raw.map(p => [x0 + p[0] * sc, CYR + (p[1] - yoff) * sc]), ratio, scale: sc, valley };
}
const OMEGA_PI = (() => {   // swing angle at which the ratio equals pi (bisection)
  let lo = 60, hi = 130;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; (river(m, 2, 760, 600).ratio < Math.PI) ? lo = m : hi = m; }
  return lo;
})();
const OMEGA_CUT = 120, SC_FIXED = river(OMEGA_PI, 2, 760, 600).scale;   // at 120 deg the bend necks almost touch, without crossing

const caps = buildCaptions([
  { cue: 'r1', text: 'Take any river. Measure how far it really flows, from its spring to its mouth.' },
  { cue: 'r2', text: 'Then measure the straight line between those two points. Divide the first number by the second. That ratio is called sinuosity.' },
  { cue: 'r3', text: 'A straight canal scores exactly one. A path made of half circles scores pi over two, about one point five seven.' },
  { cue: 'r4', text: 'Now let the bends grow. When the river swings about one hundred and five degrees away from straight, the ratio reaches pi.' },
  { cue: 'r5', text: 'Why does it stop near there? Because as a loop tightens, its neck pinches off. The river cuts a shortcut and leaves an oxbow lake.' },
  { cue: 'r6', text: 'So winding rivers often end up with a ratio near three. Not an exact law, just a balance between order and chaos.' },
  { cue: 'r7', text: 'Pi hides wherever circles hide. Even in a river. Follow for more math, slowly.' },
]);

// ------------------------------------------------------------------ scene A: measure a river (r1, r2)
const RA = river(80, 2, 900, 360);
const D_KM = 20;
function sceneA(t) {
  const n = RA.pts.length, f = prog(t, E.river_a0, E.river_a1), fe = ease.inOut(f);
  const count = Math.floor(n * fe), L = fe * RA.ratio * D_KM;
  polyline(RA.pts, B, 8, 12, count);
  const sp = RA.pts[0], mo = RA.pts[n - 1];
  if (t > E.river_a0 - .4) {
    const a = ease.out(prog(t, E.river_a0 - .4, E.river_a0 + .3));
    ctx.save(); ctx.globalAlpha *= a; dot(sp[0], sp[1], 13, Y);
    text('spring', sp[0] + 8, sp[1] - 46, { size: 38, color: Y, align: 'left' }); ctx.restore();
  }
  if (f > .985) {
    const a = ease.out(prog(f, .985, 1));
    ctx.save(); ctx.globalAlpha *= a; dot(mo[0], mo[1], 13, G);
    text('mouth', mo[0] - 8, mo[1] + 48, { size: 38, color: G, align: 'right' }); ctx.restore();
  }
  if (t > E.river_a0) text('river length  ' + L.toFixed(1) + ' km', 540, 300, { size: 52, font: MONO, color: B, glow: B, glowBlur: 10 });
  if (t >= E.straight) {
    const p = ease.inOut(prog(t, E.straight, E.straight + 1.3));
    line(sp[0], CYR, sp[0] + (mo[0] - sp[0]) * p, CYR, Y, 5, 8, [18, 14]);
    ctx.save(); ctx.globalAlpha *= p; text('straight distance  ' + D_KM.toFixed(1) + ' km', 540, 372, { size: 52, font: MONO, color: Y, glow: Y, glowBlur: 10 }); ctx.restore();
  }
  // L / D = ratio
  const parts = [[E.formula_l, RA.ratio * D_KM, B], [E.formula_d, null, Y], [E.formula_res, null, G]];
  const sL = (RA.ratio * D_KM).toFixed(1), sD = D_KM.toFixed(0), sR = RA.ratio.toFixed(2);
  const full = sL + ' ÷ ' + sD + ' = ' + sR, wFull = measure(full, 84, 'bold', MONO), x0 = 540 - wFull / 2, cw = wFull / full.length;
  const seg = [[0, sL.length, B, E.formula_l], [sL.length, sL.length + 3 + sD.length, Y, E.formula_d], [sL.length + 3 + sD.length, full.length, G, E.formula_res]];
  seg.forEach(([a, b, col, t0]) => {
    if (t < t0) return;
    ctx.save(); ctx.globalAlpha *= ease.out(prog(t, t0, t0 + .6));
    text(full.slice(a, b), x0 + a * cw, 905, { size: 84, font: MONO, color: col, glow: col, glowBlur: 12, align: 'left' }); ctx.restore();
  });
  withPop(t, E.sinu_word, 540, 1010, () => text('sinuosity', 0, 0, { size: 80, color: G, glow: G, glowBlur: 16 }), .8);
  ring(540, 1010, E.sinu_word, t, G, 260, 1.4, 4);
}

// ------------------------------------------------------------------ scene C: two examples (r3)
function chainPoints() {
  const pts = [], r = 110;
  for (let i = 0; i < 4; i++) {
    const cx = 220 + 220 * i, up = i % 2 === 0;
    for (let k = 0; k <= 40; k++) { const u = Math.PI * k / 40; pts.push([cx - r * Math.cos(u), 760 + (up ? -1 : 1) * r * Math.sin(u)]); }
  }
  return pts;
}
const CHAIN = chainPoints();
function sceneC(t) {
  text('1  ·  straight canal', 90, 330, { size: 42, align: 'left', color: '#fff', alpha: .85 });
  const pc = ease.inOut(prog(t, E.canal, E.canal + 1.4));
  line(110, 420, 110 + 880 * pc, 420, B, 8, 12);
  dot(110, 420, 11, Y); if (pc > .99) dot(990, 420, 11, G);
  withPop(t, E.canal_val, 540, 500, () => textRuns([{ s: 'L ÷ D = ', color: '#fff' }, { s: '1.00', color: G }], 0, 0, 62, MONO));
  text('2  ·  half circles', 90, 590, { size: 42, align: 'left', color: '#fff', alpha: .85 });
  const ps = ease.inOut(prog(t, E.semi, E.semi + 2.0));
  polyline(CHAIN, B, 8, 12, Math.floor(CHAIN.length * ps));
  if (t >= E.semi) dot(110, 760, 11, Y);
  if (ps > .99) dot(990, 760, 11, G);
  withPop(t, E.semi_pi, 400, 960, () => textRuns([{ s: 'L ÷ D = ', color: '#fff' }, { s: 'π/2', color: Y }], 0, 0, 62, MONO));
  withPop(t, E.semi_val, 770, 960, () => text('≈ 1.57', 0, 0, { size: 62, font: MONO, color: G, glow: G, glowBlur: 12 }));
}

// ------------------------------------------------------------------ scene B: bends grow, loops pinch off (r4, r5)
const FINAL = river(OMEGA_CUT, 2, 760, 600, SC_FIXED).pts;
const NECK = (() => {   // closest pair of non-neighbouring points = the neck of the first loop
  let best = [0, 0, 1e9];
  for (let i = 0; i < FINAL.length / 2; i++) for (let j = i + 90; j < FINAL.length; j++) {
    const d = Math.hypot(FINAL[i][0] - FINAL[j][0], FINAL[i][1] - FINAL[j][1]);
    if (d < best[2]) best = [i, j, d];
  }
  return best;
})();
function sceneB(t) {
  const tg = prog(t, E.omega_a, E.omega_b), tgrow = ease.inOut(prog(t, E.grow_a, E.grow_b));
  if (t < E.grow_a) {                        // r4: ratio follows the swing angle
    const om = lerp(20, OMEGA_PI, ease.inOut(tg)), R_ = river(om, 2, 760, 360);
    polyline(R_.pts, B, 8, 12);
    const reached = t >= E.omega_b + .05;
    text('swing  ω = ' + om.toFixed(0) + '°', 120, 300, { size: 52, font: MONO, align: 'left', color: Y, glow: Y, glowBlur: 10 });
    text('L ÷ D = ' + R_.ratio.toFixed(2), 120, 372, { size: 52, font: MONO, align: 'left', color: reached ? G : B, glow: reached ? G : B, glowBlur: 10 });
    withPop(t, E.pi_reach, 540, 1040, () => textRuns([{ s: 'L ÷ D = ', color: '#fff' }, { s: 'π', color: G }, { s: ' ≈ 3.14', color: G }], 0, 0, 84, MONO), .8);
    ring(540, 1040, E.pi_reach, t, G, 300, 1.4, 4);
    return;
  }
  const om = lerp(OMEGA_PI, OMEGA_CUT, tgrow), R_ = river(om, 2, 760, 600, SC_FIXED);
  const cut = t >= E.cut, pts = R_.pts, [i, j] = NECK;
  text('swing  ω = ' + om.toFixed(0) + '°', 120, 300, { size: 52, font: MONO, align: 'left', color: Y, glow: Y, glowBlur: 10 });
  if (!cut) {
    polyline(pts, B, 8, 12);
    if (t >= E.neck) {                       // the neck, about to pinch
      const a = ease.out(prog(t, E.neck, E.neck + .6)), p = [(FINAL[i][0] + FINAL[j][0]) / 2, (FINAL[i][1] + FINAL[j][1]) / 2];
      ctx.save(); ctx.globalAlpha *= a; ring(p[0], p[1], E.neck, t, R, 90, 1.6, 5); dot(p[0], p[1], 9, R);
      text('neck', p[0], p[1] + 60, { size: 42, color: R, glow: R, glowBlur: 10 }); ctx.restore();
    }
  } else {
    const k = ease.out(prog(t, E.cut, E.cut + .9));
    const loop = FINAL.slice(i, j + 1), rest = [...FINAL.slice(0, i + 1), ...FINAL.slice(j)];
    ctx.save();                              // the abandoned loop turns into a lake
    ctx.beginPath(); loop.forEach((q, n) => n ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
    ctx.fillStyle = `rgba(62,166,255,${.28 * k})`; ctx.fill(); ctx.restore();
    polyline(loop, '#2a6aa8', 6, 0);
    polyline(rest, B, 8, 12);
    line(FINAL[i][0], FINAL[i][1], FINAL[i][0] + (FINAL[j][0] - FINAL[i][0]) * k, FINAL[i][1] + (FINAL[j][1] - FINAL[i][1]) * k, G, 9, 14);
    ring((FINAL[i][0] + FINAL[j][0]) / 2, (FINAL[i][1] + FINAL[j][1]) / 2, E.cut, t, G, 110, 1.2, 5);
    const cx = loop.reduce((a, q) => a + q[0], 0) / loop.length, cy = loop.reduce((a, q) => a + q[1], 0) / loop.length;
    if (t >= E.lake_label) withPop(t, E.lake_label, cx, cy, () => text('oxbow lake', 0, 0, { size: 48, color: G, glow: G, glowBlur: 12 }), .8);
    text('shortcut', (FINAL[i][0] + FINAL[j][0]) / 2, (FINAL[i][1] + FINAL[j][1]) / 2 + 70, { size: 38, color: G, alpha: k });
  }
}

// ------------------------------------------------------------------ scene D: where rivers land (r6)
function sceneD(t) {
  const X = v => 140 + (v - 1) * 266, AY = 620;
  const pa = ease.out(prog(t, E.axis, E.axis + 1.0));
  line(X(1) - 30, AY, X(1) - 30 + (X(4) + 30 - X(1) + 30) * pa, AY, '#ffffff66', 4, 0);
  for (const v of [1, 2, 3, 4]) { ctx.save(); ctx.globalAlpha *= pa; line(X(v), AY - 14, X(v), AY + 14, '#ffffff99', 4, 0); text(String(v), X(v), AY + 52, { size: 40, color: '#fff', alpha: .8 }); ctx.restore(); }
  const mk = (t0, v, label, col, up, h = 150) => withPop(t, t0, X(v), AY, () => {
    line(0, 0, 0, -h * up, col, 6, 10); dot(0, 0, 10, col);
    text(label, 0, -h * up - 38, { size: 40, color: col, glow: col, glowBlur: 10 });
  }, .7);
  mk(E.axis + .7, 1, 'canal 1.00', B, 1, 110);
  mk(E.axis + 1.4, 1.5708, 'half circles 1.57', B, 1, 200);
  if (t >= E.band) {   // many meandering rivers cluster around 3 (a tendency, not a law)
    const a = ease.out(prog(t, E.band, E.band + 1.0));
    ctx.save(); ctx.globalAlpha *= a;
    ctx.fillStyle = 'rgba(255,214,10,.16)'; ctx.fillRect(X(2.7), AY - 330, X(3.5) - X(2.7), 330);
    ctx.strokeStyle = Y; ctx.lineWidth = 3; ctx.setLineDash([12, 10]); ctx.strokeRect(X(2.7), AY - 330, X(3.5) - X(2.7), 330);
    text('winding rivers', (X(2.7) + X(3.5)) / 2, AY - 370, { size: 40, color: Y, glow: Y, glowBlur: 8 });
    ctx.restore();
    line(X(Math.PI), AY, X(Math.PI), AY - 200, G, 6, 10); dot(X(Math.PI), AY, 11, G);
    text('π', X(Math.PI), AY - 232, { size: 60, color: G, glow: G, glowBlur: 12 });
  }
  if (t >= E.notlaw) text('a tendency, not a law', 540, 840, { size: 54, color: '#fff', alpha: ease.out(prog(t, E.notlaw, E.notlaw + .8)) });
  if (t >= E.balance) {
    const a = ease.out(prog(t, E.balance, E.balance + 1.0)), tilt = Math.sin((t - E.balance) * 1.3) * .05;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 960); ctx.rotate(tilt);
    text('order', -190, 0, { size: 58, color: B, glow: B, glowBlur: 10 });
    text('⇄', 0, 0, { size: 58, color: '#fff' });
    text('chaos', 190, 0, { size: 58, color: R, glow: R, glowBlur: 10 });
    ctx.restore();
  }
}

// ------------------------------------------------------------------ scene E: pi hides where circles hide (r7)
function sceneE(t) {
  const d = 150, base = 700, x0 = 150, pr = ease.inOut(prog(t, E.roll_a, E.roll_b)), roll = pr * Math.PI * d;
  line(x0, base, x0 + roll, base, Y, 7, 10);                      // the unrolled circumference
  const cx = x0 + roll, cy = base - d / 2, ang = roll / (d / 2);
  ctx.save(); ctx.strokeStyle = B; ctx.lineWidth = 7; ctx.shadowColor = B; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, 7); ctx.stroke(); ctx.restore();
  line(cx, cy, cx + Math.cos(ang + Math.PI / 2) * d / 2, cy + Math.sin(ang + Math.PI / 2) * d / 2, '#ffffff99', 4, 0);
  dot(cx + Math.cos(ang + Math.PI / 2) * d / 2, cy + Math.sin(ang + Math.PI / 2) * d / 2, 9, R);
  if (pr > .98) {   // three diameters and a bit
    const a = ease.out(prog(pr, .98, 1)), y = 790;
    ctx.save(); ctx.globalAlpha *= a;
    for (let k = 0; k < 3; k++) line(x0 + k * d + 6, y, x0 + (k + 1) * d - 6, y, B, 9, 8);
    line(x0 + 3 * d + 6, y, x0 + 3 * d + 0.1416 * d, y, R, 9, 8);
    text('3 diameters …', x0 + 1.5 * d, y + 50, { size: 38, color: B });
    text('and a bit', x0 + 3 * d + 70, y + 50, { size: 38, color: R });
    ctx.restore();
  }
  withPop(t, E.pi_big, 800, 500, () => text('π', 0, 0, { size: 260, color: G, glow: G, glowBlur: 24 }), 1.0);
  followPill(t, E.follow, 540, 960);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #2', 540, 146, { size: 30, color: Y, alpha: .75 });
  const open = 1 - prog(t, C.r1.start + .2, C.r1.start + 1.2);
  if (open > 0) text('π IN RIVERS', 540, 640, { size: 130, color: Y, glow: Y, glowBlur: 20, alpha: ease.out(prog(t, .1, .8)) * open });
  drawScenes(t, [
    [sceneA, C.r1.start + .1, C.r2.end + .3],
    [sceneC, C.r3.start - .1, C.r3.end + .3],
    [sceneB, C.r4.start - .1, C.r5.end + .3],
    [sceneD, C.r6.start - .1, C.r6.end + .3],
    [sceneE, C.r7.start - .1, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
