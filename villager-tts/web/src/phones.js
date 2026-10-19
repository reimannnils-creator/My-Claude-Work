import { hasOwn } from "./util.js";

// Static phonetic data: vowel formants and consonant gesture classes.
// Formants are adult-male reference values in Hz; the voice's `tract` factor rescales them at
// render time.

// vowel symbol -> [F1, F2, F3, F4]
export const VOWELS = {
  a: [740.0, 1150.0, 2500.0, 3400.0],
  e: [450.0, 2000.0, 2650.0, 3500.0],
  E: [600.0, 1750.0, 2550.0, 3450.0], // open e / ä
  i: [290.0, 2250.0, 3050.0, 3700.0],
  o: [440.0, 800.0, 2500.0, 3400.0],
  O: [600.0, 950.0, 2500.0, 3400.0], // open o
  u: [310.0, 780.0, 2300.0, 3300.0],
  y: [290.0, 1750.0, 2150.0, 3300.0], // ü
  Q: [420.0, 1450.0, 2250.0, 3300.0], // ö
  "@": [500.0, 1450.0, 2550.0, 3400.0], // schwa
};

// The villager's one resting vowel, an open, slightly pinched "uh" (fitted to the original
// sounds: median F1-F4 over all voiced frames).
export const HUM_SHAPE = [842.7, 1665.5, 2492.0, 3455.7];
// Mouth closed ("mm"): the sound leaves through the nose.
export const MURMUR_SHAPE = [250.0, 1000.0, 2300.0, 3300.0];

/** Formants of vowel `v` blended towards the voice's resting vowel (`shape`). */
export function vowel_formants(v, hum, shape = null) {
  const base = hasOwn(VOWELS, v) ? VOWELS[v] : VOWELS["@"];
  const sh = shape || HUM_SHAPE;
  return base.map((b, k) => (1.0 - hum) * b + hum * sh[k]);
}

function G(dur, kind, { noise = 0.0, center = 0.0, closure = 0.0, voiced = 0.0 } = {}) {
  return Object.freeze({ dur, kind, noise, center, closure, voiced });
}

export const ONSETS = {
  "": G(0.0, "none"),
  h: G(0.05, "breath", { noise: 0.85 }),
  hr: G(0.075, "growl_breath", { noise: 0.55 }),
  m: G(0.06, "nasal", { closure: 1.0, voiced: 0.5 }),
  n: G(0.05, "nasal", { closure: 0.85, voiced: 0.5 }),
  pb: G(0.048, "stop", { noise: 0.55, center: 1100.0, closure: 0.4, voiced: 0.12 }),
  td: G(0.044, "stop", { noise: 0.6, center: 4200.0, closure: 0.3, voiced: 0.12 }),
  kg: G(0.05, "stop", { noise: 0.6, center: 2100.0, closure: 0.35, voiced: 0.12 }),
  s: G(0.07, "fric", { noise: 0.95, center: 6200.0 }),
  sh: G(0.075, "fric", { noise: 2.3, center: 3300.0 }),
  f: G(0.06, "fric", { noise: 0.6, center: 5200.0 }),
  ch: G(0.065, "fric", { noise: 2.9, center: 2300.0 }),
  r: G(0.055, "rhotic"),
  l: G(0.045, "lateral"),
  j: G(0.04, "glide"),
  w: G(0.04, "glide"),
};

export const CODAS = {
  "": G(0.035, "release"),
  m: G(0.08, "nasal", { closure: 1.0, voiced: 0.8 }),
  n: G(0.07, "nasal", { closure: 0.85, voiced: 0.8 }),
  stop: G(0.05, "stop", { noise: 0.5, center: 2200.0 }),
  s: G(0.08, "fric", { noise: 0.9, center: 6200.0 }),
  sh: G(0.085, "fric", { noise: 2.2, center: 3300.0 }),
  f: G(0.07, "fric", { noise: 0.55, center: 5200.0 }),
  ch: G(0.08, "fric", { noise: 2.8, center: 2300.0 }),
  h: G(0.07, "breath", { noise: 0.7 }),
  r: G(0.07, "rhotic"),
  l: G(0.045, "lateral"),
};
