// Episode 134 - milestone short "500 subscribers" (real: 502 on 05.12., 337 on 22.11.). Promise kept: the netherite pickaxe.
// Fireworks, counter 337 -> 502, bar 500/500 with the pickaxe as the reward, the pickaxe flies into his hand, next goal bar 502/600, SUBSCRIBE button press.
const E = TL.events, C = TL.cues, GY = 1350;
const CAPS = buildCaptions([{ cue: 'x2', text: 'And a promise is a promise.' }, { cue: 'x4', text: 'Next goal: six hundred. Subscribe and help him get there!' }]);
const SAY = [['x0', ['We just hit 500', 'subscribers!']], ['x1', ['Two weeks ago it was 337.', 'Thank you!']], ['x3', ['My netherite pickaxe!', 'Finally!']]];
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
function fireworks(t) {
  const cols = ['#FFD60A', '#7CFF6B', '#3EA6FF', '#FF3B30', '#ff6fd8'];
  for (let k = 0; k < 9; k++) {
    const t0 = E.fire + .35 * k - 1.2 + (k > 3 ? 2.6 : 0) + (k > 6 ? 2.4 : 0), age = t - t0; if (age < 0 || age > 1.4) continue;
    const r = rng(k + 5), cx = 180 + r() * 720, cy = 300 + r() * 400;
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28, d = 230 * ease.out(Math.min(1, age / .8)); ctx.fillStyle = cols[(k + i) % 5]; ctx.globalAlpha = 1 - age / 1.4; ctx.fillRect(cx + Math.cos(a) * d - 7, cy + Math.sin(a) * d + 60 * age * age - 7, 14, 14); }
    ctx.globalAlpha = 1;
  }
}
const FLY = .55;                                              // flight time of the pickaxe from the bar into his hand
function draw(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#3b6fd8'); g.addColorStop(1, '#bfe3ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  fireworks(t);
  ctx.imageSmoothingEnabled = false;
  for (let x = 0; x < W; x += 120) { ctx.drawImage(tex('grass', 120), x, GY, 121, 121); for (let r = 1; r < 6; r++) ctx.drawImage(tex('dirt', 120), x, GY + r * 120, 121, 121); }
  // the counter
  const n = t < E.count0 ? 502 : t < E.count0 + 1.8 ? Math.round(lerp(337, 502, ease.inOut(prog(t, E.count0, E.count0 + 1.8)))) : 502;
  const pop = 1 + .15 * Math.max(0, Math.sin(t * 6)) * (t < E.goal ? 1 : .3);
  ctx.save(); ctx.translate(540, 300); ctx.scale(pop, pop); mcText(String(n), 0, 0, { k: 22, color: '#FFD60A', outline: true }); ctx.restore();
  mcText('SUBSCRIBERS', 540, 440, { k: 7, color: '#ffffff', outline: true });
  // progress bar: 500 / 500, later the next goal 502 / 600
  const nxt = t >= E.next ? ease.inOut(prog(t, E.next, E.next + .7)) : 0;
  if (t >= E.goal) {
    const a = show(t, E.goal), fill = lerp(1, 502 / 600, nxt);
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.fillRect(140, 560, 800, 70); ctx.fillStyle = '#3a3a3a'; ctx.fillRect(148, 568, 784, 54);
    ctx.fillStyle = nxt > 0 ? '#3EA6FF' : '#7CFF6B'; ctx.fillRect(148, 568, 784 * fill * (nxt > 0 ? 1 : ease.out(prog(t, E.goal, E.goal + .8))), 54); ctx.restore();
    mcText(nxt > .5 ? '502 / 600' : '500 / 500', 540, 600, { k: 5, color: '#ffffff', outline: true, alpha: a });
    if (t < E.pick + FLY) {                                    // the reward icon sits at the end of the bar, then flies to the hand (see below)
      const k = ease.outBack(prog(t, E.goal + .5, E.goal + .85)); if (t < E.pick) { ctx.save(); ctx.translate(990, 595); ctx.scale(k, k); ctx.rotate(Math.sin(t * 4) * .15); ctx.drawImage(IMG.npick, -60, -60, 120, 120); ctx.restore(); }
    }
    if (t >= E.goal + .5 && t < E.next) mcText('GOAL REACHED!', 540, 690, { k: 6, color: '#7CFF6B', outline: true, alpha: show(t, E.goal + .5) });
  }
  // the stickman: jumps for joy; later holds the netherite pickaxe up
  const hasPick = t >= E.pick + FLY, jump = 40 * Math.abs(Math.sin(t * 5)) * (t < C.x2.start ? 1 : .35), done = t >= E.done;
  const armF = hasPick ? [160 + 8 * Math.sin(t * 7), 20] : [150 + 20 * Math.sin(t * 8), 20];
  const J = whiteStick({ x: 300, y: GY - 98 - jump, s: 1.15, dir: 1, pose: { lean: 0, armF, armB: [-150, -20], legF: [12, 0], legB: [-12, 0] }, face: { eyes: 'happy', mouth: 'big', look: 0 }, faceColor: '#111',
    item: it => { if (!hasPick) return; ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(.5 + .08 * Math.sin(t * 7)); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.npick, -50, -150, 170, 170);
      ctx.restore(); for (let k = 0; k < 3; k++) { const ph = t * 5 + k * 2.1, sc = .5 + .5 * Math.max(0, Math.sin(ph)); text('✦', it.hand[0] + 70 + 60 * Math.cos(k * 2.4), it.hand[1] - 110 + 50 * Math.sin(k * 2.4 + 1), { size: 44 * sc, color: '#FFE15A', stroke: '#8a5a00', strokeW: 5 }); } } });
  if (t >= E.pick && t < E.pick + FLY) {                      // flight bar -> hand
    const u = ease.inOut(prog(t, E.pick, E.pick + FLY)), x = lerp(990, J.hd[0] + 40, u), y = lerp(595, J.headTop - 110, u) - 160 * Math.sin(Math.PI * u);
    ctx.save(); ctx.translate(x, y); ctx.scale(1 + .5 * u, 1 + .5 * u); ctx.rotate(u * 9); ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.npick, -60, -60, 120, 120); ctx.restore();
  }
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
