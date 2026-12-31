// Episode 46 - "Fishing, part 2" (sequel to episode 12, the channel's most watched short).
// Boots, boots - then an enchanted book (Mending!) - and out of habit he throws it over his shoulder like the boots.
// The camera pulls back: the book glints on top of the boot mountain.
// Pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const GY = 1100, WATER_Y = GY + 16, S = 1.08;
const SIT_X = 1000, HERO_Y = GY + 39.6;           // hip rests on the dock, legs dangle over the water
const DOCK_X0 = 450, DOCK_X1 = 1020, BOB_X = 1330;
const ROD = 170, ROD_TIP = [144, -149];            // rod sprite size, tip relative to the hand (rod rotation 0)
const LAND = [-120, 40, 200, -60];                 // where the thrown boots come down (far behind him)
const BOOT_COL = ['#A06540', '#8c5530', '#b57849'];
const PILE_CX = -60, PILE_HW = 560, PILE_H = 700;

// ------------------------------------------------------------------ assets / static pieces
let BOOK_OUT, BOOTS, BOOTS_OUT, ROD_OUT, WATER_T, LILY_T, FISH, PILE;
function init() {
  BOOTS = BOOT_COL.map(col => { const c = canvasOf(16, 16), g = c.getContext('2d'); g.drawImage(tint(IMG.boots, col), 0, 0); g.drawImage(IMG.bootov, 0, 0); return c; });
  BOOTS_OUT = BOOTS.map(c => silhouette(c, '#000'));
  ROD_OUT = silhouette(IMG.rod, '#000'); BOOK_OUT = silhouette(IMG.book, '#000');
  WATER_T = tint(IMG.water, '#3F76E4'); LILY_T = tint(IMG.lily, '#2f8a2a');
  FISH = makeSprite(['..oo.....', '.ooooo..o', 'oooeoooo.', '.ooooo..o', '..oo.....'], { o: '#ff9a3c', e: '#222' });
  const r = rng(77); PILE = [];
  for (let i = 0; i < 700; i++) {
    const x = (r() * 2 - 1) * PILE_HW, up = r() * PILE_H * Math.pow(Math.max(0, 1 - (x / (PILE_HW + 20)) ** 2), 1.15);
    PILE.push({ x: PILE_CX + x, up, rot: (r() - .5) * 1.7, size: 80 + r() * 36, v: Math.floor(r() * 3), flip: r() < .5 });
  }
  PILE.sort((a, b) => a.up - b.up);
}
function drawBoot(x, y, size, rot, v = 0, flip = false, outline = false) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); if (flip) ctx.scale(-1, 1); ctx.imageSmoothingEnabled = false;
  if (outline) for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(BOOTS_OUT[v], -size / 2 + dx, -size / 2 + dy, size, size);
  ctx.drawImage(BOOTS[v], -size / 2, -size / 2, size, size);
  ctx.restore();
}
function drawBook(x, y, size, rot, t) {                       // enchanted book with the purple glint
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(BOOK_OUT, -size / 2 + dx, -size / 2 + dy, size, size);
  ctx.drawImage(IMG.book, -size / 2, -size / 2, size, size);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .25 + .2 * Math.sin(t * 6); ctx.fillStyle = '#b44dff';
  ctx.beginPath(); ctx.rect(-size / 2, -size / 2, size, size); ctx.clip(); ctx.drawImage(BOOK_OUT, -size / 2, -size / 2, size, size); ctx.restore();
}
const BOOK_REST = () => [PILE_CX + 30, GY - .8 * PILE_H - 46];
function tiledRow(name, x0, x1, y, tile, rows = 1) {
  const im = tex(name, tile); ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < rows; r++) for (let x = x0; x < x1; x += tile) ctx.drawImage(im, x, y + r * tile);
}

