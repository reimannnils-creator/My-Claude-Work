// Episode 270: "I read your comments" #1. The figure is the creator: it reads real comments aloud (26./27.12.), then does them and reacts.
const E = TL.events, C = TL.cues;
let W0 = null, caps = null;
const VO = { a0: "I read your comments! Let's go!", c1: 'AlphaRex asks: how the heck did he find my iron block? Is he X-ray? Me? No way! Okay... maybe a tiny bit.', r1: 'Whoa! There is a diamond right under my feet!',
  c2: 'Gallery on Broadway says: do bedrock, and go to creative mode. Okay! Pickaxe first... nothing. Creative mode... boom!', r2: 'Uh oh. There is nothing under bedrock!',
  c3: 'Andrea writes: present piles make good decorations. Challenge accepted! One, two, three!', r3: 'Okay, that looks really cozy. Should it go into the add-on?',
  c4: "Halloween Maisie asks: can I be in the next tower? I subscribed! Of course you can! It's up today, go check!", z0: "Write your comment, and I'll read it in the next one!" };
function setup() {
  if (W0) return;
  W0 = XM.build({ path: false, tree: [-6, 18], cabin: [8, 20], forest: 100, trees: [[-10, 12, 7], [10, 13, 8], [-8, 8, 6], [9, 7, 6]], lanterns: [[-4, 8], [4, 8]] });
  caps = buildCaptions(Object.entries(VO).map(([cue, text]) => ({ cue, text })));
}
const said = (t, id) => clamp((t - C[id].speech[0]) / (C[id].speech[1] - C[id].speech[0]));
const at = (t, id, a, b) => { const f = said(t, id); return smooth(prog(f, a, a + .05)) * (1 - smooth(prog(f, b - .05, b))); };
const smooth = k => k * k * (3 - 2 * k);
const CAM = (pos, pitch = -.06, fov = 56) => ({ pos, yaw: 0, pitch, fov });
const camPath = (keys, u) => { let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++; const [t0, a] = keys[i], [t1, b] = keys[i + 1], k = ease.inOut(prog(u, t0, t1)); return CAM(a.pos.map((v, j) => lerp(v, b.pos[j], k)), lerp(a.pitch, b.pitch, k), lerp(a.fov, b.fov, k)); };
const talk = (t, ...ids) => ids.reduce((m, id) => m || XM.talk(t, id), null);
const P = (t, o) => XM.pose(t, o);
const bob = t => Math.sin(t * 7) * 7;
const readPose = (t, base) => XM.mix(base, P(t, { armF: [110 + bob(t), 10], armB: [-16, 26], lean: -4 }), 1);   // pointing up at the comment card
const cheer = t => P(t, { armF: [112 + Math.sin(t * 11) * 14, 24], armB: [-112 - Math.sin(t * 11) * 14, -24] });
const world = (t, cam, objs) => { XM.world3(W0, t, cam, objs); XM.lightGlows(W0, t); };
const card = (t, id, name, text, col, hideAt = 1.01) => { const u = t - C[id].speech[0] + .15, f = said(t, id); if (u < 0 || f > hideAt) return; XM.card(u, name, text, col, 360); };
function goggles(J, s, k) {
  if (k <= 0) return; const x = J.hd[0], y = J.hd[1] - 4 * s, r = 12 * s * ease.outBack(k);
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = '#111'; ctx.lineWidth = 7 * s; ctx.beginPath(); ctx.moveTo(x - 34 * s, y - 4 * s); ctx.lineTo(x + 34 * s, y - 4 * s); ctx.stroke();
  for (const dx of [-13, 15]) { ctx.fillStyle = '#39e6ff'; ctx.shadowColor = '#39e6ff'; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(x + dx * s, y, r, 0, 7); ctx.fill(); ctx.shadowBlur = 0; ctx.lineWidth = 5 * s; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(x + dx * s - 3 * s, y - 3 * s, r * .25, 0, 7); ctx.fill(); }
  ctx.restore();
}
function xray(t, footX, footY, k) {          // the ground becomes see-through: stone with ores, the diamond right under the feet
  if (k <= 0) return; const c = 120, top = footY + 14, h = (H - top) * ease.out(k);
  ctx.save(); ctx.fillStyle = 'rgba(16,52,110,' + .34 * k + ')'; ctx.fillRect(0, 0, W, H);
  ctx.beginPath(); ctx.rect(0, top, W, h); ctx.clip(); ctx.imageSmoothingEnabled = false;
  const x0 = footX - c / 2 - 6 * c, ores = { '8,1': 'coal_ore', '4,1': 'iron_ore', '6,0': 'diamond_ore', '9,2': 'gold_ore', '4,3': 'coal_ore', '7,3': 'iron_ore', '3,2': 'gold_ore' };
  for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) { const x = x0 + i * c, y = top + j * c, o = ores[i + ',' + j]; ctx.drawImage(tex(o || 'stone', c), x, y, c + 1, c + 1); if (!o) { ctx.fillStyle = 'rgba(10,25,60,.66)'; ctx.fillRect(x, y, c + 1, c + 1); } else { ctx.strokeStyle = 'rgba(120,240,255,' + (.6 + .4 * Math.sin(t * 6 + i)) + ')'; ctx.lineWidth = 6; ctx.strokeRect(x + 3, y + 3, c - 6, c - 6); } }
  ctx.restore();
  const dx = x0 + 6 * c + c / 2, dy = top + c / 2; if (h > c * 2) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; XM.glow(dx, dy, 190 + 20 * Math.sin(t * 8), 'rgba(90,240,255,A)', .55 * k); ctx.restore(); }
  ctx.strokeStyle = 'rgba(57,230,255,.9)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
}
// ------------------------------------------------------------------ 0: title
function title(t) {
  world(t, camPath([[0, CAM([0, 2.95, -.7], -.065, 54)], [C.s0.end, CAM([0, 2.85, -.15], -.06, 54)]], t));
  const wv = Math.sin(t * 13) * 16;
  XM.man(0, 4.4, { t, pose: P(t, { armF: [112 + wv, 34 + wv], armB: [-18, 30] }), face: { eyes: 'happy', mouth: talk(t, 'a0') || 'big', look: 0 }, lift: Math.abs(Math.sin(t * 6)) * .08 });
  XM.snow(t, .8);
  const k = ease.outBack(prog(t, .05, .45)); ctx.save(); ctx.translate(540, 420); ctx.scale(k, k); mcText('I READ YOUR', 0, -60, { k: 9.5, color: '#ffffff', outline: true }); mcText('COMMENTS!', 0, 75, { k: 12, color: '#ffd23f', outline: true }); ctx.restore();
  for (let i = 0; i < 6; i++) { const q = ease.outBack(prog(t, .2 + i * .1, .6 + i * .1)); if (q <= 0) continue; const x = [150, 930, 200, 880, 120, 960][i], y = [780, 760, 1040, 1010, 1300, 1280][i]; ctx.save(); ctx.translate(x, y + Math.sin(t * 3 + i) * 14); ctx.rotate((i % 2 ? .14 : -.14)); ctx.scale(q, q); ctx.fillStyle = '#fff'; roundRect(-80, -48, 160, 96, 20); ctx.fill(); ctx.fillStyle = ['#e74c3c', '#27ae60', '#2980b9', '#8e44ad', '#f39c12', '#16a085'][i]; ctx.beginPath(); ctx.arc(-44, 0, 22, 0, 7); ctx.fill(); ctx.fillStyle = '#bbb'; ctx.fillRect(-10, -18, 76, 12); ctx.fillRect(-10, 8, 56, 12); ctx.restore(); }
}
// ------------------------------------------------------------------ 1: X-ray
function sXray(t) {
  const f = said(t, 'c1'), on = prog(t, C.c1.speech[1] - .35, C.c1.speech[1] + .25), r = t >= C.r1.speech[0] - .05;
  world(t, camPath([[C.s1.start, CAM([-.1, 2.95, -.5])], [C.s1.start + 1.2, CAM([0, 2.85, .1])], [C.r1.speech[0], CAM([0, 2.8, .25])], [C.r1.speech[0] + .8, CAM([0, 3.3, -.3], -.29)], [C.s1.end, CAM([0, 3.3, -.3], -.29)]], t));
  let pose = P(t, { armF: [24 + bob(t), 34], armB: [-14, 22] }), face = { eyes: 'happy', mouth: 'smile', look: 0 };
  pose = XM.mix(pose, readPose(t, pose), at(t, 'c1', 0, .45));
  const me = at(t, 'c1', .46, .60); pose = XM.mix(pose, P(t, { armF: [34, 128], armB: [-60, -90], lean: -5 }), me);
  const nope = at(t, 'c1', .60, .74); pose = XM.mix(pose, P(t, { armF: [70 + Math.sin(t * 16) * 30, 70], armB: [-70 - Math.sin(t * 16) * 30, -70], lean: -6 }), nope);
  const tiny = at(t, 'c1', .76, 1.05); pose = XM.mix(pose, P(t, { armF: [70, 112], armB: [-20, 30], lean: 5 }), tiny);
  if (me > .4) face = { eyes: 'wide', mouth: 'o', look: 0 };
  if (nope > .4) face = { eyes: 'flat', mouth: 'frown', look: Math.sin(t * 18) * 9 };
  if (tiny > .4) face = { eyes: 'happy', mouth: 'smile', look: 0 };
  let lift = 0;
  if (r) { const down = smooth(prog(said(t, 'r1'), .0, .2)), joy = smooth(prog(said(t, 'r1'), .72, .85)); pose = XM.mix(pose, P(t, { armF: [28, 0], armB: [-30, 20], lean: 16 }), down); pose = XM.mix(pose, cheer(t), joy); face = { eyes: 'wide', mouth: 'big', look: 0 }; lift = joy * Math.abs(Math.sin(t * 9)) * .22; }
  face.mouth = talk(t, 'c1', 'r1') || face.mouth;
  const m = XM.man(0, 4.4, { t, pose, face, lift });
  goggles(m.J, m.s, prog(said(t, 'c1'), .78, .86));
  const foot = VG.proj(0, 1, 4.4); xray(t, foot[0], foot[1], on);
  if (on > 0) { const m2 = XM.man(0, 4.4, { t, pose, face, lift, shadow: false }); goggles(m2.J, m2.s, 1); }
  XM.snow(t, .6 * (1 - on));
  card(t, 'c1', '@AlphaRex-Spino', 'How the h*** that he found my Iron Block? Is He X-Ray ?', '#27ae60', .74);
  if (on > .5) XM.tag('X-RAY MODE: ON', 420, '#39e6ff', prog(on, .5, 1), 8);
}
// ------------------------------------------------------------------ 2: bedrock, creative mode
const BX = .72, BZ = 4.5;
function sBedrock(t) {
  const f = said(t, 'c2'), boom = C.c2.speech[0] + (C.c2.speech[1] - C.c2.speech[0]) * .95, broken = t >= boom, r = t >= C.r2.speech[0] - .05;
  const fly = smooth(prog(f, .82, .9)), fall = smooth(prog(t, boom + .1, boom + 1.2)), back = smooth(prog(t, C.s2.end - .9, C.s2.end - .2));
  const sh = broken && t < boom + .35 ? (rng(Math.floor(t * 40))() - .5) * .08 : 0;
  world(t, camPath([[C.s2.start, CAM([sh, 2.95, -.4])], [C.s2.start + 1.5, CAM([.1 + sh, 2.9, .1])], [boom, CAM([.15 + sh, 3.0, .2], -.09)], [boom + 1.1, CAM([.3 + sh, 4.1, .6], -.27)], [C.s2.end, CAM([.3 + sh, 3.9, .4], -.22)]], t), () => {
    if (!broken) XM.cube(IMG.bedrock, BX, 1.45, BZ, .9);
  });
  if (!broken) XM.shadow(BX, BZ, .55, .3);
  if (broken) {                                                      // the hole: nothing under bedrock
    const grow = 1 + 1.15 * fall * (1 - back), q = [[-.55, -.55], [.55, -.55], [.55, .55], [-.55, .55]].map(([dx, dz]) => VG.proj(BX + dx * grow, 1.002, BZ + dz * grow));
    ctx.save(); ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fillStyle = '#000'; ctx.fill(); ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 14; ctx.stroke(); ctx.clip();
    const c = VG.proj(BX, 1, BZ), rr = rng(5); for (let i = 0; i < 46; i++) { ctx.fillStyle = 'rgba(190,120,255,' + (.25 + .6 * rr()) + ')'; const x = c[0] + (rr() - .5) * 640, y = c[1] + ((rr() * 260 + t * 90) % 260) - 130; ctx.fillRect(x, y, 6, 6); }
    ctx.restore();
    XM.burst(c[0], c[1] - 60, (t - boom) / .7, 34, 420, 620, ['#555555', '#8b8b8b', '#222222', '#ffffff'], 46);
  }
  let pose = P(t, { armF: [24 + bob(t), 34], armB: [-14, 22] }), face = { eyes: 'happy', mouth: 'smile', look: 6 };
  pose = XM.mix(pose, readPose(t, pose), at(t, 'c2', 0, .34));
  const show = at(t, 'c2', .34, .52); pose = XM.mix(pose, P(t, { armF: [86, 6], armB: [-22, 28], lean: 6 }), show);
  const mining = at(t, 'c2', .54, .73), sw = Math.sin(t * 17); if (mining > 0) pose = XM.mix(pose, P(t, { armF: [78 + 52 * sw, 16], armB: [26, 30], lean: 13 + 4 * sw, legF: [18, -12], legB: [-12, 0] }), mining);
  const nothing = at(t, 'c2', .73, .82); pose = XM.mix(pose, P(t, { armF: [58, 96], armB: [-58, -96], lean: -8 }), nothing);
  if (mining > .5) face = { eyes: 'flat', mouth: 'flat', look: 8 };
  if (nothing > .4) face = { eyes: 'flat', mouth: 'frown', look: 0 };
  const tap = at(t, 'c2', .9, 1.03); pose = XM.mix(pose, P(t, { armF: [88, 2], armB: [-40, 20], lean: 9 }), tap);
  if (f > .86) face = { eyes: 'happy', mouth: 'big', look: 8 };
  let lift = fly * (.55 + Math.sin(t * 4) * .07), x = -.55;
  if (broken) { x = lerp(-.55, BX - .1, smooth(prog(t, boom + .2, boom + 1.0)) * (1 - back)); lift = lerp(lift, .2 + Math.sin(t * 6) * .08, fall) + back * .5; pose = XM.pose(t, { armF: [128 + Math.sin(t * 19) * 38, 30], armB: [-128 - Math.cos(t * 17) * 38, -30], legF: [26 + Math.sin(t * 15) * 22, -34], legB: [-24 - Math.cos(t * 15) * 22, -30] }); face = { eyes: 'wide', mouth: 'o', look: 0 }; if (back > .6) { pose = cheer(t); face = { eyes: 'happy', mouth: 'big', look: 0 }; } }
  face.mouth = talk(t, 'c2', 'r2') || face.mouth;
  const m = XM.man(x, BZ - .12, { t, pose, face, lift, shadow: !broken });
  if (mining > .3) { const h = m.J.armF[2], el = m.J.armF[1], a = Math.atan2(h[1] - el[1], h[0] - el[0]); XM.item('iron_pickaxe', h[0] + Math.cos(a) * 36 * m.s, h[1] + Math.sin(a) * 36 * m.s, 118 * m.s, a + Math.PI / 4); const hit = VG.proj(BX - .46, 1.6, BZ - .46); if (Math.sin(t * 17) > .8) XM.burst(hit[0], hit[1], .25, 7, 110, 130, ['#ffffff', '#ffe14d'], 20); }
  XM.snow(t, .6);
  card(t, 'c2', '@galleryonbroadway4576', 'do a bedrock and he has to go to creative mode to do it', '#8e44ad', .56);
  if (nothing > .1) XM.tag('NOTHING.', 560, '#ff5a4d', nothing, 9);
  const menu = ease.outBack(prog(f, .78, .83)) * (1 - prog(f, .9, .93));
  if (menu > 0) { const sel = f > .84; ctx.save(); ctx.translate(540, 520); ctx.scale(menu, menu); ctx.fillStyle = 'rgba(20,20,24,.93)'; roundRect(-380, -170, 760, 340, 22); ctx.fill(); ctx.strokeStyle = '#8b8b8b'; ctx.lineWidth = 8; ctx.stroke(); mcText('GAME MODE', 0, -110, { k: 7, color: '#ffffff' });
    [['SURVIVAL', -10, !sel], ['CREATIVE', 90, sel]].forEach(([n, y, on]) => { ctx.fillStyle = on ? '#3c9b4a' : '#555'; ctx.fillRect(-300, y - 40, 600, 84); ctx.strokeStyle = on ? '#fff' : '#222'; ctx.lineWidth = 6; ctx.strokeRect(-300, y - 40, 600, 84); mcText(n, 0, y + 2, { k: 6, color: '#ffffff' }); }); ctx.restore(); }
  if (fly > .5 && !broken && f > .9) XM.tag('CREATIVE MODE!', 420, '#7CFF6B', 1, 8);
  if (r && back < .5) XM.tag('THE VOID', 420, '#c58bff', prog(t, C.r2.speech[0], C.r2.speech[0] + .3), 9);
}
// ------------------------------------------------------------------ 3: present piles
const PILES = [{ x: -1.12, z: 5.5, at: .855, items: [['red_wool', 'gold_block', .62], ['lapis_block', 'white_wool', .5], ['gold_block', 'red_wool', .38]] },
  { x: 1.12, z: 5.5, at: .91, items: [['lime_wool', 'red_wool', .62], ['red_wool', 'white_wool', .5], ['white_wool', 'red_wool', .36]] },
  { x: .5, z: 6.5, at: .965, items: [['lapis_block', 'gold_block', .5], ['red_wool', 'white_wool', .36]] }];
