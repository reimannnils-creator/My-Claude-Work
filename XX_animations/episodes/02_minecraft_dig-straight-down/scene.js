// Episode 02 - "Never dig straight down" (Minecraft stickman sketch).
// Uses the original Minecraft textures (see pipeline/download_textures.sh + pack_textures.py).
const BS = 120, COLS = 9, SHAFT = 4;
const E = TL.events;
const C = TL.cues;
const hash = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 0) % 10000) / 10000; };

// ------------------------------------------------------------------ assets
let TEX, CRACK, PICK, CREEPER, CREEPER_WHITE, SUN, FONT_ATLAS;
const FONT_W = {};
const IMG = {};
function loadAssets() {
  return Promise.all(Object.entries(window.MC_TEX).map(([k, src]) => new Promise((res, rej) => {
    const im = new Image(); im.onload = () => { IMG[k] = im; res(); }; im.onerror = () => rej(new Error('texture ' + k)); im.src = src;
  }))).then(initAssets);
}
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function scaled(img, size = BS) {
  const o = canvasOf(size, size), g = o.getContext('2d');
  g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, size, size); return o;
}
function rotated(img, quarter) {
  const o = canvasOf(16, 16), g = o.getContext('2d');
  g.translate(8, 8); g.rotate(quarter * Math.PI / 2); g.drawImage(img, -8, -8); return o;
}
function tinted(img, color) {  // grey textures (leaves) get their biome colour multiplied in
  const o = canvasOf(16, 16), g = o.getContext('2d');
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, 16, 16);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0); return o;
}
function silhouette(c, color) {
  const o = canvasOf(c.width, c.height), g = o.getContext('2d');
  g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return o;
}
function initAssets() {
  const four = img => [0, 1, 2, 3].map(q => scaled(rotated(img, q)));   // rotate tiles so the grid reads less repetitive
  TEX = {
    grass: [scaled(IMG.grass)], dirt: four(IMG.dirt), stone: four(IMG.stone),
    coal: [scaled(IMG.coal)], iron: [scaled(IMG.iron)], diamond: [scaled(IMG.diamond)],
    log: [scaled(IMG.log)], leaves: [scaled(tinted(IMG.leaves, '#77AB2F'))],
  };
  CRACK = Array.from({ length: 10 }, (_, i) => scaled(IMG['crack' + i]));
  PICK = IMG.pickaxe; SUN = IMG.sun;
  // creeper: assemble the front view (8 x 26 px) from the 64x32 skin
  CREEPER = canvasOf(8, 26);
  const g = CREEPER.getContext('2d'), sk = IMG.creeper;
  g.drawImage(sk, 8, 8, 8, 8, 0, 0, 8, 8);        // head front
  g.drawImage(sk, 20, 20, 8, 12, 0, 8, 8, 12);    // body front
  g.drawImage(sk, 4, 20, 4, 6, 0, 20, 4, 6);      // leg front
  g.drawImage(sk, 4, 20, 4, 6, 4, 20, 4, 6);
  CREEPER_WHITE = silhouette(CREEPER, '#fff');
  // Minecraft bitmap font (8x8 cells, proportional widths)
  FONT_ATLAS = canvasOf(128, 128);
  const fg = FONT_ATLAS.getContext('2d'); fg.drawImage(IMG.font, 0, 0);
  const d = fg.getImageData(0, 0, 128, 128).data;
  for (let code = 32; code < 127; code++) {
    const cx = (code % 16) * 8, cy = Math.floor(code / 16) * 8; let w = 0;
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) if (d[((cy + y) * 128 + cx + x) * 4 + 3] > 0) w = Math.max(w, x + 1);
    FONT_W[code] = code === 32 ? 4 : w + 1;
  }
}
const blockTex = (type, c, r) => TEX[type][(c * 7 + r * 13) % TEX[type].length];

