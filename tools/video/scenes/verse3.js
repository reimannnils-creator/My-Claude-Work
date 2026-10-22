/* verse3 (115.2 - 134.4 s, rap): "Scene 3: subagents spawn, parallel threads merge".  DESIGN V2: monochrome + one accent.
 * Four small presences (sphere, torus, cube, helix) = four subagents, told apart by shape and a thin label, joined by hairline lanes.
 *   0 the presence splits off four subagents, one per beat       4 four hairline threads, squares arrive at a barrier on the grid
 *   1 each agent climbs a ladder to its platform, scene card      5 the lanes converge, the layers stack, slam, white flash: merged
 *   2 agent-3 builds the glow pass, agent-2 the grain pass        6 lyric words land on a rhythm grid at their real times
 *   3 agent-1 holds the pulse, agent-4 brings the rain            7 code letters type in, the agents merge back, riser to a calm dark
 * Every frame is a pure function of time.
 */
(function () {
  "use strict";
  const V = window.V;
  const { clamp, lerp, ease: E, TAU } = V;
  const W = 1920, H = 1080;
  const S0 = 115.2, BAR = 2.4, BEAT = 0.6;
  const C = V.C, PAPER = C.paper, DIM = C.dim, MUTE = C.mute, LN = C.line, ST = C.steel, GR = C.graphite, INK = C.ink, ACC = C.accent, WHITE = C.white, MONO = V.MONO;
  const SANS = "Inter, 'Liberation Sans', sans-serif";
  const SH = ["sphere", "torus", "cube", "helix"], NM = ["agent-1", "agent-2", "agent-3", "agent-4"];
  const sin = Math.sin, cos = Math.cos, PI = Math.PI, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor;
  const rgba = V.rgba, rnd = (a, b = 0) => V.rand(a, b);
  const snap = (bt, t0, d = 0.35) => E.out3(clamp((bt - t0) / d));

  /* ------------------------------------------------------------------ helpers */
  function hair(ctx, x1, y1, x2, y2, col, w) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = col || LN; ctx.lineWidth = w || 1.5; ctx.stroke(); }
  function box(ctx, x, y, w, h, fill, stroke, lw, r) { V.rr(ctx, x, y, w, h, r == null ? 3 : r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.5; ctx.stroke(); } }
  function circ(ctx, x, y, r, fill, stroke, lw) { ctx.beginPath(); ctx.arc(x, y, max(0.01, r), 0, TAU); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.5; ctx.stroke(); } }
  function cap(ctx, s, x, y, col, size, align, sp) { V.text(ctx, s.toUpperCase(), x, y, { size: size || 14, font: MONO, weight: 600, color: col || DIM, align: align || "left", spacing: sp == null ? 3 : sp }); }
  function mono(ctx, s, x, y, size, col, align, w) { V.text(ctx, s, x, y, { size, font: MONO, weight: w || 500, color: col || PAPER, align: align || "left" }); }
  function disp(ctx, s, x, y, size, col, align, weight, sp) { V.text(ctx, s, x, y, { size, weight: weight || 700, color: col || PAPER, align: align || "left", spacing: sp }); }
  function ring(ctx, x, y, age, R, dur, col, lw) {
    if (age < 0 || age > dur) return;
    const u = age / dur; ctx.save(); ctx.globalAlpha *= 1 - u; circ(ctx, x, y, R * E.out3(u), null, col || PAPER, lw || 1.5); ctx.restore();
  }
  /** a few dozen square points flying out from (x,y) */
  function points(ctx, x, y, age, n, R, seed, col) {
    if (age < 0 || age > 0.7) return; const u = age / 0.7, e = E.out3(u);
    ctx.save(); ctx.globalAlpha *= 1 - u * u;
    for (let i = 0; i < n; i++) { const an = rnd(i, seed) * TAU, d = R * (0.35 + 0.65 * rnd(i, seed + 5)) * e, s = (i % 7 === 0 ? 5 : 3) * (1 - u * 0.5); ctx.fillStyle = i % 7 === 0 ? ACC : (col || PAPER); ctx.fillRect(x + cos(an) * d - s / 2, y + sin(an) * d - s / 2, s, s); }
    ctx.restore();
  }
  /** small presence = one subagent */
  function agent(ctx, f, i, x, y, r, o = {}) {
    V.Presence.draw(ctx, { x, y, r, t: f.t + i * 1.7, shape: o.shape || SH[i], to: o.to, k: o.k, energy: o.energy ?? 0.22, speak: (o.speak ?? 0.45) * f.a.vox, kick: f.kick * (o.kick ?? 0.5), spec: o.spec, halo: o.halo || 0, glow: o.glow || 0, count: o.count ?? 0.5, dot: o.dot ?? 1.8, alpha: o.alpha ?? 1, accentFrac: o.lit ? 0.09 : 0.02, spin: o.spin ?? 1, yaw: o.yaw || 0 });
  }
  const spawnPt = (P, s) => { // point at fraction s (0..1) of polyline P
    let L = 0; const seg = []; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(l); L += l; }
    let d = clamp(s) * L; for (let i = 0; i < seg.length; i++) { if (d <= seg[i] || i === seg.length - 1) { const q = seg[i] ? d / seg[i] : 0; return [lerp(P[i][0], P[i + 1][0], q), lerp(P[i][1], P[i + 1][1], q)]; } d -= seg[i]; }
    return P[P.length - 1];
  };
  const polyDraw = (ctx, P, s) => { // stroke the first fraction s of the polyline P
    let L = 0; const seg = []; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(l); L += l; }
    let d = clamp(s) * L; ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
    for (let i = 0; i < seg.length; i++) { if (d >= seg[i]) { ctx.lineTo(P[i + 1][0], P[i + 1][1]); d -= seg[i]; } else { const q = d / seg[i]; ctx.lineTo(lerp(P[i][0], P[i + 1][0], q), lerp(P[i][1], P[i + 1][1], q)); break; } }
    ctx.stroke();
  };

  /* ------------------------------------------------------------------ background and agent strip */
  function background(ctx, f, T) {
    const bg = V.cache("v3_bg2", W, H, (g, w, h) => {
      g.fillStyle = V.vgrad(g, 0, h, f.pal.bg0, f.pal.bg1); g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(236,235,230,0.035)"; for (let x = 120; x < w; x += 120) g.fillRect(x, 0, 1, h); for (let y = 120; y < h; y += 120) g.fillRect(0, y, w, 1);
      g.fillStyle = "rgba(236,235,230,0.16)"; for (let x = 120; x < w; x += 120) for (let y = 120; y < h; y += 120) g.fillRect(x - 1, y - 1, 3, 3);
    });
    ctx.drawImage(bg, 0, 0);
  }
  const STATUS = [["spawn", "spawn", "spawn", "spawn"], ["climb", "climb", "climb", "climb"], ["idle", "grain", "glow", "idle"], ["pulse", "done", "done", "rain"], ["run", "run", "run", "run"], ["merge", "merge", "merge", "merge"], ["sync", "sync", "sync", "sync"], ["done", "done", "done", "done"]];
  const ACTIVE = [[1, 1, 1, 1], [1, 1, 1, 1], [0, 1, 1, 0], [1, 0, 0, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1]];
  function strip(ctx, f, T, k, bt) {
    for (let i = 0; i < 4; i++) {
      const x = 120 + i * 300, y = 132, vis = k === 0 ? snap(T, i * BEAT + 0.3, 0.3) : 1; if (vis <= 0.01) continue;
      const act = ACTIVE[k][i];
      ctx.save(); ctx.globalAlpha *= vis * (act ? 1 : 0.45);
      agent(ctx, f, i, x + 18, y - 4, 17, { count: 0.3, dot: 2.2, lit: act && (floor(T / BEAT) % 4 === i), spin: 1.5 });
      cap(ctx, NM[i], x + 50, y - 6, act ? PAPER : DIM, 13, "left", 3);
      mono(ctx, STATUS[k][i], x + 50, y + 14, 13, DIM);
      if (act) { ctx.fillStyle = ACC; ctx.fillRect(x + 50, y + 22, 18, 2); }
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------ BAR 0: the presence splits off four subagents */
  const SLOTX = [770, 1010, 1250, 1490], MAINX = 1130, MAINY = 380, BUSY = 610, SLOTY = 745;
  function bar0(ctx, f, bt, T) {
    // big counter on the left
    cap(ctx, "subagents", 120, 290, DIM, 15, "left", 4);
    let n = 0; for (let k = 0; k < 4; k++) if (bt >= k * BEAT + 0.05) n = k + 1;
    const age = n ? bt - ((n - 1) * BEAT + 0.05) : 9, sc = 1 + 0.1 * Math.exp(-age * 10);
    ctx.save(); ctx.translate(300, 470); ctx.scale(sc, sc); ctx.translate(-300, -470);
    disp(ctx, String(n), 112, 560, 330, age < 0.16 ? ACC : PAPER, "left", 700); ctx.restore();
    hair(ctx, 120, 610, 600, 610, LN, 1.5);
    const code = V.typed("spawn(n=4)  # parallel", 0.05, 34, bt);
    mono(ctx, "> " + code, 120, 660, 22, MUTE); if (V.blink(f.t, 1.6)) { ctx.fillStyle = ACC; ctx.fillRect(150 + code.length * 13.2, 643, 12, 22); }
    // the model's presence, speaking
    const ek = snap(bt, 0.0, 0.5);
    V.Presence.draw(ctx, { x: MAINX, y: MAINY, r: 135, t: f.t, shape: "sphere", energy: f.a.rms, speak: f.a.vox, kick: f.kick, spec: f.spec, halo: 1, glow: 0.6, alpha: ek });
    cap(ctx, "orchestrator", MAINX, MAINY + 188, DIM, 13, "center", 4);
    // bus and slots
    for (let k = 0; k < 4; k++) {
      const ts = k * BEAT + 0.05, u = clamp((bt - ts) / 0.5), P = [[MAINX, MAINY + 150], [MAINX, BUSY], [SLOTX[k], BUSY], [SLOTX[k], SLOTY - 78]];
      // slot frame (always there, dim)
      ctx.save(); ctx.globalAlpha *= 0.5; ctx.strokeStyle = LN; ctx.lineWidth = 1.5; const bx = SLOTX[k] - 84, by = SLOTY - 78, L = 16;
      for (const [sx, sy, dx, dy] of [[bx, by, 1, 1], [bx + 168, by, -1, 1], [bx, by + 156 + 12, 1, -1], [bx + 168, by + 156 + 12, -1, -1]]) { ctx.beginPath(); ctx.moveTo(sx, sy + dy * L); ctx.lineTo(sx, sy); ctx.lineTo(sx + dx * L, sy); ctx.stroke(); }
      ctx.restore();
      if (bt < ts) continue;
      ctx.strokeStyle = MUTE; ctx.lineWidth = 1.5; polyDraw(ctx, P, u);
      for (let j = 0; j < 9; j++) { const s = u - j * 0.07; if (s <= 0 || s >= 1) continue; const p = spawnPt(P, s), z = j === 0 ? 7 : 4; ctx.fillStyle = j === 0 ? ACC : PAPER; ctx.globalAlpha = 1 - j * 0.09; ctx.fillRect(p[0] - z / 2, p[1] - z / 2, z, z); ctx.globalAlpha = 1; }
      const aa = clamp((bt - ts - 0.4) / 0.25), mk = E.inOut3(clamp((bt - ts - 0.4) / 0.6));
      const newest = k === n - 1;
      ctx.save(); ctx.globalAlpha *= aa;
      agent(ctx, f, k, SLOTX[k], SLOTY, 62, { shape: "scatter", to: SH[k], k: mk, count: 0.6, dot: 1.9, lit: newest, halo: newest ? 0.7 : 0, glow: newest ? 0.4 : 0.1 });
      cap(ctx, NM[k], SLOTX[k], SLOTY + 112, newest ? PAPER : MUTE, 14, "center", 3);
      mono(ctx, k < n - 1 || bt > ts + 0.9 ? "ready" : "booting", SLOTX[k], SLOTY + 138, 13, DIM, "center");
      ctx.restore();
      // node on the bus
      const na = bt - ts - 0.5; ctx.fillStyle = na > 0 && na < 0.25 ? ACC : PAPER; ctx.fillRect(SLOTX[k] - 4, BUSY - 4, 8, 8);
      ring(ctx, SLOTX[k], SLOTY, bt - ts - 0.5, 120, 0.55, PAPER, 1.2);
    }
  }

  /* ------------------------------------------------------------------ BAR 1: each agent climbs to its platform with a scene card */
  const COLX = [330, 750, 1170, 1590], BASE = 830, RUNG = 100, RUNGS = [2, 3, 4, 5], CLIMB0 = 0.3, RT = 0.3;
  function wire(ctx, i, x, y, w, h, a) {
    ctx.save(); ctx.globalAlpha *= a; ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.strokeStyle = MUTE; ctx.lineWidth = 1.5;
    if (i === 0) { hair(ctx, x, y + h * 0.62, x + w, y + h * 0.62, MUTE, 1.5); ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.62, h * 0.24, PI, TAU); ctx.stroke(); for (let q = 1; q < 5; q++) hair(ctx, x + w * (0.3 + 0.04 * q), y + h * (0.66 + 0.06 * q), x + w * (0.7 - 0.04 * q), y + h * (0.66 + 0.06 * q), DIM, 1.2); }
    else if (i === 1) { for (let q = 0; q < 8; q++) { const bw = w * 0.1, bh = h * (0.25 + 0.5 * rnd(q, 21)); ctx.strokeRect(x + w * 0.06 + q * w * 0.115, y + h - bh, bw, bh); } }
    else if (i === 2) { ctx.beginPath(); ctx.moveTo(x, y + h * 0.9); for (let q = 0; q <= 6; q++) ctx.lineTo(x + w * q / 6, y + h * (q % 2 ? 0.3 : 0.7) + 5 * rnd(q, 22)); ctx.lineTo(x + w, y + h * 0.9); ctx.stroke(); hair(ctx, x, y + h * 0.9, x + w, y + h * 0.9, DIM, 1.2); }
    else { for (let q = 0; q < 5; q++) { ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 1.05, h * (0.2 + 0.17 * q), PI, TAU); ctx.stroke(); } }
    ctx.restore();
  }
  function card(ctx, i, cx, cy, w, a, scan) {
    const h = w * 0.6, x = cx - w / 2, y = cy - h / 2;
    ctx.save(); ctx.globalAlpha *= a; box(ctx, x, y, w, h, GR, PAPER, 1.5, 3); wire(ctx, i, x + 10, y + 26, w - 20, h - 40, 0.9);
    cap(ctx, "scene_0" + (i + 1), x + 10, y + 18, MUTE, max(9, w * 0.05), "left", 2);
    if (scan != null && scan > 0 && scan < 1) { ctx.fillStyle = rgba(PAPER, 0.5 * (1 - scan)); ctx.fillRect(x, y + h * scan, w, 2); }
    ctx.restore();
  }
  function bar1(ctx, f, bt, T) {
    hair(ctx, 120, BASE, W - 120, BASE, LN, 1.5);
    for (let i = 0; i < 4; i++) {
      const n = RUNGS[i], topY = BASE - n * RUNG, lx = COLX[i] - 110, tArr = CLIMB0 + n * RT, pk = snap(bt, 0.04 * i, 0.3);
      ctx.save(); ctx.globalAlpha *= pk;
      hair(ctx, lx, BASE, lx, topY, LN, 1.5);
      for (let r = 1; r <= n; r++) { const passed = bt > CLIMB0 + (r - 1) * RT + 0.05; hair(ctx, lx - 14, BASE - r * RUNG, lx + 14, BASE - r * RUNG, passed ? PAPER : LN, 1.5); mono(ctx, String(r * 10), lx - 22, BASE - r * RUNG + 4, 11, DIM, "right"); }
      hair(ctx, lx - 14, topY, COLX[i] + 130, topY, PAPER, 2); hair(ctx, COLX[i] + 130, topY, COLX[i] + 130, BASE, LN, 1);
      cap(ctx, NM[i], COLX[i] + 130, BASE + 30, MUTE, 12, "right", 3);
      ctx.restore();
      // the climbing agent
      const q = clamp((bt - CLIMB0) / RT, 0, n), r0 = min(n - 1e-6, floor(q)), fr = q >= n ? 1 : q - r0;
      let x = lx, y = BASE - 54 - (r0 + E.out3(fr)) * RUNG, lit = bt >= CLIMB0 && bt < tArr;
      if (bt < CLIMB0) { x = lx + 70; y = BASE - 54; }
      else if (bt >= tArr) { const ju = clamp((bt - tArr) / 0.3); x = lerp(lx, COLX[i], E.out3(ju)); y = topY - 56 - 6 * Math.exp(-(bt - tArr) * 6) * sin((bt - tArr) * 22); }
      const arrived = bt >= tArr + 0.05;
      ctx.save(); ctx.globalAlpha *= pk; agent(ctx, f, i, x, y, 54, { lit, count: 0.65, dot: 1.9, halo: arrived ? 0.5 : 0, spin: 1.3 }); ctx.restore();
      // the card: carried small, docked big
      if (!arrived) { if (pk > 0.3) card(ctx, i, x + 0, y - 86, 92, 0.9 * pk); }
      else { const ta = bt - tArr - 0.05, ku = snap(bt, tArr + 0.05, 0.35), w = lerp(92, 250, ku); card(ctx, i, lerp(x, COLX[i], ku), lerp(y - 86, topY - 24 - w * 0.3, ku), w, 1, clamp(ta / 0.6)); ring(ctx, COLX[i], topY, ta, 90, 0.5, PAPER, 1.2); }
    }
  }

  /* ------------------------------------------------------------------ BAR 2: glow pass (agent-3) and grain pass (agent-2) */
  const GLOWT = [0.25, 0.55, 0.85, 1.15, 1.45];
  function passHead(ctx, x, y, w, h, title, ag, prog, bt, t0) {
    const k = snap(bt, t0, 0.4); ctx.globalAlpha *= k;
    box(ctx, x, y, w, h, GR, LN, 1.5, 3);
    cap(ctx, title, x + 24, y + 38, MUTE, 14, "left", 4); cap(ctx, ag, x + w - 24, y + 38, PAPER, 14, "right", 3);
    hair(ctx, x + 24, y + h - 38, x + w - 24, y + h - 38, LN, 2); ctx.fillStyle = ACC; ctx.fillRect(x + 24, y + h - 39.5, (w - 48) * prog, 3);
    mono(ctx, Math.round(prog * 100) + "%", x + w - 24, y + h - 14, 14, MUTE, "right");
  }
  function bar2(ctx, f, bt, T) {
    // left: glow
    const L = { x: 120, y: 190, w: 780, h: 650 };
    let lit = 0; for (let j = 0; j < 5; j++) if (bt > GLOWT[j]) lit++;
    ctx.save(); passHead(ctx, L.x, L.y, L.w, L.h, "glow pass", "agent-3", lit / 5, bt, 0);
    for (let j = 0; j < 5; j++) {
      const x = L.x + 110 + j * 140, y = L.y + 280, tl = bt - GLOWT[j], u = tl < 0 ? 0 : E.out3(clamp(tl / 0.25));
      ctx.save(); V.glow(ctx, x, y + 140, 70 + 90 * u, WHITE, 0.0 + 0.22 * u + 0.05 * u * f.kick); ctx.restore();
      circ(ctx, x, y, 14, null, u > 0 ? PAPER : LN, 1.5); ctx.fillStyle = u > 0 ? PAPER : LN; ctx.fillRect(x - 3, y - 3, 6, 6);
      if (u > 0) { ctx.save(); ctx.globalAlpha *= 0.55 * u; ctx.strokeStyle = PAPER; ctx.lineWidth = 1; for (let q = -3; q <= 3; q++) { ctx.beginPath(); ctx.moveTo(x, y + 18); ctx.lineTo(x + q * 22, y + 150); ctx.stroke(); } ctx.restore(); }
      hair(ctx, x, L.y + 70, x, y - 16, LN, 1);
      mono(ctx, "L" + (j + 1), x, y - 34, 12, u > 0 ? MUTE : DIM, "center");
      ring(ctx, x, y, tl, 56, 0.45, ACC, 1.5);
    }
    // luminance plot
    const px = L.x + 60, py = L.y + 470, pw = L.w - 120, ph = 90;
    hair(ctx, px, py, px + pw, py, LN, 1.5); hair(ctx, px, py, px, py - ph, LN, 1.5); cap(ctx, "luminance", px, py + 28, DIM, 11, "left", 3);
    ctx.beginPath(); ctx.moveTo(px, py); let acc = 0;
    for (let j = 0; j < 5; j++) { const tj = GLOWT[j], sx = px + (j + 0.5) * pw / 5; acc = clamp((bt - tj) / 0.25) * ((j + 1) / 5); const prev = j / 5; const v = bt > tj ? lerp(prev, (j + 1) / 5, clamp((bt - tj) / 0.25)) : prev; ctx.lineTo(sx - pw / 10, py - ph * prev); ctx.lineTo(sx + pw / 10, py - ph * v); }
    ctx.strokeStyle = PAPER; ctx.lineWidth = 2; ctx.stroke();
    // the agent builds the glow, beaming at the active light
    const act = min(4, max(0, lit - (bt - GLOWT[min(4, max(0, lit - 1))] < 0.3 ? 1 : 0))), tgtx = L.x + 110 + act * 140;
    agent(ctx, f, 2, L.x + L.w - 90, L.y + 120, 40, { lit: true, count: 0.55, dot: 1.7, halo: 0.6 });
    if (lit > 0 && bt < GLOWT[4] + 0.3) { ctx.save(); ctx.setLineDash([4, 5]); ctx.lineDashOffset = -T * 40; hair(ctx, L.x + L.w - 130, L.y + 128, tgtx, L.y + 280, MUTE, 1.2); ctx.restore(); }
    ctx.restore();
    // right: grain
    const R = { x: 1020, y: 190, w: 780, h: 650 }, gp = clamp((bt - 0.25) / 1.7);
    ctx.save(); passHead(ctx, R.x, R.y, R.w, R.h, "grain pass", "agent-2", gp, bt, 0.08);
    const gx = R.x + 60, gy = R.y + 250, gw = R.w - 120, gh = 230;
    agent(ctx, f, 1, R.x + R.w / 2, R.y + 140, 44, { lit: true, count: 0.55, dot: 1.7, halo: 0.6 });
    ctx.fillStyle = INK; ctx.fillRect(gx, gy, gw, gh); ctx.strokeStyle = LN; ctx.lineWidth = 1.5; ctx.strokeRect(gx, gy, gw, gh);
    const NG = 300;
    for (let j = 0; j < NG; j++) {
      const sj = 0.12 + j * 0.0062, age = bt - sj; if (age < 0) continue;
      const lx = gx + 4 + rnd(j, 1) * (gw - 8), ly = gy + 4 + rnd(j, 2) * (gh - 8), dur = 0.28 + 0.15 * rnd(j, 3), sz = 2 + 2.4 * rnd(j, 4), a = 0.35 + 0.6 * rnd(j, 5);
      ctx.fillStyle = rnd(j, 6) > 0.97 ? ACC : PAPER;
      if (age >= dur) { ctx.globalAlpha = a; ctx.fillRect(lx, ly, sz, sz); ctx.globalAlpha = 1; }
      else { const u = age / dur, sx = R.x + R.w / 2 + (rnd(j, 7) - 0.5) * 40; ctx.fillRect(lerp(sx, lx, E.out2(u)), lerp(R.y + 190, ly, u * u), sz + 1, sz + 2); }
    }
    // histogram
    const hx = gx, hy = R.y + 560, hw = gw, hh = 70;
    hair(ctx, hx, hy, hx + hw, hy, LN, 1.5); cap(ctx, "noise histogram", hx, hy + 28, DIM, 11, "left", 3);
    for (let b = 0; b < 32; b++) { const g = Math.exp(-Math.pow((b - 16) / 6.5, 2)), v = hh * (0.08 + 0.92 * g) * gp, w = hw / 32 - 3; ctx.fillStyle = b === 16 ? ACC : MUTE; ctx.globalAlpha = 0.85; ctx.fillRect(hx + b * hw / 32 + 1.5, hy - v, w, v); ctx.globalAlpha = 1; }
    mono(ctx, "sigma " + (0.35 * gp).toFixed(2), R.x + R.w - 24, R.y + 232, 14, MUTE, "right");
    ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 3: pulse (agent-1) and rain (agent-4) */
  function ecg(d) {
    const g = (c, s, a) => a * Math.exp(-((d - c) * (d - c)) / (2 * s * s));
    return g(0, 0.012, 1.0) + g(-0.028, 0.012, -0.28) + g(0.03, 0.014, -0.22) + g(-0.14, 0.04, 0.14) + g(0.22, 0.055, 0.28);
  }
  function bar3(ctx, f, bt, T) {
    hair(ctx, 960, 190, 960, 840, LN, 1);
    cap(ctx, "pulse", 120, 230, MUTE, 14, "left", 4); cap(ctx, "agent-1", 900, 230, PAPER, 14, "right", 3);
    cap(ctx, "rain", 1020, 230, MUTE, 14, "left", 4); cap(ctx, "agent-4", 1800, 230, PAPER, 14, "right", 3);
    // pulse: ECG trace, metronome, a presence that beats
    const pk = snap(bt, 0, 0.4);
    ctx.save(); ctx.globalAlpha *= pk;
    const x0 = 120, span = 780, midY = 330, amp = 70, win = 3.2, tA = f.t;
    hair(ctx, x0, midY, x0 + span, midY, LN, 1);
    ctx.beginPath(); for (let s = 0; s <= 340; s++) { const tau = tA - win + (s / 340) * win, ph = tau / BEAT, d = ph - Math.round(ph), x = x0 + (s / 340) * span, y = midY - amp * ecg(d); if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.strokeStyle = PAPER; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.stroke();
    circ(ctx, x0 + span, midY - amp * ecg(f.t / BEAT - Math.round(f.t / BEAT)), 5, ACC);
    mono(ctx, "100 bpm", x0 + span, midY + 52, 16, MUTE, "right");
    V.Presence.draw(ctx, { x: 340, y: 600, r: 120, t: f.t, shape: "sphere", energy: 0.2, speak: 0.4 * f.a.vox, kick: 1.5 * f.kick, spec: f.spec, halo: 1, glow: 0.5, accentFrac: 0.1 });
    ring(ctx, 340, 600, f.t % BEAT, 220, BEAT, PAPER, 1.2);
    // metronome (line drawing)
    const MX = 700, MB = 800, MH = 300, ang = 0.5 * cos(PI * (T / BEAT));
    ctx.save(); ctx.translate(MX, 0); ctx.strokeStyle = MUTE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-90, MB); ctx.lineTo(90, MB); ctx.lineTo(38, MB - MH); ctx.lineTo(-38, MB - MH); ctx.closePath(); ctx.stroke();
    for (let q = 0; q < 9; q++) hair(ctx, 16, MB - MH + 40 + q * 26, 30 - q * 0.8, MB - MH + 40 + q * 26, DIM, 1.2);
    ctx.translate(0, MB - 40); ctx.rotate(ang); hair(ctx, 0, 12, 0, -MH - 50, PAPER, 2.5); ctx.fillStyle = PAPER; ctx.fillRect(-16, -MH * 0.6 - 12, 32, 24); ctx.restore();
    circ(ctx, MX, MB - 40, 8, ST, PAPER, 1.5);
    ctx.restore();
    // rain: points fall from agent-4
    const ak = snap(bt, 0.1, 0.4), top = 380, gnd = 800, nAct = 14 + 96 * V.smooth(0, 1.7, bt);
    ctx.save(); ctx.globalAlpha *= ak;
    agent(ctx, f, 3, 1410, 300, 52, { lit: true, count: 0.6, dot: 1.7, halo: 0.6 });
    hair(ctx, 1040, gnd, 1780, gnd, PAPER, 2);
    for (let i = 0; i < 110; i++) {
      if (i >= nAct) continue;
      const spd = 520 + 380 * rnd(i, 1), per = (gnd - top) / spd, q = T / per + rnd(i, 2), n = floor(q), fr = q - n;
      const x = 1060 + 700 * rnd(i * 31 + n, 3), sz = 2.5 + 3 * rnd(i, 4), y = top + fr * (gnd - top);
      ctx.fillStyle = i % 17 === 0 ? ACC : PAPER; ctx.globalAlpha = ak * (0.35 + 0.5 * rnd(i, 5)); ctx.fillRect(x, y - 12, sz, 12 + sz);
      const age = fr * per;
      if (age < 0.25 && n > 0) { const px = 1060 + 700 * rnd(i * 31 + n - 1, 3), u = age / 0.25; ctx.globalAlpha = ak * (1 - u) * 0.8; for (let s2 = 0; s2 < 3; s2++) ctx.fillRect(px + (s2 - 1) * 14 * u, gnd - 4 - 26 * 4 * u * (1 - u) * (s2 === 1 ? 1 : 0.7), 3, 3); }
    }
    ctx.globalAlpha = ak; mono(ctx, "rain " + (520 + floor(380 * V.smooth(0, 1.7, bt))) + " px/s", 1800, gnd + 34, 14, MUTE, "right");
    ctx.restore();
  }

  /* ------------------------------------------------------------------ BAR 4: four parallel threads, arrivals on a barrier */
  const LYS = [330, 480, 630, 780], LX0 = 330, BARX = 1560, TT = 1.4;
  const LANE = [{ per: BEAT, off: 0 }, { per: 0.3, off: 0 }, { per: BEAT, off: 0.3 }, { per: 0.15, off: 0 }];
  function bar4(ctx, f, bt, T) {
    for (let i = 0; i < 4; i++) {
      const lk = snap(bt, 0.05 * i, 0.3), y = LYS[i];
      ctx.save(); ctx.globalAlpha *= lk;
      hair(ctx, LX0 + 50, y, BARX, y, LN, 1.5);
      ctx.save(); ctx.setLineDash([3, 22]); ctx.lineDashOffset = T * 160 * (1 + i * 0.1); hair(ctx, LX0 + 50, y, BARX, y, DIM, 2); ctx.restore();
      agent(ctx, f, i, 250, y, 54, { lit: false, count: 0.6, dot: 1.9, spin: 1.2 });
      cap(ctx, "thread_" + (i + 1), 250, y + 84, MUTE, 12, "center", 3);
      ctx.restore();
    }
    // barrier
    ctx.save(); ctx.setLineDash([8, 8]); hair(ctx, BARX, 250, BARX, 860, MUTE, 1.5); ctx.restore(); cap(ctx, "barrier", BARX, 236, DIM, 12, "center", 4);
    let total = 0, flash = 0;
    for (let i = 0; i < 4; i++) {
      const { per, off } = LANE[i], y = LYS[i];
      const nLast = floor((T - off) / per);
      for (let nn = nLast - 12; nn <= nLast + floor(TT / per) + 1; nn++) {
        const ta = off + nn * per, d = ta - T; if (ta < 0.05 - TT * 0 && false) continue;
        if (d < 0 || d > TT) { if (d < 0 && d > -0.12) { /* arrival flash */ const a = 1 - (-d) / 0.12; ctx.fillStyle = rgba(ACC, a); ctx.fillRect(BARX - 8, y - 8, 16, 16); } continue; }
        const x = lerp(BARX, LX0 + 50, d / TT), s = 18; ctx.fillStyle = PAPER; ctx.globalAlpha = 0.9; ctx.fillRect(x - s / 2, y - s / 2, s, s); ctx.globalAlpha = 1;
      }
      total += max(0, floor((T - off) / per) + 1);
      if (T > 1.2) { const phase = ((T - off) % per + per) % per; if (phase < 0.08 && T >= off) flash = max(flash, 1 - phase / 0.08); }
    }
    ctx.fillStyle = rgba(PAPER, 0.55 * flash); ctx.fillRect(BARX - 1.5, 250, 3, 610);
    mono(ctx, "threads 4", 120, 224, 18, MUTE); mono(ctx, "clashes 0", 120, 252, 18, PAPER); mono(ctx, "arrivals " + (total + 400), 120, 280, 18, MUTE);
  }

  /* ------------------------------------------------------------------ BAR 5: converge, stack, slam, merged */
  const CY5 = 540, LAYERS = ["pulse", "grain", "glow", "rain"];
  const laneY5 = (i, x, p) => lerp(LYS[i], CY5, p * V.smooth(150, 860, x));
  function layerArt(ctx, i, x, y, w, h) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.strokeStyle = MUTE; ctx.lineWidth = 1.5; ctx.fillStyle = PAPER;
    if (i === 0) { ctx.beginPath(); for (let q = 0; q <= w; q += 4) { const d = ((q % 120) / 120) - 0.5, yy = y + h * 0.7 - h * 0.35 * Math.exp(-(d * d) / 0.0006); q ? ctx.lineTo(x + q, yy) : ctx.moveTo(x + q, yy); } ctx.stroke(); }
    else if (i === 1) { for (let q = 0; q < 160; q++) { ctx.globalAlpha = 0.3 + 0.6 * rnd(q, 4); ctx.fillRect(x + rnd(q, 1) * w, y + rnd(q, 2) * h, 2 + 2 * rnd(q, 5), 2 + 2 * rnd(q, 5)); } }
    else if (i === 2) { for (let q = 1; q <= 5; q++) { ctx.globalAlpha = 0.9 - q * 0.14; ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.5, q * h * 0.1, 0, TAU); ctx.stroke(); } }
    else { for (let q = 0; q < 36; q++) { ctx.globalAlpha = 0.3 + 0.6 * rnd(q, 4); ctx.fillRect(x + 12 + rnd(q, 1) * (w - 24), y + 12 + rnd(q, 2) * (h - 40), 2, 8 + 12 * rnd(q, 5)); } }
    ctx.restore();
  }
  const STACK = [[-90, 60], [-30, 20], [30, -20], [90, -60]], FLANK = [[430, 380], [430, 700], [1490, 700], [1490, 380]];
  function bar5(ctx, f, bt, T) {
    const p = E.inOut3(clamp(bt / 1.0)), sa = bt - 1.32, shk = sa > 0 ? 10 * Math.exp(-sa * 13) * sin(bt * 95) : 0;
    ctx.save(); ctx.translate(shk, shk * 0.6);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); for (let x = 0, q = 0; x <= W; x += 40, q++) { const y = laneY5(i, x, p); if (q) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = LN; ctx.lineWidth = 1.5; ctx.stroke(); ctx.save(); ctx.setLineDash([3, 22]); ctx.lineDashOffset = T * 200; ctx.strokeStyle = MUTE; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    }
    if (bt > 1.2) { ctx.fillStyle = rgba(PAPER, 0.9); ctx.fillRect(900, CY5 - 1.5, W - 900, 3); const u = (bt - 1.2) / 0.9; ctx.fillStyle = ACC; ctx.fillRect(lerp(900, W + 40, E.in2(clamp(u))) - 30, CY5 - 3, 60, 6); }
    // the four agents at the corners
    for (let i = 0; i < 4; i++) {
      const [fx, fy] = FLANK[i], u = snap(bt, 0, 0.5);
      agent(ctx, f, i, fx, fy, 56, { lit: bt > 1.3 && bt < 1.6, count: 0.55, dot: 1.8, halo: bt > 1.3 ? 0.6 : 0, alpha: u });
      cap(ctx, NM[i], fx, fy + 96, MUTE, 12, "center", 3); mono(ctx, bt > 1.8 ? "merged" : "merge", fx, fy + 118, 12, DIM, "center");
    }
    // the layers ride in on their lanes, then slam into one
    const slam = E.in3(clamp((bt - 1.2) / 0.11)), merged = bt >= 1.31, cw = 520, ch = 312;
    for (let i = 0; i < 4; i++) {
      const u = clamp((bt - (0.15 + 0.12 * i)) / 0.62), e = E.out3(u); if (u <= 0) continue;
      const fx = lerp(-340, 960 + STACK[i][0] * (1 - slam), e), os = V.smooth(300, 900, fx), fy = laneY5(i, fx, p) + STACK[i][1] * (1 - slam) * os;
      ctx.save(); ctx.translate(fx, fy); const sc = 1 + (merged ? 0.05 * Math.exp(-(bt - 1.31) * 9) : 0); ctx.scale(sc, sc);
      box(ctx, -cw / 2, -ch / 2, cw, ch, merged ? rgba(GR, 0.5) : GR, merged ? rgba(PAPER, 0.5) : PAPER, 1.5, 3); layerArt(ctx, i, -cw / 2, -ch / 2, cw, ch);
      if (!merged) cap(ctx, "layer " + LAYERS[i], -cw / 2 + 14, -ch / 2 + 24, MUTE, 12, "left", 3);
      ctx.restore();
    }
    if (bt > 1.2) { const a = bt - 1.31; ring(ctx, 960, CY5, a, 520, 0.5, PAPER, 1.5); ring(ctx, 960, CY5, a - 0.08, 380, 0.5, ACC, 1.5); points(ctx, 960, CY5, a, 40, 460, 3); }
    ctx.restore();
    const s2 = bt - 1.8;
    if (s2 > 0) {
      ctx.save(); ctx.globalAlpha *= 0.7 * Math.exp(-s2 * 8); ctx.fillStyle = WHITE; ctx.fillRect(0, 0, W, H); ctx.restore();
      const k = snap(bt, 1.8, 0.2); ctx.save(); ctx.globalAlpha *= clamp(s2 / 0.06);
      disp(ctx, "merged", 960, 280, 70 * lerp(1.3, 1, k), PAPER, "center", 800, 8);
      ctx.strokeStyle = ACC; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(1180, 256); ctx.lineTo(1204, 282); ctx.lineTo(1250, 226); ctx.stroke(); ctx.restore();
    }
    if (bt > 2.2) { ctx.save(); ctx.globalAlpha *= 0.92 * E.in2(clamp((bt - 2.2) / 0.2)); ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }

  /* ------------------------------------------------------------------ BAR 6: lyric words land on a rhythm grid */
  const BS6 = S0 + 6 * BAR, GX0 = 320, GX1 = 1800, GROW = 136, GY0 = 262, GH = 112;
  const tx6 = (t) => GX0 + ((t - (BS6 - 0.1)) / 2.6) * (GX1 - GX0);
  const ROWS6 = [0, 1, 2, 3, 0, 1];
  let LINE6 = null;
  const line6 = () => LINE6 || (LINE6 = V.lines.find((l) => abs(l.start - BS6) < 0.06));
  function bar6(ctx, f, bt, T) {
    const L = line6(); if (!L) return; const tNow = f.t;
    cap(ctx, "rhythm grid  /  100 bpm  /  4:4", 120, 214, DIM, 14, "left", 4);
    for (let r = 0; r < 4; r++) { const y = GY0 + r * GROW; hair(ctx, 120, y + GH + 12, GX1 + 20, y + GH + 12, LN, 1); cap(ctx, NM[r], 120, y + 60, MUTE, 13, "left", 3); agent(ctx, f, r, 262, y + GH / 2, 30, { count: 0.5, dot: 2.2, kick: 1.5, lit: false }); }
    const gTop = 236, gBot = GY0 + 3 * GROW + GH + 30;
    for (let n = 0; n <= 8; n++) {
      const t = BS6 + n * 0.3, x = tx6(t), beat = n % 2 === 0, passed = tNow >= t;
      ctx.fillStyle = beat ? rgba(PAPER, passed ? 0.32 : 0.16) : rgba(PAPER, 0.07); ctx.fillRect(x - 0.75, gTop + (beat ? 0 : 18), 1.5, gBot - gTop - (beat ? 0 : 18));
      if (beat) { const cur = tNow >= t && tNow < t + 0.6; mono(ctx, String(n / 2 + 1), x, 226, cur ? 26 : 20, cur ? PAPER : DIM, "center"); }
    }
    for (let b = 0; b < 24; b++) { const hgt = 4 + f.spec[b] * 60, x = GX0 + b * ((GX1 - GX0) / 24); ctx.fillStyle = rgba(PAPER, 0.1); ctx.fillRect(x + 6, gBot - 12 - hgt, (GX1 - GX0) / 24 - 12, hgt); }
    L.words.forEach((w, wi) => { const r = ROWS6[wi % 6], x0 = tx6(w.t0), wd = max(150, tx6(w.t1) - x0 - 10), yR = GY0 + r * GROW; ctx.save(); ctx.setLineDash([6, 6]); box(ctx, x0, yR, wd, GH, null, LN, 1.5, 3); ctx.restore(); });
    L.words.forEach((w, wi) => {
      const r = ROWS6[wi % 6], x0 = tx6(w.t0), wd = max(150, tx6(w.t1) - x0 - 10), yR = GY0 + r * GROW, tl = tNow - w.t0, u = clamp((tNow - (w.t0 - 0.16)) / 0.16);
      if (u <= 0) return;
      let y, sq = 0; if (tl < 0) { y = lerp(-180, yR, E.in2(u)); sq = -0.12 * u; } else { y = yR; sq = 0.2 * Math.exp(-tl * 14) * cos(tl * 40); }
      const cur = tNow >= w.t0 && tNow < w.t1 + 0.05, cx = x0 + wd / 2;
      if (tl < 0) { ctx.save(); ctx.globalAlpha *= 0.4 * u; ctx.fillStyle = V.vgrad(ctx, 0, y, rgba(PAPER, 0), rgba(PAPER, 0.8)); ctx.fillRect(x0 + wd * 0.48, 0, 2, y); ctx.restore(); }
      ctx.save(); ctx.translate(cx, y + GH); ctx.scale(1 + sq, 1 - sq); ctx.translate(-cx, -(y + GH));
      box(ctx, x0, y, wd, GH, cur ? PAPER : GR, cur ? PAPER : MUTE, 1.5, 3); if (cur) { ctx.fillStyle = ACC; ctx.fillRect(x0, y + GH - 5, wd, 5); }
      ctx.font = `800 96px ${SANS}`; const tw = ctx.measureText(w.w).width, fs = min(96, 96 * (wd - 34) / tw);
      ctx.font = `800 ${fs}px ${SANS}`; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; let lx = cx - ctx.measureText(w.w).width / 2;
      for (let c = 0; c < w.w.length; c++) { const ch = w.w[c], cw = ctx.measureText(ch).width, lt = tl - 0.03 * c, pk = lt < 0 ? 0 : E.out3(clamp(lt / 0.2)); if (pk > 0) { ctx.save(); ctx.translate(lx + cw / 2, y + GH / 2 + fs * 0.34); ctx.scale(0.6 + 0.4 * pk, 0.6 + 0.4 * pk); ctx.fillStyle = cur ? INK : PAPER; ctx.textAlign = "center"; ctx.fillText(ch, 0, 0); ctx.restore(); } lx += cw; }
      ctx.restore();
      if (tl >= 0) { ring(ctx, cx, yR + GH, tl, wd * 0.5 + 40, 0.4, PAPER, 1.2); points(ctx, cx, yR + GH, tl, 14, 110, wi * 3); }
    });
    const px = tx6(tNow);
    if (px > GX0 - 40 && px < GX1 + 40) { ctx.fillStyle = ACC; ctx.fillRect(px - 1, gTop - 6, 2, gBot - gTop + 12); ctx.beginPath(); ctx.moveTo(px - 9, gTop - 18); ctx.lineTo(px + 9, gTop - 18); ctx.lineTo(px, gTop - 4); ctx.closePath(); ctx.fill(); }
    if (bt < 0.32) { ctx.save(); ctx.globalAlpha *= 0.92 * (1 - E.out2(bt / 0.32)); ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }

  /* ------------------------------------------------------------------ BAR 7: code letters, merge, riser */
  const CODE = [
    [["for ", "k"], ["line ", "i"], ["in ", "k"], ["lyrics", "i"], [":", "d"]],
    [["    ", ""], ["for ", "k"], ["letter ", "i"], ["in ", "k"], ["line", "i"], [":", "d"]],
    [["        ", ""], ["pop", "f"], ["(", "d"], ["letter", "i"], [", ", "d"], ["on", "i"], ["=", "d"], ["beat", "i"], [")", "d"]],
    [["frames ", "i"], ["= ", "d"], ["render", "f"], ["(", "d"], ["everything", "i"], [")", "d"]],
    [["merge", "f"], ["(", "d"], ["agents", "i"], [")", "d"], ["  # back to one", "c"]],
  ];
  const TOKC = { k: PAPER, i: MUTE, d: DIM, f: PAPER, c: DIM, "": PAPER };
  const CODEC = (() => { const out = []; let n = 0; CODE.forEach((ln, li) => { let col = 0; ln.forEach(([s, k]) => { for (const ch of s) { out.push({ ch, k, li, col, n: ch === " " ? -1 : n }); if (ch !== " ") n++; col++; } }); }); return out; })();
  const CWIN = { x: 110, y: 200, w: 1130, h: 600 }, MINIX = 1330, MINIY = [300, 450, 600, 750], PIXP = { x: 1650, y: 520 };
  function bar7(ctx, f, bt, T) {
    const wk = snap(bt, 0, 0.35);
    ctx.save(); ctx.translate(CWIN.x + CWIN.w / 2, CWIN.y + CWIN.h / 2); ctx.scale(lerp(0.96, 1, wk), lerp(0.96, 1, wk)); ctx.translate(-CWIN.x - CWIN.w / 2, -CWIN.y - CWIN.h / 2); ctx.globalAlpha *= wk;
    box(ctx, CWIN.x, CWIN.y, CWIN.w, CWIN.h, GR, LN, 1.5, 3); hair(ctx, CWIN.x, CWIN.y + 52, CWIN.x + CWIN.w, CWIN.y + 52, LN, 1);
    cap(ctx, "video.py", CWIN.x + 24, CWIN.y + 33, MUTE, 13, "left", 3); cap(ctx, "utf-8  /  py", CWIN.x + CWIN.w - 24, CWIN.y + 33, DIM, 12, "right", 3);
    ctx.restore();
    ctx.save(); ctx.font = `500 40px ${MONO}`; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    const cwid = ctx.measureText("M").width, lh = 66, cx0 = CWIN.x + 110, cy0 = CWIN.y + 150; let lastX = cx0, lastY = cy0, typed = 0;
    for (const c of CODEC) {
      if (c.n < 0) continue;
      const tx = cx0 + c.col * cwid, ty = cy0 + c.li * lh, ta = 0.2 + c.n * 0.0085, u = (bt - (ta - 0.3)) / 0.3; if (u <= 0) continue;
      const src = c.n % 4, sx = MINIX - 30, sy = MINIY[src] - 60;
      if (u < 1) { const e = E.out2(u), mx = (sx + tx) / 2, my = min(sy, ty) - 90 * (0.4 + rnd(c.n, 2)), ox = lerp(lerp(sx, mx, e), lerp(mx, tx, e), e), oy = lerp(lerp(sy, my, e), lerp(my, ty, e), e); ctx.fillStyle = MUTE; ctx.fillText(c.ch, ox, oy); }
      else { const a = bt - ta, pk = a < 0.14 ? 1 + 0.4 * (1 - a / 0.14) : 1; ctx.save(); ctx.translate(tx + cwid / 2, ty - 12); ctx.scale(pk, pk); ctx.fillStyle = a < 0.09 ? ACC : TOKC[c.k]; ctx.fillText(c.ch, -cwid / 2, 12); ctx.restore(); if (c.n >= typed) { typed = c.n + 1; lastX = tx + cwid; lastY = ty; } }
    }
    for (let li = 0; li < CODE.length; li++) mono(ctx, String(li + 1), CWIN.x + 70, cy0 + li * lh, 24, DIM, "right");
    if (V.blink(f.t, 2.2)) { ctx.fillStyle = ACC; ctx.fillRect(lastX + 2, lastY - 34, cwid * 0.8, 44); }
    ctx.restore();
    // agents merge back into one presence
    const MT = [1.2, 1.4, 1.6, 1.8], FL = 0.36; let absorbed = 0; for (let i = 0; i < 4; i++) if (bt >= MT[i] + FL) absorbed++;
    let hit = 0; for (let i = 0; i < 4; i++) { const a = bt - (MT[i] + FL); if (a >= 0 && a < 0.4) hit = max(hit, Math.exp(-a * 9)); }
    for (let i = 0; i < 4; i++) {
      const tm = MT[i], mk = snap(bt, 0.05 * i, 0.3); let x = MINIX, y = MINIY[i], s = 1;
      if (bt >= tm) { const u = clamp((bt - tm) / FL), e = E.inOut3(u); x = lerp(MINIX, PIXP.x, e); y = lerp(MINIY[i], PIXP.y, e) - 90 * 4 * u * (1 - u); s = 1 - 0.8 * E.in2(u); if (u >= 1) continue; }
      ctx.save(); ctx.globalAlpha *= mk; agent(ctx, f, i, x, y, 40 * s, { count: 0.55, dot: 1.8, lit: bt >= tm }); if (bt < tm) cap(ctx, NM[i], x + 62, y + 4, DIM, 11, "left", 3); ctx.restore();
    }
    const pk = snap(bt, 0.1, 0.5), sleepy = clamp((bt - 2.0) / 0.3), riser = clamp((bt - 1.55) / 0.85);
    V.Presence.draw(ctx, { x: PIXP.x, y: PIXP.y, r: 175 + 14 * hit, t: f.t, shape: "sphere", to: "block", k: E.inOut3(sleepy), energy: f.a.rms * (1 - sleepy), speak: f.a.vox * (1 - sleepy), kick: f.kick * (1 - sleepy) + 0.5 * hit, spec: f.spec, halo: 1 - sleepy, glow: 0.6, alpha: pk * (1 - 0.55 * E.in2(riser)), accentFrac: 0.04 + 0.2 * hit });
    cap(ctx, "subagents  " + (4 - absorbed), PIXP.x, 250, absorbed >= 4 ? PAPER : MUTE, 16, "center", 4);
    if (riser > 0) {
      ctx.save();
      for (let i = 0; i < 46; i++) { const x = rnd(i, 1) * W, spd = 500 + 1800 * rnd(i, 2), len = 30 + 260 * riser * rnd(i, 3), y = H + 100 - (riser * riser * 2.2 + riser * 0.6) * spd * 0.9 - rnd(i, 4) * 300; ctx.globalAlpha = 0.3 * (1 - riser * 0.5) * clamp(riser * 4); ctx.fillStyle = i % 11 === 0 ? ACC : PAPER; ctx.fillRect(x, y, 1.5, len); }
      ctx.restore();
      ctx.save(); ctx.globalAlpha = E.in2(V.smooth(1.5, 2.3, bt)) * 0.85; ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  }

  const BARS = [bar0, bar1, bar2, bar3, bar4, bar5, bar6, bar7];

  /* ------------------------------------------------------------------ scene */
  function drawBar(ctx, f, k, bt, T) { ctx.save(); BARS[k](ctx, f, bt, T); ctx.restore(); }

  V.register("verse3", {
    ownLyrics: true,
    transition: "pixels",
    draw(ctx, f) {
      const T = f.t - S0, k = clamp(floor(T / BAR), 0, 7), bt = T - k * BAR;
      background(ctx, f, T);
      if (k > 0 && bt < 0.1) { const u = bt / 0.1; ctx.save(); ctx.globalAlpha *= 1 - E.out2(u); drawBar(ctx, f, k - 1, bt + BAR, T); ctx.restore(); }
      { const u = clamp(bt / 0.3); ctx.save(); if (k > 0) { const sc = 1 + 0.035 * (1 - E.out5(u)); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2); ctx.globalAlpha *= min(1, u * 9); } drawBar(ctx, f, k, max(bt, 0), max(T, 0)); ctx.restore(); }
      // accent tick on every bar line
      if (k > 0 && bt < 0.35) { const u = bt / 0.35; ctx.fillStyle = ACC; ctx.fillRect(lerp(-400, W, E.out3(u)), 96, 400, 3); }
      if (k >= 1 && k <= 5) { ctx.save(); if (k === 5 && bt > 2.2) ctx.globalAlpha *= 0; strip(ctx, f, T, k, bt); ctx.restore(); }
      if (k === 0) strip(ctx, f, T, k, bt);
      if (k !== 6) V.caption(ctx, f);
    },
  });
})();
