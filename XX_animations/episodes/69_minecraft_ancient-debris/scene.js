// Episode 69 - "Where do you find netherite?" Side cross-section of the Nether. Chart: ancient debris peaks at Y 16 (Minecraft Wiki, Java: triangle distribution Y 8..24),
// he mines the first debris, recipe card (4 debris = 1 ingot, 10 ingots = full set = 40 debris), then he blows up a bed: the netherrack vanishes, the debris stays (immune to explosions).
// Original textures. Pure function of t (all timing comes from timeline.json events).
const E = TL.events, C = TL.cues;
const B = 100, WY = 300, FLOOR = 1100, NCOL = 11, NROW = 11;       // block size, world top y, floor surface y
const D1 = [7, 6];                                                  // the debris he mines (cell column, row)
const BURIED = [[8, 4], [8, 5], [9, 7], [10, 7], [10, 8], [7, 9], [6, 9], [9, 9]];   // three small veins + one single around the bed: eight debris that survive the blast (8 + 1 found = 9 of 40)
const BC = [7.2, 7.0];                                              // blast centre in cells
const BED_W = 200, BED_H = 50, BED_X = 490;
const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const caps = buildCaptions([
  { cue: 'e1', text: 'Where do you find netherite? Dig at Y sixteen, in the Nether.' }, { cue: 'e2', text: 'Found one!' },
  { cue: 'e3', text: 'One ingot needs four ancient debris. A full set needs ten ingots.' }, { cue: 'e4', text: 'Forty?! Okay. Beds.' },
  { cue: 'e5', text: 'Ancient debris is immune to explosions.' }, { cue: 'e6', text: 'Only thirty-one more.' },
  { cue: 'e7', text: 'How many have you found? Comment your number, and subscribe!' },
]);
const isDebris = (c, j) => (c === D1[0] && j === D1[1]) || BURIED.some(b => b[0] === c && b[1] === j);
function cellState(c, j, t) {
  if (j >= 5 && j <= 7 && c <= 6) return 'air';                    // the tunnel (3 blocks high), its end wall is column 7
  if (c === D1[0] && j === D1[1] && t >= E.found) return 'air';
  if (t >= E.boom && !isDebris(c, j)) { const d = Math.hypot(c + .5 - BC[0], j + .5 - BC[1]); if (d < 4.0 + (hash(c, j) - .5) * .9) return 'air'; }
  return 'rock';
}
function tiled(name, x, y, w, h, tile) {
  const im = tex(name, tile);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let yy = y; yy < y + h; yy += tile) for (let xx = x; xx < x + w; xx += tile) ctx.drawImage(im, xx, yy);
  ctx.restore();
}
function drawBed(x, y, k = 1) {                                      // same bed as episode 11 (planks, red and white wool), scaled; x = left end, y = top
  ctx.save(); ctx.translate(x, y + BED_H); ctx.scale(k, k); ctx.translate(0, -BED_H); ctx.imageSmoothingEnabled = false;
  tiled('planks', 0, 32, BED_W, 18, 24); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(0, 32, BED_W, 4);
  tiled('redwool', 0, 0, 127, 32, 32); tiled('whitewool', 127, 0, BED_W - 127, 32, 32); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(0, 26, BED_W, 6);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, BED_W, BED_H); ctx.beginPath(); ctx.moveTo(0, 32); ctx.lineTo(BED_W, 32); ctx.moveTo(127, 0); ctx.lineTo(127, 32); ctx.stroke();
  ctx.restore();
}
function holdPick(it, name, a) {                                     // pickaxe in the hand, black outline (as in episodes 54/57)
  const rot = Math.atan2(Math.cos(rad(a)), Math.sin(rad(a))) + rad(14);
  ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  const im = tex(name, 150), out = silhouette(im, '#000');
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) ctx.drawImage(out, -15 + dx, -136 + dy);
  ctx.drawImage(im, -15, -136); ctx.restore();
}
function chips(cx, cy, t0, t, src, seed, n = 14) {                   // small block chips flying up and left (mining)
  const age = t - t0; if (age < 0 || age > .9) return; const r = rng(seed); ctx.save(); ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < n; i++) { const a = Math.PI * (1.05 + r() * .6), v = 260 + r() * 360, s = 14 + r() * 14, x = cx + Math.cos(a) * v * age, y = cy + Math.sin(a) * v * age + 1500 * age * age / 2;
    ctx.globalAlpha = 1 - prog(age, .5, .9); ctx.drawImage(src, Math.floor(r() * (src.width - 24)), Math.floor(r() * (src.height - 24)), 24, 24, x - s / 2, y - s / 2, s, s); }
  ctx.restore();
}
function backdrop() {
  ctx.fillStyle = '#1b0a0d'; ctx.fillRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
  const tl = tex('netherrack', 120); for (let y = 0; y < H; y += 120) for (let x = 0; x < W; x += 120) ctx.drawImage(tl, x, y);
  ctx.fillStyle = 'rgba(10,2,4,.66)'; ctx.fillRect(0, 0, W, H);
}
function world(t) {
  ctx.imageSmoothingEnabled = false; const nr = tex('netherrack', B), db = tex('debris', B);
  for (let j = 0; j < NROW; j++) for (let c = 0; c < NCOL; c++) {
    const x = c * B, y = WY + j * B;
    if (cellState(c, j, t) === 'air') { ctx.fillStyle = '#150709'; ctx.fillRect(x, y, B + 1, B + 1); continue; }
    if (isDebris(c, j)) { ctx.drawImage(db, x, y, B + 1, B + 1); if (t < E.boom) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(x, y, B + 1, B + 1); } }
    else ctx.drawImage(nr, x, y, B + 1, B + 1);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(x, y, B + 1, 3); ctx.fillRect(x, y, 3, B + 1);
  }
  const ci = Math.floor(prog(t, E.found - .85, E.found) * 10);       // cracks on the debris he is mining
  if (t >= E.found - .85 && t < E.found) ctx.drawImage(tex('crack' + Math.min(9, ci), B), D1[0] * B, WY + D1[1] * B, B, B);
  if (t >= E.boom + .45) { const p = .55 + .45 * Math.sin((t - E.boom) * 8); ctx.save(); ctx.strokeStyle = `rgba(255,255,255,${p})`; ctx.lineWidth = 6;
    for (const [c, j] of BURIED) ctx.strokeRect(c * B + 4, WY + j * B + 4, B - 8, B - 8); ctx.restore(); }
  ctx.fillStyle = '#000'; ctx.fillRect(0, WY - 5, W, 5); ctx.fillRect(0, WY + NROW * B, W, 5);
}
function chart(t) {                                                  // bar chart of ancient debris by Y level (schematic of the triangle distribution 8..24, peak at 16)
  const a = 1 - prog(t, E.found - .5, E.found - .2); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = 'rgba(8,3,5,.88)'; roundRect(60, 330, 960, 450, 28); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 6; ctx.stroke();
  mcText('ANCIENT DEBRIS BY HEIGHT', 540, 366, { k: 4.2, color: '#ffffff', outline: true });
  const grow = .3 + .7 * ease.out(prog(t, 0, .9)), hl = prog(t, E.y16, E.y16 + .25);
  for (let i = 0; i < 17; i++) {
    const y = 24 - i, len = Math.max(.03, 1 - Math.abs(y - 16) / 8) * grow, yy = 398 + i * 22, hot = y === 16 && hl > 0;
    ctx.fillStyle = hot ? '#ffffff' : '#a8683c'; ctx.fillRect(250, yy, 600 * len, 18);
    if (y % 4 === 0) mcText(String(y), 225, yy + 9, { k: 3.6, align: 'right', color: hot ? '#ffff55' : '#cccccc', outline: true });
  }
  if (hl > 0) { const k = ease.outBack(hl); ctx.save(); ctx.translate(868, 398 + 8 * 22 + 9); ctx.scale(k, k); mcText('MOST!', 0, 0, { k: 5, color: '#ffff55', outline: true, align: 'left' }); ctx.restore(); }
  ctx.restore();
}
function row(items, y, sc) {                                         // centred row of mcText / icons
  const gap = 30, ws = items.map(it => it.icon ? it.size : mcWidth(it.text, it.k)), w = ws.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
  ctx.save(); ctx.translate(540, y); ctx.scale(sc, sc); let x = -w / 2;
  items.forEach((it, i) => { if (it.icon) { ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(it.icon, it.size), x, -it.size / 2); } else mcText(it.text, x, 0, { k: it.k, color: it.color || '#ffffff', outline: true, align: 'left' }); x += ws[i] + gap; });
  ctx.restore();
}
function recipe(t) {
  const a = ease.out(prog(t, E.recipe, E.recipe + .3)) * (1 - prog(t, E.bed - .25, E.bed + .05)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = 'rgba(8,3,5,.9)'; roundRect(60, 330, 960, 450, 28); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 6; ctx.stroke();
  const pop = t0 => ease.outBack(prog(t, t0, t0 + .3));
  if (t >= E.recipe + .1) row([{ text: 'FOR 1 INGOT:', k: 6, color: '#cccccc' }], 372, pop(E.recipe + .1));
  if (t >= E.r4) row([{ text: '4', k: 10 }, { icon: 'debris', size: 92 }, { text: '=', k: 10 }, { text: '1', k: 10 }, { icon: 'ingot', size: 92 }], 480, pop(E.r4));
  if (t >= E.r10) row([{ text: '10', k: 9 }, { icon: 'ingot', size: 84 }, { text: '= FULL SET', k: 9, color: '#ffff55' }], 610, pop(E.r10));
  if (t >= E.r40) row([{ text: '= 40 DEBRIS', k: 11, color: '#ff5555' }], 722, pop(E.r40) * (1 + .12 * Math.max(0, 1 - (t - E.r40) / .35)));
  ctx.restore();
}
const sayMC = (t, id, lines, hx, topY) => { const s = C[id].speech; if (t >= s[0] - .05 && t < s[1] + .4) bubble(lines, hx, topY, ease.outBack(prog(t, s[0] - .05, s[0] + .13)) * (1 - prog(t, s[1] + .28, s[1] + .4))); };
function stickX(t) {
  if (t < E.mine0) return lerp(130, 540, ease.inOut(prog(t, 0, E.mine0 - .1)));
  if (t < E.back0) return 540;
  if (t < E.bed) return lerp(540, 330, ease.inOut(prog(t, E.back0, E.bed - .05)));
  if (t < E.boom) return lerp(330, 455, ease.in(prog(t, E.bed + .2, E.boom - .02)));
  return lerp(455, 170, ease.out(prog(t, E.boom, E.boom + .55)));
}
function draw(t) {
  const shk = shakeOf(t, [[E.boom, 34, 5]]);
  backdrop(); ctx.save(); ctx.translate(shk[0], shk[1]);
  world(t);
  if (t >= E.found && t < E.found + .9) chips(D1[0] * B + 30, WY + D1[1] * B + 50, E.found, t, tex('debris', 60), 11);
  // bed (drops in on "Beds.", explodes)
  if (t >= E.bed && t < E.boom) { const k = ease.outBounce(prog(t, E.bed, E.bed + .32)); drawBed(BED_X, FLOOR - BED_H - (1 - k) * 330, 1); }
  // stickman
  const burnt = t >= E.boom, x = stickX(t), sw = Math.sin(t * 9) * 22, walking = t < E.mine0 - .1 || (t >= E.back0 && t < E.bed - .05) || (t >= E.bed + .2 && t < E.boom);
  let a = 100, lean = 3, face = { eyes: 'dot', mouth: 'smile', look: 3 }, pose = { lean: 3, armF: [70, 30], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] };
  if (walking) { a = 80 + Math.sin(t * 9) * 10; pose = { lean: 5, armF: [a - 30, 30], armB: [-20 - sw * .4, 16], legF: [sw, 12], legB: [-sw, 12] }; }
  if (t >= E.mine0 && t < E.found) { const ph = ((t - E.mine0) % .42) / .42; a = lerp(165, 70, ease.in(clamp(ph * 1.6, 0, 1))); face = { eyes: 'flat', mouth: 'big', look: 4 }; pose = { lean: 4 + (a < 100 ? 6 : 0), armF: [a - 30, 30], armB: [-14, 14], legF: [10, 4], legB: [-10, 4] }; }
  if (t >= E.found && t < E.recipe) { a = 150; face = { eyes: 'happy', mouth: 'big', look: 3 }; pose = { lean: 0, armF: [a - 30, 30], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] }; }
  if (t >= E.recipe && t < E.shock) { a = 110; face = { eyes: 'dot', mouth: 'smile', look: 3 }; pose = { lean: 2, armF: [a - 30, 30], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] }; }
  if (t >= E.shock && t < E.back0) { a = 100; face = { eyes: 'wide', mouth: 'o', look: 3 }; pose = { lean: -4, armF: [a - 30, 30], armB: [-14, 14], legF: [8, 4], legB: [-8, 4] }; }
  if (t >= E.bed && t < E.boom) { face = { eyes: 'dot', mouth: 'big', look: 4 }; if (!walking) pose = { lean: 4, armF: [60, 10], armB: [-14, 14], legF: [4, 0], legB: [-4, 0] }; }
  if (burnt) { pose = { lean: -2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: t >= E.immune ? 'flat' : 'x', mouth: t >= E.immune ? 'frown' : 'o', look: 0 }; }
  const hasPick = t < E.bed - .02;
  const J = whiteStick(Object.assign({ x, y: FLOOR, s: 1.25, dir: 1, pose, face, faceColor: burnt ? '#fff' : '#111', item: hasPick ? it => holdPick(it, 'dpick', a) : null },
    burnt ? { color: '#3a3a3a', headFill: '#3a3a3a' } : {}));
  if (burnt) for (let k = 0; k < 5; k++) { const ph = ((t - E.boom) * .7 + k * .21) % 1; ctx.fillStyle = `rgba(70,70,75,${(1 - ph) * .7})`; ctx.fillRect(x - 24 + k * 14 + Math.sin(ph * 6 + k) * 8, FLOOR - 300 - ph * 140, 20, 20); }
  // explosion
  const src = [tex('netherrack', 60), tex('debris', 60)];
  if (t >= E.boom && t < E.boom + 1.9) { blast(720, 1020, E.boom, t, src, 9); blast(640, 1080, E.boom + .05, t, src, 14); }
  ctx.restore();
  const fl = t >= E.boom ? Math.max(0, 1 - (t - E.boom) / .4) : 0; if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${.75 * fl})`; ctx.fillRect(0, 0, W, H); }
  // ---- texts
  if (t < E.found - .55) { const al = 1 - prog(t, E.found - .95, E.found - .6); ctx.save(); ctx.globalAlpha *= al; mcText('WHERE IS', 540, 135, { k: 7, color: '#ffffff', outline: true }); mcText('NETHERITE?', 540, 245, { k: 12, color: '#ffff55', outline: true }); ctx.restore(); }
  chart(t); recipe(t);
  const hud = ease.out(prog(t, E.found - .45, E.found - .15));
  if (hud > 0) {
    mcText('Y: 16', 50, 170, { k: 9, align: 'left', color: '#ffffff', outline: true, alpha: hud });
    const n = t < E.found ? 0 : (t < E.count9 ? 1 : 9), t0 = t < E.found ? 0 : (t < E.count9 ? E.found : E.count9), pop = 1 + .3 * Math.max(0, 1 - (t - t0) / .3);
    mcText('DEBRIS FOUND', 1030, 118, { k: 4.2, align: 'right', color: '#ffb347', outline: true, alpha: hud });
    ctx.save(); ctx.translate(1030, 190); ctx.scale(pop, pop); mcText(n + ' / 40', 0, 0, { k: 9, align: 'right', color: '#ffffff', outline: true, alpha: hud }); ctx.restore();
  }
  if (t >= E.immune && t < E.togo - .1) { const k = ease.outBack(prog(t, E.immune, E.immune + .3)); ctx.save(); ctx.translate(540, 560); ctx.scale(k, k); mcText('IMMUNE TO', 0, -50, { k: 8, color: '#ffffff', outline: true }); mcText('EXPLOSIONS!', 0, 40, { k: 10, color: '#ffff55', outline: true }); ctx.restore(); }
  if (t >= E.togo) { const k = ease.outBack(prog(t, E.togo, E.togo + .3)) * (1 - prog(t, E.prompt - .2, E.prompt)); if (k > 0) { ctx.save(); ctx.translate(690, 520); ctx.scale(k, k); mcText('31 TO GO', 0, 0, { k: 12, color: '#ff5555', outline: true }); ctx.restore(); } }
  sayMC(t, 'e2', ['Found one!'], x, FLOOR - 320); sayMC(t, 'e6', ['Only 31', 'more.'], x, FLOOR - 320);
  if (t >= E.shock && t < E.back0 + .35) { const k = ease.outBack(prog(t, E.shock, E.shock + .18)) * (1 - prog(t, E.back0 + .2, E.back0 + .35)); ctx.save(); ctx.translate(x + 70, FLOOR - 300); ctx.scale(k, k); mcText('?!', 0, 0, { k: 8, color: '#ff5555', outline: true }); ctx.restore(); }
  drawCaptions(caps, t, { y: 1470, size: 56, maxW: 960, hi: '#ffff55', strokeW: 12 });
  commentPrompt(t, E.prompt + .3, 520, { title: 'HOW MANY DEBRIS?', chips: [{ label: '0-10', color: '#2faa3c', size: 52 }, { label: '10-40', color: '#d6a43a', size: 52 }, { label: '40+', color: '#d63a2f', size: 52 }], chipW: 280 });
  subscribeCTA(t, E.sub, 540, 1640, { click: 1.0 });
}
