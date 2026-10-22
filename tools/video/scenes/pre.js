/* pre1 (28.8 - 38.4 s) and pre2 (81.6 - 91.2 s): the build-up into the chorus. Same four sung lines, pre2 is bigger/faster/denser.
 *   bar 0 "Extra high effort, thinking deep"  effort dial sweeps to EXTRA HIGH, diver depth gauge, bubbles, thought clouds
 *   bar 1 "Weights awake that never sleep"    neural net wakes layer by layer, zzz crossed out, alarm clock(s) ring
 *   bar 2 "Every token earns its place"       tokens fly in and snap into slots (coin sparkle), filler tokens get bounced
 *   bar 3 "Watch the logic find its pace"     circuit maze, pulse races (scouts hit dead ends), tunnel zoom + riser, white-out
 * Everything is a pure function of time.
 */
(function () {
  "use strict";
  const V = window.V;
  const { clamp, lerp, ease: E, TAU } = V;
  const INK = "#12163a", PAPER = "#fff4e0";
  const BAR = 2.4, PI = Math.PI, sin = Math.sin, cos = Math.cos;
  const MONO = V.MONO;

  /* ------------------------------------------------------------------ helpers */
  const rnd = (a, b = 0) => V.rand(a, b);
  const prog = (bt, a, b, e = E.out3) => e(clamp((bt - a) / (b - a)));
  const pop = (bt, t0, d = 0.45) => (bt < t0 ? 0 : E.outBack(clamp((bt - t0) / d)));
  function fillStroke(ctx, fill, lw = 6, stroke = INK) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); }
  }
  function rrect(ctx, x, y, w, h, r, fill, lw = 6, stroke = INK) { V.rr(ctx, x, y, w, h, r); fillStroke(ctx, fill, lw, stroke); }
  function circle(ctx, x, y, r, fill, lw = 6, stroke = INK) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.01, r), 0, TAU); fillStroke(ctx, fill, lw, stroke); }
  function shadowRR(ctx, x, y, w, h, r, dx = 10, dy = 14, a = 0.38) { V.rr(ctx, x + dx, y + dy, w, h, r); ctx.fillStyle = `rgba(2,4,22,${a})`; ctx.fill(); }
  function line(ctx, x1, y1, x2, y2, col, w) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.stroke(); }
  function txt(ctx, s, x, y, size, color, o = {}) { V.text(ctx, s, x, y, Object.assign({ size, color }, o)); }
  function mono(ctx, s, x, y, size, color, o = {}) { V.text(ctx, s, x, y, Object.assign({ size, color, font: MONO, weight: 700 }, o)); }
  function enter(ctx, cx, cy, bt, t0, d = 0.45, from = 0.55) {
    ctx.save();
    const k = pop(bt, t0, d), s = lerp(from, 1, k);
    ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
    ctx.globalAlpha *= clamp((bt - t0) / 0.1);
    return k;
  }
  function slide(ctx, dx, dy, bt, t0, d = 0.55, ease = E.outBack) {
    ctx.save();
    const k = bt < t0 ? 0 : ease(clamp((bt - t0) / d));
    ctx.translate(dx * (1 - k), dy * (1 - k));
    ctx.globalAlpha *= clamp((bt - t0) / 0.1);
    return k;
  }
  function sparkle(ctx, x, y, r, col, rot = 0, a = 1) {
    if (r <= 0.5) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= a; ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.22 : r, an = (i * PI) / 4 - PI / 2; ctx.lineTo(cos(an) * rr, sin(an) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function burst(ctx, x, y, age, cols, n = 10, R = 120, size = 9) {
    if (age < 0 || age > 0.7) return;
    const k = E.out3(age / 0.7), al = 1 - age / 0.7;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU + rnd(i, 3) * 0.6, d = R * (0.5 + 0.5 * rnd(i, 4)) * k, col = cols[i % cols.length];
      if (i % 3 === 0) sparkle(ctx, x + cos(an) * d, y + sin(an) * d, size * 1.5 * al, col, an, 1);
      else { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + cos(an) * d, y + sin(an) * d, size * al, 0, TAU); ctx.fill(); }
    }
  }
  function ring(ctx, x, y, age, R, col, w = 8, dur = 0.6) {
    if (age < 0 || age > dur) return;
    const k = E.out3(age / dur);
    ctx.save(); ctx.globalAlpha *= 1 - age / dur; ctx.strokeStyle = col; ctx.lineWidth = w * (1 - k * 0.7); ctx.beginPath(); ctx.arc(x, y, R * k, 0, TAU); ctx.stroke(); ctx.restore();
  }
  function check(ctx, x, y, sc, k, col, lw = 9) {
    if (k <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = lw; ctx.strokeStyle = col;
    const p = [[-14, 1], [-4, 12], [16, -12]], k1 = clamp(k * 2), k2 = clamp(k * 2 - 1);
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(lerp(p[0][0], p[1][0], k1), lerp(p[0][1], p[1][1], k1));
    if (k2 > 0) ctx.lineTo(lerp(p[1][0], p[2][0], k2), lerp(p[1][1], p[2][1], k2));
    ctx.stroke(); ctx.restore();
  }
  const toCanvas = (st, f, p) => {
    const hover = sin(f.t * 2.4) * 7, sx = st.s * (1 + st.squash), sy = st.s * (1 - st.squash);
    const lx = p.x * sx, ly = p.y * sy, c = cos(st.rot), s = sin(st.rot);
    return { x: st.x + lx * c - ly * s, y: st.y + hover * st.s + lx * s + ly * c };
  };

  /* ------------------------------------------------------------- Pix wrapper */
  const PDEF = { x: 960, y: 600, s: 0.7, rot: 0, armL: 16, armR: 16, elbowL: 14, elbowR: 14, squash: 0, look: [0, 0] };
  function blendState(a, b, e) {
    const o = {};
    for (const k in b) {
      const bv = b[k], av = a[k];
      if (typeof bv === "number" && typeof av === "number") o[k] = av + (bv - av) * e;
      else if (Array.isArray(bv) && Array.isArray(av)) o[k] = bv.map((x, i) => av[i] + (x - av[i]) * e);
      else o[k] = bv;
    }
    return o;
  }
  function pixDraw(ctx, f, o) {
    const sp = f.spec, bars = [sp[1], sp[3], sp[5], sp[8], sp[11]].map((v) => clamp(v * 1.6));
    return V.Pix.draw(ctx, Object.assign({ t: f.t, mouth: f.a.vox * 1.4, bars, pulse: f.pulse }, o));
  }

  /* -------------------------------------------------------------- background */
  /** Cached full-size gradient + glow for a section palette. */
  function bgImg(name, pal) {
    return V.cache("p_pre_bg_" + name, 1920, 1080, (g) => {
      g.fillStyle = V.vgrad(g, 0, 1080, pal.bg0, pal.bg1); g.fillRect(0, 0, 1920, 1080);
      const gr = g.createRadialGradient(960, 560, 0, 960, 560, 1000), a = 0.2;
      gr.addColorStop(0, V.rgba(pal.a1, a)); gr.addColorStop(0.25, V.rgba(pal.a1, a * 0.55)); gr.addColorStop(0.6, V.rgba(pal.a1, a * 0.14)); gr.addColorStop(1, V.rgba(pal.a1, 0));
      g.globalCompositeOperation = "lighter"; g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080); g.globalCompositeOperation = "source-over";
    });
  }
  function edgeImg() {
    return V.cache("p_pre_edge", 1920, 1080, (g) => { const gr = g.createRadialGradient(960, 540, 380, 960, 540, 1250); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(255,255,255,1)"); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080); });
  }
  function deepImg() {
    return V.cache("p_pre_deep", 1920, 1080, (g) => { g.fillStyle = V.vgrad(g, 0, 1080, "rgba(10,40,130,0.5)", "rgba(2,6,40,1)"); g.fillRect(0, 0, 1920, 1080); });
  }
  function drawBG(ctx, f, k, bt, X) {
    const t = f.t, pal = f.pal, T = X.T, v = X.v;
    ctx.drawImage(bgImg(f.sec.name, pal), 0, 0, 1920, 1080);
    // sunburst rays (faster / stronger as the build goes on)
    ctx.save(); ctx.translate(960, 540); ctx.rotate(t * (0.06 + 0.12 * T + 0.1 * v));
    const nR = 16;
    for (let i = 0; i < nR; i++) {
      const a = (i / nR) * TAU, w = TAU / nR * 0.3;
      ctx.fillStyle = V.rgba(i % 2 ? pal.a1 : pal.a2, 0.035 + 0.075 * T + 0.02 * f.pulse);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cos(a - w) * 1700, sin(a - w) * 1700); ctx.lineTo(cos(a + w) * 1700, sin(a + w) * 1700); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // dot grid, ripples travel outward faster with the build
    ctx.fillStyle = pal.a2;
    const sc = (t * (16 + 30 * T)) % 60;
    for (let gx = -1; gx < 33; gx++) for (let gy = 0; gy < 19; gy++) {
      const x = gx * 60 - sc + 60, y = gy * 60 + 30, d = Math.hypot(x - 960, y - 560), w = 0.5 + 0.5 * sin(d / 100 - t * (3 + 5 * T));
      ctx.globalAlpha = 0.06 + 0.22 * w * w * (0.5 + f.pulse * 0.5);
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    // shockwave on every beat
    { const bp = f.beatP, a = (1 - bp) * (0.08 + 0.22 * T) * (1 + 0.8 * v); ctx.strokeStyle = V.rgba(pal.a1, a); ctx.lineWidth = 10 + 30 * (1 - bp); ctx.beginPath(); ctx.arc(960, 560, 120 + bp * 1300, 0, TAU); ctx.stroke(); }
    // speed streaks (more of them, and earlier, in pre2)
    { const dens = Math.pow(T, 1.4) * (1 + 1.8 * v) + (v ? 0.25 : 0) + (X.riser || 0) * 0.8, n = Math.min(70, Math.floor(8 + 46 * dens));
      for (let i = 0; i < n; i++) {
        const sp = 1400 + 2200 * rnd(i, 7), len = 160 + 420 * rnd(i, 8), x = ((f.t * sp + rnd(i, 9) * 2600) % 2800) - 400, y = rnd(i, 10) * 1080;
        ctx.fillStyle = V.rgba(i % 3 ? "#ffffff" : pal.a3, 0.10 + 0.22 * rnd(i, 11)); ctx.fillRect(x, y, len, 2 + 3 * rnd(i, 12));
      } }
    // spectrum fringe along the top and bottom edges
    for (let i = 0; i < 24; i++) {
      const s = f.spec[i], x = i * 80, h = 16 + s * (110 + 90 * T);
      ctx.fillStyle = V.rgba(i % 2 ? pal.a1 : pal.a3, 0.22 + 0.15 * T);
      ctx.fillRect(x + 6, 0, 68, h); ctx.fillRect(x + 6, 1080 - h * 0.5, 68, h * 0.5);
    }
    // rising motes
    const nM = 30 + 30 * v;
    for (let i = 0; i < nM; i++) {
      const sp = 40 + rnd(i, 1) * 90 * (1 + T), y = 1180 - ((t * sp + rnd(i, 2) * 1300) % 1300), x = rnd(i, 3) * 1920;
      ctx.globalAlpha = 0.15 + 0.25 * rnd(i, 4); ctx.fillStyle = "#fff"; ctx.fillRect(x, y, 3, 3 + 6 * T);
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------ bar wipes */
  // horizontal colour bands whip across on the bar line (cover 0.12 s, uncover 0.28 s)
  function barWipe(ctx, f, k, v) {
    const st = f.sec.t, j = Math.round(st / BAR);
    if (j < 1 || j > 3) return;
    const d = st - j * BAR;
    if (d < -0.12 || d > 0.28) return;
    const pin = clamp((d + 0.12) / 0.12), pout = clamp(d / 0.28), W = 1920, H = 1080, n = 6 + 3 * v, bh = H / n, S = W + 400;
    const cols = [f.pal.a1, f.pal.a2, "#ffffff", f.pal.a3, INK];
    ctx.save();
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      const lead = E.in2(clamp(pin * 1.4 - (i / n) * 0.4)) * S, trail = E.out3(clamp(pout * 1.5 - (1 - i / n) * 0.5)) * S;
      if (lead - trail <= 1) continue;
      const lo = dir > 0 ? trail - 200 : W + 200 - lead, hi = dir > 0 ? lead - 200 : W + 200 - trail;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath(); ctx.moveTo(lo + 60, i * bh); ctx.lineTo(hi + 60, i * bh); ctx.lineTo(hi - 60, (i + 1) * bh + 1); ctx.lineTo(lo - 60, (i + 1) * bh + 1); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /* ============================================================== BAR 0 */
  const DIAL_COLS = ["#35f0a4", "#ffd23f", "#ff9f1c", "#ff3ea5"];
  const DIAL_WORDS = ["LOW", "MEDIUM", "HIGH", "EXTRA HIGH"];
  function dial(ctx, cx, cy, R, lvl, bt, f, X) {
    const t = f.t, a0 = 0.75 * PI, sw = 1.5 * PI, hot = lvl > 0.97;
    ctx.save(); ctx.translate(cx, cy);
    if (hot) ctx.rotate(sin(t * 70) * 0.006 * (1 + X.v));
    if (hot) V.glow(ctx, 0, 0, R * 1.3, "#ff3ea5", 0.5 + 0.25 * sin(t * 18));
    circle(ctx, 0, 0, R + 48, "#0e1342", 10);
    circle(ctx, 0, 0, R + 16, "#171d5e", 6);
    ctx.lineCap = "butt";
    ctx.beginPath(); ctx.arc(0, 0, R - 26, a0 - 0.035, a0 + sw + 0.035); ctx.strokeStyle = INK; ctx.lineWidth = 58; ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = lvl >= i / 4 ? 1 : 0.28;
      ctx.beginPath(); ctx.arc(0, 0, R - 26, a0 + (i * sw) / 4 + 0.012, a0 + ((i + 1) * sw) / 4 - 0.012); ctx.strokeStyle = DIAL_COLS[i]; ctx.lineWidth = 44; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i <= 40; i++) {
      const a = a0 + (sw * i) / 40, big = i % 10 === 0, mid = i % 5 === 0, r1 = R - 62, r2 = R - (big ? 96 : mid ? 86 : 78);
      line(ctx, cos(a) * r1, sin(a) * r1, cos(a) * r2, sin(a) * r2, "rgba(255,255,255,0.85)", big ? 6 : mid ? 4 : 2.5);
    }
    const lab = [["LOW", 0.125], ["MED", 0.375], ["HIGH", 0.625], ["EXTRA", 0.875]];
    lab.forEach(([s, p], i) => {
      const a = a0 + sw * p, on = lvl >= i / 4 && lvl < (i + 1) / 4 + (i === 3 ? 1 : 0), sc = on ? 1.18 : 1;
      ctx.save(); ctx.translate(cos(a) * (R - 134), sin(a) * (R - 134)); ctx.scale(sc, sc);
      txt(ctx, s, 0, i === 3 ? -2 : 9, 30, on ? DIAL_COLS[i] : "rgba(255,255,255,0.55)", { align: "center", weight: 900, stroke: on ? INK : null, strokeW: 7 });
      if (i === 3) txt(ctx, "HIGH", 0, 30, 30, on ? DIAL_COLS[i] : "rgba(255,255,255,0.55)", { align: "center", weight: 900, stroke: on ? INK : null, strokeW: 7 });
      ctx.restore();
    });
    // readout plate
    const wi = Math.min(3, Math.floor(lvl * 4 + 0.0001)), flash = lvl > 0.97 ? 0.6 + 0.4 * sin(t * 16) : 1;
    rrect(ctx, -190, R * 0.42, 380, 86, 20, "#0b1033", 7, DIAL_COLS[wi]);
    mono(ctx, "effort", -170, R * 0.42 + 26, 20, "#8f9bff", { weight: 700 });
    txt(ctx, DIAL_WORDS[wi], 0, R * 0.42 + 68, wi === 3 ? 46 : 40, DIAL_COLS[wi], { align: "center", weight: 900, alpha: flash });
    // needle
    ctx.save(); ctx.rotate(a0 + sw * lvl);
    ctx.beginPath(); ctx.moveTo(-44, -11); ctx.lineTo(R - 62, -5); ctx.lineTo(R - 30, 0); ctx.lineTo(R - 62, 5); ctx.lineTo(-44, 11); ctx.closePath(); fillStroke(ctx, "#fff4e0", 7);
    ctx.beginPath(); ctx.moveTo(R - 150, -4); ctx.lineTo(R - 62, -5); ctx.lineTo(R - 30, 0); ctx.lineTo(R - 62, 5); ctx.lineTo(R - 150, 4); ctx.closePath(); ctx.fillStyle = "#ff3e6c"; ctx.fill();
    ctx.restore();
    circle(ctx, 0, 0, 30, "#ffd23f", 8); circle(ctx, 0, 0, 10, INK, 0);
    ctx.restore();
  }
  function cloud(ctx, cx, cy, w, h, fill) {
    const parts = [[-0.3, 0.12, 0.34], [-0.1, -0.2, 0.4], [0.2, -0.14, 0.38], [0.36, 0.12, 0.32], [0.04, 0.2, 0.36]];
    ctx.fillStyle = INK; parts.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(cx + x * w, cy + y * h, r * h + 9, 0, TAU); ctx.fill(); });
    ctx.beginPath(); ctx.rect(cx - w * 0.5, cy + h * 0.1, w, h * 0.38); ctx.fillStyle = INK; ctx.fill();
    ctx.fillStyle = fill; parts.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(cx + x * w, cy + y * h, r * h, 0, TAU); ctx.fill(); });
    ctx.fillRect(cx - w * 0.3, cy + h * 0.08, w * 0.62, h * 0.36);
  }
  function diagram(ctx, kind, t) {
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = INK; ctx.lineWidth = 6;
    const C = [V.C.magenta, V.C.cyan, V.C.yellow, V.C.lime, V.C.orange];
    if (kind === 0) { // tree
      const nodes = [[0, -50], [-52, 0], [52, 0], [-80, 52], [-26, 52], [26, 52], [80, 52]], edges = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]];
      edges.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(nodes[a][0], nodes[a][1]); ctx.lineTo(nodes[b][0], nodes[b][1]); ctx.stroke(); });
      nodes.forEach((n, i) => circle(ctx, n[0], n[1], 12 + (i === 0 ? 3 : 0), C[i % 5], 4));
    } else if (kind === 1) { // flowchart
      rrect(ctx, -34, -66, 68, 28, 8, V.C.cyan, 4); line(ctx, 0, -38, 0, -14, INK, 5);
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(34, 12); ctx.lineTo(0, 38); ctx.lineTo(-34, 12); ctx.closePath(); fillStroke(ctx, V.C.yellow, 4);
      line(ctx, -34, 12, -66, 12, INK, 5); line(ctx, -66, 12, -66, 40, INK, 5); line(ctx, 34, 12, 66, 12, INK, 5); line(ctx, 66, 12, 66, 40, INK, 5);
      rrect(ctx, -92, 40, 52, 26, 8, V.C.lime, 4); rrect(ctx, 40, 40, 52, 26, 8, V.C.magenta, 4);
    } else if (kind === 2) { // bar chart + trend
      const hs = [26, 44, 38, 70, 96];
      hs.forEach((h, i) => rrect(ctx, -74 + i * 31, 60 - h, 22, h, 5, C[i], 4));
      ctx.beginPath(); ctx.moveTo(-80, 40); ctx.lineTo(-44, 10); ctx.lineTo(-12, 24); ctx.lineTo(24, -20); ctx.lineTo(70, -52); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(52, -56); ctx.lineTo(74, -54); ctx.lineTo(66, -34); ctx.stroke();
    } else { // gear-ish graph
      circle(ctx, 0, 0, 30, V.C.orange, 5); circle(ctx, 0, 0, 10, PAPER, 4);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + t; ctx.save(); ctx.rotate(a); rrect(ctx, 30, -9, 20, 18, 4, V.C.orange, 4); ctx.restore(); }
      circle(ctx, 70, 38, 18, V.C.cyan, 4);
    }
  }
  function bar0(ctx, f, bt, st, P, X) {
    const t = f.t, v = X.v;
    // deep-water tint that gets darker with depth
    const dk = 0.22 + 0.28 * (bt / BAR) + 0.1 * v;
    ctx.globalAlpha = clamp(dk); ctx.drawImage(deepImg(), 0, 0, 1920, 1080); ctx.globalAlpha = 1;
    for (let i = 0; i < 4; i++) { // light shafts from the surface
      const x = 300 + i * 440 + sin(t * 0.6 + i) * 60; ctx.fillStyle = `rgba(160,210,255,${0.06 * (1 - bt / BAR * 0.6)})`;
      ctx.beginPath(); ctx.moveTo(x - 30, 0); ctx.lineTo(x + 30, 0); ctx.lineTo(x + 190, 1080); ctx.lineTo(x - 190, 1080); ctx.closePath(); ctx.fill();
    }
    // bubbles
    const nB = 26 + 18 * v;
    ctx.lineWidth = 3;
    for (let i = 0; i < nB; i++) {
      const sp = 90 + rnd(i, 1) * 150, r = 5 + rnd(i, 2) * 18, y = 1120 - ((t * sp * (1 + 0.4 * v) + rnd(i, 3) * 1300) % 1300), x = rnd(i, 4) * 1920 + sin(t * 1.3 + i) * 18;
      ctx.strokeStyle = "rgba(220,240,255,0.5)"; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, TAU); ctx.fill();
    }
    // effort dial
    const lvl0 = prog(bt, 0.25, v ? 1.0 : 1.25, E.inOut3), over = bt > (v ? 1.0 : 1.25) ? 0.018 * sin(bt * 60) : 0;
    const lvl = clamp(lvl0 + over, 0, 1.03);
    let k = enter(ctx, 640, 560, bt, 0.1, 0.55, 0.35);
    if (k > 0) dial(ctx, 640, 560, 300, lvl, bt, f, X);
    ctx.restore();
    // pre2: two small side gauges
    if (v) {
      [["tok/s", 1500, 770, V.C.cyan, 0.5], ["gpu", 1680, 770, V.C.lime, 0.8]].forEach(([nm, gx, gy, col, ph], i) => {
        const kk = enter(ctx, gx, gy, bt, 0.2 + i * 0.1, 0.4, 0.3);
        circle(ctx, gx, gy, 80, "#0e1342", 8);
        ctx.beginPath(); ctx.arc(gx, gy, 56, 0.75 * PI, 0.75 * PI + 1.5 * PI * clamp(0.3 + 0.7 * prog(bt, 0.2, 1.1) * (0.85 + 0.15 * sin(t * 12 + i))), false); ctx.lineCap = "round"; ctx.strokeStyle = col; ctx.lineWidth = 18; ctx.stroke();
        mono(ctx, nm, gx, gy + 8, 22, "#fff", { align: "center", weight: 800 });
        ctx.restore();
      });
    }
    // depth gauge (right edge)
    const dep = (v ? 40 : 20) + (v ? 470 : 260) * E.inOut2(bt / BAR) + (v ? 0 : 0), dx = 1830, y0 = 170, y1 = 850;
    k = slide(ctx, 200, 0, bt, 0.05, 0.5);
    rrect(ctx, dx - 30, y0 - 40, 60, y1 - y0 + 80, 30, "#0b1033", 7);
    ctx.save(); V.rr(ctx, dx - 22, y0 - 32, 44, y1 - y0 + 64, 22); ctx.clip(); const dg = ctx.createLinearGradient(0, y0, 0, y1); dg.addColorStop(0, "#5ab8ff"); dg.addColorStop(1, "#06143f"); ctx.fillStyle = dg; ctx.fillRect(dx - 30, y0 - 40, 60, y1 - y0 + 80); ctx.restore();
    const DM = v ? 600 : 400;
    for (let m = 0; m <= DM; m += 100) { const y = y0 + (m / DM) * (y1 - y0); line(ctx, dx - 40, y, dx - 22, y, "#fff", 4); mono(ctx, String(m), dx - 48, y + 7, 20, "#b9c4ff", { align: "right", weight: 700 }); }
    const my = y0 + (dep / DM) * (y1 - y0);
    ctx.beginPath(); ctx.moveTo(dx + 4, my); ctx.lineTo(dx + 38, my - 16); ctx.lineTo(dx + 38, my + 16); ctx.closePath(); fillStroke(ctx, "#ffd23f", 5);
    mono(ctx, "-" + Math.round(dep) + " m", dx + 30, my + 48, 24, "#ffd23f", { align: "right", weight: 800 });
    mono(ctx, "DEPTH", dx, y0 - 58, 22, "#b9c4ff", { align: "center", weight: 800 });
    ctx.restore();
    // Pix sinking, thinking deep
    const o = P();
    // bubbles streaming from Pix's head
    for (let j = 0; j < 12 + 8 * v; j++) {
      const ph = (t * 0.8 * (1 + 0.6 * v) + j / (12 + 8 * v)) % 1, r = 6 + 9 * rnd(j, 3);
      const x = o.head.x + 38 + (j % 4) * 14 + sin(ph * 9 + j) * 18, y = o.head.y - 110 * st.s - ph * 360;
      ctx.globalAlpha = sin(ph * PI) * 0.85; ctx.strokeStyle = "#e8f6ff"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.25, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // thought bubbles with tiny diagrams
    const per = v ? 0.3 : 0.6, di = Math.floor(Math.max(0, bt - 0.3) / per), dstart = 0.3 + di * per;
    const bx = 1520, by = 300;
    [[1430, 440, 14], [1462, 392, 22], [1490, 340, 30]].forEach(([x, y, r], i) => { const kk = pop(bt, 0.2 + i * 0.12, 0.35); circle(ctx, x, y, r * kk, PAPER, 5); });
    k = enter(ctx, bx, by, bt, 0.55, 0.5, 0.3);
    if (k > 0) {
      cloud(ctx, bx, by, 360, 230, PAPER);
      ctx.save(); ctx.translate(bx, by + 6); const dk2 = pop(bt - dstart + 0.55, 0.55, 0.3); ctx.scale(0.5 + 0.5 * clamp(dk2), 0.5 + 0.5 * clamp(dk2));
      diagram(ctx, di % (v ? 4 : 3), t); ctx.restore();
    }
    ctx.restore();
    if (v && bt > 1.0) { // second smaller cloud in pre2
      k = enter(ctx, 1120, 190, bt, 1.0, 0.4, 0.3);
      if (k > 0) { cloud(ctx, 1120, 190, 220, 140, PAPER); ctx.save(); ctx.translate(1120, 194); ctx.scale(0.55, 0.55); diagram(ctx, (di + 1) % 4, t); ctx.restore(); }
      ctx.restore();
    }
  }
  function ps0(bt, f, X) {
    return { x: 1250, y: 585 + 40 * (bt / BAR), s: 0.86, armL: 14, armR: 125, elbowR: 125, eyes: "focus", look: [0.5, -0.55], smile: 0.0, rot: 0.02 * sin(f.t * 1.5) };
  }

  /* ============================================================== BAR 1 */
  const NETS = {};
  function netLayout(v) {
    if (NETS[v]) return NETS[v];
    const sizes = v ? [4, 6, 7, 7, 6, 4] : [3, 5, 6, 5, 3], x0 = 760, x1 = 1800, nodes = [], edges = [];
    sizes.forEach((n, l) => { for (let i = 0; i < n; i++) nodes.push({ l, i, n, x: x0 + (l * (x1 - x0)) / (sizes.length - 1), y: 215 + ((i + 0.5) * 620) / n }); });
    for (let a = 0; a < nodes.length; a++) for (let b = 0; b < nodes.length; b++) if (nodes[b].l === nodes[a].l + 1) edges.push({ a, b, l: nodes[a].l });
    return (NETS[v] = { sizes, nodes, edges });
  }
  function zzz(ctx, x, y, t, col, a) {
    ctx.save(); ctx.globalAlpha *= a;
    [[16, -24, 18], [32, -48, 26], [52, -76, 36]].forEach(([dx, dy, s], i) => { const bob = sin(t * 3 + i) * 3; txt(ctx, "z", x + dx, y + dy + bob, s, col, { align: "center", weight: 900, stroke: INK, strokeW: 6 }); });
    ctx.restore();
  }
  function alarm(ctx, x, y, r, t, amp) {
    ctx.save(); ctx.translate(x + sin(t * 85) * 4 * amp, y); ctx.rotate(sin(t * 62) * 0.07 * amp);
    // ring waves
    for (let i = 0; i < 2; i++) for (const sd of [-1, 1]) {
      const a = ((t * 3 + i * 0.5) % 1); ctx.save(); ctx.globalAlpha = (1 - a) * 0.9 * amp; ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(0, 0, r + 30 + a * 60, sd < 0 ? PI * 0.86 : -PI * 0.14, sd < 0 ? PI * 1.14 : PI * 0.14); ctx.stroke(); ctx.restore();
    }
    // legs
    line(ctx, -r * 0.6, r * 0.8, -r * 0.85, r * 1.12, INK, 20); line(ctx, r * 0.6, r * 0.8, r * 0.85, r * 1.12, INK, 20);
    // bells
    for (const sd of [-1, 1]) { ctx.save(); ctx.translate(sd * r * 0.62, -r * 0.8); ctx.rotate(sd * 0.6); ctx.beginPath(); ctx.arc(0, 0, r * 0.4, PI, TAU); ctx.closePath(); fillStroke(ctx, "#ffd23f", 7); ctx.restore(); }
    line(ctx, 0, -r * 1.04, 0, -r * 0.88, INK, 12);
    circle(ctx, 0, 0, r, "#ff4d6d", 9);
    circle(ctx, 0, 0, r * 0.76, PAPER, 6);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(ctx, cos(a) * r * 0.6, sin(a) * r * 0.6, cos(a) * r * 0.69, sin(a) * r * 0.69, INK, i % 3 ? 3 : 6); }
    line(ctx, 0, 0, 0, -r * 0.5, INK, 8); line(ctx, 0, 0, r * 0.34, r * 0.1, INK, 8); circle(ctx, 0, 0, 8, INK, 0);
    ctx.restore();
  }
  function bar1(ctx, f, bt, st, P, X) {
    const t = f.t, v = X.v, N = netLayout(v), tw = (l) => (v ? 0.15 : 0.3) + l * (v ? 0.15 : 0.3), pd = v ? 0.22 : 0.32;
    const wake = (nd) => (nd.l === 0 ? tw(0) : tw(nd.l - 1) + pd);
    // dim edges (all at once), then lit layers
    ctx.lineCap = "round";
    ctx.beginPath(); N.edges.forEach((e) => { const a = N.nodes[e.a], b = N.nodes[e.b]; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); });
    ctx.strokeStyle = "rgba(170,180,255,0.2)"; ctx.lineWidth = 3; ctx.stroke();
    const nL = N.sizes.length;
    for (let l = 0; l < nL - 1; l++) {
      if (bt < tw(l)) continue;
      ctx.beginPath(); N.edges.forEach((e) => { if (e.l !== l) return; const a = N.nodes[e.a], b = N.nodes[e.b], u = clamp((bt - tw(l)) / pd); ctx.moveTo(a.x, a.y); ctx.lineTo(lerp(a.x, b.x, u), lerp(a.y, b.y, u)); });
      ctx.strokeStyle = V.rgba(f.pal.a1, 0.75 + 0.25 * f.pulse); ctx.lineWidth = 4; ctx.stroke();
      N.edges.forEach((e) => { if (e.l !== l) return; const u = (bt - tw(l)) / pd; if (u < 0 || u > 1.05) return; const a = N.nodes[e.a], b = N.nodes[e.b]; V.glow(ctx, lerp(a.x, b.x, clamp(u)), lerp(a.y, b.y, clamp(u)), 24, "#ffffff", 0.9); });
    }
    // nodes
    let awake = 0;
    N.nodes.forEach((nd, idx) => {
      const tn = wake(nd), age = bt - tn, on = age >= 0;
      if (on) awake++;
      const col = [V.C.cyan, V.C.magenta, V.C.yellow, V.C.lime, V.C.orange, V.C.pink][nd.l % 6];
      const sq = on ? 1 + 0.5 * Math.max(0, 1 - age / 0.25) * cos(age * 28) : 1, r = 26 * sq * (v ? 0.92 : 1);
      if (on) V.glow(ctx, nd.x, nd.y, 54 + 20 * f.pulse, col, 0.45);
      circle(ctx, nd.x, nd.y, r, on ? col : "#2b3180", 6);
      if (on) { // open eyes
        circle(ctx, nd.x - 8, nd.y - 3, 6.5, "#fff", 0); circle(ctx, nd.x + 8, nd.y - 3, 6.5, "#fff", 0); circle(ctx, nd.x - 7, nd.y - 2, 3, INK, 0); circle(ctx, nd.x + 9, nd.y - 2, 3, INK, 0);
        ring(ctx, nd.x, nd.y, age, 70, col, 6, 0.4);
      } else { line(ctx, nd.x - 13, nd.y - 2, nd.x - 3, nd.y - 2, "#8f9bff", 4); line(ctx, nd.x + 3, nd.y - 2, nd.x + 13, nd.y - 2, "#8f9bff", 4); }
      // zzz that get crossed out
      if ((nd.i + nd.l) % 2 === 0) {
        if (age < 0) zzz(ctx, nd.x, nd.y - 6, t + idx, "#cfd6ff", 0.9 * prog(bt, 0.0, 0.3));
        else if (age < 0.5) { zzz(ctx, nd.x, nd.y - 6, t + idx, "#ff6b6b", 1 - age / 0.5); const k = prog(age, 0, 0.12, E.out2); ctx.save(); ctx.globalAlpha *= 1 - age / 0.5; line(ctx, nd.x - 6, nd.y - 84, nd.x - 6 + 78 * k, nd.y - 84 + 80 * k, "#ff3e3e", 8); ctx.restore(); }
      }
    });
    // awake counter
    const total = N.nodes.length;
    enter(ctx, 1280, 150, bt, 0.1, 0.4, 0.5);
    rrect(ctx, 920, 108, 720, 76, 24, "#0b1033", 6, awake === total ? V.C.mint : "#6b77c4");
    mono(ctx, "weights awake: " + awake + "/" + total, 960, 156, 34, awake === total ? V.C.mint : "#fff", { weight: 800 });
    mono(ctx, awake === total ? "sleep: never" : "sleep: ...", 1620, 156, 28, awake === total ? V.C.yellow : "#8f9bff", { weight: 800, align: "right" });
    ctx.restore();
    // alarm clock(s)
    const ringAmp = (b) => 0.35 + 0.65 * (sin(bt * 11 + b) > 0 ? 1 : 0.4);
    let k = enter(ctx, 330, 235, bt, 0.0, 0.45, 0.2);
    alarm(ctx, 330, 235, v ? 110 : 120, t, ringAmp(0)); ctx.restore();
    if (v) {
      k = enter(ctx, 140, 410, bt, 0.15, 0.4, 0.2); alarm(ctx, 140, 410, 64, t + 0.3, ringAmp(1)); ctx.restore();
      k = enter(ctx, 530, 400, bt, 0.28, 0.4, 0.2); alarm(ctx, 530, 400, 72, t + 0.6, ringAmp(2)); ctx.restore();
    }
    // BRRRING!
    k = enter(ctx, 520, 130, bt, 0.12, 0.35, 0.3);
    ctx.save(); ctx.translate(520, 120); ctx.rotate(-0.12 + sin(t * 40) * 0.02);
    txt(ctx, "BRRRING!", 0, 0, 56, "#ffd23f", { align: "center", weight: 900, stroke: INK, strokeW: 14 }); ctx.restore(); ctx.restore();
    P();
  }
  function ps1(bt, f, X) {
    const lk = sin(bt * 7) * 0.9;
    return { x: 330, y: 735, s: 0.82, armL: 140 + 10 * sin(f.t * 22), armR: 140 - 10 * sin(f.t * 22), elbowL: 40, elbowR: 40, eyes: "wide", look: [lk, -0.3], smile: 0.2, squash: 0.03 * sin(f.t * 50) };
  }

  /* ============================================================== BAR 2 */
  const PROB = ["0.99", "0.97", "0.93", "0.99", "0.88", "0.95", "0.91"];
  const TOK = ["Ev", "ery", "to", "ken", "earns", "its", "place"];
  const GAP = [0, 0, 1, 0, 1, 1, 1];
  const TCOL = [V.C.cyan, V.C.pink, V.C.yellow, V.C.lime, V.C.orange, V.C.mint, V.C.violet];
  let TLAY = null;
  function tokenLayout(ctx) {
    if (TLAY) return TLAY;
    ctx.save(); ctx.font = "900 76px Inter, 'Liberation Sans', sans-serif";
    const w = TOK.map((s) => ctx.measureText(s).width + 60); ctx.restore();
    let total = 0; w.forEach((x, i) => (total += x + (i ? (GAP[i] ? 34 : 10) : 0)));
    let x = (1920 - total) / 2; const xs = w.map((ww, i) => { if (i) x += GAP[i] ? 34 : 10; const c = x + ww / 2; x += ww; return c; });
    return (TLAY = { w, xs });
  }
  const DECOYS = [
    [["um", 3, 0.84, -1], ["uh", 5, 1.38, 1]],
    [["um", 2, 0.42, -1], ["uh", 4, 0.72, 1], ["like", 3, 0.58, -1], ["so", 5, 0.96, 1], ["well", 6, 1.1, -1]],
  ];
  const STARTS = [[-260, 140], [2200, 520], [900, -260], [-260, 760], [2200, 200], [300, -240], [1650, -260]];
  const STREAM = ["the", "ing", "tion", "a", "un", "re", "of", "er", "al", "en", "to", "s", "ly", "ed", "in", "ous"];
  function chip(ctx, x, y, w, h, col, label, size = 76) {
    V.rr(ctx, x - w / 2, y - h / 2, w, h, 28); ctx.fillStyle = col; ctx.fill();
    ctx.save(); V.rr(ctx, x - w / 2, y - h / 2, w, h, 28); ctx.clip(); ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.fillRect(x - w / 2, y - h / 2, w, h * 0.36); ctx.fillStyle = "rgba(0,0,0,0.14)"; ctx.fillRect(x - w / 2, y + h * 0.3, w, h * 0.3); ctx.restore();
    V.rr(ctx, x - w / 2, y - h / 2, w, h, 28); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
    txt(ctx, label, x, y + size * 0.34, size, INK, { align: "center", weight: 900 });
  }
  function coin(ctx, x, y, age, a) {
    if (age < 0 || age > 0.6) return;
    const k = age / 0.6, cy = y - 110 * E.out3(k), w = 26 * Math.abs(cos(age * 18)) + 3;
    ctx.save(); ctx.globalAlpha *= 1 - k * k; ctx.beginPath(); ctx.ellipse(x, cy, w, 26, 0, 0, TAU); fillStroke(ctx, "#ffd23f", 5);
    if (w > 12) txt(ctx, "$", x, cy + 9, 26, INK, { align: "center", weight: 900 });
    ctx.restore();
  }
  function bar2(ctx, f, bt, st, P, X) {
    const t = f.t, v = X.v, L = tokenLayout(ctx), rowY = 340, h = 128;
    const tl = (i) => (v ? 0.3 + i * 0.15 : 0.3 + i * 0.27);
    // scrolling stream of tiny tokens in the back
    const rows = 2 + 2 * v;
    for (let r = 0; r < rows; r++) {
      const y = 150 + r * 64 - (rows > 2 ? 40 : 0) + (r > 1 ? 0 : 0), dir = r % 2 ? 1 : -1, sp = 140 + 110 * r + 120 * v;
      let x = -((t * sp * dir + 4000) % 220) - 220;
      for (let i = 0; i < 12; i++) {
        const idx = (r * 5 + i) % STREAM.length, w = 56 + STREAM[idx].length * 18, px = ((i * 200 + t * sp * dir) % 2400 + 2400) % 2400 - 240;
        ctx.globalAlpha = 0.28 + 0.1 * v; V.rr(ctx, px, y, w, 40, 14); ctx.fillStyle = TCOL[(r + i) % 7]; ctx.fill();
        mono(ctx, STREAM[idx], px + w / 2, y + 29, 24, INK, { align: "center", weight: 800 });
      }
    }
    ctx.globalAlpha = 1;
    // slots
    const landed = [];
    for (let i = 0; i < 7; i++) {
      const x = L.xs[i], w = L.w[i], act = bt >= tl(i) - 0.32 && bt < tl(i), done = bt >= tl(i);
      if (!done) {
        ctx.save(); ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 30; ctx.lineWidth = act ? 7 : 4; ctx.strokeStyle = act ? "#ffd23f" : "rgba(200,210,255,0.55)";
        V.rr(ctx, x - w / 2, rowY - h / 2, w, h, 28); ctx.stroke(); ctx.setLineDash([]);
        if (act) { ctx.globalAlpha = 0.18; ctx.fillStyle = "#ffd23f"; ctx.fill(); }
        ctx.restore();
      }
    }
    // landed tokens
    const full = bt >= tl(6) + 0.2, sh = prog(bt, tl(6) + 0.2, tl(6) + 0.8, E.inOut2);
    for (let i = 0; i < 7; i++) {
      if (bt < tl(i)) continue;
      const age = bt - tl(i), x = L.xs[i], sq = 1 + 0.28 * Math.exp(-age * 9) * cos(age * 26);
      const wave = full ? 12 * Math.max(0, sin((f.beat * 2 - i * 0.35) * PI)) * 0 + 8 * f.pulse * (0.4 + 0.6 * sin(i)) : 0;
      ctx.save(); ctx.translate(x, rowY - wave); ctx.scale(sq, 2 - sq); chip(ctx, 0, 0, L.w[i], h, TCOL[i], TOK[i]); ctx.restore();
      ring(ctx, x, rowY, age, L.w[i] * 0.8, "#fff", 8, 0.4); coin(ctx, x, rowY - 50, age, 1);
      const pk = prog(age, 0.12, 0.4, E.outBack);
      if (pk > 0) { ctx.save(); ctx.translate(x, rowY + h / 2 + 66); ctx.scale(pk, pk); rrect(ctx, -66, -22, 132, 44, 16, "#0b1033", 5, V.C.mint); mono(ctx, "p " + PROB[i], 0, 9, 25, V.C.mint, { align: "center", weight: 800 }); ctx.restore(); }
      burst(ctx, x, rowY, age, ["#ffd23f", "#fff", TCOL[i]], 10, 120, 8);
    }
    // flying tokens
    for (let i = 0; i < 7; i++) {
      const T0 = tl(i) - 0.5; if (bt < T0 || bt >= tl(i)) continue;
      const u = clamp((bt - T0) / 0.5), e = E.in2(u) * 0.35 + E.out3(u) * 0.65, s0 = STARTS[i], px = L.xs[i], py = rowY;
      const cx = (s0[0] + px) / 2 + (s0[1] < 0 ? 0 : 0), cy = Math.min(s0[1], py) - 200;
      const x = (1 - e) * (1 - e) * s0[0] + 2 * (1 - e) * e * cx + e * e * px, y = (1 - e) * (1 - e) * s0[1] + 2 * (1 - e) * e * cy + e * e * py;
      ctx.save(); ctx.translate(x, y); ctx.rotate((1 - u) * (i % 2 ? 1.6 : -1.6)); ctx.scale(1 + 0.4 * (1 - u), 1 + 0.4 * (1 - u));
      chip(ctx, 0, 0, L.w[i], h, TCOL[i], TOK[i]); ctx.restore();
      // motion streak
      ctx.save(); ctx.globalAlpha = 0.35 * (1 - u); line(ctx, x, y, lerp(x, s0[0], 0.25), lerp(y, s0[1], 0.25), TCOL[i], 26); ctx.restore();
    }
    // decoy tokens that get bounced out
    DECOYS[v].forEach(([word, slot, tb, side], di) => {
      const T0 = tb - 0.38, age = bt - tb; if (bt < T0 || age > 0.9) return;
      const px = L.xs[slot], py = rowY - 70, w = 120 + word.length * 14, col = "#aab0d8";
      let x, y, rot, al = 1;
      if (age < 0) { const u = E.in2(clamp((bt - T0) / 0.38)); x = lerp(side < 0 ? -200 : 2100, px, u); y = lerp(220 + 120 * di % 300, py, u); rot = (1 - u) * side * 1.2; }
      else { x = px + side * -1 * 700 * age; y = py - 240 * age + 1700 * age * age; rot = -side * age * 7; al = 1 - clamp((age - 0.5) / 0.4); }
      ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y); ctx.rotate(rot); chip(ctx, 0, 0, w, 84, col, word, 46); ctx.restore();
      if (age >= 0) { // red X stamp at the point of impact
        const k = pop(age, 0, 0.25); ctx.save(); ctx.translate(px, py - 40); ctx.scale(k, k); ctx.globalAlpha *= 1 - clamp((age - 0.45) / 0.35);
        circle(ctx, 0, 0, 38, "#ff3e3e", 7); line(ctx, -16, -16, 16, 16, "#fff", 9); line(ctx, 16, -16, -16, 16, "#fff", 9); ctx.restore();
        ring(ctx, px, py - 40, age, 120, "#ff3e3e", 8, 0.35);
      }
    });
    // finished sentence: golden underline + shimmer
    if (full) {
      const ux0 = L.xs[0] - L.w[0] / 2, ux1 = L.xs[6] + L.w[6] / 2, uy = rowY + h / 2 + 14;
      line(ctx, ux0, uy, ux0 + (ux1 - ux0) * sh, uy, INK, 14); line(ctx, ux0, uy, ux0 + (ux1 - ux0) * sh, uy, "#ffd23f", 6);
      ctx.save(); ctx.beginPath(); ctx.rect(ux0, rowY - h / 2 - 10, ux1 - ux0, h + 20); ctx.clip();
      const sx = ux0 + ((f.t * 700) % (ux1 - ux0 + 400)) - 200; ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath(); ctx.moveTo(sx, rowY - h); ctx.lineTo(sx + 70, rowY - h); ctx.lineTo(sx + 10, rowY + h); ctx.lineTo(sx - 60, rowY + h); ctx.closePath(); ctx.fill(); ctx.restore();
      const kk = pop(bt - tl(6) - 0.2, 0.2, 0.35); circle(ctx, ux1 + 56, rowY, 34 * kk, V.C.mint, 7); check(ctx, ux1 + 56, rowY + 2, 1.1 * kk, kk, INK, 9);
    }
    // coin counter
    const n = TOK.reduce((a, _, i) => a + (bt >= tl(i) ? 1 : 0), 0);
    let k = enter(ctx, 1700, 760, bt, 0.1, 0.4, 0.4);
    rrect(ctx, 1480, 716, 370, 96, 28, "#0b1033", 7, "#ffd23f"); circle(ctx, 1540, 764, 28, "#ffd23f", 5); txt(ctx, "$", 1540, 775, 32, INK, { align: "center", weight: 900 });
    mono(ctx, "tokens x" + n, 1830, 776, 38, "#fff", { align: "right", weight: 800 });
    ctx.restore();
    P();
  }
  function ps2(bt, f, X) {
    const b = f.beat * PI;
    let kick = 0; DECOYS[X.v].forEach(([w, sl, tb, sd]) => { const a = bt - tb; if (a > -0.1 && a < 0.3) kick = Math.max(kick, sin(clamp((a + 0.1) / 0.4) * PI)); });
    return { x: 960, y: 748, s: 0.72, armL: lerp(105 + 40 * sin(b), 170, kick), armR: lerp(105 - 40 * sin(b), 40, kick), elbowL: 20, elbowR: 20, eyes: kick > 0.3 ? "wide" : "cursor", look: [sin(bt * 5) * 0.7, -0.7], smile: 0.5, legs: X.v ? "dance" : undefined };
  }

  /* ============================================================== BAR 3 */
  const CR = [[-40, 600], [260, 600], [260, 360], [620, 360], [620, 740], [980, 740], [980, 470], [1340, 470], [1340, 690], [1700, 690], [1700, 300], [1990, 300]];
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
  function polyPoint(pts, d) {
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= l) return [lerp(a[0], b[0], d / l), lerp(a[1], b[1], d / l)]; d -= l; }
    return pts[pts.length - 1];
  }
  const DECOR = (function () {
    const out = [];
    for (let i = 0; i < 18; i++) {
      let x = rnd(i, 1) * 1920, y = 100 + rnd(i, 2) * 800; const pts = [[x, y]]; let len = 0;
      for (let s = 0; s < 3; s++) { const nx = s % 2 ? x : x + (rnd(i, 10 + s) - 0.5) * 560, ny = s % 2 ? y + (rnd(i, 10 + s) - 0.5) * 400 : y; len += Math.abs(nx - x) + Math.abs(ny - y); x = nx; y = ny; pts.push([x, y]); }
      out.push({ pts, len: Math.max(60, len), sp: 260 + 360 * rnd(i, 20) });
    }
    return out;
  })();
  function polyPartial(ctx, pts, dist) { // path along pts up to length dist
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); let rem = dist;
    for (let i = 1; i < pts.length && rem > 0; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = Math.min(1, rem / l); ctx.lineTo(lerp(a[0], b[0], u), lerp(a[1], b[1], u)); rem -= l; }
  }
  function gateShape(ctx, kind, col, sc) {
    ctx.save(); ctx.scale(sc, sc);
    ctx.beginPath();
    if (kind === "NOT") { ctx.moveTo(-26, -26); ctx.lineTo(24, 0); ctx.lineTo(-26, 26); ctx.closePath(); fillStroke(ctx, col, 6); circle(ctx, 32, 0, 8, col, 5); }
    else if (kind === "OR" || kind === "XOR") { ctx.moveTo(-30, -28); ctx.quadraticCurveTo(10, -30, 34, 0); ctx.quadraticCurveTo(10, 30, -30, 28); ctx.quadraticCurveTo(-12, 0, -30, -28); ctx.closePath(); fillStroke(ctx, col, 6); if (kind === "XOR") { ctx.beginPath(); ctx.moveTo(-40, -26); ctx.quadraticCurveTo(-22, 0, -40, 26); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke(); } }
    else { ctx.moveTo(-30, -28); ctx.lineTo(4, -28); ctx.arc(4, 0, 28, -PI / 2, PI / 2); ctx.lineTo(-30, 28); ctx.closePath(); fillStroke(ctx, col, 6); }
    ctx.restore();
  }
  function bar3(ctx, f, bt, st, P, X) {
    const t = f.t, v = X.v, C = CIRC, pal = f.pal;
    const v0 = v ? 700 : 400, v1 = v ? 3200 : 3700, sOf = (b) => v0 * b + ((v1 - v0) * b * b * b) / (3 * BAR * BAR);
    const head = sOf(bt) , zoomK = prog(bt, 1.45, 2.4, E.in3);
    ctx.save();
    ctx.translate(960, 540); ctx.scale(1 + 1.5 * zoomK, 1 + 1.5 * zoomK); ctx.rotate(0.05 * zoomK * (v ? 1.5 : 1)); ctx.translate(-960, -540);
    // decorative board: faint traces and chips
    ctx.globalAlpha = 0.45; ctx.strokeStyle = "#8f9bff"; ctx.lineWidth = 3.5; ctx.lineJoin = "round";
    DECOR.forEach((D, i) => {
      ctx.beginPath(); ctx.moveTo(D.pts[0][0], D.pts[0][1]); for (let q = 1; q < D.pts.length; q++) ctx.lineTo(D.pts[q][0], D.pts[q][1]); ctx.stroke();
      const e = D.pts[D.pts.length - 1]; circle(ctx, e[0], e[1], 7, null, 3, "#8f9bff");
      // data packets running along the board (faster in pre2)
      for (let p = 0; p < 2; p++) { const d = ((t * D.sp * (1 + 0.8 * v) + p * D.len / 2) % D.len), pp = polyPoint(D.pts, d); ctx.fillStyle = [pal.a3, pal.a1, "#ffffff"][(i + p) % 3]; ctx.globalAlpha = 0.9; ctx.fillRect(pp[0] - 5, pp[1] - 5, 10, 10); ctx.globalAlpha = 0.45; }
    });
    [[90, 760, 170, 100], [1000, 160, 190, 110], [1480, 800, 200, 90], [1560, 120, 170, 100], [700, 150, 150, 100], [1180, 590, 160, 90]].forEach(([x, y, w, h], i) => {
      ctx.globalAlpha = 0.55; rrect(ctx, x, y, w, h, 10, "#1b2160", 5, "#8f9bff");
      for (let p = 0; p < 6; p++) { ctx.fillStyle = "#8f9bff"; ctx.fillRect(x + 14 + p * ((w - 28) / 5.5), y - 10, 8, 10); ctx.fillRect(x + 14 + p * ((w - 28) / 5.5), y + h, 8, 10); }
      circle(ctx, x + 26, y + 26, 7, V.hash(i + Math.floor(t * 4)) > 0.5 ? pal.a3 : "#33397a", 0);
    });
    ctx.globalAlpha = 1;
    // dead-end branches and their scouts
    const tOf = (s) => { let lo = 0, hi = BAR * 1.2; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; sOf(m) < s ? (lo = m) : (hi = m); } return lo; };
    const nDec = v ? 10 : 6, use = v ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0, 2, 3, 5, 7, 8];
    use.forEach((di) => {
      const D = C.decs[di], tb = tOf(D.d0), sc = Math.max(0, (bt - tb) * 2100 * (v ? 1.3 : 1)), end = D.pts[D.pts.length - 1];
      polyPartial(ctx, D.pts, D.len); ctx.strokeStyle = "rgba(143,155,255,0.4)"; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.stroke();
      if (sc > 0) {
        const hit = sc >= D.len, age = (sc - D.len) / (2100 * (v ? 1.3 : 1));
        polyPartial(ctx, D.pts, Math.min(sc, D.len)); ctx.strokeStyle = hit ? V.rgba("#ff4d4d", Math.max(0.25, 1 - age * 0.8)) : pal.a2; ctx.lineWidth = 7; ctx.stroke();
        if (!hit) { const p = (() => { let rem = sc; for (let i = 1; i < D.pts.length; i++) { const a = D.pts[i - 1], b = D.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (rem <= l) return [lerp(a[0], b[0], rem / l), lerp(a[1], b[1], rem / l)]; rem -= l; } return end; })(); V.glow(ctx, p[0], p[1], 40, "#ffffff", 0.8); }
        else if (age < 0.5) { const k = pop(age, 0, 0.2); ctx.save(); ctx.translate(end[0], end[1]); ctx.scale(k, k); ctx.globalAlpha *= 1 - age / 0.5; circle(ctx, 0, 0, 22, "#ff3e3e", 5); line(ctx, -9, -9, 9, 9, "#fff", 6); line(ctx, 9, -9, -9, 9, "#fff", 6); ctx.restore(); ring(ctx, end[0], end[1], age, 80, "#ff3e3e", 6, 0.4); }
      }
    });
    // main route: base, lit trail, pulse head(s)
    ctx.beginPath(); ctx.moveTo(CR[0][0], CR[0][1]); for (let i = 1; i < CR.length; i++) ctx.lineTo(CR[i][0], CR[i][1]);
    ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(143,155,255,0.55)"; ctx.lineWidth = 14; ctx.stroke(); ctx.strokeStyle = "#1b2160"; ctx.lineWidth = 6; ctx.stroke();
    const nP = v ? 3 : 1;
    for (let p = nP - 1; p >= 0; p--) {
      const dd = sOf(Math.max(0, bt - p * 0.12)), col = [pal.a1, pal.a2, pal.a3][p];
      ctx.beginPath(); ctx.moveTo(C.posAt(0)[0], C.posAt(0)[1]);
      const nSeg = C.segs.length; let rem = dd;
      ctx.moveTo(CR[0][0], CR[0][1]);
      for (let i = 0; i < nSeg && rem > 0; i++) { const s = C.segs[i], u = Math.min(1, rem / s.len); ctx.lineTo(lerp(s.a[0], s.b[0], u), lerp(s.a[1], s.b[1], u)); rem -= s.len; }
      ctx.strokeStyle = V.rgba(col, 0.55); ctx.lineWidth = 22 - 4 * p; ctx.stroke();
      ctx.strokeStyle = p ? V.rgba(col, 0.9) : "#ffffff"; ctx.lineWidth = p ? 6 : 8; ctx.stroke();
      const hp = C.posAt(dd); V.glow(ctx, hp[0], hp[1], 110 - 20 * p, col, 0.9); V.glow(ctx, hp[0], hp[1], 46, "#ffffff", 0.9);
      // sparks shed behind the head
      const fr = Math.floor(t * 30);
      for (let q = 1; q <= 9; q++) { const sp = C.posAt(dd - q * 34 - rnd(q, fr) * 30); sparkle(ctx, sp[0] + (rnd(q, fr + 1) - 0.5) * 30, sp[1] + (rnd(q, fr + 2) - 0.5) * 30, (16 - q) * (v ? 1.2 : 1), q % 2 ? "#ffffff" : col, q + fr, 0.9); }
    }
    // gates light up when the pulse passes
    C.gates.forEach(([gd, kind], i) => {
      const p = C.posAt(gd), pass = bt - tOf(gd), on = pass >= 0, sc = on ? 1 + 0.45 * Math.max(0, 1 - pass / 0.25) : 1;
      ctx.save(); ctx.translate(p[0], p[1]); gateShape(ctx, kind, on ? [pal.a3, pal.a1, V.C.lime][i % 3] : "#3a4290", sc); ctx.restore();
      if (on) ring(ctx, p[0], p[1], pass, 90, "#fff", 6, 0.4);
    });
    ctx.restore();
    // pace readout (counts up with the pulse speed)
    { const sp = v0 + (v1 - v0) * (bt / BAR) * (bt / BAR), kk = enter(ctx, 330, 150, bt, 0.05, 0.4, 0.4);
      rrect(ctx, 110, 104, 440, 92, 26, "#0b1033", 7, pal.a3);
      mono(ctx, "pace", 140, 140, 24, "#8f9bff", { weight: 700 });
      mono(ctx, String(Math.round(sp)).padStart(4, "0"), 140, 182, 52, "#fff", { weight: 900 });
      mono(ctx, "tok/s", 530, 182, 26, pal.a3, { weight: 800, align: "right" });
      // little bar that fills with the pace
      ctx.fillStyle = pal.a3; ctx.fillRect(300, 128, 200 * clamp(sp / v1), 10); ctx.restore(); }
    // riser rings contracting towards the centre, faster and faster
    const ph = 1.5 * bt + (8.5 * bt * bt) / (2 * BAR);
    for (let i = 0; i < 3; i++) { const u = (ph + i / 3) % 1, a = (1 - u) * (0.15 + 0.5 * zoomK); ctx.strokeStyle = V.rgba("#ffffff", a); ctx.lineWidth = 6 + 10 * u; ctx.beginPath(); ctx.arc(960, 540, 1250 * (1 - u) + 40, 0, TAU); ctx.stroke(); }
    // speed lines
    if (zoomK > 0) {
      ctx.save(); ctx.translate(960, 540); ctx.lineCap = "round";
      for (let i = 0; i < 60 + 40 * v; i++) {
        const a = rnd(i, 1) * TAU, r1 = 200 + 700 * rnd(i, 2) * (1 - 0.5 * zoomK), r2 = r1 + 200 + 800 * zoomK * rnd(i, 3);
        ctx.strokeStyle = `rgba(255,255,255,${(0.25 + 0.5 * rnd(i, 4)) * zoomK})`; ctx.lineWidth = 3 + 7 * rnd(i, 5);
        ctx.beginPath(); ctx.moveTo(cos(a) * r1, sin(a) * r1 * 0.62); ctx.lineTo(cos(a) * r2, sin(a) * r2 * 0.62); ctx.stroke();
      }
      ctx.restore();
    }
    P();
  }
  function ps3(bt, f, X) {
    const zk = prog(bt, 1.45, 2.4, E.in3), sp = sin(f.t * 14);
    const hp = CIRC.posAt(0);
    return { x: 960, y: 560 + 40 * zk, s: 0.78 + 2.6 * zk * zk, armL: 100 + 40 * sin(f.t * 9), armR: 100 - 40 * sin(f.t * 9), elbowL: 10, elbowR: 10, eyes: zk > 0.5 ? "wide" : "focus", look: [0.8 * sin(f.t * 5), 0], legs: "dance", rot: 0.04 * sp * (1 + zk) };
  }

  /* ============================================================ dispatcher */
  const BARS = [{ draw: bar0, ps: ps0 }, { draw: bar1, ps: ps1 }, { draw: bar2, ps: ps2 }, { draw: bar3, ps: ps3 }];

  function draw(ctx, f) {
    const v = f.sec.name === "pre2" ? 1 : 0;
    const st = Math.max(0, f.sec.t), k = clamp(Math.floor(st / BAR), 0, 3), bt = st - k * BAR;
    const T = clamp(st / 9.6), riser = k === 3 ? E.in2(clamp(bt / BAR)) : 0;
    const X = { v, T, k, bt, riser };
    // camera: shake grows with the build, push-in on every bar line
    const A = (0.5 + 4 * T * T + 16 * riser * riser) * (1 + 0.9 * v);
    const sx = V.noise(f.t * 34, 1 + v * 5) * A, sy = V.noise(f.t * 34, 7 + v * 5) * A;
    const punch = 0.1 * (1 - E.out5(clamp(bt / 0.3))), sc = 1 + (2.4 * A) / 1920 + punch + 0.012 * (bt / BAR);
    ctx.save(); ctx.translate(960 + sx, 540 + sy); ctx.scale(sc, sc); ctx.translate(-960, -540);
    drawBG(ctx, f, k, bt, X);
    const B = BARS[k];
    const cur = Object.assign({}, PDEF, B.ps(bt, f, X));
    let state = cur;
    if (k > 0) {
      const prev = Object.assign({}, PDEF, BARS[k - 1].ps(BAR, f, X));
      state = blendState(Object.assign({}, prev, { eyes: undefined, legs: undefined }), cur, E.out3(clamp(bt / 0.45)));
      if (cur.eyes) state.eyes = cur.eyes; if (cur.legs) state.legs = cur.legs;
    }
    const hopT = clamp(bt / 0.45);
    state.y -= 50 * sin(PI * hopT) * state.s;
    state.squash += hopT < 1 ? -0.1 * sin(PI * hopT) : 0.1 * Math.exp(-(bt - 0.45) * 9) * cos((bt - 0.45) * 18);
    if (k === 0) state.s *= 0.5 + 0.5 * E.outBack(clamp((bt - 0.1) / 0.5));
    B.draw(ctx, f, bt, state, () => pixDraw(ctx, f, state), X);
    ctx.restore();
    // zoom echo: ghost trails that pull everything towards the centre during the riser (stronger in pre2)
    if (riser > 0.12 || (v && T > 0.55)) {
      const amt = clamp(Math.max(riser, v ? (T - 0.55) * 1.2 : 0)), cvs = ctx.canvas, sc0 = cvs.width / 1920;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      (v ? [1.08] : [1.06]).forEach((z, i) => { ctx.globalAlpha = 0.26 * amt * (1 + 0.5 * v); const w = cvs.width * z, h = cvs.height * z; ctx.drawImage(cvs, 0, 0, cvs.width, cvs.height, (cvs.width - w) / 2, (cvs.height - h) / 2, w, h); });
      ctx.restore();
    }
    // kick flash
    if (f.kick > 0.02) { ctx.fillStyle = `rgba(255,255,255,${0.07 * f.kick * (0.5 + T) * (1 + v)})`; ctx.fillRect(0, 0, 1920, 1080); }
    // tension overlays: white edge glow + whip wipes + final white-out
    barWipe(ctx, f, k, v);
    if (riser > 0.02) {
      ctx.globalAlpha = 0.75 * riser * riser; ctx.drawImage(edgeImg(), 0, 0, 1920, 1080); ctx.globalAlpha = 1;
    }
    const fl = k === 3 ? prog(bt, 2.1, 2.4, E.in3) : 0;
    if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${0.95 * fl})`; ctx.fillRect(0, 0, 1920, 1080); }
  }

  V.register(["pre1", "pre2"], { draw });
})();
