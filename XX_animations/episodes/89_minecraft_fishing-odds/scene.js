// Episode 89 - "Fishing part 3: how rare are boots really?" (sequel to episodes 12 and 46).
// Sunset at the lake: boots, boots, boots - after every catch the odds counter shows the real chance
// (1 in 100 -> 10,000 -> 1,000,000), the camera pulls back to his pile of 50 boots: 1 in a googol (1 and 100 zeros).
// Odds checked in build_audio.py (junk 10 %, boots 10 of 100 junk weight = 1 %; 0.01^50 = 10^-100).
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const GY = 1100, WATER_Y = GY + 16, S = 1.08;
const SIT_X = 1000, HERO_Y = GY + 39.6;
const DOCK_X0 = 450, DOCK_X1 = 1020, BOB_X = 1330;
const ROD = 170, ROD_TIP = [144, -149];
const BOOT_COL = ['#A06540', '#8c5530', '#b57849'];
const PILE_CX = 150, PILE_HW = 270, PILE_H = 290, N_PILE = 47;          // 47 old boots + the 3 caught today = 50
const surf = x => GY - PILE_H * Math.pow(Math.max(0, 1 - ((x - PILE_CX) / PILE_HW) ** 2), 1.1);
const LANDS = [[70, 0], [235, 0], [150, 0]].map(([x]) => [x, surf(x) - 28]);

// ------------------------------------------------------------------ assets / static pieces
let BOOTS, BOOTS_OUT, BOOTS_HI, ROD_OUT, WATER_T, LILY_T, FISH, PILE, SUN;
function init() {
  BOOTS = BOOT_COL.map(col => { const c = canvasOf(16, 16), g = c.getContext('2d'); g.drawImage(tint(IMG.boots, col), 0, 0); g.drawImage(IMG.bootov, 0, 0); return c; });
  BOOTS_OUT = BOOTS.map(c => silhouette(c, '#000')); BOOTS_HI = BOOTS.map(c => silhouette(c, '#fff6b0'));
  ROD_OUT = silhouette(IMG.rod, '#000');
  WATER_T = tint(IMG.water, '#4a5fc8'); LILY_T = tint(IMG.lily, '#2f8a2a'); SUN = tint(IMG.sun, '#ffb35c');
  FISH = makeSprite(['..oo.....', '.ooooo..o', 'oooeoooo.', '.ooooo..o', '..oo.....'], { o: '#ff9a3c', e: '#222' });
  const r = rng(89); PILE = [];
  while (PILE.length < N_PILE) {
    const x = PILE_CX + (r() * 2 - 1) * (PILE_HW - 40), top = GY - surf(x), up = r() * Math.max(0, top - 50);
    PILE.push({ x, up, rot: (r() - .5) * 1.7, size: 86 + r() * 26, v: Math.floor(r() * 3), flip: r() < .5 });
  }
  PILE.sort((a, b) => a.up - b.up);
  LANDS.forEach(([x, y], i) => PILE.push({ x, up: GY - y - 30, rot: [-.5, .4, -.2][i], size: 96, v: i % 3, flip: i === 1, caught: i }));
  PILE.forEach((b, j) => { b.n = j + 1; });                               // counting order: bottom up, today's catch last
}
function drawBoot(x, y, size, rot, v = 0, flip = false, outline = false, hi = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); if (flip) ctx.scale(-1, 1); ctx.imageSmoothingEnabled = false;
  if (outline) for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(BOOTS_OUT[v], -size / 2 + dx, -size / 2 + dy, size, size);
  ctx.drawImage(BOOTS[v], -size / 2, -size / 2, size, size);
  if (hi > 0) { ctx.globalAlpha *= hi; ctx.drawImage(BOOTS_HI[v], -size / 2, -size / 2, size, size); }
  ctx.restore();
}
function tiledRow(name, x0, x1, y, tile, rows = 1) {
  const im = tex(name, tile); ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < rows; r++) for (let x = x0; x < x1; x += tile) ctx.drawImage(im, x, y + r * tile);
}

