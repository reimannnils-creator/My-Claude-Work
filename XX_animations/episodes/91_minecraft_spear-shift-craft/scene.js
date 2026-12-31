// Episode 91 - "Shift-craft part 2: the spear" (sequel to episode 15, wish of @FreddyPizzeriaGolden: "You miss the spear").
// Original crafting-table GUI. Diamond spear (Java 1.21.11): 1 diamond + 2 sticks in a diagonal (top right, centre, bottom left).
// He crafts one by hand, then drops both whole stacks in "for one more" and shift-clicks: 31 more spears until the sticks run out.
// Pure function of t: the slot contents are re-simulated from a list of timed operations every frame.
const E = TL.events, C = TL.cues;
const SC = 5.8, GX = (W - 176 * SC) / 2, GYY = 290;
const TEX = { diamond: 'diamond', stick: 'stick', spear: 'spear' };
const REC = { d: 'g2', s1: 'g4', s2: 'g6' };                     // the diagonal recipe

// ------------------------------------------------------------------ slot geometry (vanilla crafting table, GUI pixels)
function slotPos(id) {
  const k = +id.slice(1);
  if (id === 'res') return [124, 35];
  if (id[0] === 'g') return [30 + 18 * (k % 3), 17 + 18 * Math.floor(k / 3)];
  if (id[0] === 'i') return [8 + 18 * (k % 9), 84 + 18 * Math.floor(k / 9)];
  return [8 + 18 * k, 142];                                      // hotbar 'h'
}
const scr = (x, y) => [GX + x * SC, GYY + y * SC];
const centre = id => { const [x, y] = slotPos(id); return scr(x + 8, y + 8); };

// ------------------------------------------------------------------ the script: timed operations
const OPS = [], FLY = [], CUR = [];
const op = (t, f) => OPS.push({ t, f });
const dec = (s, id, n) => { const x = s.slots[id]; if (!x) return; x.n -= n; if (x.n <= 0) delete s.slots[id]; };
// 1) by hand: one diamond, two sticks (right-click drops one item each), take the spear, put it into the inventory
FLY.push({ t0: E.h_d - .2, t1: E.h_d, item: 'diamond', from: 'h0', to: REC.d }, { t0: E.h_s1 - .2, t1: E.h_s1, item: 'stick', from: 'h1', to: REC.s1 }, { t0: E.h_s2 - .2, t1: E.h_s2, item: 'stick', from: 'h1', to: REC.s2 });
op(E.h_d - .2, s => dec(s, 'h0', 1)); op(E.h_d, s => { s.slots[REC.d] = { item: 'diamond', n: 1, born: E.h_d }; });
op(E.h_s1 - .2, s => dec(s, 'h1', 1)); op(E.h_s1, s => { s.slots[REC.s1] = { item: 'stick', n: 1, born: E.h_s1 }; });
op(E.h_s2 - .2, s => dec(s, 'h1', 1)); op(E.h_s2, s => { s.slots[REC.s2] = { item: 'stick', n: 1, born: E.h_s2 }; });
op(E.h_res, s => { s.slots.res = { item: 'spear', n: 1, born: E.h_res }; });
op(E.h_take, s => { delete s.slots.res; for (const id of Object.values(REC)) delete s.slots[id]; s.carried = { item: 'spear', n: 1 }; });
op(E.h_put, s => { s.carried = null; s.slots.i0 = { item: 'spear', n: 1, born: E.h_put }; s.made = 1; });
CUR.push([E.h_d - .35, centre('h0')], [E.h_d - .2, centre('h0'), 1], [E.h_d, centre(REC.d), 1], [E.h_s1 - .2, centre('h1'), 1], [E.h_s1, centre(REC.s1), 1],
  [E.h_s2 - .2, centre('h1'), 1], [E.h_s2, centre(REC.s2), 1], [E.h_take - .15, centre('res')], [E.h_take, centre('res'), 1], [E.h_put, centre('i0'), 1]);
