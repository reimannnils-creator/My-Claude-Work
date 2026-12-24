// Long film 2, 0-8.35: the hero films himself (face filling the lens with scan lines, fast zoom out, REC frame, a red "70", mobs crowding in
// behind him that turn red and vanish), hard cut to a steep view of the room with a carpet of drops and a giant white "200".
// Numbers are pixels of a 1600 x 900 picture; t = film time.
import { THREE, Mob, Cubes, img, draw, tex, plane, mat, curve, seg, mix, hash, noise, clamp, setMat } from '../index.js';
import { smoke } from './f1_night.js';
import { gentleman } from '../parts/people.js';
import { homography, quad, tiles } from '../parts/film2.js';

const V = 16.79, CUT = 5.155;
// the head: [time, middle, chin, width, tilt, pitch, turn]
const HEAD = [0, 805, 605, 955, 0, 0, 0, .77, 805, 605, 955, 0, 0, 0, .83, 808, 545, 445, 0, 0, 0, .9, 808, 527, 362, 0, 0, 0, .97, 795, 528, 342, 0, 0, 0, 1.07, 797, 522, 318, 0, 0, 0, 1.33, 797, 518, 312, 1, 0, 0, 1.6, 797, 515, 318, -2, 0, 0, 1.73, 786, 500, 300, 0, -6, 0, 1.87, 800, 505, 310, 0, 0, 0, 2.13, 797, 525, 315, 2, 4, 0, 2.67, 795, 520, 315, -3, 0, 0, 2.93, 805, 515, 312, 3, 0, 0, 3.45, 801, 518, 321, 0, 0, 0, 3.6, 800, 520, 320, 0, 0, 0, 3.66, 800, 520, 316, 0, 4, 20, 3.74, 806, 522, 316, 8, 8, 84, 4.0, 812, 518, 312, 5, 6, 88, 4.27, 806, 520, 314, 8, 8, 86, 4.36, 797, 515, 318, 0, 0, 0, 4.73, 797, 515, 318, 2, 0, 0, 4.87, 792, 512, 312, 0, -4, -20, 4.93, 790, 512, 306, 0, -5, -44, 5.02, 766, 508, 302, 0, -4, -74, 5.1, 756, 512, 300, 0, -4, -84, 5.2, 746, 520, 300, 0, -4, -88];
// gloves (the lower arms point at the lens): [time, left x, left y, size, roll, right x, right y, size, roll]; roll in degrees, + = anticlockwise
const HANDS = [0, 330, 1300, 260, 0, 1270, 1300, 260, 0, .77, 330, 1250, 260, 0, 1270, 1250, 260, 0, .83, 430, 860, 265, 0, 1185, 860, 265, 0, .93, 418, 790, 250, 0, 1197, 785, 255, 0, 1.13, 455, 728, 225, -10, 1178, 580, 210, 24, 1.33, 428, 578, 215, -20, 1180, 680, 225, 14, 1.53, 442, 508, 215, 10, 1163, 668, 200, 6, 1.73, 488, 408, 190, 4, 1108, 402, 190, -4, 1.93, 440, 565, 225, -22, 1190, 535, 210, 24, 2.13, 325, 698, 210, -22, 1270, 710, 205, 22, 2.33, 262, 710, 180, -8, 1345, 700, 160, 2, 2.53, 250, 700, 180, -8, 1345, 700, 160, 2, 2.73, 362, 635, 215, -28, 1338, 722, 175, -8, 2.93, 380, 650, 215, -30, 1225, 625, 215, 28, 3.13, 338, 590, 210, -34, 1268, 580, 210, 32, 3.33, 362, 688, 220, -20, 1238, 678, 210, 18, 3.53, 428, 752, 200, -9, 1190, 752, 205, 6, 3.73, 556, 448, 185, 2, 1076, 458, 185, -2, 4.13, 570, 452, 185, 2, 1080, 462, 185, -2, 4.33, 432, 578, 220, -22, 1188, 600, 215, 24, 4.53, 420, 655, 220, -22, 1193, 655, 210, 20, 4.73, 492, 650, 205, -5, 1200, 645, 205, 12, 4.93, 290, 718, 140, 0, 1140, 712, 220, -28, 5.07, 520, 742, 240, 32, 900, 1100, 150, -20, 5.2, 300, 730, 200, 20, 900, 760, 150, -20];
const pick = (tab, n, t) => Array.from({ length: n - 1 }, (_, i) => curve(t, tab.flatMap((v, j) => j % n === 0 ? [v, tab[j + i + 1]] : [])));
// mobs behind him: [model, picture, x, y of the feet, height on screen, comes at, depth, turns red at, gone at, turn, lean, light]
const M = (geo, pic) => ['geometry.' + geo, 'entity/' + pic], ZV = M('zombie.villager.v1.8', 'zombie_villager/zombie_villager'), WB = M('witherBoss', 'wither_boss/wither'), DR = M('zombie.drowned.v1.16', 'zombie/drowned'), ZO = M('hoglin', 'zoglin/zoglin'), PH = M('phantom', 'phantom'), PIG = M('pig.v1.8', 'pig/pig'), SK = M('skeleton.v1.8', 'skeleton/skeleton'), CR = M('creaking', 'creaking/creaking'), BO = M('skeleton.bogged', 'skeleton/bogged'), BR = M('breeze', 'breeze/breeze'), GO = M('goat', 'goat/goat');
const CROWD = [
  [...ZV, 142, 1030, 580, 1.85, -8.5, 4.42, 4.62, .1, 0, [.5, .5, .36]], [...WB, 415, 748, 455, 1.82, -11, 3.87, 4.1, 0, 0, [1.05, 1.05, 1.2]], [...DR, 294, 905, 405, 2.53, -6, 4.0, 4.12, 0, 0, [.34, .42, .55]],
  [...ZO, 262, 930, 400, 2.13, -4, 4.36, 4.5, -.42, 0, [.6, .5, .56]], [...CR, 165, 850, 612, 2.36, -7.4, 4.2, 4.34, .15, 0, [.26, .2, .23]], [...PH, 1180, 372, 66, 2.75, -8, 4.1, 4.24, 0, 0, [.62, .68, 1.2]],
  [...BO, 1310, 1015, 565, 2.75, -8, 4.4, 4.5, -.2, 0, [.58, .46, .5]], [...BO, 1470, 1040, 560, 2.9, -9, 4.36, 4.46, -.4, 0, [.4, .3, .32]], [...GO, 1130, 905, 545, 3.36, -7, 3.97, 4.1, -.5, 0, [.3, .26, .38]],
  [...SK, 1060, 1195, 470, 2.35, -4.5, 4.1, 4.25, -.15, 0, [.62, .62, .7]], [...PIG, 1068, 710, 270, 3.15, -7.5, 4.57, 4.67, 0, 0, [.72, .8, 1.5]], [...BR, 1411, 800, 285, 3.33, -5.4, 4.63, 4.78, -.05, 0, [1.05, .9, 1.35]],
  [...PIG, 500, 610, 140, 4.55, -6.5, 4.55, 4.87, .1, .7, [1.0, .8, .9]]];
