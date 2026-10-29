// Episode 14 - "My first video" (Minecraft stickman, very simple, ONE view).
// The oak door swings open, the stickman comes out of the dark doorway, walks to the side and says hi.
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const BS = 170, GY = 1250, S = 1.15;
const DOOR_X = 455, DW = BS, DTOP = GY - 2 * BS;        // door in the middle of a 5-block wall
const WALL_X0 = 115, WALL_TOP = GY - 3 * BS;
const SPOT = 760;                                        // where he stands to talk

let STATIC = null, HEART = null;
function tileBlock(g, name, x, y, s = BS) {
  g.imageSmoothingEnabled = false; g.drawImage(tex(name, s), x, y);
  g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x, y, s, 4); g.fillRect(x, y, 4, s);
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y + s - 5, s, 5); g.fillRect(x + s - 5, y, 5, s);
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3; g.strokeRect(x, y, s, s);
}
function buildStatic() {
  const grass = canvasOf(16, 16); grass.getContext('2d').drawImage(tint(IMG.gtop, '#79C05A'), 0, 0);
  const c = canvasOf(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, GY); gr.addColorStop(0, '#4f9bff'); gr.addColorStop(1, '#cfeaff'); g.fillStyle = gr; g.fillRect(0, 0, W, GY);
  for (let y = GY; y < H; y += BS) for (let x = 0; x < W; x += BS) {
    g.imageSmoothingEnabled = false; g.drawImage(y === GY ? tex('grass', BS, grass) : tex('dirt', BS), x, y);
    g.fillStyle = `rgba(0,0,0,${y === GY ? 0 : .22})`; g.fillRect(x, y, BS, BS); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y, BS, 3);
  }
  const fade = g.createLinearGradient(0, GY, 0, H); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = fade; g.fillRect(0, GY, W, H - GY);
  for (let col = 0; col < 5; col++) for (let row = 0; row < 3; row++) {
    if (col === 2 && row >= 1) continue;                  // the doorway
    tileBlock(g, 'planks', WALL_X0 + col * BS, WALL_TOP + row * BS);
  }
  return c;
}
function door(panel, dark) {   // door panel (2 blocks tall) hinged at the left edge; panel = 0..1 width factor
  ctx.save(); ctx.translate(DOOR_X, DTOP); ctx.scale(Math.max(.16, panel), 1); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tex('doort', BS), 0, 0); ctx.drawImage(tex('doorb', BS), 0, BS);
  ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(0, 0, DW, 2 * BS);
  ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 4 / Math.max(.16, panel); ctx.strokeRect(0, 0, DW, 2 * BS);
  ctx.restore();
}
function walkPose(t, f = 1) {
  const sw = Math.sin(t * 9.6) * f;
  return { lean: 5, air: Math.abs(sw) * 3, armF: [12 + sw * 28, 18], armB: [-12 - sw * 28, 18], legF: [sw * 30, 0], legB: [-sw * 30, 0] };
}
const IDLE = { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
function stick(x, y, s, pose, face) { return whiteStick({ x, y, s, dir: 1, pose, face, faceColor: '#111' }); }

function draw(t) {
  if (!STATIC) STATIC = buildStatic();
  ctx.drawImage(STATIC, 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,.9)';                // drifting blocky clouds
  [[80, 330, 1], [650, 480, .8]].forEach(([x, y, k], i) => { const cx = (x + t * (6 + i * 3)) % (W + 420) - 210; [[0, 1, 4, 1], [1, 0, 3, 1], [0, 2, 5, 1]].forEach(([dx, dy, w, h]) => ctx.fillRect(cx + dx * 60 * k, y + dy * 50 * k, w * 60 * k, h * 50 * k)); });
  // doorway interior (a dark room)
  const ig = ctx.createLinearGradient(0, DTOP, 0, GY); ig.addColorStop(0, '#120a05'); ig.addColorStop(1, '#2b190c'); ctx.fillStyle = ig; ctx.fillRect(DOOR_X, DTOP, DW, 2 * BS);
  const open = ease.inOut(prog(t, E.door_open, E.door_open + .5)), panel = Math.cos(open * rad(82));
  // --- stickman state
  const u = ease.inOut(prog(t, E.emerge, E.walk0)), w = prog(t, E.walk0, E.arrive);
  let x = DOOR_X + DW / 2, y = GY - 52, s = S * .6, face = { eyes: 'dot', mouth: 'smile', look: 0 }, pose = walkPose(t, .4), behind = t < E.emerge + 1.0;
  if (t >= E.emerge) { s = lerp(S * .6, S, u); y = GY - 52 * (1 - u); pose = walkPose(t, .6 + .4 * u); }
  if (t >= E.walk0) { x = lerp(DOOR_X + DW / 2, SPOT, ease.inOut(w)); pose = w < 1 ? walkPose(t) : IDLE; }
  if (t >= E.arrive) pose = IDLE;
  if (t >= C.a1.start - .05 && t < C.a2.start - .1) {   // greeting wave
    pose = { lean: -2, armF: [158, 12 + Math.sin(t * 13) * 26], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'big', look: 0 };
  }
  if (t >= C.a2.start - .1 && t < C.a3.start - .05) {   // thinking: hand on the chin, eyes up, slow sway
    pose = { lean: 3 + Math.sin(t * 2) * 1.5, armF: [50, 112], armB: [18, 100], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'flat', look: 4 };
  }
  if (t >= C.a3.start - .05 && t < C.a4.start - .05) {  // awkward shrug
    const kk = ease.out(prog(t, C.a3.start, C.a3.start + .3));
    pose = { lean: 0, armF: [lerp(10, 105, kk), lerp(12, 40, kk)], armB: [lerp(-10, -105, kk), lerp(12, 40, kk)], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'dot', mouth: 'o', look: 0 };
  }
  if (t >= C.a4.start - .05) {                          // begging: hands pressed together, big eyes, bobbing
    const bob = Math.sin((t - C.a4.start) * 7);
    pose = { lean: 6 + bob * 2, air: Math.max(0, bob) * 4, armF: [34, 98], armB: [22, 104], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'wide', mouth: 'o', look: 3 };
  }
  let J;
  if (behind) {                                         // still in the doorway: clipped, darker
    ctx.save(); ctx.beginPath(); ctx.rect(DOOR_X, DTOP, DW, 2 * BS); ctx.clip();
    J = stick(x, y, s, pose, face);
    const dk = t < E.emerge ? .62 : .62 * (1 - u); ctx.fillStyle = `rgba(10,5,0,${dk.toFixed(3)})`; ctx.fillRect(DOOR_X, DTOP, DW, 2 * BS);
    ctx.restore();
    door(panel, .35 * (1 - panel));
  } else { door(panel, .35 * (1 - panel)); J = stick(x, y, s, pose, face); }

  // --- HUD
  const k = .85 + .15 * ease.outBack(prog(t, 0, .4));
  ctx.save(); ctx.translate(540, 330); ctx.scale(k, k); mcText('MY FIRST VIDEO', 0, 0, { k: 10, color: '#ffffff', outline: true }); ctx.restore();
  for (const [id, lines] of [['a1', ['Hi! This is my', 'first video!']], ['a2', ['Hmm. What do I', 'have to say?']], ['a3', ['Uh... follow', 'for more?']], ['a4', ['Pleeeease leave a', 'like and a sub!']]]) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .4;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  if (t >= C.a2.start && t < C.a3.start - .05) {        // thinking dots
    const q = Math.floor((t - C.a2.start) * 3) % 3; ctx.fillStyle = '#fff';
    for (let i = 0; i <= q; i++) ctx.fillRect(J.hd[0] + 80 + i * 26, J.hd[1] - 70 - i * 14, 14, 14);
  }
  if (t >= E.follow) {                                  // pixel hearts float up behind the button
    HEART = HEART || makeSprite(['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#ff3b30' });
    for (let kk = 0; kk < 7; kk++) {
      const age = t - E.follow - kk * .28; if (age < 0) continue;
      const life = 1.6, a = age % life, f = a / life, hx = 150 + (kk * 137) % 780 + Math.sin(a * 3 + kk) * 20, hy = 1180 - f * 520;
      ctx.save(); ctx.globalAlpha = Math.sin(f * Math.PI); drawPixels(HEART, hx, hy, 56, 48); ctx.restore();
    }
  }
  followButton(t, E.follow, 640, 'LIKE & SUBSCRIBE!');
}
