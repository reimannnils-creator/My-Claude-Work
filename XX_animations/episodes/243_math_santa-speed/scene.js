// Episode 243 (clean look): 400 million homes in 32 hours = about 3500 homes per second. Voice fable.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'If Santa visits four hundred million homes in thirty-two hours, that is about three and a half thousand homes every single second!' },
  { cue: 'x1', text: 'So how long does each home get? Comment your guess!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    const r = rng(5); for (let i = 0; i < 90; i++) { const x = r() * W, y0 = r() * H, v = 40 + r() * 90, sz = 2 + r() * 4; ctx.fillStyle = 'rgba(244,244,242,' + (.25 + r() * .5) + ')'; ctx.beginPath(); ctx.arc(x + Math.sin(t * 1.3 + i) * 18, (y0 + t * v) % H, sz, 0, 7); ctx.fill(); }
    const sleigh = (x, y, s, a) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s);
      ctx.strokeStyle = CL.gold; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-90, 48); ctx.quadraticCurveTo(40, 58, 92, 40); ctx.quadraticCurveTo(116, 26, 100, 14); ctx.stroke();
      ctx.fillStyle = CL.red; ctx.beginPath(); ctx.moveTo(-86, -30); ctx.quadraticCurveTo(-96, 34, -52, 36); ctx.lineTo(56, 36); ctx.quadraticCurveTo(84, 30, 84, 0); ctx.quadraticCurveTo(52, 8, 20, -2); ctx.lineTo(-30, -4); ctx.quadraticCurveTo(-64, -6, -86, -30); ctx.fill();
      ctx.fillStyle = '#7a4a22'; ctx.beginPath(); ctx.arc(-50, -30, 30, 0, 7); ctx.fill(); ctx.fillStyle = CL.gold; ctx.fillRect(-56, -62, 12, 12);
      ctx.fillStyle = CL.white; ctx.beginPath(); ctx.arc(16, -34, 20, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(16, -20, 17, 0, Math.PI); ctx.fill(); ctx.fillStyle = CL.red; ctx.beginPath(); ctx.moveTo(-4, -44); ctx.lineTo(36, -44); ctx.quadraticCurveTo(14, -84, -16, -66); ctx.closePath(); ctx.fill(); ctx.fillStyle = CL.white; ctx.beginPath(); ctx.arc(-18, -66, 8, 0, 7); ctx.fill(); ctx.fillRect(-6, -48, 44, 8);
      ctx.restore(); };
    const deer = (x, y, i) => { ctx.save(); ctx.translate(x, y); const leg = Math.sin(t * 14 + i * 2) * 12; ctx.strokeStyle = '#b07b45'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(24, -4); ctx.stroke(); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-22, 2); ctx.lineTo(-30 - leg, 28); ctx.moveTo(18, 0); ctx.lineTo(28 + leg, 26); ctx.moveTo(24, -6); ctx.lineTo(40, -26); ctx.stroke(); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(40, -30); ctx.lineTo(34, -52); ctx.moveTo(40, -30); ctx.lineTo(54, -48); ctx.stroke(); ctx.fillStyle = i === 2 ? CL.red : '#b07b45'; ctx.beginPath(); ctx.arc(48, -28, i === 2 ? 9 : 8, 0, 7); ctx.fill(); ctx.restore(); };
    const fly = (t * .42) % 1.5 - .25, fx = lerp(-260, 1340, fly), fy = 560 - Math.sin(fly * Math.PI) * 90;
    ctx.strokeStyle = 'rgba(255,197,49,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(fx + 60, fy + 8); ctx.lineTo(fx + 330, fy - 6); ctx.stroke();
    sleigh(fx, fy, 1.15, -.04); for (let i = 0; i < 3; i++) deer(fx + 170 + i * 105, fy - 2 - i * 6, i);
    for (let i = 0; i < 16; i++) { const k = (t * 2.2 + i / 16) % 1; ctx.fillStyle = 'rgba(255,197,49,' + (1 - k) + ')'; ctx.fillRect(fx - 90 - k * 220, fy + 20 + Math.sin(i * 9) * 26, 7, 7); }
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q); ctx.save(); ctx.globalAlpha *= a;
      if (t >= E.a) withPop(t, E.a, 540, 820, () => cRuns([{ s: '400,000,000', c: CL.gold }], 0, 0, 110), .3);
      cText('HOMES', 540, 930, { size: 56, color: CL.gray, weight: '800', alpha: show(t, E.a + .15, .3) });
      if (t >= E.b) withPop(t, E.b, 540, 1050, () => cRuns([{ s: 'in ', c: CL.gray }, { s: '32 hours', c: CL.white }], 0, 0, 92), .3);
      if (t >= E.c - .3) { const k = ease.out(prog(t, E.c - .3, E.c + 1.1)); cText(Math.round(3500 * k).toLocaleString('en-US'), 540, 1260, { size: 220, color: CL.green, weight: '800', glow: CL.green, glowBlur: 30 }); cText('HOMES EVERY SECOND', 540, 1390, { size: 56, color: CL.white, weight: '800', alpha: show(t, E.c, .3) }); }
      ctx.restore(); if (t >= E.c + 1.1) cSparks(540, 1260, E.c + 1.1, t, CL.green, 22, 360, 8);
    } else {
      const k = show(t, E.q, .4); ctx.save(); ctx.globalAlpha *= k; cText('TIME FOR', 540, 860, { size: 100, color: CL.white, weight: '800' }); cText('ONE HOME', 540, 980, { size: 100, color: CL.white, weight: '800' }); const p = 1 + .06 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 1210); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore(); ctx.restore(); }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR GUESS?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: "Santa's " }, { s: 'speed', c: CL.gold }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
