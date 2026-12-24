// Long film 2, 0-8.35: the hero films himself (face filling the lens with scan lines, fast zoom out, REC frame, a red "70", mobs crowding in
// behind him that turn red and vanish), hard cut to a steep view of the room with a carpet of drops and a giant white "200".
// Numbers are pixels of a 1600 x 900 picture; t = film time.
import { THREE, Mob, Cubes, img, draw, curve, seg, mix, hash, noise, clamp, setMat } from '../index.js';
import { smoke } from './f1_night.js';
import { gentleman } from '../parts/people.js';
import { homography, quad, tiles } from '../parts/film2.js';

const V = 16.79, CUT = 5.2;
// the head: [time, middle, chin, width, tilt, pitch, turn]
const HEAD = [0, 805, 652, 955, 0, 0, 0, .77, 805, 652, 955, 0, 0, 0, .83, 808, 545, 445, 0, 0, 0, .9, 808, 527, 362, 0, 0, 0, .97, 795, 528, 342, 0, 0, 0, 1.07, 797, 522, 318, 0, 0, 0, 1.33, 797, 518, 312, 1, 0, 0, 1.6, 797, 515, 318, -2, 0, 0, 1.73, 786, 500, 300, 0, -6, 0, 1.87, 800, 505, 310, 0, 0, 0, 2.13, 797, 525, 315, 2, 4, 0, 2.67, 795, 520, 315, -3, 0, 0, 2.93, 805, 515, 312, 3, 0, 0, 3.45, 801, 518, 321, 0, 0, 0, 3.6, 800, 520, 320, 0, 0, 0, 3.73, 800, 505, 300, 26, 8, -16, 4.0, 815, 530, 300, 4, 30, 0, 4.27, 800, 530, 300, -4, 28, 0, 4.36, 797, 515, 318, 0, 0, 0, 4.73, 797, 515, 318, 2, 0, 0, 4.87, 775, 505, 312, 6, 4, 42, 5.07, 750, 488, 300, 0, 8, 88, 5.2, 700, 530, 300, -4, 14, 62];
// gloves (the lower arms point at the lens): [time, left x, left y, size, roll, right x, right y, size, roll]; roll in degrees, + = anticlockwise
const HANDS = [0, 330, 1300, 260, 0, 1270, 1300, 260, 0, .77, 330, 1250, 260, 0, 1270, 1250, 260, 0, .83, 430, 860, 265, 0, 1185, 860, 265, 0, .93, 418, 790, 250, 0, 1197, 785, 255, 0, 1.13, 455, 728, 225, -10, 1178, 580, 210, 24, 1.33, 428, 578, 215, -20, 1180, 680, 225, 14, 1.53, 442, 508, 215, 10, 1163, 668, 200, 6, 1.73, 488, 408, 190, 4, 1108, 402, 190, -4, 1.93, 440, 565, 225, -22, 1190, 535, 210, 24, 2.13, 325, 698, 210, -22, 1270, 710, 205, 22, 2.33, 262, 710, 180, -8, 1345, 700, 160, 2, 2.53, 250, 700, 180, -8, 1345, 700, 160, 2, 2.73, 362, 635, 215, -28, 1338, 722, 175, -8, 2.93, 380, 650, 215, -30, 1225, 625, 215, 28, 3.13, 338, 590, 210, -34, 1268, 580, 210, 32, 3.33, 362, 688, 220, -20, 1238, 678, 210, 18, 3.53, 428, 752, 200, -9, 1190, 752, 205, 6, 3.73, 556, 448, 185, 2, 1076, 458, 185, -2, 4.13, 570, 452, 185, 2, 1080, 462, 185, -2, 4.33, 432, 578, 220, -22, 1188, 600, 215, 24, 4.53, 420, 655, 220, -22, 1193, 655, 210, 20, 4.73, 492, 650, 205, -5, 1200, 645, 205, 12, 4.93, 290, 718, 140, 0, 1140, 712, 220, -28, 5.07, 520, 742, 240, 32, 900, 1100, 150, -20, 5.2, 300, 730, 200, 20, 900, 760, 150, -20];
const pick = (tab, n, t) => Array.from({ length: n - 1 }, (_, i) => curve(t, tab.flatMap((v, j) => j % n === 0 ? [v, tab[j + i + 1]] : [])));
// mobs behind him: [model, picture, x, y of the feet, height on screen, comes at, depth, turns red at, gone at, turn, lean]
const ZV = ['geometry.zombie.villager.v1.8', 'entity/zombie_villager/zombie_villager'], WB = ['geometry.witherBoss', 'entity/wither_boss/wither'], DR = ['geometry.zombie.drowned.v1.16', 'entity/zombie/drowned'], ZP = ['geometry.pigzombie.v1.8', 'entity/pig/pigzombie'], PH = ['geometry.phantom', 'entity/phantom'], PIG = ['geometry.pig.v1.8', 'entity/pig/pig'], SH = ['geometry.shulker.v1.8', 'entity/shulker/shulker_purple'], SK = ['geometry.skeleton.v1.8', 'entity/skeleton/skeleton'], EN = ['geometry.enderman.v1.8', 'entity/enderman/enderman'];
const CROWD = [[...ZV, 105, 800, 560, 1.82, -7, 4.3, 4.6], [...WB, 405, 835, 440, 1.95, -10, 3.87, 4.14], [...DR, 285, 890, 390, 2.6, -6, 4.35, 4.6], [...ZP, 180, 752, 390, 2.5, -4, 4.45, 4.72, .5, -1.38], [...PH, 1215, 392, 58, 2.67, -8, 4.02, 4.3], [...ZV, 1440, 830, 430, 2.45, -9, 4.4, 4.68], [...PIG, 1530, 725, 150, 2.9, -7, 4.3, 4.55, -.5, 0], [...SK, 1600, 790, 420, 3.2, -5, 4.2, 4.72, 0, 1.48], [...SK, 1560, 715, 380, 3.25, -5.4, 4.25, 4.75, 0, 1.52], [...SH, 1405, 640, 130, 3.22, -6, 4.2, 4.68, .4, 0], [...EN, 800, 800, 690, 3.28, -12, 3.6, 3.75]];
const LOOT = 'rotten_flesh bone string gunpowder feather ender_pearl arrow iron_ingot spider_eye beef_raw porkchop_raw chicken_raw slimeball emerald leather egg gold_ingot mutton_raw rabbit_hide fish_raw blaze_rod'.split(' ');

