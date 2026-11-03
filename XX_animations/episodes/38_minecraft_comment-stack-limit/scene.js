// Episode 38 - comment short: "What's the limits of stacking blocks?" (@ibrahimakhmad-j7o). Jingle intro, comment card, pillar-up time-lapse from sea level (Y 64)
// to the build limit (top block Y 319, message "Height limit for building is 319 blocks"), then a diagram of the 384-block-tall world (-64 .. 319).
// Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const QUOTE = ["What's the limits of stacking blocks?"], B = 60, FEETY = 1150, YSEA = 64, YTOP = 319, YBOT = -64;
const caps = buildCaptions([
  { cue: 's1', text: 'A viewer asked: what is the limit of stacking blocks?' }, { cue: 's2', text: 'Start at sea level, y sixty-four.' },
  { cue: 's3', text: 'Block by block. Up, up, up.' }, { cue: 's4', text: 'At y three hundred nineteen, the game says no.' },
  { cue: 's5', text: 'Height limit for building is three hundred nineteen blocks.' }, { cue: 's6', text: 'The world is three hundred eighty-four blocks tall. Follow for more.' },
]);
console.assert(YTOP - YBOT + 1 === 384, 'the Overworld is 384 blocks tall (-64..319)');
const topBlock = t => t < E.climb0 ? YSEA : Math.round(YSEA + (YTOP - YSEA) * ease.inOut(prog(t, E.climb0, E.top)));
const CL = Array.from({ length: 22 }, (_, i) => { const r = rng(90 + i); return { x: r() * 1300 - 100, y: YSEA + 14 + i * 12 + r() * 8, w: 150 + r() * 200 }; });
function sky(t, y) { const k = clamp((y - YSEA) / (YTOP - YSEA)), g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgb(${[lerp(190, 8, k), lerp(230, 16, k), lerp(255, 44, k)].map(Math.round)})`); g.addColorStop(1, `rgb(${[lerp(120, 20, k), lerp(200, 34, k), lerp(255, 70, k)].map(Math.round)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (k > .4) { const r = rng(7); ctx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { ctx.globalAlpha = (k - .4) * .9 * (.5 + .5 * Math.sin(t * 2 + i)); ctx.fillRect(r() * W, r() * H * .8, 4, 4); } ctx.globalAlpha = 1; } }
function climbScene(t) {
  const y = t < E.climb0 ? YSEA : (t < E.top ? YSEA + (YTOP - YSEA) * ease.inOut(prog(t, E.climb0, E.top)) : YTOP), sy = h => FEETY - (h - y) * B;
  sky(t, y); ctx.fillStyle = 'rgba(255,255,255,.92)';
  for (const c of CL) { const yy = sy(c.y); if (yy < -60 || yy > H + 60) continue; ctx.fillRect(c.x, yy, c.w, 34); ctx.fillRect(c.x + 30, yy - 26, c.w * .55, 30); }
  ctx.imageSmoothingEnabled = false;
  if (!climbScene.tg) climbScene.tg = tint(IMG.grass, '#79c05a');
  const gy = sy(YSEA - 1); if (gy < H) { for (let c = 0; c < 19; c++) { ctx.drawImage(climbScene.tg, c * 60, gy, 61, 61); for (let r = 1; gy + r * 60 < H; r++) ctx.drawImage(tex('dirt', 60), c * 60, gy + r * 60, 61, 61); } }
  const x0 = 540 - B / 2, top = sy(y - 1);                              // the pillar: blocks below his feet
  for (let yy = top; yy < H; yy += B) ctx.drawImage(tex('cobble', B), x0, yy, B + 1, B + 1);
  // he bobs along the top (jump-place)
  const bob = t >= E.climb0 && t < E.top ? Math.abs(Math.sin(t * 16)) * 30 : 0, fail = t >= E.fail && t < E.fail + 1.2, ph = t - E.fail;
  const pose = t >= E.climb0 && t < E.top ? { lean: 0, armF: [150, 20], armB: [-150, -20], legF: [14, 20], legB: [-14, 20] } : { lean: 1 + Math.sin(t * 2), armF: fail ? [160 + Math.sin(ph * 25) * 18, 20] : [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
  whiteStick({ x: 540, y: top - bob, s: B * 2 / 222, dir: 1, pose, face: { eyes: t >= E.fail ? 'wide' : 'dot', mouth: t >= E.fail ? 'o' : 'smile', look: 0 }, faceColor: '#111' });
  if (fail && ph < 1.0) { const a = 1 - ph; ctx.fillStyle = `rgba(255,60,60,${.45 * a})`; ctx.fillRect(x0, top - 2 * B, B, B); ctx.strokeStyle = `rgba(255,80,80,${a})`; ctx.lineWidth = 6; ctx.strokeRect(x0 + 3, top - 2 * B + 3, B - 6, B - 6); }
  if (t >= E.hud) { mcText('Top block Y: ' + topBlock(t), 60, 520, { k: 7, align: 'left', color: t >= E.top ? '#ff5555' : '#ffffff', outline: true }); }
  if (t >= E.msg) { const a = ease.out(prog(t, E.msg, E.msg + .25)); mcText('Height limit for building is 319 blocks', 540, 1500, { k: 5.2, color: '#ff5555', outline: true, alpha: a }); }
}
function diagramScene(t) {
  ctx.fillStyle = '#0a0f1e'; ctx.fillRect(0, 0, W, H); const top = 470, bot = 1620, py = Y => top + (YTOP - Y) * (bot - top) / (YTOP - YBOT), x0 = 330, w = 150;
  const reveal = ease.inOut(prog(t, E.dia0, E.dia0 + 1.6)), yy = lerp(top, bot, reveal); ctx.imageSmoothingEnabled = false;
  const band = (Ya, Yb, fill) => { const a = py(Ya), b = Math.min(py(Yb), yy); if (b > a) { ctx.fillStyle = fill; ctx.fillRect(x0, a, w, b - a); } };
  band(YTOP, YSEA, '#7ec8ff');
  const pat = n => ctx.createPattern(tex(n, 48), 'repeat'); band(YSEA, 0, pat('stone')); band(0, YBOT + 1, pat('deepslate')); band(YBOT + 1, YBOT - 1, pat('bedrock'));
  ctx.fillStyle = '#6ab04c'; if (py(YSEA) < yy) ctx.fillRect(x0, py(YSEA), w, 10);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.strokeRect(x0, top, w, yy - top);
  const lab = (Y, a0, txt, col) => { const a = ease.out(prog(t, a0, a0 + .3)); if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x0 - 30, py(Y)); ctx.lineTo(x0 + w + 30, py(Y)); ctx.stroke(); mcText(txt, x0 + w + 50, py(Y) + 4, { k: 5.4, align: 'left', color: col, outline: true }); ctx.restore(); };
  lab(YTOP, E.l319, '319  build limit', '#ff5555'); lab(YSEA, E.l64, '64  sea level', '#55ff55'); lab(YBOT, E.l64b, '-64  bottom', '#aaaaaa');
  const ba = ease.out(prog(t, E.brace, E.brace + .4)); if (ba > 0) { ctx.save(); ctx.globalAlpha = ba; ctx.strokeStyle = '#ffff55'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x0 - 60, top); ctx.lineTo(x0 - 90, top); ctx.lineTo(x0 - 90, bot); ctx.lineTo(x0 - 60, bot); ctx.stroke(); ctx.translate(x0 - 150, (top + bot) / 2); ctx.rotate(-Math.PI / 2); mcText('384 blocks', 0, 0, { k: 8, color: '#ffff55', outline: true }); ctx.restore(); }
  whiteStick({ x: x0 + w / 2, y: top - 4, s: .5, dir: 1, pose: { lean: 1, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }, face: { eyes: 'dot', mouth: 'smile', look: 0 }, faceColor: '#111' });
}
function draw(t) {
  if (t < JT.end) { drawJingle(t); return; }
  const shk = shakeOf(t, [[E.fail, 12, 7]]); ctx.save(); ctx.translate(shk[0], shk[1]);
  const a = 1 - prog(t, E.dia0, E.dia0 + .4), b = prog(t, E.dia0, E.dia0 + .4);
  if (a > 0) { ctx.save(); ctx.globalAlpha = a; climbScene(t); ctx.restore(); } if (b > 0) { ctx.save(); ctx.globalAlpha = b; diagramScene(t); ctx.restore(); }
  ctx.restore();
  commentCard(t, { t0: E.card0, t1: E.card1, handle: '@ibrahimakhmad-j7o', ago: '1 day ago', lines: QUOTE, y: 130, size: 42 });
  drawCaptions(caps, t, { y: 1830, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 250, 'FOLLOW FOR MORE!');
  jingleFadeIn(t);
}
