// Episode 70 - "Never dig straight up under gravel." Side cross-section: he digs up under a gravel layer, the last stone breaks, three gravel blocks fall into the shaft and bury him (hearts drain: suffocation),
// then the second try: a staircase - the gravel falls next to him. Original textures; pure function of t (timing from timeline.json events).
const E = TL.events, C = TL.cues;
const B = 100, WY = 300, NCOL = 11, NROW = 11, F1 = 1100, F2 = 900, SX1 = 550, SX2 = 350, G = 3200;
const caps = buildCaptions([
  { cue: 'g1', text: 'Never dig straight up under gravel.' }, { cue: 'g2', text: 'What could go wrong?' }, { cue: 'g3', text: 'Gravel falls. Inside it, you suffocate.' },
  { cue: 'g4', text: 'Dig stairs instead.' }, { cue: 'g5', text: 'Easy.' }, { cue: 'g6', text: 'Ever been buried in gravel? Comment yes or no, and subscribe!' },
]);
const s2 = t => t >= E.scene2;
const air2 = (c, j) => (c <= 1 && j >= 5 && j <= 7) || (c === 2 && j >= 4 && j <= 6) || (c === 3 && j >= 3 && j <= 5) || (c === 4 && j >= 3 && j <= 4);
function kind(c, j, t) {                                            // 'air' | 'gravel' | 'stone' | 'dirt'
  if (!s2(t)) {
    if (c === 5 && j >= 5 && j <= 7) return 'air';                  // the shaft (3 blocks high) he stands in
    if (c === 5 && j >= 1 && j <= 4 && t >= E.fall) return 'air';   // the last stone is gone, the three gravel blocks above it are drawn as falling / settled blocks
    if (j === 0) return 'dirt';
    return j <= 3 ? 'gravel' : 'stone';
  }
  if (air2(c, j) || (c === 4 && j === 2 && t >= E.fall2) || (c === 4 && j <= 1 && t >= E.fall2)) return 'air';
  if (j <= 1) return 'gravel';
  return 'stone';
}
function holdPick(it, name, a) {
  const rot = Math.atan2(Math.cos(rad(a)), Math.sin(rad(a))) + rad(14);
  ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  const im = tex(name, 150), out = silhouette(im, '#000');
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(out, -15 + dx, -136 + dy);
  ctx.drawImage(im, -15, -136); ctx.restore();
}
function backdrop() {
  ctx.fillStyle = '#10151c'; ctx.fillRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
  const tl = tex('stone', 120); for (let y = 0; y < H; y += 120) for (let x = 0; x < W; x += 120) ctx.drawImage(tl, x, y);
  ctx.fillStyle = 'rgba(6,10,18,.72)'; ctx.fillRect(0, 0, W, H);
}
function world(t) {
  ctx.imageSmoothingEnabled = false; const st = tex('stone', B), gr = tex('gravel', B), di = tex('dirt', B);
  for (let j = 0; j < NROW; j++) for (let c = 0; c < NCOL; c++) {
    const x = c * B, y = WY + j * B, k = kind(c, j, t);
    if (k === 'air') { ctx.fillStyle = '#0b0f16'; ctx.fillRect(x, y, B + 1, B + 1); continue; }
    ctx.drawImage(k === 'gravel' ? gr : (k === 'dirt' ? di : st), x, y, B + 1, B + 1);
    if (k === 'stone') { ctx.fillStyle = 'rgba(20,40,80,.30)'; ctx.fillRect(x, y, B + 1, B + 1); }          // bluish stone, so the grey gravel stands out
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x, y, B + 1, 3); ctx.fillRect(x, y, 3, B + 1);
  }
  ctx.fillStyle = '#000'; ctx.fillRect(0, WY - 5, W, 5); ctx.fillRect(0, WY + NROW * B, W, 5);
}
function crack(t, t0, t1, c, j) { if (t >= t0 && t < t1) ctx.drawImage(tex('crack' + Math.min(9, Math.floor(prog(t, t0, t1) * 10)), B), c * B, WY + j * B, B, B); }
// falling gravel block: starts at row r0 at time ts, lands in row r1; returns [y, landed]
function drop(t, ts, r0, r1) { const y0 = WY + r0 * B, y1 = WY + r1 * B, d = t < ts ? 0 : .5 * G * (t - ts) * (t - ts); return [Math.min(y1, y0 + d), y0 + d >= y1 && t >= ts]; }
function gravelBlock(x, y) { ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('gravel', B), x, y, B + 1, B + 1); ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x, y, B + 1, 3); ctx.fillRect(x, y, 3, B + 1); }
function hearts(t, n, pop) {                                       // 10 hearts, n of them full
  for (let i = 0; i < 10; i++) { const x = 540 - 320 + i * 64, k = i < n ? 1 : 0, s = 1 + (pop ? .25 * Math.max(0, 1 - (t - pop) / .3) : 0);
    ctx.save(); ctx.translate(x + 30, 118); ctx.scale(s, s); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('hcont', 60), -30, -30); if (k) ctx.drawImage(tex('hfull', 60), -30, -30); ctx.restore(); }
}
const sayMC = (t, id, lines, hx, topY) => { const s = C[id].speech; if (t >= s[0] - .05 && t < s[1] + .4) bubble(lines, hx, topY, ease.outBack(prog(t, s[0] - .05, s[0] + .13)) * (1 - prog(t, s[1] + .28, s[1] + .4))); };
function stickFx(t, x, y, a, pose, face, pick) { return whiteStick({ x, y, s: 1.25, dir: 1, pose, face, faceColor: '#111', item: pick ? it => holdPick(it, 'dpick', a) : null }); }
function draw(t) {
  const sec2 = s2(t), shk = shakeOf(t, [[E.fall + .5, 14, 7], [E.fall2 + .45, 10, 8]]);
  backdrop(); ctx.save(); ctx.translate(shk[0], shk[1]);
  world(t);
  let J = null;
  if (!sec2) {
    // ---- scene 1: digging straight up
    const ph = ((t - E.mine0) % .42) / .42, mining = t >= E.mine0 && t < E.fall + .5, a = mining ? lerp(150, 178, ease.in(clamp(ph * 1.5, 0, 1))) : 170;
    crack(t, E.fall - .9, E.fall, 5, 4);
    const wide = t >= E.fall - .05;
    if (t < E.fall + .55) J = stickFx(t, SX1, F1, a, { lean: 0, armF: [a - 30, 30], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] }, wide ? { eyes: 'wide', mouth: 'o', look: 0 } : { eyes: 'flat', mouth: 'big', look: 0 }, true);
    // three gravel blocks fall one after another and fill the shaft where he stands
    [[3, 7, 0], [2, 6, .07], [1, 5, .14]].forEach(([r0, r1, dl]) => { if (t >= E.fall + dl) { const [y] = drop(t, E.fall + dl, r0, r1); gravelBlock(5 * B, y); } });
    if (t >= E.fall + .55) {                                          // waving arm sticks out of the gravel
      const w = Math.sin((t - E.fall) * 7); ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const pts = [[SX1, WY + 5 * B + 6], [SX1 + 16 * w, WY + 5 * B - 52], [SX1 + 38 * Math.sin((t - E.fall) * 7 + 1), WY + 5 * B - 112]];
      for (const [col, lw] of [['#000', 22], ['#fff', 12]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }
      ctx.restore();
    }
  } else {
    // ---- scene 2: stairs
    const ph = ((t - (E.fall2 - .9)) % .42) / .42, mining = t >= E.fall2 - .9 && t < E.fall2 + .1, a = mining ? lerp(105, 150, ease.in(clamp(ph * 1.5, 0, 1))) : 100;
    crack(t, E.fall2 - .9, E.fall2, 4, 2);
    let pose = { lean: 5, armF: [a - 30, 30], armB: [-14, 14], legF: [8, 4], legB: [-8, 4] }, face = { eyes: 'flat', mouth: 'big', look: 4 };
    if (t >= E.fall2 + .1) { const w = Math.sin(t * 8); pose = { lean: 0, armF: [150 + w * 10, 20], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 3 }; }
    J = stickFx(t, SX2, F2, a, pose, face, t < E.fall2 + .1);
    [[1, 4, 0], [0, 3, .08]].forEach(([r0, r1, dl]) => { if (t >= E.fall2 + dl) { const [y] = drop(t, E.fall2 + dl, r0, r1); gravelBlock(4 * B, y); } });
  }
  ctx.restore();
  // ---- fades / flashes
  const fade = Math.max(prog(t, E.scene2 - .25, E.scene2) * (1 - prog(t, E.scene2, E.scene2 + .02)), 1 - prog(t, E.scene2, E.scene2 + .3)) * (t >= E.scene2 - .25 && t < E.scene2 + .3 ? 1 : 0);
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
  // ---- texts
  if (t < 2.3) { const al = 1 - prog(t, 1.9, 2.3); ctx.save(); ctx.globalAlpha *= al; mcText('NEVER DIG UP', 540, 135, { k: 11, color: '#ffffff', outline: true }); mcText('UNDER GRAVEL', 540, 235, { k: 11, color: '#ffff55', outline: true }); ctx.restore(); }
  if (t >= E.fall - .6) { const n = !sec2 ? Math.max(0, 10 - Math.floor(Math.max(0, t - E.drain) / .27)) : 10; hearts(t, t < E.drain ? 10 : n, sec2 ? E.scene2 + .25 : 0); }
  if (t >= E.die && t < E.scene2 - .3) { const k = ease.outBack(prog(t, E.die, E.die + .25)); ctx.save(); ctx.translate(540, 560); ctx.scale(k, k); mcText('SUFFOCATED!', 0, 0, { k: 11, color: '#ff5555', outline: true }); ctx.restore(); }
  if (t >= E.scene2 && t < E.fall2 + .5) { const k = ease.outBack(prog(t, E.scene2 + .1, E.scene2 + .4)) * (1 - prog(t, E.fall2 + .3, E.fall2 + .5)); if (k > 0) { ctx.save(); ctx.translate(540, 480); ctx.scale(k, k); mcText('STAIRS!', 0, 0, { k: 14, color: '#ffff55', outline: true }); ctx.restore(); } }
  sayMC(t, 'g2', ['What could', 'go wrong?'], SX1, F1 - 320);
  if (t >= E.fall + .55 && t < E.die - .2) { const k = ease.outBack(prog(t, E.fall + .6, E.fall + .8)); bubble(['Mmph!'], SX1, WY + 5 * B - 135, k); }
  if (sec2 && J) sayMC(t, 'g5', ['Easy.'], SX2, F2 - 320);
  if (t >= E.fall && t < E.fall + .5) { }
  drawCaptions(caps, t, { y: 1470, size: 56, maxW: 960, hi: '#ffff55', strokeW: 12 });
  commentPrompt(t, E.prompt + .3, 520, { title: 'BURIED IN GRAVEL?', chips: [{ label: 'YES', color: '#2faa3c', size: 52 }, { label: 'NO WAY', color: '#d63a2f', size: 46 }], chipW: 330 });
  subscribeCTA(t, E.sub, 540, 1640, { click: 1.0 });
}
