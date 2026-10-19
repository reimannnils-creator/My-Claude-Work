// Prozedurale Pixeltexturen (32x32) für Blöcke und Materialien (je Zelle des feinen Geländes eine Kachel; der Voxel-Shader spiegelt/dreht sie je Zelle). Keine Bilddateien.

const TEX_SIZE = 32;
// Materialien (Graustufen-Muster, Farbe kommt vom Modell). Namen sind ein fester Vertrag – nur ergänzen, nie umbenennen.
const MATERIALS = ['cloth', 'leather', 'chain', 'plate', 'wood', 'fur', 'bone', 'skin', 'stone', 'leaf', 'scale', 'crystal', 'robe', 'gold', 'hair', 'bark', 'glow', 'feather', 'slime', 'rune',
  'brick', 'thatch', 'moss', 'ice', 'sand', 'metal', 'gem', 'paper', 'rope', 'shingle', 'plank', 'cobble', 'marble', 'dirt', 'snow', 'lava', 'smooth', 'fabric', 'wicker', 'ornate'];
const MAT = {}; MATERIALS.forEach((m, i) => { MAT[m] = i; });

const TEX = {
  layers: 0, blockLayer: new Int16Array(64 * 3).fill(0), matBase: 0, tex: null, gl: null,
  // Hilfsfunktionen zum Malen
  _img: null,
  newImg() { return new Float32Array(TEX_SIZE * TEX_SIZE * 4); },
  put(img, x, y, c, a = 1) { x = ((x % TEX_SIZE) + TEX_SIZE) % TEX_SIZE; y = ((y % TEX_SIZE) + TEX_SIZE) % TEX_SIZE; const i = (y * TEX_SIZE + x) * 4; img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2]; img[i + 3] = a; },
  get(img, x, y) { x = ((x % TEX_SIZE) + TEX_SIZE) % TEX_SIZE; y = ((y % TEX_SIZE) + TEX_SIZE) % TEX_SIZE; const i = (y * TEX_SIZE + x) * 4; return [img[i], img[i + 1], img[i + 2]]; },
  shade(img, x, y, f) { x = ((x % TEX_SIZE) + TEX_SIZE) % TEX_SIZE; y = ((y % TEX_SIZE) + TEX_SIZE) % TEX_SIZE; const i = (y * TEX_SIZE + x) * 4; img[i] *= f; img[i + 1] *= f; img[i + 2] *= f; },
  fill(img, fn) { for (let y = 0; y < TEX_SIZE; y++) for (let x = 0; x < TEX_SIZE; x++) { const c = fn(x, y); TEX.put(img, x, y, c, c[3] ?? 1); } },
};

// Kachelbares Rauschen
function tn(x, y, s, seed) { // s = Zellgröße
  const S = TEX_SIZE / s;
  const fx = x / s, fy = y / s, xi = Math.floor(fx), yi = Math.floor(fy), u = smooth(fx - xi), v = smooth(fy - yi);
  const h = (a, b) => hash3(((a % S) + S) % S, ((b % S) + S) % S, 7, seed);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}
function tfbm(x, y, seed) { return tn(x, y, 8, seed) * 0.5 + tn(x, y, 4, seed + 1) * 0.3 + tn(x, y, 2, seed + 2) * 0.2; }
function px(x, y, seed) { return hash3(x & 31, y & 31, 3, seed); }
// Kachelbare Voronoi-Zellen: liefert [d1, d2, id, dx, dy] (dx/dy = Versatz vom nächsten Punkt zum Pixel)
function tvor(x, y, n, seed) {
  if (!tvor.cache[seed + ':' + n]) { const pts = []; const r = RNG(seed * 7 + n); for (let i = 0; i < n; i++) pts.push([r() * TEX_SIZE, r() * TEX_SIZE]); tvor.cache[seed + ':' + n] = pts; }
  const pts = tvor.cache[seed + ':' + n];
  let d1 = 1e9, d2 = 1e9, id = 0, bx = 0, by = 0;
  for (let i = 0; i < pts.length; i++) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
    const dx = x + 0.5 - (pts[i][0] + ox * TEX_SIZE), dy = y + 0.5 - (pts[i][1] + oy * TEX_SIZE);
    const d = Math.hypot(dx, dy);
    if (d < d1) { d2 = d1; d1 = d; id = i; bx = dx; by = dy; } else if (d < d2) d2 = d;
  }
  return [d1, d2, id, bx, by];
}
tvor.cache = {};
const cmul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
const cmix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// Helligkeit f mit Warm-/Kaltverschiebung w (Farbton leicht kippen, damit Flächen lebendiger wirken)
const ctone = (c, f, w) => [c[0] * f * (1 + w * 0.5), c[1] * f * (1 + w * 0.12), c[2] * f * (1 - w * 0.5)];
// Kleiner Kiesel mit Licht links oben und Schatten rechts unten
function tpebble(img, x, y, w, h, c) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = (i === w - 1 || j === h - 1) ? 0.72 : (i === 0 && j === 0) ? 1.22 : (i === 0 || j === 0) ? 1.1 : 1; TEX.put(img, x + i, y + j, cmul(c, e)); }
  for (let i = 0; i <= w; i++) TEX.shade(img, x + i, y + h, 0.66);
}

