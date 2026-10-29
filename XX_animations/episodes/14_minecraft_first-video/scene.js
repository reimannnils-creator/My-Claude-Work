// Episode 14 - "My first video" (Minecraft stickman, very simple).
// The stickman walks up to an oak door, opens it, steps through, comes out inside a room and says hi.
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const BS = 170, GY = 1250, S = 1.15;
const DOOR_X = 455, DW = BS, DTOP = GY - 2 * BS;        // outside: door in the middle of a 5-block wall
const WALL_X0 = 115, WALL_X1 = 965, WALL_TOP = GY - 3 * BS;
const ROOM_DOOR_X = 115;                                 // inside: the door is in the left part of the back wall
const IX = 540;                                          // where he stops

let STATIC = {};
function sky(g) {
  const gr = g.createLinearGradient(0, 0, 0, GY); gr.addColorStop(0, '#4f9bff'); gr.addColorStop(1, '#cfeaff'); g.fillStyle = gr; g.fillRect(0, 0, W, GY);
}
function tileBlock(g, name, x, y, s = BS, dark = 0) {
  g.imageSmoothingEnabled = false; g.drawImage(tex(name, s), x, y);
  if (dark) { g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(x, y, s, s); }
  g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x, y, s, 4); g.fillRect(x, y, 4, s);
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y + s - 5, s, 5); g.fillRect(x + s - 5, y, 5, s);
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3; g.strokeRect(x, y, s, s);
}
function buildStatic() {
  const grass = (() => { const c = canvasOf(16, 16); c.getContext('2d').drawImage(tint(IMG.gtop, '#79C05A'), 0, 0); return c; })();
  // ---- outside
  let c = canvasOf(W, H), g = c.getContext('2d'); sky(g);
  for (let y = GY; y < H; y += BS) for (let x = 0; x < W; x += BS) {
    g.imageSmoothingEnabled = false; g.drawImage(y === GY ? tex('grass', BS, grass) : tex('dirt', BS), x, y);
    g.fillStyle = `rgba(0,0,0,${y === GY ? 0 : .22})`; g.fillRect(x, y, BS, BS); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y, BS, 3);
  }
  const fade = g.createLinearGradient(0, GY, 0, H); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = fade; g.fillRect(0, GY, W, H - GY);
  for (let col = 0; col < 5; col++) for (let row = 0; row < 3; row++) {
    const x = WALL_X0 + col * BS, y = WALL_TOP + row * BS;
    if (col === 2 && row >= 1) continue;                  // the doorway
    tileBlock(g, 'planks', x, y);
  }
  STATIC.out = c;
  // ---- inside
  c = canvasOf(W, H); g = c.getContext('2d');
  g.fillStyle = '#2b1a0f'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < GY; y += BS) for (let x = 0; x < W; x += BS) tileBlock(g, 'spruce', x, y, BS, .38);
  for (let y = GY; y < H; y += BS) for (let x = 0; x < W; x += BS) { tileBlock(g, 'planks', x, y, BS, .15 + (y - GY) / (H - GY) * .3); }
  g.drawImage(tex('torch', 150), 780, 820);
  const gl = g.createRadialGradient(855, 890, 10, 855, 890, 520); gl.addColorStop(0, 'rgba(255,190,80,.42)'); gl.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = gl; g.fillRect(300, 400, 1100, 1000);
  tileBlock(g, 'craft', 870, GY - BS);
  STATIC.in = c;
  // the view through the doorway from inside (bright outside)
  c = canvasOf(DW, 2 * BS); g = c.getContext('2d');
  const o = g.createLinearGradient(0, 0, 0, 2 * BS); o.addColorStop(0, '#7db8ff'); o.addColorStop(.7, '#cfeaff'); o.addColorStop(1, '#79C05A'); g.fillStyle = o; g.fillRect(0, 0, DW, 2 * BS);
  STATIC.view = c;
}
function door(x, panel, dark) {   // door panel (2 blocks tall) hinged at the left edge; panel = 0..1 width factor
  ctx.save(); ctx.translate(x, DTOP); ctx.scale(Math.max(.16, panel), 1); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tex('doort', BS), 0, 0); ctx.drawImage(tex('doorb', BS), 0, BS);
  ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(0, 0, DW, 2 * BS);
  ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 4 / Math.max(.16, panel); ctx.strokeRect(0, 0, DW, 2 * BS);
  ctx.restore();
}

// ------------------------------------------------------------------ stickman
function walkPose(t, f = 1) {
  const sw = Math.sin(t * 9.6) * f;
  return { lean: 5, air: Math.abs(sw) * 3, armF: [12 + sw * 28, 18], armB: [-12 - sw * 28, 18], legF: [sw * 30, 0], legB: [-sw * 30, 0] };
}
function stick(x, y, s, pose, face, extra = {}) { return whiteStick(Object.assign({ x, y, s, dir: 1, pose, face, faceColor: '#111' }, extra)); }