// ------------------------------------------------------------------ camera
function cam(t) {
  const e = ease.inOut(prog(t, E.pb0, E.pb1));
  return { z: lerp(1.35, .74, e), cx: lerp(1010, 540, e), cy: lerp(1040, 860, e) };
}
const toScreen = (x, y, c) => [540 + (x - c.cx) * c.z, 1040 + (y - c.cy) * c.z];

// ------------------------------------------------------------------ rod, bobber, hero
function rodRot(t) {
  for (let i = 0; i < E.cast.length; i++) {
    const c = E.cast[i];
    if (t >= c - .3 && t < c + .75) {
      if (t < c) return -55 * ease.out(prog(t, c - .3, c));
      if (t < c + .2) return lerp(-55, 12, ease.out(prog(t, c, c + .2)));
      return lerp(12, 0, ease.inOut(prog(t, c + .2, c + .75)));
    }
    const r = E.reel[i];
    if (t >= r && t < r + .6) return t < r + .15 ? -38 * ease.out(prog(t, r, r + .15)) : lerp(-38, 0, ease.inOut(prog(t, r + .15, r + .6)));
  }
  return 0;
}
const lerpA = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
function heroState(t) {
  const h = { lean: 4 + Math.sin(t * 1.4), armF: [48, 42], armB: [40, 50], legF: [88, -88], legB: [82, -82], face: { eyes: 'dot', mouth: 'smile', look: 0 }, hold: -1, bang: false, q: false };
  const thrown = E.throw.filter(x => t > x).length;
  if (thrown >= 1) h.face = { eyes: 'flat', mouth: 'flat', look: 0 };
  if (thrown >= 2) h.face = { eyes: 'flat', mouth: 'frown', look: 0 };
  for (let i = 0; i < E.throw.length; i++) {
    const b = E.bite[i], r = E.reel[i], hd = E.hand[i], th = E.throw[i];
    if (t >= b && t < b + .45) { h.face = { eyes: 'wide', mouth: 'o', look: 0 }; h.bang = true; }
    if (t >= r && t < hd) {
      const k = ease.out(prog(t, r, r + .2));
      h.armB = lerpA([40, 50], [80, 20], k); h.armF = lerpA([48, 42], [74, 22], k); h.face = { eyes: 'wide', mouth: 'o', look: 0 };
    }
    if (t >= hd && t < th) {                                             // holds the boots up and stares at them
      h.armB = [80, 20]; h.armF = lerpA([74, 22], [80, 70], ease.out(prog(t, hd, hd + .15))); h.hold = i;
      h.face = { eyes: 'flat', mouth: i === 0 ? 'flat' : 'frown', look: 0 };
      if (i === 2 && t >= E.lake) { h.face = { eyes: 'flat', mouth: 'flat', look: 20 * ease.inOut(prog(t, E.lake, E.lake + .4)) }; h.q = true; }   // suspicious look at the lake
    }
    if (t >= th && t < th + .8) {                                        // throws them over the shoulder
      const back = -112, lean = -12, k = prog(t, th, th + .3);
      h.armB = lerpA([80, 20], [40, 50], ease.out(prog(t, th, th + .3)));
      if (t < th + .3) { h.armF = [lerp(80, back, ease.in(k)), lerp(70, 0, k)]; h.lean = lerp(4, lean, ease.out(k)); if (t < th + .22) h.hold = i; }
      else { const u = ease.inOut(prog(t, th + .3, th + .75)); h.armF = lerpA([back, 0], [48, 42], u); h.lean = lerp(lean, 4, u); }
    }
  }
  if (t >= E.throw[2] + .8) h.face = { eyes: 'wide', mouth: 'o', look: -22 * ease.inOut(prog(t, E.pb0, E.pb0 + .5)) };   // turns to his pile
  if (t >= E.lucky) { h.face = { eyes: 'happy', mouth: 'big', look: 0 }; h.armF = [150, 20]; h.armB = [145, 30]; h.lean = 2 + Math.sin(t * 8) * 2; }
  if (t >= E.unlucky) { h.face = { eyes: 'flat', mouth: 'frown', look: 0 }; h.armF = [48, 42]; h.armB = [40, 50]; h.lean = 8; }
  return h;
}
const heroJ = t => { const h = heroState(t); return stickJoints({ x: SIT_X, y: HERO_Y, s: S, dir: 1, pose: { lean: h.lean, armF: h.armF, armB: h.armB, legF: h.legF, legB: h.legB } }); };
function tipAt(t) {
  const hb = heroJ(t).armB[2], r = rad(rodRot(t)), [lx, ly] = ROD_TIP;
  return [hb[0] + Math.cos(r) * lx - Math.sin(r) * ly, hb[1] + Math.sin(r) * lx + Math.cos(r) * ly];
}
function drawRod(hand, rot) {
  ctx.save(); ctx.translate(hand[0], hand[1]); ctx.rotate(rad(rot)); ctx.imageSmoothingEnabled = false;
  for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) ctx.drawImage(ROD_OUT, -10 + dx, -154 + dy, ROD, ROD);
  ctx.drawImage(IMG.rod, -10, -154, ROD, ROD);
  ctx.restore();
}
function bobberAt(t) {      // null while the line is reeled in
  for (let i = E.cast.length - 1; i >= 0; i--) {
    const f0 = E.cast[i] + .18, f1 = f0 + .55;
    if (t < f0) continue;
    if (t >= E.reel[i]) return null;
    if (t < f1) {
      const u = (t - f0) / .55, a = tipAt(f0);
      return { x: lerp(a[0], BOB_X, u), y: lerp(a[1], WATER_Y, u) - 170 * Math.sin(Math.PI * u) };
    }
    let dip = 0;
    const a = t - E.bite[i]; if (a >= 0 && a < .5) dip = 20 * Math.abs(Math.sin(a * 3 * Math.PI)) * (1 - prog(a, .35, .5));
    return { x: BOB_X + Math.sin(t * 1.3) * 5, y: WATER_Y - 6 + Math.sin(t * 2.2) * 2 + dip };
  }
  return null;
}
function drawBobber(t) {
  const b = bobberAt(t); if (!b) return;
  const tip = tipAt(t);
  ctx.save(); ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.quadraticCurveTo((tip[0] + b.x) / 2, Math.max(tip[1], b.y - 28) + 36, b.x, b.y - 28); ctx.stroke();
  ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.hook, b.x - 28, b.y - 30, 56, 56);
  ctx.restore();
}
function drawHero(t) {
  const h = heroState(t);
  const J = whiteStick({
    x: SIT_X, y: HERO_Y, dir: 1, pose: { lean: h.lean, armF: h.armF, armB: h.armB, legF: h.legF, legB: h.legB }, face: h.face, faceColor: '#111',
    behind: it => drawRod(it.handB, rodRot(t)),
    item: it => { if (h.hold >= 0) drawBoot(it.hand[0] + 10, it.hand[1] - 34, 96, .25, h.hold % 3, false, true); },
  });
  if (h.bang) text('!', J.hd[0] + 8, J.headTop - 44, { size: 96, color: '#ff4b3a', stroke: '#000', strokeW: 12 });
  if (h.q) for (let k = 0; k < 3; k++) {                               // question marks over the suspicious lake
    const a = prog(t, E.lake + .25 * k, E.lake + .25 * k + .3);
    if (a > 0) text('?', BOB_X - 120 + 120 * k, WATER_Y - 110 - 26 * k - 10 * Math.sin(t * 5 + k), { size: 100, color: '#FFD60A', stroke: '#000', strokeW: 12, alpha: a });
  }
  return J;
}

