// OpenPics · reine Pixelfunktionen (ohne Zugriff auf das Dokument). Alle arbeiten auf RGBA-Bytefeldern (Uint8ClampedArray) der Größe w × h.
export const clamp8 = v => v < 0 ? 0 : v > 255 ? 255 : v;
export const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
export function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; }
export function hsl2rgb(h, s, l) { if (!s) return [l * 255, l * 255, l * 255]; const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = t => { t = ((t % 1) + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]; }
export const hex2rgb = h => { const v = parseInt(String(h).replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
export const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(clamp8(v)).toString(16).padStart(2, '0')).join('');
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Tonkurve: Stützpunkte [[x,y],…] (0…255) → Nachschlagetabelle mit monotoner kubischer Interpolation (Fritsch–Carlson)
export function curveLut(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0]); const lut = new Uint8ClampedArray(256); const n = p.length;
  if (n < 2) { for (let i = 0; i < 256; i++) lut[i] = i; return lut; }
  const dx = [], dy = [], m = []; for (let i = 0; i < n - 1; i++) { dx[i] = Math.max(1e-6, p[i + 1][0] - p[i][0]); dy[i] = p[i + 1][1] - p[i][1]; m[i] = dy[i] / dx[i]; }
  const t = [m[0]]; for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2; t[n - 1] = m[n - 2];
  for (let i = 0; i < n - 1; i++) { if (m[i] === 0) { t[i] = t[i + 1] = 0; continue; } const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b; if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; } }
  for (let x = 0; x < 256; x++) { if (x <= p[0][0]) { lut[x] = p[0][1]; continue; } if (x >= p[n - 1][0]) { lut[x] = p[n - 1][1]; continue; } let i = 0; while (i < n - 2 && x > p[i + 1][0]) i++; const h = dx[i], s = (x - p[i][0]) / h, s2 = s * s, s3 = s2 * s; lut[x] = Math.round((2 * s3 - 3 * s2 + 1) * p[i][1] + (s3 - 2 * s2 + s) * h * t[i] + (-2 * s3 + 3 * s2) * p[i + 1][1] + (s3 - s2) * h * t[i + 1]); }
  return lut;
}
export function applyLuts(d, lr, lg, lb) { for (let i = 0; i < d.length; i += 4) { d[i] = lr[d[i]]; d[i + 1] = lg[d[i + 1]]; d[i + 2] = lb[d[i + 2]]; } }

// Histogramm (Rot, Grün, Blau, Luminanz); nur Pixel mit Deckkraft
export function histogram(d) { const h = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; h[0][d[i]]++; h[1][d[i + 1]]++; h[2][d[i + 2]]++; h[3][Math.round(lum(d[i], d[i + 1], d[i + 2]))]++; } return h; }
// Automatische Tonwerte: beschneidet 0,5 % an beiden Enden je Kanal bzw. gemeinsam
export function autoLevels(d, perChannel) {
  const h = histogram(d); const total = h[3].reduce((a, b) => a + b, 0), cut = total * .005; const bound = hh => { let a = 0, lo = 0; for (; lo < 255; lo++) { a += hh[lo]; if (a > cut) break; } a = 0; let hi = 255; for (; hi > 0; hi--) { a += hh[hi]; if (a > cut) break; } return [lo, Math.max(hi, lo + 1)]; };
  const ch = perChannel ? [bound(h[0]), bound(h[1]), bound(h[2])] : (() => { const b = bound(h[3]); return [b, b, b]; })();
  const luts = ch.map(([lo, hi]) => { const l = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) l[v] = (v - lo) / (hi - lo) * 255; return l; }); applyLuts(d, luts[0], luts[1], luts[2]); return ch;
}
// Graue Welt: gleicht die Kanalmittel an
export function grayWorld(d) { let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } if (!n) return; r /= n; g /= n; b /= n; const m = (r + g + b) / 3; for (let i = 0; i < d.length; i += 4) { d[i] = clamp8(d[i] * m / r); d[i + 1] = clamp8(d[i + 1] * m / g); d[i + 2] = clamp8(d[i + 2] * m / b); } }