// ------------------------------------------------------------------ camera
function cam(t) {
  const e = ease.inOut(prog(t, E.pb0, E.pb1));
  return { z: lerp(1.35, .58, e), cx: lerp(1010, 300, e), cy: lerp(1040, 860, e) };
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
    if (i < E.reel.length) {
      const r = E.reel[i];
      if (t >= r && t < r + .6) return t < r + .15 ? -38 * ease.out(prog(t, r, r + .15)) : lerp(-38, 0, ease.inOut(prog(t, r + .15, r + .6)));
    }
  }
  return 0;
}
const lerpA = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
function heroState(t) {
  const h = { lean: 4 + Math.sin(t * 1.4), armF: [48, 42], armB: [40, 50], legF: [88, -88], legB: [82, -82], face: { eyes: 'dot', mouth: 'smile', look: 0 }, hold: -1, bang: false, steam: false };
  const thrown = E.throw.filter(x => t > x).length;
  if (thrown >= 1) h.face = { eyes: 'flat', mouth: 'flat', look: 0 };
  if (thrown >= 3) h.face = { eyes: 'wide', mouth: 'o', look: 0 };
  for (let i = 0; i < E.throw.length; i++) {
    const b = E.bite[i], r = E.reel[i], hd = E.hand[i], th = E.throw[i], angry = false, book = i === 2;
    if (t >= b && t < b + .45) { h.face = { eyes: 'wide', mouth: 'o', look: 0 }; h.bang = true; }
    if (t >= r && t < hd) {
      const k = ease.out(prog(t, r, r + .2));
      h.armB = lerpA([40, 50], [80, 20], k); h.armF = lerpA([48, 42], [74, 22], k); h.face = { eyes: 'wide', mouth: 'o', look: 0 };
    }
    if (t >= hd && t < th) {                                             // holds the boots up and stares at them
      h.armB = [80, 20]; h.armF = lerpA([74, 22], book ? [150, 20] : [80, 70], ease.out(prog(t, hd, hd + .15))); h.hold = i;
      h.face = book ? { eyes: 'happy', mouth: 'big', look: 0 } : { eyes: 'flat', mouth: i === 1 ? 'frown' : 'flat', look: 0 };
      if (angry) h.steam = true;
    }
    if (t >= th && t < th + .8) {                                        // throws them over the shoulder
      const back = -112, lean = -12, k = prog(t, th, th + .3);
      h.armB = lerpA([80, 20], [40, 50], ease.out(prog(t, th, th + .3)));
      if (t < th + .3) { h.armF = [lerp(80, back, ease.in(k)), lerp(70, 0, k)]; h.lean = lerp(4, lean, ease.out(k)); if (t < th + .22) h.hold = i; }
      else { const u = ease.inOut(prog(t, th + .3, th + .75)); h.armF = lerpA([back, 0], [48, 42], u); h.lean = lerp(lean, 4, u); }
      if (angry && t < th + .6) { h.face = { eyes: 'wide', mouth: 'big', look: 0 }; h.steam = true; }
    }
    if (book && t >= th + .75 && t < E.pb1) { h.armF = [165, 115]; h.lean = 2 + Math.sin(t * 9) * 2; h.face = { eyes: 'wide', mouth: 'o', look: 0 }; }   // hands on his head
    if (book && t >= E.pb1) { h.face = { eyes: 'flat', mouth: 'frown', look: 0 }; }
  }
  h.face = Object.assign({}, h.face, { look: -22 * ease.inOut(prog(t, E.turn, E.turn + .35)) });   // turns his head to the pile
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
    if (i < E.reel.length && t >= E.reel[i]) return null;
    if (t < f1) {
      const u = (t - f0) / .55, a = tipAt(f0);
      return { x: lerp(a[0], BOB_X, u), y: lerp(a[1], WATER_Y, u) - 170 * Math.sin(Math.PI * u) };
    }
    let dip = 0;
    if (i < E.bite.length) { const a = t - E.bite[i]; if (a >= 0 && a < .5) dip = 20 * Math.abs(Math.sin(a * 3 * Math.PI)) * (1 - prog(a, .35, .5)); }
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
    item: it => { if (h.hold === 2) drawBook(it.hand[0] + 6, it.hand[1] - 40, 104, .1, t); else if (h.hold >= 0) drawBoot(it.hand[0] + 10, it.hand[1] - 34, 96, .25, h.hold % 3, false, true); },
  });
  if (h.bang) text('!', J.hd[0] + 8, J.headTop - 44, { size: 96, color: '#ff4b3a', stroke: '#000', strokeW: 12 });
  if (h.steam) for (let k = 0; k < 6; k++) {
    const tau = (t * 2.2 + k * .17) % 1, side = k % 2 ? 1 : -1;
    ctx.globalAlpha = (1 - tau) * .9; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
    const s = 16 + tau * 20, x = J.hd[0] + side * (40 + tau * 30), y = J.hd[1] - 6 - tau * 90;
    ctx.fillRect(x - s / 2, y - s / 2, s, s); ctx.strokeRect(x - s / 2, y - s / 2, s, s); ctx.globalAlpha = 1;
  }
  return J;
}

