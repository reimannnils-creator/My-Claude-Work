// Episode 11 - "Sleeping in the Nether" (Minecraft stickman sketch).
// The stickman places a bed in the Nether, says good night, falls asleep - and the bed explodes.
// Everything is a pure function of t; all timing comes from timeline.json (TL.events / TL.cues).
const E = TL.events, C = TL.cues;
const GY = 1100, BS = 120;                       // ground line (feet), block size
const BED_X = 430, BED_W = 300, BED_H = 72, BED_TOP = GY - BED_H;
const PIV_X = 462;                               // where the stickman stands on the bed (feet) / pivot of the fall
const S = 1.08;
const X0 = 150, X1 = 345;                        // walk-in start / where he stops in front of the bed
const BLAST_X = 590;

// ------------------------------------------------------------------ static layers (built once)
let BG, FLOOR, FLOOR_CRATER;
function tiled(name, x, y, w, h, tile) {
  const im = tex(name, tile);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let yy = y; yy < y + h; yy += tile) for (let xx = x; xx < x + w; xx += tile) ctx.drawImage(im, xx, yy);
  ctx.restore();
}
function buildStatics() {
  // ---- sky / cave wall
  BG = canvasOf(W, H); let g = BG.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#1a0404'); gr.addColorStop(.45, '#4a0e0a'); gr.addColorStop(.7, '#8a2410'); gr.addColorStop(1, '#2a0808');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const r = rng(11);
  for (const [col, base, amp] of [['#2a0707', GY - 120, 4], ['#3d0c09', GY - 60, 2]]) {   // blocky far hills
    g.fillStyle = col;
    for (let x = 0; x < W; x += 60) g.fillRect(x, base - Math.floor(r() * amp) * 60 - 30, 60, H);
  }
  // hanging ceiling lumps with glowstone
  g.imageSmoothingEnabled = false;
  const lump = (x, y, name) => g.drawImage(tex(name, BS), x, y);
  [[0, 0], [0, 120], [0, 240], [120, 0], [120, 120], [240, 0], [960, 0], [840, 0], [960, 120]].forEach(([x, y]) => lump(x, y, 'netherrack'));
  [[960, 240], [840, 120], [0, 360]].forEach(([x, y]) => lump(x, y, 'glowstone'));
  g.fillStyle = 'rgba(30,0,0,.45)'; g.fillRect(0, 0, W, 520);
  [[960, 240], [840, 120], [0, 360]].forEach(([x, y]) => lump(x, y, 'glowstone'));
  const glow = g.createRadialGradient(950, 260, 20, 950, 260, 420); glow.addColorStop(0, 'rgba(255,200,90,.35)'); glow.addColorStop(1, 'rgba(255,160,40,0)');
  g.fillStyle = glow; g.fillRect(500, 0, 580, 700);
  // ---- floor (intact and with the crater)
  const mk = crater => {
    const c = canvasOf(W, H - GY), gg = c.getContext('2d'); gg.imageSmoothingEnabled = false;
    const rr = rng(5), rows = Math.ceil((H - GY) / BS);
    gg.fillStyle = '#150404'; gg.fillRect(0, 0, W, H - GY);
    for (let row = 0; row < rows; row++) for (let col = 0; col < 9; col++) {
      if (crater && ((row < 2 && col >= 3 && col <= 6) || (row === 2 && col >= 4 && col <= 5))) { rr(); continue; }
      gg.drawImage(tex('netherrack', BS), col * BS, row * BS);
      gg.fillStyle = `rgba(0,0,0,${(rr() * .14).toFixed(3)})`; gg.fillRect(col * BS, row * BS, BS, BS);
      gg.fillStyle = 'rgba(0,0,0,.18)'; gg.fillRect(col * BS, row * BS, BS, 3); gg.fillRect(col * BS, row * BS, 3, BS);
    }
    const fade = gg.createLinearGradient(0, 0, 0, H - GY); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.6)');
    gg.fillStyle = fade; gg.fillRect(0, 0, W, H - GY);
    return c;
  };
  FLOOR = mk(false); FLOOR_CRATER = mk(true);
}

