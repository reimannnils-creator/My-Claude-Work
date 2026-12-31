// Episode 266 (clean look): only 2027 and 2029 are prime in 2020-2029; question: next prime year (2039).
const E = TL.events;
const X0 = 'Only two years in the twenty twenties are prime! Cross out all even years. Twenty twenty-one is forty-three times forty-seven. Twenty twenty-three is seven times seventeen squared. Twenty twenty-five is forty-five squared. Left over: twenty twenty-seven and twenty twenty-nine!';
const X1 = 'So what is the next prime year after twenty twenty-nine? Comment it!';
const caps = cBuildCaps([{ cue: 'x0', text: X0 }, { cue: 'x1', text: X1 }], 3, 16);
const YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029];
const pos = i => [i < 5 ? 300 : 780, 540 + (i % 5) * 168];
const WHY = { 2021: ['43 × 47', 'f21'], 2023: ['7 × 17²', 'f23'], 2025: ['45 × 45', 'f25'] };
function card(t, y, i) {
  const [cx, cy] = pos(i), even = y % 2 === 0, prime = y === 2027 || y === 2029;
  const tIn = .08 + i * .05, a = ease.outBack(prog(t, tIn, tIn + .35)); if (a <= 0) return;
  const tOut = even ? E.even + (i >> 1) * .12 : WHY[y] ? E[WHY[y][1]] : null;
  const out = tOut === null ? 0 : ease.inOut(prog(t, tOut, tOut + .35));
  const tw = E.left + (y === 2029 ? E.gap : 0), win = prime && t > tw ? ease.outBack(prog(t, tw, tw + .4)) : 0;
  const pulse = prime && win > 0 ? 1 + .035 * Math.sin(t * 7 + i) : 1;
  ctx.save(); ctx.translate(cx, cy + (1 - a) * 60); ctx.scale(a * (1 + .12 * win) * pulse, a * (1 + .12 * win) * pulse);
  cRect(-200, -68, 400, 136, 30, win > 0 ? 'rgba(255,197,49,' + .16 * win + ')' : '#0e0e10', win > 0 ? CL.gold : out > 0 ? '#2a2a2e' : '#4a4a50', win > 0 ? 7 : 4);
  const shift = WHY[y] ? -46 * out : 0;
  cText(String(y), 0 + (WHY[y] ? -92 * out : 0), 2, { size: 74 - (WHY[y] ? 20 * out : 0), color: win > 0 ? CL.gold : out > .5 ? '#6a6a70' : CL.white, weight: '800', glow: win > 0 ? CL.gold : null, glowBlur: 22 });
  if (out > 0) {
    cLine(-150 + (WHY[y] ? 0 : 0), 4, -150 + (WHY[y] ? 118 : 300) * out, -2, CL.red, 8, 1);
    if (WHY[y]) cText(WHY[y][0], 78, 4, { size: 50, color: CL.red, weight: '800', alpha: out });
    else cText('÷2', 150, 2, { size: 40, color: CL.red, weight: '800', alpha: out });
  }
  ctx.restore();
  if (win > 0) { cSparks(cx, cy, E.left + (y === 2029 ? E.gap : 0) + .1, t, CL.gold, 18, 300, i); cRing(cx, cy, E.left + (y === 2029 ? E.gap : 0) + .1, t, CL.gold, 230); }
}
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .15, E.q + .3));
  cCam(t, () => {
    ctx.save(); ctx.translate(0, -40 * ask); ctx.globalAlpha = 1 - .93 * ask;
    YEARS.forEach((y, i) => card(t, y, i));
    ctx.restore();
    if (t >= E.twins && ask < 1) withPop(t, E.twins, 540, 1405, () => cPill('PRIME TWINS!', 0, 0, 560, 100, CL.green, 52, 1 - ask), .35);
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask;
      cText('2027 · 2029 ·', 540, 700, { size: 92, color: CL.gold, weight: '800' });
      const p = 1 + .07 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 930); ctx.scale(p, p); cText('20??', 0, 0, { size: 250, color: CL.white, weight: '800', glow: CL.gold, glowBlur: 30 }); ctx.restore();
      cText('next prime year?', 540, 1140, { size: 66, color: CL.white, weight: '700' });
      ctx.restore();
    }
  }, 900, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1350, () => cPill('YOUR YEAR?', 0, 0, 560, 100, CL.gold, 48), .45);
  cHook(t, [[{ s: 'Only ' }, { s: '2', c: CL.gold }, { s: ' prime years' }], [{ s: 'in the 2020s!' }]], .05, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1580, size: 84 });
  cWatermark();
}
