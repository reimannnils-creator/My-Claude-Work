// Episode 98 - "Never sleep in the End" (sequel to the Nether-bed short, episode 11).
// He carries a bed onto an End island ("no monsters, no lava"), lies down - the bed explodes (beds explode in the Nether
// and in the End), the blast throws him over the edge, a cartoon hold over the void, then he falls.
// Ending: like = part 3, subscribe (reason-based ask). Pure function of t; timing from timeline.json.
const E = TL.events, C = TL.cues;
const Z = 1.35, GS = 1250;
const GY = 1150, B = 120, EDGE = 700, BED_X = 380, BED_W = 300, BED_H = 72;
const ENDERMAN = ['.bbbbbb.', '.bbbbbb.', '.peebeep'.slice(0, 8), '.bbbbbb.', '..bbbb..', '..bbbb..', '..bbbb..', '..bbbb..', '.b.bb.b.', '.b.bb.b.', '.b.bb.b.', '.b....b.', '.b....b.', '.b....b.', '.b....b.', '.b....b.', '.b....b.', '.b....b.'];
let MAN, READY = false, STARS;
function init() {
  MAN = makeSprite(ENDERMAN.map(r => r.replace(/e/g, 'p')), { b: '#141014', p: '#d65cff' });
  const r = rng(98); STARS = []; for (let i = 0; i < 90; i++) STARS.push([r() * W, r() * 1000, .5 + r() * 2.5, r() * 6]);
}
function tiled(name, x, y, w, h, tile) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); const im = tex(name, tile); for (let yy = y; yy < y + h; yy += tile) for (let xx = x; xx < x + w; xx += tile) ctx.drawImage(im, xx, yy, tile, tile); ctx.restore(); }
function drawBed(x, y, k = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.imageSmoothingEnabled = false;
  tiled('planks', 0, 48, BED_W, 24, 32); tiled('redwool', 0, 0, 190, 48, 48); tiled('whitewool', 190, 0, BED_W - 190, 48, 48);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 5 / k; ctx.strokeRect(0, 0, BED_W, BED_H); ctx.restore();
}
// ------------------------------------------------------------------ world
function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#07040f'); g.addColorStop(.55, '#1d0f33'); g.addColorStop(1, '#05030a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (const [x, y, s, ph] of STARS) { ctx.fillStyle = `rgba(255,240,255,${(.4 + .4 * Math.sin(t * 2 + ph)).toFixed(2)})`; ctx.fillRect(x, y, s, s); }
}
function crater(c) { return E.boom <= tNow && c >= 3 && c <= 5; }        // end-stone blocks under the bed blown away
let tNow = 0;
function drawIsland(t) {
  ctx.imageSmoothingEnabled = false;
  ctx.save(); ctx.globalAlpha = .55; tiled('obsidian', 120, 260, B, GY - 260, B); ctx.restore();          // obsidian pillar in the back
  for (let c = -1; c * B < EDGE; c++) {
    const depth = 3 + ((c * 7) % 3 + 3) % 3 + (c < 2 ? 2 : 0) - (c * B > EDGE - 2 * B ? 1 : 0);
    for (let r = 0; r < depth; r++) {
      if (r === 0 && crater(c) && c !== 4) continue;
      if (r <= 1 && c === 4 && t >= E.boom) continue;
      ctx.drawImage(tex('endstone', B), c * B, GY + r * B, B + 1, B + 1);
      if (r > 0) { ctx.fillStyle = `rgba(0,0,0,${.15 * r})`; ctx.fillRect(c * B, GY + r * B, B + 1, B + 1); }
    }
  }
  // endermen in the back, staring
  for (const [x, k] of [[190, 12], [300, 11]]) { ctx.save(); ctx.globalAlpha = .95; ctx.shadowColor = '#d65cff'; ctx.shadowBlur = 14; ctx.imageSmoothingEnabled = false; ctx.drawImage(MAN, x - 4 * k, GY - 18 * k - 2 * Math.abs(Math.sin(t * 1.3 + x)), 8 * k, 18 * k); ctx.restore(); }
}
// ------------------------------------------------------------------ the stickman
function heroPos(t) {                                       // feet x, hip y
  if (t < E.place) return [lerp(-80, 330, ease.out(prog(t, E.walk0, E.place - .2))), GY - 88];
  if (t < E.boom) return [lerp(330, 470, prog(t, E.lie - .3, E.lie)), lerp(GY - 88, GY - BED_H - 8, prog(t, E.lie - .3, E.lie))];
  if (t < E.boom + 1.2) { const u = ease.out(prog(t, E.boom, E.boom + 1.2)); return [lerp(470, 830, u), lerp(GY - 80, 760, u) - 220 * Math.sin(Math.PI * u * .8)]; }
  if (t < E.fly1) return [830, 760 + 8 * Math.sin(t * 3)];
  const u = prog(t, E.fly1, E.fly1 + 1.4); return [830, 760 + 1900 * u * u];
}
function hero(t) {
  const [x, y] = heroPos(t);
  let pose = { lean: 3, armF: [14, 20], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] }, face = { eyes: 'dot', mouth: 'smile', look: 0 };
  if (t < E.place) { const ph = Math.sin(t * 10); pose = { lean: 5, armF: [70, 40], armB: [60, 40], legF: [30 * ph, 10], legB: [-30 * ph, 10] }; }
  if (t >= E.lie && t < E.boom) { pose = { lean: -10, armF: [40, 20], armB: [-30, 20], legF: [85, -80], legB: [80, -80] }; face = { eyes: 'flat', mouth: 'smile', look: 0 }; }
  if (t >= E.boom) { pose = { lean: 0, armF: [150, 30], armB: [-150, -30], legF: [25, 20], legB: [-25, 20] }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
  if (t >= C.b3.start && t < E.fly1) { face = { eyes: 'wide', mouth: 'big', look: 0 }; pose = { lean: 0, armF: [120, 0], armB: [-120, 0], legF: [6, 0], legB: [-6, 0] }; }
  if (t >= E.fly1 - .6 && t < E.fly1) face = { eyes: 'wide', mouth: 'o', look: 0 };
  const carry = t < E.place;
  const J = whiteStick({ x, y, dir: 1, pose, face, faceColor: '#111', item: it => { if (carry) drawBed(it.hand[0] - 60, it.hand[1] - 40, .4); } });
  if (t >= E.lie + .2 && t < E.boom) for (let k = 0; k < 3; k++) { const ph = ((t - E.lie) * .8 + k / 3) % 1; mcText('z', J.hd[0] + 40 + 50 * ph, J.headTop - 20 - 120 * ph, { k: 5 + 3 * ph, color: '#ffffff', outline: true, alpha: 1 - ph }); }
  return J;
}
// ------------------------------------------------------------------ HUD
function title(t) {
  const a = 1 - prog(t, C.b1.start - .1, C.b1.start + .3); if (a <= 0) return;
  const k = .9 + .1 * ease.outBack(prog(t, 0, .35));
  ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 330); ctx.scale(k, k);
  mcText('NEVER SLEEP', 0, -62, { k: 11, color: '#ffffff', outline: true }); mcText('IN THE END', 0, 62, { k: 11, color: '#d65cff', outline: true });
  ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 'b0', text: 'Last time he slept in the Nether. Now: the End.' },
  { cue: 'b2', text: 'Beds explode in the End too.' },
  { cue: 'b4', text: 'And the void is right below.' },
  { cue: 'b5', text: 'Should he try again? Like for part three, and subscribe so you don\'t miss it!' },
]);
const SAY = [['b1', ['No monsters, no lava.', 'Time to sleep!']], ['b3', ['Why does nobody tell', 'me these things?!']]];
function draw(t) {
  if (!READY) { init(); READY = true; }
  tNow = t;
  const sh = t >= E.boom && t < E.boom + .6 ? 26 * (1 - prog(t, E.boom, E.boom + .6)) : 0;
  ctx.save(); ctx.translate(Math.sin(t * 90) * sh, Math.cos(t * 70) * sh);
  drawSky(t);
  ctx.save(); ctx.translate(540, GS); ctx.scale(Z, Z); ctx.translate(-540, -GY);
  drawIsland(t);
  if (t >= E.place && t < E.boom) drawBed(BED_X, GY - BED_H, ease.outBack(prog(t, E.place, E.place + .25)));
  const J0 = hero(t);
  if (t >= E.boom) blast(BED_X + BED_W / 2, GY - 40, E.boom, t, [tex('redwool', 64), tex('whitewool', 64), tex('planks', 64), tex('endstone', 64)], 98);
  ctx.restore();
  ctx.restore();
  const J = { hd: [540 + (J0.hd[0] - 540) * Z, GS + (J0.hd[1] - GY) * Z], headTop: GS + (J0.headTop - GY) * Z };
  if (t >= E.boom && t < E.boom + .25) { ctx.fillStyle = `rgba(255,255,255,${(1 - prog(t, E.boom, E.boom + .25)) * .8})`; ctx.fillRect(0, 0, W, H); }
  if (t >= C.b4.start && t < E.fly1 + .5) text('VOID ↓', 880, 1500, { size: 64, color: '#d65cff', stroke: '#000', strokeW: 10, alpha: prog(t, C.b4.start, C.b4.start + .3) * (1 - prog(t, E.fly1, E.fly1 + .5)) });
  title(t);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  followButton(t, E.like, 520, 'LIKE = PART 3');
  followButton(t, E.sub, 680, 'SUBSCRIBE!');
  drawCaptions(CAPS, t, { y: 1560, size: 72, maxW: 940, hi: '#FFE15A' });
}
