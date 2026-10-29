// Episode 24 - "Happy ghast" (Minecraft stickman sketch), made from the comment by @GardoGang: "hello make him save a happy gast".
// Nether (Soul Sand Valley, NO water): he finds a dried ghast block and carries it through a Nether portal into the Overworld.
// Overworld: he places it next to a pond, it hydrates in four stages, hatches into a baby happy ghast, grows up, and the two fly into the sunset.
// The dried ghast is the real block model (body 10x10x10 + six flat tentacles, per-face textures taken from block/dried_ghast.json),
// baby and adult happy ghast are box models with the original skins.  Pure function of t; timing from timeline.json.
const E = TL.events, C = TL.cues;
const GY = 1460, BLK = 150, S = 1.36;
const PORTAL_N = 1330, PORTAL_O = 110;                 // portal centres (world x) in the Nether / Overworld
const BLOCK_X0 = 620, BLOCK_X1 = 675, POND_X = [750, 900, 1050], HOST_END = 470;
const T_AD = 18, T_BABY = 14.5, T_BLOCK = 11;
const HOVER_Y = 910;
const inNether = t => t < E.swap;
const panN = t => 480 * ease.inOut(prog(t, E.walk_p, E.enter));
const camX = t => inNether(t) ? panN(t) : 760 * ease.inOut(prog(t, E.takeoff, E.takeoff + 4.6));
const camUp = t => 700 * ease.inOut(prog(t, E.takeoff, E.takeoff + 4.2));
const sunset = t => ease.inOut(prog(t, E.hyd[0], E.takeoff + 2.6));
const stage = t => Math.max(0, E.hyd.filter(h => t >= h).length - 1);

