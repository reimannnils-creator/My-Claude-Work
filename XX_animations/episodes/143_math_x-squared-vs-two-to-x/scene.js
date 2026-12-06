// Episode 143 (clean look) - x^2 versus 2^x: one row of two growing bars per step x = 1..5 (white = x^2, gold = 2^x): 1 < 2, 4 = 4 (tie), 9 > 8, 16 = 16 (tie), 25 < 32 and 2^x wins from then on.
// The curves cross twice (at x = 2 and x = 4). Colours: white = x^2, gold = 2^x, green = tie.
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'b0', text: 'Which grows faster: x squared, or two to the x?' },
  { cue: 'b2', text: 'At one: one versus two. Two to the x leads.' },
  { cue: 'b3', text: 'At two: four and four. A tie!' },
  { cue: 'b4', text: 'At three: nine versus eight. Now x squared wins!' },
  { cue: 'b5', text: 'At four: sixteen and sixteen. Another tie!' },
  { cue: 'b6', text: 'At five: twenty-five versus thirty-two. Two to the x wins forever.' },
  { cue: 'b7', text: 'They cross twice! Did you know that? Comment below!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const ROWS = [
  { x: 1, a: 1, b: 2, r: E.r1, v: E.v1, sym: '<' }, { x: 2, a: 4, b: 4, r: E.r2, v: E.v2, sym: '=' }, { x: 3, a: 9, b: 8, r: E.r3, v: E.v3, sym: '>' },
  { x: 4, a: 16, b: 16, r: E.r4, v: E.v4, sym: '=' }, { x: 5, a: 25, b: 32, r: E.r5, v: E.v5, sym: '<' },
];
const X0 = 215, UN = 20, RY = k => 790 + (k - 1) * 124;                 // bars start at x 215, 21 px per unit; row y
// superscript helpers: base + raised exponent, drawn from a left edge
const pwW = (base, exp, size) => measure(base, size, 'bold', CFONT) + measure(exp, size * .62, 'bold', CFONT) + 3;
function pw(base, exp, xl, y, size, cb, ce, a = 1) {
  const wb = measure(base, size, 'bold', CFONT);
  text(base, xl, y, { size, font: CFONT, color: cb, align: 'left', alpha: a });
  text(exp, xl + wb + 3, y - size * .36, { size: size * .62, font: CFONT, color: ce || cb, align: 'left', alpha: a });
  return pwW(base, exp, size);
}
const val = (t, row, which) => Math.round(cCount(t, row.r, row.r + .8, 0, which === 'a' ? row.a : row.b));
// ------------------------------------------------------------------ the two contenders (before the first step)
function contenders(t) {
  const a = show(t, .4, .5) * (1 - show(t, E.r1 - .25, .35)); if (a <= 0) return;
  const bob = Math.sin(t * 2.2) * 8;
  ctx.save(); ctx.globalAlpha *= a;
  withPop(t, .45, 300, 700 + bob, () => { const w = pwW('x', '2', 190); pw('x', '2', -w / 2, 0, 190, CL.white, CL.white); }, .6);
  withPop(t, 1.1, 780, 700 - bob, () => { const w = pwW('2', 'x', 190); pw('2', 'x', -w / 2, 0, 190, CL.gold, CL.gold); }, .6);
  withPop(t, 1.7, 540, 700, () => cText('VS', 0, 0, { size: 58, color: CL.gray }), .4);
  ctx.restore();
}
// ------------------------------------------------------------------ HUD: the current comparison
function hud(t) {
  let cur = null; for (const r of ROWS) if (t >= r.r) cur = r;
  if (!cur) return;
  const verdict = t >= cur.v, k = ease.outBack(prog(t, cur.v, cur.v + .35));
  ctx.save(); ctx.globalAlpha *= show(t, cur.r - .1, .3);
  // label  x = k
  cText('x = ' + cur.x, 540, 520, { size: 54, color: CL.gray });
  cMono(String(val(t, cur, 'a')), 300, 640, { size: 124, color: CL.white }); cMono(String(val(t, cur, 'b')), 780, 640, { size: 124, color: CL.gold });
  ctx.save(); ctx.translate(540, 640); const sc = verdict ? .7 + .3 * clamp(k) : 1; ctx.scale(sc, sc);
  cMono(verdict ? cur.sym : '?', 0, 0, { size: 124, color: !verdict ? CL.dim : (cur.sym === '=' ? CL.green : CL.gray) });
  ctx.restore();
  ctx.restore();
}
// ------------------------------------------------------------------ the bar rows
function rows(t) {
  const lab = show(t, E.r1 - .5, .5);
  ROWS.forEach((R, i) => {
    const y = RY(R.x), g = ease.out(prog(t, R.r, R.r + .8)), tie = R.sym === '=', ver = t >= R.v, vk = show(t, R.v, .4);
    ctx.save(); ctx.globalAlpha *= clamp(lab * 1.5);
    cText('x = ' + R.x, 50, y, { size: 44, color: t >= R.r ? CL.gray : CL.dim, align: 'left' });
    ctx.restore();
    if (t < R.r) return;
    // the two bars
    const wa = R.a * UN * g, wb = R.b * UN * g;
    cRect(X0, y - 58, wa, 52, 9, CL.white, null); cRect(X0, y + 6, wb, 52, 9, CL.gold, null);
    cMono(String(val(t, R, 'a')), X0 + wa + 16, y - 32, { size: 44, color: CL.white, align: 'left' }); cMono(String(val(t, R, 'b')), X0 + wb + 16, y + 32, { size: 44, color: CL.gold, align: 'left' });
    if (ver) {
      if (tie) {
        ctx.save(); ctx.globalAlpha *= vk; cRect(30, y - 66, W - 60, 132, 22, null, CL.green, 5); ctx.restore();
        cRing(X0 + R.a * UN, y, R.v, t, CL.green, 150); cSparks(X0 + R.a * UN, y, R.v, t, CL.green, 14, 200, R.x);
        ctx.save(); ctx.globalAlpha *= vk; cText('TIE', 1030, y, { size: 48, color: CL.green, align: 'right' }); ctx.restore();
      } else {
        if (R.x === 5) return;                                           // row 5 has the long gold bar and its own 'wins forever' line
        const winA = R.a > R.b, col = winA ? CL.white : CL.gold, wl = 'wins', ww = measure(' ' + wl, 36, 'bold', CFONT), bw = winA ? pwW('x', '2', 46) : pwW('2', 'x', 46), xr = 1030;
        ctx.save(); ctx.globalAlpha *= vk; text(' ' + wl, xr - ww, y, { size: 36, font: CFONT, color: CL.gray, align: 'left' });
        if (winA) pw('x', '2', xr - ww - bw, y, 46, col, col); else pw('2', 'x', xr - ww - bw, y, 46, col, col);
        ctx.restore(); cSparks(xr - ww - bw / 2, y, R.v, t, col, 10, 150, R.x + 7);
      }
    }
  });
  // row 5: the gold bar keeps going - chevrons run to the right edge
  if (t >= E.forever) {
    const y = RY(5) + 32, a = show(t, E.forever, .3);
    for (let i = 0; i < 3; i++) { const ph = ((t - E.forever) * 1.4 + i / 3) % 1, x = 965 + ph * 100; ctx.save(); ctx.globalAlpha *= a * Math.sin(Math.PI * ph); cLine(x - 14, y - 22, x + 8, y, CL.gold, 8); cLine(x - 14, y + 22, x + 8, y, CL.gold, 8); ctx.restore(); }
    ctx.save(); ctx.globalAlpha *= a * (1 - prog(t, E.cross - .2, E.cross + .15)); const wA = pwW('2', 'x', 64); pw('2', 'x', 540 - (wA + measure(' wins forever', 64, 'bold', CFONT)) / 2, 1400, 64, CL.gold, CL.gold); text(' wins forever', 540 - (wA + measure(' wins forever', 64, 'bold', CFONT)) / 2 + wA, 1400, { size: 64, font: CFONT, color: CL.white, align: 'left' }); ctx.restore();
  }
}
// "they cross twice": the two tie rows light up together
function crossTwice(t) {
  if (t < E.cross) return;
  const a = show(t, E.cross, .4), pulse = .55 + .45 * Math.sin((t - E.cross) * 7);
  ctx.save(); ctx.globalAlpha *= a * (t >= E.forever ? clamp(1 - prog(t, E.cross, E.cross + .35)) : 1);
  for (const k of [2, 4]) cRect(24, RY(k) - 68, W - 48, 136, 24, null, CL.green, 8 * pulse + 3);
  ctx.restore();
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => { contenders(t); hud(t); rows(t); crossTwice(t); }, 960, .035);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1450, () => cPill('CROSS TWICE!', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Which grows faster?' }]], .1, { size: 84 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
