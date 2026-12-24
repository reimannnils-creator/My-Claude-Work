// Parchment with torn edges.
import { draw, hash, noise2, clamp } from '../index.js';
/** Paper with a ragged pixel rim; paint(ctx, w, h, inside(x, y)) draws on it. */
export function parchment(w, h, paint, { col = [214, 186, 140], rim = 3, seed = 2, dark = [120, 88, 52] } = {}) {
  const cut = (i, s) => Math.floor(hash(Math.floor(i / 3), s, seed) * 2.6 + hash(i, s, seed) * 1.4), inside = (x, y, k = 0) => x >= cut(y, 1) + k && y >= cut(x, 2) + k && x < w - cut(y, 3) - k && y < h - cut(x, 4) - k;
  const base = draw(w, h, x => { const d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4; if (!inside(i, j)) continue; const n = (noise2(i * .13, j * .13, seed) - .5) * 14 + (hash(i, j, seed) - .5) * 8, e = !inside(i, j, 1) ? .62 : 1; for (let c = 0; c < 3; c++) d.data[o + c] = clamp((col[c] + n) * e, 0, 255); d.data[o + 3] = 255; } x.putImageData(d, 0, 0); });
  const front = draw(w, h, x => { x.drawImage(base, 0, 0); paint?.(x, w, h, inside, rim); }), back = draw(w, h, x => { x.drawImage(base, 0, 0); }); return { front, back, inside };
}
