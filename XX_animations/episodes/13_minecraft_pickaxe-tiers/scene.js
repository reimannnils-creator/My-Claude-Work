// Episode 13 - "Pickaxe tiers, ranked" (Minecraft stickman sketch).
// Every tier: name, matching pickaxe mines the matching block (3 hits, break, drop). Hard cuts between tiers.
// Gold: the golden pickaxe is wood tier, the gold ore drops nothing.
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const GY = 1200, S = 1.08, BX = 680, BW = 240, SX = 440;
const TIERS = [
  { id: 'tw', name: 'WOODEN', pick: 'wpick', block: 'log', env: 'sky', drop: 'log', col: '#d9b074' },
  { id: 'ts', name: 'STONE', pick: 'spick', block: 'stone', env: 'cave', drop: 'cobble', col: '#d0d0d0' },
  { id: 'tc', name: 'COPPER', pick: 'cpick', block: 'copperore', env: 'cave', drop: 'rawcopper', col: '#ff9a6a' },
  { id: 'ti', name: 'IRON', pick: 'ipick', block: 'ironore', env: 'cave', drop: 'rawiron', col: '#ffffff' },
  { id: 'td', name: 'DIAMOND', pick: 'dpick', block: 'diamondore', env: 'deep', drop: 'diamond', col: '#5cf2e0' },
  { id: 'tn', name: 'NETHERITE', pick: 'npick', block: 'debris', env: 'nether', drop: 'debris', col: '#c9aaaa' },
  { id: 'tg', name: 'GOLD', pick: 'gpick', block: 'goldore', env: 'cave', drop: null, col: '#FFD60A' },
];
const N = TIERS.length;
const SLOT = 128, SLOT_GAP = 10, SLOT_Y = 470;
const slotX = i => 540 + (i - 3) * (SLOT + SLOT_GAP);

// ------------------------------------------------------------------ static environments (built once)
const ENV = {}; let GRASS;
function buildEnv(kind) {
  const c = canvasOf(W, H), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const r = rng(kind.length * 7 + 3);
  if (kind === 'sky') {
    const gr = g.createLinearGradient(0, 0, 0, GY); gr.addColorStop(0, '#4f9bff'); gr.addColorStop(1, '#cfeaff');
    g.fillStyle = gr; g.fillRect(0, 0, W, GY);
  } else {
    const wall = { cave: 'stone', deep: 'deepslate', nether: 'netherrack' }[kind];
    for (let y = 0; y < GY; y += 120) for (let x = 0; x < W; x += 120) {
      g.drawImage(tex(wall, 120), x, y);
      g.fillStyle = `rgba(0,0,0,${(.58 + r() * .12).toFixed(3)})`; g.fillRect(x, y, 120, 120);
    }
    if (kind === 'nether') { g.fillStyle = 'rgba(150,30,0,.3)'; g.fillRect(0, 0, W, GY); }
    else { g.drawImage(tex('torch', 110), 90, 960); }
    const gl = g.createRadialGradient(kind === 'nether' ? 540 : 145, kind === 'nether' ? GY : 1000, 10, kind === 'nether' ? 540 : 145, kind === 'nether' ? GY : 1000, kind === 'nether' ? 700 : 420);
    gl.addColorStop(0, kind === 'nether' ? 'rgba(255,120,30,.5)' : 'rgba(255,190,80,.35)'); gl.addColorStop(1, 'rgba(255,150,40,0)');
    g.fillStyle = gl; g.fillRect(0, 0, W, H);
  }
  // floor
  const floor = { sky: 'grass', cave: 'stone', deep: 'deepslate', nether: 'netherrack' }[kind];
  for (let y = GY; y < H; y += 120) for (let x = 0; x < W; x += 120) {
    const top = y === GY;
    g.drawImage(floor === 'grass' ? (top ? GRASS : tex('dirt', 120)) : tex(floor, 120), x, y);
    g.fillStyle = `rgba(0,0,0,${(top ? .0 : .25 + r() * .1).toFixed(3)})`; g.fillRect(x, y, 120, 120);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, y, 120, 3);
  }
  const fade = g.createLinearGradient(0, GY, 0, H); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.55)');
  g.fillStyle = fade; g.fillRect(0, GY, W, H - GY);
  return c;
}
function drawEnv(kind, t) {
  if (!GRASS) { const c = canvasOf(16, 16); c.getContext('2d').drawImage(tint(IMG.grasstop, '#79C05A'), 0, 0); GRASS = tex('grass', 120, c); }
  if (!ENV[kind]) ENV[kind] = buildEnv(kind);
  ctx.drawImage(ENV[kind], 0, 0);
  if (kind === 'sky') {                                   // drifting blocky clouds
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    [[80, 800, 1], [640, 920, .8], [330, 700, .7]].forEach(([x, y, s], i) => {
      const cx = (x + t * (6 + i * 3)) % (W + 420) - 210;
      [[0, 1, 4, 1], [1, 0, 3, 1], [0, 2, 5, 1]].forEach(([dx, dy, w, h]) => ctx.fillRect(cx + dx * 60 * s, y + dy * 50 * s, w * 60 * s, h * 50 * s));
    });
  }
}

