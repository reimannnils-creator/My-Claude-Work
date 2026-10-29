// Episode 20 - "Ghast tears" (Minecraft stickman sketch).
// A crying ghast (3D textured box model, tentacles, tears), the stickman comforts it, they are friends - then it shoots,
// he punches the fireball back, it hits the ghast ("Return to Sender") and a ghast tear drops.
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const T = 14;                                          // pixels per texel of the ghast (cube = 32 texels = 448 px)
const GY = 1400, SPOT = 330, S = 1.5;
const FACE = { eyeL: [9, 13], eyeR: [22, 13], mouth: [16, 25] };   // front-face texel coordinates (32x32) of the tear start points / mouth

let BG = null;
// ------------------------------------------------------------------ background
function buildBG() {
  const c = canvasOf(W, H), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const gr = g.createLinearGradient(0, 0, 0, H); [[0, '#0e0408'], [.35, '#2d0a0c'], [.7, '#5c1409'], [1, '#2a0808']].forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const r = rng(20);
  for (const [col, base, amp, seed] of [['#2a0808', 1330, 4, 2], ['#3a0e0b', 1400, 2, 7]]) {            // far hills
    const rr = rng(seed); g.fillStyle = col; for (let x = 0; x < W; x += 60) g.fillRect(x, base - Math.floor(rr() * amp) * 60 - 30, 60, 400);
  }
  for (let x = 0; x < W; x += 120) {                                                                    // ceiling of netherrack with glowstone
    const rows = 1 + Math.floor(r() * 3);
    for (let y = 0; y < rows; y++) { g.drawImage(tex(r() < .12 && y === rows - 1 ? 'glowstone' : 'netherrack', 120), x, y * 120); }
  }
  g.fillStyle = 'rgba(30,0,0,.5)'; g.fillRect(0, 0, W, 420);
  return c;
}
function drawLava(t) {
  const lt = tint(IMG.lava, '#ffffff');
  for (let x = 0; x < W; x += 120) for (let y = 1520; y < H; y += 120) drawStrip('lava', t, x, y, 121, 121, 6, lt);
  const g = ctx.createLinearGradient(0, 1500, 0, H); g.addColorStop(0, 'rgba(255,120,30,.0)'); g.addColorStop(1, 'rgba(20,0,0,.55)'); ctx.fillStyle = g; ctx.fillRect(0, 1500, W, H - 1500);
  const glow = ctx.createLinearGradient(0, 1000, 0, 1560); glow.addColorStop(0, 'rgba(255,90,20,0)'); glow.addColorStop(1, 'rgba(255,90,20,.35)'); ctx.fillStyle = glow; ctx.fillRect(0, 1000, W, 560);
}
function ledge() {
  ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let x = 0; x < 600; x += 120) for (let y = GY; y < GY + 240; y += 120) {
    if (y > GY && x > 360) continue;
    ctx.drawImage(tex('netherrack', 120), x, y); ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x, y, 120, 120); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(x, y, 120, 3);
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 3; ctx.strokeRect(x, y, 120, 120);
  }
  ctx.restore();
}
function embers(t) {
  const r = rng(5); ctx.save();
  for (let i = 0; i < 36; i++) { const x = r() * W, sp = 40 + r() * 60, ph = r() * 1800, y = H - ((t * sp + ph) % 1800), s = 4 + r() * 6; ctx.globalAlpha = clamp((y - 300) / 700) * .7; ctx.fillStyle = r() < .5 ? '#ffb347' : '#ff6a1a'; ctx.fillRect(x + Math.sin(t + i) * 14, y, s, s); }
  ctx.restore();
}

