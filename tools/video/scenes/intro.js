/* intro (0 - 9.6 s), design v2: quiet, monochrome, technical.
 * bar 1  "Screen goes dark"   a CRT monitor shows a greyscale test card, the picture collapses to a line and a dot
 * bar 2  "Cursor blinks"      the terminal switches on, a block cursor blinks on the beat, a boot log scrolls
 * bar 3  "Sonnet 5.5"         "sonnet-5.5" is typed in time with the spoken syllables, `effort: extra high` slides in
 * bar 4  "Wakes up and thinks" the letters are drawn into the cursor, the block cursor dissolves into the model's
 *                              presence (V.Presence block -> sphere), labels and tick ring appear, riser
 * Everything is a closed-form function of time. All helpers live in this IIFE.
 */
(function () {
  const V = window.V;
  const E = V.ease, clamp = V.clamp, lerp = V.lerp, smooth = V.smooth;
  const W = 1920, H = 1080, TAU = Math.PI * 2;
  const MONO = V.MONO;
  const C = V.C, PAPER = C.paper, INK = C.ink, GRAPH = C.graphite, STEEL = C.steel, LINE = C.line, DIM = C.dim, MUTE = C.mute, ACC = C.accent, ACCD = C.accentDim;
  const ramp = (t, a, b, e) => V.ramp(t, a, b, e || E.inOut3);
  const out3 = (t, a, b) => V.ramp(t, a, b, E.out3);
  const back = (t, a, b) => { const k = (t - a) / (b - a); return k <= 0 ? 0 : k >= 1 ? 1 : E.outBack(k); };

  /* ------------------------------------------------------------------ geometry / camera */
  const SW = 592, SH = 333;            // half size of the monitor glass (terminal units, origin = glass centre)
  const ZEND = 1.7;                    // final zoom: the glass fills the whole canvas
  function cam(t) {
    const push = ramp(t, 2.45, 6.4, E.inOut2);
    const z = lerp(1 + 0.03 * smooth(0, 2.4, t), ZEND, push);
    const cy = lerp(500, 540, push);
    const ox = Math.sin(t * 0.55) * 6 * (1 - push);
    return { z, cy, ox, push, X: (x) => 960 + ox + z * x, Y: (y) => cy + z * y };
  }

  /* ------------------------------------------------------------------ timeline constants */
  const T_COL = 1.2;                   // CRT power-off starts on beat 3 (the audio has a "tssk" there)
  const T_ON = 2.4;                    // terminal switches on at the bar-2 downbeat
  const FS = 108, CW = FS * 0.6;       // title font size / cell width (terminal units)
  const BASE = 52;                     // title baseline (terminal units)
  const TITLE = "sonnet-5.5";
  const TT = [5.12, 5.21, 5.30, 6.08, 6.16, 6.24, 6.37, 6.47, 6.63, 6.79]; // keystrokes follow the spoken syllables
  const T_ABS = 7.3;                   // letters fly into the cursor
  const T_MORPH = 7.55, T_FORM = 7.93; // cursor travels to the centre, then dissolves into the presence
  const PCX = 960, PCY = 500, PR = 270;// presence centre / radius (block extents: 0.34 R x 0.8 R)

  /* boot log: [text, tag] */
  const LOG = [
    ["sonnet-5.5 boot sequence v5.5", null],
    ["loading weights", "ok"],
    ["warming up tensors", "ok"],
    ["allocating tokens", "ok"],
    ["mounting /empty-folder", "ok"],
    ["looking for crew", "none"],
    ["looking for render farm", "none"],
    ["reading the prompt", "ok"],
    ["tuning to 100 bpm", "ok"],
    ["counting pixels", "ok"],
    ["listening", "ok"],
    ["no hands detected", "ok"],
    ["checking vibes", "ok"],
    ["almost awake", "..."],
  ];
  const LOG_T0 = 2.72, LOG_DT = 0.3;

  /* ------------------------------------------------------------------ small helpers */
  function glowE(ctx, x, y, rx, ry, color, a) {
    ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); V.glow(ctx, 0, 0, rx, color, a); ctx.restore();
  }
  /** Full-canvas radial glow pre-rendered once (1:1 blits are far cheaper than a scaled glow sprite). */
  function bigGlow(ctx, key, cx, cy, r, color, alpha) {
    if (alpha <= 0.003) return;
    const spr = V.cache("bkI2_" + key, W, H, (g) => {
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, V.rgba(color, 1)); gr.addColorStop(0.25, V.rgba(color, 0.55)); gr.addColorStop(0.6, V.rgba(color, 0.14)); gr.addColorStop(1, V.rgba(color, 0));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    });
    ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(spr, 0, 0, W, H); ctx.restore();
  }
  function scanFull(ctx, a) {
    const spr = V.cache("bkI2_scanfull", W, H, (g) => { g.fillStyle = "rgba(0,0,0,0.55)"; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.4); });
    ctx.save(); ctx.globalAlpha = a; ctx.drawImage(spr, 0, 0, W, H); ctx.restore();
  }
  function scanPattern(ctx) {
    const c = V.cache("bkI2_scan", 4, 4, (g) => { g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, 0, 4, 1.4); });
    return ctx.createPattern(c, "repeat");
  }
  const label = (ctx, str, x, y, size, col, o) => V.text(ctx, str, x, y, Object.assign({ size, font: MONO, weight: 600, color: col, spacing: 2 }, o || {}));

  /* ------------------------------------------------------------------ the monitor */
  function litAmount(t) {
    if (t < T_COL) return 0.9;
    if (t < 1.8) return lerp(0.9, 0.12, E.out2((t - T_COL) / 0.6));
    if (t < T_ON) return lerp(0.12, 0.02, (t - 1.8) / 0.6);
    return lerp(0.02, 0.42, out3(t, T_ON, T_ON + 0.4));
  }

  function drawMonitor(ctx, f, lit) {
    const t = f.t;
    // body: flat graphite slab, hairline edge
    const g = ctx.createLinearGradient(0, -430, 0, 400);
    g.addColorStop(0, V.mix(GRAPH, STEEL, lit)); g.addColorStop(1, V.mix(INK, GRAPH, lit));
    V.rr(ctx, -700, -430, 1400, 830, 8); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = V.rgba(LINE, 0.9); ctx.stroke();
    V.rr(ctx, -690, -420, 1380, 810, 6); ctx.strokeStyle = V.rgba(PAPER, 0.05 + 0.12 * lit); ctx.lineWidth = 1; ctx.stroke();
    // corner screws as hairline circles
    ctx.strokeStyle = V.rgba(DIM, 0.5); ctx.lineWidth = 1.2;
    for (const [sx, sy] of [[-662, -392], [662, -392], [-662, 362], [662, 362]]) { ctx.beginPath(); ctx.arc(sx, sy, 6, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(sx - 3, sy); ctx.lineTo(sx + 3, sy); ctx.stroke(); }
    // recess around the glass
    V.rr(ctx, -632, -372, 1264, 738, 6); ctx.fillStyle = INK; ctx.fill();
    ctx.strokeStyle = V.rgba(LINE, 0.9); ctx.lineWidth = 1.5; ctx.stroke();
    // chin: label, buttons, vents, LED
    label(ctx, "VID-1 / 1080", -596, 372, 12, V.rgba(DIM, 0.55 + 0.4 * lit), { weight: 500, spacing: 3 });
    for (let i = 0; i < 3; i++) { V.rr(ctx, 330 + i * 52, 356, 38, 18, 3); ctx.strokeStyle = V.rgba(DIM, 0.4 + 0.3 * lit); ctx.lineWidth = 1.2; ctx.stroke(); }
    for (let i = 0; i < 6; i++) { ctx.fillStyle = V.rgba(INK, 0.9); ctx.fillRect(-250 + i * 18, 352, 6, 26); }
    // LED: accent while powered, breathing accentDim in standby
    let ledA = 0, ledC = ACC;
    if (t < T_COL) ledA = 1;
    else if (t < T_ON) { ledC = ACCD; ledA = 0.15 + 0.6 * (0.5 + 0.5 * Math.sin(t * TAU / 1.2 - 1.2)) * smooth(1.55, 1.9, t); }
    else ledA = 1;
    ctx.fillStyle = V.mix(INK, ledC, 0.2 + 0.8 * ledA); ctx.beginPath(); ctx.arc(590, 365, 6, 0, TAU); ctx.fill();
    if (ledA > 0.3) V.glow(ctx, 590, 365, 34, ledC, 0.55 * ledA);
  }

  /* ------------------------------------------------------------------ picture on the glass (greyscale test card) + CRT collapse */
  const GREY = []; for (let i = 0; i < 8; i++) GREY.push(V.mix(PAPER, INK, i / 8 * 0.97));
  function drawBars(ctx, f) {
    const t = f.t;
    const jit = 1.2 + 16 * ramp(t, 0.75, T_COL, E.in2);
    const n = 18, sh = (SH * 2) / n, bw = (SW * 2) / 8;
    for (let j = 0; j < n; j++) {
      const off = V.noise(j * 0.6 + t * 11, 3) * jit * (0.4 + 0.6 * V.rand(j, 9));
      const y = -SH + j * sh, yy = j * sh;
      const topH = SH * 2 * 0.70, midH = SH * 2 * 0.08;
      ctx.save(); ctx.beginPath(); ctx.rect(-SW - 40, y - 0.5, SW * 2 + 80, sh + 1); ctx.clip(); ctx.translate(off, 0);
      for (let i = 0; i < 8; i++) {
        let c;
        if (yy < topH) c = GREY[i];
        else if (yy < topH + midH) c = GREY[7 - i];
        else c = i % 2 ? PAPER : INK;
        ctx.fillStyle = c; ctx.fillRect(-SW + i * bw - 1 - 40 * (i === 0), y - 0.5, bw + 2 + 40 * (i === 0 || i === 7), sh + 1);
      }
      if (yy >= topH + midH) { // continuous ramp in the lower strip
        const rg = ctx.createLinearGradient(-SW, 0, SW, 0); rg.addColorStop(0, PAPER); rg.addColorStop(1, INK);
        ctx.fillStyle = rg; ctx.fillRect(-SW - 40, y - 0.5, SW * 2 + 80, sh + 1);
      }
      ctx.restore();
    }
    // hairline grid + centre circle (geometry check)
    ctx.strokeStyle = "rgba(8,9,11,0.45)"; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let x = -SW; x <= SW; x += SW / 4) { ctx.moveTo(x, -SH); ctx.lineTo(x, SH * 0.42); }
    for (let y = -SH; y <= SH * 0.42; y += SH / 3) { ctx.moveTo(-SW, y); ctx.lineTo(SW, y); }
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -SH * 0.3, 190, 0, TAU); ctx.strokeStyle = "rgba(8,9,11,0.6)"; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -SH * 0.3, 190, 0, TAU); ctx.strokeStyle = "rgba(236,235,230,0.5)"; ctx.lineWidth = 1.2; ctx.stroke();
    // hum bar and OSD
    const hy = ((t * 0.32) % 1.4 - 0.2) * SH * 2 - SH;
    ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.fillRect(-SW, hy, SW * 2, 90);
    V.text(ctx, "VIDEO 1", -SW + 46, -SH + 72, { size: 34, font: MONO, weight: 800, color: PAPER, stroke: INK, strokeW: 8, spacing: 3 });
    ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-SW + 266, -SH + 44); ctx.lineTo(-SW + 266, -SH + 76); ctx.lineTo(-SW + 292, -SH + 60); ctx.closePath(); ctx.stroke(); ctx.fill();
    V.text(ctx, "TEST CARD 01", SW - 46, SH * 0.42 + 40, { size: 20, font: MONO, weight: 700, color: INK, align: "right", spacing: 4 });
    // flicker static
    for (let k = 0; k < 6; k++) {
      const r = V.rand(Math.floor(t * 30), 40 + k);
      if (r > 0.45) { ctx.fillStyle = `rgba(255,255,255,${0.12 + 0.25 * V.rand(Math.floor(t * 30), 60 + k)})`; ctx.fillRect(-SW, -SH + V.rand(Math.floor(t * 30), 80 + k) * SH * 2, SW * 2, 3); }
    }
  }

  /** The picture layer: test card until the power-off, then line / dot. Origin = glass centre. */
  function drawPicture(ctx, f) {
    const t = f.t;
    if (t > 2.45) return;
    const kv = ramp(t, T_COL, T_COL + 0.3, E.in2);
    const kh = ramp(t, T_COL + 0.3, T_COL + 0.58, E.in2);
    const sy = Math.max(0.004, 1 - kv), sx = Math.max(0.004, 1 - kh);
    const flare = 1 - ramp(t, T_COL + 0.55, 2.3, E.out3);
    if (kv < 1) {
      ctx.save(); ctx.scale(sx, sy);
      V.rr(ctx, -SW, -SH, SW * 2, SH * 2, 6); ctx.clip();
      drawBars(ctx, f);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * kv})`; ctx.fillRect(-SW, -SH, SW * 2, SH * 2);
      ctx.fillStyle = scanPattern(ctx); ctx.globalAlpha = 0.16; ctx.fillRect(-SW, -SH, SW * 2, SH * 2); ctx.globalAlpha = 1;
      ctx.restore();
    }
    if (kv > 0.35 && t < 2.35) {
      const lw = SW * 2 * sx, lh = lerp(14, 5, kv);
      if (kh < 1) {
        ctx.fillStyle = "#fff"; ctx.fillRect(-lw / 2, -lh / 2, lw, lh);
        glowE(ctx, 0, 0, lw / 2 + 40, 46, PAPER, 0.9);
        glowE(ctx, 0, 0, lw / 2 + 120, 130, PAPER, 0.3);
      }
      const dotK = ramp(t, T_COL + 0.58, 2.25, E.out3);
      const dr = lerp(11, 2.5, dotK);
      const dotA = (1 - dotK) * (0.75 + 0.25 * Math.sin(t * 70));
      if (kh >= 0.6) {
        ctx.fillStyle = `rgba(255,255,255,${clamp(dotA)})`; ctx.beginPath(); ctx.arc(0, 0, dr, 0, TAU); ctx.fill();
        V.glow(ctx, 0, 0, 90 * (1 - dotK * 0.7), PAPER, 0.95 * (1 - dotK));
        V.glow(ctx, 0, 0, 260 * (1 - dotK * 0.6), PAPER, 0.25 * flare);
      }
    }
  }

  /* ------------------------------------------------------------------ terminal on the glass (camera space) */
  function logLines(ctx, f) {
    const t = f.t;
    const dim = 1 - 0.55 * ramp(t, 4.7, 5.6, E.inOut2);
    const gone = 1 - ramp(t, 7.2, 7.7, E.in2);
    if (gone <= 0) return;
    const size = 21, cw = size * 0.6, pitch = 27, rows = 8;
    const xL = -330, yB = -128;
    ctx.save();
    ctx.font = `600 ${size}px ${MONO}`; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    let nEff = 0;
    for (let k = 0; k < LOG.length; k++) nEff += out3(t, LOG_T0 + k * LOG_DT, LOG_T0 + k * LOG_DT + 0.12);
    for (let k = 0; k < LOG.length; k++) {
      const tk = LOG_T0 + k * LOG_DT; if (t < tk) continue;
      const rowFromBottom = nEff - 1 - k;
      if (rowFromBottom > rows + 0.5) continue;
      const y = yB - rowFromBottom * pitch;
      const age = clamp(rowFromBottom / rows);
      const a = (0.95 - 0.8 * age) * dim * gone;
      if (a <= 0.01) continue;
      const ts = "[" + (tk - T_ON).toFixed(3).padStart(7, " ") + "]";
      const lab = LOG[k][0];
      const dots = k === 0 ? "" : " " + ".".repeat(Math.max(2, 27 - lab.length)) + " ";
      const body = lab + dots;
      const cps = 120;
      const typed = V.typed(ts + " " + body, tk, cps, t);
      const full = (ts + " " + body).length;
      const tsT = typed.slice(0, ts.length), bodyT = typed.slice(ts.length + 1);
      ctx.fillStyle = V.rgba(DIM, a); ctx.fillText(tsT, xL, y);
      const bx = xL + (ts.length + 1) * cw;
      ctx.fillStyle = V.rgba(k === 0 ? PAPER : MUTE, a); ctx.fillText(bodyT.slice(0, lab.length), bx, y);
      if (bodyT.length > lab.length) { ctx.fillStyle = V.rgba(LINE, a * 1.4); ctx.fillText(bodyT.slice(lab.length), bx + lab.length * cw, y); }
      const tag = LOG[k][1];
      const tOk = tk + full / cps + 0.04;
      if (tag && t >= tOk) {
        const tx = bx + (lab.length + dots.length) * cw;
        const col = tag === "none" ? ACC : tag === "ok" ? PAPER : DIM;
        const txt = tag === "ok" ? "[ ok ]" : tag === "none" ? "[none]" : "[ .. ]";
        ctx.fillStyle = V.rgba(col, a * (tag === "ok" ? 0.7 : 1)); ctx.textAlign = "center"; ctx.fillText(txt, tx + cw * 3, y);
        if (t - tOk < 0.2 && tag === "none") V.glow(ctx, tx + cw * 3, y - size * 0.3, 40, col, 0.5 * (1 - (t - tOk) / 0.2) * a);
        ctx.textAlign = "left";
      }
      if (t - tk < full / cps + 0.05 && t >= tk) {
        const nChar = Math.min(full, Math.floor((t - tk) * cps));
        ctx.fillStyle = V.rgba(PAPER, 0.9 * a); ctx.fillRect(xL + nChar * cw, y - size * 0.8, cw * 0.9, size * 0.95);
      }
    }
    ctx.restore();
  }

  function terminalBack(ctx, f) {
    const t = f.t;
    ctx.fillStyle = INK; ctx.fillRect(-SW, -SH, SW * 2, SH * 2);
    // hairline grid
    ctx.strokeStyle = "rgba(236,235,230,0.035)"; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -SW + ((t * 6) % 48); x < SW; x += 48) { ctx.moveTo(x, -SH); ctx.lineTo(x, SH); }
    for (let y = -SH; y < SH; y += 48) { ctx.moveTo(-SW, y); ctx.lineTo(SW, y); }
    ctx.stroke();
    // sweeping scan bar once per bar
    const sp = ((t - T_ON) / 2.4) % 1;
    const sy = -SH + sp * SH * 2;
    const sg = ctx.createLinearGradient(0, sy - 90, 0, sy + 30); sg.addColorStop(0, "rgba(236,235,230,0)"); sg.addColorStop(0.75, "rgba(236,235,230,0.05)"); sg.addColorStop(1, "rgba(236,235,230,0)");
    ctx.fillStyle = sg; ctx.fillRect(-SW, sy - 90, SW * 2, 120);
  }

  /* centre row: prompt, typed title, cursor (canvas space through the camera mapping) */
  function rowLayout(t) {
    let nEff = 0;
    for (let i = 0; i < TITLE.length; i++) nEff += out3(t, TT[i], TT[i] + 0.07);
    const cells = 3 + nEff;
    const x0 = -cells * CW / 2;
    return { nEff, x0, curX: x0 + (2 + nEff) * CW + CW / 2 };
  }

  function cursorState(f, c) {
    const t = f.t;
    const rl = rowLayout(t);
    const base = { cx: c.X(rl.curX), cy: c.Y(BASE - 0.30 * FS), w: CW * 0.9 * c.z, h: 1.12 * FS * c.z, r: 3 };
    let lastKey = -9; for (let i = 0; i < TT.length; i++) if (t >= TT[i]) lastKey = TT[i];
    const solid = t - lastKey < 0.28 ? 1 : (f.beatP < 0.52 ? 1 : 0);
    const mk = ramp(t, T_MORPH, T_FORM, E.inOut3);
    const tgt = { cx: PCX, cy: PCY, w: 0.34 * PR, h: 0.8 * PR, r: 2 };
    return {
      cx: lerp(base.cx, tgt.cx, mk), cy: lerp(base.cy, tgt.cy, mk),
      w: lerp(base.w, tgt.w, mk), h: lerp(base.h, tgt.h, mk), r: lerp(base.r, tgt.r, mk), solid, base,
    };
  }

  function drawRow(ctx, f, c) {
    const t = f.t;
    if (t < T_ON + 0.1) return;
    const z = c.z, rl = rowLayout(t);
    const fadeAll = 1 - ramp(t, T_ABS + 0.5, T_ABS + 0.7, E.lin);
    // ---- prompt ">"
    const pA = out3(t, T_ON + 0.1, T_ON + 0.2);
    if (pA > 0 && fadeAll > 0) {
      const px = c.X(rl.x0 + CW * 0.5), py = c.Y(BASE);
      const pop = 1 + 0.3 * (1 - out3(t, T_ON + 0.1, T_ON + 0.34));
      const abs = ramp(t, T_ABS, T_ABS + 0.3, E.in2);
      ctx.save(); ctx.translate(px, py); ctx.scale(pop * (1 - abs * 0.4), pop * (1 - abs * 0.4));
      V.text(ctx, ">", 0, 0, { size: FS * z, font: MONO, weight: 800, color: V.rgba(DIM, 1 - abs), align: "center" });
      ctx.restore();
    }
    // ---- title letters
    const cur = cursorState(f, c);
    for (let i = 0; i < TITLE.length; i++) {
      const age = t - TT[i];
      if (age < 0) continue;
      const lx = c.X(rl.x0 + (2 + i) * CW + CW / 2), ly = c.Y(BASE);
      let k = 0;
      if (t > T_ABS) k = clamp((t - (T_ABS + (TITLE.length - 1 - i) * 0.028)) / 0.27);
      if (k >= 1) continue;
      const pop = 1 + 0.35 * (1 - E.out3(clamp(age / 0.17)));
      const flash = 1 - clamp(age / 0.14);
      const ek = E.in2(k);
      const X = lerp(lx, cur.cx, ek), Y = lerp(ly - 0.2 * FS * z, cur.cy, ek) + 0.2 * FS * z * (1 - ek);
      const sc = pop * (1 - 0.65 * ek);
      const ch = TITLE[i];
      const col = i >= 7 ? ACC : i === 6 ? DIM : PAPER;
      ctx.save(); ctx.translate(X, Y); ctx.scale(sc, sc);
      V.text(ctx, ch, 0, 0, { size: FS * z, font: MONO, weight: 800, color: flash > 0.2 ? "#ffffff" : col, align: "center", alpha: 1 - E.in2(k) });
      ctx.restore();
    }
    // thin rule under the title (grows as it is typed)
    if (t > TT[0] && t < T_ABS + 0.5) {
      const wTot = (2 + rl.nEff) * CW * z;
      const a = smooth(TT[0], TT[0] + 0.3, t) * (1 - ramp(t, T_ABS, T_ABS + 0.4, E.lin));
      ctx.fillStyle = V.rgba(PAPER, 0.35 * a); ctx.fillRect(c.X(rl.x0), c.Y(BASE + 30), wTot + CW * z, 1.5);
    }
    // ---- effort tag
    const tagIn = back(t, 6.62, 7.0);
    if (tagIn > 0.001 && t < T_ABS + 0.7) {
      const out = ramp(t, T_ABS + 0.05, T_ABS + 0.5, E.in3);
      const ew = 520, eh = 70;
      const x = c.X(0) + (1 - tagIn) * 1100, y = c.Y(BASE + 100);
      ctx.save(); ctx.translate(x, y); ctx.scale(z * (1 - 0.4 * out), z * (1 - 0.4 * out)); ctx.globalAlpha *= 1 - out;
      V.rr(ctx, -ew / 2, -eh / 2, ew, eh, 4); ctx.fillStyle = V.rgba(GRAPH, 0.95); ctx.fill();
      ctx.strokeStyle = V.rgba(PAPER, 0.7); ctx.lineWidth = 1.5; ctx.stroke();
      V.text(ctx, "effort:", -ew / 2 + 22, 11, { size: 30, font: MONO, weight: 500, color: DIM });
      V.text(ctx, "extra high", -ew / 2 + 160, 11, { size: 30, font: MONO, weight: 800, color: PAPER });
      for (let s = 0; s < 5; s++) {
        const on = t >= 6.8 + s * 0.07;
        const hx = ew / 2 - 124 + s * 22;
        ctx.fillStyle = on ? (s === 4 && t >= 7.2 ? ACC : PAPER) : V.rgba(DIM, 0.3);
        ctx.fillRect(hx, 16 - (12 + s * 6), 12, 12 + s * 6);
      }
      ctx.restore();
      if (t > 7.17 && t < 7.5) { ctx.save(); ctx.strokeStyle = V.rgba(ACC, 0.8 * (1 - (t - 7.17) / 0.33)); ctx.lineWidth = 2; const k = (t - 7.17) / 0.33; ctx.strokeRect(x - ew / 2 * z - 10 * k * z, y - eh / 2 * z - 10 * k * z, ew * z + 20 * k * z, eh * z + 20 * k * z); ctx.restore(); }
    }
  }

  /** The block cursor (it dissolves into the presence at the end). */
  function drawCursor(ctx, f, c) {
    const t = f.t;
    if (t < T_ON + 0.1) return;
    const vox = f.a.vox;
    const cur = cursorState(f, c);
    const inPop = back(t, T_ON + 0.1, T_ON + 0.36);
    const talk = t < T_ABS ? 1 + 0.1 * vox : 1;
    let { cx, cy, w, h, r } = cur;
    h *= talk;
    const absorb = t > T_ABS ? ramp(t, T_ABS, T_MORPH + 0.4, E.out2) : 0;
    const solidA = 1 - ramp(t, T_FORM - 0.1, T_FORM + 0.12, E.lin);   // hands over to the point cloud
    if (solidA <= 0.001) return;
    const sc = inPop * (1 + 0.06 * absorb);
    const glowK = 0.5 + 0.4 * f.pulse + 0.6 * absorb + 0.3 * vox;
    // beat ring (hairline)
    if (t < T_MORPH) {
      const ring = 1 - Math.exp(-f.beatP * 2);
      ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = V.rgba(PAPER, 0.4 * (1 - f.beatP) * (1 - f.beatP) * inPop); ctx.lineWidth = 1.5;
      const s2 = 1 + 1.1 * ring; V.rr(ctx, -w / 2 * s2, -h / 2 * s2, w * s2, h * s2, 3); ctx.stroke(); ctx.restore();
    }
    V.glow(ctx, cx, cy, Math.max(w, h) * 1.6, PAPER, 0.22 * glowK * inPop * solidA);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.globalAlpha *= solidA;
    const solid = cur.solid;
    V.rr(ctx, -w / 2, -h / 2, w, h, r);
    ctx.fillStyle = V.rgba(PAPER, lerp(0.06, 1, solid)); ctx.fill();
    if (solid < 1) { ctx.strokeStyle = V.rgba(PAPER, 0.85); ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ the presence (dawn) */
  function point(i, k) { return V.rand(i, k); }
  function drawPresence(ctx, f) {
    const t = f.t;
    if (t < T_FORM - 0.12) return;
    const a = ramp(t, T_FORM - 0.1, T_FORM + 0.12, E.lin);
    const k = ramp(t, T_FORM, T_FORM + 0.95, E.inOut2);
    const halo = ramp(t, 8.4, 9.1, E.out2);
    const late = ramp(t, 9.05, 9.55, E.inOut2);
    // tick ring (measurement scale), slowly turning
    const tr = ramp(t, 8.3, 8.9, E.out3);
    if (tr > 0.01) {
      ctx.save(); ctx.translate(PCX, PCY); ctx.rotate(t * 0.12);
      const R0 = 330 + 20 * (1 - tr);
      ctx.strokeStyle = V.rgba(PAPER, 0.5 * tr); ctx.lineWidth = 1;
      for (let i = 0; i < 90; i++) {
        const an = (i / 90) * TAU, long = i % 5 === 0;
        ctx.beginPath(); ctx.moveTo(Math.cos(an) * R0, Math.sin(an) * R0); ctx.lineTo(Math.cos(an) * (R0 + (long ? 16 : 7)), Math.sin(an) * (R0 + (long ? 16 : 7))); ctx.stroke();
      }
      ctx.restore();
      // accent marker on the ring
      const ma = -Math.PI / 2 + t * 0.12 + 0.0;
      ctx.fillStyle = ACC; ctx.fillRect(PCX + Math.cos(ma) * (R0 + 24) - 3, PCY + Math.sin(ma) * (R0 + 24) - 3, 6, 6);
    }
    V.Presence.draw(ctx, {
      x: PCX, y: PCY, r: PR * (1 + 0.04 * late), t, shape: "block", to: "sphere", k, stagger: 0.7,
      energy: 0.25 + 0.4 * f.a.rms + 0.5 * late, speak: Math.min(1, f.a.vox * 1.3), kick: f.pulse * 0.25 + f.kick, spec: f.spec,
      spin: 1 + 0.8 * late, halo: halo, glow: ramp(t, 8.2, 9.0, E.out2), accentFrac: 0.04 + 0.2 * late, alpha: a, dot: 1.15,
    });
    // formation: hairline shock ring and a burst of square points
    if (t > T_FORM && t < T_FORM + 0.9) {
      const kk = (t - T_FORM) / 0.9;
      ctx.save(); ctx.strokeStyle = V.rgba(PAPER, 0.6 * (1 - kk)); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(PCX, PCY, 50 + 620 * E.out3(kk), 0, TAU); ctx.stroke(); ctx.restore();
      for (let i = 0; i < 44; i++) {
        const an = point(i, 1) * TAU, sp = 260 + point(i, 2) * 520, d = sp * E.out3(kk) * 0.9;
        const s = 2 + point(i, 3) * 4, al = (1 - kk) * 0.9;
        ctx.fillStyle = V.rgba(i % 9 === 0 ? ACC : PAPER, al);
        ctx.fillRect(PCX + Math.cos(an) * (40 + d) - s / 2, PCY + Math.sin(an) * (40 + d) - s / 2, s, s);
      }
    }
  }

  /** Technical labels around the presence: model name left, state right, with leader lines. */
  function drawLabels(ctx, f) {
    const t = f.t;
    const a = ramp(t, 8.55, 8.95, E.out3);
    if (a <= 0.01) return;
    ctx.save(); ctx.globalAlpha *= a;
    ctx.strokeStyle = V.rgba(PAPER, 0.45); ctx.lineWidth = 1;
    // left
    ctx.beginPath(); ctx.moveTo(PCX - 380, PCY - 30); ctx.lineTo(PCX - 470, PCY - 30); ctx.lineTo(PCX - 500, PCY - 60); ctx.lineTo(PCX - 660, PCY - 60); ctx.stroke();
    label(ctx, "MODEL", PCX - 660, PCY - 76, 13, DIM, { spacing: 4 });
    label(ctx, "sonnet-5.5", PCX - 660, PCY - 36, 24, PAPER, { weight: 700, spacing: 0 });
    // right
    ctx.beginPath(); ctx.moveTo(PCX + 380, PCY + 30); ctx.lineTo(PCX + 470, PCY + 30); ctx.lineTo(PCX + 500, PCY + 60); ctx.lineTo(PCX + 660, PCY + 60); ctx.stroke();
    label(ctx, "STATE", PCX + 500, PCY + 84, 13, DIM, { spacing: 4 });
    const dots = ".".repeat(1 + (Math.floor(t * 2.5) % 3));
    label(ctx, "thinking" + dots, PCX + 500, PCY + 124, 24, PAPER, { weight: 700, spacing: 0 });
    label(ctx, "effort xhigh   tokens 0", PCX + 500, PCY + 156, 14, DIM, { weight: 500, spacing: 1 });
    ctx.restore();
  }

  /* ------------------------------------------------------------------ backdrop pieces */
  function drawBackdrop(ctx, f) {
    const t = f.t;
    const bgc = V.cache("bkI2_bg", W, H, (g) => { g.fillStyle = V.vgrad(g, 0, H, f.pal.bg0, f.pal.bg1); g.fillRect(0, 0, W, H); });
    ctx.drawImage(bgc, 0, 0, W, H);
    const lift = ramp(t, 8.0, 9.3, E.inOut2);
    if (lift > 0) bigGlow(ctx, "lift", 960, 560, 1000, PAPER, 0.07 * lift);
  }

  function drawDust(ctx, f) {
    const t = f.t;
    for (let i = 0; i < 34; i++) {
      const sp = 6 + V.rand(i, 2) * 14;
      const x = ((V.rand(i, 1) * W + Math.sin(t * 0.35 + V.rand(i, 3) * 20) * 30) % W + W) % W;
      const y = H + 30 - ((t * sp + V.rand(i, 4) * (H + 60)) % (H + 60));
      const tw = 0.5 + 0.5 * Math.sin(t * 1.6 + V.rand(i, 5) * 30);
      const a = (0.05 + 0.18 * V.rand(i, 6)) * (0.35 + 0.65 * tw);
      const s = 2 + Math.floor(V.rand(i, 7) * 2);
      ctx.fillStyle = V.rgba(PAPER, a);
      ctx.fillRect(Math.round(x), Math.round(y), s, s);
    }
  }

  /* ------------------------------------------------------------------ main */
  V.register("intro", {
    transition: "iris",
    hud: false,
    draw(ctx, f) {
      const t = f.t;
      drawBackdrop(ctx, f);
      drawDust(ctx, f);
      const c = cam(t);
      const lit = litAmount(t);

      // ---------------- monitor + glass (camera space)
      if (t < 7.4) {
        bigGlow(ctx, "wall", 960, 500, 1000, PAPER, 0.10 * lit);
        if (t >= T_ON) bigGlow(ctx, "term", 960, 540, 900, MUTE, 0.18 * out3(t, T_ON + 0.1, T_ON + 0.5) * (1 - ramp(t, 7.6, 8.5, E.inOut2)));
        const th = Math.exp(-Math.max(0, t - (T_COL + 0.58)) / 0.08) * (t > T_COL + 0.58 && t < 2 ? 1 : 0);
        const shx = Math.sin(t * 90) * 5 * th, shy = Math.cos(t * 77) * 4 * th;
        ctx.save();
        ctx.translate(960 + c.ox + shx, c.cy + shy); ctx.scale(c.z, c.z);
        if (c.z < 1.66) drawMonitor(ctx, f, lit);
        ctx.save();
        V.rr(ctx, -SW, -SH, SW * 2, SH * 2, 6); ctx.clip();
        ctx.fillStyle = "#000"; ctx.fillRect(-SW, -SH, SW * 2, SH * 2);
        if (t < 2.45) drawPicture(ctx, f);
        if (t >= T_ON) {
          const on = t - T_ON;
          const kh = V.ramp(on, 0.02, 0.14, E.out3), kv = back(on, 0.1, 0.34);
          const fadeOut = 1 - ramp(t, 7.6, 8.5, E.inOut2);
          if (fadeOut > 0) {
            ctx.save();
            ctx.globalAlpha *= fadeOut;
            ctx.scale(Math.max(0.004, kh), Math.max(0.004, kv));
            terminalBack(ctx, f);
            logLines(ctx, f);
            if (on < 0.22) { ctx.fillStyle = `rgba(236,235,230,${0.2 * (1 - on / 0.22)})`; ctx.fillRect(-SW, -SH, SW * 2, SH * 2); }
            ctx.restore();
            if (on < 0.2) { glowE(ctx, 0, 0, 200 + 400 * kh, 40, PAPER, 0.8 * (1 - on / 0.2)); }
          }
        }
        // glass reflection: a thin diagonal highlight
        ctx.fillStyle = "rgba(236,235,230,0.045)"; ctx.beginPath(); ctx.moveTo(-SW + 70, -SH + 10); ctx.lineTo(-SW + 150, -SH + 10); ctx.lineTo(-SW + 10, -SH + 190); ctx.lineTo(-SW + 10, -SH + 130); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.restore();
        if (t >= T_ON + 0.2 && t < 8.2) scanFull(ctx, 0.11 * (1 - ramp(t, 7.6, 8.4, E.lin)));
      }

      // ---------------- centre row (prompt / title / effort tag), cursor, presence
      if (t >= T_ON + 0.1 && t < 8.6) drawRow(ctx, f, c);
      if (t >= T_ON + 0.1 && t < 8.6) drawCursor(ctx, f, c);
      drawPresence(ctx, f);
      drawLabels(ctx, f);

      // final riser: pale light from the centre and contracting hairline rings
      const rz = ramp(t, 9.0, 9.6, E.in3);
      if (rz > 0) {
        bigGlow(ctx, "riser", 960, 540, 1100, PAPER, 0.16 * rz);
        ctx.save(); ctx.strokeStyle = V.rgba(PAPER, 0.35 * rz); ctx.lineWidth = 1.5;
        for (let j = 0; j < 3; j++) { const rr = 900 * (1 - rz * 0.8) * (1 - j * 0.18); ctx.beginPath(); ctx.arc(PCX, PCY, rr, 0, TAU); ctx.stroke(); }
        ctx.restore();
      }
    },
  });
})();
