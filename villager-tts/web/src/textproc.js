// Text front-end: markup, normalisation, number expansion, tokenisation.
// Port of textproc.py. Python's `\w`, `\s`, `isalpha`, `isupper` are Unicode-aware, so the
// regexes below spell those classes out instead of using JS `\w` / `\s`.

import { PY_WS } from "./util.js";

// ---------------------------------------------------------------- data classes
export class Word {
  constructor(text, punct = "", caps = false, emph = false) {
    this.text = text; // as written (case kept)
    this.punct = punct; // punctuation that directly follows
    this.caps = caps; // ALL CAPS (shouting)
    this.emph = emph; // *emphasis*
  }
}

export class Item {
  /** One element of the parsed input: kind is "phrase" | "event" | "pause" | "mod". */
  constructor(kind, { words = [], name = "", value = 0.0, end = "" } = {}) {
    this.kind = kind;
    this.words = words;
    this.name = name; // event name / modifier key
    this.value = value; // pause seconds / modifier value
    this.end = end; // terminal punctuation of a phrase: . ! ? , ; : …
  }
}

export const EVENT_NAMES = new Set([
  "ambient", "yes", "no", "hurt", "death", "trade", "celebrate", "hmm",
  "ja", "nein", "aua", "tod", "handel",
]);
const EVENT_ALIASES = {
  hmm: "ambient", ja: "yes", nein: "no", aua: "hurt", tod: "death", handel: "trade",
};

// ------------------------------------------------------------ python helpers
const WS_CHAR = `[${PY_WS}]`;
const NOT_WS = `[^${PY_WS}]`;
const STRIP_RE = new RegExp(`^${WS_CHAR}+|${WS_CHAR}+$`, "g");

/** str.strip() */
export function pyStrip(s) {
  return s.replace(STRIP_RE, "");
}

const ND_RE = /\p{Nd}/u;
const ND_RUN_RE = /\p{Nd}+/gu;

/** Value (0-9) of a decimal digit of any script (Python's int()/float() accept them all). */
export function digitValue(ch) {
  const cp = ch.codePointAt(0);
  if (cp >= 48 && cp <= 57) return cp - 48;
  // decimal digits come in runs of ten starting at the zero: count back to the start of the run
  let start = cp;
  while (start > 0 && ND_RE.test(String.fromCodePoint(start - 1))) start--;
  return (cp - start) % 10;
}

/** Replace every decimal digit of any script by its ASCII digit. */
export function asciiDigits(s) {
  return s.replace(ND_RUN_RE, (run) => [...run].map((c) => String(digitValue(c))).join(""));
}

