// Episode 68 - Part C: chapters 8-10 (the fall, Mending, the End), outro, thumbnail and the frame dispatcher.
// ---------------------------------------------------------------------------------------------------------------------- 8 the fall (water bucket)
const CLX = 630, CTOP = 540, FS = 1.5;                                                                    // cliff edge x and top y
function ch8(t) {
  const d = E.c8, c = CH[7];
  lfSkyGround(t, GY, {});
  ctx.imageSmoothingEnabled = false; if (!ch8.g) ch8.g = tint(IMG.grass, '#79c05a'); for (let x = 0; x < CLX; x += 90) ctx.drawImage(ch8.g, x, CTOP, 91, 91); tiles('stone', 0, CTOP + 90, CLX, GY - CTOP - 90 + 90, 90);
  // ruler along the cliff: first 3 blocks free, then 20 x half a heart
  const rp = show(t, d.blocks - .5, .5);
  if (rp > 0) { ctx.save(); ctx.globalAlpha *= rp; const per = (GY - CTOP) / 23; for (let i = 0; i < 23; i++) { ctx.fillStyle = i < 3 ? '#55ff55' : '#ff5555'; ctx.globalAlpha = rp * (t >= d.free ? 1 : .55); ctx.fillRect(CLX + 10, CTOP + i * per + 1, 22, per - 2); } ctx.globalAlpha = rp; mcText('23', CLX + 80, (CTOP + GY) / 2 - 10, { k: 12, color: '#ffffff', outline: true }); mcText('BLOCKS', CLX + 80, (CTOP + GY) / 2 + 58, { k: 4.4, color: '#ffffff', outline: true }); ctx.restore(); }
  if (t >= d.free) { const a = show(t, d.free, .4) * (1 - show(t, d.bucket - .3, .3)); ctx.save(); ctx.globalAlpha *= a; lfPanel(930, 160, 900, 200, { fill: 'rgba(20,20,30,.85)' }); mcText('FIRST 3 BLOCKS: FREE', 980, 225, { k: 5.2, align: 'left', color: '#55ff55', outline: true }); mcText('EACH BLOCK AFTER: -1/2 HEART', 980, 300, { k: 5.2, align: 'left', color: '#ff7a7a', outline: true, alpha: show(t, d.half, .3) }); ctx.restore(); }
  // the Stick on the cliff, then the real fall at the silent beat w5
  const w5 = d.w5, fallP = prog(t, w5[0], w5[1] - .25);
  let sx = 380 + 180 * ease.inOut(prog(t, d.tall, d.edge + 1.2)), sy = CTOP, pose, item, arm;
  const inAir = t >= w5[0] && t < w5[1] - .25;
  if (t >= d.bucket) { arm = 115; item = it => holdTool(it, 'waterb', arm, { size: 150 }); }
  if (inAir) { sx = lerp(sx, 1180, ease.inOut(fallP)); sy = lerp(CTOP, GY, ease.in(fallP)); pose = { lean: -2, armF: [150, 20], armB: [-150, -20], legF: [10, 6], legB: [-10, 6] }; arm = undefined; item = t > w5[1] - 1.0 ? (it => holdTool(it, 'waterb', 150, { size: 150 })) : undefined; }
  if (t >= w5[1] - .25) { sx = 1180; sy = GY; }
  // water block placed under him just before landing
  const wat = t >= w5[1] - .85 ? pop(t, w5[1] - .85, .25) : 0;
  const ghost = t >= d.blocks + .2 && t < d.free;
  if (!ghost || true) { if (wat > 0) { ctx.save(); ctx.globalAlpha *= .85; ctx.translate(1180, GY - 5); ctx.scale(wat, wat); const wt = tint(IMG.watert, '#3f76e4'); ctx.drawImage(wt, 0, 0, 16, 16, -60, -110, 120, 120); ctx.restore(); } }
  if (t < w5[0] || inAir || t >= w5[1] - .25) stick(t, { x: sx, y: sy, s: FS, arm, item, pose, face: t >= d.edge && t < d.bucket ? { eyes: 'wide', mouth: 'o', look: 3 } : undefined });
  if (wat > 0 && t >= w5[1] - .25) { ctx.save(); ctx.globalAlpha *= .5; const wt2 = tint(IMG.watert, '#3f76e4'); ctx.drawImage(wt2, 0, 0, 16, 16, 1120, GY - 110, 120, 120); ctx.restore(); }
  if (t >= w5[1] - .25 && t < w5[1] + .8) { const a = (t - w5[1] + .25); for (let i = 0; i < 14; i++) { const an = -Math.PI * (.1 + i * .06), r = 60 + a * 220; ctx.fillStyle = 'rgba(170,210,255,' + (1 - a) + ')'; ctx.fillRect(1180 + Math.cos(an) * r - 5, GY - 60 + Math.sin(an) * r * 1.3 + a * a * 200 - 5, 12, 12); } }
  // "what if": ghost Stick without water
  if (ghost) {
    const gp = prog(t, d.blocks + .3, d.blocks + 2.1), gx = lerp(620, 1000, gp), gy = lerp(CTOP, GY, ease.in(gp)), landed = gp >= 1;
    ctx.save(); ctx.globalAlpha *= .45 * (1 - show(t, d.free - .4, .4)); stick(t, { x: gx, y: gy, s: FS, pose: landed ? { lean: 80, armF: [100, 20], armB: [-80, 20], legF: [60, 0], legB: [40, 0] } : { lean: 0, armF: [150, 20], armB: [-150, -20], legF: [10, 6], legB: [-10, 6] }, face: landed ? { eyes: 'x', mouth: 'frown', look: 0 } : { eyes: 'wide', mouth: 'o', look: 0 } }); ctx.restore();
    ctx.save(); ctx.globalAlpha *= 1 - show(t, d.free - .4, .4); hearts(760, 330, 20 * (1 - ease.in(gp)), { s: 34 }); if (landed) { const k = pop(t, d.blocks + 2.1, .4); ctx.translate(1100, 450); ctx.scale(k, k); mcText('23 BLOCKS = 20 DAMAGE = DEAD', 0, 0, { k: 6, color: '#ff5555', outline: true }); } ctx.restore();
  }
  if (t >= d.cancels) { const k = pop(t, d.thousand, .4); ctx.save(); ctx.translate(1300, 300); ctx.scale(k, k); mcText('1000 BLOCKS = 0 DAMAGE', 0, 0, { k: 6, color: '#55ff55', outline: true }); ctx.restore(); }
  say(t, 'h3', ['Water bucket!'], sx, sy - 340); say(t, 'h5', ['I meant', 'to do that.'], 1180, GY - 340);
  return { hp: 20 };
}
// ---------------------------------------------------------------------------------------------------------------------- 9 Mending in the pile of boots
const PILE = (() => { const r = rng(31), out = []; for (let i = 0; i < 46; i++) { const x = (r() - .5) * 520, lim = 210 * Math.pow(Math.max(0, 1 - Math.abs(x) / 270), .9); out.push({ x, y: -r() * lim, rot: (r() - .5) * 1.2, k: r() }); } out.sort((a, b) => b.y - a.y); return out; })();
function ch9(t) {
  const d = E.c9, PXc = 1180;
  lfSkyGround(t, GY, {});
  const dig = prog(t, d.digs, d.there), removed = Math.floor(clamp(dig) * 38), t0 = d.digs + .15;
  PILE.forEach((b, i) => { const gone = i >= PILE.length - removed; if (!gone) bootsIcon(PXc + b.x, GY - 40 + b.y, 76, { rot: b.rot }); });
  for (let k = 0; k < Math.min(removed, 38); k++) { const ts = t0 + k * ((d.there - t0) / 38), a = (t - ts) / .9; if (a > 0 && a < 1) { const dir = k % 2 ? 1 : -1; bootsIcon(PXc + dir * (40 + a * 330) - 0, GY - 130 - Math.sin(a * Math.PI) * 260 + a * 130, 76, { rot: a * 9 * dir, a: 1 - a * .6 }); } }
  if (t < d.book + 6 && t >= d.book && t < d.digs) { }
  const bk = t >= d.there ? pop(t, d.there, .4) : 0;
  if (bk > 0) { glowOrb2(PXc, GY - 150, 190, '#c58bff', .6); ico('book', PXc, GY - 150 - Math.sin(t * 3) * 8, 150, { k: bk }); sparkles(PXc, GY - 150, t, 8, 10, 120, '#e3c2ff'); }
  if (t >= d.mending && t < d.repairs) tooltip(t, d.mending, d.repairs - .1, PXc, GY - 420, 'Enchanted Book', [['Mending', '#a8a8a8']]);
  // Stick digs with bare hands, then holds the book
  let arm = t >= d.digs && t < d.there ? swingArm(t, d.digs, .42) : undefined; const holdB = t >= d.mending;
  stick(t, { x: 700, arm, face: t >= d.never && t < d.digs ? { eyes: 'flat', mouth: 'frown', look: 3 } : undefined, item: holdB ? (it => { ctx.save(); ctx.translate(it.hand[0] + 40, it.hand[1] - 50); ico('book', 0, 0, 110); ctx.restore(); }) : null, pose: holdB ? { lean: 2, armF: [120, 20], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] } : undefined });
  // pickaxe repair panel
  const rp = win(t, d.repairs - .1, d.treasure - .3, .4, .5);
  if (rp > 0) { ctx.save(); ctx.globalAlpha *= rp; lfPanel(1000, 160, 840, 360, { fill: 'rgba(20,20,30,.85)' }); mcText('MENDING', 1420, 215, { k: 6, color: '#c58bff', outline: true }); const q = ease.inOut(prog(t, d.repairs + .6, d.worth - .3)), dur = lerp(.12, 1, q); ico('dpick', 1130, 350, 170); const bw = 440, bx = 1230; ctx.fillStyle = '#000'; ctx.fillRect(bx - 4, 322, bw + 8, 40); ctx.fillStyle = dur < .3 ? '#ff5555' : dur < .6 ? '#ffd84a' : '#55ff55'; ctx.fillRect(bx, 326, bw * dur, 32);
    mcText('DURABILITY', 1230, 300, { k: 3.6, align: 'left', outline: true }); mcText('XP -> REPAIR', 1420, 440, { k: 5, color: '#8fff3f', outline: true });
    for (let i = 0; i < 6; i++) { const a = ((t - d.repairs - .5 - i * .35) % 2.1) / 1.0; if (t > d.repairs + .5 && a > 0 && a < 1) { ctx.fillStyle = '#8fff3f'; const ox = lerp(1700, 1140, ease.in(a)), oy = 340 + Math.sin(a * 6 + i) * 60 - a * 20; ctx.fillRect(ox - 8, oy - 8, 16, 16); } } ctx.restore(); }
  const tp = win(t, d.treasure - .1, d.days75 + .4, .4, .5);
  if (tp > 0) { ctx.save(); ctx.globalAlpha *= tp; lfPanel(1000, 160, 840, 360, { fill: 'rgba(20,10,40,.88)', stroke: '#c58bff' }); mcText('TREASURE ENCHANTMENT', 1420, 215, { k: 5.4, color: '#ffff55', outline: true }); mcText('ONLY FROM:', 1420, 285, { k: 4.2, color: '#ffffff', outline: true, alpha: show(t, d.treasure + .3, .3) });
    [['FISHING', 'rod', d.where], ['VILLAGERS', null, d.where + .9], ['LOOT CHESTS', null, d.where + 1.7]].forEach(([s, ic, t0], i) => { const k = pop(t, t0 - .6, .3); if (ic) ico(ic, 1110, 355 + i * 62, 60, { k }); else { ctx.save(); ctx.globalAlpha *= k; ctx.fillStyle = i === 1 ? '#3fae4a' : '#8a5a2b'; ctx.fillRect(1082, 330 + i * 62, 56, 50); ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeRect(1082, 330 + i * 62, 56, 50); ctx.restore(); } mcText(s, 1180, 362 + i * 62, { k: 5, align: 'left', outline: true, alpha: k }); }); ctx.restore(); }
  say(t, 'i2', ['I never found', 'it again.'], 700, GY - 440); say(t, 'i4', ['Mending!'], 700, GY - 440); say(t, 'i6', ['Seventy-five days', 'for one book.'], 700, GY - 440);
  return { hp: 20 };
}
// ---------------------------------------------------------------------------------------------------------------------- 10 the End (also used by the outro)
function dragon(t, x, y, s, o = {}) {
  const fl = Math.sin(t * 4.2 + (o.ph || 0)), dir = o.dir ?? -1; ctx.save(); ctx.translate(x, y); ctx.scale(s * (dir < 0 ? 1 : -1), s); ctx.rotate(o.tilt || 0); ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = '#000'; if (o.flash) ctx.filter = 'brightness(2.2) saturate(.3)';
  const body = '#1b1626', wing = '#2a2140', wing2 = '#14101c';
  const W1 = (a, col) => { ctx.save(); ctx.translate(-10, -30); ctx.rotate(a); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(40, -250); ctx.lineTo(120, -170); ctx.lineTo(170, -290); ctx.lineTo(230, -150); ctx.lineTo(300, -230); ctx.lineTo(300, -40); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#3a2f58'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(40, -250); ctx.moveTo(0, 0); ctx.lineTo(170, -290); ctx.moveTo(0, 0); ctx.lineTo(300, -230); ctx.stroke(); ctx.restore(); };
  W1(.15 + fl * .5, wing2);
  ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(90, -14); ctx.quadraticCurveTo(230, -50, 380, 30); ctx.quadraticCurveTo(230, 30, 90, 48); ctx.closePath(); ctx.fill(); ctx.stroke();   // tail
  ctx.beginPath(); ctx.ellipse(0, 0, 125, 54, 0, 0, 7); ctx.fill(); ctx.stroke();                                                                                                       // body
  ctx.beginPath(); ctx.moveTo(-90, -26); ctx.lineTo(-175, -70); ctx.lineTo(-215, -48); ctx.lineTo(-120, 24); ctx.closePath(); ctx.fill(); ctx.stroke();                              // neck
  ctx.beginPath(); ctx.moveTo(-205, -92); ctx.lineTo(-300, -70); ctx.lineTo(-315, -40); ctx.lineTo(-230, -34); ctx.lineTo(-180, -48); ctx.closePath(); ctx.fill(); ctx.stroke();       // head
  ctx.fillStyle = '#d36bff'; ctx.shadowColor = '#d36bff'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(-250, -66, 9, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = '#000'; ctx.fillStyle = '#e8e0f5'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-296 + i * 16, -42); ctx.lineTo(-290 + i * 16, -26); ctx.lineTo(-284 + i * 16, -42); ctx.fill(); }
  W1(-.05 + fl * .5, wing); ctx.restore();
}
function crystal(t, x, y, s = 1, a = 1) { ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y + Math.sin(t * 2 + x) * 6); ctx.rotate(t * .8); glowOrb2(0, 0, 120 * s, '#ff6bd6', .7); ctx.fillStyle = '#ff9be8'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, -48 * s); ctx.lineTo(34 * s, 0); ctx.lineTo(0, 48 * s); ctx.lineTo(-34 * s, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
const PIL = [[330, 4], [760, 5], [1560, 4]];
function bossBar(t, frac, x = W / 2, y = 130) { const w = 900; ctx.save(); mcText('Ender Dragon', x, y - 26, { k: 4.6, outline: true }); ctx.fillStyle = '#000'; ctx.fillRect(x - w / 2 - 5, y - 5, w + 10, 38); ctx.fillStyle = '#2b1442'; ctx.fillRect(x - w / 2, y, w, 28); ctx.fillStyle = '#c040ff'; ctx.fillRect(x - w / 2, y, w * frac, 28); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x - w / 2, y, w * frac, 8); ctx.fillStyle = '#000'; for (let i = 1; i < 10; i++) ctx.fillRect(x - w / 2 + i * w / 10 - 2, y, 4, 28); ctx.restore(); }
function endBG(t) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a0614'); g.addColorStop(.6, '#241240'); g.addColorStop(1, '#1a0d2c'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); stars(t, 1); tiles('endstone', 0, GY, W, 210, 90); }
const BEDX = [1060, 1230, 1400];
function endScene(t, o) {                                                                       // o: {hpBoss, stickX, hurt, showStick}
  const d = E.c10; endBG(t);
  const destroyT = k => d.destroy + .4 + k * .6;
  PIL.forEach(([x, n], k) => { for (let i = 0; i < n; i++) ctx.drawImage(tex('obsidian', 90), x - 45, GY - 90 * (i + 1), 91, 91); const alive = t < destroyT(k); if (alive) crystal(t, x, GY - 90 * n - 80, 1, pop(t, d.crystals - .3 + k * .15, .4)); });
  const sk = shakeOf(t, [[d.w6[0] + .6, 20, 6], [d.w6[0] + 1.45, 20, 6], [d.w6[0] + 2.3, 26, 6], [d.revenge + .9, 24, 7]] .concat([0, 1, 2].map(k => [destroyT(k), 8, 8]))); ctx.save(); ctx.translate(sk[0], sk[1]);
  // portal ring (eyes of ender)
  const ep = win(t, d.eyes - .2, d.crystals - .2, .4, .5); if (ep > 0) { ctx.save(); ctx.globalAlpha *= ep; ctx.translate(960, 640); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, x = Math.cos(a) * 250, y = Math.sin(a) * 90; ctx.fillStyle = '#2c4a3a'; ctx.fillRect(x - 28, y - 18, 56, 36); ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeRect(x - 28, y - 18, 56, 36); const on = t >= d.eyes + .2 + i * .12; if (on) { ctx.fillStyle = '#5fffd1'; ctx.shadowColor = '#5fffd1'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.shadowBlur = 0; } } if (t >= d.portal) { ctx.fillStyle = 'rgba(10,0,30,.9)'; ctx.beginPath(); ctx.ellipse(0, 0, 210, 66, 0, 0, 7); ctx.fill(); sparkles(0, 0, t, 5, 12, 200, '#9fe8ff'); } ctx.restore(); }
  // dragon
  const revT = d.revenge + .1; let dx = 1250 + 430 * Math.cos(.5 * t), dy = 330 + 80 * Math.sin(.9 * t), tilt = 0;
  if (t >= revT - .4 && t < revT + 3.4) { const dv = prog(t, revT - .4, revT + .9), back = prog(t, revT + .9, revT + 3.4); dx = lerp(dx, 640, ease.inOut(dv)) * (1 - back) + dx * back; dy = lerp(dy, 700, ease.inOut(dv)) * (1 - back) + dy * back; tilt = .25 * Math.sin(dv * Math.PI); }
  const hitFlash = [0, 1, 2].some(k => t >= d.w6[0] + .6 + k * .85 && t < d.w6[0] + .6 + k * .85 + .25);
  dragon(t, dx, dy, 1.0, { dir: dx > 700 ? -1 : -1, tilt, flash: hitFlash });
  // beds
  BEDX.forEach((x, k) => { const p0 = d.bed + .5 + k * .35, boom = d.w6[0] + .6 + k * .85; if (t >= p0 && t < boom) bedIcon(x, GY - 38, 80 * pop(t, p0, .25), 0); if (t >= boom) blast(x, GY - 90, boom, t, [tex('endstone', 120), tex('obsidian', 120)], 30 + k); });
  [0, 1, 2].forEach(k => { if (t >= destroyT(k)) blast(PIL[k][0], GY - 90 * PIL[k][1] - 80, destroyT(k), t, [tex('obsidian', 120)], 40 + k); });
  ctx.restore();
  if (o.showStick !== false) {
    let sx = o.stickX, pose, face, arm;
    if (o.stickX === undefined) sx = 440;
    if (o.hurt) { pose = { lean: 12, armF: [40, 20], armB: [-40, 20], legF: [8, 0], legB: [-8, 0] }; face = { eyes: 'x', mouth: 'frown', look: 0 }; }
    stick(t, { x: sx, pose, face, arm });
    return sx;
  }
}
function ch10(t) {
  const d = E.c10, w6 = d.w6; let bx = 440;
  if (t >= d.bed && t < d.bed + 1.3) bx = lerp(440, 1010, ease.inOut(prog(t, d.bed, d.bed + 1.0)));
  if (t >= d.bed + 1.3 && t < w6[0] + .3) bx = 1010;
  if (t >= w6[0] + .3) bx = lerp(1010, 300, ease.inOut(prog(t, w6[0] + .3, w6[0] + 1.6)));
  const hurt = t >= d.revenge + .9;
  const frac = t < w6[0] + .6 ? 1 : 1 - .8 * ease.inOut(prog(t, w6[0] + .6, w6[0] + 2.8));
  const sx = endScene(t, { stickX: bx, hurt }), hp = hurt ? 1 : 20;
  // boss bar and facts
  bossBar(t, frac);
  const hpA = show(t, d.hp, .4) * (1 - show(t, d.eyes - .3, .3)); if (hpA > 0) { ctx.save(); ctx.globalAlpha *= hpA; mcText('200 HEALTH', W / 2, 250, { k: 8, color: '#c040ff', outline: true }); const hh = show(t, d.hearts, .3); ctx.globalAlpha *= hh; mcText('= 100 HEARTS', W / 2, 330, { k: 8, color: '#ff5555', outline: true }); ctx.restore(); }
  if (t >= d.destroy) mcText('CRYSTALS HEAL THE DRAGON: DESTROY THEM FIRST', W / 2, 230, { k: 4.2, color: '#ff9be8', outline: true, alpha: win(t, d.destroy - .1, d.plan - .2, .3, .4) });
  if (t >= d.plan - .1 && t < d.bed + .4) { const k = pop(t, d.plan, .4); ctx.save(); ctx.translate(960, 330); ctx.scale(k, k); bedIcon(-180, 0, 70, 0); mcText('BEDS EXPLODE IN THE END', 40, 14, { k: 5.2, align: 'left', color: '#ffffff', outline: true }); ctx.restore(); }
  if (t >= d.revenge + .9 && t < d.revenge + 1.6) { ctx.fillStyle = `rgba(255,0,0,${.4 * (1 - prog(t, d.revenge + .9, d.revenge + 1.6))})`; ctx.fillRect(0, 0, W, H); }
  say(t, 'j3', ['Bed. Bed.', 'Bed. Run!'], sx ?? 440, GY - 440);
  return { hp };
}
// ---------------------------------------------------------------------------------------------------------------------- outro / end screen / thumbnail
function outro(t) {
  const d = E.outro, sx = endScene(t, { stickX: 300, hurt: true });
  bossBar(t, .2);
  const k1 = pop(t, d.o1i[1][0], .4); ctx.save(); ctx.translate(W / 2, 250); ctx.scale(k1, k1); mcText('DRAGON: 20 HEARTS LEFT', 0, 0, { k: 6.5, color: '#c040ff', outline: true }); ctx.restore();
  const k2 = pop(t, d.o1i[2][0], .4); ctx.save(); ctx.translate(W / 2, 330); ctx.scale(k2, k2); mcText('STICKMAN: HALF A HEART', 0, 0, { k: 6.5, color: '#ff5555', outline: true }); ctx.restore();
  say(t, 'o2', ['Is it too late', 'to buy a fish?'], 300, GY - 440); say(t, 'o4', ['And bring', 'more boots!'], 300, GY - 440);
  if (t >= d.o3i[1][0] - .1) { const a = show(t, d.o3i[1][0] - .1, .3); ctx.save(); ctx.globalAlpha *= a; commentPrompt(t, d.o3i[1][0], 520, { x: W / 2 + 240, title: 'PART 2: HOW SHOULD HE FINISH IT?', chips: [{ label: 'A: BEDS', color: '#d63a2f', size: 50 }, { label: 'B: BOW', color: '#2a7fd4', size: 50 }], chipW: 340 }); ctx.restore(); }
  if (t >= d.o3i[3][0]) subscribeCTA(t, d.o3i[3][0] - .2, W / 2 + 240, 820, { click: 1.3 });
  return { hp: 1 };
}
function thumb() {                                                                              // thumbnail (render with --stills -1, scale to 1280x720)
  endBG(0); const gl = ctx.createRadialGradient(1380, 300, 50, 1380, 300, 700); gl.addColorStop(0, 'rgba(200,64,255,.45)'); gl.addColorStop(1, 'rgba(200,64,255,0)'); ctx.fillStyle = gl; ctx.fillRect(700, 0, 1220, 800);
  dragon(1.2, 1450, 330, 1.45, { tilt: .08 });
  mcText('HARDCORE', 80, 210, { k: 25, align: 'left', color: '#ff5555', outline: true }); mcText('100 DAYS', 80, 430, { k: 25, align: 'left', color: '#ffff55', outline: true }); mcText('AS A STICKMAN', 90, 575, { k: 11, align: 'left', color: '#ffffff', outline: true });
  hearts(90, 650, 1, { s: 60 }); stick(0, { x: 1560, y: GY + 150, s: 3.0, face: { eyes: 'wide', mouth: 'o', look: 0 }, pose: { lean: -3, armF: [128, 12], armB: [-128, -12], legF: [8, 6], legB: [-8, 6] }, dir: -1 }); bootsIcon(1000, 870, 150, { rot: -.2 }); ico('book', 1180, 900, 120, { rot: .15 });
}
// ---------------------------------------------------------------------------------------------------------------------- frame
const TITLES = ['FIRST NIGHT', 'STAIR MINING', 'FISHING', 'THE CREEPER', 'POWDER SNOW', 'THE NETHER', 'DIAMONDS', 'THE FALL', 'MENDING', 'THE END'];
const CHFN = [ch1, ch2, ch3, ch4, ch5, ch6, ch7, ch8, ch9, ch10];
function dayHUD(t, ci, outroT) {
  const day = outroT ? 100 : (() => { const c = CH[ci], prev = ci === 0 ? 0 : DAYS[ci - 1], k = ease.out(prog(t, c.t0 + .3, c.t0 + 1.6)); let n = Math.round(lerp(prev, DAYS[ci], k)); if (ci === 0 && t >= E.c1.day2) n = 2; return n; })();
  mcText('DAY ' + day, W / 2, 64, { k: 7, color: '#ffff55', outline: true });
}
function draw(t) {
  if (t < 0) { thumb(); return; }
  const ci = (() => { for (let i = 9; i >= 0; i--) if (t >= CH[i].t0) return i; return -1; })(), outroT = t >= E.outro.o1, endT = t >= E.outro.end;
  let st = { hp: 20 };
  if (endT) endBG(t);
  else if (outroT) st = outro(t);
  else if (ci < 0) { intro(t); stick(t, { x: 1600, face: t >= E.intro.in3 ? { eyes: 'wide', mouth: 'o', look: 0 } : undefined }); say(t, 'in3', ['What could possibly', 'go wrong?'], 1600, GY - 440); }
  else st = CHFN[ci](t) || st;
  if (ci >= 0 && !endT) { hearts(70, 96, st.hp, { frozen: st.frozen }); dayHUD(t, Math.max(0, ci), outroT); }
  if (ci >= 0 && !outroT) { const c = CH[ci]; lfCard(t, c.t0, c.card1, ci + 1, TITLES[ci], { style: 'mc', k: 9, sub: 'DAY ' + DAYS[ci] }); }
  lfHUD(t, { index: outroT ? -1 : ci, count: 10, chapters: CH, style: 'mc' });
  lfCaptions(caps, t);
  if (endT) { lfEndScreen(t, E.outro.end, { l1: 'MORE STICKMAN STORIES', l2: 'MINECRAFT NUMBERS', l3: 'SUBSCRIBE' }); ctx.save(); ctx.globalAlpha *= ease.out(prog(t, E.outro.end, E.outro.end + .5)); stick(t, { x: 1560, y: GY + 190, s: 1.5, pose: { lean: 0, armF: [160, 20], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] }, face: { eyes: 'happy', mouth: 'big', look: 0 }, dir: -1 }); ctx.restore(); }
}
