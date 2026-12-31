// Episode 142 (clean look) - the first n odd numbers add up to n squared. Dots fly out of the formula into L-shaped layers that wrap the square:
// 1, 1+3 = 4 (2x2), +5 = 9 (3x3), +7 = 16 (4x4), +9 = 25 (5x5), then the grid shrinks to 10x10 = 100. Colours: white, gold, green = "it is a square".
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'a0', text: 'Add up the odd numbers. What do you get?' },
  { cue: 'a1', text: 'One plus three is four.' },
  { cue: 'a2', text: 'Plus five is nine.' },
  { cue: 'a3', text: 'Plus seven is sixteen. Squares, every time!' },
  { cue: 'a4', text: 'Each odd number wraps a new layer around the square.' },
  { cue: 'a5', text: 'Five layers make five times five. Twenty-five.' },
  { cue: 'a6', text: 'So ten odd numbers add up to exactly one hundred.' },
  { cue: 'a7', text: 'Did you know that? Comment below!' },
], 3, 14);
const LT = [E.l1, E.l2, E.l3, E.l4, E.l5, E.l6, E.l7, E.l8, E.l9, E.l10];          // time each layer starts to appear
const SUMS = [[E.s2, 4, 2], [E.s3, 9, 3], [E.s4, 16, 4], [E.l5 + 1.1, 25, 5], [E.l6 + .3, 36, 6], [E.l7 + .3, 49, 7], [E.l8 + .3, 64, 8], [E.l9 + .3, 81, 9], [E.l10 + .3, 100, 10]];   // [time, value, layers]
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const CX = 540, CY = 1010;
const geom = t => { const u = ease.inOut(prog(t, E.big, E.big + .9)); return { N: lerp(5, 10, u), sp: lerp(104, 52, u) }; };
const cellPos = (i, j, g) => [CX + (i - (g.N + 1) / 2) * g.sp, CY + (j - (g.N + 1) / 2) * g.sp];
function layerCells(k) { const c = []; for (let m = 1; m <= k; m++) c.push([m, k]); for (let m = k - 1; m >= 1; m--) c.push([k, m]); return c; }   // bottom row left->right, then the right column upwards
const layersShown = t => LT.filter(x => t >= x).length;
// ------------------------------------------------------------------ HUD: the formula and the running result
function hud(t) {
  const k = layersShown(t);
  const odds = Array.from({ length: Math.max(k, 1) }, (_, i) => 2 * i + 1);
  let runs;
  if (k <= 5) { runs = []; odds.forEach((o, i) => { if (i) runs.push({ s: ' + ', c: CL.gray }); runs.push({ s: String(o), c: i === odds.length - 1 && k > 0 ? CL.gold : null }); }); if (k < 5) runs.push({ s: ' + …', c: CL.gray }); }
  else runs = [{ s: '1 + 3 + 5 + … + ', c: CL.white }, { s: String(2 * k - 1), c: CL.gold }];
  ctx.save(); ctx.globalAlpha *= show(t, E.l1 - .2, .4);
  cRuns(runs, 540, 535, k <= 5 ? 76 : 70);
  // result row
  let val = '1', lay = 1, t0v = E.l1;
  for (const [ts, v, l] of SUMS) if (t >= ts) { val = String(v); lay = l; t0v = ts; }
  const pending = k > lay && k >= 2 && t < E.l6;
  const pulse = 1 + .22 * (1 - prog(t, t0v, t0v + .35)), txt = pending ? '?' : val;
  ctx.save(); ctx.translate(540, 655); ctx.scale(pulse, pulse);
  cRuns([{ s: '= ', c: CL.gray }, { s: txt, c: t >= E.form ? CL.green : CL.gold }], 0, 0, 124);
  ctx.restore();
  ctx.restore();
}
// ------------------------------------------------------------------ the dot square
function dots(t) {
  const g = geom(t);
  for (let k = 1; k <= 10; k++) {
    const t0 = LT[k - 1]; if (t < t0) continue;
    const cells = layerCells(k), col = k % 2 ? CL.gold : CL.white, stag = k <= 5 ? .06 : .035;
    cells.forEach(([i, j], idx) => {
      const ts = t0 + idx * stag, u = prog(t, ts, ts + .55); if (u <= 0) return;
      const [px, py] = cellPos(i, j, g), e = ease.out(u);
      const sx = 540 + (idx - (cells.length - 1) / 2) * 14, sy = 560;                 // the dots start in the formula
      const x = lerp(sx, px, e), y = lerp(sy, py, e) - Math.sin(Math.PI * u) * (k <= 5 ? 70 : 40);
      const hl = t >= E.hl + (k - 1) * .4 && t < E.hl + k * .4 && k <= 5;                      // a green sweep through the five layers while he says "five layers"
      cDot(x, y, g.sp * .3 * (.45 + .55 * ease.outBack(clamp(u * 1.3))) * (hl ? 1.18 : 1), hl ? CL.green : col, 1, k <= 5 || t < E.big);
    });
  }
}
function outline(t) {
  const g = geom(t), marks = [[4, E.sq, E.l5, '4 × 4'], [5, E.s5, E.big + .5, '5 × 5'], [10, E.form, 1e9, '10 × 10']];
  for (const [k, ta, tb, label] of marks) {
    if (t < ta || t >= tb) continue;
    const a = show(t, ta, .35) * (1 - (tb < 1e8 ? prog(t, tb - .3, tb) : 0)), [x0, y0] = cellPos(1, 1, g), [x1, y1] = cellPos(k, k, g), pad = g.sp * .55;
    ctx.save(); ctx.globalAlpha *= a;
    cRect(x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad, 18, null, CL.green, 5);
    cText(label, 900, 655, { size: 54, color: CL.green, align: 'right' });
    ctx.restore();
    if (t < ta + .9) cRing(CX, CY, ta, t, CL.green, 260);
  }
}
function finale(t) {
  if (t >= E.form) {
    withPop(t, E.form, 540, 1318, () => cRuns([{ s: 'n odd numbers = ' }, { s: 'n²', c: CL.gold }], 0, 0, 64), .5);
    cSparks(CX, CY, E.form, t, CL.green, 24, 380, 3);
  }
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => { hud(t); dots(t); outline(t); finale(t); }, 960, .04);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('DID YOU KNOW?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Add up the' }], [{ s: 'odd numbers', c: CL.gold }]], .1, { size: 84 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
