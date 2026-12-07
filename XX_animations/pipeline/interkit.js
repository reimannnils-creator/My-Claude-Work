// "YOU DECIDE" kit (Inhaber 07.12.2026: "mache interaktives: für Kommentare, Likes, Abos passiert etwas im nächsten Video").
// Cards and banners for interactive shorts; every function is a pure function of t. Three mechanics, always the same look so viewers learn them:
//   LIKE    = the likes decide how a cliffhanger ends (goal reached / not reached = two pre-made endings, the true one is published)
//   COMMENT = vote A or B in the comments, the winner is published next, the loser comes after
//   SUB     = a milestone unlocks a special episode
// Minecraft shorts: ixTag, ixVote, ixLike, ixSub, ixPayoff (needs mckit.js: mcText, mcWidth, tex).  Math shorts: ixcAsk, ixcBack (needs cleankit.js).
// Load after engine.js and mckit.js (or mathkit.js + cleankit.js).  Protocol: INTERAKTIV.md.
const IX = { gold: '#FFD60A', white: '#ffffff', gray: '#9a9a9a', green: '#5CE08A', red: '#ff5a4a', blue: '#3EA6FF', panel: 'rgba(18,16,26,.95)', edge: '#3a1a82' };
const ixShow = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
const ixPop = (t, t0, d = .3) => ease.outBack(prog(t, t0, t0 + d));

