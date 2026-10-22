/* outro (172.8 - 186.4 s incl. the 4 s tail), design v2: back to the dark terminal of the intro, monochrome + one accent.
 * bar 1  the paper finale panel (a big presence) shrinks into a terminal window and drains to black, points settle, a cursor blinks
 * bar 2  `sleep 30` -> a countdown ring ticks down fast, the exit button is locked ("no going back")
 * bar 3  `cat credits.txt` prints the credits in plain monospace, a dim presence sits in the corner
 * bar 4  `clear`, "written by a model", `next project` loads, then CRT power-off
 * Everything is a closed-form function of time. All helpers live in this IIFE.
 */
(function () {
  const V = window.V;
  const E = V.ease, clamp = V.clamp, lerp = V.lerp, smooth = V.smooth;
  const W = 1920, H = 1080, TAU = Math.PI * 2;
  const MONO = V.MONO;
  const C = V.C, PAPER = C.paper, INK = C.ink, GRAPH = C.graphite, STEEL = C.steel, LINE = C.line, DIM = C.dim, MUTE = C.mute, ACC = C.accent;
  const T0 = 172.8;
  const ramp = (t, a, b, e) => V.ramp(t, a, b, e || E.inOut3);
  const out3 = (t, a, b) => V.ramp(t, a, b, E.out3);
  const back = (t, a, b) => { const k = (t - a) / (b - a); return k <= 0 ? 0 : k >= 1 ? 1 : E.outBack(k); };

  const WIN = { x: 160, y: 56, w: 1600, h: 844, r: 6 };
  const TB = 56;                       // title bar height
  const TXT_X = 250;                   // left margin of the terminal text
  const T_OFF = 10.1;                  // CRT power-off starts (182.9 s)
  const PRX = 1612, PRY = 600, PRR = 128; // the dim presence in the corner

  const CREDITS = [
    ["lyrics", "Sonnet 5.5", ACC],
    ["music", "numpy, scipy, pedalboard"],
    ["voice", "speech takes, retuned by code"],
    ["video", "HTML canvas, frame by frame"],
    ["hero", "1,500 points"],
    ["prompted by", "one human, once"],
  ];

  /* ------------------------------------------------------------------ helpers */
  function glowE(ctx, x, y, rx, ry, color, a) { ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); V.glow(ctx, 0, 0, rx, color, a); ctx.restore(); }
  function strokeX(ctx, cx, cy, r, w, col) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = "butt"; ctx.beginPath(); ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r); ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r); ctx.stroke(); ctx.restore(); }
  function strokeCheck(ctx, cx, cy, r, w, col) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = "miter"; ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx - r * 0.3, cy + r * 0.7); ctx.lineTo(cx + r, cy - r * 0.7); ctx.stroke(); ctx.restore(); }
  /** Hairline padlock. */
  function lock(ctx, cx, cy, s, col) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    ctx.strokeStyle = col; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, -8, 11, Math.PI, 0); ctx.lineTo(11, -8); ctx.moveTo(-11, -8); ctx.lineTo(-11, -8); ctx.stroke();
    V.rr(ctx, -17, -8, 34, 27, 3); ctx.fillStyle = V.rgba(col, 0.18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col; ctx.fillRect(-2, 2, 4, 9);
    ctx.restore();
  }
  function pointer(ctx, x, y, s, press) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * (1 - 0.06 * press), s * (1 - 0.06 * press));
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 46); ctx.lineTo(11, 36); ctx.lineTo(19, 54); ctx.lineTo(27, 50); ctx.lineTo(19, 33); ctx.lineTo(33, 33); ctx.closePath();
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = "miter"; ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  const mono = (ctx, str, x, y, size, col, o) => V.text(ctx, str, x, y, Object.assign({ size, font: MONO, weight: 600, color: col }, o || {}));

  /* ------------------------------------------------------------------ bar 1: paper finale panel -> window */
  function winRect(lt) {
    const k = ramp(lt, 0.28, 1.3, E.inOut3);
    const bump = 0.018 * Math.sin(Math.PI * clamp(lt / 0.34));
    const x = lerp(-10, WIN.x, k) - bump * 960, y = lerp(-10, WIN.y, k) - bump * 540;
    const w = lerp(W + 20, WIN.w, k) + bump * 1920, h = lerp(H + 20, WIN.h, k) + bump * 1080;
    return { x, y, w, h, r: lerp(0, WIN.r, k), k };
  }

  /** The last frame of the song: a paper panel with one large presence in ink, hairline rays and technical labels. */
  function panel(ctx, lt, f) {
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(960, 560); ctx.rotate(lt * 0.1);
    ctx.strokeStyle = V.rgba(INK, 0.14); ctx.lineWidth = 1.2;
    for (let i = 0; i < 72; i++) { const an = (i / 72) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(an) * 420, Math.sin(an) * 420); ctx.lineTo(Math.cos(an) * (i % 6 === 0 ? 1700 : 640), Math.sin(an) * (i % 6 === 0 ? 1700 : 640)); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = V.rgba(INK, 0.3); ctx.lineWidth = 1.5;
    for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.arc(960, 560, 380 + j * 90, 0, TAU); ctx.stroke(); }
    V.Presence.draw(ctx, { x: 960, y: 560, r: 300, t: f.t, shape: "sphere", energy: 0.5, speak: 0, kick: 0.25 * f.pulse, color: INK, accent: ACC, accentFrac: 0.06, spin: 1.3, dot: 1.4, halo: 0 });
    ctx.fillStyle = ACC; ctx.fillRect(110, 120, 120, 6);
    mono(ctx, "LET THE MODEL PLAY", 110, 170, 26, INK, { weight: 700, spacing: 6 });
    mono(ctx, "FINAL / 100 BPM", 110, 1000, 18, V.rgba(INK, 0.7), { weight: 500, spacing: 4 });
    mono(ctx, "T+172.8", W - 110, 1000, 18, V.rgba(INK, 0.7), { weight: 500, spacing: 4, align: "right" });
  }

  function drawWindow(ctx, lt, f) {
    const R = winRect(lt);
    const desk = V.cache("bkO2_desk", W, H, (g) => {
      g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
      const dg = g.createRadialGradient(960, 500, 100, 960, 500, 1150); dg.addColorStop(0, "rgba(236,235,230,0.05)"); dg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = dg; g.fillRect(0, 0, W, H);
    });
    ctx.drawImage(desk, 0, 0, W, H);
    // echo frames (frames shrinking into the terminal): hairlines, the first one in the accent
    for (let i = 3; i >= 1; i--) {
      const r2 = winRect(lt - i * 0.07);
      const a = 0.8 * (1 - ramp(lt, 0.9 + i * 0.1, 1.6 + i * 0.1, E.lin)) * (1 - r2.k * 0.4);
      if (a > 0.01 && r2.k < 0.999) { ctx.strokeStyle = V.rgba(i === 1 ? ACC : PAPER, a * (i === 1 ? 1 : 0.5)); ctx.lineWidth = 2; V.rr(ctx, r2.x, r2.y, r2.w, r2.h, r2.r); ctx.stroke(); }
    }
    ctx.save();
    V.rr(ctx, R.x, R.y, R.w, R.h, R.r); ctx.clip();
    ctx.fillStyle = "#000"; ctx.fillRect(R.x, R.y, R.w, R.h);
    // the paper panel, scaled with the window, drains to black
    const vf = 1 - ramp(lt, 0.8, 1.55, E.inOut2);
    if (vf > 0.001) {
      ctx.save(); ctx.translate(R.x, R.y); ctx.scale(R.w / W, R.h / H);
      ctx.globalAlpha = vf; panel(ctx, lt, f);
      ctx.restore();
    }
    ctx.restore();
    // window chrome
    ctx.save();
    const ca = ramp(lt, 0.75, 1.3, E.out2);
    V.rr(ctx, R.x, R.y, R.w, R.h, R.r); ctx.strokeStyle = V.rgba(PAPER, 0.16 + 0.24 * ca); ctx.lineWidth = 1.5; ctx.stroke();
    if (ca > 0.01) {
      ctx.globalAlpha = ca;
      ctx.save(); V.rr(ctx, WIN.x, WIN.y, WIN.w, WIN.h, WIN.r); ctx.clip();
      ctx.fillStyle = GRAPH; ctx.fillRect(WIN.x, WIN.y, WIN.w, TB);
      ctx.fillStyle = V.rgba(PAPER, 0.12); ctx.fillRect(WIN.x, WIN.y + TB - 1, WIN.w, 1);
      ctx.restore();
      const shake = lt > 3.6 && lt < 4.7 ? lockShake(lt) : 0;
      for (let i = 0; i < 3; i++) {
        const locked = i === 0 && lt > 3.6 && lt < 5.0;
        ctx.strokeStyle = locked ? ACC : V.rgba(DIM, 0.8); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(WIN.x + 40 + i * 30 + (i === 0 ? shake * 3 : 0), WIN.y + TB / 2, 7, 0, TAU); ctx.stroke();
        if (locked) { ctx.fillStyle = ACC; ctx.beginPath(); ctx.arc(WIN.x + 40 + shake * 3, WIN.y + TB / 2, 3, 0, TAU); ctx.fill(); }
      }
      mono(ctx, "model@sonnet-5.5: ~/music-video", 960, WIN.y + TB / 2 + 7, 18, DIM, { align: "center", weight: 500, spacing: 1 });
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ points that settle (replaces confetti) */
  function settle(ctx, lt) {
    if (lt > 3.1) return;
    const n = 70;
    const tone = ramp(lt, 0.45, 1.15, E.inOut2), fade = 1 - ramp(lt, 1.9, 3.0, E.inOut2);
    if (fade <= 0) return;
    for (let i = 0; i < n; i++) {
      const x0 = V.rand(i, 1) * W, vy = 340 + V.rand(i, 2) * 380;
      const ys = -800 + V.rand(i, 3) * 1700;
      const yl = 960 + V.rand(i, 4) * 105;
      const tl = (yl - ys) / vy;
      const sz = 4 + Math.floor(V.rand(i, 5) * 5);
      const ph = V.rand(i, 6) * TAU;
      let x = x0 + Math.sin(lt * 2.2 + ph) * 26, y = ys + vy * lt;
      if (lt >= tl) { y = yl; x = x0 + Math.sin(tl * 2.2 + ph) * 26; }
      if (y < -30 || y > H + 20) continue;
      const landed = lt >= tl ? clamp((lt - tl) / 0.2) : 0;
      const col = i % 9 === 0 ? ACC : V.mix(INK, PAPER, tone);
      ctx.fillStyle = col;
      ctx.globalAlpha = fade * (0.55 + 0.4 * V.rand(i, 7));
      const hh = lt >= tl ? sz * lerp(1, 0.35, landed) : sz;
      ctx.fillRect(x - sz / 2, y - hh / 2, sz, hh);
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ the terminal text */
  function promptLine(ctx, f, lt, text, t0, cps, x, y, size) {
    const cw = size * 0.6;
    const typed = V.typed(text, t0, cps, lt);
    mono(ctx, "$", x, y, size, DIM, { weight: 800 });
    mono(ctx, typed, x + cw * 2, y, size, PAPER);
    return { endX: x + cw * (2 + typed.length), cw, size, done: typed.length >= text.length };
  }
  function blockCursor(ctx, f, x, y, w, h, solid, col) {
    ctx.save();
    ctx.fillStyle = V.rgba(col || PAPER, solid ? 0.95 : 0); ctx.fillRect(x, y, w, h);
    if (!solid) { ctx.strokeStyle = V.rgba(col || PAPER, 0.7); ctx.lineWidth = 1.5; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
    ctx.restore();
  }

  /* bar 1 (1.4 - 2.4): a big block cursor blinks in the middle of the black window (echo of the intro) */
  function bigCursor(ctx, f, lt) {
    if (lt < 1.45 || lt > 2.9) return;
    const a = out3(lt, 1.45, 1.6);
    const mv = ramp(lt, 2.4, 2.72, E.inOut3);
    const cw = 22, ch = 40;
    const cx = lerp(960, TXT_X + cw * 2 + 8 * cw, mv), cy = lerp(500, 178, mv);
    const w = lerp(88, cw, mv), h = lerp(160, ch, mv);
    const on = f.beatP < 0.55;
    const pop = 1 + 0.16 * f.pulse * (1 - mv);
    ctx.save(); ctx.globalAlpha *= a;
    V.glow(ctx, cx, cy, 230 * (1 - mv * 0.8), PAPER, 0.14 * (on ? 1 : 0.35));
    ctx.translate(cx, cy); ctx.scale(pop, pop);
    V.rr(ctx, -w / 2, -h / 2, w, h, 3); ctx.fillStyle = on ? PAPER : "rgba(236,235,230,0.06)"; ctx.fill();
    if (!on) { ctx.strokeStyle = "rgba(236,235,230,0.75)"; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
  }

  /* bar 2: countdown ring + locked exit button */
  const RC = { x: 800, y: 468, r: 236 };
  function countN(lt) { const u = clamp((lt - 2.4) / 2.4); return Math.round(30 * (1 - Math.pow(u, 1.6))); }
  function lockShake(lt) {
    let s = 0;
    for (const tc of [3.6, 4.2]) { const a = lt - tc; if (a > 0 && a < 0.4) s += Math.sin(a * 70) * Math.exp(-a * 8); }
    return s;
  }
  function countdown(ctx, f, lt) {
    if (lt < 2.4 || lt > 5.1) return;
    const inK = back(lt, 2.4, 2.75), outK = ramp(lt, 4.82, 5.08, E.in2);
    const sc = inK * (1 - outK * 0.35);
    if (sc <= 0.01) return;
    const u = clamp((lt - 2.4) / 2.4), n = countN(lt);
    const rem = 1 - Math.pow(u, 1.6);
    const danger = n <= 8;
    const col = danger ? ACC : PAPER;
    ctx.save(); ctx.globalAlpha *= 1 - outK;
    ctx.translate(RC.x, RC.y); ctx.scale(sc, sc);
    for (let i = 0; i < 30; i++) {
      const a = -Math.PI / 2 + (i / 30) * TAU, lit = i < n;
      const r0 = RC.r + 30, r1 = RC.r + (i % 5 === 0 ? 64 : 50);
      ctx.strokeStyle = lit ? V.rgba(col, 0.85) : "rgba(236,235,230,0.14)"; ctx.lineWidth = i % 5 === 0 ? 3 : 2; ctx.lineCap = "butt";
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(236,235,230,0.14)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, RC.r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = "butt";
    ctx.beginPath(); ctx.arc(0, 0, RC.r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(rem * inK), false); ctx.stroke();
    V.glow(ctx, 0, 0, RC.r * 1.4, PAPER, 0.04 + 0.04 * f.pulse);
    const stepAge = (() => {
      const nNow = n; let tt = lt; for (let k = 0; k < 14; k++) { tt -= 0.02; if (countN(tt) !== nNow) return lt - tt; } return 0.3;
    })();
    const pop = 1 + 0.06 * Math.max(0, 1 - stepAge / 0.08);
    ctx.save(); ctx.scale(pop, pop);
    mono(ctx, String(n).padStart(2, "0"), 0, 108, 300, col, { align: "center", weight: 800 });
    ctx.restore();
    mono(ctx, "SECONDS LEFT", 0, 180, 20, DIM, { align: "center", weight: 500, spacing: 6 });
    ctx.restore();

    // exit button + pointer
    const bx = RC.x, by = 838;
    const bIn = back(lt, 2.7, 3.0), bOut = ramp(lt, 4.82, 5.05, E.in2);
    const sh = lockShake(lt) * 9;
    ctx.save(); ctx.globalAlpha *= (1 - bOut) * clamp(bIn);
    ctx.translate(bx + sh, by);
    const press1 = clamp(1 - Math.abs(lt - 3.62) / 0.1), press2 = clamp(1 - Math.abs(lt - 4.22) / 0.1);
    const locked1 = lt > 3.6, press = Math.max(press1, press2);
    ctx.scale(1 - 0.04 * press, 1 - 0.04 * press);
    V.rr(ctx, -150, -33, 300, 66, 4); ctx.fillStyle = locked1 ? V.rgba(ACC, 0.12) : "rgba(236,235,230,0.06)"; ctx.fill();
    ctx.strokeStyle = locked1 ? ACC : "rgba(236,235,230,0.6)"; ctx.lineWidth = 1.5; ctx.stroke();
    strokeX(ctx, -92, 0, 9, 2.5, locked1 ? ACC : PAPER);
    mono(ctx, "exit", -56, 11, 30, locked1 ? ACC : PAPER, { weight: 700 });
    if (locked1) { const lk = back(lt, 3.6, 3.85); lock(ctx, 98, 2, 1.0 * lk, ACC); }
    ctx.restore();
    if (lt > 3.62) { const mA = out3(lt, 3.62, 3.8) * (1 - bOut); mono(ctx, lt > 4.22 ? "exit: still locked" : "exit: permission denied", bx, by + 78, 22, V.rgba(ACC, mA), { align: "center", weight: 500 }); }
    const pk = ramp(lt, 2.85, 3.55, E.inOut3), pk2 = ramp(lt, 3.8, 4.1, E.inOut2), pk3 = ramp(lt, 4.3, 4.75, E.inOut3);
    let px = lerp(1260, bx + 70, pk), py = lerp(330, by + 10, pk);
    px += pk3 * 260; py -= pk3 * 220; px -= pk2 * 20; py -= pk2 * 14;
    const pA = clamp((lt - 2.85) / 0.12) * (1 - ramp(lt, 4.55, 4.78, E.lin));
    ctx.save(); ctx.globalAlpha *= pA; pointer(ctx, px, py, 1.1, Math.max(press1, press2)); ctx.restore();
    for (const tc of [3.6, 4.2]) { const a = (lt - tc) / 0.4; if (a > 0 && a < 1) { ctx.strokeStyle = V.rgba(ACC, 0.7 * (1 - a)); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx + 70, by + 10, 20 + 90 * E.out3(a), 0, TAU); ctx.stroke(); } }
  }

  /* bars 2-3: command lines and credits */
  const CLEAR_AT = 7.2;
  const CPS = 110;
  function terminalText(ctx, f, lt) {
    if (lt < 2.6) return;
    const cw34 = 34 * 0.6;
    if (lt < 4.8) {
      const L = promptLine(ctx, f, lt, "sleep 30", 2.5, 22, TXT_X, 205, 34);
      if (lt >= 2.72) blockCursor(ctx, f, L.endX + 4, 177, cw34, 40, f.beatP < 0.55 || !L.done);
      return;
    }
    const w = clamp((lt - CLEAR_AT) / 0.1);
    if (w >= 1) return;
    ctx.save();
    if (w > 0) { ctx.globalAlpha *= 1 - w; ctx.translate(0, -E.in2(w) * 900); }
    const L = promptLine(ctx, f, lt, "cat credits.txt", 4.85, 34, TXT_X, 205, 34);
    const pitch = 66, hdr = ["", "C R E D I T S"];
    const lines = [hdr].concat(CREDITS);
    const tStart = (k) => (k === 0 ? 5.0 : 5.2 + (k - 1) * 0.26);
    let cur = { x: L.endX + 4, y: 177, solid: !L.done };
    for (let k = 0; k < lines.length; k++) {
      const tk = tStart(k);
      if (lt < tk) continue;
      const y = 300 + k * pitch;
      const pop = 1 + 0.12 * (1 - out3(lt, tk, tk + 0.16));
      ctx.save(); ctx.translate(TXT_X, y); ctx.scale(1, pop);
      let nTyped;
      if (k === 0) {
        const tx = V.typed(hdr[1], tk, 40, lt); nTyped = tx.length;
        mono(ctx, tx, 0, 0, 30, DIM, { weight: 700 });
        cur = { x: TXT_X + nTyped * 18 + 4, y: y - 31, solid: true };
      } else {
        const [label, val, hi] = lines[k];
        const lw = 13, dots = ".".repeat(lw - label.length), pre = label + " " + dots + " ";
        const typedL = V.typed(pre, tk, CPS, lt);
        mono(ctx, typedL.slice(0, label.length), 0, 0, 34, MUTE);
        if (typedL.length > label.length) mono(ctx, typedL.slice(label.length), label.length * cw34, 0, 34, LINE);
        const vt = V.typed(val, tk + pre.length / CPS, CPS, lt);
        mono(ctx, vt, pre.length * cw34, 0, 34, hi || PAPER, { weight: 700 });
        nTyped = typedL.length + vt.length;
        cur = { x: TXT_X + nTyped * cw34 + 4, y: y - 31, solid: true };
      }
      ctx.restore();
    }
    const tc = 6.85;
    if (lt >= 6.8) {
      const y = 300 + lines.length * pitch;
      const Cc = promptLine(ctx, f, lt, "clear", tc, 26, TXT_X, y, 34);
      cur = { x: Cc.endX + 4, y: y - 31, solid: true };
    }
    if (lt < CLEAR_AT) blockCursor(ctx, f, cur.x, cur.y, 20, 40, cur.solid || f.beatP < 0.55);
    ctx.restore();
  }

  /* bar 4: big text, loading bar, last prompt */
  function finale(ctx, f, lt) {
    if (lt < 7.2) return;
    const A = "written by", B = "a model";
    const size = 140, cw = size * 0.6;
    const rows = [[A, 360, 7.24], [B, 520, 7.54]];
    for (const [str, y, t0] of rows) {
      for (let i = 0; i < str.length; i++) {
        const tk = t0 + i * 0.03, age = lt - tk;
        if (age < 0) continue;
        const k = clamp(age / 0.2);
        const sc = 1 + 0.4 * (1 - E.out3(k));
        const col = str === B && i >= 2 ? ACC : PAPER;
        ctx.save(); ctx.translate(TXT_X + 10 + i * cw + cw / 2, y); ctx.scale(sc, sc);
        if (age < 0.25) V.glow(ctx, 0, -size * 0.3, size * 0.8, PAPER, 0.3 * (1 - age / 0.25));
        mono(ctx, str[i], 0, 0, size, k < 0.3 ? "#ffffff" : col, { weight: 800, align: "center", alpha: clamp(age / 0.06) });
        ctx.restore();
      }
    }
    // thin rule under the big text
    const rk = out3(lt, 7.9, 8.4);
    ctx.fillStyle = V.rgba(PAPER, 0.35); ctx.fillRect(TXT_X + 10, 560, 1100 * rk, 1.5);
    if (lt > 8.55) {
      const raw = ramp(lt, 8.6, 9.75, E.inOut2) * 0.78 + 0.22 * E.in3(clamp((lt - 9.3) / 0.45));
      const p = lt >= 9.75 ? 1 : Math.floor(raw * 26) / 26 * 0.995;
      const a = out3(lt, 8.55, 8.8);
      const sz = 36, cwl = sz * 0.6;
      const y = 650;
      ctx.save(); ctx.globalAlpha *= a;
      mono(ctx, "next project", TXT_X, y, sz, PAPER);
      mono(ctx, " " + ".".repeat(8), TXT_X + 12 * cwl, y, sz, LINE);
      const bx = TXT_X + 22 * cwl, bw = 560, bh = 30;
      V.rr(ctx, bx, y - 27, bw, bh, 3); ctx.strokeStyle = "rgba(236,235,230,0.7)"; ctx.lineWidth = 1.5; ctx.stroke();
      if (p > 0) { ctx.fillStyle = ACC; ctx.fillRect(bx + 4, y - 23, Math.max(10, (bw - 8) * p), bh - 8); }
      const pct = Math.round(p * 100);
      mono(ctx, String(pct).padStart(3, " ") + "%", bx + bw + 24, y, sz, p >= 1 ? ACC : PAPER, { weight: 700 });
      if (p >= 1) {
        const k = back(lt, 9.75, 10.0); strokeCheck(ctx, bx + bw + 24 + 4.6 * cwl + 36, y - 10, 14 * k, 3, PAPER);
        const rr = ramp(lt, 9.75, 10.2, E.out3);
        ctx.strokeStyle = V.rgba(PAPER, 0.5 * (1 - rr)); ctx.lineWidth = 1.5; V.rr(ctx, bx - 6 - 30 * rr, y - 33 - 30 * rr, bw + 12 + 60 * rr, bh + 12 + 60 * rr, 3); ctx.stroke();
      }
      ctx.restore();
    }
    if (lt > 9.0) {
      const a = out3(lt, 9.0, 9.2);
      ctx.save(); ctx.globalAlpha *= a;
      mono(ctx, "$", TXT_X, 790, 36, DIM, { weight: 800 });
      blockCursor(ctx, f, TXT_X + 36 * 0.6 * 2 + 4, 761, 22, 40, f.beatP < 0.55);
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------ the presence, dim, in the corner */
  function presence(ctx, f, lt) {
    const t = f.t;
    const k = ramp(lt, 2.55, 3.5, E.inOut3);
    if (lt < 2.55) return;
    const fadeEnd = 1 - ramp(lt, 9.5, 10.05, E.in2);
    const k2 = ramp(lt, 4.8, 5.8, E.inOut2);       // scatter -> sphere settles while the credits start
    const alpha = 0.7 * fadeEnd;
    if (alpha <= 0.01) return;
    V.Presence.draw(ctx, {
      x: PRX, y: PRY, r: PRR, t, shape: "scatter", to: "sphere", k, stagger: 0.8, energy: 0.2 + 0.25 * f.a.rms, speak: Math.min(1, f.a.vox * 1.2), kick: 0.15 * f.pulse,
      spec: f.spec, halo: 0.5 * k, glow: 0.3, alpha, spin: 0.7, accentFrac: 0.03, count: lerp(1, 0.6, ramp(lt, 9.4, 10.05, E.lin)), dot: 0.95,
    });
    if (lt > 2.55 && lt < 3.1) { const a = (lt - 2.55) / 0.55; ctx.strokeStyle = V.rgba(PAPER, 0.4 * (1 - a)); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(PRX, PRY, 60 + 220 * E.out3(a), 0, TAU); ctx.stroke(); }
    // small mono label under it
    const la = ramp(lt, 3.2, 3.6, E.out3) * fadeEnd;
    ctx.fillStyle = V.rgba(DIM, la);
    mono(ctx, lt > 9.2 ? "STATE  idle" : "STATE  online", PRX, PRY + PRR + 70, 14, V.rgba(DIM, la), { align: "center", weight: 500, spacing: 3 });
  }

  /* ------------------------------------------------------------------ background dust */
  function dust(ctx, f) {
    const t = f.t;
    for (let i = 0; i < 30; i++) {
      const sp = 5 + V.rand(i, 2) * 12;
      const x = ((V.rand(i, 1) * W + Math.sin(t * 0.3 + V.rand(i, 3) * 20) * 30) % W + W) % W;
      const y = H + 20 - ((t * sp + V.rand(i, 4) * (H + 40)) % (H + 40));
      const a = (0.05 + 0.14 * V.rand(i, 6)) * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.4 + V.rand(i, 5) * 30)));
      ctx.fillStyle = V.rgba(PAPER, a); ctx.fillRect(Math.round(x), Math.round(y), 2.5, 2.5);
    }
  }
  function scan(ctx, lt) {
    if (lt < 1.3) return;
    const spr = V.cache("bkO2_scanfull", W, H, (g) => { g.fillStyle = "rgba(0,0,0,0.55)"; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.4); });
    ctx.save(); ctx.globalAlpha = 0.10 * ramp(lt, 1.3, 1.8, E.lin); ctx.drawImage(spr, WIN.x, WIN.y, WIN.w, WIN.h, WIN.x, WIN.y, WIN.w, WIN.h); ctx.restore();
  }

  /* ------------------------------------------------------------------ main */
  V.register("outro", {
    transition: "iris",
    hud: false,
    draw(ctx, f) {
      const lt = f.t - T0;
      const kv = ramp(lt, T_OFF, T_OFF + 0.3, E.in2), kh = ramp(lt, T_OFF + 0.3, T_OFF + 0.58, E.in2);
      const sy = Math.max(0.004, 1 - kv), sx = Math.max(0.004, 1 - kh);
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      if (kv < 1) {
        ctx.save();
        ctx.translate(960, 540); ctx.scale(sx, sy); ctx.translate(-960, -540);
        const shk = lt > 7.2 && lt < 7.6 ? Math.exp(-(lt - 7.2) / 0.09) : 0;
        if (shk > 0.01) ctx.translate(Math.sin(lt * 120) * 6 * shk, Math.cos(lt * 97) * 4 * shk);
        drawWindow(ctx, lt, f);
        dust(ctx, f);
        bigCursor(ctx, f, lt);
        terminalText(ctx, f, lt);
        countdown(ctx, f, lt);
        finale(ctx, f, lt);
        presence(ctx, f, lt);
        scan(ctx, lt);
        settle(ctx, lt);
        if (lt > 4.78 && lt < 5.25) {
          const a = (lt - 4.78) / 0.47;
          ctx.fillStyle = `rgba(236,235,230,${0.1 * (1 - a) * (1 - a)})`; ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = `rgba(236,235,230,${0.6 * (1 - a)})`; ctx.lineWidth = 3 * (1 - a) + 1; ctx.beginPath(); ctx.arc(RC.x, RC.y, RC.r * (0.9 + 2.4 * E.out3(a)), 0, TAU); ctx.stroke();
        }
        if (kv > 0) { ctx.fillStyle = `rgba(255,255,255,${0.85 * kv})`; ctx.fillRect(0, 0, W, H); }
        ctx.restore();
      }
      // the beam and the dot
      if (lt >= T_OFF + 0.12) {
        const lw = W * sx, lh = lerp(14, 5, kv);
        const dotK = ramp(lt, T_OFF + 0.58, T_OFF + 1.5, E.out3);
        if (kh < 1) {
          ctx.fillStyle = "#fff"; ctx.fillRect(960 - lw / 2, 540 - lh / 2, lw, lh);
          glowE(ctx, 960, 540, lw / 2 + 60, 60, PAPER, 0.9);
          glowE(ctx, 960, 540, lw / 2 + 200, 170, PAPER, 0.3);
        }
        if (kh >= 0.55) {
          const dr = lerp(12, 2.5, dotK);
          ctx.fillStyle = `rgba(255,255,255,${clamp((1 - dotK) * (0.75 + 0.25 * Math.sin(lt * 70)))})`; ctx.beginPath(); ctx.arc(960, 540, dr, 0, TAU); ctx.fill();
          V.glow(ctx, 960, 540, 120 * (1 - dotK * 0.7), PAPER, 0.95 * (1 - dotK));
          V.glow(ctx, 960, 540, 320 * (1 - dotK * 0.6), PAPER, 0.25 * (1 - dotK));
        }
      }
    },
  });
})();
