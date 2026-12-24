// Long film 2, 0-8.35: the hero films himself (face filling the lens with scan lines, fast zoom out, REC frame, a red "70", mobs crowding in
// behind him that turn red and vanish), hard cut to a steep view of the room with a carpet of drops and a giant white "200".
// Numbers are pixels of a 1600 x 900 picture; t = film time.
import { THREE, Mob, img, draw, curve, seg, mix, hash, noise } from '../index.js';
import { gentleman } from '../parts/people.js';
import { homography, quad, tiles } from '../parts/film2.js';

const V = 16.79, CUT = 5.2;
// the head: [time, middle, chin, width, tilt, pitch, turn]
const HEAD = [0, 805, 652, 955, 0, 0, 0, .77, 805, 652, 955, 0, 0, 0, .83, 808, 545, 445, 0, 0, 0, .9, 808, 527, 362, 0, 0, 0, .97, 795, 528, 342, 0, 0, 0, 1.07, 797, 522, 318, 0, 0, 0, 1.33, 797, 518, 312, 1, 0, 0, 1.6, 797, 515, 318, -2, 0, 0, 1.73, 786, 500, 300, 0, -6, 0, 1.87, 800, 505, 310, 0, 0, 0, 2.13, 797, 525, 315, 2, 4, 0, 2.67, 795, 520, 315, -3, 0, 0, 2.93, 805, 515, 312, 3, 0, 0, 3.45, 801, 518, 321, 0, 0, 0, 3.6, 800, 520, 320, 0, 0, 0, 3.73, 800, 505, 300, 26, 8, -16, 4.0, 815, 530, 300, 4, 30, 0, 4.27, 800, 530, 300, -4, 28, 0, 4.36, 797, 515, 318, 0, 0, 0, 4.73, 797, 515, 318, 2, 0, 0, 4.87, 800, 505, 312, 6, 4, 42, 5.07, 850, 480, 290, 0, 8, 88, 5.2, 700, 530, 300, -4, 14, 62];
// gloves: [time, left x, left y, right x, right y, how much closer to the lens than the face]
const HANDS = [0, 330, 1300, 1300, 1300, 1.2, .77, 330, 1250, 1300, 1250, 1.3, .83, 430, 800, 1175, 800, 1.5, .97, 425, 690, 1185, 690, 1.55, 1.07, 425, 652, 1188, 646, 1.55, 1.2, 440, 650, 1180, 650, 1.55, 1.33, 432, 572, 1178, 682, 1.55, 1.47, 420, 560, 1215, 620, 1.55, 1.67, 425, 540, 1185, 548, 1.55, 1.73, 500, 400, 1105, 400, 1.3, 1.87, 458, 425, 1180, 425, 1.3, 2.0, 437, 530, 1180, 530, 1.45, 2.13, 325, 710, 1270, 715, 1.4, 2.4, 190, 695, 1358, 710, 1.35, 2.67, 240, 690, 1340, 700, 1.35, 2.93, 380, 640, 1212, 620, 1.5, 3.2, 345, 567, 1262, 575, 1.45, 3.47, 425, 765, 1190, 755, 1.45, 3.6, 425, 762, 1190, 752, 1.45, 3.73, 550, 445, 1070, 460, 1.2, 4.0, 575, 430, 1075, 460, 1.2, 4.27, 565, 450, 1090, 470, 1.2, 4.34, 430, 665, 1180, 680, 1.45, 4.53, 420, 660, 1180, 680, 1.45, 4.8, 490, 660, 1195, 660, 1.45, 5.07, 510, 755, 1100, 700, 1.3, 5.2, 310, 730, 900, 760, 1.3];
const pick = (tab, n, t) => Array.from({ length: n - 1 }, (_, i) => curve(t, tab.flatMap((v, j) => j % n === 0 ? [v, tab[j + i + 1]] : [])));
// mobs behind him: [model, picture, x, y of the feet, height on screen, comes at, depth, turns red at, gone at]
const Z = ['geometry.zombie.v1.8', 'entity/zombie/zombie'], S = ['geometry.skeleton.v1.8', 'entity/skeleton/skeleton'], PIG = ['geometry.pig.v1.8', 'entity/pig/pig'], W = ['geometry.villager.witch.v1.8', 'entity/witch'], EN = ['geometry.enderman.v1.8', 'entity/enderman/enderman'], CR = ['geometry.creeper.v1.8', 'entity/creeper/creeper'], BL = ['geometry.blaze', 'entity/blaze'], SP = ['geometry.spider.v1.8', 'entity/spider/spider'];
const CROWD = [[...S, 205, 800, 455, 1.8, -9, 4.15, 4.45], [...S, 372, 870, 590, 1.84, -10, 4.2, 4.5], [...Z, 190, 790, 340, 2.02, -7, 3.9, 4.25], [...Z, 290, 900, 390, 2.25, -5, 4.15, 4.45], [...PIG, 215, 905, 290, 2.45, -4, 3.87, 4.2], [...EN, 468, 1190, 800, 2.95, -11, 4.25, 4.55], [...S, 605, 800, 360, 2.6, -12, 4.25, 4.55], [...W, 1185, 830, 370, 3.0, -9, 4.3, 4.6], [...PIG, 1350, 690, 250, 2.9, -7, 4.2, 4.55], [...BL, 1425, 800, 330, 3.2, -8, 4.35, 4.65], [...SP, 1330, 830, 200, 3.4, -5, 4.3, 4.6], [...CR, 1215, 900, 360, 3.55, -6, 4.4, 4.7]];
const LOOT = 'rotten_flesh bone string gunpowder feather ender_pearl arrow iron_ingot spider_eye beef_raw porkchop_raw chicken_raw slimeball emerald leather egg gold_ingot mutton_raw rabbit_hide fish_raw blaze_rod'.split(' ');

