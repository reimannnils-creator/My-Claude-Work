// Episode 128 - the missing dollar riddle (Math Bites #52). Guests pay 3 x $10 = $30; room costs $25; $5 goes back: bellboy keeps $2, friends get $1 each.
// Each paid $9 = $27 = $25 (room) + $2 (bellboy); the $3 returned makes $30. Adding the $2 to the $27 is the mistake.
const E = TL.events, C = TL.cues;
console.assert(30 - 3 === 27 && 27 === 25 + 2 && 25 + 2 + 3 === 30 && 27 + 2 === 29, 'money');
const caps = buildCaptions([
  { cue: 'd0', text: 'Three friends rent a room for thirty dollars. Each pays ten.' },
  { cue: 'd1', text: 'The clerk finds the room costs only twenty-five, and sends five dollars back with the bellboy.' },
  { cue: 'd2', text: 'The bellboy keeps two dollars and gives each friend one dollar back.' },
  { cue: 'd3', text: 'Now each friend paid nine, that is twenty-seven. Add the bellboy\'s two, and you get twenty-nine. Where did the last dollar go?' },
  { cue: 'd4', text: 'Nothing is missing. The twenty-seven already includes the bellboy\'s two. Twenty-five for the room, plus two, plus the three dollars returned, is thirty.' },
  { cue: 'd5', text: 'Did you spot the trick? Comment your answer, and subscribe for more puzzles!' },
]);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b, size = 60) { const al = win(t, a, b, .3, .3); if (al > 0) text(s, 540, 292, { size, color: col, glow: col, glowBlur: 16, alpha: al }); }
function friend(x, y, col = '#fff') { ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x, y - 52, 30, 0, 7); ctx.moveTo(x, y - 22); ctx.lineTo(x, y + 52); ctx.moveTo(x - 36, y + 16); ctx.lineTo(x + 36, y + 16); ctx.moveTo(x, y + 52); ctx.lineTo(x - 28, y + 110); ctx.moveTo(x, y + 52); ctx.lineTo(x + 28, y + 110); ctx.stroke(); }
function bill(t, t0, x, y, label, col = G, w = 200) { if (t < t0) return; withPop(t, t0, x, y, () => { ctx.fillStyle = col; roundRect(-w / 2, -48, w, 96, 20); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 6; ctx.stroke(); text(label, 0, 4, { size: 64, color: '#0b2d12', font: MONO }); }, .35); }
const FX = [270, 540, 810];
function sceneA(t) {
  header(t, 'THE MISSING DOLLAR', Y, -1, C.d1.start + .2, 64);
  if (t >= E.f) for (let i = 0; i < 3; i++) withPop(t, E.f + i * .12, FX[i], 620, () => friend(0, 0), .3);
  [E.p1, E.p2, E.p3].forEach((a, i) => bill(t, a, FX[i], 860, '$10'));
  if (t >= E.p3 + .3) withPop(t, E.p3 + .3, 540, 1060, () => text('= $30', 0, 0, { size: 150, color: G, font: MONO, glow: G, glowBlur: 24 }), .45);
}
function sceneB(t) {
  header(t, 'THE ROOM COSTS LESS', B, C.d1.start, C.d2.start + .2, 58);
  bill(t, C.d1.start, 540, 560, '$30', G, 240);
  if (t >= E.cost) { bill(t, E.cost, 330, 820, 'ROOM $25', '#9fd4ff', 400); }
  if (t >= E.back) { bill(t, E.back, 760, 820, '$5 BACK', '#ffd45a', 330); text('→ bellboy', 760, 920, { size: 50, color: '#ddd', alpha: show(t, E.back + .2) }); }
}
function sceneC(t) {
  header(t, 'THE BELLBOY\'S SHARE', R, C.d2.start, C.d3.start + .2, 58);
  bill(t, C.d2.start, 540, 520, '$5', '#ffd45a', 200);
  if (t >= E.keep) { bill(t, E.keep, 300, 800, '$2 BELLBOY', '#ff9a9a', 440); }
  if (t >= E.give) for (let i = 0; i < 3; i++) { withPop(t, E.give + i * .25, FX[i] + 40, 1060, () => friend(-40, 0), .3); bill(t, E.give + i * .25 + .15, FX[i] + 40, 1230, '$1', G, 160); }
}
function sceneD(t) {
  header(t, 'DO THE MATH', Y, C.d3.start, C.d4.start + .2, 64);
  const row = (a, y, s, col, size = 90) => { if (t >= a) withPop(t, a, 540, y, () => text(s, 0, 0, { size, color: col, font: MONO, glow: col, glowBlur: 12 }), .35); };
  row(E.n9, 520, '3 × $9', '#fff'); row(E.t27, 680, '= $27', G); row(E.add2, 850, '+ $2 bellboy', '#ff9a9a', 78); row(E.t29, 1030, '= $29 ?!', R, 120);
  if (t >= E.q) withPop(t, E.q, 540, 1200, () => text('WHERE IS $1?', 0, 0, { size: 96, color: R, glow: R, glowBlur: 24 }), .45);
}
function sceneE(t) {
  header(t, 'NOTHING IS MISSING', G, C.d4.start, C.d5.start + .2, 64);
  const row = (a, y, s, col, size = 80) => { if (t >= a) withPop(t, a, 540, y, () => text(s, 0, 0, { size, color: col, font: MONO, glow: col, glowBlur: 12 }), .35); };
  row(E.none, 460, '$27 = $25 + $2', Y, 84);
  if (t >= E.inc) text('the $2 is already inside the $27!', 540, 575, { size: 44, color: '#ddd', alpha: show(t, E.inc) });
  row(E.r25, 760, 'room  $25', '#9fd4ff', 80); row(E.r2, 890, '+ bellboy  $2', '#ff9a9a', 80); row(E.r3, 1020, '+ returned  $3', '#ffd45a', 80);
  if (t >= E.tot) withPop(t, E.tot, 540, 1190, () => text('= $30 ✓', 0, 0, { size: 170, color: G, font: MONO, glow: G, glowBlur: 30 }), .5);
}
function sceneF(t) {
  header(t, 'DID YOU SPOT IT?', Y, C.d5.start, TL.total + 1, 70);
  text('$27 already contains the $2', 540, 560, { size: 54, color: G, glow: G, glowBlur: 16, alpha: show(t, C.d5.start + .2) });
  const pill = (a, y, label, col, w) => { if (t >= a) withPop(t, a, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 54, color: '#fff' }); }, .4); };
  pill(E.cmt, 820, 'COMMENT YOUR ANSWER ↓', '#444', 840); pill(E.sub, 1000, 'SUBSCRIBE', R, 460);
  if (t >= E.sub) text('more puzzles coming', 540, 1120, { size: 44, color: '#ddd', alpha: show(t, E.sub + .2) });
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #52', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, C.d1.start + .3], [sceneB, C.d1.start, C.d2.start + .3], [sceneC, C.d2.start, C.d3.start + .3], [sceneD, C.d3.start, C.d4.start + .3], [sceneE, C.d4.start, C.d5.start + .3], [sceneF, C.d5.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1400, size: 60, maxW: 940, hi: Y, strokeW: 14 });
}
