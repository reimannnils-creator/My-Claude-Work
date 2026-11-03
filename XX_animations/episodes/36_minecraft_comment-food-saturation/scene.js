// Episode 36 - comment short: "how much hunger and saturation does food give?" (@galaxyTABA8-e4e). Jingle intro, comment card, one card per food item:
// the item is eaten, the hunger bar fills (right to left like the game), the saturation bar fills. Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const ITEMS = [
  { title: 'STEAK / PORKCHOP', icons: ['beef', 'pork'], hunger: 8, mod: .8, sat: 12.8 },
  { title: 'GOLDEN APPLE', icons: ['gapple'], hunger: 4, mod: 1.2, sat: 9.6 },
  { title: 'BREAD', icons: ['bread'], hunger: 5, mod: .6, sat: 6.0 },
  { title: 'APPLE', icons: ['apple'], hunger: 4, mod: .3, sat: 2.4 },
  { title: 'MELON SLICE', icons: ['melon'], hunger: 2, mod: .3, sat: 1.2 },
];
console.assert(ITEMS.every(o => Math.abs(o.hunger * o.mod * 2 - o.sat) < 1e-9), 'saturation = hunger x modifier x 2');
const MAXSAT = 12.8, QUOTE = ['next video can you make tutorial', 'of food generation like steak does', '(how much hunger bars and', 'saturation ) ...'];
const caps = buildCaptions([
  { cue: 'f1', text: 'A viewer asked: how much hunger and saturation does food give?' },
  { cue: 'f2', text: 'Steak and cooked porkchop. Four drumsticks, twelve point eight saturation.' },
  { cue: 'f3', text: 'Golden apple. Two drumsticks, nine point six saturation.' },
  { cue: 'f4', text: 'Bread. Two and a half drumsticks, six saturation.' },
  { cue: 'f5', text: 'Apple. Two drumsticks, two point four saturation.' },
  { cue: 'f6', text: 'Melon slice. One drumstick, one point two. Follow for more.' },
]);

function background(t) {
  ctx.fillStyle = '#06060b'; ctx.fillRect(0, 0, W, H); const T = 120, d = (t * 8) % T, tile = tex('deepslate', 120); ctx.imageSmoothingEnabled = false;
  for (let r = -1; r < H / T + 1; r++) for (let c = -1; c < W / T + 2; c++) ctx.drawImage(tile, c * T - d * .5, r * T - d * .25, T + 1, T + 1);
  ctx.fillStyle = 'rgba(2,2,10,.8)'; ctx.fillRect(0, 0, W, H);
  const vg = ctx.createRadialGradient(540, 960, 400, 540, 960, 1250); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}
