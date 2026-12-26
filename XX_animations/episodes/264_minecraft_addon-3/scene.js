// Episode 264: add-on part 3, the Santa villager (@erice5649): good = diamond, naughty = coal, plus the Santa hat.
// Stage, desk and camera helpers come from part 1 (../252_minecraft_addon-1/scene.js). The model, the recipe and
// the code lines are the ones in the add-on (addon/src).
let caps3 = null;
function setup3() {
  if (VIL) return;
  IM = CW.images();
  SCREEN = paint16(g => { g.fillStyle = '#141a2c'; g.fillRect(0, 0, 16, 16); const COL = ['#82aaff', '#c3e88d', '#f78c6c', '#c8ccd8']; const r = rng(9); for (let y = 1; y < 15; y += 2) { let x = 1 + (y % 4 ? 1 : 0); for (let i = 0; i < 3 && x < 14; i++) { const w = 2 + Math.floor(r() * 5); g.fillStyle = COL[Math.floor(r() * 4)]; g.fillRect(x, y, Math.min(w, 15 - x), 1); x += w + 1; } } });
  QM = paint16(g => { g.fillStyle = '#f7b52a'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#8a5a10'; [[0, 0, 16, 1], [0, 15, 16, 1], [0, 0, 1, 16], [15, 0, 1, 16], [2, 2, 1, 1], [13, 2, 1, 1], [2, 13, 1, 1], [13, 13, 1, 1]].forEach(a => g.fillRect(...a));
    for (const [c, o] of [['#7a4a08', 1], ['#ffffff', 0]]) { g.fillStyle = c; [[5, 3, 6, 2], [4, 4, 2, 2], [10, 4, 2, 4], [8, 7, 3, 2], [7, 8, 2, 3], [7, 12, 2, 2]].forEach(([x, y, w, h]) => g.fillRect(x + o, y + o, w, h)); } });
  VG.init([...Object.values(IM).filter(i => i && i.width && i.width <= 64 && i.height <= 64), IMG.fir_needles, IMG.fir_log, IMG.fir_snow, IMG.santa_villager, SCREEN, QM, W3.pigAtlas()]);
  VIL = CW.village(IM); ROOM = CW.room(IM);
  caps3 = buildCaptions([['a0', "Erice writes: add little Christmas trees, a Santa villager that gives coal if you're bad and diamonds if you're good, and Santa hats. Okay, challenge accepted!", '#ffffff'], ['code', 'So I coded him. Hurt a villager, and the game remembers it.', '#ffe14d'],
    ['t1a', 'Test one. I was super nice all day...', '#ffffff'], ['t1b', 'Yes! A diamond! It actually works!', '#7CFF6B'], ['t2a', 'Test two. One tiny punch. For science.', '#ffffff'], ['t2b', 'Coal?! On my head? Okay... I deserved that.', '#ff8a7a'],
    ['hat', 'And the hat: three red wool and one snowball.', '#ffffff'], ['look', 'How do I look?', '#ffe14d'], ['vnext', "What should part four add? Comment it, and I'll actually build it!", '#ffe14d']].map(([cue, text, color]) => ({ cue, text, color })));
}
// ------------------------------------------------------------------ the Santa villager (addon/src/RP/models/entity/santa_villager.geo.json)
function santaParts(o = {}) {
  const img = IMG.santa_villager, sw = o.swing ?? 0, arm = o.arm ?? -.75, nod = o.nod ?? 0;
  const c = (ox, oy, oz, w, h, d, u, v, extra) => Object.assign({ x0: -(ox + w), y0: oy, z0: -(oz + d), w, h, d, u, v, img }, extra);
  const head = extra => Object.assign({ swingX: { cy: 24, cz: 0, a: nod } }, extra), arms = { swingX: { cy: 22, cz: 0, a: arm } };
  const leg = (ox, a) => c(ox, 0, -2, 4, 12, 4, 0, 22, { swingX: { cy: 12, cz: 0, a } });
  return [c(-4, 12, -3, 8, 12, 6, 16, 20), c(-4, 6, -3, 8, 18, 6, 0, 38, { inflate: .5 }),
    c(-4, 24, -4, 8, 10, 8, 0, 0, head()), c(-4, 32, -4, 8, 2, 8, 64, 0, head({ inflate: .6 })), c(-3, 34, -3, 6, 3, 6, 96, 0, head()), c(-2, 37, -1, 4, 2, 4, 64, 10, head()), c(-1, 38, 1, 2, 2, 3, 80, 10, head()), c(-1.5, 37, 3.5, 3, 3, 3, 92, 10, head()),
    c(-4, 21, -4.9, 8, 5, 1, 64, 16, head()), c(-3, 23.5, -5.2, 6, 1, 1, 82, 16, head()), c(-2.5, 19, -4.7, 5, 2, 1, 96, 16, head()), c(-1, 23, -6, 2, 4, 2, 24, 0, head()),
    c(-4, 16, -2, 8, 4, 4, 40, 38, arms), c(-8, 16, -2, 4, 8, 4, 44, 22, arms), c(4, 16, -2, 4, 8, 4, 44, 22, arms), leg(-4, sw), leg(0, -sw)];
}
const SANTA = [.66, 3.55];
function drawSanta(x, z, o = {}) {
  VG.draw(VG.parts(santaParts(o), { x, y: 1 + (o.hop || 0), z, yaw: o.yaw ?? -Math.PI * .8, scale: o.sc ?? .9, light: 1.18, tint: [1.02, .96, .96] }));
}
const decor = () => { drawFir(-1.75, 5.3, 1.0, .3); drawFir(1.85, 5.1, 1.15, .9); drawFir(.3, 7.6, 1.05, .6); };
// ------------------------------------------------------------------ the figure (the Santa hat only after crafting it)
function man3(x, z, o) {
  const gy = 1 + (o.lift || 0), p0 = VG.proj(x, gy, z), p1 = VG.proj(x, gy + 1.8, z), s = (p0[1] - p1[1]) / 250;
  XM.shadow(x, z, .34, .3);
  const J = whiteStick({ x: p0[0], y: p0[1] - 5 * s, s, dir: o.dir || 1, faceColor: '#111', pose: o.pose || Motion.idle(o.t || 0), face: faceW(o.face) });
  if (o.hat) XM.hat(J, s, o.dir || 1);
  return { J, s, p0 };
}
const reach = t => P(t, { lean: 13, armF: [80, 8], armB: [-18, 20], legF: [14, -12], legB: [-10, -6] });
const cheerPose = t => P(t, { armF: [142 + Math.sin(t * 10) * 10, 22], armB: [-136 - Math.sin(t * 10) * 10, -22] });
function item(img, x, y, s, rot = 0) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(img, -s / 2, -s / 2, s, s); ctx.restore(); }
function bubble3(x, y, text, k) { if (k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.font = '900 58px sans-serif'; const w = ctx.measureText(text).width + 60; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-20, 40); ctx.lineTo(0, 92); ctx.lineTo(26, 40); ctx.closePath(); ctx.stroke(); ctx.fill(); roundRect(-w / 2, -50, w, 100, 30); ctx.stroke(); ctx.fill(); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 3); ctx.restore(); }
// the comment this part comes from, word wrapped
function card3(u, t0, name, text, y, col) {
  const q = ease.outBack(prog(u, t0, t0 + .3)); if (q <= 0) return;
  ctx.save(); ctx.font = '800 44px sans-serif';
  const lines = ['']; for (const w of text.split(' ')) { const cand = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (ctx.measureText(cand).width > 740) lines.push(w); else lines[lines.length - 1] = cand; }
  const h = 100 + lines.length * 54;
  ctx.translate(540, y - (1 - q) * 700); ctx.rotate(-.012);
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; ctx.fillStyle = '#fff'; roundRect(-470, -h / 2, 940, h, 34); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-392, -h / 2 + 74, 50, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 54px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name[1].toUpperCase(), -392, -h / 2 + 77);
  ctx.textAlign = 'left'; ctx.fillStyle = '#777'; ctx.font = '700 34px sans-serif'; ctx.fillText(name, -318, -h / 2 + 44); ctx.fillStyle = '#111'; ctx.font = '800 44px sans-serif'; lines.forEach((l, i) => ctx.fillText(l, -318, -h / 2 + 100 + i * 54));
  ctx.restore();
}
const said = (t, id) => { const c = C[id].speech; return (t - c[0]) / (c[1] - c[0]); };   // 0..1 while a line is spoken
const talkAny = (t, ...ids) => ids.reduce((m, id) => m || XM.talk(t, id), null);
const testCam = (u, len) => camPath([[0, CAM([.1, 3.1, -1.0], -.085, .0, 52)], [len, CAM([.15, 2.95, -.55], -.085, .0, 51)]], u);
// 1: the hook: the creator reads the comment out loud and acts it out
function hook3(t) {
  const u = t - C.s1.start, f = said(t, 'a0');
  const cam = camPath([[0, CAM([.35, 3.0, -.9], -.07, -.02, 52)], [1.6, CAM([.1, 2.85, -.55], -.078, .0, 51)], [2.8, CAM([-.1, 2.74, -.28], -.07, .0, 51)], [7.3, CAM([-.04, 2.72, -.12], -.068, .0, 51)]], u);
  const m = Motion.travel(u, .35, 2.2, .2), sx = lerp(2.9, SANTA[0], m.p), turn = smooth(prog(u, 2.05, 2.5));
  const good = f > .6 && f < .84, bad = f > .42 && f <= .6;
  village(t, cam, .22, () => {
    [[-1.75, 5.3, 1.0, .3, .5], [1.85, 5.1, 1.15, .9, .8], [.3, 7.6, 1.05, .6, 1.1]].forEach(([x, z, sc, yaw, at]) => { if (u > at) drawFir(x, z, sc * Math.max(.05, ease.outBack(prog(u, at, at + .3))), yaw); });
    drawSanta(sx, SANTA[1], { yaw: lerp(-Math.PI * .58, -Math.PI * .9, turn) + (bad ? Math.sin(t * 16) * .22 : 0), swing: Math.sin(m.p * 17) * .6 * m.amt, arm: -.75 - (f > .28 && f < .42 ? .5 : 0), hop: good ? Math.abs(Math.sin(t * 9)) * .16 : 0, nod: f > .28 && f < .42 ? Math.sin(t * 11) * .22 : 0 });
  });
  XM.shadow(sx, SANTA[1], .46, .26);
  const talkBob = Math.sin(t * 7) * 8;
  let pose = P(t, { armF: [24 + talkBob, 34], armB: [-14, 22] }), face = { eyes: 'happy', mouth: 'smile', look: 0 };
  const up = smooth(prog(f, 0, .06)) * (1 - smooth(prog(f, .24, .29))), right = smooth(prog(f, .27, .31)) * (1 - smooth(prog(f, .40, .44)));
  const shrug = smooth(prog(f, .42, .46)) * (1 - smooth(prog(f, .58, .62))), joy = smooth(prog(f, .61, .65)) * (1 - smooth(prog(f, .80, .84))), fist = smooth(prog(f, .84, .9));
  pose = XM.mix(pose, P(t, { armF: [158 + talkBob, 14], armB: [-20, 30], lean: -3 }), up);
  pose = XM.mix(pose, P(t, { armF: [94 + talkBob * .6, 4], armB: [-22, 26], lean: 6 }), right);
  pose = XM.mix(pose, P(t, { armF: [58, 96], armB: [-58, -96], lean: -8 }), shrug);
  pose = XM.mix(pose, P(t, { armF: [106 + talkBob, 22], armB: [-106 - talkBob, -22] }), joy);
  pose = XM.mix(pose, P(t, { armF: [66, 132], armB: [-30, 40], lean: 6 }), fist);
  if (up > .4) face = { eyes: 'dot', mouth: 'smile', look: 2 };
  if (right > .4) face = { eyes: 'happy', mouth: 'big', look: 9 };
  if (shrug > .4) face = { eyes: 'wide', mouth: 'frown', look: 0 };
  if (fist > .4) face = { eyes: 'happy', mouth: 'big', look: 0 };
  face.mouth = XM.talk(t, 'a0') || face.mouth;
  man3(-.66, 3.45, { t, pose, lift: joy > .5 ? Math.abs(Math.sin(t * 9)) * .1 : (fist > .5 ? Math.sin(prog(f, .84, 1.05) * Math.PI) * .25 : 0), face });
  XM.snow(t, .85);
  card3(u, .1, '@erice5649', 'Do me so add little Christmas trees and a Santa villager that gives coal if you\u2019re bad and gives diamond if you\u2019re good and Santa hats', 310, '#d9483b');
  big(u, 1.1, 'ADD-ON PART 3', 540, 8.5, '#7CFF6B', '#0d3a12');
  if (fist > 0) big(t, C.a0.speech[0] + (C.a0.speech[1] - C.a0.speech[0]) * .86, 'CHALLENGE ACCEPTED!', 640, 6.4, '#ffd23f', '#6a3b00');
}
// 2: the script
const CODE3 = ['// part 3: the Santa villager', 'world.afterEvents.playerInteractWithEntity', '  .subscribe(({ player, target }) => {', '  if (target.typeId !== "xx:santa_villager")', '    return;', '',
  '  // hurt a villager, cat or wolf? naughty!', '  const naughty =', '    player.getDynamicProperty("xx:naughty");', '', '  dimension.spawnItem(new ItemStack(', '    naughty ? "minecraft:coal"', '            : "minecraft:diamond", 1),', '    target.location);', '});'];
