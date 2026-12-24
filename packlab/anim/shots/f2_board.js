// Long film 2, 15.70-28.20: the gentleman explains chances in a class room; pairs of mob and drop flick by on the green board while the number
// runs down, a riddle blows him away, a black hole with a question mark opens and the camera tips down. Room and board are painted flat in
// perspective, the figure and the mobs stand in front in 3D. Numbers are pixels of a 1600 x 900 picture, times are film times (T = t + 15.7).
import { THREE, Mob, sprite, img, draw, canvas, curve, seg, clamp, mix, hash, wobble, setMat, light, mat, tex } from '../index.js';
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
const VIEW = track2([[19.067, 892, 75, 2162, 122, 2188, 812, 865, 830], [19.1, 372, 75, 1642, 122, 1668, 812, 345, 830], [19.2, 267, 75, 1537, 122, 1563, 812, 240, 830], [19.3, 228, 75, 1498, 122, 1524, 812, 201, 830], [19.8, 192, 75, 1462, 122, 1488, 812, 165, 830], [20.23, 188, 108, 1458, 118, 1484, 800, 162, 812], [20.333, 222, 130, 1425, 126, 1450, 797, 205, 800], [20.4, 270, 158, 1365, 140, 1390, 782, 255, 775], [20.467, 318, 190, 1340, 160, 1365, 778, 302, 762], [20.55, 345, 215, 1322, 172, 1348, 760, 335, 742], [21.3, 360, 212, 1322, 186, 1345, 755, 353, 736], [21.5, 373, 208, 1333, 172, 1360, 755, 365, 736], [21.7, 385, 208, 1350, 150, 1381, 760, 377, 736], [21.9, 397, 206, 1392, 146, 1420, 767, 388, 737], [22.1, 415, 202, 1456, 122, 1492, 775, 405, 740], [22.3, 428, 191, 1492, 108, 1528, 777, 415, 740], [22.5, 432, 190, 1508, 101, 1547, 780, 420, 741], [22.9, 444, 188, 1519, 91, 1560, 782, 433, 741], [23.13, 445, 183, 1520, 90, 1558, 784, 433, 738], [23.2, 440, 178, 1518, 98, 1552, 782, 425, 736], [23.34, 421, 164, 1502, 149, 1513, 770, 395, 729], [23.39, 445, 235, 1180, 235, 1180, 645, 445, 645], [26.6, 445, 235, 1180, 235, 1180, 645, 445, 645], [27.0, 417, 208, 1208, 208, 1208, 625, 417, 625], [27.3, 337, 168, 1297, 168, 1297, 708, 337, 708], [27.93, 333, 165, 1302, 165, 1302, 710, 333, 710]]);
// room behind the talk: shift of the picture
const PAN = [18.3, 0, 18.9, -100, 19.0, -116, 19.033, -132, 19.067, -235];
const TUMBLE = track2([[23.2, 60, 100, 208, 6], [23.267, 50, 110, 206, 8], [23.333, 46, 118, 204, 12], [23.4, 60, 272, 196, 48], [23.467, 62, 490, 190, 102], [23.533, 130, 530, 186, 182], [23.6, 384, 464, 182, 268], [23.667, 134, 230, 190, 338], [23.733, 134, 230, 190, 340], [23.8, 130, 900, 190, 346], [23.867, 130, 985, 190, 350], [24.3, 90, 1000, 190, 350]]);
// He stands with his side to us, looks at the board and scratches the back of his head; the hand jumps between two places. Then light hits him.
// neck x, chin y, head width, head roll, pitch, yaw, body yaw; near arm: middle of the glove, where the fist points, turn about it, size of a pixel, upper arm from - to; far arm: shoulder, elbow, hand (x, y, depth), size
const THINK = {
  up: [146, 625, 212, 6, 6, 206, 98, [190, 544], [.12, .93, .36], 35, 27, [176, 606, 42, 712], [232, 650, -.6], [226, 745, -.35], [262, 878, -.6], 20],
  mid: [156, 632, 212, 13, 6, 206, 98, [81, 528], [-.7, .72, 0], 8, 27, [168, 600, 64, 728], [232, 650, -.6], [226, 745, -.35], [266, 880, -.6], 20],
  low: [156, 632, 212, 13, 6, 206, 98, [50, 548], [-.86, .5, 0], 30, 27, [168, 600, 64, 728], [232, 650, -.6], [226, 745, -.35], [266, 880, -.6], 20],
  high: [156, 632, 212, 13, 6, 206, 98, [114, 517], [-.51, .86, 0], 16, 27, [168, 600, 64, 728], [232, 650, -.6], [226, 745, -.35], [266, 880, -.6], 20],
  hit: [112, 566, 232, 0, 24, 104, 98, [191, 430], [.3, .72, .62], 35, 30, [116, 560, 92, 640], [240, 640, -.6], [262, 560, -.4], [296, 425, -.2], 14],
  back: [100, 598, 232, 0, 20, 106, 98, [152, 512], [.1, .75, .65], 34, 32, [104, 600, 76, 700], [240, 660, -.6], [262, 600, -.4], [276, 490, -.2], 14]
}, SCRATCH = [[20.55, 'up'], [20.65, 'mid'], [20.787, 'low'], [20.92, 'high'], [20.987, 'low'], [21.12, 'high'], [21.253, 'low'], [21.387, 'high'], [21.52, 'low'], [21.653, 'high'], [21.787, 'low'], [21.92, 'high'], [21.987, 'low'], [22.12, 'high'], [22.253, 'low'], [22.387, 'high'], [22.52, 'low'], [22.653, 'high'], [22.787, 'low'], [22.92, 'high'], [22.987, 'low'], [23.083, 'hit'], [23.15, 'back']], DRIFT = [20.6, 0, 21.0, 0, 21.5, 6, 21.6, 8, 22.0, -14, 22.5, -22, 23.08, -24];
// white cubes of the bang: x, y, size in half pixels at 23.10, 23.20, 23.27, 23.33, 23.40, 23.47, 23.53, 23.60
const CUBES = [[340, 105, 24, 297, 85, 18, 245, 80, 22, 248, 82, 22, 240, 114, 16, 210, 123, 18, 178, 141, 14, 172, 169, 12], [373, 113, 24, 339, 90, 18, 307, 74, 24, 309, 78, 22, 294, 106, 16, 277, 105, 16, 258, 112, 14, 241, 126, 14], [320, 127, 26, 285, 100, 16, 235, 110, 10, 235, 112, 10, 230, 130, 8, 215, 140, 8, 190, 160, 8, 180, 180, 8],
  [435, 135, 36, 412, 100, 32, 390, 74, 42, 391, 78, 40, 380, 110, 24, 375, 107, 26, 370, 110, 24, 362, 125, 24], [432, 165, 30, 418, 145, 34, 400, 138, 40, 399, 140, 38, 382, 166, 18, 378, 179, 22, 374, 202, 18, 368, 232, 22], [335, 151, 18, 280, 130, 18, 253, 122, 28, 255, 124, 28, 250, 150, 16, 230, 177, 12, 214, 164, 10, 190, 200, 8], [627, 100, 26, 669, 80, 34, 711, 69, 34, 701, 76, 34, 620, 136, 16, 655, 147, 20, 693, 166, 16, 730, 197, 16],
  [573, 172, 16, 588, 150, 20, 603, 138, 22, 598, 142, 20, 542, 172, 12, 562, 181, 12, 583, 197, 12, 604, 222, 10], [647, 187, 32, 678, 177, 40, 705, 177, 42, 695, 180, 42, 602, 208, 16, 627, 223, 22, 651, 246, 18, 675, 278, 16], [511, 198, 26, 510, 195, 36, 505, 198, 34, 506, 200, 34, 477, 226, 22, 490, 249, 20, 503, 285, 18, 517, 335, 20], [452, 250, 26, 438, 225, 30, 427, 214, 28, 426, 215, 28, 400, 215, 14, 402, 217, 18, 402, 227, 18, 402, 244, 18],
  [287, 215, 38, 228, 215, 30, 195, 225, 36, 198, 226, 34, 202, 249, 22, 165, 263, 26, 163, 282, 18, 127, 314, 20], [306, 274, 36, 257, 282, 36, 219, 266, 40, 216, 272, 36, 215, 262, 20, 197, 264, 26, 191, 266, 14, 163, 289, 14], [298, 295, 34, 296, 270, 20, 247, 257, 24, 246, 258, 24, 232, 266, 20, 218, 252, 20, 130, 301, 20, 103, 348, 20], [330, 290, 28, 257, 295, 30, 211, 286, 44, 212, 284, 40, 205, 290, 20, 183, 297, 24, 129, 342, 18, 90, 395, 20],
  [383, 290, 16, 349, 275, 16, 313, 264, 18, 316, 264, 18, 304, 253, 14, 287, 260, 14, 267, 276, 12, 248, 301, 12], [445, 290, 28, 439, 270, 32, 425, 268, 36, 425, 266, 36, 396, 248, 16, 396, 257, 18, 395, 268, 16, 394, 286, 14], [507, 267, 32, 507, 272, 38, 510, 283, 44, 508, 283, 42, 452, 281, 20, 497, 320, 28, 516, 367, 28, 535, 432, 26], [553, 280, 34, 570, 275, 42, 585, 279, 46, 580, 280, 44, 530, 276, 20, 549, 295, 26, 571, 325, 24, 593, 365, 20],
  [578, 275, 34, 605, 258, 42, 636, 250, 46, 632, 250, 44, 578, 249, 20, 610, 261, 28, 650, 282, 26, 692, 315, 24], [610, 285, 24, 650, 290, 32, 687, 300, 34, 677, 299, 32, 590, 291, 14, 618, 313, 20, 646, 342, 14, 671, 380, 14], [655, 302, 26, 696, 292, 32, 738, 289, 32, 728, 289, 32, 637, 280, 14, 678, 296, 20, 722, 323, 18, 770, 364, 16]];
