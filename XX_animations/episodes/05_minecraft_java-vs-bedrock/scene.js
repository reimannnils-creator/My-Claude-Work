// Episode 05 - "POV: Java Players / POV: Bedrock Players" (Minecraft stickman sketch).
// Same gap, same bridge. Blue stickman (Java) is terrified, green stickman (Bedrock) whistles.
const E = TL.events, C = TL.cues;
const BS = 120, GY = 1120, N = E.n_blocks;       // block size, ground line, bridge length in blocks
const GAP_X0 = 180;                              // first bridge block starts here (left island ends)
const JAVA = '#3f8cff', BED = '#3ddc84';

// ------------------------------------------------------------------ assets (original Minecraft textures)
const IMG = {}; let TEX = {}, LAVA, FONT_ATLAS; const FONT_W = {};
function loadAssets() {
  return Promise.all(Object.entries(window.MC_TEX).map(([k, src]) => new Promise((res, rej) => {
    const im = new Image(); im.onload = () => { IMG[k] = im; res(); }; im.onerror = () => rej(new Error('texture ' + k)); im.src = src;
  }))).then(() => {
    const scaled = img => { const o = document.createElement('canvas'); o.width = o.height = BS; const g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, BS, BS); return o; };
    TEX = { grass: scaled(IMG.grass), dirt: scaled(IMG.dirt), stone: scaled(IMG.stone), cobble: scaled(IMG.cobble) };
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
function silhouette(c, color) {
  const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d');
  g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return o;
}
const atlasCache = {};
const dim = hex => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * .25).toString(16).padStart(2, '0')).join('');
function mcWidth(s, k) { let w = 0; for (const ch of s) w += FONT_W[ch.charCodeAt(0)] ?? 6; return w * k; }
function mcText(s, x, y, o = {}) {   // Minecraft bitmap font; k = pixel size of one font texel, y = vertical centre
  const k = o.k || 6, col = o.color || '#ffffff', atlas = c => atlasCache[c] || (atlasCache[c] = silhouette(FONT_ATLAS, c));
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
  pass(atlas(o.shadowColor || dim(col)), k, k);
  pass(atlas(col), 0, 0);
  ctx.restore();
}

// ------------------------------------------------------------------ scene state
const CUT_MID = E.cut + .2;
const mode = t => t < CUT_MID ? 'java' : 'bedrock';
const colX = i => GAP_X0 + i * BS;                // left edge of bridge block i
const FEET_X = i => 165 + BS * i;                  // where the stickman stands after i blocks

function javaX(t) {
  const u = t - E.java_start;
  if (u < 0) return FEET_X(0);
  if (t >= E.java_end) return lerp(FEET_X(N), 935, ease.inOut(prog(t, E.java_end, E.java_end + 1.1)));
  const i = Math.min(N - 1, Math.floor(u / E.java_step)), r = u - i * E.java_step;
  return lerp(FEET_X(i), FEET_X(i + 1), ease.inOut(prog(r, .75, 1.25)));
}
function bedX(t) {
  const u = t - E.bed_start;
  if (u < 0) return FEET_X(0);
  return Math.min(935, FEET_X(0) + u * (BS / E.bed_step));
}

// ------------------------------------------------------------------ world
function drawWorld(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#4f9bff'); g.addColorStop(.52, '#cfeaff'); g.addColorStop(.72, '#6a8fd0'); g.addColorStop(.9, '#3b2a5a'); g.addColorStop(1, '#5a1a10');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.sun, 760, 40, 320, 320); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  [[80, 470, 1], [640, 620, .8], [330, 250, .7]].forEach(([x, y, s], i) => {
    const cx = (x + t * (7 + i * 3)) % (W + 420) - 210;
    [[0, 1, 4, 1], [1, 0, 3, 1], [0, 2, 5, 1]].forEach(([dx, dy, w, h]) => ctx.fillRect(cx + dx * 60 * s, y + dy * 50 * s, w * 60 * s, h * 50 * s));
  });
  // lava far below: the reason Java is scared
  const frames = Math.floor(IMG.lava.height / 16), fi = Math.floor(t * 6) % frames;
  const lg = ctx.createLinearGradient(0, 1460, 0, 1700); lg.addColorStop(0, 'rgba(255,90,0,0)'); lg.addColorStop(1, 'rgba(255,120,20,.6)');
  ctx.fillStyle = lg; ctx.fillRect(0, 1460, W, 240);
  ctx.imageSmoothingEnabled = false;
  for (let c = 0; c < 9; c++) for (let r = 0; r < 2; r++) ctx.drawImage(IMG.lava, 0, fi * 16, 16, 16, c * BS, 1700 + r * BS, BS, BS);
  // the two islands
  for (const x0 of [-60, 900]) for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) ctx.drawImage(r === 0 ? TEX.grass : TEX.dirt, x0 + c * BS, GY + r * BS);
  for (const x0 of [-60, 900]) for (let c = 0; c < 2; c++) ctx.drawImage(TEX.stone, x0 + c * BS, GY + 3 * BS - 40, BS, 40, x0 + c * BS, GY + 3 * BS - 40, BS, 40);
}
function bridge(places, t, tint) {
  ctx.imageSmoothingEnabled = false;
  places.forEach((tp, i) => {
    if (t < tp) return;
    const k = ease.outBack(prog(t, tp, tp + .22)), x = colX(i) + BS / 2, y = GY + BS / 2;
    ctx.save(); ctx.translate(x, y); ctx.scale(lerp(.5, 1, k), lerp(.5, 1, k)); ctx.globalAlpha *= clamp(k * 2);
    ctx.drawImage(TEX.cobble, -BS / 2, -BS / 2);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(-BS / 2, -BS / 2, BS, 3); ctx.fillRect(-BS / 2, -BS / 2, 3, BS);
    ctx.restore();
  });
}