// ------------------------------------------------------------------ world
function drawWorld(t) {
  if (!BG) buildStatics();
  ctx.drawImage(BG, 0, 0);
  // lava lake behind the scene
  ctx.save(); ctx.globalAlpha = .75;
  for (let c = 0; c < 10; c++) drawStrip('lava', t, c * BS, GY - 80, BS, 80, 5, null, 1);
  ctx.restore();
  ctx.fillStyle = 'rgba(60,0,0,.35)'; ctx.fillRect(0, GY - 80, W, 80);
  // embers drift up
  const r = rng(3);
  for (let i = 0; i < 26; i++) {
    const sp = 40 + r() * 70, x0 = r() * W, ph = r() * H;
    const y = H - ((t * sp + ph) % H), x = x0 + Math.sin(t * .8 + i) * 22;
    ctx.globalAlpha = .75 * Math.sin(Math.PI * clamp(y / H)); ctx.fillStyle = i % 3 ? '#ff9a2a' : '#ffd25a';
    ctx.fillRect(x, y, 7, 7);
  }
  ctx.globalAlpha = 1;
  const crater = t >= E.boom;
  ctx.drawImage(crater ? FLOOR_CRATER : FLOOR, 0, GY);
  if (crater) {   // lava at the bottom of the crater + glow
    ctx.imageSmoothingEnabled = false;
    for (let c = 4; c <= 5; c++) drawStrip('lava', t, c * BS, GY + 2 * BS, BS, BS, 5);
    const g = ctx.createRadialGradient(BLAST_X, GY + 260, 20, BLAST_X, GY + 260, 300); g.addColorStop(0, 'rgba(255,120,20,.45)'); g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g; ctx.fillRect(250, GY, 700, 560);
  }
}

// ------------------------------------------------------------------ the bed
function drawBed(x, y, k = 1, shakeX = 0) {   // x = left end, y = top of the bed
  ctx.save(); ctx.translate(x + shakeX, y + BED_H); ctx.scale(k, k); ctx.translate(0, -BED_H); ctx.imageSmoothingEnabled = false;
  tiled('planks', 0, 48, BED_W, 24, 32);
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(0, 48, BED_W, 5);
  tiled('redwool', 0, 0, 190, 48, 48);
  tiled('whitewool', 190, 0, BED_W - 190, 48, 48);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(0, 40, BED_W, 8);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.lineJoin = 'miter';
  ctx.strokeRect(0, 0, BED_W, 72); ctx.beginPath(); ctx.moveTo(0, 48); ctx.lineTo(BED_W, 48); ctx.moveTo(190, 0); ctx.lineTo(190, 48); ctx.stroke();
  ctx.restore();
}
function heldBed(it) {
  ctx.save(); ctx.translate(it.hand[0] + 14, it.hand[1] - 12); ctx.scale(.3, .3); ctx.translate(-BED_W / 2, -BED_H / 2);
  ctx.imageSmoothingEnabled = false;
  tiled('planks', 0, 48, BED_W, 24, 32); tiled('redwool', 0, 0, 190, 48, 48); tiled('whitewool', 190, 0, BED_W - 190, 48, 48);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 14; ctx.strokeRect(0, 0, BED_W, 72);
  ctx.restore();
}

