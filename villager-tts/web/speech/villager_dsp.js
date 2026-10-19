// Villager voice conversion for the browser (port of villagertts/vocoder.py without WORLD).
//
// Plain neural speech (Piper, 22.05 kHz) -> villager voice:
//   * pitch: high register (~260 Hz, measured on real villager voice lines) and a ~2x wider melody,
//     resynthesised with TD-PSOLA, which keeps the formants (the words stay clear)
//   * spectrum: the long-term envelope of the real villager lines (fixed EQ per Piper voice,
//     precomputed in Python from vocoder._eq_gain)
//   * "hm": nasal murmur colour + slight pitch roughness
//   * per-segment pitch shift and gain (emphasis, loud/quiet)
//
// No dependencies; works in browsers and in Node (for the tests).

export const REF_F0 = 275.0;
export const REF_MELODY = 2.0;
const HOP_S = 0.005;
const BREATH = 0.04;

// ---------------------------------------------------------------- small helpers
function movingAverage(a, k) {
  const h = k >> 1, n = a.length, out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i - h; j <= i + h; j++) s += a[Math.min(n - 1, Math.max(0, j))];
    out[i] = s / k;
  }
  return out;
}

function median(arr) {
  const a = Array.from(arr).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : 0.5 * (a[m - 1] + a[m]);
}

/** Deterministic PRNG (mulberry32) -> standard normal via Box-Muller. */
export function makeRandom(seed) {
  let s = seed >>> 0;
  const uni = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    uniform: uni,
    normal() {
      const u = Math.max(1e-12, uni()), v = uni();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
  };
}

