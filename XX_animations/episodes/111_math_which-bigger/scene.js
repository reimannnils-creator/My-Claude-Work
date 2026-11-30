// Episode 111 - "Which is bigger?" (Math Bites #45): three duels, 3 s think timer, reveal with numbers.
const E = TL.events, C = TL.cues;
const DUELS = [
  { l: ['3', '4'], r: ['4', '3'], lv: '81', rv: '64', win: 'l', t: E.d1, th: E.t1, a: E.a1, end: C.w3.start, note: '' },
  { l: ['2', '100'], r: ['100', '10'], lv: '1.27 × 10³⁰', rv: '1 × 10²⁰', win: 'l', t: E.d2, th: E.t2, a: E.a2, end: C.w5.start, note: '12,000,000,000 × bigger' },
  { l: ['e', 'π'], r: ['π', 'e'], lv: '23.14', rv: '22.46', win: 'l', t: E.d3, th: E.t3, a: E.a3, end: C.w7.start, note: '' },
];
const caps = buildCaptions([
  { cue: 'w0', text: 'Which is bigger? Three seconds each. Go!' }, { cue: 'w1', text: 'Three to the power of four, or four to the power of three?' }, { cue: 'w2', text: 'Eighty-one beats sixty-four.' },
  { cue: 'w3', text: 'Next: two to the power of one hundred, or one hundred to the power of ten?' }, { cue: 'w4', text: 'Two to the hundred wins, by more than ten billion times.' },
  { cue: 'w5', text: 'Last one: e to the power of pi, or pi to the power of e?' }, { cue: 'w6', text: 'E to the pi is twenty-three point one four. Pi to the e is only twenty-two point four six.' },
  { cue: 'w7', text: 'How many did you get right? Comment your score!' },
]);
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
function power(base, exp, x, y, size, col, a = 1) {
  const bw = measure(base, size, 'bold', MONO), ew = measure(exp, size * .55, 'bold', MONO);
  text(base, x - (bw + ew) / 2, y, { size, color: col, font: MONO, align: 'left', alpha: a, glow: col, glowBlur: 14 });
  text(exp, x - (bw + ew) / 2 + bw, y - size * .55, { size: size * .55, color: col, font: MONO, align: 'left', alpha: a });
}
function duel(t, d, idx) {
  const th = d.th, len = d.a - d.th - .35, left = len - (t - th), a = show(t, d.t), rev = t >= d.a;
  const lc = rev ? (d.win === 'l' ? G : '#777') : B, rc = rev ? (d.win === 'r' ? G : '#777') : Y;
  ctx.save(); ctx.globalAlpha *= a;
  text(`DUEL ${idx + 1} / 3`, 540, 292, { size: 56, color: Y, glow: Y, glowBlur: 14 });
  for (const [x, p, col, key] of [[300, d.l, lc, 'l'], [780, d.r, rc, 'r']]) {
    ctx.fillStyle = rev && d.win === key ? 'rgba(124,255,107,.14)' : 'rgba(255,255,255,.06)'; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = rev && d.win === key ? 24 : 8;
    roundRect(x - 220, 440, 440, 300, 36); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
    power(p[0], p[1], x, 640, p[0].length > 2 ? 90 : 130, col);
  }
  text('VS', 540, 600, { size: 60, color: '#fff', alpha: .7 });
  if (t >= th && t < d.a) {
    ctx.strokeStyle = '#333'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(540, 960, 90, 0, 7); ctx.stroke();
    const col = left > 1 ? Y : R; ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 18; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(540, 960, 90, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * clamp(left / len)); ctx.stroke(); ctx.shadowBlur = 0;
    text(String(Math.max(1, Math.ceil(left))), 540, 968, { size: 110, color: col, font: MONO });
  }
  if (rev) {
    const k = ease.outBack(prog(t, d.a, d.a + .4));
    text(d.lv, 300, 830, { size: d.lv.length > 6 ? 52 : 80, color: lc, font: MONO, alpha: k }); text(d.rv, 780, 830, { size: d.rv.length > 6 ? 52 : 80, color: rc, font: MONO, alpha: k });
    const wx = d.win === 'l' ? 300 : 780; text('✓ BIGGER', wx, 930, { size: 54, color: G, glow: G, glowBlur: 16, alpha: k });
    if (d.note) text(d.note, 540, 1030, { size: 46, color: Y, alpha: show(t, d.a + .3) });
  }
  ctx.restore();
}
function sceneIntro(t) {
  text('WHICH IS', 540, 380, { size: 100, color: Y, glow: Y, glowBlur: 20 }); text('BIGGER?', 540, 500, { size: 130, color: Y, glow: Y, glowBlur: 24 });
  text('3 seconds each', 540, 680, { size: 54, color: '#bbb', alpha: show(t, .4) });
  const p = 1 + .05 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 900); ctx.scale(p, p); text('3 DUELS', 0, 0, { size: 90, color: B, glow: B, glowBlur: 16, alpha: show(t, .7) }); ctx.restore();
}
function sceneEnd(t) {
  text('YOUR SCORE?', 540, 400, { size: 100, color: Y, glow: Y, glowBlur: 20 });
  ['0', '1', '2', '3'].forEach((s, i) => withPop(t, E.ask + .1 * i, 220 + i * 215, 640, () => { ctx.strokeStyle = [R, Y, B, G][i]; ctx.lineWidth = 6; roundRect(-85, -85, 170, 170, 30); ctx.stroke(); text(s + '/3', 0, 12, { size: 70, color: '#fff', font: MONO }); }, .4));
  if (t >= E.cmt) withPop(t, E.cmt, 540, 900, () => { ctx.fillStyle = '#444'; roundRect(-260, -60, 520, 120, 60); ctx.fill(); text('COMMENT IT ↓', 0, 4, { size: 58, color: '#fff' }); }, .4);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #45', 540, 146, { size: 30, color: Y, alpha: .75 });
  const sc = [[sceneIntro, -1, C.w1.start + .1]];
  DUELS.forEach((d, i) => sc.push([tt => duel(tt, d, i), d.t - .15, d.end + .1]));
  sc.push([sceneEnd, C.w7.start, TL.total + 1]);
  drawScenes(t, sc, .25);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