// ------------------------------------------------------------------ outside scene
function outside(t) {
  ctx.drawImage(STATIC.out, 0, 0);
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  [[80, 330, 1], [650, 480, .8]].forEach(([x, y, k], i) => { const cx = (x + t * (6 + i * 3)) % (W + 420) - 210; [[0, 1, 4, 1], [1, 0, 3, 1], [0, 2, 5, 1]].forEach(([dx, dy, w, h]) => ctx.fillRect(cx + dx * 60 * k, y + dy * 50 * k, w * 60 * k, h * 50 * k)); });
  const open = ease.inOut(prog(t, E.door_open, E.door_open + .45)), panel = Math.cos(open * rad(82));
  // doorway interior (dark room)
  const ig = ctx.createLinearGradient(0, DTOP, 0, GY); ig.addColorStop(0, '#120a05'); ig.addColorStop(1, '#2b190c'); ctx.fillStyle = ig; ctx.fillRect(DOOR_X, DTOP, DW, 2 * BS);
  const entering = t >= E.enter, u = ease.inOut(prog(t, E.enter, E.enter + .9));
  let x, y = GY, s = S;
  if (t < E.walk1) x = lerp(-90, IX, prog(t, E.walk0, E.walk1)); else x = IX;
  if (entering) { s = lerp(S, S * .6, u); y = GY - 52 * u; }
  const walking = t < E.walk1 || (entering && u < 1);
  let pose = walking ? walkPose(t, entering ? .5 : 1) : { lean: 4, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
  if (t >= E.walk1 - .1 && t < E.enter) pose = { lean: 8, armF: [lerp(10, 82, ease.out(prog(t, E.walk1 - .1, E.walk1 + .15))), 8], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };   // reaches for the handle
  const face = { eyes: 'dot', mouth: t >= E.door_open + .3 ? 'big' : 'smile', look: 0 };
  if (!entering) { door(DOOR_X, panel, .35 * (1 - panel)); stick(x, y, s, pose, face); return null; }
  else {
    ctx.save(); ctx.beginPath(); ctx.rect(DOOR_X, DTOP, DW, 2 * BS); ctx.clip();
    stick(x, y, s, pose, face);
    ctx.fillStyle = `rgba(10,5,0,${(.6 * u).toFixed(3)})`; ctx.fillRect(DOOR_X, DTOP, DW, 2 * BS);
    ctx.restore();
  }
  door(DOOR_X, panel, .35 * (1 - panel));
  return null;
}

// ------------------------------------------------------------------ inside scene
function inside(t) {
  ctx.drawImage(STATIC.in, 0, 0);
  // doorway with the bright outside
  ctx.drawImage(STATIC.view, ROOM_DOOR_X, DTOP);
  const k = prog(t, E.cut, E.emerge_walk + .75);
  const e1 = ease.out(prog(t, E.cut + .05, E.emerge_walk));
  let x, y, s, front = true, pose, face = { eyes: 'dot', mouth: 'smile', look: 0 };
  const done = t >= E.arrive;
  if (t < E.emerge_walk) {                              // still inside the doorway, growing towards the viewer
    x = ROOM_DOOR_X + DW / 2; y = GY - 50 * (1 - e1); s = lerp(S * .6, S * .95, e1); front = false; pose = walkPose(t, .5);
  } else {
    const w = prog(t, E.emerge_walk, E.arrive);
    x = lerp(ROOM_DOOR_X + DW / 2, IX, ease.inOut(w)); y = GY; s = lerp(S * .95, S, w); pose = done ? { lean: 2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] } : walkPose(t);
  }
  const wave = t >= C.a1.start - .05 && t < C.a2.start - .1;
  if (wave) pose = { lean: -2, armF: [158, 12 + Math.sin(t * 13) * 26], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
  let steam = false;
  if (t >= C.a2.start - .1 && t < C.a3.start - .05) {   // thinking: hand on the chin, eyes up, slow sway
    pose = { lean: 3 + Math.sin(t * 2) * 1.5, armF: [50, 112], armB: [18, 100], legF: [4, 0], legB: [-4, 0] };
    face = { eyes: 'dot', mouth: 'flat', look: 4 };
  }
  if (t >= C.a3.start - .05) {                          // awkward shrug
    const kk = ease.out(prog(t, C.a3.start, C.a3.start + .3));
    pose = { lean: 0, armF: [lerp(10, 105, kk), lerp(12, 40, kk)], armB: [lerp(-10, -105, kk), lerp(12, 40, kk)], legF: [4, 0], legB: [-4, 0] };
    face = { eyes: 'dot', mouth: 'o', look: 0 };
  }
  const J = stickJ(x, y, s, pose, face, front);
  // the open door panel from the inside (hinged on the left, swung towards us -> narrow sliver)
  door(ROOM_DOOR_X, .16, .25);
  return J;
}
function stickJ(x, y, s, pose, face, front) {
  if (front) return stick(x, y, s, pose, face);
  ctx.save(); ctx.beginPath(); ctx.rect(ROOM_DOOR_X, DTOP, DW, 2 * BS); ctx.clip();
  const J = stick(x, y, s, pose, face); ctx.restore(); return J;
}

// ------------------------------------------------------------------ HUD
function hook(t) {
  const k = .85 + .15 * ease.outBack(prog(t, 0, .4));
  ctx.save(); ctx.translate(540, 330); ctx.scale(k, k);
  mcText('MY FIRST VIDEO', 0, 0, { k: 10, color: '#ffffff', outline: true });
  ctx.restore();
}
const SAY = [['a1', ['Hi! This is my', 'first video!']], ['a2', ['Hmm. What do I', 'have to say?']], ['a3', ['Uh... follow', 'for more?']]];
function draw(t) {
  if (!STATIC.out) buildStatic();
  let J = null;
  if (t < E.cut) outside(t); else J = inside(t);
  hook(t);
  if (J) for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .4;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  // thinking marks
  if (J && t >= C.a2.start && t < C.a3.start) {
    const q = Math.floor((t - C.a2.start) * 3) % 3;
    for (let i = 0; i <= q; i++) ctx.fillStyle = '#fff', ctx.fillRect(J.hd[0] + 70 + i * 26, J.hd[1] - 80 - i * 14, 14, 14);
  }
  followButton(t, E.follow, 640);
}
