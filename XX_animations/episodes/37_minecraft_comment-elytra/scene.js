// Episode 37 - comment short: "Elytra, can you animate it?" (@ibrahimakhmad-j7o). Jingle intro, comment card, tower at the height limit (Y 319),
// free fall, elytra opens ~40 blocks above the ground, firework boost, and a stone wall ("experienced kinetic energy"). Pure function of t.
const E = TL.events, C = TL.cues;
const QUOTE = ['Elytra,can you animate it?'], GROUND_Y = 64, ALT0 = 319 - GROUND_Y, B = 30, FEETY = 1050;
const caps = buildCaptions([
  { cue: 'e1', text: 'A viewer asked: Elytra, can you animate it? Sure.' }, { cue: 'e2', text: 'Jump from the height limit.' },
  { cue: 'e3', text: 'Open the elytra at the last second.' }, { cue: 'e4', text: 'Firework boost!' },
  { cue: 'e5', text: 'Perfect flight. Now, the landing.' }, { cue: 'e6', text: 'He experienced kinetic energy. Follow for more.' },
]);
const FALL_END = E.open, FLIGHT = [E.open, E.crash];
const altOf = t => {                                              // blocks above the ground
  if (t < E.jump) return ALT0;
  if (t < E.open) return ALT0 - (ALT0 - 40) * ease.in(prog(t, E.jump, E.open));
  if (t < E.open + 1.0) return lerp(40, 12, ease.out(prog(t, E.open, E.open + 1.0)));
  return 12;
};
const flightF = t => { const p = prog(t, E.open + .4, E.crash); return .45 * p + .55 * p * p * p; };   // 0..1 horizontal progress (speeds up)
const wallX = t => 2575 - 2000 * flightF(t);
const CL = Array.from({ length: 16 }, (_, i) => { const r = rng(40 + i); return { x: r() * 1500 - 200, a: 14 + i * 17 + r() * 8, w: 160 + r() * 200 }; });
const STICK_X = t => t < E.open ? 540 : lerp(540, 400, ease.inOut(prog(t, E.open, E.open + 1.0)));

