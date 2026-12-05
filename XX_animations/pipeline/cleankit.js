// "Math Bites v2": clean black look for the Math shorts (owner, Sa 05.12.: no pink/blue neon, same idea but with more effort).
// Pure black, white main colour, ONE warm accent (gold) plus green = right / coral = wrong. No violet/pink/cyan, no glow tubes, no stars, no grid.
// Depth comes from motion instead: slow camera push, wave-in grids, counting numbers, digit streams, flying dots, sparks.
// Layout of a 1080x1920 clean short:
//   y   90-150  tiny series label        y  230-420  hook question (white, key word gold)
//   y  480-700  HUD (numbers + bar)      y  720-1260 the motif
//   y 1420-1560 word-by-word captions    y 1862      @xx_animations
// Load after engine.js and mathkit.js (needs text, measure, buildCaptions, ease, prog, lerp, clamp, rng, roundRect, withPop).
const CFONT = '"Inter", "DejaVu Sans", "Liberation Sans", sans-serif';
const CMONO = '"JetBrains Mono", "DejaVu Sans Mono", monospace';
const CL = { white: '#F4F4F2', gold: '#FFC531', green: '#5CE08A', red: '#FF6154', gray: '#8E8E93', dim: '#3A3A3E', faint: '#1C1C1F' };

function cBg(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * .46, 20, W / 2, H * .46, H * .6);
  g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// slow camera push on the motif (not on hook/captions): call cCam(t, total, fn)
function cCam(t, fn, cy = 960, k = .04) {
  const s = 1 + k * clamp(t / TL.total);
  ctx.save(); ctx.translate(W / 2, cy); ctx.scale(s, s); ctx.translate(-W / 2, -cy); fn(); ctx.restore();
}

// ------------------------------------------------------------------ strokes and shapes
function cStroke(path, color, lw = 7, k = 1, dash = null) {
  const a0 = ctx.globalAlpha;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash);
  ctx.strokeStyle = color; ctx.shadowColor = color; ctx.shadowBlur = lw * 1.8; ctx.globalAlpha = .55 * k * a0; path(); ctx.stroke();
  ctx.shadowBlur = 0; ctx.globalAlpha = k * a0; ctx.lineWidth = lw; path(); ctx.stroke();
  ctx.restore();
}
function cLine(x0, y0, x1, y1, color, lw = 6, k = 1, dash = null) { cStroke(() => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }, color, lw, k, dash); }
function cCircle(x, y, r, color, lw = 6, k = 1) { cStroke(() => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); }, color, lw, k); }
function cDot(x, y, r, color, k = 1, halo = true) {
  const a0 = ctx.globalAlpha;
  ctx.save();
  if (halo) { const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2); g.addColorStop(0, color + '55'); g.addColorStop(1, color + '00'); ctx.globalAlpha = a0 * k; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, 7); ctx.fill(); }
  ctx.globalAlpha = a0 * k; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.restore();
}
function cRect(x, y, w, h, r, fill, stroke, lw = 4, k = 1) {
  ctx.save(); ctx.globalAlpha *= k;
  if (fill) { ctx.fillStyle = fill; roundRect(x, y, w, h, r); ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; roundRect(x, y, w, h, r); ctx.stroke(); }
  ctx.restore();
}
// small sparks flying outward (deterministic): n squares, gone after 0.8 s
function cSparks(x, y, t0, t, color = CL.gold, n = 16, spread = 260, seed = 7) {
  const age = t - t0; if (age < 0 || age > .8) return;
  const r = rng(seed + Math.floor(t0 * 13)); ctx.save();
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, v = spread * (.4 + r() * .6), s = 5 + r() * 7, d = v * ease.out(age / .8);
    ctx.globalAlpha = 1 - age / .8; ctx.fillStyle = i % 4 ? color : CL.white; ctx.fillRect(x + Math.cos(a) * d - s / 2, y + Math.sin(a) * d + 90 * age * age - s / 2, s, s);
  }
  ctx.restore();
}
// expanding ring
function cRing(x, y, t0, t, color, maxR = 200) {
  const age = t - t0; if (age < 0 || age > 1) return;
  ctx.save(); ctx.globalAlpha *= 1 - age; cCircle(x, y, maxR * ease.out(age), color, 6 * (1 - age * .5)); ctx.restore();
}