const FLOAT_RE =
  /^[+-]?(?:(?:\d+(?:_\d+)*)(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:[eE][+-]?\d+(?:_\d+)*)?$/;

/** float(s) as Python parses it (underscores, inf/nan, surrounding whitespace); NaN on failure. */
export function pyFloat(s) {
  const t = asciiDigits(pyStrip(s));
  const low = t.toLowerCase();
  if (/^[+-]?(inf|infinity)$/.test(low)) return low.startsWith("-") ? -Infinity : Infinity;
  if (/^[+-]?nan$/.test(low)) return NaN;
  if (!FLOAT_RE.test(t)) return NaN;
  return Number(t.replaceAll("_", ""));
}

// ----------------------------------------------------------------- markup parse
const TAG_SRC = `\\[${WS_CHAR}*([A-Za-zÄÖÜäöüß]+)(?:${WS_CHAR}+([^\\]]*?))?${WS_CHAR}*\\]`;

/** Split `text` into phrases, events, pauses and prosody modifiers. */
export function parse(text, lang = "auto") {
  const items = [];
  let pos = 0;
  for (const m of text.matchAll(new RegExp(TAG_SRC, "g"))) {
    addText(items, text.slice(pos, m.index), lang);
    const name = m[1].toLowerCase();
    const arg = pyStrip(m[2] || "");
    if (EVENT_NAMES.has(name)) {
      items.push(new Item("event", { name: EVENT_ALIASES[name] ?? name, value: num(arg, -1.0) }));
    } else if (name === "pause" || name === "pausa") {
      items.push(new Item("pause", { value: duration(arg, 0.4) }));
    } else if (["pitch", "speed", "tempo", "volume", "energy", "ton", "tonhöhe"].includes(name)) {
      const key = { tempo: "speed", ton: "pitch", tonhöhe: "pitch" }[name] ?? name;
      items.push(new Item("mod", { name: key, value: num(arg, 0.0) }));
    } else if (name === "reset" || name === "normal") {
      items.push(new Item("mod", { name: "reset" }));
    } else {
      addText(items, m[0], lang); // unknown tag: treat as plain text
    }
    pos = m.index + m[0].length;
  }
  addText(items, text.slice(pos), lang);
  return items;
}

/**
 * float() of a markup argument. Deviation from Python: "inf"/"nan" fall back to the default
 * (Python would crash later in the synthesis with an OverflowError / garbage).
 */
function num(s, dflt) {
  const v = pyFloat(s.replaceAll(",", ".").replaceAll("+", ""));
  return Number.isFinite(v) ? v : dflt;
}

const DURATION_RE = new RegExp(`^${WS_CHAR}*([0-9]*[.,]?[0-9]+)${WS_CHAR}*(ms|s)?${WS_CHAR}*$`);

function duration(s, dflt) {
  const m = DURATION_RE.exec(s);
  if (!m) return dflt;
  const v = Number(m[1].replace(",", "."));
  const unit = m[2] || (v >= 20 ? "ms" : "s");
  return unit === "ms" ? v / 1000.0 : v;
}

// ---------------------------------------------------------------- text → phrases
const URL_RE = new RegExp(`(https?://${NOT_WS}+|www\\.${NOT_WS}+|${NOT_WS}+@${NOT_WS}+\\.${NOT_WS}+)`, "g");
const EMOJI_RE = /[\u{1F000}-\u{1FFFF}☀-➿️‍]/gu;
const WORD_RE = /[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:['’][A-Za-zÀ-ÖØ-öø-ÿ]+)?|[.!?…,;:]+|[—–]|\n+/g;
const ALPHA_RE = /^\p{L}$/u;
const UPPER_RE = /^\p{Lu}$/u;

function addText(items, text, lang) {
  text = normalize(text, lang);
  if (pyStrip(text) === "") return;
  let words = [];

  const flush = (end) => {
    if (words.length) {
      items.push(new Item("phrase", { words, end }));
    } else if (end && items.length && items[items.length - 1].kind === "phrase" && !items[items.length - 1].end) {
      items[items.length - 1].end = end;
    }
    words = [];
  };

  for (const tok of text.match(WORD_RE) || []) {
    if (tok[0] === "\n") {
      if (words.length) flush(".");
      items.push(new Item("pause", { value: 0.25 }));
    } else if (".!?…,;:".includes(tok[0])) {
      const end = punctClass(tok);
      if (words.length) words[words.length - 1].punct = tok;
      flush(end);
    } else if (tok === "—" || tok === "–") {
      if (words.length) words[words.length - 1].punct = ",";
      flush(",");
    } else {
      const w = new Word(tok);
      const letters = [...tok].filter((c) => ALPHA_RE.test(c));
      w.caps = letters.length >= 2 && letters.every((c) => UPPER_RE.test(c));
      words.push(w);
    }
  }
  flush("");
}

function punctClass(tok) {
  if (tok.includes("…") || tok.startsWith("..")) return "…";
  if (tok.includes("?")) return "?";
  if (tok.includes("!")) return "!";
  return tok[0];
}

const SYMBOL_RE = /["“”„«»()[\]{}<>*_~`^|\\/#]/g;
// No lookbehind here (Safari < 16.4 cannot even parse it): the Python patterns
//   (?<=\d)[.,](?=\d)            and            (?<!\w)-?\d+(?:§\d+)?
// are emulated by a capturing group / a manual look at the previous character.
const DECIMAL_RE = /(\p{Nd})[.,](?=\p{Nd})/gu; // Python's \d is Unicode-aware, so is \p{Nd}
const NUMBER_RE = /-?\p{Nd}+(?:§\p{Nd}+)?/gu;
const WORD_CHAR_RE = /^[\p{L}\p{N}_]$/u;

/** Python's re.sub(r"(?<!\w)-?\d+(?:§\d+)?", fn, text): a candidate directly after a word character is skipped. */
function replaceNumbers(text, fn) {
  const re = new RegExp(NUMBER_RE.source, "gu");
  let out = "";
  let last = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    const prev = [...text.slice(Math.max(0, m.index - 2), m.index)].pop();
    if (prev !== undefined && WORD_CHAR_RE.test(prev)) {
      re.lastIndex = m.index + 1; // Python tries the next start position
      continue;
    }
    out += text.slice(last, m.index) + fn(m[0]);
    last = m.index + m[0].length;
  }
  return out + text.slice(last);
}

export function normalize(text, lang = "auto") {
  text = text.normalize("NFC");
  text = text.replace(URL_RE, " ");
  text = text.replace(EMOJI_RE, " ");
  text = text.replaceAll("&", isDe(text, lang) ? " und " : " and ");
  text = text.replaceAll("%", isDe(text, lang) ? " Prozent " : " percent ");
  text = text.replaceAll("+", " plus ").replaceAll("=", " ");
  text = text.replace(SYMBOL_RE, " ");
  const de = isDe(text, lang);
  text = text.replace(DECIMAL_RE, "$1§");
  text = replaceNumbers(text, (m) => expandNumber(m, de));
  text = text.replaceAll("§", " ");
  text = text.replace(/[ \t\r\f\v]+/g, " ");
  return text;
}

function isDe(text, lang) {
  return (lang === "auto" ? detect_lang(text) : lang) === "de";
}

// --------------------------------------------------------------- language guess
const DE_HINTS = new Set([
  "der", "die", "das", "und", "ist", "nicht", "ich", "du", "wir", "ihr", "sie", "ein",
  "eine", "zu", "mit", "von", "den", "dem", "auf", "für", "auch", "es", "sich", "aber",
  "wie", "was", "wo", "hallo", "guten", "tag", "danke", "bitte", "ja", "nein", "mein",
  "dein", "wer", "hier", "dort", "kein", "noch", "wenn", "dann", "oder", "bin", "hast",
  "habe", "haben", "kann", "will", "muss", "gut", "sehr", "heute", "dorf", "smaragde",
]);
const EN_HINTS = new Set([
  "the", "and", "is", "not", "i", "you", "we", "they", "a", "an", "to", "with", "of",
  "on", "for", "also", "it", "but", "how", "what", "where", "hello", "good", "thanks",
  "please", "yes", "no", "my", "your", "who", "here", "there", "have", "has", "can",
  "will", "must", "very", "today", "village", "emerald", "emeralds", "trade", "that",
  "this", "are", "was", "be",
]);

export function detect_lang(text) {
  if (/[äöüßÄÖÜ]/.test(text)) return "de";
  const words = text.toLowerCase().match(/[a-zäöüß]+/g) || [];
  let de = 0;
  let en = 0;
  for (const w of words) {
    if (DE_HINTS.has(w)) de++;
    if (EN_HINTS.has(w)) en++;
  }
  return de > en ? "de" : "en";
}

// ------------------------------------------------------------ number expansion
const DE_ONES = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun",
  "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn",
  "achtzehn", "neunzehn"];
const DE_TENS = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig",
  "neunzig"];
const EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
  "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function deBelow1000(n, attributive = false) {
  let out = "";
  if (n >= 100) {
    out += DE_ONES[Math.floor(n / 100)].replace("eins", "ein") + "hundert";
    n %= 100;
  }
  if (n === 0) return out;
  if (n < 20) {
    const s = DE_ONES[n];
    return out + (!(attributive && n === 1) ? s : "ein");
  }
  const t = Math.floor(n / 10);
  const o = n % 10;
  return out + (o ? DE_ONES[o].replace("eins", "ein") + "und" : "") + DE_TENS[t];
}