// Farbbalance: v = {s:[r,g,b], m:[…], h:[…]} jeweils −100…100; erhalten = Luminanz beibehalten
export function colorBalance(d, v, keep) {
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], L = lum(r, g, b) / 255; const ws = Math.max(0, 1 - L * 2) ** 1, wh = Math.max(0, L * 2 - 1) ** 1, wm = 1 - ws - wh;
    let nr = r + (v.s[0] * ws + v.m[0] * wm + v.h[0] * wh) * .9, ng = g + (v.s[1] * ws + v.m[1] * wm + v.h[1] * wh) * .9, nb = b + (v.s[2] * ws + v.m[2] * wm + v.h[2] * wh) * .9;
    if (keep) { const L2 = lum(nr, ng, nb); if (L2 > 0) { const k = lum(r, g, b) / L2; nr *= k; ng *= k; nb *= k; } }
    d[i] = clamp8(nr); d[i + 1] = clamp8(ng); d[i + 2] = clamp8(nb);
  }
}
// Verlaufsumsetzung zwischen zwei Farben nach Luminanz
export function gradientMap(d, c1, c2) { for (let i = 0; i < d.length; i += 4) { const t = lum(d[i], d[i + 1], d[i + 2]) / 255; d[i] = c1[0] + (c2[0] - c1[0]) * t; d[i + 1] = c1[1] + (c2[1] - c1[1]) * t; d[i + 2] = c1[2] + (c2[2] - c1[2]) * t; } }
// Tiefen/Lichter: hellt Tiefen auf, dunkelt Lichter ab (Gewichtung nach Luminanz)
export function shadowsHighlights(d, sh, hl) { for (let i = 0; i < d.length; i += 4) { const L = lum(d[i], d[i + 1], d[i + 2]) / 255; const ws = (1 - smooth(0, .55, L)) * sh / 100, wh = smooth(.45, 1, L) * hl / 100; for (let j = 0; j < 3; j++) { const v = d[i + j]; d[i + j] = clamp8(v + (255 - v) * ws * .6 - v * wh * .5); } } }
// Ersetzt eine Farbe: Treffer nach Farbton/Sättigung-Abstand, weich ausgeblendet
export function replaceColor(d, src, tol, fuzz, dh, ds, dl) {
  const [sh, ss, sl] = rgb2hsl(...src);
  for (let i = 0; i < d.length; i += 4) { const [h, s, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]); let dh0 = Math.abs(h - sh); dh0 = Math.min(dh0, 1 - dh0); const dist = Math.max(dh0 * 2 * (s > .05 && ss > .05 ? 1 : 0) * 255 * .5 + Math.abs(s - ss) * 120, Math.abs(l - sl) * 255 * .6) ; const k = dist <= tol ? 1 : dist < tol + fuzz ? 1 - (dist - tol) / Math.max(1, fuzz) : 0; if (k <= 0) continue; const nh = (h + dh / 360 * k + 1) % 1, ns = Math.max(0, Math.min(1, s * (1 + ds / 100 * k))), nl = Math.max(0, Math.min(1, l + dl / 100 * k * (dl > 0 ? 1 - l : l))); const [r, g, b] = hsl2rgb(nh, ns, nl); d[i] = r; d[i + 1] = g; d[i + 2] = b; }
}