// ------------------------------------------------------------------ stickmen
const S = 1.08;
function holdBlock(it, hide) {
  if (hide) return;
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.cobble, it.hand[0] - 26, it.hand[1] - 26, 52, 52);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeRect(it.hand[0] - 26, it.hand[1] - 26, 52, 52); ctx.restore();
}
function javaStick(t) {
  const u = Math.max(0, t - E.java_start), i = Math.min(N - 1, Math.floor(u / E.java_step)), r = u - i * E.java_step;
  const walking = t >= E.java_end;
  const placing = !walking && t >= E.java_start && r > .4 && r < .75;
  const stepping = !walking && t >= E.java_start && r >= .75 && r < 1.25;
  const tremble = Math.sin(t * 47) * (stepping ? 1.5 : 3);
  let pose, face = { eyes: 'wide', mouth: 'flat', look: -3 };
  if (t < E.java_start) pose = { lean: 8, armF: [20, 70], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] };
  else if (walking) {   // made it: straighten up, wipe the forehead
    const k = ease.out(prog(t, E.java_end + .6, E.java_end + 1.3));
    pose = { lean: lerp(10, 0, k), armF: [lerp(40, 150, k), lerp(70, 120, k) ], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] };
    face = k > .5 ? { eyes: 'happy', mouth: 'smile' } : { eyes: 'wide', mouth: 'o' };
  } else if (placing) pose = { lean: 24, armF: [30, 80], armB: [-78, -25], legF: [30, -45], legB: [-18, -35] };
  else if (stepping) pose = { lean: 18 + Math.sin(t * 9) * 3, armF: [30, 80], armB: [-40, 10 + Math.sin(t * 13) * 12], legF: [26, -40], legB: [-10 + Math.sin((r - .75) * 12) * 14, -40] };
  else pose = { lean: 22 + Math.sin(t * 6) * 1.5, armF: [30, 80], armB: [-28 + Math.sin(t * 17) * 6, 28], legF: [28, -42], legB: [-14, -38] };
  if (!walking && !placing) face = { eyes: 'wide', mouth: Math.sin(t * 4) > .3 ? 'o' : 'flat', look: -4 };
  const x = javaX(t) + (walking ? 0 : tremble);
  const J = drawStick({ x, y: GY, s: S, dir: -1, color: JAVA, headFill: JAVA, faceColor: '#fff', outline: '#000', outlineW: 5, lw: 9, pose, face, item: it => holdBlock(it, placing && r > .55) });
  // sweat drops
  for (let k = 0; k < 4; k++) {
    const tau = (t * 1.4 + k * .25) % 1, ox = (k % 2 ? 1 : -1) * (30 + k * 4);
    if (walking) break;
    ctx.save(); ctx.globalAlpha = 1 - tau; ctx.fillStyle = '#bfe6ff'; ctx.strokeStyle = '#2c6fb8'; ctx.lineWidth = 2;
    const dx = J.hd[0] + ox, dy = J.hd[1] - 20 + tau * 70;
    ctx.beginPath(); ctx.moveTo(dx, dy - 12); ctx.quadraticCurveTo(dx + 9, dy + 2, dx, dy + 8); ctx.quadraticCurveTo(dx - 9, dy + 2, dx, dy - 12); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  for (const k of [2, 5]) {   // the "!" at the gulp
    const a = E.j_place[k] - .35, b = a + .55;
    if (t >= a && t < b) text('!', J.hd[0] + 8, J.headTop - 40, { size: 88, color: '#ff4b3a', stroke: '#000', strokeW: 10, alpha: ease.out(prog(t, a, a + .1)) * (1 - prog(t, b - .15, b)) });
  }
  return J;
}
function bedStick(t) {
  const u = t - E.bed_start, going = u >= 0 && u < N * E.bed_step + .35, x = bedX(t);
  const ph = u * Math.PI * 2 * (1 / (2 * E.bed_step));              // one stride per two blocks
  const sw = going ? Math.sin(ph * 2) : 0;
  const pose = {
    lean: -7 + Math.sin(t * 3) * 1.2, air: going ? Math.abs(Math.sin(ph * 2)) * 4 : 0,
    armF: [10 + sw * 8, 62], armB: [-16 - sw * 12, 14],
    legF: [sw * 30, 0], legB: [-sw * 30, 0],
  };
  const idle = !going;
  if (idle) { pose.legF = [4, 0]; pose.legB = [-4, 0]; pose.armF = [10, 62 + Math.sin(t * 3) * 6]; }
  const J = drawStick({ x, y: GY, s: S, dir: -1, color: BED, headFill: BED, faceColor: '#0b1b10', outline: '#000', outlineW: 5, lw: 9, pose, face: { eyes: 'happy', mouth: 'o' }, item: it => holdBlock(it, false) });
  // whistled notes drift up from the mouth
  const w0 = C.bedrock.start + .1, w1 = C.bedrock.start + 3.7;
  for (let k = 0; k < 8; k++) {
    const born = w0 + k * .45, age = t - born;
    if (age < 0 || age > 1.3 || t > w1) continue;
    const mx = J.hd[0] - 18 * S, my = J.hd[1] + 11 * S;
    ctx.save(); ctx.globalAlpha = Math.sin(Math.min(1, age / 1.3) * Math.PI);
    text(k % 2 ? '♪' : '♫', mx - age * 46 + Math.sin(age * 7 + k) * 10, my - age * 110, { size: 84, color: '#eaffef', stroke: '#0b3a1f', strokeW: 10 });
    ctx.restore();
  }
  return J;
}

