// Episode 294: 7 dots in general position: 21 lines + 35 crossings + 1 = 57 pieces (checked by flood fill).
const E = TL.events;
const caps = cBuildCaps([{ cue: 'm0', text: "6 dots on a circle made only 31 pieces. And 7 dots? Count: 21 lines, plus 35 crossings, plus 1. 57 pieces!" }, { cue: 'm1', text: "And 8 dots? Comment your answer!" }], 3, 16);
const CX = 540, CY = 900, RAD = 390, SZ = 800, PAL = ['#FFC531', '#5CE08A', '#FF6154', '#5AA9FF', '#C58BFF', '#FF9F43', '#3DD6C6', '#FF7EB6'];
const P = [-76.6, -24.4, 25.0, 75.1, 125.9, 176.3, 229.1].map(a => [CX + RAD * Math.cos(a * Math.PI / 180), CY + RAD * Math.sin(a * Math.PI / 180)]);
const LINES = []; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) LINES.push([i, j]);
const CROSS = []; for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) for (let c = b + 1; c < 7; c++) for (let d = c + 1; d < 7; d++) {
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
    if (r.px.length > 25) { r.x /= r.px.length; r.y /= r.px.length; regs.push(r); }
  }
  regs.sort((a, b) => Math.atan2(a.y - SZ / 2, a.x - SZ / 2) - Math.atan2(b.y - SZ / 2, b.x - SZ / 2));
  regs.forEach((r, i) => {
    const k = document.createElement('canvas'); k.width = k.height = SZ; const kg = k.getContext('2d'), im = kg.createImageData(SZ, SZ), col = PAL[(i * 3) % PAL.length];
    const rgb = [1, 3, 5].map(o => parseInt(col.slice(o, o + 2), 16)); for (const p of r.px) im.data.set([rgb[0], rgb[1], rgb[2], 215], p * 4); kg.putImageData(im, 0, 0); r.img = k;
  });
  if (regs.length !== 57) console.error('pieces: ' + regs.length + ' instead of 57');
  return REG = regs;
}
function draw(t) {
  build(); cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .1, E.q + .3));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .92;
    let filled = 0;
    REG.forEach((r, i) => { const a = prog(t, E.pieces - .35 + i * .022, E.pieces - .2 + i * .022); if (a <= 0) return; filled++; ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(r.img, CX - SZ / 2, CY - SZ / 2); ctx.restore(); });
    cCircle(CX, CY, RAD, CL.white, 6, ease.out(prog(t, .02, .5)));
    let nl = 0; LINES.forEach(([i, j], n) => { const t0 = t < E.lines ? .2 + n * .045 : E.lines, k = ease.out(prog(t, .2 + n * .045, .5 + n * .045)); if (k <= 0) return; const lit = t >= E.lines + n * .055; if (lit) nl++; cLine(P[i][0], P[i][1], lerp(P[i][0], P[j][0], k), lerp(P[i][1], P[j][1], k), lit && t < E.pieces - .35 ? CL.gold : CL.white, lit && t < E.pieces - .35 ? 6 : 3.5); });
    let nc = 0; CROSS.forEach((p, n) => { const k = ease.outBack(prog(t, E.cross + n * .033, E.cross + .25 + n * .033)); if (k <= 0) return; nc++; cDot(p[0], p[1], 10 * k, CL.green, 1, false); });
    for (const p of P) cDot(p[0], p[1], 18 * ease.outBack(prog(t, .05, .4)), CL.gold);
    if (filled) REG.forEach((r, i) => { if (i < filled && r.px.length > 900) cText(String(i + 1), r.x + CX - SZ / 2, r.y + CY - SZ / 2, { size: r.px.length > 3000 ? 40 : 25, weight: '800', stroke: '#000', strokeW: 6 }); });
    if (t >= E.pieces - .35) cText(String(Math.min(57, filled)) + ' pieces', CX, 1400, { size: 130, weight: '800', color: filled >= 57 ? CL.gold : CL.white });
    else if (t >= E.lines) {
      cText(nl + ' lines', 290, 1400, { size: 78, weight: '800', color: CL.gold });
      if (t >= E.cross) cText('+ ' + nc + ' crossings', 760, 1400, { size: 72, weight: '800', color: CL.green });
      if (t >= E.one) { const a = ease.outBack(prog(t, E.one, E.one + .3)); cText('+ 1', CX, 1490, { size: 90 * a, weight: '800' }); }
    }
    cSparks(CX, 1400, E.pieces + .9, t, CL.gold, 40, 440, 13);
    ctx.restore();
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const s = 1 + .05 * Math.sin(t * 5); ctx.translate(CX, CY); ctx.scale(s, s); cText('8 dots', 0, -90, { size: 170, weight: '800' }); cText('= ?', 0, 120, { size: 230, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    }
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: '6 dots: ' }, { s: '31', c: CL.gold }], [{ s: 'And 7 dots?' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: '8', c: CL.gold }, { s: ' dots?' }], [{ s: 'Comment your answer!' }]], E.q + .05, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1640, size: 76 });
  cWatermark();
}
