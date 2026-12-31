// Episode 53 - comment short "Make him kill a zombie with a gun" (@janetpalma6048). Jingle intro, comment card; Minecraft has no guns - so he uses a crossbow:
// load (original item textures: pulling 0-2, loaded), aim, three bolts, the zombie (3D box model, original texture) goes down. Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const GY = 1380, QUOTE = ['Make him kill a zombie with a gun'], SX = 300, ZX = 820;
const caps = buildCaptions([
  { cue: 'g1', text: 'A viewer asked: make him kill a zombie with a gun.' }, { cue: 'g2', text: 'But Minecraft has no guns.' },
  { cue: 'g3', text: 'It has a crossbow. Load it, aim, and fire.' }, { cue: 'g4', text: 'Take this!' },
  { cue: 'g5', text: 'Three bolts later, the zombie is down. No gun needed. Follow for more!' },
]);
const ZOMBIE = sw => [
  { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: sw } }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: -sw } },
  { x0: -4, y0: 12, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 },
  { x0: -8, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } }, { x0: 4, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } },
  { x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
];
const SHOTS = [E.s1, E.s2, E.s3], FLY = .16;
function field(t) {
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#5aa8ff'); g.addColorStop(1, '#cdeaff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, w] of [[60, 380, 240], [620, 300, 300], [380, 560, 180]]) { const xx = (x + t * 8) % (W + 300) - 150; ctx.fillRect(xx, y, w, 40); ctx.fillRect(xx + 40, y - 32, w * .55, 34); }
  ctx.imageSmoothingEnabled = false; if (!field.tg) field.tg = tint(IMG.grass, '#79c05a');
  for (let c = 0; c < 13; c++) { ctx.drawImage(field.tg, c * 90, GY, 91, 91); for (let r = 1; r < 6; r++) ctx.drawImage(tex('dirt', 90), c * 90, GY + r * 90, 91, 91); }
}
// crossbow state: 'none' | unloaded 'xb' | pulling (0-2) | loaded 'xbl'; reloading again after the first two shots
function xbSprite(t) {
  if (t < E.xb) return null;
  const last = SHOTS.filter(s => t >= s).length;
  if (last === 0) { if (t < E.load0) return 'xb'; if (t < E.load1) return 'xb' + Math.min(2, Math.floor(3 * prog(t, E.load0, E.load1))); return 'xbl'; }
  const s = SHOTS[last - 1]; if (last === 3) return 'xb';
  if (t < s + .1) return 'xb'; if (t < s + .6) return 'xb' + Math.min(2, Math.floor(3 * prog(t, s + .1, s + .6))); return 'xbl';
}
function holdXb(it, name, recoil) {
  ctx.save(); ctx.translate(it.hand[0] + 70 - recoil, it.hand[1] - 10); ctx.rotate(Math.PI * .75); ctx.imageSmoothingEnabled = false;
  const im = tex(name, 210), out = silhouette(im, '#000');
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(out, -105 + dx, -105 + dy);
  ctx.drawImage(im, -105, -105); ctx.restore();
}
function draw(t) {
  if (t < JT.end) { drawJingle(t); return; }
  const hits = SHOTS.map(s => s + FLY), shk = shakeOf(t, hits.map(h => [h, 5, 12])); ctx.save(); ctx.translate(shk[0], shk[1]);
  field(t);
  // zombie: walks in from the right, knocked back by every bolt, falls over after the third
  const n = hits.filter(h => t >= h).length, down = t >= hits[2];
  if (t >= E.zin0) {
    const walk = prog(t, E.zin0, E.zin1), x0 = lerp(1300, ZX, ease.out(walk)); let kb = n * 22, red = 0;
    for (const h of hits) if (t >= h && t < h + .14) red = 1;
    const dd = down ? prog(t, hits[2], hits[2] + .8) : 0, sw = walk < 1 ? Math.sin(t * 8) * .7 : 0;
    if (dd < 1) { ctx.save(); ctx.globalAlpha *= 1 - Math.max(0, dd - .4) / .6; ctx.translate(x0 + kb + dd * 120, GY + 6 + dd * 40); if (red) ctx.filter = 'sepia(.8) saturate(3) hue-rotate(-30deg)';
      drawBoxes(0, 0, 9.4, ZOMBIE(sw), { img: IMG.zombie, yaw: -62, pitch: 6, roll: dd * 1.5, outline: .35 }); ctx.restore(); }
    if (down && t < hits[2] + .7) for (let k = 0; k < 7; k++) { const ph = prog(t, hits[2] + .3, hits[2] + .7), an = k * .9; ctx.fillStyle = `rgba(230,230,230,${1 - ph})`; ctx.fillRect(x0 + 120 + Math.cos(an) * 100 * ph - 14, GY - 100 + Math.sin(an) * 80 * ph - 14 - 50 * ph, 28, 28); }
  }
  // bolts in flight
  SHOTS.forEach((s, i) => { if (t >= s && t < s + FLY) { const k = prog(t, s, s + FLY), zx = ZX + i * 22, x = lerp(SX + 240, zx - 40, k); ctx.save(); ctx.translate(x, GY - 205 + 2); ctx.rotate(Math.PI / 4); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('arrow', 110), -55, -55); ctx.restore(); } });
  // stickman
  const rec = SHOTS.some(s => t >= s && t < s + .15) ? 14 : 0, sp = xbSprite(t);
  let arm = 70, face = { eyes: 'dot', mouth: 'smile', look: 0 }, lean = 2 + Math.sin(t * 2);
  if (t >= E.xb) { arm = 80; face = { eyes: 'dot', mouth: 'smile', look: 3 }; }
  if (t >= E.aim) { arm = 86; lean = 5; face = { eyes: 'flat', mouth: 'flat', look: 4 }; }
  if (rec) { lean = 0; face = { eyes: 'flat', mouth: 'big', look: 4 }; }
  if (down) face = { eyes: 'happy', mouth: 'smile', look: 0 };
  whiteStick({ x: SX, y: GY, s: 1.35, dir: 1, pose: { lean, armF: [arm - 30 - (rec ? 4 : 0), 30], armB: [arm - 46, 40], legF: [10, 4], legB: [-10, 4] }, face, faceColor: '#111', item: sp ? it => holdXb(it, sp, rec) : null });
  ctx.restore();
  const sp2 = (id, k) => C[id].speech[k];
  if (t >= sp2('g2', 0) - .05 && t < sp2('g2', 1) + .4) bubble(['No guns?!'], SX, GY - 380, ease.outBack(prog(t, sp2('g2', 0) - .05, sp2('g2', 0) + .13)) * (1 - prog(t, sp2('g2', 1) + .28, sp2('g2', 1) + .4)));
  if (t >= sp2('g4', 0) - .05 && t < sp2('g4', 1) + .4) bubble(['Take this!'], SX, GY - 380, ease.outBack(prog(t, sp2('g4', 0) - .05, sp2('g4', 0) + .13)) * (1 - prog(t, sp2('g4', 1) + .28, sp2('g4', 1) + .4)));
  commentCard(t, { t0: E.card0, t1: E.card1, handle: '@janetpalma6048', ago: '2 weeks ago', lines: QUOTE, y: 160, size: 40 });
  drawCaptions(caps, t, { y: 1820, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 360, 'FOLLOW FOR MORE!');
  jingleFadeIn(t);
}
