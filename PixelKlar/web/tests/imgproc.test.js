/* Tests der Web-Bildverarbeitung – ohne Abhängigkeiten: `node web/tests/imgproc.test.js` */
'use strict';
const assert = require('assert');
const IP = require('../src/imgproc.js');

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n     ', e.message); }
}

// Szene: grauer Hintergrund mit rotem Kreis, Maske wie aus niedriger KI-Auflösung hochskaliert
const w = 160, h = 120, N = w * h;
const rgba = new Uint8ClampedArray(N * 4), circle = new Uint8Array(N);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const i = y * w + x, inC = (x - 80) ** 2 + (y - 60) ** 2 <= 35 ** 2;
  circle[i] = inC ? 1 : 0;
  rgba.set(inC ? [220, 40, 40, 255] : [90, 90, 90, 255], i * 4);
}
const small = IP.resize(Float32Array.from(circle), w, h, w / 8, h / 8);
const raw = IP.resize(small, w / 8, h / 8, w, h);

test('EDT stimmt mit Brute-Force überein', () => {
  const W = 31, H = 19, f = new Uint8Array(W * H);
  for (let i = 0; i < f.length; i++) f[i] = (i * 7919) % 23 === 0 ? 1 : 0;
  const d = IP.edt(f, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let best = Infinity;
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) if (f[yy * W + xx]) best = Math.min(best, Math.hypot(x - xx, y - yy));
    assert(Math.abs(best - d[y * W + x]) < 1e-4);
  }
});

test('Kastenfilter erhält konstante Flächen', () => {
  const a = new Float32Array(50 * 40).fill(0.7);
  assert(IP.boxBlur(a, 50, 40, 5).every((v) => Math.abs(v - 0.7) < 1e-5));
});

test('Rangfilter (Max/Min) mit Radius', () => {
  const a = new Float32Array(21 * 21); a[10 * 21 + 10] = 1;
  const m = IP.rankFilter(a, 21, 21, 3, true);
  assert.strictEqual(m[7 * 21 + 7], 1); assert.strictEqual(m[6 * 21 + 10], 0);
  assert.strictEqual(IP.rankFilter(m, 21, 21, 3, false)[10 * 21 + 10], 1);
});

test('Kantenverfeinerung legt die Kante auf die Bildkante', () => {
  const errors = (a) => { let e = 0; for (let i = 0; i < N; i++) e += (a[i] > 0.5 ? 1 : 0) !== circle[i] ? 1 : 0; return e; };
  const before = errors(raw), after = errors(IP.refineAlpha(raw, rgba, w, h, IP.MASK_DEFAULTS));
  assert(before > 20, 'Testmaske zu genau: ' + before);
  assert(after <= before / 10, `Fehlpixel vorher ${before}, nachher ${after}`);
});

test('Kante verschieben vergrößert/verkleinert', () => {
  const p = Object.assign({}, IP.MASK_DEFAULTS, { edge_refine: false });
  const sum = (x) => x.reduce((s, v) => s + v, 0);
  const base = sum(IP.refineAlpha(raw, rgba, w, h, p));
  assert(sum(IP.refineAlpha(raw, rgba, w, h, Object.assign({}, p, { shift: 4 }))) > base);
  assert(sum(IP.refineAlpha(raw, rgba, w, h, Object.assign({}, p, { shift: -4 }))) < base);
});

test('Inseln entfernen und Löcher füllen', () => {
  const a = Float32Array.from(raw);
  for (let y = 5; y < 9; y++) for (let x = 5; x < 9; x++) a[y * w + x] = 1;
  for (let y = 58; y < 62; y++) for (let x = 78; x < 82; x++) a[y * w + x] = 0;
  const r = IP.refineAlpha(a, rgba, w, h, Object.assign({}, IP.MASK_DEFAULTS, { edge_refine: false, remove_islands: 0.2, fill_holes: 0.2 }));
  assert.strictEqual(r[7 * w + 7], 0); assert.strictEqual(r[60 * w + 80], 1);
});