// 2) "one more": the whole diamond stack into the top right slot, the sticks dragged over the two stick slots
op(E.m_dpick, s => { s.carried = { item: 'diamond', n: s.slots.h0.n }; delete s.slots.h0; });
op(E.m_dput, s => { s.slots[REC.d] = { item: 'diamond', n: s.carried.n, born: E.m_dput }; s.carried = null; });
op(E.m_spick, s => { s.carried = { item: 'stick', n: s.slots.h1.n }; delete s.slots.h1; });
op(E.m_spress, s => { s.slots[REC.s1] = { item: 'stick', n: s.carried.n }; s.carried = { item: 'stick', n: 0 }; });
op(E.m_srel, s => { const tot = s.slots[REC.s1].n, q = Math.floor(tot / 2); s.slots[REC.s1].n = q; s.slots[REC.s2] = { item: 'stick', n: q }; s.carried = tot - 2 * q ? { item: 'stick', n: tot - 2 * q } : null; s.slots.res = { item: 'spear', n: 1, born: E.m_srel }; });
CUR.push([E.m_dpick - .15, centre('h0')], [E.m_dpick, centre('h0'), 1], [E.m_dput, centre(REC.d), 1], [E.m_spick, centre('h1'), 1], [E.m_spress, centre(REC.s1), 1],
  [E.m_srel, centre(REC.s2)], [E.go - .12, centre('res')], [E.go, centre('res'), 1], [1e9, centre('res')]);
// 3) shift-click: craft until something runs out; hotbar right to left, then inventory bottom right first (i0 holds the first spear)
const TARGETS = []; for (let k = 8; k >= 0; k--) TARGETS.push('h' + k); for (let k = 26; k >= 1; k--) TARGETS.push('i' + k);
E.flood.forEach((T, n) => {
  op(T, s => { for (const id of Object.values(REC)) dec(s, id, 1); s.slots[TARGETS[n]] = { item: 'spear', n: 1, born: T }; s.made = n + 2; if (!s.slots[REC.s1] || !s.slots[REC.s2]) delete s.slots.res; });
  FLY.push({ t0: T, t1: T + .1, item: 'spear', from: 'res', to: TARGETS[n] });
});
OPS.sort((a, b) => a.t - b.t);
CUR.sort((a, b) => a[0] - b[0]);

function stateAt(t) {
  const s = { slots: { h0: { item: 'diamond', n: 64 }, h1: { item: 'stick', n: 64 } }, carried: null, made: 0 };
  for (const o of OPS) { if (o.t > t) break; o.f(s); }
  return s;
}
const FINAL = stateAt(1e8);
console.assert(FINAL.made === 32 && FINAL.slots[REC.d].n === 32 && !FINAL.slots[REC.s1] && !FINAL.slots[REC.s2], '32 spears, 32 diamonds left, sticks gone');
function cursorAt(t) {
  let a = CUR[0], b = CUR[0];
  for (let i = 0; i < CUR.length; i++) { if (CUR[i][0] <= t) a = CUR[i]; if (CUR[i][0] > t) { b = CUR[i]; break; } b = CUR[i]; }
  if (t < CUR[0][0]) return { x: lerp(600, CUR[0][1][0], ease.inOut(prog(t, 0, CUR[0][0]))), y: lerp(1000, CUR[0][1][1], ease.inOut(prog(t, 0, CUR[0][0]))), click: 0 };
  const k = a === b ? 1 : ease.inOut(prog(t, a[0], b[0]));
  let click = 0; for (const c of CUR) if (c[2] && t >= c[0] && t < c[0] + .12) click = 1 - (t - c[0]) / .12;
  return { x: lerp(a[1][0], b[1][0], k), y: lerp(a[1][1], b[1][1], k), click };
}

