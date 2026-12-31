// Episode 246 (clean look): Koch snowflake - infinite edge, fits inside a circle. Voice sage.
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'x0', text: 'This snowflake never stops growing. Every step adds tiny triangles, and the edge gets one third longer.' },
  { cue: 'x1', text: 'After infinite steps the edge is infinitely long, but the snowflake still fits inside a circle! Comment if your brain just broke!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    const r = rng(9); for (let i = 0; i < 70; i++) { const x = r() * W, y0 = r() * H, v = 30 + r() * 70; ctx.fillStyle = 'rgba(244,244,242,' + (.15 + r() * .35) + ')'; ctx.beginPath(); ctx.arc(x + Math.sin(t + i) * 14, (y0 + t * v) % H, 2 + r() * 4, 0, 7); ctx.fill(); }
    const cx = 540, cy = 890, R = 320;
    const tri = [[cx, cy - R], [cx + R * .8660254, cy + R / 2], [cx - R * .8660254, cy + R / 2]];
    // step count rises with the voice: 0 -> 1 at "tiny triangles", then up to 5
    const n = t < E.b ? 0 : t < E.c ? 1 : Math.min(5, 1 + Math.floor((t - E.c) / .7) + 1);
    const frac = t < E.b ? 1 : ease.out(prog(t, n <= 1 ? E.b : E.c + (n - 2) * .7, (n <= 1 ? E.b : E.c + (n - 2) * .7) + .45));
    const koch = (a, b, d, last, out) => { if (d === 0) { out.push(a); return; } const dx = (b[0] - a[0]) / 3, dy = (b[1] - a[1]) / 3, p1 = [a[0] + dx, a[1] + dy], p2 = [a[0] + 2 * dx, a[1] + 2 * dy], h = d === 1 ? last : 1, c = Math.cos(-Math.PI / 3), s = Math.sin(-Math.PI / 3), peak0 = [p1[0] + dx * c - dy * s, p1[1] + dx * s + dy * c], mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2], peak = [mid[0] + (peak0[0] - mid[0]) * h, mid[1] + (peak0[1] - mid[1]) * h];
      koch(a, p1, d - 1, last, out); koch(p1, peak, d - 1, last, out); koch(peak, p2, d - 1, last, out); koch(p2, b, d - 1, last, out); };
    const pts = []; for (let i = 0; i < 3; i++) koch(tri[i], tri[(i + 1) % 3], n, frac, pts);
    ctx.save(); const grow = ease.outBack(prog(t, .1, .6)); ctx.translate(cx, cy); ctx.scale(grow, grow); ctx.rotate(t >= E.q ? (t - E.q) * .06 : 0); ctx.translate(-cx, -cy);
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    ctx.fillStyle = 'rgba(244,244,242,.09)'; ctx.fill(); ctx.strokeStyle = CL.white; ctx.lineWidth = n > 3 ? 3 : 6; ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(200,225,255,.9)'; ctx.shadowBlur = 22; ctx.stroke(); ctx.restore();
    if (t >= E.z) { const k = ease.out(prog(t, E.z, E.z + 1.0)); ctx.strokeStyle = CL.gold; ctx.lineWidth = 8; ctx.shadowColor = CL.gold; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(cx, cy, R + 6, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0; }
    const len = 3 * Math.pow(4 / 3, n);
    if (t < E.q) { cText('EDGE: ' + len.toFixed(1), 540, 1310, { size: 84, color: CL.gold, weight: '800', alpha: show(t, E.a, .3) }); if (t >= E.c) cText('+1/3 EVERY STEP', 540, 540, { size: 60, color: CL.gray, weight: '800', alpha: show(t, E.c, .3) }); }
    else { const p = 1 + .05 * Math.sin(t * 5); ctx.save(); ctx.translate(540, 1305); ctx.scale(p, p); cText('EDGE: ∞', 0, 0, { size: 96, color: CL.green, weight: '800', glow: CL.green, glowBlur: 24 }); ctx.restore(); if (t >= E.z) cText('BUT IT STAYS IN THE CIRCLE', 540, 540, { size: 50, color: CL.white, weight: '800', alpha: show(t, E.z, .3) }); }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('MIND BLOWN?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'The ' }, { s: 'endless', c: CL.gold }, { s: ' snowflake' }]], .1, { size: 72 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
