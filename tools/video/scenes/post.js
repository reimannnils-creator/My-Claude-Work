/* post1 (57.6 - 62.4 s) and post2 (110.4 - 115.2 s), design v2: the chopped-hook drops in black and paper.
 * Two bars = 32 sixteenth-note steps (0.15 s). Every step is one "chop": a word, a paper (inverted) card, or a grid of
 * presence tiles; hairline backgrounds, kinetic type with an accent echo on the kicks, glitch slices, pixel-sort bars,
 * a kick-driven zoom. post2 is the harder sibling (more paper cards and grids, a point-cloud mandala, more glitch).
 * Everything is a closed-form function of time. All helpers live in this IIFE.
 */
(function () {
  const V = window.V;
  const E = V.ease, clamp = V.clamp, lerp = V.lerp;
  const W = 1920, H = 1080, TAU = Math.PI * 2;
  const STEP = 0.15;
  const FONT = "Inter, 'Liberation Sans', sans-serif";
  const MONO = V.MONO;
  const C = V.C, PAPER = C.paper, INK = C.ink, GRAPH = C.graphite, STEEL = C.steel, LINE = C.line, DIM = C.dim, MUTE = C.mute, ACC = C.accent;

  /* what happens on every 16th step. text card | "#n" = n x n grid of presence tiles | "K" = point-cloud mandala */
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
  const INVERT1 = new Set([7, 22]), INVERT2 = new Set([8, 15, 23, 29]);   // one-step colour inversions
  const PAPER1 = new Set([8, 9, 24, 25]), PAPER2 = new Set([3, 4, 12, 13, 25, 26]); // paper cards (black type)
  const SHAPES = ["sphere", "torus", "cube", "helix", "plane", "ring", "block", "pixels", "scatter"];

  const hash = (a, b) => V.rand(a * 31 + (b | 0), 7);
  const pick = (arr, a, b) => arr[Math.floor(hash(a, b) * arr.length) % arr.length];

  /* ------------------------------------------------------------------ backgrounds (three hairline families) */
  function lines(ctx, cx, cy, n, rot, r0, r1, col, a, every) {
    ctx.strokeStyle = V.rgba(col, a); ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < n; i++) { const an = rot + (i / n) * TAU, rr = every && i % every === 0 ? r1 * 1.6 : r1; ctx.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0); ctx.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); }
    ctx.stroke();
  }

  /** Full-canvas soft light, pre-rendered once (1:1 blits are far cheaper than a scaled glow sprite). */
  function bigGlow(ctx, color, alpha) {
    const spr = V.cache("bkP2_glow" + color, W, H, (g) => {
      const gr = g.createRadialGradient(960, 540, 0, 960, 540, 1000);
      gr.addColorStop(0, V.rgba(color, 1)); gr.addColorStop(0.25, V.rgba(color, 0.55)); gr.addColorStop(0.6, V.rgba(color, 0.14)); gr.addColorStop(1, V.rgba(color, 0));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    });
    ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(spr, 0, 0, W, H); ctx.restore();
  }

  function background(ctx, f, step, S, paper) {
    const t = f.t, dir = (step >> 4) ? -1 : 1;
    const fg = paper ? INK : PAPER;                     // foreground tone for hairlines
    if (paper) { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); }
    else { const bg = V.cache("bkP2_bg" + f.sec.name, W, H, (g) => { g.fillStyle = V.vgrad(g, 0, H, f.pal.bg0, f.pal.bg1); g.fillRect(0, 0, W, H); }); ctx.drawImage(bg, 0, 0, W, H); }
    const fam = (step + S + (step >> 3)) % 3;
    if (fam === 0) {                                    // radial hairlines, turning
      lines(ctx, 960, 560, 72, t * 0.25 * dir, 160, 1500, fg, 0.14 + 0.1 * f.kick, 6);
      lines(ctx, 960, 560, 36, -t * 0.15 * dir, 60, 900, fg, 0.08, 0);
    } else if (fam === 1) {                             // pixel grid breathing with the spectrum
      const n = 32, cw = W / n, rows = 18;
      ctx.fillStyle = V.rgba(fg, 0.22);
      for (let y = 0; y < rows; y++) for (let x = 0; x < n; x++) {
        const sp = f.spec[Math.min(23, Math.floor(x * 24 / n))];
        const wob = 0.5 + 0.5 * Math.sin(x * 0.7 + y * 0.9 + t * 6 * dir);
        const s = cw * (0.1 + 0.5 * Math.max(0, wob * 0.6 + sp * 0.6 - 0.1) * (0.4 + f.kick * 0.6));
        if (s < 3) continue;
        ctx.fillRect(x * cw + (cw - s) / 2, y * cw + (cw - s) / 2 - 30, s, s);
      }
    } else {                                            // diagonal hairlines sliding + rings
      ctx.save(); ctx.translate(960, 540); ctx.rotate(-0.5);
      const off = ((t * 380 * dir) % 120 + 120) % 120;
      ctx.strokeStyle = V.rgba(fg, 0.12); ctx.lineWidth = 1.2; ctx.beginPath();
      for (let i = -16; i < 17; i++) { const y = i * 120 + off - 60; ctx.moveTo(-1700, y); ctx.lineTo(1700, y); }
      ctx.stroke(); ctx.restore();
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) { const r = ((t * 420 + i * 260) % 1100); ctx.strokeStyle = V.rgba(fg, 0.3 * (1 - r / 1100)); ctx.beginPath(); ctx.arc(960, 560, r, 0, TAU); ctx.stroke(); }
    }
    if (!paper) bigGlow(ctx, PAPER, 0.05 + 0.1 * f.kick);
    // thin spectrum bars along the bottom
    const nb = 48, bw = W / nb;
    ctx.fillStyle = V.rgba(fg, 0.38);
    for (let i = 0; i < nb; i++) {
      const v = f.spec[Math.floor(i / 2)] * (0.7 + 0.5 * f.kick), h = 6 + v * 200;
      ctx.fillRect(i * bw + bw * 0.38, H - 40 - h, bw * 0.24, h);
    }
    ctx.fillStyle = V.rgba(fg, 0.5); ctx.fillRect(0, H - 40, W, 1);
  }

  /* ------------------------------------------------------------------ ticker rows (the title scrolling past) */
  function tickers(ctx, f, S, paper) {
    const t = f.t, rows = S ? 5 : 3;
    const str = "LET THE MODEL PLAY  /  ";
    ctx.save();
    ctx.font = `900 120px ${FONT}`; ctx.textBaseline = "middle";
    const wTxt = ctx.measureText(str).width;
    for (let r = 0; r < rows; r++) {
      const y = S ? 150 + r * 195 : (r === 0 ? 150 : r === 1 ? 540 : 930);
      const dir = r % 2 ? 1 : -1, sp = 240 + 90 * r + 160 * S;
      const off = ((t * sp * dir) % wTxt + wTxt) % wTxt;
      ctx.globalAlpha = r === 1 && !S ? 0.0 : 0.12 + 0.05 * f.pulse;
      ctx.strokeStyle = paper ? INK : PAPER; ctx.lineWidth = 1.5; ctx.lineJoin = "round";
      for (let x = -off - wTxt; x < W + 50; x += wTxt) ctx.strokeText(str, x, y);
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ kinetic type with an accent echo */
  function fitSize(ctx, ls, boxW, boxH) {
    ctx.font = `900 100px ${FONT}`;
    let w = 1; for (const l of ls) w = Math.max(w, ctx.measureText(l).width);
    return Math.min(boxH / ls.length, 100 * boxW / w);
  }
  function chopText(ctx, f, str, cx, cy, boxW, boxH, o) {
    const ls = str.split("\n");
    const size = fitSize(ctx, ls, boxW, boxH) * (o.scale || 1);
    const lh = size * 0.98, sp = o.split || 0;
    const y0 = cy - (ls.length - 1) * lh / 2;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(o.rot || 0); ctx.translate(-cx, -cy);
    ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const draw = (dx, dy, col) => { ctx.fillStyle = col; for (let i = 0; i < ls.length; i++) ctx.fillText(ls[i], cx + dx, y0 + i * lh + dy); };
    if (sp > 3) {
      draw(-sp, sp * 0.16, V.rgba(ACC, clamp(o.echo ?? 0.8)));
    }
    draw(0, 0, o.fill);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ grids of presence tiles */
  function tileGrid(ctx, f, n, step, S) {
    const tw = W / n, th = H / n, t = f.t;
    const count = n === 1 ? 1 : n === 2 ? 0.5 : n === 3 ? 0.3 : 0.18;
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
    const hot = step % (n * n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const idx = r * n + c, x = c * tw, y = r * th, isHot = idx === hot;
      ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y + 2, tw - 4, th - 4); ctx.clip();
      ctx.fillStyle = idx % 2 ? GRAPH : STEEL; ctx.fillRect(x, y, tw, th);
      if (isHot && n > 1) { ctx.strokeStyle = ACC; ctx.lineWidth = 6; ctx.strokeRect(x + 3, y + 3, tw - 6, th - 6); ctx.fillStyle = ACC; ctx.fillRect(x + 3, y + th - 9, tw - 6, 6); }
      // hairline crosshair
      ctx.strokeStyle = V.rgba(PAPER, 0.18); ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(x + tw / 2, y); ctx.lineTo(x + tw / 2, y + th); ctx.moveTo(x, y + th / 2); ctx.lineTo(x + tw, y + th / 2); ctx.stroke();
      const shape = SHAPES[(idx + step) % SHAPES.length];
      V.Presence.draw(ctx, {
        x: x + tw / 2, y: y + th / 2, r: Math.min(tw, th) * 0.4, t: t + idx * 0.7, shape, energy: 0.35 + 0.4 * f.a.rms, speak: Math.min(1, f.a.lead * 0.5), kick: f.kick,
        count, color: PAPER, accent: ACC, accentFrac: isHot ? 0.25 : 0.04, dot: n === 1 ? 1.3 : 2.0, spin: 0.8 + 0.3 * (idx % 3), yaw: idx,
        flat: shape === "pixels" ? 1 : 0, halo: n === 1 ? 0.9 : 0,
      });
      V.text(ctx, shape.toUpperCase(), x + 20, y + 40, { size: n >= 3 ? 14 : 18, font: MONO, weight: 600, color: isHot ? ACC : DIM, spacing: 3 });
      V.text(ctx, String(idx + 1).padStart(2, "0"), x + tw - 20, y + 40, { size: n >= 3 ? 14 : 18, font: MONO, weight: 600, color: DIM, align: "right", spacing: 3 });
      ctx.restore();
    }
    ctx.strokeStyle = V.rgba(PAPER, 0.5); ctx.lineWidth = n === 1 ? 0 : 2;
    ctx.beginPath(); for (let i = 1; i < n; i++) { ctx.moveTo(i * tw, 0); ctx.lineTo(i * tw, H); ctx.moveTo(0, i * th); ctx.lineTo(W, i * th); } ctx.stroke();
  }

  /* ------------------------------------------------------------------ point-cloud mandala (post2) */
  function mandala(ctx, f, step, stepT) {
    const t = f.t;
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
    lines(ctx, 960, 540, 96, t * 0.3, 120, 1400, PAPER, 0.16, 8);
    ctx.strokeStyle = V.rgba(PAPER, 0.25); ctx.lineWidth = 1.5;
    for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(960, 540, 300 + j * 110 + 14 * f.kick * j, 0, TAU); ctx.stroke(); }
    const shapes = { 7: ["cube", "torus"], 18: ["torus", "helix"], 19: ["helix", "sphere"] }[step] || ["sphere", "torus"];
    V.Presence.draw(ctx, { x: 960, y: 540, r: 340, t, shape: shapes[0], to: shapes[1], k: stepT, stagger: 0.6, energy: 0.6 + 0.4 * f.a.rms, speak: Math.min(1, f.a.lead * 0.6), kick: f.kick, spec: f.spec, spin: 2.2, halo: 0.8, glow: 0.8, accentFrac: 0.07, dot: 1.5 });
    // mirrored half-size copies at the sides, as in a kaleidoscope
    for (const sx of [-1, 1]) V.Presence.draw(ctx, { x: 960 + sx * 640, y: 540, r: 150, t: t + sx, shape: shapes[1], energy: 0.5, kick: f.kick, count: 0.4, spin: -2 * sx, yaw: sx, dot: 1.4, accentFrac: 0.05 });
  }

  /* ------------------------------------------------------------------ glitch overlays */
  function sortBars(ctx, f, step, S, amt, paper) {
    const n = Math.floor(5 + 8 * amt + 5 * S);
    for (let j = 0; j < n; j++) {
      const r1 = hash(step * 13 + j, 11), r2 = hash(step * 17 + j, 12), r3 = hash(step * 19 + j, 13);
      const y = r1 * H, h = 3 + r2 * 26 + 18 * S * r3;
      const x0 = r3 < 0.5 ? 0 : r2 * W * 0.7, x1 = Math.min(W, x0 + 380 + r1 * W * 0.8);
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      const c0 = j % 7 === 0 ? ACC : (paper ? INK : PAPER), c1 = paper ? DIM : MUTE;
      g.addColorStop(0, V.rgba(c0, 0)); g.addColorStop(0.15, V.rgba(c0, j % 7 === 0 ? 0.6 : 0.5)); g.addColorStop(0.6, V.rgba(c1, 0.3)); g.addColorStop(1, V.rgba(c1, 0));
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
      const y = hash(step * 7 + i, 21) * H, h = 8 + hash(step * 9 + i, 22) * (46 + 40 * S);
      const off = (hash(step * 5 + i, 23) - 0.5) * (120 + 170 * S) * (0.3 + amt) * decay;
      ctx.drawImage(SNAP, 0, y * sc, c.width, h * sc, off * sc, y * sc, c.width, h * sc);
    }
    ctx.restore();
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
      const paper = (S ? PAPER2 : PAPER1).has(step);
      const kick = f.kick;
      const chop = clamp((V.av("lead", f.t) - V.av("lead", f.t - 0.1)) * 3.2);   // lead onsets from the audio
      const energy = clamp(0.35 + 0.55 * kick + 0.5 * chop + 0.25 * f.a.perc);
      const build = V.ramp(lt, 3.9, 4.8, E.in2);
      const zoom = 1 + (S ? 0.075 : 0.05) * kick + 0.025 * build;
      const roll = (hash(step, 31) - 0.5) * (S ? 0.03 : 0.018) * (0.4 + kick);
      const isGrid = card[0] === "#", isK = card === "K";
      ctx.save();
      ctx.translate(960, 540); ctx.rotate(roll); ctx.scale(zoom, zoom); ctx.translate(-960, -540);
      ctx.translate((hash(step, 41) - 0.5) * 24 * kick, (hash(step, 42) - 0.5) * 18 * kick);
      if (isK) mandala(ctx, f, step, stepT);
      else if (isGrid) tileGrid(ctx, f, +card[1], step, S);
      else { background(ctx, f, step, S, paper); tickers(ctx, f, S, paper); }

      if (!isGrid && !isK) {
        sortBars(ctx, f, step, S, energy * (0.5 + f.a.perc), paper);
        const age = stepT;
        const slam = 1 + 0.38 * (1 - E.out5(clamp(age * 2.2)));
        const repeat = (S ? P2 : P1)[Math.max(0, step - 1)] === card;
        const jr = repeat ? 1 : 0;
        const accentFill = false;
        const big = card.indexOf("\n") >= 0;
        chopText(ctx, f, card, 960 + (hash(step, 53) - 0.5) * 120 * jr, 520 + (hash(step, 54) - 0.5) * 90 * jr, big ? 1500 : 1700, big ? 760 : 520, {
          scale: slam * (repeat ? 0.94 + 0.12 * hash(step, 51) : 1),
          split: 5 + 28 * kick + 18 * chop + (age < 0.3 ? 14 * (1 - age / 0.3) : 0) + 6 * S,
          echo: 0.2 + 0.45 * kick + 0.3 * chop, rot: (hash(step, 52) - 0.5) * 0.14 * (0.5 + jr), paper,
          fill: accentFill ? ACC : (paper ? INK : PAPER),
        });
      } else {
        // small title strip so the hook is never lost on grid cards
        V.text(ctx, "LET THE MODEL PLAY", 960, 150, { size: 26, font: MONO, weight: 700, color: PAPER, align: "center", spacing: 10 });
        ctx.fillStyle = ACC; ctx.fillRect(960 - 40, 168, 80, 3);
      }
      // technical labels (texture): chop counter and a lead-level meter
      const lc = paper ? INK : PAPER;
      V.text(ctx, `CHOP ${String(step + 1).padStart(2, "0")} / 32`, 56, 118, { size: 15, font: MONO, weight: 600, color: V.rgba(lc, 0.6), spacing: 4 });
      for (let i = 0; i < 16; i++) { ctx.fillStyle = V.rgba(i < f.a.lead * 14 ? lc : LINE, i < f.a.lead * 14 ? 0.8 : 0.5); ctx.fillRect(V.W - 56 - 16 * 6 + i * 6, 104, 3, 14); }
      V.text(ctx, "LEAD", V.W - 56 - 16 * 6 - 14, 118, { size: 15, font: MONO, weight: 600, color: V.rgba(lc, 0.6), align: "right", spacing: 4 });
      ctx.restore();

      slices(ctx, f, step * 3 + Math.floor(stepT * 2), S, clamp(energy * (S ? 1.0 : 0.75)), stepT);

      if (inv && stepT < 0.8) { ctx.save(); ctx.globalCompositeOperation = "difference"; ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H); ctx.restore(); }

      // downbeat flashes and the final build into the next section
      const hit = Math.max(0, 1 - lt / 0.09) + (lt >= 2.4 ? Math.max(0, 1 - (lt - 2.4) / 0.09) : 0);
      if (hit > 0 && lt < 2.5) { ctx.save(); ctx.globalAlpha = 0.5 * Math.min(1, hit); ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      if (build > 0) { ctx.save(); ctx.globalAlpha = clamp(build * build * 0.95); ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    },
  };
  V.register(["post1", "post2"], scene);
})();
