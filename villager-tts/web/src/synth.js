// Source-filter synthesizer (port of synth.py).
//
//     glottal pulses (+ aspiration) --> cascade of formant resonators
//                                        with a nasal notch  ---------+
//     glottal pulses ----------------> nasal resonators (murmur)  ----+--> mix
//     noise -------------------------> frication band-pass  ---------+
//
// The vocal tract filters are re-computed every control frame (see tracks.js), the glottal
// source is generated for the whole utterance at once. The noise comes from a seedable
// xoshiro128** generator, so it is repeatable but not bit-identical to numpy's.

import {
  antiInto, butterHighpassSos, dcblock, flattenSos, lowpass1Into, resInto, sosBlock, sosfilt,
} from "./filters.js";
import { FRAME_S } from "./tracks.js";
import { Rng, clip, drain, roundHalfEven } from "./util.js";

// Fixed upper formants / nasal tract (adult male reference, Hz)
export const F5 = 4300.0;
const NASAL_POLE = 265.0;
const NASAL_POLE_BW = 90.0;
const NASAL_POLE2 = 1050.0;
const NASAL_POLE2_BW = 230.0;
const NOTCH_F = 880.0;
const NOTCH_BW = 260.0;

/** np.interp((arange(n) + 0.5) / hop - 0.5, arange(nf), arr): control frames -> samples. */
export function interpFrames(arr, hop, n) {
  const out = new Float64Array(n);
  const nf = arr.length;
  if (nf === 1) return out.fill(arr[0]);
  const last = nf - 1;
  for (let k = 0; k < n; k++) {
    const pos = (k + 0.5) / hop - 0.5;
    if (pos <= 0) {
      out[k] = arr[0];
    } else if (pos >= last) {
      out[k] = arr[last];
    } else {
      const j = Math.floor(pos);
      out[k] = (pos - j) * (arr[j + 1] - arr[j]) + arr[j];
    }
  }
  return out;
}

// --------------------------------------------------------------- glottal source
// Heavy loops hand control back every SLICE samples (`yield NaN` = "no progress change"), so the
// async driver can keep a page responsive even for 14-second chunks.
const SLICE = 1 << 16;
const MASK = SLICE - 1;

/** `rng.standardNormal(n)` in slices. */
function* normalSteps(rng, n) {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = rng.normal();
    if ((i & MASK) === MASK) yield NaN;
  }
  return out;
}

/** Unit-variance low-pass noise (one-pole) for jitter/shimmer. */
export function* smoothNoiseSteps(rng, n, sr, cutoff) {
  const y = yield* normalSteps(rng, n);
  const p = Math.exp((-2.0 * Math.PI * cutoff) / sr);
  const g = 1 - p;
  let prev = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    prev = g * y[i] + p * prev;
    y[i] = prev;
    sum += prev;
  }
  const mean = sum / n;
  let ss = 0;
  for (let i = 0; i < n; i++) {
    const d = y[i] - mean;
    ss += d * d;
  }
  const inv = 1 / (Math.sqrt(ss / n) + 1e-9);
  for (let i = 0; i < n; i++) y[i] *= inv;
  return y;
}

export function smoothNoise(rng, n, sr, cutoff) {
  return drain(smoothNoiseSteps(rng, n, sr, cutoff));
}

/**
 * Rosenberg-style glottal flow derivative with jitter and vocal fry. `f0`/`oq`/`creak` are
 * per-sample arrays. Returns {d, flow, phase}.
 */
export function* glottalDerivativeSteps(f0, oq, creak, jitter, rng, sr) {
  const n = f0.length;
  const jSlow = yield* smoothNoiseSteps(rng, n, sr, 6.0);
  const jFast = yield* smoothNoiseSteps(rng, n, sr, 90.0);
  const f = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    f[i] = f0[i] * (1.0 + jSlow[i] * 0.004 + jFast[i] * jitter * (1.0 + 5.0 * creak[i]));
  }
  const phase = new Float64Array(n);
  const flow = new Float64Array(n);
  const d = new Float64Array(n);
  const cyc = new Float64Array(n);
  const phase0 = rng.random();
  let acc = 0.0;
  for (let i = 0; i < n; i++) {
    acc += f[i];
    const ph = acc / sr + phase0;
    phase[i] = ph;
    const fl = Math.floor(ph);
    cyc[i] = fl;
    const p = ph - fl;
    const tp = oq[i] * 0.62;
    const tn = oq[i] * 0.38;
    if (p < tp) flow[i] = 0.5 * (1.0 - Math.cos((Math.PI * p) / tp));
    else if (p < tp + tn) flow[i] = Math.cos((0.5 * Math.PI * (p - tp)) / tn);
    else flow[i] = 0.0;
    if ((i & MASK) === MASK) yield NaN;
  }
  for (let i = 0; i < n; i++) {
    const diff = i === 0 ? 0.0 : flow[i] - flow[i - 1];
    let v = (diff * sr) / Math.max(f[i], 1.0); // per-cycle units
    // vocal fry: alternate cycles weaker (period doubling)
    const odd = ((cyc[i] % 2) + 2) % 2;
    v *= 1.0 - 0.55 * creak[i] * odd;
    d[i] = v;
  }
  return { d, flow, phase };
}

