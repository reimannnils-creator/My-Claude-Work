/* verse3 (115.2 - 134.4 s, rap): "Scene 3: subagents spawn, parallel threads merge".
 * Dark charcoal workshop, four colour-coded lanes (cyan, magenta, lime, orange), four mini copies of Pix.
 *   0 portal opens, four minis jump out (one per beat)     4 four parallel threads, minis hop over a packet (near misses)
 *   1 each mini climbs a tower with its scene card         5 the lanes converge, the layers slam together, flash, "merged"
 *   2 lime lights the bulbs / magenta sprinkles film grain 6 lyric words land on a rhythm grid at their real times
 *   3 cyan holds the pulse / orange on a cloud brings rain 7 code letters type in, the minis re-merge into Pix, riser
 * Every frame is a pure function of time.
 */
(function () {
  "use strict";
  const V = window.V;
  const { clamp, lerp, ease: E, TAU } = V;
  const W = 1920, H = 1080;
  const S0 = 115.2, BAR = 2.4, BEAT = 0.6;
  const COL = [V.C.cyan, V.C.magenta, V.C.lime, V.C.orange];
  const INK = "#12163a", PAPER = "#f4f1ff", MONO = V.MONO;
  const SANS = "Inter, 'Liberation Sans', sans-serif";
  const MS = 0.36; // scale of the mini Pixes
  const sin = Math.sin, cos = Math.cos, PI = Math.PI, abs = Math.abs, min = Math.min, max = Math.max;

  /* ------------------------------------------------------------------ helpers */
  const rnd = (a, b = 0) => V.rand(a, b);
  const prog = (bt, a, b, e = E.out3) => e(clamp((bt - a) / (b - a)));
  const pop = (bt, t0, d = 0.4) => (bt < t0 ? 0 : E.outBack(clamp((bt - t0) / d)));
  const rgba = V.rgba;
  /** cheap glow: big ones use plain alpha blending (additive blending of large sprites is slow in software rendering) */
  const glow = (ctx, x, y, r, col, a = 1) => V.glow(ctx, x, y, r, col, a, r > 130 ? "source-over" : "lighter");
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, max(0.01, r), 0, TAU); }
  function txt(ctx, s, x, y, size, color, o = {}) { V.text(ctx, s, x, y, Object.assign({ size, color }, o)); }
  function mono(ctx, s, x, y, size, color, o = {}) { V.text(ctx, s, x, y, Object.assign({ size, color, font: MONO, weight: 700 }, o)); }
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
  /** Radial burst of small squares/dots, age in seconds since the burst. */
  function burst(ctx, x, y, age, cols, n = 12, R = 120, size = 9, seed = 0) {
    if (age < 0 || age > 0.75) return;
    const u = age / 0.75, e = E.out3(u);
    ctx.save();
    ctx.globalAlpha *= 1 - u * u;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU + rnd(i, seed) * 0.8, d = R * (0.45 + 0.55 * rnd(i, seed + 3)) * e;
      ctx.fillStyle = cols[i % cols.length];
      const sz = size * (1 - u * 0.6); ctx.fillRect(x + cos(an) * d - sz / 2, y + sin(an) * d - sz / 2 + 40 * u * u, sz, sz);
    }
    ctx.restore();
  }
  function ring(ctx, x, y, age, col, R = 160, w = 10, dur = 0.5) {
    if (age < 0 || age > dur) return;
    const u = age / dur;
    ctx.save(); ctx.globalAlpha *= 1 - u; ctx.strokeStyle = col; ctx.lineWidth = w * (1 - u * 0.7);
    circle(ctx, x, y, R * E.out3(u)); ctx.stroke(); ctx.restore();
  }
  /** pose helper: hand position of a Pix (no hover) for the given options; side -1 left / +1 right. */
  function handPos(o, side) {
    const ang = (side < 0 ? o.armL : o.armR) ?? 18, el = (side < 0 ? o.elbowL : o.elbowR) ?? 14;
    const a = (ang * PI) / 180, b = ((ang - el * side) * PI) / 180;
    const sx = side * 70, sy = 22;
    const ex = sx + side * sin(a) * 58, ey = sy + cos(a) * 58;
    const hx = ex + side * sin(b) * 54, hy = ey + cos(b) * 54;
    const s = o.s ?? 1, r = o.rot || 0;
    return { x: (o.x || 0) + s * (hx * cos(r) - hy * sin(r)), y: (o.y || 0) + s * (hx * sin(r) + hy * cos(r)) };
  }
  function shadow(ctx, x, y, w, a = 0.35) {
    ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.22, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
  /** One mini Pix. (x,y) = neck. */
  function mini(ctx, f, i, x, y, o = {}) {
    const mouth = o.mute ? 0 : f.a.vox * 1.4;
    return V.Pix.draw(ctx, Object.assign({ x, y, s: MS, t: f.t + i * 1.7, tint: COL[i], eye: COL[i], mouth, hover: false, jets: false }, o));
  }
  /** neck y such that the feet of a mini (scale s) stand on gy */
  const feetToNeck = (gy, s = MS) => gy - 181 * s;

  /* ------------------------------------------------------------------ static art */
  function thumb(i) {
    return V.cache("v3_thumb" + i, 300, 170, (g, w, h) => {
      const lin = (c0, c1) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; };
      if (i === 0) { // sunrise over the sea
        g.fillStyle = lin("#1e6bff", "#ffd23f"); g.fillRect(0, 0, w, h);
        g.fillStyle = "#fff4c2"; g.beginPath(); g.arc(150, 108, 46, PI, TAU); g.fill();
        g.fillStyle = "#1a55c8"; g.fillRect(0, 108, w, 62);
        g.fillStyle = "rgba(255,244,194,0.8)"; for (let k = 0; k < 6; k++) g.fillRect(150 - 40 + k * 4 - (k % 2) * 10, 114 + k * 8, 80 - k * 10 + (k % 2) * 20, 3);
        g.fillStyle = "rgba(255,255,255,0.8)"; g.beginPath(); g.ellipse(60, 40, 26, 9, 0, 0, TAU); g.ellipse(80, 34, 20, 9, 0, 0, TAU); g.fill();
      } else if (i === 1) { // night city
        g.fillStyle = lin("#2a0a5e", "#ff3ea5"); g.fillRect(0, 0, w, h);
        g.fillStyle = "#fff4e0"; g.beginPath(); g.arc(232, 44, 17, 0, TAU); g.fill();
        g.fillStyle = "#1a0b3a";
        const bs = [[10, 70, 36], [50, 40, 30], [84, 84, 40], [128, 56, 34], [166, 92, 36], [206, 62, 40], [250, 80, 38]];
        for (const [x, y, bw] of bs) { g.fillRect(x, h - y - 10, bw, y + 10); }
        g.fillStyle = "#ffd23f"; for (const [x, y, bw] of bs) for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (V.rand(x + r * 7 + c, 5) > 0.45 && r * 14 < y - 8) g.fillRect(x + 5 + c * ((bw - 10) / 3), h - y - 2 + r * 14, 5, 6);
      } else if (i === 2) { // pine forest
        g.fillStyle = lin("#0b3b5c", "#35f0a4"); g.fillRect(0, 0, w, h);
        g.fillStyle = "#e9ffd0"; g.beginPath(); g.arc(64, 44, 20, 0, TAU); g.fill();
        for (let l = 0; l < 3; l++) {
          g.fillStyle = ["#1c6b57", "#12503f", "#0a3329"][l];
          for (let k = 0; k < 9; k++) { const x = k * 38 - 10 + l * 16, y = h - 14 - l * 22, th = 66 + 18 * V.rand(k + l * 11, 2); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 22, y - th); g.lineTo(x + 44, y); g.closePath(); g.fill(); }
        }
        g.fillStyle = "#072219"; g.fillRect(0, h - 14, w, 14);
      } else { // desert sunset
        g.fillStyle = lin("#ff3e6c", "#ffd23f"); g.fillRect(0, 0, w, h);
        g.fillStyle = "#fff1a8"; g.beginPath(); g.arc(205, 92, 36, 0, TAU); g.fill();
        g.fillStyle = "#c2410c"; g.beginPath(); g.moveTo(0, h); g.lineTo(0, 112); g.quadraticCurveTo(80, 82, 170, 118); g.quadraticCurveTo(240, 140, 300, 104); g.lineTo(300, h); g.fill();
        g.fillStyle = "#7c2d12"; g.beginPath(); g.moveTo(0, h); g.lineTo(0, 140); g.quadraticCurveTo(110, 120, 200, 150); g.quadraticCurveTo(260, 164, 300, 148); g.lineTo(300, h); g.fill();
        g.fillStyle = "#2d1708"; g.fillRect(48, 86, 10, 56); g.fillRect(32, 100, 10, 24); g.fillRect(34, 120, 20, 8); g.fillRect(58, 96, 10, 22); g.fillRect(58, 112, 22, 8);
      }
    });
  }
  /** scene card: centre (cx,cy), width w (16:9-ish). o.lift pops the label */
  function sceneCard(ctx, i, cx, cy, w, o = {}) {
    const h = w * 0.62, x = cx - w / 2, y = cy - h / 2, b = max(4, w * 0.03);
    ctx.save();
    if (o.rot) { ctx.translate(cx, cy); ctx.rotate(o.rot); ctx.translate(-cx, -cy); }
    V.rr(ctx, x + 6, y + 10, w, h, w * 0.06); ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fill();
    rrect(ctx, x, y, w, h, w * 0.06, PAPER, max(3, w * 0.02));
    ctx.save(); V.rr(ctx, x + b, y + b, w - b * 2, h - b * 2 - w * 0.0, w * 0.045); ctx.clip();
    ctx.drawImage(thumb(i), x + b, y + b, w - b * 2, h - b * 2); ctx.restore();
    if (o.sweep != null && o.sweep > 0 && o.sweep < 1) { // glossy sweep
      ctx.save(); V.rr(ctx, x + b, y + b, w - b * 2, h - b * 2, w * 0.045); ctx.clip();
      const sx = x - w * 0.3 + o.sweep * w * 1.6; ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + w * 0.16, y); ctx.lineTo(sx + w * 0.16 - h * 0.35, y + h); ctx.lineTo(sx - h * 0.35, y + h); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    if (o.label !== false) {
      const lw = max(60, w * 0.5), lh = max(18, w * 0.11);
      rrect(ctx, x - w * 0.03, y - lh * 0.55, lw, lh, lh / 2, COL[i], max(3, w * 0.018));
      mono(ctx, "SCENE " + (i + 1), x - w * 0.03 + lw / 2, y - lh * 0.55 + lh * 0.72, lh * 0.62, INK, { align: "center" });
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ background / hud */
  function background(ctx, f, T) {
    const bg = V.cache("v3_bg", W, H, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#0f1317"); gr.addColorStop(1, "#1b2a2e");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const corner = (x, y, c) => { const rg = g.createRadialGradient(x, y, 0, x, y, 640); rg.addColorStop(0, V.rgba(c, 0.13)); rg.addColorStop(1, V.rgba(c, 0)); g.fillStyle = rg; g.fillRect(0, 0, w, h); };
      corner(120, 120, COL[0]); corner(w - 120, 120, COL[1]); corner(120, h - 100, COL[2]); corner(w - 120, h - 100, COL[3]);
    });
    ctx.drawImage(bg, 0, 0);
    const tile = V.cache("v3_dot", 48, 48, (g) => { g.fillStyle = "rgba(255,255,255,0.11)"; g.beginPath(); g.arc(24, 24, 1.8, 0, TAU); g.fill(); });
    ctx.save(); ctx.translate(-((T * 14) % 48), -((T * 7) % 48)); ctx.fillStyle = ctx.createPattern(tile, "repeat"); ctx.fillRect(0, 0, W + 48, H + 48); ctx.restore();
    // tiny lane-coloured pixels drifting upwards (work in progress)
    ctx.save();
    for (let i = 0; i < 34; i++) {
      const sp = 30 + 70 * rnd(i, 3), per = (H + 80) / sp, q = (T / per + rnd(i, 4)) % 1, sz = 5 + 6 * rnd(i, 5);
      ctx.globalAlpha = 0.28 * sin(q * PI); ctx.fillStyle = COL[i % 4]; ctx.fillRect(rnd(i, 6) * W + 16 * sin(T + i), H + 40 - q * (H + 80), sz, sz);
    }
    ctx.restore();
  }

  const STATUS = [
    ["spawn", "spawn", "spawn", "spawn"],
    ["climb", "climb", "climb", "climb"],
    ["wait", "grain", "glow", "wait"],
    ["pulse", "done", "done", "rain"],
    ["run", "run", "run", "run"],
    ["merge", "merge", "merge", "merge"],
    ["sync", "sync", "sync", "sync"],
    ["done", "done", "done", "done"],
  ];
  const ACTIVE = [[1, 1, 1, 1], [1, 1, 1, 1], [0, 1, 1, 0], [1, 0, 0, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1]];
  function hud(ctx, f, T, k, bt) {
    for (let i = 0; i < 4; i++) {
      const x = 60 + i * 206, y = 28, w = 194, h = 58;
      const appear = k === 0 ? pop(T, i * BEAT, 0.35) : 1;
      if (appear <= 0) continue;
      const act = ACTIVE[k][i] ? 1 : 0.5;
      ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(appear, appear); ctx.translate(-w / 2, -h / 2);
      ctx.globalAlpha *= act;
      V.rr(ctx, 0, 0, w, h, 16); ctx.fillStyle = "rgba(8,12,16,0.82)"; ctx.fill(); ctx.strokeStyle = COL[i]; ctx.lineWidth = 3; ctx.stroke();
      const pul = ACTIVE[k][i] ? 0.5 + 0.5 * sin(f.t * 8 + i) : 0.2;
      glow(ctx, 28, h / 2, 26, COL[i], 0.5 * pul);
      circle(ctx, 28, h / 2, 9); ctx.fillStyle = COL[i]; ctx.fill();
      mono(ctx, "agent_" + (i + 1), 50, 26, 22, "#fff");
      mono(ctx, STATUS[k][i] + (STATUS[k][i] === "done" ? " ✓" : ""), 50, 48, 17, COL[i]);
      ctx.restore();
    }
  }

  function pip(ctx, f, T, k, bt) {
    const x = 1634, y = 30, w = 246, h = 246;
    const vis = k >= 1 && k <= 5;
    if (!vis) return;
    const a = k === 1 ? pop(bt, 0.1, 0.4) : 1;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(a, a); ctx.translate(-x - w / 2, -y - h / 2);
    V.rr(ctx, x, y, w, h, 30); ctx.fillStyle = V.vgrad(ctx, y, y + h, "#2a1a5e", "#4b1d78", 0); ctx.fill();
    ctx.save(); V.rr(ctx, x, y, w, h, 30); ctx.clip();
    glow(ctx, x + w / 2, y + h * 0.5, 150, "#8b5cf6", 0.5);
    const happy = k === 5 && bt > 1.7;
    V.Pix.draw(ctx, { x: x + w / 2, y: y + h - 46, s: 0.6, t: f.t, mouth: f.a.vox * 1.4, hover: false, jets: false, eyes: happy ? "happy" : "cursor", armL: happy ? 150 : 24, armR: happy ? 150 : 24, bars: Array.from(f.spec).slice(2, 18).filter((_, j) => j % 3 === 0) });
    ctx.restore();
    V.rr(ctx, x, y, w, h, 30); ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 5; ctx.stroke();
    // label chip
    V.rr(ctx, x + 14, y + h - 40, 150, 28, 14); ctx.fillStyle = "rgba(8,12,24,0.85)"; ctx.fill();
    circle(ctx, x + 32, y + h - 26, 6); ctx.fillStyle = f.t % 1 < 0.6 ? "#ff4d4d" : "#7a2b2b"; ctx.fill();
    mono(ctx, "orchestrator", x + 46, y + h - 20, 16, "#fff");
    ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 0: portal, four spawns */
  const PORTAL = { x: 930, y: 470, rx: 112, ry: 215 };
  const PADX = [1160, 1345, 1530, 1715], PADY = 830;
  function portalArt(ctx, f, T, open, pulse) {
    const { x, y, rx, ry } = PORTAL;
    if (open <= 0.01) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(open, open);
    glow(ctx, 0, 0, ry * 1.9, "#8b5cf6", 0.55 + 0.25 * pulse);
    glow(ctx, 0, 0, ry * 1.2, "#27e1ff", 0.25);
    // inner dark swirl
    const gr = ctx.createRadialGradient(0, 0, 8, 0, 0, ry); gr.addColorStop(0, "#02030a"); gr.addColorStop(0.65, "#120a38"); gr.addColorStop(1, "#2a1a6a");
    ctx.save(); ctx.scale(rx / ry, 1); circle(ctx, 0, 0, ry); ctx.fillStyle = gr; ctx.fill(); ctx.restore();
    ctx.lineCap = "round";
    for (let j = 0; j < 4; j++) { // spiral arms
      ctx.beginPath();
      for (let s = 0; s <= 26; s++) { const q = s / 26, an = j * (TAU / 4) + q * 3.2 - T * 3.4, r = 0.16 + 0.8 * q; const px = cos(an) * rx * r, py = sin(an) * ry * r; if (s) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.strokeStyle = rgba(COL[j], 0.55); ctx.lineWidth = 6; ctx.stroke();
    }
    // rings: four coloured arcs rotating + dashed inner ring
    for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, T * 1.5 + j * (TAU / 4), T * 1.5 + j * (TAU / 4) + 1.35); ctx.strokeStyle = COL[j]; ctx.lineWidth = 16; ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(0, 0, rx + 22, ry + 22, 0, 0, TAU); ctx.setLineDash([22, 18]); ctx.lineDashOffset = T * 120; ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([]);
    for (let n = 0; n < 18; n++) { const an = (n / 18) * TAU - T * 1.1, fl = 0.5 + 0.5 * sin(T * 9 + n * 2.1); sparkle(ctx, cos(an) * (rx + 46), sin(an) * (ry + 46), 8 + 6 * fl, COL[n % 4], an + T, 0.9); }
    ctx.restore();
  }

  function bar0(ctx, f, bt, T) {
    const open = E.outBack(clamp((bt + 0.1) / 0.5));
    // typed spawn call
    const code = V.typed("spawn(subagents=4)  # in parallel", 0.1, 38, bt);
    mono(ctx, "> " + code + (V.blink(f.t, 1.8) ? "█" : ""), 62, 150, 30, "#9fb3b8");
    // big light rays behind the portal
    ctx.save(); ctx.translate(PORTAL.x, PORTAL.y); ctx.rotate(T * 0.25); ctx.globalAlpha *= 0.07 * open;
    for (let j = 0; j < 10; j++) { ctx.rotate(TAU / 10); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(900, -60); ctx.lineTo(900, 60); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    // pads
    for (let k = 0; k < 4; k++) {
      const ts = k * BEAT + 0.05, land = ts + 0.55, on = bt >= land - 0.05 ? 1 : 0.35;
      ctx.save(); ctx.globalAlpha *= 0.95;
      ctx.fillStyle = "#0b1114"; ctx.beginPath(); ctx.ellipse(PADX[k], PADY, 74, 17, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(COL[k], 0.35 + 0.65 * on); ctx.lineWidth = 5; ctx.stroke();
      if (on > 0.9) glow(ctx, PADX[k], PADY, 110, COL[k], 0.30 + 0.25 * f.pulse);
      ctx.restore();
      ring(ctx, PADX[k], PADY, bt - land, COL[k], 120, 8, 0.45);
      burst(ctx, PADX[k], PADY - 10, bt - land, [COL[k], "#fff"], 8, 90, 8, k);
    }
    portalArt(ctx, f, T, open * (1 - E.in3(clamp((bt - 2.2) / 0.2)) * 0.0), f.pulse);
    ring(ctx, PORTAL.x, PORTAL.y, bt, "#fff", 380, 14, 0.6);
    // Pix, the caster
    const cast = E.outBack(clamp(bt / 0.35));
    const hop = abs(sin(PI * (T / BEAT))) * 14;
    const po = { x: 380, y: 620 - hop, s: 0.9, t: f.t, mouth: f.a.vox * 1.4, hover: false, look: [0.9, -0.1], armR: lerp(20, 112 + 10 * sin(T * 7), cast), elbowR: 10, armL: 30 + 10 * sin(T * 3.1), squash: 0.06 * (f.pulse - 0.3) };
    shadow(ctx, 380, 790, 120, 0.4);
    V.Pix.draw(ctx, po);
    // magic sparks from the hand to the portal
    const hp = handPos(po, 1);
    for (let n = 0; n < 7; n++) { const q = fract(T * 1.4 + n / 7); sparkle(ctx, lerp(hp.x, PORTAL.x - 60, q), lerp(hp.y, PORTAL.y, q) - 90 * sin(q * PI), 14 * (1 - q) + 4, COL[n % 4], q * 6, 0.9); }
    // minis, one per beat
    let count = 0;
    for (let k = 0; k < 4; k++) {
      const ts = k * BEAT + 0.05, fl = 0.55, land = ts + fl;
      if (bt < ts) continue;
      count = k + 1;
      const u = clamp((bt - ts) / fl);
      let x, y, o;
      if (u < 1) {
        const dir = k % 2 ? -1 : 1;
        x = lerp(PORTAL.x + 10, PADX[k], E.out2(u) * 0.55 + u * 0.45);
        y = lerp(PORTAL.y + 20, feetToNeck(PADY - 4), u) - 330 * 4 * u * (1 - u) * (1 + 0.15 * k);
        o = { s: MS * E.outBack(clamp((bt - ts) / 0.16)), rot: -dir * TAU * E.inOut2(u) * 1.0, armL: 150, armR: 150, legs: "dance", eyes: "wide" };
      } else {
        const tl = bt - land;
        const hb = ((bt - land) / BEAT + 0.5) % 1, hopy = 26 * 4 * hb * (1 - hb) * (tl > 0.3 ? 1 : 0);
        x = PADX[k]; y = feetToNeck(PADY - 4) - hopy;
        const sq = 0.28 * Math.exp(-tl * 10) * cos(tl * 34);
        o = { squash: sq, armL: 60 + 90 * (hb > 0.5 ? 1 : 0.2), armR: 60 + 90 * (hb > 0.5 ? 0.2 : 1), eyes: tl < 0.25 ? "wide" : "cursor" };
      }
      mini(ctx, f, k, x, y, o);
    }
    // agents counter
    const cx = 1130, cy = 430;
    mono(ctx, "agents:", cx, cy, 104, "#e6f3f5");
    for (let k = 0; k < 4; k++) {
      if (count !== k + 1) continue; // only the current digit is drawn
      const age = bt - (k * BEAT + 0.05), sc = 1 + 0.55 * Math.exp(-age * 9);
      ctx.save(); ctx.translate(cx + 505, cy - 38); ctx.scale(sc, sc);
      mono(ctx, String(k + 1), 0, 38, 150, COL[k], { align: "center", stroke: INK, strokeW: 12 }); ctx.restore();
    }
    if (count === 0) mono(ctx, "0", cx + 505, cy, 150, "#556", { align: "center" });
  }
  const fract = V.fract;

  /* ------------------------------------------------------------------ BAR 1: climb the towers */
  const TX = [340, 700, 1060, 1420], GROUND = 868, RUNG = 100, RUNGS = [2, 3, 4, 5], CLIMB0 = 0.3, RT = 0.3;
  function bar1(ctx, f, bt, T) {
    // towers
    for (let i = 0; i < 4; i++) {
      const th = RUNGS[i] * RUNG + 24, x = TX[i] - 78, y = GROUND - th;
      const pu = pop(bt, 0.0 + i * 0.06, 0.4);
      ctx.save(); ctx.translate(TX[i], GROUND); ctx.scale(1, pu); ctx.translate(-TX[i], -GROUND);
      V.rr(ctx, x, y, 156, th + 30, 18); ctx.fillStyle = V.vgrad(ctx, y, y + th, rgba(COL[i], 0.35), "#10181b"); ctx.fill(); ctx.strokeStyle = COL[i]; ctx.lineWidth = 4; ctx.stroke();
      ctx.save(); V.rr(ctx, x, y, 156, th + 30, 18); ctx.clip();
      ctx.fillStyle = "rgba(255,255,255,0.05)"; for (let r = 0; r < 14; r++) ctx.fillRect(x, y + r * 34 + 10, 156, 3);
      ctx.restore();
      // pegs
      const arrived = (bt - (CLIMB0 + RUNGS[i] * RT));
      for (let r = 1; r <= RUNGS[i]; r++) {
        const px = TX[i] + (r % 2 ? -54 : 54), py = GROUND - r * RUNG + 6, lit = bt > CLIMB0 + (r - 1) * RT + 0.02;
        V.rr(ctx, px - 20, py - 9, 40, 18, 9); ctx.fillStyle = lit ? COL[i] : "#2a363a"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
        if (lit) glow(ctx, px, py, 40, COL[i], 0.5);
      }
      // platform top
      V.rr(ctx, x - 22, y - 16, 200, 26, 12); ctx.fillStyle = COL[i]; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
      if (arrived > 0) glow(ctx, TX[i], y - 6, 150, COL[i], 0.4 * Math.exp(-arrived * 2.5) + 0.12);
      ctx.restore();
      shadow(ctx, TX[i], GROUND + 18, 120, 0.4);
    }
    // minis climbing + cards
    for (let i = 0; i < 4; i++) {
      const n = RUNGS[i], th = n * RUNG + 24, top = GROUND - th - 16; // platform surface y
      const cStart = CLIMB0 + i * 0.0, q = (bt - cStart) / RT, tArr = cStart + n * RT;
      const kq = clamp(q, 0, n);
      const r0 = min(n - 1e-6, Math.floor(kq)), fr = kq >= n ? 1 : kq - r0;
      const climbing = bt >= cStart && bt < tArr;
      let x = TX[i], y, o = {};
      const standY = feetToNeck(GROUND - 2);
      if (bt < cStart) { // waiting at the foot with a card
        o = { armL: 40 + 40 * sin(T * 9 + i), armR: 40, eyes: "focus" };
        const hb = (bt / BEAT) % 1; y = standY - 14 * 4 * hb * (1 - hb);
      } else if (climbing) {
        const climbH = (r0 + E.out3(fr)) * RUNG;
        y = standY - climbH;
        const par = r0 % 2;
        const sw = E.inOut2(fr);
        const upL = par ? 1 - sw : sw, upR = 1 - upL;
        o = { armL: lerp(80, 165, upL), armR: lerp(80, 165, upR), elbowL: 10, elbowR: 10, legs: "dance", eyes: "focus", look: [par ? -0.5 : 0.5, -0.8], squash: -0.06 * (1 - fr) };
        x += (par ? -1 : 1) * 3;
      } else { // arrived: hop onto the platform (left side), celebrate
        const ta = bt - tArr, ju = clamp(ta / 0.3);
        const topNeck = feetToNeck(top - 2);
        const baseNeck = standY - n * RUNG;
        x = lerp(TX[i], TX[i] - 62, E.out2(ju));
        y = lerp(baseNeck, topNeck, E.out2(ju)) - 70 * 4 * ju * (1 - ju);
        const hb = ((ta - 0.3) / BEAT) % 1, hp = ta > 0.3 ? 22 * 4 * hb * (1 - hb) : 0;
        y -= hp;
        o = { armL: 150 + 20 * sin(ta * 14), armR: 150 - 20 * sin(ta * 14), eyes: "happy", squash: ju >= 1 ? 0.22 * Math.exp(-(ta - 0.3) * 10) * cos((ta - 0.3) * 32) : 0 };
      }
      // card: carried over the head, then planted on the platform (drawn before the mini)
      const cp = pop(bt, 0.0 + i * 0.07, 0.4);
      if (cp > 0) {
        const topY = top - 18;
        if (bt < tArr + 0.05) {
          const cy = y - 140 - 6 * sin(T * 8 + i), cw = 118 * cp;
          sceneCard(ctx, i, x, cy, cw, { rot: sin(T * 6 + i) * 0.05, label: cw > 90 });
        } else {
          const ta = bt - (tArr + 0.05), k2 = E.outBack(clamp(ta / 0.4));
          const cw = lerp(118, 258, k2), cyy = lerp(y - 140, topY - cw * 0.31 - 6, E.out3(clamp(ta / 0.3)));
          sceneCard(ctx, i, lerp(x, TX[i] + 30, E.out3(clamp(ta / 0.3))), cyy, cw, { sweep: clamp(ta / 0.6), rot: (1 - k2) * -0.1 });
          burst(ctx, TX[i], top - 10, ta, [COL[i], "#fff", "#ffd23f"], 14, 130, 10, 7 + i);
        }
      }
      mini(ctx, f, i, x, y, o);
    }
    // ground line
    ctx.fillStyle = "#0a0f11"; ctx.fillRect(0, GROUND + 6, W, 8);
  }

  /* ------------------------------------------------------------------ bars 2 .. 7 */
  /* ------------------------------------------------------------------ BAR 2: glow (lime) and grain (magenta) */
  function panel(ctx, x, y, w, h, col, title) {
    V.rr(ctx, x, y, w, h, 28); ctx.fillStyle = "rgba(9,15,18,0.86)"; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.stroke();
    V.rr(ctx, x + 24, y - 22, 40 + title.length * 22, 44, 22); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    mono(ctx, title, x + 44, y + 9, 28, INK);
  }
  /** begin a pop-in scaled about the centre of a rect; pair with ctx.restore() */
  function popBegin(ctx, x, y, w, h, bt, t0) { const k = pop(bt, t0, 0.45); ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(k, k); ctx.translate(-x - w / 2, -y - h / 2); return k; }
  const BULBX = [215, 365, 515, 665, 815], BULBY = 590, RAILY = 408;
  const GLOWT = [0.2, 0.5, 0.8, 1.1, 1.4];
  function bar2(ctx, f, bt, T) {
    const M2 = 0.42;
    /* ---- left: glow, lime mini lights the bulbs ---- */
    const L = { x: 70, y: 320, w: 880, h: 570 }, FLOOR = 862;
    popBegin(ctx, L.x, L.y, L.w, L.h, bt, 0); panel(ctx, L.x, L.y, L.w, L.h, COL[2], "GLOW");
    ctx.save(); V.rr(ctx, L.x, L.y, L.w, L.h, 28); ctx.clip();
    // glow wall that fills as the bulbs go on
    let lit = 0; for (let j = 0; j < 5; j++) if (bt > GLOWT[j]) lit++;
    const wall = clamp(lit / 5);
    ctx.fillStyle = V.vgrad(ctx, L.y, L.y + L.h, rgba("#fff2a0", 0.05 + 0.10 * wall), rgba(COL[2], 0.04 + 0.12 * wall)); ctx.fillRect(L.x, L.y, L.w, L.h);
    // rail
    ctx.fillStyle = "#34413f"; ctx.fillRect(L.x + 30, RAILY - 7, L.w - 60, 14);
    for (let j = 0; j < 5; j++) {
      const sw = 6 * sin(T * 1.7 + j * 1.3), bx = BULBX[j] + sw, tl = bt - GLOWT[j], u = tl < 0 ? 0 : E.out3(clamp(tl / 0.22));
      // cone of light
      if (u > 0) {
        ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= u * (0.30 + 0.12 * f.kick);
        const gr = ctx.createLinearGradient(0, BULBY, 0, FLOOR); gr.addColorStop(0, "rgba(255,240,150,0.9)"); gr.addColorStop(1, "rgba(255,240,150,0)");
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(bx - 26, BULBY + 20); ctx.lineTo(bx + 26, BULBY + 20); ctx.lineTo(bx + 120, FLOOR); ctx.lineTo(bx - 120, FLOOR); ctx.closePath(); ctx.fill();
        ctx.restore();
        glow(ctx, bx, BULBY, 150 + 70 * pop(bt, GLOWT[j], 0.3) + 25 * f.kick, "#fff2a0", 0.55 * u);
        glow(ctx, bx, FLOOR, 140, COL[2], 0.3 * u);
      }
      line(ctx, bx, RAILY, bx, BULBY - 34, "#56655f", 5);
      // bulb
      ctx.save(); ctx.translate(bx, BULBY); const sc = 1 + 0.25 * Math.exp(-max(0, tl) * 9) * (tl >= 0 ? 1 : 0); ctx.scale(sc, sc);
      rrect(ctx, -15, -44, 30, 22, 6, "#6b7a74", 4);
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); fillStroke(ctx, u > 0 ? V.mix("#2a3532", "#fff6b0", u) : "#2a3532", 5);
      if (u > 0) { ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.beginPath(); ctx.arc(-11, -11, 8, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = u > 0 ? "#ffb703" : "#56655f"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-9, 20); ctx.lineTo(-4, 4); ctx.lineTo(4, 14); ctx.lineTo(9, 20); ctx.stroke();
      ctx.restore();
    }
    // lime mini hops from bulb to bulb with a long glow wand
    {
      let mx, my, tl = -1; const tj = GLOWT;
      let seg = -1; for (let j = 0; j < 5; j++) if (bt >= tj[j] - 0.3) seg = j;
      const prevX = seg <= 0 ? 150 : BULBX[seg - 1], tPrev = seg <= 0 ? -0.2 : tj[seg - 1];
      const hopS = seg <= 0 ? tj[0] - 0.34 : tPrev + 0.05, hopE = tj[max(seg, 0)];
      let hopU = clamp((bt - hopS) / (hopE - hopS));
      if (seg === 4 && bt > tj[4]) hopU = 1;
      const sx = seg < 0 ? 150 : prevX, ex = seg < 0 ? 150 : BULBX[seg];
      if (bt < tj[0] - 0.34) { mx = 150; my = feetToNeck(FLOOR, M2); }
      else {
        mx = lerp(sx, ex, E.inOut2(hopU)); my = feetToNeck(FLOOR, M2) - 92 * 4 * hopU * (1 - hopU);
      }
      let sq = 0; if (seg >= 0 && bt > tj[seg]) sq = 0.2 * Math.exp(-(bt - tj[seg]) * 10) * cos((bt - tj[seg]) * 30);
      const after = bt > tj[4] + 0.25;
      if (after) { mx = lerp(BULBX[4], 480, E.inOut2(clamp((bt - tj[4] - 0.25) / 0.5))); }
      const tgt = after ? null : BULBX[min(4, max(0, seg))];
      const o = { x: mx, y: my, s: M2, armR: after ? 150 + 15 * sin(T * 9) : 168, elbowR: 4, armL: after ? 150 - 15 * sin(T * 9) : 95 + 20 * sin(T * 11), squash: sq, eyes: after ? "happy" : "focus", legs: hopU < 1 && hopU > 0 ? "dance" : "hang" };
      shadow(ctx, mx, FLOOR + 8, 48, 0.4);
      mini(ctx, f, 2, mx, my, o);
      if (!after) {
        const hp = handPos(o, 1);
        const bxT = tgt + 0, dx = bxT - hp.x, dy = BULBY - hp.y, d = Math.hypot(dx, dy) || 1, Lw = min(d + 6, 215);
        const tx = hp.x + (dx / d) * Lw, ty = hp.y + (dy / d) * Lw;
        line(ctx, hp.x, hp.y, tx, ty, INK, 12); line(ctx, hp.x, hp.y, tx, ty, "#d7f7a6", 6);
        glow(ctx, tx, ty, 46 + 10 * sin(T * 20), "#e8ff9a", 0.9);
      }
    }
    // percent
    mono(ctx, "glow " + String(lit * 20).padStart(3, " ") + "%", L.x + L.w - 28, L.y + 56, 34, COL[2], { align: "right" });
    ctx.restore();
    ctx.restore();

    /* ---- right: grain, magenta mini sprinkles film grain with a salt shaker ---- */
    const R = { x: 990, y: 320, w: 880, h: 570 };
    popBegin(ctx, R.x, R.y, R.w, R.h, bt, 0.08); panel(ctx, R.x, R.y, R.w, R.h, COL[1], "GRAIN");
    ctx.save(); V.rr(ctx, R.x, R.y, R.w, R.h, 28); ctx.clip();
    const PX = 1250, PY = 570, PW = 500, PH = 280;
    // picture
    ctx.save(); ctx.translate(PX + PW / 2, PY + PH + 14); // easel legs
    line(ctx, -120, 0, -170, 30, "#56655f", 10); line(ctx, 120, 0, 170, 30, "#56655f", 10); ctx.restore();
    rrect(ctx, PX - 12, PY - 12, PW + 24, PH + 24, 14, PAPER, 5);
    ctx.save(); V.rr(ctx, PX, PY, PW, PH, 6); ctx.clip();
    ctx.drawImage(V.cache("v3_dusk", 500, 280, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#2b1166"); gr.addColorStop(0.6, "#ff5fa8"); gr.addColorStop(1, "#ffb86b"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = "#fff0c9"; g.beginPath(); g.arc(330, 150, 56, 0, TAU); g.fill();
      for (let l = 0; l < 3; l++) { g.fillStyle = ["#7b2d8e", "#4a1a6b", "#25093f"][l]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 20) g.lineTo(x, 200 + l * 22 - 40 * Math.abs(Math.sin(x * 0.011 + l * 2.1)) - 16 * Math.sin(x * 0.03 + l)); g.lineTo(w, h); g.fill(); }
    }), PX, PY, PW, PH);
    const gprog = clamp((bt - 0.25) / 1.7);
    ctx.globalAlpha *= 0.55 * gprog; ctx.globalCompositeOperation = "overlay";
    ctx.drawImage(V.cache("v3_noise", 128, 128, (g) => { const im = g.createImageData(128, 128); for (let i = 0; i < 128 * 128; i++) { const v = V.hash(i * 17 + 3) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); }), PX, PY, PW, PH);
    ctx.restore();
    // magenta mini hovering above, shaking a salt shaker
    const MX = 1320, MYN = 470, shake = (t) => sin(t * 26) * 0.25 * (t > 0.12 ? 1 : 0);
    const mo = (t) => ({ x: MX, y: MYN + 8 * sin(t * 12), s: M2, armR: 112 + 12 * sin(t * 26), elbowR: 70, armL: 40, rot: 0 });
    const ho = (t) => { const p = handPos(mo(t), 1); return { x: p.x + 22, y: p.y + 30 }; };
    // falling + landed grains
    const NG = 300;
    for (let j = 0; j < NG; j++) {
      const sj = 0.12 + j * 0.0062, age = bt - sj; if (age < 0) continue;
      const lx = PX + 8 + rnd(j, 1) * (PW - 16), ly = PY + 8 + rnd(j, 2) * (PH - 16), dur = 0.3 + 0.18 * rnd(j, 3);
      const sz = 2.5 + 3.5 * rnd(j, 4), a = 0.45 + 0.5 * rnd(j, 5);
      ctx.fillStyle = rnd(j, 6) > 0.8 ? "#ffd1ec" : "#fff";
      if (age >= dur) { ctx.globalAlpha *= a; ctx.fillRect(lx, ly, sz, sz); ctx.globalAlpha /= a; }
      else {
        const u = age / dur, h0 = ho(sj), gx = lerp(h0.x + (rnd(j, 7) - 0.5) * 14, lx, E.out2(u) * 0.6 + u * 0.4), gy = lerp(h0.y, ly, u * u);
        ctx.fillRect(gx, gy, sz + 1.5, sz + 3);
      }
    }
    shadow(ctx, MX, 520, 70, 0.3);
    const pad = bt > 0 ? 1 : 0;
    ctx.fillStyle = "#12191c"; ctx.beginPath(); ctx.ellipse(MX, 528, 82, 18, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(COL[1], 0.8); ctx.lineWidth = 4; ctx.stroke();
    glow(ctx, MX, 528, 120, COL[1], 0.3 + 0.2 * f.pulse);
    const m0 = mo(bt); m0.eyes = "happy";
    mini(ctx, f, 1, m0.x, m0.y, m0);
    // salt shaker
    { const h = handPos(m0, 1); ctx.save(); ctx.translate(h.x + 6, h.y + 6); ctx.rotate(PI + shake(bt) + 0.15);
      rrect(ctx, -17, -26, 34, 52, 9, "#f4f1ff", 4); rrect(ctx, -19, -38, 38, 18, 8, "#c9c2f0", 4);
      ctx.fillStyle = INK; for (let q = 0; q < 3; q++) { ctx.beginPath(); ctx.arc(-8 + q * 8, -29, 2.2, 0, TAU); ctx.fill(); }
      ctx.fillStyle = COL[1]; ctx.fillRect(-14, -4, 28, 14); ctx.restore(); }
    mono(ctx, "grain " + String(Math.round(gprog * 100)).padStart(3, " ") + "%", R.x + R.w - 28, R.y + 56, 34, COL[1], { align: "right" });
    ctx.restore();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 3: pulse (cyan) and rain (orange) */
  function heartPath(ctx, r) {
    ctx.beginPath(); ctx.moveTo(0, r * 0.95); ctx.bezierCurveTo(-r * 1.55, -r * 0.05, -r * 0.85, -r * 1.25, 0, -r * 0.45); ctx.bezierCurveTo(r * 0.85, -r * 1.25, r * 1.55, -r * 0.05, 0, r * 0.95); ctx.closePath();
  }
  function ecg(d) { // d = signed circular phase distance (beats) from the R peak
    const g = (c, s, a) => a * Math.exp(-((d - c) * (d - c)) / (2 * s * s));
    return g(0, 0.012, 1.0) + g(-0.028, 0.012, -0.28) + g(0.03, 0.014, -0.22) + g(-0.14, 0.04, 0.14) + g(0.22, 0.055, 0.28);
  }
  const GROUND3 = 866;
  function bar3(ctx, f, bt, T) {
    const M3 = 0.5;
    // ground strip
    ctx.fillStyle = "#0a0f11"; ctx.fillRect(0, GROUND3 + 6, W, 8);
    /* ---- ECG monitor ---- */
    const E0 = { x: 80, y: 236, w: 800, h: 150 };
    const pk = pop(bt, 0, 0.4);
    ctx.save(); ctx.translate(E0.x + E0.w / 2, E0.y + E0.h / 2); ctx.scale(pk, pk); ctx.translate(-E0.x - E0.w / 2, -E0.y - E0.h / 2);
    V.rr(ctx, E0.x, E0.y, E0.w, E0.h, 24); ctx.fillStyle = "rgba(6,18,24,0.9)"; ctx.fill(); ctx.strokeStyle = COL[0]; ctx.lineWidth = 4; ctx.stroke();
    ctx.save(); V.rr(ctx, E0.x, E0.y, E0.w, E0.h, 24); ctx.clip();
    ctx.strokeStyle = "rgba(39,225,255,0.10)"; ctx.lineWidth = 2; for (let gx = 0; gx < 16; gx++) { ctx.beginPath(); ctx.moveTo(E0.x + 20 + gx * 50, E0.y); ctx.lineTo(E0.x + 20 + gx * 50, E0.y + E0.h); ctx.stroke(); }
    const x0 = E0.x + 30, span = 520, win = 3.0, midY = E0.y + E0.h * 0.62, amp = 92, tAbs = f.t;
    ctx.beginPath();
    for (let s = 0; s <= 300; s++) {
      const tau = tAbs - win + (s / 300) * win, ph = tau / BEAT, d = ph - Math.round(ph);
      const x = x0 + (s / 300) * span, y = midY - amp * ecg(d);
      if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.lineJoin = "round"; ctx.strokeStyle = rgba(COL[0], 0.3); ctx.lineWidth = 14; ctx.stroke(); ctx.strokeStyle = COL[0]; ctx.lineWidth = 5; ctx.stroke();
    const hy = midY - amp * ecg(f.t / BEAT - Math.round(f.t / BEAT));
    glow(ctx, x0 + span, hy, 36, "#fff", 0.9);
    ctx.restore();
    mono(ctx, "100", E0.x + E0.w - 40, E0.y + 92, 80, "#fff", { align: "right" });
    mono(ctx, "bpm", E0.x + E0.w - 40, E0.y + 128, 28, COL[0], { align: "right" });
    ctx.restore();

    /* ---- metronome ---- */
    const MX = 700, MB = GROUND3 - 6, MH = 340;
    const ang = 0.5 * cos(PI * (T / BEAT));
    ctx.save(); ctx.translate(MX, 0);
    ctx.beginPath(); ctx.moveTo(-102, MB); ctx.lineTo(102, MB); ctx.lineTo(44, MB - MH); ctx.lineTo(-44, MB - MH); ctx.closePath();
    ctx.fillStyle = V.vgrad(ctx, MB - MH, MB, "#3aa8c0", "#1d5a72"); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.beginPath(); ctx.moveTo(-84, MB - 10); ctx.lineTo(-60, MB - 10); ctx.lineTo(-30, MB - MH + 12); ctx.lineTo(-38, MB - MH + 12); ctx.closePath(); ctx.fill();
    // slot + scale ticks
    rrect(ctx, -12, MB - MH + 40, 24, MH - 110, 12, "#0c2230", 4);
    for (let q = 0; q < 8; q++) line(ctx, 22, MB - MH + 70 + q * 28, 34 - q * 0.6, MB - MH + 70 + q * 28, "#d9f6ff", 4);
    // pendulum
    ctx.translate(0, MB - 44); ctx.rotate(ang);
    line(ctx, 0, 14, 0, -MH - 60, INK, 14); line(ctx, 0, 14, 0, -MH - 60, "#e9f9ff", 6);
    const wy = -MH * 0.62; rrect(ctx, -22, wy - 22, 44, 44, 10, COL[0], 5); ctx.fillStyle = "#fff"; ctx.fillRect(-12, wy - 12, 8, 24);
    ctx.restore();
    const tickA = (f.beat % 1);
    // tick flashes at the extremes
    ctx.save(); ctx.translate(MX, MB - 44 - 0); const ex = sin(0.5) * (MH + 60) * (cos(PI * (T / BEAT)) > 0 ? 1 : -1);
    glow(ctx, ex * 0.0 + (cos(PI * Math.round(T / BEAT)) > 0 ? 1 : -1) * sin(0.5) * (MH + 60), -cos(0.5) * (MH + 60) + 0, 90 * Math.exp(-tickA * 7), "#fff", 0.8 * Math.exp(-tickA * 7)); ctx.restore();
    circle(ctx, MX, MB - 44, 16); fillStroke(ctx, "#cbd5da", 5);

    /* ---- cyan mini holds the heart ---- */
    const CX = 330, cn = feetToNeck(GROUND3 - 4, M3);
    const hb = (T / BEAT) % 1, bob = 10 * 4 * hb * (1 - hb);
    const pm = { x: CX, y: cn - bob, s: M3, armL: 160, armR: 160, elbowL: 12, elbowR: 12, eyes: "happy", legs: "dance", look: [0, -0.8] };
    shadow(ctx, CX, GROUND3 + 6, 72, 0.4);
    mini(ctx, f, 0, pm.x, pm.y, pm);
    const hs = 1 + 0.26 * f.kick + 0.06 * f.pulse, hr = 72 * hs * pop(bt, 0.0, 0.5);
    const hx2 = CX, hy2 = cn - bob - 330 * M3 - 78;
    ring(ctx, hx2, hy2, (f.t - Math.floor(f.t / BEAT) * BEAT), COL[0], 150, 7, 0.45);
    glow(ctx, hx2, hy2, 230 * hs, COL[0], 0.5);
    // light beams from the raised hands to the heart
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= 0.35 + 0.3 * f.kick; const hl = handPos(pm, -1), hrr = handPos(pm, 1);
    ctx.fillStyle = V.vgrad(ctx, hy2, hl.y, rgba(COL[0], 0.8), rgba(COL[0], 0)); ctx.beginPath(); ctx.moveTo(hx2 - hr * 0.5, hy2 + hr * 0.6); ctx.lineTo(hx2 + hr * 0.5, hy2 + hr * 0.6); ctx.lineTo(hrr.x + 6, hrr.y); ctx.lineTo(hl.x - 6, hl.y); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(hx2, hy2); ctx.rotate(0.06 * sin(T * 6)); heartPath(ctx, hr);
    ctx.fillStyle = V.vgrad(ctx, -hr, hr, "#aef4ff", "#1aa6ff", 0); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.65)"; ctx.beginPath(); ctx.ellipse(-hr * 0.5, -hr * 0.45, hr * 0.17, hr * 0.28, -0.6, 0, TAU); ctx.fill(); ctx.restore();

    /* ---- orange mini on a cloud, rain of pixels ---- */
    const CL = { x: 1400, y: 470 };
    const cb = 1 + 0.05 * f.kick, cyb = 7 * sin(T * 2.2);
    const cloud = (cx, cy) => [[-170, 28, 66], [-90, -4, 84], [0, -26, 98], [96, -2, 82], [172, 30, 64], [0, 40, 80]];
    // rain
    const top = CL.y + 62, len = GROUND3 - top, nAct = 8 + 52 * V.smooth(0, 1.7, bt);
    const cols = [COL[0], COL[1], COL[2], COL[3], "#ffd23f", "#ffffff"];
    for (let i = 0; i < 60; i++) {
      if (i >= nAct) continue;
      const spd = 520 + 380 * rnd(i, 1), per = len / spd, ph = rnd(i, 2), q = T / per + ph, n = Math.floor(q), fr = q - n;
      const x = CL.x - 190 + 380 * rnd(i * 31 + n, 3) + (fr * 20), sz = 9 + 8 * rnd(i, 4), y = top + fr * len;
      ctx.fillStyle = cols[(i + n) % 6]; ctx.fillRect(x - sz / 2, y - sz * 0.9, sz, sz * 1.8);
      // splash from the previous drop
      const age = fr * per;
      if (age < 0.28 && n > 0) {
        const px = CL.x - 190 + 380 * rnd(i * 31 + n - 1, 3) + 20, c2 = cols[(i + n - 1) % 6], u = age / 0.28;
        ctx.save(); ctx.fillStyle = c2; ctx.globalAlpha *= 1 - u;
        for (let s2 = 0; s2 < 3; s2++) { const dx = (s2 - 1) * 26 * u, dy = -(40 * 4 * u * (1 - u)) * (s2 === 1 ? 1 : 0.7); ctx.fillRect(px + dx - 3, GROUND3 - 6 + dy, 7, 7); }
        ctx.restore();
      }
    }
    // pixel puddle pile
    for (let c = 0; c < 28; c++) {
      const hgt = Math.floor(clamp(bt / 1.8) * (1 + 3 * rnd(c, 9))); for (let r = 0; r < hgt; r++) { ctx.fillStyle = cols[(c + r) % 6]; ctx.fillRect(CL.x - 196 + c * 14, GROUND3 + 2 - (r + 1) * 12, 12, 11); }
    }
    // mini behind the cloud
    const om = { x: CL.x - 4, y: CL.y - 150 + cyb, s: M3, armL: 140 + 30 * sin(T * 6), armR: 140 - 30 * sin(T * 6), elbowL: 30, elbowR: 30, eyes: "happy" };
    mini(ctx, f, 3, om.x, om.y, om);
    ctx.save(); ctx.translate(CL.x, CL.y + cyb); ctx.scale(cb, cb);
    const parts = cloud(0, 0);
    ctx.fillStyle = INK; for (const [x, y, r] of parts) { circle(ctx, x, y, r + 7); ctx.fill(); }
    ctx.fillStyle = V.vgrad(ctx, -120, 100, "#f2efff", "#b7b0f2", 0); for (const [x, y, r] of parts) { circle(ctx, x, y, r); ctx.fill(); }
    ctx.fillStyle = "rgba(255,255,255,0.6)"; circle(ctx, -22, -52, 26); ctx.fill();
    ctx.restore();
    glow(ctx, CL.x, CL.y + 90, 260, COL[3], 0.18 + 0.1 * f.pulse);
  }

  /* ------------------------------------------------------------------ BAR 4: four parallel threads, near misses */
  const LY = [400, 550, 700, 850], LX = [560, 790, 1020, 1250], CY5 = 560, S4 = 0.42, S5 = 0.44;
  const WAVES = [{ t0: 0.3, dir: -1 }, { t0: 1.2, dir: 1 }, { t0: 1.8, dir: -1 }], WSTEP = 0.15;
  const passTime = (wv, i) => wv.t0 + WSTEP * (wv.dir < 0 ? 3 - i : i);
  const laneY = (i, x, p) => lerp(LY[i], CY5, p * V.smooth(150, 860, x));
  function drawLane(ctx, i, p, T, glowK = 1) {
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    for (let x = -20, q = 0; x <= W + 20; x += 40, q++) { const y = laneY(i, x, p); if (q) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.strokeStyle = rgba(COL[i], 0.13 * glowK); ctx.lineWidth = 32; ctx.stroke();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = rgba(COL[i], 0.9); ctx.lineWidth = 8; ctx.stroke();
    ctx.setLineDash([34, 190]); ctx.lineDashOffset = T * (420 + i * 60); ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 5; ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  function packetAt(wv, s) { // position of the packet of a wave at step s (0 = first lane)
    return wv.dir < 0 ? { x: LX[3] - 230 * s, y: LY[3] - 150 * s } : { x: LX[0] + 230 * s, y: LY[0] + 150 * s };
  }
  function packetDraw(ctx, x, y, r, T, a) {
    if (a <= 0.01) return;
    ctx.save(); ctx.globalAlpha *= a;
    glow(ctx, x, y, r * 4.2, "#ffffff", 0.7);
    ctx.translate(x, y); ctx.rotate(T * 5); rrect(ctx, -r, -r, r * 2, r * 2, r * 0.35, "#fff8d0", 5); ctx.restore();
  }
  function bar4(ctx, f, bt, T) {
    for (let i = 0; i < 4; i++) drawLane(ctx, i, 0, T, 1 + 1.2 * f.pulse);
    // lane labels + task chips riding under the threads
    for (let i = 0; i < 4; i++) {
      const lp = pop(bt, i * 0.06, 0.35);
      ctx.save(); ctx.translate(120, LY[i] - 44); ctx.scale(lp, lp);
      V.rr(ctx, -70, -18, 140, 36, 18); ctx.fillStyle = "rgba(8,12,16,0.85)"; ctx.fill(); ctx.strokeStyle = COL[i]; ctx.lineWidth = 3; ctx.stroke();
      mono(ctx, "thread_" + (i + 1), 0, 7, 20, COL[i], { align: "center" }); ctx.restore();
      for (let j = 0; j < 3; j++) {
        const x = ((T * (240 + i * 45) + j * 720 + i * 210) % 2100) - 130;
        rrect(ctx, x - 28, LY[i] + 16, 56, 26, 8, rgba(COL[i], 0.9), 3); mono(ctx, "job", x, LY[i] + 35, 15, INK, { align: "center" });
      }
    }
    // counters
    let nm = 0; for (const wv of WAVES) for (let i = 0; i < 4; i++) if (bt >= passTime(wv, i)) nm++;
    mono(ctx, "threads: 4", 62, 150, 32, "#cfe3e6");
    mono(ctx, "near misses: " + nm, 62, 196, 32, "#ffd23f");
    mono(ctx, "clashes: 0 ✓", 62, 242, 32, "#35f0a4");
    // minis
    for (let i = 0; i < 4; i++) {
      let hop = 0, near = false, passAge = 9;
      for (const wv of WAVES) {
        const pt = passTime(wv, i), u = (bt - (pt - 0.17)) / 0.34;
        if (u > 0 && u < 1) hop = 46 * 4 * u * (1 - u);
        if (abs(bt - pt) < 0.14) near = true;
        if (bt >= pt) passAge = min(passAge, bt - pt);
      }
      const ph = f.t * 8 + i * 1.3, y = feetToNeck(LY[i] - 3, S4) - hop;
      shadow(ctx, LX[i], LY[i] + 12, 54 - hop * 0.3, 0.35);
      mini(ctx, f, i, LX[i], y, { s: S4, legs: "dance", armL: 55 + 40 * sin(ph), armR: 55 - 40 * sin(ph), eyes: near ? "wide" : "cursor", look: [0.7, 0], squash: -0.05 * (hop > 0 ? 1 : 0) });
      if (passAge < 0.3) { const e = passAge / 0.3; ctx.save(); ctx.globalAlpha *= 1 - e * e; mono(ctx, "!", LX[i] + 56, y - 110 - 20 * e, 54 + 14 * (1 - e), "#ffd23f", { align: "center", stroke: INK, strokeW: 8 }); ctx.restore(); }
    }
    // packets
    for (const wv of WAVES) {
      const s = (bt - wv.t0) / WSTEP;
      if (s < -1.8 || s > 5.5) continue;
      for (let n = 0; n < 6; n++) {
        const sp = s - n * 0.3, p = packetAt(wv, sp);
        const env = clamp((sp + 1.5) / 0.9) * clamp((4.6 - sp) / 0.9);
        packetDraw(ctx, p.x, p.y, 21 * (1 - n * 0.12), T, env * (1 - n * 0.17) * (n ? 0.6 : 1));
      }
    }
    // spark where a packet slips under a mini
    for (const wv of WAVES) for (let i = 0; i < 4; i++) {
      const age = bt - passTime(wv, i); if (age < 0 || age > 0.4) continue;
      const sIdx = wv.dir < 0 ? 3 - i : i, p = packetAt(wv, sIdx);
      ring(ctx, p.x, p.y, age, "#fff", 70, 5, 0.4);
      for (let q = 0; q < 6; q++) { const an = q * TAU / 6 + 0.4, d = 14 + 70 * E.out3(age / 0.4); ctx.save(); ctx.globalAlpha *= 1 - age / 0.4; ctx.fillStyle = COL[(i + q) % 4]; ctx.fillRect(p.x + cos(an) * d - 3, p.y + sin(an) * d - 3, 6, 6); ctx.restore(); }
    }
  }

  /* ------------------------------------------------------------------ BAR 5: converge, slam, merged */
  const LAYERS = ["pulse", "grain", "glow", "rain"];
  function layerArt(i) {
    return V.cache("v3_layer" + i, 520, 312, (g, w, h) => {
      g.lineCap = "round"; g.lineJoin = "round";
      if (i === 0) {
        g.save(); g.translate(150, 130); g.scale(1.6, 1.6); g.beginPath(); g.moveTo(0, 56); g.bezierCurveTo(-96, -4, -52, -78, 0, -30); g.bezierCurveTo(52, -78, 96, -4, 0, 56); g.closePath(); g.restore();
        g.strokeStyle = rgba(COL[0], 0.95); g.lineWidth = 12; g.stroke();
        g.beginPath(); for (let x = 0; x <= w; x += 4) { const d = (x % 130) / 130 - 0.5; const y = 250 - 70 * Math.exp(-(d * d) / 0.0006) + 16 * Math.exp(-((d - 0.2) * (d - 0.2)) / 0.004); x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.lineWidth = 7; g.stroke();
      } else if (i === 1) {
        for (let n = 0; n < 420; n++) { g.fillStyle = V.rand(n, 3) > 0.7 ? "#ffd1ec" : "#ffffff"; g.globalAlpha = 0.35 + 0.6 * V.rand(n, 4); const s = 2 + 4 * V.rand(n, 5); g.fillRect(V.rand(n, 1) * w, V.rand(n, 2) * h, s, s); }
        g.globalAlpha = 1;
      } else if (i === 2) {
        for (let j = 0; j < 3; j++) {
          const x = 110 + j * 150, y = 130; g.strokeStyle = "rgba(255,255,255,0.4)"; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y - 24); g.stroke();
          const gr = g.createRadialGradient(x, y, 4, x, y, 130); gr.addColorStop(0, "rgba(255,246,176,0.7)"); gr.addColorStop(0.35, "rgba(190,255,90,0.3)"); gr.addColorStop(1, "rgba(157,255,60,0)"); g.fillStyle = gr; g.fillRect(x - 130, y - 130, 260, 260);
          g.fillStyle = "#fff6b0"; g.beginPath(); g.arc(x, y, 22, 0, TAU); g.fill();
        }
      } else {
        const cs = [COL[0], COL[1], COL[2], COL[3], "#ffd23f", "#fff"];
        for (let n = 0; n < 46; n++) { g.fillStyle = cs[n % 6]; g.globalAlpha = 0.5 + 0.5 * V.rand(n, 3); const s = 8 + 9 * V.rand(n, 4); g.fillRect(V.rand(n, 1) * (w - 20) + 6, V.rand(n, 2) * (h - 40) + 6, s, s * 1.9); }
        g.globalAlpha = 1;
      }
    });
  }
  const STACK = [[-90, 60], [-30, 20], [30, -20], [90, -60]];
  const FLANK = [[430, 520], [430, 820], [1490, 820], [1490, 520]]; // feet of the minis
  function bar5(ctx, f, bt, T) {
    const p = E.inOut3(clamp(bt / 1.0));
    ctx.save();
    // camera shake on the slam
    const sa = bt - 1.32, shk = sa > 0 ? 14 * Math.exp(-sa * 13) * sin(bt * 95) : 0;
    ctx.translate(shk, shk * 0.6);
    for (let i = 0; i < 4; i++) drawLane(ctx, i, p, T, 1 + p);
    // a pulse of light along the merged lane after the slam
    if (bt > 1.2) { const u = (bt - 1.2) / 0.9; glow(ctx, lerp(900, W + 200, E.in2(clamp(u))), CY5, 170, "#fff", 0.8 * (1 - clamp(u - 0.6) / 0.4)); }
    // flank pads + minis leap to them
    for (let i = 0; i < 4; i++) {
      const [fx, fy] = FLANK[i];
      ctx.fillStyle = "#0b1114"; ctx.beginPath(); ctx.ellipse(fx, fy + 6, 70, 15, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(COL[i], 0.9); ctx.lineWidth = 5; ctx.stroke();
      glow(ctx, fx, fy + 6, 100, COL[i], 0.25 + 0.2 * f.pulse);
    }
    // layer cards riding in on the lanes, then slam
    const slam = E.in3(clamp((bt - 1.2) / 0.11));
    const merged = bt >= 1.31;
    const csz = 1.12;
    for (let i = 0; i < 4; i++) {
      const u = clamp((bt - (0.15 + 0.12 * i)) / 0.62), e = E.out3(u);
      if (u <= 0) continue;
      const fx = lerp(-340, 960 + STACK[i][0] * (1 - slam), e);
      const os = V.smooth(300, 900, fx);
      const fy = laneY(i, fx, p) + (STACK[i][1] * (1 - slam) - (laneY(i, 960, p) - CY5) * 0) * os;
      const cw = 520 * csz, ch = 312 * csz;
      ctx.save(); ctx.translate(fx, fy);
      const wob = (bt < 1.2 ? 0.03 * sin(T * 7 + i * 1.7) * u : 0), sc = 1 + (merged ? 0.1 * Math.exp(-(bt - 1.31) * 9) : 0);
      ctx.rotate(wob); ctx.scale(sc, sc);
      if (u < 1) { ctx.save(); ctx.globalAlpha *= 0.4; glow(ctx, -cw * 0.5, 0, 150, COL[i], 0.8); ctx.restore(); }
      V.rr(ctx, -cw / 2, -ch / 2, cw, ch, 28); ctx.fillStyle = merged ? "rgba(10,16,20,0.45)" : "rgba(10,16,20,0.9)"; ctx.fill();
      if (!merged) { V.rr(ctx, -cw / 2, -ch / 2, cw, ch, 28); ctx.fillStyle = rgba(COL[i], 0.14); ctx.fill(); }
      ctx.drawImage(layerArt(i), -cw / 2, -ch / 2, cw, ch);
      V.rr(ctx, -cw / 2, -ch / 2, cw, ch, 28); ctx.strokeStyle = COL[i]; ctx.lineWidth = 6; ctx.stroke();
      if (!merged) { V.rr(ctx, -cw / 2 + 18, -ch / 2 - 18, 22 + LAYERS[i].length * 17, 34, 17); ctx.fillStyle = COL[i]; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke(); mono(ctx, LAYERS[i], -cw / 2 + 30, -ch / 2 + 6, 22, INK); }
      ctx.restore();
    }
    // impact
    if (bt > 1.2) {
      const a = bt - 1.31; ring(ctx, 960, CY5, a, "#fff", 420, 14, 0.4); ring(ctx, 960, CY5, a - 0.08, COL[1], 330, 8, 0.4);
      if (a > 0 && a < 0.2) { ctx.save(); ctx.globalAlpha *= 1 - a / 0.2; for (let q = 0; q < 14; q++) { const an = q * TAU / 14; line(ctx, 960 + cos(an) * 300, CY5 + sin(an) * 190, 960 + cos(an) * (400 + 120 * a / 0.2), CY5 + sin(an) * (260 + 80 * a / 0.2), COL[q % 4], 8); } ctx.restore(); }
      // rainbow border chase on the merged card
      const cw = 520 * csz, ch = 312 * csz; ctx.save(); ctx.translate(960, CY5); V.rr(ctx, -cw / 2 - 8, -ch / 2 - 8, cw + 16, ch + 16, 34);
      ctx.setLineDash([140, 100]); ctx.lineDashOffset = -T * 420; ctx.strokeStyle = "#fff"; ctx.lineWidth = 6; ctx.globalAlpha *= 0.9; ctx.stroke(); ctx.restore(); ctx.setLineDash([]);
    }
    // minis
    for (let i = 0; i < 4; i++) {
      const u = clamp(bt / 0.5), [fx, fy] = FLANK[i], sx = LX[i], sy = LY[i];
      let x, y, o;
      if (u < 1) { x = lerp(sx, fx, E.inOut2(u)); y = feetToNeck(lerp(sy, fy, E.inOut2(u)) - 3, S5) - 190 * 4 * u * (1 - u); o = { s: S5, armL: 150, armR: 150, legs: "dance", eyes: "wide", rot: (i % 2 ? 1 : -1) * 0.5 * 4 * u * (1 - u) }; }
      else {
        const tl = bt - 0.5, hb = (bt / BEAT) % 1, big = bt > 1.2 && bt < 1.5 ? 1.8 : 1;
        x = fx; y = feetToNeck(fy - 3, S5) - 24 * big * 4 * hb * (1 - hb) * (tl > 0.15 ? 1 : 0);
        o = { s: S5, squash: 0.22 * Math.exp(-tl * 9) * cos(tl * 32), armL: bt > 1.2 ? 150 + 20 * sin(T * 14 + i) : 70 + 40 * sin(T * 6 + i), armR: bt > 1.2 ? 150 - 20 * sin(T * 14 + i) : 70 - 40 * sin(T * 6 + i), eyes: bt > 1.8 ? "happy" : (bt > 1.0 && bt < 1.3 ? "wide" : "focus"), look: [i < 2 ? 1 : -1, 0] };
      }
      mini(ctx, f, i, x, y, o);
    }
    ctx.restore();
    // flash + stamp
    const sa2 = bt - 1.8;
    if (sa2 > 0) {
      ctx.save(); ctx.globalAlpha *= 0.55 * Math.exp(-sa2 * 8); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.restore();
      ring(ctx, 960, CY5, sa2, "#fff", 620, 12, 0.5);
      burst(ctx, 960, 400, sa2, [COL[0], COL[1], COL[2], COL[3], "#fff"], 36, 520, 14, 11);
      const sk = sa2 < 0 ? 0 : E.outBack(clamp(sa2 / 0.28)), sc = lerp(2.6, 1, sk);
      ctx.save(); ctx.translate(960, 380); ctx.rotate(-0.07); ctx.scale(sc, sc); ctx.globalAlpha *= clamp(sa2 / 0.08);
      V.rr(ctx, -270, -62, 540, 124, 62); ctx.fillStyle = "#35f0a4"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke();
      glow(ctx, 0, 0, 340, "#35f0a4", 0.35);
      mono(ctx, "merged ✓", 0, 28, 84, INK, { align: "center" }); ctx.restore();
    }
    // build into the next bar: white-out
    if (bt > 2.2) { ctx.save(); ctx.globalAlpha *= 0.92 * E.in2(clamp((bt - 2.2) / 0.2)); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }

  /* ------------------------------------------------------------------ BAR 6: lyrics land on the rhythm grid */
  const BS6 = S0 + 6 * BAR, GX0 = 120, GX1 = 1800, GROW = 136, GY0 = 250, GH = 118;
  const tx6 = (t) => GX0 + ((t - (BS6 - 0.1)) / 2.6) * (GX1 - GX0);
  const ROWS6 = [0, 1, 2, 3, 0, 1];
  let LINE6 = null;
  function line6() { return LINE6 || (LINE6 = V.lines.find((l) => abs(l.start - BS6) < 0.06)); }
  function bar6(ctx, f, bt, T) {
    const L = line6(); if (!L) return;
    const tNow = f.t;
    // row stripes
    for (let r = 0; r < 4; r++) { V.rr(ctx, GX0 - 28, GY0 + r * GROW - 8, GX1 - GX0 + 56, GH + 16, 24); ctx.fillStyle = rgba(COL[r], 0.08); ctx.fill(); ctx.strokeStyle = rgba(COL[r], 0.22); ctx.lineWidth = 2; ctx.stroke(); }
    mono(ctx, "rhythm grid  ·  100 bpm  ·  4/4", GX0 - 20, 150, 30, "#9fb3b8");
    // grid lines
    const gTop = 204, gBot = GY0 + 3 * GROW + GH + 22;
    for (let n = 0; n <= 8; n++) {
      const t = BS6 + n * 0.3, x = tx6(t), beat = n % 2 === 0, passed = tNow >= t;
      ctx.fillStyle = beat ? (passed ? "rgba(255,255,255,0.40)" : "rgba(255,255,255,0.22)") : "rgba(255,255,255,0.10)"; ctx.fillRect(x - (beat ? 1.5 : 1), gTop + (beat ? 0 : 20), beat ? 3 : 2, gBot - gTop - (beat ? 0 : 20));
      if (beat) { const bi = n / 2, cur = tNow >= t && tNow < t + 0.6; mono(ctx, String(bi + 1), x, 188, cur ? 40 : 30, cur ? "#ffd23f" : "#8ea3a8", { align: "center" }); if (passed) { const age = tNow - t; glow(ctx, x, 186, 60 * Math.exp(-age * 6) + 1, "#ffd23f", 0.7 * Math.exp(-age * 6)); } }
    }
    // equaliser on the floor of the grid
    for (let b = 0; b < 24; b++) { const hgt = 6 + f.spec[b] * 70, x = GX0 + b * ((GX1 - GX0) / 24); ctx.fillStyle = rgba(COL[b % 4], 0.22); ctx.fillRect(x + 6, gBot - 14 - hgt, (GX1 - GX0) / 24 - 12, hgt); }
    // slots, then landed words
    L.words.forEach((w, wi) => {
      const r = ROWS6[wi % 6], x0 = tx6(w.t0), wd = max(150, tx6(w.t1) - x0 - 10), yR = GY0 + r * GROW;
      ctx.save(); V.rr(ctx, x0, yR, wd, GH, 24); ctx.setLineDash([14, 10]); ctx.strokeStyle = rgba(COL[r], 0.55); ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
    });
    L.words.forEach((w, wi) => {
      const r = ROWS6[wi % 6], x0 = tx6(w.t0), wd = max(150, tx6(w.t1) - x0 - 10), yR = GY0 + r * GROW;
      const tl = tNow - w.t0, u = clamp((tNow - (w.t0 - 0.2)) / 0.2);
      if (u <= 0) return;
      let y, sq = 0;
      if (tl < 0) { y = lerp(-170, yR, E.in2(u)); sq = -0.2 * u; }
      else { y = yR; sq = 0.24 * Math.exp(-tl * 13) * cos(tl * 40); }
      const cur = tNow >= w.t0 && tNow < w.t1 + 0.05, cx = x0 + wd / 2, cy = y + GH / 2;
      // light beam trail while falling
      if (tl < 0) { ctx.save(); ctx.globalAlpha *= 0.5 * u; ctx.fillStyle = V.vgrad(ctx, 0, y, rgba(COL[r], 0), rgba(COL[r], 0.8)); ctx.fillRect(x0 + wd * 0.3, 0, wd * 0.4, y); ctx.restore(); }
      glow(ctx, cx, cy, wd * 0.8 + 40, COL[r], cur ? 0.55 : 0.18);
      ctx.save(); ctx.translate(cx, y + GH); ctx.scale(1 + sq, 1 - sq); ctx.translate(-cx, -(y + GH));
      V.rr(ctx, x0 + 6, y + 10, wd, GH, 24); ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fill();
      V.rr(ctx, x0, y, wd, GH, 24); ctx.fillStyle = V.vgrad(ctx, y, y + GH, V.shade(COL[r], 0.25), COL[r], 0); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
      // letters pop in staggered
      const txtW = (() => { ctx.font = `900 92px ${SANS}`; return ctx.measureText(w.w).width; })();
      const fs = min(92, 92 * (wd - 34) / txtW);
      ctx.font = `900 ${fs}px ${SANS}`; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
      let lx = cx - ctx.measureText(w.w).width / 2;
      for (let c = 0; c < w.w.length; c++) {
        const ch = w.w[c], cwid = ctx.measureText(ch).width, lt = tl - 0.035 * c, pk = lt < 0 ? 0 : (E.outBack(clamp(lt / 0.22)));
        if (pk > 0) { ctx.save(); ctx.translate(lx + cwid / 2, y + GH / 2 + fs * 0.34); ctx.scale(0.3 + 0.7 * pk + (lt < 0.12 ? 0.35 * (1 - lt / 0.12) : 0), 0.3 + 0.7 * pk); ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.fillText(ch, 0, 0); ctx.restore(); }
        lx += cwid;
      }
      ctx.restore();
      if (tl >= 0) { ring(ctx, cx, yR + GH, tl, "#fff", wd * 0.5 + 40, 8, 0.4); burst(ctx, cx, yR + GH, tl, [COL[r], "#fff"], 10, 120, 9, wi * 3); }
    });
    // playhead
    const px = tx6(tNow);
    if (px > GX0 - 40 && px < GX1 + 40) {
      ctx.save(); const gr = ctx.createLinearGradient(px - 150, 0, px, 0); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(255,255,255,0.13)"); ctx.fillStyle = gr; ctx.fillRect(px - 150, gTop, 150, gBot - gTop);
      ctx.fillStyle = "#fff"; ctx.fillRect(px - 2.5, gTop - 8, 5, gBot - gTop + 16); glow(ctx, px, gTop + (gBot - gTop) / 2, 260, "#fff", 0.16); ctx.restore();
      ctx.beginPath(); ctx.moveTo(px - 14, gTop - 20); ctx.lineTo(px + 14, gTop - 20); ctx.lineTo(px, gTop); ctx.closePath(); ctx.fillStyle = "#fff"; ctx.fill();
    }
    // minis hop when a word of their colour lands
    for (let i = 0; i < 4; i++) {
      let hop = 0, age = 9;
      L.words.forEach((w, wi) => { if (ROWS6[wi % 6] === i) { const a = tNow - w.t0; if (a >= 0 && a < 0.5) { age = a; hop = 70 * 4 * (a / 0.5) * (1 - a / 0.5); } } });
      const x = 420 + i * 360, hb = (T / BEAT) % 1;
      shadow(ctx, x, 944, 46 - hop * 0.2, 0.35);
      mini(ctx, f, i, x, feetToNeck(938, 0.33) - hop - 6 * 4 * hb * (1 - hb), { s: 0.33, armL: hop > 0 ? 150 : 50, armR: hop > 0 ? 150 : 50 + 10 * sin(T * 4 + i), eyes: age < 0.5 ? "happy" : "cursor", squash: age < 0.5 ? 0 : 0 });
    }
    // white-out from the merge fades away
    if (bt < 0.32) { ctx.save(); ctx.globalAlpha *= 0.92 * (1 - E.out2(bt / 0.32)); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }

  /* ------------------------------------------------------------------ BAR 7: code letters, re-merge, riser */
  const CODE = [
    [["for ", "k"], ["line ", "i"], ["in ", "k"], ["lyrics", "i"], [":", "d"]],
    [["    ", ""], ["for ", "k"], ["letter ", "i"], ["in ", "k"], ["line", "i"], [":", "d"]],
    [["        ", ""], ["pop", "f"], ["(", "d"], ["letter", "i"], [", ", "d"], ["on", "o"], ["=", "d"], ["beat", "o"], [")", "d"]],
    [["frames ", "i"], ["= ", "d"], ["render", "f"], ["(", "d"], ["everything", "i"], [")", "d"]],
    [["merge", "f"], ["(", "d"], ["agents", "i"], [")", "d"], ["  # back to Pix", "c"]],
  ];
  const TOKC = { k: "#ff7ac8", i: "#e9f1f3", d: "#8da0a6", f: "#27e1ff", o: "#ff9f1c", c: "#5f747a", "": "#fff" };
  const CODEC = (() => { const out = []; let n = 0; CODE.forEach((ln, li) => { let col = 0; ln.forEach(([s, k]) => { for (const ch of s) { out.push({ ch, k, li, col, n: ch === " " ? -1 : n }); if (ch !== " ") n++; col++; } }); }); return out; })();
  const NCH = CODEC.filter((c) => c.n >= 0).length;
  const CWIN = { x: 90, y: 190, w: 1130, h: 600 }, MINIX = 1310, MINIY = [300, 470, 640, 810], S7 = 0.31; // feet of the minis on the right of the window
  const PIXP = { x: 1650, y: 600 };
  function bar7(ctx, f, bt, T) {
    // code window
    const wk = pop(bt, 0, 0.45);
    ctx.save(); ctx.translate(CWIN.x + CWIN.w / 2, CWIN.y + CWIN.h / 2); ctx.scale(wk, wk); ctx.translate(-CWIN.x - CWIN.w / 2, -CWIN.y - CWIN.h / 2);
    V.rr(ctx, CWIN.x, CWIN.y, CWIN.w, CWIN.h, 26); ctx.fillStyle = "rgba(8,13,16,0.92)"; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); V.rr(ctx, CWIN.x, CWIN.y, CWIN.w, 56, 26); ctx.clip(); ctx.fillStyle = "#1b2a2e"; ctx.fillRect(CWIN.x, CWIN.y, CWIN.w, 56); ctx.restore();
    for (let d = 0; d < 3; d++) { circle(ctx, CWIN.x + 38 + d * 30, CWIN.y + 28, 9); ctx.fillStyle = ["#ff5f57", "#febc2e", "#28c840"][d]; ctx.fill(); }
    mono(ctx, "video.py", CWIN.x + CWIN.w / 2, CWIN.y + 36, 24, "#9fb3b8", { align: "center" });
    ctx.restore();
    // code letters stream in from the minis
    ctx.save(); ctx.font = `700 40px ${MONO}`; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    const cwid = ctx.measureText("M").width, lh = 66, cx0 = CWIN.x + 100, cy0 = CWIN.y + 150;
    let lastX = cx0, lastY = cy0, typed = 0;
    for (const c of CODEC) {
      const tx = cx0 + c.col * cwid, ty = cy0 + c.li * lh;
      if (c.n < 0) continue;
      const ta = 0.2 + c.n * 0.0085, u = (bt - (ta - 0.3)) / 0.3;
      if (u <= 0) continue;
      const src = c.n % 4, sx = MINIX - 30, sy = MINIY[src] - 90;
      if (u < 1) {
        const e = E.out2(u), mx = (sx + tx) / 2, my = min(sy, ty) - 110 * (0.4 + rnd(c.n, 2)), ox = lerp(lerp(sx, mx, e), lerp(mx, tx, e), e), oy = lerp(lerp(sy, my, e), lerp(my, ty, e), e);
        ctx.fillStyle = COL[src]; ctx.save(); ctx.translate(ox, oy); ctx.rotate((1 - e) * (rnd(c.n, 3) - 0.5) * 3); ctx.scale(1.2, 1.2); ctx.fillText(c.ch, 0, 0); ctx.restore();
      } else {
        const a = bt - ta, pk = a < 0.16 ? 1 + 0.55 * (1 - a / 0.16) : 1;
        ctx.save(); ctx.translate(tx + cwid / 2, ty - 12); ctx.scale(pk, pk); ctx.fillStyle = a < 0.1 ? "#ffffff" : TOKC[c.k]; ctx.fillText(c.ch, -cwid / 2, 12); ctx.restore();
        if (c.n >= typed) { typed = c.n + 1; lastX = tx + cwid; lastY = ty; }
      }
    }
    // line numbers + cursor
    for (let li = 0; li < CODE.length; li++) mono(ctx, String(li + 1), CWIN.x + 54, cy0 + li * lh, 28, "#4a5f66", { align: "right" });
    if (V.blink(f.t, 2.2)) { ctx.fillStyle = "#35f0a4"; ctx.fillRect(lastX + 2, lastY - 34, cwid * 0.8, 44); }
    ctx.restore();
    // which minis are still there
    const MT = [1.2, 1.4, 1.6, 1.8], FL = 0.34;
    for (let i = 0; i < 4; i++) {
      const tm = MT[i], baseY = feetToNeck(MINIY[i], S7);
      let x = MINIX, y = baseY, o = { armL: 40 + 50 * sin(f.t * 16 + i * 2), armR: 40 - 50 * sin(f.t * 16 + i * 2), eyes: "focus", look: [-0.9, 0], flip: -1 }, s = S7;
      const mk = pop(bt, 0.0 + i * 0.07, 0.35);
      if (bt >= tm) {
        const u = clamp((bt - tm) / FL), e = E.inOut2(u);
        x = lerp(MINIX, PIXP.x, e); y = lerp(baseY, PIXP.y + 30, e) - 200 * 4 * u * (1 - u); s = lerp(S7, 0.08, E.in2(u));
        o = { armL: 150, armR: 150, legs: "dance", eyes: "wide", flip: -1, rot: -TAU * e };
        if (u >= 1) continue;
      }
      shadow(ctx, MINIX, MINIY[i] + 8, 44, 0.35 * (bt < tm ? 1 : 0));
      if (mk > 0.01) mini(ctx, f, i, x, y, Object.assign({ s: s * mk }, o));
    }
    // Pix, absorbing the minis
    let absorbed = 0; for (let i = 0; i < 4; i++) if (bt >= MT[i] + FL) absorbed++;
    let hit = 0, hitI = 0; for (let i = 0; i < 4; i++) { const a = bt - (MT[i] + FL); if (a >= 0 && a < 0.4) { hit = Math.exp(-a * 9); hitI = i; } }
    const sleepy = clamp((bt - 2.0) / 0.3);
    const pk = pop(bt, 0.1, 0.5), phop = abs(sin(PI * (T / BEAT))) * (absorbed < 4 ? 14 : 5);
    shadow(ctx, PIXP.x, 805, 130, 0.4);
    // glow of the merged colours
    glow(ctx, PIXP.x, PIXP.y + 60, 330, absorbed ? COL[hitI] : "#8b5cf6", 0.22 + 0.3 * hit);
    const po = { x: PIXP.x, y: PIXP.y - phop, s: 0.95 * pk, t: f.t, hover: false, mouth: f.a.vox * 1.4 * (1 - sleepy), eyes: sleepy > 0.5 ? "sleep" : (hit > 0.3 ? "happy" : "cursor"), armL: 60 + 90 * (absorbed >= 4 ? 1 : 0.4) + 10 * sin(T * 6), armR: 60 + 90 * (absorbed >= 4 ? 1 : 0.4) - 10 * sin(T * 6), squash: -0.1 * hit, look: [-0.7, 0] };
    V.Pix.draw(ctx, po);
    if (absorbed > 0) { ctx.save(); ctx.translate(PIXP.x, PIXP.y + 20); ctx.lineWidth = 12; ctx.lineCap = "round"; for (let j = 0; j < absorbed; j++) { ctx.beginPath(); ctx.arc(0, 0, 250, T * 1.3 + j * (TAU / 4), T * 1.3 + j * (TAU / 4) + 1.2); ctx.strokeStyle = COL[j]; ctx.stroke(); } ctx.restore(); }
    for (let i = 0; i < 4; i++) { const a = bt - (MT[i] + FL); if (a >= 0) { ring(ctx, PIXP.x, PIXP.y + 30, a, COL[i], 300, 12, 0.5); burst(ctx, PIXP.x, PIXP.y + 30, a, [COL[i], "#fff"], 12, 170, 10, 20 + i); } }
    // counter
    mono(ctx, "subagents: " + (4 - absorbed), PIXP.x, 220, 44, absorbed >= 4 ? "#35f0a4" : "#e6f3f5", { align: "center" });
    // riser: streaks accelerate upward, everything melts to calm purple
    const rs = clamp((bt - 1.55) / 0.85);
    if (rs > 0) {
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 46; i++) {
        const x = rnd(i, 1) * W, spd = 500 + 1800 * rnd(i, 2), len = 40 + 260 * rs * rnd(i, 3), y = H + 100 - (rs * rs * 2.2 + rs * 0.6) * spd * 0.9 - rnd(i, 4) * 300;
        ctx.globalAlpha = 0.55 * (1 - rs * 0.4) * clamp(rs * 4); ctx.fillStyle = COL[i % 4]; ctx.fillRect(x, y, 4, len);
      }
      ctx.restore();
      ctx.save(); ctx.globalAlpha = E.in2(V.smooth(1.5, 2.3, bt)) * 0.95; ctx.fillStyle = V.vgrad(ctx, 0, H, "#1a0b3a", "#33104f"); ctx.fillRect(0, 0, W, H); ctx.restore();
      // Pix stays, calm, over the purple
      if (sleepy > 0) { ctx.save(); ctx.globalAlpha *= E.in2(V.smooth(1.5, 2.3, bt)); V.Pix.draw(ctx, Object.assign({}, po, { s: 0.95 })); ctx.restore(); }
    }
  }
  const BARS = [bar0, bar1, bar2, bar3, bar4, bar5, bar6, bar7];

  /* ------------------------------------------------------------------ scene */
  function drawBar(ctx, f, k, bt, T) {
    ctx.save();
    BARS[k](ctx, f, bt, T);
    ctx.restore();
  }

  V.register("verse3", {
    ownLyrics: true,
    transition: "pixels",
    draw(ctx, f) {
      const T = f.t - S0;
      const k = clamp(Math.floor(T / BAR), 0, 7);
      const bt = T - k * BAR;
      background(ctx, f, T);
      const fadeOut = k > 0 && bt < 0.14;
      if (fadeOut) {
        const u = bt / 0.14;
        ctx.save(); ctx.translate(W / 2, H / 2); const sc = 1 - 0.05 * E.out2(u); ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2);
        ctx.globalAlpha *= 1 - E.out2(u);
        drawBar(ctx, f, k - 1, bt + BAR, T);
        ctx.restore();
      }
      {
        const u = clamp(bt / 0.28);
        ctx.save();
        if (k > 0) { const sc = 1 + 0.06 * (1 - E.out3(u)); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2); ctx.globalAlpha *= min(1, u * 6); }
        drawBar(ctx, f, k, max(bt, 0), max(T, 0));
        ctx.restore();
      }
      ctx.save(); if (k === 7) ctx.globalAlpha *= 1 - E.in2(V.smooth(1.5, 2.2, bt));
      hud(ctx, f, T, k, bt); ctx.restore();
      pip(ctx, f, T, k, bt);
      if (k !== 6) V.caption(ctx, f, { y: 972 });
    },
  });
})();
