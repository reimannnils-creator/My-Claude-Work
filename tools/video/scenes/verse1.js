/* verse1 (9.6 - 28.8 s, rap) — DESIGN V2: quiet, technical, monochrome + one orange accent.
 * Eight bars, one dry visual idea per bar, hairline wireframes on graphite panels, the model as a small speaking V.Presence.
 *   0 empty directory listing + one-line prompt + ENTER      4 plan document scanned once + waveform with beat ticks
 *   1 lyrics, shot list, a freezing timer (-4 -> -31 C)      5 waveform cut into 13 scene cards, a cube balanced on its vertex
 *   2 crew: 0, contacts: 0, render farm: 0 (rack outline)    6 film strip with frame numbers, onion-skin plot
 *   3 calm and warm: breathing sine, gauges, +21 C           7 progress bar, checks, RUNNING CLEAN, build into pre
 * Every frame is a pure function of time.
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
  /** small tracked label (mono, upper case) */
  const lab = (ctx, s, x, y, color = C.dim, o = {}) => mono(ctx, s, x, y, o.size || 15, color, Object.assign({ spacing: 3 }, o));
  /** graphite panel with a hairline frame and an optional header strip */
  function panel(ctx, x, y, w, h, title, right) {
    rect(ctx, x, y, w, h, C.graphite, C.line);
    if (title != null) {
      ctx.fillStyle = C.steel; ctx.fillRect(x + 1, y + 1, w - 2, 42);
      hline(ctx, x, y + 43, x + w, y + 43, C.line);
      lab(ctx, title, x + 22, y + 28);
      if (right) lab(ctx, right, x + w - 22, y + 28, C.dim, { align: "right" });
    }
  }
  /** scale-snap entrance (ease-out, no bounce); always ctx.save(); returns 0..1 progress */
  function snap(ctx, cx, cy, bt, t0, d = 0.35, from = 0.94) {
    ctx.save();
    const k = bt < t0 ? 0 : E.out5(clamp((bt - t0) / d)), s = lerp(from, 1, k);
    ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
    ctx.globalAlpha *= clamp((bt - t0) / 0.12);
    return k;
  }
  function slide(ctx, dx, dy, bt, t0, d = 0.5) {
    ctx.save();
    const k = bt < t0 ? 0 : E.out5(clamp((bt - t0) / d));
    ctx.translate(dx * (1 - k), dy * (1 - k)); ctx.globalAlpha *= clamp((bt - t0) / 0.1);
    return k;
  }
  /** burst of small square points (not confetti), spawned `age` seconds ago */
  function pts(ctx, x, y, age, n = 18, R = 120, size = 4, accentEvery = 6) {
    if (age < 0 || age > 0.8) return;
    const k = E.out3(age / 0.8), al = 1 - age / 0.8;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU + rnd(i, 3) * 0.5, d = R * (0.4 + 0.6 * rnd(i, 4)) * k;
      ctx.fillStyle = A(i % accentEvery === 0 ? C.accent : C.paper, al);
      ctx.fillRect(x + cos(an) * d - size / 2, y + sin(an) * d - size / 2, size, size);
    }
  }
  function ring(ctx, x, y, age, R, col = C.paper, w = HW, dur = 0.6) {
    if (age < 0 || age > dur) return;
    const k = E.out3(age / dur);
    ctx.save(); ctx.globalAlpha *= (1 - age / dur) * 0.9; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, R * k, 0, TAU); ctx.stroke(); ctx.restore();
  }
  function tick(ctx, x, y, k, col = C.paper, lw = 2.5) { // animated check mark, k 0..1
    if (k <= 0) return;
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "square"; ctx.lineJoin = "miter";
    const p = [[-8, 0], [-2, 7], [10, -8]], k1 = clamp(k * 2), k2 = clamp(k * 2 - 1);
    ctx.beginPath(); ctx.moveTo(x + p[0][0], y + p[0][1]); ctx.lineTo(x + lerp(p[0][0], p[1][0], k1), y + lerp(p[0][1], p[1][1], k1));
    if (k2 > 0) ctx.lineTo(x + lerp(p[1][0], p[2][0], k2), y + lerp(p[1][1], p[2][1], k2));
    ctx.stroke(); ctx.restore();
  }
  /** per-bar header: tracked label + short rule */
  function head(ctx, bt, n, title) {
    const a = prog(bt, 0.05, 0.3);
    ctx.save(); ctx.globalAlpha *= a;
    lab(ctx, `${n}   ${title}`, 96, 126, C.mute);
    hline(ctx, 96, 140, 96 + 84 * a, 140, C.dim);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ presence */
  const PDEF = { x: 1500, y: 480, r: 120, spin: 0.6, halo: 0.5, glow: 0, energy: 0.3, rot: 0, count: 1, dot: 1, yaw: 0, pitch: 0.38, flat: 0 };
  function pblend(a, b, e) { const o = {}; for (const k in b) { o[k] = typeof b[k] === "number" && typeof a[k] === "number" ? a[k] + (b[k] - a[k]) * e : b[k]; } return o; }
  function presence(ctx, f, st, extra = {}) {
    ctx.save();
    if (st.rot) { ctx.translate(st.x, st.y); ctx.rotate(st.rot); ctx.translate(-st.x, -st.y); }
    V.Presence.draw(ctx, Object.assign({ t: f.t, speak: clamp(f.a.vox * 1.3) * (st.speakK ?? 1), kick: f.kick * (st.speakK ?? 1), accentFrac: 0.04 }, st, extra));
    ctx.restore();
  }

  /* -------------------------------------------------------------- background */
  function bgImg(name, pal) {
    return V.cache("p_v1_bg_" + name, 1920, 1080, (g) => {
      g.fillStyle = V.vgrad(g, 0, 1080, pal.bg0, pal.bg1); g.fillRect(0, 0, 1920, 1080);
      g.strokeStyle = A(C.paper, 0.035); g.lineWidth = 1; g.beginPath();
      for (let x = 96; x <= 1824; x += 192) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 1080); }
      for (let y = 108; y <= 1000; y += 192) { g.moveTo(0, y + 0.5); g.lineTo(1920, y + 0.5); }
      g.stroke();
      g.strokeStyle = A(C.paper, 0.16); g.beginPath();
      for (let x = 96; x <= 1824; x += 192) for (let y = 108; y <= 1000; y += 192) { g.moveTo(x - 6, y + 0.5); g.lineTo(x + 7, y + 0.5); g.moveTo(x + 0.5, y - 6); g.lineTo(x + 0.5, y + 7); }
      g.stroke();
    });
  }
  function drawBG(ctx, f, k, bt) {
    ctx.drawImage(bgImg("verse1", f.pal), 0, 0, 1920, 1080);
    // slow horizontal scan hairline
    const sy = 110 + ((f.t * 90) % 820); ctx.fillStyle = A(C.paper, 0.05); ctx.fillRect(0, sy, 1920, 1);
  }

  /* ------------------------------------------------------------ bar wipes */
  // flat ink curtain with a paper hairline on the leading edge and one accent bar on the trailing edge (cover 0.12 s, uncover 0.26 s)
  const WDIR = ["x+", "y+", "x-", "y-", "x+", "y+", "x-"];
  function barWipe(ctx, f) {
    const st = f.sec.t, j = Math.round(st / BAR);
    if (j < 1 || j > 7) return;
    const d = st - j * BAR;
    if (d < -0.13 || d > 0.3) return;
    const pin = E.in2(clamp((d + 0.13) / 0.13)), pout = E.out3(clamp(d / 0.3)), W = 1920, H = 1080, dir = WDIR[j - 1];
    const horiz = dir[0] === "x", S = horiz ? W : H, rev = dir[1] === "-";
    const lead = pin * S, trail = pout * S;
    if (lead - trail < 1) return;
    ctx.save();
    const X = (u) => (rev ? S - u : u);
    const a0 = X(trail), a1 = X(lead), lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    ctx.fillStyle = C.ink;
    if (horiz) ctx.fillRect(lo, 0, hi - lo, H); else ctx.fillRect(0, lo, W, hi - lo);
    ctx.fillStyle = C.paper; if (d < 0) { if (horiz) ctx.fillRect(a1 - (rev ? 0 : 1), 0, 1.5, H); else ctx.fillRect(0, a1 - (rev ? 0 : 1), W, 1.5); }
    if (d >= 0 && pout < 0.98) { ctx.fillStyle = C.accent; if (horiz) ctx.fillRect(a0 - (rev ? 0 : 6), 0, 6, H); else ctx.fillRect(0, a0 - (rev ? 0 : 6), W, 6); }
    ctx.restore();
  }

  /* ============================================================== BAR 0 */
  // Empty directory listing, one-line prompt typed, ENTER pressed.
  function bar0(ctx, f, bt, P) {
    const t = f.t;
    head(ctx, bt, "01 / 08", "DIRECTORY");
    let k = snap(ctx, 646, 405, bt, 0.12, 0.4);
    if (k > 0) {
      panel(ctx, 96, 170, 1100, 470, "~/MUSIC-VIDEO", "0 ITEMS");
      const L = [["$ ls -la", C.paper], ["total 0", C.mute], ["drwxr-xr-x   2 model   64 .", C.dim], ["drwxr-xr-x   9 model  288 ..", C.dim]];
      L.forEach(([s, c], i) => mono(ctx, V.typed(s, 0.3 + i * 0.13, 55, bt), 130, 250 + i * 40, 26, c));
      ctx.save(); ctx.setLineDash([8, 8]); ctx.lineDashOffset = -t * 14; rect(ctx, 130, 440, 1032, 170, null, A(C.paper, 0.35), 1.5, 2); ctx.restore();
      txt(ctx, "NO FILES", 646, 534, 36, C.mute, { align: "center", spacing: 12, weight: 700 });
      mono(ctx, "0 B  ·  0 ITEMS", 646, 576, 18, C.dim, { align: "center", spacing: 2 });
    }
    ctx.restore();
    // prompt line
    const px = 96, py = 690, pw = 1100, ph = 96, cmd = "make a music video", shown = V.typed(cmd, 0.6, 15, bt), enterT = 1.95, pressed = bt >= enterT;
    k = slide(ctx, 0, 140, bt, 0.3, 0.45);
    if (k > 0) {
      rect(ctx, px, py, pw, ph, C.graphite, pressed ? C.accent : C.line, pressed && bt < enterT + 0.5 ? 2 : HW);
      mono(ctx, ">", px + 34, py + 62, 38, C.mute);
      mono(ctx, shown, px + 76, py + 62, 38, C.paper);
      ctx.save(); ctx.font = `600 38px ${MONO}`; const mw = ctx.measureText(shown).width; ctx.restore();
      if (shown.length < cmd.length && bt > 0.6 || V.blink(t, 1.6)) { ctx.fillStyle = C.paper; ctx.fillRect(px + 80 + mw, py + 24, 20, 46); }
      // bracket under the text + label
      if (bt > 0.7) { const bw = (mw + 4) * prog(bt, 0.7, 1.9, E.out2), bx = px + 78; ctx.strokeStyle = A(C.dim, 0.9); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx, py + ph + 18); ctx.lineTo(bx, py + ph + 26); ctx.lineTo(bx + bw, py + ph + 26); ctx.lineTo(bx + bw, py + ph + 18); ctx.stroke(); }
      if (bt > 1.0) lab(ctx, "1 LINE", px + 78, py + ph + 56, C.dim);
      // enter key
      const kx = px + pw - 190, ky = py + 26, kd = pressed && bt < enterT + 0.14;
      rect(ctx, kx, ky, 150, 44, kd ? C.paper : null, kd ? C.paper : C.dim);
      mono(ctx, "ENTER ⏎", kx + 75, ky + 29, 17, kd ? C.ink : C.mute, { align: "center", spacing: 2 });
      if (pressed) { const a = bt - enterT; ctx.fillStyle = C.accent; ctx.fillRect(px, py + ph - 3, pw * E.out3(clamp(a / 0.3)), 3 * (1 - clamp((a - 0.3) / 0.4)));
        ring(ctx, kx + 75, ky + 22, a, 160, C.paper, 1.5, 0.55); pts(ctx, kx + 75, ky + 22, a, 20, 150, 4); }
    }
    ctx.restore();
    // model status
    k = snap(ctx, 1560, 640, bt, 0.5, 0.4);
    if (k > 0) { txt(ctx, "SONNET-5.5", 1560, 640, 22, C.mute, { align: "center", spacing: 8, weight: 700 }); lab(ctx, bt >= enterT ? "PROCESSING" : "AWAITING INPUT", 1560, 672, bt >= enterT ? C.paper : C.dim, { align: "center" }); }
    ctx.restore();
    if (bt >= enterT) { ctx.fillStyle = A(C.paper, 0.06 * clamp(1 - (bt - enterT) / 0.2)); ctx.fillRect(0, 0, 1920, 1080); }
    P();
  }
  function pr0(bt, f) { return { x: 1560, y: 400, r: 140, shape: "block", spin: 0.5, halo: 0.6, energy: 0.3 + 0.3 * prog(bt, 1.95, 2.2) }; }

  /* ============================================================== BAR 1 */
  // lyrics.md, shot list, a stopwatch that freezes (-4 -> -31 C)
  function dial(ctx, cx, cy, r, bt, t, frost) {
    ctx.save(); ctx.translate(cx, cy);
    circ(ctx, 0, 0, r, C.graphite, A(C.paper, 0.9));
    circ(ctx, 0, 0, r - 14, null, A(C.line, 1));
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU - PI / 2, big = i % 5 === 0, r1 = r - 14, r2 = r - (big ? 40 : 28); hline(ctx, cos(a) * r1, sin(a) * r1, cos(a) * r2, sin(a) * r2, big ? C.paper : C.dim, big ? 2 : 1.2); }
    // hand: steps every 0.3 s, slows down, then stops (frozen)
    const ticks = bt < 1.2 ? Math.floor(bt / 0.3) : bt < 2.0 ? 4 + Math.floor((bt - 1.2) / 0.6) : 6, frac = bt < 1.2 ? clamp((bt % 0.3) / 0.06) : 1;
    const ang = (ticks + E.out3(bt < 1.2 ? frac : 1) * (bt < 1.2 ? 1 : 0)) * (PI / 6) - PI / 2;
    hline(ctx, -cos(ang) * 26, -sin(ang) * 26, cos(ang) * (r - 34), sin(ang) * (r - 34), C.accent, 3);
    hline(ctx, 0, 0, 0, -(r - 70), C.paper, 3);
    circ(ctx, 0, 0, 7, C.ink, C.paper, 2);
    // frost: hairline crystals growing inwards from the rim
    const N = 40;
    ctx.strokeStyle = A(C.paper, 0.9); ctx.lineWidth = 1.2;
    for (let i = 0; i < N; i++) {
      const gr = clamp(frost * 1.6 - rnd(i, 1) * 0.6), L = (12 + 44 * rnd(i, 2)) * gr; if (L < 2) continue;
      const an = (i / N) * TAU, x0 = cos(an) * (r - 14), y0 = sin(an) * (r - 14), x1 = cos(an) * (r - 14 - L), y1 = sin(an) * (r - 14 - L);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      const bx = cos(an) * (r - 14 - L * 0.55), by = sin(an) * (r - 14 - L * 0.55), nx = -sin(an), ny = cos(an), bl = L * 0.32;
      ctx.moveTo(bx, by); ctx.lineTo(bx + (cos(an) * 0.6 + nx) * bl * -0.8 * -1, by + (sin(an) * 0.6 + ny) * bl * -0.8 * -1);
      ctx.moveTo(bx, by); ctx.lineTo(bx + (cos(an) * 0.6 - nx) * bl * -0.8 * -1, by + (sin(an) * 0.6 - ny) * bl * -0.8 * -1);
      ctx.stroke();
    }
    ctx.restore();
  }
  function bar1(ctx, f, bt, P) {
    const t = f.t;
    head(ctx, bt, "02 / 08", "LYRICS  ·  SHOT LIST  ·  TIMER");
    // lyrics
    let k = slide(ctx, -120, 0, bt, 0.0, 0.5);
    if (k > 0) {
      panel(ctx, 96, 170, 500, 640, "LYRICS.MD", "7 LINES");
      const ly = ["[verse 1]", "one line prompt", "in an empty folder", "lyrics, a shot list,", "clock getting colder", "no crew on call,", "no render farm"];
      ly.forEach((s, i) => {
        const y = 270 + i * 66; lab(ctx, String(i + 1).padStart(2, "0"), 122, y, C.dim, { size: 14 });
        mono(ctx, V.typed(s, 0.3 + i * 0.2, 30, bt), 170, y + 2, 26, i === 0 ? C.mute : C.paper);
        hline(ctx, 122, y + 24, 570, y + 24, C.line, 1, 0.6);
      });
      const act = Math.min(6, Math.floor((bt - 0.3) / 0.2)); if (act >= 0 && bt < 2.0) { ctx.fillStyle = C.paper; ctx.globalAlpha *= V.blink(t, 3); ctx.fillRect(170 + V.typed(ly[act], 0.3 + act * 0.2, 30, bt).length * 15.6 + 3, 270 + act * 66 - 20, 12, 28); }
    }
    ctx.restore();
    // shot list
    k = slide(ctx, 0, 90, bt, 0.2, 0.5);
    if (k > 0) {
      panel(ctx, 640, 170, 520, 640, "SHOT LIST", "7 SHOTS");
      const sl = [["WIDE", "Empty directory"], ["CLOSE", "Prompt line"], ["PAN", "Server rack"], ["TOP", "The plan"], ["ZOOM", "Waveform"], ["CUT", "13 scenes"], ["LOOP", "Every frame"]];
      let cur = -1;
      sl.forEach(([c, d], i) => {
        const y = 226 + i * 80, tk = 0.5 + i * 0.22, on = bt >= tk + 0.25, ra = prog(bt, tk, tk + 0.3);
        if (!on && cur < 0 && bt >= tk) cur = i;
        ctx.save(); ctx.globalAlpha *= ra;
        rect(ctx, 668, y + 18, 24, 24, null, on ? C.paper : C.dim, 1.5, 2);
        tick(ctx, 680, y + 31, prog(bt, tk + 0.25, tk + 0.45, E.out2), C.paper, 2.5);
        lab(ctx, c, 712, y + 18, C.dim, { size: 13 });
        txt(ctx, d, 712, y + 50, 28, on ? C.paper : C.mute, { weight: 600 });
        hline(ctx, 668, y + 74, 1132, y + 74, C.line, 1, 0.7);
        if (cur === i) { ctx.fillStyle = C.accent; ctx.fillRect(644, y + 6, 3, 62); }
        ctx.restore();
      });
    }
    ctx.restore();
    // timer that freezes
    const frost = clamp(0.05 + bt / 2.0);
    k = snap(ctx, 1480, 380, bt, 0.1, 0.5, 0.9);
    if (k > 0) {
      dial(ctx, 1480, 380, 150, bt, t, frost);
      const ticks = bt < 1.2 ? bt : bt < 2.0 ? 1.2 + (bt - 1.2) * 0.4 : 1.52, tm = 7.2 + ticks * 1.0;
      mono(ctx, "00:0" + tm.toFixed(1), 1480, 600, 34, bt >= 2.0 ? C.mute : C.paper, { align: "center" });
      const temp = -4 - 27.5 * E.out2(clamp(bt / 2.2));
      mono(ctx, (temp < 0 ? "−" : "+") + Math.abs(temp).toFixed(1) + " °C", 1480, 640, 24, C.dim, { align: "center" });
      lab(ctx, bt >= 2.0 ? "TIMER  HALTED" : "TIMER  RUNNING", 1480, 676, C.dim, { align: "center", size: 13 });
    }
    ctx.restore();
    P();
  }
  function pr1(bt, f) { return { x: 1480, y: 800, r: 72, shape: "sphere", spin: 0.15, halo: 0, energy: 0.15 }; }

  /* ============================================================== BAR 2 */
  // crew: 0, contacts: 0, render farm: 0 and a rack outline with nodes: 0
  function rack(ctx, cx, top, w, h, t, bt) {
    const x0 = cx - w / 2, n = 5, uh = (h - 30) / n;
    rect(ctx, x0, top, w, h, C.graphite, C.paper, 1.5, 2);
    for (let i = 0; i < n; i++) {
      const y = top + 15 + i * uh;
      rect(ctx, x0 + 14, y, w - 28, uh - 10, C.steel, C.line, 1, 2);
      for (let v = 0; v < 4; v++) hline(ctx, x0 + 30, y + 22 + v * 14, x0 + w * 0.48, y + 22 + v * 14, C.line, 1.5);
      for (let l = 0; l < 4; l++) rect(ctx, x0 + w - 110 + l * 20, y + (uh - 10) / 2 - 5, 10, 10, null, C.dim, 1, 0);
      rect(ctx, x0 + w * 0.55, y + 14, 46, uh - 38, null, C.line, 1, 0);
    }
  }
  function bar2(ctx, f, bt, P) {
    const t = f.t;
    head(ctx, bt, "03 / 08", "CREW  ·  CONTACTS  ·  RENDER FARM");
    const rows = [["CREW ON CALL", "on call", 0.0, 1.0], ["CONTACTS", "", 0.6, 1.0], ["RENDER FARM", "nodes online", 1.2, 1.0]];
    rows.forEach(([name, sub, t0], i) => {
      const y0 = 190 + i * 210, a = prog(bt, t0, t0 + 0.12), sc = 1 + 0.25 * (1 - prog(bt, t0, t0 + 0.3, E.out5));
      ctx.save(); ctx.globalAlpha *= a;
      txt(ctx, name, 96, y0 + 24, 22, C.mute, { spacing: 8, weight: 700 });
      ctx.save(); ctx.translate(96, y0 + 168); ctx.scale(sc, sc); txt(ctx, "0", 0, 0, 160, C.paper, { weight: 900 }); ctx.restore();
      if (i === 1) mono(ctx, "dialling" + ".".repeat(1 + Math.floor(bt * 4) % 3) + "  no answer", 250, y0 + 150, 22, C.dim);
      else mono(ctx, sub, 250, y0 + 150, 22, C.dim);
      hline(ctx, 96, y0 + 196, 96 + 704 * prog(bt, t0 + 0.05, t0 + 0.45, E.out3), y0 + 196, C.line);
      ctx.restore();
    });
    // rack outline
    let k = slide(ctx, 260, 0, bt, 0.95, 0.5);
    if (k > 0) {
      txt(ctx, "RENDER FARM", 1450, 150, 20, C.mute, { align: "center", spacing: 8, weight: 700 });
      rack(ctx, 1450, 175, 340, 640, t, bt);
      mono(ctx, "nodes: 0", 1450, 872, 34, C.paper, { align: "center" });
    }
    ctx.restore();
    // accent strike on the beat (bar beat 4)
    const xk = prog(bt, 1.8, 2.05, E.out2);
    if (xk > 0) {
      ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = 4; ctx.lineCap = "butt"; ctx.beginPath();
      ctx.moveTo(1280, 175); ctx.lineTo(lerp(1280, 1620, xk), lerp(175, 815, xk)); ctx.moveTo(1620, 175); ctx.lineTo(lerp(1620, 1280, xk), lerp(175, 815, xk)); ctx.stroke(); ctx.restore();
    }
    k = snap(ctx, 1000, 640, bt, 0.4, 0.4);
    if (k > 0) lab(ctx, "MODEL  ·  ALONE", 1000, 640, C.dim, { align: "center", size: 14 });
    ctx.restore();
    P();
  }
  function pr2(bt, f) { return { x: 1000, y: 440, r: 125, shape: "ring", spin: 0.4, halo: 0.4, energy: 0.2 }; }

  /* ============================================================== BAR 3 */
  // calm and warm: breathing sine, two gauges, temperature back to +21 C, warm glow behind the presence
  function gauge(ctx, x, y, w, label, k, col, val) {
    lab(ctx, label, x, y, C.mute, { size: 14 });
    rect(ctx, x + 130, y - 12, w - 130 - 80, 12, null, C.dim, 1, 0);
    ctx.fillStyle = col; ctx.fillRect(x + 132, y - 10, (w - 130 - 80 - 4) * k, 8);
    mono(ctx, val, x + w, y, 20, C.paper, { align: "right" });
  }
  function bar3(ctx, f, bt, P) {
    const t = f.t, cx = 960, cy = 430;
    head(ctx, bt, "04 / 08", "STATE  ·  NOMINAL");
    // warm glow (the one accent): a low, wide light behind the presence
    const wk = prog(bt, 0, 0.8, E.out3);
    V.glow(ctx, cx, cy, 480 * (0.6 + 0.4 * wk), C.accent, 0.16 * wk + 0.03 * f.pulse);
    // gauges
    let k = slide(ctx, -100, 0, bt, 0.15, 0.5);
    lab(ctx, "STATE", 96, 190, C.dim, { size: 13 });
    gauge(ctx, 96, 234, 520, "CALM", prog(bt, 0.5, 1.6, E.out2), C.paper, (0.98 * prog(bt, 0.5, 1.6, E.out2)).toFixed(2));
    gauge(ctx, 96, 290, 520, "WARM", prog(bt, 0.7, 1.8, E.out2), C.accent, (0.97 * prog(bt, 0.7, 1.8, E.out2)).toFixed(2));
    hline(ctx, 96, 320, 616, 320, C.line, 1, 0.6);
    ctx.restore();
    // temperature, back from the cold
    k = slide(ctx, 100, 0, bt, 0.25, 0.5);
    const temp = lerp(-31.5, 21.0, E.out3(clamp((bt - 0.3) / 1.1)));
    lab(ctx, "TEMPERATURE", 1824, 190, C.dim, { align: "right", size: 13 });
    mono(ctx, (temp < 0 ? "−" : "+") + Math.abs(temp).toFixed(1) + " °C", 1824, 268, 66, C.paper, { align: "right", weight: 700 });
    ctx.restore();
    // oscilloscope: slow breathing sine
    const sx0 = 96, sx1 = 1824, sy = 760, br = 0.62 + 0.38 * sin((t / BAR) * TAU), sa = prog(bt, 0.2, 0.9);
    ctx.save(); ctx.globalAlpha *= sa;
    hline(ctx, sx0, sy, sx1, sy, C.line, 1);
    for (let x = sx0; x <= sx1; x += 96) hline(ctx, x, sy - 6, x, sy + 6, C.line, 1);
    hline(ctx, sx0, sy - 70, sx1, sy - 70, A(C.line, 0.5), 1); hline(ctx, sx0, sy + 70, sx1, sy + 70, A(C.line, 0.5), 1);
    ctx.beginPath(); for (let x = sx0; x <= sx1; x += 6) { const y = sy + 56 * br * sin(x * 0.0072 - t * 2.6179); x === sx0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.strokeStyle = C.paper; ctx.lineWidth = 2; ctx.stroke();
    lab(ctx, "BREATH  0.42 HZ", sx0, sy + 112, C.dim, { size: 13 }); lab(ctx, "AMPLITUDE  " + (0.12 * br).toFixed(3), sx1, sy + 112, C.dim, { align: "right", size: 13 });
    ctx.restore();
    P();
  }
  function pr3(bt, f) { const b = sin((f.t / BAR) * TAU); return { x: 960, y: 430, r: 135 + 6 * b, shape: "sphere", spin: 0.35, halo: 0.9, glow: 0.8, energy: 0.12 }; }

  /* ============================================================== BAR 4 */
  let WAVE = null; // static waveform data derived from the audio features (deterministic)
  function waveData() {
    if (!WAVE) { WAVE = []; for (let i = 0; i < 96; i++) { const t = 19.2 + i * 0.1; WAVE.push(clamp(0.1 + 0.55 * V.av("rms", t) + 0.45 * V.av("drums", t) * V.av("vox", t), 0.08, 1)); } }
    return WAVE;
  }
  function waveBars(ctx, x0, w, cy, amp, xa, xb, col, lw = 3) {
    const W = waveData(), N = W.length, pitch = w / N; ctx.fillStyle = col;
    for (let i = Math.max(0, Math.floor((xa - x0) / pitch)); i < Math.min(N, Math.ceil((xb - x0) / pitch)); i++) { const h = W[i] * amp; ctx.fillRect(x0 + i * pitch + (pitch - lw) / 2, cy - h, lw, h * 2); }
  }
  const PLAN = [
    [["0:00", "INTRO", "boot, wake up"], ["0:09", "VERSE 1", "folder, prompt, plan"], ["0:28", "PRE", "effort, tokens"], ["0:38", "CHORUS", "think it, plan it"], ["0:57", "DROP", "hook chops"]],
    [["1:02", "VERSE 2", "light, vectors"], ["1:21", "PRE", "effort, tokens"], ["1:31", "CHORUS", "bigger show"], ["1:55", "VERSE 3", "four subagents"], ["2:14", "BRIDGE", "no hands"]],
  ];
  function bar4(ctx, f, bt, P) {
    const t = f.t;
    head(ctx, bt, "05 / 08", "PLAN  ·  WAVEFORM");
    // plan document (reveals top to bottom), scanned once by an accent line
    const px = 96, py = 160, pw = 1520, ph = 470, open = prog(bt, 0.05, 0.6, E.out3);
    ctx.save(); ctx.beginPath(); ctx.rect(px - 2, py - 2, pw + 4, (ph + 4) * open); ctx.clip();
    panel(ctx, px, py, pw, ph, "PLAN.MD", bt >= 1.25 ? "READ ×1" : "10 SECTIONS");
    const scanY = lerp(py + 70, py + ph - 30, prog(bt, 0.45, 1.2, E.inOut2));
    PLAN.forEach((col, ci) => col.forEach((r, i) => {
      const x = px + 34 + ci * 740, y = py + 116 + i * 68, read = scanY > y - 24;
      const c1 = read ? C.paper : C.dim;
      mono(ctx, r[0], x, y, 30, read ? C.paper : C.dim);
      txt(ctx, r[1], x + 124, y - 1, 25, c1, { spacing: 4, weight: 700 });
      mono(ctx, r[2], x + 320, y, 25, read ? C.mute : A(C.dim, 0.7));
      hline(ctx, x, y + 24, x + 690, y + 24, C.line, 1, 0.7);
      if (read) { ctx.fillStyle = C.paper; ctx.fillRect(x - 14, y - 16, 4, 4); }
    }));
    if (bt > 0.45 && bt < 1.3) { ctx.fillStyle = C.accent; ctx.fillRect(px, scanY, pw, 2); }
    ctx.restore();
    // waveform with beat ticks
    const wx = 96, wy = 660, ww = 1728, wh = 240;
    let k = slide(ctx, 0, 220, bt, 0.4, 0.5);
    panel(ctx, wx, wy, ww, wh, "SONG.WAV", "100 BPM  ·  16 BEATS");
    const x0 = wx + 40, w0 = ww - 80, cy = wy + 150;
    hline(ctx, x0, cy, x0 + w0, cy, A(C.line, 0.8), 1);
    waveBars(ctx, x0, w0, cy, 56, x0, x0 + w0, A(C.paper, 0.7), 3);
    const cnt = clamp(Math.floor((bt - 1.2) / 0.075) + 1, 0, 16);
    for (let i = 0; i < cnt; i++) {
      const bx = x0 + (i * 0.6 / 9.6) * w0, down = i % 4 === 0, latest = i === cnt - 1, age = bt - (1.2 + i * 0.075), h = down ? 100 : 66;
      const col = latest && bt < 2.35 ? C.accent : C.paper;
      hline(ctx, bx, cy - h * clamp(age / 0.08), bx, cy + h * 0.25 * clamp(age / 0.08), col, down ? 2 : 1.5);
      if (down) mono(ctx, String(1 + i / 4), bx + 8, cy - h - 4, 16, C.mute);
    }
    ctx.restore();
    P();
  }
  function pr4(bt, f) { return { x: 1720, y: 330, r: 95, shape: "plane", spin: 0.5, halo: 0.3, energy: 0.25, pitch: 0.55 }; }

  /* ============================================================== BAR 5 */
  // the waveform is cut into 13 scene cards; a cube stays balanced on its vertex
  const CARD = { w: 118, g: 14, y: 480, h: 250 };
  function cardX(j) { const tot = 13 * CARD.w + 12 * CARD.g, x0 = (1920 - tot) / 2; return x0 + j * (CARD.w + CARD.g); }
  function bar5(ctx, f, bt, P) {
    const t = f.t, tot = 13 * CARD.w + 12 * CARD.g, sx0 = (1920 - tot) / 2, cy = CARD.y + CARD.h / 2, slw = CARD.w + CARD.g;
    head(ctx, bt, "06 / 08", "SCENES  ·  13");
    // balance: fulcrum + hairline base
    const ka = prog(bt, 0.1, 0.5);
    ctx.save(); ctx.globalAlpha *= ka;
    hline(ctx, 800, 412, 1120, 412, C.line, 1);
    ctx.beginPath(); ctx.moveTo(960, 392); ctx.lineTo(944, 412); ctx.lineTo(976, 412); ctx.closePath(); ctx.strokeStyle = C.paper; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    // analysis playhead
    if (bt < 0.62) { const px = sx0 + tot * E.inOut2(bt / 0.6); hline(ctx, px, cy - 130, px, cy + 130, C.accent, 2); }
    // slices -> cards
    for (let j = 0; j < 13; j++) {
      const cutK = prog(bt, 0.6 + Math.max(0, j - 1) * 0.05, 0.6 + j * 0.05 + 0.15, E.out2);
      const open = prog(bt, 1.2 + j * 0.045, 1.2 + j * 0.045 + 0.35, E.out3);
      const x = sx0 + j * slw, hh = lerp(78, CARD.h / 2, open), gap = lerp(0, CARD.g, Math.max(open, cutK * 0.3));
      const xl = x + gap / 2, ww = CARD.w + CARD.g - gap;
      ctx.save(); ctx.beginPath(); ctx.rect(xl, cy - hh, ww, hh * 2); ctx.clip();
      if (open > 0) { ctx.fillStyle = C.graphite; ctx.fillRect(xl, cy - hh, ww, hh * 2); }
      waveBars(ctx, sx0, tot, cy, 66, xl, xl + ww, A(C.paper, 0.8), 3);
      ctx.restore();
      if (open > 0.02) {
        const on = Math.floor(f.beat * 2) % 13 === j && bt > 1.9;
        rect(ctx, xl, cy - hh, ww, hh * 2, null, on ? C.paper : C.line, 1.2, 0);
        ctx.save(); ctx.globalAlpha *= clamp(open * 1.6 - 0.4);
        lab(ctx, "SC " + String(j + 1).padStart(2, "0"), xl + 10, cy - hh + 26, C.mute, { size: 13, spacing: 2 });
        lab(ctx, "0:" + String(Math.floor(9 + j * 1.47)).padStart(2, "0"), xl + 10, cy + hh - 14, C.dim, { size: 12, spacing: 1 });
        if (on) { ctx.fillStyle = C.accent; ctx.fillRect(xl, cy - hh - 3, ww, 3); }
        ctx.restore();
      }
    }
    // cut flashes
    for (let i = 0; i < 12; i++) { const age = bt - (0.6 + i * 0.05); if (age < 0 || age > 0.22) continue; const x = sx0 + (i + 1) * slw; ctx.save(); ctx.globalAlpha = 1 - age / 0.22; hline(ctx, x + 40, cy - 140, x - 40, cy + 140, C.paper, 2); ctx.restore(); }
    const kc = prog(bt, 1.8, 2.1);
    if (kc > 0) { ctx.save(); ctx.globalAlpha *= kc; mono(ctx, "13 SCENES", 960, 790, 26, C.paper, { align: "center", spacing: 6 }); lab(ctx, "STABLE", 960, 826, C.dim, { align: "center" }); ctx.restore(); }
    P();
  }
  function pr5(bt, f) { const w = 0.05 * sin(f.t * 2.2); return { x: 960, y: 290, r: 98, shape: "cube", spin: 0, yaw: PI / 4, pitch: 0.6155, halo: 0, energy: 0.2, rot: w }; }

  /* ============================================================== BAR 6 */
  // film strip with frame numbers, frame counter, onion-skin plot
  const FP = 300;
  function bounceBall(tau) { // ball centre for time tau within the bar
    const hop = 0.6, k = Math.floor(tau / hop), u = tau / hop - k, g = 800, r = 36, hgt = 230;
    const x = 790 + (tau / 2.4) * 960, y = g - r - hgt * 4 * u * (1 - u);
    const d = Math.min(u, 1 - u), sq = 0.35 * Math.exp(-Math.pow(d / 0.06, 2));
    return { x, y: y + r * sq, sx: 1 + sq * 0.6, sy: 1 - sq };
  }
  function filmStrip(ctx, f, bt) {
    const steps = bt / 0.15, stepI = Math.floor(steps), stepF = steps - stepI;
    const scroll = (stepI + E.out3(clamp(stepF * 2.2))) * FP, base = 412;
    ctx.save(); ctx.translate(960, 232);
    ctx.fillStyle = C.ink; ctx.fillRect(-1000, -120, 2000, 240);
    hline(ctx, -1000, -120, 1000, -120, C.paper, 1.5, 0.8); hline(ctx, -1000, 120, 1000, 120, C.paper, 1.5, 0.8);
    const hp = 56, ho = scroll % hp;
    ctx.strokeStyle = A(C.dim, 0.9); ctx.lineWidth = 1;
    for (let x = -1000 - ho; x < 1000; x += hp) { ctx.strokeRect(x, -110, 26, 18); ctx.strokeRect(x, 92, 26, 18); }
    for (let i = -4; i <= 4; i++) {
      const n = stepI + i, fx = i * FP - (scroll - stepI * FP), fr = base + n, key = n % 4 === 0, u = (((n % 8) + 8) % 8) / 8;
      ctx.save(); ctx.translate(fx, 0);
      rect(ctx, -128, -78, 256, 156, C.graphite, null, 1, 0);
      ctx.save(); ctx.beginPath(); ctx.rect(-128, -78, 256, 156); ctx.clip();
      hline(ctx, -128, 48, 128, 48, C.line, 1);
      const bx = -90 + 180 * u, by = 48 - 16 - 92 * 4 * u * (1 - u);
      if (key) circ(ctx, bx, by, 14, C.paper, null); else circ(ctx, bx, by, 14, null, A(C.dim, 0.9), 1.5);
      ctx.restore();
      ctx.save(); if (!key) ctx.setLineDash([6, 6]); rect(ctx, -128, -78, 256, 156, null, key ? C.paper : A(C.dim, 0.8), key ? 1.5 : 1, 0); ctx.restore();
      lab(ctx, key ? "KEY" : "IN-BETWEEN", -118, -56, key ? C.paper : C.dim, { size: 12, spacing: 2 });
      mono(ctx, String(fr).padStart(4, "0"), 118, 68, 16, C.mute, { align: "right" });
      ctx.restore();
    }
    // gate bracket (the hot element)
    ctx.strokeStyle = C.accent; ctx.lineWidth = 2.5; ctx.beginPath();
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { ctx.moveTo(sx * 142, sy * 58); ctx.lineTo(sx * 142, sy * 92); ctx.lineTo(sx * 108, sy * 92); }
    ctx.stroke();
    ctx.restore();
    return { frame: base + stepI };
  }
  function bar6(ctx, f, bt, P) {
    const t = f.t;
    head(ctx, bt, "07 / 08", "FRAMES");
    let k = slide(ctx, 0, -300, bt, 0.0, 0.45);
    const info = filmStrip(ctx, f, bt);
    ctx.restore();
    // counter
    k = snap(ctx, 340, 520, bt, 0.15, 0.4);
    if (k > 0) {
      lab(ctx, "FRAME", 96, 436, C.dim);
      const tk = clamp(1 - ((bt / 0.15) % 1) * 2.5), ps = 1 + 0.06 * tk;
      ctx.save(); ctx.translate(96, 560); ctx.scale(ps, ps); mono(ctx, String(info.frame).padStart(4, "0"), 0, 0, 130, C.paper, { weight: 700 }); ctx.restore();
      lab(ctx, "24 FPS  ·  1/24 S", 96, 604, C.dim, { size: 14 });
      hline(ctx, 96, 454, 96 + 230, 454, C.line);
    }
    ctx.restore();
    // onion-skin plot
    k = slide(ctx, 260, 0, bt, 0.25, 0.5);
    const ax = 700, ay = 400, aw = 1124, ah = 500;
    panel(ctx, ax, ay, aw, ah, "ONION SKIN", "BEFORE ──  AFTER - - -");
    ctx.save(); V.rr(ctx, ax, ay, aw, ah, 3); ctx.clip();
    hline(ctx, ax, 800, ax + aw, 800, C.paper, 1.2, 0.8);
    ctx.save(); ctx.setLineDash([3, 9]); ctx.strokeStyle = A(C.dim, 0.9); ctx.lineWidth = 1.5; ctx.beginPath();
    for (let tau = 0; tau <= 2.4; tau += 0.02) { const b = bounceBall(tau); tau ? ctx.lineTo(b.x, b.y) : ctx.moveTo(b.x, b.y); } ctx.stroke(); ctx.restore();
    for (let h = 0; h < 4; h++) for (const u of [0, 0.5]) { const tau = (h + u) * 0.6; if (tau > 2.4) continue; const b = bounceBall(tau); ctx.save(); ctx.setLineDash([5, 5]); circ(ctx, b.x, b.y, 36, null, A(C.paper, 0.45), 1); ctx.restore(); if (u === 0.5) lab(ctx, "KEY", b.x, b.y - 52, C.dim, { align: "center", size: 12 }); }
    for (let j = 7; j >= 1; j--) { const tt = bt - j * 0.06; if (tt < 0) continue; const b = bounceBall(tt); ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.sx, b.sy); circ(ctx, 0, 0, 36, null, A(C.paper, 0.5 * (1 - j / 8)), 1.5); ctx.restore(); }
    for (let j = 1; j <= 4; j++) { const tt = bt + j * 0.06; if (tt > 2.4) break; const b = bounceBall(tt); ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.sx, b.sy); ctx.setLineDash([5, 5]); circ(ctx, 0, 0, 36, null, A(C.paper, 0.4 * (1 - j / 5)), 1.5); ctx.restore(); }
    const b = bounceBall(bt);
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.sx, b.sy); circ(ctx, 0, 0, 36, C.paper, null); ctx.restore();
    for (let i = 0; i <= 58; i++) { const x = ax + 40 + (i / 58) * (aw - 80), big = i % 6 === 0; hline(ctx, x, 838, x, 838 + (big ? 22 : 10), big ? C.mute : C.line, big ? 1.5 : 1); }
    const mx = ax + 40 + (bt / 2.4) * (aw - 80); ctx.fillStyle = C.paper; ctx.beginPath(); ctx.moveTo(mx, 834); ctx.lineTo(mx - 8, 820); ctx.lineTo(mx + 8, 820); ctx.closePath(); ctx.fill();
    ctx.restore(); ctx.restore();
    P();
  }
  function pr6(bt, f) { return { x: 250, y: 790, r: 92, shape: "pixels", flat: 1, spin: 0, halo: 0, energy: 0.02, dot: 1.0, speakK: 0.35 }; }

  /* ============================================================== BAR 7 */
  const CHECKS = ["audio", "lyrics", "scenes", "frames", "sync", "colour", "pixels", "render"];
  function bar7(ctx, f, bt, P) {
    const t = f.t;
    const p = prog(bt, 0.12, 1.45, E.inOut2), done = bt >= 1.5;
    head(ctx, bt, "08 / 08", "BUILD");
    mono(ctx, V.typed("sonnet-5.5 > build --effort extra-high", 0.1, 38, bt), 96, 196, 22, C.dim);
    // big percentage + status
    let k = snap(ctx, 96, 340, bt, 0.0, 0.4);
    mono(ctx, String(Math.round(p * 100)).padStart(2, "0") + "%", 96, 330, 150, C.paper, { weight: 700 });
    ctx.restore();
    const stK = done ? 1 + 0.08 * Math.max(0, 1 - (bt - 1.5) / 0.2) : 1;
    ctx.save(); ctx.translate(1824, 330); ctx.scale(stK, stK);
    txt(ctx, done ? "RUNNING CLEAN" : "RENDERING", 0, 0, 52, done ? C.paper : C.mute, { align: "right", spacing: 8, weight: 800 }); ctx.restore();
    // progress line (accent fill)
    const bx = 96, by = 372, bw = 1728;
    rect(ctx, bx, by, bw, 16, null, C.line, 1.5, 0);
    ctx.fillStyle = C.accent; ctx.fillRect(bx + 2, by + 2, (bw - 4) * p, 12);
    if (p > 0.01 && p < 1) { ctx.fillStyle = C.paper; ctx.fillRect(bx + 2 + (bw - 4) * p - 2, by - 8, 2, 32); }
    // checks
    CHECKS.forEach((name, i) => {
      const y = 428 + i * 58, tin = 0.12 + i * 0.05, tc = 0.3 + i * 0.16, ck = bt >= tc;
      k = slide(ctx, -60, 0, bt, tin, 0.4);
      hline(ctx, 96, y + 40, 880, y + 40, C.line, 1, 0.8);
      rect(ctx, 96, y + 6, 26, 26, ck ? C.paper : null, ck ? C.paper : C.dim, 1.5, 2);
      tick(ctx, 109, y + 20, prog(bt, tc, tc + 0.2, E.out2), C.ink, 2.5);
      mono(ctx, name, 146, y + 29, 28, ck ? C.paper : C.dim);
      mono(ctx, ck ? "OK" : "...", 880, y + 28, 18, ck ? C.mute : C.dim, { align: "right" });
      ctx.restore();
      if (ck) pts(ctx, 109, y + 19, bt - tc, 8, 40, 3, 8);
    });
    P();
    if (done) { const a = bt - 1.5; ring(ctx, 1400, 650, a, 300, C.paper, 1.5, 0.6); ring(ctx, 1400, 650, a - 0.12, 420, C.accent, 1.5, 0.6); }
    // build into the pre-chorus: hairline speed lines + white edge
    const bu = prog(bt, 1.7, 2.4, E.in2);
    if (bu > 0) {
      for (let i = 0; i < 26; i++) { const y = 150 + rnd(i, 1) * 760, sp = 2200 + 3000 * rnd(i, 2), len = 140 + 420 * rnd(i, 3), x = ((f.t * sp + rnd(i, 4) * 2600) % 2600) - 400; ctx.fillStyle = A(C.paper, (0.12 + 0.3 * rnd(i, 5)) * bu); ctx.fillRect(x, y, len, 1.5); }
      const wv = V.cache("p_v1_whitevig", 1920, 1080, (g) => { const gr = g.createRadialGradient(960, 540, 500, 960, 540, 1150); gr.addColorStop(0, A(C.paper, 0)); gr.addColorStop(1, A(C.paper, 1)); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080); });
      ctx.globalAlpha = 0.5 * bu; ctx.drawImage(wv, 0, 0, 1920, 1080); ctx.globalAlpha = 1;
    }
  }
  function pr7(bt, f) { return { x: 1400, y: 650, r: 130, shape: "torus", spin: 0.8, halo: 0.8, glow: 0.4, energy: 0.3 + 0.3 * prog(bt, 1.5, 2.4) }; }

  /* ============================================================ dispatcher */
  const BARS = [
    { draw: bar0, ps: pr0 }, { draw: bar1, ps: pr1 }, { draw: bar2, ps: pr2 }, { draw: bar3, ps: pr3 },
    { draw: bar4, ps: pr4 }, { draw: bar5, ps: pr5 }, { draw: bar6, ps: pr6 }, { draw: bar7, ps: pr7 },
  ];

  function draw(ctx, f) {
    const st = Math.max(0, f.sec.t), k = clamp(Math.floor(st / BAR), 0, 7), bt = st - k * BAR;
    const push = 1 + 0.02 * (bt / BAR) + 0.035 * (1 - E.out5(clamp(bt / 0.35))) * (k > 0 ? 1 : 0.3) + 0.006 * f.pulse + 0.006 * f.kick;
    ctx.save(); ctx.translate(960 + (k % 2 ? 1 : -1) * 10 * (bt / BAR - 0.5), 540); ctx.scale(push, push); ctx.translate(-960, -540);
    drawBG(ctx, f, k, bt);
    const B = BARS[k], cur = Object.assign({}, PDEF, B.ps(bt, f));
    let state = cur, extra = {};
    if (k > 0) {
      const prev = Object.assign({}, PDEF, BARS[k - 1].ps(BAR, f)), e = E.out5(clamp(bt / 0.55));
      state = pblend(prev, cur, e);
      if (prev.shape !== cur.shape) { state.shape = prev.shape; extra = { to: cur.shape, k: clamp(bt / 0.7), stagger: 0.55 }; }
      if (prev.flat !== cur.flat) state.flat = e > 0.5 ? cur.flat : prev.flat;
    }
    B.draw(ctx, f, bt, () => presence(ctx, f, state, extra));
    ctx.restore();
    barWipe(ctx, f);
  }

  V.register("verse1", { draw });
})();