// ------------------------------------------------------------------ pixel / vector icons (centre x, y; size s)
const IX_HEART = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'];
function ixHeart(x, y, s, fill = 1, k = 1) {                       // Minecraft heart; fill = 0..1 from the left
  const u = s / 7, x0 = x - s / 2, y0 = y - u * 3;
  ctx.save(); ctx.globalAlpha *= k;
  for (let j = 0; j < 6; j++) for (let i = 0; i < 7; i++) if (IX_HEART[j][i] === '1') { ctx.fillStyle = '#000'; ctx.fillRect(x0 + i * u - u * .32, y0 + j * u - u * .32, u * 1.64, u * 1.64); }
  for (let j = 0; j < 6; j++) for (let i = 0; i < 7; i++) if (IX_HEART[j][i] === '1') {
    const on = (i + .5) / 7 <= fill + 1e-6 || fill >= 1;
    ctx.fillStyle = on ? (i === 1 && j === 1 ? '#ffb0b0' : '#e8262b') : '#3a2a30'; ctx.fillRect(x0 + i * u, y0 + j * u, u + .5, u + .5);
  }
  ctx.restore();
}
function ixThumb(x, y, s, col = '#fff', tilt = 0) {                 // thumbs up (LIKE)
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(s / 100, s / 100); ctx.translate(-50, -50);
  ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.rect(4, 44, 24, 50); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(34, 46); ctx.lineTo(52, 10); ctx.quadraticCurveTo(66, 2, 70, 18); ctx.lineTo(62, 38); ctx.lineTo(90, 38); ctx.quadraticCurveTo(99, 40, 97, 51); ctx.lineTo(90, 84); ctx.quadraticCurveTo(88, 93, 79, 93); ctx.lineTo(34, 93); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function ixBubble(x, y, s, col = '#fff') {                          // speech bubble (COMMENT)
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.translate(-50, -50);
  ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  roundRect(4, 10, 92, 62, 18); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(26, 70); ctx.lineTo(22, 94); ctx.lineTo(50, 72); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(24, 70); ctx.lineTo(48, 70); ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.stroke();
  ctx.fillStyle = '#000'; for (const dx of [28, 50, 72]) { ctx.beginPath(); ctx.arc(dx, 41, 6.5, 0, 7); ctx.fill(); }
  ctx.restore();
}
function ixBell(x, y, s, swing = 0, col = '#FFD60A') {              // bell (SUBSCRIBE), swing in radians
  ctx.save(); ctx.translate(x, y - s * .42); ctx.rotate(swing); ctx.translate(0, s * .42); ctx.scale(s / 100, s / 100); ctx.translate(-50, -50);
  ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(50, 8); ctx.bezierCurveTo(24, 8, 20, 34, 20, 52); ctx.lineTo(20, 66); ctx.lineTo(8, 78); ctx.lineTo(92, 78); ctx.lineTo(80, 66); ctx.lineTo(80, 52); ctx.bezierCurveTo(80, 34, 76, 8, 50, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(50, 87, 9, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(32, 26, 7, 28);
  ctx.restore();
}
function ixLock(x, y, s, open = 0, col = '#c9c9c9') {               // padlock; open = 0..1 (shackle lifts)
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.translate(-50, -50);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  const lift = open * 16, sw = open * -.5;
  ctx.save(); ctx.translate(72, 42 - lift); ctx.rotate(sw); ctx.translate(-72, -42);
  ctx.lineWidth = 15; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.moveTo(30, 44); ctx.lineTo(30, 28); ctx.arc(50, 28, 20, Math.PI, 0); ctx.lineTo(70, 44); ctx.stroke();
  ctx.lineWidth = 7; ctx.strokeStyle = '#e6e6e6'; ctx.beginPath(); ctx.moveTo(30, 44); ctx.lineTo(30, 28); ctx.arc(50, 28, 20, Math.PI, 0); ctx.lineTo(70, 44); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 7; roundRect(14, 44, 72, 50, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(50, 66, 8, 0, 7); ctx.fill(); ctx.fillRect(47, 66, 6, 16);
  ctx.restore();
}
function ixCheck(x, y, s, col = IX.green) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-34, 2); ctx.lineTo(-10, 28); ctx.lineTo(36, -26); ctx.strokeStyle = '#000'; ctx.lineWidth = 30; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 17; ctx.stroke();
  ctx.restore();
}
function ixCross(x, y, s, col = IX.red) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-28, -28); ctx.lineTo(28, 28); ctx.moveTo(28, -28); ctx.lineTo(-28, 28); ctx.strokeStyle = '#000'; ctx.lineWidth = 30; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 17; ctx.stroke();
  ctx.restore();
}
// ------------------------------------------------------------------ building blocks
function ixPanel(x, y, w, h, k = 1) {
  ctx.save(); ctx.globalAlpha *= k;
  ctx.fillStyle = IX.panel; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = IX.edge; ctx.lineWidth = 10; ctx.strokeRect(x + 5, y + 5, w - 10, h - 10); ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.strokeRect(x, y, w, h);
  ctx.restore();
}
function ixButton(cx, cy, w, h, label, base, k = 1, glow = 0) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  if (glow > 0) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 40 * glow; }
  ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12); ctx.shadowBlur = 0;
  ctx.fillStyle = base; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(-w / 2, -h / 2, w, 8); ctx.fillRect(-w / 2, -h / 2, 8, h);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-w / 2, h / 2 - 10, w, 10); ctx.fillRect(w / 2 - 8, -h / 2, 8, h);
  const kk = Math.min(8, (w - 40) / Math.max(1, mcWidth(label, 1)));
  mcText(label, 0, 2, { k: kk, color: '#ffffff', outline: true });
  ctx.restore();
}
// item pictogram by texture name (tex list of the episode) or by a draw function(cx, cy, size)
function ixItem(what, cx, cy, size) {
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
  if (typeof what === 'function') what(cx, cy, size); else ctx.drawImage(tex(what, size), cx - size / 2, cy - size / 2, size, size);
  ctx.restore();
}
// series tag at the very top: YOU DECIDE + the three symbols (stays for the whole episode)
function ixTag(t, label = 'YOU DECIDE', y = 62) {
  const a = ixShow(t, .05, .4), w = mcWidth(label, 5.5), total = w + 3 * 62 + 20, x0 = 540 - total / 2;
  ctx.save(); ctx.globalAlpha *= a;
  mcText(label, x0 + w / 2, y, { k: 5.5, color: IX.gold, outline: true });
  const bx = x0 + w + 40;
  ixHeart(bx, y, 40); ixBubble(bx + 62, y, 44); ixBell(bx + 124, y, 40, Math.sin(t * 3) * .12);
  ctx.restore();
}