/** A little cube seen a bit from the side: turned by a on screen, tipped by k (0 = straight on, 1 = corner first). */
const cube = (x, X, Y, s, a, k, c) => {
  const S = Math.sin(k * .7), C = Math.cos(k * .7), h = s / 2, V3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(([p, q, r]) => { const u = p * C + r * S, w = -p * S + r * C; return [u, q * C - w * S, q * S + w * C]; }), P = (i, j, l) => [h * (i * V3[0][0] + j * V3[1][0] + l * V3[2][0]), h * (i * V3[0][1] + j * V3[1][1] + l * V3[2][1])];
  x.save(); x.translate(X, Y); x.rotate(a); [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1], V3[0][2], .9], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], V3[1][2], .84], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], V3[2][2], 1], [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1], -V3[0][2], .9], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], -V3[1][2], .97]].forEach(([A, B, D, E, z, l]) => { if (z <= .01) return; x.fillStyle = `rgb(${c.map(v => Math.round(v * l)).join()})`; x.beginPath(); [A, B, D, E].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...P(...p))); x.closePath(); x.fill(); }); x.restore();
};
const NUM = [[19.183, '100'], [20.55, '90'], [20.617, '78'], [20.717, '67'], [20.783, '56'], [20.883, '47'], [20.95, '38'], [21.05, '31'], [21.117, '25'], [21.217, '20'], [21.283, '16'], [21.383, '13'], [21.45, '10'], [21.55, '8,1'], [21.617, '6,3'], [21.717, '4,9'], [21.783, '3,8'], [21.883, '3,0'], [21.95, '2,3'], [22.05, '1,8'], [22.117, '1,3'], [22.217, '1,0'], [22.283, '0,78'], [22.383, '0,59'], [22.45, '0,45'], [22.55, '0,34'], [22.617, '0,25'], [22.717, '0,19'], [22.783, '0,14'], [22.883, '0,11'], [22.95, '0,08'], [23.05, '0,06'], [23.083, '0,05']];
// pairs: start (tiny), mob model, picture, height of the model in blocks, middle, height in the picture, drop, middle, size
const PAIRS = [[20.45, 'geometry.zombie.v1.8', 'entity/zombie/zombie', 2, 525, 429, 281, 'rotten_flesh', 1050, 400, 235],
  [20.883, 'geometry.skeleton.v1.8', 'entity/skeleton/skeleton', 2, 535, 432, 284, 'bone', 1063, 395, 200],
  [21.25, 'geometry.spider.v1.8', 'entity/spider/spider', 1, 537, 428, 118, 'string', 1075, 428, 205],
  [21.583, 'geometry.creeper.v1.8', 'entity/creeper/creeper', 1.62, 549, 452, 228, 'gunpowder', 1105, 408, 190],
  [21.917, 'geometry.enderman.v1.8', 'entity/enderman/enderman', 2.9, 586, 461, 431, 'ender_pearl', 1145, 385, 215],
  [22.217, 'geometry.blaze', 'entity/blaze', 1.8, 603, 419, 263, 'blaze_rod', 1198, 370, 235],
  [22.483, 'geometry.villager.witch.v1.8', 'entity/witch', 2.3, 606, 374, 392, 'glowstone_dust', 1208, 378, 230],
  [22.783, 'geometry.rabbit.v2', 'entity/rabbit/rabbit_brown', .86, 600, 396, 196, 'rabbit_foot', 1233, 378, 215]];