export default {
  title: 'L2 Selfie mit 70 und 200', group: 'Film 2', w: 1920, h: 1080, fps: 30, dur: 8.35, gap: .5, samples: 14, shutter: .45, clear: true, sans: [800], text: { a: '70', b: '200' },
  geo: ['entity/zombie_villager', 'entity/wither_boss', 'entity/drowned', 'entity/zombie_pigman', 'entity/phantom', 'entity/pig', 'entity/shulker', 'entity/skeleton', 'entity/enderman'],
  img: [...LOOT.map(n => 'items/' + n), 'blocks/planks_spruce', 'blocks/planks_oak', 'blocks/planks_big_oak', 'blocks/bookshelf', 'blocks/log_big_oak', 'blocks/azalea_leaves_flowers', 'blocks/lantern', 'blocks/chain1', 'blocks/jukebox_top', 'blocks/noteblock', ...new Set([ZV, WB, DR, ZP, PH, PIG, SH, SK, EN].map(m => m[1]))],
  sound: [{ t: 0, syn: 'shine', vol: .3 }, { t: .78, syn: 'whoosh', dur: .3, vol: .8 }, { t: .93, id: 'random.click', vol: .6 }, { t: 1.0, id: 'random.click', vol: .5, pitch: 1.3 }, { t: 1.8, syn: 'boom', vol: .8 }, { t: 1.8, syn: 'hit', vol: .8 }, ...[2.0, 2.2, 2.4, 2.67, 2.9, 3.1, 3.33, 3.6].map((t, i) => ({ t, id: 'random.pop', vol: .45, pitch: .8 + i * .07 })), { t: 2.1, id: 'mob.zombie.say', vol: .35 }, { t: 2.5, id: 'mob.skeleton.say', vol: .3 }, { t: 3.87, id: 'game.player.hurt', vol: .4, pitch: .8 }, { t: 4.13, id: 'game.player.hurt', vol: .4, pitch: .9 }, { t: 4.25, id: 'random.pop', vol: .6, pitch: .6 }, { t: 4.5, id: 'random.pop', vol: .6, pitch: .7 }, { t: 5.2, syn: 'whoosh', dur: .2, vol: .6 }, { t: 5.3, id: 'random.pop', vol: .4 }, { t: 6.45, syn: 'whoosh', dur: .15, vol: .5 }, { t: 6.53, syn: 'boom', vol: 1 }, { t: 6.55, id: 'random.click', vol: .7, pitch: .7 }],
  async make({ stage: st, scene, cam }) {
    const G = gentleman(), J = G.joint; scene.add(G);
    const mobs = CROWD.map(c => { const m = new Mob(c[0], c[1].replace('entity/', ''), { tint: c[0] === EN[0] ? [.5, .5, .5] : c[0] === ZV[0] ? [.42, .25, .22] : c[0] === ZP[0] ? [.7, .52, .58] : c[0] === PH[0] ? [.5, .5, .75] : c[0] === WB[0] ? [.72, .68, .8] : [.48, .43, .52] }), g = new THREE.Group(); g.add(m); g.m = m; scene.add(g); const box = new THREE.Box3().setFromObject(m); g.tall = box.max.y - box.min.y; g.low = box.min.y; return g; });
    const unit = [0, 0, 100, 100], face = (x, pic, q, nu, nv, shade) => { const H = homography(unit, q); tiles(x, H, img(pic), 0, 0, 100, 100, nu, nv); if (shade) quad(x, H, 0, 0, 100, 100, shade); };
    const poly = (x, c, pts) => { x.fillStyle = c; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.fill(); };
    const glow = (x, X, Y, r, c) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, c); g.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.fillRect(X - r, Y - r, 2 * r, 2 * r); };
    // the wooden room of the selfie (with 100 px of margin)
    const cabin = draw(1800, 1100, x => {
      x.translate(100, 100); poly(x, '#160a07', [[-100, -100], [1700, -100], [1700, 1000], [-100, 1000]]);
      const lines = (a, b, c, d, n, col, w = 3) => { x.strokeStyle = col; x.lineWidth = w; for (let i = 0; i <= n; i++) { const k = i / n; x.beginPath(); x.moveTo(mix(a[0], b[0], k), mix(a[1], b[1], k)); x.lineTo(mix(c[0], d[0], k), mix(c[1], d[1], k)); x.stroke(); } };
      face(x, 'blocks/planks_spruce', [-100, -100, 1700, -100, 880, 250, 520, 190], 14, 9, 'rgba(30,4,2,.34)');
      lines([60, -100], [1640, -100], [560, 195], [885, 252], 9, 'rgba(255,150,80,.2)'); lines([60, -92], [1640, -92], [560, 201], [885, 258], 9, 'rgba(8,0,0,.55)', 6);
      face(x, 'blocks/planks_spruce', [-100, -100, 520, 190, 520, 690, -100, 900], 7, 10, 'rgba(30,4,2,.4)');
      lines([-100, -100], [-100, 900], [520, 190], [520, 690], 8, 'rgba(255,140,80,.14)');
      face(x, 'blocks/planks_big_oak', [640, 240, 1700, -100, 1700, 820, 640, 640], 13, 11, 'rgba(36,4,2,.12)');
      lines([640, 240], [640, 640], [1700, -100], [1700, 820], 11, 'rgba(255,140,80,.13)'); lines([640, 246], [640, 646], [1700, -91], [1700, 829], 11, 'rgba(6,0,0,.5)', 5);
      poly(x, '#0b0403', [[588, 140], [880, -30], [945, -20], [598, 178]]); lines([590, 140], [598, 178], [885, -30], [940, -20], 1, 'rgba(200,110,60,.35)', 4);
      poly(x, 'rgba(10,2,0,.55)', [[880, -30], [945, -20], [890, 250], [862, 250]]);
      face(x, 'blocks/log_big_oak', [497, 108, 597, 126, 597, 660, 497, 690], 2, 9, 'rgba(60,14,0,.08)'); lines([501, 110], [594, 126], [501, 690], [594, 660], 1, 'rgba(255,170,90,.28)', 5); poly(x, 'rgba(8,0,0,.5)', [[592, 126], [616, 130], [616, 655], [592, 660]]);
      face(x, 'blocks/bookshelf', [596, 205, 662, 218, 662, 560, 596, 575], 1, 6, 'rgba(20,4,2,.2)'); poly(x, 'rgba(8,0,0,.45)', [[650, 215], [690, 225], [690, 560], [650, 562]]);
      // the dark passage: an irregular black opening
      poly(x, '#050202', [[62, 830], [62, 548], [126, 548], [126, 440], [96, 440], [96, 350], [150, 350], [150, 262], [196, 262], [196, 212], [262, 212], [262, 186], [330, 186], [330, 240], [384, 240], [384, 286], [430, 286], [430, 380], [458, 380], [458, 486], [430, 486], [430, 610], [502, 640], [502, 830]]);
      x.imageSmoothingEnabled = false; const leaf = img('blocks/azalea_leaves_flowers');
      x.fillStyle = '#1a2a10'; x.fillRect(1520, 530, 24, 120);
      for (const [a, b] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2], [1, 3], [2, 3], [-.4, .6], [1.7, 4]]) x.drawImage(leaf, 1415 + a * 62, 228 + b * 66, 72, 76);
      poly(x, 'rgba(20,4,8,.46)', [[1385, 228], [1620, 228], [1620, 570], [1385, 570]]);
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 3 ? 'rgba(190,90,150,.75)' : 'rgba(140,110,190,.7)'; const a = 1420 + hash(i, 71) * 175, b = 250 + hash(i, 72) * 270, k = 12 + hash(i, 73) * 9; x.fillRect(a, b, k, k); x.fillStyle = 'rgba(30,8,20,.8)'; x.fillRect(a + k * .35, b + k * .35, k * .3, k * .3); }
      for (let k = 0; k < 3; k++) { const X = 1270 + k * 85, Y = 758 - k * 56; face(x, 'blocks/planks_big_oak', [X, Y, 1700, Y, 1700, Y + 56, X, Y + 56], 5, 1, `rgba(90,6,14,${.42 + k * .1})`); lines([X, Y], [X, Y + 3], [1700, Y], [1700, Y + 3], 1, 'rgba(230,110,80,.3)'); }
      x.drawImage(img('blocks/chain1'), 0, 0, 16, 16, 12, 40, 90, 170); x.drawImage(img('blocks/chain1'), 0, 0, 16, 16, 12, 210, 90, 170); poly(x, 'rgba(10,4,12,.45)', [[12, 40], [102, 40], [102, 380], [12, 380]]);
      glow(x, 30, 455, 190, 'rgba(255,140,40,.45)'); x.drawImage(img('blocks/lantern'), 0, 2, 6, 9, -4, 398, 74, 110);
      poly(x, '#0f4750', [[205, 738], [420, 736], [440, 822], [200, 806]]); poly(x, '#2b8e98', [[205, 738], [420, 736], [424, 758], [205, 760]]);
      face(x, 'blocks/planks_big_oak', [-100, 745, 540, 850, 540, 1000, -100, 1000], 7, 3, 'rgba(14,3,2,.55)'); face(x, 'blocks/planks_big_oak', [540, 850, 1700, 772, 1700, 1000, 540, 1000], 12, 3, 'rgba(14,3,2,.5)');
      lines([-100, 745], [-100, 748], [540, 850], [540, 853], 1, 'rgba(210,110,60,.3)'); lines([540, 850], [540, 853], [1700, 772], [1700, 775], 1, 'rgba(210,110,60,.3)');
      for (let i = 0; i < 60; i++) poly(x, i % 3 ? '#4a100e' : '#701a14', [[520 + hash(i, 3) * 130, 820 + hash(i, 4) * 40], [540 + hash(i, 3) * 130, 812 + hash(i, 4) * 40], [534 + hash(i, 3) * 130, 836 + hash(i, 4) * 40]]);
      poly(x, 'rgba(16,10,16,.16)', [[-100, -100], [1700, -100], [1700, 1000], [-100, 1000]]);
      const shadeR = x.createLinearGradient(640, 0, 1250, 0); shadeR.addColorStop(0, 'rgba(14,8,14,.1)'); shadeR.addColorStop(.3, 'rgba(14,8,14,.42)'); shadeR.addColorStop(1, 'rgba(14,8,14,.3)'); poly(x, shadeR, [[640, 240], [1700, -100], [1700, 850], [640, 660]]);
      glow(x, 1000, 150, 800, 'rgba(255,110,50,.07)'); const g = x.createRadialGradient(800, 380, 260, 800, 450, 1000); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,0,4,.62)'); x.fillStyle = g; x.fillRect(-100, -100, 1800, 1100);
    });
    // the room from above and the carpet of drops
    const sprite = (x, n, X, Y, s, a, flat = .72) => { const p = img('items/' + n); x.save(); x.translate(X, Y); x.scale(1, flat); x.rotate(a); x.imageSmoothingEnabled = false; x.drawImage(p, -s / 2, -s / 2, s, s); x.restore(); };
    const CARPET = [[445, 418], [700, 425], [905, 435], [1010, 485], [1245, 565], [1320, 720], [1300, 960], [230, 960], [120, 800], [40, 700], [190, 560], [360, 520]], inside = (X, Y) => { let k = false; for (let i = 0, j = CARPET.length - 1; i < CARPET.length; j = i++) { const [a, b] = CARPET[i], [c, d] = CARPET[j]; if (b > Y !== d > Y && X < a + (c - a) * (Y - b) / (d - b)) k = !k; } return k; };
    const HOT = []; for (let i = 0; HOT.length < 46; i++) { const X = 120 + hash(i, 21) * 1150, Y = 470 + hash(i, 22) * 420; if (inside(X, Y)) HOT.push([LOOT[hash(i, 23) * LOOT.length | 0], X, Y, 50 + (Y - 450) * .09, hash(i, 24) * 6.3]); }
    const hall = draw(1800, 1100, x => {
      const lines = (a, b, c, d, n, col, w = 3) => { x.strokeStyle = col; x.lineWidth = w; for (let i = 0; i <= n; i++) { const k = i / n; x.beginPath(); x.moveTo(mix(a[0], b[0], k), mix(a[1], b[1], k)); x.lineTo(mix(c[0], d[0], k), mix(c[1], d[1], k)); x.stroke(); } };
      const wall = (pic, q, nu, nv, sh) => { face(x, pic, q, nu, nv, sh); lines([q[0], q[1]], [q[6], q[7]], [q[2], q[3]], [q[4], q[5]], nv, 'rgba(14,2,0,.6)', 5); lines([q[0], q[1] + 6], [q[6], q[7] + 6], [q[2], q[3] + 6], [q[4], q[5] + 6], nv, 'rgba(255,140,90,.2)'); };
      x.translate(100, 100); face(x, 'blocks/planks_big_oak', [-100, -100, 1700, -100, 1700, 1000, -100, 1000], 17, 15, 'rgba(110,40,8,.12)'); lines([-100, 320], [-100, 1000], [1700, 320], [1700, 1000], 9, 'rgba(10,2,0,.45)', 4);
      wall('blocks/planks_spruce', [-100, -100, 415, -100, 415, 320, -100, 700], 7, 11, 'rgba(60,6,4,.45)');
      wall('blocks/planks_spruce', [415, -100, 1120, -100, 1100, 330, 415, 260], 11, 8, 'rgba(70,8,0,.22)'); wall('blocks/planks_spruce', [1340, -100, 1700, -100, 1700, 360, 1320, 340], 6, 8, 'rgba(60,8,4,.3)');
      wall('blocks/planks_spruce', [1500, 240, 1700, 100, 1700, 1000, 1440, 620], 4, 12, 'rgba(40,4,4,.35)');
      poly(x, 'rgba(8,0,0,.55)', [[398, -100], [440, -100], [440, 280], [398, 330]]);
      poly(x, '#8d8890', [[1190, -100], [1350, -100], [1315, 265], [1122, 245]]); x.strokeStyle = '#86604c'; x.lineWidth = 7; for (const s of [[1160, 120, 1335, 135], [1262, -60, 1215, 255]]) { x.beginPath(); x.moveTo(s[0], s[1]); x.lineTo(s[2], s[3]); x.stroke(); }
      face(x, 'blocks/log_big_oak', [1095, -100, 1160, -100, 1125, 340, 1062, 330], 1, 8, 'rgba(20,4,2,.15)');
      poly(x, '#0b0506', [[495, 66], [695, 92], [695, 152], [495, 122]]); poly(x, '#0b0506', [[552, 135], [662, 148], [662, 222], [552, 208]]);
      // bench along the back wall and the dark chest on the left
      poly(x, 'rgba(8,0,0,.5)', [[420, 300], [950, 400], [950, 440], [420, 340]]);
      face(x, 'blocks/planks_big_oak', [430, 196, 930, 262, 945, 340, 420, 262], 16, 1, 'rgba(8,3,2,.05)'); lines([430, 196], [930, 262], [420, 262], [945, 340], 14, 'rgba(8,0,0,.65)', 4); face(x, 'blocks/planks_big_oak', [420, 262, 945, 340, 935, 375, 420, 297], 10, 1, 'rgba(8,3,2,.55)');
      for (const [a, b] of [[840, 320], [420, 262]]) face(x, 'blocks/planks_big_oak', [a, b, a + 95, b + 14, a + 95, b + 112, a, b + 96], 2, 2, 'rgba(8,3,2,.35)');
      face(x, 'blocks/planks_big_oak', [210, 335, 345, 290, 420, 415, 265, 465], 2, 2, 'rgba(8,3,2,.35)'); face(x, 'blocks/planks_big_oak', [265, 465, 420, 415, 420, 490, 275, 545], 2, 1, 'rgba(8,3,2,.65)'); face(x, 'blocks/planks_big_oak', [210, 335, 265, 465, 275, 545, 215, 410], 1, 1, 'rgba(8,3,2,.55)');
      // the work tables
      poly(x, 'rgba(8,0,0,.5)', [[990, 470], [1370, 515], [1390, 545], [1010, 500]]);
      face(x, 'blocks/planks_big_oak', [1022, 290, 1375, 335, 1360, 385, 1000, 340], 6, 1, ''); face(x, 'blocks/jukebox_top', [1045, 296, 1180, 313, 1165, 376, 1028, 356], 1, 1, 'rgba(40,8,8,.15)'); face(x, 'blocks/noteblock', [1192, 318, 1325, 335, 1315, 396, 1178, 378], 1, 1, 'rgba(40,10,8,.15)');
      lines([1045, 296], [1180, 313], [1028, 356], [1165, 376], 1, 'rgba(10,0,0,.8)', 6); lines([1192, 318], [1325, 335], [1178, 378], [1315, 396], 1, 'rgba(10,0,0,.8)', 6);
      face(x, 'blocks/planks_big_oak', [1000, 340, 1360, 385, 1350, 500, 995, 455], 6, 2, 'rgba(20,4,2,.2)'); lines([1000, 396], [996, 455], [1356, 442], [1350, 500], 1, 'rgba(10,0,0,.6)', 5); lines([1000, 340], [1000, 344], [1360, 385], [1360, 389], 1, 'rgba(255,170,110,.4)', 4);
      glow(x, 1295, 280, 240, 'rgba(255,170,70,.35)'); x.drawImage(img('blocks/lantern'), 0, 2, 6, 9, 1262, 228, 62, 93); for (let k = 0; k < 3; k++) x.drawImage(img('blocks/chain1'), 0, 0, 16, 16, 1290 + k * -6 + 28, 150 - k * 90, 44, 92);
      // carpet: thousands of red rods, then the other drops
      poly(x, 'rgba(95,12,6,.92)', CARPET);
      for (let i = 0; i < 9000; i++) { const X = 40 + hash(i, 1) * 1290, Y = 418 + hash(i, 2) * 540; if (!inside(X, Y)) continue; x.save(); x.translate(X, Y); x.rotate(hash(i, 3) * 3.14); x.fillStyle = ['#c22210', '#e03c18', '#82100a', '#a82814', '#d25018'][i % 5]; const s = .7 + (Y - 400) * .0014; x.fillRect(-11 * s, -3.2 * s, 22 * s, 6.4 * s); x.fillStyle = 'rgba(40,0,0,.45)'; x.fillRect(-11 * s, 3.2 * s, 22 * s, 3 * s); x.restore(); }
      for (let i = 0; i < 260; i++) { const X = 90 + hash(i, 11) * 1200, Y = 440 + hash(i, 12) * 500; if (!inside(X, Y)) continue; const s = 40 + (Y - 450) * .08, n = LOOT[hash(i, 13) * LOOT.length | 0], a = hash(i, 14) * 6.3; x.globalAlpha = .5; x.fillStyle = '#200604'; x.beginPath(); x.ellipse(X + 4, Y + 8, s * .36, s * .18, 0, 0, 7); x.fill(); x.globalAlpha = 1; x.filter = `brightness(${.55 + .4 * hash(i, 15)})`; sprite(x, n, X, Y, s * (.8 + .6 * hash(i, 16)), a, .5 + .45 * hash(i, 17)); x.filter = 'none'; }
      for (let i = 0; i < 40; i++) glow(x, 200 + hash(i, 61) * 1100, 450 + hash(i, 62) * 450, 40 + 60 * hash(i, 63), 'rgba(50,0,0,.4)');
      const g = x.createRadialGradient(750, 520, 300, 750, 500, 1050); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(6,0,0,.6)'); x.fillStyle = g; x.fillRect(-100, -100, 1800, 1100);
    });
    const zoomTop = t => 1 + .05 * seg(t, CUT, 8.35, 'linear');
    st.layer((x, t) => {
      x.imageSmoothingEnabled = true;
      if (t < CUT) {
        const hw = pick(HEAD, 7, t)[2], k = hw > 340 ? 1 + (hw / 318 - 1) * .5 : 1 + .008 * Math.sin(t * 1.7);
        x.save(); x.translate(800, 440); x.scale(k, k); x.translate(-800, -440); if (hw > 340) x.filter = `blur(${x.canvas.width / 1600 * Math.min(6, (hw - 320) / 90)}px)`; x.drawImage(cabin, -100, -100); x.restore();
        // what stands behind him once he turns: a blue cage, bones and two crossed blades
        if (t > 4.9) { x.save(); x.translate((1 - seg(t, 4.9, 5.05)) * 300, 0); poly(x, '#1d4466', [[842, 602], [1062, 582], [1062, 850], [842, 872]]); poly(x, '#2a5c80', [[842, 602], [1040, 584], [1062, 582], [1000, 622], [842, 634]]); poly(x, '#100a10', [[866, 650], [1022, 636], [1022, 832], [866, 848]]); x.fillStyle = '#39688c'; for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2) x.fillRect(866 + i * 19.5, 650 + j * 22 - i * 1.7, 19.5, 22); x.strokeStyle = '#b9b0a4'; x.lineWidth = 9; for (const L of [[1085, 650, 1130, 760], [1170, 670, 1215, 770], [1240, 730, 1200, 810], [1360, 800, 1420, 720]]) { x.beginPath(); x.moveTo(L[0], L[1]); x.lineTo(L[2], L[3]); x.stroke(); } x.fillStyle = '#cfc8c0'; for (let i = 0; i < 9; i++) x.fillRect(1080 + i * 24, 790 + hash(i, 5) * 20, 36, 16); x.strokeStyle = '#2c3d8c'; x.lineWidth = 16; for (const L of [[1455, 645, 1540, 775], [1590, 640, 1490, 775]]) { x.beginPath(); x.moveTo(L[0], L[1]); x.lineTo(L[2], L[3]); x.stroke(); } x.restore(); }
        // what the mobs leave behind, and the drops on the table at the end
        for (let i = 0; i < 64; i++) { const born = 4.2 + hash(i, 31) * .6; if (t < born) continue; const right = i % 2, X = right ? 1040 + hash(i, 32) * 520 : 130 + hash(i, 32) * 420, Y = 740 + hash(i, 33) * 110, e = Math.min(1, (t - born) / .25); if (t < 4.95 && i % 4 > 1) continue; x.filter = 'brightness(.45)'; sprite(x, LOOT[hash(i, 34) * LOOT.length | 0], X, mix(Y - 180, Y, e * e), 74, hash(i, 35) * 6, 1); x.filter = 'none'; }
      } else {
        const k = zoomTop(t); x.save(); x.translate(800, 450); x.scale(k, k); x.translate(-800, -450); x.drawImage(hall, -100, -100);
        x.filter = 'brightness(.8)'; HOT.forEach(([n, X, Y, s, a], i) => sprite(x, n, X + Math.sin(t * 5 + i) * 2.5, Y + Math.cos(t * 4.3 + i * 2) * 2.5, s, a + Math.sin(t * 3 + i) * .05)); x.filter = 'none';
        for (let i = 0; i < 16; i++) { const e = (t - CUT) / .3 - hash(i, 41) * .4; if (e > 1) continue; x.fillStyle = '#d9d2cc'; x.fillRect(40 + hash(i, 42) * 560, 560 + hash(i, 43) * 80 - 120 * (1 - Math.max(0, e)) + 40 * e, 18 * (1 - e * .5), 18 * (1 - e * .5)); }
        x.restore();
      }
    }, { w: 1600, under: true });
    // overlays: table edge, scan lines, camera frame, the two numbers
    const big = (x, str, X, Y, width, color, alpha, shadow) => { if (alpha <= 0) return; x.save(); x.globalAlpha = alpha; x.font = '800 400px Sans'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const m = x.measureText(str), s = width / m.width; x.translate(X, Y); x.scale(s, s); x.shadowColor = shadow; x.shadowBlur = 14; x.shadowOffsetX = x.shadowOffsetY = 4; x.fillStyle = color; x.fillText(str, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); x.restore(); };
    const scan = draw(4, 8, x => { x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, 0, 4, 3); x.fillStyle = 'rgba(210,220,255,.05)'; x.fillRect(0, 4, 4, 2); });
    st.layer((x, t) => {
      if (t < CUT && t > .8) { poly(x, '#1b0c08', [[-20, 858], [520, 905], [-20, 905]]); poly(x, '#1b0c08', [[1100, 905], [1620, 845], [1620, 905]]); }
      const s = curve(t, [0, 1, .77, 1, .87, 0]) || (t > 6.4 ? .25 : .12); x.save(); x.globalAlpha = s; x.fillStyle = x.createPattern(scan, 'repeat'); x.fillRect(0, 0, 1600, 900); x.restore();
      // 70
      if (t >= 1.785 && t < 2.55) big(x, this.text.a, 803, 455, curve(t, [1.785, 2000, 1.83, 1650, 1.868, 690, 1.93, 750, 2.0, 715]), '#e3141c', curve(t, [1.785, .6, 1.83, .85, 1.87, 1, 2.03, .9, 2.13, .68, 2.33, .5, 2.47, .25, 2.55, 0]), 'rgba(255,255,255,.5)');
      // REC and the corners of the viewfinder
      if (t > .92) {
        const k = curve(t, [.92, 1.1, 1.0, 1]); x.save(); x.translate(800, 450); x.scale(k, k); x.translate(-800, -450); x.strokeStyle = x.fillStyle = '#fbfdff'; x.shadowColor = 'rgba(220,235,255,.8)'; x.shadowBlur = 8; x.lineWidth = 14; x.lineCap = x.lineJoin = 'round';
        if (t > .99) for (const [a, b, u, v] of [[30, 30, 1, 1], [1575, 30, -1, 1], [30, 868, 1, -1], [1575, 868, -1, -1]]) { x.beginPath(); x.moveTo(a, b + v * 128); x.lineTo(a, b); x.lineTo(a + u * 112, b); x.stroke(); }
        x.font = '800 58px Sans'; x.textAlign = 'left'; x.fillText('REC', 70, 117); x.restore();
      }
      // 200
      if (t >= 6.5) { const w = curve(t, [6.5, 2700, 6.53, 2350, 6.6, 1700, 6.67, 1420, 6.73, 1325, 7.13, 1345, 7.53, 1372, 8.13, 1405, 8.27, 1398, 8.34, 1210]); big(x, this.text.b, 800, 453, w, '#f1f4f2', curve(t, [6.5, .65, 6.6, 1]), 'rgba(20,10,5,.55)'); if (t < 6.6) { x.fillStyle = `rgba(255,252,245,${curve(t, [6.5, .28, 6.6, 0])})`; x.fillRect(0, 0, 1600, 900); } }
    }, { w: 1600 });
    const C = new Cubes(6000, { unlit: 1 }); scene.add(C); for (const k of ['armR', 'armL']) scene.add(J[k]);
    const goal = new THREE.Vector3(), world = (X, Y, z) => goal.set((X - 800) / 100 * (V - z) / V, (450 - Y) / 100 * (V - z) / V, z);
    const A = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), N = new THREE.Vector3(), M4 = new THREE.Matrix4();
    /** A lower arm that points at the lens: glove centre at (X, Y), size g on screen, the sleeve leaves towards the shoulder. */
    const reach = (k, X, Y, g, roll, z, sx, sy, len) => {
      world(X, Y, z); A.set(-goal.x, -goal.y, V - goal.z).normalize(); A.x -= sx; A.y += sy; A.normalize();
      const r = roll * Math.PI / 180; R.set(Math.cos(r), Math.sin(r), 0); R.addScaledVector(A, -R.dot(A)).normalize(); U.copy(A).negate(); N.crossVectors(R, U);
      J[k].quaternion.setFromRotationMatrix(M4.makeBasis(R, U, N)); const m = .9 * g / 100 * (V - z) / V / .25; J[k].scale.set(m, m * len, m); J[k].position.copy(goal).addScaledVector(A, -10 / 16 * m * len);
    };
    // every mob leaves a puff of white pixels behind
    const PUFFS = CROWD.flatMap(([model, , X, Y, tall, , depth, , gone], i) => model === EN[0] ? [] : [0, 1, 2].map(j => { const p = world(X + (hash(i, j, 81) - .5) * 120, Y - Math.min(tall, 420) * (.15 + .3 * j), depth + .4); return { p: [p.x, p.y, p.z], v: [(hash(i, j, 82) - .5) * 1.2, .5 + hash(i, j, 83), 0], size: (60 + 50 * hash(i, j, 84)) / 100 * (V - depth) / V, at: gone - .06 + .03 * j, life: .42 }; }));
    { const p = world(1190, 262, -7); PUFFS.push({ p: [p.x, p.y, p.z], v: [.4, .5, 0], size: 1.2, at: 2.75, life: .9 }); }
    return t => {
      const one = t < CUT;
      cam.fov = 2 * Math.atan(4.5 / V) * 180 / Math.PI; cam.position.set(0, 0, V); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
      let [hx, chin, hw, tilt, pitch, turn] = pick(HEAD, 7, Math.min(t, CUT)), [lx, ly, lg, lr, rx, ry, rg, rr] = pick(HANDS, 9, Math.min(t, CUT));
      const k = zoomTop(t), at = (X, Y) => [800 + (X - 800) * k, 450 + (Y - 450) * k];
      if (!one) { [hx, chin] = at(515 + curve(t, [5.2, 6, 5.5, 0]), curve(t, [5.2, 306, 5.5, 296, 8.35, 294])); hw = 84 * k; tilt = -8; pitch = 72; turn = curve(t, [5.2, 30, 5.87, 30, 6.07, -8, 8.35, -4]); [lx, ly] = at(436, 372); [rx, ry] = at(curve(t, [6.35, 628, 6.47, 645, 8.35, 640]), curve(t, [6.35, 308, 6.47, 225, 6.8, 250, 7.2, 305])); lg = rg = 36 * k; lr = -20; rr = 15; }
      const s = hw / 50, u = s / 16, z = -4 * u, w = (V - z) / V, lean = one ? 0 : .95, sy = one ? 1 : .72;
      G.scale.set(s, s * sy, s); G.rotation.set(lean, 0, 0); G.position.set((hx - 800) / 100 * w, (450 - chin) / 100 * w - 24 * u * sy, z);
      G.position.y += 24 * u * sy * (1 - Math.cos(lean)); G.position.z -= 24 * u * sy * Math.sin(lean);
      G.set({ turn: [0, one ? turn * .4 : turn, 0], legR: [0, 0, 2, 0], legL: [0, 0, 2, 0], head: [pitch + 2 * Math.sin(t * 5.3), (one ? turn * .6 : 0) + 3 * Math.sin(t * 3.7), tilt + (t > 1 && t < 3.6 ? 2.5 * Math.sin(t * 6.1) : 0)], lid: Math.abs(t - 4.47) < .035 || Math.abs(t - .62) < .02 ? 1 : 0 });
      for (const [n, X, Y, g, roll, side] of [['armR', lx, ly, lg, lr, -1], ['armL', rx, ry, rg, rr, 1]]) {
        const bob = one && t > 1.07 && t < 3.6 ? 6 * Math.sin(t * 9 + side) : 0, sx = clamp((800 + side * 170 - X) / 420, -.9, .9), down = clamp((720 - Y) / 480, .05, .65);
        if (one) reach(n, X, Y + bob, g, roll, 3, sx, down, 1.05); else reach(n, X, Y, g, roll, z + 1, sx * .8, .9, 1.1);
      }
      for (const m of [G.F.M.white, G.F.M.iris]) setMat(m, { glow: t < .8 ? 0 : .14, glowTint: [1.1, 1.2, 1.3] }); setMat(G.F.M.white, { tint: [3, 1.3, 1.1] });
      C.begin(); if (one) smoke(C, t, PUFFS, cam, { life: .5, col: [.6, .6, .68] }); C.end();
      mobs.forEach((m, i) => {
        const [model, , X, Y, tall, born, depth, red, gone, turnY = 0, roll = 0] = CROWD[i], e = t - born; m.visible = one && e >= 0 && t < gone; if (!m.visible) return;
        const sc = tall / 100 * (V - depth) / V / m.tall, p = world(X, Y + curve(e, [0, 50, .2, -8, .32, 0]), depth); m.position.set(p.x, p.y - (roll ? 0 : m.low * sc), p.z); m.scale.setScalar(sc * curve(e, [0, .75, .15, 1.04, .25, 1])); m.rotation.set(model === PH[0] ? .12 : 0, turnY + (800 - X) / 2600 + .07 * Math.sin(t * 2 + i), roll + (t > red ? .18 * seg(t, red, gone) * (i % 2 ? 1 : -1) : 0)); m.m.flash(t > red ? .55 : 0);
      });
      // light: a dim wooden room, cold light from the left and pink light from the right on the face
      const dim = one ? curve(t, [0, .5, .77, .55, .87, 1]) : .9;
      st.ambient = one ? [[.36 * dim, .36 * dim, .48 * dim], [.2 * dim, .16 * dim, .14 * dim]] : [[.3, .26, .28], [.18, .13, .1]]; st.sun = { dir: [.1, .5, .9], at: [0, 0, 0], size: 14, col: [.47 * dim, .42 * dim, .44 * dim], soft: .03, far: 60 }; st.rim = [.04, .05, .1];
      st.points = one ? [{ pos: [-4.5 * w, -1, 1.5], col: [.15, .55, 1], k: t < .8 ? .8 : 4.6 * dim, r: 9 }, { pos: [3.2 * w, -1.8, .8], col: [1, .15, .4], k: t < .8 ? .2 : 5 * dim, r: 7 }] : []; st.fog = null; st.lens.size = 0;
      const hit = t >= 6.53 ? Math.exp(-(t - 6.53) * 9) : 0;
      Object.assign(st.post, { bloom: .22 + hit * .5, thr: .93, vig: one ? .35 : .3, vigR: .3, tone: 0, grain: .015, sat: 1.02, exposure: one ? curve(t, [0, .66, .77, .7, .87, 1]) : 1, contrast: 1, chroma: t < .8 ? .0065 : .0025 + .008 * hit, zoom: t > .8 && t < .87 ? .12 : 0 });
    };
  }
};