// ------------------------------------------------------------------ COMMENT = vote A or B
// o = { a:{label, item}, b:{label, item}, hA, hB (time the voice says option A / B), y, foot }
function ixVote(t, t0, o) {
  if (t < t0) return;
  const y0 = o.y ?? 250, h = 570, k = ixPop(t, t0, .35), slide = (1 - ease.out(prog(t, t0, t0 + .35))) * 700;
  ctx.save(); ctx.translate(0, slide);
  ixPanel(60, y0, 960, h);
  const title = o.title || 'COMMENT TO VOTE', tw = mcWidth(title, 7.5);
  ixBubble(540 - tw / 2 - 60, y0 + 70, 80); mcText(title, 540 + 40, y0 + 74, { k: 7.5, color: '#ffffff', outline: true });
  const cols = [[300, o.a, o.hA], [780, o.b, o.hB]];
  cols.forEach(([cx, opt, h0], i) => {
    const hot = h0 != null && t >= h0 ? 1 - prog(t, h0 + .1, h0 + .9) : 0, bob = Math.sin(t * 4 + i * 2) * 6;
    ixItem(opt.item, cx, y0 + 210 + bob, 180 + 30 * hot);
    ixButton(cx, y0 + 370, 400, 100, opt.label, i ? '#3a6f9f' : '#9f5a2a', 1 + .12 * hot + (t >= t0 + .5 && h0 == null ? .03 * Math.sin(t * 6) : 0), hot);
  });
  mcText('VS', 540, y0 + 230, { k: 11, color: IX.gold, outline: true });
  const f = ixShow(t, o.footT ?? t0 + .6, .3);
  mcText(o.foot || 'MOST COMMENTS PLAYS NEXT', 540, y0 + 465, { k: 5.6, color: IX.gold, outline: true, alpha: f });
  mcText(o.foot2 || 'THE OTHER ONE COMES AFTER', 540, y0 + 520, { k: 4.2, color: IX.gray, outline: true, alpha: f });
  ctx.restore(); void k;
}
// ------------------------------------------------------------------ LIKE = life (goal decides the ending)
// o = { goal:30, win:'HE SURVIVES', lose:'SPLAT', fillT0, fillT1, y, title }
function ixLike(t, t0, o) {
  if (t < t0) return;
  const y0 = o.y ?? 250, h = 600, slide = (1 - ease.out(prog(t, t0, t0 + .35))) * 800;
  ctx.save(); ctx.translate(0, slide);
  ixPanel(60, y0, 960, h);
  const title = o.title || 'LIKE = LIFE', tw = mcWidth(title, 10);
  ixThumb(540 - tw / 2 - 80, y0 + 80, 112, '#fff', Math.sin(t * 5) * .08); mcText(title, 540 + 50, y0 + 86, { k: 10, color: IX.white, outline: true });
  const f0 = o.fillT0 ?? t0 + .6, f1 = o.fillT1 ?? f0 + 2.2, u = ease.inOut(prog(t, f0, f1)), n = 10;
  for (let i = 0; i < n; i++) {
    const fill = clamp(u * n - i), pop = fill > 0 && fill < 1 ? 1.18 : 1;
    ixHeart(138 + i * 86, y0 + 205, 66 * pop, fill);
  }
  mcText(`GOAL: ${o.goal} LIKES`, 540, y0 + 305, { k: 9, color: IX.gold, outline: true, alpha: ixShow(t, f0 + .3, .3) });
  const a = ixShow(t, o.winT ?? f1 - .4, .3), b = ixShow(t, o.loseT ?? f1 + .4, .3);
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(100, y0 + 360); ctx.lineTo(980, y0 + 360); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.globalAlpha = a; ixCheck(140, y0 + 430, 66); ctx.restore(); mcText(o.win || 'HE SURVIVES', 560, y0 + 430, { k: Math.min(7, 700 / mcWidth(o.win || 'HE SURVIVES', 1)), color: IX.green, outline: true, alpha: a });
  ctx.save(); ctx.globalAlpha = b; ixCross(140, y0 + 525, 66); ctx.restore(); mcText(o.lose || 'HE FALLS', 560, y0 + 525, { k: Math.min(7, 700 / mcWidth(o.lose || 'HE FALLS', 1)), color: IX.red, outline: true, alpha: b });
  ctx.restore();
}
// ------------------------------------------------------------------ SUB = milestone unlocks a special
// o = { goal:550, reward:'ELYTRA SPECIAL', item, y }
function ixSub(t, t0, o) {
  if (t < t0) return;
  const y0 = o.y ?? 320, h = 700, slide = (1 - ease.out(prog(t, t0, t0 + .35))) * 800;
  ctx.save(); ctx.translate(0, slide);
  ixPanel(60, y0, 960, h);
  ixBell(250, y0 + 120, 150, Math.sin((t - t0) * 7) * .25 * Math.exp(-(t - t0) * .5));
  mcText('SUB GOAL', 670, y0 + 100, { k: 10, color: IX.white, outline: true });
  mcText(String(o.goal), 670, y0 + 245, { k: 20, color: IX.gold, outline: true, alpha: ixShow(t, t0 + .3, .3) });
  const u = o.unlockT != null ? ease.out(prog(t, o.unlockT, o.unlockT + .5)) : 0;
  ixItem(o.item, 330, y0 + 470 - u * 8, 190);
  ixLock(540 + 60, y0 + 440, 150, u);
  mcText(o.reward, 540, y0 + 625, { k: Math.min(8, 860 / mcWidth(o.reward, 1)), color: IX.white, outline: true, alpha: ixShow(t, t0 + .7, .3) });
  ctx.restore();
}
// ------------------------------------------------------------------ opener banner: "last time you ..." (kind: 'vote' | 'like' | 'sub' | 'miss')
// o = { line1:'YOU VOTED', value:'TNT', sub:'MOST COMMENTS WON', y }
function ixPayoff(t, t0, t1, o) {
  if (t < t0 || t > t1 + .4) return;
  const y0 = o.y ?? 250, a = ixPop(t, t0, .35) * (1 - prog(t, t1, t1 + .35)), kind = o.kind || 'vote', bad = kind === 'miss';
  const col = bad ? IX.red : IX.gold, slide = (1 - ease.out(prog(t, t0, t0 + .35))) * -500;
  ctx.save(); ctx.globalAlpha *= clamp(a * 1.6); ctx.translate(0, slide + (1 - clamp(a)) * 0);
  ixPanel(60, y0, 960, 330);
  mcText(o.line1, 540, y0 + 74, { k: 8, color: IX.white, outline: true });
  const vk = Math.min(15, 700 / Math.max(1, mcWidth(o.value, 1)));
  mcText(o.value, 540 - 30, y0 + 190, { k: vk, color: col, outline: true });
  const vw = mcWidth(o.value, vk);
  if (bad) ixCross(540 - 30 + vw / 2 + 70, y0 + 186, 90); else ixCheck(540 - 30 + vw / 2 + 70, y0 + 186, 90);
  if (o.sub) mcText(o.sub, 540, y0 + 285, { k: 4.6, color: IX.gray, outline: true });
  if (kind === 'vote') ixBubble(120, y0 + 74, 60); else if (kind === 'like') ixThumb(120, y0 + 74, 64); else if (kind === 'sub') ixBell(120, y0 + 74, 64, Math.sin(t * 9) * .2); else ixHeart(120, y0 + 74, 56, .4);
  ctx.restore();
}