// ------------------------------------------------------------------ tier state
const tierAt = t => { let k = 0; for (let i = 0; i < N; i++) if (t >= E.tier_start[i]) k = i; return k; };
const hitsOf = i => E.hits[i];
function swingK(t, i) {                                 // arm angle theta (deg from hanging down, 90 = forward) and hit emphasis
  const H = hitsOf(i); let th = 90, em = 0;
  for (const h of H) {
    if (t >= h - .22 && t < h) { th = lerp(155, 68, ease.in(prog(t, h - .22, h))); em = prog(t, h - .22, h); }
    else if (t >= h && t < h + .08) { th = lerp(68, 90, prog(t, h, h + .08)); em = 1 - prog(t, h, h + .12); }
    else if (t >= h + .08 && t < h + .16) em = Math.max(em, 1 - prog(t, h, h + .16));
  }
  if (t < H[0] - .22 && t > H[0] - .5) th = lerp(90, 155, ease.out(prog(t, H[0] - .5, H[0] - .22)));   // wind up before the first swing
  return { th, em };
}

// ------------------------------------------------------------------ blocks, chips, drops
function drawBlock(name, shakeX = 0) {
  const x = BX + shakeX, y = GY - BW;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(name, BW), x, y);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y, BW, 6); ctx.fillRect(x, y, 6, BW);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x, y + BW - 8, BW, 8); ctx.fillRect(x + BW - 8, y, 8, BW);
  ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 4; ctx.strokeRect(x, y, BW, BW);
}
function chips(t, t0, name, seed) {
  const age = t - t0; if (age < 0 || age > .8) return;
  const r = rng(seed), src = tex(name, 64);
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < 22; i++) {
    const a = -Math.PI * (.1 + .8 * r()), v = 380 + r() * 520, s = 22 + r() * 22;
    const x = BX + BW / 2 + Math.cos(a) * v * age + (r() - .5) * 90, y = GY - BW / 2 + Math.sin(a) * v * age + 1800 * age * age / 2;
    ctx.globalAlpha = 1 - prog(age, .45, .8);
    ctx.drawImage(src, Math.floor(r() * 34), Math.floor(r() * 34), 30, 30, x - s / 2, y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}
function dropAt(t, i) {                                 // item popping out of the broken block, then flying into the stickman
  const T = TIERS[i]; if (!T.drop || t < E.brk[i] + .02) return;
  const b = E.brk[i], age = t - b, col = E.collect[i], size = 78;
  const home = [BX + BW / 2 - 20, GY - 70];
  let x = home[0], y = home[1], sc = 1;
  const pop = prog(age, 0, .4);
  y = lerp(GY - BW / 2, home[1], ease.outBounce(pop)) - 90 * Math.sin(Math.PI * Math.min(1, pop)) * (1 - pop);
  if (t >= col) {
    const u = ease.in(prog(t, col, col + .35)); if (u >= 1) return;
    const target = [SX + 40, GY - 110];
    x = lerp(home[0], target[0], u); y = lerp(home[1], target[1], u) - 60 * Math.sin(Math.PI * u); sc = 1 - .5 * u;
  } else y += Math.sin(t * 5) * 6;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, GY - 6, 36 * sc, 9 * sc, 0, 0, 7); ctx.fill();
  const im = IMG[T.drop], flat = T.drop === 'log' || T.drop === 'cobble' || T.drop === 'debris';
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.imageSmoothingEnabled = false;
  const sh = Math.cos((t - b) * 3);                       // item spins around its vertical axis
  ctx.scale(Math.max(.25, Math.abs(sh)), 1);
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) { ctx.save(); ctx.globalAlpha = .75; ctx.drawImage(silhouette(tex(T.drop, size), '#000'), -size / 2 + dx, -size / 2 + dy); ctx.restore(); }
  ctx.drawImage(tex(T.drop, size), -size / 2, -size / 2);
  ctx.restore();
  if (!flat && t < col) sparkles(x, y, t, 40 + i, 5, 70, '#fff');
}

