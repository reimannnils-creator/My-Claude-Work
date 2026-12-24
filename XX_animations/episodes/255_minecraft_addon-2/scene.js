// Episode 255: add-on part 2, the mystery present ("An explosive present" + "Presents" from the comments).
// Stage, figure, desk and camera helpers come from part 1 (../252_minecraft_addon-1/scene.js).
// The present has the same cubes and textures as the add-on (addon/gen.py); the code shown is the real script.
let caps2 = null;
function setup2() {
  if (VIL) return;
  IM = CW.images();
  SCREEN = paint16(g => { g.fillStyle = '#141a2c'; g.fillRect(0, 0, 16, 16); const COL = ['#82aaff', '#c3e88d', '#f78c6c', '#c8ccd8']; const r = rng(9); for (let y = 1; y < 15; y += 2) { let x = 1 + (y % 4 ? 1 : 0); for (let i = 0; i < 3 && x < 14; i++) { const w = 2 + Math.floor(r() * 5); g.fillStyle = COL[Math.floor(r() * 4)]; g.fillRect(x, y, Math.min(w, 15 - x), 1); x += w + 1; } } });
  QM = paint16(g => { g.fillStyle = '#f7b52a'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#8a5a10'; [[0, 0, 16, 1], [0, 15, 16, 1], [0, 0, 1, 16], [15, 0, 1, 16], [2, 2, 1, 1], [13, 2, 1, 1], [2, 13, 1, 1], [13, 13, 1, 1]].forEach(a => g.fillRect(...a));
    for (const [c, o] of [['#7a4a08', 1], ['#ffffff', 0]]) { g.fillStyle = c; [[5, 3, 6, 2], [4, 4, 2, 2], [10, 4, 2, 4], [8, 7, 3, 2], [7, 8, 2, 3], [7, 12, 2, 2]].forEach(([x, y, w, h]) => g.fillRect(x + o, y + o, w, h)); } });
  VG.init([...Object.values(IM).filter(i => i && i.width && i.width <= 64 && i.height <= 64), IMG.present_paper, IMG.present_lid, IMG.present_ribbon, SCREEN, QM, W3.pigAtlas()]);
  VIL = CW.village(IM); ROOM = CW.room(IM);
  caps2 = buildCaptions([{ cue: 'a0', text: 'You wanted presents... and an explosive one!', color: '#ffe14d' }, { cue: 'vtap', text: 'Tap it. Gift... or boom?', color: '#ffe14d' }, { cue: 'vgift', text: 'Diamonds! Yes!', color: '#7CFF6B' }, { cue: 'vboom', text: 'Uh oh.', color: '#ff6b5a' }, { cue: 'vnext', text: 'So what goes in next? Write it in the comments!', color: '#ffe14d' }]);
}
// ------------------------------------------------------------------ the present (numbers from addon/gen.py)
const PRESENT = [['paper', -6, 0, -6, 12, 9, 12], ['lid', -6.5, 9, -6.5, 13, 3, 13], ['ribbon', -1.5, 0, -6.1, 3, 9, 12.2], ['ribbon', -6.1, 0, -1.5, 12.2, 9, 3],
  ['ribbon', -1.5, 9, -6.6, 3, 3.1, 13.2], ['ribbon', -6.6, 9, -1.5, 13.2, 3.15, 3], ['ribbon', -4.5, 12, -1, 3.5, 2, 2], ['ribbon', 1, 12, -1, 3.5, 2, 2], ['ribbon', -1, 12, -1.5, 2, 2.5, 3]];
