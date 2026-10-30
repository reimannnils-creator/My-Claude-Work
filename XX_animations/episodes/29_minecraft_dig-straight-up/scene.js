// Episode 29 - "Never dig straight up!" (Minecraft stickman sketch).
// He pillars up inside stone (mine the block above, jump, place a block under his feet), the fifth block opens a lava lake,
// he places three blocks above his head - into the lava - and ends up sealed in a stone column that sticks into the lake.
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const B0 = 130, FEETY = 1250, XC = 540;
const LAKE = 7;                                                   // lava starts at height 7 (the block row 6 is the last stone block)
const NC = 4;                                                     // dig-and-pillar cycles
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));

// ------------------------------------------------------------------ state of the climb
const cycT = k => E.cyc0 + k * E.cyc_dt;
function cycle(t) {                                                // which cycle, and where inside it (0..1)
  const k = clampN(Math.floor((t - E.cyc0) / E.cyc_dt), 0, NC - 1), f = clampN((t - cycT(k)) / E.cyc_dt, 0, 1);
  return { k, f, done: t >= E.cyc0 + NC * E.cyc_dt };
}
function hBase(t) {                                                // feet height without the jump arc
  if (t < E.cyc0) return 0; let h = 0;
  for (let k = 0; k < NC; k++) h += ease.inOut(prog(t, cycT(k) + .6 * E.cyc_dt, cycT(k) + .92 * E.cyc_dt));
  return h;
}
function hFeet(t) {
  let h = hBase(t);
  for (let k = 0; k < NC; k++) { const p = prog(t, cycT(k) + .6 * E.cyc_dt, cycT(k) + .92 * E.cyc_dt); if (p > 0 && p < 1) h += .5 * Math.sin(p * Math.PI); }
  return h;
}
const brokeAbove = t => { if (t < E.cyc0) return 0; const c = cycle(t); return t >= E.cyc0 + NC * E.cyc_dt ? 1 : c.f >= .55 && c.f < .6 ? 1 : 0; };
const placedBlocks = t => { let n = 0; for (let k = 0; k < NC; k++) if (t >= cycT(k) + .9 * E.cyc_dt) n++; return n; };
function zoomAt(t) { return lerp(1, .42, ease.inOut(prog(t, E.zoom0, E.zoom1))); }

