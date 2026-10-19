// Turns a Unit into control-track movements (the "articulation"), port of gestures.py.
//
// A villager syllable is: [onset gesture] [voiced nucleus, nasalized] [coda]. The nucleus keeps
// the colour of the letters' vowel (shifted towards the hum shape); onset and coda are heavily
// reduced versions of the real consonants, scaled by `Voice.articulation`.

import { CODAS, HUM_SHAPE, MURMUR_SHAPE, ONSETS, vowel_formants } from "./phones.js";
import { hash01 } from "./util.js";

const PEAK = 1.0;
const BASE_TILT = 3600.0;

/** Total time the unit occupies (so the caller can lay units out). */
export function unit_duration(u, voice, rate) {
  rate = rate * u.rate;
  if (u.kind === "pause") return u.pause / rate;
  const on = u.onset_dur === null ? ONSETS[u.onset].dur : u.onset_dur;
  const co = CODAS[codaClass(u)].dur;
  return (on + u.dur + co) / rate;
}

function codaClass(u) {
  return u.coda === "" && u.hum_coda ? "m" : u.coda;
}

/** Paint `u` starting at `t0`; returns the end time. `index` seeds its small random choices. */
export function paint_unit(tr, u, t0, voice, rate, index = 0) {
  rate = rate * u.rate;
  if (u.kind === "pause") return t0 + u.pause / rate;

  const art = voice.articulation;
  const on = ONSETS[u.onset];
  const cc = codaClass(u);
  const co = CODAS[cc];
  const d_on = (u.onset_dur === null ? on.dur : u.onset_dur) / rate;
  const d_nuc = u.dur / rate;
  const d_co = co.dur / rate;

  const tn0 = t0 + d_on;
  const tn1 = tn0 + d_nuc;
  const te = tn1 + d_co;
  const peak = PEAK * u.energy;
  const vpeak = peak * u.voicing; // periodic part only

  // ------------------------------------------------------------- pitch
  const span = te - t0;
  tr.poly("pitch", u.contour.map(([f]) => t0 + f * span), u.contour.map(([, v]) => v));

  // --------------------------------------------------------- formants
  const f_v1 = vowel_formants(u.v1, voice.hum, voice.shape);
  const f_v2 = vowel_formants(u.v2 || u.v1, voice.hum, voice.shape);
  const hum = voice.shape || HUM_SHAPE;
  const murmur = MURMUR_SHAPE;

  let start_f = f_v1.slice();
  if (u.onset === "j") {
    start_f = vowel_formants("i", voice.hum, voice.shape);
  } else if (u.onset === "w") {
    start_f = vowel_formants("u", voice.hum, voice.shape);
  } else if (u.onset === "r") {
    start_f = f_v1.slice();
    start_f[2] = 1750.0; // the typical rhotic F3 dip
  } else if (u.onset === "l") {
    start_f = f_v1.slice();
    start_f[1] = 1050.0;
  }

  const nuc_a = tn0 + 0.22 * d_nuc;
  const nuc_b = tn1 - 0.12 * d_nuc;
  const names = ["f1", "f2", "f3", "f4"];
  names.forEach((name, k) => {
    tr.ramp(name, t0, tn0 + 0.05 * d_nuc, start_f[k]);
    tr.ramp(name, tn0 + 0.05 * d_nuc, nuc_a, start_f[k], f_v1[k]);
    tr.ramp(name, nuc_a, nuc_b, f_v1[k], f_v2[k]);
    tr.ramp(name, nuc_b, tn1, f_v2[k]);
  });
  const nasal_coda = co.kind === "nasal";
  names.forEach((name, k) => {
    const end_f = nasal_coda ? murmur[k] : hum[k] * 0.35 + f_v2[k] * 0.65;
    tr.ramp(name, tn1, tn1 + 0.6 * d_co, f_v2[k], end_f);
    tr.ramp(name, tn1 + 0.6 * d_co, te, end_f);
  });
  if (co.kind === "rhotic") tr.ramp("f3", tn1, te, f_v2[2], 1750.0);

  if (on.kind === "nasal") {
    names.forEach((name, k) => {
      tr.ramp(name, t0, t0 + 0.7 * d_on, murmur[k]);
      tr.ramp(name, t0 + 0.7 * d_on, tn0 + 0.2 * d_nuc, murmur[k], f_v1[k]);
    });
  }

  tr.hold("b1", t0, te, voice.bw1);
  tr.hold("b2", t0, te, voice.bw2);

  // ------------------------------------------------------------ nasality
  const vn = u.nasal === null ? voice.nasality : u.nasal;
  tr.ramp("nasal", t0, tn0, on.kind !== "nasal" ? vn : 1.0);
  if (on.kind === "nasal") {
    tr.ramp("nasal", tn0, tn0 + 0.25 * d_nuc, 1.0, vn);
  } else {
    tr.hold("nasal", tn0, tn1 - 0.35 * d_nuc, vn);
  }
  if (nasal_coda) {
    tr.ramp("nasal", tn1 - 0.35 * d_nuc, tn1, vn, 1.0);
    tr.hold("nasal", tn1, te, 1.0);
  } else {
    tr.ramp("nasal", tn1 - 0.35 * d_nuc, tn1, vn, Math.min(1.0, vn + 0.1));
    tr.hold("nasal", tn1, te, Math.min(1.0, vn + 0.1));
  }
  if (co.kind === "lateral") tr.hold("nasal", tn1, te, 0.5);

  // ------------------------------------------------------------- closure
  tr.hold("closure", t0, te, 0.0);
  if (on.kind === "nasal") {
    tr.ramp("closure", t0, t0 + 0.12 * d_on, 0.0, on.closure);
    tr.hold("closure", t0 + 0.12 * d_on, t0 + 0.72 * d_on, on.closure);
    tr.ramp("closure", t0 + 0.72 * d_on, tn0 + 0.12 * d_nuc, on.closure, 0.0);
  }
  if (on.kind === "stop") {
    tr.ramp("closure", t0, t0 + 0.2 * d_on, 0.0, on.closure * (0.4 + 0.6 * art));
    tr.ramp("closure", tn0 - 0.01, tn0 + 0.01, on.closure * (0.4 + 0.6 * art), 0.0);
  }
  if (nasal_coda) {
    tr.ramp("closure", tn1 - 0.025 / rate, tn1 + 0.025 / rate, 0.0, co.closure);
    tr.hold("closure", tn1 + 0.025 / rate, te - 0.012, co.closure);
    tr.ramp("closure", te - 0.012, te, co.closure, co.closure * 0.8);
  }

  // ----------------------------------------------------------- spectral tilt
  const tilt = BASE_TILT * (0.78 + 0.3 * Math.min(u.energy, 1.4));
  tr.hold("tilt", t0, te, tilt);

  // ------------------------------------------------------- glottal quality
  tr.hold("grit", t0, te, u.grit);
  tr.hold("oq", t0, te, 0.62 + 0.14 * u.breath);
  if (on.kind === "breath" || on.kind === "growl_breath") {
    tr.ramp("oq", t0, tn0 + 0.15 * d_nuc, 0.82, 0.62 + 0.14 * u.breath);
  }

  // ------------------------------------------------------------- voicing
  let start_voice = t0 + 0.004;
  if (["breath", "growl_breath", "fric", "stop"].includes(on.kind)) {
    start_voice = tn0 - (on.kind !== "stop" ? 0.012 : 0.0);
  }
  let av_t = [t0];
  let av_v = [0.0];
  if (on.kind === "breath" || on.kind === "growl_breath" || on.kind === "fric") {
    av_t.push(start_voice, tn0 + 0.2 * d_nuc);
    av_v.push(0.0, vpeak * 0.95);
  } else if (on.kind === "stop") {
    // voicing leaks through the closure, then restarts with the release
    av_t = [t0, t0 + 0.004, tn0 - 0.004, tn0 + 0.014, tn0 + 0.22 * d_nuc];
    av_v = [0.0, on.voiced * vpeak * 0.6, on.voiced * vpeak * 0.6, vpeak * 0.85, vpeak * 0.95];
  } else if (on.kind === "nasal") {
    av_t.push(t0 + 0.012, t0 + 0.7 * d_on, tn0 + 0.2 * d_nuc);
    av_v.push(on.voiced * vpeak, on.voiced * vpeak, vpeak * 0.95);
  } else {
    // vowel-initial / liquid / glide: soft glottal onset
    av_t.push(tn0 + 0.2 * d_nuc + 0.012);
    av_v.push(vpeak * 0.9);
    if (d_on > 0) {
      av_t.splice(1, 0, t0 + 0.008);
      av_v.splice(1, 0, 0.3 * vpeak);
    }
  }
  // gentle arch over the nucleus
  av_t.push(tn0 + 0.55 * d_nuc, tn1 - 0.15 * d_nuc);
  av_v.push(vpeak * 1.0, vpeak * 0.9);
  // release
  if (nasal_coda) {
    av_t.push(tn1 + 0.04 / rate, te - 0.01, te + 0.006);
    av_v.push(vpeak * co.voiced * 0.95, vpeak * co.voiced * 0.62, 0.0);
  } else if (co.kind === "fric" || co.kind === "breath" || co.kind === "stop") {
    av_t.push(tn1 + 0.015, tn1 + 0.04);
    av_v.push(vpeak * 0.55, 0.0);
  } else if (co.kind === "rhotic") {
    av_t.push(tn1 + 0.02, te - 0.01, te + 0.005);
    av_v.push(vpeak * 0.85, vpeak * 0.45, 0.0);
  } else {
    // the sound fades rather than stops: ~100 ms for phrase-final units
    const tail = u.final ? Math.min(0.1, 0.3 * d_nuc + 0.03) : 0.022;
    av_t.push(tn1 + 0.45 * d_co, te + 0.45 * tail, te + tail);
    av_v.push(vpeak * 0.6, vpeak * 0.2, 0.0);
  }
  tr.poly("av", av_t, av_v);

  // ------------------------------------------------- aspiration / frication
  if (on.kind === "breath") {
    const lvl = on.noise * (0.55 + 0.45 * art) * Math.min(peak, 1.2);
    tr.poly("ah", [t0, t0 + 0.008, tn0 - 0.004, tn0 + 0.035], [0.0, lvl, lvl * 0.8, 0.0]);
  } else if (on.kind === "growl_breath") {
    const lvl = on.noise * (0.55 + 0.45 * art) * Math.min(peak, 1.2);
    tr.poly("ah", [t0, t0 + 0.008, tn0 - 0.01, tn0 + 0.03], [0.0, lvl, lvl * 0.7, 0.0]);
  }
  if (u.breath > 0) tr.ramp("ah", tn0, tn1, 0.3 * u.breath * peak);
  if (co.kind === "breath") {
    const lvl = co.noise * (0.5 + 0.5 * art) * Math.min(peak, 1.2);
    tr.poly("ah", [tn1, tn1 + 0.015, te - 0.01, te], [0.0, lvl, lvl * 0.5, 0.0]);
  }

  if (on.kind === "fric") {
    const lvl = on.noise * (0.2 + 0.8 * art) * Math.min(peak, 1.2);
    tr.poly("af", [t0, t0 + 0.012, tn0 - 0.01, tn0 + 0.006], [0.0, lvl, lvl * 0.9, 0.0]);
    tr.hold("ffc", t0, tn0 + 0.01, on.center);
  } else if (on.kind === "stop") {
    const lvl = on.noise * (0.15 + 0.85 * art) * Math.min(peak, 1.2);
    tr.poly("af", [tn0 - 0.01, tn0 - 0.006, tn0 + 0.004, tn0 + 0.014], [0.0, lvl, lvl * 0.5, 0.0]);
    tr.hold("ffc", tn0 - 0.012, tn0 + 0.016, on.center);
  }
  if (co.kind === "fric") {
    const lvl = co.noise * (0.2 + 0.8 * art) * Math.min(peak, 1.2);
    tr.poly("af", [tn1, tn1 + 0.012, te - 0.015, te], [0.0, lvl, lvl * 0.8, 0.0]);
    tr.hold("ffc", tn1, te, co.center);
  } else if (co.kind === "stop") {
    const lvl = co.noise * (0.2 + 0.8 * art) * Math.min(peak, 1.2);
    tr.poly("af", [tn1 + 0.012, tn1 + 0.017, tn1 + 0.026, tn1 + 0.034], [0.0, lvl, lvl * 0.4, 0.0]);
    tr.hold("ffc", tn1 + 0.01, tn1 + 0.036, co.center);
  }

  // ---------------------------------------------------------------- growl
  let g_on = 0.0;
  if (on.kind === "growl_breath") g_on = 0.75;
  else if (on.kind === "rhotic") g_on = 0.55;
  const g_co = co.kind === "rhotic" ? 0.6 : 0.0;
  const g = u.growl;
  if (g_on > 0) {
    tr.poly("growl", [t0, t0 + 0.4 * d_on, tn0 + 0.55 * d_nuc, tn0 + 0.9 * d_nuc],
      [0.0, g_on, Math.max(g, g_on * 0.5), g]);
  }
  if (g > 0) tr.ramp("growl", tn0 + 0.15 * d_nuc, tn1 - 0.05 * d_nuc, g);
  if (g_co > 0) tr.poly("growl", [tn1 - 0.2 * d_nuc, tn1 + 0.2 * d_co, te], [g, g_co, g_co * 0.4]);
  const rate_hz = voice.growl_rate * (0.85 + 0.3 * hash01(u.tag, index, "growl"));
  tr.hold("growl_rate", t0, te, rate_hz);

  // ----------------------------------------------------------------- creak
  const cr = u.creak;
  if (u.final) {
    tr.poly("creak", [tn0 + 0.45 * d_nuc, tn1, te], [cr, Math.max(cr, 0.55), Math.max(cr, 0.8)]);
  } else if (cr > 0) {
    tr.ramp("creak", tn0, tn1, cr);
  }

  return te;
}
