// Long film 2, 44.05-46.6: a white winged silhouette with one sentence over the blurred hotbar; then the hero in T-pose on a white block above
// a snow land under a turquoise sky, the camera pulling back. Numbers are pixels of a 1600 x 900 picture, T = film time.
import { img, draw, curve, seg, hash, noise } from '../index.js';
import { gentleman } from '../parts/people.js';
import { pix, pixWidth, wing, WING, WINGCOL } from '../parts/film2.js';

const T0 = 44.05, CUT = 45.855;
// the silhouette: feather tips of the left wing around its root (650, 420), mirrored for the right one
const SIL = [[-690, -225, 150], [-560, -262, 120], [-430, -278, 110], [-300, -255, 120], [-190, -235, 90], [-720, -110, 160], [-700, -30, 190], [-660, 60, 180], [-575, 165, 150], [-470, 175, 140], [-390, 200, 130], [-320, 280, 120], [-230, 290, 130], [-180, 385, 110], [-120, 470, 130], [-560, -60, 280], [-330, -110, 300], [-150, -130, 200], [-250, 90, 300]];

export default {
  title: 'L2 Flügel', group: 'Film 2', w: 1920, h: 1080, fps: 30, dur: 2.55, gap: .4, samples: 14, shutter: .5, clear: true, geo: [], text: { line: 'Also man kann behaupten' },
  img: ['items/slimeball', 'items/feather', 'items/dye_powder_black', 'items/string', 'items/potion_bottle_empty'],
  sound: [{ t: 0, syn: 'whoosh', dur: .2, vol: .6 }, { t: .05, syn: 'shine', vol: .5 }, { t: .1, id: 'beacon.activate', vol: .4, pitch: 1.3 }, { t: 1.7, syn: 'whoosh', dur: .25, vol: .7 }, { t: 1.82, id: 'item.trident.riptide_1', vol: .45 }, { t: 1.85, syn: 'shine', vol: .5 }],
  async make({ stage: st, scene, cam }) {
    const T1 = this.text, P = gentleman(); scene.add(P); P.gleam(.08); P.scale.y = .945; P.position.y = .11;
    // behind the silhouette: the hotbar of the shot before, close and out of focus
    const behind = draw(400, 225, x => {
      x.scale(.25, .25); x.fillStyle = '#141414'; x.fillRect(0, 0, 1600, 900);
      const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); }; r('#3c3c3c', 0, 565, 1600, 270);
      for (let i = -1; i < 8; i++) { const X = i * 228 + 8; r('#4e4e4e', X, 580, 214, 240); r('#1d1c10', X + 24, 606, 166, 190); }
      r('#7a2a2a', 0, 340, 90, 60); r('#7a2a2a', 1510, 340, 90, 60); x.imageSmoothingEnabled = false;
      for (const [n, X] of [['slimeball', -60], ['string', 170], ['potion_bottle_empty', 398], ['feather', 1222], ['dye_powder_black', 1450]]) x.drawImage(img('items/' + n), X + 8, 625, 170, 170);
      r('rgba(0,0,0,.28)', 0, 0, 1600, 900);
    });
    const soft = draw(800, 450, () => {}).getContext('2d'), line = T1.line;
    // the land: snow peaks, snow forest, stone flats and frozen water, painted once a little larger than the picture
    const land = draw(1800, 560, x => {
      x.translate(100, -440); const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
      const g = x.createLinearGradient(0, 495, 0, 640); g.addColorStop(0, '#cfe4f2'); g.addColorStop(.3, '#4f93c4'); g.addColorStop(1, '#8fb4dc'); r(g, -100, 497, 1800, 180); // sea
      r('#c3d3ee', -100, 640, 1800, 360);
      for (let i = 0; i < 900; i++) { const a = -100 + hash(i, 1) * 1000, b = 650 + hash(i, 2) * 300, s = 8 + (b - 640) * .09; r(noise(a * .009, b * .02) > .52 ? '#7880c8' : hash(i, 3) > .5 ? '#c9d9f2' : '#b4c6e8', a, b, s * (1.5 + 2 * hash(i, 4)), s * .6); }
      // forest on the right: a band of dark spruces with snow on them, farther ones smaller and paler
      x.fillStyle = '#d9e2ee'; x.beginPath(); [[860, 640], [930, 575], [1150, 560], [1400, 590], [1700, 640], [1700, 760], [1350, 720], [1100, 700], [960, 690]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.fill();
      for (let j = 0; j < 9; j++) for (let i = 0; i < 46; i++) { const a = 880 + i * 19 + hash(i, j) * 22 + j * 3, b = 556 + j * 17 + hash(j, i) * 10 + Math.sin(i * .25) * 10 + (i > 30 ? (i - 30) * 2 : 0); if (j < 2 && (a < 960 || hash(i, j, 2) < .3)) continue; const s = 8 + j * 2, far = j < 3; for (let n = 0; n < 4; n++) { const w = s * (.6 + n * .55); r(far ? '#8fa3bd' : hash(i, j, n) > .4 ? '#2c3f42' : '#46584f', a - w / 2, b + n * s * .55, w, s * .55); r(far ? '#e6eefa' : '#e2e9f2', a - w / 2, b + n * s * .55, w * (.35 + .4 * hash(n, i, j)), s * .18); } r('#4a3a30', a - 1.5, b + s * 2.2, 3, s * .7); }
      // stone flats with terraces
      x.fillStyle = '#9d9ca4'; x.beginPath(); [[960, 690], [1100, 700], [1350, 718], [1700, 750], [1700, 1000], [1120, 1000], [1040, 820], [980, 760]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.fill();
      for (let i = 0; i < 260; i++) { const a = 1080 + hash(i, 7) * 560, b = 715 + hash(i, 8) * 230, w = 20 + hash(i, 9) * 70; if (a < 1060 + (b - 720) * .5) continue; r(['#aaa8b0', '#8f8d95', '#bab9c2', '#a39b98'][i % 4], a, b, w, 9); r('rgba(60,55,70,.35)', a, b + 9, w, 4); }
      for (let i = 0; i < 70; i++) r(hash(i, 12) > .5 ? '#b57d55' : '#8c6a54', 1000 + hash(i, 10) * 220, 660 + hash(i, 10) * 190 + hash(i, 11) * 40, 16, 8);
      x.fillStyle = '#3f74b8'; x.beginPath(); [[1400, 1000], [1430, 890], [1540, 850], [1600, 800], [1700, 790], [1700, 1000]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.fill();
      // snow peaks on the left: stepped columns
      const peak = (cx, top, base, half, seed) => { for (let a = -half; a < half; a += 9) { const k = 1 - Math.abs(a) / half, h = Math.round((base - top) * Math.pow(k, .7) * (.82 + .36 * noise((cx + a) * .05, seed)) / 9) * 9; for (let b = 0; b < h; b += 9) { const v = hash(a, b, seed), lit = a < -half * .1; r(v > .82 ? '#707c9e' : lit ? (v > .4 ? '#dbe4f4' : '#bac8e4') : (v > .4 ? '#93a4cb' : '#7f90bc'), cx + a, base - b - 9, 9, 9); r('rgba(90,100,150,.28)', cx + a, base - b - 2, 9, 2); } } };
      peak(350, 540, 700, 135, 1); peak(515, 568, 725, 150, 2); peak(195, 565, 750, 165, 3); peak(30, 620, 740, 130, 4); peak(545, 670, 780, 100, 5); peak(205, 778, 825, 28, 6); peak(-30, 780, 870, 60, 7);
    });
    const CLOUD = [[345, 112, 60, 42, -.2], [645, 135, 52, 78, -.55], [1057, 128, 34, 26, -.3], [1008, 172, 42, 20, -.5], [1230, 175, 185, 46, -.47], [880, 238, 90, 30, -.15], [300, 247, 76, 17, .28], [985, 273, 36, 17, -.4], [463, 273, 28, 9, .2], [808, 300, 36, 11, -.1], [105, 253, 90, 16, .3], [330, 320, 90, 10, .1], [535, 325, 60, 17, .35], [1450, 292, 190, 14, -.3], [20, 150, 50, 20, .1]];
    function sky(x, hot) {
      const g = x.createLinearGradient(0, 0, 0, 540), stops = [[0, [40, 170, 222], [96, 240, 250]], [.3, [96, 212, 240], [158, 248, 252]], [.62, [186, 236, 248], [226, 253, 254]], [.86, [244, 251, 253], [254, 255, 255]], [1, [216, 238, 248], [244, 252, 253]]];
      for (const [p, a, b] of stops) g.addColorStop(p, `rgb(${a.map((v, i) => v + (b[i] - v) * hot | 0)})`); x.fillStyle = g; x.fillRect(-200, -200, 2000, 1300);
      CLOUD.forEach(([cx, cy, rx, ry, a], i) => { x.save(); x.translate(cx, cy); x.rotate(a); for (let n = 0; n < 9; n++) { const u = (hash(i, n) - .5) * 1.5 * rx, v = (hash(n, i) - .5) * ry * .7, s = .35 + .35 * hash(i, n, 3); x.save(); x.translate(u, v); x.scale(rx * s, ry * s * 1.15); const q = x.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(255,255,255,.85)'); q.addColorStop(.6, 'rgba(250,253,255,.6)'); q.addColorStop(1, 'rgba(250,253,255,0)'); x.fillStyle = q; x.fillRect(-1, -1, 2, 2); x.restore(); } x.restore(); });
    }
    st.layer((x, t) => {
      const T = t + T0;
      if (T < CUT) {
        x.imageSmoothingEnabled = true; x.save(); x.filter = `blur(${x.canvas.width / 1600 * 9}px)`; x.drawImage(behind, -150, -120, 1900, 1069); x.restore();
        const s = curve(T, [44.05, .9, 44.13, .94, 44.6, 1.0, 45.07, 1.035, 45.47, 1.0, 45.6, .94, 45.73, .895, 45.8, .8, 45.855, .7]), a = seg(T, 44.04, 44.12);
        const q = soft; q.clearRect(0, 0, 800, 450); q.save(); q.scale(.5, .5); q.translate(800, 520); q.scale(s * 1.08, s); q.translate(-800, -520);
        for (const side of [1, -1]) wing(q, side > 0 ? 650 : 955, 420, SIL, { side, notch: .2 });
        q.fillStyle = '#fff'; q.fillRect(622, 6, 363, 400); q.beginPath(); [[560, 250], [1040, 250], [1085, 560], [1080, 830], [1000, 1000], [590, 1000], [485, 815], [490, 560]].forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); q.fill();
        q.strokeStyle = '#fff'; q.lineWidth = 9; for (let i = 0; i < 6; i++) { q.beginPath(); q.ellipse(262 - i * 3, 610 + i * 40, i % 2 ? 9 : 15, 25, .12, 0, Math.PI * 2); q.stroke(); }
        q.restore();
        x.save(); x.globalAlpha = a; const u = x.canvas.width / 1600;
        x.filter = `blur(${48 * u}px)`; x.drawImage(q.canvas, 0, 0, 1600, 900); x.filter = `blur(${11 * u}px)`; x.drawImage(q.canvas, 0, 0, 1600, 900); x.filter = `blur(${5 * u}px)`; x.drawImage(q.canvas, 0, 0, 1600, 900); x.restore();
        { const w = curve(T, [44.07, 905, 44.13, 930, 44.4, 1000, 44.67, 1040, 45.07, 1075, 45.47, 1096, 45.855, 1112]), h = w * .056; pix(x, line, 801, 447, h, '#030303', { thin: .022, space: .55, sx: w / (pixWidth(line, 1, .55) * h / 7) }); }
        return;
      }
      const z = curve(T, [45.855, 1.75, 45.93, 1.42, 46.0, 1.22, 46.07, 1.12, 46.2, 1.07, 46.33, 1.03, 46.53, 1.0, 46.6, .985]), hot = curve(T, [45.87, 1, 46.0, .6, 46.25, 0]);
      const zoom = k => { x.translate(800, 450); x.scale(k, k); x.translate(-800, -450); };
      x.save(); zoom(1 + (z - 1) * .25); sky(x, hot); x.restore();
      x.save(); zoom(1 + (z - 1) * .45); x.imageSmoothingEnabled = true; x.drawImage(land, -100, 440);
      let g = x.createLinearGradient(0, 455, 0, 640); g.addColorStop(0, 'rgba(228,240,252,0)'); g.addColorStop(.3, 'rgba(228,240,252,.5)'); g.addColorStop(1, 'rgba(210,228,250,0)'); x.fillStyle = g; x.fillRect(-200, 455, 2000, 185);
      g = x.createRadialGradient(80, 500, 10, 80, 500, 330); g.addColorStop(0, 'rgba(235,244,255,.6)'); g.addColorStop(1, 'rgba(235,244,255,0)'); x.fillStyle = g; x.fillRect(-200, 200, 900, 700); x.restore();
      x.save(); zoom(z);
      // the white block the hero stands on, and a chain hanging from his wrist
      const face = (c, pts) => { x.fillStyle = c; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.fill(); };
      face('#f8f9fb', [[596, 708], [730, 674], [991, 760], [850, 828]]); face('#e4e5ea', [[596, 708], [850, 828], [850, 1100], [600, 940]]); face('#d6d8de', [[850, 828], [991, 760], [991, 1040], [850, 1100]]);
      x.strokeStyle = '#8b94a4'; x.lineWidth = 2.6; for (let i = 0; i < 13; i++) { const u = i / 12; x.beginPath(); x.ellipse(668 + 22 * u * u + 10 * Math.sin(u * 3), 568 + u * 152, i % 2 ? 2 : 5, 8, -.15, 0, Math.PI * 2); x.stroke(); }
      const flap = .05 * Math.sin((T - CUT) * 9);
      wing(x, 752, 497, WING, { turn: flap, colors: WINGCOL }); wing(x, 848, 497, WING, { side: -1, turn: flap, colors: WINGCOL });
      x.restore();
    }, { w: 1600, under: true });
    return t => {
      const T = t + T0, on = T >= CUT, br = Math.sin(t * 2.6); P.visible = on; P.flash(on ? .13 : 0, [.62, .72, .86]);
      P.set({ armR: [br, 0, 90 + br, 0], armL: [-br, 0, 90 + br, 0], legR: [0, 0, 0, 0], legL: [0, 0, 0, 0], head: [0, 0, 0] });
      const z = curve(T, [45.855, 1.75, 45.93, 1.42, 46.0, 1.22, 46.07, 1.12, 46.2, 1.07, 46.33, 1.03, 46.53, 1.0, 46.6, .985]);
      cam.fov = 2 * Math.atan(Math.tan(25 * Math.PI / 180) / z) * 180 / Math.PI; cam.position.set(0, 1.55, 5.08); cam.up.set(0, 1, 0); cam.lookAt(0, 1.55 + 5.08 * .031, 0);
      st.ambient = [[.55, .66, .86], [.42, .45, .55]]; st.sun = { dir: [.35, .8, .6], at: [0, 1, 0], size: 5, col: [.6, .58, .56], soft: .02, far: 30 }; st.rim = [.2, .3, .45]; st.points = []; st.fog = null; st.lens.size = 0;
      Object.assign(st.post, on ? { bloom: .25 + curve(T, [45.87, .6, 46.1, 0]), thr: .93, vig: 0, tone: 0, grain: 0, sat: 1, exposure: 1, contrast: .97, zoom: T < 45.93 ? .22 : T < 45.97 ? .1 : 0, fade: [.86, .96, 1, curve(T, [45.87, .45, 46.05, .24, 46.6, .17])] } : { bloom: .15, thr: .9, vig: 0, tone: 0, grain: .01, sat: 1, exposure: 1, contrast: 1, zoom: 0, fade: [0, 0, 0, 0] });
    };
  }
};