// ------------------------------------------------------------------ world drawing
let LAVAT = null;
function drawWorld(t) {
  const z = zoomAt(t), B = B0 * z, hc = hBase(t), yOf = h => FEETY - (h - hc) * B, xOf = c => XC + (c - .5) * B;
  const rTop = Math.ceil(hc + FEETY / B) + 1, rBot = Math.floor(hc - (H - FEETY) / B) - 1, placed = placedBlocks(t), airTop = hc + 2;
  const lakeA = ease.out(prog(t, E.lastbreak - .05, E.lastbreak + .45));
  const cobbleAbove = r => (t >= E.place1 && r === 6) || (t >= E.place2 && r === 7) || (t >= E.place3 && r === 8);
  ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let r = rBot; r <= rTop; r++) for (let c = -9; c <= 9; c++) {
    const x = xOf(c), y = yOf(r + 1); if (x > W || x + B < 0) continue;
    if (c === 0) {
      if (r >= LAKE && !cobbleAbove(r)) { /* lava lake in the shaft column: drawn with the lake below */ }
      if (r >= 0 && r < placed) { ctx.drawImage(tex('cobble', 128), x, y, B + 1, B + 1); outline(x, y, B); continue; }                   // the pillar
      if (cobbleAbove(r)) { ctx.drawImage(tex('cobble', 128), x, y, B + 1, B + 1); outline(x, y, B); continue; }
      if (r >= Math.floor(hc) && r < (t >= E.lastbreak ? 7 : Math.floor(hc) + 2 + brokeAbove(t)) && r >= placed && r < 7) { airCell(x, y, B); continue; }   // the shaft (air)
    }
    ctx.drawImage(tex('stone', 128), x, y, B + 1, B + 1); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(x, y, B + 1, B + 1); outline(x, y, B);
    if (r >= LAKE && lakeA > 0) { ctx.save(); ctx.globalAlpha = lakeA; lavaCell(t, x, y, B, r); ctx.restore(); }
  }
  // lava running down the shaft after the last block broke
  if (t >= E.lava0 && t < E.place1) {
    const front = lerp(7, 6, ease.in(prog(t, E.lava0, E.reach))), x = xOf(0), y0 = yOf(7), y1 = yOf(front);
    for (let r = 6; r >= 6 && r < 7; r++) lavaCell(t, x, y1, B, 6, y0 - y1);
  }
  // destroy stages on the block above his head
  const c = cycle(t), blockRow = t >= E.cyc0 + NC * E.cyc_dt ? 6 : c.k + 2;
  const stageP = t < E.cyc0 + NC * E.cyc_dt ? prog(c.f, .05, .55) : prog(t, E.cyc0 + NC * E.cyc_dt - .05, E.lastbreak);
  if (t >= E.cyc0 && t < E.lastbreak && stageP > 0 && stageP < 1 && !(t < E.cyc0 + NC * E.cyc_dt && c.f >= .55)) { ctx.globalAlpha = .9; ctx.drawImage(tex('ds' + Math.min(9, Math.floor(stageP * 10)), 128), xOf(0), yOf(blockRow + 1), B + 1, B + 1); ctx.globalAlpha = 1; }
  ctx.restore();
  return { B, yOf, xOf, hc };
}
function outline(x, y, B) { ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = Math.max(2, B / 40); ctx.strokeRect(x, y, B, B); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x, y, B, 3); }
function airCell(x, y, B) { ctx.fillStyle = '#0a0a0c'; ctx.fillRect(x, y, B + 1, B + 1); }
function lavaCell(t, x, y, B, r, hh) {
  if (!LAVAT) LAVAT = tint(IMG.lava, '#ffffff');
  drawStrip('lava', t + r * .13 + x * .002, x, y, B + 1, (hh ?? B) + 1, 6, LAVAT);
  ctx.fillStyle = `rgba(80,10,0,${(clampN((r - LAKE) * .035, 0, .35)).toFixed(3)})`; ctx.fillRect(x, y, B + 1, (hh ?? B) + 1);
}

