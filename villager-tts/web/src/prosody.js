// Prosody planner: parsed text -> list of Unit with pitch, timing and energy (prosody.py).
//
// The villager has no words, but it has intonation: statements fall, questions rise, shouting
// gets louder and rougher, commas leave the melody hanging. Per-word "mumble melody" is derived
// from a stable hash of the word, so the same sentence always sounds the same.

import { event_units } from "./events.js";
import { FUNCTION_WORDS, syllabify } from "./phonology.js";
import { Unit } from "./units.js";
import { hash01, hash_pm, pySum } from "./util.js";

// pause after a phrase, by its terminal punctuation (seconds, before speed)
export const PHRASE_PAUSE = { ".": 0.36, "!": 0.32, "?": 0.4, "…": 0.55, ",": 0.17, ";": 0.24, ":": 0.24, "": 0.0 };

const NUCLEUS_DUR = { 2: 0.17, 1: 0.12, 0: 0.075 };
const ENERGY = { 2: 1.0, 1: 0.82, 0: 0.62 };
const GLIDE = { 2: 9.0, 1: 5.0, 0: 2.6 };

class State {
  constructor(pitch = 0.0, speed = 1.0, volume = 1.0) {
    this.pitch = pitch; // semitone offset (user / [pitch] modifier)
    this.speed = speed;
    this.volume = volume;
  }
}

/** Build the full unit sequence for parsed input. */
export function plan(items, voice, lang, seed = 0, pitch = 0.0, volume = 1.0, emphasis = 1.0) {
  const units = [];
  let st = new State(pitch, 1.0, volume);
  let event_count = 0;
  let prev_off = 0.0;
  let first_phrase = true;
  for (const item of items) {
    if (item.kind === "mod") {
      if (item.name === "reset") {
        st = new State(pitch, 1.0, volume);
      } else if (item.name === "pitch") {
        st.pitch = pitch + item.value;
      } else if (item.name === "speed") {
        st.speed = item.value ? Math.max(0.3, item.value) : 1.0;
      } else if (item.name === "volume" || item.name === "energy") {
        st.volume = volume * (item.value ? item.value : 1.0);
      }
    } else if (item.kind === "pause") {
      units.push(new Unit({ kind: "pause", pause: item.value }));
    } else if (item.kind === "event") {
      const variant = item.value >= 0 ? BigInt(Math.trunc(item.value)) : event_count;
      for (const u of event_units(item.name, variant, seed)) {
        u.contour = u.contour.map(([f, p]) => [f, p + st.pitch]);
        u.energy *= st.volume;
        u.rate = st.speed;
        units.push(u);
      }
      units.push(new Unit({ kind: "pause", pause: 0.12, rate: st.speed }));
      event_count += 1;
    } else if (item.kind === "phrase") {
      const [newUnits, off] = planPhrase(item, voice, lang, seed, st, prev_off, first_phrase, emphasis);
      prev_off = off;
      for (const u of newUnits) {
        if (u.kind === "syl") u.rate *= st.speed; // [speed] also applies to spoken text
        units.push(u);
      }
      first_phrase = false;
    }
  }
  return units;
}

