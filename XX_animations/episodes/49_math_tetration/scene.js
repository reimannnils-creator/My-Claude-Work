// Episode 49 - "Math! You were right: 9 tetrated to 9" (Math Bites #24). Black background, yellow / light green / red / blue.
// Answer to the comments under episode 34 (three nines). Checked here: 9^9 = 387 420 489 (BigInt) and 9^(9^9) has floor(9^9 * log10 9) + 1 = 369 693 100 digits.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 't1', text: 'In my last video, nine to the nine to the nine was the biggest number with three nines.' },
  { cue: 't2', text: 'But you wrote in the comments: nine tetrated to nine. You are right. It is far bigger.' },
  { cue: 't3', text: 'Tetration is a power tower. Nine double arrow two is nine to the nine. Nine double arrow three is nine to the nine to the nine.' },
  { cue: 't4', text: 'Nine double arrow four is so big, that even the number of its digits has three hundred sixty-nine million digits.' },
  { cue: 't5', text: 'Nine double arrow nine is a tower of nine nines. And nine triple arrow three is a tower of nines that is nine double arrow nine high.' },
  { cue: 't6', text: 'Thanks for the comments. Follow for more.' },
]);
const P99 = 9n ** 9n, DIG3 = Math.floor(387420489 * Math.log10(9)) + 1;
console.assert(P99 === 387420489n && DIG3 === 369693100, '9^9 and the digits of 9^9^9');
const group = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b, size = 62) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 330, { size, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }
function tower(x, y, n, size, col) {                      // 9 with n-1 nines stacked as ever smaller superscripts
  let cx = x, cy = y, s = size;
  for (let i = 0; i < n; i++) { text('9', cx, cy, { size: s, color: i ? '#fff' : col, font: MONO, glow: i ? null : col, glowBlur: 18, align: 'left' }); cx += s * .58; cy -= s * .42; s *= .74; }
}
function card(t, t0, x, y, handle, msg) {
  if (t < t0) return; const k = ease.outBack(prog(t, t0, t0 + .35));
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.fillStyle = '#1e1e1e'; roundRect(-430, -70, 860, 140, 22); ctx.fill(); ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
  text(handle, -390, -28, { size: 30, color: '#aaa', align: 'left', weight: '600' }); text(msg, -390, 26, { size: msg.length > 24 ? 34 : 44, color: '#fff', align: 'left' }); ctx.restore();
}
function sceneA(t) {
  header(t, 'LAST TIME', Y, -1, 99);
  withPop(t, .4, 330, 700, () => tower(0, 0, 3, 230, Y), .6);
  const a = show(t, E.last); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text(group(DIG3) + ' digits', 540, 930, { size: 56, color: G, glow: G, glowBlur: 14 }); text('the winner?', 540, 1030, { size: 48, color: '#aaa' }); ctx.restore(); }
}
function sceneB(t) {
  header(t, 'YOUR COMMENTS', Y, E.c1 - .2, 99);
  card(t, E.c1, 540, 520, '@JudithGloria-n6e', '9 tetrationed to 9');
  card(t, E.c2, 540, 700, '@sayazmoktan', '9↑↑↑9↑↑↑9');
  card(t, E.c3, 540, 880, '@NotPolypropylene', 'doesn’t this guy know hyperoperations');
  if (t >= E.right) withPop(t, E.right, 540, 1060, () => text('YOU ARE RIGHT', 0, 0, { size: 72, color: G, glow: G, glowBlur: 20 }), .5);
}
function sceneC(t) {
  header(t, 'TETRATION = POWER TOWER', Y, E.tdef - .2, 99, 54);
  const a = show(t, E.tdef); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: '9↑↑n', color: Y }, { s: ' = tower of n nines', color: '#fff' }], 540, 470, 52, MONO); ctx.restore(); }
  const b = show(t, E.r2); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; textRuns([{ s: '9↑↑2 = ', color: Y }, { s: '9⁹ = ' + group(P99), color: '#fff' }], 540, 640, 54, MONO); ctx.restore(); }
  const c = show(t, E.r3); if (c > 0) { ctx.save(); ctx.globalAlpha *= c; text('9↑↑3 = ', 300, 860, { size: 60, color: Y, font: MONO }); tower(470, 880, 3, 110, B); text(group(DIG3) + ' digits', 540, 1030, { size: 48, color: G }); ctx.restore(); }
}
function sceneD(t) {
  header(t, '9↑↑4', Y, E.r4 - .2, 99, 70);
  const a = show(t, E.r4); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text('9↑↑4 = ', 300, 600, { size: 60, color: Y, font: MONO }); tower(470, 620, 4, 110, B); ctx.restore(); }
  const b = show(t, E.dd); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; text('its number of digits', 540, 830, { size: 48, color: '#fff' }); text('itself has', 540, 900, { size: 48, color: '#fff' });
    withPop(t, E.dd + .2, 540, 1010, () => text(group(DIG3) + ' digits', 0, 0, { size: 64, color: R, glow: R, glowBlur: 18 }), .5); ctx.restore(); }
}
function sceneE(t) {
  header(t, 'EVEN BIGGER', Y, E.tower0 - .2, 99);
  const n = 1 + Math.floor(8 * prog(t, E.tower0, E.tower1)), fade = 1 - ease.inOut(prog(t, E.tri, E.tri + .6));
  if (fade > 0) { ctx.save(); ctx.globalAlpha *= fade; text('9↑↑9 =', 250, 860, { size: 56, color: Y, font: MONO }); tower(400, 880, n, 120, B); text('a tower of nine nines', 540, 1040, { size: 46, color: '#fff', alpha: show(t, E.tower0 + 1) }); ctx.restore(); }
  const a = show(t, E.tri); if (a > 0) { ctx.save(); ctx.globalAlpha *= a;
    textRuns([{ s: '9↑↑↑3', color: R }, { s: ' = a tower of nines', color: '#fff' }], 540, 470, 50, MONO);
    for (let i = 0; i < 12; i++) { const k = ease.out(prog(t, E.tri + i * .08, E.tri + i * .08 + .3)); if (k > 0) text('9', 470, 1060 - i * 40, { size: 46 - i * 2, color: i ? '#fff' : R, font: MONO, alpha: k * (1 - i * .06) }); }
    text('⋮', 470, 560, { size: 50, color: '#888' });
    ctx.strokeStyle = Y; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(530, 1075); ctx.lineTo(555, 1075); ctx.lineTo(555, 545); ctx.lineTo(530, 545); ctx.stroke();
    text('height:', 590, 790, { size: 44, color: '#fff', align: 'left' }); text('9↑↑9', 590, 850, { size: 60, color: Y, font: MONO, align: 'left', glow: Y, glowBlur: 14 }); text('nines', 590, 910, { size: 44, color: '#fff', align: 'left' });
    ctx.restore(); }
}
function sceneF(t) {
  header(t, 'THANKS FOR THE COMMENTS', Y, E.thanks - .1, 99, 56);
  withPop(t, E.thanks, 540, 720, () => tower(-200, 0, 3, 180, Y), .6);
  followPill(t, E.follow, 540, 1000);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #24', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.t2.start + .3], [sceneB, C.t2.start, C.t3.start + .3], [sceneC, C.t3.start, C.t4.start + .3], [sceneD, C.t4.start, C.t5.start + .3], [sceneE, C.t5.start, C.t6.start + .3], [sceneF, C.t6.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