function presentMesh(x, y, z, s, a, b) {
  const part = (img, w, h, d) => ({ x0: -w / 2, y0: -h / 2, z0: -d / 2, w, h, d, img, region: [0, 0, 16, 16] });
  return VG.parts([part(IMG[a], 16, 16, 16), part(IMG[b], 3.4, 16.6, 16.6), part(IMG[b], 16.6, 16.6, 3.4), Object.assign(part(IMG[b], 7, 4, 7), { y0: 8 })], { x, y, z, scale: s, yaw: .25 });
}
function drawPiles(t, t3) {
  for (const p of PILES) { const t0 = C.c3.speech[0] + (C.c3.speech[1] - C.c3.speech[0]) * p.at; if (t < t0) continue; let y = 1;
    p.items.forEach(([a, b, s], i) => { const k = prog(t, t0 + i * .07, t0 + .34 + i * .07), drop = (1 - ease.in(k)) * 4, sq = k >= 1 ? 1 + .06 * Math.sin(Math.min(1, (t - t0 - .34 - i * .07) * 6) * Math.PI) : 1; if (k > 0) VG.draw(presentMesh(p.x + (i % 2 ? .06 : -.04), y + s / 2 + drop, p.z, s * sq, a, b)); y += s * 1.02; }); }
}
function sPresents(t) {
  const f = said(t, 'c3'), r = t >= C.r3.speech[0] - .05;
  world(t, camPath([[C.s3.start, CAM([0, 2.95, -.5])], [C.s3.start + 1.3, CAM([0, 2.85, -.1])], [C.r3.speech[0], CAM([0, 2.85, -.2], -.075)], [C.s3.end, CAM([.1, 2.7, .5], -.08)]], t), () => drawPiles(t));
  let pose = P(t, { armF: [24 + bob(t), 34], armB: [-14, 22] }), face = { eyes: 'happy', mouth: 'smile', look: 0 };
  pose = XM.mix(pose, readPose(t, pose), at(t, 'c3', 0, .54));
  const acc = at(t, 'c3', .56, .82); pose = XM.mix(pose, P(t, { armF: [66, 132], armB: [-30, 40], lean: 6 }), acc);
  if (acc > .4) face = { eyes: 'happy', mouth: 'big', look: 0 };
  let lift = acc > .5 ? Math.sin(prog(f, .62, .74) * Math.PI) * .28 : 0;
  if (f > .83 && !r) { const i = f < .9 ? 0 : (f < .955 ? 1 : 2); pose = [P(t, { armF: [96, 8], armB: [-92, -8] }), P(t, { armF: [108, 8], armB: [-20, 20] }), P(t, { armF: [70, 4], armB: [-40, 30], lean: 10 })][i]; if (i === 0) pose = P(t, { armF: [-96, -8], armB: [-10, 20] }); face = { eyes: 'wide', mouth: 'big', look: i === 0 ? -9 : 9 }; }
  if (r) { const q = smooth(prog(said(t, 'r3'), .55, .7)); pose = XM.mix(P(t, { armF: [118 + bob(t), 40], armB: [-118 - bob(t), -40], lean: -3 }), P(t, { armF: [46, 100], armB: [-18, 24], lean: 7 }), q); face = { eyes: 'happy', mouth: 'big', look: q > .5 ? 7 : 0 }; }
  face.mouth = talk(t, 'c3', 'r3') || face.mouth;
  XM.man(0, 4.5, { t, pose, face, lift });
  if (r) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const p of PILES) { const g = VG.proj(p.x, 1.6, p.z); XM.glow(g[0], g[1], 250 + 20 * Math.sin(t * 5 + p.x), 'rgba(255,190,90,A)', .3 * prog(t, C.r3.speech[0], C.r3.speech[0] + .5)); } ctx.restore(); }
  XM.snow(t, .85);
  card(t, 'c3', '@andreavitanyi3078', 'Present piles that make good decorations', '#2980b9', .55);
  for (const [i, p] of PILES.entries()) { const t0 = C.c3.speech[0] + (C.c3.speech[1] - C.c3.speech[0]) * p.at; if (t >= t0 && t < t0 + .5) XM.tag(String(i + 1) + '!', 520, ['#ff6b5a', '#ffd23f', '#7CFF6B'][i], 1, 12); }
  if (r) XM.tag('ADD-ON PART 4?', 420, '#ffd23f', prog(said(t, 'r3'), .5, .65), 8);
}
// ------------------------------------------------------------------ 4: yes, you are in the tower
function sTower(t) {
  const f = said(t, 'c4'), yes = C.c4.speech[0] + (C.c4.speech[1] - C.c4.speech[0]) * .56;
  const n = 5, rise = i => ease.outBack(prog(t, yes + i * .11, yes + i * .11 + .3)), TX = 1.25, TZ = 5.6;
  world(t, camPath([[C.s4.start, CAM([0, 2.95, -.4])], [yes - .2, CAM([0, 2.9, -.1])], [yes + .9, CAM([.3, 3.9, -1.5], -.03, 60)], [C.s4.end, CAM([.35, 4.0, -1.4], -.02, 60)]], t), () => { for (let i = 0; i < n; i++) if (rise(i) > .01) XM.cube(IMG.packed_ice, TX, 1.36 + i * .72, TZ, .72 * Math.min(1.08, rise(i)), 0, i % 2 ? [1.0, 1.04, 1.16] : [1.12, 1.16, 1.3]); });
  const up = prog(t, yes + .55, yes + .85);
  if (up > 0) { const m = XM.man(TX, TZ, { t: t + 2, pose: cheer(t + .7), face: { eyes: 'happy', mouth: 'big', look: -6 }, lift: n * .72 + (1 - ease.out(up)) * 2.5 + Math.abs(Math.sin(t * 7)) * .12, size: .78, shadow: false, dir: -1 }); mcText('@HalloweenMaisie', m.J.hd[0] - 60, m.J.hd[1] - 110 * m.s, { k: 5.6, color: '#ffe14d', outline: true, alpha: up }); }
  let pose = P(t, { armF: [24 + bob(t), 34], armB: [-14, 22] }), face = { eyes: 'happy', mouth: 'smile', look: 0 };
  pose = XM.mix(pose, readPose(t, pose), at(t, 'c4', 0, .52));
  const jump = at(t, 'c4', .56, .73); pose = XM.mix(pose, cheer(t), jump);
  const point = smooth(prog(f, .74, .8)); pose = XM.mix(pose, P(t, { armF: [112 + bob(t), 2], armB: [-28, 34], lean: -4 }), point);
  if (jump > .4) face = { eyes: 'happy', mouth: 'big', look: 0 };
  if (point > .5) face = { eyes: 'happy', mouth: 'big', look: f > .9 ? 0 : 8 };
  face.mouth = talk(t, 'c4') || face.mouth;
  XM.man(-.75, 4.4, { t, pose, face, lift: jump > .4 ? Math.abs(Math.sin(t * 9)) * .2 : 0 });
  XM.snow(t, .85);
  card(t, 'c4', '@HalloweenMaisie', 'Can I be in the next tower? I suscribed', '#f39c12', .54);
  if (t >= yes) XM.tag('YES!', 420, '#7CFF6B', 1 - prog(t, yes + 1.4, yes + 1.7), 16);
}
// ------------------------------------------------------------------ 5: your comment next
function sOutro(t) {
  world(t, camPath([[C.s5.start, CAM([0, 2.95, -.4])], [C.s5.end, CAM([0, 2.8, .3])]], t));
  const f = said(t, 'z0'), point = smooth(prog(f, .1, .25)), wv = Math.sin(t * 13) * 16;
  let pose = P(t, { armF: [110 + bob(t), 10], armB: [-16, 26], lean: -4 }); pose = XM.mix(pose, P(t, { armF: [112 + wv, 34 + wv], armB: [-20, 30] }), smooth(prog(f, .7, .8)));
  XM.man(0, 4.4, { t, pose, face: { eyes: 'happy', mouth: talk(t, 'z0') || 'big', look: 0 }, lift: f > .75 ? Math.abs(Math.sin(t * 7)) * .1 : 0 });
  XM.snow(t, .85);
  XM.card(t - C.s5.start, '@you', 'Your comment goes here...', '#3EA6FF', 360);
  followButton(t, C.z0.speech[0] + .9, 640, 'COMMENT!');
}
function draw(t) {
  setup();
  const s = t < C.s0.end ? title : t < C.s1.end ? sXray : t < C.s2.end ? sBedrock : t < C.s3.end ? sPresents : t < C.s4.end ? sTower : sOutro;
  s(t);
  for (const k of ['s0', 's1', 's2', 's3', 's4']) XM.flash(t, C[k].end, .12);
  drawCaptions(caps, t, { y: 1660, size: 70, maxW: 940 });
  XM.mark();
}
