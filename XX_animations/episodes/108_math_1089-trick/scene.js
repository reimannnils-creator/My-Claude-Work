// Episode 108 - the 1089 trick (Math Bites #43). Example 532: 532 - 235 = 297, 297 + 792 = 1089.
// Why: difference = 99(a-c) = digits (d-1), 9, (10-d); its reverse (10-d), 9, (d-1); the sum is always 1089.
const E = TL.events, C = TL.cues;
console.assert(532 - 235 === 297 && 297 + 792 === 1089, 'example');
const caps = buildCaptions([
  { cue: 't0', text: 'Pick a three-digit number. The first and last digit must differ by two or more.' },
  { cue: 't1', text: 'Reverse it, and subtract the smaller from the bigger.' },
  { cue: 't2', text: 'Now reverse the result, and add.' },
  { cue: 't3', text: 'You got one thousand eighty-nine. Right? If it worked, hit like!' },
  { cue: 't4', text: 'The middle digit is always nine, and the outer digits always add up to nine. That\'s why it ends at one thousand eighty-nine.' },
  { cue: 't5', text: 'Which number did you pick? Comment it, and subscribe for more tricks!' },
]);
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b, size = 60) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function sceneAsk(t) {
  header(t, 'THE 1089 TRICK', Y, -1, C.t1.start + .1, 72);
  const a = show(t, .3);
  text('pick a number like', 540, 470, { size: 46, color: '#bbb', alpha: a });
  const b = show(t, E.num);
  if (b > 0) { withPop(t, E.num, 540, 640, () => text('532', 0, 0, { size: 220, color: '#fff', font: MONO, glow: B, glowBlur: 24 }), .5); text('5 and 2 differ by 3 ✓', 540, 830, { size: 44, color: G, alpha: b }); }
}
function sceneSteps(t) {
  header(t, 'REVERSE · SUBTRACT · ADD', B, C.t1.start, C.t3.start + .1, 54);
  if (t >= E.s1) withPop(t, E.s1, 540, 520, () => textRuns([{ s: '532', color: '#fff' }, { s: ' − ', color: Y }, { s: '235', color: B }, { s: ' = ', color: '#fff' }, { s: '297', color: G }], 0, 0, 100, MONO), .5);
  if (t >= E.s1) text('reverse + subtract', 540, 620, { size: 40, color: '#aaa', alpha: show(t, E.s1 + .4) });
  if (t >= E.s2) withPop(t, E.s2, 540, 800, () => textRuns([{ s: '297', color: '#fff' }, { s: ' + ', color: Y }, { s: '792', color: B }, { s: ' = ', color: '#fff' }, { s: '?', color: R }], 0, 0, 100, MONO), .5);
  if (t >= E.s2) text('reverse + add', 540, 900, { size: 40, color: '#aaa', alpha: show(t, E.s2 + .4) });
}
function sceneReveal(t) {
  withPop(t, E.res, 540, 560, () => text('1089', 0, 0, { size: 300, color: G, font: MONO, glow: G, glowBlur: 40 }), .6);
  text('always. for every number.', 540, 800, { size: 52, color: '#fff', alpha: show(t, E.res + .4) });
  if (t >= E.like) withPop(t, E.like, 540, 960, () => { const p = 1 + .05 * Math.sin((t - E.like) * 7); ctx.scale(p, p); ctx.fillStyle = B; ctx.shadowColor = B; ctx.shadowBlur = 26; roundRect(-230, -60, 460, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text('LIKE if it worked', 0, 4, { size: 46, color: '#fff' }); }, .4);
}
function sceneWhy(t) {
  header(t, 'WHY IT WORKS', G, C.t4.start, C.t5.start + .1, 60);
  const a = show(t, E.why);
  text('difference of a number and its reverse', 540, 420, { size: 38, color: '#bbb', alpha: a });
  textRuns([{ s: '(d−1)', color: Y }, { s: ' 9 ', color: G }, { s: '(10−d)', color: B }], 540, 540, 86, MONO, { alpha: a });
  if (t >= E.mid) { const b = show(t, E.mid); text('+ its reverse:', 540, 650, { size: 38, color: '#bbb', alpha: b }); textRuns([{ s: '(10−d)', color: B }, { s: ' 9 ', color: G }, { s: '(d−1)', color: Y }], 540, 760, 86, MONO, { alpha: b }); }
  if (t >= E.nine) { const c = show(t, E.nine); text('(d−1) + (10−d) = 9', 540, 900, { size: 50, color: Y, font: MONO, alpha: c }); withPop(t, E.nine + .3, 540, 1040, () => text('= 1089', 0, 0, { size: 100, color: G, font: MONO, glow: G, glowBlur: 22 }), .5); }
}
function sceneEnd(t) {
  text('WHICH NUMBER', 540, 292, { size: 70, color: Y, glow: Y, glowBlur: 16 }); text('DID YOU PICK?', 540, 380, { size: 70, color: Y, glow: Y, glowBlur: 16 });
  const pill = (t0, y, label, col, w) => { if (t >= t0) withPop(t, t0, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 58, color: '#fff' }); }, .4); };
  pill(E.cmt, 600, 'COMMENT IT ↓', '#444', 520); pill(E.sub, 780, 'SUBSCRIBE', R, 460);
  if (t >= E.sub) text('for more tricks', 540, 900, { size: 46, color: '#ddd', alpha: show(t, E.sub + .2) });
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #43', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.t1.start + .25], [sceneSteps, C.t1.start, C.t3.start + .25], [sceneReveal, C.t3.start, C.t4.start + .25], [sceneWhy, C.t4.start, C.t5.start + .25], [sceneEnd, C.t5.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