const FULL = [20.55, 20.95, 21.317, 21.65, 21.983, 22.283, 22.583, 22.883]; // from here on in full size, first stretched, then settled
// how each one squashes and stretches from then on (height, 1 = settled), read off the original picture by picture
const GROW = [[20.55, 1.54, 20.617, 1, 20.65, 1.12, 20.783, 1], [20.95, 1.5, 21.05, 1.11, 21.15, 1], [21.317, 1.3, 21.417, 1.1, 21.483, 1], [21.65, 1.48, 21.75, 1.07, 21.783, 1.1, 21.817, 1], [21.983, 1.37, 22.05, 1.13, 22.083, 1, 22.117, 1.035, 22.15, 1.14], [22.283, 1.51, 22.317, 1.11, 22.383, 1, 22.417, 1.03, 22.45, 1.11], [22.583, 1.52, 22.617, 1.07, 22.65, 1, 22.717, 1.03, 22.75, 1.11], [22.883, 1.5, 22.917, 1.13, 22.95, 1]];
const grown = (i, T, k = 1) => { const G = GROW[i]; if (T < G[0]) return [.32, 1]; let j = 0; while (j < G.length - 2 && T >= G[j + 2]) j += 2; return [1, 1 + (G[j + 1] - 1) * k]; };
const CHICKEN = track2([[18.367, 1212, 262, 45], [18.433, 1213, 245, 105], [18.5, 1200, 190, 430], [18.6, 1196, 128, 345], [18.8, 1167, 146, 340], [19.0, 1062, 183, 345], [19.067, 1000, 208, 345], [19.1, 733, 350, 345], [19.2, 640, 355, 345], [19.3, 600, 355, 345], [19.8, 560, 355, 345], [20.23, 556, 355, 340], [20.47, 540, 430, 260]]);
const EQUAL = track2([[18.6, 1508, 150, 70], [18.667, 1482, 165, 160], [18.8, 1462, 175, 152], [19.0, 1342, 208, 150], [19.067, 1262, 275, 148], [19.1, 1000, 372, 145], [19.2, 912, 380, 145], [19.3, 878, 385, 145], [19.8, 842, 390, 145], [20.23, 838, 390, 143], [20.47, 790, 425, 105], [21.3, 785, 421, 105], [21.5, 790, 423, 105], [21.7, 800, 421, 106], [21.9, 821, 415, 110], [22.1, 857, 404, 115], [22.3, 877, 397, 118], [22.5, 884, 394, 120], [23.1, 891, 391, 120], [23.2, 887, 385, 119], [23.34, 880, 390, 117], [23.39, 801, 400, 82], [23.5, 801, 408, 78]]);
const MEAT = track2([[19.067, 1650, 330, 240], [19.1, 1380, 350, 240], [19.2, 1280, 362, 240], [19.3, 1240, 365, 240], [19.8, 1200, 365, 240], [20.23, 1196, 365, 238], [20.47, 1060, 400, 190]]);
// everything bursts into cubes: from, until, then x, y, size (from 480, 180 on) for each heap; at the end one heap for the hole, its last cube shines violet
const BURST = [[25.43, 25.483, [[114, 174, 26, 148, 186, 24, 136, 210, 26, 135, 224, 20], [326, 146, 24, 312, 167, 27, 322, 198, 27, 335, 198, 28], [508, 178, 30, 518, 180, 30, 522, 204, 32], [329, 327, 20, 316, 344, 30, 324, 364, 28, 335, 367, 22, 329, 397, 23]]],
  [25.483, 25.583, [[101, 167, 50, 161, 173, 38, 116, 185, 34, 131, 213, 42, 143, 193, 32], [326, 132, 42, 306, 160, 52, 311, 188, 46, 341, 195, 50], [521, 165, 42, 506, 175, 54, 526, 195, 50, 517, 206, 42], [330, 310, 35, 311, 345, 52, 341, 360, 44, 330, 398, 40]]],
  [25.583, 25.65, [[93, 163, 52, 177, 164, 32, 152, 174, 36, 124, 180, 32, 134, 213, 34], [327, 118, 40, 295, 146, 42, 297, 180, 36, 350, 185, 46], [522, 146, 32, 497, 172, 48, 549, 173, 26, 515, 202, 38, 546, 200, 24], [332, 297, 31, 302, 342, 52, 359, 349, 28, 333, 397, 38]]],
  [25.65, 25.783, [[79, 153, 27, 90, 165, 24, 120, 168, 19, 151, 174, 19, 162, 171, 19, 188, 153, 19, 135, 213, 20], [316, 102, 20, 331, 101, 21, 285, 136, 27, 287, 176, 22, 346, 159, 20, 352, 190, 26, 364, 191, 18], [518, 131, 20, 482, 160, 24, 490, 169, 24, 555, 160, 16, 539, 178, 17, 513, 199, 25, 551, 195, 16], [332, 281, 20, 284, 322, 20, 300, 333, 24, 287, 348, 16, 364, 340, 17, 333, 396, 23]]],
  [25.783, 26.083, [[69, 145, 8, 83, 159, 7, 120, 156, 6, 157, 164, 6, 168, 165, 6, 201, 143, 7, 138, 211, 7], [312, 87, 6, 332, 90, 6, 277, 127, 9, 278, 170, 8, 350, 148, 6, 358, 187, 9, 373, 188, 6], [521, 116, 6, 471, 156, 8, 479, 166, 8, 561, 148, 6, 539, 180, 6, 512, 196, 9, 555, 193, 5], [334, 266, 7, 274, 315, 6, 293, 322, 9, 274, 331, 7, 278, 342, 5, 373, 330, 6, 335, 396, 8]]],
  [26.083, 26.15, [[324, 220, 14, 344, 229, 18, 321, 245, 40, 343, 263, 16, 298, 288, 26, 298, 299, 26, 345, 289, 16, 329, 325, 19]]],
  [26.15, 26.25, [[312, 218, 54, 342, 224, 46, 300, 255, 38, 284, 268, 48, 280, 294, 50, 359, 262, 28, 362, 285, 30, 332, 258, 18, 332, 330, 34]]],
  [26.25, 26.317, [[292, 200, 46, 322, 195, 44, 348, 222, 44, 362, 212, 40, 262, 275, 45, 262, 298, 45, 288, 265, 34, 365, 267, 26, 371, 290, 27, 333, 334, 32]]],
  [26.317, 26.45, [[284, 183, 26, 308, 184, 26, 323, 171, 16, 354, 190, 22, 381, 205, 17, 356, 217, 22, 244, 267, 25, 278, 267, 21, 244, 297, 27, 378, 267, 16, 385, 290, 16, 336, 338, 20]]],
  [26.45, 26.583, [[303, 166, 9, 321, 154, 5, 359, 170, 8, 362, 202, 8, 391, 198, 5, 225, 259, 9, 266, 268, 8, 226, 297, 9, 388, 267, 5, 397, 290, 7, 338, 342, 8]]]];
const PCT = track2([[19.2, 925, 655, 30], [19.267, 915, 660, 32], [19.3, 862, 672, 128], [19.367, 855, 680, 115], [20.23, 850, 680, 112], [20.47, 790, 632, 92], [21.3, 793, 638, 85], [21.7, 803, 638, 85], [21.9, 831, 636, 87], [22.1, 865, 636, 90], [22.3, 889, 636, 91], [22.5, 898, 637, 92], [23.082, 908, 635, 92], [23.084, 909, 641, 138], [23.149, 909, 641, 138], [23.151, 902, 632, 92], [23.2, 902, 632, 92], [23.34, 894, 621, 89], [23.39, 805, 569, 70], [23.5, 800, 567, 67]]);