// ---------------------------------------------------------------- FFT (radix 2, in place)
function fft(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (2 * Math.PI / len) * (inverse ? 1 : -1);
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

// ---------------------------------------------------------------- pitch analysis
/**
 * Autocorrelation pitch tracker (like analysis.pitch_track) on a 5 ms grid.
 * Returns Float64Array f0 per frame, 0 = unvoiced.
 */
export function trackPitch(x, sr, fmin = 60, fmax = 500) {
  const hop = Math.round(HOP_S * sr), win = Math.round(0.04 * sr);
  const lagMin = Math.floor(sr / fmax), lagMax = Math.min(Math.floor(sr / fmin), win - 1);
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const gate = 0.03 * peak + 1e-9;
  const nF = Math.ceil(x.length / hop);
  const f0 = new Float64Array(nF);
  const nfft = 1 << Math.ceil(Math.log2(2 * win));
  const re = new Float64Array(nfft), im = new Float64Array(nfft);
  let prev = 0, miss = 0;
  for (let f = 0; f < nF; f++) {
    const c = f * hop, start = c - (win >> 1);
    let mx = 0, mean = 0;
    for (let i = 0; i < win; i++) {
      const v = x[start + i] ?? 0;
      mean += v;
      mx = Math.max(mx, Math.abs(v));
    }
    if (mx < gate) { prev = 0; continue; }
    mean /= win;
    re.fill(0); im.fill(0);
    for (let i = 0; i < win; i++) re[i] = (x[start + i] ?? 0) - mean;
    fft(re, im, false);
    for (let i = 0; i < nfft; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; }
    fft(re, im, true);
    const ac0 = re[0];
    if (ac0 <= 0) { prev = 0; continue; }
    const cands = [];
    for (let lag = Math.max(lagMin, 1); lag <= lagMax; lag++) {
      const b = re[lag] / ac0;
      if (b >= 0.35 && b >= re[lag - 1] / ac0 && b > re[lag + 1] / ac0) {
        const a = re[lag - 1] / ac0, cc = re[lag + 1] / ac0, den = a - 2 * b + cc;
        const ref = lag + (den !== 0 ? 0.5 * (a - cc) / den : 0);
        cands.push([b, sr / ref]);
      }
    }
    if (!cands.length) {
      if (++miss > 4) { prev = 0; miss = 0; }
      continue;
    }
    cands.sort((p, q) => q[0] - p[0]);
    let best = cands[0];
    for (const cnd of cands.slice(1)) {          // a strong peak an octave up beats a subharmonic
      if (Math.abs(Math.log2(cnd[1] / (2 * best[1]))) < 0.1 && cnd[0] >= 0.8 * best[0]) { best = cnd; break; }
    }
    if (prev > 0) {
      const near = cands.filter((cnd) => Math.abs(Math.log2(cnd[1] / prev)) < 0.38 && cnd[0] > 0.5 * best[0]);
      if (near.length) best = near.reduce((p, q) => (q[0] > p[0] ? q : p));
      else {
        if (++miss > 4) { prev = 0; miss = 0; }
        continue;
      }
    }
    f0[f] = best[1];
    prev = best[1];
    miss = 0;
  }
  // remove 1-2 frame voicing blips, fill 1-3 frame holes
  for (let f = 1; f < nF - 1; f++) {
    if (f0[f] > 0 && f0[f - 1] === 0 && (f0[f + 1] === 0 || (f + 2 < nF && f0[f + 2] === 0))) f0[f] = 0;
  }
  let last = -1;
  for (let f = 0; f < nF; f++) {
    if (f0[f] > 0) {
      if (last >= 0 && f - last > 1 && f - last <= 4) {
        for (let k = last + 1; k < f; k++) f0[k] = f0[last] + (f0[f] - f0[last]) * (k - last) / (f - last);
      }
      last = f;
    }
  }
  return f0;
}

/** Glottal epochs (analysis pitch marks) for voiced frames; returns {marks, periods, voiced}. */
function pitchMarks(x, sr, f0) {
  const hop = Math.round(HOP_S * sr);
  // low-passed copy for robust peak picking (2 x one-pole at ~900 Hz)
  const a = Math.exp(-2 * Math.PI * 900 / sr);
  const lp = new Float64Array(x.length);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) { s1 = (1 - a) * x[i] + a * s1; s2 = (1 - a) * s1 + a * s2; lp[i] = s2; }
  const f0At = (i) => f0[Math.min(f0.length - 1, Math.max(0, Math.round(i / hop)))];
  const marks = [], periods = [], voiced = [];
  const uvHop = Math.round(0.005 * sr);
  let i = 0;
  while (i < x.length) {
    const f = f0At(i);
    if (f > 0) {
      const T = sr / f;
      // first mark of a voiced stretch: max within one period; then search around i + T
      const lo = Math.round(i - 0.35 * T), hi = Math.round(i + 0.35 * T);
      let best = Math.max(0, Math.min(x.length - 1, i)), bv = -Infinity;
      for (let k = Math.max(0, lo); k <= Math.min(x.length - 1, hi); k++) if (lp[k] > bv) { bv = lp[k]; best = k; }
      if (marks.length && best <= marks[marks.length - 1] + 0.5 * T) best = Math.round(marks[marks.length - 1] + T);
      if (best >= x.length) break;
      marks.push(best); periods.push(T); voiced.push(true);
      i = Math.round(best + T);
    } else {
      marks.push(i); periods.push(uvHop); voiced.push(false);
      i += uvHop;
    }
  }
  return { marks, periods, voiced };
}

// ---------------------------------------------------------------- target pitch contour
/**
 * New f0 per frame. ``med`` = speaker median (Hz, shared by all segments of one text).
 * opts: villager (0..1.2), squeak (register), variety (melody width), hm, shiftSt, seed
 */