let ROPE = null, HS = null, GRASS = null, WATERT = null, LEAF = null, PORTALT = null;
function prep() {
  if (ROPE) return;
  ROPE = canvasOf(16, 16); { const g = ROPE.getContext('2d'); g.fillStyle = '#7a5a35'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#5a3f22'; for (let i = 0; i < 16; i += 4) g.fillRect(i, 0, 1, 16); g.fillStyle = '#e8b830'; g.fillRect(6, 4, 4, 8); }
  HS = makeSprite(['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#ff3b30' });
  GRASS = canvasOf(16, 16); GRASS.getContext('2d').drawImage(tint(IMG.gtop, '#79C05A'), 0, 0);
  WATERT = tint(IMG.water, '#3F76E4'); LEAF = tint(IMG.leaves, '#5aa03a'); PORTALT = tint(IMG.portal, '#b36bff');
}
const mix = (a, b, k) => `rgb(${[0, 1, 2].map(i => Math.round(lerp(a[i], b[i], k))).join(',')})`;

// ------------------------------------------------------------------ NETHER (Soul Sand Valley)
function skyN() {
  const g = ctx.createLinearGradient(0, 0, 0, 1500); [[0, '#04121a'], [.45, '#0a2e3b'], [.8, '#14596a'], [1, '#2f8a96']].forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rs = rng(5); ctx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { ctx.globalAlpha = .2 + rs() * .5; const s = rs() < .2 ? 6 : 3; ctx.fillRect(rs() * W, rs() * 700, s, s); } ctx.globalAlpha = 1;
}
function spikes(t, base, seed, par, col, amp = 5) { const cx = camX(t), r = rng(seed); ctx.fillStyle = col; for (let i = -2; i < 40; i++) { const h = Math.floor(r() * amp) * 70 + 60, x = i * 60 - cx * par; if (x < -80 || x > W + 80) continue; ctx.fillRect(x, base - h, 60, H); } }
function cliffsN(t) {
  const cx = camX(t); ctx.fillStyle = '#031a22';
  for (const [x0, n, seed, dir] of [[-60, 6, 31, 1], [W - 240, 6, 47, -1]]) { const r = rng(seed); for (let i = 0; i < n; i++) { const h = 520 + Math.floor(r() * 5) * 90 - (dir > 0 ? i : n - 1 - i) * 55, x = x0 + i * 60 - cx * .9; if (x < -80 || x > W + 80) continue; ctx.fillRect(x, GY - Math.max(h, 220), 61, H); } }
  ctx.save(); const r = rng(8);
  for (let i = 0; i < 70; i++) { const sp = 25 + r() * 45, ph = r() * 2000, x = (r() * (W + 200) + t * sp * .5 - cx * .5) % (W + 200) - 100, y = GY - 120 - ((t * sp + ph) % 1500), s = 4 + r() * 6; ctx.globalAlpha = clamp((GY - y) / 500) * .5; ctx.fillStyle = '#b8ecff'; ctx.fillRect(x, y, s, s); }
  ctx.restore();
}
function groundN(t) {
  const cx = camX(t); ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let i = -1; i < 40; i++) { const x = i * BLK - cx; if (x < -BLK || x > W) continue; for (let row = 0; row < 5; row++) { const y = GY + row * BLK; if (y > H) break; ctx.drawImage(tex(((i + row) & 1) ? 'soulsoil' : 'soulsand', 128), x, y, BLK + 1, BLK + 1); ctx.fillStyle = `rgba(0,0,0,${row ? .16 + row * .06 : 0})`; ctx.fillRect(x, y, BLK + 1, BLK + 1); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x, y, BLK + 1, 3); } }
  ctx.restore();
}
function propsN(t) {
  const cx = camX(t); ctx.save(); ctx.imageSmoothingEnabled = false;
  const stack = (wx, n, a, b) => { const x = wx - cx; if (x < -BLK || x > W) return; for (let i = 0; i < n; i++) { ctx.drawImage(tex(i === n - 1 && a === 'basalt' ? 'basaltt' : a, 128), x, GY - (i + 1) * BLK, BLK + 1, BLK + 1); ctx.fillStyle = b; ctx.fillRect(x, GY - (i + 1) * BLK, BLK + 1, BLK + 1); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeRect(x, GY - (i + 1) * BLK, BLK, BLK); } };
  stack(0, 3, 'basalt', 'rgba(0,0,0,.35)'); stack(190, 1, 'bone', 'rgba(0,0,40,.25)'); stack(1010, 2, 'bone', 'rgba(0,0,40,.25)');
  for (const wx of [330, 480, 960]) { const x = wx - cx; if (x < -BLK || x > W) continue; const gl = ctx.createRadialGradient(x + BLK / 2, GY - 50, 5, x + BLK / 2, GY - 50, 260); gl.addColorStop(0, 'rgba(90,210,255,.45)'); gl.addColorStop(1, 'rgba(60,160,255,0)'); ctx.fillStyle = gl; ctx.fillRect(x - 200, GY - 320, 520, 520); drawStrip('fire', t + wx * .01, x, GY - BLK, BLK, BLK, 12); }
  ctx.restore();
  const g = ctx.createLinearGradient(0, GY - 380, 0, GY + 40); g.addColorStop(0, 'rgba(60,150,170,0)'); g.addColorStop(1, 'rgba(60,150,170,.3)'); ctx.fillStyle = g; ctx.fillRect(0, GY - 380, W, 460);
}
// frontal nether portal (4x5 obsidian frame, 2x3 opening); (cxw = world x of the opening centre)
function portal(cxw, t, up = 0) {
  const x = cxw - camX(t), y0 = GY + up; ctx.save(); ctx.imageSmoothingEnabled = false;
  const g = ctx.createRadialGradient(x, y0 - 220, 20, x, y0 - 220, 520); g.addColorStop(0, 'rgba(190,100,255,.5)'); g.addColorStop(1, 'rgba(150,60,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 520, y0 - 740, 1040, 1040);
  ctx.fillStyle = '#12002a'; ctx.fillRect(x - BLK, y0 - 3 * BLK, 2 * BLK, 3 * BLK);
  ctx.save(); ctx.beginPath(); ctx.rect(x - BLK, y0 - 3 * BLK, 2 * BLK, 3 * BLK); ctx.clip(); ctx.globalAlpha = .85;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) drawStrip('portal', t * 1.2 + (i * 3 + j) * .37, x - BLK + i * BLK, y0 - (j + 1) * BLK, BLK + 1, BLK + 1, 10, PORTALT);
  ctx.restore();
  const ob = (bx, by) => { ctx.drawImage(tex('obsidian', 128), bx, by, BLK + 1, BLK + 1); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(bx, by, BLK + 1, BLK + 1); ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 3; ctx.strokeRect(bx, by, BLK, BLK); };
  for (let j = 0; j < 3; j++) { ob(x - 2 * BLK, y0 - (j + 1) * BLK); ob(x + BLK, y0 - (j + 1) * BLK); }
  for (let i = 0; i < 2; i++) { ob(x - BLK + i * BLK, y0 - 4 * BLK); ob(x - BLK + i * BLK, y0); }
  ctx.restore();
}

