// Long film 2, 28.20-39.93: the Witch panel rises over a grey brick wall, its slots fill and are ticked green in close-up, the mob name spins
// like a slot machine, the panel shrinks to the three slots of the Creeper and the record sends notes.
// Flat painted in perspective; numbers are pixels of a 1600 x 900 picture, times are film times (T = t + 28.2).
import { THREE, img, draw, curve, seg, clamp, mix, hash, text } from '../index.js';
import { homography, at, quad, pix, greywall } from '../parts/film2.js';

// where the four corners of the panel are, followed frame by frame: [shot time, TL, TR, BR, BL]
const WITCH = [
  [0.0,413,728,1328,744,1437,998,399,1014],
  [0.067,410,558,1468,568,1480,838,408,817],
  [0.133,404,445,1482,450,1480,722,401,704],
  [0.2,395,373,1493,375,1491,652,391,634],
  [0.267,385,327,1508,328,1507,612,379,593],
  [0.333,372,300,1526,301,1525,594,363,572],
  [0.4,356,288,1546,290,1546,594,345,567],
  [0.467,339,281,1569,285,1570,601,324,568],
  [0.533,320,274,1595,279,1595,609,301,570],
  [0.6,300,267,1621,273,1622,618,277,571],
  [0.667,278,259,1647,267,1649,627,251,572],
  [0.733,257,252,1673,261,1677,636,225,574],
  [0.8,235,245,1687,256,1700,644,198,575],
  [0.867,214,238,1693,252,1716,652,171,577],
  [0.933,194,232,1705,248,1727,657,147,578],
  [1.0,176,228,1712,243,1736,661,127,578],
  [1.067,162,225,1711,240,1735,663,110,579],
  [1.133,146,223,1687,239,1712,660,93,579],
  [1.2,126,221,1672,237,1698,658,72,581],
  [1.267,102,220,1658,234,1687,655,47,583],
  [1.333,73,219,1643,230,1676,652,18,585],
  [1.4,41,218,1613,228,1650,646,-14,589],
  [1.467,5,217,1582,226,1622,640,-50,594],
  [1.533,-35,216,1550,224,1593,633,-89,599],
  [1.6,-77,215,1516,222,1562,627,-130,605],
  [1.667,-122,214,1483,220,1528,620,-174,613],
  [1.733,-169,214,1434,222,1491,614,-222,622],
  [1.8,-217,212,1402,220,1462,609,-269,631],
  [1.867,-266,212,1372,219,1434,604,-317,641],
  [1.933,-315,211,1343,218,1408,600,-366,652],
  [2.0,-363,210,1318,217,1384,596,-414,662],
  [2.067,-409,209,1294,215,1365,594,-461,673],
  [2.133,-453,208,1274,214,1347,592,-506,684],
  [2.2,-493,207,1258,213,1333,590,-547,693],
  [2.267,-528,205,1246,211,1322,589,-583,702],
  [2.333,-556,202,1237,210,1316,589,-614,709],
  [2.4,-574,200,1235,209,1315,590,-637,713],
  [2.467,-582,198,1240,207,1321,590,-647,714],
  [2.533,-568,195,1261,204,1344,593,-636,710],
  [2.6,-535,190,1298,201,1381,596,-606,702],
  [2.667,-485,184,1352,196,1435,602,-554,690],
  [2.733,-421,178,1421,192,1505,610,-494,676],
  [2.8,-347,171,1506,187,1593,621,-427,663],
  [2.867,-266,165,1610,181,1699,636,-352,650],
  [2.933,-181,158,1732,175,1828,657,-275,638],
  [3.0,-95,151,1876,169,1980,682,-197,628],
  [3.067,-9,145,2048,161,2168,718,-119,621],
  [3.133,76,139,2254,151,2396,763,-44,615],
  [3.2,156,134,2490,140,2667,821,27,613],
  [3.267,231,128,2770,126,2993,894,93,612],
  [3.333,299,123,3084,110,3380,982,152,614],
  [3.4,359,118,3441,91,3847,1091,202,617],
  [3.467,408,114,3796,72,4331,1207,243,620],
  [3.533,446,111,4147,52,4826,1326,274,624],
  [3.6,470,109,4396,39,5204,1418,294,626],
  [3.667,477,108,4485,32,5325,1445,300,627],
  [3.733,474,108,4454,35,5291,1439,297,626],
  [3.8,464,109,4369,36,5177,1410,288,626],
  [3.867,448,110,4243,37,4992,1359,275,625],
  [3.933,426,111,4086,36,4749,1292,256,624],
  [4.0,400,113,3903,37,4490,1223,233,624],
  [4.067,369,115,3711,38,4231,1155,206,624],
  [4.133,334,118,3519,39,3974,1088,175,624],
  [4.2,295,120,3333,40,3729,1025,140,625],
  [4.267,253,123,3154,42,3503,970,102,626],
  [4.333,207,127,2984,44,3294,919,61,628],
  [4.4,159,131,2821,48,3096,873,16,632],
  [4.467,108,134,2672,50,2919,833,-32,636],
  [4.533,55,138,2531,54,2756,798,-82,641],
  [4.6,0,142,2403,58,2609,768,-135,646],
  [4.667,-57,146,2287,62,2478,743,-190,653],
  [4.733,-116,150,2181,67,2358,723,-247,660],
  [4.8,-175,153,2086,71,2250,706,-305,666],
  [4.867,-234,155,1999,76,2157,693,-366,674],
  [4.933,-294,156,1922,81,2072,684,-427,681],
  [5.0,-354,156,1853,86,1997,677,-488,687],
  [5.067,-412,154,1791,92,1931,672,-551,693],
  [5.133,-472,150,1736,97,1870,669,-615,697],
  [5.2,-540,144,1679,104,1809,668,-691,702],
  [5.267,-619,135,1620,110,1746,667,-781,706],
  [5.333,-708,123,1561,116,1683,668,-883,711],
  [5.4,-811,107,1503,122,1620,669,-1000,715],
  [5.467,-922,88,1446,126,1559,671,-1132,719],
  [5.533,-1045,65,1389,130,1500,674,-1276,723],
  [5.6,-1186,38,1333,133,1442,677,-1449,727],
  [5.667,-1336,7,1280,135,1386,679,-1638,731],
  [5.733,-1502,-30,1228,136,1332,683,-1849,735],
  [5.8,-1690,-72,1180,135,1281,685,-2085,739],
  [5.867,-1897,-121,1134,134,1232,688,-2353,743],
  [5.933,-2115,-174,1091,131,1187,691,-2640,747],
  [6.0,-2325,-227,1053,128,1146,694,-2923,749],
  [6.067,-2528,-278,1018,124,1110,696,-3205,750],
  [6.133,-2758,-337,988,121,1078,698,-3525,752],
  [6.2,-3001,-401,962,118,1051,699,-3894,760],
  [6.267,-3200,-453,943,114,1030,700,-4180,764],
  [6.333,-3346,-492,930,112,1015,701,-4391,767],
  [6.4,-4336,-749,920,114,981,692,-5713,857],
  [6.467,-4261,-728,934,114,989,692,-5517,848],
  [6.533,-3916,-642,968,128,1015,686,-4914,835],
  [6.6,-3002,-426,1020,148,1061,681,-3584,775],
  [6.667,-2186,-235,1080,171,1116,673,-2525,726],
  [6.733,-1526,-80,1144,193,1172,665,-1697,689],
  [6.8,-1041,32,1206,215,1228,657,-1139,665],
  [6.867,-677,114,1265,232,1280,649,-732,648],
  [6.933,-409,173,1316,247,1327,642,-448,637],
  [7.0,-228,212,1358,259,1365,634,-249,630],
  [7.067,-89,240,1394,269,1399,628,-102,625],
  [7.133,12,260,1424,276,1426,622,5,621],
  [7.2,82,273,1445,280,1447,618,79,618],
  [7.267,124,281,1459,283,1460,616,123,616],
  [7.333,138,284,1464,284,1464,615,137,616],
  [7.4,138,284,1464,284,1464,615,137,616],
  [7.467,138,284,1464,284,1464,615,137,616],
  [7.533,144,284,1457,284,1457,614,144,615],
  [7.6,145,284,1456,285,1456,614,145,614],
  [7.667,146,284,1455,285,1455,614,146,614],
  [7.733,147,285,1454,285,1454,613,147,614],
  [7.8,148,285,1453,286,1452,613,148,613],
  [7.867,149,285,1452,286,1452,613,149,613],
  [7.933,150,285,1451,286,1451,612,150,613],
  [8.0,151,286,1450,286,1450,612,151,613],
  [8.067,152,286,1449,287,1449,612,152,612],
  [8.133,153,286,1448,287,1448,612,153,612],
  [8.2,154,287,1447,287,1447,611,154,612],
  [8.267,155,287,1446,288,1446,611,156,611],
  [8.333,157,287,1444,288,1444,611,157,611],
  [8.4,158,288,1443,288,1443,610,159,611],
  [8.467,160,288,1441,289,1441,610,160,610],
  [8.533,162,288,1439,289,1439,610,162,610],
  [8.6,164,289,1437,290,1437,609,165,609],
  [8.667,166,288,1434,289,1434,609,167,609],
  [8.733,168,291,1432,290,1432,610,170,612]];
