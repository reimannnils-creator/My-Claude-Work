// Episode 260: a zombie stands in powder snow -> after 22 s it is a Frostbite (Deep Freeze). Leather armor on the zombie stops it.
const E = TL.events, C = TL.cues;
let W0 = null, caps = null;
const BX = 1.15, BZ = 7;                                       // the powder snow block
function setup() {
  if (W0) return;
  IMG.zleather = tint(IMG.leather_armor, '#a56d42'); { const c = canvasOf(16, 16), g = c.getContext('2d'); g.drawImage(tint(IMG.leather_helmet, '#a56d42'), 0, 0); g.drawImage(IMG.leather_helmet_overlay, 0, 0); IMG.leather_cap_icon = c; }
  W0 = XM.build({ path: false, lanterns: [[-4, 10], [5, 10]], trees: [[-7, 13, 7], [7, 14, 8], [-9, 9, 6], [9, 10, 7], [-3, 19, 7], [3, 21, 8]], forest: 90, bushes: [[-4, 12], [4, 13]] });
  caps = buildCaptions([{ cue: 'f0', text: 'What happens to a zombie in powder snow?' }, { cue: 'f1', text: 'A Frostbite! Run!' }, { cue: 'f2', text: 'S-s-so cold!' }, { cue: 'f3', text: 'Ha! Leather armor stops it!' }]);
}
// a zombie (kind 'z') or Frostbite ('f') in the world; o: x, y, z, armR, armL, swing, tint, cap
function mob(o) {
  const parts = W3.frostbite({ img: o.kind === 'z' ? IMG.zombie : IMG.frostbite, zombie: o.kind === 'z', swing: o.swing || 0, armR: o.armR ?? -1.45, armL: o.armL ?? -1.45 });
  if (o.cap) parts.push({ x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0, img: IMG.zleather, inflate: 1 });
  VG.draw(VG.parts(parts, { x: o.x, y: o.y, z: o.z, yaw: o.yaw ?? -Math.PI * .72, scale: 1.0, tint: o.tint }));
}
const snowBlock = () => VG.draw(XM.cubeMesh(IMG.powder_snow, BX, XM.GY + .5, BZ, 1.04, 0, [1.12, 1.16, 1.26]));
const timer = (s, col, label, k) => { if (k <= 0) return; ctx.save(); ctx.globalAlpha = Math.min(1, k); mcText(s + ' s', 540, 330, { k: 17, color: col, outline: true }); mcText(label, 540, 465, { k: 5, color: '#ffffff', outline: true }); ctx.restore(); };
function iceCase(J, m, k, crackK) {                            // the figure is stuck in an ice block (Freezing effect)
  const s = m.s, bw = 190 * s, top = J.headTop - 34 * s, bot = m.p0[1] + 12, x0 = J.hip[0] - bw / 2, y0 = lerp(bot, top, ease.out(k));
  ctx.save(); ctx.globalAlpha = .55; ctx.imageSmoothingEnabled = false; ctx.beginPath(); ctx.rect(x0, y0, bw, bot - y0); ctx.clip(); for (let y = top; y < bot; y += bw) ctx.drawImage(IMG.ice, x0, y, bw, bw); ctx.restore();
  ctx.strokeStyle = '#e6f6ff'; ctx.lineWidth = 8; ctx.strokeRect(x0, y0, bw, bot - y0);
  if (crackK > 0) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x0, top + (bot - top) * .35); ctx.lineTo(x0 + bw * .4 * crackK, top + (bot - top) * .43); ctx.lineTo(x0 + bw * .56 * crackK, top + (bot - top) * .3); ctx.moveTo(x0 + bw, top + (bot - top) * .62); ctx.lineTo(x0 + bw - bw * .5 * crackK, top + (bot - top) * .55); ctx.stroke(); }
}
function sparkle(x, y, t0, t, col = '230,248,255', spread = 220) { const d = (t - t0) / .55; if (d < 0 || d > 1) return; for (let i = 0; i < 18; i++) { ctx.fillStyle = 'rgba(' + col + ',' + (1 - d) + ')'; const r = 30 + spread * ease.out(d) * (.6 + (i % 4) * .14); ctx.fillRect(x + Math.cos(i * .35) * r - 9, y + Math.sin(i * .35) * r * .8 - 9, 18, 18); } }
function draw(t) {
  setup();
  const part2 = t >= E.tip;
  const zoom = part2 ? 0 : ease.inOut(prog(t, E.count - .6, E.count + 1.2)) - ease.inOut(prog(t, E.conv + .9, E.conv + 2.0));
  const cam = { pos: [.1 + zoom * .55, 3.05 - zoom * .2, -.35 + zoom * 1.5], yaw: 0, pitch: -.045, fov: 58 };
  if (!part2) return act1(t, cam);
  act2(t, cam);
}
// ------------------------------------------------------------------ act 1: the conversion and the attack
function act1(t, cam) {
  const conv = t >= E.conv, cnt = prog(t, E.count, E.conv - .12), shake = !conv ? cnt : 0;
  const sink = ease.in(prog(t, E.sink - .35, E.sink + .15));
  // the mob: walks onto the block, sinks in, converts, walks to the figure and hits it
  const stepOn = Motion.travel(t, 0, E.sink - .35, .15);
  let zx = lerp(BX + 2.4, BX, stepOn.p), zy = lerp(XM.GY + 1, XM.GY, sink), zz = BZ, swing = Math.sin(stepOn.p * 12) * .5 * stepOn.amt, armR = -1.45 + Math.sin(t * 3) * .06, armL = -1.45 - Math.sin(t * 3) * .06;
  if (stepOn.p < .72) zy = XM.GY + Math.min(1, stepOn.p / .72) * 1.0; else if (sink <= 0) zy = XM.GY + 1;
  const out = ease.out(prog(t, E.conv, E.conv + .45)); if (conv) zy = lerp(XM.GY, XM.GY + 1, out);
  const wm = prog(t, E.walk, E.melee - .1);
  if (t >= E.walk) { zx = lerp(BX, .05, ease.inOut(wm)); zy = lerp(XM.GY + 1, XM.GY, ease.in(prog(wm, .05, .35))); zz = lerp(BZ, 6.3, wm); swing = Math.sin(wm * 14) * .55 * (wm < 1 ? 1 : 0); }
  const wind = prog(t, E.throw - .35, E.throw), rel = prog(t, E.throw, E.throw + .14), back = prog(t, E.throw + .4, E.throw + .7);
  if (conv) { armR = lerp(armR, -2.9, ease.inOut(wind)); armR = lerp(armR, -1.0, ease.out(rel)); armR = lerp(armR, -1.45, back); }
  const hitw = prog(t, E.melee - .3, E.melee - .05), hitd = prog(t, E.melee - .05, E.melee + .1);
  if (t > E.melee - .3) { armR = lerp(lerp(-1.45, -2.8, hitw), -.5, ease.out(hitd)); armL = lerp(lerp(-1.45, -2.6, hitw), -.6, ease.out(hitd)); }
  const jx = Math.sin(t * 62) * .05 * shake;
  const cold = conv ? 1 : cnt, tintZ = conv ? null : [1 - .38 * cold, 1 - .12 * cold, 1 + .45 * cold];
  XM.world3(W0, t, cam, () => {
    snowBlock();
    mob({ kind: conv ? 'f' : 'z', x: zx + jx, y: zy, z: zz, armR: armR + Math.sin(t * 40) * .1 * shake, armL: armL - Math.sin(t * 43) * .1 * shake, swing, tint: tintZ || undefined });
  });
  XM.lightGlows(W0, t);
  if (t >= E.walk + .5) XM.shadow(zx, zz, .42);
  // ------------------------------------------------------------ the figure
  let mx = -1.2, mz = 6.4, pose = XM.pose(t, { armF: [30, 30] }), face = { eyes: 'happy', mouth: 'smile', look: 7 }, lift = 0;
  if (t >= E.count) { const k = ease.inOut(prog(t, E.count, E.count + .5)); pose = XM.mix(pose, XM.pose(t, { lean: -7, armF: [100, 75], armB: [70, 85] }), k); face = { eyes: 'wide', mouth: cnt > .6 ? 'o' : 'flat', look: 9 }; }
  if (conv) { pose = XM.pose(t, { lean: -10, armF: [150 + Math.sin(t * 18) * 15, 30], armB: [-150 - Math.sin(t * 18) * 15, -30], legF: [16, -14], legB: [-18, -8] }); face = { eyes: 'wide', mouth: 'open', look: 9 }; lift = Math.abs(Math.sin((t - E.conv) * 8)) * .18 * (1 - prog(t, E.conv + .2, E.conv + 1.2)); }
  if (t >= E.throw - .4) { const run = Motion.travel(t, E.throw - .4, E.hit + .05, .15); mx = lerp(-1.2, -1.45, run.p); pose = Motion.move(t, run.p * 1.6, run.amt); face = { eyes: 'wide', mouth: 'o', look: -8 }; }
  if (t >= E.hit) { const k = 1 - prog(t, E.hit, E.hit + .6); pose = XM.pose(t, { lean: -16 * k, armF: [40 + 80 * k, 30], armB: [-30 - 60 * k, 20] }); face = k > .25 ? { eyes: 'x', mouth: 'o' } : { eyes: 'wide', mouth: 'frown', look: 9 }; lift = Math.sin(Math.PI * prog(t, E.hit, E.hit + .35)) * .2; mx = -1.45; }
  const frozen = t >= E.melee;
  if (frozen) { pose = XM.pose(3, { lean: 8, armF: [62, 122], armB: [50, 128], legF: [8, -14], legB: [-6, -14] }); face = { eyes: 'wide', mouth: XM.talk(t, 'f2') || 'flat' }; }
  const m = XM.man(mx + (frozen ? Math.sin(t * 58) * .018 : 0), mz, { t: frozen ? 3 : t, pose, face, lift, hat: false });
  const J = m.J, s = m.s;
  // the ice ball from the Frostbite's hand to the figure
  if (t >= E.throw && t < E.hit) { const hand = VG.proj(zx - .4, zy + 1.75, zz - .3), k = prog(t, E.throw, E.hit), x = lerp(hand[0], J.hd[0], k), y = lerp(hand[1], J.hd[1], k) - Math.sin(k * Math.PI) * 190;
    for (let i = 1; i < 6; i++) { const q = Math.max(0, k - i * .06); ctx.fillStyle = 'rgba(220,245,255,' + (.8 - i * .12) + ')'; ctx.fillRect(lerp(hand[0], J.hd[0], q) - 7, lerp(hand[1], J.hd[1], q) - Math.sin(q * Math.PI) * 190 - 7, 14, 14); }
    XM.item('ice_ball', x, y, 92, k * 9); }
  sparkle(J.hd[0], J.hd[1], E.hit, t); sparkle(J.hip[0], J.hip[1] - 60 * s, E.melee, t, '170,220,255', 280);
  const frz = prog(t, E.melee, E.melee + .3);
  if (frozen) { ctx.fillStyle = 'rgba(80,140,255,' + .55 * frz + ')'; ctx.beginPath(); ctx.arc(J.hd[0], J.hd[1], 25 * s, 0, 7); ctx.fill(); iceCase(J, m, frz, prog(t, E.tip - .5, E.tip)); }
  // snow in the air, frost at the screen edge
  XM.snow(t, conv ? 2.2 : 1);
  const vig = conv ? .28 + .4 * prog(t, E.melee, E.melee + .3) : .5 * cnt;
  const g = ctx.createRadialGradient(W / 2, H / 2, 520, W / 2, H / 2, 1120); g.addColorStop(0, 'rgba(225,245,255,0)'); g.addColorStop(1, 'rgba(225,245,255,' + vig + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  sparkle(VG.proj(BX, XM.GY + 2, BZ)[0], VG.proj(BX, XM.GY + 1.9, BZ)[1], E.conv, t, '255,255,255', 420);
  XM.flash(t, E.conv, .18);
  // ------------------------------------------------------------ texts
  if (t < E.count) { const k = ease.outBack(prog(t, 0, .35)); ctx.save(); ctx.translate(540, 300); ctx.scale(k, k); mcText('ZOMBIE IN', 0, -60, { k: 9.5, color: '#ffffff', outline: true }); mcText('POWDER SNOW?', 0, 55, { k: 9.5, color: '#9fd8ff', outline: true }); ctx.restore(); }
  else if (!conv) timer(Math.round(cnt * 22), cnt > .8 ? '#9fd8ff' : '#ffd23f', 'IN POWDER SNOW', 1);
  else if (t < E.melee) { const k = ease.outBack(prog(t, E.conv, E.conv + .35)); ctx.save(); ctx.translate(540, 310); ctx.scale(k, k); mcText('FROSTBITE!', 0, -40, { k: 12, color: '#9fd8ff', outline: true }); mcText('NEW ZOMBIE IN DEEP FREEZE', 0, 80, { k: 4.6, color: '#ffffff', outline: true }); ctx.restore(); }
  else { const k = ease.outBack(prog(t, E.melee, E.melee + .3)); ctx.save(); ctx.translate(540, 310); ctx.scale(k, k); mcText('FREEZING!', 0, -40, { k: 12, color: '#9fd8ff', outline: true }); mcText('ITS HITS FREEZE YOU', 0, 80, { k: 5, color: '#ffffff', outline: true }); ctx.restore(); }
  drawCaptions(caps, t, { y: 1600, size: 78, maxW: 940 });
  XM.mark();
}
// ------------------------------------------------------------------ act 2: the leather cap
function act2(t, cam) {
  const stepOn = Motion.travel(t, E.tip + .1, E.tip + .85, .15), sink = ease.in(prog(t, E.tip + .75, E.tip + 1.15));
  const zx = lerp(BX + 2.6, BX, stepOn.p); let zy = stepOn.p < .72 ? XM.GY + stepOn.p / .72 : XM.GY + 1; zy = lerp(zy, XM.GY, sink);
  const capped = t >= E.capon, safe = t >= E.safe;
  XM.world3(W0, t, cam, () => {
    snowBlock();
    mob({ kind: 'z', x: zx, y: zy, z: BZ, swing: Math.sin(stepOn.p * 12) * .5 * stepOn.amt, armR: -1.45 + Math.sin(t * 3) * .06, armL: safe ? -2.7 + Math.sin(t * 9) * .25 : -1.45 - Math.sin(t * 3) * .06, cap: capped, yaw: -Math.PI * .72 });
  });
  XM.lightGlows(W0, t);
  const wind = prog(t, E.cap - .4, E.cap), thr = prog(t, E.cap, E.cap + .15);
  let pose = XM.pose(t, { armF: [70, 40] }), face = { eyes: 'dot', mouth: 'smile', look: 8 };
  if (t > E.cap - .4) pose = XM.pose(t, { lean: lerp(lerp(0, -10, wind), 12, thr), armF: [lerp(lerp(70, -60, wind), 130, ease.out(thr)), 25], armB: [30, 30], legF: [14, -6], legB: [-12, -4] });
  if (capped) { pose = XM.pose(t, { armF: [30, 30] }); face = { eyes: 'wide', mouth: 'flat', look: 9 }; }
  if (safe) { pose = XM.pose(t, { armF: [118 + Math.sin(t * 13) * 16, 25], armB: [-118 - Math.sin(t * 13) * 16, -25] }); face = { eyes: 'happy', mouth: XM.talk(t, 'f3') || 'big', look: 6 }; }
  const m = XM.man(-1.2, 6.4, { t, pose, face, lift: safe ? Math.abs(Math.sin((t - E.safe) * 7)) * .16 * (t < E.end ? 1 : 0) : 0, hat: false });
  const J = m.J, s = m.s;
  if (t < E.cap) XM.item('leather_cap_icon', J.armF[2][0] + 10 * s, J.armF[2][1] - 24 * s, 110 * s, -.2);
  else if (t < E.capon) { const k = prog(t, E.cap, E.capon), head = VG.proj(BX - .05, XM.GY + 1.55, BZ), x = lerp(J.armF[2][0], head[0], k), y = lerp(J.armF[2][1], head[1], k) - Math.sin(k * Math.PI) * 300; XM.item('leather_cap_icon', x, y, 120, k * 6.28); }
  const hp = VG.proj(BX, zy + 2.2, BZ); sparkle(hp[0], hp[1], E.capon, t, '255,210,150', 120);
  XM.snow(t, 1);
  XM.flash(t, E.tip, .18);
  if (t < E.count2) { const k = ease.outBack(prog(t, E.tip + .05, E.tip + .4)); ctx.save(); ctx.translate(540, 310); ctx.scale(k, k); mcText('THE TRICK:', 0, -55, { k: 7, color: '#ffffff', outline: true }); mcText('LEATHER!', 0, 55, { k: 12, color: '#e9a15f', outline: true }); ctx.restore(); }
  else if (!safe) timer(Math.round(prog(t, E.count2, E.safe) * 22), '#ffd23f', 'IN POWDER SNOW', 1);
  else if (t < E.end) { const k = ease.outBack(prog(t, E.safe, E.safe + .35)); ctx.save(); ctx.translate(540, 310); ctx.scale(k, k); mcText('STILL A', 0, -55, { k: 9, color: '#7CFF6B', outline: true }); mcText('NORMAL ZOMBIE!', 0, 55, { k: 8.5, color: '#7CFF6B', outline: true }); ctx.restore(); }
  else { const k = ease.outBack(prog(t, E.end, E.end + .35)); ctx.save(); ctx.translate(540, 300); ctx.scale(k, k); ctx.fillStyle = 'rgba(16,0,16,.8)'; roundRect(-470, -110, 940, 230, 22); ctx.fill(); mcText('WHAT SHOULD', 0, -45, { k: 7, color: '#ffffff', outline: true }); mcText('WE TEST NEXT?', 0, 50, { k: 7, color: '#ffd23f', outline: true }); ctx.restore(); followButton(t, E.end + .3, 1480, 'COMMENT!'); }
  drawCaptions(caps, t, { y: 1660, size: 76, maxW: 940 });
  XM.mark();
}
