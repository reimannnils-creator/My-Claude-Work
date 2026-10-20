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
const BREATH_PER_AP = 0.7;            // breath noise level per unit of learned aperiodicity increase (matched to WORLD)
const ZERO_CURVE = [0, 0];
const VN_LIMIT = 1.4;              // max change per frame and band (vocoder.VN_LIMIT)
const VN_DYNAMIC = 0.7;           // share of the net's frame-by-frame change (vocoder.VN_DYNAMIC)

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
  const pr = opts.model && opts.model.prosody;  // trained on the Villager-News lines when available
  const target = (pr ? pr.register_hz * 2 ** ((pr.register_calib_st || 0) / 12) : REF_F0) * 2 ** ((squeak - 1) * 0.5);
  const spread = pr ? pr.melody : REF_MELODY;
  const reg = Math.exp((1 - w) * Math.log(med) + w * Math.log(target));
  const gain = 1 + (spread - 1) * w * variety;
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
    applyEndRise(fNew, s.riseSt ?? 0);
    let y = psola(s.x, sr, f0s[i], fNew);
    const m = opts.model;
    if (m) {
      // trained envelope mapping, measured on the source (before the pitch change), applied after PSOLA
      const voiced = Array.from(f0s[i], (f) => f > 0);
      const gains = vnEnvelopeGain(cheapTrick(s.x, sr, f0s[i]), voiced, m);
      y = applyFrameGains(y, sr, gains, Math.min(1, v));
      y = applyEq(y, sr, ZERO_CURVE, v, hm);
      const hiBands = m.ap_delta.filter((_, k) => m.ap_edges[k] >= 2000 && m.ap_edges[k] < 8000);
      const breath = Math.max(0, hiBands.reduce((p, q) => p + q, 0) / Math.max(1, hiBands.length)) * BREATH_PER_AP;
      y = addBreath(y, sr, breath * Math.min(1, v), (opts.seed ?? 0) + i);
    } else {
      y = applyEq(y, sr, eqCurve, v, hm);
      y = addBreath(y, sr, BREATH * Math.min(1, v), (opts.seed ?? 0) + i);
    }
    const g = 10 ** ((s.gainDb ?? 0) / 20);
    for (let k = 0; k < y.length; k++) y[k] *= g * (s.gainArr ? s.gainArr[Math.min(s.gainArr.length - 1, k)] : 1);
    return y;
  });
}

// ---------------------------------------------------------------- spectral envelope (port of WORLD CheapTrick)
function interp1Q(x0, dx, y, xi) {
  const n = y.length, out = new Float64Array(xi.length);
  for (let i = 0; i < xi.length; i++) {
    const pos = (xi[i] - x0) / dx;
    let base = Math.floor(pos);
    const fr = pos - base;
    base = Math.min(n - 1, Math.max(0, base));
    const dy = base < n - 1 ? y[base + 1] - y[base] : 0;
    out[i] = y[base] + dy * fr;
  }
  return out;
}

function linearSmoothing(input, width, fs, nfft) {
  const half = nfft / 2;
  const boundary = Math.floor(width * nfft / fs) + 1;
  const mir = new Float64Array(half + boundary * 2 + 1);
  for (let i = 0; i < boundary; i++) mir[i] = input[boundary - i];
  for (let i = boundary; i < half + boundary; i++) mir[i] = input[i - boundary];
  for (let i = half + boundary; i <= half + boundary * 2; i++) mir[i] = input[half - (i - (half + boundary))];
  const seg = new Float64Array(mir.length);
  seg[0] = mir[0] * fs / nfft;
  for (let i = 1; i < mir.length; i++) seg[i] = mir[i] * fs / nfft + seg[i - 1];
  const lo = new Float64Array(half + 1), hi = new Float64Array(half + 1);
  for (let i = 0; i <= half; i++) { const f = i * fs / nfft; lo[i] = f - width / 2; hi[i] = f + width / 2; }
  const origin = -(boundary - 0.5) * fs / nfft;
  const a = interp1Q(origin, fs / nfft, seg, lo), b = interp1Q(origin, fs / nfft, seg, hi);
  const out = new Float64Array(half + 1);
  for (let i = 0; i <= half; i++) out[i] = (b[i] - a[i]) / width;
  return out;
}

/**
 * CheapTrick spectral envelope, log amplitude (0.5 * ln power) per frame: Array of Float64Array(nfft/2+1).
 * Frames at k * frameS seconds (like pyworld with frame_period = frameS * 1000).
 */
