// Helpers for the flat painted shots of the second long film: planes in perspective, tinted block textures, pixel words and the grey brick wall.
// All numbers are pixels of a 1600 x 900 picture.
import { text, hash, draw, img, clamp } from '../index.js';
import { glyph, textWidth } from '../make.js';

/** Map from the rectangle [x0, y0, x1, y1] onto a quad [TLx, TLy, TRx, TRy, BRx, BRy, BLx, BLy]; returns (X, Y) -> [x, y]. */
export function homography([x0, y0, x1, y1], q) {
  const src = [x0, y0, x1, y0, x1, y1, x0, y1], M = [];
  for (let i = 0; i < 4; i++) { const X = src[2 * i], Y = src[2 * i + 1], u = q[2 * i], v = q[2 * i + 1]; M.push([X, Y, 1, 0, 0, 0, -u * X, -u * Y, u], [0, 0, 0, X, Y, 1, -v * X, -v * Y, v]); }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 9; k++) M[r][k] -= f * M[c][k]; } }
  const h = M.map((r, i) => r[8] / r[i]);
  return (X, Y) => { const w = h[6] * X + h[7] * Y + 1; return [(h[0] * X + h[1] * Y + h[2]) / w, (h[3] * X + h[4] * Y + h[5]) / w]; };
}
/** Draws with the local frame of the map H at (X, Y): fn(ctx) works around (0, 0) in pixels of the source plane. */
export function at(x, H, X, Y, fn) { const [a, b] = H(X, Y), [c, d] = H(X + 1, Y), [e, f] = H(X, Y + 1); x.save(); x.transform(c - a, d - b, e - a, f - b, a, b); fn(x); x.restore(); }
export function quad(x, H, x0, y0, x1, y1, fill) { x.fillStyle = fill; x.beginPath(); [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...H(...p))); x.closePath(); x.fill(); }
export function path(x, H, pts) { x.beginPath(); for (let i = 0; i < pts.length; i += 2) x[i ? 'lineTo' : 'moveTo'](...H(pts[i], pts[i + 1])); x.closePath(); }
/** The rectangle filled with nu x nv copies of a picture. */
export function tiles(x, H, pic, x0, y0, x1, y1, nu, nv) {
  const w = (x1 - x0) / nu, h = (y1 - y0) / nv; x.imageSmoothingEnabled = false; if (pic.mean) quad(x, H, x0, y0, x1, y1, pic.mean); // no dark seams where the copies do not quite meet
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const X = x0 + i * w, Y = y0 + j * h, a = H(X, Y), b = H(X + w, Y), c = H(X, Y + h);
    x.save(); x.transform((b[0] - a[0]) / pic.width, (b[1] - a[1]) / pic.width, (c[0] - a[0]) / pic.height, (c[1] - a[1]) / pic.height, a[0], a[1]); x.drawImage(pic, 0, 0, pic.width + .12, pic.height + .12); x.restore();
  }
}
/** A block texture repainted around one colour; k = how strong the pattern stays. */
export function tinted(name, col, k = 1) {
  const s = img(name), w = s.width, src = draw(w, w, x => x.drawImage(s, 0, 0)).getContext('2d').getImageData(0, 0, w, w).data; let mean = 0; for (let i = 0; i < w * w; i++) mean += src[4 * i] + src[4 * i + 1] + src[4 * i + 2]; mean /= w * w;
  const out = draw(w, w, x => { const d = x.createImageData(w, w); for (let i = 0; i < w * w; i++) { const f = 1 + ((src[4 * i] + src[4 * i + 1] + src[4 * i + 2]) / mean - 1) * k; for (let c = 0; c < 3; c++) d.data[4 * i + c] = clamp(col[c] * f, 0, 255); d.data[4 * i + 3] = 255; } x.putImageData(d, 0, 0); }); out.mean = `rgb(${col.map(Math.round).join()})`; return out;
}
/** Width in font pixels with the spaces squeezed to `space` of their own width. */
export const pixWidth = (s, gap = 1, space = 1) => s.split(' ').reduce((n, w) => n + textWidth(w, gap), 0) + (s.split(' ').length - 1) * ((glyph(' ')[0] + gap) * space + gap);
/** Game font centred on (X, Y) with cap height h; edge = thick dark rim around it; thin > 0 takes that much (in font pixels) off every side of a stroke. */
export function pix(x, s, X, Y, h, color = '#ffffff', { edge = null, shadow = null, sx = 1, gap = 1, align = .5, thin = 0, space = 1 } = {}) {
  const u = h / 7, n = pixWidth(s, gap, space); x.save(); x.translate(X - n * u * sx * align, Y - h / 2); x.scale(u * sx, u);
  const put = (d, col) => {
    let p = 0; x.fillStyle = col;
    for (const c of s) {
      const g = glyph(c), on = (i, j) => i >= 0 && i < g[0] && g[2][j] >> (g[0] - 1 - i) & 1;
      if (!thin) text(x, c, p + d[0], d[1], 1, { color: col, gap });
      else g[2].forEach((row, j) => { for (let i = 0; i < g[0]; i++) if (on(i, j)) { const l = on(i - 1, j) ? -.03 : thin, r = on(i + 1, j) ? -.03 : thin, t = on(i, j - 1) ? -.03 : thin * .7, b = on(i, j + 1) ? -.03 : thin * .7; x.fillRect(p + d[0] + i + l, d[1] + j + g[3] + t, 1 - l - r, 1 - t - b); } });
      p += c === ' ' ? (g[0] + gap) * space : g[0] + gap;
    }
  };
  if (edge) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) put([a, b], edge);
  if (shadow) put([1, 1], shadow);
  put([0, 0], color); x.restore();
}
/** Dark grey brick wall of the inventory shots; H maps wall pixels to the picture, lit = how bright, crisp 0..1 = clearer joints. */
export function greywall(x, H, lit = 1, crisp = 0) {
  const col = v => `rgb(${clamp(v * lit, 0, 255) | 0},${clamp(v * lit, 0, 255) | 0},${clamp(v * lit, 0, 255) | 0})`;
  x.fillStyle = col(25 - 9 * crisp); x.fillRect(0, 0, 1600, 900);
  for (let j = -4; j < 12; j++) for (let i = -4; i < 11; i++) {
    const X = i * 248 + (j & 1 ? 124 : 0) - 70, Y = j * 124 - 47, v = hash(i + 20, j + 20, 7);
    quad(x, H, X + 5, Y + 6, X + 243, Y + 123, col(36 + v * 7)); quad(x, H, X + 5, Y + 6, X + 243, Y + 12, col(45 + v * 7 + 18 * crisp)); quad(x, H, X + 5, Y + 113, X + 243, Y + 123, col(32 + v * 6));
    for (let q = 0; q < 5; q++) { const a = X + 14 + hash(i, j, q) * 180, b = Y + 16 + hash(j, i, q + 9) * 66; quad(x, H, a, b, a + 38, b + 16, hash(q, i, j) > .5 ? 'rgba(255,255,255,.018)' : 'rgba(0,0,0,.07)'); }
  }
  const g = x.createRadialGradient(800, 420, 200, 800, 450, 1000); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${.5 - .22 * crisp})`); x.fillStyle = g; x.fillRect(0, 0, 1600, 900);
}
/** One feathered wing, our own drawing: feathers [tipX, tipY, width] fan out from the root (rx, ry); side -1 mirrors it about rx. Jagged, stepped edges. */
export function wing(x, rx, ry, feathers, { side = 1, k = 1, turn = 0, colors = null, notch = .12 } = {}) {
  x.save(); x.translate(rx, ry); x.scale(side * k, k); x.rotate(turn);
  feathers.forEach(([tx, ty, w, c = 0], i) => {
    const L = Math.hypot(tx, ty), ux = tx / L, uy = ty / L, p = (a, b) => [ux * L * a - uy * w * b, uy * L * a + ux * w * b];
    const pts = [p(0, .5), p(.3, .55), p(.52, .5 - notch), p(.56, .5), p(.76, .3), p(.78, .42 - notch), p(1, 0), p(.8, -.24), p(.74, -.2), p(.62, -.44), p(.4, -.4), p(.36, -.55), p(0, -.5)];
    x.fillStyle = colors ? colors[c][0] : '#fff'; x.beginPath(); pts.forEach((q, n) => x[n ? 'lineTo' : 'moveTo'](...q)); x.closePath(); x.fill();
    if (colors) { x.fillStyle = colors[c][1]; x.beginPath(); [p(.08, .12), p(.55, .2 - notch / 2), p(.93, 0), p(.55, -.12), p(.08, -.14)].forEach((q, n) => x[n ? 'lineTo' : 'moveTo'](...q)); x.closePath(); x.fill(); x.strokeStyle = colors[c][2]; x.lineWidth = Math.max(1.5, w * .09); x.beginPath(); x.moveTo(...p(.05, 0)); x.lineTo(...p(.8, 0)); x.stroke(); }
  });
  x.restore();
}
/** The hero's wing of the daylight shots, seen from the front: left wing around the root, in pixels of the 1600 picture where the head is 100 wide. */
export const WING = [[-168, -90, 34, 0], [-160, -55, 38, 1], [-150, -20, 36, 0], [-118, -78, 30, 2], [-135, 8, 34, 1], [-100, 40, 40, 0], [-108, 92, 38, 1], [-86, 128, 36, 0], [-52, 150, 34, 1], [-25, 128, 30, 0], [-92, -48, 40, 2], [-70, -10, 44, 2]];
export const WINGCOL = [['#123a66', '#2a6fa8', '#8fd2ee'], ['#0d2547', '#1c5288', '#5fb4dc'], ['#8e9fb2', '#c9d6e0', '#4a6684']];
