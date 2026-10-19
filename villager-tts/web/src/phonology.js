// Rule-based grapheme-to-"villager-phoneme" conversion and syllabification (port of phonology.py).
//
// Phones are arrays: ["C", symbol] for a consonant, ["V", v1, v2, long] for a vowel/diphthong
// (v2 is null for a plain vowel). German and English are covered; other Latin-script languages
// fall through the English rules.

export const ONSET_MAP = {
  m: "m", n: "n", ng: "n", p: "pb", b: "pb", t: "td", d: "td", k: "kg",
  g: "kg", s: "s", sh: "sh", f: "f", ch: "ch", h: "h", r: "r", l: "l",
  j: "j", w: "w",
};
export const CODA_MAP = {
  m: "m", n: "n", ng: "n", p: "stop", b: "stop", t: "stop", d: "stop",
  k: "stop", g: "stop", s: "s", sh: "sh", f: "f", ch: "ch", h: "h",
  r: "r", l: "l", j: "", w: "",
};
// which consonant of a cluster speaks for the cluster (higher = wins)
const ONSET_PRIO = {
  h: 5, sh: 6, s: 6, ch: 6, f: 5, m: 4, n: 4, ng: 4, p: 3, b: 3,
  t: 3, d: 3, k: 3, g: 3, r: 2, l: 1, j: 2, w: 2,
};
const CODA_PRIO = {
  m: 6, n: 6, ng: 6, r: 5, s: 4, sh: 4, ch: 4, f: 3, h: 2,
  p: 3, b: 3, t: 3, d: 3, k: 3, g: 3, l: 2, j: 0, w: 0,
};

export const FUNCTION_WORDS = {
  de: new Set([
    "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer",
    "und", "oder", "aber", "ich", "du", "er", "sie", "es", "wir", "ihr", "mich", "dich",
    "mir", "dir", "ist", "bin", "bist", "sind", "war", "hat", "habe", "hast", "zu", "zum",
    "zur", "von", "vom", "mit", "bei", "auf", "in", "im", "an", "am", "aus", "für", "nach",
    "so", "da", "dass", "ob", "wie", "wo", "was", "mein", "dein", "sein", "nicht",
    "auch", "nur", "noch", "dann", "wenn",
  ]),
  en: new Set([
    "the", "a", "an", "and", "or", "but", "i", "you", "he", "she", "it", "we", "they", "me",
    "him", "her", "us", "them", "is", "am", "are", "was", "were", "be", "to", "of", "in",
    "on", "at", "for", "with", "from", "by", "as", "so", "that", "if", "my", "your", "his",
    "its", "our", "their", "not", "do", "does", "did", "have", "has", "had", "will", "can",
  ]),
};

const DE_UNSTRESSED_PREFIX = ["be", "ge", "ver", "er", "zer", "ent", "emp", "miss"];
const EN_UNSTRESSED_PREFIX = ["be", "de", "re", "ex", "pre", "con", "dis", "per"];

export class Syllable {
  constructor() {
    this.onset = ""; // onset gesture class ("" = none)
    this.v1 = "@";
    this.v2 = null;
    this.coda = "";
    this.long = false;
    this.stress = 0; // 0 reduced, 1 normal, 2 primary
    this.onset_letter = ""; // first letter of the onset consonant, for flavour
    this.word_initial = false;
    this.word_final = false;
  }
}

// ------------------------------------------------------------------------ G2P
const VOWEL_LETTERS = new Set("aeiouyäöü");

