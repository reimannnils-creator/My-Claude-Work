// Episode 67 (longform 16:9) - "10 math paradoxes that melt your brain". Part A: helpers, intro, chapters 1-3. Every frame is a pure function of t (timeline.json events).
// Look: Math Bites (black background, neon Y/G/R/B), photo cut-outs made with Claude Hub (rights: channel owner), the Stick (honey) reacts in the corner.
const E = TL.events, C = TL.cues, CH = E.ch, GU = E.guess;
const STX = 1745, STY = 915, X0 = 830;                               // Stick's feet / centre of the stage (x 70..1600)
const caps = buildCaptions(E.caps.map(c => ({ cue: c.cue, text: c.text, color: c.color || undefined })));
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d)), pop = (t, t0, d = .35) => ease.outBack(prog(t, t0, t0 + d));
const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const ACC = ['#FF9F1C', '#7CFF6B', '#3EA6FF', '#C77DFF', '#FF5D8F', '#FFD60A', '#4CC9F0', '#FFB703', '#F4F1DE', '#CFCFCF'];
const BGC = ['#2b1a0c', '#0e2a14', '#10182c', '#2a1230', '#2c1022', '#102430', '#0a1f33', '#2a210c', '#26260e', '#1c1c24'];
const TITLES = ['PIZZA', 'WATERMELONS', 'DARK SOCKS', 'MONTY HALL', 'BIRTHDAYS', '0.999… = 1', 'THE ROPE', "HILBERT'S HOTEL", 'CHESSBOARD RICE', 'MANHOLES'];
const MOOD = [];
const moodAt = (t, list) => { let m = 'idle'; for (const [t0, k] of list) if (t >= t0) m = k; return m; };
function bg(t, col) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * .42, H * .46, 80, W * .42, H * .46, 1050); g.addColorStop(0, col || '#1b1424'); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function headline(t, list, y = 160, size = 66) {                       // [[t0, string, colour], ...]: the latest entry whose t0 <= t
  let cur = null; for (const h of list) if (t >= h[0]) cur = h; if (!cur) return;
  const k = pop(t, cur[0], .4), col = cur[2] || Y;
  ctx.save(); ctx.translate(X0, y); ctx.scale(k, k); text(cur[1], 0, 0, { size, color: col, glow: col, glowBlur: 16, weight: '800', stroke: '#000', strokeW: 12 }); ctx.restore();
}
function arrowTo(x0, y0, x1, y1, col, lw = 8) {
  const a = Math.atan2(y1 - y0, x1 - x0); line(x0, y0, x1 - Math.cos(a) * 14, y1 - Math.sin(a) * 14, col, lw, 10);
  ctx.save(); ctx.translate(x1, y1); ctx.rotate(a); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-30, -16); ctx.lineTo(-30, 16); ctx.closePath(); ctx.fill(); ctx.restore();
}
function brainIcon(x, y, s, m = 0, o = {}) {                            // pink brain that melts (m = 0..1): flattens and grows drips
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s * (1 - .2 * m)); const pink = o.color || '#ff8fb3', dk = '#b83a6b';
  ctx.fillStyle = pink; ctx.strokeStyle = dk; ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) { const dx = -34 + i * 13.6, len = m * (14 + ((i * 5) % 4) * 11) * (1 + .15 * Math.sin(i + (o.t || 0) * 2)); if (len < 2) continue; ctx.beginPath(); ctx.moveTo(dx - 4.5, 14); ctx.lineTo(dx - 4.5, 14 + len); ctx.arc(dx, 14 + len, 4.5, Math.PI, 0, true); ctx.lineTo(dx + 4.5, 14); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  const lobes = r => { ctx.beginPath(); ctx.ellipse(-17, -2, 25 + r, 22 + r, 0, 0, 7); ctx.ellipse(17, -2, 25 + r, 22 + r, 0, 0, 7); ctx.ellipse(0, 6, 28 + r, 15 + r, 0, 0, 7); };
  ctx.fillStyle = dk; lobes(3); ctx.fill(); ctx.fillStyle = pink; lobes(0); ctx.fill();
  ctx.strokeStyle = dk; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, -22); ctx.quadraticCurveTo(-5, -8, 0, 2); ctx.quadraticCurveTo(5, 10, 0, 20); ctx.stroke();
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 8, -12); ctx.quadraticCurveTo(sx * 20, -20, sx * 30, -8); ctx.moveTo(sx * 10, 4); ctx.quadraticCurveTo(sx * 24, -4, sx * 36, 6); ctx.stroke(); }
  ctx.restore();
}
function meltLevel(t) { return E.melt.reduce((s, t0) => s + ease.out(prog(t, t0, t0 + .9)), 0) / 10; }
function brainMeter(t, full) {
  const lvl = full ? 1 : meltLevel(t); ctx.save(); ctx.globalAlpha *= .92; brainIcon(716, 50, .5, lvl, { t });
  text('BRAIN MELT', 756, 52, { size: 24, color: '#fff', alpha: .75, align: 'left', weight: '800' });
  const x = 930, y = 40, w = 300, h = 24, col = lvl < .5 ? G : lvl < .8 ? Y : R; ctx.fillStyle = 'rgba(255,255,255,.14)'; roundRect(x, y, w, h, 12); ctx.fill();
  if (lvl > .01) { ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12; roundRect(x, y, Math.max(h, w * lvl), h, 12); ctx.fill(); ctx.shadowBlur = 0; }
  text(Math.round(lvl * 100) + '%', x + w + 18, 52, { size: 26, color: col, align: 'left', weight: '900' }); ctx.restore();
}
function sunIcon(x, y, r, t) {
  ctx.save(); ctx.translate(x, y); ctx.shadowColor = Y; ctx.shadowBlur = 30; ctx.strokeStyle = Y; ctx.lineWidth = 8; ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + t * .6; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35); ctx.lineTo(Math.cos(a) * r * 1.8, Math.sin(a) * r * 1.8); ctx.stroke(); }
  ctx.fillStyle = Y; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.restore();
}
function pigeon(x, y, s = 1, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * (o.flip ? -1 : 1), s); ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-6, 20); ctx.lineTo(-8, 38); ctx.moveTo(10, 20); ctx.lineTo(10, 38); ctx.stroke(); ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
  ctx.fillStyle = '#8f9bab'; ctx.beginPath(); ctx.ellipse(0, 0, 34, 24, -.15, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6c7888'; ctx.beginPath(); ctx.ellipse(-6, 2, 20, 12, -.3, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8f9bab'; ctx.beginPath(); ctx.arc(30, -22, 14, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(42, -26); ctx.lineTo(58, -20); ctx.lineTo(42, -15); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(34, -27, 2.8, 0, 7); ctx.fill(); ctx.restore();
}
function hole(x, y, label, col) {                                         // pigeonhole: box with a dark arch and a label
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#2a2f3a'; ctx.strokeStyle = col; ctx.lineWidth = 6; roundRect(-100, -70, 200, 150, 16); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#05060a'; ctx.beginPath(); ctx.moveTo(-52, 80); ctx.lineTo(-52, 0); ctx.arc(0, 0, 52, Math.PI, 0); ctx.lineTo(52, 80); ctx.closePath(); ctx.fill(); ctx.restore();
  text(label, x, y + 125, { size: 38, color: col, weight: '800' });
}
const hopPos = (k, a, b, h = 130) => [lerp(a[0], b[0], ease.inOut(k)), lerp(a[1], b[1], ease.inOut(k)) - h * Math.sin(Math.PI * k)];
const HPOSE = (t, w = Math.sin(t * 2.2)) => ({
  idle: { lean: 2 + w, armF: [12, 14], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] },
  cheer: { lean: 0, armF: [138 + w * 6, 14], armB: [-138 - w * 6, -14], legF: [8, 6], legB: [-8, 6], air: Math.abs(Math.sin(t * 9)) * 18 },
  cry: { lean: 10, armF: [60, 130], armB: [40, 130], legF: [2, 0], legB: [-2, 0] },
  think: { lean: 3, armF: [110, 120], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] },
  shock: { lean: -6, armF: [128, 30], armB: [-128, -30], legF: [10, 6], legB: [-10, 6] },
  dizzy: { lean: 8 * Math.sin(t * 3), armF: [40, 20], armB: [-40, -20], legF: [6, 0], legB: [-6, 0] },
});
const HFACE = { idle: { eyes: 'dot', mouth: 'smile' }, cheer: { eyes: 'happy', mouth: 'big' }, cry: { eyes: 'flat', mouth: 'frown' }, think: { eyes: 'dot', mouth: 'flat', look: 4 }, shock: { eyes: 'wide', mouth: 'o' }, dizzy: { eyes: 'x', mouth: 'o' } };
function host(t, ci, o = {}) {
  const k = o.mood || moodAt(t, MOOD[ci] || []);
  return drawStick({ x: o.x ?? STX, y: o.y ?? STY, s: o.s ?? 1.25, dir: o.dir ?? -1, color: '#fff', outline: '#000', outlineW: 5, lw: 9, headFill: '#fff', faceColor: '#111', pose: HPOSE(t)[k], face: Object.assign({ look: 0 }, HFACE[k]), item: o.item });
}
const hsay = (t, id, lines, o = {}) => sayBubble(t, C, id, lines, o.x ?? STX, o.top ?? (STY - 295), { size: o.size ?? 44 });
const cnt = (t, t0, v, dur = .7) => Math.round(v * ease.out(prog(t, t0, t0 + dur)));
const mono = (s, x, y, size, col, extra = {}) => text(s, x, y, Object.assign({ size, color: col, font: MONO, glow: col, glowBlur: 14, weight: '800' }, extra));

