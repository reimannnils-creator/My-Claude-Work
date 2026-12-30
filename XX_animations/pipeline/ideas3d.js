// ideas3d.js - "Animating your Minecraft ideas" inside a real 3D Minecraft meadow (mcworld.js), natural movement (motion.js).
// Usage: const draw = ideas3d({ ideas: [{ cue, react, name, text, col, gag }], captions: { cue: text } });
// Gag time u matches the sound events of build_audio.py (u = t - cue start + 0.1).
const GY = 1;
const SPOTS = [0, -14, 14];                       // one place in the world per idea
function ideas3d(cfg) {
  let mesh = null, W0 = null;
  const C = TL.cues;
  function setup() {
    if (mesh) return;
    const frame = n => { const c = canvasOf(16, 16); c.getContext('2d').drawImage(IMG[n], 0, 0); return c; };
    const imgs = Object.assign({}, IMG, { grass_side: W3.grassSide(), water: frame('water_still'),
      cloud: (() => { const c = canvasOf(16, 16), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16); return c; })() });
    if (IMG.magma) imgs.magma1 = IMG.magma1 = frame('magma');
    VG.init(Object.values(imgs).filter(i => i && i.width && i.width <= 64 && i.height <= 64));
    const w = new MW.World(); MW.ground(w, -46, 46, -10, 80);
    for (const sx of SPOTS) {
      for (let z = -8; z <= 30; z++) for (let dx = -1; dx <= 1; dx++) { const x = sx + dx + Math.round(Math.sin(z * .2) * 1.2); if (dx === 0 || VG.hash(x, z, 31) > .35) w.cube(x, 0, z, VG.hash(x, z, 33) > .82 ? { top: 'gravel', side: 'dirt', bottom: 'dirt' } : { top: 'dirt_path_top', side: 'dirt', bottom: 'dirt' }); }
      // fence behind the action, with a lantern
      for (let dx = -6; dx <= 6; dx++) { if (Math.abs(dx) < 2) continue; w.box(sx + dx, 1, 13, 'spruce_planks', [[.38, 0, .38, .62, 1.05, .62], [0, .7, .44, 1, .86, .56], [0, .3, .44, 1, .46, .56]]); }
      w.box(sx - 2, 2, 13, 'glowstone', [[.26, .05, .26, .74, .55, .74]], { emit: true }); w.box(sx + 2, 2, 13, 'glowstone', [[.26, .05, .26, .74, .55, .74]], { emit: true });
    }
    for (const [x, z, t, h] of [[-7, 17, 'oak', 6], [6, 19, 'birch', 7], [-4, 26, 'spruce', 9], [9, 28, 'oak', 6], [-20, 18, 'spruce', 9], [-9, 22, 'birch', 6], [-18, 30, 'oak', 6], [20, 17, 'oak', 6], [8, 14, 'oak', 5], [18, 29, 'spruce', 9], [0, 34, 'oak', 7], [-24, 12, 'birch', 6], [24, 12, 'spruce', 8]]) MW.tree(w, x, z, t, h);
    for (let i = 0; i < 110; i++) { const x = Math.round((w.rnd() - .5) * 90), z = Math.round(30 + w.rnd() * 46); MW.tree(w, x, z, w.rnd() < .6 ? 'spruce' : (w.rnd() < .5 ? 'oak' : 'birch'), 5 + Math.floor(w.rnd() * 4)); }
    for (const sx of SPOTS) for (const [dx, z] of [[-4, 9], [4, 10], [-5, 14], [5, 15], [-3, 16]]) MW.bush(w, sx + dx, z);
    MW.meadow(w, -30, 30, -8, 60, (x, z) => SPOTS.some(sx => Math.abs(x - sx - Math.round(Math.sin(z * .2) * 1.2)) <= 1) || (z < 9 && SPOTS.some(sx => Math.abs(x - sx) < 3)));
    MW.clouds(w);
    mesh = MW.build(w, imgs); W0 = w;
  }
  // ---------------------------------------------------------------- helpers
  const sky = () => { const g = ctx.createLinearGradient(0, 0, 0, H * .6); g.addColorStop(0, '#3f86f0'); g.addColorStop(1, '#d6ecff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  // a textured cube in the world (centre x,y,z), edge length e, rotated a in the screen plane
  const cube = (img, x, y, z, e, a = 0, tint) => VG.draw(VG.parts([{ x0: -8, y0: -8, z0: -8, w: 16, h: 16, d: 16, img, region: [0, 0, 16, 16], swingZ: { cx: 0, cy: 0, a } }], { x, y, z, scale: e, yaw: 0, tint }));
  const world3 = (cam, objs) => { sky(); VG.begin(cam, undefined, [48, 100]); VG.draw(mesh, 'w'); if (objs) objs(); VG.blit(); };
  const shadow = (x, z, r, a = .28) => { const p = VG.proj(x, GY + .01, z), q = VG.proj(x + r, GY, z), rr = Math.abs(q[0] - p[0]); ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(p[0], p[1], rr, rr * .24, 0, 0, 7); ctx.fill(); ctx.restore(); };
  const man = (x, z, o = {}) => {
    const p0 = VG.proj(x, GY + (o.lift || 0), z), p1 = VG.proj(x, GY + 1.8 + (o.lift || 0), z), s = (p0[1] - p1[1]) / 250;
    shadow(x, z, .36);
    ctx.save(); if (o.fall) { ctx.translate(p0[0], p0[1]); ctx.rotate(-Math.PI / 2 * o.fall); ctx.translate(-p0[0], -p0[1] - 14 * s * o.fall); }
    const J = whiteStick({ x: p0[0], y: p0[1] - 5 * s, s, dir: o.dir || 1, faceColor: o.faceColor || '#111', color: o.color || '#fff', headFill: o.color || '#fff', pose: o.pose || Motion.idle(o.t || 0), face: o.face || {} });
    ctx.restore();
    return { J, s, p0 };
  };
  const at = (from, to, k) => [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
  const pose = (t, o) => Object.assign(Motion.idle(t), o);
  const mixPose = (a, b, k) => { const o = {}; for (const key in a) o[key] = Motion.mix(a[key], b[key] === undefined ? a[key] : b[key], k); return o; };
  // walk from x0 to x1 during [t0,t1]; returns position and a walking or idle pose
  const walk = (u, t, x0, x1, t0 = 0, t1 = .95) => {
    const m = Motion.travel(u, t0, t1, .25), x = lerp(x0, x1, m.p), cyc = 1.8 * (L.thigh + L.shin) / 250 * 1.8;
    return { x, amt: m.amt, pose: Motion.move(t, Math.abs(x - x0) / cyc, m.amt) };
  };
  const talk = (t, cue) => { const sp = C[cue] && C[cue].speech; return sp && t >= sp[0] && t <= sp[1] ? (Math.floor(t * 9) % 2 ? 'open' : 'o') : null; };
  const limb = (pts, w, col, edge) => { ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const [c, ww] of [[edge, w + 9], [col, w]]) { ctx.strokeStyle = c; ctx.lineWidth = ww; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); } ctx.restore(); };
  const drops = (x, y, a, n, spread, up, col = ['#4aa3df', '#9fd4f5']) => { if (a < 0 || a > 1) return; for (let i = 0; i < n; i++) { ctx.fillStyle = col[i % col.length]; ctx.globalAlpha = 1 - a; const sz = 20 - a * 10; ctx.fillRect(x + Math.sin(i * 2.7) * spread * a, y - Math.abs(Math.cos(i * 1.9)) * up * a + up * .9 * a * a, sz, sz); } ctx.globalAlpha = 1; };
  const sweat = (J, s, t) => { const k = (t * 1.3) % 1; ctx.fillStyle = '#7cc7ff'; ctx.beginPath(); ctx.ellipse(J.hd[0] + 30 * s, J.hd[1] - 12 * s + k * 22 * s, 4.5 * s, 7 * s, 0, 0, 7); ctx.fill(); };
  const tag = (txt, y, col, a) => { if (a <= 0) return; mcText(txt, 540, y, { k: 6, color: col, outline: true, alpha: Math.min(1, a) }); };

  // ---------------------------------------------------------------- the gags: (u, t, sx, react) -> draws the whole frame
  const GAGS = {
    hot(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .7), heat = prog(u, .9, 3.4), ow = u > 3.5, fl = prog(u, 3.6, 4.3);
      world3(cam);
      let p = w.amt > .02 ? Object.assign({}, w.pose, { armF: [45, 55] }) : pose(t, { armF: [72 + Math.sin(u * 3) * 4, 30] });
      if (heat > .6 && !ow) p = mixPose(p, pose(t, { armF: [84 + Math.sin(u * 30) * 4, 24], lean: -5 }), (heat - .6) / .4);
      const hop = ow ? Math.abs(Math.sin((u - 3.5) * 9)) * .16 * Math.max(0, 1 - (u - 3.5) / 2) : 0;
      if (ow) p = mixPose(p, pose(t, { armF: [130 + Math.sin(u * 22) * 25, 40], armB: [-130 - Math.sin(u * 22) * 25, -40], lean: -4 }), Math.min(1, (u - 3.5) * 6));
      const m = man(w.x, 6.2, { t, pose: p, lift: hop, face: ow ? { eyes: 'x', mouth: talk(t, react) || 'open' } : (heat > .6 ? { eyes: 'wide', mouth: 'o', look: 6 } : { eyes: 'happy', mouth: 'smile', look: 4 }) });
      const s = m.s, hand = m.J.armF[2], end = VG.proj(sx + 1.3, GY + .15, 6.6);
      const b = fl > 0 ? [lerp(hand[0] + 30 * s, end[0], fl), lerp(hand[1], end[1], fl) - Math.sin(fl * Math.PI) * 330] : [hand[0] + 26 * s, hand[1] + 14 * s];
      const g = ctx.createRadialGradient(b[0], b[1], 8, b[0], b[1], 150); g.addColorStop(0, 'rgba(255,60,20,' + heat * .8 + ')'); g.addColorStop(1, 'rgba(255,60,20,0)'); ctx.fillStyle = g; ctx.fillRect(b[0] - 160, b[1] - 160, 320, 320);
      if (u < 4.35) IK3.item('water_bucket', b[0], b[1], 66 * s, fl * 11);
      for (let i = 0; i < 10; i++) { const q = (u * .8 + i * .1) % 1; ctx.fillStyle = 'rgba(235,235,235,' + .6 * (1 - q) * heat + ')'; ctx.beginPath(); ctx.arc(b[0] + Math.sin(i * 2.3 + u * 3) * 40, b[1] - 50 - q * 260, 12 + q * 30, 0, 7); if (u < 4.35) ctx.fill(); }
      if (heat > .3 && !ow) sweat(m.J, s, t);
      drops(end[0], end[1], (u - 4.3) / .9, 22, 220, 300);
      tag(Math.round(20 + heat * 280) + ' DEGREES', 560, heat > .5 ? '#ff5a3c' : '#ffffff', prog(u, .8, 1.1));
    },
    warm(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .8), fuse = u > 2.4 && u < 3.7, out = u >= 3.7, cm = Motion.travel(u, .5, 2.35, .3), cx = lerp(sx + 3.6, sx + .75, cm.p), swell = fuse ? (u - 2.4) * .2 : 0;
      world3(cam, () => VG.draw(VG.parts(W3.creeper({ swing: Math.sin(cm.p * 17) * .7 * cm.amt }), { x: cx, y: GY, z: 6.4, yaw: -Math.PI * .66, scale: 1.05, sx: 1 + swell, sy: 1 + swell * .5, tint: out ? [.55, .75, 1.5] : (fuse && Math.floor(u * 12) % 2 === 0 ? [2.6, 2.6, 2.6] : [1, 1, 1]) })));
      shadow(cx, 6.4, .42);
      let p = w.pose; if (fuse) p = mixPose(p, pose(t, { lean: -13, armF: [95, 45], armB: [60, 55], legF: [22, -18], legB: [-20, -10] }), Math.min(1, (u - 2.4) * 3));
      if (out) p = mixPose(p, pose(t, { armF: [142 + Math.sin(t * 9) * 8, 12], armB: [-35, 30], lean: 3 }), prog(u, 3.7, 4.1));
      const m = man(w.x, 6.2, { t, pose: p, face: out ? { eyes: 'happy', mouth: talk(t, react) || 'big', look: 4 } : (fuse ? { eyes: 'wide', mouth: 'o', look: 8 } : { eyes: 'dot', mouth: 'smile', look: 8 }) });
      const J = m.J, s = m.s;
      // water armor wrapped around the body, following every joint
      ctx.save(); ctx.globalAlpha = .55;
      limb([J.sh, J.hip], 46 * s, '#4aa8ff', '#bfe4ff'); limb(J.legB, 26 * s, '#4aa8ff', '#bfe4ff'); limb(J.legF, 26 * s, '#4aa8ff', '#bfe4ff'); limb(J.armF, 24 * s, '#4aa8ff', '#bfe4ff');
      ctx.fillStyle = '#4aa8ff'; ctx.strokeStyle = '#bfe4ff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(J.hd[0], J.hd[1], 38 * s, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
      for (let i = 0; i < 9; i++) { const q = (u * .7 + i * .11) % 1; ctx.strokeStyle = 'rgba(220,245,255,' + (1 - q) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(J.hip[0] + Math.sin(i * 2.9) * 30 * s, m.p0[1] - q * 260 * s, (4 + i % 3 * 3) * s, 0, 7); ctx.stroke(); }
      if (fuse) { const p2 = VG.proj(cx, GY + 2.1, 6.4); IK3.bubble(p2[0], p2[1], 'SSSS', 1); }
      drops((m.p0[0] + VG.proj(cx, GY, 6.4)[0]) / 2, J.sh[1] + 40, (u - 3.6) / .8, 30, 330, 420);
      tag('WATER ARMOR', 560, '#7cc7ff', prog(u, .8, 1.1));
    },
    uran(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .6), T = [.5, 1.1, 1.7, 2.3, 2.9], drop = i => 1 - ease.out(prog(u, T[i], T[i] + .35)), on = i => u > T[i], glow = prog(u, .5, 4.2), sick = u > 3.5;
      world3(cam, () => { if (on(4)) cube(IMG.emerald_block, sx + .9, GY + .42 + drop(4) * 5, 6.5, .84, 0, [.75, 1.25, .55]); });
      if (on(4)) shadow(sx + .9, 6.5, .5);
      let p = w.pose; if (on(3) && !sick) p = mixPose(p, pose(t, { armF: [80, 25] }), prog(u, 2.3, 2.6));
      if (sick) p = mixPose(p, pose(t, { lean: 15 + Math.sin(u * 5) * 9, armF: [25 + Math.sin(u * 4) * 15, 8], armB: [-10, 8], legF: [14, -26], legB: [-12, -26] }), prog(u, 3.5, 4.0));
      const gp = VG.proj(w.x, GY + 1, 6.2), R = 120 + glow * 420, g = ctx.createRadialGradient(gp[0], gp[1], 30, gp[0], gp[1], R); g.addColorStop(0, 'rgba(130,255,60,' + (.1 + glow * .45) + ')'); g.addColorStop(1, 'rgba(130,255,60,0)'); ctx.fillStyle = g; ctx.fillRect(gp[0] - R, gp[1] - R, 2 * R, 2 * R);
      const m = man(w.x, 6.2, { t, pose: p, face: sick ? { eyes: 'x', mouth: talk(t, react) || 'o' } : (u > 2.2 ? { eyes: 'wide', mouth: 'flat', look: 4 } : { eyes: 'happy', mouth: 'big', look: 4 }) });
      const J = m.J, s = m.s, G = '#4bd12a', E = '#1d6b12';
      if (on(1)) { const dy = -drop(1) * 600; limb([[J.sh[0], J.sh[1] + dy + 8 * s], [J.hip[0], J.hip[1] + dy - 8 * s]], 34 * s, G, E); }
      if (on(2)) for (const leg of [J.legB, J.legF]) { const dy = drop(2) * 250, f = leg[2]; limb([[f[0] - 4 * s, f[1] - 4 * s + dy], [f[0] + 14 * s, f[1] - 4 * s + dy]], 16 * s, G, E); }
      if (on(0)) { const dy = -drop(0) * 600, hx = J.hd[0], hy = J.hd[1] + dy, r = 34 * s; ctx.fillStyle = G; ctx.strokeStyle = E; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(hx, hy - 6 * s, r, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      if (on(3)) { const h = J.armF[2]; ctx.fillStyle = 'rgba(140,255,110,.55)'; ctx.strokeStyle = E; ctx.lineWidth = 6; const e = 46 * s, dy = -drop(3) * 600; ctx.fillRect(h[0] - e * .1, h[1] - e * .8 + dy, e, e); ctx.strokeRect(h[0] - e * .1, h[1] - e * .8 + dy, e, e); }
      if (sick) { ctx.fillStyle = 'rgba(90,220,40,' + Math.min(.45, (u - 3.5)) + ')'; ctx.beginPath(); ctx.arc(J.hd[0], J.hd[1], 25 * s, 0, 7); ctx.fill(); }
      if (u > 2.2) sweat(J, s, t);
      if (u > 3.2) { const k = .9 + .1 * Math.sin(u * 14); ctx.save(); ctx.translate(820, 620); ctx.scale(k, k); ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, 90, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 70, i * 2.094 - 2.1, i * 2.094 - 1.05); ctx.closePath(); ctx.fill(); } ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, 7); ctx.fill(); ctx.restore(); }
    },
    air(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .7), gone = Math.min(10, Math.floor(Math.max(0, u - .4) / .28)), low = prog(u, .9, 3.2), press = u > 3.5, back = prog(u, 3.6, 4.2);
      world3(cam);
      ctx.fillStyle = 'rgba(30,90,200,' + (press ? .34 * (1 - back) : .34 * low) + ')'; ctx.fillRect(0, 0, W, H);
      let p = w.pose;
      if (!press && low > .2) p = mixPose(p, pose(t, { lean: 14 * low + Math.sin(u * 9) * 3, armF: [105 + Math.sin(u * 11) * 8, 95], armB: [35, 80], legF: [12, -20 * low], legB: [-10, -20 * low] }), Math.min(1, (low - .2) * 2));
      const keyW = [sx + .55, GY + .95, 6.0];
      if (u > 2.9) p = mixPose(p, pose(t, { lean: 16, armF: [78 + (press ? 8 : 0), 6], armB: [-30, 20] }), prog(u, 2.9, 3.45) * (1 - prog(u, 3.7, 4.0)));
      if (u > 3.8) p = mixPose(p, pose(t, { armF: [150, 14], armB: [-150, -14], lean: -3 }), prog(u, 3.8, 4.15));
      const reachX = lerp(w.x, sx - .05, ease.inOut(prog(u, 2.8, 3.45)));
      const m = man(u > 2.8 ? reachX : w.x, 6.2, { t, pose: p, face: press ? { eyes: 'happy', mouth: talk(t, react) || 'big', look: 4 } : (low > .5 ? { eyes: 'wide', mouth: 'o', look: Math.sin(u * 12) * 5 } : { eyes: 'dot', mouth: 'flat', look: 4 }) });
      const J = m.J, s = m.s;
      if (!press) { ctx.fillStyle = 'rgba(70,110,255,' + low * .55 + ')'; ctx.beginPath(); ctx.arc(J.hd[0], J.hd[1], 25 * s, 0, 7); ctx.fill(); }
      for (let i = 0; i < 10; i++) { const vis = press ? i < Math.floor(back * 10) + 1 : i < 10 - gone; if (!vis) continue; ctx.strokeStyle = '#2f86d8'; ctx.fillStyle = 'rgba(200,235,255,.85)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(150 + i * 87, 560 + Math.sin(u * 5 + i) * 6, 32, 0, 7); ctx.fill(); ctx.stroke(); }
      if (u > 2.5) { const k = ease.outBack(prog(u, 2.5, 2.9)), dn = press && u < 3.75 ? 14 : 0, kp = VG.proj(...keyW); ctx.save(); ctx.translate(kp[0] + 40, kp[1] + dn); ctx.scale(k, k); ctx.fillStyle = '#4a4a4a'; roundRect(-90, -90, 180, 180 - dn, 24); ctx.fill(); ctx.fillStyle = '#eee'; roundRect(-78, -82, 156, 156 - dn, 18); ctx.fill(); ctx.fillStyle = '#111'; ctx.font = '900 116px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('E', 0, -5); ctx.restore(); }
    },
    phys(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx + .42), tip = 2.0, hurt = u > 3.4, fall = hurt ? ease.in(prog(u, 3.4, 3.85)) : 0, e = .56;
      const pcs = [];
      for (let i = 0; i < 5; i++) { let x = sx + 1.62, y = GY + e / 2 + i * e, a = 0, vx = 0, vy = 0, va = 0;
        if (u > tip) { vx = -(.45 + i * .34); vy = .25 - i * .02; va = 1.1 + i * .7; for (let tt = tip; tt < Math.min(u, tip + 3); tt += 1 / 60) { const dt = 1 / 60; vy -= 7.5 * dt; x += vx * dt; y += vy * dt; a += va * dt; if (y < GY + e / 2) { y = GY + e / 2; vy *= -.3; vx *= .86; va *= .6; if (Math.abs(vy) < .25) { vy = 0; a += (Math.round(a / (Math.PI / 2)) * Math.PI / 2 - a) * .2; vx *= .9; va = 0; } } } }
        else if (u > tip - .7) a = Math.sin(u * 28) * .045 * (u - tip + .7);
        pcs.push([x, y, a]); }
      world3(cam, () => pcs.forEach(([x, y, a], i) => cube(IMG.planks, x, y, 6.35 + (i % 2) * .1, e, a)));
      pcs.forEach(([x, y]) => { if (y < GY + e) shadow(x, 6.35, e * .6, .2); });
      let p = w.amt > .02 ? Object.assign({}, w.pose, { armF: [45, 55] }) : pose(t, { armF: [58, 70 + (Math.sin(u * 4) > .5 ? 25 : 0)] });
      if (u > tip && !hurt) p = mixPose(p, pose(t, { lean: -11, armF: [110, 40], armB: [80, 50] }), prog(u, tip + .2, tip + .7));
      if (hurt) p = pose(t, { armF: [150, 25], armB: [-40, 20], legF: [28, -20], legB: [-8, 0] });
      const m = man(w.x - fall * .15, 6.2, { t, pose: p, fall, face: hurt ? { eyes: 'x', mouth: talk(t, react) || 'open' } : (u > tip ? { eyes: 'wide', mouth: 'o', look: 8 } : { eyes: 'happy', mouth: 'smile', look: 4 }) });
      const hand = m.J.armF[2], s = m.s;
      if (!hurt) { IK3.item('hot_chocolate', hand[0] + 14 * s, hand[1] - 16 * s, 52 * s, .05); for (let i = 0; i < 4; i++) { const q = (u * .8 + i * .25) % 1; ctx.fillStyle = 'rgba(240,240,240,' + .65 * (1 - q) + ')'; ctx.beginPath(); ctx.arc(hand[0] + 14 * s + Math.sin(i * 3 + u * 4) * 12, hand[1] - 46 * s - q * 130, 8 + q * 12, 0, 7); ctx.fill(); } }
      else { const a = u - 3.4; IK3.item('hot_chocolate', hand[0] + a * 260, hand[1] - a * 420 + a * a * 1000, 150, a * 9); drops(hand[0] + a * 200, hand[1] - 100, a / .8, 14, 160, 200, ['#6b3a1e', '#a8683f']); }
      tag('REALISTIC PHYSICS', 560, '#ffd9b0', prog(u, .8, 1.1));
    },
    ben(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .4), heavy = ease.in(prog(u, 2.4, 3.1)), crash = u > 3.1;
      world3(cam);
      let p = w.pose;
      if (u > 1.7) p = mixPose(p, pose(t, { armF: [125, 25], armB: [-125, -25] }), prog(u, 1.7, 2.1) * (1 - heavy));
      if (heavy > 0) p = mixPose(p, pose(t, { lean: 30, armF: [15, 5], armB: [5, 5], legF: [52, -100], legB: [-12, -70] }), heavy);
      const m = man(w.x, 6.2, { t, pose: p, face: crash ? { eyes: 'x', mouth: talk(t, react) || 'open' } : (u > 2.4 ? { eyes: 'wide', mouth: 'flat' } : { eyes: 'happy', mouth: 'big', look: 4 }) });
      const J = m.J, s = m.s;
      const pyr = (x, y, bw, h, drop) => { if (drop >= 1) return; const dy = -drop * 700; ctx.save(); ctx.beginPath(); ctx.moveTo(x - bw / 2, y + dy); ctx.lineTo(x + bw / 2, y + dy); ctx.lineTo(x, y - h + dy); ctx.closePath(); ctx.save(); ctx.clip(); ctx.imageSmoothingEnabled = false; const tile = 16 * Math.max(2, Math.round(2.4 * s)); for (let yy = y - h; yy < y; yy += tile) for (let xx = x - bw; xx < x + bw; xx += tile) ctx.drawImage(tex('gold_block', tile), xx, yy + dy, tile + 1, tile + 1); ctx.restore(); ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 6; ctx.stroke(); ctx.restore(); };
      if (u > 1.2) pyr(J.sh[0] * .5 + J.hip[0] * .5, J.hip[1] + 8 * s, 92 * s, 96 * s, 1 - ease.out(prog(u, 1.2, 1.6)));
      if (u > .5) pyr(J.hd[0], J.hd[1] - 14 * s, 78 * s, 72 * s, 1 - ease.out(prog(u, .5, .9)));
      if (u > 1.6 && u < 3.1) for (let i = 0; i < 10; i++) { const q = (u * 1.3 + i * .1) % 1; ctx.fillStyle = 'rgba(255,235,130,' + (1 - q) + ')'; ctx.fillRect(J.hip[0] + Math.sin(i * 5) * 150, J.hip[1] + 80 - q * 420, 12, 12); }
      if (crash) { const a = u - 3.1; for (let i = 0; i < 12; i++) { const q = Math.min(1, a * 1.4); ctx.fillStyle = 'rgba(170,150,110,' + .7 * (1 - q) + ')'; ctx.beginPath(); ctx.arc(m.p0[0] + Math.sin(i * 2.3) * 300 * q, m.p0[1] - Math.abs(Math.cos(i * 1.3)) * 70, 22 + q * 30, 0, 7); ctx.fill(); } }
      if (u > 2.4) sweat(J, s, t);
      tag('BENBEN ARMOR', 560, '#ffd23f', prog(u, .8, 1.1));
    },
    // ---- episode 254 (part 5)
    emerald(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .8), T = [1.0, 1.35, 1.7, 2.05], on = i => u > T[i], drop = i => (1 - ease.out(prog(u, T[i], T[i] + .28))) * -560;
      const vm = Motion.travel(u, 3.3, 4.4, .25), vx = lerp(sx + 3.9, sx + .85, vm.p), sword = prog(u, 2.5, 2.8), shy = prog(u, 4.5, 4.9);
      world3(cam, () => { if (u > 3.3) VG.draw(VG.parts(W3.villager(), { x: vx, y: GY + Math.abs(Math.sin(u * 13)) * .06 * vm.amt, z: 6.4, yaw: -Math.PI * .66, scale: 1.1 })); });
      if (u > 3.3) shadow(vx, 6.4, .4);
      let p = w.pose;
      if (on(3)) p = mixPose(p, pose(t, { armF: [30, 95], armB: [-30, 95], lean: -4 }), prog(u, 2.1, 2.4));
      if (sword > 0) p = mixPose(p, pose(t, { armF: [128 + Math.sin(t * 5) * 6, 16], armB: [-30, 60], lean: -3 }), sword);
      if (shy > 0) p = mixPose(p, pose(t, { lean: -12, armF: [46, 112], armB: [34, 100], legF: [20, -12], legB: [-16, -4] }), shy);
      const m = man(w.x, 6.2, { t, pose: p, face: shy > .3 ? { eyes: 'flat', mouth: talk(t, react) || 'frown', look: 8 } : (sword > .5 ? { eyes: 'happy', mouth: talk(t, react) || 'big', look: 4 } : { eyes: on(0) ? 'wide' : 'happy', mouth: 'smile', look: 2 }) });
      const J = m.J, s = m.s, G = '#2fd36b', E = '#0d5c2b';
      const bits = (x, y, r, n) => { for (let i = 0; i < n; i++) { ctx.fillStyle = i % 2 ? '#b5ffd0' : '#178f45'; ctx.fillRect(x + Math.sin(i * 7.3) * r - 4 * s, y + Math.cos(i * 4.1) * r - 4 * s, 7 * s, 7 * s); } };
      if (on(1)) { const d = drop(1); limb([[J.sh[0], J.sh[1] + d + 6 * s], [J.hip[0], J.hip[1] + d - 6 * s]], 28 * s, G, E); bits((J.sh[0] + J.hip[0]) / 2, (J.sh[1] + J.hip[1]) / 2 + d, 9 * s, 6); limb(J.armF, 9 * s, '#fff', '#111'); }
      if (on(2)) for (const leg of [J.legB, J.legF]) { const d = drop(2); limb(leg.map(q => [q[0], q[1] + d]), 18 * s, G, E); }
      if (on(3)) for (const leg of [J.legB, J.legF]) { const d = drop(3), f = leg[2]; limb([[f[0] - 5 * s, f[1] - 3 * s + d], [f[0] + 16 * s, f[1] - 3 * s + d]], 20 * s, G, E); }
      if (on(0)) { const d = drop(0), hx = J.hd[0], hy = J.hd[1] + d - 7 * s, r = 34 * s; ctx.fillStyle = G; ctx.strokeStyle = E; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(hx, hy - 7 * s, r, Math.PI * .94, Math.PI * .06); ctx.closePath(); ctx.fill(); ctx.stroke(); bits(hx, hy - 24 * s, 12 * s, 4); }
      if (sword > 0) { const h = J.armF[2]; ctx.save(); ctx.filter = 'hue-rotate(-55deg) saturate(1.5)'; IK3.item('diamond_sword', h[0] + 30 * s, h[1] - 40 * s - (1 - ease.out(sword)) * 400, 110 * s, 0); ctx.restore(); }
      for (let i = 0; i < 8; i++) { const q = (u * .9 + i / 8) % 1; if (u < 1) break; ctx.fillStyle = 'rgba(190,255,210,' + (1 - q) + ')'; const x = J.hip[0] + Math.sin(i * 4.7) * 120 * s, y = J.hip[1] - q * 260 * s + 60; ctx.fillRect(x - 2, y - 11, 4, 22); ctx.fillRect(x - 11, y - 2, 22, 4); }
      if (u > 4.4) { const p2 = VG.proj(vx, GY + 2.25, 6.4); IK3.bubble(p2[0], p2[1], 'HRMM!', ease.outBack(prog(u, 4.4, 4.65))); }
      if (u > 4.6) { const q = VG.proj(vx - .5, GY + 1.15, 6.0); IK3.item('emerald', q[0], q[1] + Math.sin(t * 6) * 8, 80, 0); }
      tag('EMERALD ARMOR', 560, '#3ee07a', prog(u, .8, 1.1));
    },
    clutch(u, t, sx, cam, react) {
      const land = 2.3, k = Math.pow(prog(u, .35, land), 1.7), lift = lerp(3.5, 0, k), down = u >= land, up = prog(u, 3.6, 4.2), bump = down ? Math.max(0, 1 - (u - land) * 3) : 0;
      const c2 = Object.assign({}, cam, { pos: [cam.pos[0], cam.pos[1] + .35 + Math.sin(u * 40) * .06 * bump, cam.pos[2] - 2.6] });
      world3(c2);
      const wx = sx + 1.45, placed = u > land - .35;
      if (placed) { const a = ease.out(prog(u, land - .35, land)); ctx.save(); ctx.globalAlpha = .8 * a; ctx.fillStyle = '#3f76e4'; ctx.beginPath(); [[-.55, -.5], [.55, -.5], [.55, .5], [-.55, .5]].forEach(([dx, dz], i) => { const q = VG.proj(wx + dx * a, GY + .03, 6.3 + dz * a); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#bfe4ff'; ctx.lineWidth = 6; ctx.stroke(); ctx.restore(); const c = VG.proj(wx, GY + .04, 6.3); for (let i = 0; i < 2; i++) { const q = (u * .8 + i * .5) % 1; ctx.strokeStyle = 'rgba(220,245,255,' + (1 - q) + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(c[0], c[1], 20 + q * 90, 6 + q * 22, 0, 0, 7); ctx.stroke(); } }
      let p = down ? pose(t, { armF: [165, 8], armB: [-165, -8], legF: [16, -4], legB: [-16, -4] }) : pose(t, { armF: [128 + Math.sin(u * 19) * 46, 30], armB: [-128 - Math.sin(u * 19 + 2) * 46, -30], legF: [30 + Math.sin(u * 15) * 28, -40], legB: [-30 - Math.sin(u * 15) * 28, -40], lean: Math.sin(u * 7) * 6 });
      if (u > land - .5 && !down) p = mixPose(p, pose(t, { armF: [70, 8], armB: [-140, -30], lean: 8 }), prog(u, land - .5, land - .3));
      if (up > 0) p = mixPose(p, pose(t, { armF: [60, 110], armB: [-25, 25] }), up);
      const m = man(down ? sx + .45 : sx + .15, 6.2, { t, pose: p, lift, fall: down ? 1 - ease.inOut(up) : 0, face: down ? (up > .5 ? { eyes: 'flat', mouth: talk(t, react) || 'frown', look: 9 } : { eyes: 'x', mouth: 'o' }) : { eyes: 'wide', mouth: 'open', look: 8 } });
      const s = m.s, h = m.J.armF[2];
      if (u < land - .35) IK3.item('water_bucket', h[0] + 10 * s, h[1] - 10 * s, 70 * s, Math.sin(u * 9) * .3);
      if (!down) for (let i = 0; i < 9; i++) { const x = m.p0[0] - 140 + i * 36, y = m.J.hd[1] - 120 - ((u * 900 + i * 137) % 380); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(x, y, 6, 90); }
      if (down) { const a = u - land; for (let i = 0; i < 14; i++) { const q = Math.min(1, a * 1.5); ctx.fillStyle = 'rgba(150,120,80,' + .8 * (1 - q) + ')'; ctx.beginPath(); ctx.arc(m.p0[0] - 60 + Math.sin(i * 2.3) * 280 * q, m.p0[1] - Math.abs(Math.cos(i * 1.3)) * 90 * q, 18 + q * 30, 0, 7); ctx.fill(); }
        if (up < .5) for (let i = 0; i < 4; i++) { const a2 = t * 5 + i * 1.57, hx = m.p0[0] - 250 * s, hy = m.p0[1] - 80 * s; mcText('*', hx + Math.cos(a2) * 60, hy + Math.sin(a2) * 20, { k: 7, color: '#FFD60A', outline: true }); } }
      tag('WATER BUCKET CLUTCH', 560, '#7cc7ff', prog(u, .5, .8));
    },
    robot(u, t, sx, cam, react) {
      const rm = Motion.travel(u, .3, 2.8, .25), rx = lerp(sx + 4.1, sx + 1.0, rm.p), ph = rm.p * 17, sw = Math.sin(ph) * .55 * rm.amt, wave = prog(u, 3.0, 3.35);
      const bx = (x0, y0, z0, w, h, d, img, o = {}) => Object.assign({ x0, y0, z0, w, h, d, img, region: [0, 0, 16, 16] }, o);
      const I = IMG.iron_block, R = IMG.redstone_block;
      const parts = [bx(-6, 0, -2, 4, 13, 4, I, { swingX: { cy: 13, cz: 0, a: sw } }), bx(2, 0, -2, 4, 13, 4, I, { swingX: { cy: 13, cz: 0, a: -sw } }),
        bx(-7, 13, -4, 14, 15, 8, I), bx(-2, 19, 4, 4, 4, 1, R), bx(-11, 13, -2, 4, 15, 4, I, { swingX: { cy: 27, cz: 0, a: -sw * .9 } }),
        bx(7, 13, -2, 4, 15, 4, I, { swingX: { cy: 27, cz: 0, a: wave > 0 ? -(2.5 + Math.sin(u * 10) * .35) * wave : sw * .9 } }),
        bx(-6, 29, -5, 12, 10, 10, I), bx(-4, 33, 5, 3, 3, 1, R), bx(1, 33, 5, 3, 3, 1, R), bx(-1, 39, -1, 2, 4, 2, I), bx(-2, 43, -2, 4, 4, 4, IMG.glowstone)];
      const yaw = -Math.PI * lerp(.62, .86, wave);
      world3(cam, () => VG.draw(VG.parts(parts, { x: rx, y: GY + Math.abs(Math.sin(ph)) * .05 * rm.amt, z: 6.6, yaw, scale: .9 })));
      shadow(rx, 6.6, .55);
      const w = walk(u, t, sx - 3.2, sx - .9);
      let p = w.pose;
      if (u > 1.6 && u < 3.1) p = mixPose(p, pose(t, { lean: -10, armF: [100, 40], armB: [70, 60], legF: [18, -14], legB: [-16, -6] }), prog(u, 1.6, 2.0));
      if (u >= 3.1) p = mixPose(p, pose(t, { armF: [148 + Math.sin(t * 11) * 18, 20], armB: [-148 - Math.sin(t * 11) * 18, -20], lean: -3 }), prog(u, 3.1, 3.4));
      man(w.x, 6.2, { t, pose: p, lift: u > 3.3 ? Math.abs(Math.sin((u - 3.3) * 7)) * .14 : 0, face: u > 3.1 ? { eyes: 'happy', mouth: talk(t, react) || 'big', look: 8 } : (u > 1.6 ? { eyes: 'wide', mouth: 'o', look: 9 } : { eyes: 'dot', mouth: 'flat', look: 8 }) });
      if (u > 3.3) { const q = VG.proj(rx, GY + 3.05, 6.6); IK3.bubble(q[0], q[1], 'BEEP!', ease.outBack(prog(u, 3.3, 3.55))); }
      tag('MOVING ROBOT', 560, '#d9d9e6', prog(u, .8, 1.1));
    },
    frost(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .75), hitT = 2.85, hit = u > hitT, froz = prog(u, hitT, 3.15), crack = u > 4.0, a = u - 4.0, chill = Math.max(prog(u, .3, 1.6) * .35, prog(u, hitT, 3.0));
      const zm = Motion.travel(u, .2, 2.0, .2), zx = lerp(sx + 4.0, sx + 1.2, zm.p), ph = zm.p * 11, sw = Math.sin(ph) * .5 * zm.amt;
      const wind = prog(u, 1.95, 2.4), rel = prog(u, 2.42, 2.56), back = prog(u, 2.7, 3.0), party = u > 3.2 && u < 4.0;
      let armR = -1.45 + Math.sin(t * 3) * .05; armR = lerp(armR, -2.9, ease.inOut(wind)); armR = lerp(armR, -1.0, ease.out(rel)); armR = lerp(armR, -1.45, back);
      if (party) armR = -2.9 + Math.sin(u * 14) * .25;
      const zy = GY + Math.abs(Math.sin(ph)) * .05 * zm.amt + (party ? Math.abs(Math.sin(u * 9)) * .16 : 0);
      world3(cam, () => VG.draw(VG.parts(W3.frostbite({ swing: sw, armR, armL: party ? -2.9 - Math.sin(u * 14) * .25 : -1.45 - Math.sin(t * 3) * .05 }), { x: zx, y: zy, z: 6.4, yaw: -Math.PI * .66, scale: .98 })));
      shadow(zx, 6.4, .42);
      ctx.fillStyle = 'rgba(150,205,255,' + chill * (crack ? .16 : .24) + ')'; ctx.fillRect(0, 0, W, H);
      let p = w.pose;
      const see = prog(u, 1.3, 1.7);
      if (see > 0) p = mixPose(p, pose(t, { lean: -9, armF: [96, 70], armB: [70, 80], legF: [18, -12], legB: [-16, -6] }), see);
      if (hit) p = mixPose(p, pose(t, { lean: 8, armF: [62, 122], armB: [50, 128], legF: [8, -14], legB: [-6, -14] }), prog(u, hitT, 3.05));
      const jit = crack ? Math.sin(t * 55) * .03 : 0;
      const m = man(w.x + jit, 6.2, { t: hit && !crack ? 3 : t, pose: p, face: hit && !crack ? { eyes: 'wide', mouth: 'flat' } : (crack ? { eyes: 'flat', mouth: talk(t, react) || 'open' } : (see > .3 ? { eyes: 'wide', mouth: 'o', look: 9 } : { eyes: 'happy', mouth: 'smile', look: 5 })) });
      const J = m.J, s = m.s;
      if (froz > 0) { ctx.fillStyle = 'rgba(80,140,255,' + .55 * froz * (crack ? .8 : 1) + ')'; ctx.beginPath(); ctx.arc(J.hd[0], J.hd[1], 25 * s, 0, 7); ctx.fill(); }
      // the ice ball: from the zombie's raised hand to the figure's head
      const hand = VG.proj(zx - .35, GY + 1.75, 6.2);
      if (u > 2.0 && u < hitT) { const k = prog(u, 2.45, hitT), x = lerp(hand[0], J.hd[0], k), y = lerp(hand[1], J.hd[1], k) - Math.sin(k * Math.PI) * 130; IK3.item('ice_ball', x, y, 84, k * 9);
        if (k > 0) for (let i = 1; i < 6; i++) { const q = Math.max(0, k - i * .07); ctx.fillStyle = 'rgba(220,245,255,' + (.8 - i * .12) + ')'; ctx.fillRect(lerp(hand[0], J.hd[0], q) - 7, lerp(hand[1], J.hd[1], q) - Math.sin(q * Math.PI) * 130 - 7, 14, 14); } }
      if (hit && u < hitT + .5) { const d = (u - hitT) / .5; for (let i = 0; i < 16; i++) { ctx.fillStyle = 'rgba(230,248,255,' + (1 - d) + ')'; ctx.fillRect(J.hd[0] + Math.cos(i * .39) * (30 + 220 * ease.out(d)) - 9, J.hd[1] + Math.sin(i * .39) * (30 + 180 * ease.out(d)) - 9, 18, 18); } }
      const bw = 190 * s, top = J.headTop - 34 * s, bot = m.p0[1] + 12, x0 = J.hip[0] - bw / 2;
      if (froz > 0 && !crack) { const y0 = lerp(bot, top, ease.out(froz)); ctx.save(); ctx.globalAlpha = .55; ctx.imageSmoothingEnabled = false; ctx.beginPath(); ctx.rect(x0, y0, bw, bot - y0); ctx.clip(); for (let y = top; y < bot; y += bw) ctx.drawImage(IMG.ice, x0, y, bw, bw); ctx.restore(); ctx.strokeStyle = '#e6f6ff'; ctx.lineWidth = 8; ctx.strokeRect(x0, y0, bw, bot - y0);
        if (u > 3.5) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; const c = prog(u, 3.5, 4.0); ctx.beginPath(); ctx.moveTo(x0, top + (bot - top) * .35); ctx.lineTo(x0 + bw * .4 * c, top + (bot - top) * .42); ctx.lineTo(x0 + bw * .55 * c, top + (bot - top) * .3); ctx.moveTo(x0 + bw, top + (bot - top) * .6); ctx.lineTo(x0 + bw - bw * .5 * c, top + (bot - top) * .55); ctx.stroke(); } }
      if (crack && a < .8) for (let i = 0; i < 18; i++) { const d = ease.out(Math.min(1, a * 1.6)); ctx.save(); ctx.globalAlpha = 1 - a / .8; ctx.translate(J.hip[0] + Math.sin(i * 2.4) * (bw * .4 + 260 * d), (top + bot) / 2 + Math.cos(i * 1.7) * (bot - top) * .4 + 420 * a * a - 160 * d); ctx.rotate(a * 8 + i); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.ice, -26, -26, 52, 52); ctx.restore(); }
      for (let i = 0; i < 130; i++) { const sp = 260 + (i % 5) * 70, x = ((i * 173.3 + u * (60 + i % 7 * 14)) % 1120) - 20, y = (i * 311.7 + u * sp) % 1650; ctx.fillStyle = 'rgba(255,255,255,' + .8 * prog(u, .2 + (i % 10) * .1, .8 + (i % 10) * .1) + ')'; const d = 6 + i % 4 * 3; ctx.fillRect(x, y, d, d); }
      if (hit) { const g = ctx.createRadialGradient(W / 2, H / 2, 560, W / 2, H / 2, 1120); g.addColorStop(0, 'rgba(225,245,255,0)'); g.addColorStop(1, 'rgba(225,245,255,' + .85 * prog(u, hitT, 3.2) * (crack ? 1 - prog(u, 4.0, 5.2) * .6 : 1) + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      if (crack && u > 4.3) { const q = (u * 1.4) % 1; ctx.fillStyle = 'rgba(240,248,255,' + .7 * (1 - q) + ')'; ctx.beginPath(); ctx.arc(J.hd[0] + 40 * s + q * 60, J.hd[1] + 8 * s, 8 + q * 20, 0, 7); ctx.fill(); }
      if (u > 3.3) { const q = VG.proj(zx, GY + 2.3, 6.4); IK3.bubble(q[0], q[1], 'GRRR!', ease.outBack(prog(u, 3.3, 3.55))); }
      tag(hit ? 'FREEZING!' : 'NEW: FROSTBITE', 560, '#9fd8ff', prog(u, .7, 1.0));
    },
    // ---- episode 265 (part 6)
    zvf(u, t, sx, cam, react) {                 // all zombies against the Frostbite
      const c2 = Object.assign({}, cam, { pos: [cam.pos[0], cam.pos[1] + .15, cam.pos[2] - 1.7] });
      const walkIn = (from, to) => { const m = Motion.travel(u, .15, 1.35, .2); return { x: lerp(from, to, m.p), sw: Math.sin(m.p * 12) * .55 * m.amt, amt: m.amt }; };
      const z1 = walkIn(sx - 4.2, sx - 1.75), z2 = walkIn(sx - 3.8, sx - .85), fb = walkIn(sx + 4.0, sx + 1.55);
      const throwArm = (t0) => { const a = prog(u, t0 - .35, t0), b = prog(u, t0, t0 + .15), c = prog(u, t0 + .25, t0 + .5); return lerp(lerp(lerp(-1.45, -2.9, a), -.9, b), -1.45, c); };
      const armR = u < 2.35 ? throwArm(1.75) : (u < 3.2 ? throwArm(2.85) : throwArm(3.55));
      const H1 = 2.2, H2 = 3.3, BONK = 4.55, frozen1 = u > H1, frozen2 = u > H2;
      // the baby zombie: runs, dodges the third ball, jumps on the Frostbite's head
      const run = prog(u, 3.0, 3.75), jump = prog(u, 3.75, BONK), done = u > BONK;
      let bx = lerp(sx - 1.15, sx - .1, ease.inOut(run)), by = GY + Math.abs(Math.sin(u * 14)) * .07 * (run > 0 && run < 1 ? 1 : 0);
      if (jump > 0) { bx = lerp(sx - .1, sx + 1.55, jump); by = GY + Math.sin(jump * Math.PI * .72) * 2.1; }
      if (done) { bx = sx + 1.55 - ease.out(prog(u, BONK, BONK + .6)) * .9; by = GY + Math.abs(Math.sin((u - BONK) * 7)) * .55 * Math.max(.25, 1 - (u - BONK) * .5) + Math.max(0, 1 - (u - BONK) * 2.2) * 1.2; }
      const squash = done ? 1 - .28 * Math.max(0, 1 - (u - BONK) * .9) : 1, redF = done && u < BONK + .35;
      const baby = () => {
        const sw = Math.sin(u * 16) * (u > 3.0 ? .7 : .1), parts = W3.frostbite({ zombie: true, img: IMG.zombie, swing: sw, armR: done ? -2.8 : -1.45, armL: done ? -2.8 : -1.45 });
        const o = { x: bx, z: 5.75, yaw: done ? Math.PI : Math.PI * .66 };
        VG.draw(VG.parts(parts.slice(1), Object.assign({ y: by, scale: .5 }, o)));
        VG.draw(VG.parts(parts.slice(0, 1), Object.assign({ y: by - .33, scale: .72 }, o)));
      };
      world3(c2, () => {
        VG.draw(VG.parts(W3.frostbite({ zombie: true, img: IMG.zombie, swing: frozen1 ? 0 : z1.sw }), { x: z1.x, y: GY, z: 6.5, yaw: Math.PI * .66, tint: frozen1 ? [.55, .8, 1.5] : [1, 1, 1] }));
        VG.draw(VG.parts(W3.frostbite({ zombie: true, img: IMG.husk, swing: frozen2 ? 0 : z2.sw }), { x: z2.x, y: GY, z: 7.7, yaw: Math.PI * .66, tint: frozen2 ? [.55, .8, 1.5] : [1, 1, 1] }));
        VG.draw(VG.parts(W3.frostbite({ swing: fb.sw, armR }), { x: fb.x, y: GY, z: 6.5, yaw: -Math.PI * .66, sy: squash, tint: redF ? [1.7, .5, .5] : [1, 1, 1] }));
        baby();
      });
      shadow(z1.x, 6.5, .4); shadow(z2.x, 7.7, .4); shadow(fb.x, 6.5, .42); shadow(bx, 5.75, .25, .2);
      // ice balls
      const ball = (t0, hit, tx, ty, tz) => { if (u < t0 || u > hit) return; const k = prog(u, t0, hit), a = VG.proj(sx + 1.2, GY + 1.75, 6.3), b = VG.proj(tx, ty, tz); const x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k) - Math.sin(k * Math.PI) * 140; IK3.item('ice_ball', x, y, 72, k * 9); for (let i = 1; i < 6; i++) { const q = Math.max(0, k - i * .07); ctx.fillStyle = 'rgba(220,245,255,' + (.8 - i * .13) + ')'; ctx.fillRect(lerp(a[0], b[0], q) - 7, lerp(a[1], b[1], q) - Math.sin(q * Math.PI) * 140 - 7, 14, 14); } };
      ball(1.75, H1, z1.x, GY + 1.4, 6.5); ball(2.85, H2, z2.x, GY + 1.4, 7.7); ball(3.55, 3.95, sx - .7, GY + .05, 5.9);
      const iceBlock = (x, z, k, hit) => { if (u < hit) return; const g = ease.out(prog(u, hit, hit + .3)), a = VG.proj(x - .55, GY, z), b = VG.proj(x + .55, GY + 2.2 * g, z); ctx.save(); ctx.globalAlpha = .5; ctx.imageSmoothingEnabled = false; ctx.beginPath(); ctx.rect(a[0], b[1], b[0] - a[0], a[1] - b[1]); ctx.clip(); const e = (b[0] - a[0]); for (let y = a[1] - e; y > b[1] - e; y -= e) ctx.drawImage(IMG.ice, a[0], y, e, e); ctx.restore(); ctx.strokeStyle = '#eaf8ff'; ctx.lineWidth = 7; ctx.strokeRect(a[0], b[1], b[0] - a[0], a[1] - b[1]); const d = prog(u, hit, hit + .5); if (d < 1) for (let i = 0; i < 14; i++) { ctx.fillStyle = 'rgba(230,248,255,' + (1 - d) + ')'; ctx.fillRect((a[0] + b[0]) / 2 + Math.cos(i * .45) * (40 + 200 * d) - 9, (a[1] + b[1]) / 2 + Math.sin(i * .45) * (40 + 220 * d) - 9, 18, 18); } };
      iceBlock(z1.x, 6.5, 1, H1); iceBlock(z2.x, 7.7, 1, H2);
      if (u > 3.95 && u < 4.4) { const p = VG.proj(sx - .7, GY, 5.9); drops(p[0], p[1], (u - 3.95) / .45, 14, 160, 160, ['#ffffff', '#cfeaff']); }
      // figure in the back, cheering
      const cheer = prog(u, 3.1, 3.4);
      let pose2 = pose(t, { armF: [60, 125], armB: [-20, 30] });
      if (cheer > 0) pose2 = mixPose(pose2, pose(t, { armF: [148 + Math.sin(t * 12) * 20, 20], armB: [-148 - Math.sin(t * 12) * 20, -20] }), cheer);
      man(sx + .25, 9.3, { t, pose: pose2, lift: cheer > .5 ? Math.abs(Math.sin(u * 8)) * .2 : 0, face: { eyes: u > 3.0 ? 'happy' : 'wide', mouth: talk(t, react) || (u > 3.0 ? 'big' : 'o'), look: 0 } });
      if (done) { const q = VG.proj(sx + 1.55, GY + 2.3 * squash, 6.5); if (u < BONK + .9) IK3.bubble(q[0], q[1] - 30, 'BONK!', ease.outBack(prog(u, BONK, BONK + .2))); for (let i = 0; i < 4; i++) { const a = t * 6 + i * 1.57; mcText('*', q[0] + Math.cos(a) * 80, q[1] + 40 + Math.sin(a) * 26, { k: 7, color: '#FFD60A', outline: true }); } }
      tag(done ? 'BABY ZOMBIE WINS!' : (frozen2 ? 'FROSTBITE: 2 - 0' : (frozen1 ? 'FROSTBITE: 1 - 0' : 'ZOMBIES VS FROSTBITE')), 560, done ? '#7CFF6B' : '#9fd8ff', prog(u, .5, .8));
    },
    lava(u, t, sx, cam, react) {                // snow man ... LAVA MAN
      const w = walk(u, t, sx - 3.2, sx - 1.05), T = 2.35, lv = u > T, shake = u > 1.75 && !lv;
      const lavaParts = () => W3.snowGolem({ arm: lv && u < 3.45 ? (u < 2.95 ? .7 + Math.sin(u * 20) * .2 : lerp(1.6, -.4, prog(u, 2.95, 3.1))) : .7 + Math.sin(u * 7) * .3 }).map(q => {
        if (!lv) return q;
        if (q.faceTex) return Object.assign({}, q, { faceTex: W3.full(IMG.pumpkin_side, { front: { img: IMG.jack, r: [0, 0, 16, 16] }, top: { img: IMG.pumpkin_top, r: [0, 0, 16, 16] } }) });
        return { x0: q.x0, y0: q.y0, z0: q.z0, w: q.w, h: q.h, d: q.d, swingZ: q.swingZ, faceTex: W3.full(IMG.magma1) };
      });
      const grow = lv ? 1.12 + .28 * ease.outBack(prog(u, T, T + .5)) : 1.12, gx = sx + .95;
      world3(cam, () => VG.draw(VG.parts(lavaParts(), { x: gx + (shake ? Math.sin(t * 60) * .05 : 0), y: GY, z: 6.5, yaw: -Math.PI * .84, scale: grow, light: lv ? 1.35 : 1, tint: shake && Math.floor(u * 14) % 2 ? [2.2, 1.2, .8] : [1, 1, 1] })));
      shadow(gx, 6.5, .55);
      if (lv) { const c = VG.proj(gx, GY + 1.2, 6.5), g = ctx.createRadialGradient(c[0], c[1], 40, c[0], c[1], 520); g.addColorStop(0, 'rgba(255,120,20,.5)'); g.addColorStop(1, 'rgba(255,120,20,0)'); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(c[0] - 520, c[1] - 520, 1040, 1040); ctx.restore();
        for (let i = 0; i < 26; i++) { const q = (u * .9 + i * .137) % 1; ctx.fillStyle = i % 3 ? 'rgba(255,150,30,' + (1 - q) + ')' : 'rgba(255,230,90,' + (1 - q) + ')'; const sz = 8 + i % 4 * 4; ctx.fillRect(c[0] + Math.sin(i * 7.1 + u) * 170, c[1] + 200 - q * 560, sz, sz); } }
      const hit = 3.4, run = prog(u, hit, hit + .6), x = w.x - ease.out(run) * .3;
      let p = w.pose;
      if (u > 1.1 && u < 1.9) p = mixPose(p, pose(t, { armF: [120, 40], armB: [-20, 30], lean: -4 }), prog(u, 1.2, 1.4));
      if (lv) p = mixPose(p, pose(t, { lean: -12, armF: [105, 55], armB: [70, 80], legF: [24, -18], legB: [-18, -8] }), prog(u, T, T + .3));
      if (u > hit) p = mixPose(p, pose(t, { lean: -6, armF: [160 + Math.sin(t * 19) * 22, 30], armB: [-160 - Math.sin(t * 19) * 22, -30], legF: [34, -36], legB: [-22, -20] }), prog(u, hit, hit + .2));
      const m = man(x, 6.2, { t, pose: p, lift: u > hit ? Math.abs(Math.sin((u - hit) * 7)) * .3 : 0, face: lv ? { eyes: 'wide', mouth: talk(t, react) || 'open', look: 8 } : { eyes: 'happy', mouth: u > 1.25 ? 'big' : 'smile', look: 7 } });
      // the friendly snowball first
      if (u > 1.0 && u < 1.35) { const a = VG.proj(gx - .5, GY + 1.5, 6.3), k = prog(u, 1.0, 1.35); IK3.item('snowball', lerp(a[0], m.J.hd[0], k), lerp(a[1], m.J.hd[1], k) - Math.sin(k * Math.PI) * 110, 60, k * 8); }
      if (u > 1.35 && u < 1.8) drops(m.J.hd[0], m.J.hd[1] - 10, (u - 1.35) / .45, 14, 130, 150, ['#ffffff', '#dfeaff']);
      // then the fire ball and the burning ground
      const fx = sx - .55;
      if (u > 3.0 && u < hit) { const a = VG.proj(gx - .6, GY + 1.6, 6.3), b = VG.proj(fx, GY + .1, 6.2), k = prog(u, 3.0, hit), px = lerp(a[0], b[0], k), py = lerp(a[1], b[1], k) - Math.sin(k * Math.PI) * 160; IK3.item('fire_charge', px, py, 100, k * 10); for (let i = 1; i < 7; i++) { ctx.fillStyle = 'rgba(255,' + (200 - i * 22) + ',40,' + (.9 - i * .12) + ')'; const sz = 30 - i * 3; ctx.fillRect(px + i * 28 - sz / 2, py - i * 9 - sz / 2, sz, sz); } }
      if (u > hit) { const c = VG.proj(fx, GY, 6.2), a = u - hit; for (let i = 0; i < 9; i++) { const h = (90 + 50 * Math.sin(t * 13 + i * 2)) * Math.min(1, a * 4), bx = c[0] - 130 + i * 32; ctx.fillStyle = 'rgba(255,' + (110 + (i % 3) * 50) + ',20,.92)'; ctx.beginPath(); ctx.moveTo(bx - 24, c[1]); ctx.lineTo(bx + Math.sin(t * 17 + i) * 14, c[1] - h); ctx.lineTo(bx + 24, c[1]); ctx.closePath(); ctx.fill(); } drops(c[0], c[1], a / .7, 20, 260, 260, ['#ffb020', '#ff5a1a']); }
      if (lv) sweat(m.J, m.s, t);
      tag(lv ? 'LAVA MAN!' : 'SNOW MAN...', 560, lv ? '#ff9a2a' : '#ffffff', prog(u, .6, .9));
      if (Math.abs(u - T) < .14) { ctx.fillStyle = 'rgba(255,220,150,' + (1 - Math.abs(u - T) / .14) + ')'; ctx.fillRect(0, 0, W, H); }
    },
    jockey(u, t, sx, cam, react) {              // Chickn gokee
      const w = walk(u, t, sx - 3.2, sx - .95);
      // the chicken jockey: rushes in, circles behind the figure, stops and lays an egg
      const a = prog(u, 1.35, 2.15), b = prog(u, 2.55, 3.15), c = prog(u, 3.15, 3.75);
      let cx = lerp(sx + 4.2, sx + .55, ease.out(a)), cz = 6.3, yaw = -Math.PI * .66;
      if (b > 0) { cx = lerp(sx + .55, sx - 1.75, ease.inOut(b)); cz = lerp(6.3, 7.6, Math.sin(b * Math.PI / 2)); yaw = -Math.PI * .5; }
      if (c > 0) { cx = lerp(sx - 1.75, sx + .75, ease.inOut(c)); cz = lerp(7.6, 6.3, c); yaw = c < .95 ? Math.PI * .6 : -Math.PI * .7; }
      const moving = (a > 0 && a < 1) || (b > 0 && c < 1), ph = u * 26, sw = moving ? Math.sin(ph) * .8 : 0, hop = moving ? Math.abs(Math.sin(ph / 2)) * .1 : 0;
      const img = IMG.chicken, bx = (x0, y0, z0, ww, h, d, uu, v, extra) => Object.assign({ x0, y0, z0, w: ww, h, d, u: uu, v, img }, extra);
      const chicken = [bx(-3, 4, -4, 6, 6, 8, 0, 9), bx(-2, 9, 3, 4, 6, 3, 0, 0), bx(-2, 11, 6, 4, 2, 2, 14, 0), bx(-1, 9, 5, 2, 2, 2, 14, 4),
        bx(-3, 0, -1, 3, 5, 3, 26, 0, { swingX: { cy: 5, cz: .5, a: sw } }), bx(0, 0, -1, 3, 5, 3, 26, 0, { swingX: { cy: 5, cz: .5, a: -sw } }), bx(-4, 6, -3, 1, 4, 6, 24, 13), bx(3, 6, -3, 1, 4, 6, 24, 13)];
      const rider = W3.frostbite({ zombie: true, img: IMG.zombie, swing: -1.4, armR: -1.45 + Math.sin(u * 15) * .5, armL: -1.45 - Math.sin(u * 15) * .5 });
      world3(cam, () => { if (u < 1.35) return;
        VG.draw(VG.parts(chicken, { x: cx, y: GY + hop, z: cz, yaw, scale: 1.45 }));
        VG.draw(VG.parts(rider.slice(1), { x: cx, y: GY + .62 + hop, z: cz - .02, yaw, scale: .5 }));
        VG.draw(VG.parts(rider.slice(0, 1), { x: cx, y: GY + .3 + hop, z: cz - .02, yaw, scale: .72 }));
      });
      if (u > 1.35) shadow(cx, cz, .5);
      if (moving) { const p = VG.proj(cx + (a < 1 ? .7 : -.2), GY, cz); for (let i = 0; i < 6; i++) { const q = (u * 3 + i / 6) % 1; ctx.fillStyle = 'rgba(190,170,130,' + .7 * (1 - q) + ')'; ctx.beginPath(); ctx.arc(p[0] + i * 18 + q * 60, p[1] - 10 - Math.sin(i) * 20 - q * 50, 10 + q * 22, 0, 7); ctx.fill(); } }
      const shock = prog(u, 1.75, 2.0);
      let p = w.pose;
      if (shock > 0) p = mixPose(p, pose(t, { lean: -15, armF: [130 + Math.sin(t * 20) * 12, 40], armB: [-100, -50], legF: [30, -22], legB: [-24, -8] }), shock);
      const after = prog(u, 4.15, 4.4);
      if (after > 0) p = mixPose(p, pose(t, { armF: [20, 14], armB: [-12, 14], lean: 8 }), after);
      const look = c > 0 ? (c < .6 ? -8 : 8) : (b > 0 ? -6 : 8);
      const m = man(w.x, 6.2, { t, pose: p, lift: shock > 0 && u < 2.6 ? Math.sin(prog(u, 1.75, 2.6) * Math.PI) * .55 : 0, dir: c > 0 && c < .6 ? -1 : (b > .5 && c <= 0 ? -1 : 1), face: after > 0 ? { eyes: 'flat', mouth: 'flat', look: 0 } : (shock > 0 ? { eyes: 'wide', mouth: talk(t, react) || 'open', look } : { eyes: 'happy', mouth: 'smile', look: 5 }) });
      // the egg
      const lay = 3.85, land = 4.25;
      if (u > lay && u < land) { const k = prog(u, lay, land), s0 = VG.proj(cx, GY + .8, cz - .5); IK3.item('egg', lerp(s0[0], m.J.hd[0], k), lerp(s0[1], m.J.hd[1] - 30 * m.s, k) - Math.sin(k * Math.PI) * 280, 66, k * 9); }
      if (u > land) { const x = m.J.hd[0], y = m.J.hd[1] - 20 * m.s, q = ease.outBack(prog(u, land, land + .2)); ctx.save(); ctx.translate(x, y); ctx.scale(q, q); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, 44 * m.s, 18 * m.s, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffc21a'; ctx.beginPath(); ctx.ellipse(0, -5 * m.s, 16 * m.s, 11 * m.s, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; for (const [dx, len] of [[-30, 26], [22, 36], [38, 18]]) ctx.fillRect(dx * m.s, 4 * m.s, 9 * m.s, len * m.s * Math.min(1, (u - land) * 1.6)); ctx.restore(); if (u < land + .4) drops(x, y, (u - land) / .4, 12, 140, 140, ['#ffffff', '#ffc21a']); }
      if (u > 2.0 && u < 3.6) { const k = ease.outBack(prog(u, 2.0, 2.3)); ctx.save(); ctx.translate(540, 760); ctx.scale(k, k); ctx.rotate(Math.sin(t * 14) * .03); mcText('CHICKEN', 0, -55, { k: 13, color: '#ffd23f', outline: true }); mcText('JOCKEY!', 0, 75, { k: 13, color: '#ff5a5f', outline: true }); ctx.restore(); }
      tag('CHICKEN JOCKEY', 560, '#ffffff', prog(u, .4, .7) * (u > 1.9 && u < 3.7 ? 0 : 1));
    },
    nuke(u, t, sx, cam, react) {                // nuke (a giant cartoon TNT)
      const PRESS = 1.25, BOOM = 3.0, after = u > BOOM, a = u - BOOM, shake = after ? Math.max(0, 1 - a / .9) : 0;
      const c2 = Object.assign({}, cam, { pos: [cam.pos[0] + Math.sin(u * 61) * .2 * shake, cam.pos[1] + Math.sin(u * 47) * .16 * shake, cam.pos[2] - 1.1] });
      const w = walk(u, t, sx - 3.2, sx - 1.0, 0, .9), px = sx - .25, down = u > PRESS && u < PRESS + .5 ? 1 : 0;
      const B = (tex, x0, y0, z0, x1, y1, z1) => ({ x0: x0 * 16, y0: y0 * 16, z0: z0 * 16, w: (x1 - x0) * 16, h: (y1 - y0) * 16, d: (z1 - z0) * 16, img: IMG[tex], region: [0, 0, 16, 16] });
      const fall = ease.in(prog(u, 1.9, BOOM)), ty = lerp(9.5, GY, fall), tx = sx + 1.3;
      world3(c2, () => {
        VG.draw(VG.parts([B('iron_block', -.3, 0, -.3, .3, .75, .3), B('red_wool', -.22, .75, -.22, .22, down ? .82 : .95, .22)], { x: px, y: GY, z: 6.2, yaw: .5 }));
        if (u > 1.9 && !after) VG.draw(VG.parts([{ x0: -8, y0: 0, z0: -8, w: 16, h: 16, d: 16, faceTex: W3.full(IMG.tnt_side, { top: { img: IMG.tnt_top, r: [0, 0, 16, 16] } }) }], { x: tx, y: ty, z: 7.6, scale: 1.7, yaw: .5 + u * 2, light: 1.2 }));
      });
      shadow(px, 6.2, .35);
      if (u > 1.9 && !after) shadow(tx, 7.6, .3 + fall * 1.0, .15 + fall * .25);
      if (after) { const c = VG.proj(tx, GY, 7.6); ctx.save(); ctx.fillStyle = 'rgba(30,22,16,.78)'; ctx.beginPath(); ctx.ellipse(c[0], c[1] + 14, 300 * Math.min(1, a * 3), 70 * Math.min(1, a * 3), 0, 0, 7); ctx.fill(); ctx.restore(); }
      let p = w.pose;
      if (u > .95) p = mixPose(p, pose(t, { armF: [76, 22], armB: [-18, 20], lean: 9 }), prog(u, .95, PRESS) * (1 - prog(u, 1.7, 1.95)));
      if (u > 1.95) p = mixPose(p, pose(t, { lean: -13, armF: [120, 62], armB: [92, 80], legF: [26, -18], legB: [-20, -8] }), prog(u, 1.95, 2.25));
      if (after) p = mixPose(p, pose(t, { lean: -5, armF: [152, 20], armB: [-132, -40], legF: [20, -10], legB: [-20, -10] }), clamp(a * 6));
      const sooty = a > .25, worth = a > .9;
      if (worth) p = mixPose(p, pose(t, { armF: [92, 70], armB: [-10, 16] }), prog(a, .9, 1.2));
      const m = man(w.x - (after ? ease.out(clamp(a / .5)) * .35 : 0), 6.2, { t, pose: p, lift: after ? Math.sin(clamp(a / .7) * Math.PI) * 1.0 : 0, color: sooty ? '#4a4440' : null, faceColor: sooty ? '#fff' : '#111', face: after ? (worth ? { eyes: 'happy', mouth: talk(t, react) || 'big', look: 0 } : { eyes: 'x', mouth: 'o' }) : (u > 1.9 ? { eyes: 'wide', mouth: 'o', look: 7 } : { eyes: 'happy', mouth: 'big', look: 6 }) });
      if (worth) { const h = m.J.armF[2]; ctx.fillStyle = '#4a4440'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(h[0] + 6 * m.s, h[1] - 16 * m.s, 6 * m.s, 14 * m.s, 0, 0, 7); ctx.stroke(); ctx.fill(); }
      if (u > 1.4 && u < 2.9) { const n = 3 - Math.min(2, Math.floor((u - 1.4) / .5)), k = ((u - 1.4) % .5) / .5; ctx.save(); ctx.translate(540, 820); ctx.scale(1.6 - k * .5, 1.6 - k * .5); mcText(String(n), 0, 0, { k: 16, color: '#ff4b3a', outline: true, alpha: 1 - k * .4 }); ctx.restore(); }
      // mushroom cloud
      if (after) { const c = VG.proj(tx, GY, 7.6), r0 = rng(5), rise = ease.out(Math.min(1, a / 1.1)), fade = 1 - prog(a, 1.7, 2.6);
        const puff = (x, y, rad, col, al) => { ctx.fillStyle = col.replace('A', (al * fade).toFixed(3)); const st = 26; for (let yy = -rad; yy < rad; yy += st) { const half = Math.sqrt(Math.max(0, rad * rad - yy * yy)); ctx.fillRect(x - Math.round(half / st) * st, y + yy, Math.round(half / st) * st * 2, st); } };
        for (let i = 0; i < 9; i++) puff(c[0] + Math.sin(i * 2.1) * 34, c[1] - i * 62 * rise, 66 + (i % 3) * 14, i % 2 ? 'rgba(255,150,40,A)' : 'rgba(150,140,135,A)', .9);
        for (let i = 0; i < 16; i++) { const an = i / 16 * 6.283; puff(c[0] + Math.cos(an) * 250 * rise, c[1] - 600 * rise + Math.sin(an) * 70 * rise, 100 * rise + r0() * 40, i % 3 ? 'rgba(120,112,110,A)' : 'rgba(255,120,30,A)', .92); }
        puff(c[0], c[1] - 640 * rise, 190 * rise, 'rgba(255,190,60,A)', .95); puff(c[0], c[1] - 650 * rise, 110 * rise, 'rgba(255,240,170,A)', .95);
        for (let i = 0; i < 16; i++) { const an = -Math.PI * (.05 + .9 * r0()), v = 500 + r0() * 800, sz = 26 + r0() * 30, src = i % 2 ? IMG.grass_block_side || IMG.dirt : IMG.dirt; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - a / 1.3); ctx.translate(c[0] + Math.cos(an) * v * a, c[1] + Math.sin(an) * v * a + 900 * a * a); ctx.rotate(a * 9); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.dirt, -sz / 2, -sz / 2, sz, sz); ctx.restore(); }
        const ring = prog(a, 0, .8); if (ring < 1) { ctx.strokeStyle = 'rgba(255,255,255,' + (1 - ring) + ')'; ctx.lineWidth = 26 * (1 - ring) + 4; ctx.beginPath(); ctx.ellipse(c[0], c[1], 80 + ring * 800, 20 + ring * 190, 0, 0, 7); ctx.stroke(); }
      }
      if (Math.abs(a) < .28) { ctx.fillStyle = 'rgba(255,250,225,' + Math.max(0, 1 - Math.abs(a) / .28) + ')'; ctx.fillRect(0, 0, W, H); }
      if (!after) tag(u > PRESS ? 'NUKE LAUNCHED' : 'DO NOT PRESS', 560, '#ffffff', prog(u, .5, .8));
      else { const k = ease.outBack(prog(a, .1, .4)); ctx.save(); ctx.translate(540, 560); ctx.scale(k, k); mcText('BOOOM!', 0, 0, { k: 14, color: '#ffffff', outline: true }); ctx.restore(); }
    },
  };
  if (cfg.gags) Object.assign(GAGS, cfg.gags({ cube, world3, shadow, man, pose, mixPose, walk, talk, drops, sweat, tag, limb }));
  // ---------------------------------------------------------------- frame
  const caps = buildCaptions([...cfg.ideas.map(x => ({ cue: x.react, text: cfg.captions[x.react], color: '#ffe14d' })), { cue: 'z0', text: cfg.captions.z0 }]);
  const card = (u, name, text, col) => {
    const k = ease.outBack(prog(u, 0, .35)), y = 300 - (1 - k) * 420;
    ctx.save(); ctx.translate(540, y); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; ctx.fillStyle = '#fff'; roundRect(-460, -96, 920, 192, 34); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-378, -22, 46, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 48px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((name.replace('@', '')[0] || '?').toUpperCase(), -378, -20);
    ctx.textAlign = 'left'; ctx.fillStyle = '#777'; ctx.font = '600 34px sans-serif'; ctx.fillText(name, -308, -60); ctx.fillStyle = '#111'; ctx.font = '700 50px sans-serif';
    const lines = []; let cur = ''; for (const q of text.split(' ')) { if (ctx.measureText(cur + ' ' + q).width > 740 && cur) { lines.push(cur); cur = q; } else cur = cur ? cur + ' ' + q : q; } lines.push(cur); lines.slice(0, 2).forEach((l, j) => ctx.fillText(l, -308, -4 + j * 56));
    ctx.restore();
  };
  const camFor = (sx, u) => ({ pos: [sx + .05 + Math.sin(u * .5) * .12, 2.75, -.25 + Math.min(u, 7) * .07], yaw: 0, pitch: -.035, fov: 58 });
  return function draw(t) {
    setup();
    const TO = C.z0.start;
    let idx = -1; cfg.ideas.forEach((x, i) => { if (t >= C[x.cue].start - .1) idx = i; });
    if (t < C[cfg.ideas[0].cue].start - .1) {                     // title
      const cam = { pos: [0, lerp(4.4, 2.9, ease.inOut(prog(t, 0, 1.7))), lerp(-4, -.2, ease.inOut(prog(t, 0, 1.7)))], yaw: 0, pitch: -.035, fov: 58 };
      world3(cam, () => VG.draw(VG.parts(W3.creeper({}), { x: 1.5, y: GY, z: 8.5, yaw: -Math.PI * .8 })));
      const w = walk(t, t, -3.4, -.6, 0, 1.1), wave = prog(t, 1.0, 1.25);
      man(w.x, 6.2, { t, pose: mixPose(w.pose, pose(t, { armF: [145 + Math.sin(t * 13) * 18, 25] }), wave), face: { eyes: 'happy', mouth: 'big', look: 4 } });
      const k = ease.outBack(prog(t, 0, .4)); ctx.save(); ctx.translate(540, 330); ctx.scale(k, k);
      [['ANIMATING', 9, '#ffffff', -150], ['YOUR', 6, '#ffffff', -40], ['MINECRAFT', 10, '#ffd23f', 80], ['IDEAS', 10, '#ffffff', 215]].forEach(([s, kk, col, y], i) => mcText(s, 0, y + Math.sin(t * 5 + i) * 4, { k: kk, color: col, outline: true }));
      if (cfg.sub) mcText(cfg.sub, 0, 325 + Math.sin(t * 5 + 4) * 4, { k: 6, color: '#ff5a5f', outline: true });
      ctx.restore();
    } else if (t < TO - .1) {
      const x = cfg.ideas[idx], u = t - C[x.cue].start + .1, sx = SPOTS[idx % SPOTS.length];
      GAGS[x.gag](u, t, sx, camFor(sx, u), x.react);
      card(u, x.name, x.text, x.col);
    } else {
      const u = t - TO + .1, cam = camFor(0, u);
      world3(cam);
      const w = walk(u, t, -3.2, -.1, 0, 1.2), think = prog(u, 1.3, 1.8), shrug = prog(u, 3.4, 3.8);
      let p = mixPose(w.pose, pose(t, { armF: [60, 125], armB: [-10, 20], lean: -3 }), think);
      p = mixPose(p, pose(t, { armF: [55, 75], armB: [-55, -75] }), shrug);
      man(w.x, 6.2, { t, pose: p, face: shrug > .5 ? { eyes: 'wide', mouth: 'o', look: Math.sin(u * 9) * 5 } : { eyes: think > .5 ? 'flat' : 'happy', mouth: think > .5 ? 'flat' : 'smile', look: 4 } });
      card(u, '@xx_animations', cfg.ask || 'What is your Christmas idea?', '#e8453c');
      followButton(t, TO + 1.2, 1500, 'FOLLOW + COMMENT!');
    }
    const cut = [...cfg.ideas.map(x => C[x.cue].start - .1), TO - .1];    // short white flash on every change of place
    for (const c of cut) { const a = Math.abs(t - c); if (a < .12) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - a / .12) * .9 + ')'; ctx.fillRect(0, 0, W, H); } }
    drawCaptions(caps, t, { y: 1660, size: 76, maxW: 940 });
    mcText('XX_ANIMATIONS', 540, 1845, { k: 4, color: '#ffffff', alpha: .7, shadow: false });
  };
}
const IK3 = {
  item(name, x, y, size, rot = 0) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(x, y); ctx.rotate(rot); const s = Math.max(16, Math.round(size / 16) * 16); ctx.drawImage(tex(name, s), -size / 2, -size / 2, size, size); ctx.restore(); },
  bubble(x, y, text, k) { bubble([text], x, y, k); },
};