// ------------------------------------------------------------------ the ghast
const TENT = [[-12, -12, 14], [0, -12, 20], [12, -12, 16], [-12, 0, 22], [0, 0, 12], [12, 0, 19], [-12, 12, 17], [0, 12, 22], [12, 12, 13]];
function gpose(t) {
  const ap = ease.inOut(prog(t, E.happy, E.pet + .7));
  let cx = lerp(720, 600, ap), cy = lerp(740, 830, ap) + Math.sin(t * 1.6) * 16, yaw = -32 + Math.sin(t * .8) * 4, roll = 0, alpha = 1, flash = 0, img = IMG.ghast;
  const charge = prog(t, E.charge0, E.shoot);
  if (t >= E.charge0) { cx += Math.sin(t * 60) * 6 * charge; cy += Math.cos(t * 53) * 5 * charge; if (t >= E.charge0 + .25 && t < E.back0 + .55) img = IMG.ghast_s; yaw = lerp(yaw, -24, charge); }
  if (t >= E.shoot && t < E.shoot + .3) cx += 26 * Math.sin(prog(t, E.shoot, E.shoot + .3) * Math.PI);                     // recoil
  if (t >= E.hit && t < E.boom) flash = 0;
  if (t >= E.boom) {
    const a = t - E.boom; img = IMG.ghast_s; roll = rad(-92) * ease.in(prog(a, 0, .6)); cy += 400 * ease.in(prog(a, .05, .75)); cx -= 40 * prog(a, 0, .6);
    flash = a < .5 ? (Math.floor(a * 14) % 2 ? .65 : .2) : 0; alpha = 1 - prog(a, .55, .85);
  }
  return { cx, cy, yaw, roll, alpha, flash, img };
}
const proj = (p, u, v) => { const q = rot3([(u - 16) * 1, 16 - v, 16], p.roll, rad(p.yaw), rad(8)); return [p.cx + q[0] * T, p.cy - q[1] * T]; };
function drawGhast(t, p) {
  if (p.alpha <= 0) return null;
  const parts = [{ x0: -16, y0: -16, z0: -16, w: 32, h: 32, d: 32, u: 0, v: 0 }];
  TENT.forEach(([x, z, len], i) => {
    const sw = Math.sin(t * 2.1 + i * 1.7) * .13, sw2 = Math.cos(t * 1.7 + i) * .13;
    parts.push({ x0: x - 2, y0: -16 - len, z0: z - 2, w: 4, h: len, d: 4, u: 0, v: 0, region: [100, 40, 12, 20], swingZ: { cx: x, cy: -16, a: sw }, swingX: { cy: -16, cz: z, a: sw2 } });
  });
  ctx.save(); ctx.globalAlpha *= p.alpha;
  const r = drawBoxes(p.cx, p.cy, T, parts, { img: p.img, yaw: p.yaw, pitch: 8, roll: p.roll, flash: p.flash, outline: .3 });
  ctx.restore();
  return r;
}
function ghastFace(t, p) {                              // face decorations drawn on the front plane: happy eyes + smile, tears
  const f = (u, v) => proj(p, u, v), happy = t >= E.happy && t < E.charge0 + .2;
  if (happy) {
    const a = ease.out(prog(t, E.happy, E.happy + .25));
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#efe9e9';
    for (const [u0, v0, u1, v1] of [[4.5, 9, 14, 14], [17.5, 9, 27, 14], [11, 22.5, 21, 28]]) { const A = f(u0, v0), B = f(u1, v0), Cc = f(u1, v1), D = f(u0, v1); ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.lineTo(...Cc); ctx.lineTo(...D); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = '#3a2a2a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    for (const cu of [9.5, 22.5]) { ctx.beginPath(); for (let k = 0; k <= 8; k++) { const th = Math.PI * (1.05 + k / 8 * .9); const q = f(cu + Math.cos(th) * 3.6, 12 + 3.2 + Math.sin(th) * 3.2); k ? ctx.lineTo(...q) : ctx.moveTo(...q); } ctx.stroke(); }
    ctx.beginPath(); for (let k = 0; k <= 8; k++) { const th = Math.PI * (.1 + k / 8 * .8); const q = f(16 + Math.cos(th) * 4.5, 23.8 + Math.sin(th) * 3); k ? ctx.lineTo(...q) : ctx.moveTo(...q); } ctx.stroke();
    ctx.restore();
  }
}
function tears(t) {
  if (t < E.tears) return;
  const end = E.happy + .1; ctx.save(); ctx.imageSmoothingEnabled = false;
  for (const [eye, off] of [[FACE.eyeL, 0], [FACE.eyeR, .17]]) {
    for (let k = 0; ; k++) {
      const ts = E.tears + off + k * .34; if (ts > end) break; const age = t - ts; if (age < 0 || age > 1.7) continue;
      const q = proj(gpose(ts), eye[0], eye[1]), y = q[1] + 120 * age + 520 * age * age * .5, x = q[0] + Math.sin(age * 3 + k) * 5, a = Math.min(1, age * 6) * (1 - prog(age, 1.3, 1.7));
      if (y > 1520) continue; ctx.globalAlpha = a; ctx.fillStyle = '#3F76E4'; ctx.fillRect(x - 10, y - 6, 20, 32); ctx.fillStyle = '#8fb8ff'; ctx.fillRect(x - 4, y, 7, 12);
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ stickman
const IDLE = { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
function hostLook(t) {
  let x = SPOT, pose = IDLE, face = { eyes: 'dot', mouth: 'flat', look: 7 };
  if (t < E.walk0) return null;
  if (t < E.arrive) { const k = prog(t, E.walk0, E.arrive), w = Math.sin(t * 9.6); x = lerp(-150, SPOT, ease.out(k)); pose = { lean: 5, air: Math.abs(w) * 3, armF: [12 + w * 28, 18], armB: [-12 - w * 28, 18], legF: [w * 30, 0], legB: [-w * 30, 0] }; face = { eyes: 'dot', mouth: 'smile', look: 5 }; }
  else if (t < E.arms) { pose = { lean: 3 + Math.sin(t * 2) * 1.2, armF: [10, 20], armB: [-10, 20], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'o', look: 7 }; }
  else if (t < E.happy) { const k = ease.out(prog(t, E.arms, E.arms + .35)); pose = { lean: 2, armF: [lerp(10, 135, k), 6], armB: [lerp(-10, -60, k), 10], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'smile', look: 7 }; }
  else if (t < E.charge0) { const hop = Math.abs(Math.sin((t - E.happy) * 5)) * 18 * (t > E.pet ? 1 : .4); pose = { lean: 0, air: hop / 1.5, armF: [165, 4], armB: [-30, 14], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  else if (t < E.punch0) { const k = ease.out(prog(t, E.charge0 + .3, E.charge0 + .55)); x = SPOT - 36 * k; pose = { lean: -8 * k, armF: [lerp(165, 120, k), 40 * k], armB: [-60 * k, 40 * k], legF: [10, 14 * k], legB: [-14, 0] }; face = { eyes: 'wide', mouth: 'o', look: 7 }; }
  else if (t < E.hit + .2) { const k = ease.out(prog(t, E.punch0, E.hit)); x = SPOT - 36 + 70 * k; pose = { lean: lerp(-14, 14, k), armF: [lerp(-50, 98, k), 6], armB: [-40, 20], legF: [lerp(10, 36, k), 0], legB: [-34, 10] }; face = { eyes: 'flat', mouth: 'big', look: 8 }; }
  else { const k = ease.inOut(prog(t, E.hit + .2, E.boom + .8)); x = lerp(SPOT + 34, SPOT, k); pose = { lean: lerp(8, 14, k), armF: [lerp(98, 40, k), lerp(6, 30, k)], armB: [-14, 20], legF: [lerp(24, 4, k), 0], legB: [-6, 0] }; face = t > E.boom + .6 ? { eyes: 'dot', mouth: 'frown', look: 3 } : { eyes: 'wide', mouth: 'o', look: 8 }; }
  return { x, pose, face };
}
E.punch0 = E.shoot + 0.2;
function stickDraw(t) {
  const h = hostLook(t); if (!h) return null;
  const J = whiteStick({ x: h.x, y: GY - 2, s: S, dir: 1, pose: h.pose, face: h.face, faceColor: '#111', item: ({ hand }) => {
    if (t >= E.pick) { ctx.imageSmoothingEnabled = false; ctx.save(); ctx.translate(hand[0] + 8, hand[1] - 6); ctx.rotate(Math.sin(t * 2) * .05); ctx.drawImage(tex('tear', 128), -34, -50, 84, 84); ctx.restore(); }
  } });
  return J;
}

// ------------------------------------------------------------------ fireball, items, toast
function glowOrb(x, y, r, a = 1) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,220,120,${.9 * a})`); g.addColorStop(.4, `rgba(255,120,20,${.5 * a})`); g.addColorStop(1, 'rgba(255,60,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
function fireball(x, y, s, t) { glowOrb(x, y, s * 1.6); ctx.save(); ctx.translate(x, y); ctx.rotate(t * 6); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('fireball', 128), -s / 2, -s / 2, s, s); ctx.restore(); }
function toast(t) {
  const a = E.toast, b = C.l5.end + .3;
  if (t < a || t > b + .5) return;
  const k = ease.out(prog(t, a, a + .45)) * (1 - ease.in(prog(t, b, b + .45))), x = lerp(W + 20, 400, k), y = 300, w = 640, h = 150;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#000'; ctx.fillRect(-4, -4, w + 8, h + 8); ctx.fillStyle = '#313131'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#5a5a5a'; ctx.fillRect(0, 0, w, 6); ctx.fillRect(0, 0, 6, h); ctx.fillStyle = '#1c1c1c'; ctx.fillRect(0, h - 6, w, 6); ctx.fillRect(w - 6, 0, 6, h);
  ctx.fillStyle = '#212121'; ctx.fillRect(22, 28, 96, 96); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('fireball', 128), 30, 36, 80, 80);
  mcText('Advancement Made!', 140, 52, { k: 5.2, align: 'left', color: '#ffff55' }); mcText('Return to Sender', 140, 108, { k: 5.2, align: 'left', color: '#ffffff' });
  ctx.restore();
}

// ------------------------------------------------------------------ frame
function draw(t) {
  if (!BG) BG = buildBG();
  const gp = gpose(t), shk = shakeOf(t, [[E.hit, 9, 9], [E.boom, 20, 6]]);
  const z = 1 + .06 * prog(t, 0, C.l1.end) * (1 - prog(t, C.l2.start, C.l2.start + 1.2));
  ctx.save(); ctx.translate(540 + shk[0], 900 + shk[1]); ctx.scale(z, z); ctx.translate(-540, -900);
  ctx.drawImage(BG, 0, 0); drawLava(t); embers(t); ledge();
  const gr = drawGhast(t, gp);
  if (gr) { tears(t); ghastFace(t, gp); }
  const J = stickDraw(t);
  // charging orb, flights
  const mouth = proj(gp, FACE.mouth[0], FACE.mouth[1]);
  if (t >= E.charge0 + .2 && t < E.shoot) { const k = ease.in(prog(t, E.charge0 + .2, E.shoot)); fireball(mouth[0] - 20, mouth[1] + 4, 20 + 120 * k, t); }
  const fistX = SPOT + 34 + 150, fistY = GY - 1.5 * 100 - 20, startX = proj(gpose(E.shoot), FACE.mouth[0], FACE.mouth[1]);
  if (t >= E.shoot && t < E.hit) { const k = prog(t, E.shoot, E.hit); fireball(lerp(startX[0] - 20, fistX, k), lerp(startX[1], fistY, k), 150, t); }
  if (t >= E.back0 && t < E.boom) { const k = prog(t, E.back0, E.boom), m2 = proj(gpose(E.boom), FACE.mouth[0], FACE.mouth[1]); fireball(lerp(fistX, m2[0] - 10, k), lerp(fistY, m2[1], k), 150, t); }
  if (t >= E.hit - .02 && t < E.hit + .45) {                                         // punch impact
    const a = t - E.hit; ctx.save(); ctx.globalAlpha = 1 - prog(a, 0, .3); ctx.strokeStyle = '#fff'; ctx.lineWidth = 8;
    for (let i = 0; i < 10; i++) { const an = i / 10 * 6.283, r0 = 40 + a * 300, r1 = 80 + a * 520; ctx.beginPath(); ctx.moveTo(fistX + Math.cos(an) * r0, fistY + Math.sin(an) * r0); ctx.lineTo(fistX + Math.cos(an) * r1, fistY + Math.sin(an) * r1); ctx.stroke(); }
    ctx.restore();
  }
  if (t >= E.boom) { const m2 = proj(gpose(E.boom), 16, 16); blast(m2[0], m2[1], E.boom, t, [tex('netherrack', 60), tex('glowstone', 60)], 3); }
  // the tear drops from the dead ghast into his hand
  if (t >= E.drop && t < E.pick) {
    const k = prog(t, E.drop, E.pick), h = hostLook(t), from = proj(gpose(E.boom + .4), 16, 16), hx = (h ? h.x : SPOT) + 100, hy = GY - 170;
    const x = lerp(from[0], hx, ease.inOut(k)), y = lerp(from[1], hy, ease.in(k)) - Math.sin(k * Math.PI) * 120;
    ctx.imageSmoothingEnabled = false; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 8) * .3); ctx.drawImage(tex('tear', 128), -42, -42, 84, 84); ctx.restore(); sparkles(x, y, t, 4, 6, 70, '#9fd3ff');
  }
  if (t >= E.pick && t < E.pick + .8) sparkles(SPOT + 120, GY - 190, t, 9, 8, 90, '#9fd3ff');
  if (t >= E.happy && t < E.charge0 + .1) {                                          // friendship hearts
    const rh = rng(3); ctx.save(); ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < 9; i++) { const age = (t - E.happy - i * .22); if (age < 0) continue; const f = (age % 1.6) / 1.6, hx = gp.cx - 260 + rh() * 460 + Math.sin(age * 4 + i) * 20, hy = gp.cy + 160 - f * 380; ctx.globalAlpha = Math.sin(f * Math.PI); drawPixels(HEART_SPR(), hx, hy, 52, 46); }
    ctx.restore();
  }
  ctx.restore();
  const vg = ctx.createRadialGradient(540, 900, 520, 540, 900, 1300); vg.addColorStop(0, 'rgba(10,0,0,0)'); vg.addColorStop(1, 'rgba(10,0,0,.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (t >= E.boom && t < E.boom + .35) { ctx.fillStyle = `rgba(255,240,210,${(.5 * (1 - (t - E.boom) / .35)).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  // bubbles
  if (J) {
    const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
    bub(C.l2.speech[0] - .02, P2(0, 0), ['Hey, buddy.']); bub(P2(0, 1), P2(1, 0), ["It's okay."]); bub(P2(1, 1), C.l2.speech[1] + .2, ["I'm here for you."]);
    bub(C.l3.speech[0] - .02, P3(0, 0) + .1, ['See?']); bub(P3(0, 1), C.l3.speech[1] + .3, ["We're friends now!"]);
    bub(C.l4.speech[0] - .02, C.l4.speech[1] + .5, ['Uh oh.']);
    bub(C.l5.speech[0] - .02, P5(0, 0) + .1, ['Sorry, buddy.']);
  }
  toast(t);
  followButton(t, E.follow, 650, 'FOLLOW FOR MORE!');
}
const P2 = (i, s) => C.l2.pauses[i][s], P3 = (i, s) => C.l3.pauses[i][s], P5 = (i, s) => C.l5.pauses[i][s];
let HS = null; const HEART_SPR = () => HS || (HS = makeSprite(['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#ff3b30' }));
