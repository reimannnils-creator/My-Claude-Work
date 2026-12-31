// Episode 68 - Part B: chapters 4-7 (creeper + thunderstorm, powder snow, the Nether, diamonds at Y -59).
function bolt(t, x, t0) {
  const a = t - t0; if (a < 0 || a > .35) return; const r = rng(Math.floor(a * 30) + 3), pts = [[x, 0]]; for (let i = 1; i <= 9; i++) pts.push([x + (r() - .5) * 110, i * GY / 9]);
  ctx.save(); ctx.lineJoin = 'round'; ctx.shadowColor = '#9fd0ff'; ctx.shadowBlur = 40; for (const [c, w] of [['#9fd0ff', 22], ['#ffffff', 9]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); } ctx.restore();
}
const RAIN = Array.from({ length: 110 }, (_, i) => { const r = rng(40 + i); return { x: r() * 2100 - 100, y: r() * 1100, sp: 1400 + r() * 700, l: 40 + r() * 50 }; });
function rainFx(t, k) { if (k <= 0) return; ctx.save(); ctx.strokeStyle = `rgba(190,210,255,${.55 * k})`; ctx.lineWidth = 3; for (const d of RAIN) { const y = (d.y + t * d.sp) % (GY + 100), x = d.x - y * .25; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - d.l * .25, y + d.l); ctx.stroke(); } ctx.restore(); }
function crater(x, rx) { ctx.fillStyle = '#2a1d12'; ctx.beginPath(); ctx.ellipse(x, GY + 14, rx, rx * .2, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#1a120b'; ctx.beginPath(); ctx.ellipse(x, GY + 18, rx * .7, rx * .13, 0, 0, 7); ctx.fill(); }
function hut(t, open) {                                                                         // small plank hut on the left with a door
  ctx.imageSmoothingEnabled = false; tiles('planks', 130, GY - 300, 300, 300, 100); for (let c = 0; c < 4; c++) ctx.drawImage(tex('cobble', 100), 80 + c * 120, GY - 400, 121, 101); ctx.fillStyle = '#1a1006'; ctx.fillRect(330, GY - 200, 100, 200);
  if (!open) { ctx.drawImage(tex('planks', 100), 330, GY - 200, 100, 100); ctx.drawImage(tex('planks', 100), 330, GY - 100, 100, 100); ctx.strokeStyle = '#3a2210'; ctx.lineWidth = 6; ctx.strokeRect(330, GY - 200, 100, 200); }
}
// ---------------------------------------------------------------------------------------------------------------------- 4 creeper
function ch4(t) {
  const d = E.c4, c = CH[3], storm = ease.inOut(prog(t, d.storm, d.storm + 1.2)) * (1 - ease.inOut(prog(t, d.end + .4, d.end + 1.6)));
  lfSkyGround(t, GY, { top: mixHex('#4f9cff', '#232a38', storm), bottom: mixHex('#cdeaff', '#59647a', storm) });
  if (storm > 0) { ctx.fillStyle = `rgba(10,14,28,${.28 * storm})`; ctx.fillRect(0, 0, W, H); }
  hut(t, false);
  const hitT = d.knock - .1, boom1 = d.boomt, bolt1 = d.storm + 1.6, boom2 = d.boomc, sk = shakeOf(t, [[boom1, 18, 6], [bolt1, 8, 9], [boom2, 30, 5], [d.charged + .1, 8, 9]]);
  ctx.save(); ctx.translate(sk[0], sk[1]);
  // Stick: x(t)
  let sx = 700, pose, arm, item, face, dir = 1;
  if (t >= d.hug && t < d.noted) { const p = prog(t, d.hug, d.hug + 1.6); sx = lerp(700, 880, ease.inOut(p)); pose = { lean: 3, armF: [100, 6], armB: [-100, -6], legF: [Math.sin(t * 8) * 22, 0], legB: [-Math.sin(t * 8) * 22, 0] }; face = { eyes: 'happy', mouth: 'big', look: 3 }; }
  if (t >= d.noted && t < d.sprint) { const p = prog(t, d.noted, d.noted + 1.0); sx = lerp(880, 760, ease.inOut(p)); face = { eyes: 'flat', mouth: 'flat', look: 0 }; pose = { lean: -4, armF: [20, 20], armB: [-20, 20], legF: [-Math.sin(t * 7) * 20, 0], legB: [Math.sin(t * 7) * 20, 0] }; dir = 1; }
  if (t >= d.sprint) { sx = lerp(760, 1180, ease.out(prog(t, d.sprint + .2, hitT))); pose = undefined; if (t < hitT + .6) { arm = swingArm(t, hitT - .3, .5); item = it => holdTool(it, 'isword', arm); } else { pose = walkPose(t * 0, 9, 2); } }
  if (t >= d.hut) { const p = prog(t, d.hut, d.hut + 2.6); sx = lerp(1180, 380, ease.inOut(p)); dir = -1; pose = walkPose(t, 12); arm = undefined; item = null; }
  const inHut = t >= d.hut + 2.6, hide = inHut && t < d.notthere + 1.4;
  if (!hide) stick(t, { x: sx, arm, item, pose, face, dir }); else { ctx.save(); hut(t, true); ctx.restore(); ctx.drawImage(tex('planks', 100), 330, GY - 200, 100, 100); ctx.drawImage(tex('planks', 100), 330, GY - 100, 100, 100); }
  say(t, 'd2', ['Maybe it just', 'needs a hug.'], sx, GY - 440); say(t, 'd4', ['Right. Noted.', 'Never hugging again.'], sx, GY - 440); say(t, 'd6', ['That was close.'], sx, GY - 440); say(t, 'd9', ['I will be inside my hut.', 'A very deep hut.'], sx, GY - 440);
  // creeper 1
  if (t >= d.creeper - .6 && t < boom1) {
    let x = 1900, walk = false, sw = 0;
    const comeP = prog(t, d.creeper - .5, d.creeper + 2.0); x = lerp(1900, 1450, ease.out(comeP)); walk = comeP < 1;
    if (t >= hitT) { const a = prog(t, hitT, hitT + .6); x = lerp(1450, 1760, ease.out(a)); walk = false; }
    const swell = t >= d.far - .2 ? prog(t, d.far - .1, boom1) : (t >= d.fuse && t < d.fuse + 1.5 ? prog(t, d.fuse, d.fuse + 1.5) * .0 : 0);
    const lift = t >= hitT && t < hitT + .6 ? Math.sin(prog(t, hitT, hitT + .6) * Math.PI) * 120 : 0;
    creeper(t, x, GY - lift, { walk, swell, flip: false });
    if (t >= d.fuse && t < d.lethal) mcText('FUSE: 1.5 s', x, GY - 390, { k: 5, color: '#ff5555', outline: true });
    if (t >= d.knock && t < d.close) mcText('SPRINT HIT = KNOCKBACK!', 1230, 240, { k: 6, color: '#ffff55', outline: true, alpha: show(t, d.knock, .3) * (1 - prog(t, d.close - .5, d.close)) });
  }
  if (t >= boom1) { crater(1760, 190); blast(1760, GY - 150, boom1, t, [tex('dirt', 120), tex('grass', 120)], 5); }
  if (t >= d.tried && t < d.noted) mcText('LAST TIME: BOOM.', 1450, GY - 480, { k: 5.5, color: '#ff7a7a', outline: true, alpha: show(t, d.tried, .3) * (1 - prog(t, d.noted - .2, d.noted)) });
  // thunderstorm: charged creeper 2
  rainFx(t, storm); bolt(t, 1480, d.charged - .1); bolt(t, 600, bolt1);
  if (t >= d.storm + 1.0 && t < boom2) {
    const comeP = prog(t, d.storm + 1.0, d.storm + 3.4), x = lerp(1900, 1480, ease.out(comeP)), charged = t >= d.charged - .1, swell = t >= d.wise ? prog(t, d.wise, boom2) : 0;
    creeper(t, x, GY, { walk: comeP < 1, swell, charged });
  }
  if (t >= boom2) { crater(1480, 270); blast(1480, GY - 150, boom2, t, [tex('dirt', 120), tex('grass', 120)], 9); }
  if (t >= d.charged && t < d.hut) { const k = pop(t, d.charged, .4); ctx.save(); ctx.translate(1380, 250); ctx.scale(k, k); mcText('CHARGED CREEPER', 0, 0, { k: 6.5, color: '#7fd4ff', outline: true }); if (t >= d.twice) mcText('POWER 6  (NORMAL: 3)', 0, 80, { k: 5, color: '#ffffff', outline: true, alpha: show(t, d.twice, .3) }); ctx.restore(); }
  ctx.restore();
  // danger panel (blast vs health)
  const pp = win(t, d.fuse - .2, d.hug - .2, .4, .5);
  if (pp > 0) { ctx.save(); ctx.globalAlpha *= pp; lfPanel(900, 140, 950, 300, { fill: 'rgba(30,10,10,.85)', stroke: '#ff5555' }); mcText('ON HARD DIFFICULTY', 1375, 190, { k: 5, color: '#ffff55', outline: true }); const k1 = ease.out(prog(t, d.lethal, d.lethal + .7)), k2 = ease.out(prog(t, d.lethal + .5, d.lethal + 1.1));
    mcText('BLAST', 960, 262, { k: 4.2, align: 'left', color: '#ff7a7a', outline: true }); ctx.fillStyle = '#ff3b30'; ctx.fillRect(1120, 240, 700 * k1, 44); mcText('UP TO 64.5 HP', 1130, 262, { k: 4.2, align: 'left', outline: true, alpha: k1 });
    mcText('YOU', 960, 352, { k: 4.2, align: 'left', color: '#8fff8f', outline: true }); ctx.fillStyle = '#55ff55'; ctx.fillRect(1120, 330, 217 * k2, 44); mcText('20 HP', 1350, 352, { k: 4.2, align: 'left', outline: true, alpha: k2 });
    if (t >= d.lethal + 1.0) mcText('LETHAL!', 1650, 400, { k: 6, color: '#ff5555', outline: true, alpha: show(t, d.lethal + 1.0, .3) }); ctx.restore(); }
  return { hp: 20 };
}
// ---------------------------------------------------------------------------------------------------------------------- 5 powder snow
const MTN = [[100, 420, 500], [520, 300, 560], [980, 480, 460], [1380, 360, 540], [1740, 450, 480]];
function ch5(t) {
  const d = E.c5, PX0 = 900, PW = 270, SNK = 270;
  const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#9fc8ff'); g.addColorStop(1, '#eaf4ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#c9d8ea'; for (const [x, h, w] of MTN) { ctx.beginPath(); ctx.moveTo(x - w / 2, GY); ctx.lineTo(x, GY - h - 160); ctx.lineTo(x + w / 2, GY); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - w * .13, GY - h - 160 + h * .26); ctx.lineTo(x, GY - h - 160); ctx.lineTo(x + w * .13, GY - h - 160 + h * .26); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#c9d8ea'; }
  tiles('snow', 0, GY, W, 90); tiles('dirt', 0, GY + 90, W, 300);
  const freeze = ease.inOut(prog(t, d.sink + 1.0, d.seven + 3.0)) * (t < d.boots ? 1 : 1 - ease.out(prog(t, d.boots + .8, d.boots + 2.2)));
  // Stick: walk to the patch, sink, boots, climb out, walk across
  const sunkIn = t >= d.sink + .2, climb = prog(t, d.boots + .9, d.boots + 2.0);
  let sx = lerp(300, 1035, ease.inOut(prog(t, d.snowy - .6, d.trap + .6))), off = 0, pose, face;
  if (t >= d.trap + .6) { sx = 1035; off = sunkIn ? 200 * ease.in(prog(t, d.sink + .2, d.sink + 1.0)) * (1 - ease.out(climb)) : 0; }
  if (t >= d.stand + .8) { sx = lerp(1035, 1500, ease.inOut(prog(t, d.stand + .8, d.stand + 3.2))); off = 0; pose = walkPose(t, 8); }
  if (t < d.sink + .2) pose = walkPose(t, 8); if (t >= d.cold && t < d.boots) face = { eyes: 'flat', mouth: 'frown', look: 0 };
  const hint = t >= d.trap - .1 && t < d.cold ? 1 : 0;
  ctx.imageSmoothingEnabled = false; for (let r = 0; r < SNK / 90; r++) for (let c = 0; c < PW / 90; c++) ctx.drawImage(tex('psnow', 90), PX0 + c * 90, GY + r * 90, 91, 91);
  if (off > 3) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, GY + 6); ctx.clip(); stick(t, { x: sx, pose, face, y: GY + off }); ctx.restore(); } else stick(t, { x: sx, pose, face, y: GY });
  if (hint > 0) { ctx.save(); ctx.strokeStyle = '#ff5555'; ctx.lineWidth = 6; ctx.setLineDash([22, 14]); ctx.globalAlpha *= show(t, d.trap, .3); ctx.strokeRect(PX0 - 4, GY - 4, PW + 8, 100); ctx.setLineDash([]); mcText('POWDER SNOW', PX0 + PW / 2, GY - 40, { k: 5, color: '#ff5555', outline: true }); ctx.restore(); }
  // frost overlay + frozen hearts + timers
  if (freeze > 0) { const gg = ctx.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1100); gg.addColorStop(0, 'rgba(140,200,255,0)'); gg.addColorStop(1, `rgba(150,210,255,${.55 * freeze})`); ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H); }
  let hp = 20, tick = 0; for (let k = 0; k < 3; k++) if (t >= d.hurts + .3 + k * .9 && t < d.boots) tick++; if (t >= d.boots) tick = 3; hp = 20 - tick;
  if (t >= d.boots && t < d.boots + 2.5) hp = 17 + prog(t, d.boots + 1.2, d.boots + 2.5) * 3 * 0;
  if (t >= d.seven && t < d.boots) { const p = prog(t, d.seven, d.seven + 3.2); mcText('FREEZING IN: ' + Math.max(0, 7 - 7 * p).toFixed(1) + ' s', sx, GY - 560, { k: 5, color: '#9fe6ff', outline: true }); }
  if (t >= d.hurts && t < d.boots) mcText('-1 HP EVERY 2 s', sx, GY - 625, { k: 5, color: '#ff7a7a', outline: true, alpha: show(t, d.hurts, .3) });
  if (t >= d.boots && t < d.boots + 1.5) bootsIcon(sx + 20, lerp(GY - 560, GY - 40 + off * .6, ease.in(prog(t, d.boots + .1, d.boots + 1.0))), 150, { k: pop(t, d.boots + .1, .35), a: 1 - prog(t, d.boots + 1.0, d.boots + 1.4) });
  if (t >= d.stand) { const k = pop(t, d.stand, .4); ctx.save(); ctx.translate(960, 300); ctx.scale(k, k); mcText('LEATHER BOOTS = STAND ON POWDER SNOW', 0, 0, { k: 5.2, color: '#55ff55', outline: true }); ctx.restore(); }
  say(t, 'e3', ['Why is it so cold?', 'My hearts turned blue!'], sx, GY - 440 + off); say(t, 'e5', ['The boots!', 'I kept the boots!'], sx, GY - 440 + off); say(t, 'e7', ['I told you. Boots', 'are valuable.'], sx, GY - 440);
  return { hp, frozen: Math.round(10 * freeze) };
}
// ---------------------------------------------------------------------------------------------------------------------- 6 the Nether
function netherBG(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); [[0, '#1a0506'], [.4, '#3a0e0b'], [.8, '#5c1409'], [1, '#2a0808']].forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(20); ctx.imageSmoothingEnabled = false; for (let x = 0; x < W; x += 120) { const rows = 1 + Math.floor(r() * 3); for (let y = 0; y < rows; y++) ctx.drawImage(tex(r() < .12 && y === rows - 1 ? 'glowstone' : 'netherrack', 120), x, y * 120, 121, 121); }
  ctx.fillStyle = 'rgba(30,0,0,.5)'; ctx.fillRect(0, 0, W, 360); tiles('netherrack', 0, GY, W, 210, 120);
  const lt = tint(IMG.lavat, '#ffffff'); for (let x = 1560; x < W; x += 120) for (let y = GY; y < H; y += 120) drawStrip('lavat', t, x, y, 121, 121, 6, lt);
  const glow = ctx.createLinearGradient(0, GY - 300, 0, GY + 100); glow.addColorStop(0, 'rgba(255,90,20,0)'); glow.addColorStop(1, 'rgba(255,90,20,.25)'); ctx.fillStyle = glow; ctx.fillRect(0, GY - 300, W, 400);
}
function bedIcon(x, y, s, rot = 0, a = 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= a; ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-s, -s * .1, s * 2, s * .55); ctx.strokeRect(-s, -s * .1, s * 2, s * .55); ctx.fillStyle = '#d62e2e'; ctx.fillRect(-s * .1, -s * .4, s * 1.1, s * .5); ctx.strokeRect(-s * .1, -s * .4, s * 1.1, s * .5); ctx.fillStyle = '#ffffff'; ctx.fillRect(-s * .95, -s * .4, s * .8, s * .5); ctx.strokeRect(-s * .95, -s * .4, s * .8, s * .5); ctx.restore(); }
function ch6(t) {
  const d = E.c6, PX = 1000, B = 90, c = CH[5]; netherBG(t);
  const sk = shakeOf(t, [[d.bedboom, 14, 6], [d.gone + .4, 16, 6]]); ctx.save(); ctx.translate(sk[0], sk[1]);
  // portal
  const lit = t >= d.nine + 1.7, pf = prog(t, d.nine + 1.7, d.nine + 2.8);
  for (let r = 0; r < 5; r++) for (let cc = 0; cc < 4; cc++) { const frame = cc === 0 || cc === 3 || r === 0 || r === 4; if (frame) ctx.drawImage(tex('obsidian', B), PX + cc * B, GY - (5 - r) * B, B + 1, B + 1); else if (lit) { ctx.save(); ctx.globalAlpha *= pf; drawStrip('portal', t, PX + cc * B, GY - (5 - r) * B, B + 1, B + 1, 8); ctx.restore(); } }
  // mining 10 obsidian
  const n = clamp(Math.floor((t - d.obs - .2) / .35), 0, 10) + (t >= d.nine ? 0 : 0), mining = t >= d.obs && t < d.nine + 1.4;
  let sx = 520, arm, item; if (mining) { arm = swingArm(t, d.obs, .35); item = it => holdTool(it, 'dpick', arm); }
  if (t >= d.nine + 1.4 && t < d.fact) { sx = 520; }
  stick(t, { x: sx, arm, item });
  if (t >= d.obs - .2) { const a = win(t, d.obs - .2, d.fact, .3, .5); ctx.save(); ctx.globalAlpha *= a; lfPanel(70, 170, 760, 230, { fill: 'rgba(20,10,30,.85)' }); mcText('OBSIDIAN: ' + n + ' / 10', 110, 225, { k: 5.4, align: 'left', outline: true }); for (let i = 0; i < 10; i++) { if (i < n) ico('obsidian', 120 + i * 66, 290, 56); else { ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 3; ctx.strokeRect(92 + i * 66, 262, 56, 56); } } if (t >= d.nine) mcText('10 x 9.4 s = 94 s', 110, 365, { k: 5.4, align: 'left', color: '#ffff55', outline: true, alpha: show(t, d.nine, .3) }); ctx.restore(); }
  if (t >= d.nine + 1.4 && t < d.nine + 2.4) { ico('flint', 1000 + 180, GY - 520 + (t - d.nine - 1.4) * 40, 100); sparkles(1180, GY - 330, t, 3, 10, 120, '#ffd8a8'); }
  // 1 block in the Nether = 8 in the Overworld
  const fp = win(t, d.eight - .3, d.rule2 - .2, .4, .5);
  if (fp > 0) { ctx.save(); ctx.globalAlpha *= fp; lfPanel(870, 150, 980, 300, { fill: 'rgba(20,10,30,.88)' }); mcText('NETHER', 1000, 205, { k: 5, color: '#ff8a6a', outline: true }); ico('netherrack', 1000, 300, 100, { k: pop(t, d.eight, .3) }); mcText('1 BLOCK', 1000, 385, { k: 4, outline: true }); mcText('=', 1130, 300, { k: 9, outline: true }); mcText('OVERWORLD', 1500, 205, { k: 5, color: '#8fff8f', outline: true }); for (let i = 0; i < 8; i++) ico('dirt', 1260 + i * 68 - 0, 300, 64, { k: pop(t, d.eight + .3 + i * .08, .25) }); mcText('8 BLOCKS', 1520, 385, { k: 4, outline: true, alpha: show(t, d.eight + .8, .3) }); ctx.restore(); }
  // beds explode
  if (t >= d.beds - .3 && t < d.bedboom) { const k = pop(t, d.beds - .3, .35); bedIcon(1450, GY - 140, 130 * k, -.1); ctx.save(); ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(1450, GY - 140, 170, 0, 7); ctx.moveTo(1330, GY - 260); ctx.lineTo(1570, GY - 20); ctx.stroke(); ctx.restore(); mcText('BEDS EXPLODE HERE!', 1450, GY - 400, { k: 6, color: '#ff5555', outline: true }); }
  if (t >= d.bedboom) blast(1450, GY - 140, d.bedboom, t, [tex('netherrack', 120), tex('lavat', 120)], 12);
  // ghast + fireball + Return to Sender
  const gA = t >= d.ghast - .3 ? 1 : 0, dead = t >= d.gone + .4, gt = t - (d.gone + .4);
  if (gA && !(dead && gt > 1.2)) { const gx = 1470, gy = 400 + Math.sin(t * 1.6) * 16 + (dead ? 360 * ease.in(prog(gt, 0, .9)) : 0), shoot = t >= d.shoots - .6 && t < d.gone + .4; ghast(t, gx, gy, { shoot, roll: dead ? -1.5 * ease.in(prog(gt, 0, .7)) : 0, alpha: dead ? 1 - prog(gt, .6, 1.2) : pop(t, d.ghast - .3, .5), flash: dead && gt < .5 ? (Math.floor(gt * 14) % 2 ? .6 : .2) : 0, T: 7 }); }
  const fb0 = d.shoots + .2, fbHit = d.ret + 1.0, fbBack = d.punch + .6;
  if (t >= fb0 && t < fbBack + .9) { let fx, fy; if (t < fbHit) { const p = prog(t, fb0, fbHit); fx = lerp(1380, 760, p); fy = lerp(420, 640, p); } else { const p = prog(t, fbHit, fbHit + .8); fx = lerp(760, 1440, p); fy = lerp(640, 430, p); } if (t < d.gone + .4) fireball(fx, fy, 110, t); }
  ctx.restore();
  if (t >= d.ret + .8 && t < d.ret + 1.3) { arm = 150; }
  if (t >= d.ret) { stick(t, { x: 520, arm: t >= fbHit - .35 && t < fbHit + .25 ? swingArm(t, fbHit - .35, .6) : 100, face: { eyes: 'wide', mouth: 'big', look: 3 } }); }
  // advancement toast
  if (t >= d.adv + .3 && t < d.end + 1.5) { const k = ease.out(prog(t, d.adv + .3, d.adv + .8)) * (1 - ease.in(prog(t, d.end + .6, d.end + 1.2))), x = lerp(W + 20, 1130, k), y = 330, w = 640, h = 150; ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#000'; ctx.fillRect(-4, -4, w + 8, h + 8); ctx.fillStyle = '#313131'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#5a5a5a'; ctx.fillRect(0, 0, w, 6); ctx.fillRect(0, 0, 6, h); ctx.fillStyle = '#1c1c1c'; ctx.fillRect(0, h - 6, w, 6); ctx.fillRect(w - 6, 0, 6, h); ctx.fillStyle = '#212121'; ctx.fillRect(22, 28, 96, 96); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('fireball', 128), 30, 36, 80, 80); mcText('Advancement Made!', 140, 52, { k: 5.2, align: 'left', color: '#ffff55' }); mcText('Return to Sender', 140, 108, { k: 5.2, align: 'left', color: '#ffffff' }); ctx.restore(); }
  say(t, 'f3', ['Not even a', 'tiny nap?'], 520, GY - 440); say(t, 'f5', ['Return to sender!'], 520, GY - 440);
  return { hp: 20 };
}
// ---------------------------------------------------------------------------------------------------------------------- 7 diamonds at Y -59
function ch7(t) {
  const d = E.c7, B = 90, TY = GY - 270;                                                      // tunnel: y = GY-270 .. GY (3 blocks high)
  ctx.fillStyle = '#111116'; ctx.fillRect(0, 0, W, H); tiles('deepslate', 0, 150, W, TY - 150, B); tiles('deepslate', 0, GY, W, B, B); tiles('bedrock', 0, GY + B, W, H - GY - B, B);
  mcText('Y -59', 130, TY - 40, { k: 5, color: '#ffd84a', outline: true }); const bp = show(t, d.bedrock, .4); if (bp > 0) { ctx.save(); ctx.globalAlpha *= bp; mcText('BEDROCK', 1700, GY + 150, { k: 5.4, color: '#ffffff', outline: true }); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(1700, GY + 100); ctx.lineTo(1700, GY + 70); ctx.stroke(); ctx.restore(); }
  const walk = clamp((t - d.tunnel) / (d.sparkle + 1.0 - d.tunnel)), digEnd = 1050, tx = lerp(220, 880, ease.inOut(walk));
  // air tunnel grows with the Stick
  const tunnelEnd = t < d.tunnel ? 300 : Math.min(W, tx + 330); ctx.fillStyle = '#0b0b0f'; ctx.fillRect(0, TY, Math.max(tunnelEnd, 300), 270);
  for (let i = 0; i < 4; i++) if (tx > 320 + i * 190 || t > d.sparkle) ico('torch', 260 + i * 210, GY - 120, 66);
  // diamonds in the wall
  const ds = t >= d.sparkle - .3; if (ds) { for (const [dx, dy] of [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]]) ctx.drawImage(tex('dore', B), 1130 + dx * B, TY + dy * B, B + 1, B + 1); sparkles(1220, TY + 135, t, 21, 10, 130, '#9ff8ff'); }
  // mining the diamonds
  const mine = t >= d.rich - .2 && t < d.behind, nD = clamp(Math.floor((t - d.rich) / .45) + 1, 0, 8) * (t >= d.rich ? 1 : 0);
  let sx = tx, arm, item;
  if (t >= d.sparkle + 1.0) sx = 880; if (t >= d.rich - .2) { sx = 1000; arm = swingArm(t, d.rich - .2, .35); item = it => holdTool(it, 'ipick', arm); }
  if (t >= d.behind) { sx = lerp(1000, 1260, ease.inOut(prog(t, d.behind, d.behind + 1.4))); arm = swingArm(t, d.behind, .4); item = t < d.lava ? it => holdTool(it, 'ipick', arm) : null; }
  if (t >= d.lava && t < d.place) { sx = 1260 - 150 * ease.out(prog(t, d.lava, d.lava + .8)); arm = undefined; item = undefined; }
  if (t >= d.place) { sx = 1110; arm = 150; item = it => ico('cobble', it.hand[0] + 10, it.hand[1] - 40, 70, { a: 1 - prog(t, d.place + .5, d.place + .8) }); }
  // diamond items fly up
  if (mine || (t >= d.rich && t < d.rich + 4)) for (let i = 0; i < Math.min(5, nD); i++) { const a = clamp((t - d.rich - i * .45) / .9); if (a > 0 && a < 1) ico('diamond', 1130 + i * 20 + a * (sx - 1130 - i * 20), TY + 40 - Math.sin(a * Math.PI) * 110 + a * 80, 64); }
  if (t >= d.rich) { const cnt = Math.min(8, nD); lfPanel(70, 170, 360, 110, { fill: 'rgba(20,20,30,.8)' }); ico('diamond', 125, 225, 64); mcText('x ' + cnt, 175, 238, { k: 6, align: 'left', color: '#7ff8ff', outline: true }); }
  // the lava behind the next block
  const wallX = 1500, lv = t >= d.lava ? ease.out(prog(t, d.lava, d.lava + 1.3)) : 0, plug = t >= d.place + .3 ? 1 : 0;
  if (t < d.lava) for (let r = 0; r < 3; r++) ctx.drawImage(tex('deepslate', B), wallX, TY + r * B, B + 1, B + 1);
  const lw = plug ? 0 : 0; const flow = Math.min(lv, plug ? lv : 1); ctx.save(); ctx.beginPath(); ctx.rect(1230, TY - 90, 800, 450); ctx.clip(); ctx.imageSmoothingEnabled = false; const lt = tint(IMG.lavat, '#ffffff');
  if (t >= d.lava) { const reach = plug ? Math.max(0, 1500 - 1370 - 0) * 0 : 0; const edge = lerp(1500 + 90, 1500 - 270, flow); for (let x = Math.max(1500 - 270, 1500 - 270); x < 1500 + 400; x += 90) { if (x + 90 < edge) continue; if (plug && x < 1360) continue; for (let y = TY; y < TY + 270; y += 90) drawStrip('lavat', t, x, y, 91, 91, 6, lt); } for (let x = 1500; x < 1500 + 400; x += 90) for (let y = TY - 90; y < TY; y += 90) drawStrip('lavat', t, x, y, 91, 91, 6, lt); }
  ctx.restore(); if (plug) for (let r = 0; r < 3; r++) ctx.drawImage(tex('cobble', B), 1350, TY + r * B, B + 1, B + 1);
  if (t >= d.lava && !plug) { const g = ctx.createRadialGradient(1600, TY + 90, 20, 1600, TY + 90, 600); g.addColorStop(0, 'rgba(255,120,30,.45)'); g.addColorStop(1, 'rgba(255,120,30,0)'); ctx.fillStyle = g; ctx.fillRect(1000, 100, 900, 800); }
  stick(t, { x: sx, arm, item, s: 1.3, y: GY, face: t >= d.lava && t < d.place + .6 ? { eyes: 'wide', mouth: 'o', look: 3 } : undefined });
  if (t >= d.intime) { const k = pop(t, d.intime, .4); ctx.save(); ctx.translate(960, 330); ctx.scale(k, k); mcText('PHEW!', 0, 0, { k: 12, color: '#55ff55', outline: true }); ctx.restore(); }
  if (t >= d.lava && t < d.place) mcText('LAVA!', 1500, TY - 140, { k: 9, color: '#ff5555', outline: true, alpha: show(t, d.lava, .3) });
  say(t, 'g3', ['I am rich!'], sx, GY - 310); say(t, 'g5', ['Diamonds are great.', 'Being alive is better.'], sx, GY - 310);
  return { hp: 20 };
}
