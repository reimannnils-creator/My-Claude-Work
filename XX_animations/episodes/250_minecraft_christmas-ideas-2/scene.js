// Episode 250: Animating your Minecraft ideas, Christmas edition 2 - two own ideas, one comment and the returning "milk armor" (lava trash castle).
const C = TL.cues;
const Z = 6.2;
let W0 = null, CA = null, caps = null;
function setup() {
  if (W0) return;
  const frame = n => { const c = canvasOf(16, 16); c.getContext('2d').drawImage(IMG[n], 0, 0); return c; };
  const imgs = Object.assign({}, IMG, { grass_side: IMG.grass_snow, lava: frame('lava_still'), water: frame('water_still') });
  VG.init([...Object.values(imgs).filter(i => i && i.width && i.width <= 64 && i.height <= 64), W3.pigAtlas()]);
  CA = buildCastle(imgs);
  W0 = XM.build({ path: false, cabin: [-6, 18], tree: [2, 15], forest: 100, trees: [[-9, 12, 7], [-11, 9, 6], [9, 14, 8], [11, 10, 6], [-2, 24, 9], [8, 22, 9]], lanterns: [[-3, 9], [4, 10]], presents: [[1, 1, 11], [3, 1, 11, 'gold_block', 'red_wool'], [0, 1, 12, 'lapis_block', 'white_wool', .8], [5, 1, 13]], bushes: [[-5, 10], [6, 9]] });
  caps = buildCaptions([{ cue: 'r1', text: 'Okay, okay! You win!', color: '#ffe14d' }, { cue: 'r2', text: 'Aaah! Who are you?!', color: '#ffe14d' }, { cue: 'r3', text: 'No way. Pigs can fly!', color: '#ffe14d' }, { cue: 'r4', text: 'Not again! Into the lava, forever!', color: '#ffe14d' }, { cue: 'z0', text: 'Tell me your Christmas ideas in the comments!' }]);
}
const camAt = (sx, u) => ({ pos: [sx + Math.sin(u * .45) * .1, 2.85, -.3 + Math.min(u, 7) * .06], yaw: 0, pitch: -.055, fov: 58 });
const sparkle = (x, y, t, n, R, col = '255,230,120') => { for (let i = 0; i < n; i++) { const q = (t * 1.3 + i / n) % 1, a = i * 2.4; ctx.fillStyle = 'rgba(' + col + ',' + (1 - q) + ')'; const d = R * (.3 + q), sz = 14 * (1 - q) + 4; ctx.fillRect(x + Math.cos(a) * d - sz / 2, y + Math.sin(a) * d - sz / 2, sz, sz); } };
const star = (x, y, r) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.stroke(); };
const stars = (J, s, t) => { for (let i = 0; i < 4; i++) { const a = t * 6 + i * 1.57; star(J.hd[0] + Math.cos(a) * 66 * s, J.hd[1] - 52 * s + Math.sin(a) * 18 * s, 18 * s); } };
const head = (idx, u, name, text, col, y = 290) => { XM.card(u, name, text, col, y); XM.tag('IDEA #' + idx, y - 170, '#ffd23f', prog(u, .05, .35), 9); };
// a mound of snow (pixel blocks) with its foot at (cx, base)
const mound = (cx, base, w, h) => { if (h < 4) return; const ts = 30, r = rng(91); for (let y = 0; y < h; y += ts) { const half = w / 2 * Math.sqrt(Math.max(0, 1 - Math.pow(y / h, 2))) + 8; for (let x = -half; x < half; x += ts) { const v = r(); ctx.fillStyle = v < .5 ? '#eef4ff' : v < .8 ? '#dde8fb' : '#cfdcf5'; ctx.fillRect(cx + x, base - y - ts + 8, ts + 1, ts + 1); } } };
// ------------------------------------------------------------------ idea 1: the snow golem throws back
function golemGag(u, t) {
  const sx = 0, cam = camAt(sx, u), R = C.r1.start - C.i1.start, gx = sx + 1.3, gz = 6.9;
  const w = XM.walk(u, t, sx - 3.2, sx - .85);
  const hit = u > 1.7 && u < 2.15, barrage = u >= 2.45 && u < 4.45, angry = u > 2.1 && u < 2.45;
  const jit = hit ? Math.sin(u * 70) * .08 : 0, arm = barrage ? .7 + Math.sin(u * 34) * .7 : (u > R + 1.2 ? 1.3 + Math.sin(u * 12) * .5 : .6 + Math.sin(u * 3) * .1);
  XM.world3(W0, t, cam, () => VG.draw(VG.parts(W3.snowGolem({ arm }), { x: gx + jit, y: 1, z: gz, yaw: -Math.PI * (barrage ? .55 : .7), scale: 1.12, tint: angry && Math.floor(u * 14) % 2 ? [1.7, .75, .75] : [1, 1, 1] })));
  XM.lightGlows(W0, t);
  XM.shadow(gx, gz, .5);
  const gHead = VG.proj(gx, 2.75, gz), gHand = VG.proj(gx - .55, 2.2, gz - .2);
  let pose = w.pose, face = { eyes: 'happy', mouth: 'big', look: 7 };
  if (u >= .9 && u < 1.9) { const wind = ease.inOut(prog(u, .9, 1.25)), rel = ease.out(prog(u, 1.28, 1.44)); let a = Motion.mix([46, 46], [-148, -35], wind); a = Motion.mix(a, [105, 10], rel); pose = XM.pose(t, { armF: a, lean: -8 * wind + 18 * rel, legF: [22, -10], legB: [-18, -8] }); face = { eyes: rel > .5 ? 'happy' : 'flat', mouth: 'big', look: 8 }; }
  if (u >= 1.9 && u < 2.45) { pose = XM.pose(t, { armF: [60, 100], armB: [-20, 20] }); face = { eyes: 'wide', mouth: 'o', look: 8 }; }
  const hits = u >= 2.75;
  if (u >= 2.45) { const shake = barrage ? Math.sin(u * 37) * 4 : 0; pose = XM.pose(t, { lean: -12 + shake, armF: [118 + shake * 3, 75], armB: [95, 90], legF: [20, -30], legB: [-16, -24] }); face = { eyes: hits ? 'x' : 'wide', mouth: 'open', look: 6 }; }
  if (t >= C.r1.start) { const talk = XM.talk(t, 'r1'); face = { eyes: 'flat', mouth: talk || 'frown', look: 4 }; pose = XM.pose(t, { armF: [140 + Math.sin(t * 7) * 12, 30], armB: [-20, 30], legF: [6, -4], legB: [-6, -4] }); }
  const shiver = t >= C.r1.start ? Math.sin(t * 40) * .012 : 0;
  const m = XM.man(w.x + shiver, Z, { t, pose, face });
  const J = m.J, s = m.s;
  if (u < 1.28) { const h = J.armF[2]; XM.item('snowball', h[0] + 14 * s, h[1] - 8 * s, 66 * s); }
  if (u >= 1.28 && u < 1.7) { const k = prog(u, 1.28, 1.7), h = J.armF[2]; XM.item('snowball', lerp(h[0], gHead[0] - 30, k), lerp(h[1], gHead[1] + 20, k) - Math.sin(k * Math.PI) * 120, 70 * s, k * 7); }
  XM.burst(gHead[0] - 20, gHead[1] + 20, (u - 1.7) / .5, 18, 170, 200, ['#ffffff', '#dbe8ff'], 30);
  if (u > 1.95 && u < 2.45) XM.bubble(gHead[0], gHead[1] - 40, '!!!', Math.min(1, ease.outBack(prog(u, 1.95, 2.15))));
  // the barrage
  for (let i = 0; i < 14; i++) { const t0 = 2.45 + i * .14, k = (u - t0) / .33; const r = rng(300 + i); const tx = J.sh[0] + (r() - .5) * 70 * s, ty = J.hd[1] + r() * 190 * s;
    if (k >= 0 && k < 1) XM.item('snowball', lerp(gHand[0], tx, k), lerp(gHand[1], ty, k) - Math.sin(k * Math.PI) * (40 + r() * 80), 62 * s, k * 6 + i);
    else XM.burst(tx, ty, (u - t0 - .33) / .35, 7, 90, 110, ['#ffffff', '#dbe8ff'], 24); }
  const grow = ease.out(prog(u, 2.8, 4.7));
  mound(m.p0[0], m.p0[1] + 16, 330 * s * (.5 + .5 * grow), 175 * s * grow);
  if (u > 4.6) { stars(J, s, t); XM.tag('BURIED!', 600, '#bfe4ff', prog(u, 4.6, 4.85) * (1 - prog(t, C.r1.start + .2, C.r1.start + .6)), 9); }
  XM.snow(t);
  head(1, u, '@xx_animations', 'Snow golems should throw snowballs back', '#4a90d9');
}
// ------------------------------------------------------------------ idea 2: why is he floating in the background
function ghostGag(u, t) {
  const sx = -2.4, cam = camAt(sx, u), R = C.r2.start - C.i2.start;
  const w = XM.walk(u, t, sx - 3.2, sx + .05);
  XM.world3(W0, t, cam);
  XM.lightGlows(W0, t);
  const bob = Math.sin(u * 3.2) * .16;
  let g = null;
  if (u > .85 && u < 1.85) g = { x: sx + 1.45, z: 9.2, lift: .9 + bob, dir: -1, a: prog(u, .85, 1.3) * .62 };
  else if (u >= 2.65 && t < C.r2.start) g = { x: sx - 1.05 + (u > 4.2 ? .18 : 0), z: u > 4.2 ? 6.25 : 6.8, lift: .42 + bob, dir: 1, a: prog(u, 2.65, 3.0) * .66 };
  else if (t >= C.r2.start) g = { x: sx - 1.05, z: 6.6, lift: .42 + bob, dir: 1, a: .68 };
  if (g) { const boo = u > 4.25 && t < C.r2.start + .4, wave = t >= C.r2.start + 1.9; ctx.save(); ctx.globalAlpha = g.a;
    XM.man(g.x, g.z, { t: t + 2, pose: XM.pose(t, boo ? { armF: [120, 20], armB: [100, 20], lean: 14, legF: [14, 18], legB: [-6, 22] } : wave ? { armF: [145 + Math.sin(t * 12) * 20, 25], armB: [-10, 8], legF: [10, 16], legB: [-10, 20] } : { armF: [25, 20], armB: [-25, 20], legF: [10, 16], legB: [-10, 20] }), face: boo ? { eyes: 'wide', mouth: 'open', look: 4 } : { eyes: 'dot', mouth: 'smile', look: 6 }, lift: g.lift, dir: g.dir, color: '#cfe4ff', hat: false, shadow: false });
    ctx.restore(); }
  const poof = (x, z, t0) => { const a = (u - t0) / .5; if (a < 0 || a > 1) return; const p = VG.proj(x, 2.6, z); XM.burst(p[0], p[1], a, 20, 160, 120, ['#cfe4ff', '#ffffff', '#a9c8ff'], 26); };
  poof(sx + 1.45, 9.2, 1.85); poof(sx - 1.05, 6.8, 2.65);
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 3 }, dir = 1, lift = 0;
  if (u > .9 && u < 1.75) { pose = XM.mix(pose, XM.pose(t, { armF: [148 + Math.sin(t * 11) * 16, 25] }), prog(u, .9, 1.15)); face = { eyes: 'happy', mouth: 'big', look: 2 }; }
  if (u >= 1.75 && u < 2.55) { dir = -1; pose = XM.pose(t, u > 2.1 ? { armF: [55, 75], armB: [-55, -75] } : { armF: [20, 20] }); face = { eyes: u > 2.1 ? 'flat' : 'dot', mouth: 'flat', look: 10 }; }
  if (u >= 2.55 && u < 3.95) { pose = XM.pose(t, { armF: [22, 40], armB: [-22, 40], lean: 2 }); face = u > 3.2 ? { eyes: 'wide', mouth: 'o', look: Math.sin(u * 4) * 9 } : { eyes: 'dot', mouth: 'smile', look: 3 }; }
  if (u >= 3.95 && t < C.r2.start) { dir = -1; face = { eyes: 'wide', mouth: u > 4.3 ? 'open' : 'flat', look: 9 }; pose = XM.pose(t, u > 4.3 ? { armF: [140, 30], armB: [-140, -30], lean: -14 } : { armF: [20, 20] }); lift = u > 4.3 ? Math.sin(Math.min(1, (u - 4.3) / .55) * Math.PI) * .5 : 0; }
  let x = w.x;
  if (t >= C.r2.start) { const k = ease.out(prog(t, C.r2.start, C.r2.start + .8)); x = lerp(sx + .05, sx + .75, k); dir = -1; const talk = XM.talk(t, 'r2'); face = { eyes: 'wide', mouth: talk || 'o', look: 9 }; pose = XM.pose(t, { armF: [125 + Math.sin(t * 14) * 10, 40], armB: [-95, -40], lean: -12, legF: [22, -26], legB: [-18, -16] }); }
  const shiver = u > 2.9 && u < 3.9 ? Math.sin(u * 60) * .02 : 0;
  const hatOff = u > 4.35 && t < C.r2.start + 1.6;
  const m = XM.man(x + shiver, Z, { t, pose, face, dir, lift, hat: !hatOff });
  if (hatOff) { const k = prog(u, 4.35, 5.1); XM.hat({ hd: [m.J.hd[0] + 70 * m.s * k, m.J.hd[1] - Math.sin(Math.min(1, k) * Math.PI) * 250 + k * 250 * m.s] }, m.s, dir); }
  if (u > 2.9 && u < 4.0) { const k = (u * 1.4) % 1; ctx.fillStyle = 'rgba(124,199,255,' + (1 - k) + ')'; ctx.beginPath(); ctx.ellipse(m.J.hd[0] + 30 * m.s * dir, m.J.hd[1] - 12 * m.s + k * 30 * m.s, 6 * m.s, 9 * m.s, 0, 0, 7); ctx.fill(); }
  if (g) { const gp = VG.proj(g.x, 2.85 + g.lift, g.z); if (u > 4.25 && t < C.r2.start + .2) XM.bubble(gp[0] + 40, gp[1], 'BOO!', Math.min(1, ease.outBack(prog(u, 4.25, 4.45)))); if (t >= C.r2.start + 2.1) XM.bubble(gp[0] + 40, gp[1], '...hi', Math.min(1, ease.outBack(prog(t, C.r2.start + 2.1, C.r2.start + 2.35)))); }
  if (u > 4.3 && u < 4.45) { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(0, 0, W, H); }
  XM.snow(t);
  head(2, u, '@jicoc123', 'why is he floating in the background', '#7e57c2');
}
// ------------------------------------------------------------------ idea 3: pigs should fly
function pigGag(u, t) {
  const sx = 1.4, cam = camAt(sx, u), R = C.r3.start - C.i3.start;
  const w = XM.walk(u, t, sx - 3.2, sx - .9);
  const walkIn = Motion.travel(u, .25, 1.35, .25);
  let px = lerp(sx + 3.2, sx + .8, walkIn.p), py = 1, pz = 6.8, yaw = -Math.PI * .62, swing = Math.sin(walkIn.p * 17) * .7 * walkIn.amt;
  const rise = ease.inOut(prog(u, 2.2, 3.0));
  py += rise * 1.3;
  if (u > 3.0 && t < C.r3.start + 1.2) { const phi = (u - 3.0) * 2.55, k = ease.inOut(prog(u, 3.0, 3.35)); px = lerp(sx + .8, sx - .05 + Math.cos(phi) * .95, k); py = 2.3 + Math.sin(phi * 2) * .18; yaw = -Math.PI * .62 + Math.PI * 1.24 * ease.inOut(clamp(.5 + Math.sin(phi) * 1.3)); swing = Math.sin(u * 14) * .5; }
  const away = prog(t, C.r3.start + 1.2, C.r3.end + .9);
  if (away > 0) { px = lerp(sx + .3, sx + 3.6, ease.in(away)); py = lerp(2.3, 6.0, ease.in(away)); pz = lerp(6.8, 13, away); yaw = Math.PI * .62; swing = Math.sin(u * 16) * .6; }
  XM.world3(W0, t, cam, () => VG.draw(VG.parts(W3.pig({ swing }), { x: px, y: py, z: pz, yaw, scale: 1.3, tint: [1.08, 1.0, 1.04] })));
  XM.lightGlows(W0, t);
  XM.shadow(px, pz, .55 * (1 - .6 * rise), .3 * (1 - .65 * rise));
  const pp = VG.proj(px, py + 1.25, pz), back = VG.proj(px, py + 1.0, pz);
  // balloons
  [['#ff4d4d', -95, 1.45], ['#ffd23f', 5, 1.7], ['#43d17a', 100, 1.95]].forEach(([col, dx, t0], i) => { if (u < t0) return; const k = ease.outBack(prog(u, t0, t0 + .25)), far = away > 0 ? 1 - .5 * away : 1; const bx = back[0] + dx * far + Math.sin(u * 3 + i) * 10, by = back[1] - (175 + (i === 1 ? 45 : 0)) * far + Math.sin(u * 4 + i) * 8;
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(back[0] + dx * .2, back[1]); ctx.quadraticCurveTo((back[0] + bx) / 2 + 18, (back[1] + by) / 2, bx, by + 62 * k * far); ctx.stroke();
    ctx.save(); ctx.translate(bx, by); ctx.scale(k * far, k * far); ctx.fillStyle = col; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(0, 0, 52, 64, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-10, 62); ctx.lineTo(10, 62); ctx.lineTo(0, 78); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-18, -24, 12, 18, -.5, 0, 7); ctx.fill(); ctx.restore(); });
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 7 }, sq = 0;
  if (u > 1.2 && u < 2.1) { pose = XM.mix(pose, XM.pose(t, { lean: 20, armF: [95 + Math.sin(u * 14) * 10, 20], armB: [50, 30] }), prog(u, 1.2, 1.4)); face = { eyes: 'flat', mouth: 'smile', look: 8 }; }
  if (u >= 2.2 && u < 4.8) { pose = XM.pose(t, { armF: [132 + Math.sin(t * 8) * 10, 20], armB: [-128, -20], lean: -8 }); face = { eyes: 'happy', mouth: 'big', look: clamp((px - w.x) * 8, -9, 9) }; }
  if (u >= 4.85 && t < C.r3.start) { const a = u - 4.85; sq = a < .4 ? Math.sin(Math.min(1, a / .4) * Math.PI) : 0; pose = XM.pose(t, { armF: [40, 60], armB: [-40, -60], legF: [20 * sq, -36 * sq], legB: [-18 * sq, -30 * sq] }); face = { eyes: 'x', mouth: 'o' }; }
  if (t >= C.r3.start) { const talk = XM.talk(t, 'r3'); pose = XM.pose(t, { armF: [146 + Math.sin(t * 11) * 14, 22], armB: [-146 - Math.sin(t * 11) * 14, -22] }); face = { eyes: 'happy', mouth: talk === 'o' ? 'open' : 'big', look: clamp((px - w.x) * 4, -9, 9) }; }
  const m = XM.man(w.x, Z, { t, pose, face, size: 1 - .1 * sq });
  const J = m.J, s = m.s;
  if (u > .55 && u < 1.05 || u > 1.15 && u < 1.6 || u > 2.5 && u < 3.0 || u > 3.4 && u < 3.9) XM.bubble(pp[0] - 30, pp[1] - (u > 2.2 ? 200 : 20), 'OINK!', 1);
  // the thank-you present lands on his head
  if (u > 4.35) { const k = ease.in(prog(u, 4.35, 4.85)); const gx = lerp(pp[0], J.hd[0], k), gy = lerp(pp[1] + 40, J.hd[1] - 62 * s, k);
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(k < 1 ? k * 3.1 : Math.sin(t * 5) * .06); const e = 62 * s; ctx.fillStyle = '#c1121f'; ctx.strokeStyle = '#111'; ctx.lineWidth = 5; ctx.fillRect(-e / 2, -e / 2, e, e); ctx.strokeRect(-e / 2, -e / 2, e, e); ctx.fillStyle = '#ffd23f'; ctx.fillRect(-e * .09, -e / 2, e * .18, e); ctx.fillRect(-e / 2, -e * .09, e, e * .18); ctx.beginPath(); ctx.arc(-e * .14, -e * .6, e * .14, 0, 7); ctx.arc(e * .14, -e * .6, e * .14, 0, 7); ctx.fill(); ctx.restore(); }
  if (u > 4.85 && u < 5.4) stars(J, s, t);
  if (away > 0) sparkle(pp[0] - 80, pp[1] + 80, t * 1.5, 16, 90 * (1 - away * .6));
  XM.snow(t);
  head(3, u, '@xx_animations', 'Pigs should be able to fly', '#e86a9a');
}
// ------------------------------------------------------------------ idea 4: milk armor again - into the lava trash castle
const P0 = [-1.6, 5.4], P1 = [-.8, 3.2], P2 = [2.2, 4.8];
const CYCLE = 1.8 * (L.thigh + L.shin) / 250 * 1.8;
const paper = (x, y, s, rot) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; roundRect(-100, -34, 200, 68, 10); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.font = '700 32px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Milk armour', 0, 2); ctx.restore(); };
function castleGag(u, t) {
  const reveal = ease.inOut(prog(u, 2.8, 6.2)), push = ease.inOut(prog(u, 6.2, 10.8));
  const cam = { pos: [lerp(-.5, .6, reveal) - .6 * push, lerp(3.0, 6.5, reveal) + .5 * push, lerp(-3.0, -11.6, reveal) + .9 * push], yaw: lerp(.03, -.015, reveal), pitch: lerp(-.065, .085, reveal), fov: 62 };
  XM.sky(t); VG.begin(cam, undefined, [62, 118]); VG.draw(CA.mesh, 'castle'); VG.blit();
  XM.lightGlows(CA, t);
  const w1 = Motion.travel(u, .2, 3.4), w2 = Motion.travel(u, 7.4, 10.4);
  const d1 = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), d2 = Math.hypot(P2[0] - P1[0], P2[1] - P1[1]);
  const second = u >= 7.4, wx = second ? lerp(P1[0], P2[0], w2.p) : lerp(P0[0], P1[0], w1.p), wz = second ? lerp(P1[1], P2[1], w2.p) : lerp(P0[1], P1[1], w1.p);
  const amt = second ? w2.amt : w1.amt, phase = second ? (w2.p * d2 + d1) / CYCLE : w1.p * d1 / CYCLE;
  let pose = Motion.move(t, phase, amt); if (u < 3.9) pose = Object.assign({}, pose, { armF: [28 + 3 * Math.sin(phase * 12.56), 62] });
  let face = { eyes: 'dot', mouth: 'flat', look: 4 };
  const wind = ease.inOut(prog(u, 3.9, 4.55)), rel = ease.out(prog(u, 4.55, 4.8)), back = ease.inOut(prog(u, 5.1, 5.8));
  if (u > 3.3 && u < 6.2) { let arm = Motion.mix([42, 62], [-148, -35], wind); arm = Motion.mix(arm, [112, 12], rel); arm = Motion.mix(arm, pose.armF, back);
    pose = Object.assign({}, pose, { armF: arm, lean: pose.lean - 9 * wind + 20 * rel - 11 * rel * back, legF: Motion.mix(pose.legF, [22, -10], wind * (1 - back)), legB: Motion.mix(pose.legB, [-18, -6], wind * (1 - back)), armB: Motion.mix(pose.armB, [60, 20], wind * (1 - rel)) });
    face = u < 4.55 ? { eyes: 'flat', mouth: 'frown', look: 4 } : { eyes: 'dot', mouth: 'flat', look: 6 }; }
  if (u >= 6.0 && u < 7.4) { const n = Math.sin(prog(u, 6.2, 7.0) * Math.PI); face = { eyes: 'happy', mouth: 'big', look: 2 }; pose = Object.assign({}, pose, { armF: Motion.mix(pose.armF, [38, 95], n), armB: Motion.mix(pose.armB, [30, 100], n) }); }
  if (u >= 7.4) face = { eyes: 'happy', mouth: 'smile', look: 4 };
  const talk = XM.talk(t, 'r4'); if (talk) face.mouth = talk;
  const p0 = VG.proj(wx, 1, wz), p1 = VG.proj(wx, 2.8, wz), s = (p0[1] - p1[1]) / 250;
  XM.shadow(wx, wz, .4);
  const J = whiteStick({ x: p0[0], y: p0[1] - 5 * s, s, dir: 1, faceColor: '#111', pose, face });
  XM.hat(J, s, 1);
  const target = VG.proj(4.5, 1.0, 21.5);
  if (u < 4.72) paper(J.armF[2][0] + (30 - 72 * wind * (1 - rel)) * s, J.armF[2][1] + (4 - 34 * wind * (1 - rel)) * s, .5 * s, -.15 + .1 * Math.sin(t * 6) * amt);
  else if (u < 5.75) { const k = prog(u, 4.72, 5.75), x = lerp(p0[0] + 120 * s, target[0], k), y = lerp(p0[1] - 210 * s, target[1], k) - Math.sin(k * Math.PI) * 330; paper(x, y, lerp(.5 * s, .2, k), k * 9); }
  if (u >= 5.75) { const a = u - 5.75; for (let i = 0; i < 40; i++) { const q = Math.min(1, a / (.5 + (i % 5) * .14)); if (q >= 1) continue; const vx = Math.sin(i * 7.3) * 190, vy = 300 + (i % 7) * 46; ctx.fillStyle = i % 3 ? '#ff8a1f' : '#ffd23f'; const sz = 20 - 13 * q; ctx.fillRect(target[0] + vx * q, target[1] - vy * q + 430 * q * q, sz, sz); }
    for (let i = 0; i < 8; i++) { const q = a * .7 - i * .08; if (q <= 0 || q >= 1) continue; ctx.fillStyle = 'rgba(90,90,100,' + (.55 * (1 - q)) + ')'; ctx.beginPath(); ctx.arc(target[0] + Math.sin(i * 3) * 45, target[1] - q * 260, 20 + q * 55, 0, 7); ctx.fill(); } }
  if (u > 3.3 && u < 4.4) XM.bubble(J.hd[0] + 60, J.hd[1] - 60 * s, 'NO.', Math.min(1, ease.outBack(prog(u, 3.3, 3.55))));
  XM.snow(t);
  const gone = ease.in(prog(u, 5.6, 6.0));
  if (gone < 1) head(4, u, '@Content.mix1sis', 'Milk armour', '#4a90d9', 290 - gone * 620);
  if (u > 6.0) { const k = ease.outBack(prog(u, 6.0, 6.4)); ctx.save(); ctx.translate(540, 250); ctx.scale(k, k); mcText('LAVA TRASH', 0, -50, { k: 10, color: '#ffd23f', outline: true }); mcText('CASTLE', 0, 70, { k: 12, color: '#ff8a1f', outline: true }); ctx.restore(); }
}
function draw(t) {
  setup();
  const TO = C.z0.start, G = [['i1', golemGag], ['i2', ghostGag], ['i3', pigGag], ['i4', castleGag]];
  let idx = -1; G.forEach(([id], i) => { if (t >= C[id].start - .1) idx = i; });
  if (idx < 0) {                                              // title
    const k0 = ease.inOut(prog(t, 0, 1.9));
    XM.world3(W0, t, { pos: [0, lerp(5.2, 2.9, k0), lerp(-5, -.3, k0)], yaw: 0, pitch: -.055, fov: 58 }, () => { VG.draw(VG.parts(W3.pig({}), { x: 1.45, y: 1, z: 7.3, yaw: -Math.PI * .72, scale: 1.3, tint: [1.08, 1, 1.04] })); VG.draw(VG.parts(W3.snowGolem({ arm: .8 + Math.sin(t * 8) * .4 }), { x: -1.65, y: 1, z: 8.6, yaw: -Math.PI * 1.15, scale: 1.05 })); });
    XM.lightGlows(W0, t);
    const w = XM.walk(t, t, -3.4, -.45, 0, 1.15);
    XM.man(w.x, Z, { t, pose: XM.mix(w.pose, XM.pose(t, { armF: [145 + Math.sin(t * 13) * 18, 25] }), prog(t, 1.0, 1.25)), face: { eyes: 'happy', mouth: 'big', look: 4 } });
    XM.snow(t);
    const k = ease.outBack(prog(t, 0, .4)); ctx.save(); ctx.translate(540, 330); ctx.scale(k, k);
    [['ANIMATING YOUR', 6.5, '#ffffff', -150], ['MINECRAFT', 10, '#ffd23f', -30], ['IDEAS', 10, '#ffffff', 105], ['CHRISTMAS EDITION 2', 5.5, '#ff5a5f', 215]].forEach(([s, kk, col, y], i) => mcText(s, 0, y + Math.sin(t * 5 + i) * 4, { k: kk, color: col, outline: true }));
    ctx.restore();
  } else if (t < TO - .1) {
    const [id, gag] = G[idx]; gag(t - C[id].start, t);
  } else {                                                    // ask for Christmas ideas
    const u = t - TO, cam = { pos: [1.2 + Math.sin(u * .4) * .15, 3.1, -1.6 + u * .12], yaw: 0, pitch: -.02, fov: 58 };
    XM.world3(W0, t, cam);
    XM.lightGlows(W0, t);
    const w = XM.walk(u, t, -2.2, .85, 0, 1.2);
    XM.man(w.x, Z, { t, pose: XM.mix(w.pose, XM.pose(t, { armF: [146 + Math.sin(t * 10) * 18, 24] }), prog(u, 1.2, 1.5)), face: { eyes: 'happy', mouth: XM.talk(t, 'z0') || 'big', look: 2 } });
    XM.snow(t);
    const a = u - 1.6; if (a > 0 && a < 1.2) for (let i = 0; i < 40; i++) { const g = i / 40 * 6.28, d = 280 * ease.out(Math.min(1, a / .6)) * (.6 + (i % 5) * .1); ctx.fillStyle = 'rgba(255,220,90,' + (1 - a / 1.2) + ')'; ctx.fillRect(540 + Math.cos(g) * d, 640 + Math.sin(g) * d + a * a * 90, 13, 13); }
    XM.card(u, '@xx_animations', 'What is your Christmas idea?', '#d7262b', 300);
    XM.tag('COMMENT IT!', 560, '#7CFF6B', prog(u, .6, .9), 9);
    followButton(t, TO + 1.3, 1500, 'FOLLOW + COMMENT!');
  }
  for (const c of [...G.map(([id]) => C[id].start - .1), TO - .1]) XM.flash(t, c);
  drawCaptions(caps, t, { y: t >= C.r4.start - .1 && t < TO - .1 ? 445 : 1660, size: 76, maxW: 940 });   // castle line sits in the sky, not over the figure
  XM.mark();
}