const CREEPER = [
  [9.1,514,285,1084,285,1077,610,512,612],
  [9.2,511,283,1107,279,1103,620,513,622],
  [9.3,481,259,1120,266,1110,631,480,626],
  [9.4,471,265,1123,264,1124,639,472,642],
  [9.5,471,255,1130,258,1132,636,471,638],
  [9.6,462,257,1130,260,1132,645,461,644],
  [9.7,463,253,1137,253,1140,643,463,644],
  [9.8,460,254,1139,254,1141,647,458,646],
  [9.9,458,251,1142,251,1142,647,458,646],
  [10.0,458,252,1144,251,1144,648,458,647],
  [10.1,457,251,1143,250,1143,648,456,647],
  [10.2,457,251,1144,251,1144,648,457,647],
  [10.3,457,251,1144,250,1144,648,457,647],
  [10.4,457,251,1144,250,1144,648,457,647],
  [10.5,457,251,1144,250,1144,648,457,647],
  [10.6,457,251,1144,250,1144,648,457,647],
  [10.7,457,251,1144,250,1144,648,457,647],
  [10.8,457,251,1144,250,1144,648,457,647],
  [10.9,457,251,1144,250,1144,648,457,647],
  [11.0,457,251,1144,250,1144,648,457,647],
  [11.1,457,251,1143,251,1143,648,457,647],
  [11.2,459,252,1142,252,1142,647,458,646],
  [11.3,462,254,1138,254,1138,645,462,644],
  [11.4,468,257,1133,257,1133,642,467,641],
  [11.5,475,262,1125,261,1125,637,475,636],
  [11.6,488,268,1113,268,1112,630,488,630],
  [11.7,508,280,1092,280,1091,618,509,617]];
