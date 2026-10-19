// Digital filters: the SOS (second-order sections) machinery the synthesizer needs.
//
// An SOS row is [b0, b1, b2, a0, a1, a2] with a0 == 1, exactly as in scipy.signal. Coefficients
// for many sections are kept in flat Float64Arrays (6 numbers per section) so the per-frame loop
// of the renderer does not allocate.

/** In-place sosfilt of buf[start:end) through `nsec` sections whose coefficients start at c[off].
 *  `z` holds two state values per section (direct form II transposed) and is updated. */
export function sosBlock(c, off, nsec, buf, start, end, z) {
  for (let s = 0; s < nsec; s++) {
    const o = off + s * 6;
    const b0 = c[o], b1 = c[o + 1], b2 = c[o + 2], a1 = c[o + 4], a2 = c[o + 5];
    let z0 = z[2 * s];
    let z1 = z[2 * s + 1];
    for (let i = start; i < end; i++) {
      const x = buf[i];
      const y = b0 * x + z0;
      z0 = b1 * x - a1 * y + z1;
      z1 = b2 * x - a2 * y;
      buf[i] = y;
    }
    z[2 * s] = z0;
    z[2 * s + 1] = z1;
  }
}

/** scipy.signal.sosfilt(sos, x) with zero initial state. `sos` is an array of rows or a flat
 *  Float64Array. Returns a new Float64Array; pass `inPlace` to overwrite `x`. */
export function sosfilt(sos, x, inPlace = false) {
  const flat = flattenSos(sos);
  const nsec = flat.length / 6;
  const y = inPlace ? x : Float64Array.from(x);
  sosBlock(flat, 0, nsec, y, 0, y.length, new Float64Array(2 * nsec));
  return y;
}

export function flattenSos(sos) {
  if (sos instanceof Float64Array) return sos;
  const flat = new Float64Array(sos.length * 6);
  sos.forEach((row, i) => flat.set(row, i * 6));
  return flat;
}

// ------------------------------------------------------------ single-section designs
/** Klatt resonator (unity gain at DC): writes one SOS row into out[off..off+6). */
export function resInto(out, off, f, bw, sr) {
  f = Math.min(Math.max(f, 30.0), 0.46 * sr);
  bw = Math.max(bw, 12.0);
  const r = Math.exp((-Math.PI * bw) / sr);
  const c = -r * r;
  const b = 2.0 * r * Math.cos((2.0 * Math.PI * f) / sr);
  const a = 1.0 - b - c;
  out[off] = a; out[off + 1] = 0; out[off + 2] = 0; out[off + 3] = 1; out[off + 4] = -b; out[off + 5] = -c;
}

/** Anti-resonator (zero pair) with unity gain at DC. */
export function antiInto(out, off, f, bw, sr) {
  f = Math.min(Math.max(f, 30.0), 0.46 * sr);
  bw = Math.max(bw, 12.0);
  const r = Math.exp((-Math.PI * bw) / sr);
  const c = -r * r;
  const b = 2.0 * r * Math.cos((2.0 * Math.PI * f) / sr);
  const a = 1.0 - b - c;
  out[off] = 1.0 / a; out[off + 1] = -b / a; out[off + 2] = -c / a; out[off + 3] = 1; out[off + 4] = 0; out[off + 5] = 0;
}

export function lowpass1Into(out, off, fc, sr) {
  const p = Math.exp((-2.0 * Math.PI * Math.min(Math.max(fc, 20.0), 0.45 * sr)) / sr);
  out[off] = 1.0 - p; out[off + 1] = 0; out[off + 2] = 0; out[off + 3] = 1; out[off + 4] = -p; out[off + 5] = 0;
}

const row = (fn) => (...args) => {
  const r = new Float64Array(6);
  fn(r, 0, ...args);
  return Array.from(r);
};
/** Array-returning variants (tests, one-off designs). */
export const res = row(resInto);
export const anti = row(antiInto);
export const lowpass1 = row(lowpass1Into);

/** One-pole DC blocker, ~45 Hz. */
export function dcblock(sr) {
  const r = Math.exp((-2.0 * Math.PI * 45.0) / sr);
  const g = (1.0 + r) / 2.0;
  return [[g, -g, 0.0, 1.0, -r, 0.0]];
}

// ------------------------------------------------------- Butterworth high-pass as SOS
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};

/**
 * scipy.signal.butter(order, wn, 'highpass', output='sos') for even `order`; `wn` is the cutoff
 * relative to Nyquist (0 < wn < 1). Analog Butterworth prototype -> highpass transform ->
 * bilinear transform (with pre-warping) -> sections ordered like scipy's zpk2sos(pairing
 * 'nearest'): the poles closest to the unit circle come last, the gain sits in the first section.
 */
export function butterHighpassSos(order, wn) {
  if (!(wn > 0 && wn < 1)) throw new Error("Wn muss zwischen 0 und 1 liegen");
  if (order % 2 !== 0 || order < 2) throw new Error("nur gerade Ordnungen werden unterstützt");
  const N = order;
  const fs2 = 4.0; // bilinear_zpk(fs=2) uses 2*fs
  const warped = 4.0 * Math.tan((Math.PI * wn) / 2.0);
  // analog lowpass prototype poles, then lowpass -> highpass: p_hp = warped / p_lp
  const pLp = [];
  for (let m = -N + 1; m < N; m += 2) {
    pLp.push([-Math.cos((Math.PI * m) / (2 * N)), -Math.sin((Math.PI * m) / (2 * N))]);
  }
  const pHp = pLp.map((p) => cdiv([warped, 0], p));
  let prodNegP = [1, 0];
  for (const p of pLp) prodNegP = cmul(prodNegP, [-p[0], -p[1]]);
  let k = cdiv([1, 0], prodNegP)[0]; // k_hp = real(prod(-z) / prod(-p)), z is empty
  // bilinear transform: zeros at s=0 map to z=1; poles (fs2 + p) / (fs2 - p)
  let prodDen = [1, 0];
  for (const p of pHp) prodDen = cmul(prodDen, [fs2 - p[0], -p[1]]);
  k *= cdiv([Math.pow(fs2, N), 0], prodDen)[0];
  const pz = pHp.map((p) => cdiv([fs2 + p[0], p[1]], [fs2 - p[0], -p[1]]));
  // one pole of each conjugate pair (positive imaginary part), as _cplxreal returns them
  let poles = pz.filter((p) => p[1] > 0).sort((a, b) => a[0] - b[0] || Math.abs(a[1]) - Math.abs(b[1]));
  const nSec = poles.length;
  const sos = new Array(nSec);
  for (let si = nSec - 1; si >= 0; si--) {
    // the "worst" remaining pole is the one closest to the unit circle
    let best = 0;
    let bestD = Infinity;
    poles.forEach((p, idx) => {
      const d = Math.abs(1 - Math.hypot(p[0], p[1]));
      if (d < bestD) { bestD = d; best = idx; }
    });
    const [re, im] = poles[best];
    poles = poles.filter((_, idx) => idx !== best);
    sos[si] = [1.0, -2.0, 1.0, 1.0, -(re + re), re * re + im * im];
  }
  for (let j = 0; j < 3; j++) sos[0][j] *= k;
  return sos;
}