export function cheapTrick(x, fs, f0, frameS = HOP_S, nfft = 1024) {
  const half = nfft / 2;
  const f0Floor = 3 * fs / (nfft - 3);
  const q1 = -0.15;
  const frames = [];
  const re = new Float64Array(nfft), im = new Float64Array(nfft);
  for (let fi = 0; fi < f0.length; fi++) {
    const cf0 = f0[fi] <= f0Floor ? 500 : f0[fi];
    const t = fi * frameS;
    // windowed waveform (pitch adaptive Hann, 3 periods)
    const hw = Math.round(1.5 * fs / cf0);
    const L = 2 * hw + 1;
    const win = new Float64Array(L), wav = new Float64Array(L);
    let wsq = 0;
    for (let i = 0; i < L; i++) {
      const bi = i - hw;
      win[i] = 0.5 * Math.cos(Math.PI * bi * cf0 / (1.5 * fs)) + 0.5;
      wsq += win[i] * win[i];
    }
    const norm = Math.sqrt(wsq);
    let s1 = 0, s2 = 0;
    const centre = Math.round(t * fs);
    for (let i = 0; i < L; i++) {
      win[i] /= norm;
      const idx = Math.min(x.length - 1, Math.max(0, centre + i - hw));
      wav[i] = x[idx] * win[i];
      s1 += wav[i]; s2 += win[i];
    }
    const wc = s1 / s2;
    re.fill(0); im.fill(0);
    for (let i = 0; i < L && i < nfft; i++) re[i] = wav[i] - win[i] * wc;
    fft(re, im, false);
    let power = new Float64Array(half + 1);
    for (let i = 0; i <= half; i++) power[i] = re[i] * re[i] + im[i] * im[i];
    // DC correction: fold the part below f0 back
    const upper = 2 + Math.floor(cf0 * nfft / fs);
    const axis = new Float64Array(upper - 1);
    for (let i = 0; i < upper - 1; i++) axis[i] = i * fs / nfft;
    const rep = interp1Q(cf0, -fs / nfft, power.subarray(0, upper + 1), axis);
    for (let i = 0; i < upper - 1; i++) power[i] += rep[i];
    power = linearSmoothing(power, cf0 * 2 / 3, fs, nfft);
    // smoothing with recovery (quefrency lifters)
    re.fill(0); im.fill(0);
    for (let i = 0; i <= half; i++) re[i] = Math.log(Math.max(power[i], 1e-300));
    for (let i = half + 1; i < nfft; i++) re[i] = re[nfft - i];
    fft(re, im, true);                     // real cepstrum (normalised inverse)
    const cep = new Float64Array(nfft);
    for (let i = 0; i <= half; i++) {
      let lift = 1;
      if (i > 0) {
        const q = i / fs, a = Math.PI * cf0 * q;
        lift = (Math.sin(a) / a) * ((1 - 2 * q1) + 2 * q1 * Math.cos(2 * Math.PI * q * cf0));
      }
      cep[i] = re[i] * lift;
    }
    for (let i = half + 1; i < nfft; i++) cep[i] = cep[nfft - i];
    re.set(cep); im.fill(0);
    fft(re, im, false);
    const out = new Float64Array(half + 1);
    for (let i = 0; i <= half; i++) out[i] = 0.5 * re[i];   // 0.5 * ln(power) = log amplitude
    frames.push(out);
  }
  return frames;
}

// ---------------------------------------------------------------- trained Villager-News model (tools/train_vn.py)
/** Precompute grids for a model loaded from vn_model.json. */
export function prepareModel(m) {
  if (m.D) return m;
  const nMel = m.n_mel, nCep = m.n_cep, half = m.nfft / 2;
  const melMax = 2595 * Math.log10(1 + m.sr / 2 / 700);
  m.melFreqs = Float64Array.from({ length: nMel }, (_, i) => 700 * (10 ** ((i / (nMel - 1)) * melMax / 2595) - 1));
  m.binFreqs = Float64Array.from({ length: half + 1 }, (_, i) => (i * m.sr) / m.nfft);
  m.D = [];
  for (let k = 0; k < nCep; k++) {
    const row = new Float64Array(nMel);
    for (let n = 0; n < nMel; n++) row[n] = Math.cos(Math.PI * (n + 0.5) * k / nMel) * Math.sqrt(2 / nMel) / (k === 0 ? Math.SQRT2 : 1);
    m.D.push(row);
  }
  m.Wf = m.W.map((W) => W.map((r) => Float64Array.from(r)));
  return m;
}

function interpGrid(xq, xs, ys) {      // np.interp for increasing xs
  const out = new Float64Array(xq.length);
  let j = 0;
  for (let i = 0; i < xq.length; i++) {
    const x = xq[i];
    if (x <= xs[0]) { out[i] = ys[0]; continue; }
    if (x >= xs[xs.length - 1]) { out[i] = ys[ys.length - 1]; continue; }
    while (xs[j + 1] < x) j++;
    out[i] = ys[j] + (ys[j + 1] - ys[j]) * (x - xs[j]) / (xs[j + 1] - xs[j]);
  }
  return out;
}