// ------------------------------------------------------------------ the stickman
function heroState(t) {
  const h = { x: X1, y: GY, a: 0, dir: 1, held: t < E.place, lean: 0, pose: {}, face: { eyes: 'dot', mouth: 'smile' }, air: 0 };
  const idle = { armF: [8, 8 + Math.sin(t * 3) * 4], armB: [-8, 8], legF: [4, 0], legB: [-4, 0] };
  if (t < E.step_on) {
    if (t < E.arrive) {                                          // walking in, carrying the bed
      const sw = Math.sin(t * 2.6 * Math.PI);
      h.x = lerp(X0, X1, t / E.arrive);
      h.pose = { lean: 4, air: Math.abs(sw) * 3, armF: [14, 64], armB: [2, 54], legF: [sw * 28, 0], legB: [-sw * 28, 0] };
    } else if (t > E.place - .12 && t < E.place + .4) {            // putting it down
      const k = Math.sin(Math.PI * prog(t, E.place - .12, E.place + .4));
      h.pose = { lean: 4 + 22 * k, armF: [lerp(14, 40, k), lerp(64, 30, k)], armB: [-10, 40], legF: [18 * k, -20 * k], legB: [-6, 0] };
      h.face = { eyes: 'dot', mouth: 'smile' };
    } else {
      h.pose = idle; h.face = { eyes: t > E.place ? 'happy' : 'dot', mouth: 'smile' };
      if (t < E.place) h.pose = { lean: 4, armF: [14, 64], armB: [2, 54], legF: [4, 0], legB: [-4, 0] };
    }
    return h;
  }
  const u = prog(t, E.step_on, E.step_on + .4);                  // hop onto the mattress
  h.x = lerp(X1, PIV_X, ease.inOut(u)); h.y = GY - BED_H * ease.out(u);
  if (u < 1) { h.pose = { lean: 6, air: Math.sin(u * Math.PI) * 26, armF: [30, 30], armB: [-30, 30], legF: [30, -40], legB: [-8, -30] }; h.face = { eyes: 'flat', mouth: 'flat' }; return h; }
  h.y = BED_TOP;
  h.dir = t >= E.turn ? -1 : 1;
  if (t < E.turn) {                                              // "Long day."  - tired, slumped
    h.pose = { lean: 12, armF: [-4, 4], armB: [-6, 6], legF: [2, 0], legB: [-2, 0] }; h.face = { eyes: 'flat', mouth: 'flat' };
  } else if (t < E.fall_a - .75) {                               // "Finally, bed."
    h.pose = idle; h.face = { eyes: 'happy', mouth: 'smile' };
  } else if (t < E.fall_a) {                                     // yawn + stretch
    const k = ease.out(prog(t, E.fall_a - .75, E.fall_a - .5));
    h.pose = { lean: -4 * k, armF: [lerp(8, 150, k), 10], armB: [lerp(-8, 140, k), 10], legF: [4, 0], legB: [-4, 0] }; h.face = { eyes: 'flat', mouth: 'open' };
  } else {                                                       // timber! straight backwards onto the pillow
    const k = prog(t, E.fall_a, E.land), fl = Math.sin(k * Math.PI);
    h.a = 90 * Math.pow(k, 2.2);
    if (t > E.land) { const v = t - E.land; h.a = 90 - 7 * Math.exp(-v * 8) * Math.abs(Math.sin(v * 18)); }
    h.y = BED_TOP - 11 * (h.a / 90);
    h.pose = { lean: 0, armF: [lerp(150, 6, ease.out(k)) + 25 * fl, 10], armB: [lerp(140, -6, ease.out(k)) - 25 * fl, 10], legF: [4, 0], legB: [-4, 0] };
    h.face = t < E.land ? { eyes: 'happy', mouth: 'big' } : { eyes: 'flat', mouth: Math.sin(t * 3.2) > 0 ? 'o' : 'flat' };
    if (t >= E.click) h.face = { eyes: 'wide', mouth: 'o' };       // ... and then he hears the click
  }
  return h;
}
const toWorld = (p, h) => {   // local (feet at 0,0, rotated by h.a) -> world
  const a = rad(h.a), c = Math.cos(a), s = Math.sin(a);
  return [h.x + c * p[0] - s * p[1], h.y + s * p[0] + c * p[1]];
};
function worldJoints(h) {
  const J = stickJoints({ x: 0, y: 0, s: S, dir: h.dir, pose: h.pose }), m = p => toWorld(p, h);
  return { s: S, hip: m(J.hip), sh: m(J.sh), hd: m(J.hd), legB: J.legB.map(m), legF: J.legF.map(m), armB: J.armB.map(m), armF: J.armF.map(m), headTop: J.hd[1] - L.head * S };
}
function drawHero(t) {
  const h = heroState(t);
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(rad(h.a));
  const shake = t >= E.click - .0 && t < E.boom ? Math.sin(t * 120) * 1.6 : 0;
  ctx.translate(shake, 0);
  whiteStick({ x: 0, y: 0, dir: h.dir, pose: h.pose, face: h.face, faceColor: '#111', item: h.held ? heldBed : null });
  ctx.restore();
  return h;
}

// Z z z above the sleeping head
function zzz(t, h) {
  const hd = toWorld(stickJoints({ x: 0, y: 0, s: S, dir: h.dir, pose: h.pose }).hd, h);
  for (let k = 0; k < 6; k++) {
    const born = E.zzz + .15 + k * .6, age = t - born;
    if (age < 0 || age > 1.6 || t >= E.click) continue;
    const a = Math.sin(Math.min(1, age / 1.6) * Math.PI);
    mcText('Z', hd[0] + 30 + age * 55 + Math.sin(age * 4 + k) * 8, hd[1] - 70 - age * 120, { k: 6 + (k % 3) * 2, color: '#cfe0ff', outline: true, alpha: a });
  }
}

