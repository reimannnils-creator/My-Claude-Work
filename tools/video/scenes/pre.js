/* pre1 (28.8 - 38.4 s) and pre2 (81.6 - 91.2 s): the build-up into the chorus — DESIGN V2 (monochrome + one accent, hairline technical UI).
 * Same four sung lines; tension comes from speed, density, shake and the accent, not from hue. pre2 is bigger / faster / denser.
 *   bar 0 "Extra high effort, thinking deep"  effort dial sweeps to EXTRA HIGH, reasoning diagrams, depth gauge
 *   bar 1 "Weights awake that never sleep"    network wakes layer by layer, zzz struck out, alarm rings
 *   bar 2 "Every token earns its place"       tokens fly in and snap into slots, filler tokens are rejected
 *   bar 3 "Watch the logic find its pace"     circuit maze, pulse races (scouts hit dead ends), tunnel zoom, the presence swells, white-out
 * Everything is a pure function of time.
 */
(function () {
  "use strict";
  const V = window.V;
  const { clamp, lerp, ease: E, TAU } = V;
  const C = V.C;
  const BAR = 2.4, PI = Math.PI, sin = Math.sin, cos = Math.cos;
  const MONO = V.MONO, HW = 1.5;
  const rnd = (a, b = 0) => V.rand(a, b);
  const prog = (bt, a, b, e = E.out3) => e(clamp((bt - a) / (b - a)));
  const A = (c, a) => V.rgba(c, a);

  /* ------------------------------------------------------------------ helpers */
  function hline(ctx, x1, y1, x2, y2, col = C.line, w = HW, a = 1) {
    ctx.save(); ctx.globalAlpha *= a; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = "butt"; ctx.stroke(); ctx.restore();
  }
  function rect(ctx, x, y, w, h, fill, stroke, lw = HW, r = 3) {
    V.rr(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function circ(ctx, x, y, r, fill, stroke, lw = HW) {
    ctx.beginPath(); ctx.arc(x, y, Math.max(0.01, r), 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  const txt = (ctx, s, x, y, size, color, o = {}) => V.text(ctx, s, x, y, Object.assign({ size, color, weight: 800 }, o));
  const mono = (ctx, s, x, y, size, color, o = {}) => V.text(ctx, s, x, y, Object.assign({ size, color, font: MONO, weight: 600 }, o));
  const lab = (ctx, s, x, y, color = C.dim, o = {}) => mono(ctx, s, x, y, o.size || 15, color, Object.assign({ spacing: 3 }, o));
  function panel(ctx, x, y, w, h, title, right) {
    rect(ctx, x, y, w, h, C.graphite, C.line);
    if (title != null) {
      ctx.fillStyle = C.steel; ctx.fillRect(x + 1, y + 1, w - 2, 42); hline(ctx, x, y + 43, x + w, y + 43, C.line);
      lab(ctx, title, x + 22, y + 28); if (right) lab(ctx, right, x + w - 22, y + 28, C.dim, { align: "right" });
    }
  }
  function snap(ctx, cx, cy, bt, t0, d = 0.35, from = 0.92) {
    ctx.save();
    const k = bt < t0 ? 0 : E.out5(clamp((bt - t0) / d)), s = lerp(from, 1, k);
    ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); ctx.globalAlpha *= clamp((bt - t0) / 0.1);
    return k;
  }
  function slide(ctx, dx, dy, bt, t0, d = 0.45) {
    ctx.save();
    const k = bt < t0 ? 0 : E.out5(clamp((bt - t0) / d));
    ctx.translate(dx * (1 - k), dy * (1 - k)); ctx.globalAlpha *= clamp((bt - t0) / 0.1);
    return k;
  }
  function pts(ctx, x, y, age, n = 18, R = 120, size = 4, accentEvery = 6) {
    if (age < 0 || age > 0.7) return;
    const k = E.out3(age / 0.7), al = 1 - age / 0.7;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU + rnd(i, 3) * 0.5, d = R * (0.4 + 0.6 * rnd(i, 4)) * k;
      ctx.fillStyle = A(i % accentEvery === 0 ? C.accent : C.paper, al); ctx.fillRect(x + cos(an) * d - size / 2, y + sin(an) * d - size / 2, size, size);
    }
  }
  function ring(ctx, x, y, age, R, col = C.paper, w = HW, dur = 0.6) {
    if (age < 0 || age > dur) return;
    const k = E.out3(age / dur);
    ctx.save(); ctx.globalAlpha *= (1 - age / dur) * 0.9; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, R * k, 0, TAU); ctx.stroke(); ctx.restore();
  }
  function tick(ctx, x, y, k, col = C.paper, lw = 2.5) {
    if (k <= 0) return;
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "square";
    const p = [[-8, 0], [-2, 7], [10, -8]], k1 = clamp(k * 2), k2 = clamp(k * 2 - 1);
    ctx.beginPath(); ctx.moveTo(x + p[0][0], y + p[0][1]); ctx.lineTo(x + lerp(p[0][0], p[1][0], k1), y + lerp(p[0][1], p[1][1], k1));
    if (k2 > 0) ctx.lineTo(x + lerp(p[1][0], p[2][0], k2), y + lerp(p[1][1], p[2][1], k2));
    ctx.stroke(); ctx.restore();
  }
  function head(ctx, bt, n, title) {
    const a = prog(bt, 0.05, 0.3);
    ctx.save(); ctx.globalAlpha *= a; lab(ctx, `${n}   ${title}`, 96, 126, C.mute); hline(ctx, 96, 140, 96 + 84 * a, 140, C.dim); ctx.restore();
  }

  /* ------------------------------------------------------------------ presence */
  const PDEF = { x: 1500, y: 540, r: 110, spin: 1, halo: 0.5, glow: 0, energy: 0.6, rot: 0, count: 1, dot: 1, yaw: 0, pitch: 0.38, flat: 0 };
  function pblend(a, b, e) { const o = {}; for (const k in b) o[k] = typeof b[k] === "number" && typeof a[k] === "number" ? a[k] + (b[k] - a[k]) * e : b[k]; return o; }
  function presence(ctx, f, st, extra = {}) {
    V.Presence.draw(ctx, Object.assign({ t: f.t, speak: clamp(f.a.vox * 1.3), kick: f.kick, spec: f.spec, accentFrac: 0.05 }, st, extra));
  }

  /* -------------------------------------------------------------- background */
  function bgImg(name, pal) {
    return V.cache("p_pre_bg_" + name, 1920, 1080, (g) => {
      g.fillStyle = V.vgrad(g, 0, 1080, pal.bg0, pal.bg1); g.fillRect(0, 0, 1920, 1080);
      g.strokeStyle = A(C.paper, 0.04); g.lineWidth = 1; g.beginPath();
      for (let x = 96; x <= 1824; x += 96) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 1080); }
      for (let y = 108; y <= 1000; y += 96) { g.moveTo(0, y + 0.5); g.lineTo(1920, y + 0.5); }
      g.stroke();
      g.strokeStyle = A(C.paper, 0.18); g.beginPath();
      for (let x = 96; x <= 1824; x += 192) for (let y = 108; y <= 1000; y += 192) { g.moveTo(x - 6, y + 0.5); g.lineTo(x + 7, y + 0.5); g.moveTo(x + 0.5, y - 6); g.lineTo(x + 0.5, y + 7); }
      g.stroke();
    });
  }
  function edgeImg() {
    return V.cache("p_pre_edge", 1920, 1080, (g) => { const gr = g.createRadialGradient(960, 540, 380, 960, 540, 1250); gr.addColorStop(0, A(C.paper, 0)); gr.addColorStop(1, A(C.paper, 1)); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080); });
  }
  function drawBG(ctx, f, k, bt, X) {
    const t = f.t, T = X.T, v = X.v;
    ctx.drawImage(bgImg(f.sec.name, f.pal), 0, 0, 1920, 1080);
    // scrolling grid pulse + shockwave on every beat (accent as the build goes on)
    const bp = f.beatP, a = (1 - bp) * (0.07 + 0.2 * T) * (1 + 0.8 * v);
    ctx.strokeStyle = A(T > 0.55 ? C.accent : C.paper, a); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(960, 540, 120 + bp * 1300, 0, TAU); ctx.stroke();
    // hairline speed streaks: more, earlier and faster in pre2
    const dens = Math.pow(T, 1.4) * (1 + 1.8 * v) + (v ? 0.25 : 0) + X.riser * 0.8, n = Math.min(70, Math.floor(6 + 46 * dens));
    for (let i = 0; i < n; i++) {
      const sp = 1400 + 2400 * rnd(i, 7), len = 160 + 480 * rnd(i, 8), x = ((t * sp + rnd(i, 9) * 2600) % 2800) - 400, y = 100 + rnd(i, 10) * 880;
      ctx.fillStyle = A(C.paper, 0.06 + 0.18 * rnd(i, 11)); ctx.fillRect(x, y, len, 1.5);
    }
    // faint spectrum hairlines along the bottom edge of the content area
    ctx.fillStyle = A(C.paper, 0.14 + 0.1 * T);
    for (let i = 0; i < 24; i++) { const h = 4 + f.spec[i] * (40 + 50 * T); ctx.fillRect(96 + i * 72, 936 - h, 2, h); }
  }

  /* ------------------------------------------------------------ bar wipes */
  // flat ink curtains with a paper hairline on the leading edge and an accent bar on the trailing edge; two curtains in pre2
  function barWipe(ctx, f, v) {
    const st = f.sec.t, j = Math.round(st / BAR);
    if (j < 1 || j > 3) return;
    const d = st - j * BAR;
    if (d < -0.12 || d > 0.28) return;
    const pin = E.in2(clamp((d + 0.12) / 0.12)), pout = E.out3(clamp(d / 0.28)), W = 1920, H = 1080, vert = j === 2, S = vert ? H : W, rev = j === 3;
    const n = 1 + v;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const del = i * 0.12, lead = E.in2(clamp((d + 0.12 - del * 0.4) / 0.12)) * S, trail = E.out3(clamp((d - del * 0.5) / 0.28)) * S;
      if (lead - trail < 1) continue;
      const X = (u) => (rev ? S - u : u), a0 = X(trail), a1 = X(lead), lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      ctx.fillStyle = i ? C.graphite : C.ink; if (vert) ctx.fillRect(0, lo, W, hi - lo); else ctx.fillRect(lo, 0, hi - lo, H);
      if (d < 0) { ctx.fillStyle = C.paper; if (vert) ctx.fillRect(0, a1 - (rev ? 0 : 1), W, 1.5); else ctx.fillRect(a1 - (rev ? 0 : 1), 0, 1.5, H); }
      else if (!i && pout < 0.98) { ctx.fillStyle = C.accent; if (vert) ctx.fillRect(0, a0 - (rev ? 0 : 6), W, 6); else ctx.fillRect(a0 - (rev ? 0 : 6), 0, 6, H); }
    }
    ctx.restore();
  }

  /* ============================================================== BAR 0 */
  const DIAL_WORDS = ["LOW", "MEDIUM", "HIGH", "EXTRA HIGH"];
  function dial(ctx, cx, cy, R, lvl, bt, f, X) {
    const t = f.t, a0 = 0.75 * PI, sw = 1.5 * PI, hot = lvl > 0.97;
    ctx.save(); ctx.translate(cx, cy);
    if (hot) ctx.rotate(sin(t * 70) * 0.004 * (1 + X.v));
    circ(ctx, 0, 0, R + 40, C.graphite, C.line);
    circ(ctx, 0, 0, R + 14, null, A(C.line, 0.7), 1);
    // four segments (thick hairline arcs), lit as the needle passes
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(0, 0, R - 20, a0 + (i * sw) / 4 + 0.015, a0 + ((i + 1) * sw) / 4 - 0.015);
      ctx.strokeStyle = lvl >= i / 4 ? C.paper : A(C.dim, 0.55); ctx.lineWidth = i === 3 && lvl >= 0.75 ? 8 : 5; ctx.lineCap = "butt"; ctx.stroke();
    }
    for (let i = 0; i <= 40; i++) {
      const a = a0 + (sw * i) / 40, big = i % 10 === 0, mid = i % 5 === 0, r1 = R - 38, r2 = R - (big ? 76 : mid ? 66 : 56);
      hline(ctx, cos(a) * r1, sin(a) * r1, cos(a) * r2, sin(a) * r2, big ? C.paper : C.dim, big ? 2 : 1.2);
    }
    [["LOW", 0.125], ["MED", 0.375], ["HIGH", 0.625], ["XHIGH", 0.875]].forEach(([s, p], i) => {
      const a = a0 + sw * p, on = lvl >= i / 4 && lvl < (i + 1) / 4 + (i === 3 ? 1 : 0);
      txt(ctx, s, cos(a) * (R - 112), sin(a) * (R - 112) + 7, 20, on ? C.paper : C.dim, { align: "center", spacing: 3, weight: 800 });
    });
    // readout plate
    const wi = Math.min(3, Math.floor(lvl * 4 + 0.0001)), flash = lvl > 0.97 ? 0.65 + 0.35 * sin(t * 16) : 1;
    rect(ctx, -170, R * 0.42, 340, 84, C.ink, wi === 3 && lvl > 0.9 ? C.accent : C.line, 1.5, 2);
    lab(ctx, "EFFORT", -150, R * 0.42 + 26, C.dim, { size: 13 });
    txt(ctx, DIAL_WORDS[wi], 0, R * 0.42 + 68, wi === 3 ? 42 : 38, C.paper, { align: "center", spacing: 4, weight: 800, alpha: flash });
    // needle (accent) + hub
    ctx.save(); ctx.rotate(a0 + sw * lvl);
    hline(ctx, -34, 0, R - 40, 0, C.accent, 3.5);
    ctx.restore();
    circ(ctx, 0, 0, 14, C.ink, C.paper, 2);
    ctx.restore();
  }
  function diagram(ctx, kind, w, h, t) { // hairline wireframe diagrams, centred, extents about +-w/2 x +-h/2
    ctx.lineWidth = 1.5; ctx.strokeStyle = C.paper; ctx.lineCap = "butt";
    const sx = w / 220, sy = h / 150;
    ctx.save(); ctx.scale(sx, sy);
    const dot = (x, y, r = 8, fill = false) => { ctx.beginPath(); ctx.rect(x - r, y - r, r * 2, r * 2); if (fill) { ctx.fillStyle = C.paper; ctx.fill(); } ctx.stroke(); };
    if (kind === 0) { // tree
      const nodes = [[0, -52], [-60, 0], [60, 0], [-92, 52], [-30, 52], [30, 52], [92, 52]], edges = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]];
      ctx.beginPath(); edges.forEach(([a, b]) => { ctx.moveTo(nodes[a][0], nodes[a][1]); ctx.lineTo(nodes[b][0], nodes[b][1]); }); ctx.stroke();
      nodes.forEach((n, i) => { ctx.fillStyle = C.graphite; ctx.fillRect(n[0] - 8, n[1] - 8, 16, 16); dot(n[0], n[1], 8, i === 0); });
    } else if (kind === 1) { // flowchart
      rect(ctx, -36, -66, 72, 28, null, C.paper, 1.5, 0); hline(ctx, 0, -38, 0, -14, C.paper, 1.5);
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(40, 14); ctx.lineTo(0, 42); ctx.lineTo(-40, 14); ctx.closePath(); ctx.stroke();
      hline(ctx, -40, 14, -80, 14, C.paper, 1.5); hline(ctx, -80, 14, -80, 44, C.paper, 1.5); hline(ctx, 40, 14, 80, 14, C.paper, 1.5); hline(ctx, 80, 14, 80, 44, C.paper, 1.5);
      rect(ctx, -106, 44, 52, 24, null, C.paper, 1.5, 0); rect(ctx, 54, 44, 52, 24, null, C.paper, 1.5, 0);
    } else if (kind === 2) { // bars + trend
      [26, 44, 38, 70, 96].forEach((hh, i) => { rect(ctx, -74 + i * 31, 60 - hh, 20, hh, i === 4 ? C.paper : null, C.paper, 1.5, 0); });
      ctx.beginPath(); ctx.moveTo(-84, 34); ctx.lineTo(-44, 8); ctx.lineTo(-12, 22); ctx.lineTo(24, -22); ctx.lineTo(74, -56); ctx.stroke();
    } else { // gear-ish ring + satellites
      circ(ctx, 0, 0, 34, null, C.paper, 1.5); circ(ctx, 0, 0, 12, null, C.paper, 1.5);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + t * 0.8; hline(ctx, cos(a) * 34, sin(a) * 34, cos(a) * 52, sin(a) * 52, C.paper, 3); }
      dot(84, 40, 10);
    }
    ctx.restore();
  }
  function bar0(ctx, f, bt, st, P, X) {
    const t = f.t, v = X.v;
    head(ctx, bt, "01 / 04", "EFFORT  ·  DEPTH");
    // rising points (hairline particles)
    const nB = 26 + 18 * v;
    for (let i = 0; i < nB; i++) { const sp = 70 + rnd(i, 1) * 140, y = 960 - ((t * sp * (1 + 0.4 * v) + rnd(i, 3) * 900) % 900), x = rnd(i, 4) * 1700 + 96; ctx.fillStyle = A(C.paper, 0.18 + 0.2 * rnd(i, 5)); ctx.fillRect(x, y, 2 + rnd(i, 6) * 3, 2 + rnd(i, 6) * 3); }
    // effort dial
    const lvl0 = prog(bt, 0.25, v ? 1.0 : 1.25, E.inOut3), over = bt > (v ? 1.0 : 1.25) ? 0.016 * sin(bt * 60) : 0, lvl = clamp(lvl0 + over, 0, 1.03);
    let k = snap(ctx, 600, 540, bt, 0.1, 0.5, 0.88);
    if (k > 0) dial(ctx, 600, 540, 290, lvl, bt, f, X);
    ctx.restore();
    // reasoning panel(s) with cycling hairline diagrams
    const per = v ? 0.3 : 0.6, di = Math.floor(Math.max(0, bt - 0.3) / per), dstart = 0.3 + di * per;
    k = slide(ctx, 120, 0, bt, 0.4, 0.5);
    panel(ctx, 1080, 170, 520, 300, "REASONING", "STEP " + String(1 + di).padStart(2, "0"));
    ctx.save(); ctx.translate(1340, 330); const pk = E.out5(clamp((bt - dstart) / 0.25)); ctx.globalAlpha *= 0.4 + 0.6 * pk; ctx.scale(0.88 + 0.12 * pk, 0.88 + 0.12 * pk); diagram(ctx, di % (v ? 4 : 3), 300, 190, t); ctx.restore();
    ctx.restore();
    if (v) {
      k = slide(ctx, 120, 0, bt, 0.7, 0.5);
      panel(ctx, 1080, 510, 250, 160, "TOK/S", ""); mono(ctx, String(Math.round(1200 + 2600 * prog(bt, 0.3, 1.2))), 1205, 620, 40, C.paper, { align: "center" });
      panel(ctx, 1350, 510, 250, 160, "GPU", ""); mono(ctx, Math.round(60 + 39 * prog(bt, 0.3, 1.2)) + "%", 1475, 620, 40, C.paper, { align: "center" });
      ctx.restore();
    }
    // depth gauge (right edge)
    const DM = v ? 600 : 400, dep = (v ? 40 : 20) + (v ? 470 : 260) * E.inOut2(bt / BAR), dx = 1790, y0 = 180, y1 = 860;
    k = slide(ctx, 120, 0, bt, 0.05, 0.5);
    lab(ctx, "DEPTH", dx, y0 - 26, C.mute, { align: "center", size: 14 });
    hline(ctx, dx, y0, dx, y1, C.paper, 1.5, 0.9);
    for (let m = 0; m <= DM; m += 100) { const y = y0 + (m / DM) * (y1 - y0); hline(ctx, dx - 14, y, dx, y, C.paper, 1.5); mono(ctx, String(m), dx - 24, y + 6, 16, C.mute, { align: "right" }); }
    for (let m = 50; m < DM; m += 100) { const y = y0 + (m / DM) * (y1 - y0); hline(ctx, dx - 7, y, dx, y, C.dim, 1); }
    const my = y0 + (dep / DM) * (y1 - y0);
    ctx.fillStyle = A(C.paper, 0.35); ctx.fillRect(dx + 4, y0, 6, my - y0);
    ctx.fillStyle = C.paper; ctx.beginPath(); ctx.moveTo(dx - 2, my); ctx.lineTo(dx - 20, my - 8); ctx.lineTo(dx - 20, my + 8); ctx.closePath(); ctx.fill();
    mono(ctx, "−" + Math.round(dep) + " m", dx + 8, my + 34, 20, C.paper, { align: "center" });
    ctx.restore();
    P();
  }
  function ps0(bt, f, X) { return { x: 1290, y: 700 + 30 * (bt / BAR), r: 115, shape: "sphere", spin: 0.9, halo: 0.6, energy: 0.6 + 0.3 * X.v }; }

  /* ============================================================== BAR 1 */
  const NETS = {};
  function netLayout(v) {
    if (NETS[v]) return NETS[v];
    const sizes = v ? [4, 6, 7, 7, 6, 4] : [3, 5, 6, 5, 3], x0 = 800, x1 = 1780, nodes = [], edges = [];
    sizes.forEach((n, l) => { for (let i = 0; i < n; i++) nodes.push({ l, i, n, x: x0 + (l * (x1 - x0)) / (sizes.length - 1), y: 250 + ((i + 0.5) * 600) / n }); });
    for (let a = 0; a < nodes.length; a++) for (let b = 0; b < nodes.length; b++) if (nodes[b].l === nodes[a].l + 1) edges.push({ a, b, l: nodes[a].l });
    return (NETS[v] = { sizes, nodes, edges });
  }
  function alarm(ctx, x, y, r, t, amp) {
    ctx.save(); ctx.translate(x + sin(t * 85) * 2.5 * amp, y);
    for (let i = 0; i < 2; i++) for (const sd of [-1, 1]) { const a = (t * 3 + i * 0.5) % 1; ctx.save(); ctx.globalAlpha = (1 - a) * 0.9 * amp; ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r + 22 + a * 50, sd < 0 ? PI * 0.84 : -PI * 0.16, sd < 0 ? PI * 1.16 : PI * 0.16); ctx.stroke(); ctx.restore(); }
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * r * 0.62, -r * 0.82, r * 0.26, PI, TAU); ctx.strokeStyle = C.paper; ctx.lineWidth = 1.5; ctx.stroke(); }
    circ(ctx, 0, 0, r, C.graphite, C.paper, 1.5);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; hline(ctx, cos(a) * r * 0.78, sin(a) * r * 0.78, cos(a) * r * (i % 3 ? 0.88 : 0.92), sin(a) * r * (i % 3 ? 0.88 : 0.92), C.paper, i % 3 ? 1 : 2); }
    hline(ctx, 0, 0, 0, -r * 0.55, C.paper, 2.5); hline(ctx, 0, 0, r * 0.38, r * 0.1, C.paper, 2.5); circ(ctx, 0, 0, 4, C.paper, null);
    ctx.restore();
  }
  function bar1(ctx, f, bt, st, P, X) {
    const t = f.t, v = X.v, N = netLayout(v), tw = (l) => (v ? 0.15 : 0.3) + l * (v ? 0.15 : 0.3), pd = v ? 0.22 : 0.32;
    head(ctx, bt, "02 / 04", "WEIGHTS");
    const wake = (nd) => (nd.l === 0 ? tw(0) : tw(nd.l - 1) + pd);
    ctx.beginPath(); N.edges.forEach((e) => { const a = N.nodes[e.a], b = N.nodes[e.b]; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); });
    ctx.strokeStyle = A(C.paper, 0.12); ctx.lineWidth = 1; ctx.stroke();
    const nL = N.sizes.length;
    for (let l = 0; l < nL - 1; l++) {
      if (bt < tw(l)) continue;
      ctx.beginPath(); N.edges.forEach((e) => { if (e.l !== l) return; const a = N.nodes[e.a], b = N.nodes[e.b], u = clamp((bt - tw(l)) / pd); ctx.moveTo(a.x, a.y); ctx.lineTo(lerp(a.x, b.x, u), lerp(a.y, b.y, u)); });
      ctx.strokeStyle = A(C.paper, 0.5 + 0.2 * f.pulse); ctx.lineWidth = 1.2; ctx.stroke();
      N.edges.forEach((e) => { if (e.l !== l) return; const u = (bt - tw(l)) / pd; if (u < 0 || u > 1.05) return; const a = N.nodes[e.a], b = N.nodes[e.b]; ctx.fillStyle = C.accent; ctx.fillRect(lerp(a.x, b.x, clamp(u)) - 3, lerp(a.y, b.y, clamp(u)) - 3, 6, 6); });
    }
    let awake = 0;
    N.nodes.forEach((nd, idx) => {
      const tn = wake(nd), age = bt - tn, on = age >= 0; if (on) awake++;
      const s = 22 * (on ? 1 + 0.5 * Math.max(0, 1 - age / 0.25) : 1);
      ctx.fillStyle = C.graphite; ctx.fillRect(nd.x - s / 2, nd.y - s / 2, s, s);
      if (on) { ctx.fillStyle = C.paper; ctx.fillRect(nd.x - s / 2, nd.y - s / 2, s, s); ring(ctx, nd.x, nd.y, age, 50, C.paper, 1.2, 0.4); }
      else { ctx.strokeStyle = C.dim; ctx.lineWidth = 1.5; ctx.strokeRect(nd.x - s / 2, nd.y - s / 2, s, s); }
      if ((nd.i + nd.l) % 2 === 0) {
        const zz = (a, col) => { mono(ctx, "z", nd.x + 14, nd.y - 16 + sin(t * 3 + idx) * 2, 16, col, { weight: 800, alpha: a }); mono(ctx, "Z", nd.x + 26, nd.y - 32, 22, col, { weight: 800, alpha: a }); };
        if (age < 0) zz(0.8 * prog(bt, 0, 0.3), C.mute);
        else if (age < 0.4) { zz(1 - age / 0.4, C.mute); const k = prog(age, 0, 0.1, E.out2); ctx.save(); ctx.globalAlpha *= 1 - age / 0.4; hline(ctx, nd.x + 8, nd.y - 8, nd.x + 8 + 40 * k, nd.y - 44 + 0 * k - (-28 * (1 - k)) * 0, C.paper, 1.5); ctx.restore(); }
      }
    });
    // counter
    const total = N.nodes.length, ak = slide(ctx, 0, -30, bt, 0.1, 0.4);
    rect(ctx, 800, 150, 980, 56, C.graphite, awake === total ? C.paper : C.line);
    mono(ctx, "WEIGHTS AWAKE  " + awake + "/" + total, 824, 186, 24, awake === total ? C.paper : C.mute);
    mono(ctx, awake === total ? "SLEEP: NEVER" : "SLEEP: ...", 1756, 186, 22, awake === total ? C.accent : C.dim, { align: "right" });
    ctx.restore();
    // alarm(s)
    const ringAmp = (b) => 0.35 + 0.65 * (sin(bt * 11 + b) > 0 ? 1 : 0.4);
    let k = snap(ctx, 330, 300, bt, 0.0, 0.4, 0.8);
    alarm(ctx, 330, 300, v ? 95 : 105, t, ringAmp(0)); lab(ctx, "ALARM  06:00", 330, 440, C.mute, { align: "center", size: 14 }); ctx.restore();
    if (v) { k = snap(ctx, 140, 470, bt, 0.15, 0.4, 0.8); alarm(ctx, 140, 470, 52, t + 0.3, ringAmp(1)); ctx.restore(); k = snap(ctx, 520, 470, bt, 0.28, 0.4, 0.8); alarm(ctx, 520, 470, 58, t + 0.6, ringAmp(2)); ctx.restore(); }
    P();
  }
  function ps1(bt, f, X) { return { x: 330, y: 700, r: 110, shape: "sphere", spin: 1.2, halo: 0.7, energy: 0.7 + 0.2 * X.v }; }

  /* ============================================================== BAR 2 */
  const PROB = ["0.99", "0.97", "0.93", "0.99", "0.88", "0.95", "0.91"];
  const TOK = ["Ev", "ery", "to", "ken", "earns", "its", "place"];
  const GAP = [0, 0, 1, 0, 1, 1, 1];
  let TLAY = null;
  function tokenLayout(ctx) {
    if (TLAY) return TLAY;
    ctx.save(); ctx.font = "800 72px Inter, 'Liberation Sans', sans-serif";
    const w = TOK.map((s) => ctx.measureText(s).width + 56); ctx.restore();
    let total = 0; w.forEach((x, i) => (total += x + (i ? (GAP[i] ? 32 : 8) : 0)));
    let x = (1920 - total) / 2; const xs = w.map((ww, i) => { if (i) x += GAP[i] ? 32 : 8; const c = x + ww / 2; x += ww; return c; });
    return (TLAY = { w, xs });
  }
  const DECOYS = [
    [["um", 3, 0.84, -1], ["uh", 5, 1.38, 1]],
    [["um", 2, 0.42, -1], ["uh", 4, 0.72, 1], ["like", 3, 0.58, -1], ["so", 5, 0.96, 1], ["well", 6, 1.1, -1]],
  ];
  const STARTS = [[-260, 140], [2200, 520], [900, -260], [-260, 760], [2200, 200], [300, -240], [1650, -260]];
  const STREAM = ["the", "ing", "tion", "a", "un", "re", "of", "er", "al", "en", "to", "s", "ly", "ed", "in", "ous"];
  function chip(ctx, x, y, w, h, label, size, filled, dim) {
    rect(ctx, x - w / 2, y - h / 2, w, h, filled ? C.paper : C.graphite, dim ? C.dim : C.paper, 1.5, 3);
    txt(ctx, label, x, y + size * 0.34, size, filled ? C.ink : dim ? C.dim : C.paper, { align: "center", weight: 800 });
  }
  function bar2(ctx, f, bt, st, P, X) {
    const t = f.t, v = X.v, L = tokenLayout(ctx), rowY = 360, h = 124;
    head(ctx, bt, "03 / 04", "TOKENS");
    const tl = (i) => (v ? 0.3 + i * 0.15 : 0.3 + i * 0.27);
    // stream of small tokens in the back (hairline boxes, mono)
    const rows = 2 + 2 * v;
    for (let r = 0; r < rows; r++) {
      const y = 170 + r * 40, dir = r % 2 ? 1 : -1, sp = 140 + 110 * r + 120 * v;
      for (let i = 0; i < 12; i++) {
        const idx = (r * 5 + i) % STREAM.length, w = 40 + STREAM[idx].length * 12, px = (((i * 200 + t * sp * dir) % 2400) + 2400) % 2400 - 240;
        ctx.save(); ctx.globalAlpha = 0.5; rect(ctx, px, y, w, 28, null, A(C.paper, 0.22), 1, 0); mono(ctx, STREAM[idx], px + w / 2, y + 20, 16, A(C.paper, 0.5), { align: "center", weight: 600 }); ctx.restore();
      }
    }
    // slots
    for (let i = 0; i < 7; i++) {
      const x = L.xs[i], w = L.w[i], act = bt >= tl(i) - 0.32 && bt < tl(i), done = bt >= tl(i);
      if (!done) { ctx.save(); ctx.setLineDash([8, 7]); ctx.lineDashOffset = -t * 24; rect(ctx, x - w / 2, rowY - h / 2, w, h, null, act ? C.accent : A(C.paper, 0.4), act ? 2 : 1.2, 3); ctx.restore(); }
    }
    // landed
    const full = bt >= tl(6) + 0.2, sh = prog(bt, tl(6) + 0.2, tl(6) + 0.8, E.inOut2);
    for (let i = 0; i < 7; i++) {
      if (bt < tl(i)) continue;
      const age = bt - tl(i), x = L.xs[i], sq = 1 + 0.14 * Math.exp(-age * 10) * cos(age * 26), wave = full ? 6 * f.pulse * (0.4 + 0.6 * sin(i)) : 0;
      ctx.save(); ctx.translate(x, rowY - wave); ctx.scale(sq, 2 - sq); chip(ctx, 0, 0, L.w[i], h, TOK[i], 72, true, false); ctx.restore();
      ring(ctx, x, rowY, age, L.w[i] * 0.7, C.paper, 1.5, 0.4); pts(ctx, x, rowY, age, 14, 110, 4);
      const pk = prog(age, 0.12, 0.4);
      if (pk > 0) { ctx.save(); ctx.globalAlpha *= pk; mono(ctx, "p " + PROB[i], x, rowY + h / 2 + 34, 20, C.mute, { align: "center" }); hline(ctx, x - L.w[i] / 2, rowY + h / 2 + 10, x + L.w[i] / 2, rowY + h / 2 + 10, C.line, 1); ctx.restore(); }
    }
    // flying
    for (let i = 0; i < 7; i++) {
      const T0 = tl(i) - 0.5; if (bt < T0 || bt >= tl(i)) continue;
      const u = clamp((bt - T0) / 0.5), e = E.in2(u) * 0.35 + E.out3(u) * 0.65, s0 = STARTS[i], px = L.xs[i], py = rowY, cx = (s0[0] + px) / 2, cy = Math.min(s0[1], py) - 200;
      const x = (1 - e) * (1 - e) * s0[0] + 2 * (1 - e) * e * cx + e * e * px, y = (1 - e) * (1 - e) * s0[1] + 2 * (1 - e) * e * cy + e * e * py;
      ctx.save(); ctx.globalAlpha = 0.25 * (1 - u); hline(ctx, x, y, lerp(x, s0[0], 0.25), lerp(y, s0[1], 0.25), C.paper, 3); ctx.restore();
      ctx.save(); ctx.translate(x, y); ctx.rotate((1 - u) * (i % 2 ? 0.5 : -0.5)); chip(ctx, 0, 0, L.w[i], h, TOK[i], 72, false, false); ctx.restore();
    }
    // rejected filler tokens
    DECOYS[v].forEach(([word, slot, tb, side], di) => {
      const T0 = tb - 0.38, age = bt - tb; if (bt < T0 || age > 0.9) return;
      const px = L.xs[slot], py = rowY - 66, w = 100 + word.length * 14;
      let x, y, rot, al = 1;
      if (age < 0) { const u = E.in2(clamp((bt - T0) / 0.38)); x = lerp(side < 0 ? -200 : 2100, px, u); y = lerp(220 + 120 * di % 300, py, u); rot = (1 - u) * side * 0.6; }
      else { x = px + side * -1 * 700 * age; y = py - 240 * age + 1700 * age * age; rot = -side * age * 5; al = 1 - clamp((age - 0.5) / 0.4); }
      ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y); ctx.rotate(rot); chip(ctx, 0, 0, w, 76, word, 40, false, true); ctx.restore();
      if (age >= 0) { const k = prog(age, 0, 0.12); ctx.save(); ctx.translate(px, py - 56); ctx.globalAlpha *= (1 - clamp((age - 0.45) / 0.35)) * k; ctx.strokeStyle = C.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-16, -16); ctx.lineTo(16, 16); ctx.moveTo(16, -16); ctx.lineTo(-16, 16); ctx.stroke(); ctx.restore(); ring(ctx, px, py - 56, age, 90, C.accent, 1.5, 0.35); }
    });
    if (full) {
      const ux0 = L.xs[0] - L.w[0] / 2, ux1 = L.xs[6] + L.w[6] / 2, uy = rowY + h / 2 + 62;
      ctx.fillStyle = C.accent; ctx.fillRect(ux0, uy, (ux1 - ux0) * sh, 3);
    }
    // counter
    const n = TOK.reduce((a, _, i) => a + (bt >= tl(i) ? 1 : 0), 0);
    let k = slide(ctx, 80, 0, bt, 0.1, 0.4);
    rect(ctx, 1480, 740, 344, 76, C.graphite, C.line); lab(ctx, "TOKENS", 1504, 768, C.dim, { size: 13 }); mono(ctx, "×" + n, 1800, 800, 40, C.paper, { align: "right", weight: 700 });
    ctx.restore();
    P();
  }
  function ps2(bt, f, X) { return { x: 960, y: 760, r: 100, shape: "plane", spin: 0.9, pitch: 0.5, halo: 0.4, energy: 0.7 + 0.2 * X.v }; }

  /* ============================================================== BAR 3 */
  const CR = [[-40, 600], [260, 600], [260, 360], [620, 360], [620, 740], [980, 740], [980, 470], [1340, 470], [1340, 690], [1700, 690], [1700, 300], [1990, 300]];
  function polyPoint(pts, d) {
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= l) return [lerp(a[0], b[0], d / l), lerp(a[1], b[1], d / l)]; d -= l; }
    return pts[pts.length - 1];
  }
  const DECOR = (function () {
    const out = [];
    for (let i = 0; i < 18; i++) {
      let x = 96 + rnd(i, 1) * 1728, y = 150 + rnd(i, 2) * 760; const pts = [[x, y]]; let len = 0;
      for (let s = 0; s < 3; s++) { const nx = s % 2 ? x : x + (rnd(i, 10 + s) - 0.5) * 560, ny = s % 2 ? y + (rnd(i, 10 + s) - 0.5) * 400 : y; len += Math.abs(nx - x) + Math.abs(ny - y); x = nx; y = ny; pts.push([x, y]); }
      out.push({ pts, len: Math.max(60, len), sp: 260 + 360 * rnd(i, 20) });
    }
    return out;
  })();
  const CIRC = (function () {
    const segs = [], cum = [0];
    for (let i = 0; i < CR.length - 1; i++) { const a = CR[i], b = CR[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push({ a, b, len }); cum.push(cum[i] + len); }
    const total = cum[cum.length - 1];
    const posAt = (d) => { d = clamp(d, 0, total); let i = 0; while (i < segs.length - 1 && d > cum[i + 1]) i++; const u = (d - cum[i]) / segs[i].len, s = segs[i]; return [lerp(s.a[0], s.b[0], u), lerp(s.a[1], s.b[1], u)]; };
    const decs = [[0, 0.8, [[0, -120], [-100, 0]]], [1, 0.5, [[-140, 0], [0, -80]]], [2, 0.4, [[0, -150], [120, 0]]], [3, 0.6, [[-150, 0], [0, 180]]], [4, 0.5, [[0, 90], [100, 0]]],
      [5, 0.5, [[150, 0], [0, -170], [110, 0]]], [6, 0.5, [[0, -150], [100, 0]]], [7, 0.5, [[-170, 0], [0, 110]]], [9, 0.35, [[150, 0], [0, 90]]], [8, 0.6, [[0, -110], [100, 0]]]].map(([si, u, steps]) => {
      const s = segs[si], d0 = cum[si] + s.len * u, p0 = posAt(d0), pts = [p0]; let len = 0;
      steps.forEach(([dx, dy]) => { const q = pts[pts.length - 1]; pts.push([q[0] + dx, q[1] + dy]); len += Math.abs(dx) + Math.abs(dy); });
      return { d0, pts, len };
    });
    const gates = [[380, "AND"], [900, "OR"], [1500, "NOT"], [2150, "XOR"], [2700, "AND"], [3250, "NOT"]];
    return { segs, cum, total, posAt, decs, gates };
  })();
  function polyPartial(ctx, pts, dist) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); let rem = dist;
    for (let i = 1; i < pts.length && rem > 0; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = Math.min(1, rem / l); ctx.lineTo(lerp(a[0], b[0], u), lerp(a[1], b[1], u)); rem -= l; }
  }
  function gateShape(ctx, kind, on, sc) {
    ctx.save(); ctx.scale(sc, sc); ctx.beginPath();
    if (kind === "NOT") { ctx.moveTo(-26, -24); ctx.lineTo(24, 0); ctx.lineTo(-26, 24); ctx.closePath(); ctx.moveTo(40, 0); ctx.arc(32, 0, 8, 0, TAU); }
    else if (kind === "OR" || kind === "XOR") { ctx.moveTo(-30, -26); ctx.quadraticCurveTo(10, -28, 34, 0); ctx.quadraticCurveTo(10, 28, -30, 26); ctx.quadraticCurveTo(-12, 0, -30, -26); ctx.closePath(); if (kind === "XOR") { ctx.moveTo(-40, -24); ctx.quadraticCurveTo(-22, 0, -40, 24); } }
    else { ctx.moveTo(-30, -26); ctx.lineTo(4, -26); ctx.arc(4, 0, 26, -PI / 2, PI / 2); ctx.lineTo(-30, 26); ctx.closePath(); }
    ctx.fillStyle = C.graphite; ctx.fill(); ctx.strokeStyle = on ? C.paper : C.dim; ctx.lineWidth = on ? 2.5 : 1.5; ctx.stroke();
    if (on) { ctx.fillStyle = A(C.paper, 0.25); ctx.fill(); }
    ctx.restore();
  }
  function bar3(ctx, f, bt, st, P, X) {
    const t = f.t, v = X.v, Cc = CIRC;
    head(ctx, bt, "04 / 04", "LOGIC");
    const v0 = v ? 700 : 400, v1 = v ? 3200 : 3700, sOf = (b) => v0 * b + ((v1 - v0) * b * b * b) / (3 * BAR * BAR);
    const head0 = sOf(bt), zoomK = prog(bt, 1.45, 2.4, E.in3);
    ctx.save();
    ctx.translate(960, 540); ctx.scale(1 + 1.5 * zoomK, 1 + 1.5 * zoomK); ctx.rotate(0.04 * zoomK * (v ? 1.5 : 1)); ctx.translate(-960, -540);
    // faint board: traces with data packets, chips
    ctx.strokeStyle = A(C.paper, 0.2); ctx.lineWidth = 1.2; ctx.lineJoin = "miter";
    DECOR.forEach((D, i) => {
      ctx.beginPath(); ctx.moveTo(D.pts[0][0], D.pts[0][1]); for (let q = 1; q < D.pts.length; q++) ctx.lineTo(D.pts[q][0], D.pts[q][1]); ctx.stroke();
      const e = D.pts[D.pts.length - 1]; ctx.strokeRect(e[0] - 4, e[1] - 4, 8, 8);
      for (let p = 0; p < 2; p++) { const d = (t * D.sp * (1 + 0.8 * v) + p * D.len / 2) % D.len, pp = polyPoint(D.pts, d); ctx.fillStyle = A(C.paper, 0.75); ctx.fillRect(pp[0] - 2.5, pp[1] - 2.5, 5, 5); }
    });
    [[96, 760, 170, 100], [1000, 170, 190, 110], [1480, 780, 200, 90], [1560, 150, 170, 100], [700, 170, 150, 100], [1180, 590, 160, 90]].forEach(([x, y, w, h], i) => {
      rect(ctx, x, y, w, h, C.graphite, A(C.paper, 0.3), 1.2, 2);
      ctx.fillStyle = A(C.paper, 0.3); for (let p = 0; p < 6; p++) { ctx.fillRect(x + 14 + p * ((w - 28) / 5.5), y - 8, 3, 8); ctx.fillRect(x + 14 + p * ((w - 28) / 5.5), y + h, 3, 8); }
      ctx.fillStyle = V.hash(i + Math.floor(t * 4)) > 0.5 ? C.accent : A(C.paper, 0.3); ctx.fillRect(x + 18, y + 18, 6, 6);
    });
    // dead-end branches + scouts
    const tOf = (s) => { let lo = 0, hi = BAR * 1.2; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; sOf(m) < s ? (lo = m) : (hi = m); } return lo; };
    const use = v ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0, 2, 3, 5, 7, 8];
    use.forEach((di) => {
      const D = Cc.decs[di], tb = tOf(D.d0), spd = 2100 * (v ? 1.3 : 1), sc = Math.max(0, (bt - tb) * spd), end = D.pts[D.pts.length - 1];
      polyPartial(ctx, D.pts, D.len); ctx.strokeStyle = A(C.paper, 0.3); ctx.lineWidth = 2; ctx.lineCap = "butt"; ctx.stroke();
      if (sc > 0) {
        const hit = sc >= D.len, age = (sc - D.len) / spd;
        polyPartial(ctx, D.pts, Math.min(sc, D.len)); ctx.strokeStyle = hit ? A(C.paper, Math.max(0.3, 0.9 - age)) : C.paper; ctx.lineWidth = 2; ctx.stroke();
        if (!hit) { const p = polyPoint(D.pts, sc); ctx.fillStyle = C.paper; ctx.fillRect(p[0] - 4, p[1] - 4, 8, 8); }
        else if (age < 0.5) { const k = prog(age, 0, 0.1); ctx.save(); ctx.translate(end[0], end[1]); ctx.globalAlpha *= (1 - age / 0.5) * k; ctx.strokeStyle = C.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, 9); ctx.moveTo(9, -9); ctx.lineTo(-9, 9); ctx.stroke(); ctx.restore(); ring(ctx, end[0], end[1], age, 60, C.accent, 1.5, 0.4); }
      }
    });
    // main route
    ctx.beginPath(); ctx.moveTo(CR[0][0], CR[0][1]); for (let i = 1; i < CR.length; i++) ctx.lineTo(CR[i][0], CR[i][1]);
    ctx.lineJoin = "miter"; ctx.strokeStyle = A(C.paper, 0.35); ctx.lineWidth = 3; ctx.stroke();
    const nP = v ? 3 : 1;
    for (let p = nP - 1; p >= 0; p--) {
      const dd = sOf(Math.max(0, bt - p * 0.12));
      ctx.beginPath(); ctx.moveTo(CR[0][0], CR[0][1]); let rem = dd;
      for (let i = 0; i < Cc.segs.length && rem > 0; i++) { const s = Cc.segs[i], u = Math.min(1, rem / s.len); ctx.lineTo(lerp(s.a[0], s.b[0], u), lerp(s.a[1], s.b[1], u)); rem -= s.len; }
      ctx.strokeStyle = p ? A(C.paper, 0.6) : C.accent; ctx.lineWidth = p ? 2.5 : 4; ctx.stroke();
      ctx.strokeStyle = C.paper; ctx.lineWidth = 1.2; ctx.stroke();
      const hp = Cc.posAt(dd); V.glow(ctx, hp[0], hp[1], 90 - 15 * p, p ? C.paper : C.accent, p ? 0.45 : 0.7); ctx.fillStyle = C.white; ctx.fillRect(hp[0] - 5, hp[1] - 5, 10, 10);
      const fr = Math.floor(t * 30);
      for (let q = 1; q <= 9; q++) { const sp = Cc.posAt(dd - q * 34 - rnd(q, fr) * 30), sz = Math.max(2, 9 - q) * (v ? 1.2 : 1); ctx.fillStyle = A(q % 3 ? C.paper : C.accent, 0.9); ctx.fillRect(sp[0] + (rnd(q, fr + 1) - 0.5) * 30 - sz / 2, sp[1] + (rnd(q, fr + 2) - 0.5) * 30 - sz / 2, sz, sz); }
    }
    Cc.gates.forEach(([gd, kind], i) => {
      const p = Cc.posAt(gd), pass = bt - tOf(gd), on = pass >= 0, sc = on ? 1 + 0.35 * Math.max(0, 1 - pass / 0.25) : 1;
      ctx.save(); ctx.translate(p[0], p[1]); gateShape(ctx, kind, on, sc); ctx.restore();
      if (on) ring(ctx, p[0], p[1], pass, 80, C.paper, 1.5, 0.4);
    });
    ctx.restore();
    // pace readout
    { const sp = v0 + (v1 - v0) * (bt / BAR) * (bt / BAR), kk = snap(ctx, 330, 150, bt, 0.05, 0.4, 0.9);
      rect(ctx, 96, 164, 380, 96, C.graphite, C.line); lab(ctx, "PACE", 116, 192, C.dim, { size: 13 });
      mono(ctx, String(Math.round(sp)).padStart(4, "0"), 116, 242, 52, C.paper, { weight: 700 }); mono(ctx, "TOK/S", 456, 242, 20, C.mute, { align: "right" });
      ctx.fillStyle = C.accent; ctx.fillRect(97, 257, 378 * clamp(sp / v1), 3); ctx.restore(); }
    // riser rings contracting towards the centre, faster and faster
    const ph = 1.5 * bt + (8.5 * bt * bt) / (2 * BAR);
    for (let i = 0; i < 3; i++) { const u = (ph + i / 3) % 1, a = (1 - u) * (0.12 + 0.5 * zoomK); ctx.strokeStyle = A(C.paper, a); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(960, 540, 1250 * (1 - u) + 40, 0, TAU); ctx.stroke(); }
    if (zoomK > 0) {
      ctx.save(); ctx.translate(960, 540); ctx.lineCap = "butt";
      for (let i = 0; i < 60 + 40 * v; i++) {
        const a = rnd(i, 1) * TAU, r1 = 200 + 700 * rnd(i, 2) * (1 - 0.5 * zoomK), r2 = r1 + 200 + 800 * zoomK * rnd(i, 3);
        ctx.strokeStyle = A(C.paper, (0.2 + 0.5 * rnd(i, 4)) * zoomK); ctx.lineWidth = 1.5 + 1.5 * rnd(i, 5); ctx.beginPath(); ctx.moveTo(cos(a) * r1, sin(a) * r1 * 0.62); ctx.lineTo(cos(a) * r2, sin(a) * r2 * 0.62); ctx.stroke();
      }
      ctx.restore();
    }
    P();
  }
  function ps3(bt, f, X) {
    const zk = prog(bt, 1.45, 2.4, E.in3);
    return { x: 1280 + (960 - 1280) * zk, y: 600 + (540 - 600) * zk, r: 110 + 760 * zk * zk, shape: zk > 0.2 ? "sphere" : "torus", spin: 1.6, halo: 0.8 * (1 - zk), glow: 0.5 + zk, energy: 0.8 + 0.2 * zk };
  }

  /* ============================================================ dispatcher */
  const BARS = [{ draw: bar0, ps: ps0 }, { draw: bar1, ps: ps1 }, { draw: bar2, ps: ps2 }, { draw: bar3, ps: ps3 }];

  function draw(ctx, f) {
    const v = f.sec.name === "pre2" ? 1 : 0;
    const st = Math.max(0, f.sec.t), k = clamp(Math.floor(st / BAR), 0, 3), bt = st - k * BAR;
    const T = clamp(st / 9.6), riser = k === 3 ? E.in2(clamp(bt / BAR)) : 0;
    const X = { v, T, k, bt, riser };
    // camera: shake grows with the build, push-in on every bar line
    const A0 = (0.4 + 3.5 * T * T + 14 * riser * riser) * (1 + 0.9 * v);
    const sx = V.noise(f.t * 34, 1 + v * 5) * A0, sy = V.noise(f.t * 34, 7 + v * 5) * A0;
    const punch = 0.08 * (1 - E.out5(clamp(bt / 0.3))), sc = 1 + (2.4 * A0) / 1920 + punch + 0.012 * (bt / BAR);
    ctx.save(); ctx.translate(960 + sx, 540 + sy); ctx.scale(sc, sc); ctx.translate(-960, -540);
    drawBG(ctx, f, k, bt, X);
    const B = BARS[k], cur = Object.assign({}, PDEF, B.ps(bt, f, X));
    let state = cur, extra = {};
    if (k > 0) {
      const prev = Object.assign({}, PDEF, BARS[k - 1].ps(BAR, f, X)), e = E.out5(clamp(bt / 0.5));
      state = pblend(prev, cur, e);
      if (prev.shape !== cur.shape) { state.shape = prev.shape; extra = { to: cur.shape, k: clamp(bt / 0.6), stagger: 0.55 }; }
    }
    if (k === 0) state.r *= 0.7 + 0.3 * E.out5(clamp((bt - 0.1) / 0.5));
    B.draw(ctx, f, bt, state, () => presence(ctx, f, state, extra), X);
    ctx.restore();
    // zoom echo: ghost trails pulling towards the centre during the riser (stronger in pre2)
    if (riser > 0.12 || (v && T > 0.55)) {
      const amt = clamp(Math.max(riser, v ? (T - 0.55) * 1.2 : 0)), cvs = ctx.canvas, sc0 = cvs.width / 1920;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      (v ? [1.08] : [1.06]).forEach((z) => { ctx.globalAlpha = 0.26 * amt * (1 + 0.5 * v); const w = cvs.width * z, h = cvs.height * z; ctx.drawImage(cvs, 0, 0, cvs.width, cvs.height, (cvs.width - w) / 2, (cvs.height - h) / 2, w, h); });
      ctx.restore();
    }
    if (f.kick > 0.02) { ctx.fillStyle = A(C.paper, 0.06 * f.kick * (0.5 + T) * (1 + v)); ctx.fillRect(0, 0, 1920, 1080); }
    barWipe(ctx, f, v);
    if (riser > 0.02) { ctx.globalAlpha = 0.7 * riser * riser; ctx.drawImage(edgeImg(), 0, 0, 1920, 1080); ctx.globalAlpha = 1; }
    const fl = k === 3 ? prog(bt, 2.1, 2.4, E.in3) : 0;
    if (fl > 0) { ctx.fillStyle = A(C.paper, 0.95 * fl); ctx.fillRect(0, 0, 1920, 1080); }
  }

  V.register(["pre1", "pre2"], { draw });
})();
