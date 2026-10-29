// Episode 25 - "Happy ghast: the Nether fortress" (Minecraft stickman sketch, sequel to episode 24).
// He rides the happy ghast towards a Nether fortress; three wild ghasts attack. He punches two fireballs back ("Return to Sender"),
// the third fireball bounces off the harness all by itself.  3D box models with the original skins, pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const GY = 1560, T_AD = 13, T_W = 6.5, S = .98;
const RIDER = { x: 400, y: 1000 };                      // the happy ghast (centre of its body)
let ROPE = null, HS = null;
function prep() {
  if (ROPE) return;
  ROPE = canvasOf(16, 16); { const g = ROPE.getContext('2d'); g.fillStyle = '#7a5a35'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#5a3f22'; for (let i = 0; i < 16; i += 4) g.fillRect(i, 0, 1, 16); g.fillStyle = '#e8b830'; g.fillRect(6, 4, 4, 8); }
  HS = makeSprite(['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#ff3b30' });
}

// ------------------------------------------------------------------ background: lava sea, netherrack ceiling, the fortress sliding by
const scroll = (t, par) => t * 90 * par;
function sky() {
  const g = ctx.createLinearGradient(0, 0, 0, H); [[0, '#12060a'], [.35, '#3a0c0c'], [.7, '#6a1608'], [1, '#2a0808']].forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function ceiling(t) {
  const sc = scroll(t, .5), r = rng(20); ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let i = -1; i < 14; i++) { const x = i * 120 - (sc % 120), rows = 1 + Math.floor(rng(i + 40 + Math.floor(sc / 120))() * 3); for (let y = 0; y < rows; y++) ctx.drawImage(tex(y === rows - 1 && ((i + Math.floor(sc / 120)) % 6 === 0) ? 'glowstone' : 'netherrack', 120), x, y * 120); }
  ctx.fillStyle = 'rgba(30,0,0,.5)'; ctx.fillRect(0, 0, W, 420); ctx.restore(); void r;
}
function lava(t) {
  const lt = tint(IMG.lava, '#ffffff'); ctx.save();
  for (let x = 0; x < W + 120; x += 120) for (let y = 1640; y < H + 120; y += 120) drawStrip('lava', t, x, y, 121, 121, 6, lt);
  const g = ctx.createLinearGradient(0, 1600, 0, H); g.addColorStop(0, 'rgba(255,120,30,0)'); g.addColorStop(1, 'rgba(20,0,0,.5)'); ctx.fillStyle = g; ctx.fillRect(0, 1600, W, H - 1600);
  const gl = ctx.createLinearGradient(0, 1150, 0, 1700); gl.addColorStop(0, 'rgba(255,90,20,0)'); gl.addColorStop(1, 'rgba(255,90,20,.35)'); ctx.fillStyle = gl; ctx.fillRect(0, 1150, W, 550); ctx.restore();
}
function fortress(t) {                                                    // far silhouette + a nether-brick bridge with towers, scrolling left
  const a = ease.out(prog(t, E.fort0, E.fort0 + 1.2)); if (a <= 0) return;
  const slide = (1 - a) * 700; ctx.save(); ctx.imageSmoothingEnabled = false;
  const far = scroll(t, .35), mid = scroll(t, .8), blk = 90;
  ctx.fillStyle = '#2a0707';                                              // far towers
  for (const [wx, w, h] of [[-100, 150, 480], [330, 120, 380], [760, 170, 560], [1180, 120, 420], [1560, 150, 500]]) { const x = ((wx - far) % 1800 + 1800) % 1800 - 150 + slide; ctx.fillRect(x, GY - 120 - h, w, h + 400); ctx.fillRect(x - 20, GY - 120 - h - 24, w + 40, 24); }
  const DECK = 1250;                                                      // bridge deck + fence + towers
  for (let k = -1; k < 4; k++) {
    const bx = k * 900 - (mid % 900) + slide;
    for (let i = 0; i < 10; i++) { const x = bx + i * blk; ctx.drawImage(tex('nether', 128), x, DECK, blk + 1, blk * .65); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x, DECK, blk + 1, blk * .65); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeRect(x, DECK, blk, blk * .65); }
    ctx.fillStyle = '#2c0c0c'; for (let i = 0; i < 11; i++) ctx.fillRect(bx + i * blk * .9 - 5, DECK - 80, 10, 80); ctx.fillRect(bx, DECK - 82, blk * 9.9, 12);   // fence
    for (let j = 0; j < 2; j++) { const px = bx + 150 + j * 520; ctx.fillStyle = '#240808'; ctx.fillRect(px, DECK + blk * .65, 56, 520); }                                      // pillars
    const tx = bx + 420; for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) { ctx.drawImage(tex('nether', 128), tx + c * blk, DECK - 80 - (r + 1) * blk, blk + 1, blk + 1); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(tx + c * blk, DECK - 80 - (r + 1) * blk, blk + 1, blk + 1); ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 3; ctx.strokeRect(tx + c * blk, DECK - 80 - (r + 1) * blk, blk, blk); }
    ctx.fillStyle = '#f9a62b'; ctx.fillRect(tx + blk * 1.15, DECK - 80 - 3.4 * blk, blk * .7, blk * .6); ctx.fillStyle = 'rgba(255,170,40,.18)'; ctx.fillRect(tx + blk * .7, DECK - 80 - 4.2 * blk, blk * 1.6, blk * 1.8);   // a lit window
  }
  ctx.restore();
}
function embers(t) { const r = rng(5); ctx.save(); for (let i = 0; i < 36; i++) { const x = r() * W, sp = 40 + r() * 60, ph = r() * 1800, y = H - ((t * sp + ph) % 1800), s = 4 + r() * 6; ctx.globalAlpha = clamp((y - 300) / 700) * .7; ctx.fillStyle = r() < .5 ? '#ffb347' : '#ff6a1a'; ctx.fillRect(x + Math.sin(t + i) * 14, y, s, s); } ctx.restore(); }