test('Pinselkorrekturen überschreiben die Maske', () => {
  const base = new Float32Array(4).fill(0.5), keep = Uint8Array.from([255, 0, 0, 0]), drop = Uint8Array.from([0, 255, 0, 0]);
  assert.deepStrictEqual([...IP.applyOverrides(base, keep, drop, 2, null)], [1, 0, 0.5, 0.5]);
});

for (const mode of ['transparent', 'color', 'gradient', 'blur', 'grayscale', 'original']) {
  test('Hintergrund „' + mode + '“ mit Schatten und Kontur', () => {
    const a = IP.refineAlpha(raw, rgba, w, h, IP.MASK_DEFAULTS);
    const bg = Object.assign({}, IP.BG_DEFAULTS, { mode, shadow: true, outline: true });
    const under = IP.renderUnder(rgba, w, h, a, bg, null), fg = IP.renderForeground(rgba, w, h, a, bg);
    const out = IP.composite(fg, a, under, new Uint8ClampedArray(N * 4), w, null);
    const c = (60 * w + 80) * 4;
    assert.deepStrictEqual([...out.slice(c, c + 4)], [220, 40, 40, 255]);
    if (mode === 'transparent') assert(out[3] < 255); else assert.strictEqual(out[3], 255);
  });
}

test('Farbsaum-Entfernung ändert nur halbtransparente Pixel', () => {
  const fg = IP.estimateForeground(rgba, w, h, raw, 0);
  for (let i = 0; i < N; i++) if (raw[i] <= 0.004 || raw[i] >= 0.996) for (let c = 0; c < 3; c++) assert.strictEqual(fg[i * 4 + c], rgba[i * 4 + c]);
});

test('Zuschnitt mit Seitenverhältnis 1:1', () => {
  const au = Uint8Array.from(circle, (v) => v * 255);
  const [x0, y0, x1, y1] = IP.cropRect(au, w, h, Object.assign({}, IP.CROP_DEFAULTS, { enabled: true, aspect: '1:1', padding: 0 }));
  assert(Math.abs((x1 - x0) - (y1 - y0)) <= 1);
  const [, cw, ch] = IP.applyCrop(rgba, w, h, [-5, -5, 20, 20]);
  assert.strictEqual(cw, 25); assert.strictEqual(ch, 25);
});

test('Zauberstab und Pinsel', () => {
  const m = IP.magicWand(rgba, w, h, 80, 60, 10, true);
  let hit = 0, miss = 0;
  for (let i = 0; i < N; i++) { if (circle[i] && m[i]) hit++; if (!circle[i] && m[i]) miss++; }
  assert(hit > 0.95 * circle.reduce((s, v) => s + v, 0)); assert(miss < 50);
  const layer = new Uint8Array(N);
  assert(IP.stroke(layer, w, h, [10, 10], [50, 10], 4, 1, 1, false)); assert.strictEqual(layer[10 * w + 30], 255);
  IP.stroke(layer, w, h, [30, 10], [30, 10], 6, 1, 1, true); assert.strictEqual(layer[10 * w + 30], 0);
});

test('Inpainting-Bereiche und klassisches Füllen', () => {
  const mask = new Uint8Array(N);
  for (let y = 50; y < 70; y++) for (let x = 70; x < 90; x++) mask[y * w + x] = 1;
  const r = IP.inpaintRegions(mask, w, h, Object.assign({}, IP.INPAINT_DEFAULTS, { min_crop: 64 }));
  assert.strictEqual(r.length, 1);
  const flat = new Uint8ClampedArray(N * 4).fill(100);
  for (let i = 0; i < N; i++) if (mask[i]) flat.set([255, 0, 0], i * 4);
  const out = IP.diffusionInpaint(flat, w, h, mask);
  assert(Math.abs(out[(60 * w + 80) * 4] - 100) < 3);
});

console.log(failed ? `\n${failed} Test(s) fehlgeschlagen` : '\nAlle Tests bestanden');
process.exit(failed ? 1 : 0);
