// Episode 41 - "Never walk on powder snow without leather boots". Snow field with a patch of powder snow (looks identical): he sinks, freezes (frost overlay,
// frozen hearts), cannot climb out; then leather boots: he walks across on top. Original textures. Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const GY = 1120, BS = 130, PATCH = [3, 6];                          // ground surface y, block size, patch = columns 3..5, 3 blocks deep
const S = BS * 2 / 222;
function world(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8fc4ee'); g.addColorStop(1, '#cfe6f8'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, w] of [[100, 260, 220], [640, 180, 260], [860, 420, 180]]) { ctx.fillRect(x + Math.sin(t * .3 + x) * 12, y, w, 36); ctx.fillRect(x + 36, y - 28, w * .55, 32); }
  ctx.imageSmoothingEnabled = false;
  for (let c = 0; c < 9; c++) {
    const patch = c >= PATCH[0] && c < PATCH[1];
    for (let r = 0; r < 6; r++) { const y = GY + r * BS; if (patch && r < 3) continue; ctx.drawImage(r === 0 ? tex('snow', BS) : tex('dirt', BS), c * BS, y, BS + 1, BS + 1); }
  }
}
function patchTop(t, alpha) {                                         // the powder snow cells (3 deep): look like snow; outlined once named
  ctx.imageSmoothingEnabled = false;
  for (let c = PATCH[0]; c < PATCH[1]; c++) for (let r = 0; r < 3; r++) { ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(tex('powder', BS), c * BS, GY + r * BS, BS + 1, BS + 1); ctx.restore(); }
  const a = ease.out(prog(t, E.label, E.label + .3)) * (1 - ease.in(prog(t, E.freeze, E.freeze + .5))); if (a > 0 && alpha > .9) { ctx.save(); ctx.strokeStyle = `rgba(62,166,255,${(.55 + .35 * Math.sin(t * 8)) * a})`; ctx.lineWidth = 8; ctx.strokeRect(PATCH[0] * BS, GY, (PATCH[1] - PATCH[0]) * BS, 3 * BS); ctx.restore(); mcText('POWDER SNOW', (PATCH[0] + 1.5) * BS, GY - 300, { k: 6, color: '#3ea6ff', outline: true, alpha: a }); }
}
function bootIcon(x, y, size, a) {
  if (!bootIcon.c) { const c = canvasOf(16, 16), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(tint(IMG.boots, '#a06540'), 0, 0); g.drawImage(IMG.bootsov, 0, 0); bootIcon.c = c; }
  ctx.save(); ctx.globalAlpha = a; ctx.imageSmoothingEnabled = false; ctx.drawImage(bootIcon.c, x - size / 2, y - size / 2, size, size); ctx.restore();
}
function state(t) {                                                   // stickman: x, feet y, pose
  const pose = { lean: 1, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; let x = 120, y = GY, face = { eyes: 'dot', mouth: 'smile', look: 0 }, p = pose, inside = 0, boots = false;
  const stepP = (tt) => { const sw = Math.sin(tt * 9) * 22; return { lean: 3, armF: [sw, 10], armB: [-sw, 12], legF: [sw, 10], legB: [-sw, 10] }; };
  if (t < E.reset) {
    x = t < E.sink - .35 ? lerp(120, PATCH[0] * BS + 30, prog(t, E.walk0, E.sink - .35)) : PATCH[0] * BS + 30 + 40 * prog(t, E.sink - .35, E.sink); if (t < E.sink - .35) p = stepP(t);
    if (t >= E.sink - .2) { const k = ease.out(prog(t, E.sink - .2, E.sink + .7)); y = GY + 2.4 * BS * k; inside = k; p = { lean: 0, armF: [150, 20], armB: [-150, -20], legF: [10, 10], legB: [-10, 10] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
    if (t >= E.freeze) { const sh = Math.sin(t * 40) * 3; p = { lean: 0, armF: [100 + sh, 90], armB: [-100 - sh, -90], legF: [6, 10], legB: [-6, 10] }; face = { eyes: 'flat', mouth: 'frown', look: 0 }; x += sh * .6; }
    if (t >= E.climb) { const jump = Math.max(0, Math.sin((t - E.climb) * 6)); y = GY + 2.4 * BS - jump * 70 * (1 - prog(t, E.climb, E.reset)); p = { lean: -2, armF: [160, 20], armB: [-160, -20], legF: [12, 20], legB: [-12, 20] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  } else {
    boots = true; const w = prog(t, E.walk1, E.walk1 + 3.0); x = lerp(120, W - 140, ease.inOut(w)); p = w > 0 && w < 1 ? stepP(t) : pose; face = { eyes: 'dot', mouth: 'big', look: 3 };
  }
  return { x, y, p, face, inside, boots };
}
function hearts(t, n, frozen) {
  for (let i = 0; i < 10; i++) { const x = 90 + i * 90, sh = frozen ? Math.sin(t * 40 + i) * 2.5 : 0; ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('heart_cont', 72), x, 1760 + sh, 72, 72);
    if (i < n) ctx.drawImage(tex(frozen ? 'heart_froz' : 'heart_full', 72), x, 1760 + sh, 72, 72); }
}
function draw(t) {
  world(t);
  const st = state(t), inPit = st.y > GY + 10;
  patchTop(t, 1);
  const J = whiteStick({ x: st.x, y: st.y, s: S, dir: 1, pose: st.p, face: st.face, faceColor: '#111' });
  if (st.boots) { for (const f of [J.legF[2], J.legB[2]]) { ctx.fillStyle = '#a06540'; ctx.fillRect(f[0] - 6, f[1] - 14, 34, 18); ctx.fillStyle = '#3a2410'; ctx.fillRect(f[0] - 6, f[1] + 2, 34, 4); } }
  if (inPit) { ctx.save(); ctx.globalAlpha = .62; ctx.imageSmoothingEnabled = false; for (let c = PATCH[0]; c < PATCH[1]; c++) for (let r = 0; r < 3; r++) ctx.drawImage(tex('powder', BS), c * BS, GY + r * BS, BS + 1, BS + 1); ctx.restore(); }
  // frost overlay while frozen
  const fz = t >= E.freeze && t < E.reset + .3 ? ease.out(prog(t, E.freeze, E.freeze + .6)) * (1 - prog(t, E.reset, E.reset + .3)) : 0;
  if (fz > 0) { const g = ctx.createRadialGradient(540, 960, 380, 540, 960, 1150); g.addColorStop(0, 'rgba(120,200,255,0)'); g.addColorStop(1, `rgba(150,215,255,${(.7 * fz).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  const n = t < E.sink ? 10 : (t < E.reset ? Math.max(5, 10 - Math.floor((t - E.sink) / .6)) : 10); hearts(t, n, fz > 0);
  // the boots
  if (t >= E.boots && t < E.flash) { const k = ease.outBack(prog(t, E.boots, E.boots + .35)); bootIcon(540, 640, 420 * k, 1); mcText('LEATHER BOOTS', 540, 900, { k: 8, color: '#ffffff', outline: true, alpha: k }); }
  const f = Math.max(prog(t, E.flash - .15, E.flash + .15) * (1 - prog(t, E.flash + .3, E.flash + .6))); if (f > 0) { ctx.fillStyle = `rgba(255,255,255,${f})`; ctx.fillRect(0, 0, W, H); }
  const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, st.x, st.y - 2 * BS - 8, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  const sp = (id, i) => C[id].speech[i], p = (id, i, k) => C[id].pauses[i][k];
  bub(sp('p1', 0) + .1, sp('p1', 1) - .1, ['Normal snow.']); bub(p('p2', 1, 1), p('p2', 2, 0) + .1, ['Whoa!']); bub(p('p2', 2, 1), p('p2', 3, 0) + .15, ['So cold!']); bub(p('p2', 3, 1) + .1, sp('p2', 1) - .1, ["Can't get out!"]);
  bub(p('p4', 0, 1) + 1.2, sp('p4', 1) - .1, ['Easy.']);
  followButton(t, E.follow, 330, 'FOLLOW FOR MORE!');
}
