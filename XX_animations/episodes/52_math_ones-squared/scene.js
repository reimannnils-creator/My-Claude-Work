// Episode 52 - "Math! 111111111² = 12345678987654321" (Math Bites #27). Repunits squared climb up and back down;
// why: in the long multiplication each column holds as many ones as overlap (no carries up to nine ones). Checked with BigInt.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'b1', text: 'Eleven times eleven is one hundred twenty-one.' },
  { cue: 'b2', text: 'One hundred eleven times one hundred eleven is twelve thousand three hundred twenty-one.' },
  { cue: 'b3', text: 'Keep adding ones, and the digits climb up and back down.' },
  { cue: 'b4', text: 'With nine ones, you get one, two, three, four, five, six, seven, eight, nine, and back down to one.' },
  { cue: 'b5', text: 'Why? Each digit counts how many ones line up in that column. Follow for more.' },
]);
const rep = n => '1'.repeat(n), sq = n => String(BigInt(rep(n)) ** 2n);
console.assert(sq(2) === '121' && sq(3) === '12321' && sq(9) === '12345678987654321', 'repunit squares');
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const rowT = n => n === 2 ? E.r2 : n === 3 ? E.r3 : n === 9 ? E.r9 : lerp(E.more0, E.more1 - .4, (n - 4) / 4);
function sceneA(t) {
  for (let n = 2; n <= 9; n++) {
    const a = show(t, rowT(n)); if (a <= 0) continue; const y = 380 + (n - 2) * 92, big = n === 9;
    ctx.save(); ctx.globalAlpha *= a;
    text(rep(n) + '²', 470, y, { size: 46, color: Y, font: MONO, align: 'right' }); text('=', 505, y, { size: 46, color: '#888', font: MONO });
    const s = sq(n), lit = big ? Math.floor(17 * prog(t, E.count0, E.down + .2)) : 99;
    for (let i = 0; i < s.length; i++) text(s[i], 545 + i * 28, y, { size: 46, font: MONO, align: 'left', color: big ? (i < lit ? (s[i] === '9' ? Y : G) : '#555') : '#fff', glow: big && i < lit && s[i] === '9' ? Y : null, glowBlur: 16 });
    ctx.restore();
  }
}
function sceneB(t) {
  text('WHY? 111 × 111', 540, 330, { size: 60, color: Y, glow: Y, glowBlur: 14, alpha: show(t, E.why - .2) });
  const X = 760, S = 70;                                       // column right edge, column width
  for (let r = 0; r < 3; r++) { const a = show(t, E.why + .2 + r * .35); if (a <= 0) continue; for (let c = 0; c < 3; c++) text('1', X - (c + r) * S, 480 + r * 95, { size: 70, color: [Y, G, B][r], font: MONO, alpha: a }); }
  const lineA = show(t, E.why + 1.4); if (lineA > 0) { ctx.save(); ctx.globalAlpha *= lineA; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(X - 4 * S - 40, 720); ctx.lineTo(X + 40, 720); ctx.stroke(); ctx.restore(); }
  const res = '12321';
  for (let c = 0; c < 5; c++) { const a = show(t, E.why + 1.6 + c * .3); if (a > 0) text(res[4 - c], X - c * S, 800, { size: 80, color: '#fff', font: MONO, alpha: a, glow: c === 2 ? Y : null, glowBlur: 14 }); }
  const n = show(t, E.why + 3.2); if (n > 0) text('count the ones in each column', 540, 920, { size: 44, color: '#aaa', alpha: n });
  followPill(t, E.follow, 540, 1040);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #27', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, E.why - .1], [sceneB, E.why - .5, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