// ------------------------------------------------------------------ stickman
function holdPick(it, name, th, em) {
  const size = 150, rot = Math.atan2(Math.cos(rad(th)), Math.sin(rad(th))) + rad(14 + 12 * em);
  ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  const im = tex(name, size), out = silhouette(im, '#000');
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(out, -14 + dx, -136 + dy);
  ctx.drawImage(im, -14, -136);
  ctx.restore();
}
function hero(t, i) {
  const T = TIERS[i], { th, em } = swingK(t, i), isGold = i === N - 1;
  let armF = [th - 30, 30], armB = [-8, 14], lean = 4 + 14 * em, face = { eyes: 'dot', mouth: 'smile', look: 0 }, steam = false, q = false;
  const brk = E.brk[i];
  if (t >= brk + .05 && !isGold) face = { eyes: 'happy', mouth: 'big', look: 0 };
  if (isGold && t >= brk + .02) {                       // nothing dropped
    face = { eyes: 'wide', mouth: 'o', look: 0 }; lean = 0; q = t < brk + 1.05;
    if (t >= brk + .55) face = { eyes: 'flat', mouth: 'flat', look: 0 };
  }
  const tq = C.tq;
  if (t >= tq.start - .05) {                            // "Why? I mean... what is this?!"
    face = { eyes: 'wide', mouth: 'big', look: 0 }; steam = t < tq.end;
    const k = ease.out(prog(t, tq.start, tq.start + .25));
    armF = [lerp(armF[0], 118, k), lerp(armF[1], 20, k)]; armB = [-116 * k - 8 * (1 - k), 20]; lean = lerp(lean, -8, k);
  }
  if (t >= C.te.start) { face = { eyes: 'flat', mouth: 'flat', look: 0 }; steam = false; armF = [60, 30]; armB = [-8, 14]; lean = 4; }
  const J = whiteStick({
    x: SX, y: GY, dir: 1, pose: { lean, armF, armB, legF: [6, 0], legB: [-6, 0] }, face, faceColor: '#111',
    item: it => holdPick(it, T.pick, t >= C.te.start ? 90 : (t >= tq.start - .05 ? 100 : th), em),
  });
  if (q) text('?', J.hd[0] + 10, J.headTop - 44, { size: 100, color: '#ff4b3a', stroke: '#000', strokeW: 12, alpha: ease.out(prog(t, brk + .1, brk + .25)) });
  if (steam) for (let k = 0; k < 6; k++) {
    const tau = (t * 2.2 + k * .17) % 1, side = k % 2 ? 1 : -1;
    ctx.globalAlpha = (1 - tau) * .9; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
    const s = 16 + tau * 20, x = J.hd[0] + side * (40 + tau * 30), y = J.hd[1] - 6 - tau * 90;
    ctx.fillRect(x - s / 2, y - s / 2, s, s); ctx.strokeRect(x - s / 2, y - s / 2, s, s); ctx.globalAlpha = 1;
  }
  return J;
}