// ------------------------------------------------------------------ speech bubbles (Java stickman)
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
const SAY = [['j1', ['Okay. Easy.', 'Easy...']], ['j2', ["Don't look down.", "Don't look down."]], ['j3', ['Almost there...', 'almost...']], ['j4', ['I made it.', 'Phew.']]];
const FOLLOW = buildCaptions([{ cue: 'pf', text: 'Follow for more!' }]);

// ------------------------------------------------------------------ HUD
function title(t) {
  const m = mode(t), start = m === 'java' ? 0 : CUT_MID, k = ease.outBack(prog(t, start + .02, start + .4));
  ctx.save(); ctx.translate(540, 300); ctx.scale(k, k);
  mcText('POV:', 0, -62, { k: 11, color: '#ffffff', outline: true });
  mcText(m === 'java' ? 'JAVA PLAYERS' : 'BEDROCK PLAYERS', 0, 62, { k: 10, color: m === 'java' ? '#6aa8ff' : '#6aff9e', outline: true });
  ctx.restore();
}
function followButton(t) {
  if (t < E.follow) return;
  const k = ease.outBack(prog(t, E.follow, E.follow + .35)), pulse = 1 + .03 * Math.sin((t - E.follow) * 7);
  ctx.save(); ctx.translate(540, 610); ctx.scale(k * pulse, k * pulse);
  const w = 780, h = 112;
  ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
  ctx.fillStyle = '#6f6f6f'; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = '#a0a0a0'; ctx.fillRect(-w / 2, -h / 2, w, 8); ctx.fillRect(-w / 2, -h / 2, 8, h);
  ctx.fillStyle = '#404040'; ctx.fillRect(-w / 2, h / 2 - 10, w, 10); ctx.fillRect(w / 2 - 8, -h / 2, 8, h);
  mcText('FOLLOW FOR MORE!', 0, 0, { k: 7.5, color: '#ffffa0' });
  ctx.restore();
}
function wipe(t) {   // quick black wipe: covers, swaps the scene, uncovers
  const a = prog(t, E.cut, CUT_MID), b = prog(t, CUT_MID, CUT_MID + .2);
  if (a <= 0 || b >= 1) return;
  ctx.fillStyle = '#000';
  if (b === 0) ctx.fillRect(0, 0, W * ease.in(a), H); else ctx.fillRect(W * ease.out(b), 0, W * (1 - ease.out(b)), H);
}

// ------------------------------------------------------------------ main
const ZOOM = 1.1, ZY = 1150;   // the game world is shown slightly enlarged, the HUD stays unscaled
function draw(t) {
  ctx.save(); ctx.translate(540, ZY); ctx.scale(ZOOM, ZOOM); ctx.translate(-540, -ZY);
  drawWorld(t);
  let J;
  if (mode(t) === 'java') { bridge(E.j_place, t); J = javaStick(t); }
  else { bridge(E.b_place, t); J = bedStick(t); }
  ctx.restore();
  for (const [id, lines] of SAY) {   // bubbles live in screen space so they never get cropped by the zoom
    const c = C[id], a = c.speech[0] - .1, b = c.speech[1] + .35;
    if (mode(t) === 'java' && t >= a && t < b)
      bubble(lines, 540 + (J.hd[0] - 540) * ZOOM, ZY + (J.headTop - ZY) * ZOOM, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  title(t); followButton(t); wipe(t);
  drawCaptions(FOLLOW, t, { y: 1400, size: 78, maxW: 940, hi: '#FFE15A' });
}
