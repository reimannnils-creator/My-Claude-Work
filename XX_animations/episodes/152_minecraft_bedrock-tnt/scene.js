// Episode 152 - series YOU DECIDE: payoff of the COMMENT VOTE on 146, option TNT: 'You voted for TNT' - he places TNT next to the bedrock block, lights it, runs, BOOM, the bedrock is still there (blast resistance 3,600,000).
// Same tunnel as 146; end card = FOLLOW + KEEP VOTING. Pure function of t.
const E = TL.events, C = TL.cues;
const B = 160, FLOOR = 1250, CEIL = FLOOR - 2 * B, ORE_X = 690, S = 1.3, Z = 1.5, GS = 1480, TNT_X = ORE_X - B, HERO0 = 470, HERO1 = 390;
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
const heroX = t => lerp(HERO0, HERO1, ease.inOut(prog(t, E.run0, E.run0 + .7)));
const boomAge = t => t - E.boom;
function drawWorld(t) {
  ctx.imageSmoothingEnabled = false;
  for (let y = CEIL - 8 * B; y < H + 2 * B; y += B) for (let x = ORE_X - 6 * B; x < W + 200; x += B) {
    if (y >= CEIL && y < FLOOR && x < ORE_X) continue;
    ctx.drawImage(tex('deepslate', B), x, y, B + 1, B + 1);
  }
  ctx.fillStyle = '#17141a'; ctx.fillRect(-360, CEIL, ORE_X + 360, 2 * B);
  const g = ctx.createRadialGradient(300, FLOOR - 160, 20, 300, FLOOR - 160, 520); g.addColorStop(0, 'rgba(255,190,110,.32)'); g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = g; ctx.fillRect(-360, CEIL, ORE_X + 360, 2 * B);
  ctx.drawImage(tex('bedrock', B), ORE_X, FLOOR - B, B + 1, B + 1);
  const glow = .06 + .05 * Math.sin(t * 5); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = glow; ctx.fillStyle = '#bdbdbd'; ctx.fillRect(ORE_X, FLOOR - B, B, B); ctx.restore();
  for (let x = ORE_X - 6 * B; x < W + 200; x += B) ctx.drawImage(tex('deepslate', B), x, FLOOR, B + 1, B + 1);
}
function drawTnt(t) {                                              // placed at E.place, lit at E.lit, flashes faster and faster, explodes at E.boom
  if (t < E.place || t >= E.boom) return;
  const pl = ease.outBack(prog(t, E.place, E.place + .25)), lit = t >= E.lit, u = lit ? t - E.lit : 0, flash = lit && Math.floor(u * (3 + u * 2.4)) % 2 === 1, sw = lit ? 1 + .1 * prog(u, 0, E.boom - E.lit) + .03 * Math.sin(u * 30) : 1;
  ctx.save(); ctx.translate(TNT_X + B / 2, FLOOR - B / 2); ctx.scale(pl * sw, pl * sw);
  ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('tnt', B), -B / 2, -B / 2, B + 1, B + 1);
  if (flash) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(-B / 2, -B / 2, B, B); }
  ctx.restore();
  if (lit) { const r = rng(7); for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#ffd84a' : '#ff7a1a'; const s = 8 + r() * 8; ctx.fillRect(TNT_X + B / 2 + (r() - .5) * 40, FLOOR - B - 18 - ((u * 120 + i * 30) % 90), s, s); } }
}
function flintSpark(t) {                                           // spark when he lights it
  const age = t - E.lit; if (age < 0 || age > .5) return;
  const r = rng(11); for (let i = 0; i < 12; i++) { const a = -Math.PI * r(), v = 120 + r() * 240, s = 6 + r() * 7; ctx.fillStyle = i % 2 ? '#ffd84a' : '#ffffff'; ctx.globalAlpha = 1 - age / .5; ctx.fillRect(TNT_X + B / 2 + Math.cos(a) * v * age, FLOOR - B + Math.sin(a) * v * age + 700 * age * age, s, s); }
  ctx.globalAlpha = 1;
}
function hero(t) {
  const x = heroX(t), run = t >= E.run0 && t < E.run0 + .7, boom = t >= E.boom && t < C.t3.start;
  let face = { eyes: 'happy', mouth: 'big', look: 6 }, pose = { lean: 4, armF: [40, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] };
  if (t >= E.place - .2 && t < E.run0) pose = { lean: 8, armF: [85, 25], armB: [-20, 20], legF: [10, 0], legB: [-8, 0] };
  if (run) { const sw = Math.sin(t * 22); pose = { lean: -6, armF: [60 + 50 * sw, 30], armB: [60 - 50 * sw, 30], legF: [30 * sw, 0], legB: [-30 * sw, 0] }; face = { eyes: 'wide', mouth: 'o', look: -6 }; }
  if (t >= E.run0 + .7 && t < E.boom) { pose = { lean: -4, armF: [150, 20], armB: [120, 20], legF: [6, 0], legB: [-6, 0] }; face = { eyes: 'wide', mouth: 'o', look: 6 }; }
  if (boom) { pose = { lean: -10, armF: [160, 10], armB: [150, 10], legF: [8, 0], legB: [-8, 0] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  if (t >= C.t3.start) { face = { eyes: 'dot', mouth: 'smile', look: 6 }; pose = { lean: 2, armF: [95, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; }
  return whiteStick({ x, y: FLOOR - 42 * 2 * S, s: S, dir: 1, pose, face, faceColor: '#111' });
}
function cta(t) {
  if (t < E.card) return;
  const y0 = 250, slide = (1 - ease.out(prog(t, E.card, E.card + .35))) * 800;
  ctx.save(); ctx.translate(0, slide); ixPanel(60, y0, 960, 540);
  ixBell(260, y0 + 190, 190, Math.sin((t - E.card) * 7) * .25 * Math.exp(-(t - E.card) * .5));
  mcText('FOLLOW', 690, y0 + 130, { k: 11.5, color: IX.gold, outline: true });
  mcText('FOR THE NEXT ONE', 690, y0 + 235, { k: 5.6, color: IX.white, outline: true });
  ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(110, y0 + 330); ctx.lineTo(970, y0 + 330); ctx.stroke();
  ixBubble(200, y0 + 430, 90); mcText('KEEP VOTING', 640, y0 + 432, { k: 8, color: IX.white, outline: true });
  ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 't0', text: 'You voted for TNT! Let\'s blow up the bedrock.' },
  { cue: 't2', text: 'Boom! But bedrock is immune to explosions. Not even a crack.' },
  { cue: 't4', text: 'You decide what comes next. Follow, and keep voting!' },
]);
const SAY = [['t1', ['Light it up!', 'Everybody run!']], ['t3', ['At least it', 'looked cool.']]];
function draw(t) {
  ctx.fillStyle = '#0b0a0d'; ctx.fillRect(0, 0, W, H);
  const [shx, shy] = shakeOf(t, [[E.boom, 34, 5.5]]);
  ctx.save(); ctx.translate(shx, shy);
  ctx.save(); ctx.translate(540, GS); ctx.scale(Z, Z); ctx.translate(-600, -FLOOR);
  drawWorld(t); drawTnt(t); flintSpark(t);
  const J0 = hero(t);
  if (t >= E.boom && t < E.boom + 2) blast(TNT_X + B / 2, FLOOR - B / 2, E.boom, t, [tex('tnt', 40), tex('deepslate', 40)], 6);
  ctx.restore();
  ctx.restore();
  const J = { hd: [540 + (J0.hd[0] - 600) * Z, GS + (J0.hd[1] - FLOOR) * Z], headTop: GS + (J0.headTop - FLOOR) * Z };
  const fl = boomAge(t); if (fl >= 0 && fl < .4) { ctx.save(); ctx.globalAlpha = .85 * (1 - fl / .4); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  if (fl >= 0 && fl < 1.2) { const a = 1 - prog(fl, .7, 1.2), k = 12 * (.8 + .2 * ease.outBack(prog(fl, 0, .25))); mcText('BOOM!', 540, 760, { k, color: '#ffd84a', outline: true, alpha: a }); }
  tooltip(t, E.tip, E.tip1, 540, 480, 'Bedrock', [['Blast resistance: 3600000', '#ff6a5a'], ['Breakable in survival: no', '#ff6a5a']]);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  cta(t);
  ixTag(t);
  drawCaptions(CAPS, t, { y: 1640, size: 72, maxW: 940, hi: '#FFE15A' });
  ixPayoff(t, E.pay0, E.pay1, { kind: 'vote', line1: 'YOU VOTED', value: 'TNT', sub: 'MOST COMMENTS WON', y: 250 });
}