const HEAD = [540, 1245];
function crumbs(x, y, t0, t, name, seed) {                           // a few pixel crumbs of the item fly off while he bites
  const age = t - t0; if (age < 0 || age > .8) return; const r = rng(seed * 31), im = tex(name, 128);
  for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (r() - .5) * 2.4, v = 160 + r() * 220, sz = 14 + r() * 10, sx = Math.floor(r() * 12) * 8, sy = Math.floor(r() * 12) * 8;
    ctx.save(); ctx.globalAlpha = 1 - prog(age, .4, .8); ctx.imageSmoothingEnabled = false; ctx.drawImage(im, sx, sy, 16, 16, x + Math.cos(a) * v * age, y + Math.sin(a) * v * age + 500 * age * age, sz, sz); ctx.restore(); }
}
function hungerBar(t, it, i) {                                      // 10 icons, anchored right like the game: full icons from the right
  const n = Math.floor(it.hunger / 2), half = it.hunger % 2, x0 = 540 - 5 * 76 + 38, y = 960;
  for (let k = 0; k < 10; k++) {
    const idx = 9 - k, c = k, filled = c < n || (c === n && half), ph = E.fill[i] + c * .11, on = filled && t >= ph, isHalf = c === n && half;
    const nm = on ? (isHalf ? 'food_half' : 'food_full') : 'food_empty', s = on ? 1 + .35 * Math.exp(-(t - ph) * 9) * Math.abs(Math.cos((t - ph) * 14)) : 1, sz = 72 * s;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(nm, 72), x0 + idx * 76 - sz / 2, y - sz / 2, sz, sz);
  }
}
function satBar(t, it, i) {
  const a = ease.out(prog(t, E.sat[i] - .3, E.sat[i] + .3)); if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a;
  mcText('SATURATION', 540, 1075, { k: 5, color: '#aaaaaa' });
  const w = 760, x = 540 - w / 2, y = 1110, f = ease.out(prog(t, E.sat[i], E.sat[i] + .7));
  ctx.fillStyle = '#000'; ctx.fillRect(x - 6, y - 6, w + 12, 52); ctx.fillStyle = '#3a3a3a'; ctx.fillRect(x, y, w, 40);
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(x, y, w * it.sat / MAXSAT * f, 40); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x, y, w * it.sat / MAXSAT * f, 10);
  mcText((it.sat * f).toFixed(1), 540, 1185, { k: 9, color: '#ffd84a', outline: true });
  ctx.restore();
}
function itemScene(t, i) {
  const it = ITEMS[i], t0 = E.show[i], nxt = i < 4 ? E.show[i + 1] : 1e9, al = win(t, t0, nxt, .2, .25); if (al <= 0) return;
  ctx.save(); ctx.globalAlpha *= al;
  const pop = ease.outBack(prog(t, t0, t0 + .35));
  ctx.save(); ctx.translate(540, 470); ctx.scale(pop, pop); mcText(it.title, 0, 0, { k: 9, color: '#ffffff', outline: true }); ctx.restore();
  // the item: floats in the middle, then flies into his mouth
  const fly = ease.in(prog(t, E.eat[i], E.eat[i] + .4)), n = it.icons.length;
  if (fly < 1) it.icons.forEach((nm, k) => {
    const sz = (n > 1 ? 250 : 330) * (1 - .8 * fly), x = lerp(540 + (k - (n - 1) / 2) * 280, HEAD[0], fly), y = lerp(720 + Math.sin(t * 3 + k) * 12, HEAD[1] - 60, fly);
    ctx.save(); ctx.translate(x, y); ctx.scale(pop, pop); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(nm, 128), -sz / 2, -sz / 2, sz, sz); ctx.restore();
  });
  for (let b = 0; b < 3; b++) crumbs(HEAD[0], HEAD[1] - 20, E.eat[i] + .3 + b * .16, t, it.icons[b % n], 5 + b + i);
  hungerBar(t, it, i); mcText(`${it.hunger} hunger points`, 540, 1020, { k: 4, color: '#aaaaaa', alpha: ease.out(prog(t, E.fill[i], E.fill[i] + .3)) }); satBar(t, it, i);
  ctx.restore();
}
function stickman(t) {
  let eating = 0, k = -1; for (let i = 0; i < 5; i++) if (t >= E.eat[i] && t < E.eat[i] + 1.0) { eating = 1; k = i; }
  const bite = eating ? Math.abs(Math.sin((t - E.eat[k]) * 9)) : 0;
  const pose = eating ? { lean: 2, armF: [155, 95], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] } : { lean: 1 + Math.sin(t * 2) * 1.2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] };
  whiteStick({ x: HEAD[0], y: 1700, s: 1.75, dir: 1, pose, face: { eyes: eating ? 'flat' : 'dot', mouth: eating ? (bite > .5 ? 'big' : 'flat') : 'smile', look: 0 }, faceColor: '#111' });
}
function draw(t) {
  if (t < JT.end) { drawJingle(t); return; }
  background(t);
  commentCard(t, { t0: E.card0, t1: E.card1, handle: '@galaxyTABA8-e4e', ago: '1 day ago', lines: QUOTE, y: 300, size: 42 });
  if (t >= E.show[0] - .2) { stickman(t); for (let i = 0; i < 5; i++) itemScene(t, i); }
  drawCaptions(caps, t, { y: 1830, size: 56, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 430, 'FOLLOW FOR MORE!');
  jingleFadeIn(t);
}
