// Long film 2, 44.02-46.6: a white winged silhouette with one sentence over the blurred hotbar; then the hero in T-pose on a white block above
// a snow land under a turquoise sky, the camera pulling back. Numbers are pixels of a 1600 x 900 picture, T = film time.
import { draw, curve, seg, hash } from '../index.js';
import { gentleman } from '../parts/people.js';
import { pix, pixWidth } from '../parts/film2.js';
import { hotbar, HOTBAR_IMG } from '../parts/hotbar.js';
import { snowland } from '../parts/snowland.js';

const T0 = 44.02, CUT = 45.855;
// outline of the winged figure in pixels around the middle of the head's top edge; the head is 247 wide there
const LEFT = [[-123, 178], [-144, 173], [-161, 150], [-191, 120], [-213, 114], [-211, 133], [-201, 150], [-246, 128], [-301, 103], [-379, 84], [-371, 106], [-446, 96], [-436, 113], [-491, 103], [-531, 93], [-648, 48], [-631, 73], [-601, 108], [-571, 138], [-593, 153], [-581, 173], [-541, 203], [-511, 223], [-611, 238], [-571, 263], [-511, 283], [-476, 298], [-506, 323], [-471, 353], [-431, 361], [-483, 383], [-411, 397], [-371, 388], [-376, 403], [-350, 398], [-341, 398], [-351, 433], [-311, 473], [-300, 448], [-271, 448], [-276, 488], [-241, 458], [-231, 498], [-201, 463], [-211, 513], [-216, 563], [-191, 568], [-161, 538], [-141, 608]];
const RIGHT = [[124, 178], [150, 173], [160, 150], [196, 116], [206, 118], [198, 140], [216, 138], [246, 118], [286, 100], [366, 86], [356, 108], [426, 96], [416, 112], [476, 100], [516, 92], [616, 52], [596, 88], [560, 118], [530, 142], [571, 150], [546, 178], [500, 200], [476, 222], [601, 232], [566, 262], [520, 282], [474, 296], [472, 358], [370, 361], [441, 376], [396, 408], [330, 432], [306, 456], [246, 472], [206, 500], [181, 530], [194, 560], [166, 548], [139, 480], [126, 426], [124, 440], [146, 520], [153, 608]];

