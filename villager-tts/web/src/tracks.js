// Control tracks: the time-varying parameters the synthesizer is driven by (port of tracks.py).
//
// Every channel lives on a fixed frame grid (FRAME_S seconds per frame). Gestures "paint" linear
// ramps into channels; unpainted stretches are either interpolated between painted neighbours
// ("hold" channels such as formants) or silent ("zero" channels such as voicing amplitude).

import { roundHalfEven } from "./util.js";

export const FRAME_S = 0.0015;

// name -> [kind, smoothing time constant in seconds]
//   hold: NaN gaps are filled by interpolating between painted values
//   zero: NaN gaps are 0
export const CHANNELS = {
  pitch: ["hold", 0.014], // semitones relative to the voice's base f0
  av: ["zero", 0.005], // voicing amplitude
  ah: ["zero", 0.004], // aspiration (breath through the vocal tract)
  af: ["zero", 0.002], // frication (noise at the constriction)
  ffc: ["hold", 0.004], // frication centre frequency, Hz
  f1: ["hold", 0.012],
  f2: ["hold", 0.014],
  f3: ["hold", 0.016],
  f4: ["hold", 0.016],
  b1: ["hold", 0.012], // F1 bandwidth, Hz
  b2: ["hold", 0.014], // F2 bandwidth, Hz
  nasal: ["hold", 0.01], // 0..1 nasal coupling
  closure: ["hold", 0.008], // 0..1 oral closure (mouth shut: "m")
  tilt: ["hold", 0.012], // spectral-tilt cutoff, Hz
  growl: ["zero", 0.006], // 0..1 amplitude-modulation depth
  growl_rate: ["hold", 0.02], // Hz
  creak: ["zero", 0.008], // 0..1 vocal fry
  oq: ["hold", 0.01], // glottal open quotient
  grit: ["hold", 0.02], // scales the voice's broadband noise floor
};

export class Tracks {
  constructor(duration_s) {
    this.n = Math.max(1, Math.ceil(duration_s / FRAME_S));
    this.data = {};
    for (const k of Object.keys(CHANNELS)) this.data[k] = new Float64Array(this.n).fill(NaN);
  }

  // -- painting -----------------------------------------------------------
  _idx(t) {
    return roundHalfEven(t / FRAME_S);
  }

  /** Paint a linear ramp from `v0` at `t0` to `v1` at `t1`. */
  ramp(ch, t0, t1, v0, v1 = null) {
    if (v1 === null) v1 = v0;
    let i0 = this._idx(t0);
    let i1 = this._idx(t1);
    if (i1 < i0) {
      [i0, i1] = [i1, i0];
      [v0, v1] = [v1, v0];
    }
    const i0c = Math.max(i0, 0);
    const i1c = Math.min(i1, this.n - 1);
    if (i1c < i0c) return;
    const a = this.data[ch];
    if (i1 === i0) {
      for (let k = i0c; k <= i1c; k++) a[k] = v1;
      return;
    }
    const dv = v1 - v0;
    const di = i1 - i0;
    for (let k = i0c; k <= i1c; k++) a[k] = v0 + (dv * (k - i0)) / di;
  }

  hold(ch, t0, t1, v) {
    this.ramp(ch, t0, t1, v, v);
  }

  /**
   * Paint a piecewise-linear curve through (time, value) points. Times that run backwards (which
   * happens when gestures are squeezed at very high speaking rates) are clamped so the curve
   * stays ordered.
   */
  poly(ch, times, values) {
    const ts = [];
    let last = -1e18;
    for (const t of times) {
      last = Math.max(t, last);
      ts.push(last);
    }
    for (let k = 0; k < ts.length - 1; k++) this.ramp(ch, ts[k], ts[k + 1], values[k], values[k + 1]);
  }

  // -- finalisation -------------------------------------------------------
  /** Fill gaps and smooth: returns {channel: Float64Array(n)}. */
  finalize() {
    const out = {};
    const n = this.n;
    for (const [ch, [kind, tau]] of Object.entries(CHANNELS)) {
      let a = this.data[ch].slice();
      let nBad = 0;
      for (let k = 0; k < n; k++) if (Number.isNaN(a[k])) nBad++;
      if (nBad === n) {
        a.fill(0.0);
      } else if (kind === "zero") {
        for (let k = 0; k < n; k++) if (Number.isNaN(a[k])) a[k] = 0.0;
      } else if (nBad > 0) {
        a = interpGaps(a);
      }
      out[ch] = smooth(a, tau);
    }
    return out;
  }
}

/** np.interp(arange(n), good, a[good]): linear between painted frames, clamped at the ends. */
function interpGaps(a) {
  const n = a.length;
  const out = new Float64Array(n);
  let prev = -1; // index of the previous painted frame
  let first = -1;
  for (let k = 0; k < n; k++) {
    if (Number.isNaN(a[k])) continue;
    if (first < 0) {
      first = k;
      for (let m = 0; m < k; m++) out[m] = a[k];
    } else if (k - prev > 1) {
      const slope = (a[k] - a[prev]) / (k - prev);
      for (let m = prev + 1; m < k; m++) out[m] = slope * (m - prev) + a[prev];
    }
    out[k] = a[k];
    prev = k;
  }
  for (let m = prev + 1; m < n; m++) out[m] = a[prev];
  return out;
}

/** np.hanning(M): 0.5 - 0.5 cos(2 pi n / (M - 1)). */
export function hanning(M) {
  const w = new Float64Array(M);
  if (M === 1) { w[0] = 1; return w; }
  for (let k = 0; k < M; k++) w[k] = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (M - 1));
  return w;
}

/** Zero-phase smoothing with a Hann window of `tau` seconds half-width (edge-padded). */
export function smooth(a, tau) {
  const w = roundHalfEven(tau / FRAME_S);
  if (w < 1) return a;
  const k = hanning(2 * w + 1);
  let sum = 0;
  for (let m = 0; m < k.length; m++) sum += k[m];
  for (let m = 0; m < k.length; m++) k[m] /= sum;
  const n = a.length;
  const out = new Float64Array(n);
  const last = n - 1;
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let m = 0; m <= 2 * w; m++) {
      let j = i + m - w; // index into the unpadded signal
      j = j < 0 ? 0 : j > last ? last : j; // mode="edge"
      acc += a[j] * k[m];
    }
    out[i] = acc;
  }
  return out;
}