// ------------------------------------------------------------------ drawing
let ctx_t = 0;
function drawItem(item, x, y, n, born, alpha = 1) {   // x,y = top-left in screen px of a 16x16 GUI slot
  const pop = born !== undefined ? ease.outBack(prog(ctx_t, born, born + .12)) : 1;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.imageSmoothingEnabled = false; ctx.translate(x + 8 * SC, y + 8 * SC); ctx.scale(Math.max(.01, pop), Math.max(.01, pop));
  ctx.drawImage(IMG[TEX[item]], -8 * SC, -8 * SC, 16 * SC, 16 * SC); ctx.restore();
  if (n > 1) mcText(String(n), x + 17 * SC, y + (9 + 4) * SC, { k: SC, align: 'right', color: '#ffffff', alpha });
}
function slotGlow(id, col, a) {
  if (a <= 0) return;
  const [sx, sy] = scr(...slotPos(id));
  ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.shadowColor = col; ctx.shadowBlur = 18;
  ctx.strokeRect(sx - 6, sy - 6, 16 * SC + 12, 16 * SC + 12); ctx.restore();
}
function gui(t, s, cur) {
  ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.gui, 0, 0, 176, 166, GX, GYY, 176 * SC, 166 * SC);
  mcText('Crafting', GX + 28 * SC, GYY + 10 * SC, { k: SC, align: 'left', color: '#404040' });
  mcText('Inventory', GX + 8 * SC, GYY + 76 * SC, { k: SC, align: 'left', color: '#404040' });
  const ids = ['res'].concat([...Array(9).keys()].map(i => 'g' + i), [...Array(27).keys()].map(i => 'i' + i), [...Array(9).keys()].map(i => 'h' + i));
  for (const id of ids) { const [x, y] = slotPos(id), [sx, sy] = scr(x, y); if (cur.x >= sx && cur.x < sx + 16 * SC && cur.y >= sy && cur.y < sy + 16 * SC) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(sx, sy, 16 * SC, 16 * SC); } }
  // recipe hint while the narrator explains it: ghost items in the diagonal
  const ha = t >= E.hint && t < E.h_d ? prog(t, E.hint, E.hint + .25) * (1 - prog(t, E.h_d - .45, E.h_d - .25)) : 0;
  if (ha > 0) {
    if (t >= E.hint_d) { drawItem('diamond', ...scr(...slotPos(REC.d)), 1, E.hint_d, .55 * ha); slotGlow(REC.d, '#5cf2e0', ha); }
    if (t >= E.hint_s) for (const id of [REC.s1, REC.s2]) { drawItem('stick', ...scr(...slotPos(id)), 1, E.hint_s, .55 * ha); slotGlow(id, '#FFD60A', ha); }
    if (t >= E.hint_s + .15) { drawItem('spear', ...scr(...slotPos('res')), 1, E.hint_s + .15, .55 * ha); slotGlow('res', '#ffffff', ha); }
  }
  for (const [id, v] of Object.entries(s.slots)) { const [x, y] = slotPos(id), [sx, sy] = scr(x, y); drawItem(v.item, sx, sy, v.n, v.born); }
  for (const f of FLY) if (t >= f.t0 && t < f.t1) {
    const u = ease.inOut(prog(t, f.t0, f.t1)), a = scr(...slotPos(f.from)), b = scr(...slotPos(f.to));
    drawItem(f.item, lerp(a[0], b[0], u), lerp(a[1], b[1], u) - 40 * Math.sin(Math.PI * u), 1);
  }
  // the ending: the empty stick slots (red) and the 32 diamonds that survived (yellow)
  if (t >= E.sticks) { const p = .6 + .4 * Math.sin(t * 9); slotGlow(REC.s1, '#FF3B30', p); slotGlow(REC.s2, '#FF3B30', p); }
  if (t >= E.left) slotGlow(REC.d, '#FFD60A', .7 + .3 * Math.sin(t * 7));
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
  ctx.save(); ctx.translate(820, 1680); ctx.scale(k, k);
  ctx.fillStyle = '#222'; roundRect(-120, -42 + press, 240, 96, 18); ctx.fill();
  ctx.fillStyle = '#d9d9d9'; roundRect(-120, -52 + press, 240, 90, 18); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.stroke();
  text('SHIFT', 0, -7 + press, { size: 46, color: '#222', weight: '800' });
  ctx.restore();
}
function commentCard(t) {
  const a = 1 - prog(t, E.card_out - .25, E.card_out); if (a <= 0) return;
  const k = ease.outBack(prog(t, 0, .3));
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 700); ctx.scale(k, k);
  ctx.fillStyle = '#1e1e1e'; roundRect(-440, -95, 880, 190, 24); ctx.fill(); ctx.strokeStyle = '#555'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#e0a100'; ctx.beginPath(); ctx.arc(-375, -40, 30, 0, 7); ctx.fill(); text('F', -375, -38, { size: 32, color: '#fff' });
  text('@FreddyPizzeriaGolden', -325, -44, { size: 32, color: '#aaa', align: 'left', weight: '600' });
  text('You miss the spear', -400, 36, { size: 54, color: '#fff', align: 'left', weight: '700' });
  ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 'n1', text: 'You said I forgot the spear. It costs one diamond and two sticks.' },
  { cue: 'n2', text: 'He pressed shift. Again.' },
  { cue: 'n3', text: 'Shift-click crafts until the sticks run out. Follow for part three!' },
]);
const SAY = [['s1', ['Just one spear.', 'No shift-click this time!']], ['s2', ['Okay... maybe', 'one more.']], ['s3', ['32 spears?! Why do I', 'keep doing this?!']]];

