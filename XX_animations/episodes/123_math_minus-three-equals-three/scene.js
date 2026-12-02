// Episode 123 - fake proof -3 = 3 (Math Bites #50): (-3)^2 = 3^2, "take the root" -> -3 = 3. Mistake: sqrt(x^2) = |x|, not x.
const E = TL.events, C = TL.cues;
console.assert((-3) ** 2 === 9 && 3 ** 2 === 9 && Math.sqrt((-3) ** 2) === Math.abs(-3) && Math.sqrt((-3) ** 2) === 3, 'sqrt(x^2) = |x|');
const caps = buildCaptions([
  { cue: 'm0', text: 'Here is a proof that minus three equals three. Find the mistake.' },
  { cue: 'm1', text: 'Minus three squared is nine, and three squared is nine too.' },
  { cue: 'm2', text: 'So the squares are equal. Take the square root of both sides: minus three equals three?!' },
  { cue: 'm3', text: 'The mistake: the square root of a square is the absolute value. The root of nine is three on both sides, never minus three.' },
  { cue: 'm4', text: 'Did you spot it? Comment your answer, and subscribe for more proofs!' },
]);
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
const rise = (t, t0, x, y, fn, d = .5) => { if (t >= t0) withPop(t, t0, x, y, fn, d); };
function header(t, s, col, a, b, size = 60) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function line1(s, col, size = 84, glow = 14) { text(s, 0, 0, { size, font: MONO, color: col, glow: col, glowBlur: glow }); }
function sceneProof(t) {
  header(t, '−3 = 3 ?', Y, -1, C.m3.start + .2, 90);
  const t1 = C.m1.start, t2 = C.m2.start;
  rise(t, t1 + .3, 540, 500, () => line1('(−3)² = 9', '#fff'));
  rise(t, t1 + 1.6, 540, 650, () => line1('3² = 9', '#fff'));
  rise(t, t2 + .2, 540, 830, () => line1('(−3)² = 3²', B, 84, 18));
  rise(t, t2 + 2.2, 540, 990, () => line1('√((−3)²) = √(3²)', Y, 70, 18));
  rise(t, t2 + 4.4, 540, 1150, () => line1('−3 = 3 ?!', R, 120, 26), .6);
}
function sceneWhy(t) {
  header(t, 'THE MISTAKE', R, C.m3.start, C.m4.start + .2);
  const t0 = C.m3.start;
  rise(t, t0 + .8, 540, 480, () => line1('√(x²) = |x|', R, 110, 22));
  rise(t, t0 + 2.6, 540, 700, () => line1('not  √(x²) = x', '#888', 72, 0));
  if (t >= t0 + 3.4) { ctx.save(); ctx.globalAlpha *= show(t, t0 + 3.4); ctx.strokeStyle = R; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(270, 640); ctx.lineTo(810, 760); ctx.stroke(); ctx.restore(); }
  rise(t, t0 + 4.8, 540, 920, () => line1('√((−3)²) = |−3| = 3', G, 66, 18));
  rise(t, t0 + 6.7, 540, 1080, () => line1('3 = 3 ✓', G, 110, 24), .5);
}
function sceneEnd(t) {
  header(t, 'SPOTTED THE MISTAKE?', Y, C.m4.start, TL.total + 1, 64);
  text('√(x²) = |x|', 540, 560, { size: 130, font: MONO, color: G, glow: G, glowBlur: 26 });
  const pill = (a, y, label, col, w) => { if (t >= a) withPop(t, a, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 58, color: '#fff' }); }, .4); };
  pill(E.cmt, 840, 'COMMENT IT ↓', '#444', 560); pill(E.sub, 1020, 'SUBSCRIBE', R, 460);
  if (t >= E.sub) text('more proofs coming', 540, 1140, { size: 44, color: '#ddd', alpha: show(t, E.sub + .2) });
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #50', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneProof, -1, C.m3.start + .3], [sceneWhy, C.m3.start, C.m4.start + .3], [sceneEnd, C.m4.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1330, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