export function villagerF0(f0, med, opts) {
  const v = Math.min(1.2, Math.max(0, opts.villager ?? 0.82));
  const w = Math.min(1, v);
  const squeak = opts.squeak ?? 1.0, variety = opts.variety ?? 1.0, hm = opts.hm ?? 0.6;
  const n = f0.length;
  const st = new Float64Array(n);
  const good = [];
  for (let i = 0; i < n; i++) if (f0[i] > 0) { st[i] = 12 * Math.log2(f0[i] / med); good.push(i); }
  if (!good.length) return new Float64Array(n);
  // interpolate through unvoiced gaps so the smoothing does not see jumps
  for (let i = 0, g = 0; i < n; i++) {
    if (f0[i] > 0) continue;
    while (g < good.length - 1 && good[g + 1] < i) g++;
    const a = good[g], b = good[Math.min(good.length - 1, g + 1)];
    st[i] = i <= a ? st[a] : i >= b ? st[b] : st[a] + (st[b] - st[a]) * (i - a) / (b - a);
  }
  const target = REF_F0 * 2 ** ((squeak - 1) * 0.5);
  const reg = Math.exp((1 - w) * Math.log(med) + w * Math.log(target));
  const gain = 1 + (REF_MELODY - 1) * w * variety;
  const raw = new Float64Array(n);
  const arr = opts.shiftArr;                     // optional per-frame shift (emphasis on single words)
  for (let i = 0; i < n; i++) raw[i] = reg * 2 ** ((gain * st[i] + (opts.shiftSt ?? 0) + (arr ? arr[Math.min(arr.length - 1, i)] : 0)) / 12);
  let sm = movingAverage(raw, 5);
  if (hm > 0) {                                   // slight pitch roughness (~1.5 % at hm = 1)
    const rnd = makeRandom((opts.seed ?? 0) + 7);
    const noise = new Float64Array(n + 4);
    for (let i = 0; i < noise.length; i++) noise[i] = rnd.normal();
    const jit = movingAverage(noise, 3);
    for (let i = 0; i < n; i++) sm[i] *= 1 + 0.02 * hm * w * jit[i + 2];
  }
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = f0[i] > 0 ? Math.min(900, Math.max(60, sm[i])) : 0;
  return out;
}

// ---------------------------------------------------------------- TD-PSOLA resynthesis
export function psola(x, sr, f0, f0New) {
  const hop = Math.round(HOP_S * sr);
  const { marks, periods, voiced } = pitchMarks(x, sr, f0);
  const y = new Float64Array(x.length);
  const wsum = new Float64Array(x.length);
  const newAt = (i) => f0New[Math.min(f0New.length - 1, Math.max(0, Math.round(i / hop)))];
  let k = 0;
  let t = marks.length ? marks[0] : 0;
  while (t < x.length && marks.length) {
    while (k < marks.length - 1 && Math.abs(marks[k + 1] - t) <= Math.abs(marks[k] - t)) k++;
    const m = marks[k], T = periods[k];
    const half = Math.max(8, Math.round(T));
    const ti = Math.round(t);
    for (let j = -half; j <= half; j++) {
      const src = m + j, dst = ti + j;
      if (src < 0 || src >= x.length || dst < 0 || dst >= y.length) continue;
      const wv = 0.5 + 0.5 * Math.cos(Math.PI * j / half);
      y[dst] += x[src] * wv;
      wsum[dst] += wv;
    }
    let step;
    if (voiced[k]) {
      const fn = newAt(t);
      step = fn > 0 ? sr / fn : T;
    } else step = T;
    t += Math.max(4, step);
  }
  for (let i = 0; i < y.length; i++) y[i] = wsum[i] > 0.15 ? y[i] / wsum[i] : y[i] / 0.15;
  return y;
}

// ---------------------------------------------------------------- spectrum (EQ + "hm" nasal colour)
/** Log-amplitude gain at frequency fq (Hz). */
export function eqGainAt(fq, eqCurve, v, hm, nyq) {
  const pos = (fq / nyq) * (eqCurve.length - 1);
  const i0 = Math.min(eqCurve.length - 2, Math.max(0, Math.floor(pos)));
  const fr = Math.min(1, Math.max(0, pos - i0));
  let g = Math.min(1, v) * (eqCurve[i0] * (1 - fr) + eqCurve[i0 + 1] * fr);
  if (hm > 0) {
    g += hm * Math.min(1, v) * (0.55 * Math.exp(-0.5 * ((fq - 270) / 90) ** 2)
      + 0.4 * Math.exp(-0.5 * ((fq - 1100) / 280) ** 2)
      - 0.35 * Math.exp(-0.5 * ((fq - 650) / 120) ** 2));
  }
  return g;
}

