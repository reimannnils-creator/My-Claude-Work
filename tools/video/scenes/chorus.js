/* Chorus scene (Design V2): "Think it, plan it, let it run" - chorus1 / chorus2 / chorus3.
 *
 * Monochrome (ink / graphite / paper) + ONE accent (signal orange). The hero is V.Presence (a cloud of square points) that morphs
 * from line to line; the lyric line is huge flat typography; every bar has one dry visual metaphor drawn with hairlines.
 * One scene for the three hooks, everything is a pure function of the time. 8 bars of 2.4 s, backdrop/layout changes every 2 bars:
 *   bars 0-1  stage      floor grid, thin light beams, tick ring   (construction drawing of the presence -> run; token rain)
 *   bars 2-3  studio     data grid, spectrum hairlines             (timeline that edits itself + crossed hand; plan sheet + checklist)
 *   bars 4-5  network    neural graph + rails                      (train of thought as a line drawing; prompt -> pixel grid -> presence)
 *   bars 6-7  finale     radial hairlines, rings, floor            (ENTER keycap pressed by the cursor block; PLAY / SING)
 * chorus1 restrained but big; chorus2 bigger (paper-white panels, ghost layers, more beams/rings, faster camera);
 * chorus3 maximal (key change: white flash + paper-white inverted bars 0-1 and the final bar, most layers, camera orbit).
 * Bar boundaries 2, 4 and 6 are camera whips between two complete worlds (left / up / zoom-through).
 */
