// Episode 68 (longform 16:9) - "Hardcore Minecraft: 100 days with a stickman". Part A: helpers, intro, chapters 1-3. Every frame is a pure function of t (timeline.json events).
// Original Minecraft 1.21.11 textures (Mojang), stickman + sketches by XX_animations. Facts are listed in script_plan.py.
const E = TL.events, C = TL.cues, CH = E.ch, DAYS = E.days;
const GY = 870, SS = 1.9;
const caps = buildCaptions(E.caps.map(c => ({ cue: c.cue, text: c.text, color: c.color || undefined })));
const win = (t, a, b, fi = .4, fo = .4) => prog(t, a, a + fi) * (1 - prog(t, b - fo, b));
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d)), pop = (t, t0, d = .3) => ease.outBack(prog(t, t0, t0 + d));
const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const mixHex = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), clamp(k))).toString(16).padStart(2, '0')).join('');
function ico(name, x, y, s, o = {}) { ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale(o.k ?? 1, o.k ?? 1); ctx.globalAlpha *= o.a ?? 1; ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(name, s), -s / 2, -s / 2, s, s); ctx.restore(); }
function bootsIcon(x, y, s, o = {}) {                                                       // leather boots: grey base tinted leather brown + the untinted overlay (as in the game)
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale(o.k ?? 1, o.k ?? 1); ctx.globalAlpha *= o.a ?? 1; ctx.imageSmoothingEnabled = false;
  if (!bootsIcon.b) bootsIcon.b = tint(IMG.boots, '#A06540'); const q = canvasOf(IMG.boots.width, IMG.boots.height);
  ctx.drawImage(bootsIcon.b, 0, 0, 16, 16, -s / 2, -s / 2, s, s); ctx.drawImage(IMG.boots_o, 0, 0, 16, 16, -s / 2, -s / 2, s, s); ctx.restore();
}
function holdTool(it, name, a, o = {}) {
  const size = o.size ?? 190, rot = Math.atan2(Math.cos(rad(a)), Math.sin(rad(a))) + rad(14);
  ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  const im = o.canvas || tex(name, size), out = silhouette(im, '#000'), ox = -size * .1, oy = -size * .9;
  for (const [dx, dy] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) ctx.drawImage(out, ox + dx, oy + dy);
  ctx.drawImage(im, ox, oy); ctx.restore();
}
const swingArm = (t, t0, period = .33) => { const ph = (((t - t0) % period) + period) % period / period; return lerp(165, 70, ease.in(clamp(ph * 1.6, 0, 1))); };
const walkPose = (t, sp = 9, lean = 4) => { const s = Math.sin(t * sp); return { lean, armF: [s * 26, 12], armB: [-s * 26, 12], legF: [s * 30, 0], legB: [-s * 30, 0] }; };
function stick(t, o = {}) {
  const idle = { lean: 1 + Math.sin(t * 2), armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }, arm = o.arm;
  const pose = o.pose || (arm !== undefined ? { lean: 4 + (arm < 100 ? 6 : 0), armF: [arm - 30, 30], armB: [-14, 14], legF: [10, 4], legB: [-10, 4] } : idle);
  return whiteStick({ x: o.x ?? 960, y: (o.y ?? GY) + 8, s: o.s ?? SS, dir: o.dir ?? 1, pose, face: o.face || { eyes: 'dot', mouth: 'smile', look: 3 }, faceColor: '#111', item: o.item, color: o.color, headFill: o.color });
}
function say(t, id, lines, hx, topY) { const s = C[id].speech; if (t >= s[0] - .05 && t < s[1] + .5) bubble(lines, hx, topY, pop(t, s[0] - .05, .25) * (1 - prog(t, s[1] + .3, s[1] + .5))); }
function hearts(x, y, hp, o = {}) {                                                         // hardcore hearts (hp in health points: 20 = 10 hearts); o.frozen = number of frozen (blue) hearts
  const s = o.s ?? 38, fz = o.frozen ?? 0; ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < 10; i++) { const X = x + i * (s + 2); ctx.drawImage(tex('hc_c', s), X, y, s, s); const full = hp >= (i + 1) * 2, half = !full && hp >= i * 2 + 1; if (full) ctx.drawImage(tex(i < fz ? 'hc_fz' : 'hc_f', s), X, y, s, s); else if (half) ctx.drawImage(tex('hc_h', s), X, y, s, s); }
}
function tiles(name, x0, y0, w, h, s = 90, img = null) { ctx.imageSmoothingEnabled = false; const im = img || tex(name, s); for (let y = y0; y < y0 + h; y += s) for (let x = x0; x < x0 + w; x += s) ctx.drawImage(im, x, y, s + 1, s + 1); }
function stars(t, k) { if (k <= 0) return; const r = rng(7); ctx.save(); ctx.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * (GY - 120), tw = .5 + .5 * Math.sin(t * 2 + i); ctx.globalAlpha = k * (.4 + .6 * tw) * (r() < .5 ? 1 : .7); const s = r() < .2 ? 6 : 4; ctx.fillRect(x, y, s, s); } ctx.restore(); }
function glowOrb(x, y, r, a = 1) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,220,120,${.9 * a})`); g.addColorStop(.4, `rgba(255,120,20,${.5 * a})`); g.addColorStop(1, 'rgba(255,60,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
function fireball(x, y, s, t) { glowOrb(x, y, s * 1.6); ctx.save(); ctx.translate(x, y); ctx.rotate(t * 6); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('fireball', 128), -s / 2, -s / 2, s, s); ctx.restore(); }
// ---------------------------------------------------------------------------------------------------------------------- mobs (original textures as 3D box models)
const ZOMBIE = sw => [
  { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: sw } }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: -sw } },
  { x0: -4, y0: 12, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 },
  { x0: -8, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } }, { x0: 4, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } },
  { x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
];
function zombie(x, y, o = {}) {
  ctx.save(); ctx.globalAlpha *= o.alpha ?? 1; ctx.translate(x, y); ctx.scale((o.flip ? -1 : 1) * (o.sc ?? 1), o.sc ?? 1); if (o.red) ctx.filter = 'sepia(.8) saturate(3) hue-rotate(-30deg)';
  drawBoxes(0, 0, o.T ?? 11.5, ZOMBIE(o.sw ?? 0), { img: IMG.zombie, yaw: -62, pitch: 6, roll: o.roll ?? 0, outline: .35 }); ctx.restore();
}
const CREEPER = sw => [
  { x0: -4, y0: 0, z0: 2, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: 4, a: sw } }, { x0: 0, y0: 0, z0: 2, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: 4, a: -sw } },
  { x0: -4, y0: 0, z0: -6, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: -4, a: -sw } }, { x0: 0, y0: 0, z0: -6, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: -4, a: sw } },
  { x0: -4, y0: 6, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 }, { x0: -4, y0: 18, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
];
function creeper(t, x, y, o = {}) {
  const sw = o.walk ? Math.sin(t * 11) * .6 : 0, sh = o.swell || 0, sc = (o.sc ?? 1) * (1 + .45 * sh), flash = sh > 0 ? (Math.floor(t * 8) % 2 ? .65 * sh : 0) : 0;
  ctx.save(); ctx.globalAlpha *= o.alpha ?? 1; if (o.charged) { const a = .35 + .15 * Math.sin(t * 14); glowOrb2(x, y - 160, 300, '#5fb4ff', a); ctx.filter = 'hue-rotate(72deg) saturate(1.6) brightness(1.35)'; }
  drawBoxes(x, y + 6, o.T ?? 12.5, CREEPER(sw), { img: IMG.creeper, yaw: o.flip ? 40 : -40, pitch: 8, scale: sc, flash, outline: .35 }); ctx.restore();
}
function glowOrb2(x, y, r, col, a) { const g = ctx.createRadialGradient(x, y, r * .1, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }
const TENT = [[-12, -12, 14], [0, -12, 20], [12, -12, 16], [-12, 0, 22], [0, 0, 12], [12, 0, 19], [-12, 12, 17], [0, 12, 22], [12, 12, 13]];
function ghast(t, x, y, o = {}) {
  const parts = [{ x0: -16, y0: -16, z0: -16, w: 32, h: 32, d: 32, u: 0, v: 0 }];
  TENT.forEach(([tx, tz, len], i) => { const sw = Math.sin(t * 2.1 + i * 1.7) * .13, sw2 = Math.cos(t * 1.7 + i) * .13; parts.push({ x0: tx - 2, y0: -16 - len, z0: tz - 2, w: 4, h: len, d: 4, u: 0, v: 0, region: [100, 40, 12, 20], swingZ: { cx: tx, cy: -16, a: sw }, swingX: { cy: -16, cz: tz, a: sw2 } }); });
  ctx.save(); ctx.globalAlpha *= o.alpha ?? 1; drawBoxes(x, y, o.T ?? 7, parts, { img: o.shoot ? IMG.ghast_s : IMG.ghast, yaw: o.yaw ?? 32, pitch: 8, roll: o.roll ?? 0, flash: o.flash ?? 0, outline: .3 }); ctx.restore();
}
// ---------------------------------------------------------------------------------------------------------------------- intro
const MCBTN = (x, y, w, h, label, k = 1) => { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10); ctx.fillStyle = '#6f6f6f'; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.fillStyle = '#a0a0a0'; ctx.fillRect(-w / 2, -h / 2, w, 6); ctx.fillRect(-w / 2, -h / 2, 6, h); ctx.fillStyle = '#404040'; ctx.fillRect(-w / 2, h / 2 - 8, w, 8); ctx.fillRect(w / 2 - 6, -h / 2, 6, h); mcText(label, 0, 2, { k: 5, color: '#ffffff' }); ctx.restore(); };
function intro(t) {
  const d = E.intro, CX = 700; lfSkyGround(t, GY, {});
  const k = pop(t, .15, .6); ctx.save(); ctx.translate(CX, 0); ctx.scale(k, k);
  mcText('MINECRAFT', 0, 150, { k: 9, color: '#ffffff', outline: true }); mcText('HARDCORE', 0, 300, { k: 22, color: '#ff5555', outline: true }); ctx.restore();
  const m = show(t, d.in2[0][0], .5); ctx.save(); ctx.globalAlpha *= m; mcText('100 DAYS WITH A STICKMAN', CX, 430, { k: 7, color: '#ffff55', outline: true }); ctx.restore();
  const aHeart = show(t, d.in1[1][0], .3) * (1 - show(t, d.in1b[1][0] - .3, .3));
  if (aHeart > 0) { ctx.save(); ctx.globalAlpha *= aHeart; const kk = pop(t, d.in1[1][0], .5), pul = 1 + .05 * Math.sin(t * 6); ctx.translate(CX - 80, 640); ctx.scale(kk * pul, kk * pul); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('hc_c', 190), -95, -95, 190, 190); ctx.drawImage(tex('hc_f', 190), -95, -95, 190, 190); ctx.restore(); mcText('1 LIFE', CX + 130, 665, { k: 9, color: '#ffffff', outline: true, alpha: aHeart }); }
  const aDeath = show(t, d.in1b[0][0], .3) * (1 - show(t, d.in2[0][0] - .2, .3));
  if (aDeath > 0) { ctx.save(); ctx.globalAlpha *= aDeath; mcText('DIFFICULTY: HARD (LOCKED)', CX, 570, { k: 5.6, color: '#ffffff', outline: true }); const k1 = pop(t, d.in1b[2][0], .4), k2 = pop(t, d.in1b[2][0] + .6, .4); MCBTN(CX - 260, 690, 470, 84, 'Spectate World', k1); MCBTN(CX + 260, 690, 470, 84, 'Delete World', k2); ctx.restore(); }
  const aCnt = show(t, d.in2[1][0], .3); if (aCnt > 0) { ctx.save(); ctx.globalAlpha *= aCnt; const n = Math.round(100 * ease.out(prog(t, d.in2[1][0], d.in2[1][0] + 1.6))); mcText('DAY ' + n + ' / 100', CX, 640, { k: 12, color: '#ffff55', outline: true }); ctx.restore(); }
}
// ---------------------------------------------------------------------------------------------------------------------- 1 first day and night
const HX = 120, HB = 120;                                                                       // hill: x of the first block column, block size
function hill(t, d) {
  ctx.imageSmoothingEnabled = false; const rows = [[0, 6], [0, 6], [1, 5], [2, 4], [3, 3]];
  rows.forEach(([a, b], r) => { for (let c = a; c <= b; c++) { const x = HX + c * HB, y = GY - HB * (r + 1); if (r <= 2 && c >= 2 && c <= 5) continue; if (r <= 1 && c === 6) continue; ctx.drawImage(tex('dirt', HB), x, y, HB + 1, HB + 1); } });
  ctx.fillStyle = 'rgba(20,10,0,.88)'; ctx.fillRect(HX + 2 * HB, GY - 3 * HB, 4 * HB, 3 * HB); ctx.fillRect(HX + 6 * HB, GY - 2 * HB, HB, 2 * HB);             // cavity + doorway
  ctx.drawImage(tex('torch', 90), HX + 2 * HB + 20, GY - 3 * HB + 80, 90, 90);
  const sealK = pop(t, d.seal + .3, .25); if (sealK > 0) { ctx.save(); ctx.translate(HX + 6.5 * HB, GY - HB); ctx.scale(sealK, sealK); ctx.drawImage(tex('dirt', HB), -HB / 2, -HB / 2, HB, HB); ctx.drawImage(tex('dirt', HB), -HB / 2, -HB * 1.5, HB, HB); ctx.restore(); }
}
function tree(t, x, cut) {
  ctx.imageSmoothingEnabled = false; const leaves = tree.l || (tree.l = tint(IMG.leaves, '#5da648')), B = 90;
  for (let i = 0; i < 3; i++) { if (i === 0 && cut) continue; ctx.drawImage(tex('log', B), x - B / 2, GY - B * (i + 1), B + 1, B + 1); }
  for (const [rw, y] of [[5, GY - B * 4], [5, GY - B * 5], [3, GY - B * 6]]) for (let c = 0; c < rw; c++) ctx.drawImage(leaves, 0, 0, 16, 16, x - rw * B / 2 + c * B, y, B + 1, B + 1);
}
function ch1(t) {
  const d = E.c1, c = CH[0], TX = 1560, SXp = 1400;
  const nightT = Math.max(ease.inOut(prog(t, d.dusk, d.dusk + 3.2)) * (1 - ease.inOut(prog(t, d.day2, d.day2 + 2.2))), 0);
  lfSkyGround(t, GY, { top: mixHex('#4f9cff', '#070b1e', nightT), bottom: mixHex('#cdeaff', '#1a2447', nightT) });
  stars(t, nightT);
  const punching = t >= d.punch && t < d.punch + 3.1, broken = t >= d.punch + 3.1; tree(t, TX, broken);
  if (punching) { const p = (t - d.punch) / 3.1; ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('crack' + Math.min(9, Math.floor(p * 10)), 90), TX - 45, GY - 90, 91, 91); mcText((3.1 * (1 - p)).toFixed(1) + ' s', TX, GY - 520, { k: 6, outline: true, color: '#ffff55' }); }
  if (t >= d.punch + 3.1 && t < d.punch + 4.2) { const a = prog(t, d.punch + 3.1, d.punch + 4.2); ico('log', lerp(TX, SXp + 30, ease.in(a)), lerp(GY - 60, GY - 330, Math.sin(a * Math.PI)) , 80); mcText('+1 LOG', TX - 50, GY - 200 - a * 90, { k: 5, color: '#ffff55', outline: true, alpha: 1 - a }); }
  hill(t, d);
  // recipe strip
  const rp = win(t, d.planks - .2, d.table + 3.4, .3, .5);
  if (rp > 0) { ctx.save(); ctx.globalAlpha *= rp; lfPanel(70, 170, 700, 160, { fill: 'rgba(20,20,30,.8)' }); const k1 = pop(t, d.planks, .3), k2 = pop(t, d.table, .3);
    ico('log', 160, 250, 80, { k: k1 }); mcText('>', 250, 262, { k: 7, outline: true }); for (let i = 0; i < 4; i++) ico('planks', 340 + (i % 2) * 34, 232 + Math.floor(i / 2) * 34, 66, { k: k1 }); mcText('x4', 420, 262, { k: 5, color: '#ffff55', outline: true, alpha: k1 });
    if (t >= d.table) { mcText('>', 500, 262, { k: 7, outline: true, alpha: k2 }); ico('ctable', 620, 250, 96, { k: k2 }); } ctx.restore(); }
  // night: darker world, then the characters
  if (nightT > 0) { ctx.fillStyle = `rgba(6,10,38,${.48 * nightT})`; ctx.fillRect(0, 0, W, H); }
  // Stick: tree -> hill -> inside -> out again
  const walkT = prog(t, d.dig, d.dig + 2.6), inside = t >= d.dig + 2.6, out = t >= d.day2 + 2.2;
  let sx = SXp, pose, face, item, dir = 1, arm;
  if (t < d.dig) { if (punching) { arm = swingArm(t, d.punch); item = it => holdTool(it, 'wpick', arm); } }
  else if (!inside) { sx = lerp(SXp, HX + 4.3 * HB, ease.inOut(walkT)); dir = -1; pose = walkPose(t); }
  else if (!out) { sx = HX + 3.3 * HB; dir = 1; }
  else { sx = lerp(HX + 4.3 * HB, HX + 8.4 * HB, ease.inOut(prog(t, d.day2 + 2.2, d.day2 + 4.5))); dir = 1; pose = walkPose(t); }
  if (t < d.dig && !punching && t > d.punch) face = { eyes: 'happy', mouth: 'big', look: 3 };
  if (t >= d.proud && t < d.proud + 2.5) face = { eyes: 'happy', mouth: 'big', look: 3 };
  stick(t, { x: sx, arm, item, pose, dir, face });
  say(t, 'a2', ['I am basically', 'a professional.'], sx, GY - 440); say(t, 'a4', ['Nobody can get', 'in here.'], sx, GY - 440); say(t, 'a6', ['Of course there', 'is a zombie.'], sx, GY - 440);
  // the zombie outside the door
  if (t >= d.zombie && t < d.day2 + 3.6) {
    const zx0 = 1900, zx1 = HX + 8.0 * HB, walk = prog(t, d.zombie, d.zombie + 2.6), burn = t >= d.burn ? prog(t, d.burn, d.burn + 2.2) : 0;
    const x = lerp(zx0, zx1, ease.out(walk)) + (burn > 0 ? 0 : 0), sw = walk < 1 ? Math.sin(t * 8) * .5 : 0, a = 1 - ease.in(prog(burn, .6, 1));
    zombie(x, GY + 8, { sc: 1, sw, flip: false, red: burn > 0, alpha: a, roll: burn > .7 ? (burn - .7) * 3 : 0 });
    if (burn > 0 && a > .05) for (let i = 0; i < 9; i++) { const fy = GY - 300 - ((t * 120 + i * 40) % 180), fx = x - 60 + i * 15 + Math.sin(t * 9 + i) * 8; drawStrip('fire', t + i * .1, fx - 24, fy, 48, 48, 14, null, a * .9); }
    if (t >= d.groan && t < d.burn) mcText('Rrrrh...', x - 30, GY - 410, { k: 5, color: '#8bd46e', outline: true, alpha: .6 + .4 * Math.sin(t * 7) });
  }
  if (t >= d.alive) { const k = pop(t, d.alive, .4); ctx.save(); ctx.translate(W / 2, 300); ctx.scale(k, k); mcText('STILL ALIVE', 0, 0, { k: 12, color: '#55ff55', outline: true }); ctx.restore(); }
  if (t >= d.win) { const k = pop(t, d.win, .4); ctx.save(); ctx.translate(W / 2, 395); ctx.scale(k, k); mcText('HARDCORE RULE #0: ALIVE = WIN', 0, 0, { k: 5.5, color: '#ffffff', outline: true }); ctx.restore(); }
  return { hp: 20 };
}
// ---------------------------------------------------------------------------------------------------------------------- 2 stair mining (cross-section)
const SY = 250;                                                                                 // surface y of the cross-section
function ch2(t) {
  const d = E.c2, B = 90, T0 = d.stairs, T1 = d.boring + 2.6;
  ctx.fillStyle = '#7fb8ff'; ctx.fillRect(0, 0, W, SY); lfSkyGround(t, SY + 8, { top: '#4f9cff', bottom: '#cdeaff' });
  ctx.fillStyle = '#1d1d22'; ctx.fillRect(0, SY + B, W, H - SY - B);
  tiles('stone', 0, SY + B, W, 4 * B); tiles('deepslate', 0, SY + 5 * B, W, 2 * B, B);
  const lv = ease.inOut(prog(t, d.below, d.below + 1.2)); ctx.save(); ctx.globalAlpha *= .25 + .75 * lv; ctx.imageSmoothingEnabled = false; const lt = tint(IMG.lavat, '#ffffff'); for (let x = 0; x < W; x += B) { drawStrip('lavat', t, x, SY + 7 * B, B + 1, B + 1, 6, lt); drawStrip('lavat', t, x, SY + 8 * B, B + 1, B + 1, 6, lt); } ctx.restore();
  if (lv > 0) { const g = ctx.createLinearGradient(0, SY + 5 * B, 0, SY + 8 * B); g.addColorStop(0, 'rgba(255,90,20,0)'); g.addColorStop(1, `rgba(255,90,20,${.45 * lv})`); ctx.fillStyle = g; ctx.fillRect(0, SY + 5 * B, W, 3 * B); }
  // level labels
  for (const [s, y, col] of [['Y 64', SY, '#ffffff'], ['Y 16', SY + 5 * B - 90, '#ffd84a'], ['Y -54', SY + 7 * B, '#ff7a3a']]) { mcText(s, 70, y + 6, { k: 4.4, align: 'left', color: col, outline: true }); }
  if (t >= d.below) { mcText('LAVA LAKES BELOW Y -54', 960, SY + 7 * B - 30, { k: 5, color: '#ffb36a', outline: true, alpha: show(t, d.below, .4) }); }
  // the forbidden vertical shaft
  const shaft = show(t, d.never - .3, .4);
  if (shaft > 0) { ctx.save(); ctx.globalAlpha *= shaft * (1 - show(t, d.stairs - .3, .4)); ctx.fillStyle = '#0d0d12'; ctx.fillRect(1520, SY + B, B, 6 * B); ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(1565, SY + 3.2 * B, 120, 0, 7); ctx.moveTo(1480, SY + 3.2 * B - 88); ctx.lineTo(1650, SY + 3.2 * B + 88); ctx.stroke(); mcText('NEVER!', 1565, SY + 1.3 * B, { k: 8, color: '#ff5555', outline: true }); ctx.restore(); }
  // staircase carved into the stone, step by step
  const NS = 5, pr = clamp((t - T0 - .6) / (T1 - T0 - 1.6)) * NS; ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < NS; i++) if (pr > i) { ctx.fillStyle = '#0d0d12'; ctx.fillRect(330 + i * B, SY + B + i * B - B, B + 1, 2 * B); }
  const tun = clamp((t - T1 + .2) / 3.2); if (tun > 0) { ctx.fillStyle = '#0d0d12'; ctx.fillRect(330 + NS * B - 1, SY + 4 * B + 1, tun * 6 * B, 2 * B); for (let i = 0; i < 2; i++) if (tun > .25 + i * .4) ico('torch', 330 + NS * B + 90 + i * 280, SY + 5 * B - 20, 70); }
  // iron ore at the end of the tunnel
  if (t >= d.stop) { ctx.imageSmoothingEnabled = false; for (let r = 0; r < 2; r++) ctx.drawImage(tex('ironore', B), 330 + NS * B + 6 * B, SY + 4 * B + r * B, B + 1, B + 1); if (t >= d.iron - .3) sparkles(330 + NS * B + 6.5 * B, SY + 5 * B, t, 11, 8, 110, '#ffd8a8'); }
  if (t >= d.iron) { const k = pop(t, d.iron, .4); ctx.save(); ctx.translate(960, 560); ctx.scale(k, k); mcText('IRON!', 0, 0, { k: 12, color: '#ffd8a8', outline: true }); ctx.restore(); }
  // Stick walks down the stairs, then sideways
  let sx = 300, sy = SY, pose, arm, item, dir = 1;
  if (t >= T0) { const p = clamp((t - T0) / (T1 - T0 - .6)) * NS, i = Math.min(NS, Math.floor(p)), fr = p - i; sx = 330 + (i + (fr)) * B + 30; sy = SY + (i + fr) * B; pose = walkPose(t, 5); const mining = (t - T0) % .7 < .35; if (p < NS) { arm = swingArm(t, T0, .7); item = it => holdTool(it, 'wpick', arm, { size: 100 }); pose = undefined; } }
  if (t >= T1 - .2) { const q = clamp((t - T1 + .2) / 3.2); sx = 330 + NS * B + 30 + q * 5 * B; sy = SY + NS * B; pose = walkPose(t, 5); if (q < 1) { arm = swingArm(t, d.side, .6); item = it => holdTool(it, 'ipick', arm, { size: 100 }); pose = undefined; } else { arm = swingArm(t, d.stop, .6); item = it => holdTool(it, 'ipick', arm, { size: 100 }); } }
  const sc = .95; stick(t, { x: sx, y: sy, s: sc, arm, item, pose, dir });
  say(t, 'b3', ['I watched a video', 'about this.'], sx, sy - 215); say(t, 'b6', ['Iron!', 'Finally!'], sx, sy - 215);
  if (t >= d.boring && t < d.boring + 2.8) mcText('zzz...', sx + 110, sy - 230 - ((t - d.boring) * 20) % 40, { k: 6, color: '#cfcfcf', outline: true, alpha: show(t, d.boring, .3) * (1 - prog(t, d.boring + 2, d.boring + 2.8)) });
  return { hp: 20 };
}
// ---------------------------------------------------------------------------------------------------------------------- 3 fishing for boots
function castState(t, t0, dur) { const p = (t - t0) / dur; return p; }
function ch3(t) {
  const d = E.c3, DX = 780, WX = 840, BYP = GY - 18;
  lfSkyGround(t, GY, {});
  ctx.imageSmoothingEnabled = false; const wt = tint(IMG.watert, '#3f76e4'); for (let x = WX; x < W; x += 90) for (let y = GY; y < H; y += 90) drawStrip('watert', t, x, y, 91, 91, 4, wt); ctx.fillStyle = 'rgba(63,118,228,.35)'; ctx.fillRect(WX, GY - 8, W - WX, 8);
  tiles('planks', 330, GY - 30, 90 * 5, 90); for (const px of [350, 740]) { ctx.fillStyle = '#5a3a1c'; ctx.fillRect(px, GY + 40, 22, 170); }
  // casts: (start, duration, catches boots?)
  const casts = [[d.w1[0], 2.8], [d.w2[0], 2.0]]; for (let k = 0; k < 7; k++) casts.push([d.w3[0] + k * (5.5 / 7), 5.5 / 7]);
  let cur = null, n = 0; for (const [s, du] of casts) { if (t >= s) cur = [s, du]; if (t >= s + .82 * du) n++; }
  const rodTip = [DX + 190, GY - 400];
  let arm, item = null, bob = null, flying = null;
  if (cur) {
    const [s, du] = cur, p = (t - s) / du;
    if (p < .2) arm = lerp(165, 70, ease.in(p / .2)); else arm = 70 + 6 * Math.sin(t * 5);
    if (p >= .2 && p < .45) { const a = (p - .2) / .25; bob = [lerp(rodTip[0], 1280, a), lerp(rodTip[1], BYP, a) - Math.sin(a * Math.PI) * 200]; }
    else if (p >= .45 && p < .82) { bob = [1280, BYP + (p > .62 && p < .72 ? 14 : 0) + Math.sin(t * 9) * 2]; }
    else if (p >= .82 && p < 1.05) { const a = clamp((p - .82) / .2); flying = [lerp(1280, DX + 140, a), lerp(BYP, GY - 250, a) - Math.sin(a * Math.PI) * 230]; }
    if (p >= .62 && p < .82) mcText('!', 1280, BYP - 120, { k: 12, color: '#ff5555', outline: true });
  }
  const showRod = t >= d.w1[0] - .4 && t < d.keep - 1.0 || (t >= d.keep - 1.0 && false); const holdRod = t >= d.w1[0] - .5 && t < d.famous;
  if (holdRod) item = it => holdTool(it, bob ? 'rodcast' : 'rod', arm ?? 120, { size: 200 });
  stick(t, { x: DX, arm: holdRod ? arm ?? 120 : undefined, item, dir: 1, face: t >= d.boots1 && t < d.boots1 + 2 || t >= d.boots2 && t < d.boots2 + 2 ? { eyes: 'flat', mouth: 'frown', look: 0 } : undefined });
  if (bob) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(rodTip[0], rodTip[1]); ctx.quadraticCurveTo((rodTip[0] + bob[0]) / 2, Math.min(rodTip[1], bob[1]) + 40, bob[0], bob[1]); ctx.stroke(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('hook', 44), bob[0] - 22, bob[1] - 22, 44, 44); if (bob[1] > BYP - 30 && cur && (t - cur[0]) / cur[1] > .5) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(bob[0], BYP + 20, 40 + 20 * ((t * 2) % 1), 10, 0, 0, 7); ctx.stroke(); } }
  if (flying) bootsIcon(flying[0], flying[1], 90, { rot: (t - (cur ? cur[0] : 0)) * 10 });
  // pile of boots on the dock
  const nb = Math.min(7, n); for (let i = 0; i < nb; i++) bootsIcon(430 + (i % 4) * 56 + (Math.floor(i / 4)) * 28, GY - 52 - Math.floor(i / 4) * 44, 76, { rot: (i * 37 % 11 - 5) * .06 });
  if (nb > 0 && t < d.famous) mcText('BOOTS: ' + nb, 430 + 100, GY - 200, { k: 6, color: '#ffffff', outline: true });
  // loot table
  const lp = win(t, d.fish - .2, d.w3[0] - .1, .4, .5);
  if (lp > 0) { ctx.save(); ctx.globalAlpha *= lp; lfPanel(930, 140, 900, 320, { fill: 'rgba(20,20,30,.82)' }); mcText('LOOT PER CAST', 1380, 190, { k: 5, color: '#ffff55', outline: true });
    const bx = 980, bw = 800, by = 262; const seg = [[.85, '#55ff55'], [.10, '#aaaaaa'], [.05, '#ffd84a']]; let acc = 0; seg.forEach(([f, col], i) => { const k = ease.out(prog(t, d.fish + i * .3, d.fish + i * .3 + .5)); ctx.fillStyle = col; ctx.fillRect(bx + acc * bw, by, f * bw * k, 54); acc += f; });
    mcText('FISH 85%', bx + 340, by - 16, { k: 4.2, color: '#55ff55', outline: true, alpha: show(t, d.fish, .3) }); mcText('JUNK 10%', bx + .86 * bw, by - 16, { k: 4.2, color: '#dddddd', outline: true, alpha: show(t, d.junk, .3) });
    if (t >= d.junk) { bootsIcon(1020, 395, 86, { k: pop(t, d.junk, .3) }); mcText('BOOTS = 10% OF JUNK', 1080, 402, { k: 4.2, align: 'left', outline: true, alpha: show(t, d.junk, .3) }); }
    if (t >= d.one) { const k = pop(t, d.one, .4); ctx.save(); ctx.translate(1720, 402); ctx.scale(k, k); mcText('= 1%', 0, 0, { k: 9, color: '#ff5555', outline: true }); ctx.restore(); } ctx.restore(); }
  // probability of seven in a row
  const pr = win(t, d.chance - .1, d.keep, .4, .5);
  if (pr > 0) { ctx.save(); ctx.globalAlpha *= pr; lfPanel(930, 140, 900, 320, { fill: 'rgba(30,10,10,.85)', stroke: '#ff5555' }); mcText('7 BOOTS IN A ROW', 1380, 190, { k: 5, color: '#ffff55', outline: true }); mcText('1% x 1% x 1% x 1% x 1% x 1% x 1%', 1380, 270, { k: 4.2, outline: true }); const k = pop(t, d.chance + .4, .4); ctx.save(); ctx.translate(1380, 360); ctx.scale(k, k); mcText('1 IN 100,000,000,000,000', 0, 0, { k: 5.6, color: '#ff7a7a', outline: true }); ctx.restore(); mcText('= ONE IN A HUNDRED TRILLION', 1380, 420, { k: 3.8, color: '#ffffff', outline: true, alpha: show(t, d.chance + .8, .3) }); ctx.restore(); }
  // hotbar with the boots
  const hb = show(t, d.keep, .4) * (1 - 0 * show(t, d.end + 3, .4));
  if (hb > 0) { ctx.save(); ctx.globalAlpha *= hb; const x0 = W / 2 - 4.5 * 84, y0 = 130; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x0 - 8, y0 - 8, 9 * 84 + 16, 100); for (let i = 0; i < 9; i++) { ctx.strokeStyle = i === 0 ? '#ffffff' : '#8b8b8b'; ctx.lineWidth = i === 0 ? 6 : 4; ctx.strokeRect(x0 + i * 84, y0, 76, 76); ctx.fillStyle = '#373737'; ctx.fillRect(x0 + i * 84 + 3, y0 + 3, 70, 70); }
    const kk = pop(t, d.keep + .4, .4); bootsIcon(x0 + 38, y0 + 38, 60, { k: kk }); mcText('7', x0 + 70, y0 + 72, { k: 4, align: 'right', outline: true, alpha: kk }); ctx.restore(); }
  say(t, 'c2', ['Boots.'], DX, GY - 440); say(t, 'c3', ['Boots again.'], DX, GY - 440); say(t, 'c5', ['Boots. Seven', 'times in a row!'], DX, GY - 440); say(t, 'c7', ['Or the luckiest.', 'I am keeping them.'], DX, GY - 440);
  return { hp: 20 };
}
