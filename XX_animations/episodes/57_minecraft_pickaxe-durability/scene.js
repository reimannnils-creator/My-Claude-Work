// Episode 57 - "How many blocks can each pickaxe mine before it breaks?" Durability board (Java Edition, one use per block, no Unbreaking):
// gold 32, wood 59, stone 131, iron 250, diamond 1561, netherite 2031. Stickman keeps mining a block with the newest tier. Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const GY = 1500, SX = 420, BX = 650, BS = 170;
const ROWS = [['GOLD', 'gpick'], ['WOOD', 'wpick'], ['STONE', 'spick'], ['IRON', 'ipick'], ['DIAMOND', 'dpick'], ['NETHERITE', 'npick']];
console.assert(E.dur.join() === '32,59,131,250,1561,2031', 'durabilities');
const caps = buildCaptions([
  { cue: 'd1', text: 'How many blocks can each pickaxe mine before it breaks?' }, { cue: 'd2', text: 'Golden pickaxe: thirty-two. Wooden: fifty-nine.' },
  { cue: 'd3', text: 'Stone: one hundred thirty-one. Iron: two hundred fifty.' }, { cue: 'd4', text: 'Diamond: one thousand five hundred sixty-one. Netherite: two thousand thirty-one.' },
  { cue: 'd5', text: 'That is a lot of blocks!' }, { cue: 'd6', text: 'And Unbreaking makes them last even longer. Follow for more!' },
]);
const cur = t => { let i = -1; for (let j = 0; j < 6; j++) if (t >= E.row[j]) i = j; return i; };
function ground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#4f9cff'); g.addColorStop(1, '#bfe3ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, w] of [[80, 230, 220], [700, 180, 260]]) { const xx = (x + t * 7) % (W + 300) - 150; ctx.fillRect(xx, y, w, 36); ctx.fillRect(xx + 40, y - 30, w * .55, 32); }
  ctx.imageSmoothingEnabled = false; if (!ground.tg) ground.tg = tint(IMG.grass, '#79c05a');
  for (let c = 0; c < 13; c++) { ctx.drawImage(ground.tg, c * 90, GY, 91, 91); for (let r = 1; r < 5; r++) ctx.drawImage(tex('dirt', 90), c * 90, GY + r * 90, 91, 91); }
}
function board(t) {
  const a = ease.out(prog(t, E.title, E.title + .4)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  mcText('BLOCKS PER PICKAXE', 540, 330, { k: 7, color: '#ffff55', outline: true });
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(70, 385, 940, 630); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 4; ctx.strokeRect(70, 385, 940, 630);
  ROWS.forEach(([name, ic], i) => {
    if (t < E.row[i]) return; const y = 465 + i * 100, k = ease.outBack(prog(t, E.row[i], E.row[i] + .3)), n = prog(t, E.num[i], E.num[i] + .5);
    ctx.save(); ctx.translate(140, y); ctx.scale(k, k); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(ic, 76), -38, -38, 76, 76); ctx.restore();
    mcText(name, 200, y + 10, { k: 5, align: 'left', alpha: k });
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(480, y - 14, 320, 28); ctx.fillStyle = i === 5 ? '#55ff55' : '#ffaa00'; ctx.fillRect(480, y - 14, 320 * (E.dur[i] / 2031) * ease.out(n), 28);
    if (n > 0) { const k2 = ease.outBack(n); ctx.save(); ctx.translate(990, y); ctx.scale(k2, k2); mcText(String(E.dur[i]), 0, 14, { k: 7, align: 'right', color: i === 5 ? '#55ff55' : '#ffff55', outline: true }); ctx.restore(); }
  });
  ctx.restore();
}
function holdPick(it, name, a) {
  const rot = Math.atan2(Math.cos(rad(a)), Math.sin(rad(a))) + rad(14);
  ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  const im = tex(name, 150), out = silhouette(im, '#000');
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(out, -15 + dx, -136 + dy);
  ctx.drawImage(im, -15, -136); ctx.restore();
}
function draw(t) {
  const ri = cur(t), shk = t >= E.row[0] ? shakeOf(t, Array.from({ length: 60 }, (_, k) => [E.row[0] + k * .42 + .2, 3, 14]).filter(h => h[0] < t + .1)) : [0, 0];
  ctx.save(); ctx.translate(shk[0], shk[1]); ground(t); board(t);
  // a stone block keeps cracking while he mines
  const ph = t >= E.row[0] ? ((t - E.row[0]) % .42) / .42 : 0, ci = t >= E.row[0] ? Math.min(9, Math.floor(((t - E.row[0]) % 2.1) / 2.1 * 10)) : -1;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('stone', BS), BX, GY - BS, BS, BS); if (ci >= 0) ctx.drawImage(tex('crack' + ci, BS), BX, GY - BS, BS, BS);
  let arm = 85, face = { eyes: 'dot', mouth: 'smile', look: 3 }, lean = 3;
  if (t >= E.row[0]) { arm = lerp(165, 70, ease.in(clamp(ph * 1.6, 0, 1))); lean = 4 + 6 * (arm < 100 ? 1 : 0); face = { eyes: 'flat', mouth: 'big', look: 4 }; }
  if (t >= E.lot) { arm = 60; face = { eyes: 'wide', mouth: 'o', look: 2 }; }
  const pick = ROWS[Math.max(0, ri)][1];
  whiteStick({ x: SX, y: GY, s: 1.35, dir: 1, pose: { lean, armF: [arm - 30, 30], armB: [-14, 14], legF: [10, 4], legB: [-10, 4] }, face, faceColor: '#111', item: t >= E.title + .3 ? it => holdPick(it, pick, arm) : null });
  ctx.restore();
  const sp = (id, k) => C[id].speech[k];
  if (t >= sp('d5', 0) - .05 && t < sp('d5', 1) + .4) bubble(['That is a lot of blocks!'], SX, GY - 330, ease.outBack(prog(t, sp('d5', 0) - .05, sp('d5', 0) + .13)) * (1 - prog(t, sp('d5', 1) + .28, sp('d5', 1) + .4)));
  drawCaptions(caps, t, { y: 1830, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 1660, 'FOLLOW FOR MORE!');
}
