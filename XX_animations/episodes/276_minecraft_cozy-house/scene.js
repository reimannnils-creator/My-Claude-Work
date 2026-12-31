// Episode 276: two viewers asked for a cozy house (@TaniiTanhi, @LaviniaArdelean-i2x). It is built block by block, open to the front like a doll's house.
const E = TL.events, C = TL.cues;
let W0 = null, caps = null;
const VO = { a0: 'You asked for the coziest house!', c1: 'Tanii writes: please add me, and build the coziest house! And Lavinia wants a cool house too. Okay, one house for both!', f1: 'Brrr, still cold in here. Fire on!', g1: 'Tanii, Lavinia, welcome home! One bed for you, one bed for you, and... wait. Where do I sleep?', z0: 'Who moves in next? Write your name in the comments!' };
const smooth = k => k * k * (3 - 2 * k);
const said = (t, id) => clamp((t - C[id].speech[0]) / (C[id].speech[1] - C[id].speech[0]));
const at = (t, id, a, b) => { const f = said(t, id); return smooth(prog(f, a, a + .05)) * (1 - smooth(prog(f, b - .05, b))); };
const P = (t, o) => XM.pose(t, o);
const bob = t => Math.sin(t * 7) * 7;
const cheer = t => P(t, { armF: [112 + Math.sin(t * 11) * 14, 24], armB: [-112 - Math.sin(t * 11) * 14, -24] });
// ------------------------------------------------------------------ the house: [texture, x, y, z (centre), w, h, d], in building order
const Q = [];
const add = (img, x, y, z, w = 1, h = 1, d = 1) => Q.push({ img, x, y, z, w, h, d });
const cube = (img, x, y, z) => add(img, x, y + .5, z);
for (let z = 8; z <= 11; z++) for (let x = -3; x <= 3; x++) add('spruce_planks', x, 1.05, z, 1, .1, 1);
for (let y = 1; y <= 3; y++) { for (let x = -3; x <= 3; x++) cube(Math.abs(x) === 3 ? 'spruce_log' : 'stripped_spruce_log', x, y, 11); for (const z of [10, 9, 8]) for (const x of [-3, 3]) cube(z === 8 ? 'spruce_log' : 'spruce_planks', x, y, z); }
for (const [x, y] of [[-1, 1], [1, 1], [-1, 2], [0, 2], [1, 2], [0, 3], [0, 4], [0, 5], [0, 6]]) cube('bricks', x, y, 10);
const NW = Q.length;
for (let k = 0; k <= 3; k++) { for (let x = -3 + k; x <= 3 - k; x++) if (x || k > 9) cube('spruce_planks', x, 4 + k, 11); for (const s of [-1, 1]) for (let z = 11; z >= 8; z--) { cube('dark_oak_planks', s * (4 - k), 3.6 + k, z); add('snow', s * (4 - k), 4.7 + k, z, 1.02, .2, 1.02); } }
for (let z = 11; z >= 8; z--) { cube('dark_oak_planks', 0, 7.6, z); add('snow', 0, 8.7, z, 1.02, .2, 1.02); }
const NR = Q.length;
for (const s of [-1, 1]) { add('spruce_planks', s * 2, 1.25, 9.1, .92, .3, 1.7); add(s < 0 ? 'red_wool' : 'lapis_block', s * 2, 1.5, 8.95, .92, .22, 1.35); add('white_wool', s * 2, 1.55, 9.75, .8, .24, .38); cube('bookshelf', s * 2, 2.05, 10.25); }
add('green_wool', 0, 1.13, 8.75, 1.9, .07, 1.3); add('white_wool', 0, 1.14, 8.75, 1.9, .07, .25);
add('green_wool', 0, 3.5, 9.44, .8, .8, .12); add('stripped_spruce_log', 0, 3.5, 9.4, .34, .34, .14); add('red_wool', 0, 3.12, 9.34, .3, .2, .14);
add('glowstone', -1.45, 3.9, 8.6, .34, .4, .34); add('glowstone', 1.45, 3.9, 8.6, .34, .4, .34);
const NI = Q.length;
const when = i => i < NW ? lerp(E.b0, E.b1, i / NW) : i < NR ? lerp(E.b1, E.b2, (i - NW) / (NR - NW)) : lerp(E.b2, E.b3, (i - NR) / (NI - NR));
Q.forEach((b, i) => b.t = when(i));
const FIRE = [0, 1.5, 9.6];
function houseMesh(t) {
  const m = new VG.Mesh(), warm = smooth(prog(t, E.fire, E.fire + .7)), fl = 1 + .05 * Math.sin(t * 13) + .03 * Math.sin(t * 29);
  for (const b of Q) {
    if (t < b.t) continue; const k = prog(t, b.t, b.t + .22), s = lerp(.35, 1, ease.outBack(k)), y = b.y + (1 - ease.out(k)) * 1.6;
    const dist = Math.hypot(b.x - FIRE[0], (b.y - FIRE[1]) * .8, b.z - FIRE[2]), g = b.img === 'glowstone', roof = b.img === 'dark_oak_planks' || b.img === 'snow', q = roof ? 0 : warm * clamp(1.25 - dist / 6.5) * fl;
    const base = b.img === 'snow' ? [.95, 1.0, 1.2] : [.62, .68, .9], hot = [1.55, 1.12, .72], tint = g ? (warm > 0 ? [1.5, 1.35, 1.0] : [.7, .7, .75]) : base.map((c, i) => lerp(c, hot[i], q));
    m.v.push(...VG.parts([{ x0: -8 * b.w, y0: -8 * b.h, z0: -8 * b.d, w: 16 * b.w, h: 16 * b.h, d: 16 * b.d, img: IMG[b.img], region: [0, 0, 16 * Math.min(1, b.w), 16 * Math.min(1, b.h)] }], { x: b.x, y, z: b.z, scale: s, tint }).v);
  }
  return m;
}
function setup() {
  if (W0) return;
  W0 = XM.build({ path: false, tree: [-9, 20], forest: 110, trees: [[-7, 14, 7], [7, 15, 8], [9, 11, 6], [-10, 10, 6]], lanterns: [[-5, 7], [5, 7]] });
  caps = buildCaptions(Object.entries(VO).map(([cue, text]) => ({ cue, text })));
}
const CAM = (pos, pitch, fov = 56) => ({ pos, yaw: 0, pitch, fov });
const camPath = (keys, u) => { let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++; const [t0, a] = keys[i], [t1, b] = keys[i + 1], k = ease.inOut(prog(u, t0, t1)); return CAM(a.pos.map((v, j) => lerp(v, b.pos[j], k)), lerp(a.pitch, b.pitch, k), lerp(a.fov, b.fov, k)); };
function fire(t) {                                              // pixel flames in the fireplace plus the warm glow
  if (t < E.fire) return; const a = ease.outBack(prog(t, E.fire, E.fire + .4)), p = VG.proj(0, 1.1, 9.55), q = VG.proj(0, 2.1, 9.55), h = (p[1] - q[1]) * a, u = h / 9;
  for (let i = -4; i <= 4; i++) { const n = 3 + 5 * (1 - Math.abs(i) / 4.6) + 1.6 * Math.sin(t * (9 + i) + i * 2.1); for (let j = 0; j < n; j++) { ctx.fillStyle = j > n - 1.6 ? '#ff7a1a' : j > n * .5 ? '#ffb52e' : '#fff0a0'; ctx.fillRect(Math.round(p[0] + i * u - u / 2), Math.round(p[1] - (j + 1) * u), Math.ceil(u) + 1, Math.ceil(u) + 1); } }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; XM.glow(p[0], p[1] - h * .5, 560 + 25 * Math.sin(t * 11), 'rgba(255,150,50,A)', .42 * Math.min(1, a)); ctx.restore();
}
function smoke(t) { if (t < E.fire + .3) return; for (let i = 0; i < 7; i++) { const u = ((t * .35 + i / 7) % 1), p = VG.proj(.1 + u * .9, 9 + u * 3.2, 10); if (p[2] <= 0) continue; ctx.fillStyle = 'rgba(225,225,240,' + .5 * (1 - u) * prog(t, E.fire + .3, E.fire + 1) + ')'; const s = 26 + 50 * u; ctx.fillRect(p[0] - s / 2, p[1] - s / 2, s, s); } }
const sit = t => P(t, { legF: [82, -70], legB: [70, -66], armF: [30, 40], armB: [-20, 30], lean: -4 });
function guest(t, side, name, col, t0) {                         // walks in from the side, hops onto the bed and sits
  if (t < t0) return null; const u = prog(t, t0, t0 + 1.0), hop = prog(t, t0 + 1.0, t0 + 1.35), x = side * lerp(4.6, 2, ease.out(u)), z = lerp(7.2, 8.35, smooth(u));
  let pose = u < 1 ? XM.walk(t - t0, t, 0, 2.6, 0, 1.0).pose : hop < 1 ? cheer(t) : sit(t), lift = .1 + (hop > 0 ? .5 * smooth(hop) + .45 * Math.sin(hop * Math.PI) : 0);
  if (hop >= 1) { const w = Math.sin(t * 10 + side); pose = Object.assign({}, pose, { armF: [128 + 18 * w, 20] }); lift = .32; }
  const m = XM.man(x, z, { t: t + side, pose, face: { eyes: 'happy', mouth: 'big', look: -side * 5 }, lift, size: .8, dir: -side, shadow: false, color: col });
  return { name, x: m.J.hd[0], y: m.J.hd[1] - 78 * m.s };
}
function draw(t) {
  setup();
  const c1e = C.c1.speech[1];
  const cam = camPath([[0, CAM([0, 3.3, -1.6], -.03)], [E.b0 - .3, CAM([0, 3.4, -2.2], -.03)], [E.b1, CAM([0, 4.6, -4.4], -.045)], [E.b3, CAM([0, 4.6, -4.4], -.045)], [E.fire, CAM([0, 3.5, -1.2], -.05)], [E.fire + 1.3, CAM([0, 3.6, -1.6], -.05)], [E.sleep, CAM([0, 3.5, -1.0], -.05)], [C.z0.start, CAM([0, 4.3, -3.6], -.05)], [TL.total, CAM([0, 4.4, -4.1], -.05)]], t);
  XM.world3(W0, t, cam, () => { const m = houseMesh(t); if (m.v.length) VG.draw(m); });
  XM.lightGlows(W0, t); if (t > E.b2) fire(t); smoke(t);
  const g1 = guest(t, -1, '@TaniiTanhi', '#fff', E.g0), g2 = guest(t, 1, '@LaviniaArdelean', '#fff', E.g0 + .35);
  // -------------------------------------------------------- the builder
  let x = -.1, z = 5.2, pose = P(t, { armF: [24 + bob(t), 34], armB: [-14, 22] }), face = { eyes: 'happy', mouth: 'smile', look: 0 }, lift = 0, dir = 1;
  if (t < C.a0.end) { pose = cheer(t); lift = Math.abs(Math.sin(t * 8)) * .14; face.mouth = 'big'; }
  pose = XM.mix(pose, P(t, { armF: [112 + bob(t), 10], armB: [-16, 26], lean: -4 }), at(t, 'c1', 0, .74));
  if (t >= E.b0 && t < E.b3) { const w = Math.sin(t * 19), side = Math.sin(t * 3.2); x = lerp(-.1, -2.0, smooth(prog(t, E.b0, E.b0 + .5))); pose = P(t, { armF: [95 + 45 * w, 12], armB: [60 - 45 * w, 12], lean: 7 + 5 * w }); face = { eyes: 'flat', mouth: 'open', look: 8 * side }; lift = Math.abs(w) * .05; }
  if (t >= E.b3) {                                               // inside
    const u = prog(t, E.b3, E.b3 + .55); x = lerp(-2.0, .85, smooth(u)); z = lerp(5.2, 8.0, smooth(u)); lift = .1; dir = t < E.g0 ? -1 : 1;
    if (u < 1) pose = XM.walk(t - E.b3, t, 0, 2, 0, .55).pose;
    else { const sh = Math.sin(t * 60) * 3; pose = P(t, { armF: [38 + sh, 118], armB: [-38 - sh, -118], lean: 4 }); x += Math.sin(t * 55) * .012; face = { eyes: 'flat', mouth: 'frown', look: -6 }; }
    if (t >= E.fire - .35) { const k = prog(t, E.fire - .35, E.fire - .1); pose = XM.mix(pose, P(t, { armF: [96, 4], armB: [-30, 24], lean: 9 }), k); face = { eyes: 'happy', mouth: 'big', look: -8 }; }
    if (t >= E.fire + .55) pose = cheer(t);
  }
  if (t >= E.g0) {
    pose = P(t, { armF: [100, 20], armB: [-100, -20] }); face = { eyes: 'happy', mouth: 'big', look: 0 };
    if (t >= E.bed1) { dir = -1; pose = P(t, { armF: [92, 2], armB: [-20, 24], lean: 4 }); face.look = -9; }
    if (t >= E.bed2) { dir = 1; face.look = 9; }
    if (t >= E.wait) { dir = 1; const h = Math.sin(t * 9) * 5; pose = P(t, { armF: [58, 96], armB: [-58, -96], lean: -6 + h * .3 }); face = { eyes: 'wide', mouth: 'o', look: 10 * Math.sin(t * 7) }; }
  }
  if (t >= C.z0.start) { x = -.1; z = 6.3; lift = 0; const sh = Math.sin(t * 60) * 3, k = smooth(prog(said(t, 'z0'), .32, .42)); pose = XM.mix(P(t, { armF: [38 + sh, 118], armB: [-38 - sh, -118], lean: 4 }), P(t, { armF: [112 + bob(t), 10], armB: [-38 - sh, -118], lean: -3 }), k); face = { eyes: k > .5 ? 'happy' : 'flat', mouth: 'big', look: 0 }; x += Math.sin(t * 55) * .01; }
  for (const id of ['a0', 'c1', 'f1', 'g1', 'z0']) face.mouth = XM.talk(t, id) || face.mouth;
  const me = XM.man(x, z, { t, pose, face, lift, dir, size: z > 7 ? .86 : 1, shadow: z < 7 });
  for (const b of Q) { const a = (t - b.t - .16) / .3; if (a >= 0 && a < 1 && (b.x + b.z) % 2 === 0) { const p = VG.proj(b.x, b.y, b.z - .5); XM.burst(p[0], p[1], a, 4, 50, 50, ['#e9d3a8', '#ffffff', '#b08a55'], 16); } }
  XM.snow(t, t > E.b3 && t < C.z0.start ? .3 : .85);
  // -------------------------------------------------------- texts
  for (const [i, g] of [g1, g2].entries()) if (g) { const k = 4.4, w = g.name.length * 6 * k; mcText(g.name, clamp(g.x, w / 2 + 16, W - w / 2 - 16), g.y - (i ? 0 : 0), { k, color: '#ffe14d', outline: true }); }
  if (t < C.a0.end) { const k = ease.outBack(prog(t, .02, .32)); ctx.save(); ctx.translate(540, 420); ctx.scale(k, k); mcText('YOU ASKED FOR THE', 0, -60, { k: 7.5, color: '#ffffff', outline: true }); mcText('COZIEST HOUSE!', 0, 60, { k: 10, color: '#ffd23f', outline: true }); ctx.restore(); }
  const f = said(t, 'c1');
  if (t >= C.c1.start && f < .46) XM.card(t - C.c1.start, '@TaniiTanhi', 'Pls add me and build a coziest house', '#8e44ad', 330);
  if (f >= .46 && t < E.b0 + .15) XM.card(t - (C.c1.speech[0] + (c1e - C.c1.speech[0]) * .46), '@LaviniaArdelean-i2x', 'Pls add me in a cool house', '#27ae60', 330);
  if (t >= E.b0 + .15 && t < E.b3 + .3) { const n = Q.filter(b => t >= b.t).length; mcText(n + ' BLOCKS', 540, 250, { k: 9, color: n >= Q.length ? '#7CFF6B' : '#ffd23f', outline: true, alpha: 1 - prog(t, E.b3 + .1, E.b3 + .3) }); }
  if (t >= E.fire && t < E.fire + 1.5) XM.tag('SO COZY!', 330, '#ffb52e', 1 - prog(t, E.fire + 1.2, E.fire + 1.5), 11);
  if (t >= E.wait && t < C.z0.start) { const k = ease.outBack(prog(t, E.sleep, E.sleep + .25)); ctx.save(); ctx.translate(540, 330); ctx.scale(k, k); ctx.fillStyle = 'rgba(16,0,16,.85)'; roundRect(-440, -70, 880, 140, 22); ctx.fill(); mcText('2 BEDS. 3 PEOPLE.', 0, 0, { k: 7.5, color: '#ff8a7a', outline: true }); ctx.restore(); }
  if (t >= C.z0.start) { XM.card(t - C.z0.start, '@you', 'Can I move in too?', '#3EA6FF', 330); followButton(t, C.z0.speech[0] + .8, 1525, 'COMMENT!'); }
  drawCaptions(caps, t, { y: 1660, size: 72, maxW: 940 });
  for (const k of [E.b3 + .02, C.z0.start]) XM.flash(t, k, .1);
  XM.mark();
}
