// Episode 92 - "Solve it in 3 seconds: 6 ÷ 2(1+2)" (Math Bites #38). Black background, yellow / light green / red / blue.
// Wish of @Robert-molert-productions. Left to right (÷ and × same rank): 6 ÷ 2 · 3 = 9; 2(3) as one block: 6 ÷ 6 = 1.
const E = TL.events, C = TL.cues;
console.assert(6 / 2 * (1 + 2) === 9 && 6 / (2 * (1 + 2)) === 1, 'the two readings');

const caps = buildCaptions([
  { cue: 'q0', text: 'Solve it in three seconds.' },
  { cue: 'q1', text: 'Time\'s up. Did you get one, or nine?' },
  { cue: 'q2', text: 'First the brackets: one plus two is three.' },
  { cue: 'q3', text: 'Division and multiplication have the same rank, so we go from left to right.' },
  { cue: 'q4', text: 'Six divided by two is three. And three times three is nine.' },
  { cue: 'q5', text: 'But some calculators say one, because they treat two times three as one block.' },
  { cue: 'q6', text: 'So, team nine or team one? Comment below!' },
]);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const EX_Y = 560, EX_S = 106;

// an expression as coloured runs, centred; returns the x-extent of each run (for arrows / boxes)
function expr(runs, y = EX_Y, size = EX_S, alpha = 1) {
  const w = runs.map(r => measure(r.s, size, 'bold', MONO)), tot = w.reduce((a, b) => a + b, 0);
  let x = 540 - tot / 2; const spans = [];
  runs.forEach((r, i) => {
    text(r.s, x, y, { size, font: MONO, color: r.color || '#fff', glow: r.glow ? r.color : null, glowBlur: 18, align: 'left', alpha });
    spans.push([x, x + w[i]]); x += w[i];
  });
  return spans;
}
function header(t, s, col, a, b, size = 64) {
  const al = win(t, a, b, .3, .3);
  if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al });
}
function box(x0, x1, y, col, a = 1, h = 170) {
  ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 16;
  roundRect(x0 - 12, y - h / 2 - 6, x1 - x0 + 24, h, 22); ctx.stroke(); ctx.restore();
}
function calculator(x, y, shown, col, t, t0, label) {
  const k = ease.outBack(prog(t, t0, t0 + .35)); if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = '#2a2a2e'; roundRect(-150, -210, 300, 420, 30); ctx.fill(); ctx.strokeStyle = '#555'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#b8c9a3'; roundRect(-120, -180, 240, 110, 12); ctx.fill();
  text(shown, 100, -122, { size: 84, color: '#1d2a14', font: MONO, align: 'right' });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { ctx.fillStyle = c === 3 ? '#e08a2a' : '#4a4a50'; roundRect(-118 + c * 62, -40 + r * 58, 50, 44, 8); ctx.fill(); }
  ctx.restore();
  if (label) text(label, x, y + 260, { size: 40, color: col, alpha: k });
}

