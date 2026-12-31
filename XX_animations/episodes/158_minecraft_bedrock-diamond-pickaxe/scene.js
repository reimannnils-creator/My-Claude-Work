// Episode 158 - series YOU DECIDE: payoff of the COMMENT VOTE on 146, option DIAMOND PICKAXE: 'You voted for the diamond pickaxe' - six swings, the progress bar stays at 0 %, bedrock is unbreakable in survival.
// Same tunnel as 146; end card = FOLLOW + KEEP VOTING. Pure function of t.
const E = TL.events, C = TL.cues;
const B = 160, FLOOR = 1250, CEIL = FLOOR - 2 * B, ORE_X = 690, S = 1.3, HERO_X = 470, Z = 1.5, GS = 1480;
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
// ------------------------------------------------------------------ world: a 2-block tunnel in deepslate, one bedrock block at the end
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
  const hit = E.hits.some(h => t >= h && t < h + .12);
  if (hit) { ctx.save(); ctx.globalAlpha = .5; ctx.fillStyle = '#fff'; ctx.fillRect(ORE_X, FLOOR - B, B, B); ctx.restore(); }
  const glow = .06 + .05 * Math.sin(t * 5); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = glow; ctx.fillStyle = '#bdbdbd'; ctx.fillRect(ORE_X, FLOOR - B, B, B); ctx.restore();
  for (let x = ORE_X - 6 * B; x < W + 200; x += B) ctx.drawImage(tex('deepslate', B), x, FLOOR, B + 1, B + 1);
}
function sparks(t) {                                              // grey sparks off the bedrock at every hit
  E.hits.forEach((h, k) => {
    const age = t - h; if (age < 0 || age > .45) return;
    const r = rng(40 + k);
    for (let i = 0; i < 9; i++) { const a = -Math.PI + r() * 3.1 - .2, v = 260 + r() * 360, s = 8 + r() * 9; ctx.fillStyle = i % 3 ? '#e6e6e6' : '#ffd84a'; ctx.globalAlpha = 1 - age / .45; ctx.fillRect(ORE_X + 6 + Math.cos(a) * v * age, FLOOR - B * .55 + Math.sin(a) * v * age + 900 * age * age, s, s); }
    ctx.globalAlpha = 1;
  });
}
// ------------------------------------------------------------------ the diamond pickaxe (item texture rotated so the head points up from the hand)
function dpickItem(x, y, rot, k = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.rotate(-Math.PI / 4); ctx.scale(k, k); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tex('dpick', 110), 0, -110, 110, 110); ctx.restore();
}
// ------------------------------------------------------------------ the stickman
const swingAt = t => { for (const h of E.hits) if (t >= h - .21 && t < h + .21) return Math.sin(((t - (h - .21)) / .42) * Math.PI * 2 - Math.PI / 2); return null; };
function hero(t) {
  const sw = swingAt(t);
  let face = { eyes: 'happy', mouth: 'big', look: 6 }, pose = { lean: 4, armF: [40, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] };
  if (t >= E.sw0 - .3) pose = { lean: 6, armF: [70 + 60 * (sw ?? 0), 20], armB: [30, 30], legF: [14, 0], legB: [-10, 0] };
  if (t >= E.sw0 - .3 && t < E.hits[2]) face = { eyes: 'dot', mouth: 'big', look: 6 };
  if (t >= E.hits[2]) face = { eyes: 'wide', mouth: 'o', look: -4 * Math.sin(t * 9) };
  if (t >= E.hits[5] + .35) { face = { eyes: 'flat', mouth: 'flat', look: 0 }; pose = { lean: 0, armF: [40, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; }
  if (t >= C.d3.start) { face = { eyes: 'dot', mouth: 'smile', look: 6 }; pose = { lean: 2, armF: [95, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; }
  return whiteStick({ x: HERO_X, y: FLOOR - 42 * 2 * S, s: S, dir: 1, pose, face, faceColor: '#111', item: it => dpickItem(it.hand[0] - 4, it.hand[1] + 24, .45 + (sw ?? 0) * .7, 1.15) });
}
// ------------------------------------------------------------------ overlays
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
function progress(t) {                                              // breaking progress above the block: stays at 0 %
  if (t < E.sw0) return;
  const a = show(t, E.sw0, .2) * (1 - prog(t, E.tip, E.tip + .2)), x = (ORE_X + B / 2 - 600) * Z + 540, y = GS + (FLOOR - B - 40 - FLOOR) * Z;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.fillRect(x - 130, y - 62, 260, 54); ctx.fillStyle = '#3a3a3e'; ctx.fillRect(x - 122, y - 54, 244, 38);
  mcText('BREAKING: 0%', x, y - 32, { k: 4, color: '#ff6a5a', outline: true }); ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 'd0', text: 'Here is the other option: the diamond pickaxe! Now bedrock is in trouble.' },
  { cue: 'd2', text: 'Still nothing. In survival, bedrock is unbreakable. Even with netherite.' },
  { cue: 'd4', text: 'You decide what comes next. Follow, and keep voting!' },
]);
const SAY = [['d1', ['A diamond pickaxe!', 'Hyah!']], ['d3', ['At least', 'it is shiny.']]];
function draw(t) {
  ctx.fillStyle = '#0b0a0d'; ctx.fillRect(0, 0, W, H);
  const sh = E.hits.reduce((a, h) => a + (t >= h && t < h + .25 ? Math.sin(t * 90) * 9 * (1 - (t - h) / .25) : 0), 0);
  ctx.save(); ctx.translate(sh, 0);
  ctx.save(); ctx.translate(540, GS); ctx.scale(Z, Z); ctx.translate(-600, -FLOOR);
  drawWorld(t);
  const J0 = hero(t); sparks(t);
  ctx.restore();
  ctx.restore();
  const J = { hd: [540 + (J0.hd[0] - 600) * Z, GS + (J0.hd[1] - FLOOR) * Z], headTop: GS + (J0.headTop - FLOOR) * Z };
  progress(t);
  E.hits.forEach(h => { const age = t - h; if (age >= 0 && age < .5) mcText('TINK!', 800 + (h * 37 % 90 - 45), 880 - age * 120, { k: 7, color: '#ffffff', outline: true, alpha: 1 - age / .5 }); });
  tooltip(t, E.tip, E.tip1, 540, 480, 'Diamond Pickaxe', [['Mining speed: 8', '#7CFF6B'], ['Bedrock: unbreakable', '#ff6a5a']]);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  ixTag(t);
  cta(t);
  drawCaptions(CAPS, t, { y: 1640, size: 72, maxW: 940, hi: '#FFE15A' });
  ixPayoff(t, E.pay0, E.pay1, { kind: 'vote', line1: 'THE OTHER OPTION', value: 'DIAMOND PICK', sub: 'COMES NOW', y: 250 });
}
