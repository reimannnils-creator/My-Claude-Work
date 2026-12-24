// Long film 2, 8.35-12.5: the big "200" of the shot before is now on a tablet in the hero's hand (close-up, mesa at dusk); the camera
// jumps back, a wall of item frames with nothing behind it grows from the bottom middle, then it pushes in on the hero again.
// Numbers are pixels of a 1600 x 900 picture, T = film time.
import { THREE, img, draw, curve, seg, mix, hash, noise, setMat } from '../index.js';
import { gentleman } from '../parts/people.js';
import { FrameWall, place } from '../parts/framewall.js';
import { homography } from '../parts/film2.js';

// the wall as followed in the original frame by frame: [time, where the corners of the rectangle (300,200)-(1300,700) of 10.67 are]
const CAM = [
  [9.9,292,184,1305,185,1304,689,296,690],
  [10.0,296,190,1303,191,1303,693,298,694],
  [10.1,297,194,1302,194,1302,696,299,696],
  [10.2,299,198,1301,198,1301,698,299,698],
  [10.3,300,199,1300,199,1301,699,299,699],
  [10.4,300,200,1300,200,1300,700,299,700],
  [10.5,300,200,1300,200,1300,700,300,700],
  [10.6,300,200,1300,200,1300,700,300,700],
  [10.7,300,200,1300,200,1300,700,300,700],
  [10.8,300,200,1300,200,1300,700,300,700],
  [10.9,300,200,1300,200,1300,700,300,700],
  [11.0,300,200,1300,200,1300,700,300,700],
  [11.1,300,200,1300,200,1300,700,300,700],
  [11.2,299,197,1301,197,1301,698,299,698],
  [11.233,299,195,1301,195,1302,697,299,697],
  [11.267,299,195,1301,195,1302,697,299,697],
  [11.3,298,192,1302,192,1303,694,298,694],
  [11.333,297,188,1304,188,1304,691,297,691],
  [11.367,296,182,1306,182,1307,687,295,687],
  [11.4,294,174,1308,174,1310,681,293,682],
  [11.433,294,174,1308,174,1310,681,293,682],
  [11.467,291,163,1312,163,1314,674,290,674],
  [11.5,286,147,1318,147,1320,663,285,664],
  [11.533,278,122,1328,122,1332,647,276,648],
  [11.567,211,124,1407,120,1415,735,205,737],
  [11.6,211,124,1407,120,1415,735,205,737],
  [11.633,94,-11,1519,-12,1538,713,90,725],
  [11.667,67,-38,1546,-39,1566,713,64,727],
  [11.7,50,-56,1565,-57,1585,714,46,728],
  [11.733,37,-68,1579,-70,1599,715,33,729],
  [11.767,37,-68,1579,-70,1599,715,33,729],
  [11.8,27,-78,1589,-79,1610,716,22,731],
  [11.833,19,-86,1597,-87,1619,717,13,732],
  [11.867,12,-92,1604,-93,1626,718,6,733],
  [11.9,7,-97,1610,-98,1632,719,0,734],
  [12.0,-2,-105,1619,-106,1641,720,-9,735],
  [12.1,-8,-111,1625,-112,1648,721,-15,736],
  [12.2,-14,-116,1631,-117,1655,722,-22,737],
  [12.3,-16,-118,1633,-119,1657,722,-24,738],
  [12.4,16,-96,1601,-98,1626,712,8,726]];