export default {
  title: 'L2 Selfie mit 70 und 200', group: 'Film 2', w: 1920, h: 1080, fps: 30, dur: 8.35, gap: .5, samples: 14, shutter: .45, clear: true, sans: [800], text: { a: '70', b: '200' },
  geo: ['entity/zombie', 'entity/skeleton', 'entity/pig', 'entity/witch', 'entity/villager', 'entity/enderman', 'entity/creeper', 'entity/blaze', 'entity/spider'],
  img: [...LOOT.map(n => 'items/' + n), 'blocks/planks_spruce', 'blocks/planks_oak', 'blocks/planks_big_oak', 'blocks/bookshelf', 'blocks/log_big_oak', 'blocks/azalea_leaves_flowers', 'blocks/lantern', 'blocks/chain1', 'blocks/jukebox_top', 'blocks/noteblock', ...new Set([Z, S, PIG, W, EN, CR, BL, SP].map(m => m[1]))],
  sound: [{ t: 0, syn: 'shine', vol: .3 }, { t: .78, syn: 'whoosh', dur: .3, vol: .8 }, { t: .93, id: 'random.click', vol: .6 }, { t: 1.0, id: 'random.click', vol: .5, pitch: 1.3 }, { t: 1.8, syn: 'boom', vol: .8 }, { t: 1.8, syn: 'hit', vol: .8 }, ...[2.0, 2.2, 2.4, 2.67, 2.9, 3.1, 3.33, 3.6].map((t, i) => ({ t, id: 'random.pop', vol: .45, pitch: .8 + i * .07 })), { t: 2.1, id: 'mob.zombie.say', vol: .35 }, { t: 2.5, id: 'mob.skeleton.say', vol: .3 }, { t: 3.87, id: 'game.player.hurt', vol: .4, pitch: .8 }, { t: 4.13, id: 'game.player.hurt', vol: .4, pitch: .9 }, { t: 4.25, id: 'random.pop', vol: .6, pitch: .6 }, { t: 4.5, id: 'random.pop', vol: .6, pitch: .7 }, { t: 5.2, syn: 'whoosh', dur: .2, vol: .6 }, { t: 5.3, id: 'random.pop', vol: .4 }, { t: 6.45, syn: 'whoosh', dur: .15, vol: .5 }, { t: 6.53, syn: 'boom', vol: 1 }, { t: 6.55, id: 'random.click', vol: .7, pitch: .7 }],
  async make({ stage: st, scene, cam }) {
    const G = gentleman(), J = G.joint; scene.add(G);
    const mobs = CROWD.map(c => { const m = new Mob(c[0], c[1].replace('entity/', '')), g = new THREE.Group(); g.add(m); g.m = m; scene.add(g); const box = new THREE.Box3().setFromObject(m); g.tall = box.max.y - box.min.y; g.low = box.min.y; if (c[0] === Z[0]) m.rot('rightarm', -70).rot('leftarm', -70); return g; });
    const unit = [0, 0, 100, 100], face = (x, pic, q, nu, nv, shade) => { const H = homography(unit, q); tiles(x, H, img(pic), 0, 0, 100, 100, nu, nv); if (shade) quad(x, H, 0, 0, 100, 100, shade); };
    const poly = (x, c, pts) => { x.fillStyle = c; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.fill(); };
    const glow = (x, X, Y, r, c) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, c); g.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.fillRect(X - r, Y - r, 2 * r, 2 * r); };
    // the wooden room of the selfie (with 100 px of margin)
    const cabin = draw(1800, 1100, x => {
      x.translate(100, 100); poly(x, '#1d0f0a', [[-100, -100], [1700, -100], [1700, 1000], [-100, 1000]]);
      face(x, 'blocks/planks_spruce', [-100, -100, 1700, -100, 880, 250, 520, 190], 14, 9, 'rgba(10,4,2,.42)');
      face(x, 'blocks/planks_spruce', [-100, -100, 520, 190, 520, 690, -100, 900], 7, 10, 'rgba(10,4,2,.45)');
      face(x, 'blocks/planks_big_oak', [640, 240, 1700, -100, 1700, 820, 640, 640], 13, 11, 'rgba(10,4,2,.18)');
      poly(x, 'rgba(8,4,2,.9)', [[590, 130], [880, -20], [920, 0], [600, 160]]); // beam
      face(x, 'blocks/log_big_oak', [498, 110, 596, 130, 596, 660, 498, 690], 2, 9, 'rgba(20,8,2,.2)');
      face(x, 'blocks/bookshelf', [594, 205, 660, 218, 660, 560, 594, 575], 1, 6, 'rgba(10,4,2,.25)');
      poly(x, '#0c0605', [[110, 330], [150, 250], [230, 195], [330, 205], [390, 290], [420, 300], [420, 600], [500, 640], [500, 760], [40, 800], [60, 560], [110, 530]]); // cave
      x.imageSmoothingEnabled = false;
      for (let i = 0; i < 130; i++) { const a = 1400 + hash(i, 1) * 230, b = 210 + hash(i, 2) * 340; if ((a - 1520) ** 2 / 130 ** 2 + (b - 375) ** 2 / 180 ** 2 > 1) continue; x.drawImage(img('blocks/azalea_leaves_flowers'), a - 24, b - 24, 48, 48); } poly(x, 'rgba(6,4,6,.35)', [[1390, 190], [1660, 190], [1660, 560], [1390, 560]]);
      x.fillStyle = '#2c3a1a'; x.fillRect(1528, 540, 22, 100);
      for (let k = 0; k < 3; k++) face(x, 'blocks/planks_big_oak', [1280 + k * 80, 760 - k * 58, 1700, 760 - k * 58, 1700, 820 - k * 58, 1280 + k * 80, 820 - k * 58], 5, 1, `rgba(110,20,20,${.35 + k * .08})`);
      x.drawImage(img('blocks/chain1'), 0, 0, 16, 16, 5, 40, 90, 170); x.drawImage(img('blocks/chain1'), 0, 0, 16, 16, 5, 210, 90, 170);
      glow(x, 30, 455, 260, 'rgba(255,150,50,.5)'); x.drawImage(img('blocks/lantern'), 0, 2, 6, 9, -10, 395, 78, 115);
      poly(x, '#1c6470', [[205, 735], [370, 730], [430, 822], [200, 800]]); poly(x, '#3aa0ac', [[205, 735], [370, 730], [380, 752], [205, 756]]); // the teal block
      face(x, 'blocks/planks_big_oak', [-100, 750, 520, 850, 520, 1000, -100, 1000], 7, 3, 'rgba(8,3,2,.45)'); face(x, 'blocks/planks_big_oak', [520, 850, 1700, 770, 1700, 1000, 520, 1000], 12, 3, 'rgba(8,3,2,.4)');
      for (let i = 0; i < 80; i++) poly(x, i % 3 ? '#5a1410' : '#8a2418', [[520 + hash(i, 3) * 130, 820 + hash(i, 4) * 50], [540 + hash(i, 3) * 130, 812 + hash(i, 4) * 50], [534 + hash(i, 3) * 130, 836 + hash(i, 4) * 50]]);
      glow(x, 800, 250, 900, 'rgba(255,150,70,.07)'); const g = x.createRadialGradient(800, 430, 300, 800, 450, 1050); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g; x.fillRect(-100, -100, 1800, 1100);
    });
    // the room from above and the carpet of drops
    const sprite = (x, n, X, Y, s, a, flat = .72) => { const p = img('items/' + n); x.save(); x.translate(X, Y); x.scale(1, flat); x.rotate(a); x.imageSmoothingEnabled = false; x.drawImage(p, -s / 2, -s / 2, s, s); x.restore(); };
    const CARPET = [[445, 418], [700, 425], [905, 435], [1010, 485], [1245, 565], [1320, 720], [1300, 960], [230, 960], [120, 800], [40, 700], [190, 560], [360, 520]], inside = (X, Y) => { let k = false; for (let i = 0, j = CARPET.length - 1; i < CARPET.length; j = i++) { const [a, b] = CARPET[i], [c, d] = CARPET[j]; if (b > Y !== d > Y && X < a + (c - a) * (Y - b) / (d - b)) k = !k; } return k; };
    const HOT = []; for (let i = 0; HOT.length < 46; i++) { const X = 120 + hash(i, 21) * 1150, Y = 470 + hash(i, 22) * 420; if (inside(X, Y)) HOT.push([LOOT[hash(i, 23) * LOOT.length | 0], X, Y, 50 + (Y - 450) * .09, hash(i, 24) * 6.3]); }
    const hall = draw(1800, 1100, x => {
      x.translate(100, 100); face(x, 'blocks/planks_oak', [-100, -100, 1700, -100, 1700, 1000, -100, 1000], 17, 15, 'rgba(30,10,4,.3)');
      face(x, 'blocks/planks_big_oak', [-100, -100, 415, -100, 415, 320, -100, 700], 7, 11, 'rgba(8,3,2,.4)');
      face(x, 'blocks/planks_big_oak', [415, -100, 1120, -100, 1100, 330, 415, 260], 11, 8, 'rgba(8,3,2,.12)'); face(x, 'blocks/planks_big_oak', [1340, -100, 1700, -100, 1700, 360, 1320, 340], 6, 8, 'rgba(8,3,2,.2)');
      face(x, 'blocks/planks_big_oak', [1500, 240, 1700, 100, 1700, 1000, 1440, 620], 4, 12, 'rgba(8,3,2,.3)');
      poly(x, '#8b8a94', [[1190, -100], [1350, -100], [1315, 265], [1122, 245]]); x.strokeStyle = '#7a5a48'; x.lineWidth = 7; for (const s of [[1160, 120, 1335, 135], [1262, -60, 1215, 255]]) { x.beginPath(); x.moveTo(s[0], s[1]); x.lineTo(s[2], s[3]); x.stroke(); }
      face(x, 'blocks/log_big_oak', [1095, -100, 1160, -100, 1125, 340, 1062, 330], 1, 8, 'rgba(8,3,2,.15)');
      poly(x, '#0b0708', [[495, 66], [695, 92], [695, 152], [495, 122]]); poly(x, '#0b0708', [[552, 135], [662, 148], [662, 222], [552, 208]]);
      face(x, 'blocks/planks_big_oak', [430, 196, 930, 262, 940, 330, 420, 262], 10, 1, 'rgba(8,3,2,.15)'); face(x, 'blocks/planks_big_oak', [420, 262, 940, 330, 930, 372, 420, 300], 10, 1, 'rgba(8,3,2,.5)');
      face(x, 'blocks/planks_big_oak', [840, 320, 935, 332, 935, 430, 840, 415], 2, 2, 'rgba(8,3,2,.3)'); face(x, 'blocks/planks_big_oak', [210, 335, 345, 300, 405, 420, 260, 465], 2, 2, 'rgba(8,3,2,.55)');
      face(x, 'blocks/planks_oak', [1022, 290, 1375, 335, 1360, 385, 1000, 340], 6, 1, ''); glow(x, 1180, 380, 300, 'rgba(255,190,120,.16)'); face(x, 'blocks/jukebox_top', [1045, 300, 1190, 318, 1175, 372, 1030, 352], 1, 1, 'rgba(60,10,8,.25)'); face(x, 'blocks/noteblock', [1192, 322, 1325, 338, 1315, 392, 1180, 372], 1, 1, 'rgba(60,20,8,.2)');
      face(x, 'blocks/planks_oak', [1010, 350, 1365, 395, 1355, 500, 1005, 455], 6, 2, 'rgba(30,8,2,.35)');
      glow(x, 1295, 280, 240, 'rgba(255,170,70,.35)'); x.drawImage(img('blocks/lantern'), 0, 2, 6, 9, 1262, 228, 62, 93); for (let k = 0; k < 3; k++) x.drawImage(img('blocks/chain1'), 0, 0, 16, 16, 1290 + k * -6 + 28, 150 - k * 90, 44, 92);
      // carpet: thousands of red rods, then the other drops
      poly(x, 'rgba(120,20,10,.75)', CARPET);
      for (let i = 0; i < 9000; i++) { const X = 40 + hash(i, 1) * 1290, Y = 418 + hash(i, 2) * 540; if (!inside(X, Y)) continue; x.save(); x.translate(X, Y); x.rotate(hash(i, 3) * 3.14); x.fillStyle = ['#d92c14', '#f0471c', '#a81c0e', '#c8361a', '#e8601e'][i % 5]; const s = .7 + (Y - 400) * .0014; x.fillRect(-11 * s, -3.2 * s, 22 * s, 6.4 * s); x.fillStyle = 'rgba(40,0,0,.45)'; x.fillRect(-11 * s, 3.2 * s, 22 * s, 3 * s); x.restore(); }
      for (let i = 0; i < 360; i++) { const X = 90 + hash(i, 11) * 1200, Y = 440 + hash(i, 12) * 500; if (!inside(X, Y)) continue; const s = 40 + (Y - 450) * .08, n = LOOT[hash(i, 13) * LOOT.length | 0], a = hash(i, 14) * 6.3; x.globalAlpha = .5; x.fillStyle = '#200604'; x.beginPath(); x.ellipse(X + 4, Y + 8, s * .36, s * .18, 0, 0, 7); x.fill(); x.globalAlpha = 1; sprite(x, n, X, Y, s, a); }
      const g = x.createRadialGradient(750, 520, 300, 750, 500, 1050); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.4)'); x.fillStyle = g; x.fillRect(-100, -100, 1800, 1100);
    });
    const zoomTop = t => 1 + .05 * seg(t, CUT, 8.35, 'linear');
    st.layer((x, t) => {
      x.imageSmoothingEnabled = true;
      if (t < CUT) {
        const hw = pick(HEAD, 7, t)[2], k = hw > 340 ? 1 + (hw / 318 - 1) * .5 : 1 + .008 * Math.sin(t * 1.7);
        x.save(); x.translate(800, 440); x.scale(k, k); x.translate(-800, -440); if (hw > 340) x.filter = `blur(${x.canvas.width / 1600 * Math.min(6, (hw - 320) / 90)}px)`; x.drawImage(cabin, -100, -100); x.restore();
        // the phantom swoops in from the right
        const e = curve(t, [2.6, 0, 2.87, 1]); if (e > 0 && t < 4.55) { x.save(); x.translate(mix(1850, 1215, e), mix(250, 352, e) + 6 * Math.sin(t * 8)); x.rotate(-.13); const red = t > 4.13 && t < 4.3 ? 1 : 0, p = (c, pts) => poly(x, c, pts); p(red ? '#c8302a' : '#4a5296', [[-260, 42], [-90, -8], [-90, 12], [-255, 60]]); p(red ? '#c8302a' : '#4a5296', [[90, -8], [270, -30], [275, -12], [90, 14]]); p('#8a92b8', [[-260, 42], [-90, 6], [-90, 12], [-255, 60]]); p('#8a92b8', [[90, 8], [272, -20], [275, -12], [90, 14]]); p(red ? '#a82420' : '#333a78', [[-92, -26], [92, -30], [96, 30], [-88, 36]]); p('#5a3f86', [[-60, 30], [60, 26], [50, 52], [-50, 56]]); x.fillStyle = '#7dff4a'; x.fillRect(-12, -10, 28, 13); x.fillRect(48, -14, 28, 13); x.restore(); }
        // what the mobs leave behind, and the drops on the table at the end
        for (let i = 0; i < 64; i++) { const born = 4.2 + hash(i, 31) * .6; if (t < born) continue; const right = i % 2, X = right ? 1040 + hash(i, 32) * 520 : 130 + hash(i, 32) * 420, Y = 740 + hash(i, 33) * 110, e = Math.min(1, (t - born) / .25); if (t < 4.95 && i % 4 > 1) continue; sprite(x, LOOT[hash(i, 34) * LOOT.length | 0], X, mix(Y - 180, Y, e * e), 74, hash(i, 35) * 6, 1); }
      } else {
        const k = zoomTop(t); x.save(); x.translate(800, 450); x.scale(k, k); x.translate(-800, -450); x.drawImage(hall, -100, -100);
        HOT.forEach(([n, X, Y, s, a], i) => sprite(x, n, X + Math.sin(t * 5 + i) * 2.5, Y + Math.cos(t * 4.3 + i * 2) * 2.5, s, a + Math.sin(t * 3 + i) * .05));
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
      if (t >= 1.8 && t < 1.93) { x.fillStyle = `rgba(230,235,255,${curve(t, [1.8, .42, 1.87, .22, 1.93, 0])})`; x.fillRect(0, 0, 1600, 900); }
      // 70
      if (t >= 1.83 && t < 2.55) { const e = t - 1.83; big(x, this.text.a, 803, 455, curve(e, [0, 900, .04, 690, .1, 750, .17, 715]), '#e3141c', curve(e, [0, .8, .05, 1, .2, .9, .3, .68, .5, .5, .64, .25, .72, 0]), 'rgba(255,255,255,.5)'); }
      // REC and the corners of the viewfinder
      if (t > .92) {
        const k = curve(t, [.92, 1.1, 1.0, 1]); x.save(); x.translate(800, 450); x.scale(k, k); x.translate(-800, -450); x.strokeStyle = x.fillStyle = '#fbfdff'; x.shadowColor = 'rgba(220,235,255,.8)'; x.shadowBlur = 8; x.lineWidth = 14; x.lineCap = x.lineJoin = 'round';
        if (t > .99) for (const [a, b, u, v] of [[30, 30, 1, 1], [1575, 30, -1, 1], [30, 868, 1, -1], [1575, 868, -1, -1]]) { x.beginPath(); x.moveTo(a, b + v * 128); x.lineTo(a, b); x.lineTo(a + u * 112, b); x.stroke(); }
        x.font = '800 58px Sans'; x.textAlign = 'left'; x.fillText('REC', 70, 117); x.restore();
      }
      // 200
      if (t >= 6.5) { const w = curve(t, [6.5, 2700, 6.53, 2350, 6.6, 1700, 6.67, 1420, 6.73, 1325, 7.13, 1345, 7.53, 1372, 8.13, 1405, 8.27, 1398, 8.34, 1210]); big(x, this.text.b, 800, 453, w, '#f1f4f2', curve(t, [6.5, .65, 6.6, 1]), 'rgba(20,10,5,.55)'); if (t < 6.6) { x.fillStyle = `rgba(255,252,245,${curve(t, [6.5, .28, 6.6, 0])})`; x.fillRect(0, 0, 1600, 900); } }
    }, { w: 1600 });
    const twist = new THREE.Quaternion(), down = new THREE.Vector3(0, -1, 0), goal = new THREE.Vector3(), from = new THREE.Vector3(), dir = new THREE.Vector3(), world = (X, Y, z) => goal.set((X - 800) / 100 * (V - z) / V, (450 - Y) / 100 * (V - z) / V, z);
    /** Arm so that the glove lands on the screen point. */
    const reach = (k, X, Y, zg) => { world(X, Y, zg); G.updateWorldMatrix(true, true); J[k].parent.worldToLocal(goal); from.set((k === 'armR' ? -6 : 6) / 16, 10 / 16, 0); dir.copy(goal).sub(from).normalize(); J[k].quaternion.setFromUnitVectors(down, dir); J[k].position.copy(goal).addScaledVector(dir, -8 / 16); J[k].quaternion.multiply(twist.setFromAxisAngle(down, k === 'armR' ? .55 : -.55)); };
    return t => {
      const one = t < CUT;
      cam.fov = 2 * Math.atan(4.5 / V) * 180 / Math.PI; cam.position.set(0, 0, V); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
      let [hx, chin, hw, tilt, pitch, turn] = pick(HEAD, 7, Math.min(t, CUT)), [lx, ly, rx, ry, near] = pick(HANDS, 6, Math.min(t, CUT));
      const k = zoomTop(t), at = (X, Y) => [800 + (X - 800) * k, 450 + (Y - 450) * k];
      if (!one) { [hx, chin] = at(518 + curve(t, [5.2, 6, 5.5, 0]), curve(t, [5.2, 305, 5.5, 292, 8.35, 290])); hw = 102 * k; tilt = -4; pitch = 8; turn = curve(t, [5.2, 30, 5.87, 30, 6.07, -8, 8.35, -4]); [lx, ly] = at(432, 376); [rx, ry] = at(curve(t, [6.35, 628, 6.47, 645, 8.35, 640]), curve(t, [6.35, 308, 6.47, 222, 6.8, 250, 7.2, 305])); near = 1; }
      const s = hw / 50, u = s / 16, z = -4 * u, w = (V - z) / V;
      const sy = one ? 1 : .72; G.scale.set(s, s * sy, s); G.rotation.set(one ? 0 : .7, 0, 0); G.position.set((hx - 800) / 100 * w, (450 - chin) / 100 * w - 24 * u * sy, z);
      if (!one) { G.position.y += 24 * u * sy * (1 - Math.cos(.7)); G.position.z -= 24 * u * sy * Math.sin(.7); }
      G.set({ turn: [0, turn, 0], armR: [0, 0, 10, 0], armL: [0, 0, 10, 0], legR: [0, 0, 2, 0], legL: [0, 0, 2, 0], head: [pitch + 2 * Math.sin(t * 5.3), 3 * Math.sin(t * 3.7), tilt + (t > 1 && t < 3.6 ? 2.5 * Math.sin(t * 6.1) : 0)], lid: Math.abs(t - 4.47) < .035 || Math.abs(t - .62) < .02 ? 1 : 0 });
      if (one) for (const [n, X, Y] of [['armR', lx, ly], ['armL', rx, ry]]) reach(n, X, Y + (t > 1.07 && t < 3.6 ? 7 * Math.sin(t * 9 + (n === 'armL' ? 2 : 0)) : 0), V - V / (1 + (near - 1) * .65) + z * .3);
      else { reach('armR', lx, ly, z + 1); reach('armL', rx, ry, z + 1); }
      G.gleam(t < .8 ? 0 : .12);
      mobs.forEach((m, i) => {
        const [, , X, Y, tall, born, depth, red, gone] = CROWD[i], e = t - born; m.visible = one && e >= 0 && t < gone; if (!m.visible) return;
        const sc = tall / 100 * (V - depth) / V / m.tall, p = world(X, Y + curve(e, [0, 60, .15, -10, .25, 0]), depth); m.position.set(p.x, p.y - m.low * sc, p.z); m.scale.setScalar(sc * curve(e, [0, .6, .13, 1.06, .22, 1])); m.rotation.set(0, (800 - X) / 2600 + .1 * Math.sin(t * 2 + i), t > red ? .25 * seg(t, red, gone) * (i % 2 ? 1 : -1) : 0); m.m.flash(t > red ? .75 : 0);
      });
      // light: a dim wooden room, cold light from the left and pink light from the right on the face
      const dim = one ? curve(t, [0, .5, .77, .55, .87, 1]) : .9;
      st.ambient = one ? [[.36 * dim, .36 * dim, .48 * dim], [.2 * dim, .16 * dim, .14 * dim]] : [[.5, .45, .45], [.3, .22, .18]]; st.sun = { dir: [.1, .5, .9], at: [0, 0, 0], size: 14, col: [.52 * dim, .47 * dim, .48 * dim], soft: .03, far: 60 }; st.rim = [.14, .18, .3];
      st.points = one ? [{ pos: [-4.5 * w, -1, 1.5], col: [.15, .55, 1], k: t < .8 ? .8 : 6 * dim, r: 9 }, { pos: [3.2 * w, -1.8, .8], col: [1, .15, .4], k: t < .8 ? .2 : 5 * dim, r: 7 }] : []; st.fog = null; st.lens.size = 0;
      const hit = t >= 6.53 ? Math.exp(-(t - 6.53) * 9) : 0;
      Object.assign(st.post, { bloom: .22 + hit * .5, thr: .93, vig: one ? .35 : .3, vigR: .3, tone: 0, grain: .015, sat: 1.02, exposure: one ? curve(t, [0, .66, .77, .7, .87, 1]) : 1, contrast: 1, chroma: t < .8 ? .0065 : .0025 + .008 * hit, zoom: t > .8 && t < .87 ? .12 : 0 });
    };
  }
};
