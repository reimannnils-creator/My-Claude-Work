// Film 1, last shot (29.27 - 29.65): hard cut to daylight with a radial blur, the hero from the front with wide blue-white wings, the camera
// pulling back fast. Numbers are pixels of a 1600 x 900 picture, T = film time. The player dimming after 29.45 is not rebuilt.
import { draw, curve, hash, noise, gentleman, setMat } from './f1_kit.js';

// Wing of this shot: dark blue blades with a cyan rim, white crescents at their root, a clump of grey feathers at the shoulder with a dark tuft that
// points up. [tipX, tipY, width] outwards from the middle of the head, 100 = width of the head, y from the top of the head.
const ROOT = [110, 68], LEFT = [[251, 12, 26], [236, 36, 20], [222, 62, 20], [208, 86, 20], [198, 116, 21], [176, 131, 20], [150, 143, 20], [130, 150, 18], [112, 147, 16]], RIGHT = [[299, 18, 27], [262, 52, 22], [274, 98, 22], [256, 118, 21], [230, 142, 22], [204, 162, 21], [184, 172, 20], [152, 172, 19], [124, 168, 17]];
function plume(x, list, side, cx, y0, k, seed) {
  x.save(); x.translate(cx, y0); x.scale(side * k, k); x.lineJoin = 'round'; const light = [];
  [...list].reverse().forEach(([tx, ty, w], n) => { const i = list.length - 1 - n, bx = ROOT[0] + 8 - i * 2.2, by = ROOT[1] - 6 + i * 5, dx = tx - bx, dy = ty - by, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, S = Math.min(1, 48 / L), p = (a, b) => [bx + ux * L * a - uy * w * 1.2 * b, by + uy * L * a + ux * w * 1.2 * b - 9 * Math.sin(a * Math.PI) * (i < 2 ? -.8 : .5)];
    x.beginPath(); x.moveTo(...p(0, .32)); x.bezierCurveTo(...p(.3, .84), ...p(.72, .72), ...p(1, 0)); x.lineTo(...p(.86, -.12)); x.lineTo(...p(.9, -.34)); x.lineTo(...p(.7, -.3)); x.lineTo(...p(.72, -.56)); x.lineTo(...p(.5, -.48)); x.bezierCurveTo(...p(.4, -.7), ...p(.2, -.62), ...p(0, -.32)); x.closePath();
    const low = i > 5, g = x.createLinearGradient(...p(0, 0), ...p(1, 0)); g.addColorStop(0, '#2fa6e4'); g.addColorStop(low ? .35 : .18, low ? '#1d86c8' : '#0a4a92'); g.addColorStop(.45, '#0a478f'); g.addColorStop(.75, '#0b3d7e'); g.addColorStop(1, low ? '#a9ecff' : '#3f9fdc'); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(56,190,240,.75)'; x.lineWidth = 1.6; x.stroke();
    // a darker rib and a lighter one make the blade look like a bundle; the lower edge catches light near the tip
    x.lineCap = 'round'; x.strokeStyle = 'rgba(24,130,220,.9)'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(...p(.2, -.2)); x.quadraticCurveTo(...p(.5, -.3), ...p(.8, -.1)); x.stroke();
    x.strokeStyle = i % 2 ? 'rgba(214,244,255,.95)' : 'rgba(110,220,250,.95)'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(...p(.7, .6)); x.quadraticCurveTo(...p(.86, .42), ...p(1, 0)); x.stroke();
    light.push(() => { x.save(); // white crescent along the upper edge; on the first blade it runs on as a long line
    const up = i ? S : .62, m = i ? 5.5 : 6.5; x.beginPath(); x.moveTo(...p(.03, -.1)); x.quadraticCurveTo(...p(up * .5, i ? .05 : -.42), ...p(up, -.5)); x.quadraticCurveTo(...p(up * .45, i ? .05 + m / w : -.42 + m / w), ...p(.03, -.1)); x.fillStyle = low ? '#8fe6ff' : '#eef6ff'; x.fill(); if (i && !low) { x.beginPath(); x.moveTo(...p(.05, .1)); x.quadraticCurveTo(...p(up * .6, .5), ...p(up * 1.25, .2)); x.quadraticCurveTo(...p(up * .6, .22), ...p(.05, .1)); x.fillStyle = '#35c4f4'; x.fill(); } x.restore(); }); });
  light.reverse().forEach(f => f());
  for (let i = 0; i < 150; i++) {
    const u = hash(i, seed, 1), v = hash(i, seed, 2), tuft = i > 112, px = tuft ? 104 + 30 * u : 42 + 74 * u, py = tuft ? 56 - 16 * u + 8 * v : 58 + 38 * v - 14 * u, a = tuft ? -.75 + .8 * hash(i, seed, 3) : -.9 + 2.4 * hash(i, seed, 3), l = tuft ? 16 + 20 * hash(i, seed, 4) : 8 + 11 * hash(i, seed, 4);
    x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = (tuft ? ['#6d7488', '#8a8f9e', '#a9afbc', '#59627a', '#8b8794'] : ['#ffffff', '#e4e8f2', '#b9bfcc', '#9a9eab', '#a39a95', '#f4f1f0', '#7d8698', '#d9d4d6'])[Math.floor(hash(i, seed, 6) * (tuft ? 5 : 8))]; x.beginPath(); x.moveTo(0, -2.4); x.quadraticCurveTo(l * .6, -3.6, l, 0); x.quadraticCurveTo(l * .6, 3.6, 0, 2.4); x.fill(); x.restore();
  }
  x.restore();
}

