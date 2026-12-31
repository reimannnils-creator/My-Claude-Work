// Episode 100 - "I can read your mind: you got 3" (Math Bites #42). Interactive: x -> 2x -> 2x+6 -> x+3 -> 3.
// Like ask at the reveal ("if it worked, hit like"), comment + subscribe at the end.
const E = TL.events, C = TL.cues;
[-7, 0, 1, 5, 42, 1000].forEach(x => console.assert((2 * x + 6) / 2 - x === 3, 'always 3'));
const caps = buildCaptions([
  { cue: 'r0', text: 'Think of any number. Don\'t tell me.' },
  { cue: 'r1', text: 'Double it.' }, { cue: 'r2', text: 'Add six.' }, { cue: 'r3', text: 'Divide by two.' },
  { cue: 'r4', text: 'Now subtract the number you started with.' },
  { cue: 'r5', text: 'You got three. Right? If it worked, hit like!' },
  { cue: 'r6', text: 'Your number always cancels out. Two x plus six, halved, minus x, is always three.' },
  { cue: 'r7', text: 'Which number did you pick? Comment it, and subscribe for more tricks!' },
]);
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
const STEPS = [['× 2', Y], ['+ 6', G], ['÷ 2', B], ['− your number', R]];
const ALG = ['x', '2x', '2x + 6', 'x + 3', '3'];
function sceneAsk(t) {
  text('I CAN READ', 540, 292, { size: 76, color: Y, glow: Y, glowBlur: 18 });
  text('YOUR MIND', 540, 380, { size: 76, color: Y, glow: Y, glowBlur: 18 });
  const p = 1 + .04 * Math.sin(t * 4);
  ctx.save(); ctx.translate(540, 640); ctx.scale(p, p);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.shadowColor = B; ctx.shadowBlur = 24; roundRect(-150, -150, 300, 300, 40); ctx.stroke(); ctx.shadowBlur = 0;
  text('?', 0, 10, { size: 220, color: '#fff', glow: B, glowBlur: 20 }); ctx.restore();
  text('think of a number', 540, 880, { size: 52, color: '#bbb', alpha: show(t, .5) });
}
function sceneSteps(t) {
  text('DO IT IN YOUR HEAD', 540, 292, { size: 58, color: '#fff', alpha: .9 });
  E.steps.forEach((t0, i) => {
    if (t < t0) return;
    const [s, col] = STEPS[i], y = 450 + i * 150, done = i < E.steps.filter(x => t >= x).length - 1;
    withPop(t, t0, 540, y, () => {
      ctx.fillStyle = done ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.1)'; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.globalAlpha *= done ? .55 : 1;
      roundRect(-330, -60, 660, 120, 30); ctx.fill(); ctx.stroke();
      text(s, 0, 4, { size: 70, color: col, font: MONO });
    }, .35);
    // a thinking timer under the newest step
    if (!done) { const k = prog(t, t0 + .7, t0 + 1.7); if (k > 0 && k < 1) { ctx.fillStyle = col; ctx.fillRect(210 + 0, y + 72, 660 * (1 - k), 8); } }
  });
}
function sceneReveal(t) {
  withPop(t, E.reveal, 540, 560, () => text('3', 0, 0, { size: 420, color: G, font: MONO, glow: G, glowBlur: 40 }), .6);
  text('you got 3, right?', 540, 830, { size: 56, color: '#fff', alpha: show(t, E.reveal + .3) });
  if (t >= E.like) withPop(t, E.like, 540, 990, () => { const p = 1 + .05 * Math.sin((t - E.like) * 7); ctx.scale(p, p); ctx.fillStyle = B; ctx.shadowColor = B; ctx.shadowBlur = 26; roundRect(-230, -60, 460, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text('LIKE if it worked', 0, 4, { size: 46, color: '#fff' }); }, .4);
}
function sceneWhy(t) {
  text('WHY? x CANCELS OUT', 540, 292, { size: 60, color: B, glow: B, glowBlur: 16 });
  ALG.forEach((s, i) => {
    const t0 = E.alg + i * .55; if (t < t0) return;
    const y = 430 + i * 125, col = i === 4 ? G : '#fff';
    withPop(t, t0, 540, y, () => { text(s, 0, 0, { size: i === 4 ? 110 : 80, color: col, font: MONO, glow: i === 4 ? G : null, glowBlur: 20 }); if (i) text(STEPS[i - 1][0], -300, -60, { size: 34, color: STEPS[i - 1][1], font: MONO }); }, .35);
  });
}
function sceneEnd(t) {
  text('WHICH NUMBER', 540, 292, { size: 70, color: Y, glow: Y, glowBlur: 16 });
  text('DID YOU PICK?', 540, 380, { size: 70, color: Y, glow: Y, glowBlur: 16 });
  const pill = (t0, y, label, col, w) => { if (t >= t0) withPop(t, t0, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 58, color: '#fff' }); }, .4); };
  pill(E.cmt, 600, 'COMMENT IT ↓', '#444', 520);
  pill(E.sub, 780, 'SUBSCRIBE', R, 460);
  if (t >= E.sub) text('for more tricks', 540, 900, { size: 46, color: '#ddd', alpha: show(t, E.sub + .2) });
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #42', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneAsk, -1, C.r1.start + .25], [sceneSteps, C.r1.start, C.r5.start + .25], [sceneReveal, C.r5.start, C.r6.start + .25], [sceneWhy, C.r6.start, C.r7.start + .25], [sceneEnd, C.r7.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
