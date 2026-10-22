/* bridge (134.4 - 153.6 s, sung, calm, dreamy night): "And I never touched a thing ... Now the pixels start to move".
 *   0 a human hand hovers over a keyboard that types itself (Pix works alone)   4 stopwatch vs coin, question marks bobbing
 *   1 one enter key pressed once, "keep going" types in                         5 sleepy moon with nightcap, sheep jump a progress bar, Pix yawns
 *   2 tokens rise and fall in a wave, a human eye watches                       6 the pixel grid wakes up: pixel-art Pix, finer and finer
 *   3 "Sonnet 5.5" in a soft halo, Pix with arms wide                           7 film frames drop into a spinning groove, speed-up, white-out
 * Every frame is a pure function of time.
 */
(function () {
  "use strict";
  const V = window.V;
  const { clamp, lerp, ease: E, TAU } = V;
  const W = 1920, H = 1080;
  const S0 = 134.4, BAR = 2.4, BEAT = 0.6;
  const INK = "#12163a", LILAC = "#e9e6ff", MONO = V.MONO;
  const SANS = "Inter, 'Liberation Sans', sans-serif";
  const C = V.C;
  const sin = Math.sin, cos = Math.cos, PI = Math.PI, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor;
  const rgba = V.rgba, rnd = (a, b = 0) => V.rand(a, b);
  const pop = (bt, t0, d = 0.45) => (bt < t0 ? 0 : E.outBack(clamp((bt - t0) / d)));
  const prog = (bt, a, b, e = E.out3) => e(clamp((bt - a) / (b - a)));
  const glow = (ctx, x, y, r, col, a = 1) => V.glow(ctx, x, y, r, col, a, r > 130 ? "source-over" : "lighter");

  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, max(0.01, r), 0, TAU); }
  function mono(ctx, s, x, y, size, color, o = {}) { V.text(ctx, s, x, y, Object.assign({ size, color, font: MONO, weight: 700 }, o)); }
  function txt(ctx, s, x, y, size, color, o = {}) { V.text(ctx, s, x, y, Object.assign({ size, color }, o)); }
  function line(ctx, x1, y1, x2, y2, col, w) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.stroke(); }
  function fillStroke(ctx, fill, lw = 5, stroke = INK) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); }
  }
  function rrect(ctx, x, y, w, h, r, fill, lw = 5, stroke = INK) { V.rr(ctx, x, y, w, h, r); fillStroke(ctx, fill, lw, stroke); }
  function sparkle(ctx, x, y, r, col, rot = 0, a = 1) {
    if (r <= 0.5) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= a; ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.22 : r, an = (i * PI) / 4 - PI / 2; ctx.lineTo(cos(an) * rr, sin(an) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function ring(ctx, x, y, age, col, R = 160, w = 10, dur = 0.5) {
    if (age < 0 || age > dur) return;
    const u = age / dur;
    ctx.save(); ctx.globalAlpha *= 1 - u; ctx.strokeStyle = col; ctx.lineWidth = w * (1 - u * 0.7);
    circle(ctx, x, y, R * E.out3(u)); ctx.stroke(); ctx.restore();
  }
  /** sleepy Pix: half closed eyes, soft; (x,y) = neck */
  function sleepyPix(ctx, f, x, y, s, o = {}) {
    return V.Pix.draw(ctx, Object.assign({ x, y, s, t: f.t, mouth: f.a.vox * 1.4, open: 0.42, hover: true, smile: 0.4 }, o));
  }

  /* ------------------------------------------------------------------ night background */
  const STARS = []; for (let i = 0; i < 150; i++) STARS.push({ x: rnd(i, 1) * (W + 200), y: rnd(i, 2) * H * 0.86, r: 1 + 2.3 * rnd(i, 3) * rnd(i, 3), ph: rnd(i, 4) * TAU, sp: 0.5 + 1.6 * rnd(i, 5), z: 0.3 + 0.7 * rnd(i, 6) });
  const TOKC = ["#ff7ac8", "#27e1ff", "#e9e6ff", "#ffd23f", "#b9a4ff"];
  function night(ctx, f, T, tokAmt) {
    const bg = V.cache("br_bg", W, H, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#150a33"); gr.addColorStop(0.55, "#2f1060"); gr.addColorStop(1, "#4a1670");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const blob = (x, y, r, c, a) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, V.rgba(c, a)); rg.addColorStop(1, V.rgba(c, 0)); g.fillStyle = rg; g.fillRect(0, 0, w, h); };
      blob(300, 250, 700, "#ff7ac8", 0.13); blob(1650, 380, 800, "#27e1ff", 0.09); blob(960, 1000, 900, "#ff3ea5", 0.17); blob(1500, 80, 600, "#8b5cf6", 0.2);
      const bot = g.createLinearGradient(0, 820, 0, h); bot.addColorStop(0, "rgba(10,4,30,0)"); bot.addColorStop(1, "rgba(10,4,30,0.55)"); g.fillStyle = bot; g.fillRect(0, 820, w, h - 820);
    });
    ctx.drawImage(bg, 0, 0);
    // twinkling stars, slow parallax
    for (const s of STARS) {
      const x = (((s.x - T * 4 * s.z) % (W + 200)) + W + 200) % (W + 200) - 100, a = 0.35 + 0.65 * (0.5 + 0.5 * sin(T * s.sp + s.ph));
      ctx.globalAlpha = a * 0.9; ctx.fillStyle = s.r > 2.2 ? "#fff6d8" : "#ffffff";
      ctx.fillRect(x, s.y, s.r, s.r);
      if (s.r > 2.4) { ctx.globalAlpha = a * 0.5; ctx.fillRect(x - s.r * 1.6, s.y + s.r * 0.35, s.r * 4.2, s.r * 0.3); ctx.fillRect(x + s.r * 0.35, s.y - s.r * 1.6, s.r * 0.3, s.r * 4.2); }
    }
    ctx.globalAlpha = 1;
    // soft glowing tokens rising and sinking
    const n = floor(34 * tokAmt);
    for (let i = 0; i < n; i++) {
      const up = i % 2 === 0, sp = 24 + 40 * rnd(i, 7), per = (H + 120) / sp, q = (T / per + rnd(i, 8)) % 1;
      const y = up ? H + 60 - q * (H + 120) : -60 + q * (H + 120), x = rnd(i, 9) * W + sin(T * 0.6 + i) * 34, sz = 7 + 9 * rnd(i, 10), a = sin(q * PI) * (0.35 + 0.35 * rnd(i, 11));
      ctx.globalAlpha = a; ctx.fillStyle = TOKC[i % 5]; V.rr(ctx, x - sz / 2, y - sz / 2, sz, sz, sz * 0.3); ctx.fill();
      glow(ctx, x, y, sz * 3.2, TOKC[i % 5], a * 0.8);
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ hand silhouette (outline only, no face) */
  function handArt() {
    return V.cache("br_hand", 440, 720, (g, w, h) => {
      g.translate(220, 330);
      const P = new Path2D();
      const cap = (x0, y0, x1, y1, wd) => {
        const a = Math.atan2(y1 - y0, x1 - x0);
        P.moveTo(x0 + cos(a + PI / 2) * wd / 2, y0 + sin(a + PI / 2) * wd / 2); P.arc(x0, y0, wd / 2, a + PI / 2, a + PI * 1.5);
        P.lineTo(x1 + cos(a - PI / 2) * wd / 2, y1 + sin(a - PI / 2) * wd / 2); P.arc(x1, y1, wd / 2, a - PI / 2, a + PI / 2); P.closePath();
      };
      P.roundRect(-92, -6, 184, 214, 62);
      const kn = [-66, -22, 22, 66], sp = [-0.2, -0.06, 0.07, 0.2], ln = [112, 134, 124, 98];
      for (let i = 0; i < 4; i++) { const x0 = kn[i], y0 = 188; cap(x0, y0, x0 + sin(sp[i]) * ln[i], y0 + cos(sp[i]) * ln[i], 42); }
      cap(-84, 100, -84 - sin(1.05) * 112, 100 + cos(1.05) * 112, 46);
      P.moveTo(-80, -330); P.lineTo(80, -330); P.lineTo(64, 4); P.lineTo(-64, 4); P.closePath();
      g.lineJoin = "round"; g.shadowColor = "#cdbfff"; g.shadowBlur = 22; g.strokeStyle = "rgba(233,230,255,0.95)"; g.lineWidth = 14; g.stroke(P);
      g.shadowBlur = 0; g.globalCompositeOperation = "destination-out"; g.fill(P);
      g.globalCompositeOperation = "source-over"; g.fillStyle = "rgba(233,230,255,0.07)"; g.fill(P);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "destination-in";
      const m = g.createLinearGradient(0, 0, 0, 330); m.addColorStop(0, "rgba(0,0,0,0)"); m.addColorStop(1, "rgba(0,0,0,1)"); g.fillStyle = m; g.fillRect(0, 0, w, h);
    });
  }

  /* ------------------------------------------------------------------ BAR 0: the hand that touches nothing */
  const KB = { x: 470, y: 618, pitch: 70, key: 62 };
  const KEYS = (() => {
    const ks = [], L = "QWERTYUIOPASDFGHJKLZXCVBNM,.;/=-1234567890";
    for (let r = 0; r < 4; r++) {
      if (r < 3) for (let c = 0; c < 14; c++) ks.push({ x: c * KB.pitch, y: r * KB.pitch, w: KB.key, ch: L[floor(rnd(r * 20 + c, 31) * L.length)] });
      else { ks.push({ x: 0, y: 3 * KB.pitch, w: KB.key * 2 + 8, ch: "esc" }, { x: 2 * KB.pitch + 8, y: 3 * KB.pitch, w: KB.pitch * 8 - 8 - 8, ch: "" }, { x: 10 * KB.pitch, y: 3 * KB.pitch, w: KB.key, ch: "" }, { x: 11 * KB.pitch, y: 3 * KB.pitch, w: KB.pitch * 3 - 8, ch: "↵" }); }
    }
    return ks;
  })();
  function keyboardArt() {
    return V.cache("br_kb", 1000, 310, (g, w, h) => {
      V.rr(g, 0, 0, w, h, 34); g.fillStyle = "#1c1042"; g.fill(); g.strokeStyle = "rgba(185,164,255,0.7)"; g.lineWidth = 4; g.stroke();
      g.translate(10, 10);
      for (const k of KEYS) {
        V.rr(g, k.x, k.y, k.w, KB.key, 12); const gr = g.createLinearGradient(0, k.y, 0, k.y + KB.key); gr.addColorStop(0, "#43307f"); gr.addColorStop(1, "#2c1d5c"); g.fillStyle = gr; g.fill(); g.strokeStyle = "rgba(210,196,255,0.55)"; g.lineWidth = 2.5; g.stroke();
        if (k.ch) { g.fillStyle = "rgba(233,230,255,0.75)"; g.font = `700 ${k.ch.length > 1 ? 18 : 24}px ${MONO}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(k.ch, k.x + k.w / 2, k.y + KB.key / 2 + 1); }
      }
    });
  }
  function bar0(ctx, f, bt, T) {
    const ft = f.t;
    // Pix at the keyboard, working alone (drawn first: the keyboard covers its legs)
    const px = 760, py = 478;
    glow(ctx, px, 420, 300, "#ff7ac8", 0.16);
    sleepyPix(ctx, f, px, py, 1.0, { armL: 38 + 8 * sin(ft * 20), armR: 38 - 8 * sin(ft * 20 + 1), elbowL: 50, elbowR: 50, look: [0.3, 0.6], eyes: "cursor" });
    // keyboard
    ctx.save(); const kp = 0.9 + 0.1 * pop(bt, 0.0, 0.55); ctx.translate(KB.x - 10 + 490, KB.y - 10 + 150); ctx.scale(kp, kp); ctx.translate(-490, -150);
    ctx.save(); V.rr(ctx, 8, 14, 1000, 310, 34); ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fill(); ctx.restore();
    ctx.drawImage(keyboardArt(), 0, 0);
    ctx.translate(10, 10);
    const stp = 0.15, n = floor(ft / stp);
    for (let m = n - 3; m <= n; m++) {
      const age = ft - m * stp; if (age < 0) continue;
      const ki = floor(rnd(m, 9) * (KEYS.length - 5)), k = KEYS[ki], pr = Math.exp(-age / 0.12);
      ctx.save(); ctx.translate(0, 5 * pr);
      V.rr(ctx, k.x, k.y, k.w, KB.key, 12); ctx.fillStyle = V.mix("#2c1d5c", "#ff9ad5", 0.55 * pr + 0.1); ctx.fill(); ctx.strokeStyle = "rgba(255,210,235,0.9)"; ctx.lineWidth = 3; ctx.stroke();
      glow(ctx, k.x + k.w / 2, k.y + KB.key / 2, 70, "#ff7ac8", 0.7 * pr);
      ctx.restore();
      ctx.save(); ctx.globalAlpha *= (1 - age / 0.6) * 0.9; mono(ctx, k.ch || "·", k.x + k.w / 2, k.y - 8 - 90 * E.out2(age / 0.6), 30, "#ffd1ec", { align: "center" }); ctx.restore();
    }
    ctx.restore();
    // the human hand: floats, fingers spread, touches nothing
    const hv = 12 * sin(T * 1.2), hx = 1290 + 10 * sin(T * 0.7), hy = 150 + hv;
    ctx.save(); ctx.globalAlpha *= clamp(bt / 0.7); ctx.translate(hx, hy); ctx.rotate(0.12 + 0.03 * sin(T * 0.9)); ctx.scale(1.02, 1.02);
    glow(ctx, 0, 120, 230, "#b9a4ff", 0.22);
    ctx.drawImage(handArt(), -220, -330);
    ctx.restore();
    // the gap between the fingertips and the keys
    const tipX = hx + 76, tipY = hy + 318, gapTop = tipY + 20, gapBot = KB.y - 14;
    ctx.save(); ctx.globalAlpha *= clamp((bt - 0.5) / 0.5);
    ctx.setLineDash([9, 9]); ctx.lineDashOffset = -T * 20; line(ctx, tipX, gapTop, tipX, gapBot, "rgba(233,230,255,0.75)", 3); ctx.setLineDash([]);
    line(ctx, tipX - 18, gapTop, tipX + 18, gapTop, "rgba(233,230,255,0.9)", 3); line(ctx, tipX - 18, gapBot, tipX + 18, gapBot, "rgba(233,230,255,0.9)", 3);
    mono(ctx, "touches: 0", tipX + 34, (gapTop + gapBot) / 2 + 10, 30, "#e9e6ff");
    ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 1: one key, pressed once; "keep going" */
  function bar1(ctx, f, bt, T) {
    const cx = 960, cy = 400, kw = 360, kh = 300;
    const pressT = 0.6, pr = bt < pressT ? 0 : prog(bt, pressT, pressT + 0.09, E.out2), rel = 0; // pressed, stays down, glowing
    const enter = pop(bt, 0.0, 0.6);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(enter, enter);
    // base + key
    V.rr(ctx, -kw / 2 - 26, -kh / 2 + 6, kw + 52, kh + 44, 54); ctx.fillStyle = "#150a33"; ctx.fill(); ctx.strokeStyle = "rgba(185,164,255,0.6)"; ctx.lineWidth = 4; ctx.stroke();
    const dy = 28 * pr;
    glow(ctx, 0, 10, 380, "#ff7ac8", 0.12 + 0.35 * pr * (0.8 + 0.2 * sin(T * 3)));
    ctx.save(); ctx.translate(0, dy);
    V.rr(ctx, -kw / 2, -kh / 2 + (1 - pr) * 0, kw, kh, 46); const gr = ctx.createLinearGradient(0, -kh / 2, 0, kh / 2); gr.addColorStop(0, V.mix("#5a43a8", "#ff9ad5", 0.5 * pr)); gr.addColorStop(1, V.mix("#35235f", "#c2418c", 0.5 * pr)); ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
    V.rr(ctx, -kw / 2 + 16, -kh / 2 + 14, kw - 32, kh - 50 - 20 * (1 - pr), 36); ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 4; ctx.stroke();
    txt(ctx, "↵", 0, 52, 210, "#fff", { align: "center", weight: 800 });
    mono(ctx, "enter", kw / 2 - 28, kh / 2 - 22, 28, "rgba(255,255,255,0.7)", { align: "right" });
    ctx.restore();
    ctx.restore();
    ring(ctx, cx, cy + 20, bt - pressT, "#ffd1ec", 330, 12, 0.7); ring(ctx, cx, cy + 20, bt - pressT - 0.1, "#27e1ff", 260, 8, 0.7);
    for (let i = 0; i < 12; i++) { const a = bt - pressT; if (a < 0 || a > 0.8) continue; const an = (i / 12) * TAU, d = 190 + 260 * E.out3(a / 0.8); sparkle(ctx, cx + cos(an) * d, cy + 20 + sin(an) * d * 0.75, 12 * (1 - a / 0.8), i % 2 ? "#ffd1ec" : "#9fe7ff", an, 1 - a / 0.8); }
    mono(ctx, "keystrokes: " + (bt >= pressT ? 1 : 0), cx, 640 - 10, 34, "#e9e6ff", { align: "center", alpha: clamp(bt / 0.4) });
    // prompt bar
    const pk = pop(bt, 0.9, 0.5), pw = 1020, ph = 112, px = cx - pw / 2, py = 706;
    if (pk > 0) {
      ctx.save(); ctx.translate(cx, py + ph / 2); ctx.scale(pk, pk); ctx.translate(-cx, -py - ph / 2);
      V.rr(ctx, px, py, pw, ph, 34); ctx.fillStyle = "rgba(13,6,38,0.86)"; ctx.fill(); ctx.strokeStyle = "rgba(255,154,213,0.8)"; ctx.lineWidth = 4; ctx.stroke();
      mono(ctx, ">", px + 40, py + 74, 56, "#ff9ad5");
      const typed = V.typed("keep going", 1.5, 8, bt);
      mono(ctx, typed, px + 100, py + 74, 56, "#fff");
      ctx.font = `700 56px ${MONO}`; const tw = ctx.measureText(typed).width;
      if (V.blink(f.t, 1.4) || typed.length < 10) { ctx.fillStyle = "#ffd1ec"; ctx.fillRect(px + 100 + tw + 4, py + 26, 30, 62); }
      ctx.restore();
    }
    // sleepy Pix next to the key, and the hand drifting away
    sleepyPix(ctx, f, 330, 560, 0.85, { look: [0.8, -0.3], armL: 20, armR: 26 });
    ctx.save(); ctx.globalAlpha *= 0.3 * (1 - clamp((bt - 1.0) / 1.2)); ctx.translate(1600 + 40 * bt, 420 - 70 * bt); ctx.rotate(0.3); ctx.scale(0.8, 0.8); ctx.drawImage(handArt(), -220, -330); ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 2: tokens rise and fall, a human eye watches */
  const CHIPS = ["the", "ing", "un", "Pix", "5.5", "a", "to", "it", "and", "'s", "tok", "en", "of", "in", "█"];
  function eyeShape(ctx, cx, cy, w, open) {
    const hh = w * 0.36 * open;
    ctx.beginPath(); ctx.moveTo(cx - w / 2, cy); ctx.quadraticCurveTo(cx, cy - hh * 2, cx + w / 2, cy); ctx.quadraticCurveTo(cx, cy + hh * 2, cx - w / 2, cy); ctx.closePath();
  }
  function bar2(ctx, f, bt, T) {
    // tokens in a rolling wave
    const NC = 8, NR = 3;
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) {
      const id = r * NC + c, ph = c * 0.8 - T * 1.35 + r * 0.14, s = sin(ph), x = 230 + c * 178 + 8 * sin(T * 0.8 + id), y = 610 + (r - 1) * 122 - 130 * s;
      const col = TOKC[(c + r) % 5], label = CHIPS[(id * 7) % CHIPS.length], up = cos(ph) * -1; // rising when ph increasing? (cos derivative sign)
      const a = (0.62 + 0.38 * (0.5 + 0.5 * s)) * pop(bt, 0.03 * c, 0.5);
      if (a <= 0.01) continue;
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y);
      ctx.font = `700 40px ${MONO}`; const w = ctx.measureText(label).width + 46, h = 66;
      glow(ctx, 0, 0, 70, col, 0.35 + 0.3 * (0.5 + 0.5 * s));
      V.rr(ctx, -w / 2, -h / 2, w, h, 20); ctx.fillStyle = rgba(col, 0.22); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 3.5; ctx.stroke();
      mono(ctx, label, 0, 14, 40, "#fff", { align: "center" });
      // small arrow showing the direction
      const dir = -cos(ph); ctx.fillStyle = col; ctx.globalAlpha *= 0.9; ctx.beginPath(); const ay = dir > 0 ? h / 2 + 18 : -h / 2 - 18, sg = dir > 0 ? 1 : -1; ctx.moveTo(-8, ay - 7 * sg); ctx.lineTo(8, ay - 7 * sg); ctx.lineTo(0, ay + 7 * sg); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // the eye
    const ex = 960, ey = 240, ew = 480, ek = pop(bt, 0.0, 0.8);
    const bph = (T + 0.9) % 3.6, blink = bph < 0.22 ? abs(bph / 0.11 - 1) * 0.92 + 0.08 : 1;
    ctx.save(); ctx.translate(ex, ey); ctx.scale(ek, ek); ctx.translate(-ex, -ey);
    glow(ctx, ex, ey, 330, "#b9a4ff", 0.25);
    eyeShape(ctx, ex, ey, ew, blink); ctx.fillStyle = "rgba(233,230,255,0.07)"; ctx.fill();
    ctx.save(); eyeShape(ctx, ex, ey, ew, blink); ctx.clip();
    const lx = sin(T * 1.35 + 1.3) * 120, ly = 18 + 10 * sin(T * 1.35 * 2);
    const pxx = ex + lx * 0.55, pyy = ey + ly * 0.55;
    circle(ctx, pxx, pyy, 82); ctx.fillStyle = "rgba(185,164,255,0.35)"; ctx.fill(); ctx.strokeStyle = "rgba(233,230,255,0.9)"; ctx.lineWidth = 5; ctx.stroke();
    circle(ctx, pxx, pyy, 38); ctx.fillStyle = "#0b0620"; ctx.fill();
    circle(ctx, pxx - 22, pyy - 24, 12); ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fill();
    ctx.restore();
    ctx.save(); eyeShape(ctx, ex, ey, ew, blink); ctx.shadowColor = "#cdbfff"; ctx.shadowBlur = 0; ctx.strokeStyle = "rgba(233,230,255,0.95)"; ctx.lineWidth = 9; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
    ctx.restore();
    // Pix watching too, sleepy
    sleepyPix(ctx, f, 1730, 640, 0.66, { look: [-0.6, 0.5], armL: 20, armR: 30, flip: -1 });
  }

  /* ------------------------------------------------------------------ BAR 3: the model name in a soft halo */
  const NAME = "Sonnet 5.5", NAMES = 252;
  function nameMetrics() {
    const c = V.cache("br_meas", 16, 16, () => {}).getContext("2d"); c.font = `800 ${NAMES}px ${SANS}`;
    const ws = [...NAME].map((ch) => c.measureText(ch).width), tot = ws.reduce((a, b) => a + b, 0); let x = 0; const xs = ws.map((w) => { const r = x; x += w; return r; });
    return { ws, xs, tot };
  }
  function letterSprite(i) {
    const ch = NAME[i], m = nameMetrics(), w = Math.ceil(m.ws[i] + 140), h = NAMES + 170;
    return V.cache("br_nm" + i, w, h, (g) => {
      g.font = `800 ${NAMES}px ${SANS}`; g.textBaseline = "alphabetic"; g.textAlign = "center";
      const x = w / 2, y = h - 70;
      g.shadowColor = "#ff8fd0"; g.shadowBlur = 60; g.fillStyle = "rgba(255,170,220,0.9)"; g.fillText(ch, x, y); g.fillText(ch, x, y);
      g.shadowColor = "#b9a4ff"; g.shadowBlur = 24; g.fillStyle = "#fff"; g.fillText(ch, x, y);
      g.shadowBlur = 0; const gr = g.createLinearGradient(0, y - NAMES * 0.7, 0, y); gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#ffd1ec"); g.fillStyle = gr; g.fillText(ch, x, y);
    });
  }
  function haloArt() {
    return V.cache("br_halo", 1500, 520, (g, w, h) => {
      g.strokeStyle = "rgba(255,225,245,0.95)"; g.lineWidth = 7; g.shadowColor = "#ff8fd0"; g.shadowBlur = 40;
      for (let k = 0; k < 2; k++) { g.beginPath(); g.ellipse(w / 2, h / 2, 640 - k * 22, 150 - k * 6, 0, 0, TAU); g.stroke(); }
    });
  }
  function bar3(ctx, f, bt, T) {
    const cx = 960, base = 480, m = nameMetrics(), x0 = cx - m.tot / 2;
    // rays + halo
    ctx.save(); ctx.translate(cx, 365); ctx.rotate(T * 0.05); ctx.globalAlpha *= 0.09 * clamp(bt / 0.6);
    for (let i = 0; i < 14; i++) { ctx.rotate(TAU / 14); ctx.fillStyle = "#ffd1ec"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(1300, -70); ctx.lineTo(1300, 70); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    glow(ctx, cx, 365, 760, "#ff7ac8", 0.30 * clamp(bt / 0.6));
    ctx.save(); ctx.translate(cx, 368); const hs = 1 + 0.02 * sin(T * 1.1) + 0.04 * (1 - E.out3(clamp(bt / 1.2))); ctx.scale(hs, hs); ctx.globalAlpha *= 0.85 * clamp(bt / 0.7);
    ctx.drawImage(haloArt(), -750, -260); ctx.restore();
    // letters
    for (let i = 0; i < NAME.length; i++) {
      if (NAME[i] === " ") continue;
      const t0 = i < 6 ? 0.05 + 0.075 * i : 0.7 + 0.1 * (i - 7), k = pop(bt, t0, 0.55); if (k <= 0) continue;
      const spr = letterSprite(i), lx = x0 + m.xs[i] + m.ws[i] / 2, ly = base + 5 * sin(T * 1.3 + i * 0.6);
      ctx.save(); ctx.translate(lx, ly); ctx.scale(0.5 + 0.5 * k, 0.5 + 0.5 * k); ctx.globalAlpha *= clamp((bt - t0) / 0.15);
      ctx.drawImage(spr, -spr.width / 2, -(spr.height - 70)); ctx.restore();
    }
    // sparkles drifting up from the letters
    for (let i = 0; i < 16; i++) { const q = (T * 0.35 + rnd(i, 3)) % 1, x = cx - 700 + rnd(i, 4) * 1400, y = base - 60 - q * 260; sparkle(ctx, x, y, 7 + 12 * rnd(i, 5), i % 2 ? "#ffd1ec" : "#fff", T + i, sin(q * PI) * 0.9 * clamp(bt / 0.8)); }
    // effort tag
    const tk = pop(bt, 1.1, 0.5);
    if (tk > 0) { ctx.save(); ctx.translate(cx, 548); ctx.scale(tk, tk); V.rr(ctx, -250, -30, 500, 60, 30); ctx.fillStyle = "rgba(255,255,255,0.1)"; ctx.fill(); ctx.strokeStyle = "rgba(255,209,236,0.8)"; ctx.lineWidth = 3; ctx.stroke(); mono(ctx, "effort: extra high", 0, 11, 32, "#ffd1ec", { align: "center" }); ctx.restore(); }
    // Pix, arms wide, calm pride
    const ph = pop(bt, 0.3, 0.7), arm = 96 + 4 * sin(T * 1.8);
    ctx.save(); ctx.translate(960, 800); ctx.scale(ph, ph); ctx.translate(-960, -800);
    sleepyPix(ctx, f, 960, 800, 0.72, { armL: arm, armR: arm, elbowL: 4, elbowR: 4, open: 0.55, eyes: "cursor", smile: 0.9 });
    ctx.restore();
  }

  /* ------------------------------------------------------------------ bars 4 .. 7 */
  /* ------------------------------------------------------------------ BAR 4: was it fast, was it cheap */
  function stopwatch(ctx, f, x, y, s, T, bt) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.025 * sin(T * 5.2 + 1) * f.pulse); ctx.scale(s, s);
    glow(ctx, 0, 0, 330, "#27e1ff", 0.22);
    // crown + side button
    rrect(ctx, -26, -262, 52, 56, 12, "#cfd6ff", 6); rrect(ctx, -46, -290, 92, 34, 14, "#9aa6ff", 6);
    ctx.save(); ctx.rotate(0.78); rrect(ctx, -18, -250 - 22, 36, 40, 10, "#9aa6ff", 6); ctx.restore();
    // body
    circle(ctx, 0, 0, 214); const g = ctx.createLinearGradient(-200, -200, 200, 200); g.addColorStop(0, "#f1f3ff"); g.addColorStop(1, "#8f9bd8"); fillStroke(ctx, g, 8);
    circle(ctx, 0, 0, 178); fillStroke(ctx, "#fff4e0", 6);
    // elapsed arc
    const fr = ((T % BAR) / BAR); ctx.beginPath(); ctx.arc(0, 0, 160, -PI / 2, -PI / 2 + TAU * fr); ctx.strokeStyle = "#27e1ff"; ctx.lineWidth = 14; ctx.lineCap = "round"; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineCap = "butt";
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, big = i % 5 === 0, r0 = big ? 128 : 138; ctx.lineWidth = big ? 6 : 3; ctx.beginPath(); ctx.moveTo(sin(a) * r0, -cos(a) * r0); ctx.lineTo(sin(a) * 150, -cos(a) * 150); ctx.stroke(); }
    mono(ctx, (T % BAR).toFixed(2) + "s", 0, 78, 38, INK, { align: "center" });
    // ticking hand: one revolution per bar in 16 steps, each step snaps on the 16th
    const st = f.t / 0.15, n = floor(st), a = (TAU * (n + E.outBack(min(1, (st - n) * 3.2)))) / 16;
    ctx.save(); ctx.rotate(a); ctx.lineCap = "round"; line(ctx, 0, 24, 0, -134, INK, 12); line(ctx, 0, 24, 0, -134, "#ff3ea5", 6); ctx.restore();
    circle(ctx, 0, 0, 16); fillStroke(ctx, "#ff3ea5", 6);
    ctx.restore();
  }
  function coin(ctx, f, x, y, s, T) {
    const th = T * 2.7, c = cos(th), sn = sin(th), r = 190, thick = 40, ac = abs(c);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    glow(ctx, 0, 0, 330, "#ffd23f", 0.25);
    for (let i = 0; i <= 10; i++) { const off = (i / 10 - 0.5) * thick * sn; ctx.beginPath(); ctx.ellipse(off, 0, max(1.5, r * ac), r, 0, 0, TAU); ctx.fillStyle = i % 2 ? "#e0a10c" : "#c98a0b"; ctx.fill(); if (i === 0 || i === 10) { ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke(); } }
    const fx = (sn >= 0 ? 0.5 : -0.5) * thick * sn;
    ctx.save(); ctx.translate(fx, 0); ctx.scale(ac, 1);
    circle(ctx, 0, 0, r); const g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, "#fff3a8"); g.addColorStop(0.5, "#ffd23f"); g.addColorStop(1, "#ff9f1c"); fillStroke(ctx, g, 8);
    circle(ctx, 0, 0, r * 0.8); ctx.strokeStyle = "rgba(160,90,0,0.7)"; ctx.lineWidth = 8; ctx.stroke();
    if (c >= 0) mono(ctx, "$", 0, 70, 220, "#a15a00", { align: "center", weight: 800 });
    else { sparkle(ctx, 0, 0, 118, "#a15a00", 0, 1); }
    // glint
    ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.2); ctx.lineTo(-r * 0.2, -r * 0.7); ctx.lineTo(-r * 0.05, -r * 0.55); ctx.lineTo(-r * 0.55, -r * 0.05); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  function bar4(ctx, f, bt, T) {
    const fa = E.inOut3(clamp((bt - 0.85) / 0.55)), sS = lerp(1.12, 0.86, fa), cS = lerp(0.86, 1.12, fa);
    const pk0 = pop(bt, 0.0, 0.6), pk1 = pop(bt, 0.35, 0.6);
    // speed streaks for "fast"
    ctx.save(); ctx.globalAlpha *= 0.7 * (1 - clamp((bt - 0.9) / 0.5));
    for (let i = 0; i < 9; i++) { const y = 330 + i * 52 + 14 * rnd(i, 2), len = 120 + 260 * rnd(i, 3), x = 60 + ((T * (900 + 700 * rnd(i, 4)) + rnd(i, 5) * 900) % 1000); line(ctx, x, y, x + len, y, i % 2 ? "rgba(159,231,255,0.8)" : "rgba(255,209,236,0.8)", 5); }
    ctx.restore();
    ctx.save(); ctx.translate(540, 600); ctx.scale(pk0, pk0); ctx.translate(-540, -600); stopwatch(ctx, f, 540, 600, sS, T, bt); ctx.restore();
    ctx.save(); ctx.translate(1380, 600); ctx.scale(pk1, pk1); ctx.translate(-1380, -600); coin(ctx, f, 1380, 600 + 12 * sin(T * 2.2), cS, T); ctx.restore();
    // question marks
    for (let i = 0; i < 2; i++) {
      const x = i ? 1380 : 540, t0 = i ? 1.25 : 0.15, k = pop(bt, t0, 0.55), foc = i ? cS : sS;
      if (k <= 0) continue;
      ctx.save(); ctx.translate(x + 10 * sin(T * 1.7 + i), 165 + 20 * sin(T * 3.1 + i * 2) - (foc - 1) * 40); ctx.rotate(0.12 * sin(T * 2.1 + i * 1.4)); ctx.scale(k * foc, k * foc);
      glow(ctx, 0, 0, 160, i ? "#ffd23f" : "#27e1ff", 0.35);
      txt(ctx, "?", 0, 84, 250, i ? "#ffe9a0" : "#bdf3ff", { align: "center", weight: 900, stroke: INK, strokeW: 14 }); ctx.restore();
    }
    // pondering Pix
    sleepyPix(ctx, f, 960, 760, 0.62, { armR: 124, elbowR: 118, armL: 18, look: [0.2, -0.7], eyes: "cursor" });
    for (let i = 0; i < 3; i++) { const a = bt > 0.3 + i * 0.3 ? 1 : 0; ctx.globalAlpha *= 1; circle(ctx, 1050 + i * 22, 580 - i * 28, 6 + i * 3); ctx.fillStyle = rgba("#fff", a * (0.5 + 0.4 * sin(T * 4 + i))); ctx.fill(); }
  }

  /* ------------------------------------------------------------------ BAR 5: sleepy moon, sheep over a progress bar, yawning Pix */
  function moonArt() {
    return V.cache("br_moon", 440, 440, (g, w, h) => {
      const R = 190, cx = 220, cy = 220;
      g.shadowColor = "#fff2b8"; g.shadowBlur = 50; g.fillStyle = "#ffe9a0"; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
      g.shadowBlur = 0; g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(cx + R * 0.46, cy - R * 0.08, R * 0.88, 0, TAU); g.fill();
      g.globalCompositeOperation = "source-atop"; const gr = g.createLinearGradient(cx - R, cy, cx + R * 0.2, cy); gr.addColorStop(0, "#fff6c9"); gr.addColorStop(1, "#ffd978"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }
  function sheep(ctx, x, y, s, run, col) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const sw = sin(run) * 14;
    ctx.strokeStyle = "#2a1a4a"; ctx.lineWidth = 11; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-34, 24); ctx.lineTo(-34 - sw, 62); ctx.moveTo(-10, 28); ctx.lineTo(-10 + sw, 62); ctx.moveTo(22, 28); ctx.lineTo(22 - sw, 62); ctx.moveTo(44, 24); ctx.lineTo(44 + sw, 62); ctx.stroke();
    ctx.fillStyle = INK; for (const [px, py, pr] of [[-48, -4, 36], [-22, -24, 38], [10, -30, 40], [40, -14, 36], [-36, 22, 32], [0, 22, 36], [34, 20, 32]]) { circle(ctx, px, py, pr + 5); ctx.fill(); }
    ctx.fillStyle = col || "#f4f1ff"; for (const [px, py, pr] of [[-48, -4, 36], [-22, -24, 38], [10, -30, 40], [40, -14, 36], [-36, 22, 32], [0, 22, 36], [34, 20, 32]]) { circle(ctx, px, py, pr); ctx.fill(); }
    ctx.fillStyle = "#2a1a4a"; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(70, 4, 26, 32, 0.2, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(52, -26, 18, 9, -0.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(74, 0, 7, 0.1, PI - 0.1); ctx.stroke();
    ctx.restore();
  }
  function zzz(ctx, x, y, T, seed, col) {
    for (let j = 0; j < 4; j++) {
      const age = (T * 0.45 + j * 0.25 + seed * 0.13) % 1, sz = 34 + 46 * age;
      ctx.save(); ctx.globalAlpha *= sin(age * PI) * 0.95; txt(ctx, "z", x + age * 110 + 14 * sin(T * 2 + j), y - age * 170, sz, col || "#e9e6ff", { weight: 800, stroke: INK, strokeW: 7 }); ctx.restore();
    }
  }
  function bar5(ctx, f, bt, T) {
    // moon with nightcap
    const mx = 400, my = 360, mk = pop(bt, 0, 0.8), bob = 9 * sin(T * 0.9);
    ctx.save(); ctx.translate(mx, my + bob); ctx.scale(mk, mk); ctx.rotate(-0.12 + 0.03 * sin(T * 0.9));
    glow(ctx, 0, 0, 420, "#fff2b8", 0.22);
    ctx.drawImage(moonArt(), -220, -220);
    // sleeping face
    ctx.strokeStyle = "#7a5a1e"; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(-135, 10, 28, 0.2, PI - 0.2); ctx.stroke();
    ctx.beginPath(); ctx.arc(-155, 82, 16, 0.3, PI - 0.3, false); ctx.stroke();
    ctx.fillStyle = "rgba(255,140,160,0.5)"; ctx.beginPath(); ctx.ellipse(-120, 52, 20, 11, 0, 0, TAU); ctx.fill();
    // nightcap
    ctx.beginPath(); ctx.moveTo(-170, -78); ctx.quadraticCurveTo(-130, -250, 20, -215); ctx.quadraticCurveTo(110, -190, 168, -96 + 36 * sin(T * 1.6)); ctx.quadraticCurveTo(40, -140, -30, -100); ctx.closePath();
    ctx.fillStyle = "#ff5fa8"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.stroke();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 26; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-170, -78); ctx.quadraticCurveTo(-100, -118, -30, -100); ctx.stroke();
    circle(ctx, 168, -96 + 36 * sin(T * 1.6), 26); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
    ctx.restore();
    zzz(ctx, mx + 70, my - 80, T, 0, "#ffe9a0");
    // hill
    ctx.fillStyle = "#1d0d45"; ctx.beginPath(); ctx.moveTo(0, 890); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 800 + 28 * sin(x * 0.004 + 1) + 12 * sin(x * 0.011)); ctx.lineTo(W, 1080); ctx.lineTo(0, 1080); ctx.closePath(); ctx.fill();
    // fence = vertical progress bar
    const FX = 1000, GY = 812, FH = 250, NS = 5, t0s = [0.55, 1.05, 1.55, 2.05, 2.55];
    let jumped = 0; for (let j = 0; j < NS; j++) if (bt >= t0s[j] + 0.1) jumped++;
    const fill = jumped / NS, fk = pop(bt, 0.1, 0.5);
    ctx.save(); ctx.translate(FX, GY); ctx.scale(1, fk);
    rrect(ctx, -30, -FH, 60, FH, 18, "rgba(13,6,38,0.8)", 5, "#b9a4ff");
    ctx.save(); V.rr(ctx, -30, -FH, 60, FH, 18); ctx.clip(); const fy = -FH * lerp(fill - 0.2, fill, 1); ctx.fillStyle = V.vgrad(ctx, -FH, 0, "#ff7ac8", "#27e1ff"); ctx.fillRect(-30, -FH * fill, 60, FH * fill); ctx.restore();
    ctx.restore();
    mono(ctx, "sleep " + Math.round(fill * 100) + "%", FX, GY - FH - 28, 32, "#ffd1ec", { align: "center" });
    // sheep, counting
    for (let j = 0; j < NS; j++) {
      const tj = t0s[j], u = (bt - (tj - 0.5)) / 1.0; // 1 s run past the fence, jump at the middle
      if (u < -0.1 || u > 1.15) continue;
      const x = FX - 520 + 1040 * clamp(u, -0.1, 1.15) * 1.0, d = (x - FX) / 210, hjump = abs(d) < 1 ? 210 * (1 - d * d) : 0;
      const y = GY - 52 - hjump, run = T * 18 + j, rot = d > -1 && d < 1 ? -0.35 * d : 0;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); sheep(ctx, 0, 0, 1.15, hjump > 0 ? 0.4 : run, j % 2 ? "#ffe9f6" : "#f4f1ff"); ctx.restore();
      if (abs(d) < 0.35) { ctx.save(); ctx.globalAlpha *= 1 - abs(d) / 0.35; txt(ctx, String(j + 1), x, y - 120 - 40 * (d + 0.35), 74, "#ffe9a0", { align: "center", weight: 900, stroke: INK, strokeW: 10 }); ctx.restore(); }
      ring(ctx, FX, GY - 10, bt - tj - 0.1, "#ffd1ec", 120, 6, 0.4);
    }
    // sleepy Pix yawns
    const yawn = E.inOut2(clamp((bt - 1.1) / 0.5)) * (1 - E.inOut2(clamp((bt - 2.0) / 0.4))), nod = 0.06 * sin(T * 1.2);
    const px = 1640, py = 640, ph = pop(bt, 0.1, 0.6);
    ctx.save(); ctx.translate(px, py); ctx.scale(ph, ph); ctx.translate(-px, -py);
    sleepyPix(ctx, f, px, py, 0.9, { flip: -1, mouth: max(f.a.vox * 1.4 * (1 - yawn), yawn), eyes: yawn > 0.3 ? "sleep" : "cursor", open: lerp(0.4, 0.2, yawn), armL: lerp(22, 160, yawn), armR: lerp(24, 160, yawn), elbowL: 20, elbowR: 20, tilt: nod - 0.12 * yawn, squash: -0.05 * yawn });
    ctx.restore();
    zzz(ctx, px - 100, py - 250, T, 2, "#b9a4ff");
  }

  /* ------------------------------------------------------------------ BAR 6: the pixel grid wakes up */
  const PS = 560, PX0 = 480, PY0 = 140, PW = 960, PH = 740, BX = 680, BY = 235;
  const LEVELS = [[0.3, 16], [0.9, 32], [1.35, 64], [1.8, 128], [2.25, 0]];
  function levelAt(bt) { let L = 0; for (let i = 0; i < LEVELS.length; i++) if (bt >= LEVELS[i][0]) L = i; return L; }
  const BUF = {};
  function buf(key, w, h) { let b = BUF[key]; if (!b) { const c = document.createElement("canvas"); c.width = w; c.height = h; b = BUF[key] = { c, g: c.getContext("2d", { willReadFrequently: true }) }; } return b; }
  function pixelSprite(f, N, pose) {
    const sb = buf("src", PS, PS), src = sb.c, sg = sb.g;
    sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, PS, PS);
    V.Pix.draw(sg, Object.assign({ x: PS / 2, y: 335, s: 1.0, t: f.t, hover: false, jets: false }, pose));
    const tb = buf("tiny" + N, N, N), tc = tb.c, tg = tb.g;
    tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, N, N); tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = "high";
    if (N < 64) { const mb = buf("mid" + N, N * 4, N * 4), mid = mb.c, mg = mb.g; mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, N * 4, N * 4); mg.imageSmoothingQuality = "high"; mg.drawImage(src, 0, 0, N * 4, N * 4); tg.drawImage(mid, 0, 0, N, N); }
    else tg.drawImage(src, 0, 0, N, N);
    const im = tg.getImageData(0, 0, N, N), d = im.data;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 110) { d[i + 3] = 0; continue; } d[i + 3] = 255; d[i] = Math.round(d[i] / 51) * 51; d[i + 1] = Math.round(d[i + 1] / 51) * 51; d[i + 2] = Math.round(d[i + 2] / 51) * 51; }
    tg.putImageData(im, 0, 0);
    return { canvas: tc, data: d, N };
  }
  function ledTile() {
    return V.cache("br_led", 35, 35, (g) => { g.fillStyle = "rgba(255,255,255,0.045)"; g.fillRect(0, 0, 35, 35); g.fillStyle = "rgba(8,3,26,0.85)"; g.fillRect(0, 0, 35, 2.5); g.fillRect(0, 0, 2.5, 35); });
  }
  const PCOL = [C.cyan, C.magenta, C.lime, C.orange, "#b9a4ff"];
  function bar6(ctx, f, bt, T) {
    const L = levelAt(bt), N = LEVELS[L][1], tL = LEVELS[L][0];
    const pk = pop(bt, 0.0, 0.45);
    ctx.save(); ctx.translate(960, 510); ctx.scale(pk, pk); ctx.translate(-960, -510);
    // panel
    glow(ctx, 960, 510, 700, "#27e1ff", 0.12);
    V.rr(ctx, PX0, PY0, PW, PH, 30); ctx.fillStyle = "#0a0420"; ctx.fill();
    ctx.save(); V.rr(ctx, PX0, PY0, PW, PH, 30); ctx.clip();
    // coarse cells waking up in a ripple from the centre
    const c0 = 35, cols = Math.ceil(PW / c0), rows = Math.ceil(PH / c0), rr0 = bt * 1300;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const cxp = PX0 + i * c0 + c0 / 2, cyp = PY0 + j * c0 + c0 / 2, dist = Math.hypot(cxp - 960, cyp - 510);
      if (dist > rr0) continue;
      const id = j * 97 + i, h = rnd(id, 5), env = (1 - clamp((bt - 0.15) / 0.8)) * clamp((rr0 - dist) / 200);
      const fl = sin(T * (4 + 9 * h) + h * 40) > 0.55 ? 1 : 0;
      if (env > 0 && fl) { ctx.globalAlpha = 0.85 * env; ctx.fillStyle = PCOL[floor(h * 5) % 5]; ctx.fillRect(PX0 + i * c0 + 2, PY0 + j * c0 + 2, c0 - 4, c0 - 4); }
    }
    ctx.globalAlpha = 1;
    // the sprite
    const dance = V.Pix.poses.dance(f.t), pose = Object.assign({}, dance, { y: 336 - 16 * abs(sin(PI * f.beat)), mouth: f.a.vox * 1.4, squash: 0.05 * f.pulse, eyes: floor(f.beat) % 2 ? "happy" : "cursor", acc: {} });
    if (bt >= LEVELS[0][0]) {
      if (L === 0) {
        const sp = pixelSprite(f, 16, pose), c = PS / 16;
        for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
          const k = (j * 16 + i) * 4; if (sp.data[k + 3] === 0) continue;
          const rt = LEVELS[0][0] + 0.3 * rnd(j * 16 + i, 3), a = bt - rt; if (a < 0) continue;
          ctx.fillStyle = a < 0.1 ? "#ffffff" : `rgb(${sp.data[k]},${sp.data[k + 1]},${sp.data[k + 2]})`; ctx.fillRect(BX + i * c, BY + j * c, c + 0.6, c + 0.6);
        }
      } else if (L < 4) {
        const sp = pixelSprite(f, N, pose), age = bt - tL, u = clamp(age / 0.16), sc = 1 + 0.05 * (1 - E.out3(clamp(age / 0.3)));
        ctx.save(); ctx.translate(960, BY + PS / 2); ctx.scale(sc, sc); ctx.translate(-960, -(BY + PS / 2)); ctx.imageSmoothingEnabled = false;
        if (u < 1) { const pv = pixelSprite(f, LEVELS[L - 1][1], pose); ctx.globalAlpha = 1; ctx.drawImage(pv.canvas, BX, BY, PS, PS); ctx.globalAlpha = u; }
        ctx.drawImage(sp.canvas, BX, BY, PS, PS); ctx.imageSmoothingEnabled = true; ctx.restore();
      } else {
        const age = bt - tL, sc = 1 + 0.06 * (1 - E.out3(clamp(age / 0.4)));
        ctx.save(); ctx.translate(960, BY + PS / 2); ctx.scale(sc, sc); ctx.translate(-960, -(BY + PS / 2));
        const sp = pixelSprite(f, 128, pose); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1 - clamp(age / 0.2); ctx.drawImage(sp.canvas, BX, BY, PS, PS); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 1;
        V.Pix.draw(ctx, Object.assign({ x: 960, s: 1.0, t: f.t, hover: false }, pose, { y: BY + pose.y, acc: {} }));
        ctx.restore();
      }
      // LED grid over the sprite, fading with resolution
      if (L < 3) {
        const pat = ctx.createPattern(ledTile(), "repeat"); const sc2 = 16 / N; if (pat.setTransform) pat.setTransform(new DOMMatrix().scale(sc2, sc2));
        ctx.save(); ctx.translate(BX, BY); ctx.fillStyle = pat; ctx.globalAlpha = 0.9; ctx.fillRect(0, 0, PS, PS); ctx.restore();
      }
    }
    ctx.restore();
    V.rr(ctx, PX0, PY0, PW, PH, 30); ctx.strokeStyle = "rgba(159,231,255,0.8)"; ctx.lineWidth = 5; ctx.stroke();
    // resolution label
    const lab = N ? N + " × " + N : "full res";
    if (bt >= 0.05) { const lk = bt < 0.3 ? 0.4 : 1 + 0.35 * Math.exp(-(bt - tL) * 8); ctx.save(); ctx.translate(PX0 + 34, PY0 + 70); ctx.scale(lk, lk); mono(ctx, bt < 0.3 ? "booting …" : lab, 0, 0, 44, "#9fe7ff"); ctx.restore(); }
    // split pulse on each level change
    for (let i = 0; i < LEVELS.length; i++) { const a = bt - LEVELS[i][0]; if (i > 0 && a >= 0 && a < 0.3) { ctx.save(); ctx.globalAlpha *= 1 - a / 0.3; const g2 = 280 + 40 * E.out3(a / 0.3); V.rr(ctx, 960 - g2, 515 - g2, g2 * 2, g2 * 2, 6); ctx.strokeStyle = "#9fe7ff"; ctx.lineWidth = 4; ctx.stroke(); ctx.restore(); } }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 7: frames fall into the groove */
  const RC = { x: 960, y: 545 }, RR = 300, NF = 15;
  const spinA = (bt) => 2.4 * bt + (14 * bt * bt * bt) / (3 * BAR * BAR);
  const frameT = (k) => 0.35 + 1.78 * Math.pow(k / (NF - 1), 0.62); // landing time of frame k (accelerating)
  function discArt() {
    return V.cache("br_disc", 720, 720, (g, w, h) => {
      const c = w / 2; g.translate(c, c);
      const gr = g.createRadialGradient(0, 0, 40, 0, 0, RR); gr.addColorStop(0, "#1b1040"); gr.addColorStop(1, "#08041a"); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, RR, 0, TAU); g.fill();
      g.strokeStyle = "rgba(255,255,255,0.075)"; g.lineWidth = 1.5; for (let r = 120; r < RR - 6; r += 9) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
      g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 118, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, RR - 5, 0, TAU); g.stroke();
      for (let k = 0; k < 6; k++) { g.save(); g.rotate((k * TAU) / 6); g.fillStyle = "rgba(255,255,255,0.07)"; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, RR - 8, -0.07, 0.07); g.closePath(); g.fill(); g.restore(); }
    });
  }
  function filmFrame(ctx, k, hue) {
    rrect(ctx, -104, -76, 208, 152, 12, "#15102b", 5, "#cfc6ff");
    ctx.fillStyle = "#cfc6ff"; for (let i = 0; i < 6; i++) { ctx.fillRect(-92 + i * 33, -68, 15, 9); ctx.fillRect(-92 + i * 33, 59, 15, 9); }
    ctx.save(); V.rr(ctx, -86, -50, 172, 100, 6); ctx.clip(); ctx.fillStyle = V.vgrad(ctx, -50, 50, V.hsl(hue, 85, 62), V.hsl(hue + 50, 85, 42)); ctx.fillRect(-90, -54, 180, 108);
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.beginPath(); ctx.arc(-24 + 10 * rnd(k, 1), -10, 18, 0, TAU); ctx.fill(); ctx.fillStyle = "rgba(10,5,40,0.45)"; ctx.beginPath(); ctx.moveTo(-90, 50); ctx.lineTo(-30 + 30 * rnd(k, 2), 6); ctx.lineTo(10, 50); ctx.fill(); ctx.beginPath(); ctx.moveTo(-20, 50); ctx.lineTo(44, -2 + 10 * rnd(k, 3)); ctx.lineTo(90, 50); ctx.fill(); ctx.restore();
  }
  function bar7(ctx, f, bt, T) {
    const A = spinA(bt), ent = pop(bt, 0.0, 0.5);
    // equaliser ring + speed lines
    const boost = 1 + bt * 0.35;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU + A * 0.15, sp = f.spec[(i * 5) % 24] * 1.0, hgt = (12 + 95 * sp) * boost * ent;
      line(ctx, RC.x + cos(a) * (RR + 24), RC.y + sin(a) * (RR + 24), RC.x + cos(a) * (RR + 24 + hgt), RC.y + sin(a) * (RR + 24 + hgt), V.hsl(i * 7.5 + bt * 60, 90, 68, 0.9), 11);
    }
    const sl = clamp((bt - 1.4) / 0.8);
    if (sl > 0) for (let i = 0; i < 44; i++) { const a = rnd(i, 1) * TAU + A * 0.1, r0 = RR + 120 + 400 * rnd(i, 2) * (1 - sl * 0.5), len = 160 + 520 * sl * rnd(i, 3); line(ctx, RC.x + cos(a) * r0, RC.y + sin(a) * r0, RC.x + cos(a) * (r0 + len), RC.y + sin(a) * (r0 + len), V.hsl(i * 29, 90, 70, 0.7 * sl), 6); }
    // disc
    ctx.save(); ctx.translate(RC.x, RC.y); ctx.scale(ent, ent);
    glow(ctx, 0, 0, 560, "#ff7ac8", 0.22 + 0.1 * f.kick);
    ctx.save(); ctx.rotate(A); ctx.drawImage(discArt(), -360, -360);
    // frames that landed leave a coloured arc in the groove
    for (let k = 0; k < NF; k++) { const tk = frameT(k); if (bt < tk) continue; const a0 = -PI / 2 - spinA(tk) + 0.0, rr0 = RR - 18 - k * 5.6; ctx.beginPath(); ctx.arc(0, 0, rr0, a0 - 0.28, a0 + 0.28); ctx.strokeStyle = V.hsl(330 + k * 24, 90, 66, 0.95); ctx.lineWidth = 4.5; ctx.lineCap = "round"; ctx.stroke(); const age = bt - tk; if (age < 0.5) { ctx.globalAlpha = 1 - age / 0.5; ctx.beginPath(); ctx.arc(0, 0, rr0, a0 - 0.28 - 0.9 * E.out3(age / 0.5), a0 + 0.28); ctx.strokeStyle = "#fff"; ctx.lineWidth = 9 * (1 - age / 0.5) + 3; ctx.stroke(); ctx.globalAlpha = 1; } }
    ctx.restore();
    // label with Pix's face
    circle(ctx, 0, 0, 112); ctx.fillStyle = "#ff5fa8"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
    ctx.save(); circle(ctx, 0, 0, 104); ctx.clip(); V.Pix.draw(ctx, { x: 0, y: 70, s: 0.56, t: f.t, mouth: f.a.vox * 1.4, hover: false, jets: false, tint: "#8b5cf6", eyes: bt > 1.9 ? "spark" : "happy" }); ctx.restore();
    circle(ctx, 0, 0, 10); ctx.fillStyle = "#0a0420"; ctx.fill();
    ctx.restore();
    // frames falling
    for (let k = 0; k < NF; k++) {
      const tk = frameT(k), t0 = tk - 0.85, u = (bt - t0) / 0.85; if (u < 0 || u > 1) continue;
      const y = lerp(-160, RC.y - RR + 10, E.in2(u)), x = RC.x + (k % 2 ? 1 : -1) * 260 * (1 - E.out2(u)) + 40 * sin(u * 6 + k), sc = lerp(1.45, 0.5, E.in2(u)), rot = (1 - u) * (rnd(k, 5) - 0.5) * 0.8;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc * (1 - 0.35 * E.in3(u))); filmFrame(ctx, k, 330 + k * 24); ctx.restore();
          }
    for (let k = 0; k < NF; k++) { const a = bt - frameT(k); if (a >= 0 && a < 0.45) { ring(ctx, RC.x, RC.y - RR + 12, a, V.hsl(330 + k * 24, 90, 70), 90, 8, 0.45); for (let q = 0; q < 6; q++) { const an = -PI / 2 + (q - 2.5) * 0.45, d = 30 + 110 * E.out3(a / 0.45); ctx.save(); ctx.globalAlpha *= 1 - a / 0.45; ctx.fillStyle = V.hsl(330 + k * 24, 90, 72); ctx.fillRect(RC.x + cos(an) * d - 4, RC.y - RR + 12 + sin(an) * d - 4, 8, 8); ctx.restore(); } } }
    // tonearm
    const arm = 0.2 * clamp(bt / 2.2), ax = 1560, ay = 230;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(0.62 + arm + 0.012 * f.kick * sin(T * 40)); ctx.globalAlpha *= clamp(bt / 0.4);
    circle(ctx, 0, 0, 44); fillStroke(ctx, "#cfc6ff", 6); line(ctx, 0, 0, 0, 340, INK, 22); line(ctx, 0, 0, 0, 340, "#e9e6ff", 11);
    rrect(ctx, -22, 330, 44, 74, 10, "#ff7ac8", 5); ctx.restore();
    // frame counter
    const n = 412 + floor(frameT(0) * 0 + 8 * bt + 36 * bt * bt * bt / 4);
    mono(ctx, "frame " + String(n).padStart(4, "0"), 90, 150, 56, "#ffd1ec");
    mono(ctx, "speed ×" + (1 + bt * 0.55 + bt * bt * 0.15).toFixed(2), 90, 214, 34, "#9fe7ff");
    // riser: white bloom and white-out
    const wb = E.in3(clamp((bt - 1.6) / 0.7));
    if (wb > 0) { const R = 80 + 1500 * wb, g = ctx.createRadialGradient(RC.x, RC.y, 0, RC.x, RC.y, R); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,240,250,0.95)"); g.addColorStop(1, "rgba(255,200,240,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (bt > 2.2) { ctx.save(); ctx.globalAlpha *= E.in2(clamp((bt - 2.2) / 0.18)); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
  const BARS = [bar0, bar1, bar2, bar3, bar4, bar5, bar6, bar7];

  /* ------------------------------------------------------------------ scene */
  V.register("bridge", {
    ownLyrics: true,
    transition: "iris",
    draw(ctx, f) {
      const T = f.t - S0, k = clamp(floor(T / BAR), 0, 7), bt = T - k * BAR;
      const tokAmt = k === 2 ? 0.25 : k >= 6 ? 0.3 : 1;
      night(ctx, f, T, tokAmt);
      // slow camera drift
      const cam = (k >= 6) ? 0 : 1, dx = cam * 14 * sin(T * 0.23), dy = cam * 9 * cos(T * 0.19), sc = 1 + cam * 0.008 * sin(T * 0.31);
      const dis = k >= 6 ? 0.2 : 0.55;
      if (k > 0 && bt < dis) {
        const u = bt / dis;
        ctx.save(); ctx.translate(W / 2 + dx, H / 2 + dy); ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2 - 18 * E.out2(u)); ctx.globalAlpha *= 1 - E.out2(u);
        BARS[k - 1](ctx, f, bt + BAR, T); ctx.restore();
      }
      {
        const u = clamp(bt / dis);
        ctx.save(); ctx.translate(W / 2 + dx, H / 2 + dy); const s2 = sc * (k > 0 ? 1 + 0.035 * (1 - E.out3(u)) : 1); ctx.scale(s2, s2); ctx.translate(-W / 2, -H / 2 + (k > 0 ? 22 * (1 - E.out3(u)) : 0));
        if (k > 0) ctx.globalAlpha *= E.out2(u);
        BARS[k](ctx, f, max(bt, 0), max(T, 0)); ctx.restore();
      }
      V.caption(ctx, f, { y: 985, pill: k === 7, size: 60 });
    },
  });
})();