export default {
  title: 'Tafel mit Countdown', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: 12.5, gap: .5, samples: 14, clear: true, shutter: .5,
  img: ['blocks/spruce_trapdoor', 'blocks/dark_oak_trapdoor', 'blocks/planks_big_oak', 'blocks/planks_spruce', 'blocks/barrel_side', 'blocks/concrete_white', 'blocks/calcite', ...['chicken_raw', ...PAIRS.map(p => p[7])].map(n => 'items/' + n), 'entity/chicken/chicken', ...PAIRS.map(p => p[2])],
  geo: ['entity/chicken', 'entity/zombie', 'entity/skeleton', 'entity/spider', 'entity/creeper', 'entity/enderman', 'entity/blaze', 'entity/villager', 'entity/witch', 'entity/rabbit.v2'],
  sound: [{ t: .02, syn: 'whoosh', dur: .25, vol: .6 }, { t: 2.7, id: 'random.pop', vol: .7 }, { t: 2.75, id: 'mob.chicken.say', vol: .6 }, { t: 2.92, id: 'random.pop', vol: .7, pitch: 1.2 }, { t: 3.2, syn: 'whoosh', dur: .25, vol: .4 }, { t: 3.38, id: 'random.pop', vol: .6, pitch: 1.35 }, { t: 3.55, syn: 'hit', vol: .6 }, ...PAIRS.map((p, i) => ({ t: FULL[i] - T0, id: 'random.pop', vol: .6, pitch: .8 + i * .1 })), ...NUM.slice(1, -1).map(n => ({ t: n[0] - T0, syn: 'tick', vol: .45 })),
    { t: 6.9, syn: 'rise', dur: .5, vol: .7 }, { t: 7.44, syn: 'boom', vol: 1 }, { t: 7.47, id: 'game.player.hurt', vol: .6 }, { t: 7.76, id: 'random.pop', vol: .7, pitch: .7 }, { t: 9.8, id: 'random.fizz', vol: .45 }, { t: 9.8, syn: 'whoosh', dur: .35, vol: .4 }, { t: 10.5, syn: 'whoosh', dur: .25, vol: .5 }, { t: 11.08, id: 'random.pop', vol: .7, pitch: .9 }, { t: 12.22, syn: 'whoosh', dur: .28, vol: .8 }],
  async make({ stage: st, scene, cam }) {
    const P = gentleman(), J = P.joint; scene.add(P);
    const solidTex = n => { const q = img(n); return tex(draw(q.width, q.height, x => { x.drawImage(q, 0, 0); const d = x.getImageData(0, 0, q.width, q.height); for (let i = 3; i < d.data.length; i += 4) if (d.data[i] || d.data[i - 1] || d.data[i - 2] || d.data[i - 3]) d.data[i] = 255; x.putImageData(d, 0, 0); }), { mips: false }); }; // the eyes of spider and enderman are see-through in the pack's picture: they glow in the game
    const mobOf = (id, tx, H, o) => { const g = new THREE.Group(), m = new Mob(id, /spider|enderman/.test(tx) ? solidTex(tx) : tx.replace('entity/', ''), o); m.position.y = -H / 2; g.add(m); g.H = H; g.m = m; scene.add(g); return g; };
    const chicken = mobOf('geometry.chicken.v1.12', 'entity/chicken/chicken', .95, { tint: [1.75, 1.75, 1.75] }), mobs = PAIRS.map((p, i) => mobOf(p[1], p[2], p[3], i === 1 ? { tint: [1.35, 1.35, 1.35] } : i === 4 ? { tint: [1.7, 1.7, 1.8] } : i === 5 ? { glow: .5 } : i === 7 ? { tint: [1.3, 1.25, 1.2] } : undefined));
    // each mob twice: the second one lies flat on the board as its shadow
    const shades = PAIRS.map(p => { const g = mobOf(p[1], p[2], p[3], { unlit: 1 }); g.m.flash(1, [.021, .0245, .008]); g.flat = true; return g; });
    for (const M of [mobs, shades]) {
      M[0].fit = [1.08, 1]; M[1].fit = [1.08, 1]; M[2].fit = [1.06, 1.05]; M[4].fit = [1.28, 1]; M[5].fit = [1.08, 1]; M[6].fit = [.8, .8];
      [[30, -30], [-30, 30], [14, -21], [-14, 21], [-12, -24], [12, 24], [-30, -24], [30, 24]].forEach(([y, z], i) => M[2].m.rot('leg' + i, 0, y, z)); M[6].m.rot('arms', 43); M[6].m.b.arms.position.z -= 1; M[0].m.rot('rightarm', -4).rot('leftarm', -4);
      const b = M[4].m.b; b.head.position.y += 14; b.hat.position.y -= 14; b.rightleg.position.y += 3; b.leftleg.position.y += 3; b.rightarm.position.x -= 2; b.head.scale.set(.95, 1.06, .95); // the enderman as the game puts it together
    }
    const TX = { wall: tinted('blocks/calcite', [104, 101, 110], .4), wallD: tinted('blocks/calcite', [78, 74, 82], .4), wain: tinted('blocks/planks_spruce', [98, 74, 40], .45), frame: tinted('blocks/spruce_trapdoor', [60, 41, 24], .85), cap: tinted('blocks/spruce_trapdoor', [78, 53, 30], .7), green: tinted('blocks/concrete_white', [67, 70, 32], 2.5),
      ledge: tinted('blocks/dark_oak_trapdoor', [56, 28, 13], .8), step: tinted('blocks/planks_big_oak', [38, 24, 12]), barrel: tinted('blocks/barrel_side', [78, 58, 34], .9), shelf: tinted('blocks/planks_spruce', [66, 44, 24]), green2: tinted('blocks/concrete_white', [64, 68, 27], 2.2), door: tinted('blocks/planks_spruce', [66, 44, 26]), lintel: tinted('blocks/spruce_trapdoor', [80, 54, 28], .7), bench: tinted('blocks/dark_oak_trapdoor', [46, 27, 12], .8), low: tinted('blocks/planks_big_oak', [28, 17, 9]) };
    // a spruce trapdoor as it stands on the frame: two boards with studs, upright planks between them (150 x 150 pixels of the straight view)
    const plank = draw(150, 150, x => {
      const f = (c, ...q) => { x.fillStyle = c; x.fillRect(...q); };
      for (let i = 0; i < 150; i += 4.7) for (let j = 0; j < 150; j += 9) f(`rgba(${hash(i, j, 3) > .5 ? '90,70,38' : '30,20,8'},.16)`, i, j, 4.7, 9);
      x.globalCompositeOperation = 'destination-over'; for (const [a, b, c] of [[0, 14, '#3a2511'], [14, 38, '#3f321a'], [52, 11, '#28190b'], [63, 29, '#413419'], [92, 9, '#523819'], [101, 5, '#2c1c0c'], [106, 35, '#3a2c14'], [141, 9, '#28180a']]) f(c, a, 0, b, 150); x.globalCompositeOperation = 'source-over';
      for (const y of [0, 113]) {
        f('rgba(0,0,0,.45)', 0, y ? y - 5 : 37, 150, y ? 5 : 7); f('#3a2813', 0, y, 150, 37); f('#442f18', 0, y, 150, 6); f('#2e1d0d', 0, y + 32, 150, 5); f('#2c1c0c', 20, y + 9, 106, 22); f('#403019', 20, y + 9, 104, 18); f('#543b1f', 20, y + 25, 104, 3);
        for (const a of [26, 96]) { f('#2a282f', a, y + 11, 10, 13); f('#504e58', a + 10, y + 11, 10, 13); f('#403e48', a + 5, y + 13, 7, 8); }
      }
    });
    const lid = draw(86, 40, x => { const f = (c, ...q) => { x.fillStyle = c; x.fillRect(...q); }; f('#33190a', 0, 0, 86, 40); f('#1d0d05', 0, 0, 86, 3); f('#2a1307', 20, 9, 56, 24); f('#4c2812', 22, 9, 52, 13); f('#5e3318', 22, 9, 52, 3); f('#241006', 26, 22, 34, 5); f('#472410', 60, 14, 14, 16); f('#1a0b04', 0, 36, 86, 4); });
    const step = draw(172, 88, x => { const f = (c, ...q) => { x.fillStyle = c; x.fillRect(...q); }; f('#2c1c0c', 0, 0, 172, 88); for (let j = 0; j < 2; j++) { for (let i = 0; i < 16; i++) f(hash(i, j, 5) > .5 ? 'rgba(66,42,18,.26)' : 'rgba(10,6,2,.2)', i * 10.75, j * 44 + Math.floor(hash(i, j, 6) * 3) * 11, 10.75 * (hash(i, j, 7) > .6 ? 2 : 1), 11); f('#170d05', 0, j * 44 + 34, 172, 10); f('#1a0f06', j ? 54 : 130, j * 44, 5, 34); } });
    plank.mean = '#36281a'; lid.mean = '#2c1609'; step.mean = '#24170b';
    /** The small open cupboard: two barrels lying on top of each other, X Y top left, side = +1 when its flank shows on the right. */
    const cupboard = (x, H, X, Y, side, k) => {
      const c = (r, g, b) => `rgb(${[r, g, b].map(v => Math.round(v * k)).join()})`, f = (col, a, b, w, h) => quad(x, H, X + a, Y + b, X + a + w, Y + b + h, col);
      const e = side > 0 ? X + 174 : X, d = side * 34; path(x, H, [X + 14, Y - 18, X + 160, Y - 18, X + 174, Y, X, Y]); x.fillStyle = c(78, 58, 34); x.fill(); path(x, H, [e, Y, e + d, Y - 8, e + d, Y + 62, e, Y + 88]); x.fillStyle = c(56, 47, 32); x.fill(); path(x, H, [e + d * .3, Y + 4, e + d * .42, Y + 3, e + d * .42, Y + 70, e + d * .3, Y + 74]); x.fillStyle = c(38, 30, 20); x.fill();
      for (const q of [0, 88]) { f(c(122, 88, 48), 0, q, 174, 88); f(c(142, 104, 58), 8, q, 90, 4); f(c(104, 74, 40), 60, q + 4, 60, 7); f(c(14, 9, 6), 11, q + 12, 152, 65); f(c(24, 16, 9), 15, q + 24, 144, 50); f(c(46, 34, 19), 21, q + 34, 134, 43); for (const a of [52, 108]) { f(c(13, 7, 3), a, q + 34, 22, 43); f(c(80, 64, 48), a, q + 34, 11, 22); f(c(52, 32, 18), a, q + 56, 11, 21); } }
    };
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
      for (const q of [[-260, -130, 77, 75, 77, 152, -260, 20], [-260, 575, 59, 573, 59, 660, -260, 668]]) clipped(x, H, q, () => { tiles(x, H, TX.shelf, -260, -140, 140, 160, 3, 3); tiles(x, H, TX.shelf, -260, 560, 140, 680, 3, 1); });
      tiles(x, H, TX.wain, 150, 675, 1478, 830, 14, 2); clipped(x, H, [-900, 1000, 150, 675, 150, 832, -900, 1080], () => tiles(x, H, TX.wain, -900, 675, 150, 1080, 11, 5)); clipped(x, H, [1478, 675, 2500, 990, 2500, 1125, 1478, 832], () => tiles(x, H, TX.wain, 1478, 675, 2500, 1125, 11, 5)); path(x, H, [-900, 1000, 150, 675, 150, 832, -900, 1080]); x.fillStyle = 'rgba(0,0,0,.2)'; x.fill(); path(x, H, [1478, 675, 2500, 990, 2500, 1125, 1478, 832]); x.fillStyle = 'rgba(0,0,0,.36)'; x.fill(); clipped(x, H, [-900, 1080, 150, 830, 1478, 830, 2500, 1125, 2500, 1600, -900, 1600], () => quad(x, H, -900, 828, 2500, 1600, '#131219'));
      quad(x, H, 268, 100, 1362, 690, 'rgba(0,0,0,.22)');
      // the frame: a row of trapdoors on top, a column on both sides, the studded boards stand out a little
      tiles(x, H, plank, 288, 79, 1340, 229, 7, 1); quad(x, H, 290, 116, 1338, 122, 'rgba(0,0,0,.35)'); shade(x, H, 288, 79, 1340, 229, 'rgba(0,0,0,.42)', 'rgba(0,0,0,.12)');
      for (const [a, b] of [[288, 440], [1188, 1340]]) { tiles(x, H, plank, a, 229, b, 679, 1, 3); for (const Y of [191, 341, 491, 641]) { const y1 = Math.min(Y + 75, 680), y0 = Y === 191 ? 229 : Y, src = [0, Y === 191 ? 0 : 112, 150, 38]; if (Y !== 191) { clipped(x, H, [a - 7, Y, b + 7, Y, b + 7, y1, a - 7, y1], () => tiles(x, H, plank, a - 7, Y - 112, b + 7, Y + 188, 1, 2)); } else { clipped(x, H, [a - 6, 191, b + 6, 191, b + 6, 267, a - 6, 267], () => tiles(x, H, plank, a - 6, 79, b + 6, 379, 1, 2)); } quad(x, H, a - 6, y1, b + 6, y1 + 9, 'rgba(0,0,0,.42)'); } }
      quad(x, H, 436, 224, 1188, 650, '#171105');
      const c = H(790, 420), e = H(1190, 660); clipped(x, H, [445, 235, 1180, 235, 1180, 645, 445, 645], () => { tiles(x, H, TX.green, 445, 235, 1180, 645, 4, 3); const g = x.createRadialGradient(c[0], c[1], 20, c[0], c[1], Math.hypot(e[0] - c[0], e[1] - c[1]) * 1.08); g.addColorStop(0, 'rgba(120,110,30,.14)'); g.addColorStop(.5, 'rgba(20,24,8,.14)'); g.addColorStop(1, 'rgba(6,8,4,.55)'); quad(x, H, 445, 235, 1180, 645, g); });
      shade(x, H, 445, 235, 1180, 262, 'rgba(0,0,0,.5)', 'rgba(0,0,0,0)'); if (T > 25.45) quad(x, H, 445, 235, 1180, 645, 'rgba(6,12,2,.3)');
      // the shelf below the board, two dark steps and the cupboards
      clipped(x, H, [418, 644, 1210, 644, 1246, 668, 384, 668], () => { tiles(x, H, lid, 384, 640, 1246, 668, 10, 1); quad(x, H, 384, 640, 1246, 668, 'rgba(10,3,0,.4)'); }); tiles(x, H, lid, 384, 666, 1246, 704, 10, 1);
      tiles(x, H, step, 415, 704, 1215, 770, 5, 1); shade(x, H, 415, 704, 1215, 772, 'rgba(0,0,0,.75)', 'rgba(0,0,0,.4)'); tiles(x, H, step, 384, 770, 1246, 876, 5, 1); quad(x, H, 384, 768, 1246, 773, 'rgba(90,60,30,.35)');
      cupboard(x, H, 210, 700, 1, 1); cupboard(x, H, 1246, 700, -1, .78);
      if ((T > 23.083 && T < 23.153) || (T > 23.253 && T < 23.3)) { const k = T < 23.2 ? 1 : .45; x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = `rgba(150,130,96,${k})`; path(x, H, [-300, -200, T < 23.2 ? 120 : -40, -200, 118, 675, -300, 800]); x.fill(); x.fillStyle = `rgba(130,84,20,${k})`; path(x, H, [-300, 800, 150, 675, 210, 675, 210, 830, -300, 960]); x.fill(); x.restore(); }
      if (T > 23.083 && T < 23.386) { for (const q of [[436, 224, 445, 650], [1180, 224, 1194, 650], [436, 222, 1190, 235], [385, 644, 1245, 668]]) quad(x, H, ...q, 'rgba(255,170,80,.34)'); const [gx, gy] = [913, 400], g = x.createRadialGradient(gx, gy, 60, gx, gy, 460); g.addColorStop(0, 'rgba(180,170,20,.8)'); g.addColorStop(.45, 'rgba(120,120,10,.3)'); g.addColorStop(1, 'rgba(90,90,10,0)'); x.save(); x.globalCompositeOperation = 'lighter'; clipped(x, H, [445, 235, 1180, 235, 1180, 645, 445, 645], () => { x.fillStyle = g; x.fillRect(0, 0, 1600, 900); }); x.restore(); }
      // lamp light over the frame, colder once the riddle is gone
      const L = H(800, 190), g = x.createRadialGradient(L[0], L[1], 10, L[0], L[1], 430); g.addColorStop(0, `rgba(200,110,30,${T < 26.1 ? .09 : .04})`); g.addColorStop(1, 'rgba(200,110,30,0)'); x.fillStyle = g; x.fillRect(0, 0, 1600, 900);
      if (T > 26.1) { x.fillStyle = `rgba(40,40,120,${.1 * seg(T, 26.1, 26.4) * (1 - .5 * seg(T, 27.0, 27.4))})`; x.fillRect(0, 0, 1600, 900); }
      const v = x.createRadialGradient(800, 430, 320, 800, 450, 1000); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,8,.42)'); x.fillStyle = v; x.fillRect(0, 0, 1600, 900);
    }
    const dark = new Map(), silhouette = n => { if (!dark.has(n)) { const s = img('items/' + n), c = canvas(s.width, s.width), q = c.getContext('2d'); q.drawImage(s, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#000'; q.fillRect(0, 0, s.width, s.width); dark.set(n, c); } return dark.get(n); };
    const drop = (x, n, X, Y, s, rot = 0) => { x.imageSmoothingEnabled = false; x.save(); x.translate(X, Y); x.rotate(rot); x.globalAlpha = .45; for (let q = 1; q <= 4; q++) x.drawImage(silhouette(n), -s / 2 + q * 4, -s / 2 + q * 11, s, s); x.globalAlpha = 1; x.drawImage(img('items/' + n), -s / 2, -s / 2, s, s); x.restore(); };
    const glow = (x, on, k = 14) => { x.shadowColor = on; x.shadowBlur = k; };
    const flip = T => T > 23.383 && T < 23.45, equals = (x, X, Y, w, cold) => { const h = w * .84; x.fillStyle = cold ? '#2aa5bd' : '#121214'; x.fillRect(X - w / 2, Y - h / 2, w, h); glow(x, 'rgba(255,255,230,.8)'); x.fillStyle = '#fbfbf6'; for (const d of [-.26, .17]) x.fillRect(X - w * .36, Y + d * h, w * .72, h * .18); x.shadowBlur = 0; };
    const percent = (x, s, X, Y, h, col, cold) => { x.save(); glow(x, 'rgba(0,0,0,.5)', 8); const o = { sx: 1.04, space: .35 }, n = s + ' %'; pix(x, n, X, Y, h, col, { ...o, edge: cold ? '#2aa5bd' : '#17120f' }); glow(x, col, h * (col > '#fff' ? .07 : .02)); pix(x, n, X, Y, h, col, o); x.restore(); };
    /** Black sea creature as a shadow: middle (X, Y), body size s. */
    const guardian = (x, X, Y, s, cold) => {
      const body = () => { x.fillRect(-68, -68, 138, 138); for (const [a, l, b = 62] of [[-2.36, 58], [-.8, 54], [2.4, 58], [.75, 58], [-1.53, 34], [1.72, 30], [1.42, 26], [3.14, 26], [0, 30]]) { x.save(); x.rotate(a); x.fillRect(b, -11, l, 21); x.restore(); } };
      x.save(); x.translate(X, Y); x.scale(s / 140, s / 140); if (!cold && s > 100) for (const [dx, dy, a] of [[-26, 34, .22], [-12, 52, .2]]) { x.save(); x.translate(dx, dy); x.fillStyle = `rgba(0,0,0,${a})`; body(); x.restore(); }
      x.fillStyle = cold || '#09080a'; body(); if (!cold) { x.fillStyle = 'rgba(70,68,78,.22)'; x.fillRect(-68, -68, 16, 138); x.fillStyle = 'rgba(60,58,68,.12)'; x.fillRect(-52, -68, 122, 9); } x.restore();
    };
    // over the figure and the mobs
    const front = (x, t) => {
      const T = t + T0;
      if (T >= 18.6 && T < 25.45) { const [X, Y, w] = EQUAL(T), s = T < 18.667 ? 1 : 1; equals(x, X, Y, w * s, flip(T)); }
      if (T >= 19.1 && T < 20.45) { const [X, Y, s] = MEAT(T); drop(x, 'chicken_raw', X, Y, s, .05 * Math.sin(T * 5)); }
      PAIRS.forEach((p, i) => { if (T < p[0] || T >= (PAIRS[i + 1]?.[0] ?? 23.083)) return; const [k, tall] = grown(i, T, .55); x.save(); x.translate(p[8], p[9] + (1 - k) * 20); x.scale(1, tall); drop(x, p[7], 0, 0, p[10] * k, .08 * Math.sin(T * 6 + i)); x.restore(); });
      if (T >= 19.2 && T < 25.45) {
        let i = 0; while (i < NUM.length - 1 && T >= NUM[i + 1][0]) i++; const s = NUM[i][1], v = parseFloat(s.replace(',', '.')), [X, Y, h] = PCT(T), yellow = [[24.45, 24.583], [24.85, 24.983], [25.183, 25.317]].some(([a, b]) => T > a && T < b);
        const pulse = 1 + (T > 20.55 && T < 23.13 ? .06 * Math.max(0, 1 - (T - NUM[i][0]) / .06) : 0) + (T > 24.183 && T < 24.25 ? .28 : 0);
        percent(x, s, X, Y, h * pulse, yellow ? '#fff8d2' : v < 5 ? T > 23.1 ? T > 23.38 ? '#f2866a' : '#ff9f88' : v > 2 ? '#ffc8a8' : v > .7 ? '#fdbc98' : '#fab08c' : '#ffffff', flip(T));
      }
      // the riddle
      const e = Math.max(0, T - 23.13), cold = T > 23.383 && T < 23.45; if (T > 23.083 && T < 25.45) { const [ex, ey] = [curve(T, [23.13, 584, 23.2, 570, 23.27, 566, 23.35, 572, 23.39, 598, 23.5, 604]), curve(T, [23.13, 366, 23.2, 372, 23.3, 370, 23.5, 372])]; guardian(x, ex, ey, curve(T, [23.15, 82, 23.17, 240, 23.23, 240, 23.27, 198, 23.35, 198, 23.38, 176, 23.47, 160, 23.55, 156]), cold ? '#17788d' : null); }
      if (T >= 23.3 && T < 25.45) { const k = curve(T, [23.3, .12, 23.4, .24, 23.44, .24, 23.45, 1.24, 23.5, 1.24, 23.52, 1]), [X, Y] = [curve(T, [23.3, 1030, 23.5, 950]), curve(T, [23.3, 380, 23.5, 390])]; x.save(); pix(x, '?', X, Y, 108 * k, '#ffffff', { edge: '#17120f', sx: 1.1 }); glow(x, '#fff', 8); pix(x, '?', X, Y, 108 * k, '#ffffff', { sx: 1.1 }); x.restore(); }
      // shock wave: rings, yellow-green light, flying white cubes, a short cold white flash
      if (T > 23.083 && e < .95) {
        const mx = curve(T, [23.13, 914, 23.3, 918, 23.35, 902, 23.386, 816, 23.6, 822]), my = curve(T, [23.13, 400, 23.35, 400, 23.386, 448, 23.45, 470]);
        const veil = cold ? .3 : curve(T, [23.13, 0, 23.2, 0, 23.27, .04, 23.34, .07, 23.4, .08, 23.47, .07, 23.55, .06, 23.62, .05, 23.7, .04, 23.8, .03, 23.95, 0]); x.fillStyle = `rgba(${cold ? '240,234,232' : '228,206,196'},${veil})`; x.fillRect(0, 0, 1600, 900);
        const disk = (r, a, col, core = 0) => { if (r < 1 || a < .005) return; let f = `rgba(${col},${a})`; if (core) { const g = x.createRadialGradient(mx, my, 0, mx, my, r); g.addColorStop(0, `rgba(255,255,236,${core})`); g.addColorStop(1, `rgba(${col},${a})`); f = g; } x.fillStyle = f; x.beginPath(); x.arc(mx, my, r, 0, 7); x.fill(); };
        if (T < 23.153) { if (T > 23.117) disk(236, .26, '255,252,214', .4); x.save(); glow(x, 'rgba(255,240,120,.9)', 50); disk(T < 23.117 ? 98 : 146, T < 23.117 ? .92 : .7, '255,254,240'); x.restore(); }
        else if (T < 23.385) { const w = [[23.153, 508, .22, 228, .28, .5], [23.25, 750, .13, 320, .14, .3], [23.317, 890, .08, 412, .1, .14]].filter(q => T >= q[0]).pop(); disk(w[1], w[2], '226,222,214'); disk(w[3], w[4], '250,248,214', w[5]); }
        else if (T < 23.62) disk(curve(T, [23.445, 492, 23.45, 618, 23.52, 660, 23.62, 760]), curve(T, [23.385, .3, 23.445, .3, 23.45, .1, 23.52, .06, 23.62, 0]), '250,250,248');
        // they jump from place to place every second frame, like everything here
        const n = Math.max(0, Math.floor((T - 23.083) * 15)), a = Math.min(7, n), late = Math.max(0, n - 7); for (let i = 0; i < CUBES.length; i++) {
          const c = CUBES[i], X = c[a * 3] * 2 + (c[21] - c[18]) * .8 * late, Y = c[a * 3 + 1] * 2 + (c[22] - c[19]) * .8 * late + 12 * late * late, size = c[a * 3 + 2] * (a < 2 ? 1.75 : 1.45) * (1 - .2 * late); if (size < 3) continue;
          x.globalAlpha = T < 23.38 ? 1 : T < 23.65 ? .85 : .6; if (T < 23.38) glow(x, '#fffbe6', T < 23.15 ? 7 : 3); cube(x, X, Y, size, a ? hash(i, 4) * 1.6 + n * .35 * (hash(i, 5) - .5) : 0, a ? .5 + hash(i, 6) * .5 : .06, T < 23.38 ? [255, 254, 248] : [222, 212, 208]); x.shadowBlur = 0; x.globalAlpha = 1;
        }
      }
      // where the figure went down: three small cubes come up and shrink
      const puff = [[24.183, 24.25, [22, 878, 44]], [24.25, 24.317, [45, 862, 90]], [24.317, 24.45, [72, 835, 80, 22, 873, 50, 72, 893, 40]], [24.45, 24.583, [106, 803, 50, 38, 839, 36, 99, 871, 34]], [24.583, 24.717, [142, 765, 23, 61, 805, 18, 133, 837, 18]]].find(b => T >= b[0] && T < b[1]);
      if (puff) for (let i = 0; i < puff[2].length; i += 3) { const [X, Y, q] = puff[2].slice(i, i + 3); cube(x, X, Y, q, .12, .35, T < 24.317 ? [172, 150, 158] : [168, 164, 178]); }
      // everything bursts into white cubes, which gather again
      const step = BURST.filter(b => T >= b[0] && T < b[1])[0]; if (step) { x.save(); x.translate(480, 180); x.scale(1.022, 1.022); for (const c of step[2]) for (let i = 0; i < c.length; i += 3) { const [X, Y, S] = [c[i], c[i + 1], c[i + 2]], last = T > 26.09, low = last && i === c.length - 3; if (S > 16 && !last) { x.fillStyle = '#74727f'; x.fillRect(X - S / 2 - S * .1, Y - S / 2 + S * .04, S, S); } if (last && T > 26.16) glow(x, 'rgba(150,130,255,.8)', low ? 26 : 10); x.fillStyle = low && T > 26.16 ? '#bcaeff' : last ? '#cfcbdd' : X > 250 && X < 400 && Y < 230 ? '#c6c5ca' : '#b0aebb'; x.fillRect(X - S / 2, Y - S / 2, S, S); x.shadowBlur = 0; } x.restore(); }
    };
    /** Black voxel hole with the question mark, painted on the board (straight view coordinates). */
    function hole(x, H, T) {
      if (T < 26.25) return; const of = (...q) => { let i = 0; while (i < q.length - 2 && T >= q[i + 2]) i += 2; return q[i + 1]; }, tall = of(0, 324, 26.317, 211, 26.45, 241, 27.78, 272, 27.85, 241), rot = of(0, 0, 26.75, .11, 27.083, -.09, 27.44, .09, 27.77, 0);
      at(x, H, 814, 411, () => {
        const S = 17.3, k = tall / 241, blob = (dy, col) => { x.fillStyle = col; [3, 5, 6, 6, 6, 6, 6, 6, 6, 6, 5.5, 5, 4, 3].forEach((n, j) => x.fillRect(-n * S * 1.01, (j - 7) * S + dy / k, 2 * n * S * 1.01, S + .7)); };
        x.save(); x.scale(1, k); x.rotate(rot); blob(56, 'rgba(18,16,12,.36)'); blob(0, '#08070a'); x.restore();
        const [w, h] = T < 26.65 ? [0, 0] : T < 26.75 ? [.3, 32] : T < 26.833 ? [1.09, 142] : [curve(T, [26.9, 1, 27.1, 1.04]), curve(T, [26.9, 90, 27.1, 98])]; if (w) { x.scale(w * 1.17 * 90 / h, 1); glow(x, 'rgba(255,255,255,.8)', 9); pix(x, '?', 0, 0, h, '#ffffff'); x.shadowBlur = 0; }
      });
    }
    // where the standing mob's shadow falls: middle, width and height in the picture
    const shadow = (x, T) => { let q = null; if (T >= 18.6 && T < 20.5) { const [X, Y, h] = CHICKEN(T); q = [X, Y, h * .42, h * .62]; } if (!q) return; x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 16; x.shadowOffsetX = 4000; x.fillStyle = '#000'; x.fillRect(q[0] - q[2] / 2 + 8 - 4000, q[1] - q[3] / 2 + 46, q[2], q[3]); x.restore(); };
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
    // the arm he scratches with: fist, brighter cuff and sleeve as one straight piece (pixels, the fist points up), and the upper arm
    const cloth = new THREE.MeshBasicMaterial({ color: '#0b0b0d' }), skinOf = c => mat({ map: tex(draw(4, 4, x => { x.fillStyle = c; x.fillRect(0, 0, 4, 4); }), { mips: false }) }), part = (w, h, y, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, w).translate(0, y, 0), m);
    const FIST = new THREE.Group(), UPPER = part(3.7, 6, 0, cloth); FIST.add(part(4, 2.1, .35, skinOf('#c9cbd6')), part(4, .8, -1.1, skinOf('#e9ebf4')), part(4.3, 4.7, -3.8, cloth)); scene.add(FIST, UPPER);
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
    /** An arm by the places of shoulder, elbow and hand [x, y, depth]; px = size of a model pixel on screen. The elbow is where it belongs, the rest follows the directions. */
    const fold = (k, a, b, c, px, move) => {
      const at = ([X, Y, z]) => new THREE.Vector3(...W(X + move, Y + move * .4, z)), E = at(b), up = E.clone().sub(at(a)).normalize(), fore = at(c).sub(E).normalize(), z = fore.clone().addScaledVector(up, -fore.dot(up)).normalize(), y = up.clone().negate(), m = px * 16 / 100;
      scene.add(J[k]); J[k].quaternion.setFromRotationMatrix(M4.makeBasis(y.clone().cross(z), y, z)); J[k].scale.setScalar(m); J[k].position.copy(E).addScaledVector(up, -m / 4); P.limbs[k].forEach(l => l.bend(Math.acos(clamp(up.dot(fore), -1, 1)) * 180 / Math.PI));
    };
    const q = new THREE.Quaternion(), D = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
    return t => {
      const T = t + T0, wild = T > 23.253, [hx, hy, hw, spin] = TUMBLE(T < 23.8 ? 23.2 + Math.floor((Math.max(23.2, T) - 23.183) * 15) / 15 : T), sr = Math.sin(spin * Math.PI / 180), cr = Math.cos(spin * Math.PI / 180); let [cx, chin, w, turn] = HEAD(T); if (wild) [cx, chin, w, turn] = [hx + hw / 2 * sr, hy + hw / 2 * cr, hw, 82]; const s = w / 50, u = s / 16, yaw = turn * Math.PI / 180;
      const fly = wild ? 1 : 0; P.visible = T < 24.28;
      P.set({ armR: wild ? [70, 0, 6, 80] : [0, 0, 0, 0], armL: wild ? [100, 0, -4, 50] : [0, 0, 0, 0], legR: [2, 0, 3, 3], legL: [-2, 0, 3, 3], head: wild ? [20, 24, 0] : [2 * wobble(t, 3, .8) + (T > 20.55 && T < 23.13 ? -6 : 0), 3 * wobble(t, 4, .7), 1.5 * wobble(t, 5, .6)], ground: 0 });
      P.scale.setScalar(s); P.rotation.order = 'ZYX'; P.rotation.set(0, yaw, wild ? spin * Math.PI / 180 : 0);
      // thrown back, he turns about his head, not his feet
      const head = W(cx, chin), roll = P.rotation.z; P.position.set(head[0] + 24 * u * Math.sin(roll), head[1] - 24 * u * Math.cos(roll), -4 * u); P.updateMatrixWorld(true);
      const [rx, ry, lx, ly] = ARMS(T), near = curve(T, [18.3, .75, 19.0, .65, 19.1, .15, 23.13, .2, 23.3, 1]), inv = P.quaternion.clone().invert();
      for (const [j, parent, home] of HOME) { if (j.parent !== parent) parent.add(j); j.position.copy(home); j.scale.setScalar(1); }
      SLEEVES.forEach(m => m.visible = T < 18.6);
      const think = T >= 20.55 && !wild; FIST.visible = UPPER.visible = think; J.armR.visible = !think; if (think) {
        let n = 0; while (n < SCRATCH.length - 1 && T >= SCRATCH[n + 1][0]) n++; const [nx, ny, size, tilt, pitch, look, turn, G, dir, roll, px, U4, ...far] = THINK[SCRATCH[n][1]], move = T < 23.08 ? curve(T, DRIFT) : 0, grow = T < 23.08 ? 1 + .1 * seg(T, 21.6, 22.6) : 1;
        P.set({ armR: [0, 0, 0, 0], armL: [0, 0, 0, 0], legR: [2, 0, 3, 3], legL: [-2, 0, 3, 3], head: [pitch, look - turn, tilt], ground: 0 }); const ks = size * grow / 50; P.scale.setScalar(ks); P.rotation.set(0, turn * Math.PI / 180, 0);
        const c = W(nx + move, ny + move * .4); P.position.set(c[0], c[1] - 24 * ks / 16, 0); fold('armL', far[0], far[1], far[2], far[3] * grow, move);
        const lay = (g, X, Y, z, d, turn, m) => { const at = new THREE.Vector3(...W(X + move, Y + move * .4, z)), v = new THREE.Vector3(0, 0, V).sub(at).normalize(), h = new THREE.Vector3(0, 1, 0).cross(v).normalize(), y = h.clone().multiplyScalar(d[0]).addScaledVector(v.clone().cross(h), d[1]).addScaledVector(v, d[2]).normalize(), a = y.clone().cross(v).normalize(), b = a.clone().cross(y), q = turn * Math.PI / 180, X3 = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)); g.quaternion.setFromRotationMatrix(M4.makeBasis(X3, y, X3.clone().cross(y))); g.position.copy(at); g.scale.setScalar(m / 100 * (V - z) / V); };
        lay(FIST, G[0], G[1], 1.5, dir, roll, px * grow); lay(UPPER, (U4[0] + U4[2]) / 2, (U4[1] + U4[3]) / 2, .9, [U4[0] - U4[2], U4[3] - U4[1], 0], 0, px * grow); UPPER.scale.y *= Math.hypot(U4[0] - U4[2], U4[3] - U4[1]) / px / 6;
      }
      if (!think && !wild) for (const [k, X, Y, side, g, roll] of [['armR', rx, ry, -1, 210, -10], ['armL', lx, ly, 1, 186, 18]]) {
        if (T < 18.6) { reach(k, X, Y + 150 * (1 - seg(T, 15.83, 15.97)), g * Math.min(w / 313, 1.2), roll + 3 * Math.sin(T * 3 + side), clamp((cx + side * .75 * w - X) / 420, -.9, .9), .42); continue; }
        const S = J[k].getWorldPosition(new THREE.Vector3()), L = 8 * u; let z = S.z; for (let i = 0; i < 6; i++) { const p = W(X, Y, z), dd = Math.hypot(p[0] - S.x, p[1] - S.y); z = S.z + Math.sqrt(Math.max(0, L * L - dd * dd)) * near; }
        const p = W(X, Y, z); D.set(p[0] - S.x, p[1] - S.y, z - S.z).normalize().applyQuaternion(inv); J[k].quaternion.setFromUnitVectors(down, D);
      }
      P.gleam(.15); P.flash(.8 * fly, T < 23.31 ? [.9, .06, .035] : T < 23.45 ? [.6, .12, .12] : [.26, .05, .06]);
      // mobs
      const put = (g, X, Y, h, e, ry) => { g.visible = e; if (!e) return; const Z = g.flat ? .02 : .4, p = W(X, Y, Z); g.position.set(...p); g.scale.setScalar(h / 100 / g.H * (V - Z) / V); if (g.flat) g.scale.z *= .01; if (g.fit) { g.scale.x *= g.fit[0]; g.scale.z *= g.fit[0]; g.scale.y *= g.fit[1]; } g.rotation.set(.05, ry, .03 * Math.sin(T * 6)); };
      for (const M of [mobs, shades]) for (let i = 0; i < 12; i++) { const ring = i / 4 | 0, a = ([38, 0, 45][ring] + 90 * (i % 4) + 8 * Math.sin(T * 9 + ring)) * Math.PI / 180, R = [9, 7, 5][ring]; M[5].m.b['upperbodyparts' + i].position.set(Math.cos(a) * R, [[25, 22.7], [15.7, 18.6], [11.6, 11.6]][ring][i % 2], Math.sin(a) * R); }
      const [chx, chy, chh] = CHICKEN(T); put(chicken, chx, chy, chh * .93, T >= 18.367 && T < 20.47, .06 + .12 * Math.sin(T * 4));
      PAIRS.forEach((p, i) => { const [k, tall] = grown(i, T); for (const M of [mobs, shades]) { const f = M === shades; put(M[i], p[4] + (f ? 15 * k : 0), p[5] + (f ? 66 * k : 0), p[6] * k, T >= p[0] && T < (PAIRS[i + 1]?.[0] ?? 23.083), (i === 2 ? .16 : .12) + .12 * Math.sin(T * 4 + i)); M[i].scale.y *= tall; } });
      cam.fov = 2 * Math.atan(4.5 / V) * 180 / Math.PI; cam.up.set(0, 1, 0); cam.position.set(0, 0, V); cam.lookAt(0, 0, 0);
      st.ambient = T < 19.1 ? [[.25, .24, .32], [.14, .12, .12]] : [[.35, .34, .36], [.17, .16, .165]]; st.sun = { dir: [-.4, .55, 1], at: [0, 0, 0], size: 14, col: [.33, .3, .27], soft: .02 }; st.rim = T < 19.1 ? [.03, .03, .06] : [.02, .02, .02];
      st.points = fly > 0 || (T > 23.13 && T < 23.7) ? [{ pos: [0, 0, 3], col: [3, 2.5, 1.7], k: .5 - .5 * seg(T, 23.16, 23.5), r: 14 }] : [];
      Object.assign(st.post, { bloom: .1, thr: .9, vig: 0, tone: 0, grain: 0, sat: 1, exposure: curve(T, [23.082, 1, 23.084, 2.3, 23.149, 2.3, 23.151, 1.9, 23.2, 1.9, 23.27, 1.7, 23.34, 1.55, 23.38, 1.55, 23.385, 1.5, 23.448, 1.5, 23.452, 1.6, 23.53, 1.55, 23.6, 1.5, 23.67, 1.3, 23.8, 1.05, 24, 1]), zoom: T > 15.7 && T < 15.77 ? .08 : 0 });
    };
  }
};
