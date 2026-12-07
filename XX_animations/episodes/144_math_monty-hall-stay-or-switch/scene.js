// Episode 144 (clean look, series YOU DECIDE / Math cliffhanger) - Monty Hall, part 1: three doors, you pick door 1, the host (who knows the car) opens door 3 = goat.
// Question: stay or switch? Comment your pick, the answer follows in the next video (150). Pure function of t.
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'm1', text: 'Three doors. Behind one is a car. Behind the others, goats.' },
  { cue: 'm2', text: 'You pick door one. The host knows where the car is, and opens door three. A goat!' },
  { cue: 'm3', text: 'Now he asks: stay with door one, or switch to door two?' },
  { cue: 'm4', text: 'Comment your pick. The answer comes in the next video!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const DX = [200, 540, 880], DY = 790, DW = 270, DH = 400;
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
// one door: closed panel with its number; door 3 swings open at E.open and shows the goat
function door(t, i) {
  const ap = ease.outBack(prog(t, .35 + i * .14, .75 + i * .14)); if (ap <= 0) return;
  const cx = DX[i], k = i === 2 ? ease.inOut(prog(t, E.open, E.open + .55)) : 0, x0 = cx - DW / 2, y0 = DY - DH / 2;
  const picked = i === 0 && t >= E.pick, col = picked ? CL.gold : (i === 2 && k > .5 ? CL.red : CL.white);
  ctx.save(); ctx.translate(cx, DY); ctx.scale(ap, ap); ctx.translate(-cx, -DY);
  cRect(x0, y0, DW, DH, 20, '#0c0c0e', CL.dim, 5);
  if (i === 2 && k > 0) { const gp = ease.outBack(prog(t, E.open + .3, E.open + .8)); goat(cx, DY + 26 - Math.sin(Math.max(0, t - E.open - .5) * 7) * 5 * (t < E.open + 1.5 ? 1 : 0), 1.3 * gp); }
  const pw = DW * (1 - k);
  if (pw > 3) { cRect(x0, y0, pw, DH, 20, '#111113', col, 7); ctx.save(); ctx.globalAlpha *= 1 - k * 1.4; cMono(String(i + 1), x0 + pw / 2, DY - 6, { size: 150, color: col }); ctx.restore(); }
  else cRect(x0, y0, DW, DH, 20, null, col, 7);
  ctx.restore();
  if (picked) { const pu = .6 + .4 * Math.sin((t - E.pick) * 6); cRect(x0 - 14, y0 - 14, DW + 28, DH + 28, 30, null, CL.gold, 5 * pu + 2, clamp((t - E.pick) * 5)); }
  if (i === 2 && k > .9) cSparks(cx, DY, E.open + .3, t, CL.red, 12, 170, 3);
}
function legend(t) {
  const a = show(t, E.legCar - .1, .35), b = show(t, E.legGoat - .1, .35);
  car(290, 480, .62, a * ease.outBack(prog(t, E.legCar - .1, E.legCar + .3))); cMono('x1', 372, 480, { size: 52, color: CL.gold, align: 'left', alpha: a });
  goat(640, 467, .5, b * ease.outBack(prog(t, E.legGoat - .1, E.legGoat + .3))); goat(716, 467, .5, b * ease.outBack(prog(t, E.legGoat + .05, E.legGoat + .45))); cMono('x2', 778, 480, { size: 52, color: CL.white, align: 'left', alpha: b });
}
function tags(t) {
  const a = show(t, E.pick, .35) * (1 - prog(t, E.stay, E.stay + .2)); if (a > 0) cPill('YOUR PICK', DX[0], 1050, 290, 74, CL.gold, 38, a);
  const h = show(t, E.host, .35); if (h > 0) cPill('HOST KNOWS THE CAR', 705, 1050, 520, 74, CL.white, 36, h * (1 - prog(t, E.stay, E.stay + .2)));
  const s = show(t, E.stay, .35); if (s > 0) cPill('STAY', DX[0], 1050, 230, 74, CL.white, 40, s);
  const w = show(t, E.sw, .35); if (w > 0) cPill('SWITCH?', DX[1], 1050, 270, 74, CL.gold, 40, w);
  if (t >= E.sw) { const u = ease.inOut(prog(t, E.sw, E.sw + .5)), ax = lerp(DX[0] + 60, DX[1] - 60, u); ctx.save(); ctx.globalAlpha *= show(t, E.sw, .2); cLine(DX[0] + 60, 560, ax, 560, CL.gold, 7); if (u > .1) { cLine(ax - 18, 542, ax, 560, CL.gold, 7); cLine(ax - 18, 578, ax, 560, CL.gold, 7); } ctx.restore(); }
}
function draw(t) {
  cBg(t); cSeries();
  cHook(t, [[{ s: 'Stay or ' }, { s: 'switch?', c: CL.gold }]], .1, { size: 100, y: 250 });
  cText('THE MONTY HALL PROBLEM', 540, 348, { size: 36, color: CL.gray, weight: '700', alpha: show(t, .5, .5) });
  cCam(t, () => { legend(t); for (let i = 0; i < 3; i++) door(t, i); tags(t); }, 790, .03);
  ixcAsk(t, E.ask, { title: 'COMMENT YOUR PICK', opts: [{ l: 'STAY', c: CL.white }, { l: 'SWITCH', c: CL.gold }], hs: [E.hA, E.hB], foot: 'ANSWER IN THE NEXT VIDEO', footT: E.foot, y: 1150 });
  cDrawCaps(caps, t, { y: 1640, size: 100 });
  cWatermark();
}
