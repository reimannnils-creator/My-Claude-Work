/* PixelKlar – Bildverarbeitung (läuft im Hauptfenster und in Workern).
 *
 * Konventionen: Bilder sind RGBA-Uint8ClampedArray (4 Byte/Pixel, Alpha wird ignoriert),
 * Masken sind Float32Array (0..1) oder Uint8Array (0..255), jeweils w*h Einträge.
 */
'use strict';
var IP = (function () {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ------------------------------------------------------------------ Weichzeichnen
  /** Kastenfilter (Fenster 2r+1), separierbar mit gleitender Summe, Rand wird wiederholt. */
  function boxBlur(src, w, h, r, out) {
    r = Math.round(r);
    out = out || new Float32Array(w * h);
    if (r < 1) { out.set(src); return out; }
    const tmp = new Float32Array(w * h);
    const inv = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) {
      const o = y * w;
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[o + clamp(i, 0, w - 1)];
      for (let x = 0; x < w; x++) {
        tmp[o + x] = s * inv;
        const a = x + r + 1, b = x - r;
        s += src[o + (a < w ? a : w - 1)] - src[o + (b > 0 ? b : 0)];
      }
    }
    const cs = new Float64Array(w);
    for (let i = -r; i <= r; i++) {
      const o = clamp(i, 0, h - 1) * w;
      for (let x = 0; x < w; x++) cs[x] += tmp[o + x];
    }
    for (let y = 0; y < h; y++) {
      const o = y * w;
      for (let x = 0; x < w; x++) out[o + x] = cs[x] * inv;
      const a = Math.min(y + r + 1, h - 1) * w, b = Math.max(y - r, 0) * w;
      for (let x = 0; x < w; x++) cs[x] += tmp[a + x] - tmp[b + x];
    }
    return out;
  }

  function boxesForGauss(sigma, n) {
    const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
    let wl = Math.floor(wIdeal);
    if (wl % 2 === 0) wl--;
    const wu = wl + 2;
    const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
    const r = [];
    for (let i = 0; i < n; i++) r.push(((i < m ? wl : wu) - 1) / 2);
    return r;
  }

  /** Gauß-Näherung über drei Kastenfilter – Laufzeit unabhängig vom Radius. */
  function gauss(src, w, h, sigma) {
    if (sigma < 0.35) return Float32Array.from(src);
    let a = src;
    for (const r of boxesForGauss(sigma, 3)) a = boxBlur(a, w, h, r);
    return a === src ? Float32Array.from(src) : a;
  }

  // ------------------------------------------------------------------ Skalieren
  const contribCache = new Map();
  function contribs(sn, dn) {
    const key = sn + ':' + dn;
    if (contribCache.has(key)) return contribCache.get(key);
    const scale = sn / dn, support = Math.max(1, scale);
    const list = new Array(dn);
    for (let i = 0; i < dn; i++) {
      const c = (i + 0.5) * scale;
      const lo = Math.max(0, Math.floor(c - support)), hi = Math.min(sn - 1, Math.ceil(c + support));
      const idx = [], wt = [];
      let sum = 0;
      for (let j = lo; j <= hi; j++) {
        const x = Math.abs((j + 0.5 - c) / support);
        if (x < 1) { idx.push(j); wt.push(1 - x); sum += 1 - x; }
      }
      if (!sum) { idx.push(clamp(Math.floor(c), 0, sn - 1)); wt.push(1); sum = 1; }
      list[i] = [Int32Array.from(idx), Float32Array.from(wt, (v) => v / sum)];
    }
    if (contribCache.size > 64) contribCache.clear();
    contribCache.set(key, list);
    return list;
  }

  /** Einkanaliges Float-Bild skalieren (bilinear, beim Verkleinern geglättet). */
  function resize(src, sw, sh, dw, dh) {
    if (sw === dw && sh === dh) return Float32Array.from(src);
    const cx = contribs(sw, dw), cy = contribs(sh, dh);
    const tmp = new Float32Array(dw * sh);
    for (let y = 0; y < sh; y++) {
      const o = y * sw, t = y * dw;
      for (let x = 0; x < dw; x++) {
        const [ix, wx] = cx[x];
        let s = 0;
        for (let k = 0; k < ix.length; k++) s += src[o + ix[k]] * wx[k];
        tmp[t + x] = s;
      }
    }
    const out = new Float32Array(dw * dh);
    for (let y = 0; y < dh; y++) {
      const [iy, wy] = cy[y];
      const t = y * dw;
      for (let k = 0; k < iy.length; k++) {
        const o = iy[k] * dw, wk = wy[k];
        for (let x = 0; x < dw; x++) out[t + x] += tmp[o + x] * wk;
      }
    }
    return out;
  }

  /** RGBA → drei Float-Ebenen (0..1), optional verkleinert. */
  function planes(rgba, w, h, dw, dh) {
    const N = w * h, R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N);
    for (let i = 0, j = 0; i < N; i++, j += 4) {
      R[i] = rgba[j] / 255; G[i] = rgba[j + 1] / 255; B[i] = rgba[j + 2] / 255;
    }
    if (dw && (dw !== w || dh !== h)) return [resize(R, w, h, dw, dh), resize(G, w, h, dw, dh), resize(B, w, h, dw, dh)];
    return [R, G, B];
  }

  function smallSize(w, h, maxSide) {
    const s = Math.max(1, Math.max(w, h) / maxSide);
    return [Math.max(1, Math.round(w / s)), Math.max(1, Math.round(h / s)), s];
  }

  /** Schnelles Verkleinern per Flächenmittel direkt aus RGBA (ein Durchlauf) → drei Float-Ebenen 0..1. */
  function downRGBA(rgba, w, h, sw, sh) {
    if (sw === w && sh === h) return planes(rgba, w, h);
    const M = sw * sh, R = new Float32Array(M), G = new Float32Array(M), B = new Float32Array(M), C = new Float32Array(M);
    const mx = new Int32Array(w);
    for (let x = 0; x < w; x++) mx[x] = Math.min(sw - 1, Math.floor((x * sw) / w));
    for (let y = 0; y < h; y++) {
      const o = Math.min(sh - 1, Math.floor((y * sh) / h)) * sw;
      for (let x = 0, j = y * w * 4; x < w; x++, j += 4) {
        const k = o + mx[x];
        R[k] += rgba[j]; G[k] += rgba[j + 1]; B[k] += rgba[j + 2]; C[k]++;
      }
    }
    for (let k = 0; k < M; k++) { const f = 1 / (255 * C[k]); R[k] *= f; G[k] *= f; B[k] *= f; }
    return [R, G, B];
  }

  /** Schnelles Verkleinern einer Float-Ebene per Flächenmittel. */
  function downF32(src, w, h, sw, sh) {
    if (sw === w && sh === h) return Float32Array.from(src);
    const M = sw * sh, out = new Float32Array(M), C = new Float32Array(M), mx = new Int32Array(w);
    for (let x = 0; x < w; x++) mx[x] = Math.min(sw - 1, Math.floor((x * sw) / w));
    for (let y = 0; y < h; y++) {
      const o = Math.min(sh - 1, Math.floor((y * sh) / h)) * sw, r = y * w;
      for (let x = 0; x < w; x++) { const k = o + mx[x]; out[k] += src[r + x]; C[k]++; }
    }
    for (let k = 0; k < M; k++) out[k] /= C[k];
    return out;
  }

  /** Abbildungstabellen für bilineares Hochskalieren (je Spalte/Zeile: Index links/rechts + Gewicht). */
  function upMap(n, sn) {
    const i0 = new Int32Array(n), i1 = new Int32Array(n), f = new Float32Array(n), k = sn / n;
    for (let x = 0; x < n; x++) {
      let fx = (x + 0.5) * k - 0.5;
      if (fx < 0) fx = 0; if (fx > sn - 1) fx = sn - 1;
      const a = Math.floor(fx);
      i0[x] = a; i1[x] = Math.min(a + 1, sn - 1); f[x] = fx - a;
    }
    return [i0, i1, f];
  }

  /** Mehrere kleine Ebenen bilinear auf w×h hochskalieren und je Pixel an fn(i, werte...) geben. */
  function forEachUp(maps, sw, sh, w, h, fn) {
    const [x0, x1, fx] = upMap(w, sw), [y0, y1, fy] = upMap(h, sh);
    const n = maps.length, vals = new Float32Array(n);
    for (let y = 0; y < h; y++) {
      const ra = y0[y] * sw, rb = y1[y] * sw, ay = fy[y];
      for (let x = 0; x < w; x++) {
        const a = x0[x], b = x1[x], ax = fx[x];
        for (let c = 0; c < n; c++) {
          const m = maps[c];
          const top = m[ra + a] + (m[ra + b] - m[ra + a]) * ax;
          vals[c] = top + (m[rb + a] + (m[rb + b] - m[rb + a]) * ax - top) * ay;
        }
        fn(y * w + x, vals);
      }
    }
  }

  /** Bilineares Abtasten einer kleinen Ebene an Gleitkommakoordinaten. */
  function sample(m, mw, mh, fx, fy) {
    fx = clamp(fx, 0, mw - 1); fy = clamp(fy, 0, mh - 1);
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const x1 = Math.min(x0 + 1, mw - 1), y1 = Math.min(y0 + 1, mh - 1);
    const ax = fx - x0, ay = fy - y0;
    const a = m[y0 * mw + x0], b = m[y0 * mw + x1], c = m[y1 * mw + x0], d = m[y1 * mw + x1];
    return (a + (b - a) * ax) * (1 - ay) + (c + (d - c) * ax) * ay;
  }

  // ------------------------------------------------------------------ Morphologie
  /** Euklidische Distanztransformation (Felzenszwalb): Abstand jedes Pixels zum nächsten Merkmalspixel. */
  function edt(feature, w, h) {
    const INF = 1e20, N = w * h;
    const n = Math.max(w, h);
    const f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
    const dt1 = (len) => {
      let k = 0;
      v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) {
        let s;
        for (;;) {
          const p = v[k];
          s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p);
          if (s <= z[k]) { k--; if (k < 0) { k = 0; break; } } else break;
        }
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < len; q++) {
        while (z[k + 1] < q) k++;
        const p = v[k];
        d[q] = (q - p) * (q - p) + f[p];
      }
    };
    // 1) Zeilen
    const g = new Float32Array(N);
    for (let y = 0; y < h; y++) {
      const o = y * w;
      for (let x = 0; x < w; x++) f[x] = feature[o + x] ? 0 : INF;
      dt1(w);
      for (let x = 0; x < w; x++) g[o + x] = d[x];
    }
    // 2) Spalten über transponierte Kopie (blockweise transponieren)
    const t = new Float32Array(N), B = 64;
    for (let by = 0; by < h; by += B) for (let bx = 0; bx < w; bx += B) {
      const ye = Math.min(by + B, h), xe = Math.min(bx + B, w);
      for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) t[x * h + y] = g[y * w + x];
    }
    for (let x = 0; x < w; x++) {
      const o = x * h;
      for (let y = 0; y < h; y++) f[y] = t[o + y];
      dt1(h);
      for (let y = 0; y < h; y++) t[o + y] = d[y];
    }
    for (let bx = 0; bx < w; bx += B) for (let by = 0; by < h; by += B) {
      const ye = Math.min(by + B, h), xe = Math.min(bx + B, w);
      for (let x = bx; x < xe; x++) for (let y = by; y < ye; y++) g[y * w + x] = Math.sqrt(t[x * h + y]);
    }
    return g;
  }

  /** Quadratischer Max-/Min-Filter (van Herk / Gil-Werman), O(N) unabhängig vom Radius. */
  function rankFilter(src, w, h, r, isMax) {
    if (r < 1) return Float32Array.from(src);
    const k = 2 * r + 1;
    const op = isMax ? Math.max : Math.min;
    const pad = isMax ? -Infinity : Infinity;
    const pass = (inp, out, len, count, stride, step) => {
      const n = len + 2 * r;
      const buf = new Float32Array(n + k), gL = new Float32Array(n + k), hR = new Float32Array(n + k);
      for (let c = 0; c < count; c++) {
        const base = c * stride;
        for (let i = 0; i < n + k; i++) {
          const j = i - r;
          buf[i] = j >= 0 && j < len ? inp[base + j * step] : pad;
        }
        for (let i = 0; i < n + k; i++) gL[i] = i % k === 0 ? buf[i] : op(gL[i - 1], buf[i]);
        for (let i = n + k - 1; i >= 0; i--) hR[i] = i % k === k - 1 || i === n + k - 1 ? buf[i] : op(hR[i + 1], buf[i]);
        for (let j = 0; j < len; j++) out[base + j * step] = op(hR[j], gL[j + k - 1]);
      }
    };
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    pass(src, tmp, w, h, w, 1);
    // vertikal: Spalten
    const col = new Float32Array(h), colOut = new Float32Array(h);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) col[y] = tmp[y * w + x];
      pass(col, colOut, h, 1, 0, 1);
      for (let y = 0; y < h; y++) out[y * w + x] = colOut[y];
    }
    return out;
  }

  /** Maske kreisförmig erweitern (px > 0) oder schrumpfen (px < 0). */
  function shiftMask(alpha, w, h, px) {
    if (!px) return alpha;
    const N = w * h, out = new Float32Array(N);
    if (px > 0) {
      const fg = new Uint8Array(N);
      for (let i = 0; i < N; i++) fg[i] = alpha[i] > 0.5 ? 1 : 0;
      const d = edt(fg, w, h);
      for (let i = 0; i < N; i++) out[i] = Math.max(alpha[i], clamp(px + 0.5 - d[i], 0, 1));
    } else {
      const bg = new Uint8Array(N);
      for (let i = 0; i < N; i++) bg[i] = alpha[i] <= 0.5 ? 1 : 0;
      const d = edt(bg, w, h);
      for (let i = 0; i < N; i++) out[i] = Math.min(alpha[i], clamp(d[i] + px + 0.5, 0, 1));
    }
    return out;
  }

  // ------------------------------------------------------------------ Zusammenhangskomponenten
  function components(bin, w, h) {
    const N = w * h, labels = new Int32Array(N), parent = [0];
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); };
    let next = 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!bin[i]) continue;
        let l = 0;
        const nb = [];
        if (x > 0 && bin[i - 1]) nb.push(labels[i - 1]);
        if (y > 0) {
          const o = i - w;
          if (bin[o]) nb.push(labels[o]);
          if (x > 0 && bin[o - 1]) nb.push(labels[o - 1]);
          if (x < w - 1 && bin[o + 1]) nb.push(labels[o + 1]);
        }
        if (nb.length) {
          l = nb[0];
          for (let k = 1; k < nb.length; k++) { if (nb[k] < l) l = nb[k]; }
          for (const n of nb) union(l, n);
        } else { l = next++; parent.push(l); }
        labels[i] = l;
      }
    }
    const remap = new Int32Array(next);
    let count = 0;
    for (let l = 1; l < next; l++) { const r = find(l); remap[l] = r === l ? ++count : 0; }
    for (let l = 1; l < next; l++) if (!remap[l]) remap[l] = remap[find(l)];
    const area = new Float64Array(count + 1), border = new Uint8Array(count + 1);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!labels[i]) continue;
        const l = remap[labels[i]];
        labels[i] = l;
        area[l]++;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border[l] = 1;
      }
    }
    return { labels, count, area, border };
  }

  function removeIslands(alpha, w, h, minArea, keepLargest) {
    const N = w * h, bin = new Uint8Array(N);
    for (let i = 0; i < N; i++) bin[i] = alpha[i] > 0.5 ? 1 : 0;
    const c = components(bin, w, h);
    if (c.count <= 1 && !keepLargest) return alpha;
    if (c.count === 0) return alpha;
    const keep = new Uint8Array(c.count + 1);
    if (keepLargest) {
      let best = 1;
      for (let l = 2; l <= c.count; l++) if (c.area[l] > c.area[best]) best = l;
      keep[best] = 1;
    } else {
      for (let l = 1; l <= c.count; l++) keep[l] = c.area[l] >= minArea ? 1 : 0;
    }
    const rem = new Float32Array(N);
    let any = false;
    for (let i = 0; i < N; i++) if (c.labels[i] && !keep[c.labels[i]]) { rem[i] = 1; any = true; }
    if (!any) return alpha;
    const remD = rankFilter(rem, w, h, 2, true);
    const out = Float32Array.from(alpha);
    for (let i = 0; i < N; i++) {
      const kept = c.labels[i] && keep[c.labels[i]];
      if (remD[i] > 0 && !kept) out[i] = 0;
    }
    return out;
  }

  function fillHoles(alpha, w, h, maxArea) {
    const N = w * h, bin = new Uint8Array(N);
    for (let i = 0; i < N; i++) bin[i] = alpha[i] <= 0.5 ? 1 : 0;
    const c = components(bin, w, h);
    let out = null;
    for (let i = 0; i < N; i++) {
      const l = c.labels[i];
      if (l && !c.border[l] && c.area[l] <= maxArea) { if (!out) out = Float32Array.from(alpha); out[i] = 1; }
    }
    return out || alpha;
  }

  // ------------------------------------------------------------------ Geführter Filter
  function guidedCoeffs(Ir, Ig, Ib, p, w, h, r, eps) {
    const N = w * h;
    const B = (a) => boxBlur(a, w, h, r);
    const mul = (a, b) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] * b[i]; return o; };
    const mr = B(Ir), mg = B(Ig), mb = B(Ib), mp = B(p);
    const mrp = B(mul(Ir, p)), mgp = B(mul(Ig, p)), mbp = B(mul(Ib, p));
    const rr = B(mul(Ir, Ir)), rg = B(mul(Ir, Ig)), rb = B(mul(Ir, Ib));
    const gg = B(mul(Ig, Ig)), gb = B(mul(Ig, Ib)), bb = B(mul(Ib, Ib));
    const ar = new Float32Array(N), ag = new Float32Array(N), ab = new Float32Array(N), bc = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const R = mr[i], G = mg[i], Bv = mb[i], P = mp[i];
      const cr = mrp[i] - R * P, cg = mgp[i] - G * P, cb = mbp[i] - Bv * P;
      const vrr = rr[i] - R * R + eps, vrg = rg[i] - R * G, vrb = rb[i] - R * Bv;
      const vgg = gg[i] - G * G + eps, vgb = gb[i] - G * Bv, vbb = bb[i] - Bv * Bv + eps;
      const irr = vgg * vbb - vgb * vgb, irg = vgb * vrb - vrg * vbb, irb = vrg * vgb - vgg * vrb;
      const igg = vrr * vbb - vrb * vrb, igb = vrb * vrg - vrr * vgb, ibb = vrr * vgg - vrg * vrg;
      let det = vrr * irr + vrg * irg + vrb * irb;
      if (Math.abs(det) < 1e-12) det = 1e-12;
      const a0 = (irr * cr + irg * cg + irb * cb) / det;
      const a1 = (irg * cr + igg * cg + igb * cb) / det;
      const a2 = (irb * cr + igb * cg + ibb * cb) / det;
      ar[i] = a0; ag[i] = a1; ab[i] = a2;
      bc[i] = P - a0 * R - a1 * G - a2 * Bv;
    }
    return [B(ar), B(ag), B(ab), B(bc)];
  }

  /** Kantenverfeinerung: Koeffizienten verkleinert, Anwendung nur im Kantenband in voller Auflösung. */
  function edgeRefine(rgba, w, h, alpha, radius, eps) {
    const [sw, sh, s] = smallSize(w, h, 1024);
    const [Ir, Ig, Ib] = downRGBA(rgba, w, h, sw, sh);
    const as = s > 1 ? downF32(alpha, w, h, sw, sh) : alpha;
    const rs = Math.max(1, Math.round(radius / s));
    const [ar, ag, ab, bc] = guidedCoeffs(Ir, Ig, Ib, as, sw, sh, rs, eps);
    const Ns = sw * sh, bin = new Float32Array(Ns);
    for (let i = 0; i < Ns; i++) bin[i] = as[i] > 0.5 ? 1 : 0;
    const dil = rankFilter(bin, sw, sh, rs + 1, true), ero = rankFilter(bin, sw, sh, rs + 1, false);
    const band = new Float32Array(Ns);
    for (let i = 0; i < Ns; i++) band[i] = dil[i] !== ero[i] || (as[i] > 0.02 && as[i] < 0.98) ? 1 : 0;
    const wt = gauss(band, sw, sh, Math.max(1, rs / 2));
    // aktive Zellen: Gewicht > 0 in der Zelle oder ihren Nachbarn
    const act = new Uint8Array(Ns);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const i = y * sw + x;
      wt[i] = Math.min(1, wt[i] * 2);
    }
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      if (wt[y * sw + x] <= 1e-3) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < sh && xx >= 0 && xx < sw) act[yy * sw + xx] = 1;
      }
    }
    const out = Float32Array.from(alpha);
    const [x0, x1, fx] = upMap(w, sw), [y0, y1, fy] = upMap(h, sh);
    const lerp = (m, ra, rb, a, b, ax, ay) => { const t = m[ra + a] + (m[ra + b] - m[ra + a]) * ax; return t + (m[rb + a] + (m[rb + b] - m[rb + a]) * ax - t) * ay; };
    for (let y = 0; y < h; y++) {
      const ra = y0[y] * sw, rb = y1[y] * sw, ay = fy[y];
      for (let x = 0; x < w; x++) {
        const a = x0[x];
        if (!act[ra + a]) continue;
        const b = x1[x], ax = fx[x];
        const wk = lerp(wt, ra, rb, a, b, ax, ay);
        if (wk <= 1e-3) continue;
        const i = y * w + x, j = i * 4;
        const q = lerp(ar, ra, rb, a, b, ax, ay) * rgba[j] / 255 + lerp(ag, ra, rb, a, b, ax, ay) * rgba[j + 1] / 255 +
          lerp(ab, ra, rb, a, b, ax, ay) * rgba[j + 2] / 255 + lerp(bc, ra, rb, a, b, ax, ay);
        out[i] = alpha[i] * (1 - wk) + (q < 0 ? 0 : q > 1 ? 1 : q) * wk;
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ Maske verfeinern
  const MASK_DEFAULTS = {
    invert: false, edge_refine: true, edge_radius: 6, edge_eps: 0.0008,
    black_point: 0, white_point: 1, gamma: 1, binarize: false, threshold: 0.5, smooth_contour: 0,
    remove_islands: 0, fill_holes: 0, keep_largest: false, shift: 0, feather: 0,
  };

  function refineAlpha(raw, rgba, w, h, p) {
    const N = w * h;
    let a = Float32Array.from(raw);
    if (p.invert) for (let i = 0; i < N; i++) a[i] = 1 - a[i];
    if (p.edge_refine && rgba && p.edge_radius > 0) a = edgeRefine(rgba, w, h, a, p.edge_radius, p.edge_eps);
    const bp = clamp(p.black_point, 0, 0.99), wp = clamp(p.white_point, bp + 0.01, 1);
    const g = Math.abs(p.gamma - 1) > 1e-3 ? 1 / Math.max(p.gamma, 0.05) : 1;
    for (let i = 0; i < N; i++) {
      let v = clamp((a[i] - bp) / (wp - bp), 0, 1);
      if (g !== 1) v = Math.pow(v, g);
      if (p.binarize) v = v >= p.threshold ? 1 : 0;
      a[i] = v;
    }
    if (p.smooth_contour > 0) {
      const b = gauss(a, w, h, p.smooth_contour), k = 2.5 * p.smooth_contour;
      for (let i = 0; i < N; i++) a[i] = clamp((b[i] - 0.5) * k + 0.5, 0, 1);
    }
    if (p.keep_largest || p.remove_islands > 0) a = removeIslands(a, w, h, (N * p.remove_islands) / 100, p.keep_largest);
    if (p.fill_holes > 0) a = fillHoles(a, w, h, (N * p.fill_holes) / 100);
    if (p.shift) a = shiftMask(a, w, h, Math.round(p.shift));
    if (p.feather > 0) a = gauss(a, w, h, p.feather);
    for (let i = 0; i < N; i++) a[i] = clamp(a[i], 0, 1);
    return a;
  }

  /** Pinselkorrekturen anwenden (optional nur für einen Ausschnitt). */
  function applyOverrides(base, keep, drop, w, rect) {
    if (!rect) {
      const N = base.length, out = new Float32Array(N);
      for (let i = 0; i < N; i++) out[i] = Math.max(base[i] * (1 - drop[i] / 255), keep[i] / 255);
      return out;
    }
    const [x0, y0, x1, y1] = rect, rw = x1 - x0, out = new Float32Array(rw * (y1 - y0));
    for (let y = y0; y < y1; y++) {
      for (let x = x0, o = (y - y0) * rw, i = y * w + x0; x < x1; x++, o++, i++) {
        out[o] = Math.max(base[i] * (1 - drop[i] / 255), keep[i] / 255);
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ Hintergrund & Effekte
  const BG_DEFAULTS = {
    mode: 'transparent', color: '#ffffff', color2: '#3c6edc', gradient_type: 'linear', gradient_angle: 90,
    blur_radius: 25, bg_brightness: 0, bg_saturation: 100, image_fit: 'cover',
    fg_brightness: 0, fg_contrast: 0, fg_saturation: 0, decontaminate: true, decontam_radius: 0,
    shadow: false, shadow_type: 'drop', shadow_color: '#000000', shadow_opacity: 50, shadow_blur: 18,
    shadow_x: 12, shadow_y: 12, shadow_squash: 20,
    outline: false, outline_width: 12, outline_color: '#ffffff', outline_opacity: 100, outline_soft: 1,
  };

  const hex = (c) => { const v = parseInt(c.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

  /** Helligkeit/Kontrast/Sättigung (-100..100) auf RGBA anwenden → neue Kopie. */
  function adjustColors(rgba, brightness, contrast, saturation) {
    const out = new Uint8ClampedArray(rgba);
    if (!brightness && !contrast && !saturation) return out;
    const f = contrast >= 0 ? 1 + contrast / 100 : 1 / (1 - contrast / 100);
    const lut = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) lut[v] = Math.round(((v / 255 - 0.5) * f + 0.5 + brightness / 200) * 255);
    const sf = 1 + saturation / 100;
    for (let j = 0; j < out.length; j += 4) {
      let r = out[j], g = out[j + 1], b = out[j + 2];
      if (saturation) {
        const gr = 0.299 * r + 0.587 * g + 0.114 * b;
        r = gr + (r - gr) * sf; g = gr + (g - gr) * sf; b = gr + (b - gr) * sf;
      }
      out[j] = lut[clamp(Math.round(r), 0, 255)];
      out[j + 1] = lut[clamp(Math.round(g), 0, 255)];
      out[j + 2] = lut[clamp(Math.round(b), 0, 255)];
    }
    return out;
  }

  /** Blur-Fusion-Vordergrundschätzung: entfernt Hintergrundfarbe aus halbtransparenten Kanten. */
  function estimateForeground(rgba, w, h, alpha, radius) {
    const N = w * h;
    let any = false;
    for (let i = 0; i < N; i++) if (alpha[i] > 0.004 && alpha[i] < 0.996) { any = true; break; }
    if (!any) return rgba;
    if (!radius) radius = clamp(Math.round(Math.max(w, h) / 12), 15, 301);
    const [sw, sh, s] = smallSize(w, h, 1280);
    const I = downRGBA(rgba, w, h, sw, sh);
    const A = s > 1 ? downF32(alpha, w, h, sw, sh) : alpha;
    const Ns = sw * sh;
    const blur = (x, r) => boxBlur(x, sw, sh, Math.max(1, Math.round(r / s / 2)));
    const step = (F, B, r) => {
      const ba = blur(A, r), bF = [], bB = [], Fn = [];
      const ia = new Float32Array(Ns);
      for (let i = 0; i < Ns; i++) ia[i] = 1 - A[i];
      const bia = blur(ia, r);
      for (let c = 0; c < 3; c++) {
        const fa = new Float32Array(Ns), bb = new Float32Array(Ns);
        for (let i = 0; i < Ns; i++) { fa[i] = F[c][i] * A[i]; bb[i] = B[c][i] * ia[i]; }
        const x = blur(fa, r), y = blur(bb, r);
        for (let i = 0; i < Ns; i++) { x[i] /= ba[i] + 1e-5; y[i] /= bia[i] + 1e-5; }
        const fn = new Float32Array(Ns);
        for (let i = 0; i < Ns; i++) {
          const a = A[i];
          fn[i] = clamp(x[i] + a * (I[c][i] - a * x[i] - (1 - a) * y[i]), 0, 1);
        }
        bF.push(x); bB.push(y); Fn.push(fn);
      }
      return [Fn, bF, bB];
    };
    const [F1, , bB1] = step(I, I, radius);
    const [, bF, bB] = step(F1, bB1, Math.max(3, radius / 15));
    const out = new Uint8ClampedArray(rgba);
    const [x0, x1, fxs] = upMap(w, sw), [y0, y1, fys] = upMap(h, sh);
    for (let y = 0; y < h; y++) {
      const ra = y0[y] * sw, rb = y1[y] * sw, ay = fys[y];
      for (let x = 0; x < w; x++) {
        const i = y * w + x, a = alpha[i];
        if (a <= 0.004 || a >= 0.996) continue;
        const xa = x0[x], xb = x1[x], ax = fxs[x];
        for (let c = 0; c < 3; c++) {
          const mF = bF[c], mB = bB[c];
          let t = mF[ra + xa] + (mF[ra + xb] - mF[ra + xa]) * ax;
          const f = t + (mF[rb + xa] + (mF[rb + xb] - mF[rb + xa]) * ax - t) * ay;
          t = mB[ra + xa] + (mB[ra + xb] - mB[ra + xa]) * ax;
          const bb = t + (mB[rb + xa] + (mB[rb + xb] - mB[rb + xa]) * ax - t) * ay;
          const v = f + a * (rgba[i * 4 + c] / 255 - a * f - (1 - a) * bb);
          out[i * 4 + c] = (v < 0 ? 0 : v > 1 ? 1 : v) * 255 + 0.5;
        }
      }
    }
    return out;
  }

  /** Hintergrundebene als RGBA (A=255) oder null für Transparenz. bgImage: bereits eingepasstes RGBA. */
  function makeBackground(rgba, w, h, alpha, p, bgImage) {
    const N = w * h;
    let out = null;
    if (p.mode === 'transparent') return null;
    if (p.mode === 'color' || (p.mode === 'image' && !bgImage)) {
      const [r, g, b] = p.mode === 'color' ? hex(p.color) : [128, 128, 128];
      out = new Uint8ClampedArray(N * 4);
      for (let j = 0; j < out.length; j += 4) { out[j] = r; out[j + 1] = g; out[j + 2] = b; out[j + 3] = 255; }
      return out;
    }
    if (p.mode === 'gradient') {
      const c1 = hex(p.color), c2 = hex(p.color2);
      out = new Uint8ClampedArray(N * 4);
      const rad = (p.gradient_angle * Math.PI) / 180, dx = Math.cos(rad), dy = Math.sin(rad);
      const cx = (w - 1) / 2, cy = (h - 1) / 2, dmax = Math.max(1, Math.hypot(cx, cy));
      const corners = [0, w * dx, h * dy, w * dx + h * dy];
      const pmin = Math.min(...corners), pmax = Math.max(...corners);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const t = p.gradient_type === 'radial' ? Math.hypot(x - cx, y - cy) / dmax : (x * dx + y * dy - pmin) / Math.max(1, pmax - pmin);
          const j = (y * w + x) * 4, tt = clamp(t, 0, 1);
          out[j] = c1[0] + (c2[0] - c1[0]) * tt; out[j + 1] = c1[1] + (c2[1] - c1[1]) * tt;
          out[j + 2] = c1[2] + (c2[2] - c1[2]) * tt; out[j + 3] = 255;
        }
      }
      return out;
    }
    if (p.mode === 'blur') {
      const sigma = Math.max(0.5, p.blur_radius), f = Math.max(1, sigma / 6);
      const sw = Math.max(1, Math.round(w / f)), sh = Math.max(1, Math.round(h / f));
      const I = downRGBA(rgba, w, h, sw, sh);
      const inv = downF32(alpha, w, h, sw, sh);
      for (let i = 0; i < inv.length; i++) inv[i] = 1 - inv[i];
      const den = gauss(inv, sw, sh, sigma / f);
      const res = [];
      for (let c = 0; c < 3; c++) {
        const num = new Float32Array(sw * sh);
        for (let i = 0; i < num.length; i++) num[i] = I[c][i] * inv[i];
        const nb = gauss(num, sw, sh, sigma / f), plain = gauss(I[c], sw, sh, sigma / f);
        for (let i = 0; i < nb.length; i++) nb[i] = den[i] > 1e-2 ? nb[i] / den[i] : plain[i];
        res.push(nb);
      }
      out = new Uint8ClampedArray(N * 4);
      forEachUp(res, sw, sh, w, h, (i, v) => { const j = i * 4; out[j] = v[0] * 255; out[j + 1] = v[1] * 255; out[j + 2] = v[2] * 255; out[j + 3] = 255; });
    } else if (p.mode === 'grayscale') {
      out = new Uint8ClampedArray(N * 4);
      for (let j = 0; j < out.length; j += 4) {
        const g = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
        out[j] = out[j + 1] = out[j + 2] = g; out[j + 3] = 255;
      }
    } else if (p.mode === 'image') {
      out = new Uint8ClampedArray(bgImage);
    } else {
      out = new Uint8ClampedArray(rgba);
      for (let j = 3; j < out.length; j += 4) out[j] = 255;
    }
    if (p.bg_brightness || p.bg_saturation !== 100) out = adjustColors(out, p.bg_brightness, 0, p.bg_saturation - 100);
    return out;
  }

  function overColor(under, layerA, color) {
    const [r, g, b] = color;
    for (let i = 0, j = 0; i < layerA.length; i++, j += 4) {
      const ta = layerA[i];
      if (ta <= 0) continue;
      const ua = under[j + 3] / 255, oa = ta + ua * (1 - ta), wt = ta / oa;
      under[j] = r * wt + under[j] * (1 - wt);
      under[j + 1] = g * wt + under[j + 1] * (1 - wt);
      under[j + 2] = b * wt + under[j + 2] * (1 - wt);
      under[j + 3] = oa * 255;
    }
  }

  function outlineAlpha(alpha, w, h, width, soft) {
    const N = w * h, fg = new Uint8Array(N);
    for (let i = 0; i < N; i++) fg[i] = alpha[i] > 0.5 ? 1 : 0;
    const d = edt(fg, w, h);
    let ol = new Float32Array(N);
    for (let i = 0; i < N; i++) ol[i] = clamp(width + 0.5 - d[i], 0, 1);
    if (soft > 0) ol = soft <= 2 ? softSmall(ol, w, h, soft) : gauss(ol, w, h, soft);
    for (let i = 0; i < N; i++) ol[i] = Math.max(ol[i], alpha[i]);
    return ol;
  }

  /** Schattenebene; weiche Schatten werden verkleinert berechnet. Rückgabe: [ebene, sw, sh]. */
  function shadowLayer(sil, w, h, p) {
    const f = Math.max(1, Math.min(8, p.shadow_blur / 6));
    const sw = Math.max(1, Math.round(w / f)), sh = Math.max(1, Math.round(h / f));
    const kx = sw / w, ky = sh / h;
    const src = f > 1 ? downF32(sil, w, h, sw, sh) : sil;
    const out = new Float32Array(sw * sh);
    if (p.shadow_type === 'floor') {
      let bottom = -1;
      for (let y = sh - 1; y >= 0 && bottom < 0; y--) {
        for (let x = 0; x < sw; x++) if (src[y * sw + x] > 0.5) { bottom = y; break; }
      }
      if (bottom < 0) return [out, sw, sh];
      const squash = Math.max(0.02, p.shadow_squash / 100), shear = p.shadow_x / 100, dy = p.shadow_y * ky;
      for (let y = 0; y < sh; y++) {
        const sy = bottom + (y - bottom - dy) / squash;
        if (sy < 0 || sy > sh - 1) continue;
        for (let x = 0; x < sw; x++) {
          const sx = x - shear * (sy - bottom) * (kx / ky);
          if (sx < 0 || sx > sw - 1) continue;
          out[y * sw + x] = sample(src, sw, sh, sx, sy);
        }
      }
    } else {
      const dx = p.shadow_x * kx, dy = p.shadow_y * ky;
      for (let y = 0; y < sh; y++) {
        const sy = y - dy;
        if (sy < 0 || sy > sh - 1) continue;
        for (let x = 0; x < sw; x++) {
          const sx = x - dx;
          if (sx >= 0 && sx <= sw - 1) out[y * sw + x] = f > 1 ? sample(src, sw, sh, sx, sy) : src[Math.round(sy) * sw + Math.round(sx)];
        }
      }
    }
    const b = p.shadow_blur > 0 ? gauss(out, sw, sh, (p.shadow_blur / 2) * kx) : out;
    const op = p.shadow_opacity / 100;
    for (let i = 0; i < b.length; i++) b[i] = clamp(b[i] * op, 0, 1);
    return [b, sw, sh];
  }

  /** Leichter Weichzeichner für kleine Radien (wiederholter [1 2 1]-Filter). */
  function softSmall(src, w, h, sigma) {
    const passes = Math.max(1, Math.round(2 * sigma * sigma));
    let a = src, tmp = new Float32Array(w * h);
    for (let n = 0; n < passes; n++) {
      const out = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        const o = y * w;
        for (let x = 0; x < w; x++) tmp[o + x] = (a[o + (x > 0 ? x - 1 : 0)] + 2 * a[o + x] + a[o + (x < w - 1 ? x + 1 : x)]) * 0.25;
      }
      for (let y = 0; y < h; y++) {
        const o = y * w, up = (y > 0 ? y - 1 : 0) * w, dn = (y < h - 1 ? y + 1 : y) * w;
        for (let x = 0; x < w; x++) out[o + x] = (tmp[up + x] + 2 * tmp[o + x] + tmp[dn + x]) * 0.25;
      }
      a = out;
    }
    return a;
  }

  /** Alles unter dem Motiv (Hintergrund, Schatten, Kontur) als RGBA mit Deckkraft im A-Kanal. */
  function renderUnder(rgba, w, h, alpha, p, bgImage) {
    let under = makeBackground(rgba, w, h, alpha, p, bgImage);
    if (!under) under = new Uint8ClampedArray(w * h * 4);
    let sil = alpha, ol = null;
    if (p.outline && p.outline_width > 0) { ol = outlineAlpha(alpha, w, h, p.outline_width, p.outline_soft); sil = ol; }
    if (p.shadow && p.shadow_opacity > 0) {
      const [sl, sw, sh] = shadowLayer(sil, w, h, p);
      const [r, g, bl] = hex(p.shadow_color);
      forEachUp([sl], sw, sh, w, h, (i, v) => {
        const ta = v[0];
        if (ta <= 0.0005) return;
        const j = i * 4, ua = under[j + 3] / 255, oa = ta + ua * (1 - ta), wt = ta / oa;
        under[j] = r * wt + under[j] * (1 - wt); under[j + 1] = g * wt + under[j + 1] * (1 - wt);
        under[j + 2] = bl * wt + under[j + 2] * (1 - wt); under[j + 3] = oa * 255;
      });
    }
    if (ol) {
      const op = p.outline_opacity / 100;
      if (op < 1) for (let i = 0; i < ol.length; i++) ol[i] *= op;
      overColor(under, ol, hex(p.outline_color));
    }
    return under;
  }

  function renderForeground(rgba, w, h, alpha, p) {
    let fg = rgba;
    if (p.decontaminate) fg = estimateForeground(fg, w, h, alpha, p.decontam_radius);
    if (p.fg_brightness || p.fg_contrast || p.fg_saturation) fg = adjustColors(fg, p.fg_brightness, p.fg_contrast, p.fg_saturation);
    return fg === rgba ? new Uint8ClampedArray(rgba) : fg;
  }

  /** Motiv über die Unterebene legen (in out; optional nur Ausschnitt rect, alphaRect dazu passend). */
  function composite(fg, alpha, under, out, w, rect) {
    const [x0, y0, x1, y1] = rect || [0, 0, w, alpha.length / w];
    const rw = x1 - x0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x, j = i * 4;
        const a = rect ? alpha[(y - y0) * rw + (x - x0)] : alpha[i];
        const ua = under[j + 3] / 255, oa = a + ua * (1 - a);
        const wt = oa > 0 ? a / oa : 0;
        out[j] = fg[j] * wt + under[j] * (1 - wt);
        out[j + 1] = fg[j + 1] * wt + under[j + 1] * (1 - wt);
        out[j + 2] = fg[j + 2] * wt + under[j + 2] * (1 - wt);
        out[j + 3] = oa * 255 + 0.5;
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ Zuschnitt
  const CROP_DEFAULTS = { enabled: false, aspect: 'free', padding: 5, padding_px: 0, alpha_threshold: 12, align_bottom: false };

  function cropRect(alphaU8, w, h, p) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (alphaU8[y * w + x] > p.alpha_threshold) {
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return [0, 0, w, h];
    x1++; y1++;
    const pad = (Math.max(x1 - x0, y1 - y0) * p.padding) / 100 + p.padding_px;
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    if (p.aspect !== 'free') {
      let ratio;
      if (p.aspect === 'original') ratio = w / h;
      else { const [a, b] = p.aspect.split(':').map(Number); ratio = a / b; }
      const cw = x1 - x0, ch = y1 - y0;
      if (cw / ch < ratio) { const nw = ch * ratio; x0 -= (nw - cw) / 2; x1 = x0 + nw; }
      else {
        const nh = cw / ratio;
        if (p.align_bottom) y0 = y1 - nh; else { y0 -= (nh - ch) / 2; y1 = y0 + nh; }
      }
    }
    return [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)];
  }

  /** Ausschnitt kopieren; außerhalb: Rand wiederholen (deckend) oder transparent. */
  function applyCrop(rgba, w, h, rect) {
    const [x0, y0, x1, y1] = rect, cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0);
    let opaque = true;
    for (let j = 3; j < rgba.length; j += 4) if (rgba[j] !== 255) { opaque = false; break; }
    const out = new Uint8ClampedArray(cw * ch * 4);
    for (let y = 0; y < ch; y++) {
      let sy = y + y0;
      const yIn = sy >= 0 && sy < h;
      sy = clamp(sy, 0, h - 1);
      for (let x = 0; x < cw; x++) {
        let sx = x + x0;
        const inside = yIn && sx >= 0 && sx < w;
        if (!inside && !opaque) continue;
        sx = clamp(sx, 0, w - 1);
        const s = (sy * w + sx) * 4, d = (y * cw + x) * 4;
        out[d] = rgba[s]; out[d + 1] = rgba[s + 1]; out[d + 2] = rgba[s + 2]; out[d + 3] = rgba[s + 3];
      }
    }
    return [out, cw, ch];
  }

  // ------------------------------------------------------------------ Auswahl & Pinsel
  const stampCache = new Map();
  function brushStamp(r, hard) {
    const key = r + ':' + hard.toFixed(2);
    if (stampCache.has(key)) return stampCache.get(key);
    const size = 2 * r + 1, st = new Uint8Array(size * size);
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y) / r;
        let v;
        if (hard >= 0.999) v = clamp(r + 0.5 - d * r, 0, 1);
        else {
          const t = clamp((d - hard) / Math.max(1e-3, 1 - hard), 0, 1);
          v = d > 1 ? 0 : 1 - t * t * (3 - 2 * t);
        }
        st[(y + r) * size + x + r] = Math.round(v * 255);
      }
    }
    if (stampCache.size > 40) stampCache.clear();
    stampCache.set(key, st);
    return st;
  }

  /** Pinsellinie in eine Uint8-Ebene. Rückgabe: betroffenes Rechteck [x0,y0,x1,y1] oder null. */
  function stroke(layer, w, h, p0, p1, radius, hard, strength, erase) {
    const r = Math.max(1, Math.round(radius)), st = brushStamp(r, hard), size = 2 * r + 1;
    const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), step = Math.max(1, r * 0.2);
    const n = Math.max(1, Math.floor(dist / step) + 1);
    let bx0 = w, by0 = h, bx1 = 0, by1 = 0;
    for (let k = 0; k <= (dist > 0 ? n : 0); k++) {
      const t = dist > 0 ? k / n : 0;
      const cx = Math.round(p0[0] + (p1[0] - p0[0]) * t), cy = Math.round(p0[1] + (p1[1] - p0[1]) * t);
      const ix0 = Math.max(0, cx - r), iy0 = Math.max(0, cy - r), ix1 = Math.min(w, cx + r + 1), iy1 = Math.min(h, cy + r + 1);
      if (ix0 >= ix1 || iy0 >= iy1) continue;
      for (let y = iy0; y < iy1; y++) {
        for (let x = ix0; x < ix1; x++) {
          const s = st[(y - cy + r) * size + (x - cx + r)] * strength;
          const i = y * w + x;
          if (erase) { const v = 255 - s; if (layer[i] > v) layer[i] = v; } else if (layer[i] < s) layer[i] = s;
        }
      }
      if (ix0 < bx0) bx0 = ix0; if (iy0 < by0) by0 = iy0; if (ix1 > bx1) bx1 = ix1; if (iy1 > by1) by1 = iy1;
    }
    return bx0 < bx1 ? [bx0, by0, bx1, by1] : null;
  }

  /** Zauberstab: farbähnliche Pixel (maximale Kanalabweichung ≤ Toleranz). */
  function magicWand(rgba, w, h, x, y, tol, contiguous) {
    x = clamp(Math.floor(x), 0, w - 1); y = clamp(Math.floor(y), 0, h - 1);
    const N = w * h, out = new Uint8Array(N), s = (y * w + x) * 4;
    const r0 = rgba[s], g0 = rgba[s + 1], b0 = rgba[s + 2];
    const ok = (i) => { const j = i * 4; return Math.abs(rgba[j] - r0) <= tol && Math.abs(rgba[j + 1] - g0) <= tol && Math.abs(rgba[j + 2] - b0) <= tol; };
    if (!contiguous) { for (let i = 0; i < N; i++) if (ok(i)) out[i] = 255; }
    else {
      const stack = new Int32Array(N);
      let sp = 0;
      stack[sp++] = y * w + x; out[y * w + x] = 255;
      while (sp) {
        const i = stack[--sp], px = i % w, py = (i - px) / w;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = py + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx;
            if (nx < 0 || nx >= w || (!dx && !dy)) continue;
            const n = ny * w + nx;
            if (!out[n] && ok(n)) { out[n] = 255; stack[sp++] = n; }
          }
        }
      }
    }
    // Lücken schließen (1 px)
    const f = new Float32Array(N);
    for (let i = 0; i < N; i++) f[i] = out[i] / 255;
    const c = rankFilter(rankFilter(f, w, h, 1, true), w, h, 1, false);
    for (let i = 0; i < N; i++) out[i] = c[i] > 0.5 ? 255 : 0;
    return out;
  }

  /** Auswahl (Uint8) erweitern/schrumpfen. */
  function growU8(m, w, h, px) {
    if (!px) return m;
    const N = m.length, f = new Float32Array(N);
    for (let i = 0; i < N; i++) f[i] = m[i] / 255;
    const g = shiftMask(f, w, h, px), out = new Uint8Array(N);
    for (let i = 0; i < N; i++) out[i] = g[i] * 255 + 0.5;
    return out;
  }

  // ------------------------------------------------------------------ Inpainting (Hilfen)
  const INPAINT_DEFAULTS = { method: 'migan', grow: 8, feather: 6, context: 1.0, min_crop: 512, separate_regions: true };

  /** Bearbeitungsausschnitte (quadratisch, mit Umgebung) für die markierten Bereiche. */
  function inpaintRegions(mask, w, h, p) {
    const c = components(mask, w, h), boxes = [];
    if (!p.separate_regions || c.count <= 1) {
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 >= 0) boxes.push([x0, y0, x1 + 1, y1 + 1]);
    } else {
      const bb = [];
      for (let l = 0; l <= c.count; l++) bb.push([w, h, -1, -1]);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const l = c.labels[y * w + x];
        if (!l) continue;
        const b = bb[l];
        if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
      }
      for (let l = 1; l <= c.count; l++) boxes.push([bb[l][0], bb[l][1], bb[l][2] + 1, bb[l][3] + 1]);
    }
    const expand = (b) => {
      const size = Math.max(b[2] - b[0], b[3] - b[1]);
      const side = Math.min(Math.max(p.min_crop, Math.round(size * (1 + 2 * p.context))), Math.max(w, h));
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      const nx0 = clamp(Math.round(cx - side / 2), 0, Math.max(0, w - side));
      const ny0 = clamp(Math.round(cy - side / 2), 0, Math.max(0, h - side));
      return [nx0, ny0, Math.min(w, nx0 + side), Math.min(h, ny0 + side)];
    };
    let crops = boxes.map((b) => ({ r: expand(b), b }));
    let merged = true;
    while (merged && crops.length > 1) {
      merged = false;
      outer: for (let i = 0; i < crops.length; i++) {
        for (let j = i + 1; j < crops.length; j++) {
          const a = crops[i].r, b = crops[j].r;
          if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) {
            const ia = crops[i].b, ib = crops[j].b;
            const u = [Math.min(ia[0], ib[0]), Math.min(ia[1], ib[1]), Math.max(ia[2], ib[2]), Math.max(ia[3], ib[3])];
            crops[i] = { r: expand(u), b: u };
            crops.splice(j, 1);
            merged = true;
            break outer;
          }
        }
      }
    }
    return crops.map((c2) => c2.r);
  }

  /** Klassisches Füllen ohne KI: mehrstufige Diffusion (gut für kleine Flecken, Kratzer, Linien). */
  function diffusionInpaint(rgba, w, h, mask) {
    const N = w * h;
    const levels = [];
    let cw = w, ch = h, chans = planes(rgba, w, h), m = Float32Array.from(mask, (v) => (v ? 0 : 1));
    levels.push({ w: cw, h: ch, c: chans, k: m });
    while (Math.max(cw, ch) > 16) {
      const nw = Math.max(1, Math.round(cw / 2)), nh = Math.max(1, Math.round(ch / 2));
      const k2 = resize(m, cw, ch, nw, nh);
      const c2 = chans.map((c) => {
        const num = new Float32Array(cw * ch);
        for (let i = 0; i < num.length; i++) num[i] = c[i] * m[i];
        const r = resize(num, cw, ch, nw, nh);
        for (let i = 0; i < r.length; i++) r[i] = k2[i] > 1e-4 ? r[i] / k2[i] : 0;
        return r;
      });
      for (let i = 0; i < k2.length; i++) k2[i] = k2[i] > 0.999 ? 1 : k2[i] > 1e-4 ? 0.5 : 0;
      cw = nw; ch = nh; chans = c2; m = k2;
      levels.push({ w: cw, h: ch, c: chans, k: m });
    }
    let est = null;
    for (let L = levels.length - 1; L >= 0; L--) {
      const { w: lw, h: lh, c, k } = levels[L];
      const cur = c.map((x) => Float32Array.from(x));
      if (est) {
        const up = est.map((e) => resize(e, levels[L + 1].w, levels[L + 1].h, lw, lh));
        for (let ci = 0; ci < 3; ci++) for (let i = 0; i < lw * lh; i++) if (k[i] < 1) cur[ci][i] = k[i] > 0 ? cur[ci][i] * k[i] + up[ci][i] * (1 - k[i]) : up[ci][i];
      }
      const iters = L === 0 ? 60 : 30;
      for (let it = 0; it < iters; it++) {
        for (let ci = 0; ci < 3; ci++) {
          const a = cur[ci];
          for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
            const i = y * lw + x;
            if (k[i] >= 1) continue;
            let s = 0, n = 0;
            if (x > 0) { s += a[i - 1]; n++; } if (x < lw - 1) { s += a[i + 1]; n++; }
            if (y > 0) { s += a[i - lw]; n++; } if (y < lh - 1) { s += a[i + lw]; n++; }
            a[i] = s / n;
          }
        }
      }
      est = cur;
    }
    const out = new Uint8ClampedArray(rgba);
    for (let i = 0; i < N; i++) if (mask[i]) {
      out[i * 4] = est[0][i] * 255; out[i * 4 + 1] = est[1][i] * 255; out[i * 4 + 2] = est[2][i] * 255;
    }
    return out;
  }

  return {
    clamp, boxBlur, gauss, resize, planes, sample, smallSize, edt, rankFilter, shiftMask, components,
    removeIslands, fillHoles, edgeRefine, refineAlpha, applyOverrides, adjustColors, estimateForeground,
    downRGBA, downF32, upMap, forEachUp, makeBackground, renderUnder, renderForeground, composite, cropRect, applyCrop, brushStamp, stroke,
    magicWand, growU8, inpaintRegions, diffusionInpaint, outlineAlpha, hex,
    MASK_DEFAULTS, BG_DEFAULTS, CROP_DEFAULTS, INPAINT_DEFAULTS,
  };
})();
if (typeof module !== 'undefined') module.exports = IP;
