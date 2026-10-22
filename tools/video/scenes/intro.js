/* intro (0 - 9.6 s): boot sequence. A CRT monitor shows colour bars, collapses to a dot ("Screen goes dark"),
 * switches on as a terminal with a blinking block cursor ("Cursor blinks"), types "sonnet-5.5" in time with the
 * spoken syllables ("Sonnet 5.5") and finally the cursor swallows the letters and splits into Pix's two block eyes,
 * the screen face lights up and Pix assembles ("Wakes up and thinks").
 * Everything is a closed-form function of time. All helpers live in this IIFE.
 */
(function () {
  const V = window.V;
  const E = V.ease, clamp = V.clamp, lerp = V.lerp, smooth = V.smooth;
  const W = 1920, H = 1080, TAU = Math.PI * 2;
  const MONO = V.MONO;
  const INK = "#12163a", CYAN = "#27e1ff";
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
  const T_MORPH = 7.55, T_SPLIT = 7.93, T_REVEAL = 8.0;
  const PX = 960, PY = 600, PS = 1.4; // Pix: neck position and scale
  const EYE_DX = 46 * PS, EYE_Y = PY - 144 * PS; // eye centres relative to the neck (hover added separately)
  const EYE_W = 34 * PS, EYE_H = 58 * PS;

  /* boot log: [text, tag, tagColour] */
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
    const spr = V.cache("bkI_" + key, W, H, (g) => {
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, V.rgba(color, 1)); gr.addColorStop(0.25, V.rgba(color, 0.55)); gr.addColorStop(0.6, V.rgba(color, 0.14)); gr.addColorStop(1, V.rgba(color, 0));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    });
    ctx.save(); ctx.globalAlpha *= alpha; ctx.globalCompositeOperation = "lighter"; ctx.drawImage(spr, 0, 0, W, H); ctx.restore();
  }
  function scanFull(ctx, a) {
    const spr = V.cache("bkI_scanfull", W, H, (g) => { g.fillStyle = "rgba(0,0,0,0.55)"; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.4); });
    ctx.save(); ctx.globalAlpha = a; ctx.drawImage(spr, 0, 0, W, H); ctx.restore();
  }
  function scanPattern(ctx) {
    const c = V.cache("bkI_scan", 4, 4, (g) => { g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, 0, 4, 1.4); });
    return ctx.createPattern(c, "repeat");
  }

  /* ------------------------------------------------------------------ the monitor */
  function litAmount(t) {
    if (t < T_COL) return 0.9;
    if (t < 1.8) return lerp(0.9, 0.12, E.out2((t - T_COL) / 0.6));
    if (t < T_ON) return lerp(0.12, 0.02, (t - 1.8) / 0.6);
    return lerp(0.02, 0.42, out3(t, T_ON, T_ON + 0.4));
  }

  function drawMonitor(ctx, f, lit) {
    const t = f.t;
    // body
    const g = ctx.createLinearGradient(0, -430, 0, 400);
    g.addColorStop(0, V.mix("#181e48", "#3b4690", lit)); g.addColorStop(1, V.mix("#0b0f26", "#1c2252", lit));
    V.rr(ctx, -700, -430, 1400, 830, 80); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.stroke();
    // rim light (top / left), always faintly visible so the dark frame reads
    const rg = ctx.createLinearGradient(-700, -430, 300, 100);
    rg.addColorStop(0, V.rgba("#9fb4ff", 0.16 + 0.34 * lit)); rg.addColorStop(1, V.rgba("#9fb4ff", 0));
    V.rr(ctx, -690, -420, 1380, 810, 72); ctx.strokeStyle = rg; ctx.lineWidth = 5; ctx.stroke();
    // lower plastic highlight
    ctx.fillStyle = V.rgba("#ffffff", 0.025 + 0.05 * lit); V.rr(ctx, -640, 345, 1280, 38, 18); ctx.fill();
    // recess around the glass
    V.rr(ctx, -632, -372, 1264, 738, 58); ctx.fillStyle = "#050716"; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
    // chin: pixel logo, buttons, vents, LED
    const px = [["#27e1ff", 0, 0], ["#ff3ea5", 1, 0], ["#ffd23f", 0, 1], ["#9dff3c", 1, 1]];
    for (const [c, ix, iy] of px) { ctx.fillStyle = V.mix("#2a2f5c", c, 0.25 + 0.55 * lit); ctx.fillRect(-596 + ix * 16, 352 + iy * 16, 14, 14); }
    for (let i = 0; i < 3; i++) { ctx.fillStyle = V.mix("#0b0f24", "#2a3170", 0.4 + 0.5 * lit); V.rr(ctx, 330 + i * 52, 354, 38, 22, 8); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke(); }
    for (let i = 0; i < 5; i++) { ctx.fillStyle = "rgba(5,7,22,0.8)"; ctx.fillRect(-440 + i * 22, 352, 10, 28); }
    // LED
    let ledA = 0, ledC = "#35f0a4";
    if (t < T_COL) ledA = 1;
    else if (t < T_ON) { ledC = "#ffb13b"; ledA = 0.15 + 0.5 * (0.5 + 0.5 * Math.sin(t * TAU / 1.2 - 1.2)) * smooth(1.55, 1.9, t); }
    else ledA = 1;
    ctx.fillStyle = V.mix("#0b0f24", ledC, 0.2 + 0.8 * ledA); ctx.beginPath(); ctx.arc(590, 365, 9, 0, TAU); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    if (ledA > 0.3) V.glow(ctx, 590, 365, 46, ledC, 0.7 * ledA);
    // post-it
    ctx.save(); ctx.translate(652, -230); ctx.rotate(0.09 + 0.012 * Math.sin(t * 1.3));
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(-44, -40, 100, 100);
    ctx.fillStyle = V.mix("#6b5a1e", "#ffd23f", 0.35 + 0.65 * Math.max(lit, 0.25)); ctx.fillRect(-48, -48, 96, 96);
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(-48, -48, 96, 96);
    const pc = V.mix("#0b0f24", "#12163a", 1);
    V.text(ctx, "TODO:", -36, -18, { size: 20, font: MONO, color: pc, weight: 800 });
    V.text(ctx, "make a", -36, 8, { size: 20, font: MONO, color: pc, weight: 700 });
    V.text(ctx, "video", -36, 34, { size: 20, font: MONO, color: pc, weight: 700 });
    ctx.restore();
  }

  /* ------------------------------------------------------------------ picture on the glass (colour bars) + CRT collapse */
  const BAR_COL = [V.C.cream, V.C.yellow, V.C.cyan, V.C.lime, V.C.magenta, V.C.red, V.C.blue];
  function drawBars(ctx, f) {
    const t = f.t;
    const jit = 1.2 + 16 * ramp(t, 0.75, T_COL, E.in2);
    const n = 18, sh = (SH * 2) / n;
    const bw = (SW * 2) / 7;
    for (let j = 0; j < n; j++) {
      const off = V.noise(j * 0.6 + t * 11, 3) * jit * (0.4 + 0.6 * V.rand(j, 9));
      const y = -SH + j * sh;
      ctx.save(); ctx.beginPath(); ctx.rect(-SW - 40, y - 0.5, SW * 2 + 80, sh + 1); ctx.clip(); ctx.translate(off, 0);
      const topH = SH * 2 * 0.70, midH = SH * 2 * 0.08, lowH = SH * 2 * 0.22;
      const yy = j * sh;
      for (let i = 0; i < 7; i++) {
        let c;
        if (yy < topH) c = BAR_COL[i];
        else if (yy < topH + midH) c = ["#3b82ff", "#0b0f24", "#ff3ea5", "#0b0f24", "#27e1ff", "#0b0f24", "#fff4e0"][i];
        else c = i < 2 ? "#101a4a" : i < 4 ? "#f4f4ff" : i < 5 ? "#2a1458" : "#0b0f24";
        ctx.fillStyle = c; ctx.fillRect(-SW + i * bw - 1 - 40 * (i === 0), y - 0.5, bw + 2 + 40 * (i === 0 || i === 6), sh + 1);
      }
      ctx.restore();
    }
    // darken a bit so the colours feel like phosphor, then hum bar + OSD
    ctx.fillStyle = "rgba(4,6,20,0.16)"; ctx.fillRect(-SW, -SH, SW * 2, SH * 2);
    const hy = ((t * 0.32) % 1.4 - 0.2) * SH * 2 - SH;
    ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.fillRect(-SW, hy, SW * 2, 90);
    V.text(ctx, "VIDEO 1", -SW + 46, -SH + 72, { size: 38, font: MONO, weight: 800, color: "#9dff3c", stroke: "#06101a", strokeW: 8 });
    // OSD triangle
    ctx.fillStyle = "#9dff3c"; ctx.strokeStyle = "#06101a"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-SW + 270, -SH + 44); ctx.lineTo(-SW + 270, -SH + 76); ctx.lineTo(-SW + 296, -SH + 60); ctx.closePath(); ctx.stroke(); ctx.fill();
    // flicker static speckles
    for (let k = 0; k < 6; k++) {
      const r = V.rand(Math.floor(t * 30), 40 + k);
      if (r > 0.45) { ctx.fillStyle = `rgba(255,255,255,${0.12 + 0.25 * V.rand(Math.floor(t * 30), 60 + k)})`; ctx.fillRect(-SW, -SH + V.rand(Math.floor(t * 30), 80 + k) * SH * 2, SW * 2, 3); }
    }
  }

  /** The picture layer: colour bars until the power-off, then line / dot. Origin = glass centre. */
  function drawPicture(ctx, f) {
    const t = f.t;
    if (t > 2.45) return;
    const kv = ramp(t, T_COL, T_COL + 0.3, E.in2);        // vertical collapse
    const kh = ramp(t, T_COL + 0.3, T_COL + 0.58, E.in2); // horizontal collapse
    const sy = Math.max(0.004, 1 - kv), sx = Math.max(0.004, 1 - kh);
    const flare = 1 - ramp(t, T_COL + 0.55, 2.3, E.out3);
    if (kv < 1) {
      ctx.save(); ctx.scale(sx, sy);
      V.rr(ctx, -SW, -SH, SW * 2, SH * 2, 40); ctx.clip();
      drawBars(ctx, f);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * kv})`; ctx.fillRect(-SW, -SH, SW * 2, SH * 2);
      // scanlines on the picture
      ctx.fillStyle = scanPattern(ctx); ctx.globalAlpha = 0.16; ctx.fillRect(-SW, -SH, SW * 2, SH * 2); ctx.globalAlpha = 1;
      ctx.restore();
    }
    if (kv > 0.35 && t < 2.35) {
      // the bright beam / dot
      const lw = SW * 2 * sx, lh = lerp(14, 5, kv);
      const a = kv < 1 ? 1 : 1;
      if (kh < 1) {
        ctx.fillStyle = "#fff"; ctx.fillRect(-lw / 2, -lh / 2 * (1 - 0.0), lw, lh);
        glowE(ctx, 0, 0, lw / 2 + 40, 46, "#9fe9ff", 0.9 * a);
        glowE(ctx, 0, 0, lw / 2 + 120, 130, "#27e1ff", 0.45 * a);
      }
      const dotK = ramp(t, T_COL + 0.58, 2.25, E.out3);
      const dr = lerp(11, 2.5, dotK);
      const dotA = (1 - dotK) * (0.75 + 0.25 * Math.sin(t * 70));
      if (kh >= 0.6) {
        ctx.fillStyle = `rgba(255,255,255,${clamp(dotA)})`; ctx.beginPath(); ctx.arc(0, 0, dr, 0, TAU); ctx.fill();
        V.glow(ctx, 0, 0, 90 * (1 - dotK * 0.7), "#bfeeff", 0.95 * (1 - dotK));
        V.glow(ctx, 0, 0, 260 * (1 - dotK * 0.6), "#27e1ff", 0.35 * flare);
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
    const xL = -330, yB = -128; // baseline of the newest row
    ctx.save();
    ctx.font = `600 ${size}px ${MONO}`; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    // smooth count of started lines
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
      const label = LOG[k][0];
      const dots = k === 0 ? "" : " " + ".".repeat(Math.max(2, 27 - label.length)) + " ";
      const body = label + dots;
      const cps = 120;
      const typed = V.typed(ts + " " + body, tk, cps, t);
      const full = (ts + " " + body).length;
      // timestamp
      const tsT = typed.slice(0, ts.length), bodyT = typed.slice(ts.length + 1);
      ctx.fillStyle = V.rgba("#6f7bb0", a); ctx.fillText(tsT, xL, y);
      const bx = xL + (ts.length + 1) * cw;
      ctx.fillStyle = V.rgba(k === 0 ? "#27e1ff" : "#b9c8ee", a); ctx.fillText(bodyT.slice(0, label.length), bx, y);
      if (bodyT.length > label.length) { ctx.fillStyle = V.rgba("#56608f", a); ctx.fillText(bodyT.slice(label.length), bx + label.length * cw, y); }
      // tag
      const tag = LOG[k][1];
      const tOk = tk + full / cps + 0.04;
      if (tag && t >= tOk) {
        const tx = bx + (label.length + dots.length) * cw;
        const pop = 1 + 0.35 * (1 - out3(t, tOk, tOk + 0.16));
        const col = tag === "ok" ? "#35f0a4" : tag === "none" ? "#ffb13b" : "#27e1ff";
        const txt = tag === "ok" ? "[ ok ]" : tag === "none" ? "[none]" : "[ .. ]";
        ctx.save(); ctx.translate(tx + cw * 3, y - size * 0.3); ctx.scale(pop, pop);
        ctx.fillStyle = V.rgba(col, a * (t - tOk < 0.1 ? 1 : 0.9)); ctx.textAlign = "center"; ctx.fillText(txt, 0, size * 0.3);
        if (t - tOk < 0.2) V.glow(ctx, 0, 0, 40, col, 0.6 * (1 - (t - tOk) / 0.2) * a);
        ctx.restore(); ctx.textAlign = "left";
      }
      // typing head spark on the newest row
      if (t - tk < full / cps + 0.05 && t >= tk) {
        const nChar = Math.min(full, Math.floor((t - tk) * cps));
        const sx = xL + nChar * cw;
        ctx.fillStyle = V.rgba("#ffffff", 0.9 * a); ctx.fillRect(sx, y - size * 0.8, cw * 0.9, size * 0.95);
      }
    }
    ctx.restore();
  }

  function terminalBack(ctx, f) {
    const t = f.t;
    // glass background of the terminal (the soft centre glow is a cached full-canvas sprite drawn by the caller)
    ctx.fillStyle = "#030811"; ctx.fillRect(-SW, -SH, SW * 2, SH * 2);
    // faint grid
    ctx.strokeStyle = "rgba(39,225,255,0.045)"; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -SW + ((t * 6) % 48); x < SW; x += 48) { ctx.moveTo(x, -SH); ctx.lineTo(x, SH); }
    for (let y = -SH; y < SH; y += 48) { ctx.moveTo(-SW, y); ctx.lineTo(SW, y); }
    ctx.stroke();
    // sweeping scan bar once per bar
    const sp = ((t - T_ON) / 2.4) % 1;
    const sy = -SH + sp * SH * 2;
    const sg = ctx.createLinearGradient(0, sy - 90, 0, sy + 30); sg.addColorStop(0, "rgba(39,225,255,0)"); sg.addColorStop(0.75, "rgba(39,225,255,0.06)"); sg.addColorStop(1, "rgba(39,225,255,0)");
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
    // base cursor in canvas coords
    const base = { cx: c.X(rl.curX), cy: c.Y(BASE - 0.30 * FS), w: CW * 0.9 * c.z, h: 1.12 * FS * c.z, r: 10 * c.z };
    let lastKey = -9; for (let i = 0; i < TT.length; i++) if (t >= TT[i]) lastKey = TT[i];
    const solid = t - lastKey < 0.28 ? 1 : (f.beatP < 0.52 ? 1 : 0);
    const mk = ramp(t, T_MORPH, T_SPLIT, E.inOut3);
    const eyeY = EYE_Y + Math.sin(t * 2.4) * 7 * PS;
    const pill = { cx: PX, cy: eyeY, w: 2 * EYE_DX + EYE_W, h: EYE_H, r: 22 };
    const cur = {
      cx: lerp(base.cx, pill.cx, mk), cy: lerp(base.cy, pill.cy, mk),
      w: lerp(base.w, pill.w, mk), h: lerp(base.h, pill.h, mk), r: lerp(base.r, pill.r, mk), solid, base,
    };
    return cur;
  }

  function drawRow(ctx, f, c) {
    const t = f.t;
    if (t < T_ON + 0.1) return;
    const z = c.z, rl = rowLayout(t);
    const vox = f.a.vox;
    const fadeAll = 1 - ramp(t, T_ABS + 0.5, T_ABS + 0.7, E.lin);
    // ---- prompt ">" (typed with the cursor on the bar-2 downbeat)
    const pA = out3(t, T_ON + 0.1, T_ON + 0.2);
    if (pA > 0 && fadeAll > 0) {
      const px = c.X(rl.x0 + CW * 0.5), py = c.Y(BASE);
      const pop = 1 + 0.4 * (1 - out3(t, T_ON + 0.1, T_ON + 0.34));
      const abs = ramp(t, T_ABS, T_ABS + 0.3, E.in2);
      ctx.save(); ctx.translate(px, py); ctx.scale(pop * (1 - abs * 0.4), pop * (1 - abs * 0.4));
      V.text(ctx, ">", 0, 0, { size: FS * z, font: MONO, weight: 800, color: V.rgba("#27e1ff", 0.85 * (1 - abs)), align: "center" });
      ctx.restore();
    }
    // ---- title letters
    const cur = cursorState(f, c);
    for (let i = 0; i < TITLE.length; i++) {
      const age = t - TT[i];
      if (age < 0) continue;
      const lx = c.X(rl.x0 + (2 + i) * CW + CW / 2), ly = c.Y(BASE);
      let k = 0; // absorb 0..1
      if (t > T_ABS) k = clamp((t - (T_ABS + (TITLE.length - 1 - i) * 0.028)) / 0.27);
      if (k >= 1) continue;
      const pop = 1 + 0.55 * (1 - E.out3(clamp(age / 0.17))) + (age < 0.17 ? 0 : 0);
      const flash = 1 - clamp(age / 0.14);
      const ek = E.in2(k);
      const X = lerp(lx, cur.cx, ek), Y = lerp(ly - 0.2 * FS * z, cur.cy, ek) + 0.2 * FS * z * (1 - ek);
      const sc = pop * (1 - 0.65 * ek);
      const ch = TITLE[i];
      const col = i >= 7 || i === 8 ? "#ffd23f" : i === 6 ? "#7e88b8" : "#ffffff";
      const bounce = Math.sin(t * 7 + i) * 0.0;
      ctx.save(); ctx.translate(X, Y + bounce); ctx.scale(sc, sc);
      if (age < 0.3) V.glow(ctx, 0, -FS * z * 0.28, FS * z * 0.9 * (1 - age / 0.3 * 0.5), col === "#ffffff" ? CYAN : col, 0.55 * (1 - age / 0.3));
      V.text(ctx, ch, 0, 0, { size: FS * z, font: MONO, weight: 800, color: flash > 0.2 ? "#ffffff" : col, align: "center", alpha: 1 - E.in2(k) });
      if (flash > 0) V.text(ctx, ch, 0, 0, { size: FS * z, font: MONO, weight: 800, color: "#ffffff", align: "center", alpha: flash * (1 - k) });
      ctx.restore();
    }
    // title underglow
    if (t > TT[2] && t < T_ABS + 0.6) {
      const a = smooth(TT[2], TT[2] + 0.4, t) * (1 - ramp(t, T_ABS, T_ABS + 0.5, E.lin));
      glowE(ctx, c.X(0), c.Y(BASE - 28), 430 * z, 120 * z, CYAN, 0.3 * a * (0.8 + 0.2 * f.pulse));
    }
    // ---- effort tag
    const tagIn = back(t, 6.62, 7.0);
    if (tagIn > 0.001 && t < T_ABS + 0.7) {
      const out = ramp(t, T_ABS + 0.05, T_ABS + 0.5, E.in3);
      const ew = 520, eh = 74;
      const x = c.X(0) + (1 - tagIn) * 1100 * 1, y = c.Y(BASE + 100);
      ctx.save(); ctx.translate(x, y); ctx.scale(z * (1 - 0.5 * out), z * (1 - 0.5 * out)); ctx.globalAlpha *= 1 - out;
      V.rr(ctx, -ew / 2, -eh / 2, ew, eh, 18); ctx.fillStyle = "rgba(7,12,34,0.92)"; ctx.fill();
      ctx.strokeStyle = V.rgba(CYAN, 0.8); ctx.lineWidth = 3; ctx.stroke();
      V.text(ctx, "effort:", -ew / 2 + 22, 11, { size: 31, font: MONO, weight: 600, color: "#7e88b8" });
      V.text(ctx, "extra high", -ew / 2 + 160, 11, { size: 31, font: MONO, weight: 800, color: "#ffd23f" });
      // meter segments light up 6.95 .. 7.2
      for (let s = 0; s < 5; s++) {
        const on = t >= 6.8 + s * 0.07;
        const hx = ew / 2 - 124 + s * 22;
        ctx.fillStyle = on ? (s === 4 && t >= 7.2 ? "#ff7ac8" : "#ffd23f") : "rgba(126,136,184,0.3)";
        V.rr(ctx, hx, -16 - s * 3.5, 14, 32 + s * 7 - 8, 4); ctx.fill();
      }
      ctx.restore();
      if (t > 7.17 && t < 7.5) { V.glow(ctx, x, y, 270 * z, "#ffd23f", 0.5 * (1 - (t - 7.17) / 0.33)); }
    }
  }

  /** The block cursor (also the "eyes" until the hand-over to Pix). */
  function drawCursor(ctx, f, c) {
    const t = f.t;
    if (t < T_ON + 0.1) return;
    const cur = cursorState(f, c);
    const vox = f.a.vox;
    const split = back(t, T_SPLIT, T_SPLIT + 0.28);
    const inPop = back(t, T_ON + 0.1, T_ON + 0.36);
    const talk = t < T_ABS ? 1 + 0.12 * vox : 1;
    let { cx, cy, w, h, r } = cur;
    h *= talk; w *= (1 - 0.02 * vox);
    const absorb = t > T_ABS ? ramp(t, T_ABS, T_MORPH + 0.4, E.out2) : 0;
    const sc = inPop * (1 + 0.08 * absorb);
    const hold = t > T_REVEAL + 0.3; // pix draws its own eyes after the hand-over
    if (hold) return;
    const glowK = 0.6 + 0.4 * f.pulse + 0.7 * absorb + 0.3 * vox;
    const col = CYAN;
    // beat rings
    if (t < T_MORPH) {
      const ring = 1 - Math.exp(-f.beatP * 2);
      ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = V.rgba(col, 0.38 * (1 - f.beatP) * (1 - f.beatP) * inPop); ctx.lineWidth = 4 * c.z;
      const s2 = 1 + 1.3 * ring; V.rr(ctx, -w / 2 * s2, -h / 2 * s2, w * s2, h * s2, r * s2); ctx.stroke(); ctx.restore();
    }
    V.glow(ctx, cx, cy, Math.max(w, h) * 1.7, col, 0.6 * glowK * inPop);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
    const solid = cur.solid;
    if (split <= 0.001) {
      V.rr(ctx, -w / 2, -h / 2, w, h, r);
      ctx.fillStyle = V.rgba(col, lerp(0.07, 1, solid)); ctx.fill();
      if (solid < 1) { ctx.strokeStyle = V.rgba(col, 0.9); ctx.lineWidth = 5 * c.z; ctx.stroke(); }
      if (solid > 0.5 && h > 30) { ctx.fillStyle = "rgba(255,255,255,0.35)"; V.rr(ctx, -w / 2 + w * 0.14, -h / 2 + h * 0.08, w * 0.22, h * 0.34, w * 0.1); ctx.fill(); }
    } else {
      // split into two eyes: inner edges move apart until each half is one eye
      const gap = split * EYE_DX * 2 - EYE_W * 0 - split * 0; // distance between the centres' inner edges grows
      const outer = EYE_DX * 2 + EYE_W; // total span
      const gW = Math.max(0, (split) * (2 * EYE_DX - EYE_W));
      const eh = EYE_H * (1 - 0.0);
      for (const sd of [-1, 1]) {
        const x0 = sd < 0 ? -outer / 2 : gW / 2, x1 = sd < 0 ? -gW / 2 : outer / 2;
        const ew = x1 - x0;
        V.rr(ctx, x0, -eh / 2, ew, eh, Math.min(22, ew / 2));
        ctx.fillStyle = col; ctx.fill();
        if (ew > 30) { ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.beginPath(); ctx.arc(x0 + ew / 2 - 6 * PS, -eh / 2 + 14 * PS, 6.5 * PS, 0, TAU); ctx.fill(); }
      }
      // bridge that pinches off
      if (split < 0.95) { ctx.fillStyle = col; ctx.fillRect(-gW / 2 - 6, -eh * 0.18 * (1 - split), gW + 12, eh * 0.36 * (1 - split)); }
    }
    ctx.restore();
    // split burst
    if (t > T_SPLIT && t < T_SPLIT + 0.5) {
      const k = (t - T_SPLIT) / 0.5;
      ctx.save(); ctx.strokeStyle = V.rgba("#9fe9ff", 0.75 * (1 - k)); ctx.lineWidth = 5 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(cx, cy, 60 + 460 * E.out3(k), 0, TAU); ctx.stroke();
      ctx.strokeStyle = V.rgba("#ffffff", 0.5 * (1 - k)); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 40 + 300 * E.out3(k), 0, TAU); ctx.stroke(); ctx.restore();
      V.glow(ctx, cx, cy, 260 * (1 - k * 0.5), "#bfeeff", 0.6 * (1 - k));
    }
  }

  /* ------------------------------------------------------------------ Pix */
  function pixEyeCentres(t, look) {
    const hover = Math.sin(t * 2.4) * 7 * PS;
    const a = Math.sin(t * 1.3) * 0.015;
    const ca = Math.cos(a), sa = Math.sin(a);
    const out = [];
    for (const sd of [-1, 1]) {
      const ex = sd * 46, ey = -16;
      const rx = ex * ca - ey * sa, ry = ex * sa + ey * ca;
      out.push({ x: PX + PS * (rx + look[0] * 9), y: PY + hover + PS * (-128 + ry + look[1] * 7) });
    }
    return out;
  }

  function thoughtBubble(ctx, f, a, t) {
    if (a <= 0) return;
    const bx = 1262, by = 292;
    ctx.save(); ctx.globalAlpha *= a;
    const pop = back(t, 8.78, 9.02);
    // trail
    const trail = [[1125, 440, 13], [1170, 385, 20]];
    trail.forEach(([x, y, r], i) => {
      const k = back(t, 8.74 + i * 0.07, 8.9 + i * 0.07);
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      ctx.fillStyle = "#fff4e0"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke(); ctx.restore();
    });
    ctx.save(); ctx.translate(bx, by); ctx.scale(pop, pop);
    // cloud
    ctx.fillStyle = "#fff4e0"; ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.ellipse(0, 0, 118, 66, 0, 0, TAU);
    ctx.fill(); ctx.stroke();
    for (const [x, y, r] of [[-82, -34, 40], [-30, -56, 46], [34, -54, 44], [86, -28, 38], [92, 26, 36], [34, 52, 40], [-40, 52, 38], [-90, 24, 36]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = "#fff4e0";
    ctx.beginPath(); ctx.ellipse(0, 0, 116, 64, 0, 0, TAU); ctx.fill();
    for (const [x, y, r] of [[-82, -34, 40], [-30, -56, 46], [34, -54, 44], [86, -28, 38], [92, 26, 36], [34, 52, 40], [-40, 52, 38], [-90, 24, 36]]) {
      ctx.beginPath(); ctx.arc(x, y, r - 3.5, 0, TAU); ctx.fill();
    }
    // three bobbing dots
    for (let i = 0; i < 3; i++) {
      const ph = t * TAU / 1.2 - i * 0.9;
      const bob = Math.max(0, Math.sin(ph)) * 15;
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-46 + i * 46, 6 - bob, 12 + bob * 0.12, 0, TAU); ctx.fill();
    }
    ctx.restore(); ctx.restore();
  }

  function drawPix(ctx, f) {
    const t = f.t;
    if (t < T_REVEAL - 0.05) return;
    const eyeY = PY + Math.sin(t * 2.4) * 7 * PS;
    const ex = PX, ey = eyeY - 144 * PS;
    // radial reveal from the eyes
    const rk = out3(t, T_REVEAL, T_REVEAL + 0.75);
    const R = 900 * rk;
    // look-around after waking
    let look = [0, 0];
    if (t > 8.12) {
      const u = t - 8.12;
      look = [clamp(Math.sin(u * 4.2) * 1.0 * (1 - ramp(t, 8.55, 8.8, E.lin)) + (t > 8.8 ? 0.55 : 0), -1, 1), t > 8.8 ? -0.5 : 0];
    }
    const bodyK = back(t, 8.3, 8.9);
    const thinking = t > 8.82;
    const wideK = ramp(t, 9.1, 9.28, E.out3);
    const o = {
      x: PX, y: PY, s: PS, t, look, mouth: Math.min(1, f.a.vox * 1.4), smile: 0.8,
      eyes: wideK > 0.5 ? "wide" : "cursor", open: 1, blink: t > 9.3,
      armL: thinking ? 14 : lerp(4, 18, bodyK), armR: thinking ? 118 : lerp(4, 18, bodyK),
      elbowR: thinking ? 120 : 14, bars: null, pulse: ramp(t, 9.0, 9.5, E.lin) * (0.6 + 0.4 * f.pulse),
      legs: "hang",
    };
    if (thinking) { const k = back(t, 8.82, 9.1); o.armR = lerp(18, 118, k); o.elbowR = lerp(14, 120, k); }
    o.bars = [0.3 + 0.5 * f.pulse, 0.5 + 0.4 * f.a.vox, 0.4 + 0.5 * f.spec[4], 0.5 + 0.4 * f.spec[8], 0.3 + 0.5 * f.pulse];

    // warm glow behind
    const warm = ramp(t, 8.1, 9.2, E.inOut2);
    V.glow(ctx, ex, ey, 340, CYAN, 0.34 * rk);
    // body pass (below the neck line, rises from beneath and docks)
    ctx.save();
    // clip circle reveal
    ctx.beginPath(); ctx.arc(ex, ey, Math.max(0.1, R), 0, TAU); ctx.clip();
    // pop scale about the neck
    const pop = lerp(0.88, 1, back(t, T_REVEAL, T_REVEAL + 0.6));
    // head pass
    ctx.save();
    ctx.translate(PX, PY); ctx.scale(pop, pop); ctx.translate(-PX, -PY);
    ctx.beginPath(); ctx.rect(0, 0, W, PY - 20 * PS + Math.sin(t * 2.4) * 7 * PS); ctx.clip();
    Pix_(ctx, o, f);
    ctx.restore();
    // body pass
    if (bodyK > 0.001) {
      ctx.save();
      const rise = (1 - bodyK) * 150 * PS;
      ctx.translate(PX, PY + rise); ctx.scale(1, 0.75 + 0.25 * bodyK); ctx.translate(-PX, -PY);
      ctx.globalAlpha *= clamp(bodyK * 1.6);
      ctx.beginPath(); ctx.rect(0, PY - 20 * PS - 4, W, H); ctx.clip();
      Pix_(ctx, o, f);
      ctx.restore();
    }
    ctx.restore();
    // reveal ring
    if (rk < 0.999) {
      ctx.save(); ctx.strokeStyle = V.rgba("#bfeeff", 0.6 * (1 - rk)); ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(ex, ey, R, 0, TAU); ctx.stroke(); ctx.restore();
    }
  }
  const Pix_ = (ctx, o, f) => V.Pix.draw(ctx, o);

  /* ------------------------------------------------------------------ backdrop pieces */
  function drawBackdrop(ctx, f) {
    const t = f.t;
    const bgc = V.cache("bkI_bg", W, H, (g) => { g.fillStyle = V.vgrad(g, 0, H, "#02030a", "#080d22"); g.fillRect(0, 0, W, H); });
    ctx.drawImage(bgc, 0, 0, W, H);
    // warm dawn in bar 4
    const warm = ramp(t, 8.0, 9.3, E.inOut2);
    if (warm > 0) {
      const dawn = V.cache("bkI_dawn", W, H, (g) => {
        const add = (x, y, r, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, V.rgba(col, a)); gr.addColorStop(0.25, V.rgba(col, a * 0.55)); gr.addColorStop(0.6, V.rgba(col, a * 0.14)); gr.addColorStop(1, V.rgba(col, 0)); g.fillStyle = gr; g.globalCompositeOperation = "lighter"; g.fillRect(0, 0, W, H); };
        add(960, 900, 1250, "#ff9f1c", 0.34); add(960, 620, 1000, "#ff3ea5", 0.17); add(480, 300, 700, "#8b5cf6", 0.14);
      });
      ctx.save(); ctx.globalAlpha *= warm; ctx.globalCompositeOperation = "lighter"; ctx.drawImage(dawn, 0, 0, W, H); ctx.restore();
    }
  }

  function drawDust(ctx, f) {
    const t = f.t;
    const n = 38;
    const warm = ramp(t, 8.0, 9.0, E.lin);
    for (let i = 0; i < n; i++) {
      const sp = 6 + V.rand(i, 2) * 16;
      const x = ((V.rand(i, 1) * W + Math.sin(t * 0.35 + V.rand(i, 3) * 20) * 34) % W + W) % W;
      const y = H + 30 - ((t * sp + V.rand(i, 4) * (H + 60)) % (H + 60));
      const tw = 0.5 + 0.5 * Math.sin(t * 1.6 + V.rand(i, 5) * 30);
      const a = (0.06 + 0.2 * V.rand(i, 6)) * (0.35 + 0.65 * tw);
      const s = 2 + Math.floor(V.rand(i, 7) * 3) * 1.5;
      ctx.fillStyle = V.rgba(warm > 0.2 && i % 3 === 0 ? "#ffd23f" : "#bfd4ff", a);
      ctx.fillRect(Math.round(x), Math.round(y), s, s);
    }
  }

  function drawPixelsUp(ctx, f) {
    const t = f.t;
    if (t < 8.0) return;
    const cols = [V.C.cyan, V.C.pink, V.C.yellow, V.C.lime, V.C.violet, V.C.orange];
    const k = ramp(t, 8.0, 8.6, E.out2);
    for (let i = 0; i < 46; i++) {
      const t0 = 8.0 + V.rand(i, 1) * 0.9;
      if (t < t0) continue;
      const age = t - t0;
      const sp = 70 + V.rand(i, 2) * 150;
      const x = 960 + (V.rand(i, 3) - 0.5) * 1500 + Math.sin(age * 2 + i) * 20;
      const y = 1130 - age * sp;
      if (y < -40) continue;
      const s = 6 + V.rand(i, 4) * 12;
      const a = clamp(age / 0.3) * (0.55 + 0.4 * Math.sin(age * 6 + i));
      ctx.fillStyle = V.rgba(cols[i % 6], a * 0.9);
      ctx.save(); ctx.translate(x, y); ctx.rotate(age * (V.rand(i, 5) - 0.5) * 3);
      ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
    }
  }

  /* ------------------------------------------------------------------ main */
  V.register("intro", {
    transition: "iris",
    draw(ctx, f) {
      const t = f.t;
      drawBackdrop(ctx, f);
      drawDust(ctx, f);
      const c = cam(t);
      const lit = litAmount(t);
      const oy = 0;

      // ---------------- monitor + glass (camera space)
      const showMonitor = t < 7.4;
      if (showMonitor) {
        bigGlow(ctx, "wall", 960, 500, 1000, CYAN, 0.2 * lit);
        if (t >= T_ON) bigGlow(ctx, "term", 960, 540, 900, "#1b6a9a", 0.5 * out3(t, T_ON + 0.1, T_ON + 0.5) * (1 - ramp(t, 7.6, 8.5, E.inOut2)));
        // camera shake on the CRT "thunk"
        const th = Math.exp(-Math.max(0, t - (T_COL + 0.58)) / 0.08) * (t > T_COL + 0.58 && t < 2 ? 1 : 0);
        const shx = Math.sin(t * 90) * 5 * th, shy = Math.cos(t * 77) * 4 * th;
        ctx.save();
        ctx.translate(960 + c.ox + shx, c.cy + shy); ctx.scale(c.z, c.z);
        if (c.z < 1.66) drawMonitor(ctx, f, lit);
        // glass
        ctx.save();
        V.rr(ctx, -SW, -SH, SW * 2, SH * 2, 40); ctx.clip();
        ctx.fillStyle = "#010208"; ctx.fillRect(-SW, -SH, SW * 2, SH * 2);
        // picture (bars + collapse)
        if (t < 2.45) drawPicture(ctx, f);
        // terminal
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
            // power-on flash
            if (on < 0.22) { ctx.fillStyle = `rgba(190,240,255,${0.22 * (1 - on / 0.22)})`; ctx.fillRect(-SW, -SH, SW * 2, SH * 2); }
            ctx.restore();
            if (on < 0.2) { glowE(ctx, 0, 0, 200 + 400 * kh, 40, "#bfeeff", 0.9 * (1 - on / 0.2)); }
          }
        }
        // glass reflection: a thin diagonal highlight
        ctx.fillStyle = "rgba(200,225,255,0.05)"; ctx.beginPath(); ctx.moveTo(-SW + 70, -SH + 10); ctx.lineTo(-SW + 150, -SH + 10); ctx.lineTo(-SW + 10, -SH + 190); ctx.lineTo(-SW + 10, -SH + 130); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.restore();
        // scanlines over the live part of the glass (canvas space)
        if (t >= T_ON + 0.2 && t < 8.2) {
          scanFull(ctx, 0.11 * (1 - ramp(t, 7.6, 8.4, E.lin)));
        }
      }

      // ---------------- centre row (prompt / title / effort tag) and the cursor
      if (t >= T_ON + 0.1 && t < 8.6) { drawRow(ctx, f, c); }
      if (t >= T_ON + 0.1 && t < 8.6) { drawCursor(ctx, f, c); }

      // ---------------- dawn: Pix
      drawPixelsUp(ctx, f);
      drawPix(ctx, f);
      if (t > 8.8) thoughtBubble(ctx, f, 1, t);

      // final riser: soft white edges + glow
      const rz = ramp(t, 9.0, 9.6, E.in3);
      if (rz > 0) bigGlow(ctx, "riser", 960, 540, 1100, "#ffffff", 0.24 * rz);
    },
  });
})();