function draw(t) {
  ctx_t = t;
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#16384a'); bg.addColorStop(1, '#050f16'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = .07; ctx.imageSmoothingEnabled = false;                  // faint spear pattern in the background
  for (let r = 0; r < 9; r++) for (let c = 0; c < 6; c++) ctx.drawImage(IMG.spear, c * 200 + (r % 2) * 100 - 40 + (t * 12) % 200, r * 230 - 60, 120, 120);
  ctx.restore();
  const s = stateAt(t), cur = cursorAt(t);
  let title = 'SHIFT-CRAFT PART 2', col = '#FFD60A';
  if (t >= E.hint) { title = 'DIAMOND SPEAR'; col = '#5cf2e0'; }
  if (t >= E.h_d - .3) { title = 'JUST ONE SPEAR'; col = '#ffffff'; }
  if (t >= E.go) { title = 'SPEARS: ' + s.made; col = '#ffffff'; }
  if (t >= E.flood_end) { title = '32 SPEARS'; col = '#FF3B30'; }
  if (t >= E.sticks) { title = 'NO STICKS LEFT'; col = '#FF3B30'; }
  if (t >= E.left) { title = '32 DIAMONDS SAVED'; col = '#FFD60A'; }
  const k = t < .3 ? .85 + .15 * ease.outBack(prog(t, 0, .3)) : 1, pop = 1 + .12 * (t >= E.go && t < E.flood_end ? 1 - ((t - E.go) * 8) % 1 : 0);
  ctx.save(); ctx.translate(540, 205); ctx.scale(k * pop, k * pop); mcText(title, 0, 0, { k: title.length > 14 ? 8 : 10, color: col, outline: true }); ctx.restore();
  gui(t, s, cur);
  keycap(t);
  const amazed = t >= E.go && t < E.shock, shocked = t >= E.shock && t < C.n3.start, happy = t >= E.h_put && t < C.s2.start;
  const face = amazed ? { eyes: 'wide', mouth: 'o', look: 5 } : shocked ? { eyes: 'wide', mouth: 'big', look: 3 } : t >= C.n3.start ? { eyes: 'flat', mouth: 'frown', look: 0 } : happy ? { eyes: 'happy', mouth: 'big', look: 4 } : { eyes: 'dot', mouth: 'smile', look: 5 };
  const pose = shocked ? { lean: -4, armF: [160, 120], armB: [-160, 120], legF: [4, 0], legB: [-4, 0] } : { lean: 3, armF: [14, 20], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] };
  const J = whiteStick({ x: 120, y: 1690, s: .95, dir: 1, pose, face, faceColor: '#111' });
  pointer(cur, s.carried);
  commentCard(t);
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  drawCaptions(CAPS, t, { y: 1370, size: 64, maxW: 940, hi: '#FFE15A' });
  followButton(t, E.follow, 1485, 'FOLLOW FOR PART 3!');
}