// ================================================================== MATH (clean look, cleankit.js)
// cliffhanger question card: o = { title:'COMMENT YOUR PICK', opts:[{l:'STAY', c}, {l:'SWITCH', c}], hs:[tA, tB], foot:'ANSWER IN THE NEXT VIDEO', y }
function ixcAsk(t, t0, o) {
  if (t < t0) return;
  const y0 = o.y ?? 760, a = ease.out(prog(t, t0, t0 + .4)), n = o.opts.length;
  ctx.save(); ctx.globalAlpha *= a;
  cText(o.title || 'COMMENT YOUR PICK', 540, y0, { size: 54, color: CL.gray, weight: '700' });
  const gap = 30, w = n === 2 ? 440 : (900 - gap * (n - 1)) / n, x0 = 540 - (w * n + gap * (n - 1)) / 2;
  o.opts.forEach((op, i) => {
    const hs = o.hs ? o.hs[i] : null, hot = hs != null && t >= hs ? 1 - prog(t, hs + .1, hs + .9) : 0, ap = ease.outBack(prog(t, t0 + .15 + i * .12, t0 + .5 + i * .12));
    const cx = x0 + i * (w + gap) + w / 2, cy = y0 + 150, sc = (1 + .08 * hot) * ap, col = op.c || CL.white;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    cRect(cx - w / 2, cy - 80, w, 160, 40, hot > 0 ? col + '33' : 'rgba(0,0,0,.6)', col, 6);
    cText(op.l, cx, cy + 4, { size: op.l.length > 7 ? 64 : 78, color: col });
    ctx.restore();
  });
  const f = ease.out(prog(t, o.footT ?? t0 + .9, (o.footT ?? t0 + .9) + .4));
  cText(o.foot || 'ANSWER IN THE NEXT VIDEO', 540, y0 + 340, { size: 48, color: CL.gold, weight: '800', alpha: f, glow: CL.gold, glowBlur: 14 });
  const dx = (t * 160) % 90; ctx.globalAlpha = f * .7;
  for (let i = 0; i < 3; i++) cDot(430 + i * 110 + dx * .0, y0 + 405 + Math.sin(t * 6 + i) * 6, 8, CL.gold, 1, false);
  ctx.restore();
}
// opener tag of the answer video: "YESTERDAY: <question>" with a check; o = { line1:'YESTERDAY', value:'STAY OR SWITCH?', y }
function ixcBack(t, t0, t1, o) {
  if (t < t0 || t > t1 + .4) return;
  const a = ease.out(prog(t, t0, t0 + .35)) * (1 - prog(t, t1, t1 + .35)), y0 = o.y ?? 190;
  ctx.save(); ctx.globalAlpha *= a;
  const w = Math.max(measure(o.line1 + '   ' + o.value, 48, 'bold', CFONT) + 140, 520);
  cRect(540 - w / 2, y0 - 50, w, 100, 50, 'rgba(0,0,0,.75)', CL.gold, 5);
  cText(o.line1, 540 - w / 2 + 40, y0 + 2, { size: 38, color: CL.gold, align: 'left', weight: '800' });
  cText(o.value, 540 + 70, y0 + 2, { size: 48, color: CL.white });
  ctx.restore();
}