export default {
  title: 'Flügel-Outro', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: 2.58, gap: .4, samples: 14, shutter: .5, clear: true, geo: [], text: { line: 'Also man kann behaupten' },
  img: HOTBAR_IMG,
  sound: [{ t: 0, syn: 'whoosh', dur: .2, vol: .6 }, { t: .05, syn: 'shine', vol: .5 }, { t: .1, id: 'beacon.activate', vol: .4, pitch: 1.3 }, { t: 1.7, syn: 'whoosh', dur: .25, vol: .7 }, { t: 1.82, id: 'item.trident.riptide_1', vol: .45 }, { t: 1.85, syn: 'shine', vol: .5 }],
  async make({ stage: st, scene, cam }) {
    const T1 = this.text, P = gentleman(); scene.add(P); P.gleam(.08); P.scale.y = .945; P.position.y = .11;
    // behind the silhouette: the hotbar of the shot before, close and out of focus
    const paint = hotbar('Wir können nur Mob drops einsammeln..'); let behind = null;
    const soft = draw(800, 450, () => {}).getContext('2d'), line = T1.line;
    // the land, painted once; and the wings: feathers in deep blue and light cyan inside the outline of the silhouette
    const land = draw(1600, 900, snowland);
    const wings = draw(1320, 640, x => {
      x.translate(660, 8);
      for (const [side, pts] of [[-1, LEFT], [1, RIGHT]]) {
        x.save(); x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.clip();
        const g = x.createLinearGradient(0, 40, 0, 600); g.addColorStop(0, '#4a5a78'); g.addColorStop(.3, '#4f86b4'); g.addColorStop(.62, '#2f74b2'); g.addColorStop(1, '#5aa6d8'); x.fillStyle = g; x.fillRect(-660, 0, 1320, 640);
        for (let i = 0; i < 46; i++) {
          const a = -.12 + 1.78 * (i % 23) / 22 + .05 * (hash(i, 1) - .5), L = (a < .45 ? 640 - 250 * a : 560 - 120 * a) * (i < 23 ? 1 : .6), w = 26 + 20 * hash(i, 2), c = a < .5 ? ['#27344f', '#7fc3dc', '#39597f', '#b5dfe8', '#1d2a44'][i % 5] : ['#1f5f9c', '#8fd2f0', '#2b7fc0', '#164a80', '#6fbbe4'][i % 5];
          x.save(); x.translate(side * 60, 215); x.scale(side, 1); x.rotate(a - .22); x.fillStyle = c; x.beginPath(); x.moveTo(40, -w * .3); x.quadraticCurveTo(L * .6, -w, L, 0); x.quadraticCurveTo(L * .6, w * .7, 40, w * .3); x.fill(); x.fillStyle = 'rgba(12,20,40,.35)'; x.fillRect(60, w * .25, L * .8, 3); x.restore();
        }
        // pale twigs beside the head
        x.strokeStyle = '#cfc9c6'; x.lineCap = 'round'; for (const [w, ...l] of [[17, 130, 210, 200, 178, 215, 120], [13, 190, 190, 260, 165, 330, 172], [11, 170, 200, 185, 150, 160, 158], [10, 250, 168, 268, 132]]) { x.lineWidth = w; x.beginPath(); for (let i = 0; i < l.length; i += 2) x[i ? 'lineTo' : 'moveTo'](side * l[i], l[i + 1]); x.stroke(); }
        x.restore();
      }
    });
    const CLOUD = [[345, 112, 60, 42, -.2], [640, 128, 40, 82, -.35], [1057, 128, 34, 26, -.3], [1008, 172, 42, 20, -.5], [1230, 175, 185, 46, -.47], [880, 238, 90, 30, -.15], [300, 247, 76, 17, .28], [985, 273, 36, 17, -.4], [463, 273, 28, 9, .2], [808, 300, 36, 11, -.1], [105, 253, 90, 16, .3], [330, 320, 90, 10, .1], [535, 325, 60, 17, .35], [1450, 292, 190, 14, -.3], [20, 150, 50, 20, .1]];
    function sky(x, hot) {
      const g = x.createLinearGradient(0, 0, 0, 540), stops = [[0, [26, 134, 194], [70, 224, 250]], [.24, [44, 160, 212], [96, 232, 250]], [.45, [84, 190, 228], [150, 246, 252]], [.66, [140, 208, 236], [226, 253, 254]], [.84, [226, 236, 244], [254, 255, 255]], [1, [214, 228, 238], [246, 253, 254]]];
      for (const [p, a, b] of stops) g.addColorStop(p, `rgb(${a.map((v, i) => v + (b[i] - v) * hot | 0)})`); x.fillStyle = g; x.fillRect(-200, -200, 2000, 1300);
      CLOUD.forEach(([cx, cy, rx, ry, a], i) => { x.save(); x.translate(cx, cy); x.rotate(a); for (let n = 0; n < 26; n++) { const u = (hash(i, n) - .5) * 1.75 * rx, v = (hash(n, i) - .5) * ry * 1.05 * Math.sqrt(1 - (u / rx) ** 2), s = n < 9 ? .3 + .3 * hash(i, n, 3) : .1 + .16 * hash(i, n, 3); x.save(); x.translate(u, v); x.scale(rx * s * (n < 9 ? 1 : .8), ry * s * (n < 9 ? 1.15 : 1.9)); const q = x.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, n < 9 ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.7)'); q.addColorStop(.6, 'rgba(250,253,255,.6)'); q.addColorStop(1, 'rgba(250,253,255,0)'); x.fillStyle = q; x.fillRect(-1, -1, 2, 2); x.restore(); } x.restore(); });
    }
    st.layer((x, t) => {
      const T = t + T0;
      if (T < CUT) {
        behind ??= draw(1600, 900, q => paint(q, 44.0));
        const U = x.canvas.width / 1600, zb = curve(T, [44.02, 1.6, 44.1, 1.64, 45.76, 1.68, 45.8, 1.62, 45.834, 1.06]), k = curve(T, [44.05, 1.087, 44.2, 1.13, 44.36, 1.16, 44.67, 1.22, 44.99, 1.255, 45.3, 1.243, 45.61, 1.17, 45.77, 1.085, 45.8, 1, 45.834, .62]) * 1.25, top = curve(T, [44.05, 52, 44.2, 35, 44.36, 15, 44.67, -5, 44.99, -12, 45.3, -8, 45.61, 30, 45.77, 100, 45.8, 140, 45.834, 270]);
        x.fillStyle = '#121212'; x.fillRect(0, 0, 1600, 900); x.imageSmoothingEnabled = true; x.save(); x.filter = `blur(${U * 8}px)`; x.translate(800, 453); x.scale(zb, zb); x.drawImage(behind, -800, -453); x.restore(); x.fillStyle = 'rgba(8,8,8,.38)'; x.fillRect(0, 0, 1600, 900);
        const q = soft; q.clearRect(0, 0, 800, 450); q.save(); q.scale(.5, .5); q.translate(800, top); q.scale(k, k); q.fillStyle = q.strokeStyle = '#fff';
        for (const pts of [LEFT, RIGHT]) { const n = pts[0][0] < 0 ? 1 : -1; q.beginPath(); q.moveTo(n * 20, 178); pts.forEach(p => q.lineTo(...p)); q.lineTo(n * 20, 608); q.fill(); }
        q.fillRect(-123, 0, 247, 290); q.fillRect(-141, 500, 294, 107); if (T < 45.81) q.fillRect(-141, 600, 294, 300);
        else { q.beginPath(); [[-141, 600], [-137, 667], [-484, 742], [-481, 812], [126, 770], [126, 668], [150, 600]].forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); q.fill(); }
        q.lineWidth = 5; for (let i = 0; i < 6; i++) { q.beginPath(); q.ellipse(-370 - 5 * Math.sin(i * .8), 408 + i * 25, i % 2 ? 4 : 8, 15, .1, 0, Math.PI * 2); q.stroke(); }
        q.restore();
        // the glow comes with it: a wide soft one, a narrow one, and the sharp shape on top
        x.save(); x.globalAlpha = curve(T, [44.02, .22, 44.055, .3, 44.085, .52, 44.115, .85, 44.15, 1]);
        for (const b of [44, 15, 3]) { x.filter = `blur(${b * U}px)`; x.drawImage(q.canvas, 0, 0, 1600, 900); } x.restore();
        { const w = curve(T, [44.07, 905, 44.13, 930, 44.4, 1000, 44.67, 1040, 45.07, 1075, 45.47, 1096, 45.855, 1112]), h = w * .056; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 5; pix(x, line, 801, 447, h, '#030303', { thin: .01, space: .55, sx: w / (pixWidth(line, 1, .55) * h / 7) }); x.shadowBlur = 0; }
        return;
      }
      const z = curve(T, [45.855, 1.75, 45.93, 1.42, 46.0, 1.22, 46.07, 1.12, 46.2, 1.07, 46.33, 1.03, 46.53, 1.0, 46.6, .985]), hot = curve(T, [45.87, 1, 46.0, .6, 46.25, 0]);
      const zoom = k => { x.translate(800, 450); x.scale(k, k); x.translate(-800, -450); };
      x.save(); zoom(1 + (z - 1) * .25); sky(x, hot); x.restore();
      x.save(); zoom(1 + (z - 1) * .45);
      { const g = x.createLinearGradient(0, 470, 0, 640); g.addColorStop(0, 'rgba(214,228,238,0)'); g.addColorStop(.2, 'rgba(120,184,214,.8)'); g.addColorStop(.6, '#4a9cc8'); g.addColorStop(1, '#6fb0d6'); x.fillStyle = g; x.fillRect(-200, 470, 2000, 180); } x.imageSmoothingEnabled = true; x.drawImage(land, 0, 0);
      let g = x.createLinearGradient(0, 440, 0, 640); g.addColorStop(0, 'rgba(236,241,248,0)'); g.addColorStop(.3, 'rgba(236,241,248,.6)'); g.addColorStop(1, 'rgba(226,234,250,0)'); x.fillStyle = g; x.fillRect(-200, 440, 1050, 200);
      x.restore();
      x.save(); zoom(z);
      // the white block the hero stands on, and a chain hanging from his wrist
      const face = (c, pts) => { x.fillStyle = c; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.fill(); };
      face('#f4f4f3', [[596, 708], [730, 674], [991, 760], [850, 828]]); face('#d8d9d8', [[596, 708], [850, 828], [850, 1100], [600, 940]]); face('#ececec', [[850, 828], [991, 760], [991, 1040], [850, 1100]]);
      x.strokeStyle = '#8b94a4'; x.lineWidth = 2.6; for (let i = 0; i < 13; i++) { const u = i / 12; x.beginPath(); x.ellipse(668 + 22 * u * u + 10 * Math.sin(u * 3), 568 + u * 152, i % 2 ? 2 : 5, 8, -.15, 0, Math.PI * 2); x.stroke(); }
      const flap = .05 * Math.sin((T - CUT) * 9);
      x.save(); x.translate(800, 389); x.scale(100 / 247, 100 / 247); for (const n of [-1, 1]) { x.save(); x.rotate(-n * flap * .5); x.drawImage(wings, n < 0 ? 0 : 660, 0, 660, 640, n < 0 ? -660 : 0, -8, 660, 640); x.restore(); } x.restore();
      x.restore();
    }, { w: 1600, under: true });
    return t => {
      const T = t + T0, on = T >= CUT, br = Math.sin(t * 2.6); P.visible = on; P.flash(on ? curve(T, [45.87, .08, 46.2, .05, 46.6, .02]) : 0, [.62, .72, .86]);
      P.set({ armR: [br, 0, 90 + br, 0], armL: [-br, 0, 90 + br, 0], legR: [0, 0, 0, 0], legL: [0, 0, 0, 0], head: [0, 0, 0] });
      const z = curve(T, [45.855, 1.75, 45.93, 1.42, 46.0, 1.22, 46.07, 1.12, 46.2, 1.07, 46.33, 1.03, 46.53, 1.0, 46.6, .985]);
      cam.fov = 2 * Math.atan(Math.tan(25 * Math.PI / 180) / z) * 180 / Math.PI; cam.position.set(0, 1.55, 5.08); cam.up.set(0, 1, 0); cam.lookAt(0, 1.55 + 5.08 * .031, 0);
      st.ambient = [[.6, .61, .64], [.48, .48, .5]]; st.sun = { dir: [.35, .8, .6], at: [0, 1, 0], size: 5, col: [.6, .58, .56], soft: .02, far: 30 }; st.rim = [.2, .3, .45]; st.points = []; st.fog = null; st.lens.size = 0;
      Object.assign(st.post, on ? { bloom: .25 + curve(T, [45.87, .6, 46.1, 0]), thr: .93, vig: 0, tone: 0, grain: 0, sat: 1, exposure: curve(T, [45.87, 1.75, 45.94, 1.55, 46.02, 1.3, 46.15, 1.08, 46.3, 1]), contrast: .97, zoom: T < 45.93 ? .07 : 0, fade: [.86, .96, 1, curve(T, [45.87, .2, 46.05, .13, 46.2, .11, 46.6, .06])] } : { bloom: .15, thr: .9, vig: 0, tone: 0, grain: .01, sat: 1, exposure: 1, contrast: 1, zoom: 0, fade: [0, 0, 0, 0] });
    };
  }
};
