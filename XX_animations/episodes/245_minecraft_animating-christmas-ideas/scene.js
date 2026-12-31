// Episode 245: Animating your Minecraft ideas, Christmas edition. Three ideas from real comments, in the snowy 3D world.
const C = TL.cues;
const Z = 6.2;
let W0 = null, caps = null;
function setup() {
  if (W0) return;
  W0 = XM.build({ path: false, cabin: [-6, 18], tree: [2, 15], forest: 100, trees: [[-9, 12, 7], [-11, 9, 6], [9, 14, 8], [11, 10, 6], [-2, 24, 9], [8, 22, 9]], lanterns: [[-3, 9], [4, 10]], presents: [[1, 1, 11], [3, 1, 11, 'gold_block', 'red_wool'], [0, 1, 12, 'lapis_block', 'white_wool', .8], [5, 1, 13]], bushes: [[-5, 10], [6, 9]] });
  caps = buildCaptions([{ cue: 'r1', text: 'Wait. He only wanted to say Merry Christmas.', color: '#ffe14d' }, { cue: 'r2', text: 'Netherite! Best Christmas ever!', color: '#ffe14d' }, { cue: 'r3', text: 'Okay. That is a lot of red.', color: '#ffe14d' }, { cue: 'z0', text: 'Merry Christmas! Drop your next idea in the comments!' }]);
}
const boxPart = (img, x0, y0, z0, w, h, d) => ({ x0, y0, z0, w, h, d, img, region: [0, 0, 16, 16] });
// a present cube with ribbons (edge e blocks); lid = separate piece that can fly off
const present = (x, y, z, e, open = 0, col = 'red_wool', rib = 'white_wool') => {
  VG.draw(VG.parts([boxPart(IMG[col], -8, -8, -8, 16, 12, 16), boxPart(IMG[rib], -2, -8.4, -8.4, 4, 12.6, 16.8), boxPart(IMG[rib], -8.4, -8.4, -2, 16.8, 12.6, 4)], { x, y, z, scale: e, yaw: .35 }));
  const ly = lerp(y + e * .42, 1.12, open) + Math.sin(Math.min(1, open) * Math.PI) * 1.1, lx = x + open * 1.05;
  VG.draw(VG.parts([boxPart(IMG[col], -9, -2, -9, 18, 5, 18), boxPart(IMG[rib], -2.2, -2.3, -9.3, 4.4, 5.6, 18.6), boxPart(IMG[rib], -9.3, -2.3, -2.2, 18.6, 5.6, 4.4), boxPart(IMG[rib], -5, 3, -1.5, 10, 3.5, 3)], { x: lx, y: ly, z: z - open * .2, scale: e, yaw: .35 + open * 3.6 }));
};
const camAt = (sx, u, dz = 0) => ({ pos: [sx + Math.sin(u * .45) * .1, 2.85, -.3 + dz + Math.min(u, 7) * .06], yaw: 0, pitch: -.055, fov: 58 });
const note = (x, y, k, a) => { if (k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.rotate(-.06); ctx.scale(k, k); ctx.globalAlpha = a; ctx.fillStyle = '#fff6df'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; roundRect(-200, -90, 400, 180, 18); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#c1121f'; ctx.font = 'italic 800 54px "Comic Sans MS", "DejaVu Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Merry', 0, -32); ctx.fillText('Christmas!', 0, 34); ctx.restore(); };
const heart = (x, y, s, a) => { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(x - s / 2, y, s / 2, Math.PI, 0); ctx.arc(x + s / 2, y, s / 2, Math.PI, 0); ctx.lineTo(x, y + s * 1.2); ctx.closePath(); ctx.fill(); ctx.restore(); };
const sparkle = (x, y, t, n, R, col = '255,230,120') => { for (let i = 0; i < n; i++) { const q = (t * 1.3 + i / n) % 1, a = i * 2.4; ctx.fillStyle = 'rgba(' + col + ',' + (1 - q) + ')'; const d = R * (.3 + q), sz = 14 * (1 - q) + 4; ctx.fillRect(x + Math.cos(a) * d - sz / 2, y + Math.sin(a) * d - sz / 2, sz, sz); } };
// netherite armour on the joints
const armour = (J, s, chest, helm) => {
  const D = '#4a4144', E = '#1f1a1c', HI = '#8a7b80';
  if (chest) { ctx.save(); ctx.lineCap = 'round'; for (const [col, w] of [[E, 36 * s], [D, 27 * s], [HI, 6 * s]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(lerp(J.sh[0], J.hip[0], .14), lerp(J.sh[1], J.hip[1], .14) + (w < 10 * s ? 4 : 0)); ctx.lineTo(lerp(J.sh[0], J.hip[0], w < 10 * s ? .48 : .86), lerp(J.sh[1], J.hip[1], w < 10 * s ? .48 : .86)); ctx.stroke(); }
    for (const arm of [J.armB, J.armF]) { const q = [lerp(arm[0][0], arm[1][0], .32), lerp(arm[0][1], arm[1][1], .32)]; ctx.strokeStyle = E; ctx.lineWidth = 24 * s; ctx.beginPath(); ctx.moveTo(arm[0][0], arm[0][1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); ctx.strokeStyle = D; ctx.lineWidth = 16 * s; ctx.stroke(); }
    ctx.strokeStyle = E; ctx.lineWidth = 12 * s; ctx.beginPath(); ctx.moveTo(J.hip[0] - 20 * s, J.hip[1] - 8 * s); ctx.lineTo(J.hip[0] + 20 * s, J.hip[1] - 8 * s); ctx.stroke(); ctx.strokeStyle = HI; ctx.lineWidth = 5 * s; ctx.stroke();
    for (const leg of [J.legB, J.legF]) { ctx.strokeStyle = E; ctx.lineWidth = 22 * s; ctx.beginPath(); ctx.moveTo(leg[2][0] - 6 * s, leg[2][1] - 6 * s); ctx.lineTo(leg[2][0] + 12 * s, leg[2][1] - 5 * s); ctx.stroke(); ctx.strokeStyle = D; ctx.lineWidth = 14 * s; ctx.stroke(); } ctx.restore(); }
  if (helm) { const x = J.hd[0], y = J.hd[1], r = L.head * s; ctx.save(); ctx.lineWidth = 6 * s; ctx.strokeStyle = E; ctx.fillStyle = D; ctx.beginPath(); ctx.arc(x, y - r * .18, r * 1.13, Math.PI, 0); ctx.lineTo(x + r * 1.13, y + r * .15); ctx.lineTo(x + r * .72, y + r * .15); ctx.lineTo(x + r * .72, y - r * .5); ctx.lineTo(x - r * .72, y - r * .5); ctx.lineTo(x - r * .72, y + r * .4); ctx.lineTo(x - r * 1.13, y + r * .4); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.strokeStyle = HI; ctx.beginPath(); ctx.arc(x, y - r * .18, r * .85, Math.PI * 1.15, Math.PI * 1.55); ctx.stroke(); ctx.restore(); }
};
const IDEAS = [
  { cue: 'i1', react: 'r1', name: '@imagayfurry', text: 'Creepers only blow up because they get nervous talking to Steve', col: '#3fa82f' },
  { cue: 'i2', react: 'r2', name: '@therealgadzooks1020', text: 'Maybe...netherite?', col: '#6b4a57' },
  { cue: 'i3', react: 'r3', name: '@DhaniHeiblom', text: 'The Color Red is my favorite color', col: '#d7262b' },
];
// ------------------------------------------------------------------ idea 1: the nervous creeper
function creeperGag(u, t) {
  const sx = 0, cam = camAt(sx, u), BOOM = 4.35, gone = u >= BOOM, a = u - BOOM, R = C.r1.start - C.i1.start;
  const w = XM.walk(u, t, sx - 3.2, sx - .85);
  const cm = Motion.travel(u, .35, 2.45, .3), nervous = prog(u, 1.8, 4.3), jit = Math.sin(u * 43) * .045 * nervous * (u < BOOM ? 1 : 0), cx = lerp(sx + 3.3, sx + .72, cm.p) + jit;
  const fuse = u > 2.9 && !gone, swell = fuse ? (u - 2.9) * .17 : 0, yaw = -Math.PI * .6;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), px = cx + fx * .5, pz = 6.45 + fz * .5;
  const lidOpen = ease.outBack(prog(u, R + 1.3, R + 1.75));
  XM.world3(W0, t, cam, () => {
    if (!gone) { VG.draw(VG.parts(W3.creeper({ swing: Math.sin(cm.p * 19) * .75 * cm.amt }), { x: cx, y: 1, z: 6.45, yaw, scale: 1.02, sx: 1 + swell, sy: 1 + swell * .45, tint: fuse && Math.floor(u * 12) % 2 === 0 ? [2.5, 2.5, 2.5] : [1, 1, 1] })); present(px, 1.78 + Math.sin(cm.p * 19) * .03 * cm.amt, pz, .42); }
    else { const fall = Math.min(1, a / .55), y = lerp(1.78, 1.2, ease.in(fall)) + Math.max(0, Math.sin(Math.min(1, (a - .55) / .3) * Math.PI)) * .12; present(lerp(px, sx + .25, fall), y, lerp(pz, 6.25, fall), .5, lidOpen > 0 ? lidOpen : 0); }
  });
  XM.lightGlows(W0, t);
  if (!gone) XM.shadow(cx, 6.45, .42);
  // Steve
  const blown = gone && a < 1.1;
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 7 };
  if (u > .9 && u < 2.9) { pose = XM.mix(pose, XM.pose(t, { armF: [150 + Math.sin(t * 11) * 16, 25] }), Math.min(prog(u, .9, 1.15), 1 - prog(u, 2.3, 2.8))); face = { eyes: 'happy', mouth: 'big', look: 8 }; }
  if (fuse) { pose = XM.mix(pose, XM.pose(t, { lean: -10, armF: [80, 60], armB: [50, 60], legF: [20, -18], legB: [-20, -10] }), prog(u, 3.0, 3.5)); face = { eyes: 'wide', mouth: 'o', look: 8 }; }
  if (gone) { const k = 1 - prog(a, .5, 1.3); pose = XM.mix(XM.pose(t, {}), XM.pose(t, { lean: -18 + Math.sin(a * 18) * 6 * k, armF: [135, 20], armB: [-135, -20], legF: [28, -30], legB: [-24, -20] }), k); face = a < .9 ? { eyes: 'x', mouth: 'open' } : { eyes: 'dot', mouth: 'flat', look: 6 }; }
  if (t >= C.r1.start) { const talk = XM.talk(t, 'r1'); face = { eyes: u > R + 1.6 ? 'happy' : 'flat', mouth: talk || (u > R + 1.6 ? 'smile' : 'frown'), look: 8 }; pose = XM.pose(t, { lean: 6, armF: u > R + 1.9 ? [70, 40] : [14, 10], armB: [-12, 10] }); }
  const hatOff = gone && u < R + 3.6;
  const m = XM.man(w.x - (gone ? Math.min(.25, a * .6) * (1 - prog(a, 1, 2)) : 0), Z, { t, pose, face, hat: !hatOff, lift: blown ? Math.sin(Math.min(1, a / .6) * Math.PI) * .25 : 0 });
  const J = m.J, s = m.s;
  if (gone) { const soot = .65 * (1 - prog(u, R + 2.4, R + 3.2)); if (soot > 0) { ctx.fillStyle = 'rgba(35,30,35,' + soot * .55 + ')'; ctx.beginPath(); ctx.arc(J.hd[0], J.hd[1], L.head * s, 0, 7); ctx.fill(); } }
  if (hatOff) { const k = prog(a, 0, .9), back = ease.inOut(prog(u, R + 2.9, R + 3.6)); const hx = lerp(J.hd[0] - 90 * s * k * 3, J.hd[0], back), hy = lerp(J.hd[1] - Math.sin(Math.min(1, k) * Math.PI) * 330 + k * 190 * s, J.hd[1], back) - Math.sin(back * Math.PI) * 120; XM.hat({ hd: [hx, hy] }, s, 1); }
  if (!gone) {
    const hp = VG.proj(cx, 3.05, 6.45);
    if (u > 1.2 && u < 2.1) XM.bubble(hp[0] - 20, hp[1], 'H-h-hi...', Math.min(1, ease.outBack(prog(u, 1.2, 1.45))));
    if (u > 2.2 && u < 2.95) XM.bubble(hp[0] - 20, hp[1], 'M-m-merry...', Math.min(1, ease.outBack(prog(u, 2.2, 2.45))));
    if (u > 3.0) XM.bubble(hp[0] - 20 + Math.sin(u * 50) * 6, hp[1], 'CHRIST...', Math.min(1, ease.outBack(prog(u, 3.0, 3.2))));
    if (u > 1.9) for (let i = 0; i < 3; i++) { const q = (u * 1.4 + i * .33) % 1; ctx.fillStyle = 'rgba(124,199,255,' + (1 - q) + ')'; ctx.beginPath(); ctx.ellipse(hp[0] + (i - 1) * 90, hp[1] + 120 + q * 90, 9, 15, 0, 0, 7); ctx.fill(); }
  }
  if (gone && a < 1.4) { const bp = VG.proj(sx + .72, 2.0, 6.45); blast(bp[0], bp[1], C.i1.start + BOOM, t, [tex('snow', 50), tex('red_wool', 50)], 5); }
  if (gone && a < .16) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - a / .16) + ')'; ctx.fillRect(0, 0, W, H); }
  if (u > R + 1.45) { const k = ease.outBack(prog(u, R + 1.45, R + 1.9)), np = VG.proj(sx + .25, 1.6, 6.25); note(np[0] + 30, np[1] - 190 * k - 20, k, 1); for (let i = 0; i < 5; i++) { const q = ((u - R) * .55 + i * .2) % 1; heart(np[0] - 170 + i * 95, np[1] - 190 - q * 240, 26, (1 - q) * prog(u, R + 2, R + 2.4)); } }
}
// ------------------------------------------------------------------ idea 2: netherite under the tree
function netheriteGag(u, t) {
  const sx = 1.3, cam = camAt(sx, u), OPEN = 1.15, R = C.r2.start - C.i2.start;
  const w = XM.walk(u, t, sx - 3.2, sx - .55), open = ease.out(prog(u, OPEN, OPEN + .45)), helm = u >= 2.6, chest = u >= 3.05;
  const bx = sx + .5;
  XM.world3(W0, t, cam, () => present(bx, 1.42, 6.3, .84, open, 'gold_block', 'red_wool'));
  XM.lightGlows(W0, t);
  XM.shadow(bx, 6.3, .55);
  const bp = VG.proj(bx, 1.95, 6.3);
  if (u > OPEN && u < 3.4) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; XM.glow(bp[0], bp[1], 330, 'rgba(190,120,255,A)', .55 * open * (1 - prog(u, 3.0, 3.4))); ctx.restore(); sparkle(bp[0], bp[1] - 60, u, 18, 190, '220,180,255'); }
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 7 }, lift = 0;
  if (u > .9 && u <= OPEN + .25) pose = XM.mix(pose, XM.pose(t, { lean: 24, armF: [72, 8], armB: [52, 20] }), prog(u, .9, 1.15));
  if (u > OPEN + .25) { pose = XM.pose(t, { lean: -9, armF: [132, 26], armB: [-120, -20], legF: [16, -10], legB: [-16, -6] }); face = { eyes: 'wide', mouth: 'o', look: 6 }; }
  if (u > 3.3) { pose = XM.pose(t, { armF: [96, 128], armB: [-96, -128], lean: -3 }); face = { eyes: 'happy', mouth: 'big', look: 4 }; }
  if (t >= C.r2.start) { const hop = Math.abs(Math.sin((t - C.r2.start) * 7.5)); lift = hop * .34 * (1 - prog(t, C.r2.end - .2, C.r2.end + .4)); pose = XM.pose(t, { armF: [152 + Math.sin(t * 15) * 12, 18], armB: [-152 - Math.sin(t * 15) * 12, -18], legF: [8 + hop * 20, -hop * 44], legB: [-8 - hop * 14, -hop * 40] }); face = { eyes: 'happy', mouth: XM.talk(t, 'r2') === 'o' ? 'open' : 'big', look: 4 }; }
  const m = XM.man(w.x, Z, { t, pose, face, lift, hat: !helm });
  const J = m.J, s = m.s;
  armour(J, s, chest, helm);
  // the pieces float out of the box, then snap on
  for (const [name, t0, snap, dx, target] of [['netherite_helmet', OPEN + .15, 2.6, -90, () => [J.hd[0], J.hd[1] - 14 * s]], ['netherite_chestplate', OPEN + .4, 3.05, 110, () => [(J.sh[0] + J.hip[0]) / 2, (J.sh[1] + J.hip[1]) / 2]]]) {
    if (u < t0 || u >= snap) continue; const up = ease.outBack(prog(u, t0, t0 + .6)), go = ease.in(prog(u, snap - .3, snap)); const fx = bp[0] + dx * up, fy = bp[1] - 330 * up + Math.sin(u * 6 + dx) * 12; const tg = target(); XM.item(name, lerp(fx, tg[0], go), lerp(fy, tg[1], go), lerp(190, 90 * s, go), Math.sin(u * 3 + dx) * .2 * (1 - go)); }
  if (u > 2.6 && u < 3.0) sparkle(J.hd[0], J.hd[1], u * 2, 14, 120, '255,255,255');
  if (u > 3.05 && u < 3.5) sparkle(J.sh[0], J.sh[1] + 40, u * 2, 14, 140, '255,255,255');
  if (helm) XM.tag('NETHERITE!', 600, '#c9a7ff', prog(u, 3.1, 3.4), 8);
}
// ------------------------------------------------------------------ idea 3: everything turns red
function redGag(u, t) {
  const sx = -2.3, cam = camAt(sx, u), R = C.r3.start - C.i3.start;
  const w = XM.walk(u, t, sx - 3.2, sx - .35), wave = prog(u, 1.05, 2.3), sweep = ease.inOut(prog(u, 1.9, 2.6));
  const falls = [[-1.45, 6.9, 2.0], [1.05, 6.5, 2.35], [1.6, 8.2, 2.7], [-.75, 9.0, 3.0]];
  XM.world3(W0, t, cam, () => falls.forEach(([dx, z, t0]) => { if (u < t0) return; const k = u - t0, y = k < .42 ? lerp(8, 1.5, ease.in(k / .42)) : 1.5 + Math.max(0, Math.sin(Math.min(1, (k - .42) / .28) * Math.PI)) * .22; XM.cube(IMG.redstone_block, sx + dx, y, z, 1.0, k < .42 ? k * 3 : 0); }));
  XM.lightGlows(W0, t);
  falls.forEach(([dx, z, t0]) => { if (u > t0 + .42) XM.shadow(sx + dx, z, .6, .25); });
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 3 };
  if (u > .75 && u < 2.2) { pose = XM.mix(pose, XM.pose(t, { armF: [148, 34] }), prog(u, .75, 1.0)); face = { eyes: 'flat', mouth: 'smile', look: 3 }; }
  if (u >= 2.2 && t < C.r3.start) { pose = XM.pose(t, { armF: [40, 30], armB: [-40, 30] }); face = { eyes: 'wide', mouth: 'o', look: Math.sin((u - 2.2) * 5) * 9 }; }
  if (t >= C.r3.start) { const talk = XM.talk(t, 'r3'); face = { eyes: 'flat', mouth: talk || 'flat', look: 2 + Math.sin((t - C.r3.start) * 2.4) * 6 }; pose = XM.pose(t, { armF: [58, 72], armB: [-58, -72] }); }
  // red wave from his hand: the world turns red first, then he does
  const p0 = VG.proj(w.x, 1, Z), hand = [p0[0] + 40, p0[1] - 420];
  XM.snow(t);
  if (wave > 0) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(hand[0], hand[1], ease.in(wave) * 2300 + 20, 0, 7); ctx.fill(); ctx.restore();
    if (wave < 1) { ctx.save(); ctx.strokeStyle = 'rgba(255,120,120,' + (1 - wave) + ')'; ctx.lineWidth = 26; ctx.beginPath(); ctx.arc(hand[0], hand[1], ease.in(wave) * 2300 + 20, 0, 7); ctx.stroke(); ctx.restore(); } }
  const g = Math.round(255 - 195 * sweep);
  const m = XM.man(w.x, Z, { t, pose, face, color: 'rgb(255,' + g + ',' + g + ')' });
  const J = m.J;
  if (u > 1.0 && u < 1.5) { sparkle(J.armF[2][0], J.armF[2][1] - 20, u * 2.5, 12, 90, '255,90,90'); XM.tag('SNAP!', 700, '#ff6b6b', 1 - prog(u, 1.3, 1.5), 8); }
}
function draw(t) {
  setup();
  const TO = C.z0.start;
  let idx = -1; IDEAS.forEach((x, i) => { if (t >= C[x.cue].start - .1) idx = i; });
  if (idx < 0) {                                              // title
    const k0 = ease.inOut(prog(t, 0, 1.8));
    XM.world3(W0, t, { pos: [0, lerp(5.2, 2.9, k0), lerp(-5, -.3, k0)], yaw: 0, pitch: -.055, fov: 58 }, () => VG.draw(VG.parts(W3.creeper({}), { x: 1.55, y: 1, z: 7.6, yaw: -Math.PI * .78 })));
    XM.lightGlows(W0, t);
    const w = XM.walk(t, t, -3.4, -.55, 0, 1.15);
    XM.man(w.x, Z, { t, pose: XM.mix(w.pose, XM.pose(t, { armF: [145 + Math.sin(t * 13) * 18, 25] }), prog(t, 1.0, 1.25)), face: { eyes: 'happy', mouth: 'big', look: 4 } });
    XM.snow(t);
    const k = ease.outBack(prog(t, 0, .4)); ctx.save(); ctx.translate(540, 330); ctx.scale(k, k);
    [['ANIMATING YOUR', 6.5, '#ffffff', -150], ['MINECRAFT', 10, '#ffd23f', -30], ['IDEAS', 10, '#ffffff', 105], ['CHRISTMAS EDITION', 6, '#ff5a5f', 215]].forEach(([s, kk, col, y], i) => mcText(s, 0, y + Math.sin(t * 5 + i) * 4, { k: kk, color: col, outline: true }));
    ctx.restore();
  } else if (t < TO - .1) {
    const x = IDEAS[idx], u = t - C[x.cue].start;
    [creeperGag, netheriteGag, redGag][idx](u, t);
    if (idx < 2) XM.snow(t);
    XM.card(u, x.name, x.text, x.col, 290);
  } else {                                                    // Merry Christmas
    const u = t - TO, cam = { pos: [1.2 + Math.sin(u * .4) * .15, 3.1, -1.6 + u * .12], yaw: 0, pitch: -.02, fov: 58 };
    XM.world3(W0, t, cam);
    XM.lightGlows(W0, t);
    const w = XM.walk(u, t, -2.2, .85, 0, 1.2);
    XM.man(w.x, Z, { t, pose: XM.mix(w.pose, XM.pose(t, { armF: [146 + Math.sin(t * 10) * 18, 24] }), prog(u, 1.2, 1.5)), face: { eyes: 'happy', mouth: XM.talk(t, 'z0') || 'big', look: 2 } });
    XM.snow(t);
    for (const [t0, x, y, col] of [[1.3, 250, 520, '255,90,90'], [2.1, 830, 430, '120,255,140'], [2.9, 520, 640, '255,220,90']]) { const a = u - t0; if (a > 0 && a < 1.1) for (let i = 0; i < 36; i++) { const g = i / 36 * 6.28, d = 260 * ease.out(Math.min(1, a / .6)) * (.6 + (i % 5) * .1); ctx.fillStyle = 'rgba(' + col + ',' + (1 - a / 1.1) + ')'; ctx.fillRect(x + Math.cos(g) * d, y + Math.sin(g) * d + a * a * 90, 13, 13); } }
    const k = ease.outBack(prog(u, 0, .4)); ctx.save(); ctx.translate(540, 300); ctx.scale(k, k); mcText('MERRY', 0, -60, { k: 12, color: '#ff5a5f', outline: true }); mcText('CHRISTMAS!', 0, 80, { k: 10, color: '#7CFF6B', outline: true }); ctx.restore();
    followButton(t, TO + 1.3, 1500, 'FOLLOW + COMMENT!');
  }
  for (const c of [...IDEAS.map(x => C[x.cue].start - .1), TO - .1]) XM.flash(t, c);
  drawCaptions(caps, t, { y: 1660, size: 76, maxW: 940 });
  XM.mark();
}
