// Episode 113 - "1 = -1" fake proof (Math Bites #46). The false step (root of a product split) is marked red at the end.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'm0', text: 'Here is a proof that one equals minus one. Find the mistake.' }, { cue: 'm1', text: 'One is the square root of one.' },
  { cue: 'm2', text: 'One is minus one times minus one. Split the root: root of minus one, times root of minus one.' },
  { cue: 'm3', text: 'That is i times i, which is minus one. So one equals minus one?!' },
  { cue: 'm4', text: 'The mistake: splitting a root only works if at least one number is positive. With two negatives, it breaks.' },
  { cue: 'm5', text: 'Did you spot it? Comment your answer, and subscribe for more proofs!' },
]);
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
const STEPS = [
  { s: [['1', '#fff']], t: -1 },
  { s: [['1 = √1', '#fff']], t: E.l1 },
  { s: [['= √((−1)(−1))', '#fff']], t: E.l2 },
  { s: [['= √(−1) · √(−1)', Y]], t: E.l3, id: 'bad' },
  { s: [['= i · i', B]], t: E.l4 },
  { s: [['= −1', R]], t: E.l5 },
];
function sceneProof(t) {
  text('1 = −1 ?', 540, 292, { size: 90, color: Y, glow: Y, glowBlur: 20 });
  const bad = t >= E.wrong;
  STEPS.slice(1).forEach((st, i) => {
    if (t < st.t) return;
    const y = 470 + i * 150, a = show(t, st.t), isBad = st.id === 'bad';
    ctx.save(); ctx.globalAlpha *= a;
    if (isBad && bad) { ctx.strokeStyle = R; ctx.lineWidth = 7; ctx.shadowColor = R; ctx.shadowBlur = 20; roundRect(150, y - 78, 780, 130, 28); ctx.stroke(); ctx.shadowBlur = 0; }
    text(st.s[0][0], 540, y, { size: 78, color: isBad && bad ? R : st.s[0][1], font: MONO, glow: isBad && bad ? R : null, glowBlur: 18 });
    ctx.restore();
  });
  if (t >= E.wrong) text('✗ √(ab) ≠ √a · √b', 540, 1185, { size: 54, color: R, font: MONO, alpha: show(t, E.wrong) });
  if (t >= E.why) text('works only if a or b ≥ 0', 540, 1010 + 0, { size: 0, color: '#000' });
}
function sceneEnd(t) {
  text('SPOTTED THE MISTAKE?', 540, 320, { size: 64, color: Y, glow: Y, glowBlur: 16 });
  const pill = (t0, y, label, col, w) => { if (t >= t0) withPop(t, t0, 540, y, () => { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -60, w, 120, 60); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 58, color: '#fff' }); }, .4); };
  pill(E.cmt, 600, 'COMMENT IT ↓', '#444', 520); pill(E.sub, 780, 'SUBSCRIBE', R, 460);
  text('more proofs coming', 540, 900, { size: 44, color: '#ddd', alpha: show(t, E.sub + .2) });
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #46', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneProof, -1, C.m5.start + .25], [sceneEnd, C.m5.start, TL.total + 1]], .25);
  drawCaptions(caps, t, { y: 1300, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
