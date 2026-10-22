/* verse2 (62.4 - 81.6 s): "Scene 2: light, vectors, gradients, layers fold".  DESIGN V2: monochrome + one orange accent.
 * Precise generative motion graphics, one idea per bar (2.4 s):
 *  0 slate + pulse of light    1 bezier paths, anchors, handles   2 greyscale gradient bands on the bass
 *  3 folding planes + layer list    4 frame tiles render row by row, loupe reads one back
 *  5 defect marked and patched      6 loop counter run 1/2/3          7 effort dial at max, riser into pre2
 * The model appears as a small V.Presence (point cloud) at the lower right.
 * Pure function of time. All helpers live in this IIFE.
 */
(function () {
  const V = window.V;
  const { clamp, lerp, smooth, ease: E } = V;
  const C = V.C;
  const PI = Math.PI, TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  const W = 1920, H = 1080;
  const T0 = 62.4, BAR = 2.4;
  const MONO = V.MONO;
  const rgba = V.rgba, rnd = V.rand;
  const PAL = V.PAL.verse2;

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
  function mono(ctx, s, x, y, size, color, o) { V.text(ctx, s, x, y, Object.assign({ size, color: color || C.paper, font: MONO, weight: 600 }, o || {})); }
  function label(ctx, s, x, y, size, color, o) { mono(ctx, s.toUpperCase(), x, y, size, color || C.dim, Object.assign({ spacing: 2.5 }, o || {})); }
  function display(ctx, s, x, y, size, color, o) { V.text(ctx, s, x, y, Object.assign({ size, color: color || C.paper, weight: 800 }, o || {})); }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
  function line(ctx, x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
  function box(ctx, x, y, w, h, r) { V.rr(ctx, x, y, w, h, r == null ? 3 : r); }
  function panel(ctx, x, y, w, h, a) {
    box(ctx, x, y, w, h, 4); ctx.fillStyle = rgba(C.graphite, a == null ? 0.93 : a); ctx.fill();
    ctx.strokeStyle = rgba(C.paper, 0.22); ctx.lineWidth = 1; ctx.stroke();
  }
  function check(ctx, x, y, s, col, lw) {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw || 2.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(x - s * 0.5, y); ctx.lineTo(x - s * 0.12, y + s * 0.38); ctx.lineTo(x + s * 0.55, y - s * 0.4); ctx.stroke(); ctx.restore();
  }
  /** ages (s) of the kicks within the last `win` seconds before t */
  function kickAges(t, win) {
    const ks = V.kicks, out = [];
    let lo = 0, hi = ks.length - 1, r = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (ks[m] <= t) { r = m; lo = m + 1; } else hi = m - 1; }
    for (let i = r; i >= 0 && t - ks[i] <= win; i--) out.push({ age: t - ks[i], i });
    return out;
  }
  const bassOf = (f) => clamp((f.a.low - 0.22) * 1.35);

  /* ------------------------------------------------- cheap soft-light layers
   * Soft light is drawn into 640x360 scratch canvases (1/9 of the pixels) and blitted once with nearest-neighbour scaling.
   * Layer A is the opaque backdrop (near-black gradient, light haze, glows behind props); layer B is additive white light
   * in front of everything (lens flare), only its dirty rectangles are blitted. NOTE: "plus-lighter" is cheaper but does not
   * saturate correctly in this Chromium (it wraps over bright pixels), so plain "lighter" is used. */
  const LS = 1 / 3, ADD = "lighter", AM = "source-over";
  function lowBase() { // near-black gradient with a faint paper glow at the horizon, baked once (640x360)
    return V.cache("v2lowbase_m", 640, 360, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 360);
      gr.addColorStop(0, PAL.bg0); gr.addColorStop(1, PAL.bg1);
      g.fillStyle = gr; g.fillRect(0, 0, 640, 360);
      g.setTransform(LS, 0, 0, LS, 0, 0); V.glow(g, 960, 1060, 900, C.paper, 0.05, AM);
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
  function blitA(ctx, g) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(g._cv, 0, 0, W, H); ctx.restore(); }
  function blitB(ctx, g, rects) { // dirty rectangles in design units, blitted as their union
    ctx.save(); ctx.beginPath();
    for (const r of rects) {
      const x0 = Math.max(0, Math.floor(r[0] / 3) * 3), y0 = Math.max(0, Math.floor(r[1] / 3) * 3), x1 = Math.min(W, Math.ceil(r[2] / 3) * 3), y1 = Math.min(H, Math.ceil(r[3] / 3) * 3);
      if (x1 > x0 && y1 > y0) ctx.rect(x0, y0, x1 - x0, y1 - y0);
    }
    ctx.clip(); ctx.globalCompositeOperation = ADD; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g._cv, 0, 0, W, H); ctx.restore();
  }

  /* ----------------------------------------------------------- backdrop */
  function raySprite() { // vertical soft ray: transparent on top, brightest near the bottom, fading out again
    return V.cache("v2ray_m", 4, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, rgba(C.paper, 0)); gr.addColorStop(0.4, rgba(C.paper, 0.14)); gr.addColorStop(0.7, rgba(C.paper, 0.7)); gr.addColorStop(0.82, rgba(C.paper, 0.45)); gr.addColorStop(1, rgba(C.paper, 0));
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }
  // two slow curtains of light haze: periodic over a 3840 design-px sheet, drawn once, then slid around every frame
  const CURT = [
    { y: 600, amp: 80, h: 520, k1: 3, k2: 7, k3: 4, k4: 5, ph: 0.0, a: 0.15, sp: 6.0, bob: 6 },
    { y: 520, amp: 100, h: 470, k1: 4, k2: 5, k3: 3, k4: 7, ph: 2.0, a: 0.12, sp: -4.0, bob: 8 },
  ];
  const SHW = 1280 + 20;
  function hazeSheet(c) {
    return V.cache("v2haze" + c, SHW, 340, (g) => {
      const o = CURT[c], spr = raySprite(), P = 3840;
      g.scale(LS, LS); g.globalCompositeOperation = "lighter";
      for (let x = 0; x < SHW * 3; x += 12) {
        const u = x / P;
        const yb = o.y + o.amp * sin(u * o.k1 * TAU + o.ph) + o.amp * 0.5 * sin(u * o.k2 * TAU + o.ph * 2) - 20;
        const hh = o.h * (0.62 + 0.38 * sin(u * o.k3 * TAU + o.ph * 3));
        g.globalAlpha = clamp(o.a * (0.4 + 0.6 * sin(u * o.k4 * TAU + o.ph)));
        g.drawImage(spr, 1, 0, 2, 256, x, yb - hh, 12, hh);
      }
    });
  }
  /** light haze, glows into layer A */
  function backdropLight(g, f, st) {
    const t = f.t, low = bassOf(f);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    const NS = 32, SWd = 20;
    for (let c = 0; c < CURT.length; c++) {
      const o = CURT[c], sh = hazeSheet(c);
      const react = low * 0.8 + 0.15 * f.kick;
      const drift = Math.floor((((t * o.sp) % 1280) + 1280) % 1280);
      for (let i = 0; i < NS; i++) {
        const sx = (drift + i * SWd) % 1280;
        const dy = Math.round(o.bob * sin(i * 0.22 + t * (0.7 + c * 0.2) + o.ph) - 12 * react) + 8;
        g.globalAlpha = clamp((0.6 + 0.7 * react) * (0.85 + 0.15 * sin(i * 0.4 + t * 1.1 + c)));
        g.drawImage(sh, sx, 0, SWd, 340, i * SWd, dy, SWd, 340);
      }
    }
    g.restore(); g.globalAlpha = 1;
    for (let i = 0; i < 6; i++) { // slow fog
      const sp = 8 + rnd(i, 5) * 14, r = 160 + rnd(i, 6) * 200;
      const x = (((rnd(i, 7) * (W + 400) + t * sp * (i % 2 ? 1 : -0.7)) % (W + 400)) + (W + 400)) % (W + 400) - 200;
      const y = 200 + rnd(i, 8) * 700 + 40 * sin(t * 0.2 + i);
      V.glow(g, x, y, r * (1 + 0.1 * low), C.paper, 0.025 + 0.02 * (0.5 + 0.5 * sin(t * 0.5 + i)) + 0.02 * low, AM);
    }
  }
  /** hairline grid, rising dust points */
  function backdropCrisp(ctx, f) {
    const t = f.t;
    ctx.save(); ctx.strokeStyle = rgba(C.paper, 0.045); ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i <= 12; i++) { ctx.moveTo(i * 160, 0); ctx.lineTo(i * 160, H); }
    for (let j = 0; j <= 8; j++) { ctx.moveTo(0, j * 135); ctx.lineTo(W, j * 135); }
    ctx.stroke(); ctx.restore();
    ctx.fillStyle = C.paper;
    for (let i = 0; i < 46; i++) {
      const z = 0.4 + rnd(i + 50, 3) * 0.6, per = 14 + 10 * rnd(i + 50, 4);
      const ph = ((t / per + rnd(i + 50, 1)) % 1 + 1) % 1, x = rnd(i + 50, 2) * W + 24 * sin(t * 0.5 + i), y = H * 1.05 - ph * H * 1.15;
      ctx.globalAlpha = (0.16 + 0.4 * f.kick) * z * Math.min(1, ph * 6, (1 - ph) * 6);
      const s = 1.5 + 1.5 * z; ctx.fillRect(x, y, s, s);
    }
    ctx.globalAlpha = 1;
  }

  /* ----------------------------------------------- scene label, presence */
  const NAMES = ["LIGHT", "VECTORS", "GRADIENTS", "LAYERS", "RENDER", "DEBUG", "LOOP", "EFFORT"];
  function sceneLabel(ctx, f, st, bar, lt) {
    const a = ramp(st, 0.2, 0.8);
    if (a < 0.01) return;
    ctx.save(); ctx.globalAlpha = a;
    mono(ctx, "SCENE 2", 120, 122, 13, C.mute, { spacing: 3 });
    mono(ctx, `0${bar + 1} / 08`, 232, 122, 13, C.paper, { spacing: 3 });
    mono(ctx, NAMES[bar], 330, 122, 13, C.dim, { spacing: 3 });
    const act = bar > 0 ? bar - 1 + E.inOut2(clamp((lt + 0.12) / 0.38)) : 0;
    for (let i = 0; i < 8; i++) { ctx.fillStyle = C.line; ctx.fillRect(120 + i * 28, 138, 22, 2); }
    ctx.fillStyle = C.accent; ctx.fillRect(120 + act * 28, 137, 22, 4);
    ctx.restore();
  }

  const PSHAPES = ["sphere", "helix", "torus", "plane", "pixels", "cube", "ring", "sphere"];
  const PKEYS = [[0, 1660, 690, 125], [16.8, 1660, 690, 125, E.lin], [17.4, 1330, 520, 215, E.outBack], [19.28, 1330, 520, 225, E.lin]];
  function drawPresence(ctx, f, st, bar, lt) {
    const prev = bar > 0 ? PSHAPES[bar - 1] : "block", cur = PSHAPES[bar];
    const k = E.inOut3(clamp((lt + 0.1) / 0.8));
    const x = kf(st, PKEYS.map((q) => [q[0], q[1], q[4]])), y = kf(st, PKEYS.map((q) => [q[0], q[2], q[4]])), r = kf(st, PKEYS.map((q) => [q[0], q[3], q[4]]));
    const riser = bar === 7 ? ramp(lt, 1.25, 2.2, E.in2) : 0;
    const o = { x, y, r: r * (1 + 0.04 * f.kick), t: f.t, energy: 0.22 + 0.4 * f.a.rms + 0.5 * riser, speak: f.a.vox * 1.1, kick: f.kick, spec: f.spec, halo: bar === 7 ? 1 : 0.55, glow: bar === 7 ? 0.6 + 0.8 * riser : 0.35, spin: 1 + 2 * riser, accentFrac: 0.04 + 0.04 * riser };
    if (k < 1) { o.shape = prev; o.to = cur; o.k = k; } else o.shape = cur;
    V.Presence.draw(ctx, o);
    return { x, y, r };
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
  const SB = { w: 640, h: 380 };
  function slate(ctx, f, lt) {
    const BW = SB.w, BH = SB.h, ang = clapAngle(lt);
    box(ctx, 0, 0, BW, BH, 4); ctx.fillStyle = rgba(C.graphite, 0.97); ctx.fill();
    ctx.strokeStyle = rgba(C.paper, 0.85); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save(); box(ctx, 0, 0, BW, 56, 4); ctx.clip(); stripes(ctx, 0, 0, BW, 56, C.paper, C.ink, 9, 20, 0); ctx.restore();
    ctx.strokeStyle = rgba(C.paper, 0.85); box(ctx, 0, 0, BW, 56, 4); ctx.stroke();
    ctx.strokeStyle = C.line; ctx.lineWidth = 1;
    for (const y of [140, 250, 318]) { line(ctx, 0, y, BW, y); ctx.stroke(); }
    line(ctx, 225, 140, 225, 250); ctx.stroke(); line(ctx, 430, 140, 430, 250); ctx.stroke();
    label(ctx, "prod.", 28, 96, 14, C.dim); mono(ctx, "LET THE MODEL PLAY", 112, 100, 28, C.paper);
    label(ctx, "scene", 28, 168, 14, C.dim); display(ctx, "01", 26, 232, 70, C.paper);
    label(ctx, "take", 247, 168, 14, C.dim); display(ctx, "01", 245, 232, 70, C.accent);
    label(ctx, "roll", 452, 168, 14, C.dim); display(ctx, "A", 450, 232, 70, C.paper);
    label(ctx, "dir.", 28, 292, 14, C.dim); mono(ctx, "SONNET 5.5", 102, 296, 28, C.paper);
    label(ctx, "cam.", 28, 356, 14, C.dim); mono(ctx, "CANVAS 2D", 102, 358, 22, C.mute); mono(ctx, "30 FPS", BW - 28, 358, 22, C.mute, { align: "right" });
    // tally light
    ctx.globalAlpha = 0.45 + 0.55 * V.blink(f.t, 1.67); ctx.fillStyle = C.accent; circle(ctx, BW - 96, 86, 6); ctx.fill(); ctx.globalAlpha = 1;
    label(ctx, "rec", BW - 78, 91, 14, C.mute);
    // moving clapper arm (hinge at 0,-6)
    ctx.save(); ctx.translate(0, -6); ctx.rotate(ang);
    ctx.save(); box(ctx, 0, -56, BW, 56, 4); ctx.clip(); stripes(ctx, 0, -56, BW, 56, C.paper, C.ink, 9, 20, 32); ctx.restore();
    ctx.strokeStyle = rgba(C.paper, 0.85); ctx.lineWidth = 1.5; box(ctx, 0, -56, BW, 56, 4); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.strokeStyle = C.paper; ctx.lineWidth = 1.5; circle(ctx, 18, -28, 6); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  const B0 = { x: 830, y: 520 };
  function boardXf(ctx, f, lt) {
    const sway = sin(f.t * 1.3) * 0.012, en = pop(lt, 0.15, 0.55);
    ctx.translate(B0.x, B0.y); ctx.rotate(-0.045 + sway);
    const k = (0.4 + 0.6 * en) * (1 + 0.02 * f.kick); ctx.scale(k, k);
    ctx.translate(-SB.w / 2, -SB.h / 2);
    return en;
  }
  const CLAPS = [0.0, 0.9, 1.66];
  const bar0 = {
    bg(L, f, lt) {
      const t = f.t, cx = B0.x, cy = B0.y;
      V.glow(L, cx, cy, 480, C.paper, 0.06 + 0.04 * f.pulse, AM);
      const bi = ramp(lt, 0.3, 1.0, E.out2) * (0.55 + 0.45 * ramp(lt, 1.6, 1.8));
      for (let b = 0; b < 2; b++) { // two slow search beams, white
        const ang = -PI / 2 + 0.85 * sin(t * 1.15 + b * PI) + (b ? 0.25 : -0.25);
        for (let k = 0; k < 3; k++) {
          const L0 = 1600, sp = 0.025 + 0.04 * k + 0.02 * f.pulse;
          L.save(); L.translate(cx, cy - 110); L.rotate(ang);
          const gr = L.createLinearGradient(0, 0, L0, 0); gr.addColorStop(0, rgba(C.paper, 0.13 * bi)); gr.addColorStop(1, rgba(C.paper, 0));
          L.fillStyle = gr; L.beginPath(); L.moveTo(0, 0); L.lineTo(L0, -L0 * Math.tan(sp)); L.lineTo(L0, L0 * Math.tan(sp)); L.closePath(); L.fill();
          L.restore();
        }
      }
      for (const k of kickAges(f.t, 1.8)) { // ring glow
        const klt = lt - k.age; if (klt < -0.05) continue;
        const big = Math.abs(klt - 1.66) < 0.08, a = k.age;
        const r = 60 + (big ? 1500 : 760) * E.out3(clamp(a / (big ? 1.5 : 1.2)));
        L.globalAlpha = Math.pow(1 - clamp(a / (big ? 1.7 : 1.2)), 1.6) * (big ? 0.3 : 0.14); L.strokeStyle = C.paper; L.lineWidth = big ? 60 : 36;
        circle(L, cx, cy, r); L.stroke();
      }
      L.globalAlpha = 1;
      const ang = clapAngle(lt);
      if (ang < -0.03) { // light spilling from the gap
        const kk = clamp(-ang / 0.8);
        L.save(); L.translate(B0.x, B0.y); L.rotate(-0.045 + sin(f.t * 1.3) * 0.012); L.translate(-SB.w / 2, -SB.h / 2);
        V.glow(L, SB.w / 2, -50, 360, C.white, 0.42 * kk, AM);
        L.restore();
      }
    },
    draw(ctx, f, lt) {
      const cx = B0.x, cy = B0.y;
      ctx.save();
      for (const k of kickAges(f.t, 1.8)) { // crisp shock-wave rings; the one on "pulse" is the accent
        const klt = lt - k.age; if (klt < -0.05) continue;
        const big = Math.abs(klt - 1.66) < 0.08, a = k.age;
        const r = 60 + (big ? 1500 : 760) * E.out3(clamp(a / (big ? 1.5 : 1.2)));
        const al = Math.pow(1 - clamp(a / (big ? 1.7 : 1.2)), 1.6) * (big ? 1 : 0.6);
        ctx.strokeStyle = big ? C.accent : C.paper; ctx.globalAlpha = al; ctx.lineWidth = big ? 2.5 : 1.5;
        circle(ctx, cx, cy, r); ctx.stroke();
      }
      ctx.restore();
      ctx.save(); boardXf(ctx, f, lt);
      const ang = clapAngle(lt);
      if (ang < -0.03) { // fan of fine rays out of the gap
        const kk = clamp(-ang / 0.8);
        ctx.strokeStyle = C.paper; ctx.lineWidth = 1;
        for (let i = 0; i < 13; i++) {
          const an = -PI / 2 + (i - 6) * 0.1, l0 = 90, l1 = 520 + 420 * rnd(i, 3);
          ctx.globalAlpha = (0.1 + 0.2 * rnd(i, 4)) * kk;
          line(ctx, SB.w / 2 + cos(an) * l0, -10 + sin(an) * l0, SB.w / 2 + cos(an) * l1, -10 + sin(an) * l1); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      slate(ctx, f, lt); ctx.restore();
      ctx.save(); // clap sparks: a few dozen square points
      ctx.fillStyle = C.paper;
      for (let c = 0; c < CLAPS.length; c++) {
        const a = lt - CLAPS[c]; if (a < 0 || a > 1.2) continue;
        const sy = cy - SB.h / 2 - 6;
        for (let i = 0; i < 16; i++) {
          const an = -PI * (0.1 + 0.8 * rnd(c * 40 + i, 1)), sp = 300 + 700 * rnd(c * 40 + i, 2), life = 0.5 + 0.5 * rnd(c * 40 + i, 3);
          if (a > life) continue;
          const px = cx + (rnd(c * 40 + i, 4) - 0.5) * 520 + cos(an) * sp * a * 0.5, py = sy + 30 + sin(an) * sp * a + 900 * a * a;
          ctx.globalAlpha = 1 - a / life; ctx.fillRect(px - 2, py - 2, 4, 4);
        }
      }
      ctx.restore();
    },
    over(ctx, f, lt) { // hairline lens-flare ghosts, crisp
      const cx = B0.x, sy = B0.y - SB.h / 2, d = (x) => (x < 0 ? 9 : x);
      const fl = Math.max(Math.exp(-lt * 3.5), Math.exp(-d(lt - 0.9) * 3.5), Math.exp(-d(lt - 1.66) * 2.2));
      if (fl < 0.1) return;
      ctx.save(); ctx.strokeStyle = C.paper; ctx.lineWidth = 1.2;
      for (const g of GHOSTS) { const gx = cx + (960 - cx) * g[0], gy = sy + (540 - sy) * g[0]; ctx.globalAlpha = 0.5 * fl; circle(ctx, gx, gy, g[1]); ctx.stroke(); ctx.globalAlpha = 0.12 * fl; ctx.fillStyle = C.paper; ctx.fill(); }
      ctx.restore();
    },
    fg(L, f, lt) {
      const cx = B0.x, cy = B0.y, sy = cy - SB.h / 2;
      for (const c0 of CLAPS) {
        const a = lt - c0; if (a < 0 || a > 1.2) continue;
        V.glow(L, cx, sy, 340 * Math.exp(-a * 5), C.white, 0.85 * Math.exp(-a * 7), ADD);
      }
      const d = (x) => (x < 0 ? 9 : x);
      const fl = Math.max(Math.exp(-lt * 3.5), Math.exp(-d(lt - 0.9) * 3.5), Math.exp(-d(lt - 1.66) * 2.2));
      const any = fl > 0.02 || CLAPS.some((c0) => lt - c0 > 0 && lt - c0 < 0.5);
      if (fl > 0.02) { L.save(); L.translate(cx, sy); L.scale(9, 0.14); V.glow(L, 0, 0, 160, C.white, fl, ADD); L.restore(); } // anamorphic streak
      if (!any) return null;
      const rects = [];
      for (const c0 of CLAPS) { const a = lt - c0; if (a >= 0 && a < 1.2) { const r = 340 * Math.exp(-a * 5) + 20; rects.push([cx - r, sy - r, cx + r, sy + r]); } }
      if (fl > 0.02) {
        rects.push([0, sy - 60, W, sy + 60]);
      }
      return rects;
    },
  };
  const GHOSTS = [[0.5, 34], [1.3, 66], [1.7, 26], [2.2, 90], [-0.5, 46]];

  /* ---------------------------------------------------------------- BAR 1: vector paths */
  const AB = { x: 140, y: 205, w: 1260, h: 590 }; // artboard
  function lerpPt(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }
  function tangentsOf(A) {
    const n = A.length, T = [];
    for (let j = 0; j < n; j++) { const a = A[Math.max(0, j - 1)], b = A[Math.min(n - 1, j + 1)]; T.push([(b[0] - a[0]) / 6, (b[1] - a[1]) / 6]); }
    return T;
  }
  function segsOf(A, T, hs) {
    const out = [];
    for (let j = 0; j < A.length - 1; j++) out.push([A[j], [A[j][0] + T[j][0] * hs, A[j][1] + T[j][1] * hs], [A[j + 1][0] - T[j + 1][0] * hs, A[j + 1][1] - T[j + 1][1] * hs], A[j + 1]]);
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
  function pathAt(segs, u) { const n = segs.length, j = Math.min(n - 1, Math.floor(u)); return bezAt(segs[j], clamp(u - j)); }
  const VP0 = { x: [0.0, 0.25, 0.5, 0.75, 1.0], y: [0.62, 0.26, 0.74, 0.30, 0.58], amp: 58, ph: 0 };
  const VP1 = { x: [0.0, 0.25, 0.5, 0.75, 1.0], y: [0.34, 0.72, 0.30, 0.78, 0.40], amp: 58, ph: 1.7 };
  function vecAnchors(def, f) {
    const A = [];
    for (let j = 0; j < def.x.length; j++) {
      const wob = sin(TAU * f.beat / 2 + j * 1.25 + def.ph) * def.amp + (j % 2 ? 1 : -1) * 22 * f.kick;
      A.push([AB.x + def.x[j] * AB.w + 14 * sin(f.t * 0.9 + j * 2 + def.ph), AB.y + def.y[j] * AB.h + wob]);
    }
    return A;
  }
  function gridSheet() {
    return V.cache("v2grid_m", AB.w + 80, AB.h + 80, (g) => {
      g.translate(40, 40);
      g.fillStyle = rgba(C.paper, 0.2);
      for (let y = 0; y <= AB.h; y += 40) for (let x = 0; x <= AB.w; x += 40) g.fillRect(x - 1, y - 1, 2, 2);
      g.strokeStyle = rgba(C.paper, 0.4); g.lineWidth = 1; g.beginPath();
      for (let x = 0; x <= AB.w; x += 20) { g.moveTo(x, -8); g.lineTo(x, x % 100 === 0 ? -24 : -14); }
      for (let y = 0; y <= AB.h; y += 20) { g.moveTo(-8, y); g.lineTo(y % 100 === 0 ? -24 : -14, y); }
      g.stroke();
    });
  }
  function anchorSq(ctx, x, y, k, hot) {
    const r = 6 * k;
    ctx.fillStyle = hot ? C.accent : C.graphite; ctx.strokeStyle = hot ? C.accent : C.paper; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.rect(x - r, y - r, r * 2, r * 2); ctx.fill(); ctx.stroke();
  }
  function handles(ctx, A, T, hs, upto) {
    ctx.strokeStyle = rgba(C.paper, 0.45); ctx.lineWidth = 1; ctx.beginPath();
    for (let j = 0; j < A.length; j++) {
      if (j > upto) break;
      if (j > 0) { ctx.moveTo(A[j][0], A[j][1]); ctx.lineTo(A[j][0] - T[j][0] * hs, A[j][1] - T[j][1] * hs); }
      if (j < A.length - 1) { ctx.moveTo(A[j][0], A[j][1]); ctx.lineTo(A[j][0] + T[j][0] * hs, A[j][1] + T[j][1] * hs); }
    }
    ctx.stroke();
    ctx.fillStyle = C.graphite; ctx.strokeStyle = C.mute; ctx.lineWidth = 1.2;
    for (let j = 0; j < A.length; j++) {
      if (j > upto) break;
      for (const sd of [-1, 1]) {
        if ((sd < 0 && j === 0) || (sd > 0 && j === A.length - 1)) continue;
        circle(ctx, A[j][0] + sd * T[j][0] * hs, A[j][1] + sd * T[j][1] * hs, 4); ctx.fill(); ctx.stroke();
      }
    }
  }
  const bar1 = {
    bg(L, f, lt) { V.glow(L, 780, 480, 620, C.paper, 0.05 + 0.03 * f.pulse, AM); },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick;
      const fin = ramp(lt, -0.15, 0.25, E.out3);
      ctx.save(); ctx.globalAlpha = fin;
      ctx.fillStyle = rgba(C.graphite, 0.55); box(ctx, AB.x - 6, AB.y - 6, AB.w + 12, AB.h + 12, 3); ctx.fill();
      ctx.drawImage(gridSheet(), AB.x - 40, AB.y - 40);
      ctx.strokeStyle = rgba(C.paper, 0.35 + 0.4 * kick); ctx.lineWidth = 1 + kick; box(ctx, AB.x - 6, AB.y - 6, AB.w + 12, AB.h + 12, 3); ctx.stroke();
      label(ctx, "artboard 1 · 1920×1080 · vector", AB.x + 16, AB.y + 30, 12, C.dim);
      ctx.restore();

      const hs = 1 + 0.5 * kick + 0.15 * sin(t * 2);
      const A0 = vecAnchors(VP0, f), A1 = vecAnchors(VP1, f);
      const T0_ = tangentsOf(A0), T1 = tangentsOf(A1), S0 = segsOf(A0, T0_, hs), S1 = segsOf(A1, T1, hs);
      // blend steps between the two key paths: a fan of hairlines
      const NB = 16;
      ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = C.paper; ctx.lineWidth = 1;
      for (let w = 1; w < NB; w++) {
        const k = w / NB, u = ramp(lt, 0.0 + k * 0.5, 0.7 + k * 0.5, E.inOut2) * 4;
        if (u <= 0) continue;
        const Aw = A0.map((a, j) => lerpPt(a, A1[j], k)), Sw = segsOf(Aw, tangentsOf(Aw), hs);
        tracePath(ctx, Sw, u); ctx.globalAlpha = 0.16 + 0.22 * sin(PI * k); ctx.stroke();
      }
      ctx.restore();
      // the two key paths
      const keys = [[S0, C.paper, 2.4, 0.95, 0], [S1, C.mute, 2, 0.8, 0.15]];
      for (const [S, col, lw, al, dl] of keys) {
        const u = ramp(lt, -0.2 + dl, 0.65 + dl, E.inOut2) * 4;
        ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
        tracePath(ctx, S, u); ctx.strokeStyle = rgba(C.paper, 0.06 + 0.05 * kick); ctx.lineWidth = 14; ctx.stroke();
        ctx.strokeStyle = rgba(col, al); ctx.lineWidth = lw; ctx.stroke();
        ctx.restore();
      }
      const uA = ramp(lt, -0.2, 0.65, E.inOut2) * 4, uB = ramp(lt, -0.05, 0.8, E.inOut2) * 4;
      ctx.save();
      handles(ctx, A0, T0_, hs, Math.floor(uA)); handles(ctx, A1, T1, hs, Math.floor(uB));
      const hotI = f.beatI % 5;
      for (let j = 0; j < 5; j++) {
        if (uA >= j) anchorSq(ctx, A0[j][0], A0[j][1], pop(uA, j, 0.7) * (1 + 0.3 * kick * (j % 2 ? 1 : 0.5)), j === hotI);
        if (uB >= j) anchorSq(ctx, A1[j][0], A1[j][1], pop(uB, j, 0.7) * (1 + 0.3 * kick * (j % 2 ? 0.5 : 1)), false);
      }
      ctx.restore();
      // cursor crosshair + coordinate read-out on the active anchor
      {
        const drawing = uA < 4, target = drawing ? pathAt(S0, uA) : A0[hotI], px = target[0], py = target[1];
        if (lt > 0.02) {
          ctx.strokeStyle = C.accent; ctx.lineWidth = 1.2;
          line(ctx, px - 22, py, px - 10, py); ctx.stroke(); line(ctx, px + 10, py, px + 22, py); ctx.stroke();
          line(ctx, px, py - 22, px, py - 10); ctx.stroke(); line(ctx, px, py + 10, px, py + 22); ctx.stroke();
          const lx = px + 26, ly = py + 24;
          panel(ctx, lx, ly, 196, 32, 0.92);
          mono(ctx, `x ${String(Math.round(px - AB.x)).padStart(4, " ")}  y ${String(Math.round(py - AB.y)).padStart(3, " ")}`, lx + 12, ly + 22, 17, C.paper);
        }
      }
      // travelling points along the paths
      ctx.save();
      for (let i = 0; i < 12; i++) {
        const S = i % 2 ? S1 : S0, ph = (rnd(i, 1) * 4 + t * (0.3 + 0.25 * rnd(i, 2))) % 4;
        if (lt < 0.8 && ph > ramp(lt, -0.2, 0.65) * 4) continue;
        const p = pathAt(S, ph); ctx.fillStyle = C.paper; ctx.globalAlpha = 0.9; ctx.fillRect(p[0] - 2.5, p[1] - 2.5, 5, 5);
      }
      ctx.restore();
      // closed shape built from four béziers (κ = 0.5523) with its selection box
      {
        const cx = AB.x + AB.w - 190, cy = AB.y + 160, R = (80 + 10 * kick) * pop(lt, 0.7, 0.5), rot = t * 0.3, KAP = 0.5523;
        if (R > 1) {
          const P = [0, 1, 2, 3].map((i) => { const a = rot + i * PI / 2; return { p: [cx + cos(a) * R, cy + sin(a) * R], t: [-sin(a) * KAP * R, cos(a) * KAP * R] }; });
          ctx.beginPath(); ctx.moveTo(P[0].p[0], P[0].p[1]);
          for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; ctx.bezierCurveTo(a.p[0] + a.t[0], a.p[1] + a.t[1], b.p[0] - b.t[0], b.p[1] - b.t[1], b.p[0], b.p[1]); }
          ctx.closePath(); ctx.fillStyle = rgba(C.paper, 0.06); ctx.fill(); ctx.strokeStyle = C.paper; ctx.lineWidth = 2; ctx.stroke();
          ctx.strokeStyle = rgba(C.paper, 0.4); ctx.lineWidth = 1; ctx.beginPath();
          for (const q of P) { ctx.moveTo(q.p[0] - q.t[0], q.p[1] - q.t[1]); ctx.lineTo(q.p[0] + q.t[0], q.p[1] + q.t[1]); }
          ctx.stroke();
          for (const q of P) { ctx.fillStyle = C.graphite; ctx.strokeStyle = C.mute; ctx.lineWidth = 1.2; for (const sd of [-1, 1]) { circle(ctx, q.p[0] + sd * q.t[0], q.p[1] + sd * q.t[1], 3.5); ctx.fill(); ctx.stroke(); } }
          for (const q of P) anchorSq(ctx, q.p[0], q.p[1], 0.9, false);
          const bb = R + 24; ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = rgba(C.paper, 0.4); ctx.lineWidth = 1; ctx.strokeRect(cx - bb, cy - bb, bb * 2, bb * 2); ctx.restore();
          ctx.fillStyle = C.graphite; ctx.strokeStyle = C.mute; for (const [ex, ey] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) { ctx.beginPath(); ctx.rect(cx + ex * bb - 4, cy + ey * bb - 4, 8, 8); ctx.fill(); ctx.stroke(); }
          label(ctx, "κ = 0.5523 · 4 anchors", cx - bb, cy + bb + 28, 12, C.mute);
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
    g.moveTo((pts[N - 1][0] + pts[0][0]) / 2, (pts[N - 1][1] + pts[0][1]) / 2);
    for (let k = 0; k < N; k++) { const p = pts[k], q = pts[(k + 1) % N]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    g.closePath();
  }
  const BLOBS = [{ x: 560, y: 480, R: 250, sp: 0.6 }, { x: 980, y: 520, R: 290, sp: -0.5 }, { x: 1320, y: 430, R: 200, sp: 0.7 }];
  function blobPos(b, i, t, lt, low, kick) {
    return { x: b.x + 60 * sin(t * 0.45 * b.sp + i * 2), y: b.y + 40 * cos(t * 0.5 + i) - 40 * low, R: b.R * pop(lt, 0.0 + i * 0.07, 0.55) * (1 + 0.3 * low + 0.1 * kick) };
  }
  function waveY(x, w, t, low, kick, lt) {
    const base = 640 + w * 70, amp = 40 + 130 * low * (1 - w * 0.15), e = ramp(lt, 0.05 * w, 0.5 + 0.05 * w, E.out3);
    return base + (1 - e) * 400 + amp * sin(x * 0.0032 * (1 + 0.25 * w) + t * (1.1 + 0.3 * w) + w) + 0.35 * amp * sin(x * 0.0085 - t * 1.7 + w * 2) - 36 * kick;
  }
  const bar2 = {
    bg(L, f, lt) {
      const t = f.t, low = bassOf(f), kick = f.kick;
      for (let w = 0; w < 3; w++) { // flowing greyscale bands
        L.beginPath(); L.moveTo(0, H + 10);
        for (let x = 0; x <= W; x += 60) L.lineTo(x, waveY(x, w, t, low, kick, lt));
        L.lineTo(W, H + 10); L.closePath();
        const gr = L.createLinearGradient(0, 400, 0, 1000); gr.addColorStop(0, rgba(C.paper, 0.2 - 0.04 * w)); gr.addColorStop(1, rgba(C.paper, 0));
        L.fillStyle = gr; L.fill();
      }
      for (const k of kickAges(f.t, 0.9)) {
        const a = k.age, r = 120 + 800 * E.out3(clamp(a / 0.9));
        L.globalAlpha = (1 - a / 0.9) * 0.05; L.strokeStyle = C.paper; L.lineWidth = 22 * (1 - a / 1.2); circle(L, 960, 640, r); L.stroke();
      }
      L.globalAlpha = 1;
      BLOBS.forEach((b, i) => {
        const p = blobPos(b, i, t, lt, low, kick); if (p.R < 2) return;
        blobPath(L, p.x, p.y, p.R, i * 1.3, t, low);
        const gr = L.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.R * 1.25); gr.addColorStop(0, rgba(C.paper, 0.2)); gr.addColorStop(0.7, rgba(C.paper, 0.08)); gr.addColorStop(1, rgba(C.paper, 0));
        L.fillStyle = gr; L.fill();
      });
    },
    draw(ctx, f, lt) {
      const t = f.t, low = bassOf(f), kick = f.kick;
      ctx.save();
      BLOBS.forEach((b, i) => { // hairline rims of the blobs
        const p = blobPos(b, i, t, lt, low, kick); if (p.R < 2) return;
        blobPath(ctx, p.x, p.y, p.R, i * 1.3, t, low); ctx.strokeStyle = rgba(C.paper, 0.16 + 0.14 * kick); ctx.lineWidth = 1; ctx.stroke();
      });
      for (let w = 0; w < 3; w++) { // band edges
        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) { const y = waveY(x, w, t, low, kick, lt); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = rgba(C.paper, 0.55 - 0.15 * w); ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.restore();
      // spectrum ridge along a baseline
      {
        const x0 = 330, x1 = 1530, yb = 790, en = ramp(lt, 0.15, 0.7);
        const pts = []; let pk = 0;
        for (let i = 0; i < 24; i++) { const v = clamp(f.spec[i] * 1.15) * en; pts.push([x0 + (i / 23) * (x1 - x0), yb - 200 * v]); if (v > clamp(f.spec[pk] * 1.15) * en) pk = i; }
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < 23; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
        ctx.lineTo(pts[23][0], pts[23][1]);
        ctx.strokeStyle = rgba(C.paper, 0.9); ctx.lineWidth = 1.5; ctx.stroke();
        ctx.lineTo(x1, yb); ctx.lineTo(x0, yb); ctx.closePath();
        const gr = ctx.createLinearGradient(0, yb - 200, 0, yb); gr.addColorStop(0, rgba(C.paper, 0.14)); gr.addColorStop(1, rgba(C.paper, 0)); ctx.fillStyle = gr; ctx.fill();
        ctx.strokeStyle = rgba(C.paper, 0.5); ctx.lineWidth = 1; line(ctx, x0, yb, x1, yb); ctx.stroke();
        for (let i = 0; i < 24; i += 4) { line(ctx, pts[i][0], yb, pts[i][0], yb + 8); ctx.stroke(); mono(ctx, String(i).padStart(2, "0"), pts[i][0], yb + 26, 12, C.dim, { align: "center" }); }
        ctx.setLineDash([3, 5]); ctx.strokeStyle = C.accent; ctx.lineWidth = 1; line(ctx, pts[pk][0], pts[pk][1], pts[pk][0], yb); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = C.accent; ctx.fillRect(pts[pk][0] - 4, pts[pk][1] - 4, 8, 8);
        label(ctx, `peak · band ${String(pk).padStart(2, "0")}`, x1, yb + 52, 12, C.mute, { align: "right" });
      }
      // gradient editor strip
      {
        const bx = 480, by = 190, bw = 760, bh = 36, en = pop(lt, 0.15, 0.5);
        ctx.save(); ctx.translate(bx + bw / 2, by + bh / 2); ctx.scale(en, en); ctx.translate(-bx - bw / 2, -by - bh / 2);
        panel(ctx, bx - 24, by - 54, bw + 48, bh + 140, 0.9);
        label(ctx, "gradient · linear 115°", bx, by - 22, 13, C.mute);
        const stops = [[0.04 + 0.04 * sin(t * 1.4), C.steel], [0.5 + 0.14 * low * sin(t * 2.2) + 0.05 * kick, C.dim], [0.96 - 0.04 * sin(t * 1.1), C.paper]];
        const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, stops[0][1]); stops.forEach((s) => gr.addColorStop(clamp(s[0]), s[1])); gr.addColorStop(1, stops[2][1]);
        box(ctx, bx, by, bw, bh, 3); ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = rgba(C.paper, 0.5); ctx.lineWidth = 1; ctx.stroke();
        stops.forEach((s, i) => {
          const x = bx + clamp(s[0]) * bw, y = by + bh, hot = i === 1;
          ctx.fillStyle = hot ? C.accent : C.paper; ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x - 7, y + 14); ctx.lineTo(x + 7, y + 14); ctx.closePath(); ctx.fill();
          ctx.fillStyle = s[1]; ctx.strokeStyle = hot ? C.accent : C.paper; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(x - 9, y + 16, 18, 18); ctx.fill(); ctx.stroke();
        });
        mono(ctx, `stop 2 · ${stops[1][0].toFixed(2)} · ${C.dim}`, bx, by + bh + 64, 14, C.paper);
        ctx.restore();
      }
      // bass meter
      {
        const mx = 150, my0 = 300, segs = 14, sh = 16, gp = 8, en = pop(lt, 0.3, 0.5);
        ctx.save(); ctx.globalAlpha = clamp(en);
        label(ctx, "low", mx, my0 - 28, 13, C.mute);
        const lit = Math.round(clamp(f.a.low * 0.95 + 0.1 * kick) * segs);
        for (let i = 0; i < segs; i++) {
          const on = i < lit, top = i === lit - 1;
          ctx.fillStyle = top ? C.accent : on ? rgba(C.paper, 0.9) : rgba(C.paper, 0.12);
          ctx.fillRect(mx, my0 + (segs - 1 - i) * (sh + gp), 64, sh);
        }
        mono(ctx, f.a.low.toFixed(2), mx, my0 + segs * (sh + gp) + 14, 18, C.paper);
        ctx.restore();
      }
    },
  };

  /* ---------------------------------------------------------------- BAR 3: layers fold */
  const LAYERS = [
    { n: "background", tag: "normal", c: C.steel },
    { n: "vector paths", tag: "normal", c: C.line },
    { n: "gradient wash", tag: "screen", c: C.dim },
    { n: "highlights", tag: "add", c: C.mute },
    { n: "glow pass", tag: "add", c: C.paper },
  ];
  function makeIso(cx, cy, S, psi) {
    const c = cos(psi), s = sin(psi);
    return {
      pt(x, y, z) { const xr = x * c - y * s, yr = x * s + y * c; return [cx + xr * S, cy + yr * S * 0.52 - z * S * 0.85]; },
      vec(x, y, z) { const xr = x * c - y * s, yr = x * s + y * c; return [xr * S, yr * S * 0.52 - z * S * 0.85]; },
    };
  }
  const ISO = { cx: 1000, cy: 520, S: 1.4 };
  const FOLD_N = 4, SHW0 = 440, SHD = 300, LSP = 62;
  function layerFold(i, lt, f) {
    const ts = 0.3 + (4 - i) * 0.15, base = 1.0 * E.inOut2(clamp((lt - ts) / 0.75));
    return base * (0.82 + 0.18 * sin(f.beat * PI + i * 0.9)) + 0.12 * f.kick * base;
  }
  function layerPanels(i, lt, f) {
    const phi = layerFold(i, lt, f), w = SHW0 / FOLD_N, en = pop(lt, 0.0 + i * 0.07, 0.55);
    const z = i * LSP * en - 2 * LSP, totalX = FOLD_N * w * cos(phi);
    let x = -totalX / 2, zz = z; const out = [];
    for (let k = 0; k < FOLD_N; k++) {
      const a = k % 2 ? -phi : phi, ux = cos(a), uz = sin(a);
      out.push({ o: [x, -SHD / 2, zz], u: [ux, 0, uz], w, a, k });
      x += w * ux; zz += w * uz;
    }
    const dz = (zz - z) / 2; out.forEach((p) => (p.o[2] -= dz));
    return { panels: out, en, phi };
  }
  function rgbMix(a, b, k) { const x = V.rgb(a), y = V.rgb(b); return [lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k)]; }
  function drawPanel(ctx, iso, L, p, idx, hot) {
    const o = iso.pt(p.o[0], p.o[1], p.o[2]), a = iso.vec(p.u[0], p.u[1], p.u[2]), b = iso.vec(0, 1, 0);
    ctx.save(); ctx.transform(a[0], a[1], b[0], b[1], o[0], o[1]);
    const w = p.w, D = SHD;
    const nz = cos(p.a), nx = -sin(p.a), lit = clamp(0.5 + 0.55 * (nx * -0.55 + nz * 0.8), 0, 1);
    let c = V.rgb(L.c);
    if (lit < 0.75) { const d = (0.75 - lit) * 0.8, k = V.rgb(C.ink); c = [lerp(c[0], k[0], d), lerp(c[1], k[1], d), lerp(c[2], k[2], d)]; }
    else if (lit > 0.85) { const d = (lit - 0.85) * 1.2, k = V.rgb(C.white); c = [lerp(c[0], k[0], d), lerp(c[1], k[1], d), lerp(c[2], k[2], d)]; }
    ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0.93)`; ctx.fillRect(0, 0, w, D);
    if (idx >= 3) { // fine diagonal hatching on the upper planes
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, D); ctx.clip();
      ctx.globalAlpha = 0.16; ctx.strokeStyle = idx === 4 ? C.ink : C.paper; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = -D; x < w; x += 30) { ctx.moveTo(x, D); ctx.lineTo(x + D, 0); }
      ctx.stroke(); ctx.restore();
    }
    ctx.strokeStyle = hot ? C.accent : rgba(C.paper, 0.85); ctx.lineWidth = hot ? 2.2 : 1.2; ctx.strokeRect(0, 0, w, D);
    ctx.restore();
  }
  const bar3 = {
    bg(L, f, lt) { V.glow(L, ISO.cx, ISO.cy + 130, 520, C.paper, 0.06 + 0.04 * f.pulse, AM); },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick;
      const psi = 0.55 + 0.35 * sin(t * 0.55) + 0.06 * sin(f.beat * PI), iso = makeIso(ISO.cx, ISO.cy, ISO.S, psi);
      ctx.save(); ctx.strokeStyle = rgba(C.paper, 0.14); ctx.lineWidth = 1; ctx.beginPath(); // floor grid
      const gz = -2 * LSP - 30, ge = ramp(lt, 0, 0.5);
      for (let i = -6; i <= 6; i++) {
        const q = i * 70, a0 = iso.pt(q, -420 * ge, gz), a1 = iso.pt(q, 420 * ge, gz), b0 = iso.pt(-420 * ge, q, gz), b1 = iso.pt(420 * ge, q, gz);
        ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]);
      }
      ctx.stroke(); ctx.restore();
      const active = lt < 1.5 ? clamp(Math.floor((lt - 0.3) / 0.15), 0, 4) : (4 - (f.beatI % 5)); // layer index shown hot (top first)
      for (let i = 0; i < LAYERS.length; i++) {
        const { panels, en } = layerPanels(i, lt, f);
        if (en < 0.02) continue;
        const sorted = panels.slice().sort((a, b) => (a.o[0] + a.u[0] * a.w * 0.5) * sin(psi) - (b.o[0] + b.u[0] * b.w * 0.5) * sin(psi));
        ctx.save(); ctx.globalAlpha = clamp(en * 1.4);
        for (const p of sorted) drawPanel(ctx, iso, LAYERS[i], p, i, 4 - i === (lt < 1.5 ? active : f.beatI % 5));
        ctx.restore();
      }
      // layer list
      const px = 130, py = 190, pw = 400, ph = 560, pen = pop(lt, 0.0, 0.5);
      ctx.save(); ctx.translate(px, py + ph / 2); ctx.scale(pen, pen); ctx.translate(-px, -py - ph / 2);
      panel(ctx, px, py, pw, ph, 0.92);
      label(ctx, "layers", px + 26, py + 44, 14, C.paper); mono(ctx, "5", px + pw - 26, py + 44, 14, C.mute, { align: "right" });
      ctx.strokeStyle = rgba(C.paper, 0.2); ctx.lineWidth = 1; line(ctx, px + 20, py + 62, px + pw - 20, py + 62); ctx.stroke();
      for (let r = 0; r < 5; r++) {
        const i = 4 - r, row = LAYERS[i], ry = py + 80 + r * 90;
        const slide = (1 - pop(lt, 0.12 + r * 0.06, 0.45)) * -420;
        const hot = r === (lt < 1.5 ? clamp(Math.floor((lt - 0.3) / 0.15), 0, 4) : f.beatI % 5);
        ctx.save(); ctx.translate(slide, 0);
        box(ctx, px + 14, ry, pw - 28, 76, 3); ctx.fillStyle = hot ? rgba(C.paper, 0.1) : rgba(C.paper, 0.03); ctx.fill();
        if (hot) { ctx.fillStyle = C.accent; ctx.fillRect(px + 14, ry, 3, 76); }
        ctx.fillStyle = row.c; ctx.fillRect(px + 40, ry + 14, 62, 48); ctx.strokeStyle = rgba(C.paper, 0.6); ctx.lineWidth = 1; ctx.strokeRect(px + 40, ry + 14, 62, 48);
        display(ctx, row.n, px + 120, ry + 36, 22, hot ? C.white : C.paper, { weight: 600 });
        mono(ctx, row.tag + " · 100%", px + 120, ry + 62, 14, C.dim);
        ctx.restore();
      }
      ctx.restore();
      // properties
      {
        const qx = 1440, qy = 160, qw = 330, qh = 280, qen = pop(lt, 0.2, 0.5);
        ctx.save(); ctx.translate(qx + qw / 2, qy + qh / 2); ctx.scale(qen, qen); ctx.translate(-qx - qw / 2, -qy - qh / 2);
        panel(ctx, qx, qy, qw, qh, 0.92);
        label(ctx, "properties", qx + 26, qy + 44, 14, C.paper);
        const avg = (layerFold(4, lt, f) + layerFold(2, lt, f)) / 2;
        const rows = [["fold", clamp(avg / 1.2), Math.round(avg * 57.3) + "°", true], ["depth", 0.5 + 0.3 * sin(t * 0.8), "62 px", false], ["opacity", 0.93, "93%", false]];
        rows.forEach((r, i) => {
          const y = qy + 98 + i * 62;
          label(ctx, r[0], qx + 26, y, 13, C.mute); mono(ctx, r[2], qx + qw - 26, y, 15, C.paper, { align: "right" });
          ctx.fillStyle = rgba(C.paper, 0.18); ctx.fillRect(qx + 26, y + 14, qw - 52, 2);
          ctx.fillStyle = r[3] ? C.accent : C.paper; ctx.fillRect(qx + 26, y + 14, (qw - 52) * r[1], 2);
          ctx.fillStyle = r[3] ? C.accent : C.paper; ctx.fillRect(qx + 26 + (qw - 52) * r[1] - 5, y + 9, 10, 12);
        });
        ctx.restore();
      }
    },
  };

  /* ---------------------------------------------------------------- BAR 4: tiles render, loupe reads back */
  const GR = { x0: 169, y0: 262, tw: 152, th: 86, gx: 14, gy: 14, cols: 6, rows: 4 };
  const WIN = { x: 130, y: 160, w: 1060, h: 500 };
  function thumbArt(i) {
    return V.cache("v2thumb_m" + i, 304, 172, (g, w, h) => {
      const p = i / 23;
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, C.ink); sky.addColorStop(0.6, C.steel); sky.addColorStop(1, V.mix(C.line, C.dim, 0.4 + 0.3 * p));
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = C.paper;
      for (let k = 0; k < 12; k++) { g.globalAlpha = 0.25 + 0.5 * rnd(k, 9); g.fillRect(rnd(k, 1) * w, rnd(k, 2) * h * 0.55, 2, 2); }
      g.globalAlpha = 1;
      const mx = 40 + (w - 80) * p, my = 118 - 86 * sin(PI * p);
      g.strokeStyle = rgba(C.paper, 0.35); g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= w; x += 8) { const q = x / w, y = 118 - 86 * sin(PI * q); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); // arc of the moon
      const gl = g.createRadialGradient(mx, my, 4, mx, my, 56); gl.addColorStop(0, rgba(C.paper, 0.5)); gl.addColorStop(1, rgba(C.paper, 0)); g.fillStyle = gl; g.fillRect(mx - 60, my - 60, 120, 120);
      g.fillStyle = C.paper; g.beginPath(); g.arc(mx, my, 18, 0, TAU); g.fill();
      g.fillStyle = C.line; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) g.lineTo(x, 126 + 12 * sin(x * 0.025 + p * 5)); g.lineTo(w, h); g.closePath(); g.fill();
      g.fillStyle = C.graphite; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) g.lineTo(x, 146 + 12 * sin(x * 0.04 - p * 7 + 1)); g.lineTo(w, h); g.closePath(); g.fill();
      g.fillStyle = rgba(C.ink, 0.75); g.fillRect(10, h - 34, 86, 24);
      g.fillStyle = C.paper; g.font = "600 17px " + MONO; g.textBaseline = "alphabetic"; g.fillText(String(i * 6 + 1).padStart(4, "0"), 18, h - 16);
    });
  }
  const thumbXY = (i) => { const c = i % GR.cols, r = Math.floor(i / GR.cols); return [GR.x0 + c * (GR.tw + GR.gx), GR.y0 + r * (GR.th + GR.gy), r, c]; };
  const thumbT0 = (i) => { const [, , r, c] = thumbXY(i); return 0.05 + r * 0.27 + c * 0.036; };
  function drawThumbs(ctx, lt, f, cull) {
    const NT = GR.cols * GR.rows;
    for (let i = 0; i < NT; i++) {
      const [x, y, r, c] = thumbXY(i);
      if (cull && (x > cull[2] || x + GR.tw < cull[0] || y > cull[3] || y + GR.th < cull[1])) continue;
      const prog = clamp((lt - thumbT0(i)) / 0.26), en = clamp((lt - thumbT0(i) + 0.1) / 0.25);
      if (en <= 0) continue;
      ctx.save(); ctx.globalAlpha = en;
      box(ctx, x, y, GR.tw, GR.th, 2); ctx.fillStyle = rgba(C.ink, 0.9); ctx.fill();
      if (prog > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, GR.tw, GR.th * prog); ctx.clip(); ctx.drawImage(thumbArt(i), x, y, GR.tw, GR.th); ctx.restore();
        if (prog < 1) {
          ctx.fillStyle = C.accent; ctx.fillRect(x, y + GR.th * prog - 1, GR.tw, 2);
          ctx.fillStyle = rgba(C.paper, 0.2); ctx.fillRect(x + 8, y + GR.th - 12, GR.tw - 16, 2);
          ctx.fillStyle = C.accent; ctx.fillRect(x + 8, y + GR.th - 12, (GR.tw - 16) * prog, 2);
        }
      } else { ctx.fillStyle = rgba(C.paper, 0.14); ctx.fillRect(x + 8, y + GR.th - 12, GR.tw - 16, 2); }
      ctx.strokeStyle = prog >= 1 ? rgba(C.paper, 0.6) : rgba(C.paper, 0.25); ctx.lineWidth = 1; box(ctx, x, y, GR.tw, GR.th, 2); ctx.stroke();
      if (prog >= 1) { const ck = ramp(lt, thumbT0(i) + 0.26, thumbT0(i) + 0.4); ctx.globalAlpha = en * ck; check(ctx, x + GR.tw - 14, y + 14, 11, C.paper, 2); }
      ctx.restore();
    }
  }
  function loupePos(lt) {
    return [kf(lt, [[1.05, 1180], [1.3, 1040, E.out3], [1.85, 520, E.inOut2], [2.6, 480]]), 598 + 8 * sin(lt * 4)];
  }
  const PRES4 = { x: 1660, y: 690 };
  const bar4 = {
    bg(L, f, lt) { V.glow(L, 660, 400, 640, C.paper, 0.05, AM); },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick, NT = GR.cols * GR.rows;
      const wen = ramp(lt, -0.1, 0.3);
      ctx.save(); ctx.globalAlpha = wen;
      panel(ctx, WIN.x, WIN.y, WIN.w, WIN.h, 0.92);
      let done = 0; for (let i = 0; i < NT; i++) if (lt >= thumbT0(i) + 0.26) done++;
      label(ctx, "render queue · frames/*.png", WIN.x + 30, WIN.y + 42, 14, C.paper);
      mono(ctx, `${String(done).padStart(2, "0")} / ${NT}`, WIN.x + WIN.w - 30, WIN.y + 42, 16, done === NT ? C.paper : C.mute, { align: "right" });
      ctx.fillStyle = rgba(C.paper, 0.15); ctx.fillRect(WIN.x + 30, WIN.y + 62, WIN.w - 60, 2);
      ctx.fillStyle = C.accent; ctx.fillRect(WIN.x + 30, WIN.y + 62, (WIN.w - 60) * (done / NT), 2);
      const curRow = clamp(Math.floor((lt - 0.05) / 0.27), 0, 3);
      if (lt > 0.05 && lt < 1.35) {
        const py = GR.y0 + curRow * (GR.th + GR.gy) + GR.th / 2, bx = GR.x0 - 22 + 3 * sin(t * 12);
        ctx.fillStyle = C.accent; ctx.beginPath(); ctx.moveTo(bx - 6, py - 7); ctx.lineTo(bx + 6, py); ctx.lineTo(bx - 6, py + 7); ctx.closePath(); ctx.fill();
      }
      drawThumbs(ctx, lt, f, null);
      ctx.restore();

      const lp = loupePos(lt), len = ramp(lt, 1.05, 1.3, E.out3);
      const colIdx = clamp(Math.floor((lp[0] - GR.x0) / (GR.tw + GR.gx)), 0, GR.cols - 1), idx = lt > 1.1 ? 3 * GR.cols + colIdx : Math.max(0, done - 1);
      // readback inspector
      const ip = { x: 1270, y: 160, w: 470, h: 360 }, ien = ramp(lt, 1.1, 1.4);
      if (ien > 0.01) {
        ctx.save(); ctx.globalAlpha = ien;
        panel(ctx, ip.x, ip.y, ip.w, ip.h, 0.94);
        label(ctx, "readback", ip.x + 26, ip.y + 42, 14, C.paper); mono(ctx, "getImageData", ip.x + ip.w - 26, ip.y + 42, 13, C.mute, { align: "right" });
        const pvx = ip.x + 26, pvy = ip.y + 62, pvw = ip.w - 52, pvh = Math.round(pvw * 9 / 16);
        ctx.drawImage(thumbArt(idx), pvx, pvy, pvw, pvh);
        ctx.strokeStyle = C.accent; ctx.lineWidth = 1.5; ctx.beginPath();
        const bl = 20; [[pvx, pvy, 1, 1], [pvx + pvw, pvy, -1, 1], [pvx, pvy + pvh, 1, -1], [pvx + pvw, pvy + pvh, -1, -1]].forEach(([x, y, a, b]) => { ctx.moveTo(x + a * bl, y); ctx.lineTo(x, y); ctx.lineTo(x, y + b * bl); });
        ctx.stroke();
        mono(ctx, `frame ${String(idx * 6 + 1).padStart(4, "0")} · 1920×1080`, ip.x + 26, pvy + pvh + 34, 16, C.paper);
        mono(ctx, "pixels match · diff 0.00", ip.x + 26, pvy + pvh + 60, 14, C.mute);
        const okk = ramp(lt, 1.5, 1.8); ctx.globalAlpha = ien * okk; check(ctx, ip.x + ip.w - 44, pvy + pvh + 46, 18, C.paper, 3);
        ctx.restore();
      }
      // loupe: hairline lens, magnified tiles inside
      if (len > 0.02) {
        const R = 112, M = 2.4;
        ctx.save(); ctx.globalAlpha = len;
        ctx.save(); circle(ctx, lp[0], lp[1], R); ctx.clip();
        ctx.fillStyle = C.ink; ctx.fillRect(lp[0] - R, lp[1] - R, R * 2, R * 2);
        ctx.translate(lp[0], lp[1]); ctx.scale(M, M); ctx.translate(-lp[0], -lp[1]);
        drawThumbs(ctx, lt, f, [lp[0] - R / M, lp[1] - R / M, lp[0] + R / M, lp[1] + R / M]);
        ctx.restore();
        ctx.strokeStyle = C.paper; ctx.lineWidth = 1.5; circle(ctx, lp[0], lp[1], R); ctx.stroke();
        ctx.strokeStyle = rgba(C.paper, 0.5); ctx.lineWidth = 1; circle(ctx, lp[0], lp[1], R + 8); ctx.stroke();
        for (let k = 0; k < 4; k++) { const a = k * PI / 2; line(ctx, lp[0] + cos(a) * (R + 8), lp[1] + sin(a) * (R + 8), lp[0] + cos(a) * (R + 22), lp[1] + sin(a) * (R + 22)); ctx.stroke(); }
        ctx.strokeStyle = C.accent; ctx.lineWidth = 1.2; line(ctx, lp[0] - 18, lp[1], lp[0] - 6, lp[1]); ctx.stroke(); line(ctx, lp[0] + 6, lp[1], lp[0] + 18, lp[1]); ctx.stroke(); line(ctx, lp[0], lp[1] - 18, lp[0], lp[1] - 6); ctx.stroke(); line(ctx, lp[0], lp[1] + 6, lp[0], lp[1] + 18); ctx.stroke();
        mono(ctx, `×${M.toFixed(1)}`, lp[0], lp[1] + R + 44, 14, C.mute, { align: "center" });
        ctx.restore();
      }
      // a tile travels from the loupe into the presence
      const fa = (lt - 1.86) / 0.44;
      if (fa > 0 && fa < 1) {
        const e = E.inOut2(fa), x = lerp(lp[0], PRES4.x, e), y = lerp(lp[1], PRES4.y, e) - 120 * sin(PI * e), sc = lerp(1.0, 0.2, e);
        ctx.strokeStyle = rgba(C.accent, 0.7); ctx.lineWidth = 1; line(ctx, lp[0], lp[1], x, y); ctx.stroke();
        ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.drawImage(thumbArt(idx), -GR.tw / 2, -GR.th / 2, GR.tw, GR.th);
        ctx.strokeStyle = C.paper; ctx.lineWidth = 1.5 / sc; ctx.strokeRect(-GR.tw / 2, -GR.th / 2, GR.tw, GR.th); ctx.restore();
      }
    },
    fg(L, f, lt) {
      if (lt > 2.15 && lt < 2.7) {
        const a = Math.exp(-Math.max(0, lt - 2.28) * 6);
        V.glow(L, PRES4.x, PRES4.y, 230, C.white, 0.5 * a, ADD);
        return [[PRES4.x - 240, PRES4.y - 240, PRES4.x + 240, PRES4.y + 240]];
      }
      return null;
    },
  };

  /* ---------------------------------------------------------------- BAR 5: defect marked and patched */
  const MON = { x: 130, y: 188, w: 880, h: 465 };
  function frameArt() {
    return V.cache("v2frame_m", 880, 465, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, C.ink); sky.addColorStop(0.55, C.steel); sky.addColorStop(0.85, V.mix(C.line, C.dim, 0.5));
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = C.paper;
      for (let k = 0; k < 60; k++) { g.globalAlpha = 0.25 + 0.5 * rnd(k, 9); const z = 1.5 + 1.5 * rnd(k, 11); g.fillRect(rnd(k, 1) * w, rnd(k, 2) * h * 0.55, z, z); }
      g.globalAlpha = 1;
      g.strokeStyle = rgba(C.paper, 0.3); g.lineWidth = 1; // faint construction arcs
      for (let r = 120; r <= 360; r += 60) { g.beginPath(); g.arc(690, 150, r, 0, TAU); g.stroke(); }
      const gl = g.createRadialGradient(690, 150, 20, 690, 150, 170); gl.addColorStop(0, rgba(C.paper, 0.4)); gl.addColorStop(1, rgba(C.paper, 0)); g.fillStyle = gl; g.fillRect(500, 0, 380, 330);
      g.fillStyle = C.paper; g.beginPath(); g.arc(690, 150, 62, 0, TAU); g.fill();
      g.fillStyle = rgba(C.dim, 0.5); for (const [cx2, cy2, r2] of [[-20, -14, 13], [18, 12, 18], [-6, 26, 8], [26, -24, 7]]) { g.beginPath(); g.arc(690 + cx2, 150 + cy2, r2, 0, TAU); g.fill(); }
      g.fillStyle = C.line; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, 320 + 36 * sin(x * 0.011 + 1) + 14 * sin(x * 0.03)); g.lineTo(w, h); g.closePath(); g.fill();
      g.fillStyle = C.graphite; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, 372 + 24 * sin(x * 0.017 - 2) + 10 * sin(x * 0.05)); g.lineTo(w, h); g.closePath(); g.fill();
      g.fillStyle = C.ink;
      for (let k = 0; k < 17; k++) { const x = 30 + k * 52 + 14 * rnd(k, 31), base = 420 + 14 * sin(k * 1.7) + 20 * rnd(k, 32), th = 54 + 34 * rnd(k, 33); g.beginPath(); g.moveTo(x - 16, base); g.lineTo(x, base - th); g.lineTo(x + 16, base); g.closePath(); g.fill(); }
      g.fillStyle = rgba(C.ink, 0.75); g.fillRect(14, h - 44, 100, 28);
      g.fillStyle = C.paper; g.font = "600 20px " + MONO; g.fillText("0412", 24, h - 23);
    });
  }
  const BUG = { x: MON.x + 372, y: MON.y + 318 };
  const T_SPOT = 1.05, T_FIX = 1.51, T_GLITCH = 0.45;
  function glitchAmt(lt) {
    if (lt < 0.18) return 0;
    if (lt < 0.3) return 0.25 * sin(PI * (lt - 0.18) / 0.12);
    if (lt < T_GLITCH) return 0;
    if (lt < T_FIX) return 1;
    return Math.max(0, 1 - (lt - T_FIX) / 0.3);
  }
  function defectBlocks(ctx, t, lt, gA) {
    if (lt < T_GLITCH - 0.05) return;
    const q = Math.floor(t * 24), shrink = lt >= T_FIX ? 1 - ramp(lt, T_FIX, T_FIX + 0.18, E.in2) : 1;
    if (shrink <= 0.01) return;
    const en = ramp(lt, T_GLITCH - 0.05, T_GLITCH + 0.15);
    ctx.save(); ctx.translate(BUG.x, BUG.y);
    for (let i = 0; i < 22; i++) {
      const a = rnd(i, 1) * TAU, d = (6 + 44 * rnd(i, 2)) * shrink + (V.rand(i, q) - 0.5) * 12 * (lt < T_FIX ? 1 : 0);
      const s = (4 + 14 * rnd(i, 3)) * shrink * en;
      ctx.fillStyle = i % 5 === 0 ? C.ink : C.paper; ctx.globalAlpha = 0.9;
      ctx.fillRect(cos(a) * d - s / 2, sin(a) * d * 0.6 - s / 2, s, s * (0.4 + 0.6 * rnd(i, 4)));
    }
    ctx.globalAlpha = 0.7; ctx.fillStyle = C.paper; ctx.fillRect(-90 * shrink * en, -1 + (V.rand(5, q) - 0.5) * 10, 180 * shrink * en, 2);
    ctx.restore();
  }
  const bar5 = {
    bg(L, f, lt) { V.glow(L, MON.x + MON.w / 2, MON.y + MON.h / 2, 560, C.paper, 0.05 + 0.03 * f.pulse, AM); },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick, gA = glitchAmt(lt), en = ramp(lt, -0.1, 0.3);
      ctx.save(); ctx.globalAlpha = en;
      ctx.fillStyle = rgba(C.graphite, 0.95); box(ctx, MON.x - 14, MON.y - 52, MON.w + 28, MON.h + 70, 4); ctx.fill();
      ctx.strokeStyle = rgba(C.paper, 0.3); ctx.lineWidth = 1; ctx.stroke();
      label(ctx, "frame inspector", MON.x, MON.y - 22, 13, C.mute);
      mono(ctx, "0412 · 00:13:12", MON.x + MON.w, MON.y - 22, 14, C.mute, { align: "right" });
      ctx.save(); ctx.beginPath(); ctx.rect(MON.x, MON.y, MON.w, MON.h); ctx.clip(); ctx.translate(MON.x, MON.y);
      const art = frameArt();
      if (gA > 0.01) {
        const q = Math.floor(t * 20), N = 18, sh = MON.h / N;
        ctx.fillStyle = C.ink; ctx.fillRect(0, 0, MON.w, MON.h);
        for (let j = 0; j < N; j++) {
          const on = V.rand(j, q) < 0.4 * gA + 0.08 * gA, off = on ? (V.rand(j, q + 100) - 0.5) * 110 * gA : 0;
          ctx.drawImage(art, 0, j * sh, MON.w, sh + 1, off, j * sh, MON.w, sh + 1);
        }
        ctx.globalAlpha = 0.28 * gA; ctx.drawImage(art, 10 * gA * (0.6 + 0.4 * kick), 0); ctx.globalAlpha = 1;
        for (let j = 0; j < 4; j++) if (V.rand(j, q + 300) < 0.55 * gA) { ctx.fillStyle = rgba(C.paper, 0.35); ctx.fillRect(0, V.rand(j, q + 400) * MON.h, MON.w, 2 + 8 * V.rand(j, q + 500)); }
      } else ctx.drawImage(art, 0, 0);
      ctx.fillStyle = rgba(C.ink, 0.12); for (let y = 0; y < MON.h; y += 6) ctx.fillRect(0, y, MON.w, 2);
      ctx.restore();
      ctx.restore();
      ctx.save(); ctx.globalAlpha = en; ctx.translate(-MON.x, -MON.y); ctx.translate(MON.x, MON.y);
      ctx.restore();

      ctx.save(); ctx.globalAlpha = en;
      defectBlocks(ctx, t, lt, gA);
      // marker ring
      if (lt >= T_SPOT) {
        const k = clamp((lt - T_SPOT) / 0.3), e = E.outBack(k), rr = 66 * (1 + 2.2 * (1 - e));
        const fixed = lt >= T_FIX, sc2 = fixed ? 1 - 0.6 * ramp(lt, T_FIX + 0.05, T_FIX + 0.4, E.inOut2) : 1;
        ctx.save(); ctx.translate(BUG.x, BUG.y); ctx.scale(sc2, sc2); ctx.globalAlpha = en * clamp(k * 2);
        ctx.strokeStyle = fixed ? C.paper : C.accent; ctx.lineWidth = 2; circle(ctx, 0, 0, rr); ctx.stroke();
        ctx.lineWidth = 1; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 40; circle(ctx, 0, 0, rr + 14); ctx.stroke(); ctx.setLineDash([]);
        for (let i = 0; i < 4; i++) { const a = i * PI / 2; line(ctx, cos(a) * (rr + 20), sin(a) * (rr + 20), cos(a) * (rr + 38), sin(a) * (rr + 38)); ctx.stroke(); }
        ctx.restore();
        const lk = ramp(lt, T_SPOT + 0.12, T_SPOT + 0.3);
        ctx.globalAlpha = en * lk;
        const lx = BUG.x + 70, ly = BUG.y - 110;
        ctx.strokeStyle = fixed ? C.paper : C.accent; ctx.lineWidth = 1; line(ctx, BUG.x + 46, BUG.y - 46, lx, ly + 18); ctx.stroke();
        ctx.fillStyle = fixed ? C.paper : C.accent; box(ctx, lx, ly - 4, fixed ? 130 : 210, 30, 2); ctx.fill();
        mono(ctx, fixed ? "PATCHED" : "DEFECT x412 y288", lx + 12, ly + 17, 15, C.ink);
      }
      // patch travelling from the log to the defect
      const fl = (lt - 1.15) / (T_FIX - 1.15);
      if (fl > 0 && fl < 1) {
        const e = E.inOut2(fl), px = lerp(1180, BUG.x, e), py = lerp(330, BUG.y, e), s = lerp(1, 0.55, e);
        ctx.save(); ctx.translate(px, py); ctx.scale(s, s);
        ctx.fillStyle = rgba(C.ink, 0.8); ctx.fillRect(-60, -34, 120, 68); ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.strokeRect(-60, -34, 120, 68);
        mono(ctx, "PATCH", 0, 6, 18, C.paper, { align: "center" }); ctx.restore();
      }
      if (lt >= T_FIX && lt < T_FIX + 0.9) { // shock ring and a few points
        const a = lt - T_FIX;
        ctx.strokeStyle = C.paper; ctx.globalAlpha = en * (1 - a); ctx.lineWidth = 1.5; circle(ctx, BUG.x, BUG.y, 30 + 280 * E.out3(a)); ctx.stroke();
        ctx.fillStyle = C.paper;
        for (let i = 0; i < 18; i++) { const an = (i / 18) * TAU + rnd(i, 3), sp = 120 + 240 * rnd(i, 4); ctx.globalAlpha = en * (1 - a); ctx.fillRect(BUG.x + cos(an) * sp * E.out3(a) - 2, BUG.y + sin(an) * sp * E.out3(a) * 0.8 - 2, 4, 4); }
      }
      ctx.restore();

      // log
      {
        const lx = 1060, ly = 188, lw = 480, lh = 330, lk = ramp(lt, 0.0, 0.4);
        ctx.save(); ctx.globalAlpha = lk;
        panel(ctx, lx, ly, lw, lh, 0.94);
        label(ctx, "debug.log", lx + 26, ly + 42, 13, C.mute);
        const Ls = [[0.05, "> inspect frames/0412.png", C.paper], [0.5, "! defect: 1 block cluster", C.accent], [T_SPOT, "> locate  x=412 y=288", C.mute], [1.25, "> patch --apply 0412", C.paper], [T_FIX + 0.1, "  0412 clean", C.paper], [T_FIX + 0.35, "  track ok · 0 defects", C.paper]];
        Ls.forEach((r, i) => { const s2 = V.typed(r[1], r[0], 44, lt); if (s2) mono(ctx, s2, lx + 26, ly + 90 + i * 36, 17, r[2]); });
        ctx.restore();
      }
      // timeline
      {
        const tx0 = 130, ty0 = 676, tw = 1410, th = 176, tk = ramp(lt, 0.1, 0.5);
        ctx.save(); ctx.globalAlpha = tk;
        panel(ctx, tx0, ty0, tw, th, 0.94);
        const sweep = ramp(lt, T_FIX + 0.05, 2.3, E.inOut2);
        ["V1", "FX", "A1"].forEach((nm, r) => {
          const y = ty0 + 20 + r * 50;
          label(ctx, nm, tx0 + 20, y + 28, 13, C.dim);
          if (r === 0) {
            for (let c = 0; c < 12; c++) {
              const x = tx0 + 70 + c * 108, bad = c === 6, badOn = lt >= T_GLITCH + 0.15, good = lt >= T_FIX && sweep * (tw - 80) > x - tx0 - 70;
              let fill = rgba(C.paper, 0.12 + 0.05 * (c % 2)), stroke = rgba(C.paper, 0.5);
              if (bad && badOn) { fill = lt >= T_FIX ? C.paper : C.accent; stroke = fill; } else if (good) { fill = rgba(C.paper, 0.85); stroke = fill; }
              ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1; box(ctx, x, y, 98, 40, 2); ctx.fill(); ctx.stroke();
              if (bad && badOn) { if (lt >= T_FIX) check(ctx, x + 49, y + 18, 14, C.ink, 2.5); else mono(ctx, "!", x + 49, y + 28, 24, C.ink, { align: "center", alpha: 0.5 + 0.5 * V.blink(t, 4) }); }
            }
          } else if (r === 1) {
            for (const [a, b] of [[0, 3.3], [4.1, 7.2], [8, 11.6]]) { ctx.fillStyle = rgba(C.paper, 0.25); ctx.fillRect(tx0 + 70 + a * 108, y + 8, (b - a) * 108, 24); }
          } else {
            ctx.fillStyle = rgba(C.paper, 0.7);
            for (let i = 0; i < 100; i++) { const h2 = 3 + 30 * clamp(V.av("rms", t + (i - 50) * 0.045) * 0.9); ctx.fillRect(tx0 + 70 + i * 13, y + 20 - h2 / 2, 7, h2); }
          }
        });
        const phx = tx0 + 70 + clamp((lt + 0.2) / 2.6) * 1240;
        ctx.fillStyle = C.accent; ctx.fillRect(phx - 1, ty0 + 8, 2, th - 16);
        ctx.restore();
      }
    },
  };

  /* ---------------------------------------------------------------- BAR 6: loop, run 2, run 3 */
  const LOOP = { x: 560, y: 480, R: 190 };
  const RUNS = [{ t: 0.0, sp: 1.0, tag: "2.4 s" }, { t: 0.6, sp: 1.8, tag: "1.3 s" }, { t: 1.2, sp: 3.0, tag: "0.8 s" }];
  const CARD = { x: 1050, y: 150, w: 420, h: 220, gap: 14 };
  const runIdx = (lt) => (lt >= 1.2 ? 2 : lt >= 0.6 ? 1 : 0);
  function loopAngle(lt, t) {
    return -t * 1.0 - (E.inOut3(clamp((lt - 0.6) / 0.5)) + E.inOut3(clamp((lt - 1.2) / 0.5)) * 2) * TAU - ramp(lt, 1.8, 2.4, E.in2) * TAU * 1.5;
  }
  const rewindAmt = (lt) => Math.max(sin(PI * clamp((lt - 0.46) / 0.2)), sin(PI * clamp((lt - 1.06) / 0.2)));
  function miniScene(ctx, tau, w, h) { // the same little scene on every run: a point orbits, the ring pulses when it passes the top
    ctx.fillStyle = C.ink; ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.34;
    ctx.strokeStyle = rgba(C.paper, 0.35); ctx.lineWidth = 1; circle(ctx, cx, cy, R); ctx.stroke();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; line(ctx, cx + cos(a) * R, cy + sin(a) * R, cx + cos(a) * (R + (i % 6 ? 5 : 11)), cy + sin(a) * (R + (i % 6 ? 5 : 11))); ctx.stroke(); }
    const a = tau * TAU - PI / 2, ra = clamp((tau - 0.0) / 0.5);
    ctx.strokeStyle = rgba(C.paper, 0.5 * (1 - ra)); ctx.lineWidth = 1.5; circle(ctx, cx, cy - R, 6 + 60 * E.out3(ra)); ctx.stroke();
    for (let k = 1; k < 8; k++) { ctx.fillStyle = rgba(C.paper, 0.5 - k * 0.06); const b = a - k * 0.09; ctx.fillRect(cx + cos(b) * R - 2, cy + sin(b) * R - 2, 4, 4); }
    ctx.fillStyle = C.paper; ctx.fillRect(cx + cos(a) * R - 4, cy + sin(a) * R - 4, 8, 8);
  }
  function cardTau(i, lt) { const r = RUNS[i]; if (lt < r.t) return 0; return ((((lt - r.t) * r.sp / 1.2) % 1) + 1) % 1; }
  const bar6 = {
    bg(L, f, lt) {
      V.glow(L, LOOP.x, LOOP.y, 520, C.paper, 0.07 + 0.04 * f.pulse, AM);
      for (const k of kickAges(f.t, 0.8)) {
        const a = k.age; L.globalAlpha = (1 - a / 0.8) * 0.12; L.strokeStyle = C.paper; L.lineWidth = 30 * (1 - a / 1.1);
        circle(L, LOOP.x, LOOP.y, LOOP.R + 40 + 520 * E.out3(a / 0.8)); L.stroke();
      }
      L.globalAlpha = 1;
    },
    draw(ctx, f, lt) {
      const t = f.t, kick = f.kick, ri = runIdx(lt), ang = loopAngle(lt, t), rw = rewindAmt(lt), R = LOOP.R;
      const en = ramp(lt, -0.1, 0.35);
      ctx.save(); ctx.translate(LOOP.x, LOOP.y); ctx.globalAlpha = en;
      // dial ticks
      ctx.strokeStyle = rgba(C.paper, 0.4); ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU + ang * 0.2, r0 = R + 38, r1 = r0 + (i % 6 ? 6 : 14); ctx.moveTo(cos(a) * r0, sin(a) * r0); ctx.lineTo(cos(a) * r1, sin(a) * r1); }
      ctx.stroke();
      // two chasing arrows as precise arcs with trails
      ctx.lineCap = "butt";
      for (let a = 0; a < 2; a++) {
        const base = ang + a * PI;
        for (let k = 6; k >= 0; k--) { ctx.strokeStyle = rgba(C.paper, 0.05 + 0.03 * (6 - k)); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R - k * 5, base - 1.25, base - 0.08); ctx.stroke(); }
        ctx.strokeStyle = C.paper; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, R, base - 1.25, base - 0.08); ctx.stroke();
        const hx = cos(base - 0.06) * R, hy = sin(base - 0.06) * R;
        ctx.save(); ctx.translate(hx, hy); ctx.rotate(base - 0.06);
        ctx.beginPath(); ctx.moveTo(-14, -2); ctx.lineTo(14, -2); ctx.lineTo(0, 30); ctx.closePath(); ctx.fillStyle = a === 0 ? C.accent : C.paper; ctx.fill(); ctx.restore();
      }
      // counter
      const num = ri + 1, tch = RUNS[ri].t, fk = clamp((lt - tch) / 0.3);
      ctx.save(); ctx.scale(1, ri === 0 ? 1 : clamp(0.1 + 0.9 * E.outBack(fk), 0, 1.1));
      display(ctx, String(num), 0, 68, 190, C.paper, { align: "center", weight: 900 });
      ctx.restore();
      label(ctx, "run", 0, -92, 18, C.mute, { align: "center" });
      ctx.fillStyle = C.accent; ctx.fillRect(-26, 96, 52 * (1 - 0.4 * (1 - fk)), 3);
      ctx.restore();
      // speed read-out
      {
        const tk = ramp(lt, RUNS[ri].t + 0.05, RUNS[ri].t + 0.3), x0 = LOOP.x, y0 = LOOP.y + R + 92;
        ctx.save(); ctx.globalAlpha = en * tk; mono(ctx, `SPEED ×${RUNS[ri].sp.toFixed(1)}`, x0, y0, 24, C.paper, { align: "center", spacing: 3 }); mono(ctx, `LOOP ${RUNS[ri].tag}`, x0, y0 + 30, 15, C.mute, { align: "center", spacing: 3 }); ctx.restore();
      }
      if (rw > 0.02) { // rewind: two triangles and tracking lines
        ctx.save(); ctx.globalAlpha = rw;
        const x0 = LOOP.x - 80, y0 = LOOP.y - R - 74;
        for (let i = 0; i < 2; i++) { ctx.fillStyle = C.paper; ctx.beginPath(); const bx = x0 + i * 22; ctx.moveTo(bx + 16, y0 - 10); ctx.lineTo(bx, y0); ctx.lineTo(bx + 16, y0 + 10); ctx.closePath(); ctx.fill(); }
        label(ctx, "rewind", x0 + 54, y0 + 6, 14, C.paper);
        const q = Math.floor(t * 30);
        ctx.fillStyle = C.paper; ctx.globalAlpha = 0.35 * rw;
        for (let i = 0; i < 6; i++) ctx.fillRect(LOOP.x - 300 + (V.rand(i, q) - 0.5) * 50, LOOP.y - 220 + V.rand(i, q + 9) * 440, 600, 1 + 4 * V.rand(i, q + 3));
        ctx.restore();
      }
      // run cards
      for (let i = 0; i < 3; i++) {
        const r = RUNS[i], cy0 = CARD.y + i * (CARD.h + CARD.gap), cx0 = CARD.x;
        const ck = ramp(lt, r.t - 0.05, r.t + 0.3); if (ck < 0.01) continue;
        ctx.save(); ctx.globalAlpha = ck; ctx.translate((1 - ck) * 60, 0);
        panel(ctx, cx0, cy0, CARD.w, CARD.h, 0.94);
        const active = i === ri;
        label(ctx, `run ${i + 1}`, cx0 + 20, cy0 + 34, 14, C.paper);
        if (i < ri) check(ctx, cx0 + 104, cy0 + 29, 12, C.paper, 2);
        mono(ctx, `×${r.sp.toFixed(1)}  ${r.tag}`, cx0 + CARD.w - 20, cy0 + 34, 14, C.mute, { align: "right" });
        ctx.save(); ctx.beginPath(); ctx.rect(cx0 + 16, cy0 + 48, CARD.w - 32, CARD.h - 66); ctx.clip(); ctx.translate(cx0 + 16, cy0 + 48);
        const tau = cardTau(i, lt), pw = CARD.w - 32, ph = CARD.h - 66;
        miniScene(ctx, rw > 0.05 && active ? 1 - tau : tau, pw, ph);
        ctx.fillStyle = rgba(C.paper, 0.15); ctx.fillRect(0, ph - 3, pw, 3); ctx.fillStyle = active ? C.accent : C.paper; ctx.fillRect(0, ph - 3, pw * tau, 3);
        ctx.restore(); ctx.restore();
      }
    },
  };

  /* ---------------------------------------------------------------- BAR 7: effort dial, riser */
  const DIAL = { x: 600, y: 620, R: 330 };
  const DIAL_SEG = ["LOW", "MEDIUM", "HIGH", "EXTRA HIGH"];
  function needleVal(lt, t) {
    const v = kf(lt, [[0, 0.1], [0.3, 0.46, E.outBack], [0.62, 0.64, E.outBack], [1.0, 0.78, E.outBack], [1.2, 1.04, E.out3], [1.5, 0.99, E.inOut2]]);
    return v + (lt > 1.2 ? sin(t * 52) * (0.005 + 0.012 * ramp(lt, 1.5, 2.3, E.in2)) : 0);
  }
  const PX7 = { x: 1330, y: 520 };
  const bar7 = {
    bg(L, f, lt) {
      const t = f.t, k = ramp(lt, 1.4, 2.3, E.in2);
      V.glow(L, PX7.x, PX7.y, 520 + 300 * k, C.paper, 0.07 + 0.3 * k, AM);
      V.glow(L, DIAL.x, DIAL.y - 60, 520, C.paper, 0.04 + 0.08 * ramp(lt, 1.1, 1.6), AM);
      for (const k2 of kickAges(f.t, 0.8)) {
        const a = k2.age; L.globalAlpha = (1 - a / 0.8) * (0.08 + 0.14 * ramp(lt, 1.4, 2.2)); L.strokeStyle = C.paper; L.lineWidth = 20 * (1 - a / 1.1);
        circle(L, PX7.x, PX7.y, 120 + 700 * E.out3(a / 0.8)); L.stroke();
      }
      if (k > 0.02) { // riser: extra rings on every eighth note
        const per = 0.3 / (1 + k);
        for (let q = 0; q < 4; q++) { const e = ((t % per) / per + q) * 0.25; L.globalAlpha = k * 0.3 * (1 - e); L.strokeStyle = C.paper; L.lineWidth = 20 * (1 - e); circle(L, PX7.x, PX7.y, 80 + 900 * E.out2(e)); L.stroke(); }
      }
      L.globalAlpha = 1;
    },
    draw(ctx, f, lt) {
      const t = f.t, pulse = f.pulse, R = DIAL.R, en = ramp(lt, -0.1, 0.35);
      const val = needleVal(lt, t), na = PI + clamp(val, -0.05, 1.08) * PI, maxed = val > 0.97;
      const shake = maxed ? (V.rand(Math.floor(t * 40), 1) - 0.5) * 2 * ramp(lt, 1.5, 2.3, E.in2) : 0;
      ctx.save(); ctx.translate(DIAL.x + shake, DIAL.y); ctx.globalAlpha = en;
      // plate
      ctx.strokeStyle = rgba(C.paper, 0.3); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, R + 56, PI, TAU); ctx.stroke(); line(ctx, -R - 56, 0, R + 56, 0); ctx.stroke();
      // segments
      DIAL_SEG.forEach((nm, i) => {
        const a0 = PI + (i / 4) * PI + 0.012, a1 = PI + ((i + 1) / 4) * PI - 0.012, reached = val * 4 > i, last = i === 3;
        ctx.lineCap = "butt"; ctx.lineWidth = 18; ctx.strokeStyle = reached ? (last ? C.accent : rgba(C.paper, 0.9 - 0.15 * (3 - i))) : rgba(C.paper, 0.14);
        ctx.beginPath(); ctx.arc(0, 0, R - 8, a0, a1); ctx.stroke();
        const am = (a0 + a1) / 2;
        ctx.save(); ctx.translate(cos(am) * (R + 28), sin(am) * (R + 28)); ctx.rotate(am + PI / 2);
        mono(ctx, nm, 0, 5, last ? 16 : 14, last && reached ? C.accent : C.mute, { align: "center", spacing: 3 }); ctx.restore();
      });
      ctx.strokeStyle = rgba(C.paper, 0.7); ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i <= 40; i++) { const a = PI + (i / 40) * PI, r0 = R - 30, r1 = R - 30 - (i % 10 === 0 ? 24 : 12); ctx.moveTo(cos(a) * r0, sin(a) * r0); ctx.lineTo(cos(a) * r1, sin(a) * r1); }
      ctx.stroke();
      // needle
      ctx.save(); ctx.rotate(na);
      ctx.fillStyle = C.paper; ctx.beginPath(); ctx.moveTo(-24, -3); ctx.lineTo(R - 46, -1.2); ctx.lineTo(R - 46, 1.2); ctx.lineTo(-24, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = maxed ? C.accent : C.paper; ctx.fillRect(R - 62, -3, 16, 6);
      ctx.restore();
      ctx.fillStyle = C.ink; ctx.strokeStyle = C.paper; ctx.lineWidth = 1.5; circle(ctx, 0, 0, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = maxed ? C.accent : C.paper; circle(ctx, 0, 0, 5 + 2 * pulse); ctx.fill();
      // read-out
      const ro = lt > 1.2 ? "EXTRA HIGH" : lt > 0.62 ? "HIGH" : "MEDIUM";
      panel(ctx, -190, 52, 380, 100, 0.94);
      if (maxed) { ctx.strokeStyle = C.accent; ctx.lineWidth = 1.5; box(ctx, -190, 52, 380, 100, 4); ctx.stroke(); }
      label(ctx, "effort", 0, 88, 15, C.mute, { align: "center", spacing: 6 });
      display(ctx, ro, 0, 134, 44, maxed ? C.accent : C.paper, { align: "center", spacing: 2 });
      ctx.restore();
      // deadpan line
      const bk = ramp(lt, 1.5, 1.8);
      if (bk > 0.01) { ctx.save(); ctx.globalAlpha = bk; mono(ctx, "boredom: 0.0 %", DIAL.x, DIAL.y + 214, 17, C.mute, { align: "center", spacing: 2 }); ctx.restore(); }
      // sparks off the needle tip at max: a few square points
      if (lt > 1.2) {
        const R2 = R - 46, tipx = DIAL.x + R2 * cos(PI + 0.99 * PI), tipy = DIAL.y + R2 * sin(PI + 0.99 * PI);
        for (let i = 0; i < 14; i++) {
          const per = 0.45, a = ((t + rnd(i, 1) * per) % per) / per, an = -PI * (0.2 + 0.6 * rnd(i, 2)) + 0.3;
          ctx.globalAlpha = (1 - a) * clamp((lt - 1.2) / 0.1); ctx.fillStyle = i % 4 === 0 ? C.accent : C.paper;
          ctx.fillRect(tipx + cos(an) * 200 * a * (0.5 + rnd(i, 3)) - 2, tipy + sin(an) * 200 * a * (0.5 + rnd(i, 3)) + 240 * a * a - 2, 4, 4);
        }
        ctx.globalAlpha = 1;
      }
    },
    over(ctx, f, lt) {
      const t = f.t, k = ramp(lt, 1.25, 2.15, E.in2), en = ramp(lt, 0.2, 0.7);
      // orbit hairlines with square points around the presence
      ctx.save();
      for (let j = 0; j < 2; j++) {
        ctx.strokeStyle = rgba(C.paper, 0.22 * en); ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(PX7.x, PX7.y, 330 + j * 60, 80 + j * 24, -0.18 + j * 0.1, 0, TAU); ctx.stroke();
        ctx.fillStyle = C.paper;
        for (let i = 0; i < 5; i++) {
          const ph = t * (0.7 + 0.35 * j) * (1 + 2.2 * k) + (i / 5) * TAU + j, rx = 330 + j * 60, ry = 80 + j * 24, rot = -0.18 + j * 0.1;
          const ex = cos(ph) * rx, ey = sin(ph) * ry, x = PX7.x + ex * cos(rot) - ey * sin(rot), y = PX7.y + ex * sin(rot) + ey * cos(rot);
          ctx.globalAlpha = en * (sin(ph) > 0 ? 1 : 0.5); ctx.fillRect(x - 3, y - 3, 6, 6);
        }
      }
      ctx.restore();
      if (k > 0.02) { // hairlines converge on the presence, white-out rim
        ctx.save(); ctx.strokeStyle = C.paper; ctx.lineCap = "butt";
        for (let i = 0; i < 44; i++) {
          const ph = ((t * (0.9 + 1.4 * rnd(i, 2)) * (1 + k) + rnd(i, 3)) % 1), an = (i / 44) * TAU + rnd(i, 1);
          const r1 = 980 * Math.pow(1 - ph, 1.6) + 80, r2 = 980 * Math.pow(Math.max(0, 1 - ph - 0.06), 1.6) + 80;
          ctx.globalAlpha = k * (0.15 + 0.6 * ph); ctx.lineWidth = 1 + 2 * ph * k;
          line(ctx, PX7.x + cos(an) * r1, PX7.y + sin(an) * r1 * 0.72, PX7.x + cos(an) * r2, PX7.y + sin(an) * r2 * 0.72); ctx.stroke();
        }
        ctx.restore();
        const g = ctx.createRadialGradient(960, 540, 380, 960, 540, 1150); g.addColorStop(0, rgba(C.paper, 0)); g.addColorStop(1, rgba(C.paper, 0.6 * k));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = rgba(C.paper, 0.14 * ramp(lt, 1.95, 2.35, E.in2)); ctx.fillRect(0, 0, W, H);
      }
    },
  };

  const BARS = [bar0, bar1, bar2, bar3, bar4, bar5, bar6, bar7];

  /* ------------------------------------------------------------ the scene */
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
  function wipeStreak(ctx, wp) { // a slanted white light edge with a thin accent line trailing it
    const k = sin(PI * clamp(wp.p)); if (k < 0.02) return;
    ctx.save(); ctx.globalCompositeOperation = ADD;
    ctx.translate(wp.x, H / 2); ctx.rotate(Math.atan2(2 * SK, H) * -wp.dir * wp.dir);
    const hw = 130, gr = ctx.createLinearGradient(-hw, 0, hw, 0);
    gr.addColorStop(0, rgba(C.paper, 0)); gr.addColorStop(0.42, rgba(C.paper, 0.18 * k)); gr.addColorStop(0.5, rgba(C.white, 0.9 * k)); gr.addColorStop(0.58, rgba(C.paper, 0.18 * k)); gr.addColorStop(1, rgba(C.paper, 0));
    ctx.fillStyle = gr; ctx.fillRect(-hw, -H * 0.65, hw * 2, H * 1.3);
    ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = rgba(C.accent, k); ctx.fillRect(-wp.dir * 40 - 1.5, -H * 0.65, 3, H * 1.3);
    ctx.restore();
  }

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
      backdropCrisp(ctx, f);
      for (const p of parts) { const b = BARS[p.i]; if (b && b.draw) clipped(ctx, p.poly, () => b.draw(ctx, f, p.lt)); }
      sceneLabel(ctx, f, st, bar, lt);
      drawPresence(ctx, f, st, bar, lt);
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