// ---------------------------------------------------------------------------------------------------------------------- intro
function intro(t) {
  const d = E.intro; bg(t, '#241436');
  const k = pop(t, .15, .7); ctx.save(); ctx.translate(X0 + 150, 250); ctx.scale(k, k);
  text('10', -600, 20, { size: 310, color: Y, weight: '900', glow: Y, glowBlur: 36, stroke: '#000', strokeW: 22 });
  text('MATH', 130, -88, { size: 140, color: '#fff', weight: '900', stroke: '#000', strokeW: 22 }); text('PARADOXES', 130, 62, { size: 140, color: '#fff', weight: '900', stroke: '#000', strokeW: 22 }); ctx.restore();
  text('THAT WILL MELT YOUR BRAIN', X0 + 100, 440, { size: 68, color: R, glow: R, glowBlur: 20, weight: '800', stroke: '#000', strokeW: 12, alpha: show(t, d.ten[1][0], .5) });
  const PH6 = [['pizza', 250, 150], ['watermelon', 520, 125], ['sock_red', 780, 64], ['sock_blue', 920, 84], ['manhole_round', 1190, 150], ['manhole_square', 1470, 150]], out = 1 - show(t, d.in2[0][0] - .15, .35);
  PH6.forEach(([n, x, w], i) => { const kk = pop(t, 1.0 + i * .32, .5) * out; if (kk > 0) photo(n, x, 720 + Math.sin(t * 2 + i) * 8, w * kk, { rot: Math.sin(t * 1.3 + i * 2) * .12 }); });
  if (t >= d.in2[0][0] - .1 && t < d.in2[1][0]) withPop(t, d.in2[0][0] - .1, X0 + 100, 700, () => text('?', 0, 0, { size: 330, color: Y, weight: '900', glow: Y, glowBlur: 30, stroke: '#000', strokeW: 20 }), .5);
  lfCountdown(t, d.in2[1][0], d.in2[1][1] + .1, X0 + 100, 650, { color: Y });
  const m = ease.inOut(prog(t, d.in2[2][0], d.in2[2][0] + 2.2));
  if (t >= d.in2[1][1] + .3 && t < d.in4 + .85) { const kk = pop(t, d.in2[1][1] + .3, .5); ctx.save(); ctx.translate(X0 + 100, 690); ctx.scale(kk, kk); brainIcon(0, 0, 4.6, m, { t }); ctx.restore(); if (m > .6) text('MELT!', X0 + 560, 700, { size: 86, color: R, weight: '900', glow: R, glowBlur: 20, stroke: '#000', strokeW: 12, alpha: show(t, d.in2[2][0] + 1.2, .3) }); }
  if (t >= d.in4 + .9) photo('pizza', X0 + 100, 690, 280 * pop(t, d.in4 + .9, .5), { rot: t * .3 });
}
// ---------------------------------------------------------------------------------------------------------------------- 1 pizza
function ch1(t) {
  const d = E.p1, g = GU[0], c = CH[0];
  bg(t, BGC[0]);
  headline(t, [[c.card1 - .2, 'WHICH IS MORE PIZZA?', Y], [d.one, 'THE BIG ONE!', G], [d.area, 'PIZZA = AREA', B], [d.sq, 'AREA GROWS WITH WIDTH²', Y], [d.dbl, '2× WIDTH = 4× PIZZA', R]]);
  const a1 = 1 - show(t, d.dbl - .3, .4);
  if (a1 > 0) {
    ctx.save(); ctx.globalAlpha *= a1;
    const bigK = pop(t, d.big, .5), smK = pop(t, d.small, .5), spin = t * .15, grow = t >= d.more ? 1 + .06 * ease.outBack(prog(t, d.more, d.more + .4)) : 1;
    glowBehind(390, 470, 360, G, t >= d.one ? .38 : .1); glowBehind(1265, 470, 400, B, t >= d.area ? .3 : .08);
    if (bigK > 0) photo('pizza', 390, 470, 520 * bigK * grow, { rot: spin });
    if (smK > 0) { photo('pizza', 1090, 470, 347 * smK, { rot: -spin * 1.3 }); photo('pizza', 1440, 470, 347 * smK, { rot: spin + 1 }); }
    const f = show(t, d.area, .4);
    ctx.save(); ctx.globalAlpha *= (1 - f) * clamp(bigK); text('ONE 18-INCH', 390, 775, { size: 44, color: '#ddd', font: MONO }); text('TWO 12-INCH', 1265, 775, { size: 44, color: '#ddd', font: MONO }); ctx.restore();
    ctx.save(); ctx.globalAlpha *= f; text('π · 9²', 390, 775, { size: 52, color: '#fff', font: MONO }); text('2 · π · 6²', 1265, 775, { size: 52, color: '#fff', font: MONO }); ctx.restore();
    if (t >= d.n_big) { ctx.save(); ctx.globalAlpha *= show(t, d.n_big, .2); mono(cnt(t, d.n_big, 254.47) + ' sq in', 390, 845, 66, G); ctx.restore(); }
    if (t >= d.n_small) { ctx.save(); ctx.globalAlpha *= show(t, d.n_small, .2); mono(cnt(t, d.n_small, 226.19) + ' sq in', 1265, 845, 66, B); ctx.restore(); }
    if (t >= d.more) withPop(t, d.more, 390, 470, () => text('+12.5%', 0, 0, { size: 130, color: G, stroke: '#000', strokeW: 18, glow: G, glowBlur: 26, weight: '900', rot: -.12 }), .5);
    lfCountdown(t, g[0], g[1], 800, 470, { color: ACC[0] });
    ctx.restore();
  }
  const b2 = show(t, d.dbl, .4);
  if (b2 > 0) {
    ctx.save(); ctx.globalAlpha *= b2; const k1 = pop(t, d.dbl + .2, .5), k2 = pop(t, d.dbl + .6, .5);
    glowBehind(1020, 520, 300, R, .25);
    photo('pizza', 430, 520, 173 * k1, { rot: t * .2 }); photo('pizza', 1020, 520, 347 * k2, { rot: -t * .15 });
    text('6 INCH', 430, 730, { size: 44, color: '#ddd', font: MONO }); text('12 INCH', 1020, 730, { size: 44, color: '#ddd', font: MONO });
    const ar = show(t, d.dbl + 1.0, .5); if (ar > 0) { ctx.save(); ctx.globalAlpha *= ar; arrowTo(540, 520, 800, 520, Y, 10); text('WIDTH ×2', 670, 470, { size: 40, color: Y, weight: '800' }); ctx.restore(); }
    mono('28 sq in', 430, 795, 54, G, { alpha: show(t, d.dbl + 1.4, .3) });
    if (t >= d.n4) { mono('113 sq in', 1020, 795, 54, B, { alpha: show(t, d.n4, .3) }); withPop(t, d.n4 + .1, 650, 595, () => text('AREA ×4', 0, 0, { size: 62, color: R, stroke: '#000', strokeW: 14, glow: R, glowBlur: 20, weight: '900', rot: -.06 }), .5); }
    if (t >= d.best) withPop(t, d.best, 1310, 330, () => { ctx.rotate(.14); ctx.fillStyle = Y; ctx.shadowColor = Y; ctx.shadowBlur = 22; roundRect(-205, -46, 410, 92, 26); ctx.fill(); ctx.shadowBlur = 0; text('BEST DEAL!', 0, 3, { size: 56, color: '#111', weight: '900' }); }, .5);
    ctx.restore();
  }
}
MOOD[0] = [[0, 'idle'], [E.p1.q, 'think'], [E.p1.one, 'cheer'], [E.p1.sq, 'think'], [E.p1.lied, 'cry'], [E.p1.dbl, 'idle'], [E.p1.best, 'cheer']];
// ---------------------------------------------------------------------------------------------------------------------- 2 watermelons
function ch2(t) {
  const d = E.p2, g = GU[1], c = CH[1], PX = 11, BX = 150, Y1 = 530, Y2 = 650, BH = 60;
  bg(t, BGC[1]);
  headline(t, [[c.card1 - .2, '100 KG OF WATERMELONS', G], [d.dry, 'LET THEM DRY IN THE SUN', Y], [d.ans, 'ONLY 50 KG!', G], [d.dryone, 'THE DRY PART NEVER LEAVES', Y], [d.water, 'WATER: 99 KG → 49 KG', B]]);
  const half = t >= d.ans ? ease.out(prog(t, d.ans + .2, d.ans + .9)) : 0;
  for (let i = 0; i < 4; i++) { const k = pop(t, d.farm + i * .18, .45); if (k <= 0) continue; const out = i >= 2 ? half : 0; photo('watermelon', 280 + i * 180, 295 + Math.sin(t * 2 + i) * 4, 165 * k * (1 - out * .8), { alpha: 1 - out, rot: Math.sin(t + i) * .05 }); }
  if (t >= d.dry) { const k = pop(t, d.dry, .5); ctx.save(); ctx.translate(1030, 295); ctx.scale(k, k); sunIcon(0, 0, 52, t); ctx.restore(); }
  lfCountdown(t, g[0], g[1], 1360, 295, { color: ACC[1] });
  // bars: before (100 kg) and after (50 kg)
  const pb = ease.out(prog(t, d.pct99, d.pct99 + .7)), wB = 99 * PX * pb, dB = PX * pb;
  if (pb > 0) { ctx.fillStyle = B; ctx.fillRect(BX, Y1 - BH / 2, wB, BH); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 14; ctx.fillRect(BX + wB, Y1 - BH / 2, dB, BH); ctx.shadowBlur = 0; text('BEFORE: 100 KG', BX, Y1 - 52, { size: 34, color: '#ddd', align: 'left', alpha: pb }); text(t >= d.water ? 'WATER 99 KG' : '99% WATER', BX + 560, Y1 + 2, { size: 34, color: '#fff', alpha: pb, weight: '800' }); }
  const pa = ease.out(prog(t, d.ans, d.ans + .8)), full = 100 * PX / 2 * 2 * .5;                      // after: 50 kg = 550 px
  if (t >= d.dry) {
    ctx.save(); ctx.globalAlpha *= show(t, d.dry, .4) * (1 - pa * .0); const wOut = lerp(100 * PX, 50 * PX, ease.inOut(prog(t, d.ans, d.ans + .8)));
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4; ctx.setLineDash([16, 12]); roundRect(BX, Y2 - BH / 2, wOut, BH, 6); ctx.stroke(); ctx.setLineDash([]);
    text(t >= d.ans ? 'AFTER: 50 KG' : 'AFTER: 98% WATER', BX, Y2 - 52, { size: 34, color: '#ddd', align: 'left' });
    if (t < d.ans) text('? KG', BX + wOut / 2, Y2 + 2, { size: 52 * (1 + .08 * Math.sin((t - d.q) * 8)), color: Y, weight: '900', glow: Y, glowBlur: 12 });
    ctx.restore();
  }
  if (pa > 0) { const wW = 49 * PX * pa, dW = PX * pa; ctx.fillStyle = B; ctx.fillRect(BX, Y2 - BH / 2, wW, BH); ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 14; ctx.fillRect(BX + wW, Y2 - BH / 2, dW, BH); ctx.shadowBlur = 0; if (t >= d.water) text('WATER 49 KG', BX + 270, Y2 + 2, { size: 34, color: '#fff', weight: '800' }); }
  if (t >= d.ans) withPop(t, d.ans, 940, Y2 + 2, () => text('50 KG', 0, 0, { size: 118, color: G, stroke: '#000', strokeW: 16, glow: G, glowBlur: 26, weight: '900' }), .5);
  if (t >= d.half) withPop(t, d.half, 1330, Y2 + 2, () => text('−50%', 0, 0, { size: 96, color: R, stroke: '#000', strokeW: 16, glow: R, glowBlur: 22, weight: '900', rot: -.06 }), .5);
  if (t >= d.dryone) {
    const a = show(t, d.dryone, .3), x1 = BX + 99 * PX + PX / 2, x2 = BX + 49 * PX + PX / 2; ring(x1, Y1, d.dryone, t, G, 70, 1.2); ring(x2, Y2, d.dryone + .2, t, G, 70, 1.2);
    ctx.save(); ctx.globalAlpha *= a; text('1 KG', x1, Y1 - 58, { size: 40, color: G, weight: '900', glow: G, glowBlur: 12 }); text('1 KG', x2, Y2 + 62, { size: 40, color: G, weight: '900', glow: G, glowBlur: 12 }); ctx.restore();
  }
  if (t >= d.two) { ctx.save(); ctx.globalAlpha *= show(t, d.two, .3); mono('1 KG = 2 %', 700, 775, 58, Y); ctx.restore(); }
  if (t >= d.tot) { ctx.save(); ctx.globalAlpha *= show(t, d.tot, .3); mono('1 ÷ 0.02 = 50 KG', 700, 850, 58, G); ctx.restore(); }
  if (t >= d.stays) { ring(x1pos(), Y1, d.stays, t, G, 80, 1.1); ring(x2pos(), Y2, d.stays + .15, t, G, 80, 1.1); }
  function x1pos() { return BX + 99 * PX + PX / 2; } function x2pos() { return BX + 49 * PX + PX / 2; }
}
MOOD[1] = [[0, 'idle'], [E.p2.q, 'think'], [E.p2.ans, 'shock'], [E.p2.brain, 'shock']];
// ---------------------------------------------------------------------------------------------------------------------- 3 socks
const SOCKS = (() => { const r = rng(11), out = []; for (let i = 0; i < 12; i++) out.push({ n: i % 2 ? 'sock_blue' : 'sock_red', x: 200 + (i % 4) * 150 + (r() - .5) * 50, y: 400 + Math.floor(i / 4) * 140 + (r() - .5) * 40, rot: (r() - .5) * 2.6, w: 96 }); return out; })();
function ch3(t) {
  const d = E.p3, g = GU[2], c = CH[2], SL = [960, 1190, 1420], SY = 560;
  bg(t, BGC[2]);
  headline(t, [[c.card1 - .2, 'SOCKS IN THE DARK', Y], [d.three, '3 SOCKS!', G], [d.pig, 'THE PIGEONHOLE PRINCIPLE', B], [d.three_c, '3 COLORS → 4 SOCKS', Y], [d.rule, 'COLORS + 1', G]]);
  const dk = show(t, d.dark, .6) * (1 - show(t, d.three, .5)), a1 = 1 - show(t, d.pig - .3, .4);
  ctx.save(); ctx.globalAlpha *= 1 - .65 * (1 - a1);
  ctx.fillStyle = '#6b4423'; ctx.strokeStyle = '#000'; ctx.lineWidth = 6; roundRect(100, 250, 660, 550, 26); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#2b1a0c'; roundRect(130, 290, 600, 480, 14); ctx.fill();
  ctx.fillStyle = '#d9b36a'; roundRect(370, 258, 120, 16, 8); ctx.fill();
  ctx.save(); roundRect(130, 290, 600, 480, 14); ctx.clip(); SOCKS.forEach((s, i) => photo(s.n, s.x, s.y, s.w * pop(t, c.card1 + i * .06, .4), { rot: s.rot, shadow: false }));
  ctx.fillStyle = `rgba(0,0,0,${.74 * dk})`; ctx.fillRect(130, 290, 600, 480); ctx.restore(); ctx.restore();
  if (dk > .3) text('IT IS DARK!', 430, 345, { size: 54, color: '#fff', weight: '900', alpha: dk * (1 - show(t, d.q, .4) * .0), glow: Y, glowBlur: 14 });
  lfCountdown(t, g[0], g[1], 430, 540, { color: ACC[2] });
  // slots with the grabbed socks
  if (a1 > 0) {
    ctx.save(); ctx.globalAlpha *= a1;
    SL.forEach((x, i) => { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 5; ctx.setLineDash([18, 12]); roundRect(x - 90, SY - 100, 180, 200, 24); ctx.stroke(); ctx.setLineDash([]); text(String(i + 1), x, SY + 150, { size: 44, color: '#bbb', weight: '800' }); if (t >= d.q && t < d.two) text('?', x, SY, { size: 100, color: 'rgba(255,255,255,.35)', weight: '900' }); });
    const s1 = pop(t, d.two, .4), s2 = pop(t, d.two + .9, .4), s3 = pop(t, d.third + .4, .4);
    if (s1 > 0) photo('sock_red', SL[0], SY, 90 * s1, { rot: .2 }); if (s2 > 0) photo('sock_blue', SL[1], SY, 120 * s2, { rot: -.2 }); if (s3 > 0) photo('sock_red', SL[2], SY, 90 * s3, { rot: .1 });
    if (t >= d.two + 1.9 && t < d.third + .3) withPop(t, d.two + 1.9, 1075, 330, () => { text('✗', 0, -20, { size: 110, color: R, weight: '900', glow: R, glowBlur: 20 }); text('NO MATCH', 0, 55, { size: 40, color: R, weight: '800' }); }, .4);
    if (t >= d.third + 1.3) { const k = show(t, d.third + 1.3, .6); glowBehind(SL[0], SY, 150, G, .35 * k); glowBehind(SL[2], SY, 150, G, .35 * k); ctx.save(); ctx.globalAlpha *= k; ctx.strokeStyle = G; ctx.lineWidth = 8; ctx.shadowColor = G; ctx.shadowBlur = 14; ctx.beginPath(); ctx.moveTo(SL[0], SY - 112); ctx.quadraticCurveTo((SL[0] + SL[2]) / 2, SY - 270, SL[2], SY - 112); ctx.stroke(); ctx.restore(); withPop(t, d.third + 1.3, 1190, SY - 245, () => text('MATCH! ✓', 0, 0, { size: 64, color: G, stroke: '#000', strokeW: 12, weight: '900', glow: G, glowBlur: 18 }), .45); }
    ctx.restore();
  }
  // pigeonhole diagram
  const b2 = show(t, d.pig, .4) * (1 - show(t, d.three_c - .3, .4)), b3 = show(t, d.three_c, .4);
  if (b2 > 0) {
    ctx.save(); ctx.globalAlpha *= b2; const hx = [1050, 1350], hy = 570;
    hole(hx[0], hy, 'RED', R); hole(hx[1], hy, 'BLUE', B);
    text('SOCK = PIGEON  ·  COLOR = HOLE', 1200, 270, { size: 36, color: '#ccc', weight: '700', alpha: show(t, d.pig + .3, .4) });
    const P0 = [[980, 330], [1200, 330], [1420, 330]], tg = [[hx[0] - 36, hy - 5], [hx[1], hy - 5], [hx[0] + 36, hy - 5]], tt = [d.two_p + .2, d.two_p + 1.0, d.two_p + 1.8];
    if (t >= d.holes) { P0.forEach((p, i) => { const k = pop(t, d.holes + i * .2, .4), hp = prog(t, tt[i], tt[i] + .6), pos = hopPos(hp, p, tg[i]); pigeon(pos[0], pos[1], 1.6 * k * (1 - .25 * hp), { flip: false }); }); text('3 PIGEONS > 2 HOLES', 1200, 440, { size: 42, color: Y, weight: '900', alpha: show(t, d.holes, .3) * (1 - show(t, tt[0], .3)) }); }
    if (t >= tt[2] + .6) withPop(t, tt[2] + .6, hx[0], 400, () => text('2 IN ONE HOLE!', 0, 0, { size: 52, color: G, stroke: '#000', strokeW: 12, weight: '900', glow: G, glowBlur: 16 }), .45);
    ctx.restore();
  }
  if (b3 > 0) {
    ctx.save(); ctx.globalAlpha *= b3; const hx = [960, 1190, 1420], hy = 590; hole(hx[0], hy, 'RED', R); hole(hx[1], hy, 'BLUE', B); hole(hx[2], hy, 'GREEN', G);
    const P0 = [[920, 350], [1110, 350], [1300, 350], [1490, 350]], tg = [[hx[0] - 36, hy - 5], [hx[1], hy - 5], [hx[2], hy - 5], [hx[0] + 36, hy - 5]];
    P0.forEach((p, i) => { const k = pop(t, d.three_c + i * .15, .4), t0 = d.three_c + .9 + i * .45, hp = prog(t, t0, t0 + .55), pos = hopPos(hp, p, tg[i]); pigeon(pos[0], pos[1], 1.45 * k * (1 - .2 * hp)); });
    text('4 SOCKS > 3 COLORS', 1190, 235, { size: 40, color: Y, weight: '900', alpha: show(t, d.three_c + .5, .3) });
    if (t >= d.rule) withPop(t, d.rule, 1190, 800, () => text('COLORS + 1', 0, 0, { size: 90, color: G, stroke: '#000', strokeW: 16, weight: '900', glow: G, glowBlur: 24 }), .5);
    ctx.restore();
  }
}
MOOD[2] = [[0, 'idle'], [E.p3.q, 'think'], [E.p3.three, 'cheer'], [E.p3.pig, 'think'], [E.p3.wash, 'cry']];
