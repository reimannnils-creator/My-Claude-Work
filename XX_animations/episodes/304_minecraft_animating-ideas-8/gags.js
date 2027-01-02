// the four gags of part 8 (New Year wishes): (u, t, sx, cam, react), u = seconds inside the idea
function GAGS8(K) {
  const { cube, world3, shadow, man, pose, walk, talk, tag } = K;
  const burst = (x, y, a, col, n = 40, r = 260) => { if (a < 0 || a > 1.1) return; for (let i = 0; i < n; i++) { const g = i / n * 6.283, d = r * ease.out(Math.min(1, a / .6)) * (.55 + (i % 5) * .11); ctx.fillStyle = 'rgba(' + col + ',' + Math.max(0, 1 - a / 1.1) + ')'; ctx.fillRect(x + Math.cos(g) * d, y + Math.sin(g) * d + a * a * 90, 14, 14); } };
  const night = (a, t) => { if (a <= 0) return; ctx.fillStyle = 'rgba(8,10,45,' + a * .66 + ')'; ctx.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(255,255,255,' + a * (.5 + .4 * Math.sin(t * 5 + i)) + ')'; ctx.fillRect((i * 263) % W, (i * 149) % 1100, 6, 6); } };
  const skate = (f, s) => { ctx.save(); ctx.translate(f[0] + 8 * s, f[1]); ctx.fillStyle = '#e8453c'; ctx.strokeStyle = '#111'; ctx.lineWidth = 5; roundRect(-22 * s, -20 * s, 46 * s, 22 * s, 7 * s); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffd23f'; for (const dx of [-14, 3, 19]) { ctx.beginPath(); ctx.arc(dx * s, 8 * s, 7.5 * s, 0, 7); ctx.fill(); ctx.stroke(); } ctx.restore(); };
  return {
    skates(u, t, sx, cam, react) {
      const CRASH = 3.9, on = u > 1.15, w = walk(u, t, sx - 3.2, sx - .2, 0, .95);
      let x = w.x, p = w.pose, face = { eyes: 'happy', mouth: 'big', look: 4 }, fall = 0;
      if (u > 1.5 && u < CRASH) {
        const k = u - 1.5; x = lerp(sx - .2 + Math.sin(k * 3.1) * 1.15 * Math.min(1, k * 1.4), sx + 1.05, ease.inOut(prog(u, 3.2, CRASH)));
        p = pose(t, { armF: [105 + Math.sin(t * 13) * 40, 20], armB: [-105 - Math.cos(t * 11) * 40, -20], legF: [24 + Math.sin(t * 9) * 12, -18], legB: [-22, -8], lean: Math.sin(t * 7) * 11 });
        face = { eyes: 'wide', mouth: Math.sin(t * 15) > 0 ? 'o' : 'open', look: 6 };
      }
      if (u >= CRASH) { x = sx + 1.05; fall = ease.out(prog(u, CRASH, CRASH + .35)); p = pose(t, { armF: [140, 40], armB: [-120, -40], legF: [55, -20], legB: [20, -10] }); face = { eyes: 'x', mouth: talk(t, react) || 'smile' }; }
      const jolt = u > CRASH ? Math.max(0, 1 - (u - CRASH) * 3) * Math.sin(u * 50) * .06 : 0;
      world3(cam, () => { cube(IMG.hay, sx + 1.65 + jolt, GY + .45, 6.3, .9); cube(IMG.hay, sx + 1.65 + jolt * 2, GY + 1.35 + (u > CRASH ? .25 * Math.sin(Math.PI * prog(u, CRASH, CRASH + .4)) : 0), 6.3, .9, u > CRASH ? .35 * prog(u, CRASH, CRASH + .3) : 0); });
      shadow(sx + 1.65, 6.3, .5);
      const m = man(x, 6.2, { t, pose: p, face, fall, dir: u > 1.5 && u < 3.2 && Math.cos((u - 1.5) * 3.1) < 0 ? -1 : 1 });
      if (on) { if (fall > .5) { skate([m.J.hd[0] + 250, m.J.hd[1] + 60 - Math.sin(Math.PI * prog(u, CRASH, CRASH + .7)) * 260], m.s); } else { skate(m.J.legB[2], m.s); skate(m.J.legF[2], m.s); } }
      if (u > 1.15 && u < 1.6) burst(m.p0[0], m.p0[1], (u - 1.15) * 2, '255,220,90', 22, 170);
      if (u > 1.7 && u < CRASH) for (let i = 0; i < 6; i++) { const q = (u * 3 + i / 6) % 1; ctx.fillStyle = 'rgba(255,255,255,' + (1 - q) * .8 + ')'; ctx.fillRect(m.p0[0] - 90 - q * 160, m.p0[1] - 20 - i * 34, 80 * (1 - q), 8); }
      if (u > CRASH) { const q = VG.proj(sx + 1.25, GY + 1, 6.2); burst(q[0], q[1], u - CRASH, '230,190,80', 40, 300); if (u < CRASH + 1) { ctx.save(); ctx.translate(q[0], 720); ctx.scale(ease.outBack(prog(u, CRASH, CRASH + .2)), ease.outBack(prog(u, CRASH, CRASH + .2))); mcText('BONK!', 0, 0, { k: 10, color: '#ffd23f', outline: true }); ctx.restore(); } }
      tag('ROLLER SKATES', 560, '#ff8a80', prog(u, .6, .9));
    },
    solar(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx, 0, 1.0), sun = ease.inOut(prog(u, 1.1, 1.8)), BONK = 3.7;
      world3(cam); night(sun, t);
      const c = VG.proj(w.x, GY + 1.05, 6.4);
      const g = ctx.createRadialGradient(c[0], c[1], 30, c[0], c[1], 320); g.addColorStop(0, 'rgba(255,210,60,' + .75 * sun + ')'); g.addColorStop(1, 'rgba(255,140,20,0)'); ctx.fillStyle = g; ctx.fillRect(c[0] - 320, c[1] - 320, 640, 640);
      // pixel planets on tilted orbits: [radius, speed, size, colours, ring]
      const P = [[150, 3.4, 30, ['#b9b4ac', '#8d877f']], [225, 2.6, 40, ['#f0cd86', '#d2a252']], [305, 2.0, 44, ['#3f7df0', '#4fbf5a']], [385, 1.6, 36, ['#e0603a', '#a83c22']], [465, 1.15, 74, ['#e8b27a', '#c98652']], [560, .85, 58, ['#e9d79a', '#c7ad66'], 1]];
      const planet = (x, y, r, cols, ring) => { const q = Math.max(6, Math.round(r / 5)); for (let yy = -r; yy < r; yy += q) for (let xx = -r; xx < r; xx += q) { if (Math.hypot(xx + q / 2, yy + q / 2) > r) continue; ctx.fillStyle = cols[(Math.floor((yy + r) / q / 2) + (Math.floor((xx + r) / q) % 3 === 0 ? 1 : 0)) % 2]; ctx.fillRect(x + xx, y + yy, q + 1, q + 1); } if (ring) { ctx.strokeStyle = 'rgba(240,225,170,.9)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.ellipse(x, y, r * 1.8, r * .45, -.25, 0, 7); ctx.stroke(); } };
      const pos = P.map(([rad, sp], i) => { const a = (u - 1.1) * sp + i * 1.9; return [c[0] + Math.cos(a) * rad * sun, c[1] + Math.sin(a) * rad * .36 * sun - (i - 2) * 12, Math.sin(a)]; });
      const draw = front => pos.forEach(([x, y, z], i) => { if ((z > 0) !== front || sun <= 0 || (i === 2 && u > BONK - .5)) return; const [, , r, cols, ring] = P[i]; planet(x, y, r * sun * (1 + z * .18), cols, ring); });
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,' + .28 * sun + ')'; ctx.lineWidth = 3; P.forEach(([rad], i) => { ctx.beginPath(); ctx.ellipse(c[0], c[1] - (i - 2) * 12, rad, rad * .36, 0, 0, 7); ctx.stroke(); }); ctx.restore();
      draw(false);
      const hit = u > BONK;
      let p = w.pose; if (u > 1.2) p = pose(t, { armF: [100 + Math.sin(t * 5) * 14, 24], armB: [-100 - Math.sin(t * 5) * 14, -24] });
      if (hit) p = pose(t, { armF: [150, 70], armB: [-30, 20], lean: Math.sin(t * 9) * 9 });
      const m = man(w.x, 6.2, { t, pose: p, color: sun > .5 ? '#ffe14d' : '#fff', face: hit ? { eyes: 'x', mouth: talk(t, react) || 'smile' } : { eyes: sun > .5 ? 'happy' : 'dot', mouth: 'big', look: 0 } });
      draw(true);
      if (u > BONK - .5) { const k = ease.in(prog(u, BONK - .5, BONK)), a = hit ? u - BONK : 0, hd = m.J.hd; planet(hit ? hd[0] + a * 330 : lerp(pos[2][0], hd[0], k), hit ? hd[1] - 50 - Math.sin(Math.min(1, a / .8) * Math.PI) * 220 : lerp(pos[2][1], hd[1] - 30, k), 44, ['#3f7df0', '#4fbf5a']); if (hit) burst(hd[0], hd[1] - 30, a, '255,255,255', 24, 160); }
      tag('SOLAR SYSTEM', 560, '#ffe14d', prog(u, .6, .9));
    },
    command(u, t, sx, cam, react) {
      const drop = (1 - ease.out(prog(u, .35, .75))) * 4, w = walk(u, t, sx - 3.2, sx - .35, 0, 1.0);
      const dark = ease.inOut(prog(u, 2.45, 2.8)), BOOM = 4.0;
      world3(cam, () => { if (u > .35) cube(IMG.command_block_front, sx + .9, GY + .55 + drop, 6.6, 1.1); });
      night(dark, t);
      if (u > .35) { const q = VG.proj(sx + .9, GY + .55, 6.0), g = ctx.createRadialGradient(q[0], q[1], 10, q[0], q[1], 260); g.addColorStop(0, 'rgba(255,160,60,' + (.25 + .15 * Math.sin(t * 9)) + ')'); g.addColorStop(1, 'rgba(255,160,60,0)'); ctx.fillStyle = g; ctx.fillRect(q[0] - 260, q[1] - 260, 520, 520); }
      let p = w.pose; const typing = (u > 1.2 && u < 2.4) || (u > 2.9 && u < 3.8);
      if (u > 1.1) p = pose(t, { armF: [70 + (typing ? Math.sin(t * 38) * 14 : 0), 30], armB: [50 + (typing ? Math.cos(t * 34) * 14 : 0), 45], lean: 7 });
      if (u > BOOM) p = pose(t, { armF: [105 + Math.sin(t * 12) * 22, 15], armB: [-105 - Math.sin(t * 12) * 22, -15] });
      man(w.x, 6.2, { t, pose: p, lift: u > BOOM + .2 ? Math.abs(Math.sin((u - BOOM) * 8)) * .2 : 0, face: u > BOOM ? { eyes: 'happy', mouth: talk(t, react) || 'big', look: 0 } : { eyes: dark > .5 ? 'wide' : 'dot', mouth: 'smile', look: 8 } });
      const line = u < 2.9 ? '/time set night' : '/summon firework_rocket', t0 = u < 2.9 ? 1.2 : 2.9, n = Math.floor(line.length * prog(u, t0, t0 + .95));
      if (u > 1.15 && u < BOOM + .1) { ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(60, 650, 960, 100); mcText(line.slice(0, n) + (Math.floor(t * 4) % 2 ? '_' : ' '), 540, 700, { k: 5.4, color: '#ffffff' }); }
      burst(260, 520, u - BOOM, '255,120,120'); burst(830, 420, u - BOOM - .25, '120,230,255'); burst(540, 640, u - BOOM - .5, '255,220,90', 60, 380); burst(180, 820, u - BOOM - .75, '130,255,140'); burst(880, 760, u - BOOM - 1.0, '255,130,230'); burst(520, 380, u - BOOM - 1.25, '255,255,255');
      tag('COMMAND BLOCK', 560, '#ffb060', prog(u, .6, .9));
    },
    redstone(u, t, sx, cam, react) {
      const w = walk(u, t, sx - 3.2, sx - .35, 0, 1.0), PUT = 1.7, LIT = [2.3, 2.65, 3.0, 3.35], LX = [-.72, -.02, .68, 1.38], LY = 2.45, BX = -1.25;
      const lit = i => u > LIT[i];
      world3(cam, () => {
        if (u > PUT) cube(IMG.redstone_block, sx + BX, GY + .35 + (1 - ease.out(prog(u, PUT, PUT + .25))) * 1.2, 7.4, .7);
        LX.forEach((x, i) => { if (u > .3 + i * .12) cube(lit(i) ? IMG.redstone_lamp_on : IMG.redstone_lamp, sx + x, GY + LY + (1 - ease.out(prog(u, .3 + i * .12, .6 + i * .12))) * 4, 7.4, .66, 0, lit(i) ? [1.5, 1.4, 1.1] : [1, 1, 1]); });
      });
      night(ease.inOut(prog(u, .9, 1.5)) * .8, t);
      LX.forEach((x, i) => {
        if (!lit(i)) return; const q = VG.proj(sx + x, GY + LY, 7.0), g = ctx.createRadialGradient(q[0], q[1], 10, q[0], q[1], 200); g.addColorStop(0, 'rgba(255,200,90,.75)'); g.addColorStop(1, 'rgba(255,170,50,0)'); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(q[0] - 200, q[1] - 200, 400, 400); ctx.restore();
        const top = VG.proj(sx + x, GY + LY, 6.95), k = ease.outBack(prog(u, LIT[i], LIT[i] + .25)); ctx.save(); ctx.translate(top[0], top[1]); ctx.scale(k, k); mcText('2027'[i], 0, 0, { k: 11, color: '#ffffff', outline: true }); ctx.restore(); burst(q[0], q[1], u - LIT[i], '255,200,90', 14, 130);
      });
      if (u > PUT + .2) { const a = VG.proj(sx + BX, GY + .7, 7.0), c = VG.proj(sx + BX, GY + LY - .45, 7.0), b = VG.proj(sx + 1.38, GY + LY - .45, 7.0), k = prog(u, PUT + .2, LIT[3]), up = Math.min(1, k * 2.5), side = Math.max(0, (k - .4) / .6); ctx.save(); ctx.strokeStyle = '#ff2a1a'; ctx.shadowColor = '#ff2a1a'; ctx.shadowBlur = 18; ctx.lineWidth = 12; ctx.setLineDash([22, 10]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(lerp(a[0], c[0], up), lerp(a[1], c[1], up)); if (side > 0) ctx.lineTo(lerp(c[0], b[0], side), lerp(c[1], b[1], side)); ctx.stroke(); ctx.restore(); }
      let p = w.pose; if (u > 1.1) p = pose(t, { armF: [70, 40], armB: [20, 30], lean: 4 });
      if (u > PUT - .15 && u < PUT + .5) p = pose(t, { armF: [48, 8], armB: [-20, 20], lean: 24, legF: [22, -30], legB: [-20, -30] });
      if (u > 3.6) p = pose(t, { armF: [105 + Math.sin(t * 12) * 20, 15], armB: [-105 - Math.sin(t * 12) * 20, -15] });
      const m = man(w.x, 6.2, { t, pose: p, lift: u > 3.75 ? Math.abs(Math.sin((u - 3.75) * 7)) * .22 : 0, face: u > 3.6 ? { eyes: 'happy', mouth: talk(t, react) || 'big', look: 3 } : { eyes: u > LIT[0] ? 'wide' : 'dot', mouth: u > LIT[0] ? 'o' : 'smile', look: 8 } });
      if (u > 1.0 && u <= PUT) { const h = m.J.armF[2]; ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.redstone_block, h[0] - 6, h[1] - 44, 56, 56); }
      tag('REDSTONE BLOCK', 560, '#ff6a5a', prog(u, .6, .9));
    },
  };
}
