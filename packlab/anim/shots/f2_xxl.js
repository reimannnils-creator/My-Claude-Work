// Long film 2, 12.50-15.70: a sentence word by word on a dark brick wall, buried under giant red letters and a sign.
// Drawn flat; all numbers are pixels of a 1600 x 900 picture, times are seconds from the start of the shot.
import { text, textWidth, curve, seg, mix, clamp, hash, draw } from '../index.js';

// word, time it comes, left and right edge when the line rests (left edge of the line at 333)
const WORDS = [['Es', .133, 333, 402], ['ist', .167, 425, 500], ['mal', .36, 524, 640], ['wieder', .5, 663, 890], ['Zeit', .7, 910, 1037], ['für', .9, 1058, 1154], ['ein', 1.067, 1173, 1271]];
const LINE = [.133, 2, 1.3, .167, 105, 1.37, .2, 174, 1.29, .233, 220, 1.22, .267, 253, 1.17, .3, 276, 1.12, .333, 293, 1.087, .367, 305, 1.065, .4, 314, 1.045, .5, 327, 1.01, .6, 333, 1, .8, 333, 1, 1.0, 324, 1.015, 1.1, 314, 1.04, 1.233, 309, 1.052, 1.267, 333, 1, 1.3, 385, .9, 1.333, 427, .805, 1.9, 427, .82];
const column = (a, n, k) => a.flatMap((v, i) => i % n === 0 ? [v, a[i + k]] : []);
const LX = column(LINE, 3, 1), LS = column(LINE, 3, 2);
// the whole logo: time, x scale, y scale, middle, lower edge of the letters, tilt
const GROUP = [1.37, .843, .885, 755, 548, 0, 1.6, .9, .925, 776, 549, 0, 2.0, .959, .976, 804, 548, 0, 2.233, .968, .976, 806, 546, 0, 2.3, 1.0, .988, 772, 540, -.024, 2.37, 1.0, .985, 808, 537, -.005, 2.4, 1.003, .988, 811, 536, 0, 2.6, 1.003, .99, 803, 545, 0, 2.8, 1, 1, 800.5, 551, 0, 3.07, 1.003, .976, 799, 548, 0];
const G = [1, 2, 3, 4, 5].map(k => column(GROUP, 6, k));
const X1 = [394, 221, 501, 221, 490, 313, 532, 313, 542, 221, 652, 221, 644, 337, 563, 341, 561, 374, 642, 376, 630, 551, 505, 551, 513, 437, 463, 437, 450, 551, 327, 551, 359, 376, 442, 376, 445, 341, 370, 338];
const X2 = [684, 221, 794, 221, 793, 310, 834, 310, 833, 221, 944, 221, 952, 338, 875, 341, 876, 376, 956, 376, 966, 551, 843, 551, 838, 437, 793, 437, 794, 551, 669, 551, 674, 376, 754, 374, 755, 341, 677, 338];
const ELL = [982, 221, 1091, 221, 1133, 480, 1262, 482, 1274, 551, 1018, 551];
// flight of each letter: time, place of its middle on screen, size, turn (the last key is its place in the logo)
const FLY = [[489, [1.267, -60, 60, 2.4, .1, 1.3, 190, 250, 2.1, .04, 1.327, null]], [812, [1.433, 1100, 990, 1.8, -.6, 1.467, 985, 830, 1.8, -.5, 1.5, 872, 718, 1.8, -.34, 1.533, 822, 598, 1.7, -.1, 1.567, 826, 505, 1.36, 0, 1.6, null]], [1128, [1.8, 1850, -20, 1.6, .4, 1.833, 1590, 160, 1.5, .3, 1.867, 1228, 335, 1.2, -.08, 1.9, null]]];

const poly = (x, p) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); x.closePath(); };
const rgb = c => `rgb(${c.map(v => Math.round(clamp(v, 0, 255))).join()})`;
const tone = (t, keys) => [0, 1, 2].map(i => curve(t, keys.flatMap(k => [k[0], k[i + 1]])));

