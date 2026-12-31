// Episode 286 (clean look): Moser's circle problem, 2 4 8 16 ... 31. The pieces are found by flood fill, so the count is real.
const E = TL.events;
E.d = E.d.map((v, i) => v - (i === 0 ? .2 : .35));                 // draw a little ahead of the voice
const caps = cBuildCaps([{ cue: 'm0', text: "Dots on a circle, all joined. Count the pieces! Two dots: two. Three dots: four. Four dots: eight. Five dots: sixteen. So six dots make thirty-two?" }, { cue: 'm1', text: "No! Only thirty-one! And with seven dots? Comment!" }], 3, 16);
const CX = 540, CY = 850, RAD = 390, SZ = 800, PAL = ['#FFC531', '#5CE08A', '#FF6154', '#5AA9FF', '#C58BFF', '#FF9F43', '#3DD6C6', '#FF7EB6'];
const ANG = { 2: [200, 20], 3: [-90, 30, 150], 4: [-112, -18, 68, 158], 5: [-90, -20, 52, 128, 196], 6: [-90, -38, 34, 84, 156, 222] };
const pts = n => ANG[n].map(a => [SZ / 2 + RAD * Math.cos(a * Math.PI / 180), SZ / 2 + RAD * Math.sin(a * Math.PI / 180)]);
const PIC = {};
function build(n) {                                             // draw the lines, then label every closed piece
  if (PIC[n]) return PIC[n];
  const c = document.createElement('canvas'); c.width = c.height = SZ; const g = c.getContext('2d', { willReadFrequently: true }), P = pts(n);
  g.fillStyle = '#000'; g.fillRect(0, 0, SZ, SZ); g.save(); g.beginPath(); g.arc(SZ / 2, SZ / 2, RAD, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore();
  g.strokeStyle = '#000'; g.lineWidth = 2.4; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { g.beginPath(); g.moveTo(...P[i]); g.lineTo(...P[j]); g.stroke(); }
  const d = g.getImageData(0, 0, SZ, SZ).data, lab = new Int32Array(SZ * SZ), regs = [];
  for (let s = 0; s < SZ * SZ; s++) {
    if (lab[s] || d[s * 4] < 128) continue; const id = regs.length + 1, q = [s], r = { px: [], x: 0, y: 0 }; lab[s] = id;
    while (q.length) { const p = q.pop(); r.px.push(p); r.x += p % SZ; r.y += p / SZ | 0; for (const o of [p - 1, p + 1, p - SZ, p + SZ]) if (o >= 0 && o < SZ * SZ && !lab[o] && d[o * 4] >= 128) { lab[o] = id; q.push(o); } }
    if (r.px.length > 25) { r.x /= r.px.length; r.y /= r.px.length; regs.push(r); } else r.px.forEach(p => lab[p] = 0), lab[s] = -1;
  }
  regs.sort((a, b) => Math.atan2(a.y - SZ / 2, a.x - SZ / 2) - Math.atan2(b.y - SZ / 2, b.x - SZ / 2));
  regs.forEach((r, i) => {
    const k = document.createElement('canvas'); k.width = k.height = SZ; const kg = k.getContext('2d'), im = kg.createImageData(SZ, SZ), col = PAL[(i * 3 + n) % PAL.length];
    const rgb = [1, 3, 5].map(o => parseInt(col.slice(o, o + 2), 16)); for (const p of r.px) im.data.set([rgb[0], rgb[1], rgb[2], 210], p * 4); kg.putImageData(im, 0, 0); r.img = k;
  });
  const want = { 2: 2, 3: 4, 4: 8, 5: 16, 6: 31 }[n]; if (regs.length !== want) console.error('pieces ' + n + ': ' + regs.length + ' instead of ' + want);
  return PIC[n] = regs;
}
function draw(t) {
  [2, 3, 4, 5, 6].forEach(build);
  cBg(t); cSeries();
  let s = -1; for (let i = 0; i < 5; i++) if (t >= E.d[i]) s = i;
  const n = s < 0 ? 2 : s + 2, t0 = s < 0 ? .05 : E.d[s], ask = ease.inOut(prog(t, E.q - .1, E.q + .35));
  const end = s < 4 ? (s < 3 ? E.d[s + 1] : E.d[4]) : E.ask, dur = (s === 4 ? 1.1 : .35);
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .9;
    const regs = build(n); let shown = 0;
    regs.forEach((r, i) => { const a = prog(t, t0 + .08 + dur * i / regs.length, t0 + .18 + dur * i / regs.length); if (s < 0 || a <= 0) return; shown++; ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(r.img, CX - SZ / 2, CY - SZ / 2); ctx.restore(); });
    const P = pts(n).map(p => [p[0] + CX - SZ / 2, p[1] + CY - SZ / 2]), grow = ease.out(prog(t, t0, t0 + .18));
    cCircle(CX, CY, RAD, CL.white, 6, ease.out(prog(t, .02, .5)));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) cLine(P[i][0], P[i][1], lerp(P[i][0], P[j][0], grow), lerp(P[i][1], P[j][1], grow), CL.white, 4);
    for (const p of P) cDot(p[0], p[1], 17 * ease.outBack(prog(t, t0, t0 + .3)), CL.gold);
    if (s >= 0) regs.forEach((r, i) => { if (i < shown && r.px.length > 500) cText(String(i + 1), r.x + CX - SZ / 2, r.y + CY - SZ / 2, { size: r.px.length > 3000 ? 44 : 26, weight: '800', color: '#fff', stroke: '#000', strokeW: 6 }); });
    ctx.restore();
    if (ask <= 0) {
      const wrong = t >= E.ask && t < E.no, right = t >= E.no;
      const label = wrong ? '32 ?' : right ? '31 !' : String(shown);
      if (s >= 0) cText(label, CX, 1385, { size: 170 * (right ? 1 + .12 * Math.max(0, 1 - (t - E.no) * 2) : 1), weight: '800', color: right ? CL.red : wrong ? CL.gold : CL.white });
      const seq = [2, 4, 8, 16, 31]; for (let i = 0; i < 5; i++) if (s > i || (i === s && s < 4 && shown === regs.length) || (i === 4 && right)) cText(String(seq[i]), 260 + i * 140, 1500, { size: 54, weight: '700', color: i === 4 ? CL.red : CL.gold });
      cSparks(CX, 1385, E.no, t, CL.red, 40, 420, 3);
    } else {
      ctx.save(); ctx.globalAlpha = ask; const k = 1 + .05 * Math.sin(t * 5); ctx.translate(CX, CY); ctx.scale(k, k); cText('7 dots', 0, -90, { size: 170, weight: '800' }); cText('= ?', 0, 120, { size: 230, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    }
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: '2, 4, 8, 16 ...', c: CL.gold }], [{ s: 'What comes next?' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: '7', c: CL.gold }, { s: ' dots?' }], [{ s: 'Comment your guess!' }]], E.q + .05, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1640, size: 76 });
  cWatermark();
}
