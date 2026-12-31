// Episode 96 - "0.000...1 with ω zeros?" (Math Bites #40). Answer to @Kaksksksks017 under the math hit "0.0001 / 9.9999".
// Decimal places are numbered 1, 2, 3, ... (no place ω), 10^-n -> 0, infinitesimals only in other systems (hyperreals).
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'w0', text: 'You asked: zero point zero zero zero... one, with omega zeros. Is that a real number?' },
  { cue: 'w1', text: 'Every digit of a decimal sits at a place: the first, the second, the third, and so on, forever.' },
  { cue: 'w2', text: 'But there is no place number omega. So a one after infinitely many zeros has nowhere to stand.' },
  { cue: 'w3', text: 'And zero point one, zero point zero one, zero point zero zero one shrink toward exactly zero.' },
  { cue: 'w4', text: 'Infinitely small numbers only exist in special number systems, like the hyperreals.' },
  { cue: 'w5', text: 'So in normal math, it\'s just zero. Team zero, or team tiny? Comment below!' },
]);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b, size = 64) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function sceneAsk(t) {
  text('YOU ASKED:', 540, 292, { size: 60, color: Y, glow: Y, glowBlur: 16 });
  const k = ease.outBack(prog(t, -.2, .25));
  ctx.save(); ctx.translate(540, 470); ctx.scale(k, k);
  ctx.fillStyle = '#1e1e1e'; roundRect(-430, -80, 860, 160, 22); ctx.fill(); ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
  text('@Kaksksksks017', -390, -30, { size: 32, color: '#aaa', align: 'left', weight: '600' });
  text('...the number of 0 is ω', -390, 30, { size: 50, color: '#fff', align: 'left' });
  ctx.restore();
  const b = show(t, E.big);
  if (b > 0) {
    textRuns([{ s: '0.000', color: '#fff' }, { s: '…', color: Y }, { s: '0001', color: '#fff' }], 540, 720, 110, MONO, { alpha: b });
    ctx.save(); ctx.globalAlpha *= b; ctx.strokeStyle = Y; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(300, 800); ctx.lineTo(300, 830); ctx.lineTo(780, 830); ctx.lineTo(780, 800); ctx.stroke(); ctx.restore();
    text('ω zeros', 540, 885, { size: 56, color: Y, alpha: b, glow: Y, glowBlur: 12 });
  }
  if (t >= E.real) withPop(t, E.real, 540, 1030, () => text('a real number?', 0, 0, { size: 70, color: B, glow: B, glowBlur: 14 }), .4);
}
// the row of digit boxes with their place numbers
function row(t, n, xs, y, omegaBox) {
  for (let i = 0; i < n; i++) {
    const x = xs + i * 110, a = show(t, E.row + .06 * i);
    ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = '#555'; ctx.lineWidth = 4; roundRect(x - 45, y - 60, 90, 110, 12); ctx.stroke(); ctx.restore();
    text('0', x, y, { size: 80, color: '#fff', font: MONO, alpha: a });
    const lt = [E.pl1, E.pl2, E.pl3][i] ?? E.pl3 + .15 * (i - 2);
    if (t >= lt) text(String(i + 1), x, y + 100, { size: 44, color: G, font: MONO, alpha: show(t, lt, .25) });
  }
}
function scenePlaces(t) {
  header(t, 'EVERY DIGIT HAS A PLACE', G, C.w1.start, C.w3.start + .1, 58);
  text('0.', 120, 600, { size: 80, color: '#fff', font: MONO, alpha: show(t, E.row) });
  row(t, 6, 230, 600);
  if (t >= E.forever) { const a = show(t, E.forever); text('…', 900, 600, { size: 80, color: '#fff', alpha: a }); text('… ∞', 920, 700, { size: 44, color: G, alpha: a }); }
  // w2: the box at place ω does not exist
  if (t >= E.omega) {
    const a = show(t, E.omega), fall = ease.in(prog(t, E.nowhere, E.nowhere + 1.1));
    ctx.save(); ctx.globalAlpha *= a; ctx.setLineDash([12, 10]); ctx.strokeStyle = R; ctx.lineWidth = 5; roundRect(495, 800, 90, 110, 12); ctx.stroke(); ctx.restore();
    text('place ω ?', 540, 980, { size: 48, color: R, alpha: a, font: MONO });
    line(470, 790, 610, 930, R, 8, 12); line(610, 790, 470, 930, R, 8, 12);
    text('1', 540 + 60 * fall, 860 + 700 * fall * fall, { size: 90, color: Y, font: MONO, glow: Y, glowBlur: 16, alpha: 1 - prog(t, E.nowhere + .8, E.nowhere + 1.2) });
    text('no place ω', 540, 1070, { size: 56, color: R, glow: R, glowBlur: 14, alpha: show(t, E.omega + .3) });
  }
}
function sceneShrink(t) {
  header(t, 'IT SHRINKS TO 0', B, C.w3.start, C.w4.start + .1);
  const items = [['0.1', E.s1, 1], ['0.01', E.s2, .1], ['0.001', E.s3, .01]];
  items.forEach(([s, t0, len], i) => {
    if (t < t0) return; const a = show(t, t0), y = 470 + i * 140;
    text(s, 330, y, { size: 70, color: '#fff', font: MONO, align: 'right', alpha: a });
    const w = 560 * Math.max(len, .006) * ease.out(prog(t, t0, t0 + .5));
    ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = B; ctx.shadowColor = B; ctx.shadowBlur = 12; ctx.fillRect(380, y - 30, w, 40); ctx.restore();
  });
  if (t >= E.s3 + .6) { const a = show(t, E.s3 + .6); text('0.0001 …', 330, 890, { size: 60, color: '#888', font: MONO, align: 'right', alpha: a }); text('→', 520, 890, { size: 70, color: '#888', alpha: a }); }
  if (t >= E.zero) withPop(t, E.zero, 740, 890, () => text('0', 0, 0, { size: 160, color: G, font: MONO, glow: G, glowBlur: 26 }), .5);
}
function sceneHyper(t) {
  header(t, 'ONLY IN OTHER SYSTEMS', Y, C.w4.start, C.w5.start + .1, 58);
  const a = show(t, E.hyper);
  textRuns([{ s: '0 < ', color: '#fff' }, { s: 'ε', color: Y }, { s: ' < 1/n', color: '#fff' }], 540, 560, 90, MONO, { alpha: a });
  text('for every n = 1, 2, 3, …', 540, 680, { size: 46, color: '#aaa', alpha: a });
  if (t >= E.hyp2) withPop(t, E.hyp2, 540, 850, () => text('HYPERREALS', 0, 0, { size: 96, color: B, glow: B, glowBlur: 22 }), .5);
  text('(not the normal numbers)', 540, 960, { size: 42, color: '#aaa', alpha: show(t, E.hyp2 + .3) });
}
function sceneEnd(t) {
  header(t, 'IN NORMAL MATH', G, C.w5.start, TL.total + 1);
  withPop(t, E.eq, 540, 480, () => textRuns([{ s: '0.000…1', color: '#fff' }, { s: ' = ', color: '#fff' }, { s: '0', color: G }], 0, 0, 100, MONO), .5);
  if (t >= E.team) {
    withPop(t, E.team, 310, 720, () => { ctx.fillStyle = 'rgba(124,255,107,.16)'; roundRect(-200, -110, 400, 220, 36); ctx.fill(); ctx.strokeStyle = G; ctx.lineWidth = 7; ctx.stroke(); text('TEAM 0', 0, 4, { size: 70, color: G }); }, .4);
    withPop(t, E.team + .3, 770, 720, () => { ctx.fillStyle = 'rgba(255,214,10,.14)'; roundRect(-200, -110, 400, 220, 36); ctx.fill(); ctx.strokeStyle = Y; ctx.lineWidth = 7; ctx.stroke(); text('TEAM TINY', 0, 4, { size: 52, color: Y }); }, .4);
  }
  followPill(t, E.follow, 540, 960, 'COMMENT');
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #40', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.w1.start + .3], [scenePlaces, C.w1.start, C.w3.start + .3], [sceneShrink, C.w3.start, C.w4.start + .3], [sceneHyper, C.w4.start, C.w5.start + .3], [sceneEnd, C.w5.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
