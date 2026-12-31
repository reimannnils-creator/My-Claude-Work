// Episode 19 - "Fall challenge" (Minecraft stickman sketch).
// The stickman drops from 3, 10, 22 and 23 blocks (fall damage = ceil(distance - 3) half-hearts, computed below), dies at 23,
// then survives a 100-block fall with a water bucket.  Hay (-80 %) and slime (no damage, bounces) get a quick mention.
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const G_FALL = 104;                                   // blocks / s^2, same value as in build_audio.py
const SX = 620;                                       // where he stands
const MAXHP = 20;
const dmgOf = h => Math.max(0, Math.ceil(h - 3));
console.assert(dmgOf(3) === 0 && dmgOf(10) === 7 && dmgOf(22) === 19 && dmgOf(23) === 20);

// ------------------------------------------------------------------ the attempts (state machine of the body)
const STAND = [
  { h: 3, rise: null, fall: E.fall3, land: E.land3 },
  { h: 10, rise: [E.up10_0, E.up10_1], fall: E.fall10, land: E.land10 },
  { h: 22, rise: [E.up22_0, E.up22_1], fall: E.fall22, land: E.land22 },
  { h: 23, rise: [E.up23_0, E.up23_1], fall: E.fall23, land: E.land23 },
  { h: 100, rise: [E.up100_0, E.up100_1], fall: E.fall100, land: E.land100 },
];
function body(t) {
  let seg = STAND[0]; for (const s of STAND) if (t >= (s.rise ? s.rise[0] : -1)) seg = s;
  const { h, rise, fall, land } = seg;
  if (t < fall) {
    const hh = rise && t < rise[1] ? h * ease.inOut(prog(t, rise[0], rise[1])) : h;
    return { mode: rise && t < rise[1] ? 'rise' : 'stand', feet: hh, tower: hh, seg };
  }
  if (t < land) { const tau = t - fall; return { mode: 'fall', feet: Math.max(0, h - .5 * G_FALL * tau * tau), tower: tau < .1 ? h * (1 - tau / .1) : 0, tau, seg }; }
  return { mode: 'ground', feet: 0, tower: 0, since: t - land, seg };
}
const HEALTH = t => {                                  // health points (0..20)
  if (t < E.land10) return MAXHP;
  if (t < E.heal0) return MAXHP - dmgOf(10);
  if (t < E.land22) return lerp(MAXHP - dmgOf(10), MAXHP, prog(t, E.heal0, E.heal0 + .6));
  if (t < E.up23_0) return MAXHP - dmgOf(22);
  if (t < E.land23) return lerp(MAXHP - dmgOf(22), MAXHP, prog(t, E.up23_0, E.up23_1));
  if (t < E.died + .1) return MAXHP - dmgOf(23);       // 20 - 20 = 0
  return t < C.g4.start ? 0 : MAXHP;
};
// camera: ground line (screen y) and block size
const HC = [[0, 3], [E.up10_0, 3], [E.up10_1, 10], [E.up22_0, 10], [E.up22_1, 22], [E.up23_0, 22], [E.up23_1, 23]];
function hcam(t) { let v = 3; for (let i = 0; i < HC.length - 1; i++) if (t >= HC[i][0] && t < HC[i + 1][0]) v = lerp(HC[i][1], HC[i + 1][1], ease.inOut(prog(t, HC[i][0], HC[i + 1][0]))); if (t >= HC[HC.length - 1][0]) v = 23; return v; }
function camera(t) {
  const Bs = Math.min(110, 1230 / (hcam(t) + 4)), b = body(t);
  const wF = ease.inOut(prog(t, E.up100_0 - .15, E.up100_0 + .3)), wE = ease.inOut(prog(t, E.land100 + .3, E.land100 + 1.1));
  const Bc = lerp(Bs, 60, wF), Gc = lerp(1560, 1200 + b.feet * 60, wF);
  return { B: lerp(Bc, 110, wE), G: lerp(Gc, 1500, wE), feet: b.feet };
}

