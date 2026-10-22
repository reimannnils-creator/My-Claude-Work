/* Chorus scene: "Think it, plan it, let it run" (chorus1 / chorus2 / chorus3).
 *
 * One scene registered for the three hook sections. Everything is a pure function of the time (no state, no random).
 * A chorus is 8 bars of 2.4 s, one lyric line per bar; the backdrop changes every 2 bars:
 *   bars 0-1  stage: spotlights + ring equaliser   (thought bubble -> blueprint -> launch, token rain)
 *   bars 2-3  studio: monitor wall                 (timeline plays itself + empty chair + crossed-out hand, plan board + checklist)
 *   bars 4-5  night sky: neural network            (train of thought on neural rails, prompt -> dream cloud)
 *   bars 6-7  finale: sunburst                     (giant ENTER key, PLAY button / SING mic + final pose)
 * chorus1 moderate; chorus2 bigger (shades, mirrored layout, speakers, camcorders, 2nd ring, faster camera);
 * chorus3 maximal (key change flash + badge, hue-shifted palette, cape + crown, fireworks, rotating beams, rainbow EQ,
 * confetti storm, disco ball, camera orbit/zoom pulses).
 * Bar boundaries 2, 4 and 6 use a world-to-world camera whip (left / up / zoom-through).
 */
