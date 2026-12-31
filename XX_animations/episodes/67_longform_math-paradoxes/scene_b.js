// Episode 67 - Part B: chapters 4-7 (Monty Hall, birthday paradox + halftime, 0.999..., the rope around the Earth).
// ---------------------------------------------------------------------------------------------------------------------- 4 Monty Hall
const DR = [270, 690, 1110], DY0 = 285, DW = 250, DH = 365;
function goat(x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = '#000';
  for (const lx of [-36, -20, 24, 40]) { ctx.fillStyle = '#ececec'; roundRect(lx - 6, -50, 12, 50, 4); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#3a3a3a'; ctx.fillRect(lx - 6, -9, 12, 9); }
  ctx.fillStyle = '#f6f6f6'; ctx.beginPath(); ctx.moveTo(-60, -84); ctx.lineTo(-76, -98); ctx.lineTo(-62, -70); ctx.closePath(); ctx.fill(); ctx.stroke();                   // tail
  ctx.beginPath(); ctx.ellipse(0, -68, 60, 31, 0, 0, 7); ctx.fill(); ctx.stroke();                                                                                   // body
  ctx.beginPath(); ctx.moveTo(30, -84); ctx.lineTo(56, -140); ctx.lineTo(88, -128); ctx.lineTo(64, -64); ctx.closePath(); ctx.fill(); ctx.stroke();                  // neck
  ctx.beginPath(); ctx.ellipse(80, -134, 27, 21, .25, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(102, -124, 15, 12, .25, 0, 7); ctx.fill(); ctx.stroke(); // head + snout
  ctx.fillStyle = '#e3d6d0'; ctx.beginPath(); ctx.ellipse(58, -142, 17, 7, -.7, 0, 7); ctx.fill(); ctx.stroke();                                                       // ear
  ctx.strokeStyle = '#000'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(70, -150); ctx.quadraticCurveTo(52, -176, 40, -170); ctx.moveTo(84, -152); ctx.quadraticCurveTo(76, -184, 60, -184); ctx.stroke();
  ctx.strokeStyle = '#9b7b44'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(70, -150); ctx.quadraticCurveTo(52, -176, 40, -170); ctx.moveTo(84, -152); ctx.quadraticCurveTo(76, -184, 60, -184); ctx.stroke();       // horns
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(86, -140, 3.8, 0, 7); ctx.arc(112, -128, 2.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#ddd'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(100, -114); ctx.lineTo(110, -114); ctx.lineTo(104, -90); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();   // beard
}
function car(x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#000';
  ctx.fillStyle = '#e8201c'; roundRect(-80, -58, 160, 40, 12); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-48, -58); ctx.lineTo(-30, -92); ctx.lineTo(34, -92); ctx.lineTo(58, -58); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#bfe6ff'; ctx.beginPath(); ctx.moveTo(-38, -60); ctx.lineTo(-24, -86); ctx.lineTo(-2, -86); ctx.lineTo(-2, -60); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(6, -60); ctx.lineTo(6, -86); ctx.lineTo(30, -86); ctx.lineTo(48, -60); ctx.closePath(); ctx.fill();
  for (const wx of [-46, 46]) { ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(wx, -18, 17, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#aaa'; ctx.beginPath(); ctx.arc(wx, -18, 7, 0, 7); ctx.fill(); } ctx.restore();
}
function door(x, n, open, content, o = {}) {                                // door leaf swings open (hinged at the left edge)
  ctx.save(); ctx.translate(x, DY0); ctx.fillStyle = '#14141c'; ctx.fillRect(-DW / 2, 0, DW, DH);
  if (open > .02 && content) { ctx.save(); ctx.beginPath(); ctx.rect(-DW / 2, 0, DW, DH); ctx.clip(); content(0, DH - 14); ctx.restore(); }
  ctx.save(); ctx.translate(-DW / 2, 0); ctx.scale(1 - open * .86, 1); ctx.fillStyle = o.col || '#a2472f'; ctx.fillRect(0, 0, DW, DH);
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 6; ctx.strokeRect(24, 24, DW - 48, DH / 2 - 34); ctx.strokeRect(24, DH / 2 + 10, DW - 48, DH / 2 - 34);
  ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(DW - 34, DH / 2 + 30, 11, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(DW / 2, 92, 46, 0, 7); ctx.fill(); text(String(n), DW / 2, 94, { size: 74, color: '#fff', weight: '900' }); ctx.restore();
  ctx.strokeStyle = o.stroke || '#000'; ctx.lineWidth = o.stroke ? 12 : 8; ctx.strokeRect(-DW / 2, 0, DW, DH); ctx.restore();
}
const PSS = [0], PSW = [0]; for (let i = 0; i < 1000; i++) { PSS.push(PSS[i] + E.p4.stay_wins[i]); PSW.push(PSW[i] + E.p4.switch_wins[i]); }
function simGrid(x0, y0, arr, N, color) {
  const cs = 14, cols = 40; for (let i = 0; i < N; i++) { ctx.fillStyle = arr[i] ? color : '#3d1b1b'; ctx.fillRect(x0 + (i % cols) * cs, y0 + Math.floor(i / cols) * cs, cs - 2, cs - 2); }
  ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 3; ctx.strokeRect(x0 - 5, y0 - 5, cols * cs + 8, 25 * cs + 8);
}
function ch4(t) {
  const d = E.p4, g = GU[3], c = CH[3];
  bg(t, BGC[3]);
  headline(t, [[c.card1 - .2, 'THE MONTY HALL PROBLEM', Y], [d.host, 'THE HOST KNOWS WHERE THE CAR IS', B], [d.yes, 'SWITCH!', G], [d.first, 'WHY DOES SWITCHING WIN?', Y], [d.sim0, '1000 GAMES', Y]]);
  const a1 = 1 - show(t, d.sim0 - .3, .4);
  if (a1 > 0) {
    ctx.save(); ctx.globalAlpha *= a1;
    const oc = (t0, t1) => ease.out(prog(t, t0, t0 + .6)) * (1 - ease.out(prog(t, t1, t1 + .5)));
    const open = [oc(d.yes + .5, d.first - .3), oc(d.yes + 1.1, d.first - .3), clamp(oc(d.open3, d.first - .3) + oc(d.never, d.sim0 - .3))];
    const goatC = (x, y) => goat(x - 30, y, 1.2), carC = (x, y) => car(x, y, 1.3);
    DR.forEach((x, i) => { const k = pop(t, d.doors + i * .2, .45); if (k <= 0) return; ctx.save(); ctx.translate(x, DY0 + DH); ctx.scale(k, k); ctx.translate(-x, -(DY0 + DH)); door(x, i + 1, open[i], i === 1 ? carC : goatC, { stroke: i === 0 && t >= d.pick && t < d.first - .3 ? Y : null }); ctx.restore(); });
    if (t >= d.car) { const k = pop(t, d.car, .45), k2 = pop(t, d.car + .8, .45); ctx.save(); ctx.translate(1420, 310); ctx.scale(k, k); car(0, 0, .95); text('×1', 125, -30, { size: 70, color: Y, weight: '900' }); ctx.restore(); ctx.save(); ctx.translate(1370, 480); ctx.scale(k2, k2); goat(0, 0, .8); text('×2', 150, -40, { size: 70, color: Y, weight: '900' }); ctx.restore(); }
    // labels under the doors
    const lab = (s, x, col, t0, y = 690) => { if (t < t0) return; ctx.save(); ctx.globalAlpha *= show(t, t0, .3); text(s, x, y, { size: 42, color: col, weight: '900', glow: col, glowBlur: 12 }); ctx.restore(); };
    if (t < d.yes + .5) lab('▲ YOUR PICK', DR[0], Y, d.pick);
    if (t >= d.yes + 1.2 && t < d.first - .3) { lab('STAY LOSES', DR[0], R, d.yes + 1.2); lab('SWITCH WINS!', DR[1], G, d.yes + 1.6); }
    if (t >= d.sw && t < d.yes) { ctx.save(); ctx.globalAlpha *= show(t, d.sw, .4); ctx.strokeStyle = Y; ctx.lineWidth = 8; ctx.shadowColor = Y; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(DR[0] + 60, DY0 - 14); ctx.quadraticCurveTo((DR[0] + DR[1]) / 2, DY0 - 90, DR[1] - 60, DY0 - 14); ctx.stroke(); ctx.restore(); withPop(t, d.sw, (DR[0] + DR[1]) / 2, DY0 - 48, () => text('SWITCH?', 0, 0, { size: 50, color: Y, weight: '900', stroke: '#000', strokeW: 12 }), .4); }
    lfCountdown(t, g[0], g[1], 1470, 700, { color: ACC[3] });
    // probability bars
    const BX = 330, BW = 760;
    if (t >= d.stay && t < d.first - .3) { const a = show(t, d.stay, .3) * (1 - show(t, d.first - .5, .3)); ctx.save(); ctx.globalAlpha *= a; text('STAY', BX - 20, 775, { size: 40, color: R, align: 'right', weight: '900' }); ctx.fillStyle = R; ctx.fillRect(BX, 750, BW / 3 * ease.out(prog(t, d.stay + .2, d.stay + 1)), 50); mono('1/3 = 33%', BX + BW / 3 + 30, 777, 40, R, { align: 'left', alpha: show(t, d.stay + .8, .3) }); ctx.restore(); }
    if (t >= d.switch && t < d.first - .3) { const a = show(t, d.switch, .3) * (1 - show(t, d.first - .5, .3)); ctx.save(); ctx.globalAlpha *= a; text('SWITCH', BX - 20, 850, { size: 40, color: G, align: 'right', weight: '900' }); ctx.fillStyle = G; ctx.fillRect(BX, 825, BW * 2 / 3 * ease.out(prog(t, d.switch + .2, d.switch + 1.1)), 50); mono('2/3 = 67%', BX + BW * 2 / 3 + 30, 852, 40, G, { align: 'left', alpha: show(t, d.switch + 1, .3) }); ctx.restore(); }
    // why: probabilities sit on the doors
    if (t >= d.first - .3) {
      const a = show(t, d.first, .4); ctx.save(); ctx.globalAlpha *= a;
      text('1/3', DR[0], 705, { size: 70, color: R, weight: '900', glow: R, glowBlur: 14 });
      const br = 1 - show(t, d.never, .5);
      if (br > 0) { ctx.save(); ctx.globalAlpha *= br; ctx.strokeStyle = G; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(DR[1] - 120, 668); ctx.lineTo(DR[1] - 120, 682); ctx.lineTo(DR[2] + 120, 682); ctx.lineTo(DR[2] + 120, 668); ctx.stroke(); text('2/3', (DR[1] + DR[2]) / 2, 745, { size: 70, color: G, weight: '900', glow: G, glowBlur: 14 }); ctx.restore(); }
      if (t >= d.never) { const k = pop(t, d.never + .5, .5); ctx.save(); ctx.translate(DR[1], 705); ctx.scale(k, k); text('2/3', 0, 0, { size: 78, color: G, weight: '900', glow: G, glowBlur: 18 }); ctx.restore(); ctx.save(); ctx.globalAlpha *= show(t, d.never + .5, .3); text('0', DR[2], 705, { size: 70, color: R, weight: '900' }); ctx.restore(); }
      if (t >= d.gives) { ctx.save(); ctx.globalAlpha *= show(t, d.gives, .3); arrowTo(DR[2] - 30, 665, DR[1] + 130, 665, G, 8); text('THE HOST GIVES AWAY THE ANSWER', 900, 810, { size: 40, color: Y, weight: '800' }); ctx.restore(); }
      ctx.restore();
    }
    ctx.restore();
  }
  const b2 = show(t, d.sim0 - .1, .4);
  if (b2 > 0) {
    ctx.save(); ctx.globalAlpha *= b2; const N = Math.floor(1000 * ease.inOut(prog(t, d.sim0 + .3, d.simstay + 1.2))), done = N >= 1000;
    text('STAY', 390, 292, { size: 52, color: R, weight: '900' }); text('SWITCH', 1080, 292, { size: 52, color: G, weight: '900' });
    simGrid(110, 330, E.p4.stay_wins, N, R); simGrid(800, 330, E.p4.switch_wins, N, G);
    mono(fmt(PSS[N]) + ' WINS', 390, 745, 50, R); mono(fmt(PSW[N]) + ' WINS', 1080, 745, 50, G);
    if (done) { ctx.save(); const k = pop(t, d.simstay + 1.2, .4); ctx.translate(390, 815); ctx.scale(k, k); mono((PSS[1000] / 10).toFixed(1) + ' %', 0, 0, 62, R); ctx.restore(); ctx.save(); const k2 = pop(t, d.simsw + .8, .4); ctx.translate(1080, 815); ctx.scale(k2, k2); mono((PSW[1000] / 10).toFixed(1) + ' %', 0, 0, 62, G); ctx.restore(); }
    ctx.restore();
  }
}
MOOD[3] = [[0, 'idle'], [E.p4.sw, 'think'], [E.p4.yes, 'cheer'], [E.p4.first, 'think'], [E.p4.sim0, 'idle'], [E.p4.goat, 'cheer']];
// ---------------------------------------------------------------------------------------------------------------------- 5 birthday paradox + halftime
const PPL = Array.from({ length: 23 }, (_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 23; return [600 + Math.cos(a) * 270, 540 + Math.sin(a) * 255]; });
const PAIRS = []; for (let i = 0; i < 23; i++) for (let j = i + 1; j < 23; j++) PAIRS.push([i, j]);
console.assert(PAIRS.length === 253, 'pairs');
function person(x, y, col, r = 21, k = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-r * .33, -r * .15, r * .13, 0, 7); ctx.arc(r * .33, -r * .15, r * .13, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0, r * .15, r * .45, .15 * Math.PI, .85 * Math.PI); ctx.lineWidth = 3; ctx.strokeStyle = '#111'; ctx.stroke(); ctx.restore(); }
function calendar(x, y, s) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 6; roundRect(-150, -150, 300, 300, 24); ctx.fill(); ctx.stroke(); ctx.fillStyle = R; ctx.fillRect(-147, -147, 294, 66); text('365', 0, 25, { size: 130, color: '#111', weight: '900' }); text('DAYS', 0, 105, { size: 46, color: '#555' }); ctx.fillStyle = '#ddd'; ctx.fillRect(-90, -165, 14, 36); ctx.fillRect(76, -165, 14, 36); ctx.restore(); }
function ch5(t) {
  const d = E.p5, g = GU[4], c = CH[4], hf = E.half;
  bg(t, BGC[4]);
  const aMain = 1 - show(t, hf.t0 - .3, .4);
  if (aMain > 0) {
    ctx.save(); ctx.globalAlpha *= aMain;
    headline(t, [[c.card1 - .2, 'THE BIRTHDAY PARADOX', Y], [d.n23, 'ONLY 23 PEOPLE!', G], [d.chance, 'EVERY PAIR = A CHANCE', Y], [d.own, 'IT FEELS WRONG…', R], [d.any, '…BUT ANY TWO CAN MATCH', G], [d.seventy, 'MORE PEOPLE → ALMOST SURE', B]]);
    const aA = 1 - show(t, d.n23 - .2, .4), aB = show(t, d.n23, .4) * (1 - show(t, d.seventy - .2, .4)), aC = show(t, d.seventy, .5);
    if (aA > 0) { ctx.save(); ctx.globalAlpha *= aA; const k = pop(t, d.room, .5); calendar(600, 520, k); text('?', 1230, 330, { size: 260, color: Y, weight: '900', glow: Y, glowBlur: 26, stroke: '#000', strokeW: 18, alpha: show(t, d.q - .8, .4) }); text('PEOPLE', 1230, 480, { size: 70, color: '#fff', weight: '900', alpha: show(t, d.q - .8, .4) }); text('FOR 50% CHANCE', 1230, 550, { size: 44, color: Y, weight: '800', alpha: show(t, d.q, .4) }); lfCountdown(t, g[0], g[1], 1230, 710, { color: ACC[4], label: 'GUESS!' }); ctx.restore(); }
    if (aB > 0) {
      ctx.save(); ctx.globalAlpha *= aB; const nl = Math.floor(253 * ease.inOut(prog(t, d.pairs + .3, d.pairs + 3.8))), own = t >= d.own && t < d.any, allk = t >= d.any ? .55 : own ? .08 : .3;
      ctx.lineWidth = 2.2; for (let i = 0; i < nl; i++) { const [a, b] = PAIRS[i], isYou = a === 0; ctx.strokeStyle = own && isYou ? Y : t >= d.any ? G : B; ctx.globalAlpha = aB * (own && isYou ? .95 : allk); ctx.beginPath(); ctx.moveTo(PPL[a][0], PPL[a][1]); ctx.lineTo(PPL[b][0], PPL[b][1]); ctx.stroke(); }
      ctx.globalAlpha = aB; PPL.forEach((p, i) => { const k = pop(t, d.n23 + i * .06, .3); if (k > 0) person(p[0], p[1], i === 0 && own ? Y : ['#ffd0a0', '#a8dcff', '#c7f0c0', '#ffc2d6'][i % 4], 21, k); });
      if (own) { text('YOU', PPL[0][0], PPL[0][1] - 44, { size: 38, color: Y, weight: '900', stroke: '#000', strokeW: 8 }); ring(PPL[0][0], PPL[0][1], d.own, t, Y, 60, 1.2); }
      text('23 PEOPLE', 1290, 330, { size: 90, color: Y, weight: '900', glow: Y, glowBlur: 20, alpha: show(t, d.n23, .3) });
      const lbl = own ? 'YOU: 22 PAIRS' : t >= d.any ? 'ANY TWO: 253 PAIRS' : cnt(t, d.pairs + .3, 253, 3.5) + ' PAIRS'; if (t >= d.pairs) mono(lbl, 1290, 460, 58, own ? R : G, { alpha: show(t, d.pairs, .3) });
      if (t >= d.prob) withPop(t, d.prob, 1290, 640, () => text('= 50.7 %', 0, 0, { size: 120, color: G, stroke: '#000', strokeW: 16, glow: G, glowBlur: 26, weight: '900' }), .5);
      ctx.restore();
    }
    if (aC > 0) {                                                                      // probability curve
      ctx.save(); ctx.globalAlpha *= aC; const X = n => 170 + n * 9.5, Yc = p => 790 - p * 470, cur = E.p5.curve, kk = ease.inOut(prog(t, d.seventy + .2, d.seventy + 2.2));
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(170, 300); ctx.lineTo(170, 790); ctx.lineTo(950, 790); ctx.stroke();
      ctx.setLineDash([10, 10]); ctx.strokeStyle = 'rgba(255,255,255,.25)'; for (const p of [.5, 1]) { ctx.beginPath(); ctx.moveTo(170, Yc(p)); ctx.lineTo(950, Yc(p)); ctx.stroke(); } ctx.setLineDash([]);
      text('50%', 130, Yc(.5), { size: 28, color: '#ccc', align: 'right' }); text('100%', 130, Yc(1), { size: 28, color: '#ccc', align: 'right' }); for (const n of [0, 20, 40, 60, 80]) text(String(n), X(n), 825, { size: 28, color: '#ccc' }); text('PEOPLE', 560, 870, { size: 30, color: '#ccc', weight: '700' });
      const pts = []; for (let n = 0; n <= 80 * kk; n++) pts.push([X(n), Yc(cur[n])]); polyline(pts, B, 8, 14);
      if (t >= d.seventy + 1.0) { dot(X(23), Yc(cur[23]), 12, Y); text('23 → 50.7%', X(23) + 30, Yc(cur[23]) + 40, { size: 38, color: Y, align: 'left', weight: '800' }); }
      if (t >= d.seventy + 1.9) { dot(X(70), Yc(cur[70]), 12, R); text('70 → 99.9%', X(70) - 20, Yc(cur[70]) + 50, { size: 38, color: R, align: 'right', weight: '800' }); }
      if (t >= d.p999) withPop(t, d.p999, 1350, 500, () => text('99.9 %', 0, 0, { size: 130, color: R, stroke: '#000', strokeW: 16, glow: R, glowBlur: 26, weight: '900' }), .5);
      ctx.restore();
    }
    ctx.restore();
  }
  if (t >= hf.t0 - .2) {                                                                    // halftime card
    const a = show(t, hf.t0 - .1, .5); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#1a0c22'; ctx.fillRect(0, 0, W, H); const k = pop(t, hf.t0, .6);
    ctx.save(); ctx.translate(700, 270); ctx.scale(k, k); text('HALFTIME!', 0, 0, { size: 170, color: Y, weight: '900', glow: Y, glowBlur: 34, stroke: '#000', strokeW: 22 }); ctx.restore();
    text('5 / 10 DONE', 700, 420, { size: 86, color: '#fff', weight: '900', alpha: show(t, hf.t0 + .5, .4) });
    text('HOW MANY DID YOU GUESS RIGHT?', 700, 540, { size: 50, color: '#fff', weight: '800', alpha: show(t, hf.h1i[1][0], .4) });
    for (let i = 0; i <= 5; i++) { const kk = pop(t, hf.h1i[2][0] + i * .2, .4); if (kk <= 0) continue; ctx.save(); ctx.translate(700 - 375 + i * 150, 690); ctx.scale(kk, kk); ctx.fillStyle = ['#d63a2f', '#e07a1f', '#d9b800', '#2faa3c', '#2a7fd4', '#8e44ad'][i]; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(0, 0, 58, 0, 7); ctx.fill(); ctx.shadowBlur = 0; text(String(i), 0, 4, { size: 74, color: '#fff', weight: '900' }); ctx.restore(); }
    text('WRITE YOUR SCORE IN THE COMMENTS', 700, 830, { size: 44, color: Y, weight: '800', alpha: show(t, hf.h1i[2][0], .4) }); ctx.fillStyle = '#fff'; const bob = Math.sin(t * 6) * 10; ctx.beginPath(); ctx.moveTo(670, 880 + bob); ctx.lineTo(730, 880 + bob); ctx.lineTo(700, 922 + bob); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
MOOD[4] = [[0, 'idle'], [E.p5.q, 'think'], [E.p5.n23, 'shock'], [E.p5.awk, 'cry'], [E.half.h1, 'idle'], [E.half.h2, 'shock']];
// ---------------------------------------------------------------------------------------------------------------------- 6 0.999... = 1
function ch6(t) {
  const d = E.p6, g = GU[5], c = CH[5];
  bg(t, BGC[5]);
  headline(t, [[c.card1 - .2, 'IS 0.999… SMALLER THAN 1?', Y], [d.exact, 'IT IS EXACTLY 1!', G], [d.way, 'ANOTHER WAY TO SEE IT', Y]]);
  const aA = 1 - show(t, d.third - .3, .4);
  const mv = ease.inOut(prog(t, d.third - .3, d.third + .4)), rowY = lerp(400, 265, mv), sz = [lerp(150, 90, mv), lerp(170, 100, mv), lerp(210, 120, mv)], rx = [lerp(400, 520, mv), lerp(800, 800, mv), lerp(1100, 1010, mv)], aWay = 1 - show(t, d.way - .3, .4);
  if (aWay > 0) {
    ctx.save(); ctx.globalAlpha *= aWay; const eq = t >= d.exact;
    text('0.999…', rx[0], rowY, { size: sz[0], color: Y, weight: '900', glow: Y, glowBlur: 24, stroke: '#000', strokeW: 16, alpha: show(t, c.card1, .4) });
    text(eq ? '=' : '?', rx[1], rowY, { size: sz[1], color: eq ? G : R, weight: '900', glow: eq ? G : R, glowBlur: 26, stroke: '#000', strokeW: 16, alpha: show(t, c.card1 + .3, .4) });
    text('1', rx[2], rowY, { size: sz[2], color: B, weight: '900', glow: B, glowBlur: 24, stroke: '#000', strokeW: 16, alpha: show(t, c.card1 + .6, .4) });
    if (aA > 0) { ctx.save(); ctx.globalAlpha *= aA; const chip = (s, x, col, t0, w = 380) => { const k = pop(t, t0, .4); if (k <= 0) return; ctx.save(); ctx.translate(x, 580); ctx.scale(k, k); ctx.fillStyle = col; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 16; roundRect(-w / 2, -48, w, 96, 30); ctx.fill(); ctx.shadowBlur = 0; text(s, 0, 3, { size: 46, color: '#fff', weight: '800' }); ctx.restore(); }; chip('SMALLER', 400, '#d63a2f', d.smaller); chip('EXACTLY EQUAL', 1100, '#2faa3c', d.equal, 500); lfCountdown(t, g[0], g[1], 1480, 440, { color: ACC[5] }); ctx.restore(); }
    // equation stack
    const row = (s, y, col, t0, size = 92) => { if (t < t0) return; ctx.save(); ctx.globalAlpha *= show(t, t0, .35); ctx.translate(0, (1 - pop(t, t0, .4)) * 20); mono(s, X0 - 40, y, size, col); ctx.restore(); };
    row('1/3  =  0.333…', 410, '#fff', d.third); if (t >= d.times) { ctx.save(); ctx.globalAlpha *= show(t, d.times, .3); text('× 3', 530, 505, { size: 70, color: Y, weight: '900' }); text('× 3', 1010, 505, { size: 70, color: Y, weight: '900' }); ctx.restore(); }
    row('3/3  =  0.999…', 610, '#fff', d.thirds); if (t >= d.one) withPop(t, d.one, X0 + 60, 720, () => mono('= 1', 0, 0, 120, G), .5);
    if (t >= d.between) { ctx.save(); ctx.globalAlpha *= show(t, d.between, .4); text('NOTHING FITS BETWEEN THEM', X0 - 40, 835, { size: 46, color: Y, weight: '800' }); ctx.restore(); }
    ctx.restore();
  }
  const bW = show(t, d.way, .5);
  if (bW > 0) {                                                                         // 1 - 0.999... = 0.000...1 ?
    ctx.save(); ctx.globalAlpha *= bW; mono('1 − 0.999…  =', X0 - 40, 330, 86, '#fff', { alpha: show(t, d.way + .4, .4) });
    if (t >= d.diff) {
      const adv = measure('0', 84, '800', MONO), x0 = 200, nz = Math.min(22, Math.floor((t - d.diff) / .16)), s0 = '0.' + '0'.repeat(Math.max(0, nz)) + (nz >= 22 ? '…' : '');
      mono(s0, x0, 520, 84, Y, { align: 'left' });
      if (t >= d.end1) { const slide = Math.max(0, t - d.never) * 520, ox = x0 + (2 + Math.min(nz, 22) + (nz >= 22 ? 1 : 0)) * adv + 6 + slide, a = 1 - prog(ox, 1560, 1720); if (a > 0) mono('1', ox, 520, 84, R, { align: 'left', alpha: a * show(t, d.end1, .3) }); }
    }
    if (t >= d.never) text('THE NINES NEVER END…', X0 - 40, 690, { size: 54, color: B, weight: '900', alpha: show(t, d.never, .4) });
    if (t >= d.arrives) withPop(t, d.arrives, X0 - 40, 810, () => text('SO THE 1 NEVER ARRIVES!', 0, 0, { size: 66, color: R, stroke: '#000', strokeW: 14, glow: R, glowBlur: 20, weight: '900' }), .5);
    ctx.restore();
  }
}
MOOD[5] = [[0, 'idle'], [E.p6.q, 'think'], [E.p6.exact, 'shock'], [E.p6.cheat, 'cry']];
// ---------------------------------------------------------------------------------------------------------------------- 7 the rope
const CONT = (() => { const r = rng(4), out = []; for (let i = 0; i < 9; i++) out.push([Math.cos(r() * 6.28) * r() * .7, Math.sin(r() * 6.28) * r() * .7, .18 + r() * .2, .1 + r() * .16, r() * 3]); return out; })();
function planet(x, y, r, gap, kind) {
  ctx.save(); ctx.translate(x, y); ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.clip();
  if (kind === 'earth') { const g = ctx.createRadialGradient(-r * .3, -r * .3, r * .1, 0, 0, r); g.addColorStop(0, '#5fb4ff'); g.addColorStop(1, '#0b4f9c'); ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, 2 * r); ctx.fillStyle = '#3fae4a'; for (const [cx, cy, w, h, a] of CONT) { ctx.beginPath(); ctx.ellipse(cx * r, cy * r, w * r, h * r, a, 0, 7); ctx.fill(); } }
  else { ctx.fillStyle = '#e8772e'; ctx.fillRect(-r, -r, 2 * r, 2 * r); ctx.strokeStyle = '#2a1408'; ctx.lineWidth = Math.max(3, r * .05); ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke(); for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * r * 1.05, 0, r * .75, 0, 7); ctx.stroke(); } }
  ctx.restore(); ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = R; ctx.lineWidth = 8; ctx.shadowColor = R; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(0, 0, r + gap + 4, 0, 7); ctx.stroke(); ctx.restore();
}
function ch7(t) {
  const d = E.p7, g = GU[6], c = CH[6];
  bg(t, BGC[6]);
  headline(t, [[c.card1 - .2, 'A ROPE AROUND THE EARTH', Y], [d.longer, '+1 METER OF ROPE', R], [d.sixteen, 'THE GAP: 15.9 CM!', G], [d.every, 'THE SAME FOR EVERY CIRCLE', Y]]);
  const aE = 1 - show(t, d.every - .3, .4), lift = ease.inOut(prog(t, d.longer + 1.0, d.longer + 2.6));
  if (aE > 0) {
    ctx.save(); ctx.globalAlpha *= aE; const k = pop(t, d.rope - .6, .6); ctx.save(); ctx.translate(560, 540); ctx.scale(k, k); ctx.translate(-560, -540); planet(560, 540, 230, 34 * lift - 0, 'earth'); ctx.restore();
    text('40,075 KM', 560, 540, { size: 46, color: '#fff', weight: '900', stroke: '#000', strokeW: 10, alpha: show(t, d.rope, .4) * (1 - show(t, d.longer, .4)) });
    if (t >= d.longer) withPop(t, d.longer, 560, 540, () => text('+1 METER', 0, 0, { size: 90, color: R, stroke: '#000', strokeW: 16, glow: R, glowBlur: 22, weight: '900' }), .5);
    text('(NOT TO SCALE)', 560, 850, { size: 30, color: '#aaa', alpha: show(t, d.longer + 1, .4) });
    const chip = (s, y, t0) => { const kk = pop(t, t0, .4); if (kk <= 0 || t >= d.sixteen) return; ctx.save(); ctx.translate(1290, y); ctx.scale(kk, kk); ctx.fillStyle = '#2a7fd4'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 16; roundRect(-190, -48, 380, 96, 30); ctx.fill(); ctx.shadowBlur = 0; text(s, 0, 3, { size: 52, color: '#fff', weight: '800' }); ctx.restore(); };
    chip('A HAIR?', 330, d.hair); chip('A FINGER?', 450, d.finger); lfCountdown(t, g[0], g[1], 1290, 690, { color: ACC[6] });
    if (t >= d.sixteen) {                                                              // ruler: 16 cm
      const a = show(t, d.sixteen, .4), rx = 1060, ry = 360; ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#f4d58d'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; roundRect(rx - 20, ry - 40, 520, 80, 10); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.fillStyle = '#000'; for (let i = 0; i <= 16; i++) { ctx.beginPath(); ctx.moveTo(rx + i * 30, ry - 40); ctx.lineTo(rx + i * 30, ry - 40 + (i % 5 === 0 ? 34 : 20)); ctx.stroke(); if (i % 5 === 0) text(String(i), rx + i * 30, ry + 14, { size: 28, color: '#000', weight: '800' }); }
      ctx.fillStyle = G; ctx.shadowColor = G; ctx.shadowBlur = 14; ctx.fillRect(rx, ry + 50, 15.9 * 30 * ease.out(prog(t, d.sixteen + .2, d.sixteen + 1)), 14); ctx.restore();
      text('15.9 CM', 1310, 500, { size: 130, color: G, stroke: '#000', strokeW: 16, glow: G, glowBlur: 26, weight: '900', alpha: show(t, d.sixteen, .3) });
      if (t >= d.circ) mono('+1 m  →  circumference', 1310, 600, 40, '#fff', { alpha: show(t, d.circ, .3) });
      if (t >= d.radius) mono('Δr = 1 m ÷ 2π', 1310, 680, 54, Y, { alpha: show(t, d.radius, .3) });
      if (t >= d.cm) mono('= 0.159 m = 15.9 cm', 1310, 760, 54, G, { alpha: show(t, d.cm, .3) });
    }
    ctx.restore();
  }
  const b2 = show(t, d.every, .5);
  if (b2 > 0) {
    ctx.save(); ctx.globalAlpha *= b2; planet(430, 540, 170, 34, 'earth'); const kb = pop(t, d.ball - .2, .5); ctx.save(); ctx.translate(960, 540); ctx.scale(kb, kb); ctx.translate(-960, -540); planet(960, 540, 80, 34, 'ball'); ctx.restore();
    text('EARTH', 430, 790, { size: 44, color: '#ddd', font: MONO }); text('BASKETBALL', 960, 790, { size: 44, color: '#ddd', font: MONO, alpha: kb });
    mono('15.9 CM', 430, 250, 54, G); mono('15.9 CM', 960, 250, 54, G, { alpha: kb }); text('=', 695, 250, { size: 90, color: Y, weight: '900', alpha: kb });
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; for (const [cx, r, a] of [[430, 170, 1], [960, 80, kb]]) { ctx.globalAlpha = b2 * a; ctx.beginPath(); ctx.moveTo(cx - 12, 540 - r); ctx.lineTo(cx + 12, 540 - r); ctx.moveTo(cx - 12, 540 - r - 38); ctx.lineTo(cx + 12, 540 - r - 38); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx, 540 - r - 38); ctx.lineTo(cx, 280); ctx.setLineDash([6, 8]); ctx.stroke(); ctx.setLineDash([]); } ctx.globalAlpha = b2;
    if (t >= d.ball) withPop(t, d.ball + .3, 1440, 540, () => text('SAME GAP!', 0, 0, { size: 100, color: G, stroke: '#000', strokeW: 16, glow: G, glowBlur: 24, weight: '900', rot: -.05 }), .5);
    ctx.restore();
  }
}
MOOD[6] = [[0, 'idle'], [E.p7.how, 'think'], [E.p7.sixteen, 'shock'], [E.p7.every, 'idle'], [E.p7.earth, 'cheer']];
