/* verse1 (9.6 - 28.8 s, rap): "Scene 1: empty folder, prompt, plan, the shot list".
 * Eight bars, one visual gag per bar, Pix at a floating workspace. Everything is a pure function of time.
 *   0 empty folder + one-line prompt + enter    4 plan scroll + waveform with beat flags
 *   1 lyrics, shot list, freezing clock         5 waveform sliced into 13 clapperboards, Pix balances on a ball
 *   2 no crew, no render farm (shrug)           6 film strip, frame counter, onion-skin bouncing ball
 *   3 calm and warm (mug, cushion, hearts)      7 progress bar, checks go green, wink, build-up
 */
(function () {
  "use strict";
  const V = window.V;
  const { clamp, lerp, ease: E, TAU } = V;
  const INK = "#12163a", PAPER = "#fff4e0";
  const BAR = 2.4, PI = Math.PI, sin = Math.sin, cos = Math.cos;
  const MONO = V.MONO;
  const SANS = "Inter, 'Liberation Sans', sans-serif";

  /* ------------------------------------------------------------------ helpers */
  const rnd = (a, b = 0) => V.rand(a, b);
  const prog = (bt, a, b, e = E.out3) => e(clamp((bt - a) / (b - a)));
  const pop = (bt, t0, d = 0.45) => (bt < t0 ? 0 : E.outBack(clamp((bt - t0) / d)));
  function hexOf(c) { const [r, g, b] = V.rgb(c); return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""); }
  const mixHex = (a, b, k) => { const x = V.rgb(a), y = V.rgb(b); return "#" + [0, 1, 2].map((i) => Math.round(lerp(x[i], y[i], k)).toString(16).padStart(2, "0")).join(""); };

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

  /** Pop-in with scale about (cx,cy). Always does ctx.save(); returns the pop value (0 = not visible yet). */
  function enter(ctx, cx, cy, bt, t0, d = 0.45, from = 0.55) {
    ctx.save();
    const k = pop(bt, t0, d);
    const s = lerp(from, 1, k);
    ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
    ctx.globalAlpha *= clamp((bt - t0) / 0.1);
    return k;
  }
  /** Slide-in from an offset. Always does ctx.save(). Returns eased progress. */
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
  /** Radial burst of dots and sparkles spawned at tb (seconds), evaluated at t. */
  function burst(ctx, x, y, age, cols, n = 10, R = 120, size = 9) {
    if (age < 0 || age > 0.8) return;
    const k = E.out3(age / 0.8), al = 1 - age / 0.8;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU + rnd(i, 3) * 0.6, d = R * (0.5 + 0.5 * rnd(i, 4)) * k;
      const col = cols[i % cols.length];
      if (i % 3 === 0) sparkle(ctx, x + cos(an) * d, y + sin(an) * d, size * 1.5 * al, col, an, 1);
      else { ctx.globalAlpha *= 1; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + cos(an) * d, y + sin(an) * d, size * al, 0, TAU); ctx.fill(); }
    }
  }
  function ring(ctx, x, y, age, R, col, w = 8, dur = 0.6) {
    if (age < 0 || age > dur) return;
    const k = E.out3(age / dur);
    ctx.save(); ctx.globalAlpha *= 1 - age / dur; ctx.strokeStyle = col; ctx.lineWidth = w * (1 - k * 0.7); ctx.beginPath(); ctx.arc(x, y, R * k, 0, TAU); ctx.stroke(); ctx.restore();
  }
  function check(ctx, x, y, s, k, col, lw = 9) { // animated tick, k 0..1
    if (k <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = lw; ctx.strokeStyle = col;
    const p = [[-14, 1], [-4, 12], [16, -12]];
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
    const k1 = clamp(k * 2), k2 = clamp(k * 2 - 1);
    ctx.lineTo(lerp(p[0][0], p[1][0], k1), lerp(p[0][1], p[1][1], k1));
    if (k2 > 0) ctx.lineTo(lerp(p[1][0], p[2][0], k2), lerp(p[1][1], p[2][1], k2));
    ctx.stroke(); ctx.restore();
  }
  function windowFrame(ctx, x, y, w, h, title, o = {}) {
    shadowRR(ctx, x, y, w, h, 26);
    rrect(ctx, x, y, w, h, 26, o.body || "#1b2262", 7);
    ctx.save(); V.rr(ctx, x, y, w, h, 26); ctx.clip();
    ctx.fillStyle = o.bar || "#2c378f"; ctx.fillRect(x, y, w, 62);
    ctx.restore();
    line(ctx, x + 3, y + 62, x + w - 3, y + 62, INK, 5);
    [["#ff5d6c", 0], ["#ffd23f", 1], ["#35f0a4", 2]].forEach(([c, i]) => circle(ctx, x + 36 + i * 32, y + 31, 10, c, 3.5));
    if (title) mono(ctx, title, x + w / 2, y + 40, 25, "#b9c4ff", { align: "center", weight: 600 });
  }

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
  const BGC = [
    ["#0b1442", "#1a2166", "#27e1ff"], // 0 blue
    ["#0a1a4a", "#17447f", "#8fe0ff"], // 1 icy
    ["#12163a", "#2a2b5a", "#ff4d4d"], // 2 bleak
    ["#2e1255", "#9a3f62", "#ffb24a"], // 3 warm
    ["#0e1a4c", "#252b80", "#8b5cf6"], // 4 violet
    ["#1a1052", "#4c1a7c", "#ff3ea5"], // 5 magenta
    ["#0a2542", "#0e4b6e", "#35f0a4"], // 6 teal
    ["#0b2a4c", "#12606a", "#9dff3c"], // 7 green
  ];
  const HOLO = [ // floating holographic windows [x, y, w, h, depth, phase]
    [1450, 90, 340, 210, 0.5, 0], [60, 90, 260, 160, 0.4, 1.7], [1560, 640, 300, 190, 0.6, 3.1],
    [40, 640, 280, 170, 0.35, 4.2], [780, 40, 300, 130, 0.3, 5.0], [1230, 800, 360, 150, 0.45, 2.3],
  ];
  /** Cached full-size background for bar k (gradient + soft glow; bar 3 also gets the warm centre glow). */
  function bgImg(k) {
    return V.cache("p_v1_bg" + k, 1920, 1080, (g) => {
      const c = BGC[k];
      g.fillStyle = V.vgrad(g, 0, 1080, c[0], c[1]); g.fillRect(0, 0, 1920, 1080);
      const glow = (x, y, r, col, a) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, V.rgba(col, a)); gr.addColorStop(0.25, V.rgba(col, a * 0.55)); gr.addColorStop(0.6, V.rgba(col, a * 0.14)); gr.addColorStop(1, V.rgba(col, 0));
        g.globalCompositeOperation = "lighter"; g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = "source-over";
      };
      glow(960, 560, 900, c[2], 0.2);
      if (k === 3) { glow(960, 470, 780, "#ff9f3c", 0.5); glow(960, 470, 430, "#fff4e0", 0.35); }
    });
  }
  function drawBG(ctx, f, k, bt) {
    const t = f.t, cur = BGC[k], prev = BGC[Math.max(0, k - 1)];
    const e = k === 0 ? 1 : E.out3(clamp(bt / 0.5));
    const cg = e > 0.5 ? cur[2] : prev[2];
    if (e < 1) { ctx.drawImage(bgImg(k - 1), 0, 0, 1920, 1080); ctx.globalAlpha = e; ctx.drawImage(bgImg(k), 0, 0, 1920, 1080); ctx.globalAlpha = 1; }
    else ctx.drawImage(bgImg(k), 0, 0, 1920, 1080);
    V.glow(ctx, 960, 560, 420, cg, 0.05 * f.pulse);
    // dot grid with a travelling ripple
    ctx.fillStyle = cg;
    const sc = (t * 14) % 60;
    for (let gx = -1; gx < 33; gx++) for (let gy = 0; gy < 19; gy++) {
      const x = gx * 60 - sc + 60, y = gy * 60 + 30;
      const d = Math.hypot(x - 960, y - 560), w = 0.5 + 0.5 * sin(d / 120 - t * 3.0);
      ctx.globalAlpha = 0.07 + 0.2 * w * w * (0.5 + f.pulse * 0.5);
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    // floating holographic windows
    ctx.save();
    HOLO.forEach((h, i) => {
      const ox = sin(t * 0.5 + h[5]) * 18 * h[4], oy = cos(t * 0.43 + h[5]) * 14 * h[4];
      const x = h[0] + ox, y = h[1] + oy;
      ctx.globalAlpha = 0.10 + 0.05 * h[4];
      V.rr(ctx, x, y, h[2], h[3], 18); ctx.fillStyle = cg; ctx.fill();
      ctx.globalAlpha = 0.38 * h[4] + 0.08; ctx.strokeStyle = cg; ctx.lineWidth = 3; V.rr(ctx, x, y, h[2], h[3], 18); ctx.stroke();
      ctx.fillRect(x + 18, y + 18, 40, 5);
      for (let r = 0; r < 4; r++) { const ww = (0.3 + 0.6 * rnd(i * 9 + r)) * (h[2] - 60); ctx.globalAlpha = 0.20 * h[4] + 0.04; ctx.fillRect(x + 18, y + 44 + r * 24, ww, 7); }
    });
    ctx.restore();
    // dust motes
    for (let i = 0; i < 36; i++) {
      const sp = 14 + rnd(i, 1) * 26, y = (1180 - ((t * sp + rnd(i, 2) * 1300) % 1300)), x = rnd(i, 3) * 1920 + sin(t * 0.7 + i) * 20;
      ctx.globalAlpha = 0.12 + 0.2 * rnd(i, 4); ctx.fillStyle = "#fff"; ctx.fillRect(x, y, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------ bar wipes */
  // d = seconds from the bar line (negative = just before). Cover in 0.13 s, uncover in 0.28 s.
  const WIPES = ["slantR", "circle", "slantL", "slantUp", "circle", "slantR", "slantL"];
  function barWipe(ctx, f) {
    const st = f.sec.t, j = Math.round(st / BAR);
    if (j < 1 || j > 7) return;
    const d = st - j * BAR;
    if (d < -0.14 || d > 0.3) return;
    const pin = clamp((d + 0.14) / 0.14), pout = clamp(d / 0.3);
    const type = WIPES[j - 1], W = 1920, H = 1080;
    const cols = [BGC[j][2], "#ffd23f", INK];
    ctx.save();
    if (type === "circle") {
      const cx = 960, cy = 540, Rm = 1250;
      for (let L = 2; L >= 0; L--) {
        const a = E.in2(clamp(pin * 1.1 - L * 0.12)) * Rm, b = E.out3(clamp(pout * 1.15 - (2 - L) * 0.1)) * Rm;
        if (d < 0) { ctx.beginPath(); ctx.arc(cx, cy, a, 0, TAU); ctx.fillStyle = cols[L]; ctx.fill(); }
        else if (b < Rm) { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, b, 0, TAU, true); ctx.fillStyle = cols[L]; ctx.fill("evenodd"); }
      }
    } else {
      const s = 300, up = type === "slantUp", flip = type === "slantL";
      for (let L = 2; L >= 0; L--) {
        const lead = E.in2(clamp(pin * 1.15 - L * 0.12)), trail = E.out3(clamp(pout * 1.2 - (2 - L) * 0.1));
        const span = (up ? H : W) + s + 20;
        const xl = lead * span - 10, xt = trail * span - 10;
        if (up) { // bottom -> top
          ctx.beginPath(); ctx.moveTo(0, H - xt); ctx.lineTo(W, H - xt - s); ctx.lineTo(W, H - xl - s); ctx.lineTo(0, H - xl); ctx.closePath();
        } else {
          const A = (x) => (flip ? W - x : x);
          ctx.beginPath(); ctx.moveTo(A(xt), 0); ctx.lineTo(A(xl), 0); ctx.lineTo(A(xl - s), H); ctx.lineTo(A(xt - s), H); ctx.closePath();
        }
        ctx.fillStyle = cols[L]; ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ============================================================== BAR 0 */
  // Empty folder window, tumbleweed, one-line prompt typed, ENTER pressed.
  function bar0(ctx, f, bt, st, P) {
    const t = f.t, wx = 120, wy = 130, ww = 900, wh = 560;
    // folder window
    let k = enter(ctx, wx + ww / 2, wy + wh / 2, bt, 0.12, 0.5, 0.45);
    if (k > 0) {
      windowFrame(ctx, wx, wy, ww, wh, "~/music-video", { body: "#161d57" });
      // sidebar-less content: dotted "no files" outline
      const cx0 = wx + 34, cy0 = wy + 92, cw = ww - 68, ch = wh - 92 - 76;
      ctx.save();
      V.rr(ctx, cx0, cy0, cw, ch, 22); ctx.fillStyle = "rgba(8,12,44,0.55)"; ctx.fill();
      ctx.setLineDash([16, 14]); ctx.lineDashOffset = -t * 36; ctx.lineWidth = 5; ctx.strokeStyle = "rgba(160,180,255,0.7)";
      V.rr(ctx, cx0, cy0, cw, ch, 22); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); V.rr(ctx, cx0, cy0, cw, ch, 22); ctx.clip();
      // ghost file outlines that blink in and out
      for (let i = 0; i < 4; i++) {
        const gx = cx0 + 90 + i * 190, gy = cy0 + 40 + (i % 2) * 22, a = 0.18 + 0.22 * Math.max(0, sin(t * 1.4 + i * 1.7));
        ctx.globalAlpha = a; ctx.setLineDash([9, 8]); ctx.strokeStyle = "#b9c4ff"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 50, gy); ctx.lineTo(gx + 76, gy + 26); ctx.lineTo(gx + 76, gy + 100); ctx.lineTo(gx, gy + 100); ctx.closePath(); ctx.stroke();
        ctx.setLineDash([]); mono(ctx, "?", gx + 38, gy + 74, 38, "#b9c4ff", { align: "center" });
      }
      ctx.globalAlpha = 1;
      // empty open folder icon
      const fx = cx0 + cw / 2, fy = cy0 + ch / 2 + 22;
      ctx.save(); ctx.translate(fx, fy + sin(t * 2.4) * 4); ctx.scale(1.35, 1.35);
      ctx.beginPath(); ctx.moveTo(-100, -30); ctx.lineTo(-100, -62); ctx.quadraticCurveTo(-100, -74, -88, -74); ctx.lineTo(-38, -74); ctx.lineTo(-18, -54); ctx.lineTo(88, -54); ctx.quadraticCurveTo(100, -54, 100, -42); ctx.lineTo(100, -30); ctx.closePath();
      fillStroke(ctx, "#ffb74a", 6);
      ctx.beginPath(); ctx.moveTo(-108, -34); ctx.lineTo(114, -34); ctx.lineTo(96, 52); ctx.quadraticCurveTo(94, 62, 82, 62); ctx.lineTo(-84, 62); ctx.quadraticCurveTo(-96, 62, -98, 50); ctx.closePath();
      fillStroke(ctx, "#ffd23f", 6);
      mono(ctx, "0 files", 0, 20, 30, INK, { align: "center", weight: 800 });
      ctx.restore();
      // tumbleweed rolling through
      const tw = ((t * 150) % (cw + 200)) - 100, tr = 34;
      ctx.save(); ctx.translate(cx0 + tw, cy0 + ch - 44 - Math.abs(sin(t * 6)) * 14); ctx.rotate(t * 5);
      ctx.strokeStyle = "#caa46a"; ctx.lineWidth = 4;
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(0, 0, tr * (0.55 + 0.45 * rnd(i, 6)), tr * (0.35 + 0.5 * rnd(i, 7)), rnd(i, 8) * PI, 0, TAU); ctx.stroke(); }
      ctx.restore();
      ctx.restore();
      // status bar
      mono(ctx, "0 items", wx + 40, wy + wh - 26, 24, "#8f9bff", { weight: 600 });
      mono(ctx, "0 B", wx + ww - 40, wy + wh - 26, 24, "#8f9bff", { align: "right", weight: 600 });
    }
    ctx.restore();

    // prompt bar
    const px = 120, py = 770, pw = 1040, phh = 104;
    const cmd = "make a music video", shown = V.typed(cmd, 0.6, 15, bt);
    const enterT = 1.95, pressed = bt >= enterT;
    k = slide(ctx, 0, 220, bt, 0.3, 0.55);
    if (k > 0) {
      shadowRR(ctx, px, py, pw, phh, 52);
      V.rr(ctx, px, py, pw, phh, 52); ctx.fillStyle = "#0b1033"; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = V.C.cyan; ctx.stroke();
      V.glow(ctx, px + pw / 2, py + phh / 2, 560, V.C.cyan, 0.12 + 0.1 * f.pulse);
      mono(ctx, ">", px + 46, py + 68, 46, V.C.cyan, { weight: 800 });
      mono(ctx, shown, px + 100, py + 66, 46, "#ffffff", { weight: 700 });
      const tw = ctx.measureText ? 0 : 0;
      ctx.save(); ctx.font = `700 46px ${MONO}`; const mw = ctx.measureText(shown).width; ctx.restore();
      if (bt > 0.6 && shown.length < cmd.length) { // little key-press sparks above the caret
        const ph = ((bt - 0.6) * 15) % 1;
        ctx.strokeStyle = V.C.yellow; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.globalAlpha *= 1 - ph;
        for (let q = -1; q <= 1; q++) { const a = -PI / 2 + q * 0.7; line(ctx, px + 112 + mw + cos(a) * (10 + 22 * ph), py + 26 + sin(a) * (10 + 22 * ph), px + 112 + mw + cos(a) * (26 + 22 * ph), py + 26 + sin(a) * (26 + 22 * ph), V.C.yellow, 4); }
        ctx.globalAlpha = 1;
      }
      if (!pressed || (bt - enterT) < 0.0) {
        const typing = shown.length < cmd.length && bt > 0.6;
        if (typing || V.blink(t, 1.6)) { ctx.fillStyle = V.C.cyan; ctx.fillRect(px + 100 + mw + 6, py + 26, 24, 52); }
      }
      // send button
      const bs = pressed ? 1 - 0.14 * Math.max(0, 1 - (bt - enterT) / 0.12) : 1;
      circle(ctx, px + pw - 62, py + phh / 2, 36 * bs, pressed ? V.C.lime : V.C.cyan, 5);
      ctx.save(); ctx.translate(px + pw - 62, py + phh / 2 + 2); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -14); ctx.moveTo(-14, -2); ctx.lineTo(0, -16); ctx.lineTo(14, -2); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    // "just one line" tag
    k = enter(ctx, 1250, 700, bt, 1.0, 0.4);
    if (k > 0) {
      ctx.save(); ctx.translate(1250, 700); ctx.rotate(-0.06);
      rrect(ctx, -150, -34, 300, 68, 18, V.C.yellow, 6);
      txt(ctx, "just 1 line", 0, 12, 36, INK, { align: "center", weight: 900 });
      ctx.restore();
    }
    ctx.restore();
    // ENTER keycap
    k = enter(ctx, 1275, 818, bt, 0.8, 0.45);
    if (k > 0) {
      const dy = pressed ? 10 * Math.min(1, (bt - enterT) / 0.05) * (1 - 0.7 * clamp((bt - enterT - 0.15) / 0.15)) : 0;
      rrect(ctx, 1170, 760 + 12, 210, 100, 22, "#0a0e2a", 6);
      rrect(ctx, 1170, 760 + dy, 210, 94 - dy * 0.4, 22, pressed ? "#c8ffe0" : "#e8ecff", 6);
      mono(ctx, "enter ↵", 1275, 825 + dy, 38, INK, { align: "center", weight: 800 });
    }
    ctx.restore();
    P();
    if (bt >= enterT) {
      const a = bt - enterT;
      ring(ctx, 1275, 810, a, 220, V.C.lime, 10, 0.55);
      ring(ctx, 1275, 810, a - 0.08, 150, V.C.cyan, 8, 0.5);
      burst(ctx, 1275, 810, a, [V.C.lime, V.C.yellow, V.C.cyan], 14, 190, 10);
      ctx.save(); ctx.globalAlpha = 0.5 * clamp(1 - a / 0.25); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 1920, 1080); ctx.restore();
    }
  }
  function ps0(bt, f) {
    const e = bt > 1.95 ? prog(bt, 1.95, 2.2) : 0;
    return { x: 1510, y: 520, s: 0.8, look: [-0.8 + 0.2 * sin(bt * 4), 0.7], armL: lerp(100 + 6 * sin(bt * 5), 150, e), armR: lerp(18, 150, e), elbowL: 4, eyes: e > 0.5 ? "happy" : "cursor", smile: 0.9 };
  }

  /* ============================================================== BAR 1 */
  function frostSpike(ctx, x, y, an, len, w) {
    ctx.beginPath(); ctx.moveTo(x - sin(an) * w, y + cos(an) * w); ctx.lineTo(x + cos(an) * len, y + sin(an) * len); ctx.lineTo(x + sin(an) * w, y - cos(an) * w); ctx.closePath(); ctx.fill();
  }
  /** Stopwatch. frost 0..1 (cold), melt = true draws drips instead. */
  function stopwatch(ctx, cx, cy, r, t, bt, frost, melt) {
    ctx.save(); ctx.translate(cx, cy);
    // crown + side button
    rrect(ctx, -22, -r - 46, 44, 44, 8, "#9fb6ff", 6);
    rrect(ctx, -34, -r - 62, 68, 24, 10, "#c8d4ff", 6);
    ctx.save(); ctx.rotate(PI / 4); rrect(ctx, -14, -r - 40, 28, 34, 6, "#9fb6ff", 6); ctx.restore();
    // ring + face
    circle(ctx, 0, 0, r, "#8fa9ff", 9);
    circle(ctx, 0, 0, r - 24, mixHex(PAPER, "#dff6ff", frost), 6);
    const fr = V.rgb("#bfeaff");
    // ticks
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU - PI / 2, big = i % 5 === 0, r1 = r - 34, r2 = r - (big ? 62 : 48);
      line(ctx, cos(a) * r1, sin(a) * r1, cos(a) * r2, sin(a) * r2, INK, big ? 7 : 3.5);
    }
    ["12", "3", "6", "9"].forEach((s, i) => { const a = (i / 4) * TAU - PI / 2; mono(ctx, s, cos(a) * r * 0.58, sin(a) * r * 0.58 + r * 0.06, r * 0.2, INK, { align: "center", weight: 800 }); });
    // hands: second hand ticks in steps each 0.3 s with overshoot
    const ts = t / 0.3, step = Math.floor(ts), fr2 = ts - step, ov = 1 + 0.6 * sin(clamp(fr2 * 4) * PI) * (1 - clamp(fr2 * 4));
    const ang = ((step + clamp(fr2 * 5, 0, 1) * 1) / 20) * TAU + 0.3 * (ov - 1) * 0.2;
    ctx.save(); ctx.rotate(ang);
    line(ctx, 0, 24, 0, -(r - 52), "#ff4d6d", 8); ctx.restore();
    ctx.save(); ctx.rotate(t * 0.12); line(ctx, 0, 0, 0, -(r - 100), INK, 12); ctx.restore();
    circle(ctx, 0, 0, 16, "#ff4d6d", 5);
    // frost: spikes inward from the ring + hanging icicles
    if (frost > 0) {
      ctx.fillStyle = "rgba(235,250,255,0.95)";
      const N = 46;
      for (let i = 0; i < N; i++) {
        const gr = clamp(frost * 1.5 - rnd(i, 1) * 0.5), an = (i / N) * TAU + rnd(i, 2) * 0.1;
        const rr = r - 22, len = -(10 + 40 * rnd(i, 3)) * gr;
        frostSpike(ctx, cos(an) * rr, sin(an) * rr, an + PI, -len, 7 + 5 * rnd(i, 4));
      }
      // rim frost
      ctx.strokeStyle = `rgba(230,248,255,${0.55 * frost})`; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0, 0, r - 22, 0, TAU); ctx.stroke();
      // icicles from the bottom
      for (let i = 0; i < 7; i++) {
        const an = PI / 2 + (i - 3) * 0.2, gr = clamp(frost * 1.6 - rnd(i, 5) * 0.6), x0 = cos(an) * (r - 4), y0 = sin(an) * (r - 4);
        const len = (36 + 44 * rnd(i, 6)) * gr;
        ctx.beginPath(); ctx.moveTo(x0 - 11, y0 - 2); ctx.lineTo(x0 + 11, y0 - 2); ctx.lineTo(x0 + 1, y0 + len); ctx.closePath(); fillStroke(ctx, "#dff6ff", 4);
      }
      // frosty face haze
      const g = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r - 24);
      g.addColorStop(0, "rgba(220,245,255,0)"); g.addColorStop(1, `rgba(220,245,255,${0.75 * frost})`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r - 24, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function snowflake(ctx, x, y, r, rot, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= a; ctx.strokeStyle = "#e8f8ff"; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) { ctx.rotate(PI / 3); ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke(); }
    ctx.restore();
  }
  function bar1(ctx, f, bt, st, P) {
    const t = f.t;
    // --- lyrics sheet
    let k = slide(ctx, -600, 0, bt, 0.0, 0.6);
    if (k > 0) {
      ctx.save(); ctx.translate(330, 470); ctx.rotate(-0.045 + 0.01 * sin(t * 1.5));
      shadowRR(ctx, -230, -310, 460, 620, 14);
      rrect(ctx, -230, -310, 460, 620, 14, PAPER, 7);
      rrect(ctx, -110, -336, 220, 62, 16, V.C.magenta, 6);
      txt(ctx, "LYRICS", 0, -292, 40, "#fff", { align: "center", weight: 900 });
      line(ctx, -178, -250, -178, 292, "rgba(255,77,109,0.6)", 4);
      const ly = ["[verse 1]", "one line prompt", "in an empty folder", "lyrics, a shot list,", "clock getting colder", "no crew on call,", "no render farm", "just a model that's", "calm and warm"];
      ly.forEach((s, i) => {
        const y = -190 + i * 58, sh = V.typed(s, 0.35 + i * 0.2, 26, bt);
        mono(ctx, sh, -156, y, 29, i === 0 ? V.C.magenta : "#2a2f6b", { weight: i === 0 ? 800 : 600 });
        line(ctx, -190, y + 14, 210, y + 14, "rgba(60,80,160,0.18)", 2.5);
      });
      // pen cursor on the active line
      const act = Math.min(8, Math.floor((bt - 0.35) / 0.2));
      if (act >= 0 && bt < 2.2) { ctx.fillStyle = V.C.magenta; ctx.globalAlpha *= V.blink(t, 3); ctx.fillRect(-156 + V.typed(ly[act], 0.35 + act * 0.2, 26, bt).length * 17.4, -190 + act * 58 - 26, 13, 34); }
      ctx.restore();
    }
    ctx.restore();
    // --- shot list clipboard
    k = slide(ctx, 0, 700, bt, 0.22, 0.65);
    if (k > 0) {
      ctx.save(); ctx.translate(900, 460); ctx.rotate(0.03 + 0.01 * sin(t * 1.3 + 1));
      shadowRR(ctx, -250, -330, 500, 660, 22);
      rrect(ctx, -250, -330, 500, 660, 22, "#caa27a", 7);
      rrect(ctx, -218, -292, 436, 600, 12, PAPER, 5);
      rrect(ctx, -80, -356, 160, 62, 14, "#aab4d4", 6);
      circle(ctx, 0, -334, 11, "#59618f", 4);
      txt(ctx, "SHOT LIST", 0, -234, 42, INK, { align: "center", weight: 900 });
      line(ctx, -190, -214, 190, -214, INK, 5);
      const sl = [["WIDE", "empty folder"], ["CLOSE", "prompt bar"], ["PAN", "server rack"], ["TOP", "the plan"], ["ZOOM", "waveform"], ["CUT", "13 scenes"], ["LOOP", "every frame"]];
      sl.forEach(([a, b], i) => {
        const y = -150 + i * 66, tk = 0.55 + i * 0.22, rk = prog(bt, tk, tk + 0.35, E.outBack);
        ctx.save(); ctx.globalAlpha *= clamp(rk * 2);
        ctx.translate((1 - Math.min(1, rk)) * 80, 0);
        rrect(ctx, -196, y - 26, 44, 44, 10, "#fff", 5);
        const ck = prog(bt, tk + 0.3, tk + 0.55, E.out2);
        check(ctx, -174, y - 4, 1.0, ck, V.C.mint, 8);
        mono(ctx, a, -136, y + 2, 20, "#c0392b", { weight: 800 });
        txt(ctx, b, -136, y + 28, 27, INK, { weight: 700 });
        ctx.restore();
      });
      ctx.restore();
    }
    ctx.restore();
    // --- freezing stopwatch
    const frost = clamp(0.08 + bt / 1.9);
    k = enter(ctx, 1560, 300, bt, 0.1, 0.5, 0.3);
    if (k > 0) {
      const sh = frost > 0.6 ? sin(bt * 70) * 2.4 * (frost - 0.6) : 0;
      ctx.translate(sh, 0);
      stopwatch(ctx, 1560, 300, 176, t, bt, frost, false);
    }
    ctx.restore();
    // frost creeping in from the screen edges
    { const fv = V.cache("p_v1_frostvig", 1920, 1080, (g) => { const gr = g.createRadialGradient(960, 540, 520, 960, 540, 1150); gr.addColorStop(0, "rgba(190,235,255,0)"); gr.addColorStop(1, "rgba(190,235,255,1)"); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080); });
      ctx.globalAlpha = 0.42 * frost; ctx.drawImage(fv, 0, 0, 1920, 1080); ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(235,250,255,${0.9 * clamp(frost * 1.3)})`;
      for (let i = 0; i < 48; i++) {
        const gr = clamp(frost * 1.6 - rnd(i, 21) * 0.6), L = (18 + 60 * rnd(i, 22)) * gr, x = (i + rnd(i, 23) * 0.8) * 40;
        ctx.beginPath(); ctx.moveTo(x - 12, 0); ctx.lineTo(x + 12, 0); ctx.lineTo(x + (rnd(i, 24) - 0.5) * 20, L); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 12, 1080); ctx.lineTo(x + 12, 1080); ctx.lineTo(x + (rnd(i, 25) - 0.5) * 20, 1080 - L * 0.7); ctx.fill();
        if (i < 27) { const y = i * 40; ctx.beginPath(); ctx.moveTo(0, y - 12); ctx.lineTo(0, y + 12); ctx.lineTo(L, y + (rnd(i, 26) - 0.5) * 20); ctx.fill(); ctx.beginPath(); ctx.moveTo(1920, y - 12); ctx.lineTo(1920, y + 12); ctx.lineTo(1920 - L, y + (rnd(i, 27) - 0.5) * 20); ctx.fill(); }
      } }
    // snow around the clock
    ctx.save();
    for (let i = 0; i < 26; i++) {
      const sp = 40 + 50 * rnd(i, 1), x = 1220 + rnd(i, 2) * 700 + sin(t * 1.2 + i) * 24, y = ((t * sp + rnd(i, 3) * 1000) % 1000) - 40;
      snowflake(ctx, x, y, 5 + 7 * rnd(i, 4), t * (0.5 + rnd(i, 5)), clamp(frost * 1.4) * 0.9);
    }
    ctx.restore();
    const o = P();
    breath(ctx, f, o, st);
  }
  function ps1(bt, f) {
    const sh = 0.7 + 0.3 * bt;
    return { x: 1610 + sin(f.t * 55) * 3, y: 765, s: 0.7, rot: sin(f.t * 40) * 0.02, armL: 45, armR: 45, elbowL: 150, elbowR: 150, look: [0, 0.2], eyes: "cursor", smile: 0.2, squash: 0.02 * sin(f.t * 60) };
  }
  function breath(ctx, f, o, st) { // breath puffs from the mouth, drawn after Pix
    const t = f.t, mx = o.head.x, my = o.head.y + 46 * st.s;
    for (let n = Math.floor(t / 0.6) - 2; n <= Math.floor(t / 0.6); n++) {
      const a = t - (n * 0.6 + 0.15); if (a < 0 || a > 1.3) continue;
      for (let i = 0; i < 4; i++) {
        const r = 12 + 22 * a + i * 5, x = mx + 40 + a * 90 + i * 16, y = my - a * 60 + sin(a * 5 + i) * 8;
        ctx.globalAlpha = 0.6 * (1 - a / 1.3) * (1 - i * 0.18); ctx.fillStyle = "#e8f6ff"; ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** local Pix coordinates (as returned for handL/handR by V.Pix.draw) -> canvas coordinates. */
  function toCanvas(st, f, p) {
    const hover = sin(f.t * 2.4) * 7, sx = st.s * (1 + st.squash), sy = st.s * (1 - st.squash);
    const lx = p.x * sx, ly = p.y * sy, c = cos(st.rot), s = sin(st.rot);
    return { x: st.x + lx * c - ly * s, y: st.y + hover * st.s + lx * s + ly * c };
  }
  function tumble(ctx, x, y, r, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.strokeStyle = "#caa46a"; ctx.lineWidth = 4;
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(0, 0, r * (0.55 + 0.45 * rnd(i, 6)), r * (0.35 + 0.5 * rnd(i, 7)), rnd(i, 8) * PI, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  function poof(ctx, x, y, age, R = 60, col = "#dfe6ff") {
    if (age < 0 || age > 0.7) return;
    const k = E.out3(age / 0.7);
    ctx.save(); ctx.globalAlpha *= 0.7 * (1 - age / 0.7); ctx.fillStyle = col;
    for (let i = 0; i < 6; i++) { const an = (i / 6) * TAU; ctx.beginPath(); ctx.arc(x + cos(an) * R * k, y + sin(an) * R * 0.45 * k - 14 * k, R * 0.34 * (1 - k * 0.3), 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  /* ============================================================== BAR 2 */
  function directorChair(ctx, x, y, sc, col, label) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
    ctx.fillStyle = "rgba(2,4,22,0.35)"; ctx.beginPath(); ctx.ellipse(0, 8, 140, 22, 0, 0, TAU); ctx.fill();
    const wood = "#d9965a";
    const wl = (x1, y1, x2, y2, w = 14) => { line(ctx, x1, y1, x2, y2, INK, w + 10); line(ctx, x1, y1, x2, y2, wood, w); };
    wl(-92, -2, 92, -118); wl(92, -2, -92, -118);
    wl(-98, -140, -98, -302); wl(98, -140, 98, -302);
    wl(-112, -222, -72, -222, 12); wl(112, -222, 72, -222, 12);
    rrect(ctx, -114, -158, 228, 38, 14, col, 7);
    rrect(ctx, -110, -318, 220, 86, 12, col, 7);
    ctx.fillStyle = "rgba(255,255,255,0.25)"; for (let i = 0; i < 4; i++) ctx.fillRect(-98 + i * 56, -308, 26, 66);
    txt(ctx, label, 0, -258, 38, "#fff", { align: "center", weight: 900, spacing: 3, stroke: INK, strokeW: 7 });
    ctx.restore();
  }
  function spider(ctx, x, y, r, top) {
    line(ctx, x, top, x, y, "rgba(255,255,255,0.75)", 3);
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
      const a = 0.3 + i * 0.42; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sd * cos(a) * r * 1.5, y - sin(a) * r * 1.2); ctx.lineTo(x + sd * r * 2.2, y + (i - 1) * r * 0.6); ctx.stroke();
    }
    circle(ctx, x, y, r, "#2a2f5c", 4);
    circle(ctx, x - r * 0.35, y - r * 0.2, r * 0.28, "#fff", 0); circle(ctx, x + r * 0.35, y - r * 0.2, r * 0.28, "#fff", 0);
    circle(ctx, x - r * 0.3, y - r * 0.15, r * 0.12, INK, 0); circle(ctx, x + r * 0.4, y - r * 0.15, r * 0.12, INK, 0);
  }
  function phone(ctx, x, y, rot, t, bt) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    // vibration arcs
    const ringing = bt < 1.5;
    if (ringing) for (let i = 0; i < 3; i++) {
      const a = ((t * 2.2 + i / 3) % 1), r = 130 + a * 70;
      ctx.save(); ctx.globalAlpha = (1 - a) * 0.8; ctx.strokeStyle = V.C.yellow; ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(0, 0, r + 60, PI * 1.05, PI * 1.28); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r + 60, -PI * 0.28, -PI * 0.05); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r + 60, PI * 0.05, PI * 0.28); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r + 60, PI * 0.72, PI * 0.95); ctx.stroke();
      ctx.restore();
    }
    if (ringing) ctx.translate(sin(t * 90) * 3, 0);
    shadowRR(ctx, -92, -172, 184, 344, 36);
    rrect(ctx, -92, -172, 184, 344, 36, "#3a4290", 8);
    rrect(ctx, -78, -150, 156, 300, 24, "#0b1033", 5);
    circle(ctx, 0, -161, 5, "#0b1033", 0);
    mono(ctx, "CONTACTS", 0, -112, 21, "#9fb0ff", { align: "center", weight: 700 });
    line(ctx, -62, -96, 62, -96, "rgba(159,176,255,0.4)", 2);
    mono(ctx, "0", 0, 36, 150, V.C.red, { align: "center", weight: 900 });
    mono(ctx, "no one :(", 0, 78, 24, "#9fb0ff", { align: "center", weight: 600 });
    // call button
    circle(ctx, 0, 122, 21, bt < 1.5 ? V.C.lime : "#59618f", 4);
    ctx.restore();
  }
  function rackUnit(ctx, x, y, w, h, i, t) {
    rrect(ctx, x, y, w, h, 8, "#3b4390", 5);
    for (let v = 0; v < 4; v++) line(ctx, x + 18, y + 16 + v * 12, x + w * 0.5, y + 16 + v * 12, "rgba(10,14,40,0.55)", 4);
    for (let l = 0; l < 4; l++) circle(ctx, x + w - 34 - l * 22, y + h / 2, 6, i === 1 && l === 0 && V.blink(t, 1.7) ? V.C.red : "#262d6b", 2.5);
    rrect(ctx, x + w * 0.54, y + 14, w * 0.2, h - 28, 5, "#1d2352", 3);
  }
  function rack(ctx, cx, top, w, h, t) {
    ctx.save(); ctx.translate(cx, top);
    shadowRR(ctx, -w / 2, 0, w, h, 16);
    rrect(ctx, -w / 2, 0, w, h, 16, "#262d66", 8);
    const n = 5, uh = (h - 44) / n;
    for (let i = 0; i < n; i++) rackUnit(ctx, -w / 2 + 18, 22 + i * uh, w - 36, uh - 10, i, t);
    // dangling cables
    ctx.lineCap = "round";
    [[-80, "#ff4d6d"], [-30, V.C.yellow], [40, V.C.cyan]].forEach(([dx, c], i) => {
      ctx.beginPath(); ctx.moveTo(dx, h - 24); ctx.bezierCurveTo(dx + 20, h + 40, dx - 40 + i * 40, h + 20, dx + 40 - i * 20, h + 60 + i * 12);
      ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = 8; ctx.stroke();
    });
    ctx.restore();
  }
  function bigX(ctx, cx, cy, size, k, col) {
    if (k <= 0) return;
    const sc = 1 + 1.6 * (1 - E.out5(k));
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.globalAlpha *= clamp(k * 3);
    V.glow(ctx, 0, 0, size * 1.8, col, 0.55);
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-size, -size); ctx.lineTo(size, size); ctx.moveTo(size, -size); ctx.lineTo(-size, size);
    ctx.strokeStyle = INK; ctx.lineWidth = 66; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 44; ctx.stroke();
    ctx.restore();
  }
  function bar2(ctx, f, bt, st, P) {
    const t = f.t;
    // empty director's chairs, cobweb, spider
    let k = enter(ctx, 250, 850, bt, 0.02, 0.5, 0.2);
    if (k > 0) directorChair(ctx, 250, 850, 1.0, "#ff4d6d", "DIRECTOR");
    ctx.restore();
    k = enter(ctx, 560, 850, bt, 0.12, 0.5, 0.2);
    if (k > 0) directorChair(ctx, 560, 850, 1.0, "#3b82ff", "CREW");
    ctx.restore();
    poof(ctx, 250, 850, bt - 0.05, 100); poof(ctx, 560, 850, bt - 0.15, 100);
    if (bt > 0.3) {
      const k2 = prog(bt, 0.3, 0.7);
      spider(ctx, 690 + sin(t * 1.7) * 5, 600 + 50 * k2 + sin(t * 2.4) * 14, 14, 540);
      // cobweb in the top corner of the crew chair
      ctx.save(); ctx.globalAlpha = k2; ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 2.5;
      for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(690, 540, i * 17, PI * 0.5, PI); ctx.stroke(); }
      for (let i = 0; i < 4; i++) { const an = PI * 0.5 + (i / 3) * PI * 0.5; line(ctx, 690, 540, 690 + cos(an) * 70, 540 + sin(an) * 70, "rgba(255,255,255,0.7)", 2.5); }
      ctx.restore();
    }
    // tag over the chairs
    k = enter(ctx, 400, 490, bt, 0.35, 0.45);
    if (k > 0) {
      rrect(ctx, 300, 452, 200, 70, 18, "#0b1033", 6, V.C.red);
      mono(ctx, "crew:", 352, 498, 32, "#fff", { align: "center", weight: 800 }); mono(ctx, "0", 464, 500, 46, V.C.red, { align: "center", weight: 900 });
    }
    ctx.restore();
    // phone drops in from above
    k = slide(ctx, 0, -620, bt, 0.5, 0.75, E.outBounce);
    phone(ctx, 330, 250, -0.09 + sin(t * 1.9) * 0.015, t, bt);
    ctx.restore();
    // server rack slides in from the right
    k = slide(ctx, 700, 0, bt, 0.95, 0.55);
    rack(ctx, 1600, 170, 310, 610, t);
    ctx.restore();
    // hanging sign (pendulum)
    const sk = bt < 1.2 ? 0 : prog(bt, 1.2, 1.65, E.outBounce);
    if (sk > 0) {
      const sw = 0.2 * sin((bt - 1.2) * 6.5) * Math.exp(-(bt - 1.2) * 0.7);
      ctx.save(); ctx.translate(1600, 180 - 300 * (1 - sk)); ctx.rotate(sw);
      line(ctx, -150, 130, 0, 0, INK, 12); line(ctx, 150, 130, 0, 0, INK, 12); line(ctx, -150, 130, 0, 0, "#c9d2ff", 5); line(ctx, 150, 130, 0, 0, "#c9d2ff", 5);
      rrect(ctx, -200, 120, 400, 160, 18, V.C.yellow, 8);
      ctx.save(); ctx.beginPath(); V.rr(ctx, -200, 120, 400, 160, 18); ctx.clip();
      for (let i = -6; i < 8; i++) { ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(-200 + i * 56, 120); ctx.lineTo(-200 + i * 56 + 28, 120); ctx.lineTo(-200 + i * 56 - 8, 150); ctx.lineTo(-200 + i * 56 - 36, 150); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      rrect(ctx, -200, 120, 400, 160, 18, null, 8);
      txt(ctx, "RENDER FARM", 0, 198, 40, INK, { align: "center", weight: 900 });
      txt(ctx, "nodes: 0", 0, 256, 60, "#c0392b", { align: "center", weight: 900 });
      circle(ctx, -176, 140, 7, "#59618f", 3); circle(ctx, 176, 140, 7, "#59618f", 3);
      ctx.restore();
    }
    // red X stamp
    const xk = prog(bt, 1.8, 2.05, E.out2);
    if (xk > 0) { const sh = bt < 2.2 ? sin(bt * 120) * 5 * (1 - xk) : 0; bigX(ctx, 1600 + sh, 520, 150, xk, V.C.red); if (bt > 1.8) ring(ctx, 1600, 520, bt - 1.86, 340, "#fff", 8, 0.5); }
    // tumbleweed rolling past on the floor
    if (bt > 0.4) { const x = 1100 - ((bt - 0.4) * 520); tumble(ctx, x, 836 - Math.abs(sin(bt * 7)) * 10, 30, -bt * 6); }
    const o = P();
    // question marks above Pix
    [[0.8, -150, -40], [1.35, 130, -70], [1.9, -40, -110]].forEach(([t0, dx, dy], i) => {
      const k3 = pop(bt, t0, 0.4); if (k3 <= 0) return;
      const wob = sin(t * 6 + i) * 0.15;
      ctx.save(); ctx.translate(o.head.x + dx * st.s * 1.1, o.head.y - 130 * st.s + dy); ctx.rotate(wob); ctx.scale(k3, k3);
      txt(ctx, "?", 0, 0, 90, V.C.yellow, { align: "center", weight: 900, stroke: INK, strokeW: 14, base: "middle" });
      ctx.restore();
    });
  }
  function ps2(bt, f) {
    const beat = sin(PI * f.beat * 1) * 0.5 + 0.5; // shrug up on each beat
    const lk = bt < 0.6 ? -0.9 : bt < 1.2 ? 0.2 : bt < 1.9 ? 0.9 : 0;
    return { x: 960, y: 590, s: 1.0, armL: 50 - 10 * f.pulse, armR: 50 - 10 * f.pulse, elbowL: 85 + 15 * f.pulse, elbowR: 85 + 15 * f.pulse, look: [lk, 0.1], eyes: "cursor", smile: 0.0 };
  }

  /* ============================================================== BAR 3 */
  function heart(ctx, x, y, s, rot, fill, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.moveTo(0, 24); ctx.bezierCurveTo(-48, -6, -32, -42, 0, -18); ctx.bezierCurveTo(32, -42, 48, -6, 0, 24); ctx.closePath(); fillStroke(ctx, fill, 5);
    ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.beginPath(); ctx.arc(-14, -14, 6, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function mug(ctx, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    // steam
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.9 + i / 3) % 1;
      ctx.save(); ctx.globalAlpha *= sin(ph * PI) * 0.8; ctx.strokeStyle = "#fff"; ctx.lineWidth = 9; ctx.lineCap = "round";
      ctx.beginPath(); for (let k = 0; k <= 12; k++) { const u = k / 12, yy = -46 - u * 120 - ph * 30, xx = (i - 1) * 24 + sin(u * 6 + t * 3 + i * 2) * 11 * (0.4 + u); k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
      ctx.stroke(); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(46, 6, 28, -PI / 2, PI / 2); ctx.strokeStyle = INK; ctx.lineWidth = 24; ctx.stroke(); ctx.strokeStyle = PAPER; ctx.lineWidth = 10; ctx.stroke();
    rrect(ctx, -46, -44, 92, 98, 20, PAPER, 7);
    ctx.fillStyle = "#ff9f1c"; ctx.beginPath(); ctx.ellipse(0, -40, 40, 11, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    heart(ctx, 0, 10, 0.75, 0, "#ff5d8f", 1);
    ctx.restore();
  }
  function slider(ctx, x, y, w, label, k, c1, c2, kind) {
    mono(ctx, label, x, y + 27, 28, "#ffe9d0", { weight: 800 });
    const tx = x + 120, tw = w - 200;
    rrect(ctx, tx, y, tw, 38, 19, "#3a1a4f", 6);
    if (k > 0.02) { ctx.save(); V.rr(ctx, tx + 3, y + 3, (tw - 6) * k, 32, 16); const g = ctx.createLinearGradient(tx, 0, tx + tw, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill(); ctx.restore(); }
    circle(ctx, tx + 3 + (tw - 6) * k, y + 19, 21, "#fff", 5);
    // icon in knob
    if (kind === "sun") { circle(ctx, tx + 3 + (tw - 6) * k, y + 19, 8, "#ff9f1c", 0); }
    else { circle(ctx, tx + 3 + (tw - 6) * k, y + 19, 8, "#8fd0ff", 0); }
    mono(ctx, Math.round(k * 100) + "%", tx + tw + 38, y + 28, 26, "#ffe9d0", { weight: 800 });
  }
  function bar3(ctx, f, bt, st, P) {
    const t = f.t, cx = 960, cy = 470;
    // warm light washes in from the centre
    const wk = prog(bt, 0, 0.8, E.out3);
    if (wk < 1) { ctx.save(); ctx.globalAlpha = 0.9 * (1 - wk); const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 1500 * wk + 1); g.addColorStop(0, "#fff4e0"); g.addColorStop(0.7, "#ffb24a"); g.addColorStop(1, "rgba(255,150,60,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 1920, 1080); ctx.restore(); }
    V.glow(ctx, cx, cy, 380 + 20 * sin(t * 2.6), "#ffb24a", 0.18 + 0.08 * f.pulse);
    // slow god rays
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.08);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; ctx.fillStyle = `rgba(255,236,200,${0.07 + 0.03 * sin(t + i)})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cos(a - 0.07) * 1600, sin(a - 0.07) * 1600); ctx.lineTo(cos(a + 0.07) * 1600, sin(a + 0.07) * 1600); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    // breathing sine ribbons
    const br = 0.65 + 0.35 * sin((t / BAR) * TAU * 1.0);
    [[0, "rgba(255,200,120,0.20)", 690, 40, 0.0035, 0.9], [1, "rgba(255,130,150,0.22)", 740, 48, 0.0028, -0.7], [2, "rgba(255,244,224,0.18)", 790, 34, 0.0045, 0.6]].forEach(([i, col, base, amp, fr, sp]) => {
      ctx.beginPath(); ctx.moveTo(0, 1080);
      for (let x = 0; x <= 1920; x += 20) ctx.lineTo(x, base + amp * br * sin(x * fr + t * sp + i * 2));
      ctx.lineTo(1920, 1080); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    });
    // cushion
    let k = enter(ctx, cx, 700, bt, 0.05, 0.5, 0.3);
    if (k > 0) {
      ctx.save(); ctx.translate(cx, 656); ctx.scale(1 + 0.012 * sin((t / BAR) * TAU), 1 - 0.03 * sin((t / BAR) * TAU));
      ctx.fillStyle = "rgba(60,10,50,0.35)"; ctx.beginPath(); ctx.ellipse(0, 112, 270, 30, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-250, 0); ctx.bezierCurveTo(-285, 50, -270, 100, -220, 106); ctx.lineTo(220, 106); ctx.bezierCurveTo(270, 100, 285, 50, 250, 0); ctx.closePath(); fillStroke(ctx, "#ff7a9c", 8);
      ctx.beginPath(); ctx.ellipse(0, 0, 250, 50, 0, 0, TAU); fillStroke(ctx, "#ff9bb8", 8);
      ctx.beginPath(); ctx.ellipse(0, 4, 190, 30, 0, 0, TAU); ctx.fillStyle = "#ffb7cc"; ctx.fill();
      circle(ctx, 0, 6, 11, "#ff6f95", 4);
      for (let i = -2; i <= 2; i++) { if (!i) continue; ctx.strokeStyle = "rgba(160,30,80,0.35)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(i * 105, 52); ctx.quadraticCurveTo(i * 112, 80, i * 100, 104); ctx.stroke(); }
      ctx.restore();
    }
    ctx.restore();
    // calm / warm sliders card
    k = slide(ctx, -500, 0, bt, 0.25, 0.6);
    rrect(ctx, 100, 120, 620, 220, 30, "rgba(60,22,70,0.82)", 7);
    mono(ctx, "vibe check", 136, 172, 28, "#ffc58a", { weight: 700 });
    slider(ctx, 136, 202, 540, "calm", prog(bt, 0.5, 1.5, E.out2), "#8fd0ff", "#c8e8ff", "cloud");
    slider(ctx, 136, 262, 540, "warm", prog(bt, 0.7, 1.7, E.out2), "#ff9f1c", "#ffd23f", "sun");
    ctx.restore();
    // thawed stopwatch (callback)
    k = enter(ctx, 1640, 250, bt, 0.3, 0.5, 0.3);
    if (k > 0) {
      stopwatch(ctx, 1640, 250, 120, t * 0.3, bt, 0, false);
      for (let i = 0; i < 3; i++) {
        const a = ((t * 0.9 + i / 3) % 1), y = 250 + 118 + a * a * 150;
        ctx.globalAlpha *= 1; ctx.fillStyle = "#8fd0ff"; ctx.beginPath(); ctx.ellipse(1610 + i * 30, y, 8, 11 + a * 8, 0, 0, TAU); ctx.globalAlpha = 1 - a * 0.9; ctx.fill(); ctx.globalAlpha = 1;
      }
      txt(ctx, "thawed", 1640, 430, 30, "#ffe9d0", { align: "center", weight: 800 });
    }
    ctx.restore();
    // hearts floating up
    for (let i = 0; i < 9; i++) {
      const per = 3.2 + rnd(i, 1) * 1.6, a = ((t + rnd(i, 2) * per) % per) / per;
      const x = cx + (rnd(i, 3) - 0.5) * 760 + sin(a * 9 + i) * 26, y = 700 - a * 620;
      if (bt < 0.5 + rnd(i, 5) * 0.8) continue;
      heart(ctx, x, y, 0.5 + 0.5 * rnd(i, 4), sin(a * 7 + i) * 0.3, i % 2 ? "#ff5d8f" : "#ffb347", sin(a * PI));
    }
    const o = P();
    // mug in the right hand
    const hand = toCanvas(st, f, o.handR);
    mug(ctx, hand.x + 8 * st.s, hand.y - 18 * st.s, 0.62 * st.s / 0.88, t);
    // sparkles around
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + t * 0.4, r = 300 + 40 * sin(t * 1.1 + i); sparkle(ctx, cx + cos(a) * r * 1.3, cy + sin(a) * r * 0.8, 10 + 5 * sin(t * 3 + i), "#fff4e0", t + i, 0.8); }
  }
  function ps3(bt, f) {
    return { x: 960, y: 480, s: 0.98, armL: 20, armR: 44, elbowL: 14, elbowR: 160, look: [0.2, 0.1], eyes: "happy", smile: 1, squash: 0.025 * sin((f.t / BAR) * TAU), rot: 0.02 * sin((f.t / BAR) * TAU * 0.5) };
  }

  /* ============================================================== BAR 4 */
  let WAVE = null; // static waveform data derived from the audio features (deterministic)
  function waveData() {
    if (!WAVE) { WAVE = []; for (let i = 0; i < 96; i++) { const t = 19.2 + i * 0.1; WAVE.push(clamp(0.1 + 0.55 * V.av("rms", t) + 0.45 * V.av("drums", t) * V.av("vox", t), 0.08, 1)); } }
    return WAVE;
  }
  /** Bars of the waveform in [xa, xb] (design x), centre line cy, total x-range x0..x0+w. */
  function waveBars(ctx, x0, w, cy, amp, xa, xb, fillA, fillB) {
    const W = waveData(), N = W.length, pitch = w / N;
    const g = ctx.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, fillA); g.addColorStop(1, fillB);
    ctx.fillStyle = g;
    for (let i = Math.max(0, Math.floor((xa - x0) / pitch)); i < Math.min(N, Math.ceil((xb - x0) / pitch)); i++) {
      const h = W[i] * amp; V.rr(ctx, x0 + i * pitch + pitch * 0.16, cy - h, pitch * 0.68, h * 2, pitch * 0.3); ctx.fill();
    }
  }
  function flag(ctx, x, y, h, col, label, s = 1) {
    line(ctx, x, y, x, y - h, INK, 10); line(ctx, x, y, x, y - h, "#e8ecff", 4);
    ctx.beginPath(); ctx.moveTo(x + 2, y - h); ctx.lineTo(x + 38 * s, y - h + 15 * s); ctx.lineTo(x + 2, y - h + 30 * s); ctx.closePath(); fillStroke(ctx, col, 5);
    circle(ctx, x, y, 6, "#e8ecff", 3);
    if (label) mono(ctx, label, x + 12, y - h - 8, 22, "#fff", { weight: 800 });
  }
  const PLAN = [
    [["0:00", "intro", "boot, wake up", "#27e1ff"], ["0:09", "verse 1", "folder, prompt, plan", "#3b82ff"], ["0:28", "pre", "effort, tokens", "#ff3ea5"], ["0:38", "chorus", "think it, plan it", "#ffd23f"], ["0:57", "drop", "hook chops", "#9dff3c"]],
    [["1:02", "verse 2", "light, vectors", "#35f0a4"], ["1:21", "pre", "effort, tokens", "#ff3ea5"], ["1:31", "chorus", "bigger show", "#ffd23f"], ["1:55", "verse 3", "four subagents", "#ff9f1c"], ["2:14", "bridge", "no hands", "#8b5cf6"]],
  ];
  function bar4(ctx, f, bt, st, P) {
    const t = f.t;
    // ---- the plan scroll unrolls
    const open = prog(bt, 0.05, 1.2, E.out3), x0 = 200, xMax = 1720, xr = lerp(x0 + 30, xMax, open), top = 108, hh = 352;
    let k = enter(ctx, 960, 285, bt, 0.0, 0.3, 0.8);
    shadowRR(ctx, x0, top + 6, xr - x0, hh, 8, 6, 16, 0.3);
    ctx.fillStyle = PAPER; ctx.fillRect(x0, top, xr - x0, hh);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, top, xr - x0, hh); ctx.clip();
    // paper shading near the rollers
    let g = ctx.createLinearGradient(x0, 0, x0 + 90, 0); g.addColorStop(0, "rgba(120,80,40,0.35)"); g.addColorStop(1, "rgba(120,80,40,0)"); ctx.fillStyle = g; ctx.fillRect(x0, top, 90, hh);
    g = ctx.createLinearGradient(xr - 90, 0, xr, 0); g.addColorStop(0, "rgba(120,80,40,0)"); g.addColorStop(1, "rgba(120,80,40,0.4)"); ctx.fillStyle = g; ctx.fillRect(xr - 90, top, 90, hh);
    // scan highlight (Pix reads it once)
    const scanX = Math.min(lerp(x0, xMax, prog(bt, 0.45, 1.2, E.inOut2)), xr - 14);
    txt(ctx, "# the plan", x0 + 70, top + 70, 46, INK, { weight: 900 });
    mono(ctx, "plan.md", 1160, top + 68, 28, "#7a82b8", { weight: 600 });
    PLAN.forEach((col, ci) => col.forEach((r, i) => {
      const x = x0 + 70 + ci * 760, y = top + 134 + i * 47;
      const read = scanX > x + 300;
      if (read) { ctx.fillStyle = "rgba(39,225,255,0.2)"; ctx.fillRect(x - 14, y - 33, 700, 43); }
      mono(ctx, r[0], x, y, 30, "#c0392b", { weight: 800 });
      rrect(ctx, x + 100, y - 31, 150, 40, 12, r[3], 4);
      mono(ctx, r[1], x + 175, y - 1, 24, INK, { align: "center", weight: 900 });
      mono(ctx, r[2], x + 272, y, 27, "#2a2f6b", { weight: 600 });
    }));
    // scanner line
    if (bt > 0.45 && scanX < xMax - 10) { line(ctx, scanX, top, scanX, top + hh, V.C.cyan, 6); V.glow(ctx, scanX, top + hh / 2, 220, V.C.cyan, 0.5); }
    ctx.restore();
    // rollers
    const roller = (x) => {
      rrect(ctx, x - 30, top - 28, 60, hh + 56, 26, "#d9965a", 8);
      ctx.fillStyle = "rgba(255,255,255,0.3)"; V.rr(ctx, x - 18, top - 14, 12, hh + 28, 6); ctx.fill();
      circle(ctx, x, top - 28, 20, "#f2c48c", 6); circle(ctx, x, top + hh + 28, 20, "#f2c48c", 6);
    };
    roller(x0); roller(xr);
    ctx.restore();
    // "read once" stamp
    k = enter(ctx, 1470, 520, bt, 1.2, 0.35, 1.6);
    if (k > 0) { ctx.save(); ctx.translate(1470, 505); ctx.rotate(-0.1); rrect(ctx, -170, -34, 340, 68, 14, "rgba(255,244,224,0.96)", 6, V.C.magenta); txt(ctx, "READ: 1x", 0, 12, 38, V.C.magenta, { align: "center", weight: 900 }); ctx.restore(); }
    ctx.restore();

    // ---- waveform panel with beat flags
    const px = 130, py = 530, pw = 1220, ph = 352;
    k = slide(ctx, 0, 500, bt, 0.4, 0.6);
    shadowRR(ctx, px, py, pw, ph, 26);
    rrect(ctx, px, py, pw, ph, 26, "#10163f", 7);
    mono(ctx, "song.wav", px + 30, py + 44, 26, "#9fb0ff", { weight: 700 });
    mono(ctx, "100 bpm  ·  16 beats", px + pw - 30, py + 44, 26, "#9fb0ff", { weight: 600, align: "right" });
    const wx0 = px + 40, ww = pw - 80, wcy = py + 232;
    line(ctx, wx0, wcy, wx0 + ww, wcy, "rgba(159,176,255,0.3)", 2);
    waveBars(ctx, wx0, ww, wcy, 80, wx0, wx0 + ww, "#27e1ff", "#ff3ea5");
    // beat flags drop in one by one
    for (let i = 0; i < 16; i++) {
      const tk = 1.2 + i * 0.075, fk = bt < tk ? 0 : E.outBounce(clamp((bt - tk) / 0.35));
      if (fk <= 0) continue;
      const bx = wx0 + (i * 0.6 / 9.6) * ww + 6, down = i % 4 === 0;
      const hop = bt > 1.9 ? 0.1 * f.pulse : 0;
      ctx.save(); ctx.globalAlpha *= clamp(fk * 3);
      flag(ctx, bx, wcy - 6 - 150 * (1 - fk), down ? 112 : 84, down ? V.C.yellow : [V.C.cyan, V.C.pink, V.C.lime, V.C.orange][i % 4], down ? String(1 + i / 4) : "", down ? 1.45 + hop : 1.2 + hop);
      ctx.restore();
      if (bt > tk && bt < tk + 0.4) { ring(ctx, bx, wcy - 6, bt - tk, 40, "#fff", 5, 0.35); }
    }
    ctx.restore();
    const o = P();
  }
  function ps4(bt, f) {
    const sc = prog(bt, 0.45, 1.2, E.inOut2);
    return { x: 1590, y: 700, s: 0.76, look: [lerp(-0.9, 0.9, sc), -0.7], eyes: bt < 1.25 ? "focus" : "cursor", armL: 18, armR: lerp(60, 140, sc) + 6 * sin(f.t * 5), elbowR: 20, smile: 0.5 };
  }

  /* ============================================================== BAR 5 */
  function clapper(ctx, w, h, label, col, ang) {
    // body
    rrect(ctx, -w / 2, -h / 2 + 18, w, h - 18, 12, "#1c2260", 6);
    rrect(ctx, -w / 2 + 10, h / 2 - 34, w - 20, 22, 6, col, 4);
    txt(ctx, "SCENE", -w / 2 + 16, -h / 2 + 46, 20, "#9fb0ff", { weight: 800, spacing: 2 });
    txt(ctx, label, w / 2 - 14, h / 2 - 44 - 4, 44, "#fff", { weight: 900, align: "right" });
    // clapper arm hinged at the left
    ctx.save(); ctx.translate(-w / 2, -h / 2 + 12); ctx.rotate(ang);
    rrect(ctx, 0, -20, w, 26, 6, "#fff", 6);
    ctx.save(); V.rr(ctx, 0, -20, w, 26, 6); ctx.clip(); ctx.fillStyle = INK;
    for (let i = -1; i < 7; i++) { ctx.beginPath(); ctx.moveTo(i * 30, 6); ctx.lineTo(i * 30 + 16, 6); ctx.lineTo(i * 30 + 36, -20); ctx.lineTo(i * 30 + 20, -20); ctx.closePath(); ctx.fill(); }
    ctx.restore(); rrect(ctx, 0, -20, w, 26, 6, null, 6);
    ctx.restore();
    // stripes on body edge
    circle(ctx, -w / 2, -h / 2 + 12, 6, "#e8ecff", 3);
  }
  function ball(ctx, x, y, r, rot) {
    ctx.save(); ctx.translate(x, y);
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip(); ctx.rotate(rot);
    const cols = [V.C.magenta, V.C.yellow, V.C.cyan, V.C.lime, V.C.orange, V.C.violet];
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r + 2, (i / 6) * TAU, ((i + 1) / 6) * TAU); ctx.closePath(); ctx.fillStyle = cols[i]; ctx.fill(); }
    ctx.restore();
    circle(ctx, 0, 0, r, null, 8);
    ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.2, r * 0.12, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
  }
  const ARC = { cx: 960, cy: 900, R: 780 };
  function arcPos(j) { const a = (-90 + (j - 6) * 10.4) * PI / 180; return { x: ARC.cx + ARC.R * cos(a), y: ARC.cy + ARC.R * sin(a), rot: a + PI / 2 }; }
  function bar5(ctx, f, bt, st, P) {
    let k;
    const t = f.t, sx0 = 160, sw = 1600, cy = 770;
    // the waveform is cut by slashes into 13 slices
    const cuts = 12, slw = sw / 13;
    // slices before they fly
    for (let j = 0; j < 13; j++) {
      const launch = 1.2 + j * 0.045, lk = clamp((bt - launch) / 0.55);
      const a = arcPos(j), cutK = prog(bt, 0.6 + Math.max(0, j - 1) * 0.05, 0.6 + j * 0.05 + 0.2, E.out2);
      const bx = sx0 + j * slw + slw / 2 + (j - 6) * 5 * cutK;
      if (lk <= 0) {
        ctx.save(); ctx.translate(bx, cy); ctx.save(); ctx.beginPath(); ctx.rect(-slw / 2 + 3, -110, slw - 6, 220); ctx.clip(); ctx.translate(-bx, -cy);
        waveBars(ctx, sx0, sw, cy, 76, sx0 + j * slw, sx0 + (j + 1) * slw, "#27e1ff", "#ff3ea5"); ctx.restore(); ctx.restore();
      }
    }
    // analysis playhead sweeping over the waveform before the cuts
    if (bt < 0.62) { const px = sx0 + sw * E.inOut2(bt / 0.6); line(ctx, px, cy - 130, px, cy + 130, "#fff", 6); V.glow(ctx, px, cy, 180, V.C.cyan, 0.6); }
    // slash flashes
    for (let i = 0; i < cuts; i++) {
      const tc = 0.6 + i * 0.05, age = bt - tc; if (age < 0 || age > 0.3) continue;
      const x = sx0 + (i + 1) * slw, k = age / 0.3;
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.lineCap = "round";
      line(ctx, x + 90, cy - 150, x - 90, cy + 150, "#fff", 12 * (1 - k) + 3); V.glow(ctx, x, cy, 160, "#fff", 0.6 * (1 - k)); ctx.restore();
    }
    // spotlight on Pix + tightrope + circus ball
    const bx = 960 + 70 * sin(t * 2.6), by = 780;
    ctx.save(); ctx.globalAlpha *= 0.12 + 0.04 * f.pulse; ctx.fillStyle = "#fff4e0"; ctx.beginPath(); ctx.moveTo(900, -20); ctx.lineTo(1020, -20); ctx.lineTo(1250, 860); ctx.lineTo(670, 860); ctx.closePath(); ctx.fill(); ctx.restore();
    V.glow(ctx, 960, 780, 420, "#ff7ac8", 0.25);
    k = enter(ctx, 960, 858, bt, 0.0, 0.4, 0.2);
    line(ctx, 215, 858, 1705, 858, INK, 16); line(ctx, 215, 858, 1705, 858, "#ffd23f", 7);
    for (const px of [190, 1730]) { rrect(ctx, px - 20, 790, 40, 100, 12, "#d9965a", 6); circle(ctx, px, 790, 16, "#ffd23f", 5); }
    ctx.restore();
    k = enter(ctx, bx, by, bt, 0.0, 0.4, 0.2);
    ball(ctx, bx, by, 78, bx * 0.03 + t * 0);
    ctx.restore();
    // flying slices become clapperboards
    for (let j = 0; j < 13; j++) {
      const launch = 1.2 + j * 0.045, d = 0.55, lk = clamp((bt - launch) / d), a = arcPos(j);
      if (lk <= 0) continue;
      const e = E.inOut2(lk), sxj = sx0 + j * slw + slw / 2;
      const x = lerp(sxj, a.x, e), y = lerp(cy, a.y, e) - 120 * sin(PI * lk) * (j % 2 ? 1 : 0.6);
      const sc = lerp(0.9, 1, E.outBack(lk)), rot = lerp((j - 6) * 0.35, a.rot, e);
      const col = [V.C.magenta, V.C.cyan, V.C.yellow, V.C.lime, V.C.orange, V.C.pink][j % 6];
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
      // clap on landing, then clap on every beat as a travelling wave
      let ang;
      if (bt < launch + d + 0.1) ang = -0.7 * (1 - E.in2(clamp((bt - launch - d + 0.1) / 0.1)));
      else { const ph = ((f.beat - j * 0.05) % 1 + 1) % 1; ang = -0.55 * V.smooth(0.0, 0.8, ph) * (1 - V.smooth(0.8, 0.98, ph)); }
      if (lk < 1) { ctx.globalAlpha *= clamp(lk * 4); }
      clapper(ctx, 150, 112, String(j + 1).padStart(2, "0"), col, ang);
      ctx.restore();
      if (bt > launch + d && bt < launch + d + 0.4) { ring(ctx, a.x, a.y, bt - launch - d, 70, col, 6, 0.35); }
    }
    const o = P();
    // 13 scenes counter
    k = enter(ctx, 960, 230, bt, 1.8, 0.4, 0.3);
    if (k > 0) { rrect(ctx, 830, 200, 260, 64, 18, V.C.yellow, 6); txt(ctx, "13 scenes", 960, 247, 38, INK, { align: "center", weight: 900 }); }
    ctx.restore();
    for (let i = 0; i < 16; i++) { const tw = 0.5 + 0.5 * sin(t * 4 + i * 2.1); sparkle(ctx, 300 + rnd(i, 1) * 1320, 200 + rnd(i, 2) * 560, 6 + 10 * tw * prog(bt, 1.2, 1.8), i % 2 ? "#fff" : V.C.yellow, t + i, 0.8); }
    for (let i = 0; i < 13; i++) { const age = bt - (1.8 + i * 0.01); if (i % 4 === 0) burst(ctx, 960, 230, age - 0.0, [V.C.yellow, "#fff"], 8, 140, 8); }
  }
  function ps5(bt, f) {
    const t = f.t, w = sin(t * 2.6);
    return { x: 960 + 70 * w * 0.8, y: 560 + 6 * cos(t * 5.2), s: 0.8, rot: 0.14 * sin(t * 2.6 + 0.7), armL: 100 + 30 * sin(t * 5.2), armR: 100 - 30 * sin(t * 5.2), elbowL: 8, elbowR: 8, legs: "dance", eyes: "wide", look: [0, 0.3], smile: 0.3 };
  }

  /* ============================================================== BAR 6 */
  const FP = 300; // film frame pitch
  function bounceAt(u) { // u in 0..1 within a hop: x 0..1, height 0..1
    return { x: u, h: 4 * u * (1 - u) };
  }
  function filmStrip(ctx, f, bt) {
    const steps = bt / 0.15, stepI = Math.floor(steps), stepF = steps - stepI;
    const scroll = (stepI + E.out3(clamp(stepF * 2.2))) * FP;
    const base = 412 + 0;
    ctx.save(); ctx.translate(960, 232); ctx.rotate(-0.03);
    shadowRR(ctx, -1100, -112, 2200, 240, 10, 8, 14, 0.35);
    ctx.fillStyle = "#0b0f2e"; ctx.fillRect(-1100, -120, 2200, 240);
    line(ctx, -1100, -120, 1100, -120, INK, 8); line(ctx, -1100, 120, 1100, 120, INK, 8);
    // perforation
    const hp = 56, ho = scroll % hp;
    ctx.fillStyle = "#e8ecff";
    for (let x = -1100 - ho; x < 1100; x += hp) { V.rr(ctx, x, -108, 30, 22, 6); ctx.fill(); V.rr(ctx, x, 86, 30, 22, 6); ctx.fill(); }
    // frames
    for (let i = -4; i <= 4; i++) {
      const n = stepI + i + 0, fx = i * FP - (scroll - stepI * FP) , fr = base + n;
      const key = n % 4 === 0, u = (((n % 8) + 8) % 8) / 8;
      const gate = Math.abs(fx) < FP / 2;
      ctx.save(); ctx.translate(fx, 0);
      V.rr(ctx, -128, -78, 256, 156, 10); ctx.fillStyle = key ? "#16226e" : "#101a58"; ctx.fill();
      ctx.save(); V.rr(ctx, -128, -78, 256, 156, 10); ctx.clip();
      // ground line + ball at this phase
      line(ctx, -128, 50, 128, 50, "rgba(159,176,255,0.5)", 3);
      const b = bounceAt(u), bx = -90 + 180 * b.x, by = 50 - 16 - 92 * b.h;
      ctx.globalAlpha = key ? 1 : 0.55;
      circle(ctx, bx, by, 17, key ? V.C.orange : "#9fb0ff", 4, key ? INK : "rgba(255,255,255,0.4)");
      ctx.restore();
      V.rr(ctx, -128, -78, 256, 156, 10); ctx.lineWidth = key ? 6 : 3; ctx.strokeStyle = key ? V.C.cyan : "rgba(159,176,255,0.55)"; if (!key) ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
      mono(ctx, key ? "KEY" : "in-btw", -118, -56, 17, key ? V.C.cyan : "#9fb0ff", { weight: 800 });
      mono(ctx, String(fr).padStart(4, "0"), 118, 68, 17, "#9fb0ff", { weight: 700, align: "right" });
      ctx.restore();
    }
    // gate bracket (the current frame)
    ctx.strokeStyle = V.C.yellow; ctx.lineWidth = 7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-142, -60); ctx.lineTo(-142, -92); ctx.lineTo(-108, -92); ctx.moveTo(142, -60); ctx.lineTo(142, -92); ctx.lineTo(108, -92);
    ctx.moveTo(-142, 60); ctx.lineTo(-142, 92); ctx.lineTo(-108, 92); ctx.moveTo(142, 60); ctx.lineTo(142, 92); ctx.lineTo(108, 92); ctx.stroke();
    ctx.restore();
    return { frame: base + stepI, stepF };
  }
  function bounceBall(tau) { // ball centre for time tau (s into the bar) -> {x,y,sx,sy}
    const hop = 0.6, k = Math.floor(tau / hop), u = tau / hop - k, g = 800, r = 44, hgt = 230;
    const x = 790 + (tau / 2.4) * 960, y = g - r - hgt * 4 * u * (1 - u);
    const d = Math.min(u, 1 - u), sq = 0.4 * Math.exp(-Math.pow(d / 0.06, 2));
    return { x, y: y + r * sq, sx: 1 + sq * 0.7, sy: 1 - sq, k };
  }
  function bar6(ctx, f, bt, st, P) {
    const t = f.t;
    // film strip slides in from the top
    let k = slide(ctx, 0, -330, bt, 0.0, 0.5, E.out5);
    const info = filmStrip(ctx, f, bt);
    ctx.restore();
    // frame counter panel
    k = enter(ctx, 360, 455, bt, 0.15, 0.45, 0.4);
    if (k > 0) {
      const tick = clamp(1 - ((bt / 0.15) % 1) * 2.5), pops = 1 + 0.12 * tick;
      shadowRR(ctx, 100, 380, 520, 150, 26);
      rrect(ctx, 100, 380, 520, 150, 26, "#0b1033", 7, V.C.yellow);
      mono(ctx, "FRAME", 140, 428, 28, "#ffd23f", { weight: 800, spacing: 4 });
      mono(ctx, "24 fps", 580, 428, 26, "#9fb0ff", { weight: 700, align: "right" });
      ctx.save(); ctx.translate(360, 502); ctx.scale(pops, pops);
      mono(ctx, String(info.frame).padStart(4, "0"), 0, 0, 92, "#fff", { weight: 900, align: "center" });
      ctx.restore();
    }
    ctx.restore();
    // onion-skin bounce area
    k = slide(ctx, 300, 0, bt, 0.25, 0.55);
    const ax = 700, ay = 380, aw = 1160, ah = 500;
    rrect(ctx, ax, ay, aw, ah, 26, "rgba(10,14,50,0.72)", 7);
    mono(ctx, "onion skin", ax + 34, ay + 48, 26, "#9fb0ff", { weight: 700 });
    // legend
    circle(ctx, ax + aw - 330, ay + 38, 11, "rgba(255,92,120,0.8)", 0); mono(ctx, "before", ax + aw - 308, ay + 48, 22, "#ffb0c0", { weight: 700 });
    circle(ctx, ax + aw - 170, ay + 38, 11, "rgba(120,255,150,0.8)", 0); mono(ctx, "after", ax + aw - 148, ay + 48, 22, "#b6ffc8", { weight: 700 });
    ctx.save(); V.rr(ctx, ax, ay, aw, ah, 26); ctx.clip();
    // ground
    ctx.fillStyle = "rgba(159,176,255,0.14)"; ctx.fillRect(ax, 800, aw, 100);
    line(ctx, ax, 800, ax + aw, 800, "rgba(159,176,255,0.7)", 4);
    // path preview: dotted arcs and key circles
    ctx.setLineDash([6, 12]); ctx.strokeStyle = "rgba(159,176,255,0.55)"; ctx.lineWidth = 4; ctx.beginPath();
    for (let tau = 0; tau <= 2.4; tau += 0.02) { const b = bounceBall(tau); tau ? ctx.lineTo(b.x, b.y) : ctx.moveTo(b.x, b.y); }
    ctx.stroke(); ctx.setLineDash([]);
    for (let h = 0; h < 4; h++) for (const u of [0, 0.5]) {
      const tau = (h + u) * 0.6, b = bounceBall(tau); if (tau > 2.4) continue;
      ctx.setLineDash([7, 7]); circle(ctx, b.x, b.y, 44, null, 4, V.C.cyan); ctx.setLineDash([]);
      if (u === 0.5) mono(ctx, "KEY", b.x, b.y - 58, 20, V.C.cyan, { align: "center", weight: 800 });
    }
    // onion skin ghosts
    for (let j = 7; j >= 1; j--) {
      const b = bounceBall(bt - j * 0.06); if (bt - j * 0.06 < 0) continue;
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.sx, b.sy); ctx.globalAlpha = 0.42 * (1 - j / 8); circle(ctx, 0, 0, 44, "#ff5c78", 4, "#ff5c78"); ctx.restore();
    }
    for (let j = 1; j <= 4; j++) {
      const tt = bt + j * 0.06; if (tt > 2.4) break; const b = bounceBall(tt);
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.sx, b.sy); ctx.globalAlpha = 0.34 * (1 - j / 5); circle(ctx, 0, 0, 44, "#78ff96", 4, "#78ff96"); ctx.restore();
    }
    const b = bounceBall(bt);
    ctx.fillStyle = "rgba(2,4,22,0.4)"; ctx.beginPath(); ctx.ellipse(b.x, 802, 46 - (800 - b.y) * 0.06, 9, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.sx, b.sy); circle(ctx, 0, 0, 44, V.C.orange, 8); ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.beginPath(); ctx.arc(-14, -16, 9, 0, TAU); ctx.fill(); ctx.restore();
    // timeline ruler
    for (let i = 0; i <= 58; i++) { const x = ax + 40 + (i / 58) * (aw - 80), big = i % 6 === 0; line(ctx, x, 838, x, 838 + (big ? 24 : 12), big ? "#fff" : "rgba(159,176,255,0.6)", big ? 4 : 2.5); }
    const mx = ax + 40 + (bt / 2.4) * (aw - 80);
    ctx.fillStyle = V.C.yellow; ctx.beginPath(); ctx.moveTo(mx, 832); ctx.lineTo(mx - 12, 814); ctx.lineTo(mx + 12, 814); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    const o = P();
  }
  function ps6(bt, f) {
    const tick = (bt / 0.15) % 1;
    return { x: 360, y: 772, s: 0.68, look: [0.5, -0.8], eyes: "focus", armL: 18, armR: 135 + 18 * sin(PI * Math.floor(bt / 0.15)) + 10 * (1 - tick), elbowR: 25 };
  }

  /* ============================================================== BAR 7 */
  const CHECKS = ["audio", "lyrics", "scenes", "frames", "sync", "colours", "pixels", "render"];
  function bar7(ctx, f, bt, st, P) {
    const t = f.t, W = 1920;
    const p = prog(bt, 0.12, 1.45, E.inOut2), done = bt >= 1.5;
    // heading
    mono(ctx, V.typed("sonnet-5.5 > build --effort extra-high", 0.1, 38, bt), 300, 150, 34, V.C.cyan, { weight: 700 });
    // progress bar
    let k = enter(ctx, 960, 235, bt, 0.0, 0.4, 0.6);
    const bx = 300, by = 190, bw = 1320, bh = 90;
    shadowRR(ctx, bx, by, bw, bh, 45);
    rrect(ctx, bx, by, bw, bh, 45, "#0b1033", 8);
    if (p > 0.01) {
      ctx.save(); V.rr(ctx, bx + 8, by + 8, bw - 16, bh - 16, 37); ctx.clip();
      const fw = (bw - 16) * p, g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, V.C.cyan); g.addColorStop(0.6, V.C.mint); g.addColorStop(1, V.C.lime);
      ctx.fillStyle = g; ctx.fillRect(bx + 8, by + 8, fw, bh - 16);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      for (let i = -2; i < 40; i++) { const x = bx + 8 + i * 60 + (t * 120) % 60; ctx.beginPath(); ctx.moveTo(x, by + bh); ctx.lineTo(x + 30, by + bh); ctx.lineTo(x + 60, by); ctx.lineTo(x + 30, by); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = "rgba(255,255,255,0.3)"; ctx.fillRect(bx + 8, by + 12, fw, 16);
      ctx.restore();
      V.glow(ctx, bx + 8 + (bw - 16) * p, by + bh / 2, 120, V.C.lime, 0.7);
    }
    const label = done ? "RUNNING CLEAN" : "rendering " + Math.round(p * 100) + "%";
    const pk = done ? 1 + 0.12 * Math.max(0, 1 - (bt - 1.5) / 0.25) : 1;
    ctx.save(); ctx.translate(960, by + 62); ctx.scale(pk, pk);
    txt(ctx, label, 0, 0, done ? 54 : 40, done ? "#0b1033" : "#fff", { align: "center", weight: 900, stroke: done ? null : INK, strokeW: 8, spacing: done ? 4 : 1 });
    ctx.restore();
    ctx.restore();
    // checklist items: two columns left/right of Pix
    CHECKS.forEach((name, i) => {
      const col = i < 4 ? 0 : 1, row = i % 4, x = col ? 1290 : 120, y = 340 + row * 112, tin = 0.12 + i * 0.07;
      const tc = 0.3 + i * 0.16;
      k = slide(ctx, col ? 500 : -500, 0, bt, tin, 0.5);
      shadowRR(ctx, x, y, 510, 90, 24, 8, 10, 0.3);
      rrect(ctx, x, y, 510, 90, 24, "#161d57", 6);
      const ck = bt >= tc, pk2 = ck ? 1 + 0.35 * Math.max(0, 1 - (bt - tc) / 0.2) : 1;
      ctx.save(); ctx.translate(x + 55, y + 45); ctx.scale(pk2, pk2);
      rrect(ctx, -30, -30, 60, 60, 16, ck ? V.C.mint : "#0b1033", 5);
      check(ctx, 0, 0, 1.25, prog(bt, tc, tc + 0.2, E.out2), INK, 9);
      ctx.restore();
      mono(ctx, name, x + 110, y + 58, 38, ck ? "#fff" : "#7f8bd0", { weight: 800 });
      mono(ctx, ck ? "ok" : "...", x + 480, y + 56, 28, ck ? V.C.mint : "#6b77c4", { weight: 800, align: "right" });
      ctx.restore();
      if (ck) { burst(ctx, x + 55, y + 45, bt - tc, [V.C.mint, V.C.yellow, "#fff"], 8, 70, 7); }
    });
    ctx.globalAlpha = 1;
    const o = P();
    // finger-gun at the camera: index finger + thumb on Pix's hand, muzzle star, pings expanding towards the viewer
    const kk = prog(bt, 1.5, 1.75, E.outBack);
    if (kk > 0) {
      const h = toCanvas(st, f, o.handR), s = st.s;
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(-0.1); ctx.scale(kk, kk);
      rrect(ctx, 6 * s, -11 * s, 62 * s, 22 * s, 11 * s, "#f6f4ff", 5);            // index finger
      circle(ctx, -2 * s, -22 * s, 12 * s, "#f6f4ff", 5);                        // thumb
      circle(ctx, 0, 0, 24 * s, "#f6f4ff", 6);                                   // fist
      ctx.restore();
      const tip = { x: h.x + 74 * s, y: h.y - 6 * s };
      sparkle(ctx, tip.x + 18, tip.y - 6, (34 + 10 * sin(bt * 30)) * kk, V.C.yellow, 0, 1);
      ring(ctx, tip.x, tip.y, bt - 1.62, 260, V.C.yellow, 12, 0.5); ring(ctx, tip.x, tip.y, bt - 1.74, 380, "#fff", 8, 0.5); ring(ctx, tip.x, tip.y, bt - 1.9, 300, V.C.mint, 8, 0.45);
    }
    // sparkles when done
    if (done) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, rr = 330 + 70 * sin(t * 3 + i), age = bt - 1.5; sparkle(ctx, 960 + cos(a + age) * rr * 1.5, 560 + sin(a + age) * rr * 0.6, (8 + 8 * rnd(i, 1)) * clamp(age * 5), i % 2 ? V.C.yellow : "#fff", t * 2 + i, 0.9); }
    // build into the pre-chorus: speed lines, white edge glow, push-in
    const bu = prog(bt, 1.7, 2.4, E.in2);
    if (bu > 0) {
      ctx.save(); ctx.translate(960, 540);
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * bu})`; ctx.lineWidth = 6; ctx.lineCap = "round";
      for (let i = 0; i < 44; i++) { const a = rnd(i, 1) * TAU, r1 = 420 + 160 * rnd(i, 2) + (1 - bu) * 300, r2 = r1 + 120 + 380 * bu * rnd(i, 3); ctx.beginPath(); ctx.moveTo(cos(a) * r1, sin(a) * r1 * 0.62); ctx.lineTo(cos(a) * r2, sin(a) * r2 * 0.62); ctx.stroke(); }
      ctx.restore();
      const wv = V.cache("p_v1_whitevig", 1920, 1080, (g) => { const gr = g.createRadialGradient(960, 540, 500, 960, 540, 1150); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(255,255,255,1)"); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080); });
      ctx.globalAlpha = 0.55 * bu; ctx.drawImage(wv, 0, 0, 1920, 1080); ctx.globalAlpha = 1;
    }
  }
  function ps7(bt, f) {
    const done = bt >= 1.5, w = prog(bt, 1.5, 1.75, E.outBack);
    return { x: 960, y: 655, s: 0.95, armL: done ? 30 : 40 + 6 * sin(bt * 6), armR: done ? lerp(30, 105, w) : 40 - 6 * sin(bt * 6), elbowL: 120, elbowR: done ? lerp(120, 10, w) : 120, eyes: done ? "wink" : "happy", look: [0, 0], smile: 1 };
  }

  /*__NEXT__*/

  /* ============================================================ dispatcher */
  const BARS = [
    { draw: bar0, ps: ps0 }, { draw: bar1, ps: ps1 }, { draw: bar2, ps: ps2 }, { draw: bar3, ps: ps3 },
    { draw: bar4, ps: ps4 }, { draw: bar5, ps: ps5 }, { draw: bar6, ps: ps6 }, { draw: bar7, ps: ps7 },
  ];

  function draw(ctx, f) {
    const st = Math.max(0, f.sec.t), k = clamp(Math.floor(st / BAR), 0, 7), bt = st - k * BAR;
    // slow camera push (alternating drift direction per bar) with a small punch on the bar line
    const push = 1 + 0.025 * (bt / BAR) + 0.05 * (1 - E.out5(clamp(bt / 0.35))) * (k > 0 ? 1 : 0.3) + 0.01 * f.pulse + 0.01 * f.kick;
    ctx.save(); ctx.translate(960 + (k % 2 ? 1 : -1) * 14 * (bt / BAR - 0.5), 540); ctx.scale(push, push); ctx.translate(-960, -540);
    drawBG(ctx, f, k, bt);
    const B = BARS[k] || BARS[BARS.length - 1];
    ctx.save();
    // Pix state, blended from the previous bar's end pose
    const cur = Object.assign({}, PDEF, B.ps ? B.ps(bt, f) : {});
    let state = cur;
    if (k > 0 && BARS[k - 1] && BARS[k - 1].ps) {
      const prev = Object.assign({}, PDEF, BARS[k - 1].ps(BAR, f));
      state = blendState(Object.assign({}, prev, { eyes: undefined }), cur, E.out3(clamp(bt / 0.5)));
      if (cur.eyes) state.eyes = cur.eyes;
    }
    const bh = k === 0 ? bt - 0.12 : bt, hopT = clamp(bh / 0.5);
    state.y -= 58 * sin(PI * hopT) * state.s * 1.2;
    state.squash += hopT < 1 ? -0.12 * sin(PI * hopT) : 0.1 * Math.exp(-(bh - 0.5) * 9) * cos((bh - 0.5) * 18);
    if (k === 0) { state.s *= 0.5 + 0.5 * E.outBack(clamp(bh / 0.5)); }
    B.draw(ctx, f, bt, state, () => pixDraw(ctx, f, state));
    ctx.restore();
    ctx.restore();
    barWipe(ctx, f);
  }

  V.register("verse1", { draw });
})();