// ------------------------------------------------------------------ boots in flight
function flights(t) {
  for (let i = 0; i < E.reel.length; i++) {
    const r = E.reel[i], hd = E.hand[i], rel = E.throw[i] + .22, isBook = i === 2;
    if (t >= r && t < hd) {                                    // out of the water into his hand
      const u = ease.inOut(prog(t, r, hd)), hand = heroJ(t).armF[2], tx = hand[0] + 10, ty = hand[1] - 34;
      const x = lerp(BOB_X, tx, u), y = lerp(WATER_Y, ty, u) - 300 * Math.sin(Math.PI * u), tip = tipAt(t);
      ctx.save(); ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(x, y - 10); ctx.stroke(); ctx.restore();
      if (isBook) drawBook(x, y, lerp(70, 104, u), u * 9, t); else drawBoot(x, y, lerp(70, 96, u), u * 9, i % 3, false, true);
    }
    if (t >= rel && t < rel + 1.2) {                           // thrown over the shoulder
      const u = prog(t, rel, rel + 1.2), a = heroJ(rel).armF[2], tgt = isBook ? BOOK_REST() : [LAND[i], GY - 40];
      const x = lerp(a[0], tgt[0], u), y = lerp(a[1] - 34, tgt[1], u * u) - 540 * Math.sin(Math.PI * u);
      if (isBook) drawBook(x, y, 104, -u * 12, t); else drawBoot(x, y, 96, -u * 16, i % 3, false, true);
    }
    if (isBook && t >= rel + 1.2) { const [bx, by] = BOOK_REST(); drawBook(bx, by, 104, -.35, t); sparkles(bx, by, t, 9, 7, 90, '#d9a6ff'); }
  }
}

// ------------------------------------------------------------------ water effects
function splash(t, t0, x, n = 10, power = 1) {
  const age = t - t0; if (age < 0 || age > .7) return;
  const r = rng(Math.floor(t0 * 100)); ctx.fillStyle = '#d6ecff';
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
  ctx.strokeStyle = `rgba(230,245,255,${(.8 * (1 - age / 1.1)).toFixed(3)})`; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(x, WATER_Y + 2, 20 + 120 * age, 6 + 22 * age, 0, 0, 7); ctx.stroke();
}
function waterFx(t) {
  for (let i = 0; i < E.cast.length; i++) { const l = E.cast[i] + .18 + .55; splash(t, l, BOB_X, 8, .8); ripple(t, l, BOB_X); }
  for (let i = 0; i < E.bite.length; i++) { ripple(t, E.bite[i], BOB_X); splash(t, E.bite[i], BOB_X, 5, .5); splash(t, E.reel[i], BOB_X, 14, 1.3); ripple(t, E.reel[i], BOB_X); }
}