// ------------------------------------------------------------------ HUD
function drawSlot(i, x, y, size, active) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#000'; ctx.fillRect(-size / 2 - 5, -size / 2 - 5, size + 10, size + 10);
  ctx.fillStyle = '#8b8b8b'; ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = '#373737'; ctx.fillRect(-size / 2, -size / 2, size, 8); ctx.fillRect(-size / 2, -size / 2, 8, size);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-size / 2 + 8, size / 2 - 8, size - 8, 8); ctx.fillRect(size / 2 - 8, -size / 2 + 8, 8, size - 8);
  if (active) { ctx.strokeStyle = '#FFE15A'; ctx.lineWidth = 8; ctx.strokeRect(-size / 2 - 8, -size / 2 - 8, size + 16, size + 16); }
  ctx.restore();
}
function icon(name, x, y, size) {
  ctx.save(); ctx.imageSmoothingEnabled = false; const im = tex(name, size), out = silhouette(im, '#2a2a2a');
  for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) ctx.drawImage(out, x - size / 2 + dx, y - size / 2 + dy);
  ctx.drawImage(im, x - size / 2, y - size / 2); ctx.restore();
}
function slotsStrip(t) {
  const cur = tierAt(t), slide = prog(t, E.slide0, E.slide1);
  for (let i = 0; i < N; i++) {
    if (t < E.slot[i]) { if (i < N - 1) { ctx.save(); ctx.globalAlpha = .45; drawSlot(i, slotX(i), SLOT_Y, SLOT, false); ctx.restore(); } continue; }
    const k = ease.outBack(prog(t, E.slot[i], E.slot[i] + .3));
    ctx.save(); ctx.translate(slotX(i), SLOT_Y); ctx.scale(k, k); ctx.translate(-slotX(i), -SLOT_Y);
    const gone = i === N - 1 && slide > 0;                // gold slot empties when its pickaxe moves to the wooden slot
    ctx.globalAlpha = gone ? 1 - prog(slide, .6, 1) : 1;
    drawSlot(i, slotX(i), SLOT_Y, SLOT, i === cur && t < C.te.start);
    if (!gone || slide < .01) icon(TIERS[i].pick, slotX(i), SLOT_Y, 96);
    ctx.restore();
  }
  if (slide > 0) {                                        // golden pickaxe joins the wooden one
    const u = ease.inOut(slide), x = lerp(slotX(N - 1), slotX(0) + 24, u), y = lerp(SLOT_Y, SLOT_Y + 8, u);
    icon('gpick', x, y, lerp(96, 76, u));
  }
}
function tierName(t) {
  const i = tierAt(t); if (t < E.tier_start[0]) return;
  const T = TIERS[i], a = E.tier_start[i], k = ease.outBack(prog(t, a, a + .25));
  const label = t >= C.te.start + .9 ? 'GOLD = WOOD TIER' : T.name;
  const col = t >= C.te.start + .9 ? '#FFD60A' : T.col;
  ctx.save(); ctx.translate(540, 640); ctx.scale(k, k);
  mcText(label, 0, 0, { k: label.length > 12 ? 8 : 10, color: col, outline: true });
  ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 't0', text: 'Pickaxe tiers, ranked.' },
  { cue: 'te', text: 'Gold tools mine like wood. Follow for more!' },
]);

// ------------------------------------------------------------------ main
const ZOOM = 1.25, ZX = 620;                             // the mining scene is shown enlarged, the HUD stays unscaled
function draw(t) {
  const i = tierAt(t), T = TIERS[i];
  ctx.save(); ctx.translate(ZX, GY); ctx.scale(ZOOM, ZOOM); ctx.translate(-ZX, -GY);
  drawEnv(T.env, t);
  const hitNow = E.hits[i].filter(h => t >= h && t < h + .12), sh = hitNow.length ? Math.sin(t * 160) * 6 * (1 - (t - hitNow[0]) / .12) : 0;
  if (t < E.brk[i]) {
    drawBlock(T.block, sh);
    const n = E.hits[i].filter(h => t >= h).length;
    if (n >= 1) { ctx.globalAlpha = .9; ctx.drawImage(tex('crack' + (n === 1 ? 2 : 6), BW), BX + sh, GY - BW); ctx.globalAlpha = 1; }
  }
  chips(t, E.brk[i], T.block, 60 + i);
  dropAt(t, i);
  const J = hero(t, i);
  ctx.restore();

  // title + tier strip
  const k = .85 + .15 * ease.outBack(prog(t, 0, .4));
  ctx.save(); ctx.translate(540, 310); ctx.scale(k, k); mcText('PICKAXE TIERS', 0, 0, { k: 10, color: '#ffffff', outline: true }); ctx.restore();
  slotsStrip(t); tierName(t);

  if (t >= C.tq.start - .05 && t < C.tq.end + .4) {
    const a = C.tq.start - .05, b = C.tq.end + .35;
    bubble(['Why? I mean...', 'what is this?!'], ZX + (J.hd[0] - ZX) * ZOOM, GY + (J.headTop - 4 - GY) * ZOOM, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  followButton(t, E.follow, 840);
  drawCaptions(CAPS, t, { y: 1460, size: 78, maxW: 940, hi: '#FFE15A' });
}
