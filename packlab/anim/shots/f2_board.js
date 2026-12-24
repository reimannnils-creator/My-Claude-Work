// Long film 2, 15.70-28.20: the gentleman explains chances in a class room; pairs of mob and drop flick by on the green board while the number
// runs down, a riddle blows him away, a black hole with a question mark opens and the camera tips down. Room and board are painted flat in
// perspective, the figure and the mobs stand in front in 3D. Numbers are pixels of a 1600 x 900 picture, times are film times (T = t + 15.7).
import { THREE, Mob, sprite, img, draw, canvas, curve, seg, clamp, mix, hash, wobble, setMat, light } from '../index.js';
import { gentleman } from '../parts/people.js';
import { homography, at, quad, path, tiles, tinted, pix, greywall } from '../parts/film2.js';

const T0 = 15.7, V = 16.79, W = (X, Y, z = 0) => [(X - 800) / 100 * (V - z) / V, (450 - Y) / 100 * (V - z) / V, z]; // picture pixel -> world at depth z
const column = (a, n, k) => a.flatMap((v, i) => i % n === 0 ? [v, a[i + k]] : []);
const track2 = (rows) => { const n = rows[0].length, flat = rows.flat(), C = Array.from({ length: n - 1 }, (_, k) => column(flat, n, k + 1)); return t => C.map(c => curve(t, c)); };
// head: middle, chin, width, turn
const HEAD = track2([[15.7, 825, 418, 1340, 0], [15.733, 822, 416, 930, 0], [15.767, 822, 412, 690, 0], [15.833, 821, 408, 500, 0], [15.967, 818, 408, 388, 2], [16.1, 798, 437, 346, 4], [16.233, 810, 421, 329, 0], [16.63, 810, 421, 321, -3], [16.77, 806, 454, 321, 0], [16.9, 806, 437, 313, 2], [17.3, 806, 437, 313, 0], [17.57, 812, 412, 300, -3], [18.1, 798, 417, 304, 0], [18.23, 800, 420, 306, 0], [18.37, 792, 479, 317, 3], [18.6, 765, 437, 304, 5], [18.8, 722, 460, 310, 5], [19.0, 650, 487, 317, 6], [19.067, 541, 490, 317, 6], [19.1, 190, 722, 350, 10], [19.2, 70, 752, 315, 8], [19.3, 35, 748, 310, 6], [19.8, 2, 740, 310, 6], [20.23, 40, 725, 300, 10], [20.4, 112, 660, 245, 40], [20.53, 130, 655, 235, 115], [20.6, 128, 642, 222, 148], [21.0, 150, 612, 205, 152], [23.13, 122, 612, 208, 150], [23.2, 122, 612, 208, 150], [23.3, 70, 500, 225, 140], [23.4, -10, 440, 230, 110], [23.55, -60, 520, 230, 60], [23.75, -20, 640, 240, 20], [23.95, -80, 1200, 240, 0]]);
// where the gloves are: the one on the left of the picture (front view), then the other
const ARMS = track2([[15.83, 480, 880, 1120, 1020], [15.967, 529, 800, 1112, 867], [16.1, 546, 742, 1096, 825], [16.233, 583, 796, 1187, 671], [16.367, 583, 800, 1187, 612], [16.633, 587, 792, 1175, 604], [16.767, 546, 680, 1150, 725], [16.9, 537, 596, 1142, 712], [17.033, 570, 742, 1142, 712], [17.3, 570, 729, 1133, 712], [17.433, 596, 812, 1187, 583], [17.7, 600, 833, 1190, 556], [17.833, 579, 708, 1162, 667], [17.967, 546, 687, 1087, 779], [18.1, 546, 687, 1091, 779], [18.233, 583, 787, 1083, 779], [18.367, 587, 854, 1237, 571], [18.433, 587, 870, 1225, 562], [18.6, 587, 900, 1175, 542], [19.0, 470, 980, 1050, 592], [19.1, 0, 1000, 540, 780], [19.2, -130, 1000, 495, 775], [19.8, -130, 1000, 495, 775], [20.0, -130, 1000, 480, 850], [20.4, -100, 950, 230, 840], [20.53, 200, 860, 80, 620], [20.6, 205, 860, 55, 545], [21.0, 215, 880, 70, 560], [23.13, 205, 860, 45, 560], [23.2, 205, 860, 45, 560], [23.3, 120, 700, 100, 60], [23.4, 0, 700, 190, 300], [23.55, -100, 700, 150, 420], [23.75, 0, 750, 110, 520]]);
// board view: corners of the green field
const VIEW = track2([[19.067, 892, 75, 2162, 122, 2188, 812, 865, 830], [19.1, 372, 75, 1642, 122, 1668, 812, 345, 830], [19.2, 267, 75, 1537, 122, 1563, 812, 240, 830], [19.3, 228, 75, 1498, 122, 1524, 812, 201, 830], [19.8, 192, 75, 1462, 122, 1488, 812, 165, 830], [20.23, 188, 108, 1458, 118, 1484, 800, 162, 812], [20.333, 222, 130, 1425, 126, 1450, 797, 205, 800], [20.4, 270, 158, 1365, 140, 1390, 782, 255, 775], [20.467, 318, 190, 1340, 160, 1365, 778, 302, 762], [20.55, 345, 215, 1322, 172, 1348, 760, 335, 742], [21.0, 368, 222, 1308, 180, 1333, 755, 355, 735], [23.13, 372, 225, 1304, 184, 1328, 752, 360, 733], [23.27, 405, 205, 1260, 190, 1272, 720, 395, 710], [23.5, 445, 235, 1180, 235, 1180, 645, 445, 645], [26.6, 445, 235, 1180, 235, 1180, 645, 445, 645], [27.0, 417, 208, 1208, 208, 1208, 625, 417, 625], [27.3, 337, 168, 1297, 168, 1297, 708, 337, 708], [27.93, 333, 165, 1302, 165, 1302, 710, 333, 710]]);
// room behind the talk: shift of the picture
const PAN = [18.3, 0, 18.9, -100, 19.0, -116, 19.033, -132, 19.067, -235];
const TUMBLE = track2([[23.2, 128, 520, 208, 0], [23.267, 170, 262, 190, 4], [23.333, 120, 290, 196, 10], [23.4, 104, 300, 190, 44], [23.467, 120, 330, 180, 100], [23.533, 158, 545, 186, 182], [23.6, 345, 415, 180, 268], [23.667, 205, 225, 190, 332], [23.733, 160, 250, 190, 340], [23.8, 130, 900, 190, 346], [23.867, 130, 985, 190, 350], [24.3, 90, 1000, 190, 350]]);
const NUM = [[19.2, '100'], [20.6, '90'], [20.667, '78'], [20.733, '67'], [20.8, '56'], [20.933, '47'], [21.0, '38'], [21.067, '31'], [21.133, '25'], [21.267, '20'], [21.333, '16'], [21.4, '13'], [21.467, '10'], [21.6, '8,1'], [21.667, '6,3'], [21.733, '4,9'], [21.8, '3,8'], [21.933, '3,0'], [22.0, '2,3'], [22.067, '1,8'], [22.133, '1,3'], [22.267, '1,0'], [22.333, '0,78'], [22.4, '0,59'], [22.467, '0,45'], [22.6, '0,34'], [22.667, '0,25'], [22.733, '0,19'], [22.8, '0,14'], [22.93, '0,11'], [23.0, '0,08'], [23.067, '0,06'], [23.133, '0,05']];
// pairs: start, mob model, picture, height of the model in blocks, middle, height in the picture, drop, middle, size
const PAIRS = [[20.47, 'geometry.zombie.v1.8', 'entity/zombie/zombie', 2, 529, 427, 285, 'rotten_flesh', 1050, 400, 235],
  [20.92, 'geometry.skeleton.v1.8', 'entity/skeleton/skeleton', 2, 537, 432, 290, 'bone', 1063, 395, 200],
  [21.26, 'geometry.spider.v1.8', 'entity/spider/spider', 1, 522, 428, 118, 'string', 1075, 428, 205],
  [21.59, 'geometry.creeper.v1.8', 'entity/creeper/creeper', 1.62, 560, 455, 262, 'gunpowder', 1105, 408, 190],
  [21.92, 'geometry.enderman.v1.8', 'entity/enderman/enderman', 2.9, 579, 450, 510, 'ender_pearl', 1145, 385, 215],
  [22.26, 'geometry.blaze', 'entity/blaze', 1.8, 597, 408, 232, 'blaze_rod', 1198, 370, 235],
  [22.52, 'geometry.villager.witch.v1.8', 'entity/witch', 2.3, 604, 405, 385, 'glowstone_dust', 1208, 378, 230],
  [22.79, 'geometry.rabbit.v1.8', 'entity/rabbit/brown', .72, 604, 392, 190, 'rabbit_foot', 1233, 378, 215]];
