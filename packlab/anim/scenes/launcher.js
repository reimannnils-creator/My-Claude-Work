// Template e: endless zoom into a launcher window, the counter runs up, everything fades out in the zoom.
// Drawn flat on one sheet; all numbers are pixels of a 960 x 540 picture at the time of the template (o = t + .03).
import { canvas, draw, img, text, textWidth, glyph, sprite, rrect, curve, hash, mix, clamp, seg } from '../index.js';

const B = k => 'blocks/' + k;
const PICS = ['cherry_leaves_opaque', 'sand', 'hardened_clay_stained_orange', 'hardened_clay_stained_yellow', 'planks_big_oak', 'planks_oak', 'bookshelf', 'water_still_grey', 'wool_colored_blue', 'wool_colored_green', 'wool_colored_red', 'wool_colored_white', 'wool_colored_orange', 'glowstone'];

/** Small isometric picture built from the game's blocks: the two views at the sides. */
function picture(right) {
  return draw(320, 440, x => {
    const g = x.createLinearGradient(0, 0, 0, 150); g.addColorStop(0, '#6a43c4'); g.addColorStop(1, '#c983c0'); x.fillStyle = g; x.fillRect(0, 0, 320, 440); x.fillStyle = right ? '#1a2a9a' : '#3a1420'; x.beginPath(); for (const p of right ? [[0, 150], [320, 250], [320, 440], [0, 440]] : [[0, 235], [320, 130], [320, 440], [0, 440]]) x.lineTo(...p); x.fill();
    const S = 19, face = (k, m, shade, tint) => { x.save(); x.setTransform(...m); const c = img(B(k)); x.drawImage(c, 0, 0, 16, 16, 0, 0, 1.04, 1.04); if (tint) { x.globalCompositeOperation = 'multiply'; x.fillStyle = tint; x.fillRect(0, 0, 1.04, 1.04); } x.globalCompositeOperation = 'source-over'; x.fillStyle = `rgba(20,0,30,${shade})`; x.fillRect(0, 0, 1.04, 1.04); x.restore(); };
    const cube = (X, Y, k, tint, dark = 0) => { face(k, [S, S / 2, -S, S / 2, X, Y], dark, tint); face(k, [S, S / 2, 0, S, X - S, Y + S / 2], .28 + dark, tint); face(k, [S, -S / 2, 0, S, X, Y + S], .48 + dark, tint); };
    /** Flat patch of blocks around a screen point; h(i, j) stacks them. */
    const patch = (X, Y, n, m, k, { tint, h = () => 0, dark = 0 } = {}) => { for (let s = 0; s < n + m - 1; s++) for (let i = 0; i < n; i++) { const j = s - i; if (j < 0 || j >= m) continue; for (let z = -1; z <= h(i, j); z++) cube(X + (i - j) * S, Y + (i + j) * S / 2 - z * S, typeof k === 'function' ? k(i, j, z) : k, tint, dark); } };
    const tree = (X, Y) => patch(X, Y, 4, 4, 'cherry_leaves_opaque', { h: (i, j) => (i % 3 && j % 3 ? 1 : 0) - (hash(i, j, X) < .25) });
    if (!right) {
      patch(60, 215, 9, 7, 'wool_colored_blue', { dark: .15 });
      patch(170, 90, 8, 7, (i, j, z) => z % 2 ? 'hardened_clay_stained_yellow' : 'sand', { h: (i, j) => Math.max(0, 4 - i - (j >> 1)) + (hash(i, j, 3) < .2), tint: '#ffb860' });
      tree(120, 40); tree(250, 20); patch(235, 150, 2, 2, 'wool_colored_green', { h: () => 1 });
      patch(150, 245, 6, 9, (i, j) => j % 3 === 1 ? 'bookshelf' : 'planks_big_oak', { h: (i, j) => j % 3 === 1 ? 1 : 0, dark: .2 });
      for (const [a, b] of [[150, 410], [120, 395], [250, 300]]) cube(a, b, 'glowstone');
    } else {
      patch(175, 215, 10, 10, 'water_still_grey', { tint: '#2746d8' });
      x.strokeStyle = 'rgba(95,200,255,.75)'; x.lineWidth = 5; for (let i = -3; i < 7; i++) { x.beginPath(); x.moveTo(i * 60, 200); x.lineTo(i * 60 + 130, 440); x.moveTo(0, 200 + i * 56); x.lineTo(320, 150 + i * 56); x.stroke(); }
      patch(150, 60, 8, 7, (i, j, z) => z < 1 ? 'hardened_clay_stained_yellow' : 'sand', { h: (i, j) => Math.max(0, 4 - ((i + j) >> 1)), tint: '#ffbd55' });
      tree(285, 55); tree(20, 35); patch(100, 130, 3, 1, 'planks_oak', { h: () => 1 });
      cube(150, 318, 'wool_colored_orange'); cube(150, 299, 'wool_colored_white'); cube(150, 280, 'wool_colored_orange');
      patch(90, 375, 6, 6, (i, j) => hash(i, j, 9) < .4 ? 'wool_colored_green' : 'wool_colored_red', { dark: .1 });
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
  });
}

// Chunky title letters on a grid 7 units high: [width, ...rects]. Other characters fall back to the game font.
const L = {
  M: [9.4, [0, 0, 3, 7], [6.4, 0, 3, 7], [3, .9, 3.4, 2.7]], I: [3.4, [0, 0, 3.4, 7]], N: [7.4, [0, 0, 2.8, 7], [4.6, 0, 2.8, 7], [2.8, 1, 1, 2.8], [3.6, 2.2, 1.1, 2.8]],
  E: [6.2, [0, 0, 2.8, 7], [2.7, 0, 3.5, 1.9], [2.7, 2.7, 2.9, 1.6], [2.7, 5.1, 3.5, 1.9]], C: [6.4, [0, 0, 2.8, 7], [2.7, 0, 3.7, 2.1], [2.7, 4.9, 3.7, 2.1]],
  R: [7, [0, 0, 2.8, 7], [2.7, 0, 4.3, 1.8], [4.4, 1.7, 2.6, 2], [2.7, 3.5, 3, 1.6], [4.4, 5, 2.6, 2]], A: [7.4, [0, 0, 2.6, 7], [4.8, 0, 2.6, 7], [2.5, 0, 2.4, 5]],
  F: [6, [0, 0, 2.8, 7], [2.7, 0, 3.3, 2], [2.7, 2.9, 2.7, 1.8]], T: [6.8, [0, 0, 6.8, 2.2], [2, 2.1, 2.8, 4.9]]
};
const fallback = c => { const g = glyph(c), R = []; g[2].forEach((row, y) => { for (let b = 0; b < g[0]; b++) if (row >> (g[0] - 1 - b) & 1) R.push([b * 1.2, y + g[3], 1.7, 1.02]); }); return [g[0] * 1.2 + .5, ...R]; };
/** Stone letters with a lit face, a dark body below and a black rim, W x H = size of the face. */
function stone(word, W, H, depth, { gap = .35, chunky = true } = {}) {
  const G = [...word].map(c => (chunky && L[c]) || fallback(c)), units = G.reduce((n, g) => n + g[0] + gap, -gap), ux = W / units, uy = H / 7, P = 24, cw = W + 2 * P, ch = H + depth + 2 * P;
  const mask = canvas(cw, ch), m = mask.getContext('2d'); m.fillStyle = '#fff'; let X = 0; const faces = [];
  G.forEach((g, i) => { for (const [a, b, w, h] of g.slice(1)) m.fillRect(P + (X + a) * ux - .5, P + b * uy - .5, w * ux + 1, h * uy + 1); if (chunky && word[i] === 'A') faces.push(P + X * ux); X += g[0] + gap; });
  const paint = fill => { const c = canvas(cw, ch), x = c.getContext('2d'); x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'source-atop'; fill(x); return c; }, solid = col => paint(x => { x.fillStyle = col; x.fillRect(0, 0, cw, ch); });
  return draw(cw, ch, x => {
    const body = (c, ox = 0, oy = 0) => { for (let d = depth; d >= 0; d -= 2) { const k = 1 - .035 * d / depth; x.drawImage(c, cw / 2 * (1 - k) + ox, d + oy, cw * k, ch); } };
    const black = solid('#0c0a0b'); for (let a = 0; a < 12; a++) body(black, Math.cos(a / 12 * 6.283) * 8, Math.sin(a / 12 * 6.283) * 8);
    body(solid('#4b4546'));
    const face = paint(k => { const g = k.createLinearGradient(0, P, 0, P + H); g.addColorStop(0, '#d9d5d5'); g.addColorStop(.55, '#bab5b4'); g.addColorStop(1, '#8d8687'); k.fillStyle = g; k.fillRect(0, 0, cw, ch); for (let j = 0; j < ch; j += 9) for (let i = 0; i < cw; i += 9) { const v = hash(i, j, 5); k.fillStyle = v < .5 ? `rgba(0,0,0,${v * .16})` : `rgba(255,255,255,${(v - .5) * .2})`; k.fillRect(i, j, 9, 9); } });
    x.drawImage(face, 0, 0);
    const edge = canvas(cw, ch), e = edge.getContext('2d'); e.drawImage(solid('#fbf8f8'), 0, 0); e.globalCompositeOperation = 'destination-out'; e.drawImage(mask, 0, H * .06); x.drawImage(edge, 0, 0);
    for (const a of faces) { x.fillStyle = '#2b2627'; for (const [i, j, w, h] of [[1.9, 1.1, 1.3, 1.2], [4.2, 1.1, 1.3, 1.2], [3.1, 2.3, 1.2, 1.5], [2.5, 3, .7, 1.6], [4.2, 3, .7, 1.6]]) x.fillRect(a + i * ux, P + j * uy, w * ux + .5, h * uy + .5); }
  });
}
/** Picture laid into a symmetric or slanted quad, row by row: at(f) -> [left, width]. */
const quad = (x, c, y, h, at, n = 90) => { for (let i = 0; i < n; i++) { const [X, w] = at((i + .5) / n); x.drawImage(c, 0, c.height * i / n, c.width, c.height / n, X, y + h * i / n, w, h / n + .6); } };

export default {
  title: 'Launcher', group: 'Nachgemacht: Clips', w: 1920, h: 1080, fps: 30, dur: 5.04, gap: .6, samples: 8, clear: true, text: { a: 'MINECRAFT', b: 'MODDED LAUNCHER', mod: 'Better Than Wolves', ver: 'Minecraft 1.5.2', play: 'PLAY' }, img: ['items/diamond_pickaxe', ...PICS.map(B)], geo: [], sans: [300, 500],
  sound: [{ t: 0, syn: 'whoosh', dur: .6, vol: .7 }, { t: .1, syn: 'hit', vol: .4 }, ...Array.from({ length: 22 }, (_, i) => ({ t: .12 + 1.25 * (i / 22) ** 1.5, syn: 'tick', vol: .22 * (1 - i / 34), pitch: 1 + i * .03 })), { t: 1.38, id: 'note.pling', vol: .35, pitch: 1.5 }, { t: .5, id: 'random.pop', vol: .5 }, { t: 4.6, syn: 'whoosh', dur: .44, vol: .6, to: 2600 }],
  async make({ stage: st }) {
    const T = this.text, pics = [picture(false), picture(true)], word = stone(T.a, 1100, 97, 30), under = stone(T.b, 928, 40, 12, { gap: 1.1, chunky: false }), cc = canvas(1600, 340);
    const sil = draw(16, 16, x => { x.drawImage(img('items/diamond_pickaxe'), 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#111'; x.fillRect(0, 0, 16, 16); });

    const card = (o, W, H, s, q) => { // the card itself, in its own units (content stays, the frame opens)
      const x = cc.getContext('2d'), w = W / s, h = H / s; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 1600, 340); x.setTransform(2, 0, 0, 2, 800, 170);
      const r = Math.min(20, w / 2), outline = () => rrect(x, -w / 2 + 1.5, -h / 2 + 1.5, Math.max(1, w - 3), h - 3, r);
      x.save(); outline(); x.fillStyle = '#0e0e0f'; x.fill(); x.clip(); x.textBaseline = 'middle';
      const say = (str, X, Y, px, wide, col, weight = 300) => { x.font = `${weight} ${px}px Sans, sans-serif`; x.fillStyle = col; x.strokeStyle = col; x.lineWidth = px * .012; const k = Math.min(1, wide / x.measureText(str).width); x.save(); x.translate(X, Y); x.scale(k, 1); x.fillText(str, 0, 0); x.strokeText(str, 0, 0); x.restore(); return k * x.measureText(str).width; };
      say(T.mod, -159, -31, 41, 366, '#ececee');
      const n = Math.round(456789 * curve(q, [.1, 0, .2, .06, .3, .254, .37, .435, .47, .597, .533, .686, .8, .887, 1.23, .985, 1.5, 1])), num = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      const box = (X, W2, edge, fill) => { x.lineWidth = 2; x.strokeStyle = edge; rrect(x, X, 2, W2, 36, 10); x.fillStyle = fill; x.fill(); x.stroke(); };
      box(-158, 157, '#2f9a2a', '#0d1d05'); say(num, -118, 21, 28, 108, '#4cd23f');
      x.strokeStyle = '#4cd23f'; x.lineWidth = 3; x.beginPath(); x.moveTo(-134, 9); x.lineTo(-134, 25); x.moveTo(-141, 19); x.lineTo(-134, 26); x.lineTo(-127, 19); x.moveTo(-145, 25); x.lineTo(-145, 31); x.lineTo(-123, 31); x.lineTo(-123, 25); x.stroke();
      x.fillStyle = '#3c3c40'; x.fillRect(19, 6, 2, 29); box(37, 215, '#8d8d92', '#0e0e0f'); say(T.ver, 47, 21, 27, 196, '#b9b9bf');
      const a = seg(o, .42, .75, 'outCubic'); if (a > 0) { x.save(); x.translate(-229, -2); x.rotate((1 - a) * -1.2); const glow = .8 + .2 * Math.sin(o * 4); x.shadowColor = `rgba(255,40,30,${glow})`; x.shadowBlur = 46; x.beginPath(); x.arc(0, 0, 50, 0, 7); x.fillStyle = '#e22a24'; x.fill(); x.fill(); x.shadowBlur = 0; x.beginPath(); x.arc(0, 0, 39, 0, 7); x.fillStyle = '#f4f2f2'; x.fill(); x.imageSmoothingEnabled = false; x.drawImage(sil, -33, -33, 66, 66); x.rotate(Math.PI / 4); x.fillStyle = '#e22a24'; x.fillRect(-41, -5.5, 82, 11); x.restore(); }
      x.restore(); outline(); x.lineWidth = 2.6; x.strokeStyle = '#e8e6e8'; x.stroke();
    };

    st.layer((x, t) => {
      const o = t + .03, q = Math.round(t * 30) / 30 + .03, at = a => curve(o, a); x.save(); x.scale(2, 2);
      // dark checkered wall
      const c = 13 * at([0, 1, .2, 1.05, 1.2, 1.08, 4.6, 1.14, 5.05, 1.28]); x.fillStyle = '#161619'; x.fillRect(0, 0, 960, 540); x.fillStyle = '#19181d'; for (let j = -24; j < 24; j++) for (let i = -40; i < 40; i++) if ((i + j) & 1) x.fillRect(480 + i * c, 270 + j * c, c + .4, c + .4);
      // side pictures: black frame and picture, leaning outwards more and more
      const PT = at([.067, 143, .1, 141, .133, 123, .167, 122, .2, 116, .3, 108, .37, 104, .47, 99, .8, 95, 1.23, 90, 1.63, 86, 2.53, 83, 3.53, 80, 4.63, 76, 4.9, 68, 5.03, 62]), PB = 552 - PT;
      const Pt = at([.067, 310, .1, 310, .133, 357, .167, 363, .2, 376, .267, 386, .37, 399, .47, 406, .8, 413, 1.23, 426, 1.63, 436, 2.53, 449, 3.53, 456, 4.63, 466, 4.9, 489, 5.03, 505]);
      const slope = at([.067, .01, .133, .045, .2, .068, .3, .085, .47, .105, .8, .13, 1.23, .16, 1.63, .185, 2.53, .2, 5.03, .2]), rim = at([.067, 18, .133, 26, .37, 31, 1.23, 34, 2.53, 38, 5.03, 42]);
      [-1, 1].forEach((s, i) => {
        const h = PB - PT, dx = f => Pt + slope * h * f, n = 13, poly = (grow, col) => { const y0 = PT - grow, y1 = PB + grow, d0 = Pt - grow - slope * grow, d1 = dx(1) - grow + slope * grow, X = d => 480 + s * d; x.fillStyle = col; x.beginPath(); for (const [d, y] of [[d0 + n, y0], [520, y0], [520, y1], [d1 + n, y1], [d1 + n, y1 - n], [d1 - slope * n, y1 - n], [d0 + slope * n, y0 + n], [d0 + n, y0 + n]]) x.lineTo(X(d), y); x.fill(); };
        poly(rim, '#070708'); x.save(); poly(0, '#000'); x.clip(); x.imageSmoothingEnabled = true; quad(x, pics[i], PT, h, f => [s < 0 ? 480 - dx(f) - 250 : 480 + dx(f), 250], 60); x.fillStyle = 'rgba(10,0,20,.08)'; x.fillRect(0, 0, 960, 540); x.restore();
      });
      // title
      const W = at([.067, 376, .1, 377, .133, 433, .167, 440, .2, 456, .267, 467, .3, 476, .37, 485, .53, 493, .8, 496, 1.23, 511, 1.63, 523, 2.53, 535, 3.53, 544, 4.63, 550, 4.9, 582, 5.03, 600]);
      const Sy = at([.067, 127, .1, 126, .133, 110, .167, 106, .2, 100, .267, 97, .3, 91, .37, 87, .47, 82, .53, 80, .8, 80, 1.23, 73, 1.63, 68, 2.53, 66, 3.53, 62, 4.63, 58, 4.77, 55, 4.83, 50, 4.93, 43, 5.03, 37]);
      x.imageSmoothingEnabled = true; const k1 = W / 1100; x.drawImage(word, 480 - word.width * k1 / 2, Sy - .139 * W - 24 * k1, word.width * k1, word.height * k1);
      const k2 = .84 * W / 928; x.drawImage(under, 480 - under.width * k2 / 2, Sy - 20 * k2 - 24 * k2, under.width * k2, under.height * k2);
      // the card opens from a line
      const CW = at([.08, 0, .1, 5, .133, 13, .167, 19, .2, 44, .233, 55, .267, 93, .3, 169, .37, 269, .47, 360, .53, 410, .8, 522, .95, 555, 1.23, 586, 1.63, 605, 2.53, 625, 3.53, 633, 4.63, 645, 4.77, 657, 4.83, 668, 4.93, 695, 5.03, 722]);
      const CH = at([.1, 118, .133, 122, .2, 130, .3, 133, .47, 137, .8, 133, 1.23, 136, 1.63, 138, 2.53, 142, 3.53, 145, 4.63, 148, 4.9, 157, 5.03, 164]);
      const s = at([.1, .88, .2, .9, .47, .93, .8, .937, 1.23, .975, 1.63, 1, 2.53, 1.03, 3.53, 1.044, 4.63, 1.063, 4.9, 1.135, 5.03, 1.17]), Ty = at([.1, 246, .2, 245, .3, 240, .37, 236, .47, 231, .8, 223, 1.23, 218, 1.63, 216, 2.53, 217, 3.53, 216, 4.63, 213, 4.9, 210, 5.03, 206]);
      const tr = at([.2, 0, .8, .015, 1.23, .043, 5.03, .044]);
      if (CW > 3) { card(o, CW, CH, s, q); const cy = Ty + 32 * s, full = 800 * s; quad(x, cc, cy - 85 * s, 170 * s, f => { const g = 1 + tr * clamp(((f - .5) * 170 * s) / CH, -.5, .5); return [480 - full * g / 2, full * g]; }, 120); }
      // PLAY turns from grey to orange
      const Y = at([.067, 420, .1, 421, .133, 445, .167, 447, .2, 455, .267, 458, .53, 453, .8, 445, 1.23, 449, 1.63, 451, 2.53, 460, 3.53, 463, 4.63, 463, 4.77, 468, 4.83, 473, 4.93, 477, 5.03, 481]);
      const BW = at([.067, 306, .1, 306, .133, 364, .2, 392, .267, 408, .37, 432, .47, 446, .8, 465, 1.23, 496, 1.63, 505, 2.53, 519, 3.53, 530, 4.63, 541, 4.93, 587, 5.03, 606]);
      const Tc = at([.067, 451, .1, 450, .133, 485, .167, 486, .2, 493, .267, 500, .53, 498, .8, 492, 1.23, 495, 1.63, 500, 2.53, 510, 3.53, 513, 4.63, 515, 4.77, 519, 4.93, 528, 5.03, 532]);
      const tone = K => { const c = [0, 1, 2].map(i => Math.round(curve(o, K.flatMap(([a, v]) => [a, v[i]])))); return `rgb(${c})`; };
      const main = tone([[.067, [70, 70, 72]], [.133, [120, 112, 101]], [.2, [141, 127, 109]], [.3, [164, 137, 107]], [.47, [174, 140, 94]], [.8, [203, 143, 65]], [1.23, [243, 150, 40]], [1.6, [254, 153, 28]]]);
      const lip = tone([[.067, [96, 96, 98]], [.133, [176, 170, 162]], [.47, [214, 192, 130]], [.8, [230, 200, 110]], [1.6, [255, 232, 118]]]);
      const side = tone([[.067, [58, 58, 60]], [.133, [110, 102, 92]], [.47, [160, 122, 82]], [.8, [190, 120, 55]], [1.6, [244, 116, 24]]]);
      const H = (Tc - Y) * 2, k = BW / 505, shape = (g, col) => { x.fillStyle = col; const w = BW / 2 - 9 * k + g, b = BW / 2 + g, d = 11 * k; x.beginPath(); for (const [a, c] of [[-w, -g], [w, -g], [w, d - g], [b - 3 * k, d - g], [b + 3 * k, H + g], [-b - 3 * k, H + g], [-b + 3 * k, d - g], [-w, d - g]]) x.lineTo(480 + a, Y + c); x.fill(); };
      shape(6 * k, '#0b0908'); shape(0, side); x.fillStyle = main; x.fillRect(480 - BW / 2 + 12 * k, Y, BW - 24 * k, H); x.fillStyle = lip; x.fillRect(480 - BW / 2 + 9 * k, Y, BW - 18 * k, 8 * k);
      const px = Math.min(6.6 * k, BW * .8 / textWidth(T.play)); text(x, T.play, 480, Tc - 3.5 * px, px, { color: tone([[.067, [44, 44, 44]], [.133, [70, 55, 52]], [.47, [88, 46, 38]], [1.6, [124, 14, 6]]]), align: 'center' });
      x.restore();
    });
    return t => {
      const o = t + .03; Object.assign(st.post, { bloom: 0, tone: 0, sat: 1, vig: 0, grain: 0, zoom: curve(o, [0, .03, .1, .02, .133, 0]), opacity: curve(o, [.03, 0, .067, .42, .1, .5, .133, 1, 4.57, 1, 4.64, .92, 4.71, .84, 4.77, .72, 4.84, .52, 4.87, .42, 4.94, .16, 5.01, 0]) });
    };
  }
};