// ------------------------------------------------------------------ OVERWORLD
function skyO(t) {
  const m = sunset(t), up = camUp(t);
  let g = ctx.createLinearGradient(0, 0, 0, 1500); g.addColorStop(0, '#4f9bff'); g.addColorStop(1, '#cfeaff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (m > 0) {
    g = ctx.createLinearGradient(0, 0, 0, 1500); [[0, '#1b0f4a'], [.3, '#4a1d7a'], [.55, '#b53f8f'], [.78, '#ff7a45'], [1, '#ffd37a']].forEach(([o, c]) => g.addColorStop(o, c));
    ctx.save(); ctx.globalAlpha = m; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  const sx = 800, sy = lerp(470, 1190, ease.inOut(m)) + prog(t, E.takeoff, TL.total) * 70 + up * .12;
  if (m > .15) { const gl = ctx.createRadialGradient(sx, sy, 20, sx, sy, 780); gl.addColorStop(0, `rgba(255,230,150,${(.95 * m).toFixed(3)})`); gl.addColorStop(.25, `rgba(255,170,70,${(.55 * m).toFixed(3)})`); gl.addColorStop(1, 'rgba(255,120,60,0)'); ctx.fillStyle = gl; ctx.fillRect(0, 200, W, 1300); }
  const sg = ctx.createLinearGradient(0, sy - 120, 0, sy + 120); sg.addColorStop(0, '#fffbe0'); sg.addColorStop(1, lerp(0, 1, m) > .5 ? '#ffb347' : '#ffe27a'); ctx.fillStyle = sg; ctx.fillRect(sx - 120, sy - 120, 240, 240);
  ctx.fillStyle = `rgba(255,255,255,${(.9 - .5 * m).toFixed(3)})`;            // blocky clouds
  [[80, 330, 1], [650, 480, .8], [300, 640, .7]].forEach(([x, y, k], i) => { const cx = (x + t * (6 + i * 3)) % (W + 420) - 210; [[0, 1, 4, 1], [1, 0, 3, 1], [0, 2, 5, 1]].forEach(([dx, dy, w, h]) => ctx.fillRect(cx + dx * 60 * k, y + dy * 50 * k, w * 60 * k, h * 50 * k)); });
}
function hillsO(t) {
  const m = sunset(t), cx = camX(t), up = camUp(t);
  for (const [seed, base, amp, par, a, b] of [[3, GY - 130, 3, .2, [96, 160, 90], [90, 40, 100]], [9, GY - 40, 2, .4, [70, 130, 60], [60, 25, 80]]]) {
    const r = rng(seed); ctx.fillStyle = mix(a, b, m);
    for (let i = -2; i < 40; i++) { const h = Math.floor(r() * amp) * 60 + 50, x = i * 60 - cx * par; if (x < -80 || x > W + 80) continue; ctx.fillRect(x, base + up * par - h, 60, H); }
  }
}
function tree(wx, par, sc, t) {
  const m = sunset(t), cx = camX(t), up = camUp(t), s = BLK * sc, x = wx - cx * par, base = GY + up * par; if (x < -4 * s || x > W + 3 * s) return;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < 4; i++) { ctx.drawImage(tex('log', 128), x, base - (i + 1) * s, s + 1, s + 1); }
  ctx.fillStyle = `rgba(30,10,50,${(.1 + .4 * m).toFixed(3)})`; ctx.fillRect(x, base - 4 * s, s + 1, 4 * s);
  const leaf = (lx, ly) => { ctx.drawImage(tex('leaves', 128, LEAF), x + lx * s, base - ly * s, s + 1, s + 1); ctx.fillStyle = `rgba(30,10,50,${(.08 + .4 * m).toFixed(3)})`; ctx.fillRect(x + lx * s, base - ly * s, s + 1, s + 1); };
  for (let lx = -2; lx <= 2; lx++) for (let ly = 4; ly <= 6; ly++) { if (ly === 6 && Math.abs(lx) === 2) continue; if (ly === 4 && lx === 0) continue; leaf(lx, ly + 1 - 1 + 1); }
  ctx.restore();
}
function groundO(t) {
  const cx = camX(t), up = camUp(t), y0 = GY + up, m = sunset(t); ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let i = -1; i < 40; i++) {
    const wx = i * BLK, x = wx - cx; if (x < -BLK || x > W) continue;
    for (let row = 0; row < 5; row++) {
      const y = y0 + row * BLK; if (y > H) break;
      if (row === 0 && POND_X.includes(wx)) { ctx.drawImage(tex('dirt', 128), x, y, BLK + 1, BLK + 1); ctx.fillStyle = '#2f5fc8'; ctx.fillRect(x, y + 6, BLK + 1, BLK); drawStrip('water', t, x, y + 6, BLK + 1, BLK, 8, WATERT, .85); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x, y + 6, BLK + 1, 5); continue; }
      const img = row === 0 ? (wx === 600 ? tex('sand', 128) : tex('grass', 128, GRASS)) : tex('dirt', 128);
      ctx.drawImage(img, x, y, BLK + 1, BLK + 1); ctx.fillStyle = `rgba(0,0,0,${row ? .2 : 0})`; ctx.fillRect(x, y, BLK + 1, BLK + 1); ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(x, y, BLK + 1, 3);
    }
  }
  const wm = ctx.createLinearGradient(0, y0, 0, y0 + 700); wm.addColorStop(0, `rgba(255,140,60,${(.25 * m).toFixed(3)})`); wm.addColorStop(1, 'rgba(20,0,30,.45)'); ctx.fillStyle = wm; ctx.fillRect(0, y0, W, H);
  ctx.restore();
}
function flowers(t) { const cx = camX(t), up = camUp(t); ctx.save(); ctx.imageSmoothingEnabled = false; for (const [wx, c] of [[470, '#ffd84a'], [560, '#ff4040'], [1230, '#ffd84a'], [1330, '#ff4040']]) { const x = wx - cx, y = GY + up; ctx.fillStyle = '#3d8a2c'; ctx.fillRect(x, y - 28, 6, 28); ctx.fillStyle = c; ctx.fillRect(x - 8, y - 46, 22, 22); } ctx.restore(); }

