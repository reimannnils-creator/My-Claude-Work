// Shared helpers for the Minecraft stickman episodes (11, 12, 13 and later).
// Load after textures.js and engine.js, before scene.js.  (Episodes 02 and 05 predate this file and carry their own copies.)
//
//   loadAssets()          -> Promise; fills IMG[name] from window.MC_TEX and prepares the bitmap font
//   tex(name, size)       -> cached nearest-neighbour upscaled canvas of IMG[name] (first frame if it is an animation strip)
//   strip(name, t, fps)   -> {img, sy} first/next frame of an animation strip (water, lava, fire)
//   tint(imgOrCanvas, c)  -> multiplied copy (grey textures such as water / leaf / leather base)
//   mcText(s,x,y,{k,color,align,outline,shadow})   Minecraft bitmap font, k = pixel size of one font texel
//   bubble(lines,hx,topY,k) comic speech bubble    followButton(t,t0,y)   vanilla-style FOLLOW button
//   whiteStick({...})     the standard white outlined Minecraft stickman (drawStick wrapper)
//   blast(cx,cy,t0,t,srcs) blocky explosion (fire/smoke puffs + texture chips)
const IMG = {};
const FONT_W = {};
let FONT_ATLAS = null;
const _cache = {}, _atlas = {};

function loadAssets() {
  return Promise.all(Object.entries(window.MC_TEX).map(([k, src]) => new Promise((res, rej) => {
    const im = new Image(); im.onload = () => { IMG[k] = im; res(); }; im.onerror = () => rej(new Error('texture ' + k)); im.src = src;
  }))).then(() => {
    FONT_ATLAS = document.createElement('canvas'); FONT_ATLAS.width = FONT_ATLAS.height = 128;
    const fg = FONT_ATLAS.getContext('2d'); fg.drawImage(IMG.font, 0, 0);
    const d = fg.getImageData(0, 0, 128, 128).data;
    for (let code = 32; code < 127; code++) {
      const cx = (code % 16) * 8, cy = Math.floor(code / 16) * 8; let w = 0;
      for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) if (d[((cy + y) * 128 + cx + x) * 4 + 3] > 0) w = Math.max(w, x + 1);
      FONT_W[code] = code === 32 ? 4 : w + 1;
    }
  });
}
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function silhouette(c, color) {
  const o = canvasOf(c.width, c.height), g = o.getContext('2d');
  g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return o;
}
function tint(img, color) {
  const w = img.width, h = img.height, o = canvasOf(w, h), g = o.getContext('2d');
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0); return o;
}
function tex(name, size = 120, src = null) {
  const key = name + '@' + size + (src ? '*' : '');
  if (_cache[key]) return _cache[key];
  const im = src || IMG[name], o = canvasOf(size, size), g = o.getContext('2d');
  g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, im.width, im.width, 0, 0, size, size);   // square: first frame of a strip
  return (_cache[key] = o);
}
function strip(name, t, fps = 8, src = null) {
  const im = src || IMG[name], frames = Math.floor(im.height / im.width);
  return { img: im, sy: (Math.floor(t * fps) % frames) * im.width, size: im.width };
}
function drawStrip(name, t, x, y, w, h, fps = 8, src = null, alpha = 1) {
  const s = strip(name, t, fps, src);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha *= alpha;
  ctx.drawImage(s.img, 0, s.sy, s.size, s.size, x, y, w, h); ctx.restore();
}
const dim = hex => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * .25).toString(16).padStart(2, '0')).join('');
function mcWidth(s, k) { let w = 0; for (const ch of s) w += FONT_W[ch.charCodeAt(0)] ?? 6; return w * k; }
function mcText(s, x, y, o = {}) {
  const k = o.k || 6, col = o.color || '#ffffff', atlas = c => _atlas[c] || (_atlas[c] = silhouette(FONT_ATLAS, c));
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

function bubble(lines, hx, topY, k) {
  if (k <= 0) return;
  ctx.save();
  const size = 54, lh = size * 1.15, w = Math.max(...lines.map(l => measure(l, size))) + 64, h = lines.length * lh + 44;
  const cx = clamp(hx, w / 2 + 30, W - w / 2 - 30), by = topY - 54 - h;
  ctx.translate(cx, by + h); ctx.scale(k, k); ctx.translate(-cx, -(by + h)); ctx.lineJoin = 'round';
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 8;
  roundRect(cx - w / 2, by, w, h, 34); ctx.fill(); ctx.stroke();
  const tx = clamp(hx, cx - w / 2 + 60, cx + w / 2 - 60);
  ctx.beginPath(); ctx.moveTo(tx - 22, by + h - 2); ctx.lineTo(hx, topY - 6); ctx.lineTo(tx + 22, by + h - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tx - 24, by + h - 3); ctx.lineTo(tx + 24, by + h - 3); ctx.strokeStyle = '#fff'; ctx.lineWidth = 12; ctx.stroke();
  lines.forEach((l, i) => text(l, cx, by + 22 + lh * (i + .5), { size, color: '#111', weight: '800' }));
  ctx.restore();
}
function followButton(t, t0, y = 610, label = 'FOLLOW FOR MORE!') {
  if (t < t0) return;
  const k = ease.outBack(prog(t, t0, t0 + .35)), pulse = 1 + .03 * Math.sin((t - t0) * 7);
  ctx.save(); ctx.translate(540, y); ctx.scale(k * pulse, k * pulse);
  const w = 780, h = 112;
  ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
  ctx.fillStyle = '#6f6f6f'; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = '#a0a0a0'; ctx.fillRect(-w / 2, -h / 2, w, 8); ctx.fillRect(-w / 2, -h / 2, 8, h);
  ctx.fillStyle = '#404040'; ctx.fillRect(-w / 2, h / 2 - 10, w, 10); ctx.fillRect(w / 2 - 8, -h / 2, 8, h);
  mcText(label, 0, 0, { k: 7.5, color: '#ffffa0' });
  ctx.restore();
}
function tooltip(t, t0, t1, x, y, title, lines) {   // vanilla item tooltip; lines = [[text, colour], ...]
  if (t < t0 || t > t1 + .3) return;
  const k = ease.outBack(prog(t, t0, t0 + .3)) * (1 - prog(t, t1, t1 + .25));
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  const w = Math.max(mcWidth(title, 6), ...lines.map(l => mcWidth(l[0], 4.4))) + 90, h = 80 + lines.length * 52;
  ctx.fillStyle = 'rgba(16,0,16,.95)'; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = '#3a1a82'; ctx.lineWidth = 8; ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
  ctx.strokeStyle = '#150033'; ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h);
  mcText(title, -w / 2 + 44, -h / 2 + 52, { k: 6, align: 'left' });
  lines.forEach((l, i) => mcText(l[0], -w / 2 + 44, -h / 2 + 52 + 56 * (i + 1), { k: 4.4, align: 'left', color: l[1] || '#aaaaaa' }));
  ctx.restore();
}

