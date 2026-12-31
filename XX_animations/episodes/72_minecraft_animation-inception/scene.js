// Episode 72 - comment short: "Animate an animation, which animated an animation, which animated an animator, which animated a video." A studio with a stickman and a monitor; the monitor shows the same studio
// (scaled by S), whose monitor shows it again ... The camera zooms one level deeper on each "which animated", the deepest level is "this video", then it zooms out to the first frame (the end equals the start: loop).
// Camera = geometric zoom: scale S^-u about the point c(u) = SCY * (1 - S^u) / (1 - S) (the centres of the nested frames lie on one vertical line). Pure function of t.
const E = TL.events, C = TL.cues, TOTAL = TL.total;
const FW = 900, FH = 1070, FCY = 865;                              // frame size, screen y of the frame centre
const MW = 680, MH = 600, MCY = -165, SW = 620, SH = 540;         // monitor bezel / screen (frame coordinates, origin = frame centre)
const S = Math.min(SW / FW, SH / FH);                              // scale of the next level inside the screen
const caps = buildCaptions([
  { cue: 'c1', text: 'A viewer asked: animate an animation, which animated an animation, which animated an animator, which animated a video.' },
  { cue: 'c2', text: 'Wait. Is that this video?!' }, { cue: 'c3', text: 'Send me your weirdest idea in the comments, and subscribe!' },
]);
const LINES = [['ANIMATE AN ANIMATION', E.l1], ['WHICH ANIMATED AN ANIMATION', E.l2], ['WHICH ANIMATED AN ANIMATOR', E.l3], ['WHICH ANIMATED A VIDEO', E.l4]];
const ZOOMS = [E.z1, E.z2, E.z3, E.z4];
function level(t) { let u = 0; ZOOMS.forEach(t0 => { u += ease.inOut(prog(t, t0, t0 + .8)); }); return u * (1 - ease.inOut(prog(t, E.out0, E.out1))); }
function studio(t, i, vis) {                                       // one frame, origin = its centre; draws the next level inside its monitor
  const hue = (210 + 55 * i) % 360, g = ctx.createLinearGradient(0, -FH / 2, 0, FH / 2); g.addColorStop(0, `hsl(${hue},42%,26%)`); g.addColorStop(1, `hsl(${hue},42%,13%)`);
  ctx.fillStyle = g; ctx.fillRect(-FW / 2, -FH / 2, FW, FH);
  ctx.fillStyle = `hsl(${hue},42%,8%)`; ctx.fillRect(-FW / 2, FH / 2 - 70, FW, 70);
  mcText(['ANIMATION', 'ANIMATION', 'ANIMATOR', 'VIDEO'][Math.min(i, 3)], 0, MCY - MH / 2 - 28, { k: 5, color: '#ffff55', outline: true });                                     // floor
  ctx.save(); ctx.fillStyle = '#0b0d12'; roundRect(-MW / 2, MCY - MH / 2, MW, MH, 34); ctx.fill(); ctx.strokeStyle = '#3a4350'; ctx.lineWidth = 8; ctx.stroke(); ctx.restore();   // bezel
  ctx.save(); ctx.beginPath(); ctx.rect(-SW / 2, MCY - SH / 2, SW, SH); ctx.clip(); ctx.fillStyle = '#000'; ctx.fillRect(-SW / 2, MCY - SH / 2, SW, SH);
  if (vis * S > .012 && i < 9) { ctx.translate(0, MCY); ctx.scale(S, S); studio(t, i + 1, vis * S); }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.moveTo(-SW / 2, MCY - SH / 2); ctx.lineTo(-SW / 2 + 200, MCY - SH / 2); ctx.lineTo(-SW / 2, MCY - SH / 2 + 320); ctx.closePath(); ctx.fill();   // glass reflection
  ctx.fillStyle = '#2a313b'; ctx.fillRect(-70, MCY + MH / 2, 140, 60);                                       // stand
  ctx.fillStyle = '#7a5230'; ctx.fillRect(-FW / 2 + 20, MCY + MH / 2 + 55, FW - 40, 46); ctx.fillStyle = '#9a6a40'; ctx.fillRect(-FW / 2 + 20, MCY + MH / 2 + 55, FW - 40, 10);   // desk
  const w = Math.sin(t * 9 + i * 1.7), pose = { lean: 4, armF: [100 + 26 * w, 30], armB: [100 - 26 * w, 30], legF: [4, 0], legB: [-4, 0] };
  whiteStick({ x: 0, y: FH / 2 - 28, s: 1.15, dir: 1, pose, face: { eyes: 'happy', mouth: 'smile', look: 3 }, faceColor: '#111' });   // the animator, typing
}
function draw(t) {
  ctx.fillStyle = '#0a1018'; ctx.fillRect(0, 0, W, H);
  const u = level(t), Z = Math.pow(S, -u), cy = MCY * (1 - Math.pow(S, u)) / (1 - S);
  ctx.save(); ctx.beginPath(); ctx.rect(540 - FW / 2, FCY - FH / 2, FW, FH); ctx.clip();
  ctx.translate(540, FCY); ctx.scale(Z, Z); ctx.translate(0, -cy); studio(t, 0, Z);
  ctx.restore();
  ctx.strokeStyle = '#000'; ctx.lineWidth = 10; ctx.strokeRect(540 - FW / 2, FCY - FH / 2, FW, FH);
  // ---- the request, line by line (fades away while the camera zooms out, so the last frame equals the first)
  const fo = 1 - ease.inOut(prog(t, E.out0, E.out0 + .5));
  if (fo > 0) {
    ctx.save(); ctx.globalAlpha *= fo; mcText('A VIEWER ASKED:', 540, 82, { k: 4.5, color: '#ffb347', outline: true });
    LINES.forEach(([s, t0], k) => { if (t >= t0) { const a = ease.out(prog(t, t0, t0 + .25)), last = k === LINES.reduce((m, l, j) => (t >= l[1] ? j : m), 0); mcText(s, 540, 142 + k * 54, { k: 5, color: last ? '#ffff55' : '#ffffff', outline: true, alpha: a }); } });
    ctx.restore();
  }
  if (t >= E.wow && t < E.out0) { const k = ease.outBack(prog(t, E.wow, E.wow + .25)) * (1 - prog(t, E.out0 - .25, E.out0)); ctx.save(); ctx.translate(540, 600); ctx.scale(k, k); mcText('THIS VIDEO?!', 0, 0, { k: 11, color: '#ff5555', outline: true }); ctx.restore(); }
  drawCaptions(caps, t, { y: 1470, size: 56, maxW: 960, hi: '#ffff55', strokeW: 12 });
  const ui = 1 - prog(t, TOTAL - .5, TOTAL - .15);
  ctx.save(); ctx.globalAlpha *= ui;
  commentPrompt(t, E.prompt + .2, 150, { title: 'YOUR WEIRDEST IDEA?', chips: [] });
  subscribeCTA(t, E.sub, 540, 1640, { click: 1.0 });
  ctx.restore();
}