// the pale pig jumps up behind his head once
const HOP = [3.15, 1130, 700, 3.42, 1130, 700, 3.5, 870, 420, 3.56, 866, 418, 3.68, 866, 424, 3.76, 1068, 710];
const LOOT = 'rotten_flesh bone string gunpowder feather ender_pearl arrow iron_ingot spider_eye beef_raw porkchop_raw chicken_raw slimeball emerald leather egg gold_ingot mutton_raw rabbit_hide fish_raw blaze_rod'.split(' ');

const DUST = [[588, 512, 80, 0], [850, 430, 56, 0], [788, 475, 38, 0], [820, 452, 30, 0], [512, 555, 42, 0], [700, 570, 38, 0], [452, 540, 36, 0], [412, 612, 38, 0], [212, 588, 66, .066], [150, 612, 56, .066], [100, 625, 32, .066], [62, 675, 32, .05], [14, 688, 28, .05], [725, 415, 28, 0], [170, 660, 34, .066], [470, 600, 28, 0], [640, 470, 24, 0], [900, 440, 20, 0]];

export default {
  title: 'Kamera-Selfie mit Zahl', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: 8.35, gap: .5, samples: 14, shutter: .45, clear: true, sans: [800], text: { a: '70', b: '200' },
  geo: ['entity/zombie_villager', 'entity/wither_boss', 'entity/drowned', 'entity/hoglin', 'entity/phantom', 'entity/pig', 'entity/creaking', 'entity/skeleton', 'entity/bogged', 'entity/breeze', 'entity/goat'],
  img: [...LOOT.map(n => 'items/' + n), 'blocks/planks_spruce', 'blocks/planks_oak', 'items/breeze_rod', 'blocks/planks_big_oak', 'blocks/bookshelf', 'blocks/log_big_oak', 'blocks/azalea_leaves_flowers', 'blocks/azalea_leaves', 'blocks/lantern', 'blocks/chain1', 'blocks/log_oak', 'blocks/log_spruce', 'blocks/deadbush', 'items/amethyst_shard', 'items/echo_shard', 'blocks/jukebox_top', 'blocks/noteblock', ...new Set(CROWD.map(m => m[1]))],
  sound: [{ t: 0, syn: 'shine', vol: .3 }, { t: .78, syn: 'whoosh', dur: .3, vol: .8 }, { t: .93, id: 'random.click', vol: .6 }, { t: 1.0, id: 'random.click', vol: .5, pitch: 1.3 }, { t: 1.8, syn: 'boom', vol: .8 }, { t: 1.8, syn: 'hit', vol: .8 }, ...[2.0, 2.2, 2.4, 2.67, 2.9, 3.1, 3.33, 3.6].map((t, i) => ({ t, id: 'random.pop', vol: .45, pitch: .8 + i * .07 })), { t: 2.1, id: 'mob.zombie.say', vol: .35 }, { t: 2.5, id: 'mob.skeleton.say', vol: .3 }, { t: 3.87, id: 'game.player.hurt', vol: .4, pitch: .8 }, { t: 4.13, id: 'game.player.hurt', vol: .4, pitch: .9 }, { t: 4.25, id: 'random.pop', vol: .6, pitch: .6 }, { t: 4.5, id: 'random.pop', vol: .6, pitch: .7 }, { t: 5.2, syn: 'whoosh', dur: .2, vol: .6 }, { t: 5.3, id: 'random.pop', vol: .4 }, { t: 6.45, syn: 'whoosh', dur: .15, vol: .5 }, { t: 6.53, syn: 'boom', vol: 1 }, { t: 6.55, id: 'random.click', vol: .7, pitch: .7 }],
  async make({ stage: st, scene, cam }) {
    const G = gentleman({ dim: .55 }), J = G.joint; scene.add(G);
    const mobs = CROWD.map(c => { const m = new Mob(c[0], c[1].replace('entity/', ''), { tint: c[11] || [.6, .55, .62] }), g = new THREE.Group(); g.add(m); g.m = m; scene.add(g); const box = new THREE.Box3().setFromObject(m); g.tall = box.max.y - box.min.y; g.low = box.min.y; return g; });
    const unit = [0, 0, 100, 100], face = (x, pic, q, nu, nv, shade) => { const H = homography(unit, q); tiles(x, H, img(pic), 0, 0, 100, 100, nu, nv); if (shade) quad(x, H, 0, 0, 100, 100, shade); };
    const poly = (x, c, pts) => { x.fillStyle = c; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.fill(); };
    const glow = (x, X, Y, r, c) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, c); g.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.fillRect(X - r, Y - r, 2 * r, 2 * r); };
    // the wooden room of the selfie (with 100 px of margin); every wall keeps the scale of real blocks: rows count from the height of the eyes
    const cabin = draw(1800, 1100, x => {
      x.translate(100, 100); poly(x, '#0d0705', [[-100, -100], [1700, -100], [1700, 1000], [-100, 1000]]);
      const EYE = 540, rows = (pic, x0, k0, x1, k1, r0, r1, nu, shade) => face(x, pic, [x0, EYE + r0 * k0, x1, EYE + r0 * k1, x1, EYE + r1 * k1, x0, EYE + r1 * k0], nu, r1 - r0, shade);
      const sideways = (pic) => draw(16, 16, y => { y.translate(16, 0); y.rotate(Math.PI / 2); y.drawImage(img(pic), 0, 0, 16, 16); }), bark = sideways('blocks/log_spruce');
      const barks = (x0, k0, x1, k1, r, nu, shade) => { const q = [x0, EYE + r * k0, x1, EYE + r * k1, x1, EYE + (r + 1) * k1, x0, EYE + (r + 1) * k0], H = homography(unit, q); tiles(x, H, bark, 0, 0, 100, 100, nu, 1); quad(x, H, 0, 0, 100, 100, shade); };
      // right wall: planks with two rows of lying logs, light at the back, dark towards the lens
      rows('blocks/planks_spruce', 860, 69, 1700, 158, -6, 3, 7, 'rgba(26,6,2,.34)');
      barks(860, 69, 1700, 158, -3, 7, 'rgba(40,14,4,.05)'); barks(860, 69, 1700, 158, -1, 7, 'rgba(26,6,2,.12)');
      const R = x.createLinearGradient(900, 0, 1640, 0); R.addColorStop(0, 'rgba(10,3,1,.12)'); R.addColorStop(.35, 'rgba(10,3,1,.4)'); R.addColorStop(.7, 'rgba(8,3,2,.62)'); R.addColorStop(1, 'rgba(10,4,3,.5)'); poly(x, R, [[860, -100], [1700, -100], [1700, 1000], [860, 1000]]);
      x.save(); x.globalCompositeOperation = 'overlay'; glow(x, 1040, 190, 300, 'rgba(255,130,50,.3)'); glow(x, 1560, 40, 260, 'rgba(255,190,150,.45)'); x.restore();
      poly(x, 'rgba(6,2,1,.5)', [[1000, 470], [1130, 480], [1240, 900], [1000, 900]]); poly(x, 'rgba(6,2,1,.28)', [[1180, 320], [1420, 250], [1420, 900], [1230, 900]]);
      // left wall and the passage into the dark
      rows('blocks/planks_spruce', -100, 131, 505, 102, -5, 3, 5.5, 'rgba(24,14,8,.38)');
      const dark = x.createRadialGradient(290, 440, 120, 290, 440, 360); dark.addColorStop(0, 'rgba(6,5,6,1)'); dark.addColorStop(.5, 'rgba(8,6,6,.7)'); dark.addColorStop(1, 'rgba(10,6,4,.05)'); poly(x, dark, [[-100, -100], [505, -100], [505, 1000], [-100, 1000]]);
      poly(x, '#0c0c0e', [[95, 860], [95, 540], [116, 540], [116, 420], [146, 420], [146, 300], [172, 265], [172, 205], [250, 196], [345, 206], [372, 214], [372, 268], [430, 268], [430, 336], [464, 340], [464, 470], [484, 480], [484, 860]]);
      for (const [a, b, c, d] of [[250, 196, 26, 26], [292, 200, 22, 32], [330, 206, 26, 40], [172, 265, 30, 44], [146, 300, 26, 30], [430, 336, -30, 34], [464, 470, -26, 30], [116, 420, 28, 26]]) poly(x, 'rgba(48,32,20,.42)', [[a, b], [a + c, b], [a + c, b + d], [a, b + d]]);
      // ceiling: bright boards on both sides of a black beam, a dark stretch over the passage
      poly(x, 'rgba(10,6,4,.45)', [[180, -100], [560, -100], [420, 96], [330, 70]]);
      face(x, 'blocks/planks_spruce', [398, 104, 640, -100, 960, -100, 592, 150], 3, 2, 'rgba(52,16,2,.42)');
      face(x, 'blocks/planks_spruce', [594, 186, 960, -100, 1520, -100, 770, 206], 5, 3, 'rgba(46,14,2,.46)');
      x.save(); x.globalCompositeOperation = 'overlay'; glow(x, 660, 90, 330, 'rgba(255,130,50,.3)'); x.restore();
      for (let i = 0; i < 26; i++) { const k = i / 26, X = mix(770, 1290, k), Y = mix(206, 8, k ** .92), w = mix(13, 26, k); poly(x, i % 2 ? '#2a1509' : '#100804', [[X, Y - w * .5], [X + w, Y - w], [X + w, Y + w * .55], [X, Y + w]]); }
      poly(x, '#0a0504', [[586, 142], [880, -36], [950, -36], [600, 184]]); poly(x, 'rgba(120,60,26,.4)', [[586, 142], [880, -36], [886, -36], [588, 148]]);
      // the post in the corner and the shelf behind him
      face(x, 'blocks/log_oak', [492, 108, 592, 128, 592, 700, 492, 720], 1, 6, 'rgba(120,48,6,.24)'); poly(x, 'rgba(6,2,1,.42)', [[492, 108], [512, 112], [512, 720], [492, 720]]); poly(x, 'rgba(4,1,0,.55)', [[588, 128], [602, 130], [602, 700], [588, 700]]);
      face(x, 'blocks/bookshelf', [594, 206, 716, 214, 716, 560, 594, 580], 1, 3, 'rgba(24,9,4,.56)'); poly(x, 'rgba(4,2,2,.8)', [[594, 352], [716, 350], [716, 398], [594, 402]]);
      // hanging flower bushes: one block of leaves is about 208 px wide at the right edge
      const bush = (X, Y, w, h, nx, ny, shade) => { const leaf = img('blocks/azalea_leaves_flowers'), base = img('blocks/azalea_leaves'); x.imageSmoothingEnabled = false; poly(x, '#0a0d06', [[X + 6, Y + 6], [X + w * nx, Y + 6], [X + w * nx, Y + h * ny - 10], [X + 6, Y + h * ny - 10]]); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { x.drawImage(base, X + i * w, Y + j * h, w + 1, h + 1); x.drawImage(leaf, X + i * w, Y + j * h, w + 1, h + 1); } poly(x, shade, [[X - 4, Y - 4], [X + w * nx + 4, Y - 4], [X + w * nx + 4, Y + h * ny + 4], [X - 4, Y + h * ny + 4]]); };
      const bloom = (X, Y, s, c) => { x.fillStyle = c; x.fillRect(X - s, Y - s * .5, 2 * s, s); x.fillRect(X - s * .5, Y - s, s, 2 * s); x.fillStyle = '#1c0a1c'; x.fillRect(X - s * .34, Y - s * .34, s * .68, s * .68); };
      bush(1382, 190, 206, 206, 2, 2, 'rgba(10,8,14,.58)'); for (const [a, b] of [[1382, 190], [1500, 190], [1382, 330], [1382, 556], [1470, 572], [1560, 560]]) poly(x, '#17100c', [[a, b], [a + 26, b], [a + 26, b + 26], [a, b + 26]]);
      for (const [a, b, c] of [[1512, 234, '#6a4a9c'], [1414, 306, '#6f4590'], [1504, 330, '#5c46a0'], [1531, 396, '#5f4aa8'], [1427, 460, '#a8568c'], [1518, 488, '#cf6a8e'], [1590, 290, '#4a3a86']]) bloom(a, b, 15, c);
      poly(x, '#1d3a14', [[1520, 560], [1546, 560], [1546, 646], [1520, 640]]); poly(x, 'rgba(210,90,50,.8)', [[1584, 232], [1700, 232], [1700, 322], [1584, 316]]);
      bush(868, 350, 118, 118, 1, 2, 'rgba(20,10,8,.2)'); poly(x, 'rgba(4,3,5,.6)', [[940, 346], [990, 346], [990, 592], [940, 592]]); for (const [a, b, c] of [[892, 372, '#c86a90'], [894, 430, '#c86a90'], [892, 492, '#cf6a8e'], [930, 380, '#6a4a9c'], [934, 470, '#6a4a9c'], [900, 548, '#c86a90']]) bloom(a, b, 9, c);
      // red-brown steps on the right, the lit post with chain and lantern on the left
      for (let k = 0; k < 3; k++) { const X = 1270 + k * 85, Y = 758 - k * 56; face(x, 'blocks/planks_big_oak', [X, Y, 1700, Y, 1700, Y + 56, X, Y + 56], 3, 1, `rgba(90,6,14,${.42 + k * .1})`); }
      face(x, 'blocks/log_oak', [-40, -100, 108, -100, 96, 900, -40, 900], 1.3, 8, 'rgba(40,24,12,.42)'); for (const Y of [262, 360]) { poly(x, '#6b5134', [[104, Y], [130, Y + 4], [130, Y + 34], [104, Y + 30]]); poly(x, '#2a1d12', [[104, Y + 30], [130, Y + 34], [130, Y + 42], [104, Y + 38]]); }
      x.save(); x.transform(1, 0, -.08, 1, 82, 0); x.filter = 'brightness(1.5)'; for (let k = 0; k < 5; k++) x.drawImage(img('blocks/chain1'), 0, 0, 16, 16, -46, 10 + k * 78, 92, 80); x.filter = 'none'; x.restore();
      glow(x, 30, 455, 210, 'rgba(255,140,40,.34)'); x.filter = 'brightness(1.12)'; x.drawImage(img('blocks/lantern'), 0, 2, 6, 9, -4, 392, 80, 116); x.filter = 'none'; glow(x, 34, 462, 60, 'rgba(255,225,130,.75)');
      poly(x, 'rgba(34,34,46,.12)', [[-100, -100], [1700, -100], [1700, 1000], [-100, 1000]]); poly(x, 'rgba(10,4,2,.22)', [[480, -100], [1330, -100], [1230, 260], [480, 260]]);
      const g = x.createRadialGradient(800, 380, 420, 800, 450, 1060); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,0,4,.3)'); x.fillStyle = g; x.fillRect(-100, -100, 1800, 1100);
    });
    // the edge of the table in front of the mobs
    const desk = draw(1600, 900, x => {
      const side = (q, nu, shade) => { const c = draw(1600, 900, y => face(y, 'blocks/planks_big_oak', q, nu, 1, shade)); x.drawImage(c, 0, 0); };
      side([-20, 722, 660, 862, 660, 1010, -20, 900], 6, 'rgba(12,9,13,.8)'); side([820, 872, 1620, 754, 1620, 902, 820, 1010], 7, 'rgba(44,12,8,.55)');
      x.lineWidth = 5; x.strokeStyle = 'rgba(70,52,44,.7)'; x.beginPath(); x.moveTo(-20, 724); x.lineTo(660, 864); x.stroke(); x.strokeStyle = 'rgba(96,44,28,.8)'; x.beginPath(); x.moveTo(820, 874); x.lineTo(1620, 756); x.stroke();
    });
    // the room from above and the carpet of drops
    const sprite = (x, n, X, Y, s, a, flat = .72) => { const p = img('items/' + n); x.save(); x.translate(X, Y); x.scale(1, flat); x.rotate(a); x.imageSmoothingEnabled = false; x.drawImage(p, -s / 2, -s / 2, s, s); x.restore(); };
    const CARPET = [[447, 424], [600, 436], [754, 454], [971, 466], [1163, 538], [1290, 600], [1335, 670], [1312, 790], [1255, 960], [230, 960], [152, 815], [150, 735], [285, 586], [369, 514]], inside = (X, Y) => { let k = false; for (let i = 0, j = CARPET.length - 1; i < CARPET.length; j = i++) { const [a, b] = CARPET[i], [c, d] = CARPET[j]; if (b > Y !== d > Y && X < a + (c - a) * (Y - b) / (d - b)) k = !k; } return k; };
    const PILE = 'bone bone string feather arrow emerald emerald egg egg leather leather porkchop_raw mutton_raw rotten_flesh rotten_flesh string bone gold_ingot ender_pearl iron_ingot slimeball chicken_raw blaze_rod'.split(' ');
    const HOT = []; for (let i = 0; HOT.length < 40; i++) { const X = 120 + hash(i, 21) * 1200, Y = 450 + hash(i, 22) * 440; if (inside(X, Y)) HOT.push([PILE[hash(i, 23) * PILE.length | 0], X, Y, 54 + (Y - 450) * .06, hash(i, 24) * 6.3, .55 + .45 * hash(i, 25)]); }
    const hall = draw(1800, 1100, x => {
      const side = (pic) => draw(16, 16, y => { y.translate(16, 0); y.rotate(Math.PI / 2); y.drawImage(img(pic), 0, 0, 16, 16); }), bark = side('blocks/log_spruce'), S = 'blocks/planks_spruce', D = 'blocks/planks_big_oak';
      const wall = (q, nu, nv, sh, logs = []) => { const H = homography(unit, q); tiles(x, H, img(S), 0, 0, 100, 100, nu, nv); for (const j of logs) tiles(x, H, bark, 0, 100 * j / nv, 100, 100 * (j + 1) / nv, nu, 1); quad(x, H, 0, 0, 100, 100, sh); };
      x.translate(100, 100); face(x, S, [-100, 300, 1700, 300, 1900, 1000, -300, 1000], 17, 8, 'rgba(96,36,4,.2)');
      wall([405, -110, 1700, -40, 1640, 478, 405, 292], 17, 6, 'rgba(44,12,4,.36)', [1, 3]); wall([-100, 30, 405, -110, 405, 292, -100, 640], 5, 6, 'rgba(60,24,10,.2)', [2]);
      const L = x.createLinearGradient(-100, 0, 1700, 0); [[0, 'rgba(6,2,2,0)'], [.2, 'rgba(6,2,2,.1)'], [.29, 'rgba(6,2,2,.42)'], [.45, 'rgba(6,2,2,.4)'], [.62, 'rgba(6,2,2,.1)'], [.8, 'rgba(6,2,2,0)'], [1, 'rgba(6,2,2,.25)']].forEach(c => L.addColorStop(...c)); poly(x, L, [[-100, -100], [1700, -100], [1700, 480], [405, 330], [-100, 660]]);
      glow(x, 850, 60, 330, 'rgba(255,130,60,.14)'); glow(x, 1450, 130, 260, 'rgba(255,120,60,.16)');
      // the window with its wooden frame
      face(x, 'blocks/log_oak', [1090, -100, 1146, -100, 1128, 330, 1078, 322], 1, 6, 'rgba(66,24,4,.42)'); poly(x, '#7e6a62', [[1180, -100], [1372, -100], [1330, 268], [1122, 246], [1140, 90], [1160, 86], [1166, 0], [1180, 0]]);
      x.strokeStyle = '#96705a'; x.lineWidth = 8; for (const q of [[1156, 112, 1350, 134], [1262, -100, 1216, 256], [1172, -20, 1366, 0]]) { x.beginPath(); x.moveTo(q[0], q[1]); x.lineTo(q[2], q[3]); x.stroke(); } face(x, S, [1108, 246, 1340, 270, 1336, 316, 1100, 296], 4, 1, 'rgba(90,36,6,.2)');
      // the dark picture, the bench, the dark chest
      poly(x, '#0b0506', [[495, 66], [695, 92], [690, 152], [498, 122]]); poly(x, '#0b0506', [[552, 138], [664, 150], [656, 224], [556, 208]]);
      poly(x, 'rgba(6,1,0,.5)', [[560, 320], [960, 380], [960, 440], [560, 372]]); face(x, D, [586, 226, 936, 268, 924, 336, 562, 290], 11, 1, 'rgba(60,16,6,.3)'); for (let i = 0; i <= 11; i++) { const k = i / 11; poly(x, 'rgba(8,1,0,.6)', [[mix(586, 936, k), mix(226, 268, k)], [mix(586, 936, k) + 6, mix(226, 268, k)], [mix(562, 924, k) + 6, mix(290, 336, k)], [mix(562, 924, k), mix(290, 336, k)]]); }
      face(x, D, [562, 290, 924, 336, 918, 372, 560, 324], 8, 1, 'rgba(12,3,1,.66)'); face(x, D, [842, 326, 924, 336, 912, 424, 840, 412], 2, 2, 'rgba(12,3,1,.62)'); face(x, D, [924, 336, 938, 268, 930, 400, 912, 424], 1, 2, 'rgba(8,2,1,.7)');
      face(x, D, [205, 326, 345, 284, 412, 330, 272, 384], 2, 2, 'rgba(10,3,2,.66)'); face(x, D, [205, 326, 272, 384, 330, 464, 212, 442], 2, 2, 'rgba(8,2,2,.72)'); face(x, D, [272, 384, 412, 330, 410, 410, 330, 464], 2, 2, 'rgba(8,2,2,.8)');
      // the work table: note block and jukebox between pale boards
      poly(x, 'rgba(6,1,0,.5)', [[930, 440], [1010, 450], [1300, 520], [1330, 560], [960, 480]]); face(x, 'blocks/planks_oak', [944, 372, 1000, 382, 1000, 440, 900, 420], 1, 1, 'rgba(60,34,10,.45)');
      face(x, 'blocks/planks_oak', [1024, 288, 1374, 350, 1364, 424, 996, 360], 5, 1, 'rgba(90,46,10,.3)'); face(x, 'blocks/planks_oak', [996, 360, 1364, 424, 1296, 516, 1000, 456], 5, 2, 'rgba(60,26,6,.5)');
      face(x, 'blocks/noteblock', [1060, 302, 1178, 324, 1166, 384, 1040, 364], 1, 1, 'rgba(150,50,30,.16)'); face(x, 'blocks/jukebox_top', [1196, 326, 1322, 350, 1314, 406, 1184, 386], 1, 1, 'rgba(150,50,30,.16)');
      face(x, 'blocks/noteblock', [1040, 372, 1166, 392, 1158, 474, 1040, 456], 1, 1, 'rgba(20,4,2,.42)'); face(x, 'blocks/noteblock', [1184, 396, 1314, 416, 1290, 506, 1176, 486], 1, 1, 'rgba(20,4,2,.42)'); poly(x, 'rgba(10,0,0,.75)', [[1040, 364], [1166, 384], [1166, 393], [1040, 373]]); poly(x, 'rgba(10,0,0,.75)', [[1184, 386], [1314, 406], [1314, 417], [1184, 397]]);
      // the lit log on the right, the lantern on its chain
      poly(x, '#3a2417', [[1700, 200], [1700, 1000], [1450, 1000], [1430, 700], [1560, 430]]); face(x, 'blocks/log_oak', [1600, 150, 1720, 190, 1500, 800, 1424, 590], 2, 12, 'rgba(90,36,8,.34)');
      x.save(); x.transform(1, 0, -.27, 1, 1362, 0); x.filter = 'brightness(1.15)'; for (let k = 0; k < 6; k++) x.drawImage(img('blocks/chain1'), 0, 0, 16, 16, -30, -100 + k * 56, 60, 58); x.filter = 'none'; x.restore();
      glow(x, 1292, 282, 200, 'rgba(255,160,60,.32)'); x.save(); x.transform(1, .1, -.12, 1, 1262, 222); x.filter = 'brightness(1.15)'; x.drawImage(img('blocks/lantern'), 0, 2, 6, 9, 0, 0, 66, 96); x.filter = 'none'; x.restore(); glow(x, 1288, 292, 42, 'rgba(255,220,120,.7)');
      poly(x, 'rgba(58,12,12,.3)', [[-100, -100], [1700, -100], [1700, 1000], [-100, 1000]]);
      // carpet: thousands of red crumbs, then drops that lie, lean and stand in them
      poly(x, '#7a150c', CARPET); const RED = ['#cf3018', '#e24c28', '#ab1a12', '#f0683a', '#8c120c', '#d83a24', '#c22a1c'];
      const crumbs = (n, k, lo, hi) => { for (let i = 0; i < n; i++) { const X = 100 + hash(i, k) * 1260, Y = 410 + hash(i, k + 1) * 560; if (!inside(X, Y)) continue; const s = (.62 + (Y - 400) * .0011) * mix(.7, 1.25, hash(i, k + 2)), a = Math.round(hash(i, k + 3) * 5) * .63; x.save(); x.translate(X, Y); x.scale(1, .8); x.rotate(a); x.fillStyle = `rgba(50,0,0,.5)`; x.fillRect(-9 * s, -3 * s + 4, 20 * s, 9 * s); x.fillStyle = RED[mix(lo, hi, hash(i, k + 4)) | 0]; x.fillRect(-10 * s, -4 * s, 20 * s, 8 * s); if (i % 3 === 0) x.fillRect(-4 * s, -9 * s, 8 * s, 18 * s); x.restore(); } };
      crumbs(5200, 1, 0, 7); crumbs(2600, 401, 0, 4);
      for (let i = 0; i < 330; i++) { const X = 100 + hash(i, 11) * 1230, Y = 430 + hash(i, 12) * 520; if (!inside(X, Y)) continue; const s = (46 + (Y - 450) * .05) * (.75 + .6 * hash(i, 16)), n = PILE[hash(i, 13) * PILE.length | 0], a = hash(i, 14) * 6.3, f = .3 + .7 * hash(i, 17); x.globalAlpha = .55; x.fillStyle = '#240402'; x.beginPath(); x.ellipse(X + 5, Y + s * .3, s * .42, s * .2, 0, 0, 7); x.fill(); x.globalAlpha = 1; for (let d = 3; d >= 0; d--) { x.filter = `brightness(${d ? .32 : .5 + .5 * hash(i, 15)}) sepia(.25)`; sprite(x, n, X, Y + d * 1.5, s, a, f); } x.filter = 'none'; }
      crumbs(1500, 801, 0, 7); for (let i = 0; i < 46; i++) glow(x, 180 + hash(i, 61) * 1100, 450 + hash(i, 62) * 450, 40 + 60 * hash(i, 63), i % 2 ? 'rgba(50,0,0,.4)' : 'rgba(255,120,60,.1)');
      for (const [n, X, Y, s, a] of [['bone', 168, 690, 46, 1.2], ['breeze_rod', 125, 545, 50, .2], ['egg', 132, 590, 44, 0], ['bone', 250, 570, 46, .8], ['bone', 90, 640, 40, .9]]) sprite(x, n, X, Y, s, a, .8);
      const g = x.createRadialGradient(750, 520, 420, 750, 500, 1100); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(6,0,0,.42)'); x.fillStyle = g; x.fillRect(-100, -100, 1800, 1100);
    });
    // seen from above he is a black heap of cloth in front of his pale chair
    const heap = (x, t) => { const k = curve(t, [5.9, 0, 6.1, 1]); x.save(); x.translate(-14 * k, 6 * k); poly(x, '#5a5a60', [[436, 256], [456, 248], [462, 300], [440, 308]]); poly(x, '#08080b', [[470, 280], [540, 268], [584, 320], [600, 410], [548, 436], [486, 426], [456, 366]]); poly(x, '#0d0d12', [[540, 268], [612, 284], [616, 318], [572, 332]]); poly(x, '#0c0c11', [[474, 286], [500, 352], [470, 386], [432, 366]]); poly(x, '#121218', [[500, 290], [544, 284], [560, 360], [512, 372]]); x.restore(); };
    const zoomTop = t => 1 + .05 * seg(t, CUT, 8.35, 'linear');
    st.layer((x, t) => {
      x.imageSmoothingEnabled = true;
      if (t < CUT) {
        const hw = pick(HEAD, 7, t)[2], k = hw > 340 ? hw / 318 : 1 + .008 * Math.sin(t * 1.7);
        x.save(); x.translate(800, 440); x.scale(k, k); x.translate(-800, -440); if (hw > 340) x.filter = `blur(${x.canvas.width / 1600 * Math.min(6, (hw - 320) / 90)}px)`; x.drawImage(cabin, -100, -100); x.restore();
        if (t < .84) poly(x, '#050406', [[-20, 740], [330, 712], [470, 640], [1130, 640], [1270, 712], [1620, 740], [1620, 920], [-20, 920]]);
        // a flat shimmering body on the left that goes last
        if (t > 1.86 && t < 4.78) { const c = t < 4.56 ? ['#0f4750', '#2b8e98'] : t < 4.64 ? ['#3c3470', '#8a72b4'] : ['#7c1f1c', '#e8604a']; poly(x, c[0], [[205, 738], [452, 748], [470, 838], [190, 800]]); poly(x, c[1], [[205, 738], [452, 748], [460, 790], [205, 762]]); }
        // what stands behind him once he turns: the back of his blue chair, bones, an arrow and blue rods
        if (t > 4.86) {
          x.save(); x.translate((1 - seg(t, 4.86, 5.0)) * 90, 0); poly(x, '#1b3f5c', [[838, 604], [1056, 580], [1086, 624], [1084, 846], [1030, 872], [850, 880]]); poly(x, '#2f6c94', [[838, 604], [1056, 580], [1086, 624], [856, 650]]); poly(x, '#0d0a0e', [[858, 662], [1008, 640], [1008, 856], [862, 868]]);
          for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) if ((i + j) % 2) { x.fillStyle = j > 7 ? '#7f97ac' : hash(i, j, 9) > .8 ? '#26506e' : '#2c5f82'; x.fillRect(856 + i * 19, 662 + j * 20.5 - i * 2.6, 19, 20.5); } x.restore();
          x.imageSmoothingEnabled = false; const lay = (n, X, Y, s, a, k) => { x.save(); x.translate(X, Y); x.rotate(a); x.filter = `brightness(${k})`; x.drawImage(img('items/' + n), -s / 2, -s / 2, s, s); x.restore(); }, on = seg(t, 4.86, 4.95); x.save(); x.globalAlpha = on;
          x.fillStyle = '#85828a'; x.fillRect(1078, 768, 104, 62); x.fillStyle = '#a4a1a8'; x.fillRect(1078, 768, 104, 16); lay('bone', 1112, 706, 118, -.35, .72); lay('arrow', 1188, 700, 104, 1.6, .8); lay('bone', 1224, 772, 104, .1, .66); lay('bone', 1420, 712, 120, -.7, .5);
          for (let i = 0; i < 9; i++) { x.fillStyle = ['#8d8a90', '#6f6c74', '#a9a4a2'][i % 3]; x.fillRect(1250 + i * 17, 786 + hash(i, 5) * 22, 24, 34); } x.lineCap = 'butt'; for (const L of [[1345, 642, 1391, 779], [1454, 646, 1504, 742], [1487, 646, 1450, 771], [1588, 642, 1500, 763]]) { x.strokeStyle = '#1c2a66'; x.lineWidth = 15; x.beginPath(); x.moveTo(L[0], L[1]); x.lineTo(L[2], L[3]); x.stroke(); x.strokeStyle = '#33489c'; x.lineWidth = 7; x.stroke(); } x.restore();
        }
        // what the mobs leave on the table: dry twigs, then dark shards that stand on their edge
        x.imageSmoothingEnabled = false; if (t > 4.42 && t < 4.9) { x.save(); x.globalAlpha = 1 - seg(t, 4.82, 4.9); x.filter = 'sepia(1) saturate(1.6) hue-rotate(-14deg) brightness(.5)'; for (const [X, Y, w] of [[70, 652, 110], [175, 648, 110], [1395, 668, 100], [1490, 660, 104]]) x.drawImage(img('blocks/deadbush'), X, Y + 30 * (1 - seg(t, 4.42, 4.52)), w, 112); x.restore(); }
        if (t > 4.62) for (const [n, X, w, h, k] of [['amethyst_shard', 60, 60, 60, .62], ['amethyst_shard', 158, 78, 112, .72], ['amethyst_shard', 262, 40, 116, .85], ['echo_shard', 300, 60, 100, 1.1], ['amethyst_shard', 364, 90, 116, .72], ['bone', 172, 40, 34, .7], ['bone', 246, 36, 34, .7]]) { const e = seg(t, 4.62 + X * .0004, 4.76 + X * .0004); x.save(); x.globalAlpha = e; x.filter = `brightness(${k})`; x.drawImage(img('items/' + n), X - w / 2, (h > 60 ? 648 : 752) - 40 * (1 - e), w, h); x.restore(); }
      } else {
        const k = zoomTop(t); x.save(); x.translate(800, 450); x.scale(k, k); x.translate(-800, -450); x.drawImage(hall, -100, -100); heap(x, t);
        x.filter = 'brightness(.8)'; HOT.forEach(([n, X, Y, s, a, f], i) => sprite(x, n, X + Math.sin(t * 5 + i) * 2.5, Y + Math.cos(t * 4.3 + i * 2) * 2.5, s, a + Math.sin(t * 3 + i) * .05, f)); x.filter = 'none';
        // the dust of the cubes that just burst: middle, size, how long it stays
        for (const [X, Y, q, late] of DUST) { const k = curve(t - late, [5.167, 1, 5.2, .8, 5.267, .62, 5.333, .28, 5.4, .1, 5.45, 0]), w = q * k; if (w < 2) continue; x.fillStyle = '#8f8a80'; x.fillRect(X - w / 2 - w * .16, Y - w / 2 + w * .12, w, w); x.fillStyle = '#cfc9bd'; x.fillRect(X - w / 2, Y - w / 2, w, w); x.fillStyle = '#ebe6da'; x.fillRect(X - w / 2, Y - w / 2, w, w * .3); }
        x.restore();
      }
    }, { w: 1600, under: true });
    // overlays: table edge, scan lines, camera frame, the two numbers
    const big = (x, str, X, Y, width, color, alpha, shadow) => { if (alpha <= 0) return; x.save(); x.globalAlpha = alpha; x.font = '800 400px Sans'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const m = x.measureText(str), s = width / m.width; x.translate(X, Y); x.scale(s, s); x.shadowColor = shadow; x.shadowBlur = 14; x.shadowOffsetX = x.shadowOffsetY = 4; x.fillStyle = color; x.fillText(str, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); x.restore(); };
    const scan = draw(5, 5, x => { x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, 0, 5, 2); x.fillRect(0, 2, 2, 3); });
    st.layer((x, t) => {
      const s = curve(t, [0, 1, .77, 1, .87, 0]) || (t > 6.4 ? .25 : .12); x.save(); x.globalAlpha = s; x.fillStyle = x.createPattern(scan, 'repeat'); x.fillRect(0, 0, 1600, 900); x.restore();
      // 70
      if (t >= 1.785 && t < 2.55) big(x, this.text.a, 803, 455, curve(t, [1.785, 2000, 1.83, 1650, 1.868, 690, 1.93, 750, 2.0, 715]), '#e3141c', curve(t, [1.785, .6, 1.83, .85, 1.87, 1, 2.03, .9, 2.13, .68, 2.33, .5, 2.47, .25, 2.55, 0]), 'rgba(20,0,0,.4)');
      // 200
      if (t >= 6.5) { const w = curve(t, [6.5, 2700, 6.53, 2350, 6.6, 1700, 6.67, 1420, 6.73, 1325, 7.13, 1345, 7.53, 1372, 8.13, 1405, 8.27, 1398, 8.34, 1210]); big(x, this.text.b, 800, 453, w, '#f1f4f2', curve(t, [6.5, .65, 6.6, 1]), 'rgba(20,10,5,.55)'); if (t < 6.6) { x.fillStyle = `rgba(255,252,245,${curve(t, [6.5, .28, 6.6, 0])})`; x.fillRect(0, 0, 1600, 900); } }
    }, { w: 1600 });
    st.layer((x, t) => {
      // the raised shoulder in front of his chin once he has turned away
      if (t < CUT && t > 4.98) { const y = 150 * (1 - seg(t, 4.98, 5.07)); poly(x, '#0b0b10', [[640, 600 + y], [690, 524 + y], [726, 478 + y], [768, 506 + y], [812, 556 + y], [852, 606 + y], [860, 720 + y], [700, 720 + y]]); }
      // REC and the corners of the viewfinder
      if (t > .92) {
        const k = curve(t, [.92, 1.1, 1.0, 1]); x.save(); x.translate(800, 450); x.scale(k, k); x.translate(-800, -450); x.strokeStyle = x.fillStyle = '#ffffff'; x.shadowColor = 'rgba(235,250,255,.75)'; x.shadowBlur = 7; x.lineWidth = 14.5; x.lineCap = 'butt'; x.lineJoin = 'miter';
        if (t > .99) for (const [a, b, c, d, e, f] of [[27, 160, 36, 36, 143, 33], [1443, 31, 1568, 41, 1574, 161], [30, 737, 31, 864, 143, 867], [1571, 737, 1569, 861, 1442, 868]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.lineTo(e, f); x.stroke(); }
        x.shadowBlur = 5; x.font = '800 56px Sans'; x.textAlign = 'left'; x.fillText('REC', 73, 117); x.restore();
      }
    }, { w: 1600, gain: 1.35 });
    const front = -2.6, table = plane(16 * (V - front) / V, 9 * (V - front) / V, tex(desk, { mips: false }), { unlit: 1, cut: .4 }); table.position.z = front; scene.add(table);
    const C = new Cubes(6000, { unlit: 1 }), wind = new Cubes(80, { unlit: 1 }); scene.add(C, wind); for (const k of ['armR', 'armL']) scene.add(J[k]);
    const goal = new THREE.Vector3(), world = (X, Y, z) => goal.set((X - 800) / 100 * (V - z) / V, (450 - Y) / 100 * (V - z) / V, z);
    const A = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), N = new THREE.Vector3(), M4 = new THREE.Matrix4();
    /** A lower arm that points at the lens: glove centre at (X, Y), size g on screen, the sleeve leaves towards the shoulder. */
    const reach = (k, X, Y, g, roll, z, sx, sy, len) => {
      world(X, Y, z); A.set(-goal.x, -goal.y, V - goal.z).normalize(); A.x -= sx; A.y += sy; A.normalize();
      const r = roll * Math.PI / 180; R.set(Math.cos(r), Math.sin(r), 0); R.addScaledVector(A, -R.dot(A)).normalize(); U.copy(A).negate(); N.crossVectors(R, U);
      J[k].quaternion.setFromRotationMatrix(M4.makeBasis(R, U, N)); const m = .9 * g / 100 * (V - z) / V / .25; J[k].scale.set(m, m * len, m); J[k].position.copy(goal).addScaledVector(A, -10 / 16 * m * len);
    };
    // every mob leaves a puff of white pixels behind
    const PUFFS = CROWD.flatMap(([model, , X, Y, tall, , depth, , gone], i) => [1].map(j => { const p = world(X + (hash(i, j, 81) - .5) * 120, Y - Math.min(tall, 420) * (.15 + .3 * j), depth + .4); return { p: [p.x, p.y, p.z], v: [(hash(i, j, 82) - .5) * 1.2, .5 + hash(i, j, 83), 0], size: (60 + 50 * hash(i, j, 84)) / 100 * (V - depth) / V, at: gone - .06 + .03 * j, life: .42 }; }));
    { const p = world(1190, 262, -7); PUFFS.push({ p: [p.x, p.y, p.z], v: [.4, .5, 0], size: 1.2, at: 2.75, life: .9 }); }
    const GLOVE = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat({ tint: [.82, .84, .92] })); scene.add(m); return m; });
    return t => {
      const one = t < CUT; for (const k of ['body', 'legR', 'legL', 'armR', 'armL']) J[k].visible = one; GLOVE.forEach(m => { m.visible = !one; });
      cam.fov = 2 * Math.atan(4.5 / V) * 180 / Math.PI; cam.position.set(0, 0, V); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
      let [hx, chin, hw, tilt, pitch, turn] = pick(HEAD, 7, Math.min(t, CUT)), [lx, ly, lg, lr, rx, ry, rg, rr] = pick(HANDS, 9, Math.min(t, CUT));
      const k = zoomTop(t), at = (X, Y) => [800 + (X - 800) * k, 450 + (Y - 450) * k];
      if (!one) { [hx, chin] = at(515 + curve(t, [5.167, 6, 5.5, 0]), curve(t, [5.167, 306, 5.5, 296, 8.35, 294])); hw = 84 * k; tilt = curve(t, [5.167, -8, 5.9, -8, 6.07, -14]); pitch = curve(t, [5.167, -34, 5.9, -38, 6.07, -54]); turn = curve(t, [5.2, 22, 5.87, 24, 6.07, -12, 8.35, -8]); [lx, ly] = at(436, 372); [rx, ry] = at(curve(t, [6.35, 628, 6.47, 645, 8.35, 640]), curve(t, [6.35, 308, 6.47, 225, 6.8, 250, 7.2, 305])); lg = rg = 36 * k; lr = -20; rr = 15; }
      const s = hw / 50, u = s / 16, z = -4 * u, w = (V - z) / V, lean = 0, sy = 1;
      G.scale.set(s, s * sy, s); G.rotation.set(lean, 0, 0); G.position.set((hx - 800) / 100 * w, (450 - chin) / 100 * w - 24 * u * sy, z);
      G.position.y += 24 * u * sy * (1 - Math.cos(lean)); G.position.z -= 24 * u * sy * Math.sin(lean);
      G.set({ turn: [0, one ? turn * (t > 4.85 ? .8 : .12) : turn, 0], legR: [0, 0, 2, 0], legL: [0, 0, 2, 0], head: [pitch + 2 * Math.sin(t * 5.3), (one ? turn * (t > 4.85 ? .2 : .88) : 0) + 3 * Math.sin(t * 3.7), tilt + (t > 1 && t < 3.6 ? 2.5 * Math.sin(t * 6.1) : 0)], lid: Math.abs(t - 4.47) < .035 || Math.abs(t - .62) < .02 ? 1 : 0 });
      for (const [n, X, Y, g, roll, side] of [['armR', lx, ly, lg, lr, -1], ['armL', rx, ry, rg, rr, 1]]) {
        const bob = one && t > 1.07 && t < 3.6 ? 6 * Math.sin(t * 9 + side) : 0, sx = clamp((800 + side * 170 - X) / 420, -.9, .9), down = clamp((720 - Y) / 480, .05, .65);
        if (one) reach(n, X, Y + bob, g, roll, 3, sx, down, 1.05); else { const q = GLOVE[side > 0 ? 1 : 0], p = world(X, Y, z + 1); q.position.copy(p); q.scale.setScalar(g / 100 * (V - z - 1) / V); q.rotation.set(.7, side * .4 + .1 * Math.sin(t * 4), roll * .02); }
      }
      for (const m of [G.F.M.white, G.F.M.iris]) setMat(m, { glow: t < .8 ? 0 : .14, glowTint: [1.1, 1.2, 1.3] }); setMat(G.F.M.white, { tint: [3, 1.3, 1.1] });
      C.begin(); if (one) smoke(C, t, PUFFS, cam, { life: .5, col: [.42, .36, .42] }); C.end();
      table.visible = one && t > .8;
      mobs.forEach((m, i) => {
        let [model, , X, Y, tall, born, depth, red, gone, turnY = 0, roll = 0] = CROWD[i], e = t - born; m.visible = one && e >= 0 && t < gone; if (!m.visible) return; if (i === 10) [X, Y] = pick(HOP, 3, t);
        const sc = tall / 100 * (V - depth) / V / m.tall, p = world(X, Y + curve(e, [0, 50, .2, -8, .32, 0]), depth); m.position.set(p.x, p.y - (roll ? 0 : m.low * sc), p.z); m.scale.setScalar(sc * curve(e, [0, .75, .15, 1.04, .25, 1])); m.rotation.set(model === PH[0] ? -.3 : model === ZO[0] ? .05 : 0, turnY + (800 - X) / 2600 + .07 * Math.sin(t * 2 + i), roll + (t > red ? .18 * seg(t, red, gone) * (i % 2 ? 1 : -1) : 0)); m.m.flash(t >= red ? (i === 12 ? .4 : .74) : 0, [1.02, .13, .08]);
      });
      // the rings of wind around the breeze: flat white bars that shift from picture to picture
      wind.begin(); if (one && t > 3.38 && t < 4.78) for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
        const step = Math.floor(t * 10), h = (n) => hash(i, j, n, step), y = [660, 694, 728, 768, 802][j], w = 60 + 120 * h(1), X = 1240 + i * 105 + 50 * h(2) - j * 6, z = -5 + (i % 2) * .6, p = world(X, y + 6 * h(3), z), k = (V - z) / V / 100, g = t > 4.63 ? [1.0, .55, .6] : [.66, .66, .74]; if (h(4) < .12) continue;
        wind.put([p.x, p.y, p.z], [w * k, (9 + 7 * h(5)) * k, .3], [0, 0, 0], g.map(v => v * (.75 + .45 * h(6))));
      } wind.end();
      // light: a dim wooden room, cold light from the left and pink light from the right on the face
      const dim = one ? curve(t, [0, .5, .77, .55, .87, 1]) : .9;
      st.ambient = one ? [[.36 * dim, .36 * dim, .48 * dim], [.2 * dim, .16 * dim, .14 * dim]] : [[.3, .26, .28], [.18, .13, .1]]; st.sun = { dir: [.1, .5, .9], at: [0, 0, 0], size: 14, col: [.47 * dim, .42 * dim, .44 * dim], soft: .03, far: 60 }; st.rim = one ? [.012, .012, .02] : [.04, .05, .1];
      st.points = one ? [{ pos: [-4.5 * w, -1, 1.5], col: [.15, .55, 1], k: t < .8 ? .8 : 4.6 * dim, r: 9 }, { pos: [3.2 * w, -1.8, .8], col: [1, .15, .4], k: t < .8 ? .2 : 5 * dim, r: 7 }] : []; st.fog = null; st.lens.size = 0;
      const hit = t >= 6.53 ? Math.exp(-(t - 6.53) * 9) : 0;
      Object.assign(st.post, { bloom: .22 + hit * .5, thr: .93, vig: one ? .35 : .3, vigR: .3, tone: 0, grain: .015, sat: 1.02, exposure: one ? curve(t, [0, .66, .77, .7, .87, 1]) : 1, contrast: 1, chroma: t < .8 ? .003 : .0009 + .008 * hit, zoom: t > .8 && t < .87 ? .12 : 0 });
    };
  }
};
