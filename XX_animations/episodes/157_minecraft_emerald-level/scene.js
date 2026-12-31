// Episode 157 - "Emerald: only in mountains, the higher the more" (series YOU DECIDE: payoff of the COMMENT VOTE on 145, option EMERALD). Side view of a cliff: plain (Y 90) and a mountain up to Y 320;
// the stickman climbs a ladder on the cliff face, mining emerald ore (iron pickaxe needed); emerald frequency grows with height. Pure function of t.
const E = TL.events, C = TL.cues;
const BP = 52, FEETY = 1010, XC = 560, BY = 90, TOPC = 320, YMAX = 300;           // pixels per block, screen y of his feet, cliff face x, plain level, mountain top, summit he reaches
const freq = y => y < BY ? 0 : Math.min(1, (y - BY) / (TOPC - 1 - BY));            // grows linearly with height
const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const yFeet = t => t < E.climb0 ? BY : (t < E.climb1 ? lerp(BY, YMAX, prog(t, E.climb0, E.climb1)) : YMAX);
const speed = t => Math.abs(yFeet(t + .04) - yFeet(t - .04)) / .08;
const ORE_Y = [150, 215, 285], oreT = k => E.climb0 + (ORE_Y[k] - .5 - BY) / (YMAX - BY) * (E.climb1 - E.climb0);
const mined = (t, y) => ORE_Y.some((oy, k) => oy === y && t >= oreT(k));
const emeralds = t => ORE_Y.filter((_, k) => t >= oreT(k)).length;
const CAPS = buildCaptions([{ cue: 'q1', text: 'You voted for emerald! It only generates in mountains.' }, { cue: 'q2', text: 'The higher you climb, the more you find. Bring an iron pickaxe!' }, { cue: 'q3', text: 'You decide what comes next. Follow, and keep voting!' }]);
function cell(t, x, y, B, sx, sy) {
  if (x < 0) {                                                                      // plain
    if (y >= BY) return;
    if (y === BY - 1) { ctx.drawImage(grassT(), sx, sy, B + 1, B + 1); return; }
    ctx.drawImage(tex(y >= BY - 4 ? 'dirt' : 'stone', 52), sx, sy, B + 1, B + 1); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(sx, sy, B + 1, 2); return;
  }
  if (y >= TOPC) return;                                                            // mountain
  if (y === TOPC - 1) { ctx.drawImage(tex('snow', B), sx, sy, B + 1, B + 1); return; }
  if (x === 0 && ORE_Y.includes(y) && mined(t, y)) { ctx.fillStyle = '#08080c'; ctx.fillRect(sx, sy, B + 1, B + 1); return; }
  const h = hash(x + 3, y + 9), base = h < .12 ? 'andesite' : (h < .2 ? 'tuff' : 'stone');
  ctx.drawImage(tex(base, 52), sx, sy, B + 1, B + 1);
  if ((x === 0 && ORE_Y.includes(y)) || (y >= BY && hash(x + 7, y + 3) < .015 + freq(y) * .11)) ctx.drawImage(tex('emerald', 52), sx, sy, B + 1, B + 1);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(sx, sy, B + 1, 2);
}
let _tg = null; const grassT = () => _tg || (_tg = tint(IMG.grass, '#79c05a'));
function ladder(yTop, sY, sXp) {                                                    // ladder in the air column next to the cliff face
  const x = sXp(-1), top = Math.max(0, sY(yTop)), bot = Math.min(H, sY(BY)); if (bot <= top) return;
  ctx.fillStyle = '#7a5a2e'; ctx.fillRect(x + 8, top, 8, bot - top); ctx.fillRect(x + BP - 16, top, 8, bot - top);
  ctx.fillStyle = '#9a7840'; for (let y = Math.ceil(yTop); y >= BY; y--) { const yy = sY(y) - BP / 2; if (yy < top || yy > bot) continue; ctx.fillRect(x + 8, yy - 4, BP - 16, 8); }
}
function labelBox(t, t0, t1, l1, l2, col) {
  const a = ixShow(t, t0, .3) * (1 - prog(t, t1, t1 + .3)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(40, 268, 440, 140); ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.strokeRect(40, 268, 440, 140);
  mcText(l1, 260, 312, { k: 5.4, color: col, outline: true }); mcText(l2, 260, 366, { k: l2.length > 10 ? 3.8 : 4.4, color: col, outline: true }); ctx.restore();
}
function cta(t) {
  if (t < E.card) return;
  const y0 = 250, slide = (1 - ease.out(prog(t, E.card, E.card + .35))) * 800;
  ctx.save(); ctx.translate(0, slide); ixPanel(60, y0, 960, 540);
  ixBell(260, y0 + 190, 190, Math.sin((t - E.card) * 7) * .25 * Math.exp(-(t - E.card) * .5));
  mcText('FOLLOW', 690, y0 + 130, { k: 11.5, color: IX.gold, outline: true });
  mcText('FOR THE NEXT ONE', 690, y0 + 235, { k: 5.6, color: IX.white, outline: true });
  ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(110, y0 + 330); ctx.lineTo(970, y0 + 330); ctx.stroke();
  ixBubble(200, y0 + 430, 90); mcText('KEEP VOTING', 640, y0 + 432, { k: 8, color: IX.white, outline: true });
  ctx.restore();
}
function draw(t) {
  ctx.fillStyle = '#0b0c14'; ctx.fillRect(0, 0, W, H);
  const yc = yFeet(t), sY = y => FEETY - (y - yc) * BP, sXp = x => XC + x * BP;
  ctx.imageSmoothingEnabled = false;
  const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#4f93dc'); sky.addColorStop(1, '#bfe0fb'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const y0 = Math.floor(yc - (H - FEETY) / BP) - 1, y1 = Math.ceil(yc + FEETY / BP) + 1;
  for (let y = Math.max(y0, 0); y <= Math.min(y1, TOPC); y++) for (let x = -11; x <= 10; x++) cell(t, x, y, BP, sXp(x), sY(y + 1));
  ladder(Math.min(yc + 3, YMAX + 3), sY, sXp);
  // frequency bars on the left (grow with height), only above the plain
  const ba = ease.out(prog(t, E.freq0, E.freq0 + .3));
  if (ba > 0) {
    ctx.save(); ctx.globalAlpha = ba * .9;
    for (let y = TOPC - 1; y >= BY; y--) { const f = freq(y), yy = sY(y + 1); if (yy < -50 || yy > H + 50) continue; ctx.fillStyle = '#3fe07d'; ctx.fillRect(30, yy, 40 + 200 * f, BP - 6); }
    ctx.restore();
  }
  for (let y = 320; y >= 0; y -= 32) { if (y < 64) continue; const yy = sY(y + .5); if (yy < -40 || yy > H + 40) continue; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(sXp(0) + 4, yy - 3, 20, 6); mcText(String(y), sXp(0) + 34, yy, { k: 3.6, align: 'left', color: '#ffffff', outline: true }); }
  labelBox(t, E.mount, E.freq0 - .05, 'MOUNTAINS', 'ONLY!', '#ffffff');
  labelBox(t, E.freq0, 99, 'EMERALD', 'MORE WITH HEIGHT', '#3fe07d');
  // stickman: stands on the plain, climbs the ladder, hits the cliff face where ore waits
  const climbing = t >= E.climb0 && t < E.climb1, sw = Math.sin(t * 16), near = ORE_Y.some((_, k) => Math.abs(t - oreT(k)) < .22);
  const pose = near ? { lean: 2, armF: [lerp(70, 105, Math.abs(sw)), 20], armB: [160, 8], legF: [8, 4], legB: [-6, 4] } : (climbing ? { lean: 0, armF: [150 + 20 * sw, 8], armB: [150 - 20 * sw, 8], legF: [lerp(10, 30, (sw + 1) / 2), 0], legB: [lerp(10, 30, (1 - sw) / 2), 0] } : { lean: 1, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] });
  whiteStick({ x: sXp(-1) + BP / 2, y: sY(yc), s: BP * 2 / 222, dir: 1, pose, face: { eyes: 'dot', mouth: 'smile', look: 1 }, faceColor: '#111' });
  for (let k = 0; k < 3; k++) { const tk = oreT(k); if (t >= tk && t < tk + .6) blast(sXp(.5), sY(ORE_Y[k] + .5), tk, t, [tex('gem', 36), tex('emerald', 30)], 5 + k); }
  const sp = clamp(speed(t) / 60); if (sp > 0) { const r = rng(4); ctx.save(); for (let i = 0; i < 18; i++) { const x = r() * 480, len = 160 + r() * 260, y = ((r() * 2400 - t * 2600 * (.5 + r())) % 2400 + 2400) % 2400 - 200; ctx.fillStyle = 'rgba(255,255,255,' + .4 * sp + ')'; ctx.fillRect(x, y, 6, len); } ctx.restore(); }
  if (t >= E.climb1 && t < E.climb1 + 1.2) sparkles(sXp(-.5), sY(yc) - BP * 2, t, 3, 8, 90, '#ffffff');
  mcText('Y: ' + Math.round(yc), 60, 130, { k: 7, align: 'left', color: '#ffffff', outline: true });
  { const n = emeralds(t); ctx.drawImage(tex('gem', 56), 760, 104, 56, 56); mcText('x ' + n, 830, 132, { k: 7, align: 'left', color: '#3fe07d', outline: true }); }
  if (t >= E.pick && t < E.card) { const a = ease.outBack(prog(t, E.pick, E.pick + .3)) * (1 - prog(t, E.card - .4, E.card - .1)); ctx.save(); ctx.translate(840, 560); ctx.scale(a, a); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(0, 0, 130, 0, 7); ctx.fill(); ctx.strokeStyle = '#c8c8c8'; ctx.lineWidth = 8; ctx.stroke(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('ipick', 170), -85, -85, 170, 170); ctx.restore(); }
  cta(t);
  drawCaptions(CAPS, t, { y: 1720, size: 64, maxW: 940, hi: '#FFE15A' });
  ixTag(t);
  ixPayoff(t, E.pay0, E.pay1, { kind: 'vote', line1: 'YOU VOTED', value: 'EMERALD', sub: 'MOST COMMENTS WON', y: 250 });
}