// ------------------------------------------------------------------ the stickman
const IDLE = { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
function hostLook(t) {
  const c = cycle(t); let pose = Object.assign({}, IDLE, { lean: 1 + Math.sin(t * 2) }), face = { eyes: 'dot', mouth: 'flat', look: 0 };
  const inw = (a, b) => t >= a && t < b;
  if (t < E.cyc0) { pose = Object.assign({}, IDLE, { lean: -1, armF: [80, 80], armB: [-10, 12] }); face = { eyes: 'dot', mouth: 'flat', look: 0 }; }          // looks up, hand on chin
  else if (!c.done) {
    if (c.f < .58) { const sw = Math.abs(Math.sin(c.f * 3.14 * 6)); pose = { lean: 0, armF: [lerp(150, 178, sw), 8], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'flat', mouth: 'smile', look: 0 }; }
    else if (c.f < .9) { pose = { lean: 0, armF: [160, 10], armB: [-160, -10], legF: [26, 30], legB: [-12, 20] }; face = { eyes: 'dot', mouth: 'big', look: 0 }; }
    else { pose = { lean: 2, armF: [60, 70], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'dot', mouth: 'smile', look: 0 }; }
  } else if (inw(E.cyc0 + NC * E.cyc_dt, E.lastbreak + .1)) { const sw = Math.abs(Math.sin((t - E.cyc0) * 14)); pose = { lean: 0, armF: [lerp(150, 178, sw), 8], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'flat', mouth: 'smile', look: 0 }; }
  else if (inw(E.lastbreak + .1, E.reach)) { pose = { lean: -3, armF: [40, 70], armB: [-40, 60], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  else if (inw(E.reach, E.place1 - .1)) { const sh = Math.sin(t * 40) * 3; pose = { lean: -8, armF: [150 + sh, 90], armB: [-150 - sh, -90], legF: [8, 10], legB: [-8, 10] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  else if (inw(E.place1 - .1, E.place3 + .5)) { const ph = ((t - E.place1) % .5) / .5; pose = { lean: 0, armF: [lerp(120, 178, Math.sin(ph * 3.14)), 6], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  else if (t < E.zoom1) { pose = { lean: 4, armF: [10, 20], armB: [-10, 20], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: t < E.zoom0 + .6 ? 'smile' : 'flat', look: 0 }; }
  else { pose = { lean: 4, armF: [10, 20], armB: [-10, 20], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'flat', mouth: 'frown', look: 0 }; }
  return { pose, face };
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const shk = shakeOf(t, [[E.lastbreak, 10, 8], [E.place1, 8, 9], [E.place2, 8, 9], [E.place3, 8, 9]]);
  ctx.save(); ctx.translate(shk[0], shk[1]);
  const w = drawWorld(t), z = w.B / B0;
  // lava glow around the shaft once it is open
  if (t >= E.lastbreak - .1) { const a = ease.out(prog(t, E.lastbreak, E.lastbreak + 1)); const g = ctx.createRadialGradient(XC, w.yOf(7), 20, XC, w.yOf(7), 700 * z + 200); g.addColorStop(0, `rgba(255,150,40,${(.4 * a).toFixed(3)})`); g.addColorStop(1, 'rgba(255,100,20,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  const h = hFeet(t), feetY = w.yOf(h), h0 = hostLook(t);
  const J = whiteStick({ x: XC, y: feetY, s: w.B * 2 / 222, dir: 1, pose: h0.pose, face: h0.face, faceColor: '#111' });
  // chips when a block breaks
  const cn = cycle(t); if (t >= E.cyc0 && !cn.done) { const tb = cycT(cn.k) + .55 * E.cyc_dt; if (t >= tb && t < tb + .6) blast(XC, w.yOf(hBase(t) + 2.5), tb, t, [tex('stone', 60)], 3 + cn.k); }
  if (t >= E.lastbreak && t < E.lastbreak + .6) blast(XC, w.yOf(hBase(t) + 2.5), E.lastbreak, t, [tex('stone', 60), tex('cobble', 60)], 8);
  for (const L of [E.place1, E.place2, E.place3]) if (t >= L && t < L + .5) sparkles(XC, w.yOf(hBase(t) + 3), t, 5, 6, 80, '#ffb347');
  ctx.restore();
  const vg = ctx.createRadialGradient(540, 900, 520, 540, 900, 1300); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // title + bubbles
  const k = .88 + .12 * ease.outBack(prog(t, 0, .4)); ctx.save(); ctx.translate(540, 230); ctx.scale(k, k); mcText('NEVER DIG', 0, 0, { k: 8, color: '#ffffff', outline: true }); mcText('STRAIGHT UP', 0, 74, { k: 8, color: '#ff5555', outline: true }); ctx.restore();
  const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  const p = (id, i, s) => C[id].pauses[i][s], sp = (id, s) => C[id].speech[s];
  bub(sp('a2', 0) - .02, p('a2', 0, 0) + .1, ['Easy.']); bub(p('a2', 0, 1), sp('a2', 1) + .6, ['One block at a time.']);
  bub(sp('a3', 0) - .02, p('a3', 0, 0) + .1, ['Wait...']); bub(p('a3', 0, 1) + .2, sp('a3', 1) + .4, ['Is that lava?']);
  bub(E.place1 - .1, E.place1 + .6, ['Blocks!']); bub(E.place2 - .1, E.place2 + .6, ['Blocks!']); bub(E.place3 - .1, E.place3 + .7, ['Blocks!']);
  bub(sp('a5', 0) - .02, p('a5', 0, 0) + .15, ['Okay.']); bub(p('a5', 0, 1), p('a5', 1, 0) + .1, ["I'm safe."]); bub(p('a5', 1, 1), sp('a5', 1) + .9, ['And completely stuck.']);
  bub(sp('a6', 0) - .02, p('a6', 0, 0) + .1, ['Lesson learned.']);
  followButton(t, E.follow, 500, 'FOLLOW FOR MORE!');
}
