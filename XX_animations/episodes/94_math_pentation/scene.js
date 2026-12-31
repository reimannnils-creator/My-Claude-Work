// Episode 94 - "You asked: 9 pentated to 9" (Math Bites #39), sequel to episode 49. Black background, yellow / light green / red / blue.
// 9↑↑↑2 = 9↑↑9 (tower of nine 9s), 9↑↑↑3 = 9↑↑(9↑↑9) (tower of 9s with height 9↑↑9), 9↑↑↑9 = nine 9s nested with eight ↑↑.
// Four arrows (hexation): Graham's g1 = 3↑↑↑↑3, Graham's number = g64.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'p0', text: 'You asked: what is nine pentated to nine?' },
  { cue: 'p1', text: 'Tetration was a power tower. Nine tetrated to nine is a tower of nine nines.' },
  { cue: 'p2', text: 'Pentation stacks towers. Nine pentated to three is a tower of nines, and its height is that whole number.' },
  { cue: 'p3', text: 'Nine pentated to nine repeats this again and again. Even its height could never be written down.' },
  { cue: 'p4', text: 'And with four arrows, Graham\'s number only begins.' },
  { cue: 'p5', text: 'Which giant number should I animate next? Comment below!' },
]);
let NEST = '9'; for (let i = 0; i < 8; i++) NEST = '9↑↑(' + NEST + ')';
console.assert((NEST.match(/9/g) || []).length === 9 && (NEST.match(/↑↑/g) || []).length === 8, '9↑↑↑9 = nine 9s, eight ↑↑');
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b, size = 64) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function tower(x, y, n, size, col, shown = n) {          // 9 with n-1 nines stacked as ever smaller superscripts
  let cx = x, cy = y, s = size;
  for (let i = 0; i < Math.min(n, shown); i++) { text('9', cx, cy, { size: s, color: i ? '#fff' : col, font: MONO, glow: i ? null : col, glowBlur: 18, align: 'left' }); cx += s * .58; cy -= s * .42; s *= .8; }
  return [cx, cy];
}
function brace(x, y0, y1, col, label, a = 1) {           // vertical brace on the right with a label
  ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.shadowColor = col; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.moveTo(x - 20, y0); ctx.lineTo(x, y0); ctx.lineTo(x, y1); ctx.lineTo(x - 20, y1); ctx.moveTo(x, (y0 + y1) / 2); ctx.lineTo(x + 20, (y0 + y1) / 2); ctx.stroke(); ctx.restore();
  if (label) text(label, x + 34, (y0 + y1) / 2, { size: 44, color: col, align: 'left', alpha: a, font: MONO });
}
function card(t) {
  const k = ease.outBack(prog(t, -.2, .25)), a = 1 - prog(t, C.p1.start - .2, C.p1.start + .2); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 560); ctx.scale(k, k);
  ctx.fillStyle = '#1e1e1e'; roundRect(-430, -95, 860, 190, 22); ctx.fill(); ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
  text('@sayazmoktan', -390, -40, { size: 32, color: '#aaa', align: 'left', weight: '600' });
  text('9↑↑↑9↑↑↑9', -390, 30, { size: 64, color: '#fff', align: 'left', font: MONO });
  ctx.restore();
  ctx.save(); ctx.globalAlpha *= a; const k2 = ease.outBack(prog(t, .3, .7)); ctx.translate(540, 820); ctx.scale(k2, k2);
  ctx.fillStyle = '#1e1e1e'; roundRect(-430, -80, 860, 160, 22); ctx.fill(); ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
  text('another viewer', -390, -30, { size: 30, color: '#aaa', align: 'left', weight: '600' });
  text('9 pentated to 9...', -390, 28, { size: 48, color: '#fff', align: 'left' });
  ctx.restore();
}
function sceneAsk(t) {
  text('YOU ASKED:', 540, 292, { size: 64, color: Y, glow: Y, glowBlur: 16 });
  text('9↑↑↑9', 540, 390, { size: 84, color: '#fff', font: MONO });
  card(t);
}
function sceneTet(t) {
  header(t, 'TETRATION = POWER TOWER', Y, C.p1.start, C.p2.start + .1, 54);
  textRuns([{ s: '9↑↑9', color: Y }, { s: ' = ', color: '#fff' }], 540, 440, 70, MONO);
  const n = t < E.tow1 ? 1 : 1 + Math.floor(8 * prog(t, E.tow1, E.tow1 + 1.6));
  const [, top] = tower(250, 980, 9, 150, Y, n);
  if (n >= 9) brace(820, top - 30, 990, B, '9 nines', show(t, E.tow1 + 1.6));
}
function scenePen(t) {
  header(t, 'PENTATION = TOWER OF TOWERS', R, C.p2.start, C.p3.start + .1, 50);
  const a = show(t, E.pen);
  textRuns([{ s: '9↑↑↑2', color: R }, { s: ' = ', color: '#fff' }, { s: '9↑↑9', color: Y }], 540, 430, 64, MONO, { alpha: a });
  if (t >= E.p3) {
    const b = show(t, E.p3);
    textRuns([{ s: '9↑↑↑3', color: R }, { s: ' = ', color: '#fff' }, { s: '9↑↑(9↑↑9)', color: Y }], 540, 530, 60, MONO, { alpha: b });
    // a very tall tower of small nines rising off the screen
    const rise = ease.inOut(prog(t, E.p3 + .2, E.height + .6));
    ctx.save(); ctx.globalAlpha *= b;
    for (let i = 0; i < 26; i++) { const y = 1070 - i * 30 - rise * 160; if (y < 600) break; text('9', 380 + i * 14, y, { size: 44 - i, color: i ? '#fff' : R, font: MONO, alpha: 1 - i / 30 }); }
    text('⋮', 760, 640, { size: 60, color: '#888' });
    ctx.restore();
    if (t >= E.height) brace(740, 640, 1080, Y, '9↑↑9', show(t, E.height));
    if (t >= E.height) text('height =', 776, 790, { size: 40, color: Y, align: 'left', alpha: show(t, E.height) });
  }
}
function sceneNest(t) {
  header(t, '9↑↑↑9', R, C.p3.start, C.p4.start + .1, 84);
  // the nested formula, revealed level by level (eight ↑↑, nine 9s)
  const lvl = 1 + Math.floor(8 * prog(t, E.nest0, E.nest1));
  const tok = []; for (let i = 0; i < lvl - 1; i++) tok.push('9↑↑('); tok.push('9'); tok.push(')'.repeat(lvl - 1));
  const lines = []; for (let i = 0; i < tok.length; i += 3) lines.push(tok.slice(i, i + 3).join(''));
  lines.forEach((l, i) => text(l, 540, 450 + i * 70, { size: 58, color: i === 0 ? Y : '#fff', font: MONO }));
  text('nine 9s · eight ↑↑', 540, 450 + Math.max(lines.length, 3) * 70 + 30, { size: 42, color: B, alpha: show(t, E.nest1) });
  if (t >= E.never) withPop(t, E.never, 540, 1060, () => text('CAN\'T BE WRITTEN DOWN', 0, 0, { size: 60, color: R, glow: R, glowBlur: 18 }), .5);
}
function sceneGraham(t) {
  header(t, '4 ARROWS = HEXATION', B, C.p4.start, TL.total + 1, 58);
  withPop(t, E.four, 540, 470, () => textRuns([{ s: 'g₁', color: G }, { s: ' = ', color: '#fff' }, { s: '3↑↑↑↑3', color: B }], 0, 0, 80, MONO), .5);
  if (t >= E.graham) {
    const a = show(t, E.graham);
    text('Graham\'s number = g₆₄', 540, 620, { size: 58, color: G, font: MONO, alpha: a });
    text('(64 levels, each one uses the last as its arrows)', 540, 700, { size: 32, color: '#aaa', alpha: a });
  }
  if (t >= E.ask) {
    const a = show(t, E.ask);
    text('Which number next?', 540, 830, { size: 64, color: Y, glow: Y, glowBlur: 14, alpha: a });
    textRuns([{ s: 'TREE(3)', color: '#fff' }, { s: '   ', color: '#fff' }, { s: 'googolplex', color: '#fff' }, { s: '   ', color: '#fff' }, { s: 'ω', color: '#fff' }], 540, 910, 46, MONO, { alpha: a });
  }
  followPill(t, E.follow, 540, 1040, 'COMMENT');
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #39', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.p1.start + .3], [sceneTet, C.p1.start, C.p2.start + .3], [scenePen, C.p2.start, C.p3.start + .3], [sceneNest, C.p3.start, C.p4.start + .3], [sceneGraham, C.p4.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