/** Per-frame log-amplitude gain (Array of Float64Array(bins)) from the envelope net; c0 (level) left out. */
export function vnEnvelopeGain(la, voiced, m) {
  prepareModel(m);
  const n = la.length, nc = m.n_cep, ctx = m.ctx, nMel = m.n_mel;
  const cep = la.map((row) => {
    const mv = interpGrid(m.melFreqs, m.binFreqs, row);
    const c = new Float64Array(nc);
    for (let k = 0; k < nc; k++) { let s = 0; const d = m.D[k]; for (let q = 0; q < nMel; q++) s += d[q] * mv[q]; c[k] = s; }
    return c;
  });
  const diff = [];
  const inDim = (2 * ctx + 1) * nc;
  const h0 = new Float64Array(inDim);
  for (let t = 0; t < n; t++) {
    for (let c = -ctx; c <= ctx; c++) {
      const src = cep[Math.min(n - 1, Math.max(0, t + c))];
      for (let k = 0; k < nc; k++) { const i = (c + ctx) * nc + k; h0[i] = (src[k] - m.in_mean[i]) / m.in_std[i]; }
    }
    let h = h0;
    for (let l = 0; l < m.Wf.length; l++) {
      const W = m.Wf[l], b = m.b[l], out = new Float64Array(b.length);
      for (let j = 0; j < b.length; j++) out[j] = b[j];
      for (let i = 0; i < h.length; i++) { const hv = h[i]; if (hv === 0) continue; const r = W[i]; for (let j = 0; j < out.length; j++) out[j] += hv * r[j]; }
      if (l < m.Wf.length - 1) for (let j = 0; j < out.length; j++) out[j] = Math.tanh(out[j]);
      h = out;
    }
    const d = new Float64Array(nc);
    for (let k = 1; k < nc; k++) d[k] = h[k] * m.out_std[k] + m.out_mean[k] - cep[t][k];
    diff.push(d);
  }
  // unvoiced frames: the average voiced change; then light smoothing over 3 frames
  const mean = new Float64Array(nc);
  let nv = 0;
  for (let t = 0; t < n; t++) if (voiced[t]) { nv++; for (let k = 0; k < nc; k++) mean[k] += diff[t][k]; }
  if (nv) {
    // keep the average voiced change fully and VN_DYNAMIC of the frame-by-frame rest (as vocoder.py)
    for (let k = 0; k < nc; k++) mean[k] /= nv;
    for (let t = 0; t < n; t++) {
      if (!voiced[t]) { diff[t] = Float64Array.from(mean); continue; }
      for (let k = 0; k < nc; k++) diff[t][k] = mean[k] + VN_DYNAMIC * (diff[t][k] - mean[k]);
    }
  }
  const gains = [];
  for (let t = 0; t < n; t++) {
    const a = diff[Math.max(0, t - 1)], b = diff[t], c = diff[Math.min(n - 1, t + 1)];
    const mv = new Float64Array(nMel);
    for (let k = 0; k < nc; k++) {
      const dk = (a[k] + b[k] + c[k]) / 3, row = m.D[k];
      for (let q = 0; q < nMel; q++) mv[q] += dk * row[q];
    }
    for (let q = 0; q < nMel; q++) mv[q] = Math.min(VN_LIMIT, Math.max(-VN_LIMIT, mv[q]));
    gains.push(interpGrid(m.binFreqs, m.melFreqs, mv));
  }
  return gains;
}

/** Time-varying filter: STFT (1024, hop = frame) * exp(gain[frame]) and weighted overlap-add. */
export function applyFrameGains(y, sr, gains, strength, frameS = HOP_S, nfft = 1024) {
  const hop = Math.round(frameS * sr), half = nfft / 2;
  const win = Float64Array.from({ length: nfft }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / nfft));
  const out = new Float64Array(y.length + nfft), norm = new Float64Array(y.length + nfft);
  const re = new Float64Array(nfft), im = new Float64Array(nfft);
  for (let start = -half; start < y.length; start += hop) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < nfft; i++) { const k = start + i; if (k >= 0 && k < y.length) re[i] = y[k] * win[i]; }
    fft(re, im, false);
    const fi = Math.min(gains.length - 1, Math.max(0, Math.round((start + half) / hop)));
    const g = gains[fi];
    for (let b = 0; b <= half; b++) {
      const a = Math.exp(strength * g[b]);
      re[b] *= a; im[b] *= a;
      if (b > 0 && b < half) { re[nfft - b] *= a; im[nfft - b] *= a; }
    }
    fft(re, im, true);
    for (let i = 0; i < nfft; i++) {
      const k = start + i;
      if (k < 0 || k >= y.length) continue;
      out[k] += re[i] * win[i];
      norm[k] += win[i] * win[i];
    }
  }
  const res = new Float64Array(y.length);
  for (let i = 0; i < y.length; i++) res[i] = norm[i] > 1e-6 ? out[i] / norm[i] : 0;
  return res;
}

