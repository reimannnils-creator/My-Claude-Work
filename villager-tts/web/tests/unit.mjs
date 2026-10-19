// Unit tests. Reference values come from the Python implementation (unit_ref.json, written by
// gen_unit_ref.py); the rest are properties that must hold for any correct implementation.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CENTERS, fft, ltasBands, pitchTrack, spectrogram } from "../src/analysis.js";
import { VillagerTTS, lofi, runAsync, runSync } from "../src/engine.js";
import { event_units, EVENT_LIST, VARIANTS, setEventFit } from "../src/events.js";
import {
  anti, butterHighpassSos, dcblock, flattenSos, lowpass1, res, sosBlock, sosfilt,
} from "../src/filters.js";
import { g2p, syllabify } from "../src/phonology.js";
import * as prosody from "../src/prosody.js";
import { smoothNoise, glottalDerivative, interpFrames } from "../src/synth.js";
import * as textproc from "../src/textproc.js";
import { CHANNELS, FRAME_S, Tracks, hanning } from "../src/tracks.js";
import { Unit } from "../src/units.js";
import { Rng, hash01, hash32, hash_pm, pyMod, pySum, roundHalfEven } from "../src/util.js";
import { VOICES, get_voice, makeVoice, withVoice } from "../src/voice.js";
import { crc32, makeZip } from "../src/zip.js";
import { decodeWav, encodeWav, toInt16 } from "../src/wav.js";
import { Report, deepDiff, maxAbsDiff } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));

const unitFields = (u) => ({ ...u });
const itemJson = (i) => ({
  kind: i.kind, name: i.name, value: i.value, end: i.end,
  words: i.words.map((w) => ({ text: w.text, punct: w.punct, caps: w.caps, emph: w.emph })),
});
const sylJson = (s) => ({ ...s });

/** Frobenius-free helper: max |a-b| over equally long arrays of numbers. */
const maxd = (a, b) => maxAbsDiff(Array.from(a), Array.from(b));

