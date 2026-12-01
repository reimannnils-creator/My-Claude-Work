// Episode 118 - Is zero even? (Math Bites #48). Even = splits into pairs with nothing left over; 0 things -> 0 pairs, nothing left -> even.
const E = TL.events, C = TL.cues;
console.assert([-2, 0, 2, 6].every(n => n % 2 === 0) && [-1, 1, 5].every(n => Math.abs(n % 2) === 1), 'parity');
const caps = buildCaptions([
  { cue: 'y0', text: 'Is zero even, odd, or neither?' },
  { cue: 'y1', text: 'A number is even if you can split it into pairs with nothing left over.' },
  { cue: 'y2', text: 'Zero things make zero pairs, and nothing is left. So zero is even!' },
  { cue: 'y3', text: 'It also fits the pattern: odd, even, odd. Minus one, zero, one.' },
  { cue: 'y4', text: 'Did you get it right? Comment your answer, and subscribe for more number facts!' },
]);
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b, size = 60) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function chip(x, y, label, col, w = 280, a = 1) { ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = 'rgba(255,255,255,.08)'; roundRect(x - w / 2, y - 60, w, 120, 30); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0; text(label, x, y + 4, { size: 54, color: col }); ctx.restore(); }
function sceneAsk(t) {
  header(t, 'ZERO IS...', Y, -1, C.y1.start + .2, 64);
  text('0', 540, 640, { size: 300, font: MONO, color: '#fff', glow: '#fff', glowBlur: 24 });
  [['EVEN', 200, G, .6], ['ODD', 540, B, 1.1], ['NEITHER', 880, R, 1.6]].forEach(([s, x, c, d]) => withPop(t, C.y0.start + d, x, 940, () => { ctx.fillStyle = 'rgba(255,255,255,.08)'; roundRect(-150, -60, 300, 120, 30); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.stroke(); text(s, 0, 4, { size: s === 'NEITHER' ? 44 : 54, color: c }); }, .4));
  withPop(t, C.y0.start + 2.1, 540, 1120, () => text('?', 0, 0, { size: 140, color: Y, glow: Y, glowBlur: 22 }), .4);
}
function dotsRow(n, y, t0, t, pairCol, leftCol, pairsAt) {
  const gap = 120, x0 = 540 - (n - 1) * gap / 2;
  for (let i = 0; i < n; i++) { const a = show(t, t0 + .08 * i); dot(x0 + i * gap, y, 34 * a, i === n - 1 && n % 2 ? leftCol : '#fff', 14); }
  if (t >= pairsAt) {
    const a = show(t, pairsAt);
    for (let i = 0; i + 1 < n; i += 2) { ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = pairCol; ctx.lineWidth = 6; ctx.shadowColor = pairCol; ctx.shadowBlur = 12; roundRect(x0 + i * gap - 52, y - 52, gap + 104, 104, 52); ctx.stroke(); ctx.restore(); }
  }
}
function sceneDef(t) {
  header(t, 'EVEN = PAIRS', G, C.y1.start, C.y2.start + .2);
  const t0 = C.y1.start;
  if (t >= t0 + .4) { text('6', 70, 560, { size: 110, font: MONO, color: '#fff', alpha: show(t, t0 + .4) }); dotsRow(6, 560, t0 + .5, t, G, R, t0 + 1.6); if (t >= t0 + 1.7) text('EVEN', 540, 690, { size: 60, color: G, alpha: show(t, t0 + 1.7) }); }
  if (t >= t0 + 2.6) { text('5', 70, 900, { size: 110, font: MONO, color: '#fff', alpha: show(t, t0 + 2.6) }); dotsRow(5, 900, t0 + 2.7, t, G, R, t0 + 3.3); if (t >= t0 + 3.4) text('one left over → ODD', 540, 1030, { size: 54, color: R, alpha: show(t, t0 + 3.4) }); }
}
function sceneZero(t) {
  header(t, 'AND ZERO?', Y, C.y2.start, C.y3.start + .2);
  const t0 = C.y2.start;
  text('0', 130, 600, { size: 110, font: MONO, color: '#fff', alpha: show(t, t0 + .2) });
  if (t >= t0 + .3) { ctx.save(); ctx.globalAlpha *= show(t, t0 + .3); ctx.setLineDash([18, 14]); ctx.strokeStyle = '#888'; ctx.lineWidth = 5; roundRect(260, 530, 660, 140, 40); ctx.stroke(); ctx.restore(); text('no things', 590, 616, { size: 50, color: '#999', alpha: show(t, t0 + .4) }); }
  if (t >= t0 + 1.8) text('0 pairs', 540, 800, { size: 64, color: B, alpha: show(t, t0 + 1.8) });
  if (t >= t0 + 2.9) text('nothing left over', 540, 900, { size: 64, color: B, alpha: show(t, t0 + 2.9) });
  if (t >= t0 + 4.0) withPop(t, t0 + 4.0, 540, 1090, () => text('EVEN!', 0, 0, { size: 190, color: G, glow: G, glowBlur: 30 }), .5);
}
function sceneLine(t) {
  header(t, 'THE PATTERN', B, C.y3.start, C.y4.start + .2);
  const t0 = C.y3.start;
  const ns = [-3, -2, -1, 0, 1, 2, 3];
  line(70, 760, 1010, 760, '#555', 6, 0);
  ns.forEach((n, i) => {
    const a = show(t, t0 + .3 + .35 * i), even = n % 2 === 0, col = even ? G : B, x = 155 + i * 128, hot = n === 0 && t >= t0 + 3.2;
    ctx.save(); ctx.globalAlpha *= a;
    if (hot) { ctx.strokeStyle = Y; ctx.lineWidth = 7; ctx.shadowColor = Y; ctx.shadowBlur = 20; roundRect(x - 58, 620, 116, 260, 28); ctx.stroke(); ctx.shadowBlur = 0; }
    dot(x, 760, hot ? 22 : 15, col, 14); text((n < 0 ? '−' : '') + Math.abs(n), x, 690, { size: 74, font: MONO, color: hot ? Y : '#fff' }); text(even ? 'EVEN' : 'ODD', x, 850, { size: 34, color: col });
    ctx.restore();
  });
  if (t >= t0 + 3.2) text('odd, even, odd, even…', 540, 1010, { size: 58, color: Y, alpha: show(t, t0 + 3.2) });
}
function sceneEnd(t) {
  header(t, 'ZERO IS EVEN!', G, C.y4.start, TL.total + 1, 66);
  text('0', 540, 560, { size: 260, font: MONO, color: G, glow: G, glowBlur: 26 });
  const pill = (a, y, label, col, w) => { if (t >= a) withPop(t, a, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 58, color: '#fff' }); }, .4); };
  pill(E.cmt, 820, 'COMMENT IT ↓', '#444', 560); pill(E.sub, 1000, 'SUBSCRIBE', R, 460);
  if (t >= E.sub) text('more number facts', 540, 1120, { size: 44, color: '#ddd', alpha: show(t, E.sub + .2) });
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #48', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.y1.start + .3], [sceneDef, C.y1.start, C.y2.start + .3], [sceneZero, C.y2.start, C.y3.start + .3], [sceneLine, C.y3.start, C.y4.start + .3], [sceneEnd, C.y4.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1300, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