// ------------------------------------------------------------------ scenes
function sceneAsk(t) {
  header(t, 'SOLVE IT IN 3 SECONDS', Y, -1, C.q2.start + .2);
  expr([{ s: '6 ÷ 2(1+2)', color: '#fff' }, { s: ' = ?', color: Y, glow: 1 }]);
  // countdown ring 3 - 2 - 1
  const c0 = E.count0, left = 3 - (t - c0);
  if (t >= c0 - .2 && t < E.up + .5) {
    const a = prog(t, c0 - .2, c0) * (1 - prog(t, E.up + .1, E.up + .5)), n = Math.max(1, Math.ceil(left));
    ctx.save(); ctx.globalAlpha *= a;
    ctx.strokeStyle = '#333'; ctx.lineWidth = 18; ctx.beginPath(); ctx.arc(540, 900, 130, 0, 7); ctx.stroke();
    const frac = clamp(left / 3), col = left > 1 ? Y : R;
    ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(540, 900, 130, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * frac); ctx.stroke(); ctx.shadowBlur = 0;
    const tick = (t - c0) % 1, pop = 1 + .25 * (1 - clamp(tick / .25));
    if (t < E.up) { ctx.translate(540, 905); ctx.scale(pop, pop); text(String(n), 0, 0, { size: 170, color: col, font: MONO, glow: col, glowBlur: 20 }); }
    ctx.restore();
  }
  if (t >= E.up) withPop(t, E.up, 540, 900, () => text('TIME\'S UP!', 0, 0, { size: 96, color: R, glow: R, glowBlur: 20 }), .4);
  if (t >= E.opt1) {                                         // the two camps
    const a = 1 - prog(t, C.q2.start - .1, C.q2.start + .3);
    ctx.save(); ctx.globalAlpha *= a;
    withPop(t, E.opt1, 330, 1060, () => { ctx.fillStyle = 'rgba(255,59,48,.18)'; roundRect(-150, -60, 300, 120, 60); ctx.fill(); ctx.strokeStyle = R; ctx.lineWidth = 6; ctx.stroke(); text('1 ?', 0, 3, { size: 72, color: R, font: MONO }); }, .4);
    withPop(t, E.opt9, 750, 1060, () => { ctx.fillStyle = 'rgba(124,255,107,.18)'; roundRect(-150, -60, 300, 120, 60); ctx.fill(); ctx.strokeStyle = G; ctx.lineWidth = 6; ctx.stroke(); text('9 ?', 0, 3, { size: 72, color: G, font: MONO }); }, .4);
    ctx.restore();
  }
}
function sceneSolve(t) {
  header(t, 'STEP BY STEP', B, C.q2.start, C.q5.start + .2);
  // q2: the brackets
  if (t < E.br3) {
    const sp = expr([{ s: '6 ÷ 2', color: '#fff' }, { s: '(1+2)', color: Y, glow: t >= E.br }]);
    if (t >= E.br) box(sp[1][0], sp[1][1], EX_Y, Y, show(t, E.br));
  } else if (t < C.q3.start + .1) {
    withPop(t, E.br3, 540, EX_Y, () => { ctx.translate(-540, -EX_Y); expr([{ s: '6 ÷ 2', color: '#fff' }, { s: '(3)', color: Y, glow: 1 }]); }, .35);
    text('1 + 2 = 3', 540, 760, { size: 60, color: Y, font: MONO, alpha: show(t, E.br3) });
  }
  // q3: same rank, left to right
  if (t >= C.q3.start + .1 && t < E.s1) {
    const sp = expr([{ s: '6 ', color: '#fff' }, { s: '÷', color: B, glow: 1 }, { s: ' 2 ', color: '#fff' }, { s: '×', color: B, glow: 1 }, { s: ' 3', color: '#fff' }]);
    const ra = show(t, E.rank);
    if (ra > 0) {
      for (const i of [1, 3]) { const cx = (sp[i][0] + sp[i][1]) / 2; line(cx, 640, cx, 690, B, 5, 10); }
      text('÷  and  ×  =  same rank', 540, 740, { size: 52, color: B, alpha: ra });
    }
    const la = prog(t, E.ltr, E.ltr + .9);
    if (la > 0) {
      const x0 = sp[0][0], x1 = lerp(x0, sp[4][1], ease.inOut(la)), y = 880;
      line(x0, y, x1, y, G, 10, 16);
      ctx.save(); ctx.fillStyle = G; ctx.beginPath(); ctx.moveTo(x1 + 30, y); ctx.lineTo(x1 - 6, y - 26); ctx.lineTo(x1 - 6, y + 26); ctx.closePath(); ctx.fill(); ctx.restore();
      text('left → right', 540, 960, { size: 56, color: G, alpha: show(t, E.ltr + .5) });
    }
  }
  // q4: 6 ÷ 2 = 3, 3 × 3 = 9
  if (t >= E.s1) {
    if (t < E.s2) {
      const sp = expr([{ s: '6 ÷ 2', color: Y, glow: 1 }, { s: ' × 3', color: '#fff' }]);
      box(sp[0][0], sp[0][1], EX_Y, Y, show(t, E.s1));
      text('6 ÷ 2 = 3', 540, 760, { size: 60, color: Y, font: MONO, alpha: show(t, E.s1 + .2) });
    } else {
      expr([{ s: '3 × 3', color: '#fff' }, { s: ' = ', color: '#fff' }, { s: '9', color: G, glow: 1 }], EX_Y, EX_S, 1);
      if (t >= E.nine) withPop(t, E.nine, 540, 860, () => text('= 9', 0, 0, { size: 200, color: G, font: MONO, glow: G, glowBlur: 30 }), .5);
    }
  }
}
function sceneCalc(t) {
  header(t, 'BUT SOME CALCULATORS…', R, C.q5.start, C.q6.start + .2, 58);
  calculator(300, 690, t >= E.calc + .4 ? '9' : '6÷2(1+2)'.slice(0, 1 + Math.floor(8 * prog(t, E.calc, E.calc + .4))), G, t, E.calc, 'left → right');
  calculator(780, 690, t >= E.one ? '1' : '', R, t, E.calc + .15, '2(3) = one block');
  if (t >= E.block) {
    const a = show(t, E.block), b = show(t, E.six);
    expr([{ s: '6 ÷ ', color: '#fff' }, { s: '[2(3)]', color: R, glow: 1 }, { s: ' = 6 ÷ 6 = 1', color: R }].map((r, i) => i < 2 ? r : Object.assign({}, r, { color: b > 0 ? R : '#000' })), 1045, 64, a);
  }
}
function sceneTeam(t) {
  header(t, 'TEAM 9 OR TEAM 1?', Y, C.q6.start, TL.total + 1, 70);
  withPop(t, E.team, 300, 600, () => {
    ctx.fillStyle = 'rgba(124,255,107,.16)'; roundRect(-210, -150, 420, 300, 40); ctx.fill(); ctx.strokeStyle = G; ctx.lineWidth = 8; ctx.shadowColor = G; ctx.shadowBlur = 20; ctx.stroke(); ctx.shadowBlur = 0;
    text('TEAM', 0, -70, { size: 54, color: G }); text('9', 0, 50, { size: 180, color: G, font: MONO, glow: G, glowBlur: 24 });
  }, .5);
  withPop(t, E.team + .35, 780, 600, () => {
    ctx.fillStyle = 'rgba(255,59,48,.16)'; roundRect(-210, -150, 420, 300, 40); ctx.fill(); ctx.strokeStyle = R; ctx.lineWidth = 8; ctx.shadowColor = R; ctx.shadowBlur = 20; ctx.stroke(); ctx.shadowBlur = 0;
    text('TEAM', 0, -70, { size: 54, color: R }); text('1', 0, 50, { size: 180, color: R, font: MONO, glow: R, glowBlur: 24 });
  }, .5);
  if (t >= E.team + .6) {                                   // the fraction fix: nobody argues
    const a = show(t, E.team + .6);
    text('no fight with fractions:', 540, 830, { size: 42, color: '#aaa', alpha: a });
    textRuns([{ s: '(6/2)·3 = 9', color: G }, { s: '    ', color: '#fff' }, { s: '6/(2·3) = 1', color: R }], 540, 900, 50, MONO, { alpha: a });
  }
  followPill(t, E.follow, 540, 1040, 'COMMENT');
}

function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #38', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.q2.start + .3], [sceneSolve, C.q2.start, C.q5.start + .3], [sceneCalc, C.q5.start, C.q6.start + .3], [sceneTeam, C.q6.start, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
