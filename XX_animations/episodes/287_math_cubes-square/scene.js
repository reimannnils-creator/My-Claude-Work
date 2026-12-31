// Episode 287 (clean look): 1^3 + 2^3 + 3^3 + 4^3 = (1+2+3+4)^2. The 100 dots of the four cubes fly into a 10 x 10 square.
const E = TL.events;
const caps = cBuildCaps([{ cue: 'n0', text: "Add up cubes: one cubed, two cubed, three cubed, four cubed. They fit into one perfect square! Ten by ten. And ten is one plus two plus three plus four." }, { cue: 'n1', text: "What do you get up to ten cubed? Comment your answer!" }], 3, 16);
const COL = ['#FFC531', '#5CE08A', '#FF6154', '#5AA9FF'];
const GS = 74, SX = 540 - 4.5 * GS, SY = 560;
const HOME = [[250, 560], [760, 540], [290, 1010], [740, 1060]];
const DOTS = [];
{ let T = 0; for (let k = 1; k <= 4; k++) {                      // cube k: k layers of k x k; target: the k-th L-shaped border
  const cells = []; for (let y = 0; y < T + k; y++) for (let x = 0; x < T + k; x++) if (x >= T || y >= T) cells.push([x, y]);
  let i = 0; for (let l = 0; l < k; l++) for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { const u = 46; DOTS.push({ k, i: i, hx: HOME[k - 1][0] + (x - (k - 1) / 2) * u + (l - (k - 1) / 2) * 24, hy: HOME[k - 1][1] + (y - (k - 1) / 2) * u - (l - (k - 1) / 2) * 24, l, tx: SX + cells[i][0] * GS, ty: SY + cells[i][1] * GS }); i++; }
  T += k; } }
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .1, E.q + .35));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .85;
    for (const d of [...DOTS].sort((a, b) => a.k - b.k || a.l - b.l)) {
      const a = ease.outBack(prog(t, E.c[d.k - 1] + d.i * .006, E.c[d.k - 1] + .3 + d.i * .006)); if (a <= 0) continue;
      const u0 = E.fit + (d.k - 1) * .35 + d.i * .008, u = ease.inOut(prog(t, u0, u0 + .7));
      const x = lerp(d.hx, d.tx, u), y = lerp(d.hy + Math.sin(t * 3 + d.k) * 8, d.ty, u) - Math.sin(Math.PI * u) * 90;
      cRect(x - lerp(19, 33, u) * a, y - lerp(19, 33, u) * a, lerp(38, 66, u) * a, lerp(38, 66, u) * a, 8, COL[d.k - 1], '#000', 3);
    }
    for (let k = 0; k < 4; k++) { const a = prog(t, E.c[k], E.c[k] + .3) * (1 - prog(t, E.fit, E.fit + .3)); if (a > 0) cText((k + 1) + '³ = ' + (k + 1) ** 3, HOME[k][0], HOME[k][1] + 170, { size: 56, weight: '800', color: COL[k], alpha: a }); }
    if (t >= E.ten) { const a = ease.outBack(prog(t, E.ten, E.ten + .35)); cText('10', 540, SY - 90, { size: 90 * a, weight: '800', color: CL.white }); cText('10', SX - 100, SY + 4.5 * GS, { size: 90 * a, weight: '800', color: CL.white }); cRing(540, SY + 4.5 * GS, E.ten, t, CL.white, 560); }
    if (t >= E.sum) { const a = ease.outBack(prog(t, E.sum, E.sum + .4)); cText('1 + 2 + 3 + 4 = 10', 540, 1420, { size: 76 * a, weight: '800', color: CL.gold }); cSparks(540, 1420, E.sum + .2, t, CL.gold, 30, 420, 3); }
    else if (t >= E.fit + 1.6) cText('100', 540, 1420, { size: 130, weight: '800' });
    ctx.restore();
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const k = 1 + .04 * Math.sin(t * 5); ctx.translate(540, 900); ctx.scale(k, k);
      cText('1³ + 2³ + 3³', 0, -190, { size: 115, weight: '800' }); cText('+ ... + 10³', 0, -30, { size: 115, weight: '800' }); cText('= ?', 0, 210, { size: 250, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    }
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: 'Cubes make a ' }, { s: 'square?', c: CL.gold }], [{ s: 'Watch this' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: 'Up to ' }, { s: '10³', c: CL.gold }, { s: '?' }], [{ s: 'Comment your answer!' }]], E.q + .05, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1600, size: 82 });
  cWatermark();
}
