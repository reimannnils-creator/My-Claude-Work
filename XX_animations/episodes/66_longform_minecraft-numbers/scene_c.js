// Part C: chapters 8-10, intro, outro, thumbnail, frame dispatcher.
const mixHex = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), clamp(k))).toString(16).padStart(2, '0')).join('');
const nightK = m => { m = ((m % 20) + 20) % 20; return m < 10 ? 0 : m < 11.5 ? (m - 10) / 1.5 : m < 18.5 ? 1 : 1 - (m - 18.5) / 1.5; };
function clk(t) {
  const d = E.c8, P = [[0, 2], [d.ring, 2], [d.sweep1, 22], [d.nap - .3, 22], [d.nap + .4, 32.5], [d.skip, 32.5], [d.skip + 1.5, 40.5], [9999, 41]];
  for (let i = 1; i < P.length; i++) if (t < P[i][0]) return lerp(P[i - 1][1], P[i][1], (t - P[i - 1][0]) / (P[i][0] - P[i - 1][0] || 1)); return 41;
}
const STARS = Array.from({ length: 70 }, (_, i) => { const r = rng(300 + i); return [r() * W, r() * 600, r() * 6]; });
function phantom(x, y, s, t) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); const fl = Math.sin(t * 9) * .5; ctx.fillStyle = '#26324f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
  for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sg * 20, 0); ctx.lineTo(sg * 150, -50 + fl * 70); ctx.lineTo(sg * 170, 10 + fl * 40); ctx.lineTo(sg * 20, 30); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(0, 10, 34, 24, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#7cff6b'; ctx.fillRect(-18, 2, 10, 8); ctx.fillRect(8, 2, 10, 8); ctx.restore(); }
function bed(x, y) { ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('planks', 60), x - 140, y - 20, 60, 36); ctx.drawImage(tex('planks', 60), x + 120, y - 20, 60, 36); ctx.drawImage(tex('redwool', 90), x - 70, y - 44, 250, 50); ctx.drawImage(tex('whitewool', 80), x - 150, y - 50, 90, 56); ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 150, y - 6, 330, 24); }
function ch8(t) {
  const d = E.c8, m = clk(t), nk = nightK(m);
  ctx.save(); ctx.fillStyle = `rgba(5,8,28,${.62 * nk})`; ctx.fillRect(0, 0, W, H); for (const [sx, sy, p] of STARS) { ctx.fillStyle = `rgba(255,255,255,${nk * (.4 + .5 * Math.sin(t * 2 + p))})`; ctx.fillRect(sx, sy, 5, 5); } ctx.restore();
  lfPanel(70, 120, 960, 780); const cx = 590, cy = 520, R = 285, r = 190, A = mm => -Math.PI / 2 + mm / 20 * Math.PI * 2, a = show(t, d.ring, .6);
  ctx.save(); ctx.globalAlpha *= a;
  [[0, 10, '#ffd24a'], [10, 11.5, '#ff7a3a'], [11.5, 18.5, '#2a3f9a'], [18.5, 20, '#ff9ab5']].forEach(([s, e, col]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, R, A(s), A(e)); ctx.arc(cx, cy, r, A(e), A(s), true); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.stroke(); });
  const lab = (mm, txt, col, show0) => { if (t < show0) return; const an = A(mm), k = pop(t, show0, .4); ctx.save(); ctx.translate(cx + Math.cos(an) * (R + 85), cy + Math.sin(an) * (R + 55)); ctx.scale(k, k); mcText(txt, 0, 0, { k: 4.2, color: col, outline: true }); ctx.restore(); };
  lab(5, '10 MIN DAY', '#ffd24a', d.day); lab(15, '7 MIN NIGHT', '#8ea8ff', d.night); lab(10.75, '1.5', '#ff9a5a', d.dusk); lab(19.25, '1.5', '#ff9ab5', d.dusk + .8);
  if (t >= d.twenty) { const k = pop(t, d.twenty, .4); ctx.save(); ctx.translate(cx, cy - 20); ctx.scale(k, k); mcText('20 MIN', 0, 0, { k: 10, color: '#ffffff', outline: true }); ctx.restore(); }
  if (t >= d.ticks) { const k = pop(t, d.ticks, .4); ctx.save(); ctx.translate(cx, cy + 70); ctx.scale(k, k); mcText('24,000 TICKS', 0, 0, { k: 5, color: '#ffff55', outline: true }); ctx.restore(); }
  const an = A(m % 20), dayK = 1 - nk, mx = cx + Math.cos(an) * (R + r) / 2, my = cy + Math.sin(an) * (R + r) / 2; ctx.fillStyle = dayK > .5 ? '#fff6a0' : '#e8ecff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(mx, my, 30, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
  bed(1620, GY + 10);
  const sleeping = t >= d.sleep && t < d.skip + 1.4;
  if (sleeping) { ctx.save(); ctx.translate(1590, GY - 40); ctx.rotate(-Math.PI / 2); const J0 = stickJoints({ x: 0, y: 0, s: 1.5, dir: 1, pose: { lean: 0, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] } }); ctx.translate(-J0.hip[0], -J0.hip[1]); whiteStick({ x: 0, y: 0, s: 1.5, dir: 1, pose: { lean: 0, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }, face: { eyes: 'flat', mouth: 'smile', look: 0 }, faceColor: '#111' }); ctx.restore();
    for (let k = 0; k < 3; k++) { const ph = ((t - d.sleep) * .7 + k * .33) % 1; ctx.save(); ctx.globalAlpha = 1 - ph; mcText('Z', 1480 + k * 30, GY - 360 - ph * 120, { k: 5 + k * 2, color: '#ffffff', outline: true }); ctx.restore(); } }
  else stick(t, { x: t >= d.skip + 1.4 ? 1380 : SX, pose: t >= d.never ? { lean: 0, armF: [165, 20], armB: [-165, -20], legF: [8, 6], legB: [-8, 6] } : undefined, face: t >= d.nap && t < d.sleep ? { eyes: 'flat', mouth: 'smile', look: 0 } : undefined });
  if (t >= d.phantom && t < d.tip.t1 + .3) { const k = win(t, d.phantom, d.tip.t1 + .2, .5, .5); ctx.save(); ctx.globalAlpha *= k; phantom(1280 + Math.sin(t * 1.3) * 160, 330 + Math.sin(t * 2.1) * 40, 1.1, t); phantom(1650 + Math.sin(t * 1.1 + 2) * 120, 250 + Math.sin(t * 1.7) * 50, .9, t + 1); ctx.restore();
    ctx.save(); ctx.globalAlpha *= k; mcText('3 DAYS WITHOUT SLEEP', 1680, 560, { k: 4.2, color: '#ff7a7a', outline: true }); mcText('= PHANTOMS AT NIGHT', 1680, 625, { k: 4.2, color: '#ffffff', outline: true }); ctx.restore(); }
  say(t, 'c8c', ['Seven minutes of darkness?', 'That is my nap time.'], SX, GY - 440); say(t, 'c8f', ['I will go to bed early.', 'Promise.'], 1380, GY - 440);
}
// ---------------------------------------------------------------------------------------------------------------------- chapter 9: experience
function ch9(t) {
  const d = E.c9; lfBoard(t, { x: 70, y: 140, w: 960, title: 'TOTAL XP NEEDED', max: 5345, rowH: 120, rows: [['LEVEL 16', 352], ['LEVEL 30', 1395], ['LEVEL 50', 5345]].map(([l, v], i) => ({ label: l, icon: 'xpb', value: v, t0: d.rows[i].t0, t1: d.rows[i].t1, text: fmt(v), color: i === 2 ? '#ff5555' : '#80ff20', barDur: 1.0 })) });
  const F = [[d.rows[1].t0, 30], [d.rows[0].t0, 16], [d.rows[2].t0, 50]]; let fi = -1; for (let i = 0; i < 3; i++) if (t >= F[i][0]) fi = i;
  const prev = fi > 0 ? F[fi - 1][1] : 0, tgt = fi >= 0 ? F[fi][1] : 0, p = fi >= 0 ? ease.out(prog(t, F[fi][0], F[fi][0] + 1.4)) : 0, lvl = Math.round(lerp(prev, tgt, p)), frac = (lvl === tgt ? 1 : (p * 4) % 1);
  if (fi >= 0 && t < d.zombies.t0 - .3) { const bx = 1120, by = 230, bw = 700; ctx.fillStyle = '#000'; ctx.fillRect(bx - 4, by - 4, bw + 8, 36); ctx.fillStyle = '#2a3a14'; ctx.fillRect(bx, by, bw, 28); ctx.fillStyle = '#80ff20'; ctx.fillRect(bx, by, bw * frac, 28); mcText(String(lvl), bx + bw / 2, by - 40, { k: 9, color: '#80ff20', outline: true });
    for (let k = 0; k < 14; k++) { const e = prog(t, F[fi][0] + k * .06, F[fi][0] + k * .06 + .7); if (e > 0 && e < 1) { ctx.fillStyle = '#9dff3a'; ctx.beginPath(); ctx.arc(lerp(1500, SX + 30, e) + Math.sin(k) * 40, lerp(160, GY - 300, e) - Math.sin(e * Math.PI) * 90, 9, 0, 7); ctx.fill(); } } }
  if (t >= d.x4 && t < d.zombies.t0 - .1) { const k = pop(t, d.x4, .4); ctx.save(); ctx.translate(1650, 420); ctx.scale(k, k); mcText('x 3.8', 0, 0, { k: 13, color: '#ffff55', outline: true }); ctx.restore(); }
  if (t >= d.twenty && t < d.zombies.t0 - .1) { const k = pop(t, d.twenty, .4); ctx.save(); ctx.translate(1650, 540); ctx.scale(k, k); mcText('ONLY +20 LEVELS', 0, 0, { k: 5, color: '#ffffff', outline: true }); ctx.restore(); }
  if (t >= d.every && t < d.zombies.t0 - .1) { const k = pop(t, d.every, .4); ctx.save(); ctx.translate(1650, 620); ctx.scale(k, k); mcText('EVERY LEVEL COSTS MORE', 0, 0, { k: 3.8, color: '#ff9a9a', outline: true }); ctx.restore(); }
  if (t >= d.zombies.t0 - .1) {
    const a = win(t, d.zombies.t0, d.zombies.t1 + 4.5, .3, .4), q = clamp((t - d.zombies.t0) / (d.zombies.t1 - d.zombies.t0 - .3)); ctx.save(); ctx.globalAlpha *= a; mcText('1 ZOMBIE = 5 XP', 1630, 190, { k: 5, color: '#ffff55', outline: true });
    const n = Math.min(28, Math.floor(q * 28)); for (let i = 0; i < n; i++) { const c = i % 7, r = Math.floor(i / 7), k = pop(t, d.zombies.t0 + i / 28 * (d.zombies.t1 - d.zombies.t0 - .3), .25); ctx.save(); ctx.translate(1425 + c * 72, 290 + r * 72); ctx.scale(k, k); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.zombie, 8, 8, 8, 8, -31, -31, 62, 62); ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeRect(-31, -31, 62, 62); ctx.restore(); }
    mcText('ZOMBIES: ' + Math.round(279 * q), 1640, 660, { k: 6, outline: true }); if (q >= 1) mcText('279 x 5 = 1,395 XP', 1640, 735, { k: 4.6, color: '#80ff20', outline: true }); mcText('(1 icon = 10 zombies)', 1640, 790, { k: 2.8, color: '#dddddd' }); ctx.restore(); }
  stick(t, { face: t >= d.wish && t < d.wish + 3 ? { eyes: 'happy', mouth: 'smile', look: 3 } : undefined });
  say(t, 'c9d', ['I just want', 'a diamond hat.']);
}
// ---------------------------------------------------------------------------------------------------------------------- chapter 10: space
function slotGrid(x, y, cols, rows, size, n, icon, label) { ctx.imageSmoothingEnabled = false; for (let i = 0; i < cols * rows; i++) { const c = i % cols, r = Math.floor(i / cols), sx = x + c * size, sy = y + r * size; ctx.fillStyle = '#8b8b8b'; ctx.fillRect(sx, sy, size - 2, size - 2); ctx.fillStyle = '#373737'; ctx.fillRect(sx, sy, size - 2, 4); ctx.fillRect(sx, sy, 4, size - 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(sx + size - 6, sy, 4, size - 2); ctx.fillRect(sx, sy + size - 6, size - 2, 4);
    if (i < n) { ctx.drawImage(tex(icon, size - 16), sx + 6, sy + 6, size - 18, size - 18); mcText(label, sx + size - 10, sy + size - 14, { k: 2.4, align: 'right', outline: true }); } } }
function ch10(t) {
  const d = E.c10; lfPanel(70, 120, 960, 780); const ga = show(t, d.grid, .4);
  if (ga > 0) { ctx.save(); ctx.globalAlpha *= ga; mcText('INVENTORY: 36 SLOTS', 550, 165, { k: 4.6, outline: true }); const n = Math.floor(36 * clamp((t - d.fill0) / (d.fill1 - d.fill0 - 1.2))); slotGrid(130, 200, 9, 4, 86, t >= d.fill0 ? n : 0, 'cobble', '64'); ctx.restore(); }
  if (t >= d.f2304) { const k = pop(t, d.f2304, .4); ctx.save(); ctx.translate(550, 590); ctx.scale(k, k); mcText('36 x 64 = 2,304', 0, 0, { k: 8, color: '#ffff55', outline: true }); ctx.restore(); }
  if (t >= d.sixteen) { const a = win(t, d.sixteen, d.rude, .3, .3); ctx.save(); ctx.globalAlpha *= a; mcText('STACK OF 16', 550, 665, { k: 4.2, color: '#ffffff', outline: true }); ['pearl', 'egg', 'snowball'].forEach((n, i) => { const k = pop(t, d.sixteen + .2 + i * .25, .3); ctx.save(); ctx.translate(310 + i * 120, 760); ctx.scale(k, k); slotGrid(-43, -43, 1, 1, 86, 1, n, '16'); ctx.restore(); });
    if (t >= d.single) { ['wsword', 'dpick', 'nsword'].forEach((n, i) => { const k = pop(t, d.single + .2 + i * .2, .3); ctx.save(); ctx.translate(690 + i * 110, 760); ctx.scale(k, k); slotGrid(-43, -43, 1, 1, 86, 1, n, '1'); ctx.restore(); }); mcText('DO NOT STACK', 800, 838, { k: 3.2, color: '#ff9a9a', outline: true }); } ctx.restore(); }
  if (t >= d.chest && t < d.tip.t0 - .2) { const a = win(t, d.chest, d.tip.t0 - .2, .4, .4); ctx.save(); ctx.globalAlpha *= a; lfPanel(1090, 130, 620, 560, { fill: 'rgba(60,40,20,.7)' }); mcText('DOUBLE CHEST: 54 SLOTS', 1400, 175, { k: 3.8, outline: true }); const n = Math.floor(54 * clamp((t - d.chest) / 1.8)); slotGrid(1130, 215, 9, 6, 60, n, 'cobble', '64'); if (t >= d.f3456) { const k = pop(t, d.f3456, .4); ctx.save(); ctx.translate(1400, 640); ctx.scale(k, k); mcText('54 x 64 = 3,456', 0, 0, { k: 6.5, color: '#ffff55', outline: true }); ctx.restore(); } ctx.restore(); }
  const tip = d.tip, a2 = win(t, tip.t0 - .05, tip.t1 + .3, .4, .5);
  if (a2 > 0) { ctx.save(); ctx.globalAlpha *= a2; lfPanel(1090, 130, 640, 520, { fill: 'rgba(40,20,60,.82)', stroke: '#c58bff' }); mcText('THE ULTIMATE CHEAT', 1410, 185, { k: 4.6, color: '#ffff55', outline: true });
    const k = pop(t, tip.t0, .4); ctx.save(); ctx.translate(1410, 330); ctx.scale(k, k); ctx.fillStyle = '#8f5bd8'; ctx.strokeStyle = '#000'; ctx.lineWidth = 8; ctx.fillRect(-100, -60, 200, 130); ctx.strokeRect(-100, -60, 200, 130); ctx.fillStyle = '#a97be8'; ctx.fillRect(-110, -90, 220, 44); ctx.strokeRect(-110, -90, 220, 44); ctx.restore();
    mcText('SHULKER BOX = 27 SLOTS', 1410, 450, { k: 3.8, outline: true }); if (t >= tip.mid[2][0]) { mcText('36 x 27 = 972 STACKS', 1410, 530, { k: 4.2, color: '#ffffff', outline: true }); mcText('= 62,208 BLOCKS', 1410, 600, { k: 5.2, color: '#55ff55', outline: true }); } ctx.restore(); }
  stick(t, { x: 1790, s: 1.7 }); say(t, 'c10d', ['A whole slot for', 'one sword? Rude.'], 1790, GY - 400);
}
// ---------------------------------------------------------------------------------------------------------------------- intro / outro / thumbnail
const FLY = ['32', '0.32', '100', '94 s', '23', '-59', '20 min', '1,395', '2,304', '8'];
function intro(t) {
  const d = E.intro; mcText('10 MINECRAFT', W / 2, 250, { k: 14, color: '#ffffff', outline: true }); mcText('NUMBERS', W / 2, 400, { k: 17, color: '#ffff55', outline: true });
  const m = show(t, 1.0, .5); ctx.save(); ctx.globalAlpha *= m; mcText('YOU NEED TO KNOW', W / 2, 520, { k: 7, color: '#ffffff', outline: true }); ctx.restore();
  FLY.forEach((s, i) => { const t0 = .4 + i * .55, k = prog(t, t0, t0 + .6); if (k <= 0) return; const an = i * 1.9 + .6, rr = 560 + (i % 3) * 120, x = W / 2 + Math.cos(an) * rr * ease.out(k) * 1.15, y = 520 + Math.sin(an) * 250 * ease.out(k) + Math.sin(t * 1.5 + i) * 10; ctx.save(); ctx.globalAlpha *= clamp(k * 2) * .9; mcText(s, x, y, { k: 6.5, color: i % 2 ? '#8ec5ff' : '#ffd84a', outline: true }); ctx.restore(); });
  const arm = swingArm(t, 0, .8); stick(t, { x: 960, arm: t < d.in3 ? undefined : 80, item: it => holdTool(it, 'dpick', arm), face: t >= d.in3 ? { eyes: 'flat', mouth: 'frown', look: 0 } : { eyes: 'dot', mouth: 'big', look: 3 } });
  say(t, 'in3', ['Why is it always me?'], 960, GY - 440); say(t, 'in4', ["Let's go!"], 960, GY - 440);
}
function outro(t) {
  const d = E.outro, T = [['gpick', '32'], ['wsword', '0.32'], ['lavab', '100'], ['obsidian', '94 s'], ['heart_f', '23'], ['beef', '12.8'], ['diamond', '-59'], ['clock', '20 min'], ['xpb', '1,395'], ['cobble', '2,304']];
  T.forEach(([n, v], i) => { const t0 = d.o1 + .2 + i * .6, k = pop(t, t0, .35), c = i % 5, r = Math.floor(i / 5), x = 110 + c * 340, y = 130 + r * 210; if (t < t0) return; ctx.save(); ctx.translate(x + 150, y + 90); ctx.scale(k, k); lfPanel(-150, -90, 300, 180); if (n === 'clock') { ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(-60, 0, 34, 0, 7); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.stroke(); } else ico(n, -60, 0, 80); mcText(v, 40, 12, { k: v.length > 5 ? 4.6 : 6.5, color: '#ffff55', outline: true }); ctx.restore(); });
  const o2 = t >= d.o2 && t < d.o3, k3 = t >= d.o3;
  stick(t, { x: 300, s: 1.7, face: o2 ? { eyes: 'x', mouth: 'o', look: 0 } : { eyes: 'dot', mouth: 'smile', look: 3 }, pose: t >= d.o4 ? { lean: 0, armF: [160, 20], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] } : undefined });
  if (t >= d.o4) ico('waterb', 340, GY - 520, 150, { k: 1 + .05 * Math.sin(t * 6) });
  say(t, 'o2', ['Mostly?!'], 300, GY - 400); say(t, 'o4', ['And bring a', 'water bucket!'], 300, GY - 400);
  if (k3 && t < d.end) { commentPrompt(t, d.o3 + .2, 660, { x: 1160, title: 'WHICH NUMBER SURPRISED YOU?', chips: [{ label: '0.32', color: '#d63a2f', size: 56 }, { label: '23', color: '#2a7fd4', size: 56 }, { label: '1,395', color: '#2faa3c', size: 56 }], chipW: 260 }); subscribeCTA(t, d.o3 + 2.6, 1160, 880, { click: 1.2 }); }
}
function thumb() {                                                                      // thumbnail (render with --stills -1)
  lfSkyGround(0, GY); mcText('10', 400, 340, { k: 40, color: '#ffff55', outline: true }); mcText('MINECRAFT', 1010, 175, { k: 10, color: '#ffffff', outline: true }); mcText('NUMBERS', 1010, 320, { k: 13, color: '#ffffff', outline: true });
  mcText('YOU NEVER KNEW', 1010, 450, { k: 7.5, color: '#ff5555', outline: true }); ico('dpick', 780, 700, 200, { rot: .15 }); ico('lavab', 1010, 720, 170); ico('xpb', 1220, 720, 150);
  [['32', 120, 640, '#ffd84a'], ['0.32', 330, 750, '#ff7a7a'], ['-59', 500, 640, '#55ff55'], ['23', 150, 780, '#8ec5ff']].forEach(([s, x, y, c]) => mcText(s, x, y, { k: 8, color: c, outline: true }));
  stick(0, { x: 1660, s: 2.5, face: { eyes: 'wide', mouth: 'o', look: 0 }, pose: { lean: -3, armF: [128, 12], armB: [-128, -12], legF: [8, 6], legB: [-8, 6] } });
}
// ---------------------------------------------------------------------------------------------------------------------- frame
const TITLES = ['PICKAXE DURABILITY', 'SWORDS VS ZOMBIE', 'FURNACE FUEL', 'OBSIDIAN TIME', 'FALL DAMAGE', 'FOOD', 'DIAMOND LEVEL', 'DAY AND NIGHT', 'EXPERIENCE', 'INVENTORY SPACE'];
const CHFN = [ch1, ch2, ch3, ch4, ch5, ch6, ch7, ch8, ch9, ch10];
function draw(t) {
  if (t < 0) { thumb(); return; }
  const ci = (() => { for (let i = 9; i >= 0; i--) if (t >= CH[i].t0) return i; return -1; })(), outroT = t >= E.outro.o1;
  lfSkyGround(t, GY, ci === 7 && !outroT ? { top: mixHex('#4f9cff', '#070b1e', nightK(clk(t))), bottom: mixHex('#cdeaff', '#1a2447', nightK(clk(t))) } : {});
  if (t >= E.outro.end) { stick(t, { x: 960, s: 1.9, pose: { lean: 0, armF: [160, 20], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] }, face: { eyes: 'happy', mouth: 'big', look: 0 } }); }
  else if (outroT) outro(t); else if (ci < 0) intro(t); else CHFN[ci](t);
  if (!outroT && ci >= 0) { const c = CH[ci]; lfCard(t, c.t0, c.card1, ci + 1, TITLES[ci], { style: 'mc', k: 9 }); }
  lfHUD(t, { index: outroT || ci < 0 ? -1 : ci, count: 10, chapters: CH, style: 'mc' });
  lfCaptions(caps, t);
  if (t >= E.outro.end) lfEndScreen(t, E.outro.end, { l1: '10 MORE NUMBERS', l2: 'STICK STORIES', l3: 'SUBSCRIBE' });
}
