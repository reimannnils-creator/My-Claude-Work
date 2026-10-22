/* verse2 (62.4 - 81.6 s): "Scene 2: light, vectors, gradients, layers fold".
 * Generative motion graphics in aurora teal / violet / pink on deep indigo. One idea per bar (2.4 s):
 *  0 clapperboard + pulse of light   1 bezier vectors   2 bass gradients   3 folding layers
 *  4 frame grid + magnifier          5 glitch bug fixed 6 loop run 2/3      7 effort dial + shades Pix
 * Pure function of time. All helpers live in this IIFE.
 */
(function () {
  const V = window.V;
  const { clamp, lerp, smooth, ease: E } = V;
  const PI = Math.PI, TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  const W = 1920, H = 1080;
  const T0 = 62.4, BAR = 2.4, BEAT = 0.6;
  const OUT = "#12163a";
  const MONO = V.MONO;
  const K = {
    ink: "#0b0f24", out: OUT, navy: "#10153a", cream: "#fff4e0", white: "#ffffff",
    teal: "#19e3c4", mint: "#35f0a4", cyan: "#27e1ff", blue: "#3b82ff",
    violet: "#8b5cf6", violet2: "#a78bfa", pink: "#ff7ac8", magenta: "#ff3ea5",
    yellow: "#ffd23f", orange: "#ff9f1c", red: "#ff4d4d", lime: "#9dff3c",
  };
  const rgba = V.rgba;
  const rnd = V.rand;

  /* ------------------------------------------------------------ utilities */
  const ramp = (x, a, b, e = E.out3) => e(clamp((x - a) / (b - a)));
  const pop = (x, t0, d = 0.42) => E.outBack(clamp((x - t0) / d));
  /** keyframes: keys = [[t, v, ease?], ...]; the ease belongs to the segment that ENDS at the key. */
  function kf(x, keys) {
    if (x <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (x <= keys[i][0]) {
        const a = keys[i - 1], b = keys[i], e = b[2] || E.inOut2;
        return lerp(a[1], b[1], e(clamp((x - a[0]) / (b[0] - a[0]))));
      }
    }
    return keys[keys.length - 1][1];
  }
  function tx(ctx, s, x, y, size, color, o) {
    V.text(ctx, s, x, y, Object.assign({ size, color: color || "#fff" }, o || {}));
  }
  function mono(ctx, s, x, y, size, color, o) {
    V.text(ctx, s, x, y, Object.assign({ size, color: color || "#fff", font: MONO, weight: 700 }, o || {}));
  }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
  function line(ctx, x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
  function sparkle(ctx, x, y, r, color, a) { // 4-point star
    ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = color; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.16 : r, an = (i * PI) / 4 - PI / 2; ctx.lineTo(x + cos(an) * rr, y + sin(an) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function additive(ctx, fn) { ctx.save(); ctx.globalCompositeOperation = ADD; fn(); ctx.restore(); }
  /** ages (s) of the kicks within the last `win` seconds before t */
  function kickAges(t, win) {
    const ks = V.kicks, out = [];
    let lo = 0, hi = ks.length - 1, r = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (ks[m] <= t) { r = m; lo = m + 1; } else hi = m - 1; }
    for (let i = r; i >= 0 && t - ks[i] <= win; i--) out.push({ age: t - ks[i], i });
    return out;
  }
  const lineById = (id) => V.lines.find((l) => l.id === id);
  /** time (relative to bar start) of word j of the lyric line of bar b */
  function wordLt(b, j) {
    const l = lineById("v2_" + (b + 1)); if (!l) return 0;
    return l.words[Math.min(j, l.words.length - 1)].t0 - (T0 + b * BAR);
  }
  const bassOf = (f) => clamp((f.a.low - 0.22) * 1.35);

  /* ------------------------------------------------- cheap soft-light layers
   * Full-screen soft glows are expensive in software, so soft light is drawn into 640x360 scratch canvases
   * (1/9 of the pixels) and blitted once with nearest-neighbour scaling. Layer A is the opaque backdrop
   * (indigo gradient, aurora, bokeh, glows behind props); layer B is additive light in front of everything
   * (flares, beams, halos); only its dirty rectangle is blitted. NOTE: "plus-lighter" is cheaper but does not
   * saturate correctly in this Chromium (it wraps/replaces over bright pixels), so plain "lighter" is used. */
  const LS = 1 / 3, ADD = "lighter", AM = "source-over";
  function lowBase() { // indigo gradient with a violet horizon glow, baked once (640x360)
    return V.cache("v2lowbase", 640, 360, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 360);
      gr.addColorStop(0, "#050827"); gr.addColorStop(0.55, "#0b1646"); gr.addColorStop(1, "#112f66");
      g.fillStyle = gr; g.fillRect(0, 0, 640, 360);
      g.setTransform(LS, 0, 0, LS, 0, 0); V.glow(g, 960, 1040, 1000, K.violet, 0.28, "source-over");
    });
  }
  function lightCtx(key, opaque) {
    const c = V.cache("v2light_" + key, 640, 360, () => {});
    const g = c.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, 640, 360);
    if (opaque) g.drawImage(lowBase(), 0, 0);
    g.setTransform(LS, 0, 0, LS, 0, 0); g.globalCompositeOperation = opaque ? AM : ADD;
    g._cv = c; return g;
  }
  function blitA(ctx, g) {
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(g._cv, 0, 0, W, H); ctx.restore();
  }
  function blitB(ctx, g, rects) { // rects = list of [x0, y0, x1, y1] dirty rectangles in design units (blitted as their union)
    ctx.save(); ctx.beginPath();
    for (const r of rects) {
      const x0 = Math.max(0, Math.floor(r[0] / 3) * 3), y0 = Math.max(0, Math.floor(r[1] / 3) * 3), x1 = Math.min(W, Math.ceil(r[2] / 3) * 3), y1 = Math.min(H, Math.ceil(r[3] / 3) * 3);
      if (x1 > x0 && y1 > y0) ctx.rect(x0, y0, x1 - x0, y1 - y0);
    }
    ctx.clip(); ctx.globalCompositeOperation = ADD; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g._cv, 0, 0, W, H); ctx.restore();
  }

  /* ----------------------------------------------------------- backdrop */
  function raySprite(col) {
    return V.cache("v2ray" + col, 4, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.4, rgba(col, 0.16)); gr.addColorStop(0.7, rgba(col, 0.8)); gr.addColorStop(0.82, rgba(col, 0.55)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }
  // curtains: periodic over a 3840 design-px sheet (integer wave numbers), drawn once, then slid around every frame
  const CURT = [
    { col: K.teal, y: 560, amp: 80, h: 470, k1: 3, k2: 7, k3: 4, k4: 5, ph: 0.0, a: 0.62, sp: 7.0, bob: 7 },
    { col: K.violet, y: 470, amp: 100, h: 430, k1: 4, k2: 5, k3: 3, k4: 7, ph: 2.0, a: 0.66, sp: -5.0, bob: 9 },
    { col: K.pink, y: 640, amp: 70, h: 330, k1: 5, k2: 9, k3: 3, k4: 4, ph: 4.1, a: 0.36, sp: 9.5, bob: 6 },
  ];
  const SHW = 1280 + 20; // sheet width in low-res px (period 1280)
  function auroraSheet(c) {
    return V.cache("v2aur" + c, SHW, 340, (g) => {
      const o = CURT[c], spr = raySprite(o.col), P = 3840;
      g.scale(LS, LS); g.globalCompositeOperation = ADD;
      for (let x = 0; x < SHW * 3; x += 12) {
        const u = x / P;
        const yb = o.y + o.amp * sin(u * o.k1 * TAU + o.ph) + o.amp * 0.5 * sin(u * o.k2 * TAU + o.ph * 2) - 20;
        const hh = o.h * (0.62 + 0.38 * sin(u * o.k3 * TAU + o.ph * 3));
        g.globalAlpha = clamp(o.a * (0.45 + 0.55 * sin(u * o.k4 * TAU + o.ph)));
        g.drawImage(spr, 1, 0, 2, 256, x, yb - hh, 12, hh);
      }
    });
  }
  /** per-bar weights of the curtains (teal, violet, pink): the palette drifts with the story */
  const MOOD = [[1, 0.5, 0.2], [0.7, 1, 0.4], [0.4, 0.8, 1], [0.6, 1, 0.7], [1, 0.6, 0.3], [0.5, 0.7, 0.9], [0.9, 0.9, 0.5], [0.8, 0.9, 1]];
  function mood(st) {
    const x = clamp(st / BAR - 0.5, 0, 6.999), i = Math.floor(x), k = smooth(0, 1, x - i);
    return [0, 1, 2].map((c) => lerp(MOOD[i][c], MOOD[i + 1][c], k));
  }

  /** aurora, bokeh and horizon glow into light layer A */
  function backdropLight(g, f, st) {
    const t = f.t, low = bassOf(f), mw = mood(st);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    const NS = 32, SWd = 20;
    for (let c = 0; c < 3; c++) {
      const o = CURT[c], sh = auroraSheet(c);
      const react = low * (c === 0 ? 1 : 0.6) + 0.15 * f.kick;
      const drift = Math.floor((((t * o.sp) % 1280) + 1280) % 1280);
      for (let i = 0; i < NS; i++) {
        const sx = (drift + i * SWd) % 1280;
        const dy = Math.round(o.bob * sin(i * 0.22 + t * (0.7 + c * 0.2) + o.ph) - 14 * react) + 8;
        g.globalAlpha = clamp(mw[c] * (0.62 + 0.55 * react) * (0.85 + 0.15 * sin(i * 0.4 + t * 1.1 + c)));
        g.drawImage(sh, sx, 0, SWd, 340, i * SWd, dy, SWd, 340);
      }
    }
    g.restore(); g.globalAlpha = 1;
    for (let i = 0; i < 12; i++) {
      const sp = 10 + rnd(i, 5) * 22, r = 50 + rnd(i, 6) * 130;
      const x = (((rnd(i, 7) * (W + 300) + t * sp * (i % 2 ? 1 : -0.6)) % (W + 300)) + (W + 300)) % (W + 300) - 150;
      const y = ((((rnd(i, 8) * (H + 300) - t * sp * 0.7) % (H + 300)) + (H + 300)) % (H + 300)) - 150;
      V.glow(g, x, y, r * (1 + 0.1 * low), [K.teal, K.violet, K.pink][i % 3], 0.1 + 0.06 * (0.5 + 0.5 * sin(t + i)) + 0.05 * low, AM);
    }
  }
  /** crisp stars on top of the aurora */
  function backdropStars(ctx, f) {
    const t = f.t;
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 90; i++) {
      const z = 0.3 + rnd(i, 3) * 0.7;
      const x = (((rnd(i, 1) * W - t * 5 * z) % W) + W) % W, y = rnd(i, 2) * H * 0.82;
      const tw = 0.45 + 0.55 * sin(t * (1.5 + rnd(i, 4) * 3) + i);
      ctx.globalAlpha = 0.22 * z * tw + 0.1; const s = z * 2.4;
      ctx.fillRect(x, y, s, s);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 44; i++) { // rising dust motes, glow a little on the kicks
      const z = 0.4 + rnd(i + 50, 3) * 0.6, per = 14 + 10 * rnd(i + 50, 4);
      const ph = ((t / per + rnd(i + 50, 1)) % 1 + 1) % 1, x = rnd(i + 50, 2) * W + 30 * sin(t * 0.5 + i), y = H * 1.05 - ph * H * 1.15;
      ctx.globalAlpha = (0.25 + 0.45 * f.kick) * z * Math.min(1, ph * 6, (1 - ph) * 6);
      ctx.fillStyle = [K.cyan, K.pink, "#ffffff", K.mint][i % 4]; circle(ctx, x, y, 1.4 + 2.2 * z); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 9; i++) {
      const x = rnd(i + 200, 1) * W, y = rnd(i + 200, 2) * H * 0.7, ph = rnd(i + 200, 3) * TAU;
      const a = 0.5 + 0.5 * sin(t * 1.9 + ph);
      sparkle(ctx, x, y, 8 + 8 * a, "#ffffff", 0.35 + 0.4 * a);
    }
  }

  /* ------------------------------------------------------------- Pix plan */
  const PIX_HOME = { x: 1700, y: 800, s: 0.6 };
  /** keyframed position over section time: [st, x, y, s, ease] */
  const PIX_KEYS = [
    [0, 1700, 800, 0.6], [9.6, 1700, 800, 0.6, E.lin],
    [9.6 + 0.55, 1330, 780, 0.62, E.inOut2], [9.6 + 1.25, 1330, 780, 0.62, E.inOut2], [9.6 + 1.95, 860, 780, 0.62, E.inOut2], [9.6 + 2.4, 860, 780, 0.62, E.inOut2],
    [12.0 + 0.5, 1700, 800, 0.6, E.inOut2], [16.8, 1700, 800, 0.6, E.lin],
    [16.8 + 0.5, 1330, 665, 1.1, E.outBack], [19.28, 1330, 665, 1.14, E.lin],
  ];
  function pixXY(st) {
    const x = kf(st, PIX_KEYS.map((k) => [k[0], k[1], k[4]])), y = kf(st, PIX_KEYS.map((k) => [k[0], k[2], k[4]])), s = kf(st, PIX_KEYS.map((k) => [k[0], k[3], k[4]]));
    return { x, y, s };
  }
  function pixPlan(f, st, bar, lt) {
    const t = f.t, kick = f.kick, pulse = f.pulse;
    const o = { t, mouth: f.a.vox * 1.4, smile: 0.7, squash: 0.045 * kick, bars: null };
    o.bars = [f.spec[1], f.spec[3], f.spec[6], f.spec[10], f.spec[15]].map((v) => clamp(v * 1.2));
    const pos = pixXY(st), pos2 = pixXY(st + 0.05), vx = (pos2.x - pos.x) / 0.05;
    o.rot = sin(t * 1.9) * 0.035 + clamp(vx * 0.00018, -0.22, 0.22);
    // rap gestures: arms pump on the beats
    const pump = 0.5 + 0.5 * sin(PI * (f.beat * 2 - 0.5));
    o.armL = 24 + 30 * pump; o.armR = 30 + 38 * pulse;
    o.look = [-0.7, -0.15];
    o.pulse = pulse;
    if (bar === 3) { o.eyes = "focus"; o.armR = 100 + 10 * pulse; o.elbowR = 20; }
    if (bar === 4) {
      o.eyes = lt > 2.3 ? "spark" : "wide"; o.armL = 118 + 8 * sin(t * 3); o.elbowL = 30; o.look = [-0.8, -0.5]; o.armR = 30;
      if (lt < 1.1 || lt > 2.5) { o.armL = 24 + 30 * pump; o.elbowL = 14; }
    }
    if (bar === 5) {
      o.eyes = lt < 0.5 ? "cursor" : lt < 1.55 ? "wide" : "happy"; o.look = [-0.8, -0.3];
      if (lt > 1.0 && lt < 1.21) { o.armR = lerp(30, 165, E.out2((lt - 1.0) / 0.21)); o.elbowR = 30; }
      else if (lt >= 1.21 && lt < 1.6) { o.armR = lerp(165, 40, E.out3((lt - 1.21) / 0.25)); o.elbowR = 10; }
    }
    if (bar === 6) {
      const sw = 1.8 + 1.5 * runIdx(lt), ph = t * sw * 2;
      o.legs = "dance"; o.eyes = "happy"; o.look = [-0.5, -0.2]; o.armL = 100 + 60 * sin(ph); o.armR = 100 - 60 * sin(ph); o.elbowL = 20; o.elbowR = 20;
      o.rot = sin(ph * 0.5) * 0.09;
    }
    if (bar === 7) {
      o.look = [0.1, -0.1]; o.smile = 1; o.eyes = "cursor";
      o.armR = 150 + 8 * sin(t * 4); o.elbowR = 8; o.armL = 55; o.elbowL = -95;
      o.rot = -0.05 + sin(t * 1.9) * 0.02; o.acc = { shades: true };
      const k = ramp(lt, 1.5, 2.3, E.in2); o.squash += 0.03 * k * sin(t * 40); o.glow = 1;
    }
    return { o, x: pos.x, y: pos.y, s: pos.s };
  }

  /* ---------------------------------------------------------------- BAR 0 */
  function clapAngle(lt) {
    return kf(lt, [
      [-0.2, -0.62], [0.0, -0.62], [0.06, 0, E.in2], [0.12, -0.12, E.out2], [0.2, 0, E.in2],
      [0.34, 0], [0.74, -0.78, E.out3], [0.9, 0, E.in3], [0.97, -0.13, E.out2], [1.06, 0, E.in2],
      [1.62, 0], [1.72, -1.05, E.out3], [2.4, -0.9, E.inOut2],
    ]);
  }
  function stripes(ctx, x, y, w, h, c0, c1, n, sk, off) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = c0; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = c1; const sw = w / n;
    for (let i = -1; i < n + 1; i += 2) {
      const xx = x + i * sw + (off || 0);
      ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx + sw, y); ctx.lineTo(xx + sw - sk, y + h); ctx.lineTo(xx - sk, y + h); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function clapboard(ctx, f, lt) {
    const BW = 660, BH = 400, ang = clapAngle(lt);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
    V.rr(ctx, 0, 0, BW, BH, 22); ctx.fillStyle = "#171c58"; ctx.fill();
    ctx.restore();
    const bg = ctx.createLinearGradient(0, 0, 0, BH); bg.addColorStop(0, "#252d82"); bg.addColorStop(1, "#121648");
    V.rr(ctx, 0, 0, BW, BH, 22); ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = OUT; ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(K.teal, 0.85); V.rr(ctx, 5, 5, BW - 10, BH - 10, 18); ctx.stroke();
    // fixed stick
    ctx.save(); V.rr(ctx, 0, 0, BW, 62, 22); ctx.clip();
    stripes(ctx, 0, 0, BW, 62, K.cream, OUT, 9, 22, 0);
    ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = OUT; V.rr(ctx, 0, 0, BW, 62, 16); ctx.stroke();
    // chalk fields
    const ch = "rgba(255,244,224,0.9)", dim = "rgba(255,244,224,0.6)";
    ctx.strokeStyle = "rgba(255,244,224,0.55)"; ctx.lineWidth = 3;
    line(ctx, 24, 150, BW - 24, 150); ctx.stroke();
    line(ctx, 24, 262, BW - 24, 262); ctx.stroke();
    line(ctx, 24, 332, BW - 24, 332); ctx.stroke();
    line(ctx, 232, 150, 232, 262); ctx.stroke(); line(ctx, 440, 150, 440, 262); ctx.stroke();
    mono(ctx, "PROD.", 30, 106, 22, dim);
    mono(ctx, "LET THE MODEL PLAY", 130, 108, 33, ch);
    mono(ctx, "SCENE", 30, 184, 22, dim);
    mono(ctx, "01", 30, 245, 70, K.mint);
    mono(ctx, "TAKE", 246, 184, 22, dim);
    mono(ctx, "01", 246, 245, 70, K.pink);
    mono(ctx, "ROLL", 454, 184, 22, dim);
    mono(ctx, "A", 454, 245, 70, K.violet2);
    mono(ctx, "DIR.", 30, 306, 22, dim);
    mono(ctx, "SONNET 5.5", 100, 308, 34, ch);
    mono(ctx, "CAM. CANVAS 2D", 30, 372, 26, "rgba(255,244,224,0.7)");
    mono(ctx, "30 FPS", BW - 30, 372, 26, "rgba(255,244,224,0.7)", { align: "right" });
    // moving clapper arm (hinge at 0,-6)
    ctx.save(); ctx.translate(0, -6); ctx.rotate(ang);
    ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
    V.rr(ctx, 0, -62, BW, 62, 16); ctx.fillStyle = "#fff"; ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.save(); V.rr(ctx, 0, -62, BW, 62, 16); ctx.clip();
    stripes(ctx, 0, -62, BW, 62, K.cream, OUT, 9, 22, 36);
    ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = OUT; V.rr(ctx, 0, -62, BW, 62, 16); ctx.stroke();
    ctx.fillStyle = K.yellow; circle(ctx, 22, -31, 11); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  const B0 = { x: 840, y: 530 }; // board centre
  /** board transform (centre origin) */
  function boardXf(ctx, f, lt) {
    const sway = sin(f.t * 1.3) * 0.015, en = pop(lt, 0.15, 0.55);
    ctx.translate(B0.x, B0.y); ctx.rotate(-0.07 + sway);
    const k = (0.35 + 0.65 * en) * (1 + 0.025 * f.kick); ctx.scale(k, k);
    ctx.translate(-330, -200);
    return en;
  }
  const bar0 = {
    bg(L, f, lt) {
      const t = f.t, cx = B0.x, cy = B0.y;
      V.glow(L, cx, cy, 480, K.teal, 0.2 + 0.1 * f.pulse, AM);
      // searchlight beams (soft: three stacked cones)
      const bi = ramp(lt, 0.3, 1.0, E.out2) * (0.55 + 0.45 * ramp(lt, 1.6, 1.8));
      for (let b = 0; b < 2; b++) {
        const ang = -PI / 2 + 0.85 * sin(t * 1.15 + b * PI) + (b ? 0.25 : -0.25), col = b ? K.pink : K.teal;
        for (let k = 0; k < 3; k++) {
          const L0 = 1600, sp = 0.03 + 0.046 * k + 0.03 * f.pulse;
          L.save(); L.translate(cx, cy - 110); L.rotate(ang);
          const gr = L.createLinearGradient(0, 0, L0, 0); gr.addColorStop(0, rgba(col, 0.26 * bi)); gr.addColorStop(1, rgba(col, 0));
          L.fillStyle = gr; L.beginPath(); L.moveTo(0, 0); L.lineTo(L0, -L0 * Math.tan(sp)); L.lineTo(L0, L0 * Math.tan(sp)); L.closePath(); L.fill();
          L.restore();
        }
      }
      // ring glow
      for (const k of kickAges(f.t, 1.8)) {
        const klt = lt - k.age; if (klt < -0.05) continue;
        const big = Math.abs(klt - 1.66) < 0.08, a = k.age;
        const r = 60 + (big ? 1500 : 760) * E.out3(clamp(a / (big ? 1.5 : 1.2)));
        const al = Math.pow(1 - clamp(a / (big ? 1.7 : 1.2)), 1.6) * (big ? 1 : 0.65);
        L.globalAlpha = al * 0.4; L.strokeStyle = [K.teal, K.pink, K.violet2, K.cyan][k.i % 4]; L.lineWidth = big ? 70 : 40;
        circle(L, cx, cy, r); L.stroke();
      }
      L.globalAlpha = 1;
      // light spilling from the gap
      const ang = clapAngle(lt);
      if (ang < -0.03) {
        const kk = clamp(-ang / 0.8);
        L.save(); L.translate(B0.x, B0.y); L.rotate(-0.07 + sin(f.t * 1.3) * 0.015); L.translate(-330, -200);
        const sg = L.createRadialGradient(330, -20, 10, 330, -20, 560); sg.addColorStop(0, rgba("#ffffff", 0.85 * kk)); sg.addColorStop(0.45, rgba(K.cream, 0.45 * kk)); sg.addColorStop(1, rgba(K.cyan, 0));
        L.fillStyle = sg; L.beginPath(); L.moveTo(0, -4); L.lineTo(660 * cos(ang), -8 + 660 * sin(ang)); L.lineTo(660, -4); L.closePath(); L.fill();
        V.glow(L, 330, -40, 300, "#ffffff", 0.5 * kk, AM);
        L.restore();
      }
    },
    draw(ctx, f, lt) {
      const cx = B0.x, cy = B0.y;
      // crisp rings
      ctx.save();
      for (const k of kickAges(f.t, 1.8)) {
        const klt = lt - k.age; if (klt < -0.05) continue;
        const big = Math.abs(klt - 1.66) < 0.08, a = k.age;
        const r = 60 + (big ? 1500 : 760) * E.out3(clamp(a / (big ? 1.5 : 1.2)));
        const al = Math.pow(1 - clamp(a / (big ? 1.7 : 1.2)), 1.6) * (big ? 1 : 0.65);
        ctx.strokeStyle = [K.teal, K.pink, K.violet2, K.cyan][k.i % 4]; ctx.globalAlpha = al; ctx.lineWidth = big ? 8 : 5;
        circle(ctx, cx, cy, r); ctx.stroke();
      }
      ctx.restore();
      ctx.save(); boardXf(ctx, f, lt); clapboard(ctx, f, lt); ctx.restore();
      // clap sparks
      ctx.save(); ctx.globalCompositeOperation = ADD;
      const claps = [0.0, 0.9, 1.66];
      for (let c = 0; c < claps.length; c++) {
        const a = lt - claps[c]; if (a < 0 || a > 1.2) continue;
        const sy = cy - 200 - 6;
        for (let i = 0; i < 16; i++) {
          const an = -PI * (0.1 + 0.8 * rnd(c * 40 + i, 1)), sp = 300 + 700 * rnd(c * 40 + i, 2), life = 0.5 + 0.5 * rnd(c * 40 + i, 3);
          if (a > life) continue;
          const px = cx + (rnd(c * 40 + i, 4) - 0.5) * 520 + cos(an) * sp * a * 0.5, py = sy + 30 + sin(an) * sp * a + 900 * a * a;
          ctx.globalAlpha = 1 - a / life; ctx.fillStyle = [K.cream, K.teal, K.pink][i % 3];
          ctx.fillRect(px - 2, py - 2, 5, 5);
        }
      }
      ctx.restore();
    },
    fg(L, f, lt) {
      const cx = B0.x, cy = B0.y;
      const claps = [0.0, 0.9, 1.66];
      for (let c = 0; c < claps.length; c++) {
        const a = lt - claps[c]; if (a < 0 || a > 1.2) continue;
        V.glow(L, cx, cy - 190, 360 * Math.exp(-a * 5), "#ffffff", 0.9 * Math.exp(-a * 7), ADD);
      }
      const d = (x) => (x < 0 ? 9 : x);
      const fl = Math.max(Math.exp(-lt * 3.5), Math.exp(-d(lt - 0.9) * 3.5), Math.exp(-d(lt - 1.66) * 2.2));
      const any = fl > 0.02 || claps.some((c0) => lt - c0 > 0 && lt - c0 < 0.5);
      if (fl > 0.02) {
        const sx = cx, sy = cy - 190;
        L.save(); L.translate(sx, sy); L.scale(9, 0.16); V.glow(L, 0, 0, 160, "#ffffff", fl, ADD); L.restore();
        L.save(); L.translate(sx, sy); L.scale(14, 0.1); V.glow(L, 0, 0, 160, K.cyan, 0.7 * fl, ADD); L.restore();
        const dx = 960 - sx, dy = 540 - sy;
        const gh = [[0.5, 60, K.pink, 0.5], [1.3, 110, K.teal, 0.4], [1.7, 45, K.violet2, 0.6], [2.2, 150, K.cyan, 0.25], [-0.5, 80, K.mint, 0.35]];
        if (fl > 0.12) for (const g of gh) {
          const gx = sx + dx * g[0], gy = sy + dy * g[0];
          V.glow(L, gx, gy, g[1], g[2], g[3] * fl, ADD);
          L.globalAlpha = 0.5 * fl; L.strokeStyle = g[2]; L.lineWidth = 3; circle(L, gx, gy, g[1] * 0.55); L.stroke(); L.globalAlpha = 1;
        }
      }
      if (!any) return null;
      const rects = [];
      for (let c = 0; c < claps.length; c++) { const a = lt - claps[c]; if (a >= 0 && a < 1.2) { const r = 360 * Math.exp(-a * 5) + 20; rects.push([cx - r, cy - 190 - r, cx + r, cy - 190 + r]); } }
      if (fl > 0.02) {
        rects.push([0, cy - 190 - 70, W, cy - 190 + 70]);
        if (fl > 0.12) for (const g of [[0.5, 60], [1.3, 110], [1.7, 45], [2.2, 150], [-0.5, 80]]) { const gx = cx + (960 - cx) * g[0], gy = cy - 190 + (540 - (cy - 190)) * g[0]; rects.push([gx - g[1] - 6, gy - g[1] - 6, gx + g[1] + 6, gy + g[1] + 6]); }
      }
      return rects;
    },
  };

  /* ---------------------------------------------------------------- BAR 1: vectors */
  const AB = { x: 140, y: 130, w: 1400, h: 720 }; // artboard
  function lerpPt(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }
  function tangentsOf(A) {
    const n = A.length, T = [];
    for (let j = 0; j < n; j++) { const a = A[Math.max(0, j - 1)], b = A[Math.min(n - 1, j + 1)]; T.push([(b[0] - a[0]) / 6, (b[1] - a[1]) / 6]); }
    return T;
  }
  function segsOf(A, T, hs) {
    const out = [];
    for (let j = 0; j < A.length - 1; j++) {
      out.push([A[j], [A[j][0] + T[j][0] * hs, A[j][1] + T[j][1] * hs], [A[j + 1][0] - T[j + 1][0] * hs, A[j + 1][1] - T[j + 1][1] * hs], A[j + 1]]);
    }
    return out;
  }
  function splitBez(s, k) {
    const a = lerpPt(s[0], s[1], k), b = lerpPt(s[1], s[2], k), c = lerpPt(s[2], s[3], k), d = lerpPt(a, b, k), e = lerpPt(b, c, k), m = lerpPt(d, e, k);
    return [s[0], a, d, m];
  }
  function bezAt(s, k) {
    const u = 1 - k, a = u * u * u, b = 3 * u * u * k, c = 3 * u * k * k, d = k * k * k;
    return [a * s[0][0] + b * s[1][0] + c * s[2][0] + d * s[3][0], a * s[0][1] + b * s[1][1] + c * s[2][1] + d * s[3][1]];
  }
  function tracePath(ctx, segs, u) {
    ctx.beginPath(); ctx.moveTo(segs[0][0][0], segs[0][0][1]);
    for (let j = 0; j < segs.length; j++) {
      const k = clamp(u - j); if (k <= 0) break;
      const sg = k >= 1 ? segs[j] : splitBez(segs[j], k);
      ctx.bezierCurveTo(sg[1][0], sg[1][1], sg[2][0], sg[2][1], sg[3][0], sg[3][1]);
    }
  }
  function pathAt(segs, u) { // point at param u in [0, n]
    const n = segs.length, j = Math.min(n - 1, Math.floor(u)); return bezAt(segs[j], clamp(u - j));
  }
  const VP0 = { x: [0.0, 0.25, 0.5, 0.75, 1.0], y: [0.62, 0.26, 0.74, 0.30, 0.58], amp: 62, ph: 0 };
  const VP1 = { x: [0.0, 0.25, 0.5, 0.75, 1.0], y: [0.34, 0.72, 0.30, 0.78, 0.40], amp: 62, ph: 1.7 };
  function vecAnchors(def, f, shift) {
    const A = [];
    for (let j = 0; j < def.x.length; j++) {
      const wob = sin(TAU * f.beat / 2 + j * 1.25 + def.ph) * def.amp + (j % 2 ? 1 : -1) * 26 * f.kick;
      A.push([AB.x + def.x[j] * AB.w + 16 * sin(f.t * 0.9 + j * 2 + def.ph), AB.y + def.y[j] * AB.h + wob + (shift || 0)]);
    }
    return A;
  }
  function gridSheet() {
    return V.cache("v2grid", AB.w + 80, AB.h + 80, (g) => {
      g.translate(40, 40);
      g.fillStyle = "rgba(160,190,255,0.2)";
      for (let y = 0; y <= AB.h; y += 48) for (let x = 0; x <= AB.w; x += 48) g.fillRect(x - 1.5, y - 1.5, 3, 3);
      g.strokeStyle = "rgba(190,215,255,0.38)"; g.lineWidth = 1.5; g.beginPath();
      for (let x = 0; x <= AB.w; x += 28) { g.moveTo(x, -8); g.lineTo(x, x % 140 === 0 ? -26 : -14); }
      for (let y = 0; y <= AB.h; y += 28) { g.moveTo(-8, y); g.lineTo(y % 140 === 0 ? -26 : -14, y); }
      g.stroke();
    });
  }
  function anchorSq(ctx, x, y, k, col, filled) {
    const r = 9 * k;
    ctx.fillStyle = filled ? col : "#fff"; ctx.strokeStyle = OUT; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.rect(x - r, y - r, r * 2, r * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.rect(x - r, y - r, r * 2, r * 2); ctx.stroke();
  }
  function handles(ctx, A, T, hs, upto, col, k) {
    ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let j = 0; j < A.length; j++) {
      if (j > upto) break;
      if (j > 0) { ctx.moveTo(A[j][0], A[j][1]); ctx.lineTo(A[j][0] - T[j][0] * hs, A[j][1] - T[j][1] * hs); }
      if (j < A.length - 1) { ctx.moveTo(A[j][0], A[j][1]); ctx.lineTo(A[j][0] + T[j][0] * hs, A[j][1] + T[j][1] * hs); }
    }
    ctx.stroke();
    ctx.fillStyle = col; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    for (let j = 0; j < A.length; j++) {
      if (j > upto) break;
      for (const sd of [-1, 1]) {
        if ((sd < 0 && j === 0) || (sd > 0 && j === A.length - 1)) continue;
        const hx = A[j][0] + sd * T[j][0] * hs, hy = A[j][1] + sd * T[j][1] * hs;
        circle(ctx, hx, hy, 7 * k); ctx.fill(); ctx.stroke();
      }
    }
  }
  function cursorArrow(ctx, x, y, sc) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30); ctx.lineTo(8, 23); ctx.lineTo(14, 36); ctx.lineTo(20, 33); ctx.lineTo(14, 21); ctx.lineTo(24, 21); ctx.closePath();
    ctx.fillStyle = "#fff"; ctx.strokeStyle = OUT; ctx.lineWidth = 3.5; ctx.lineJoin = "round"; ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  const bar1 = {
    bg(L, f, lt) {
      V.glow(L, 840, 500, 700, K.violet, 0.16 + 0.08 * f.pulse, AM);
    },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick;
      // artboard
      const fin = ramp(lt, -0.15, 0.25, E.out3);
      ctx.save();
      ctx.globalAlpha = fin;
      ctx.fillStyle = "rgba(8,12,44,0.5)"; V.rr(ctx, AB.x - 6, AB.y - 6, AB.w + 12, AB.h + 12, 10); ctx.fill();
      ctx.drawImage(gridSheet(), AB.x - 40, AB.y - 40);
      ctx.strokeStyle = "rgba(190,215,255,0.5)"; ctx.lineWidth = 2; V.rr(ctx, AB.x - 6, AB.y - 6, AB.w + 12, AB.h + 12, 10); ctx.stroke();
      mono(ctx, "artboard 1 · 1920×1080 · vector", AB.x - 6, AB.y - 40, 22, "rgba(190,215,255,0.8)");
      ctx.restore();

      const hs = 1 + 0.5 * kick + 0.15 * sin(t * 2);
      const A0 = vecAnchors(VP0, f, 0), A1 = vecAnchors(VP1, f, 0);
      const T0 = tangentsOf(A0), T1 = tangentsOf(A1), S0 = segsOf(A0, T0, hs), S1 = segsOf(A1, T1, hs);
      // blend steps between the two key paths (silk bundle)
      const NB = 14;
      ctx.save(); ctx.lineCap = "round";
      for (let w = 1; w < NB; w++) {
        const k = w / NB;
        const u = ramp(lt, 0.0 + k * 0.5, 0.7 + k * 0.5, E.inOut2) * 4;
        if (u <= 0) continue;
        const Aw = A0.map((a, j) => lerpPt(a, A1[j], k)), Tw = tangentsOf(Aw), Sw = segsOf(Aw, Tw, hs);
        tracePath(ctx, Sw, u);
        ctx.strokeStyle = V.mix(K.teal, K.pink, k); ctx.globalAlpha = 0.34 + 0.2 * sin(PI * k); ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();
      // the two key paths
      const keys = [[S0, K.teal, K.violet2, 0], [S1, K.pink, K.violet2, 0.15]];
      for (const [S, ca, cb, dl] of keys) {
        const u = ramp(lt, -0.2 + dl, 0.65 + dl, E.inOut2) * 4;
        ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
        const gr = ctx.createLinearGradient(AB.x, 0, AB.x + AB.w, 0); gr.addColorStop(0, ca); gr.addColorStop(1, cb);
        tracePath(ctx, S, u);
        ctx.strokeStyle = rgba(ca, 0.16 + 0.1 * kick); ctx.lineWidth = 30; ctx.stroke();
        ctx.strokeStyle = gr; ctx.lineWidth = 10; ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.restore();
      }
      // editor overlay: handles + anchors
      const uA = ramp(lt, -0.2, 0.65, E.inOut2) * 4, uB = ramp(lt, -0.05, 0.8, E.inOut2) * 4;
      ctx.save();
      handles(ctx, A0, T0, hs, Math.floor(uA), K.cyan, 1);
      handles(ctx, A1, T1, hs, Math.floor(uB), K.yellow, 1);
      for (let j = 0; j < 5; j++) {
        if (uA >= j) anchorSq(ctx, A0[j][0], A0[j][1], pop(uA, j, 0.7) * (1 + 0.35 * kick * (j % 2 ? 1 : 0.5)), K.cyan, j === ((f.beatI) % 5));
        if (uB >= j) anchorSq(ctx, A1[j][0], A1[j][1], pop(uB, j, 0.7) * (1 + 0.35 * kick * (j % 2 ? 0.5 : 1)), K.yellow, j === ((f.beatI + 2) % 5));
      }
      ctx.restore();
      // pen cursor + coordinate tooltip
      {
        const drawing = uA < 4;
        const target = drawing ? pathAt(S0, uA) : A0[(f.beatI) % 5];
        const px = target[0], py = target[1];
        if (lt > 0.02) {
          cursorArrow(ctx, px + 14, py + 10, 1.1);
          const lx = px + 46, ly = py + 52;
          ctx.fillStyle = "rgba(10,14,50,0.88)"; V.rr(ctx, lx, ly, 214, 40, 10); ctx.fill();
          ctx.strokeStyle = rgba(K.cyan, 0.8); ctx.lineWidth = 2; ctx.stroke();
          mono(ctx, `x ${String(Math.round(px - AB.x)).padStart(4, " ")}  y ${String(Math.round(py - AB.y)).padStart(3, " ")}`, lx + 14, ly + 28, 21, "#e9fffb");
        }
      }
      // travelling light dots
      ctx.save(); ctx.globalCompositeOperation = ADD;
      for (let i = 0; i < 14; i++) {
        const S = i % 2 ? S1 : S0, ph = (rnd(i, 1) * 4 + t * (0.35 + 0.25 * rnd(i, 2))) % 4;
        if (lt < 0.8 && ph > ramp(lt, -0.2, 0.65) * 4) continue;
        const p = pathAt(S, ph);
        V.glow(ctx, p[0], p[1], 26 + 10 * f.pulse, i % 2 ? K.pink : K.teal, 0.9, ADD);
      }
      ctx.restore();
      // closed shapes: sparkle and crescent moon with their anchors
      {
        const sx = 1290, sy = 250, R = (86 + 24 * kick) * pop(lt, 0.7, 0.5), rot = t * 0.5;
        if (R > 1) {
          const tips = [0, 1, 2, 3].map((i) => [sx + cos(rot + i * PI / 2) * R, sy + sin(rot + i * PI / 2) * R]);
          ctx.beginPath(); ctx.moveTo(tips[0][0], tips[0][1]);
          for (let i = 0; i < 4; i++) { const b = tips[(i + 1) % 4], cxp = sx + (tips[i][0] + b[0] - 2 * sx) * 0.1, cyp = sy + (tips[i][1] + b[1] - 2 * sy) * 0.1; ctx.quadraticCurveTo(cxp, cyp, b[0], b[1]); }
          ctx.closePath();
          const gr = ctx.createLinearGradient(sx - R, sy - R, sx + R, sy + R); gr.addColorStop(0, K.cream); gr.addColorStop(1, K.pink);
          ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
          for (const p of tips) anchorSq(ctx, p[0], p[1], 0.9, K.violet2, false);
        }
        const mx = 360, my = 250, MR = 92 * pop(lt, 0.85, 0.5);
        if (MR > 1) {
          const d = MR * 0.38, r = MR * 0.8, x0 = (d * d + MR * MR - r * r) / (2 * d), y0 = Math.sqrt(MR * MR - x0 * x0);
          const aU = Math.atan2(-y0, x0), aD = Math.atan2(y0, x0), bU = Math.atan2(-y0, x0 - d), bD = Math.atan2(y0, x0 - d);
          ctx.beginPath(); ctx.arc(mx, my, MR, aU, aD, true); ctx.arc(mx + d, my, r, bD, bU, false); ctx.closePath();
          const gr = ctx.createLinearGradient(mx - MR, my - MR, mx + MR, my + MR); gr.addColorStop(0, K.cream); gr.addColorStop(1, K.yellow);
          ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
          anchorSq(ctx, mx + x0, my - y0, 0.9, K.cyan, false);
          anchorSq(ctx, mx + x0, my + y0, 0.9, K.cyan, false);
          anchorSq(ctx, mx - MR, my, 0.9, K.cyan, false);
        }
      }
    },
  };

  /* ---------------------------------------------------------------- BAR 2: gradients + bass */
  function blobPath(g, cx, cy, R, seed, t, low) {
    const N = 11, pts = [];
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU;
      const r = R * (1 + 0.14 * sin(k * 1.7 + t * 0.9 + seed) + 0.09 * sin(k * 2.9 - t * 1.3 + seed * 2) + 0.2 * low * sin(k * 1.0 + t * 2.2 + seed));
      pts.push([cx + cos(a) * r, cy + sin(a) * r * 0.9]);
    }
    g.beginPath();
    const m0 = [(pts[N - 1][0] + pts[0][0]) / 2, (pts[N - 1][1] + pts[0][1]) / 2];
    g.moveTo(m0[0], m0[1]);
    for (let k = 0; k < N; k++) { const p = pts[k], q = pts[(k + 1) % N]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    g.closePath();
  }
  const BLOBS = [
    { x: 520, y: 540, R: 250, c: [K.teal, K.cyan, K.violet], sp: 0.6 },
    { x: 960, y: 600, R: 290, c: [K.violet, K.pink, K.blue], sp: -0.5 },
    { x: 1340, y: 420, R: 230, c: [K.pink, K.violet2, K.magenta], sp: 0.7 },
    { x: 780, y: 330, R: 180, c: [K.mint, K.teal, K.blue], sp: -0.8 },
    { x: 1180, y: 740, R: 200, c: [K.cyan, K.violet, K.pink], sp: 0.5 },
  ];
  function blobPos(b, i, t, lt, low, kick) {
    const en = pop(lt, 0.0 + i * 0.07, 0.55);
    return {
      x: b.x + 60 * sin(t * 0.45 * b.sp + i * 2), y: b.y + 40 * cos(t * 0.5 + i) - 50 * low,
      R: b.R * en * (1 + 0.3 * low + 0.12 * kick),
    };
  }
  const GRAD_STOPS = [[0.0, K.teal], [0.5, K.violet], [1.0, K.pink]];
  const bar2 = {
    bg(L, f, lt) {
      const t = f.t, low = bassOf(f), kick = f.kick;
      // flowing gradient bands (bass driven)
      for (let w = 0; w < 4; w++) {
        const col = [K.teal, K.violet, K.pink, K.cyan][w], base = 560 + w * 90, amp = 50 + 150 * low * (1 - w * 0.12);
        const e = ramp(lt, 0.05 * w, 0.5 + 0.05 * w, E.out3);
        L.beginPath(); L.moveTo(0, H + 10);
        for (let x = 0; x <= W; x += 60) {
          const y = base + (1 - e) * 500 + amp * sin(x * 0.0032 * (1 + 0.25 * w) + t * (1.1 + 0.3 * w) + w) + 0.35 * amp * sin(x * 0.0085 - t * 1.7 + w * 2) - 40 * kick;
          L.lineTo(x, y);
        }
        L.lineTo(W, H + 10); L.closePath();
        const gr = L.createLinearGradient(0, base - amp - 40, 0, base + 400); gr.addColorStop(0, rgba(col, 0.55)); gr.addColorStop(1, rgba(col, 0.0));
        L.fillStyle = gr; L.fill();
      }
      // bass pulse rings on the kicks
      for (const k of kickAges(f.t, 0.9)) {
        const a = k.age, r = 120 + 800 * E.out3(clamp(a / 0.9));
        L.globalAlpha = (1 - a / 0.9) * 0.4; L.strokeStyle = [K.teal, K.pink, K.violet2][k.i % 3]; L.lineWidth = 60 * (1 - a / 1.2);
        circle(L, 960, 640, r); L.stroke();
      }
      L.globalAlpha = 1;
      // blobs
      BLOBS.forEach((b, i) => {
        const p = blobPos(b, i, t, lt, low, kick); if (p.R < 2) return;
        blobPath(L, p.x, p.y, p.R, i * 1.3, t, low);
        const gr = L.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.R * 1.25);
        gr.addColorStop(0, rgba(b.c[0], 0.75)); gr.addColorStop(0.65, rgba(b.c[1], 0.5)); gr.addColorStop(1, rgba(b.c[2], 0.12));
        L.fillStyle = gr; L.fill();
      });
    },
    draw(ctx, f, lt) {
      const t = f.t, low = bassOf(f), kick = f.kick;
      // crisp rims of the blobs and the bass wave lines
      ctx.save();
      BLOBS.forEach((b, i) => {
        const p = blobPos(b, i, t, lt, low, kick); if (p.R < 2) return;
        blobPath(ctx, p.x, p.y, p.R, i * 1.3, t, low);
        ctx.strokeStyle = rgba("#ffffff", 0.28 + 0.2 * kick); ctx.lineWidth = 2.5; ctx.stroke();
      });
      ctx.restore();
      // oscilloscope bass line
      ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (let w = 0; w < 3; w++) {
        const col = [K.cream, K.mint, K.pink][w], amp = (60 + 190 * low) * (1 - w * 0.25);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 16) {
          const env = 0.35 + 0.65 * sin(PI * clamp(x / W)); const ramp0 = ramp(lt, 0.1 + 0.08 * w, 0.7 + 0.08 * w);
          const y = 520 + env * ramp0 * amp * sin(x * 0.011 + t * (5 + w * 1.3) + w * 1.2) + 90 * sin(x * 0.0025 + t * 0.8 + w);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = rgba(col, 0.2); ctx.lineWidth = 14 - w * 3; ctx.stroke();
        ctx.strokeStyle = rgba(col, 0.9 - w * 0.2); ctx.lineWidth = 4.5 - w; ctx.stroke();
      }
      ctx.restore();
      // floating gradient swatches
      for (let i = 0; i < 9; i++) {
        const sz = 56 + rnd(i, 1) * 50, x = 330 + rnd(i, 2) * 1250 + 40 * sin(t * 0.6 + i), yy = ((rnd(i, 3) * 1100 - t * (30 + rnd(i, 4) * 40)) % 1100 + 1100) % 1100;
        if (yy < 120 || yy > 880) continue;
        const k = kick * (i % 3 === 0 ? 1 : 0.3), s2 = sz * (1 + 0.18 * k);
        ctx.save(); ctx.translate(x, yy); ctx.rotate(0.3 * sin(t * 0.7 + i));
        const gr = ctx.createLinearGradient(-s2 / 2, -s2 / 2, s2 / 2, s2 / 2); gr.addColorStop(0, [K.teal, K.violet, K.pink][i % 3]); gr.addColorStop(1, [K.violet2, K.pink, K.cyan][i % 3]);
        V.rr(ctx, -s2 / 2, -s2 / 2, s2, s2, s2 * 0.26); ctx.globalAlpha = 0.85; ctx.fillStyle = gr; ctx.fill();
        ctx.globalAlpha = 0.9; ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
      }
      // gradient editor bar
      {
        const bx = 520, by = 140, bw = 780, bh = 54, en = pop(lt, 0.15, 0.5);
        ctx.save(); ctx.translate(bx + bw / 2, by + bh / 2); ctx.scale(en, en); ctx.translate(-bx - bw / 2, -by - bh / 2);
        ctx.fillStyle = "rgba(8,12,44,0.78)"; V.rr(ctx, bx - 26, by - 38, bw + 52, bh + 150, 24); ctx.fill();
        ctx.strokeStyle = "rgba(190,215,255,0.5)"; ctx.lineWidth = 2; ctx.stroke();
        mono(ctx, "gradient · linear 115°", bx, by - 8, 21, "rgba(200,225,255,0.85)");
        const stops = [[0.04 + 0.05 * sin(t * 1.4), K.teal], [0.5 + 0.14 * low * sin(t * 2.2) + 0.06 * kick, K.violet], [0.94 - 0.05 * sin(t * 1.1), K.pink]];
        const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        gr.addColorStop(0, stops[0][1]); stops.forEach((s) => gr.addColorStop(clamp(s[0]), s[1])); gr.addColorStop(1, stops[2][1]);
        V.rr(ctx, bx, by, bw, bh, 14); ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 2; V.rr(ctx, bx + 3, by + 3, bw - 6, bh - 6, 11); ctx.stroke();
        stops.forEach((s, i) => {
          const x = bx + clamp(s[0]) * bw, y = by + bh;
          ctx.fillStyle = "#fff"; ctx.strokeStyle = OUT; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x - 13, y + 22); ctx.lineTo(x + 13, y + 22); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = s[1]; V.rr(ctx, x - 17, y + 20, 34, 30, 8); ctx.fill(); ctx.stroke();
          if (i === 1) { ctx.strokeStyle = K.cyan; ctx.lineWidth = 3; V.rr(ctx, x - 21, y + 16, 42, 38, 11); ctx.stroke(); }
        });
        mono(ctx, "linear-gradient(115°, #19e3c4, #8b5cf6, #ff7ac8)", bx, by + bh + 82, 19, "rgba(200,225,255,0.8)");
        ctx.restore();
      }
      // bass meter
      {
        const mx = 140, my0 = 330, segs = 14, sh = 28, en = pop(lt, 0.3, 0.5);
        ctx.save(); ctx.globalAlpha = clamp(en);
        ctx.fillStyle = "rgba(8,12,44,0.7)"; V.rr(ctx, mx - 26, my0 - 64, 140, segs * (sh + 6) + 100, 22); ctx.fill();
        mono(ctx, "BASS", mx - 6, my0 - 24, 24, K.mint);
        const lit = Math.round(clamp(f.a.low * 0.95 + 0.1 * kick) * segs);
        for (let i = 0; i < segs; i++) {
          const on = i < lit, k = i / (segs - 1);
          ctx.fillStyle = on ? (k < 0.55 ? V.mix(K.mint, K.yellow, k / 0.55) : V.mix(K.yellow, K.pink, (k - 0.55) / 0.45)) : "rgba(120,150,230,0.16)";
          V.rr(ctx, mx, my0 + (segs - 1 - i) * (sh + 6), 76, sh, 8); ctx.fill();
        }
        mono(ctx, String(Math.round(40 + 55 * f.a.low)) + " dB", mx - 6, my0 + segs * (sh + 6) + 32, 22, "#fff");
        ctx.restore();
      }
    },
  };

  /* ---------------------------------------------------------------- BAR 3: layers fold */
  const LAYERS = [
    { n: "background", a: K.blue, b: K.violet, tag: "normal" },
    { n: "vector paths", a: K.violet, b: K.pink, tag: "normal" },
    { n: "gradient wash", a: K.pink, b: K.orange, tag: "screen" },
    { n: "highlights", a: K.teal, b: K.mint, tag: "add" },
    { n: "glow pass", a: K.cyan, b: K.cream, tag: "add" },
  ];
  function makeIso(cx, cy, S, psi) {
    const c = cos(psi), s = sin(psi);
    return {
      pt(x, y, z) { const xr = x * c - y * s, yr = x * s + y * c; return [cx + xr * S, cy + yr * S * 0.52 - z * S * 0.85]; },
      vec(x, y, z) { const xr = x * c - y * s, yr = x * s + y * c; return [xr * S, yr * S * 0.52 - z * S * 0.85]; },
    };
  }
  const ISO = { cx: 1000, cy: 530, S: 1.42 };
  const FOLD_N = 4, SHW0 = 440, SHD = 300, LSP = 62;
  function layerFold(i, lt, f) {
    const ts = 0.3 + (4 - i) * 0.15;
    const base = 1.0 * E.inOut2(clamp((lt - ts) / 0.75));
    return base * (0.82 + 0.18 * sin(f.beat * PI + i * 0.9)) + 0.12 * f.kick * base;
  }
  /** panels of one layer in 3D: [{o:[x,y,z], u:[x,y,z], w, alpha}] */
  function layerPanels(i, lt, f) {
    const phi = layerFold(i, lt, f), w = SHW0 / FOLD_N;
    const en = pop(lt, 0.0 + i * 0.07, 0.55);
    const z = i * LSP * en - 2 * LSP;
    const totalX = FOLD_N * w * cos(phi);
    let x = -totalX / 2, zz = z;
    const out = [];
    for (let k = 0; k < FOLD_N; k++) {
      const a = k % 2 ? -phi : phi, ux = cos(a), uz = sin(a);
      if (k % 2 === 0) { /* start rising from the current height */ }
      out.push({ o: [x, -SHD / 2, zz], u: [ux, 0, uz], w, a, k });
      x += w * ux; zz += w * uz;
    }
    // keep the sheet centred in height
    const dz = (zz - z) / 2; out.forEach((p) => (p.o[2] -= dz));
    return { panels: out, en, phi };
  }
  function rgbMix(a, b, k) { const x = V.rgb(a), y = V.rgb(b); return [lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k)]; }
  function drawPanel(ctx, iso, L, p, lt, f, idx) {
    const o = iso.pt(p.o[0], p.o[1], p.o[2]), a = iso.vec(p.u[0], p.u[1], p.u[2]), b = iso.vec(0, 1, 0);
    ctx.save();
    ctx.transform(a[0], a[1], b[0], b[1], o[0], o[1]);
    const w = p.w, D = SHD;
    // flat-shaded paper facet: base colour walks from a to b along the sheet, lit by the facet normal
    const nz = cos(p.a), nx = -sin(p.a), lit = clamp(0.5 + 0.55 * (nx * -0.55 + nz * 0.8), 0, 1);
    let c = rgbMix(L.a, L.b, p.k / (FOLD_N - 1) * 0.9);
    if (lit < 0.75) { const d = (0.75 - lit) * 0.7; c = [lerp(c[0], 5, d), lerp(c[1], 8, d), lerp(c[2], 39, d)]; }
    else if (lit > 0.85) { const d = (lit - 0.85) * 1.4; c = [lerp(c[0], 255, d), lerp(c[1], 255, d), lerp(c[2], 255, d)]; }
    ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0.86)`; ctx.fillRect(0, 0, w, D);
    if (idx >= 3) { // fine diagonal strokes (clipped to the panel) on the upper layers only
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, D); ctx.clip();
      ctx.globalAlpha = 0.2; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let x = -D; x < w; x += 30) { ctx.moveTo(x, D); ctx.lineTo(x + D, 0); }
      ctx.stroke(); ctx.restore();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 2.5; ctx.strokeRect(0, 0, w, D);
    ctx.restore();
  }
  const bar3 = {
    bg(L, f, lt) {
      V.glow(L, ISO.cx, ISO.cy + 130, 520, K.violet, 0.3 + 0.12 * f.pulse, AM);
      V.glow(L, ISO.cx, ISO.cy + 50, 300, K.teal, 0.14, AM);
    },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick;
      const psi = 0.55 + 0.35 * sin(t * 0.55) + 0.06 * sin(f.beat * PI), iso = makeIso(ISO.cx, ISO.cy, ISO.S, psi);
      // floor grid
      ctx.save(); ctx.strokeStyle = "rgba(160,200,255,0.2)"; ctx.lineWidth = 1.6; ctx.beginPath();
      const gz = -2 * LSP - 30, ge = ramp(lt, 0, 0.5);
      for (let i = -6; i <= 6; i++) {
        const q = i * 70, a0 = iso.pt(q, -420 * ge, gz), a1 = iso.pt(q, 420 * ge, gz), b0 = iso.pt(-420 * ge, q, gz), b1 = iso.pt(420 * ge, q, gz);
        ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]);
      }
      ctx.stroke(); ctx.restore();
      // layers bottom -> top, panels far -> near
      for (let i = 0; i < LAYERS.length; i++) {
        const { panels, en } = layerPanels(i, lt, f);
        if (en < 0.02) continue;
        const sorted = panels.slice().sort((a, b) => (a.o[0] * sin(psi) + a.u[0] * a.w * 0.5 * sin(psi)) - (b.o[0] * sin(psi) + b.u[0] * b.w * 0.5 * sin(psi)));
        ctx.save(); ctx.globalAlpha = clamp(en * 1.4);
        for (const p of sorted) drawPanel(ctx, iso, LAYERS[i], p, lt, f, i);
        ctx.restore();
      }
      // layers panel (UI)
      const px = 130, py = 190, pw = 400, ph = 590, pen = pop(lt, 0.0, 0.5);
      ctx.save(); ctx.translate(px, py + ph / 2); ctx.scale(pen, pen); ctx.translate(-px, -py - ph / 2);
      ctx.fillStyle = "rgba(8,12,44,0.82)"; V.rr(ctx, px, py, pw, ph, 26); ctx.fill();
      ctx.strokeStyle = "rgba(190,215,255,0.5)"; ctx.lineWidth = 2; ctx.stroke();
      mono(ctx, "LAYERS", px + 28, py + 52, 26, "#e9fffb");
      mono(ctx, "5", px + pw - 30, py + 52, 26, K.teal, { align: "right" });
      ctx.strokeStyle = "rgba(190,215,255,0.25)"; line(ctx, px + 20, py + 72, px + pw - 20, py + 72); ctx.stroke();
      const active = clamp(Math.floor((lt - 0.28) / 0.15), 0, 4);
      for (let r = 0; r < 5; r++) {
        const i = 4 - r, row = LAYERS[i], ry = py + 92 + r * 96;
        const slide = (1 - pop(lt, 0.12 + r * 0.06, 0.45)) * -420;
        const act = (4 - i) === active && lt > 0.25 && lt < 1.3;
        ctx.save(); ctx.translate(slide, 0);
        const fp = (lt - (0.3 + (4 - i) * 0.15)) / 0.75;
        const hot = lt < 1.5 ? (fp > 0 && fp < 1.25 ? 1 : 0) : (f.beatI % 5 === r ? 1 : 0);
        ctx.fillStyle = hot ? rgba(K.teal, 0.2) : "rgba(120,150,230,0.1)"; V.rr(ctx, px + 14, ry, pw - 28, 84, 16); ctx.fill();
        if (hot) { ctx.strokeStyle = K.teal; ctx.lineWidth = 3; ctx.stroke(); }
        // eye
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(px + 48, ry + 42, 15, 9, 0, 0, TAU); ctx.stroke(); ctx.fillStyle = "#fff"; circle(ctx, px + 48, ry + 42, 4.5); ctx.fill();
        // thumbnail
        const gr = ctx.createLinearGradient(px + 80, ry + 12, px + 134, ry + 70); gr.addColorStop(0, row.a); gr.addColorStop(1, row.b);
        V.rr(ctx, px + 80, ry + 14, 62, 56, 10); ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();
        tx(ctx, row.n, px + 158, ry + 40, 25, "#fff", { weight: 700 });
        mono(ctx, row.tag + " · 100%", px + 158, ry + 68, 18, "rgba(200,225,255,0.75)");
        ctx.restore();
      }
      ctx.restore();
      // properties panel with sliders
      {
        const qx = 1440, qy = 170, qw = 330, qh = 330, qen = pop(lt, 0.2, 0.5);
        ctx.save(); ctx.translate(qx + qw / 2, qy + qh / 2); ctx.scale(qen, qen); ctx.translate(-qx - qw / 2, -qy - qh / 2);
        ctx.fillStyle = "rgba(8,12,44,0.82)"; V.rr(ctx, qx, qy, qw, qh, 26); ctx.fill(); ctx.strokeStyle = "rgba(190,215,255,0.5)"; ctx.lineWidth = 2; ctx.stroke();
        mono(ctx, "PROPERTIES", qx + 28, qy + 50, 24, "#e9fffb");
        const avg = (layerFold(4, lt, f) + layerFold(2, lt, f)) / 2;
        const rows = [["fold", clamp(avg / 1.2), Math.round(avg * 57.3) + "°", K.teal], ["depth", 0.5 + 0.3 * sin(t * 0.8), (62).toFixed(0) + " px", K.violet2], ["opacity", 0.84, "84%", K.pink]];
        rows.forEach((r, i) => {
          const y = qy + 100 + i * 74;
          mono(ctx, r[0], qx + 28, y, 22, "rgba(200,225,255,0.85)"); mono(ctx, r[2], qx + qw - 28, y, 22, "#fff", { align: "right" });
          V.rr(ctx, qx + 28, y + 16, qw - 56, 12, 6); ctx.fillStyle = "rgba(120,150,230,0.3)"; ctx.fill();
          V.rr(ctx, qx + 28, y + 16, Math.max(12, (qw - 56) * r[1]), 12, 6); ctx.fillStyle = r[3]; ctx.fill();
          ctx.fillStyle = "#fff"; ctx.strokeStyle = OUT; ctx.lineWidth = 3.5; circle(ctx, qx + 28 + (qw - 56) * r[1], y + 22, 13 + (i === 0 ? 3 * kick : 0)); ctx.fill(); ctx.stroke();
        });
        ctx.restore();
      }
    },
  };

  /* ---------------------------------------------------------------- BAR 4: render grid + magnifier */
  const GR = { x0: 169, y0: 232, tw: 152, th: 86, gx: 14, gy: 14, cols: 6, rows: 4 };
  const WIN = { x: 130, y: 130, w: 1060, h: 520 };
  function thumbArt(i) {
    return V.cache("v2thumb" + i, 304, 172, (g, w, h) => {
      const p = i / 23;
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#080c3a"); sky.addColorStop(0.55, V.mix(K.violet, "#2a1a78", 0.5 - 0.4 * p)); sky.addColorStop(1, V.mix(K.pink, K.orange, p * 0.7));
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = "#fff";
      for (let k = 0; k < 14; k++) { g.globalAlpha = 0.4 + 0.5 * rnd(k, 9); g.fillRect(rnd(k, 1) * w, rnd(k, 2) * h * 0.55, 2.4, 2.4); }
      g.globalAlpha = 1;
      // aurora ribbon
      g.strokeStyle = rgba(K.teal, 0.55); g.lineWidth = 14; g.lineCap = "round"; g.beginPath();
      for (let x = -10; x <= w + 10; x += 12) { const y = 46 + 18 * sin(x * 0.03 + p * 6) + 8 * sin(x * 0.07 - p * 4); x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke(); g.strokeStyle = rgba("#ffffff", 0.5); g.lineWidth = 2.5; g.stroke();
      // sun / moon on an arc
      const mx = 40 + (w - 80) * p, my = 118 - 86 * sin(PI * p);
      const gl = g.createRadialGradient(mx, my, 4, mx, my, 56); gl.addColorStop(0, rgba(K.cream, 0.9)); gl.addColorStop(1, rgba(K.cream, 0));
      g.fillStyle = gl; g.fillRect(mx - 60, my - 60, 120, 120);
      g.fillStyle = K.cream; g.beginPath(); g.arc(mx, my, 20, 0, TAU); g.fill();
      // hills
      g.fillStyle = "#3b2a8a"; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) g.lineTo(x, 126 + 12 * sin(x * 0.025 + p * 5)); g.lineTo(w, h); g.closePath(); g.fill();
      g.fillStyle = "#171a5c"; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) g.lineTo(x, 146 + 12 * sin(x * 0.04 - p * 7 + 1)); g.lineTo(w, h); g.closePath(); g.fill();
      // frame label
      g.fillStyle = "rgba(6,8,30,0.7)"; g.fillRect(10, h - 34, 86, 26);
      g.fillStyle = "#e9fffb"; g.font = "700 18px " + MONO; g.textBaseline = "alphabetic"; g.fillText(String(i * 6 + 1).padStart(4, "0"), 18, h - 15);
    });
  }
  const thumbXY = (i) => { const c = i % GR.cols, r = Math.floor(i / GR.cols); return [GR.x0 + c * (GR.tw + GR.gx), GR.y0 + r * (GR.th + GR.gy), r, c]; };
  const thumbT0 = (i) => { const [, , r, c] = thumbXY(i); return 0.05 + r * 0.27 + c * 0.036; };
  function drawThumbs(ctx, lt, f, cull) {
    const NT = GR.cols * GR.rows;
    for (let i = 0; i < NT; i++) {
      const [x, y, r, c] = thumbXY(i);
      if (cull && (x > cull[2] || x + GR.tw < cull[0] || y > cull[3] || y + GR.th < cull[1])) continue;
      const prog = clamp((lt - thumbT0(i)) / 0.26), en = pop(lt, thumbT0(i) - 0.12, 0.3);
      if (en <= 0) continue;
      ctx.save(); ctx.translate(x + GR.tw / 2, y + GR.th / 2); ctx.scale(en, en); ctx.translate(-x - GR.tw / 2, -y - GR.th / 2);
      V.rr(ctx, x, y, GR.tw, GR.th, 8); ctx.fillStyle = "rgba(14,20,72,0.92)"; ctx.fill();
      if (prog > 0) {
        ctx.save(); V.rr(ctx, x, y, GR.tw, GR.th, 8); ctx.clip();
        ctx.beginPath(); ctx.rect(x, y, GR.tw, GR.th * prog); ctx.clip();
        ctx.drawImage(thumbArt(i), x, y, GR.tw, GR.th);
        ctx.restore();
        if (prog < 1) {
          ctx.fillStyle = K.cyan; ctx.fillRect(x, y + GR.th * prog - 1.5, GR.tw, 3);
          ctx.fillStyle = "rgba(255,255,255,0.15)"; ctx.fillRect(x + 8, y + GR.th - 14, GR.tw - 16, 6);
          ctx.fillStyle = K.cyan; ctx.fillRect(x + 8, y + GR.th - 14, (GR.tw - 16) * prog, 6);
        }
      } else {
        ctx.fillStyle = "rgba(160,190,255,0.18)"; ctx.fillRect(x + 8, y + GR.th - 14, GR.tw - 16, 6);
      }
      ctx.strokeStyle = prog >= 1 ? "rgba(255,255,255,0.65)" : "rgba(160,190,255,0.4)"; ctx.lineWidth = 2; V.rr(ctx, x, y, GR.tw, GR.th, 8); ctx.stroke();
      if (prog >= 1) {
        const ck = pop(lt, thumbT0(i) + 0.26, 0.3);
        ctx.save(); ctx.translate(x + GR.tw - 15, y + 15); ctx.scale(ck, ck);
        ctx.fillStyle = K.mint; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; circle(ctx, 0, 0, 11); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = OUT; ctx.lineWidth = 3.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-1.5, 4); ctx.lineTo(5.5, -4); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }
  function pixHandL(p) { // position of Pix's left (viewer's) hand for plan p
    const o = p.o, ang = o.armL, el = o.elbowL == null ? 14 : o.elbowL, a = (ang * PI) / 180, b = ((ang + el) * PI) / 180;
    const sx = -70, sy = 22, ex = sx - sin(a) * 58, ey = sy + cos(a) * 58, hx = ex - sin(b) * 54, hy = ey + cos(b) * 54;
    const sq = o.squash || 0, hov = sin(o.t * 2.4) * 7, r = o.rot || 0;
    const px = hx * p.s * (1 + sq), py = hy * p.s * (1 - sq);
    return [p.x + px * cos(r) - py * sin(r), p.y + hov * p.s + px * sin(r) + py * cos(r)];
  }
  function lensCenter(f, lt) { // where the magnifier glass is
    const p = pixPlan(f, f.sec.t, 4, lt), h = pixHandL(p);
    return { c: [h[0] - 175, h[1] - 205], hand: h };
  }
  const bar4 = {
    bg(L, f, lt) {
      V.glow(L, 660, 400, 640, K.blue, 0.13, AM);
      V.glow(L, 1500, 300, 400, K.teal, 0.1, AM);
    },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick, NT = GR.cols * GR.rows;
      // window
      const wen = pop(lt, 0.0, 0.5);
      ctx.save(); ctx.translate(WIN.x + WIN.w / 2, WIN.y + WIN.h / 2); ctx.scale(wen, wen); ctx.translate(-WIN.x - WIN.w / 2, -WIN.y - WIN.h / 2);
      ctx.fillStyle = "rgba(8,12,44,0.84)"; V.rr(ctx, WIN.x, WIN.y, WIN.w, WIN.h, 24); ctx.fill();
      ctx.strokeStyle = "rgba(190,215,255,0.5)"; ctx.lineWidth = 2; ctx.stroke();
      [K.red, K.yellow, K.mint].forEach((c, i) => { ctx.fillStyle = c; circle(ctx, WIN.x + 34 + i * 28, WIN.y + 34, 9); ctx.fill(); });
      let done = 0; for (let i = 0; i < NT; i++) if (lt >= thumbT0(i) + 0.26) done++;
      mono(ctx, "render queue · frames/*.png", WIN.x + 130, WIN.y + 42, 22, "rgba(200,225,255,0.9)");
      mono(ctx, `${String(done).padStart(2, "0")}/${NT} frames`, WIN.x + WIN.w - 30, WIN.y + 42, 22, done === NT ? K.mint : K.cyan, { align: "right" });
      V.rr(ctx, WIN.x + 30, WIN.y + 68, WIN.w - 60, 12, 6); ctx.fillStyle = "rgba(120,150,230,0.28)"; ctx.fill();
      V.rr(ctx, WIN.x + 30, WIN.y + 68, Math.max(12, (WIN.w - 60) * (done / NT)), 12, 6); ctx.fillStyle = done === NT ? K.mint : K.cyan; ctx.fill();
      // row pointer
      const curRow = clamp(Math.floor((lt - 0.05) / 0.27), 0, 3);
      if (lt > 0.05 && lt < 1.35) {
        const py = GR.y0 + curRow * (GR.th + GR.gy) + GR.th / 2, bx = GR.x0 - 22 + 4 * sin(t * 12);
        ctx.fillStyle = K.cyan; ctx.beginPath(); ctx.moveTo(bx - 8, py - 10); ctx.lineTo(bx + 8, py); ctx.lineTo(bx - 8, py + 10); ctx.closePath(); ctx.fill();
      }
      drawThumbs(ctx, lt, f, null);
      ctx.restore();

      // readback inspector
      const ip = { x: 1240, y: 130, w: 530, h: 470 }, ien = pop(lt, 1.15, 0.5);
      const lc = lensCenter(f, lt);
      const colIdx = clamp(Math.floor((lc.c[0] - GR.x0) / (GR.tw + GR.gx)), 0, GR.cols - 1), rowIdx = 3;
      const idx = lt > 1.15 ? rowIdx * GR.cols + colIdx : Math.max(0, done - 1);
      if (ien > 0.01) {
        ctx.save(); ctx.translate(ip.x + ip.w / 2, ip.y + ip.h / 2); ctx.scale(ien, ien); ctx.translate(-ip.x - ip.w / 2, -ip.y - ip.h / 2);
        ctx.fillStyle = "rgba(8,12,44,0.86)"; V.rr(ctx, ip.x, ip.y, ip.w, ip.h, 24); ctx.fill(); ctx.strokeStyle = "rgba(190,215,255,0.5)"; ctx.lineWidth = 2; ctx.stroke();
        mono(ctx, "READBACK", ip.x + 28, ip.y + 48, 24, "#e9fffb");
        mono(ctx, "getImageData", ip.x + ip.w - 28, ip.y + 48, 19, K.cyan, { align: "right" });
        const pvx = ip.x + 28, pvy = ip.y + 72, pvw = ip.w - 56, pvh = Math.round(pvw * 9 / 16);
        ctx.save(); V.rr(ctx, pvx, pvy, pvw, pvh, 12); ctx.clip(); ctx.drawImage(thumbArt(idx), pvx, pvy, pvw, pvh); ctx.restore();
        ctx.strokeStyle = K.cyan; ctx.lineWidth = 3; ctx.beginPath();
        const bl = 26; [[pvx, pvy, 1, 1], [pvx + pvw, pvy, -1, 1], [pvx, pvy + pvh, 1, -1], [pvx + pvw, pvy + pvh, -1, -1]].forEach(([x, y, a, b]) => { ctx.moveTo(x + a * bl, y); ctx.lineTo(x, y); ctx.lineTo(x, y + b * bl); });
        ctx.stroke();
        const okk = pop(lt, 1.5, 0.4);
        mono(ctx, `frame ${String(idx * 6 + 1).padStart(4, "0")} · 1920×1080`, ip.x + 28, pvy + pvh + 40, 22, "#fff");
        mono(ctx, "pixels match · diff 0.00", ip.x + 28, pvy + pvh + 74, 20, "rgba(200,225,255,0.8)");
        ctx.save(); ctx.translate(ip.x + ip.w - 56, pvy + pvh + 52); ctx.scale(okk, okk);
        ctx.fillStyle = K.mint; ctx.strokeStyle = OUT; ctx.lineWidth = 3; circle(ctx, 0, 0, 22); ctx.fill(); ctx.stroke();
        ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-3, 7); ctx.lineTo(10, -8); ctx.stroke();
        ctx.restore();
        ctx.restore();
      }

      // magnifier
      const len = pop(lt, 1.12, 0.45);
      if (len > 0.02) {
        const R = 120, M = 2.5, c = lc.c, h = lc.hand;
        // handle
        const dx = h[0] - c[0], dy = h[1] - c[1], dl = Math.hypot(dx, dy), ux = dx / dl, uy = dy / dl;
        ctx.save(); ctx.lineCap = "round";
        ctx.strokeStyle = OUT; ctx.lineWidth = 30; line(ctx, c[0] + ux * R * 0.9, c[1] + uy * R * 0.9, h[0], h[1]); ctx.stroke();
        ctx.strokeStyle = "#cfd6ff"; ctx.lineWidth = 17; ctx.stroke();
        ctx.restore();
        ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(len, len); ctx.translate(-c[0], -c[1]);
        ctx.save(); circle(ctx, c[0], c[1], R); ctx.clip();
        ctx.fillStyle = "#0b1040"; ctx.fillRect(c[0] - R, c[1] - R, R * 2, R * 2);
        ctx.translate(c[0], c[1]); ctx.scale(M, M); ctx.translate(-c[0], -c[1]);
        // draw the grid again (magnified), only what the lens can see
        drawThumbs(ctx, lt, f, [c[0] - R / M, c[1] - R / M, c[0] + R / M, c[1] + R / M]);
        ctx.restore();
        // glass shine and rim
        ctx.save(); circle(ctx, c[0], c[1], R); ctx.clip();
        const gl = ctx.createLinearGradient(c[0] - R, c[1] - R, c[0] + R, c[1] + R); gl.addColorStop(0, "rgba(255,255,255,0.28)"); gl.addColorStop(0.45, "rgba(255,255,255,0.02)"); gl.addColorStop(1, rgba(K.cyan, 0.12));
        ctx.fillStyle = gl; ctx.fillRect(c[0] - R, c[1] - R, R * 2, R * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(c[0], c[1], R - 20, PI * 1.08, PI * 1.45); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = OUT; ctx.lineWidth = 26; circle(ctx, c[0], c[1], R + 6); ctx.stroke();
        const rim = ctx.createLinearGradient(c[0] - R, c[1] - R, c[0] + R, c[1] + R); rim.addColorStop(0, "#f4f6ff"); rim.addColorStop(0.5, K.teal); rim.addColorStop(1, K.violet2);
        ctx.strokeStyle = rim; ctx.lineWidth = 14; circle(ctx, c[0], c[1], R + 6); ctx.stroke();
        // crosshair
        ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 2; line(ctx, c[0] - 22, c[1], c[0] + 22, c[1]); ctx.stroke(); line(ctx, c[0], c[1] - 22, c[0], c[1] + 22); ctx.stroke();
        ctx.restore();
      }
      // a frame flies from the lens into Pix's eyes
      const fa = (lt - 1.86) / 0.44;
      if (fa > 0 && fa < 1) {
        const p = pixPlan(f, f.sec.t, 4, lt), from = lc.c, to = [p.x - 6, p.y - 128 * p.s - 20];
        const e = E.inOut2(fa), x = lerp(from[0], to[0], e), y = lerp(from[1], to[1], e) - 150 * sin(PI * e);
        const sc = lerp(1.1, 0.25, e);
        for (let k = 6; k >= 1; k--) { // comet trail
          const ee = Math.max(0, e - k * 0.05), tx2 = lerp(from[0], to[0], ee), ty2 = lerp(from[1], to[1], ee) - 150 * sin(PI * ee);
          ctx.globalAlpha = 0.5 - k * 0.07; ctx.fillStyle = K.cyan; circle(ctx, tx2, ty2, 14 - k); ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.save(); ctx.translate(x, y); ctx.rotate(0.5 * sin(PI * e) - 0.2); ctx.scale(sc, sc);
        ctx.save(); V.rr(ctx, -GR.tw / 2, -GR.th / 2, GR.tw, GR.th, 8); ctx.clip(); ctx.drawImage(thumbArt(idx), -GR.tw / 2, -GR.th / 2, GR.tw, GR.th); ctx.restore();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; V.rr(ctx, -GR.tw / 2, -GR.th / 2, GR.tw, GR.th, 8); ctx.stroke();
        ctx.restore();
      }
    },
    fg(L, f, lt) {
      const fa = (lt - 1.86) / 0.44;
      if (fa > 0.95 || (lt > 2.28 && lt < 2.7)) {
        const p = pixPlan(f, f.sec.t, 4, lt), a = Math.exp(-Math.max(0, lt - 2.28) * 6);
        V.glow(L, p.x, p.y - 128 * p.s, 220 * (1 + (1 - a)), K.cyan, 0.8 * a + 0.1, ADD);
        return [p.x - 460, p.y - 128 * p.s - 460, p.x + 460, p.y - 128 * p.s + 460];
      }
      return null;
    },
  };

  /* ---------------------------------------------------------------- BAR 5: glitch bug fixed */
  const MON = { x: 130, y: 140, w: 880, h: 495 };
  function frameArt() {
    return V.cache("v2frame", 880, 495, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#070a35"); sky.addColorStop(0.5, "#3a1f88"); sky.addColorStop(0.82, "#b44fb0"); sky.addColorStop(1, "#ff9ac8");
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = "#fff";
      for (let k = 0; k < 70; k++) { g.globalAlpha = 0.3 + 0.6 * rnd(k, 9); const z = 1.5 + 2 * rnd(k, 11); g.fillRect(rnd(k, 1) * w, rnd(k, 2) * h * 0.6, z, z); }
      g.globalAlpha = 1;
      for (const [col, yy, amp, lw] of [[K.teal, 120, 30, 34], [K.mint, 160, 22, 18], [K.violet2, 90, 26, 24]]) {
        g.lineCap = "round";
        for (let pass = 0; pass < 2; pass++) {
          g.strokeStyle = pass ? "rgba(255,255,255,0.45)" : rgba(col, 0.5); g.lineWidth = pass ? 3 : lw; g.beginPath();
          for (let x = -10; x <= w + 10; x += 10) { const y = yy + amp * sin(x * 0.012 + yy) + 12 * sin(x * 0.031); x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
          g.stroke();
        }
      }
      const mx = 690, my = 150;
      const gl = g.createRadialGradient(mx, my, 20, mx, my, 150); gl.addColorStop(0, rgba(K.cream, 0.55)); gl.addColorStop(1, rgba(K.cream, 0)); g.fillStyle = gl; g.fillRect(mx - 160, my - 160, 320, 320);
      g.fillStyle = K.cream; g.beginPath(); g.arc(mx, my, 64, 0, TAU); g.fill();
      g.fillStyle = "rgba(200,180,150,0.5)"; for (const [cx2, cy2, r2] of [[-20, -14, 14], [18, 12, 20], [-6, 26, 9], [26, -24, 8]]) { g.beginPath(); g.arc(mx + cx2, my + cy2, r2, 0, TAU); g.fill(); }
      g.fillStyle = "#4b2ea0"; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, 340 + 36 * sin(x * 0.011 + 1) + 14 * sin(x * 0.03)); g.lineTo(w, h); g.closePath(); g.fill();
      g.fillStyle = "#1d1b66"; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, 392 + 24 * sin(x * 0.017 - 2) + 10 * sin(x * 0.05)); g.lineTo(w, h); g.closePath(); g.fill();
      g.fillStyle = "#0e1048";
      for (let k = 0; k < 17; k++) { // pines
        const x = 30 + k * 52 + 14 * rnd(k, 31), base = 440 + 14 * sin(k * 1.7) + 20 * rnd(k, 32), th = 54 + 34 * rnd(k, 33);
        g.beginPath(); g.moveTo(x - 20, base); g.lineTo(x, base - th); g.lineTo(x + 20, base); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(x - 15, base - th * 0.45); g.lineTo(x, base - th * 1.25); g.lineTo(x + 15, base - th * 0.45); g.closePath(); g.fill();
      }
      g.fillStyle = "rgba(6,8,30,0.7)"; g.fillRect(14, h - 46, 118, 32);
      g.fillStyle = "#e9fffb"; g.font = "700 24px " + MONO; g.fillText("0412", 24, h - 22);
    });
  }
  function chanSheet(ch) { // red / green / blue only copies of the frame for the RGB split
    return V.cache("v2frame_" + ch, 880, 495, (g, w, h) => {
      g.drawImage(frameArt(), 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = ch === "r" ? "#ff0000" : ch === "g" ? "#00ff00" : "#0000ff"; g.fillRect(0, 0, w, h);
    });
  }
  function pixHand(p, side) { // side -1 = viewer's left hand, +1 = right
    const o = p.o, ang = side < 0 ? o.armL : o.armR, el = (side < 0 ? o.elbowL : o.elbowR) ?? 14, a = (ang * PI) / 180, b = ((ang - el * side) * PI) / 180;
    const sx = side * 70, sy = 22, ex = sx + side * sin(a) * 58, ey = sy + cos(a) * 58, hx = ex + side * sin(b) * 54, hy = ey + cos(b) * 54;
    const sq = o.squash || 0, hov = sin(o.t * 2.4) * 7, r = o.rot || 0;
    const px = hx * p.s * (1 + sq), py = hy * p.s * (1 - sq);
    return [p.x + px * cos(r) - py * sin(r), p.y + hov * p.s + px * sin(r) + py * cos(r)];
  }
  function bugSprite(ctx, x, y, sc, t, o) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sc * (o.sx || 1), sc * (o.sy || 1)); ctx.rotate(o.rot || 0);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (let sd = -1; sd <= 1; sd += 2) for (let k = 0; k < 3; k++) { // legs
      const ph = t * (o.legSpeed || 14) + k * 2.1 + (sd > 0 ? PI : 0), lift = sin(ph) * 6;
      const bx = sd * 14, by = -10 + k * 16, fx = sd * (46 + 4 * sin(ph)), fy = by + (k - 1) * 14 + lift;
      ctx.strokeStyle = OUT; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(sd * 34, by - 8 + lift * 0.5); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.strokeStyle = "#ffb0a0"; ctx.lineWidth = 5; ctx.stroke();
    }
    // antennae
    ctx.strokeStyle = OUT; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-8, -50); ctx.quadraticCurveTo(-26, -78, -34 + 4 * sin(t * 9), -90); ctx.moveTo(8, -50); ctx.quadraticCurveTo(26, -78, 34 - 4 * sin(t * 9 + 1), -90); ctx.stroke();
    ctx.strokeStyle = "#ffb0a0"; ctx.lineWidth = 4; ctx.stroke();
    // body
    const bg = ctx.createLinearGradient(0, -40, 0, 50); bg.addColorStop(0, "#ff7a5c"); bg.addColorStop(1, "#d9254e");
    ctx.beginPath(); ctx.ellipse(0, 6, 36, 46, 0, 0, TAU); ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = OUT; ctx.lineWidth = 4; line(ctx, 0, -38, 0, 50); ctx.stroke();
    ctx.fillStyle = OUT; for (const [dx, dy, r] of [[-18, 6, 7], [18, 6, 7], [-16, 28, 6], [16, 28, 6]]) { circle(ctx, dx, dy, r); ctx.fill(); }
    // head + googly eyes
    ctx.beginPath(); ctx.ellipse(0, -44, 24, 18, 0, 0, TAU); ctx.fillStyle = "#3a1840"; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.stroke();
    for (const sd of [-1, 1]) {
      ctx.fillStyle = "#fff"; circle(ctx, sd * 11, -48, 9.5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = OUT; circle(ctx, sd * 11 + (o.lx || 0) * 3, -48 + (o.ly || 0) * 3, 4.2); ctx.fill();
    }
    ctx.restore();
  }
  function wrenchSprite(ctx, x, y, sc, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = OUT; ctx.lineWidth = 36; line(ctx, 0, -14, 0, 92); ctx.stroke();
    ctx.strokeStyle = "#cfd6ff"; ctx.lineWidth = 22; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -44); ctx.arc(0, -44, 40, -PI / 2 + 0.5, -PI / 2 - 0.5 + TAU); ctx.closePath();
    ctx.fillStyle = "#e6e9ff"; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.stroke();
    ctx.fillStyle = K.yellow; circle(ctx, 0, 86, 8); ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
  }
  const BUG = { x0: MON.x + 380, y0: MON.y + 332 };
  function bugPos(t, lt) {
    const spotted = lt >= 1.05;
    const ph = spotted ? 1.05 : lt;
    const x = BUG.x0 + 150 * sin(ph * 1.7 + 0.4) , y = BUG.y0 + 14 * sin(ph * 4.1);
    return [x + (spotted ? 5 * sin(t * 40) * (lt < 1.51 ? 1 : 0) : 0), y];
  }
  const T_FIX = 1.51, T_SPOT = 1.05, T_GLITCH = 0.45;
  function glitchAmt(lt) {
    if (lt < 0.18) return 0;
    if (lt < 0.3) return 0.25 * sin(PI * (lt - 0.18) / 0.12);
    if (lt < T_GLITCH) return 0;
    if (lt < T_FIX) return 1;
    return Math.max(0, 1 - (lt - T_FIX) / 0.3);
  }
  const bar5 = {
    bg(L, f, lt) {
      const g = glitchAmt(lt);
      V.glow(L, MON.x + MON.w / 2, MON.y + MON.h / 2, 560, g > 0.5 ? K.red : K.violet, 0.12 + 0.08 * f.pulse, AM);
      if (lt > T_FIX) V.glow(L, MON.x + MON.w / 2, MON.y + MON.h / 2, 560, K.mint, 0.12 * Math.exp(-(lt - T_FIX) * 1.5), AM);
    },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick, gA = glitchAmt(lt);
      const en = pop(lt, 0.0, 0.5);
      // monitor
      ctx.save(); ctx.translate(MON.x + MON.w / 2, MON.y + MON.h / 2); ctx.scale(en, en); ctx.translate(-MON.x - MON.w / 2, -MON.y - MON.h / 2);
      ctx.fillStyle = "#0a0e3a"; V.rr(ctx, MON.x - 16, MON.y - 56, MON.w + 32, MON.h + 76, 26); ctx.fill();
      ctx.strokeStyle = gA > 0.5 ? K.red : "rgba(190,215,255,0.6)"; ctx.lineWidth = gA > 0.5 ? 4 : 2.5; ctx.stroke();
      mono(ctx, "frame inspector", MON.x + 6, MON.y - 20, 22, "rgba(200,225,255,0.9)");
      mono(ctx, "0412 · 00:13:12", MON.x + MON.w - 6, MON.y - 20, 22, "rgba(200,225,255,0.9)", { align: "right" });
      ctx.save(); V.rr(ctx, MON.x, MON.y, MON.w, MON.h, 14); ctx.clip();
      ctx.translate(MON.x, MON.y);
      const art = frameArt();
      if (gA > 0.01) {
        const q = Math.floor(t * 20), N = 18, sh = MON.h / N;
        const rs = 14 * gA * (0.6 + 0.4 * kick);
        ctx.fillStyle = "#000"; ctx.fillRect(0, 0, MON.w, MON.h);
        for (let j = 0; j < N; j++) {
          const on = V.rand(j, q) < 0.4 * gA + 0.08 * gA, off = on ? (V.rand(j, q + 100) - 0.5) * 120 * gA : 0;
          ctx.drawImage(art, 0, j * sh, MON.w, sh + 1, off, j * sh, MON.w, sh + 1);
        }
        ctx.save(); ctx.globalCompositeOperation = ADD;
        ctx.globalAlpha = 0.65 * gA; ctx.drawImage(chanSheet("r"), rs, 0); ctx.drawImage(chanSheet("b"), -rs, 0);
        ctx.globalAlpha = 1;
        for (let j = 0; j < 4; j++) { if (V.rand(j, q + 300) < 0.6 * gA) { ctx.fillStyle = rgba([K.cyan, K.pink, K.red, "#ffffff"][j], 0.4); ctx.fillRect(0, V.rand(j, q + 400) * MON.h, MON.w, 4 + 14 * V.rand(j, q + 500)); } }
        ctx.restore();
      } else ctx.drawImage(art, 0, 0);
      // scanlines
      ctx.fillStyle = "rgba(0,0,0,0.1)"; for (let y = 0; y < MON.h; y += 6) ctx.fillRect(0, y, MON.w, 2);
      ctx.restore(); // clip
      ctx.restore();

      // bug
      const bp = bugPos(t, lt), bx = bp[0], by = bp[1];
      const bugIn = pop(lt, T_GLITCH - 0.05, 0.4);
      const dead = lt >= T_FIX;
      if (bugIn > 0.02 && !(dead && lt > T_FIX + 0.35)) {
        const squash = dead ? clamp((lt - T_FIX) / 0.1) : 0;
        const fade = dead ? 1 - clamp((lt - T_FIX - 0.12) / 0.2) : 1;
        ctx.save(); ctx.globalAlpha = fade;
        const spotted = lt >= T_SPOT;
        bugSprite(ctx, bx, by + (1 - bugIn) * -160 + (dead ? 22 * squash : 0), 1.05 * bugIn, t, { sy: 1 - 0.78 * squash, sx: 1 + 0.5 * squash, rot: spotted && !dead ? 0.1 * sin(t * 30) : 0.05 * sin(t * 3), legSpeed: spotted ? 28 : 14, lx: sin(t * 3), ly: 0.4 });
        ctx.restore();
      }
      // detection ring
      if (lt >= T_SPOT) {
        const k = clamp((lt - T_SPOT) / 0.3), e = E.outBack(k), rr = 82 * (1 + 2.4 * (1 - e));
        const fixed = lt >= T_FIX, col = fixed ? K.mint : K.red;
        const sc2 = fixed ? 1 - 0.55 * ramp(lt, T_FIX + 0.05, T_FIX + 0.35, E.inOut2) : 1;
        const cx = bx, cy = by - 6;
        ctx.save(); ctx.translate(cx, cy); ctx.scale(sc2, sc2); ctx.translate(-cx, -cy);
        ctx.globalAlpha = clamp(k * 2);
        ctx.strokeStyle = col; ctx.lineWidth = 7; circle(ctx, cx, cy, rr); ctx.stroke();
        ctx.lineWidth = 3; ctx.setLineDash([14, 12]); ctx.lineDashOffset = -t * 60; circle(ctx, cx, cy, rr + 16); ctx.stroke(); ctx.setLineDash([]);
        ctx.lineWidth = 4; for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; line(ctx, cx + cos(a) * (rr + 24), cy + sin(a) * (rr + 24), cx + cos(a) * (rr + 46), cy + sin(a) * (rr + 46)); ctx.stroke(); }
        ctx.restore();
        // label chip
        const lk = pop(lt, T_SPOT + 0.12, 0.35);
        ctx.save(); ctx.translate(cx + 78, cy - 118); ctx.scale(lk, lk);
        ctx.fillStyle = col; V.rr(ctx, 0, -24, fixed ? 168 : 190, 42, 12); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
        mono(ctx, fixed ? "✓ FIXED" : "⚠ BUG #412", 14, 6, 22, fixed ? OUT : "#fff");
        ctx.restore();
      }
      // warning banner
      if (lt > 0.62 && lt < T_FIX + 0.12) {
        const wk = pop(lt, 0.62, 0.3), bl = 0.55 + 0.45 * (V.blink(t, 2.5));
        ctx.save(); ctx.translate(MON.x + 12, MON.y + 12); ctx.scale(wk, wk);
        ctx.fillStyle = rgba(K.red, 0.9 * bl); V.rr(ctx, 0, 0, 330, 40, 10); ctx.fill();
        mono(ctx, "⚠ ARTEFACT DETECTED", 14, 28, 20, "#fff");
        ctx.restore();
      } else if (lt >= T_FIX + 0.12) {
        const wk = pop(lt, T_FIX + 0.12, 0.35);
        ctx.save(); ctx.translate(MON.x + 12, MON.y + 12); ctx.scale(wk, wk);
        ctx.fillStyle = rgba(K.mint, 0.92); V.rr(ctx, 0, 0, 330, 40, 10); ctx.fill();
        mono(ctx, "✓ FRAME 0412 CLEAN", 14, 28, 20, OUT);
        ctx.restore();
      }

      // log panel
      {
        const lx = 1060, ly = 140, lw = 520, lh = 340, lk = pop(lt, 0.1, 0.5);
        ctx.save(); ctx.translate(lx + lw / 2, ly + lh / 2); ctx.scale(lk, lk); ctx.translate(-lx - lw / 2, -ly - lh / 2);
        ctx.fillStyle = "rgba(6,9,36,0.88)"; V.rr(ctx, lx, ly, lw, lh, 22); ctx.fill(); ctx.strokeStyle = "rgba(190,215,255,0.45)"; ctx.lineWidth = 2; ctx.stroke();
        mono(ctx, "debug.log", lx + 26, ly + 42, 22, "rgba(200,225,255,0.85)");
        const L = [
          [0.05, "> inspect frames/0412.png", "#e9fffb"], [0.5, "! artefact: 1 (bug, legs=6)", K.red], [T_SPOT, "> locate  x=412 y=288", K.yellow],
          [1.25, "> patch --fix 0412", K.cyan], [T_FIX + 0.1, "✓ 0412 clean", K.mint], [T_FIX + 0.35, "✓ track ok · 0 bugs left", K.mint],
        ];
        L.forEach((r, i) => { const s2 = V.typed(r[1], r[0], 44, lt); if (s2) mono(ctx, s2, lx + 26, ly + 90 + i * 40, 22, r[2]); });
        const cl = L.findIndex((r) => lt < r[0] + r[1].length / 44);
        if (V.blink(t, 2) && cl !== 0) { /* cursor */ ctx.fillStyle = "#e9fffb"; ctx.fillRect(lx + 26 + (L[Math.max(0, cl < 0 ? 5 : cl - 1)][1].length) * 13.4 + 6, ly + 90 + Math.max(0, cl < 0 ? 5 : cl - 1) * 40 - 18, 12, 24); }
        ctx.restore();
      }

      // timeline
      {
        const tx0 = 130, ty0 = 668, tw = 1450, th = 214, tk = pop(lt, 0.15, 0.5);
        ctx.save(); ctx.translate(tx0 + tw / 2, ty0 + th / 2); ctx.scale(tk, tk); ctx.translate(-tx0 - tw / 2, -ty0 - th / 2);
        ctx.fillStyle = "rgba(8,12,44,0.85)"; V.rr(ctx, tx0, ty0, tw, th, 22); ctx.fill(); ctx.strokeStyle = "rgba(190,215,255,0.45)"; ctx.lineWidth = 2; ctx.stroke();
        const sweep = ramp(lt, T_FIX + 0.05, 2.3, E.inOut2);
        const tracks = [["V1", 0], ["FX", 1], ["A1", 2]];
        tracks.forEach(([nm, r]) => {
          const y = ty0 + 26 + r * 58;
          mono(ctx, nm, tx0 + 20, y + 32, 20, "rgba(200,225,255,0.8)");
          if (r === 0) {
            for (let c = 0; c < 12; c++) {
              const x = tx0 + 70 + c * 111, bad = c === 6, edge = x + 100 - tx0 - 70;
              const good = lt >= T_FIX && sweep * (tw - 80) > x - tx0 - 70;
              let col = c % 2 ? K.violet : K.blue;
              if (bad && lt >= T_GLITCH + 0.15) col = lt >= T_FIX ? K.mint : K.red;
              else if (good) col = K.mint;
              ctx.fillStyle = col; V.rr(ctx, x, y, 102, 44, 9); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
              if (bad && lt >= T_GLITCH + 0.15) {
                const bl = lt < T_FIX ? (0.5 + 0.5 * V.blink(t, 4)) : 1;
                mono(ctx, lt >= T_FIX ? "✓" : "⚠", x + 51, y + 31, 26, lt >= T_FIX ? OUT : "#fff", { align: "center", alpha: bl });
              }
            }
          } else if (r === 1) {
            for (const [a, b, col] of [[0, 3.3, K.pink], [4.1, 7.2, K.teal], [8, 11.6, K.violet2]]) { ctx.fillStyle = rgba(col, 0.75); V.rr(ctx, tx0 + 70 + a * 111, y + 6, (b - a) * 111, 32, 8); ctx.fill(); }
          } else {
            ctx.fillStyle = rgba(K.cyan, 0.8);
            for (let i = 0; i < 96; i++) { const h2 = 4 + 34 * clamp(V.av("rms", t + (i - 48) * 0.045) * 0.9); ctx.fillRect(tx0 + 70 + i * 14, y + 22 - h2 / 2, 8, h2); }
          }
        });
        // playhead
        const phx = tx0 + 70 + clamp((lt + 0.2) / 2.6) * 1300;
        ctx.fillStyle = "#fff"; ctx.fillRect(phx - 1.5, ty0 + 10, 3, th - 20);
        ctx.beginPath(); ctx.moveTo(phx - 11, ty0 + 8); ctx.lineTo(phx + 11, ty0 + 8); ctx.lineTo(phx, ty0 + 24); ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // wrench from Pix to the bug
      const fl = (lt - 1.21) / (T_FIX - 1.21);
      if (fl > 0 && fl < 1) {
        const pl = pixPlan(f, f.sec.t, 5, lt), h = pixHand(pl, 1), e = E.inOut2(fl);
        const x = lerp(h[0], bx, e), y = lerp(h[1], by, e) - 260 * sin(PI * e);
        wrenchSprite(ctx, x, y, 0.9, e * TAU * 2.5);
      } else if (lt >= T_FIX && lt < T_FIX + 0.6) {
        const a = lt - T_FIX;
        ctx.save(); ctx.globalAlpha = 1 - clamp(a / 0.6);
        wrenchSprite(ctx, bx + 40 * a, by - 70 * a + 700 * a * a * 0.5, 0.9, 0.4 + a * 5);
        ctx.restore();
      }
      // fix burst
      if (lt >= T_FIX && lt < T_FIX + 1.0) {
        const a = lt - T_FIX;
        ctx.save(); ctx.globalCompositeOperation = ADD;
        ctx.strokeStyle = K.mint; ctx.globalAlpha = (1 - a) * 0.9; ctx.lineWidth = 8 * (1 - a); circle(ctx, bx, by, 40 + 300 * E.out3(a)); ctx.stroke();
        for (let i = 0; i < 18; i++) {
          const an = (i / 18) * TAU + rnd(i, 3), sp = 160 + 260 * rnd(i, 4);
          const px = bx + cos(an) * sp * E.out3(a) * 0.9, py = by + sin(an) * sp * E.out3(a) * 0.9 + 200 * a * a;
          ctx.globalAlpha = 1 - a; ctx.fillStyle = [K.mint, K.cream, K.cyan, K.yellow][i % 4]; ctx.fillRect(px - 3, py - 3, 7, 7);
        }
        ctx.restore();
        for (let i = 0; i < 5; i++) { const an = i * 1.3 + 0.4; sparkle(ctx, bx + cos(an) * 90 * E.out3(a), by + sin(an) * 70 * E.out3(a) - 30, 18 * (1 - a), "#ffffff", 1 - a); }
      }
    },
    fg(L, f, lt) {
      let r = null;
      const bp = bugPos(f.t, lt);
      if (lt >= T_FIX && lt < T_FIX + 0.8) { V.glow(L, bp[0], bp[1], 300, K.mint, 0.9 * Math.exp(-(lt - T_FIX) * 4), ADD); r = [bp[0] - 310, bp[1] - 310, bp[0] + 310, bp[1] + 310]; }
      if (lt >= T_SPOT && lt < T_FIX) { V.glow(L, bp[0], bp[1], 200, K.red, 0.35 + 0.2 * f.pulse, ADD); r = [bp[0] - 210, bp[1] - 210, bp[0] + 210, bp[1] + 210]; }
      return r;
    },
  };

  /* ---------------------------------------------------------------- BAR 6: loop, run 2, run 3 */
  const LOOP = { x: 560, y: 480, R: 200 };
  const RUNS = [{ t: 0.0, sp: 1.0, tag: "2.4 s" }, { t: 0.6, sp: 1.8, tag: "1.3 s" }, { t: 1.2, sp: 3.0, tag: "0.8 s" }];
  const CARD = { x: 1050, y: 120, w: 420, h: 236, gap: 14 };
  function runIdx(lt) { return lt >= 1.2 ? 2 : lt >= 0.6 ? 1 : 0; }
  /** spin angle of the loop emblem: one extra turn at every new run */
  function loopAngle(lt, t) {
    return -t * 1.2 + -(E.inOut3(clamp((lt - 0.6) / 0.5)) + E.inOut3(clamp((lt - 1.2) / 0.5)) * 2) * TAU + -ramp(lt, 1.8, 2.4, E.in2) * TAU * 1.5;
  }
  function rewindAmt(lt) { return Math.max(sin(PI * clamp((lt - 0.46) / 0.2)), sin(PI * clamp((lt - 1.06) / 0.2))); }
  function miniScene(ctx, tau, w, h, f) {
    // tau: loop phase 0..1, the same little scene every run: clapper, ring of light, travelling spark
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#0b1048"); g.addColorStop(1, "#3a1f88");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.58;
    const ang = kf(tau, [[0, -0.7], [0.45, -0.7], [0.55, 0, E.in3], [0.62, -0.1, E.out2], [0.7, 0, E.in2], [1, 0]]);
    const ra = clamp((tau - 0.52) / 0.48);
    if (ra > 0) { ctx.strokeStyle = rgba(K.teal, 1 - ra); ctx.lineWidth = 6 * (1 - ra) + 1; circle(ctx, cx, cy - 10, 20 + 150 * E.out3(ra)); ctx.stroke(); }
    ctx.save(); ctx.translate(cx - 56, cy - 28);
    V.rr(ctx, 0, 0, 112, 70, 8); ctx.fillStyle = "#2a3496"; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = K.mint; ctx.fillRect(10, 22, 30, 7); ctx.fillStyle = K.pink; ctx.fillRect(10, 38, 60, 7); ctx.fillStyle = K.cream; ctx.fillRect(10, 54, 44, 6);
    ctx.save(); ctx.translate(0, -4); ctx.rotate(ang);
    ctx.fillStyle = K.cream; V.rr(ctx, 0, -18, 112, 18, 5); ctx.fill(); ctx.strokeStyle = OUT; ctx.stroke();
    ctx.fillStyle = OUT; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(8 + i * 28, -18); ctx.lineTo(24 + i * 28, -18); ctx.lineTo(16 + i * 28, 0); ctx.lineTo(0 + i * 28, 0); ctx.closePath(); ctx.fill(); }
    ctx.restore(); ctx.restore();
    const sp = (tau * 1.0) % 1;
    for (let i = 0; i < 5; i++) { const q = clamp(sp - i * 0.03) , x = 20 + (w - 40) * q, y = h * 0.2 + 20 * sin(q * 9); ctx.fillStyle = rgba(K.cyan, 0.8 - i * 0.15); circle(ctx, x, y, 7 - i); ctx.fill(); }
  }
  function cardTau(i, lt, f) {
    const r = RUNS[i]; if (lt < r.t) return 0;
    let tt = (lt - r.t) * r.sp / 1.2; // base loop length 1.2 s at 1x
    // rewind: time runs backwards for a moment at each new run
    return ((tt % 1) + 1) % 1;
  }
  const bar6 = {
    bg(L, f, lt) {
      const ri = runIdx(lt), cols = [K.teal, K.violet2, K.pink];
      V.glow(L, LOOP.x, LOOP.y, 520, cols[ri], 0.22 + 0.1 * f.pulse, AM);
      for (const k of kickAges(f.t, 0.8)) {
        const a = k.age; L.globalAlpha = (1 - a / 0.8) * 0.4; L.strokeStyle = cols[ri]; L.lineWidth = 36 * (1 - a / 1.1);
        circle(L, LOOP.x, LOOP.y, LOOP.R + 40 + 520 * E.out3(a / 0.8)); L.stroke();
      }
      L.globalAlpha = 1;
    },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick, ri = runIdx(lt);
      const ang = loopAngle(lt, t), rw = rewindAmt(lt);
      const en = pop(lt, 0.0, 0.55);
      // loop emblem
      ctx.save(); ctx.translate(LOOP.x, LOOP.y); ctx.scale(en * (1 + 0.04 * kick), en * (1 + 0.04 * kick));
      // number plate
      const R = LOOP.R;
      ctx.fillStyle = "rgba(8,12,44,0.72)"; circle(ctx, 0, 0, R - 26); ctx.fill();
      ctx.strokeStyle = "rgba(190,215,255,0.35)"; ctx.lineWidth = 2; circle(ctx, 0, 0, R - 26); ctx.stroke();
      // two chasing arrows with fading trails
      for (let a = 0; a < 2; a++) {
        const base = ang + a * PI;
        for (let k = 8; k >= 0; k--) { // trail
          const tail = base - k * 0.07 * (1 + Math.abs(sin(0)) );
          ctx.strokeStyle = rgba(a ? K.pink : K.teal, 0.1 + (8 - k) * 0.02 * 0); ctx.globalAlpha = 0.5 * (1 - k / 9); ctx.lineWidth = 34;
          ctx.beginPath(); ctx.arc(0, 0, R, tail - 1.15, tail - 0.1); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        const gr = ctx.createLinearGradient(-R, 0, R, 0); gr.addColorStop(0, a ? K.pink : K.teal); gr.addColorStop(1, a ? K.violet2 : K.cyan);
        ctx.lineCap = "round"; ctx.strokeStyle = OUT; ctx.lineWidth = 46; ctx.beginPath(); ctx.arc(0, 0, R, base - 1.25, base - 0.08); ctx.stroke();
        ctx.strokeStyle = gr; ctx.lineWidth = 32; ctx.stroke();
        // arrow head
        const hx = cos(base - 0.06) * R, hy = sin(base - 0.06) * R;
        ctx.save(); ctx.translate(hx, hy); ctx.rotate(base - 0.06);
        ctx.beginPath(); ctx.moveTo(-34, -4); ctx.lineTo(34, -4); ctx.lineTo(0, 46); ctx.closePath();
        ctx.fillStyle = a ? K.pink : K.teal; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.stroke();
        ctx.restore();
      }
      // number (flips on every new run)
      const num = ri + 1, tch = RUNS[ri].t, fk = clamp((lt - tch) / 0.35);
      const flip = ri === 0 ? en : Math.abs(cos(E.out3(fk) * PI * 0.5 * 0 + (1 - E.outBack(fk)) * PI * 0.5));
      ctx.save(); ctx.scale(1, ri === 0 ? 1 : clamp(0.15 + 0.85 * E.outBack(fk), 0, 1.15));
      V.text(ctx, String(num), 0, 74, { size: 220, weight: 900, align: "center", color: "#fff", stroke: OUT, strokeW: 14 });
      ctx.restore();
      mono(ctx, "RUN", 0, -84, 34, K.cyan, { align: "center", spacing: 8 });
      // outer ring: one segment per run, lit as the runs start
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const lit = ri >= i, a0 = -PI / 2 + i * TAU / 3 + 0.12 + t * 0.15, a1 = a0 + TAU / 3 - 0.24, col = [K.teal, K.violet2, K.pink][i];
        ctx.strokeStyle = lit ? col : "rgba(190,215,255,0.22)"; ctx.lineWidth = lit ? 10 + (i === ri ? 5 * kick : 0) : 5;
        ctx.beginPath(); ctx.arc(0, 0, R + 70, a0, a1); ctx.stroke();
      }
      ctx.restore();
      // speed tag under the emblem
      {
        const tk = pop(lt, RUNS[ri].t + 0.1, 0.4), x0 = LOOP.x, y0 = LOOP.y + R + 64;
        ctx.save(); ctx.translate(x0, y0); ctx.scale(tk, tk);
        ctx.fillStyle = [K.teal, K.violet2, K.pink][ri]; V.rr(ctx, -150, -34, 300, 62, 31); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.stroke();
        mono(ctx, `speed ×${RUNS[ri].sp.toFixed(1)}`, 0, 9, 32, OUT, { align: "center" });
        ctx.restore();
      }
      // rewind chevrons
      if (rw > 0.02) {
        ctx.save(); ctx.globalAlpha = rw;
        const x0 = LOOP.x - 130, y0 = LOOP.y - R - 52;
        ctx.fillStyle = "rgba(8,12,44,0.85)"; V.rr(ctx, x0, y0 - 30, 260, 60, 30); ctx.fill(); ctx.strokeStyle = K.yellow; ctx.lineWidth = 4; ctx.stroke();
        for (let i = 0; i < 2; i++) { ctx.fillStyle = K.yellow; ctx.beginPath(); const bx = x0 + 40 + i * 36 + ((f.beat * 4) % 1) * 0; ctx.moveTo(bx + 26, y0 - 18); ctx.lineTo(bx, y0); ctx.lineTo(bx + 26, y0 + 18); ctx.closePath(); ctx.fill(); }
        mono(ctx, "REWIND", x0 + 120, y0 + 9, 26, K.yellow);
        ctx.restore();
        // vhs tracking noise bars across the emblem
        ctx.save(); ctx.globalAlpha = 0.55 * rw; ctx.globalCompositeOperation = ADD;
        const q = Math.floor(t * 30);
        for (let i = 0; i < 6; i++) { ctx.fillStyle = [K.cyan, K.pink, "#ffffff"][i % 3]; ctx.fillRect(LOOP.x - 330 + (V.rand(i, q) - 0.5) * 60, LOOP.y - 220 + V.rand(i, q + 9) * 440, 660, 3 + 10 * V.rand(i, q + 3)); }
        ctx.restore();
      }
      // run cards
      for (let i = 0; i < 3; i++) {
        const r = RUNS[i], cy0 = CARD.y + i * (CARD.h + CARD.gap), cx0 = CARD.x;
        const ck = pop(lt, r.t, 0.45); if (ck < 0.01) continue;
        const slide = (1 - ck) * 500;
        ctx.save(); ctx.translate(slide, 0);
        ctx.fillStyle = "rgba(8,12,44,0.85)"; V.rr(ctx, cx0, cy0, CARD.w, CARD.h, 20); ctx.fill();
        const active = i === ri;
        ctx.strokeStyle = active ? [K.teal, K.violet2, K.pink][i] : "rgba(190,215,255,0.4)"; ctx.lineWidth = active ? 4 : 2; ctx.stroke();
        mono(ctx, `run ${i + 1}`, cx0 + 22, cy0 + 36, 24, "#e9fffb");
        if (i < ri) { ctx.fillStyle = K.mint; ctx.strokeStyle = OUT; ctx.lineWidth = 3; circle(ctx, cx0 + 112, cy0 + 28, 13); ctx.fill(); ctx.stroke(); ctx.strokeStyle = OUT; ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(cx0 + 106, cy0 + 28); ctx.lineTo(cx0 + 111, cy0 + 33); ctx.lineTo(cx0 + 119, cy0 + 23); ctx.stroke(); }
        mono(ctx, `×${r.sp.toFixed(1)}  ${r.tag}`, cx0 + CARD.w - 22, cy0 + 36, 22, [K.teal, K.violet2, K.pink][i], { align: "right" });
        ctx.save(); V.rr(ctx, cx0 + 16, cy0 + 52, CARD.w - 32, CARD.h - 72, 10); ctx.clip();
        ctx.translate(cx0 + 16, cy0 + 52);
        const tau = cardTau(i, lt, f), pw = CARD.w - 32, ph = CARD.h - 72;
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, ph); ctx.clip();
        miniScene(ctx, rw > 0.05 && active ? (1 - tau) : tau, pw, ph, f);
        if (rw > 0.05) { ctx.fillStyle = `rgba(255,255,255,${0.12 * rw})`; ctx.fillRect(0, 0, pw, ph); }
        ctx.restore();
        // progress bar
        ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.fillRect(0, ph - 8, pw, 8); ctx.fillStyle = [K.teal, K.violet2, K.pink][i]; ctx.fillRect(0, ph - 8, pw * tau, 8);
        ctx.restore();
        ctx.restore();
      }
    },
    over(ctx, f, lt) { /* nothing in front of Pix */ },
  };

  /* ---------------------------------------------------------------- BAR 7: effort dial, shades, riser */
  const DIAL = { x: 600, y: 640, R: 340 };
  const DIAL_SEG = [["LOW", K.teal], ["MEDIUM", K.mint], ["HIGH", K.yellow], ["EXTRA HIGH", K.pink]];
  function needleVal(lt, t) { // 0..1 across the dial
    const v = kf(lt, [[0, 0.1], [0.3, 0.46, E.outBack], [0.62, 0.64, E.outBack], [1.0, 0.78, E.outBack], [1.2, 1.04, E.out3], [1.5, 0.99, E.inOut2]]);
    const vib = lt > 1.2 ? sin(t * 52) * (0.006 + 0.012 * ramp(lt, 1.5, 2.3, E.in2)) : 0;
    return v + vib;
  }
  const PX7 = { x: 1330, y: 610 };
  function orbitStars(ctx, f, lt, front) {
    const t = f.t, k = ramp(lt, 1.4, 2.3, E.in2), sp = 1 + 2.5 * k, en = pop(lt, 0.3, 0.5);
    for (let i = 0; i < 10; i++) {
      const ph = t * 1.5 * sp + (i / 10) * TAU, ox = cos(ph) * 360 * en, oy = sin(ph) * 90 * en - 70 + 24 * sin(i * 3);
      if ((sin(ph) > 0) !== front) continue;
      const x = PX7.x + ox, y = PX7.y + oy, r = (13 + 10 * rnd(i, 3) + 8 * f.pulse) * en;
      // short motion trail
      for (let q = 1; q <= 4; q++) {
        const p2 = ph - q * 0.09 * sp, tx2 = PX7.x + cos(p2) * 360 * en, ty2 = PX7.y + sin(p2) * 90 * en - 70 + 24 * sin(i * 3);
        ctx.globalAlpha = 0.5 - q * 0.11; ctx.fillStyle = [K.yellow, K.cyan, K.pink][i % 3]; circle(ctx, tx2, ty2, r * 0.35 * (1 - q * 0.15)); ctx.fill();
      }
      ctx.globalAlpha = 1;
      V.glow(ctx, x, y, r * 2.8, [K.yellow, K.cyan, K.pink][i % 3], 0.7, ADD);
      sparkle(ctx, x, y, r, "#ffffff", 1);
    }
  }
  const bar7 = {
    bg(L, f, lt) {
      const t = f.t, k = ramp(lt, 1.5, 2.3, E.in2);
      V.glow(L, PX7.x, 600, 520 + 300 * k, K.violet, 0.28 + 0.4 * k, AM);
      V.glow(L, DIAL.x, DIAL.y - 60, 560, K.pink, 0.1 + 0.2 * ramp(lt, 1.1, 1.6), AM);
      // spotlight cones onto Pix
      for (let b = 0; b < 2; b++) {
        const ox = b ? 1750 : 900, oy = -40, tx = 1330, ty = 800, an = Math.atan2(ty - oy, tx - ox), len = Math.hypot(tx - ox, ty - oy) + 240;
        for (let c = 0; c < 4; c++) {
          L.save(); L.translate(ox, oy); L.rotate(an + 0.015 * sin(t + b));
          const gr = L.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, rgba(b ? K.pink : K.cyan, 0.2)); gr.addColorStop(1, rgba(b ? K.pink : K.cyan, 0));
          const sp = 0.07 + 0.03 * c; L.fillStyle = gr; L.beginPath(); L.moveTo(0, 0); L.lineTo(len, -len * Math.tan(sp)); L.lineTo(len, len * Math.tan(sp)); L.closePath(); L.fill(); L.restore();
        }
      }
      // stage ellipse under Pix
      L.save(); L.translate(PX7.x, 890); L.scale(1, 0.22); V.glow(L, 0, 0, 420, K.cyan, 0.4, AM); L.restore();
      for (const k2 of kickAges(f.t, 0.8)) {
        const a = k2.age; L.globalAlpha = (1 - a / 0.8) * (0.35 + 0.3 * ramp(lt, 1.4, 2.2)); L.strokeStyle = [K.pink, K.cyan, K.violet2][k2.i % 3]; L.lineWidth = 40 * (1 - a / 1.1);
        circle(L, PX7.x, PX7.y, 120 + 700 * E.out3(a / 0.8)); L.stroke();
      }
      if (k > 0.02) { // riser: extra rings on every eighth note
        const per = 0.3 / (1 + k);
        for (let q = 0; q < 4; q++) {
          const a = ((t % per) / per + q) * 0.25, e = a; L.globalAlpha = k * 0.5 * (1 - e); L.strokeStyle = [K.cyan, K.pink, "#ffffff", K.yellow][q]; L.lineWidth = 24 * (1 - e);
          circle(L, PX7.x, PX7.y, 80 + 900 * E.out2(e)); L.stroke();
        }
      }
      L.globalAlpha = 1;
    },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick, pulse = f.pulse;
      const en = pop(lt, 0.0, 0.55), R = DIAL.R;
      const val = needleVal(lt, t), na = PI + clamp(val, -0.05, 1.08) * PI;
      ctx.save(); ctx.translate(DIAL.x, DIAL.y); ctx.scale(en, en);
      // dial plate
      ctx.fillStyle = "rgba(8,12,44,0.78)"; ctx.beginPath(); ctx.arc(0, 0, R + 54, PI, TAU); ctx.lineTo(R + 54, 80); ctx.lineTo(-R - 54, 80); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(190,215,255,0.5)"; ctx.lineWidth = 2.5; ctx.stroke();
      // coloured segments
      ctx.lineCap = "butt";
      DIAL_SEG.forEach(([nm, col], i) => {
        const a0 = PI + (i / 4) * PI + 0.015, a1 = PI + ((i + 1) / 4) * PI - 0.015, lit = val * 4 > i ? 1 : 0.28;
        ctx.strokeStyle = OUT; ctx.lineWidth = 66; ctx.beginPath(); ctx.arc(0, 0, R - 20, a0, a1); ctx.stroke();
        ctx.strokeStyle = rgba(col, lit); ctx.lineWidth = 52; ctx.stroke();
        const am = (a0 + a1) / 2;
        ctx.save(); ctx.translate(cos(am) * (R - 20), sin(am) * (R - 20)); ctx.rotate(am + PI / 2);
        V.text(ctx, nm, 0, 8, { size: 23, weight: 800, align: "center", color: OUT, font: MONO });
        ctx.restore();
      });
      // ticks
      ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 3; ctx.beginPath();
      for (let i = 0; i <= 40; i++) { const a = PI + (i / 40) * PI, r0 = R - 62, r1 = R - 62 - (i % 10 === 0 ? 24 : 12); ctx.moveTo(cos(a) * r0, sin(a) * r0); ctx.lineTo(cos(a) * r1, sin(a) * r1); }
      ctx.stroke();
      // needle
      ctx.save(); ctx.rotate(na);
      const maxed = val > 0.97;
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(-26, -13); ctx.lineTo(R - 54, -4); ctx.lineTo(R - 54, 4); ctx.lineTo(-26, 13); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = OUT; ctx.stroke();
      ctx.fillStyle = maxed ? "#fff" : K.cream; ctx.beginPath(); ctx.moveTo(-18, -8); ctx.lineTo(R - 62, -2.5); ctx.lineTo(R - 62, 2.5); ctx.lineTo(-18, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#fff"; ctx.strokeStyle = OUT; ctx.lineWidth = 8; circle(ctx, 0, 0, 30); ctx.fill(); ctx.stroke();
      ctx.fillStyle = maxed ? K.pink : K.cyan; circle(ctx, 0, 0, 12 + 3 * pulse); ctx.fill();
      // readout
      const ro = lt > 1.2 ? "EXTRA HIGH" : lt > 0.62 ? "HIGH" : "MEDIUM";
      ctx.fillStyle = "rgba(6,9,36,0.9)"; V.rr(ctx, -190, 60, 380, 108, 24); ctx.fill(); ctx.strokeStyle = maxed ? K.pink : "rgba(190,215,255,0.5)"; ctx.lineWidth = maxed ? 4 : 2.5; ctx.stroke();
      mono(ctx, "EFFORT", 0, 98, 24, "rgba(200,225,255,0.85)", { align: "center", spacing: 6 });
      V.text(ctx, ro, 0, 148, { size: 46, weight: 900, align: "center", color: maxed ? K.pink : "#fff" });
      ctx.restore();
      // boredom chip
      {
        const bk = pop(lt, 1.5, 0.4);
        if (bk > 0.01) {
          const bx = 1040, by = 250;
          ctx.save(); ctx.translate(bx, by); ctx.scale(bk, bk); ctx.rotate(0.05);
          ctx.fillStyle = "rgba(8,12,44,0.9)"; V.rr(ctx, -200, -36, 400, 72, 22); ctx.fill(); ctx.strokeStyle = K.mint; ctx.lineWidth = 3.5; ctx.stroke();
          mono(ctx, "zzz", -176, 10, 30, "rgba(200,225,255,0.55)");
          ctx.strokeStyle = K.red; ctx.lineWidth = 5; ctx.lineCap = "round"; line(ctx, -184, 14, -102, -14); ctx.stroke();
          mono(ctx, "boredom", -84, 10, 28, "#fff"); mono(ctx, "0%", 150, 10, 32, K.mint, { align: "right" });
          ctx.restore();
        }
      }
      orbitStars(ctx, f, lt, false);
    },
    over(ctx, f, lt) {
      const t = f.t, k = ramp(lt, 1.25, 2.15, E.in2);
      orbitStars(ctx, f, lt, true);
      // sparks flying off the needle once the dial is maxed
      if (lt > 1.2) {
        const R2 = DIAL.R - 54, tipx = DIAL.x + R2 * cos(PI + 0.99 * PI), tipy = DIAL.y + R2 * sin(PI + 0.99 * PI);
        ctx.save(); ctx.globalCompositeOperation = ADD;
        for (let i = 0; i < 16; i++) {
          const per = 0.45, a = ((t + rnd(i, 1) * per) % per) / per, an = -PI * (0.2 + 0.6 * rnd(i, 2)) + 0.3;
          const x = tipx + cos(an) * 220 * a * (0.5 + rnd(i, 3)), y = tipy + sin(an) * 220 * a * (0.5 + rnd(i, 3)) + 260 * a * a;
          ctx.globalAlpha = (1 - a) * clamp((lt - 1.2) / 0.1); ctx.fillStyle = [K.yellow, K.pink, "#ffffff"][i % 3]; ctx.fillRect(x - 3, y - 3, 6, 6);
        }
        ctx.restore();
      }
      if (k > 0.02) {
        // energy flowing into Pix
        ctx.save(); ctx.globalCompositeOperation = ADD; ctx.lineCap = "round";
        for (let i = 0; i < 44; i++) {
          const ph = ((t * (0.9 + 1.4 * rnd(i, 2)) * (1 + k) + rnd(i, 3)) % 1), an = (i / 44) * TAU + rnd(i, 1);
          const r1 = 980 * Math.pow(1 - ph, 1.6) + 70, r2 = 980 * Math.pow(Math.max(0, 1 - ph - 0.06), 1.6) + 70;
          const x1 = PX7.x + cos(an) * r1, y1 = PX7.y - 40 + sin(an) * r1 * 0.72, x2 = PX7.x + cos(an) * r2, y2 = PX7.y - 40 + sin(an) * r2 * 0.72;
          ctx.globalAlpha = k * (0.25 + 0.75 * ph); ctx.lineWidth = 2 + 5 * ph * k; ctx.strokeStyle = [K.cyan, "#ffffff", K.pink, K.yellow][i % 4];
          line(ctx, x1, y1, x2, y2); ctx.stroke();
        }
        ctx.restore();
        // white-out rim and final glow
        const g = ctx.createRadialGradient(960, 540, 380, 960, 540, 1150); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, `rgba(255,255,255,${0.8 * k})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = `rgba(255,255,255,${0.16 * ramp(lt, 1.95, 2.35, E.in2)})`; ctx.fillRect(0, 0, W, H);
      }
    },
  };

  const BARS = [bar0, bar1, bar2, bar3, bar4, bar5, bar6, bar7];

  /* ------------------------------------------------------------ toolbar HUD */
  const TOOLCOL = [K.mint, K.violet2, K.pink, K.cyan, K.teal, K.red, K.yellow, K.pink];
  function toolIcon(ctx, i, col) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath();
    if (i === 0) { // clapperboard
      ctx.rect(-11, -2, 22, 14); ctx.moveTo(-12, -5); ctx.lineTo(11, -12); ctx.moveTo(-4, -7); ctx.lineTo(-1, -2); ctx.moveTo(4, -9); ctx.lineTo(7, -2); ctx.stroke();
    } else if (i === 1) { // pen path with anchors
      ctx.moveTo(-12, 8); ctx.bezierCurveTo(-8, -14, 2, 18, 12, -8); ctx.stroke(); ctx.fillRect(-15, 5, 6, 6); ctx.fillRect(9, -11, 6, 6);
    } else if (i === 2) { // gradient circle
      ctx.arc(0, 0, 12, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 12, PI / 2, PI * 1.5); ctx.closePath(); ctx.fill();
    } else if (i === 3) { // layers
      for (let k = 0; k < 3; k++) { ctx.moveTo(0, -12 + k * 7); ctx.lineTo(13, -6 + k * 7); ctx.lineTo(0, 0 + k * 7); ctx.lineTo(-13, -6 + k * 7); ctx.closePath(); } ctx.stroke();
    } else if (i === 4) { // frame grid
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) ctx.rect(-12 + a * 14, -12 + b * 14, 10, 10); ctx.stroke();
    } else if (i === 5) { // bug
      ctx.ellipse(0, 3, 7, 9, 0, 0, TAU); ctx.moveTo(-5, -9); ctx.lineTo(-9, -14); ctx.moveTo(5, -9); ctx.lineTo(9, -14);
      for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.moveTo(sd * 7, -1 + k * 6); ctx.lineTo(sd * 13, -3 + k * 7); } ctx.stroke();
    } else if (i === 6) { // loop arrow
      ctx.arc(0, 0, 11, -0.4, TAU - 1.0); ctx.stroke(); ctx.beginPath(); ctx.moveTo(8, -11); ctx.lineTo(13, -3); ctx.lineTo(3, -4); ctx.closePath(); ctx.fill();
    } else { // dial
      ctx.arc(0, 4, 13, PI, TAU); ctx.moveTo(0, 4); ctx.lineTo(8, -6); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 4, 3, 0, TAU); ctx.fill();
    }
  }
  function toolbar(ctx, f, st, bar, lt) {
    const bw = 408, bh = 58, x0 = 960 - bw / 2, y0 = 16, en = pop(st, 0.0, 0.5);
    if (en < 0.01) return;
    ctx.save(); ctx.translate(960, y0 + bh / 2); ctx.scale(en, en); ctx.translate(-960, -y0 - bh / 2);
    ctx.fillStyle = "rgba(8,12,44,0.72)"; V.rr(ctx, x0, y0, bw, bh, bh / 2); ctx.fill();
    ctx.strokeStyle = "rgba(190,215,255,0.4)"; ctx.lineWidth = 2; ctx.stroke();
    const act = bar > 0 ? bar - 1 + E.inOut2(clamp((lt + 0.12) / 0.38)) : 0;
    const ai = Math.round(act), hx = x0 + 14 + act * 48, hcol = TOOLCOL[clamp(ai, 0, 7)];
    ctx.fillStyle = hcol; V.rr(ctx, hx - 1, y0 + 7, 44, 44, 14); ctx.fill();
    for (let i = 0; i < 8; i++) {
      const cx = x0 + 14 + i * 48 + 21, cy = y0 + bh / 2, on = i === ai, k = on ? 1 + 0.12 * f.pulse : 0.82;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); toolIcon(ctx, i, on ? OUT : "rgba(200,225,255,0.55)"); ctx.restore();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------ the scene */
  function drawPix(ctx, f, st, bar, lt) {
    const p = pixPlan(f, st, bar, lt);
    return V.Pix.draw(ctx, Object.assign({ x: p.x, y: p.y, s: p.s }, p.o));
  }

  /** run fn on a context clipped to a polygon (design units) */
  function clipped(g, poly, fn) {
    g.save();
    if (poly) { g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.clip(); }
    const r = fn(); g.restore(); return r;
  }

  const WIPE_T0 = -0.14, WIPE_D = 0.46, SK = 150;
  function wipeInfo(bar, lt) {
    if (bar === 0) return null;
    const p = (lt - WIPE_T0) / WIPE_D; if (p >= 1) return null;
    const e = E.inOut2(clamp(p)), dir = bar % 2 ? 1 : -1;
    const x = dir > 0 ? lerp(-300, W + 300, e) : lerp(W + 300, -300, e);
    const L = -2000, R = 4000;
    const left = [[L, -50], [x + SK, -50], [x - SK, H + 50], [L, H + 50]], right = [[x + SK, -50], [R, -50], [R, H + 50], [x - SK, H + 50]];
    return { p, e, x, dir, nw: dir > 0 ? left : right, old: dir > 0 ? right : left };
  }
  function wipeStreak(ctx, wp) {
    const k = sin(PI * clamp(wp.p)); if (k < 0.02) return;
    ctx.save(); ctx.globalCompositeOperation = ADD;
    ctx.translate(wp.x, H / 2); ctx.rotate(Math.atan2(2 * SK, H) * -wp.dir * wp.dir);
    const hw = 150, gr = ctx.createLinearGradient(-hw, 0, hw, 0);
    gr.addColorStop(0, rgba(K.teal, 0)); gr.addColorStop(0.35, rgba(K.teal, 0.35 * k)); gr.addColorStop(0.5, rgba("#ffffff", 0.95 * k)); gr.addColorStop(0.65, rgba(K.pink, 0.35 * k)); gr.addColorStop(1, rgba(K.pink, 0));
    ctx.fillStyle = gr; ctx.fillRect(-hw, -H * 0.65, hw * 2, H * 1.3);
    ctx.restore();
  }

  window.__v2 = { BARS, lightCtx, blitA, blitB, backdropLight, backdropStars, toolbar, drawPix };
  V.register("verse2", {
    draw(ctx, f) {
      const st = f.sec.t;
      const bar = clamp(Math.floor(st / BAR), 0, 7);
      const lt = st - bar * BAR;
      const wp = wipeInfo(bar, lt);
      const parts = wp ? [{ i: bar - 1, lt: lt + BAR, poly: wp.old }, { i: bar, lt, poly: wp.nw }] : [{ i: bar, lt, poly: null }];
      const A = lightCtx("A", true), Bl = lightCtx("B");
      backdropLight(A, f, st);
      for (const p of parts) { const b = BARS[p.i]; if (b && b.bg) clipped(A, p.poly, () => b.bg(A, f, p.lt)); }
      blitA(ctx, A);
      backdropStars(ctx, f);
      for (const p of parts) { const b = BARS[p.i]; if (b && b.draw) clipped(ctx, p.poly, () => b.draw(ctx, f, p.lt)); }
      toolbar(ctx, f, st, bar, lt);
      drawPix(ctx, f, st, bar, lt);
      for (const p of parts) { const b = BARS[p.i]; if (b && b.over) clipped(ctx, p.poly, () => b.over(ctx, f, p.lt)); }
      const rects = [];
      for (const p of parts) {
        const b = BARS[p.i]; if (!b || !b.fg) continue;
        const r = clipped(Bl, p.poly, () => b.fg(Bl, f, p.lt));
        if (r) { if (typeof r[0] === "number") rects.push(r); else rects.push(...r); }
      }
      if (rects.length) blitB(ctx, Bl, rects);
      if (wp) wipeStreak(ctx, wp);
    },
  });
})();
