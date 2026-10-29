// Episode 15 - "Shift-click crafting" (Minecraft, original crafting-table GUI, simulated with vanilla rules).
// Four quick crafts, then diamonds + sticks are dragged over the pickaxe recipe and shift-click crafts 18 pickaxes.
// Pure function of t: the slot contents are re-simulated from a list of timed operations every frame.
const E = TL.events, C = TL.cues;
const SC = 5.8, GX = (W - 176 * SC) / 2, GYY = 380;
const TEX = { diamond: 'diamond', stick: 'stick', sword: 'sword', axe: 'axe', shovel: 'shovel', hoe: 'hoe', pick: 'pick' };
const NAME = { sword: 'SWORD', axe: 'AXE', shovel: 'SHOVEL', hoe: 'HOE' };

// ------------------------------------------------------------------ slot geometry (vanilla crafting table, GUI pixels)
function slotPos(id) {
  const k = +id.slice(1);
  if (id === 'res') return [124, 35];
  if (id[0] === 'g') return [30 + 18 * (k % 3), 17 + 18 * Math.floor(k / 3)];
  if (id[0] === 'i') return [8 + 18 * (k % 9), 84 + 18 * Math.floor(k / 9)];
  return [8 + 18 * k, 142];                                   // hotbar 'h'
}
const scr = (x, y) => [GX + x * SC, GYY + y * SC];
const centre = id => { const [x, y] = slotPos(id); return scr(x + 8, y + 8); };

// ------------------------------------------------------------------ the script: timed operations
const OPS = [], FLY = [], CUR = [];
const op = (t, f) => OPS.push({ t, f });
const RECIPES = [                                           // [tool, {slot: item}]
  ['sword', { g1: 'diamond', g4: 'diamond', g7: 'stick' }],
  ['axe', { g0: 'diamond', g1: 'diamond', g3: 'diamond', g4: 'stick', g7: 'stick' }],
  ['shovel', { g1: 'diamond', g4: 'stick', g7: 'stick' }],
  ['hoe', { g0: 'diamond', g1: 'diamond', g4: 'stick', g7: 'stick' }],
];
const dec = (s, id, n) => { const x = s.slots[id]; x.n -= n; if (x.n <= 0) delete s.slots[id]; };
RECIPES.forEach(([tool, grid], i) => {
  const T0 = E.craft[i], cnt = { diamond: 0, stick: 0 };
  Object.values(grid).forEach(it => cnt[it]++);
  op(T0, s => { dec(s, 'h0', cnt.diamond); dec(s, 'h1', cnt.stick); let j = 0; for (const [id, it] of Object.entries(grid)) s.slots[id] = { item: it, n: 1, born: T0 + .03 * j++ }; });
  op(T0 + .18, s => { s.slots.res = { item: tool, n: 1, born: T0 + .18 }; });
  op(T0 + .30, s => { for (const id of Object.keys(grid)) delete s.slots[id]; delete s.slots.res; });
  FLY.push({ t0: T0 + .30, t1: T0 + .44, item: tool, from: 'res', to: 'i' + i });
  op(T0 + .44, s => { s.slots['i' + i] = { item: tool, n: 1, born: T0 + .44 }; });
  CUR.push([T0 + .08, centre('res')], [T0 + .28, centre('res'), 1], [T0 + .42, centre('i' + i)]);
});
// pickaxe: drag the diamonds over the top row (left-drag splits evenly, remainder stays on the cursor)
const d0 = E.d_press, s0 = E.s_press;
op(E.d_pick, s => { s.carried = { item: 'diamond', n: s.slots.h0.n }; delete s.slots.h0; });
op(d0, s => { s.slots.g0 = { item: 'diamond', n: s.carried.n }; s.carried = { item: 'diamond', n: 0 }; s.drag = true; });
op(d0 + .13, s => { const t = s.slots.g0.n; s.slots.g0.n = Math.floor(t / 2); s.slots.g1 = { item: 'diamond', n: t - Math.floor(t / 2) }; });
op(d0 + .26, s => { const t = s.slots.g0.n + s.slots.g1.n, q = Math.floor(t / 3); s.slots.g0.n = s.slots.g1.n = s.slots.g2 = undefined; s.slots.g0 = { item: 'diamond', n: q }; s.slots.g1 = { item: 'diamond', n: q }; s.slots.g2 = { item: 'diamond', n: q }; s.carried = { item: 'diamond', n: t - 3 * q }; });
op(E.d_rel, s => { s.drag = false; });
op(E.d_back, s => { s.slots.h0 = { item: 'diamond', n: s.carried.n }; s.carried = null; });
op(E.s_pick, s => { s.carried = { item: 'stick', n: s.slots.h1.n }; delete s.slots.h1; });
op(s0, s => { s.slots.g4 = { item: 'stick', n: s.carried.n }; s.carried = { item: 'stick', n: 0 }; s.drag = true; });
op(s0 + .12, s => { const t = s.slots.g4.n, q = Math.floor(t / 2); s.slots.g4.n = q; s.slots.g7 = { item: 'stick', n: q }; s.carried = { item: 'stick', n: t - 2 * q }; });
op(E.s_rel, s => { s.drag = false; s.slots.res = { item: 'pick', n: 1, born: E.s_rel }; });
op(E.s_back, s => { s.slots.h1 = { item: 'stick', n: s.carried.n }; s.carried = null; });
CUR.push([E.d_pick - .12, centre('h0')], [E.d_pick, centre('h0'), 1], [d0, centre('g0')], [d0 + .13, centre('g1')], [d0 + .26, centre('g2')], [E.d_rel, centre('g2')],
  [E.d_back, centre('h0'), 1], [E.s_pick, centre('h1'), 1], [s0, centre('g4')], [s0 + .12, centre('g7')], [E.s_rel, centre('g7')], [E.s_back, centre('h1'), 1],
  [E.go - .08, centre('res')], [E.go, centre('res'), 1], [1e9, centre('res')]);
