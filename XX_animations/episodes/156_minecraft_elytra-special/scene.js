// Episode 156 - series YOU DECIDE, SUB GOAL payoff: the 550-subscriber goal is reached, the elytra special. Publish ONLY when the channel has >= 550 subscribers (INTERAKTIV.md).
// Side-scrolling glide: W(t) = distance flown (px); rings sit where the hero passes at their event time. Pure function of t. Events: pay0, pay1, wingOn, jump, glide, rocket, rings[5], card.
const E = TL.events, C = TL.cues;
const HX = 340, STAND = 1020, VN = 420;
const caps = buildCaptions([
  { cue: 'f0', text: 'Five hundred fifty subscribers! The elytra is unlocked.' }, { cue: 'f1', text: "Wings! Let's go!" },
  { cue: 'f2', text: 'Jump, spread your wings, and glide. A firework rocket gives you a boost.' }, { cue: 'f3', text: 'Through the rings! Whoa!' },
  { cue: 'f4', text: 'Thank you for subscribing! The next goal is six hundred.' }]);
let _tg = null; const grassT = () => _tg || (_tg = tint(IMG.grass, '#79c05a'));
const W_ = t => VN * Math.max(0, t - E.jump) + 700 * ease.inOut(prog(t, E.rocket, E.rocket + 1.4));
const cY = t => {                                                                          // hero centre y
  const k = ease.inOut(prog(t, E.jump, E.glide));
  const hop = -70 * Math.sin(Math.PI * clamp((t - E.jump) / .55));
  return lerp(STAND, 960 + 150 * Math.sin(1.7 * Math.max(0, t - E.glide)), k) + (t < E.glide ? hop : 0);
};
function sky() { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3f86d6'); g.addColorStop(1, '#bfe0fb'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
function clouds(t) {
  const w = W_(t), r = rng(41);
  for (let i = 0; i < 12; i++) {
    const layer = .35 + r() * .9, cw = 200 + r() * 260, hh = 48 + r() * 26, y = 140 + r() * 1500, x = (((r() * 1600 - w * layer * .55) % 1700) + 1700) % 1700 - 300;
    ctx.save(); ctx.globalAlpha = .45 + .35 * layer; ctx.fillStyle = '#fff'; for (let j = 0; j < 4; j++) ctx.fillRect(x + j * cw * .22, y - (j % 2) * hh * .5, cw * .5, hh); ctx.restore();
  }
}
function ledge(t) {                                                                         // the cliff he jumps from, slides away to the left
  const x = HX - 250 - W_(t); if (x < -700) return;
  ctx.imageSmoothingEnabled = false;
  for (let j = 0; j < 12; j++) for (let i = 0; i < 6; i++) { const img = j === 0 ? grassT() : tex('stone', 90); ctx.drawImage(img, x + i * 90 - 20, STAND + 160 + j * 90, 91, 91); }
}
function wings(t, hx, c, rot) {
  if (t < E.wingOn) return;
  const sp = ease.outBack(prog(t, E.jump + .1, E.glide)) , on = ease.outBack(prog(t, E.wingOn, E.wingOn + .3)), s = lerp(.38, 1, clamp(sp)) * on;
  const fl = Math.sin(t * 6) * 6 * clamp(sp);
  ctx.save(); ctx.translate(hx, c); ctx.rotate(rot); ctx.scale(s, s);
  for (const [dx, col, a] of [[16, '#6f7587', .85], [0, '#a7adbe', 1]]) {
    ctx.globalAlpha = a; ctx.fillStyle = col; ctx.strokeStyle = '#2f3342'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(dx, -175); ctx.lineTo(dx - 135 - fl, -50); ctx.quadraticCurveTo(dx - 250, 60, dx - 150, 150); ctx.lineTo(dx - 30, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dx - 20, -150); ctx.lineTo(dx - 150 - fl, 20); ctx.moveTo(dx - 20, -120); ctx.lineTo(dx - 110, 80); ctx.stroke();
  }
  ctx.restore();
}
function hero(t) {
  const c = cY(t), dc = (cY(t + .05) - cY(t - .05)) / .1, k = ease.inOut(prog(t, E.jump + .15, E.glide)), rot = lerp(0, 1.2, k) + clamp(dc / 500, -.4, .4) * k * .5;
  let face = { eyes: 'dot', mouth: 'smile', look: 0 }, pose = { lean: 1, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
  if (t >= E.wingOn && t < E.jump) { face = { eyes: 'happy', mouth: 'big', look: 0 }; pose = { lean: 0, armF: [160, 20], armB: [-160, -20], legF: [8, 0], legB: [-8, 0] }; }
  if (t >= E.jump) { face = { eyes: 'happy', mouth: 'big', look: 6 }; pose = { lean: 0, armF: [35, 10], armB: [-35, -10], legF: [6, 0], legB: [-14, 0] }; }
  wings(t, HX, c, rot);
  ctx.save(); ctx.translate(HX, c); ctx.rotate(rot); whiteStick({ x: 0, y: 166, s: 1.5, dir: 1, pose, face, faceColor: '#111' }); ctx.restore();
}
function rocket(t) {
  if (t < E.rocket - .15 || t > E.rocket + 1.8) return;
  const c = cY(t), u = t - E.rocket, r = rng(5);
  for (let i = 0; i < 26; i++) {
    const age = (u - i * .045); if (age < 0 || age > .9) continue;
    const x = HX - 140 - age * 700 + (r() - .5) * 30, y = c + 10 + (r() - .5) * 50 + age * 40, s = 14 + r() * 22 * (1 - age);
    ctx.globalAlpha = 1 - age / .9; ctx.fillStyle = i % 3 ? '#ffb02e' : (i % 2 ? '#fff' : '#ff5a1f'); ctx.fillRect(x, y, s, s);
  }
  ctx.globalAlpha = 1;
  const a = clamp(prog(t, E.rocket - .15, E.rocket + .1)) * (1 - prog(t, E.rocket + .5, E.rocket + .9));
  if (a > 0) { ctx.save(); ctx.globalAlpha = a; ctx.translate(HX - 170 - u * 40, c + 20); ctx.rotate(.1); ctx.fillStyle = '#d93a2f'; ctx.fillRect(-48, -11, 70, 22); ctx.fillStyle = '#fff'; ctx.fillRect(-18, -11, 14, 22); ctx.fillStyle = '#e8c35a'; ctx.fillRect(22, -8, 22, 16); ctx.restore(); }
  // speed lines
  const sp = clamp(prog(t, E.rocket, E.rocket + .5)) * (1 - prog(t, E.rocket + 1.2, E.rocket + 1.8)); ctx.save(); const r2 = rng(9);
  for (let i = 0; i < 16; i++) { const y = r2() * 1700 + 100, len = 220 + r2() * 300, x = (((r2() * 1500 - t * 2600 * (.6 + r2() * .6)) % 1500) + 1500) % 1500 - 300; ctx.fillStyle = 'rgba(255,255,255,' + .45 * sp + ')'; ctx.fillRect(x, y, len, 6); }
  ctx.restore();
}
function rings(t) {
  let n = 0;
  E.rings.forEach((tp, i) => {
    const x = HX + (W_(tp) - W_(t)), y = cY(tp), passed = t >= tp; if (passed) n++;
    if (x < -150 || x > W + 150) return;
    const a = ease.out(prog(t, tp - 2.2, tp - 1.6)) * (passed ? .45 : 1);
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = passed ? '#fff7c2' : '#FFD60A'; ctx.lineWidth = 18; ctx.shadowColor = '#FFD60A'; ctx.shadowBlur = 26;
    ctx.beginPath(); ctx.ellipse(x, y, 46, 150, 0, 0, 7); ctx.stroke(); ctx.restore();
    if (t >= tp && t < tp + .6) { const u = (t - tp) / .6; ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; ctx.beginPath(); ctx.ellipse(HX, y, 46 + 160 * u, 150 + 100 * u, 0, 0, 7); ctx.stroke(); ctx.restore(); sparkles(HX + 20, y, t, 3 + i, 8, 130 * u + 30, '#ffe066'); }
  });
  if (t >= E.rings[0] - 1.8 && t < E.card) mcText('RINGS ' + n + '/5', 60, 150, { k: 7, align: 'left', color: '#FFD60A', outline: true, alpha: ixShow(t, E.rings[0] - 1.8, .3) * (1 - prog(t, E.card - .2, E.card)) });
}
function draw(t) {
  sky(); clouds(t); ledge(t); rings(t); rocket(t); hero(t);
  ixTag(t, 'SUB GOAL');
  ixPayoff(t, E.pay0, E.pay1, { kind: 'sub', line1: 'SUB GOAL', value: '550', sub: 'REACHED - ELYTRA UNLOCKED', y: 250 });
  ixSub(t, E.card, { goal: 600, reward: 'NEXT SPECIAL', item: 'spyglass', y: 230 });
  drawCaptions(caps, t, { y: 1700, size: 72, maxW: 940, hi: '#FFE15A' });
}
