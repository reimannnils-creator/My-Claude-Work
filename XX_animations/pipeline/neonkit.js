// "Neon math on black" look for the Math shorts (one motif per video, hook question on top,
// word-by-word captions, tiny watermark). Load after engine.js and mathkit.js.
//
// Layout of a 1080x1920 neon short:
//   y   90-150   tiny series label / watermark top
//   y  230-420   hook question (stays for the whole video)
//   y  480-1250  the motif (curves, orbs, formulas)
//   y 1420-1560  word-by-word captions (1-3 words at a time, spoken word in neon)
//   y 1860       @xx_animations watermark
const NFONT = '"Inter", "DejaVu Sans", "Liberation Sans", sans-serif';
const NMONO = '"JetBrains Mono", "DejaVu Sans Mono", monospace';
const NEON = { cyan: '#00E5FF', mag: '#FF2BD6', lime: '#B6FF3B', gold: '#FFC83D', red: '#FF4D6D', violet: '#9B6BFF', white: '#F4F8FF', dim: '#8A93B2' };

// ------------------------------------------------------------------ background
const _stars = (() => { const r = rng(4242); return Array.from({ length: 46 }, () => ({ x: r() * W, y: r() * H, s: .6 + r() * 1.8, a: .08 + r() * .22, v: 4 + r() * 10, p: r() * 6.28 })); })();
function nBg(t, o = {}) {
  ctx.fillStyle = '#02030a'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * .42, 40, W / 2, H * .42, H * .62);
  g.addColorStop(0, 'rgba(26,34,82,.55)'); g.addColorStop(.55, 'rgba(10,12,34,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (o.grid !== false) {
    ctx.save(); ctx.strokeStyle = 'rgba(120,150,255,.055)'; ctx.lineWidth = 2;
    const step = 90, off = (t * 6) % step;
    ctx.beginPath();
    for (let x = -off; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = -off; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke(); ctx.restore();
  }
  for (const s of _stars) {
    const y = (s.y - t * s.v + H * 4) % H, a = s.a * (.6 + .4 * Math.sin(t * 1.3 + s.p));
    ctx.fillStyle = `rgba(190,210,255,${a})`; ctx.beginPath(); ctx.arc(s.x, y, s.s, 0, 7); ctx.fill();
  }
}

// soft bloom: blurred quarter-size copy of the frame added back on top
const _bl = document.createElement('canvas'); _bl.width = Math.round(W / 4); _bl.height = Math.round(H / 4);
const _bctx = _bl.getContext('2d');
function nBloom(k = .6) {
  _bctx.clearRect(0, 0, _bl.width, _bl.height);
  _bctx.filter = 'blur(6px)'; _bctx.drawImage(cv, 0, 0, _bl.width, _bl.height); _bctx.filter = 'none';
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k; ctx.drawImage(_bl, 0, 0, W, H); ctx.restore();
}

// ------------------------------------------------------------------ neon strokes
// path() builds the path (no stroke); several additive passes give the tube-light look
function nStroke(path, color, lw = 8, k = 1, dash = null) {
  const a0 = ctx.globalAlpha;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);
  for (const [m, a] of [[7, .05], [4, .09], [2.2, .18]]) { ctx.globalAlpha = a * k * a0; ctx.strokeStyle = color; ctx.lineWidth = lw * m; path(); ctx.stroke(); }
  ctx.globalAlpha = k * a0; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.shadowColor = color; ctx.shadowBlur = lw * 2.6; path(); ctx.stroke();
  ctx.shadowBlur = 0; ctx.globalAlpha = .8 * k * a0; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * .34; path(); ctx.stroke();
  ctx.restore();
}
function nLine(x0, y0, x1, y1, color, lw = 6, k = 1, dash = null) { nStroke(() => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }, color, lw, k, dash); }
function nCircle(x, y, r, color, lw = 6, k = 1) { nStroke(() => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); }, color, lw, k); }
function nRect(x, y, w, h, r, color, lw = 6, k = 1, dash = null) { nStroke(() => roundRect(x, y, w, h, r), color, lw, k, dash); }
function nDot(x, y, r, color, k = 1) {
  const a0 = ctx.globalAlpha;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4.5);
  g.addColorStop(0, color); g.addColorStop(.25, color + '66'); g.addColorStop(1, color + '00');
  ctx.globalAlpha = .55 * k * a0; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 4.5, 0, 7); ctx.fill();
  ctx.globalAlpha = k * a0; ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = r * 2.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.globalAlpha = .9 * k * a0; ctx.beginPath(); ctx.arc(x, y, r * .5, 0, 7); ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ function plotting
