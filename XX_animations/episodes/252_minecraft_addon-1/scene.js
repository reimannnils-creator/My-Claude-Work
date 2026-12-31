// Episode 252: "I'm coding a Minecraft add-on - you decide what goes in". Part 1: the snowy little fir.
// The fir in this video has the same cubes, sizes and textures as the real add-on (addon/gen.py), the code is the real block file.
const C = TL.cues;
let IM = null, VIL = null, ROOM = null, caps = null, BL = null, SCREEN = null, QM = null;
function setup() {
  if (VIL) return;
  IM = CW.images();
  SCREEN = paint16(g => { g.fillStyle = '#141a2c'; g.fillRect(0, 0, 16, 16); const COL = ['#82aaff', '#c3e88d', '#f78c6c', '#c8ccd8']; const r = rng(9); for (let y = 1; y < 15; y += 2) { let x = 1 + (y % 4 ? 1 : 0); for (let i = 0; i < 3 && x < 14; i++) { const w = 2 + Math.floor(r() * 5); g.fillStyle = COL[Math.floor(r() * 4)]; g.fillRect(x, y, Math.min(w, 15 - x), 1); x += w + 1; } } });
  QM = paint16(g => { g.fillStyle = '#f7b52a'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#8a5a10'; [[0, 0, 16, 1], [0, 15, 16, 1], [0, 0, 1, 16], [15, 0, 1, 16], [2, 2, 1, 1], [13, 2, 1, 1], [2, 13, 1, 1], [13, 13, 1, 1]].forEach(a => g.fillRect(...a));
    for (const [c, o] of [['#7a4a08', 1], ['#ffffff', 0]]) { g.fillStyle = c; [[5, 3, 6, 2], [4, 4, 2, 2], [10, 4, 2, 4], [8, 7, 3, 2], [7, 8, 2, 3], [7, 12, 2, 2]].forEach(([x, y, w, h]) => g.fillRect(x + o, y + o, w, h)); } });
  VG.init([...Object.values(IM).filter(i => i && i.width && i.width <= 64 && i.height <= 64), IMG.fir_needles, IMG.fir_log, IMG.fir_snow, SCREEN, QM, W3.pigAtlas()]);
  VIL = CW.village(IM); ROOM = CW.room(IM);
  caps = buildCaptions([{ cue: 'vfirst', text: 'First up: the tiny snowy firs!', color: '#ffe14d' }, { cue: 'vplace', text: 'Save... and place!', color: '#ffe14d' }, { cue: 'vnext', text: 'So what goes in next? Write it in the comments!', color: '#ffe14d' }]);
}
// ------------------------------------------------------------------ camera and sky
const smooth = k => k * k * (3 - 2 * k);
const CAM = (pos, pitch = 0, yaw = 0, fov = 56) => ({ pos, pitch, yaw, fov });
function camPath(keys, t) {                                  // smooth moves through [time, cam]
  if (t <= keys[0][0]) return keys[0][1]; const n = keys.length; if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0; while (t > keys[i + 1][0]) i++;
  const k = smooth((t - keys[i][0]) / (keys[i + 1][0] - keys[i][0])), a = keys[i][1], b = keys[i + 1][1];
  return { pos: a.pos.map((v, q) => lerp(v, b.pos[q], k)), yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), fov: lerp(a.fov, b.fov, k) };
}
function glowDot(x, y, r, rgb, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
function dawnSky(t, k, sunX = 330) {
  const mix = (a, b) => 'rgb(' + a.map((v, i) => Math.round(lerp(v, b[i], k))).join(',') + ')';
  const g = ctx.createLinearGradient(0, 0, 0, H * .62);
  g.addColorStop(0, mix([9, 14, 48], [52, 92, 178])); g.addColorStop(.38, mix([34, 42, 108], [122, 150, 224])); g.addColorStop(.66, mix([104, 76, 150], [240, 168, 178])); g.addColorStop(.86, mix([228, 134, 120], [255, 196, 130])); g.addColorStop(1, mix([255, 188, 130], [255, 232, 176]));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(17); for (let i = 0; i < 120; i++) { const x = r() * W, y = r() * H * .3, s = 2 + Math.floor(r() * 3) * 2, tw = .55 + .45 * Math.sin(t * (1.5 + r() * 3) + r() * 7); ctx.fillStyle = 'rgba(255,255,255,' + tw * .9 * (1 - k) + ')'; ctx.fillRect(x, y, s, s); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(sunX, H * .4 - k * 120, 620, '255,170,90', .3 + .25 * k); ctx.restore();
}
function glows(world, gain = 1) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  world.lights.forEach(([x, y, z, str, rad, col], i) => {
    if (str < .5 || rad < 3.3) return; const p = VG.proj(x, y, z); if (p[2] < 2 || p[0] < -200 || p[0] > W + 200) return;
    const c = col ? col.map(v => Math.round(v * 255)).join(',') : '255,170,70';
    glowDot(p[0], p[1], Math.min(200, 520 / p[2]), c, Math.min(.26, .18 * str) * gain);
  });
  ctx.restore();
}
function bloom(a) {
  if (!BL) BL = canvasOf(270, 480);
  const g = BL.getContext('2d'); g.clearRect(0, 0, 270, 480); g.filter = 'brightness(.66) contrast(2.3) blur(3px)'; g.drawImage(ctx.canvas, 0, 0, 270, 480); g.filter = 'none';
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(BL, 0, 0, W, H); ctx.restore();
}
function vignette(a = .5) { const g = ctx.createRadialGradient(540, 960, 520, 540, 960, 1220); g.addColorStop(0, 'rgba(12,8,34,0)'); g.addColorStop(1, 'rgba(12,8,34,' + a + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
// ------------------------------------------------------------------ the add-on model (same numbers as addon/gen.py)
const CUBES = (() => {
  const l = [['fir_log', -2, 0, -2, 4, 3, 4]];
  [[3, 8, 7], [8, 6, 5], [12, 5, 4], [16, 3, 2]].forEach(([y, r, q], i) => { const h = i === 0 ? 5 : 3; l.push(['fir_needles', -r, y, -r, 2 * r, h, 2 * r], ['fir_snow', -q, y + h, -q, 2 * q, 1, 2 * q]); });
  l.push(['fir_needles', -1, 20, -1, 2, 2, 2], ['fir_snow', -1, 22, -1, 2, 1, 2]);
  return l;
})();
function firPart([tex, x, y, z, w, h, d], dy = 0) {
  const img = IMG[tex], f = (a, b) => ({ img, r: [0, 0, a, b] });
  return { x0: x, y0: y + dy, z0: z, w, h, d, faceTex: { front: f(w, h), back: f(w, h), right: f(d, h), left: f(d, h), top: f(w, d) } };
}
const firParts = (lift = () => 0) => CUBES.map((c, i) => { const dy = lift(i); return dy === null ? null : firPart(c, dy); }).filter(Boolean);
function drawFir(x, z, sc = 1, yaw = .5, lift, y = 1) { VG.draw(VG.parts(firParts(lift), { x, y, z, yaw, scale: sc, light: 1.16, tint: [1.02, .97, .97] })); }
const cubeParts = img => [{ x0: -8, y0: -8, z0: -8, w: 16, h: 16, d: 16, faceTex: W3.full(img) }];
// ------------------------------------------------------------------ the figure
const faceW = o => Object.assign({ eyes: 'dot', mouth: 'smile', look: 3 }, o);
function fig(x, z, o) {
  const gy = 1 + (o.lift || 0), p0 = VG.proj(x, gy, z), p1 = VG.proj(x, gy + 1.8, z), s = (p0[1] - p1[1]) / 250;
  if (o.shadow !== false) XM.shadow(x, z, .34, .3);
  const J = whiteStick({ x: p0[0], y: p0[1] - 5 * s, s, dir: o.dir || 1, faceColor: '#111', pose: o.pose || Motion.idle(o.t || 0), face: faceW(o.face) });
  XM.hat(J, s, o.dir || 1);
  return { J, s, p0 };
}
const P = (t, o) => Object.assign(Motion.idle(t), o);
function walkTo(u, t, a, b, t0, t1) {
  const m = Motion.travel(u, t0, t1, .22), x = lerp(a[0], b[0], m.p), z = lerp(a[1], b[1], m.p), d = Math.hypot(b[0] - a[0], b[1] - a[1]), cyc = 1.8 * (L.thigh + L.shin) / 250 * 1.8;
  return { x, z, amt: m.amt, pose: Motion.move(t, d * m.p / cyc, m.amt), dir: b[0] >= a[0] ? 1 : -1 };
}
// a check mark (the pixel font has none)
function tick(x, y, sc, a) { ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'square'; ctx.lineJoin = 'miter'; for (const [c, w] of [['#0d3a12', 30], ['#7CFF6B', 15]]) { ctx.strokeStyle = c; ctx.lineWidth = w * sc; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18 * sc, y + 18 * sc); ctx.lineTo(x + 52 * sc, y - 24 * sc); ctx.stroke(); } ctx.restore(); }
// big Minecraft title word that pops in letter by letter
function big(t, t0, word, y, k, col, shade = '#14204a') {
  const n = word.length; let cx = 540 - mcWidth(word, k) / 2;
  for (let i = 0; i < n; i++) { const ch = word[i], cw = mcWidth(ch, k), q = ease.outBack(prog(t, t0 + i * .025, t0 + i * .025 + .25)); if (q > 0) { ctx.save(); ctx.translate(cx + cw / 2, y + Math.sin(t * 3 + i * .5) * 4); ctx.scale(q, q); mcText(ch, 5, 10, { k, color: shade, outline: true }); mcText(ch, 0, 0, { k, color: col, outline: true }); ctx.restore(); } cx += cw; }
}
// ------------------------------------------------------------------ outdoor stage in the snowy village
const SPOT = [.15, 3.4];                                      // where the hero fir stands (on the path)
function village(t, cam, k, objs) {
  dawnSky(t, k);
  VG.begin(cam, undefined, [44, 104]); VG.draw(VIL.mesh, 'village');
  const P2 = (parts, o) => VG.draw(VG.parts(parts, Object.assign({ light: 1.1, tint: [1.02, .9, .9] }, o)));
  P2(W3.villager(), { x: -3, y: 1, z: 26.5, yaw: Math.PI - .25 + Math.sin(t * 6) * .06 }); P2(W3.snowGolem({ arm: .7 + Math.sin(t * 5) * .5 }), { x: -4.2, y: 1, z: 16.5, yaw: Math.PI * .9, scale: 1.05 });
  if (objs) objs();
  VG.blit();
  glows(VIL, .7);
}
// 1: the hook - the fir builds itself while the title flies in
const dropAt = i => .25 + i * .19;
function hook(t) {
  const cam = camPath([[0, CAM([1.3, 4.7, -3.3], -.17, -.14, 54)], [2.6, CAM([.2, 3.25, -1.55], -.05, .0, 52)], [4.1, CAM([-.15, 3.1, -1.25], -.035, .02, 52)]], t);
  const land = i => { const q = prog(t, dropAt(i) - .3, dropAt(i)); return q <= 0 ? null : (1 - q * q) * 34; };
  const bounce = 1 + .08 * Math.sin(prog(t, 2.45, 2.85) * Math.PI);
  village(t, cam, .2, () => drawFir(SPOT[0] + .35, SPOT[1], 1.12 * bounce, .5 + Math.sin(t * .8) * .25, land));
  const c = VG.proj(SPOT[0] + .35, 1, SPOT[1]); if (t > .3) XM.shadow(SPOT[0] + .35, SPOT[1], .62, .22);
  for (let i = 0; i < CUBES.length; i++) { const a = prog(t, dropAt(i), dropAt(i) + .35); if (a > 0 && a < 1) { const p = VG.proj(SPOT[0] + .35, 1 + CUBES[i][2] / 16 * 1.12, SPOT[1]); XM.burst(p[0], p[1], a, 7, 150, 90, ['#ffffff', '#cfe4ff'], 13); } }
  const cheer = smooth(prog(t, 2.6, 3.0));
  const pose = P(t, { armF: Motion.mix([96 + Math.sin(t * 5) * 6, 10], [140 + Math.sin(t * 9) * 8, 22], cheer), armB: Motion.mix([-7, 14], [-132 - Math.sin(t * 9) * 8, -22], cheer), lean: 4 - 6 * cheer });
  fig(SPOT[0] - .85, SPOT[1] + .1, { t, pose, face: { eyes: t > 2.6 ? 'happy' : 'wide', mouth: XM.talk(t, 'a0') || 'big', look: 7 } });
  if (t > 2.6 && t < 3.6) { const p = VG.proj(SPOT[0] + .35, 2.3, SPOT[1]); sparkles(p[0], p[1], t, 41, 10, 260, '#fff3b0'); }
  XM.snow(t, .85);
  big(t, .05, "I'M CODING A", 240, 9, '#ffffff'); big(t, .55, 'MINECRAFT ADD-ON', 360, 9.6, '#7CFF6B', '#0d3a12');
  big(t, 1.9, 'YOU DECIDE', 530, 13.5, '#ffd23f', '#6a3b00'); big(t, 2.45, 'WHAT GOES IN!', 675, 9.6, '#ffd23f', '#6a3b00');
  void c;
}
// 2: coding at the desk by the fire, the real block file on top
const CODE = [
  '{', '  "minecraft:block": {', '    "description": {', '      "identifier": "xx:snowy_fir"', '    },', '    "components": {',
  '      "minecraft:geometry":', '        "geometry.xx_snowy_fir",', '      "minecraft:destructible_by_mining":', '        { "seconds_to_destroy": 0.4 },',
  '      "minecraft:placement_filter":', '        { "conditions": [', '          { "allowed_faces": ["up"] } ] }', '    }', '  }', '}'];
const CODE_LEN = CODE.join('').length;
function codeLine(line, x, y) {
  const re = /("[^"]*"(?=\s*:))|("[^"]*")|(\d+(?:\.\d+)?)|([^"\d]+)|(")/g; let m;
  while ((m = re.exec(line))) { ctx.fillStyle = m[1] ? '#82aaff' : m[2] ? '#c3e88d' : m[3] ? '#f78c6c' : '#c8ccd8'; ctx.fillText(m[0], x, y); x += ctx.measureText(m[0]).width; }
  return x;
}
function codeWindow(u, t) {
  const k = ease.outBack(prog(u, 0, .35)), x = 45, y = 175 - (1 - k) * 900, w = 990, h = 862;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18; ctx.fillStyle = '#1b1e2b'; roundRect(x, y, w, h, 30); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#272b3d'; roundRect(x, y, w, 86, 30); ctx.fill(); ctx.fillRect(x, y + 56, w, 30);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 46 + i * 44, y + 43, 14, 0, 7); ctx.fill(); });
  ctx.fillStyle = '#e8eaf2'; ctx.font = '600 32px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('BP / blocks / snowy_fir.json', x + 200, y + 44);
  ctx.font = '700 29px "DejaVu Sans Mono", "Liberation Mono", monospace';
  let left = Math.floor(CODE_LEN * prog(u, .25, 4.55)), cur = [x + 96, y + 126];
  CODE.forEach((line, i) => {
    const yy = y + 126 + i * 45.5; ctx.fillStyle = '#59607d'; ctx.textAlign = 'right'; ctx.fillText(String(i + 1), x + 66, yy); ctx.textAlign = 'left';
    if (left <= 0) return; const part = line.slice(0, left); left -= line.length; const end = codeLine(part, x + 96, yy); cur = [end, yy];
  });
  if (Math.floor(t * 4) % 2 || u < 4.55) { ctx.fillStyle = '#ffffff'; ctx.fillRect(cur[0] + 3, cur[1] - 18, 14, 36); }
  ctx.restore();
}
const DESK = [2.62, 3.35];
function deskParts() {
  const B = (tex, x0, y0, z0, x1, y1, z1) => CW.part(IM, tex, x0, y0, z0, x1, y1, z1);
  return [B('stripped_spruce_log', -.62, .62, -.4, .72, .72, .4), B('dark_oak_planks', -.56, 0, -.34, -.46, .62, -.24), B('dark_oak_planks', .56, 0, -.34, .66, .62, -.24), B('dark_oak_planks', -.56, 0, .24, -.46, .62, .34), B('dark_oak_planks', .56, 0, .24, .66, .62, .34),
    B('black_concrete', -.55, .72, -.26, -.12, .76, .2), B('white_concrete', -.52, .76, -.23, -.15, .775, .17)];
}
function monitor() {
  const B = (tex, x0, y0, z0, x1, y1, z1) => CW.part(IM, tex, x0, y0, z0, x1, y1, z1);
  const screen = { x0: -7.4, y0: 6.2, z0: .9, w: 14.8, h: 10.6, d: .2, faceTex: { front: { img: SCREEN, r: [0, 0, 16, 16] } } };
  return [B('black_concrete', -.5, .34, -.06, .5, 1.1, .055), B('iron_block', -.05, .06, -.05, .05, .34, .0), B('iron_block', -.2, 0, -.14, .2, .06, .12), screen];
}
function deskScene(u, t, cam, typing) {
  dawnSky(t, .3, 560);
  VG.begin(cam, undefined, [34, 80]); VG.draw(ROOM.mesh, 'room');
  VG.draw(VG.parts(deskParts(), { x: DESK[0], y: 1, z: DESK[1], light: 1.25, tint: [1, .9, .84] }));
  VG.draw(VG.parts(monitor(), { x: DESK[0] + .34, y: 1.72, z: DESK[1], yaw: Math.PI + .6, light: 1.5 }));
  VG.draw(VG.parts([CW.part(IM, 'red_wool', -.28, .26, -.26, .28, .34, .26), CW.part(IM, 'red_wool', -.28, .34, -.26, -.2, .95, .26), CW.part(IM, 'dark_oak_planks', -.22, 0, -.2, -.14, .26, -.12), CW.part(IM, 'dark_oak_planks', .14, 0, -.2, .22, .26, -.12), CW.part(IM, 'dark_oak_planks', -.22, 0, .12, -.14, .26, .2), CW.part(IM, 'dark_oak_planks', .14, 0, .12, .22, .26, .2)], { x: DESK[0] - 1.16, y: 1, z: DESK[1] + .06, light: 1.25 }));
  VG.blit();
  glows(ROOM, .8);
  const tap = typing ? 1 : 0, a = Math.sin(t * 27) * tap, b = Math.sin(t * 27 + 2.4) * tap;
  const pose = P(t, { lean: 12 + Math.sin(t * 2) * 1.5, legF: [88, -84], legB: [78, -78], armF: [34 + a * 5, 62 + b * 9], armB: [28 + b * 5, 66 + a * 9] });
  return fig(DESK[0] - 1.06, DESK[1], { t, pose, face: { eyes: u > 4.55 ? 'happy' : 'dot', mouth: XM.talk(t, 'vfirst') || (u > 4.55 ? 'big' : 'smile'), look: 7 }, shadow: false });
}
function coding(t) {
  const u = t - C.s2.start;
  const cam = camPath([[0, CAM([2.3, 2.98, -1.75], .018, .0, 50)], [5.4, CAM([2.32, 2.9, -1.3], .016, .0, 49)]], u);
  const m = deskScene(u, t, cam, u < 4.55);
  if (u < 4.55) for (let i = 0; i < 6; i++) { const q = (u * 2.6 + i / 6) % 1, r = rng(i * 13 + Math.floor(u * 2.6 + i / 6)); mcText('{};"[]:'[Math.floor(r() * 7)], m.J.armF[2][0] + (r() - .5) * 180, m.J.armF[2][1] - 40 - q * 190, { k: 4.5, color: ['#82aaff', '#c3e88d', '#f78c6c'][i % 3], outline: true, alpha: (1 - q) * .95 }); }
  codeWindow(u, t);
  if (u > 4.6) { const a = prog(u, 4.6, 4.8); XM.tag('BLOCK FILE  ', 1150, '#7CFF6B', a, 7); tick(540 + mcWidth('BLOCK FILE  ', 7) / 2 + 6, 1150, 1, a); }
}
// 3: the model, cube by cube, in a dark editor view
const snapAt = i => .45 + i * .24;
function model(t) {
  const u = t - C.s3.start;
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1030'); g.addColorStop(.55, '#232a5e'); g.addColorStop(1, '#0d1128'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glowDot(540, 900, 720, '90,120,255', .3); glowDot(540, 1180, 520, '120,255,160', .12); ctx.restore();
  VG.begin(CAM([0, 2.05, -4.45], -.32, 0, 46), undefined, [30, 60]);
  ctx.save(); ctx.lineWidth = 2.5;
  for (let i = -5; i <= 5; i++) for (const [a, b] of [[[i * .5, 0, -1.6], [i * .5, 0, 2.5]], [[-2.5, 0, i * .41 + .45], [2.5, 0, i * .41 + .45]]]) { const p = VG.proj(...a), q = VG.proj(...b); ctx.strokeStyle = 'rgba(150,175,255,.28)'; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
  ctx.restore();
  const n = CUBES.filter((c, i) => u >= snapAt(i)).length;
  const lift = i => { const k = prog(u, snapAt(i) - .2, snapAt(i)); return (1 - k * k) * (8 + i * 1.3); };
  VG.draw(VG.parts(firParts(lift), { x: 0, y: 0, z: 0, yaw: .55 + u * .75, scale: 1.02 + .06 * Math.sin(prog(u, 3.05, 3.45) * Math.PI), light: 1.2 }));
  VG.blit();
  if (u > 3.05 && u < 4.2) { const p = VG.proj(0, .8, 0); sparkles(p[0], p[1], t, 77, 14, 330, '#fff3b0'); }
  big(u, .05, 'THE MODEL', 230, 10.5, '#ffffff');
  big(u, .2, n + (n === 1 ? ' CUBE' : ' CUBES'), 345, 8, '#7CFF6B', '#0d3a12');
  [['fir_needles', 'NEEDLES'], ['fir_log', 'BARK'], ['fir_snow', 'SNOW']].forEach(([tex, name], i) => {
    const q = ease.outBack(prog(u, 1.3 + i * .35, 1.65 + i * .35)); if (q <= 0) return; const x = 240 + i * 300, y = 1545;
    ctx.save(); ctx.translate(x, y); ctx.scale(q, q); ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#05070f'; ctx.fillRect(-108, -108, 216, 216); ctx.fillStyle = '#4b568f'; ctx.fillRect(-102, -102, 204, 204); ctx.drawImage(IMG[tex], -92, -92, 184, 184); mcText(name, 0, 152, { k: 4.6, color: '#ffffff', outline: true }); ctx.restore();
  });
  XM.tag('textures: 16 x 16 pixels', 1345, '#cfe4ff', prog(u, 2.4, 2.7), 4.8);
}
// 4: save, then place it in the snow
const FOREST = [[SPOT[0] + .35, SPOT[1], 1.12, .5, 2.05], [-1.9, 5.4, 1.0, .1, 2.65], [1.95, 5.0, 1.2, .9, 2.9], [-.75, 7.6, 1.05, .3, 3.15], [1.0, 8.6, .95, 1.2, 3.4]];
function forest(u, only = 99) {
  FOREST.slice(0, only).forEach(([x, z, sc, yaw, at]) => { if (u >= at) drawFir(x, z, sc * Math.max(.05, ease.outBack(prog(u, at, at + .32))), yaw); });
}
function forestFx(u) {
  FOREST.forEach(([x, z, sc, , at]) => { if (u >= at) XM.shadow(x, z, .55 * sc, .2); const a = prog(u, at, at + .55); if (a > 0 && a < 1) { const p = VG.proj(x, 1.3, z); XM.burst(p[0], p[1], a, 22, 900 / p[2], 800 / p[2], ['#ffffff', '#cfe4ff', '#7CFF6B'], Math.max(9, 70 / p[2])); } });
}
function keycap(x, y, w, label, down) {
  ctx.save(); ctx.translate(x, y + down * 16); ctx.fillStyle = '#0d0f1a'; roundRect(-w / 2 - 6, -86, w + 12, 190 - down * 16, 30); ctx.fill(); ctx.fillStyle = down > .5 ? '#c9d2f2' : '#eef1ff'; roundRect(-w / 2, -80, w, 150, 26); ctx.fill();
  ctx.fillStyle = '#1b1e2b'; ctx.font = '800 70px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, -4); ctx.restore();
}
function recipe(u, t) {
  const k = ease.outBack(prog(u, 3.75, 4.15)); if (k <= 0) return;
  ctx.save(); ctx.translate(540, 430 - (1 - k) * 800);
  ctx.fillStyle = '#000'; ctx.fillRect(-486, -176, 972, 352); ctx.fillStyle = '#c6c6c6'; ctx.fillRect(-478, -168, 956, 336); ctx.fillStyle = '#ffffff'; ctx.fillRect(-478, -168, 956, 10); ctx.fillRect(-478, -168, 10, 336); ctx.fillStyle = '#555555'; ctx.fillRect(-478, 158, 956, 10); ctx.fillRect(468, -168, 10, 336);
  mcText('NEW RECIPE', 0, -112, { k: 6, color: '#3f3f3f', shadow: false });
  const slot = (x, img, q) => { ctx.fillStyle = '#373737'; ctx.fillRect(x - 92, -54, 184, 184); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 84, -46, 176, 176); ctx.fillStyle = '#8b8b8b'; ctx.fillRect(x - 84, -46, 168, 168); const s = 140 * ease.outBack(clamp(q)); if (s > 0) { ctx.imageSmoothingEnabled = false; ctx.drawImage(img, x - s / 2, 38 - s / 2, s, s); } };
  slot(-340, IMG.spruce_sapling, prog(u, 4.05, 4.3)); mcText('+', -190, 40, { k: 10, color: '#3f3f3f', shadow: false }); slot(-40, IMG.snowball, prog(u, 4.25, 4.5));
  ctx.fillStyle = '#6b6b6b'; ctx.fillRect(100, 22, 86, 32); ctx.beginPath(); ctx.moveTo(186, -2); ctx.lineTo(236, 38); ctx.lineTo(186, 78); ctx.closePath(); ctx.fill();
  slot(340, IMG.fir_icon, prog(u, 4.55, 4.8));
  ctx.restore();
  if (u > 4.6) { ctx.save(); ctx.translate(540, 430); sparkles(340, 40, t, 9, 8, 130, '#fff3b0'); ctx.restore(); }
}
function place(t) {
  const u = t - C.s4.start;
  if (u < 1.15) {
    const cam = camPath([[0, CAM([2.3, 2.9, -1.35], -.008, .0, 49)], [1.15, CAM([2.32, 2.85, -1.1], -.01, .0, 48)]], u);
    deskScene(5, t, cam, u > .25 && u < .6);
    const press = u > .45 ? 1 : 0;
    keycap(350, 420, 280, 'CTRL', u > .35 ? 1 : 0); mcText('+', 560, 420, { k: 11, color: '#ffffff', outline: true }); keycap(730, 420, 200, 'S', press);
    if (u > .7) { const q = ease.outBack(prog(u, .7, .95)); ctx.save(); ctx.translate(540, 700); ctx.scale(q, q); mcText('SAVED', -50, 0, { k: 12, color: '#7CFF6B', outline: true }); tick(mcWidth('SAVED', 12) / 2 + 20, 0, 1.6, 1); ctx.restore(); }
    return;
  }
  const cam = camPath([[1.15, CAM([-.15, 3.1, -1.25], -.05, .02, 52)], [2.4, CAM([-.1, 3.1, -1.25], -.05, .02, 52)], [3.7, CAM([0, 3.9, -2.6], -.13, .0, 55)], [5.8, CAM([0, 4.1, -3.0], -.135, .0, 56)]], u);
  village(t, cam, .28 + .06 * prog(u, 1, 5.8), () => forest(u));
  forestFx(u);
  const w = walkTo(u, t, [-2.1, 3.5], [SPOT[0] - .55, 3.45], 1.15, 1.85);
  const holding = u < 2.05, step = smooth(prog(u, 2.2, 2.55)), x = lerp(w.x, -1.15, step);
  let pose = holding ? Object.assign({}, w.pose, { armF: [48, 62], armB: [30, 70] }) : w.pose, face = { eyes: 'happy', mouth: XM.talk(t, 'vplace') || 'smile', look: 6 };
  if (u >= 1.85 && u < 2.35) { const q = Math.sin(prog(u, 1.85, 2.35) * Math.PI); pose = P(t, { lean: 24 * q, armF: [48 + 20 * q, 62 - 40 * q], armB: [-10, 14], legF: [8 + 24 * q, -40 * q], legB: [-8, -20 * q] }); }
  const cheer = smooth(prog(u, 3.55, 3.95));
  if (u >= 2.35) { pose = P(t, { armF: Motion.mix([10, 14], [138 + Math.sin(t * 9) * 8, 22], cheer), armB: Motion.mix([-9, 14], [-134 - Math.sin(t * 9) * 8, -22], cheer) }); face = { eyes: 'happy', mouth: 'big', look: 5 }; }
  const m = fig(x, 3.45, { t, pose, face });
  if (holding) { const hx = m.J.armF[2][0] + 52 * m.s, hy = m.J.armF[2][1]; ctx.save(); ctx.imageSmoothingEnabled = false; const s = 118 * m.s; ctx.drawImage(IMG.fir_icon, hx - s / 2, hy - s * .72, s, s); ctx.restore(); }
  XM.snow(t, .85);
  recipe(u, t);
  XM.flash(t, C.s4.start + 1.15, .14);
}
// 5: what goes in next?
function outro(t) {
  const u = t - C.s5.start;
  const cam = camPath([[0, CAM([0, 4.1, -3.0], -.135, .0, 56)], [1.4, CAM([-.1, 3.2, -1.45], -.02, .0, 54)], [6.0, CAM([0, 3.15, -1.2], -.015, .0, 52)]], u);
  const q = ease.outBack(prog(u, .5, .95));
  village(t, cam, .34, () => {
    forest(9);
    if (q > 0) VG.draw(VG.parts(cubeParts(QM), { x: .12, y: 3.62 + Math.sin(t * 2.4) * .08, z: 3.3, yaw: .6 + t * 1.3, scale: .72 * q, light: 1.35 }));
  });
  forestFx(9);
  if (q > 0) { const p = VG.proj(.12, 3.62, 3.3); sparkles(p[0], p[1], t, 23, 9, 220, '#fff3b0'); }
  const point = smooth(prog(u, 1.6, 2.0)), wave = smooth(prog(u, 4.7, 5.1));
  let pose = P(t, { armF: [118 + Math.sin(t * 4) * 5, 22], armB: [-112 - Math.sin(t * 4) * 5, -20], lean: 0 });                 // shrug: what next?
  pose = XM.mix(pose, P(t, { armF: [86 + Math.sin(t * 8) * 5, 6], armB: [-8, 18], lean: 6 }), point);                            // points to the comments
  pose = XM.mix(pose, P(t, { armF: [146 + Math.sin(t * 11) * 14, 24 + Math.sin(t * 11) * 18], armB: [-8, 14] }), wave);
  fig(-.78, 3.35, { t, pose, face: { eyes: 'happy', mouth: XM.talk(t, 'vnext') || 'big', look: u < 1.6 ? 0 : 7 } });
  XM.snow(t, .9);
  big(u, .1, 'PART 2:  ???', 250, 11.5, '#ffffff'); big(u, .9, 'YOU DECIDE!', 385, 11, '#ffd23f', '#6a3b00');
  if (u > 2.1 && u < 4.9) { const b = Math.abs(Math.sin(t * 5)) * 36, a = prog(u, 2.1, 2.35); ctx.save(); ctx.globalAlpha = a; ctx.translate(825 + b, 1175); ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#111'; ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(80, -34); ctx.lineTo(80, -78); ctx.lineTo(178, 0); ctx.lineTo(80, 78); ctx.lineTo(80, 34); ctx.lineTo(0, 34); ctx.closePath(); ctx.stroke(); ctx.fill(); mcText('COMMENT', 60, 138, { k: 5, color: '#ffffff', outline: true }); ctx.restore(); }
  if (u > 4.2) followButton(t, C.s5.start + 4.2, 1710, 'FOLLOW FOR PART 2!');
}
function draw(t) {
  setup();
  if (t < C.s2.start) hook(t); else if (t < C.s3.start) coding(t); else if (t < C.s4.start) model(t); else if (t < C.s5.start) place(t); else outro(t);
  const inside = (t >= C.s2.start && t < C.s3.start) || (t >= C.s4.start && t < C.s4.start + 1.15), dark = t >= C.s3.start && t < C.s4.start;
  bloom(inside ? .1 : dark ? .08 : .15);
  vignette(inside ? .42 : .34);
  for (const c of [C.s2.start, C.s3.start, C.s4.start, C.s5.start]) XM.flash(t, c, .14);
  drawCaptions(caps, t, { y: t >= C.s5.start ? 1525 : 1700, size: 76, maxW: 900 });
  XM.mark();
}
