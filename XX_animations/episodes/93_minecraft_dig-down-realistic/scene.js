// Episode 93 - "Never dig straight down part 2 (realistic edition)". Answer to @VOLTRONE5-u4n ("who gets diamonds under dirt").
// Cross-section of a 1x1 shaft from the grass at Y 64: dirt, stone, time-lapse to deepslate (Y 0, slower), time-lapse to Y -56,
// diamond ore under his feet at Y -57 - and under it a cave with a lava lake (Y -59 and below). He mines the diamond and falls in.
// Rows are Minecraft Y levels; the player's feet height comes from TL.events.keys, each shaft block breaks when the feet pass its top.
const E = TL.events, C = TL.cues;
const B = 120, FEET_Y = 1080, XC = 540;                         // block size, feet position on screen
const hash = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 0) % 10000) / 10000; };

// ------------------------------------------------------------------ the player's height (Minecraft Y of his feet)
const KEYS = E.keys;
function feet(t) {
  if (t <= KEYS[0][0]) return KEYS[0][1];
  for (let i = 1; i < KEYS.length; i++) {
    const [t1, f1] = KEYS[i], [t0, f0] = KEYS[i - 1];
    if (t <= t1) { const u = (t - t0) / Math.max(1e-6, t1 - t0), fall = f1 < f0 && t1 - t0 < .6; return lerp(f0, f1, fall ? ease.in(u) : u); }
  }
  return KEYS[KEYS.length - 1][1];
}
// break time of the shaft block at row y: the moment the feet first drop below its top (y + 1)
const BREAK = {};
for (let t = 0; t < TL.total + .5; t += 1 / 240) { const f = feet(t); for (let y = Math.floor(f); y <= 64; y++) if (f < y + 1 - 1e-4 && BREAK[y] === undefined) BREAK[y] = t; }
const MINE = {}; for (const [y, t] of E.breaks) MINE[y] = { t, d: y === -1 ? E.mine_slow : y === -57 ? E.mine_dia : E.mine_d };
console.assert(BREAK[-57] !== undefined && Math.abs(BREAK[-57] - E.bDia) < .02 && BREAK[0] !== undefined, 'shaft breaks follow the feet');

// ------------------------------------------------------------------ the world
const CAVE = (c, y) => y <= -58 && y >= -63 && Math.abs(c) <= 4 + (y < -60 ? 1 : 0);     // the lava cave under the diamonds
function block(c, y) {                                            // texture name or null (air) or 'lava'
  if (y >= 65) return null;
  if (CAVE(c, y)) return y <= -59 ? 'lava' : null;
  if (y === 64) return 'grass';
  if (y >= 61) return 'dirt';
  if (y === -57 && Math.abs(c) <= 1) return 'ddiamond';
  if (y === -56 && c === 1) return 'ddiamond';
  const h = hash(c + 50, y + 200);
  if (y >= 0) return h < .045 ? 'coal' : h < .07 ? 'iron' : 'stone';
  return h < .02 ? 'dcoal' : h < .045 ? 'diron' : 'deepslate';
}
const shaftAir = (y, t) => BREAK[y] !== undefined && t >= BREAK[y];

