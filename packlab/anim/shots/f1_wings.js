// Film 1, last shot (29.27 - 29.65): hard cut to daylight with a radial blur, the hero from the front with wide blue-white wings, the camera
// pulling back fast. Numbers are pixels of a 1600 x 900 picture, T = film time. The player dimming after 29.45 is not rebuilt.
import { draw, curve, hash, noise, gentleman } from './f1_kit.js';
import { wing, WING } from '../parts/film2.js';

const T0 = 29.27, V = 16.79;
const HEAD = [29.27, 385, 29.3, 308, 29.333, 275, 29.367, 250, 29.4, 233, 29.433, 224, 29.467, 217, 29.533, 200, 29.6, 185, 29.65, 180];
const TOP = [29.27, 228, 29.3, 275, 29.333, 297, 29.367, 308, 29.4, 318, 29.433, 325, 29.533, 333, 29.6, 342, 29.65, 345];

export default {
  title: 'Flügel am Tag', group: 'Film 1', w: 1920, h: 1080, fps: 30, dur: .38, gap: .4, samples: 14, shutter: .5, clear: true, geo: [], img: [],
  sound: [{ t: 0, syn: 'boom', vol: .6 }, { t: 0, syn: 'whoosh', dur: .3, vol: .7 }, { t: .02, syn: 'shine', vol: .6 }, { t: .05, id: 'beacon.activate', vol: .4, pitch: 1.3 }],
  async make({ stage: st, scene, cam }) {
    const P = gentleman(); scene.add(P); P.gleam(.35);
    // the valley below: lake with mirrored woods, a grass slope with steps of earth on the left
    const land = draw(1800, 1100, x => {
      x.translate(100, 100); const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
      let g = x.createLinearGradient(0, 0, 0, 900); g.addColorStop(0, '#c9dcf4'); g.addColorStop(.05, '#a9cdf0'); g.addColorStop(.25, '#8ccbe8'); g.addColorStop(.6, '#80c4e2'); g.addColorStop(1, '#6faede'); r(g, -100, -100, 1800, 1100);
      for (let i = 0; i < 260; i++) { const a = -100 + hash(i, 1) * 1800, b = 40 + hash(i, 2) * 190 + (noise(a * .01, 3) - .5) * 60, h = 14 + hash(i, 3) * 60; r(`rgba(${hash(i, 4) > .55 ? '112,140,206' : '96,170,200'},.22)`, a, b, 12 + hash(i, 5) * 30, h); }
      for (const [a, b, w, h] of [[640, 45, 150, 40], [710, 85, 90, 30], [285, 225, 130, 34], [340, 205, 70, 24], [1150, 60, 90, 26]]) r('rgba(128,130,214,.55)', a, b, w, h);
      for (let i = 0; i < 380; i++) { const a = -100 + hash(i, 6) * 1800, b = 150 + hash(i, 7) * 750, s = 10 + b * .05; r(hash(i, 8) > .6 ? 'rgba(235,248,255,.2)' : 'rgba(70,120,190,.13)', a, b, s * (2 + 3 * hash(i, 9)), s * .35); }
      // grass slope
      const edge = a => curve(a, [-100, 440, 60, 480, 170, 560, 330, 590, 520, 650, 900, 720, 1100, 750, 1300, 790, 1700, 870]);
      for (let a = -100; a < 1700; a += 22) { const top = Math.round(edge(a) / 22) * 22; r('#b9dc7a', a, top, 23, 1000 - top); for (let b = top; b < 1000; b += 22) { const v = hash(a, b, 1); r(v > .7 ? '#cde98c' : v > .35 ? '#bfe07e' : '#a9cf72', a, b, 22, 22); } r('#d6ee98', a, top, 23, 7); }
      for (const [a, b, w] of [[-60, 560, 120], [10, 610, 140], [60, 660, 110], [-40, 690, 90]]) { r('#c99a6c', a, b, w, 30); r('#a97c58', a, b + 30, w, 16); r('#b9dc7a', a, b - 8, w, 10); }
      for (let i = 0; i < 260; i++) { const a = -100 + hash(i, 11) * 1100, b = edge(a) - 26 + hash(i, 12) * 260; r(hash(i, 13) > .5 ? '#d9ef9e' : '#96c468', a, b, 5, 14 + hash(i, 14) * 24); }
      for (let i = 0; i < 90; i++) { const a = 1180 + hash(i, 15) * 420, b = 800 + hash(i, 16) * 100; r(hash(i, 17) > .5 ? '#cbe890' : '#98c4a0', a, b, 6, 14 + hash(i, 18) * 26); }
    });
    const size = T => curve(T, HEAD), head = T => curve(T, TOP);
    st.layer((x, t) => {
      const T = t + T0, H = size(T), k = 1 + (H / 225 - 1) * .3;
      x.imageSmoothingEnabled = true; x.save(); x.translate(800, 420); x.scale(k, k); x.translate(-800, -420); x.drawImage(land, -100, -100); x.restore();
      // wings behind the shoulders
      const Y = head(T) + H * 1.27, flap = .04 * Math.sin((T - T0) * 14);
      for (const side of [1, -1]) wing(x, 796 - side * H * .55, Y, WING, { side, k: H / 100 * 1.12, turn: -.2 + flap, colors: [['#14508c', '#2e8fd0', '#a8ecff'], ['#0f3a70', '#2374bd', '#6fd6f4'], ['#9fb4c8', '#dde8f0', '#5a86a8']] });
    }, { w: 1600, under: true });
    return t => {
      const T = t + T0, H = size(T), s = H / 50, u = s / 16, z = -4 * u, w = (V - z) / V;
      P.scale.setScalar(s); P.set({ armR: [2, 0, 3, 0], armL: [2, 0, 3, 0], legR: [0, 0, 1, 0], legL: [0, 0, 1, 0], head: [0, 0, 0] });
      P.position.set(-4 / 100 * w, (450 - (head(T) + H)) / 100 * w - 24 * u, z);
      cam.fov = 2 * Math.atan(4.5 / V) * 180 / Math.PI; cam.position.set(0, 0, V); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
      st.ambient = [[.85, .95, 1.1], [.7, .72, .7]]; st.sun = { dir: [.2, .8, .6], at: [0, 0, 0], size: 14, col: [1.0, .95, .9], soft: .02, far: 40 }; st.rim = [.3, .4, .55]; st.points = []; st.fog = null; st.lens.size = 0;
      Object.assign(st.post, { bloom: .6, thr: .85, vig: 0, tone: 0, grain: 0, sat: 1, exposure: 1, contrast: .97, zoom: T < 29.29 ? .28 : T < 29.32 ? .09 : 0, fade: [.85, .92, 1, curve(T, [29.27, .16, 29.33, .08])] });
    };
  }
};