// the standard Minecraft stickman: white, black outline, white head
function whiteStick(o) {
  return drawStick(Object.assign({ s: 1.08, color: '#fff', outline: '#000', outlineW: 5, lw: 9, headFill: '#fff' }, o));
}

// blocky explosion: fire + smoke puffs and chips cut out of block textures (srcs = array of square canvases)
function blast(cx, cy, t0, t, srcs, seed = 5) {
  const age = t - t0;
  if (age < 0) return;
  const r = rng(seed);
  for (let i = 0; i < 34; i++) {
    const a = r() * 6.28, d = (60 + r() * 330) * ease.out(clamp(age / .5)), s0 = 50 + r() * 90, life = .55 + r() * .8;
    const k = age / life; if (k > 1) continue;
    const hot = k < .25 || r() < .3;
    ctx.globalAlpha = (1 - k) * .95;
    ctx.fillStyle = hot ? (r() < .5 ? '#ffd84a' : '#ff7a1a') : (r() < .5 ? '#9a9a9a' : '#5b5b5b');
    const s = s0 * (.6 + k * .8), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d - age * 60 * (1 - hot);
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
  const r2 = rng(seed + 90); ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < 44; i++) {
    const a = r2() * 6.28, v = 400 + r2() * 900, s = 20 + r2() * 26;
    const x = cx + Math.cos(a) * v * age, y = cy + Math.sin(a) * v * age + 1800 * age * age / 2 - 150 * age;
    if (age > 1.6) continue;
    const src = srcs[i % srcs.length];
    ctx.globalAlpha = 1 - prog(age, 1.1, 1.6);
    ctx.drawImage(src, Math.floor(r2() * (src.width - 30)), Math.floor(r2() * (src.height - 30)), 30, 30, x - s / 2, y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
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
function shakeOf(t, hits) {   // hits = [[t0, amplitude, decay], ...]
  let a = 0;
  for (const [t0, amp, dec] of hits) if (t >= t0) a += amp * Math.exp(-(t - t0) * dec);
  return [Math.sin(t * 91) * a, Math.cos(t * 77) * a];
}
// stickman falling apart: pieces from stickJoints() fly off (used after explosions)
function ragdoll(t, t0, J, camX = 0, camY = 0, seed = 77) {
  const age = t - t0;
  if (age < 0 || age > 2.6) return;
  const r = rng(seed), pieces = [J.armB, J.legB, [J.hip, J.sh], J.legF, J.armF];
  const draw = (pts, head) => {
    const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
    const vx = (r() - .5) * 1100, vy = -450 - r() * 900, sp = (r() - .5) * 15;
    ctx.save(); ctx.translate(cx - camX + vx * age, cy - camY + vy * age + 1500 * age * age / 2); ctx.rotate(sp * age);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (head) {
      ctx.beginPath(); ctx.arc(0, 0, 27 * J.s + 4, 0, 7); ctx.fillStyle = '#000'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 27 * J.s, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 4;
      for (const x of [-9, 9]) { ctx.beginPath(); ctx.moveTo(x - 5, -11); ctx.lineTo(x + 5, -1); ctx.moveTo(x + 5, -11); ctx.lineTo(x - 5, -1); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 14, 7, 0, 7); ctx.stroke();
    } else {
      for (const [col, w] of [['#000', 9 * J.s + 10], ['#fff', 9 * J.s]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
        pts.forEach((q, j) => j ? ctx.lineTo(q[0] - cx, q[1] - cy) : ctx.moveTo(q[0] - cx, q[1] - cy)); ctx.stroke();
      }
    }
    ctx.restore();
  };
  pieces.forEach(p => draw(p, false));
  draw([J.hd], true);
}