// Faltungen und Nachbarschaftsfilter
export function convolve3(d, w, h, k, div = 1, bias = 0) { const s = new Uint8ClampedArray(d), q = d; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0; for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) { const xx = Math.min(w - 1, Math.max(0, x + kx)), yy = Math.min(h - 1, Math.max(0, y + ky)), i = (yy * w + xx) * 4, kv = k[(ky + 1) * 3 + kx + 1]; r += s[i] * kv; g += s[i + 1] * kv; b += s[i + 2] * kv; } const i = (y * w + x) * 4; q[i] = r / div + bias; q[i + 1] = g / div + bias; q[i + 2] = b / div + bias; } }
export function median3(d, w, h) { const s = new Uint8ClampedArray(d); const a = new Array(9); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) { let n = 0; for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) a[n++] = s[(Math.min(h - 1, Math.max(0, y + ky)) * w + Math.min(w - 1, Math.max(0, x + kx))) * 4 + c]; a.sort((p, q) => p - q); d[i + c] = a[4]; } } }
// Relief: Winkel in Grad, Tiefe 1…10
export function emboss(d, w, h, angle, depth) { const s = new Uint8ClampedArray(d), a = angle * Math.PI / 180, dx = Math.round(Math.cos(a)), dy = -Math.round(Math.sin(a)); const gray = i => lum(s[i], s[i + 1], s[i + 2]); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const x1 = Math.min(w - 1, Math.max(0, x + dx)), y1 = Math.min(h - 1, Math.max(0, y + dy)), x0 = Math.min(w - 1, Math.max(0, x - dx)), y0 = Math.min(h - 1, Math.max(0, y - dy)); const v = 128 + (gray((y1 * w + x1) * 4) - gray((y0 * w + x0) * 4)) * depth; const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = clamp8(v); } }
// Kanten (Sobel); inv liefert dunkle Linien auf hellem Grund
export function sobel(d, w, h, inv, gain = 1) { const s = new Uint8ClampedArray(d); const g = new Float32Array(w * h); for (let k = 0; k < w * h; k++) g[k] = lum(s[k * 4], s[k * 4 + 1], s[k * 4 + 2]); const at = (x, y) => g[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const gx = -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) + at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1), gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1); let m = Math.min(255, Math.hypot(gx, gy) * gain); if (inv) m = 255 - m; const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = m; } }
// Vignette: Stärke −100…100 (negativ hellt auf), Größe 0…100 (Anteil des unberührten Zentrums), Weichheit 1…100
export function vignette(d, w, h, amount, size, soft) { const cx = w / 2, cy = h / 2, R = Math.hypot(cx, cy), r0 = size / 100 * R * .9, r1 = r0 + Math.max(1, soft / 100 * R); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = smooth(r0, r1, Math.hypot(x - cx, y - cy)); const i = (y * w + x) * 4; const f = amount >= 0 ? 1 - t * amount / 100 : 1 + t * -amount / 100 * 1.5; for (let j = 0; j < 3; j++) d[i + j] = clamp8(amount >= 0 ? d[i + j] * f : d[i + j] + (255 - d[i + j]) * (f - 1) / 1.5); } }
// Verzerrungen: bilineares Abtasten, Rückgabe neues Feld
function bil(s, w, h, x, y, o, i) { x = Math.min(w - 1.001, Math.max(0, x)); y = Math.min(h - 1.001, Math.max(0, y)); const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0; for (let c = 0; c < 4; c++) { const a = s[(y0 * w + x0) * 4 + c], b = s[(y0 * w + x0 + 1) * 4 + c], e = s[((y0 + 1) * w + x0) * 4 + c], f = s[((y0 + 1) * w + x0 + 1) * 4 + c]; o[i + c] = (a * (1 - fx) + b * fx) * (1 - fy) + (e * (1 - fx) + f * fx) * fy; } }
export function warp(d, w, h, fn) { const s = new Uint8ClampedArray(d); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [sx, sy] = fn(x, y); bil(s, w, h, sx, sy, d, (y * w + x) * 4); } }
export const swirlFn = (w, h, ang) => { const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2, a = ang * Math.PI / 180; return (x, y) => { const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy); if (r >= R) return [x, y]; const t = a * (1 - r / R) ** 2, c = Math.cos(t), s = Math.sin(t); return [cx + dx * c - dy * s, cy + dx * s + dy * c]; }; };
export const waveFn = (amp, len) => (x, y) => [x + Math.sin(y / len * 2 * Math.PI) * amp, y + Math.sin(x / len * 2 * Math.PI) * amp * .6];
export const pinchFn = (w, h, k) => { const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2, s = k / 100; return (x, y) => { const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy); if (r >= R || r === 0) return [x, y]; const f = Math.pow(r / R, 1 - s * .8); const nr = f * R; return [cx + dx / r * nr, cy + dy / r * nr]; }; };
// Mosaik-Halbton: ersetzt das Bild durch Punktraster (Größe in px) auf den Kanalfarben
export function halftone(d, w, h, size) { const s = new Uint8ClampedArray(d); for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 255; } for (let by = 0; by < h; by += size) for (let bx = 0; bx < w; bx += size) { let L = 0, n = 0; for (let y = by; y < Math.min(h, by + size); y++) for (let x = bx; x < Math.min(w, bx + size); x++) { const i = (y * w + x) * 4; L += lum(s[i], s[i + 1], s[i + 2]); n++; } L = 1 - L / n / 255; const r = Math.sqrt(L) * size * .72, cx = bx + size / 2, cy = by + size / 2; for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) { if (x < 0 || y < 0 || x >= w || y >= h) continue; if (Math.hypot(x + .5 - cx, y + .5 - cy) <= r) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 20; } } } }

