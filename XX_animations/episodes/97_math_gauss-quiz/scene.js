// Episode 97 - "Add 1 to 100 in 5 seconds" (Math Bites #41). Gauss's pairing trick: 50 pairs of 101 -> 5050.
// Ends with a reason-based like / subscribe ask (own pill buttons, no platform logos).
const E = TL.events, C = TL.cues;
console.assert([...Array(100).keys()].reduce((a, k) => a + k + 1, 0) === 5050, '1 + ... + 100 = 5050');
const caps = buildCaptions([
  { cue: 'z0', text: 'Add up all numbers from one to one hundred. Five seconds. Go!' },
  { cue: 'z1', text: 'Legend says young Gauss did it in seconds. Here is his trick.' },
  { cue: 'z2', text: 'Pair the first and the last: one plus one hundred is one hundred one.' },
  { cue: 'z3', text: 'Two plus ninety-nine: one hundred one again. Every pair makes one hundred one.' },
  { cue: 'z4', text: 'Fifty pairs times one hundred one is five thousand fifty.' },
  { cue: 'z5', text: 'Did you get it in five seconds? Comment your answer!' },
  { cue: 'z6', text: 'Like if you knew the trick, and subscribe for a new puzzle every day!' },
]);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b, size = 64) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
// the numbers 1..100 as a 10 x 10 grid
const cell = n => [135 + ((n - 1) % 10) * 90, 420 + Math.floor((n - 1) / 10) * 62];
function grid(t, a, hi) {
  for (let n = 1; n <= 100; n++) { const [x, y] = cell(n), h = hi ? hi(n) : 0; text(String(n), x, y, { size: 36, color: h ? (h === 1 ? Y : B) : '#bbb', font: MONO, alpha: a * show(t, .004 * n, .25), glow: h ? (h === 1 ? Y : B) : null, glowBlur: 10 }); }
}
function sceneAsk(t) {
  header(t, '1 + 2 + 3 + … + 100 = ?', Y, -1, C.z1.start + .2, 60);
  grid(t, 1);
  const c0 = E.count0, left = 5 - (t - c0);
  if (t >= c0 - .2 && t < E.up + .4) {
    const a = prog(t, c0 - .2, c0) * (1 - prog(t, E.up, E.up + .4)), col = left > 2 ? Y : R;
    ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = '#333'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(540, 1080, 80, 0, 7); ctx.stroke();
    ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 16; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(540, 1080, 80, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * clamp(left / 5)); ctx.stroke(); ctx.shadowBlur = 0;
    if (t < E.up) text(String(Math.max(1, Math.ceil(left))), 540, 1084, { size: 100, color: col, font: MONO });
    ctx.restore();
  }
  if (t >= E.up) withPop(t, E.up, 540, 1080, () => text('TIME\'S UP!', 0, 0, { size: 84, color: R, glow: R, glowBlur: 18 }), .4);
}
function scenePairs(t) {
  header(t, 'GAUSS\'S TRICK', G, C.z2.start, C.z4.start + .1);
  const pairsShown = t < E.p2 ? 1 : t < E.all ? 2 : 1 + Math.min(49, Math.floor(49 * prog(t, E.all, E.all + .8)));
  grid(t, 1, n => { const k = Math.min(n, 101 - n); return k <= pairsShown ? (k <= 2 ? 1 : 2) : 0; });
  [[1, E.p1], [2, E.p2]].forEach(([k, t0], i) => {
    if (t < t0) return;
    const [x0, y0] = cell(k), [x1, y1] = cell(101 - k), p = ease.inOut(prog(t, t0, t0 + .6)), pts = [];
    for (let j = 0; j <= 30 * p; j++) { const u = j / 30; pts.push([lerp(x0, x1, u) + 380 * Math.sin(Math.PI * u) * (i ? .8 : 1), lerp(y0, y1, u)]); }
    polyline(pts, Y, 5, 12);
  });
  if (t >= E.p1sum) text('1 + 100 = 101', 540, 1060, { size: 60, color: Y, font: MONO, alpha: show(t, E.p1sum) * (t < E.p2 + .5 ? 1 : 0) });
  if (t >= E.p2 + .5 && t < E.all) text('2 + 99 = 101', 540, 1060, { size: 60, color: Y, font: MONO, alpha: show(t, E.p2 + .5) });
  if (t >= E.all) text('every pair = 101', 540, 1060, { size: 60, color: B, alpha: show(t, E.all) });
}
function sceneResult(t) {
  header(t, '50 PAIRS', B, C.z4.start, C.z6.start + .1);
  withPop(t, E.mult, 540, 560, () => textRuns([{ s: '50 × 101', color: '#fff' }, { s: ' = ', color: '#fff' }], 0, 0, 100, MONO), .5);
  if (t >= E.res) withPop(t, E.res, 540, 760, () => text('5050', 0, 0, { size: 220, color: G, font: MONO, glow: G, glowBlur: 30 }), .6);
  if (t >= E.ask) text('your answer? ↓ comments', 540, 980, { size: 50, color: Y, alpha: show(t, E.ask) });
}
function pill(t, t0, x, y, label, col, w = 380) {
  withPop(t, t0, x, y, () => { const p = 1 + .04 * Math.sin((t - t0) * 6); ctx.scale(p, p); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -56, w, 112, 56); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 3, { size: 56, color: '#fff' }); }, .45);
}
function sceneAskSub(t) {
  header(t, 'KNEW THE TRICK?', Y, C.z6.start, TL.total + 1);
  text('5050', 540, 520, { size: 140, color: G, font: MONO, glow: G, glowBlur: 20 });
  pill(t, E.like, 540, 720, 'LIKE', B);
  pill(t, E.sub, 540, 880, 'SUBSCRIBE', R, 460);
  if (t >= E.sub) text('a new puzzle every day', 540, 1010, { size: 46, color: '#fff', alpha: show(t, E.sub + .2) });
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #41', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.z2.start + .3], [scenePairs, C.z2.start, C.z4.start + .3], [sceneResult, C.z4.start, C.z6.start + .3], [sceneAskSub, C.z6.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