// ------------------------------------------------------------------ world
function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, 1200); g.addColorStop(0, '#4f9bff'); g.addColorStop(1, '#cfeaff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.sun, 740, 40, 320, 320); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  [[80, 560, 1], [640, 700, .8], [330, 470, .7]].forEach(([x, y, s], i) => {
    const cx = (x + t * (6 + i * 3)) % (W + 420) - 210;
    [[0, 1, 4, 1], [1, 0, 3, 1], [0, 2, 5, 1]].forEach(([dx, dy, w, h]) => ctx.fillRect(cx + dx * 60 * s, y + dy * 50 * s, w * 60 * s, h * 50 * s));
  });
}
function drawWorld(t) {
  // shore (left) and sand bed
  tiledRow('sand', -1800, DOCK_X0, GY, 120, 3);
  ctx.fillStyle = '#9c8f5a'; ctx.fillRect(-1800, GY + 360, DOCK_X0 + 1800, 3000);
  // water body behind everything
  const wg = ctx.createLinearGradient(0, WATER_Y, 0, GY + 700); wg.addColorStop(0, '#2f63c9'); wg.addColorStop(1, '#0d2150');
  ctx.fillStyle = wg; ctx.fillRect(DOCK_X0, WATER_Y, 2600, 3000);
  ctx.imageSmoothingEnabled = false;
  for (let x = DOCK_X0; x < 2600; x += 120) drawStrip('water', t, x, WATER_Y, 120, 120, 4, WATER_T, .95);
  ctx.fillStyle = 'rgba(8,24,70,.35)'; ctx.fillRect(DOCK_X0, WATER_Y + 120, 2600, 120);
  tiledRow('sand', DOCK_X0, 2600, GY + 640, 120, 1);
  ctx.fillStyle = '#7d724a'; ctx.fillRect(DOCK_X0, GY + 760, 2200, 3000);
  // lily pads
  for (const [x, ph] of [[1140, 0], [1250, 2], [1560, 4]]) {
    ctx.save(); ctx.translate(x, WATER_Y + 4 + Math.sin(t * 1.1 + ph) * 1.5); ctx.scale(1, .26); ctx.imageSmoothingEnabled = false; ctx.drawImage(LILY_T, -34, -34, 68, 68); ctx.restore();
  }
  // fish swimming below (they do not care)
  for (const [y, sp, off, sc] of [[WATER_Y + 110, 38, 0, 7], [WATER_Y + 250, 24, 900, 9]]) {
    const x = 2400 - ((t * sp + off) % 2200); ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.imageSmoothingEnabled = false; ctx.drawImage(FISH, -4.5 * sc, -2.5 * sc, 9 * sc, 5 * sc); ctx.restore();
  }
  // dock: posts and planks
  tiledRowSafe('log', DOCK_X0 + 30, DOCK_X0 + 70, GY + 40, 40, 5); tiledRowSafe('log', DOCK_X1 - 70, DOCK_X1 - 30, GY + 40, 40, 6);
  ctx.save(); ctx.beginPath(); ctx.rect(DOCK_X0, GY, DOCK_X1 - DOCK_X0, 40); ctx.clip();
  const pl = tex('planks', 80); for (let x = DOCK_X0; x < DOCK_X1; x += 80) ctx.drawImage(pl, x, GY - 40);
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(DOCK_X0, GY + 34, DOCK_X1 - DOCK_X0, 6);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeRect(DOCK_X0, GY, DOCK_X1 - DOCK_X0, 40);
  // the pile (hidden behind the camera until the pull-back)
  ctx.fillStyle = '#58381f'; ctx.beginPath(); ctx.moveTo(PILE_CX - PILE_HW, GY);
  for (let k = -20; k <= 20; k++) { const x = PILE_CX + k / 20 * PILE_HW; ctx.lineTo(x, GY - .8 * PILE_H * Math.pow(Math.max(0, 1 - (k / 21) ** 2), 1.15)); }
  ctx.lineTo(PILE_CX + PILE_HW, GY); ctx.closePath(); ctx.fill();         // dark core so no sky shines through the heap
  for (const b of PILE) drawBoot(b.x, GY - b.up - b.size * .3, b.size, b.rot, b.v, b.flip);
}
function tiledRowSafe(name, x0, x1, y, tile, rows) {          // column of tiles (posts)
  const im = tex(name, tile); ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < rows; r++) for (let x = x0; x < x1; x += tile) ctx.drawImage(im, x, y + r * tile);
}
function waterFront() {                                        // translucent water in front of feet, hook and boots
  ctx.fillStyle = 'rgba(60,110,220,.28)'; ctx.fillRect(DOCK_X0, WATER_Y, 2600, GY + 640 - WATER_Y);
  ctx.fillStyle = 'rgba(200,230,255,.8)'; ctx.fillRect(DOCK_X0, WATER_Y - 2, 2600, 4);
}

// ------------------------------------------------------------------ HUD
const CAPS = buildCaptions([
  { cue: 'f0', text: 'Fishing. Day two.' },
  { cue: 'fl', text: 'It landed right on top of the boot pile.' },
  { cue: 'fol', text: 'Follow for more!' },
]);
const SAY = [['fb1', ['Boots.']], ['fb2', ['Boots again.']], ['fb3', ['An enchanted book?', 'Mending!']], ['fb4', ['No, no, no!', 'Not that one!']], ['fe', ['Great. Now I have', 'to find it.']]];
function hook(t) {
  const a = 1 - prog(t, E.hand[2] - .35, E.hand[2] - .05); if (a <= 0) return;
  const k = .85 + .15 * ease.outBack(prog(t, 0, .4));
  ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 360); ctx.scale(k, k);
  mcText('FISHING', 0, -62, { k: 11, color: '#ffffff', outline: true });
  mcText('PART 2', 0, 62, { k: 11, color: '#7CFF6B', outline: true });
  ctx.restore();
}
function timeCard(t) {
  const a = C.fl.start - .05, b = C.fl.start + 1.55; if (t < a || t > b) return;
  const k = ease.outBack(prog(t, a, a + .3)) * (1 - prog(t, b - .3, b));
  ctx.save(); ctx.translate(540, 460); ctx.scale(k, k);
  mcText('TWO HOURS', 0, -62, { k: 11, color: '#ffffff', outline: true });
  mcText('LATER...', 0, 62, { k: 11, color: '#FFD60A', outline: true });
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

  hook(t); tooltip(t, E.hand[2], E.throw[2], 540, 400, 'Enchanted Book', [['Mending', '#aaaaaa']]);
  for (const [id, lines] of SAY) {                                 // his lines: speech bubbles in screen space
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .35;
    if (t >= a && t < b) {
      const [sx, sy] = toScreen(J.hd[0], J.headTop - 4, c);
      bubble(lines, sx, sy, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
    }
  }
  followButton(t, E.follow, 610);
  drawCaptions(CAPS, t, { y: 1400, size: 78, maxW: 940, hi: '#FFE15A' });
}
