// Episode 105 - milestone short "We hit 400 subscribers" (real: 413 on 28.11., 337 on 22.11.).
// Fireworks, counter 337 -> 413, progress bar to 500, the netherite pickaxe as the 500 reward, SUBSCRIBE button press.
const E = TL.events, C = TL.cues, GY = 1350;
const CAPS = buildCaptions([{ cue: 'x2', text: 'His next goal: five hundred.' }, { cue: 'x4', text: 'Subscribe and help him get there!' }]);
const SAY = [['x0', ['We just hit 400', 'subscribers!']], ['x1', ['One week ago it was 337.', 'Thank you!']], ['x3', ['At 500, I finally get', 'a netherite pickaxe!']]];
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
function fireworks(t) {
  const cols = ['#FFD60A', '#7CFF6B', '#3EA6FF', '#FF3B30', '#ff6fd8'];
  for (let k = 0; k < 6; k++) {
    const t0 = E.fire + .35 * k - 1.2 + (k > 3 ? 4 : 0), age = t - t0; if (age < 0 || age > 1.4) continue;
    const r = rng(k + 5), cx = 180 + r() * 720, cy = 300 + r() * 400;
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28, d = 230 * ease.out(Math.min(1, age / .8)); ctx.fillStyle = cols[(k + i) % 5]; ctx.globalAlpha = 1 - age / 1.4; ctx.fillRect(cx + Math.cos(a) * d - 7, cy + Math.sin(a) * d + 60 * age * age - 7, 14, 14); }
    ctx.globalAlpha = 1;
  }
}
function draw(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#3b6fd8'); g.addColorStop(1, '#bfe3ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  fireworks(t);
  ctx.imageSmoothingEnabled = false;
  for (let x = 0; x < W; x += 120) { ctx.drawImage(tex('grass', 120), x, GY, 121, 121); for (let r = 1; r < 6; r++) ctx.drawImage(tex('dirt', 120), x, GY + r * 120, 121, 121); }
  // the counter
  const n = t < E.count0 ? 413 : t < E.count0 + 1.6 ? Math.round(lerp(337, 413, ease.inOut(prog(t, E.count0, E.count0 + 1.6)))) : 413;
  const pop = 1 + .15 * Math.max(0, Math.sin(t * 6)) * (t < E.goal ? 1 : .3);
  ctx.save(); ctx.translate(540, 300); ctx.scale(pop, pop); mcText(String(n), 0, 0, { k: 22, color: '#FFD60A', outline: true }); ctx.restore();
  mcText('SUBSCRIBERS', 540, 440, { k: 7, color: '#ffffff', outline: true });
  // progress bar to 500
  if (t >= E.goal) {
    const a = show(t, E.goal), fill = 413 / 500;
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.fillRect(140, 560, 800, 70); ctx.fillStyle = '#3a3a3a'; ctx.fillRect(148, 568, 784, 54);
    ctx.fillStyle = '#7CFF6B'; ctx.fillRect(148, 568, 784 * fill * ease.out(prog(t, E.goal, E.goal + .8)), 54); ctx.restore();
    mcText('413 / 500', 540, 600, { k: 5, color: '#ffffff', outline: true, alpha: a });
    if (t >= E.pick) { const k = ease.outBack(prog(t, E.pick, E.pick + .35)); ctx.save(); ctx.translate(990, 595); ctx.scale(k, k); ctx.rotate(Math.sin(t * 4) * .15); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.npick, -60, -60, 120, 120); ctx.restore(); }
  }
  // the stickman: jumps for joy, waves
  const jump = 40 * Math.abs(Math.sin(t * 5)) * (t < C.x2.start ? 1 : .3), done = t >= E.done;
  const J = whiteStick({ x: 300, y: GY - 98 - jump, s: 1.15, dir: 1, pose: { lean: 0, armF: [150 + 20 * Math.sin(t * 8), 20], armB: [-150, -20], legF: [12, 0], legB: [-12, 0] }, face: { eyes: 'happy', mouth: 'big', look: 0 }, faceColor: '#111' });
  // SUBSCRIBE button, pressed by a cursor at the end
  if (t >= E.sub) {
    const k = ease.outBack(prog(t, E.sub, E.sub + .3)), w = 520, h = 120;
    ctx.save(); ctx.translate(700, GY - 200); ctx.scale(k, k);
    ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12); ctx.fillStyle = done ? '#5a5a5a' : '#c62828'; ctx.fillRect(-w / 2, -h / 2, w, h);
    mcText(done ? 'SUBSCRIBED!' : 'SUBSCRIBE', 0, 4, { k: 7, color: '#fff', outline: true }); ctx.restore();
    const cu = ease.inOut(prog(t, E.sub + .3, E.done)), cx = lerp(1000, 720, cu), cy = lerp(1300, GY - 190, cu);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(2.6, 2.6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.3, 13.2); ctx.lineTo(7.4, 20); ctx.lineTo(10, 18.8); ctx.lineTo(7, 12.3); ctx.lineTo(12.5, 12.2); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke(); ctx.restore();
  }
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0] + 120, J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  drawCaptions(CAPS, t, { y: 1580, size: 72, maxW: 940, hi: '#FFE15A' });
}
