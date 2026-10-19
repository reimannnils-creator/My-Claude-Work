// Small signal-analysis helpers: FFT, long-term average spectrum (calibrate.ltas_bands),
// autocorrelation pitch tracker (analysis.pitch_track) and a spectrogram for the UI.

import { hanning } from "./tracks.js";

// ------------------------------------------------------------------ FFT
/** In-place iterative radix-2 FFT (n must be a power of two). */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/** Inverse FFT via conjugation. */
export function ifft(re, im) {
  const n = re.length;
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fft(re, im);
  for (let i = 0; i < n; i++) { re[i] /= n; im[i] = -im[i] / n; }
}

// ------------------------------------------------------------------ LTAS
const log2 = Math.log2;
/** 1/3-octave band centres, 70 Hz .. 9 kHz (calibrate.CENTERS). */
export const CENTERS = Array.from(
  { length: Math.trunc(log2(9000.0 / 70.0) * 3) + 1 },
  (_, k) => 70.0 * Math.pow(2.0, k / 3.0),
);

/**
 * Long-term average spectrum in 1/3-octave bands (dB re. mean of 500-2000 Hz). Only frames
 * within `activeDb` of the loudest frame count, so silence is ignored.
 */
export function ltasBands(x, sr, nfft = 2048, activeDb = 25.0) {
  const hop = nfft >> 2;
  const win = hanning(nfft);
  const half = nfft / 2 + 1;
  const frames = [];
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  const stop = Math.max(1, x.length - nfft);
  for (let i = 0; i < stop; i += hop) {
    for (let k = 0; k < nfft; k++) { re[k] = (x[i + k] ?? 0) * win[k]; im[k] = 0; }
    fft(re, im);
    const p = new Float64Array(half);
    for (let k = 0; k < half; k++) p[k] = re[k] * re[k] + im[k] * im[k];
    frames.push(p);
  }
  const energy = frames.map((p) => p.reduce((a, b) => a + b, 0));
  const emax = Math.max(...energy);
  if (!(emax > 0)) return CENTERS.map(() => 0.0); // silence: flat, nothing to fit
  const thr = emax * Math.pow(10, -activeDb / 10);
  const kept = frames.filter((_, i) => energy[i] > thr);
  const mean = new Float64Array(half);
  for (const p of kept) for (let k = 0; k < half; k++) mean[k] += p[k];
  for (let k = 0; k < half; k++) mean[k] /= kept.length;
  const out = CENTERS.map((fc) => {
    const lo = fc / Math.pow(2, 1 / 6);
    const hi = fc * Math.pow(2, 1 / 6);
    let s = 0;
    let c = 0;
    for (let k = 0; k < half; k++) {
      const f = (k * sr) / nfft;
      if (f >= lo && f < hi) { s += mean[k]; c++; }
    }
    return c ? 10 * Math.log10(s / c + 1e-20) : -200.0;
  });
  let ref = 0;
  let cnt = 0;
  CENTERS.forEach((fc, k) => { if (fc > 500 && fc < 2000) { ref += out[k]; cnt++; } });
  ref /= cnt;
  return out.map((v) => v - ref);
}