const CHICKEN = track2([[18.367, 1212, 262, 45], [18.433, 1213, 245, 105], [18.5, 1200, 190, 430], [18.6, 1196, 128, 345], [18.8, 1167, 146, 340], [19.0, 1062, 183, 345], [19.067, 1000, 208, 345], [19.1, 733, 350, 345], [19.2, 640, 355, 345], [19.3, 600, 355, 345], [19.8, 560, 355, 345], [20.23, 556, 355, 340], [20.47, 540, 430, 260]]);
const EQUAL = track2([[18.6, 1508, 150, 70], [18.667, 1482, 165, 160], [18.8, 1462, 175, 152], [19.0, 1342, 208, 150], [19.067, 1262, 275, 148], [19.1, 1000, 372, 145], [19.2, 912, 380, 145], [19.3, 878, 385, 145], [19.8, 842, 390, 145], [20.23, 838, 390, 143], [20.47, 790, 425, 105], [21.0, 783, 425, 100], [23.13, 783, 425, 100], [23.5, 801, 408, 78]]);
const MEAT = track2([[19.067, 1650, 330, 240], [19.1, 1380, 350, 240], [19.2, 1280, 362, 240], [19.3, 1240, 365, 240], [19.8, 1200, 365, 240], [20.23, 1196, 365, 238], [20.47, 1060, 400, 190]]);
const PCT = track2([[19.2, 925, 655, 30], [19.267, 915, 660, 32], [19.3, 862, 672, 128], [19.367, 855, 680, 115], [20.23, 850, 680, 112], [20.47, 790, 632, 92], [21.0, 787, 635, 88], [23.13, 787, 635, 88], [23.5, 800, 567, 76]]);