// Muster je Blockfläche. c = Grundfarbe (0..1), c2 = Zweitfarbe (z. B. Gras bei Seiten)
const PAINT = {
  grassTop(img, c, s) {
    TEX.fill(img, (x, y) => {
      const n = tfbm(x, y, s), cl = tn(x, y, 5, s + 7), p = px(x, y, s);
      const f = 0.78 + n * 0.3 + (cl > 0.62 ? 0.1 : cl < 0.34 ? -0.1 : 0) + (p > 0.9 ? 0.1 : p < 0.1 ? -0.1 : 0);
      return ctone(c, f, (cl - 0.5) * 0.5);
    });
    const r = RNG(s + 21);
    // Halme: kurze helle Striche mit dunklem Fuß
    for (let k = 0; k < 34; k++) {
      const x = r.int(0, 31), y = r.int(0, 31), len = r.int(2, 4), warm = r.chance(0.35);
      const hc = warm ? ctone(c, 1.28, 0.7) : cmul(c, 1.2 + r() * 0.15);
      for (let i = 0; i < len; i++) TEX.put(img, x + (i > 2 ? 1 : 0), y - i, cmul(hc, 0.9 + i * 0.07));
      TEX.shade(img, x, y + 1, 0.8);
    }
    for (let k = 0; k < 10; k++) { const x = r.int(0, 31), y = r.int(0, 31); TEX.put(img, x, y, cmul(c, 0.55)); TEX.put(img, x + 1, y + 1, cmul(c, 0.62)); }
  },
  flowersTop(img, c, s) {
    PAINT.grassTop(img, c, s);
    const r = RNG(s + 99); const cols = [[1, 0.85, 0.2], [0.95, 0.35, 0.4], [0.6, 0.6, 1], [1, 1, 1], [1, 0.6, 0.9]];
    for (let i = 0; i < 6; i++) {
      const x = r.int(1, 29), y = r.int(1, 29), fc = r.pick(cols);
      TEX.put(img, x, y - 1, fc); TEX.put(img, x - 1, y, fc); TEX.put(img, x + 1, y, fc); TEX.put(img, x, y + 1, fc);
      TEX.put(img, x, y, [1, 0.92, 0.45]); TEX.put(img, x + 1, y + 1, cmul(fc, 0.6)); TEX.put(img, x, y + 2, cmul(c, 0.7));
    }
  },
  grassSide(img, top, dirt, s) {
    const edge = []; for (let x = 0; x < 32; x++) edge.push(7 + Math.floor(tn(x, 0, 4, s) * 4) + (px(x, 1, s) > 0.72 ? 3 : 0) + (px(x, 2, s) > 0.9 ? 2 : 0));
    TEX.fill(img, (x, y) => {
      const e = edge[x];
      if (y < e) { const f = 0.84 + tfbm(x, y, s + 3) * 0.28 + (y < 3 ? 0.08 : 0); return cmul(top, f * (y >= e - 1 ? 0.7 : y === e - 2 ? 0.85 : 1)); }
      const n = tfbm(x, y, s); const p = px(x, y, s + 5);
      let f = 0.76 + n * 0.3 + (p > 0.91 ? 0.14 : p < 0.08 ? -0.14 : 0);
      f *= 1 - 0.38 * Math.max(0, 1 - (y - e) / 4); // Schatten unter dem Grasrand
      return cmul(dirt, f);
    });
    const r = RNG(s + 31);
    for (let k = 0; k < 6; k++) tpebble(img, r.int(0, 29), r.int(14, 28), 2, 2, cmul(dirt, 1.18 + r() * 0.2));
    for (let k = 0; k < 8; k++) { const x = r.int(0, 31); TEX.put(img, x, edge[x], cmul(top, 0.8)); } // hängende Halme
  },
  dirt(img, c, s) {
    TEX.fill(img, (x, y) => { const n = tfbm(x, y, s); const cl = tn(x, y, 3, s + 2); const p = px(x, y, s); return ctone(c, 0.74 + n * 0.3 + (cl > 0.66 ? 0.07 : 0) + (p > 0.92 ? 0.16 : p < 0.06 ? -0.2 : 0), (n - 0.5) * 0.3); });
    const r = RNG(s + 13);
    for (let k = 0; k < 7; k++) tpebble(img, r.int(0, 29), r.int(0, 29), r.int(2, 3), 2, cmul(c, 1.15 + r() * 0.35));
    for (let k = 0; k < 3; k++) { let x = r.int(0, 31), y = r.int(0, 31); for (let i = 0; i < 6; i++) { TEX.shade(img, x, y, 0.62); x += r.int(-1, 1); y++; } } // Wurzelfäden
  },
  stone(img, c, s) {
    TEX.fill(img, (x, y) => {
      const [d1, d2, id, dx, dy] = tvor(x, y, 5, s + 17);
      const n = tfbm(x, y, s), p = px(x, y, s);
      let f = 0.78 + n * 0.3 + (hash3(id, 3, 1, s) - 0.5) * 0.14 + (p > 0.94 ? 0.1 : p < 0.05 ? -0.08 : 0);
      f += (-dx - dy) * 0.012 * clamp(1 - d1 / 12, 0, 1); // Platten leicht gewölbt
      if (d2 - d1 < 1.0) f *= 0.66; else if (d2 - d1 < 1.9) f *= 0.88;
      return cmul(c, f);
    });
    const r = RNG(s + 11);
    for (let k = 0; k < 3; k++) { let x = r.int(0, 31), y = r.int(0, 31); for (let i = 0, m = r.int(5, 10); i < m; i++) { TEX.shade(img, x, y, 0.62); TEX.shade(img, x + 1, y + 1, 1.12); x += r.chance(0.5) ? 1 : 0; y += 1; if (r.chance(0.3)) x--; } }
    for (let k = 0; k < 4; k++) { const x = r.int(0, 31), y = r.int(0, 31); TEX.shade(img, x, y, 0.55); TEX.shade(img, x + 1, y, 0.7); } // Poren
  },
  cobble(img, c, s) {
    TEX.fill(img, (x, y) => {
      const [d1, d2, id, dx, dy] = tvor(x, y, 8, s);
      const edge = d2 - d1;
      const base = 0.78 + hash3(id, 0, 0, s) * 0.34;
      if (edge < 1.4) return cmul(c, 0.34 + edge * 0.1);
      const lit = clamp((-dx - dy) / 9, -0.6, 0.6); // Licht von links oben
      const rim = edge < 2.6 ? 0.9 + (-dx - dy > 0 ? 0.16 : -0.08) : 1;
      return ctone(c, base * (0.96 + lit * 0.28) * rim + (tfbm(x, y, s + 3) - 0.5) * 0.12, (hash3(id, 5, 0, s) - 0.5) * 0.25);
    });
  },
  sand(img, c, s) {
    TEX.fill(img, (x, y) => {
      const rip = Math.sin((y + tn(x, y, 8, s) * 7) * 0.62) * 0.05; const p = px(x, y, s);
      return ctone(c, 0.9 + rip + (p > 0.82 ? 0.08 : p < 0.1 ? -0.09 : 0) + tfbm(x, y, s) * 0.1, rip * 2);
    });
    const r = RNG(s + 3); for (let k = 0; k < 3; k++) tpebble(img, r.int(0, 29), r.int(0, 29), 2, 1, cmul(c, 0.86 + r() * 0.2));
  },
  layered(img, c, s, bands = 4) {
    const bh = TEX_SIZE / bands;
    TEX.fill(img, (x, y) => {
      const wob = Math.floor(tn(x, 0, 8, s) * 3), yy = y + wob, band = Math.floor(yy / bh), ly = yy % bh;
      const bf = [1.0, 0.88, 1.07, 0.84, 0.97, 0.91][band % 6];
      const line = ly === 0 ? 0.74 : ly === 1 ? 1.1 : 1;
      const grit = px(x, y, s) > 0.9 ? 1.1 : 1;
      return ctone(c, bf * line * grit * (0.9 + tfbm(x, y, s) * 0.2), (band % 2 ? -0.15 : 0.15));
    });
  },
  sandstoneTop(img, c, s) { TEX.fill(img, (x, y) => { const e = (x === 0 || y === 0) ? 0.84 : (x === 31 || y === 31) ? 0.92 : 1; return cmul(c, e * (0.9 + tfbm(x, y, s) * 0.2) * (px(x, y, s) > 0.93 ? 1.08 : 1)); }); },
  snow(img, c, s) {
    TEX.fill(img, (x, y) => {
      const p = px(x, y, s); const n = tfbm(x, y, s); const dr = tn(x, y, 8, s + 4);
      const sh = dr < 0.4 ? (0.4 - dr) * 0.5 : 0; // bläuliche Mulden
      return [c[0] * (0.93 + n * 0.08) - sh * 0.9 - (p > 0.9 ? 0.04 : 0), c[1] * (0.94 + n * 0.07) - sh * 0.6, c[2] * (0.98 + n * 0.03) - sh * 0.1];
    });
    const r = RNG(s + 8); for (let k = 0; k < 8; k++) TEX.put(img, r.int(0, 31), r.int(0, 31), [1, 1, 1]); // Glitzern
  },
  ice(img, c, s) {
    TEX.fill(img, (x, y) => { const streak = Math.sin((x * 0.7 + y) * 0.3 + tn(x, y, 8, s) * 4) * 0.06; const d = tn(x, y, 16, s + 1); return ctone(c, 0.86 + streak + tfbm(x, y, s) * 0.16 + d * 0.06, -0.1 * d); });
    const r = RNG(s + 4);
    for (let k = 0; k < 4; k++) { let x = r.int(0, 31), y = r.int(0, 31); const dx = r.pick([-1, 1]); for (let i = 0; i < 12; i++) { TEX.put(img, x, y, cmix(TEX.get(img, x, y), [1, 1, 1], 0.55)); TEX.shade(img, x, y + 1, 0.85); x += dx; y += r.chance(0.45) ? r.pick([-1, 1]) : 0; } }
    for (let i = 0; i < 5; i++) TEX.put(img, 3 + i, 3, [1, 1, 1]);
    for (let k = 0; k < 6; k++) TEX.put(img, r.int(0, 31), r.int(0, 31), [1, 1, 1]);
  },
  barkSide(img, c, s) {
    TEX.fill(img, (x, y) => {
      const wob = tn(0, y, 8, s) * 3, stripe = Math.sin((x + wob) * 1.25) * 0.5 + 0.5; const n = tn(x, y * 0.3, 4, s);
      const crack = ((x + Math.floor(wob)) % 6 === 0) ? 0.58 : 1; const knot = Math.hypot(x - 20, y - 12) < 2.2 ? 0.7 : 1;
      return ctone(c, (0.72 + stripe * 0.22 + n * 0.14) * crack * knot, (stripe - 0.5) * 0.2);
    });
  },
  woodTop(img, c, s, bark) {
    TEX.fill(img, (x, y) => {
      const d = Math.hypot(x - 15.5, y - 15.5) + tn(x, y, 8, s) * 2;
      if (x < 2 || y < 2 || x > 29 || y > 29) return cmul(bark, 0.78 + px(x, y, s) * 0.22);
      const ring = Math.sin(d * 1.3) * 0.5 + 0.5; return cmul(c, 0.8 + ring * 0.2 + (d < 2 ? 0.1 : 0));
    });
  },
  leaves(img, c, s) {
    TEX.fill(img, (x, y) => {
      const [d1, d2, id, dx, dy] = tvor(x, y, 20, s);
      if (hash3(id, 1, 0, s) < 0.1 && d1 < 2.6) return cmul(c, 0.3);
      const vein = Math.abs(dx * 0.7 - dy * 0.7) < 0.7 ? 1.12 : 1;
      const v = 0.68 + hash3(id, 0, 0, s) * 0.38 - d1 * 0.03 + (dy < -1 ? 0.1 : 0) + (px(x, y, s) > 0.9 ? 0.1 : 0);
      return ctone(c, v * vein * (d2 - d1 < 0.8 ? 0.8 : 1), (hash3(id, 2, 0, s) - 0.5) * 0.4);
    });
  },
  planks(img, c, s) {
    TEX.fill(img, (x, y) => {
      const row = Math.floor(y / 8), ly = y % 8; const off = (row * 13) % 32; const lx = (x + off) % 32;
      const seam = ly === 7 ? 0.5 : ly === 0 ? 1.1 : ly === 6 ? 0.9 : 1; const vseam = lx === 0 ? 0.55 : lx === 1 ? 1.08 : 1;
      const grain = Math.sin((x + row * 7) * 0.5 + tn(x, y, 4, s + row) * 4) * 0.07 + (tn(x * 0.25, y, 8, s + 3 + row) - 0.5) * 0.12;
      const tone = 0.86 + hash3(row, Math.floor(lx / 16), 0, s) * 0.22;
      let f = tone * seam * vseam + grain; if ((lx === 3 || lx === 28) && ly === 3) f *= 0.5;
      return ctone(c, f, (tone - 0.95) * 0.7);
    });
  },
  brick(img, c, s, mortar = 0.5) {
    TEX.fill(img, (x, y) => {
      const row = Math.floor(y / 8), ly = y % 8; const off = row % 2 ? 8 : 0; const lx = (x + off) % 16; const bid = Math.floor((x + off) / 16) + row * 3;
      if (ly === 0 || lx === 0) return cmul(c, mortar * (0.9 + px(x, y, s) * 0.2));
      const tone = 0.82 + hash3(bid, row, 0, s) * 0.3; const hl = (ly === 1 || lx === 1) ? 1.14 : (ly === 7 || lx === 15) ? 0.8 : 1;
      const chip = (lx === 2 && ly === 2 && hash3(bid, 9, 0, s) > 0.6) ? 0.78 : 1;
      return ctone(c, tone * hl * chip * (0.92 + tfbm(x, y, s) * 0.18), (hash3(bid, 4, 0, s) - 0.5) * 0.4);
    });
  },
  roof(img, c, s) {
    TEX.fill(img, (x, y) => {
      const row = Math.floor(y / 6), ly = y % 6, off = row % 2 ? 4 : 0, lx = (x + off) % 8, id = Math.floor((x + off) / 8) + row * 5;
      const curve = lx === 0 || lx === 7 ? 0.82 : 1; const sh = ly === 5 ? 0.5 : ly === 4 ? 0.78 : ly === 0 ? 1.12 : 1 - ly * 0.03;
      return ctone(c, sh * curve * (0.86 + hash3(id, 0, 0, s) * 0.26) * (0.95 + px(x, y, s) * 0.08), (hash3(id, 1, 0, s) - 0.5) * 0.3);
    });
  },
  mossy(img, c, moss, s) {
    PAINT.cobble(img, c, s);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const m = tfbm(x, y, s + 9); if (m > 0.54) { const e = m > 0.6 ? 1 : 0.8; TEX.put(img, x, y, cmix(TEX.get(img, x, y), cmul(moss, 0.75 + px(x, y, s) * 0.4), e)); } }
  },
  mud(img, c, s) {
    TEX.fill(img, (x, y) => { const n = tfbm(x, y, s); const pud = tn(x, y, 8, s + 6) > 0.66; return ctone(c, (0.72 + n * 0.3) * (pud ? 1.28 : 1), 0.1); });
    const r = RNG(s + 5); for (let k = 0; k < 4; k++) { const x = r.int(0, 29), y = r.int(0, 29); TEX.put(img, x, y, cmul(c, 1.5)); TEX.put(img, x + 1, y, cmul(c, 1.3)); }
  },
  crystal(img, c, s) {
    TEX.fill(img, (x, y) => {
      const [d1, d2, id, dx, dy] = tvor(x, y, 6, s); const edge = d2 - d1;
      if (edge < 0.9) return cmul(c, 1.4);
      const facet = 0.66 + hash3(id, 0, 0, s) * 0.5 + (-dx - dy) * 0.012;
      const glint = ((x + y) % 11 === 0 && edge > 2) ? 1.3 : 1;
      return ctone(c, facet * glint, (hash3(id, 3, 0, s) - 0.5) * -0.4);
    });
  },
  lava(img, c, s) {
    TEX.fill(img, (x, y) => {
      const [d1, d2, id] = tvor(x, y, 7, s); const n = tfbm(x, y, s);
      const seam = d2 - d1;
      if (seam < 2.2 + n * 1.6) return cmix(c, [1, 0.95, 0.5], clamp(1 - seam / 3, 0, 1) * 0.9 + 0.1); // glühende Spalten
      return cmul(c, 0.22 + hash3(id, 0, 0, s) * 0.14 + n * 0.22); // dunkle Kruste
    });
    const r = RNG(s + 2); for (let k = 0; k < 5; k++) TEX.put(img, r.int(0, 31), r.int(0, 31), [1, 0.9, 0.45]);
  },
  lantern(img, c, s) {
    TEX.fill(img, (x, y) => { const fr = x < 3 || y < 3 || x > 28 || y > 28 || x === 15 || x === 16 || y === 15 || y === 16; if (fr) { const k = (x + y) % 3 === 0 ? 1.2 : 1; return [0.22 * k, 0.18 * k, 0.14 * k]; } const g = 1 - Math.hypot(x - 15.5, y - 15.5) / 22; return cmul(c, 0.8 + g * 0.5); });
  },
  path(img, c, s) {
    TEX.fill(img, (x, y) => {
      const [d1, d2, id, dx, dy] = tvor(x, y, 12, s); const seam = d2 - d1; const p = px(x, y, s);
      const f = 0.86 + hash3(id, 0, 0, s) * 0.22 + (-dx - dy) * 0.01 * clamp(1 - d1 / 9, 0, 1);
      return ctone(c, (seam < 1.2 ? 0.68 : f) + tfbm(x, y, s) * 0.1 + (p > 0.9 ? 0.08 : 0), (hash3(id, 2, 0, s) - 0.5) * 0.3);
    });
  },
  energy(img, c, s) { TEX.fill(img, (x, y) => { const hx = Math.abs(((x + (Math.floor(y / 8) % 2) * 4) % 8) - 4) + Math.abs((y % 8) - 4); return cmul(c, hx > 5 ? 1.4 : 0.7 + hx * 0.05); }); },
  gold(img, c, s) { TEX.fill(img, (x, y) => { const e = x % 16 === 0 || y % 16 === 0 ? 0.68 : 1; const hl = ((x % 16) + (y % 16)) < 6 ? 1.28 : (x % 16 + y % 16) > 26 ? 0.8 : 1; return ctone(c, e * hl * (0.9 + tfbm(x, y, s) * 0.14), hl > 1 ? 0.3 : 0); }); },
  cloth(img, c, s) { TEX.fill(img, (x, y) => { const w = (((x >> 1) + (y >> 1)) % 2 === 0 ? 1.06 : 0.94) * ((x % 4 === 0) ? 0.94 : 1) * (y % 4 === 0 ? 0.95 : 1); return cmul(c, w * (0.94 + tfbm(x, y, s) * 0.1)); }); },
  bone(img, c, s) {
    TEX.fill(img, (x, y) => { const ring = (y % 16 < 2) ? 0.8 : 1; const side = (x < 3 || x > 28) ? 0.86 : (x < 5 ? 1.08 : 1); return ctone(c, ring * side * (0.92 + tfbm(x, y, s) * 0.12), (tn(x, y, 8, s) - 0.5) * 0.2); });
    const r = RNG(s + 6); for (let k = 0; k < 4; k++) { const x = r.int(0, 30), y = r.int(0, 30); TEX.shade(img, x, y, 0.62); TEX.shade(img, x + 1, y, 0.72); }
  },
  ash(img, c, s) {
    TEX.fill(img, (x, y) => { const p = px(x, y, s); if (p > 0.985) return [1, 0.5, 0.15]; return cmul(c, 0.72 + tfbm(x, y, s) * 0.4 + (p > 0.9 ? 0.14 : p < 0.06 ? -0.12 : 0)); });
    const r = RNG(s + 5); for (let k = 0; k < 4; k++) tpebble(img, r.int(0, 29), r.int(0, 29), 2, 2, cmul(c, 0.5 + r() * 0.3));
  },
  metal(img, c, s) {
    TEX.fill(img, (x, y) => { const pl = (x % 16 === 0 || y % 16 === 0) ? 0.6 : (x % 16 === 1 || y % 16 === 1) ? 1.12 : 1; const rv = ((x % 16 === 3 || x % 16 === 12) && (y % 16 === 3 || y % 16 === 12)) ? 1.4 : 1; const br = 0.9 + Math.sin((x - y) * 0.2) * 0.05 + tn(x, y, 4, s) * 0.08; return cmul(c, pl * rv * br); });
  },
  rune(img, c, s) {
    PAINT.brick(img, c, s, 0.6);
    const r = RNG(s + 5);
    for (let k = 0; k < 3; k++) { let x = r.int(4, 26), y = r.int(4, 26); for (let i = 0; i < 6; i++) { TEX.put(img, x, y, [0.55, 0.85, 1.0]); TEX.put(img, x + 1, y, [0.3, 0.55, 0.85]); if (r.chance(0.5)) x += r.pick([-1, 1]); else y += r.pick([-1, 1]); } }
  },
  dark(img, c, s) { TEX.fill(img, (x, y) => { const n = tfbm(x, y, s); const vein = Math.abs(tn(x, y, 8, s + 4) - 0.5) < 0.03 ? 1.6 : 1; return cmul(c, (0.72 + n * 0.38) * vein * (px(x, y, s) > 0.95 ? 1.3 : 1)); }); },
};

