// Part B: chapters 4-7.
// ---------------------------------------------------------------------------------------------------------------------- chapter 4: obsidian
function ch4(t) {
  const d = E.c4, NAME = ['DIAMOND', 'NETHERITE', 'DIAMOND + EFF V'], PIC = ['dpick', 'npick', 'dpick'], V = [9.4, 8.35, 2.25];
  lfBoard(t, { x: 70, y: 140, w: 960, title: 'TIME PER OBSIDIAN BLOCK', max: 9.4, rowH: 120, labelK: 3.8, barX: .56, barW: .2, rows: d.rows.map((r, i) => ({ label: NAME[i], icon: PIC[i], value: V[i], t0: r.t0, t1: r.t1, text: V[i] + ' s', color: i === 2 ? '#55ff55' : '#ffaa00' })) });
  const BX = 1700, BS = 190; let ri = -1; for (let i = 0; i < 3; i++) if (t >= d.rows[i].t0) ri = i;
  let arm, item = null;
  if (ri >= 0 && t < d.portal) {
    const r = d.rows[ri], dur = V[ri] / 4, p = clamp((t - r.t0) / dur), done = p >= 1;
    if (!done) { arm = swingArm(t, r.t0, .35); item = it => holdTool(it, PIC[ri], arm, { glint: ri === 2 ? t : 0 }); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('obsidian', BS), BX - BS / 2, GY - BS, BS, BS); ctx.drawImage(tex('crack' + Math.min(9, Math.floor(p * 10)), BS), BX - BS / 2, GY - BS, BS, BS); }
    else if (t - r.t0 - dur < .7) for (let k = 0; k < 9; k++) { const ph = prog(t, r.t0 + dur, r.t0 + dur + .7), an = k * .7 + 1; ctx.save(); ctx.globalAlpha = 1 - ph; ico('obsidian', BX + Math.cos(an) * 150 * ph, GY - 95 + Math.sin(an) * 110 * ph + 260 * ph * ph, 40); ctx.restore(); }
    mcText('TIMER: ' + (V[ri] * p).toFixed(2) + ' s', BX, GY - 330, { k: 4.6, outline: true, color: done ? '#55ff55' : '#ffffff' }); mcText('(shown 4x faster)', BX, GY - 285, { k: 2.6, color: '#ffffff', alpha: .8 });
  }
  if (t >= d.portal) {                                                                  // a nether portal needs ten obsidian blocks
    const B = 84, left = 1560 - 2 * B, top = GY - 5 * B, cells = []; for (let c = 1; c <= 2; c++) { cells.push([c, 0]); cells.push([c, 4]); } for (let r = 1; r <= 3; r++) { cells.push([0, r]); cells.push([3, r]); }
    cells.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    const lit = t >= d.light, n = Math.min(10, Math.floor((t - d.portal) / .25) + 1);
    if (lit) { const k = ease.out(prog(t, d.light, d.light + .6)); ctx.fillStyle = '#5a1fc8'; ctx.fillRect(left + B, top + B, 2 * B, 3 * B); for (let s = 0; s < 8; s++) { ctx.fillStyle = `rgba(200,140,255,${.25 + .2 * Math.sin(t * 3 + s)})`; ctx.fillRect(left + B + ((t * 40 + s * 37) % (2 * B - 16)), top + B + s * 30 + 6, 16, 26); } ctx.globalAlpha = 1; }
    cells.slice(0, n).forEach(([c, r], i) => { const k = pop(t, d.portal + i * .25, .25); ctx.save(); ctx.translate(left + c * B + B / 2, top + r * B + B / 2); ctx.scale(k, k); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('obsidian', B), -B / 2, -B / 2, B + 1, B + 1); ctx.restore(); });
    if (t >= d.t94) { ctx.save(); ctx.globalAlpha *= show(t, d.t94); mcText('10 x 9.4 s = 94 s', 1480, 200, { k: 5.5, outline: true }); ctx.restore(); }
    if (t >= d.t22) { const k = pop(t, d.t22, .4); ctx.save(); ctx.translate(1480, 290); ctx.scale(k, k); mcText('10 x 2.25 s = 22.5 s', 0, 0, { k: 5.5, color: '#55ff55', outline: true }); ctx.restore(); }
  }
  tipBanner(t, d.tip, 'SLOWER BY x5', ['MINING UNDERWATER', 'MINING WHILE JUMPING / FLOATING', 'STAND ON GROUND / AQUA AFFINITY'], ['waterb']);
  const asleep = t >= d.wait && t < d.tip.t0;
  stick(t, { arm, item, face: asleep ? { eyes: 'flat', mouth: 'flat', look: 0 } : (t >= d.light ? { eyes: 'wide', mouth: 'o', look: 3 } : undefined) });
  if (asleep) for (let k = 0; k < 3; k++) { const ph = ((t - d.wait) * .8 + k * .33) % 1; ctx.save(); ctx.globalAlpha = 1 - ph; mcText('Z', SX + 80 + k * 26, GY - 440 - ph * 90, { k: 5 + k, color: '#ffffff', outline: true }); ctx.restore(); }
  say(t, 'c4d', ['Wake me up when', "I'm in the Nether."]);
}
// ---------------------------------------------------------------------------------------------------------------------- chapter 5: falling
function ch5(t) {
  const d = E.c5, BL = 28, TX = 1730, LEDGE = 1640;
  lfBoard(t, { x: 70, y: 140, w: 960, title: 'FALL DAMAGE (HP)', max: 20, rowH: 100, labelK: 4.5, rows: [['3 BLOCKS', 0, 'FREE'], ['4 BLOCKS', 1, '1'], ['10 BLOCKS', 7, '7'], ['22 BLOCKS', 19, '19'], ['23 BLOCKS', 20, '20 = DEAD']].map(([l, v, tx], i) => ({ label: l, icon: 'heart_f', value: v, t0: d.rows[i].t0, t1: d.rows[i].t1, text: tx, color: i === 4 ? '#ff3b30' : '#ff7a7a' })) });
  const towerA = win(t, d.tower, d.tip.t0 - .2, .5, .5);
  const gx = 1650, f22 = prog(t, d.fall22, d.fall22 + 1.2), land22 = t >= d.fall22 + 1.2, f23 = prog(t, d.fall23, d.fall23 + 1.25), jump = prog(t, d.jump, d.jump + 1.4), inWater = t >= d.jump + 1.4;
  // water pool
  if (t >= d.water) { const a = show(t, d.water, .5); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#2a64d8'; ctx.fillRect(gx - 140, GY, 280, 110); ctx.fillStyle = 'rgba(180,220,255,.5)'; for (let k = 0; k < 6; k++) ctx.fillRect(gx - 130 + k * 46 + Math.sin(t * 3 + k) * 6, GY + 14, 30, 8); ctx.restore(); }
  if (towerA > 0) {
    ctx.save(); ctx.globalAlpha *= towerA; ctx.imageSmoothingEnabled = false; for (let i = 0; i < 23; i++) ctx.drawImage(tex('cobble', 60), TX, GY - (i + 1) * BL, 60, BL + 1);
    ctx.drawImage(tex('stone', 60), LEDGE, GY - 22 * BL - 0, 100, 18);
    for (let i = 0; i <= 23; i++) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(TX - (i % 5 === 0 ? 40 : 18), GY - i * BL - 1, i % 5 === 0 ? 40 : 18, 3); }
    for (const [n, col, dy] of [[5, '#fff', 6], [10, '#fff', 6], [15, '#fff', 6], [20, '#fff', 6], [22, '#ffff55', 10], [23, '#ff5555', -8]]) mcText(String(n), TX + 100, GY - n * BL + dy, { k: 2.8, color: col, outline: true });
    ctx.restore();
  }
  // Stick: ground -> (teleports to ledge) -> falls 22 -> walks back; later jumps from very high into the water
  let sx = SX, sy = GY, mood = { eyes: 'dot', mouth: 'smile', look: 3 }, pose;
  if (t >= d.fall22 - .6 && t < d.fall22) { sx = gx; sy = GY - 22 * BL; }
  else if (t >= d.fall22 && !land22) { sx = gx; sy = lerp(GY - 22 * BL, GY, ease.in(f22)); pose = { lean: 0, armF: [150, 20], armB: [-150, -20], legF: [20, 20], legB: [-20, 20] }; mood = { eyes: 'wide', mouth: 'o', look: 0 }; }
  else if (land22 && t < d.fall23 + .3) { sx = lerp(gx, SX, prog(t, d.fall22 + 1.4, d.fall22 + 2.6)); mood = { eyes: 'x', mouth: 'o', look: 0 }; }
  if (t >= d.jump && !inWater) { sx = gx; sy = lerp(-480, GY + 60, ease.in(jump)); pose = { lean: 0, armF: [150, 20], armB: [-150, -20], legF: [20, 20], legB: [-20, 20] }; mood = { eyes: 'wide', mouth: 'o', look: 0 }; }
  if (inWater) { sx = lerp(gx, SX, prog(t, d.jump + 1.8, d.jump + 3.0)); sy = lerp(GY + 60, GY, prog(t, d.jump + 1.6, d.jump + 2.4)); mood = { eyes: 'happy', mouth: 'big', look: 0 }; }
  const hp = (land22 || t >= d.fall23) ? 1 : 20;
  // the volunteer: a zombie jumps from block 23
  if (t >= d.fall23 - .5 && t < d.fall23 + 1.9) { const sk = t < d.fall23 ? pop(t, d.fall23 - .5, .4) : 1, zy = t < d.fall23 ? GY - 23 * BL : lerp(GY - 23 * BL, GY, ease.in(f23)), dead = t >= d.fall23 + 1.25; if (!dead || t < d.fall23 + 1.6) zombie(gx, zy + 8, { sc: sk, alpha: dead ? 1 - prog(t, d.fall23 + 1.25, d.fall23 + 1.6) : 1, T: 9 });
    if (dead) { const a = t - d.fall23 - 1.25; ctx.save(); ctx.globalAlpha *= clamp(1.5 - a); mcText('DEAD!', gx - 20, GY - 330 - a * 40, { k: 10, color: '#ff3b30', outline: true }); ctx.restore(); for (let k = 0; k < 7; k++) { const ph = clamp(a / .6), an = k * .9; ctx.fillStyle = `rgba(230,230,230,${1 - ph})`; ctx.fillRect(gx + Math.cos(an) * 110 * ph - 14, GY - 100 + Math.sin(an) * 80 * ph - 14 - 60 * ph, 28, 28); } } }
  if (t >= d.tower) { ctx.save(); ctx.globalAlpha *= win(t, d.tower, d.tip.t0, .4, .4) ; hearts(1100, 170, hp); ctx.restore(); }
  if (t >= d.fall22 + 1.3 && t < d.fall23) { ctx.save(); ctx.globalAlpha *= pop(t, d.fall22 + 1.3, .3); mcText('HALF A HEART!', 1330, 280, { k: 6.5, color: '#ff7a7a', outline: true }); ctx.restore(); }
  if (t >= d.bucket && t < d.tip.t0 - .1) { const k = 1 + .08 * Math.sin((t - d.bucket) * 8); ico('waterb', 1250, 330, 130, { k }); mcText('WATER BUCKET', 1500, 330, { k: 5.5, color: '#8ec5ff', outline: true }); }
  if (t >= d.jump && t < d.jump + 1.4) { ctx.save(); ctx.globalAlpha *= .9; mcText('FROM 1,000 BLOCKS!', 1380, 290, { k: 5.5, color: '#ffff55', outline: true }); ctx.restore(); }
  if (inWater && t < d.jump + 2.4) for (let k = 0; k < 10; k++) { const ph = clamp((t - d.jump - 1.4) / .8), an = k * .63; ctx.fillStyle = `rgba(160,210,255,${1 - ph})`; ctx.fillRect(gx + Math.cos(an) * 120 * ph - 8, GY + 20 - Math.abs(Math.sin(an)) * 220 * ph + 160 * ph * ph, 16, 16); }
  tipBanner(t, d.tip, 'ALSO SAFE', ['COBWEB + SLIME BLOCK: NO DAMAGE', 'HAY BALE: -80% DAMAGE', 'FEATHER FALLING HELPS TOO'], ['cobweb', 'slime', 'hay']);
  if (t >= d.sub && t < d.sub + 5) subscribeCTA(t, d.sub, 1500, 250, { click: 1.2 });
  stick(t, { x: sx, y: sy, pose, face: mood });
  if (t < d.fall22 - .8 || t >= d.fall22 + 1.3) say(t, 'c5c', ['I will not', 'test that one!'], sx, sy - 440); say(t, 'c5e', ['Splash!', "I'm alive!"], sx, sy - 440);
}
// ---------------------------------------------------------------------------------------------------------------------- chapter 6: food
function ch6(t) {
  const d = E.c6, F = [['STEAK', 'beef', 8, 12.8], ['PORKCHOP', 'pork', 8, 12.8], ['BREAD', 'bread', 5, 6], ['APPLE', 'apple', 4, 2.4], ['GOLDEN APPLE', 'gapple', 4, 9.6], ['MELON SLICE', 'melon', 2, 1.2]];
  lfBoard(t, { x: 70, y: 140, w: 960, title: 'HUNGER / SATURATION', max: 8, rowH: 100, labelK: 4.2, numK: 5, barX: .5, barW: .17, rows: d.rows.map((r, i) => ({ label: F[i][0], icon: F[i][1], value: F[i][2], t0: r.t0, t1: r.t1, text: F[i][2] + ' / ' + F[i][3], color: '#ffb84a' })) });
  let ri = -1; for (let i = 0; i < 6; i++) if (t >= d.rows[i].t0) ri = i;
  const hx = 1130, a0 = show(t, d.two - .3, .4) * (1 - prog(t, d.tip.t0 - .3, d.tip.t0)); if (a0 > 0) { ctx.save(); ctx.globalAlpha *= a0; mcText('HUNGER', hx, 175, { k: 4.2, align: 'left', outline: true }); }
  let pts = 0, sat = 0;
  if (ri >= 0) { const r = d.rows[ri], e = prog(t, r.t0 + .5, r.t0 + 1.2); pts = F[ri][2] * ease.out(e); sat = F[ri][3] * ease.out(e); }
  if (a0 > 0) { hunger(hx, 200, pts, { s: 50 }); ctx.restore(); }
  const a1 = show(t, d.sat - .1, .4) * (1 - prog(t, d.tip.t0 - .3, d.tip.t0)); if (a1 > 0) { ctx.save(); ctx.globalAlpha *= a1; mcText('SATURATION (HIDDEN)', hx, 320, { k: 4.2, align: 'left', outline: true, color: '#ffd84a' }); ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(hx, 350, 560, 34); ctx.fillStyle = '#ffd84a'; ctx.fillRect(hx + 4, 354, 552 * sat / 20, 26); ctx.restore(); }
  if (ri >= 0) { const r = d.rows[ri], k = prog(t, r.t0, r.t0 + .55); if (k > 0 && k < 1) ico(F[ri][1], lerp(1250, SX + 40, k), lerp(300, GY - 380, k) - Math.sin(k * Math.PI) * 100, 80, { rot: k * 5 }); }
  if (t >= d.melon && t < d.compare) ico('melon', SX + 100, GY - 250, 110);
  if (t >= d.compare && t < d.tip.t0 - .1) { const a = win(t, d.compare, d.tip.t0 - .1, .4, .4); ctx.save(); ctx.globalAlpha *= a; const bar = (y, lab, v, col, n0) => { mcText(lab, 1440, y - 34, { k: 3.8, align: 'left', outline: true }); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(1440, y - 14, 420, 40); ctx.fillStyle = col; ctx.fillRect(1444, y - 10, 412 * v / 12.8 * ease.out(prog(t, n0, n0 + 1)), 32); };
    bar(470, 'STEAK: 12.8', 12.8, '#ff7a3a', d.compare); bar(560, 'APPLE: 2.4', 2.4, '#7cff6b', d.compare + .5); mcText('FULL FOR 5x LONGER', 1650, 650, { k: 4.2, color: '#ffff55', outline: true }); ctx.restore(); }
  if (t >= d.tip.t0 - .1 && t < d.tip.t1 + .3) { const a = win(t, d.tip.t0, d.tip.t1, .4, .4); ctx.save(); ctx.globalAlpha *= a; hunger(1450, 500, 6, { s: 36 }); mcText('6 OR LESS = NO SPRINT', 1450, 570, { k: 3.4, align: 'left', color: '#ff5555', outline: true }); ctx.restore(); }
  tipBanner(t, d.tip, 'FUN FACT', ['HUNGER AT 6 OR LOWER', 'YOU CANNOT SPRINT', 'EAT BEFORE A LONG RUN'], ['beef']);
  stick(t, { face: ri >= 0 && t < (d.rows[ri].t0 + 1.2) ? { eyes: 'happy', mouth: 'big', look: 3 } : undefined });
  say(t, 'c6d', ['I ate a melon.', 'Now I am hungry.']);
}
// ---------------------------------------------------------------------------------------------------------------------- chapter 7: diamonds
const ORES = (() => { const r = rng(77), out = []; for (let i = 0; i < 170; i++) { const g = (r() + r() + r() + r() - 2) * 1.1; const y = clamp(-59 + g * 22 + (r() < .12 ? r() * 70 : 0), -64, 16); out.push([r(), y]); } return out; })();
function ch7(t) {
  const d = E.c7; ctx.fillStyle = '#0d1018'; ctx.fillRect(0, 0, W, H);
  const tx = 400, tw = 520, ty = 150, th = 700, Y = y => ty + (64 - y) * th / 128, a = show(t, d.chart, .5);
  if (a > 0) {
    ctx.save(); ctx.globalAlpha *= a; lfPanel(70, 120, 960, 780);
    ctx.fillStyle = '#7a7a7a'; ctx.fillRect(tx, Y(64), tw, Y(0) - Y(64)); ctx.fillStyle = '#4a4d55'; ctx.fillRect(tx, Y(0), tw, Y(-64) - Y(0)); ctx.fillStyle = '#5da03c'; ctx.fillRect(tx, Y(64), tw, 8);
    ctx.fillStyle = '#111'; for (let i = 0; i < 90; i++) { const rr = rng(i + 5); ctx.fillRect(tx + rr() * (tw - 10), Y(-61) + rr() * (Y(-64) - Y(-61)), 10, 8); } ctx.fillRect(tx, Y(-63.2), tw, Y(-64) - Y(-63.2));
    for (const [fx, y] of ORES) { ctx.fillStyle = '#000'; ctx.fillRect(tx + 8 + fx * (tw - 24) - 2, Y(y) - 2, 16, 16); ctx.fillStyle = '#4de8e0'; ctx.fillRect(tx + 8 + fx * (tw - 24), Y(y), 12, 12); }
    if (t >= d.lava) { const k = show(t, d.lava); ctx.save(); ctx.globalAlpha *= k; for (let i = 0; i < 5; i++) { const rr = rng(i + 40); ctx.fillStyle = '#ff7a1a'; ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 16; ctx.fillRect(tx + 10 + rr() * (tw - 130), Y(-55 - rr() * 6), 70 + rr() * 50, 18); } ctx.restore(); mcText('LAVA BELOW -54', 520, Y(-52) - 28, { k: 3.8, color: '#ff9a3a', outline: true }); }
    const ax = 330; for (const [n, lab, dy] of [[64, '64', 18], [0, '0', 4], [-54, '-54', -16], [-59, '-59', 4], [-64, '-64', 24]]) mcText(lab, ax, Y(n) + dy, { k: n === -59 ? 4.4 : 3.4, align: 'right', color: n === -59 ? '#55ff55' : '#ffffff', outline: true });
    if (t >= d.dense) { const k = pop(t, d.dense, .4); ctx.save(); ctx.globalAlpha *= k; ctx.strokeStyle = '#ffff55'; ctx.lineWidth = 6; ctx.setLineDash([22, 12]); ctx.strokeRect(tx - 12, Y(-50), tw + 24, Y(-64) - Y(-50)); ctx.restore(); mcText('MOST DIAMONDS', 970, Y(-45), { k: 3.6, align: 'right', color: '#ffff55', outline: true }); }
    if (t >= d.mark) { const k = pop(t, d.mark, .5); ctx.save(); ctx.globalAlpha *= k; ctx.strokeStyle = '#55ff55'; ctx.lineWidth = 7; ctx.shadowColor = '#55ff55'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.moveTo(tx - 16, Y(-59)); ctx.lineTo(tx + tw + 16, Y(-59)); ctx.stroke(); ctx.restore(); mcText('Y = -59', 360, Y(-59) - 34, { k: 5.5, color: '#55ff55', outline: true, align: 'left' }); }
    if (t >= d.bedrock) { mcText('BEDROCK', 940, Y(-63.5), { k: 3.6, align: 'right', color: '#bbbbbb', outline: true }); }
    mcText('WORLD SLICE', 640, 142, { k: 3.6, color: '#ffffff', outline: true });
    ctx.restore();
  }
  // tunnel close-up on the right
  if (t >= d.lava - 1) {
    const T = 140, k = show(t, d.lava - 1, .6), ceil = GY - 280; ctx.save(); ctx.globalAlpha *= k; ctx.beginPath(); ctx.rect(1090, 130, 790, 950); ctx.clip();
    const off = t >= d.tunnel ? (t - d.tunnel) * 150 : 0; ctx.imageSmoothingEnabled = false;
    for (let i = -1; i < 8; i++) { const wx = 1090 + i * T - (off % T), idx = i + Math.floor(off / T); for (let r = 0; r < 4; r++) { ctx.drawImage(tex('deepslate', T), wx, GY + r * T, T + 1, T + 1); ctx.drawImage(tex('deepslate', T), wx, ceil - (r + 1) * T, T + 1, T + 1); }
      const hasOre = (idx * 7 + 3) % 5 === 0, up = (idx * 3) % 2 === 0; if (hasOre && t >= d.walls && idx > 2) { const broken = (t >= d.mine0 + (idx % 4) * .5 && t < d.mine1 + 3) && idx < Math.floor(off / T) + 4; ctx.drawImage(tex(broken ? 'deepslate' : 'dore', T), wx, up ? ceil - T : GY, T + 1, T + 1); } }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(1090, ceil, 790, GY - ceil); ctx.restore();
    if (t >= d.lava) { const lk = show(t, d.lava); ctx.save(); ctx.beginPath(); ctx.rect(1090, 130, 790, 950); ctx.clip(); ctx.globalAlpha *= lk; for (let i = 0; i < 2; i++) { const water = t >= d.bucket + 1.0, x = 1090 + i * T; ctx.drawImage(tex(water ? 'obsidian' : 'lavat', T), x, GY, T + 1, T + 1); if (!water) { ctx.fillStyle = `rgba(255,120,20,${.18 + .08 * Math.sin(t * 5)})`; ctx.fillRect(x, GY - 60, T, 60); } } if (t >= d.bucket && t < d.bucket + 1.2) { ctx.fillStyle = 'rgba(80,140,255,.75)'; ctx.fillRect(1090, GY - 30 * prog(t, d.bucket, d.bucket + .5), 2 * T, 30 * prog(t, d.bucket, d.bucket + .5) + 6); } ctx.restore(); }
    if (t >= d.bucket && t < d.tunnel) ico('waterb', 1420, 300, 130, { k: 1 + .06 * Math.sin(t * 7) });
    if (t >= d.mine0 && t < d.mine1 + 2.5) { const n = Math.min(6, Math.floor((t - d.mine0) / ((d.mine1 - d.mine0) / 6))); mcText('DIAMONDS: ' + n, 1480, 250, { k: 5.5, color: '#4de8e0', outline: true }); for (let i = 0; i < n; i++) ico('diamond', 1160 + i * 70, 320, 60, { k: 1 + .1 * Math.sin(t * 6 + i) }); }
  }
  const walking = t >= d.tunnel && t < d.tip.t0, arm = (t >= d.mine0 && t < d.mine1 + 2) ? swingArm(t, d.mine0, .4) : undefined;
  stick(t, { s: 1.25, x: 1380, arm, item: arm !== undefined ? (it => holdTool(it, 'ipick', arm, { size: 130 })) : null, pose: walking && arm === undefined ? { lean: 4, armF: [Math.sin(t * 9) * 25, 12], armB: [-Math.sin(t * 9) * 25, 12], legF: [Math.sin(t * 9) * 26, 8], legB: [-Math.sin(t * 9) * 26, 8] } : undefined });
  tipBanner(t, d.tip, 'GOOD TO KNOW', ['IRON PICKAXE OR BETTER', 'FORTUNE III: 2.2 DIAMONDS PER ORE'], ['diamond', 'ipick']);
  say(t, 'c7d', ['Never dig straight down.', 'I have seen the videos.'], 1380, GY - 300);
}
