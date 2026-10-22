/* Pix: the music video's hero. A little hovering robot with a screen face. Original design, drawn in Canvas2D.
 *
 * V.Pix.draw(ctx, o) -> { head:{x,y}, handL:{x,y}, handR:{x,y}, mouth:{x,y} }   (positions in canvas units)
 *
 * o (all optional):
 *   x, y        position of the neck (centre of the character), s scale (1 = about 520 px tall), rot radians, flip (-1 mirrors)
 *   t           time for idle motion (blink, antenna, hover)
 *   look        [-1..1, -1..1] where the eyes look
 *   eyes        'cursor' (default block eyes) | 'happy' | 'focus' | 'wide' | 'sleep' | 'spark' | 'sad' | 'wink' | 'off'
 *   open        eye openness 0..1 (blink is added automatically unless blink:false)
 *   mouth       0..1 mouth opening (use f.a.vox*k for lip sync), smile -1..1
 *   armL, armR  shoulder angle in degrees: 0 hangs down, 90 sideways, 180 straight up. elbowL/elbowR bend in degrees
 *   legs        'hang' (default) | 'dance' (kicks with t)
 *   squash      -0.3..0.3 (positive = squash wide and short, negative = stretch tall)
 *   tint        torso colour, glow colour (eyes)  eye = '#27e1ff'
 *   bars        array 0..1 for the chest equaliser (e.g. f.spec slice); pulse 0..1 antenna pulse
 *   acc         { phones, shades, cape, mic, crown, bandana }
 *   alpha       opacity
 */
