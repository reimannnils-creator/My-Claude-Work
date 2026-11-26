// Subscribe outro (Math Bites): a cursor clicks the SUBSCRIBE pill -> SUBSCRIBED, numbers burst.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([{ cue: 'o1', text: 'A new math trick every day. Subscribe, so you don\'t miss it!' }]);
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES', 540, 146, { size: 30, color: Y, alpha: .75 });
  text('1 NEW TRICK', 540, 420, { size: 86, color: Y, glow: Y, glowBlur: 18, alpha: ease.out(prog(t, 0, .3)) });
  text('EVERY DAY', 540, 520, { size: 86, color: Y, glow: Y, glowBlur: 18, alpha: ease.out(prog(t, .15, .45)) });
  const done = t >= E.done, p = done ? 1 + .2 * (1 - prog(t, E.done, E.done + .3)) : 1 + .04 * Math.sin(t * 6);
  ctx.save(); ctx.translate(540, 780); ctx.scale(p, p); ctx.fillStyle = done ? '#555' : R; ctx.shadowColor = done ? '#888' : R; ctx.shadowBlur = 26;
  roundRect(-280, -75, 560, 150, 75); ctx.fill(); ctx.shadowBlur = 0; text(done ? 'SUBSCRIBED ✓' : 'SUBSCRIBE', 0, 4, { size: 70, color: '#fff' }); ctx.restore();
  if (done) { const r = rng(7); for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = 420 * ease.out(prog(t, E.done, E.done + .8)); text(String(Math.floor(r() * 10)), 540 + Math.cos(a) * d, 780 + Math.sin(a) * d, { size: 44, color: [Y, G, B, R][i % 4], font: MONO, alpha: 1 - prog(t, E.done + .4, E.done + 1) }); } }
  const cu = ease.inOut(prog(t, .6, E.press)), cx = lerp(900, 600, cu), cy = lerp(1050, 800, cu), sc = t >= E.press && t < E.press + .12 ? .85 : 1;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(3 * sc, 3 * sc); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.3, 13.2); ctx.lineTo(7.4, 20); ctx.lineTo(10, 18.8); ctx.lineTo(7, 12.3); ctx.lineTo(12.5, 12.2); ctx.closePath();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke(); ctx.restore();
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