function enBelow1000(n) {
  const parts = [];
  if (n >= 100) {
    parts.push(EN_ONES[Math.floor(n / 100)] + " hundred");
    n %= 100;
  }
  if (n) {
    if (n < 20) {
      parts.push(EN_ONES[n]);
    } else {
      const t = Math.floor(n / 10);
      const o = n % 10;
      parts.push(EN_TENS[t] + (o ? " " + EN_ONES[o] : ""));
    }
  }
  return parts.join(" ");
}

/** Spell out a non-negative integer (number or BigInt); >= 10^9 is read digit by digit. */
export function number_to_words(n, de) {
  let big = typeof n === "bigint" ? n : BigInt(Math.trunc(n));
  if (big < 0n) return "minus " + number_to_words(-big, de);
  if (big === 0n) return de ? DE_ONES[0] : EN_ONES[0];
  if (big >= 1000000000n) {
    return [...big.toString()].map((d) => (de ? DE_ONES : EN_ONES)[Number(d)]).join(" ");
  }
  n = Number(big);
  const chunks = [];
  const millions = Math.floor(n / 1000000);
  const rest = n % 1000000;
  const thousands = Math.floor(rest / 1000);
  const units = rest % 1000;
  if (de) {
    if (millions) {
      chunks.push((millions === 1 ? "eine" : deBelow1000(millions)) + (millions === 1 ? " Million " : " Millionen "));
    }
    if (thousands) chunks.push(thousands === 1 ? "tausend" : deBelow1000(thousands, true) + "tausend");
    if (units) chunks.push(deBelow1000(units));
    return chunks.join("").trim();
  }
  if (millions) chunks.push(enBelow1000(millions) + " million");
  if (thousands) chunks.push(enBelow1000(thousands) + " thousand");
  if (units) chunks.push(enBelow1000(units));
  return chunks.join(" ");
}

function expandNumber(tok, de) {
  tok = asciiDigits(tok);
  let sign = "";
  if (tok.startsWith("-")) {
    sign = "minus ";
    tok = tok.slice(1);
  }
  if (tok.includes("§")) {
    const [a, b] = tok.split("§");
    const digits = [...b].map((d) => number_to_words(BigInt(d), de)).join(" ");
    return ` ${sign}${number_to_words(BigInt(a), de)} ${de ? "Komma" : "point"} ${digits} `;
  }
  return ` ${sign}${number_to_words(BigInt(tok), de)} `;
}
