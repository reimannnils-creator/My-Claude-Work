// Golden tests: compare the port against web/tests/golden.json (written by tools/dump_golden.py).
//
//  (a) items and units: exact (numbers 1e-6, strings/bools exact)
//  (b) timeline: 1e-4
//  (c) control tracks: same length, every channel 1e-3
//  (d) audio statistics (the noise generator differs, so only statistics are compared):
//      duration +-0.01 s, 1/3-octave long-term spectrum RMS < 3 dB, median f0 +-6 %, no NaN/Inf

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { CENTERS, ltasBands, median, pitchTrack } from "../src/analysis.js";
import { VillagerTTS } from "../src/engine.js";
import * as prosody from "../src/prosody.js";
import { FRAME_S } from "../src/tracks.js";
import * as textproc from "../src/textproc.js";
import { VOICES } from "../src/voice.js";
import { Report, deepDiff, fmt, maxAbsDiff } from "./lib.mjs";
import { CODAS, HUM_SHAPE, MURMUR_SHAPE, ONSETS, VOWELS } from "../src/phones.js";

const here = dirname(fileURLToPath(import.meta.url));
export const goldenPath = join(here, "golden.json");

export const LTAS_TOL_DB = 3.0;
export const F0_TOL = 0.06;
export const DUR_TOL = 0.01;

/** RMS difference (dB) between two LTAS vectors over the bands above 75 Hz (as tools/ltas_plot.py). */
export function ltasRms(a, b) {
  let s = 0;
  let n = 0;
  CENTERS.forEach((fc, k) => {
    if (fc > 75) { s += (a[k] - b[k]) ** 2; n++; }
  });
  return Math.sqrt(s / n);
}

export function medianVoicedF0(x, sr) {
  const { f0 } = pitchTrack(x, sr);
  const v = f0.filter((f) => f > 0);
  return v.length ? median(v) : 0.0;
}

