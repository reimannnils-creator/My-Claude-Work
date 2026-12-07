// Episode 149 - series YOU DECIDE, SUB GOAL: the stickman wants the elytra (wings), it is LOCKED until 550 subscribers (the elytra special is already made and waits for the goal).
// Pure function of t. Events from timeline.json: wing, j1, j2, lock, card, btn.
const E = TL.events, C = TL.cues;
const HIP = 1420, S = 1.5, FEET = HIP + 84 * S, HX = 250, EX = 720, EY = 680;
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
let _tg = null; const grassT = () => _tg || (_tg = tint(IMG.grass, '#79c05a'));
const caps = buildCaptions([
  { cue: 'e0', text: 'This is an elytra. Wings for Minecraft.' }, { cue: 'e1', text: 'I want them! I want them now!' },
  { cue: 'e2', text: 'But they are locked. At five hundred fifty subscribers, the elytra special unlocks. Subscribe, and he flies!' }]);
function sky() { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#4f9be0'); g.addColorStop(1, '#bfe0fb'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
function clouds(t) {
  const r = rng(31);
  for (let i = 0; i < 9; i++) {
    const w = 220 + r() * 240, hh = 50 + r() * 26, y = 180 + r() * 1100, sp = 14 + r() * 22, x = ((r() * 1400 + t * sp) % 1500) - 250;
    ctx.save(); ctx.globalAlpha = .5 + r() * .25; ctx.fillStyle = '#fff'; for (let j = 0; j < 4; j++) ctx.fillRect(x + j * w * .22, y - (j % 2) * hh * .5, w * .5, hh); ctx.restore();
  }
}
function ground() {
  ctx.imageSmoothingEnabled = false;
  for (let x = -20; x < W + 90; x += 90) { ctx.drawImage(grassT(), x, FEET, 91, 91); for (let y = FEET + 90; y < H + 90; y += 90) ctx.drawImage(tex('dirt', 90), x, y, 91, 91); }
}
// the elytra: floats, bobs, glitters; gets dull + locked at E.lock, hides inside the SUB GOAL card
function elytra(t) {
  const a = ixPop(t, E.wing, .45) * (1 - prog(t, E.card, E.card + .3)); if (a <= 0) return;
  const bob = Math.sin(t * 2.4) * 18, lk = prog(t, E.lock, E.lock + .3), sz = 400;
  ctx.save(); ctx.globalAlpha *= clamp(a); ctx.translate(EX, EY + bob); ctx.scale(a, a); ctx.translate(-EX, -(EY + bob));
  ctx.shadowColor = 'rgba(255,255,255,' + (.5 * (1 - lk)) + ')'; ctx.shadowBlur = 40;
  ctx.globalAlpha *= 1 - .42 * lk; ixItem('elytra', EX, EY + bob, sz); ctx.restore();
  if (t < E.lock) sparkles(EX, EY + bob, t, 3, 8, 190, '#ffffff');
  if (lk > 0) { const k = ease.outBack(prog(t, E.lock, E.lock + .35)), sh = t < E.lock + .5 ? Math.sin((t - E.lock) * 60) * 7 * (1 - prog(t, E.lock, E.lock + .5)) : 0; ctx.save(); ctx.globalAlpha *= clamp(k * 1.6) * (1 - prog(t, E.card, E.card + .3)); ixLock(EX + sh, EY + bob + 8, 190 * clamp(k, 0, 1.15), 0); ctx.restore(); }
  mcText('ELYTRA', EX, EY + bob + 280, { k: 8, color: IX.gold, outline: true, alpha: show(t, E.wing + .3, .3) * (1 - prog(t, E.card, E.card + .25)) });
}
function jumpY(t) {
  let y = 0; for (const [t0, h] of [[E.j1, 150], [E.j2, 190]]) { const u = (t - t0) / .62; if (u > 0 && u < 1) y = -4 * h * u * (1 - u); }
  return y;
}
function hero(t) {
  const jy = jumpY(t), jumping = jy < -1, locked = t >= E.lock, fly = t >= E.btn;
  let face = { eyes: 'dot', mouth: 'smile', look: 0 }, pose = { lean: 1, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
  if (t >= E.j1 - .15 && t < E.lock - .25) { face = { eyes: 'wide', mouth: 'big', look: 6 }; pose = { lean: 4, armF: [jumping ? 165 : 150, 14], armB: [-150, -14], legF: [jumping ? 22 : 6, 20], legB: [jumping ? -18 : -6, 20] }; }
  if (locked && !fly) { face = { eyes: 'dot', mouth: 'flat', look: 0 }; pose = { lean: 0, armF: [8, 10], armB: [-8, 10], legF: [4, 0], legB: [-4, 0] }; }
  if (fly) { face = { eyes: 'happy', mouth: 'big', look: 0 }; const w = Math.abs(Math.sin((t - E.btn) * 6)); pose = { lean: 0, armF: [160, 20 + 20 * w], armB: [-160, -20 - 20 * w], legF: [6, 0], legB: [-6, 0] }; }
  const J = whiteStick({ x: HX, y: HIP + jy, s: S, dir: 1, pose, face, faceColor: '#111' });
  const b = t >= E.j1 - .1 && t < E.lock - .3 ? ease.outBack(prog(t, E.j1 - .1, E.j1 + .1)) * (1 - prog(t, E.lock - .5, E.lock - .3)) : 0;
  if (b > 0) bubble(['I WANT THEM!'], J.hd[0], J.headTop - 4, b);
}
function subButton(t) {                                                                     // red SUBSCRIBE button + bell, pulses from E.btn
  if (t < E.btn) return;
  const a = ixPop(t, E.btn, .35), pu = 1 + .05 * Math.sin((t - E.btn) * 8), x = 700, y = 1180;
  ctx.save(); ctx.translate(x, y); ctx.scale(a * pu, a * pu);
  ctx.fillStyle = '#d4281f'; roundRect(-250, -62, 500, 124, 30); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 8; ctx.stroke();
  mcText('SUBSCRIBE', 0, 4, { k: 8, color: '#fff', outline: true }); ctx.restore();
  ixBell(x + 300, y - 80, 70, Math.sin((t - E.btn) * 9) * .3);
}
function draw(t) {
  sky(); clouds(t); ground(); elytra(t); hero(t);
  ixSub(t, E.card, { goal: 550, reward: 'ELYTRA SPECIAL', item: 'elytra', y: 230 });
  subButton(t);
  ixTag(t, 'SUB GOAL');
  drawCaptions(caps, t, { y: 1720 });
}