export function glottalDerivative(f0, oq, creak, jitter, rng, sr) {
  return drain(glottalDerivativeSteps(f0, oq, creak, jitter, rng, sr));
}

function highpass(fc, sr, order = 2) {
  return butterHighpassSos(order, Math.min(fc, 0.45 * sr) / (sr / 2.0));
}

// ------------------------------------------------------------------- the render
/**
 * Render control tracks to a mono Float64Array. This is a generator that yields a progress
 * fraction (0..1) now and then so callers can keep a UI responsive; its return value is the
 * signal. `render` below simply runs it to the end.
 */
export function* renderSteps(tr, voice, sr, seed = 0) {
  const rng = new Rng(seed);
  const ch = tr.finalize();
  const hop = Math.max(8, roundHalfEven(sr * FRAME_S));
  const nf = tr.n;
  const n = nf * hop;
  const perSample = (name) => interpFrames(ch[name], hop, n);

  // -- source ------------------------------------------------------------
  const pitch = perSample("pitch");
  const f0 = new Float64Array(n);
  for (let i = 0; i < n; i++) f0[i] = voice.base_f0 * Math.pow(2.0, pitch[i] / 12.0);
  yield 0.01;
  const creak = perSample("creak");
  for (let i = 0; i < n; i++) creak[i] = clip(creak[i] + voice.creak, 0.0, 1.0);
  const oq = perSample("oq");
  const oqScale = voice.open_quotient / 0.62;
  for (let i = 0; i < n; i++) oq[i] = clip(oq[i] * oqScale, 0.3, 1.0);
  yield 0.02;
  const { d: src, flow, phase } = yield* glottalDerivativeSteps(f0, oq, creak, voice.jitter, rng, sr);
  yield 0.08;
  // the originals have almost nothing between f0 and ~500 Hz: pulses *and* noise are
  // high-passed steeply, only the tone at f0 (h1) stays below
  const hpSos = voice.source_hp > 0.0 ? flattenSos(highpass(voice.source_hp * voice.base_f0, sr, 6)) : null;
  if (hpSos) sosfilt(hpSos, src, true);

  const av = perSample("av");
  const growl = perSample("growl");
  for (let i = 0; i < n; i++) growl[i] = clip(growl[i] + voice.growl, 0.0, 0.95);
  const grate = perSample("growl_rate");
  yield 0.09;
  const shim = yield* smoothNoiseSteps(rng, n, sr, 40.0);
  // voiced = src * av * am * shim ; am = 1 - growl * (0.5 + 0.5 cos(2 pi gphase))
  const voiced = new Float64Array(n);
  const h1On = voice.h1 > 0.0;
  const f0Ref = voice.h1_cut * voice.base_f0;
  let gacc = 0.0;
  for (let i = 0; i < n; i++) {
    gacc += grate[i];
    const am = 1.0 - growl[i] * (0.5 + 0.5 * Math.cos((2.0 * Math.PI * (gacc / sr))));
    const sh = 1.0 + voice.shimmer * shim[i];
    let v = src[i] * av[i] * am * sh;
    if (h1On) {
      // the tone only exists near the resting pitch: steep roll-off above ``h1_cut * base_f0``
      const h1Gain = 1.0 / Math.sqrt(1.0 + Math.pow(f0[i] / f0Ref, 6));
      v += voice.h1 * h1Gain * Math.sin(2.0 * Math.PI * phase[i]) * av[i] * am * sh;
    }
    voiced[i] = v;
    if ((i & MASK) === MASK) yield NaN;
  }
  yield 0.14;

  const breath = voice.breathiness;
  const ah = perSample("ah");
  // aspiration: bursts of breath plus a little steady breath under the voicing
  const asp = yield* normalSteps(rng, n);
  for (let i = 0; i < n; i++) {
    asp[i] *= ah[i] * 1.0 + av[i] * breath * 0.12 * (0.4 + 0.6 * flow[i]);
  }
  yield 0.16;
  if (hpSos) sosfilt(hpSos, asp, true);
  const exc = asp; // exc = voiced + asp
  for (let i = 0; i < n; i++) exc[i] += voiced[i];
  yield 0.2;

  // -- vocal tract (cascade, per frame) ----------------------------------
  const t = voice.tract;
  const hasLf = voice.lf_notch > 0.0;
  const nMain = hasLf ? 10 : 8;
  const cm = new Float64Array(nMain * 6);
  const cn = new Float64Array(2 * 6);
  const cf = new Float64Array(6);
  const zm = new Float64Array(2 * nMain);
  const zn = new Float64Array(2 * 2);
  const zf = new Float64Array(2);

  const mainGain = new Float64Array(nf);
  const nasalGain = new Float64Array(nf);
  const af = ch.af;
  const ffc = ch.ffc;

  const yMain = exc; // filtered in place, frame by frame
  const yNas = voiced; // the murmur path is fed with the voiced part only
  const yFric = new Float64Array(n); // diff of white noise: tilted up, sounds like "ss"
  {
    let prev = rng.normal();
    for (let i = 0; i < n; i++) {
      const cur = rng.normal();
      yFric[i] = cur - prev;
      prev = cur;
      if ((i & MASK) === MASK) yield NaN;
    }
  }
  yield 0.26;

  for (let i = 0; i < nf; i++) {
    const nas = clip(ch.nasal[i], 0.0, 1.0);
    const clo = clip(ch.closure[i], 0.0, 1.0);
    const b1 = ch.b1[i] * (1.0 + 1.1 * nas);
    const b2 = ch.b2[i] * (1.0 + 0.5 * nas);
    const tilt = ch.tilt[i] * voice.brightness * (1.0 - 0.72 * clo);
    const notchBz = NOTCH_BW * (1.0 - nas) + 45.0 * nas;

    let o = 0;
    lowpass1Into(cm, o, tilt, sr); o += 6;
    if (hasLf) {
      antiInto(cm, o, voice.lf_notch * t, voice.lf_notch_bw, sr); o += 6;
      resInto(cm, o, voice.lf_notch * t, 3.0 * voice.lf_notch_bw + 60.0, sr); o += 6;
    }
    resInto(cm, o, ch.f1[i] * t, b1, sr); o += 6;
    resInto(cm, o, ch.f2[i] * t, b2, sr); o += 6;
    resInto(cm, o, ch.f3[i] * t, voice.bw3, sr); o += 6;
    resInto(cm, o, ch.f4[i] * t, voice.bw4, sr); o += 6;
    resInto(cm, o, voice.f5 * t, voice.bw5, sr); o += 6;
    antiInto(cm, o, NOTCH_F * t, notchBz, sr); o += 6;
    resInto(cm, o, NOTCH_F * t, NOTCH_BW, sr);
    resInto(cn, 0, NASAL_POLE * t, NASAL_POLE_BW, sr);
    resInto(cn, 6, NASAL_POLE2 * t, NASAL_POLE2_BW, sr);
    resInto(cf, 0, ffc[i], ffc[i] * 0.55, sr);

    mainGain[i] = 1.0 - 0.9 * clo;
    nasalGain[i] = (0.55 * nas + 0.5 * clo) * 3.2;

    const s0 = i * hop;
    const s1 = s0 + hop;
    sosBlock(cm, 0, nMain, yMain, s0, s1, zm);
    sosBlock(cn, 0, 2, yNas, s0, s1, zn);
    sosBlock(cf, 0, 1, yFric, s0, s1, zf);
    if ((i & 255) === 255) yield 0.26 + 0.64 * (i / nf);
  }
  yield 0.9;

  const gm = interpFrames(mainGain, hop, n);
  const gn = interpFrames(nasalGain, hop, n);
  const gf = interpFrames(af, hop, n);
  yield 0.91;
  const y = yMain;
  for (let i = 0; i < n; i++) y[i] = y[i] * gm[i] + yNas[i] * gn[i] * 0.5 + yFric[i] * gf[i] * 0.6;
  yield 0.92;

  // broadband noise floor under all voiced/breathy activity (recording grit)
  if (voice.floor > 0.0) {
    const sum = new Float64Array(nf);
    for (let i = 0; i < nf; i++) sum[i] = ch.av[i] + ch.ah[i] + ch.af[i];
    const act = interpFrames(sum, hop, n);
    const grit = perSample("grit");
    const floorNoise = yield* normalSteps(rng, n);
    sosfilt(hpSos ?? flattenSos(highpass(350.0 * voice.tract, sr)), floorNoise, true);
    for (let i = 0; i < n; i++) y[i] += voice.floor * grit[i] * clip(act[i], 0.0, 1.0) * floorNoise[i];
  }
  yield 0.95;

  // DC / rumble removal
  sosfilt(dcblock(sr), y, true);

  return voice.chorus > 0.0 ? chorus(y, sr, voice.chorus, rng) : y;
}

/** Render control tracks to a mono Float64Array (synchronously). */
export function render(tr, voice, sr, seed = 0) {
  const g = renderSteps(tr, voice, sr, seed);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}

/** Add a slightly detuned, slowly drifting double of the voice. */
export function chorus(y, sr, amount, rng) {
  const n = y.length;
  const out = new Float64Array(n);
  const rnd = rng.random() * 6.28;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const lfo = 0.0035 * (1 + 0.3 * Math.sin(2 * Math.PI * 0.31 * t + rnd));
    const delay = (0.014 + lfo * Math.sin(2 * Math.PI * 0.63 * t)) * sr;
    let idx = i - delay;
    idx = idx < 0 ? 0 : idx > n - 1 ? n - 1 : idx;
    const i0 = Math.floor(idx);
    const i1 = Math.min(i0 + 1, n - 1);
    const fr = idx - i0;
    const dbl = y[i0] * (1 - fr) + y[i1] * fr;
    out[i] = y[i] * (1.0 - 0.3 * amount) + dbl * amount;
  }
  return out;
}
