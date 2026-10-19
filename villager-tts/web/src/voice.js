import { hasOwn } from "./util.js";

// Voice presets: the knobs that make a voice sound like *this* creature.
// All numbers are acoustic quantities, not magic factors (see voice.py, the source of truth).

const DEFAULTS = {
  name: "villager",
  // --- pitch
  base_f0: 102.0, // Hz, resting pitch
  melody: 1.0, // scales random "mumble melody" and accents
  variety: 1.0, // 0 = every syllable falls the same way, 1 = mixed shapes, lengths, hesitations
  // --- vocal tract
  tract: 1.0, // formant scale (<1 = bigger head, >1 = smaller)
  nasality: 0.012, // 0..1 nasal coupling during vowels
  hum: 0.8, // 0..1 blend of vowel formants towards the villager shape
  brightness: 4.93, // scales the spectral-tilt cutoff
  bw1: 221.0, // formant bandwidths in Hz (before nasal widening)
  bw2: 311.0,
  bw3: 289.0,
  bw4: 220.0,
  f5: 3500.0, // fixed upper formant, Hz
  bw5: 300.0,
  lf_notch: 241.0, // fixed spectral notch between f0 and F1 in the originals, Hz (0 = off)
  lf_notch_bw: 56.0, // its bandwidth, Hz
  shape: null, // [F1..F4] of the resting vowel; null = the villager's
  // --- voice quality
  breathiness: 4.0, // aspiration noise during voicing (HNR matched to the originals)
  growl: 0.0, // 0..1 base roughness (amplitude modulation)
  growl_rate: 38.0, // Hz, pulse rate of the growl
  creak: 0.0, // 0..1 base vocal fry
  jitter: 0.02, // relative period perturbation
  shimmer: 0.1, // relative amplitude perturbation
  open_quotient: 0.937, // glottal open phase, lower = pressed, ~1 = very breathy
  floor: 0.292, // broadband noise floor while speaking (0 = clean)
  h1: 1.09, // extra pure tone at f0 ("chest boom"), relative level
  h1_cut: 2.84, // the f0 tone fades above this many x base_f0 (18 dB/oct)
  source_hp: 3.67, // 6th-order high-pass on the pulse source, x base_f0 (0 = off)
  // --- speech behaviour
  speed: 1.0, // speaking-rate multiplier
  articulation: 0.35, // 0 = pure humming, 1 = consonants clearly audible
  coda_hum: 0.0, // chance that a syllable ends in a nasal "mm"
  chorus: 0.0, // 0..1 detuned double (thickens the voice)
};

export const VOICE_FIELDS = Object.keys(DEFAULTS);

/** A Voice is a plain frozen object with the fields of `Voice` in voice.py. */
export function makeVoice(overrides = {}) {
  const extra = Object.keys(overrides).filter((k) => !(k in DEFAULTS));
  if (extra.length) throw new Error(`Unbekannte Stimmenfelder: ${extra.sort().join(", ")}`);
  const v = { ...DEFAULTS, ...overrides };
  if (v.shape != null) v.shape = Object.freeze([...v.shape]);
  return Object.freeze(v);
}

/** Copy of `voice` with some fields replaced (Voice.with_). */
export function withVoice(voice, kw) {
  return makeVoice({ ...voice, ...kw });
}

export const VILLAGER = makeVoice();

// The game plays baby sounds 1.5x faster/higher: pitch, formants and tempo all scale together.
const BABY = 1.5;

const voices = {
  villager: VILLAGER,
  baby: withVoice(VILLAGER, {
    name: "baby", base_f0: VILLAGER.base_f0 * BABY, tract: BABY, speed: BABY,
    brightness: VILLAGER.brightness * BABY, growl_rate: VILLAGER.growl_rate * BABY,
  }),
  // Zombie villager (fitted to the original groans): ~60 Hz rumble, very noisy, long sounds
  zombie: withVoice(VILLAGER, {
    name: "zombie", base_f0: 79, shape: [601, 1669, 2750, 3957],
    hum: 0.9, bw1: 730, bw2: 899, bw3: 379, bw4: 224, f5: 3996,
    bw5: 303, lf_notch: 183, lf_notch_bw: 33, open_quotient: 0.747,
    breathiness: 1.12, floor: 0.13, brightness: 2.84, nasality: 0.0,
    h1: 0.213, source_hp: 1.77, growl: 0.55, growl_rate: 28.0, creak: 0.6,
    jitter: 0.05, shimmer: 0.2, melody: 0.7, speed: 0.6, articulation: 0.2,
  }),
  // same character, different size/mood
  trader: withVoice(VILLAGER, {
    name: "trader", base_f0: 110.0, melody: 1.35, speed: 1.05, articulation: 0.42, chorus: 0.12,
  }),
  elder: withVoice(VILLAGER, {
    name: "elder", base_f0: 84.0, tract: 0.96, melody: 0.8, creak: 0.4, growl: 0.2, speed: 0.88,
  }),
  nitwit: withVoice(VILLAGER, {
    name: "nitwit", base_f0: 90.0, melody: 0.45, growl: 0.3, creak: 0.2, speed: 0.82,
    articulation: 0.15,
  }),
  // pitch alternatives for A/B comparison by ear
  tief: withVoice(VILLAGER, { name: "tief", base_f0: 80.0, tract: 0.97 }),
  hoch: withVoice(VILLAGER, { name: "hoch", base_f0: 125.0, tract: 1.04 }),
};
voices["zombie-baby"] = withVoice(voices.zombie, {
  name: "zombie-baby", base_f0: voices.zombie.base_f0 * BABY, tract: BABY, speed: 0.6 * BABY,
  brightness: voices.zombie.brightness * BABY, growl_rate: voices.zombie.growl_rate * BABY,
});

export const VOICES = Object.freeze(voices);

/** Voice.from_dict: plain object (e.g. parsed JSON) -> Voice; unknown fields are an error. */
export function voiceFromDict(d) {
  return makeVoice(d);
}

/** Voice by preset name, or an object with voice fields. */
export function get_voice(nameOrVoice) {
  if (nameOrVoice && typeof nameOrVoice === "object") return makeVoice(nameOrVoice);
  if (hasOwn(VOICES, nameOrVoice)) return VOICES[nameOrVoice];
  throw new Error(
    `Unbekannte Stimme ${JSON.stringify(nameOrVoice)}. Verfügbar: ${Object.keys(VOICES).sort().join(", ")}`,
  );
}