const column = (a, k) => a.flatMap(r => [r[0], r[k]]);
const corners = TAB => { const C = Array.from({ length: 8 }, (_, i) => column(TAB, i + 1)); return t => C.map(c => curve(t, c)); };
const W8 = 160.6, W3 = 70.6, HIGH = 41, slotX = i => i === 0 ? 6 : 28.6 + 18 * (i - 1);
const DROPS = ['potion_bottle_empty', 'glowstone_dust', 'gunpowder', 'redstone_dust', 'spider_eye', 'stick', 'sugar'];
const IN = [28.87, 29.13, 29.47, 29.73, 29.95, 30.34, 30.68], OK = [32.02, 32.42, 32.89, 33.38, 33.68, 34.18, 34.66];
// the reel: time a name arrives, spawn egg, name
const REEL = [[0, 'spawn_eggs/spawn_egg_witch', 'Witch'], [35.82, 'spawn_eggs/spawn_egg_zombie', 'Zombie'], [35.87, 'spawn_eggs/spawn_egg_skeleton', 'Skeleton'], [35.9, 'spawn_eggs/spawn_egg_spider', 'Spider'], [35.93, 'spawn_eggs/spawn_egg_enderman', 'Enderman'], [35.96, 'spawn_eggs/spawn_egg_blaze', 'Blaze'], [36.0, 'spawn_eggs/spawn_egg_pillager', 'Pillager'], [36.04, 'spawn_eggs/spawn_egg_phantom', 'Phantom'], [36.08, 'spawn_eggs/spawn_egg_guardian', 'Guardian'], [36.12, 'spawn_eggs/spawn_egg_husk', 'Husk'], [36.16, 'spawn_eggs/spawn_egg_stray', 'Stray'], [36.21, 'spawn_eggs/spawn_egg_ghast', 'Ghast'], [36.25, 'spawn_eggs/spawn_egg_magma_cube', 'Magma Cube'], [36.29, 'spawn_eggs/spawn_egg_piglin', 'Piglin'], [36.36, 'spawn_eggs/spawn_egg_evoker', 'Evoker'], [36.43, 'spawn_eggs/spawn_egg_vindicator', 'Vindicator'], [36.55, 'spawn_eggs/spawn_egg_breeze', 'Breeze'], [36.7, 'spawn_eggs/spawn_egg_creeper', 'Creeper']];
// notes: birth, place reached after 1.2 s, colour
const NOTES = [[37.56, 858, 105, '#f2c41d'], [37.6, 1250, 195, '#4fd34a'], [37.66, 1082, 100, '#37e0c0'], [37.7, 872, 245, '#6b8cf5'], [37.74, 1095, 185, '#b05cf0'], [37.82, 940, 215, '#86ee4a'], [37.86, 1210, 160, '#ef5a96'], [37.92, 1005, 215, '#f58a2a'], [37.98, 1085, 185, '#ee3b3b'], [38.02, 1170, 215, '#4aa8e8']];
const NOTE = [[3, 0, 1, 7], [4, 1, 1, 1], [5, 2, 1, 1], [6, 3, 1, 2], [1, 5, 2, 3], [0, 6, 1, 1]];

