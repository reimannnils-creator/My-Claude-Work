// Episode 30 - "POV: you forgot your pickaxe at spawn" (Minecraft stickman sketch).
// He finds diamonds, has no pickaxe, punches the ore with his bare hands: without the right tool the break time is hardness x 5
// (diamond ore: 3.0 x 5 = 15 s) and nothing drops.  Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const GY = 1450, BLK = 150, S = 1.36, OX = 760;                       // ground line, block size, stickman scale, x of the ore wall
const HARD = 3.0, BREAK_S = HARD * 5;                                  // diamond ore hardness, seconds by hand (not harvestable: x5)
console.assert(BREAK_S === 15 && 1.5 * 5 === 7.5);
const STAND = 520, Z0 = 1.3;

let BG = null;
function buildBG() {
  const c = canvasOf(W, H), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  for (let y = 0; y < H; y += BLK) for (let x = 0; x < W + BLK; x += BLK) {                   // dark back wall of the cave
    g.drawImage(tex('stone', 128), x, y, BLK + 1, BLK + 1); g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(x, y, BLK + 1, BLK + 1);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, y, BLK + 1, 3);
  }
  const solid = (x, y) => { g.drawImage(tex('stone', 128), x, y, BLK + 1, BLK + 1); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, y, BLK + 1, BLK + 1); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3; g.strokeRect(x, y, BLK, BLK); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, y, BLK, 3); };
  for (let x = 0; x < W + BLK; x += BLK) { for (let y = GY; y < H; y += BLK) solid(x, y); for (let y = GY - 3 * BLK - BLK * 2; y < GY - 3 * BLK; y += BLK) solid(x, y); }   // floor and ceiling
  for (let y = GY - 3 * BLK; y < GY; y += BLK) for (let x = OX; x < W + BLK; x += BLK) if (y !== GY - BLK || x !== OX) solid(x, y);    // end wall (the ore is cut out)
  const v = g.createLinearGradient(0, GY - 3 * BLK, 0, GY); v.addColorStop(0, 'rgba(0,0,0,.35)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(0, GY - 3 * BLK, OX, 3 * BLK);
  return c;
}
function lighting(t) {
  const fl = .9 + .06 * Math.sin(t * 9) + .04 * Math.sin(t * 23 + 1);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of [[250, GY - 260], [640, GY - 270]]) { const gl = ctx.createRadialGradient(x, y, 10, x, y, 420); gl.addColorStop(0, `rgba(255,170,60,${(.4 * fl).toFixed(3)})`); gl.addColorStop(1, 'rgba(255,120,20,0)'); ctx.fillStyle = gl; ctx.fillRect(x - 420, y - 420, 840, 840); }
  ctx.restore(); ctx.imageSmoothingEnabled = false;
  for (const [x, y] of [[250, GY - 260], [640, GY - 270]]) ctx.drawImage(tex('torch', 128), x - 45, y - 60, 90, 90);
}
const IDLE = { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
function hostX(t) { return t < E.see ? lerp(-140, STAND, ease.out(prog(t, 0, E.see))) : STAND; }
function hostLook(t) {
  const x = hostX(t), w = Math.sin(t * 9), moving = t < E.see - .05;
  let pose = Object.assign({}, IDLE, { lean: 2 + Math.sin(t * 2) }), face = { eyes: 'dot', mouth: 'smile', look: 5 };
  const inw = (a, b) => t >= a && t < b;
  if (moving) pose = { lean: 5, air: Math.abs(w) * 3, armF: [12 + w * 28, 18], armB: [-12 - w * 28, 18], legF: [w * 30, 0], legB: [-w * 30, 0] };
  else if (inw(E.see - .05, E.pat - .1)) { const hop = Math.abs(Math.sin((t - E.see) * 8)) * 14 * (1 - prog(t, E.see + .8, E.see + 1.6)); pose = { lean: 0, air: hop, armF: [165, 4], armB: [-165, -4], legF: [10, 0], legB: [-10, 0] }; face = { eyes: 'happy', mouth: 'big', look: 6 }; }
  else if (inw(E.pat - .1, E.punch0 - .8)) { const p = Math.sin(t * 14) * 8; pose = { lean: 4, armF: [14 + p, 92], armB: [-14 - p, 92], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  else if (inw(E.punch0 - .8, E.punch0)) { const k = ease.out(prog(t, E.punch0 - .8, E.punch0 - .3)); pose = { lean: 6 * k, armF: [lerp(14, 70, k), 60 * (1 - k)], armB: [-30, 40], legF: [10, 0], legB: [-14, 0] }; face = { eyes: 'flat', mouth: 'flat', look: 7 }; }
  else if (inw(E.punch0, E.brk + .25)) {                                  // punching: a swing every 0.42 s
    const ph = ((t - E.punch0) % .42) / .42, sw = ph < .35 ? ease.out(ph / .35) : 1 - (ph - .35) / .65 * .9;
    pose = { lean: 10 + 4 * sw, air: 0, armF: [lerp(40, 108, sw), lerp(40, 4, sw)], armB: [-40, 30], legF: [18, 0], legB: [-20, 0] };
    face = t < E.punch0 + 2 ? { eyes: 'flat', mouth: 'flat', look: 8 } : { eyes: 'wide', mouth: 'o', look: 8 };
  } else if (inw(E.brk + .25, E.spawn - .2)) { pose = { lean: -4, armF: [14, 60], armB: [-14, 40], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'flat', look: 6 }; }
  else if (t >= E.spawn - .2) { pose = { lean: 0, armF: [10, 90], armB: [-10, 90], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'flat', mouth: 'frown', look: -9 }; }
  return { x, pose, face };
}
function draw(t) {
  if (!BG) BG = buildBG();
  const prgs = prog(t, E.punch0, E.brk), stage = t >= E.brk ? 10 : Math.min(9, Math.floor(prgs * 10));
  const shk = shakeOf(t, [[E.brk, 14, 8]]), pulse = t >= E.punch0 && t < E.brk ? Math.sin(((t - E.punch0) % .42) / .42 * Math.PI) * 3 : 0;
  const zoom = Z0 * (1 + .08 * ease.inOut(prog(t, E.punch0 - .5, E.brk)) * (1 - prog(t, E.brk + .3, E.brk + 1.2)));
  const sx = x => 540 + (x - 540) * zoom, sy = y => 1300 + (y - 1300) * zoom, oreX = sx(OX + BLK / 2), oreY = sy(GY - BLK / 2);
  ctx.save(); ctx.translate(540 + shk[0] + pulse * 0, 1300 + shk[1]); ctx.scale(zoom, zoom); ctx.translate(-540, -1300);
  ctx.drawImage(BG, 0, 0); lighting(t);
  // the ore (until it breaks), with the destroy stages on top
  ctx.imageSmoothingEnabled = false;
  if (t < E.brk) {
    ctx.drawImage(tex('ore', 128), OX, GY - BLK, BLK + 1, BLK + 1); ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(OX, GY - BLK, BLK + 1, BLK + 1);
    if (t >= E.punch0 && stage < 10) { ctx.globalAlpha = .9; ctx.drawImage(tex('ds' + stage, 128), OX, GY - BLK, BLK + 1, BLK + 1); ctx.globalAlpha = 1; }
    if (t < E.punch0 + .3 || t < E.glint + .8) sparkles(OX + BLK / 2, GY - BLK / 2, t, 4, 8, 130, '#9fe8ff');
  } else {
    ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.fillRect(OX, GY - BLK, BLK + 1, BLK + 1); blast(OX + BLK / 2, GY - BLK / 2, E.brk, t, [tex('stone', 60), tex('ore', 60)], 6);
  }
  // sparks on every hit
  if (t >= E.punch0 && t < E.brk) { const ph = ((t - E.punch0) % .42) / .42; if (ph > .3 && ph < .55) { ctx.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { const a = -2.4 + i * .5, d = 20 + (ph - .3) * 260; ctx.fillRect(OX - 6 + Math.cos(a) * d, GY - BLK / 2 + Math.sin(a) * d, 8, 8); } } }
  const h = hostLook(t), J = whiteStick({ x: h.x, y: GY - 2, s: S, dir: 1, pose: h.pose, face: h.face, faceColor: '#111' });
  ctx.restore();
  const vg = ctx.createRadialGradient(540, 900, 520, 540, 900, 1300); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.5)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // title (POV) and bubbles
  const k = .88 + .12 * ease.outBack(prog(t, 0, .4)); ctx.save(); ctx.translate(540, 250); ctx.scale(k, k); mcText('POV: you forgot your pickaxe', 0, 0, { k: 5.2, color: '#ffffff', outline: true }); mcText('at spawn', 0, 62, { k: 5.2, color: '#ffd84a', outline: true }); ctx.restore();
  const hdS = [sx(J.hd[0]), sy(J.hd[1])], topS = sy(J.headTop);
  const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, hdS[0], topS - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  const p = (id, i, s) => C[id].pauses[i][s], sp = (id, s) => C[id].speech[s];
  bub(sp('b1', 0) - .02, p('b1', 0, 0) + .1, ['Diamonds!']); bub(p('b1', 0, 1), sp('b1', 1) + .4, ['Right there!']);
  bub(sp('b2', 0) - .02, p('b2', 0, 0) + .15, ['Wait.']); bub(p('b2', 0, 1), sp('b2', 1) + .4, ['Where is my pickaxe?']);
  bub(sp('b3', 0) - .02, p('b3', 0, 0) + .15, ['Fine.']); bub(p('b3', 0, 1), sp('b3', 1) + .5, ["I'll use my hands."]);
  bub(sp('b4', 0) - .02, p('b4', 0, 0) + .2, ['Come on...']); bub(p('b4', 0, 1) - .05, sp('b4', 1) + .6, ['come on...']);
  bub(sp('b5', 0) - .02, p('b5', 0, 0) + .15, ['It dropped...']); bub(p('b5', 0, 1), sp('b5', 1) + .6, ['nothing.']);
  bub(sp('b6', 0) - .02, p('b6', 0, 0) + .15, ['My pickaxe is still at spawn.']);
  // thought of the pickaxe far away at spawn
  if (t >= E.think && t < E.punch0 - .6) {
    const a = ease.outBack(prog(t, E.think, E.think + .35)) * (1 - prog(t, E.punch0 - .9, E.punch0 - .6)); ctx.save(); ctx.translate(300, 700); ctx.scale(a, a);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 7; roundRect(-170, -120, 340, 240, 60); ctx.fill(); ctx.stroke();
    ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('pick', 128), -140, -78, 120, 120); ctx.drawImage(tex('craft', 128), 20, -60, 110, 110);
    text('at spawn', 0, 78, { size: 44, color: '#111', weight: '800' }); ctx.restore();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(hdS[0] - 90 + i * 22, topS - 150 + i * 36 + 60, 22 - i * 5, 0, 7); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  // timer + tooltip while punching
  if (t >= E.punch0 - .2 && t < E.nothing + 2) {
    const sec = BREAK_S * prgs, a = ease.out(prog(t, E.punch0 - .2, E.punch0 + .2));
    ctx.save(); ctx.globalAlpha *= a; mcText(sec.toFixed(1) + ' s', oreX, oreY - 230, { k: 9, color: sec >= BREAK_S ? '#7CFF6B' : '#ffffff', outline: true }); ctx.restore();
    tooltip(t, E.punch0 - .2, E.nothing + 2, 700, 470, 'Diamond Ore', [['Break time by hand: ' + BREAK_S + ' s', '#aaaaaa'], [t >= E.brk ? 'Drops: nothing' : 'Needs: Iron Pickaxe', '#ff5555']]);
  }
  if (t >= E.nothing) { const k2 = ease.outBack(prog(t, E.nothing, E.nothing + .25)); mcText('+0', oreX, oreY + 10 - (t - E.nothing) * 55, { k: 11 * k2, color: '#ff4040', outline: true, alpha: 1 - prog(t, E.nothing + 1.2, E.nothing + 1.8) }); }
  if (t >= E.spawn) {                                                    // far away: spawn
    const a = ease.out(prog(t, E.spawn, E.spawn + .5)); ctx.save(); ctx.globalAlpha *= a; mcText('<  SPAWN', 250, 600, { k: 8, color: '#ffd84a', outline: true });
    ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 8; ctx.setLineDash([20, 16]); ctx.beginPath(); ctx.moveTo(440, 600); ctx.lineTo(30, 600); ctx.stroke(); ctx.restore();
  }
  followButton(t, E.follow, 820, 'FOLLOW FOR MORE!');
}
