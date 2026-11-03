// Episode 44 - "Math! A rope around the Earth, one metre longer" (Math Bites #22). Black background, yellow / light green / red / blue.
// The gap is 1 m / (2 pi) = 15.9 cm for EVERY circle: Earth (r = 6 378 137 m) and a basketball (circumference 0.749 m) - computed here, drawn to scale where possible.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'r1', text: "Wrap a rope tight around the Earth's equator. Now make the rope one metre longer." }, { cue: 'r2', text: 'Lift it evenly all the way around. How high does it float?' },
  { cue: 'r3', text: 'About sixteen centimetres.' }, { cue: 'r4', text: 'The radius grows by one metre divided by two pi. For every circle, whatever its size.' },
  { cue: 'r5', text: 'A basketball gets exactly the same gap. Follow for more.' },
]);
const GAP = 1 / (2 * Math.PI), R_EARTH = 6378137, BALL_C = 0.749, R_BALL = BALL_C / (2 * Math.PI);
console.assert(Math.abs(GAP - 0.15915494) < 1e-7 && (GAP * 100).toFixed(1) === '15.9', 'gap = 1 / 2 pi = 15.9 cm');
console.assert(Math.abs(2 * Math.PI * (R_EARTH + GAP) - (2 * Math.PI * R_EARTH + 1)) < 1e-6, 'adding GAP to the radius adds exactly 1 m to the circumference');
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 330, { size: 60, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }
function planet(cx, cy, r, col = B) { const g = ctx.createRadialGradient(cx - r * .3, cy - r * .3, r * .1, cx, cy, r); g.addColorStop(0, '#6ac0ff'); g.addColorStop(1, '#0d3b78'); ctx.save(); ctx.fillStyle = g; ctx.shadowColor = col; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.restore(); }
function rope(cx, cy, r, col = '#fff', lw = 7) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); ctx.restore(); }
const CX = 540, CY = 700, RP = 250;

function sceneA(t) {
  header(t, "EARTH'S EQUATOR", Y, -1, 99); const a = show(t, E.rope);
  planet(CX, CY, RP); ctx.save(); ctx.globalAlpha *= a; rope(CX, CY, RP + 5 + 20 * ease.inOut(prog(t, E.plus, E.plus + .8))); ctx.restore();
  text('40 075 km', CX, CY + 5, { size: 58, color: '#fff', alpha: a });
  const p = show(t, E.plus); if (p > 0) { ctx.save(); ctx.globalAlpha *= p; text('+ 1 m', CX, 1085, { size: 76, color: R, glow: R, glowBlur: 16 }); text('(gap not to scale)', CX, 1020, { size: 30, color: '#888' }); ctx.restore(); }
}
function sceneB(t) {
  header(t, 'LIFT IT EVENLY', Y, E.lift - .1, 99); planet(CX, CY, RP); rope(CX, CY, RP + 25);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI, k = ease.out(prog(t, E.lift + .1 + i * .04, E.lift + .5 + i * .04)); if (k <= 0) continue; const x0 = CX + Math.cos(a) * (RP + 28), y0 = CY + Math.sin(a) * (RP + 28), x1 = CX + Math.cos(a) * (RP + 28 + 46 * k), y1 = CY + Math.sin(a) * (RP + 28 + 46 * k); line(x0, y0, x1, y1, G, 6, 8); dot(x1, y1, 7, G, 8); }
  const q = show(t, E.howhigh); if (q > 0) withPop(t, E.howhigh, CX, CY, () => text('?', 0, 0, { size: 300, color: Y, font: MONO, glow: Y, glowBlur: 28 }), .5);
}
function sceneC(t) { header(t, 'THE GAP', Y, E.cm - .1, 99); withPop(t, E.cm, CX, 740, () => text('≈ 16 cm', 0, 0, { size: 190, color: Y, font: MONO, glow: Y, glowBlur: 30 }), .6); const a = show(t, E.cm + .6); if (a > 0) text('15.9 cm, to be exact', CX, 920, { size: 48, color: '#aaa', alpha: a }); }
function sceneD(t) {
  header(t, 'WHY?', Y, E.f1 - .2, 99);
  const rows = [[E.f1, [{ s: 'C = 2π · r', color: '#fff' }]], [E.f2, [{ s: 'C + 1 = 2π · (r + Δr)', color: '#fff' }]], [E.f3, [{ s: 'Δr = 1 / 2π = ', color: '#fff' }, { s: '0.159 m', color: Y }]]];
  rows.forEach(([t0, runs], i) => { const a = show(t, t0); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns(runs, CX, 560 + i * 120, 62, MONO); ctx.restore(); } });
  const e = show(t, E.every); if (e > 0) { ctx.save(); ctx.globalAlpha *= e; text('no r in the result:', CX, 980, { size: 40, color: '#aaa' }); text('the same for every circle', CX, 1050, { size: 54, color: G, glow: G, glowBlur: 12 }); ctx.restore(); }
}
function sceneE(t) {
  header(t, 'SAME GAP, EVERY CIRCLE', Y, E.ball - .1, 99);
  const k = 330 / (R_BALL + GAP) * .5, rb = R_BALL * k * 1.0;                  // basketball drawn to scale: radius R_BALL, rope at R_BALL + GAP (in px: m * k)
  const bx = 300, by = 760, pxm = 330 / (R_BALL + GAP);                             // pixels per metre so that the rope ring has radius 330/2... (scaled with the same factor for ball and gap)
  void k; void rb;
  const rBall = R_BALL * pxm * .5, rRope = (R_BALL + GAP) * pxm * .5, a = show(t, E.ball);
  if (a > 0) { ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = Y; ctx.shadowColor = Y; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(bx, by, rBall, 0, 7); ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(bx, by, rBall, 0, 7); ctx.moveTo(bx - rBall, by); ctx.lineTo(bx + rBall, by); ctx.moveTo(bx, by - rBall); ctx.lineTo(bx, by + rBall); ctx.stroke(); rope(bx, by, rRope); text('basketball', bx, by + rRope + 50, { size: 38, color: '#fff' }); line(bx + rBall, by, bx + rRope, by, R, 8, 10); ctx.restore(); }
  const e = show(t, E.earth); if (e > 0) { ctx.save(); ctx.globalAlpha *= e; const ex = 780, ey = 760, er = rRope * 1.0; planet(ex, ey, er); rope(ex, ey, er + 3, '#fff', 4); text('Earth', ex, ey + er + 50, { size: 38, color: '#fff' }); line(ex + er, ey, ex + er + 3, ey, R, 8, 10); ctx.restore(); }
  const g = show(t, E.earth + .3); if (g > 0) { ctx.save(); ctx.globalAlpha *= g; text('Δr = 15.9 cm on both', CX, 1070, { size: 52, color: R, glow: R, glowBlur: 14 }); ctx.restore(); }
  followPill(t, E.follow, CX, 1330);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #22', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, E.lift + .3], [sceneB, E.lift - .2, E.cm + .3], [sceneC, E.cm - .2, E.f1 + .2], [sceneD, E.f1 - .2, E.ball + .3], [sceneE, E.ball - .2, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