export default {
  title: 'Tafel mit Countdown', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: 12.5, gap: .5, samples: 14, clear: true, shutter: .5,
  img: ['blocks/spruce_trapdoor', 'blocks/dark_oak_trapdoor', 'blocks/planks_big_oak', 'blocks/planks_spruce', 'blocks/barrel_side', 'blocks/concrete_white', 'blocks/calcite', ...['chicken_raw', ...PAIRS.map(p => p[7])].map(n => 'items/' + n), 'entity/chicken/chicken', ...PAIRS.map(p => p[2])],
  geo: ['entity/chicken', 'entity/zombie', 'entity/skeleton', 'entity/spider', 'entity/creeper', 'entity/enderman', 'entity/blaze', 'entity/villager', 'entity/witch', 'entity/rabbit'],
  sound: [{ t: .02, syn: 'whoosh', dur: .25, vol: .6 }, { t: 2.7, id: 'random.pop', vol: .7 }, { t: 2.75, id: 'mob.chicken.say', vol: .6 }, { t: 2.92, id: 'random.pop', vol: .7, pitch: 1.2 }, { t: 3.2, syn: 'whoosh', dur: .25, vol: .4 }, { t: 3.38, id: 'random.pop', vol: .6, pitch: 1.35 }, { t: 3.55, syn: 'hit', vol: .6 }, ...PAIRS.map((p, i) => ({ t: p[0] + .066 - T0, id: 'random.pop', vol: .6, pitch: .8 + i * .1 })), ...NUM.slice(1, -1).map(n => ({ t: n[0] - T0, syn: 'tick', vol: .45 })),
    { t: 6.9, syn: 'rise', dur: .5, vol: .7 }, { t: 7.44, syn: 'boom', vol: 1 }, { t: 7.47, id: 'game.player.hurt', vol: .6 }, { t: 7.76, id: 'random.pop', vol: .7, pitch: .7 }, { t: 9.8, id: 'random.fizz', vol: .45 }, { t: 9.8, syn: 'whoosh', dur: .35, vol: .4 }, { t: 10.5, syn: 'whoosh', dur: .25, vol: .5 }, { t: 11.08, id: 'random.pop', vol: .7, pitch: .9 }, { t: 12.22, syn: 'whoosh', dur: .28, vol: .8 }],
  async make({ stage: st, scene, cam }) {
    const P = gentleman(), J = P.joint; scene.add(P);
    const mobOf = (id, tx, H, o) => { const g = new THREE.Group(), m = new Mob(id, tx.replace('entity/', ''), o); m.position.y = -H / 2; g.add(m); g.H = H; g.m = m; scene.add(g); return g; };
    const chicken = mobOf('geometry.chicken.v1.12', 'entity/chicken/chicken', .95, { tint: [1.75, 1.75, 1.75] }), mobs = PAIRS.map((p, i) => mobOf(p[1], p[2], p[3], i === 1 ? { tint: [1.35, 1.35, 1.35] } : undefined));
    mobs[1].fit = [1, 1.05]; mobs[6].fit = [.68, .91]; mobs[0].m.rot('rightarm', -4).rot('leftarm', -4);
    const TX = { wall: tinted('blocks/calcite', [104, 101, 110], .5), wallD: tinted('blocks/calcite', [78, 74, 82], .5), wain: tinted('blocks/planks_spruce', [100, 72, 40]), frame: tinted('blocks/spruce_trapdoor', [60, 41, 24], .85), cap: tinted('blocks/spruce_trapdoor', [78, 53, 30], .7), green: tinted('blocks/concrete_white', [70, 68, 32], 2.5),
      ledge: tinted('blocks/dark_oak_trapdoor', [56, 28, 13], .8), step: tinted('blocks/planks_big_oak', [38, 24, 12]), barrel: tinted('blocks/barrel_side', [78, 58, 34], .9), shelf: tinted('blocks/planks_spruce', [66, 44, 24]), green2: tinted('blocks/concrete_white', [64, 68, 27], 2.2), door: tinted('blocks/planks_spruce', [66, 44, 26]), lintel: tinted('blocks/spruce_trapdoor', [80, 54, 28], .7), bench: tinted('blocks/dark_oak_trapdoor', [46, 27, 12], .8), low: tinted('blocks/planks_big_oak', [28, 17, 9]) };
    const flat = (X, Y) => [X, Y];
    const shade = (x, H, x0, y0, x1, y1, a, b) => { const p = H(x0, y0), q = H(x0, y1), g = x.createLinearGradient(p[0], p[1], q[0], q[1]); g.addColorStop(0, a); g.addColorStop(1, b); quad(x, H, x0, y0, x1, y1, g); };
    const clipped = (x, H, pts, fn) => { x.save(); path(x, H, pts); x.clip(); fn(); x.restore(); };
    /** The class room around the talking figure. */
    function room(x, dx, k) {
      const H = (X, Y) => [820 + (X + dx - 820) * k, 418 + (Y - 418) * k];
      clipped(x, H, [-400, -250, 640, -250, 640, 900, -400, 1100], () => tiles(x, H, TX.wall, -400, -250, 680, 1150, 4, 5)); shade(x, H, -400, -250, 456, 700, 'rgba(10,10,20,.08)', 'rgba(10,10,20,.12)');
      quad(x, H, 455, -250, 463, 590, 'rgba(0,0,0,.14)'); quad(x, H, 463, -250, 640, 590, 'rgba(255,235,220,.035)');
      clipped(x, H, [-400, 790, 0, 705, 468, 580, 640, 592, 640, 770, 275, 905, -400, 1100], () => tiles(x, H, TX.wain, -400, 560, 660, 1100, 7, 4)); quad(x, H, 0, 690, 2, 700, '#0000'); path(x, H, [-400, 770, 0, 690, 468, 578, 640, 590, 640, 600, 468, 590, 0, 706, -400, 790]); x.fillStyle = 'rgba(150,140,140,.5)'; x.fill();
      path(x, H, [265, 905, 460, 810, 700, 770, 700, 1000, 265, 1000]); x.fillStyle = '#0a0b10'; x.fill();
      clipped(x, H, [-400, 505, 335, 436, 338, 566, -400, 700], () => tiles(x, H, TX.shelf, -400, 430, 345, 710, 8, 3)); path(x, H, [-400, 700, 338, 566, 338, 582, -400, 724]); x.fillStyle = 'rgba(0,0,0,.3)'; x.fill();
      tiles(x, H, TX.green2, 866, -250, 2200, 650, 6, 4); shade(x, H, 866, -250, 2200, 620, 'rgba(120,120,40,.1)', 'rgba(0,0,0,.14)');
      tiles(x, H, TX.door, 632, -250, 868, 900, 2, 9); quad(x, H, 848, -250, 868, 580, 'rgba(0,0,0,.45)'); tiles(x, H, TX.lintel, 620, 48, 848, 190, 2, 1); tiles(x, H, TX.lintel, 650, -100, 848, 48, 2, 1); quad(x, H, 620, 190, 660, 215, 'rgba(0,0,0,.35)'); quad(x, H, 604, 100, 622, 430, 'rgba(60,55,66,.55)');
      clipped(x, H, [868, 572, 2200, 622, 2200, 735, 868, 700], () => tiles(x, H, TX.bench, 868, 560, 2200, 752, 13, 2)); tiles(x, H, TX.low, 868, 712, 2200, 1100, 10, 3); shade(x, H, 868, 690, 2200, 730, 'rgba(0,0,0,.5)', 'rgba(0,0,0,.1)');
      const g = x.createRadialGradient(850, 350, 250, 800, 450, 1050); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,8,.4)'); x.fillStyle = g; x.fillRect(0, 0, 1600, 900);
    }
    /** The board wall, in the coordinates of the straight view (green field 445,235 - 1180,645). */
    function board(x, H, T) {
      quad(x, H, -900, -700, 2500, 1600, '#56545d'); tiles(x, H, TX.wall, -300, -270, 1925, 675, 12, 5);
      tiles(x, H, TX.wallD, -900, -450, 160, 900, 6, 7); tiles(x, H, TX.wallD, 1466, -450, 2500, 900, 6, 7); quad(x, H, 1466, -450, 2500, 900, 'rgba(120,40,40,.08)');
      quad(x, H, 150, -700, 166, 830, 'rgba(0,0,0,.25)'); quad(x, H, 1462, -700, 1478, 830, 'rgba(0,0,0,.25)');
      for (const [a, b, c, d] of [[-260, 0, 74, 140], [-260, 575, 56, 668], [-200, 290, 0, 390]]) { tiles(x, H, TX.shelf, a, b, c, d, 3, 1); quad(x, H, a, d, c, d + 18, 'rgba(0,0,0,.3)'); }
      tiles(x, H, TX.wain, -900, 675, 2500, 830, 34, 2); quad(x, H, -900, 675, 150, 830, 'rgba(0,0,0,.25)'); quad(x, H, 1478, 675, 2500, 830, 'rgba(0,0,0,.35)'); quad(x, H, -900, 828, 2500, 1600, '#131219');
      quad(x, H, 268, 100, 1362, 690, 'rgba(0,0,0,.22)');
      tiles(x, H, TX.frame, 290, 115, 1340, 235, 7, 1); tiles(x, H, TX.cap, 290, 78, 1340, 118, 7, 1); tiles(x, H, TX.frame, 283, 186, 445, 690, 1, 3); tiles(x, H, TX.frame, 1185, 186, 1345, 690, 1, 3);
      for (const Y of [186, 338, 488]) { tiles(x, H, TX.cap, 283, Y, 437, Y + 72, 1, 1); tiles(x, H, TX.cap, 1193, Y, 1345, Y + 72, 1, 1); quad(x, H, 283, Y + 72, 437, Y + 82, 'rgba(0,0,0,.4)'); quad(x, H, 1193, Y + 72, 1345, Y + 82, 'rgba(0,0,0,.4)'); }
      quad(x, H, 436, 224, 1188, 650, '#171105');
      const c = H(790, 420), e = H(1190, 660); clipped(x, H, [445, 235, 1180, 235, 1180, 645, 445, 645], () => { tiles(x, H, TX.green, 445, 235, 1180, 645, 4, 3); const g = x.createRadialGradient(c[0], c[1], 20, c[0], c[1], Math.hypot(e[0] - c[0], e[1] - c[1]) * 1.08); g.addColorStop(0, 'rgba(120,110,30,.14)'); g.addColorStop(.5, 'rgba(20,24,8,.14)'); g.addColorStop(1, 'rgba(6,8,4,.55)'); quad(x, H, 445, 235, 1180, 645, g); });
      shade(x, H, 445, 235, 1180, 262, 'rgba(0,0,0,.5)', 'rgba(0,0,0,0)');
      tiles(x, H, TX.ledge, 385, 648, 1245, 708, 10, 1); quad(x, H, 385, 704, 1245, 716, 'rgba(0,0,0,.5)'); tiles(x, H, TX.step, 415, 716, 1215, 778, 5, 1); tiles(x, H, TX.step, 385, 778, 1245, 878, 5, 1); shade(x, H, 385, 716, 1245, 778, 'rgba(0,0,0,.45)', 'rgba(0,0,0,.05)');
      for (const X of [212, 1248]) for (const Y of [702, 790]) { tiles(x, H, TX.barrel, X, Y, X + 172, Y + 88, 1, 1); quad(x, H, X, Y, X + 172, Y + 10, 'rgba(255,220,150,.16)'); quad(x, H, X + 16, Y + 18, X + 156, Y + 74, 'rgba(0,0,0,.42)'); for (const q of [52, 108]) quad(x, H, X + q, Y + 26, X + q + 12, Y + 70, '#4a351d'); }
      // lamp light over the frame, colder once the riddle is gone
      const L = H(800, 190), g = x.createRadialGradient(L[0], L[1], 10, L[0], L[1], 430); g.addColorStop(0, `rgba(200,110,30,${T < 26.1 ? .09 : .04})`); g.addColorStop(1, 'rgba(200,110,30,0)'); x.fillStyle = g; x.fillRect(0, 0, 1600, 900);
      if (T > 26.1) { x.fillStyle = `rgba(40,40,120,${.1 * seg(T, 26.1, 26.4) * (1 - .5 * seg(T, 27.0, 27.4))})`; x.fillRect(0, 0, 1600, 900); }
      const v = x.createRadialGradient(800, 430, 320, 800, 450, 1000); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,8,.42)'); x.fillStyle = v; x.fillRect(0, 0, 1600, 900);
    }
    const dark = new Map(), silhouette = n => { if (!dark.has(n)) { const s = img('items/' + n), c = canvas(s.width, s.width), q = c.getContext('2d'); q.drawImage(s, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#000'; q.fillRect(0, 0, s.width, s.width); dark.set(n, c); } return dark.get(n); };
    const drop = (x, n, X, Y, s, rot = 0) => { x.imageSmoothingEnabled = false; x.save(); x.translate(X, Y); x.rotate(rot); x.globalAlpha = .45; for (let q = 1; q <= 4; q++) x.drawImage(silhouette(n), -s / 2 + q * 4, -s / 2 + q * 11, s, s); x.globalAlpha = 1; x.drawImage(img('items/' + n), -s / 2, -s / 2, s, s); x.restore(); };
    const glow = (x, on, k = 14) => { x.shadowColor = on; x.shadowBlur = k; };
    const equals = (x, X, Y, w) => { const h = w * .84; x.fillStyle = '#121214'; x.fillRect(X - w / 2, Y - h / 2, w, h); glow(x, 'rgba(255,255,230,.8)'); x.fillStyle = '#fbfbf6'; for (const d of [-.26, .17]) x.fillRect(X - w * .36, Y + d * h, w * .72, h * .18); x.shadowBlur = 0; };
    const percent = (x, s, X, Y, h, col) => { x.save(); glow(x, 'rgba(0,0,0,.5)', 8); const o = { sx: 1.04, space: .35 }, n = s + ' %'; pix(x, n, X, Y, h, col, { ...o, edge: '#17120f' }); glow(x, col, h * .14); pix(x, n, X, Y, h, col, o); x.restore(); };
    /** Black sea creature as a shadow: middle (X, Y), body size s. */
    const guardian = (x, X, Y, s) => { x.save(); x.translate(X, Y); x.scale(s / 140, s / 140); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(-60, -40, 140, 140); x.fillStyle = '#0d0c0b'; x.fillRect(-68, -68, 140, 138); for (const [a, l] of [[-2.36, 70], [-.8, 70], [2.4, 74], [.75, 70], [-1.53, 45], [1.6, 45], [3.14, 40], [0, 44]]) { x.save(); x.rotate(a); x.fillRect(62, -12, l, 22); x.restore(); } x.restore(); };
    // over the figure and the mobs
    const front = (x, t) => {
      const T = t + T0;
      if (T >= 18.6 && T < 25.47) { const [X, Y, w] = EQUAL(T), s = T < 18.667 ? 1 : 1; equals(x, X, Y, w * s); }
      if (T >= 19.1 && T < 20.47) { const [X, Y, s] = MEAT(T); drop(x, 'chicken_raw', X, Y, s, .05 * Math.sin(T * 5)); }
      PAIRS.forEach((p, i) => { const end = PAIRS[i + 1]?.[0] ?? 23.13, e = T + .012 - p[0]; if (e < 0 || T + .012 >= end) return; const s = e < .066 ? .2 : curve(e, [.066, 1.42, .1, 1.36, .14, 1.02, .2, 1]); drop(x, p[7], p[8], p[9] + (1 - s) * 20, p[10] * s, .08 * Math.sin(T * 6 + i)); });
      if (T >= 19.2 && T < 25.47) {
        let i = 0; while (i < NUM.length - 1 && T + .012 >= NUM[i + 1][0]) i++; const s = NUM[i][1], v = parseFloat(s.replace(',', '.')), [X, Y, h] = PCT(T), yellow = [[24.42, 24.62], [24.82, 25.0], [25.2, 25.32]].some(([a, b]) => T > a && T < b);
        const pulse = 1 + (T > 20.55 && T < 23.13 ? .06 * Math.max(0, 1 - (T - NUM[i][0]) / .06) : 0) + (T > 24.15 && T < 24.35 ? .12 * Math.sin((T - 24.15) / .2 * Math.PI) : 0);
        percent(x, s, X, Y, h * pulse, yellow ? '#ffeeb8' : v < 5 ? T > 23.1 ? '#ff8c78' : '#ff9a78' : '#ffffff');
      }
      if (T >= 21.986 && T < 22.26) { x.fillStyle = '#e079fa'; glow(x, '#e079fa', 8); for (const d of [-25, 7]) x.fillRect(579 + d, 213, 18, 8); x.shadowBlur = 0; }
      // the riddle
      const e = T - 23.13; if (e >= 0 && T < 25.47) { const [ex, ey] = [curve(T, [23.13, 520, 23.2, 500, 23.3, 560, 23.5, 605]), curve(T, [23.13, 355, 23.2, 370, 23.3, 385, 23.5, 385])]; guardian(x, ex, ey, curve(T, [23.13, 26, 23.2, 185, 23.27, 150, 23.4, 128, 23.55, 140])); }
      if (T >= 23.3 && T < 25.47) { const k = curve(T, [23.3, .12, 23.4, .2, 23.45, 1.1, 23.53, 1]), [X, Y] = [curve(T, [23.3, 1030, 23.5, 950]), curve(T, [23.3, 380, 23.5, 390])]; x.save(); pix(x, '?', X, Y, 135 * k, '#ffffff', { edge: '#17120f', sx: 1.1 }); glow(x, '#fff', 8); pix(x, '?', X, Y, 135 * k, '#ffffff', { sx: 1.1 }); x.restore(); }
      // shock wave: rings, yellow-green light, flying white cubes, a short cold white flash
      if (e >= 0 && e < .95) {
        const cold = T > 23.385 && T < 23.445, veil = cold ? .4 : curve(T, [23.13, 0, 23.2, 0, 23.27, .05, 23.34, .09, 23.4, .1, 23.47, .11, 23.55, .1, 23.62, .08, 23.7, .06, 23.8, .05, 23.95, 0]); x.fillStyle = `rgba(${cold ? '232,238,244' : '226,216,222'},${veil})`; x.fillRect(0, 0, 1600, 900);
        const hot = curve(T, [23.13, .15, 23.2, .1, 23.27, .05, 23.4, 0]), R = x.createRadialGradient(813, 420, 60, 813, 420, 950); R.addColorStop(0, `rgba(255,226,130,${hot})`); R.addColorStop(1, 'rgba(255,150,40,0)'); x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = R; x.fillRect(0, 0, 1600, 900); x.restore();
        if (e < .62) for (const [r, a] of [[curve(e, [0, 236, .07, 505, .14, 640, .2, 410, .27, 490, .34, 610, .4, 720, .62, 900]), curve(e, [0, .1, .07, .2, .14, .14, .2, .16, .25, .16, .27, .34, .3, .14, .33, .11, .5, .06, .62, 0])], [curve(e, [0, 90, .07, 230, .2, 290, .5, 500]), curve(e, [0, .34, .07, .2, .14, .12, .2, .08, .35, 0])]]) { x.fillStyle = `rgba(${e < .12 ? '255,250,214' : '252,250,246'},${a})`; x.beginPath(); x.arc(813, 420, r, 0, 7); x.fill(); }
        const d = curve(e, [0, 270, .1, 350, .2, 430, .35, 510, .5, 590, .65, 660, .85, 700]), size = curve(e, [0, 50, .2, 60, .34, 44, .47, 36, .6, 26, .75, 16, .9, 0]), soft = curve(e, [0, 1, .27, 1, .34, .85, .47, .62, .7, .45, .9, .2]);
        for (let i = 0; i < 34; i++) { const a = hash(i, 1) * 6.283, k = .45 + .7 * hash(i, 2), X = 813 + Math.cos(a) * d * k * 1.15, Y = 420 + Math.sin(a) * d * k * .72 + 330 * e * e, q = size * (.45 + .8 * hash(i, 3)); if (q < 1) continue; x.save(); x.translate(X, Y); x.rotate(hash(i, 4) * 1.6 + e * 3 * (hash(i, 5) - .5)); if (e < .25) glow(x, '#fff8e0', 8); x.globalAlpha = soft; x.fillStyle = e < .3 ? '#fdfdf8' : '#e6dcd8'; x.fillRect(-q / 2, -q / 2, q, q); x.shadowBlur = 0; x.fillStyle = 'rgba(150,150,140,.28)'; x.fillRect(-q / 2, q * .22, q, q * .28); x.restore(); }
      }
      if (T > 24.2 && T < 24.72) for (let i = 0; i < 7; i++) { const k = curve(T, [24.2, .5, 24.34, 1, 24.45, .7, 24.6, .4, 24.72, 0]), q = 54 * k * (.5 + .7 * hash(i, 51)); x.fillStyle = T < 24.3 ? '#a86a70' : i % 2 ? '#8f8c98' : '#a9a6b2'; x.fillRect(20 + hash(i, 52) * 120, 850 - hash(i, 53) * 60 - 40 * seg(T, 24.2, 24.6), q, q); }
      // everything bursts into white cubes, which gather again
      const d = T - 25.43; if (d >= 0 && d < .75) [[605, 385], [801, 408], [950, 390], [800, 567]].forEach(([cx, cy], g) => { for (let i = 0; i < 9; i++) { const a = hash(g, i) * 6.283, r = (18 + 80 * hash(i, g, 2)) * Math.min(1, d * 7), s = d < .2 ? curve(d, [0, 14, .07, 52, .13, 34, .2, 14]) * (.5 + .7 * hash(i, g, 3)) : 7 * (1 - seg(d, .5, .75)) * (.5 + hash(i, g, 4)); x.fillStyle = `rgba(232,232,240,${d < .2 ? .85 : .9})`; x.fillRect(cx + Math.cos(a) * r - s / 2, cy + Math.sin(a) * r * .8 - s / 2 + d * 30, s, s); } });
      if (T >= 26.13 && T < 26.3) for (let i = 0; i < 12; i++) { const k = seg(T, 26.13, 26.22), a = hash(i, 8) * 6.283, r = (1 - k) * 200 + 36 * hash(i, 9), s = 18 + 20 * hash(i, 4); glow(x, '#c8b8ff', 14); x.fillStyle = '#d8d0f4'; x.fillRect(800 + Math.cos(a) * r - s / 2, 408 + Math.sin(a) * r - s / 2, s, s); x.shadowBlur = 0; }
    };
    /** Black voxel hole with the question mark, painted on the board (straight view coordinates). */
    function hole(x, H, T) {
      if (T < 26.23) return; const k = curve(T, [26.23, .25, 26.3, 1.06, 26.4, 1]), rot = .09 * Math.sin((T - 26.8) * 4) * seg(T, 26.8, 27.0), pulse = 1 + .025 * Math.sin(T * 5);
      at(x, H, 815, 412, () => {
        const S = 22, blob = (dy, col) => { x.fillStyle = col; for (const [j, n] of [[-5, 2.5], [-4, 4], [-3, 4.5], [-2, 5], [-1, 5], [0, 5], [1, 5], [2, 4.5], [3, 4], [4, 3], [5, 2]]) x.fillRect(-n * S, (j - .5) * S + dy, 2 * n * S, S + .6); };
        x.scale(k * pulse * .98, k * pulse); x.rotate(rot); blob(42, 'rgba(0,0,0,.3)'); blob(22, 'rgba(8,8,6,.6)'); blob(0, '#08070a');
        if (T < 26.62) for (let i = 0; i < 16; i++) { const s = 16 * (1 - seg(T, 26.4, 26.62)) * (.4 + hash(i, 3)); x.fillStyle = '#d4ccf2'; x.fillRect((hash(i, 1) - .5) * 150, (hash(i, 2) - .5) * 190, s, s); }
        const q = curve(T, [26.64, 0, 26.7, .35, 26.77, .42, 26.82, 1.18, 26.9, 1]); if (q > 0) { x.rotate(.08 * Math.sin(T * 7)); glow(x, '#fff', 8); pix(x, '?', 0, 0, 115 * q, '#ffffff', { sx: 1.1 }); x.shadowBlur = 0; }
      });
    }
    // where the standing mob's shadow falls: middle, width and height in the picture
    const shadow = (x, T) => { let q = null; if (T >= 18.6 && T < 20.5) { const [X, Y, h] = CHICKEN(T); q = [X, Y, h * .42, h * .62]; } PAIRS.forEach((p, i) => { if (T >= p[0] + .066 && T < (PAIRS[i + 1]?.[0] ?? 23.13)) q = [p[4], p[5], p[6] * (p[1].includes('spider') ? 1.7 : .28), p[6] * .8]; }); if (!q) return; x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 16; x.shadowOffsetX = 4000; x.fillStyle = '#000'; x.fillRect(q[0] - q[2] / 2 + 8 - 4000, q[1] - q[3] / 2 + 46, q[2], q[3]); x.restore(); };
    // the tilt down at the end: everything slides up fast and leaves vertical streaks
    const WHIP = [27.93, 0, 27.967, -28, 28.0, -70, 28.033, -230, 28.067, -370, 28.1, -470, 28.115, -500], STREAK = [27.96, 0, 28.0, 30, 28.033, 110, 28.067, 260, 28.115, 340];
    const smear = (x, d) => { if (d < 2) return; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); const k = x.canvas.height / 900; for (let i = 1; i < 14; i++) { x.globalAlpha = 1 / (i + 1); x.drawImage(x.canvas, 0, (i % 2 ? i : -i) * d * k / 26); } x.restore(); };
    st.layer((x, t) => {
      const T = t + T0, whip = curve(T, WHIP);
      if (T < 19.067) {
        // the room behind the talking figure lies a little out of focus
        room(x, curve(T, PAN), curve(T, [15.7, 4.2, 15.733, 2.8, 15.767, 2.1, 15.833, 1.55, 15.967, 1.19, 16.1, 1.07, 16.267, 1])); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.filter = `blur(${x.canvas.width / 1600 * 4 * (1 - seg(T, 18.85, 19.067))}px)`; x.drawImage(x.canvas, 0, 0); x.restore();
      }
      else if (T < 28.095) { const H0 = homography([445, 235, 1180, 645], VIEW(Math.min(T, 27.93))), H = (X, Y) => { const p = H0(X, Y); return [p[0], p[1] + whip]; }; board(x, H, T); shadow(x, T); hole(x, H, T); if (T > 27.99) { x.fillStyle = `rgba(30,30,32,${seg(T, 28.03, 28.095) * .25})`; x.fillRect(0, 0, 1600, 900); } smear(x, curve(T, STREAK)); }
      else greywall(x, homography([0, 0, 1600, 900], [0, 0, 1600, 0, 1600, 900, 0, 900]), .9 + .1 * seg(T, 28.095, 28.2));
    }, { w: 1600, under: true });
    st.layer((x, t) => { const T = t + T0; if (T >= 28.095) return; x.save(); x.translate(0, curve(T, WHIP)); front(x, t); x.restore(); if (T < 28.095) smear(x, curve(T, STREAK)); }, { w: 1600 });
    const HOME = ['armR', 'armL'].map(k => [J[k], J[k].parent, J[k].position.clone()]);
    // the forearms leave the body, so two plain black upper sleeves stay at the shoulders
    const SLEEVES = HOME.map(([, parent, home], i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.25, .56, .25).translate(0, -.24, 0), new THREE.MeshBasicMaterial({ color: '#08080b' })); m.position.copy(home); m.rotation.z = i ? .2 : -.2; parent.add(m); return m; });
    const A = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), N = new THREE.Vector3(), M4 = new THREE.Matrix4();
    /** A lower arm that points at the lens: glove centre at (X, Y), size g on screen, the sleeve leaves towards the shoulder. */
    const reach = (k, X, Y, g, roll, sx, down) => {
      const z = 2.2, goal = new THREE.Vector3(...W(X, Y, z)); scene.add(J[k]); A.set(-goal.x, -goal.y, V - goal.z).normalize(); A.x -= sx; A.y += down; A.normalize();
      const r = roll * Math.PI / 180; R.set(Math.cos(r), Math.sin(r), 0); R.addScaledVector(A, -R.dot(A)).normalize(); U.copy(A).negate(); N.crossVectors(R, U);
      J[k].quaternion.setFromRotationMatrix(M4.makeBasis(R, U, N)); const m = .9 * g / 100 * (V - z) / V / .25; J[k].scale.set(m, m * 1.05, m); J[k].position.copy(goal).addScaledVector(A, -10 / 16 * m * 1.05);
    };
    const q = new THREE.Quaternion(), D = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
    return t => {
      const T = t + T0, wild = T > 23.22, [hx, hy, hw, spin] = TUMBLE(Math.max(23.2, T)), sr = Math.sin(spin * Math.PI / 180), cr = Math.cos(spin * Math.PI / 180); let [cx, chin, w, turn] = HEAD(T); if (wild) [cx, chin, w, turn] = [hx + hw / 2 * sr, hy + hw / 2 * cr, hw, 28]; const s = w / 50, u = s / 16, yaw = turn * Math.PI / 180;
      const fly = seg(T, 23.22, 23.32) * 1; P.visible = T < 24.28;
      P.set({ armR: [0, 0, 0, 0], armL: [0, 0, 0, 0], legR: [2, 0, 3, 3], legL: [-2, 0, 3, 3], head: [2 * wobble(t, 3, .8) + (T > 20.55 && T < 23.13 ? -6 : 0), 3 * wobble(t, 4, .7), 1.5 * wobble(t, 5, .6)], ground: 0 });
      P.scale.setScalar(s); P.rotation.set(0, yaw, wild ? spin * Math.PI / 180 : 0);
      // thrown back, he turns about his head, not his feet
      const head = W(cx, chin), roll = P.rotation.z; P.position.set(head[0] + 24 * u * Math.sin(roll), head[1] - 24 * u * Math.cos(roll), -4 * u); P.updateMatrixWorld(true);
      const [rx, ry, lx, ly] = ARMS(T), near = curve(T, [18.3, .75, 19.0, .65, 19.1, .15, 23.13, .2, 23.3, 1]), inv = P.quaternion.clone().invert();
      for (const [j, parent, home] of HOME) { if (j.parent !== parent) parent.add(j); j.position.copy(home); j.scale.setScalar(1); }
      SLEEVES.forEach(m => m.visible = T < 18.6);
      for (const [k, X, Y, side, g, roll] of [['armR', rx, ry, -1, 210, -10], ['armL', lx, ly, 1, 186, 18]]) {
        if (T < 18.6) { reach(k, X, Y + 150 * (1 - seg(T, 15.83, 15.97)), g * Math.min(w / 313, 1.2), roll + 3 * Math.sin(T * 3 + side), clamp((cx + side * .75 * w - X) / 420, -.9, .9), .42); continue; }
        if (wild) { J[k].rotation.set(-(side < 0 ? 95 : 60) * Math.PI / 180, 0, side * (side < 0 ? .5 : 1.2)); continue; }
        const S = J[k].getWorldPosition(new THREE.Vector3()), L = 8 * u; let z = S.z; for (let i = 0; i < 6; i++) { const p = W(X, Y, z), dd = Math.hypot(p[0] - S.x, p[1] - S.y); z = S.z + Math.sqrt(Math.max(0, L * L - dd * dd)) * near; }
        const p = W(X, Y, z); D.set(p[0] - S.x, p[1] - S.y, z - S.z).normalize().applyQuaternion(inv); J[k].quaternion.setFromUnitVectors(down, D);
      }
      P.gleam(.15); P.flash(.78 * fly, T < 23.3 ? [1.1, .1, .06] : [.62, .1, .1]);
      // mobs
      const put = (g, X, Y, h, e, ry) => { g.visible = e; if (!e) return; const p = W(X, Y, .4); g.position.set(...p); g.scale.setScalar(h / 100 / g.H * (V - .4) / V); if (g.fit) { g.scale.x *= g.fit[0]; g.scale.z *= g.fit[0]; g.scale.y *= g.fit[1]; } g.rotation.set(.05, ry, .03 * Math.sin(T * 6)); };
      const [chx, chy, chh] = CHICKEN(T); put(chicken, chx, chy, chh * .93, T >= 18.367 && T < 20.47, .06 + .12 * Math.sin(T * 4));
      PAIRS.forEach((p, i) => { const end = PAIRS[i + 1]?.[0] ?? 23.13, e = T + .012 - p[0], k = e < .066 ? .18 : curve(e, [.066, 1.42, .1, 1.36, .14, 1.02, .2, 1]); put(mobs[i], p[4], p[5] + (k > 1 ? (1 - k) * 60 : 0), p[6] * k, e >= 0 && T + .012 < end, (p[1].includes('spider') ? 0 : .12) + .12 * Math.sin(T * 4 + i)); });
      cam.fov = 2 * Math.atan(4.5 / V) * 180 / Math.PI; cam.up.set(0, 1, 0); cam.position.set(0, 0, V); cam.lookAt(0, 0, 0);
      st.ambient = [[.25, .24, .32], [.14, .12, .12]]; st.sun = { dir: [-.4, .55, 1], at: [0, 0, 0], size: 14, col: [.33, .3, .27], soft: .02 }; st.rim = [.03, .03, .06];
      st.points = fly > 0 || (T > 23.13 && T < 23.7) ? [{ pos: [0, 0, 3], col: [3, 2.5, 1.7], k: .5 - .5 * seg(T, 23.16, 23.5), r: 14 }] : [];
      Object.assign(st.post, { bloom: .1, thr: .9, vig: 0, tone: 0, grain: 0, sat: 1, exposure: curve(T, [23.128, 1, 23.13, 2.3, 23.2, 1.9, 23.27, 1.7, 23.34, 1.55, 23.42, 1.7, 23.5, 1.3, 23.62, 1.2, 23.8, 1]), zoom: T > 15.7 && T < 15.77 ? .08 : 0 });
    };
  }
};