// shift-click: craft until the ingredients run out; the pickaxes go hotbar (right to left), then inventory (bottom right first)
const TARGETS = []; for (let k = 8; k >= 2; k--) TARGETS.push('h' + k); for (let k = 26; k >= 16; k--) TARGETS.push('i' + k);
E.flood.forEach((T, n) => {
  op(T, s => { for (const id of ['g0', 'g1', 'g2', 'g4', 'g7']) dec(s, id, 1); s.slots[TARGETS[n]] = { item: 'pick', n: 1, born: T }; s.made = n + 1; if (!s.slots.g0) delete s.slots.res; });
  FLY.push({ t0: T, t1: T + .12, item: 'pick', from: 'res', to: TARGETS[n] });
});
OPS.sort((a, b) => a.t - b.t);
CUR.sort((a, b) => a[0] - b[0]);
const DIAMONDS_USED = 3 * E.flood.length;

function stateAt(t) {
  const s = { slots: { h0: { item: 'diamond', n: 64 }, h1: { item: 'stick', n: 64 } }, carried: null, drag: false, made: 0 };
  for (const o of OPS) { if (o.t > t) break; o.f(s); }
  for (const k of Object.keys(s.slots)) if (!s.slots[k] || s.slots[k].n <= 0 && k !== 'x') { if (!s.slots[k] || s.slots[k].n <= 0) delete s.slots[k]; }
  return s;
}
function cursorAt(t) {
  let a = CUR[0], b = CUR[0];
  for (let i = 0; i < CUR.length; i++) { if (CUR[i][0] <= t) a = CUR[i]; if (CUR[i][0] > t) { b = CUR[i]; break; } b = CUR[i]; }
  if (t < CUR[0][0]) return { x: lerp(560, CUR[0][1][0], ease.inOut(prog(t, 0, CUR[0][0]))), y: lerp(780, CUR[0][1][1], ease.inOut(prog(t, 0, CUR[0][0]))), click: 0 };
  const k = a === b ? 1 : ease.inOut(prog(t, a[0], b[0]));
  let click = 0; for (const c of CUR) if (c[2] && t >= c[0] && t < c[0] + .12) click = 1 - (t - c[0]) / .12;
  return { x: lerp(a[1][0], b[1][0], k), y: lerp(a[1][1], b[1][1], k), click };
}