const CODE3_LEN = CODE3.join('').length;
function codeWindow3(u, t) {
  const k = ease.outBack(prog(u, 0, .35)), x = 45, y = 175 - (1 - k) * 900, w = 990, h = 830;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18; ctx.fillStyle = '#1b1e2b'; roundRect(x, y, w, h, 30); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#272b3d'; roundRect(x, y, w, 86, 30); ctx.fill(); ctx.fillRect(x, y + 56, w, 30);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 46 + i * 44, y + 43, 14, 0, 7); ctx.fill(); });
  ctx.fillStyle = '#e8eaf2'; ctx.font = '600 32px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('BP / scripts / main.js', x + 200, y + 44);
  ctx.font = '700 28px "DejaVu Sans Mono", "Liberation Mono", monospace';
  let left = Math.floor(CODE3_LEN * prog(u, .2, 3.2)), cur = [x + 96, y + 128];
  CODE3.forEach((line, i) => {
    const yy = y + 128 + i * 47; ctx.fillStyle = '#59607d'; ctx.textAlign = 'right'; ctx.fillText(String(i + 1), x + 66, yy); ctx.textAlign = 'left';
    if (left <= 0) return; const part = line.slice(0, left); left -= line.length; const end = codeLine(part, x + 96, yy); cur = [end, yy];
  });
  if (Math.floor(t * 4) % 2 || u < 3.2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(cur[0] + 3, cur[1] - 18, 14, 36); }
  ctx.restore();
}
function coding3(t) {
  const u = t - C.s2.start;
  const cam = camPath([[0, CAM([2.3, 2.98, -1.75], .018, .0, 50)], [4.4, CAM([2.32, 2.9, -1.3], .016, .0, 49)]], u);
  TL.cues.vfirst = C.code;                          // the desk scene moves the mouth with this cue
  const hatFn = XM.hat; XM.hat = () => {};            // the hat is only crafted later in this video
  const m = deskScene(u, t, cam, u < 3.2); XM.hat = hatFn;
  if (u < 3.2) for (let i = 0; i < 6; i++) { const q = (u * 2.6 + i / 6) % 1, r = rng(i * 13 + Math.floor(u * 2.6 + i / 6)); mcText('{};"[]:'[Math.floor(r() * 7)], m.J.armF[2][0] + (r() - .5) * 180, m.J.armF[2][1] - 40 - q * 190, { k: 4.5, color: ['#82aaff', '#c3e88d', '#f78c6c'][i % 3], outline: true, alpha: (1 - q) * .95 }); }
  codeWindow3(u, t);
  big(u, 2.6, 'GOOD = DIAMOND', 1070, 8.5, '#7fe9ff', '#0b3a5a'); big(u, 3.15, 'BAD = COAL', 1175, 9.5, '#ff6b5a', '#5a0d06');
}
// 3: test 1, good
function good(t) {
  const u = t - C.s3.start, tap = 1.2;
  const cam = testCam(u, 4.4);
  village(t, cam, .3, () => { decor(); drawSanta(SANTA[0], SANTA[1], { nod: Math.sin(prog(u, 1.25, 1.95) * Math.PI * 2) * .28, arm: -.75 - .5 * Math.sin(prog(u, 1.3, 2.0) * Math.PI), hop: Math.sin(prog(u, 1.9, 2.3) * Math.PI) * .12 }); });
  XM.shadow(SANTA[0], SANTA[1], .46, .26);
  const w = walkTo(u, t, [-2.0, 3.5], [-.34, 3.45], 0, .85), got = 2.05, cheer = smooth(prog(u, got, got + .3));
  let pose = u < .95 ? w.pose : P(t, { armF: [20, 20], armB: [-12, 18] });
  pose = XM.mix(pose, reach(t), smooth(prog(u, tap - .3, tap)) * (1 - smooth(prog(u, tap + .15, tap + .45))));
  pose = XM.mix(pose, cheerPose(t), cheer);
  const proud = smooth(prog(said(t, 't1b'), .55, .65));
  pose = XM.mix(pose, P(t, { armF: [96, 4], armB: [-70, 96], lean: -4 }), proud);
  const innocent = u > .85 && u < tap - .3;
  const m = man3(u < .95 ? w.x : -.34, 3.45, { t, pose, lift: cheer > .5 && proud < .5 ? Math.abs(Math.sin((u - got) * 7)) * .15 : 0, face: { eyes: u > tap + .2 || innocent ? 'happy' : 'dot', mouth: talkAny(t, 't1a', 't1b') || (u > got ? 'big' : 'smile'), look: innocent || proud > .5 ? 0 : 8 } });
  if (u > .5 && u < got) { const a = prog(u, .5, .8) * (1 - prog(u, got - .2, got)); ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 16; ctx.shadowColor = '#fff3b0'; ctx.shadowBlur = 24; ctx.beginPath(); ctx.ellipse(m.J.hd[0], m.J.hd[1] - 68 * m.s + Math.sin(t * 5) * 6, 36 * m.s, 11 * m.s, 0, 0, 7); ctx.stroke(); ctx.restore(); }
  const from = VG.proj(SANTA[0] - .35, 2.25, SANTA[1] - .3);
  if (u > 1.5 && u < got) { const k = prog(u, 1.5, got), h = m.J.armF[2]; item(IMG.diamond, lerp(from[0], h[0], k), lerp(from[1], h[1] - 30, k) - Math.sin(k * Math.PI) * 300, 110, k * 7); XM.burst(from[0], from[1], prog(u, 1.5, got), 16, 200, 240, ['#ffffff', '#7fe9ff'], 16); }
  if (u >= got) { const x = m.J.hd[0] + 40, y = m.J.hd[1] - 85 * m.s - 60 + Math.sin(t * 5) * 10; item(IMG.diamond, x, y, 150 * ease.outBack(prog(u, got, got + .3)), Math.sin(t * 3) * .15); sparkles(x, y, t, 7, 9, 130, '#dffcff'); }
  XM.snow(t, .85);
  big(u, .1, 'TEST 1: GOOD', 330, 10, '#ffffff'); big(u, got + .1, 'DIAMOND!', 480, 14, '#7fe9ff', '#0b3a5a');
  XM.tag('one present per Minecraft day', 1565, '#cfe4ff', prog(u, 2.9, 3.2), 4.6);
}
// 4: test 2, naughty
function naughty(t) {
  const u = t - C.s4.start, punch = 2.45, swap = 3.6, tap = 4.55, land = 5.35;
  const cam = testCam(u < swap ? u : u - swap, 4.0);
  const back = ease.out(prog(u, punch, punch + .3)), shake = u > tap + .1 && u < tap + .65 ? Math.sin((u - tap - .1) * 23) * .3 : 0;
  village(t, cam, .3, () => {
    decor();
    if (u < swap) VG.draw(VG.parts(W3.villager(), { x: .62 + .42 * back, y: 1 + Math.sin(prog(u, punch, punch + .35) * Math.PI) * .3, z: 3.55, yaw: -Math.PI * .78, scale: .95, light: 1.18, tint: u > punch && u < punch + .45 ? [2.0, .5, .5] : [1.02, .96, .96] }));
    else drawSanta(SANTA[0], SANTA[1], { yaw: -Math.PI * .8 + shake, arm: -.75 - .5 * Math.sin(prog(u, tap + .25, tap + .75) * Math.PI) });
  });
  XM.shadow(u < swap ? .62 + .42 * back : SANTA[0], 3.55, .46, .26);
  let x, pose, face;
  if (u < swap) {
    const w = walkTo(u, t, [-1.9, 3.45], [-.12, 3.45], 0, .75), hit = smooth(prog(u, punch - .14, punch)) * (1 - smooth(prog(u, punch + .2, punch + .5)));
    x = u < .85 ? w.x : -.12; pose = u < .85 ? w.pose : P(t, { armF: [34 + Math.sin(t * 22) * 6, 104], armB: [24 - Math.sin(t * 22) * 6, 108], lean: 6 });
    pose = XM.mix(pose, P(t, { lean: 17, armF: [96, 2], armB: [-52, 70], legF: [26, -18], legB: [-24, -6] }), hit);
    face = { eyes: u > punch + .3 ? 'happy' : 'flat', mouth: XM.talk(t, 't2a') || (u > punch ? 'big' : 'smile'), look: u > .85 && u < punch - .45 ? 0 : 8 };
  } else {
    const w = walkTo(u, t, [-2.0, 3.45], [-.34, 3.45], swap + .1, swap + .75);
    x = u < swap + .85 ? w.x : -.34; pose = u < swap + .85 ? w.pose : P(t, { armF: [20, 20], armB: [-12, 18] });
    pose = XM.mix(pose, reach(t), smooth(prog(u, tap - .25, tap)) * (1 - smooth(prog(u, tap + .12, tap + .35))));
    if (u > land) pose = XM.mix(pose, P(t, { lean: 14, armF: [12, 6], armB: [-8, 6] }), smooth(prog(u, land, land + .2)));
    const fb = said(t, 't2b'), give = smooth(prog(fb, .5, .6));
    pose = XM.mix(pose, P(t, { lean: -6, armF: [150 + Math.sin(t * 18) * 8, 60], armB: [-40, 40] }), smooth(prog(fb, 0, .08)) * (1 - give));
    pose = XM.mix(pose, P(t, { armF: [56, 96], armB: [-56, -96], lean: -4 }), give);
    face = u > land ? (u < land + .25 ? { eyes: 'x', mouth: 'o' } : { eyes: give > .5 ? 'happy' : (fb > 0 ? 'wide' : 'flat'), mouth: XM.talk(t, 't2b') || (give > .5 ? 'smile' : 'frown'), look: 0 }) : { eyes: 'happy', mouth: 'big', look: 8 };
  }
  const m = man3(x, 3.45, { t, pose, face });
  if (u < swap) { const h = VG.proj(.95, 3.45, 3.55); if (u > punch && u < punch + .5) XM.burst(m.J.armF[2][0] + 30, m.J.armF[2][1], (u - punch) / .5, 14, 170, 180, ['#ffffff', '#ffd23f'], 16); bubble3(h[0] + 10, h[1] - 90, 'HRMM!', ease.outBack(prog(u, punch + .1, punch + .35))); }
  const from = VG.proj(SANTA[0] - .35, 2.25, SANTA[1] - .3), hy = m.J.hd[1] - 46 * m.s - 30;
  if (u > tap + .25 && u < land) { const k = prog(u, tap + .25, land); item(IMG.coal, lerp(from[0], m.J.hd[0], k), lerp(from[1], hy, k) - Math.sin(k * Math.PI) * 380, 130, k * 9); }
  if (u >= land) { const b = Math.abs(Math.sin((u - land) * 9)) * 60 * Math.max(0, 1 - (u - land) * 1.6); item(IMG.coal, m.J.hd[0] + 6, hy - b, 130, .2); if (u < land + .4) XM.burst(m.J.hd[0], hy, (u - land) / .4, 14, 170, 160, ['#777777', '#bbbbbb', '#ffffff'], 17); }
  XM.snow(t, .85);
  if (u < swap) { big(u, .1, 'TEST 2: NAUGHTY', 330, 9, '#ffffff'); big(u, punch + .15, 'NOT NICE!', 480, 13, '#ff6b5a', '#5a0d06'); }
  else { big(u, land + .08, 'COAL!', 480, 16, '#d5d5d5', '#222222'); XM.tag('hurt a villager or a pet = naughty', 1565, '#ffffff', prog(u, land + .4, land + .65), 4.6); }
  const night = smooth(prog(u, swap - .45, swap)) * (1 - smooth(prog(u, swap + .2, swap + .65)));
  if (night > 0) { ctx.save(); ctx.globalAlpha = night; const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#050a24'); g.addColorStop(1, '#161c46'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const r = rng(3); ctx.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { const s = 4 + Math.floor(r() * 3) * 3; ctx.fillRect(r() * W, r() * H * .5, s, s); } ctx.fillStyle = '#f4f1d0'; ctx.fillRect(700, 420 + 160 * prog(u, swap - .45, swap + .6), 130, 130); mcText('THE NEXT DAY...', 540, 960, { k: 9, color: '#ffffff', outline: true }); ctx.restore(); }
}
// 5: the Santa hat
function hat(t) {
  const u = t - C.s5.start, land = 2.3;
  const cam = testCam(u, 4.2);
  village(t, cam, .3, () => { decor(); drawSanta(1.15, 4.3, { yaw: -Math.PI * .86, hop: u > land ? Math.abs(Math.sin((u - land) * 6)) * .14 : 0, nod: u > land ? Math.sin(t * 7) * .12 : 0 }); });
  XM.shadow(1.15, 4.3, .42, .22);
  const cheer = smooth(prog(u, land + .25, land + .55));
  let pose = P(t, { armF: [20, 20], armB: [-12, 18] });
  pose = XM.mix(pose, P(t, { armF: [60, 70], armB: [44, 90], lean: -5 }), smooth(prog(u, 1.3, 1.7)));
  pose = XM.mix(pose, cheerPose(t), cheer);
  const explain = smooth(prog(u, .2, .5)) * (1 - smooth(prog(u, 1.2, 1.5))), show = smooth(prog(t, C.look.speech[0] - .15, C.look.speech[0] + .15));
  pose = XM.mix(pose, P(t, { armF: [152 + Math.sin(t * 7) * 8, 14], armB: [-14, 22], lean: -4 }), explain);
  pose = XM.mix(pose, P(t, { armF: [150, 118], armB: [-62, 100], lean: -7, legF: [22, -8], legB: [-10, -4] }), show);
  const squash = u > land && u < land + .3 ? -Math.sin(prog(u, land, land + .3) * Math.PI) * .1 : 0;
  const m = man3(-.25, 3.4, { t, pose, dir: show > .5 && t > C.look.speech[1] + .1 ? -1 : 1, lift: squash + (cheer > .5 && show < .5 ? Math.abs(Math.sin((u - land) * 7)) * .12 : 0), hat: u >= land, face: { eyes: u > land ? 'happy' : 'wide', mouth: talkAny(t, 'hat', 'look') || (u > land ? 'big' : 'o'), look: 0 } });
  if (show > .5) sparkles(m.J.hd[0] + 20, m.J.hd[1] - 90 * m.s, t, 31, 9, 150, '#fff3b0');
  if (u > 1.5 && u < land) { const k = ease.in(prog(u, 1.5, land)); XM.hat({ hd: [m.J.hd[0], lerp(620, m.J.hd[1], k)] }, m.s, 1); }
  if (u >= land && u < land + .6) XM.burst(m.J.hd[0], m.J.hd[1] - 60 * m.s, (u - land) / .6, 20, 220, 240, ['#ffffff', '#d7262b', '#ffd23f'], 17);
  XM.snow(t, .85);
  const k = ease.outBack(prog(u, .05, .4));
  ctx.save(); ctx.translate(540, 370 - (1 - k) * 800);
  ctx.fillStyle = '#000'; ctx.fillRect(-506, -176, 1012, 352); ctx.fillStyle = '#c6c6c6'; ctx.fillRect(-498, -168, 996, 336); ctx.fillStyle = '#ffffff'; ctx.fillRect(-498, -168, 996, 10); ctx.fillRect(-498, -168, 10, 336); ctx.fillStyle = '#555555'; ctx.fillRect(-498, 158, 996, 10); ctx.fillRect(488, -168, 10, 336);
  mcText('NEW: SANTA HAT', 0, -112, { k: 6, color: '#3f3f3f', shadow: false });
  const slot = (x, img, q) => { ctx.fillStyle = '#373737'; ctx.fillRect(x - 72, -38, 144, 144); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 64, -30, 136, 136); ctx.fillStyle = '#8b8b8b'; ctx.fillRect(x - 64, -30, 128, 128); const s = 108 * ease.outBack(clamp(q)); if (s > 0) { ctx.imageSmoothingEnabled = false; ctx.drawImage(img, x - s / 2, 34 - s / 2, s, s); } };
  [-400, -250, -100].forEach((x, i) => slot(x, IMG.red_wool, prog(u, .3 + i * .2, .55 + i * .2))); slot(50, IMG.snowball, prog(u, .9, 1.15));
  ctx.fillStyle = '#6b6b6b'; ctx.fillRect(152, 18, 66, 32); ctx.beginPath(); ctx.moveTo(218, -6); ctx.lineTo(264, 34); ctx.lineTo(218, 74); ctx.closePath(); ctx.fill();
  slot(378, IMG.santa_hat_icon, prog(u, 1.3, 1.55));
  ctx.restore();
  if (u > 1.35 && u < 2.6) { ctx.save(); ctx.translate(540, 370); sparkles(378, 34, t, 9, 8, 120, '#fff3b0'); ctx.restore(); }
  XM.tag('Santa egg: cookie + emerald + red wool', 1565, '#cfe4ff', prog(u, 2.7, 3.0), 4.2);
}
// 6: part 4?
function outro3(t) {
  const u = t - C.s6.start;
  const cam = camPath([[0, CAM([.15, 2.95, -.55], -.085, .0, 51)], [1.4, CAM([-.1, 3.2, -1.45], -.02, .0, 54)], [5.0, CAM([0, 3.15, -1.2], -.015, .0, 52)]], u);
  const q = ease.outBack(prog(u, .4, .85));
  village(t, cam, .34, () => {
    decor();
    drawSanta(.98, 3.9, { yaw: -Math.PI * .86, arm: -.75 + Math.sin(t * 5) * .12, nod: Math.sin(t * 3) * .1 });
    if (q > 0) VG.draw(VG.parts(cubeParts(QM), { x: .08, y: 3.65 + Math.sin(t * 2.4) * .08, z: 3.3, yaw: .6 + t * 1.3, scale: .62 * q, light: 1.35 }));
  });
  XM.shadow(.98, 3.9, .46, .22);
  if (q > 0) { const p = VG.proj(.08, 3.65, 3.3); sparkles(p[0], p[1], t, 23, 9, 200, '#fff3b0'); }
  const fv = said(t, 'vnext'), point = smooth(prog(fv, .36, .46)), wave = smooth(prog(fv, .66, .76));
  let pose = P(t, { armF: [118 + Math.sin(t * 4) * 5, 22], armB: [-112 - Math.sin(t * 4) * 5, -20] });
  pose = XM.mix(pose, P(t, { armF: [86 + Math.sin(t * 8) * 5, 6], armB: [-8, 18], lean: 6 }), point);
  pose = XM.mix(pose, P(t, { armF: [66, 132], armB: [-30, 40], lean: 6 }), wave);                 // fist: I will build it
  man3(-.66, 3.4, { t, pose, hat: true, face: { eyes: 'happy', mouth: XM.talk(t, 'vnext') || 'big', look: point > .5 && wave < .5 ? 8 : 0 } });
  XM.snow(t, .9);
  big(u, .1, 'PART 4:  ???', 250, 11.5, '#ffffff'); big(u, .6, 'YOU DECIDE!', 385, 11, '#ffd23f', '#6a3b00');
  XM.tag('for Java + Bedrock', 500, '#7CFF6B', prog(u, 1.1, 1.4), 5);
  if (fv > .42 && u < 4.6) { const b = Math.abs(Math.sin(t * 5)) * 36, a = prog(fv, .42, .5); ctx.save(); ctx.globalAlpha = a; ctx.translate(825 + b, 1175); ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#111'; ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(80, -34); ctx.lineTo(80, -78); ctx.lineTo(178, 0); ctx.lineTo(80, 78); ctx.lineTo(80, 34); ctx.lineTo(0, 34); ctx.closePath(); ctx.stroke(); ctx.fill(); mcText('COMMENT', 60, 138, { k: 5, color: '#ffffff', outline: true }); ctx.restore(); }
  if (u > 3.4) followButton(t, C.s6.start + 3.4, 1710, 'FOLLOW FOR PART 4!');
}
function draw(t) {
  setup3();
  if (t < C.s2.start) hook3(t); else if (t < C.s3.start) coding3(t); else if (t < C.s4.start) good(t); else if (t < C.s5.start) naughty(t); else if (t < C.s6.start) hat(t); else outro3(t);
  const inside = t >= C.s2.start && t < C.s3.start;
  bloom(inside ? .1 : .15);
  vignette(inside ? .42 : .34);
  for (const c of [C.s2.start, C.s3.start, C.s4.start, C.s5.start, C.s6.start]) XM.flash(t, c, .12);
  drawCaptions(caps3, t, { y: t >= C.s6.start ? 1525 : 1700, size: 76, maxW: 900 });
  XM.mark();
}