/** Brick wall under a soft cone of light; h, w = size of one brick, bow = how much the rows bend. */
function wall(x, t, zoom) {
  const small = t >= 1.32, big = t >= 2.29, h = small ? (big ? 68 : 52) : 254, w = small ? (big ? 172 : 128) : 508, bow = big ? 26 : small ? 6 : 0;
  const mid = tone(t, [[0, 20, 12, 13], [.3, 20, 13, 14], [.7, 25, 16, 16], [1.3, 27, 18, 19], [1.33, 24, 13, 14], [1.5, 24, 11, 11], [2.13, 28, 6, 5], [2.27, 28, 10, 9], [2.3, 146, 17, 9], [2.333, 126, 15, 7], [2.4, 108, 13, 7], [2.55, 74, 7, 5], [2.8, 58, 6, 5]]);
  const rim = tone(t, [[0, 23, 14, 15], [.3, 15, 11, 12], [1.3, 12, 11, 12], [1.33, 9, 7, 8], [2.27, 8, 5, 5], [2.3, 118, 20, 16], [2.4, 84, 12, 9], [2.55, 56, 5, 5], [2.8, 38, 4, 4]]);
  const g = x.createRadialGradient(800, 420, 60, 800, 430, 930); g.addColorStop(0, rgb(mid)); g.addColorStop(.45, rgb(mid.map((v, i) => mix(v, rim[i], .4)))); g.addColorStop(1, rgb(rim));
  x.fillStyle = g; x.fillRect(0, 0, 1600, 900); x.save(); x.translate(800, 450); x.scale(zoom, zoom); x.translate(-800, -450);
  const off = small ? 6 : 192, m = small ? Math.max(3, h * .08) : 14, y0 = off - Math.ceil((off + 100) / h) * h, sag = X => bow * ((X - 800) / 800) ** 2;
  for (let j = 0, Y = y0; Y < 1000; j++, Y += h) {
    const row = Math.round((Y - off) / h), x0 = (row & 1 ? 40 : 290) - 3 * w;
    for (let X = x0, i = 0; X < 1700; X += w, i++) {
      const v = hash(i, row + 40, 4) - .5, a = sag(X), b = sag(X + w);
      x.fillStyle = v > 0 ? `rgba(255,190,180,${v * (small ? .06 : .03)})` : `rgba(0,0,0,${-v * (small ? .2 : .14)})`; poly(x, [X + m, Y + a + m, X + w, Y + b + m, X + w, Y + b + h, X + m, Y + a + h]); x.fill();
      x.strokeStyle = `rgba(0,0,0,${small ? .24 : .16})`; x.lineWidth = m; x.beginPath(); x.moveTo(X, Y + a + h); x.lineTo(X, Y + a); x.lineTo(X + w, Y + b); x.stroke();
      x.strokeStyle = `rgba(255,160,150,${small ? .07 : .025})`; x.lineWidth = 3; x.beginPath(); x.moveTo(X + m, Y + a + m); x.lineTo(X + w - 2, Y + b + m); x.stroke();
    }
  }
  x.restore();
}

function letter(x, p, lit) {
  x.lineJoin = 'miter'; x.miterLimit = 3; x.strokeStyle = '#220103'; x.lineWidth = 34; poly(x, p); x.stroke(); x.fillStyle = '#220103'; x.fill();
  x.save(); x.translate(0, 11); x.fillStyle = '#4c0302'; poly(x, p); x.fill(); x.restore();
  const g = x.createLinearGradient(0, 221, 0, 551); g.addColorStop(0, rgb([96 + lit, 7, 4])); g.addColorStop(.5, rgb([108 + lit, 9, 6])); g.addColorStop(1, rgb([140 + lit, 15, 11]));
  x.fillStyle = g; poly(x, p); x.fill(); x.save(); poly(x, p); x.clip(); x.strokeStyle = rgb([150 + lit, 24, 18]); x.lineWidth = 14; poly(x, p); x.stroke(); x.restore();
}

