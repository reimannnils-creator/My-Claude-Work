// The villager's non-verbal repertoire: idle mumbling, yes, no, hurt, death, haggling (events.py).
//
// The shapes below were derived from measurements of the original game sounds (f0 contour,
// duration, amplitude envelope, noisiness) - nothing is played back from samples, every take is
// synthesized. Pitch is in semitones relative to the voice's base pitch.

import { EVENT_FIT } from "./event_fit.js";
import { Unit } from "./units.js";
import { hasOwn, hash_pm } from "./util.js";

// Per-take refinements found by tools/fit_events.py (log-mel match to the originals). The data
// lives in villagertts/event_fit.json; `node web/sync_fit.mjs` copies it into event_fit.js
// (empty object if the file does not exist).
let fit = EVENT_FIT;

/** Replace the refinement table (tests, experiments); `setEventFit(null)` restores the embedded one. */
export function setEventFit(table) {
  fit = table ?? EVENT_FIT;
}

export function load_fit() {
  return fit;
}

/** Apply one override object per unit (see tools/fit_events.py for the meaning of the keys). */
export function apply_overrides(units, ov) {
  const n = Math.min(units.length, ov.length);
  for (let i = 0; i < n; i++) {
    const u = units[i];
    const o = ov[i];
    if ("dur" in o) u.dur *= o.dur;
    if ("gap" in o) u.gap_after = o.gap;
    if ("onset_dur" in o) u.onset_dur = o.onset_dur;
    if ("pitch" in o || "glide" in o) {
      const last = u.contour[u.contour.length - 1][1];
      const g = "glide" in o ? o.glide : 1.0;
      const pitch = "pitch" in o ? o.pitch : 0.0;
      u.contour = u.contour.map(([f, p]) => [f, last + g * (p - last) + pitch]);
    }
    if ("energy" in o) u.energy *= o.energy;
    for (const k of ["voicing", "breath", "growl", "creak"]) if (k in o) u[k] = o[k];
    if ("grit" in o) u.grit *= o.grit;
  }
}

function u(contour, dur, { onset = "h", v1 = "@", v2 = null, coda = "", ...kw } = {}) {
  return new Unit({ onset, v1, v2, coda, dur, contour, ...kw });
}

// broadband noise floor per event, relative to the idle sounds (measured on the originals)
export const GRIT = { yes: 0.9, no: 0.4, hurt: 3.0, trade: 0.2, death: 3.0 };
export const VARIANTS = { ambient: 3, yes: 3, no: 3, hurt: 4, death: 1, trade: 3, celebrate: 2 };
export const EVENT_LIST = ["ambient", "yes", "no", "hurt", "death", "trade", "celebrate"];

/**
 * Units for event `name`; `variant` picks one of several takes (Python's modulo, so negative
 * variants wrap around; BigInt variants are accepted for huge `[yes 1e30]` style input).
 * `overrides` (an array with one object per unit) replaces the stored per-take refinements.
 */