export default {
  title: 'Inventar mit Haken und Glücksrad', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: 11.73, gap: .5, samples: 14, clear: true, shutter: .5, geo: [],
  img: [...DROPS, 'record_13', ...REEL.map(r => r[1])].map(n => 'items/' + n),
  sound: [{ t: 0, syn: 'whoosh', dur: .3, vol: .6 }, { t: .2, id: 'random.chestopen', vol: .4 }, ...IN.map((t, i) => ({ t: t - 28.2, id: 'random.pop', vol: .6, pitch: .85 + i * .09 })), { t: 2.85, syn: 'whoosh', dur: .7, vol: .35 }, ...OK.map((t, i) => ({ t: t - 28.2, id: 'random.orb', vol: .55, pitch: .9 + i * .07 })), { t: 6.8, syn: 'whoosh', dur: .45, vol: .4 }, ...REEL.slice(1).map(r => ({ t: r[0] - 28.2, id: 'random.click', vol: .4, pitch: 1.4 })), { t: 8.52, id: 'note.pling', vol: .8, pitch: 1.4 }, { t: 8.86, syn: 'whoosh', dur: .3, vol: .5 }, { t: 8.75, syn: 'rise', dur: .4, vol: .5 }, { t: 9.17, syn: 'boom', vol: .7 }, ...NOTES.map((n, i) => ({ t: n[0] - 28.2, id: 'note.harp', vol: .55 - i * .03, pitch: 2 ** (([0, 4, 7, 11, 9, 7, 4, 7, 9, 12][i] - 3) / 12) }))],
  async make({ stage: st }) {
    const witch = corners(WITCH), creeper = corners(CREEPER), ref8 = homography([0, 0, W8, HIGH], witch(7.55)), ref3 = homography([0, 0, W3, HIGH], creeper(10));
    const own = new Map(), pic = n => { if (!own.has(n)) own.set(n, img('items/' + n)); return own.get(n); }, dark = new Map(), black = n => { if (!dark.has(n)) { const s = pic(n); dark.set(n, draw(s.width, s.width, q => { q.drawImage(s, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#000'; q.fillRect(0, 0, s.width, s.width); })); } return dark.get(n); };
    /** Panel face of the width w with the top left corner as origin. */
    function body(x, H, w, lit) {
      const box = (dx, dy, grow, fill) => { const p = (X, Y) => H(X + dx, Y + dy), x0 = -grow, y0 = -grow, x1 = w + grow, y1 = HIGH + grow, pts = [x0 + 1.2, y0, x1 - 1.2, y0, x1 - 1.2, y0 + .9, x1, y0 + .9, x1, y1 - 1.2, x1 - 1, y1 - 1.2, x1 - 1, y1, x0 + 1.2, y1, x0 + 1.2, y1 - 1, x0, y1 - 1, x0, y0 + 1.2, x0 + 1.2, y0 + 1.2]; x.fillStyle = fill; x.beginPath(); for (let i = 0; i < pts.length; i += 2) x[i ? 'lineTo' : 'moveTo'](...p(pts[i], pts[i + 1])); x.closePath(); x.fill(); };
      x.save(); x.shadowColor = 'rgba(0,0,0,.85)'; x.shadowBlur = 38; x.shadowOffsetY = 22; box(1, 2, 1, '#0b0b0b'); x.restore();
      box(0, 0, 1.1, '#0c0c0c'); box(1.5, 1.9, .1, '#555557'); box(0, 0, 0, '#e2e2e2');
      const a = H(w * .5, 0), b = H(w * .5, HIGH), g = x.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, '#a6a6a6'); g.addColorStop(1, '#bcbcbc'); quad(x, H, 2.1, 2.1, w - .4, HIGH - .2, g); quad(x, H, 2.1, HIGH - 2, w - .4, HIGH - .2, '#c9c9c9');
      const c = H(w * .5, HIGH * .5), e = H(0, 0), v = x.createRadialGradient(c[0], c[1], 40, c[0], c[1], Math.max(200, Math.hypot(e[0] - c[0], e[1] - c[1]) * 1.1)); v.addColorStop(0, 'rgba(255,255,255,.06)'); v.addColorStop(1, 'rgba(0,0,0,.2)'); quad(x, H, 0, 0, w, HIGH, v);
      if (lit > 0) quad(x, H, 0, 0, w, HIGH, `rgba(255,255,255,${lit})`);
    }
    function slot(x, H, X, fill = '#7f7f7f') { quad(x, H, X, 16, X + 18, 34, '#f4f4f4'); quad(x, H, X, 16, X + 17, 33, '#3a3a3a'); quad(x, H, X + 1, 17, X + 17, 33, fill); }
    /** A thing lying in the slot at X: size 1 = 16 units. */
    function thing(x, H, n, X, k = 1, turn = 0) { if (k <= 0) return; at(x, H, X + 9, 25, q => { q.imageSmoothingEnabled = false; q.scale(k, k); q.rotate(turn); q.globalAlpha = .4; q.drawImage(black(n), -7.2, -7, 16, 16); q.globalAlpha = 1; q.drawImage(pic(n), -8, -8, 16, 16); }); }
    function title(x, H, s, dy = 0) { at(x, H, 6, 9.6 + dy, q => pix(q, s, 0, 0, 7.2, '#ececec', { shadow: '#4a4a4a', align: 0 })); }
    const pop = e => e < 0 ? 0 : curve(e, [0, .3, .067, 1.12, .14, 1]);
    st.layer((x, t) => {
      const T = t + 28.2;
      // wall: it follows the camera, which the panel tells; while the panel flies in it stands still
      const small = T >= 37.3, H8 = homography([0, 0, W8, HIGH], witch(Math.min(t, 8.75))), H3 = homography([0, 0, W3, HIGH], creeper(Math.max(t, 9.1)));
      const ref = small ? ref3 : ref8, now = small ? H3 : homography([0, 0, W8, HIGH], witch(clamp(t, .6, 8.75))), u = small ? 9.73 : 8.19, ox = small ? 456 : 144, oy = small ? 251 : 282, z = small ? 1.125 : 1;
      const local = (X, Y) => [(800 + (X - 800) * z - ox) / u, (450 + (Y - 450) * z - oy) / u];
      const flash = curve(T, [37.3, 0, 37.37, .3, 37.43, .2, 37.5, .14, 37.57, .06, 37.66, 0]);
      const near = curve(T, [30.4, 0, 31.6, 1, 34.6, 1, 35.6, 0]);
      greywall(x, (X, Y) => now(...local(X, Y)), 1 + flash * 9 + .25 * near, near);
      if (T < 37.3) {
        // the panel; from 37.0 it shrinks from eight slots to three
        const fold = curve(T, [37.03, 0, 37.1, .28, 37.167, .78, 37.233, .95, 37.3, 1]);
        let H = H8, w = W8;
        if (T >= 36.95) { const a = witch(8.75), b = creeper(9.1), q = a.map((v, i) => mix(v, b[i], fold)); w = mix(W8, W3, fold); H = homography([0, 0, w, HIGH], q); }
        body(x, H, w, 0);
        // the name, rolling while the reel spins
        let i = 0; while (i < REEL.length - 1 && T >= REEL[i + 1][0]) i++; const next = REEL[i + 1], span = next ? Math.min(.09, next[0] - REEL[i][0]) : .09, k = next && i > 0 || i === 0 && T > 35.73 ? seg(T, next[0] - span, next[0]) : 0;
        x.save(); x.beginPath(); [[3, 4.6], [w - 3, 4.6], [w - 3, 14.2], [3, 14.2]].forEach((p, n) => x[n ? 'lineTo' : 'moveTo'](...H(...p))); x.closePath(); x.clip(); x.globalAlpha = T > 37.07 && T < 37.17 ? .5 : 1; title(x, H, REEL[i][2], -k * 10); if (k > 0) title(x, H, next[2], (1 - k) * 10); x.restore();
        slot(x, H, 6, T > 35.1 && T < 35.8 ? '#4cb83c' : T > 36.9 && T < 37.02 ? '#e4e4e4' : '#7f7f7f'); thing(x, H, REEL[i][1], 6, T >= 36.95 && T < 37.05 ? 1.14 : 1);
        for (let n = 6; n >= 0; n--) {
          const X = mix(slotX(n + 1), n === 0 ? 28.6 : 46.6, fold), e = T - IN[n], g = T - OK[n], gone = seg(T, 37.0 + (6 - n) * .014, 37.07 + (6 - n) * .02);
          if (n > 1 && fold > .97) continue;
          const green = g > .067 && T < 37.05, mixG = clamp((g - .067) / .22), fill = e >= -.02 && e < .05 || g >= 0 && g <= .067 ? '#efefef' : green ? `rgb(${mix(196, 74, mixG) | 0},${mix(232, 184, mixG) | 0},${mix(188, 58, mixG) | 0})` : '#7f7f7f';
          slot(x, H, X, fill); if (e >= 0) thing(x, H, DROPS[n], X, pop(e) * (1 - gone) * (g > 0 && g < .3 ? 1 + .16 * Math.sin(g / .3 * Math.PI) : 1));
        }
      } else {
        const H = homography([0, 0, W3, HIGH], creeper(Math.max(t, 9.1)));
        body(x, H, W3, flash * 2.8); title(x, H, 'Creeper');
        slot(x, H, 6); slot(x, H, 28.6); slot(x, H, 46.6);
        thing(x, H, 'spawn_eggs/spawn_egg_creeper', 6);
        thing(x, H, 'gunpowder', 28.6, pop(T - 37.33));
        const lamp = curve(T, [37.3, 0, 37.37, 1, 37.55, 1, 37.8, .75, 38.0, .25, 38.3, 0]); if (lamp > 0) quad(x, H, 47.6, 17, 63.6, 33, `rgba(255,252,225,${lamp})`);
        if (T > 37.4) thing(x, H, 'record_13', 46.6, curve(T, [37.4, .5, 37.5, 1.25, 37.63, 1.05, 37.72, 1]), curve(T, [37.4, -.9, 37.5, -1.45, 37.57, -.6, 37.65, 0]));
        // cross-shaped glint on the record
        const glint = curve(T, [37.55, 0, 37.65, .85, 38.3, .7, 38.7, .45, 39.0, 0]); if (glint > 0) { const flick = .8 + .2 * Math.sin(T * 23); for (const [a, b, c, d] of [[54.1, 12.6, 57.3, 19], [54.1, 31, 57.3, 37.6], [43.6, 23.4, 49.5, 26.6], [62, 23.4, 68, 26.6]]) quad(x, H, a, b, c, d, `rgba(255,232,170,${glint * flick * .7})`); }
        // dashed ring of square pixels
        // first a filled glow with a stepped rim of pixels around the record
        const burst = T - 37.54; if (burst >= 0 && burst < .1) { const [cx, cy] = H(55.6, 25), R = mix(105, 190, burst / .1), c = 15, k = 1 - seg(burst, .06, .1); const g = x.createRadialGradient(cx, cy, 20, cx, cy, R); g.addColorStop(0, `rgba(255,255,255,${.3 * k})`); g.addColorStop(.7, `rgba(255,250,214,${.6 * k})`); g.addColorStop(1, 'rgba(255,240,170,0)'); x.fillStyle = g; x.fillRect(cx - R, cy - R, 2 * R, 2 * R); x.shadowColor = '#fff3b0'; x.shadowBlur = 16; for (let a = -14; a <= 14; a++) for (let b = -14; b <= 14; b++) { const d = Math.hypot(a, b) * c; if (d > R - c * 1.3 && d <= R) { x.fillStyle = hash(a, b) > .5 ? `rgba(255,255,255,${k})` : `rgba(255,236,150,${k})`; x.fillRect(cx + a * c - c / 2, cy + b * c - c / 2, c + 1, c + 1); } } x.shadowBlur = 0; }
        const e = T - 37.63; if (e >= 0 && e < .28) { const [cx, cy] = H(55.6, 25), r = curve(e, [0, 205, .07, 280, .14, 335, .21, 405, .28, 440]), s = curve(e, [0, 17, .14, 12, .28, 6]); x.fillStyle = `rgba(255,246,190,${1 - seg(e, .18, .28)})`; x.shadowColor = '#fff3b0'; x.shadowBlur = 10; for (let i = 0; i < 96; i++) { if (e > .04 && hash(i, 3) < seg(e, .02, .24) * .8) continue; const a = i / 96 * Math.PI * 2; x.fillRect(cx + Math.cos(a) * r - s / 2, cy + Math.sin(a) * r - s / 2, s, s * (e < .02 ? 1.1 : 1)); } x.shadowBlur = 0; }
      }
      for (const [born, ex, ey, col] of NOTES) {
        const q = T - born; if (q < 0 || q > 1.08) continue; const k = 1 - (1 - Math.min(1, q / 1.2)) ** 3, X = mix(998, ex, k) + 9 * Math.sin(q * 9 + ex), Y = mix(480, ey, k);
        x.save(); x.translate(X, Y); x.scale(7.4 * Math.min(1, .4 + q * 6), 7.4 * Math.min(1, .4 + q * 6)); x.globalAlpha = 1 - seg(q, .65, 1.08); x.shadowColor = col; x.shadowBlur = 9; x.fillStyle = col; for (const [a, b, w, h] of NOTE) x.fillRect(a - 3.5, b - 4.5, w + .06, h + .06); x.restore();
      }
      const v = x.createRadialGradient(800, 420, 330, 800, 450, 1050); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${.34 - .2 * near})`); x.fillStyle = v; x.fillRect(0, 0, 1600, 900);
    }, { w: 1600 });
    return () => Object.assign(st.post, { bloom: .1, thr: .9, vig: 0, tone: 0, grain: 0, sat: 1 });
  }
};
