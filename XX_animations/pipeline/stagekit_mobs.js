// stagekit_mobs.js - mobs and big effects for the speedrun stories: blaze, enderman, end crystal, ender dragon (all vanilla textures on box models),
// static sprites (eyes in frames ...), end-portal starfield, beams and light rays.  Load after stagekit.js.
//
// events (written by stagelib.py):
//   mob   {id, kind: blaze|enderman|crystal|dragon, t, x, y, face, gone?}        a mob that exists from t (until gone)
//   mpath {id, pts: [[t, x, y, face?], ...]}                                      movement (linear between points; equal t = teleport)
//   mact  {id, t, dur, kind: hurt|die|scream|shoot|armsup}                        short actions
//   mpose {id, t, dur, to}                                                        dragon: 0 = flying, 1 = low over the island (head down)
//   sprite {t, t1?, item, x, y, size, bob, spin}   static item sprite            endportal {t, t1?, x0, y0, x1, y1}
//   beam  {t, dur, x0, y0, x1, y1, color, w}       glowing line                    rays {t, dur, x, y, n, color}   vertical light rays from a point up
(() => {
  const { of, I, ev } = SK, PORTRAIT = SK.PORTRAIT;
  const mobs = {};
  for (const e of of('mob')) if (e.kind !== 'villager') mobs[e.id] = Object.assign({ path: [], acts: [], poses: [] }, e);
  for (const e of of('mpath')) if (mobs[e.id]) mobs[e.id].path = e.pts;
  for (const e of of('mact')) if (mobs[e.id]) mobs[e.id].acts.push(e);
  for (const e of of('mpose')) if (mobs[e.id]) mobs[e.id].poses.push(e);

  function mobPos(m, t) {
    const p = m.path; if (!p.length) return { x: m.x, y: m.y, face: m.face ?? 1, moving: false, dx: 0 };
    let i = 0; while (i < p.length - 1 && t >= p[i + 1][0]) i++;
    const a = p[i], b = p[i + 1] || a; const span = b[0] - a[0];
    const k = span > 1e-4 ? clamp((t - a[0]) / span) : 1, e = b[4] ? ease.inOut(k) : k;
    const x = lerp(a[1], b[1], e), y = lerp(a[2], b[2], e) + (b[5] ? 4 * b[5] * k * (1 - k) : 0);
    const dx = b[1] - a[1], face = b[3] ?? (Math.abs(dx) > .01 ? Math.sign(dx) : (a[3] ?? m.face ?? 1));
    return { x, y, face, moving: span > 1e-4 && t < b[0] && Math.abs(dx) > .01, dx: span > 1e-4 ? dx / span : 0 };
  }
  const act = (m, t, kind) => { for (const q of m.acts) if (q.kind === kind && t >= q.t && t < q.t + q.dur) return clamp((t - q.t) / q.dur); return -1; };
  const poseK = (m, t) => { let v = 0; for (const q of m.poses) { if (t < q.t) break; v = lerp(v, q.to, ease.inOut(clamp((t - q.t) / Math.max(.01, q.dur)))); } return v; };
  const outline = .13;

  // ---------------------------------------------------------------- enderman (3.1 blocks tall)
  function drawEnderman(m, t, P, st) {
    const B = P.B, T = B * 2.9 / 50, X = P.sx(st.x), Y = P.sy(st.y), img = I('entity_enderman_enderman'), eyes = I('entity_enderman_enderman_eyes');
    const walk = st.moving ? Math.sin(st.x * 5) * .42 : 0, up = act(m, t, 'armsup') >= 0 ? 1 : 0, hurt = act(m, t, 'hurt'), scream = act(m, t, 'scream') >= 0;
    const yaw = st.face > 0 ? 58 : -58, shake = scream || hurt >= 0 ? Math.sin(t * 60) * .6 : 0, armA = up ? -2.2 + Math.sin(t * 18) * .15 : walk * 1.1;
    const parts = [
      { x0: -3, y0: 0, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0, swingX: { cy: 30, cz: 0, a: walk } }, { x0: 1, y0: 0, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0, swingX: { cy: 30, cz: 0, a: -walk } },
      { x0: -4, y0: 30, z0: -2, w: 8, h: 12, d: 4, u: 32, v: 16 },
      { x0: -6, y0: 10, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0, swingX: { cy: 40, cz: 0, a: -armA } }, { x0: 4, y0: 10, z0: -1, w: 2, h: 30, d: 2, u: 56, v: 0, swingX: { cy: 40, cz: 0, a: armA } },
      { x0: -4 + shake, y0: 42, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
    ];
    const o = { img, yaw, pitch: 10, outline, flash: hurt >= 0 ? .6 * (1 - hurt) : 0 };
    drawBoxes(X, Y, T, parts, o);
    drawBoxes(X, Y, T, [parts[5]], { img: eyes, yaw, pitch: 10, outline: 0.01, shade: false });
  }

  // ---------------------------------------------------------------- blaze (hovering head + 12 orbiting rods)
  function drawBlaze(m, t, P, st) {
    const B = P.B, T = B / 16, X = P.sx(st.x), hov = Math.sin(t * 2.4 + m.id.length) * .22, Y = P.sy(st.y + hov), img = I('entity_blaze');
    const hurt = act(m, t, 'hurt'), shoot = act(m, t, 'shoot'), yaw = st.face > 0 ? 58 : -58, parts = [];
    for (let i = 0; i < 12; i++) {
      const ring = Math.floor(i / 4), a = t * (ring === 1 ? -2.4 : 2.8) + (i % 4) * Math.PI / 2 + ring * .7, R = [9, 7, 5][ring] * (shoot >= 0 ? 1 + .5 * Math.sin(shoot * Math.PI) : 1);
      parts.push({ x0: Math.cos(a) * R - 1, y0: [3, 9, 15][ring] + Math.sin(t * 3 + i) * 1.2, z0: Math.sin(a) * R - 1, w: 2, h: 8, d: 2, u: 0, v: 16 });
    }
    parts.push({ x0: -4, y0: 21, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 });
    drawBoxes(X, Y, T, parts, { img, yaw, pitch: 12, outline, flash: hurt >= 0 ? .6 * (1 - hurt) : 0 });
  }

  // ---------------------------------------------------------------- end crystal (two nested rotating cubes)
  function drawCrystal(m, t, P, st) {
    const B = P.B, X = P.sx(st.x), Y = P.sy(st.y + .9 + Math.sin(t * 2 + st.x) * .12), img = I('entity_end_crystal_end_crystal'), yaw = (t * 70 + st.x * 20) % 360;
    const pulse = act(m, t, 'hurt');
    const glow = ctx.createRadialGradient(X, Y, 0, X, Y, B * 1.3); glow.addColorStop(0, 'rgba(255,120,255,.45)'); glow.addColorStop(1, 'rgba(255,120,255,0)'); ctx.fillStyle = glow; ctx.fillRect(X - B * 1.4, Y - B * 1.4, B * 2.8, B * 2.8);
    drawBoxes(X, Y, B * 1.15 / 8, [{ x0: -4, y0: -4, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 }], { img, yaw, pitch: 18, outline: .08, flash: pulse >= 0 ? .5 : 0 });
    drawBoxes(X, Y, B * .75 / 8, [{ x0: -4, y0: -4, z0: -4, w: 8, h: 8, d: 8, u: 32, v: 0 }], { img, yaw: -yaw * 1.3, pitch: 18, outline: .08, flash: pulse >= 0 ? .5 : 0 });
  }

  // ---------------------------------------------------------------- ender dragon (vanilla cube layout, own pose + flap); model space: y up, front +z, body centred
  function dragonParts(t, flap, low, die) {
    const parts = [], zo = 14;                                                 // wings sit near the shoulders
    const wing = sgn => {                                                      // sgn = +1 right wing, -1 left wing
      const a1 = sgn * (.12 + flap), a2 = sgn * (flap * .55 + (die ? .2 : -.05)), sx = sgn * 12, sy = 8, bx = sgn > 0 ? 12 : -68, tx = sgn > 0 ? 68 : -124, el = sgn * 68;
      return [
        { x0: bx, y0: sy, z0: zo - 58, w: 56, h: 0, d: 56, u: -56, v: 88, swingZ: { cx: sx, cy: sy, a: a1 } },
        { x0: tx, y0: sy, z0: zo - 58, w: 56, h: 0, d: 56, u: -56, v: 144, swingZ: { cx: el, cy: sy, a: a2 }, swingZ2: { cx: sx, cy: sy, a: a1 } },
        { x0: bx, y0: sy - 4, z0: zo - 4, w: 56, h: 8, d: 8, u: 112, v: 88, swingZ: { cx: sx, cy: sy, a: a1 } },
        { x0: tx, y0: sy - 2, z0: zo - 2, w: 56, h: 4, d: 4, u: 112, v: 136, swingZ: { cx: el, cy: sy, a: a2 }, swingZ2: { cx: sx, cy: sy, a: a1 } },
      ];
    };
    parts.push(...wing(1), ...wing(-1));
    parts.push({ x0: -12, y0: -12, z0: -32, w: 24, h: 24, d: 64, u: 0, v: 0 });                          // body
    for (let k = 0; k < 6; k++) { const zc = -32 - 9 * (k + 1), yc = -2 - 2.5 * k; parts.push({ x0: -5, y0: yc - 5, z0: zc - 5, w: 10, h: 10, d: 10, u: 192, v: 104 }); }   // tail
    const nk = k => ({ y: lerp(2 + k * 5, -6 - k * 7, low), z: 32 + 9 * (k + 1) });
    for (let k = 0; k < 5; k++) { const n = nk(k); parts.push({ x0: -5, y0: n.y - 5, z0: n.z - 5, w: 10, h: 10, d: 10, u: 192, v: 104 }); }   // neck
    const h = nk(5), hy = h.y + 2, hz = h.z + 6;
    parts.push({ x0: -8, y0: hy - 8, z0: hz - 8, w: 16, h: 16, d: 16, u: 112, v: 30 });                  // head
    parts.push({ x0: -6, y0: hy - 2, z0: hz + 8, w: 12, h: 5, d: 16, u: 176, v: 44 });                   // upper lip
    parts.push({ x0: -6, y0: hy - 6 - (low > .5 ? 2 : 0), z0: hz + 8, w: 12, h: 4, d: 16, u: 176, v: 65 });   // jaw
    parts.push({ x0: 8, y0: -34, z0: 14, w: 8, h: 24, d: 8, u: 112, v: 104 }, { x0: -16, y0: -34, z0: 14, w: 8, h: 24, d: 8, u: 112, v: 104 });      // front legs
    parts.push({ x0: 8, y0: -44, z0: -34, w: 16, h: 32, d: 16, u: 0, v: 0 }, { x0: -24, y0: -44, z0: -34, w: 16, h: 32, d: 16, u: 0, v: 0 });        // rear legs
    return parts;
  }
  function drawDragon(m, t, P, st) {
    const B = P.B, T = B * (m.size || .85) / 16, low = poseK(m, t), die = act(m, t, 'die'), hurt = act(m, t, 'hurt');
    if (m.gone !== undefined && t >= m.gone) return;
    const flap = Math.sin(t * (low > .5 ? 2.6 : 3.4)) * (low > .5 ? .35 : .6), yaw = st.face > 0 ? 52 : -52, X = P.sx(st.x), Y = P.sy(st.y);
    const flash = die >= 0 ? Math.min(1, die * 1.2) * .9 : hurt >= 0 ? .55 * (1 - hurt) : 0, shake = die >= 0 ? Math.sin(t * 70) * 1.5 * (1 - die * .5) : 0;
    drawBoxes(X + shake * T, Y, T, dragonParts(t, flap, low, die >= 0), { img: I('entity_enderdragon_dragon'), yaw, pitch: 14, outline: .1, flash });
  }

  // ---------------------------------------------------------------- effects
  function drawSprite(e, t, P) {
    if (t < e.t || (e.t1 !== undefined && t >= e.t1)) return; const d = SK.S.defs.items[e.item]; if (!d) return;
    const im = SK.itemImg(d, t), w = im.width, B = P.B, sz = B * (e.size || .6), bob = e.bob ? Math.sin(t * 3 + e.x) * .06 : 0, pop = ease.outBack(clamp((t - e.t) / .22));
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(P.sx(e.x), P.sy(e.y + bob)); ctx.scale(pop * (e.spin ? Math.max(.2, Math.abs(Math.cos(t * 2.4))) : 1), pop);
    if (e.glow) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, sz); g.addColorStop(0, e.glow); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(-sz, -sz, sz * 2, sz * 2); }
    ctx.drawImage(im, 0, 0, w, w, -sz / 2, -sz / 2, sz, sz); ctx.restore();
  }
  function drawEndPortal(e, t, P) {
    if (t < e.t || (e.t1 !== undefined && t >= e.t1)) return; const k = clamp((t - e.t) / .5), x = P.sx(e.x0), y = P.sy(e.y1), w = (e.x1 - e.x0) * P.B, h = (e.y1 - e.y0) * P.B;
    ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = '#03010a'; ctx.fillRect(x, y, w, h);
    const r = rng(11), cols = ['#2de0c9', '#5ad1ff', '#9d6bff', '#ffffff', '#2fe08a'];
    for (let i = 0; i < 70; i++) { const px = r() * w, py = (((r() * h) - t * (10 + r() * 30) * (P.B / 60)) % h + h) % h, s = (2 + r() * 4) * Math.max(1, P.B / 70), a = .4 + .6 * Math.abs(Math.sin(t * 2 + i)); ctx.globalAlpha = k * a; ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(x + px, y + py, s, s); }
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(120,255,235,.0)'); g.addColorStop(1, 'rgba(120,255,235,.35)'); ctx.globalAlpha = k; ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
  function drawBeam(e, t, P) {
    const age = t - e.t; if (age < 0 || age > e.dur) return; const a = Math.min(1, age / .12, (e.dur - age) / .2), B = P.B;
    if (e.from) { const p = mobPos(mobs[e.from], t), q = mobPos(mobs[e.to], t); e = Object.assign({}, e, { x0: p.x, y0: p.y + .9, x1: q.x, y1: q.y + 1.0 }); }
    ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'round'; ctx.shadowColor = e.color || '#ff7bff'; ctx.shadowBlur = 20; ctx.strokeStyle = e.color || '#ff7bff'; ctx.lineWidth = (e.w || .22) * B;
    ctx.beginPath(); ctx.moveTo(P.sx(e.x0), P.sy(e.y0)); ctx.lineTo(P.sx(e.x1), P.sy(e.y1)); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = (e.w || .22) * B * .35; ctx.stroke(); ctx.restore();
  }
  function drawRays(e, t, P) {
    const age = t - e.t; if (age < 0 || age > e.dur) return; const a = Math.min(1, age / .4, (e.dur - age) / .6), B = P.B, r = rng(e.seed || 3);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (e.n || 9); i++) { const ang = (r() - .5) * 1.1 + Math.sin(t * 1.5 + i) * .08, w = (.35 + r() * .5) * B, x = P.sx(e.x), y = P.sy(e.y), len = H * 1.4; const g = ctx.createLinearGradient(x, y, x + Math.sin(ang) * len, y - Math.cos(ang) * len); g.addColorStop(0, `rgba(255,255,255,${.2 * a})`); g.addColorStop(1, 'rgba(180,120,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + Math.sin(ang) * len + w * 1.6, y - Math.cos(ang) * len); ctx.lineTo(x + Math.sin(ang) * len - w * 1.6, y - Math.cos(ang) * len); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }

  SK.hooks.world = (SK.hooks.world || []).concat([(t, P) => {
    for (const e of of('endportal')) drawEndPortal(e, t, P);
    for (const id in mobs) {
      const m = mobs[id]; if (t < m.t || (m.gone !== undefined && t >= m.gone)) continue; const st = mobPos(m, t);
      if (window.W3) continue;                                               // drawn in 3D by world3d.js
      if (m.kind === 'enderman') drawEnderman(m, t, P, st); else if (m.kind === 'blaze') drawBlaze(m, t, P, st); else if (m.kind === 'crystal') drawCrystal(m, t, P, st); else if (m.kind === 'dragon') drawDragon(m, t, P, st);
    }
    for (const e of of('sprite')) drawSprite(e, t, P);
  }]);
  SK.hooks.fx = (SK.hooks.fx || []).concat([(t, P) => { for (const e of of('beam')) drawBeam(e, t, P); for (const e of of('rays')) drawRays(e, t, P); }]);
  SK.mobPos = (id, t) => mobPos(mobs[id], t);
  SK.mobActs = id => mobs[id] ? mobs[id].acts : [];
  SK.mobPoseK = (id, t) => mobs[id] ? poseK(mobs[id], t) : 0;
})();
