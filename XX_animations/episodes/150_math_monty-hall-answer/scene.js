// Episode 150 (clean look, series YOU DECIDE / Math answer to 144) - Monty Hall solved: three equally likely cases (car behind door 1, 2 or 3), you always pick door 1,
// the host opens a goat door: staying wins in 1 of 3 cases, switching in 2 of 3. Pure function of t.
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'a1', text: "Yesterday's question: stay, or switch? The answer: always switch!" },
  { cue: 'a2', text: 'Say the car is behind door one. Staying wins.' },
  { cue: 'a3', text: 'Say it is behind door two. The host opens door three. Switching wins.' },
  { cue: 'a4', text: 'Behind door three? He opens door two. Switching wins again.' },
  { cue: 'a5', text: 'Staying wins one time in three. Switching wins two times in three! Did you pick right? Comment below!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const DXS = [190, 390, 590], DW = 180, DH = 220, RY = [570, 830, 1090];
function car(x, y, s, a = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha *= a;
  ctx.fillStyle = CL.gold; roundRect(-80, -8, 160, 42, 14); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-50, -8); ctx.lineTo(-30, -42); ctx.lineTo(34, -42); ctx.lineTo(58, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.beginPath(); ctx.moveTo(-40, -12); ctx.lineTo(-25, -35); ctx.lineTo(-3, -35); ctx.lineTo(-3, -12); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(6, -12); ctx.lineTo(6, -35); ctx.lineTo(30, -35); ctx.lineTo(48, -12); ctx.closePath(); ctx.fill();
  for (const wx of [-46, 46]) { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(wx, 36, 18, 0, 7); ctx.fill(); ctx.strokeStyle = CL.white; ctx.lineWidth = 5; ctx.stroke(); }
  ctx.restore();
}
function goat(x, y, s, a = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha *= a;
  ctx.strokeStyle = '#a9a9ad'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 26, -42); ctx.quadraticCurveTo(d * 58, -92, d * 18, -96); ctx.stroke(); }
  ctx.fillStyle = CL.white;
  for (const d of [-1, 1]) { ctx.save(); ctx.translate(d * 52, -4); ctx.rotate(d * .5); ctx.beginPath(); ctx.ellipse(0, 0, 26, 11, 0, 0, 7); ctx.fill(); ctx.restore(); }
  ctx.beginPath(); ctx.ellipse(0, 0, 46, 56, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#d6d6da'; ctx.beginPath(); ctx.ellipse(0, 28, 24, 17, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#000'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 18, -10, 6.5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(d * 8, 28, 3.2, 0, 7); ctx.fill(); }
  ctx.fillStyle = CL.white; ctx.beginPath(); ctx.moveTo(-9, 42); ctx.lineTo(9, 42); ctx.lineTo(0, 78); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// the three cases: carAt = door with the car, host = door the host opens, win = which strategy wins
const ROWS = [
  { carAt: 0, host: 2, r: E.rA, h: E.hA, v: E.vA, win: 'STAY', col: CL.white },
  { carAt: 1, host: 2, r: E.rB, h: E.hB, v: E.vB, win: 'SWITCH', col: CL.green },
  { carAt: 2, host: 1, r: E.rC, h: E.hC, v: E.vC, win: 'SWITCH', col: CL.green },
];
function row(t, R, k) {
  if (t < R.r) return;
  const y = RY[k];
  for (let i = 0; i < 3; i++) {
    const ap = ease.outBack(prog(t, R.r + i * .1, R.r + .35 + i * .1)); if (ap <= 0) continue;
    const cx = DXS[i], isCar = i === R.carAt, hostOpen = i === R.host && t >= R.h, picked = i === 0;
    const col = picked ? CL.gold : (hostOpen ? CL.red : CL.dim);
    ctx.save(); ctx.translate(cx, y); ctx.scale(ap, ap); ctx.translate(-cx, -y);
    cRect(cx - DW / 2, y - DH / 2, DW, DH, 16, '#0c0c0e', col, picked || hostOpen ? 6 : 4);
    if (isCar) car(cx, y + 8, .9); else goat(cx, y + 12, .75);
    cMono(String(i + 1), cx - DW / 2 + 22, y - DH / 2 + 24, { size: 30, color: picked ? CL.gold : CL.gray, align: 'left' });
    ctx.restore();
  }
  if (t >= R.h) { const a = show(t, R.h, .3) * .9; ctx.save(); ctx.globalAlpha *= a; cText('HOST OPENS ' + (R.host + 1), DXS[R.host], y + DH / 2 + 26, { size: 28, color: CL.red, weight: '800' }); ctx.restore(); }
  if (t >= R.v) {
    const a = ease.outBack(prog(t, R.v, R.v + .4)), x = 865; ctx.save(); ctx.translate(x, y); ctx.scale(clamp(a, 0, 1.1), clamp(a, 0, 1.1)); ctx.translate(-x, -y);
    cRect(x - 150, y - 45, 300, 90, 45, 'rgba(0,0,0,.8)', R.col, 6); cText(R.win + ' WINS', x, y + 3, { size: 40, color: R.col, weight: '800' }); ctx.restore();
    cRing(DXS[R.carAt], y, R.v, t, R.col, 130); cSparks(x, y, R.v, t, R.col, 12, 150, 3 + k);
  }
}
function tally(t) {
  const a = show(t, E.tA - .2, .4); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  cText('CHANCE TO WIN', 540, 1300, { size: 36, color: CL.gray, weight: '700' });
  const bar = (label, y, frac, t0, col, txt) => {
    const g = ease.out(prog(t, t0, t0 + .8)), w = 640 * frac * g;
    cText(label, 100, y, { size: 44, color: col, align: 'left', weight: '800' }); cRect(330, y - 30, w, 60, 14, col, null);
    cMono(g > .5 ? txt : '', 330 + w + 20, y, { size: 54, color: col, align: 'left' });
  };
  bar('STAY', 1395, 1 / 3, E.tA, CL.white, '1/3'); bar('SWITCH', 1495, 2 / 3, E.tB, CL.green, '2/3');
  ctx.restore();
  if (t >= E.tB) { cRing(330 + 640 * 2 / 3, 1495, E.tB + .5, t, CL.green, 160); cSparks(330 + 640 * 2 / 3, 1495, E.tB + .5, t, CL.green, 14, 200, 9); }
}
function draw(t) {
  cBg(t); cSeries();
  ixcBack(t, .25, E.back1, { line1: 'YESTERDAY', value: 'STAY OR SWITCH?', y: 175 });
  cHook(t, [[{ s: 'Always ' }, { s: 'switch!', c: CL.gold }]], .3, { size: 104, y: 345 });
  cCam(t, () => { ROWS.forEach((R, k) => row(t, R, k)); tally(t); }, 1000, .025);
  cDrawCaps(caps, t, { y: 1700, size: 100 });
  cWatermark();
}
