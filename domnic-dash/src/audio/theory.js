// Musiktheorie-Helfer: Tonleitern, Akkord-Parser (Stufen-Notation), Melodie-/Raster-Parser.
// Reines JS, keine WebAudio-Abhängigkeit.

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
};

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** Skalenstufe (0-basiert, beliebig auch negativ/über die Oktave hinaus) → Halbtöne über dem Grundton. */
export function degSemi(scale, deg) {
  const n = scale.length;
  const o = Math.floor(deg / n);
  return scale[deg - o * n] + 12 * o;
}

/** Tonhöhe p in das Fenster [lo, lo+12) verschieben. */
export function wrapInto(p, lo) {
  return lo + ((((p - lo) % 12) + 12) % 12);
}

// ---- Akkorde in Stufen-Notation (relativ zum Grundton der Tonart, Dur-Bezug) ----
// Großbuchstaben = Dur, Kleinbuchstaben = Moll, Vorzeichen b/# davor, Suffixe:
// o (vermindert) + (übermäßig) M7 7 M9 9 add9 sus2 sus4 7sus4 6
const RN = [['VII', 11], ['VI', 9], ['V', 7], ['IV', 5], ['III', 4], ['II', 2], ['I', 0]];
const chordCache = new Map();
export function parseChord(sym) {
  if (chordCache.has(sym)) return chordCache.get(sym);
  let s = sym, acc = 0;
  if (s[0] === 'b') { acc = -1; s = s.slice(1); } else if (s[0] === '#') { acc = 1; s = s.slice(1); }
  let deg = null, minor = false;
  for (const [r, v] of RN) {
    if (s.startsWith(r)) { deg = v; s = s.slice(r.length); break; }
    if (s.startsWith(r.toLowerCase())) { deg = v; minor = true; s = s.slice(r.length); break; }
  }
  if (deg === null) throw new Error('Akkord unbekannt: ' + sym);
  let tones = minor ? [0, 3, 7] : [0, 4, 7];
  if (s[0] === 'o') { tones = [0, 3, 6]; s = s.slice(1); } else if (s[0] === '+') { tones = [0, 4, 8]; s = s.slice(1); }
  switch (s) {
    case '': break;
    case 'M7': tones = [...tones, 11]; break;
    case '7': tones = [...tones, 10]; break;
    case 'M9': tones = [...tones, 11, 14]; break;
    case '9': tones = [...tones, 10, 14]; break;
    case 'add9': tones = [...tones, 14]; break;
    case '6': tones = [...tones, 9]; break;
    case 'sus2': tones = [0, 2, 7]; break;
    case 'sus4': tones = [0, 5, 7]; break;
    case '7sus4': tones = [0, 5, 7, 10]; break;
    default: throw new Error('Akkord-Suffix unbekannt: ' + sym);
  }
  const c = { sym, root: (deg + acc + 12) % 12, tones };
  chordCache.set(sym, c);
  return c;
}

/**
 * Melodie-Notation: Tokens durch Leerzeichen getrennt, '|' = optischer Taktstrich.
 *   <stufe>[#|b][~][.<länge>]   stufe = Skalenstufe (0 = Grundton, 7 = Oktave, negativ = darunter)
 *   r[.<länge>]                  Pause
 *   ~ = Gleiten (Portamento/Legato vom vorigen Ton), länge in 16teln (Standard 2 = Achtel)
 */
export function parseMelody(str) {
  const toks = str.replace(/\|/g, ' ').trim().split(/\s+/).filter(Boolean);
  const events = [];
  let step = 0;
  for (const tk of toks) {
    const m = /^(r|-?\d+)([#b]?)(~?)(?:\.(\d+))?$/.exec(tk);
    if (!m) throw new Error('Melodie-Token ungültig: ' + tk);
    const len = m[4] ? +m[4] : 2;
    if (m[1] !== 'r') {
      events.push({ step, deg: +m[1], acc: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0, glide: !!m[3], len, tieNext: false });
    }
    step += len;
  }
  for (let i = 0; i < events.length - 1; i++) {
    const a = events[i], b = events[i + 1];
    a.tieNext = b.glide && b.step === a.step + a.len;
  }
  return { events, length: step };
}

/** Raster (16tel je Zeichen): '.' = nichts, '-' = vorherigen Ton halten, sonst Ereignis mit Länge. */
export function parseGrid(str) {
  const s = str.replace(/[\s|]/g, '');
  const n = s.length;
  const cells = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    const c = s[i];
    if (c === '.' || c === '-') continue;
    let len = 1;
    while (len < n && s[(i + len) % n] === '-') len++;
    let gap = len; // Abstand bis zum nächsten Ereignis (für ausklingende Zupf-Klänge)
    while (gap < n && (s[(i + gap) % n] === '.' || s[(i + gap) % n] === '-')) gap++;
    cells[i] = { c, len, gap };
  }
  return { cells, n };
}

/** Enge Lage um ein Zentrum (Voice-Leading-freundlich), immer `count` Stimmen. */
export function voicing(rootPc, tones, center, count = 4) {
  const notes = tones.map((iv) => {
    const p = rootPc + iv;
    return wrapInto(p, center - 6);
  });
  notes.sort((a, b) => a - b);
  // Doppelte Töne vermeiden, auffüllen mit Grundton/Quinte eine Oktave höher
  const uniq = [...new Set(notes)];
  let k = 0;
  while (uniq.length < count) {
    const base = uniq[k % Math.max(1, tones.length)] + 12;
    if (!uniq.includes(base)) uniq.push(base); else uniq.push(base + 12);
    k++;
  }
  return uniq.slice(0, count).sort((a, b) => a - b);
}