// Morphologie auf Alpha: exakte euklidische Distanztransformation (Felzenszwalb)
function edt1(f, n, out, v, z) { let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity; for (let q = 1; q < n; q++) { let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; out[q] = (q - v[k]) ** 2 + f[v[k]]; } }
export function distance(on, w, h) { // Abstand (Pixel) jedes Pixels zum nächsten Pixel mit on=1; Pixel mit on=1 haben 0
  const INF = 1e12, g = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), o = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < w * h; i++) g[i] = on[i] ? 0 : INF;
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, h, o, v, z); for (let y = 0; y < h; y++) g[y * w + x] = o[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, w, o, v, z); for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(o[x]); }
  return g;
}
// Alpha-Feld (Uint8) um r Pixel erweitern (r>0) oder verkleinern (r<0)
export function growAlpha(a, w, h, r) {
  const out = new Uint8ClampedArray(a.length); const on = new Uint8Array(a.length);
  if (r >= 0) { for (let i = 0; i < a.length; i++) on[i] = a[i] > 127 ? 1 : 0; const dist = distance(on, w, h); for (let i = 0; i < a.length; i++) out[i] = dist[i] <= r ? 255 : 0; }
  else { for (let i = 0; i < a.length; i++) on[i] = a[i] > 127 ? 0 : 1; const dist = distance(on, w, h); for (let i = 0; i < a.length; i++) out[i] = dist[i] > -r ? 255 : 0; }
  return out;
}
// Dominante Farben (Mittelwert-Quantisierung nach Medianschnitt), n Farben als [r,g,b,Anteil]
export function palette(d, n) {
  const px = []; const step = Math.max(1, Math.floor(d.length / 4 / 40000)); for (let i = 0; i < d.length; i += 4 * step) if (d[i + 3] > 127) px.push([d[i], d[i + 1], d[i + 2]]); if (!px.length) return [];
  let boxes = [px]; while (boxes.length < n) { let bi = 0, best = -1; boxes.forEach((b, i) => { if (b.length < 2) return; const rg = [0, 1, 2].map(c => Math.max(...b.map(p => p[c])) - Math.min(...b.map(p => p[c]))); const m = Math.max(...rg) * Math.sqrt(b.length); if (m > best) { best = m; bi = i; } }); if (best < 0) break; const b = boxes[bi]; const rg = [0, 1, 2].map(c => Math.max(...b.map(p => p[c])) - Math.min(...b.map(p => p[c]))); const c = rg.indexOf(Math.max(...rg)); b.sort((p, q) => p[c] - q[c]); const mid = b.length >> 1; boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid)); }
  return boxes.map(b => { const m = [0, 1, 2].map(c => Math.round(b.reduce((s, p) => s + p[c], 0) / b.length)); return [...m, b.length / px.length]; }).sort((a, b) => b[3] - a[3]);
}