// ------------------------------------------------------------------ dried ghast: the real block model (body + 6 tentacle pads), per-face textures
const TENT = [   // [from, to, {face: uv in 16-space}]  (north, east, south, west, up)   uv * 2 = texels of the 32x32 tentacle texture
  [[0, 0, 5], [3, 1, 7], { n: [1, 1.5, 2.5, 2], e: [0, 1.5, 1, 2], s: [3.5, 1.5, 5, 2], w: [2.5, 1.5, 3.5, 2], u: [1.5, 0, 2.5, 1.5] }],
  [[0, 0, 9], [3, 1, 11], { n: [1, 3.5, 2.5, 4], e: [0, 3.5, 1, 4], s: [3.5, 3.5, 5, 4], w: [2.5, 3.5, 3.5, 4], u: [1.5, 2, 2.5, 3.5] }],
  [[13, 0, 5], [16, 1, 7], { n: [2.5, 7.5, 1, 8], e: [3.5, 7.5, 2.5, 8], s: [5, 7.5, 3.5, 8], w: [1, 7.5, 0, 8], u: [1.5, 6, 2.5, 7.5] }],
  [[13, 0, 9], [16, 1, 11], { n: [2.5, 5.5, 1, 6], e: [3.5, 5.5, 2.5, 6], s: [5, 5.5, 3.5, 6], w: [1, 5.5, 0, 6], u: [1.5, 4, 2.5, 5.5] }],
  [[9, 0, 13], [11, 1, 16], { n: [6, 2.5, 5, 3], e: [7.5, 2.5, 6, 3], s: [8.5, 2.5, 7.5, 3], w: [10, 2.5, 8.5, 3], u: [6, 1.5, 7.5, 2.5] }],
  [[5, 0, 13], [7, 1, 16], { n: [6, 1, 5, 1.5], e: [7.5, 1, 6, 1.5], s: [8.5, 1, 7.5, 1.5], w: [10, 1, 8.5, 1.5], u: [6, 0, 7.5, 1] }],
];
const dr = ([a, b, c, d]) => [a * 2, b * 2, (c - a) * 2, (d - b) * 2];
const _dp = {};
function driedParts(k) {
  if (_dp[k]) return _dp[k];
  const I = n => IMG['d' + k + n], parts = [];
  // model is rotated 180 degrees about y (north face towards the viewer): X = 8 - x, Z = 8 - z; north -> front, south -> back, east -> right, west -> left
  parts.push({ x0: -5, y0: 0, z0: -5, w: 10, h: 10, d: 10, faceTex: { front: { img: I('n'), r: [0, 0, 10, 10] }, back: { img: I('s'), r: [0, 0, 10, 10] }, right: { img: I('e'), r: [0, 0, 10, 10] }, left: { img: I('w'), r: [0, 0, 10, 10] }, top: { img: I('t'), r: [0, 0, 10, 10] } } });
  for (const [f, t, uv] of TENT) {
    parts.push({ x0: 8 - t[0], y0: 0, z0: 8 - t[2], w: t[0] - f[0] === 0 ? 0 : 0, h: 1, d: 0, _f: f, _t: t });
    const p = parts[parts.length - 1]; p.x0 = 8 - t[0]; p.w = t[0] - f[0]; p.z0 = 8 - t[2]; p.d = t[2] - f[2];
    p.faceTex = { front: { img: I('tent'), r: dr(uv.n) }, back: { img: I('tent'), r: dr(uv.s) }, right: { img: I('tent'), r: dr(uv.e) }, left: { img: I('tent'), r: dr(uv.w) }, top: { img: I('tent'), r: dr(uv.u) } };
  }
  return (_dp[k] = parts);
}
function drawDried(cx, groundY, T, k, roll, flash, yaw = -28) {          // groundY = screen y of the block's bottom
  const r = drawBoxes(cx, groundY - 5 * T, T, driedParts(k), { img: IMG['d' + k + 'n'], yaw, pitch: 14, roll: roll || 0, cm: 5, flash: flash || 0, outline: .5 });
  return r;
}