export function event_units(name, variant = 0, seed = 0, overrides = null) {
  const nVar = hasOwn(VARIANTS, name) ? VARIANTS[name] : undefined;
  if (nVar === undefined) throw new Error(`Unbekanntes Ereignis ${JSON.stringify(name)}`);
  let v;
  if (typeof variant === "bigint") {
    const nb = BigInt(nVar);
    v = Number(((variant % nb) + nb) % nb);
  } else {
    v = ((variant % nVar) + nVar) % nVar;
  }
  const h = (tag) => hash_pm(name, variant, seed, tag);
  const stretch = 1.0 + 0.06 * h("dur");
  const lift = 0.7 * h("pitch");
  let units;

  if (name === "ambient") {
    if (v === 0) { // one long "uuuh": falls from ~190 Hz to rest, then settles
      units = [u([[0, 11.5], [0.2, 7.5], [0.4, 3.0], [0.6, 1.3], [0.85, 1.0], [1, -0.6]],
        0.32 * stretch, { creak: 0.3, final: true, tag: "uh" })];
    } else if (v === 1) { // breathy "huh" lead-in, then a long fall to a very low rest
      units = [u([[0, 12.0], [0.15, 8.5], [0.35, 2.5], [0.5, -0.3], [1, -1.0]],
        0.5 * stretch, { breath: 0.5, creak: 0.3, final: true, tag: "huh" })];
      units[0].onset_dur = 0.12;
    } else { // short high "uh", pause, low "uh-" with a growly tail
      units = [u([[0, 12.7], [1, 10.9]], 0.05 * stretch, { energy: 0.9, tag: "uh" }),
        u([[0, 0.6], [1, -1.4]], 0.06 * stretch,
          { onset: "", energy: 0.8, growl: 0.5, creak: 0.4, final: true, tag: "uh" })];
      units[0].gap_after = 0.04;
    }
  } else if (name === "yes") {
    if (v === 0) { // high falling "UH", low "uh"
      units = [u([[0, 15.5], [1, 12.1]], 0.11 * stretch, { energy: 1.0, tag: "UH" }),
        u([[0, 1.5], [0.5, -0.7], [1, 2.5]], 0.1 * stretch,
          { onset: "", energy: 0.8, creak: 0.3, final: true, tag: "uh" })];
      units[0].gap_after = 0.14;
    } else if (v === 1) { // low "uh", high arch "HUH", low fall
      units = [u([[0, 1.5], [1, 1.0]], 0.18 * stretch, { onset: "", energy: 0.75, tag: "uh" }),
        u([[0, 12.4], [0.4, 15.7], [1, 11.8]], 0.17 * stretch, { energy: 1.0, tag: "HUH" }),
        u([[0, 0.8], [1, -1.6]], 0.14 * stretch,
          { onset: "", energy: 0.8, creak: 0.4, final: true, tag: "uh" })];
      units[0].gap_after = 0.02;
      units[1].gap_after = 0.08;
    } else { // short, low, a bit breathy
      units = [u([[0, 1.5], [1, 0.6]], 0.05 * stretch, { energy: 0.9, breath: 0.4, tag: "uh" }),
        u([[0, 3.0], [1, -0.5]], 0.04 * stretch, { onset: "", energy: 0.7, final: true, tag: "uh" })];
      units[0].gap_after = 0.02;
    }
  } else if (name === "no") {
    if (v === 0) { // grunt falling from ~160 Hz to ~88 Hz, creaky tail
      units = [u([[0, 7.0], [0.08, 6.5], [0.25, 1.5], [0.55, -0.5], [1, -2.4]], 0.26 * stretch,
        { energy: 1.0, growl: 0.25, creak: 0.5, final: true, tag: "hrrh" })];
    } else if (v === 1) { // flat rough "oh"
      units = [u([[0, 1.4], [0.5, 0.6], [1, 0.0]], 0.2 * stretch,
        { onset: "", energy: 1.0, growl: 0.5, creak: 0.5, breath: 0.8, voicing: 0.7, final: true, tag: "oh" })];
    } else { // breathy lead-in then falling grunt
      units = [u([[0, 5.5], [0.4, 1.2], [1, -2.0]], 0.2 * stretch,
        { breath: 0.8, energy: 1.0, growl: 0.3, creak: 0.5, final: true, tag: "hnnh" })];
      units[0].onset_dur = 0.14;
    }
  } else if (name === "hurt") {
    const shapes = [[[0, 11.0], [1, 9.7]], [[0, 14.0], [0.5, 14.2], [1, 13.7]],
      [[0, 15.9], [1, 14.2]], [[0, 14.7], [1, 13.4]]];
    units = [u(shapes[v], 0.06 * stretch,
      { v1: "O", v2: "@", energy: 1.35, growl: 0.2, breath: 0.5, final: true, tag: "hoh" })];
    units[0].onset_dur = 0.04;
  } else if (name === "death") { // shrieky breath, falling groan
    units = [u([[0, 17.0], [0.3, 14.0], [1, 4.0]], 0.12 * stretch,
      { v1: "a", v2: "@", energy: 1.25, growl: 0.5, breath: 1.6, voicing: 0.35, creak: 0.4, tag: "aaah" }),
      u([[0, 3.0], [1, -3.0]], 0.06 * stretch,
        { onset: "", energy: 0.45, growl: 0.6, creak: 0.8, final: true, tag: "uhh" })];
    units[0].onset_dur = 0.07;
  } else if (name === "trade") { // haggling: short rising "huh?"
    const shapes = [[[0, 8.7], [0.3, 9.0], [1, 15.2]], [[0, 2.4], [1, 6.5]], [[0, -0.7], [1, -1.9]]];
    units = [u(shapes[v], 0.12 * stretch,
      { energy: 0.95, final: true, tag: "huh?", breath: v === 0 ? 0.8 : 0.3, voicing: v === 0 ? 0.65 : 0.9 })];
  } else if (name === "celebrate") { // two bright "yes" takes in a row
    const a = event_units("yes", v === 0 ? 0 : 1, seed);
    const b = event_units("yes", v === 0 ? 1 : 0, seed + 1);
    for (const un of [...a, ...b]) {
      un.contour = un.contour.map(([f, p]) => [f, p + 1.5]);
      un.final = false;
    }
    a[a.length - 1].gap_after = 0.12;
    units = [...a, ...b];
    units[units.length - 1].final = true;
  } else {
    throw new Error(`Unbekanntes Ereignis ${JSON.stringify(name)}`);
  }

  const ov = overrides !== null ? overrides : fit[`${name}:${v}`];
  if (ov && ov.length) apply_overrides(units, ov);
  const grit = GRIT[name] ?? 1.0;
  for (const un of units) {
    un.contour = un.contour.map(([f, p]) => [f, p + lift]);
    un.grit *= grit;
  }
  return units;
}
