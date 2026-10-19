// The public entry point: text in, villager out (port of engine.py).
//
//   const tts = new VillagerTTS({ voice: "villager", seed: 0 });
//   const speech = tts.synthesize("Hallo Reisender! Hast du Smaragde?");
//   speech.samples (Float32Array), speech.sr, speech.timeline, speech.units, speech.duration
//
// `synthesizeAsync` renders the same thing but hands control back to the event loop every few
// milliseconds (so a page stays responsive) and reports progress.

import { paint_unit, unit_duration } from "./gestures.js";
import * as prosody from "./prosody.js";
import { renderSteps } from "./synth.js";
import { Tracks } from "./tracks.js";
import * as textproc from "./textproc.js";
import { clip, drain, hash32, pySum, roundHalfEven } from "./util.js";
import { get_voice } from "./voice.js";

export const DEFAULT_SR = 44100;
export const LEAD_IN = 0.05;
export const TAIL = 0.12;

/** The result of a synthesis: audio plus timing information for lip-sync. */
export class Speech {
  constructor(samples, sr, text = "", lang = "en", timeline = [], units = []) {
    this.samples = samples; // Float32Array, mono, [-1, 1]
    this.sr = sr;
    this.text = text;
    this.lang = lang;
    this.timeline = timeline; // [[label, start_s, end_s], ...]
    this.units = units;
  }

  get duration() {
    return this.samples.length / this.sr;
  }

  get length() {
    return this.samples.length;
  }
}

export class VillagerTTS {
  constructor({
    voice = "villager", sr = DEFAULT_SR, lang = "auto", seed = 0, speed = 1.0, pitch = 0.0,
    volume = 1.0, lofi = 0.0, peak_db = -1.5, peakDb = undefined,
  } = {}) {
    this.voice = get_voice(voice);
    this.sr = Math.trunc(sr);
    this.lang = lang;
    this.seed = seed;
    this.speed = speed;
    this.pitch = pitch;
    this.volume = volume;
    this.lofi = lofi;
    this.peak_db = peakDb ?? peak_db;
  }

  // ------------------------------------------------------------------ API
  /** Render `text`. Overrides: voice, lang, seed, speed, pitch, volume, lofi (noiseVariant: tests). */
  synthesize(text, overrides = {}) {
    return runSync(this.synthesizeSteps(text, overrides));
  }

  /**
   * Like `synthesize`, but cooperative: yields to the event loop regularly.
   * `opts.onProgress(fraction)` is called with 0..1, `opts.signal` (AbortSignal) cancels.
   */
  synthesizeAsync(text, overrides = {}, opts = {}) {
    return runAsync(this.synthesizeSteps(text, overrides), opts);
  }

  /** Render one of the villager's sound events (ambient, yes, no, hurt, death, ...). */
  event(name, variant = 0, overrides = {}) {
    return this.synthesize(`[${name} ${variant}]`, overrides);
  }

  eventAsync(name, variant = 0, overrides = {}, opts = {}) {
    return this.synthesizeAsync(`[${name} ${variant}]`, overrides, opts);
  }

  /** Generator behind synthesize(): yields progress (0..1), returns the Speech. */
  *synthesizeSteps(text, overrides = {}) {
    const o = {
      voice: this.voice, lang: this.lang, seed: this.seed, speed: this.speed,
      pitch: this.pitch, volume: this.volume, lofi: this.lofi, ...overrides,
    };
    const voice = get_voice(o.voice);
    const lang = o.lang === "auto" ? textproc.detect_lang(text) : o.lang;
    const items = textproc.parse(text, lang);
    const units = prosody.plan(items, voice, lang, o.seed, o.pitch, 1.0);
    return yield* this._renderUnits(units, voice, lang, text, o);
  }

  // -------------------------------------------------------------- internals
  *_renderUnits(units, voice, lang, text, o) {
    const sr = this.sr;
    const rate = Math.max(0.25, voice.speed * o.speed);
    const timeline = [];
    const parts = [];
    let offset = 0.0;
    const chunks = VillagerTTS.layout(units, voice, rate);
    yield 0.0;
    for (let ci = 0; ci < chunks.length; ci++) {
      const [tr, t_end, chunkTimeline] = chunks[ci];
      for (const [label, s, e] of chunkTimeline) timeline.push([label, offset + s, offset + e]);
      // `noiseVariant` (optional, tests) re-rolls only the noise: same plan, other realisation
      const seedParts = [text, o.seed, voice.name, "noise", ci];
      if (o.noiseVariant) seedParts.push(o.noiseVariant);
      const y = yield* scaledSteps(
        renderSteps(tr, voice, sr, VillagerTTS.seed32(...seedParts)),
        ci / chunks.length, (ci + 1) / chunks.length);
      const nEnd = Math.min(y.length, Math.trunc((t_end + (ci === chunks.length - 1 ? TAIL : 0.0)) * sr));
      parts.push(y.subarray(0, nEnd));
      offset += nEnd / sr;
    }
    if (!timeline.length) return new Speech(new Float32Array(Math.trunc(sr * 0.1)), sr, text, lang, [], units);

    let total = 0;
    for (const p of parts) total += p.length;
    const y = new Float64Array(total);
    let pos = 0;
    for (const p of parts) { y.set(p, pos); pos += p.length; }
    return new Speech(this._post(y, sr, y.length / sr, o), sr, text, lang, timeline, units);
  }