// ------------------------------------------------------------------ text
function cText(s, x, y, o = {}) { text(s, x, y, { font: CFONT, color: CL.white, ...o }); }
function cMono(s, x, y, o = {}) { text(s, x, y, { font: CMONO, color: CL.white, weight: '700', ...o }); }
// runs = [{s, c}] centred at cx; key words get the accent colour
function cRuns(runs, cx, y, size, o = {}) {
  const font = o.font || CFONT, w = runs.map(r => measure(r.s, size, 'bold', font));
  let x = cx - w.reduce((a, b) => a + b, 0) / 2;
  runs.forEach((r, i) => { text(r.s, x, y, { size, font, color: r.c || CL.white, align: 'left', alpha: o.alpha ?? 1, glow: r.c ? r.c : null, glowBlur: 16 }); x += w[i]; });
}
function cHook(t, lines, t0 = 0, o = {}) {
  const size = o.size || 84, y0 = o.y || 250, lh = size * 1.2;
  lines.forEach((runs, i) => {
    const a = ease.out(prog(t, t0 + i * .12, t0 + i * .12 + .5)); if (a <= 0) return;
    cRuns(runs, W / 2, y0 + i * lh + (1 - a) * -24, size, { alpha: a });
  });
}
function cWatermark() { text('@xx_animations', W / 2, 1862, { size: 30, color: '#fff', alpha: .32, font: CFONT, weight: '600' }); }
function cSeries(label = 'MATH BITES') { text(label, W / 2, 108, { size: 30, font: CFONT, color: CL.gold, alpha: .6, weight: '700' }); }
function cPill(label, x, y, w, h, color = CL.gold, size = 44, k = 1) {
  ctx.save(); ctx.globalAlpha *= k; cRect(x - w / 2, y - h / 2, w, h, h / 2, 'rgba(0,0,0,.7)', color, 5); text(label, x, y + 2, { size, font: CFONT, color: '#fff' }); ctx.restore();
}

// ------------------------------------------------------------------ counters and digit streams
// number that eases from a to b between t0 and t1 (returns the current value)
const cCount = (t, t0, t1, a, b) => lerp(a, b, ease.inOut(prog(t, t0, t1)));
// digit stream: prefix + `digit` repeated, one new digit every 1/rate s from t0; fades out towards the right edge; ends with a blinking "…"
function cStream(t, t0, prefix, digit, x, y, size, o = {}) {
  const rate = o.rate || 9, max = o.max || 14, col = o.color || CL.gold, pcol = o.prefixColor || CL.white, cw = measure('0', size, 'bold', CMONO), edge = o.edge || 960;
  const n = Math.min(max, Math.floor((t - t0) * rate) + 1); if (t < t0) return 0;
  let cx = x;
  for (let i = 0; i < prefix.length; i++) { cMono(prefix[i], cx + cw / 2, y, { size, color: pcol, alpha: clamp((edge - cx) / 120) * clamp((t - t0) * 8) }); cx += cw; }
  for (let i = 0; i < n; i++) {
    const age = t - (t0 + i / rate), u = ease.outBack(clamp(age * 7));
    cMono(digit, cx + cw / 2, y + (1 - u) * -size * .3, { size, color: col, alpha: clamp((edge - cx) / 120) * clamp(age * 9) });
    cx += cw;
  }
  if (n >= max || o.dots !== false) cMono('…', cx + cw / 2, y, { size, color: col, alpha: (.55 + .45 * Math.sin(t * 7)) * clamp((edge - cx) / 120) });
  return cx;
}

// ------------------------------------------------------------------ word-by-word captions (white, spoken word gold)
function cBuildCaps(items, max = 3, maxChars = 14) {
  const phrases = buildCaptions(items), out = [];
  for (const ph of phrases) {
    const ws = ph.words; let i = 0;
    while (i < ws.length) {
      let n = 1, chars = ws[i].w.length;
      while (i + n < ws.length && n < max && chars + 1 + ws[i + n].w.length <= maxChars) { chars += 1 + ws[i + n].w.length; n++; }
      if (ws.length - (i + n) === 1 && n > 1 && ws[i + n].w.length < 5) n--;
      const g = ws.slice(i, i + n), end = i + n < ws.length ? ws[i + n].t0 : ph.t1;
      out.push({ t0: g[0].t0, t1: end, words: g });
      i += n;
    }
  }
  return out;
}
function cDrawCaps(caps, t, o = {}) {
  const cap = caps.find(c => t >= c.t0 && t < c.t1); if (!cap) return;
  const size = o.size || 100, y = o.y || 1480, hi = o.hi || CL.gold;
  const a = ease.outBack(prog(t, cap.t0, cap.t0 + .12)), sc = lerp(.85, 1, a);
  const sp = measure(' ', size, 'bold', CFONT), ww = cap.words.map(w => measure(w.w, size, 'bold', CFONT));
  const total = ww.reduce((x, y2) => x + y2, 0) + sp * (cap.words.length - 1);
  ctx.save(); ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.globalAlpha *= clamp(a * 1.6);
  let x = -total / 2;
  cap.words.forEach((w, i) => {
    const active = t >= w.t0 && t < w.t1;
    text(w.w, x, 0, { size, font: CFONT, align: 'left', color: active ? hi : '#fff', stroke: 'rgba(0,0,0,.9)', strokeW: 12 });
    x += ww[i] + sp;
  });
  ctx.restore();
}