// Materialtexturen (Graustufen, werden mit Teilfarbe eingefärbt)
const MATPAINT = {
  cloth: (x, y, s) => ((x + y) % 2 ? 1.04 : 0.96) * (y % 4 === 0 ? 0.93 : 1) * (0.95 + tn(x, y, 8, s) * 0.08),
  leather: (x, y, s) => { const [d1, d2] = tvor(x, y, 26, s + 2); return (0.84 + tfbm(x, y, s) * 0.18 + (d2 - d1 < 1.1 ? -0.1 : d1 < 2 ? 0.05 : 0)) * ((x === 2 || x === 29) && y % 3 === 0 ? 0.7 : 1) * (y === 0 || y === 31 ? 0.82 : 1); },
  chain: (x, y) => { const lx = x % 4, ly = (y + (Math.floor(x / 4) % 2) * 2) % 4; return (lx === 0 || ly === 0) ? 0.55 : (lx === 2 && ly === 2) ? 0.75 : 1.12; },
  plate: (x, y, s) => (x % 16 === 0 ? 0.62 : x % 16 === 1 ? 1.12 : 1) * ((x % 16 === 2 || x % 16 === 13) && (y === 3 || y === 28) ? 1.45 : 1) * (0.94 + Math.sin((x - y) * 0.25) * 0.07 + tn(x, y, 8, s) * 0.06) * (y % 16 === 0 ? 0.72 : 1),
  wood: (x, y, s) => 0.8 + Math.sin(x * 0.9 + tn(x, y, 8, s) * 5) * 0.1 + tn(x, y, 4, s) * 0.1 + (tn(x * 0.3, y, 4, s + 3) > 0.7 ? -0.08 : 0),
  fur: (x, y, s) => 0.74 + px(x + (y >> 2) * 3, Math.floor(y / 3), s) * 0.34 + (y % 3 === 0 ? -0.1 : 0.04) + tn(x, y, 4, s) * 0.08,
  bone: (x, y, s) => (y % 10 < 2 ? 0.86 : 1) * (0.94 + tn(x, y, 8, s) * 0.1),
  skin: (x, y, s) => 0.96 + tn(x, y, 8, s) * 0.06,
  stone: (x, y, s) => { const [d1, d2, id] = tvor(x, y, 7, s + 3); return (d2 - d1 < 1.1 ? 0.56 : 0.82 + hash3(id, 0, 0, s) * 0.14 + tn(x, y, 4, s) * 0.2); },
  leaf: (x, y, s) => { const [d1, , id] = tvor(x, y, 18, s + 6); return 0.72 + hash3(id, 0, 0, s) * 0.35 - d1 * 0.02; },
  scale: (x, y) => { const ly = y % 6, lx = (x + (Math.floor(y / 6) % 2) * 3) % 6; const d = Math.hypot(lx - 3, ly - 1); return d > 3.2 ? 0.62 : 1.12 - d * 0.07 + (ly < 2 ? 0.06 : 0); },
  crystal: (x, y, s) => { const [d1, d2, id] = tvor(x, y, 5, s + 8); return d2 - d1 < 0.9 ? 1.3 : 0.75 + hash3(id, 2, 0, s) * 0.45; },
  robe: (x, y, s) => (x % 8 === 0 ? 0.88 : 1) * (y > 26 && (x + y) % 4 < 2 ? 1.18 : 1) * (0.96 + tn(x, y, 8, s) * 0.06),
  gold: (x, y, s) => 0.9 + ((x + y) % 9 === 0 ? 0.3 : 0) + tn(x, y, 4, s) * 0.1,
  hair: (x, y, s) => 0.8 + px(Math.floor(x / 2), 0, s) * 0.3 + (y % 5 === 0 ? -0.06 : 0) + Math.sin(x * 0.8 + y * 0.12) * 0.05,
  bark: (x, y, s) => 0.75 + Math.sin(x * 1.4 + tn(0, y, 8, s) * 3) * 0.12 + tn(x, y, 4, s) * 0.12,
  glow: (x, y, s) => 0.9 + tn(x, y, 8, s) * 0.2,
  feather: (x, y, s) => { const ly = y % 8; return (Math.abs(x % 8 - 4) < 1 ? 0.8 : 1.0) * (1 - ly * 0.02) + px(x, y, s) * 0.05; },
  slime: (x, y, s) => 0.9 + tn(x, y, 8, s) * 0.25 + (px(x, y, s) > 0.95 ? 0.3 : 0),
  rune: (x, y, s) => { const g = (x % 8 === 4 && y % 3 !== 0) || (y % 8 === 4 && x % 3 !== 0); return g ? 1.5 : 0.85 + tn(x, y, 8, s) * 0.1; },
  brick: (x, y, s) => { const row = Math.floor(y / 8), bx2 = (x + (row % 2) * 8) % 16; return (y % 8 === 0 || bx2 === 0) ? 0.55 : 0.88 + tn(Math.floor((x + (row % 2) * 8) / 16), row, 1, s) * 0.18 + tn(x, y, 4, s) * 0.08; },
  thatch: (x, y, s) => 0.7 + px(x, Math.floor(y / 6) + Math.floor(x / 2) * 7, s) * 0.35 + (y % 6 === 0 ? -0.15 : 0),
  moss: (x, y, s) => 0.78 + tfbm(x, y, s) * 0.3 + (px(x, y, s) > 0.9 ? 0.15 : 0),
  ice: (x, y, s) => { const [d1, d2] = tvor(x, y, 6, s + 4); return (d2 - d1 < 0.7 ? 1.35 : 0.95) + tn(x, y, 8, s) * 0.08; },
  sand: (x, y, s) => 0.9 + px(x, y, s) * 0.12 + Math.sin(y * 0.6 + tn(x, 0, 8, s) * 4) * 0.05,
  metal: (x, y, s) => 0.92 + Math.sin(x * 0.4 + y * 0.15) * 0.04 + tn(x, y, 8, s) * 0.06 + (px(x, y, s) > 0.97 ? -0.2 : 0),
  gem: (x, y, s) => { const [d1, d2, id] = tvor(x, y, 4, s + 9); return d2 - d1 < 0.6 ? 1.45 : 0.8 + hash3(id, 5, 0, s) * 0.5; },
  paper: (x, y, s) => 0.95 + tn(x, y, 8, s) * 0.06 + (y % 5 === 0 ? -0.05 : 0),
  rope: (x, y, s) => 0.78 + Math.abs(Math.sin((x + y) * 0.8)) * 0.3,
  shingle: (x, y, s) => { const row = Math.floor(y / 6), lx = (x + (row % 2) * 4) % 8; return (y % 6 === 5 ? 0.6 : 0.9 - (y % 6) * 0.03) * (lx === 0 ? 0.75 : 1) * (0.94 + tn(Math.floor((x + (row % 2) * 4) / 8), row, 1, s) * 0.14); },
  plank: (x, y, s) => (y % 8 === 0 ? 0.6 : 1) * (0.84 + Math.sin(x * 0.35 + tn(x, y, 8, s) * 4 + Math.floor(y / 8) * 2) * 0.08 + tn(x, y, 4, s) * 0.08) * ((x + Math.floor(y / 8) * 11) % 32 === 6 && y % 8 === 4 ? 0.6 : 1),
  cobble: (x, y, s) => { const [d1, d2, id] = tvor(x, y, 9, s + 2); return d2 - d1 < 1.1 ? 0.5 : 0.8 + hash3(id, 1, 0, s) * 0.3 - d1 * 0.02; },
  marble: (x, y, s) => 1.0 + Math.sin(x * 0.2 + tfbm(x, y, s) * 6) * 0.06 - (Math.abs(Math.sin(x * 0.15 + y * 0.1 + tfbm(x, y, s + 1) * 5)) < 0.05 ? 0.25 : 0),
  dirt: (x, y, s) => 0.82 + tfbm(x, y, s) * 0.2 + (px(x, y, s) > 0.93 ? -0.18 : 0),
  snow: (x, y, s) => 1.0 + tn(x, y, 8, s) * 0.05 + (px(x, y, s) > 0.97 ? 0.12 : 0),
  lava: (x, y, s) => { const [d1, d2] = tvor(x, y, 7, s + 5); return d2 - d1 < 1.2 ? 1.6 : 0.55 + tn(x, y, 8, s) * 0.2; },
  smooth: (x, y, s) => 0.98 + tn(x, y, 8, s) * 0.04,
  fabric: (x, y, s) => ((x % 2) ^ (y % 2) ? 1.03 : 0.95) * (0.95 + tn(x, y, 8, s) * 0.07),
  wicker: (x, y, s) => { const a = (Math.floor(x / 4) + Math.floor(y / 4)) % 2; return (a ? (x % 4 === 0 ? 0.6 : 1.0) : (y % 4 === 0 ? 0.6 : 0.92)); },
  ornate: (x, y, s) => { const cx = (x % 16) - 8, cy = (y % 16) - 8, d = Math.hypot(cx, cy); return (Math.abs(d - 5) < 0.8 || (Math.abs(cx) < 1 && d < 4) || (Math.abs(cy) < 1 && d < 4)) ? 1.35 : 0.9 + tn(x, y, 8, s) * 0.06; },
};

