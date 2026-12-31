// Shared helpers for the calm "Math Bites" episodes (black background, no host stickman).
// Load after engine.js.
const Y = '#FFD60A', G = '#7CFF6B', R = '#FF3B30', B = '#3EA6FF';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = n => String(n).split('').map(d => SUP[+d]).join('');

// fade in at a, fade out at b
const win = (t, a, b, fi = .5, fo = .5) => prog(t, a, a + fi) * (1 - prog(t, b - fo, b));

function ring(x, y, t0, t, color, maxR = 200, life = 1.1, lw = 6) {
  const age = t - t0;
  if (age < 0 || age > life) return;
  const k = age / life;
  ctx.save(); ctx.globalAlpha *= 1 - k; ctx.strokeStyle = color; ctx.lineWidth = lw * (1 - k * .6);
  ctx.shadowColor = color; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(x, y, maxR * ease.out(k), 0, 7); ctx.stroke(); ctx.restore();
}
function textRuns(runs, cx, y, size, font = FONT, extra = {}) {
  const w = runs.map(r => measure(r.s, size, 'bold', font));
  let x = cx - w.reduce((a, b) => a + b, 0) / 2;
  runs.forEach((r, i) => {
    text(r.s, x, y, { size, font, color: r.color, glow: r.glow ?? r.color, glowBlur: 16, align: 'left', ...extra });
    x += w[i];
  });
}
// pop-in: scale + fade starting at t0
function popIn(t, t0, dur = .6) {
  const k = ease.outBack(prog(t, t0, t0 + dur));
  return { k, a: clamp(k * 1.4) };
}
function withPop(t, t0, x, y, fn, dur = .6) {
  if (t < t0) return;
  const { k, a } = popIn(t, t0, dur);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.globalAlpha *= a; fn(); ctx.restore();
}
function dot(x, y, r, color, glow = 16) {
  ctx.save(); ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = glow;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
}
function line(x0, y0, x1, y1, color, lw = 6, glow = 12, dash = null) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = glow; if (dash) ctx.setLineDash(dash);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore();
}
function polyline(pts, color, lw = 8, glow = 14, count = pts.length) {
  if (count < 2) return;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = glow;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < Math.min(count, pts.length); i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke(); ctx.restore();
}
// scene = [fn(t), tStart, tEnd]; each is cross-faded
function drawScenes(t, scenes, fade = .5) {
  for (const [fn, a, b] of scenes) {
    const al = t < a ? 0 : prog(t, a, a + fade) * (1 - prog(t, b - fade, b));
    if (al <= 0) continue;
    ctx.save(); ctx.globalAlpha = al; fn(t); ctx.restore();
  }
}
// quiet "Follow" pill
function followPill(t, t0, x = 540, y = 930, label = 'FOLLOW') {
  if (t < t0) return;
  const a = ease.out(prog(t, t0, t0 + .8)), pulse = 1 + .02 * Math.sin((t - t0) * 3);
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(pulse, pulse);
  ctx.fillStyle = R; ctx.shadowColor = R; ctx.shadowBlur = 22;
  roundRect(-200, -52, 400, 104, 52); ctx.fill(); ctx.shadowBlur = 0;
  text(label, 0, 3, { size: 56, color: '#fff' });
  ctx.restore();
}
