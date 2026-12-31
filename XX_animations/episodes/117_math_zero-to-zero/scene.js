// Episode 117 - 0 to the power of 0 (Math Bites #47). Two rules collide: x^0 = 1 and 0^x = 0. Convention: 0^0 = 1 (or left undefined).
const E = TL.events, C = TL.cues;
console.assert(Math.pow(5, 0) === 1 && Math.pow(100, 0) === 1 && Math.pow(0, 5) === 0 && Math.pow(0, 100) === 0 && Math.pow(0, 0) === 1, 'rules + JS convention');
const caps = buildCaptions([
  { cue: 'z0', text: 'What is zero to the power of zero?' },
  { cue: 'z1', text: 'Anything to the power of zero is one. So one?' },
  { cue: 'z2', text: 'But zero to any power is zero. So zero?' },
  { cue: 'z3', text: 'Many mathematicians define it as one, because that makes formulas work. Others leave it undefined.' },
  { cue: 'z4', text: 'Team one or team undefined? Comment below, and hit like if you picked right!' },
]);
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
// base with a raised exponent, centered at x
function pw(b, e, x, y, size, col, alpha = 1, ecol = null) {
  const wb = measure(b, size, 'bold', MONO), we = measure(e, size * .55, 'bold', MONO), x0 = x - (wb + we) / 2;
  text(b, x0, y, { size, font: MONO, color: col, align: 'left', alpha, glow: col, glowBlur: 14 });
  text(e, x0 + wb + 2, y - size * .42, { size: size * .55, font: MONO, color: ecol || col, align: 'left', alpha, glow: ecol || col, glowBlur: 12 });
}
// "b^e = rhs" centered at x
function eq(b, e, rhs, x, y, size, rcol, alpha = 1, glow = 0) {
  const wb = measure(b, size, 'bold', MONO), we = measure(e, size * .55, 'bold', MONO), wr = measure(rhs, size, 'bold', MONO), gap = size * .35, tot = wb + we + 2 + gap + wr; let x0 = x - tot / 2;
  text(b, x0, y, { size, font: MONO, color: '#fff', align: 'left', alpha, glow: '#fff', glowBlur: 12 }); x0 += wb;
  text(e, x0 + 2, y - size * .42, { size: size * .55, font: MONO, color: '#fff', align: 'left', alpha, glow: '#fff', glowBlur: 10 }); x0 += we + 2 + gap;
  text(rhs, x0, y, { size, font: MONO, color: rcol, align: 'left', alpha, glow: rcol, glowBlur: glow || 14 });
}
function header(t, s, col, a, b, size = 60) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function sceneAsk(t) {
  header(t, 'A FAMOUS QUESTION', Y, -1, C.z1.start + .2);
  const q = 1 + .04 * Math.sin(t * 5);
  ctx.save(); ctx.translate(540, 640); ctx.scale(q, q); eq('0', '0', '= ?', 0, 0, 230, Y, 1, 26); ctx.restore();
  withPop(t, C.z0.start + .9, 540, 930, () => text('two rules, one answer?', 0, 0, { size: 54, color: '#bbb' }), .5);
}
function sceneOne(t) {
  header(t, 'RULE 1', G, C.z1.start, C.z2.start + .2);
  const t0 = C.z1.start;
  if (t >= t0 + .3) eq('5', '0', '= 1', 540, 540, 130, G, show(t, t0 + .3));
  if (t >= t0 + 1.0) eq('100', '0', '= 1', 540, 720, 130, G, show(t, t0 + 1.0));
  if (t >= t0 + 2.0) withPop(t, t0 + 2.0, 540, 980, () => eq('0', '0', '= 1 ?', 0, 0, 160, G, 1, 26), .5);
}
function sceneZero(t) {
  header(t, 'RULE 2', B, C.z2.start, C.z3.start + .2);
  const t0 = C.z2.start;
  if (t >= t0 + .3) eq('0', '5', '= 0', 540, 540, 130, B, show(t, t0 + .3));
  if (t >= t0 + 1.0) eq('0', '100', '= 0', 540, 720, 130, B, show(t, t0 + 1.0));
  if (t >= t0 + 2.0) withPop(t, t0 + 2.0, 540, 980, () => eq('0', '0', '= 0 ?', 0, 0, 160, B, 1, 26), .5);
}
function sceneDef(t) {
  header(t, 'THE VERDICT', Y, C.z3.start, C.z4.start + .2);
  const t0 = C.z3.start;
  if (t >= t0 + .2) withPop(t, t0 + .2, 540, 520, () => eq('0', '0', '= 1', 0, 0, 180, G, 1, 28), .5);
  if (t >= t0 + 2.4) text('keeps formulas working', 540, 700, { size: 54, color: G, alpha: show(t, t0 + 2.4) });
  if (t >= t0 + 3.4) text('(binomial theorem, power series)', 540, 780, { size: 40, color: '#aaa', alpha: show(t, t0 + 3.4) });
  if (t >= t0 + 4.6) withPop(t, t0 + 4.6, 540, 1000, () => { ctx.fillStyle = 'rgba(255,59,48,.16)'; roundRect(-380, -90, 760, 180, 36); ctx.fill(); ctx.strokeStyle = R; ctx.lineWidth = 6; ctx.stroke(); text('others: undefined', 0, 18, { size: 64, color: R, glow: R, glowBlur: 16 }); }, .5);
}
function sceneEnd(t) {
  header(t, 'YOUR VOTE', Y, C.z4.start, TL.total + 1, 66);
  const t0 = C.z4.start;
  withPop(t, t0 + .2, 290, 600, () => { ctx.fillStyle = 'rgba(124,255,107,.16)'; roundRect(-230, -170, 460, 340, 40); ctx.fill(); ctx.strokeStyle = G; ctx.lineWidth = 8; ctx.stroke(); text('TEAM', 0, -80, { size: 54, color: G }); text('1', 0, 60, { size: 170, color: G, font: MONO, glow: G, glowBlur: 24 }); }, .5);
  withPop(t, t0 + 1.2, 790, 600, () => { ctx.fillStyle = 'rgba(255,59,48,.16)'; roundRect(-230, -170, 460, 340, 40); ctx.fill(); ctx.strokeStyle = R; ctx.lineWidth = 8; ctx.stroke(); text('TEAM', 0, -80, { size: 54, color: R }); text('UNDEF.', 0, 50, { size: 76, color: R, font: MONO, glow: R, glowBlur: 24 }); }, .5);
  const pill = (a, y, label, col, w) => { if (t >= a) withPop(t, a, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 58, color: '#fff' }); }, .4); };
  pill(E.cmt, 920, 'COMMENT IT ↓', '#444', 560); pill(E.like, 1090, 'LIKE', B, 360);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #47', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.z1.start + .3], [sceneOne, C.z1.start, C.z2.start + .3], [sceneZero, C.z2.start, C.z3.start + .3], [sceneDef, C.z3.start, C.z4.start + .3], [sceneEnd, C.z4.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1300, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