// Minecraft font renderer: k = pixel size of one font texel, y = vertical centre
const atlasCache = {};
const dim = hex => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * .25).toString(16).padStart(2, '0')).join('');
function mcWidth(s, k) { let w = 0; for (const ch of s) w += FONT_W[ch.charCodeAt(0)] ?? 6; return w * k; }
function mcText(s, x, y, o = {}) {
  const k = o.k || 6, col = o.color || '#ffffff';
  const atlas = c => atlasCache[c] || (atlasCache[c] = silhouette(FONT_ATLAS, c));
  const w = mcWidth(s, k), px = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2, py = y - 4 * k;
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha *= o.alpha ?? 1;
  const pass = (a, dx, dy) => {
    let cx = px;
    for (const ch of s) {
      const code = ch.charCodeAt(0);
      if (code !== 32) ctx.drawImage(a, (code % 16) * 8, Math.floor(code / 16) * 8, 8, 8, cx + dx, py + dy, 8 * k, 8 * k);
      cx += (FONT_W[code] ?? 6) * k;
    }
  };
  if (o.outline) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) pass(atlas('#000000'), dx * k * .9, dy * k * .9);
  if (o.shadow !== false) pass(atlas(o.shadowColor || dim(col)), k, k);
  pass(atlas(col), 0, 0);
  ctx.restore();
}

// ------------------------------------------------------------------ world model
function blockType(c, r) {
  if (r < 0) return null;
  if (r === 0) return 'grass';
  if (r <= 2) return 'dirt';
  if ((c === 4 && r === 3) || (c === 3 && r === 4) || (c === 5 && r === 4) || (c === 4 && r === 5)) return 'vein';
  const h = hash(c, r);
  return h < .06 ? 'coal' : h < .095 ? 'iron' : 'stone';
}
const BOOM_C = [540, 420], BOOM_R = 288;
function removed(c, r, t) {
  if (c === SHAFT && r <= 2 && t >= E.dig[r][2]) return E.dig[r][2];
  if (c === SHAFT && r === 3 && t >= E.mine[2]) return E.mine[2];
  if (t >= E.boom) {
    const dx = (c + .5) * BS - BOOM_C[0], dy = (r + .5) * BS - BOOM_C[1];
    if (dx * dx + dy * dy < BOOM_R * BOOM_R) return E.boom;
  }
  return false;
}
// vertical screen position of the stickman's feet; starts high (diamond blocks in the first frame), eases down for the finale
const camAnchor = t => 880 + 140 * ease.inOut(prog(t, C.nodrop.start, C.n2.start));
const FALLS = [...E.dig.map((d, k) => [d[2] + .04, d[3], 120 * k, 120 * (k + 1)]), [E.mine[2] + .04, E.mine_land, 360, 480]];
function feetY(t) {
  let y = 0;
  for (const [f0, f1, a, b] of FALLS) {
    if (t >= f1) y = b;
    else if (t >= f0) { const k = (t - f0) / (f1 - f0); return lerp(a, b, k * k); }
    else return y;
  }
  return y;
}
function shakeAt(t) {
  let a = 0;
  const add = (t0, amp, dec) => { if (t >= t0) a += amp * Math.exp(-(t - t0) * dec); };
  add(E.boom, 40, 3.6); add(E.cr_land, 12, 9);
  E.dig.forEach(d => add(d[3], 4, 12)); add(E.mine_land, 4, 12);
  if (t > E.cr_hiss && t < E.boom) a += 1 + 5 * prog(t, E.cr_hiss, E.boom);
  return [Math.sin(t * 91) * a, Math.cos(t * 77) * a];
}