// ------------------------------------------------------------------ explosion
function fireAt(t, x, size, ph = 0) {
  ctx.imageSmoothingEnabled = false;
  drawStrip('fire', t + ph, x - size / 2, GY - size + 4, size, size, 14);
}
function aftermath(t) {
  const age = t - E.boom;
  if (age < 0) return;
  for (const [x, sz, ph] of [[300, 130, 0], [900, 130, .3], [235, 90, .7], [965, 90, .5]]) if (age > .15) fireAt(t, x, sz, ph);
  for (let i = 0; i < 9; i++) {                                  // smoke column
    const k = ((age - .35) * .45 + i * .11) % 1; if (age < .35) break;
    const sz = 50 + k * 90, x = BLAST_X + Math.sin(i * 7.3) * 170 + Math.sin(k * 5 + i) * 25, y = GY - 10 - k * 620;
    ctx.globalAlpha = (1 - k) * .4 * clamp((age - .35) * 2); ctx.fillStyle = i % 2 ? '#3c3c3c' : '#575757'; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
  }
  ctx.globalAlpha = 1;
  blast(BLAST_X, BED_TOP + 20, E.boom, t, [tex('redwool', 64), tex('whitewool', 64), tex('planks', 64), tex('netherrack', 64)], 21);
  const ring = prog(age, 0, .5);
  if (ring > 0 && ring < 1) { ctx.strokeStyle = `rgba(255,220,140,${(1 - ring).toFixed(3)})`; ctx.lineWidth = 26 * (1 - ring) + 4; ctx.beginPath(); ctx.arc(BLAST_X, BED_TOP + 20, 90 + 800 * ease.out(ring), 0, 7); ctx.stroke(); }
}

// ------------------------------------------------------------------ HUD
const CAPS = buildCaptions([
  { cue: 'n1', text: 'Minecraft survival tip: find a safe place to sleep.' },
  { cue: 'n2', text: 'Beds explode in the Nether. Follow for more!' },
]);
const SAY = [['Long day.', 0, .68 + .3], ['Finally, bed.', 1.08, 1.82], ['Good night!', 1.78, 2.44 + .3]];
function hook(t) {
  const k = .85 + .15 * ease.outBack(prog(t, 0, .4)), a = 1 - prog(t, E.boom + .3, E.boom + .8);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 360); ctx.scale(k, k);
  mcText('SLEEPING IN', 0, -62, { k: 11, color: '#ffffff', outline: true });
  mcText('THE NETHER', 0, 62, { k: 11, color: '#ff6a2a', outline: true });
  ctx.restore();
}
function deathChat(t) {
  const t0 = E.boom + 1.0; if (t < t0) return;
  const s = 'Stickman was killed by [Intentional Game Design]', k = 3.8, w = mcWidth(s, k) + 36;
  ctx.save(); ctx.globalAlpha = ease.out(prog(t, t0, t0 + .25));
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(540 - w / 2, 1490, w, 8 * k + 28);
  mcText(s, 540, 1490 + 14 + 4 * k, { k, color: '#ffffff', shadow: true });
  ctx.restore();
}
function flash(t) {
  const age = t - E.boom; if (age < 0 || age > .3) return;
  ctx.fillStyle = `rgba(255,236,190,${(.85 * (1 - age / .3)).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------------ main
const BASE_ZOOM = 1.2;
function draw(t) {
  // camera: slow push-in while he sleeps, punch on the bang
  const zoom = BASE_ZOOM * (t < E.boom ? 1 + .1 * ease.inOut(prog(t, E.zzz + .3, E.click)) : 1 + .08 * Math.exp(-(t - E.boom) * 5));
  const [sx, sy] = shakeOf(t, [[E.boom, 34, 4.5]]);
  ctx.save();
  ctx.translate(560 + sx, 1040 + sy); ctx.scale(zoom, zoom); ctx.translate(-560, -1040);
  drawWorld(t);
  let h;
  if (t < E.boom) {
    if (t >= E.place) drawBed(BED_X, BED_TOP, ease.outBack(prog(t, E.place, E.place + .25)) * .4 + .6, t >= E.click ? Math.sin(t * 140) * 2.5 : 0);
    h = drawHero(t); zzz(t, h);
  } else {
    h = heroState(E.boom - .01);
    ragdoll(t, E.boom, worldJoints(h), 0, 0, 33);
  }
  aftermath(t);
  ctx.restore();

  hook(t);
  // stickman's lines in speech bubbles (screen space)
  const b1 = C.b1.start;
  if (t < E.boom) {
    const hs = heroState(E.turn + .05), J = worldJoints(hs);
    for (const [txt, a0, a1] of SAY) {
      const a = b1 + a0, b = b1 + a1;
      if (t >= a && t < b) bubble([txt], 560 + (J.hd[0] - 560) * zoom, 1040 + (J.hd[1] - L.head * S - 4 - 1040) * zoom, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
    }
  }
  tooltip(t, E.tooltip, E.follow, 540, 700, 'Bed', [['Overworld: sleeping is safe', '#55ff55'], ['Nether and End: explodes', '#ff5555']]);
  followButton(t, E.follow, 610);
  deathChat(t);
  flash(t);
  drawCaptions(CAPS, t, { y: 1330, size: 78, maxW: 940, hi: '#FFE15A' });
}
