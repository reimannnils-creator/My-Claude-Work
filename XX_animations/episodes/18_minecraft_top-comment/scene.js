// Episode 18 - "I'm new at YouTube and I don't know what to do, so I animated what the top comment says!"
// Room (host stickman, top comment) -> block-dissolve -> sunset field: stickman vs. 3D creeper with a 3D wooden
// sword, knockback, far-away explosion, sunglasses -> block-dissolve -> room (subscriber counter, call for the next comment).
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const A0 = E.anim0, A1 = E.anim1;
const BS = 170, WALL_B = 1560, FY = 1640, S1 = 1.55, HX = 380;       // room: wall bottom, feet line, scale, host x
const AGY = 1400, S2 = 1.7, HIT_X = 290, CREEPER_X = 770;           // sunset field
const LAUNCH = E.hit + .1;
const HILL = [880, 1030];                                              // where the creeper lands (far plateau)
const QUOTE = ['Make him fight a creeper', 'with only a wooden sword.'];

// ------------------------------------------------------------------ small pixel sprites
const SPR = {};
function sprites() {
  if (SPR.bulb) return;
  SPR.bulb = makeSprite(['..yyyyy..', '.yyYYYyy.', 'yyYYYYYyy', 'yyYYYYYyy', 'yyYYYYYyy', '.yyYYYyy.', '..yyyyy..', '...ggg...', '...ggg...', '...ddd...'],
    { y: '#ffd84a', Y: '#fff4a8', g: '#a8a8a8', d: '#5a5a5a' });
  SPR.heart = makeSprite(['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#ff3b30' });
  SPR.thumb = makeSprite(['....ww...', '...www...', '...www...', 'wwwwwwww.', 'wwwwwwwww', 'wwwwwwwww', 'wwwwwwwww', '.wwwwwww.'], { w: '#e8e8e8' });
  SPR.thumbY = makeSprite(['....ww...', '...www...', '...www...', 'wwwwwwww.', 'wwwwwwwww', 'wwwwwwwww', 'wwwwwwwww', '.wwwwwww.'], { w: '#ffd84a' });
  SPR.play = makeSprite(['rr......', 'rrrr....', 'rrrrrr..', 'rrrrrrrr', 'rrrrrr..', 'rrrr....', 'rr......'], { r: '#ff3b30' });
}

// ------------------------------------------------------------------ static layers
let ROOM = null, SKY = null, GROUND = null;
function logTile(g, x, y, s, horizontal) {
  g.save(); g.imageSmoothingEnabled = false;
  if (horizontal) { g.translate(x + s / 2, y + s / 2); g.rotate(Math.PI / 2); g.drawImage(tex('log', s), -s / 2, -s / 2); } else g.drawImage(tex('log', s), x, y);
  g.restore();
}
function shadeRect(g, x, y, w, h, a) { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(x, y, w, h); }
function buildRoom() {
  const c = canvasOf(W, H), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  for (let y = 0; y < WALL_B; y += BS) for (let x = 0; x < W; x += BS) {          // spruce wall, each row a touch darker than the one above
    g.drawImage(tex('spruce', BS), x, y);
    shadeRect(g, x, y, BS, BS, .10 + .05 * ((x / BS + y / BS) % 2));
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, y, BS, 3); shadeRect(g, x, y + BS - 4, BS, 4, .25);
  }
  for (let y = WALL_B; y < H; y += BS) for (let x = 0; x < W; x += BS) {          // plank floor
    g.drawImage(tex('planks', BS), x - ((y / BS) % 2) * 85, y); g.drawImage(tex('planks', BS), x - ((y / BS) % 2) * 85 + BS, y);
    shadeRect(g, x, y, BS, BS, .12); shadeRect(g, x, y, BS, 3, .35);
  }
  const fl = g.createLinearGradient(0, WALL_B, 0, H); fl.addColorStop(0, 'rgba(0,0,0,.05)'); fl.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = fl; g.fillRect(0, WALL_B, W, H - WALL_B);
  shadeRect(g, 0, WALL_B, W, 10, .55);
  for (let x = 0; x < W; x += BS) logTile(g, x, 0, BS, true);                      // ceiling beam
  shadeRect(g, 0, BS, W, 14, .45);
  for (const px of [0, W - BS]) for (let y = BS; y < WALL_B; y += BS) { logTile(g, px, y, BS, false); shadeRect(g, px, y, BS, BS, .22); }
  // window with a sky view
  const wx = 690, wy = 700, ww = 300, wh = 300;
  const sg = g.createLinearGradient(0, wy, 0, wy + wh); sg.addColorStop(0, '#5aa8ff'); sg.addColorStop(1, '#d6efff'); g.fillStyle = sg; g.fillRect(wx, wy, ww, wh);
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(wx + 40, wy + 70, 110, 38); g.fillRect(wx + 70, wy + 44, 70, 30); g.fillRect(wx + 170, wy + 150, 90, 30);
  g.fillStyle = '#5fae3c'; g.fillRect(wx, wy + wh - 54, ww, 54); g.fillStyle = '#7a5230'; g.fillRect(wx, wy + wh - 18, ww, 18);
  g.fillStyle = '#3a2412'; g.fillRect(wx - 18, wy - 18, ww + 36, 18); g.fillRect(wx - 18, wy + wh, ww + 36, 18); g.fillRect(wx - 18, wy - 18, 18, wh + 36); g.fillRect(wx + ww, wy - 18, 18, wh + 36);
  g.fillRect(wx + ww / 2 - 6, wy, 12, wh); g.fillRect(wx, wy + wh / 2 - 6, ww, 12);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(wx, wy, ww, wh / 2); // glass sheen
  // crafting table with a laptop
  g.drawImage(tex('craft', BS), 810, WALL_B - BS + 4);
  shadeRect(g, 810, WALL_B - BS + 4, BS, BS, .12); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4; g.strokeRect(810, WALL_B - BS + 4, BS, BS);
  g.fillStyle = '#2b2b2b'; g.fillRect(826, WALL_B - BS - 8, 140, 12);
  g.fillStyle = '#111'; g.fillRect(836, WALL_B - BS - 100, 120, 94); g.fillStyle = '#1f2a44'; g.fillRect(842, WALL_B - BS - 94, 108, 82);
  g.drawImage(SPR.play, 872, WALL_B - BS - 74, 40, 40);
  // soft ambient: dark corners
  const vg = g.createRadialGradient(W / 2, 900, 420, W / 2, 900, 1250); vg.addColorStop(0, 'rgba(25,8,0,0)'); vg.addColorStop(1, 'rgba(25,8,0,.6)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return c;
}
function roomLayer(t) {
  ctx.drawImage(ROOM, 0, 0);
  const fl = .86 + .08 * Math.sin(t * 9.1) + .06 * Math.sin(t * 23.3 + 1);        // torch on the wall
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const gl = ctx.createRadialGradient(215, 1060, 10, 215, 1060, 560); gl.addColorStop(0, `rgba(255,170,60,${(.42 * fl).toFixed(3)})`); gl.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = gl; ctx.fillRect(0, 500, 760, 1100); ctx.restore();
  ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('torch', 240), 95, 940);
  // shadow of the host
}

