// Table top, parchment with torn edges, painted maps.
import { THREE, mat, plane, tex, draw, img, hash, noise2, mix, clamp, box } from '../index.js';
/** Wooden boards seen from above, w*h blocks, with a thin dark front edge. */
export function boards(wood = 'planks_oak', w = 6, h = 6, tint = [1.15, 1, .85]) { const g = new THREE.Group(), t = tex('blocks/' + wood, { repeat: true }).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); const p = plane(w, h, t, { tint }); const uv = p.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); t.needsUpdate = true; g.add(p); const e = box(w, .05, .12, null, { tint: [.10, .055, .02] }); e.position.set(0, -h / 2 - .02, -.06); g.add(e); g.board = p; return g; }
/** Paper with a ragged pixel rim; paint(ctx, w, h, inside(x, y)) draws on it. */
export function parchment(w, h, paint, { col = [214, 186, 140], rim = 3, seed = 2, dark = [120, 88, 52] } = {}) {
  const cut = (i, s) => Math.floor(hash(Math.floor(i / 3), s, seed) * 2.6 + hash(i, s, seed) * 1.4), inside = (x, y, k = 0) => x >= cut(y, 1) + k && y >= cut(x, 2) + k && x < w - cut(y, 3) - k && y < h - cut(x, 4) - k;
  const base = draw(w, h, x => { const d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4; if (!inside(i, j)) continue; const n = (noise2(i * .13, j * .13, seed) - .5) * 14 + (hash(i, j, seed) - .5) * 8, e = !inside(i, j, 1) ? .62 : 1; for (let c = 0; c < 3; c++) d.data[o + c] = clamp((col[c] + n) * e, 0, 255); d.data[o + 3] = 255; } x.putImageData(d, 0, 0); });
  const front = draw(w, h, x => { x.drawImage(base, 0, 0); paint?.(x, w, h, inside, rim); }), back = draw(w, h, x => { x.drawImage(base, 0, 0); }); return { front, back, inside };
}
/** A bird's-eye map: island, sea, forest, mountain and a round walled town, one pixel per block. */
export function worldmap(x, W, H, inside, rim = 3) {
  const d = x.getImageData(0, 0, W, H), cx = W * .46, cy = H * .5, R = H * .33, ht = (i, j) => { const r = Math.hypot(i - cx, j - cy) / R, n = noise2(i * .045, j * .045, 3) * .62 + noise2(i * .11, j * .11, 5) * .26 + noise2(i * .3, j * .3, 8) * .12; return n + .16 * Math.max(0, 1.35 - r) - .06 + .25 * Math.max(0, (.25 - Math.min(i / W, j / H)) * 2) + .3 * Math.max(0, i / W + j / H - 1.62); };
  const put = (o, r, g, b, k = 1) => { d.data[o] = clamp(r * k, 0, 255); d.data[o + 1] = clamp(g * k, 0, 255); d.data[o + 2] = clamp(b * k, 0, 255); d.data[o + 3] = 255; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!inside(i, j, rim)) continue; const o = (j * W + i) * 4, h = ht(i, j), up = ht(i, j - 1), k = 1 + clamp((h - up) * 9, -.28, .28) + (hash(i, j, 1) - .5) * .1, r = Math.hypot(i - cx, j - cy), a = Math.atan2(j - cy, i - cx);
    if (r < R + 1.2 && r > R - .9) { const post = Math.floor((a + 4) * R / 3) % 2; put(o, post ? 176 : 122, post ? 120 : 78, post ? 60 : 40, k); continue; }
    if (r < R) { const road = Math.min(Math.abs(Math.sin(a * 2.5 + r * .1)) * r, Math.abs(r - R * .55)) < 1.1; if (road) { put(o, 150, 122, 78, k); continue; } const bx = Math.floor(i / 5), by = Math.floor(j / 4), q = hash(bx, by, 6), u = i % 5, v = j % 4; if (q < .3 && u < 4 && v < 3 && r < R - 5) { const roof = q < .1 ? [214, 196, 130] : q < .2 ? [178, 96, 58] : [150, 142, 134]; put(o, ...roof, v === 1 ? 1.12 : v === 0 ? .98 : .74); continue; } if (hash(i, j, 12) < .16) { put(o, 34, 84, 40, k); continue; } put(o, 86, 120, 58, k * .95); continue; }
    if (h < .43) { const deep = clamp((.43 - h) * 7); put(o, mix(48, 24, deep), mix(92, 44, deep), mix(178, 128, deep), 1 + (hash(i, j, 2) - .5) * .06 + (noise2(i * .5, j * .2, 4) - .5) * .08); continue; } if (h < .455) { put(o, 214, 200, 146, k); continue; }
    if (h > .82) { put(o, 236, 240, 244, k); continue; } if (h > .7) { put(o, 128, 128, 132, k); continue; } if (hash(i, j, 3) < .34 + noise2(i * .07, j * .07, 9) * .5) { const s = hash(i, j, 4); put(o, s < .12 ? 196 : 36 + 20 * s, s < .12 ? 104 : 88 + 30 * s, s < .12 ? 44 : 38, k * (hash(i, j - 1, 3) < .4 ? 1 : .82)); continue; } put(o, 92, 142, 62, k);
  }
  x.putImageData(d, 0, 0);
}
