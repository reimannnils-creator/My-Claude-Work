// Episode 62 - funny Math short (Math Bites #33): 100 kg of watermelons, 99 % water, dried to 98 % water -> 50 kg. Photo cut-out generated with Claude Hub.
// 1 kg dry matter = 2 % of the new total, so the total is 50 kg (asserted below). Hook in the first frame, stickman reacts, question + subscribe at the end.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'b1', text: 'A farmer has a hundred kilos of watermelons. Ninety-nine percent of that is water.' },
  { cue: 'b2', text: 'He lets them dry in the sun, until they are ninety-eight percent water.' }, { cue: 'b3', text: 'Pfff, that is only one percent. Who cares?' },
  { cue: 'b4', text: 'So how heavy are they now?' }, { cue: 'b5', text: 'Only fifty kilos! Half of the weight is gone!' },
  { cue: 'b6', text: 'The dry part is one kilo, and one kilo is two percent. So everything weighs fifty.' }, { cue: 'b7', text: 'My brain just left the chat.' },
  { cue: 'b8', text: 'What was your guess? Comment it, and subscribe for more brain twisters!' },
]);
console.assert(100 * 0.01 === 1 && 1 / 0.02 === 50, 'dry matter 1 kg = 2 % of 50 kg');
const DRY = '#c58b4e', show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
function bg() { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(540, 600, 100, 540, 600, 900); g.addColorStop(0, '#10241a'); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
function sun(t) {
  const k = ease.outBack(prog(t, E.sun, E.sun + .5)); if (k <= 0) return; ctx.save(); ctx.translate(905, 500); ctx.scale(k, k * 1); ctx.rotate(t * .5);
  ctx.strokeStyle = '#FFD60A'; ctx.lineWidth = 9; ctx.lineCap = 'round'; for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(Math.cos(i * .5236) * 78, Math.sin(i * .5236) * 78); ctx.lineTo(Math.cos(i * .5236) * 108, Math.sin(i * .5236) * 108); ctx.stroke(); }
  ctx.fillStyle = '#FFD60A'; ctx.shadowColor = '#FFD60A'; ctx.shadowBlur = 40; ctx.beginPath(); ctx.arc(0, 0, 60, 0, 7); ctx.fill(); ctx.restore();
}
function scale(t, kg, q) {                                                        // kitchen scale with a green LED display
  ctx.save(); ctx.fillStyle = '#3a3f47'; roundRect(300, 790, 480, 120, 26); ctx.fill(); ctx.fillStyle = '#555c66'; roundRect(300, 790, 480, 18, 10); ctx.fill();
  ctx.fillStyle = '#06130a'; roundRect(380, 820, 320, 70, 12); ctx.fill();
  text(q ? '? kg' : kg.toFixed(kg % 1 ? 1 : 0) + ' kg', 540, 857, { size: 54, color: q && Math.floor(t * 3) % 2 ? '#2b7a3a' : '#5dff7a', font: MONO, glow: '#5dff7a', glowBlur: 14 }); ctx.restore();
}
function sceneA(t) {                                                              // watermelon on the scale + 99 % / 98 % water bar
  const dropK = ease.inOut(prog(t, E.drop, E.drop + 1.3)), kg = lerp(100, 50, dropK), sz = Math.sqrt(kg / 100), q = t >= E.ask && t < E.drop, wob = t >= E.drop && t < E.drop + 1.5 ? Math.sin((t - E.drop) * 30) * .04 : 0;
  glowBehind(540, 600, 380, '#2faa3c', .22);
  photo('watermelon', 540, 780 - 215 * sz, 430 * sz, { rot: wob, filter: t >= E.sun ? `saturate(${lerp(1, .78, prog(t, E.sun, E.pct98))})` : undefined });
  scale(t, kg, q);
  const pct = t >= E.pct98 ? lerp(99, 98, ease.out(prog(t, E.pct98, E.pct98 + .5))) : 99, bw = 760, x0 = 160, y0 = 960;
  ctx.fillStyle = B; roundRect(x0, y0, bw * pct / 100, 50, 14); ctx.fill(); ctx.fillStyle = DRY; ctx.fillRect(x0 + bw * pct / 100 - 6, y0, bw * (100 - pct) / 100 + 6, 50);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; roundRect(x0, y0, bw, 50, 14); ctx.stroke();
  text(Math.round(pct) + '% WATER', 540, 1040, { size: 48, color: B, glow: B, glowBlur: 12, weight: '800' });
  sun(t);
  if (t >= E.half) withPop(t, E.half, 790, 700, () => text('−50%', 0, 0, { size: 110, color: R, stroke: '#000', strokeW: 16, glow: R, glowBlur: 24, weight: '900', rot: .1 }), .5);
}
function sceneB(t) {                                                              // 50 cubes of 1 kg: one dry, 49 water
  const a = show(t, E.dry, .4);
  text('1 CUBE = 1 KG', 540, 330, { size: 56, color: Y, glow: Y, glowBlur: 14, alpha: a, weight: '800' });
  const cs = 70, x0 = 540 - 5 * cs, y0 = 470;
  for (let i = 0; i < 50; i++) { const r = Math.floor(i / 10), c = i % 10, t0 = i === 0 ? E.dry : E.two + i * .018, k = ease.outBack(prog(t, t0, t0 + .25)); if (k <= 0) continue;
    ctx.save(); ctx.translate(x0 + c * cs + cs / 2, y0 + r * cs + cs / 2); ctx.scale(k, k); ctx.fillStyle = i === 0 ? DRY : B; ctx.shadowColor = i === 0 ? DRY : B; ctx.shadowBlur = i === 0 ? 16 : 0; roundRect(-cs / 2 + 4, -cs / 2 + 4, cs - 8, cs - 8, 10); ctx.fill(); ctx.restore(); }
  const l1 = show(t, E.dry + .3); if (l1 > 0) text('dry part: 1 kg (it never leaves)', 540, 868, { size: 42, color: DRY, alpha: l1, weight: '700' });
  const l2 = show(t, E.two); if (l2 > 0) text('1 kg of 50 = 2%', 540, 930, { size: 56, color: '#fff', alpha: l2, font: MONO });
  if (t >= E.all50) withPop(t, E.all50, 540, 1005, () => textRuns([{ s: '50 KG', color: G }, { s: ' in total', color: '#fff' }], 0, 0, 70, MONO), .5);
}
function draw(t) {
  bg();
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #33', 540, 146, { size: 30, color: Y, alpha: .75 });
  const askT = t >= E.prompt, inB = t >= E.dry;
  if (!inB) text(t < E.ask ? '100 KG OF WATERMELONS' : 'HOW HEAVY NOW?', 540, 300, { size: 62, color: t < E.ask ? Y : R, glow: t < E.ask ? Y : R, glowBlur: 16, weight: '800' });
  const fa = 1 - prog(t, E.dry - .3, E.dry), fb = prog(t, E.dry - .1, E.dry + .3);
  ctx.save(); ctx.globalAlpha *= fa; if (fa > 0) sceneA(t); ctx.restore(); ctx.save(); ctx.globalAlpha *= fb; if (fb > 0) sceneB(t); ctx.restore();
  if (!askT) {
    const mood = t >= E.brain ? 'shock' : t >= E.drop ? 'shock' : t >= E.ask ? 'think' : t >= E.shrug ? 'cheer' : 'idle';
    funStick(t, 190, 1650, { s: 1.15, mood });
    sayBubble(t, C, 'b3', ['Pfff, only', 'one percent!'], 190, 1406, { size: 44 }); sayBubble(t, C, 'b7', ['My brain left', 'the chat.'], 190, 1406, { size: 44 });
  }
  drawCaptions(caps, t, { y: 1120, size: 62, maxW: 940, hi: Y, strokeW: 14 });
  commentPrompt(t, E.prompt + .35, 1330, { title: 'YOUR GUESS?', chips: [{ label: 'I GOT IT RIGHT', color: '#2faa3c', size: 38 }, { label: 'WAY OFF!', color: '#d63a2f', size: 40 }], chipW: 410 });
  subscribeCTA(t, E.sub, 540, 1590, { click: 1.1 });
}