// ------------------------------------------------------------------ happy ghast (baby / adult)
const TENT_A = [[-12, -12, 9], [0, -12, 13], [12, -12, 10], [-12, 0, 14], [0, 0, 8], [12, 0, 12], [-12, 12, 11], [0, 12, 14], [12, 12, 9]];
const TENT_B = [[-5, -5, 7], [3, -3, 9], [-3, 4, 6], [5, 5, 8]];
function ghastParts(kind, t, harness) {
  const parts = [], adult = kind === 'adult', sz = adult ? 16 : 8, tl = adult ? TENT_A : TENT_B, img = adult ? IMG.happy : IMG.baby;
  parts.push({ x0: -sz, y0: -sz, z0: -sz, w: 2 * sz, h: 2 * sz, d: 2 * sz, u: 0, v: 0, img });
  tl.forEach(([x, z, len], i) => parts.push({ x0: x - (adult ? 2 : 1.5), y0: -sz - len, z0: z - (adult ? 2 : 1.5), w: adult ? 4 : 3, h: len, d: adult ? 4 : 3, u: 0, v: 0, img, region: adult ? [100, 40, 12, 20] : [20, 34, 8, 12],
    swingZ: { cx: x, cy: -sz, a: Math.sin(t * 2.1 + i * 1.7) * .13 }, swingX: { cy: -sz, cz: z, a: Math.cos(t * 1.7 + i) * .13 } }));
  if (adult && harness > 0) { const k = harness; parts.push({ x0: -17 * k, y0: 1, z0: -17 * k, w: 34 * k, h: 5, d: 34 * k, u: 0, v: 0, img: ROPE, region: [0, 0, 16, 16] }); parts.push({ x0: -3, y0: 0, z0: 17 * k - .5, w: 6, h: 7, d: 1.5, u: 0, v: 0, img: ROPE, region: [6, 4, 4, 8] }); }
  return parts;
}
function gstate(t) {
  if (t < E.pop) return null;
  let kind = 'baby', cx, cy, sc, bob = Math.sin(t * 2.2) * 14;
  const a = ease.out(prog(t, E.pop, E.pop + .9));
  cx = lerp(BLOCK_X1, 640, a); cy = lerp(GY - 80, 1190, a) + bob * a; sc = lerp(.5, 1, ease.outBack(prog(t, E.pop, E.pop + .5)));
  if (t >= E.grow0) sc *= 1 + .3 * ease.inOut(prog(t, E.grow0, E.pop_mid));
  if (t >= E.pop_mid) { kind = 'adult'; const g = ease.inOut(prog(t, E.pop_mid, E.grow1)); sc = lerp(.5, 1, g); cx = lerp(640, 700, g); cy = lerp(1130, HOVER_Y, g) + Math.sin(t * 1.6) * 12 * g; }
  let yaw = -30 + Math.sin(t * .8) * 4;
  if (t >= E.takeoff) { const f = ease.inOut(prog(t, E.takeoff, E.takeoff + 3.4)), far = prog(t, E.takeoff + 1.2, TL.total - .3); cx = lerp(700, 760, f); cy = lerp(HOVER_Y, 640, f) + Math.sin(t * 1.6) * 14; sc *= 1 - .5 * far; yaw = lerp(-30, -62, f); }
  return { kind, cx, cy, sc, T: kind === 'adult' ? T_AD : T_BABY, yaw, harness: kind === 'adult' ? ease.outBack(prog(t, E.harness, E.harness + .4)) : 0 };
}
function gproj(g, x, y, z) { const q = rot3([x * g.sc, y * g.sc, z * g.sc], 0, rad(g.yaw), rad(10)); return [g.cx + q[0] * g.T, g.cy - q[1] * g.T]; }
function drawGhast(t, g) { if (g) drawBoxes(g.cx, g.cy, g.T, ghastParts(g.kind, t, g.harness), { img: g.kind === 'adult' ? IMG.happy : IMG.baby, yaw: g.yaw, pitch: 10, scale: g.sc, outline: .3 }); }