function buildSky() {
  const c = canvasOf(W, H), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const gr = g.createLinearGradient(0, 0, 0, 1080); [[0, '#1b0f4a'], [.3, '#4a1d7a'], [.55, '#b53f8f'], [.78, '#ff7a45'], [1, '#ffd37a']].forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, W, 1100);
  const r = rng(5); g.fillStyle = '#fff';
  for (let i = 0; i < 46; i++) { g.globalAlpha = .25 + r() * .6; const s = r() < .2 ? 6 : 3; g.fillRect(r() * W, r() * 560, s, s); }
  g.globalAlpha = 1;
  const sg = g.createRadialGradient(540, 1030, 20, 540, 1030, 760); sg.addColorStop(0, 'rgba(255,230,150,.95)'); sg.addColorStop(.25, 'rgba(255,170,70,.55)'); sg.addColorStop(1, 'rgba(255,120,60,0)');
  g.fillStyle = sg; g.fillRect(0, 280, W, 900);
  const sunG = g.createLinearGradient(0, 880, 0, 1180); sunG.addColorStop(0, '#fff6c4'); sunG.addColorStop(1, '#ffb347'); g.fillStyle = sunG; g.fillRect(380, 880, 320, 320);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(380, 880, 320, 14); g.fillRect(380, 880, 14, 320);
  // far hills (a flat plateau at HILL for the explosion), then mid hills with little trees
  const hills = (base, amp, col, seed, flat) => {
    const rr = rng(seed); g.fillStyle = col;
    for (let x = -30; x < W + 60; x += 60) {
      let top = base - Math.floor(rr() * amp) * 60 - 30; if (flat && x >= flat[0] && x < flat[1]) top = flat[2];
      g.fillRect(x, top, 60, H - top);
    }
  };
  hills(1100, 3, '#5b2a70', 3, [780, 960, HILL[1]]);
  hills(1200, 2, '#341a4a', 8);
  const tr = rng(21);
  for (let i = 0; i < 6; i++) {
    const x = 40 + i * 190 + Math.floor(tr() * 4) * 12, by = 1230, h = 120 + Math.floor(tr() * 3) * 40;
    g.fillStyle = '#21102f'; g.fillRect(x + 22, by - h, 16, h);
    g.fillStyle = '#2a1640'; g.fillRect(x - 18, by - h - 54, 96, 56); g.fillRect(x - 2, by - h - 90, 64, 40);
  }
  return c;
}
function buildGround() {
  const c = canvasOf(W, H), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const grass = canvasOf(16, 16); grass.getContext('2d').drawImage(tint(IMG.gtop, '#79C05A'), 0, 0);
  const T = 120;
  for (let y = AGY; y < H; y += T) for (let x = 0; x < W; x += T) {
    g.drawImage(y === AGY ? tex('grass', T, grass) : tex('dirt', T), x, y);
    shadeRect(g, x, y, T, T, y === AGY ? 0 : .28); shadeRect(g, x, y, T, 3, .2);
  }
  const wm = g.createLinearGradient(0, AGY, 0, H); wm.addColorStop(0, 'rgba(255,140,60,.14)'); wm.addColorStop(1, 'rgba(20,0,30,.5)'); g.fillStyle = wm; g.fillRect(0, AGY, W, H - AGY);
  return c;
}

