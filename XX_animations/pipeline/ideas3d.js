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
    const J = whiteStick({ x: p0[0], y: p0[1] - 5 * s, s, dir: o.dir || 1, faceColor: '#111', pose: o.pose || Motion.idle(o.t || 0), face: o.face || {} });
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
  };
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
      card(u, '@xx_animations', 'What is your Christmas idea?', '#e8453c');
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
