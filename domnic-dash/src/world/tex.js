// Canvas-Textur-Werkzeuge (prozedural, offline): Rausch-Kacheln, Höhen→Normalen, Textur-Erzeugung.
import * as THREE from 'three';
import { rng } from './util.js';

export function cvs(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  return { c, g, w, h };
}

const noiseCache = new Map();
/** Kachelbare Graustufen-Rauschkachel (glatt hochskalierbar) */
export function noiseTile(size = 128, seed = 7) {
  const key = size + ':' + seed;
  if (noiseCache.has(key)) return noiseCache.get(key);
  const { c, g } = cvs(size, size);
  const img = g.createImageData(size, size);
  const r = rng(seed);
  for (let i = 0; i < size * size; i++) {
    const v = r() * 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  noiseCache.set(key, c);
  return c;
}

/**
 * Weiche Flecken (Low-Frequency-Rauschen) über die ganze Fläche, kachelbar.
 * cell = Pixel pro Rauschzelle (groß = weich), op = Composite-Operation.
 */
export function blotch(g, w, h, { cell = 32, alpha = 0.25, op = 'overlay', seed = 3, tint = null } = {}) {
  const tile = noiseTile(64, seed);
  g.save();
  g.globalAlpha = alpha;
  g.globalCompositeOperation = op;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const tw = 64 * cell, th = 64 * cell;
  for (let y = 0; y < h; y += th) for (let x = 0; x < w; x += tw) g.drawImage(tile, x, y, tw, th);
  if (tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, w, h); }
  g.restore();
}

/** Feine Körnung */
export function grain(g, w, h, { alpha = 0.12, op = 'overlay', seed = 11, cell = 1 } = {}) {
  const tile = noiseTile(256, seed);
  g.save();
  g.globalAlpha = alpha;
  g.globalCompositeOperation = op;
  g.imageSmoothingEnabled = cell > 1;
  const s = 256 * cell;
  for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) g.drawImage(tile, x, y, s, s);
  g.restore();
}

/** Zufällige Sprenkel (Punkte) */
export function speckle(g, w, h, n, colors, rMin = 0.6, rMax = 1.8, seed = 5, alpha = 1) {
  const r = rng(seed);
  g.save();
  g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    const x = r() * w, y = r() * h, rad = rMin + r() * (rMax - rMin);
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

/** Höhen-Canvas (Graustufen) → Normal-Map (Tangentenraum), kachelbar */
export function heightToNormal(srcCanvas, strength = 2.0) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const sg = srcCanvas.getContext('2d');
  const src = sg.getImageData(0, 0, w, h).data;
  const { c, g } = cvs(w, h);
  const out = g.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      let nx = -dx, ny = dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4;
      out.data[i] = (nx * 0.5 + 0.5) * 255;
      out.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      out.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return c;
}

let maxAniso = 8;
export function setMaxAnisotropy(n) { maxAniso = n; }

/** Canvas → Textur. srgb für Farb-/Emissive-Maps, linear für Normal/ORM. */
export function toTex(canvas, { srgb = true, repeat = [1, 1], aniso = true, wrap = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso ? maxAniso : 1;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Zeichen-Helfer: Rechteck mit Farbe */
export function rect(g, x, y, w, h, fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }

/** Horizontaler/vertikaler Verlauf */
export function vgrad(g, x, y, w, h, stops) {
  const gr = g.createLinearGradient(x, y, x, y + h);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
export function hgrad(g, x, y, w, h, stops) {
  const gr = g.createLinearGradient(x, y, x + w, y);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}

/** HSL-Farbe als CSS mit leichter Streuung */
export function jit(r, base, dl = 0.05, ds = 0.03, dh = 0) {
  const c = new THREE.Color(base);
  const hsl = {}; c.getHSL(hsl, THREE.SRGBColorSpace);
  hsl.h = (hsl.h + (r() - 0.5) * 2 * dh + 1) % 1;
  hsl.s = Math.min(1, Math.max(0, hsl.s + (r() - 0.5) * 2 * ds));
  hsl.l = Math.min(1, Math.max(0, hsl.l + (r() - 0.5) * 2 * dl));
  c.setHSL(hsl.h, hsl.s, hsl.l, THREE.SRGBColorSpace);
  return '#' + c.getHexString(THREE.SRGBColorSpace);
}

/**
 * Fahrbahn-Layout (Textur deckt x ∈ [-4.2, 4.2] × 10 m ab). Liefert Umrechner Meter→Pixel.
 */
export function deckLayout(W, H, half = 4.2, len = 10) {
  return {
    W, H, half, len,
    X: (m) => ((m + half) / (2 * half)) * W,
    Y: (m) => (m / len) * H,
    pxW: (m) => (m / (2 * half)) * W,
    pxH: (m) => (m / len) * H,
    lanes: [-2.4, 0, 2.4],
    dividers: [-1.2, 1.2],
    outer: [-3.6, 3.6],
  };
}