/** The sign as a flat picture, x 266..1333 and y 583..708 of the logo. */
const plate = () => draw(1067, 126, c => {
  c.fillStyle = '#c33a3a'; c.fillRect(0, 0, 1067, 126); const g = c.createLinearGradient(0, 0, 0, 126); g.addColorStop(0, 'rgba(255,120,120,.12)'); g.addColorStop(1, 'rgba(90,0,0,.16)'); c.fillStyle = g; c.fillRect(0, 0, 1067, 126);
  const s = 'GROPROJEKT', kx = 988 / textWidth(s), ky = 85 / 7; c.save(); c.translate(36, 18); c.scale(kx, ky); text(c, s, .3, .3, 1, { color: '#8a2426' }); text(c, s, 0, 0, 1, { color: '#d6d0d0' }); c.restore();
  c.fillStyle = '#ffc0b8'; c.fillRect(0, 122, 1067, 3);
});
function sign(x, pic) {
  const top = 583, bot = 708, L = v => mix(297, 266, v), R = v => mix(1303, 1333, v);
  x.fillStyle = '#220103'; poly(x, [283, 570, 1317, 570, 1352, 726, 250, 726]); x.fill();
  x.fillStyle = '#741416'; poly(x, [266, 706, 1333, 706, 1328, 722, 272, 722]); x.fill();
  for (let i = 0; i < 25; i++) { const v = i / 25; x.drawImage(pic, 0, i * 126 / 25, 1067, 126 / 25 + .5, L(v), mix(top, bot, v), R(v) - L(v), 125 / 25 + .7); }
}

