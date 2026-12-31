// Episode 257 (clean look): 9 presents can be opened in 9! = 362,880 orders (one per night: almost 1,000 years); 12! = 479,001,600. Voice storm.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'm0', text: 'Nine presents under the tree. In how many different orders can you open them?' },
  { cue: 'm1', text: 'Nine choices first, times eight, times seven, all the way down: three hundred sixty-two thousand orders!' },
  { cue: 'm2', text: 'One new order every night would take almost a thousand years!' },
  { cue: 'm3', text: "With just twelve presents, it's four hundred seventy-nine million. How many presents did you get?" },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const fmt = n => Math.round(n).toLocaleString('en-US');
const COL = [[CL.gold, CL.white], [CL.green, CL.white], [CL.red, CL.white], [CL.white, CL.gold], [CL.gray, CL.white], [CL.gold, CL.red], [CL.green, CL.gold], [CL.red, CL.gold], [CL.white, CL.green]];
function present(x, y, s, i, k = 1, num = true) {      // a wrapped present, s = width
  const [body, rib] = COL[i % COL.length];
  ctx.save(); ctx.globalAlpha *= k;
  ctx.fillStyle = body; roundRect(x - s / 2, y - s * .32, s, s * .82, s * .07); ctx.fill();
  ctx.fillStyle = body; roundRect(x - s * .56, y - s * .46, s * 1.12, s * .2, s * .05); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x - s / 2, y - s * .27, s, s * .06);
  ctx.fillStyle = rib; ctx.fillRect(x - s * .08, y - s * .46, s * .16, s * .96);
  ctx.strokeStyle = rib; ctx.lineWidth = s * .08; ctx.lineCap = 'round';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + d * s * .15, y - s * .56, s * .14, s * .09, d * .5, 0, 7); ctx.stroke(); }
  ctx.restore();
  if (num) { ctx.save(); ctx.globalAlpha *= k; ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.beginPath(); ctx.arc(x, y + s * .12, s * .2, 0, 7); ctx.fill(); cText(String(i + 1), x, y + s * .13, { size: s * .26, weight: '800' }); ctx.restore(); }
}
const grid = j => [330 + (j % 3) * 210, 700 + Math.floor(j / 3) * 210];
function order(n) { const a = [0, 1, 2, 3, 4, 5, 6, 7, 8], r = rng(100 + n); for (let i = 8; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return n === 0 ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : a; }
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.s2) {                                          // A: nine presents keep swapping places
      const step = .55, n = t < E.shuf ? 0 : 1 + Math.floor((t - E.shuf) / step), u = t < E.shuf ? 1 : ease.inOut(prog((t - E.shuf) % step, 0, .34));
      const prev = order(Math.max(0, n - 1)), cur = order(n);
      for (let i = 0; i < 9; i++) { const [x0, y0] = grid(prev.indexOf(i)), [x1, y1] = grid(cur.indexOf(i)), k = ease.outBack(prog(t, .05 + i * .06, .45 + i * .06)); present(lerp(x0, x1, u), lerp(y0, y1, u) + (1 - k) * -500 - Math.sin(Math.PI * u) * 40 * (x0 !== x1 || y0 !== y1), 160, i, Math.min(1, k * 2)); }
      if (t >= E.shuf) cText('order #' + fmt(n + 1), 540, 1330, { size: 60, color: CL.gray, weight: '700' });
    } else if (t < E.s3) {                                   // B: nine slots fill up, the product counts
      const d = (E.s2b - E.s2) / 9; let prod = 1, shown = 0; const terms = [];
      for (let i = 0; i < 9; i++) { const t0 = E.s2 + .1 + i * d; const x = 540 + (i - 4) * 108, k = show(t, t0, .25); ctx.save(); ctx.strokeStyle = CL.dim; ctx.lineWidth = 5; roundRect(x - 48, 1000, 96, 110, 14); ctx.stroke(); ctx.restore(); if (t >= t0) { present(x, 1060, 74, i, k, false); cText(String(9 - i), x, 920, { size: 78, weight: '800', color: i === 0 ? CL.gold : CL.white, alpha: k }); if (i < 8) cText('×', x + 54, 920, { size: 40, color: CL.gray, alpha: k }); prod *= 9 - i; shown = i + 1; } }
      cText(shown ? fmt(prod) : '', 540, 650, { size: 170, weight: '800', color: shown >= 9 ? CL.gold : CL.white, glow: shown >= 9 ? CL.gold : null, glowBlur: 26 });
      cText('different orders', 540, 790, { size: 54, color: CL.gray, weight: '700', alpha: show(t, E.s2 + .4) });
      if (shown >= 9) { cSparks(540, 650, E.s2 + .1 + 8 * d, t, CL.gold, 30, 420, 3); cRing(540, 650, E.s2 + .1 + 8 * d, t, CL.gold, 440); }
      cText('9!', 540, 1240, { size: 130, weight: '800', color: CL.green, alpha: show(t, E.s2b + .1) });
    } else if (t < E.s4) {                                   // C: one order per night
      const k = ease.in(prog(t, E.s3 + .3, E.s3end - .2)), days = 1 + 362879 * k;
      cText('NIGHT', 540, 520, { size: 52, color: CL.gray, weight: '800' }); cText(fmt(days), 540, 640, { size: 150, weight: '800', color: CL.white });
      cRect(140, 760, 800, 34, 17, CL.faint, null); cRect(140, 760, Math.max(34, 800 * k), 34, 17, CL.gold, null);
      cText('YEARS', 540, 900, { size: 52, color: CL.gray, weight: '800' }); cText(fmt(days / 365.25), 540, 1050, { size: 240, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 28 });
      for (let i = 0; i < 9; i++) present(540 + (i - 4) * 100, 1270 + Math.sin(t * 9 + i) * 10 * (1 - k), 72, order(Math.floor(t * 9))[i], 1, false);
      cSparks(540, 1050, E.s3end - .2, t, CL.gold, 30, 420, 5);
    } else {                                                 // D: twelve presents
      const k = ease.inOut(prog(t, E.s4 + .2, E.big));
      for (let i = 0; i < 12; i++) { const a = show(t, E.s4 + i * .05, .25); present(190 + (i % 6) * 140, 560 + Math.floor(i / 6) * 150, 105, i, a, false); }
      cText('12! =', 540, 900, { size: 80, weight: '800', color: CL.gray });
      cText(fmt(lerp(362880, 479001600, k)), 540, 1040, { size: 150, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 26 });
      cText('orders', 540, 1160, { size: 54, color: CL.gray, weight: '700' });
      cSparks(540, 1040, E.big, t, CL.gold, 34, 460, 9); cRing(540, 1040, E.big, t, CL.gold, 480);
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1400, () => cPill('HOW MANY PRESENTS?', 0, 0, 760, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: '9 ', c: CL.gold }, { s: 'presents. How many ' }], [{ s: 'ways ', c: CL.gold }, { s: 'to open them?' }]], .05, { size: 68, y: 240 });
  cDrawCaps(caps, t, { y: 1580, size: 96 });
  cWatermark();
}
