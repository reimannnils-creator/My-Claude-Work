// Episode 40 - "Why can't I sleep?!": night, bed in a small house, a zombie waits outside; the game says "You may not rest now, there are monsters nearby".
// He punches the zombie away, goes back to bed - the next zombie arrives. Zombie = original entity texture as a 3D box model. Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const FLOOR = 1450, BED_TOP = FLOOR - 84, WALL_X = 640, DOOR = [580, 700];
const ZOMBIE = sw => [
  { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: sw } }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: -sw } },
  { x0: -4, y0: 12, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 },
  { x0: -8, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } }, { x0: 4, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } },
  { x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
];
const stars = (() => { const r = rng(4); return Array.from({ length: 60 }, () => ({ x: WALL_X + 20 + r() * 380, y: r() * 1100, p: r() * 6 })); })();
function scene(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05081a'); g.addColorStop(1, '#101a3a'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff'; for (const s of stars) { ctx.globalAlpha = .4 + .5 * Math.sin(t * 2 + s.p); ctx.fillRect(s.x, s.y, 5, 5); } ctx.globalAlpha = 1;
  ctx.fillStyle = '#e8e8d0'; ctx.fillRect(780, 330, 110, 110); ctx.fillStyle = 'rgba(255,255,220,.12)'; ctx.fillRect(750, 300, 170, 170);          // moon
  ctx.imageSmoothingEnabled = false;
  if (!scene.tg) scene.tg = tint(IMG.grass, '#4a7a3a');
  for (let c = WALL_X / 90 | 0; c < 13; c++) { ctx.drawImage(scene.tg, c * 90, FLOOR, 91, 91); for (let r = 1; r < 6; r++) ctx.drawImage(tex('dirt', 90), c * 90, FLOOR + r * 90, 91, 91); }
  // house interior: wall of planks (dark), floor, the doorway
  for (let c = 0; c < 8; c++) for (let r = 0; r < 8; r++) { const x = c * 90, y = FLOOR - (r + 1) * 90; if (x >= WALL_X + 20) continue; ctx.drawImage(tex('planks', 90), x, y, 91, 91); }
  ctx.fillStyle = 'rgba(8,8,25,.62)'; ctx.fillRect(0, FLOOR - 720, WALL_X + 20, 720);
  for (let c = 0; c < 8; c++) ctx.drawImage(tex('planks', 90), c * 90, FLOOR, 91, 91);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, FLOOR, WALL_X + 20, 90);
  // doorway opening (night shows through)
  ctx.fillStyle = '#0c1430'; ctx.fillRect(DOOR[0], FLOOR - 270, DOOR[1] - DOOR[0] + 20, 270);
  for (let c = 0; c < 2; c++) ctx.drawImage(tex('stone', 90), WALL_X + 20, FLOOR - 720 + c * 0, 0, 0);
  ctx.fillStyle = '#3a2a18'; ctx.fillRect(WALL_X + 20, FLOOR - 720, 30, 720 - 270 + 0);                                                    // the wall edge
  // the bed: legs, base, red blanket, white pillow
  ctx.drawImage(tex('planks', 90), 40, BED_TOP + 36, 90, 50); ctx.drawImage(tex('planks', 90), 270, BED_TOP + 36, 90, 50);
  ctx.drawImage(tex('redwool', 160), 130, BED_TOP, 230, 60); ctx.drawImage(tex('whitewool', 100), 50, BED_TOP - 6, 100, 66); ctx.drawImage(tex('planks', 90), 40, BED_TOP + 56, 330, 28);
  ctx.fillStyle = 'rgba(8,8,30,.35)'; ctx.fillRect(0, 0, WALL_X + 20, FLOOR);
}
function zombie(t, x, y, o = {}) {
  const sw = o.walk ? Math.sin(t * 8) * .7 : 0; drawBoxes(x, y, 9.4, ZOMBIE(sw), { img: IMG.zombie, yaw: -62, pitch: 6, roll: o.roll || 0, outline: .35 });
  ctx.fillStyle = '#ff4040'; // eyes glow
}
const stickPose = (t) => {
  const lie = (t >= E.lie0 && t < E.rise0) || (t >= E.lie1 && t < E.rise1), walkOut = t >= E.walk0 && t < E.hit + .5, walkBack = t >= E.back0 && t < E.lie1 - .4;
  let x = 440, dir = 1, pose = { lean: 1 + Math.sin(t * 2), armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }, face = { eyes: 'dot', mouth: 'flat', look: 0 };
  if (t < E.lie0) { pose.armF = [60, 90]; face = { eyes: 'flat', mouth: 'smile', look: 0 }; }
  if (walkOut) { const p = prog(t, E.walk0, E.hit - .1); x = lerp(440, 700, ease.inOut(p)); const sw = Math.sin(t * 9) * 22; pose = { lean: 3, armF: [lerp(-20, 95, prog(t, E.hit - .3, E.hit)) + sw * (p < 1 ? 1 : 0), 10], armB: [-20 - sw, 12], legF: [sw, 10], legB: [-sw, 10] }; face = { eyes: 'dot', mouth: 'flat', look: 4 }; }
  else if (t >= E.hit + .5 && t < E.back0) { x = 700; pose = { lean: 0, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'smile', look: 0 }; }
  if (walkBack) { const p = prog(t, E.back0, E.lie1 - .4); x = lerp(700, 440, ease.inOut(p)); dir = -1; const sw = Math.sin(t * 9) * 22; pose = { lean: 3, armF: [sw, 10], armB: [-sw, 12], legF: [sw, 10], legB: [-sw, 10] }; face = { eyes: 'flat', mouth: 'smile', look: 0 }; }
  if (t >= E.rise0 && t < E.walk0) face = { eyes: 'wide', mouth: 'o', look: 4 };
  if (t >= E.rise1) { x = 440; pose = { lean: -2, armF: [150, 90], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: t < E.rise1 + 1.5 ? 'wide' : 'flat', mouth: t < E.rise1 + 1.5 ? 'o' : 'frown', look: 5 }; }
  return { lie, x, dir, pose, face };
};
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const shk = shakeOf(t, [[E.msg1, 6, 9], [E.msg2, 6, 9], [E.hit, 9, 8]]); ctx.save(); ctx.translate(shk[0], shk[1] + FLOOR * (1 - 1.08)); ctx.scale(1.08, 1.08);
  scene(t);
  // zombies
  const hitP = t >= E.hit ? t - E.hit : -1;
  if (hitP < 0 || hitP < 1.1) { const zx = 850 + (hitP >= 0 ? 420 * hitP : 0), zy = FLOOR + (hitP >= 0 ? -300 * hitP + 500 * hitP * hitP : 0); if (zx < 1500) zombie(t, zx, zy + 6, { roll: hitP >= 0 ? hitP * 7 : 0 }); }
  if (t >= E.z2in) { const p = ease.out(prog(t, E.z2in, E.z2in + .9)); zombie(t, lerp(1200, 850, p), FLOOR + 6, { walk: p < 1 }); }
  // stickman
  const S = stickPose(t), s = 1.35;
  if (S.lie) {
    const up = t >= E.lie0 && t < E.rise0 ? 1 : 1, J0 = stickJoints({ x: 0, y: 0, s, dir: 1, pose: { lean: 0, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] } });
    ctx.save(); ctx.translate(262, BED_TOP - 38); ctx.rotate(-Math.PI / 2); ctx.translate(-J0.hip[0], -J0.hip[1]);
    whiteStick({ x: 0, y: 0, s, dir: 1, pose: { lean: 0, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }, face: { eyes: 'flat', mouth: 'smile', look: 0 }, faceColor: '#111' }); ctx.restore(); void up;
  } else whiteStick({ x: S.x, y: FLOOR, s, dir: S.dir, pose: S.pose, face: S.face, faceColor: '#111' });
  if (t >= E.hit && t < E.hit + .6) sparkles(740, FLOOR - 220, t, 5, 6, 60, '#ffe08a');
  // action bar message
  for (const m of [E.msg1, E.msg2]) if (t >= m && t < m + 2.4) { const a = ease.out(prog(t, m, m + .2)) * (1 - prog(t, m + 2.0, m + 2.4)); mcText('You may not rest now,', 540, 1680, { k: 5.2, color: '#ffffff', outline: true, alpha: a }); mcText('there are monsters nearby', 540, 1745, { k: 5.2, color: '#ffffff', outline: true, alpha: a }); }
  // speech bubbles (he talks)
  const J = stickJoints({ x: S.x, y: FLOOR, s: 1.35, dir: S.dir, pose: S.pose }), hx = S.lie ? 130 : J.hd[0], hy = S.lie ? BED_TOP - 140 : J.headTop;
  const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, hx, hy - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  const sp = (id, i) => C[id].speech[i], p = (id, i, k) => C[id].pauses[i][k];
  bub(sp('z1', 0), p('z1', 0, 0) + .1, ["It's night."]); bub(p('z1', 0, 1), sp('z1', 1) + .2, ['Time to sleep.']);
  bub(sp('z2', 0), p('z2', 0, 0) + .1, ['Monsters nearby?']); bub(p('z2', 0, 1), sp('z2', 1) + .3, ["It's just one zombie."]);
  bub(sp('z3', 0), p('z3', 0, 0) + .1, ['One punch.']); bub(p('z3', 0, 1), p('z3', 1, 0) + .1, ['Okay.']); bub(p('z3', 1, 1), sp('z3', 1) + .3, ['Now I can finally sleep.']);
  bub(sp('z4', 0), p('z4', 0, 0) + .1, ['Seriously?']); bub(p('z4', 0, 1), sp('z4', 1) + .4, ['Another one?']);
  bub(sp('z5', 0), p('z5', 0, 0) + .15, ['Minecraft.']);
  ctx.restore();
  followButton(t, E.follow, 360, 'FOLLOW FOR MORE!');
}
