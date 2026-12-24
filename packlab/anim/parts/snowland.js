// A snow land seen from high above, built from real columns of blocks and painted once from back to front: ice peaks on the left,
// a spruce forest on a hill on the right, terraced stone in front of it, dark blue water between the snow. 1600 x 900, horizon at y = 500.
import { hash, noise2 as noise } from '../index.js';

const F = 965, EYE = 32, HOR = 500;
// ice peaks: middle x and depth, half width, height
const PEAKS = [[-79, 127, 13, 19, 1], [-66, 124, 14, 12, 2], [-78, 168, 11, 21, 3], [-48, 146, 9, 18, 4], [-33, 114, 7, 8, 5], [-60, 96, 2.4, 4, 6], [-128, 150, 16, 13, 7], [-34, 190, 12, 8, 8]];
const rgb = (c, k) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;

/** Height and kind of the ground at a column. */
function ground(X, Z) {
  let best = 0; for (const [cx, cz, w, h, s] of PEAKS) { const d = Math.max(Math.abs(X - cx) / w, Math.abs(Z - cz) / (w * .9)), e = Math.hypot((X - cx) / w, (Z - cz) / (w * .9)); if (d < 1.1) best = Math.max(best, Math.round(h * Math.pow(Math.max(0, 1 - e * .92), .55) * (.74 + .5 * noise(X * .33 + s * 9, Z * .33)))); }
  if (best > 0) return [best, 'ice'];
  const px = 800 + X / Z * F, hill = Math.max(0, Math.min(1, (px - 850 - 60 * noise(X * .06, Z * .06)) / 90)) * Math.max(0, Math.min(1, (Z - 88) / 26));
  const swell = noise(X * .045 + 7, Z * .045);
  if (px > 870 && Z < 142) {
    // stone flats, falling to the water in the front right corner
    const edge = (px - 1040) / 60, shore = Z - 78 - Math.max(0, px - 1330) * .05; if (shore < 0) return [0, 'sea'];
    if (edge > 0) return [Math.max(1, Math.round(Math.min(shore * .7, 2 + 5 * swell) + Math.max(0, px - 1250) * .016 * swell + (Z - 90) * .03)), 'stone'];
  }
  if (hill > 0) return [Math.round(hill * (3 + 4 * swell + Math.max(0, Math.min(205, Z) - 120) * .13 - Math.max(0, Z - 212) * 2)), Z < 176 ? 'wood' : 'far'];
  if (Z > 235) return [0, 'sea'];
  return [0, noise(X * .035 + 3, Z * .06) + .35 * noise(X * .15, Z * .2) > .74 ? 'water' : 'snow'];
}
const TOP = { snow: [205, 214, 240], ice: [214, 222, 240], stone: [168, 162, 160], wood: [226, 230, 238], far: [232, 238, 250], water: [116, 108, 196], sea: [78, 134, 190] };
const SIDE = { snow: [150, 158, 200], ice: [150, 162, 192], stone: [120, 113, 112], wood: [140, 116, 104], far: [186, 200, 226], water: [90, 84, 170], sea: [70, 100, 160] };

/** Paints the land into x (a picture of 1600 x 900 coordinates). */
export function snowland(x) {
  const y = (h, Z) => HOR + F * (EYE - h) / Z, px = (X, Z) => 800 + X / Z * F, r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w + .6, h + .6); };
  for (let Z = 330; Z > 68; Z -= Z > 190 ? 2 : 1) {
    const s = Z > 190 ? 2 : 1, haze = Math.max(0, Math.min(.75, (Z - 120) / 230)), fog = c => [c[0] + (226 - c[0]) * haze, c[1] + (236 - c[1]) * haze, c[2] + (250 - c[2]) * haze], R = Math.ceil(1000 / F * Z / s) * s, trees = [];
    for (let X = -R; X <= R; X += s) {
      const [h, kind] = ground(X, Z), front = Z - s > 68 ? ground(X, Z - s)[0] : 0, a = px(X, Z), w = F / Z * s, y0 = y(h, Z + s), y1 = y(h, Z); if (a > 1660 || a < -60 || y0 > 920) continue;
      let top = TOP[kind], k = .95 + .1 * hash(X, Z);
      if (kind === 'stone' && (noise(X * .07, Z * .09 + 5) > .74 || px(X, Z) > 1380 && noise(X * .2, Z * .3 + 4) > .4)) top = [222, 226, 234]; else if (kind === 'stone' && noise(X * .14 + 2, Z * .14) > .8) top = [196, 140, 104];
      if (kind === 'wood' && noise(X * .12, Z * .12 + 9) > .66) top = [158, 134, 122];
      r(rgb(fog(top), k), a, y0, w, y1 - y0);
      for (let b = h - 1; b >= Math.min(front, h); b--) { const q = SIDE[kind], j = kind === 'ice' ? .92 + .24 * hash(X, 0, Z) - .012 * (h - b) : .85 + .3 * hash(X, b, Z); r(rgb(fog(q), j), a, y(b + 1, Z), w, w / s); }
      if (kind === 'ice' && hash(X, Z, 2) > .5) r('rgba(120,134,172,.28)', a, y1, w * .4, Math.max(0, h - front) * w);
      if ((kind === 'wood' || kind === 'far') && h > 1 && hash(X, Z, 7) < (kind === 'far' ? .13 : .055)) trees.push([X, h, kind]);
    }
    // the spruces of this row: snow lies on every step
    for (const [X, h, kind] of trees) {
      const b = F / Z, a = px(X, Z), n = 5 + Math.floor(3 * hash(X, Z, 5)), far = kind === 'far', dark = far ? [196, 208, 232] : [66 + 16 * hash(X, Z, 8), 84, 82], snow = far ? [240, 245, 253] : [214, 224, 232];
      r(rgb(fog([72, 56, 48]), 1), a, y(h + 1.6, Z), b, b * 1.6);
      for (let l = 0; l < n; l++) { const half = l === n - 1 ? .5 : [3.2, 2.1][l % 2] * (1 - l / (n + 2)), yy = y(h + 2.4 + l, Z); r(rgb(fog(dark), .8 + .3 * hash(X, l, Z)), a + b / 2 - half * b, yy, half * 2 * b, b * 1.02); r(rgb(fog(snow), 1), a + b / 2 - half * b * (.35 + .6 * hash(l, X, Z)), yy, half * 1.3 * b, b * .34); }
    }
  }
}