// Welche Malfunktion für welchen Block/welche Fläche (0 oben, 1 Seite, 2 unten)
function paintBlock(img, id, face, pal, s) {
  const P = pal[id]; const top = P.top, side = P.side, bot = P.bottom;
  const dirt = pal[B.DIRT].side;
  switch (id) {
    case B.GRASS: case B.DARKGRASS: case B.SWAMPGRASS: case B.PRISMGRASS:
      if (face === 0) return PAINT.grassTop(img, top, s); if (face === 1) return PAINT.grassSide(img, top, side, s); return PAINT.dirt(img, bot, s);
    case B.FLOWERS: if (face === 0) return PAINT.flowersTop(img, top, s); if (face === 1) return PAINT.grassSide(img, top, side, s); return PAINT.dirt(img, bot, s);
    case B.GLOWMOSS: case B.MOSS: if (face === 0) return PAINT.grassTop(img, top, s); return PAINT.mossy(img, side, top, s);
    case B.SNOW: if (face === 0) return PAINT.snow(img, top, s); if (face === 1) return PAINT.grassSide(img, top, side, s); return PAINT.stone(img, side, s);
    case B.DIRT: case B.MUD: return id === B.MUD ? PAINT.mud(img, side, s) : PAINT.dirt(img, side, s);
    case B.STONE: case B.PRISMSTONE: return PAINT.stone(img, face === 0 ? top : side, s);
    case B.COBBLE: return PAINT.cobble(img, side, s);
    case B.SAND: return PAINT.sand(img, side, s);
    case B.SANDSTONE: return face === 1 ? PAINT.layered(img, side, s, 2) : PAINT.sandstoneTop(img, top, s);
    case B.REDROCK: return face === 1 ? PAINT.layered(img, side, s, 2) : PAINT.sand(img, top, s);
    case B.ICE: return PAINT.ice(img, side, s);
    case B.WOOD: return face === 1 ? PAINT.barkSide(img, side, s) : PAINT.woodTop(img, top, s, side);
    case B.LEAVES: case B.LEAVES2: case B.PINKLEAVES: return PAINT.leaves(img, side, s);
    case B.PLANKS: return PAINT.planks(img, side, s);
    case B.BRICK: return PAINT.brick(img, side, s);
    case B.CRYSTAL: return PAINT.crystal(img, side, s);
    case B.LAVA: return PAINT.lava(img, side, s);
    case B.DARK: return PAINT.dark(img, side, s);
    case B.LANTERN: return PAINT.lantern(img, side, s);
    case B.PATH: return face === 0 ? PAINT.path(img, top, s) : PAINT.grassSide(img, top, dirt, s);
    case B.BARRIER: return PAINT.energy(img, side, s);
    case B.GOLD: return PAINT.gold(img, side, s);
    case B.ROOF: return PAINT.roof(img, side, s);
    case B.CLOTH: case B.CLOTH2: return PAINT.cloth(img, side, s);
    case B.BONE: return PAINT.bone(img, side, s);
    case B.ASH: return PAINT.ash(img, side, s);
    case B.METAL: return PAINT.metal(img, side, s);
    case B.RUNE: return PAINT.rune(img, side, s);
    default: return PAINT.stone(img, side, s);
  }
}