  /**
   * Lay units out in time and paint the control tracks. Returns one `[tracks, end_time,
   * timeline]` per chunk (long input is cut at pauses).
   */
  static layout(units, voice, rate) {
    const out = [];
    const chunks = splitChunks(units, voice, rate);
    chunks.forEach((chunk, ci) => {
      const lead = ci === 0 ? LEAD_IN : 0.0;
      const total = lead + pySum(chunk.map((u) => unit_duration(u, voice, rate) + u.gap_after / (rate * u.rate)))
        + TAIL + 0.1;
      const tr = new Tracks(total);
      let t = lead;
      const timeline = [];
      chunk.forEach((u, ui) => {
        if (u.kind === "pause") {
          t += u.pause / (rate * u.rate);
          return;
        }
        const start = t;
        t = paint_unit(tr, u, t, voice, rate, 1000 * ci + ui);
        timeline.push([u.tag, start, t]);
        t += u.gap_after / (rate * u.rate);
      });
      out.push([tr, t, timeline]);
    });
    return out;
  }

  /** 32-bit seed for the noise generator of one chunk. */
  static seed32(...parts) {
    return hash32(...parts);
  }

  _post(y, sr, end_time, o) {
    const nEnd = Math.min(y.length, Math.trunc(end_time * sr));
    y = y.subarray(0, nEnd);
    let peak = 0;
    for (let i = 0; i < y.length; i++) {
      const a = Math.abs(y[i]);
      if (a > peak) peak = a;
    }
    peak += 1e-12;
    const th = Math.tanh(1.5);
    for (let i = 0; i < y.length; i++) {
      // gentle saturation: the "game audio" thickness
      y[i] = Math.tanh(1.5 * (y[i] / peak)) / th;
    }
    if (o.lofi > 0) y = lofi(y, sr, Number(o.lofi));
    const gain = Math.pow(10, this.peak_db / 20);
    const vol = clip(Number(o.volume), 0.0, 2.0);
    for (let i = 0; i < y.length; i++) y[i] = y[i] * gain * vol;
    // short fades to avoid clicks
    const k = Math.min(y.length >> 1, Math.trunc(0.006 * sr));
    if (k > 0) {
      for (let i = 0; i < k; i++) {
        const r = k === 1 ? 0.0 : i / (k - 1);
        y[i] *= r;
        y[y.length - 1 - i] *= r;
      }
    }
    const out = new Float32Array(y.length);
    for (let i = 0; i < y.length; i++) out[i] = clip(y[i], -1.0, 1.0);
    return out;
  }
}

/** Cut long input at pauses so rendering memory stays bounded. */
function splitChunks(units, voice, rate, max_s = 14.0) {
  const chunks = [[]];
  let acc = 0.0;
  for (const u of units) {
    chunks[chunks.length - 1].push(u);
    acc += unit_duration(u, voice, rate) + u.gap_after / (rate * u.rate);
    if (u.kind === "pause" && acc >= max_s) {
      chunks.push([]);
      acc = 0.0;
    }
  }
  const nonEmpty = chunks.filter((c) => c.length);
  return nonEmpty.length ? nonEmpty : [[]];
}

/** Cheap bit/sample-rate reduction (amount 0..1). */
export function lofi(y, sr, amount) {
  amount = clip(amount, 0.0, 1.0);
  const hold = Math.max(1, roundHalfEven(1 + amount * (sr / 11025.0 - 1)));
  const n = y.length;
  if (hold > 1) {
    const held = new Float64Array(n);
    for (let i = 0; i < n; i++) held[i] = y[i - (i % hold)];
    y = held;
  }
  const bits = 16 - 8 * amount;
  const levels = Math.pow(2.0, bits - 1);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = roundHalfEven(y[i] * levels) / levels;
  return out;
}

/** One-shot convenience: synthesize("Hallo", { voice: "baby", seed: 3 }). */
export function synthesize(text, kw = {}) {
  const ctorKeys = ["voice", "sr", "lang", "seed", "speed", "pitch", "volume", "lofi", "peak_db", "peakDb"];
  const ctor = {};
  const rest = {};
  for (const [k, v] of Object.entries(kw)) (ctorKeys.includes(k) ? ctor : rest)[k] = v;
  return new VillagerTTS(ctor).synthesize(text, rest);
}

// -------------------------------------------------------------- generator drivers
/** Re-scale a render generator's 0..1 progress into [lo, hi] while delegating its result. */
function* scaledSteps(gen, lo, hi) {
  let last = lo;
  for (;;) {
    const r = gen.next();
    if (r.done) return r.value;
    if (Number.isFinite(r.value)) last = Math.max(last, lo + (hi - lo) * r.value); // NaN = keep progress
    yield last;
  }
}

export const runSync = drain;

/** Hand control back to the event loop (setImmediate/MessageChannel are not clamped or
 *  throttled in background tabs the way setTimeout is). */
export function yieldToEventLoop() {
  if (typeof setImmediate === "function") return new Promise((r) => setImmediate(r));
  if (typeof MessageChannel === "function") {
    return new Promise((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => { port1.close(); resolve(); };
      port2.postMessage(0);
    });
  }
  return new Promise((r) => setTimeout(r, 0));
}

const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export async function runAsync(gen, { onProgress = null, signal = null, budgetMs = 12 } = {}) {
  let last = nowMs();
  for (;;) {
    if (signal && signal.aborted) throw new DOMException("Abgebrochen", "AbortError");
    const r = gen.next();
    if (r.done) {
      if (onProgress) onProgress(1);
      return r.value;
    }
    if (nowMs() - last >= budgetMs) {
      if (onProgress) onProgress(r.value);
      await yieldToEventLoop();
      last = nowMs();
    }
  }
}
