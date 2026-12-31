// Episode 122 - the 37 trick (Math Bites #49): a three-digit number with equal digits divided by its digit sum is always 37 (aaa = 111a, sum = 3a, 111 = 3 * 37).
const E = TL.events, C = TL.cues;
console.assert([1, 2, 3, 4, 5, 6, 7, 8, 9].every(a => (111 * a) / (3 * a) === 37) && 222 / 6 === 37 && 555 / 15 === 37 && 111 === 3 * 37, '37 trick');
const caps = buildCaptions([
  { cue: 't0', text: 'Pick a number with three equal digits, like two hundred twenty-two.' },
  { cue: 't1', text: 'Add up its digits: two plus two plus two is six.' },
  { cue: 't2', text: 'Now divide the number by that sum: two hundred twenty-two divided by six is thirty-seven.' },
  { cue: 't3', text: 'Try five five five: five hundred fifty-five divided by fifteen is thirty-seven again!' },
  { cue: 't4', text: 'The secret: such a number is the digit times one hundred eleven, and one hundred eleven is three times thirty-seven.' },
  { cue: 't5', text: 'Did it work for your number? Comment it, and subscribe for more tricks!' },
]);
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
const rise = (t, t0, x, y, fn, d = .5) => { if (t >= t0) withPop(t, t0, x, y, fn, d); };
function header(t, s, col, a, b, size = 60) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function big(s, col, size, glow = 22) { text(s, 0, 0, { size, font: MONO, color: col, glow: col, glowBlur: glow }); }
function sceneA(t) {
  header(t, 'PICK A NUMBER', Y, -1, C.t2.start + .2);
  const t0 = C.t0.start;
  rise(t, t0 + 1.1, 540, 560, () => big('222', '#fff', 220));
  if (t >= t0 + 2.6) text('three equal digits', 540, 760, { size: 54, color: Y, alpha: show(t, t0 + 2.6) });
  const t1 = C.t1.start;
  if (t >= t1 + .3) { rise(t, t1 + .3, 540, 920, () => big('2 + 2 + 2', B, 100, 18)); }
  if (t >= t1 + 1.9) rise(t, t1 + 1.9, 540, 1060, () => big('= 6', G, 120));
}
function sceneDiv(t) {
  header(t, 'DIVIDE', B, C.t2.start, C.t3.start + .2);
  const t0 = C.t2.start;
  rise(t, t0 + .2, 540, 520, () => big('222 ÷ 6', '#fff', 150, 14));
  rise(t, t0 + 3.4, 540, 800, () => big('= 37', G, 220, 30), .6);
}
function sceneAgain(t) {
  header(t, 'AGAIN!', G, C.t3.start, C.t4.start + .2);
  const t0 = C.t3.start;
  rise(t, t0 + .3, 540, 480, () => big('555', '#fff', 170, 14));
  rise(t, t0 + 1.1, 540, 650, () => big('5+5+5 = 15', B, 80, 14));
  rise(t, t0 + 2.4, 540, 850, () => big('555 ÷ 15', '#fff', 120, 14));
  rise(t, t0 + 4.0, 540, 1050, () => big('= 37', G, 200, 30), .6);
}
function sceneWhy(t) {
  header(t, 'THE SECRET', Y, C.t4.start, C.t5.start + .2);
  const t0 = C.t4.start;
  rise(t, t0 + .3, 540, 480, () => { big('222 = 2 × 111', '#fff', 80, 12); });
  rise(t, t0 + 1.4, 540, 620, () => { big('555 = 5 × 111', '#fff', 80, 12); });
  rise(t, t0 + 3.3, 540, 820, () => { big('111 = 3 × 37', Y, 100, 22); });
  if (t >= t0 + 5.4) { text('digit × 111 ÷ (digit × 3)', 540, 1000, { size: 56, font: MONO, color: B, alpha: show(t, t0 + 5.4) }); text('= 111 ÷ 3 = 37', 540, 1090, { size: 66, font: MONO, color: G, alpha: show(t, t0 + 6.0) }); }
}
function sceneEnd(t) {
  header(t, 'TRY YOUR NUMBER', Y, C.t5.start, TL.total + 1, 64);
  text('37', 540, 600, { size: 260, font: MONO, color: G, glow: G, glowBlur: 30 });
  const pill = (a, y, label, col, w) => { if (t >= a) withPop(t, a, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 58, color: '#fff' }); }, .4); };
  pill(E.cmt, 880, 'COMMENT IT ↓', '#444', 560); pill(E.sub, 1060, 'SUBSCRIBE', R, 460);
  if (t >= E.sub) text('more math tricks', 540, 1180, { size: 44, color: '#ddd', alpha: show(t, E.sub + .2) });
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #49', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.t2.start + .3], [sceneDiv, C.t2.start, C.t3.start + .3], [sceneAgain, C.t3.start, C.t4.start + .3], [sceneWhy, C.t4.start, C.t5.start + .3], [sceneEnd, C.t5.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1400, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