// ------------------------------------------------------------------ boots in flight
function flights(t) {
  for (let i = 0; i < E.reel.length; i++) {
    const r = E.reel[i], hd = E.hand[i], rel = E.throw[i] + .22;
    if (t >= r && t < hd) {                                    // out of the water into his hand
      const u = ease.inOut(prog(t, r, hd)), hand = heroJ(t).armF[2], tx = hand[0] + 10, ty = hand[1] - 34;
      const x = lerp(BOB_X, tx, u), y = lerp(WATER_Y, ty, u) - 300 * Math.sin(Math.PI * u), tip = tipAt(t);
      ctx.save(); ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(x, y - 10); ctx.stroke(); ctx.restore();
      drawBoot(x, y, lerp(70, 96, u), u * 9, i % 3, false, true);
    }
    if (t >= rel && t < rel + 1.2) {                           // thrown over the shoulder onto the pile
      const u = prog(t, rel, rel + 1.2), a = heroJ(rel).armF[2], tgt = LANDS[i];
      const x = lerp(a[0], tgt[0], u), y = lerp(a[1] - 34, tgt[1], u * u) - 520 * Math.sin(Math.PI * u);
      drawBoot(x, y, 96, -u * 16, i % 3, false, true);
    }
  }
}

// ------------------------------------------------------------------ water effects
function splash(t, t0, x, n = 10, power = 1) {
  const age = t - t0; if (age < 0 || age > .7) return;
  const r = rng(Math.floor(t0 * 100)); ctx.fillStyle = '#ffe2c4';
  for (let i = 0; i < n; i++) {
    const vx = (r() - .5) * 280 * power, vy = -(260 + r() * 380) * power, s = 7 + r() * 8;
    const px = x + vx * age, py = WATER_Y + vy * age + 1500 * age * age / 2;
    if (py > WATER_Y + 4) continue;
    ctx.globalAlpha = 1 - age / .7; ctx.fillRect(px - s / 2, py - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}
function ripple(t, t0, x) {
  const age = t - t0; if (age < 0 || age > 1.1) return;
  ctx.strokeStyle = `rgba(255,225,200,${(.8 * (1 - age / 1.1)).toFixed(3)})`; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(x, WATER_Y + 2, 20 + 120 * age, 6 + 22 * age, 0, 0, 7); ctx.stroke();
}
function waterFx(t) {
  for (let i = 0; i < E.cast.length; i++) {
    const l = E.cast[i] + .18 + .55; splash(t, l, BOB_X, 8, .8); ripple(t, l, BOB_X);
    ripple(t, E.bite[i], BOB_X); splash(t, E.bite[i], BOB_X, 5, .5); splash(t, E.reel[i], BOB_X, 14, 1.3); ripple(t, E.reel[i], BOB_X);
  }
}

// ------------------------------------------------------------------ world (sunset)
function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, 1250);
  g.addColorStop(0, '#2a1c5e'); g.addColorStop(.45, '#b4447a'); g.addColorStop(.75, '#ff7a3d'); g.addColorStop(1, '#ffc477');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = false; ctx.drawImage(SUN, 610, 640, 420, 420); ctx.restore();
  ctx.fillStyle = 'rgba(255,170,190,.75)';
  [[60, 520, 1], [640, 610, .8], [330, 400, .7]].forEach(([x, y, s], i) => {
    const cx = (x + t * (6 + i * 3)) % (W + 420) - 210;
    [[0, 1, 4, 1], [1, 0, 3, 1], [0, 2, 5, 1]].forEach(([dx, dy, w, h]) => ctx.fillRect(cx + dx * 60 * s, y + dy * 50 * s, w * 60 * s, h * 50 * s));
  });
}
function drawWorld(t) {
  tiledRow('sand', -1800, DOCK_X0, GY, 120, 3);
  ctx.fillStyle = 'rgba(120,40,40,.25)'; ctx.fillRect(-1800, GY, DOCK_X0 + 1800, 360);          // evening light on the sand
  ctx.fillStyle = '#7d6a4a'; ctx.fillRect(-1800, GY + 360, DOCK_X0 + 1800, 3000);
  const wg = ctx.createLinearGradient(0, WATER_Y, 0, GY + 700); wg.addColorStop(0, '#4b4fb0'); wg.addColorStop(1, '#140f3c');
  ctx.fillStyle = wg; ctx.fillRect(DOCK_X0, WATER_Y, 2600, 3000);
  ctx.imageSmoothingEnabled = false;
  for (let x = DOCK_X0; x < 2600; x += 120) drawStrip('water', t, x, WATER_Y, 120, 120, 4, WATER_T, .9);
  for (let k = 0; k < 9; k++) {                                         // the sun's glitter on the water
    const y = WATER_Y + 14 + k * 26, w = 150 - k * 10 + 30 * Math.sin(t * 2 + k);
    ctx.fillStyle = `rgba(255,170,90,${(.55 - k * .05).toFixed(2)})`; ctx.fillRect(1180 - w / 2 + 14 * Math.sin(t * 1.3 + k * 2), y, w, 8);
  }
  ctx.fillStyle = 'rgba(20,8,50,.35)'; ctx.fillRect(DOCK_X0, WATER_Y + 120, 2600, 120);
  tiledRow('sand', DOCK_X0, 2600, GY + 640, 120, 1);
  ctx.fillStyle = '#5e5040'; ctx.fillRect(DOCK_X0, GY + 760, 2200, 3000);
  for (const [x, ph] of [[1140, 0], [1250, 2], [1560, 4]]) {
    ctx.save(); ctx.translate(x, WATER_Y + 4 + Math.sin(t * 1.1 + ph) * 1.5); ctx.scale(1, .26); ctx.imageSmoothingEnabled = false; ctx.drawImage(LILY_T, -34, -34, 68, 68); ctx.restore();
  }
  for (const [y, sp, off, sc] of [[WATER_Y + 110, 38, 0, 7], [WATER_Y + 250, 24, 900, 9]]) {
    const x = 2400 - ((t * sp + off) % 2200); ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.imageSmoothingEnabled = false; ctx.drawImage(FISH, -4.5 * sc, -2.5 * sc, 9 * sc, 5 * sc); ctx.restore();
  }
  tiledRow('log', DOCK_X0 + 30, DOCK_X0 + 70, GY + 40, 40, 5); tiledRow('log', DOCK_X1 - 70, DOCK_X1 - 30, GY + 40, 40, 6);
  ctx.save(); ctx.beginPath(); ctx.rect(DOCK_X0, GY, DOCK_X1 - DOCK_X0, 40); ctx.clip();
  const pl = tex('planks', 80); for (let x = DOCK_X0; x < DOCK_X1; x += 80) ctx.drawImage(pl, x, GY - 40);
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(DOCK_X0, GY + 34, DOCK_X1 - DOCK_X0, 6);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeRect(DOCK_X0, GY, DOCK_X1 - DOCK_X0, 40);
  drawPile(t);
}
function drawPile(t) {
  ctx.fillStyle = '#4a2e1a'; ctx.beginPath(); ctx.moveTo(PILE_CX - PILE_HW, GY);
  for (let k = -20; k <= 20; k++) { const x = PILE_CX + k / 20 * PILE_HW; ctx.lineTo(x, surf(x) + 40); }
  ctx.lineTo(PILE_CX + PILE_HW, GY); ctx.closePath(); ctx.fill();
  const counted = countNow(t);
  for (const b of PILE) {
    if (b.caught !== undefined && t < E.throw[b.caught] + .22 + 1.2) continue;   // today's boots only after they landed
    const tc = cTime(b.n), hi = t >= tc ? 1 - prog(t, tc, tc + .35) : 0;
    drawBoot(b.x, GY - b.up - b.size * .3, b.size, b.rot, b.v, b.flip, false, hi * .85);
  }
  if (t >= E.count0 && t < E.zeros0 + .3) {                               // the counter over the pile
    const a = 1 - prog(t, E.googol - .2, E.googol + .2), pop = 1 + .25 * (1 - prog(t, cTime(counted), cTime(counted) + .1)) * (counted < 50) + .3 * (1 - prog(t, E.count1, E.count1 + .3)) * (counted === 50);
    ctx.save(); ctx.translate(PILE_CX, GY - PILE_H - 140); ctx.scale(pop, pop);
    mcText(String(counted), 0, 0, { k: 16, color: counted === 50 ? '#FFD60A' : '#ffffff', outline: true, alpha: a });
    ctx.restore();
  }
}
const cTime = n => E.count0 + (E.count1 - E.count0) * (n - 1) / 49;
const countNow = t => t < E.count0 ? 0 : Math.min(50, 1 + Math.floor((t - E.count0) / (E.count1 - E.count0) * 49 + 1e-6));
function waterFront() {
  ctx.fillStyle = 'rgba(90,70,200,.24)'; ctx.fillRect(DOCK_X0, WATER_Y, 2600, GY + 640 - WATER_Y);
  ctx.fillStyle = 'rgba(255,215,190,.8)'; ctx.fillRect(DOCK_X0, WATER_Y - 2, 2600, 4);
}