export function clean(word) {
  word = word.toLowerCase().normalize("NFC");
  word = word.replaceAll("ß", "ss");
  word = word.replace(/[’']/g, "");
  // strip other accents but keep ä ö ü
  let out = "";
  for (const ch of word) {
    if ("äöü".includes(ch)) {
      out += ch;
    } else {
      const d = ch.normalize("NFD");
      out += d ? String.fromCodePoint(d.codePointAt(0)) : ch;
    }
  }
  return out.replace(/[^a-zäöü]/g, "");
}

export function g2p(word, lang) {
  const w = clean(word);
  if (!w) return [];
  const de = lang === "de";
  const out = [];
  let i = 0;
  const n = w.length;

  const peek = (k) => w.slice(i, i + k);
  const isV = (idx) => idx >= 0 && idx < n && VOWEL_LETTERS.has(w[idx]);

  while (i < n) {
    const c = w[i];
    // ------------------------------------------------ consonant digraphs
    if (peek(4) === "tsch") { out.push(["C", "ch"]); i += 4; continue; }
    if (peek(3) === "sch") { out.push(["C", "sh"]); i += 3; continue; }
    if (peek(3) === "tch") { out.push(["C", "ch"]); i += 3; continue; }
    if (peek(3) === "igh" && !de) { out.push(["V", "a", "i", true]); i += 3; continue; }
    if (peek(2) === "ch") { out.push(["C", "ch"]); i += 2; continue; }
    if (peek(2) === "sh") { out.push(["C", "sh"]); i += 2; continue; }
    if (peek(2) === "ck") { out.push(["C", "k"]); i += 2; continue; }
    if (peek(2) === "ph" || peek(2) === "pf") { out.push(["C", "f"]); i += 2; continue; }
    if (peek(2) === "qu") { out.push(["C", "k"]); out.push(["C", "w"]); i += 2; continue; }
    if (peek(2) === "ng") { out.push(["C", "ng"]); i += 2; continue; }
    if (peek(2) === "nk") { out.push(["C", "ng"]); out.push(["C", "k"]); i += 2; continue; }
    if (peek(2) === "th") { out.push(["C", de ? "t" : "f"]); i += 2; continue; }
    if (peek(2) === "tz") { out.push(["C", "s"]); i += 2; continue; }
    if (peek(2) === "dt") { out.push(["C", "t"]); i += 2; continue; }
    if (peek(2) === "gh" && !de) {
      if (i > 0 && isV(i - 1)) { i += 2; continue; } // night, though
      out.push(["C", "g"]); i += 2; continue;
    }
    if (peek(2) === "kn" && i === 0) { out.push(["C", "n"]); i += 2; continue; }
    if (peek(2) === "wr" && i === 0 && !de) { out.push(["C", "r"]); i += 2; continue; }
    if (peek(2) === "wh" && i === 0 && !de) { out.push(["C", "w"]); i += 2; continue; }
    if (i === 0 && de && (peek(2) === "st" || peek(2) === "sp")) {
      out.push(["C", "sh"]); out.push(["C", w[1]]); i += 2; continue;
    }
    if (c === "x") { out.push(["C", "k"]); out.push(["C", "s"]); i += 1; continue; }
    // ---------------------------------------------------- vowel digraphs
    if (de) {
      const p2 = peek(2);
      if (["ei", "ai", "ey", "ay"].includes(p2)) { out.push(["V", "a", "i", true]); i += 2; continue; }
      if (p2 === "eu" || p2 === "äu") { out.push(["V", "o", "i", true]); i += 2; continue; }
      if (p2 === "au") { out.push(["V", "a", "u", true]); i += 2; continue; }
      if (p2 === "ie") { out.push(["V", "i", null, true]); i += 2; continue; }
      if (p2 === "aa" || p2 === "ee" || p2 === "oo") { out.push(["V", c, null, true]); i += 2; continue; }
      if (VOWEL_LETTERS.has(c) && i + 1 < n && w[i + 1] === "h" && (i + 2 >= n || !isV(i + 2))) {
        out.push(["V", deVowel(c), null, true]); i += 2; continue; // lengthening h
      }
    } else {
      const p2 = peek(2);
      if (peek(3) === "eigh") { out.push(["V", "e", "i", true]); i += 4; continue; }
      if (["ee", "ea", "ie", "ei"].includes(p2)) { out.push(["V", "i", null, true]); i += 2; continue; }
      if (p2 === "ey" && i + 2 >= n) { out.push(["V", "i", null, true]); i += 2; continue; }
      if (["oo", "ew", "ue", "ui"].includes(p2)) { out.push(["V", "u", null, true]); i += 2; continue; }
      if (p2 === "ou" || p2 === "ow") { out.push(["V", "a", "u", true]); i += 2; continue; }
      if (p2 === "oi" || p2 === "oy") { out.push(["V", "o", "i", true]); i += 2; continue; }
      if (["ai", "ay", "ei", "ey"].includes(p2)) { out.push(["V", "e", "i", true]); i += 2; continue; }
      if (p2 === "au" || p2 === "aw") { out.push(["V", "O", null, true]); i += 2; continue; }
      if (p2 === "oa") { out.push(["V", "o", "u", true]); i += 2; continue; }
    }
    // ------------------------------------------------------ single letters
    if (VOWEL_LETTERS.has(c)) { out.push(singleVowel(w, i, de)); i += 1; continue; }
    if (c === "h") {
      if (i > 0 && isV(i - 1) && de) { i += 1; continue; }
      out.push(["C", "h"]); i += 1; continue;
    }
    if (c === "b" || c === "p") { out.push(["C", c]); i += 1; continue; }
    if (c === "d" || c === "t") { out.push(["C", c]); i += 1; continue; }
    if (c === "k" || c === "q") { out.push(["C", "k"]); i += 1; continue; }
    if (c === "g") {
      if (!de && i + 1 < n && "eiy".includes(w[i + 1])) { out.push(["C", "ch"]); i += 1; continue; }
      out.push(["C", "g"]); i += 1; continue;
    }
    if (c === "c") {
      if (i + 1 < n && "eiy".includes(w[i + 1])) out.push(["C", "s"]);
      else out.push(["C", "k"]);
      i += 1; continue;
    }
    if (c === "s" || c === "z") { out.push(["C", "s"]); i += 1; continue; }
    if (c === "f") { out.push(["C", "f"]); i += 1; continue; }
    if (c === "v") { out.push(["C", "f"]); i += 1; continue; }
    if (c === "w") { out.push(["C", de ? "f" : "w"]); i += 1; continue; }
    if (c === "j") { out.push(["C", de ? "j" : "ch"]); i += 1; continue; }
    if (c === "m" || c === "n" || c === "r" || c === "l") { out.push(["C", c]); i += 1; continue; }
    i += 1;
  }
  // collapse doubled consonants (ll, ss, tt ...)
  const collapsed = [];
  for (const ph of out) {
    const last = collapsed[collapsed.length - 1];
    if (last && ph[0] === "C" && last[0] === "C" && last[1] === ph[1] && ph[1] !== "k") continue;
    collapsed.push(ph);
  }
  return magicE(collapsed, w, de);
}

function deVowel(c) {
  return { "ä": "E", "ö": "Q", "ü": "y", y: "i" }[c] ?? c;
}

function singleVowel(w, i, de) {
  const c = w[i];
  const n = w.length;
  const nxt = w.slice(i + 1, i + 3);
  // closed syllable: followed by 2+ consonants or word-final consonant
  let consAfter = 0;
  let j = i + 1;
  while (j < n && !VOWEL_LETTERS.has(w[j])) {
    consAfter++;
    j++;
  }
  const wordEnd = j >= n;
  const closed = consAfter >= 2 || (consAfter === 1 && wordEnd);
  if (de) {
    let v = deVowel(c);
    if (c === "e" && i === n - 1) return ["V", "@", null, false];
    if (c === "e" && ["n", "r", "l", "m", "s", "t"].includes(nxt) && j >= n) {
      return ["V", "@", null, false]; // -en, -er, -el ...
    }
    if (c === "e" && closed) v = "E";
    if (c === "o" && closed) v = "O";
    return ["V", v, null, !closed];
  }
  // English
  if (c === "e" && i === n - 1) return ["V", "@", null, false]; // silent / reduced final e (handled later)
  if (c === "a") return closed ? ["V", "E", null, false] : ["V", "e", "i", true];
  if (c === "e") return closed ? ["V", "E", null, false] : ["V", "i", null, true];
  if (c === "i") return closed ? ["V", "i", null, false] : ["V", "a", "i", true];
  if (c === "o") return closed ? ["V", "O", null, false] : ["V", "o", "u", true];
  if (c === "u") return closed ? ["V", "@", null, false] : ["V", "u", null, true];
  if (c === "y") return i > 0 ? ["V", "i", null, i === n - 1] : ["C", "j"];
  return ["V", "@", null, false];
}

/** English silent final e: drop it (the vowel before it already considered it open). */
function magicE(phones, w, de) {
  if (de || w.length < 3 || !w.endsWith("e") || VOWEL_LETTERS.has(w[w.length - 2])) return phones;
  if (w.endsWith("le") && !VOWEL_LETTERS.has(w[w.length - 3])) return phones; // table, little
  const last = phones[phones.length - 1];
  if (last && last[0] === "V" && last[1] === "@") {
    // only drop when there is an earlier vowel; otherwise it is the only nucleus ("the")
    if (phones.slice(0, -1).some((p) => p[0] === "V")) return phones.slice(0, -1);
  }
  return phones;
}

// ------------------------------------------------------------- syllabification
export function syllabify(word, lang, functionWord = false) {
  const phones = g2p(word, lang);
  if (!phones.length) return [];
  const nuclei = [];
  phones.forEach((p, k) => { if (p[0] === "V") nuclei.push(k); });
  if (!nuclei.length) return vowelless(phones);

  const syls = [];
  let prevEnd = 0;
  nuclei.forEach((k, idx) => {
    const startCluster = phones.slice(prevEnd, k);
    let onsetC;
    if (idx === 0) {
      onsetC = startCluster;
    } else if (startCluster.length <= 1) {
      // distribute the intervocalic cluster: single consonant -> next onset
      onsetC = startCluster;
    } else {
      const split = startCluster.length - (legalOnset2(startCluster.slice(-2)) ? 2 : 1);
      syls[syls.length - 1].coda = pickCoda(startCluster.slice(0, split).map((c) => c[1]));
      onsetC = startCluster.slice(split);
    }
    const v = phones[k];
    const s = new Syllable();
    s.onset = pickOnset(onsetC.map((c) => c[1]));
    s.v1 = v[1];
    s.v2 = v[2];
    s.long = v[3];
    s.onset_letter = onsetC.length ? onsetC[onsetC.length - 1][1] : "";
    syls.push(s);
    prevEnd = k + 1;
  });
  const tail = phones.slice(prevEnd);
  syls[syls.length - 1].coda = pickCoda(tail.map((c) => c[1]));

  // stress
  const n = syls.length;
  const prefixes = lang === "de" ? DE_UNSTRESSED_PREFIX : EN_UNSTRESSED_PREFIX;
  let primary = 0;
  const wl = clean(word);
  if (n > 2 && prefixes.some((p) => wl.startsWith(p))) {
    primary = 1;
  } else if (n === 2 && lang === "de" && DE_UNSTRESSED_PREFIX.some((p) => wl.startsWith(p))) {
    primary = 1;
  }
  syls.forEach((s, k) => {
    s.stress = k === primary ? 2 : s.v1 === "@" ? 0 : 1;
    if (functionWord) s.stress = n === 1 ? 0 : k === primary ? 1 : 0;
  });
  if (n === 1 && !functionWord) syls[0].stress = 2;
  syls[0].word_initial = true;
  syls[syls.length - 1].word_final = true;
  return syls;
}

function legalOnset2(pair) {
  const a = pair[0][1];
  const b = pair[1][1];
  if ((a === "s" || a === "sh") && ["p", "t", "k", "m", "n", "l", "w", "r"].includes(b)) return true;
  if (["p", "b", "t", "d", "k", "g", "f"].includes(a) && ["l", "r", "w"].includes(b)) return true;
  return false;
}

/** Python's max(reversed(cons), key=prio): among equals the *last* consonant wins. */
function pickOnset(cons) {
  if (!cons.length) return "";
  let best = null;
  let bestPrio = -Infinity;
  for (let k = cons.length - 1; k >= 0; k--) {
    const p = ONSET_PRIO[cons[k]] ?? 0;
    if (p > bestPrio) { bestPrio = p; best = cons[k]; }
  }
  return ONSET_MAP[best] ?? "";
}

/** Python's max(cons, key=prio): among equals the *first* consonant wins. */
function pickCoda(cons) {
  if (!cons.length) return "";
  let best = null;
  let bestPrio = -Infinity;
  for (const c of cons) {
    const p = CODA_PRIO[c] ?? 0;
    if (p > bestPrio) { bestPrio = p; best = c; }
  }
  return CODA_MAP[best] ?? "";
}

/** Words like "hm", "pst", "brr": a schwa carries the first consonant. */
function vowelless(phones) {
  const cons = phones.map((p) => p[1]);
  const rest = cons.slice(1);
  const s = new Syllable();
  s.onset = pickOnset([cons[0]]);
  s.v1 = "@";
  s.coda = pickCoda(rest);
  s.onset_letter = cons[0];
  s.stress = 2;
  s.word_initial = true;
  s.word_final = true;
  // syllabic sonorant: "mm", "hm" -> the m is the hum
  if (!rest.length && (cons[0] === "m" || cons[0] === "n")) {
    s.onset = "h";
    s.coda = CODA_MAP[cons[0]];
  }
  return [s];
}
