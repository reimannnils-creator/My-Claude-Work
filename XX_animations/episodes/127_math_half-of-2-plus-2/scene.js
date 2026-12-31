// Episode 127 - "Half of 2 + 2 = ?" in 3 seconds (Math Bites #51). Strict order of operations: (1/2 x 2) + 2 = 3; many people read half of (2+2) = 2.
const E = TL.events, C = TL.cues;
console.assert(0.5 * 2 + 2 === 3 && 0.5 * (2 + 2) === 2, 'two readings');
const caps = buildCaptions([
  { cue: 'h0', text: 'What is half of two plus two? Solve it in three seconds!' },
  { cue: 'h1', text: 'Team three: half of two is one, and one plus two is three.' },
  { cue: 'h2', text: 'Team two: first two plus two is four, and half of four is two.' },
  { cue: 'h3', text: 'Strict order of operations says three. But the wording is so unclear that many people hear half of four.' },
  { cue: 'h4', text: 'Three or two? Comment your team, and subscribe for more!' },
]);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function expr(runs, y, size, alpha = 1) {
  const w = runs.map(r => measure(r.s, size, 'bold', MONO)), tot = w.reduce((a, b) => a + b, 0); let x = 540 - tot / 2; const sp = [];
  runs.forEach((r, i) => { text(r.s, x, y, { size, font: MONO, color: r.color || '#fff', glow: r.glow ? r.color : null, glowBlur: 18, align: 'left', alpha }); sp.push([x, x + w[i]]); x += w[i]; });
  return sp;
}
function header(t, s, col, a, b, size = 64) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function box(x0, x1, y, col, a = 1, h = 130) { ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 16; roundRect(x0 - 12, y - h * .62, x1 - x0 + 24, h, 22); ctx.stroke(); ctx.restore(); }
function sceneAsk(t) {
  header(t, '3 SECONDS!', Y, -1, C.h1.start + .2, 70);
  expr([{ s: 'HALF OF 2 + 2', color: '#fff' }, { s: ' = ?', color: Y, glow: 1 }], 560, 84);
  const c0 = E.count0, left = 3 - (t - c0);
  if (t >= c0 - .2 && t < E.up + .5) {
    const a = prog(t, c0 - .2, c0) * (1 - prog(t, E.up + .1, E.up + .5)), col = left > 1.5 ? Y : R;
    ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = '#333'; ctx.lineWidth = 18; ctx.beginPath(); ctx.arc(540, 900, 130, 0, 7); ctx.stroke();
    ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(540, 900, 130, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * clamp(left / 3)); ctx.stroke(); ctx.shadowBlur = 0;
    if (t < E.up) text(String(Math.max(1, Math.ceil(left))), 540, 905, { size: 170, color: col, font: MONO, glow: col, glowBlur: 20 });
    ctx.restore();
  }
  if (t >= E.up) withPop(t, E.up, 540, 900, () => text('TIME\'S UP!', 0, 0, { size: 96, color: R, glow: R, glowBlur: 20 }), .4);
}
function sceneThree(t) {
  header(t, 'TEAM 3', G, C.h1.start, C.h2.start + .2, 80);
  expr([{ s: 'HALF OF 2 + 2', color: '#fff' }], 480, 70, .8);
  if (t >= E.a3) withPop(t, E.a3, 540, 700, () => { text('½ × 2 = 1', 0, 0, { size: 92, color: Y, font: MONO, glow: Y, glowBlur: 16 }); }, .4);
  if (t >= E.b3) withPop(t, E.b3, 540, 880, () => { text('1 + 2 = 3', 0, 0, { size: 92, color: '#fff', font: MONO }); }, .4);
  if (t >= E.r3) withPop(t, E.r3, 540, 1090, () => text('= 3', 0, 0, { size: 220, color: G, font: MONO, glow: G, glowBlur: 32 }), .5);
}
function sceneTwo(t) {
  header(t, 'TEAM 2', R, C.h2.start, C.h3.start + .2, 80);
  expr([{ s: 'HALF OF ', color: '#fff' }, { s: '(2 + 2)', color: Y, glow: t >= E.a2 }], 480, 70, .9);
  if (t >= E.a2) withPop(t, E.a2, 540, 700, () => { text('2 + 2 = 4', 0, 0, { size: 92, color: Y, font: MONO, glow: Y, glowBlur: 16 }); }, .4);
  if (t >= E.b2) withPop(t, E.b2, 540, 880, () => { text('½ × 4 = 2', 0, 0, { size: 92, color: '#fff', font: MONO }); }, .4);
  if (t >= E.r2) withPop(t, E.r2, 540, 1090, () => text('= 2', 0, 0, { size: 220, color: R, font: MONO, glow: R, glowBlur: 32 }), .5);
}
function sceneWhy(t) {
  header(t, 'STRICT RULES: MULTIPLY FIRST', B, C.h3.start, C.h4.start + .2, 52);
  const sp = expr([{ s: '½ × 2', color: '#fff' }, { s: ' + 2', color: '#fff' }], 540, 100);
  if (t >= E.s3) { box(sp[0][0], sp[0][1], 540, Y, show(t, E.s3)); withPop(t, E.s3 + .3, 540, 760, () => text('= 3', 0, 0, { size: 170, color: G, font: MONO, glow: G, glowBlur: 28 }), .5); }
  if (t >= E.w) { const a = show(t, E.w); text('but many hear:', 540, 960, { size: 54, color: '#ddd', alpha: a }); expr([{ s: '½ × (2 + 2) = 2', color: R, glow: 1 }], 1080, 80, a); }
}
function sceneEnd(t) {
  header(t, 'THREE OR TWO?', Y, C.h4.start, TL.total + 1, 70);
  withPop(t, E.team, 300, 620, () => { ctx.fillStyle = 'rgba(124,255,107,.16)'; roundRect(-210, -150, 420, 300, 40); ctx.fill(); ctx.strokeStyle = G; ctx.lineWidth = 8; ctx.stroke(); text('TEAM', 0, -70, { size: 54, color: G }); text('3', 0, 50, { size: 170, color: G, font: MONO, glow: G, glowBlur: 24 }); }, .5);
  withPop(t, E.team + .35, 780, 620, () => { ctx.fillStyle = 'rgba(255,59,48,.16)'; roundRect(-210, -150, 420, 300, 40); ctx.fill(); ctx.strokeStyle = R; ctx.lineWidth = 8; ctx.stroke(); text('TEAM', 0, -70, { size: 54, color: R }); text('2', 0, 50, { size: 170, color: R, font: MONO, glow: R, glowBlur: 24 }); }, .5);
  const pill = (a, y, label, col, w) => { if (t >= a) withPop(t, a, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 54, color: '#fff' }); }, .4); };
  pill(E.cmt, 940, 'COMMENT YOUR TEAM ↓', '#444', 760); pill(E.sub, 1100, 'SUBSCRIBE', R, 460);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #51', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.h1.start + .3], [sceneThree, C.h1.start, C.h2.start + .3], [sceneTwo, C.h2.start, C.h3.start + .3], [sceneWhy, C.h3.start, C.h4.start + .3], [sceneEnd, C.h4.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1340, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
