// Subscribe outro (Minecraft): the stickman runs in, jumps on a giant SUBSCRIBE button -> SUBSCRIBED + bell.
const E = TL.events, C = TL.cues, GY = 1350;
const CAPS = buildCaptions([{ cue: 'o1', text: 'Want more stickman fails? Hit subscribe!' }]);
function draw(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#4f9bff'); g.addColorStop(1, '#cfeaff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  for (let x = 0; x < W; x += 120) { ctx.drawImage(tex('grass', 120), x, GY, 121, 121); for (let r = 1; r < 6; r++) ctx.drawImage(tex('dirt', 120), x, GY + r * 120, 121, 121); }
  const pressed = t >= E.press, done = t >= E.done, dip = pressed ? 14 * (1 - prog(t, E.done, E.done + .3)) : 0;
  // the button (Minecraft style)
  ctx.save(); ctx.translate(560, GY - 70 + dip);
  const w = 640, h = 140; ctx.fillStyle = '#000'; ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
  ctx.fillStyle = done ? '#5a5a5a' : '#c62828'; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = done ? '#7a7a7a' : '#ff5a4a'; ctx.fillRect(-w / 2, -h / 2, w, 10); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-w / 2, h / 2 - 12, w, 12);
  mcText(done ? 'SUBSCRIBED!' : 'SUBSCRIBE', 0, 4, { k: 9, color: '#ffffff', outline: true });
  ctx.restore();
  if (done) { const sw = Math.sin((t - E.done) * 18) * .4 * (1 - prog(t, E.done, E.done + 1)); ctx.save(); ctx.translate(900, 1060); ctx.rotate(sw); text('🔔', 0, 0, { size: 110 }); ctx.restore(); }
  // the stickman: run in, jump, land on the button
  const x = lerp(-120, 520, ease.out(prog(t, 0, E.press - .5))), jp = prog(t, E.press - .55, E.press);
  const y = (GY - 140 - 98) - (jp > 0 && jp < 1 ? 260 * Math.sin(Math.PI * jp) : 0) + (t >= E.press ? dip : 0) - (t < E.press - .55 ? 0 : 0) + (t < E.press - .55 ? 140 : 0);
  const ph = Math.sin(t * 14), run = t < E.press - .55;
  const pose = run ? { lean: 12, armF: [40 * ph, 30], armB: [-40 * ph, 30], legF: [35 * ph, 15], legB: [-35 * ph, 15] } : done ? { lean: 0, armF: [160, 20], armB: [-160, -20], legF: [10, 0], legB: [-10, 0] } : { lean: 0, armF: [120, 40], armB: [-120, 40], legF: [30, 40], legB: [-30, 40] };
  whiteStick({ x, y, s: 1.1, dir: 1, pose, face: done ? { eyes: 'happy', mouth: 'big', look: 0 } : { eyes: 'dot', mouth: 'smile', look: 0 }, faceColor: '#111' });
  mcText('XX_ANIMATIONS', 540, 360, { k: 8, color: '#ffffff', outline: true });
  drawCaptions(CAPS, t, { y: 1560, size: 72, maxW: 940, hi: '#FFE15A' });
}
