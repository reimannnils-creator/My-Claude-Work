// Episode 58 - "How many items can each fuel smelt in a furnace?" Fuel board (Java Edition burn times / 200 ticks per item):
// planks 1.5, coal 8, blaze rod 12, dried kelp block 20, lava bucket 100. Each fuel is thrown into the furnace as its row appears. Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const GY = 1500, SX = 380, FX = 690, FS = 190;
const ROWS = [['WOODEN PLANK', 'planks', 76], ['COAL', 'coal', 76], ['BLAZE ROD', 'blaze', 76], ['DRIED KELP BLOCK', 'kelp', 76], ['LAVA BUCKET', 'lava', 76]];
console.assert([300, 1600, 2400, 4001, 20000].map(x => Math.floor(x / 20) / 10).join() === '1.5,8,12,20,100', 'items per fuel');
const caps = buildCaptions([
  { cue: 'u1', text: 'How many items can each fuel smelt in a furnace?' }, { cue: 'u2', text: 'A wooden plank: one and a half. Coal: eight.' },
  { cue: 'u3', text: 'A blaze rod: twelve. A block of dried kelp: twenty.' }, { cue: 'u4', text: 'And a bucket of lava: one hundred!' },
  { cue: 'u5', text: 'Lava it is!' }, { cue: 'u6', text: 'Smelting takes ten seconds per item. Follow for more!' },
]);
function ground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#4f9cff'); g.addColorStop(1, '#bfe3ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, w] of [[80, 230, 220], [700, 180, 260]]) { const xx = (x + t * 7) % (W + 300) - 150; ctx.fillRect(xx, y, w, 36); ctx.fillRect(xx + 40, y - 30, w * .55, 32); }
  ctx.imageSmoothingEnabled = false; if (!ground.tg) ground.tg = tint(IMG.grass, '#79c05a');
  for (let c = 0; c < 13; c++) { ctx.drawImage(ground.tg, c * 90, GY, 91, 91); for (let r = 1; r < 5; r++) ctx.drawImage(tex('dirt', 90), c * 90, GY + r * 90, 91, 91); }
}
function board(t) {
  const a = ease.out(prog(t, E.title, E.title + .4)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  mcText('ITEMS PER FUEL', 540, 330, { k: 7, color: '#ffff55', outline: true });
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(70, 385, 940, 590); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 4; ctx.strokeRect(70, 385, 940, 590);
  ROWS.forEach(([name, ic], i) => {
    const t0 = E.row[i] + .55; if (t < t0) return; const y = 470 + i * 108, k = ease.outBack(prog(t, t0, t0 + .3)), n = prog(t, E.num[i], E.num[i] + .5), v = E.items[i];
    ctx.save(); ctx.translate(140, y); ctx.scale(k, k); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(ic, 76), -38, -38, 76, 76); ctx.restore();
    mcText(name, 200, y + 8, { k: 4, align: 'left', alpha: k });
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(200, y + 30, 640, 20); ctx.fillStyle = i === 4 ? '#ff7a1a' : '#ffaa00'; ctx.fillRect(200, y + 30, 640 * (v / 100) * ease.out(n), 20);
    if (n > 0) { const k2 = ease.outBack(n); ctx.save(); ctx.translate(990, y); ctx.scale(k2, k2); mcText(String(v), 0, 14, { k: 7, align: 'right', color: i === 4 ? '#ff9a3a' : '#ffff55', outline: true }); ctx.restore(); }
  });
  ctx.restore();
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ground(t); board(t);
  const first = t >= E.row[0] + .5, lit = first;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(lit ? 'furnaceon' : 'furnace', FS), FX, GY - FS, FS, FS);
  if (lit) for (let k = 0; k < 4; k++) { const ph = ((t * 1.3 + k * .27) % 1); ctx.fillStyle = `rgba(255,${150 + k * 20},40,${(1 - ph) * .8})`; ctx.fillRect(FX + 40 + k * 28 + Math.sin(t * 6 + k) * 5, GY - FS - 20 - ph * 90, 16, 22); }
  // fuel flying from his hand into the furnace
  ROWS.forEach(([, ic], i) => { const t0 = E.row[i], k = prog(t, t0, t0 + .5); if (k > 0 && k < 1) { const x = lerp(SX + 150, FX + FS / 2, k), y = lerp(GY - 270, GY - FS / 2, k) - Math.sin(k * Math.PI) * 190; ctx.save(); ctx.translate(x, y); ctx.rotate(k * 6); ctx.drawImage(tex(ic, 70), -35, -35); ctx.restore(); } });
  let arm = 70, face = { eyes: 'dot', mouth: 'smile', look: 3 };
  ROWS.forEach((_, i) => { const t0 = E.row[i]; if (t >= t0 - .15 && t < t0 + .2) { arm = lerp(150, 60, ease.out(prog(t, t0 - .15, t0 + .2))); face = { eyes: 'flat', mouth: 'big', look: 4 }; } });
  if (t >= E.lava) face = { eyes: 'happy', mouth: 'big', look: 2 };
  whiteStick({ x: SX, y: GY, s: 1.35, dir: 1, pose: { lean: 3, armF: [arm - 30, 30], armB: [-14, 14], legF: [10, 4], legB: [-10, 4] }, face, faceColor: '#111' });
  const sp = (id, k) => C[id].speech[k];
  if (t >= sp('u5', 0) - .05 && t < sp('u5', 1) + .4) bubble(['Lava it is!'], SX, GY - 330, ease.outBack(prog(t, sp('u5', 0) - .05, sp('u5', 0) + .13)) * (1 - prog(t, sp('u5', 1) + .28, sp('u5', 1) + .4)));
  if (t >= E.ten) mcText('1 ITEM = 10 SECONDS', 540, 1150, { k: 5, color: '#ffffff', outline: true, alpha: ease.out(prog(t, E.ten, E.ten + .4)) });
  drawCaptions(caps, t, { y: 1830, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 1660, 'FOLLOW FOR MORE!');
}
