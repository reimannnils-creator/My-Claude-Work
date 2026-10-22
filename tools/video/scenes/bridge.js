/* bridge (134.4 - 153.6 s, sung, calm then build): "And I never touched a thing ... Now the pixels start to move".  DESIGN V2: dark, spacious, monochrome + one accent.
 *   0 a hairline hand hovers over a keyboard that types itself      4 stopwatch and coin as line drawings, light question marks
 *   1 one enter key pressed once, "keep going" types in             5 sleep timer, dimming display, progress fills, the presence breathes
 *   2 tokens rise and fall as points in a wave, a hairline eye      6 the pixel grid wakes up and resolves into the presence, finer and finer
 *   3 "Sonnet 5.5" in large light type, hairline halo               7 frames fall into a spinning groove, speed-up, white-out
 * Every frame is a pure function of time.
 */
(function () {
  "use strict";
  const V = window.V;
  const { clamp, lerp, ease: E, TAU } = V;
  const W = 1920, H = 1080;
  const S0 = 134.4, BAR = 2.4, BEAT = 0.6;
  const C = V.C, PAPER = C.paper, DIM = C.dim, MUTE = C.mute, LN = C.line, ST = C.steel, GR = C.graphite, INK = C.ink, ACC = C.accent, WHITE = C.white, MONO = V.MONO;
  const SANS = "Inter, 'Liberation Sans', sans-serif";
  const sin = Math.sin, cos = Math.cos, PI = Math.PI, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor;
  const rgba = V.rgba, rnd = (a, b = 0) => V.rand(a, b);
  const snap = (bt, t0, d = 0.4) => E.out3(clamp((bt - t0) / d));

  /* ------------------------------------------------------------------ helpers */
  function hair(ctx, x1, y1, x2, y2, col, w) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = col || LN; ctx.lineWidth = w || 1.5; ctx.stroke(); }
  function box(ctx, x, y, w, h, fill, stroke, lw, r) { V.rr(ctx, x, y, w, h, r == null ? 3 : r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.5; ctx.stroke(); } }
  function circ(ctx, x, y, r, fill, stroke, lw) { ctx.beginPath(); ctx.arc(x, y, max(0.01, r), 0, TAU); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.5; ctx.stroke(); } }
  function cap(ctx, s, x, y, col, size, align, sp) { V.text(ctx, s.toUpperCase(), x, y, { size: size || 14, font: MONO, weight: 600, color: col || DIM, align: align || "left", spacing: sp == null ? 3 : sp }); }
  function mono(ctx, s, x, y, size, col, align, w) { V.text(ctx, s, x, y, { size, font: MONO, weight: w || 500, color: col || PAPER, align: align || "left" }); }
  function disp(ctx, s, x, y, size, col, align, weight, sp) { V.text(ctx, s, x, y, { size, weight: weight || 700, color: col || PAPER, align: align || "left", spacing: sp }); }
  function ring(ctx, x, y, age, R, dur, col, lw) {
    if (age < 0 || age > dur) return;
    const u = age / dur; ctx.save(); ctx.globalAlpha *= 1 - u; circ(ctx, x, y, R * E.out3(u), null, col || PAPER, lw || 1.5); ctx.restore();
  }
  function points(ctx, x, y, age, n, R, seed) {
    if (age < 0 || age > 0.7) return; const u = age / 0.7, e = E.out3(u);
    ctx.save(); ctx.globalAlpha *= 1 - u * u;
    for (let i = 0; i < n; i++) { const an = rnd(i, seed) * TAU, d = R * (0.35 + 0.65 * rnd(i, seed + 5)) * e, s = (i % 7 === 0 ? 5 : 3) * (1 - u * 0.5); ctx.fillStyle = i % 7 === 0 ? ACC : PAPER; ctx.fillRect(x + cos(an) * d - s / 2, y + sin(an) * d - s / 2, s, s); }
    ctx.restore();
  }
  /** the model's presence */
  function presence(ctx, f, x, y, r, o = {}) {
    V.Presence.draw(ctx, Object.assign({ x, y, r, t: f.t, shape: "sphere", energy: 0.18, speak: f.a.vox, kick: f.kick * 0.5, spec: f.spec, halo: 0.6, glow: 0.35, accentFrac: 0.04 }, o));
  }

  /* ------------------------------------------------------------------ night background */
  const DUST = []; for (let i = 0; i < 90; i++) DUST.push({ x: rnd(i, 1) * W, y: rnd(i, 2) * H, s: 1 + 1.5 * rnd(i, 3), a: 0.1 + 0.3 * rnd(i, 4), ph: rnd(i, 5) * TAU, sp: 0.3 + rnd(i, 6), z: 0.3 + 0.7 * rnd(i, 7) });
  function night(ctx, f, T, amt) {
    const bg = V.cache("br_bg2", W, H, (g, w, h) => { g.fillStyle = V.vgrad(g, 0, h, f.pal.bg0, f.pal.bg1); g.fillRect(0, 0, w, h); });
    ctx.drawImage(bg, 0, 0);
    ctx.fillStyle = PAPER;
    for (const d of DUST) { const x = ((d.x - T * 5 * d.z) % W + W) % W; ctx.globalAlpha = d.a * amt * (0.55 + 0.45 * sin(T * d.sp + d.ph)); ctx.fillRect(x, d.y, d.s, d.s); }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ hand outline (hairline, no face) */
  function handArt() {
    return V.cache("br_hand2", 440, 720, (g, w, h) => {
      g.translate(220, 330);
      const P = new Path2D();
      const cap2 = (x0, y0, x1, y1, wd) => { const a = Math.atan2(y1 - y0, x1 - x0); P.moveTo(x0 + cos(a + PI / 2) * wd / 2, y0 + sin(a + PI / 2) * wd / 2); P.arc(x0, y0, wd / 2, a + PI / 2, a + PI * 1.5); P.lineTo(x1 + cos(a - PI / 2) * wd / 2, y1 + sin(a - PI / 2) * wd / 2); P.arc(x1, y1, wd / 2, a - PI / 2, a + PI / 2); P.closePath(); };
      P.roundRect(-92, -6, 184, 214, 62);
      const kn = [-66, -22, 22, 66], sp = [-0.2, -0.06, 0.07, 0.2], ln = [112, 134, 124, 98];
      for (let i = 0; i < 4; i++) { const x0 = kn[i], y0 = 188; cap2(x0, y0, x0 + sin(sp[i]) * ln[i], y0 + cos(sp[i]) * ln[i], 42); }
      cap2(-84, 100, -84 - sin(1.05) * 112, 100 + cos(1.05) * 112, 46);
      P.moveTo(-80, -330); P.lineTo(80, -330); P.lineTo(64, 4); P.lineTo(-64, 4); P.closePath();
      g.lineJoin = "round"; g.strokeStyle = "rgba(236,235,230,0.9)"; g.lineWidth = 6; g.stroke(P);
      g.globalCompositeOperation = "destination-out"; g.fill(P);
      g.globalCompositeOperation = "source-over"; g.fillStyle = "rgba(236,235,230,0.035)"; g.fill(P);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "destination-in";
      const m = g.createLinearGradient(0, 0, 0, 330); m.addColorStop(0, "rgba(0,0,0,0)"); m.addColorStop(1, "rgba(0,0,0,1)"); g.fillStyle = m; g.fillRect(0, 0, w, h);
    });
  }

  /* ------------------------------------------------------------------ BAR 0: the hand that touches nothing */
  const KB = { x: 470, y: 640, pitch: 70, key: 60 };
  const KEYS = (() => {
    const ks = [], L = "QWERTYUIOPASDFGHJKLZXCVBNM,.;/=-1234567890";
    for (let r = 0; r < 4; r++) {
      if (r < 3) for (let c = 0; c < 14; c++) ks.push({ x: c * KB.pitch, y: r * KB.pitch, w: KB.key, ch: L[floor(rnd(r * 20 + c, 31) * L.length)] });
      else ks.push({ x: 0, y: 3 * KB.pitch, w: KB.key * 2 + 10, ch: "esc" }, { x: 2 * KB.pitch + 10, y: 3 * KB.pitch, w: KB.pitch * 8 - 10, ch: "" }, { x: 10 * KB.pitch, y: 3 * KB.pitch, w: KB.key, ch: "" }, { x: 11 * KB.pitch, y: 3 * KB.pitch, w: KB.pitch * 3 - 10, ch: "↵" });
    }
    return ks;
  })();
  function keyboardArt() {
    return V.cache("br_kb2", 1000, 290, (g, w, h) => {
      g.translate(10, 10);
      for (const k of KEYS) { V.rr(g, k.x, k.y, k.w, KB.key, 4); g.fillStyle = GR; g.fill(); g.strokeStyle = LN; g.lineWidth = 1.5; g.stroke(); if (k.ch) { g.fillStyle = DIM; g.font = `500 ${k.ch.length > 1 ? 15 : 22}px ${MONO}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(k.ch, k.x + k.w / 2, k.y + KB.key / 2 + 1); } }
    });
  }
  function bar0(ctx, f, bt, T) {
    const ft = f.t, pk = snap(bt, 0, 0.6);
    cap(ctx, "input device  /  keyboard", KB.x, KB.y - 34, DIM, 13, "left", 4); cap(ctx, "operator  /  none", KB.x + 1000, KB.y - 34, DIM, 13, "right", 4);
    presence(ctx, f, 760, 360, 125, { alpha: pk, halo: 0.8 });
    // keyboard
    ctx.save(); ctx.globalAlpha *= 0.4 + 0.6 * pk; ctx.translate(KB.x - 10, KB.y - 10); ctx.drawImage(keyboardArt(), 0, 0); ctx.translate(10, 10);
    const stp = 0.15, n = floor(ft / stp);
    for (let m = n - 3; m <= n; m++) {
      const age = ft - m * stp; if (age < 0) continue;
      const ki = floor(rnd(m, 9) * (KEYS.length - 5)), k = KEYS[ki], pr = Math.exp(-age / 0.1), cx = k.x + k.w / 2, cy = k.y + KB.key / 2;
      ctx.save(); ctx.translate(0, 3 * pr); box(ctx, k.x, k.y, k.w, KB.key, rgba(PAPER, 0.85 * pr + 0.08), m === n ? ACC : PAPER, 1.5, 4); if (k.ch) mono(ctx, k.ch, cx, cy + 7, 22, pr > 0.5 ? INK : DIM, "center"); ctx.restore();
      ctx.save(); ctx.globalAlpha *= pr * 0.6; ctx.setLineDash([3, 5]); hair(ctx, 760 - (KB.x - 10) - 10, 360 + 130 - (KB.y - 10) - 10, cx, cy, MUTE, 1); ctx.restore();
      ctx.save(); ctx.globalAlpha *= (1 - age / 0.6) * 0.8; mono(ctx, k.ch || "·", cx, k.y - 8 - 70 * E.out2(age / 0.6), 22, PAPER, "center"); ctx.restore();
    }
    ctx.restore();
    // the human hand: floats, touches nothing
    const hx = 1300 + 10 * sin(T * 0.7), hy = 160 + 12 * sin(T * 1.2);
    ctx.save(); ctx.globalAlpha *= clamp(bt / 0.7); ctx.translate(hx, hy); ctx.rotate(0.12 + 0.03 * sin(T * 0.9)); ctx.drawImage(handArt(), -220, -330); ctx.restore();
    const tipX = hx + 76, tipY = hy + 318, gapTop = tipY + 20, gapBot = KB.y - 14;
    ctx.save(); ctx.globalAlpha *= clamp((bt - 0.5) / 0.5);
    ctx.setLineDash([6, 6]); ctx.lineDashOffset = -T * 20; hair(ctx, tipX, gapTop, tipX, gapBot, MUTE, 1.5); ctx.setLineDash([]);
    hair(ctx, tipX - 14, gapTop, tipX + 14, gapTop, PAPER, 1.5); hair(ctx, tipX - 14, gapBot, tipX + 14, gapBot, PAPER, 1.5);
    mono(ctx, "touches: 0", tipX + 28, (gapTop + gapBot) / 2 + 7, 22, PAPER); ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 1: one key, pressed once; "keep going" */
  function bar1(ctx, f, bt, T) {
    const cx = 960, cy = 400, kw = 340, kh = 280, pressT = 0.6, pr = bt < pressT ? 0 : snap(bt, pressT, 0.09), enter = snap(bt, 0, 0.5);
    ctx.save(); ctx.globalAlpha *= enter;
    box(ctx, cx - kw / 2 - 26, cy - kh / 2 - 10, kw + 52, kh + 52, GR, LN, 1.5, 6);
    const dy = 22 * pr, flash = bt >= pressT && bt < pressT + 0.14;
    box(ctx, cx - kw / 2, cy - kh / 2 + dy, kw, kh, flash ? ACC : ST, flash ? ACC : PAPER, 1.5, 6);
    box(ctx, cx - kw / 2 + 14, cy - kh / 2 + 14 + dy, kw - 28, kh - 40, null, rgba(PAPER, 0.18), 1.2, 4);
    disp(ctx, "↵", cx, cy + 52 + dy, 190, flash ? INK : PAPER, "center", 300); cap(ctx, "enter", cx + kw / 2 - 24, cy + kh / 2 - 14 + dy, DIM, 13, "right", 4);
    ctx.restore();
    ring(ctx, cx, cy + 20, bt - pressT, 320, 0.7, PAPER, 1.5); ring(ctx, cx, cy + 20, bt - pressT - 0.1, 250, 0.7, ACC, 1.5);
    points(ctx, cx, cy + 20, bt - pressT, 34, 300, 5);
    mono(ctx, "keystrokes: " + (bt >= pressT ? 1 : 0), cx, 640, 24, PAPER, "center");
    const pk = snap(bt, 0.9, 0.4), pw = 1020, ph = 96, px = cx - pw / 2, py = 706;
    if (pk > 0) {
      ctx.save(); ctx.globalAlpha *= pk; box(ctx, px, py, pw, ph, GR, LN, 1.5, 4);
      const typed = V.typed("keep going", 1.5, 8, bt); mono(ctx, ">", px + 36, py + 62, 40, ACC); mono(ctx, typed, px + 90, py + 62, 40, PAPER);
      ctx.font = `500 40px ${MONO}`; const tw = ctx.measureText(typed).width;
      if (V.blink(f.t, 1.4) || typed.length < 10) { ctx.fillStyle = ACC; ctx.fillRect(px + 92 + tw, py + 22, 22, 52); }
      ctx.restore();
    }
    // the cursor block becomes the presence when the key is pressed
    presence(ctx, f, 330, 520, 110, { shape: "block", to: "sphere", k: E.inOut3(clamp((bt - 0.7) / 0.8)), halo: 0.5, glow: 0.3, alpha: enter });
    ctx.save(); ctx.globalAlpha *= 0.28 * (1 - clamp((bt - 1.0) / 1.2)); ctx.translate(1600 + 40 * bt, 420 - 70 * bt); ctx.rotate(0.3); ctx.drawImage(handArt(), -220, -330); ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 2: tokens rise and fall, an eye watches */
  const CHIPS = ["the", "ing", "un", "Pix", "5.5", "a", "to", "it", "and", "'s", "tok", "en", "of", "in", "█"];
  function eyeShape(ctx, cx, cy, w, open) { const hh = w * 0.36 * open; ctx.beginPath(); ctx.moveTo(cx - w / 2, cy); ctx.quadraticCurveTo(cx, cy - hh * 2, cx + w / 2, cy); ctx.quadraticCurveTo(cx, cy + hh * 2, cx - w / 2, cy); ctx.closePath(); }
  function bar2(ctx, f, bt, T) {
    const NC = 44, X0 = 150, PX = 36, k0 = snap(bt, 0, 0.8);
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      for (let c = 0; c < NC; c++) { const ph = c * 0.28 - T * 1.35 + r * 0.3, x = X0 + c * PX, y = 640 + (r - 1) * 74 - 130 * sin(ph); if (c) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = rgba(PAPER, 0.16 * k0); ctx.lineWidth = 1; ctx.stroke();
    }
    for (let c = 0; c < NC; c++) for (let r = 0; r < 3; r++) {
      const ph = c * 0.28 - T * 1.35 + r * 0.3, s = sin(ph), x = X0 + c * PX, y = 640 + (r - 1) * 74 - 130 * s, a = (0.3 + 0.7 * (0.5 + 0.5 * s)) * snap(bt, 0.012 * c, 0.4), sz = 4 + 3 * (0.5 + 0.5 * s);
      ctx.globalAlpha = a; ctx.fillStyle = (c * 3 + r) % 29 === 0 ? ACC : PAPER; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      if (c % 6 === 3 && r === 1) { ctx.globalAlpha = a * 0.9; hair(ctx, x + 10, y, x + 26, y, MUTE, 1); mono(ctx, CHIPS[(c * 7 + r) % CHIPS.length], x + 32, y + 6, 17, MUTE); ctx.fillStyle = PAPER; const dir = -cos(ph); ctx.beginPath(); ctx.moveTo(x - 4, y + (dir > 0 ? 18 : -18)); ctx.lineTo(x + 4, y + (dir > 0 ? 18 : -18)); ctx.lineTo(x, y + (dir > 0 ? 24 : -24)); ctx.closePath(); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    cap(ctx, "token stream  /  rising and falling", 150, 400, DIM, 13, "left", 4); mono(ctx, "dt/dx " + (sin(T * 1.35) * 4.2).toFixed(2), 1770, 400, 15, DIM, "right");
    // the observer's eye (hairline)
    const ex = 960, ey = 235, ew = 440, ek = snap(bt, 0, 0.8), bph = (T + 0.9) % 3.6, blink = bph < 0.22 ? abs(bph / 0.11 - 1) * 0.92 + 0.08 : 1;
    ctx.save(); ctx.translate(ex, ey); ctx.scale(ek, ek); ctx.translate(-ex, -ey);
    eyeShape(ctx, ex, ey, ew, blink); ctx.fillStyle = rgba(PAPER, 0.03); ctx.fill();
    ctx.save(); eyeShape(ctx, ex, ey, ew, blink); ctx.clip();
    const lx = sin(T * 1.35 + 1.3) * 120, ly = 16 + 8 * sin(T * 2.7), pxx = ex + lx * 0.5, pyy = ey + ly * 0.5;
    circ(ctx, pxx, pyy, 74, null, PAPER, 1.5); circ(ctx, pxx, pyy, 58, null, rgba(PAPER, 0.3), 1); circ(ctx, pxx, pyy, 30, PAPER); circ(ctx, pxx, pyy, 12, INK);
    ctx.restore(); eyeShape(ctx, ex, ey, ew, blink); ctx.strokeStyle = PAPER; ctx.lineWidth = 1.8; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
    cap(ctx, "observer", ex, ey + 150, DIM, 12, "center", 4);
    presence(ctx, f, 1700, 760, 70, { alpha: 0.7, halo: 0.3, glow: 0.2 });
  }

  /* ------------------------------------------------------------------ BAR 3: the model name in large light type */
  const NAME = "Sonnet 5.5", NAMES = 270;
  function nameMetrics() { const c = V.cache("br_meas2", 16, 16, () => {}).getContext("2d"); c.font = `300 ${NAMES}px ${SANS}`; const ws = [...NAME].map((ch) => c.measureText(ch).width), tot = ws.reduce((a, b) => a + b, 0); let x = 0; const xs = ws.map((w) => { const r = x; x += w; return r; }); return { ws, xs, tot }; }
  function letterSprite(i) {
    const m = nameMetrics(), w = Math.ceil(m.ws[i] + 120), h = NAMES + 150;
    return V.cache("br_nm2_" + i, w, h, (g) => {
      g.font = `300 ${NAMES}px ${SANS}`; g.textBaseline = "alphabetic"; g.textAlign = "center"; const x = w / 2, y = h - 60;
      g.shadowColor = "rgba(255,255,255,0.7)"; g.shadowBlur = 36; g.fillStyle = "rgba(236,235,230,0.8)"; g.fillText(NAME[i], x, y);
      g.shadowBlur = 0; g.fillStyle = PAPER; g.fillText(NAME[i], x, y);
    });
  }
  function bar3(ctx, f, bt, T) {
    const cx = 960, base = 500, m = nameMetrics(), x0 = cx - m.tot / 2, hk = snap(bt, 0, 0.9);
    V.glow(ctx, cx, 380, 760, WHITE, 0.07 * hk);
    for (let j = 0; j < 4; j++) { ctx.save(); ctx.translate(cx, 380); const s = 1 + 0.02 * sin(T * 0.9 + j) + 0.05 * (1 - E.out3(clamp(bt / 1.4))); ctx.scale(s, s); ctx.globalAlpha *= hk * (0.2 - j * 0.04); ctx.beginPath(); ctx.ellipse(0, 0, 760 + j * 90, 200 + j * 46, 0, 0, TAU); ctx.strokeStyle = PAPER; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore(); }
    for (let i = 0; i < NAME.length; i++) {
      if (NAME[i] === " ") continue;
      const t0 = i < 6 ? 0.05 + 0.075 * i : 0.7 + 0.1 * (i - 7), k = snap(bt, t0, 0.5); if (k <= 0) continue;
      const spr = letterSprite(i), lx = x0 + m.xs[i] + m.ws[i] / 2, ly = base + 5 * sin(T * 1.3 + i * 0.6) + 24 * (1 - k);
      ctx.save(); ctx.translate(lx, ly); ctx.globalAlpha *= k; ctx.drawImage(spr, -spr.width / 2, -(spr.height - 60)); ctx.restore();
    }
    // the one hot line, drawn under the name
    const lk = E.inOut3(clamp((bt - 0.9) / 0.9)); ctx.fillStyle = ACC; ctx.fillRect(x0, base + 46, m.tot * lk, 4);
    cap(ctx, "effort: extra high", cx, base + 98, MUTE, 16, "center", 6); cap(ctx, "model", x0, base - NAMES * 0.8, DIM, 13, "left", 6);
    presence(ctx, f, cx, 790, 100, { alpha: snap(bt, 0.3, 0.6), halo: 1, glow: 0.5 });
  }

  /* ------------------------------------------------------------------ BAR 4: stopwatch and coin, line drawings */
  function stopwatch(ctx, f, x, y, s, T) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    box(ctx, -22, -262, 44, 40, null, PAPER, 1.5, 3); box(ctx, -38, -280, 76, 22, null, PAPER, 1.5, 3);
    ctx.save(); ctx.rotate(0.78); box(ctx, -14, -252 - 20, 28, 30, null, MUTE, 1.5, 3); ctx.restore();
    circ(ctx, 0, 0, 214, GR, PAPER, 1.8); circ(ctx, 0, 0, 200, null, rgba(PAPER, 0.25), 1);
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, big = i % 5 === 0, r0 = big ? 150 : 166; hair(ctx, sin(a) * r0, -cos(a) * r0, sin(a) * 186, -cos(a) * 186, big ? PAPER : MUTE, big ? 2 : 1); }
    const fr = (T % BAR) / BAR; ctx.beginPath(); ctx.arc(0, 0, 134, -PI / 2, -PI / 2 + TAU * fr); ctx.strokeStyle = rgba(PAPER, 0.5); ctx.lineWidth = 3; ctx.stroke();
    mono(ctx, (T % BAR).toFixed(2) + " s", 0, 82, 34, PAPER, "center");
    const st = f.t / 0.15, n = floor(st), a = (TAU * (n + E.out3(min(1, (st - n) * 3.2)))) / 16;
    ctx.save(); ctx.rotate(a); hair(ctx, 0, 26, 0, -176, ACC, 3); ctx.restore(); circ(ctx, 0, 0, 10, ACC);
    ctx.restore();
  }
  function coin(ctx, f, x, y, s, T) {
    const th = T * 2.7, c = cos(th), sn = sin(th), r = 190, thick = 40, ac = abs(c);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    for (let i = 0; i <= 8; i++) { const off = (i / 8 - 0.5) * thick * sn; ctx.beginPath(); ctx.ellipse(off, 0, max(1.5, r * ac), r, 0, 0, TAU); if (i === 0 || i === 8) { ctx.fillStyle = GR; ctx.fill(); ctx.strokeStyle = PAPER; ctx.lineWidth = 1.8; ctx.stroke(); } else { ctx.strokeStyle = rgba(PAPER, 0.28); ctx.lineWidth = 1; ctx.stroke(); } }
    ctx.save(); ctx.translate((sn >= 0 ? 0.5 : -0.5) * thick * sn, 0); ctx.scale(ac, 1);
    circ(ctx, 0, 0, r, GR, PAPER, 1.8); circ(ctx, 0, 0, r * 0.82, null, rgba(PAPER, 0.4), 1.2);
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; hair(ctx, cos(a) * r * 0.9, sin(a) * r * 0.9, cos(a) * r * 0.96, sin(a) * r * 0.96, MUTE, 1.2); }
    if (c >= 0) disp(ctx, "$", 0, 62, 200, PAPER, "center", 300); else { hair(ctx, -70, 0, 70, 0, PAPER, 2); hair(ctx, 0, -70, 0, 70, PAPER, 2); circ(ctx, 0, 0, 40, null, PAPER, 1.5); }
    ctx.restore(); ctx.restore();
  }
  function bar4(ctx, f, bt, T) {
    const fa = E.inOut3(clamp((bt - 0.85) / 0.55)), sS = lerp(1.1, 0.86, fa), cS = lerp(0.86, 1.1, fa), pk0 = snap(bt, 0, 0.5), pk1 = snap(bt, 0.35, 0.5);
    ctx.save(); ctx.globalAlpha *= 0.7 * (1 - clamp((bt - 0.9) / 0.5));
    for (let i = 0; i < 9; i++) { const y = 330 + i * 52 + 14 * rnd(i, 2), len = 120 + 260 * rnd(i, 3), x = 60 + ((T * (900 + 700 * rnd(i, 4)) + rnd(i, 5) * 900) % 1000); hair(ctx, x, y, x + len, y, MUTE, 1.2); }
    ctx.restore();
    ctx.save(); ctx.globalAlpha *= pk0 * lerp(1, 0.5, fa); stopwatch(ctx, f, 540, 600, sS, T); cap(ctx, "elapsed", 540, 880, MUTE, 14, "center", 5); ctx.restore();
    ctx.save(); ctx.globalAlpha *= pk1 * lerp(0.5, 1, fa); coin(ctx, f, 1380, 600 + 10 * sin(T * 2.2), cS, T); cap(ctx, "cost", 1380, 880, MUTE, 14, "center", 5); ctx.restore();
    for (let i = 0; i < 2; i++) {
      const x = i ? 1380 : 540, t0 = i ? 1.25 : 0.15, k = snap(bt, t0, 0.4), foc = i ? cS : sS; if (k <= 0) continue;
      ctx.save(); ctx.globalAlpha *= k * (i ? lerp(0.5, 1, fa) : lerp(1, 0.5, fa)); ctx.translate(x + 8 * sin(T * 1.7 + i), 150 + 16 * sin(T * 3.1 + i * 2)); ctx.scale(foc, foc);
      disp(ctx, "?", 0, 80, 240, PAPER, "center", 200); ctx.restore();
    }
    presence(ctx, f, 960, 640, 62, { halo: 0.3, glow: 0.2, alpha: 0.8 });
  }

  /* ------------------------------------------------------------------ BAR 5: sleep timer, dimming display, progress */
  function bar5(ctx, f, bt, T) {
    const p = clamp(bt / 2.2), cx = 440, cy = 520, R = 190, hk = snap(bt, 0, 0.6);
    ctx.save(); ctx.globalAlpha *= hk;
    circ(ctx, cx, cy, R + 14, GR, PAPER, 1.8); circ(ctx, cx, cy, R, null, rgba(PAPER, 0.25), 1);
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, big = i % 5 === 0; hair(ctx, cx + sin(a) * (big ? R - 28 : R - 14), cy - cos(a) * (big ? R - 28 : R - 14), cx + sin(a) * (R - 4), cy - cos(a) * (R - 4), big ? PAPER : MUTE, big ? 2 : 1); }
    for (let h = 1; h <= 12; h++) { const a = (h / 12) * TAU; mono(ctx, String(h), cx + sin(a) * (R - 56), cy - cos(a) * (R - 56) + 6, 18, DIM, "center"); }
    // night sector (22:00 -> 06:00) fills as the hour hand sweeps through it
    const hrs = 22 + 8 * E.inOut2(p), ha = ((hrs % 12) / 12) * TAU, a0 = (10 / 12) * TAU - PI / 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R - 70, a0, ha - PI / 2 + (hrs >= 24 ? 0 : 0)); ctx.closePath(); ctx.fillStyle = rgba(PAPER, 0.06); ctx.fill();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ha); hair(ctx, 0, 14, 0, -(R - 96), PAPER, 4); ctx.restore();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(hrs * TAU); hair(ctx, 0, 18, 0, -(R - 40), MUTE, 2); ctx.restore(); circ(ctx, cx, cy, 8, ACC);
    cap(ctx, "sleep timer", cx, cy + R + 64, MUTE, 14, "center", 5); mono(ctx, String(floor(hrs) % 24).padStart(2, "0") + ":" + String(floor((hrs % 1) * 60)).padStart(2, "0"), cx, cy + R + 108, 36, PAPER, "center");
    ctx.restore();
    // hours of sleep drain
    const bx = 760, by = 700; cap(ctx, "sleep, hours", bx, 330, DIM, 13, "left", 4);
    for (let i = 0; i < 8; i++) { const on = bt < 0.4 + i * 0.22 ? 1 : 0, y = by - i * 44; box(ctx, bx, y - 32, 140, 32, on ? rgba(PAPER, 0.8) : null, on ? PAPER : LN, 1.5, 2); mono(ctx, String(8 - i), bx - 14, y - 10, 15, DIM, "right"); }
    mono(ctx, "-" + min(8, floor(max(0, (bt - 0.4) / 0.22) + 1)) + " h", bx + 70, by + 52, 28, PAPER, "center");
    // the presence breathes (yawn)
    const yw = E.inOut2(clamp((bt - 1.2) / 0.5)) * (1 - E.inOut2(clamp((bt - 2.0) / 0.4))), dimk = 1 - 0.5 * E.inOut2(p);
    presence(ctx, f, 1130, 520, 120 + 22 * yw, { alpha: dimk, energy: 0.1, speak: f.a.vox, kick: f.kick * 0.3, halo: 0.5 * dimk, glow: 0.25, spin: 0.5 });
    cap(ctx, "model  /  awake", 1130, 720, DIM, 13, "center", 4);
    // progress fills while the display dims
    const rx = 1420, fill = E.inOut2(clamp((bt - 0.2) / 2.0)); cap(ctx, "task progress", rx, 330, DIM, 13, "left", 4);
    hair(ctx, rx, 400, rx + 360, 400, LN, 2); ctx.fillStyle = ACC; ctx.fillRect(rx, 398, 360 * fill, 4); disp(ctx, Math.round(fill * 100) + "%", rx, 520, 120, PAPER, "left", 300); mono(ctx, "output: 1 music video", rx, 580, 20, MUTE);
    cap(ctx, "display", rx, 660, DIM, 13, "left", 4); hair(ctx, rx, 700, rx + 360, 700, LN, 2); hair(ctx, rx, 700, rx + 360 * (1 - 0.88 * E.inOut2(p)), 700, PAPER, 3); mono(ctx, "brightness " + Math.round(100 - 88 * E.inOut2(p)) + "%", rx, 740, 20, MUTE);
    ctx.save(); ctx.globalAlpha = 0.5 * E.inOut2(p); ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H); ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 6: the pixel grid wakes up and resolves into the presence */
  const PS = 560, PX0 = 480, PY0 = 150, PW = 960, PH = 720, BX = 680, BY = 230;
  const LEVELS = [[0.3, 16], [0.9, 32], [1.35, 64], [1.8, 128], [2.25, 0]];
  const levelAt = (bt) => { let L = 0; for (let i = 0; i < LEVELS.length; i++) if (bt >= LEVELS[i][0]) L = i; return L; };
  const BUF = {};
  function buf(key, w, h) { let b = BUF[key]; if (!b) { const c = document.createElement("canvas"); c.width = w; c.height = h; b = BUF[key] = { c, g: c.getContext("2d", { willReadFrequently: true }) }; } return b; }
  function pixelSprite(f, N, o) {
    const sb = buf("src", PS, PS), src = sb.c, sg = sb.g; sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, PS, PS);
    V.Presence.draw(sg, Object.assign({ x: PS / 2, y: PS / 2, r: 235, t: f.t, shape: "sphere", energy: 0.25, speak: f.a.vox, kick: f.kick, dot: 2.4, accentFrac: 0.05 }, o));
    const tb = buf("tiny" + N, N, N), tc = tb.c, tg = tb.g; tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, N, N); tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = "high";
    if (N < 64) { const mb = buf("mid" + N, N * 4, N * 4), mid = mb.c, mg = mb.g; mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, N * 4, N * 4); mg.imageSmoothingQuality = "high"; mg.drawImage(src, 0, 0, N * 4, N * 4); tg.drawImage(mid, 0, 0, N, N); } else tg.drawImage(src, 0, 0, N, N);
    const im = tg.getImageData(0, 0, N, N), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const a = Math.min(1, (d[i + 3] / 255) * 2.6); d[i + 3] = Math.round(a * 4) / 4 * 255; }
    tg.putImageData(im, 0, 0);
    return { canvas: tc, data: d, N };
  }
  function ledTile() { return V.cache("br_led2", 35, 35, (g) => { g.fillStyle = "rgba(236,235,230,0.04)"; g.fillRect(0, 0, 35, 35); g.fillStyle = "rgba(8,9,11,0.85)"; g.fillRect(0, 0, 35, 2); g.fillRect(0, 0, 2, 35); }); }
  function bar6(ctx, f, bt, T) {
    const L = levelAt(bt), N = LEVELS[L][1], tL = LEVELS[L][0], pk = snap(bt, 0, 0.35);
    ctx.save(); ctx.translate(960, 510); ctx.scale(lerp(0.96, 1, pk), lerp(0.96, 1, pk)); ctx.translate(-960, -510); ctx.globalAlpha *= pk;
    box(ctx, PX0, PY0, PW, PH, INK, PAPER, 1.5, 3);
    ctx.save(); V.rr(ctx, PX0, PY0, PW, PH, 3); ctx.clip();
    // the flat pixel grid wakes up (a wipe of points from the centre) and flickers in the coarse cells
    const c0 = 35, cols = Math.ceil(PW / c0), rows = Math.ceil(PH / c0), rr0 = bt * 1300;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const cxp = PX0 + i * c0 + c0 / 2, cyp = PY0 + j * c0 + c0 / 2, dist = Math.hypot(cxp - 960, cyp - 510); if (dist > rr0) continue;
      const id = j * 97 + i, h = rnd(id, 5), env = (1 - clamp((bt - 0.15) / 0.8)) * clamp((rr0 - dist) / 200), fl = sin(T * (4 + 9 * h) + h * 40) > 0.6 ? 1 : 0;
      if (env > 0 && fl) { ctx.globalAlpha = 0.55 * env; ctx.fillStyle = h > 0.97 ? ACC : PAPER; ctx.fillRect(PX0 + i * c0 + 2, PY0 + j * c0 + 2, c0 - 4, c0 - 4); }
    }
    ctx.globalAlpha = 1;
    const o = { yaw: 0.2, spin: 1 };
    if (bt >= LEVELS[0][0]) {
      if (L === 0) {
        const sp = pixelSprite(f, 16, o), c = PS / 16;
        for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const k = (j * 16 + i) * 4; if (sp.data[k + 3] === 0) continue; const a = bt - (LEVELS[0][0] + 0.3 * rnd(j * 16 + i, 3)); if (a < 0) continue; ctx.fillStyle = a < 0.1 ? WHITE : `rgba(${sp.data[k]},${sp.data[k + 1]},${sp.data[k + 2]},${sp.data[k + 3] / 255})`; ctx.fillRect(BX + i * c, BY + j * c, c + 0.6, c + 0.6); }
      } else if (L < 4) {
        const sp = pixelSprite(f, N, o), age = bt - tL, u = clamp(age / 0.16), sc = 1 + 0.04 * (1 - E.out3(clamp(age / 0.3)));
        ctx.save(); ctx.translate(960, BY + PS / 2); ctx.scale(sc, sc); ctx.translate(-960, -(BY + PS / 2)); ctx.imageSmoothingEnabled = false;
        if (u < 1) { const pv = pixelSprite(f, LEVELS[L - 1][1], o); ctx.drawImage(pv.canvas, BX, BY, PS, PS); ctx.globalAlpha = u; }
        ctx.drawImage(sp.canvas, BX, BY, PS, PS); ctx.imageSmoothingEnabled = true; ctx.restore();
      } else {
        const age = bt - tL, sp = pixelSprite(f, 128, o); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1 - clamp(age / 0.25); ctx.drawImage(sp.canvas, BX, BY, PS, PS); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 1;
        V.Presence.draw(ctx, { x: 960, y: BY + PS / 2, r: 235, t: f.t, shape: "sphere", energy: 0.25, speak: f.a.vox, kick: f.kick, spec: f.spec, halo: 0.7, glow: 0.4, alpha: clamp(age / 0.25), yaw: 0.2 });
      }
      if (L < 3) { const pat = ctx.createPattern(ledTile(), "repeat"), sc2 = 16 / N; if (pat.setTransform) pat.setTransform(new DOMMatrix().scale(sc2, sc2)); ctx.save(); ctx.translate(BX, BY); ctx.fillStyle = pat; ctx.fillRect(0, 0, PS, PS); ctx.restore(); }
    }
    ctx.restore();
    box(ctx, PX0, PY0, PW, PH, null, PAPER, 1.5, 3);
    const lab = N ? N + " × " + N : "full res";
    if (bt >= 0.05) { ctx.save(); ctx.translate(PX0 + 28, PY0 + 56); ctx.scale(1 + 0.3 * Math.exp(-(bt - tL) * 8), 1 + 0.3 * Math.exp(-(bt - tL) * 8)); mono(ctx, bt < 0.3 ? "booting ..." : lab, 0, 0, 30, PAPER); ctx.restore(); }
    cap(ctx, "framebuffer", PX0 + PW - 28, PY0 + 50, DIM, 13, "right", 4);
    for (let i = 1; i < LEVELS.length; i++) { const a = bt - LEVELS[i][0]; if (a >= 0 && a < 0.3) { ctx.save(); ctx.globalAlpha *= 1 - a / 0.3; const g2 = 280 + 40 * E.out3(a / 0.3); box(ctx, 960 - g2, 510 - g2, g2 * 2, g2 * 2, null, ACC, 1.5, 2); ctx.restore(); } }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 7: frames fall into the groove */
  const RC = { x: 960, y: 535 }, RR = 300, NF = 15;
  const spinA = (bt) => 2.4 * bt + (14 * bt * bt * bt) / (3 * BAR * BAR);
  const frameT = (k) => 0.35 + 1.78 * Math.pow(k / (NF - 1), 0.62);
  function discArt() {
    return V.cache("br_disc2", 720, 720, (g, w, h) => {
      const c = w / 2; g.translate(c, c); circ(g, 0, 0, RR, GR); g.strokeStyle = "rgba(236,235,230,0.08)"; g.lineWidth = 1;
      for (let r = 120; r < RR - 6; r += 8) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
      g.strokeStyle = "rgba(236,235,230,0.5)"; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 118, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, RR - 2, 0, TAU); g.stroke();
      for (let k = 0; k < 6; k++) { g.save(); g.rotate((k * TAU) / 6); g.fillStyle = "rgba(236,235,230,0.05)"; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, RR - 8, -0.06, 0.06); g.closePath(); g.fill(); g.restore(); }
      g.fillStyle = PAPER; g.fillRect(RR - 20, -2, 16, 4);
    });
  }
  function filmFrame(ctx, k) {
    box(ctx, -104, -76, 208, 152, INK, PAPER, 1.5, 3);
    ctx.fillStyle = MUTE; for (let i = 0; i < 6; i++) { ctx.fillRect(-92 + i * 33, -68, 15, 8); ctx.fillRect(-92 + i * 33, 60, 15, 8); }
    ctx.save(); ctx.beginPath(); ctx.rect(-86, -50, 172, 100); ctx.clip(); ctx.fillStyle = rgba(PAPER, 0.06 + 0.1 * rnd(k, 1)); ctx.fillRect(-90, -54, 180, 108);
    ctx.strokeStyle = MUTE; ctx.lineWidth = 1.2; circ(ctx, -20 + 30 * rnd(k, 2), -6, 20, null, MUTE, 1.2); ctx.beginPath(); ctx.moveTo(-90, 44); ctx.lineTo(-30 + 40 * rnd(k, 3), 0); ctx.lineTo(20, 44); ctx.lineTo(54, 6 + 10 * rnd(k, 4)); ctx.lineTo(90, 44); ctx.stroke(); ctx.restore();
  }
  function bar7(ctx, f, bt, T) {
    const A = spinA(bt), ent = snap(bt, 0, 0.4), boost = 1 + bt * 0.35;
    for (let i = 0; i < 96; i++) { const a = (i / 96) * TAU + A * 0.15, sp = f.spec[(i * 5) % 24], hgt = (8 + 80 * sp) * boost * ent; hair(ctx, RC.x + cos(a) * (RR + 22), RC.y + sin(a) * (RR + 22), RC.x + cos(a) * (RR + 22 + hgt), RC.y + sin(a) * (RR + 22 + hgt), i % 24 === 0 ? ACC : rgba(PAPER, 0.7), 1.8); }
    const sl = clamp((bt - 1.4) / 0.8);
    if (sl > 0) for (let i = 0; i < 44; i++) { const a = rnd(i, 1) * TAU + A * 0.1, r0 = RR + 120 + 400 * rnd(i, 2) * (1 - sl * 0.5), len = 160 + 520 * sl * rnd(i, 3); hair(ctx, RC.x + cos(a) * r0, RC.y + sin(a) * r0, RC.x + cos(a) * (r0 + len), RC.y + sin(a) * (r0 + len), rgba(PAPER, 0.55 * sl), 1.5); }
    ctx.save(); ctx.translate(RC.x, RC.y); ctx.scale(ent, ent);
    V.glow(ctx, 0, 0, 520, WHITE, 0.05 + 0.04 * f.kick);
    ctx.save(); ctx.rotate(A); ctx.drawImage(discArt(), -360, -360);
    for (let k = 0; k < NF; k++) { const tk = frameT(k); if (bt < tk) continue; const a0 = -PI / 2 - spinA(tk), rr0 = RR - 18 - k * 5.6, age = bt - tk; ctx.beginPath(); ctx.arc(0, 0, rr0, a0 - 0.28, a0 + 0.28); ctx.strokeStyle = age < 0.5 ? ACC : PAPER; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke(); if (age < 0.5) { ctx.globalAlpha = 1 - age / 0.5; ctx.beginPath(); ctx.arc(0, 0, rr0, a0 - 0.28 - 0.9 * E.out3(age / 0.5), a0 + 0.28); ctx.strokeStyle = WHITE; ctx.lineWidth = 6 * (1 - age / 0.5) + 2; ctx.stroke(); ctx.globalAlpha = 1; } }
    ctx.restore();
    circ(ctx, 0, 0, 112, ST, PAPER, 1.5); circ(ctx, 0, 0, 100, null, rgba(PAPER, 0.25), 1);
    ctx.restore();
    presence(ctx, f, RC.x, RC.y, 64, { energy: 0.3, kick: f.kick, halo: 0, glow: 0.5, dot: 1.6, alpha: ent });
    for (let k = 0; k < NF; k++) {
      const tk = frameT(k), t0 = tk - 0.85, u = (bt - t0) / 0.85; if (u < 0 || u > 1) continue;
      const y = lerp(-160, RC.y - RR + 10, E.in2(u)), x = RC.x + (k % 2 ? 1 : -1) * 260 * (1 - E.out2(u)) + 40 * sin(u * 6 + k), sc = lerp(1.45, 0.5, E.in2(u)), rot = (1 - u) * (rnd(k, 5) - 0.5) * 0.8;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc * (1 - 0.35 * E.in3(u))); filmFrame(ctx, k); ctx.restore();
    }
    for (let k = 0; k < NF; k++) { const a = bt - frameT(k); if (a >= 0 && a < 0.45) { ring(ctx, RC.x, RC.y - RR + 12, a, 90, 0.45, PAPER, 1.5); points(ctx, RC.x, RC.y - RR + 12, a, 10, 110, k * 3); } }
    const arm = 0.2 * clamp(bt / 2.2), ax = 1560, ay = 230;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(0.62 + arm + 0.012 * f.kick * sin(T * 40)); ctx.globalAlpha *= clamp(bt / 0.4); circ(ctx, 0, 0, 30, GR, PAPER, 1.5); hair(ctx, 0, 0, 0, 340, PAPER, 2.5); box(ctx, -12, 330, 24, 56, GR, PAPER, 1.5, 2); ctx.restore();
    const n = 412 + floor(8 * bt + (36 * bt * bt * bt) / 4);
    mono(ctx, "frame " + String(n).padStart(4, "0"), 120, 180, 40, PAPER); mono(ctx, "speed x" + (1 + bt * 0.55 + bt * bt * 0.15).toFixed(2), 120, 226, 22, MUTE);
    const wb = E.in3(clamp((bt - 1.6) / 0.7));
    if (wb > 0) { const R = 80 + 1500 * wb, g = ctx.createRadialGradient(RC.x, RC.y, 0, RC.x, RC.y, R); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(236,235,230,0.95)"); g.addColorStop(1, "rgba(236,235,230,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (bt > 2.25) { ctx.save(); ctx.globalAlpha *= E.in2(clamp((bt - 2.25) / 0.15)); ctx.fillStyle = WHITE; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }

  const BARS = [bar0, bar1, bar2, bar3, bar4, bar5, bar6, bar7];

  /* ------------------------------------------------------------------ scene */
  V.register("bridge", {
    transition: "iris",
    draw(ctx, f) {
      const T = f.t - S0, k = clamp(floor(T / BAR), 0, 7), bt = T - k * BAR;
      night(ctx, f, T, k === 2 ? 0.5 : 1);
      const cam = k >= 6 ? 0 : 1, dx = cam * 7 * sin(T * 0.23), dy = cam * 5 * cos(T * 0.19), dis = k >= 6 ? 0.12 : 0.4;
      if (k > 0 && bt < dis) { const u = bt / dis; ctx.save(); ctx.translate(dx, dy - 10 * E.out2(u)); ctx.globalAlpha *= 1 - E.out2(u); ctx.save(); BARS[k - 1](ctx, f, bt + BAR, T); ctx.restore(); ctx.restore(); }
      { const u = clamp(bt / dis); ctx.save(); ctx.translate(W / 2 + dx, H / 2 + dy); const s2 = k > 0 ? 1 + 0.03 * (1 - E.out3(u)) : 1; ctx.scale(s2, s2); ctx.translate(-W / 2, -H / 2); if (k > 0) ctx.globalAlpha *= E.out2(u); ctx.save(); BARS[k](ctx, f, max(bt, 0), max(T, 0)); ctx.restore(); ctx.restore(); }
      if (k > 0 && bt < 0.35) { const u = bt / 0.35; ctx.fillStyle = ACC; ctx.fillRect(lerp(-400, W, E.out3(u)), 96, 400, 3); }
    },
  });
})();
