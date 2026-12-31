// Episode 56 - "Math! 4 cuts, 11 pizza pieces" (Math Bites #29): the lazy caterer's sequence n(n+1)/2 + 1.
// Four chords, every pair crosses inside the circle and no three meet in one point, so pieces = 1 + cuts + crossings = 1 + n + n(n-1)/2.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'p1', text: 'How many pieces can you cut a pizza into with only four straight cuts?' },
  { cue: 'p2', text: 'No cuts: one piece. One cut: two. Two cuts: four.' },
  { cue: 'p3', text: 'Three cuts: seven. Four cuts: eleven.' },
  { cue: 'p4', text: 'Why? Each new cut crosses all the old ones. The fourth cut crosses three lines, so it adds four pieces.' },
  { cue: 'p5', text: 'The formula: n times n plus one, divided by two, plus one. Follow for more.' },
]);
const CX = 540, CY = 640, RAD = 250, ANG = [[250, 80], [335, 205], [35, 215], [320, 90]];
const pt = a => [CX + RAD * Math.cos(rad(a)), CY + RAD * Math.sin(rad(a))];
const between = (a, lo, hi) => a > lo && a < hi;
const crosses = (c, d) => { const lo = Math.min(...c), hi = Math.max(...c); return between(d[0], lo, hi) !== between(d[1], lo, hi); };
const PIECES = n => n * (n + 1) / 2 + 1;
for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) console.assert(crosses(ANG[i], ANG[j]), 'cuts ' + i + ',' + j + ' cross');
console.assert([0, 1, 2, 3, 4].map(PIECES).join() === '1,2,4,7,11' && PIECES(4) === 1 + 4 + 6, 'lazy caterer');
const cutT = [E.cut1, E.cut2, E.cut3, E.cut4];
const nCuts = t => cutT.filter(x => t >= x).length;
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function inter(a, b) {                                                       // intersection of two chords
  const [p1, p2] = ANG[a].map(pt), [p3, p4] = ANG[b].map(pt), d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
  const u = ((p1[0] * p2[1] - p1[1] * p2[0]) * (p3[0] - p4[0]) - (p1[0] - p2[0]) * (p3[0] * p4[1] - p3[1] * p4[0])) / d, v = ((p1[0] * p2[1] - p1[1] * p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] * p4[1] - p3[1] * p4[0])) / d;
  return [u, v];
}
function sceneA(t) {
  text('PIZZA CUTS', 540, 330, { size: 56, color: Y, glow: Y, glowBlur: 14, alpha: show(t, E.q) });
  const a = show(t, E.q, .5); ctx.save(); ctx.globalAlpha *= a;
  ctx.fillStyle = '#3a2208'; ctx.beginPath(); ctx.arc(CX, CY, RAD, 0, 7); ctx.fill(); ctx.strokeStyle = Y; ctx.lineWidth = 10; ctx.shadowColor = Y; ctx.shadowBlur = 16; ctx.stroke(); ctx.shadowBlur = 0;
  const n = nCuts(t), focus = t >= E.cross && t < E.formula - .3;
  ANG.forEach((c, i) => {
    if (t < cutT[i]) return; const k = show(t, cutT[i], .35), [p, q] = c.map(pt), hot = focus ? i === 3 : t < cutT[i] + .8;
    ctx.strokeStyle = hot ? R : '#fff'; ctx.lineWidth = hot ? 9 : 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(lerp(p[0], q[0], k), lerp(p[1], q[1], k)); ctx.stroke();
  });
  if (t >= E.cross && n === 4) { for (let j = 0; j < 3; j++) { const [x, y] = inter(3, j), k = show(t, E.cross + .3 + j * .4, .25); if (k > 0) { ctx.fillStyle = Y; ctx.shadowColor = Y; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(x, y, 14 * k, 0, 7); ctx.fill(); ctx.shadowBlur = 0; } } }
  ctx.restore();
  // table: cuts / pieces
  const T0 = [E.n0, E.cut1, E.cut2, E.cut3, E.cut4];
  text('cuts', 150, 930, { size: 40, color: '#aaa', align: 'left', alpha: show(t, E.n0) }); text('pieces', 150, 1010, { size: 40, color: '#aaa', align: 'left', alpha: show(t, E.n0) });
  T0.forEach((t0, i) => { const k = show(t, t0 + (i ? .35 : 0)); if (k <= 0) return; text(String(i), 420 + i * 120, 930, { size: 56, color: '#fff', font: MONO, alpha: k }); text(String(PIECES(i)), 420 + i * 120, 1010, { size: 64, color: i === 4 ? G : Y, font: MONO, alpha: k, glow: i === 4 ? G : null, glowBlur: 16 }); });
  if (t >= E.adds) withPop(t, E.adds, 540, 1100, () => textRuns([{ s: '7', color: Y }, { s: ' + ', color: '#fff' }, { s: '4', color: R }, { s: ' = ', color: '#888' }, { s: '11', color: G }], 0, 0, 56, MONO), .5);
}
function sceneB(t) {
  withPop(t, E.formula, 540, 640, () => textRuns([{ s: 'n(n+1)', color: Y }, { s: ' / 2 + 1', color: '#fff' }], 0, 0, 100, MONO), .6);
  const a = show(t, E.formula + 1.2); if (a > 0) text('n = 4:  4·5/2 + 1 = 11', 540, 800, { size: 52, color: G, font: MONO, alpha: a });
  followPill(t, E.follow, 540, 1000);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #29', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.p5.start + .3], [sceneB, C.p5.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
