// Viewer tower (owner rule 13.12.): commenters stand on a tower. MODE 'subs': every new subscriber mines one block (70 since Sunday, 774 -> 844).
// MODE 'likes': every ten likes build one gold block (561 likes of the last 12 shorts -> 56 blocks). Pure function of t.
const MODE = 'subs';
const E = TL.events, C = TL.cues;
const NAMES = ['@RENX_chillguy', '@monikaedinakardos8436', '@GwynnBinneman', '@Rockenstone', '@claireblack2417'];
const MORE = 38;                       // 43 comments in the last 12 videos minus the five names shown
const COLS = 10, BS = 70, GROUND = 1270, X0 = 540 - COLS * BS / 2;
const N = 77, BLOCK = MODE === 'subs' ? 'stone' : 'gold';
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
function bg() {
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < H; y += 160) for (let x = 0; x < W; x += 160) ctx.drawImage(tex('deepslate', 160), x, y, 161, 161);
  ctx.fillStyle = 'rgba(6,6,12,.72)'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(540, 700, 120, 540, 700, 1200); g.addColorStop(0, 'rgba(90,70,160,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) ctx.drawImage(tex('stone', 80), i * 80 - 20, GROUND, 81, 81);   // floor
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, GROUND, W, 90);
}
// number of blocks standing at time t
function count(t) {
  const u = prog(t, E.count, E.countEnd);
  if (MODE === 'subs') return t < E.build ? 0 : (t < E.count ? Math.min(N, Math.floor(N * prog(t, E.build, E.build + 2.0))) : N - Math.floor(N * u));
  return t < E.count ? 0 : Math.min(N, Math.floor(N * u + .001));
}
function shownCount(t) { return MODE === 'subs' ? N - count(t) : Math.round(527 * prog(t, E.count, E.countEnd)); }
function tower(t) {
  const n = count(t);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / COLS), col = i % COLS, x = X0 + col * BS, y = GROUND - (row + 1) * BS;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 8;
    ctx.drawImage(tex(BLOCK, BS), x, y, BS + 1, BS + 1); ctx.restore();
  }
  // sparks at every ten
  const per = (E.countEnd - E.count) / N;
  for (let k = 1; k <= Math.floor(N / 10); k++) {
    const tt = E.count + per * k * 10;
    if (t >= tt && t < tt + .9) { const u = (t - tt) / .9; for (let j = 0; j < 14; j++) { const a = j * 2.4 + k, r = 60 + 260 * u * (.5 + (j % 3) * .25); ctx.save(); ctx.globalAlpha = 1 - u; ctx.fillStyle = j % 2 ? '#FFD60A' : '#ffffff'; ctx.fillRect(540 + Math.cos(a) * r - 8, GROUND - Math.ceil(n / COLS) * BS - 40 + Math.sin(a) * r * .8 - 8, 16, 16); ctx.restore(); } }
  }
  return GROUND - Math.ceil(n / COLS) * BS;
}
function figures(t, topY) {
  NAMES.forEach((nm, k) => {
    const x = 540 + (k - 2) * 170, a = show(t, E.build + .2 + .15 * k, .3);
    const dir = k % 2 ? -1 : 1, bob = Math.abs(Math.sin(t * 4 + k)) * 6;
    ctx.save(); ctx.globalAlpha *= a;
    const cheer = t >= E.thanks;
    whiteStick({ x, y: topY - bob, s: .85, dir, pose: cheer ? { lean: 0, armF: [160, 20], armB: [-150, 20], legF: [6, 0], legB: [-6, 0] } : { lean: 2, armF: [60, 40], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }, face: { eyes: cheer ? 'happy' : 'dot', mouth: cheer ? 'big' : 'smile', look: 0 }, faceColor: '#111' });
    text(nm, x, topY - 215 - (k % 3) * 44, { size: 31, color: '#ffffff', stroke: '#000', strokeW: 7 });
    ctx.restore();
  });
}
function hero(t) {
  const mining = t >= E.count && t < E.countEnd + .2, sw = mining ? Math.sin(t * 14) : 0;
  const pose = mining ? { lean: 6, armF: [70 + 50 * sw, 50], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] } : { lean: 2, armF: [40, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] };
  const happy = t >= E.countEnd;
  return whiteStick({ x: 95, y: GROUND + 30, s: 1.15, dir: 1, pose, face: { eyes: happy ? 'happy' : 'dot', mouth: happy ? 'big' : 'smile', look: 0 }, faceColor: '#111' });
}
const CAPS = buildCaptions([
  { cue: 'u0', text: "Viewer tower! Every new subscriber mines one block." },
  { cue: 'u1', text: "Seventy-seven new subscribers since Sunday. Seventy-seven blocks mined!" },
  { cue: 'u2', text: "Follow and comment to be in the next tower." },
]);
function counter(t) {
  const n = shownCount(t);
  if (MODE === 'subs') {
    mcText('VIEWER TOWER', 540, 90, { k: 9, color: '#ffffff', outline: true });
    mcText('+' + n + ' SUBS', 540, 190, { k: 12, color: '#FFD60A', outline: true, alpha: t >= E.count ? 1 : .0 });
  } else {
    mcText('LIKES TOWER', 540, 90, { k: 9, color: '#ffffff', outline: true });
    mcText(n + ' LIKES', 540, 190, { k: 12, color: '#FFD60A', outline: true, alpha: t >= E.count ? 1 : .0 });
  }
  if (t < E.count) mcText(MODE === 'subs' ? '1 SUB = 1 BLOCK' : '10 LIKES = 1 GOLD BLOCK', 540, 190, { k: 7, color: '#FFD60A', outline: true, alpha: show(t, .3) });
}
function thanks(t) {
  if (t < E.thanks) return;
  const a = show(t, E.thanks, .4);
  ctx.save(); ctx.globalAlpha *= a;
  const y = MODE === 'subs' ? 640 : 390;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(60, y - 90, 960, 190);
  mcText('THANKS TO ' + NAMES[0].toUpperCase(), 540, y - 30, { k: 6, color: '#ffffff', outline: true });
  mcText('AND ' + MORE + ' MORE COMMENTS!', 540, y + 50, { k: 6, color: '#7CFF6B', outline: true });
  ctx.restore();
}
function draw(t) {
  bg();
  counter(t);
  const top = tower(t);
  figures(t, Math.min(top, GROUND));
  hero(t);
  thanks(t);
  followButton(t, E.cta, 1380, 'FOLLOW + COMMENT!');
  drawCaptions(CAPS, t, { y: 1700, size: 72, maxW: 940, hi: '#FFE15A' });
}
