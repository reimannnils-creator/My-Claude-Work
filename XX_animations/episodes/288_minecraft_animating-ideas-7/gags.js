// the four gags of part 7: (u, t, sx, cam, react), u = seconds inside the idea
function GAGS7(K) {
  const { cube, world3, shadow, man, pose, mixPose, walk, talk, drops, sweat, tag } = K;
  const burst = (x, y, a, col, n = 40, r = 260) => { if (a < 0 || a > 1.1) return; for (let i = 0; i < n; i++) { const g = i / n * 6.283, d = r * ease.out(Math.min(1, a / .6)) * (.55 + (i % 5) * .11); ctx.fillStyle = 'rgba(' + col + ',' + Math.max(0, 1 - a / 1.1) + ')'; ctx.fillRect(x + Math.cos(g) * d, y + Math.sin(g) * d + a * a * 90, 14, 14); } };
  return {
    rocket(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .1), fly = ease.in(prog(u, 2.5, 3.4)), fall = ease.in(prog(u, 3.7, 4.45)), down = u > 4.45;
      const lift = down ? 0 : 1.55 * fly * (1 - fall);
      world3(cam);
      let p = w.pose;
      if (u > 1.0) p = mixPose(p, pose(t, { armF: [96, 118], lean: -9 }), prog(u, 1.0, 1.3) * (1 - prog(u, 2.0, 2.2)));
      if (u > 2.1) p = mixPose(p, pose(t, { armF: [150, 16], armB: [-150, -16], legF: [10 + Math.sin(u * 14) * 14, -20], legB: [-10, -20] }), prog(u, 2.3, 2.6));
      if (down) p = pose(t, { armF: [60, 100], armB: [-30, 30], legF: [30, -30], legB: [-20, -10], lean: Math.sin(t * 6) * 6 });
      const m = man(w.x, 6.2, { t, pose: p, lift, face: down ? { eyes: 'happy', mouth: talk(t, react) || 'big', look: 0 } : (u > 2.4 ? { eyes: 'wide', mouth: 'o' } : { eyes: 'happy', mouth: u > 1.2 && u < 2 ? 'o' : 'smile', look: 3 }) });
      const J = m.J, s = m.s, h = J.armF[2];
      if (u < 2.4) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 5; ctx.save(); ctx.translate(h[0] + 14 * s, h[1] - 8 * s); ctx.rotate(u > 1.1 && u < 2.1 ? -.6 : 0); ctx.beginPath(); ctx.moveTo(-18 * s, -30 * s); ctx.lineTo(18 * s, -30 * s); ctx.lineTo(13 * s, 22 * s); ctx.lineTo(-13 * s, 22 * s); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#f5e6a8'; ctx.fillRect(-13 * s, -18 * s, 26 * s, 30 * s); ctx.fillStyle = '#e8453c'; ctx.fillRect(3 * s, -56 * s, 6 * s, 30 * s); ctx.restore(); }
      if (u > 2.0 && !down) for (const dx of [-30, 30]) { const k = ease.outBack(prog(u, 2.0, 2.3)); IK3.item('firework', J.hip[0] + dx * s, J.hip[1] - 20 * s, 90 * s * k, -.78); if (u > 2.45 && u < 3.7) for (let i = 0; i < 10; i++) { const q = (u * 4 + i * .1) % 1; ctx.fillStyle = i % 2 ? 'rgba(255,190,60,' + (1 - q) + ')' : 'rgba(240,240,240,' + (1 - q) + ')'; ctx.fillRect(J.hip[0] + dx * s + Math.sin(i * 7) * 30 * q, J.hip[1] + 20 * s + q * 260 * s, 16, 16); } }
      burst(240, 640, u - 3.2, '255,120,120'); burst(850, 560, u - 3.55, '120,230,255'); burst(540, 500, u - 3.9, '255,220,90');
      if (down) drops(m.p0[0], m.p0[1] - 40, (u - 4.45) / .8, 34, 340, 380, ['#f5e6a8', '#fff8dc']);
      tag('MILKSHAKE ROCKETS', 560, '#fff0a0', prog(u, .6, .9));
    },
    forge(u, t, sx, cam, react) {
      const drop = t0 => (1 - ease.out(prog(u, t0, t0 + .3))) * 4, on = t0 => u > t0;
      const F = [['furnace_front_on', sx + .9, 7.3, .3], ['cobblestone', sx + 1.8, 7.3, .5], ['cobblestone', sx + 1.8, 7.3, .7, 1], ['cobblestone', sx + .9, 7.3, .9, 1]];
      const bed = u > 3.0, w = walk(u, t, sx - 3.2, sx - .25, 0, .9);
      world3(cam, () => {
        for (const [img, x, z, t0, up] of F) if (on(t0)) cube(IMG[img], x, GY + .45 + (up ? .9 : 0) + drop(t0), z, .9);
        if (on(.6)) cube(IMG.iron_block, sx + .35, GY + .28 + drop(.6), 6.5, .56);
        const B = (tex, x0, y0, z0, x1, y1, z1) => ({ x0: x0 * 16, y0: y0 * 16, z0: z0 * 16, w: (x1 - x0) * 16, h: (y1 - y0) * 16, d: (z1 - z0) * 16, img: IMG[tex], region: [0, 0, 16, 16] });
        if (on(1.1)) VG.draw(VG.parts([B('planks', -.85, 0, -.4, .85, .25, .4), B('red_wool', -.85, .25, -.4, .35, .46, .4), B('white_wool', .35, .25, -.4, .85, .5, .4)], { x: sx - 1.55, y: GY + drop(1.1), z: 6.6, yaw: 0 }));
      });
      if (on(.3)) { const q = VG.proj(sx + .9, GY + .5, 6.9), g = ctx.createRadialGradient(q[0], q[1], 10, q[0], q[1], 330); g.addColorStop(0, 'rgba(255,140,40,' + (.4 + .08 * Math.sin(t * 11)) + ')'); g.addColorStop(1, 'rgba(255,140,40,0)'); ctx.fillStyle = g; ctx.fillRect(q[0] - 330, q[1] - 330, 660, 660); }
      const k = (((u - 1.5) / .45) % 1 + 1) % 1, swing = u > 1.5 && u < 2.9 ? (k < .6 ? k / .6 : 1 - (k - .6) / .4) : 0;
      let p = w.pose;
      if (u > 1.4 && !bed) p = pose(t, { armF: [55 + 90 * swing, 20 + 30 * swing], armB: [30, 40], lean: 14 - 14 * swing, legF: [16, -12], legB: [-14, -4] });
      const lie = ease.inOut(prog(u, 3.0, 3.6)), jump = prog(u, 4.3, 4.6);
      if (bed) p = pose(t, jump > 0 ? { armF: [140 + Math.sin(t * 20) * 20, 30], armB: [-140, -30], legF: [30, -30], legB: [-30, -30] } : { armF: [20, 120], armB: [-20, -10] });
      const x = bed ? lerp(sx - .25, sx - 1.0, lie) : w.x;
      const m = man(x, bed ? 6.2 : 6.2, { t, pose: p, fall: jump > 0 ? 0 : lie, lift: jump > 0 ? .45 + Math.abs(Math.sin((u - 4.3) * 7)) * .35 : lie * .5, face: jump > 0 ? { eyes: 'wide', mouth: talk(t, react) || 'open' } : (lie > .6 ? { eyes: 'flat', mouth: talk(t, react) || 'smile' } : { eyes: 'happy', mouth: 'smile', look: 6 }) });
      const h = m.J.armF[2], s = m.s;
      if (u > 1.3 && !bed) { IK3.item('iron_axe', h[0] + 20 * s, h[1] - 24 * s, 100 * s, -.2 - swing * .9); if (u > 1.5 && k > .9) { const q = VG.proj(sx + .35, GY + .6, 6.4); burst(q[0], q[1], (k - .9) * 3, '255,210,90', 16, 130); } }
      if (jump > 0) { sweat(m.J, s, t); for (let i = 0; i < 6; i++) { const q = (u * 1.4 + i / 6) % 1; ctx.fillStyle = 'rgba(230,230,230,' + .7 * (1 - q) + ')'; ctx.beginPath(); ctx.arc(m.J.hd[0] + Math.sin(i * 3) * 50, m.J.hd[1] - 40 - q * 160, 10 + q * 20, 0, 7); ctx.fill(); } }
      tag('BLACKSMITH HOUSE', 560, '#ffb060', prog(u, .6, .9));
    },
    bakery(u, t, sx, cam, react) {
      const drop = t0 => (1 - ease.out(prog(u, t0, t0 + .3))) * 4, on = t0 => u > t0;
      const vm = Motion.travel(u, 1.5, 2.6, .25), vx = lerp(sx + 3.9, sx + 1.45, vm.p);
      const w = walk(u, t, sx - 3.2, sx - 1.15, 0, .9);
      let p = w.pose;
      if (u > 1.0) p = pose(t, { armF: [70 + Math.sin(t * 7) * 6, 40], armB: [30, 40] });
      const give = prog(u, 2.8, 3.3), paid = prog(u, 3.6, 4.0);
      if (give > 0) p = mixPose(p, pose(t, { armF: [92, 6], lean: 8 }), give * (1 - paid));
      if (paid > 0) p = mixPose(p, pose(t, { armF: [150, 18], armB: [-40, 30] }), paid);
      world3(cam, () => {
        for (const [i, x] of [-.45, .35].entries()) if (on(.3 + i * .2)) cube(IMG.barrel_side, sx + x, GY + .4 + drop(.3 + i * .2), 5.9, .8);
        for (const x of [-1.9, 1.55]) if (on(.7)) { cube(IMG.hay, sx + x, GY + .45 + drop(.7), 8.6, .9); cube(IMG.hay, sx + x, GY + 1.35 + drop(.9), 8.6, .9); }
        if (u > 1.5) VG.draw(VG.parts(W3.villager(), { x: vx, y: GY + Math.abs(Math.sin(u * 13)) * .06 * vm.amt, z: 6.4, yaw: -Math.PI * .66, scale: 1.1 }));
      });
      const m = man(w.x, 6.6, { t, pose: p, face: { eyes: 'happy', mouth: talk(t, react) || 'big', look: u > 2 ? 9 : 3 } });
      if (u > 1.5) shadow(vx, 6.4, .4);
      for (let i = 0; i < 3; i++) if (on(.9 + i * .18)) { const q = VG.proj(sx - .55 + i * .46, GY + .98, 5.7); if (!(i === 2 && u > 3.1)) IK3.item('bread', q[0], q[1] - drop(.9 + i * .18) * 90, 96, 0); }
      if (u > 3.1) { const k = ease.inOut(prog(u, 3.1, 3.6)), a = VG.proj(sx + .37, GY + 1.0, 5.7), b = VG.proj(vx - .25, GY + 1.25, 6.2); IK3.item('bread', lerp(a[0], b[0], k), lerp(a[1], b[1], k) - Math.sin(k * Math.PI) * 200, 100, k * 6.283); }
      if (u > 3.6) { const k = ease.inOut(prog(u, 3.6, 4.1)), a = VG.proj(vx - .25, GY + 1.3, 6.2), h = m.J.armF[2]; IK3.item('emerald', lerp(a[0], h[0], k), lerp(a[1], h[1] - 40, k) - Math.sin(k * Math.PI) * 240, 90, 0); }
      for (let i = 0; i < 6; i++) { if (!on(1.2)) break; const q = (u * .7 + i / 6) % 1, c = VG.proj(sx - .1 + (i % 3 - 1) * .4, GY + 1.2, 5.8); ctx.fillStyle = 'rgba(245,245,245,' + .5 * (1 - q) + ')'; ctx.beginPath(); ctx.arc(c[0] + Math.sin(i * 3 + u * 3) * 16, c[1] - q * 170, 8 + q * 16, 0, 7); ctx.fill(); }
      tag('BREAD SHOP', 560, '#ffd98a', prog(u, .6, .9));
    },
    starbomb(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .6, 0, .9), thr = prog(u, 1.7, 1.95), BOOM = 3.0, a = u - BOOM;
      const c2 = Object.assign({}, cam, { pos: [cam.pos[0] + Math.sin(u * 61) * .12 * Math.max(0, 1 - a) * (a > 0), cam.pos[1], cam.pos[2] - .8] });
      world3(c2);
      const night = prog(u, 1.0, 1.8) * .62; ctx.fillStyle = 'rgba(8,10,40,' + night + ')'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(255,255,255,' + night * (0.6 + .4 * Math.sin(t * 5 + i)) + ')'; ctx.fillRect((i * 263) % W, (i * 149) % 800, 7, 7); }
      let p = w.pose;
      if (u > .95) p = mixPose(p, pose(t, { armF: [70, 40], lean: 2 }), prog(u, .95, 1.2));
      if (u > 1.4) p = mixPose(p, pose(t, { armF: [-60, 40], armB: [60, 30], lean: -12 }), prog(u, 1.4, 1.7));
      if (thr > 0) p = mixPose(p, pose(t, { armF: [160, 8], armB: [-30, 20], lean: 10 }), thr);
      if (a > 0) p = mixPose(p, pose(t, { armF: [150 + Math.sin(t * 12) * 20, 20], armB: [-150 - Math.sin(t * 12) * 20, -20] }), prog(a, .2, .5));
      const m = man(w.x, 6.2, { t, pose: p, lift: a > .5 ? Math.abs(Math.sin((a - .5) * 8)) * .18 : 0, face: a > 0 ? { eyes: a < .5 ? 'wide' : 'happy', mouth: talk(t, react) || 'big', look: 0 } : { eyes: 'happy', mouth: 'smile', look: 5 } });
      const h = m.J.armF[2], s = m.s;
      if (u < 1.85) { IK3.item('nether_star', h[0] + 10 * s, h[1] - 20 * s, 90 * s, Math.sin(t * 5) * .2); }
      else if (a < 0) { const k = ease.out(prog(u, 1.85, BOOM)), x = lerp(h[0], 540, k), y = lerp(h[1], 620, k) - Math.sin(k * Math.PI) * 130; for (let i = 0; i < 12; i++) { ctx.fillStyle = 'rgba(255,240,150,' + (1 - i / 12) * .8 + ')'; ctx.fillRect(x - i * 9 * (1 - k), y + i * 22 * (1 - k), 12, 12); } IK3.item('nether_star', x, y, 90 + k * 60 + (u > 2.6 ? Math.sin(u * 40) * 25 : 0), u * 9); }
      if (a >= 0 && a < .2) { ctx.fillStyle = 'rgba(255,250,225,' + (1 - a / .2) + ')'; ctx.fillRect(0, 0, W, H); }
      burst(540, 640, a, '255,225,90', 70, 480); burst(540, 640, a - .12, '255,255,255', 40, 300); burst(230, 480, a - .5, '255,110,110'); burst(860, 540, a - .8, '120,255,150'); burst(330, 820, a - 1.15, '130,190,255'); burst(780, 380, a - 1.45, '255,130,230'); burst(540, 560, a - 1.8, '255,225,90');
      if (a > .35) { const k = ease.outBack(prog(a, .35, .65)); ctx.save(); ctx.translate(540, 640); ctx.scale(k, k); mcText('2027', 0, 0, { k: 20, color: '#ffd23f', outline: true }); ctx.restore(); }
      else tag('STAR BOMB', 560, '#ffffff', prog(u, .6, .9));
    },
  };
}