(function () {
  "use strict";
  const V = window.V, K = V.C;
  const clamp = V.clamp, lerp = V.lerp, E = V.ease;
  const TAU = Math.PI * 2, PI = Math.PI, W = 1920, H = 1080;
  const sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor;
  const FONT = "Inter, 'Liberation Sans', sans-serif", MONO = V.MONO;
  const rnd = V.rand;
  const BAR = 2.4, BEAT = 0.6;

  /* ------------------------------------------------------------------ small helpers */
  const o3 = (k) => E.out3(clamp(k)), o5 = (k) => E.out5(clamp(k)), i2 = (k) => E.in2(clamp(k)), io = (k) => E.inOut3(clamp(k));
  const ramp = (x, a, b) => clamp((x - a) / (b - a));
  const A = (c, a) => V.rgba(c, a);
  function line(ctx, x0, y0, x1, y1, col, lw = 1.5) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
  function rect(ctx, x, y, w, h, fill, stroke, lw = 1.5, r = 4) { V.rr(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }
  function circle(ctx, x, y, r, fill, stroke, lw = 1.5) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }
  function tag(ctx, str, x, y, col, size = 14, align = "left", sp = 2, weight = 600) { V.text(ctx, str, x, y, { size, weight, font: MONO, color: col, align, spacing: sp }); }
  function gl(ctx, x, y, r, col, a) { const s = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; V.glow(ctx, x, y, r, col, a); ctx.imageSmoothingEnabled = s; }
  function sq(ctx, x, y, s) { ctx.fillRect(x - s / 2, y - s / 2, s, s); }
  function shock(ctx, x, y, tau, r0, r1, dur, col, lw = 1.5) { // expanding hairline ring
    if (tau < 0 || tau > dur) return; const k = tau / dur;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(x, y, lerp(r0, r1, E.out3(k)), 0, TAU); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); ctx.restore();
  }

  /* ------------------------------------------------------------------ theme + frame setup */
  function mkT(inv, f) { // inv 0 = dark, 1 = paper-white
    const m = (a, b) => V.mix(a, b, inv);
    return {
      inv, bg: m(f.pal.bg0, K.paper), fg: m(K.paper, K.ink), mid: m(K.mute, K.dim), line: m(K.line, V.mix(K.paper, K.mute, 0.5)),
      panel: m(K.graphite, K.white), panel2: m(K.steel, K.paper), edge: m(K.dim, K.mute), acc: K.accent, ink: K.ink, paper: K.paper,
    };
  }
  function invOf(lvl, bar) { return lvl === 2 && (bar < 2 || bar === 7) ? 1 : 0; }
  function mkC(f, bar, bs) {
    const nm = f.sec.name, lvl = nm === "chorus1" ? 0 : nm === "chorus2" ? 1 : 2;
    if (bar == null) { const st = max(0, f.sec.t); bar = clamp(floor(st / BAR), 0, 7); bs = st - bar * BAR; }
    const grp = bar >> 1, T = mkT(invOf(lvl, bar), f), TL = T.inv ? T : mkT(1, f);
    const panel = lvl === 1 ? (grp === 0 || grp === 3 ? { x0: 1080, x1: W + 600 } : grp === 1 ? { x0: -600, x1: 700 } : null) : null;
    return {
      f, t: f.t, lvl, bar, bs, bt: bs / BAR, st: bar * BAR + bs, grp, T, TL, panel,
      th: (x) => (panel && x >= panel.x0 && x <= panel.x1 ? TL : T),
      PX: lvl === 1 && (grp === 0 || grp === 3) ? 1500 : 1290,
    };
  }

  /* ------------------------------------------------------------------ audio reactive helpers */
  function eqv(f, i, n, ph = 0) {
    const h = n >> 1, k = i < h ? i : n - 1 - i, bi = 1 + floor((k / h) * 20), s = f.spec[bi] || 0;
    const raw = clamp((s - 0.3) / 0.7), mod = 0.62 + 0.38 * sin(f.t * 7 + k * 0.9 + ph);
    return clamp(0.08 + raw * raw * 0.8 * mod + 0.3 * f.kick * (1 - k / h));
  }
  function kickRings(ctx, f, cx, cy, r0, T, n = 3) { // shock-wave rings on every kick
    const k0 = f.kickN; if (k0 < 0) return;
    ctx.save(); ctx.lineWidth = 1.5;
    for (let j = 0; j < n; j++) {
      const ki = k0 - j; if (ki < 0) break; const age = f.t - V.kicks[ki]; if (age < 0 || age > 1.0) continue;
      ctx.strokeStyle = A(T.fg, 0.34 * (1 - age)); ctx.beginPath(); ctx.arc(cx, cy, r0 + E.out3(age) * 760, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
  function tickRing(ctx, f, cx, cy, r0, len, n, T, dir = 1) { // spectrum as thin radial ticks
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.t * 0.1 * dir); ctx.lineWidth = 2; ctx.strokeStyle = A(T.fg, 0.5); ctx.beginPath();
    let pk = 0, pv = -1;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, v = eqv(f, i, n, dir), l = 6 + len * v; if (v > pv) { pv = v; pk = i; } ctx.moveTo(cos(a) * r0, sin(a) * r0); ctx.lineTo(cos(a) * (r0 + l), sin(a) * (r0 + l)); }
    ctx.stroke();
    const a = (pk / n) * TAU, l = 6 + len * pv; ctx.strokeStyle = T.acc; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cos(a) * r0, sin(a) * r0); ctx.lineTo(cos(a) * (r0 + l), sin(a) * (r0 + l)); ctx.stroke();
    ctx.restore();
  }
  function specBars(ctx, f, y, n, x0, x1, maxH, T, dir = -1) { // hairline spectrum along a baseline
    const bw = (x1 - x0) / n; ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = A(T.fg, 0.5); ctx.beginPath(); let pk = 0, pv = -1;
    for (let i = 0; i < n; i++) { const v = eqv(f, i, n, 1.3), x = x0 + (i + 0.5) * bw; if (v > pv) { pv = v; pk = i; } ctx.moveTo(x, y); ctx.lineTo(x, y + dir * (6 + maxH * v)); }
    ctx.stroke(); const x = x0 + (pk + 0.5) * bw; ctx.strokeStyle = T.acc; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + dir * (6 + maxH * pv)); ctx.stroke(); ctx.restore();
  }
  function pointBurst(ctx, f, T, t0, n, ox, oy, speed, seed, life = 1.6, acc = 0.12) { // a few dozen square points (no confetti)
    const tt = f.t - t0; if (tt < 0 || tt > life) return; const k = tt / life;
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass ? T.acc : A(T.fg, 1 - k * 0.9);
      for (let i = 0; i < n; i++) {
        if ((rnd(i, seed + 3) < acc) !== !!pass) continue;
        const a = rnd(i, seed) * TAU, v = speed * (0.2 + 0.8 * rnd(i, seed + 1)), e = (1 - Math.exp(-3.2 * tt)) / 3.2;
        sq(ctx, ox + cos(a) * v * e, oy + sin(a) * v * e + 50 * tt * tt, (3 + 5 * rnd(i, seed + 2)) * (1 - k * 0.7));
      }
    }
  }

  /* ------------------------------------------------------------------ camera */
  function camera(ctx, f, C) {
    const t = f.t, L = C.lvl, bar = C.bar, bt = C.bt, bs = C.bs;
    let zoom = 1, rot = 0, dx = 0, dy = 0;
    zoom += Math.exp(-max(0, C.st - 0.1) * 3.4) * (0.07 + 0.05 * L);
    if (L === 0) {
      zoom += (bar % 2 ? 0.03 * (1 - bt) : 0.03 * bt) + 0.005 * f.pulse; rot += 0.004 * sin(t * 0.9 + bar); dx += 10 * sin(t * 0.7 + bar * 2);
    } else if (L === 1) {
      zoom += 0.028 * sin(bt * PI) + 0.01 * f.pulse + 0.008 * f.kick; rot += 0.012 * sin(t * 1.6 + bar) + 0.035 * (bar % 2 ? 1 : -1) * Math.exp(-bs * 8);
      dx += 22 * sin(t * 1.3 + bar * 2) + 8 * (rnd(f.kickN, 3) - 0.5) * 2 * f.kick; dy += 12 * sin(t * 1.9) + 6 * (rnd(f.kickN, 4) - 0.5) * 2 * f.kick;
    } else {
      zoom += 0.02 * f.pulse + 0.025 * f.kick + 0.03 * sin(bt * PI) + (bar === 7 ? 0.04 * bt : 0);
      rot += 0.03 * sin(t * 0.8) + 0.05 * (bar % 2 ? 1 : -1) * Math.exp(-bs * 6) + (bar === 6 ? 0.02 * sin(bt * TAU) : 0);
      dx += 30 * sin(t * 1.1) + 10 * (rnd(f.kickN, 3) - 0.5) * 2 * f.kick; dy += 18 * sin(t * 1.7 + 1) + 8 * (rnd(f.kickN, 4) - 0.5) * 2 * f.kick;
    }
    if (bar === 7) zoom += (0.012 + 0.012 * L) * ramp(bs, 1.8, 2.4);
    ctx.translate(W / 2 + dx, H / 2 + dy); ctx.rotate(rot); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -H / 2);
  }

  /* ------------------------------------------------------------------ backdrops */
  function gridLines(ctx, T, a, n = 13) { // visible 12-column grid
    ctx.save(); ctx.strokeStyle = A(T.fg, a); ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i < n; i++) { const x = 96 + i * ((W - 192) / (n - 1)); ctx.moveTo(x, -200); ctx.lineTo(x, H + 200); }
    ctx.stroke(); ctx.restore();
  }
  function cornerMarks(ctx, T) {
    ctx.save(); ctx.strokeStyle = A(T.fg, 0.5); ctx.lineWidth = 1.5; ctx.beginPath();
    for (const [x, y] of [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]]) { ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y); ctx.moveTo(x, y - 10); ctx.lineTo(x, y + 10); }
    ctx.stroke(); ctx.restore();
  }
  function dust(ctx, f, T, n, seed) { // slow drifting square points as texture
    ctx.fillStyle = A(T.fg, 0.45);
    for (let i = 0; i < n; i++) { const v = 8 + rnd(i, seed) * 22, y = ((rnd(i, seed + 1) * (H + 80) - f.t * v) % (H + 80) + (H + 80)) % (H + 80) - 40, x = rnd(i, seed + 2) * W; sq(ctx, x, y, 1.5 + 2 * rnd(i, seed + 3)); }
  }
  function floorGrid(ctx, f, T, hz, speed, nv = 13) { // perspective floor, hairlines
    ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = A(T.fg, 0.2); ctx.beginPath();
    for (let i = -nv; i <= nv; i++) { ctx.moveTo(W / 2 + i * 26, hz); ctx.lineTo(W / 2 + i * 380, H + 100); }
    const ph = V.fract(f.beat * 0.5 * speed);
    for (let k = 0; k < 9; k++) { const z = (k + ph) / 9, y = hz + (H + 100 - hz) * z * z; ctx.moveTo(-300, y); ctx.lineTo(W + 300, y); }
    ctx.stroke(); line(ctx, -300, hz, W + 300, hz, A(T.fg, 0.4), 1.5); ctx.restore();
  }
  function beams(ctx, f, C, n, T, len = 980) { // thin white light lines + a very faint cone
    const t = f.t, lv = C.lvl;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = (W / (n + 1)) * (i + 1), sway = sin(t * (0.7 + lv * 0.4) + i * 1.7) * (0.2 + 0.08 * lv) + (i - (n - 1) / 2) * -0.07;
      const ang = lv === 2 ? sin(t * (i % 2 ? 0.9 : -0.9) * 0.8 + i * 1.3) * 0.8 : sway, ex = x + sin(ang) * len, ey = cos(ang) * len, wd = 90 + 40 * lv;
      ctx.fillStyle = A(T.fg, 0.04 + 0.03 * f.pulse); ctx.beginPath(); ctx.moveTo(x - 3, 0); ctx.lineTo(x + 3, 0); ctx.lineTo(ex + wd * cos(ang), ey + wd * sin(ang) * 0 + wd * 0.2); ctx.lineTo(ex - wd * cos(ang), ey - wd * 0.2); ctx.closePath(); ctx.fill();
      line(ctx, x, 0, ex, ey, A(T.fg, 0.2 + 0.14 * f.pulse), 1.5);
      ctx.fillStyle = T.fg; sq(ctx, x, 6, 8);
    }
    ctx.restore();
  }
  const NN_X = [150, 520, 890, 1260, 1630], NN_N = [5, 6, 5, 6, 5], NN = [];
  NN_X.forEach((x, l) => { for (let i = 0; i < NN_N[l]; i++) NN.push({ x: x + (rnd(l * 9 + i, 5) - 0.5) * 70, y: 300 + (i + 0.5) * (440 / NN_N[l]) + (rnd(l * 9 + i, 6) - 0.5) * 36, l }); });
  function neuralNet(ctx, f, T) { // hairline neural graph, signals travel along the edges
    ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = A(T.fg, 0.1); ctx.beginPath();
    for (const a of NN) for (const b of NN) if (b.l === a.l + 1) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    ctx.stroke();
    ctx.strokeStyle = A(T.fg, 0.4); ctx.fillStyle = T.bg; ctx.lineWidth = 1.5;
    for (const n of NN) { ctx.beginPath(); ctx.rect(n.x - 6, n.y - 6, 12, 12); ctx.fill(); ctx.stroke(); }
    for (let j = 0; j < 14; j++) {
      const per = 2.4, ph = ((f.t + rnd(j, 15) * per) % per) / per * 4, l = min(3, floor(ph)), fr = ph - l;
      const la = NN.filter((n) => n.l === l), lb = NN.filter((n) => n.l === l + 1), a = la[floor(rnd(j * 7 + l, 16) * la.length)], b = lb[floor(rnd(j * 7 + l, 17) * lb.length)];
      ctx.fillStyle = j === 3 ? T.acc : T.fg; sq(ctx, lerp(a.x, b.x, fr), lerp(a.y, b.y, fr), j === 3 ? 8 : 5);
    }
    ctx.restore();
  }
  function sunburst(ctx, f, C, cx, cy, n, T) { // radial hairlines + concentric rings
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.t * 0.05 * (1 + C.lvl)); ctx.strokeStyle = A(T.fg, 0.1); ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; ctx.moveTo(cos(a) * 260, sin(a) * 260); ctx.lineTo(cos(a) * 1500, sin(a) * 1500); }
    ctx.stroke(); ctx.restore();
    ctx.save(); ctx.strokeStyle = A(T.fg, 0.14); ctx.lineWidth = 1; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(cx, cy, 380 + i * 190 + 12 * sin(f.t * 0.8 + i), 0, TAU); ctx.stroke(); } ctx.restore();
  }

  /* ------------------------------------------------------------------ the presence */
  function pres(ctx, f, C, o, T) {
    T = T || C.T; const lit = T.inv > 0.5, boost = C.lvl;
    V.Presence.draw(ctx, Object.assign({
      t: f.t, energy: 0.3 + 0.5 * f.a.rms, speak: f.a.vox, kick: f.kick, spec: f.spec, halo: 1 + 0.4 * boost, glow: lit ? 0 : 0.8, dot: 1.45,
      color: lit ? K.ink : K.paper, accentFrac: 0.05 + 0.01 * boost,
    }, o));
  }

  /* ================================================================== PROPS ================================================================== */

  /* ---- bar 0: think -> plan (construction drawing of the presence) -> run ---- */
  function bracket(ctx, x, y, sx, sy, len) { ctx.beginPath(); ctx.moveTo(x + sx * len, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * len); ctx.stroke(); }
  function dim(ctx, x0, y0, x1, y1, label, T, p, vertical) { // dimension line with end ticks and a label
    if (p <= 0) return; const mx = lerp(x0, x1, 0.5), my = lerp(y0, y1, 0.5), ex = lerp(mx, x1, p), ey = lerp(my, y1, p), sx = lerp(mx, x0, p), sy = lerp(my, y0, p);
    ctx.save(); ctx.strokeStyle = A(T.fg, 0.7); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
    const nx = vertical ? 10 : 0, ny = vertical ? 0 : 10; ctx.moveTo(sx - nx, sy - ny); ctx.lineTo(sx + nx, sy + ny); ctx.moveTo(ex - nx, ey - ny); ctx.lineTo(ex + nx, ey + ny); ctx.stroke(); ctx.restore();
    if (p > 0.6) { ctx.save(); ctx.fillStyle = T.bg; const w = label.length * 9 + 16; ctx.fillRect(mx - w / 2, my - 11, w, 22); ctx.restore(); tag(ctx, label, mx, my + 5, T.fg, 14, "center", 1); }
  }
  function propDraft(ctx, f, C) {
    const bs = C.bs, T = C.th(C.PX), px = C.PX, py = 540, R = 300 + 20 * C.lvl, p = ramp(bs, 0.4, 1.6), bk = o5((bs - 0.1) / 0.5);
    const bx0 = px - R * 1.5, bx1 = px + R * 1.5, by0 = py - R * 1.25, by1 = py + R * 1.25;
    ctx.save();
    ctx.strokeStyle = A(T.fg, 0.8 * bk); ctx.lineWidth = 2; const g = (1 - bk) * 40;
    bracket(ctx, bx0 - g, by0 - g, 1, 1, 46); bracket(ctx, bx1 + g, by0 - g, -1, 1, 46); bracket(ctx, bx0 - g, by1 + g, 1, -1, 46); bracket(ctx, bx1 + g, by1 + g, -1, -1, 46);
    // crosshair + construction circle with ticks
    ctx.strokeStyle = A(T.fg, 0.3); ctx.lineWidth = 1; ctx.setLineDash([3, 9]);
    line(ctx, px - R * 1.5 * p, py, px + R * 1.5 * p, py, A(T.fg, 0.3), 1); line(ctx, px, py - R * 1.25 * p, px, py + R * 1.25 * p, A(T.fg, 0.3), 1); ctx.setLineDash([]);
    if (p > 0) { ctx.strokeStyle = A(T.fg, 0.4); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, R * 1.04, -PI / 2, -PI / 2 + TAU * p); ctx.stroke(); ctx.beginPath(); for (let i = 0; i < 24 * p; i++) { const a = (i / 24) * TAU - PI / 2; ctx.moveTo(px + cos(a) * R * 1.04, py + sin(a) * R * 1.04); ctx.lineTo(px + cos(a) * R * 1.1, py + sin(a) * R * 1.1); } ctx.stroke(); }
    ctx.restore();
    dim(ctx, px - R, by1 + 36, px + R, by1 + 36, "D 600 px", T, ramp(bs, 0.7, 1.3), false);
    dim(ctx, bx0 - 36, py - R, bx0 - 36, py + R, "R 300", T, ramp(bs, 0.9, 1.5), true);
    tag(ctx, "FIG.01  PRESENCE / DRAFT", bx0, by0 - 18, A(T.fg, 0.8 * bk), 13);
    tag(ctx, `N=1500   R=${R}`, bx1, by0 - 18, A(T.fg, 0.8 * bk), 13, "right");
    tag(ctx, `X ${px.toFixed(1)}   Y ${py.toFixed(1)}   T ${f.t.toFixed(2)}`, bx0, by1 + 76, A(T.mid, 0.9 * bk), 13);
    // run: accent progress bar + execution counter
    const run = ramp(bs, 1.8, 2.4);
    if (bs > 1.75) {
      rect(ctx, bx0, by1 + 100, bx1 - bx0, 8, null, A(T.fg, 0.6), 1.5, 0); ctx.fillStyle = T.acc; ctx.fillRect(bx0, by1 + 100, (bx1 - bx0) * run, 8);
      tag(ctx, `RUN  ${String(floor(run * 1000)).padStart(4, "0")}`, bx1, by1 + 134, T.fg, 14, "right");
    }
  }
  function speedLines(ctx, f, T, a, seed) {
    const t = f.t; ctx.save(); ctx.lineCap = "butt";
    for (let i = 0; i < 28; i++) {
      const y = 110 + rnd(i, seed) * 850, sp = 2400 + rnd(i, seed + 1) * 2600, len = 220 + rnd(i, seed + 2) * 520;
      const x = W + 300 - ((t * sp + rnd(i, seed + 3) * 4000) % (W + 900));
      line(ctx, x, y, x + len, y, A(i % 9 === 0 ? T.acc : T.fg, a * (0.25 + 0.5 * rnd(i, seed + 4))), 1.5);
    }
    ctx.restore();
  }

  /* ---- bar 1: tokens fall and pile up (flat rectangles with monospace text) ---- */
  const TOK = ["the", "ing", "un", "a", "0x", "fn", "<eos>", "think", "plan", "run", "tok", "{", "}", "1337", "and", "play", "beat", "light", "sing", "ed", "\"", "model", "git", "if", "=>", "scene", "frame", "[0]"];
  function chipSprite(k, light) {
    return V.cache(`chchip2_${k}_${light ? 1 : 0}`, 180, 64, (g, w, h) => {
      const acc = k % 9 === 4, fill = acc ? K.accent : light ? K.white : K.steel, txt = acc ? K.ink : light ? K.ink : K.paper;
      g.fillStyle = fill; V.rr(g, 2, 2, w - 4, h - 4, 4); g.fill(); g.lineWidth = 1.5; g.strokeStyle = acc ? K.accentDim : light ? K.dim : K.dim; g.stroke();
      g.font = `600 28px ${MONO}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = txt; g.fillText(TOK[k % TOK.length], w / 2, h / 2 + 2);
    });
  }
  const NTOK = 130, FLOOR_TOK = [];
  for (let i = 0; i < NTOK; i++) FLOOR_TOK.push({ i, x: 40 + rnd(i, 21) * 1840, y: 858 + rnd(i, 22) * 84, k: floor(rnd(i, 23) * 28), r: (rnd(i, 24) - 0.5) * 0.5 });
  const TOK_SORTED = [60, 90, 130].map((n) => FLOOR_TOK.slice(0, n).sort((a, b) => a.y - b.y));
  function propTokens(ctx, f, C) {
    const bs = C.bs, g = 3000, n = [60, 90, 130][C.lvl], lst = TOK_SORTED[C.lvl], T = C.T;
    ctx.save();
    line(ctx, 0, 952, W, 952, A(T.fg, 0.28), 1.5); line(ctx, 0, 846, W, 846, A(T.fg, 0.1), 1);
    for (const Tk of lst) {
      const ts = (Tk.i / n) * 2.05 - 0.1, tau = bs - ts; if (tau < 0) continue;
      const sc = 0.6 + (Tk.y - 858) / 84 * 0.4, fall = Math.sqrt((2 * (Tk.y + 80)) / g);
      let y, rot = Tk.r;
      if (tau < fall) { y = -80 + 0.5 * g * tau * tau; rot = Tk.r + (fall - tau) * (Tk.i % 2 ? 0.8 : -0.8); }
      else {
        let u = tau - fall, v = g * fall * 0.4, off = 0, k = 0;
        while (k < 4) { const d = (2 * v) / g; if (u < d) { off = v * u - 0.5 * g * u * u; break; } u -= d; v *= 0.4; k++; }
        y = Tk.y - off - 18 * f.kick * (0.4 + 0.6 * rnd(Tk.i, 25));
      }
      const th = C.th(Tk.x); ctx.save(); ctx.translate(Tk.x, y); ctx.rotate(rot); ctx.scale(sc, sc); ctx.drawImage(chipSprite(Tk.k, th.inv > 0.5), -90, -32); ctx.restore();
    }
    ctx.restore();
  }

  /* ---- bar 2: a timeline that edits itself, the hand that is not needed ---- */
  function drawHandOutline(ctx, x, y, s, T) { // line drawing of an open hand (union outline), crossed out by the caller
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.beginPath(); V.rr(ctx, -66, -64, 132, 138, 30); ctx.moveTo(0, 0);
    const cap = (cx, top, wd, len) => { ctx.moveTo(cx + wd / 2, top + len); ctx.arc(cx, top + wd / 2, wd / 2, 0, PI, true); ctx.lineTo(cx - wd / 2, top + len); ctx.closePath(); };
    cap(-54, -176, 30, 130); cap(-18, -216, 30, 160); cap(18, -204, 30, 150); cap(54, -170, 28, 120);
    const th = -1.0, c = cos(th), sn = sin(th), tx = -58, ty = 30, tw = 34, tl = 120, P = (px, py) => [tx + px * c - py * sn, ty + px * sn + py * c];
    const a0 = P(-tw / 2, 0), a1 = P(tw / 2, 0), b0 = P(-tw / 2, -tl), cc = P(0, -tl);
    ctx.moveTo(a0[0], a0[1]); ctx.lineTo(b0[0], b0[1]); ctx.arc(cc[0], cc[1], tw / 2, th + PI, th, false); ctx.lineTo(a1[0], a1[1]); ctx.closePath();
    ctx.strokeStyle = T.fg; ctx.lineWidth = 2.2 * 2 / s; ctx.lineJoin = "round"; ctx.stroke(); ctx.fillStyle = T.bg; ctx.fill();
    ctx.restore();
  }
  function propEditor(ctx, f, C) {
    const bs = C.bs, t = f.t, T = C.T, x0 = C.lvl === 1 ? 760 : 112, x1 = 1808, y0 = 650, h = 250;
    const k = o5(bs / 0.45); ctx.save(); ctx.translate(0, (1 - k) * 280);
    rect(ctx, x0, y0, x1 - x0, h, T.panel, T.line, 1.5, 4);
    line(ctx, x0, y0 + 38, x1, y0 + 38, T.line, 1);
    tag(ctx, "TIMELINE  /  SESSION 0001", x0 + 18, y0 + 25, T.mid, 13);
    tag(ctx, "INPUT  NONE", x1 - 18, y0 + 25, T.fg, 13, "right"); ctx.fillStyle = T.acc; sq(ctx, x1 - 140, y0 + 20, 8);
    const tx0 = x0 + 18, tw = x1 - x0 - 36, ty0 = y0 + 52, rh = 44;
    ctx.save(); ctx.beginPath(); ctx.rect(tx0, ty0 - 4, tw, 4 * rh + 4); ctx.clip();
    const scroll = (f.t * 120) % 200;
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = A(T.fg, r % 2 ? 0.025 : 0.05); ctx.fillRect(tx0, ty0 + r * rh, tw, rh - 4);
      for (let c = -1; c < 12; c++) {
        const id = c + floor((f.t * 120) / 200) + r * 31, w2 = 110 + rnd(id, 31 + r) * 160, cx0 = tx0 + c * 200 + 20 - scroll + r * 38 + rnd(id, 33) * 60, solid = rnd(id, 35) > 0.82;
        rect(ctx, cx0, ty0 + r * rh + 4, w2, rh - 12, solid ? T.fg : V.mix(T.panel, T.fg, 0.14), solid ? null : V.mix(T.panel, T.fg, 0.4), 1, 3);
        ctx.fillStyle = A(solid ? T.panel : T.fg, 0.5); for (let q = 0; q < w2 / 16; q++) { const hh = 4 + 14 * rnd(id * 7 + q, 34); ctx.fillRect(cx0 + 10 + q * 16, ty0 + r * rh + 4 + (rh - 12) / 2 - hh / 2, 3, hh); }
      }
    }
    ctx.restore();
    const phx = tx0 + 70 + ((f.t * 90) % (tw - 140));
    ctx.fillStyle = T.acc; ctx.fillRect(phx - 1, y0 + 40, 2.5, 4 * rh + 14); ctx.beginPath(); ctx.moveTo(phx - 8, y0 + 40); ctx.lineTo(phx + 8, y0 + 40); ctx.lineTo(phx, y0 + 54); ctx.closePath(); ctx.fill();
    // ghost cursor (outline arrow) + label
    const cxp = tx0 + tw * (0.2 + 0.6 * (0.5 + 0.5 * sin(t * 1.7))), cyp = ty0 + rh * (1.0 + 1.6 * (0.5 + 0.5 * sin(t * 2.6 + 1))), pr = V.fract(f.beat) < 0.2 ? 0.88 : 1;
    ctx.save(); ctx.translate(cxp, cyp); ctx.scale(pr, pr); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 40); ctx.lineTo(10, 31); ctx.lineTo(18, 50); ctx.lineTo(26, 46); ctx.lineTo(18, 28); ctx.lineTo(32, 27); ctx.closePath(); ctx.fillStyle = T.bg; ctx.fill(); ctx.strokeStyle = T.fg; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
    rect(ctx, cxp + 28, cyp + 38, 92, 24, T.bg, T.fg, 1.2, 2); tag(ctx, "MODEL", cxp + 74, cyp + 55, T.fg, 12, "center", 1);
    ctx.restore();
    // crossed-out hand + zero counters
    const hp = o5((bs - 1.2) / 0.4), hx = 930, hy = 420;
    if (hp > 0) { ctx.save(); ctx.globalAlpha = hp; drawHandOutline(ctx, hx, hy + (1 - hp) * 30, 0.85, T); ctx.restore(); }
    if (bs > 1.75) { const sk = o5((bs - 1.75) / 0.25), R = 150; ctx.save(); ctx.translate(hx, hy - 10); ctx.strokeStyle = T.fg; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R * sk, 0, TAU); ctx.stroke(); line(ctx, -R * 0.72 * sk, -R * 0.72 * sk, R * 0.72 * sk, R * 0.72 * sk, T.acc, 5); ctx.restore(); }
    if (bs > 0.45) { const a = ramp(bs, 0.45, 0.7); ctx.save(); ctx.globalAlpha = a; ctx.textAlign = "right"; V.text(ctx, "KEYSTROKES  0     CLICKS  0     OPERATORS  0", x1, 590, { size: 20, weight: 600, font: MONO, color: T.fg, align: "right", spacing: 1 }); ctx.restore(); }
  }

  /* ---- bar 3: the plan (route chart + checklist) ---- */
  function propPlan(ctx, f, C) {
    const bs = C.bs, t = f.t, T = C.T, sx0 = C.lvl === 1 ? 790 : 900, sy0 = 520, sw = 500, sh = 380, paper = T.inv > 0.5 ? K.white : K.paper;
    const bp = o5(bs / 0.45); ctx.save(); ctx.translate(0, (1 - bp) * 400);
    rect(ctx, sx0, sy0, sw, sh, paper, null, 0, 3);
    const ink = K.ink, dimc = V.mix(K.paper, K.ink, 0.65);
    tag(ctx, "ROUTE  /  v1", sx0 + 20, sy0 + 30, ink, 13); tag(ctx, `STEP ${min(5, 1 + floor(bs / 0.5))}/5`, sx0 + sw - 20, sy0 + 30, ink, 13, "right");
    const cx = sx0 + 40, cy = sy0 + 60, cw = sw - 80, ch = sh - 110;
    ctx.strokeStyle = A(ink, 0.14); ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i <= 8; i++) { ctx.moveTo(cx + (cw / 8) * i, cy); ctx.lineTo(cx + (cw / 8) * i, cy + ch); } for (let i = 0; i <= 5; i++) { ctx.moveTo(cx, cy + (ch / 5) * i); ctx.lineTo(cx + cw, cy + (ch / 5) * i); } ctx.stroke();
    ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + ch); ctx.lineTo(cx + cw, cy + ch); ctx.stroke();
    const path = [[0, 0.9], [0.18, 0.7], [0.36, 0.78], [0.55, 0.4], [0.75, 0.52], [1, 0.1]].map(([a, b]) => [cx + cw * a, cy + ch * b]);
    const prog = clamp(bs / 1.9) * (path.length - 1), i0 = min(floor(prog), path.length - 2), fr = prog - i0;
    ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i <= i0; i++) ctx.lineTo(path[i][0], path[i][1]); ctx.lineTo(lerp(path[i0][0], path[i0 + 1][0], fr), lerp(path[i0][1], path[i0 + 1][1], fr)); ctx.stroke();
    ctx.setLineDash([4, 8]); ctx.strokeStyle = A(ink, 0.35); ctx.lineWidth = 1.5; ctx.beginPath(); path.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = ink; for (let i = 0; i < path.length; i++) { if (i <= i0) sq(ctx, path[i][0], path[i][1], 9); }
    const mx = lerp(path[i0][0], path[i0 + 1][0], fr), my = lerp(path[i0][1], path[i0 + 1][1], fr); ctx.fillStyle = T.acc; sq(ctx, mx, my, 14);
    const fl = o5((bs - 1.2) / 0.4), fx = path[5][0], fy = path[5][1]; // pennant at the destination
    if (fl > 0) { line(ctx, fx, fy, fx, fy - 70 * fl, ink, 2.5); ctx.fillStyle = T.acc; ctx.beginPath(); ctx.moveTo(fx, fy - 70 * fl); ctx.lineTo(fx + 40 * fl, fy - 56 * fl); ctx.lineTo(fx, fy - 42 * fl); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    const cp = o5((bs - 0.15) / 0.45), lx0 = 1398, lw = 410; ctx.save(); ctx.translate(0, (1 - cp) * 500);
    rect(ctx, lx0, 520, lw, 380, T.panel, T.line, 1.5, 4); tag(ctx, "CHECKLIST", lx0 + 22, 556, T.mid, 13);
    ["read the brief", "map every beat", "draw the frames", "press play"].forEach((s, i) => {
      const yy = 612 + i * 66, t0 = [0.65, 1.2, 1.8, 2.25][i], done = bs > t0, tk = o5((bs - t0) / 0.2);
      rect(ctx, lx0 + 22, yy - 20, 36, 36, done ? T.fg : null, T.fg, 1.5, 3);
      if (done) { ctx.save(); ctx.translate(lx0 + 40, yy - 2); ctx.scale(tk, tk); ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-2, 8); ctx.lineTo(11, -9); ctx.strokeStyle = T.panel; ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore(); }
      tag(ctx, s.toUpperCase(), lx0 + 78, yy + 6, done ? T.fg : T.mid, 18, "left", 1);
    });
    ctx.restore();
  }

  /* ---- bar 4: train of thought on neural-network rails (line drawing) ---- */
  const RAIL = [[-420, 905], [200, 905], [520, 800], [900, 850], [1240, 940], [1580, 860], [1900, 790], [2500, 790]];
  const RLEN = [0]; for (let i = 1; i < RAIL.length; i++) RLEN.push(RLEN[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][1] - RAIL[i - 1][1]));
  function railAt(s) {
    s = clamp(s, 0, RLEN[RLEN.length - 1] - 0.01); let i = 1; while (i < RAIL.length - 1 && RLEN[i] < s) i++;
    const k = (s - RLEN[i - 1]) / (RLEN[i] - RLEN[i - 1]); return [lerp(RAIL[i - 1][0], RAIL[i][0], k), lerp(RAIL[i - 1][1], RAIL[i][1], k)];
  }
  function railPose(s) { const a = railAt(s - 50), b = railAt(s + 50), m = railAt(s); return { x: m[0], y: m[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
  function railsImage() { // static rails: two hairlines + sleepers, cached
    return V.cache("chrails2", 2100, 460, (g) => {
      g.translate(100, -600); g.lineCap = "butt"; g.lineJoin = "round";
      const L = RLEN[RLEN.length - 1];
      g.strokeStyle = A(K.mute, 0.55); g.lineWidth = 1.5; g.beginPath();
      for (let s = 0; s < L; s += 34) { const p = railPose(s), nx = -sin(p.a), ny = cos(p.a); g.moveTo(p.x + nx * 4, p.y + ny * 4); g.lineTo(p.x + nx * 34, p.y + ny * 34); }
      g.stroke();
      for (const off of [0, 9]) { g.beginPath(); for (let s = 0; s <= L; s += 8) { const p = railPose(s), nx = -sin(p.a), ny = cos(p.a); const x = p.x + nx * off, y = p.y + ny * off; s ? g.lineTo(x, y) : g.moveTo(x, y); } g.strokeStyle = K.paper; g.lineWidth = off ? 1.5 : 2.5; g.stroke(); }
    });
  }
  function drawRails(ctx, f, C) {
    const T = C.T, L = RLEN[RLEN.length - 1];
    ctx.save();
    ctx.globalAlpha = 0.3; ctx.lineWidth = 1; ctx.strokeStyle = T.fg; ctx.beginPath();
    for (let i = 0; i < RAIL.length - 1; i++) for (let j = i + 1; j < min(RAIL.length, i + 4); j++) { ctx.moveTo(RAIL[i][0], RAIL[i][1] + 40); ctx.lineTo(RAIL[j][0], RAIL[j][1] + 40 + (j - i) * 14); }
    ctx.stroke(); ctx.globalAlpha = 1;
    ctx.drawImage(railsImage(), -100, 600);
    for (let i = 1; i < RAIL.length - 1; i++) { const n = RAIL[i]; ctx.fillStyle = T.bg; ctx.strokeStyle = T.fg; ctx.lineWidth = 2; ctx.beginPath(); ctx.rect(n[0] - 9, n[1] + 14, 18, 18); ctx.fill(); ctx.stroke(); tag(ctx, "N" + String(i).padStart(2, "0"), n[0], n[1] + 56, T.mid, 12, "center", 1); }
    for (let k = 0; k < 40; k++) { const s = ((k * 97 + f.t * 380) % L), p = railPose(s); ctx.fillStyle = k === 7 ? T.acc : A(T.fg, 0.7); sq(ctx, p.x - sin(p.a) * 62, p.y + cos(p.a) * 62, k === 7 ? 8 : 4); }
    ctx.restore();
  }
  function drawLoco(ctx, f, w, T) { // line drawing of a steam locomotive facing +x, origin = rail contact below the centre
    const fg = T.fg, fillc = T.bg; ctx.lineJoin = "round"; ctx.lineWidth = 2;
    for (const [wx, wr] of [[-70, 36], [10, 36], [86, 28]]) {
      ctx.save(); ctx.translate(wx, -wr - 4); ctx.rotate(w / wr); circle(ctx, 0, 0, wr, fillc, fg, 2.2); circle(ctx, 0, 0, wr * 0.22, null, fg, 1.5);
      ctx.beginPath(); for (let i = 0; i < 6; i++) { ctx.moveTo(0, 0); ctx.lineTo(cos(i * PI / 3) * wr * 0.9, sin(i * PI / 3) * wr * 0.9); } ctx.strokeStyle = A(fg, 0.7); ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
    }
    line(ctx, -70, -40, 10, -40 + sin(w * 0.7) * 4, fg, 3);
    rect(ctx, -118, -170, 200, 100, fillc, fg, 2.2, 6); ctx.strokeStyle = A(fg, 0.6); ctx.lineWidth = 1.2; ctx.beginPath(); for (const x of [-70, -22, 26]) { ctx.moveTo(x, -170); ctx.lineTo(x, -70); } ctx.stroke();
    rect(ctx, 70, -158, 36, 84, fillc, fg, 2.2, 4);
    rect(ctx, -150, -230, 96, 160, fillc, fg, 2.2, 4); rect(ctx, -132, -208, 60, 56, null, fg, 1.5, 3); ctx.fillStyle = fg; ctx.fillRect(-166, -246, 128, 12);
    ctx.beginPath(); ctx.moveTo(30, -168); ctx.lineTo(26, -222); ctx.lineTo(70, -222); ctx.lineTo(66, -168); ctx.closePath(); ctx.fillStyle = fillc; ctx.fill(); ctx.strokeStyle = fg; ctx.lineWidth = 2.2; ctx.stroke(); ctx.fillStyle = fg; ctx.fillRect(14, -236, 64, 12);
    ctx.beginPath(); ctx.moveTo(100, -60); ctx.lineTo(150, -20); ctx.lineTo(96, -20); ctx.closePath(); ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.stroke();
    circle(ctx, 112, -128, 9, fg, null); ctx.fillStyle = T.acc; sq(ctx, -102, -190, 12);
  }
  function drawWagon(ctx, f, w, k, T) {
    for (const wx of [-60, 56]) { ctx.save(); ctx.translate(wx, -30); ctx.rotate(w / 26); circle(ctx, 0, 0, 26, T.bg, T.fg, 2); line(ctx, 0, 0, 0, -20, T.fg, 1.5); ctx.restore(); }
    rect(ctx, -112, -118, 224, 78, T.bg, T.fg, 2.2, 4); ctx.strokeStyle = A(T.fg, 0.4); ctx.lineWidth = 1; ctx.beginPath(); for (let x = -90; x < 112; x += 28) { ctx.moveTo(x, -118); ctx.lineTo(x - 20, -40); } ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(-66 + i * 66, -136 + 2 * sin(f.t * 5 + i + k)); ctx.drawImage(chipSprite(k * 3 + i + 3, T.inv > 0.5), -40, -14, 80, 28); ctx.restore(); }
  }
  function propTrain(ctx, f, C, tOff) {
    const bs = C.bs + tOff, nCar = C.lvl === 2 ? 3 : 2, T = C.T;
    ctx.save();
    drawRails(ctx, f, C);
    const s0 = 60 + (bs + 0.3) * 760, TS = 1.3, SP = 300 * TS;
    for (let c = nCar; c >= 0; c--) {
      const p = railPose(s0 - c * SP); ctx.save(); ctx.translate(p.x, p.y - 4 + (c === 0 ? -4 * f.pulse : 0)); ctx.rotate(p.a); ctx.scale(TS, TS);
      if (c === 0) drawLoco(ctx, f, s0 / TS, T); else drawWagon(ctx, f, (s0 - c * SP) / TS, c, T); ctx.restore();
      if (c > 0) { const q = railPose(s0 - c * SP + 150 * TS); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.scale(TS, TS); line(ctx, -2, -30, 70, -30, T.fg, 3); ctx.restore(); }
    }
    const ICON = ["?", "...", "{}", "+1", "!", "</>"];
    for (let j = 0; j < 12; j++) { // thought-bubble smoke: one hollow puff per beat from the chimney
      const ts = -0.6 + j * BEAT, tau = bs - ts; if (tau < 0 || tau > 1.9) continue;
      const pp = railPose(60 + (ts + 0.3) * 760), x = pp.x + 52 * TS * cos(pp.a) - tau * 70 + sin(tau * 3 + j) * 14, y = pp.y - 246 * TS - tau * 140, r = (24 + tau * 22) * min(1, tau * 8), al = clamp(1.9 - tau);
      ctx.save(); ctx.globalAlpha = clamp(al * 2) * 0.9; circle(ctx, x, y, r, T.bg, T.fg, 1.8); circle(ctx, x - r * 0.9, y + r * 1.15, r * 0.22, T.bg, T.fg, 1.5);
      ctx.fillStyle = T.fg; ctx.font = `600 ${r * 0.8}px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(ICON[j % ICON.length], x, y + 1); ctx.restore();
    }
    ctx.restore();
  }

  /* ---- bar 5: prompt -> pixel grid -> presence; moon, points, tiny film frame ---- */
  function drawMoon(ctx, x, y, r, T) { // crescent as two hairline arcs
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = T.fg; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, r, PI * 0.38, PI * 1.62, false); ctx.stroke();
    ctx.beginPath(); ctx.arc(r * 0.42, -r * 0.08, r * 0.78, PI * 1.5, PI * 0.5, true); ctx.stroke(); ctx.restore();
  }
  function drawFilm(ctx, x, y, s, T, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); rect(ctx, -112, -64, 224, 128, T.bg, T.fg, 2, 3);
    for (let i = 0; i < 7; i++) { ctx.fillStyle = A(T.fg, 0.7); ctx.fillRect(-100 + i * 32, -58, 14, 7); ctx.fillRect(-100 + i * 32, 51, 14, 7); }
    ctx.strokeStyle = A(T.fg, 0.6); ctx.lineWidth = 1.5; ctx.strokeRect(-92, -42, 184, 84); ctx.beginPath(); ctx.moveTo(-92, 30); ctx.lineTo(-50, -6); ctx.lineTo(-8, 22); ctx.lineTo(36, -22); ctx.lineTo(92, 30); ctx.stroke();
    ctx.fillStyle = T.acc; ctx.beginPath(); ctx.moveTo(-10, -16); ctx.lineTo(16, 0 + 2 * sin(t * 3)); ctx.lineTo(-10, 16); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function propDream(ctx, f, C) {
    const bs = C.bs, t = f.t, T = C.th(C.PX), px = C.PX, py = 500, txt = "a dream of pixels";
    const fw = 640, fh = 84, fx = px - fw / 2, fy = py - fh / 2, enter = o5(bs / 0.35), ta = 1 - ramp(bs, 0.7, 1.0);
    if (ta > 0.01) {
      ctx.save(); ctx.globalAlpha = ta * enter; ctx.translate(0, (1 - enter) * 60); rect(ctx, fx, fy, fw, fh, T.panel, T.fg, 2, 4);
      tag(ctx, "PROMPT", fx, fy - 14, T.mid, 13); tag(ctx, "> " + V.typed(txt, 0.1, 15, bs) + (V.blink(t, 2) ? "_" : ""), fx + 22, fy + 53, T.fg, 30, "left", 0, 500); ctx.restore();
    }
    const items = [{ t0: 1.4, x: C.lvl === 1 ? 760 : 1690, y: 250, kind: "moon" }, { t0: 1.65, x: px - 330, y: 770, kind: "film" }];
    for (const it of items) { const k = o5((bs - it.t0) / 0.5); if (k <= 0.01) continue; const x = lerp(px, it.x, k), y = lerp(py, it.y, k) + 8 * sin(t * 1.6 + it.x); ctx.save(); ctx.globalAlpha = k; if (it.kind === "moon") drawMoon(ctx, x, y, 62 * k, T); else drawFilm(ctx, x, y, 0.9 * k, T, t); ctx.restore(); }
    ctx.fillStyle = T.fg; for (let i = 0; i < 9; i++) { const st = 1.5 + i * 0.14, k = o5((bs - st) / 0.4); if (k <= 0.01) continue; const a = rnd(i, 71) * TAU, r = 380 + rnd(i, 72) * 200; ctx.globalAlpha = k * (0.4 + 0.5 * (0.5 + 0.5 * sin(t * 3 + i * 2))); ctx.fillStyle = i === 4 ? T.acc : T.fg; sq(ctx, px + cos(a) * r, py + sin(a) * r * 0.7, 3 + 3 * rnd(i, 73)); } ctx.globalAlpha = 1;
  }

  /* ---- bar 6: ENTER keycap, pressed by the cursor block ---- */
  const T_PRESS = 0.6;
  function drawEnterKey(ctx, f, C, x, y, press, T) {
    const w = 640, h = 190, depth = lerp(36, 6, press), dy = 36 - depth, hot = press > 0.5;
    ctx.save(); ctx.translate(x, y + dy);
    rect(ctx, -w / 2, -h / 2 + depth, w, h, T.panel2, T.edge, 2, 8); // key side
    rect(ctx, -w / 2, -h / 2, w, h, hot ? T.acc : T.panel, hot ? K.accentDim : T.fg, 2.5, 8);
    rect(ctx, -w / 2 + 18, -h / 2 + 18, w - 36, h - 36, null, hot ? K.accentDim : T.line, 1.5, 4);
    V.text(ctx, "ENTER", -70, 30, { size: 88, weight: 800, color: hot ? K.ink : T.fg, align: "center", spacing: 3 });
    ctx.save(); ctx.translate(210, -4); ctx.strokeStyle = hot ? K.ink : T.fg; ctx.lineWidth = 7; ctx.lineCap = "butt"; ctx.lineJoin = "miter"; ctx.beginPath(); ctx.moveTo(56, -50); ctx.lineTo(56, 6); ctx.lineTo(-46, 6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-16, -22); ctx.lineTo(-52, 6); ctx.lineTo(-16, 34); ctx.stroke(); ctx.restore();
    ctx.restore();
  }
  function propEnter(ctx, f, C) {
    const bs = C.bs, T = C.th(C.PX), kx = C.PX - (C.lvl === 1 ? 0 : 0), ky = 770, after = bs - T_PRESS;
    const kp = o5(bs / 0.4), press = bs < T_PRESS ? 0 : o3((bs - T_PRESS) / 0.07);
    ctx.save();
    if (after > 0) {
      for (let i = 0; i < 3; i++) shock(ctx, kx, ky, after - i * 0.26, 200, 1300, 1.2, i === 0 ? T.acc : A(T.fg, 0.7), 2);
      line(ctx, kx, ky - 100, kx, 90, A(T.fg, 0.22 * clamp(after / 0.2)), 1.5); // single vertical light line
      ctx.fillStyle = T.fg; for (let i = 0; i < 20; i++) { const per = 1.1 + rnd(i, 91) * 0.8, ph = ((after + rnd(i, 92) * per) % per) / per; ctx.globalAlpha = sin(ph * PI) * 0.8; sq(ctx, kx + (rnd(i, 93) - 0.5) * 520, ky - 110 - ph * 560, 2 + 3 * rnd(i, 94)); } ctx.globalAlpha = 1;
    }
    ctx.translate(0, (1 - kp) * 420);
    drawEnterKey(ctx, f, C, kx, ky, press, T);
    if (after > 0.1) { const k = o5((after - 0.1) / 0.3), bx = kx - 320, by = ky + 138, pr = ramp(after, 0.1, 1.7); ctx.globalAlpha = k; rect(ctx, bx, by, 640, 8, null, A(T.fg, 0.7), 1.5, 0); ctx.fillStyle = T.acc; ctx.fillRect(bx, by, 640 * pr, 8); tag(ctx, "RUNNING", bx, by + 32, T.fg, 14); tag(ctx, `${String(floor(pr * 100)).padStart(3, "0")} %`, bx + 640, by + 32, T.fg, 14, "right"); ctx.globalAlpha = 1; }
    ctx.restore();
  }

  /* ---- bar 7: PLAY (accent triangle) / SING (voice waveform) ---- */
  function propFinale(ctx, f, C) {
    const bs = C.bs, L = C.lvl, T = C.th(C.PX), bx = C.PX, by = 540;
    const sc = lerp(3, 1, o5(bs / 0.3)), al = clamp(bs / 0.1), hit = bs > 1.8 ? 1 + 0.12 * Math.exp(-(bs - 1.8) * 8) : 1, S = sc * hit * (1 + 0.025 * f.pulse);
    ctx.save(); ctx.globalAlpha = al; ctx.translate(bx, by); ctx.scale(S, S);
    if (L < 2) { // bold accent triangle
      const r = 200; ctx.beginPath(); ctx.moveTo(-r * 0.62, -r * 0.95); ctx.lineTo(r * 1.1, 0); ctx.lineTo(-r * 0.62, r * 0.95); ctx.closePath(); ctx.fillStyle = T.acc; ctx.fill();
    } else { // voice waveform bars driven by the spectrum
      const n = 33, bw = 16, gp = 10, tw = n * (bw + gp);
      for (let i = 0; i < n; i++) { const v = eqv(f, i, n, 0.7), hgt = 24 + 300 * v * (1 - abs(i - n / 2) / (n * 0.7)), x = -tw / 2 + i * (bw + gp); ctx.fillStyle = i === (n >> 1) ? T.acc : T.fg; ctx.fillRect(x, -hgt / 2, bw, hgt); }
    }
    ctx.restore();
    if (L < 2 && bs > 0.4 && bs < 2.5) { // thin loading ring that completes on the last beat
      const pr = ramp(bs, 0.4, 1.8), r = 300; ctx.save(); ctx.globalAlpha = al; ctx.strokeStyle = A(T.fg, 0.2); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = T.fg; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(bx, by, r, -PI / 2, -PI / 2 + TAU * pr); ctx.stroke(); ctx.fillStyle = T.fg; sq(ctx, bx + cos(-PI / 2 + TAU * pr) * r, by + sin(-PI / 2 + TAU * pr) * r, 12); ctx.restore();
    }
    for (let i = 0; i < 2; i++) shock(ctx, bx, by, bs - 0.25 - i * 0.12, 240, 1500, 0.7, i ? T.acc : T.fg, 2);
    shock(ctx, bx, by, bs - 1.8, 240, 1200, 0.6, T.fg, 3); shock(ctx, bx, by, bs - 1.88, 200, 1000, 0.6, T.acc, 2);
    if (bs > 1.8) pointBurst(ctx, f, T, f.sec.start + 7 * BAR + 1.8, [24, 40, 64][L], bx, by, 700, 45, 1.5);
    if (L === 2) for (let i = 0; i < 3; i++) shock(ctx, bx, by, (bs * 1.1 + i * 0.5) % 1.5, 200, 560, 1.5, A(T.fg, 0.6), 1.5);
  }

  /* ------------------------------------------------------------------ lyrics (huge flat typography) */
  // rows = word indices per row; big = large uppercase words, key = accent words, al = alignment, st = entry style
  const TXT = [
    { rows: [[0, 1], [2, 3], [4, 5, 6]], big: [0, 2, 6], key: [6], al: "L", x: 112, y0: 330, lh: 150, B: 150, S: 96, st: "rise" },
    { rows: [[0], [1], [2, 3, 4]], big: [0, 1, 4], key: [1], al: "L", x: 112, y0: 330, lh: 150, B: 150, S: 96, st: "slam" },
    { rows: [[0, 1], [2, 3], [4]], big: [0, 1, 2, 4], key: [0, 2], al: "R", x: 1808, y0: 215, lh: 128, B: 120, S: 78, st: "rise" },
    { rows: [[0, 1], [2], [3, 4, 5]], big: [2, 5], key: [2], al: "R", x: 1808, y0: 215, lh: 128, B: 120, S: 78, st: "slam" },
    { rows: [[0, 1], [2], [3, 4, 5]], big: [0, 2, 4, 5], key: [2], al: "L", x: 112, y0: 240, lh: 132, B: 124, S: 80, st: "rise" },
    { rows: [[0], [1, 2], [3, 4]], big: [1, 4], key: [4], al: "L", x: 112, y0: 240, lh: 132, B: 124, S: 80, st: "slam" },
    { rows: [[0], [1], [2, 3]], big: [0, 1, 3], key: [1], al: "L", x: 112, y0: 320, lh: 142, B: 142, S: 90, st: "rise" },
    { rows: [[0, 1], [2], [3]], big: [0, 1, 2, 3], key: [3], al: "L", x: 112, y0: 300, lh: 176, B: 176, S: 176, st: "slam" },
  ];
  const linesCache = {};
  function linesFor(nm) {
    if (!linesCache[nm]) { const s = V.secByName[nm]; linesCache[nm] = V.lines.filter((l) => l.start >= s.start - 0.01 && l.start < s.end - 0.01); }
    return linesCache[nm];
  }
  let measureCtx = null; const widthCache = {};
  function wordWidth(str, size, wt) {
    const k = str + "|" + size + "|" + wt; if (widthCache[k] != null) return widthCache[k];
    if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
    measureCtx.font = `${wt} ${size}px ${FONT}`; if ("letterSpacing" in measureCtx) measureCtx.letterSpacing = `${(-0.02 * size).toFixed(1)}px`; return (widthCache[k] = measureCtx.measureText(str).width);
  }
  const SS = 1.15;
  function wordSprite(str, size, wt, col) { // pre-rendered flat word
    const tw = wordWidth(str, size, wt), pad = size * 0.08, w = Math.ceil((tw + pad * 2) * SS), h = Math.ceil(size * 1.25 * SS);
    return V.cache(`chw2_${str}_${size}_${wt}_${col}`, w, h, (g) => {
      g.scale(SS, SS); g.font = `${wt} ${size}px ${FONT}`; if ("letterSpacing" in g) g.letterSpacing = `${(-0.02 * size).toFixed(1)}px`; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = col; g.fillText(str, pad, size * 0.95);
    });
  }
  function lyrics(ctx, f, C) {
    const Ln = linesFor(f.sec.name)[C.bar]; if (!Ln) return;
    const t = f.t, cfg = TXT[C.bar], T = C.T, last = C.bar === 7;
    const tOut = last ? 1e9 : Ln.end - 0.1; if (t < Ln.start - 0.12 || t > tOut + 0.12) return;
    const exit = last ? 0 : clamp((t - (tOut - 0.26)) / 0.26), gap = cfg.B * 0.2;
    ctx.save();
    tag(ctx, `${String(C.bar + 1).padStart(2, "0")} / 08`, cfg.al === "R" ? cfg.x : cfg.x, cfg.y0 - cfg.B - 34, T.mid, 14, cfg.al === "R" ? "right" : "left", 3);
    cfg.rows.forEach((idxs, ri) => {
      const by = cfg.y0 + ri * cfg.lh;
      const items = idxs.map((i) => { const big = cfg.big.includes(i), size = big ? cfg.B : cfg.S, wt = big ? 900 : 600, str = big ? Ln.words[i].w.toUpperCase() : Ln.words[i].w; return { i, big, size, wt, str, width: wordWidth(str, size, wt) }; });
      const tw = items.reduce((s, it, k) => s + it.width + (k ? gap : 0), 0), x0 = cfg.al === "L" ? cfg.x : cfg.al === "R" ? cfg.x - tw : W / 2 - tw / 2;
      const w0 = Ln.words[idxs[0]], first = max(w0.t0, Ln.start - 0.08, C.bar === 0 ? Ln.start + 0.22 : 0);
      // hairline under the row, drawn on with the first word
      const hl = o5((t - first) / 0.5) * (1 - exit); if (hl > 0) line(ctx, cfg.al === "R" ? x0 + tw - tw * hl : x0, by + cfg.B * 0.16, cfg.al === "R" ? x0 + tw : x0 + tw * hl, by + cfg.B * 0.16, A(T.fg, 0.35), 1.5);
      ctx.save(); if (cfg.st === "rise") { ctx.beginPath(); ctx.rect(x0 - 30, by - cfg.B * 1.0, tw + 60, cfg.B * 1.22); ctx.clip(); }
      let x = x0;
      items.forEach((it) => {
        const w = Ln.words[it.i], tw0 = max(w.t0, Ln.start - 0.08, C.bar === 0 ? Ln.start + 0.22 : 0), kk = (t - tw0) / 0.42, X = x; x += it.width + gap; if (kk < 0) return;
        const e = o5(kk), col = cfg.key.includes(it.i) ? K.accent : T.fg, spr = wordSprite(it.str, it.size, it.wt, col), pad = it.size * 0.08;
        let dy = (1 - e) * it.size * 1.0 - exit * it.size * 1.05, sc = 1, al = 1;
        if (cfg.st === "slam") { dy = -exit * it.size * 0.4; sc = lerp(1.22, 1, e) * (1 - 0.1 * exit); al = clamp(kk * 7) * (1 - exit); }
        ctx.save(); ctx.globalAlpha = al; ctx.translate(X + it.width / 2, by + dy); ctx.scale(sc, sc);
        ctx.drawImage(spr, -it.width / 2 - pad, -it.size * 0.95, spr.width / SS, spr.height / SS); ctx.restore();
      });
      ctx.restore();
    });
    ctx.restore();
  }

  /* ------------------------------------------------------------------ world */
  function presenceCfg(f, C) { // shape / morph / position of the hero for every bar
    const bs = C.bs, bar = C.bar, t = f.t, lv = C.lvl, PX = C.PX, R0 = 300 + 20 * lv;
    const yaw0 = t * 0.22, o = { x: PX, y: 540, r: R0, spin: 0, yaw: yaw0, pitch: 0.38 + sin(t * 0.17) * 0.08 };
    const ent = o5((f.sec.t - 0.1) / 0.5);
    if (bar === 0) {
      o.shape = "block"; o.to = "sphere"; o.k = io((bs - 0.2) / 1.0); o.r = R0 * lerp(0.4, 1, ent); o.energy = 0.3 + 0.5 * f.a.rms + 0.5 * ramp(bs, 1.8, 2.2);
      o.yaw = yaw0 + 7 * Math.pow(max(0, bs - 1.8), 2) * 2; o.halo = 1 + ramp(bs, 1.8, 2.2);
      if (bs < 0.2) o.alpha = V.blink(t, 3.3) ? 1 : 0.3;
    } else if (bar === 1) { o.shape = "sphere"; o.to = "ring"; o.k = io((bs - 1.0) / 1.1); }
    else if (bar === 2) { o.x = lv === 1 ? 350 : 560; o.y = lv === 1 ? 480 : 400; o.r = lv === 1 ? 230 : 230; o.shape = "ring"; o.to = "cube"; o.k = io((bs - 0.1) / 0.8); }
    else if (bar === 3) { o.x = lv === 1 ? 350 : 560; o.y = lv === 1 ? 480 : 400; o.r = 230; o.shape = "cube"; o.to = "plane"; o.k = io((bs - 0.6) / 1.0); }
    else if (bar === 4) { o.x = PX; o.y = 460; o.r = 270 + 15 * lv; o.shape = "plane"; o.to = "helix"; o.k = io((bs - 0.15) / 0.8); }
    else if (bar === 5) {
      o.y = 500; o.r = lerp(250, 300 + 15 * lv, io((bs - 1.2) / 0.8)); o.shape = "plane"; o.to = "sphere"; o.k = io((bs - 1.2) / 0.8);
      const flat = 1 - io((bs - 1.2) / 0.8); o.pitch = lerp(0.38, PI / 2, io(bs / 0.5)) * flat + 0.38 * (1 - flat); o.yaw = 0 * flat + yaw0 * (1 - flat); o.alpha = ramp(bs, 0.65, 1.0) * 0.95 + 0.05 * 0;
      if (bs < 0.65) o.alpha = 0;
    } else if (bar === 6) {
      const away = io((bs - 1.25) / 0.8), down = io((bs - 0.15) / 0.4) * (1 - io((bs - 0.62) / 0.3));
      o.shape = "block"; o.to = "sphere"; o.k = io((bs - 1.2) / 0.9); o.x = C.PX; o.y = lerp(lerp(280, 600, down * 0 + io(bs / 0.5) * (1 - away)), 380, away); o.r = lerp(260, 230, away);
      o.y = bs < T_PRESS ? lerp(300, 610, io(bs / 0.55)) : bs < 1.25 ? 610 - 8 * Math.exp(-(bs - T_PRESS) * 10) : lerp(610, 380, away); o.x = lerp(C.PX, C.PX + (lv === 1 ? -60 : 60), away);
      o.energy = 0.3 + 0.5 * f.a.rms; o.yaw = yaw0;
    } else {
      const hit = bs > 1.8 ? 1 : 0; o.r = (330 + 20 * lv) * (1 + 0.05 * (bs > 1.8 ? Math.exp(-(bs - 1.8) * 6) : 0)); o.shape = "sphere"; o.energy = 0.5 + 0.5 * f.a.rms + 0.4 * hit; o.halo = 1.6;
    }
    return o;
  }

  function drawWorld(ctx, f, C) {
    const { lvl, grp, bar, bs } = C, T = C.T, t = f.t;
    ctx.save();
    camera(ctx, f, C);
    // ---- backdrop
    ctx.fillStyle = T.bg; ctx.fillRect(-400, -300, W + 800, H + 600);
    gridLines(ctx, T, 0.05); cornerMarks(ctx, T); dust(ctx, f, T, [30, 46, 70][lvl], 80);
    if (grp === 0) {
      floorGrid(ctx, f, T, 740, 1, [10, 13, 16][lvl]); beams(ctx, f, C, [3, 5, 7][lvl], T);
    } else if (grp === 1) {
      specBars(ctx, f, 940, [48, 64, 96][lvl], 96, W - 96, [150, 190, 240][lvl], T); line(ctx, 96, 940, W - 96, 940, A(T.fg, 0.3), 1.5);
      beams(ctx, f, C, [2, 3, 5][lvl], T, 760);
    } else if (grp === 2) {
      neuralNet(ctx, f, T);
    } else {
      sunburst(ctx, f, C, C.PX, 540, [48, 64, 90][lvl], T); floorGrid(ctx, f, T, 790, 1.4, 10); beams(ctx, f, C, [2, 4, 6][lvl], T);
      specBars(ctx, f, 1000, [48, 64, 96][lvl], 96, W - 96, [120, 160, 200][lvl], T);
    }
    // ---- paper-white panel (chorus 2)
    if (C.panel) {
      const pk = o5((bs + (bar & 1) * BAR) / 0.4), p = C.panel; ctx.fillStyle = K.paper; ctx.fillRect(p.x0 === -600 ? p.x0 : lerp(W + 100, p.x0, pk), -400, p.x0 === -600 ? lerp(0, p.x1 + 600, pk) : W + 800, H + 800);
      ctx.strokeStyle = A(K.ink, 0.12); ctx.lineWidth = 1; ctx.beginPath(); const n = 7, a = p.x0 === -600 ? 40 : p.x0 + 40, b = p.x0 === -600 ? p.x1 - 40 : W - 40; for (let i = 0; i < n; i++) { const x = a + (b - a) * (i / (n - 1)); ctx.moveTo(x, 0); ctx.lineTo(x, H); } ctx.stroke();
    }
    // ---- props
    if (bar === 0) { speedLines(ctx, f, T, ramp(bs, 1.85, 2.0) * 0.9, 3); propDraft(ctx, f, C); }
    if (bar === 1) propTokens(ctx, f, C);
    if (bar === 2) propEditor(ctx, f, C);
    if (bar === 3) propPlan(ctx, f, C);
    if (bar === 4) propTrain(ctx, f, C, 0);
    if (bar === 5) propTrain(ctx, f, C, 2.4);
    if (bar === 7) propFinale(ctx, f, C);
    if (bar === 6) propEnter(ctx, f, C);
    // ---- hero
    const po = presenceCfg(f, C), PT = C.th(po.x);
    if (lvl >= 1) { // ghost layers behind (more depth in the bigger choruses)
      for (let g = 1; g <= lvl; g++) pres(ctx, f, C, Object.assign({}, po, { r: po.r * (1 + 0.5 * g), count: 0.28 / g, alpha: (po.alpha ?? 1) * 0.3 / g, halo: 0, glow: 0, dot: 1.1, spin: 0, yaw: (po.yaw || 0) + g, energy: 0.2 }), PT);
    }
    if (bar !== 5 || bs > 1.0) { tickRing(ctx, f, po.x, po.y, po.r * 1.52, po.r * [0.14, 0.2, 0.26][lvl], [48, 64, 96][lvl], PT); }
    kickRings(ctx, f, po.x, po.y, po.r * 1.2, PT, [2, 3, 4][lvl]);
    pres(ctx, f, C, po, PT);
    if (bar === 5) propDream(ctx, f, C);
    // ---- foreground sparks
    ctx.restore();
  }

  function entrance(ctx, f, C) { // the downbeat hit: hairline shock waves, an accent bar sweep, a few dozen points
    const st = f.sec.t, L = C.lvl, T = C.T;
    ctx.save();
    const px = C.PX, py = 540;
    for (let i = 0; i < 3; i++) shock(ctx, px, py, st - 0.2 - i * 0.12, 120, 1700, 0.8, i === 0 ? K.accent : A(T.fg, 0.8), 2);
    const ab = ramp(st, 0.18, 0.6); if (ab > 0 && ab < 1) { ctx.fillStyle = K.accent; ctx.fillRect(lerp(-300, W, io(ab)) - 300, 92, 300, 6); }
    pointBurst(ctx, f, T, f.sec.start + 0.2, [24, 40, 64][L], px, py, 1300, 5, 1.8);
    if (L === 2) { pointBurst(ctx, f, T, f.sec.start + 3 * BAR, 30, W / 2, 540, 1100, 15, 1.4); pointBurst(ctx, f, T, f.sec.start + 5 * BAR, 30, W / 2, 540, 1100, 25, 1.4); }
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
          ctx.save(); ctx.translate(W / 2, H / 2); const so = lerp(1, 2.2, w); ctx.scale(so, so); ctx.translate(-W / 2, -H / 2); drawWorld(ctx, f, Co); ctx.restore();
          ctx.save(); ctx.globalAlpha = clamp(w * 1.6); ctx.translate(W / 2, H / 2); const sn = lerp(0.7, 1, w); ctx.scale(sn, sn); ctx.translate(-W / 2, -H / 2); drawWorld(ctx, f, C); ctx.restore();
        } else {
          const dx = kind === "left" ? W : 0, dy = kind === "up" ? H : 0;
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, dx ? W - w * dx : W, dy ? H - w * dy : H); ctx.clip(); ctx.translate(-w * dx, -w * dy); drawWorld(ctx, f, Co); ctx.restore();
          ctx.save(); ctx.beginPath(); ctx.rect(dx ? W - w * dx : 0, dy ? H - w * dy : 0, dx ? w * dx : W, dy ? w * dy : H); ctx.clip(); ctx.translate((1 - w) * dx, (1 - w) * dy); drawWorld(ctx, f, C); ctx.restore();
          if (w > 0.02 && w < 0.98) { ctx.fillStyle = K.accent; ctx.fillRect(dx ? W - w * dx - 4 : 0, dy ? H - w * dy - 4 : 0, dx ? 8 : W, dy ? 8 : H); }
        }
      } else drawWorld(ctx, f, C);
      entrance(ctx, f, C);
      lyrics(ctx, f, C);
      // final hit: a flash that inverts the frame for a moment (white on dark, ink on paper)
      if (C.bar === 7 && C.bs > 1.8) { const a = 0.6 * Math.exp(-(C.bs - 1.8) * 8); if (a > 0.01) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.T.inv ? K.ink : K.white; ctx.fillRect(0, 0, W, H); ctx.restore(); } }
      if (C.lvl === 2 && f.sec.t > -0.1 && f.sec.t < 1.6) { const a = o5((f.sec.t - 0.25) / 0.3) * (1 - i2((f.sec.t - 1.3) / 0.3)); if (a > 0.01) { ctx.save(); ctx.globalAlpha = a; tag(ctx, "KEY  +2  SEMITONES", W - 112, 1010, K.accent, 18, "right", 4, 700); ctx.restore(); } }
    },
  });
})();