// ------------------------------------------------------------------ pitch
function nextPow2(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

const median = (a) => {
  const s = Array.from(a).sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
};
export { median };

/**
 * Autocorrelation pitch tracker with continuity. Returns {times, f0} (0 = unvoiced). Each frame
 * offers a few autocorrelation peaks; the one closest to the previous frame's pitch wins
 * (within +/-30 %), which suppresses octave jumps.
 */
export function pitchTrack(x, sr, fmin = 60.0, fmax = 450.0, hopS = 0.01, winS = 0.04, thresh = 0.3) {
  const hop = Math.trunc(hopS * sr);
  const win = Math.trunc(winS * sr);
  const lagMin = Math.trunc(sr / fmax);
  const lagMax = Math.min(Math.trunc(sr / fmin), win - 1);
  let amax = 0;
  for (let i = 0; i < x.length; i++) amax = Math.max(amax, Math.abs(x[i]));
  const gate = 0.04 * (amax + 1e-12);
  const times = [];
  const f0 = [];
  let prev = 0.0;
  let miss = 0;
  const nfft = nextPow2(2 * win); // zero padding >= 2*win-1 => exact linear autocorrelation
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  const seg = new Float64Array(win);
  for (let start = 0; start < Math.max(1, x.length - win); start += hop) {
    times.push((start + win / 2) / sr);
    let m = 0;
    let mean = 0;
    for (let k = 0; k < win; k++) {
      seg[k] = x[start + k] ?? 0;
      m = Math.max(m, Math.abs(seg[k]));
      mean += seg[k];
    }
    if (m < gate) { f0.push(0.0); prev = 0.0; continue; }
    mean /= win;
    re.fill(0); im.fill(0);
    for (let k = 0; k < win; k++) re[k] = seg[k] - mean;
    fft(re, im);
    for (let k = 0; k < nfft; k++) { re[k] = re[k] * re[k] + im[k] * im[k]; im[k] = 0; }
    ifft(re, im);
    const ac0 = re[0];
    if (ac0 <= 0) { f0.push(0.0); prev = 0.0; continue; }
    const ac = new Float64Array(lagMax + 2);
    for (let k = 0; k < lagMax + 2; k++) ac[k] = re[k] / ac0;
    const cands = [];
    for (let lag = Math.max(lagMin, 1); lag <= lagMax; lag++) {
      if (ac[lag] >= thresh && ac[lag] >= ac[lag - 1] && ac[lag] > ac[lag + 1]) {
        const a = ac[lag - 1], b = ac[lag], c = ac[lag + 1];
        const den = a - 2 * b + c;
        const ref = lag + (den !== 0 ? (0.5 * (a - c)) / den : 0.0);
        cands.push([b, sr / ref]);
      }
    }
    if (!cands.length) {
      f0.push(0.0);
      miss++;
      if (miss > 4) { prev = 0.0; miss = 0; }
      continue;
    }
    cands.sort((p, q) => q[0] - p[0] || q[1] - p[1]); // reverse tuple order
    let best = cands[0];
    if (prev > 0) {
      const near = cands.filter((c) => Math.abs(Math.log2(c[1] / prev)) < 0.38 && c[0] > 0.5 * best[0]);
      if (near.length) {
        best = near.reduce((a, c) => (c[0] > a[0] ? c : a)); // first maximum
      } else { // an implausible jump (octave error): skip frame
        miss++;
        f0.push(0.0);
        if (miss > 4) { prev = 0.0; miss = 0; } // ...unless it persists: accept the new pitch
        continue;
      }
    }
    f0.push(best[1]);
    prev = best[1];
    miss = 0;
  }
  return { times, f0 };
}

/** Median f0 over voiced frames (0 if none). */
export function medianF0(x, sr) {
  const { f0 } = pitchTrack(x, sr);
  const voiced = f0.filter((f) => f > 0);
  return voiced.length ? median(voiced) : 0.0;
}

export function rmsDb(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return 20 * Math.log10(Math.sqrt(s / x.length) + 1e-12);
}

// ------------------------------------------------------------------ spectrogram
/**
 * Magnitude spectrogram in dB for display: returns {data: Float32Array(frames * bins), frames,
 * bins, hopS, binHz}. `data[t * bins + k]` is the level of bin k at frame t.
 */
export function spectrogram(x, sr, nfft = 1024, hop = 128, fmax = 8000) {
  const win = hanning(nfft);
  const bins = Math.min(nfft / 2, Math.floor((fmax * nfft) / sr)) + 1;
  const frames = Math.max(1, 1 + Math.floor((x.length - nfft) / hop));
  const data = new Float32Array(frames * bins);
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  for (let t = 0; t < frames; t++) {
    const s = t * hop;
    for (let k = 0; k < nfft; k++) { re[k] = (x[s + k] ?? 0) * win[k]; im[k] = 0; }
    fft(re, im);
    for (let k = 0; k < bins; k++) data[t * bins + k] = 20 * Math.log10(Math.hypot(re[k], im[k]) + 1e-6);
  }
  return { data, frames, bins, hopS: hop / sr, binHz: sr / nfft };
}