// ------------------------------------------------------------------ 3D helpers (box models + voxel-extruded item)
function rot3(p, roll, yaw, pitch) {
  let [x, y, z] = p, c = Math.cos(roll), s = Math.sin(roll); [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(yaw); s = Math.sin(yaw); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(pitch); s = Math.sin(pitch); [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
}
const FACES = [
  [[0, 0, 1], [[-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]]], [[0, 0, -1], [[-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5], [.5, -.5, -.5]]],
  [[1, 0, 0], [[.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5], [.5, -.5, .5]]], [[-1, 0, 0], [[-.5, -.5, -.5], [-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5]]],
  [[0, 1, 0], [[-.5, .5, -.5], [-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5]]], [[0, -1, 0], [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5]]],
];
const _sw = {};
function swordCanvas(angDeg, len) {             // wooden sword as a stack of voxels; blade direction = angDeg (0 = right, 90 = up)
  const key = Math.round(angDeg / 3) * 3 + '|' + len; if (_sw[key]) return _sw[key];
  const ang = Math.round(angDeg / 3) * 3, u = len / 17.7, roll = rad(45 - ang), yaw = rad(-30), pitch = rad(-12), zt = 2.4;
  const t = canvasOf(16, 16), tg = t.getContext('2d'); tg.drawImage(IMG.wsword, 0, 0); const d = tg.getImageData(0, 0, 16, 16).data;
  const solid = (c, r) => c >= 0 && c < 16 && r >= 0 && r < 16 && d[(r * 16 + c) * 4 + 3] > 40;
  const L = [-.45, -.65, .6], ln = Math.hypot(...L); L.forEach((v, i) => L[i] = v / ln);
  const faces = [];
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
    if (!solid(c, r)) continue;
    const col = [d[(r * 16 + c) * 4], d[(r * 16 + c) * 4 + 1], d[(r * 16 + c) * 4 + 2]];
    for (const [n, cs] of FACES) {
      if (n[2] === 0 && solid(c + n[0], r + n[1])) continue;
      const rn = rot3(n, roll, yaw, pitch); if (rn[2] <= .02) continue;
      const ctr = rot3([c - 2, r - 13, 0], roll, yaw, pitch);
      const shade = Math.min(1.12, .66 + .62 * Math.max(0, rn[0] * L[0] + rn[1] * L[1] + rn[2] * L[2]));
      faces.push({ z: ctr[2] + rn[2] * .1, col, shade, pts: cs.map(q => rot3([(c - 2) + q[0], (r - 13) + q[1], q[2] * zt], roll, yaw, pitch)) });
    }
  }
  faces.sort((a, b) => a.z - b.z);
  const Sz = Math.ceil(len * 2.4), cv2 = canvasOf(Sz, Sz), g = cv2.getContext('2d'), o = Sz / 2; g.lineJoin = 'round';
  for (const f of faces) {
    const col = `rgb(${Math.min(255, f.col[0] * f.shade) | 0},${Math.min(255, f.col[1] * f.shade) | 0},${Math.min(255, f.col[2] * f.shade) | 0})`;
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath();
    f.pts.forEach((p, i) => i ? g.lineTo(o + p[0] * u, o + p[1] * u) : g.moveTo(o + p[0] * u, o + p[1] * u)); g.closePath(); g.fill(); g.stroke();
  }
  return (_sw[key] = { cv: cv2, o, out: silhouette(cv2, '#000') });
}
function drawSword(hand, angDeg, len, alpha = 1) {
  const m = swordCanvas(angDeg, len);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(hand[0], hand[1]); ctx.translate(-m.o, -m.o);
  for (let a = 0; a < 14; a++) ctx.drawImage(m.out, Math.cos(a / 14 * 6.283) * 5, Math.sin(a / 14 * 6.283) * 5);
  ctx.drawImage(m.cv, 0, 0); ctx.restore();
}
const swordAngle = (h, d) => Math.atan2(-Math.cos(rad(h)), Math.sin(rad(h)) * d) * 180 / Math.PI;   // arm direction -> screen angle of the blade

// creeper: model units are texels (1 block = 16), y up, front = +z.  Box face = origin, U (across, to the viewer's right), V (down), texture rect.
function boxFaces(x0, y0, z0, w, h, d, u, v) {
  return [
    { O: [x0, y0 + h, z0 + d], U: [w, 0, 0], V: [0, -h, 0], r: [u + d, v + d, w, h], sh: .10 },
    { O: [x0 + w, y0 + h, z0], U: [-w, 0, 0], V: [0, -h, 0], r: [u + 2 * d + w, v + d, w, h], sh: .32 },
    { O: [x0, y0 + h, z0], U: [0, 0, d], V: [0, -h, 0], r: [u, v + d, d, h], sh: .22 },
    { O: [x0 + w, y0 + h, z0 + d], U: [0, 0, -d], V: [0, -h, 0], r: [u + d + w, v + d, d, h], sh: .22 },
    { O: [x0, y0 + h, z0], U: [w, 0, 0], V: [0, 0, d], r: [u + d, v, w, d], sh: 0 },
  ];
}
const CREEPER_PARTS = [   // [x0,y0,z0, w,h,d, u,v, legSwingSign|null, pivotZ]
  [-4, 0, 2, 4, 6, 4, 0, 16, 1, 4], [0, 0, 2, 4, 6, 4, 0, 16, -1, 4], [-4, 0, -6, 4, 6, 4, 0, 16, -1, -4], [0, 0, -6, 4, 6, 4, 0, 16, 1, -4],
  [-4, 6, -2, 8, 12, 4, 16, 16, null, 0], [-4, 18, -4, 8, 8, 8, 0, 0, null, 0],
];
function drawCreeper(ox, oy, T, o) {      // (ox,oy) = screen position of model point (0, cm, 0)
  const yaw = rad(o.yaw ?? -55), pitch = rad(o.pitch ?? 14), k = o.scale ?? 1, cm = o.cm ?? 0, sw = rad(o.swing ?? 0);
  const faces = [];
  for (const [x0, y0, z0, w, h, d, u, v, sign, pz] of CREEPER_PARTS) {
    const swing = sign ? sw * sign : 0, cs = Math.cos(swing), sn = Math.sin(swing);
    const tf = p => {
      let [x, y, z] = p;
      if (sign) { const yy = y - 6, zz = z - pz; y = 6 + yy * cs - zz * sn; z = pz + yy * sn + zz * cs; }
      return rot3([x * k, y * k, z * k], 0, yaw, pitch);
    };
    for (const f of boxFaces(x0, y0, z0, w, h, d, u, v)) {
      const P = tf(f.O), PU = tf(f.O.map((q, i) => q + f.U[i])), PV = tf(f.O.map((q, i) => q + f.V[i]));
      const U = PU.map((q, i) => q - P[i]), V = PV.map((q, i) => q - P[i]);
      const nz = U[0] * V[1] - U[1] * V[0];        // 2D orientation of the projected texture rectangle (y up here): >0 = mirrored, <0 = seen from outside
      if (nz > 0) continue;
      faces.push({ P, U, V, f, z: P[2] + (U[2] + V[2]) / 2 });
    }
  }
  faces.sort((a, b) => a.z - b.z);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.lineJoin = 'round';
  for (const { P, U, V, f } of faces) {
    const [sx, sy, sw_, sh_] = f.r, X = p => ox + p[0] * T, Y = p => oy - (p[1] - cm * k) * T;
    const px = X(P), py = Y(P), ux = U[0] * T, uy = -U[1] * T, vx = V[0] * T, vy = -V[1] * T;
    ctx.save(); ctx.transform(ux / sw_, uy / sw_, vx / sh_, vy / sh_, px, py);
    ctx.drawImage(IMG.creeper, sx, sy, sw_, sh_, 0, 0, sw_, sh_);
    if (f.sh) { ctx.fillStyle = `rgba(20,0,40,${f.sh})`; ctx.fillRect(0, 0, sw_, sh_); }
    if (o.flash) { ctx.fillStyle = `rgba(255,255,255,${o.flash})`; ctx.fillRect(0, 0, sw_, sh_); }
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + ux, py + uy); ctx.lineTo(px + ux + vx, py + uy + vy); ctx.lineTo(px + vx, py + vy); ctx.closePath();
    ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2, T * .34); ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ host
