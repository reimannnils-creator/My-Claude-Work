// Episode 277 (clean look): 10 friends clink glasses at midnight: 9 + 8 + ... + 1 = 45. Question: 20 friends (190).
const E = TL.events;
const X0 = 'Ten friends at midnight! Everyone clinks glasses with everyone, once. How many clinks? The first friend clinks nine times. The next one only has eight new clinks. Then seven, six, five, four, three, two, one. Add them up: forty-five clinks!';
const X1 = 'And with twenty friends? Comment your guess!';
const caps = cBuildCaps([{ cue: 'x0', text: X0 }, { cue: 'x1', text: X1 }], 3, 16);
const CX = 540, CY = 900, RR = 340;
const node = (i, n, r = RR) => { const a = -Math.PI / 2 + i / n * 2 * Math.PI; return [CX + r * Math.cos(a), CY + r * Math.sin(a)]; };
function glass(x, y, k, tilt, color, t, seed) {                  // a champagne glass with rising bubbles
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(k, k);
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, 62, 0, 7); ctx.fill();
  const cup = () => { ctx.beginPath(); ctx.moveTo(-22, -52); ctx.lineTo(22, -52); ctx.quadraticCurveTo(24, 2, 0, 12); ctx.quadraticCurveTo(-24, 2, -22, -52); ctx.closePath(); };
  ctx.save(); cup(); ctx.clip(); ctx.fillStyle = color; ctx.fillRect(-30, -34, 60, 60); ctx.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 5; i++) { const u = (t * .8 + i * .21 + seed * .13) % 1; ctx.beginPath(); ctx.arc(-10 + (i * 7) % 20, 8 - 42 * u, 2.6, 0, 7); ctx.fill(); } ctx.restore();
  ctx.strokeStyle = CL.white; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; cup(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, 44); ctx.moveTo(-18, 46); ctx.lineTo(18, 46); ctx.stroke();
  ctx.restore();
}
// clinks of friend i: start times of every line
const LINES = []; for (let i = 0; i < 9; i++) for (let j = i + 1; j < 10; j++) LINES.push([i, j, E.w[i] + (E.w[i + 1] - E.w[i]) * .8 * (j - i - 1) / (9 - i)]);
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .15, E.q + .4)), sum = prog(t, E.sum, E.sum + .5), done = LINES.filter(l => t >= l[2]).length;
  let cur = -1; for (let i = 0; i < 9; i++) if (t >= E.w[i] && t < E.w[i + 1]) cur = i;
  cCam(t, () => {
    if (ask < 1) {
      ctx.save(); ctx.globalAlpha = 1 - ask;
      for (const [i, j, t0] of LINES) { const k = ease.out(prog(t, t0, t0 + .2)); if (k <= 0) continue; const a = node(i, 10), b = node(j, 10), hot = i === cur ? 1 : 0; cLine(a[0], a[1], lerp(a[0], b[0], k), lerp(a[1], b[1], k), hot ? CL.gold : '#8a6a1e', hot ? 7 : 4, hot ? 1 : .75 * (1 - .55 * sum)); }
      for (const [i, j, t0] of LINES) { const b = node(j, 10); if (t - t0 < 1) cSparks(b[0], b[1] - 40, t0 + .12, t, CL.gold, 6, 90, i * 10 + j); }
      for (let i = 0; i < 10; i++) {
        const a = ease.outBack(prog(t, .03 + i * .06, .33 + i * .06)); if (a <= 0) continue; let [x, y] = node(i, 10), tilt = 0, k = a;
        if (t > .95 && t < E.w[0] - .1) { const n = Math.floor((t - .95) / .4), u = ((t - .95) % .4) / .4, p = (n * 3) % 10, side = i === p ? 1 : i === (p + 1) % 10 ? -1 : 0; if (side && .95 + (n + 1) * .4 < E.w[0]) { const o = node((i + side + 10) % 10, 10), m = Math.sin(u * Math.PI) * .3; x = lerp(x, o[0], m); y = lerp(y, o[1], m); tilt = side * Math.sin(u * Math.PI) * .3; } }
        for (const [p, q, t0] of LINES) if ((q === i || p === i) && t >= t0 && t < t0 + .35) tilt = Math.sin((t - t0) * 32) * .22 * (1 - (t - t0) / .35);
        if (i === cur) k *= 1.22; if (t < E.w[0]) tilt += Math.sin(t * 6 + i) * .05;
        glass(x, y, k * 1.12, tilt, i === cur ? '#FFC531' : i < cur || cur < 0 && t > E.w[9] ? '#b98a1c' : '#e0b23a', t, i);
      }
      if (sum > 0) { const k = ease.outBack(sum) * (1 + .03 * Math.sin(t * 7)); ctx.save(); ctx.translate(CX, CY); ctx.scale(k, k); ctx.fillStyle = 'rgba(0,0,0,.78)'; ctx.beginPath(); ctx.arc(0, 0, 215, 0, 7); ctx.fill(); cText('45', 0, -14, { size: 250, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 34 }); cText('clinks', 0, 130, { size: 62, color: CL.white, weight: '700' }); ctx.restore(); }
      cRing(CX, CY, E.sum + .1, t, CL.gold, 460); cSparks(CX, CY, E.sum + .1, t, CL.gold, 46, 560, 3); cSparks(CX - 300, CY - 260, E.sum + .5, t, CL.green, 26, 280, 5); cSparks(CX + 300, CY - 260, E.sum + .8, t, CL.red, 26, 280, 9);
      ctx.restore();
    }
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const n = 20;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const k = prog(t, E.q + .2 + (i + j) * .025, E.q + .5 + (i + j) * .025); if (k <= 0) continue; const a = node(i, n, 385), b = node(j, n, 385); cLine(a[0], a[1], lerp(a[0], b[0], k), lerp(a[1], b[1], k), '#8a6a1e', 2, .5); }
      for (let i = 0; i < n; i++) { const [x, y] = node(i, n, 385); glass(x, y, .78, Math.sin(t * 6 + i) * .08, '#FFC531', t, i); }
      const p = 1 + .07 * Math.sin(t * 5); ctx.save(); ctx.translate(CX, CY); ctx.scale(p, p); ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.beginPath(); ctx.arc(0, 0, 180, 0, 7); ctx.fill(); cText('?', 0, 6, { size: 280, color: CL.white, weight: '800', glow: CL.gold, glowBlur: 30 }); ctx.restore();
      ctx.restore();
    }
    for (let n = 0; .95 + (n + 1) * .4 < E.w[0] - .1; n++) { const a = node((n * 3) % 10, 10), b = node((n * 3 + 1) % 10, 10); cSparks((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 40, .95 + n * .4 + .2, t, CL.gold, 9, 130, n); }
  }, 900, .025);
  if (ask < .5) {                                              // the running sum 9 + 8 + 7 ...
    if (t >= E.w[0]) { const n = Math.min(9, cur < 0 ? 9 : cur + 1), s = Array.from({ length: n }, (_, i) => 9 - i).join(' + '); cText(s, 540, 1335, { size: 58, color: CL.white, weight: '700' }); }
    if (t >= E.w[0] && sum < 1) cText(String(done), CX, CY + 4, { size: 120, color: CL.white, weight: '800', stroke: '#000', strokeW: 26, alpha: 1 - prog(t, E.sum - .12, E.sum) });
    cHook(t, [[{ s: '10', c: CL.gold }, { s: ' friends at midnight' }], [{ s: 'How many clinks?' }]], .02, { size: 80, y: 235 });
  } else cHook(t, [[{ s: '20', c: CL.gold }, { s: ' friends?' }], [{ s: 'Comment your guess!' }]], E.q + .1, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1560, size: 84 });
  cWatermark();
}