// ------------------------------------------------------------------ the stickman
const IDLE = { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
function hostX(t) {                                                      // world x (Nether until the portal, then Overworld)
  if (inNether(t)) {
    if (t < E.notice) return lerp(-160, 300, t / E.notice);
    if (t < E.approach) return 300;
    if (t < E.reach) return lerp(300, 440, ease.inOut(prog(t, E.approach, E.reach)));
    if (t < E.walk_p) return 440;
    return lerp(440, PORTAL_N, ease.inOut(prog(t, E.walk_p, E.enter - .7)));
  }
  if (t < E.swap + .8) return PORTAL_O;
  return lerp(PORTAL_O, HOST_END, ease.inOut(prog(t, E.swap + .8, E.place - .1)));
}
function hostLook(t) {
  const x = hostX(t), moving = Math.abs(hostX(t + .02) - hostX(t - .02)) > .05, w = Math.sin(t * 8);
  let pose = Object.assign({}, IDLE, { lean: 2 + Math.sin(t * 2) }), face = { eyes: 'dot', mouth: 'smile', look: 0 };
  if (moving) pose = { lean: 5, air: Math.abs(w) * 3, armF: [12 + w * 28, 18], armB: [-12 - w * 28, 18], legF: [w * 30, 0], legB: [-w * 30, 0] };
  const inw = (a, b) => t >= a && t < b, carry = { armF: [72, 62], armB: [44, 70] };
  if (t < E.notice) face = { eyes: 'dot', mouth: 'flat', look: 3 };
  else if (inw(E.notice, E.approach)) { face = { eyes: 'wide', mouth: 'o', look: 8 }; pose = Object.assign({}, IDLE, { lean: -4 }); }
  else if (inw(E.approach, E.reach)) face = { eyes: 'wide', mouth: 'o', look: 8 };
  else if (inw(E.reach, E.kneel)) { face = { eyes: 'dot', mouth: 'o', look: 8 }; pose = Object.assign({}, IDLE, { lean: 4 }); }
  else if (inw(E.kneel, E.pick)) { const pet = inw(E.pet, E.pick - .4) ? Math.sin((t - E.pet) * 9) * 12 : 0; pose = { lean: 26, air: 0, armF: [52 + pet, 14], armB: [20, 40], legF: [42, -85], legB: [-12, -55] }; face = { eyes: 'dot', mouth: 'smile', look: 8 }; }
  else if (inw(E.pick, E.place)) { face = { eyes: 'dot', mouth: 'smile', look: 5 }; pose = Object.assign({}, pose, carry); if (!moving) pose = { lean: 2, armF: carry.armF, armB: carry.armB, legF: [4, 0], legB: [-4, 0] }; }
  else if (inw(E.place, E.place + .5)) { const k = ease.inOut(prog(t, E.place, E.place + .35)); pose = { lean: 8 * k, armF: [lerp(72, 98, k), lerp(62, 6, k)], armB: [lerp(44, 90, k), 10], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'dot', mouth: 'o', look: 6 }; }
  else if (inw(E.place + .5, E.hyd[0] + .2)) { pose = { lean: 4, armF: [10, 16], armB: [-10, 16], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'dot', mouth: 'o', look: 7 }; }
  else if (inw(E.hyd[0] + .2, E.shake0)) { pose = { lean: 3 + Math.sin(t * 2) * 1.5, armF: [-25, 20], armB: [-40, 24], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'flat', look: 7 }; }
  else if (inw(E.shake0, E.pop)) { pose = { lean: 8, armF: [130 + Math.sin(t * 25) * 6, 24], armB: [-60, 30], legF: [8, 0], legB: [-8, 0] }; face = { eyes: 'wide', mouth: 'o', look: 8 }; }
  else if (inw(E.pop, E.hello)) { const hop = Math.abs(Math.sin((t - E.pop) * 7)); pose = { lean: 0, air: hop * 16, armF: [165, 4], armB: [-165, -4], legF: [10, 0], legB: [-10, 0] }; face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  else if (inw(E.hello, E.grow0)) { pose = { lean: 2, armF: [158, 10 + Math.sin(t * 13) * 26], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  else if (inw(E.grow0, E.harness)) { pose = { lean: -6, armF: [25, 24], armB: [-25, 24], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'wide', mouth: 'o', look: 8 }; }
  else if (inw(E.harness, E.mount)) { const k = ease.out(prog(t, E.harness + .3, E.harness + .7)); pose = { lean: 2, armF: [lerp(10, 140, k), 10], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  return { x, pose, face, moving, carry: inw(E.pick, E.place) };
}
const SEAT = { lean: 0, armF: [30, 20], armB: [-20, 30], legF: [86, 6], legB: [76, 6] };
function drawHost(t, g) {
  if (t >= E.mount) {
    const top = gproj(g, 0, 16, 0), k = prog(t, E.mount, E.land);
    if (t < E.land) { const x = lerp(HOST_END, top[0], ease.inOut(k)), y = lerp(GY, top[1], k) - 380 * Math.sin(k * Math.PI); return whiteStick({ x, y, s: S, dir: 1, pose: { lean: 10, armF: [160, 10], armB: [-160, 10], legF: [50, 40], legB: [20, 40] }, face: { eyes: 'wide', mouth: 'big', look: 6 }, faceColor: '#111' }); }
    const pose = Object.assign({}, SEAT, { armF: [30 + Math.sin(t * 6) * 3, 20], lean: 2 + Math.sin(t * 2) }); if (t > E.takeoff + 3.2) pose.armB = [-150, 10 + Math.sin(t * 12) * 24];
    return whiteStick({ x: top[0] - 10, y: top[1] + 6, s: S, dir: 1, pose, face: { eyes: 'happy', mouth: 'big', look: 6 }, faceColor: '#111' });
  }
  const h = hostLook(t), cx = camX(t), nether = inNether(t);
  let sx = h.x - cx, sy = GY, sc = S, al = 1;
  if (nether && t >= E.enter - .7) { const d = ease.inOut(prog(t, E.enter - .7, E.enter)); sc = S * lerp(1, .55, d); sy = GY - 55 * d; al = 1 - .92 * d; }     // into the portal
  if (!nether && t < E.swap + .8) { const d = ease.inOut(prog(t, E.swap, E.swap + .8)); sc = S * lerp(.55, 1, d); sy = GY - 55 * (1 - d); al = .08 + .92 * d; }         // out of the portal
  if (nether && t >= E.enter + .05) return null;
  const carried = (t >= E.pick && t < E.place);
  ctx.save(); ctx.globalAlpha *= al;
  const J = whiteStick({ x: sx, y: sy, s: sc, dir: 1, pose: h.pose, face: h.face, faceColor: '#111', item: ({ hand }) => {
    if (carried) { const k = ease.inOut(prog(t, E.pick, E.pick + .4)); const hx = lerp(BLOCK_X0 - cx, hand[0] + 6, k), hy = lerp(GY, hand[1] + 24, k) - Math.sin(k * Math.PI) * 120; drawDried(hx, hy, 6, 0, 0, 0); }
  } });
  ctx.restore(); return J;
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

// ------------------------------------------------------------------ comment card, credit, transition
function commentCard(t) {
  const a = E.card0, b = E.card1; if (t < a || t > b + .4) return;
  const k = ease.outBack(prog(t, a, a + .4)) * (1 - ease.in(prog(t, b, b + .35)));
  ctx.save(); ctx.translate(540, 275); ctx.scale(k, k); ctx.globalAlpha = clamp(k * 1.5);
  ctx.fillStyle = '#212121'; roundRect(-440, -62, 880, 124, 26); ctx.fill(); ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#6a3fb5'; ctx.beginPath(); ctx.arc(-380, 0, 36, 0, 7); ctx.fill(); text('G', -380, 3, { size: 44, color: '#fff' });
  text('@GardoGang', -320, -22, { size: 34, align: 'left', color: '#fff' }); text('hello make him save a happy gast', -320, 26, { size: 40, align: 'left', color: '#f1f1f1', weight: '600' });
  ctx.restore();
}
function credit(t) { const a = ease.out(prog(t, .6, 1.4)); if (a > 0) mcText('thanks GardoGang', 540, 1560, { k: 3.6, color: '#ffffff', outline: true, alpha: .85 * a }); }
function portalWipe(t) {                                                  // purple portal overlay between the dimensions
  const a = t < E.swap ? ease.in(prog(t, E.enter - .25, E.swap)) : 1 - ease.out(prog(t, E.swap, E.swap + .7)); if (a <= .01) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#2a0a55'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = a * .9; ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 11; j++) drawStrip('portal', t * 1.5 + i * .31 + j * .17, i * 180, j * 180, 181, 181, 10, PORTALT);
  ctx.restore();
}

// ------------------------------------------------------------------ frame
function draw(t) {
  prep();
  const g = gstate(t), cx = camX(t), up = camUp(t), nether = inNether(t), shk = shakeOf(t, [[E.pop, 8, 8], [E.land, 6, 9]]);
  ctx.save(); ctx.translate(shk[0], shk[1]);
  if (nether) { skyN(); spikes(t, GY - 170, 3, .25, '#0b2a36'); spikes(t, GY - 70, 9, .5, '#06202a', 3); cliffsN(t); groundN(t); propsN(t); portal(PORTAL_N, t); }
  else { skyO(t); hillsO(t); tree(520, .5, .55, t); tree(1000, .5, .6, t); tree(1300, .5, .5, t); groundO(t); flowers(t); portal(PORTAL_O, t, up); }
  // the dried ghast block (until it hatches)
  if (t < E.pop) {
    if (nether && t < E.pick) drawDried(BLOCK_X0 - cx, GY, T_BLOCK, 0, 0, 0);
    else if (!nether && t >= E.place) {
      const k = ease.in(prog(t, E.place, E.place + .35)), st = stage(t), lastH = Math.max(...E.hyd.filter(h => t >= h), -1);
      const flash = lastH > 0 && t < lastH + .25 ? .5 * (1 - (t - lastH) / .25) : 0, sh = t >= E.shake0 ? prog(t, E.shake0, E.pop) : 0;
      const hx = lerp(HOST_END + 120, BLOCK_X1, ease.out(prog(t, E.place, E.place + .35))) - cx + Math.sin(t * 61) * 5 * sh, hy = lerp(GY - 150, GY, k) + up;
      drawDried(hx, hy, T_BLOCK, st, Math.sin(t * 55) * .09 * sh, Math.max(0, flash) + .25 * (Math.floor(t * 12) % 2) * sh);
      if (st > 0 && t > E.hyd[1]) sparkles(hx, hy - 70, t, 5, 5, 90, '#9fd3ff');
    }
  }
  if (g) { ctx.save(); drawGhast(t, g); ctx.restore(); }
  const J = drawHost(t, g);
  hearts(t, g);
  if (t >= E.pop && t < E.pop + .9) poof(BLOCK_X1 - cx, GY - 60 + up, E.pop, t, 3, 26, 300);
  if (t >= E.pop_mid && t < E.pop_mid + .9 && g) poof(g.cx, g.cy, E.pop_mid, t, 4, 22, 260);
  if (t >= E.land && t < E.land + .7 && J) poof(J.hip[0] + 20, J.hip[1] + 30, E.land, t, 6, 10, 90);
  if (t >= E.hello && t < E.takeoff && g) sparkles(g.cx, g.cy - 120, t, 7, 6, 160, '#fff4a8');
  ctx.restore();
  const m = nether ? 0 : sunset(t), vg = ctx.createRadialGradient(540, 960, 520, 540, 960, 1350); vg.addColorStop(0, 'rgba(0,10,20,0)'); vg.addColorStop(1, `rgba(0,10,20,${(nether ? .5 : .22 * (1 - m * .5)).toFixed(3)})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  portalWipe(t);
  const bub = (a, b, lines) => { if (J && t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  const p = (id, i, s) => C[id].pauses[i][s], sp = (id, s) => C[id].speech[s];
  bub(sp('k1', 0) - .02, p('k1', 0, 0) + .1, ['Soul Sand Valley.']); bub(p('k1', 0, 1), p('k1', 1, 0) + .1, ['Nothing here but sand,']); bub(p('k1', 1, 1), sp('k1', 1) + .2, ['and silence.']);
  bub(sp('k2', 0) - .02, p('k2', 0, 0) + .1, ['Wait.']); bub(p('k2', 0, 1), sp('k2', 1) + .3, ['What is that?']);
  bub(sp('k3', 0) - .02, p('k3', 0, 0) + .1, ['A dried ghast.']); bub(p('k3', 0, 1), p('k3', 1, 0) + .1, ['Poor little guy.']); bub(p('k3', 1, 1), sp('k3', 1) + .3, ['Come with me.']);
  bub(sp('k4', 0) - .02, p('k4', 0, 0) + .1, ['Water.']); bub(p('k4', 0, 1), sp('k4', 1) + .4, ['Please work.']);
  bub(sp('k5', 0) - .02, sp('k5', 1) + .4, ["It's hatching!"]); bub(sp('k6', 0) - .02, sp('k6', 1) + .5, ['Hello, little one.']);
  bub(sp('k7', 0) - .02, sp('k7', 1) + .5, ['Look at you grow!']); bub(sp('k8', 0) - .02, sp('k8', 1) + .6, ['Ready for a ride?']);
  bub(sp('k9', 0) - .02, p('k9', 0, 0) + .15, ['Thanks, GardoGang!']);
  if (J && t >= E.notice && t < E.notice + .7) { const k = ease.outBack(prog(t, E.notice, E.notice + .2)); mcText('!', J.hd[0] + 10, J.headTop - 50, { k: 14 * k, color: '#ffd84a', outline: true }); }
  if (t >= E.hyd[0] + .1 && t < E.hyd[3] + .5) { const a = prog(t, E.hyd[0] + .1, E.hyd[0] + .4) * (1 - prog(t, E.hyd[3], E.hyd[3] + .5)); mcText('LATER...', 540, 420, { k: 9, color: '#ffffff', outline: true, alpha: a }); }
  commentCard(t); credit(t);
  followButton(t, E.follow, 1130, 'FOLLOW FOR MORE!');
}
