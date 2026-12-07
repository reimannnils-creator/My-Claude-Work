// Episodes 148 / 154 / 155 - series YOU DECIDE, LIKE = LIFE. One scene, three modes (TL.events.mode):
//   setup   (148): he falls 256 blocks with a water bucket, time freezes 4.5 blocks above the ground, LIKE card (goal decides the ending)
//   survive (154): "LIKE GOAL REACHED" banner, he places the water just in time and splashes down
//   splat   (155): "LIKE GOAL MISSED" banner, no water, splat (ragdoll + death screen)
// Falling is a world scroll: the hero stays on screen, the ground top (screen y) is a function of the distance above the ground. Pure function of t.
const E = TL.events, C = TL.cues, MODE = E.mode || 'setup';
const HIP = 1260, S = 1.5, FEET = HIP + 84 * S, P = 56, GX = 540, FALL = 256;
const off = D => D <= 4.5 ? P * D : 250 + 650 * (1 - Math.exp(-(D - 4.5) / 90));          // ground top below the feet (px) for a distance D (blocks)
function Dof(t) {                                                                           // distance above the ground in blocks
  if (MODE === 'setup') return 4.5 + (FALL - 4.5) * (1 - Math.pow(prog(t, 0, E.fallEnd), 1.25));
  return 4.5 * (1 - ease.in(prog(t, E.go, E.land)));
}
const Fell = t => FALL - Dof(t);                                                             // blocks fallen so far (cloud scroll)
const groundY = t => FEET + off(Dof(t));
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
let _tg = null, _tw = null;
const grassT = () => _tg || (_tg = tint(IMG.grass, '#79c05a'));
const waterT = () => _tw || (_tw = tint(IMG.water, '#3f76e4'));
// ------------------------------------------------------------------ sky, clouds, wind
function sky(t) {
  const D = Dof(t), k = clamp(1 - D / FALL), g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgb(${lerp(22, 80, k) | 0},${lerp(60, 150, k) | 0},${lerp(150, 225, k) | 0})`); g.addColorStop(1, `rgb(${lerp(110, 190, k) | 0},${lerp(170, 225, k) | 0},${lerp(235, 255, k) | 0})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function clouds(t) {
  const F = Fell(t), r = rng(21);
  for (let i = 0; i < 14; i++) {
    const layer = .55 + r() * .9, x0 = r() * 1200 - 60, y0 = r() * 2600, w = 200 + r() * 260, hh = 46 + r() * 30;
    const y = ((y0 - F * 13 * layer) % 2600 + 2600) % 2600 - 380;
    ctx.save(); ctx.globalAlpha = .55 * layer * Math.min(1, layer + .2); ctx.fillStyle = '#ffffff';
    for (let j = 0; j < 4; j++) ctx.fillRect(x0 + j * w * .22, y - (j % 2) * hh * .5, w * .5, hh);
    ctx.restore();
  }
}
function wind(t) {
  if (MODE !== 'setup') return;
  const v = (Fell(t + .03) - Fell(t)) / .03, a = clamp(v / 30) * .55, r = rng(8);
  for (let i = 0; i < 26; i++) {
    const x = r() * W, len = 120 + r() * 260, sp = 40 + r() * 40, y = ((r() * 2400 - Fell(t) * sp) % 2400 + 2400) % 2400 - 300;
    ctx.fillStyle = 'rgba(255,255,255,' + a * (.4 + r() * .6) + ')'; ctx.fillRect(x, y, 5, len);
  }
}
function ledge(t) {                                                                         // the mountain top he jumped from, flying up and away
  if (MODE !== 'setup' || t > 1.8) return;
  const u = ease.in(prog(t, 0, 1.6)), y = lerp(FEET - 20, -900, u);
  ctx.imageSmoothingEnabled = false;
  for (let j = 0; j < 8; j++) for (let i = 0; i < 5; i++) ctx.drawImage(tex(j === 0 ? 'snow' : 'stone', 90), -30 + i * 90, y + j * 90, 91, 91);
}
// ------------------------------------------------------------------ ground (grass top, dirt), target cross, water pool
function ground(t) {
  const gy = groundY(t); if (gy > H + 10) return;
  ctx.imageSmoothingEnabled = false;
  for (let x = -20; x < W + 90; x += 90) {
    ctx.drawImage(grassT(), x, gy, 91, 91);
    for (let y = gy + 90; y < H + 90; y += 90) ctx.drawImage(tex('dirt', 90), x, y, 91, 91);
  }
  if (MODE === 'setup' || t < E.place) {                                                    // the landing spot: a red cross
    const a = .75 + .25 * Math.sin(t * 6); ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#ff4b3a'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(GX - 40, gy + 22); ctx.lineTo(GX + 40, gy + 62); ctx.moveTo(GX + 40, gy + 22); ctx.lineTo(GX - 40, gy + 62); ctx.stroke(); ctx.restore();
  }
  if (MODE === 'survive' && t >= E.place) {                                                 // the placed water
    const k = ease.out(prog(t, E.place, E.place + .25)), hgt = P * .9 * k;
    ctx.save(); ctx.globalAlpha = .88;
    for (let i = -1; i <= 1; i++) drawStrip('water', t + i, GX + i * P * 1.6 - P * .8, gy - hgt, P * 1.62, hgt + 2, 6, waterT());
    ctx.restore();
  }
}
// ------------------------------------------------------------------ the stickman
const POSE_J = { lean: 6, armF: [150, 40], armB: [-150, -40], legF: [20, 30], legB: [-20, 30] };
function heroPose(t) {
  let face = { eyes: 'wide', mouth: 'o', look: -6 * Math.sin(t * 9) }, pose;
  const fl = Math.sin(t * 15), fl2 = Math.sin(t * 15 + 1.7);
  pose = { lean: -4, armF: [150 + 22 * fl, 40], armB: [-150 - 22 * fl2, -40], legF: [24 * Math.sin(t * 11), 30], legB: [-24 * Math.sin(t * 11 + 1), 30] };
  const frozen = MODE === 'setup' ? t >= E.fallEnd : t < E.go;
  if (frozen) { face = { eyes: 'dot', mouth: 'flat', look: 0 }; pose = { lean: 0, armF: [118, 8], armB: [-30, 25], legF: [8, 18], legB: [-8, 18] }; }
  if (MODE === 'survive' && t >= E.place) { face = { eyes: 'happy', mouth: 'big', look: 0 }; pose = { lean: 0, armF: [160, 20], armB: [-30, 20], legF: [6, 0], legB: [-6, 0] }; }
  if (MODE === 'splat' && t >= E.land - .25) { face = { eyes: 'wide', mouth: 'o', look: 0 }; pose = POSE_J; }
  return { face, pose };
}
let SAVED_J = null;
function hero(t) {
  const { face, pose } = heroPose(t), frozen = MODE === 'setup' ? t >= E.fallEnd : t < E.go, bob = frozen ? Math.sin(t * 3) * 5 : 0;
  const rot = frozen ? Math.PI - .25 : (MODE === 'survive' && t >= E.place ? Math.PI : .4);
  const hasBucket = !(MODE === 'splat' && t >= E.land) && !(MODE === 'survive' && t >= E.place + .1);
  return whiteStick({ x: GX, y: HIP + bob, s: S, dir: 1, pose, face, faceColor: '#111', item: it => {
    if (!hasBucket) return;
    ctx.save(); ctx.translate(it.hand[0] + 8, it.hand[1] + 8); ctx.rotate(rot); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('wbucket', 110), -55, -80, 110, 110); ctx.restore();
  } });
}
function stand(t) {                                                                         // the hero in the splat: ragdoll pieces instead of the figure
  if (!SAVED_J) SAVED_J = stickJoints({ x: GX, y: HIP, s: S, dir: 1, pose: POSE_J });
  ragdoll(t, E.land, SAVED_J, 0, 0, 12);
}
// ------------------------------------------------------------------ HUD, overlays
function hud(t) {
  const D = Dof(t), y = Math.round(64 + D);
  mcText('Y: ' + y, 60, 136, { k: 6, align: 'left', color: '#ffffff', outline: true });
  const dead = MODE === 'splat' && t >= E.land, lost = MODE === 'splat' ? clamp(prog(t, E.land, E.land + .15)) : 0;
  for (let i = 0; i < 10; i++) ixHeart(80 + i * 52, 198, 40, 1 - lost);
}
function freezeFx(t) {
  if (MODE !== 'setup' || t < E.fallEnd || t > E.fallEnd + .7) return;
  const u = (t - E.fallEnd) / .7;
  ctx.fillStyle = 'rgba(255,255,255,' + .55 * (1 - u) + ')'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,' + (1 - u) + ')'; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(GX, HIP - 40, 120 + 700 * ease.out(u), 0, 7); ctx.stroke(); ctx.restore();
}
function hook(t) {
  if (MODE !== 'setup') return;
  const a = 1 - prog(t, E.hk, E.hk + .3); if (a <= 0) return;
  const k = .9 + .1 * ease.outBack(prog(t, 0, .3));
  ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 470); ctx.scale(k, k);
  mcText('POV: YOU FALL', 0, -90, { k: 9, color: '#ffffff', outline: true }); mcText('FROM THE SKY', 0, 10, { k: 9, color: '#ffffff', outline: true }); mcText('1 WATER BUCKET', 0, 120, { k: 8, color: '#FFD60A', outline: true });
  ctx.restore();
}
function deathScreen(t) {
  if (MODE !== 'splat' || t < E.land) return;
  const u = prog(t, E.land, E.land + .12), v = prog(t, E.dead, E.dead + .4);
  ctx.fillStyle = 'rgba(200,0,0,' + (.45 * (1 - u * .0) * (1 - v * .45)) + ')'; ctx.fillRect(0, 0, W, H);
  if (t >= E.dead) { ctx.fillStyle = 'rgba(80,0,0,' + .55 * v + ')'; ctx.fillRect(0, 0, W, H); mcText('You died!', 540, 640, { k: 14, color: '#ffffff', outline: true, alpha: v }); mcText('Steve fell from a high place', 540, 780, { k: 5, color: '#ffffff', outline: true, alpha: v }); }
}
function splash(t) {
  if (MODE !== 'survive' || t < E.land) return;
  const age = t - E.land, gy = groundY(t), r = rng(31);
  for (let i = 0; i < 26; i++) { const a = -Math.PI / 2 + (r() - .5) * 2.2, v = 400 + r() * 700, s = 10 + r() * 14, x = GX + Math.cos(a) * v * age, y = gy - 20 + Math.sin(a) * v * age + 1900 * age * age;
    if (age < 1) { ctx.fillStyle = i % 3 ? '#8fc0ff' : '#ffffff'; ctx.globalAlpha = 1 - age; ctx.fillRect(x, y, s, s); } }
  ctx.globalAlpha = 1;
}
const CAPS = buildCaptions(MODE === 'setup' ? [
  { cue: 'w0', text: 'He jumped off the highest mountain with one water bucket.' },
  { cue: 'w2', text: 'Water only works close to the ground. Too early, nothing happens. Too late, ouch.' },
  { cue: 'w4', text: 'Will he make it? The likes decide. Reach the goal, and he lands in the water. If not... splat.' },
] : E.caps);
const SAY = E.say || [['w1', ['Okay, okay,', "don't panic!"]], ['w3', ['Wait for it...', 'wait for it...']]];
function draw(t) {
  sky(t); clouds(t); ledge(t); wind(t);
  const sh = MODE === 'splat' && t >= E.land && t < E.land + .4 ? Math.sin(t * 100) * 14 * (1 - (t - E.land) / .4) : 0;
  ctx.save(); ctx.translate(sh, sh * .6);
  ground(t);
  let J = null;
  if (MODE === 'splat' && t >= E.land) stand(t); else J = hero(t);
  splash(t);
  ctx.restore();
  hud(t); hook(t); freezeFx(t); deathScreen(t);
  if (J) for (const [id, lines] of SAY) {
    const q = C[id]; if (!q) continue;
    const a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  ixTag(t);
  if (MODE === 'setup') ixLike(t, E.like, { goal: E.goal, win: 'HE LANDS IN WATER', lose: 'SPLAT!', fillT0: E.fill0, fillT1: E.fill1, winT: E.winT, loseT: E.loseT, y: 250 });
  else ixPayoff(t, E.pay0, E.pay1, { kind: MODE === 'survive' ? 'like' : 'miss', line1: MODE === 'survive' ? 'LIKE GOAL' : 'LIKE GOAL', value: MODE === 'survive' ? 'REACHED' : 'MISSED', sub: E.paySub, y: 250 });
  drawCaptions(CAPS, t, { y: 1700, size: 72, maxW: 940, hi: '#FFE15A' });
}