export default {
  title: 'XXL-Titel auf Ziegelwand', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: 3.2, gap: .5, samples: 14, clear: true, shutter: .6, sans: [700], img: [], geo: [],
  sound: [...WORDS.map(w => ({ t: w[1], syn: 'tick', vol: .6 })), ...[1.333, 1.6, 1.9].flatMap((t, i) => [{ t: t - .12, syn: 'whoosh', dur: .16, vol: .5 }, { t, syn: 'hit', vol: .9 }, { t, id: 'random.anvil_land', vol: .35, pitch: .6 + i * .06 }]), { t: 1.75, syn: 'rise', dur: .55, vol: .7 }, { t: 2.3, syn: 'boom', vol: 1 }, { t: 3.08, syn: 'whoosh', dur: .2, vol: .7 }],
  async make({ stage: st }) {
    const pic = plate();
    st.layer((x, now) => {
      const pic30 = Math.round(now * 30) / 30, t = pic30 + (now - pic30) * .45; // the letters jump far from picture to picture: a short trail instead of a row of ghosts
      const exit = curve(t, [3.067, 1, 3.1, .97, 3.133, .73, 3.167, .57, 3.2, .45]), glow = [1.333, 1.6, 1.9].reduce((a, q) => a + (t >= q - .05 ? Math.exp(-Math.abs(t - q) * 9) : 0), 0);
      // on the way out the picture repeats itself past the edges
      wall(x, t, (t < 1.32 ? 1 + .035 * seg(t, .3, 1.25) : t < 2.29 ? 1 + .02 * Math.sin((t - 1.28) * 2) : 1 + .012 * Math.sin((t - 2.3) * 3)) * exit);
      if (t >= 1.3) { const R = x.createRadialGradient(780, 420, 80, 780, 420, 620); R.addColorStop(0, `rgba(190,10,5,${clamp(.05 + .12 * glow) * (t < 2.3 ? 1 : .3)})`); R.addColorStop(1, 'rgba(190,10,5,0)'); x.fillStyle = R; x.fillRect(0, 0, 1600, 900); }
      // the sentence
      if (t < 1.9) {
        x.save(); const from = t < 1.32 ? -100 : t < 1.52 ? 645 : 958; x.beginPath(); x.rect(from, 0, 1700, 900); x.clip();
        const L = curve(t, LX), s = curve(t, LS); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = '700 66px Sans, sans-serif';
        for (const [word, at, a, b] of WORDS) {
          const e = t - at; if (e < -.001) continue; const pop = e < .025 ? 1.3 : e < .058 ? 1.12 : e < .09 ? 1.03 : 1, w = x.measureText(word).width;
          x.save(); x.translate(L + ((a + b) / 2 - 333) * s, 451 + (e < .03 ? 4 : 0)); x.scale(s * pop * (b - a + 3) / w, s * pop); x.shadowColor = 'rgba(255,235,235,.85)'; x.shadowBlur = 20; x.fillStyle = '#f6f4f4'; x.fillText(word, -w / 2, 23); x.shadowBlur = 7; x.fillText(word, -w / 2, 23); x.restore();
        }
        x.restore();
      }
      // the logo
      const [sx, sy, cx, by, rot] = G.map(k => curve(Math.min(t, 3.067), k));
      x.save(); x.translate(800, 450); x.scale(exit, exit); x.translate(-800, -450);
      const group = () => { x.translate(cx, by); x.rotate(rot); x.scale(sx, sy); x.translate(-800.5, -551); };
      if (t >= 2.3) { x.save(); group(); x.fillStyle = '#220103'; poly(x, [378, 203, 1108, 203, 1135, 458, 1284, 460, 1306, 590, 296, 590]); x.fill(); x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 45; x.fillStyle = 'rgba(10,0,0,.55)'; x.fillRect(285, 715, 1030, 60); x.restore(); }
      [X1, X2, ELL].forEach((p, i) => {
        const [mx, keys] = FLY[i]; if (t < keys[0] - .001) return; const end = keys[keys.length - 2];
        x.save();
        if (t < end) {
          const rx = cx + (mx - 800.5) * sx, ry = by + (386 - 551) * sy, K = []; for (let q = 0; q < keys.length; q += 5) { if (keys[q + 1] === null) K.push([keys[q], rx, ry, 1, 0]); else K.push(keys.slice(q, q + 5)); }
          const [X, Y, k, a] = [1, 2, 3, 4].map(c => curve(t, K.flatMap(v => [v[0], v[c]]))); x.translate(X, Y); x.rotate(a); x.scale(k, k); x.translate(-rx, -ry);
        }
        group(); letter(x, p, t < 2.29 ? Math.max(0, 16 * (glow - .4)) : curve(t, [2.29, 44, 2.333, 22, 2.4, 12, 2.6, -6, 3, -14])); x.restore();
      });
      if (t >= 2.22) {
        const k = curve(t, [2.233, 1.75, 2.267, 1.13, 2.3, .965, 2.37, 1.01, 2.45, 1]), Y = curve(t, [2.233, 930, 2.267, 705, 2.3, 636, 2.37, 632]), own = seg(t, 2.3, 2.37);
        x.save(); if (own < 1) { const gy = by + (645 - 551) * sy, ky = mix(Y || gy, gy, own); x.translate(mix(800, cx, own), ky); x.scale(k, k * (t < 2.25 ? .8 : 1)); x.translate(-mix(800, cx, own), -gy); }
        group(); const f = Math.exp(-Math.max(0, t - 2.33) * 8) * (t > 2.27 ? 1 : .3); x.shadowColor = `rgba(255,90,80,${f})`; x.shadowBlur = 60 * f; x.fillStyle = '#220103'; x.fillRect(285, 590, 1030, 110); x.shadowBlur = 0; sign(x, pic);
        if (f > .02) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = .4 * f; x.fillStyle = '#ff6a5a'; x.fillRect(268, 583, 1064, 125); }
        x.restore();
      }
      x.restore();
      // ring of the red flash
      const e = t - 2.29; if (e > 0 && e < .12) { x.strokeStyle = `rgba(255,44,26,${.5 * (1 - e / .14)})`; x.lineWidth = 64; x.shadowColor = 'rgba(255,40,20,.8)'; x.shadowBlur = 30; x.beginPath(); x.arc(806, 554, 420 + e * 8200, 0, Math.PI * 2); x.stroke(); x.shadowBlur = 0; }
      if (t > 3.12) { const k = seg(t, 3.12, 3.17); for (const [a, b] of [[0, 240], [1360, 1600]]) { x.fillStyle = `rgba(20,0,0,${.55 * k})`; x.fillRect(a, 0, b - a, 900); } }
      // darker corners
      const v = x.createRadialGradient(800, 450, 430, 800, 450, 1000); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.35)'); x.fillStyle = v; x.fillRect(0, 0, 1600, 900);
    }, { w: 1600 });
    return () => Object.assign(st.post, { bloom: 0, vig: 0, tone: 0, grain: 0, sat: 1 });
  }
};
