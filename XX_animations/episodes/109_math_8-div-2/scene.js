// Episode 109 - 8 ÷ 2(2+2) in 5 seconds (Math Bites #44). Left to right: 8 ÷ 2 × 4 = 16; glued reading: 8 ÷ (2·4) = 1.
const E = TL.events, C = TL.cues;
console.assert(8 / 2 * (2 + 2) === 16 && 8 / (2 * (2 + 2)) === 1, 'two readings');
const caps = buildCaptions([
  { cue: 'e0', text: 'Eight divided by two, times two plus two. Five seconds!' },
  { cue: 'e1', text: 'Time\'s up. Sixteen, or one?' },
  { cue: 'e2', text: 'Brackets first: two plus two is four.' },
  { cue: 'e3', text: 'Now left to right: eight divided by two is four, and four times four is sixteen.' },
  { cue: 'e4', text: 'Some calculators say one, because they glue the two and the bracket together.' },
  { cue: 'e5', text: 'Team sixteen or team one? Comment below, and hit like if you were right!' },
]);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function expr(runs, y, size, alpha = 1) {
  const w = runs.map(r => measure(r.s, size, 'bold', MONO)), tot = w.reduce((a, b) => a + b, 0); let x = 540 - tot / 2; const sp = [];
  runs.forEach((r, i) => { text(r.s, x, y, { size, font: MONO, color: r.color || '#fff', glow: r.glow ? r.color : null, glowBlur: 18, align: 'left', alpha }); sp.push([x, x + w[i]]); x += w[i]; });
  return sp;
}
function header(t, s, col, a, b, size = 64) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function box(x0, x1, y, col, a = 1) { ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 16; roundRect(x0 - 12, y - 90, x1 - x0 + 24, 150, 22); ctx.stroke(); ctx.restore(); }
function sceneAsk(t) {
  header(t, '5 SECONDS!', Y, -1, C.e2.start + .2, 70);
  expr([{ s: '8 ÷ 2(2+2)', color: '#fff' }, { s: ' = ?', color: Y, glow: 1 }], 560, 100);
  const c0 = E.count0, left = 5 - (t - c0);
  if (t >= c0 - .2 && t < E.up + .5) {
    const a = prog(t, c0 - .2, c0) * (1 - prog(t, E.up + .1, E.up + .5)), col = left > 2 ? Y : R;
    ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = '#333'; ctx.lineWidth = 18; ctx.beginPath(); ctx.arc(540, 900, 130, 0, 7); ctx.stroke();
    ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(540, 900, 130, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * clamp(left / 5)); ctx.stroke(); ctx.shadowBlur = 0;
    if (t < E.up) text(String(Math.max(1, Math.ceil(left))), 540, 905, { size: 170, color: col, font: MONO, glow: col, glowBlur: 20 });
    ctx.restore();
  }
  if (t >= E.up) withPop(t, E.up, 540, 900, () => text('TIME\'S UP!', 0, 0, { size: 96, color: R, glow: R, glowBlur: 20 }), .4);
}
function sceneSolve(t) {
  header(t, 'STEP BY STEP', B, C.e2.start, C.e4.start + .2, 60);
  if (t < E.br4) { const sp = expr([{ s: '8 ÷ 2', color: '#fff' }, { s: '(2+2)', color: Y, glow: t >= E.br }], 560, 100); if (t >= E.br) box(sp[1][0], sp[1][1], 560, Y, show(t, E.br)); }
  else if (t < E.ltr) { withPop(t, E.br4, 540, 560, () => { ctx.translate(-540, -560); expr([{ s: '8 ÷ 2', color: '#fff' }, { s: '(4)', color: Y, glow: 1 }], 560, 100); }, .35); text('2 + 2 = 4', 540, 760, { size: 56, color: Y, font: MONO, alpha: show(t, E.br4) }); }
  else if (t < E.r16) {
    const sp = expr([{ s: '8 ÷ 2', color: t >= E.div ? Y : '#fff', glow: t >= E.div }, { s: ' × 4', color: '#fff' }], 560, 100);
    const la = prog(t, E.ltr, E.ltr + .9); if (la > 0) { const x0 = sp[0][0], x1 = lerp(x0, sp[1][1], ease.inOut(la)); line(x0, 700, x1, 700, G, 10, 16); text('left → right', 540, 780, { size: 52, color: G, alpha: show(t, E.ltr + .4) }); }
    if (t >= E.div) { box(sp[0][0], sp[0][1], 560, Y, show(t, E.div)); text('8 ÷ 2 = 4', 540, 880, { size: 56, color: Y, font: MONO, alpha: show(t, E.div) }); }
  } else { expr([{ s: '4 × 4', color: '#fff' }, { s: ' = ', color: '#fff' }, { s: '16', color: G, glow: 1 }], 560, 110); withPop(t, E.r16 + .3, 540, 800, () => text('= 16', 0, 0, { size: 200, color: G, font: MONO, glow: G, glowBlur: 30 }), .5); }
}
function sceneCalc(t) {
  header(t, 'BUT SOME CALCULATORS…', R, C.e4.start, C.e5.start + .2, 56);
  expr([{ s: '8 ÷ ', color: '#fff' }, { s: '[2(4)]', color: R, glow: t >= E.calc }], 560, 100, show(t, E.calc));
  if (t >= E.one) { const a = show(t, E.one); text('= 8 ÷ 8', 540, 760, { size: 70, color: R, font: MONO, alpha: a }); withPop(t, E.one + .2, 540, 940, () => text('= 1', 0, 0, { size: 200, color: R, font: MONO, glow: R, glowBlur: 30 }), .5); }
}
function sceneTeam(t) {
  header(t, 'TEAM 16 OR TEAM 1?', Y, C.e5.start, TL.total + 1, 66);
  withPop(t, E.team, 300, 600, () => { ctx.fillStyle = 'rgba(124,255,107,.16)'; roundRect(-210, -150, 420, 300, 40); ctx.fill(); ctx.strokeStyle = G; ctx.lineWidth = 8; ctx.stroke(); text('TEAM', 0, -70, { size: 54, color: G }); text('16', 0, 50, { size: 150, color: G, font: MONO, glow: G, glowBlur: 24 }); }, .5);
  withPop(t, E.team + .35, 780, 600, () => { ctx.fillStyle = 'rgba(255,59,48,.16)'; roundRect(-210, -150, 420, 300, 40); ctx.fill(); ctx.strokeStyle = R; ctx.lineWidth = 8; ctx.stroke(); text('TEAM', 0, -70, { size: 54, color: R }); text('1', 0, 50, { size: 170, color: R, font: MONO, glow: R, glowBlur: 24 }); }, .5);
  if (t >= E.like) withPop(t, E.like, 540, 900, () => { const p = 1 + .05 * Math.sin((t - E.like) * 7); ctx.scale(p, p); ctx.fillStyle = B; ctx.shadowColor = B; ctx.shadowBlur = 26; roundRect(-250, -60, 500, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text('LIKE if you were right', 0, 4, { size: 42, color: '#fff' }); }, .4);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #44', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.e2.start + .3], [sceneSolve, C.e2.start, C.e4.start + .3], [sceneCalc, C.e4.start, C.e5.start + .3], [sceneTeam, C.e5.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