// ------------------------------------------------------------------ particles / effects
// Break chips are 4x4 texel patches cut out of the real block texture, like in the game.
function chips(cx, cy, t0, t, img, seed, n = 14, size = 22) {
  const age = t - t0;
  if (age < 0 || age > .85) return;
  const r = rng(seed);
  ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < n; i++) {
    const vx = (r() - .5) * 760, vy = -150 - r() * 650, s = size * (.55 + r() * .6);
    ctx.globalAlpha = 1 - prog(age, .55, .85);
    ctx.drawImage(img, Math.floor(r() * 12), Math.floor(r() * 12), 4, 4, cx + vx * age - s / 2, cy + vy * age + 2300 * age * age / 2 - s / 2, s, s);
  }
  ctx.restore();
}
function sparkles(x, y, t, seed, n = 6, R = 80, col = '#fff') {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const ph = (t * 1.6 + r()) % 1, a = r() * 6.28, d = R * (.4 + r() * .6), sz = 8 + r() * 10;
    ctx.save(); ctx.globalAlpha = Math.sin(ph * Math.PI); ctx.fillStyle = col;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    ctx.fillRect(px - sz / 2, py - 2, sz, 4); ctx.fillRect(px - 2, py - sz / 2, 4, sz);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ stickman
const P = {
  hold: { armF: [42, 62], armB: [-14, 12], lean: 2 },
  wind: { armF: [150, -12], armB: [-34, 22], lean: -5 },
  strike: { armF: [58, 30], armB: [-26, 32], lean: 17 },
  fall: { armF: [150, 12], armB: [-150, -12], lean: 0, legF: [24, 0], legB: [-24, 0] },
  cheer: { armF: [158, 8], armB: [-158, -8], lean: 0 },
  shrug: { armF: [62, 62], armB: [-62, -62], lean: -2 },
  squat: { armF: [26, 10], armB: [-26, 10], lean: 8, legF: [50, -100], legB: [-35, -60] },
  look: { armF: [42, 62], armB: [-14, 12], lean: 10 },
};
const mixPose = (a, b, k) => {
  const f = (p, q) => p.map((v, i) => lerp(v, q[i], k));
  const d = { legF: [4, 0], legB: [-4, 0] };
  return { armF: f(a.armF, b.armF), armB: f(a.armB, b.armB), lean: lerp(a.lean, b.lean, k), legF: f(a.legF || d.legF, b.legF || d.legF), legB: f(a.legB || d.legB, b.legB || d.legB) };
};
const digHits = E.dig.map(d => [d[0], d[1], d[2]]);
function swingA(t, hits) {
  let a = 0;
  for (const h of hits) {
    const d = h - t;
    if (d >= 0 && d < .22) a = Math.max(a, d > .12 ? 0 : ease.in(1 - d / .12));
    else if (d < 0 && d > -.12) a = Math.max(a, 1 - ease.out(-d / .12));
  }
  return a;
}
function digPose(t, k) {
  const [, , brk, land] = E.dig[k];
  if (t >= brk + .04 && t < land) return { pose: P.fall, face: { eyes: 'wide', mouth: 'o' } };
  return { pose: mixPose(P.wind, P.strike, swingA(t, digHits[k])), face: { eyes: 'dot', mouth: 'flat' } };
}
function stickState(t) {
  const SM = { eyes: 'dot', mouth: 'smile' };
  let pose = P.hold, face = SM, air = 0;
  if (t < E.dig[0][0] - .2) {
    pose = mixPose(P.hold, P.wind, ease.inOut(prog(t, C.dig.start, C.dig.start + .15)));
    if (t < C.dig.start) pose = { ...P.hold, lean: P.hold.lean + Math.sin(t * 2.2) * 1.4 };
  } else if (t < C.s2.start) {
    let k = 0; E.dig.forEach((d, i) => { if (t >= d[0] - .25) k = i; });
    ({ pose, face } = digPose(t, k));
  } else if (t < C.cheer.start) {
    pose = mixPose(P.hold, P.look, ease.out(prog(t, C.s2.start, C.s2.start + .2)));
    face = { eyes: 'wide', mouth: t > E.ore_flash ? 'big' : 'o' };
  } else if (t < C.mine.start) {
    const u = t - C.cheer.start;
    pose = { ...P.cheer, armF: [158 + Math.sin(u * 14) * 14, 8], armB: [-158 - Math.sin(u * 14 + 1) * 14, -8] };
    air = Math.abs(Math.sin(u * 8)) * 52; face = { eyes: 'happy', mouth: 'big' };
  } else if (t < C.nodrop.start) {
    if (t >= E.mine[2] + .04 && t < E.mine_land) { pose = P.fall; face = { eyes: 'wide', mouth: 'o' }; }
    else {
      const a = swingA(t, E.mine), r = ease.inOut(prog(t, C.mine.start, C.mine.start + .2));
      pose = mixPose(mixPose(P.cheer, P.wind, r), mixPose(P.wind, P.strike, a), r);
      face = { eyes: 'dot', mouth: 'flat' };
    }
  } else if (t < C.s4.start) {
    pose = mixPose(P.hold, P.shrug, ease.out(prog(t, C.nodrop.start, C.nodrop.start + .25)));
    face = t < C.n2.start ? { eyes: 'wide', mouth: 'o' } : { eyes: 'flat', mouth: 'flat' };
  } else if (t < E.cr_land) {
    pose = P.shrug;
    face = t < E.cr_drop ? { eyes: 'flat', mouth: 'flat' } : { eyes: 'wide', mouth: 'o', look: 3 };
  } else {
    const k = ease.out(prog(t, E.cr_land, E.cr_land + .08));
    pose = mixPose(P.shrug, P.squat, k); face = { eyes: 'wide', mouth: 'open' };
  }
  return { pose, face, air };
}
// where the stickman stands in the world once the creeper sits on his head
const SQUAT_J = stickJoints({ x: 540, y: 480, s: 1.08, pose: P.squat });
const RAG_J = stickJoints({ x: 540, y: 480, s: 1.08, pose: { ...P.squat, armF: [60, 40], armB: [-60, -40] } });

function drawPickaxe(it) {
  const k = 104 / 16;
  ctx.save();
  ctx.translate(it.hand[0], it.hand[1]);
  ctx.rotate(rad(135 - it.handAngle));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(PICK, -3 * k, -13 * k, 104, 104);
  ctx.restore();
}
function stickman(t, camY) {
  if (t >= E.boom) return null;
  const st = stickState(t);
  const jit = t > E.cr_land ? Math.sin(t * 60) * 2.2 * (1 + prog(t, E.cr_hiss, E.boom) * 2) : 0;
  return drawStick({
    x: 540 + jit, y: feetY(t) - camY, s: 1.08, color: '#fff', outline: '#000', outlineW: 5, lw: 9, headFill: '#fff',
    pose: { ...st.pose, air: st.air }, face: st.face, item: drawPickaxe,
  });
}
function ragdoll(t, camY) {
  const age = t - E.boom;
  if (age < 0 || age > 2.6) return;
  const r = rng(77), J = RAG_J;
  const pieces = [J.armB, J.legB, [J.hip, J.sh], J.legF, J.armF];
  const draw = (pts, head) => {
    const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
    const vx = (r() - .5) * 1100, vy = -450 - r() * 900, sp = (r() - .5) * 15;
    ctx.save();
    ctx.translate(cx + vx * age, cy - camY + vy * age + 1500 * age * age / 2);
    ctx.rotate(sp * age);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (head) {
      ctx.beginPath(); ctx.arc(0, 0, 27 * 1.08 + 4, 0, 7); ctx.fillStyle = '#000'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 27 * 1.08, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 4;
      for (const x of [-9, 9]) { ctx.beginPath(); ctx.moveTo(x - 5, -11); ctx.lineTo(x + 5, -1); ctx.moveTo(x + 5, -11); ctx.lineTo(x - 5, -1); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 14, 7, 0, 7); ctx.stroke();
    } else {
      for (const [col, w] of [['#000', 9 * 1.08 + 10], ['#fff', 9 * 1.08]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
        pts.forEach((q, j) => j ? ctx.lineTo(q[0] - cx, q[1] - cy) : ctx.moveTo(q[0] - cx, q[1] - cy)); ctx.stroke();
      }
    }
    ctx.restore();
  };
  pieces.forEach(p => draw(p, false));
  draw([J.hd], true);
}

function bubble(lines, hx, topY, k) {
  if (k <= 0) return;
  ctx.save();
  const size = 54, lh = size * 1.15;
  const w = Math.max(...lines.map(l => measure(l, size))) + 64, h = lines.length * lh + 44;
  const cx = clamp(hx, w / 2 + 30, W - w / 2 - 30), by = topY - 54 - h;
  ctx.translate(cx, by + h); ctx.scale(k, k); ctx.translate(-cx, -(by + h));
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 8;
  roundRect(cx - w / 2, by, w, h, 34); ctx.fill(); ctx.stroke();
  const tx = clamp(hx, cx - w / 2 + 60, cx + w / 2 - 60);
  ctx.beginPath(); ctx.moveTo(tx - 22, by + h - 2); ctx.lineTo(hx, topY - 6); ctx.lineTo(tx + 22, by + h - 2);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tx - 24, by + h - 3); ctx.lineTo(tx + 24, by + h - 3); ctx.strokeStyle = '#fff'; ctx.lineWidth = 12; ctx.stroke();
  lines.forEach((l, i) => text(l, cx, by + 22 + lh * (i + .5), { size, color: '#111', weight: '800' }));
  ctx.restore();
}
const SAY = [
  ['s1', ['Relax. What could', 'possibly go wrong?']],
  ['s2', ['Wait... is that...', 'DIAMONDS?!']],
  ['s3', ["I'm rich!", "I'm so rich!"]],
  ['s4', ['Seriously?']],
];

// ------------------------------------------------------------------ creeper
const crLand = () => SQUAT_J.headTop + 6;   // world y of the creeper's feet when it sits on the head
function creeper(t, camY) {
  if (t < E.cr_drop || t >= E.boom) return;
  const px = 8.2;
  let fy;
  if (t < E.cr_land) { const k = prog(t, E.cr_drop, E.cr_land); fy = lerp(crLand() - 1100, crLand(), k * k); }
  else fy = crLand();
  const hissK = prog(t, E.cr_hiss, E.boom);
  const sc = 1 + .32 * Math.pow(hissK, 1.6);
  const jit = t >= E.cr_hiss ? Math.sin(t * 70) * 2.5 * hissK : 0;
  ctx.save();
  ctx.translate(540 + jit, fy - camY);
  ctx.scale(sc, sc * (t < E.cr_land ? 1.08 : 1));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(CREEPER, -4 * px, -26 * px, 8 * px, 26 * px);
  if (t >= E.cr_hiss) {
    const u = t - E.cr_hiss;
    if (Math.sin(u * (12 + u * 9)) > 0) { ctx.globalAlpha = .85; ctx.drawImage(CREEPER_WHITE, -4 * px, -26 * px, 8 * px, 26 * px); }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ explosion
function explosion(t, camY) {
  const age = t - E.boom;
  if (age < 0) return;
  const cx = BOOM_C[0], cy = BOOM_C[1] - camY, r = rng(5);
  for (let i = 0; i < 34; i++) {   // blocky fire / smoke puffs
    const a = r() * 6.28, d = (60 + r() * 330) * ease.out(clamp(age / .5)), s0 = 50 + r() * 90, life = .55 + r() * .8;
    const k = age / life; if (k > 1) continue;
    const hot = k < .25 || r() < .3;
    ctx.globalAlpha = (1 - k) * .95;
    ctx.fillStyle = hot ? (r() < .5 ? '#ffd84a' : '#ff7a1a') : (r() < .5 ? '#9a9a9a' : '#5b5b5b');
    const s = s0 * (.6 + k * .8), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d - age * 60 * (1 - hot);
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
  const r2 = rng(99), srcs = [TEX.stone[0], TEX.dirt[0], TEX.stone[1], TEX.dirt[2], TEX.grass[0], TEX.diamond[0]];
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < 44; i++) {   // flying block chips (real texture patches)
    const a = r2() * 6.28, v = 400 + r2() * 900, s = 20 + r2() * 26;
    const x = cx + Math.cos(a) * v * age, y = cy + Math.sin(a) * v * age + 1800 * age * age / 2 - 150 * age;
    if (age > 1.6) continue;
    ctx.globalAlpha = 1 - prog(age, 1.1, 1.6);
    ctx.drawImage(srcs[i % srcs.length], Math.floor(r2() * 90), Math.floor(r2() * 90), 30, 30, x - s / 2, y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}
function diamondItems(t, camY) {
  const age = t - (E.boom + .12);
  if (age < 0) return;
  const starts = [[420, 540], [660, 540], [540, 660]], r = rng(12);
  starts.forEach(([x0, y0], i) => {
    const vy0 = -750 - r() * 250, vx = (r() - .5) * 260, g = 2300, floor = 720 - 40;
    let x = x0 + vx * Math.min(age, .9), y = y0 + vy0 * age + g * age * age / 2;
    let bob = 0;
    if (y >= floor) {  // settled: bounce once then bob
      const tl = (-vy0 + Math.sqrt(vy0 * vy0 + 2 * g * (floor - y0))) / g, rest = age - tl;
      x = x0 + vx * Math.min(tl, .9);
      y = floor; if (rest > 0) y -= Math.abs(Math.sin(rest * 5)) * 70 * Math.exp(-rest * 2.2);
      bob = Math.sin(t * 3 + i) * 6;
    }
    const sy = y - camY + bob, spin = Math.max(.12, Math.abs(Math.cos(t * 2.4 + i * 1.7)));
    ctx.save();
    ctx.globalAlpha = .35; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(x, 720 - camY - 6, 30 * spin, 8, 0, 0, 7); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(x, sy); ctx.scale(spin, 1);
    ctx.shadowColor = '#5ef2f7'; ctx.shadowBlur = 24;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.diamond, -38, -38, 76, 76);
    ctx.strokeStyle = 'rgba(0,40,50,.6)'; ctx.lineWidth = 4; ctx.strokeRect(-38, -38, 76, 76);
    ctx.restore();
    if (y >= floor - 2) sparkles(x, sy, t, 30 + i, 4, 60, '#e8ffff');
  });
}

// ------------------------------------------------------------------ world drawing
let t_now = 0;
function drawSky(camY) {
  const h = -camY;
  if (h <= 0) return;
  const g = ctx.createLinearGradient(0, h - 1300, 0, h);
  g.addColorStop(0, '#4f9bff'); g.addColorStop(1, '#cfeaff');
  ctx.fillStyle = g; ctx.fillRect(-60, -60, W + 120, h + 60);
  const par = (camY + 1020) * .3;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawPixels(SUN, 770, 110 - par, 320, 320); ctx.restore();   // sun.png is additive
  const clouds = [[90, 330, 1], [620, 560, .8], [300, 130, .7]];
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  clouds.forEach(([x, y, s], i) => {
    const cx = (x + t_now * (8 + i * 3)) % (W + 400) - 200, cy = y - par * (1.2 + i * .1);
    [[0, 1, 4, 1], [1, 0, 3, 1], [0, 2, 5, 1]].forEach(([dx, dy, w, hh]) => ctx.fillRect(cx + dx * 60 * s, cy + dy * 50 * s, w * 60 * s, hh * 50 * s));
  });
}
const TREES = [
  { logs: [1, -1, -4], leaves: [[-4, [0, 2]], [-5, [0, 1, 2]], [-6, [0, 1, 2]], [-7, [1]]] },
  { logs: [7, -1, -3], leaves: [[-3, [6, 8]], [-4, [6, 7, 8]], [-5, [6, 7, 8]], [-6, [7]]] },
];
function drawTrees(camY) {
  for (const tr of TREES) {
    const [c, r1, r2] = tr.logs;
    for (let r = r2; r <= r1; r++) ctx.drawImage(TEX.log[0], c * BS, r * BS - camY);
    for (const [r, cs] of tr.leaves) for (const cc of cs) {
      ctx.fillStyle = '#25531a'; ctx.fillRect(cc * BS, r * BS - camY, BS, BS);   // dark underlay behind the see-through leaf pixels
      ctx.drawImage(TEX.leaves[0], cc * BS, r * BS - camY);
    }
  }
}
function drawBlocks(t, camY) {
  const r0 = Math.max(0, Math.floor(camY / BS)), r1 = Math.floor((camY + H) / BS) + 1;
  for (let r = r0; r <= r1; r++) for (let c = 0; c < COLS; c++) {
    const type = blockType(c, r), x = c * BS, y = r * BS - camY;
    if (removed(c, r, t)) {   // dark "cave wall" where a block used to be
      ctx.drawImage(blockTex(r <= 2 ? 'dirt' : 'stone', c, r), x, y);
      ctx.fillStyle = 'rgba(8,5,3,.74)'; ctx.fillRect(x, y, BS, BS);
      continue;
    }
    if (type === 'vein') {
      ctx.drawImage(blockTex('diamond', c, r), x, y);   // Block of Diamond: there from the very first frame, never swapped
      const twinkle = t >= E.ore_flash && t < E.ore_flash + .7;   // extra glints on the word "DIAMONDS", the blocks themselves stay unchanged
      sparkles(x + BS / 2, y + BS / 2, t, c * 10 + r + 500, twinkle ? 8 : 3, 52, '#ffffff');
    } else ctx.drawImage(blockTex(type, c, r), x, y);
  }
  // crack overlay while mining (destroy_stage textures)
  const crack = (c, r, hits, brk) => {
    const n = hits.filter(h => t >= h).length;
    if (n > 0 && t < brk) { ctx.globalAlpha = .9; ctx.drawImage(CRACK[n === 1 ? 2 : 6], c * BS, r * BS - camY); ctx.globalAlpha = 1; }
  };
  E.dig.forEach((d, k) => crack(SHAFT, k, [d[0], d[1]], d[2]));
  crack(SHAFT, 3, [E.mine[0], E.mine[1]], E.mine[2]);
  E.dig.forEach((d, k) => chips(SHAFT * BS + BS / 2, k * BS + BS / 2 - camY, d[2], t, k === 0 ? IMG.grass : IMG.dirt, 10 + k));
  chips(SHAFT * BS + BS / 2, 3 * BS + BS / 2 - camY, E.mine[2], t, IMG.diamond, 31);
}
function darkness(camY) {
  const a = y => clamp((camY + y) / 1500, 0, .58);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgba(0,0,0,${a(0)})`); g.addColorStop(1, `rgba(0,0,0,${a(H)})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------------ HUD
const NARR = buildCaptions([
  { cue: 'n1', text: 'Rule number one of Minecraft: never dig straight down.' },
  { cue: 'n2', text: 'Wooden pickaxe. Zero diamonds.' },
  { cue: 'n3', text: 'The creeper just out-mined you. Follow for more!' },
]);
function hud(t) {
  const hk = prog(t, 0, .18) * (1 - prog(t, C.n1.end + .1, C.n1.end + .4));
  if (hk > 0) {   // hook title in the game's own font
    const k = ease.outBack(prog(t, .05, .4));
    ctx.save(); ctx.globalAlpha = hk; ctx.translate(540, 330); ctx.scale(k, k);
    mcText('NEVER DIG', 0, -70, { k: 17, color: '#ffffff', outline: true });
    mcText('STRAIGHT DOWN', 0, 70, { k: 11.5, color: '#ff5555', outline: true });
    ctx.restore();
  }
  if (t >= E.tooltip && t < E.tooltip_end + .25) {   // item tooltip: wooden pickaxe can't mine diamond ore
    const k = ease.outBack(prog(t, E.tooltip, E.tooltip + .3)) * (1 - prog(t, E.tooltip_end, E.tooltip_end + .25));
    ctx.save(); ctx.translate(540, 360); ctx.scale(k, k);
    const w = 820, h = 230;
    ctx.fillStyle = 'rgba(16,0,16,.95)'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#3a1a82'; ctx.lineWidth = 8; ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
    ctx.strokeStyle = '#150033'; ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(PICK, -w / 2 + 30, -h / 2 + 32, 112, 112);
    mcText('Wooden Pickaxe', -w / 2 + 170, -h / 2 + 62, { k: 6, align: 'left' });
    mcText('Mining Level: Stone', -w / 2 + 170, -h / 2 + 118, { k: 4.2, align: 'left', color: '#aaaaaa' });
    mcText('Cannot mine Block of Diamond', 0, h / 2 - 50, { k: 4.6, color: '#ff5555' });
    ctx.restore();
  }
  if (t >= E.score) {   // sidebar scoreboard
    const k = ease.out(prog(t, E.score, E.score + .35));
    ctx.save(); ctx.translate((1 - k) * 600, 0);
    const x = 500, y = 215, w = 540, h = 200;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y, w, h);
    mcText('Diamonds Mined', x + w / 2, y + 38, { k: 5 });
    mcText('Creeper', x + 28, y + 100, { k: 5, align: 'left' });
    mcText('3', x + w - 28, y + 100, { k: 5.5, align: 'right', color: '#ff5555' });
    mcText('You', x + 28, y + 158, { k: 5, align: 'left' });
    mcText('0', x + w - 28, y + 158, { k: 5.5, align: 'right', color: '#ff5555' });
    ctx.restore();
  }
  if (t >= E.follow) {   // vanilla-style button
    const k = ease.outBack(prog(t, E.follow, E.follow + .35)), pulse = 1 + .03 * Math.sin((t - E.follow) * 7);
    ctx.save(); ctx.translate(540, 470); ctx.scale(k * pulse, k * pulse);
    const w = 780, h = 112;
    ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
    ctx.fillStyle = '#6f6f6f'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = '#a0a0a0'; ctx.fillRect(-w / 2, -h / 2, w, 8); ctx.fillRect(-w / 2, -h / 2, 8, h);
    ctx.fillStyle = '#404040'; ctx.fillRect(-w / 2, h / 2 - 10, w, 10); ctx.fillRect(w / 2 - 8, -h / 2, 8, h);
    mcText('FOLLOW FOR MORE!', 0, 0, { k: 7.5, color: '#ffffa0' });
    ctx.restore();
  }
}

// ------------------------------------------------------------------ main
function draw(t) {
  t_now = t;
  const camY = feetY(t - .08) - camAnchor(t);
  const [sx, sy] = shakeAt(t);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(sx, sy);
  drawSky(camY); drawTrees(camY); drawBlocks(t, camY); darkness(camY);
  diamondItems(t, camY);
  const J = stickman(t, camY);
  creeper(t, camY);
  ragdoll(t, camY);
  for (const [id, lines] of SAY) {
    const c = C[id], a = c.speech[0] - .05, b = c.speech[1] + .35;
    if (J && t >= a && t < b) bubble(lines, J.hd[0], J.headTop, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  explosion(t, camY);
  ctx.restore();
  if (t >= E.boom) {
    const f = 1 - prog(t, E.boom, E.boom + .3);
    if (f > 0) { ctx.fillStyle = `rgba(255,255,255,${f})`; ctx.fillRect(0, 0, W, H); }
  }
  hud(t);
  drawCaptions(NARR, t, { y: t < C.n1.end + .3 ? 1110 : 1420, size: 74, maxW: 940, hi: '#FFE15A' });
}