function planPhrase(item, voice, lang, seed, st, prev_off, first_phrase, emphasis) {
  const funcWords = FUNCTION_WORDS[lang] ?? FUNCTION_WORDS.en;
  const end = item.end;
  const q = end === "?";
  const ex = end === "!";

  // --- syllabify ---------------------------------------------------------
  const sylls = []; // [wordIndex, word, syllable]
  item.words.forEach((w, wi) => {
    const low = w.text.toLowerCase();
    const fw = funcWords.has(low) && !w.caps;
    for (const s of syllabify(w.text, lang, fw)) sylls.push([wi, w, s]);
  });
  const n = sylls.length;
  if (n === 0) return [[], prev_off];

  const register = st.pitch + (ex ? 1.5 : q ? 0.5 : 0.0);
  const mel = voice.melody * emphasis;
  const decl_total = 2.5 * Math.min(1.0, n / 7.0) * (!ex ? 1.0 : 0.4);

  // word-level melody: a random walk (so neighbours stay related), centred per phrase
  let offs = [];
  for (const [, w, s] of sylls) {
    if (s.word_initial) {
      prev_off = 0.4 * prev_off + 0.6 * hash_pm(w.text.toLowerCase(), seed, "melody") * 2.4;
    }
    offs.push(prev_off);
  }
  const centre = pySum(offs) / n;
  offs = offs.map((o) => o - 0.7 * centre);

  const units = [];
  sylls.forEach(([, w, s], k) => {
    const frac = k / Math.max(1, n - 1);
    const key = [w.text.toLowerCase(), seed];
    const syl_j = hash_pm(...key, k, "syl") * 0.8;

    // The original villager falls from ~190 Hz to ~100 Hz within each sound, so the accent of a
    // syllable is the *height of its glide start*, the plateau only drifts slowly.
    let glide = GLIDE[s.stress];
    if (!s.word_initial && s.stress === 2) glide *= 0.8;
    if (w.caps || w.emph) glide += 3.0;
    if (ex) glide *= 1.25;
    glide *= mel * (0.85 + 0.3 * hash01(...key, k, "g"));
    const plateau = register + offs[k] * mel + syl_j * mel - decl_total * (frac - 0.5)
      + (s.stress === 2 ? 0.6 : 0.0);

    // contour shape: a falling "uh", an arch like "HUH", a low flat grunt and a long drawl all occur
    const shape = pickShape(s.stress, hash01(...key, k, "shape"), voice.variety);

    // --- duration / energy
    let dur = NUCLEUS_DUR[s.stress] * (s.long ? 1.2 : 0.92);
    dur *= 1.0 + (0.13 + 0.15 * voice.variety) * hash_pm(...key, k, "dur");
    let energy = ENERGY[s.stress] * st.volume * (1.0 + 0.12 * voice.variety * hash_pm(...key, k, "en"));
    if (w.caps || w.emph) {
      dur *= 1.12;
      energy *= 1.22;
    }
    if (ex) {
      energy *= 1.18;
      dur *= 0.93;
    }
    energy *= 1.0 - 0.12 * frac;

    let onset = s.onset;
    // vowel-initial syllables start with the villager's breathy "h-"
    if (onset === "" && hash01(...key, k, "h") < (first_phrase && k === 0 ? 0.85 : 0.55)) onset = "h";
    if (onset === "r" && voice.growl >= 0.35) onset = "hr";
    const coda = s.coda;

    // optional nasal murmur at syllable end (off for the default villager)
    const p_hum = voice.coda_hum * (s.stress === 2 ? 0.95 : s.stress === 1 ? 0.35 : 0.15);
    const hum_coda = coda === "" && hash01(...key, k, "hum") < p_hum;

    if (shape === "drawl") {
      dur *= 1.55;
    } else if (shape === "low") {
      dur *= 0.9;
      energy *= 0.85;
    }
    const u = new Unit({ onset, v1: s.v1, v2: s.v2, coda, dur, energy, hum_coda, tag: w.text });
    if (w.caps || ex) u.growl = w.caps ? 0.3 : 0.15;
    u.creak = s.stress === 0 ? 0.15 : 0.0;
    if (shape === "arch") {
      u.contour = [[0.0, plateau + 0.55 * glide], [0.22, plateau + 1.1 * glide],
        [0.55, plateau + 0.35 * glide], [0.8, plateau], [1.0, plateau - 0.7]];
    } else if (shape === "low") {
      u.creak = Math.max(u.creak, 0.3);
      u.contour = [[0.0, plateau + 0.3 * glide], [0.25, plateau + 0.15 * glide],
        [0.5, plateau + 0.05 * glide], [0.75, plateau], [1.0, plateau - 0.8]];
    } else if (shape === "drawl") {
      u.creak = Math.max(u.creak, 0.25);
      u.contour = [[0.0, plateau + glide], [0.3, plateau + 0.8 * glide],
        [0.6, plateau + 0.3 * glide], [0.85, plateau], [1.0, plateau - 1.0]];
    } else {
      u.contour = [[0.0, plateau + glide], [0.18, plateau + 0.72 * glide],
        [0.42, plateau + 0.2 * glide], [0.7, plateau], [1.0, plateau - 0.7]];
    }

    // inter-word gap
    if (s.word_final && k < n - 1) {
      u.gap_after = 0.02 + 0.03 * hash01(...key, "gap");
      if (w.punct && ",;:".includes(w.punct[0])) u.gap_after += 0.05;
      // now and then the villager hesitates
      if (hash01(...key, k, "hesitate") < 0.12 * voice.variety) u.gap_after += 0.1 + 0.12 * hash01(...key, k, "hesitate2");
    }
    units.push(u);
  });

  shapePhraseEnd(units, end, voice);
  const pause = PHRASE_PAUSE[end] ?? 0.0;
  if (pause) units.push(new Unit({ kind: "pause", pause }));
  return [units, prev_off];
}