let LEAFC = null;
function tile(name) { return tex(name, 128); }
function drawWorld(t, f) {
  const yTop = y => FEET_Y - (y + 1 - f) * B;                    // screen y of the top edge of row y
  const yMin = Math.floor(f - (H - FEET_Y) / B) - 1, yMax = Math.ceil(f + FEET_Y / B) + 1;
  ctx.imageSmoothingEnabled = false;
  for (let y = yMin; y <= yMax; y++) for (let c = -5; c <= 5; c++) {
    const x = XC + (c - .5) * B, sy = yTop(y);
    let name = block(c, y);
    if (c === 0 && y <= 64 && y >= -57 && shaftAir(y, t)) name = null;
    if (!name) { if (y < 64) { ctx.fillStyle = y <= -58 ? '#2a0d06' : '#151515'; ctx.fillRect(x, sy, B + 1, B + 1); } continue; }
    if (name === 'lava') { drawStrip('lava', t, x, sy, B + 1, B + 1, 6); continue; }
    ctx.drawImage(tile(name), x, sy, B + 1, B + 1);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, sy, B + 1, B + 1);
    // cracks on the block he is mining
    const m = MINE[y];
    if (c === 0 && m && t >= m.t - m.d && t < m.t) { const st = Math.min(9, Math.floor(10 * prog(t, m.t - m.d, m.t))); ctx.drawImage(tile('ds' + st), x, sy, B + 1, B + 1); }
  }
  // the shaft walls get a dark edge, the shaft itself a soft shadow
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(XC - B / 2, yTop(64) + B, 10, Math.max(0, FEET_Y - yTop(64) - B)); ctx.fillRect(XC + B / 2 - 10, yTop(64) + B, 10, Math.max(0, FEET_Y - yTop(64) - B));
  return yTop;
}
function drawSky(t, f) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5aa2ff'); g.addColorStop(1, '#cfe9ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const yTop = y => FEET_Y - (y + 1 - f) * B;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.sun, 760, yTop(72), 260, 260); ctx.restore();
  // a tree on the surface (column 3)
  ctx.imageSmoothingEnabled = false;
  for (let y = 65; y <= 68; y++) ctx.drawImage(tile('log'), XC + 2.5 * B, yTop(y), B + 1, B + 1);
  const LEAF = LEAFC || (LEAFC = tint(IMG.leaves, '#4aa63a'));
  for (const [c, y] of [[2, 68], [4, 68], [2, 69], [3, 69], [4, 69], [3, 70], [1, 68], [5, 68]]) ctx.drawImage(LEAF, XC + (c - .5) * B, yTop(y), B + 1, B + 1);
}
// darkness grows with depth; the lava lights the cave red
function light(t, f) {
  const d = clamp((58 - f) / 70, 0, 1) * .5;
  if (d > 0) {
    const g = ctx.createRadialGradient(XC, FEET_Y - 120, 120, XC, FEET_Y - 120, 900); g.addColorStop(0, `rgba(0,0,0,${(d * .3).toFixed(3)})`); g.addColorStop(1, `rgba(0,0,0,${(d + .2).toFixed(3)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  const lv = clamp((-40 - f) / 14, 0, 1);
  if (lv > 0) { const y = FEET_Y - (-58 - f) * B; const g = ctx.createRadialGradient(XC, y, 50, XC, y, 900); g.addColorStop(0, `rgba(255,110,20,${(.35 * lv).toFixed(3)})`); g.addColorStop(1, 'rgba(255,60,0,0)'); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}

// ------------------------------------------------------------------ the stickman
function mining(t) {                                              // is he swinging the pickaxe right now?
  for (const m of Object.values(MINE)) if (t >= m.t - m.d && t < m.t) return true;
  return (t >= E.tl1a && t < E.tl1b) || (t >= E.tl2a && t < E.tl2b);
}
function hero(t, f) {
  const inLava = t >= E.lava, sw = mining(t) ? Math.sin(t * (t >= E.tl1a && t < E.tl1b || t >= E.tl2a && t < E.tl2b ? 30 : 16)) : 0;
  let face = { eyes: 'dot', mouth: 'smile', look: 0 }, pose = { lean: 4, armF: [60 + 50 * sw, 40], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] };
  if (t >= E.tl1a && t < E.tl2b) face = { eyes: 'flat', mouth: 'flat', look: 0 };
  if (t >= E.happy && t < E.bDia) { face = { eyes: 'happy', mouth: 'big', look: 0 }; if (t < C.d3.start) pose = { lean: 0, armF: [160, 20], armB: [-160, -20], legF: [10, 0], legB: [-10, 0] }; }
  if (t >= E.bDia) { face = { eyes: 'wide', mouth: 'o', look: 0 }; pose = { lean: 0, armF: [150, 40], armB: [-150, -40], legF: [20, 10], legB: [-20, 10] }; }
  if (inLava) { face = { eyes: 'x', mouth: 'frown', look: 0 }; pose = { lean: 0, armF: [120, 30], armB: [-120, -30], legF: [8, 0], legB: [-8, 0] }; }
  const jump = t >= E.happy && t < C.d3.start ? 30 * Math.abs(Math.sin((t - E.happy) * 7)) : 0;
  const hipY = FEET_Y - 88 - jump;
  ctx.save();
  if (inLava) { ctx.beginPath(); ctx.rect(0, 0, W, FEET_Y - (-58 - f) * B + 6); ctx.clip(); }   // he sinks into the lava
  const J = whiteStick({ x: XC, y: hipY, dir: 1, pose, face, faceColor: '#111', item: it => { if (t < E.bDia) { ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(-.6 + .9 * sw); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.pick, -10, -70, 80, 80); ctx.restore(); } } });
  ctx.restore();
  if (inLava) {                                                   // burning: red tint + flames
    for (let k = 0; k < 14; k++) {
      const ph = (t * 2.4 + k * .13) % 1, x = XC - 60 + (k * 37) % 120, y = FEET_Y - 40 - ph * 220, s = 26 * (1 - ph) + 8;
      ctx.fillStyle = k % 3 ? `rgba(255,${120 + (k * 20) % 100},0,${(1 - ph).toFixed(2)})` : `rgba(255,230,80,${(1 - ph).toFixed(2)})`; ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
  }
  return J;
}
function diamondDrop(t, f) {                                       // the diamond item pops out, falls into the lava and burns
  if (t < E.bDia || t > E.lava + 1.2) return;
  const u = t - E.bDia, y0 = FEET_Y - (-57 - f) * B + 40, x = XC + 70 + 40 * u, y = y0 - 260 * u + 900 * u * u;
  const yl = FEET_Y - (-58 - f) * B, a = 1 - prog(t, E.lava + .4, E.lava + 1.2);
  ctx.save(); ctx.globalAlpha *= a; ctx.imageSmoothingEnabled = false; ctx.translate(x, Math.min(y, yl - 10)); ctx.rotate(u * 3); ctx.drawImage(IMG.gem, -36, -36, 72, 72); ctx.restore();
}

// ------------------------------------------------------------------ HUD
function hud(t, f) {
  if (t < E.card_out - .2) return;
  const a = prog(t, E.card_out - .2, E.card_out + .2) * (1 - prog(t, E.dead, E.dead + .3)), y = Math.round(f);
  const mins = f >= 0 ? (65 - f) / 65 * 20 : 20 + -f * .62, mm = Math.floor(mins), ss = Math.floor((mins - mm) * 60);
  ctx.save(); ctx.globalAlpha *= a;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(40, 200, 360, 96); ctx.fillRect(W - 400, 200, 360, 96);
  mcText('Y: ' + y, 70, 248, { k: 7, color: y <= -50 ? '#ff6a3c' : y <= 0 ? '#9fb3ff' : '#ffffff', align: 'left' });
  mcText(`${mm}:${String(ss).padStart(2, '0')}`, W - 70, 248, { k: 7, color: '#FFD60A', align: 'right' });
  ctx.restore();
  if (t >= E.tl1a && t < E.tl1b + .4 || t >= E.tl2a && t < E.tl2b + .3) {       // time-lapse label
    const k = (t >= E.tl2a ? prog(t, E.tl2a, E.tl2a + .2) * (1 - prog(t, E.tl2b, E.tl2b + .3)) : prog(t, E.tl1a, E.tl1a + .2) * (1 - prog(t, E.tl1b, E.tl1b + .4)));
    mcText('TIME-LAPSE >>', 540, 360, { k: 6, color: '#ffffff', outline: true, alpha: k * (.6 + .4 * Math.sin(t * 12)) });
  }
  if (t >= E.tl1b - .2 && t < E.tl1b + 1.6) withPopMC(t, E.tl1b - .2, 540, 470, 'DEEPSLATE: 2X SLOWER', '#9fb3ff', 5.5);
}
function withPopMC(t, t0, x, y, s, col, k) {
  const p = ease.outBack(prog(t, t0, t0 + .3)) * (1 - prog(t, t0 + 1.5, t0 + 1.8)); if (p <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(p, p); mcText(s, 0, 0, { k, color: col, outline: true }); ctx.restore();
}
function intro(t) {
  const a = 1 - prog(t, E.card_out - .3, E.card_out); if (a <= 0) return;
  const k = .9 + .1 * ease.outBack(prog(t, 0, .3));
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 250); ctx.scale(k, k);
  mcText('NEVER DIG', 0, -50, { k: 10, color: '#ffffff', outline: true }); mcText('STRAIGHT DOWN 2', 0, 50, { k: 8, color: '#FFD60A', outline: true });
  ctx.restore();
  ctx.save(); ctx.globalAlpha *= a; const ck = ease.outBack(prog(t, .1, .4)); ctx.translate(540, 500); ctx.scale(ck, ck);
  ctx.fillStyle = '#1e1e1e'; roundRect(-430, -80, 860, 160, 24); ctx.fill(); ctx.strokeStyle = '#555'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#3a8f5c'; ctx.beginPath(); ctx.arc(-365, -30, 28, 0, 7); ctx.fill(); text('V', -365, -28, { size: 30, color: '#fff' });
  text('@VOLTRONE5-u4n', -320, -34, { size: 30, color: '#aaa', align: 'left', weight: '600' });
  text('who gets diamonds under dirt', -390, 34, { size: 46, color: '#fff', align: 'left', weight: '700' });
  ctx.restore();
  if (t >= E.stamp) {                                              // REALISTIC EDITION stamp
    const p = ease.outBack(prog(t, E.stamp, E.stamp + .25));
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 680); ctx.rotate(-.08); ctx.scale(1.6 - .6 * p, 1.6 - .6 * p); ctx.globalAlpha *= clamp(p * 1.5);
    ctx.strokeStyle = '#FF3B30'; ctx.lineWidth = 10; ctx.strokeRect(-330, -60, 660, 120);
    mcText('REALISTIC EDITION', 0, 4, { k: 6, color: '#FF3B30' }); ctx.restore();
  }
}
function deathScreen(t) {
  if (t < E.dead) return;
  const a = prog(t, E.dead, E.dead + .5);
  ctx.save(); ctx.globalAlpha *= a;
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(120,0,0,.55)'); g.addColorStop(1, 'rgba(60,0,0,.75)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  mcText('You Died!', 540, 470, { k: 13, color: '#ffffff', outline: true });
  mcText('Stickman tried to swim in lava', 540, 600, { k: 4.6, color: '#ffffff' });
  mcText('Score: ', 470, 680, { k: 5, color: '#ffffff' }); mcText('0', 600, 680, { k: 5, color: '#FFD60A' });
  mcText('(the diamond burned too)', 540, 760, { k: 4, color: '#ffb0a0' });
  ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 'd0', text: 'You said: who finds diamonds right under the dirt? Fine. Realistic edition.' },
  { cue: 'd1', text: 'Stone. Stone. More stone.' },
  { cue: 'd2', text: 'Twenty minutes later: deepslate. Mining gets slower.' },
  { cue: 'd3', text: 'And right under the diamonds...' },
  { cue: 'd4', text: 'Now that\'s realistic. Follow for part three!' },
]);
const SAY = [['s1', ['Never dig straight down?', 'I\'ll be careful.']], ['s2', ['Diamonds! Finally!']], ['s3', ['Lava. Of course.']]];

function draw(t) {
  const f = feet(t);
  drawSky(t, f);
  drawWorld(t, f);
  diamondDrop(t, f);
  const J = hero(t, f);
  light(t, f);
  intro(t); hud(t, f);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  deathScreen(t);
  followButton(t, E.follow, 940, 'FOLLOW FOR PART 3!');
  drawCaptions(CAPS, t, { y: 1460, size: 70, maxW: 940, hi: '#FFE15A' });
}