export async function runGolden(report = new Report("golden"), { verbose = true } = {}) {
  const g = JSON.parse(readFileSync(goldenPath, "utf-8"));
  const R = report;

  // ----------------------------------------------------------- static tables / voices
  R.test("Konstanten: FRAME_S", () => FRAME_S === g.frame_s);
  R.test("Stimmen: alle Voice-Presets identisch zu golden.json (voices)", () => {
    const names = Object.keys(g.voices).sort();
    if (names.join() !== Object.keys(VOICES).sort().join()) return { ok: false, info: `Namen ${names.join()}` };
    for (const name of names) {
      const d = deepDiff(JSON.parse(JSON.stringify(VOICES[name])), g.voices[name], 1e-12);
      if (d) return { ok: false, info: `${name}${d}` };
    }
    return { ok: true, info: `${names.length} Stimmen, Zahlen auf 1e-12` };
  });
  R.test("Tabellen: Vokale, Onsets, Codas, Hum/Murmur-Form identisch (tables)", () => {
    const t = g.tables;
    const dv = deepDiff(VOWELS, t.vowels, 0) || deepDiff(HUM_SHAPE, t.hum_shape, 0) ||
      deepDiff(MURMUR_SHAPE, t.murmur_shape, 0) || deepDiff(JSON.parse(JSON.stringify(ONSETS)), t.onsets, 0) ||
      deepDiff(JSON.parse(JSON.stringify(CODAS)), t.codas, 0);
    return { ok: !dv, info: dv || "exakt" };
  });

  // ---------------------------------------------------------------------- cases
  for (let ci = 0; ci < g.cases.length; ci++) {
    const c = g.cases[ci];
    const inp = c.input;
    const label = `Fall ${ci} (${inp.voice ?? "villager"}) "${inp.text.slice(0, 40)}${inp.text.length > 40 ? "…" : ""}"`;
    const tts = new VillagerTTS({
      voice: inp.voice ?? "villager", seed: inp.seed ?? 0, speed: inp.speed ?? 1.0, pitch: inp.pitch ?? 0.0,
    });
    const t0 = performance.now();
    const lang = textproc.detect_lang(inp.text);
    const items = textproc.parse(inp.text, lang);
    const units = prosody.plan(items, tts.voice, lang, tts.seed, tts.pitch, 1.0);
    const rate = Math.max(0.25, tts.voice.speed * tts.speed);
    const chunks = VillagerTTS.layout(units, tts.voice, rate);

    R.check(`${label}: Sprache`, lang === c.lang, `${lang}`);

    // (a) items / units
    const jsItems = items.map((i) => ({
      kind: i.kind, name: i.name, value: i.value, end: i.end,
      words: i.words.map((w) => ({ text: w.text, punct: w.punct, caps: w.caps, emph: w.emph })),
    }));
    let d = deepDiff(jsItems, c.items, 1e-6);
    R.check(`${label}: items (${items.length})`, !d, d || "exakt");
    const jsUnits = units.map((u) => ({ ...u }));
    d = deepDiff(jsUnits, c.units, 1e-6);
    R.check(`${label}: units (${units.length})`, !d, d || "alle Felder auf 1e-6");

    // (c) tracks
    const [tr, tEnd] = chunks[0];
    R.check(`${label}: chunks / Spurlänge n / Ende`,
      chunks.length === c.n_chunks && tr.n === c.tracks.n && Math.abs(tEnd - c.tracks.end) < 1e-5,
      `n=${tr.n} (Python ${c.tracks.n}), end=${tEnd.toFixed(6)} (Python ${c.tracks.end}), chunks=${chunks.length}`);
    if (c.tracks.channels) {
      const ch = tr.finalize();
      let worst = 0;
      let worstName = "";
      let lenOk = true;
      for (const [name, ref] of Object.entries(c.tracks.channels)) {
        if (!ch[name] || ch[name].length !== ref.length) { lenOk = false; worstName = name; break; }
        const m = maxAbsDiff(ch[name], ref);
        if (m > worst) { worst = m; worstName = name; }
      }
      const names = Object.keys(c.tracks.channels).length;
      R.check(`${label}: ${names} Kanäle des 1. Chunks`, lenOk && worst <= 1e-3,
        lenOk ? `max. Abweichung ${worst.toExponential(2)} (${worstName})` : `Länge von ${worstName} falsch`);
    }

    // render
    const speech = tts.synthesize(inp.text);
    const ms = performance.now() - t0;

    // (b) timeline
    {
      const a = speech.timeline;
      const b = c.timeline;
      let worst = 0;
      let ok = a.length === b.length;
      for (let i = 0; ok && i < a.length; i++) {
        if (a[i][0] !== b[i][0]) ok = false;
        worst = Math.max(worst, Math.abs(a[i][1] - b[i][1]), Math.abs(a[i][2] - b[i][2]));
      }
      R.check(`${label}: Timeline (${a.length} Silben)`, ok && worst <= 1e-4,
        ok ? `max. Abweichung ${worst.toExponential(2)}` : `Länge/Labels ${a.length} vs ${b.length}`);
    }

    // (d) audio statistics
    const x = speech.samples;
    let finite = true;
    let peak = 0;
    for (let i = 0; i < x.length; i++) {
      if (!Number.isFinite(x[i])) { finite = false; break; }
      peak = Math.max(peak, Math.abs(x[i]));
    }
    R.check(`${label}: Audio endlich, |x| <= 1`, finite && peak <= 1.0, `Spitze ${peak.toFixed(3)}, ${(ms / 1000).toFixed(2)} s Rechenzeit`);
    const dDur = Math.abs(speech.duration - c.audio.duration);
    R.check(`${label}: Dauer`, dDur <= DUR_TOL && speech.sr === c.audio.sr,
      `${speech.duration.toFixed(4)} s (Python ${c.audio.duration} s), Δ ${dDur.toFixed(4)}`);
    const ltas = ltasBands(x, speech.sr);
    const dB = ltasRms(ltas, c.audio.ltas);
    R.check(`${label}: Langzeitspektrum`, dB < LTAS_TOL_DB, `RMS-Abweichung ${dB.toFixed(2)} dB (Grenze ${LTAS_TOL_DB})`);
    const f0 = medianVoicedF0(x, speech.sr);
    const rel = Math.abs(f0 / c.audio.f0_median - 1);
    if (rel <= F0_TOL) {
      R.check(`${label}: Median-f0`, true, `${f0.toFixed(1)} Hz (Python ${c.audio.f0_median} Hz), Δ ${(rel * 100).toFixed(1)} %`);
    } else {
      // The median of a short utterance can jump between two clusters of the pitch track
      // depending on the noise realisation (Python itself does, see README). Only then:
      // re-roll the noise a few times and require that the reference lies in the spread
      // of the medians that this very implementation produces (no wider than +-6 %).
      const meds = [f0];
      for (let v = 1; v <= 8; v++) meds.push(medianVoicedF0(tts.synthesize(inp.text, { noiseVariant: v }).samples, speech.sr));
      const lo = Math.min(...meds);
      const hi = Math.max(...meds);
      const unstable = hi / lo - 1 > F0_TOL;
      const inside = c.audio.f0_median >= lo * (1 - F0_TOL) && c.audio.f0_median <= hi * (1 + F0_TOL);
      R.check(`${label}: Median-f0`, unstable && inside,
        `${f0.toFixed(1)} Hz (Python ${c.audio.f0_median} Hz), Δ ${(rel * 100).toFixed(1)} % > 6 % -> Statistik instabil: ` +
        `9 Rauschvarianten ${lo.toFixed(1)}..${hi.toFixed(1)} Hz (Streuung ${((hi / lo - 1) * 100).toFixed(1)} %), ` +
        `Referenz ${inside ? "liegt darin" : "liegt AUSSERHALB"}`);
    }
    if (verbose) {
      let s = 0;
      for (let i = 0; i < x.length; i++) s += x[i] * x[i];
      const rms = Math.sqrt(s / x.length);
      console.log(`     (Info) RMS ${rms.toFixed(4)} (Python ${c.audio.rms})`);
    }
  }
  return R;
}
