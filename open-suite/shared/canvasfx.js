// Ersatz für CanvasRenderingContext2D.filter, das WebKit (Safari, macOS- und iOS-App) nicht unterstützt.
// Rechnet dieselben Filterfunktionen wie der Browser: brightness, contrast, saturate, sepia, grayscale, hue-rotate, invert, blur.
export const HAS_FILTER = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.filter = 'invert(1)'; g.fillStyle = '#000'; g.fillRect(0, 0, 1, 1); return g.getImageData(0, 0, 1, 1).data[0] > 200; } catch { return false; } })();

const mats = {
  brightness: v => [v, 0, 0, 0, v, 0, 0, 0, v, 0],
  contrast: v => [v, 0, 0, 0, v, 0, 0, 0, v, 127.5 * (1 - v)],
  invert: v => [1 - 2 * v, 0, 0, 0, 1 - 2 * v, 0, 0, 0, 1 - 2 * v, 255 * v],
  saturate: s => [.213 + .787 * s, .715 - .715 * s, .072 - .072 * s, .213 - .213 * s, .715 + .285 * s, .072 - .072 * s, .213 - .213 * s, .715 - .715 * s, .072 + .928 * s, 0],
  grayscale: v => { const k = 1 - Math.min(1, v); return [.2126 + .7874 * k, .7152 - .7152 * k, .0722 - .0722 * k, .2126 - .2126 * k, .7152 + .2848 * k, .0722 - .0722 * k, .2126 - .2126 * k, .7152 - .7152 * k, .0722 + .9278 * k, 0]; },
  sepia: v => { const k = 1 - Math.min(1, v); return [.393 + .607 * k, .769 - .769 * k, .189 - .189 * k, .349 - .349 * k, .686 + .314 * k, .168 - .168 * k, .272 - .272 * k, .534 - .534 * k, .131 + .869 * k, 0]; },
  'hue-rotate': d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [.213 + c * .787 - s * .213, .715 - c * .715 - s * .715, .072 - c * .072 + s * .928, .213 - c * .213 + s * .143, .715 + c * .285 + s * .14, .072 - c * .072 - s * .283, .213 - c * .213 - s * .787, .715 - c * .715 + s * .715, .072 + c * .928 + s * .072, 0]; },
};
// Gauß-Näherung nach SVG-Spezifikation: drei Kastenfilter, mit Alpha vormultipliziert
function boxPass(src, dst, w, h, d, off, horiz) {
  const n = horiz ? w : h, m = horiz ? h : w, step = horiz ? 4 : w * 4, line = horiz ? w * 4 : 4;
  for (let j = 0; j < m; j++) for (let ch = 0; ch < 4; ch++) {
    const o = j * line + ch; let sum = 0; for (let i = -off; i < d - off; i++) if (i >= 0 && i < n) sum += src[o + i * step];
    for (let i = 0; i < n; i++) { dst[o + i * step] = sum / d; const out = i - off, inn = i - off + d; if (out >= 0) sum -= src[o + out * step]; if (inn < n) sum += src[o + inn * step]; }
  }
}
function blur(px, w, h, s) {
  const d = Math.floor(s * 3 * Math.sqrt(2 * Math.PI) / 4 + .5); if (d < 1) return;
  let a = new Float32Array(w * h * 4), b = new Float32Array(w * h * 4);
  for (let i = 0; i < px.length; i += 4) { const k = px[i + 3] / 255; a[i] = px[i] * k; a[i + 1] = px[i + 1] * k; a[i + 2] = px[i + 2] * k; a[i + 3] = px[i + 3]; }
  const half = d >> 1, plan = d % 2 ? [[d, half], [d, half], [d, half]] : [[d, half], [d, half - 1], [d + 1, half]];
  for (const horiz of [true, false]) for (const [dd, off] of plan) { boxPass(a, b, w, h, dd, off, horiz); [a, b] = [b, a]; }
  for (let i = 0; i < px.length; i += 4) { const al = a[i + 3], k = al > 0 ? 255 / al : 0; px[i] = a[i] * k; px[i + 1] = a[i + 1] * k; px[i + 2] = a[i + 2] * k; px[i + 3] = al; }
}
/** Wendet einen CSS-Filtertext auf den ganzen Inhalt des 2D-Kontexts an. scale: Verkleinerung der Fläche (für blur). */
export function applyFilter(g, str, scale = 1) {
  const { width: w, height: h } = g.canvas; if (!w || !h) return; const im = g.getImageData(0, 0, w, h), px = im.data;
  for (const [, name, val] of str.matchAll(/([a-z-]+)\(([-\d.]+)[a-z%]*\)/g)) {
    if (name === 'blur') { blur(px, w, h, val * scale); continue; }
    const m = mats[name]?.(+val); if (!m) continue; const [a, b, c, d, e, f, p, q, r, o] = m;
    for (let i = 0; i < px.length; i += 4) { if (!px[i + 3]) continue; const x = px[i], y = px[i + 1], z = px[i + 2]; px[i] = a * x + b * y + c * z + o; px[i + 1] = d * x + e * y + f * z + o; px[i + 2] = p * x + q * y + r * z + o; }
  }
  g.putImageData(im, 0, 0);
}
