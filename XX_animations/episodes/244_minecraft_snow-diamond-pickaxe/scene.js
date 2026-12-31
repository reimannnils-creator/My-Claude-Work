// Episode 244: POV - you mine snow with a diamond pickaxe. Snow blocks drop snowballs only with a shovel. Christmas Eve 3D world.
const E = TL.events, C = TL.cues;
const BX = .6, BZ = 6.4, BX2 = 1.75;                       // the two snow blocks (x), depth
let W0 = null, caps = null;
function setup() {
  if (W0) return;
  W0 = XM.build({ path: false, cabin: [-3, 17], tree: [4, 17], forest: 100, trees: [[-9, 12, 7], [10, 12, 6], [-10, 22, 9], [11, 21, 8]], lanterns: [[-3, 10], [3, 11]], presents: [[2, 1, 13], [5, 1, 12, 'gold_block', 'red_wool'], [3, 1, 12, 'lapis_block', 'white_wool', .8]], bushes: [[-5, 9], [5, 8]] });
  caps = buildCaptions(['s0', 's1', 's2', 's3', 's4', 's5', 's6'].map(k => ({ cue: k, text: { s0: 'Snow! Time for a snowball fight!', s1: 'He digs, and digs, and digs.', s2: 'Where are my snowballs?!', s3: 'Snow needs a shovel. Even a diamond pickaxe drops nothing.', s4: 'Hit like, and he gets a shovel.', s5: 'Ow! Thank you!', s6: 'What should he mine next? Comment below!' }[k] })));
}
// swing of the tool arm while digging: period .42 s, slow lift, fast strike
const swing = (t, t0) => { const k = (((t - t0) / .42) % 1 + 1) % 1; return k < .62 ? ease.inOut(k / .62) : 1 - ease.in((k - .62) / .38); };
const toolAt = (J, s, name, size = 96) => { const h = J.armF[2], el = J.armF[1], a = Math.atan2(h[1] - el[1], h[0] - el[0]); XM.item(name, h[0] + Math.cos(a) * size * s * .32, h[1] + Math.sin(a) * size * s * .32, size * s, a + Math.PI / 4); };
const star = (x, y, r, col) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.stroke(); };
function draw(t) {
  setup();
  const cam = { pos: [.55 + .42 * ease.inOut(prog(t, C.s5.end - .1, E.dig2 + .2)), 2.75, 1.2 + .25 * ease.inOut(prog(t, 0, C.s1.start + 2))], yaw: 0, pitch: -.085, fov: 58 };
  const digging = t >= E.dig && t < E.brk, broke = t >= E.brk, b2broke = t >= E.brk2;
  const crack = digging ? Math.min(9, Math.floor(prog(t, E.dig, E.brk) * 10)) : -1, crack2 = t >= E.dig2 && !b2broke ? Math.min(9, Math.floor(prog(t, E.dig2, E.brk2) * 10)) : -1;
  XM.world3(W0, t, cam, () => {
    const hit = digging && swing(t, E.dig) < .12 ? .02 : 0;
    if (!broke) { XM.cube(IMG.snow, BX + hit, 1.5, BZ, 1.0, 0, [1.02, 1.08, 1.22]); if (crack >= 0) XM.cube(IMG['destroy_' + crack], BX + hit, 1.5, BZ, 1.015); }
    if (!b2broke) { XM.cube(IMG.snow, BX2, 1.5, BZ + .05, 1.0, 0, [1.02, 1.08, 1.22]); if (crack2 >= 0) XM.cube(IMG['destroy_' + crack2], BX2, 1.5, BZ + .05, 1.015); }
    VG.draw(VG.parts(W3.snowGolem({ arm: .7 + Math.sin(t * 5) * .15 }), { x: 2.5, y: 1, z: 11.2, yaw: Math.PI * 1.12, scale: 1.05 }));
  });
  XM.lightGlows(W0, t);
  if (!broke) XM.shadow(BX, BZ, .55, .16);
  if (!b2broke) XM.shadow(BX2, BZ, .55, .16);
  // -------------------------------------------------------- the stickman
  const w = XM.walk(t, t, -2.3, -.4, 0, 1.0), w2 = XM.walk(t, t, -.4, .5, C.s5.end - .05, E.dig2 + .1);
  const x = t < C.s5.end - .05 ? w.x : w2.x;
  let pose = t < C.s5.end - .05 ? w.pose : w2.pose, face = { eyes: 'happy', mouth: 'big', look: 6 }, tool = 'diamond_pickaxe', lift = 0, sq = 0;
  const hold = XM.pose(t, { armF: [46, 46] });
  if (t < .9) pose = Object.assign({}, pose, { armF: [46, 46] });
  else pose = XM.mix(pose, hold, prog(t, .9, 1.2));
  if (digging) { const k = swing(t, E.dig); pose = XM.mix(pose, XM.pose(t, { armF: [lerp(58, 150, k), lerp(8, 45, k)], lean: lerp(13, -4, k), armB: [20 - 40 * k, 30], legF: [16, -14], legB: [-14, -6] }), prog(t, E.dig, E.dig + .15)); face = { eyes: 'flat', mouth: k < .2 ? 'open' : 'flat', look: 6 }; }
  if (broke && t < E.panel) face = { eyes: 'wide', mouth: 'o', look: t > E.brk + .5 ? Math.sin((t - E.brk) * 7) * 9 : 6 };
  if (t >= C.s2.speech[0] - .1 && t < E.panel) pose = XM.mix(pose, XM.pose(t, { armF: [68, 80], armB: [-70, -85], lean: -3 }), prog(t, C.s2.speech[0] - .1, C.s2.speech[0] + .25));
  if (t >= E.panel && t < E.like) face = { eyes: 'flat', mouth: 'frown', look: 3 };
  if (t >= E.like && t < E.bonk) face = { eyes: 'happy', mouth: 'big', look: 2 };
  if (t >= E.bonk) {
    const a = t - E.bonk; tool = 'wooden_shovel';
    sq = a < .5 ? Math.sin(Math.min(1, a / .5) * Math.PI) : 0;
    face = a < .75 ? { eyes: 'x', mouth: 'open' } : { eyes: 'happy', mouth: 'big', look: 6 };
    if (a < .9) pose = XM.mix(pose, XM.pose(t, { lean: -12 + Math.sin(a * 22) * 5, armF: [30, 20], armB: [-30, 20], legF: [22, -34], legB: [-20, -30] }), sq);
    if (t >= C.s5.end - .05 && t < E.dig2) tool = 'wooden_shovel';
  }
  if (t >= E.dig2 && !b2broke) { const k = swing(t, E.dig2); pose = XM.mix(pose, XM.pose(t, { armF: [lerp(52, 135, k), lerp(10, 40, k)], lean: lerp(15, -2, k), armB: [20 - 40 * k, 30] }), prog(t, E.dig2, E.dig2 + .12)); face = { eyes: 'flat', mouth: 'open', look: 6 }; }
  if (b2broke) { tool = null; face = { eyes: 'happy', mouth: 'big', look: 6 }; pose = XM.pose(t, { armF: [120 + Math.sin(t * 12) * 8, 20], armB: [-60, 40] }); }
  if (t >= E.throw - .3 && t < E.q) { const wind = ease.inOut(prog(t, E.throw - .3, E.throw)), rel = ease.out(prog(t, E.throw, E.throw + .16)); let arm = Motion.mix([120, 20], [-150, -35], wind); arm = Motion.mix(arm, [105, 10], rel); pose = XM.pose(t, { armF: arm, armB: [60 - 90 * rel, 20], lean: -8 * wind + 18 * rel, legF: [24, -10], legB: [-20, -8] }); face = { eyes: rel > .5 ? 'happy' : 'flat', mouth: 'big', look: 8 }; }
  if (t >= E.q) { face = { eyes: 'dot', mouth: 'smile', look: 0 }; pose = XM.pose(t, { armF: [150 + Math.sin(t * 9) * 18, 20], armB: [-20, 20] }); }
  const talking = XM.talk(t, 's0') || XM.talk(t, 's2') || XM.talk(t, 's5'); if (talking && face.eyes !== 'x') face.mouth = talking;
  const m = XM.man(x - (t >= E.bonk && t < E.bonk + .5 ? .04 : 0), BZ - .15, { t, pose, face, lift, size: 1 - .13 * sq });
  const J = m.J, s = m.s;
  // -------------------------------------------------------- tool, particles, items
  const blockC = VG.proj(BX, 1.5, BZ), block2C = VG.proj(BX2, 1.5, BZ);
  if (tool && !(t >= E.bonk && t < E.bonk + .55)) toolAt(J, s, tool);
  if (digging) { const n = Math.floor((t - E.dig - .26) / .42), a = (t - E.dig - .26 - n * .42) / .42; if (n >= 0) XM.burst(blockC[0] - 110 * s, blockC[1], a * 1.25, 12, 150 * s, 190 * s, ['#ffffff', '#e8f1ff', '#cfe0f5'], 18 * s); }
  if (crack2 >= 0) { const a = ((t - E.dig2 - .15) / .3) % 1; if (a > 0) XM.burst(block2C[0] - 120 * s, block2C[1], a, 10, 140 * s, 170 * s, ['#ffffff', '#e8f1ff'], 16 * s); }
  if (broke) XM.burst(blockC[0], blockC[1], (t - E.brk) / .7, 34, 330, 380, ['#ffffff', '#e8f1ff', '#cfe0f5'], 46);
  if (b2broke) XM.burst(block2C[0], block2C[1], (t - E.brk2) / .7, 30, 300, 350, ['#ffffff', '#e8f1ff', '#cfe0f5'], 42);
  if (broke && t < E.panel) { const a = (t - E.brk) / 1.6; if (a < 1) mcText('+0 SNOWBALLS', blockC[0], blockC[1] - 130 - a * 120, { k: 5.5, color: '#ffd23f', outline: true, alpha: Math.min(1, 3 * (1 - a)) }); }
  if (digging && t > E.dig + .7) { const kx = 540, ky = 500; ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(kx, ky, 58, 0, 7); ctx.stroke(); ctx.lineCap = 'round'; const a = (t - E.dig) * 7; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + Math.sin(a) * 40, ky - Math.cos(a) * 40); ctx.stroke(); ctx.restore(); mcText('DIGGING AND DIGGING...', kx, ky + 108, { k: 4.6, color: '#fff', outline: true }); }
  // bonk: the shovel falls from above
  if (t >= E.bonk - .42 && t < E.bonk + .55) { const fall = ease.in(prog(t, E.bonk - .42, E.bonk)), up = prog(t, E.bonk, E.bonk + .55); const hx = J.hd[0], hy = J.hd[1] - 70 * s; const sx = up > 0 ? lerp(hx, J.armF[2][0] + 20 * s, up) : hx, sy = up > 0 ? lerp(hy, J.armF[2][1], up) - Math.sin(up * Math.PI) * 190 : lerp(-90, hy, fall); XM.item('wooden_shovel', sx, sy, 130 * s, up * 7 + fall * 3.2); }
  if (t >= E.bonk && t < E.bonk + 1.0) for (let i = 0; i < 4; i++) { const a = (t - E.bonk) * 6 + i * 1.57; star(J.hd[0] + Math.cos(a) * 70 * s, J.hd[1] - 45 * s + Math.sin(a) * 18 * s, 20 * s, '#ffd23f'); }
  // snowballs fly from the broken block to him
  if (b2broke && t < E.throw) for (let i = 0; i < 4; i++) { const k = prog(t, E.brk2 + .05 + i * .1, E.brk2 + .45 + i * .1); if (k >= 1 || k <= 0) continue; const tx = J.sh[0], ty = J.sh[1] + 20 * s; XM.item('snowball', lerp(block2C[0], tx, k), lerp(block2C[1], ty, k) - Math.sin(k * Math.PI) * (170 + i * 45), 70 * s, k * 6); }
  if (b2broke && t < E.q && t > E.brk2 + .45) { const a = prog(t, E.brk2 + .45, E.brk2 + .7); mcText('+4 SNOWBALLS', 640, 640, { k: 6, color: '#7CFF6B', outline: true, alpha: a * (1 - prog(t, E.throw, E.throw + .3)) }); }
  if (b2broke && t > E.brk2 + .5 && t < E.throw + .12) { const h = J.armF[2]; XM.item('snowball', h[0] + 14 * s, h[1] - 8 * s, 66 * s); }
  // thrown at the camera
  if (t >= E.throw + .1 && t < E.splat) { const k = prog(t, E.throw + .1, E.splat); const h = J.armF[2]; XM.item('snowball', lerp(h[0], 560, k), lerp(h[1], 820, k) - Math.sin(k * Math.PI) * 120, 70 + 560 * k * k, k * 5); }
  XM.snow(t);
  // splat on the lens
  if (t >= E.splat) { const a = t - E.splat, al = 1 - prog(t, E.q + .1, E.q + .7); if (al > 0) { const r = rng(44); ctx.save(); ctx.globalAlpha = al * .96; ctx.fillStyle = '#f4f8ff'; const grow = ease.outBack(prog(a, 0, .18)); for (let i = 0; i < 70; i++) { const ang = r() * 6.28, d = Math.pow(r(), .7) * 430 * grow, sz = (46 + r() * 120) * (1 - d / 900); const px = 560 + Math.cos(ang) * d, py = 820 + Math.sin(ang) * d * .85 + a * (r() * 80); ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz); } for (let i = 0; i < 9; i++) { const px = 240 + i * 75 + r() * 30, len = (60 + r() * 220) * ease.out(prog(a, .15, 1.6)); ctx.fillRect(px, 1020 + r() * 60, 26, len); } ctx.restore(); } }
  // -------------------------------------------------------- interface
  if (t < E.brk) { const k = ease.outBack(prog(t, .1, .5)); ctx.save(); ctx.translate(540, 300); ctx.scale(k, k); mcText('POV: YOU MINE', 0, -70, { k: 9, color: '#fff', outline: true }); mcText('SNOW', 0, 70, { k: 15, color: '#bfe4ff', outline: true }); ctx.restore(); }
  if (XM.talk(t, 's0') || (t >= C.s0.speech[0] && t < C.s0.speech[1] + .3)) XM.bubble(J.hd[0] + 40, J.hd[1] - 80 * s, ['Snow!', 'Snowball fight!'], Math.min(1, K(t, C.s0.speech[0])));
  if (t >= C.s2.speech[0] && t < E.panel) XM.bubble(J.hd[0] + 40, J.hd[1] - 80 * s, ['Where are my', 'snowballs?!'], Math.min(1, K(t, C.s2.speech[0])));
  if (t >= C.s5.speech[0] && t < C.s5.speech[1] + .3) XM.bubble(J.hd[0] + 40, J.hd[1] - 80 * s, ['Ow! Thank you!'], Math.min(1, K(t, C.s5.speech[0])));
  if (t >= E.panel && t < E.like - .9) {
    const k = ease.outBack(prog(t, E.panel, E.panel + .35)); ctx.save(); ctx.translate(540, 470); ctx.scale(k, k);
    ctx.fillStyle = 'rgba(16,0,16,.93)'; roundRect(-440, -190, 880, 390, 26); ctx.fill(); ctx.strokeStyle = '#3a1a82'; ctx.lineWidth = 9; roundRect(-432, -182, 864, 374, 20); ctx.stroke();
    mcText('SNOW NEEDS:', 0, -128, { k: 7, color: '#fff' });
    XM.item('wooden_shovel', -220, 26, 180); XM.item('diamond_pickaxe', 220, 26, 180);
    const ok = prog(t, E.panel + .7, E.panel + 1.0), no = prog(t, E.panel + 1.9, E.panel + 2.2);
    ctx.lineCap = 'round'; if (ok > 0) { ctx.strokeStyle = '#5CE08A'; ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(-135, 40); ctx.lineTo(-105, 74); ctx.lineTo(-105 + 75 * ok, 74 - 100 * ok); ctx.stroke(); mcText('SHOVEL', -220, 150, { k: 5.5, color: '#5CE08A' }); }
    if (no > 0) { ctx.strokeStyle = '#FF5A4E'; ctx.lineWidth = 28; ctx.beginPath(); ctx.moveTo(150, -44); ctx.lineTo(150 + 140 * no, -44 + 140 * no); ctx.moveTo(290, -44); ctx.lineTo(290 - 140 * no, -44 + 140 * no); ctx.stroke(); mcText('NOTHING!', 220, 150, { k: 5.5, color: '#FF5A4E' }); }
    ctx.restore();
  }
  if (t >= E.like - .9 && t < E.bonk - .25) {
    const done = t >= E.like, k = ease.outBack(prog(t, E.like - .9, E.like - .55)), pop = done ? 1 + .12 * Math.sin(Math.min(1, (t - E.like) / .25) * Math.PI) : 1;
    ctx.save(); ctx.translate(540, 520); ctx.scale(k * pop, k * pop); ctx.fillStyle = done ? '#3ea6ff' : '#272727'; roundRect(-210, -68, 420, 136, 68); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '900 68px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(done ? 'LIKED!' : 'LIKE', 0, 4); ctx.restore();
    const m1 = ease.inOut(prog(t, E.like - .7, E.like - .05)), cx = lerp(930, 640, m1), cy = lerp(820, 545, m1) + (done && t < E.like + .15 ? 9 : 0); ctx.save(); ctx.translate(cx, cy); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 84); ctx.lineTo(22, 64); ctx.lineTo(38, 100); ctx.lineTo(56, 92); ctx.lineTo(40, 58); ctx.lineTo(70, 56); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  if (t >= E.q) { XM.tag('WHAT NEXT?', 470, '#ffffff', prog(t, E.q, E.q + .3), 10); followButton(t, E.q + .3, 640, 'COMMENT BELOW!'); }
  drawCaptions(caps, t, { y: 1660, size: 76, maxW: 940 });
  XM.mark();
}
const K = (t, t0) => ease.outBack(prog(t, t0, t0 + .28));
