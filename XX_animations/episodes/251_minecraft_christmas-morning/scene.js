// Episode 251: Christmas morning. Camera flight over a snowy village, waking up, making coffee, the fireplace, stepping outside.
const C = TL.cues;
let IM = null, VIL = null, ROOM = null, caps = null, BL = null;
function setup() {
  if (VIL) return;
  IM = CW.images();
  VG.init([...Object.values(IM).filter(i => i && i.width && i.width <= 64 && i.height <= 64), W3.pigAtlas()]);
  VIL = CW.village(IM); ROOM = CW.room(IM);
  caps = buildCaptions([{ cue: 'vwake', text: "Oh! It's Christmas!", color: '#ffe14d' }, { cue: 'vmmm', text: 'Mmm. Perfect.', color: '#ffe14d' }]);
}
// ------------------------------------------------------------------ camera, projection helpers
const smooth = k => k * k * (3 - 2 * k);
function spline(keys, t) {                                    // Catmull-Rom through [time, {pos, yaw, pitch, fov}]
  if (t <= keys[0][0]) return keys[0][1]; const n = keys.length; if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0; while (t > keys[i + 1][0]) i++;
  const k = (t - keys[i][0]) / (keys[i + 1][0] - keys[i][0]), P = j => keys[Math.max(0, Math.min(n - 1, j))][1], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
  const cr = (p0, p1, p2, p3) => { const m1 = i === 0 ? 0 : (p2 - p0) * .5, m2 = i + 2 >= n ? 0 : (p3 - p1) * .5, k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * p1 + (k3 - 2 * k2 + k) * m1 + (-2 * k3 + 3 * k2) * p2 + (k3 - k2) * m2; };
  return { pos: [0, 1, 2].map(q => cr(a.pos[q], b.pos[q], c.pos[q], d.pos[q])), yaw: cr(a.yaw, b.yaw, c.yaw, d.yaw), pitch: cr(a.pitch, b.pitch, c.pitch, d.pitch), fov: cr(a.fov, b.fov, c.fov, d.fov) };
}
const CAM = (pos, pitch = 0, yaw = 0, fov = 56) => ({ pos, pitch, yaw, fov });
function unproject(sx, sy, z) {
  let x = VG.cam.pos[0], y = VG.cam.pos[1];
  for (let i = 0; i < 4; i++) { const p = VG.proj(x, y, z), px = VG.proj(x + .1, y, z), py = VG.proj(x, y + .1, z), a = (px[0] - p[0]) / .1, b = (py[0] - p[0]) / .1, c = (px[1] - p[1]) / .1, d = (py[1] - p[1]) / .1, ex = sx - p[0], ey = sy - p[1], det = a * d - b * c; x += (d * ex - b * ey) / det; y += (-c * ex + a * ey) / det; }
  return [x, y];
}
function visible(world, p) {                                  // is a world point hidden behind a solid block?
  const c = VG.cam.pos, dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2], len = Math.hypot(dx, dy, dz);
  for (let s = .6; s < len - 1.1; s += .5) { const k = s / len; if (world.w.opaque(Math.floor(c[0] + dx * k), Math.floor(c[1] + dy * k), Math.floor(c[2] + dz * k))) return false; }
  return true;
}
function glowDot(x, y, r, rgb, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
function glows(world, t, gain = 1) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  world.lights.forEach(([x, y, z, str, rad, col], i) => {
    if (str < .5 || rad < 3.3) return; const p = VG.proj(x, y, z); if (p[2] < 1 || p[0] < -200 || p[0] > W + 200 || p[1] < -200 || p[1] > H + 200 || !visible(world, [x, y, z])) return;
    const c = col ? col.map(v => Math.round(v * 255)).join(',') : '255,170,70', fl = 1 + .08 * Math.sin(t * (7 + i % 5) + i * 2.1);
    glowDot(p[0], p[1], Math.min(230, 620 / p[2]) * fl, c, Math.min(.34, .22 * str) * gain);
  });
  ctx.restore();
}
function fairy(world, t) {
  ctx.save();
  const COL = ['255,90,80', '255,205,80', '110,235,140', '120,170,255', '255,245,220'];
  world.strings.forEach(([a, b, sag], n) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), N = Math.round(len / .55); let prev = null;
    for (let i = 0; i <= N; i++) {
      const k = i / N, w = [lerp(a[0], b[0], k), lerp(a[1], b[1], k) - sag * 4 * k * (1 - k), lerp(a[2], b[2], k)], p = VG.proj(w[0], w[1], w[2]);
      if (p[2] < .8 || !visible(world, w)) { prev = null; continue; }
      if (prev) { ctx.strokeStyle = 'rgba(30,45,30,.85)'; ctx.lineWidth = Math.max(1.5, 14 / p[2]); ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); }
      prev = p;
      const r = Math.max(2.5, Math.min(15, 62 / p[2])), c = COL[(i + n * 2) % COL.length], tw = .7 + .3 * Math.sin(t * 3.2 + i * 1.7 + n);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(p[0], p[1] + r, r * 3.6, c, .5 * tw); ctx.restore();
      ctx.fillStyle = 'rgb(' + c + ')'; ctx.fillRect(p[0] - r * .55, p[1] + r * .3, r * 1.1, r * 1.45);
    }
  });
  ctx.restore();
}
// dawn sky; k = 0 first light ... 1 sunrise
function dawnSky(t, k, sunX = 330) {
  const mix = (a, b) => 'rgb(' + a.map((v, i) => Math.round(lerp(v, b[i], k))).join(',') + ')';
  const g = ctx.createLinearGradient(0, 0, 0, H * .62);
  g.addColorStop(0, mix([9, 14, 48], [52, 92, 178])); g.addColorStop(.38, mix([34, 42, 108], [122, 150, 224])); g.addColorStop(.66, mix([104, 76, 150], [240, 168, 178])); g.addColorStop(.86, mix([228, 134, 120], [255, 196, 130])); g.addColorStop(1, mix([255, 188, 130], [255, 232, 176]));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(17); for (let i = 0; i < 150; i++) { const x = r() * W, y = r() * H * .34, s = 2 + Math.floor(r() * 3) * 2, tw = .55 + .45 * Math.sin(t * (1.5 + r() * 3) + r() * 7); ctx.fillStyle = 'rgba(255,255,255,' + tw * .9 * (1 - k) + ')'; ctx.fillRect(x, y, s, s); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(sunX, H * .47 - k * 190, 620, '255,170,90', .34 + .3 * k); glowDot(sunX, H * .47 - k * 190, 190, '255,225,150', .5 + .3 * k); ctx.restore();
  ctx.fillStyle = 'rgba(238,240,216,' + (1 - .55 * k) + ')'; ctx.fillRect(850, 130, 92, 92);
  // long thin clouds lit from below
  const rc = rng(51); for (let i = 0; i < 9; i++) { const y = 260 + rc() * 560, w = 160 + rc() * 380, x = ((rc() * 1500 + t * (6 + rc() * 9)) % (W + 600)) - 420; ctx.fillStyle = 'rgba(255,' + Math.round(150 + 70 * k) + ',' + Math.round(160 + 30 * k) + ',' + (.13 + .13 * rc()) + ')'; ctx.fillRect(x, y, w, 16); ctx.fillRect(x + w * .18, y - 16, w * .55, 16); ctx.fillRect(x + w * .3, y + 16, w * .5, 12); }
}
function smoke(list, t) {
  list.forEach(([x, y, z], n) => { for (let i = 0; i < 9; i++) { const a = (t * .26 + i / 9 + n * .37) % 1, p = VG.proj(x + a * 1.3 + Math.sin(a * 7 + n) * .18, y + a * 3.6, z); if (p[2] < 1) continue; const r = (.16 + a * .55) * 1500 / p[2]; if (p[0] < -100 || p[0] > W + 100) continue; glowDot(p[0], p[1], r, '214,206,232', .5 * (1 - a) * Math.min(1, a * 5)); } });
}
function steam(x, y, t, k = 1, sc = 1) {
  if (k <= 0) return;
  for (let i = 0; i < 9; i++) { const a = (t * .55 + i / 9) % 1; glowDot(x + Math.sin(a * 6 + i * 2) * 16 * sc * (1 + a), y - a * 170 * sc, (11 + 30 * a) * sc, '255,255,255', .6 * (1 - a) * Math.min(1, a * 6) * k); }
}
function bloom(a) {
  if (!BL) BL = canvasOf(270, 480);
  const g = BL.getContext('2d'); g.clearRect(0, 0, 270, 480); g.filter = 'brightness(.66) contrast(2.3) blur(3px)'; g.drawImage(ctx.canvas, 0, 0, 270, 480); g.filter = 'none';
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(BL, 0, 0, W, H); ctx.restore();
}
function vignette(a = .5) { const g = ctx.createRadialGradient(540, 960, 520, 540, 960, 1220); g.addColorStop(0, 'rgba(12,8,34,0)'); g.addColorStop(1, 'rgba(12,8,34,' + a + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
// ------------------------------------------------------------------ the figure
const faceW = o => Object.assign({ eyes: 'dot', mouth: 'smile', look: 3 }, o);
function fig(x, z, o) {
  const gy = 1 + (o.lift || 0), p0 = VG.proj(x, gy, z), p1 = VG.proj(x, gy + 1.8, z), s = (p0[1] - p1[1]) / 250;
  if (o.shadow !== false) XM.shadow(x, z, .34, .3);
  const J = whiteStick({ x: p0[0], y: p0[1] - 5 * s, s, dir: o.dir || 1, faceColor: '#111', pose: o.pose || Motion.idle(o.t || 0), face: faceW(o.face) });
  if (o.hat !== false) XM.hat(J, s, o.dir || 1);
  return { J, s, p0 };
}
const P = (t, o) => Object.assign(Motion.idle(t), o);
const holdMug = (t, pose) => Object.assign({}, pose, { armF: [28 + 2 * Math.sin(t * 2), 72] });
function walkTo(u, t, a, b, t0, t1) {                          // from [x,z] a to b between t0 and t1
  const m = Motion.travel(u, t0, t1, .22), x = lerp(a[0], b[0], m.p), z = lerp(a[1], b[1], m.p), d = Math.hypot(b[0] - a[0], b[1] - a[1]), cyc = 1.8 * (L.thigh + L.shin) / 250 * 1.8;
  return { x, z, amt: m.amt, pose: Motion.move(t, d * m.p / cyc, m.amt), dir: b[0] >= a[0] ? 1 : -1 };
}
// ------------------------------------------------------------------ models
const mugParts = fill => {
  const P2 = (tex, x0, y0, z0, x1, y1, z1) => CW.part(IM, tex, x0 / 16, y0 / 16, z0 / 16, x1 / 16, y1 / 16, z1 / 16);
  return [P2('white_concrete', -2.5, 0, -2.5, 2.5, 6, 2.5), P2('red_concrete', -2.6, 1.6, -2.6, 2.6, 3.2, 2.6), P2('white_concrete', 2.5, 4, -.6, 4.2, 5, .6), P2('white_concrete', 3.4, 1.6, -.6, 4.2, 4, .6), P2('white_concrete', 2.5, 1.2, -.6, 4.2, 2.2, .6), P2(fill ? 'brown_concrete' : 'black_concrete', -2, 6, -2, 2, 6.2, 2)];
};
const drawMug = (x, y, z, fill) => VG.draw(VG.parts(mugParts(fill), { x, y, z, scale: .8, light: 1.3, tint: [1, .93, .86] }));
const beginFg = () => VG.begin(VG.cam, undefined, [30, 80]);
function mugInHand(J, z, fill = true) { const [x, y] = unproject(J.armF[2][0] + 6, J.armF[2][1] + 14, z); beginFg(); drawMug(x, y - .1, z - .06, fill); VG.blit(); }
function blanket(front) {
  const B2 = (tex, x0, y0, z0, x1, y1, z1) => CW.part(IM, tex, x0, y0, z0, x1, y1, z1);
  const parts = front ? [B2('red_wool', -6.98, 1.56, 4.6, -5.42, 1.88, 4.9), B2('red_wool', -6.98, 1.18, 4.52, -5.42, 1.66, 4.64), B2('white_wool', -7.13, 1.58, 4.54, -6.94, 1.93, 4.9), B2('spruce_planks', -7.98, 1.16, 4.5, -5.42, 1.42, 4.66)]
    : [B2('red_wool', -6.98, 1.56, 4.9, -5.42, 1.88, 5.72), B2('white_wool', -7.13, 1.58, 4.9, -6.94, 1.93, 5.74)];
  return VG.parts(parts, { light: 1.1, tint: [.9, .76, .74] });
}
const pigParts = (hop, swing) => [...W3.pig({ swing }), ...W3.shift(W3.santaHat(0, 16, 0, 7), 0, hop, 10)];
function drawPig(x, y, z, yaw, swing, sc = .62) { VG.draw(VG.parts(pigParts(0, swing), { x, y, z, yaw, scale: sc, tint: [1.12, 1.04, 1.06] })); }
function doorParts(open) {                                     // the front door swings into the room (hinge at x = 4)
  const a = open * 1.9, parts = [];
  return VG.parts([CW.part(IM, 'spruce_door_bottom', 0, 0, -.1, 1, 1, .05), CW.part(IM, 'spruce_door_top', 0, 1, -.1, 1, 2, .05), CW.part(IM, 'spruce_planks', 0, 2, -.1, 1, 2.95, .05), CW.part(IM, 'gold_block', .8, .9, -.17, .9, 1.02, -.1)], { x: 4, y: 1, z: 6.95, yaw: a, light: 1.2, tint: [.9, .78, .68] });
}
// ------------------------------------------------------------------ outdoor shot
function village(t, cam, k, objs) {
  dawnSky(t, k);
  VG.begin(cam, undefined, [44, 104]); VG.draw(VIL.mesh, 'village');
  const P2 = (parts, o) => VG.draw(VG.parts(parts, Object.assign({ light: 1.1, tint: [1.02, .9, .9] }, o)));
  const wave = Math.sin(t * 7) * .12;
  P2(W3.villager(), { x: -3, y: 1 + Math.abs(wave) * .5, z: 26.5, yaw: Math.PI - .25 + wave * .5 }); P2(W3.villager(), { x: 2.6, y: 1, z: 27.2, yaw: Math.PI + .3 });
  P2(W3.snowGolem({ arm: .7 + Math.sin(t * 5) * .5 }), { x: -4.2, y: 1, z: 16.5, yaw: Math.PI * .9, scale: 1.05 });
  drawPig(4.8, 1, 16.5, Math.PI * 1.25, 0, .9);
  if (objs) objs();
  VG.blit();
  smoke(VIL.smoke, t);
  glows(VIL, t, 1 - .35 * k);
  fairy(VIL, t);
}
function flyOver(t) {
  const cam = spline([[0, CAM([5.5, 27, -19], -.47, -.11, 62)], [2.6, CAM([1.2, 17.5, -8], -.38, -.035, 61)], [4.9, CAM([-6.0, 8.4, -2.0], -.17, -.05, 58)], [7.0, CAM([-9.0, 3.0, 3.9], -.035, 0, 55)]], t);
  village(t, cam, .12 + .1 * prog(t, 0, 7));
  XM.snow(t, .85);
}
// ------------------------------------------------------------------ indoor shots
function roomBase(t, cam, objs) {
  dawnSky(t, .3, 560);
  VG.begin(cam, undefined, [34, 80]); VG.draw(ROOM.mesh, 'room'); if (objs) objs(); VG.blit();
  // snow falling outside, only inside the window openings
  ctx.save(); ctx.beginPath();
  for (const x0 of [-7, 0]) { const q = [[x0, 3, 7.5], [x0 + 2, 3, 7.5], [x0 + 2, 5, 7.5], [x0, 5, 7.5]].map(p => VG.proj(...p)); q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); }
  ctx.clip(); const r = rng(23); ctx.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 420; i++) { const x = r() * W, y0 = r() * H, v = 60 + r() * 90, s = 3 + r() * 5; ctx.fillRect(x + Math.sin(t + i) * 12, (y0 + t * v) % H, s, s); } ctx.restore();
}
function fire(t) {
  const a = VG.proj(7.02, 1.08, 6.3), b = VG.proj(7.98, 1.08, 6.3), w = b[0] - a[0], frame = Math.floor(t * 14) % 32;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(IMG.fire_0, 0, frame * 16, 16, 16, a[0], a[1] - w * 1.25, w, w * 1.25);
  ctx.drawImage(IMG.fire_0, 0, ((frame + 13) % 32) * 16, 16, 16, a[0] + w * .15, a[1] - w * .9, w * .7, w * .9);
  ctx.globalCompositeOperation = 'lighter'; glowDot((a[0] + b[0]) / 2, a[1] - w * .4, w * 2.3, '255,130,40', .36 + .07 * Math.sin(t * 17) + .05 * Math.sin(t * 29));
  const r = rng(61); for (let i = 0; i < 16; i++) { const q = (t * (.5 + r()) + r()) % 1; ctx.fillStyle = 'rgba(255,190,80,' + (1 - q) + ')'; ctx.fillRect(a[0] + r() * w + Math.sin(q * 9 + i) * 12, a[1] - q * w * 2.2, 5, 5); }
  ctx.restore();
}
function zzz(x, y, t) { for (let i = 0; i < 3; i++) { const a = (t * .5 + i / 3) % 1; mcText('Z', x + a * 90 + Math.sin(a * 6) * 14, y - a * 190, { k: 3 + a * 5, color: '#cfe4ff', outline: true, alpha: (1 - a) * Math.min(1, a * 4) }); } }
function restHat(x, y, s) {                                  // the santa hat, lying over the post
  const r = 28 * s; ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = 6 * s; ctx.strokeStyle = '#111';
  ctx.fillStyle = '#d7262b'; ctx.beginPath(); ctx.moveTo(x - r, y - r * .35); ctx.quadraticCurveTo(x - r * .2, y - r * 2.1, x + r * .75, y - r * 1.25); ctx.quadraticCurveTo(x + r * 1.5, y - r * .5, x + r * 1.45, y + r * .25); ctx.quadraticCurveTo(x + r * .95, y - r * .55, x + r, y - r * .35); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.rect(x - r * 1.12, y - r * .42, r * 2.24, r * .55); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x + r * 1.45, y + r * .42, r * .32, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
}
function bedroom(t) {
  const u = t - C.s2.start;
  const cam = spline([[0, CAM([-6.55, 3.45, -1.5], -.085, -.03, 52)], [2.6, CAM([-6.8, 3.1, -.35], -.075, -.015, 52)], [5.0, CAM([-6.55, 3.15, -.75], -.07, 0, 52)], [7.5, CAM([-5.6, 3.1, -1.1], -.07, .02, 52)]], u);
  const inBed = u < 5.25;
  roomBase(t, cam, () => { VG.draw(blanket(false)); if (!inBed) VG.draw(blanket(true)); });
  glows(ROOM, t, .8); fairy(ROOM, t);
  const hipW = [-6.62, 1.74, 4.95], hip = VG.proj(...hipW), s = (VG.proj(hipW[0], 1, hipW[2])[1] - VG.proj(hipW[0], 2.8, hipW[2])[1]) / 250;
  const up = smooth(prog(u, 2.2, 3.1));                        // lying -> sitting
  const talk = XM.talk(t, 'vwake'), bedHat = VG.proj(-5.72, 1.9, 4.66);
  if (inBed) {
    const stretch = smooth(prog(u, 3.0, 3.6)) * (1 - smooth(prog(u, 4.2, 4.7)));
    let pose = P(t, { lean: 2 - 4 * stretch, armF: Motion.mix(Motion.mix([-7, 3], [12, 14], up), [118, 38], stretch), armB: Motion.mix(Motion.mix([-5, 2], [-10, 12], up), [-118, -38], stretch), legF: [6, -4], legB: [-2, -2] });
    let face = { eyes: 'flat', mouth: 'flat', look: 0 };
    if (u > 1.55) face = { eyes: u < 2.2 ? 'dot' : 'flat', mouth: 'o', look: 2 };
    if (u > 3.0 && u < 4.3) face = { eyes: 'flat', mouth: 'open', look: 1 };
    if (u >= 4.3) { face = { eyes: 'wide', mouth: talk || 'big', look: 8 }; pose = Object.assign(pose, { lean: 6, armF: [70 + Math.sin(t * 9) * 5, 60] }); }
    const hy = hip[1] + (up - 1) * 0;
    ctx.save(); ctx.translate(hip[0], hy); ctx.rotate(-Math.PI / 2 * (1 - up)); ctx.translate(-hip[0], -hy);
    whiteStick({ x: hip[0], y: hy + (L.thigh + L.shin) * s, s, dir: 1, faceColor: '#111', pose, face: faceW(face) });
    ctx.restore();
    beginFg(); VG.draw(blanket(true)); VG.blit();
    restHat(bedHat[0], bedHat[1], s);
    if (u < 1.5) { const h = VG.proj(-7.45, 2.35, 4.95); zzz(h[0], h[1], t); }
    if (u > 1.25 && u < 2.6) XM.tag('DING  DONG', 430, '#ffd23f', prog(u, 1.25, 1.45) * (1 - prog(u, 2.3, 2.6)), 8);
  } else {                                                     // hop out of bed, put on the hat, off to the kitchen
    const hop = prog(u, 5.25, 5.85), k = smooth(hop);
    const x = lerp(-6.62, -6.1, k), z = lerp(4.95, 3.75, k), lift = lerp(.72, 0, k) + Math.sin(hop * Math.PI) * .28;
    const hatK = smooth(prog(u, 6.1, 6.55));
    const go = walkTo(u, t, [-6.1, 3.75], [-3.3, 4.2], 6.65, 7.9);
    let pose = hop < 1 ? Motion.mix !== 0 && P(t, { legF: [lerp(70, 8, k), lerp(-75, -4, k)], legB: [lerp(62, -6, k), lerp(-70, -4, k)], armF: [60, 50], armB: [-60, -40] }) : go.pose;
    if (hop >= 1 && u < 6.65) pose = P(t, { armF: [Math.sin(prog(u, 5.95, 6.55) * Math.PI) * 158 + 8, 30] });
    const m = fig(u < 6.65 ? x : go.x, u < 6.65 ? z : go.z, { t, lift: hop < 1 ? lift : 0, pose, face: { eyes: 'happy', mouth: talk || 'smile', look: 4 }, hat: hatK >= 1, shadow: hop > .8 });
    if (hatK <= 0) restHat(bedHat[0], bedHat[1], s);
    else if (hatK < 1) XM.hat({ hd: [lerp(bedHat[0], m.J.hd[0], hatK), lerp(bedHat[1], m.J.hd[1], hatK) - Math.sin(hatK * Math.PI) * 130] }, m.s, 1);
  }
}
function kitchen(t) {
  const u = t - C.s3.start;
  const cam = spline([[0, CAM([.35, 3.05, -.9], -.085, .02, 52)], [3.0, CAM([1.3, 3.0, .1], -.1, .0, 51)], [6.2, CAM([1.65, 2.95, .45], -.1, -.005, 49)], [10.0, CAM([1.2, 3.0, -.3], -.085, 0, 52)]], u);
  const brew = prog(u, 5.0, 6.9), mugThere = u < 7.05, mugPos = [2.22, 2.05, 6.28];
  roomBase(t, cam, () => {
    VG.draw(doorParts(0));
    // crank of the grinder
    const a = u > 2.9 && u < 4.6 ? (u - 2.9) * 11 : .8;
    VG.draw(VG.parts([CW.part(IM, 'iron_block', -.03, 0, -.03, .03, .22, .03)], { x: 1.41, y: 2.5, z: 6.38 }));
    VG.draw(VG.parts([CW.part(IM, 'iron_block', 0, .2, -.025, .24, .25, .025), CW.part(IM, 'redstone_block', .2, .2, -.05, .3, .34, .05)], { x: 1.41, y: 2.5, z: 6.38, yaw: a }));
    if (mugThere) drawMug(mugPos[0], mugPos[1], mugPos[2], u > 6.0);
    if (brew > 0 && brew < 1) VG.draw(VG.parts([CW.part(IM, 'brown_concrete', -.022, 0, -.022, .022, .5, .022)], { x: 2.22, y: 2.07, z: 6.29, light: 1.2 }));
  });
  glows(ROOM, t, .8); fairy(ROOM, t);
  const w = walkTo(u, t, [-1.9, 5.0], [.5, 5.55], 0, 1.45), near = smooth(prog(u, 4.55, 5.0));
  const x = u < 1.45 ? w.x : lerp(lerp(.5, .98, smooth(prog(u, 2.75, 3.0))), 1.38, near) - .5 * smooth(prog(u, 7.6, 8.0)), z = u < 1.45 ? w.z : 5.55;
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 5 };
  if (u >= 1.45 && u < 2.9) { const k = prog(u, 1.45, 1.8); pose = XM.mix(pose, P(t, { armF: [112 + Math.sin(u * 14) * 4, 24], lean: 7 }), k); face = { eyes: 'dot', mouth: 'o', look: 7 }; }
  if (u >= 2.9 && u < 4.55) { pose = P(t, { armF: [88 + Math.cos(u * 11) * 16, 40 + Math.sin(u * 11) * 22], lean: 8, armB: [20, 40] }); face = { eyes: 'flat', mouth: 'smile', look: 7 }; }
  if (u >= 4.55 && u < 5.0) pose = XM.walk(u, t, 0, .66, 4.55, 5.0).pose;
  if (u >= 5.0 && u < 6.9) { const press = prog(u, 5.0, 5.35) * (1 - prog(u, 5.45, 5.75)); pose = P(t, { armF: Motion.mix([14, 14], [112, 16], press), lean: 2 + 6 * press }); face = { eyes: u > 5.8 ? 'happy' : 'dot', mouth: 'smile', look: 8 }; }
  if (u >= 6.9 && u < 7.5) { const reach = Math.sin(prog(u, 6.9, 7.3) * Math.PI / 2); pose = P(t, { armF: Motion.mix([14, 14], [80, 30], reach), lean: 6 * reach }); }
  if (u >= 7.5) { const sip = smooth(prog(u, 7.7, 8.15)) * (1 - smooth(prog(u, 8.75, 9.15))); pose = P(t, { armF: Motion.mix([28, 72], [48, 112], sip), lean: 1 - 3 * sip }); face = { eyes: sip > .5 || u > 8.6 ? 'happy' : 'dot', mouth: sip > .6 ? 'o' : (XM.talk(t, 'vmmm') || 'smile'), look: 3 }; if (u > 9.1) face.mouth = 'big'; }
  const m = fig(x, z, { t, pose, face, dir: 1 });
  // coffee beans pouring into the grinder
  if (u > 1.7 && u < 2.85) { const hand = m.J.armF[2], mouth = [hand[0] + 82, hand[1] + 6], bot = VG.proj(1.41, 2.52, 6.38); for (let i = 0; i < 26; i++) { const q = ((u - 1.7) * 2.6 + i / 26) % 1; ctx.fillStyle = i % 2 ? '#4a2a14' : '#6b3f20'; ctx.fillRect(lerp(mouth[0], bot[0], q) + Math.sin(i * 7) * 8 * q - 7, lerp(mouth[1], bot[1], q * q), 14, 11); }
    ctx.save(); ctx.translate(hand[0] + 34, hand[1] - 26); ctx.rotate(.95); ctx.scale(.85, .85); ctx.lineWidth = 6; ctx.strokeStyle = '#111'; ctx.lineJoin = 'round';
    ctx.fillStyle = '#c99a5e'; ctx.beginPath(); ctx.moveTo(-42, -56); ctx.lineTo(42, -56); ctx.lineTo(50, 52); ctx.lineTo(-50, 52); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a97c46'; ctx.fillRect(-42, -56, 84, 20); ctx.strokeRect(-42, -56, 84, 20); ctx.fillStyle = '#f4e6cf'; ctx.fillRect(-34, -18, 68, 44); ctx.fillStyle = '#4a2a14'; ctx.beginPath(); ctx.ellipse(0, 4, 12, 17, .5, 0, 7); ctx.fill(); ctx.strokeStyle = '#f4e6cf'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(6, -9); ctx.quadraticCurveTo(-6, 4, -4, 18); ctx.stroke(); ctx.restore(); }
  if (u > 3.0 && u < 4.5) { const p = VG.proj(1.41, 2.75, 6.38); XM.burst(p[0], p[1], ((u - 3.0) * 1.7) % 1, 9, 70, 90, ['#6b3f20', '#4a2a14'], 11); }
  const mp = VG.proj(mugPos[0], mugPos[1] + .42, mugPos[2]);
  if (mugThere && u > 5.9) steam(mp[0], mp[1], t, prog(u, 5.9, 6.5), mp[2] ? 5.6 / mp[2] : 1);
  if (!mugThere) { mugInHand(m.J, z); const [hx, hy] = [m.J.armF[2][0] + 8, m.J.armF[2][1] - 34]; steam(hx, hy, t, 1, .75); }
  if (u > 8.3) for (let i = 0; i < 5; i++) { const a = ((u - 8.3) * .8 + i / 5) % 1; mcText('♥', m.J.hd[0] + Math.sin(i * 4 + u) * 70 - 20, m.J.hd[1] - 80 - a * 180, { k: 4 + i % 3, color: '#ff6b7d', outline: true, alpha: (1 - a) * prog(u, 8.3, 8.6) }); }
}
function living(t) {
  const u = t - C.s4.start;
  const cam = spline([[0, CAM([6.5, 3.1, -1.9], -.085, .03, 53)], [2.2, CAM([7.4, 2.9, -1.15], -.1, .0, 51)], [3.7, CAM([7.2, 2.9, -1.3], -.09, -.01, 53)], [4.5, CAM([5.6, 2.95, -1.0], -.07, -.03, 52)], [5.5, CAM([4.55, 2.75, 3.3], -.02, -.005, 58)]], u);
  const open = smooth(prog(u, 4.35, 4.95)), px = 7.95, pz = 3.9, wig = u > 1.6 && u < 2.55 ? Math.sin(u * 42) * .09 * prog(u, 1.6, 2.5) : 0, pop = prog(u, 2.55, 3.0), rise = ease.outBack(prog(u, 2.65, 3.15));
  const out = smooth(prog(u, 3.55, 4.5));                      // the pig hops out of the box
  const pigX = lerp(px, 7.35, out), pigY = 1 + lerp(-.55, .25, rise) * (1 - out) + Math.sin(out * Math.PI) * .75, pigZ = lerp(pz, 3.5, out);
  roomBase(t, cam, () => {
    VG.draw(doorParts(open));
    const box = [CW.part(IM, 'red_wool', -.34, 0, -.34, .34, .5, .34), CW.part(IM, 'gold_block', -.07, 0, -.355, .07, .51, -.34), CW.part(IM, 'gold_block', -.355, 0, -.07, .355, .51, .07)];
    VG.draw(VG.parts(box, { x: px + wig, y: 1, z: pz, light: 1.25 }));
    const lid = [CW.part(IM, 'red_wool', -.38, 0, -.38, .38, .13, .38), CW.part(IM, 'gold_block', -.08, .13, -.39, .08, .16, .39), CW.part(IM, 'gold_block', -.18, .16, -.09, .18, .3, .09)];
    const lk = ease.out(pop); VG.draw(VG.parts(lid, { x: px + wig + lk * .95, y: 1.5 + Math.sin(lk * Math.PI) * 1.1 - lk * .5, z: pz + .1, yaw: lk * 2.6, light: 1.25 }));
    if (u > 2.62) drawPig(pigX, pigY, pigZ, lerp(Math.PI * 1.12, Math.PI * 1.7, out), u > 3.5 ? Math.sin(u * 14) * .6 : 0, .55);
  });
  glows(ROOM, t, .9); fairy(ROOM, t);
  fire(t);
  const w = walkTo(u, t, [4.9, 4.6], [6.55, 4.5], 0, 1.35), w2 = walkTo(u, t, [6.55, 4.5], [4.55, 6.3], 4.0, 5.35);
  const x = u < 4.0 ? w.x : w2.x, z = u < 4.0 ? w.z : w2.z, dir = u < 4.0 ? 1 : -1;
  let pose = holdMug(t, u < 4.0 ? w.pose : w2.pose), face = { eyes: 'happy', mouth: 'smile', look: 5 };
  if (u > 1.7 && u < 2.6) face = { eyes: 'dot', mouth: 'o', look: 9 };
  if (u >= 2.6 && u < 3.3) { face = { eyes: 'wide', mouth: 'open', look: 9 }; pose = Object.assign({}, pose, { lean: -8, armB: [-70, -40] }); }
  if (u >= 3.3) face = { eyes: 'happy', mouth: 'big', look: 6 };
  const m = fig(x, z, { t, pose, face, dir });
  mugInHand(m.J, z - .02);
  steam(m.J.armF[2][0] + 8 * dir, m.J.armF[2][1] - 34, t, 1, .65);
  if (u > 2.55 && u < 3.3) { const q = VG.proj(px, 1.8, pz); XM.burst(q[0], q[1], prog(u, 2.55, 3.3), 26, 250, 320, ['#ffd23f', '#ff6b7d', '#7CFF6B', '#8ec5ff'], 22); }
  if (u > 2.95 && u < 3.7) { const q = VG.proj(pigX - .2, pigY + 1.15, pigZ); XM.bubble(q[0], q[1], 'OINK!', Math.min(1, ease.outBack(prog(u, 2.95, 3.15)))); }
  if (open > 0) { const q = VG.proj(4.5, 2.6, 7.6); ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(q[0], q[1], 420 + 900 * prog(u, 4.9, 5.5), '255,236,205', .5 * open); ctx.restore(); }
}
// ------------------------------------------------------------------ outside again: the finale
function finale(t) {
  const u = t - C.s5.start;
  const cam = spline([[0, CAM([-8.5, 2.75, 3.0], -.02, .045, 58)], [2.2, CAM([-6.6, 2.95, 2.1], -.035, .04, 57)], [4.6, CAM([-1.9, 3.7, 1.1], -.075, .0, 56)], [8.6, CAM([.2, 5.8, -1.3], -.11, -.004, 56)], [15.5, CAM([.4, 6.1, -3.3], -.1, -.01, 56)]], u);
  const w = walkTo(u, t, [-7.55, 8.4], [-.9, 8.4], .7, 4.6), pg = walkTo(u, t, [-8.3, 8.6], [.55, 8.0], 1.5, 5.7);
  village(t, cam, .35 + .65 * smooth(prog(u, 0, 13)), () => { if (u > 1.2) drawPig(pg.x, 1 + Math.abs(Math.sin(pg.x * 5)) * .08 * pg.amt, pg.z, Math.PI / 2 + (u > 5.6 ? 1.2 : 0), Math.sin(pg.x * 7) * .7 * pg.amt, .62); });
  let pose = holdMug(t, w.pose), face = { eyes: 'happy', mouth: 'smile', look: 4 };
  if (u > 4.8 && u < 5.8) face = { eyes: 'wide', mouth: 'o', look: Math.sin(u * 4) * 6 };
  const cheer = smooth(prog(u, 5.9, 6.3));
  if (u >= 5.9) { pose = Object.assign({}, pose, { armF: Motion.mix(pose.armF, [132 + Math.sin(t * 4) * 6, 24], cheer), armB: Motion.mix(pose.armB, [-140 - Math.sin(t * 8) * 16, -24], cheer) }); face = { eyes: 'happy', mouth: XM.talk(t, 'vmerry') || 'big', look: 2 }; }
  const m = fig(w.x, w.z, { t, pose, face });
  if (u > .6) { mugInHand(m.J, w.z - .02); steam(m.J.armF[2][0] + 6, m.J.armF[2][1] - 26, t, 1 - cheer * .5, .5); }
  fireworks(u);
  XM.snow(t, .9);
  // the greeting
  const big = (word, y, k, col, t0) => { const n = word.length, wpx = mcWidth(word, k); let cx = 540 - wpx / 2; for (let i = 0; i < n; i++) { const ch = word[i], cw = mcWidth(ch, k), q = ease.outBack(prog(u, t0 + i * .07, t0 + i * .07 + .35)); if (q > 0) { ctx.save(); ctx.translate(cx + cw / 2, y + Math.sin(t * 3 + i * .6) * 6); ctx.scale(q, q); mcText(ch, 4, 9, { k, color: '#7a1020', outline: true }); mcText(ch, 0, 0, { k, color: col, outline: true }); ctx.restore(); } cx += cw + k; } };
  if (u > 6.3) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(540, 390, 520, '255,190,90', .28 * prog(u, 6.3, 7)); ctx.restore(); }
  big('MERRY', 300, 17, '#ffffff', 6.2); big('CHRISTMAS', 470, 11, '#ffd23f', 6.55);
  if (u > 9.4) mcText('from XX_animations', 540, 590, { k: 4.6, color: '#ffffff', outline: true, alpha: prog(u, 9.4, 9.9) });
  if (u > 11.6) followButton(t, C.s5.start + 11.6, 1742, 'FOLLOW FOR MORE!');
}
function fireworks(u) {
  const list = [[5.2, 250, 640, '255,90,90'], [6.0, 820, 560, '120,190,255'], [7.1, 540, 760, '255,215,90'], [8.4, 190, 500, '150,255,150'], [9.3, 880, 720, '255,130,220'], [10.4, 420, 620, '255,215,90'], [11.5, 760, 470, '255,90,90'], [12.6, 260, 700, '120,190,255'], [13.6, 640, 560, '255,240,220']];
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  list.forEach(([t0, x, y, c], n) => {
    const rise = prog(u, t0 - .7, t0);
    if (rise > 0 && rise < 1) for (let i = 0; i < 7; i++) { const k = ease.out(Math.max(0, rise - i * .035)); ctx.fillStyle = 'rgba(' + c + ',' + (1 - i / 7) + ')'; ctx.fillRect(x + Math.sin(n) * 30 * (1 - k), lerp(1150, y, k), 8, 14); }
    const a = u - t0; if (a < 0 || a > 1.7) return;
    const r = rng(400 + n), fade = 1 - prog(a, .8, 1.7);
    glowDot(x, y, 330 * (1 - prog(a, 0, .9)), c, .55 * (1 - prog(a, 0, .7)));
    for (let i = 0; i < 90; i++) { const ang = r() * 6.283, v = (i % 3 === 0 ? 150 : 300) * (.75 + r() * .35), d = v * (1 - Math.exp(-a * 2.6)) / 1.2, px = x + Math.cos(ang) * d, py = y + Math.sin(ang) * d + 90 * a * a, sz = 9 * fade * (i % 4 === 0 ? 1.4 : 1); if (sz < 1) continue; ctx.fillStyle = 'rgba(' + c + ',' + fade + ')'; ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz); ctx.fillStyle = 'rgba(' + c + ',' + fade * .35 + ')'; ctx.fillRect(px - Math.cos(ang) * 22 - sz / 3, py - Math.sin(ang) * 22 - sz / 3, sz * .66, sz * .66); }
  });
  ctx.restore();
}
function draw(t) {
  setup();
  const outdoors = t < C.s2.start || t >= C.s5.start;
  if (t < C.s2.start) flyOver(t); else if (t < C.s3.start) bedroom(t); else if (t < C.s4.start) kitchen(t); else if (t < C.s5.start) living(t); else finale(t);
  bloom(outdoors ? .2 : t >= C.s4.start ? .15 : .24);
  vignette(outdoors ? .34 : .5);
  if (t < 4.6) { const a = (.35 + .65 * prog(t, 0, .5)) * (1 - prog(t, 3.9, 4.6)); if (a > 0) { mcText('DECEMBER 25TH', 540, 300, { k: 8, color: '#ffd23f', outline: true, alpha: a }); mcText('a snowy morning...', 540, 400, { k: 5.4, color: '#ffffff', outline: true, alpha: a * prog(t, 1.0, 1.6) }); } }
  for (const c of [C.s2.start, C.s3.start, C.s4.start, C.s5.start]) XM.flash(t, c, c === C.s2.start || c === C.s5.start ? .28 : .14);
  drawCaptions(caps, t, { y: 1750, size: 76, maxW: 940 });
  if (t < 0.5) { ctx.fillStyle = 'rgba(0,0,10,' + (1 - prog(t, 0, .5)) * .45 + ')'; ctx.fillRect(0, 0, W, H); }
  XM.mark();
}
