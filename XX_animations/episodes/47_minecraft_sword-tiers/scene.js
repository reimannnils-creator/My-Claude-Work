// Episode 47 - "Sword tiers: hits to kill a zombie". Board of all six swords (Java Edition, fully charged hits) above, the stickman testing each sword below.
// Zombie = original entity texture as a 3D box model (mc3d.js), swords = original item textures. Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const GY = 1560, S = 1.35;
const SW = [['wsword', 'WOOD', 4], ['gsword', 'GOLD', 4], ['ssword', 'STONE', 5], ['isword', 'IRON', 6], ['dsword', 'DIAMOND', 7], ['nsword', 'NETHERITE', 8]];
const DEAL = d => d * (1 - Math.max(.4, 2 - d / 2) / 25);           // zombie: 2 armor points
const HITS = SW.map(s => Math.ceil(20 / DEAL(s[2]) - 1e-9));
console.assert(HITS.join() === '6,6,5,4,3,3', 'hits ' + HITS);
const caps = buildCaptions([
  { cue: 's1', text: 'How many hits does each sword need to kill a zombie?' },
  { cue: 's3', text: 'Wooden sword: six hits. Not five, because zombies have a little natural armor.' },
  { cue: 's4', text: 'Golden sword: also six. Stone: five. Iron: four.' }, { cue: 's5', text: 'Diamond: three. Netherite: also three.' },
  { cue: 's7', text: 'For zombies, yes. Follow for more!' },
]);
const ZOMBIE = sw => [
  { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: sw } }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: -sw } },
  { x0: -4, y0: 12, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 },
  { x0: -8, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } }, { x0: 4, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } },
  { x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
];
function ground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#4f9cff'); g.addColorStop(1, '#bfe3ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, w] of [[80, 230, 220], [700, 180, 260]]) { const xx = (x + t * 7) % (W + 300) - 150; ctx.fillRect(xx, y, w, 36); ctx.fillRect(xx + 40, y - 30, w * .55, 32); }
  ctx.imageSmoothingEnabled = false; if (!ground.tg) ground.tg = tint(IMG.grass, '#79c05a');
  for (let c = 0; c < 13; c++) { ctx.drawImage(ground.tg, c * 90, GY, 91, 91); for (let r = 1; r < 5; r++) ctx.drawImage(tex('dirt', 90), c * 90, GY + r * 90, 91, 91); }
}
function board(t) {
  const a = ease.out(prog(t, E.title, E.title + .4)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  mcText('HITS TO KILL A ZOMBIE', 540, 330, { k: 7, color: '#ffff55', outline: true });
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(70, 385, 940, 610); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 4; ctx.strokeRect(70, 385, 940, 610);
  for (let i = 0; i < 6; i++) {
    const r = E.row[i]; if (t < r) continue;
    const y = 445 + i * 95, k = ease.outBack(prog(t, r, r + .3)), best = t >= E.yes && i === 4;
    if (best) { ctx.fillStyle = 'rgba(85,255,85,.22)'; ctx.fillRect(80, y - 45, 920, 90); ctx.strokeStyle = '#55ff55'; ctx.lineWidth = 5; ctx.strokeRect(80, y - 45, 920, 90); }
    ctx.save(); ctx.translate(140, y); ctx.scale(k, k); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(SW[i][0], 72), -36, -36, 72, 72); ctx.restore();
    mcText(SW[i][1], 200, y + 12, { k: 5, align: 'left', alpha: k });
    const hs = E.hits[i];                                                              // pips fill as the hits land below
    for (let p = 0; p < HITS[i]; p++) { const on = t >= hs[p]; ctx.fillStyle = on ? '#ff5555' : 'rgba(255,255,255,.18)'; ctx.fillRect(560 + p * 52, y - 18, 40, 36); }
    if (t >= E.num[i]) withPopMc(t, E.num[i], 940, y, () => mcText(String(HITS[i]), 0, 18, { k: 8, color: '#ffff55', outline: true }));
  }
  if (t >= E.row[0] + .2) mcText('Java Edition, full hits', 540, 978, { k: 3, color: '#dddddd', alpha: .8 });
  ctx.restore();
}
function withPopMc(t, t0, x, y, fn) { const k = ease.outBack(prog(t, t0, t0 + .3)); ctx.save(); ctx.translate(x, y); ctx.scale(k, k); fn(); ctx.restore(); }
function fightState(t) {
  let i = -1; for (let j = 0; j < 6; j++) if (t >= E.fight[j]) i = j;
  return i;
}
function holdSword(it, name, a) {
  const rot = Math.atan2(Math.cos(rad(a)), Math.sin(rad(a))) + rad(14);
  ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  const im = tex(name, 140), out = silhouette(im, '#000');
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(out, -14 + dx, -126 + dy);
  ctx.drawImage(im, -14, -126); ctx.restore();
}
function draw(t) {
  const i = fightState(t), hs = i >= 0 ? E.hits[i] : [], last = hs.length ? hs[hs.length - 1] : -9;
  const shk = shakeOf(t, hs.map(h => [h, 4, 14])); ctx.save(); ctx.translate(shk[0], shk[1]);
  ground(t); board(t);
  // zombie: pops in at the start of each fight, knocked back a bit per hit, falls over and puffs away after the last
  if (i >= 0) {
    const t0 = E.fight[i], n = hs.filter(h => t >= h).length, deal = DEAL(SW[i][2]), hp = Math.max(0, 20 - n * deal);
    const spawn = ease.outBack(prog(t, t0, t0 + .25)), dead = t >= last ? prog(t, last, last + .35) : 0;
    let kb = 0, red = 0; for (const h of hs) if (t >= h && t < h + .3) { kb = 18 * (1 - prog(t, h, h + .3)); red = t < h + .14 ? 1 : 0; }
    if (dead < 1) {
      ctx.save(); ctx.globalAlpha *= 1 - dead * dead; ctx.translate(700 + kb, GY + 6); ctx.scale(spawn, spawn); if (red) ctx.filter = `sepia(.8) saturate(3) hue-rotate(-30deg)`;
      drawBoxes(0, 0, 9.4, ZOMBIE(0), { img: IMG.zombie, yaw: -62, pitch: 6, roll: -dead * 1.4, outline: .35 }); ctx.restore();
      // health bar with the exact HP
      if (spawn > .9 && dead === 0) {
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(560, GY - 400, 280, 34); ctx.fillStyle = hp < 1 ? '#ffaa00' : '#ff5555'; ctx.fillRect(564, GY - 396, 272 * hp / 20, 26);
        mcText(hp.toFixed(hp % 1 ? 1 : 0) + ' HP', 700, GY - 425, { k: 4, outline: true, color: hp < 1 && hp > 0 ? '#ffaa00' : '#ffffff' });
      }
    }
    if (t >= last && t < last + .6) for (let k = 0; k < 7; k++) { const ph = prog(t, last, last + .6), an = k * .9; ctx.fillStyle = `rgba(230,230,230,${1 - ph})`; ctx.fillRect(700 + Math.cos(an) * 110 * ph - 14, GY - 140 + Math.sin(an) * 90 * ph - 14 - 60 * ph, 28, 28); }
    // "0.3 HP left!" on the wooden sword's fifth hit
    if (i === 0 && t >= hs[4] + .1 && t < hs[5]) { const k = ease.outBack(prog(t, hs[4] + .1, hs[4] + .4)); ctx.save(); ctx.translate(700, GY - 520); ctx.scale(k, k); mcText('0.3 HP LEFT!', 0, 0, { k: 6, color: '#ffaa00', outline: true }); ctx.restore(); }
  }
  // armor note (wooden sword, "natural armor")
  if (t >= E.armor && t < E.row[1] - .2) { const a = ease.out(prog(t, E.armor, E.armor + .3)) * (1 - prog(t, E.row[1] - .6, E.row[1] - .2)); mcText('ZOMBIE: 20 HP + 2 ARMOR', 540, 1110, { k: 5, color: '#ffffff', outline: true, alpha: a }); mcText('WOOD: 4 DMG -> 3.94 PER HIT', 540, 1170, { k: 5, color: '#ffff55', outline: true, alpha: a }); }
  // stickman: swings on every hit
  let arm = 60, face = { eyes: 'dot', mouth: 'smile', look: 0 }, lean = 2 + Math.sin(t * 2);
  for (const h of hs) { if (t >= h - .12 && t < h) arm = lerp(60, 160, prog(t, h - .12, h - .02)); else if (t >= h && t < h + .14) { arm = lerp(160, 70, ease.out(prog(t, h, h + .1))); lean = 10; face = { eyes: 'flat', mouth: 'big', look: 0 }; } }
  if (t >= E.ask) { arm = 120; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  if (t >= E.yes + .3) face = { eyes: 'happy', mouth: 'smile', look: 0 };
  const sword = i >= 0 ? SW[i][0] : 'wsword', showSword = t >= E.row[0];
  whiteStick({ x: 400, y: GY, s: S, dir: 1, pose: { lean, armF: [arm - 30, 30], armB: [-14, 14], legF: [10, 4], legB: [-10, 4] }, face, faceColor: '#111', item: showSword ? it => holdSword(it, t >= E.ask ? 'dsword' : sword, arm) : null });
  ctx.restore();
  const sp = (id, k) => C[id].speech[k];
  if (t >= sp('s2', 0) - .05 && t < sp('s2', 1) + .4) bubble(["Let's find out!"], 400, GY - 470, ease.outBack(prog(t, sp('s2', 0) - .05, sp('s2', 0) + .13)) * (1 - prog(t, sp('s2', 1) + .28, sp('s2', 1) + .4)));
  if (t >= sp('s6', 0) - .05 && t < sp('s6', 1) + .5) bubble(['So diamond is enough?'], 400, GY - 350, ease.outBack(prog(t, sp('s6', 0) - .05, sp('s6', 0) + .13)) * (1 - prog(t, sp('s6', 1) + .38, sp('s6', 1) + .5)));
  drawCaptions(caps, t, { y: 1830, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 1110, 'FOLLOW FOR MORE!');
}
