// The intermediate representation between text analysis and synthesis.
// Field names follow the Python dataclass (snake_case) so plans can be compared 1:1.

/**
 * One villager "syllable" (or a pause). `contour` is a list of `[fraction_of_unit,
 * semitones_re_base_pitch]` points; the synthesizer interpolates between them.
 */
export class Unit {
  constructor(o = {}) {
    this.kind = o.kind ?? "syl"; // "syl" | "pause"
    this.onset = o.onset ?? ""; // gesture class, see phones.ONSETS
    this.v1 = o.v1 ?? "@"; // nucleus vowel (start)
    this.v2 = o.v2 ?? null; // nucleus vowel (end) for diphthongs / glides
    this.coda = o.coda ?? ""; // gesture class, see phones.CODAS
    this.dur = o.dur ?? 0.12; // nominal nucleus duration in seconds (before speed)
    this.contour = o.contour ?? [[0.0, 0.0], [1.0, 0.0]];
    this.energy = o.energy ?? 1.0;
    this.growl = o.growl ?? 0.0; // extra roughness 0..1
    this.breath = o.breath ?? 0.0; // extra breath noise during the vowel
    this.grit = o.grit ?? 1.0; // scales the broadband noise floor
    this.voicing = o.voicing ?? 1.0; // scales the periodic part
    this.creak = o.creak ?? 0.0; // extra vocal fry 0..1
    this.final = o.final ?? false; // last unit of a phrase: slower release
    this.hum_coda = o.hum_coda ?? false; // force a nasal "mm" tail
    this.pause = o.pause ?? 0.0; // for kind == "pause": seconds
    this.gap_after = o.gap_after ?? 0.0; // extra silence after this unit, seconds (before speed)
    this.nasal = o.nasal ?? null; // override the voice's vowel nasality
    this.onset_dur = o.onset_dur ?? null; // override the onset gesture length, seconds
    this.rate = o.rate ?? 1.0; // local speed multiplier (on top of the global rate)
    this.tag = o.tag ?? ""; // debug label (word / event name)
  }
}