// Baut das Textur-Array für eine Palette (VoxelWorld.pal) neu auf
function buildTextures(gl, pal, seed = 1) {
  const ids = []; for (let i = 1; i < BLOCK_DEF.length; i++) if (BLOCK_DEF[i] && i !== B.WATER) ids.push(i);
  const nBlock = ids.length * 3;
  const total = nBlock + MATERIALS.length;
  const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4 * total);
  let layer = 0;
  const img = TEX.newImg();
  const write = (L) => { const o = L * TEX_SIZE * TEX_SIZE * 4; for (let i = 0; i < TEX_SIZE * TEX_SIZE * 4; i++) data[o + i] = clamp(Math.round(img[i] * 255), 0, 255); };
  // Farben liegen im sRGB-Raum; der Shader quadriert (≈ Gamma 2) in den linearen Raum.
  TEX.blockLayer.fill(0);
  for (const id of ids) {
    for (let f = 0; f < 3; f++) {
      img.fill(1);
      paintBlock(img, id, f, pal, seed * 31 + id * 3 + f);
      write(layer); TEX.blockLayer[id * 3 + f] = layer; layer++;
    }
  }
  TEX.matBase = layer;
  for (const m of MATERIALS) {
    const fn = MATPAINT[m], s = MAT[m] * 13 + 5;
    for (let y = 0; y < TEX_SIZE; y++) for (let x = 0; x < TEX_SIZE; x++) { const v = clamp(fn(x, y, s), 0, 2) * 0.62; const i = (y * TEX_SIZE + x) * 4; img[i] = img[i + 1] = img[i + 2] = v; img[i + 3] = 1; }
    write(layer); layer++;
  }
  if (!TEX.tex || TEX.layers !== total) {
    if (TEX.tex) gl.deleteTexture(TEX.tex);
    TEX.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, TEX.tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, gl.RGBA8, TEX_SIZE, TEX_SIZE, total);
    TEX.layers = total;
  }
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, TEX.tex);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, TEX_SIZE, TEX_SIZE, total, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return TEX.tex;
}
// Kleine Vorschau einer Texturebene als Data-URL (für UI-Symbole von Blöcken, optional)
function texLayerToCanvas(pal, id, face, seed = 1) {
  const img = TEX.newImg(); img.fill(1); paintBlock(img, id, face, pal, seed * 31 + id * 3 + face);
  const c = document.createElement('canvas'); c.width = c.height = TEX_SIZE; const g = c.getContext('2d'); const d = g.createImageData(TEX_SIZE, TEX_SIZE);
  for (let i = 0; i < img.length; i++) d.data[i] = clamp(Math.round(img[i] * 255), 0, 255);
  g.putImageData(d, 0, 0); return c;
}