const CX = [822.934, 123.579, -0.329, -2.254, -0.183, 0.008, -0.009, -0.021, -0.096], CY = [801.929, -0.033, -125.781, 0.034, -0.065, 2.437, 0.061, -0.005, -0.0];
const T0 = 8.35, V = 16.79, WZ = -13;
// what hangs in the frames: rows from the bottom, each from column `first` (column 0 hangs behind the hero's head)
const P = 'potion_bottle_drinkable', ROWS = [
  [-7, '', 'flint', 'spider_eye', 'leather', 'dye_powder_white', 'coal', 'rotten_flesh', 'bread', 'bone', 'leather', 'fish_salmon_raw', 'emerald', 'leather'],
  [-6, 'bone', 'diamond_sword', 'potato', 'melon', 'fish_raw', 'rabbit_raw', 'feather', 'egg', 'string', 'fish_raw', 'fish_salmon_raw', 'iron_ingot'],
  [-7, 'bread', 'reeds', 'prismarine_crystals', 'blaze_rod', 'porkchop_raw', '#zombie', 'fish_salmon_raw', 'diamond_sword', 'brick', 'prismarine_shard', '#skeleton', 'bread', '#wither', 'beef_cooked', 'bread'],
  [-7, 'carrot', 'ender_pearl', 'prismarine_shard', 'porkchop_raw', 'leather', 'bowl', 'record_cat', 'dye_powder_black', 'diamond_sword', 'spider_eye', 'arrow', 'rotten_flesh', 'diamond_sword', 'ghast_tear', 'carrot'],
  [-7, 'record_13', '#wither', 'bread', 'mutton_cooked', 'rotten_flesh', 'beef_raw', 'diamond_sword', 'iron_ingot', 'blaze_powder', 'fish_salmon_raw', 'shulker_shell', 'record_ward', 'porkchop_raw', 'emerald', 'chicken_raw'],
  [-7, 'iron_ingot', 'beef_cooked', 'bread', 'mutton_raw', 'bone', 'gold_ingot', 'fish_pufferfish_raw', 'porkchop_cooked', 'arrow', 'redstone_dust', 'rabbit_foot', 'prismarine_shard', 'prismarine_crystals', 'fish_pufferfish_raw', 'bread'],
  [-7, 'rabbit_raw', 'blaze_rod', 'brick', 'arrow', 'totem', 'stick', 'gunpowder', 'carrot', 'sugar', 'feather', 'rabbit_hide', 'leather', 'slimeball', 'iron_ingot', 'dye_powder_white'],
  [-7, 'bone', 'prismarine_crystals', 'fish_raw', 'spider_eye', 'reeds', 'potato', 'gold_nugget', 'glowstone_dust', 'fish_raw', 'fish_raw', P, 'nether_star', 'arrow', 'arrow', 'porkchop_raw'],
  [-7, 'leather', 'iron_ingot', 'bone', 'coal', 'gold_ingot', 'string', 'emerald', 'sugar', 'apple', 'flint', 'feather', 'slimeball', 'quartz', 'brick', 'clay_ball']
];
const head = (base, dots) => () => draw(16, 16, x => { x.fillStyle = base; x.fillRect(3, 3, 10, 10); for (const [c, ...r] of dots) { x.fillStyle = c; x.fillRect(...r); } });
const HEADS = { '#zombie': head('#4f7d3e', [['#1c2a18', 4, 7, 3, 2], ['#1c2a18', 9, 7, 3, 2], ['#39602f', 6, 10, 4, 2]]), '#skeleton': head('#c4c4c4', [['#3c3c3c', 4, 7, 3, 2], ['#3c3c3c', 9, 7, 3, 2], ['#6a6a6a', 6, 11, 4, 1]]), '#wither': head('#2a2a2a', [['#0c0c0c', 4, 7, 3, 2], ['#0c0c0c', 9, 7, 3, 2], ['#4a4a4a', 5, 11, 6, 1]]) };
// the hero: [time, middle of the head, chin, width of the head, tilt]
const HERO = [8.35, 972, 437, 592, 3, 8.47, 960, 504, 590, 5, 8.54, 961, 483, 556, 6, 8.67, 950, 483, 548, 6, 8.8, 942, 520, 533, 6, 8.87, 939, 458, 528, 3, 9.07, 925, 522, 540, 6, 9.14, 920, 540, 535, 8, 9.27, 937, 505, 540, 5, 9.35, 950, 505, 545, 6, 9.4, 967, 540, 550, 8, 9.47, 945, 490, 480, 6, 9.54, 902, 508, 304, 6, 9.6, 840, 529, 155, 0, 9.67, 821, 646, 108, 0, 9.87, 818, 642, 101, 0, 10.67, 822, 660, 100, 0, 11.27, 822, 660, 101, 0, 11.4, 818, 628, 106, 0, 11.53, 828, 600, 124, 4, 11.67, 866, 522, 292, 14, 11.8, 884, 570, 385, 7, 11.93, 902, 590, 445, 3, 12.07, 915, 587, 495, 3, 12.2, 924, 596, 528, 4, 12.33, 925, 617, 542, 4, 12.4, 900, 590, 440, 2, 12.47, 877, 550, 330, 0];
// close-up: where the two gloves are [time, x, y, how much closer to the lens than the face]
const LEFT = [8.35, 1420, 1150, 1.3, 8.47, 1380, 1050, 1.35, 8.54, 1360, 790, 1.4, 8.6, 1360, 790, 1.4, 8.67, 1240, 560, 1.35, 8.74, 1262, 565, 1.3, 8.8, 1248, 570, 1.3, 8.87, 1530, 815, 1.15, 9.0, 1575, 890, 1.15, 9.07, 1500, 850, 1.1, 9.27, 1520, 870, 1.1, 9.4, 1470, 860, 1.1, 9.47, 1440, 780, 1.1, 9.54, 1262, 606, 1.0];
// the tablet: [time, x, y, tilt, width]
const DEV = [8.35, 270, 660, 11, 380, 8.4, 280, 690, 12, 385, 8.47, 380, 780, 20, 390, 8.54, 437, 805, 22, 392, 8.67, 425, 802, 23, 395, 8.8, 425, 800, 23, 395, 8.87, 442, 690, 20, 388, 9.0, 440, 780, 21, 392, 9.07, 437, 785, 22, 392, 9.27, 440, 765, 22, 390, 9.34, 428, 712, 20, 385, 9.47, 425, 722, 21, 385, 9.54, 617, 625, 16, 215, 9.6, 700, 640, 12, 120];
const pick = (tab, n, t) => Array.from({ length: n - 1 }, (_, i) => curve(t, tab.flatMap((v, j) => j % n === 0 ? [v, tab[j + i + 1]] : [])));