function sky(t, alt) {
  const k = clamp(alt / ALT0), c0 = [lerp(120, 12, k), lerp(200, 24, k), lerp(255, 60, k)], c1 = [lerp(190, 6, k), lerp(230, 14, k), lerp(255, 36, k)];
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgb(${c1.map(Math.round)})`); g.addColorStop(1, `rgb(${c0.map(Math.round)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (k > .35) { const r = rng(7); ctx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { ctx.globalAlpha = (k - .35) * .9 * (.5 + .5 * Math.sin(t * 2 + i)); ctx.fillRect(r() * W, r() * H * .8, 4, 4); } ctx.globalAlpha = 1; }
}
function clouds(t, alt, sx) {
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  for (const c of CL) {
    const y = FEETY - (c.a - alt) * B * 3.2, x = ((c.x - sx * .25) % 1500 + 1500) % 1500 - 200; if (y < -80 || y > H + 80) continue;
    ctx.fillRect(x, y, c.w, 34); ctx.fillRect(x + 30, y - 26, c.w * .55, 30); ctx.fillRect(x + c.w * .35, y + 30, c.w * .5, 22);
  }
}
function tower(t, alt, sx) {
  const yTop = FEETY - (ALT0 - alt) * B; if (yTop > H + 10) return; ctx.imageSmoothingEnabled = false;
  for (let y = yTop; y < H; y += 100) ctx.drawImage(tex('cobble', 100), 490 - sx, y, 100, 100);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(590 - sx, yTop, 14, H - yTop);
}
function ground(t, alt, sx) {
  const y0 = FEETY + alt * B; if (y0 > H) return; const T = 100, off = ((sx % T) + T) % T; ctx.imageSmoothingEnabled = false;
  if (!ground.tg) ground.tg = tint(IMG.grass, '#79c05a');
  for (let c = -1; c < W / T + 2; c++) { ctx.drawImage(ground.tg, c * T - off, y0, T + 1, T + 1); for (let r = 1; y0 + r * T < H; r++) ctx.drawImage(tex('dirt', 100), c * T - off, y0 + r * T, T + 1, T + 1); }
}
function wall(t, alt, sx) {
  if (t < E.open + .3) return; const x = wallX(t), yg = FEETY + alt * B; ctx.imageSmoothingEnabled = false;
  for (let c = 0; x + c * 100 < W + 100; c++) for (let y = Math.min(yg, H) - 100; y > -100; y -= 100) ctx.drawImage(tex('stone', 100), x + c * 100, y, 101, 101);
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x, 0, 14, Math.min(yg, H));
}
function elytraWings(sc, open) {                                  // drawn in the (rotated) stickman frame, anchored at the shoulder
  if (open <= 0) return; const L = 200 * sc;
  for (const sgn of [-1, 1]) {
    ctx.save(); ctx.rotate(sgn * (.3 + .55 * open) * .9); ctx.scale(open, open); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(IMG.elytra, 36, 2, 10, 20, -L * .27, 0, L * .54, L); ctx.restore();
  }
}
function hearts(t, n) {
  for (let i = 0; i < 10; i++) { const x = 90 + i * 62, hp = clamp(n - i * 2, 0, 2); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('heart_cont', 56), x, 1760, 56, 56); if (hp > 0) { ctx.save(); ctx.beginPath(); ctx.rect(x, 1760, hp === 1 ? 28 : 56, 56); ctx.clip(); ctx.drawImage(tex('heart_full', 56), x, 1760, 56, 56); ctx.restore(); } }
}
function draw(t) {
  if (t < JT.end) { drawJingle(t); return; }
  const alt = altOf(t), sx = flightF(t) * 2000, shk = shakeOf(t, [[E.open, 8, 8], [E.boost0, 10, 6], [E.crash, 26, 6]]);
  ctx.save(); ctx.translate(shk[0], shk[1]);
  sky(t, alt); clouds(t, alt, sx); tower(t, alt, sx); ground(t, alt, sx); wall(t, alt, sx);
  // speed lines in the fall and the boost
  const spd = t >= E.jump && t < E.open ? ease.in(prog(t, E.jump, E.open)) : (t >= E.boost0 && t < E.boost1 ? 1 : 0);
  if (spd > 0) { const r = rng(Math.floor(t * 30)); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4; for (let i = 0; i < 18; i++) { const x = r() * W, y = r() * H, l = 140 * spd * (.5 + r()); ctx.beginPath(); if (t < E.open) { ctx.moveTo(x, y); ctx.lineTo(x, y - l); } else { ctx.moveTo(x, y); ctx.lineTo(x + l, y); } ctx.stroke(); } }
  // stickman
  const sxp = STICK_X(t), ang = t < E.open ? 0 : 88 * ease.inOut(prog(t, E.open, E.open + .7)), open = t < E.open ? 0 : ease.outBack(prog(t, E.open, E.open + .35));
  const crashed = t >= E.crash, fallP = crashed ? prog(t, E.crash + .1, E.crash + 1.0) : 0;
  let x = sxp, feet = t < E.jump ? FEETY : (t < E.open ? FEETY : lerp(FEETY, FEETY - 100, ease.inOut(prog(t, E.open, E.open + 1))));
  let a2 = ang, pose = { lean: 0, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }, face = { eyes: 'dot', mouth: 'smile', look: 0 };
  if (t >= E.jump && t < E.open) { const f = Math.sin(t * 22) * 14; pose = { lean: 0, armF: [150 + f, 20], armB: [-150 - f, -20], legF: [20 + f, 20], legB: [-20 - f, 20] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  else if (t >= E.open && !crashed) { pose = { lean: 0, armF: [14, 4], armB: [-14, 4], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'big', look: 3 }; }
  else if (crashed) { x = 400 - 30 * (1 - fallP); feet = lerp(FEETY - 100, FEETY + alt * B - 20, ease.in(fallP)); a2 = 88 + 100 * ease.out(fallP); pose = { lean: 0, armF: [-30, 20], armB: [30, 20], legF: [40, 30], legB: [-40, 30] }; face = { eyes: 'x', mouth: 'o', look: 0 }; }
  const cy = feet - 100;
  ctx.save(); ctx.translate(x, cy); ctx.rotate(rad(a2)); ctx.translate(-x, -cy);
  const J0 = stickJoints({ x, y: feet, s: 1.2, dir: 1, pose });
  ctx.save(); ctx.translate(J0.sh[0], J0.sh[1]); elytraWings(1.2, open); ctx.restore();
  whiteStick({ x, y: feet, s: 1.2, dir: 1, pose, face, faceColor: '#111' });
  // firework rocket in the hand during the boost
  if (t >= E.boost0 && t < E.boost1 && !crashed) { ctx.save(); ctx.translate(J0.hd[0] + 40, J0.hd[1] + 10); ctx.rotate(rad(45)); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('rocket', 64), -32, -32, 64, 64); ctx.restore(); }
  ctx.restore();
  if (t >= E.boost0 && t < E.boost1 + .6 && !crashed) sparkles(x - 150, cy, t, 11, 14, 130, '#ffb347');
  if (crashed && t < E.crash + .7) blast(x + 160, cy, E.crash, t, [tex('stone', 60)], 6);
  ctx.restore();
  // HUD: altitude, hearts, death message
  if (t >= E.card0 + .5) { mcText('Y: ' + Math.round(alt + GROUND_Y), 60, 490, { k: 8, align: 'left', color: '#ffffff', outline: true }); }
  if (t >= E.jump - .5) hearts(t, crashed ? Math.max(0, 20 - 24 * prog(t, E.crash, E.crash + .6)) : 20);
  if (crashed) { const a = ease.out(prog(t, E.crash + .3, E.crash + .6)); ctx.fillStyle = `rgba(0,0,0,${.55 * a})`; ctx.fillRect(40, 1625, 1000, 70); mcText('Stickman experienced kinetic energy', 60, 1660, { k: 5.6, align: 'left', color: '#ffffff', alpha: a }); const f = 1 - prog(t, E.crash, E.crash + .5); if (f > 0) { ctx.fillStyle = `rgba(255,0,0,${.35 * f})`; ctx.fillRect(0, 0, W, H); } }
  commentCard(t, { t0: E.card0, t1: E.card1, handle: '@ibrahimakhmad-j7o', ago: '1 day ago', lines: QUOTE, y: 130, size: 46 });
  drawCaptions(caps, t, { y: 1860, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 560, 'FOLLOW FOR MORE!');
  jingleFadeIn(t);
}
