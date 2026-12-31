// Episode 50 - "Math! Why is 0! = 1?" (Math Bites #25). Black background, yellow / light green / red / blue.
// Three ways: walking down (n! / n = (n-1)!), counting arrangements (3 things: 6 orders; 0 things: 1 order), the empty product.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'z1', text: 'Why is zero factorial equal to one? Here are three ways to see it.' },
  { cue: 'z2', text: 'First: walk down. Four factorial is twenty-four. Divide by four: six. Divide by three: two. Divide by two: one. Divide by one: still one. That is zero factorial.' },
  { cue: 'z3', text: 'Second: counting. Three things can be lined up in six ways. Zero things can be lined up in exactly one way: the empty line.' },
  { cue: 'z4', text: 'Third: multiplying nothing gives one, just like adding nothing gives zero. It is the number that changes nothing.' },
  { cue: 'z5', text: 'So zero factorial is one. Follow for more.' },
]);
const fact = n => n <= 1 ? 1 : n * fact(n - 1);
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
console.assert(fact(4) === 24 && fact(3) === 6 && fact(4) / 4 === fact(3) && fact(1) / 1 === 1 && PERMS.length === fact(3), 'factorials');
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, size = 62) { const al = show(t, a, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 330, { size, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }
function sceneA(t) {
  withPop(t, E.q, 540, 640, () => textRuns([{ s: '0!', color: Y }, { s: ' = 1', color: '#fff' }, { s: ' ?', color: R }], 0, 0, 190, MONO), .6);
  const a = show(t, E.three); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; text('3 WAYS TO SEE IT', 540, 900, { size: 60, color: G, glow: G, glowBlur: 14 }); ctx.restore(); }
}
function sceneB(t) {
  header(t, '1. WALK DOWN', Y, E.first);
  const rows = [[4, 24, E.r4], [3, 6, E.r3], [2, 2, E.r2], [1, 1, E.r1], [0, 1, E.r0]], divs = [[4, E.d4], [3, E.d3], [2, E.d2], [1, E.d1]];
  rows.forEach(([n, v, t0], i) => {
    const a = show(t, t0); if (a <= 0) return; const y = 480 + i * 125, last = n === 0;
    ctx.save(); ctx.globalAlpha *= a;
    if (last && t >= E.zero) withPop(t, E.zero, 0, 0, () => {}, .5);
    const col = last ? G : '#fff', glow = last && t >= E.zero;
    text(n + '!', 330, y, { size: 78, color: Y, font: MONO, align: 'right' });
    text('= ' + v, 360, y, { size: 78, color: col, font: MONO, align: 'left', glow: glow ? G : null, glowBlur: 20 });
    ctx.restore();
  });
  divs.forEach(([k, t0], i) => {
    const a = show(t, t0); if (a <= 0) return; const y0 = 480 + i * 125, ym = y0 + 62;
    ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = R; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(640, ym, 52, -Math.PI / 2 * .8, Math.PI / 2 * .8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(640 + 52 * Math.cos(.8 * Math.PI / 2) - 16, ym + 52 * Math.sin(.8 * Math.PI / 2) + 4); ctx.lineTo(640 + 52 * Math.cos(.8 * Math.PI / 2), ym + 52 * Math.sin(.8 * Math.PI / 2)); ctx.lineTo(640 + 52 * Math.cos(.8 * Math.PI / 2) + 4, ym + 52 * Math.sin(.8 * Math.PI / 2) - 18); ctx.stroke();
    text('÷ ' + k, 720, ym, { size: 58, color: R, font: MONO, align: 'left' }); ctx.restore();
  });
}
function sceneC(t) {
  header(t, '2. COUNTING', Y, E.second);
  const COLS = [Y, G, B];
  PERMS.forEach((p, i) => {
    const t0 = E.abc + .3 + i * .3, a = show(t, t0, .25); if (a <= 0) return;
    const cx = 270 + (i % 3) * 270, cy = 470 + Math.floor(i / 3) * 130;
    ctx.save(); ctx.globalAlpha *= a;
    p.forEach((c, j) => { ctx.fillStyle = COLS[c]; roundRect(cx - 105 + j * 72, cy - 30, 60, 60, 10); ctx.fill(); });
    ctx.restore();
  });
  const b = show(t, E.abc + 2.2); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; textRuns([{ s: '3 things: ', color: '#fff' }, { s: '3! = 6', color: Y }, { s: ' orders', color: '#fff' }], 540, 760, 54, MONO); ctx.restore(); }
  const c = show(t, E.none); if (c > 0) { ctx.save(); ctx.globalAlpha *= c;
    text('0 things:', 540, 860, { size: 54, color: '#fff', font: MONO });
    ctx.setLineDash([16, 12]); ctx.strokeStyle = '#888'; ctx.lineWidth = 5; roundRect(400, 900, 280, 80, 16); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore(); }
  if (t >= E.empty) withPop(t, E.empty, 540, 1045, () => textRuns([{ s: '0! = 1', color: G }, { s: ' order', color: '#fff' }], 0, 0, 60, MONO), .5);
}
function sceneD(t) {
  header(t, '3. EMPTY PRODUCT', Y, E.third);
  const a = show(t, E.prod); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: '× nothing', color: '#fff' }, { s: '  =  ', color: '#888' }, { s: '1', color: G }], 540, 520, 76, MONO); ctx.restore(); }
  const b = show(t, E.sum); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; textRuns([{ s: '+ nothing', color: '#fff' }, { s: '  =  ', color: '#888' }, { s: '0', color: B }], 540, 650, 76, MONO); ctx.restore(); }
  const c = show(t, E.keep); if (c > 0) { ctx.save(); ctx.globalAlpha *= c;
    textRuns([{ s: '5 × ', color: '#fff' }, { s: '1', color: G }, { s: ' = 5', color: '#fff' }], 540, 830, 64, MONO);
    textRuns([{ s: '5 + ', color: '#fff' }, { s: '0', color: B }, { s: ' = 5', color: '#fff' }], 540, 920, 64, MONO);
    text('changes nothing', 540, 1030, { size: 52, color: Y, glow: Y, glowBlur: 12 }); ctx.restore(); }
}
function sceneE(t) {
  withPop(t, E.final, 540, 640, () => textRuns([{ s: '0!', color: Y }, { s: ' = ', color: '#fff' }, { s: '1', color: G }], 0, 0, 200, MONO), .6);
  followPill(t, E.follow, 540, 960);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #25', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.z2.start + .3], [sceneB, C.z2.start, C.z3.start + .3], [sceneC, C.z3.start, C.z4.start + .3], [sceneD, C.z4.start, C.z5.start + .3], [sceneE, C.z5.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
