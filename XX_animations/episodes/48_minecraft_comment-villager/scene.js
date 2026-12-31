// Episode 48 - comment short "Never hit villagers" (@Th3R3a1RAN40M). Jingle intro, comment card; he punches a villager, the iron golem walks in and launches him
// straight up (golems fling their target upward), then gives the villager a poppy. Villager and golem = original entity textures as 3D box models (mc3d.js).
const E = TL.events, C = TL.cues;
const GY = 1380, T = 8.75, QUOTE = ['Make video about never hitting villagers'];
const caps = buildCaptions([
  { cue: 'v1', text: 'A viewer asked for a video about never hitting villagers.' }, { cue: 'v3', text: 'The villager is not happy. But someone else saw it.' },
  { cue: 'v5', text: 'One swing from the iron golem, and he flies straight up.' }, { cue: 'v6', text: 'Never hit villagers. Follow for more!' },
]);
const VILLAGER = (sw) => [
  { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 22, swingX: { cy: 12, cz: 0, a: sw } }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 22, swingX: { cy: 12, cz: 0, a: -sw } },
  { x0: -4, y0: 12, z0: -3, w: 8, h: 12, d: 6, u: 16, v: 20 },
  { x0: -4, y0: 16, z0: 3, w: 8, h: 4, d: 4, u: 40, v: 38 },                                   // crossed arms
  { x0: -4, y0: 24, z0: -4, w: 8, h: 10, d: 8, u: 0, v: 0 }, { x0: -1, y0: 25, z0: 4, w: 2, h: 4, d: 2, u: 24, v: 0 },
];
const GOLEM = (sw, arm, give = 0) => [
  { x0: -7, y0: 0, z0: -2.5, w: 6, h: 16, d: 5, u: 37, v: 0, swingX: { cy: 16, cz: 0, a: sw } }, { x0: 1, y0: 0, z0: -2.5, w: 6, h: 16, d: 5, u: 60, v: 0, swingX: { cy: 16, cz: 0, a: -sw } },
  { x0: -4.5, y0: 16, z0: -3, w: 9, h: 5, d: 6, u: 0, v: 70 }, { x0: -9, y0: 21, z0: -5.5, w: 18, h: 12, d: 11, u: 0, v: 40 },
  { x0: -13, y0: 3, z0: -3, w: 4, h: 30, d: 6, u: 60, v: 21, swingX: { cy: 31, cz: 0, a: arm - sw * .6 } }, { x0: 9, y0: 3, z0: -3, w: 4, h: 30, d: 6, u: 60, v: 58, swingX: { cy: 31, cz: 0, a: arm + give + sw * .6 } },
  { x0: -4, y0: 33, z0: -2, w: 8, h: 10, d: 8, u: 0, v: 0 }, { x0: -1, y0: 34, z0: 6, w: 2, h: 4, d: 2, u: 24, v: 0 },
];
function village(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#5aa8ff'); g.addColorStop(1, '#cdeaff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, w] of [[60, 380, 240], [620, 300, 300], [380, 560, 180]]) { const xx = (x + t * 8) % (W + 300) - 150; ctx.fillRect(xx, y, w, 40); ctx.fillRect(xx + 40, y - 32, w * .55, 34); }
  ctx.imageSmoothingEnabled = false;                                                     // house in the background
  for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) ctx.drawImage(tex('planks', 90), 40 + c * 90, GY - 360 + r * 90, 91, 91);
  for (let r = 0; r < 4; r++) { ctx.drawImage(tex('log', 90), -50, GY - 360 + r * 90, 91, 91); ctx.drawImage(tex('log', 90), 490, GY - 360 + r * 90, 91, 91); }
  ctx.fillStyle = '#6b4a2b'; ctx.beginPath(); ctx.moveTo(-80, GY - 360); ctx.lineTo(265, GY - 560); ctx.lineTo(610, GY - 360); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(30,40,70,.22)'; ctx.fillRect(-50, GY - 360, 631, 360);
  if (!village.tg) village.tg = tint(IMG.grass, '#79c05a');
  for (let c = 0; c < 13; c++) { ctx.drawImage(village.tg, c * 90, GY, 91, 91); for (let r = 1; r < 7; r++) ctx.drawImage(tex('dirt', 90), c * 90, GY + r * 90, 91, 91); }
}
function draw(t) {
  if (t < JT.end) { drawJingle(t); return; }
  const shk = shakeOf(t, [[E.punch, 6, 10], [E.swing, 18, 7]]); ctx.save(); ctx.translate(shk[0], shk[1]);
  village(t);
  // villager: knocked back a little and flashing red after the punch, angry cloud puffs
  const kb = t >= E.punch ? 30 * ease.out(prog(t, E.punch, E.punch + .25)) : 0, red = t >= E.punch && t < E.punch + .4 ? .55 * (1 - prog(t, E.punch, E.punch + .4)) : 0;
  const vx = 300 - kb;
  ctx.save(); if (red) ctx.filter = `sepia(1) saturate(6) hue-rotate(-40deg) brightness(${1 - red * .3})`;
  drawBoxes(vx, GY + 4, T, VILLAGER(0), { img: IMG.villager, yaw: -65, pitch: 6, outline: .35 }); ctx.restore();
  if (t >= E.punch + .2 && t < E.golem1 + 1.5) for (let k = 0; k < 4; k++) { const ph = ((t - E.punch) * 1.2 + k * .25) % 1; ctx.fillStyle = `rgba(60,60,70,${(1 - ph) * .8})`; ctx.fillRect(vx - 40 + k * 26 + Math.sin(k + t) * 6, GY - 340 - ph * 90, 24, 18); }
  // iron golem: walks in, swings both arms up, later holds out a poppy
  if (t >= E.golem0) {
    const walk = prog(t, E.golem0, E.golem1), step = prog(t, E.poppy - .6, E.poppy), gx = lerp(lerp(1300, 820, ease.out(walk)), 640, ease.inOut(step)), sw = walk < 1 || (step > 0 && step < 1) ? Math.sin(t * 7) * .5 : 0;
    const swing = t >= E.swing - .25 && t < E.swing + .6 ? (t < E.swing ? -.6 * prog(t, E.swing - .25, E.swing) : lerp(-2.6, 0, ease.inOut(prog(t, E.swing + .1, E.swing + .6)))) : 0;
    const give = t >= E.poppy ? -1.35 * ease.out(prog(t, E.poppy, E.poppy + .4)) : 0;
    const r = drawBoxes(gx, GY + 4, T, GOLEM(sw, swing, give), { img: IMG.golem, yaw: -62, pitch: 6, outline: .35 });
    if (t >= E.poppy + .2) { const p = r.proj(11, 31 - 28 * Math.cos(1.35), 28 * Math.sin(1.35)); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('poppy', 96), p[0] - 60, p[1] - 110, 110, 110); if (t > E.poppy + .4) sparkles(p[0], p[1] - 60, t, 4, 5, 60, '#ff6b6b'); }
  }
  // the stickman: punches, turns, gets launched
  const s = 140 * 2 / 222; let x = 560, y = GY, pose = { lean: 1 + Math.sin(t * 2), armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }, face = { eyes: 'dot', mouth: 'smile', look: 0 }, rot = 0;
  if (t >= E.punch - .25 && t < E.punch + .35) { const k = t < E.punch ? ease.in(prog(t, E.punch - .25, E.punch)) : 1 - prog(t, E.punch + .1, E.punch + .35); pose = { lean: 8 * k, armF: [lerp(10, 92, k), lerp(12, 0, k)], armB: [-30, 20], legF: [16, 4], legB: [-14, 4] }; face = { eyes: 'flat', mouth: 'big', look: 0 }; }
  if (t >= E.golem0 + .4 && t < E.swing) { pose = { lean: -4, armF: [40, 60], armB: [-30, 40], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'wide', mouth: 'o', look: 6 }; }
  if (t >= E.swing) { const a = t - E.swing; y = GY - 2600 * a + 0 * a * a; rot = a * 9; pose = { lean: 0, armF: [160, 20], armB: [-160, -20], legF: [30, 30], legB: [-30, 30] }; face = { eyes: 'x', mouth: 'o', look: 0 }; x = 560 - 80 * a; }
  if (y > -400) { ctx.save(); ctx.translate(x, y - 140); ctx.rotate(rot); ctx.translate(-x, -(y - 140)); whiteStick({ x, y, s, dir: -1, pose, face, faceColor: '#111' }); ctx.restore(); }
  if (t >= E.swing && t < E.swing + .5) sparkles(620, GY - 200, t, 6, 8, 120, '#ffffff');
  ctx.restore();
  if (t >= E.punch && t < E.punch + .8) { const k = ease.outBack(prog(t, E.punch, E.punch + .25)) * (1 - prog(t, E.punch + .6, E.punch + .8)); ctx.save(); ctx.translate(280, GY - 430); ctx.scale(k, k); mcText('POW!', 0, 0, { k: 9, color: '#ffff55', outline: true }); ctx.restore(); }
  const sp = (id, i) => C[id].speech[i];
  if (t >= sp('v2', 0) - .05 && t < sp('v2', 1) + .4) bubble(['Take that!'], 560, GY - 300, ease.outBack(prog(t, sp('v2', 0) - .05, sp('v2', 0) + .13)) * (1 - prog(t, sp('v2', 1) + .28, sp('v2', 1) + .4)));
  if (t >= sp('v4', 0) - .05 && t < sp('v4', 1) + .4) bubble(['Uh oh.'], 560, GY - 300, ease.outBack(prog(t, sp('v4', 0) - .05, sp('v4', 0) + .13)) * (1 - prog(t, sp('v4', 1) + .28, sp('v4', 1) + .4)));
  commentCard(t, { t0: E.card0, t1: E.card1, handle: '@Th3R3a1RAN40M', ago: '2 weeks ago', lines: QUOTE, y: 160, size: 38 });
  drawCaptions(caps, t, { y: 1820, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 360, 'FOLLOW FOR MORE!');
  jingleFadeIn(t);
}