// ------------------------------------------------------------------ the happy ghast with the stickman on top
const TENT_A = [[-12, -12, 9], [0, -12, 13], [12, -12, 10], [-12, 0, 14], [0, 0, 8], [12, 0, 12], [-12, 12, 11], [0, 12, 14], [12, 12, 9]];
function happyParts(t, flashBelt) {
  const parts = [{ x0: -16, y0: -16, z0: -16, w: 32, h: 32, d: 32, u: 0, v: 0, img: IMG.happy }];
  TENT_A.forEach(([x, z, len], i) => parts.push({ x0: x - 2, y0: -16 - len, z0: z - 2, w: 4, h: len, d: 4, u: 0, v: 0, img: IMG.happy, region: [100, 40, 12, 20], swingZ: { cx: x, cy: -16, a: Math.sin(t * 2.1 + i * 1.7) * .13 }, swingX: { cy: -16, cz: z, a: Math.cos(t * 1.7 + i) * .13 } }));
  parts.push({ x0: -17, y0: 1, z0: -17, w: 34, h: 5, d: 34, u: 0, v: 0, img: ROPE, region: [0, 0, 16, 16] }); parts.push({ x0: -3, y0: 0, z0: 16.5, w: 6, h: 7, d: 1.5, u: 0, v: 0, img: ROPE, region: [6, 4, 4, 8] });
  return parts;
}
function happyPose(t) { return { cx: RIDER.x + Math.sin(t * .9) * 12, cy: RIDER.y + Math.sin(t * 1.6) * 14, yaw: -26 + Math.sin(t * .8) * 3 }; }
function hproj(p, x, y, z) { const q = rot3([x, y, z], 0, rad(p.yaw), rad(10)); return [p.cx + q[0] * T_AD, p.cy - q[1] * T_AD]; }
const SEAT = { lean: 0, armF: [30, 20], armB: [-20, 30], legF: [86, 6], legB: [76, 6] };
function stickOnTop(t, p) {
  const top = hproj(p, 0, 16, 0), punch = k => t >= E['hit' + k] - .18 && t < E['hit' + k] + .35;
  let pose = Object.assign({}, SEAT, { lean: 2 + Math.sin(t * 2) }), face = { eyes: 'dot', mouth: 'smile', look: 5 };
  if (t < E.spawn[0] - .5) face = { eyes: 'dot', mouth: 'smile', look: 5 };
  else if (t < E.hit1 - .6) face = { eyes: 'wide', mouth: 'o', look: 8 };
  if (t >= E.charge1 && t < E.hit1 - .2) pose = Object.assign({}, SEAT, { lean: -4, armF: [60, 60] });
  for (const k of [1, 2]) if (punch(k)) { const q = ease.out(prog(t, E['hit' + k] - .18, E['hit' + k])), r = ease.inOut(prog(t, E['hit' + k] + .05, E['hit' + k] + .35)); pose = Object.assign({}, SEAT, { lean: lerp(-8, 14, q) * (1 - r), armF: [lerp(-30, 96, q) * (1 - r) + 30 * r, 6], armB: [-30, 20] }); face = { eyes: 'flat', mouth: 'big', look: 8 }; }
  if (t >= E.bounce - .4 && t < E.bounce + .5) { pose = Object.assign({}, SEAT, { armF: [60, 80], armB: [-50, 60] }); face = { eyes: 'wide', mouth: 'o', look: 7 }; }
  if (t >= E.boom3 - .1) { pose = Object.assign({}, SEAT, { armF: [40, 20] }); face = { eyes: 'happy', mouth: 'big', look: 3 }; }
  if (t >= E.hearts) { const pat = Math.sin((t - E.hearts) * 8) * 14; pose = Object.assign({}, SEAT, { lean: 8, armF: [58 + pat, 22], armB: [-15, 28] }); face = { eyes: 'happy', mouth: 'big', look: 3 }; }
  return whiteStick({ x: top[0] - 10, y: top[1] + 6, s: S, dir: 1, pose, face, faceColor: '#111' });
}

