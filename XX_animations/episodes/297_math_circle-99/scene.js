// Episode 297: 8 dots in general position: 28 lines + 70 crossings + 1 = 99 pieces (checked by flood fill).
const E = TL.events;
const caps = cBuildCaps([{ cue: 'm0', text: "7 dots made 57 pieces. And 8 dots? Not 128! Count: 28 lines, plus 70 crossings, plus 1. 99 pieces!" }, { cue: 'm1', text: "Did you guess 99? Comment yes or no!" }], 3, 16);
const CX = 540, CY = 900, RAD = 390, SZ = 800, PAL = ['#FFC531', '#5CE08A', '#FF6154', '#5AA9FF', '#C58BFF', '#FF9F43', '#3DD6C6', '#FF7EB6'];
const P = [-75.8, -34.4, 15.2, 44.5, 113.8, 142.2, 192.2, 232.1].map(a => [CX + RAD * Math.cos(a * Math.PI / 180), CY + RAD * Math.sin(a * Math.PI / 180)]);
const LINES = []; for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) LINES.push([i, j]);
const CROSS = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) for (let c = b + 1; c < 8; c++) for (let d = c + 1; d < 8; d++) {
  const [p1, p3, p2, p4] = [P[a], P[b], P[c], P[d]], den = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]), u = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / den;
  CROSS.push([p1[0] + u * (p2[0] - p1[0]), p1[1] + u * (p2[1] - p1[1])]);
}
CROSS.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
let REG = null;
function build() {                                               // flood fill: every closed piece gets its own colour
  if (REG) return REG;
  const c = document.createElement('canvas'); c.width = c.height = SZ; const g = c.getContext('2d', { willReadFrequently: true }), Q = P.map(p => [p[0] - CX + SZ / 2, p[1] - CY + SZ / 2]);
  g.fillStyle = '#000'; g.fillRect(0, 0, SZ, SZ); g.beginPath(); g.arc(SZ / 2, SZ / 2, RAD, 0, 7); g.fillStyle = '#fff'; g.fill();
  g.strokeStyle = '#000'; g.lineWidth = 2.4; for (const [i, j] of LINES) { g.beginPath(); g.moveTo(...Q[i]); g.lineTo(...Q[j]); g.stroke(); }
  const d = g.getImageData(0, 0, SZ, SZ).data, lab = new Int32Array(SZ * SZ), regs = [];
  for (let s = 0; s < SZ * SZ; s++) {
    if (lab[s] || d[s * 4] < 128) continue; const q = [s], r = { px: [], x: 0, y: 0 }; lab[s] = 1;
    while (q.length) { const p = q.pop(); r.px.push(p); r.x += p % SZ; r.y += p / SZ | 0; for (const o of [p - 1, p + 1, p - SZ, p + SZ]) if (o >= 0 && o < SZ * SZ && !lab[o] && d[o * 4] >= 128) { lab[o] = 1; q.push(o); } }
    if (r.px.length > 8) { r.x /= r.px.length; r.y /= r.px.length; regs.push(r); }
  }
  regs.sort((a, b) => Math.atan2(a.y - SZ / 2, a.x - SZ / 2) - Math.atan2(b.y - SZ / 2, b.x - SZ / 2));
  regs.forEach((r, i) => {
    const k = document.createElement('canvas'); k.width = k.height = SZ; const kg = k.getContext('2d'), im = kg.createImageData(SZ, SZ), col = PAL[(i * 3) % PAL.length];
    const rgb = [1, 3, 5].map(o => parseInt(col.slice(o, o + 2), 16)); for (const p of r.px) im.data.set([rgb[0], rgb[1], rgb[2], 215], p * 4); kg.putImageData(im, 0, 0); r.img = k;
  });
  if (regs.length !== 99) console.error('pieces: ' + regs.length + ' instead of 99');
  return REG = regs;
}
function draw(t) {
  build(); cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .1, E.q + .3));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .6;
    let filled = 0;
    REG.forEach((r, i) => { const a = prog(t, E.pieces - .35 + i * .013, E.pieces - .2 + i * .013); if (a <= 0) return; filled++; ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(r.img, CX - SZ / 2, CY - SZ / 2); ctx.restore(); });
    cCircle(CX, CY, RAD, CL.white, 6, ease.out(prog(t, .02, .5)));
    let nl = 0; LINES.forEach(([i, j], n) => { const k = ease.out(prog(t, .2 + n * .03, .5 + n * .03)); if (k <= 0) return; const lit = t >= E.lines + n * .04; if (lit) nl++; cLine(P[i][0], P[i][1], lerp(P[i][0], P[j][0], k), lerp(P[i][1], P[j][1], k), lit && t < E.pieces - .35 ? CL.gold : CL.white, lit && t < E.pieces - .35 ? 5 : 3); });
    let nc = 0; CROSS.forEach((p, n) => { const k = ease.outBack(prog(t, E.cross + n * .018, E.cross + .25 + n * .018)); if (k <= 0) return; nc++; cDot(p[0], p[1], 8 * k, CL.green, 1, false); });
    for (const p of P) cDot(p[0], p[1], 18 * ease.outBack(prog(t, .05, .4)), CL.gold);
    if (filled) REG.forEach((r, i) => { if (i < filled && r.px.length > 900) cText(String(i + 1), r.x + CX - SZ / 2, r.y + CY - SZ / 2, { size: r.px.length > 2600 ? 34 : 22, weight: '800', stroke: '#000', strokeW: 6 }); });
    if (t >= E.pieces - .35) cText(String(Math.min(99, filled)) + ' pieces', CX, 1400, { size: 130, weight: '800', color: filled >= 99 ? CL.gold : CL.white });
    else if (t >= E.lines) {
      cText(nl + ' lines', 290, 1400, { size: 78, weight: '800', color: CL.gold });
      if (t >= E.cross) cText('+ ' + nc + ' crossings', 760, 1400, { size: 72, weight: '800', color: CL.green });
      if (t >= E.one) { const a = ease.outBack(prog(t, E.one, E.one + .3)); cText('+ 1', CX, 1490, { size: 90 * a, weight: '800' }); }
    } else if (t >= E.not) { const a = ease.outBack(prog(t, E.not, E.not + .3)); ctx.save(); ctx.translate(CX, 1420); ctx.rotate(-.08); ctx.scale(a, a); cText('128', 0, 0, { size: 150, weight: '800', color: CL.red }); cLine(-160, 10, 160, -10, CL.red, 16); ctx.restore(); }
    cSparks(CX, 1400, E.pieces + 1.0, t, CL.gold, 40, 440, 13);
    ctx.restore();
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: '7 dots: ' }, { s: '57', c: CL.gold }], [{ s: 'And 8 dots?' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: 'Did you guess ' }, { s: '99', c: CL.gold }, { s: '?' }], [{ s: 'Comment yes or no!' }]], E.q + .05, { size: 76, y: 235 });
  cDrawCaps(caps, t, { y: 1640, size: 76 });
  cWatermark();
}