// ---------------------------------------------------------------- sentence prosody (tools/vn_prosody.py)
export function sentenceKind(text) {
  const t = text.trim();
  const n = (t.match(/!/g) || []).length;
  if (n) return "!".repeat(Math.min(3, n));
  if (t.includes("...") || t.includes("…")) return "...";
  return t.endsWith("?") ? "?" : ".";
}
/** Register of a sentence relative to the villager median (semitones), learned per sentence type. */
export function sentenceOffset(model, text, villager, caps) {
  const p = model && model.prosody;
  if (!p) return 0;
  const o = p.offsets_st;
  return ((o[sentenceKind(text)] || 0) + (caps ? o.caps || 0 : 0)) * Math.min(1, Math.max(0, villager));
}
export function tempoFactor(model, villager) {
  const p = model && model.prosody;
  return p ? p.tempo ** Math.min(1, Math.max(0, villager)) : 1;
}

// ---------------------------------------------------------------- voice trained on the villager lines (no conversion)
// (vocoder.py: END_RISE, SPEECH_STYLES, restyle)
export const END_RISE = { "?": 4.0, "!": 1.0, "!!": 1.5, "!!!": 2.0 };
export const SPEECH_STYLES = { villager: [0, 1.0], tief: [-5, 0.9], hoch: [5, 1.1] };
const END_RISE_S = 0.45;

/** Let the last voiced stretch glide up to riseSt semitones above the sentence middle (in place). */
export function applyEndRise(f0, riseSt) {
  const voiced = [];
  for (let i = 0; i < f0.length; i++) if (f0[i] > 0) voiced.push(i);
  if (!riseSt || voiced.length < 10) return f0;
  const midPart = voiced.slice(voiced.length >> 2, (3 * voiced.length) >> 2).map((i) => f0[i]);
  const goal = median(midPart) * 2 ** (riseSt / 12);
  const last = voiced[voiced.length - 1], n = Math.round(END_RISE_S / HOP_S), first = Math.max(0, last - n);
  const startF = f0[voiced.find((i) => i >= first)];
  for (let i = first; i <= last; i++) {
    if (f0[i] <= 0) continue;
    const r = (i - first) / Math.max(1, last - first);
    const line = startF * (goal / startF) ** r;
    const w = Math.min(1, 1.5 * r) ** 1.2;
    f0[i] = Math.exp((1 - w) * Math.log(f0[i]) + w * Math.log(line));
  }
  return f0;
}

/**
 * Light touch for speech that already is the villager voice: pitch shift (+ per-frame emphasis),
 * formant factor, rise at the sentence end, per-sample gain. segments: [{x, shiftSt, shiftArr?, gainArr?, riseSt}]
 */
export function restyleSegments(segments, sr, opts) {
  const formant = opts.formant ?? 1;
  return segments.map((s) => {
    if (!s.x.length) return new Float64Array(0);
    const f0 = trackPitch(s.x, sr, 45, 700);
    const fNew = new Float64Array(f0.length);
    const arr = s.shiftArr;
    for (let i = 0; i < f0.length; i++) {
      if (f0[i] > 0) fNew[i] = f0[i] * 2 ** (((s.shiftSt ?? 0) + (arr ? arr[Math.min(arr.length - 1, i)] : 0)) / 12);
    }
    applyEndRise(fNew, s.riseSt ?? 0);
    let changed = Math.abs(formant - 1) > 1e-3 || (s.riseSt ?? 0) !== 0 || Math.abs(s.shiftSt ?? 0) > 1e-3 || (arr && arr.some((v) => v !== 0));
    let y = changed ? psola(s.x, sr, f0, fNew) : Float64Array.from(s.x);
    if (Math.abs(formant - 1) > 1e-3) {
      // formants: per frame, the envelope moved by the factor, applied as a time-varying filter
      const la = cheapTrick(s.x, sr, f0);
      const nb = la[0].length;
      const gains = la.map((row) => {
        const g = new Float64Array(nb);
        for (let b = 0; b < nb; b++) {
          const src = b / formant, i0 = Math.min(nb - 2, Math.floor(src)), fr = Math.min(1, src - i0);
          g[b] = Math.max(-2.5, Math.min(2.5, row[i0] * (1 - fr) + row[i0 + 1] * fr - row[b]));
        }
        return g;
      });
      y = applyFrameGains(y, sr, gains, 1);
    }
    if (s.gainArr) for (let k = 0; k < y.length; k++) y[k] *= s.gainArr[Math.min(s.gainArr.length - 1, k)];
    return y;
  });
}