(function () {
  const V = window.V;
  const { clamp, lerp } = V;
  const OUT = "#12163a";
  const LW = 7;

  function limb(ctx, pts, w, col) {
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = OUT; ctx.lineWidth = w + LW * 2; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
  }

  function arm(ctx, side, ang, elbow, col, tint) {
    // shoulder position; side=-1 left (viewer's left), +1 right. angle 0 down, positive raises outward.
    const sx = side * 70, sy = 22, a = (ang * Math.PI) / 180, b = ((ang + elbow * side * -1) * Math.PI) / 180;
    const u = 58, l = 54;
    const ex = sx + side * Math.sin(a) * u, ey = sy + Math.cos(a) * u;
    const hx = ex + side * Math.sin(b) * l, hy = ey + Math.cos(b) * l;
    limb(ctx, [[sx, sy], [ex, ey], [hx, hy]], 24, "#dcd7ff");
    // cuff
    ctx.fillStyle = tint; ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(ex + (hx - ex) * 0.62, ey + (hy - ey) * 0.62, 15, 0, V.TAU); ctx.fill(); ctx.stroke();
    // hand
    ctx.fillStyle = "#f6f4ff"; ctx.strokeStyle = OUT; ctx.lineWidth = LW; ctx.beginPath(); ctx.arc(hx, hy, 20, 0, V.TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(120,110,200,0.25)"; ctx.beginPath(); ctx.arc(hx + 5, hy + 6, 11, 0, V.TAU); ctx.fill();
    return { x: hx, y: hy };
  }

  function eyeShape(ctx, kind, cx, cy, open, col, look, side, t) {
    const lx = look[0] * 9, ly = look[1] * 7;
    ctx.save(); ctx.translate(cx + lx, cy + ly);
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = "round";
    if (kind === "happy") { ctx.lineWidth = 13; ctx.beginPath(); ctx.arc(0, 14, 24, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (kind === "sleep") { ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(-22, 2); ctx.quadraticCurveTo(0, 14, 22, 2); ctx.stroke(); }
    else if (kind === "spark") { const r = 30 + 4 * Math.sin(t * 9 + side); ctx.beginPath(); for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.28 : r, an = (i * Math.PI) / 4 - Math.PI / 2; ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); } ctx.closePath(); ctx.fill(); }
    else if (kind === "off") { /* dark */ }
    else if (kind === "sad") { V.rr(ctx, -16, -26 * open, 32, 52 * open, 14); ctx.fill(); ctx.fillStyle = "#0c1230"; ctx.beginPath(); ctx.moveTo(-24 * side * -1, -34); ctx.lineTo(24 * side * -1, -12); ctx.lineTo(-24 * side * -1, -12); ctx.fill(); }
    else {
      let w = 34, h = 58;
      if (kind === "wide") { w = 40; h = 70; } if (kind === "focus") { h = 34; w = 40; }
      const hh = Math.max(5, h * open);
      if (kind === "wink" && side > 0) { ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(-22, 4); ctx.quadraticCurveTo(0, -12, 22, 4); ctx.stroke(); }
      else { V.rr(ctx, -w / 2, -hh / 2, w, hh, Math.min(w / 2, 16)); ctx.fill(); if (hh > 22) { ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.beginPath(); ctx.arc(-6, -hh / 2 + 14, 6.5, 0, V.TAU); ctx.fill(); } }
    }
    ctx.restore();
  }

  const Pix = (V.Pix = {});
  Pix.draw = function (ctx, o = {}) {
    const t = o.t ?? 0, x = o.x ?? 960, y = o.y ?? 600, s = o.s ?? 1, flip = o.flip || 1;
    const eyeCol = o.eye || "#27e1ff", tint = o.tint || "#ff3ea5", pulse = o.pulse ?? 0;
    const look = o.look || [0, 0], mouth = clamp(o.mouth ?? 0, 0, 1), smile = o.smile ?? 0.6;
    const hover = o.hover === false ? 0 : Math.sin(t * 2.4) * 7;
    const sq = o.squash || 0;
    const armL = o.armL ?? 18 + Math.sin(t * 2.4) * 4, armR = o.armR ?? 18 - Math.sin(t * 2.4) * 4;
    // blink (deterministic)
    let open = o.open ?? 1;
    if (o.blink !== false) { const per = 3.3, k = Math.floor(t / per), ph = t - k * per, at = 0.4 + V.rand(k, 5) * 2.2; if (ph > at && ph < at + 0.16) open *= Math.abs(1 - (ph - at) / 0.08) * 0.95 + 0.05; }
    const out = {};
    const base = ctx.getTransform();
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    ctx.translate(x, y + hover * s); ctx.rotate(o.rot || 0); ctx.scale(s * flip * (1 + sq), s * (1 - sq)); // flip mirrors the whole figure
    const acc = o.acc || {};
    // soft ground shadow/hover jets
    if (o.jets !== false) { V.glow(ctx, 0, 190, 90 + 14 * Math.sin(t * 9), eyeCol, 0.18 + 0.1 * pulse); }

    // cape
    if (acc.cape) {
      const c = acc.cape === true ? "#ff3e6c" : acc.cape; ctx.fillStyle = c; ctx.strokeStyle = OUT; ctx.lineWidth = LW; ctx.beginPath();
      const w = Math.sin(t * 5) * 14; ctx.moveTo(-60, 10); ctx.quadraticCurveTo(-130 + w, 120, -150 + w * 2, 250 + w); ctx.quadraticCurveTo(-60, 230 - w, 0, 260 + w); ctx.quadraticCurveTo(70, 230 + w, 150 - w * 2, 250 - w); ctx.quadraticCurveTo(130 - w, 120, 60, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // legs
    const dance = o.legs === "dance";
    for (const sd of [-1, 1]) {
      const swing = dance ? Math.sin(t * 7.4 + (sd > 0 ? Math.PI : 0)) : Math.sin(t * 2.4 + sd) * 0.12;
      const lx = sd * 32, ly = 112, ex = lx + swing * 46 * sd * 0.5, ey = ly + 44 - Math.abs(swing) * 12;
      limb(ctx, [[lx, ly], [ex, ey]], 24, "#dcd7ff");
      ctx.fillStyle = tint; ctx.strokeStyle = OUT; ctx.lineWidth = LW; ctx.beginPath(); ctx.ellipse(ex + sd * 8, ey + 10, 27, 15, 0, 0, V.TAU); ctx.fill(); ctx.stroke();
    }
    // torso
    const tg = ctx.createLinearGradient(0, -10, 0, 125); tg.addColorStop(0, V.shade(tint, 0.18)); tg.addColorStop(1, V.shade(tint, -0.15));
    V.rr(ctx, -66, -8, 132, 126, 44); ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = LW; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.22)"; V.rr(ctx, -52, 4, 26, 62, 13); ctx.fill();
    // chest display
    V.rr(ctx, -40, 34, 80, 58, 16); ctx.fillStyle = "#0c1230"; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.stroke();
    const bars = o.bars;
    for (let i = 0; i < 5; i++) {
      const v = bars ? clamp(bars[i] ?? 0.2) : 0.3 + 0.5 * Math.abs(Math.sin(t * 5 + i * 1.7));
      const h = 8 + v * 34; ctx.fillStyle = [eyeCol, "#ffd23f", "#ff7ac8", "#9dff3c", eyeCol][i]; V.rr(ctx, -30 + i * 14, 84 - h, 9, h, 4); ctx.fill();
    }
    const toCanvas = (pt) => { const q = base.inverse().multiply(ctx.getTransform()).transformPoint(new DOMPoint(pt.x, pt.y)); return { x: q.x, y: q.y }; };
    // arms (behind the head)
    const hL = arm(ctx, -1, armL, o.elbowL ?? 14, tint, tint), hR = arm(ctx, 1, armR, o.elbowR ?? 14, tint, tint);
    out.handL = toCanvas(hL); out.handR = toCanvas(hR); // canvas (design) coordinates
    if (acc.mic) { const h = hR; ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(-0.5); ctx.fillStyle = "#2a2f5c"; ctx.strokeStyle = OUT; ctx.lineWidth = 5; V.rr(ctx, -9, -10, 18, 58, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#cfd3ff"; ctx.beginPath(); ctx.arc(0, -22, 21, 0, V.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }

    // neck
    ctx.fillStyle = "#b9b3f0"; ctx.strokeStyle = OUT; ctx.lineWidth = 5; V.rr(ctx, -22, -22, 44, 34, 8); ctx.fill(); ctx.stroke();

    // head
    const hx = 0, hy = -128, hw = 250, hh = 208;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(Math.sin(t * 1.3) * 0.015 + (o.tilt || 0));
    // antenna
    const aw = Math.sin(t * 3.1) * 8 + (o.antLean || 0);
    ctx.strokeStyle = OUT; ctx.lineWidth = 15; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(0, -hh / 2 + 4); ctx.quadraticCurveTo(aw * 0.4, -hh / 2 - 26, aw, -hh / 2 - 52); ctx.stroke();
    ctx.strokeStyle = "#b9b3f0"; ctx.lineWidth = 7; ctx.stroke();
    ctx.save(); ctx.translate(aw, -hh / 2 - 66); ctx.rotate(Math.PI / 4 + t * 0.4);
    V.glow(ctx, 0, 0, 52 + 30 * pulse, "#ffd23f", 0.55 + 0.4 * pulse);
    ctx.fillStyle = "#ffd23f"; ctx.strokeStyle = OUT; ctx.lineWidth = 6; const q = 17 + 5 * pulse; V.rr(ctx, -q, -q, q * 2, q * 2, 5); ctx.fill(); ctx.stroke(); ctx.restore();
    // bezel
    const bg = ctx.createLinearGradient(-hw / 2, -hh / 2, hw / 2, hh / 2); bg.addColorStop(0, "#fbfaff"); bg.addColorStop(1, "#bdb6f2");
    V.rr(ctx, -hw / 2, -hh / 2, hw, hh, 64); ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = LW + 1; ctx.stroke();
    // ear pods
    for (const sd of [-1, 1]) { V.rr(ctx, sd * hw / 2 - (sd > 0 ? 6 : 20), -34, 26, 68, 13); ctx.fillStyle = tint; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.stroke(); }
    // screen
    const sw = 206, sh = 164;
    V.rr(ctx, -sw / 2, -sh / 2, sw, sh, 44); ctx.fillStyle = "#0a0f2c"; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.stroke();
    ctx.save(); V.rr(ctx, -sw / 2, -sh / 2, sw, sh, 44); ctx.clip();
    const sg = ctx.createRadialGradient(0, -10, 10, 0, -10, 140); sg.addColorStop(0, V.rgba(eyeCol, 0.22 + 0.1 * (o.glow ?? 0.5))); sg.addColorStop(1, V.rgba(eyeCol, 0)); ctx.fillStyle = sg; ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
    // face
    const kind = o.eyes || "cursor";
    if (acc.shades) {
      ctx.fillStyle = "#05060f"; ctx.strokeStyle = eyeCol; ctx.lineWidth = 4;
      V.rr(ctx, -84, -36, 76, 52, 18); ctx.fill(); ctx.stroke(); V.rr(ctx, 8, -36, 76, 52, 18); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, -20); ctx.lineTo(8, -20); ctx.stroke();
      ctx.fillStyle = V.rgba(eyeCol, 0.5); ctx.beginPath(); ctx.moveTo(-70, -30); ctx.lineTo(-40, -30); ctx.lineTo(-62, 8); ctx.lineTo(-76, 8); ctx.fill();
    } else {
      eyeShape(ctx, kind, -46, -16, clamp(open), eyeCol, look, -1, t);
      eyeShape(ctx, kind, 46, -16, clamp(open), eyeCol, look, 1, t);
    }
    // cheeks
    ctx.fillStyle = "rgba(255,90,160,0.38)"; ctx.beginPath(); ctx.ellipse(-76, 24, 17, 9, 0, 0, V.TAU); ctx.ellipse(76, 24, 17, 9, 0, 0, V.TAU); ctx.fill();
    // mouth
    const my = 44; out.mouth = null;
    if (mouth > 0.06) {
      const mw = 34 + 26 * mouth, mh = 8 + 38 * mouth;
      ctx.beginPath(); ctx.moveTo(-mw / 2, my - mh * 0.18); ctx.quadraticCurveTo(0, my - mh * 0.3, mw / 2, my - mh * 0.18); ctx.quadraticCurveTo(mw * 0.46, my + mh, 0, my + mh); ctx.quadraticCurveTo(-mw * 0.46, my + mh, -mw / 2, my - mh * 0.18);
      ctx.fillStyle = "#ff4d8d"; ctx.fill(); ctx.strokeStyle = eyeCol; ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.stroke();
      if (mh > 28) { ctx.fillStyle = "#ff9ac0"; ctx.beginPath(); ctx.ellipse(0, my + mh * 0.78, mw * 0.28, mh * 0.2, 0, 0, V.TAU); ctx.fill(); }
    } else {
      ctx.strokeStyle = eyeCol; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-24, my - 6 * smile); ctx.quadraticCurveTo(0, my + 24 * smile, 24, my - 6 * smile); ctx.stroke();
    }
    // glass highlight
    ctx.fillStyle = "rgba(255,255,255,0.07)"; ctx.beginPath(); ctx.moveTo(-sw / 2, -sh / 2); ctx.lineTo(-10, -sh / 2); ctx.lineTo(-sw / 2 + 0, 36); ctx.closePath(); ctx.fill();
    ctx.restore();
    // headphones
    if (acc.phones) {
      const pc = acc.phones === true ? "#ffd23f" : acc.phones;
      ctx.strokeStyle = OUT; ctx.lineWidth = 24; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(0, 8, 142, Math.PI * 1.07, Math.PI * 1.93); ctx.stroke();
      ctx.strokeStyle = pc; ctx.lineWidth = 12; ctx.stroke();
      for (const sd of [-1, 1]) { V.rr(ctx, sd * 138 - 22, -48, 44, 96, 20); ctx.fillStyle = pc; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.stroke(); ctx.fillStyle = "rgba(255,255,255,0.35)"; V.rr(ctx, sd * 138 - 12, -34, 12, 40, 6); ctx.fill(); }
    }
    if (acc.crown) {
      ctx.fillStyle = "#ffd23f"; ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-60, -hh / 2 + 6); ctx.lineTo(-68, -hh / 2 - 44); ctx.lineTo(-30, -hh / 2 - 18); ctx.lineTo(0, -hh / 2 - 56); ctx.lineTo(30, -hh / 2 - 18); ctx.lineTo(68, -hh / 2 - 44); ctx.lineTo(60, -hh / 2 + 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (acc.bandana) {
      ctx.fillStyle = acc.bandana === true ? "#ff3e6c" : acc.bandana; ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-hw / 2 + 6, -hh / 2 + 40); ctx.quadraticCurveTo(0, -hh / 2 + 18, hw / 2 - 6, -hh / 2 + 40); ctx.lineTo(hw / 2 - 6, -hh / 2 + 62); ctx.quadraticCurveTo(0, -hh / 2 + 40, -hw / 2 + 6, -hh / 2 + 62); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    out.head = { x: x, y: y + hover * s - 128 * s };
    ctx.restore(); // head
    ctx.restore();
    return out;
  };

  /** Ready-made poses: return partial options. p = time-based phase. */
  Pix.poses = {
    idle: (t) => ({ armL: 16 + Math.sin(t * 2.4) * 4, armR: 16 - Math.sin(t * 2.4) * 4 }),
    cheer: (t) => ({ armL: 150 + Math.sin(t * 9) * 18, armR: 150 - Math.sin(t * 9) * 18, elbowL: 20, elbowR: 20, eyes: "happy", smile: 1 }),
    dance: (t) => ({ armL: 100 + Math.sin(t * 7.4) * 50, armR: 100 - Math.sin(t * 7.4) * 50, legs: "dance", rot: Math.sin(t * 3.7) * 0.07 }),
    type: (t) => ({ armL: 38 + Math.sin(t * 17) * 5, armR: 38 + Math.sin(t * 17 + 2) * 5, elbowL: 60, elbowR: 60, eyes: "focus" }),
    think: () => ({ armL: 14, armR: 120, elbowR: 120, eyes: "focus", look: [0.6, -0.5] }),
    point: () => ({ armR: 120, elbowR: 4 }),
  };
})();