// ------------------------------------------------------------------ HUD
const CAPS = buildCaptions([
  { cue: 'n0', text: 'Leather boots are rare. Only one catch in a hundred.' },
  { cue: 'n1', text: 'Two in a row? One in ten thousand.' },
  { cue: 'n2', text: 'Three in a row: one in a million.' },
  { cue: 'n3', text: 'Now count his pile. Fifty boots.' },
  { cue: 'n4', text: 'The chance of that is one in a googol. That\'s a one with a hundred zeros.' },
  { cue: 'n5', text: 'Or the unluckiest. Follow for part four!' },
]);
const SAY = [['s1', ['Boots.']], ['s2', ['Boots again?!']], ['s3', ['Something is wrong', 'with this lake.']], ['s4', ['So I\'m the luckiest', 'player ever?']]];
function title(t) {
  const a = 1 - prog(t, E.throw[0] - .1, E.throw[0] + .25); if (a <= 0) return;
  const k = .9 + .1 * ease.outBack(prog(t, 0, .35));
  ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 300); ctx.scale(k, k);
  mcText('FISHING', 0, -62, { k: 11, color: '#ffffff', outline: true });
  mcText('PART 3', 0, 62, { k: 11, color: '#FFD60A', outline: true });
  ctx.restore();
  const sa = a * (1 - prog(t, E.odds[0] - .2, E.odds[0] + .1));
  if (sa > 0) mcText('HOW RARE ARE BOOTS?', 540, 520, { k: 6, color: '#7CFF6B', outline: true, alpha: sa });
}
const ODDS = ['1 IN 100', '1 IN 10,000', '1 IN 1,000,000'];
function oddsPanel(t) {
  if (t < E.odds[0]) return;
  const a = 1 - prog(t, E.unlucky - .1, E.unlucky + .3); if (a <= 0) return;
  const y = lerp(560, 330, ease.inOut(prog(t, E.throw[0] - .1, E.throw[0] + .4)));
  const done = E.odds.filter(o => t >= o);
  let streak = E.hand.filter(h => t >= h).length, odds = ODDS[done.length - 1], flipT = done[done.length - 1], col = '#FFD60A';
  if (t >= E.count0) { streak = countNow(t); odds = '1 IN ???'; flipT = E.count0; col = '#ffffff'; }
  if (t >= E.googol) { odds = '1 IN A GOOGOL'; flipT = E.googol; col = '#FF5A3C'; }
  const pop = ease.outBack(prog(t, E.odds[0], E.odds[0] + .3)), fk = prog(t, flipT, flipT + .3);
  ctx.save(); ctx.translate(540, y); ctx.scale(pop, pop); ctx.globalAlpha *= a;
  ctx.fillStyle = 'rgba(10,6,24,.78)'; ctx.fillRect(-400, -82, 800, 164);
  ctx.strokeStyle = '#5a4b8a'; ctx.lineWidth = 6; ctx.strokeRect(-400, -82, 800, 164);
  mcText('BOOTS IN A ROW: ' + streak, 0, -40, { k: 4.4, color: '#d9d2ff' });
  ctx.save(); ctx.translate(0, 28); ctx.scale(1, fk < 1 ? Math.max(.08, Math.abs(Math.cos(Math.PI * fk))) : 1);
  mcText(fk < .5 && flipT > E.odds[0] ? prevOdds(t, flipT) : odds, 0, 0, { k: 8, color: col, outline: true }); ctx.restore();
  ctx.restore();
}
const prevOdds = (t, flipT) => flipT === E.googol ? '1 IN ???' : flipT === E.count0 ? ODDS[2] : ODDS[E.odds.indexOf(flipT) - 1];
function googolWall(t) {
  if (t < E.one) return;
  const a = 1 - prog(t, E.unlucky - .1, E.unlucky + .3); if (a <= 0) return;
  const per = 17, k = 5, adv = 6 * k, rows = 6, x0 = 540 - per * adv / 2, y0 = 500, RH = 46;
  const n = Math.min(100, Math.floor(100 * prog(t, E.zeros0, E.zeros1)));
  ctx.save(); ctx.globalAlpha *= a;
  const pop = ease.outBack(prog(t, E.one, E.one + .3));
  ctx.translate(540, 660); ctx.scale(pop, pop); ctx.translate(-540, -660);
  ctx.fillStyle = 'rgba(10,6,24,.8)'; ctx.fillRect(x0 - 50, y0 - 70, per * adv + 100, rows * RH + 130);
  ctx.strokeStyle = '#5a4b8a'; ctx.lineWidth = 6; ctx.strokeRect(x0 - 50, y0 - 70, per * adv + 100, rows * RH + 130);
  for (let i = 0; i <= n; i++) {                                           // the 1 and n zeros (101 digits for a googol)
    const r = Math.floor(i / per), c = i % per, fresh = i === n && n < 100;
    mcText(i === 0 ? '1' : '0', x0 + c * adv + adv / 2, y0 + r * RH, { k, color: i === 0 ? '#FF5A3C' : fresh ? '#ffffff' : '#FFD60A' });
  }
  mcText(n + ' ZEROS', 540, y0 + rows * RH + 26, { k: 5, color: n === 100 ? '#7CFF6B' : '#d9d2ff', outline: true });
  ctx.restore();
}

// ------------------------------------------------------------------ main
let READY = false;
function draw(t) {
  if (!READY) { init(); READY = true; }
  const c = cam(t);
  drawSky(t);
  ctx.save(); ctx.translate(540, 1040); ctx.scale(c.z, c.z); ctx.translate(-c.cx, -c.cy);
  drawWorld(t);
  drawBobber(t); flights(t);
  const J = drawHero(t);
  waterFx(t);
  waterFront();
  ctx.restore();
  // a soft vignette for the evening look
  const vg = ctx.createRadialGradient(540, 960, 500, 540, 960, 1250); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,0,20,.45)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  title(t); oddsPanel(t); googolWall(t);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .35;
    if (t >= a && t < b) {
      const [sx, sy] = toScreen(J.hd[0], J.headTop - 4, c);
      bubble(lines, sx, sy, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
    }
  }
  followButton(t, E.follow, 610, 'FOLLOW FOR PART 4!');
  drawCaptions(CAPS, t, { y: 1400, size: 78, maxW: 940, hi: '#FFE15A' });
}