/** Deterministic choice of a syllable's pitch shape; `variety` 0 keeps the plain falling glide. */
function pickShape(stress, r, variety) {
  const probs = stress === 2 ? [["arch", 0.3], ["drawl", 0.15]]
    : stress === 1 ? [["arch", 0.2], ["low", 0.3]] : [["low", 0.55]];
  let acc = 0.0;
  for (const [name, p] of probs) {
    acc += p * Math.min(variety, 1.5);
    if (r < acc) return name;
  }
  return "fall";
}

/** Final-syllable intonation: statements sink, questions rise like the original "haggle". */
function shapePhraseEnd(units, end, voice) {
  const syl = units.filter((u) => u.kind === "syl");
  const last = syl[syl.length - 1];
  last.final = true;
  const mel = voice.melody;
  const plateau = last.contour[3][1]; // where the glide settles

  if (end === "?") {
    // haggle1 rises ~+7 st in 0.1 s, haggle2 ~+4 st: rise from a low start
    last.dur *= 1.3;
    last.contour = [[0.0, plateau + 1.0], [0.3, plateau + 1.5 * mel],
      [0.7, plateau + 5.0 * mel], [1.0, plateau + 8.0 * mel]];
    if (syl.length >= 2) {
      const prev = syl[syl.length - 2];
      prev.contour = prev.contour.map(([f, p]) => [f, p - 1.0 * f]);
    }
  } else if (end === "!") {
    last.dur *= 1.2;
    last.energy *= 1.15;
    last.growl = Math.max(last.growl, 0.2);
    last.contour = [[0.0, plateau + 11.0 * mel], [0.2, plateau + 8.0 * mel],
      [0.6, plateau + 1.0], [1.0, plateau - 2.0]];
  } else if (end === "," || end === ";" || end === ":") {
    last.dur *= 1.1;
    last.final = false;
    last.contour = [[0.0, plateau + 6.0 * mel], [0.3, plateau + 3.0 * mel],
      [1.0, plateau + 2.5 * mel]]; // hangs in the air: continuation
  } else if (end === "…") {
    last.dur *= 1.6;
    last.energy *= 0.8;
    last.rate = 0.85;
    last.contour = [[0.0, plateau + 7.0 * mel], [0.4, plateau + 1.0], [1.0, plateau - 4.0]];
    last.creak = 0.7;
    last.growl = Math.max(last.growl, 0.3);
  } else { // statement: sink into creak
    last.dur *= 1.3;
    last.energy *= 0.95;
    last.contour = [[0.0, plateau + 9.0 * mel], [0.2, plateau + 6.0 * mel],
      [0.5, plateau + 1.0], [1.0, plateau - 2.6]];
    last.creak = Math.max(last.creak, 0.5);
  }
}
