// Template f: a server entry on a pulsing pixel wall gets clicked, loads and opens up.
// Drawn flat; all numbers are pixels of a 1600 x 900 picture, times are those of the template (o = t + 1.97).
import { text, textWidth, curve, seg, mix, clamp, hash, draw, canvas } from '../index.js';

/** Pixel cross with a light upper left; (X, Y) middle, r arm length, u size of one pixel. */
function cross(x, X, Y, r, u) {
  const n = Math.ceil(r);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const d = Math.abs(i) + Math.abs(j); if (d > r + .35) continue; const w = clamp((r - d) / 2.4) * clamp(.8 - (i + j) / (1.4 * r + 1));
    x.fillStyle = `rgb(255,${Math.round(mix(58, 235, w))},253)`; x.fillRect(X + (i - .5) * u, Y + (j - .5) * u, u + .7, u + .7);
  }
}
const SIZES = (() => {
  const t = [2.1, 2.3, 2.47, 2.77, 3.02, 3.42, 3.72, 4.0, 4.22, 4.45, 4.62, 4.72, 4.9, 5.14];
  const v = [[30, 24, 16, 14, 12, 8, 0, 0, 0, 0, 0, 10, 22, 26], [55, 47, 47, 46, 30, 25, 16, 13, 11, 0, 8, 20, 36, 46], [70, 59, 49, 45, 35, 30, 31, 15, 16, 12, 18, 36, 60, 75], [110, 99, 98, 90, 70, 68, 49, 42, 30, 15, 33, 45, 90, 110], [128, 112, 108, 102, 82, 76, 58, 50, 40, 35, 32, 45, 100, 125]];
  return v.map(row => row.flatMap((n, i) => [t[i], n]));
})();
/** Dark wall with rows of small crosses that grow towards the rim. */
function wall(x, o) {
  x.save(); x.translate(800, 450); x.scale(1, .62); const g = x.createRadialGradient(0, 0, 200, 0, 0, 1000); g.addColorStop(0, '#020006'); g.addColorStop(.6, '#0a010f'); g.addColorStop(1, '#2a0430'); x.fillStyle = g; x.fillRect(-800, -726, 1600, 1452); x.restore();
  const z = curve(o, [2.04, 1.17, 2.1, 1.11, 2.17, 1.08, 2.3, 1.05, 2.5, 1.01, 2.8, .99, 4.03, 1, 4.57, 1.07, 4.9, 1.12, 5.14, 1.16]);
  // cross size at five distances from the middle (.3 .5 .7 .9 1.1): they shrink while the card is busy
  const S = SIZES.map(k => curve(o, k));
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 4; i++) {
    const X = 795 + (i + (j % 2 ? 0 : .5)) * 248 * z, Y = 447 + j * 123 * z, d = Math.hypot((X - 800) / 800, (Y - 450) / 750), h = hash(i + 9, j + 9, 2);
    const at = [.35, .48, .62, .81, 1], k = d < .48 ? 0 : d < .62 ? 1 : d < .81 ? 2 : 3, u = Math.min(1.3, (d - at[k]) / (at[k + 1] - at[k]));
    const R = (d < .35 ? S[0] * Math.max(0, d / .35 * 1.3 - .3) : mix(S[k], S[k + 1], u)) * (1 + .05 * Math.sin(o * 3 + h * 6));
    if (R >= 38) { const G = x.createRadialGradient(X, Y, 0, X, Y, R); G.addColorStop(0, 'rgba(255,40,245,.3)'); G.addColorStop(1, 'rgba(255,40,245,0)'); x.fillStyle = G; x.fillRect(X - R, Y - R, R * 2, R * 2); const r = R > 72 ? 3 : 2; cross(x, X, Y, r + .4, R / (2 * r + 1)); }
    else if (R > 4) { // small ones: turning pixel chips
      const p = Math.sin(o * 4 + h * 6.3), w = R * (.85 + .25 * p), v = R * (.65 - .3 * p), sx = X < 800 ? 1 : -1; x.fillStyle = '#e82fe4';
      x.fillRect(X - w / 2, Y - v / 2, w, v); if (R > 15) x.fillRect(X + sx * w * .08 - w * .2, Y - v * .85, w * .4, v * 1.7);
    }
  }
}
/** Game font stretched to a given width and cap height; y = middle. */
function word(x, s, X, Y, w, h, color, { shadow, glow, align = .5 } = {}) {
  const n = textWidth(s), sy = h / 7, sx = Math.min(w / n, sy * 1.45);
  x.save(); x.translate(X - n * sx * align, Y - h / 2); x.scale(sx, sy); if (glow) { x.shadowColor = glow; x.shadowBlur = 14; } if (shadow) text(x, s, .8, .8, 1, { color: shadow }); text(x, s, 0, 0, 1, { color }); x.restore();
}
const icon = () => draw(26, 26, x => {
  const g = x.createRadialGradient(13, 10, 2, 13, 13, 18); g.addColorStop(0, '#8a1c8e'); g.addColorStop(.6, '#3d1460'); g.addColorStop(1, '#17304e'); x.fillStyle = g; x.fillRect(0, 0, 26, 26);
  const put = (col, list) => { x.fillStyle = col; for (const [a, b, w = 1, h = 1] of list) x.fillRect(a, b, w, h); };
  put('#f02be0', [[6, 6, 5, 3], [13, 6, 5, 3], [5, 8, 8, 4], [12, 8, 4, 3], [7, 12, 6, 3], [9, 15, 3, 2]]); put('#36e6ff', [[17, 8, 3, 7], [14, 11, 3, 8], [11, 14, 3, 7], [14, 9, 2, 2]]); put('#b9fbff', [[18, 9, 1, 4], [15, 12, 1, 3]]);
  put('#ffd24a', [[17, 17, 1, 5], [15, 19, 5, 1], [4, 6, 1, 3], [3, 7, 3, 1]]); put('#fff6d8', [[17, 19], [4, 7]]); put('#8d7a8c', [[7, 18, 1, 3], [6, 19, 3, 1], [19, 3, 1, 3], [18, 4, 3, 1]]);
});
/** Circle of big pixels: in(i, j) true inside the hole or disc; f(x, y) paints one pixel block. */
const circle = (o, f) => {
  const S = 20;
  if (o < 2.62) { // rises from below: top edge T, radius R
    const T = curve(o, [1.97, 900, 2.0, 660, 2.04, 475, 2.1, 255, 2.17, 115, 2.23, 22, 2.3, -55, 2.4, -120, 2.55, -260]), R = curve(o, [1.97, 420, 2.04, 700, 2.1, 895, 2.17, 985, 2.23, 1045, 2.4, 1200, 2.55, 1400]);
    for (let j = 0; j < 45; j++) for (let i = 0; i < 80; i++) f(i * S, j * S, Math.hypot(i * S + 10 - 800, j * S + 10 - T - R) - R);
  } else if (o > 4.715) { // opens from the middle
    const R = curve(o, [4.715, 0, 4.75, 80, 4.78, 130, 4.805, 300, 4.84, 500, 4.9, 640, 4.97, 725, 5.07, 865, 5.14, 940, 5.17, 1000]);
    for (let j = 0; j < 45; j++) for (let i = 0; i < 80; i++) f(i * S, j * S, R - Math.hypot(i * S + 10 - 800, j * S + 10 - 450));
  }
};
export default {
  title: 'Server beitreten', group: 'Nachgemacht: Clips', w: 1920, h: 1080, fps: 30, dur: 3.2, gap: .8, samples: 12, clear: true, shutter: .7, text: { top: 'PLAY EVENTS', name: 'Server Name', sub: 'PLAY.SERVER.NET', left: 'LEFT BUTTON', right: 'RIGHT BUTTON', load: 'JOINING EVENT' }, img: [], geo: [],
  sound: [{ t: 0, syn: 'whoosh', dur: .45, vol: .7, from: 250, to: 1800 }, { t: .58, syn: 'whoosh', dur: .35, vol: .4 }, ...Array.from({ length: 9 }, (_, i) => ({ t: .8 + i * .03, syn: 'tick', vol: .22, pitch: 1 + i * .03 })), { t: 1.51, id: 'random.click', vol: 1 }, { t: 1.7, syn: 'hit', vol: .5 }, { t: 1.7, id: 'random.pop', vol: .7, pitch: .8 }, ...Array.from({ length: 10 }, (_, i) => ({ t: 1.93 + i * .025, syn: 'tick', vol: .2, pitch: 1.4 })), { t: 2.1, syn: 'rise', dur: .7, vol: .5 }, { t: 2.8, id: 'random.levelup', vol: .6, pitch: 1.3 }, { t: 2.8, syn: 'whoosh', dur: .4, vol: .8 }],
  async make({ stage: st }) {
    const T = this.text, ic = icon(), card = canvas(880, 270);

    const paintCard = o => {
      const x = card.getContext('2d'), green = seg(o, 3.5, 3.56, 'linear'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 880, 270); x.translate(440, 135);
      x.save(); x.shadowColor = green > .5 ? 'rgba(60,255,80,.45)' : 'rgba(255,255,255,.16)'; x.shadowBlur = 22; x.fillStyle = green > .5 ? '#0e2312' : '#1f1d24'; x.fillRect(-400, -100, 800, 200); x.restore();
      x.strokeStyle = green > .5 ? '#55ea55' : '#f2f2f2'; x.lineWidth = 6; x.strokeRect(-399, -99, 798, 198);
      // light running round the frame
      const r = seg(o, 4.0, 4.72, 'inOutSine'); if (r > 0 && r < 1) { x.save(); x.strokeStyle = '#ffffff'; x.setLineDash([230, 1766]); x.lineDashOffset = -r * 1996 + 100; x.strokeRect(-399, -99, 798, 198); x.restore(); }
      // icon in a rainbow frame
      const R = x.createLinearGradient(-372, -68, -238, 66); ['#39d8ff', '#36f0f0', '#7ad8ff', '#ffcf4a'].forEach((c, i) => R.addColorStop(i / 3, c)); x.fillStyle = R; x.fillRect(-367, -68, 126, 136); x.fillRect(-372, -63, 136, 126); x.imageSmoothingEnabled = false; x.drawImage(ic, -364, -60, 120, 120);
      // name letter by letter, the line below slides out of the icon
      let X = -205; const s = Math.min(337 / textWidth(T.name), 5.4); [...T.name].forEach((c, i) => { const h = hash(i, 3), a = seg(o, 2.76 + h * .17, 2.9 + h * .17, 'outBack'), w = textWidth(c) * s; if (a > 0) { x.save(); x.translate(X + w / 2, -22); x.scale(a * s, a * s); text(x, c, -textWidth(c) / 2 + .9, -2.6, 1, { color: '#6e0c66' }); text(x, c, -textWidth(c) / 2, -3.5, 1, { color: '#f55ced' }); x.restore(); } X += w + s; });
      const u = seg(o, 2.62, 3.02, 'outCubic'); x.save(); x.beginPath(); x.rect(-236, 10, 600, 60); x.clip(); x.globalAlpha = u; word(x, T.sub, -221 - 180 * (1 - u), 42, 300, 28, '#b4aeb6', { shadow: '#3a3a3a', align: 0 }); x.restore();
    };

    st.layer((x, t) => {
      const o = t + 1.97, q = Math.round(t * 30) / 30 + 1.97; x.save(); x.scale(1.2, 1.2); wall(x, o);
      // the card comes out from behind the head bar, gets clicked, pops and finally folds away
      const s = curve(o, [3.47, 1, 3.51, .88, 3.55, .70, 3.62, .69, 3.645, .95, 3.70, 1.467, 3.77, 1.386, 3.85, 1.204, 3.93, 1.118, 4.03, 1.237, 4.1, 1.235, 4.2, 1.196, 4.37, 1.2, 4.57, 1.287, 4.68, 1.29]);
      const sq = curve(o, [4.63, 1, 4.68, .9, 4.72, .76, 4.77, .5, 4.8, .2, 4.835, 0]), cy = curve(o, [2.52, 40, 2.6, 217, 2.7, 307, 2.8, 370, 2.9, 399, 3.03, 411, 3.93, 412, 4.57, 418]), top = cy - 101.5 * s;
      if (o > 2.5 && sq > .01) { paintCard(o); x.imageSmoothingEnabled = true; x.drawImage(card, 800 - 440 * s * sq, cy - 135 * s, 880 * s * sq, 270 * s); }
      if (o > 3.86 && o < 4.83) { let n = textWidth(T.load); const k = Math.min(424 / n, 6), ky = 4.9; let X = 800 - n * k / 2; [...T.load].forEach((c, i) => { const a = seg(o, 3.88 + i * .017, 3.97 + i * .017, 'outBack'), w = textWidth(c) * k; if (a > 0) { x.save(); x.translate(X + w / 2, top - 66); x.scale(k * a, ky * a); x.shadowColor = '#22d63a'; x.shadowBlur = 16; text(x, c, -textWidth(c) / 2, -3.5, 1, { color: '#63ee62' }); x.restore(); } X += w + k; }); }
      // progress bar and number
      const bw = curve(o, [4.0, 0, 4.03, 60, 4.1, 230, 4.2, 540, 4.37, 720, 4.57, 804]) , p = curve(q, [4.07, 0, 4.17, 2, 4.2, 4, 4.27, 9, 4.37, 18, 4.47, 22, 4.53, 25, 4.57, 30, 4.65, 54, 4.72, 86, 4.77, 94, 4.8, 100]);
      if (bw > 1 && o < 4.83 && sq > .1) {
        x.save(); x.translate(800, 0); x.scale(sq, 1); x.translate(-800, 0);
        x.fillStyle = 'rgba(30,70,40,.55)'; x.fillRect(281, 594, bw, 24); x.save(); x.shadowColor = '#3cff46'; x.shadowBlur = 18; x.fillStyle = '#4cf54c'; x.fillRect(281, 594, Math.min(bw, 804 * p / 100), 24); x.restore();
        const up = curve(o, [4.03, 56, 4.1, 20, 4.2, 0]), a = seg(o, 4.02, 4.14, 'linear'), b = seg(o, 4.18, 4.38, 'outCubic'); x.save(); x.globalAlpha = a; word(x, String(Math.round(p)), 1205, 612 + up, 90, 38, '#ffffff', { shadow: '#555', align: 1 }); x.globalAlpha = b; word(x, '%', 1210, 615 + 50 * (1 - b), 40, 30, '#ffffff', { shadow: '#555', align: 0 }); x.restore(); x.restore();
      }
      // head and foot bars
      const inH = curve(o, [2.23, -140, 2.3, -68, 2.4, -28, 2.5, -13, 2.6, -3, 2.7, 0, 4.1, 0, 4.17, -28, 4.2, -52, 4.27, -150]), inF = curve(o, [2.23, 180, 2.3, 85, 2.4, 30, 2.5, 12, 2.6, 2, 2.7, 0, 4.1, 0, 4.17, 24, 4.2, 52, 4.27, 180]);
      if (inH > -139) { x.fillStyle = 'rgba(8,6,10,.92)'; x.fillRect(0, inH - 2, 1600, 140); word(x, T.top, 800, 59 + inH, 322, 28, '#fbf06a', { glow: '#e8d030' }); }
      if (inF < 179) {
        x.fillStyle = 'rgba(8,6,10,.92)'; x.fillRect(0, 725 + inF, 1600, 180);
        const box = (X, w, y, h, on) => { x.fillStyle = on ? '#222124' : '#1b1a1d'; x.fillRect(X, y + inF, w, h); if (on) { x.strokeStyle = '#535256'; x.lineWidth = 5; x.strokeRect(X + 2.5, y + inF + 2.5, w - 5, h - 5); } };
        box(28, 108, 767, 108); box(268, 510, 766, 109); box(834, 516, 764, 113, true); box(1469, 109, 767, 108);
        word(x, T.left, 523, 821 + inF, 244, 24, '#807e84'); word(x, T.right, 1092, 821 + inF, 260, 24, '#ffffff'); word(x, '<', 80, 821 + inF, 30, 48, '#ffffff'); word(x, '>', 1524, 821 + inF, 30, 48, '#ffffff');
      }
      // mouse pointer
      const al = curve(o, [3.12, 0, 3.17, 1, 3.85, 1, 3.93, .35, 3.99, 0]); if (al > 0) {
        const K = [3.12, 1560, 880, 3.2, 1385, 648, 3.3, 990, 490, 3.4, 808, 444, 3.48, 785, 448, 3.55, 790, 458, 3.62, 765, 432, 3.7, 725, 440, 3.77, 685, 467, 3.85, 622, 512, 3.93, 330, 665, 4.0, 240, 720], at = c => curve(o, K.filter((_, i) => i % 3 !== (c === 1 ? 2 : 1)));
        const k = curve(o, [3.45, 1, 3.5, .75, 3.55, .55, 3.62, .75, 3.7, 1.1, 3.8, 1]); x.save(); x.globalAlpha = al; x.translate(at(1), at(2)); x.scale(k, k); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 10; x.fillStyle = '#ffffff'; x.beginPath(); for (const p of [[0, 0], [60, 24], [36, 33], [18, 57]]) x.lineTo(...p); x.closePath(); x.fill(); x.restore();
      }
      circle(o, (X, Y, d) => { if (d > -30 && d <= 14) { x.fillStyle = `rgba(2,0,5,${d > -10 ? .9 : .5})`; x.fillRect(X, Y, 20.5, 20.5); } });
      x.restore();
    });
    st.layer((x, t) => { x.save(); x.scale(1.2, 1.2); x.fillStyle = '#000'; circle(t + 1.97, (X, Y, d) => { if (d > 0) { x.globalAlpha = d < 20 ? .5 : 1; x.fillRect(X, Y, 20.5, 20.5); } }); x.restore(); }, { erase: true });
    return t => { Object.assign(st.post, { bloom: .22, thr: .6, vig: 0, tone: 0, grain: 0, sat: 1 }); if (t + 1.97 < 1.985) st.post.opacity = 0; };
  }
};