// ------------------------------------------------------------------ drawing
function drawItem(item, x, y, n, born) {   // x,y = top-left in screen px of a 16x16 GUI slot
  const pop = born !== undefined ? ease.outBack(prog(ctx_t, born, born + .12)) : 1;
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(x + 8 * SC, y + 8 * SC); ctx.scale(Math.max(.01, pop), Math.max(.01, pop));
  ctx.drawImage(IMG[TEX[item]], -8 * SC, -8 * SC, 16 * SC, 16 * SC); ctx.restore();
  if (n > 1) mcText(String(n), x + 17 * SC, y + (9 + 4) * SC, { k: SC, align: 'right', color: '#ffffff' });
}
let ctx_t = 0;
function gui(t, s, cur) {
  ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.gui, 0, 0, 176, 166, GX, GYY, 176 * SC, 166 * SC);
  mcText('Crafting', GX + 28 * SC, GYY + 10 * SC, { k: SC, align: 'left', color: '#404040', shadow: '#404040', alpha: 1 });
  mcText('Inventory', GX + 8 * SC, GYY + 76 * SC, { k: SC, align: 'left', color: '#404040', shadow: '#404040' });
  // hover highlight
  const ids = ['res'].concat([...Array(9).keys()].map(i => 'g' + i), [...Array(27).keys()].map(i => 'i' + i), [...Array(9).keys()].map(i => 'h' + i));
  for (const id of ids) { const [x, y] = slotPos(id), [sx, sy] = scr(x, y); if (cur.x >= sx && cur.x < sx + 16 * SC && cur.y >= sy && cur.y < sy + 16 * SC) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(sx, sy, 16 * SC, 16 * SC); } }
  for (const [id, v] of Object.entries(s.slots)) { const [x, y] = slotPos(id), [sx, sy] = scr(x, y); drawItem(v.item, sx, sy, v.n, v.born); }
  // items in flight (result -> inventory)
  for (const f of FLY) if (t >= f.t0 && t < f.t1) {
    const u = ease.inOut(prog(t, f.t0, f.t1)), a = scr(...slotPos(f.from)), b = scr(...slotPos(f.to));
    drawItem(f.item, lerp(a[0], b[0], u), lerp(a[1], b[1], u) - 40 * Math.sin(Math.PI * u), 1);
  }
}
function pointer(cur, carried) {
  ctx.save(); ctx.translate(cur.x, cur.y); const sc = 1 - .1 * cur.click;
  if (carried && carried.n > 0) { ctx.save(); ctx.globalAlpha = .95; drawItem(carried.item, -8 * SC + 8, -8 * SC + 8, carried.n); ctx.restore(); }
  ctx.scale(2.4 * sc, 2.4 * sc); ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.3, 13.2); ctx.lineTo(7.4, 20); ctx.lineTo(10, 18.8); ctx.lineTo(7, 12.3); ctx.lineTo(12.5, 12.2); ctx.closePath();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.6; ctx.fill(); ctx.stroke(); ctx.restore();
}
function keycap(t) {
  if (t < E.shift_on || t > E.flood_end + .1) return;
  const k = ease.outBack(prog(t, E.shift_on, E.shift_on + .15)), press = t >= E.go ? 6 : 0;
  ctx.save(); ctx.translate(840, 1465); ctx.scale(k, k);
  ctx.fillStyle = '#222'; roundRect(-120, -42 + press, 240, 96, 18); ctx.fill();
  ctx.fillStyle = '#d9d9d9'; roundRect(-120, -52 + press, 240, 90, 18); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.stroke();
  text('SHIFT', 0, -7 + press, { size: 46, color: '#222', weight: '800' });
  ctx.restore();
}

function draw(t) {
  ctx_t = t;
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2b2b2b'); bg.addColorStop(1, '#101010'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const s = stateAt(t), cur = cursorAt(t);
  // title / captions in the Minecraft font
  let title = 'DIAMOND TOOLS', col = '#ffffff';
  for (let i = 0; i < 4; i++) if (t >= E.craft[i] - .02 && t < E.craft[i] + E.cycle - .02) { title = NAME[RECIPES[i][0]]; col = '#5cf2e0'; }
  if (t >= E.craft[3] + E.cycle - .02) { title = 'DIAMOND PICKAXE'; col = '#5cf2e0'; }
  if (t >= E.go) { title = 'PICKAXES: ' + s.made; col = '#ffffff'; }
  if (t >= E.flood_end) { title = DIAMONDS_USED + ' DIAMONDS = ' + E.flood.length + ' PICKAXES'; col = '#FFD60A'; }
  const k = t < .4 ? .85 + .15 * ease.outBack(prog(t, 0, .4)) : 1;
  ctx.save(); ctx.translate(540, 305); ctx.scale(k, k); mcText(title, 0, 0, { k: title.length > 14 ? 7 : 9, color: col, outline: true }); ctx.restore();
  gui(t, s, cur);
  keycap(t);
  // the player (stickman) below the GUI, reacting
  const amazed = t >= E.go && t < E.flood_end + .1, shocked = t >= E.flood_end + .1 && t < C.s5.start;
  const face = amazed ? { eyes: 'wide', mouth: 'o', look: 5 } : shocked ? { eyes: 'wide', mouth: 'big', look: 3 } : t >= C.s5.start ? { eyes: 'flat', mouth: 'flat', look: 0 } : { eyes: 'dot', mouth: 'smile', look: 5 };
  const pose = shocked ? { lean: -4, armF: [100, 35], armB: [-100, 35], legF: [4, 0], legB: [-4, 0] } : { lean: 3, armF: [14, 20], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] };
  const J = whiteStick({ x: 105, y: 1580, s: .95, dir: 1, pose, face, faceColor: '#111' });
  pointer(cur, s.carried);
  if (t >= C.s4.speech[0] - .05 && t < C.s4.speech[1] + .5) { const a = C.s4.speech[0] - .05, b = C.s4.speech[1] + .5; bubble(['Wait... where did', 'all my diamonds go?!'], J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b))); }
  followButton(t, E.follow, 1475);
}