// ------------------------------------------------------------------ the wild ghasts
const WILD = [{ x: 870, y: 560, sp: 0 }, { x: 930, y: 930, sp: 1 }, { x: 860, y: 1290, sp: 2 }];
const TENT_W = [[-12, -12, 14], [0, -12, 20], [12, -12, 16], [-12, 0, 22], [0, 0, 12], [12, 0, 19], [-12, 12, 17], [0, 12, 22], [12, 12, 13]];
const T3 = i => [E.charge1, E.charge2, E.charge3][i], SH = i => [E.shoot1, E.shoot2, E.shoot3][i], BOOM = i => [E.boom1, E.boom2, E.boom3][i];
function wstate(i, t) {
  const w = WILD[i], a = ease.out(prog(t, E.spawn[i], E.spawn[i] + .9)); if (a <= 0) return null;
  const boomT = BOOM(i); let cx = lerp(1300, w.x, a) + Math.sin(t * 1.3 + i) * 14, cy = w.y + Math.sin(t * 1.9 + i * 2) * 18, roll = 0, alpha = 1, flash = 0, img = IMG.ghast, yaw = -34 + i * 4;
  const ch = prog(t, T3(i), SH(i));
  if (t >= T3(i)) { cx += Math.sin(t * 60) * 5 * ch; cy += Math.cos(t * 53) * 4 * ch; if (t >= T3(i) + .25 && t < boomT + .6) img = IMG.ghast_s; }
  if (t >= SH(i) && t < SH(i) + .3) cx += 22 * Math.sin(prog(t, SH(i), SH(i) + .3) * Math.PI);
  if (t >= boomT) { const q = t - boomT; img = IMG.ghast_s; roll = rad(-92) * ease.in(prog(q, 0, .6)); cy += 380 * ease.in(prog(q, .05, .75)); cx -= 30 * prog(q, 0, .6); flash = q < .5 ? (Math.floor(q * 14) % 2 ? .65 : .2) : 0; alpha = 1 - prog(q, .55, .85); }
  return { cx, cy, roll, alpha, flash, img, yaw, boomT };
}
function wproj(s, u, v) { const q = rot3([u - 16, 16 - v, 16], s.roll, rad(s.yaw), rad(8)); return [s.cx + q[0] * T_W, s.cy - q[1] * T_W]; }
function drawWild(i, t, s) {
  if (!s || s.alpha <= 0) return;
  const parts = [{ x0: -16, y0: -16, z0: -16, w: 32, h: 32, d: 32, u: 0, v: 0, img: s.img }];
  TENT_W.forEach(([x, z, len], k) => parts.push({ x0: x - 2, y0: -16 - len, z0: z - 2, w: 4, h: len, d: 4, u: 0, v: 0, img: s.img, region: [0, 48, 6, 12], swingZ: { cx: x, cy: -16, a: Math.sin(t * 2.1 + k * 1.7 + i) * .13 } }));
  ctx.save(); ctx.globalAlpha *= s.alpha; drawBoxes(s.cx, s.cy, T_W, parts, { img: s.img, yaw: s.yaw, pitch: 8, roll: s.roll, flash: s.flash, outline: .35 }); ctx.restore();
}
function glowOrb(x, y, r, a = 1) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,220,120,${.9 * a})`); g.addColorStop(.4, `rgba(255,120,20,${.5 * a})`); g.addColorStop(1, 'rgba(255,60,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
function fireball(x, y, s, t) { glowOrb(x, y, s * 1.6); ctx.save(); ctx.translate(x, y); ctx.rotate(t * 6); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('fireball', 128), -s / 2, -s / 2, s, s); ctx.restore(); }
function toast(t) {
  const a = E.toast, b = a + 3.2; if (t < a || t > b + .5) return;
  const k = ease.out(prog(t, a, a + .45)) * (1 - ease.in(prog(t, b, b + .45))), x = lerp(W + 20, 400, k), y = 280, w = 640, h = 150;
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#000'; ctx.fillRect(-4, -4, w + 8, h + 8); ctx.fillStyle = '#313131'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#5a5a5a'; ctx.fillRect(0, 0, w, 6); ctx.fillRect(0, 0, 6, h); ctx.fillStyle = '#1c1c1c'; ctx.fillRect(0, h - 6, w, 6); ctx.fillRect(w - 6, 0, 6, h);
  ctx.fillStyle = '#212121'; ctx.fillRect(22, 28, 96, 96); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('fireball', 128), 30, 36, 80, 80);
  mcText('Advancement Made!', 140, 52, { k: 5.2, align: 'left', color: '#ffff55' }); mcText('Return to Sender', 140, 108, { k: 5.2, align: 'left', color: '#ffffff' }); ctx.restore();
}

// ------------------------------------------------------------------ frame
function draw(t) {
  prep();
  const hp = happyPose(t), shk = shakeOf(t, [[E.hit1, 8, 9], [E.boom1, 16, 6], [E.hit2, 8, 9], [E.boom2, 16, 6], [E.bounce, 6, 10], [E.boom3, 16, 6]]);
  ctx.save(); ctx.translate(shk[0], shk[1]);
  sky(); ceiling(t); fortress(t); lava(t); embers(t);
  const W3 = [0, 1, 2].map(i => wstate(i, t));
  W3.forEach((s, i) => drawWild(i, t, s));
  // happy ghast + rider
  drawBoxes(hp.cx, hp.cy, T_AD, happyParts(t), { img: IMG.happy, yaw: hp.yaw, pitch: 10, outline: .3 });
  const J = stickOnTop(t, hp);
  // fireballs: charge, flight to the rider (or the belt), punch back, return
  const FIST = [hproj(hp, 16, 22, 0)[0] + 130, hproj(hp, 0, 16, 0)[1] - 40], BELT = hproj(hp, 8, 3, 18);
  for (let i = 0; i < 3; i++) {
    const s = W3[i]; if (!s) continue; const mouth = wproj(s, 16, 25), m0 = wproj({ ...s, cx: WILD[i].x, cy: WILD[i].y, roll: 0 }, 16, 25);
    if (t >= T3(i) + .25 && t < SH(i)) { const k = ease.in(prog(t, T3(i) + .25, SH(i))); fireball(mouth[0] - 14, mouth[1] + 4, 16 + 84 * k, t); }
    const hitT = i === 2 ? E.bounce : [E.hit1, E.hit2][i], backT = i === 2 ? E.back3 : [E.back1, E.back2][i], target = i === 2 ? BELT : FIST;
    if (t >= SH(i) && t < hitT) { const k = prog(t, SH(i), hitT); fireball(lerp(m0[0] - 14, target[0], k), lerp(m0[1], target[1], k), 104, t); }
    if (t >= backT && t < BOOM(i)) { const k = prog(t, backT, BOOM(i)), m2 = wproj({ ...s, cx: WILD[i].x, cy: WILD[i].y, roll: 0 }, 16, 25); fireball(lerp(target[0], m2[0] - 10, k), lerp(target[1], m2[1], k), 104, t); }
    if (t >= hitT - .02 && t < hitT + .45) {                                              // impact star at the fist / the belt
      const a = t - hitT; ctx.save(); ctx.globalAlpha = 1 - prog(a, 0, .3); ctx.strokeStyle = i === 2 ? '#ffe9a8' : '#fff'; ctx.lineWidth = 8;
      for (let n = 0; n < 10; n++) { const an = n / 10 * 6.283, r0 = 30 + a * 280, r1 = 70 + a * 480; ctx.beginPath(); ctx.moveTo(target[0] + Math.cos(an) * r0, target[1] + Math.sin(an) * r0); ctx.lineTo(target[0] + Math.cos(an) * r1, target[1] + Math.sin(an) * r1); ctx.stroke(); }
      ctx.restore();
    }
    if (t >= BOOM(i)) { const c = wproj({ ...s, cx: WILD[i].x, cy: WILD[i].y, roll: 0 }, 16, 16); blast(c[0], c[1], BOOM(i), t, [tex('netherrack', 60), tex('glowstone', 60)], 3 + i); }
  }
  if (t >= E.bounce && t < E.bounce + .6) { const a = t - E.bounce; ctx.save(); ctx.fillStyle = `rgba(232,184,48,${(.5 * (1 - a / .6)).toFixed(3)})`; ctx.fillRect(BELT[0] - 70, BELT[1] - 30, 140, 60); ctx.restore(); sparkles(BELT[0], BELT[1], t, 9, 8, 90, '#ffe9a8'); }
  if (t >= E.hearts) {
    const rh = rng(3); ctx.save(); ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < 9; i++) { const age = t - E.hearts - i * .25; if (age < 0) continue; const f = (age % 1.7) / 1.7, hx = hp.cx - 230 + rh() * 460 + Math.sin(age * 4 + i) * 16, hy = hp.cy + 150 - f * 400; ctx.globalAlpha = Math.sin(f * Math.PI); ctx.drawImage(HS, hx, hy, 60, 52); }
    ctx.restore();
  }
  ctx.restore();
  const vg = ctx.createRadialGradient(540, 900, 520, 540, 900, 1300); vg.addColorStop(0, 'rgba(10,0,0,0)'); vg.addColorStop(1, 'rgba(10,0,0,.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  for (const L of [E.boom1, E.boom2, E.boom3]) if (t >= L && t < L + .3) { ctx.fillStyle = `rgba(255,240,210,${(.35 * (1 - (t - L) / .3)).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  const p = (id, i, s) => C[id].pauses[i][s], sp = (id, s) => C[id].speech[s];
  bub(.5, 1.75, ['Back in the Nether.']); bub(2.4, 3.75, ["This time, I'm not alone."]);
  bub(sp('w2', 0) - .02, p('w2', 0, 0) + .1, ['Nether fortress,']); bub(p('w2', 0, 1), sp('w2', 1) + .3, ['straight ahead.']);
  bub(sp('w3', 0) - .02, p('w3', 0, 0) + .1, ['Ghasts!']); bub(p('w3', 0, 1), sp('w3', 1) + .4, ['Hold on, buddy!']);
  bub(sp('w4', 0) - .02, p('w4', 1, 0) + .1, ['Return to sender!']); bub(p('w4', 1, 1) - .05, sp('w4', 1) + .35, ['Return to sender!']);
  bub(sp('w5', 0) - .02, p('w5', 0, 0) + .35, ['Good boy!']);
  toast(t);
  followButton(t, E.follow, 1450, 'FOLLOW FOR MORE!');
}