// box = {x, y, w, h} in px, xr = [x0, x1], yr = [y0, y1] in math units
function nMap(box, xr, yr) {
  return { X: x => box.x + (x - xr[0]) / (xr[1] - xr[0]) * box.w, Y: y => box.y + box.h - (y - yr[0]) / (yr[1] - yr[0]) * box.h };
}
function nPts(f, box, xr, yr, upto = xr[1], n = 280, from = xr[0]) {
  const m = nMap(box, xr, yr), pts = [], span = yr[1] - yr[0]; let prev = null;
  for (let i = 0; i <= n; i++) {
    const x = from + (upto - from) * i / n, y = f(x);
    if (!isFinite(y)) { prev = null; pts.push(null); continue; }
    if (prev !== null && Math.abs(y - prev) > span * .7) pts.push(null);   // pen up at asymptotes / big jumps
    pts.push([m.X(x), m.Y(clamp(y, yr[0] - span * .15, yr[1] + span * .15))]); prev = y;
  }
  return pts;
}
// draws f over xr up to x = upto; returns the pixel position of the tip (curve is clipped to the plot box + margin)
function nCurve(f, box, xr, yr, color, upto = xr[1], lw = 8, k = 1, from = xr[0], n = 300) {
  const pts = nPts(f, box, xr, yr, upto, n, from);
  ctx.save(); ctx.beginPath(); ctx.rect(box.x - 60, box.y - 24, box.w + 120, box.h + 48); ctx.clip();
  nStroke(() => {
    ctx.beginPath(); let pen = false;
    for (const p of pts) { if (!p) { pen = false; continue; } if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); pen = true; }
  }, color, lw, k);
  ctx.restore();
  const m = nMap(box, xr, yr); return [m.X(upto), m.Y(f(upto))];
}
function nAxes(box, xr, yr, xl = '', yl = '', k = 1, color = 'rgba(220,230,255,.75)') {
  const a0 = ctx.globalAlpha;
  ctx.save(); ctx.globalAlpha = a0 * k; ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const m = nMap(box, xr, yr), ox = clamp(m.X(0), box.x, box.x + box.w), oy = clamp(m.Y(0), box.y, box.y + box.h);
  ctx.beginPath(); ctx.moveTo(box.x - 10, oy); ctx.lineTo(box.x + box.w + 14, oy); ctx.moveTo(ox, box.y + box.h + 10); ctx.lineTo(ox, box.y - 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(box.x + box.w + 2, oy - 12); ctx.lineTo(box.x + box.w + 18, oy); ctx.lineTo(box.x + box.w + 2, oy + 12);
  ctx.moveTo(ox - 12, box.y - 2); ctx.lineTo(ox, box.y - 18); ctx.lineTo(ox + 12, box.y - 2); ctx.stroke();
  ctx.restore();
  if (xl) text(xl, box.x + box.w, oy + 58, { size: 34, color: NEON.dim, font: NFONT, align: 'right', alpha: k, weight: '600' });
  if (yl) text(yl, ox + 24, box.y - 34, { size: 34, color: NEON.dim, font: NFONT, align: 'left', alpha: k, weight: '600' });
}

// ------------------------------------------------------------------ text
function nText(s, x, y, o = {}) {
  text(s, x, y, { font: NFONT, color: NEON.white, glow: o.glowColor || o.color || NEON.white, glowBlur: o.glowBlur ?? 18, ...o });
}
// runs = [{s, c}] centred at cx
function nRuns(runs, cx, y, size, o = {}) {
  const font = o.font || NFONT, w = runs.map(r => measure(r.s, size, 'bold', font));
  let x = cx - w.reduce((a, b) => a + b, 0) / 2;
  runs.forEach((r, i) => {
    const neon = r.c && r.c !== NEON.white && r.c !== '#fff';
    text(r.s, x, y, { size, font, color: r.c || NEON.white, glow: neon ? r.c : null, glowBlur: neon ? 26 : 0, align: 'left', alpha: o.alpha ?? 1 });
    x += w[i];
  });
}
// hook question on top; lines = array of runs arrays; slides in at t0
function nHook(t, lines, t0 = 0, o = {}) {
  const size = o.size || 84, y0 = o.y || 250, lh = size * 1.2;
  lines.forEach((runs, i) => {
    const a = ease.out(prog(t, t0 + i * .12, t0 + i * .12 + .5));
    if (a <= 0) return;
    nRuns(runs, W / 2, y0 + i * lh + (1 - a) * -24, size, { alpha: a });
  });
}
function nWatermark(t) {
  text('@xx_animations', W / 2, 1862, { size: 30, color: '#fff', alpha: .32, font: NFONT, weight: '600' });
}
function nPill(label, x, y, w, h, color, k = 1, size = 44) {
  ctx.save(); ctx.globalAlpha *= k; nRect(x - w / 2, y - h / 2, w, h, h / 2, color, 5); text(label, x, y + 2, { size, font: NFONT, color: '#fff', glow: color, glowBlur: 18 }); ctx.restore();
}

// ------------------------------------------------------------------ word-by-word captions
// groups of up to `max` short words; the spoken word is neon, the rest white. Uses the phrase timing of buildCaptions().
function buildWordCaps(items, max = 3, maxChars = 15) {
  const phrases = buildCaptions(items), out = [];
  for (const ph of phrases) {
    const ws = ph.words; let i = 0;
    while (i < ws.length) {
      let n = 1, chars = ws[i].w.length;
      while (i + n < ws.length && n < max && chars + 1 + ws[i + n].w.length <= maxChars) { chars += 1 + ws[i + n].w.length; n++; }
      if (ws.length - (i + n) === 1 && n > 1 && ws[i + n].w.length < 5) n--; // do not strand a single short word
      const g = ws.slice(i, i + n), end = i + n < ws.length ? ws[i + n].t0 : ph.t1;
      out.push({ t0: g[0].t0, t1: end, words: g, tag: it_color(ph) });
      i += n;
    }
  }
  return out;
}
const it_color = ph => ph.color || null;
function drawWordCaps(caps, t, o = {}) {
  const cap = caps.find(c => t >= c.t0 && t < c.t1);
  if (!cap) return;
  const size = o.size || 104, y = o.y || 1480, hi = o.hi || NEON.cyan;
  const a = ease.outBack(prog(t, cap.t0, cap.t0 + .12)), sc = lerp(.82, 1, a);
  const sp = measure(' ', size, 'bold', NFONT), ww = cap.words.map(w => measure(w.w, size, 'bold', NFONT));
  const total = ww.reduce((x, y2) => x + y2, 0) + sp * (cap.words.length - 1);
  ctx.save(); ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.globalAlpha *= clamp(a * 1.6);
  let x = -total / 2;
  cap.words.forEach((w, i) => {
    const active = t >= w.t0 && t < w.t1;
    text(w.w, x, 0, { size, font: NFONT, align: 'left', color: active ? hi : '#fff', glow: active ? hi : null, glowBlur: 28, stroke: 'rgba(0,0,0,.85)', strokeW: 10 });
    x += ww[i] + sp;
  });
  ctx.restore();
}

// ------------------------------------------------------------------ small motifs
// glowing ball with a letter (permutations, counting)
function nOrb(x, y, r, color, label = '', k = 1) {
  const a0 = ctx.globalAlpha;
  nDot(x, y, r * .7, color, k * .6);
  ctx.save(); ctx.globalAlpha = a0 * k;
  const g = ctx.createRadialGradient(x - r * .3, y - r * .35, r * .1, x, y, r);
  g.addColorStop(0, '#ffffffcc'); g.addColorStop(.35, color); g.addColorStop(1, color + 'aa');
  ctx.fillStyle = g; ctx.shadowColor = color; ctx.shadowBlur = r * .8; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  if (label) text(label, x, y + r * .06, { size: r * 1.05, font: NFONT, color: '#06081a' });
  ctx.restore();
}
// expanding ring burst
function nBurst(x, y, t0, t, color, maxR = 260) {
  const age = t - t0; if (age < 0 || age > 1.3) return;
  const k = age / 1.3; ctx.save(); ctx.globalAlpha *= 1 - k; nCircle(x, y, maxR * ease.out(k), color, 7 * (1 - k * .6)); ctx.restore();
}