const T0 = 29.27, V = 16.79;
const HEAD = [29.27, 385, 29.3, 308, 29.333, 275, 29.367, 250, 29.4, 233, 29.433, 224, 29.467, 217, 29.533, 200, 29.6, 185, 29.65, 180];
const TOP = [29.27, 228, 29.3, 275, 29.333, 297, 29.367, 308, 29.4, 318, 29.433, 325, 29.533, 333, 29.6, 342, 29.65, 345];

export default {
  title: 'Flügel am Tag', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: .38, gap: .4, samples: 14, shutter: .2, clear: true, geo: [], img: [],
  sound: [{ t: 0, syn: 'boom', vol: .6 }, { t: 0, syn: 'whoosh', dur: .3, vol: .7 }, { t: .02, syn: 'shine', vol: .6 }, { t: .05, id: 'beacon.activate', vol: .4, pitch: 1.3 }],
  async make({ stage: st, scene, cam }) {
    const P = gentleman(); scene.add(P); P.gleam(0); setMat(P.F.M.iris, { tint: [1.6, 1.6, 1.6] }); setMat(P.F.M.white, { tint: [8.5, 1.9, 1.35] });
    // the valley below: lake with mirrored woods, a grass slope with steps of earth on the left
    const land = draw(1800, 1100, x => {
      x.translate(100, 100); const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
      let g = x.createLinearGradient(0, 0, 0, 900); g.addColorStop(0, '#c9dcf4'); g.addColorStop(.05, '#a9cdf0'); g.addColorStop(.12, '#9bc6f2'); g.addColorStop(.3, '#93d2ee'); g.addColorStop(.6, '#86bdee'); g.addColorStop(1, '#79b2ee'); r(g, -100, -100, 1800, 1100);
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
    const tmp = document.createElement('canvas'), size = T => curve(T, HEAD), head = T => curve(T, TOP);
    st.layer((x, t) => {
      const T = t + T0, H = size(T), k = 1 + (H / 225 - 1) * .3, px = x.canvas.width / 960;
      x.imageSmoothingEnabled = true; x.save(); x.translate(800, 420); x.scale(k, k); x.translate(-800, -420); x.filter = `blur(${px * 5}px)`; x.drawImage(land, -100, -100); x.filter = 'none'; x.restore();
      // wings behind the shoulders
      const k2 = H / 100 * (1 + .03 * Math.sin((T - T0) * 14)), W = x.canvas.width, q = tmp.getContext('2d'); if (tmp.width !== W) { tmp.width = W; tmp.height = x.canvas.height; } q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, W, tmp.height); q.setTransform(x.getTransform());
      plume(q, LEFT, -1, 796, head(T), k2, 1); plume(q, RIGHT, 1, 796, head(T), k2, 2); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.filter = `blur(${(px * (.5 + H / 420)).toFixed(1)}px)`; x.drawImage(tmp, 0, 0); x.restore();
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