(function () {
  "use strict";
  const V = window.V;
  const clamp = V.clamp, lerp = V.lerp, E = V.ease;
  const TAU = Math.PI * 2, PI = Math.PI, INK = "#12163a", W = 1920, H = 1080;
  const sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor;
  const FONT = "Inter, 'Liberation Sans', sans-serif", MONO = V.MONO;
  const rnd = V.rand;
  const BAR = 2.4, BEAT = 0.6;

  const COL = {
    cream: "#fff4e0", hot: "#ff3ea5", pink: "#ff7ac8", sun: "#ffd23f", aqua: "#27e1ff", ora: "#ff9f1c", lime: "#9dff3c",
    vio: "#8b5cf6", blue: "#3b82ff", mint: "#35f0a4", red: "#ff4d6d", lilac: "#e9e6ff", steel: "#cfd3ff", navy: "#10153a",
  };
  // backdrop [top, bottom] per chorus (1..3) and group (stage, studio, night, finale); chorus3 is hue-shifted warmer / brighter
  const BGS = [
    [["#2a0a5e", "#7a1fa2"], ["#0e1450", "#2a3fa8"], ["#0f0f3d", "#4d1a80"], ["#4a0f6e", "#e0338f"]],
    [["#2a0a5e", "#a31f86"], ["#0a1a4a", "#1d7ab0"], ["#0c0a38", "#6a1a8a"], ["#6a1070", "#ff7a2a"]],
    [["#1c0a78", "#e0287e"], ["#10206a", "#2aa8e0"], ["#16084a", "#8a2ab8"], ["#8a1478", "#ffb020"]],
  ];

  /* ------------------------------------------------------------------ small helpers */
  function hsl2hex(h, s, l) {
    s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * min(l, 1 - l);
    const f = (n) => l - a * max(-1, min(k(n) - 3, min(9 - k(n), 1)));
    return "#" + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
  }
  const RB = Array.from({ length: 36 }, (_, i) => hsl2hex(i * 10, 100, 60));
  const rb = (x) => RB[((floor(x) % 36) + 36) % 36];
  const RING = [COL.hot, COL.ora, COL.sun, COL.lime, COL.aqua, COL.blue, COL.vio, COL.pink];

  function fillStroke(ctx, fill, lw) { ctx.fillStyle = fill; ctx.fill(); if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); } }
  function rrect(ctx, x, y, w, h, r, fill, lw = 6) { V.rr(ctx, x, y, w, h, r); fillStroke(ctx, fill, lw); }
  function rrp(ctx, x, y, w, h, r) { // rounded rect sub-path (no beginPath, so it can join other sub-paths)
    r = min(r, w / 2, h / 2); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function circ(ctx, x, y, r, fill, lw = 6) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fillStroke(ctx, fill, lw); }
  function star4(ctx, x, y, r, rot = 0) { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = rot + i * PI / 4, rr = i % 2 ? r * 0.3 : r; ctx.lineTo(x + cos(a) * rr, y + sin(a) * rr); } ctx.closePath(); }
  function star5(ctx, x, y, r, rot = -PI / 2) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = rot + i * PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + cos(a) * rr, y + sin(a) * rr); } ctx.closePath(); }
  function line(ctx, x0, y0, x1, y1, col, lw) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.stroke(); }
  function cloud(ctx, cs, fill, ow) { // union of circles [x,y,r] with a thick ink outline
    ctx.beginPath(); for (const c of cs) { ctx.moveTo(c[0] + c[2], c[1]); ctx.arc(c[0], c[1], c[2], 0, TAU); }
    ctx.strokeStyle = INK; ctx.lineWidth = ow * 2; ctx.lineJoin = "round"; ctx.stroke(); ctx.fillStyle = fill; ctx.fill();
  }
  function gl(ctx, x, y, r, col, a) { // V.glow with nearest-neighbour sampling: 3-10x cheaper than the smoothed sprite, identical look for soft gradients
    const s = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; V.glow(ctx, x, y, r, col, a); ctx.imageSmoothingEnabled = s;
  }
  const bigGlow = gl;
  const ob = (k) => E.outBack(clamp(k)), oe = (k) => E.outElastic(clamp(k)), o3 = (k) => E.out3(clamp(k)), i2 = (k) => E.in2(clamp(k)), io = (k) => E.inOut3(clamp(k));
  const pop = (t, t0, d = 0.35) => ob((t - t0) / d); // 0..1 pop-in value with overshoot
  const ramp = (x, a, b) => clamp((x - a) / (b - a));

  /* ------------------------------------------------------------------ frame setup */
  function mkC(f, bar, bs) {
    const nm = f.sec.name, lvl = nm === "chorus1" ? 0 : nm === "chorus2" ? 1 : 2;
    if (bar == null) { const st = max(0, f.sec.t); bar = clamp(floor(st / BAR), 0, 7); bs = st - bar * BAR; }
    return {
      f, t: f.t, lvl, bar, bs, bt: bs / BAR, st: bar * BAR + bs, grp: bar >> 1, mir: lvl === 1,
      X: lvl === 1 ? (x) => W - x : (x) => x, sx: lvl === 1 ? -1 : 1,
    };
  }

  /* ------------------------------------------------------------------ cached art */
  const MON = []; // studio monitor wall layout (shared by the cache and the dancing wall lights)
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) MON.push({ x: -230 + c * 312 + (r % 2) * 150, y: -30 + r * 202, w: 300, h: 190, k: rnd(r * 9 + c, 3), r, c });
  function bgImage(lvl, grp) {
    return V.cache(`chbg_${lvl}_${grp}`, 1120, 660, (g) => {
      g.scale(0.5, 0.5); g.translate(160, 120);
      const [c0, c1] = BGS[lvl][grp];
      g.fillStyle = V.vgrad(g, -120, 1200, c0, c1); g.fillRect(-160, -120, 2240, 1320);
      if (grp === 0) { // stage: back wall led strips + bokeh
        for (let i = 0; i < 26; i++) { const x = 40 + i * 74, h = 120 + rnd(i, 1) * 300; g.fillStyle = `rgba(255,255,255,${0.025 + 0.03 * rnd(i, 2)})`; g.fillRect(x, 640 - h, 30, h); }
        for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${0.04 + 0.08 * rnd(i, 4)})`; g.beginPath(); g.arc(rnd(i, 5) * 2000 - 40, rnd(i, 6) * 700 + 50, 6 + rnd(i, 7) * 26, 0, TAU); g.fill(); }
      } else if (grp === 1) { // studio: monitor wall
        for (const m of MON) {
          g.fillStyle = "rgba(6,10,40,0.55)"; V.rr(g, m.x, m.y, m.w, m.h, 14); g.fill();
          g.strokeStyle = "rgba(255,255,255,0.10)"; g.lineWidth = 3; g.stroke();
          for (let j = 0; j < 4; j++) { g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(m.x + 22, m.y + 34 + j * 30, (m.w - 60) * (0.3 + 0.6 * rnd(m.r * 99 + m.c * 7 + j, 9)), 8); }
        }
      } else if (grp === 2) { // night: stars + hills
        for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + 0.55 * rnd(i, 11)})`; const r = 1.2 + rnd(i, 12) * 3; g.fillRect(rnd(i, 13) * 2200 - 140, rnd(i, 14) * 760 - 60, r, r); }
        for (let L = 0; L < 2; L++) {
          g.fillStyle = L ? "rgba(14,8,50,0.85)" : "rgba(40,16,90,0.7)"; g.beginPath(); g.moveTo(-160, 1200);
          for (let x = -160; x <= 2080; x += 40) g.lineTo(x, 760 + L * 90 - 90 * Math.abs(V.noise(x / 360 + L * 5, 3 + L)) - 40 * V.noise(x / 120, 8 + L));
          g.lineTo(2080, 1200); g.closePath(); g.fill();
        }
      } else { // finale: horizon glow
        const gr = g.createRadialGradient(960, 600, 20, 960, 600, 1100); gr.addColorStop(0, "rgba(255,255,255,0.35)"); gr.addColorStop(0.4, "rgba(255,255,255,0.05)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.fillRect(-160, -120, 2240, 1320);
      }
    });
  }
  const chipCols = [COL.hot, COL.sun, COL.aqua, COL.lime, COL.ora, COL.pink, "#b79bff", COL.mint];
  const TOK = ["the", "ing", "un", " a", "Pix", "0x", "fn", "<eos>", "think", "plan", "run", "tok", "{", "}", "1337", "and", "play", "beat", "glow", "sing", "ed", "\"", "model", "git", "if", "=>", "scene", "frame"];
  function chipSprite(k) {
    return V.cache("chchip_" + k, 200, 88, (g, w, h) => {
      const txt = TOK[k % TOK.length];
      g.lineJoin = "round"; V.rr(g, 8, 8, w - 16, h - 16, 24); g.fillStyle = chipCols[k % chipCols.length]; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
      g.fillStyle = "rgba(255,255,255,0.42)"; V.rr(g, 20, 16, w - 40, 14, 7); g.fill();
      g.font = `800 36px ${MONO}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = INK; g.fillText(txt, w / 2, h / 2 + 5);
    });
  }
  function railsImage() { // static rails (sleepers + steel) of the neural network, cached
    return V.cache("chrails", 2100, 460, (g) => {
      g.translate(100, -600); g.lineCap = "round"; g.lineJoin = "round";
      const L = RLEN[RLEN.length - 1];
      for (let s = 0; s < L; s += 46) { const p = railPose(s), nx = -sin(p.a), ny = cos(p.a); line(g, p.x + nx * 2, p.y + ny * 2, p.x + nx * 36, p.y + ny * 36, INK, 20); line(g, p.x + nx * 4, p.y + ny * 4, p.x + nx * 34, p.y + ny * 34, "#6a4fd8", 10); }
      g.beginPath(); g.moveTo(RAIL[0][0], RAIL[0][1]); for (let i = 1; i < RAIL.length; i++) g.lineTo(RAIL[i][0], RAIL[i][1]);
      g.strokeStyle = INK; g.lineWidth = 24; g.stroke(); g.strokeStyle = COL.steel; g.lineWidth = 12; g.stroke();
    });
  }

  /* ------------------------------------------------------------------ audio reactive helpers */
  function eqv(f, i, n, ph = 0) {
    const h = n >> 1, k = i < h ? i : n - 1 - i, bi = 1 + floor((k / h) * 20), s = f.spec[bi] || 0;
    const raw = clamp((s - 0.3) / 0.7), mod = 0.62 + 0.38 * sin(f.t * 7 + k * 0.9 + ph);
    return clamp(0.1 + raw * raw * 0.8 * mod + 0.3 * f.kick * (1 - k / h));
  }

  /* ------------------------------------------------------------------ camera */
  function camera(ctx, f, C) {
    const t = f.t, L = C.lvl, bar = C.bar, bt = C.bt, bs = C.bs;
    let zoom = 1, rot = 0, dx = 0, dy = 0;
    const ent = Math.exp(-max(0, C.st - 0.1) * 3.4);
    zoom += ent * (0.08 + 0.05 * L);
    if (L === 0) {
      zoom += (bar % 2 ? 0.035 * (1 - bt) : 0.035 * bt) + 0.006 * f.pulse;
      rot += 0.006 * sin(t * 0.9 + bar);
      dx += 14 * sin(t * 0.7 + bar * 2);
    } else if (L === 1) {
      zoom += 0.03 * sin(bt * PI) + 0.012 * f.pulse + 0.01 * f.kick;
      rot += 0.022 * sin(t * 1.6 + bar) + 0.05 * (bar % 2 ? 1 : -1) * Math.exp(-bs * 8);
      dx += 26 * sin(t * 1.3 + bar * 2) + 10 * (rnd(f.kickN, 3) - 0.5) * 2 * f.kick;
      dy += 16 * sin(t * 1.9) + 8 * (rnd(f.kickN, 4) - 0.5) * 2 * f.kick;
    } else {
      zoom += 0.025 * f.pulse + 0.03 * f.kick + 0.03 * sin(bt * PI) + (bar === 7 ? 0.05 * bt : 0);
      rot += 0.05 * sin(t * 0.8) + 0.07 * (bar % 2 ? 1 : -1) * Math.exp(-bs * 6) + (bar === 6 ? 0.03 * sin(bt * TAU) : 0);
      dx += 34 * sin(t * 1.1) + 12 * (rnd(f.kickN, 3) - 0.5) * 2 * f.kick;
      dy += 22 * sin(t * 1.7 + 1) + 10 * (rnd(f.kickN, 4) - 0.5) * 2 * f.kick;
    }
    if (bar === 7) zoom += (0.015 + 0.015 * L) * ramp(bs, 1.8, 2.4);
    ctx.translate(W / 2 + dx, H / 2 + dy); ctx.rotate(rot); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -H / 2);
  }

  /* ------------------------------------------------------------------ backdrops (dynamic parts) */
  function synthFloor(ctx, f, C, hz, colA, colB, speed) {
    ctx.save();
    ctx.fillStyle = "rgba(8,4,40,0.38)"; ctx.fillRect(-200, hz, W + 400, H + 200 - hz);
    ctx.lineWidth = 3; ctx.globalAlpha = 0.5;
    ctx.strokeStyle = colA; ctx.beginPath();
    for (let i = -16; i <= 16; i++) { ctx.moveTo(W / 2 + i * 22, hz); ctx.lineTo(W / 2 + i * 340, H + 100); }
    ctx.stroke();
    ctx.strokeStyle = colB; ctx.beginPath();
    const ph = V.fract(f.beat * 0.5 * speed);
    for (let k = 0; k < 9; k++) { const z = (k + ph) / 9, y = hz + (H + 100 - hz) * z * z; ctx.moveTo(-200, y); ctx.lineTo(W + 200, y); }
    ctx.stroke();
    ctx.restore();
  }
  function beam(ctx, x, y, ang, len, wid, col, a) { // light cone: 3 stacked flat translucent trapezoids (a gradient fill is 7x slower)
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = V.rgba(col, a * 0.38);
    for (let k = 0; k < 3; k++) { const l = len * (1 - k * 0.3), w = 18 + (wid - 18) * (l / len); ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.lineTo(w / 2, l); ctx.lineTo(-w / 2, l); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function truss(ctx, f, C, n, cols) {
    ctx.save();
    const t = f.t, lv = C.lvl;
    rrect(ctx, -60, -26, W + 120, 56, 10, "#1b1f55", 6);
    for (let i = 0; i < n; i++) {
      const x = (W / (n + 1)) * (i + 1), col = cols[i % cols.length];
      const sway = sin(t * (0.8 + lv * 0.5) + i * 1.7) * (0.22 + 0.1 * lv) + (i - (n - 1) / 2) * -0.07;
      const ang = lv === 2 ? sin(t * (i % 2 ? 0.9 : -0.9) * 0.9 + i * 1.3) * 0.8 : sway;
      beam(ctx, x, 30, ang, 1000, 300 + 60 * lv, col, 0.6 + 0.4 * f.pulse);
      ctx.save(); ctx.translate(x, 28); ctx.rotate(ang);
      rrect(ctx, -22, -4, 44, 40, 8, "#2b2f78", 5); circ(ctx, 0, 36, 20, "#fff4e0", 5); ctx.restore();
      gl(ctx, x - sin(ang) * 40, 30 + cos(ang) * 40, 80, col, 0.7);
    }
    ctx.restore();
  }
  function ringEq(ctx, f, C, cx, cy, r0, len, n, rainbow, lw, dir = 1) {
    const t = f.t;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * (rainbow ? 0.3 : 0.12) * dir); ctx.lineCap = "round";
    const pts = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, v = eqv(f, i, n, dir), l = 16 + len * v; pts.push([cos(a), sin(a), l]); }
    ctx.strokeStyle = INK; ctx.lineWidth = lw + 10; ctx.beginPath();
    for (const p of pts) { ctx.moveTo(p[0] * r0, p[1] * r0); ctx.lineTo(p[0] * (r0 + p[2]), p[1] * (r0 + p[2])); }
    ctx.stroke();
    ctx.lineWidth = lw;
    for (let i = 0; i < n; i++) {
      const p = pts[i]; ctx.strokeStyle = rainbow ? rb(i / n * 36 + t * 24) : RING[floor((i / n) * RING.length)];
      ctx.beginPath(); ctx.moveTo(p[0] * r0, p[1] * r0); ctx.lineTo(p[0] * (r0 + p[2]), p[1] * (r0 + p[2])); ctx.stroke();
    }
    ctx.restore();
  }
  function barEq(ctx, f, C, y, n, wid, maxH, rainbow) {
    const bw = wid / n;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const v = eqv(f, i, n, 1.3), h = 14 + maxH * v, x = 60 + i * bw + bw * 0.1;
      const col = rainbow ? rb(i / n * 36 + f.t * 30) : RING[floor((i / n) * RING.length)];
      V.rr(ctx, x, y - h, bw * 0.8, h, 6); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    }
    ctx.restore();
  }
  function sunburst(ctx, f, C, cx, cy, n, a) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.t * 0.12 * (1 + C.lvl * 0.5)); ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath();
    const R = 1700;
    for (let i = 0; i < n; i++) { const a0 = (i / n) * TAU, a1 = a0 + (TAU / n) * 0.5; ctx.moveTo(0, 0); ctx.lineTo(cos(a0) * R, sin(a0) * R); ctx.lineTo(cos(a1) * R, sin(a1) * R); ctx.closePath(); }
    ctx.fill(); ctx.restore();
  }
  function sparkles(ctx, f, C, n, seed, area) {
    const t = f.t;
    for (let i = 0; i < n; i++) {
      const per = 1.2 + rnd(i, seed) * 1.6, ph = ((t + rnd(i, seed + 1) * per) % per) / per;
      const x = area[0] + rnd(i, seed + 2) * area[2], y = area[1] + rnd(i, seed + 3) * area[3] - ph * 40;
      const r = (6 + rnd(i, seed + 4) * 14) * sin(ph * PI);
      if (r < 1) continue;
      ctx.fillStyle = i % 3 ? "#fff4e0" : [COL.sun, COL.aqua, COL.pink][i % 3];
      star4(ctx, x, y, r, t * 0.5 + i); ctx.fill();
    }
  }
  const NN_X = [160, 560, 960, 1360, 1760], NN_N = [5, 6, 5, 6, 5], NN = [];
  NN_X.forEach((x, l) => { for (let i = 0; i < NN_N[l]; i++) NN.push({ x: x + (rnd(l * 9 + i, 5) - 0.5) * 60, y: 340 + (i + 0.5) * (440 / NN_N[l]) + (rnd(l * 9 + i, 6) - 0.5) * 40, l }); });
  function neuralNet(ctx, f, C) { // faint neural network behind the scene (night backdrop), signals travel along the edges
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(120,220,255,0.16)"; ctx.beginPath();
    for (const a of NN) for (const b of NN) if (b.l === a.l + 1) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    ctx.stroke();
    for (const n of NN) { ctx.beginPath(); ctx.arc(n.x, n.y, 15, 0, TAU); ctx.fillStyle = "rgba(20,12,70,0.7)"; ctx.fill(); ctx.strokeStyle = "rgba(120,220,255,0.55)"; ctx.lineWidth = 3; ctx.stroke(); }
    for (let j = 0; j < 14; j++) {
      const per = 2.4, ph = ((f.t + rnd(j, 15) * per) % per) / per * 4, l = min(3, floor(ph)), fr = ph - l;
      const la = NN.filter((n) => n.l === l), lb = NN.filter((n) => n.l === l + 1), a = la[floor(rnd(j * 7 + l, 16) * la.length)], b = lb[floor(rnd(j * 7 + l, 17) * lb.length)];
      gl(ctx, lerp(a.x, b.x, fr), lerp(a.y, b.y, fr), 34, j % 3 ? COL.aqua : COL.hot, 0.9);
    }
    ctx.restore();
  }
  function wallLights(ctx, f, C) { // dancing monitor wall of the studio
    const lv = C.lvl, cols = [COL.aqua, COL.hot, COL.sun, COL.lime];
    for (const m of MON) {
      const ph = f.beat * 0.5 + m.c * 0.35 + m.r * 0.6, k = 0.5 + 0.5 * sin(ph * PI), on = m.k > 0.35 || lv > 0;
      if (!on) continue;
      ctx.fillStyle = V.rgba(cols[(m.r + m.c) % 4], (0.06 + 0.2 * k * k) * (0.6 + 0.4 * f.pulse)); V.rr(ctx, m.x + 8, m.y + 8, m.w - 16, m.h - 16, 8); ctx.fill();
    }
  }
  function confettiBurst(ctx, f, C, t0, n, ox, oy, spread, speed, seed, life = 3.2, dirA = -PI / 2) {
    const tt = f.t - t0; if (tt < 0 || tt > life) return;
    for (let i = 0; i < n; i++) {
      const a = dirA + (rnd(i, seed) - 0.5) * spread, v = speed * (0.35 + rnd(i, seed + 1) * 0.75);
      const k = 1.6, e = (1 - Math.exp(-k * tt)) / k;
      const x = ox + cos(a) * v * e + sin(tt * (3 + rnd(i, seed + 2) * 4) + i) * 18 * min(1, tt);
      const y = oy + sin(a) * v * e + 330 * tt * (1 - Math.exp(-tt * 0.9)) * 0.9 + 24 * tt * tt;
      const al = clamp((life - tt) / 0.6); if (al <= 0) continue;
      const w = 12 + rnd(i, seed + 3) * 14, h = w * (0.45 + 0.3 * rnd(i, seed + 4));
      ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.rotate(rnd(i, seed + 5) * TAU + tt * (4 + rnd(i, seed + 6) * 6));
      ctx.scale(1, cos(tt * (6 + rnd(i, seed + 7) * 6) + i));
      ctx.fillStyle = C.lvl === 2 ? rb(floor(rnd(i, seed + 8) * 36)) : chipCols[i % chipCols.length];
      ctx.fillRect(-w / 2, -h / 2, w, h); ctx.restore();
    }
  }
  function confettiRain(ctx, f, C, n, seed, a) {
    const t = f.t;
    for (let i = 0; i < n; i++) {
      const v = 160 + rnd(i, seed) * 260, y = ((rnd(i, seed + 1) * (H + 160) + t * v) % (H + 160)) - 80;
      const x = rnd(i, seed + 2) * (W + 100) - 50 + sin(t * (1.5 + rnd(i, seed + 3) * 2) + i) * 40;
      const w = 12 + rnd(i, seed + 4) * 14;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(t * (2 + rnd(i, seed + 5) * 4) + i); ctx.scale(1, cos(t * (5 + rnd(i, seed + 6) * 5) + i));
      ctx.fillStyle = C.lvl === 2 ? rb(floor(rnd(i, seed + 7) * 36)) : chipCols[i % chipCols.length]; ctx.fillRect(-w / 2, -w * 0.3, w, w * 0.6); ctx.restore();
    }
  }
  function fireworks(ctx, f, C) { // bursts decided per beat: deterministic and stateless
    const b0 = floor(C.st / BEAT);
    for (let b = max(0, b0 - 3); b <= b0; b++) {
      if (rnd(b, 61) < 0.38) continue;
      const tt = C.st - b * BEAT; if (tt < 0 || tt > 1.5) continue;
      const cx = 220 + rnd(b, 62) * 1480, cy = 170 + rnd(b, 63) * 330, hue = rnd(b, 64) * 36;
      const n = 22, col = rb(hue), col2 = rb(hue + 12);
      ctx.save(); ctx.lineCap = "round";
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + b, v = 300 + rnd(i, b) * 130, k = 2.6;
        const d = (tau) => ((1 - Math.exp(-k * tau)) / k) * v;
        const x = cx + cos(a) * d(tt), y = cy + sin(a) * d(tt) + 140 * tt * tt;
        const t2 = max(0, tt - 0.07), x2 = cx + cos(a) * d(t2), y2 = cy + sin(a) * d(t2) + 140 * t2 * t2;
        ctx.globalAlpha = clamp(1.5 - tt) * 0.95; ctx.strokeStyle = i % 2 ? col : col2; ctx.lineWidth = 7 * (1 - tt / 2);
        ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x, y); ctx.stroke();
      }
      ctx.globalAlpha = 1; gl(ctx, cx, cy, 150 * Math.exp(-tt * 4) + 20, col, 0.9 * Math.exp(-tt * 2.5));
      ctx.restore();
    }
  }
  function speedLines(ctx, f, C, a, seed) {
    const t = f.t; ctx.save(); ctx.lineCap = "round";
    for (let i = 0; i < 30; i++) {
      const y = rnd(i, seed) * H, sp = 2600 + rnd(i, seed + 1) * 2600, len = 260 + rnd(i, seed + 2) * 520;
      const x = W + 300 - ((t * sp + rnd(i, seed + 3) * 4000) % (W + 900));
      ctx.globalAlpha = a * (0.4 + 0.6 * rnd(i, seed + 4)); line(ctx, x, y, x + len, y, i % 3 ? "#ffffff" : COL.aqua, 5 + rnd(i, seed + 5) * 9);
    }
    ctx.restore();
  }
  function shock(ctx, x, y, tau, r0, r1, dur, col, lw) { // expanding ring
    if (tau < 0 || tau > dur) return; const k = tau / dur;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(x, y, lerp(r0, r1, E.out3(k)), 0, TAU); ctx.strokeStyle = col; ctx.lineWidth = lw * (1 - k); ctx.stroke(); ctx.restore();
  }
  function discoBall(ctx, f, C, x, y, r) {
    ctx.save(); ctx.translate(x, y); line(ctx, 0, -y, 0, -r * 0.9, INK, 8);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = "#9aa0d8"; ctx.fill(); ctx.save(); ctx.clip();
    for (let i = -6; i < 6; i++) for (let j = -6; j < 6; j++) {
      const k = rnd(i * 13 + j + 100, 71), tw = 0.5 + 0.5 * sin(f.t * 5 + i * 1.7 + j * 2.3);
      ctx.fillStyle = tw > 0.8 ? "#ffffff" : k > 0.5 ? "#cfd3ff" : "#7d84c8"; ctx.fillRect(i * r / 3.2 + 2, j * r / 3.2 + 2, r / 3.2 - 4, r / 3.2 - 4);
    }
    ctx.restore(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
    gl(ctx, 0, 0, r * 2.2, COL.pink, 0.35);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ Pix */
  function handPos(po, side) { // canvas position of a hand (mascot.js returns it in local coordinates)
    const ang = side < 0 ? po.armL : po.armR, el = side < 0 ? (po.elbowL ?? 14) : (po.elbowR ?? 14);
    const a = (ang * PI) / 180, b = ((ang + el * side * -1) * PI) / 180, sx = side * 70, sy = 22;
    const ex = sx + side * sin(a) * 58, ey = sy + cos(a) * 58, hx = ex + side * sin(b) * 54, hy = ey + cos(b) * 54;
    const s = po.s, flip = po.flip || 1, sq = po.squash || 0, hover = sin(po.t * 2.4) * 7, r = po.rot || 0;
    const px = hx * s * flip * (1 + sq), py = hy * s * (1 - sq);
    return { x: po.x + px * cos(r) - py * sin(r), y: po.y + hover * s + px * sin(r) + py * cos(r) };
  }
  function drawPix(ctx, f, C, o) {
    const bars = [f.spec[2], f.spec[5], f.spec[8], f.spec[11], f.spec[14]];
    const base = {
      t: f.t, mouth: clamp(f.a.vox * 1.4), bars, pulse: f.pulse, flip: C.sx,
      acc: { phones: true, mic: true, shades: C.lvl >= 1, cape: C.lvl === 2 ? "#ff3e6c" : false, crown: C.lvl === 2 },
      squash: 0.05 * f.kick, rot: 0.03 * sin(f.beat * PI),
    };
    const po = Object.assign(base, o);
    if (o.squash != null) po.squash = o.squash + 0.05 * f.kick;
    po.armL = po.armL ?? 18; po.armR = po.armR ?? 140;
    const out = V.Pix && V.Pix.draw ? V.Pix.draw(ctx, po) : {}; // guard: mascot.js may be absent
    out.hL = handPos(po, -1); out.hR = handPos(po, 1); out.po = po;
    return out;
  }

  /* ================================================================== PROPS ================================================================== */

  /* ---- bar 0: thought bubble -> blueprint -> launch ---- */
  function drawBulb(ctx, x, y, s, on, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (on > 0) { gl(ctx, 0, -10, 150 * on, COL.sun, 0.8 * on); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + t * 0.5, r0 = 78, r1 = 78 + 30 * on * (0.6 + 0.4 * sin(t * 12 + i * 2)); line(ctx, cos(a) * r0, -10 + sin(a) * r0, cos(a) * r1, -10 + sin(a) * r1, COL.sun, 9); } }
    ctx.beginPath(); ctx.moveTo(-26, 56); ctx.quadraticCurveTo(-30, 30, -56, 4); ctx.arc(0, -10, 62, PI * 0.9, PI * 2.1, false); ctx.quadraticCurveTo(30, 30, 26, 56); ctx.closePath();
    fillStroke(ctx, on > 0.5 ? "#fff1a8" : "#cfd3ff", 8);
    ctx.strokeStyle = on > 0.5 ? "#ff9f1c" : "#8a90c8"; ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-12, 52); ctx.lineTo(-12, 22); ctx.quadraticCurveTo(-26, -8, -8, -14); ctx.quadraticCurveTo(0, -18, 8, -14); ctx.quadraticCurveTo(26, -8, 12, 22); ctx.lineTo(12, 52); ctx.stroke();
    rrect(ctx, -26, 56, 52, 18, 8, "#9aa0d8", 6); rrect(ctx, -20, 74, 40, 16, 8, "#7a80c0", 6);
    ctx.restore();
  }
  function drawBlueprint(ctx, x, y, w, h, prog) {
    ctx.save(); ctx.translate(x, y);
    rrect(ctx, -w / 2, -h / 2, w, h, 16, "#2f6bff", 8);
    ctx.save(); V.rr(ctx, -w / 2, -h / 2, w, h, 16); ctx.clip();
    ctx.fillStyle = V.vgrad(ctx, -h / 2, h / 2, "rgba(255,255,255,0.14)", "rgba(0,0,40,0.18)"); ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 2; ctx.beginPath();
    for (let gx = -w / 2 + 30; gx < w / 2; gx += 30) { ctx.moveTo(gx, -h / 2); ctx.lineTo(gx, h / 2); }
    for (let gy = -h / 2 + 30; gy < h / 2; gy += 30) { ctx.moveTo(-w / 2, gy); ctx.lineTo(w / 2, gy); }
    ctx.stroke();
    ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w * prog, h); ctx.clip();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.lineCap = "round";
    const hw = w * 0.2, hh = h * 0.17;
    V.rr(ctx, -hw, -hh - 24, hw * 2, hh * 2, 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -hh - 24); ctx.lineTo(0, -hh - 54); ctx.stroke(); star4(ctx, 0, -hh - 64, 14); ctx.stroke();
    ctx.strokeRect(-hw * 0.7, -44, hw * 0.45, hh * 0.65); ctx.strokeRect(hw * 0.25, -44, hw * 0.45, hh * 0.65);
    ctx.beginPath(); ctx.moveTo(-hw * 0.4, 14); ctx.quadraticCurveTo(0, 36, hw * 0.4, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-hw - 26, -hh - 24); ctx.lineTo(-hw - 26, hh - 24); ctx.stroke();
    ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(-w * 0.36, h * 0.34); ctx.bezierCurveTo(-w * 0.1, h * 0.14, w * 0.1, h * 0.46, w * 0.36, h * 0.2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(w * 0.36, h * 0.2); ctx.lineTo(w * 0.3, h * 0.12); ctx.lineTo(w * 0.31, h * 0.28); ctx.fill();
    ctx.restore(); ctx.restore();
  }
  function propThink(ctx, f, C) {
    const bs = C.bs, t = f.t, X = C.X, sx = C.sx;
    const bx = X(1430), by = 470;
    const bub = oe((bs - 0.02) / 0.7);
    const trail = [[1210, 590, 18, 0.0], [1270, 548, 28, 0.1], [1330, 516, 42, 0.2]];
    for (const [tx, ty, tr, d] of trail) { const k = ob((bs - d) / 0.3) * (1 - i2((bs - 2.0) / 0.2)); if (k > 0.02) circ(ctx, X(tx), ty, tr * k, "#fff", 6); }
    const big = lerp(1, 1.4, io((bs - 1.1) / 0.5)), go = io((bs - 1.95) / 0.4);
    const px = lerp(bx, X(1100), E.in3(go)), py = lerp(by, 560, E.in3(go)), shr = 1 - go * 0.95;
    ctx.save(); ctx.translate(px, py); ctx.scale(bub * big * shr, bub * big * shr);
    cloud(ctx, [[-130, 20, 78], [-60, -50, 98], [50, -62, 104], [128, 0, 86], [10, 52, 96], [-70, 62, 74], [78, 64, 72]], "#fff", 9);
    const bulbS = 1 - E.inBack(ramp(bs, 1.05, 1.3)), bp = ramp(bs, 1.25, 1.9);
    if (bulbS > 0.01) drawBulb(ctx, 0, -6, 1.15 * bulbS * (1 + 0.04 * f.pulse), bs > 0.55 ? 1 : 0, t);
    if (bp > 0) { ctx.save(); const k = ob((bs - 1.2) / 0.35); ctx.scale(k * sx, k); drawBlueprint(ctx, 0, 6, 250, 168, bp); ctx.restore(); }
    ctx.restore();
    if (bs > 0.55 && bs < 0.7) shock(ctx, bx, by - 10, bs - 0.55, 60, 260, 0.2, "#fff4b0", 10);
    if (bs > 2.25) { starBurst(ctx, X(1100), 560, bs - 2.25, 10, 200, 0.5, 3); shock(ctx, X(1100), 560, bs - 2.25, 30, 220, 0.4, "#ffffff", 14); }
  }

  /* ---- bar 1: token rain ---- */
  const NTOK = 140, FLOOR_TOK = [];
  for (let i = 0; i < NTOK; i++) FLOOR_TOK.push({ i, x: 60 + rnd(i, 21) * 1800, y: 860 + rnd(i, 22) * 130, k: floor(rnd(i, 23) * 28), r: (rnd(i, 24) - 0.5) * 0.7 });
  const TOK_SORTED = [70, 100, 140].map((n) => FLOOR_TOK.slice(0, n).sort((a, b) => a.y - b.y));
  function propTokens(ctx, f, C) {
    const bs = C.bs, g = 3000, n = [70, 100, 140][C.lvl], lst = TOK_SORTED[C.lvl];
    ctx.save();
    for (const T of lst) {
      const ts = (T.i / n) * 2.05 - 0.1, tau = bs - ts; if (tau < 0) continue;
      const sc = 0.62 + (T.y - 860) / 130 * 0.5, fall = Math.sqrt((2 * (T.y + 80)) / g);
      let y, rot = T.r, squash = 1;
      if (tau < fall) { y = -80 + 0.5 * g * tau * tau; rot = T.r + (fall - tau) * (T.i % 2 ? 1.2 : -1.2); }
      else {
        let u = tau - fall, v = g * fall * 0.42, off = 0, k = 0;
        while (k < 4) { const d = (2 * v) / g; if (u < d) { off = v * u - 0.5 * g * u * u; break; } u -= d; v *= 0.42; k++; }
        y = T.y - off; if (off === 0 && u < 0.08 && k === 0) squash = 0.8;
        y -= 20 * f.kick * (0.4 + 0.6 * rnd(T.i, 25));
      }
      ctx.save(); ctx.translate(T.x, y); ctx.rotate(rot); ctx.scale(sc * (2 - squash), sc * squash); ctx.drawImage(chipSprite(T.k), -100, -44); ctx.restore();
    }
    ctx.restore();
  }

  /* ---- bar 2: editor timeline, empty chair, crossed-out hand ---- */
  function drawChair(ctx, x, y, th, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const dark = "#3a3f7a", seat = "#ff5d73", seatL = "#ff8a9a";
    const legs = []; for (let k = 0; k < 5; k++) { const a = th * 0.5 + (k / 5) * TAU; legs.push([cos(a) * 105, sin(a) * 30, sin(a)]); }
    legs.sort((a, b) => a[2] - b[2]);
    for (const l of legs) { line(ctx, 0, -20, l[0], -20 + l[1], INK, 26); line(ctx, 0, -20, l[0], -20 + l[1], dark, 14); }
    for (const l of legs) circ(ctx, l[0], -20 + l[1] + 14, 15, "#cfd3ff", 5);
    rrect(ctx, -12, -150, 24, 130, 6, "#8a90c8", 5);
    const bz = cos(th), bw = 74 * abs(bz) + 14, bxx = -sin(th) * 78;
    const back = () => {
      ctx.save(); ctx.translate(bxx, -250); V.rr(ctx, -bw, -92, bw * 2, 190, 30); fillStroke(ctx, seat, 8);
      if (abs(bz) > 0.35) { ctx.scale(abs(bz), 1); ctx.fillStyle = seatL; V.rr(ctx, -50, -70, 28, 120, 12); ctx.fill(); if (bz > 0) V.text(ctx, "EDITOR", 6, -4, { size: 26, weight: 900, color: "#fff", align: "center" }); }
      ctx.restore();
    };
    if (bz > 0) back();
    ctx.save(); ctx.translate(0, -150); ctx.beginPath(); ctx.ellipse(0, 12, 112, 36, 0, 0, TAU); fillStroke(ctx, "#c8344d", 7); ctx.beginPath(); ctx.ellipse(0, -6, 112, 36, 0, 0, TAU); fillStroke(ctx, seat, 7); ctx.fillStyle = seatL; ctx.beginPath(); ctx.ellipse(-24, -12, 58, 14, 0, 0, TAU); ctx.fill(); ctx.restore();
    if (bz <= 0) back();
    ctx.restore();
  }
  function drawHand(ctx, x, y, s, fill, ow) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.beginPath(); rrp(ctx, -66, -64, 132, 138, 42);
    const cap = (cx, top, wd, len) => { ctx.moveTo(cx + wd / 2, top + len); ctx.arc(cx, top + wd / 2, wd / 2, 0, PI, true); ctx.lineTo(cx - wd / 2, top + len); ctx.closePath(); };
    cap(-54, -176, 30, 130); cap(-18, -216, 30, 160); cap(18, -204, 30, 150); cap(54, -170, 28, 120);
    // thumb: capsule rotated about the palm's left edge
    const th = -1.0, c = cos(th), sn = sin(th), tx = -58, ty = 30, tw = 38, tl = 120;
    const P = (px, py) => [tx + px * c - py * sn, ty + px * sn + py * c];
    const a0 = P(-tw / 2, 0), a1 = P(tw / 2, 0), b0 = P(-tw / 2, -tl), cc = P(0, -tl);
    ctx.moveTo(a0[0], a0[1]); ctx.lineTo(b0[0], b0[1]); ctx.arc(cc[0], cc[1], tw / 2, th + PI, th, false); ctx.lineTo(a1[0], a1[1]); ctx.closePath();
    ctx.strokeStyle = INK; ctx.lineWidth = ow * 2; ctx.lineJoin = "round"; ctx.stroke(); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = "rgba(160,100,70,0.35)"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-30, 10); ctx.quadraticCurveTo(0, 30, 34, 6); ctx.stroke();
    ctx.restore();
  }
  function drawBan(ctx, x, y, r, s, th = 30) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = th + 16; ctx.stroke(); ctx.strokeStyle = "#ff3b55"; ctx.lineWidth = th; ctx.stroke();
    const d = r * 0.707; line(ctx, -d, -d, d, d, INK, th + 16); line(ctx, -d, -d, d, d, "#ff3b55", th);
    ctx.restore();
  }
  function drawCursor(ctx, x, y, s, press) {
    ctx.save(); ctx.translate(x, y); const k = s * (1 - 0.12 * press); ctx.scale(k, k);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 62); ctx.lineTo(16, 48); ctx.lineTo(28, 76); ctx.lineTo(42, 70); ctx.lineTo(30, 44); ctx.lineTo(52, 42); ctx.closePath(); fillStroke(ctx, "#fff", 6);
    ctx.restore();
  }
  function propEditor(ctx, f, C) {
    const bs = C.bs, t = f.t, X = C.X;
    const cp = ob(bs / 0.45);
    ctx.save(); ctx.globalAlpha = clamp(cp);
    drawChair(ctx, X(330), 800 + (1 - cp) * 300, t * 3.6 + 0.8 * sin(t * 2), 1.05 * cp);
    ctx.restore();
    if (bs > 0.6) drawBan(ctx, X(330), 575, 105, ob((bs - 0.6) / 0.3), 20);
    const hp = ob((bs - 1.2) / 0.4), shake = f.kick * 6;
    if (hp > 0) {
      ctx.save(); ctx.translate(X(1560) + shake * sin(t * 90), 470); ctx.rotate((C.mir ? -1 : 1) * (0.12 + 0.03 * sin(t * 3)));
      drawHand(ctx, 0, 60, 1.5 * hp, "#ffd9b8", 8); ctx.restore();
    }
    if (bs > 1.75) drawBan(ctx, X(1560), 480, 250, ob((bs - 1.75) / 0.3) * (1 + 0.04 * f.pulse), 22);
    // timeline panel
    const pp = ob(bs / 0.45), px = 200, pw = 1520, py = 790 + (1 - pp) * 300, ph = 250;
    ctx.save(); ctx.translate(0, py - 790);
    rrect(ctx, px, 790, pw, ph, 22, "rgba(10,14,48,0.94)", 8);
    ctx.fillStyle = "rgba(255,255,255,0.08)"; V.rr(ctx, px + 4, 794, pw - 8, 40, 18); ctx.fill();
    circ(ctx, px + 34, 814, 9, COL.red, 3); circ(ctx, px + 62, 814, 9, COL.sun, 3); circ(ctx, px + 90, 814, 9, COL.lime, 3);
    V.text(ctx, "timeline.edit  -  human input: 0", px + 120, 823, { size: 22, weight: 600, font: MONO, color: "rgba(255,255,255,0.6)" });
    const tx0 = px + 70, tw = pw - 110, ty0 = 846, rh = 52;
    ctx.save(); V.rr(ctx, tx0, 842, tw, 4 * rh + 8, 8); ctx.clip();
    const scroll = (f.t * 120) % 200;
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = r % 2 ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.09)"; ctx.fillRect(tx0, ty0 + r * rh, tw, rh - 4);
      for (let c = -1; c < 12; c++) {
        const id = c + floor((f.t * 120) / 200) + r * 31, w2 = 110 + rnd(id, 31 + r) * 160, cx0 = tx0 + c * 200 + 20 - scroll + r * 38 + rnd(id, 33) * 60;
        const col = chipCols[(id * 3 + r) % chipCols.length];
        V.rr(ctx, cx0, ty0 + r * rh + 6, w2, rh - 16, 12); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.45)"; for (let q = 0; q < w2 / 22; q++) { const hh = 6 + 18 * rnd(id * 7 + q, 34); ctx.fillRect(cx0 + 12 + q * 22, ty0 + r * rh + 6 + (rh - 16) / 2 - hh / 2, 8, hh); }
      }
    }
    ctx.restore();
    const phx = tx0 + 70 + ((f.t * 90) % (tw - 140));
    ctx.fillStyle = COL.red; ctx.fillRect(phx - 2, 838, 5, 4 * rh + 16); ctx.beginPath(); ctx.moveTo(phx - 14, 836); ctx.lineTo(phx + 14, 836); ctx.lineTo(phx, 858); ctx.closePath(); fillStroke(ctx, COL.red, 4);
    const cxp = tx0 + tw * (0.2 + 0.6 * (0.5 + 0.5 * sin(t * 1.7))), cyp = ty0 + rh * (1.2 + 1.6 * (0.5 + 0.5 * sin(t * 2.6 + 1)));
    drawCursor(ctx, cxp, cyp, 1, V.fract(f.beat) < 0.2 ? 1 : 0);
    rrect(ctx, cxp + 40, cyp + 56, 150, 38, 19, COL.aqua, 4); V.text(ctx, "the model", cxp + 115, cyp + 83, { size: 24, weight: 800, color: INK, align: "center" });
    ctx.restore();
  }

  /* ---- bar 3: plan board with mountain route + flag, checklist, self-typing keyboard ---- */
  function drawKeyboard(ctx, f, C, bs) {
    const k0 = ob(bs / 0.4), y0 = 905 + (1 - k0) * 220;
    ctx.save(); ctx.translate(0, y0 - 905);
    rrect(ctx, 150, 880, 1620, 230, 30, "#262b6e", 8);
    const cols = 20, rows = 3, kw = 70, kh = 56, x0 = 960 - (cols * (kw + 8)) / 2 + 4, step = floor(f.beat * 2);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const on = rnd(c + r * 31 + step * 7, 81) > 0.86, x = x0 + c * (kw + 8), y = 900 + r * (kh + 10) + (on ? 6 : 0);
      V.rr(ctx, x, y, kw, kh, 12); ctx.fillStyle = on ? COL.aqua : (r + c) % 7 === 0 ? COL.sun : "#e9e6ff"; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    }
    ctx.restore();
  }
  function propPlan(ctx, f, C) {
    const bs = C.bs, t = f.t, X = C.X, sx = C.sx;
    drawKeyboard(ctx, f, C, bs);
    const bp = ob(bs / 0.45);
    ctx.save(); ctx.translate(X(400), 560 + (1 - bp) * 400); ctx.scale(bp, bp);
    line(ctx, -150, 190, -190, 320, INK, 30); line(ctx, 150, 190, 190, 320, INK, 30); line(ctx, -150, 190, -190, 320, "#c58a4b", 16); line(ctx, 150, 190, 190, 320, "#c58a4b", 16);
    ctx.save(); ctx.scale(sx, 1);
    rrect(ctx, -215, -165, 430, 330, 16, "#2f6bff", 8);
    ctx.save(); V.rr(ctx, -215, -165, 430, 330, 16); ctx.clip();
    ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 2; ctx.beginPath(); for (let gx = -200; gx < 215; gx += 30) { ctx.moveTo(gx, -165); ctx.lineTo(gx, 165); } for (let gy = -150; gy < 165; gy += 30) { ctx.moveTo(-215, gy); ctx.lineTo(215, gy); } ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-215, 130); ctx.lineTo(-90, -10); ctx.lineTo(-20, 60); ctx.lineTo(80, -90); ctx.lineTo(215, 120); ctx.lineTo(215, 165); ctx.lineTo(-215, 165); ctx.closePath(); ctx.fillStyle = "#1c3fa8"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.stroke();
    const path = [[-170, 130], [-100, 70], [-30, 100], [30, 20], [80, -50]];
    ctx.setLineDash([12, 10]); ctx.strokeStyle = COL.sun; ctx.lineWidth = 7; ctx.beginPath(); path.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.setLineDash([]);
    const k = clamp(bs / 1.9) * (path.length - 1), i0 = min(floor(k), path.length - 2), fr = k - i0;
    const mx = lerp(path[i0][0], path[i0 + 1][0], fr), my = lerp(path[i0][1], path[i0 + 1][1], fr) - 10;
    circ(ctx, mx, my, 15, COL.hot, 5); circ(ctx, mx, my - 3, 6, COL.aqua, 0);
    ctx.restore();
    ctx.restore();
    ctx.save(); ctx.translate(80 * sx, -100); const fl = ob((bs - 1.2) / 0.4);
    if (fl > 0) {
      line(ctx, 0, 0, 0, -120 * fl, INK, 14); line(ctx, 0, 0, 0, -120 * fl, "#e9e6ff", 6);
      ctx.beginPath(); ctx.moveTo(0, -120 * fl); for (let i = 0; i <= 10; i++) { const u = i / 10; ctx.lineTo(sx * u * 90 * fl, -120 * fl + sin(u * 6 - t * 9) * 8 * u); } for (let i = 10; i >= 0; i--) { const u = i / 10; ctx.lineTo(sx * u * 90 * fl, -120 * fl + 60 * fl + sin(u * 6 - t * 9) * 8 * u); } ctx.closePath(); fillStroke(ctx, COL.hot, 6);
      star5(ctx, sx * 34 * fl, -120 * fl + 30 * fl, 14 * fl); ctx.fillStyle = COL.sun; ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    const cp = ob((bs - 0.15) / 0.45); ctx.save(); ctx.translate(X(1530), 530 + (1 - cp) * 500); ctx.scale(cp, cp);
    rrect(ctx, -240, -200, 480, 400, 28, "rgba(255,244,224,0.97)", 8);
    V.text(ctx, "THE PLAN", 0, -140, { size: 44, weight: 900, color: INK, align: "center" });
    const items = ["read the brief", "map every beat", "draw the frames", "press play"];
    items.forEach((s, i) => {
      const yy = -68 + i * 68, t0 = [0.65, 1.2, 1.8, 2.25][i], tk = pop(bs, t0, 0.3), done = bs > t0;
      rrect(ctx, -200, yy - 26, 52, 52, 12, "#fff", 6);
      if (done) { ctx.save(); ctx.translate(-174, yy); ctx.scale(tk, tk); ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-5, 14); ctx.lineTo(20, -16); ctx.strokeStyle = "#1fbf6b"; ctx.lineWidth = 11; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore(); }
      V.text(ctx, s, -128, yy + 10, { size: 34, weight: 700, color: INK });
    });
    ctx.restore();
  }

  /* ---- bar 4: train of thought on neural-network rails ---- */
  const RAIL = [[-420, 905], [200, 905], [520, 800], [900, 850], [1240, 940], [1580, 860], [1900, 790], [2500, 790]];
  const RLEN = [0]; for (let i = 1; i < RAIL.length; i++) RLEN.push(RLEN[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][1] - RAIL[i - 1][1]));
  function railAt(s) {
    s = clamp(s, 0, RLEN[RLEN.length - 1] - 0.01); let i = 1; while (i < RAIL.length - 1 && RLEN[i] < s) i++;
    const k = (s - RLEN[i - 1]) / (RLEN[i] - RLEN[i - 1]); return [lerp(RAIL[i - 1][0], RAIL[i][0], k), lerp(RAIL[i - 1][1], RAIL[i][1], k)];
  }
  function railPose(s) { const a = railAt(s - 50), b = railAt(s + 50), m = railAt(s); return { x: m[0], y: m[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
  function drawRails(ctx, f, C) {
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    const L = RLEN[RLEN.length - 1];
    ctx.globalAlpha = 0.35; ctx.lineWidth = 3; ctx.strokeStyle = COL.aqua; ctx.beginPath();
    for (let i = 0; i < RAIL.length - 1; i++) for (let j = i + 1; j < min(RAIL.length, i + 4); j++) { ctx.moveTo(RAIL[i][0], RAIL[i][1] + 30); ctx.lineTo(RAIL[j][0], RAIL[j][1] + 30 + (j - i) * 14); }
    ctx.stroke(); ctx.globalAlpha = 1;
    ctx.drawImage(railsImage(), -100, 600);
    for (let i = 1; i < RAIL.length - 1; i++) { const n = RAIL[i]; gl(ctx, n[0], n[1] + 4, 70 + 20 * f.pulse, COL.aqua, 0.7); circ(ctx, n[0], n[1] + 4, 20, COL.aqua, 6); }
    for (let k = 0; k < 34; k++) { const s = ((k * 97 + f.t * 420) % L), p = railPose(s); gl(ctx, p.x - sin(p.a) * 56, p.y + cos(p.a) * 56, 22, k % 2 ? COL.aqua : COL.hot, 0.9); }
    ctx.restore();
  }
  function drawLoco(ctx, f, w) { // faces +x, origin = rail contact below the centre
    for (const [wx, wr] of [[-70, 36], [10, 36], [86, 28]]) {
      ctx.save(); ctx.translate(wx, -wr - 4); ctx.rotate(w / wr);
      circ(ctx, 0, 0, wr, "#cfd3ff", 7); circ(ctx, 0, 0, wr * 0.28, COL.sun, 4); for (let i = 0; i < 4; i++) line(ctx, 0, 0, cos(i * PI / 2) * wr * 0.78, sin(i * PI / 2) * wr * 0.78, INK, 5); ctx.restore();
    }
    line(ctx, -70, -40, 10, -40 + sin(w * 0.7) * 4, INK, 12);
    rrect(ctx, -118, -170, 200, 100, 26, COL.ora, 8);
    rrect(ctx, 70, -158, 36, 84, 12, "#c77700", 7);
    rrect(ctx, -92, -154, 140, 68, 20, "#0a0f2c", 6);
    ctx.fillStyle = COL.aqua; V.rr(ctx, -66, -146, 18, 32, 8); ctx.fill(); V.rr(ctx, -10, -146, 18, 32, 8); ctx.fill();
    ctx.strokeStyle = COL.aqua; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-40, -104); ctx.quadraticCurveTo(-17, -90, 6, -104); ctx.stroke();
    rrect(ctx, -150, -230, 96, 160, 14, COL.hot, 8); rrect(ctx, -132, -208, 60, 56, 10, "#bff6ff", 6); rrect(ctx, -166, -248, 128, 26, 10, COL.sun, 7);
    ctx.beginPath(); ctx.moveTo(30, -168); ctx.lineTo(26, -222); ctx.lineTo(70, -222); ctx.lineTo(66, -168); ctx.closePath(); fillStroke(ctx, "#3a3f7a", 7); rrect(ctx, 16, -242, 64, 26, 12, "#5a60b0", 7);
    ctx.beginPath(); ctx.moveTo(100, -60); ctx.lineTo(150, -20); ctx.lineTo(96, -20); ctx.closePath(); fillStroke(ctx, COL.sun, 6);
    circ(ctx, 112, -128, 16, "#fff8c0", 5);
  }
  function drawWagon(ctx, f, w, k, mir) {
    for (const wx of [-60, 56]) { ctx.save(); ctx.translate(wx, -30); ctx.rotate(w / 26); circ(ctx, 0, 0, 26, "#cfd3ff", 6); line(ctx, 0, 0, 0, -18, INK, 5); ctx.restore(); }
    rrect(ctx, -112, -118, 224, 78, 14, chipCols[(k * 2 + 1) % chipCols.length], 8);
    for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(-66 + i * 66, -136 + 2 * sin(f.t * 5 + i + k)); if (mir) ctx.scale(-1, 1); ctx.drawImage(chipSprite(k * 3 + i + 3), -40, -17, 80, 35); ctx.restore(); }
  }
  function propTrain(ctx, f, C, tOff) {
    const bs = C.bs + tOff, nCar = C.lvl === 2 ? 3 : 2;
    ctx.save(); if (C.mir) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    drawRails(ctx, f, C);
    const s0 = 60 + (bs + 0.3) * 760, TS = 1.35, SP = 300 * TS;
    for (let c = nCar; c >= 0; c--) {
      const p = railPose(s0 - c * SP); ctx.save(); ctx.translate(p.x, p.y - 4 + (c === 0 ? -5 * f.pulse : 0)); ctx.rotate(p.a); ctx.scale(TS, TS);
      if (c === 0) drawLoco(ctx, f, s0 / TS); else drawWagon(ctx, f, (s0 - c * SP) / TS, c, C.mir); ctx.restore();
      if (c > 0) { const q = railPose(s0 - c * SP + 150 * TS); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.scale(TS, TS); line(ctx, -2, -30, 70, -30, INK, 10); ctx.restore(); }
    }
    const ICON = ["?", "!", "</>", "*", "...", "+1"];
    for (let j = 0; j < 12; j++) { // thought-bubble smoke: one puff per beat, starting from the chimney
      const ts = -0.6 + j * BEAT, tau = bs - ts; if (tau < 0 || tau > 1.9) continue;
      const pp = railPose(60 + (ts + 0.3) * 760), x = pp.x + 52 * TS * cos(pp.a) - tau * 70 + sin(tau * 3 + j) * 18, y = pp.y - 246 * TS - tau * 150;
      const r = (36 + tau * 30) * min(1, tau * 8), al = clamp(1.9 - tau);
      ctx.save(); ctx.globalAlpha = clamp(al * 2); ctx.translate(x, y); cloud(ctx, [[-r * 0.5, 0, r * 0.7], [r * 0.4, -r * 0.2, r * 0.8], [0, r * 0.3, r * 0.7]], "#fff", 5);
      ctx.fillStyle = INK; ctx.font = `900 ${r * 0.8}px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; if (C.mir) ctx.scale(-1, 1); ctx.fillText(ICON[j % ICON.length], 0, r * 0.1); ctx.restore();
    }
    ctx.restore();
  }

  /* ---- bar 5: prompt field -> dream cloud (moon, stars, tiny movie) ---- */
  function drawMoon(ctx, x, y, r) {
    ctx.save(); ctx.translate(x, y); gl(ctx, 0, 0, r * 2.4, COL.sun, 0.5);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = "#fff0a8"; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r, PI * 0.35, PI * 1.65, false); ctx.arc(r * 0.45, -r * 0.1, r * 0.82, PI * 1.55, PI * 0.45, true); ctx.closePath(); fillStroke(ctx, "#ffe066", 8);
    ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-r * 0.46, -r * 0.1); ctx.quadraticCurveTo(-r * 0.36, r * 0.02, -r * 0.26, -r * 0.1); ctx.stroke();
    ctx.restore();
  }
  function drawMovie(ctx, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    rrect(ctx, -120, -84, 240, 168, 18, "#1b1f55", 8);
    for (let i = 0; i < 6; i++) { ctx.fillStyle = "#fff4e0"; V.rr(ctx, -108 + i * 36, -78, 20, 10, 3); ctx.fill(); V.rr(ctx, -108 + i * 36, 68, 20, 10, 3); ctx.fill(); }
    ctx.save(); V.rr(ctx, -100, -60, 200, 120, 10); ctx.clip(); ctx.fillStyle = V.vgrad(ctx, -60, 60, "#ff9f1c", "#ff3ea5"); ctx.fillRect(-100, -60, 200, 120);
    ctx.fillStyle = "#fff4e0"; ctx.beginPath(); ctx.arc(-40 + 10 * sin(t * 2), -22, 20, 0, TAU); ctx.fill(); ctx.fillStyle = "#4a1a78"; ctx.beginPath(); ctx.moveTo(-100, 60); ctx.lineTo(-40, 0); ctx.lineTo(10, 40); ctx.lineTo(60, -10); ctx.lineTo(100, 60); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fillStyle = "rgba(255,255,255,0.88)"; ctx.fill(); ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(16, 0); ctx.lineTo(-8, 14); ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
    ctx.restore();
  }
  function propDream(ctx, f, C) {
    const bs = C.bs, t = f.t, X = C.X;
    const txt = "a dream of pixels"; const fx = X(430);
    const m = io((bs - 0.85) / 0.6), rise = io((bs - 1.2) / 0.7);
    const px = fx, py = lerp(770, 400, rise), sc = lerp(1, 1.25, rise);
    const enter = ob(bs / 0.4);
    ctx.save(); ctx.translate(px, py + (1 - enter) * 300); ctx.scale(sc, sc);
    ctx.globalAlpha = clamp(enter);
    if (m > 0.01) {
      const bumps = [[-250, -8, 56], [-170, -46, 70], [-70, -74, 84], [50, -80, 92], [150, -52, 74], [235, -6, 58]];
      ctx.beginPath(); rrp(ctx, -300, -50, 600, 100, 50);
      bumps.forEach(([bx, by, br], i) => { const k = ob((m - i * 0.08) * 1.4); ctx.moveTo(bx + br * k, by); ctx.arc(bx, by, br * k, 0, TAU); });
      ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.lineJoin = "round"; ctx.stroke(); ctx.fillStyle = V.mix("#ffffff", "#e9e6ff", m); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.globalAlpha *= m; ctx.beginPath(); ctx.moveTo(-70, -10); ctx.quadraticCurveTo(-52, 6, -34, -10); ctx.moveTo(34, -10); ctx.quadraticCurveTo(52, 6, 70, -10); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 8, 14 + 4 * sin(t * 3), 0.2, PI - 0.2); ctx.stroke(); ctx.globalAlpha = clamp(enter);
    } else { rrect(ctx, -300, -50, 600, 100, 50, "#fff", 8); }
    const ta = 1 - ramp(bs, 0.7, 1.05);
    if (ta > 0.01) { ctx.globalAlpha *= ta; V.text(ctx, "> " + V.typed(txt, 0.12, 15, bs) + (V.blink(t, 2) ? "|" : ""), -262, 14, { size: 40, weight: 700, font: MONO, color: INK }); }
    ctx.restore();
    const items = [
      { t0: 1.2, dx: 940, dy: -40, kind: "moon" }, { t0: 1.5, dx: 1090, dy: 180, kind: "movie" }, { t0: 1.65, dx: 640, dy: -140, kind: "star" },
      { t0: 1.8, dx: 1230, dy: -110, kind: "star" }, { t0: 1.95, dx: 420, dy: -220, kind: "star" }, { t0: 2.1, dx: 790, dy: 210, kind: "star" },
    ];
    for (let i = 0; i < items.length; i++) {
      const it = items[i], k = ob((bs - it.t0) / 0.45); if (k <= 0.01) continue;
      const x = X(430 + it.dx), y = 380 + it.dy + 14 * sin(t * 2 + i * 2), q = o3((bs - it.t0) / 0.5);
      const sx2 = lerp(px, x, q), sy2 = lerp(py - 20, y, q);
      if (it.kind === "moon") drawMoon(ctx, sx2, sy2, 92 * k);
      else if (it.kind === "movie") drawMovie(ctx, sx2, sy2, 1.3 * k, t);
      else { ctx.save(); ctx.translate(sx2, sy2); ctx.rotate(t * 0.8 + i); gl(ctx, 0, 0, 70 * k, COL.sun, 0.6); star5(ctx, 0, 0, 38 * k * (1 + 0.15 * sin(t * 8 + i)), -PI / 2); fillStroke(ctx, i % 2 ? COL.sun : COL.pink, 6); ctx.restore(); }
    }
  }

  /* ---- bar 6: ENTER key ---- */
  function drawEnterKey(ctx, f, C, x, y, press, glowK) {
    const w = 760, h = 220, depth = lerp(54, 12, press), dy = 54 - depth;
    ctx.save(); ctx.translate(x, y + dy);
    if (glowK > 0) bigGlow(ctx, 0, 20, 440 * glowK, COL.mint, 0.65 * glowK);
    V.rr(ctx, -w / 2, -h / 2 + depth, w, h, 46); fillStroke(ctx, "#8a90c8", 9);
    V.rr(ctx, -w / 2, -h / 2, w, h, 46); fillStroke(ctx, COL.cream, 9);
    V.rr(ctx, -w / 2 + 26, -h / 2 + 22, w - 52, h - 46, 30); ctx.fillStyle = glowK > 0 ? V.mix("#e9ffe9", "#bfffe0", 0.3 + 0.3 * sin(f.t * 6)) : "#f0ecff"; ctx.fill();
    V.text(ctx, "ENTER", -60, 28, { size: 100, weight: 900, color: INK, align: "center" });
    ctx.save(); ctx.translate(230, -2); ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(60, -56); ctx.lineTo(60, 8); ctx.lineTo(-52, 8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-18, -26); ctx.lineTo(-56, 8); ctx.lineTo(-18, 42); ctx.stroke(); ctx.restore();
    ctx.restore();
  }
  const T_PRESS = 0.6;
  function propEnter(ctx, f, C) {
    const bs = C.bs, X = C.X, kx = X(650), ky = 800;
    const kp = ob(bs / 0.4), press = bs < T_PRESS ? 0 : o3((bs - T_PRESS) / 0.08), after = bs - T_PRESS;
    ctx.save();
    if (after > 0) {
      for (let i = 0; i < 3; i++) shock(ctx, kx, ky + 60, after - i * 0.28, 300, 1300, 1.2, i % 2 ? COL.mint : "#fff", 12);
      beam(ctx, kx, ky, PI, 820, 560, COL.mint, clamp(after / 0.2) * 0.55);
      for (let i = 0; i < 26; i++) { const per = 1.1 + rnd(i, 91) * 0.8, ph = ((after + rnd(i, 92) * per) % per) / per, x = kx + (rnd(i, 93) - 0.5) * 520, y = ky - ph * 700; ctx.fillStyle = i % 2 ? "#fff" : COL.mint; star4(ctx, x, y, (5 + 9 * rnd(i, 94)) * sin(ph * PI), ph * 6 + i); ctx.fill(); }
    }
    ctx.translate(0, (1 - kp) * 420);
    drawEnterKey(ctx, f, C, kx, ky, press, after > 0 ? 1 : 0);
    if (after > 0.15) { const k = ob((after - 0.15) / 0.3); ctx.save(); ctx.translate(kx, ky + 160); ctx.scale(k, k); rrect(ctx, -190, -34, 380, 68, 34, "#0c1230", 7); circ(ctx, -142, 0, 12 + (V.blink(f.t, 2) ? 3 : 0), COL.lime, 0); V.text(ctx, "RUNNING...", 22, 13, { size: 40, weight: 800, font: MONO, color: COL.lime, align: "center" }); ctx.restore(); }
    ctx.restore();
  }

  /* ---- bar 7: PLAY button / SING mic ---- */
  function drawPlay(ctx, f, C, x, y, r, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    bigGlow(ctx, 0, 0, r * 1.7, COL.sun, 0.55);
    ctx.beginPath(); ctx.arc(0, 0, r + 26, 0, TAU); fillStroke(ctx, "#fff4e0", 12);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = V.vgrad(ctx, -r, r, COL.hot, COL.ora); ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.32, -r * 0.5); ctx.lineTo(r * 0.58, 0); ctx.lineTo(-r * 0.32, r * 0.5); ctx.closePath(); fillStroke(ctx, "#fff", 14);
    ctx.restore();
  }
  function drawMicBig(ctx, f, C, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    bigGlow(ctx, 0, -100, 380, COL.hot, 0.5);
    ctx.beginPath(); ctx.moveTo(-34, 40); ctx.lineTo(34, 40); ctx.lineTo(48, 330); ctx.lineTo(-48, 330); ctx.closePath(); fillStroke(ctx, "#5a60b0", 10);
    rrect(ctx, -150, 330, 300, 40, 20, "#3a3f7a", 9);
    rrect(ctx, -52, -10, 104, 80, 16, "#c9cdf5", 9);
    ctx.beginPath(); ctx.arc(0, -150, 140, 0, TAU); fillStroke(ctx, "#e9e6ff", 11);
    ctx.save(); ctx.beginPath(); ctx.arc(0, -150, 132, 0, TAU); ctx.clip(); ctx.strokeStyle = "rgba(18,22,58,0.55)"; ctx.lineWidth = 6;
    for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(-150, -150 + i * 26); ctx.lineTo(150, -150 + i * 26 + 60); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-150, -150 + i * 26 + 60); ctx.lineTo(150, -150 + i * 26); ctx.stroke(); }
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.beginPath(); ctx.ellipse(-50, -210, 30, 60, 0.6, 0, TAU); ctx.fill(); ctx.restore();
    rrect(ctx, -140, -24, 280, 28, 14, COL.hot, 8);
    ctx.restore();
  }
  function starBurst(ctx, x, y, tau, n, r1, dur, seed) {
    if (tau < 0 || tau > dur) return; const k = tau / dur;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(i, seed) * 0.4, rr = r1 * (0.4 + 0.6 * rnd(i, seed + 1)) * E.out3(k); ctx.fillStyle = i % 3 ? "#fff4b0" : COL.hot; star4(ctx, x + cos(a) * rr, y + sin(a) * rr, (10 + 16 * rnd(i, seed + 2)) * (1 - k), tau * 6 + i); ctx.fill(); }
  }
  function propFinale(ctx, f, C) {
    const bs = C.bs, X = C.X, L = C.lvl;
    const sc = lerp(3, 1, E.out5(clamp(bs / 0.3))), al = clamp(bs / 0.12);
    const hit = bs > 1.8 ? 1 + 0.14 * Math.exp(-(bs - 1.8) * 8) : 1;
    const bx = X(600), by = 560;
    ctx.save(); ctx.globalAlpha = al;
    if (L < 2) drawPlay(ctx, f, C, bx, by, 250, sc * hit * (1 + 0.035 * f.pulse));
    else drawMicBig(ctx, f, C, bx, by - 30, sc * 0.95 * hit * (1 + 0.03 * f.pulse));
    if (L < 2 && bs > 0.4 && bs < 2.4) { // "loading" ring that completes on the last beat
      const pr = ramp(bs, 0.4, 1.8), r = 330;
      ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(bx, by, r, -PI / 2, -PI / 2 + TAU * pr); ctx.strokeStyle = INK; ctx.lineWidth = 34; ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 20; ctx.stroke();
      gl(ctx, bx + cos(-PI / 2 + TAU * pr) * r, by + sin(-PI / 2 + TAU * pr) * r, 60, "#ffffff", 0.9 * (1 - ramp(bs, 1.9, 2.3)));
    }
    ctx.restore();
    for (let i = 0; i < 2; i++) shock(ctx, bx, by, bs - 0.28 - i * 0.12, 260, 1500, 0.6, i ? COL.sun : "#fff", 22);
    shock(ctx, bx, by, bs - 1.8, 260, 1100, 0.55, "#fff", 24); shock(ctx, bx, by, bs - 1.88, 200, 900, 0.55, COL.sun, 16);
    if (bs > 1.8) { gl(ctx, bx, by, 700, "#ffffff", 0.7 * Math.exp(-(bs - 1.8) * 6)); starBurst(ctx, bx, by, bs - 1.8, 16, 480, 0.9, 7); starBurst(ctx, X(1140), 470, bs - 1.8, 14, 330, 0.9, 17); }
    if (L === 2) for (let i = 0; i < 3; i++) shock(ctx, bx, by - 150, (bs * 1.1 + i * 0.5) % 1.5, 150, 520, 1.5, i % 2 ? COL.hot : COL.sun, 10);
  }

  /* ------------------------------------------------------------------ extras by level */
  function speaker(ctx, f, x, y, w, h) {
    ctx.save(); ctx.translate(x, y);
    rrect(ctx, 0, 0, w, h, 24, "#1a1e55", 8);
    const k = 1 + 0.1 * f.kick;
    circ(ctx, w / 2, h * 0.28, w * 0.18 * (1 + 0.04 * f.pulse), "#2b2f78", 6); circ(ctx, w / 2, h * 0.28, w * 0.07, COL.aqua, 4);
    circ(ctx, w / 2, h * 0.68, w * 0.34 * k, "#2b2f78", 7); circ(ctx, w / 2, h * 0.68, w * 0.2 * k, "#14173f", 5); circ(ctx, w / 2, h * 0.68, w * 0.08 * k, COL.hot, 4);
    ctx.restore();
  }
  function camcorder(ctx, f, x, y, s, dir, aim) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * dir, s); ctx.rotate(aim);
    line(ctx, 0, 60, -70, 300, INK, 26); line(ctx, 0, 60, 70, 300, INK, 26); line(ctx, 0, 60, 0, 300, INK, 26);
    line(ctx, 0, 60, -70, 300, "#4a4f9a", 12); line(ctx, 0, 60, 70, 300, "#4a4f9a", 12);
    rrect(ctx, -120, -70, 230, 140, 26, "#2a2f78", 9);
    rrect(ctx, 100, -46, 90, 92, 14, "#14173f", 8); circ(ctx, 188, 0, 32, "#0a0f2c", 7); circ(ctx, 188, 0, 14, COL.aqua, 3);
    rrect(ctx, -80, -112, 120, 46, 12, "#3a3f9a", 7);
    circ(ctx, -86, -30, 12 + (V.blink(f.t, 1.6) ? 3 : 0), COL.red, 4);
    ctx.restore();
  }
  function keyBadge(ctx, f) { // chorus3: key change sticker
    const st = f.sec.t, k = ob((st - 0.15) / 0.4) * (1 - i2((st - 1.9) / 0.35)); if (k <= 0.01) return;
    ctx.save(); ctx.translate(250, 880); ctx.rotate(-0.16 + 0.04 * sin(st * 8)); ctx.scale(k, k);
    ctx.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, r = i % 2 ? 128 : 160; ctx.lineTo(cos(a) * r, sin(a) * r); } ctx.closePath(); fillStroke(ctx, COL.sun, 9);
    V.text(ctx, "KEY", 0, -26, { size: 46, weight: 900, color: INK, align: "center" });
    V.text(ctx, "+2", 0, 56, { size: 92, weight: 900, color: COL.hot, align: "center", stroke: INK, strokeW: 12 });
    ctx.restore();
  }

  /* ------------------------------------------------------------------ lyrics (kinetic typography) */
  const LYR = [ // emph = emphasised words (big, uppercase, colour), br = words in the first row
    { emph: [0, 2, 6], br: 4 }, { emph: [0, 1, 4], br: 2 }, { emph: [0, 1, 2, 4], red: [0, 2], br: 2 }, { emph: [2, 5], br: 3 },
    { emph: [0, 2, 4, 5], br: 3 }, { emph: [1, 4], br: 2 }, { emph: [0, 1, 3], br: 2 }, { emph: [0, 1, 2, 3], one: true },
  ];
  const EMPH_COL = [[COL.sun, "#ff9f1c"], [COL.aqua, "#3b82ff"], [COL.pink, "#ff3ea5"], [COL.lime, "#35f0a4"], [COL.ora, "#ff5d3a"]];
  const linesCache = {};
  function linesFor(nm) {
    if (!linesCache[nm]) { const s = V.secByName[nm]; linesCache[nm] = V.lines.filter((l) => l.start >= s.start - 0.01 && l.start < s.end - 0.01); }
    return linesCache[nm];
  }
  const SS = 1.2; // sprite supersampling
  let measureCtx = null; const widthCache = {};
  function wordWidth(str, size) {
    const k = str + "|" + size; if (widthCache[k] != null) return widthCache[k];
    if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
    measureCtx.font = `900 ${size}px ${FONT}`; return (widthCache[k] = measureCtx.measureText(str).width);
  }
  function wordSprite(str, size, cA, cB) { // pre-rendered kinetic-type word: ink outline + drop edge + gradient fill
    const tw = wordWidth(str, size), pad = size * 0.22, w = Math.ceil((tw + pad * 2) * SS), h = Math.ceil(size * 1.5 * SS);
    return V.cache(`chw_${str}_${size}_${cA}_${cB}`, w, h, (g) => {
      g.scale(SS, SS); g.translate(tw / 2 + pad, size * 0.8);
      g.font = `900 ${size}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
      g.lineWidth = size * 0.2; g.strokeStyle = INK; g.strokeText(str, 0, size * 0.07); g.strokeText(str, 0, 0);
      g.fillStyle = "#0b0f24"; g.fillText(str, 0, size * 0.07);
      const gr = g.createLinearGradient(0, -size * 0.77, 0, size * 0.08); gr.addColorStop(0, cA); gr.addColorStop(1, cB); g.fillStyle = gr; g.fillText(str, 0, 0);
      g.globalCompositeOperation = "source-atop"; g.fillStyle = "rgba(255,255,255,0.28)"; g.fillRect(-tw / 2 - pad, -size * 0.74, tw + pad * 2, size * 0.1);
    });
  }
  function lyrics(ctx, f, C) {
    const L = linesFor(f.sec.name)[C.bar]; if (!L) return;
    const t = f.t, cfg = LYR[C.bar], last = C.bar === 7;
    const tOut = last ? 1e9 : L.end - 0.1; if (t < L.start - 0.12 || t > tOut + 0.12) return;
    const exit = last ? 0 : clamp((t - (tOut - 0.24)) / 0.24);
    const nS = 106, eS = cfg.one ? 124 : 142, gap = cfg.one ? 34 : 30;
    const words = L.words.map((w, i) => { const em = cfg.emph.includes(i), size = em ? eS : nS, str = em ? w.w.toUpperCase() : w.w; return { w, i, em, str, size, width: wordWidth(str, size) }; });
    const n = words.length, rowW = (a, b) => { let s = 0; for (let k = a; k < b; k++) s += words[k].width + (k > a ? gap : 0); return s; };
    const best = cfg.one ? n : cfg.br, rows = best >= n ? [[0, n]] : [[0, best], [best, n]];
    const baseY0 = rows.length === 1 ? 180 : 150;
    ctx.save();
    rows.forEach((r, ri) => {
      const tw = rowW(r[0], r[1]); let x = W / 2 - tw / 2; const by = baseY0 + ri * 124;
      for (let k = r[0]; k < r[1]; k++) {
        const w = words[k], cx = x + w.width / 2; x += w.width + gap;
        const tw0 = max(w.w.t0, L.start - 0.1, C.bar === 0 ? L.start + 0.22 : 0), kk = (t - tw0) / 0.34; if (kk < 0) continue;
        const eb = E.outBack(clamp(kk)), seed = rnd(k + C.bar * 9, 41) - 0.5, cur = t >= w.w.t0 && t < w.w.t1;
        let sc = lerp(1.55, 1, eb); if (kk >= 1) sc = 1;
        sc *= 1 + 0.05 * f.pulse * (w.em ? 1 : 0.4);
        const al = clamp(kk * 5) * (1 - exit), ey = -exit * exit * 150;
        const ec = EMPH_COL[(k + C.bar) % EMPH_COL.length], isRed = cfg.red && cfg.red.includes(k);
        const cA = isRed ? "#ff8a9a" : w.em ? ec[0] : "#fff4e0", cB = isRed ? "#ff3b55" : w.em ? ec[1] : "#cfd3ff";
        ctx.save(); ctx.globalAlpha = al; ctx.translate(cx, by - w.size * 0.32 + ey - (1 - eb) * 50); ctx.rotate(seed * 0.16 * (1 - eb) + (w.em ? seed * 0.05 : 0)); const es = sc * (1 - 0.3 * exit); ctx.scale(es, es);
        if (cur || kk < 1) gl(ctx, 0, -w.size * 0.1, w.width * 0.55 + 40, isRed ? "#ff3b55" : w.em ? ec[0] : "#ffffff", cur ? 0.5 : 0.35);
        const spr = wordSprite(w.str, w.size, cA, cB);
        ctx.drawImage(spr, -(w.width / 2 + w.size * 0.22), -w.size * 0.48, spr.width / SS, spr.height / SS);
        ctx.restore();
      }
    });
    ctx.restore();
  }

  /* ------------------------------------------------------------------ world */
  function pixPose(f, C) {
    const bs = C.bs, bar = C.bar, t = f.t, X = C.X;
    const o = { x: 960, y: 640, s: 1.0 };
    const ent = ob((f.sec.t - 0.15) / 0.5);
    if (bar === 0) {
      const wind = ramp(bs, 1.45, 1.8), go = ramp(bs, 1.8, 2.0);
      o.armL = 18 + 90 * io((bs - 0.3) / 0.3) * (1 - go); o.eyes = bs < 1.2 ? "focus" : "cursor";
      o.rot = -0.12 * wind * (1 - go) + 0.22 * go; o.squash = 0.14 * wind * (1 - go) - 0.1 * go;
      if (go > 0) { o.legs = "dance"; o.x += 30 * go * sin(t * 24); o.y -= 14 * go; o.armL = 40; }
      o.s = lerp(0.25, 1, ent);
    } else if (bar === 1) { o.armL = 140 + 12 * sin(t * 7); o.armR = 150 - 12 * sin(t * 7); o.look = [0.2 * sin(t * 2), -0.8]; o.eyes = "wide"; o.legs = "dance"; }
    else if (bar === 2) { o.y = 560; o.s = 0.92; o.armL = 100 + 12 * sin(t * 6); o.armR = 150; o.eyes = "happy"; }
    else if (bar === 3) { o.y = 620; o.armL = 98; o.elbowL = 2; o.armR = 140; o.look = [-0.8, 0]; }
    else if (bar === 4) { o.armL = 150 - 25 * V.fract(f.beat * 0.5); o.armR = 140; o.legs = "dance"; o.y = 585; o.look = [0.6, 0.3]; }
    else if (bar === 5) { o.armL = 120 + 30 * sin(t * 2.3); o.armR = 140; o.eyes = "spark"; o.look = [-0.5, -0.9]; o.y = 600; }
    else if (bar === 6) {
      const prep = io(bs / 0.35), down = io((bs - 0.3) / 0.3), away = io((bs - 1.25) / 0.8);
      o.x = lerp(X(1170), X(1420), away); o.s = lerp(0.95, 0.8, away);
      o.y = lerp(lerp(600, 650, down * (1 - away)), 560, away);
      o.armL = lerp(lerp(20, 40, prep), 150, away); o.elbowL = lerp(14, 100, away); o.armR = lerp(140, 150, away); o.eyes = bs < 1.2 ? "focus" : "happy"; o.legs = away > 0.05 && away < 0.95 ? "dance" : "hang";
    } else {
      const fin = ob((bs - 1.8) / 0.3), hop = bs > 1.8 ? sin(clamp((bs - 1.8) / 0.6) * PI) : 0;
      o.x = X(1140); o.s = 0.95; o.y = 590 - 110 * hop; o.eyes = "happy";
      o.armL = lerp(95, 165, fin); o.elbowL = lerp(5, 20, fin); o.armR = lerp(140, 165, fin); o.legs = "dance";
    }
    return o;
  }

  function drawWorld(ctx, f, C) {
    const { lvl, grp, bar, bs } = C, t = f.t;
    ctx.save();
    camera(ctx, f, C);
    // ---- backdrop
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(bgImage(lvl, grp), -160, -120, 2240, 1320); ctx.restore();
    if (grp === 0) {
      bigGlow(ctx, 960, 560, 520 + 60 * f.kick, COL.hot, 0.35 + 0.15 * f.kick);
      if (lvl === 2) sunburst(ctx, f, C, 960, 560, 24, 0.05);
      synthFloor(ctx, f, C, 740, COL.aqua, COL.hot, 1);
      truss(ctx, f, C, [3, 5, 7][lvl], [COL.hot, COL.aqua, COL.sun, COL.pink]);
      if (lvl === 1) ringEq(ctx, f, C, 960, 570, 505, 60, 72, false, 7, -1);
      if (lvl === 2) { ringEq(ctx, f, C, 960, 570, 540, 80, 84, true, 7, -1); discoBall(ctx, f, C, 960, 190, 70); }
      ringEq(ctx, f, C, 960, 570, 340, [150, 130, 170][lvl], lvl === 0 ? 40 : 56, lvl === 2, 14);
      sparkles(ctx, f, C, [10, 18, 30][lvl], 50, [100, 80, 1720, 760]);
      if (lvl === 1) { speaker(ctx, f, 10, 560, 180, 420); speaker(ctx, f, 1730, 560, 180, 420); }
    } else if (grp === 1) {
      wallLights(ctx, f, C);
      bigGlow(ctx, 960, 520, 480, COL.aqua, 0.25);
      barEq(ctx, f, C, 800, lvl === 0 ? 30 : 40, 1800, 330, lvl === 2);
      truss(ctx, f, C, [2, 4, 5][lvl], [COL.aqua, COL.sun, COL.hot]);
      sparkles(ctx, f, C, [8, 14, 26][lvl], 60, [100, 80, 1720, 600]);
    } else if (grp === 2) {
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (let k = 0; k < 3; k++) { ctx.beginPath(); for (let x = -100; x <= 2020; x += 40) { const y = 260 + k * 70 + 60 * sin(x * 0.004 + t * 0.5 + k * 2) + 30 * sin(x * 0.011 - t * 0.8); x === -100 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.lineTo(2020, 0); ctx.lineTo(-100, 0); ctx.closePath(); ctx.fillStyle = V.rgba([COL.aqua, COL.hot, COL.mint][k], 0.07); ctx.fill(); }
      ctx.restore();
      bigGlow(ctx, 960, 480, 480, COL.vio, 0.35);
      neuralNet(ctx, f, C);
      sparkles(ctx, f, C, [16, 24, 36][lvl], 70, [60, 40, 1800, 700]);
    } else {
      sunburst(ctx, f, C, 960, 540, 28, [0.07, 0.09, 0.12][lvl]);
      bigGlow(ctx, 960, 540, 560, COL.sun, 0.4 + 0.15 * f.kick);
      synthFloor(ctx, f, C, 760, COL.sun, COL.pink, 1.4);
      truss(ctx, f, C, [3, 5, 7][lvl], [COL.sun, COL.pink, COL.aqua, COL.lime]);
      barEq(ctx, f, C, 1060, lvl === 0 ? 32 : 44, 1800, 260, lvl === 2);
      if (lvl === 1) { speaker(ctx, f, 10, 560, 180, 420); speaker(ctx, f, 1730, 560, 180, 420); }
    }
    if (lvl === 2 && grp !== 1) fireworks(ctx, f, C);
    // ---- props behind Pix
    if (bar === 0) propThink(ctx, f, C);
    if (bar === 1) propTokens(ctx, f, C);
    if (bar === 2) propEditor(ctx, f, C);
    if (bar === 3) propPlan(ctx, f, C);
    if (bar === 4) propTrain(ctx, f, C, 0);
    if (bar === 5) propTrain(ctx, f, C, 2.4);
    if (bar === 6) propEnter(ctx, f, C);
    if (bar === 7) propFinale(ctx, f, C);
    if (bar === 0 && bs > 1.8) speedLines(ctx, f, C, ramp(bs, 1.8, 1.95) * 0.8, 3);
    // ---- Pix
    if (bar === 5) propDream(ctx, f, C);
    const po = pixPose(f, C);
    if (grp === 0 || grp === 3) { // soft contact shadow on the stage floor
      const k = 1 - clamp((830 - (po.y + 190 * po.s)) / 520, 0, 0.6);
      ctx.fillStyle = "rgba(10,0,40,0.32)"; ctx.beginPath(); ctx.ellipse(po.x, 840, 140 * po.s * k, 24 * po.s * k, 0, 0, TAU); ctx.fill();
    }
    drawPix(ctx, f, C, po);
    // ---- foreground
    if (lvl === 1 && grp !== 2) { camcorder(ctx, f, 70, 840, 0.95, 1, 0.05 * sin(t * 1.5) - 0.1); camcorder(ctx, f, W - 70, 840, 0.95, -1, 0.05 * sin(t * 1.5 + 1) - 0.1); }
    if (lvl === 2) confettiRain(ctx, f, C, 60, 90, 1);
    ctx.restore();
  }

  function entrance(ctx, f, C) { // the downbeat hit: shock rings + confetti cannons; finale burst on the last beat
    const st = f.sec.t, L = C.lvl;
    ctx.save();
    for (let i = 0; i < 2; i++) shock(ctx, 960, 570, st - 0.2 - i * 0.1, 120, 1800, 0.6, i ? COL.sun : "#fff", 36);
    const n = [50, 80, 140][L];
    confettiBurst(ctx, f, C, f.sec.start, n, 60, 1020, 1.1, 2100, 5, 3.2, -PI / 2 + 0.55);
    confettiBurst(ctx, f, C, f.sec.start, n, W - 60, 1020, 1.1, 2100, 25, 3.2, -PI / 2 - 0.55);
    confettiBurst(ctx, f, C, f.sec.start + 7 * BAR + 1.8, [50, 90, 160][L], 960, 700, 1.9, 1800, 45, 3.0);
    if (L === 2) { confettiBurst(ctx, f, C, f.sec.start + 3 * BAR, 60, 60, 1020, 1.0, 1800, 65, 3.0, -PI / 2 + 0.6); confettiBurst(ctx, f, C, f.sec.start + 3 * BAR, 60, W - 60, 1020, 1.0, 1800, 85, 3.0, -PI / 2 - 0.6); }
    ctx.restore();
  }

  V.register(["chorus1", "chorus2", "chorus3"], {
    ownLyrics: true,
    transition: "flash",
    draw(ctx, f) {
      const C = mkC(f), WD = 0.34;
      if (C.bar > 0 && (C.bar & 1) === 0 && C.bs < WD) {
        const w = io(C.bs / WD), Co = mkC(f, C.bar - 1, C.bs + BAR);
        const kind = C.bar === 2 ? "left" : C.bar === 4 ? "up" : "zoom";
        if (kind === "zoom") {
          ctx.save(); ctx.translate(W / 2, H / 2); const so = lerp(1, 2.4, w); ctx.scale(so, so); ctx.translate(-W / 2, -H / 2); drawWorld(ctx, f, Co); ctx.restore();
          ctx.save(); ctx.globalAlpha = clamp(w * 1.6); ctx.translate(W / 2, H / 2); const sn = lerp(0.6, 1, w); ctx.scale(sn, sn); ctx.translate(-W / 2, -H / 2); drawWorld(ctx, f, C); ctx.restore();
        } else {
          const dx = kind === "left" ? W : 0, dy = kind === "up" ? H : 0;
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, dx ? W - w * dx : W, dy ? H - w * dy : H); ctx.clip(); ctx.translate(-w * dx, -w * dy); drawWorld(ctx, f, Co); ctx.restore();
          ctx.save(); ctx.beginPath(); ctx.rect(dx ? W - w * dx : 0, dy ? H - w * dy : 0, dx ? w * dx : W, dy ? w * dy : H); ctx.clip(); ctx.translate((1 - w) * dx, (1 - w) * dy); drawWorld(ctx, f, C); ctx.restore();
          if (w > 0.02 && w < 0.98) { ctx.fillStyle = "#ffffff"; ctx.fillRect(dx ? W - w * dx - 14 : 0, dy ? H - w * dy - 14 : 0, dx ? 28 : W, dy ? 28 : H); }
        }
      } else drawWorld(ctx, f, C);
      entrance(ctx, f, C);
      if (C.lvl === 2) keyBadge(ctx, f);
      lyrics(ctx, f, C);
      if (C.lvl === 2 && f.sec.t < 0.9) { // key change: warm flash + colour sweep
        const st = f.sec.t, a = Math.exp(-max(0, st) * 5);
        ctx.save(); ctx.globalAlpha = 0.5 * a; ctx.fillStyle = "#fff6c8"; ctx.fillRect(0, 0, W, H);
        const sw = ramp(st, 0, 0.7), gx = lerp(-600, W + 600, E.out3(sw));
        ctx.globalAlpha = (1 - sw) * 0.7; ctx.globalCompositeOperation = "lighter";
        const g = ctx.createLinearGradient(gx - 500, 0, gx + 500, 0); g.addColorStop(0, "rgba(255,62,165,0)"); g.addColorStop(0.5, "rgba(255,210,63,0.9)"); g.addColorStop(1, "rgba(39,225,255,0)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
      }
    },
  });
})();
