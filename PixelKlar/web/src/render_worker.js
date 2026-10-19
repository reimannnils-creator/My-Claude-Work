/* PixelKlar – Vorschau-Worker: Maske verfeinern und Ergebnis zusammensetzen.
 * Wird zur Laufzeit zusammen mit imgproc.js als Blob-Worker gestartet.
 * Zwischenergebnisse werden gespeichert, damit nur neu berechnet wird, was sich geändert hat. */
'use strict';
const state = {
  w: 0, h: 0, image: null, imageVer: -1, raw: null, rawVer: -2, keep: null, drop: null, ovVer: -1, bgImage: null, bgImageVer: -1,
  refined: null, refKey: '', alpha: null, alphaKey: '', fg: null, fgKey: '', under: null, underKey: '',
};
const FG_KEYS = ['decontaminate', 'decontam_radius', 'fg_brightness', 'fg_contrast', 'fg_saturation'];
const pick = (o, keys, invert) => JSON.stringify(Object.keys(o).filter((k) => keys.includes(k) !== !!invert).sort().map((k) => [k, o[k]]));

self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.image) { Object.assign(state, { image: m.image, imageVer: m.imageVer, w: m.w, h: m.h }); }
    if ('raw' in m) { state.raw = m.raw; state.rawVer = m.rawVer; }
    if (m.keep) { state.keep = m.keep; state.drop = m.drop; state.ovVer = m.ovVer; }
    if ('bgImage' in m) { state.bgImage = m.bgImage; state.bgImageVer = m.bgImageVer; }
    const { w, h, image } = state;
    const N = w * h;
    const tm = {}; let t0 = performance.now();
    const lap = (k) => { const t = performance.now(); tm[k] = Math.round(t - t0); t0 = t; };

    const refKey = state.imageVer + '|' + state.rawVer + '|' + JSON.stringify(m.mask);
    const refChanged = state.refKey !== refKey;
    if (refChanged) {
      state.refined = state.raw ? IP.refineAlpha(state.raw, image, w, h, m.mask) : new Float32Array(N).fill(1);
      state.refKey = refKey;
    }
    lap('refine');
    const alphaKey = refKey + '|' + state.ovVer;
    if (state.alphaKey !== alphaKey) { state.alpha = IP.applyOverrides(state.refined, state.keep, state.drop, w, null); state.alphaKey = alphaKey; }
    const alpha = state.alpha;
    lap('overrides');
    // Unterebene hängt nur bei Unschärfe/Schatten/Kontur von der Maske ab
    const bg = m.bg;
    const needsAlpha = bg.mode === 'blur' || bg.shadow || bg.outline;
    const underKey = (needsAlpha ? alphaKey : state.imageVer) + '|' + pick(bg, FG_KEYS, true) + '|' + state.bgImageVer;
    if (state.underKey !== underKey) { state.under = IP.renderUnder(image, w, h, alpha, bg, state.bgImage); state.underKey = underKey; }
    lap('under');
    const fgKey = (bg.decontaminate ? alphaKey : state.imageVer) + '|' + pick(bg, FG_KEYS, false);
    if (state.fgKey !== fgKey) { state.fg = IP.renderForeground(image, w, h, alpha, bg); state.fgKey = fgKey; }
    lap('fg');
    const result = new Uint8ClampedArray(N * 4);
    IP.composite(state.fg, alpha, state.under, result, w, null);
    lap('composite');
    const alphaU8 = new Uint8Array(N);
    for (let i = 0; i < N; i++) alphaU8[i] = alpha[i] * 255 + 0.5;
    // Kopien für das Hauptfenster (Pinsel-Schnellpfad); der Worker behält seine Zwischenspeicher
    const msg = { gen: m.gen, result, alphaU8, timings: tm, cacheKey: refKey + '#' + state.fgKey + '#' + state.underKey };
    const transfer = [result.buffer, alphaU8.buffer];
    if (m.wantCaches !== msg.cacheKey) {
      msg.refined = Float32Array.from(state.refined); msg.fg = new Uint8ClampedArray(state.fg); msg.under = new Uint8ClampedArray(state.under);
      transfer.push(msg.refined.buffer, msg.fg.buffer, msg.under.buffer);
    }
    self.postMessage(msg, transfer);
  } catch (err) {
    self.postMessage({ gen: m.gen, error: String((err && err.stack) || err) });
  }
};
