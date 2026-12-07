// Episode 146 - series YOU DECIDE: "POV: you mine bedrock with a Nokia" (the comment wish, asked by several viewers). Survival bedrock cannot be mined by anything.
// Six clanking swings, the progress bar stays at 0 %, the Nokia is unbreakable too; end card = COMMENT VOTE (TNT or diamond pickaxe). Pure function of t.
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
// ------------------------------------------------------------------ the Nokia pickaxe (a brick phone with a pickaxe head)
function nokia(x, y, rot, k = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k); ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0a1018'; ctx.lineWidth = 5;
  ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.moveTo(-66, -112); ctx.quadraticCurveTo(0, -178, 66, -112); ctx.lineTo(56, -100); ctx.quadraticCurveTo(0, -146, -56, -100); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2c4a7a'; roundRect(-30, -128, 60, 130, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#14202f'; roundRect(-23, -118, 46, 40, 6); ctx.fill();
  ctx.fillStyle = '#9bbc3c'; roundRect(-18, -113, 36, 30, 3); ctx.fill();
  ctx.fillStyle = '#31400f'; ctx.fillRect(-12, -102, 24, 5); ctx.fillRect(-12, -93, 14, 4);
  ctx.fillStyle = '#c8cdd2'; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { roundRect(-20 + i * 14, -66 + j * 15, 11, 10, 3); ctx.fill(); }
  ctx.restore();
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
  if (t >= C.n3.start) { face = { eyes: 'dot', mouth: 'smile', look: 6 }; pose = { lean: 2, armF: [95, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] }; }
  return whiteStick({ x: HERO_X, y: FLOOR - 42 * 2 * S, s: S, dir: 1, pose, face, faceColor: '#111', item: it => nokia(it.hand[0] + 6, it.hand[1] + 28, -.3 + (sw ?? 0) * .7, .8) });
}
// ------------------------------------------------------------------ overlays
function hook(t) {
  const a = 1 - prog(t, E.hk, E.hk + .3); if (a <= 0) return;
  const k = .9 + .1 * ease.outBack(prog(t, 0, .3));
  ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 360); ctx.scale(k, k);
  mcText('POV: YOU MINE', 0, -90, { k: 9, color: '#ffffff', outline: true }); mcText('BEDROCK', 0, 20, { k: 11, color: '#bdbdbd', outline: true }); mcText('WITH A NOKIA', 0, 130, { k: 8, color: '#FFD60A', outline: true });
  ctx.restore();
}
function progress(t) {                                              // breaking progress above the block: stays at 0 %
  if (t < E.sw0) return;
  const a = show(t, E.sw0, .2) * (1 - prog(t, E.tip, E.tip + .2)), x = (ORE_X + B / 2 - 600) * Z + 540, y = GS + (FLOOR - B - 40 - FLOOR) * Z;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.fillRect(x - 130, y - 62, 260, 54); ctx.fillStyle = '#3a3a3e'; ctx.fillRect(x - 122, y - 54, 244, 38);
  mcText('BREAKING: 0%', x, y - 32, { k: 4, color: '#ff6a5a', outline: true }); ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 'n0', text: 'You asked for it: bedrock versus a Nokia pickaxe.' },
  { cue: 'n2', text: 'In survival, nothing can break bedrock. Not even a Nokia.' },
  { cue: 'n4', text: 'What should he try next? Comment TNT or diamond pickaxe. The winner plays next.' },
]);
const SAY = [['n1', ['Nothing can stop', 'a Nokia! Hyah!']], ['n3', ['At least my Nokia', 'is unbreakable too.']]];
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
  progress(t); hook(t);
  E.hits.forEach(h => { const age = t - h; if (age >= 0 && age < .5) mcText('TINK!', 800 + (h * 37 % 90 - 45), 880 - age * 120, { k: 7, color: '#ffffff', outline: true, alpha: 1 - age / .5 }); });
  tooltip(t, E.tip, E.tip1, 540, 480, 'Nokia Pickaxe', [['Mining speed: 0', '#ff6a5a'], ['Durability: unbreakable', '#7CFF6B']]);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  ixTag(t);
  ixVote(t, E.vote, { a: { label: 'TNT', item: 'tnt' }, b: { label: 'DIAMOND PICK', item: 'dpick' }, hA: E.hA, hB: E.hB, footT: E.foot - .1, y: 230 });
  drawCaptions(CAPS, t, { y: 1640, size: 72, maxW: 940, hi: '#FFE15A' });
}