const IDLE = { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
function hostLook(t) {
  let pose = IDLE, face = { eyes: 'dot', mouth: 'smile', look: 0 }, air = 0, x = HX, extra = null;
  const w = (a, b) => t >= a && t < b;
  const sway = Math.sin(t * 2.2) * 1.2;
  if (t < A0) {
    pose = Object.assign({}, IDLE, { lean: 2 + sway });
    if (w(.3, .8)) { pose = Object.assign({}, IDLE, { armF: [160, 10 + Math.sin(t * 14) * 28] }); face = { eyes: 'happy', mouth: 'big', look: 0 }; }       // "Hey!"
    else if (w(1.35, 2.55)) { pose = { lean: 3, armF: [60, 70], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; }                                       // "I'm new at YouTube"
    else if (w(2.9, 4.7)) {                                                                                                                              // "...I don't know what to do"
      const kk = ease.out(prog(t, 2.9, 3.2));
      pose = { lean: -1 + Math.sin(t * 3) * 2, armF: [lerp(10, 105, kk), lerp(12, 40, kk)], armB: [lerp(-10, -105, kk), lerp(12, 40, kk)], legF: [4, 0], legB: [-4, 0] };
      face = { eyes: 'wide', mouth: 'o', look: Math.sin(t * 2.4) * 5 };
    } else if (w(4.85, 6.6)) {                                                                                                                           // the idea
      const kk = ease.outBack(prog(t, E.bulb, E.bulb + .3));
      pose = { lean: 1, air: Math.max(0, Math.sin((t - E.bulb) * 9)) * 6 * (1 - prog(t, E.bulb, E.bulb + .7)), armF: [lerp(10, 165, kk), 6], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
      face = { eyes: 'happy', mouth: 'big', look: 0 };
    } else if (w(6.6, 8.3)) { pose = { lean: 0, armF: [152, 4], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'o', look: 6 }; }   // looks at the comment
    else if (w(8.3, 9.9)) { pose = { lean: -1, armF: [148, 6], armB: [-12, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'flat', look: 7 }; }
    else if (t >= 9.9) {                                                                                                                                 // "Okay!"
      const bob = Math.abs(Math.sin((t - 9.9) * 8));
      pose = { lean: 3, air: bob * 5, armF: [150, 70], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 0 };
    }
  } else if (t >= A1) {
    const r = t - A1;
    pose = Object.assign({}, IDLE, { lean: sway });
    if (w(A1, A1 + 1.0)) { pose = { lean: -2, armF: [140, 112], armB: [-140, -112], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }   // hands on head: "Wait..."
    else if (w(A1 + 1.0, E.sub - .05)) { pose = { lean: -1, armF: [60, 100], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'wide', mouth: 'o', look: 5 }; }
    else if (w(E.sub - .05, E.typing0 - .2)) {                                                                                                           // 1 subscriber!
      const a = t - E.sub;
      pose = { lean: 0, air: 36 * Math.max(0, Math.sin(clamp(a / .55) * Math.PI)), armF: [165, 6], armB: [-165, -6], legF: [-8, 16], legB: [10, 16] }; face = { eyes: 'happy', mouth: 'big', look: 0 };
    } else if (t >= E.typing0 - .2) { pose = { lean: 2, air: 0, armF: [150, 8 + Math.sin(t * 5) * 4], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: t < E.follow ? 'smile' : 'big', look: 6 }; }
    if (t >= E.follow) { pose = { lean: 2, air: Math.abs(Math.sin((t - E.follow) * 6)) * 6, armF: [150, 8], armB: [-165, -6], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 0 }; }
    void r;
  }
  pose = Object.assign({}, pose, { air: (pose.air || 0) + air });
  return { pose, face, x };
}
function qmark(x, y, t, seed) {
  const a = (t * .9 + seed) % 1, yy = y - a * 70, al = Math.sin(a * Math.PI);
  mcText('?', x + Math.sin(a * 6 + seed) * 8, yy, { k: 11, color: '#ffd84a', alpha: al, outline: true });
}

// ------------------------------------------------------------------ comment card
function commentCard(t, mode) {
  const x = 90, w = 900;
  if (mode === 'quote') {
    const a = E.card_in, b = E.card_out;
    if (t < a || t > b + .45) return;
    const kin = ease.outBack(prog(t, a, a + .4)), kout = ease.in(prog(t, b, b + .4));
    const y = 215, h = 380;
    ctx.save(); ctx.translate(540, y + h / 2); ctx.scale(kin * (1 - kout * .5), kin * (1 - kout * .5)); ctx.rotate(-kout * .25 + (1 - kin) * .35); ctx.globalAlpha = 1 - kout; ctx.translate(-540, -(y + h / 2));
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12; ctx.fillStyle = '#212121'; roundRect(x, y, w, h, 28); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
    // avatar: creeper face in a circle
    ctx.save(); ctx.beginPath(); ctx.arc(x + 90, y + 88, 52, 0, 7); ctx.clip(); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.creeper, 8, 8, 8, 8, x + 38, y + 36, 104, 104); ctx.restore();
    ctx.strokeStyle = '#7CFF6B'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x + 90, y + 88, 54, 0, 7); ctx.stroke();
    text('@CreeperSlayer_99', x + 170, y + 68, { size: 40, align: 'left', color: '#fff' });
    text('1 minute ago', x + 170, y + 116, { size: 30, align: 'left', color: '#aaaaaa', weight: '600' });
    // karaoke: the words that are being read turn yellow
    const words = QUOTE.map(l => l.split(' ')), total = words.flat().length, p = prog(t, E.read0, E.read1), shown = Math.floor(p * total + .999);
    let idx = 0;
    QUOTE.forEach((line, li) => {
      let cx = x + 48; const cy = y + 200 + li * 64;
      for (const wd of line.split(' ')) {
        const on = idx < shown; text(wd, cx, cy, { size: 50, align: 'left', color: on ? '#ffd84a' : '#f1f1f1', weight: '600' });
        cx += measure(wd + ' ', 50, '600'); idx++;
      }
    });
    drawPixels(SPR.thumbY, x + 48, y + 308, 54, 48); text('1', x + 124, y + 334, { size: 36, align: 'left', color: '#ffd84a' });
    ctx.save(); ctx.translate(x + 238, y + 332); ctx.scale(1, -1); drawPixels(SPR.thumb, -27, -24, 54, 48, .85); ctx.restore();
    text('Reply', x + 312, y + 334, { size: 34, align: 'left', color: '#d0d0d0', weight: '600' });
    if (t < a + 1.6) { ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(x + w - 30, y + 14, 30 * ease.outBack(prog(t, a + .2, a + .5)), 0, 7); ctx.fill(); text('1', x + w - 30, y + 15, { size: 34, color: '#fff' }); }
    ctx.restore();
  } else {          // empty comment box for the next idea
    const a = E.typing0 - .35;
    if (t < a) return;
    const kin = ease.outBack(prog(t, a, a + .4)), y = 215, h = 300;
    ctx.save(); ctx.translate(540, y + h / 2); ctx.scale(kin, kin); ctx.translate(-540, -(y + h / 2));
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12; ctx.fillStyle = '#212121'; roundRect(x, y, w, h, 28); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 90, y + 92, 52, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.fillRect(x + 66, y + 80, 10, 10); ctx.fillRect(x + 104, y + 80, 10, 10); ctx.fillRect(x + 72, y + 108, 36, 8);
    const full = 'Make him tame a ghast', n = Math.floor(full.length * ease.out(prog(t, E.typing0, E.typing0 + 2.0)));
    const typed = full.slice(0, n), cur = Math.floor(t * 2.4) % 2 === 0 || n < full.length;
    text(typed.length ? typed : 'Add a comment...', x + 170, y + 100, { size: 42, align: 'left', color: typed.length ? '#f1f1f1' : '#8a8a8a', weight: '600' });
    if (cur) { ctx.fillStyle = '#fff'; ctx.fillRect(x + 170 + (typed.length ? measure(typed, 42, '600') : 0) + 4, y + 70, 4, 60); }
    ctx.strokeStyle = '#6a6a6a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 170, y + 150); ctx.lineTo(x + w - 40, y + 150); ctx.stroke();
    ctx.fillStyle = '#3ea6ff'; roundRect(x + w - 250, y + h - 96, 210, 66, 33); ctx.fill(); text('Comment', x + w - 145, y + h - 62, { size: 34, color: '#0b1a2b' });
    ctx.restore();
  }
}
function subCounter(t) {
  const age = t - E.sub, one = t >= E.sub;
  const k = one ? 1 + .45 * Math.exp(-age * 5) * Math.abs(Math.cos(age * 9)) : 1;
  ctx.save(); ctx.translate(540, 112); ctx.scale(k, k);
  ctx.fillStyle = 'rgba(16,0,16,.78)'; ctx.fillRect(-370, -52, 740, 104);
  ctx.strokeStyle = one && age < 1.2 ? '#ffd84a' : '#3a1a82'; ctx.lineWidth = 8; ctx.strokeRect(-366, -48, 732, 96);
  mcText('SUBSCRIBERS: ' + (one ? '1' : '0'), 0, 0, { k: 8, color: one ? '#ffd84a' : '#ffffff' });
  ctx.restore();
  if (one && age < 1.6) { mcText('+1', 540 + 250, 112 - 40 - age * 90, { k: 8, color: '#7CFF6B', alpha: 1 - prog(age, .9, 1.6), outline: true }); sparkles(540, 112, age + 3, 11, 10, 360, '#ffd84a'); }
}

// ------------------------------------------------------------------ block dissolve between scenes
function dissolve(t) {
  let k = 0;
  if (t > A0 - .7 && t < A0 + .6) k = t < A0 ? prog(t, A0 - .7, A0) : 1 - prog(t, A0, A0 + .55);
  else if (t > A1 - .6 && t < A1 + .6) k = t < A1 ? prog(t, A1 - .6, A1) : 1 - prog(t, A1, A1 + .55);
  if (k <= 0) return;
  const r = rng(9), S = 90;
  for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) {
    const thr = r(), pick = r(), a = clamp((k - thr * .6) / .4); if (a <= 0) continue;
    ctx.fillStyle = pick < .35 ? '#0f4d12' : pick < .6 ? '#1c7a1f' : '#06210a'; ctx.globalAlpha = a; ctx.fillRect(x, y, S + 1, S + 1);
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ sunset field
function clouds(t) {
  ctx.fillStyle = 'rgba(255,170,140,.55)';
  [[60, 280, 1.2], [560, 420, .9], [300, 640, .7]].forEach(([x, y, k], i) => { const cx = (x + t * (5 + i * 3)) % (W + 500) - 250; [[0, 1, 4], [1, 0, 3], [0, 2, 5]].forEach(([dx, dy, w]) => ctx.fillRect(cx + dx * 60 * k, y + dy * 44 * k, w * 60 * k, 44 * k)); });
}
function pixelSunglasses(J, lensGlow) {
  const [hx, hy] = J.hd, s = J.s, d = J.d, y0 = hy - 12 * s;
  const rects = [[3, 0, 12, 12], [17, 0, 12, 12]];
  ctx.save(); ctx.fillStyle = '#000';
  for (const [a, b, w, h] of rects) ctx.fillRect(d > 0 ? hx + a * s : hx - (a + w) * s, y0 + b * s, w * s, h * s);
  ctx.fillRect(d > 0 ? hx + 15 * s : hx - 17 * s, y0 + 2 * s, 2 * s, 3.5 * s);      // bridge
  ctx.fillRect(d > 0 ? hx - 24 * s : hx + 3 * s, y0 + 2 * s, 27 * s, 3.5 * s);       // arm to the ear
  if (lensGlow > 0) { ctx.fillStyle = `rgba(255,150,40,${lensGlow})`; for (const [a, b, w, h] of rects) ctx.fillRect(d > 0 ? hx + (a + 1) * s : hx - (a + w - 1) * s, y0 + (b + 1) * s, (w - 2) * s, (h - 2) * s); }
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  for (const [a] of rects) ctx.fillRect(d > 0 ? hx + (a + 2) * s : hx - (a + 5) * s, y0 + 2 * s, 3 * s, 2 * s);
  ctx.restore();
}
function drawField(t) {
  const r = t - A0;
  if (!SKY) { SKY = buildSky(); GROUND = buildGround(); }
  const [shx, shy] = shakeOf(t, [[E.hit, 16, 9], [E.boom, 24, 4.2]]);
  const zoom = 1 + (t >= E.hit ? .07 * Math.exp(-(t - E.hit) * 5) : 0) + (t >= E.boom ? .03 * Math.exp(-(t - E.boom) * 3) : 0);
  ctx.save(); ctx.translate(540 + shx, 1000 + shy); ctx.scale(zoom, zoom); ctx.translate(-540, -1000);
  ctx.drawImage(SKY, 0, 0);
  clouds(t);
  // far explosion on the plateau
  if (t >= E.boom) {
    const age = t - E.boom;
    ctx.save(); ctx.translate(HILL[0], HILL[1] - 30); ctx.scale(.55, .55);
    blast(0, 0, E.boom, t, [tex('dirt', 60), tex('gtop', 60)], 7);
    ctx.restore();
    const ring = ease.out(prog(age, 0, 1.1)); ctx.save(); ctx.strokeStyle = `rgba(255,236,190,${(1 - ring) * .85})`; ctx.lineWidth = 14 * (1 - ring) + 2;
    ctx.beginPath(); ctx.ellipse(HILL[0], HILL[1] - 20, 40 + ring * 900, 20 + ring * 240, 0, 0, 7); ctx.stroke(); ctx.restore();
    const rs = rng(31);       // smoke column drifting up
    for (let i = 0; i < 12; i++) {
      const a = age - i * .22 - .1; if (a < 0) continue;
      const s = 26 + a * 30 + rs() * 20, x = HILL[0] + Math.sin(a * 2 + i) * 26 + a * 14, y = HILL[1] - 40 - a * 110;
      ctx.fillStyle = `rgba(${40 + i * 6},${30 + i * 4},${50 + i * 4},${clamp(.8 - a * .12, 0, .8).toFixed(3)})`; ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
  }
  // flying creeper (small, in the distance) - drawn behind the mid layer? no: in front of everything, shrinking
  ctx.drawImage(GROUND, 0, 0);
  // ground shadows
  const sh = (x, w, a) => { ctx.fillStyle = `rgba(20,0,30,${a})`; ctx.beginPath(); ctx.ellipse(x, AGY + 10, w, w * .16, 0, 0, 7); ctx.fill(); };
  // ---- stickman
  let sx = HIT_X, dir = 1, pose = { lean: 4, armF: [60, 40], armB: [-18, 20], legF: [14, 0], legB: [-10, 0] }, face = { eyes: 'dot', mouth: 'smile', look: 0 }, air = 0, atkAng = null;
  const tremble = Math.sin(r * 38) * 2;
  if (r >= .6 && r < E.swell - A0) { pose = { lean: 4, armF: [60 + tremble * 3, 40], armB: [-18, 20], legF: [14 + tremble * 2, 0], legB: [-10 - tremble * 2, 0] }; face = { eyes: 'wide', mouth: 'o', look: 5 }; }
  if (t >= E.swell && t < E.wind) { sx = HIT_X - 22 * ease.out(prog(t, E.swell, E.swell + .25)); pose = { lean: -6, armF: [50 + tremble * 3, 50], armB: [-30, 20], legF: [8 + tremble * 3, 14], legB: [-24, 0] }; face = { eyes: 'wide', mouth: 'frown', look: 6 }; }
  if (t >= E.wind && t < E.hit - .1) {
    const k = ease.inOut(prog(t, E.wind, E.hit - .22));            // slow wind-up
    sx = HIT_X - 22 + 10 * k; pose = { lean: -4 - 8 * k, armF: [lerp(50, 168, k) + tremble * (1 - k), lerp(50, 30, k)], armB: [-30 - 10 * k, 20], legF: [10, 14], legB: [-26, 0] }; face = { eyes: 'flat', mouth: 'flat', look: 7 };
  }
  if (t >= E.hit - .1) {                                            // strike
    const k = ease.out(prog(t, E.hit - .1, E.hit)), rec = ease.inOut(prog(t, LAUNCH + .1, LAUNCH + .7));
    sx = HIT_X - 12 + 52 * k - 20 * rec; pose = { lean: lerp(-12, 16, k) * (1 - rec) + 4 * rec, armF: [lerp(168, 92, k) * (1 - rec) + 60 * rec, lerp(30, 6, k)], armB: [-30, 20], legF: [lerp(10, 36, k), 0], legB: [lerp(-26, -34, k), 10] };
    face = t < LAUNCH + .6 ? { eyes: 'flat', mouth: 'big', look: 8 } : { eyes: 'wide', mouth: 'o', look: 8 };
  }
  if (t >= E.hit + .8 && t < E.shades) { pose = { lean: 0, armF: [50, 30], armB: [-14, 14], legF: [10, 0], legB: [-8, 0] }; face = { eyes: 'wide', mouth: 'o', look: 9 }; }
  if (t >= E.shades) { sx = HIT_X + 20; pose = { lean: -1, armF: [48, 40], armB: [-14, 14], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'dot', mouth: 'smile', look: 3 }; }
  if (t >= E.boom + .2) { sx = HIT_X + 20; pose = { lean: -2 + Math.sin(prog(t, E.boom + .2, E.turn) * 3) * 0, armF: [48, 40], armB: [-14, 14], legF: [6, 0], legB: [-6, 0] }; }
  if (t >= E.turn) {                                                // cool walk away to the left, sword on the shoulder
    const q = t - E.turn, wk = Math.sin(q * 8.4);
    dir = -1; sx = HIT_X + 20 - (q < .4 ? 256 * q * q : 41 + 205 * (q - .4));
    pose = { lean: 4, air: Math.abs(wk) * 4, armF: [38, 24], armB: [-12 - wk * 28, 18], legF: [wk * 30, 0], legB: [-wk * 30, 0] }; face = { eyes: 'dot', mouth: 'smile', look: 0 };
  }
  sh(sx, 70, .35);
  const hitFlicker = 0;
  const J = whiteStick({ x: sx, y: AGY + 4, s: S2, dir, pose, face, faceColor: '#111', item: ({ hand, handAngle, d }) => { atkAng = swordAngle(handAngle, d); hand = hand.slice(); ctx.save(); ctx.restore(); SWORD_AT = [hand, atkAng]; } });
  void hitFlicker;
  // sword (drawn after the stickman so the hand holds it); motion trail while striking
  const [hand, ang] = SWORD_AT;
  if (t >= E.hit - .2 && t < LAUNCH + .1) if (t >= E.hit - .1 && t < E.hit) for (let g = 4; g >= 1; g--) drawSword(hand, ang + g * 17, 235, .13 * (5 - g));
  drawSword(hand, ang, 235);
  if (t >= E.hit - .12 && t < E.hit + .5) {                         // slash arc
    const k = prog(t, E.hit - .12, E.hit), fade = 1 - prog(t, E.hit, E.hit + .35);
    ctx.save(); ctx.globalAlpha = .9 * fade; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'; ctx.lineWidth = 16; ctx.beginPath();
    ctx.arc(J.sh[0] - 20, J.sh[1] - 20, 330, rad(-140), rad(-140 + 125 * k)); ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(J.sh[0] - 20, J.sh[1] - 20, 345, rad(-140), rad(-140 + 125 * k)); ctx.stroke(); ctx.restore();
  }
  if (t >= E.shades) {                                              // sunglasses dropping in
    const a = prog(t, E.shades, E.shades + .5), fall = ease.outBounce(a), gl = t >= E.boom ? clamp(1 - (t - E.boom) / .9) * .85 : 0;
    ctx.save(); ctx.translate(0, -(1 - fall) * 320 * (a < 1 ? 1 : 0)); if (a < 1) ctx.globalAlpha = Math.min(1, a * 4); pixelSunglasses(J, gl); ctx.restore();
  }
  // ---- creeper
  const cs = CS(t);
  if (cs) {
    sh(cs.shadowX, 80 * cs.shadowK, .32 * cs.shadowK);
    drawCreeper(cs.x, cs.y, cs.T, cs.o);
  }
  // impact
  if (t >= E.hit && t < E.hit + .5) {
    const a = t - E.hit, ix = CREEPER_X - 80, iy = AGY - 170;
    ctx.save(); ctx.globalAlpha = .85 * (1 - prog(a, 0, .16)); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ix, iy, 30 + a * 380, 0, 7); ctx.fill(); ctx.restore();
    const rs = rng(4);
    for (let i = 0; i < 26; i++) {      // wood splinters + stars
      const an = rs() * 6.283, v = 300 + rs() * 700, s = 10 + rs() * 16, x = ix + Math.cos(an) * v * a, y = iy + Math.sin(an) * v * a + 1800 * a * a / 2 * .4;
      ctx.save(); ctx.globalAlpha = 1 - prog(a, .25, .5); ctx.fillStyle = i % 3 === 0 ? '#ffe9a8' : i % 3 === 1 ? '#a97b47' : '#7a5230'; ctx.translate(x, y); ctx.rotate(a * 12 + i); ctx.fillRect(-s / 2, -s / 4, s, s / 2); ctx.restore();
    }
    ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.globalAlpha = 1 - prog(a, .1, .35);
    for (let i = 0; i < 12; i++) { const an = i / 12 * 6.283, a0 = 70 + a * 500, a1 = 120 + a * 900; ctx.beginPath(); ctx.moveTo(ix + Math.cos(an) * a0, iy + Math.sin(an) * a0); ctx.lineTo(ix + Math.cos(an) * a1, iy + Math.sin(an) * a1); ctx.stroke(); }
    ctx.restore();
  }
  // trail of the flying creeper
  if (t >= LAUNCH && t < E.boom) {
    for (let i = 1; i <= 6; i++) { const q = CS(t - i * .035); if (!q || !q.fly) continue; ctx.save(); ctx.globalAlpha = .12 * (7 - i); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q.x, q.y, 22 * q.o.scale * q.T / 10 + 6, 0, 7); ctx.fill(); ctx.restore(); }
  }
  ctx.restore();
  // lighting: warm vignette + flash
  const vg = ctx.createRadialGradient(540, 1000, 520, 540, 1000, 1400); vg.addColorStop(0, 'rgba(20,0,40,0)'); vg.addColorStop(1, 'rgba(20,0,40,.5)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (t >= E.boom) { ctx.fillStyle = `rgba(255,245,215,${(.75 * Math.exp(-(t - E.boom) * 6)).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  // caption: the top comment
  const cap = ctx.createLinearGradient(0, 0, 0, 330); cap.addColorStop(0, 'rgba(10,0,25,.75)'); cap.addColorStop(1, 'rgba(10,0,25,0)'); ctx.fillStyle = cap; ctx.fillRect(0, 0, W, 330);
  const ck = ease.outBack(prog(t, A0 + .25, A0 + .7));
  ctx.save(); ctx.translate(540, 0); ctx.scale(ck, ck);
  mcText('TOP COMMENT', 0, 112, { k: 8, color: '#ffd84a', outline: true });
  QUOTE.forEach((l, i) => text(l, 0, 196 + i * 58, { size: 48, color: '#fff', weight: '700', stroke: 'rgba(0,0,0,.6)', strokeW: 8 }));
  ctx.restore();
}
let SWORD_AT = [[0, 0], 0];

// creeper state in the field: position/size/pose as a function of t (null = not there)
function CS(t) {
  const r = t - A0;
  if (r < .2 || t >= E.boom) return null;
  const T0 = 12.5, cm = 13;
  if (t < E.walk_end) {                                               // walks in from the right
    const u = prog(t, A0 + .2, E.walk_end), x = lerp(1380, CREEPER_X, u);
    return { x, y: AGY - 13 * T0 - Math.abs(Math.sin(t * 9)) * 4, T: T0, shadowX: x, shadowK: 1, o: { yaw: -58, pitch: 14, swing: Math.sin(t * 9) * 30, cm } };
  }
  if (t < LAUNCH) {
    const sw = prog(t, E.swell, E.hit - .1), hiss = t >= E.swell, f = hiss ? (Math.floor((t - E.swell) * (7 + 14 * sw)) % 2 === 0 ? .6 : 0) : 0;
    const squash = t >= E.hit ? 1 - .2 * ease.out(prog(t, E.hit, E.hit + .05)) : 1, shake = hiss ? Math.sin(t * 70) * 3 * sw : 0;
    return { x: CREEPER_X + shake, y: AGY - 13 * T0 * squash, T: T0, shadowX: CREEPER_X, shadowK: 1 + .3 * sw, o: { yaw: lerp(-58, -40, sw), pitch: 14, swing: 0, scale: (1 + .3 * sw) * 1, cm, flash: f } };
  }
  const u = prog(t, LAUNCH, E.boom), q = ease.out(u);                  // knockback: flies up and far away over the hills
  const P0 = [CREEPER_X - 20, AGY - 160], P1 = [1010, 80], P2 = [HILL[0], HILL[1] - 30];
  const x = (1 - u) * (1 - u) * P0[0] + 2 * (1 - u) * u * P1[0] + u * u * P2[0], y = (1 - u) * (1 - u) * P0[1] + 2 * (1 - u) * u * P1[1] + u * u * P2[1];
  const sc = 1 / (1 + 6 * Math.pow(u, 1.1)), a = t - LAUNCH;
  void q;
  return { fly: true, x, y, T: T0 * sc, shadowX: -999, shadowK: 0, o: { yaw: -40 + a * 420, pitch: 14, swing: 40, scale: 1.3 - .3 * u, cm, flash: .5 * (Math.floor(a * 14) % 2) } };
}

// ------------------------------------------------------------------ frame
function drawRoom(t) {
  roomLayer(t);
  const { pose, face, x } = hostLook(t);
  const sh = (a) => { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.beginPath(); ctx.ellipse(x, FY + 6, 90, 16, 0, 0, 7); ctx.fill(); }; sh(.35);
  const J = whiteStick({ x, y: FY, s: S1, dir: 1, pose, face, faceColor: '#111' });
  const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  if (t < A0) {
    bub(.4, .85, ['Hey!']); bub(1.35, 2.6, ["I'm new at YouTube,"]); bub(2.9, 4.78, ["and I don't know", 'what to do...']);
    bub(4.85, 8.2, ['So I animated what', 'the top comment says!']); bub(9.9, 11.4, ['Okay!']);
    if (t >= 3.0 && t < 4.8) { qmark(J.hd[0] - 190, J.hd[1] + 10, t, .0); qmark(J.hd[0] + 190, J.hd[1] - 10, t, .45); }
    if (t >= E.bulb && t < E.card_in + .2) {                                  // the idea
      const k = ease.outBack(prog(t, E.bulb, E.bulb + .3)) * (1 - prog(t, E.card_in - .1, E.card_in + .2));
      ctx.save(); ctx.translate(J.hd[0] + 190, J.hd[1] - 20); ctx.scale(k, k);
      ctx.strokeStyle = '#ffe98a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) { const a = -2.9 + i * .55, w = 72 + Math.sin(t * 14 + i) * 8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * w, Math.sin(a) * w); ctx.lineTo(Math.cos(a) * (w + 24), Math.sin(a) * (w + 24)); ctx.stroke(); }
      drawPixels(SPR.bulb, -50, -62, 100, 124); ctx.restore();
      sparkles(J.hd[0] + 190, J.hd[1] - 20, t, 2, 7, 120, '#fff4a8');
    }
    commentCard(t, 'quote');
  } else {
    bub(A1 + .02, A1 + .95, ['Wait...']); bub(A1 + .95, E.sub - .05 + .6, ['Wait... did that', 'actually work?']);
    bub(24.9, 26.6, ['Write the next idea', 'in the comments,']);
    if (t >= 26.9) bub(26.9, 28.6, ['and follow for', 'more!']);
    commentCard(t, 'box');
    if (t >= E.follow) {
      for (let kk = 0; kk < 7; kk++) {
        const age = t - E.follow - kk * .28; if (age < 0) continue;
        const life = 1.6, a = age % life, f = a / life, hx = 160 + (kk * 137) % 760 + Math.sin(a * 3 + kk) * 20, hy = 1300 - f * 560;
        ctx.save(); ctx.globalAlpha = Math.sin(f * Math.PI); drawPixels(SPR.heart, hx, hy, 56, 48); ctx.restore();
      }
    }
    followButton(t, E.follow, 640, 'FOLLOW FOR MORE!');
  }
  if (t < E.card_in - .2 || t >= A1 || true) subCounter(t);
}

function draw(t) {
  sprites();
  if (!ROOM) ROOM = buildRoom();
  if (t < A0) drawRoom(t);
  else if (t < A1) drawField(t);
  else drawRoom(t);
  dissolve(t);
}
