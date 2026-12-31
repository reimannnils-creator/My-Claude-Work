// Episode 61 - funny Math short (Math Bites #32): "One 18-inch pizza or two 12-inch pizzas?" with a photo cut-out (generated with Claude Hub, rights: channel owner).
// Areas: pi * 9^2 = 254.5 vs 2 * pi * 6^2 = 226.2 square inches -> +12.5 %. Hook in the first frame, stickman reacts, ends with a question (A or B) and a subscribe button.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'a1', text: 'One big eighteen-inch pizza, or two small twelve-inch pizzas?' }, { cue: 'a2', text: 'Two! More pizzas, more pizza!' },
  { cue: 'a3', text: 'Plot twist: pizza is measured by area. The big one is about two hundred fifty-four square inches.' },
  { cue: 'a4', text: 'The two small ones? Only about two hundred twenty-six.' }, { cue: 'a5', text: 'I have been lied to my whole life!' },
  { cue: 'a6', text: 'The big pizza gives you twelve and a half percent more.' }, { cue: 'a7', text: 'Which one do you pick? Comment A or B, and subscribe for more pizza math!' },
]);
const AB = Math.PI * 81, AS = 2 * Math.PI * 36;
console.assert(Math.round(AB) === 254 && Math.round(AS) === 226 && Math.abs((AB / AS - 1) * 100 - 12.5) < .05, 'areas');
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
const POS = { A: [300, 640, 405], B1: [790, 505, 240], B2: [790, 745, 240] };
function chip(x, y, letter, col, k = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.fillStyle = col; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); ctx.fill(); ctx.shadowBlur = 0; text(letter, 0, 3, { size: 58, color: '#111', weight: '800' }); ctx.restore(); }
function bg() { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(540, 640, 100, 540, 640, 900); g.addColorStop(0, '#1b1424'); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
function draw(t) {
  bg();
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #32', 540, 146, { size: 30, color: Y, alpha: .75 });
  const twist = t >= E.plot, askT = t >= E.ask;
  // headline (first frame = thumbnail)
  text(twist ? 'PLOT TWIST: AREA!' : 'WHICH IS MORE PIZZA?', 540, 300, { size: 64, color: twist ? R : Y, glow: twist ? R : Y, glowBlur: 16, weight: '800' });
  const intro = ease.outBack(clamp(t / .5 + .35)), pulseA = t >= E.area_a && t < E.area_b ? 1 + .05 * Math.sin((t - E.area_a) * 8) : 1, pulseB = t >= E.area_b && t < E.more ? 1 + .05 * Math.sin((t - E.area_b) * 8) : 1;
  const big = t >= E.more ? 1 + .1 * ease.outBack(prog(t, E.more, E.more + .4)) : 1, small = t >= E.more ? 1 - .1 * ease.out(prog(t, E.more, E.more + .4)) : 1;
  glowBehind(POS.A[0], POS.A[1], 330, '#7CFF6B', t >= E.area_a ? .35 : .12); glowBehind(790, 625, 330, '#3EA6FF', t >= E.area_b ? .35 : .12);
  photo('pizza', POS.A[0], POS.A[1], POS.A[2] * intro * pulseA * big, { rot: t * .15 });
  photo('pizza', POS.B1[0], POS.B1[1], POS.B1[2] * intro * pulseB * small, { rot: -t * .2 });
  photo('pizza', POS.B2[0], POS.B2[1], POS.B2[2] * intro * pulseB * small, { rot: t * .12 + 1 });
  chip(135, 470, 'A', '#7CFF6B', intro); chip(950, 400, 'B', '#3EA6FF', intro);
  // B gets picked by the stickman
  if (t >= E.pickb && t < E.plot) { const k = show(t, E.pickb); ctx.save(); ctx.globalAlpha *= k; ctx.strokeStyle = '#3EA6FF'; ctx.lineWidth = 8; ctx.setLineDash([22, 14]); roundRect(655, 365, 270, 520, 30); ctx.stroke(); ctx.restore(); }
  // labels -> formulas -> numbers
  const lab = (a, b, y, size, col) => { text(a, 300, y, { size, color: col, font: MONO }); text(b, 790, y, { size, color: col, font: MONO }); };
  const f = show(t, E.formula), n1 = 1 - f;
  ctx.save(); ctx.globalAlpha *= n1; lab('ONE 18-INCH', 'TWO 12-INCH', 925, 40, '#ddd'); ctx.restore();
  if (f > 0) { ctx.save(); ctx.globalAlpha *= f; lab('π · 9²', '2 · π · 6²', 905, 44, '#fff'); ctx.restore(); }
  const cnt = (t0, v, dur = .7) => Math.round(v * ease.out(prog(t, t0, t0 + dur)));
  if (t >= E.area_a) { const v = cnt(E.area_a, AB); ctx.save(); ctx.globalAlpha *= show(t, E.area_a, .2); text(v + ' sq in', 300, 985, { size: 66, color: G, font: MONO, glow: G, glowBlur: 16 }); ctx.restore(); }
  if (t >= E.area_b) { const v = cnt(E.area_b, AS); ctx.save(); ctx.globalAlpha *= show(t, E.area_b, .2); text(v + ' sq in', 790, 985, { size: 66, color: B, font: MONO, glow: B, glowBlur: 16 }); ctx.restore(); }
  if (t >= E.more) withPop(t, E.more, 300, 640, () => text('+12.5%', 0, 0, { size: 120, color: G, stroke: '#000', strokeW: 18, glow: G, glowBlur: 26, weight: '900', rot: -.12 }), .5);
  // stickman reactions
  if (!askT) {
    const mood = t >= E.more ? 'shock' : t >= E.lied ? 'cry' : t >= E.plot ? 'think' : t >= E.pickb ? 'cheer' : 'idle';
    funStick(t, 190, 1650, { s: 1.15, mood });
    sayBubble(t, C, 'a2', ['Two! More pizzas,', 'more pizza!'], 190, 1406, { size: 44 }); sayBubble(t, C, 'a5', ['Lied to my', 'whole life!'], 190, 1406, { size: 44 });
  }
  drawCaptions(caps, t, { y: 1120, size: 62, maxW: 940, hi: Y, strokeW: 14 });
  commentPrompt(t, E.ask + .35, 1330, { title: 'WHICH ONE?', chips: [{ label: 'A: ONE BIG', color: '#2faa3c', size: 40 }, { label: 'B: TWO SMALL', color: '#2a7fd4', size: 40 }], chipW: 410 });
  subscribeCTA(t, E.sub, 540, 1590, { click: 1.1 });
}