const LID = new Set([1, 4, 5, 6, 7, 8]);
function presentPart([tex, x, y, z, w, h, d], dy = 0) {
  const img = IMG['present_' + tex], f = (a, b) => ({ img, r: [0, 0, a, b] });
  return { x0: x, y0: y + dy, z0: z, w, h, d, faceTex: { front: f(w, h), back: f(w, h), right: f(d, h), left: f(d, h), top: f(w, d) } };
}
const presentParts = (lift = () => 0, open = 0) => PRESENT.map((c, i) => { const dy = lift(i); if (dy === null) return null; const p = presentPart(c, dy); if (open && LID.has(i)) p.swingZ = { cx: 6.5, cy: 9 + dy, a: -open }; return p; }).filter(Boolean);   // the lid swings open on its right edge
function drawPresent(x, z, o = {}) {
  VG.draw(VG.parts(presentParts(o.lift, o.open), { x, y: o.y ?? 1, z, yaw: o.yaw ?? .5, scale: o.sc ?? 1, sy: o.sy, sx: o.sx, light: o.light ?? 1.16, tint: o.tint || [1.02, .97, .97] }));
}
// a comment card like in the ideas series
function card2(u, t0, name, text, y, col, tilt) {
  const q = ease.outBack(prog(u, t0, t0 + .3)); if (q <= 0) return;
  ctx.save(); ctx.translate(540, y - (1 - q) * 500); ctx.rotate(tilt);
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; ctx.fillStyle = '#fff'; roundRect(-440, -82, 880, 164, 34); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-362, 0, 52, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 56px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name[1].toUpperCase(), -362, 3);
  ctx.textAlign = 'left'; ctx.fillStyle = '#777'; ctx.font = '700 34px sans-serif'; ctx.fillText(name, -285, -32); ctx.fillStyle = '#111'; ctx.font = '800 52px sans-serif'; ctx.fillText(text, -285, 28);
  ctx.restore();
}
const SP = [.55, 3.4];                                                   // where the present stands
function smoke(x, y, t, a, n = 7, R = 90) { for (let i = 0; i < n; i++) { const q = (t * .7 + i / n) % 1; ctx.fillStyle = 'rgba(225,230,240,' + a * (1 - q) * .7 + ')'; const s = 14 + q * 34; ctx.fillRect(x + Math.sin(i * 4.3 + t) * R * q - s / 2, y - q * 210 - s / 2, s, s); } }
// 1: the hook
function hook2(t) {
  const u = t - C.s1.start;
  const cam = camPath([[0, CAM([.35, 3.0, -.9], -.07, -.02, 52)], [4.4, CAM([.1, 2.85, -.55], -.078, .0, 51)]], u);
  const fall = (1 - ease.in(prog(u, 0, .45))) * 5, land = prog(u, .45, .8), squash = 1 - .22 * Math.sin(land * Math.PI), shake = u > 2.3 ? Math.sin(t * 40) * .09 * clamp((u - 2.3) / 1.2) : 0;
  village(t, cam, .22, () => drawPresent(SP[0], SP[1], { y: 1 + fall, sy: squash, sc: 1.15, yaw: .5 + shake + Math.sin(t * .7) * .12 }));
  if (u > .45) XM.shadow(SP[0], SP[1], .55, .24);
  const c = VG.proj(SP[0], 1.1, SP[1]); if (u > .45 && u < 1.0) XM.burst(c[0], c[1], (u - .45) / .55, 18, 260, 130, ['#ffffff', '#cfe4ff'], 18);
  if (u > 2.3) smoke(VG.proj(SP[0], 1.85, SP[1])[0], VG.proj(SP[0], 1.85, SP[1])[1], t, clamp(u - 2.3));
  const scare = smooth(prog(u, 3.0, 3.35)), lean = smooth(prog(u, 1.2, 1.8));
  let pose = P(t, { armF: [118 + Math.sin(t * 8) * 8, 30], armB: [-112, -30] });
  pose = XM.mix(pose, P(t, { lean: 18, armF: [62, 40], armB: [-30, 30], legF: [18, -18], legB: [-12, -6] }), lean);
  pose = XM.mix(pose, P(t, { lean: -18, armF: [128, 60], armB: [88, 90], legF: [30, -20], legB: [-24, -6] }), scare);
  fig(SP[0] - 1.0 - .08 * scare, SP[1] + .1, { t, pose, face: { eyes: scare > .4 ? 'wide' : 'happy', mouth: XM.talk(t, 'a0') || (scare > .4 ? 'o' : 'big'), look: 8 } });
  XM.snow(t, .85);
  card2(u, .15, '@RazzleDazzlers', 'An explosive present', 250, '#d9483b', -.015);
  card2(u, 1.25, '@GracieBlanton', 'Presents', 435, '#1d9e55', .015);
  big(u, 2.35, 'ADD-ON PART 2', 640, 9.5, '#7CFF6B', '#0d3a12'); big(u, 2.8, 'BOTH. IN ONE.', 770, 10, '#ffd23f', '#6a3b00');
}
// 2: the script
const CODE2 = ['const GIFTS = [', '  ["minecraft:emerald",    3, 15],', '  ["minecraft:gold_ingot", 4, 15],', '  ["minecraft:cookie",     8, 20],', '  ["minecraft:diamond",    2, 10],', '  ["minecraft:cake",       1, 10],', '];', '',
  '// the other 30 percent:', 'dimension.playSound("random.fuse", at);', 'system.runTimeout(() => {', '  dimension.createExplosion(at, 2.5,', '    { breaksBlocks: false });', '}, 30);'];