// ------------------------------------------------------------------ drawing
let GRASS = null, WATERT = null, HEART = {};
const sy = (h, cam) => cam.G - h * cam.B;
function sky(t, cam) {
  const alt = clamp(cam.feet / 100), top = [lerp(79, 14, alt) | 0, lerp(155, 26, alt) | 0, lerp(255, 96, alt) | 0], bot = [207, 234, 255];
  const g = ctx.createLinearGradient(0, 0, 0, cam.G); g.addColorStop(0, `rgb(${top})`); g.addColorStop(1, `rgb(${bot})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(77); ctx.fillStyle = 'rgba(255,255,255,.88)';
  for (let i = 0; i < 26; i++) {                                // blocky clouds at fixed world heights
    const wx = r() * 1400 - 150, wh = 7 + r() * 90, w = 3 + Math.floor(r() * 3), y = sy(wh, cam), s = cam.B;
    if (y < -200 || y > H + 100) continue;
    const cx = (wx + t * (4 + (i % 4) * 2)) % 1500 - 200;
    [[0, 1, w, 1], [1, 0, w - 2, 1], [0, 2, w - 1, 1]].forEach(([dx, dy, ww, hh]) => ctx.fillRect(cx + dx * s, y + dy * s * .75, ww * s, hh * s * .75));
  }
}
function ruler(t, cam, b) {
  const x = 150; ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 4;
  const top = Math.ceil((cam.G) / cam.B) + 2;
  ctx.beginPath(); ctx.moveTo(x, cam.G); ctx.lineTo(x, Math.max(-50, cam.G - top * cam.B)); ctx.stroke();
  const step = cam.B < 20 ? 10 : cam.B < 60 ? 5 : 1;
  for (let h = 0; h <= top; h += step) {
    if (h > 100) continue; const y = sy(h, cam); if (y < 280 || y > cam.G + 4) continue;
    const key = [3, 10, 22, 23, 100].includes(h);
    ctx.beginPath(); ctx.moveTo(x - (h % 5 === 0 ? 24 : 14), y); ctx.lineTo(x, y); ctx.stroke();
    if (h % 5 === 0 || cam.B > 70 || key) mcText(String(h), x - 34, y, { k: 3.6, align: 'right', color: key ? '#ffd84a' : '#ffffff', outline: true });
  }
  ctx.restore();
}
function ground(t, cam) {
  if (!GRASS) { GRASS = canvasOf(16, 16); GRASS.getContext('2d').drawImage(tint(IMG.gtop, '#79C05A'), 0, 0); }
  const T = Math.max(20, cam.B), s = Math.ceil(T), poolX0 = SX - 1.5 * cam.B, poolX1 = SX + 1.5 * cam.B, poolOn = t >= E.land100 - .14;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  const pool = [];
  for (let y = cam.G, row = 0; y < H + s; y += cam.B, row++) for (let x = (SX % cam.B) - cam.B * 8; x < W; x += cam.B) {
    if (poolOn && row === 0 && x + cam.B / 2 > poolX0 && x + cam.B / 2 < poolX1) { pool.push(x); continue; }
    ctx.drawImage(row === 0 ? tex('grass', 128, GRASS) : tex('dirt', 128), x, y, cam.B + 1, cam.B + 1);
    ctx.fillStyle = `rgba(0,0,0,${row === 0 ? 0 : .22})`; ctx.fillRect(x, y, cam.B + 1, cam.B + 1); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, y, cam.B + 1, 3);
  }
  if (poolOn) {                                                       // the water source the bucket makes (sunk into the grass row)
    const k = ease.outBack(prog(t, E.land100 - .14, E.land100 - .02));
    for (const x of pool) { ctx.drawImage(tex('dirt', 128), x, cam.G, cam.B + 1, cam.B + 1); drawStrip('water', t, x, cam.G + cam.B * (1 - k), cam.B + 1, cam.B * k + 1, 8, WATERT, .9); }
  }
  ctx.restore();
}
function tower(t, cam, b) {
  if (b.tower <= .02) return;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  const n = Math.ceil(b.tower), x0 = SX - cam.B / 2;
  for (let i = 0; i < n; i++) {
    const top = sy(i + 1, cam), full = Math.min(1, b.tower - i), y = cam.G - (i + full) * cam.B;
    ctx.drawImage(tex('bricks', 128), x0, y, cam.B + 1, cam.B * full + 1);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x0 + cam.B * .82, y, cam.B * .18 + 1, cam.B * full + 1);
    ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = Math.max(2, cam.B / 28); ctx.strokeRect(x0, y, cam.B, cam.B * full); void top;
  }
  ctx.restore();
}
const IDLE = { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
function stickPose(t, b, hp) {
  let pose = IDLE, face = { eyes: 'dot', mouth: 'smile', look: 0 };
  if (b.mode === 'rise') { const w = Math.sin(t * 22); pose = { lean: 3, air: 0, armF: [20 + w * 14, 30], armB: [-20 - w * 14, 30], legF: [8, 0], legB: [-8, 0] }; face = { eyes: 'wide', mouth: 'o', look: 3 }; }
  else if (b.mode === 'fall') { const w = Math.sin(t * 40); pose = { lean: 8, air: 0, armF: [150 + w * 12, 10], armB: [-150 - w * 12, 10], legF: [28 + w * 10, 12], legB: [-24 - w * 10, 12] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  else if (b.mode === 'stand') { pose = Object.assign({}, IDLE, { lean: 3 + Math.sin(t * 3) * 1.2 }); if (b.seg.h >= 10) { pose.legF = [6, 0]; face = { eyes: 'wide', mouth: 'flat', look: 4 }; } }
  else if (b.mode === 'ground') { face = hp > 0 && hp < 6 ? { eyes: 'wide', mouth: 'frown', look: 0 } : { eyes: 'dot', mouth: 'smile', look: 0 }; }
  return { pose, face };
}
function hearts(t) {
  const hp = HEALTH(t), sinceHurt = Math.min(t - E.land10, t - E.land22, t - E.land23), heal = t > E.heal0 && t < E.heal0 + .8 || t > E.up23_0 && t < E.up23_1 + .3 || (t > E.up22_0 && t < E.up22_1);
  const flash = [E.land10, E.land22, E.land23].some(L => t >= L && t < L + .35) ? .6 * (Math.floor((t % .2) / .1) === 0 ? 1 : .3) : 0;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  if (!HEART.c) { HEART.c = IMG.heart_c; }
  for (let i = 0; i < 10; i++) {
    const x = 270 + i * 54, y = 300 + (hp > 0 && hp <= 4 ? Math.sin(t * 40 + i * 2) * 3 : 0);
    ctx.drawImage(IMG.heart_c, x, y, 54, 54);
    if (hp >= 2 * i + 2) ctx.drawImage(IMG.heart_f, x, y, 54, 54); else if (hp >= 2 * i + 1) ctx.drawImage(IMG.heart_h, x, y, 54, 54);
    if (flash) { ctx.fillStyle = `rgba(255,255,255,${flash * .5})`; ctx.fillRect(x + 4, y + 4, 46, 46); }
    if (heal && hp < MAXHP && hp >= 2 * i) { ctx.fillStyle = 'rgba(124,255,107,.0)'; }
  }
  ctx.restore(); void sinceHurt;
  return hp;
}
function draw(t) {
  if (!WATERT) WATERT = tint(IMG.water, '#3F76E4');
  const cam = camera(t), b = body(t), dead = t >= E.land23 && t < C.g4.start;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const shk = shakeOf(t, [[E.land10, 12, 8], [E.land22, 16, 8], [E.land23, 22, 7], [E.land100, 10, 8]]);
  ctx.save(); ctx.translate(shk[0], shk[1]);
  sky(t, cam); ruler(t, cam, b); ground(t, cam);
  // dashed line + label at the height he stands at
  if (b.mode === 'stand' && b.tower > 2.5 || b.mode === 'stand' && b.seg.h === 3) {
    const y = sy(b.tower, cam); ctx.save(); ctx.strokeStyle = 'rgba(255,216,74,.9)'; ctx.lineWidth = 4; ctx.setLineDash([16, 14]); ctx.beginPath(); ctx.moveTo(150, y); ctx.lineTo(W - 40, y); ctx.stroke(); ctx.restore();
    mcText(`${b.seg.h} BLOCKS`, W - 60, y - 34, { k: 5.5, align: 'right', color: '#ffd84a', outline: true });
  }
  tower(t, cam, b);
  // ----- stickman
  const S = cam.B * 2.1 / 222, feetY = sy(b.feet, cam), landed = b.mode === 'ground' ? b.since : 99;
  let J = null;
  if (!dead) {
    const { pose, face } = stickPose(t, b, HEALTH(t));
    let bounce = 0;
    if (t >= E.slime) { const q = t - E.slime; bounce = Math.abs(Math.sin(q * 5.2)) * 170 * Math.exp(-q * .8) * (1 - prog(t, E.follow + .5, E.follow + .9)); }
    const squash = b.mode === 'ground' && landed < .2 ? 1 - .14 * Math.sin(landed / .2 * Math.PI) : 1;
    if (t >= C.g4.start - .02 || t < E.land23) {
      ctx.save(); if (squash < 1) { ctx.translate(SX, feetY); ctx.scale(1 + (1 - squash) * .6, squash); ctx.translate(-SX, -feetY); }
      J = whiteStick({ x: SX, y: feetY - bounce * cam.B / 110, s: S, dir: 1, pose, face, faceColor: '#111', item: ({ hand }) => {
        if (t >= E.bucket && t < E.land100 && t >= C.g4.start) { ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('bucket', 128), hand[0] - 6, hand[1] - cam.B * .62, cam.B * .8, cam.B * .8); }
      } });
      ctx.restore();
    }
  } else {
    if (!SAVED_J) SAVED_J = stickJoints({ x: SX, y: sy(0, camera(E.land23)), s: camera(E.land23).B * 2.1 / 222, dir: 1, pose: { lean: 6, air: 0, armF: [150, 10], armB: [-150, 10], legF: [28, 12], legB: [-24, 12] } });
    ragdoll(t, E.land23, SAVED_J, 0, 0, 12);
  }
  // fx
  const fxAt = (L, col, n) => { const age = t - L; if (age < 0 || age > .9) return; const r = rng(Math.floor(L * 10)); for (let i = 0; i < n; i++) { const a = -Math.PI * (.1 + .8 * r()), v = 200 + r() * 520, s = 10 + r() * 12; ctx.globalAlpha = 1 - age / .9; ctx.fillStyle = col; ctx.fillRect(SX + Math.cos(a) * v * age, camera(L).G + Math.sin(a) * v * age + 900 * age * age - 8, s, s); } ctx.globalAlpha = 1; };
  fxAt(E.land3, '#8a6a42', 8); fxAt(E.land10, '#8a6a42', 12); fxAt(E.land22, '#8a6a42', 18); fxAt(E.land23, '#8a6a42', 22); fxAt(E.land100, '#6ea0ff', 30);
  ctx.restore();
  // ----- HUD
  const hp = hearts(t);
  const fallLabel = (L, h) => { if (t >= L && t < L + 1.1) { const k = ease.outBack(prog(t, L, L + .25)), dmg = dmgOf(h); mcText(dmg ? `-${dmg}` : '-0', SX + 190, camera(L).G - cam.B * 2.8 - (t - L) * 90, { k: 11 * k, color: dmg ? '#ff4040' : '#7CFF6B', outline: true, alpha: 1 - prog(t, L + .6, L + 1.1) }); } };
  fallLabel(E.land3, 3); fallLabel(E.land10, 10); fallLabel(E.land22, 22);
  if (t >= E.land100) { const k = ease.outBack(prog(t, E.land100, E.land100 + .25)); mcText('-0', SX + 190, 1300 - (t - E.land100) * 60, { k: 11 * k, color: '#7CFF6B', outline: true, alpha: 1 - prog(t, E.land100 + 1.2, E.land100 + 1.8) }); }
  mcText('FALL CHALLENGE', 540, 215, { k: 9 * (.88 + .12 * ease.outBack(prog(t, 0, .4))), color: '#ffffff', outline: true });
  // bubbles
  if (J) {
    const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
    bub(.9, 1.5, ['Challenge!']); bub(1.95, 4.5, ['How far can I fall', 'and still survive?']);
    bub(5.7, 6.4, ['Three blocks?']); bub(6.65, 7.1, ['Free.']); bub(7.8, 8.4, ['Ten blocks?']); bub(8.75, 9.3, ['Ouch.']);
    bub(9.78, 10.3, ['Twenty-two blocks?']); bub(10.98, 11.8, ['Half a heart!']); bub(12.15, E.fall23, ['Twenty-three blocks...']);
    bub(C.g4.speech[0], P4(0, 0) + .1, ['New plan!']); bub(P4(0, 1), P4(1, 0), ['One water bucket,']); bub(P4(1, 1), E.fall100, ['from a hundred', 'blocks up.']);
    bub(E.zero, E.zero + 1.1, ['Zero damage!']);
  }
  // death screen
  if (t >= E.died && t < E.died_end + .4) {
    const a = ease.out(prog(t, E.died, E.died + .4)) * (1 - prog(t, E.died_end, E.died_end + .4));
    ctx.fillStyle = `rgba(150,10,10,${(.55 * a).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
    mcText('You died!', 540, 780, { k: 17 * (.9 + .1 * a), color: '#ffffff', outline: true, alpha: a });
    ctx.save(); ctx.globalAlpha = a; for (const [y, lab] of [[1000, 'Respawn'], [1130, 'Title Screen']]) { ctx.fillStyle = '#000'; ctx.fillRect(290, y - 54, 500, 108); ctx.fillStyle = '#6f6f6f'; ctx.fillRect(296, y - 48, 488, 96); ctx.fillStyle = '#a0a0a0'; ctx.fillRect(296, y - 48, 488, 8); ctx.fillStyle = '#404040'; ctx.fillRect(296, y + 38, 488, 10); mcText(lab, 540, y, { k: 6, color: '#ffffff' }); } ctx.restore();
  }
  // item cards at the end
  const cards = [[E.water, 'bucket', 'WATER BUCKET', '0 DAMAGE', '#6ea0ff'], [E.hay, 'hay_s', 'HAY BALE', '-80% DAMAGE', '#ffd84a'], [E.slime, 'slime', 'SLIME BLOCK', '0 DMG + BOUNCE', '#7CFF6B']];
  cards.forEach(([t0, name, lab, sub, col], i) => {
    if (t < t0 - .05) return; const k = ease.outBack(prog(t, t0 - .05, t0 + .3)), x = 200 + i * 340, y = 700, hot = t < t0 + .8;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.fillStyle = 'rgba(16,0,16,.8)'; ctx.fillRect(-150, -150, 300, 320); ctx.strokeStyle = hot ? col : '#3a1a82'; ctx.lineWidth = 8; ctx.strokeRect(-146, -146, 292, 312);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(name, 128), -75, -125, 150, 150);
    mcText(lab, 0, 62, { k: 3.6, color: '#fff' }); mcText(sub, 0, 112, { k: 3.6, color: col }); ctx.restore();
  });
  followButton(t, E.follow, 1010, 'FOLLOW FOR MORE!');
}
const P4 = (i, s) => C.g4.pauses[i][s];
let SAVED_J = null;
