// Episode 272 (clean look): 10 + 9*8*7*(6-5+4-3+2) + 1 = 2027, the countdown makes the new year.
const E = TL.events;
const X0 = 'Count down from ten to one, and you get twenty twenty-seven! Nine times eight times seven is five hundred and four. Six minus five, plus four, minus three, plus two is four. Multiply them: two thousand and sixteen. Plus ten, plus one: twenty twenty-seven!';
const X1 = 'Happy New Year! Can you make twenty twenty-eight the same way? Comment it!';
const caps = cBuildCaps([{ cue: 'x0', text: X0 }, { cue: 'x1', text: X1 }], 3, 16);
const smooth = k => k * k * (3 - 2 * k);
// where every number sits: first the countdown (two rows), then the equation (four rows)
const ROWY = { a: 610, b: 800, c: 1030, d: 1230 };
const EQ = { 10: [470, ROWY.a], 9: [290, ROWY.b], 8: [490, ROWY.b], 7: [690, ROWY.b], 6: [172, ROWY.c], 5: [356, ROWY.c], 4: [540, ROWY.c], 3: [724, ROWY.c], 2: [908, ROWY.c], 1: [600, ROWY.d] };
const OPS = [['+', 610, ROWY.a, 0], ['×', 390, ROWY.b, 1], ['×', 590, ROWY.b, 1], ['×', 800, ROWY.b, 9], ['(', 82, ROWY.c, 2], ['−', 264, ROWY.c, 2], ['+', 448, ROWY.c, 2], ['−', 632, ROWY.c, 2], ['+', 816, ROWY.c, 2], [')', 998, ROWY.c, 2], ['+', 470, ROWY.d, 3]];
const start = n => { const i = 10 - n; return [156 + (i % 5) * 192, i < 5 ? 760 : 980]; };
const RUN = [[6, '6'], [5, '1'], [4, '5'], [3, '2'], [2, '4']];
const grp = n => n === 10 ? 0 : n >= 7 ? 1 : n >= 2 ? 2 : 3;
function tile(t, n) {
  const i = 10 - n, tin = .04 + i * .11, a = ease.outBack(prog(t, tin, tin + .3)); if (a <= 0) return;
  const mv = ease.inOut(prog(t, E.build + i * .05, E.build + .55 + i * .05)), [x0, y0] = start(n), [x1, y1] = EQ[n], g = grp(n);
  let x = lerp(x0, x1, mv), y = lerp(y0, y1, mv) - Math.sin(mv * Math.PI) * 60, al = 1, sc = a, hot = 0;
  if (t < E.build) hot = 1 - prog(t, tin + .12, tin + .5);                       // countdown flash
  if (g === 1) { const k = smooth(prog(t, E.r504 - .1, E.r504 + .25)); x = lerp(x, 490, k); al = 1 - k; hot = Math.max(hot, smooth(prog(t, E.w[n], E.w[n] + .12)) * (1 - k)); }
  if (g === 2) { const k = smooth(prog(t, E.r4 - .05, E.r4 + .3)); x = lerp(x, 540, k); al = 1 - k; hot = Math.max(hot, smooth(prog(t, E.w[n], E.w[n] + .12)) * (1 - k)); }
  if (g === 0 || g === 3) { const t0 = g ? E.p1 : E.p10, k = ease.in(prog(t, t0, t0 + .32)); x = lerp(x, 540, k); y = lerp(y, 895, k); al = 1 - prog(k, .8, 1); hot = Math.max(hot, prog(t, t0 - .1, t0)); }
  if (al <= 0) return;
  ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y); ctx.scale(sc * (1 + .12 * hot), sc * (1 + .12 * hot));
  const w = n === 10 ? 150 : 124; if (g === 2) ctx.scale(lerp(1, .88, mv), lerp(1, .88, mv));
  cRect(-w / 2, -66, w, 132, 26, hot > .05 ? 'rgba(255,197,49,' + .2 * hot + ')' : '#0e0e10', hot > .5 ? CL.gold : '#55555c', 4 + 3 * hot);
  cText(String(n), 0, 3, { size: 86, color: hot > .5 ? CL.gold : CL.white, weight: '800', glow: hot > .5 ? CL.gold : null, glowBlur: 18 * hot });
  ctx.restore();
}
function ops(t) {
  for (const [s, x, y, g] of OPS) {
    const a = ease.outBack(prog(t, E.build + .5 + x / 4000, E.build + .8 + x / 4000)); if (a <= 0) continue;
    let al = 1; if (g === 1) al = 1 - prog(t, E.r504 - .1, E.r504 + .1); if (g === 2) al = 1 - prog(t, E.r4 - .05, E.r4 + .15); if (g === 9) al = 1 - prog(t, E.mul, E.mul + .2); if (g === 0) al = 1 - prog(t, E.p10, E.p10 + .2); if (g === 3) al = 1 - prog(t, E.p1, E.p1 + .2);
    if (al <= 0) continue; ctx.save(); ctx.translate(g === 9 ? lerp(x, 690, smooth(prog(t, E.r504, E.r504 + .3))) : x, y); ctx.scale(a, a); cText(s, 0, 0, { size: s === '(' || s === ')' ? 130 : 78, color: CL.gold, weight: '700', alpha: al }); ctx.restore();
  }
}
function results(t) {
  const m = smooth(prog(t, E.mul, E.mul + .45));
  if (t >= E.r504 && m < 1) { const k = ease.outBack(prog(t, E.r504, E.r504 + .35)); ctx.save(); ctx.globalAlpha = 1 - prog(m, .7, 1); ctx.translate(lerp(490, 540, m), lerp(ROWY.b, 895, m)); ctx.scale(k, k); cText('504', 0, 0, { size: 150, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 20 }); ctx.restore(); cRing(490, ROWY.b, E.r504, t, CL.gold, 220); }
  // running value of the bracket
  let cur = null; for (const [n, v] of RUN) if (t >= E.w[n] + .12) cur = [n, v];
  if (cur && t < E.r4) { const [n, v] = cur, k = ease.outBack(prog(t, E.w[n] + .12, E.w[n] + .32)); ctx.save(); ctx.translate(EQ[n][0], ROWY.c - 98); ctx.scale(k, k); cText('= ' + v, 0, 0, { size: 52, color: CL.green, weight: '800' }); ctx.restore(); }
  if (t >= E.r4 && m < 1) { const k = ease.outBack(prog(t, E.r4 + .1, E.r4 + .42)); ctx.save(); ctx.globalAlpha = 1 - prog(m, .7, 1); ctx.translate(540, lerp(ROWY.c, 895, m)); ctx.scale(k, k); cText('4', 0, 0, { size: 150, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 20 }); ctx.restore(); cRing(540, ROWY.c, E.r4 + .1, t, CL.gold, 220); }
  if (t >= E.mul + .3) {                                       // the big total: 504 -> 2016 -> 2026 -> 2027
    let v = Math.round(cCount(t, E.mul + .35, E.mul + 1.0, 504, 2016)); if (t >= E.p10 + .3) v = 2026; if (t >= E.p1 + .3) v = 2027;
    const hit = Math.max(...[E.mul + 1.0, E.p10 + .3, E.p1 + .3].map(h => t >= h ? 1 - prog(t, h, h + .35) : 0)), win = prog(t, E.p1 + .3, E.p1 + .7), k = ease.out(prog(t, E.mul + .3, E.mul + .55)) * (1 + .14 * hit) * (1 + .16 * win + (win > 0 ? .02 * Math.sin(t * 7) : 0));
    ctx.save(); ctx.translate(540, 895); ctx.scale(k, k); cText(String(v), 0, 0, { size: 250, color: win > 0 ? CL.gold : CL.white, weight: '800', glow: CL.gold, glowBlur: 14 + 30 * win }); ctx.restore();
    cRing(540, 895, E.p10 + .3, t, CL.gold, 380); cRing(540, 895, E.p1 + .3, t, CL.gold, 480);
  }
}
function fireworks(t) {
  const t0 = E.p1 + .3, L = [[0, 540, 895, 46, 620], [.35, 220, 560, 30, 330], [.6, 860, 600, 30, 330], [.95, 300, 1200, 28, 300], [1.2, 800, 1190, 28, 300], [1.7, 540, 540, 34, 380]];
  L.forEach(([d, x, y, n, r], i) => { cSparks(x, y, t0 + d, t, i % 3 === 1 ? CL.green : i % 3 === 2 ? CL.red : CL.gold, n, r, 11 + i); cRing(x, y, t0 + d, t, i % 3 === 1 ? CL.green : CL.gold, r * .6); });
  if (t > E.q) for (let i = 0; i < 4; i++) cSparks([200, 880, 300, 780][i], [620, 560, 1240, 1220][i], E.q + .5 + i * .75, t, [CL.gold, CL.green, CL.red, CL.gold][i], 26, 280, 31 + i);
}
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .1, E.q + .35));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask; ctx.translate(0, -60 * ask);
    if (ask < 1) { ops(t); for (let n = 10; n >= 1; n--) tile(t, n); results(t); }
    ctx.restore();
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask;
      cText('10  9  8  7  6  5  4  3  2  1', 540, 680, { size: 62, color: CL.gold, weight: '800' });
      cText('+   −   ×   ( )', 540, 790, { size: 56, color: CL.gray, weight: '700' });
      const p = 1 + .05 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 990); ctx.scale(p, p); cText('= 2028?', 0, 0, { size: 200, color: CL.white, weight: '800', glow: CL.gold, glowBlur: 28 }); ctx.restore();
      ctx.restore();
    }
    fireworks(t);
  }, 900, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1330, () => cPill('YOUR SOLUTION?', 0, 0, 640, 100, CL.gold, 48), .45);
  if (ask < .5) cHook(t, [[{ s: '10, 9, 8 ... 1' }], [{ s: 'makes ' }, { s: '2027', c: CL.gold }, { s: '!' }]], .05, { size: 84, y: 235 });
  else cHook(t, [[{ s: 'HAPPY NEW YEAR!', c: CL.gold }], [{ s: 'Can you make 2028?' }]], E.q + .1, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1560, size: 84 });
  cWatermark();
}
