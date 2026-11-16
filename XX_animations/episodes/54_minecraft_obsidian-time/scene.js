// Episode 54 - "How long does it take to mine obsidian?" Three mining runs (shown 4x sped up) with a live timer and a board:
// diamond pickaxe 9.4 s, netherite 8.35 s, diamond + Efficiency V 2.25 s (Java: ceil(1 / (speed / 50 / 30)) ticks; asserted in build_audio.py and here).
// Block, pickaxes and crack stages = original textures. Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const GY = 1380, BX = 650, BS = 180, SX = 420;
const ROWS = [['DIAMOND', 'dpick', 9.4], ['NETHERITE', 'npick', 8.35], ['DIAMOND + EFF V', 'dpick', 2.25]];
console.assert([8, 9, 8 + 5 * 5 + 1].map(s => Math.ceil(1 / (s / 50 / 30)) / 20).join() === '9.4,8.35,2.25', 'break times');
console.assert(ROWS.map((r, i) => E.secs[i]).join() === '9.4,8.35,2.25', 'events match');
const caps = buildCaptions([
  { cue: 'o1', text: 'How long does it take to mine obsidian?' }, { cue: 'o2', text: 'Diamond pickaxe: nine point four seconds.' },
  { cue: 'o3', text: 'Netherite pickaxe: eight point three five seconds.' }, { cue: 'o4', text: 'Diamond with Efficiency five: only two point two five seconds.' },
  { cue: 'o5', text: 'Time for a Nether portal!' }, { cue: 'o6', text: 'Efficiency five is worth it. Follow for more!' },
]);
const runOf = t => { let i = -1; for (let j = 0; j < 3; j++) if (t >= E.start[j] - .3) i = j; return i; };
const prgOf = (t, i) => i < 0 ? 0 : clamp((t - E.start[i]) / E.dur[i], 0, 1);
function ground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#4f9cff'); g.addColorStop(1, '#bfe3ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, w] of [[80, 230, 220], [700, 180, 260]]) { const xx = (x + t * 7) % (W + 300) - 150; ctx.fillRect(xx, y, w, 36); ctx.fillRect(xx + 40, y - 30, w * .55, 32); }
  ctx.imageSmoothingEnabled = false; if (!ground.tg) ground.tg = tint(IMG.grass, '#79c05a');
  for (let c = 0; c < 13; c++) { ctx.drawImage(ground.tg, c * 90, GY, 91, 91); for (let r = 1; r < 5; r++) ctx.drawImage(tex('dirt', 90), c * 90, GY + r * 90, 91, 91); }
}
function board(t) {
  const a = ease.out(prog(t, E.title, E.title + .4)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  mcText('TIME TO MINE OBSIDIAN', 540, 330, { k: 7, color: '#ffff55', outline: true });
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(70, 385, 940, 520); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 4; ctx.strokeRect(70, 385, 940, 520);
  ROWS.forEach(([name, ic, v], i) => {
    const y = 480 + i * 150, ri = runOf(t), p = ri > i ? 1 : ri === i ? prgOf(t, i) : 0, done = ri > i || (ri === i && t >= E.start[i] + E.dur[i]);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(ic, 80), 100, y - 44, 80, 80);
    mcText(name, 200, y + 10, { k: 4, align: 'left' });
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(200, y + 36, 700, 22); ctx.fillStyle = i === 2 ? '#55ff55' : '#ffaa00'; ctx.fillRect(200, y + 36, 700 * (v / 9.4) * p, 22);
    const shown = (v * p).toFixed(2).replace(/0$/, '');
    mcText(done ? v + ' s' : shown + ' s', 940, y + 10, { k: done ? 6 : 5, align: 'right', color: done ? (i === 2 ? '#55ff55' : '#ffff55') : '#dddddd', outline: done });
  });
  mcText('shown 4x sped up', 540, 940, { k: 3, color: '#dddddd', alpha: .8 });
  ctx.restore();
}
function holdPick(it, name, a, glint) {
  const rot = Math.atan2(Math.cos(rad(a)), Math.sin(rad(a))) + rad(14);
  ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  const im = tex(name, 150), out = silhouette(im, '#000');
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(out, -15 + dx, -136 + dy);
  ctx.drawImage(im, -15, -136);
  if (glint) { ctx.globalAlpha = .3 + .15 * Math.sin(glint * 8); ctx.drawImage(silhouette(im, '#b45aff'), -15, -136); }
  ctx.restore();
}
function portal(t) {
  const k = ease.outBack(prog(t, E.portal, E.portal + .5)); if (k <= 0) return;
  ctx.save(); ctx.translate(820, GY); ctx.scale(k, k); ctx.imageSmoothingEnabled = false;
  const w = 4, h = 5, B = 90;
  ctx.fillStyle = '#5a1fc8'; ctx.fillRect(-w * B / 2 + B, -h * B + B, (w - 2) * B, (h - 2) * B);
  for (let s = 0; s < 8; s++) { ctx.fillStyle = `rgba(200,140,255,${.25 + .2 * Math.sin(t * 3 + s)})`; ctx.fillRect(-w * B / 2 + B + ((t * 40 + s * 37) % ((w - 2) * B - 20)), -h * B + B + s * 33 + 6, 20, 30); }
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (r === 0 || r === h - 1 || c === 0 || c === w - 1) ctx.drawImage(tex('obsidian', 90), -w * B / 2 + c * B, -(h - r) * B, B + 1, B + 1);
  ctx.restore();
}
function draw(t) {
  const ri = runOf(t), hs = ri >= 0 ? E.hits[ri] : [], shk = shakeOf(t, hs.map(h => [h, 3, 14]));
  ctx.save(); ctx.translate(shk[0], shk[1]); ground(t); board(t);
  // the block: present during a run (re-appears for each run), cracks grow, it shatters at the end
  if (ri >= 0 && ri < 3 && t < E.portal) {
    const p = prgOf(t, ri), pop = ease.outBack(prog(t, E.start[ri] - .3, E.start[ri] - .05)), broke = p >= 1, bt = t - (E.start[ri] + E.dur[ri]);
    if (!broke || (bt < .6 && false)) { ctx.save(); ctx.translate(BX + BS / 2, GY - BS / 2); ctx.scale(pop, pop); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('obsidian', BS), -BS / 2, -BS / 2, BS, BS);
      if (p > 0) ctx.drawImage(tex('crack' + Math.min(9, Math.floor(p * 10)), BS), -BS / 2, -BS / 2, BS, BS); ctx.restore(); }
    else if (bt < .7) for (let k = 0; k < 9; k++) { const ph = prog(t, E.start[ri] + E.dur[ri], E.start[ri] + E.dur[ri] + .7), an = k * .7 + 1; ctx.save(); ctx.globalAlpha = 1 - ph; ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('obsidian', 40), BX + BS / 2 + Math.cos(an) * 150 * ph - 20, GY - BS / 2 + Math.sin(an) * 110 * ph + 260 * ph * ph - 20, 40, 40); ctx.restore(); }
  }
  portal(t);
  // stickman swings along the hits
  let arm = 85, face = { eyes: 'dot', mouth: 'smile', look: 3 }, lean = 3, pick = 'dpick';
  if (ri >= 0) pick = ri === 1 ? 'npick' : 'dpick';
  const mining = ri >= 0 && t >= E.start[ri] && t < E.start[ri] + E.dur[ri] && t < E.portal;
  if (mining) { const ph = ((t - E.start[ri]) % .35) / .35; arm = lerp(165, 70, ease.in(clamp(ph * 1.6, 0, 1))); lean = 4 + 6 * (arm < 100 ? 1 : 0); face = { eyes: 'flat', mouth: 'big', look: 4 }; }
  if (t >= E.portal) { arm = 60; face = { eyes: 'happy', mouth: 'smile', look: 0 }; }
  const glint = ri === 2 && t >= E.ench ? t : 0;
  if (glint && t < E.start[2] + 1.6) sparkles(SX + 120, GY - 330, t, 6, 6, 110, '#b45aff');
  whiteStick({ x: SX, y: GY, s: 1.35, dir: 1, pose: { lean, armF: [arm - 30, 30], armB: [-14, 14], legF: [10, 4], legB: [-10, 4] }, face, faceColor: '#111', item: t >= E.title + .3 ? it => holdPick(it, pick, arm, glint) : null });
  ctx.restore();
  const sp = (id, k) => C[id].speech[k];
  if (t >= sp('o5', 0) - .05 && t < sp('o5', 1) + .4) bubble(['Time for a Nether portal!'], SX, GY - 330, ease.outBack(prog(t, sp('o5', 0) - .05, sp('o5', 0) + .13)) * (1 - prog(t, sp('o5', 1) + .28, sp('o5', 1) + .4)));
  drawCaptions(caps, t, { y: 1830, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 1540, 'FOLLOW FOR MORE!');
}
