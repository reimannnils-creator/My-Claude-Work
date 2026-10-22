/* post1 (57.6 - 62.4 s) and post2 (110.4 - 115.2 s): the chopped-hook drops.
 * Two bars = 32 sixteenth-note steps (0.15 s). Every step is one "chop": a different word / face-grid card, a new
 * background layer, RGB-split kinetic type, glitch slices, pixel-sort bars, a kick-driven zoom. post2 is the harder
 * sibling (more steps with face grids, a kaleidoscope, more glitch, 4 ticker rows, bigger zoom).
 * Everything is a closed-form function of time. All helpers live in this IIFE.
 */
(function () {
  const V = window.V;
  const E = V.ease, clamp = V.clamp, lerp = V.lerp, smooth = V.smooth;
  const W = 1920, H = 1080, TAU = Math.PI * 2;
  const STEP = 0.15;
  const INK = "#12163a";
  const FONT = "Inter, 'Liberation Sans', sans-serif";

  /* what happens on every 16th step. text card | "#n" = n x n grid of Pix faces | "K" = kaleidoscope */
  const P1 = [
    "LET", "LET", "LET", "THE", "MODEL", "MODEL", "MODEL", "#3",
    "PLAY", "PLAY", "PLAY", "PL", "PLAY", "PL", "#2", "PLAY",
    "#1", "#1", "#2", "#2", "#3", "#3", "#4", "MODEL\nPLAY",
    "MODEL\nPLAY", "LET\nTHE", "PLAY", "PLAY", "PLAY", "PLAY", "LET THE\nMODEL PLAY", "LET THE\nMODEL PLAY",
  ];
  const P2 = [
    "LET", "LET", "THE", "MODEL", "MODEL", "#3", "PLAY", "K",
    "LET", "LET", "THE", "MODEL", "PLAY", "PLAY", "#4", "#2",
    "#1", "#1", "K", "K", "#3", "PLAY", "PLAY", "#4",
    "MODEL", "MODEL", "PLAY", "PLAY", "PLAY", "PLAY", "LET THE\nMODEL PLAY", "LET THE\nMODEL PLAY",
  ];
  const INVERT1 = new Set([7, 22]), INVERT2 = new Set([5, 14, 23, 26]);

  const BGS = [
    ["#12062e", "#2f0c66"], ["#2a0a4a", "#7a1fa2"], ["#07163f", "#1650b0"], ["#3a0a2a", "#b21f5e"], ["#0a1a3a", "#0e7a8a"], ["#1a0a40", "#5a1fd0"],
  ];
  const BGS2 = [
    ["#12062e", "#3a0a5e"], ["#2a0a40", "#d4561f"], ["#07163f", "#1650b0"], ["#3a0a2a", "#c42070"], ["#1a0a40", "#6a22d8"], ["#1a0a30", "#e08a1a"],
  ];
  const TILE_BG = ["#ff3ea5", "#27e1ff", "#9dff3c", "#ff9f1c", "#8b5cf6", "#ffd23f", "#3b82ff", "#ff7ac8", "#35f0a4"];
  const TILE_EYE = ["#27e1ff", "#ffd23f", "#ff3ea5", "#9dff3c", "#ffffff"];
  const EYES = ["cursor", "happy", "wide", "focus", "spark", "wink", "sleep", "cursor", "happy"];
  const ACCENT = ["#ff3ea5", "#27e1ff", "#ffd23f", "#9dff3c", "#ff9f1c"];

  const hash = (a, b) => V.rand(a * 31 + (b | 0), 7);
  const pick = (arr, a, b) => arr[Math.floor(hash(a, b) * arr.length) % arr.length];

  /* ------------------------------------------------------------------ backgrounds (one per step, three families) */
  function wedges(ctx, cx, cy, n, rot, col, a) {
    ctx.fillStyle = V.rgba(col, a);
    for (let i = 0; i < n; i++) {
      const a0 = rot + (i / n) * TAU, a1 = a0 + (TAU / n) * 0.5;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a0) * 1800, cy + Math.sin(a0) * 1800); ctx.lineTo(cx + Math.cos(a1) * 1800, cy + Math.sin(a1) * 1800); ctx.closePath(); ctx.fill();
    }
  }

  /** Full-canvas soft glow, pre-rendered once per colour (1:1 blits are ~8x cheaper than a scaled glow sprite). */
  function bigGlow(ctx, color, alpha) {
    const spr = V.cache("bkP_glow" + color, W, H, (g) => {
      const gr = g.createRadialGradient(960, 540, 0, 960, 540, 1000);
      gr.addColorStop(0, V.rgba(color, 1)); gr.addColorStop(0.25, V.rgba(color, 0.55)); gr.addColorStop(0.6, V.rgba(color, 0.14)); gr.addColorStop(1, V.rgba(color, 0));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    });
    ctx.save(); ctx.globalAlpha *= alpha; ctx.globalCompositeOperation = "lighter"; ctx.drawImage(spr, 0, 0, W, H); ctx.restore();
  }

  function background(ctx, f, step, S, lt) {
    const bgs = S ? BGS2 : BGS;
    const idx = Math.floor(hash(step, 3 + S) * bgs.length);
    const [c0, c1] = bgs[idx];
    V.background(ctx, c0, c1);
    const fam = (step + S + (step >> 3)) % 3;
    const t = f.t, dir = (step >> 4) ? -1 : 1;
    const acc = ACCENT[(step + S) % ACCENT.length];
    if (fam === 0) {                       // sunburst
      wedges(ctx, 960, 560, 20, t * 0.5 * dir, acc, 0.16 + 0.1 * f.kick);
      wedges(ctx, 960, 560, 20, -t * 0.3 * dir + 0.1, "#ffffff", 0.05);
    } else if (fam === 1) {                // pixel grid breathing with the spectrum
      const n = 32, cw = W / n, rows = 18;
      for (let y = 0; y < rows; y++) for (let x = 0; x < n; x++) {
        const sp = f.spec[Math.min(23, Math.floor(x * 24 / n))];
        const wob = 0.5 + 0.5 * Math.sin(x * 0.7 + y * 0.9 + t * 6 * dir);
        const s = cw * (0.12 + 0.55 * Math.max(0, wob * 0.6 + sp * 0.6 - 0.1) * (0.4 + f.kick * 0.6));
        if (s < 3) continue;
        ctx.fillStyle = V.rgba(acc, 0.3);
        ctx.fillRect(x * cw + (cw - s) / 2, y * cw + (cw - s) / 2 - 30, s, s);
      }
    } else {                               // diagonal stripes sliding + rings
      ctx.save(); ctx.translate(960, 540); ctx.rotate(-0.5);
      const off = ((t * 380 * dir) % 360 + 360) % 360;
      for (let i = -8; i < 9; i++) { ctx.fillStyle = V.rgba(acc, i % 2 ? 0.0 : 0.13); ctx.fillRect(-1500, i * 180 - 540 + off - 180, 3000, 90); }
      ctx.restore();
      for (let i = 0; i < 4; i++) { const r = ((t * 420 + i * 260) % 1100); ctx.strokeStyle = V.rgba(acc, 0.28 * (1 - r / 1100)); ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(960, 560, r, 0, TAU); ctx.stroke(); }
    }
    bigGlow(ctx, acc, 0.16 + 0.22 * f.kick);
    // equaliser bars along the bottom
    const nb = 24, bw = W / nb;
    for (let i = 0; i < nb; i++) {
      const v = f.spec[i] * (0.7 + 0.5 * f.kick), h = 30 + v * 280;
      ctx.fillStyle = V.rgba(ACCENT[i % ACCENT.length], 0.5);
      ctx.fillRect(i * bw + 6, H - h, bw - 12, h);
    }
  }

  /* ------------------------------------------------------------------ ticker rows (the title scrolling past) */
  function tickers(ctx, f, S) {
    const t = f.t, rows = S ? 5 : 3;
    const str = "LET THE MODEL PLAY   ✦   ";
    ctx.save();
    ctx.font = `900 120px ${FONT}`; ctx.textBaseline = "middle";
    const wTxt = ctx.measureText(str).width;
    for (let r = 0; r < rows; r++) {
      const y = S ? 90 + r * 225 : (r === 0 ? 100 : r === 1 ? 540 : 980);
      const dir = r % 2 ? 1 : -1, sp = 240 + 90 * r + 160 * S;
      const off = ((t * sp * dir) % wTxt + wTxt) % wTxt;
      ctx.globalAlpha = r === 1 && !S ? 0.0 : 0.13 + 0.05 * f.pulse;
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.lineJoin = "round";
      for (let x = -off - wTxt; x < W + 50; x += wTxt) ctx.strokeText(str, x, y);
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ kinetic type with RGB split */
  function fitSize(ctx, lines, boxW, boxH) {
    ctx.font = `900 100px ${FONT}`;
    let w = 1; for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
    return Math.min(boxH / lines.length / 1.0, 100 * boxW / w);
  }
  function chopText(ctx, f, str, cx, cy, boxW, boxH, o) {
    const lines = str.split("\n");
    const size = fitSize(ctx, lines, boxW, boxH) * (o.scale || 1);
    const lh = size * 0.98;
    const sp = o.split || 0;
    const y0 = cy - (lines.length - 1) * lh / 2;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(o.rot || 0); ctx.translate(-cx, -cy);
    ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    const draw = (dx, dy, mode, col) => {
      for (let i = 0; i < lines.length; i++) {
        if (mode === "stroke") ctx.strokeText(lines[i], cx + dx, y0 + i * lh + dy); else ctx.fillText(lines[i], cx + dx, y0 + i * lh + dy);
      }
    };
    // extrusion
    ctx.fillStyle = o.ext || "#12163a"; ctx.strokeStyle = o.ext || "#12163a"; ctx.lineWidth = size * 0.14;
    for (let d = 4; d >= 1; d -= 1.5) draw(d * size * 0.014, d * size * 0.024, "stroke");
    // rgb split
    ctx.fillStyle = "rgba(255,40,160,0.9)"; draw(-sp, 0, "fill");
    ctx.fillStyle = "rgba(30,220,255,0.9)"; draw(sp, sp * 0.15, "fill");
    // main
    ctx.strokeStyle = INK; ctx.lineWidth = size * 0.1; draw(0, 0, "stroke");
    ctx.fillStyle = o.fill || "#ffffff"; draw(0, 0, "fill");
    ctx.restore();
  }

  /* ------------------------------------------------------------------ Pix face tiles */
  function faceGrid(ctx, f, n, step, S) {
    const tw = W / n, th = H / n;
    const t = f.t;
    const cols = n, rows = n === 1 ? 1 : Math.ceil(H / th);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const x = c * tw, y = r * th;
      // tiles pop in with a diagonal ripple on the first steps of the card
      ctx.save(); ctx.beginPath(); ctx.rect(x + 3, y + 3, tw - 6, th - 6); ctx.clip();
      const bg = TILE_BG[(idx * 2 + step + S) % TILE_BG.length];
      ctx.fillStyle = bg; ctx.fillRect(x, y, tw, th);
      // sunburst in the tile
      ctx.save(); ctx.translate(x + tw / 2, y + th / 2); ctx.rotate(t * 0.8 * (idx % 2 ? 1 : -1));
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      for (let i = 0; i < 10; i++) { const a0 = (i / 10) * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, Math.hypot(tw, th), a0, a0 + TAU / 20); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      const s = 0.62 * th / 208;
      const kind = EYES[(idx + step * 2 + (n === 1 ? step : 0)) % EYES.length];
      const ec = TILE_EYE[(idx + step) % TILE_EYE.length];
      const bounce = 1 + 0.05 * Math.sin(t * 14 + idx);
      V.Pix.draw(ctx, {
        x: x + tw / 2, y: y + th / 2 + 0.1 * th + 128 * s, s: s * bounce, t: t + idx * 0.4, hover: false, jets: false, blink: false,
        eyes: kind, eye: kind === "cursor" ? "#27e1ff" : ec, mouth: Math.min(1, f.a.lead * 0.55 + f.kick * 0.5), smile: 0.9, tint: TILE_BG[(idx * 3 + 4) % TILE_BG.length] === bg ? "#12163a" : "#ff3ea5",
        armL: 60, armR: 60, look: [Math.sin(t * 6 + idx), Math.cos(t * 5 + idx) * 0.5],
      });
      ctx.restore();
    }
    // grid lines
    ctx.strokeStyle = INK; ctx.lineWidth = n === 1 ? 0 : 8;
    ctx.beginPath(); for (let i = 1; i < n; i++) { ctx.moveTo(i * tw, 0); ctx.lineTo(i * tw, H); ctx.moveTo(0, i * th); ctx.lineTo(W, i * th); } ctx.stroke();
  }

  /* ------------------------------------------------------------------ kaleidoscope (post2) */
  const KN = 10, KA = TAU / KN, KR = 1150;
  let KSRC = null;
  function kaleido(ctx, f, step) {
    const SW = KR, SH = Math.ceil(KR * Math.sin(KA)) + 6, t = f.t;
    if (!KSRC) { KSRC = document.createElement("canvas"); KSRC.width = SW; KSRC.height = SH; }
    const g = KSRC.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, SW, SH);
    // one wedge of art in local coordinates (apex = origin, sector between angle 0 and KA)
    const gr = g.createLinearGradient(0, 0, SW, SH * 0.6); gr.addColorStop(0, "#ff3ea5"); gr.addColorStop(0.35, "#8b5cf6"); gr.addColorStop(0.7, "#27e1ff"); gr.addColorStop(1, "#ff9f1c");
    g.fillStyle = gr; g.fillRect(0, 0, SW, SH);
    // rings flowing outwards
    for (let i = 0; i < 9; i++) {
      const r = ((i * 150 + t * 220) % 1350);
      g.strokeStyle = i % 2 ? "rgba(255,255,255,0.28)" : "rgba(18,22,58,0.45)"; g.lineWidth = 34; g.beginPath(); g.arc(0, 0, r, 0, KA); g.stroke();
    }
    // flying blobs
    for (let i = 0; i < 6; i++) {
      const r = 200 + ((i * 210 + t * 160) % 1000), th = KA * (0.2 + 0.6 * ((i * 0.37 + 0.1 * Math.sin(t * 2 + i)) % 1));
      g.fillStyle = ["#ffd23f", "#9dff3c", "#ffffff", "#12163a", "#35f0a4", "#ff7ac8"][i];
      g.beginPath(); g.arc(Math.cos(th) * r, Math.sin(th) * r, 22 + 16 * Math.sin(t * 4 + i), 0, TAU); g.fill();
    }
    // Pix faces along the bisector
    const faces = [[300, 0.46], [650, 0.8], [1010, 1.15]];
    faces.forEach(([r, s], i) => {
      const rr = r + 24 * Math.sin(t * 3 + i * 2), th = KA / 2;
      const px = Math.cos(th) * rr, py = Math.sin(th) * rr;
      V.Pix.draw(g, { x: px, y: py + 128 * s, s, t: t + i, hover: false, jets: false, blink: false, eyes: EYES[(step + i * 2) % EYES.length], eye: TILE_EYE[(step + i) % 4], mouth: Math.min(1, f.a.lead * 0.5 + f.kick * 0.5), tint: ["#ff3ea5", "#12163a", "#ffd23f"][i], armL: 70, armR: 70 });
    });
    // replicate in mirrored wedges
    ctx.save(); ctx.translate(960, 540); ctx.rotate(t * 0.18 * (step >= 16 ? -1 : 1));
    ctx.fillStyle = "#12063a"; ctx.fillRect(-1100, -1100, 2200, 2200);
    for (let i = 0; i < KN; i++) {
      ctx.save();
      ctx.rotate((i % 2 ? i + 1 : i) * KA);
      if (i % 2) ctx.scale(1, -1);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(KR * 1.3, 0); ctx.lineTo(KR * 1.3 * Math.cos(KA), KR * 1.3 * Math.sin(KA)); ctx.closePath(); ctx.clip();
      ctx.drawImage(KSRC, 0, 0);
      ctx.restore();
    }
    ctx.restore();
    V.glow(ctx, 960, 540, 300, "#ffffff", 0.45);
  }

  /* ------------------------------------------------------------------ glitch overlays */
  function sortBars(ctx, f, step, S, amt) {
    const n = Math.floor(6 + 10 * amt + 6 * S);
    for (let j = 0; j < n; j++) {
      const r1 = hash(step * 13 + j, 11), r2 = hash(step * 17 + j, 12), r3 = hash(step * 19 + j, 13);
      const y = r1 * H, h = 8 + r2 * 46 + 30 * S * r3;
      const x0 = r3 < 0.5 ? 0 : r2 * W * 0.7, x1 = Math.min(W, x0 + 380 + r1 * W * 0.8);
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      const c0 = pick(ACCENT, step, j), c1 = pick(ACCENT, step + 5, j + 3);
      g.addColorStop(0, V.rgba(c0, 0)); g.addColorStop(0.15, V.rgba(c0, 0.85)); g.addColorStop(0.6, V.rgba(c1, 0.55)); g.addColorStop(1, V.rgba(c1, 0));
      ctx.fillStyle = g; ctx.fillRect(x0, y, x1 - x0, h);
    }
  }
  let SNAP = null;
  function slices(ctx, f, step, S, amt, stepT) {
    const c = ctx.canvas, sc = c.width / W;
    const n = 1 + Math.floor(3 * amt + 2.5 * S);
    if (!SNAP || SNAP.width !== c.width || SNAP.height !== c.height) { SNAP = document.createElement("canvas"); SNAP.width = c.width; SNAP.height = c.height; }
    const sg = SNAP.getContext("2d"); sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = "copy"; sg.drawImage(c, 0, 0);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const decay = 1 - 0.65 * stepT;
    for (let i = 0; i < n; i++) {
      const y = hash(step * 7 + i, 21) * H, h = 10 + hash(step * 9 + i, 22) * (50 + 40 * S);
      const off = (hash(step * 5 + i, 23) - 0.5) * (120 + 170 * S) * (0.3 + amt) * decay;
      ctx.drawImage(SNAP, 0, y * sc, c.width, h * sc, off * sc, y * sc, c.width, h * sc);
    }
    ctx.restore();
  }
  function scan(ctx, a) {
    const c = V.cache("bkP_scan", 4, 4, (g) => { g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, 0, 4, 1.5); });
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = ctx.createPattern(c, "repeat"); ctx.fillRect(0, 0, W, H); ctx.restore();
  }

  /* ------------------------------------------------------------------ main */
  const scene = {
    ownLyrics: true,
    transition: "glitch",
    draw(ctx, f) {
      const S = f.sec.name === "post2" ? 1 : 0;
      const lt = Math.max(0, f.t - f.sec.start);
      const stepF = lt / STEP, step = Math.min(31, Math.floor(stepF)), stepT = stepF - Math.floor(stepF);
      const card = (S ? P2 : P1)[step];
      const inv = (S ? INVERT2 : INVERT1).has(step);
      const kick = f.kick;
      // lead "chop" energy from the audio (rate of change of the lead channel)
      const chop = clamp((V.av("lead", f.t) - V.av("lead", f.t - 0.1)) * 3.2);
      const energy = clamp(0.35 + 0.55 * kick + 0.5 * chop + 0.25 * f.a.perc) ;
      const build = V.ramp(lt, 3.9, 4.8, E.in2);
      // camera: kick zoom, slight roll jitter per step
      const zoom = 1 + (S ? 0.075 : 0.05) * kick + 0.025 * build;
      const roll = (hash(step, 31) - 0.5) * (S ? 0.03 : 0.018) * (0.4 + kick);
      ctx.save();
      ctx.translate(960, 540); ctx.rotate(roll); ctx.scale(zoom, zoom); ctx.translate(-960, -540);
      const sx = (hash(step, 41) - 0.5) * 24 * kick, sy = (hash(step, 42) - 0.5) * 18 * kick;
      ctx.translate(sx, sy);

      const isGrid = card[0] === "#", isK = card === "K";
      if (isK) kaleido(ctx, f, step);
      else if (isGrid) { V.background(ctx, "#12063a", "#12063a"); faceGrid(ctx, f, +card[1], step, S); }
      else { background(ctx, f, step, S, lt); tickers(ctx, f, S); }
      ctx.restore();

      // pixel-sort bars and title (not inside the camera shake so they feel layered on top)
      ctx.save();
      ctx.translate(960, 540); ctx.scale(zoom * 1.0, zoom * 1.0); ctx.translate(-960, -540);
      if (!isGrid) sortBars(ctx, f, step, S, energy * (0.5 + 0.5 * f.a.perc * 2));
      // the word
      if (!isGrid && !isK) {
        const age = stepT;                           // 0..1 within this step
        const slam = 1 + 0.55 * (1 - E.out5(clamp(age * 2.2)));
        const repeat = (S ? P2 : P1)[Math.max(0, step - 1)] === card;
        const jr = repeat ? 1 : 0;
        const o = {
          scale: slam * (repeat ? 0.94 + 0.12 * hash(step, 51) : 1) * (card.length > 6 && card.indexOf("\n") < 0 ? 1 : 1),
          split: 11 + 38 * kick + 26 * chop + (age < 0.3 ? 22 * (1 - age / 0.3) : 0) + 10 * S,
          rot: (hash(step, 52) - 0.5) * 0.16 * (0.5 + jr),
          fill: repeat ? pick(["#ffffff", "#ffd23f", "#27e1ff", "#9dff3c"], step, 4) : "#ffffff",
        };
        const big = card.indexOf("\n") >= 0;
        chopText(ctx, f, card, 960 + (hash(step, 53) - 0.5) * 120 * jr, 520 + (hash(step, 54) - 0.5) * 90 * jr, big ? 1500 : 1700, big ? 760 : 520, o);
      } else if (isGrid || isK) {
        // small title strip so the hook is never lost on face-grid cards
        const wTxt = "LET THE MODEL PLAY";
        ctx.save(); ctx.fillStyle = "rgba(18,22,58,0.88)"; V.rr(ctx, 960 - 470, 1080 - 150, 940, 92, 46); ctx.fill();
        V.text(ctx, wTxt, 960, 1080 - 84, { size: 62, weight: 900, color: "#fff", align: "center", spacing: 6 });
        ctx.restore();
      }
      ctx.restore();

      // glitch slices (stronger on kicks / chops, always stronger in post2)
      const gAmt = clamp(energy * (S ? 1.0 : 0.75));
      slices(ctx, f, step * 3 + Math.floor(stepT * 2), S, gAmt, stepT);

      // invert strobe (a single 16th, only on a few steps)
      if (inv && stepT < 0.8) {
        ctx.save(); ctx.globalCompositeOperation = "difference"; ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H); ctx.restore();
      }

      // the downbeat flash (bar starts) and the final build into the next section
      const hit = Math.max(0, 1 - (lt - 0) / 0.09) + (lt >= 2.4 ? Math.max(0, 1 - (lt - 2.4) / 0.09) : 0);
      if (hit > 0 && lt < 2.5) { ctx.save(); ctx.globalAlpha = 0.55 * Math.min(1, hit); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      if (build > 0) {
        // riser: white-out towards the cut into the next section
        ctx.save(); ctx.globalAlpha = clamp(build * build * 0.95); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H); ctx.restore();
      }
    },
  };
  V.register(["post1", "post2"], scene);
})();