/** Linear-phase FIR from a gain curve, applied by FFT overlap-add. */
export function applyEq(x, sr, eqCurve, v, hm) {
  const taps = 511, nfft = 2048, nyq = sr / 2;
  const re = new Float64Array(nfft), im = new Float64Array(nfft);
  for (let b = 0; b <= nfft / 2; b++) {
    const g = Math.exp(eqGainAt((b / nfft) * sr, eqCurve, v, hm, nyq));
    re[b] = g;
    if (b > 0 && b < nfft / 2) re[nfft - b] = g;
  }
  fft(re, im, true);
  const h = new Float64Array(nfft);
  const half = taps >> 1;
  for (let j = -half; j <= half; j++) {
    const w = 0.5 + 0.5 * Math.cos(Math.PI * j / (half + 1));
    h[j + half] = re[(j + nfft) % nfft] * w;
  }
  const hr = new Float64Array(nfft), hi = new Float64Array(nfft);
  hr.set(h);
  fft(hr, hi, false);
  const block = nfft - taps + 1;
  const out = new Float64Array(x.length + taps);
  for (let s = 0; s < x.length; s += block) {
    const br = new Float64Array(nfft), bi = new Float64Array(nfft);
    for (let i = 0; i < block && s + i < x.length; i++) br[i] = x[s + i];
    fft(br, bi, false);
    for (let i = 0; i < nfft; i++) {
      const r = br[i] * hr[i] - bi[i] * hi[i], q = br[i] * hi[i] + bi[i] * hr[i];
      br[i] = r; bi[i] = q;
    }
    fft(br, bi, true);
    for (let i = 0; i < nfft && s + i < out.length; i++) out[s + i] += br[i];
  }
  return out.subarray(half, half + x.length);
}

/** A little breath above 2 kHz, following the voice's own high-band envelope. */
export function addBreath(y, sr, amount, seed) {
  if (amount <= 0) return y;
  const rnd = makeRandom(seed + 11);
  const a = Math.exp(-2 * Math.PI * 2000 / sr);
  const env = Math.exp(-1 / (0.01 * sr));
  const b = Math.exp(-2 * Math.PI * 6000 / sr);
  let lpS = 0, lpN = 0, lpN2 = 0, e = 0;
  const out = new Float64Array(y.length);
  for (let i = 0; i < y.length; i++) {
    lpS = (1 - a) * y[i] + a * lpS;
    const hpS = y[i] - lpS;
    e = Math.max(Math.abs(hpS), env * e);
    const n = rnd.normal();
    lpN = (1 - a) * n + a * lpN;
    lpN2 = (1 - b) * n + b * lpN2;                // noise band ~2-6 kHz
    out[i] = y[i] + amount * e * (lpN2 - lpN) * 1.5;
  }
  return out;
}

// ---------------------------------------------------------------- full conversion
/**
 * Convert segments of plain speech. segments: [{x: Float64Array, shiftSt, gainDb, shiftArr?, gainArr?}]
 * shiftArr: semitones per 5 ms frame, gainArr: linear gain per sample (both optional).
 * All segments share one speaker median so emphasised words sit higher than their neighbours.
 * Returns Float64Array per segment (same sr, not normalised).
 */
export function convertSegments(segments, sr, eqCurve, opts) {
  const f0s = segments.map((s) => trackPitch(s.x, sr));
  const all = [];
  for (const f of f0s) for (const v of f) if (v > 0) all.push(v);
  const med = all.length ? median(all) : 120;
  const v = opts.villager ?? 0.82, hm = opts.hm ?? 0.6;
  return segments.map((s, i) => {
    const fNew = villagerF0(f0s[i], med, { ...opts, shiftSt: (opts.shiftSt ?? 0) + (s.shiftSt ?? 0), shiftArr: s.shiftArr, seed: (opts.seed ?? 0) + i });
    let y = psola(s.x, sr, f0s[i], fNew);
    y = applyEq(y, sr, eqCurve, v, hm);
    y = addBreath(y, sr, BREATH * Math.min(1, v), (opts.seed ?? 0) + i);
    const g = 10 ** ((s.gainDb ?? 0) / 20);
    for (let k = 0; k < y.length; k++) y[k] *= g * (s.gainArr ? s.gainArr[Math.min(s.gainArr.length - 1, k)] : 1);
    return y;
  });
}