export default {
  title: 'Item-Wand wächst', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: 4.15, gap: .4, samples: 14, shutter: .35, clear: true, geo: [], sans: [800],
  img: [...new Set(ROWS.flatMap(r => r.slice(1)).filter(n => n && n[0] !== '#'))].map(n => 'items/' + n).concat(['blocks/planks_birch', 'blocks/itemframe_background', 'blocks/deadbush']),
  sound: [{ t: .12, syn: 'whoosh', dur: .2, vol: .4 }, { t: .48, id: 'armor.equip_generic', vol: .5 }, { t: 1.12, syn: 'whoosh', dur: .3, vol: .8 }, ...Array.from({ length: 24 }, (_, i) => ({ t: 1.19 + i * .037, id: 'block.itemframe.add_item', vol: .45, pitch: .8 + i * .028, pan: (hash(i, 3) - .5) * 1.2 })), { t: 3.05, syn: 'whoosh', dur: .35, vol: .6 }, { t: 4.0, syn: 'whoosh', dur: .2, vol: .8 }],
  async make({ stage: st, scene, cam }) {
    const G = gentleman({ dim: .55 }), J = G.joint; scene.add(G);
    const F = []; ROWS.forEach(([first, ...names], j) => names.forEach((n, k) => { if (!n) return; const i = first + k, d = Math.hypot(.66 * i, j - 1); F.push({ i, j, n: HEADS[n] ? HEADS[n]() : n, at: curve(d, [0, 9.55, 1.4, 9.6, 1.9, 9.66, 2.6, 9.8, 3.3, 9.87, 4.1, 10.0, 5.1, 10.13, 6.1, 10.27, 6.8, 10.38, 8, 10.47]) + (hash(i + 9, j) - .5) * .03 }); }));
    const FW = new FrameWall(F.map(f => f.n), { unlit: 1, tint: [1.0, .9, .8] }); FW.noShadow = true; FW.renderOrder = -1; scene.add(FW);
    // the backs in the atlas are repainted in the warm orange of the original
    const atlas = FW.material.uniforms.map.value, a = atlas.image.getContext('2d'); a.fillStyle = '#a84016'; a.fillRect(48, 0, 48, 48); for (let q = 0; q < 36; q++) { const v = hash(q % 6, q / 6 | 0, 5); a.fillStyle = v > .5 ? `rgba(255,150,70,${(v - .5) * .5})` : `rgba(60,10,0,${(.5 - v) * .5})`; a.fillRect(48 + q % 6 * 8, (q / 6 | 0) * 8, 8, 8); } atlas.needsUpdate = true;
    // the rows near the ground lie in shadow, the upper ones catch the light
    const shade = FW.geometry.attributes.color, per = FW.Q.length * 12; F.forEach((f, n) => { const l = [.5, .68, .86, .96, 1, 1, 1.04, 1.08, 1.1][f.j]; for (let k = n * per; k < (n + 1) * per; k++) shade.array[k] *= l; });
    const fit = (i, j) => { const b = [1, i, j, i * j, i * i, j * j, i * i * j, i * j * j, i * i * i]; return [b.reduce((s, v, k) => s + v * CX[k], 0), b.reduce((s, v, k) => s + v * CY[k], 0)]; };
    for (const f of F) { f.p = fit(f.i, f.j); const l = fit(f.i - .5, f.j), r = fit(f.i + .5, f.j); f.w = Math.hypot(r[0] - l[0], r[1] - l[1]); f.roll = Math.atan2(r[1] - l[1], r[0] - l[0]); }
    const camera = t => pick(CAM.flat(), 9, t);
    // mesa at dusk: stepped ridges in bands of terracotta, a plain with dead bushes
    const land = draw(2000, 900, x => {
      const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
      // terraces: flat steps with a lit edge; the layers of clay run level through every hill
      const ridge = (base, amp, seed, cols) => { for (let a = 0; a < 2000; a += 14) { const step = Math.round((noise(a * .0022, seed) * amp + noise(a * .016, seed + 3) * amp * .2) / 34) * 34, top = base - step; for (let b = top; b < 640; b += 14) r(cols[((b / 14 | 0) + (noise(a * .004, seed + 9) > .72 ? 1 : 0) + 700) % cols.length], a, b, 15, 15); r('rgba(235,150,100,.34)', a, top, 15, 6); r('rgba(0,0,0,.35)', a, top + 6, 15, 8); if (hash(a, seed) > .6) r('rgba(0,0,0,.3)', a, top + 20 + hash(a, seed + 1) * 90, 14, 26); if (hash(a, seed + 2) > .86) r('#2c2a14', a, top - 9, 13, 10); } };
      ridge(225, 110, 1, ['#4a201c', '#4a201c', '#63371f', '#41201e', '#6c4c1c', '#3f1f1c', '#53241c', '#53241c', '#57403a']); ridge(300, 100, 2, ['#3a1c1a', '#4a261a', '#3a1c1a', '#5e4416', '#2c1514', '#44201a', '#2c1514']); ridge(385, 60, 4, ['#2a1514', '#3b1d17', '#241212', '#33201a']);
      let g = x.createLinearGradient(0, 380, 0, 900); g.addColorStop(0, '#3a1d16'); g.addColorStop(.25, '#8a4a32'); g.addColorStop(.45, '#96553c'); g.addColorStop(.75, '#5c2f20'); g.addColorStop(1, '#2c1610'); r(g, 0, 410, 2000, 490);
      for (let i = 0; i < 500; i++) { const a = hash(i, 1) * 2000, b = 420 + hash(i, 2) * 440; r(hash(i, 3) > .5 ? 'rgba(40,16,10,.3)' : 'rgba(200,120,80,.14)', a, b, 20 + hash(i, 4) * 50, 6 + (b - 400) * .03); }
      x.imageSmoothingEnabled = false; const bush = img('blocks/deadbush'); for (let i = 0; i < 110; i++) { const a = hash(i, 5) * 2000, b = 392 + hash(i, 6) ** 2 * 380, s = 42 + (b - 390) * .3; x.fillStyle = 'rgba(30,10,6,.5)'; x.fillRect(a + s * .1, b - 4, s * .8, 8); x.drawImage(bush, a, b - s, s, s); }
      r('rgba(20,10,10,.25)', 0, 0, 2000, 900);
    });
    st.layer((x, t) => {
      const T = t + T0;
      x.fillStyle = '#1a2030'; x.fillRect(0, 0, 1600, 900);
      // the land: [ridge height on screen, size]
      const top = curve(T, [8.35, 300, 9.47, 300, 9.54, 370, 9.67, 420, 10.67, 470, 11.4, 470, 11.53, 440, 11.8, 290, 12.5, 290]), k = curve(T, [8.35, 1.3, 9.47, 1.3, 9.67, 1.0, 11.4, 1.0, 11.8, 1.2, 12.5, 1.22]);
      x.imageSmoothingEnabled = false; x.drawImage(land, 800 - 1000 * k, top - 130 * k, 2000 * k, 900 * k);
      const dusk = x.createLinearGradient(0, 690, 0, 900); dusk.addColorStop(0, 'rgba(8,4,6,0)'); dusk.addColorStop(1, 'rgba(8,4,6,.6)'); x.fillStyle = dusk; x.fillRect(0, 690, 1600, 210);
    }, { w: 1600, under: true });
    // dark posts and scrub that stand between the lens and the wall, bottom left
    st.layer((x, t) => {
      const T = t + T0, a = curve(T, [9.6, 0, 9.75, 1, 11.4, 1, 11.55, 0]); if (a <= 0) return; x.globalAlpha = .92 * a; x.fillStyle = '#140a08';
      for (const r of [[34, 598, 30, 302], [8, 640, 26, 260], [236, 662, 68, 118], [160, 726, 70, 174], [64, 850, 180, 50]]) x.fillRect(...r);
    }, { w: 1600 });
    // tablet in the hand, the picture of the shot before still running on it
    const screen = draw(640, 400, x => {
      const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); }; r('#3a2014', 0, 0, 640, 400); r('#5a3018', 0, 0, 640, 140); r('#8a7a68', 420, 40, 90, 110);
      for (let i = 0; i < 700; i++) { const a = 60 + hash(i, 1) * 460, b = 170 + hash(i, 2) * 220 - a * .08; r(['#c8321c', '#e0521f', '#a82414', '#d8d0c0', '#7a9a50', '#e87828'][hash(i, 3) * 6 | 0], a, b, 9 + hash(i, 4) * 14, 6 + hash(i, 5) * 7); }
      x.fillStyle = '#f2f0f0'; x.font = '800 250px Sans'; x.textAlign = 'center'; x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 12; x.fillText('200', 322, 300);
    });
    st.layer((x, t) => {
      const T = t + T0; if (T > 9.575) return; const [cx, cy, ang, W] = pick(DEV, 5, T), H = W * .74;
      x.save(); x.translate(cx, cy); x.rotate(ang * Math.PI / 180); const poly = (c, pts) => { x.fillStyle = c; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * W, p[1] * H)); x.closePath(); x.fill(); };
      poly('#c9c4c4', [[-.5, -.5], [-.43, -.65], [.57, -.65], [.5, -.5]]); poly('#a39c9c', [[.5, -.5], [.57, -.65], [.57, .35], [.5, .5]]); poly('#0e0b0c', [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]);
      x.imageSmoothingEnabled = true; x.drawImage(screen, -.445 * W, -.42 * H, .89 * W, .84 * H);
      x.strokeStyle = '#efeaea'; x.lineWidth = W * .012; for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.beginPath(); x.moveTo(u * .4 * W, v * .26 * H); x.lineTo(u * .4 * W, v * .36 * H); x.lineTo(u * .33 * W, v * .36 * H); x.stroke(); }
      x.fillStyle = '#efeaea'; x.font = `800 ${W * .055}px Sans`; x.fillText('REC', -.38 * W, -.27 * H); x.restore();
    }, { w: 1600 });
    const down = new THREE.Vector3(0, -1, 0), goal = new THREE.Vector3(), from = new THREE.Vector3(), dir = new THREE.Vector3(), world = (X, Y, z) => goal.set((X - 800) / 100 * (V - z) / V, (450 - Y) / 100 * (V - z) / V, z);
    return t => {
      const T = t + T0, [hx, chin, hw, roll] = pick(HERO, 5, T), s = hw / 50, u = s / 16, z = -4 * u, w = (V - z) / V, close = T < 9.55;
      cam.fov = 2 * Math.atan(4.5 / V) * 180 / Math.PI; cam.position.set(0, 0, V); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
      const breathe = Math.sin(T * 7), arm = curve(T, [9.55, 8, 9.67, 40, 9.74, 86, 11.27, 86, 11.4, 70, 11.53, 38, 11.8, 6]), blink = curve(T, [8.5, 0, 8.56, .55, 8.66, .7, 8.73, .88, 8.82, .88, 8.86, 0, 11.82, 0, 11.86, .7, 12.5, .7]);
      G.scale.setScalar(s); G.position.set((hx - 800) / 100 * w, (450 - chin) / 100 * w - 24 * u, z);
      G.set({ armR: [0, 0, arm + (arm > 60 ? breathe * 6 : 0), 0], armL: [0, 0, arm - (arm > 60 ? breathe * 6 : 0), 0], legR: [0, 0, 2, 0], legL: [0, 0, 2, 0], head: [0, T > 11.4 ? curve(T, [11.4, 0, 11.6, 18, 11.85, 0]) : 0, roll + (T > 9.7 && T < 11.3 ? Math.sin(T * 5) * 4 : 0)], lid: blink });
      for (const k of ['armR', 'armL']) { J[k].position.set((k === 'armR' ? -6 : 6) / 16, 10 / 16, 0); J[k].scale.setScalar(1); }
      if (close) {
        const [lx, ly, near] = pick(LEFT, 4, T), [dx, dy] = pick(DEV, 5, T);
        for (const [k, X, Y, n] of [['armL', lx, ly, near], ['armR', dx + 20, dy + 75, .93]]) {
          const zg = V - V / n + z * .2; world(X, Y, zg); G.updateWorldMatrix(true, true); J[k].parent.worldToLocal(goal);
          from.set((k === 'armR' ? -6 : 6) / 16, 10 / 16, 0); dir.copy(goal).sub(from).normalize(); J[k].quaternion.setFromUnitVectors(down, dir); J[k].position.copy(goal).addScaledVector(dir, -8 / 16);
        }
        // 8.7: the other hand comes up in front of the face, seen side on
        if (T > 8.62 && T < 8.84) { world(1255, 364, 1); G.updateWorldMatrix(true, true); J.armL.parent.worldToLocal(goal); J.armL.quaternion.setFromAxisAngle(dir.set(0, 0, 1), Math.PI); J.armL.scale.setScalar(1.08); J.armL.position.copy(goal); J.armL.position.y -= 10 / 16 * 1.08; }
      }
      // the wall
      const Q = camera(Math.max(9.9, Math.min(12.4, T))), M = homography([300, 200, 1300, 700], Q), wk = (V - WZ) / V;
      F.forEach((f, n) => {
        const e = T - f.at; if (e < -.075) { FW.put(n, 'x', null); return; }
        const [X, Y] = M(...f.p), [X1, Y1] = M(f.p[0] + 50 * Math.cos(f.roll), f.p[1] + 50 * Math.sin(f.roll)), size = f.w * Math.hypot(X1 - X, Y1 - Y) / 50, pop = e < 0 ? .2 : curve(e, [0, .9, .05, 1.08, .12, 1]), shrink = T < 9.9 ? curve(T, [9.54, 1.02, 9.9, 1]) : 1;
        FW.put(n, `${X.toFixed(1)}|${Y.toFixed(1)}|${size.toFixed(1)}|${pop.toFixed(2)}`, place([(X - 800) / 100 * wk * shrink, (450 - Y) / 100 * wk * shrink, WZ], [0, 0, -Math.atan2(Y1 - Y, X1 - X) * 180 / Math.PI], size / 100 * wk * pop), e < 0 ? 0 : 1);
      }); FW.done();
      // light: warm from the low sun on the left, cool from the sky on the right
      st.ambient = [[.24, .24, .29], [.15, .11, .09]]; st.sun = { dir: [-.55, .25, .8], at: [0, 0, 0], size: 14, col: [.5, .39, .27], soft: .02, far: 60 }; st.rim = [.08, .09, .12]; st.points = []; st.fog = null; st.lens.size = 0;
      const gl = curve(T, [9.6, .02, 9.7, .1, 11.4, .1, 11.8, .02]); G.gleam(gl); setMat(G.F.M.white, { tint: [3.2, 1.3, 1.12] });
      Object.assign(st.post, { bloom: .2, thr: .92, vig: .4, vigR: .3, tone: 0, grain: .01, sat: 1, exposure: 1, contrast: 1, slide: T > 12.39 ? [curve(T, [12.39, 0, 12.5, .04]), curve(T, [12.39, 0, 12.43, .02, 12.5, .07])] : [0, 0] });
    };
  }
};
