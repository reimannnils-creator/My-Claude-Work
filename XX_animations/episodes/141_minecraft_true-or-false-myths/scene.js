// Episode 141 - "True or false? Minecraft myths" (new quiz format): four statements, each a card that slides in, a ring counts down, then TRUE / FALSE is stamped
// on it and the matching button lights up; the stickman reacts. Myths: cats scare creepers (true), water in the Nether (false, it evaporates),
// piglins ignore gold armor (true), bed in the Nether (false, it explodes). Pure function of t.
const E = TL.events, C = TL.cues;
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
const ROUNDS = [
  { id: 'f1', ok: true, l1: 'CATS SCARE AWAY', l2: 'CREEPERS', ic: ['cod', 'creeper'], why: null, rv: E.r1 },
  { id: 'f2', ok: false, l1: 'YOU CAN PLACE WATER', l2: 'IN THE NETHER', ic: ['wbucket', 'netherrack'], why: 'IT EVAPORATES', rv: E.r2 },
  { id: 'f3', ok: true, l1: 'PIGLINS IGNORE YOU', l2: 'IF YOU WEAR GOLD', ic: ['ghelm', 'gold'], why: null, rv: E.r3 },
  { id: 'f4', ok: false, l1: 'A BED IN THE NETHER', l2: 'IS SAFE', ic: ['bed', 'tnt'], why: 'IT EXPLODES!', rv: E.r4 },
];
const T0 = ROUNDS.map(r => C[r.id].speech[0] - .05), TOUT = C.f5.speech[0] - .05;      // card start times, outro start
const NEXT = [T0[1], T0[2], T0[3], TOUT];                                              // when the card of round i leaves
// ------------------------------------------------------------------ background
function bg(t) {
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < H; y += 160) for (let x = 0; x < W; x += 160) ctx.drawImage(tex('deepslate', 160), x, y, 161, 161);
  ctx.fillStyle = 'rgba(6,6,12,.72)'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(540, 700, 120, 540, 700, 1200); g.addColorStop(0, 'rgba(90,70,160,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// ------------------------------------------------------------------ pixel icons
function creeper(cx, cy, size) {
  const P = ['GGGGGGGG', 'GGGGGGGG', 'GKKGGKKG', 'GKKGGKKG', 'GGGKKGGG', 'GGKKKKGG', 'GGKKKKGG', 'GGKGGKGG'], u = size / 8, r = rng(5);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    ctx.fillStyle = P[j][i] === 'K' ? '#0b1a0b' : ['#4fc23a', '#3fa82f', '#58cf44'][Math.floor(r() * 3)];
    ctx.fillRect(cx - size / 2 + i * u, cy - size / 2 + j * u, u + 1, u + 1);
  }
}
function bed(cx, cy, size) {
  const w = size, h = size * .62, x = cx - w / 2, y = cy - h / 2;
  ctx.fillStyle = '#7a4a21'; ctx.fillRect(x, y + h * .62, w, h * .38);
  ctx.fillStyle = '#d82f2f'; ctx.fillRect(x, y + h * .18, w, h * .5);
  ctx.fillStyle = '#f2f2f2'; ctx.fillRect(x + w * .04, y, w * .28, h * .34);
  ctx.fillStyle = '#a81f1f'; ctx.fillRect(x + w * .34, y + h * .18, w * .66, h * .12);
  ctx.fillStyle = '#4a2a10'; ctx.fillRect(x, y + h * .9, w * .1, h * .22); ctx.fillRect(x + w * .9, y + h * .9, w * .1, h * .22);
}
function icon(name, cx, cy, size) {
  ctx.save(); ctx.imageSmoothingEnabled = false;
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
  if (name === 'creeper') creeper(cx, cy, size); else if (name === 'bed') bed(cx, cy, size); else ctx.drawImage(tex(name, size), cx - size / 2, cy - size / 2, size, size);
  ctx.restore();
}
// ------------------------------------------------------------------ UI pieces
function panel(off, fn) {
  ctx.save(); ctx.translate(off, 0);
  ctx.fillStyle = 'rgba(18,16,26,.95)'; ctx.fillRect(90, 250, 900, 540);
  ctx.strokeStyle = '#3a1a82'; ctx.lineWidth = 10; ctx.strokeRect(95, 255, 890, 530); ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.strokeRect(90, 250, 900, 540);
  fn(); ctx.restore();
}
function mcButton(cx, cy, w, h, label, base, k = 1, a = 1) {
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
  ctx.fillStyle = base; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(-w / 2, -h / 2, w, 8); ctx.fillRect(-w / 2, -h / 2, 8, h);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-w / 2, h / 2 - 10, w, 10); ctx.fillRect(w / 2 - 8, -h / 2, 8, h);
  mcText(label, 0, 2, { k: 8, color: '#ffffff', outline: true });
  ctx.restore();
}
function ring(t, t0, t1, x, y) {
  if (t < t0 || t >= t1) return;
  const u = prog(t, t0, t1);
  ctx.save(); ctx.lineWidth = 12; ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.beginPath(); ctx.arc(x, y, 38, 0, 7); ctx.stroke();
  ctx.strokeStyle = u > .75 ? '#ff6a5a' : '#FFD60A'; ctx.beginPath(); ctx.arc(x, y, 38, -Math.PI / 2, -Math.PI / 2 + (1 - u) * 6.2832); ctx.stroke(); ctx.restore();
}
// ------------------------------------------------------------------ cards
function introCard(t) {
  const k = ease.outBack(prog(t, 0, .35)), pulse = 1 + .02 * Math.sin(t * 6);
  ctx.save(); ctx.translate(540, 520); ctx.scale(k * pulse, k * pulse);
  mcText('MINECRAFT', 0, -130, { k: 11, color: '#ffffff', outline: true }); mcText('MYTHS', 0, -20, { k: 14, color: '#FFD60A', outline: true });
  mcText('TRUE OR FALSE?', 0, 120, { k: 8, color: '#9fe8ff', outline: true });
  ctx.restore();
}
function roundCard(i, t) {
  const R = ROUNDS[i], t0 = T0[i], sh = Math.sin((t - t0) * 3 + i) * 5;
  icon(R.ic[0], 340, 410 + sh, 190); icon(R.ic[1], 740, 410 - sh, 190);
  mcText('+', 540, 410, { k: 12, color: '#FFD60A', outline: true });
  mcText(R.l1, 540, 600, { k: 7, color: '#ffffff', outline: true }); mcText(R.l2, 540, 680, { k: 7, color: '#ffffff', outline: true });
  ring(t, t0 + .2, R.rv, 930, 305);
  if (R.why) mcText(R.why, 540, 748, { k: 6, color: '#ff6a5a', outline: true, alpha: show(t, R.rv + .45) });
}
function outroCard(t) {
  const k = ease.outBack(prog(t, TOUT, TOUT + .3));
  ctx.save(); ctx.translate(540, 520); ctx.scale(k, k);
  mcText('YOUR SCORE', 0, -140, { k: 9, color: '#ffffff', outline: true });
  mcText('?/4', 0, 40, { k: 26, color: '#FFD60A', outline: true });
  ctx.restore();
}
function cards(t) {
  const list = [0, ...T0.map((x, i) => x), TOUT];                                       // card k starts at list[k]; k = 0 intro, 1..4 rounds, 5 outro
  const ends = [T0[0], ...NEXT, 1e9];
  for (let k = 0; k <= 5; k++) {
    const ts = list[k], te = ends[k];
    if (t < ts && k > 0) continue; if (t >= te + .3) continue;
    let off = 0;
    if (k > 0 && t < ts + .3) off = (1 - ease.out(prog(t, ts, ts + .3))) * 1100;
    if (t >= te) off = -ease.in(prog(t, te, te + .3)) * 1100;
    panel(off, () => { if (k === 0) introCard(t); else if (k === 5) outroCard(t); else roundCard(k - 1, t); });
  }
}
// stamp TRUE / FALSE on the card, buttons light up
function reveal(t) {
  let cur = -1;
  ROUNDS.forEach((R, i) => { if (t >= T0[i] && t < NEXT[i] + .3) cur = i; });
  const R = cur >= 0 ? ROUNDS[cur] : null, rv = R ? R.rv : 1e9, done = R && t >= rv;
  const u = R ? prog(t, rv, rv + .22) : 0;
  const stateT = !done ? 'idle' : (R.ok ? 'good' : 'dim'), stateF = !done ? 'idle' : (R.ok ? 'dim' : 'bad');
  const colr = { idle: '#6f6f6f', good: '#3f9f3f', bad: '#c03030', dim: '#3a3a3e' };
  const pulse = t < T0[0] ? 1 + .04 * Math.sin(t * 8) : 1;
  mcButton(300, 900, 400, 130, 'TRUE', colr[stateT], (done && R.ok ? 1.12 : 1) * pulse, stateT === 'dim' ? .6 : 1);
  mcButton(780, 900, 400, 130, 'FALSE', colr[stateF], (done && !R.ok ? 1.12 : 1) * pulse, stateF === 'dim' ? .6 : 1);
  if (!done) return;
  const fade = 1 - prog(t, NEXT[cur] - .05, NEXT[cur] + .15);
  const s = lerp(2.6, 1, ease.out(u)), shake = (1 - u) * Math.sin(t * 120) * 16;
  ctx.fillStyle = R.ok ? 'rgba(92,224,138,' + .22 * (1 - prog(t, rv, rv + .3)) + ')' : 'rgba(255,97,84,' + .26 * (1 - prog(t, rv, rv + .3)) + ')'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = Math.min(1, u * 2) * fade; ctx.translate(540 + shake, 520); ctx.rotate(-.13); ctx.scale(s, s);
  const label = R.ok ? 'TRUE!' : 'FALSE!', col = R.ok ? '#6dff8f' : '#ff5a4a';
  ctx.fillStyle = 'rgba(0,0,0,.78)'; ctx.fillRect(-300, -90, 600, 180);
  mcText(label, 0, 6, { k: 13, color: col, outline: true });
  ctx.restore();
}
function pips(t) {
  mcText('TRUE OR FALSE?', 540, 96, { k: 6, color: '#FFD60A', outline: true });
  ROUNDS.forEach((R, i) => {
    const x = 540 + (i - 1.5) * 96, done = t >= R.rv, cur = t >= T0[i] && t < NEXT[i];
    ctx.save(); ctx.translate(x, 190); const k = cur ? 1.15 + .06 * Math.sin(t * 8) : 1; ctx.scale(k, k);
    ctx.fillStyle = '#000'; ctx.fillRect(-32, -32, 64, 64);
    ctx.fillStyle = done ? (R.ok ? '#3f9f3f' : '#c03030') : (cur ? '#5a4a10' : '#2a2a30'); ctx.fillRect(-27, -27, 54, 54);
    mcText(done ? (R.ok ? 'T' : 'F') : String(i + 1), 0, 2, { k: 5, color: '#ffffff', outline: true });
    ctx.restore();
  });
}
// ------------------------------------------------------------------ stickman
function hero(t) {
  let face = { eyes: 'dot', mouth: 'smile', look: 6 }, pose = { lean: 4, armF: [40, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] };
  ROUNDS.forEach((R, i) => {
    if (t >= R.rv && t < NEXT[i] + .1) {
      if (R.ok) { face = { eyes: 'happy', mouth: 'big', look: 0 }; pose = { lean: 0, armF: [160, 20], armB: [-30, 20], legF: [6, 0], legB: [-6, 0] }; }
      else { face = { eyes: 'wide', mouth: 'o', look: -8 * Math.sin(t * 10) }; pose = { lean: 0, armF: [140, 40], armB: [-140, -40], legF: [6, 0], legB: [-6, 0] }; }
    } else if (t >= T0[i] && t < R.rv) { face = { eyes: 'dot', mouth: 'flat', look: 10 * Math.sin((t - T0[i]) * 3) }; pose = { lean: 2, armF: [100, 90], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; }
  });
  if (t >= TOUT) { face = { eyes: 'happy', mouth: 'big', look: 0 }; pose = { lean: 0, armF: [160, 20], armB: [-30, 20], legF: [6, 0], legB: [-6, 0] }; }
  const bob = Math.abs(Math.sin(t * 5)) * (t >= TOUT ? 14 : 0);
  return whiteStick({ x: 540, y: 1480 - bob, s: 1.45, dir: 1, pose, face, faceColor: '#111' });
}
// ------------------------------------------------------------------ extras: steam from the water, explosion of the bed
function extras(t) {
  if (t >= E.x2 && t < E.x2 + 1.2) {
    const r = rng(11), age = t - E.x2;
    for (let i = 0; i < 14; i++) { const x = 330 + (r() - .5) * 150, v = 120 + r() * 200, a = 1 - age / 1.2, s = 18 + r() * 22; ctx.fillStyle = 'rgba(225,240,255,' + .7 * a + ')'; ctx.fillRect(x, 410 - age * v - i * 6, s, s); }
  }
  if (t >= E.x4 && t < E.x4 + 1.8) blast(340, 410, E.x4, t, [tex('tnt', 60)], 9);
}
const CAPS = buildCaptions([
  { cue: 'f0', text: 'Minecraft myths. True or false?' },
  { cue: 'f1', text: 'Cats scare away creepers. True!' },
  { cue: 'f2', text: 'You can place water in the Nether. False! It just evaporates.' },
  { cue: 'f3', text: 'Piglins ignore you if you wear gold. True!' },
  { cue: 'f4', text: 'A bed in the Nether is safe. False! It explodes.' },
  { cue: 'f5', text: 'How many did you get right? Comment your score!' },
]);
function draw(t) {
  bg(t);
  pips(t);
  const sh = ROUNDS.some(R => t >= R.rv && t < R.rv + .3) ? (Math.sin(t * 110) * 7 * (1 - Math.min(1, (t - ROUNDS.find(R => t >= R.rv && t < R.rv + .3).rv) / .3))) : 0;
  ctx.save(); ctx.translate(sh, 0);
  cards(t); extras(t); reveal(t);
  ctx.restore();
  hero(t);
  followButton(t, E.cmt, 1040, 'COMMENT YOUR SCORE!');
  drawCaptions(CAPS, t, { y: 1620, size: 72, maxW: 940, hi: '#FFE15A' });
}