const CODE2_LEN = CODE2.join('').length;
function codeWindow2(u, t) {
  const k = ease.outBack(prog(u, 0, .35)), x = 45, y = 175 - (1 - k) * 900, w = 990, h = 790;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18; ctx.fillStyle = '#1b1e2b'; roundRect(x, y, w, h, 30); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#272b3d'; roundRect(x, y, w, 86, 30); ctx.fill(); ctx.fillRect(x, y + 56, w, 30);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 46 + i * 44, y + 43, 14, 0, 7); ctx.fill(); });
  ctx.fillStyle = '#e8eaf2'; ctx.font = '600 32px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('BP / scripts / main.js', x + 200, y + 44);
  ctx.font = '700 29px "DejaVu Sans Mono", "Liberation Mono", monospace';
  let left = Math.floor(CODE2_LEN * prog(u, .2, 3.4)), cur = [x + 96, y + 128];
  CODE2.forEach((line, i) => {
    const yy = y + 128 + i * 47; ctx.fillStyle = '#59607d'; ctx.textAlign = 'right'; ctx.fillText(String(i + 1), x + 66, yy); ctx.textAlign = 'left';
    if (left <= 0) return; const part = line.slice(0, left); left -= line.length; const end = codeLine(part, x + 96, yy); cur = [end, yy];
  });
  if (Math.floor(t * 4) % 2 || u < 3.4) { ctx.fillStyle = '#ffffff'; ctx.fillRect(cur[0] + 3, cur[1] - 18, 14, 36); }
  ctx.restore();
}
function coding2(t) {
  const u = t - C.s2.start;
  const cam = camPath([[0, CAM([2.3, 2.98, -1.75], .018, .0, 50)], [4.6, CAM([2.32, 2.9, -1.3], .016, .0, 49)]], u);
  const m = deskScene(u, t, cam, u < 3.4);
  if (u < 3.4) for (let i = 0; i < 6; i++) { const q = (u * 2.6 + i / 6) % 1, r = rng(i * 13 + Math.floor(u * 2.6 + i / 6)); mcText('{};"[]:'[Math.floor(r() * 7)], m.J.armF[2][0] + (r() - .5) * 180, m.J.armF[2][1] - 40 - q * 190, { k: 4.5, color: ['#82aaff', '#c3e88d', '#f78c6c'][i % 3], outline: true, alpha: (1 - q) * .95 }); }
  codeWindow2(u, t);
  big(u, 2.9, '70% GIFT', 1085, 11, '#7CFF6B', '#0d3a12'); big(u, 3.35, '30% BOOM', 1215, 11, '#ff6b5a', '#5a0d06');
}
// 3: the model and the recipe
function model2(t) {
  const u = t - C.s3.start;
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a0c2c'); g.addColorStop(.55, '#43245e'); g.addColorStop(1, '#140d28'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(540, 900, 720, '255,110,110', .22); glowDot(540, 1180, 520, '255,210,90', .14); ctx.restore();
  VG.begin(CAM([0, 1.45, -3.1], -.28, 0, 46), undefined, [30, 60]);
  ctx.save(); ctx.lineWidth = 2.5;
  for (let i = -5; i <= 5; i++) for (const [a, b] of [[[i * .4, 0, -1.3], [i * .4, 0, 2.0]], [[-2, 0, i * .33 + .35], [2, 0, i * .33 + .35]]]) { const p = VG.proj(...a), q = VG.proj(...b); ctx.strokeStyle = 'rgba(220,180,255,.25)'; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
  ctx.restore();
  const snap = i => .15 + i * .13, n = PRESENT.filter((c, i) => u >= snap(i)).length;
  drawPresent(0, 0, { y: 0, sc: 1.1, yaw: .6 + u * .9, light: 1.2, lift: i => { const k = prog(u, snap(i) - .15, snap(i)); return (1 - k * k) * (9 + i * 1.5); } });
  VG.blit();
  big(u, .05, 'THE MODEL', 250, 10.5, '#ffffff'); big(u, .2, n + ' CUBES', 365, 8, '#ffd23f', '#6a3b00');
  const k = ease.outBack(prog(u, 1.7, 2.1)); if (k <= 0) return;
  ctx.save(); ctx.translate(540, 1450 + (1 - k) * 700);
  ctx.fillStyle = '#000'; ctx.fillRect(-506, -176, 1012, 352); ctx.fillStyle = '#c6c6c6'; ctx.fillRect(-498, -168, 996, 336); ctx.fillStyle = '#ffffff'; ctx.fillRect(-498, -168, 996, 10); ctx.fillRect(-498, -168, 10, 336); ctx.fillStyle = '#555555'; ctx.fillRect(-498, 158, 996, 10); ctx.fillRect(488, -168, 10, 336);
  mcText('NEW RECIPE', 0, -112, { k: 6, color: '#3f3f3f', shadow: false });
  const slot = (x, img, q) => { ctx.fillStyle = '#373737'; ctx.fillRect(x - 76, -38, 152, 152); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 68, -30, 144, 144); ctx.fillStyle = '#8b8b8b'; ctx.fillRect(x - 68, -30, 136, 136); const s = 112 * ease.outBack(clamp(q)); if (s > 0) { ctx.imageSmoothingEnabled = false; ctx.drawImage(img, x - s / 2, 38 - s / 2, s, s); } };
  slot(-390, IMG.paper, prog(u, 2.0, 2.25)); mcText('+', -285, 40, { k: 8, color: '#3f3f3f', shadow: false }); slot(-180, IMG.red_dye, prog(u, 2.2, 2.45)); mcText('+', -75, 40, { k: 8, color: '#3f3f3f', shadow: false }); slot(30, IMG.tnt_side, prog(u, 2.4, 2.65));
  ctx.fillStyle = '#6b6b6b'; ctx.fillRect(155, 22, 66, 32); ctx.beginPath(); ctx.moveTo(221, -2); ctx.lineTo(266, 38); ctx.lineTo(221, 78); ctx.closePath(); ctx.fill();
  slot(378, IMG.present_icon, prog(u, 2.75, 3.0));
  ctx.restore();
  if (u > 2.8) { ctx.save(); ctx.translate(540, 1450); sparkles(378, 38, t, 9, 8, 120, '#fff3b0'); ctx.restore(); }
}
// the village stage shared by both tests
const testCam = (u, len) => camPath([[0, CAM([.1, 3.1, -1.0], -.085, .0, 52)], [len, CAM([.15, 2.95, -.55], -.085, .0, 51)]], u);
// 4: tap 1 - a gift
function gift(t) {
  const u = t - C.s4.start, open = 1.5, o = prog(u, open, open + .45);
  const cam = testCam(u, 4.2);
  village(t, cam, .3, () => {
    if (u >= .55) drawPresent(SP[0], SP[1], { sc: 1.0, sy: 1 - .2 * Math.sin(prog(u, .55, .85) * Math.PI), open: 1.2 * ease.outBack(o), lift: i => (u >= open && LID.has(i)) ? ease.out(o) * 3 : 0 });
  });
  if (u >= .55) XM.shadow(SP[0], SP[1], .5, .24);
  const c = VG.proj(SP[0], 1.55, SP[1]);
  if (u > open) {
    XM.burst(c[0], c[1], prog(u, open, open + .9), 30, 380, 520, ['#ffffff', '#ffd23f', '#7CFF6B', '#7fe9ff'], 22);
    for (let i = 0; i < 2; i++) { const q = prog(u, open + i * .12, open + .75 + i * .12); if (q > 0) { const x = c[0] + (i ? 150 : -40) * q, y = c[1] - Math.sin(q * Math.PI * .72) * (330 + i * 70); ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(x, y + Math.sin(t * 5 + i * 2) * 8); ctx.rotate(Math.sin(t * 3 + i) * .2); ctx.drawImage(IMG.diamond, -48, -48, 96, 96); ctx.restore(); sparkles(x, y, t, 5 + i, 5, 90, '#dffcff'); } }
  }
  const walkIn = walkTo(u, t, [-1.9, 3.5], [SP[0] - .72, 3.45], 0, .55), tap = smooth(prog(u, open - .35, open)) * (1 - smooth(prog(u, open + .05, open + .35))), cheer = smooth(prog(u, open + .35, open + .7));
  let pose = u < .55 ? Object.assign({}, walkIn.pose, { armF: [70, 45], armB: [50, 60] }) : P(t, { armF: [20, 20], armB: [-12, 18] });
  pose = XM.mix(pose, P(t, { lean: 22, armF: [72, 6], armB: [-26, 26], legF: [20, -22], legB: [-10, -10] }), tap);
  pose = XM.mix(pose, P(t, { armF: [142 + Math.sin(t * 10) * 10, 22], armB: [-136 - Math.sin(t * 10) * 10, -22] }), cheer);
  const hop = cheer > .5 ? Math.abs(Math.sin((u - open) * 8)) * .16 : 0;
  const m = fig(u < .55 ? walkIn.x : SP[0] - .72, 3.45, { t, pose, lift: hop, face: { eyes: u > open ? 'happy' : 'wide', mouth: XM.talk(t, 'vgift') || (u > open ? 'big' : 'smile'), look: 8 } });
  if (u < .55) { const s = 150 * m.s; ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.present_icon, m.J.armF[2][0] + 20 * m.s - s / 2, m.J.armF[2][1] - s * .7, s, s); ctx.restore(); }
  XM.snow(t, .85);
  big(u, .1, 'TEST 1', 330, 11, '#ffffff'); big(u, open + .15, 'GIFT!', 480, 15, '#7CFF6B', '#0d3a12');
  XM.flash(t, C.s4.start + open, .1);
}
// 5: tap 2 - boom
function soot(J, s, a) { ctx.save(); ctx.globalAlpha = .62 * a; ctx.fillStyle = '#2b2622'; const r = rng(4); for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(J.hd[0] + (r() - .5) * 38 * s, J.hd[1] + (r() - .5) * 34 * s, (4 + r() * 7) * s, 0, 7); ctx.fill(); } ctx.restore(); }
function boom(t) {
  const u = t - C.s5.start, tap = .7, bang = 2.35, a = u - bang;
  const base = testCam(u, 4.4), jolt = a > 0 ? Math.max(0, 1 - a / .7) : 0;
  const cam = Object.assign({}, base, { pos: [base.pos[0] + Math.sin(u * 61) * .16 * jolt, base.pos[1] + Math.sin(u * 47) * .12 * jolt, base.pos[2] - .5 * jolt] });
  const fuse = u > tap && a < 0, blink = fuse && Math.floor((u - tap) * (5 + (u - tap) * 5)) % 2;
  village(t, cam, .3, () => { if (a < 0) drawPresent(SP[0], SP[1], { sc: 1.0 + (fuse ? .18 * prog(u, tap, bang) : 0), yaw: .5 + (fuse ? Math.sin(t * 45) * .08 * prog(u, tap, bang) : 0), tint: blink ? [2.4, 2.4, 2.4] : [1.02, .97, .97] }); });
  if (a < 0) XM.shadow(SP[0], SP[1], .5, .24);
  const c = VG.proj(SP[0], 1.45, SP[1]);
  if (fuse) smoke(c[0], c[1] - 60, t, 1, 10, 110);
  const see = smooth(prog(u, 1.2, 1.5)), fly = ease.out(prog(a, 0, .55));
  let pose = P(t, { armF: [20, 20], armB: [-12, 18] });
  pose = XM.mix(pose, P(t, { lean: 22, armF: [72, 6], armB: [-26, 26], legF: [20, -22], legB: [-10, -10] }), smooth(prog(u, tap - .35, tap)) * (1 - see));
  pose = XM.mix(pose, P(t, { lean: -14, armF: [118, 62], armB: [80, 92], legF: [26, -18], legB: [-22, -8] }), see);
  if (a > 0) pose = XM.mix(pose, P(t, { lean: -6, armF: [112 + Math.sin(t * 17) * 40 * (1 - fly), 22], armB: [-108, -24], legF: [46 - 30 * fly, -30], legB: [-28 + 14 * fly, -20] }), clamp(a * 5));
  const sit = a > 1.0 ? smooth(prog(a, 1.0, 1.35)) : 0;
  if (sit > 0) pose = XM.mix(pose, P(t, { armF: [40, 96], armB: [-18, 20] }), sit);
  const x = SP[0] - .72 - .08 * see - (a > 0 ? .2 * fly : 0), lift = a > 0 ? Math.sin(clamp(a / .55) * Math.PI) * .9 : 0;
  const m = fig(x, 3.45, { t, pose, lift, face: a > 0 ? (sit > .5 ? { eyes: 'flat', mouth: 'frown', look: 0 } : { eyes: 'x', mouth: 'o' }) : (see > .3 ? { eyes: 'wide', mouth: XM.talk(t, 'vboom') || 'o', look: 8 } : { eyes: 'happy', mouth: 'smile', look: 8 }) });
  if (a > .06) soot(m.J, m.s, 1);
  if (a >= 0) {
    for (let i = 0; i < 22; i++) { const r = rng(i * 31 + 5), ang = r() * 6.28, d = ease.out(clamp(a / .9)) * (90 + r() * 300), s = (60 + r() * 120) * (1 + a * .5); const al = Math.max(0, 1 - a / (.9 + r() * .7)); ctx.fillStyle = i % 4 === 0 ? 'rgba(255,190,80,' + al + ')' : i % 4 === 1 ? 'rgba(255,255,255,' + al * .9 + ')' : 'rgba(120,120,130,' + al * .8 + ')'; ctx.fillRect(c[0] + Math.cos(ang) * d - s / 2, c[1] + Math.sin(ang) * d * .7 - a * 110 - s / 2, s, s); }
    for (let i = 0; i < 16; i++) { const r = rng(i * 17 + 2), ang = -Math.PI * (.05 + .9 * r()), v = 620 + r() * 760, tex = [IMG.present_paper, IMG.present_paper, IMG.present_ribbon][i % 3], s = 30 + r() * 34; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - a / 1.4); ctx.translate(c[0] + Math.cos(ang) * v * a, c[1] + Math.sin(ang) * v * a + 900 * a * a); ctx.rotate(a * (6 + r() * 8)); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex, -s / 2, -s / 2, s, s); ctx.restore(); }
  }
  XM.snow(t, .85);
  big(u, .1, 'TEST 2', 330, 11, '#ffffff'); big(u, bang + .12, 'BOOM!', 480, 17, '#ff6b5a', '#5a0d06');
  XM.tag('hurts you, breaks no blocks', 620, '#cfe4ff', prog(a, .7, 1.0), 4.8);
  XM.flash(t, C.s5.start + bang, .2);
}
// 6: part 3?
function outro2(t) {
  const u = t - C.s6.start;
  const cam = camPath([[0, CAM([.15, 2.95, -.55], -.085, .0, 51)], [1.4, CAM([-.1, 3.2, -1.45], -.02, .0, 54)], [5.0, CAM([0, 3.15, -1.2], -.015, .0, 52)]], u);
  const q = ease.outBack(prog(u, .4, .85));
  village(t, cam, .34, () => {
    drawPresent(.95, 3.9, { sc: 1.05, yaw: .5 + Math.sin(t * .8) * .2 });
    if (q > 0) VG.draw(VG.parts(cubeParts(QM), { x: .12, y: 3.62 + Math.sin(t * 2.4) * .08, z: 3.3, yaw: .6 + t * 1.3, scale: .72 * q, light: 1.35 }));
  });
  XM.shadow(.95, 3.9, .5, .22);
  if (q > 0) { const p = VG.proj(.12, 3.62, 3.3); sparkles(p[0], p[1], t, 23, 9, 220, '#fff3b0'); }
  const point = smooth(prog(u, 1.5, 1.9)), wave = smooth(prog(u, 3.9, 4.3));
  let pose = P(t, { armF: [118 + Math.sin(t * 4) * 5, 22], armB: [-112 - Math.sin(t * 4) * 5, -20] });
  pose = XM.mix(pose, P(t, { armF: [86 + Math.sin(t * 8) * 5, 6], armB: [-8, 18], lean: 6 }), point);
  pose = XM.mix(pose, P(t, { armF: [146 + Math.sin(t * 11) * 14, 24 + Math.sin(t * 11) * 18], armB: [-8, 14] }), wave);
  const m = fig(-.78, 3.35, { t, pose, face: { eyes: 'happy', mouth: XM.talk(t, 'vnext') || 'big', look: u < 1.5 ? 0 : 7 } });
  soot(m.J, m.s, 1 - prog(u, .8, 1.6));
  XM.snow(t, .9);
  big(u, .1, 'PART 3:  ???', 250, 11.5, '#ffffff'); big(u, .7, 'YOU DECIDE!', 385, 11, '#ffd23f', '#6a3b00');
  if (u > 1.9 && u < 4.2) { const b = Math.abs(Math.sin(t * 5)) * 36, a = prog(u, 1.9, 2.15); ctx.save(); ctx.globalAlpha = a; ctx.translate(825 + b, 1175); ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#111'; ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(80, -34); ctx.lineTo(80, -78); ctx.lineTo(178, 0); ctx.lineTo(80, 78); ctx.lineTo(80, 34); ctx.lineTo(0, 34); ctx.closePath(); ctx.stroke(); ctx.fill(); mcText('COMMENT', 60, 138, { k: 5, color: '#ffffff', outline: true }); ctx.restore(); }
  if (u > 3.4) followButton(t, C.s6.start + 3.4, 1710, 'FOLLOW FOR PART 3!');
}
function draw(t) {
  setup2();
  if (t < C.s2.start) hook2(t); else if (t < C.s3.start) coding2(t); else if (t < C.s4.start) model2(t); else if (t < C.s5.start) gift(t); else if (t < C.s6.start) boom(t); else outro2(t);
  const inside = t >= C.s2.start && t < C.s3.start, dark = t >= C.s3.start && t < C.s4.start;
  bloom(inside ? .1 : dark ? .08 : .15);
  vignette(inside ? .42 : .34);
  for (const c of [C.s2.start, C.s3.start, C.s4.start, C.s5.start, C.s6.start]) XM.flash(t, c, .12);
  drawCaptions(caps2, t, { y: t >= C.s6.start ? 1525 : 1700, size: 76, maxW: 900 });
  XM.mark();
}
