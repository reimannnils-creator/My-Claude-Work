// Episode 51 - "Math! 1 = 2? Find the mistake" (Math Bites #26). The classic fake proof; the mistake is the division by a - b = 0.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'a1', text: 'Here is a proof that one equals two. Find the mistake.' },
  { cue: 'a2', text: 'Let a equal b. Multiply both sides by a: a squared equals a b.' },
  { cue: 'a3', text: 'Subtract b squared on both sides.' }, { cue: 'a4', text: 'Factor both sides. Then divide by a minus b.' },
  { cue: 'a5', text: 'Since a equals b, two b equals b. So two equals one?' },
  { cue: 'a6', text: 'The mistake: a minus b is zero. We divided by zero, and that is never allowed. Follow for more.' },
]);
{ const a = 3, b = 3; console.assert(a * a === a * b && a * a - b * b === a * b - b * b && (a + b) * (a - b) === b * (a - b) && a - b === 0, 'every step before the division holds'); }
const LINES = [['l1', 'a = b'], ['l2', 'a² = ab'], ['l3', 'a² − b² = ab − b²'], ['l4', '(a+b)(a−b) = b(a−b)'], ['l5', 'a + b = b'], ['l6', '2b = b'], ['l7', '2 = 1']];
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
const Y0 = 400, DY = 100;
function sceneA(t) {
  withPop(t, E.q, 540, 640, () => textRuns([{ s: '1', color: '#fff' }, { s: ' = ', color: Y }, { s: '2', color: '#fff' }, { s: ' ?', color: R }], 0, 0, 200, MONO), .6);
  const a = show(t, E.find); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text('FIND THE MISTAKE', 540, 900, { size: 64, color: G, glow: G, glowBlur: 14 }); ctx.restore(); }
}
function sceneB(t) {
  LINES.forEach(([k, s], i) => {
    const a = show(t, E[k]); if (a <= 0) return; const y = Y0 + i * DY, last = i === 6, bad = i === 4 && t >= E.bad;
    ctx.save(); ctx.globalAlpha *= a * (t >= E.bad && i > 4 ? .35 : 1);
    if (bad) { ctx.strokeStyle = R; ctx.lineWidth = 6; ctx.shadowColor = R; ctx.shadowBlur = 16; roundRect(150, y - 46, 780, 92, 18); ctx.stroke(); ctx.shadowBlur = 0; }
    text(s, 540, y, { size: last ? 80 : 62, color: last ? R : (bad ? R : '#fff'), font: MONO, glow: last ? R : null, glowBlur: 18 });
    if (i === 4) { const b = show(t, E.l5); ctx.globalAlpha *= b; text('÷ (a−b)', 1000, y - 50, { size: 34, color: bad ? R : '#888', font: MONO, align: 'right' }); }
    ctx.restore();
  });
}
function sceneC(t) {
  header(t);
  withPop(t, E.zero, 540, 560, () => textRuns([{ s: 'a − b', color: '#fff' }, { s: ' = ', color: Y }, { s: '0', color: R }], 0, 0, 110, MONO), .5);
  if (t >= E.never) withPop(t, E.never, 540, 820, () => { textRuns([{ s: '÷ 0', color: R }], 0, 0, 150, MONO); ctx.strokeStyle = R; ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-170, -90); ctx.lineTo(170, 90); ctx.stroke(); }, .5);
  followPill(t, E.follow, 540, 1040);
}
function header(t) { const a = show(t, E.zero - .3); if (a > 0) text('THE MISTAKE', 540, 330, { size: 62, color: Y, glow: Y, glowBlur: 16, alpha: a }); }
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #26', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.a2.start + .3], [sceneB, C.a2.start, E.zero + .2], [sceneC, E.zero - .3, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
