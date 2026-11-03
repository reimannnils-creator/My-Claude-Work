// Episode 43 - "Math! Collatz: 27 takes 111 steps" (Math Bites #21). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the Collatz path of 27 (exact integer arithmetic) with 111 steps and a peak of 9232 at step 77.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'c1', text: "Pick any number. If it's even, halve it. If it's odd, triple it and add one." }, { cue: 'c2', text: 'Start with twenty-seven.' },
  { cue: 'c3', text: 'It climbs and climbs, all the way up to nine thousand two hundred thirty-two.' },
  { cue: 'c4', text: 'Then it crashes down, and after one hundred eleven steps, it reaches one.' },
  { cue: 'c5', text: 'Does every number end at one? Nobody knows. Follow for more.' },
]);
const path = n => { const p = [n]; while (n !== 1) { n = n % 2 ? 3 * n + 1 : n / 2; p.push(n); } return p; };
const P27 = path(27), STEPS = P27.length - 1, PEAK = Math.max(...P27), PEAKI = P27.indexOf(PEAK), DEMO = path(6);
console.assert(STEPS === 111 && PEAK === 9232 && PEAKI === 77, 'Collatz 27: 111 steps, peak 9232 at step 77');
console.assert(DEMO.join() === '6,3,10,5,16,8,4,2,1', 'demo path');
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 330, { size: 62, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }

function sceneA(t) {
  header(t, 'THE RULE', Y, -1, 99);
  const a = show(t, E.even), b = show(t, E.odd);
  if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: 'even  ', color: B }, { s: 'n ÷ 2', color: '#fff' }], 540, 520, 84, MONO); ctx.restore(); }
  if (b > 0) { ctx.save(); ctx.globalAlpha *= b; textRuns([{ s: 'odd   ', color: R }, { s: '3n + 1', color: '#fff' }], 540, 680, 84, MONO); ctx.restore(); }
  const k = Math.floor((t - E.demo0) / .15);
  if (t >= E.demo0 - .2) { text('example: start at 6', 540, 830, { size: 40, color: '#aaa', alpha: show(t, E.demo0 - .2) });
    const parts = []; DEMO.forEach((v, i) => { if (i <= k) parts.push({ s: (i ? ' → ' : '') + v, color: i === 0 ? Y : (v % 2 ? R : B) }); });
    if (parts.length) textRuns(parts, 540, 910, 42, MONO); }
}
function sceneB(t) { header(t, 'START', Y, E.big - .1, 99); withPop(t, E.big, 540, 760, () => text('27', 0, 0, { size: 380, color: Y, font: MONO, glow: Y, glowBlur: 34 }), .6); }
function sceneC(t) {
  header(t, 'THE PATH OF 27', Y, E.up0 - .3, 99);
  const X0 = 100, X1 = 990, YB = 900, YT = 480, xs = i => lerp(X0, X1, i / STEPS), ys = v => lerp(YB, YT, v / PEAK);
  ctx.strokeStyle = '#555'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X0, YB); ctx.lineTo(X1, YB); ctx.moveTo(X0, YB); ctx.lineTo(X0, YT - 30); ctx.stroke();
  text('0', X0 - 22, YB, { size: 30, color: '#888' }); text('steps →', X1 - 60, YB + 40, { size: 30, color: '#888' }); text('9232', X0 + 10, YT - 44, { size: 30, color: '#888', align: 'left' });
  let cur;
  if (t < E.peak) cur = PEAKI * prog(t, E.up0, E.peak); else if (t < E.down0) cur = PEAKI; else cur = PEAKI + (STEPS - PEAKI) * ease.inOut(prog(t, E.down0, E.down1));
  const n = Math.floor(cur), pts = []; for (let i = 0; i <= n; i++) pts.push([xs(i), ys(P27[i])]);
  const f = cur - n; if (n < STEPS) pts.push([lerp(xs(n), xs(n + 1), f), lerp(ys(P27[n]), ys(P27[n + 1]), f)]);
  polyline(pts, t >= E.down0 ? B : Y, 6, 14); const head = pts[pts.length - 1]; if (head) dot(head[0], head[1], 13, t >= E.one ? G : '#fff', 22);
  const val = P27[Math.min(n, STEPS)];
  text('step ' + Math.min(n, STEPS), 300, 985, { size: 50, color: '#fff', font: MONO }); text('n = ' + val, 740, 985, { size: 60, color: val % 2 ? R : B, font: MONO });
  const pk = show(t, E.peak); if (pk > 0) { withPop(t, E.peak, xs(PEAKI), ys(PEAK) - 56, () => text('9232', 0, 0, { size: 56, color: R, font: MONO, glow: R, glowBlur: 16 }), .4); ring(xs(PEAKI), ys(PEAK), E.peak + .05, t, R, 90, 1, 5); }
  if (t >= E.one) { ring(xs(STEPS), ys(1), E.one, t, G, 120, 1.1, 6); withPop(t, E.one, 700, 790, () => textRuns([{ s: '111 steps → ', color: '#fff' }, { s: '1', color: G }], 0, 0, 52, MONO), .5); }
}
function sceneD(t) {
  header(t, 'ALWAYS END AT 1?', Y, E.q - .1, 99);
  withPop(t, E.q, 540, 720, () => text('?', 0, 0, { size: 420, color: R, font: MONO, glow: R, glowBlur: 30 }), .6);
  const a = show(t, E.nobody); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text('tested far beyond 10²⁰', 540, 1000, { size: 46, color: '#fff' }); text('no proof yet', 540, 1070, { size: 54, color: Y }); ctx.restore(); }
  followPill(t, E.follow, 540, 1330);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #21', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, E.big + .3], [sceneB, E.big, E.up0 + .2], [sceneC, E.up0 - .3, E.q + .3], [sceneD, E.q, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
