// Episode 24 - "Happy ghast" (Minecraft stickman sketch), made from the comment by @GardoGang: "hello make him save a happy gast".
// He walks out of a Soul Sand Valley, finds a dried ghast, takes it along, hydrates it, it hatches into a baby happy ghast, grows up,
// and the two fly into the sunset.  3D box models (dried ghast block, baby and adult happy ghast) from the original textures.
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const GY = 1460, BLK = 150, S = 1.36;
const BLOCK_X0 = 620, BLOCK_X1 = 770, POOL_X = [975];
const T_AD = 18, T_BABY = 14.5, T_BLOCK = BLK / 16;
const HOVER_Y = 910;
const camX = t => 760 * ease.inOut(prog(t, E.takeoff, E.takeoff + 4.6));
const camUp = t => 700 * ease.inOut(prog(t, E.takeoff, E.takeoff + 4.2));
const skyMix = t => ease.inOut(prog(t, E.takeoff + .2, E.takeoff + 3.2));
const stage = t => Math.max(0, E.hyd.filter(h => t >= h).length - 1);

let DR = null, ROPE = null, WATERT = null, HS = null, SF = null;
// ------------------------------------------------------------------ textures built at load
function prep() {
  if (DR) return;
  DR = [0, 1, 2, 3].map(k => {                                    // dried ghast: six faces laid out like a 16x16x16 box skin (64x32)
    const c = canvasOf(64, 32), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(IMG['dn' + k], 16, 16); g.drawImage(IMG.de0, 0, 16); g.drawImage(IMG.dw0, 32, 16); g.drawImage(IMG.ds0, 48, 16); g.drawImage(IMG.dt0, 16, 0); g.drawImage(IMG.db0, 32, 0);
    return c;
  });
  ROPE = canvasOf(16, 16); { const g = ROPE.getContext('2d'); g.fillStyle = '#7a5a35'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#5a3f22'; for (let i = 0; i < 16; i += 4) g.fillRect(i, 0, 1, 16); g.fillStyle = '#e8b830'; g.fillRect(6, 4, 4, 8); }
  WATERT = tint(IMG.water, '#3F76E4');
  HS = makeSprite(['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#ff3b30' });
}

// ------------------------------------------------------------------ the world (Soul Sand Valley -> sunset)
function sky(t) {
  const m = skyMix(t), up = camUp(t);
  let g = ctx.createLinearGradient(0, 0, 0, 1500); [[0, '#04121a'], [.45, '#0a2e3b'], [.8, '#14596a'], [1, '#2f8a96']].forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (m > 0) {
    g = ctx.createLinearGradient(0, 0, 0, 1500); [[0, '#1b0f4a'], [.3, '#4a1d7a'], [.55, '#b53f8f'], [.78, '#ff7a45'], [1, '#ffd37a']].forEach(([o, c]) => g.addColorStop(o, c));
    ctx.save(); ctx.globalAlpha = m; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const sy = 1180 + 90 * prog(t, E.takeoff, TL.total) + up * .12, sx = 800;
    const gl = ctx.createRadialGradient(sx, sy, 20, sx, sy, 760); gl.addColorStop(0, 'rgba(255,230,150,.95)'); gl.addColorStop(.25, 'rgba(255,170,70,.55)'); gl.addColorStop(1, 'rgba(255,120,60,0)'); ctx.fillStyle = gl; ctx.fillRect(0, 300, W, 1200);
    const sg = ctx.createLinearGradient(0, sy - 170, 0, sy + 170); sg.addColorStop(0, '#fff6c4'); sg.addColorStop(1, '#ffb347'); ctx.fillStyle = sg; ctx.fillRect(sx - 170, sy - 170, 340, 340);
    ctx.restore();
  }
  const rs = rng(5); ctx.fillStyle = '#fff';                       // stars
  for (let i = 0; i < 40; i++) { ctx.globalAlpha = (.2 + rs() * .5) * (1 - m * .6); const s = rs() < .2 ? 6 : 3; ctx.fillRect(rs() * W, rs() * 700, s, s); }
  ctx.globalAlpha = 1;
}
function silhouettes(t) {                                          // basalt spikes far away (two parallax layers)
  const m = skyMix(t), cx = camX(t), up = camUp(t);
  for (const [seed, base, amp, par, a, b] of [[3, GY - 170, 5, .25, '#0b2a36', '#3a1448'], [9, GY - 70, 3, .5, '#06202a', '#2a0f38']]) {
    const col = `rgb(${lerp(parseInt(a.slice(1, 3), 16), parseInt(b.slice(1, 3), 16), m) | 0},${lerp(parseInt(a.slice(3, 5), 16), parseInt(b.slice(3, 5), 16), m) | 0},${lerp(parseInt(a.slice(5, 7), 16), parseInt(b.slice(5, 7), 16), m) | 0})`;
    const r = rng(seed); ctx.fillStyle = col;
    for (let i = -2; i < 40; i++) { const h = Math.floor(r() * amp) * 70 + 60, x = i * 60 - cx * par; if (x < -80 || x > W + 80) continue; ctx.fillRect(x, base + up * par - h, 60, H); }
  }
}
function cliffs(t) {                                               // tall basalt cliffs at both edges + drifting soul ash, so the portrait frame is filled
  const m = skyMix(t), cx = camX(t), up = camUp(t), col = `rgb(${lerp(3, 20, m) | 0},${lerp(18, 4, m) | 0},${lerp(26, 28, m) | 0})`;
  ctx.fillStyle = col;
  for (const [x0, n, seed, dir] of [[-60, 6, 31, 1], [W - 240, 6, 47, -1]]) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const h = 520 + Math.floor(r() * 5) * 90 - i * 70 * 0 - (dir > 0 ? i : n - 1 - i) * 55, x = x0 + i * 60 - cx * .9;
      if (x < -80 || x > W + 80) continue; ctx.fillRect(x, GY + up * .9 - Math.max(h, 220), 61, H);
    }
  }
  ctx.save(); const r = rng(8);
  for (let i = 0; i < 70; i++) {
    const sp = 25 + r() * 45, ph = r() * 2000, x = (r() * (W + 200) + t * sp * .5 - cx * .5) % (W + 200) - 100, y = GY - 120 + up * .6 - ((t * sp + ph) % 1500), s = 4 + r() * 6;
    ctx.globalAlpha = clamp((GY - y) / 500) * .5 * (1 - m * .7); ctx.fillStyle = '#b8ecff'; ctx.fillRect(x, y, s, s);
  }
  ctx.restore();
}
function groundTile(img, x, y, extra) { ctx.drawImage(img, x, y, BLK + 1, BLK + 1); ctx.fillStyle = `rgba(0,0,0,${extra})`; ctx.fillRect(x, y, BLK + 1, BLK + 1); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x, y, BLK + 1, 3); }
const poolOn = t => t >= E.pour + .3;
function ground(t) {
  const cx = camX(t), up = camUp(t), y0 = GY + up; ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let i = -1; i < 40; i++) {
    const wx = i * BLK, x = wx - cx; if (x < -BLK || x > W) continue;
    const pool = poolOn(t) && POOL_X.some(p => Math.abs(p - BLK / 2 - wx) < 2 + BLK * .5 && p - BLK / 2 === wx);
    for (let row = 0; row < 5; row++) {
      const y = y0 + row * BLK; if (y > H) break;
      if (pool && row === 0) continue;
      groundTile(tex(((i + row) & 1) ? 'soulsoil' : 'soulsand', 128), x, y, row ? .16 + row * .06 : 0);
    }
  }
  ctx.restore();
}
function drawPool(t) {
  if (!poolOn(t)) return; const cx = camX(t), y0 = GY + camUp(t), k = ease.outBack(prog(t, E.pour + .3, E.pour + .7));
  for (const p of POOL_X) drawStrip('water', t, p - BLK - cx + BLK / 2, y0 + BLK * (1 - k), BLK + 1, BLK * k + 1, 8, WATERT, .9);
}
function props(t) {
  const cx = camX(t), y0 = GY + camUp(t); ctx.save(); ctx.imageSmoothingEnabled = false;
  const pillar = (wx, n) => { const x = wx - cx; if (x < -BLK || x > W) return; for (let i = 0; i < n; i++) { ctx.drawImage(tex(i === n - 1 ? 'basaltt' : 'basalt', 128), x, y0 - (i + 1) * BLK, BLK + 1, BLK + 1); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x, y0 - (i + 1) * BLK, BLK + 1, BLK + 1); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeRect(x, y0 - (i + 1) * BLK, BLK, BLK); } };
  pillar(0, 3); pillar(1210, 4); pillar(1430, 2);
  const bone = (wx, n) => { const x = wx - cx; if (x < -BLK || x > W) return; for (let i = 0; i < n; i++) { ctx.drawImage(tex('bone', 128), x, y0 - (i + 1) * BLK + 0, BLK + 1, BLK + 1); ctx.fillStyle = 'rgba(0,0,40,.25)'; ctx.fillRect(x, y0 - (i + 1) * BLK, BLK + 1, BLK + 1); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeRect(x, y0 - (i + 1) * BLK, BLK, BLK); } };
  bone(190, 1); bone(1010, 2);
  for (const wx of [330, 480, 960, 1300]) {                                   // soul fire
    const x = wx - cx; if (x < -BLK || x > W) continue;
    const gl = ctx.createRadialGradient(x + BLK / 2, y0 - 50, 5, x + BLK / 2, y0 - 50, 260); gl.addColorStop(0, 'rgba(90,210,255,.45)'); gl.addColorStop(1, 'rgba(60,160,255,0)'); ctx.fillStyle = gl; ctx.fillRect(x - 200, y0 - 320, 520, 520);
    drawStrip('fire', t + wx * .01, x, y0 - BLK, BLK, BLK, 12);
  }
  ctx.restore();
}
function fog(t) {
  const m = skyMix(t), g = ctx.createLinearGradient(0, GY - 380 + camUp(t), 0, GY + camUp(t) + 40); g.addColorStop(0, 'rgba(60,150,170,0)'); g.addColorStop(1, `rgba(60,150,170,${(.32 * (1 - m)).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, GY - 380 + camUp(t), W, 460);
}

// ------------------------------------------------------------------ models
function blockParts(k) { return [{ x0: -8, y0: -8, z0: -8, w: 16, h: 16, d: 16, u: 0, v: 0, img: DR[k] }]; }
function drawDried(cx, cy, T, k, roll, flash) { return drawBoxes(cx, cy, T, blockParts(k), { img: DR[k], yaw: -30, pitch: 12, roll: roll || 0, flash: flash || 0, outline: .45 }); }
const TENT_A = [[-12, -12, 9], [0, -12, 13], [12, -12, 10], [-12, 0, 14], [0, 0, 8], [12, 0, 12], [-12, 12, 11], [0, 12, 14], [12, 12, 9]];
const TENT_B = [[-5, -5, 7], [3, -3, 9], [-3, 4, 6], [5, 5, 8]];
function ghastParts(kind, t, harness) {
  const parts = [], adult = kind === 'adult', sz = adult ? 16 : 8, tl = adult ? TENT_A : TENT_B, img = adult ? IMG.happy : IMG.baby;
  parts.push({ x0: -sz, y0: -sz, z0: -sz, w: 2 * sz, h: 2 * sz, d: 2 * sz, u: 0, v: 0, img });
  tl.forEach(([x, z, len], i) => parts.push({ x0: x - (adult ? 2 : 1.5), y0: -sz - len, z0: z - (adult ? 2 : 1.5), w: adult ? 4 : 3, h: len, d: adult ? 4 : 3, u: 0, v: 0, img, region: adult ? [100, 40, 12, 20] : [20, 34, 8, 12],
    swingZ: { cx: x, cy: -sz, a: Math.sin(t * 2.1 + i * 1.7) * .13 }, swingX: { cy: -sz, cz: z, a: Math.cos(t * 1.7 + i) * .13 } }));
  if (adult && harness > 0) {                                     // leather harness belt + buckle
    const k = harness;
    parts.push({ x0: -17 * k, y0: 1, z0: -17 * k, w: 34 * k, h: 5, d: 34 * k, u: 0, v: 0, img: ROPE, region: [0, 0, 16, 16] });
    parts.push({ x0: -3, y0: 0, z0: 17 * k - .5, w: 6, h: 7, d: 1.5, u: 0, v: 0, img: ROPE, region: [6, 4, 4, 8] });
  }
  return parts;
}
// state of the baby / adult ghast (null before it hatches)
function gstate(t) {
  if (t < E.pop) return null;
  let kind = 'baby', cx, cy, sc, bob = Math.sin(t * 2.2) * 14;
  const a = ease.out(prog(t, E.pop, E.pop + .9));
  cx = lerp(BLOCK_X1, 640, a); cy = lerp(GY - 80, 1190, a) + bob * a; sc = lerp(.5, 1, ease.outBack(prog(t, E.pop, E.pop + .5)));
  if (t >= E.grow0) sc *= 1 + .3 * ease.inOut(prog(t, E.grow0, E.pop_mid));
  if (t >= E.pop_mid) {
    kind = 'adult'; const g = ease.inOut(prog(t, E.pop_mid, E.grow1));
    sc = lerp(.5, 1, g); cx = lerp(640, 700, g); cy = lerp(1130, HOVER_Y, g) + Math.sin(t * 1.6) * 12 * g;
  }
  let yaw = -30 + Math.sin(t * .8) * 4;
  if (t >= E.takeoff) {                                           // fly towards the sun and shrink into the distance
    const f = ease.inOut(prog(t, E.takeoff, E.takeoff + 3.4)), far = prog(t, E.takeoff + 1.2, TL.total - .3);
    cx = lerp(700, 760, f); cy = lerp(HOVER_Y, 640, f) + Math.sin(t * 1.6) * 14; sc *= 1 - .5 * far; yaw = lerp(-30, -62, f);
  }
  const T = kind === 'adult' ? T_AD : T_BABY;
  return { kind, cx, cy, sc, T, yaw, harness: kind === 'adult' ? ease.outBack(prog(t, E.harness, E.harness + .4)) : 0 };
}
function gproj(g, x, y, z) { const q = rot3([x * g.sc, y * g.sc, z * g.sc], 0, rad(g.yaw), rad(10)); return [g.cx + q[0] * g.T, g.cy - q[1] * g.T]; }
function drawGhast(t, g) {
  if (!g) return;
  drawBoxes(g.cx, g.cy, g.T, ghastParts(g.kind, t, g.harness), { img: g.kind === 'adult' ? IMG.happy : IMG.baby, yaw: g.yaw, pitch: 10, scale: g.sc, outline: .3 });
}

// ------------------------------------------------------------------ the stickman
const IDLE = { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
function hostX(t) {
  if (t < E.notice) return lerp(-160, 300, t / E.notice);
  if (t < E.approach) return 300;
  if (t < E.reach) return lerp(300, 440, ease.inOut(prog(t, E.approach, E.reach)));
  if (t < E.pick + .2) return 440;
  if (t < E.place - .1) return lerp(440, 600, ease.inOut(prog(t, E.pick + .2, E.place - .1)));
  return 600;
}
function hostLook(t) {
  const x = hostX(t), moving = Math.abs(hostX(t + .02) - hostX(t - .02)) > .05, w = Math.sin(t * 8);
  let pose = Object.assign({}, IDLE, { lean: 2 + Math.sin(t * 2) }), face = { eyes: 'dot', mouth: 'smile', look: 0 };
  if (moving) pose = { lean: 5, air: Math.abs(w) * 3, armF: [12 + w * 28, 18], armB: [-12 - w * 28, 18], legF: [w * 30, 0], legB: [-w * 30, 0] };
  const inw = (a, b) => t >= a && t < b;
  if (t < E.notice) { face = { eyes: 'dot', mouth: 'flat', look: 3 }; }
  else if (inw(E.notice, E.approach)) { face = { eyes: 'wide', mouth: 'o', look: 8 }; pose = Object.assign({}, IDLE, { lean: -4 }); }
  else if (inw(E.approach, E.reach)) { face = { eyes: 'wide', mouth: 'o', look: 8 }; }
  else if (inw(E.reach, E.kneel)) { face = { eyes: 'dot', mouth: 'o', look: 8 }; pose = Object.assign({}, IDLE, { lean: 4 }); }
  else if (inw(E.kneel, E.pick)) {                                     // crouch and pet it
    const pet = inw(E.pet, E.pick - .4) ? Math.sin((t - E.pet) * 9) * 12 : 0;
    pose = { lean: 26, air: 0, armF: [52 + pet, 14], armB: [20, 40], legF: [42, -85], legB: [-12, -55] }; face = { eyes: 'dot', mouth: 'smile', look: 8 };
  }
  else if (inw(E.pick, E.place)) { face = { eyes: 'dot', mouth: 'smile', look: 5 }; if (!moving) pose = { lean: 2, armF: [72, 62], armB: [44, 70], legF: [4, 0], legB: [-4, 0] }; else { pose.armF = [72, 62]; pose.armB = [44, 70]; } }
  else if (inw(E.place, E.pour)) { const k = ease.inOut(prog(t, E.place, E.place + .35)); pose = { lean: 8 * k, armF: [lerp(72, 98, k), lerp(62, 6, k)], armB: [lerp(44, 90, k), 10], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'dot', mouth: 'o', look: 6 }; }
  else if (inw(E.pour, E.hyd[0])) { const k = ease.inOut(prog(t, E.pour, E.pour + .4)); pose = { lean: 4, armF: [lerp(98, 82, k), lerp(6, 78, k)], armB: [-8, 14], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'dot', mouth: 'smile', look: 6 }; }
  else if (inw(E.hyd[0], E.shake0)) { pose = { lean: 3 + Math.sin(t * 2) * 1.5, armF: [-25, 20], armB: [-40, 24], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'flat', look: 7 }; }
  else if (inw(E.shake0, E.pop)) { pose = { lean: 8, armF: [130 + Math.sin(t * 25) * 6, 24], armB: [-60, 30], legF: [8, 0], legB: [-8, 0] }; face = { eyes: 'wide', mouth: 'o', look: 8 }; }
  else if (inw(E.pop, E.hello)) { const hop = Math.abs(Math.sin((t - E.pop) * 7)); pose = { lean: 0, air: hop * 16, armF: [165, 4], armB: [-165, -4], legF: [10, 0], legB: [-10, 0] }; face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  else if (inw(E.hello, E.grow0)) { pose = { lean: 2, armF: [158, 10 + Math.sin(t * 13) * 26], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  else if (inw(E.grow0, E.harness)) { pose = { lean: -6, armF: [25, 24], armB: [-25, 24], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'wide', mouth: 'o', look: 8 }; }
  else if (inw(E.harness, E.mount)) { const k = ease.out(prog(t, E.harness + .3, E.harness + .7)); pose = { lean: 2, armF: [lerp(10, 140, k), 10], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  return { x, pose, face, moving };
}
const SEAT = { lean: 0, armF: [30, 20], armB: [-20, 30], legF: [86, 6], legB: [76, 6] };
function drawHost(t, g) {
  const up = camUp(t);
  if (t >= E.mount) {                                                   // jump onto its back, then ride
    const top = gproj(g, 0, 16, 0), k = prog(t, E.mount, E.land);
    if (t < E.land) {
      const x = lerp(600, top[0], ease.inOut(k)), y = lerp(GY, top[1], k) - 380 * Math.sin(k * Math.PI);
      return whiteStick({ x, y, s: S, dir: 1, pose: { lean: 10, armF: [160, 10], armB: [-160, 10], legF: [50, 40], legB: [20, 40] }, face: { eyes: 'wide', mouth: 'big', look: 6 }, faceColor: '#111' });
    }
    const w = Math.sin(t * 6);
    const pose = Object.assign({}, SEAT, { armF: [30 + w * 3, 20], lean: 2 + Math.sin(t * 2) });
    const wave = t > E.takeoff + 3.2 ? 1 : 0;
    if (wave) pose.armB = [-150, 10 + Math.sin(t * 12) * 24];
    return whiteStick({ x: top[0] - 10, y: top[1] + 6, s: S, dir: 1, pose, face: { eyes: 'happy', mouth: 'big', look: 6 }, faceColor: '#111' });
  }
  const h = hostLook(t), carried = t >= E.pick && t < E.place, bucket = t >= E.place + .1 && t < E.hyd[0] + .5;
  const J = whiteStick({ x: h.x, y: GY, s: S, dir: 1, pose: h.pose, face: h.face, faceColor: '#111', item: ({ hand }) => {
    if (carried) { const k = ease.inOut(prog(t, E.pick, E.pick + .4)); const hx = lerp(BLOCK_X0, hand[0] + 10, k), hy = lerp(GY - BLK / 2, hand[1] - 6, k) - Math.sin(k * Math.PI) * 120; drawDried(hx, hy, 5, 0, 0, 0); }
    if (bucket) { const tilt = t > E.pour ? Math.min(1, (t - E.pour) / .35) * -.9 : 0; ctx.save(); ctx.translate(hand[0] + 6, hand[1]); ctx.rotate(tilt); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('bucket', 128), -4, -84, 110, 110); ctx.restore(); }
  } });
  void up; return J;
}
function poof(x, y, t0, t, seed, n = 18, R = 200, col = '#ffffff') {
  const age = t - t0; if (age < 0 || age > .9) return; const r = rng(seed);
  for (let i = 0; i < n; i++) { const a = r() * 6.28, d = (.3 + r() * .7) * R * ease.out(prog(age, 0, .6)), s = 18 + r() * 26 * (1 - age); ctx.globalAlpha = (1 - age / .9) * .9; ctx.fillStyle = r() < .5 ? col : '#d9eef5'; ctx.fillRect(x + Math.cos(a) * d - s / 2, y + Math.sin(a) * d - s / 2, s, s); }
  ctx.globalAlpha = 1;
}
function hearts(t, g) {
  if (!g || t < E.pop + .4 || t > E.grow1 + .4) return; const rh = rng(3); ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < 9; i++) { const age = t - E.pop - .4 - i * .3; if (age < 0) continue; const f = (age % 1.8) / 1.8, hx = g.cx - 260 + rh() * 520 + Math.sin(age * 4 + i) * 18, hy = g.cy + 180 - f * 440; ctx.globalAlpha = Math.sin(f * Math.PI); ctx.drawImage(HS, hx, hy, 64, 56); }
  ctx.restore();
}

// ------------------------------------------------------------------ comment card and credit
function commentCard(t) {
  const a = E.card0, b = E.card1; if (t < a || t > b + .4) return;
  const k = ease.outBack(prog(t, a, a + .4)) * (1 - ease.in(prog(t, b, b + .35)));
  ctx.save(); ctx.translate(540, 275); ctx.scale(k, k); ctx.globalAlpha = clamp(k * 1.5);
  ctx.fillStyle = '#212121'; roundRect(-440, -62, 880, 124, 26); ctx.fill(); ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#6a3fb5'; ctx.beginPath(); ctx.arc(-380, 0, 36, 0, 7); ctx.fill(); text('G', -380, 3, { size: 44, color: '#fff' });
  text('@GardoGang', -320, -22, { size: 34, align: 'left', color: '#fff' });
  text('hello make him save a happy gast', -320, 26, { size: 40, align: 'left', color: '#f1f1f1', weight: '600' });
  ctx.restore();
}
function credit(t) {
  const a = ease.out(prog(t, .6, 1.4)); if (a <= 0) return;
  mcText('thanks GardoGang', 540, 1560, { k: 3.6, color: '#ffffff', outline: true, alpha: .85 * a });
}

// ------------------------------------------------------------------ frame
function draw(t) {
  prep();
  const g = gstate(t), cx = camX(t), up = camUp(t), shk = shakeOf(t, [[E.pop, 8, 8], [E.land, 6, 9]]);
  ctx.save(); ctx.translate(shk[0], shk[1]);
  sky(t); silhouettes(t); cliffs(t); ground(t); drawPool(t); props(t);
  // the dried ghast block (until it hatches)
  if (t < E.pop) {
    const wx = t < E.pick ? BLOCK_X0 : BLOCK_X1;
    if (t < E.pick) { const bx = wx - cx, by = GY - BLK / 2 + up; const seen = prog(t, E.notice - .2, E.notice + .1); if (seen > 0 || t < E.notice) drawDried(bx, by, T_BLOCK, 0, 0, 0); }
    else if (t >= E.place) {
      const k = ease.in(prog(t, E.place, E.place + .35)), st = stage(t);
      const flash = E.hyd.some(h => t >= h && t < h + .25) ? .5 * (1 - (t - Math.max(...E.hyd.filter(h => t >= h))) / .25) : 0;
      const shake = t >= E.shake0 ? Math.sin(t * 55) * .09 * prog(t, E.shake0, E.pop) : 0, jitter = t >= E.shake0 ? Math.sin(t * 61) * 5 * prog(t, E.shake0, E.pop) : 0;
      const hx = BLOCK_X1 - cx + jitter, hy = lerp(GY - 300, GY - BLK / 2, k) + up;
      drawDried(hx, hy, T_BLOCK, st, shake, Math.max(0, flash) + (t >= E.shake0 ? .25 * (Math.floor(t * 12) % 2) * prog(t, E.shake0, E.pop) : 0));
      if (st > 0 && t > E.hyd[1]) sparkles(hx, hy - 40, t, 5, 5, 90, '#9fd3ff');
    }
  }
  // ghast (baby / adult) and the stickman
  if (g) { ctx.save(); drawGhast(t, g); ctx.restore(); }
  const J = drawHost(t, g);
  hearts(t, g);
  if (t >= E.pop && t < E.pop + .9) poof(BLOCK_X1 - cx, GY - 80 + up, E.pop, t, 3, 26, 300);
  if (t >= E.pop_mid && t < E.pop_mid + .9 && g) poof(g.cx, g.cy, E.pop_mid, t, 4, 22, 260);
  if (t >= E.land && t < E.land + .7 && g) poof(J.hip[0] + 20, J.hip[1] + 30, E.land, t, 6, 10, 90);
  if (t >= E.hello && t < E.takeoff && g) sparkles(g.cx, g.cy - 120, t, 7, 6, 160, '#fff4a8');
  fog(t);
  ctx.restore();
  // vignette
  const m = skyMix(t), vg = ctx.createRadialGradient(540, 960, 520, 540, 960, 1350); vg.addColorStop(0, 'rgba(0,10,20,0)'); vg.addColorStop(1, `rgba(0,10,20,${(.5 * (1 - m * .5)).toFixed(3)})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // silhouette tint for the final flight into the sun
  if (t >= E.takeoff + 1.2 && g) { const a = .75 * ease.inOut(prog(t, E.takeoff + 1.5, TL.total - .6)); ctx.save(); ctx.globalAlpha = a * 0; ctx.restore(); void a; }
  // bubbles / marks
  const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  const p = (id, i, s) => C[id].pauses[i][s], sp = (id, s) => C[id].speech[s];
  if (t < E.mount + .5 || t < E.takeoff + 1) {
    bub(sp('k1', 0) - .02, p('k1', 0, 0) + .1, ['Soul Sand Valley.']); bub(p('k1', 0, 1), p('k1', 1, 0) + .1, ['Nothing here but sand,']); bub(p('k1', 1, 1), sp('k1', 1) + .2, ['and silence.']);
    bub(sp('k2', 0) - .02, p('k2', 0, 0) + .1, ['Wait.']); bub(p('k2', 0, 1), sp('k2', 1) + .3, ['What is that?']);
    bub(sp('k3', 0) - .02, p('k3', 0, 0) + .1, ['A dried ghast.']); bub(p('k3', 0, 1), p('k3', 1, 0) + .1, ['Poor little guy.']); bub(p('k3', 1, 1), sp('k3', 1) + .3, ['Come with me.']);
    bub(sp('k4', 0) - .02, p('k4', 0, 0) + .1, ['Water.']); bub(p('k4', 0, 1), sp('k4', 1) + .4, ['Please work.']);
    bub(sp('k5', 0) - .02, sp('k5', 1) + .4, ["It's hatching!"]); bub(sp('k6', 0) - .02, sp('k6', 1) + .5, ['Hello, little one.']);
    bub(sp('k7', 0) - .02, sp('k7', 1) + .5, ['Look at you grow!']); bub(sp('k8', 0) - .02, sp('k8', 1) + .6, ['Ready for a ride?']);
  }
  if (t >= sp('k9', 0) - .02 && t < sp('k9', 1) + .4 && J) bub(sp('k9', 0) - .02, p('k9', 0, 0) + .15, ['Thanks, GardoGang!']);
  if (t >= E.notice && t < E.notice + .7) { const k = ease.outBack(prog(t, E.notice, E.notice + .2)); mcText('!', J.hd[0] + 10, J.headTop - 50, { k: 14 * k, color: '#ffd84a', outline: true }); }
  if (t >= E.hyd[0] + .1 && t < E.hyd[3] + .5) {                                 // "LATER..." with a little sun / moon on an arc
    const a = prog(t, E.hyd[0] + .1, E.hyd[0] + .4) * (1 - prog(t, E.hyd[3], E.hyd[3] + .5));
    const u = prog(t, E.hyd[0], E.hyd[3] + .2); ctx.save(); ctx.globalAlpha = a;
    mcText('LATER...', 540, 420, { k: 9, color: '#ffffff', outline: true });
    const sx = lerp(260, 820, u), sy = 560 - Math.sin(u * Math.PI) * 90; ctx.fillStyle = u < .5 ? '#ffd84a' : '#cfd8ff'; ctx.fillRect(sx - 26, sy - 26, 52, 52); ctx.restore();
  }
  commentCard(t); credit(t);
  followButton(t, E.follow, 1130, 'FOLLOW FOR MORE!');
}