export async function runUnit(R = new Report("unit")) {
  const ref = JSON.parse(readFileSync(join(here, "unit_ref.json"), "utf-8"));

  // ============================================================== util / python semantics
  R.test("util: hash32/hash01/hash_pm == Python (FNV-1a + murmur3, UTF-8, Trennzeichen U+001F)", () => {
    for (const h of ref.hash) {
      const a = hash32(...h.parts);
      if (a !== h.h32) return { ok: false, info: `${JSON.stringify(h.parts)}: ${a} != ${h.h32}` };
      if (hash01(...h.parts) !== h.h01 || hash_pm(...h.parts) !== h.pm) return { ok: false, info: `01/pm ${JSON.stringify(h.parts)}` };
    }
    return { ok: true, info: `${ref.hash.length} Werte exakt` };
  });
  R.test("util: Hash-Beispielwerte (fest eingetragen, aus Python)", () =>
    hash32("") === 2872998923 && hash32("Hallo", 0, "melody") === 3266037837 && hash32("ä") === 519959299 &&
    hash32("yes", 1, 0, "dur") === 2787460407 && hash01("") === 0.6689221884589642 && hash01("Hallo", 0, "melody") === 0.7604336917866021);
  R.test("util: roundHalfEven == Pythons round()", () => {
    const cases = [[0.5, 0], [1.5, 2], [2.5, 2], [3.5, 4], [-0.5, -0], [-1.5, -2], [-2.5, -2], [2.4999, 2], [2.5001, 3],
      [0, 0], [7, 7], [-7.2, -7], [1e15 + 0.5, 1e15]];
    for (const [x, y] of cases) if (roundHalfEven(x) !== y) return { ok: false, info: `${x} -> ${roundHalfEven(x)} statt ${y}` };
    return true;
  });
  R.test("util: Math.round != roundHalfEven bei Halben (Falle bleibt beachtet)", () => Math.round(2.5) === 3 && roundHalfEven(2.5) === 2);
  R.test("util: pyMod == Python-Modulo", () => {
    const cases = [[-1, 3, 2], [-7, 3, 2], [7, -3, -2], [5, 3, 2], [-0.5, 2, 1.5], [6, 3, 0], [-6, 3, 0]];
    for (const [a, b, r] of cases) if (pyMod(a, b) !== r) return { ok: false, info: `${a} % ${b}` };
    return true;
  });
  R.test("util: pySum (Neumaier) == fsum-nahe Summe", () => {
    const xs = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
    return pySum(xs) === 5.5 && pySum([]) === 0 && pySum([1e100, 1.0, -1e100]) === 1.0;
  });
  R.test("util: Rng deterministisch, Gleichverteilung, Normalverteilung (Mittel 0, Varianz 1)", () => {
    const a = new Rng(5), b = new Rng(5), c = new Rng(6);
    let same = true, diff = false;
    for (let i = 0; i < 100; i++) { const x = a.u32(); if (x !== b.u32()) same = false; if (x !== c.u32()) diff = true; }
    const r = new Rng(123);
    let s = 0, mn = 1, mx = 0;
    const N = 200000;
    for (let i = 0; i < N; i++) { const u = r.random(); s += u; mn = Math.min(mn, u); mx = Math.max(mx, u); }
    const g = new Rng(99).standardNormal(N);
    let m = 0, v = 0, k4 = 0;
    for (const x of g) m += x;
    m /= N;
    for (const x of g) { v += (x - m) ** 2; k4 += (x - m) ** 4; }
    v /= N; k4 /= N * v * v;
    const ok = same && diff && Math.abs(s / N - 0.5) < 0.005 && mn >= 0 && mx < 1 && Math.abs(m) < 0.01 && Math.abs(v - 1) < 0.02 && Math.abs(k4 - 3) < 0.1;
    return { ok, info: `uniform Mittel ${(s / N).toFixed(4)}, normal Mittel ${m.toFixed(4)} Var ${v.toFixed(4)} Kurtosis ${k4.toFixed(2)}` };
  });

  // ===================================================================== text front end
  R.test("textproc: Zahlwörter de/en == Python (Zahlen bis 10^30)", () => {
    for (const r of ref.numbers) {
      const n = BigInt(r.n);
      const de = textproc.number_to_words(n, true);
      const en = textproc.number_to_words(n, false);
      if (de !== r.de || en !== r.en) return { ok: false, info: `${r.n}: "${de}" / "${en}"` };
    }
    return { ok: true, info: `${ref.numbers.length} Zahlen x 2 Sprachen` };
  });
  R.test("textproc: Zahlwörter (Beispiele aus den Python-Tests)", () => {
    const t = textproc.number_to_words;
    return t(0, true) === "null" && t(21, true) === "einundzwanzig" && t(100, true) === "einhundert" &&
      t(1999, true) === "tausendneunhundertneunundneunzig" && t(1000, true) === "tausend" &&
      t(21, false) === "twenty one" && t(305, false) === "three hundred five" && t(12000, false) === "twelve thousand" &&
      t(12345678901, false).split(" ")[0] === "one" && t(-5, true) === "minus fünf" && t(1000000, true) === "eine Million" &&
      t(2000000, true) === "zwei Millionen";
  });
  R.test("textproc: Dezimalziffern aller Schriften (Nd) == Python int()", () => {
    const nd = Object.entries(ref.digits.nd);
    for (const [cp, v] of nd) {
      const ch = String.fromCodePoint(+cp);
      if (!/^\p{Nd}$/u.test(ch) || textproc.digitValue(ch) !== v) return { ok: false, info: `U+${(+cp).toString(16)}: ${textproc.digitValue(ch)} != ${v}` };
    }
    return { ok: textproc.asciiDigits("a٣b१०") === "a3b10", info: `${nd.length} Ziffern (Python: Unicode ${ref.digits.unicode})` };
  });
  R.test("textproc: Parse-Markup == Python (Events, Pausen, Modifier, Zahlen, URLs, Umlaute, Unicode-Ziffern ...)", () => {
    for (const r of ref.parse) {
      const got = textproc.parse(r.text, r.lang).map(itemJson);
      const d = deepDiff(got, r.items, 1e-12);
      if (d) return { ok: false, info: `${JSON.stringify(r.text)} [${r.lang}]${d}` };
    }
    return { ok: true, info: `${ref.parse.length} Texte exakt` };
  });
  R.test("textproc: Sprachenerkennung == Python", () => {
    for (const r of ref.detect_lang) if (textproc.detect_lang(r.text) !== r.lang) return { ok: false, info: JSON.stringify(r.text) };
    return true;
  });
  R.test("textproc: Markup-Besonderheiten", () => {
    const P = (t, l = "en") => textproc.parse(t, l);
    const a = P("Hi [yes] [pause 300ms] [no 2] ok");
    const ok1 = a.map((i) => i.kind).join() === "phrase,event,pause,event,phrase" && a[1].name === "yes" &&
      Math.abs(a[2].value - 0.3) < 1e-12 && a[3].value === 2;
    const ok2 = P("[ja]", "de")[0].name === "yes" && P("[nein]", "de")[0].name === "no" && P("[aua]", "de")[0].name === "hurt";
    const m = P("[pitch +3] a [speed 1.5] b [reset]").filter((i) => i.kind === "mod").map((i) => `${i.name}=${i.value}`).join();
    const ok3 = m === "pitch=3,speed=1.5,reset=0";
    const w = P("Das ist SEHR gut, I am", "de")[0].words.map((x) => x.caps).join();
    const ok4 = w === "false,false,true,false";
    const words = P("Sieh https://x.y/z 😀 an", "de").flatMap((i) => i.words.map((x) => x.text)).join();
    const ok5 = words === "Sieh,an";
    const ok6 = P("", "de").length === 0 && P("   \n\t ", "de").length === 0;
    const ok7 = P("Was?!", "de")[0].end === "?" && P("Nein!!!", "de")[0].end === "!" && P("Hallo...", "de")[0].end === "…";
    const ok8 = P("5-6", "de")[0].words.every((x) => x.text !== "minus") && P("3,5 und -2", "de")[0].words.map((x) => x.text).slice(0, 3).join() === "drei,Komma,fünf";
    return { ok: ok1 && ok2 && ok3 && ok4 && ok5 && ok6 && ok7 && ok8, info: [ok1, ok2, ok3, ok4, ok5, ok6, ok7, ok8].map(Number).join("") };
  });
  R.test("textproc: [pause inf] / [pitch nan] stürzen nicht ab (Abweichung: Standardwert statt inf)", () => {
    const it = textproc.parse("[pause inf] [pitch nan] [speed 1e999]", "en");
    return it.length === 3 && it.every((i) => Number.isFinite(i.value));
  });

  // ==================================================================== phonology
  R.test("phonology: g2p und Silben == Python (alle Testwörter x 2 Sprachen, mit/ohne Funktionswort)", () => {
    for (const r of ref.syllabify) {
      const p = g2p(r.word, r.lang);
      let d = deepDiff(p, r.g2p, 0);
      if (d) return { ok: false, info: `g2p ${r.word}/${r.lang}${d}` };
      d = deepDiff(syllabify(r.word, r.lang).map(sylJson), r.syls, 0);
      if (d) return { ok: false, info: `syl ${r.word}/${r.lang}${d}` };
      d = deepDiff(syllabify(r.word, r.lang, true).map(sylJson), r.syls_fw, 0);
      if (d) return { ok: false, info: `syl_fw ${r.word}/${r.lang}${d}` };
    }
    return { ok: true, info: `${ref.syllabify.length} Wort/Sprache-Paare` };
  });
  R.test("phonology: Silbenzahlen (Python-Tests)", () => {
    const de = { Hallo: 2, Dorf: 1, Smaragde: 3, Reisender: 3, Bibliothekar: 5, Brot: 1, Zombie: 2, "Straße": 2, Schmied: 1, verlassen: 3, Dorfbewohner: 4 };
    const en = { hello: 2, villager: 3, trade: 1, emerald: 3, night: 1, the: 1, make: 1, table: 2 };
    for (const [w, n] of Object.entries(de)) if (syllabify(w, "de").length !== n) return { ok: false, info: w };
    for (const [w, n] of Object.entries(en)) if (syllabify(w, "en").length !== n) return { ok: false, info: w };
    for (const w of ["hm", "mmm", "pst", "Brr", "hmm", "psst"]) if (syllabify(w, "de").length !== 1) return { ok: false, info: w };
    const hm = syllabify("hm", "de")[0];
    return hm.onset === "h" && hm.coda === "m" && syllabify("", "de").length === 0 && syllabify("123", "de").length === 0 && syllabify("'", "de").length === 0;
  });
  R.test("phonology: max()-Gleichstand wie Python (Onset: letzter, Koda: erster Konsonant)", () => {
    // "Strumpf": cluster s-t-r (onset prio: s=6,t=3,r=2 -> s); "Ring"/"Bank" cluster codas
    const a = syllabify("Strumpf", "de")[0];
    const b = syllabify("Pfeffer", "de");
    const c = syllabify("Katze", "de")[0];
    return a.onset === "sh" && b[0].onset === "f" && c.coda !== undefined;
  });

  // ===================================================================== tracks
  R.test("tracks: _idx rundet halbe Werte zur geraden Zahl (Python round)", () => {
    const tr = new Tracks(1.0);
    // 2.5 frames -> 2, 3.5 frames -> 4 (exactly representable products avoid float noise)
    return tr._idx(2.5 * FRAME_S) === roundHalfEven(2.5 * FRAME_S / FRAME_S) && roundHalfEven(2.5) === 2 && roundHalfEven(3.5) === 4;
  });
  R.test("tracks: ramp/hold/poly und Lückenfüllung (np.interp-Semantik)", () => {
    const tr = new Tracks(0.03); // 20 frames
    tr.ramp("f1", 3 * FRAME_S, 6 * FRAME_S, 100, 400);
    tr.hold("f1", 10 * FRAME_S, 12 * FRAME_S, 700);
    tr.ramp("av", 6 * FRAME_S, 3 * FRAME_S, 1, 0); // reversed order swaps the ends
    tr.poly("creak", [0.0, 0.0045, 0.003], [0, 1, 0.5]); // time runs backwards -> clamped
    const d = tr.data.f1;
    const ok1 = Math.abs(d[3] - 100) < 1e-9 && Math.abs(d[4] - 200) < 1e-9 && Math.abs(d[6] - 400) < 1e-9 && Number.isNaN(d[7]) && d[11] === 700;
    const ch = tr.finalize();
    const ok2 = ch.av.length === tr.n && ch.f1.length === tr.n;
    // hold channels interpolate over the gap and extend flat at the ends
    const g = new Tracks(0.03);
    g.ramp("f1", 3 * FRAME_S, 3 * FRAME_S, 100);
    g.ramp("f1", 9 * FRAME_S, 9 * FRAME_S, 400);
    const raw = g.finalize().f1; // smoothed, so only check monotone + bounds
    let mono = true;
    for (let i = 1; i < raw.length; i++) if (raw[i] < raw[i - 1] - 1e-9) mono = false;
    return { ok: ok1 && ok2 && mono && raw[0] >= 100 - 1e-9 && raw[raw.length - 1] <= 400 + 1e-9, info: `${ok1} ${ok2} ${mono}` };
  });
  R.test("tracks: Smoothing = Hann-Fenster (np.hanning) mit Kantenfortsetzung, Konstanten bleiben", () => {
    const h = hanning(5);
    const expect = [0, 0.5, 1, 0.5, 0];
    if (maxd(h, expect) > 1e-15) return { ok: false, info: "hanning" };
    const tr = new Tracks(0.05);
    tr.hold("pitch", 0, 0.05, 3.25);
    const p = tr.finalize().pitch;
    return Math.max(...p) - Math.min(...p) < 1e-12 && Math.abs(p[0] - 3.25) < 1e-12;
  });
  R.test("tracks: Kanalliste/Glättungskonstanten wie Python (19 Kanäle)", () => Object.keys(CHANNELS).length === 19 && CHANNELS.pitch[1] === 0.014 && CHANNELS.af[0] === "zero");

  // ================================================================== events / plans
  R.test("events: alle Geräusche x Varianten (-1..5) x Seeds == Python", () => {
    for (const r of ref.events) {
      const got = event_units(r.name, r.variant, r.seed).map(unitFields);
      const d = deepDiff(got, r.units, 1e-12);
      if (d) return { ok: false, info: `${r.name} v${r.variant} s${r.seed}${d}` };
    }
    return { ok: true, info: `${ref.events.length} Fälle auf 1e-12` };
  });
  R.test("events: Feinabstimmung (event_fit.json-Overrides) == Python, explizite/leere Overrides", () => {
    setEventFit(ref.events_fit.fit);
    try {
      for (const r of ref.events_fit.units) {
        const d = deepDiff(event_units(r.name, r.variant, r.seed).map(unitFields), r.units, 1e-12);
        if (d) return { ok: false, info: `${r.name} v${r.variant}${d}` };
      }
    } finally {
      setEventFit(null);
    }
    const e = ref.events_fit.explicit;
    let d = deepDiff(event_units(e.name, e.variant, e.seed, e.overrides).map(unitFields), e.units, 1e-12);
    if (!d) d = deepDiff(event_units("yes", 0, 0, []).map(unitFields), ref.events_fit.explicit_empty, 1e-12);
    return { ok: !d, info: d || `${ref.events_fit.units.length} Fälle mit Overrides, ${Object.keys(ref.events_fit.fit).length} Takes` };
  });
  R.test("events: unbekanntes Ereignis wirft Fehler, Listen stimmen", () => {
    let threw = false;
    try { event_units("foo"); } catch { threw = true; }
    return threw && EVENT_LIST.join() === "ambient,yes,no,hurt,death,trade,celebrate" && VARIANTS.hurt === 4;
  });
  R.test("prosody/layout: Pläne (Stimmen, Zeichensetzung, Modifier, Chunks) == Python", () => {
    let nUnits = 0;
    let nChunks = 0;
    for (const r of ref.plans) {
      const tts = new VillagerTTS({ voice: r.voice, seed: r.opts.seed ?? 0, speed: r.opts.speed ?? 1.0, pitch: r.opts.pitch ?? 0.0 });
      const lang = textproc.detect_lang(r.text);
      if (lang !== r.lang) return { ok: false, info: `Sprache bei ${JSON.stringify(r.text.slice(0, 30))}` };
      const items = textproc.parse(r.text, lang);
      const units = prosody.plan(items, tts.voice, lang, tts.seed, tts.pitch, 1.0);
      let d = deepDiff(units.map(unitFields), r.units, 1e-9);
      if (d) return { ok: false, info: `units ${JSON.stringify(r.text.slice(0, 30))}${d}` };
      const rate = Math.max(0.25, tts.voice.speed * tts.speed);
      const chunks = VillagerTTS.layout(units, tts.voice, rate);
      if (chunks.length !== r.chunks.length) return { ok: false, info: `Chunks ${chunks.length} != ${r.chunks.length}` };
      chunks.forEach(([tr, tEnd, tl], k) => {
        const rc = r.chunks[k];
        if (d) return;
        if (tr.n !== rc.n) d = `n ${tr.n} != ${rc.n}`;
        else if (Math.abs(tEnd - rc.end) > 1e-9) d = `end ${tEnd} != ${rc.end}`;
        else d = deepDiff(tl, rc.timeline, 1e-9, ".timeline");
        if (!d) {
          const ch = tr.finalize();
          for (const [name, sum] of Object.entries(rc.sums)) {
            if (Math.abs(pySum(ch[name]) - sum) > 1e-6 * Math.max(1, Math.abs(sum))) { d = `Summe ${name}: ${pySum(ch[name])} != ${sum}`; break; }
            let mx = 0;
            for (const v of ch[name]) mx = Math.max(mx, Math.abs(v));
            if (Math.abs(mx - rc.maxabs[name]) > 1e-9 * Math.max(1, mx)) { d = `max ${name}`; break; }
          }
        }
      });
      if (d) return { ok: false, info: `layout ${JSON.stringify(r.text.slice(0, 30))}: ${d}` };
      nUnits += units.length;
      nChunks += chunks.length;
    }
    return { ok: true, info: `${ref.plans.length} Pläne, ${nUnits} Units, ${nChunks} Chunks; Kanalsummen/-maxima exakt` };
  });

  R.test("Differentialtest: Zufallstexte (Markup, Zahlen, Satzzeichen, Symbole) -> items, units, Layout == Python", () => {
    let nUnits = 0;
    for (const [k, r] of ref.fuzz.entries()) {
      const tts = new VillagerTTS({ voice: r.voice, seed: r.seed, speed: r.opts.speed, pitch: r.opts.pitch });
      const lang = textproc.detect_lang(r.text);
      const fail = (what, d) => ({ ok: false, info: `#${k} ${JSON.stringify(r.text.slice(0, 60))} ${what}${d}` });
      if (lang !== r.lang) return fail("Sprache", "");
      const items = textproc.parse(r.text, lang);
      let d = deepDiff(items.map(itemJson), r.items, 1e-12);
      if (d) return fail("items", d);
      const units = prosody.plan(items, tts.voice, lang, r.seed, r.opts.pitch, 1.0);
      d = deepDiff(units.map(unitFields), r.units, 1e-9);
      if (d) return fail("units", d);
      const chunks = VillagerTTS.layout(units, tts.voice, Math.max(0.25, tts.voice.speed * r.opts.speed));
      if (chunks.map((c) => c[0].n).join() !== r.n.join() || chunks.some((c, i) => Math.abs(c[1] - r.end[i]) > 1e-9)) return fail("Layout", "");
      nUnits += units.length;
    }
    return { ok: true, info: `${ref.fuzz.length} Texte, ${nUnits} Units, alle Voice-Presets` };
  });

  // ===================================================================== voices
  R.test("voice: Presets, with_/get_voice, unbekannte Felder", () => {
    let threw1 = false, threw2 = false;
    try { get_voice("gibtsnicht"); } catch (e) { threw1 = /Unbekannte Stimme/.test(e.message); }
    try { makeVoice({ foo: 1 }); } catch (e) { threw2 = /Unbekannte Stimmenfelder: foo/.test(e.message); }
    const b = VOICES.baby;
    const zb = VOICES["zombie-baby"];
    return threw1 && threw2 && b.base_f0 === 102 * 1.5 && b.tract === 1.5 && zb.speed === 0.6 * 1.5 && zb.shape.join() === "601,1669,2750,3957" &&
      Object.isFrozen(VOICES.villager) && withVoice(VOICES.villager, { hum: 0.1 }).hum === 0.1 && get_voice(VOICES.zombie).name === "zombie";
  });

  // ===================================================================== filters
  R.test("filters: Butterworth-Hochpass (SOS) == scipy.signal.butter, 1e-9", () => {
    let worst = 0;
    for (const r of ref.filters.butter) {
      const sos = flattenSos(butterHighpassSos(r.order, Math.min(r.fc, 0.45 * r.sr) / (r.sr / 2)));
      if (r.fc > 0.45 * r.sr) continue;
      const m = maxd(sos, r.sos.flat());
      worst = Math.max(worst, m);
      if (m > 1e-9) return { ok: false, info: `order ${r.order} fc ${r.fc} sr ${r.sr}: ${m}` };
    }
    return { ok: true, info: `${ref.filters.butter.length} Entwürfe, max. Abweichung ${worst.toExponential(2)}` };
  });
  R.test("filters: _res/_anti/_lowpass1/_dcblock == Python", () => {
    for (const r of ref.filters.res) if (maxd(res(r.f, r.bw, r.sr), r.sos) > 1e-12) return { ok: false, info: "res" };
    for (const r of ref.filters.anti) if (maxd(anti(r.f, r.bw, r.sr), r.sos) > 1e-12) return { ok: false, info: "anti" };
    for (const r of ref.filters.lowpass1) if (maxd(lowpass1(r.fc, r.sr), r.sos) > 1e-12) return { ok: false, info: "lowpass1" };
    for (const [sr, sos] of Object.entries(ref.filters.dcblock)) if (maxd(dcblock(+sr)[0], sos[0]) > 1e-12) return { ok: false, info: "dcblock" };
    return true;
  });
  R.test("filters: Butterworth-Frequenzgang (-3 dB bei fc, Sperrbereich, Durchlass)", () => {
    const mag = (sos, w) => {
      let hr = 1, hi = 0;
      for (const [b0, b1, b2, , a1, a2] of sos) {
        const e1r = Math.cos(w), e1i = -Math.sin(w), e2r = Math.cos(2 * w), e2i = -Math.sin(2 * w);
        const nr = b0 + b1 * e1r + b2 * e2r, ni = b1 * e1i + b2 * e2i;
        const dr = 1 + a1 * e1r + a2 * e2r, di = a1 * e1i + a2 * e2i;
        const q = dr * dr + di * di;
        const tr_ = (nr * dr + ni * di) / q, ti = (ni * dr - nr * di) / q;
        [hr, hi] = [hr * tr_ - hi * ti, hr * ti + hi * tr_];
      }
      return Math.hypot(hr, hi);
    };
    const sr = 44100, fc = 374.34;
    const sos = butterHighpassSos(6, fc / (sr / 2));
    const atFc = mag(sos, (2 * Math.PI * fc) / sr);
    const dc = mag(sos, 1e-6);
    const high = mag(sos, Math.PI * 0.9);
    const oct = mag(sos, (2 * Math.PI * fc / 2) / sr); // one octave below: ~ -36 dB for order 6
    return { ok: Math.abs(atFc - Math.SQRT1_2) < 1e-6 && dc < 1e-9 && Math.abs(high - 1) < 5e-3 && Math.abs(20 * Math.log10(oct) + 36.1) < 0.6,
      info: `|H(fc)|=${atFc.toFixed(6)} (0.707107), |H(DC)|=${dc.toExponential(1)}, |H(0.9 Nyq)|=${high.toFixed(4)}, 1 Okt. darunter ${(20 * Math.log10(oct)).toFixed(1)} dB` };
  });
  R.test("filters: sosfilt blockweise mit Zustand == am Stück (Direktform II transponiert)", () => {
    const sos = flattenSos([...butterHighpassSos(6, 0.02), [0.3, 0.1, -0.2, 1, -0.5, 0.2]]);
    const r = new Rng(3);
    const x = r.standardNormal(1000);
    const whole = sosfilt(sos, x);
    const blk = Float64Array.from(x);
    const z = new Float64Array(2 * (sos.length / 6));
    for (let s = 0; s < 1000; s += 66) sosBlock(sos, 0, sos.length / 6, blk, s, Math.min(1000, s + 66), z);
    // reference: textbook difference equation of the first section only
    const one = sosfilt([[0.2, 0.3, 0.1, 1, -0.4, 0.1]], Float64Array.of(1, 0, 0, 0, 0, 0, 0));
    const y = [];
    const bb = [0.2, 0.3, 0.1], aa = [1, -0.4, 0.1];
    for (let n = 0; n < 7; n++) {
      let v = 0;
      for (let k = 0; k < 3; k++) if (n - k >= 0) v += bb[k] * (n - k === 0 ? 1 : 0);
      for (let k = 1; k < 3; k++) if (n - k >= 0) v -= aa[k] * y[n - k];
      y.push(v);
    }
    return { ok: maxd(whole, blk) < 1e-12 && maxd(one, y) < 1e-12, info: `Block vs. Ganz ${maxd(whole, blk).toExponential(1)}, Differenzengleichung ${maxd(one, y).toExponential(1)}` };
  });
  R.test("synth: interpFrames == np.interp (Mitte, Ränder, ein Frame)", () => {
    const f = Float64Array.of(0, 10, 20, 15);
    const out = interpFrames(f, 4, 16); // pos = (k+0.5)/4 - 0.5
    const exp = [];
    for (let k = 0; k < 16; k++) {
      const pos = (k + 0.5) / 4 - 0.5;
      const j = Math.min(Math.max(Math.floor(pos), 0), 2);
      exp.push(pos <= 0 ? 0 : pos >= 3 ? 15 : f[j] + (pos - j) * (f[j + 1] - f[j]));
    }
    return maxd(out, exp) < 1e-12 && interpFrames(Float64Array.of(2), 8, 8).every((v) => v === 2);
  });
  R.test("synth: _smooth_noise hat Einheitsvarianz und Mittel 0; Glottis-Fluss in [0,1]", () => {
    const rng = new Rng(4);
    const y = smoothNoise(rng, 50000, 44100, 6.0);
    let m = 0, v = 0;
    for (const x of y) m += x;
    m /= y.length;
    for (const x of y) v += (x - m) ** 2;
    v /= y.length;
    const n = 20000;
    const f0 = new Float64Array(n).fill(110), oq = new Float64Array(n).fill(0.9), creak = new Float64Array(n);
    const { d, flow, phase } = glottalDerivative(f0, oq, creak, 0.02, new Rng(1), 44100);
    let fmin = 9, fmax = -9, bad = 0;
    for (let i = 0; i < n; i++) { fmin = Math.min(fmin, flow[i]); fmax = Math.max(fmax, flow[i]); if (!Number.isFinite(d[i])) bad++; }
    const cycles = phase[n - 1] - phase[0];
    const expect = (110 * n) / 44100;
    return { ok: Math.abs(v - 1) < 1e-6 && Math.abs(m) < 0.5 && fmin >= 0 && fmax <= 1 && bad === 0 && Math.abs(cycles - expect) < 0.05 * expect, info: `Var ${v.toFixed(6)}, Zyklen ${cycles.toFixed(1)} (erwartet ${expect.toFixed(1)})` };
  });

  // ===================================================================== wav / post
  R.test("wav: Header, Rundung (Banker's), Clipping, Hin- und Rückweg", () => {
    const x = Float64Array.of(0, 1, -1, 0.5, 1.5, -2, 0.5 / 32767, 3.5 / 32767);
    const pcm = toInt16(x);
    const bytes = encodeWav(x, 22050);
    const str = (o, n) => String.fromCharCode(...bytes.subarray(o, o + n));
    const dv = new DataView(bytes.buffer);
    const back = decodeWav(bytes);
    return pcm.join() === "0,32767,-32767,16384,32767,-32768,0,4" && bytes.length === 44 + 16 && str(0, 4) === "RIFF" && str(8, 8) === "WAVEfmt " &&
      dv.getUint32(24, true) === 22050 && dv.getUint16(22, true) === 1 && dv.getUint16(34, true) === 16 && str(36, 4) === "data" && dv.getUint32(40, true) === 16 &&
      back.sr === 22050 && back.samples.length === 8 && Math.abs(back.samples[3] - 0.5) < 1e-4;
  });
  R.test("engine: lofi hält die Länge, quantisiert, wiederholt Samples", () => {
    const y = new Float64Array(200).map((_, i) => Math.sin(i / 7));
    const a = lofi(y, 44100, 1.0);
    const b = lofi(y, 44100, 0.0);
    return a.length === 200 && a[1] === a[0] && a[3] === a[0] && maxd(b, y) < 1 / 2 ** 14 && new Set(Array.from(a)).size < 60;
  });

  // ================================================================ engine (properties)
  const tts = new VillagerTTS();
  const speechA = tts.synthesize("Hallo Reisender!");
  R.test("engine: Float32Array in [-1, 1], endlich, normalisiert, Rückgabeform", () => {
    const x = speechA.samples;
    let mx = 0, fin = true;
    for (const v of x) { if (!Number.isFinite(v)) fin = false; mx = Math.max(mx, Math.abs(v)); }
    return x instanceof Float32Array && speechA.sr === 44100 && fin && mx <= 1 && mx > 0.5 && speechA.duration > 1 && speechA.units.length > 0 &&
      Array.isArray(speechA.timeline[0]) && speechA.lang === "de";
  });
  R.test("engine: deterministisch (gleicher Text/Seed => identische Samples), Seed/Text ändern den Klang", () => {
    const b = new VillagerTTS().synthesize("Hallo Reisender!");
    const c = tts.synthesize("Hallo Reisender!", { seed: 1 });
    const d = tts.synthesize("Guten Tag Fremder!");
    const same = b.samples.length === speechA.samples.length && b.samples.every((v, i) => v === speechA.samples[i]);
    const diffSeed = c.samples.length !== speechA.samples.length || c.samples.some((v, i) => v !== speechA.samples[i]);
    const diffText = d.samples.length !== speechA.samples.length || d.samples.some((v, i) => v !== speechA.samples[i]);
    return same && diffSeed && diffText;
  });
  R.test("engine: Tempo skaliert die Dauer, Lautstärke skaliert die Amplitude, lofi hält die Länge", () => {
    const slow = tts.synthesize("Hast du Brot für mich?", { speed: 0.5 }).duration;
    const norm = tts.synthesize("Hast du Brot für mich?", { speed: 1.0 }).duration;
    const fast = tts.synthesize("Hast du Brot für mich?", { speed: 2.0 }).duration;
    const peak = (s) => s.samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const q = peak(tts.synthesize("Hallo", { volume: 0.25 })) / peak(tts.synthesize("Hallo", { volume: 1.0 }));
    const a = tts.synthesize("Hallo Reisender!");
    const l = tts.synthesize("Hallo Reisender!", { lofi: 1.0 });
    return { ok: slow > 1.5 * norm && fast < 0.7 * norm && Math.abs(q - 0.25) < 0.01 && l.samples.length === a.samples.length && l.samples.some((v, i) => v !== a.samples[i]),
      info: `Dauer ${slow.toFixed(2)}/${norm.toFixed(2)}/${fast.toFixed(2)} s, Lautstärkeverhältnis ${q.toFixed(3)}` };
  });
  R.test("engine: leere/seltsame Eingaben liefern endliches Audio (kurz bzw. ohne Absturz)", () => {
    for (const t of ["", "   ", "...", "!!!", "[pause 100ms]", "😀"]) {
      const s = tts.synthesize(t);
      if (!s.samples.every(Number.isFinite) || s.duration >= 1.0) return { ok: false, info: JSON.stringify(t) };
    }
    for (const t of ["日本語のテキスト", "Привет", "a".repeat(500), "\n\n\n", "1234567890123456789", "ß ä ö ü É ñ", "[[[[]]]]", "[yes", "yes]",
      "[pause -5]", "[pause abc]", "[speed 0]", "[pitch x]", "[yes 1e30]", "[pause 99999]"]) {
      const s = tts.synthesize(t);
      if (!s.samples.every(Number.isFinite)) return { ok: false, info: JSON.stringify(t) };
    }
    return true;
  });
  R.test("engine: extreme Tempi und Abtastraten sind endlich", () => {
    for (const sp of [0.1, 0.3, 4.0, 8.0]) {
      if (!tts.synthesize("Hast du Brot? Nein... [yes] Schön!", { speed: sp }).samples.every(Number.isFinite)) return { ok: false, info: `speed ${sp}` };
    }
    for (const sr of [16000, 22050, 48000]) {
      const s = new VillagerTTS({ sr }).synthesize("Hallo");
      if (s.sr !== sr || !s.samples.every(Number.isFinite) || s.duration < 0.3) return { ok: false, info: `sr ${sr}` };
    }
    return true;
  });
  R.test("engine: Anfang/Ende leise, Timeline geordnet und im Audio, [pause] verlängert", () => {
    const x = speechA.samples;
    let last = 0, ordered = true;
    for (const [label, s, e] of speechA.timeline) { if (s < last - 1e-9 || e <= s || !label) ordered = false; last = e; }
    const a = new VillagerTTS().synthesize("Hallo Reisender").duration;
    const b = new VillagerTTS().synthesize("Hallo [pause 1000ms] Reisender").duration;
    return Math.abs(x[0]) < 1e-3 && Math.abs(x[x.length - 1]) < 1e-3 && ordered && last <= speechA.duration && Math.abs(b - a - 1.0) < 0.15;
  });
  R.test("engine: Intonation (Frage steigt, Aussage fällt, Pitch-Option +12 Halbtöne ~ x2)", () => {
    const slope = (text) => {
      const s = new VillagerTTS().synthesize(text);
      const [, s0, e0] = s.timeline[s.timeline.length - 1];
      // fmin 88 Hz: the creaky end of a statement otherwise often yields an octave error (80 Hz)
      const { times, f0 } = pitchTrack(s.samples, s.sr, 88.0, 450.0);
      const v = [];
      times.forEach((t, i) => { if (t >= s0 && t < e0 - 0.15 * (e0 - s0) && f0[i] > 0) v.push(f0[i]); });
      const k = Math.max(3, v.length >> 2);
      const med = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];
      return 12 * Math.log2(med(v.slice(-k)) / med(v.slice(0, k)));
    };
    const q = slope("Hast du Brot?");
    const st = slope("Hast du Brot.");
    const medF = (o) => {
      const s = new VillagerTTS().synthesize("Hallo Reisender, hast du Brot", o);
      const { f0 } = pitchTrack(s.samples, s.sr);
      const v = f0.filter((f) => f > 0).sort((p, q) => p - q);
      return v[v.length >> 1];
    };
    const ratio = medF({ pitch: 12 }) / medF({});
    return { ok: q > 1.5 && st < -1.0 && Math.abs(ratio - 2) < 0.12, info: `Frage ${q.toFixed(1)} st, Aussage ${st.toFixed(1)} st, +12 st -> x${ratio.toFixed(2)}` };
  });
  R.test("engine: Stimmen-Reihenfolge der Tonhöhe (zombie < villager < baby)", () => {
    const med = (voice) => {
      const s = new VillagerTTS({ voice }).synthesize("Hallo Reisender, hast du Brot");
      const { f0 } = pitchTrack(s.samples, s.sr);
      const v = f0.filter((f) => f > 0).sort((p, q) => p - q);
      return v[v.length >> 1];
    };
    const z = med("zombie"), v = med("villager"), b = med("baby");
    return { ok: z < v && v < b, info: `${z.toFixed(0)} < ${v.toFixed(0)} < ${b.toFixed(0)} Hz` };
  });
  R.test("engine: event() für alle Geräusche/Varianten", () => {
    for (const name of EVENT_LIST) {
      for (let v = 0; v < VARIANTS[name]; v++) {
        const s = tts.event(name, v);
        if (!(s.duration > 0.1) || !s.samples.every(Number.isFinite)) return { ok: false, info: `${name} ${v}` };
      }
    }
    return true;
  });
  R.test("engine: Aliase und Fehler (deutsche Namen, unbekannte Stimme)", () => {
    const a = tts.synthesize("[ja] [nein]");
    let threw = false;
    try { new VillagerTTS({ voice: "xyz" }); } catch { threw = true; }
    return a.units.length > 0 && threw;
  });
  await R.testAsync("engine: synthesizeAsync == synthesize (Bit-genau), Fortschritt monoton, Abbruch", async () => {
    const text = "Hallo Reisender! Ich habe frische Smaragde für dich.";
    const sync = tts.synthesize(text);
    const prog = [];
    const asy = await tts.synthesizeAsync(text, {}, { onProgress: (p) => prog.push(p), budgetMs: 0 });
    const same = asy.samples.length === sync.samples.length && asy.samples.every((v, i) => v === sync.samples[i]);
    const monotone = prog.every((p, i) => i === 0 || p >= prog[i - 1]) && prog.length > 5 && prog[prog.length - 1] === 1;
    const ac = new AbortController();
    let aborted = false;
    try {
      await tts.synthesizeAsync(text, {}, { signal: ac.signal, onProgress: () => ac.abort(), budgetMs: 0 });
    } catch (e) { aborted = e.name === "AbortError"; }
    return { ok: same && monotone && aborted, info: `${prog.length} Fortschrittsmeldungen, Abbruch ${aborted}` };
  });
  R.test("engine: lange Texte werden an Pausen in Chunks geteilt und ergeben ein stimmiges Ganzes", () => {
    const text = ("Das ist ein langer Satz mit vielen Wörtern. ").repeat(18);
    const t0 = performance.now();
    const s = tts.synthesize(text);
    const ms = performance.now() - t0;
    const chunks = VillagerTTS.layout(s.units, tts.voice, 1);
    let last = 0, ordered = true;
    for (const [, a, b] of s.timeline) { if (a < last - 1e-9 || b <= a) ordered = false; last = b; }
    return { ok: chunks.length >= 2 && ordered && last <= s.duration + 1e-9 && s.samples.every(Number.isFinite), info: `${s.duration.toFixed(1)} s Audio in ${(ms / 1000).toFixed(2)} s, ${chunks.length} Chunks` };
  });
  R.test("engine: Rechenzeit eines ~10-s-Satzes < 2 s (Node)", () => {
    const text = "Hallo Reisender! Ich habe frische Smaragde für dich. Möchtest du handeln? Heute kostet das Brot drei Smaragde, und zwei Äpfel kosten fünf. Komm näher, mein Freund!";
    const t0 = performance.now();
    const s = tts.synthesize(text);
    const ms = performance.now() - t0;
    return { ok: ms < 2000 && s.duration > 8, info: `${s.duration.toFixed(1)} s Audio in ${(ms / 1000).toFixed(2)} s` };
  });

  // ===================================================================== analysis
  R.test("analysis: FFT == naive DFT, Parseval", () => {
    const n = 64;
    const r = new Rng(8);
    const re = r.standardNormal(n), im = new Float64Array(n);
    const dre = new Float64Array(n), dim = new Float64Array(n);
    for (let k = 0; k < n; k++) for (let t = 0; t < n; t++) { dre[k] += re[t] * Math.cos((2 * Math.PI * k * t) / n); dim[k] -= re[t] * Math.sin((2 * Math.PI * k * t) / n); }
    const e0 = re.reduce((a, b) => a + b * b, 0);
    fft(re, im);
    const e1 = re.reduce((a, b, i) => a + b * b + im[i] * im[i], 0) / n;
    return maxd(re, dre) < 1e-9 && maxd(im, dim) < 1e-9 && Math.abs(e0 - e1) < 1e-9;
  });
  R.test("analysis: pitchTrack findet 150-Hz-Sinus; LTAS: Weißes Rauschen ~ flach, 22 Bänder", () => {
    const sr = 44100;
    const sine = new Float64Array(sr).map((_, i) => Math.sin((2 * Math.PI * 150 * i) / sr));
    const { f0 } = pitchTrack(sine, sr);
    const v = f0.filter((f) => f > 0);
    const noise = new Rng(2).standardNormal(sr * 2);
    const l = ltasBands(noise, sr);
    const spread = Math.max(...l.slice(3, 20)) - Math.min(...l.slice(3, 20));
    // pink-ish slope of 1/3-octave bands of white noise: +1 dB per band (bandwidth grows ~26 %) is NOT expected
    // because the bands are averaged per bin (mean), so white noise is flat.
    return { ok: CENTERS.length === 22 && v.length > 90 && v.every((f) => Math.abs(f - 150) < 1.5) && spread < 2.5, info: `${v.length} Frames, LTAS-Spreizung weißes Rauschen ${spread.toFixed(2)} dB` };
  });
  R.test("analysis: Spektrogramm-Form", () => {
    const sp = spectrogram(new Float64Array(8000).map((_, i) => Math.sin(i / 3)), 16000, 512, 128, 4000);
    return sp.bins === 129 && sp.frames === 1 + Math.floor((8000 - 512) / 128) && sp.data.length === sp.frames * sp.bins && sp.data.every(Number.isFinite);
  });
  // ========================================================================== zip
  R.test("zip: CRC-32-Prüfwert, gültiges Archiv (lokaler Header, Zentralverzeichnis, Endsatz)", () => {
    if (crc32(new TextEncoder().encode("123456789")) !== 0xcbf43926) return false;
    const data = encodeWav(new Float32Array(4410).map((_, i) => 0.3 * Math.sin(i / 7)), 44100);
    const zip = makeZip([{ name: "villager_äö.wav", data }]);
    const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    const nameLen = new TextEncoder().encode("villager_äö.wav").length;
    const eocd = zip.length - 22;
    const ok =
      dv.getUint32(0, true) === 0x04034b50 &&
      dv.getUint16(8, true) === 0 &&                       // stored
      dv.getUint32(14, true) === crc32(data) &&
      dv.getUint32(18, true) === data.length && dv.getUint32(22, true) === data.length &&
      dv.getUint32(eocd, true) === 0x06054b50 && dv.getUint16(eocd + 10, true) === 1 &&
      dv.getUint32(dv.getUint32(eocd + 16, true), true) === 0x02014b50 &&   // central dir where promised
      dv.getUint32(dv.getUint32(eocd + 16, true) + 42, true) === 0 &&       // its entry points at offset 0
      zip.slice(30 + nameLen, 30 + nameLen + data.length).every((b, i) => b === data[i]);
    return { ok, info: `${zip.length} Bytes` };
  });
  return R;
}
