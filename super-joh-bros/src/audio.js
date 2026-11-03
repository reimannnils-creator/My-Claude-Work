'use strict';
// =====================================================================================
// Super Joh Bros – Klangmodul (SJB.Audio)
// Alles rein synthetisch mit WebAudio: Pulswellen (eigene PeriodicWave), Dreieck,
// Rauschen aus einem AudioBuffer. Chiptune mit 4 Kanälen: Melodie, Begleitung/Arpeggio,
// Bass, Schlagzeug. Alle Melodien sind eigens für dieses Spiel komponiert.
//
// Notenschrift (kompakter Text):
//   "C5:8 E5 G5:4 r:4"   Tonname + Oktave, Doppelpunkt, Notenwert (1,2,4,8,16,32).
//   "4." = punktiert, "8t" = Triole. Ohne Notenwert gilt der vorige. "r" = Pause.
//   "C5+E5+G5:2"          mehrere Töne = schnelles Arpeggio auf einem Kanal.
//   "|"                   Taktstrich (nur zur Lesbarkeit, wird beim Prüfen genutzt).
// Bass- und Begleitmuster beziehen sich auf den gerade klingenden Akkord:
//   R = Grundton, 3/5/7 = Terz/Quinte/Septime, O = Oktave, L = Quinte darunter,
//   S6 = Grundton + 6 Halbtöne, A = ganzer Akkord als Arpeggio.
// Schlagzeug: k Bassdrum, s Snare, h Hihat zu, o Hihat offen, c Becken,
//   t tiefe Trommel, m mittlere Trommel, x Rand-Klick, j Schellen. "k+c" = gleichzeitig.
// =====================================================================================
(function () {
  var SJB = window.SJB = window.SJB || {};

  // ---------------------------------------------------------------------------------
  // Grundeinstellungen
  // ---------------------------------------------------------------------------------
  var LOOKAHEAD = 0.1;      // Sekunden Vorausplanung
  var TICK_MS = 25;         // Takt des Planers
  var MASTER_LEVEL = 0.85;
  var MUSIC_LEVEL = 0.5;
  var SFX_LEVEL = 0.75;

  // ---------------------------------------------------------------------------------
  // Notenschrift lesen
  // ---------------------------------------------------------------------------------
  var NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  // Notenwert in Schlägen (Viertel = 1)
  function parseDur(s) {
    var m = /^(\d+)(\.?)(t?)$/.exec(s);
    if (!m) return NaN;
    var b = 4 / parseInt(m[1], 10);
    if (m[2]) b *= 1.5;
    if (m[3]) b *= 2 / 3;
    return b;
  }

  // Tonname -> MIDI-Nummer (A4 = 69)
  function parsePitch(s) {
    var m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
    if (!m) return NaN;
    return 12 * (parseInt(m[3], 10) + 1) + NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }

  // Text -> Liste {v: Zeichen, d: Schläge}
  function tokens(str) {
    var out = [], last = 1, parts = String(str || '').split(/\s+/);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || p === '|') continue;
      var c = p.indexOf(':'), v = p, d = last;
      if (c >= 0) { v = p.slice(0, c); d = parseDur(p.slice(c + 1)); last = d; }
      out.push({ v: v, d: d });
    }
    return out;
  }

  // Akkordnamen: Grundton, Art, optional Bassnote ("D/F#")
  var QUAL = {
    '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
    dim: [0, 3, 6], dim7: [0, 3, 6, 9], aug: [0, 4, 8], sus4: [0, 5, 7], sus2: [0, 2, 7],
    add9: [0, 4, 7, 14], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], m7b5: [0, 3, 6, 10]
  };
  function pcOf(letter, acc) {
    return (NOTE_PC[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + 12) % 12;
  }
  function parseChord(s) {
    var m = /^([A-G])([#b]?)(maj7|m7b5|m7|m6|dim7|dim|aug|sus4|sus2|add9|m|7|6)?(?:\/([A-G])([#b]?))?$/.exec(s);
    if (!m) return null;
    var root = pcOf(m[1], m[2]);
    return { root: root, iv: QUAL[m[3] || ''], bass: m[4] ? pcOf(m[4], m[5]) : root };
  }

  // Tonklasse in den Bereich [lo, lo+11] legen
  function place(pc, lo) { return lo + (((pc - lo) % 12) + 12) % 12; }

  // Akkordton-Bezug auflösen -> MIDI-Nummer oder Liste (Arpeggio)
  function resolveRef(ref, ch, lo, isBass) {
    var r = place(ch.root, lo);
    var b = isBass ? place(ch.bass, lo) : r;
    switch (ref) {
      case 'R': return b;
      case 'O': return b + 12;
      case '3': return r + ch.iv[1];
      case '5': return r + ch.iv[2];
      case '7': return r + (ch.iv.length > 3 ? ch.iv[3] : 12);
      case 'L': return r + ch.iv[2] - 12;
      case 'A':
        var a = [];
        for (var i = 0; i < ch.iv.length; i++) a.push(r + ch.iv[i]);
        a.push(r + 12);
        return a;
    }
    if (ref.charAt(0) === 'S') return r + parseInt(ref.slice(1), 10);
    return NaN;
  }

  // ---------------------------------------------------------------------------------
  // Instrumente (Voreinstellungen je Kanal; Stücke dürfen einzelne Werte ändern)
  //   w: Wellenform (p125, p25, p50, tri, sine)  v: Lautstärke  g: Tonlänge-Anteil
  //   env: 'sus' (halten), 'pluck' (abklingen), 'swell' (weich einblenden)
  //   vib: Vibrato in Cent  arp: Arpeggio-Schrittzeit  p2: Zusatz-Oberton {r, v}
  // ---------------------------------------------------------------------------------
  var DEF_INS = {
    lead: { w: 'p25', v: 0.15, g: 0.88, env: 'sus', sus: 0.75, vib: 12, arp: 0.045 },
    harm: { w: 'p125', v: 0.06, g: 0.8, env: 'sus', sus: 0.7, vib: 0, arp: 0.045 },
    bass: { w: 'tri', v: 0.3, g: 0.8, env: 'sus', sus: 0.9, vib: 0, arp: 0.045 },
    drum: { v: 0.3 }
  };

  // ---------------------------------------------------------------------------------
  // Die Stücke. bpm = Viertel pro Minute, bar = Schläge pro Takt.
  // Jeder Teil: chords (Akkorde), lead (Melodie), bass/harm (Muster), drums (Muster),
  // fill (ersetzt den letzten Teil des Schlagzeugs), crash (Becken am Anfang).
  // ---------------------------------------------------------------------------------
  var FILL_A = 's:16 s s s t:8 t m:8 m s:8 s';
  var FILL_B = 's:16 s s s s s s s t:8 t m m';

  var SONGS = {
    // ---- Titel: Hymne in D-Dur ----
    title: {
      bpm: 112, bar: 4, key: 'D-Dur', loop: true,
      ins: { lead: { w: 'p50', v: 0.13, vib: 15 }, harm: { v: 0.055 } },
      bassLo: 38, harmLo: 57,
      order: ['A', 'B'],
      parts: {
        A: {
          crash: true,
          chords: 'D:1 Bm:1 G:1 A:1 D:1 F#m:2 Bm:2 G:2 A:2 D:1',
          lead: 'D5:4. E5:8 F#5:4 A5:4 | B5:2 A5:4 F#5:4 | G5:4. F#5:8 E5:4 D5:4 | E5:2. r:4 |' +
                ' F#5:4. G5:8 A5:4 D6:4 | C#6:4 A5:4 B5:4 F#5:4 | G5:4 B5:4 A5:4. G5:8 | F#5:2 D5:2',
          bass: 'R:2 5:4 O:4', harm: 'R:8 5:8 3:8 5:8',
          drums: 'k:4 h:8 h:8 s:4 h:8 k:8'
        },
        B: {
          chords: 'G:1 D/F#:1 Em:1 A:1 Bm:2 G:2 Em:2 A:2 G:2 A:2 D:1',
          lead: 'B5:4 D6:4 E6:4 D6:4 | F#6:4. E6:8 D6:2 | G5:4 B5:4 E6:4 D6:8 C#6:8 | C#6:2 A5:2 |' +
                ' B5:4 F#5:4 G5:4 B5:4 | E6:4. D6:8 C#6:4 E6:4 | D6:4 B5:4 C#6:4 E6:4 | D6:2. r:4',
          bass: 'R:2 5:4 O:4', harm: 'R:8 5:8 3:8 5:8',
          drums: 'k:4 h:8 h:8 s:4 h:8 k:8', fill: FILL_A
        }
      }
    },

    // ---- Wiese: fröhlich und hüpfend, C-Dur ----
    wiese: {
      bpm: 150, bar: 4, key: 'C-Dur', loop: true,
      ins: { lead: { g: 0.72, vib: 8 }, harm: { g: 0.7, v: 0.055 }, bass: { g: 0.6 } },
      bassLo: 40, harmLo: 60,
      order: ['A', 'B'],
      parts: {
        A: {
          crash: true,
          chords: 'C:1 G:1 Am:1 F:2 G:2 C:1 E7:1 F:2 G:2 C:1',
          lead: 'E5:8 G5:8 r:8 C6:8 r:8 G5:8 A5:4 | B5:8 G5:8 r:8 D5:8 r:8 G5:8 B5:4 |' +
                ' C6:8 A5:8 r:8 E5:8 r:8 A5:8 G5:8 E5:8 | F5:8 A5:8 C6:8 A5:8 B5:8 D6:8 G5:4 |' +
                ' E5:8 G5:8 r:8 C6:8 r:8 E6:8 D6:8 C6:8 | B5:8 G#5:8 r:8 E5:8 r:8 G#5:8 B5:8 D6:8 |' +
                ' C6:8 A5:8 F5:8 A5:8 D6:8 B5:8 G5:8 B5:8 | C6:4 G5:8 E5:8 C5:4 r:4',
          bass: 'R:8 r:8 5:8 R:8 O:8 r:8 5:8 r:8', harm: 'r:8 A:8',
          drums: 'k:8 h:8 s:8 h:8 k:8 k:8 s:8 h:8'
        },
        B: {
          chords: 'F:1 C:1 Dm:1 G:1 F:1 C/E:1 Dm:2 G:2 C:2 G:2',
          lead: 'A5:4. G5:8 F5:4 C6:4 | G5:2 E5:8 F5:8 G5:4 | F5:4. E5:8 D5:4 A5:4 | G5:2. r:8 G5:16 A5:16 |' +
                ' A5:8 C6:8 r:8 A5:8 F6:8 r:8 C6:4 | G5:8 C6:8 r:8 G5:8 E6:8 r:8 C6:4 |' +
                ' D6:8 C6:8 A5:8 F5:8 B5:8 A5:8 G5:8 F5:8 | E5:4 G5:4 D5:4 r:4',
          bass: 'R:8 r:8 5:8 R:8 O:8 r:8 5:8 r:8', harm: 'r:8 A:8',
          drums: 'k:8 h:8 s:8 h:8 k:8 k:8 s:8 h:8', fill: 'k:8 s:8 s:16 s s:8 t t m:16 m s:8'
        }
      }
    },

    // ---- Höhle: geheimnisvoll, gedämpft, e-Moll, mit Hall ----
    hoehle: {
      bpm: 96, bar: 4, key: 'e-Moll', loop: true,
      lp: 2300, echo: { t: 0.75, fb: 0.38, mix: 0.35 },
      ins: { lead: { v: 0.14, vib: 18, g: 0.8 }, harm: { v: 0.05, g: 0.6 }, bass: { g: 0.55 }, drum: { v: 0.22 } },
      bassLo: 40, harmLo: 52,
      order: ['A', 'B'],
      parts: {
        A: {
          chords: 'Em:1 C:1 Am:1 B7:1 Em:1 C:1 Am:2 B:2 Em:1',
          lead: 'E5:8. G5:16 B5:4 r:8 A5:8 G5:4 | E5:2 r:4 G5:8 F#5:8 | E5:8. C5:16 A4:4 r:8 C5:8 E5:4 |' +
                ' D#5:2. r:4 | B5:8. A5:16 G5:4 r:8 F#5:8 E5:4 | G5:4 E5:4 C6:2 | A5:4 C6:4 B5:4 D#5:4 | E5:2. r:4',
          bass: 'R:8 r:8 r:4 5:8 r:8 R:8 r:8', harm: 'R:8 5:8 O:8 3:8 R:8 5:8 O:8 5:8',
          drums: 'k:4 r:8 h:8 x:4 r:8 h:8'
        },
        B: {
          chords: 'Am:1 Em:1 F:1 B:1 Am:1 Em/G:1 F:2 B7:2 Em:1',
          lead: 'r:4 C5:8 D5:8 E5:4 A5:4 | G5:4. F#5:8 E5:2 | r:4 A5:8 G5:8 F5:4 C6:4 | B5:2. r:4 |' +
                ' C6:8 B5:8 A5:8 E5:8 r:4 A5:4 | B5:8 A5:8 G5:8 B4:8 r:4 E5:4 | F5:4 A5:4 D#5:4 F#5:4 | E5:1',
          bass: 'R:8 r:8 r:4 5:8 r:8 R:8 r:8', harm: 'R:8 5:8 O:8 3:8 R:8 5:8 O:8 5:8',
          drums: 'k:4 r:8 h:8 x:4 r:8 h:8'
        }
      }
    },

    // ---- Himmel: luftig und schwebend, G-Dur mit Septakkorden ----
    himmel: {
      bpm: 104, bar: 4, key: 'G-Dur', loop: true,
      echo: { t: 0.5, fb: 0.3, mix: 0.25 },
      ins: { lead: { env: 'swell', vib: 18, v: 0.14 }, harm: { arp: 0.05, v: 0.05, g: 0.95 }, bass: { g: 0.9, v: 0.26 }, drum: { v: 0.2 } },
      bassLo: 40, harmLo: 62,
      order: ['A', 'B'],
      parts: {
        A: {
          chords: 'Gmaj7:1 Cmaj7:1 Em7:1 D:1 Gmaj7:1 Cmaj7:1 Am7:2 D:2 G:1',
          lead: 'D6:2. B5:8 A5:8 | B5:2 E5:4 G5:4 | F#5:2. E5:8 D5:8 | A5:1 |' +
                ' D6:4. E6:8 D6:4 B5:4 | G6:2 F#6:4 E6:4 | C6:4 E6:4 D6:4 A5:4 | B5:1',
          bass: 'R:2. 5:4', harm: 'A:1',
          drums: 'k:4 h:8 h:8 o:4 h:8 h:8'
        },
        B: {
          chords: 'Em:1 Cmaj7:1 D:1 Bm7:1 Em:1 Am7:1 Cmaj7:2 D:2 Gmaj7:1',
          lead: 'G5:8 B5:8 E6:4. D6:8 B5:4 | C6:4. B5:8 G5:2 | F#5:8 A5:8 D6:4. C#6:8 A5:4 | B5:2. A5:4 |' +
                ' G5:8 B5:8 E6:4 F#6:4 G6:4 | E6:2 C6:4 A5:4 | B5:4 G5:4 A5:4 F#5:4 | G5:1',
          bass: 'R:2. 5:4', harm: 'A:1',
          drums: 'k:4 h:8 h:8 o:4 h:8 h:8'
        }
      }
    },

    // ---- Wasser: sanfter Walzer im 3/4-Takt, F-Dur ----
    wasser: {
      bpm: 126, bar: 3, key: 'F-Dur (3/4)', loop: true,
      echo: { t: 0.5, fb: 0.3, mix: 0.3 },
      ins: { lead: { w: 'tri', v: 0.32, vib: 16, env: 'swell' }, harm: { v: 0.045, g: 0.9 }, bass: { v: 0.26 }, drum: { v: 0.16 } },
      bassLo: 41, harmLo: 60,
      order: ['A', 'B'],
      parts: {
        A: {
          chords: 'F:2. Dm:2. Bb:2. C:2. F:2. Am:2. Bb:2. C7:2.',
          lead: 'A5:2 C6:4 | D6:4. C6:8 A5:4 | F5:2 G5:4 | E5:2. |' +
                ' A5:4 C6:4 F6:4 | E6:4. D6:8 C6:4 | D6:4 Bb5:4 G5:4 | C6:2.',
          bass: 'R:2 5:4', harm: 'R:8 5:8 O:8 5:8 3:8 5:8',
          drums: 'k:4 h:4 h:4'
        },
        B: {
          chords: 'Bb:2. F:2. Gm:2. C:2. Dm:2. Bb:2. Gm7:2. C7:2.',
          lead: 'D6:2 Bb5:4 | C6:4. A5:8 F5:4 | G5:4 Bb5:4 D6:4 | C6:2. |' +
                ' F6:2 E6:8 D6:8 | D6:4. C6:8 Bb5:4 | A5:4 G5:4 F5:4 | E5:2 G5:4',
          bass: 'R:2 5:4', harm: 'R:8 5:8 O:8 5:8 3:8 5:8',
          drums: 'k:4 h:4 h:4'
        }
      }
    },

    // ---- Burg: bedrohlich, c-Moll mit Tritonus im Bass ----
    burg: {
      bpm: 126, bar: 4, key: 'c-Moll', loop: true,
      ins: { lead: { v: 0.14, vib: 10 }, harm: { v: 0.06, g: 0.6 }, bass: { g: 0.7 } },
      bassLo: 36, harmLo: 55,
      order: ['A', 'B'],
      parts: {
        A: {
          crash: true,
          chords: 'Cm:1 Cm:1 Ab:1 G:1 Cm:1 Db:1 Ab:2 G:2 Cm:1',
          lead: 'G5:4. Ab5:8 G5:4 Eb5:4 | F#5:8 G5:8 C6:4 B5:4 G5:4 | Ab5:4. G5:8 F5:4 C5:4 | D5:4 F5:4 B4:2 |' +
                ' C6:4. Bb5:8 Ab5:4 G5:4 | F5:4 Ab5:4 Db6:2 | C6:4 Eb5:4 D5:4 B4:4 | C5:2. r:4',
          bass: 'R:8 R:8 O:8 R:8 S6:8 R:8 5:8 R:8', harm: 'r:8 5:8 r:8 3:8',
          drums: 'k:8 h:8 s:8 h:8 k:8 k:8 s:8 s:16 s:16'
        },
        B: {
          chords: 'Fm:1 Cm:1 Fm:1 G:1 Ab:1 Fm:1 Ddim:2 G7:2 Cm:1',
          lead: 'C6:8 Ab5:8 F5:8 Ab5:8 C6:4 Db6:4 | C6:8 G5:8 Eb5:8 G5:8 C6:2 |' +
                ' F5:8 Ab5:8 C6:8 F6:8 Eb6:4 Db6:4 | D6:2 B5:4 G5:4 | Eb6:4. C6:8 Ab5:4 Eb5:4 |' +
                ' F5:4. Ab5:8 C6:4 F6:4 | Ab5:8 F5:8 D5:8 F5:8 G5:8 B5:8 D6:8 F6:8 | Eb6:4 C6:4 r:2',
          bass: 'R:8 R:8 O:8 R:8 S6:8 R:8 5:8 R:8', harm: 'r:8 5:8 r:8 3:8',
          drums: 'k:8 h:8 s:8 h:8 k:8 k:8 s:8 s:16 s:16', fill: FILL_B
        }
      }
    },

    // ---- Schnee: glitzernde Glöckchen, A-Dur ----
    schnee: {
      bpm: 116, bar: 4, key: 'A-Dur', loop: true,
      echo: { t: 0.75, fb: 0.25, mix: 0.2 },
      ins: {
        lead: { w: 'tri', env: 'pluck', dec: 0.2, v: 0.3, vib: 0, g: 0.95, p2: { r: 4, v: 0.35 } },
        harm: { v: 0.045, arp: 0.06 }, bass: { g: 0.55 }, drum: { v: 0.24 }
      },
      bassLo: 40, harmLo: 57,
      order: ['A', 'B'],
      parts: {
        A: {
          chords: 'A:1 E/G#:1 F#m:1 D:1 A:1 C#m:1 D:2 E:2 A:1',
          lead: 'E6:8 C#6:8 A5:8 C#6:8 E6:4 A6:4 | G#6:4. F#6:8 E6:4 B5:4 | C#6:8 A5:8 F#5:8 A5:8 C#6:4 F#6:4 |' +
                ' F#6:4. E6:8 D6:4 A5:4 | A5:8 C#6:8 E6:8 A6:8 G#6:8 E6:8 C#6:4 |' +
                ' B5:8 C#6:8 E6:8 G#6:8 F#6:8 E6:8 C#6:4 | D6:8 F#6:8 A6:8 F#6:8 E6:8 G#6:8 B6:8 G#6:8 | A6:4 E6:4 A5:2',
          bass: 'R:4 5:4 O:4 5:4', harm: 'A:2',
          drums: 'k:4 j:8 j:8 s:4 j:8 j:8'
        },
        B: {
          chords: 'D:1 A:1 Bm:1 E:1 D:1 A/C#:1 Bm:2 E:2 A:1',
          lead: 'F#6:2 E6:4 D6:4 | C#6:2. E6:4 | D6:4. C#6:8 B5:4 F#5:4 | G#5:2. B5:4 |' +
                ' A5:4 D6:4 F#6:4 A6:4 | G#6:8 A6:8 G#6:8 E6:8 C#6:2 | D6:4 F#6:4 E6:4 G#6:4 | A6:2. r:4',
          bass: 'R:4 5:4 O:4 5:4', harm: 'A:2',
          drums: 'k:4 j:8 j:8 s:4 j:8 j:8'
        }
      }
    },

    // ---- Stern: schnell und aufgeregt (Unbesiegbarkeit), F-Dur ----
    stern: {
      bpm: 184, bar: 4, key: 'F-Dur', loop: true,
      ins: { lead: { g: 0.8, vib: 0 }, harm: { arp: 0.035, v: 0.05 }, bass: { g: 0.65 } },
      bassLo: 41, harmLo: 60,
      order: ['A', 'B'],
      parts: {
        A: {
          crash: true,
          chords: 'F:2 Bb:2 F:2 C:2 F:2 Bb:2 Gm:2 C:2 Dm:2 Bb:2 F:2 C:2 Bb:2 C:2 F:1',
          lead: 'C6:8 A5 C6 F6 D6 F6 Bb5 D6 | C6:8 A5 F5 A5 G5 C6 E6 G6 | F6:8 r F6 E6 D6 r D6 C6 |' +
                ' Bb5:8 D6 G6 F6 E6 C6 G5 E5 | F5:8 A5 D6 A5 F5 Bb5 D6 F6 | A6:4 F6:8 C6 G6:4 E6 |' +
                ' F6:8 D6 Bb5 D6 E6 C6 G6 E6 | F6:4 C6 F5 r',
          bass: 'R:8 O:8', harm: 'A:4',
          drums: 'k:8 h:8 s:8 h:8'
        },
        B: {
          chords: 'Dm:1 Bb:1 Gm:1 C:1 Dm:2 Am:2 Bb:2 F:2 Gm:2 C:2 C7:1',
          lead: 'A5:16 A5 D6:8 A5 F5 D6 F6 E6 D6 | F6:4 D6 Bb5 r:8 F5 | G5:16 G5 Bb5:8 D6 G6 F6 D6 Bb5 D6 |' +
                ' E6:4 G6 C7 r:8 C6 | D6:8 F6 A6 F6 E6 C6 A5 C6 | D6:8 F6 Bb6 F6 A6 F6 C6 F6 |' +
                ' Bb6:8 G6 D6 G6 G6 E6 C6 E6 | G6:8 F6 E6 D6 C6 Bb5 A5 G5',
          bass: 'R:8 O:8', harm: 'A:4',
          drums: 'k:8 h:8 s:8 h:8', fill: FILL_B
        }
      }
    },

    // ---- Boss: treibend, a-Moll ----
    boss: {
      bpm: 152, bar: 4, key: 'a-Moll', loop: true,
      ins: { lead: { v: 0.14, vib: 8, g: 0.8 }, harm: { g: 0.6, v: 0.055 }, bass: { g: 0.7 } },
      bassLo: 33, harmLo: 57,
      order: ['A', 'B'],
      parts: {
        A: {
          crash: true,
          chords: 'Am:1 Am:1 F:1 E:1 Am:1 Am:1 Bb:1 E:1',
          lead: 'A5:8 A5:8 C6:8 A5:8 E6:4 D6:8 C6:8 | B5:8 C6:8 B5:8 G#5:8 A5:2 | A5:8 A5:8 C6:8 F6:8 E6:4 C6:8 A5:8 |' +
                ' G#5:4 B5:4 E6:4 D6:4 | A6:8 r:8 A6:8 G6:8 E6:8 r:8 C6:8 E6:8 | D6:8 E6:8 C6:8 B5:8 A5:4 E5:4 |' +
                ' F5:8 Bb5:8 D6:8 F6:8 D6:4 Bb5:4 | B5:8 G#5:8 E5:8 G#5:8 B5:4 r:4',
          bass: 'R:8 R:8 O:8 R:8 R:8 5:8 O:8 5:8', harm: 'A:8 r:8',
          drums: 'k:8 h:8 s:8 h:8 k:8 k:8 s:8 h:16 h:16'
        },
        B: {
          chords: 'Dm:1 Am:1 Dm:1 E:1 F:1 G:1 E:1 E7:1',
          lead: 'D6:4. F6:8 E6:4 D6:4 | C6:4. E6:8 A5:2 | D6:8 F6:8 A6:8 F6:8 D6:8 F6:8 E6:8 D6:8 | E6:2. r:8 B5:8 |' +
                ' C6:8 F6:8 A6:8 F6:8 C6:4 A5:4 | D6:8 G6:8 B6:8 G6:8 D6:4 B5:4 | G#6:4 E6:4 B5:4 G#5:4 |' +
                ' D6:8 C6:8 B5:8 A5:8 G#5:8 B5:8 D6:8 E6:8',
          bass: 'R:8 R:8 O:8 R:8 R:8 5:8 O:8 5:8', harm: 'A:8 r:8',
          drums: 'k:8 h:8 s:8 h:8 k:8 k:8 s:8 h:16 h:16', fill: FILL_B
        }
      }
    },

    // ---- Finale (Abspann): feierlich, Es-Dur ----
    finale: {
      bpm: 100, bar: 4, key: 'Es-Dur', loop: true,
      echo: { t: 0.5, fb: 0.22, mix: 0.18 },
      ins: { lead: { w: 'p50', v: 0.13, vib: 16 }, harm: { v: 0.055 }, drum: { v: 0.26 } },
      bassLo: 39, harmLo: 58,
      order: ['A', 'B'],
      parts: {
        A: {
          crash: true,
          chords: 'Eb:1 Ab:1 Cm:1 Bb:1 Eb:1 Gm:2 Cm:2 Ab:2 Bb:2 Eb:1',
          lead: 'G5:4. Bb5:8 Eb6:2 | C6:4 Bb5:4 Ab5:4 C6:4 | Bb5:4. G5:8 Eb5:4 G5:4 | F5:2. r:4 |' +
                ' Bb5:4. Eb6:8 G6:2 | F6:4 D6:4 Eb6:4 C6:4 | C6:4 Ab5:4 D6:4 F6:4 | Eb6:2. r:4',
          bass: 'R:4 R:8 5:8 O:4 5:4', harm: 'R:8 3:8 5:8 O:8',
          drums: 'k:4 h:4 s:4 h:8 k:8'
        },
        B: {
          chords: 'Ab:1 Eb/G:1 Fm:1 Bb:1 Cm:1 Ab:1 Fm:2 Bb:2 Eb:1',
          lead: 'Eb6:4 C6:4 Ab5:4. Bb5:8 | G5:2 Bb5:4 Eb6:4 | F6:4. Eb6:8 C6:4 Ab5:4 | Bb5:2. D6:4 |' +
                ' Eb6:4 G6:4 F6:4 Eb6:4 | C6:2 Eb6:4 Ab6:4 | G6:4 F6:4 D6:4 Bb5:4 | Eb6:1',
          bass: 'R:4 R:8 5:8 O:4 5:4', harm: 'R:8 3:8 5:8 O:8',
          drums: 'k:4 h:4 s:4 h:8 k:8', fill: FILL_A
        }
      }
    },

    // ---------------- Einmal-Stücke ----------------
    // Level geschafft
    ziel: {
      bpm: 150, bar: 4, key: 'C-Dur', loop: false,
      ins: { lead: { vib: 14 } },
      bassLo: 40, harmLo: 60,
      order: ['A'],
      parts: {
        A: {
          chords: 'C:1 F:2 G:2 C:1',
          lead: 'G5:8 C6 E6 G6 E6 C6 E6 G6 | A6:4 F6:8 A6 B6:4 G6:8 B6 | C7:2. r:4',
          bass: 'R:4 R R R R R R R R:2. r:4', harm: 'A:4 A A A A A A A A:2. r:4',
          drums: 'k:8 h s h k h s h | k:8 h s h k s s s | k+c:2. r:4'
        }
      }
    },
    // Burg geschafft, Funki befreit
    burg_ende: {
      bpm: 144, bar: 4, key: 'G-Dur', loop: false,
      ins: { lead: { vib: 14 } },
      bassLo: 40, harmLo: 59,
      order: ['A'],
      parts: {
        A: {
          chords: 'Em:2 C:2 D:1 Eb:2 F:2 G:1',
          lead: 'B5:8 E6 G6 E6 C6 E6 G6 C7 | B6:4. A6:8 F#6:4 D6 | G6:4 Eb6 A6 F6 | G6:2. r:4',
          bass: 'R:4 R R R R R R R R R R R R:2. r:4', harm: 'A:4 A A A A A A A A A A A A:2. r:4',
          drums: 'k:8 h s h k h s h | k:8 h s h k h s s | t:8 t m m s:16 s s s s s s s | k+c:2. r:4'
        }
      }
    },
    // Spiel vorbei
    gameover: {
      bpm: 108, bar: 4, key: 'c-Moll', loop: false,
      ins: { lead: { w: 'p50', v: 0.13, vib: 20 }, harm: { arp: 0.07, v: 0.05 } },
      bassLo: 36, harmLo: 55,
      order: ['A'],
      parts: {
        A: {
          chords: 'Cm:1 Ab:1 Fm:2 G:2 Cm:1',
          lead: 'G5:4 Eb5:4 C5:2 | Ab5:4 G5:4 F5:2 | F5:4 Ab5:4 D5:4 B4:4 | C5:2. r:4',
          bass: 'R:2 5:2 R:2 5:2 R:2 R:2 R:2. r:4', harm: 'A:2 A A A A A A:2. r:4'
        }
      }
    },
    // Leben verloren
    tot: {
      bpm: 150, bar: 4, key: 'a-Moll', loop: false,
      ins: { lead: { vib: 18 } },
      bassLo: 40, harmLo: 57,
      order: ['A'],
      parts: {
        A: {
          chords: 'Am:2 Dm:2 E:2 Am:2',
          lead: 'C6:8 B5:8 A5:8 E5:8 F5:4 D5:4 | B4:4 G#4:4 A4:2',
          bass: 'R:4 R R R R R R:2', harm: 'A:4 A A A A A A:2'
        }
      }
    }
  };

  // ---------------------------------------------------------------------------------
  // Übersetzen eines Stücks in eine sortierte Ereignisliste (wird zwischengespeichert)
  // ---------------------------------------------------------------------------------
  var compiled = {};

  function mergeIns(song) {
    var res = {}, ch;
    for (ch in DEF_INS) {
      var o = {}, k, src = DEF_INS[ch], over = (song.ins && song.ins[ch]) || {};
      for (k in src) o[k] = src[k];
      for (k in over) o[k] = over[k];
      res[ch] = o;
    }
    return res;
  }

  function compileSection(sec, song, base, ev) {
    // Akkorde
    var chords = [], t = 0, list = tokens(sec.chords), i;
    for (i = 0; i < list.length; i++) {
      chords.push({ t: t, c: parseChord(list[i].v) || parseChord('C') });
      t += list[i].d;
    }
    var len = t;
    function chordAt(b) {
      for (var j = chords.length - 1; j >= 0; j--) if (chords[j].t <= b + 1e-6) return chords[j].c;
      return chords[0].c;
    }
    // Durchgehende Notenzeile (Melodie)
    function line(str, chName) {
      var tk = tokens(str), tt = 0;
      for (var j = 0; j < tk.length && tt < len - 1e-6; j++) {
        var d = Math.min(tk[j].d, len - tt);
        if (tk[j].v !== 'r') {
          var ps = tk[j].v.split('+').map(parsePitch);
          ev.push({ t: base + tt, d: d, ch: chName, m: ps.length > 1 ? ps : ps[0] });
        }
        tt += tk[j].d;
      }
    }
    // Wiederholtes Muster (Bass/Begleitung/Schlagzeug), von t0 bis t1
    function pattern(str, chName, lo, isBass, t0, t1) {
      var tk = tokens(str);
      if (!tk.length) return;
      var tt = t0, j = 0, guard = 0;
      while (tt < t1 - 1e-6 && guard++ < 4096) {
        var k = tk[j], d = Math.min(k.d, t1 - tt);
        if (k.v !== 'r') {
          var refs = k.v.split('+'), ms = [], r;
          if (chName === 'drum') {
            ms = refs;
          } else {
            var c = chordAt(tt - base);
            for (r = 0; r < refs.length; r++) ms = ms.concat(resolveRef(refs[r], c, lo, isBass));
          }
          ev.push({ t: tt, d: d, ch: chName, m: (chName !== 'drum' && ms.length === 1) ? ms[0] : ms });
        }
        tt += k.d;
        j = (j + 1) % tk.length;
      }
    }
    if (sec.lead) line(sec.lead, 'lead');
    if (sec.bass) pattern(sec.bass, 'bass', song.bassLo || 40, true, base, base + len);
    if (sec.harm) pattern(sec.harm, 'harm', song.harmLo || 60, false, base, base + len);
    if (sec.drums) {
      var fillLen = 0, ft = tokens(sec.fill);
      for (i = 0; i < ft.length; i++) fillLen += ft[i].d;
      pattern(sec.drums, 'drum', 0, false, base, base + len - fillLen);
      if (fillLen) pattern(sec.fill, 'drum', 0, false, base + len - fillLen, base + len);
    }
    if (sec.crash) ev.push({ t: base, d: 1, ch: 'drum', m: ['c'] });
    return len;
  }

  function compile(name) {
    if (compiled[name]) return compiled[name];
    var song = SONGS[name];
    if (!song) return null;
    var ev = [], base = 0;
    for (var i = 0; i < song.order.length; i++) {
      base += compileSection(song.parts[song.order[i]], song, base, ev);
    }
    // stabil nach Zeit sortieren
    ev.forEach(function (e, n) { e.n = n; });
    ev.sort(function (a, b) { return (a.t - b.t) || (a.n - b.n); });
    compiled[name] = { ev: ev, len: base, song: song, ins: mergeIns(song) };
    return compiled[name];
  }

  // ---------------------------------------------------------------------------------
  // Klangbausteine (pro AudioContext ein "Kit" mit Wellenformen und Rauschen)
  // ---------------------------------------------------------------------------------
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // Pulswelle mit Tastverhältnis "duty" als Fourier-Reihe
  function pulseWave(ctx, duty) {
    var n = 64, re = new Float32Array(n), im = new Float32Array(n);
    for (var k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    return ctx.createPeriodicWave(re, im);
  }

  function makeKit(ctx) {
    var kit = { ctx: ctx, waves: { p125: pulseWave(ctx, 0.125), p25: pulseWave(ctx, 0.25) } };
    var len = Math.floor(ctx.sampleRate);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    // Rauschen mit festem Startwert (gleiches Klangbild bei jedem Start)
    var s = 22222;
    for (var i = 0; i < len; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (s / 0x3fffffff) - 1;
    }
    kit.noise = buf;
    return kit;
  }

  function setWave(kit, o, w) {
    if (w === 'tri') o.type = 'triangle';
    else if (w === 'sine') o.type = 'sine';
    else if (w === 'p50' || w === 'sq') o.type = 'square';
    else o.setPeriodicWave(kit.waves[w] || kit.waves.p25);
  }

  // Ein Musik-Ton (oder Arpeggio, wenn m eine Liste ist)
  function playNote(kit, dest, ins, m, t, dur) {
    var ctx = kit.ctx;
    var hold = Math.max(0.03, dur * ins.g), end = t + hold, v = ins.v;
    var o = ctx.createOscillator(), g = ctx.createGain();
    setWave(kit, o, ins.w);
    var isArp = Array.isArray(m), f;
    if (isArp) {
      var step = ins.arp || 0.045, n = 0;
      for (var s = t; s < end && n < 400; s += step, n++) o.frequency.setValueAtTime(mtof(m[n % m.length]), s);
    } else {
      f = mtof(m);
      o.frequency.setValueAtTime(f, t);
    }
    var gg = g.gain;
    gg.setValueAtTime(0, t);
    if (ins.env === 'pluck') {
      gg.linearRampToValueAtTime(v, t + 0.004);
      gg.setTargetAtTime(0, t + 0.004, ins.dec || 0.15);
    } else {
      var a = ins.env === 'swell' ? Math.min(0.08, hold * 0.3) : 0.006;
      gg.linearRampToValueAtTime(v, t + a);
      gg.setTargetAtTime(v * ins.sus, t + a, 0.08);
    }
    gg.setTargetAtTime(0, end, 0.015);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(end + 0.12);
    // verzögertes Vibrato bei langen Tönen
    if (ins.vib && !isArp && hold > 0.3) {
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.5;
      lg.gain.setValueAtTime(0, t);
      lg.gain.setValueAtTime(0, t + 0.12);
      lg.gain.linearRampToValueAtTime(ins.vib, t + Math.min(0.45, hold * 0.7));
      lfo.connect(lg); lg.connect(o.detune);
      lfo.start(t); lfo.stop(end + 0.12);
    }
    // Zusatz-Oberton (Glöckchen-Klang)
    if (ins.p2 && !isArp) {
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(f * ins.p2.r, t);
      g2.gain.setValueAtTime(0, t);
      g2.gain.linearRampToValueAtTime(v * ins.p2.v, t + 0.003);
      g2.gain.setTargetAtTime(0, t + 0.003, (ins.dec || 0.15) * 0.5);
      g2.gain.setTargetAtTime(0, end, 0.015);
      o2.connect(g2); g2.connect(dest);
      o2.start(t); o2.stop(end + 0.12);
    }
  }

  // Tonhöhen-Rampe (für Effekte und Trommeln)
  function sweep(kit, dest, t, w, f0, f1, dur, vol, opt) {
    var ctx = kit.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    opt = opt || {};
    setWave(kit, o, w);
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) {
      var gl = Math.min(opt.glide || dur, dur);
      if (opt.lin) o.frequency.linearRampToValueAtTime(f1, t + gl);
      else o.frequency.exponentialRampToValueAtTime(f1, t + gl);
    }
    var att = opt.att || 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + att);
    if (opt.flat) g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.03);
    if (opt.vib) {
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = opt.vib[0];
      lg.gain.value = opt.vib[1];
      lfo.connect(lg); lg.connect(o.detune);
      lfo.start(t); lfo.stop(t + dur + 0.03);
    }
  }

  // Gefiltertes Rauschen
  function hiss(kit, dest, t, dur, vol, type, f0, f1, q) {
    var ctx = kit.ctx, src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = kit.noise;
    src.loop = true;
    fl.type = type;
    fl.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    fl.Q.value = q || 0.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(dest);
    src.start(t, (t * 7.31) % 0.9);
    src.stop(t + dur + 0.03);
  }

  // Schnelle Tonfolge für Effekte
  function seq(kit, dest, t, w, midis, step, vol, tail) {
    for (var i = 0; i < midis.length; i++) {
      var last = i === midis.length - 1, f = mtof(midis[i]);
      sweep(kit, dest, t + i * step, w, f, f, last ? (tail || step) : step * 0.95, vol, { flat: true });
    }
  }

  // Schlagzeug-Klänge
  function drumHit(kit, dest, c, t, v) {
    switch (c) {
      case 'k':
        sweep(kit, dest, t, 'tri', 170, 42, 0.16, v * 1.8, { glide: 0.07 });
        hiss(kit, dest, t, 0.02, v * 0.3, 'lowpass', 3000);
        break;
      case 's':
        hiss(kit, dest, t, 0.13, v * 0.7, 'highpass', 1000);
        sweep(kit, dest, t, 'tri', 240, 150, 0.06, v * 0.9);
        break;
      case 'h': hiss(kit, dest, t, 0.04, v * 0.35, 'highpass', 7000); break;
      case 'o': hiss(kit, dest, t, 0.2, v * 0.3, 'highpass', 6000); break;
      case 'c': hiss(kit, dest, t, 0.9, v * 0.38, 'highpass', 3500); break;
      case 't': sweep(kit, dest, t, 'tri', 200, 90, 0.18, v * 1.4); break;
      case 'm': sweep(kit, dest, t, 'tri', 300, 140, 0.15, v * 1.3); break;
      case 'x': hiss(kit, dest, t, 0.05, v * 0.8, 'bandpass', 2800, 0, 3); break;
      case 'j':
        hiss(kit, dest, t, 0.05, v * 0.32, 'highpass', 8000);
        hiss(kit, dest, t + 0.025, 0.05, v * 0.24, 'highpass', 9000);
        hiss(kit, dest, t + 0.05, 0.07, v * 0.18, 'highpass', 8500);
        break;
    }
  }

  // ---------------------------------------------------------------------------------
  // Geräusche (SFX). Jede Funktion: (kit, Ziel, Startzeit)
  // ---------------------------------------------------------------------------------
  var SFX = {
    jump: function (k, d, t) {
      sweep(k, d, t, 'p25', 300, 720, 0.17, 0.28, { glide: 0.12 });
    },
    jump_big: function (k, d, t) {
      sweep(k, d, t, 'p25', 220, 560, 0.22, 0.28, { glide: 0.16 });
      sweep(k, d, t, 'p125', 440, 1120, 0.18, 0.05, { glide: 0.16 });
    },
    stomp: function (k, d, t) {
      sweep(k, d, t, 'p50', 700, 140, 0.12, 0.26);
      hiss(k, d, t, 0.08, 0.25, 'lowpass', 900);
    },
    kick: function (k, d, t) {
      sweep(k, d, t, 'p25', 1200, 500, 0.06, 0.25);
      hiss(k, d, t, 0.05, 0.2, 'bandpass', 2500, 0, 1.5);
    },
    bump: function (k, d, t) {
      sweep(k, d, t, 'tri', 220, 90, 0.12, 0.45);
      sweep(k, d, t, 'p50', 140, 70, 0.08, 0.1);
    },
    'break': function (k, d, t) {
      hiss(k, d, t, 0.35, 0.35, 'bandpass', 1800, 400, 0.8);
      hiss(k, d, t, 0.15, 0.35, 'lowpass', 600);
      hiss(k, d, t + 0.05, 0.04, 0.18, 'highpass', 3000);
      hiss(k, d, t + 0.11, 0.04, 0.15, 'highpass', 2600);
      hiss(k, d, t + 0.19, 0.04, 0.12, 'highpass', 3400);
    },
    coin: function (k, d, t) {
      seq(k, d, t, 'p25', [88, 92, 95], 0.04, 0.17, 0.28);
    },
    powerup_appear: function (k, d, t) {
      sweep(k, d, t, 'p50', 200, 800, 0.55, 0.12, { lin: true, vib: [22, 120], flat: true });
      sweep(k, d, t, 'tri', 100, 400, 0.55, 0.22, { lin: true, flat: true });
    },
    powerup: function (k, d, t) {
      seq(k, d, t, 'p25', [72, 76, 79, 84, 88, 91, 96], 0.05, 0.14, 0.25);
      seq(k, d, t + 0.025, 'p125', [67, 72, 76, 79, 84, 88, 91], 0.05, 0.05, 0.22);
    },
    shrink: function (k, d, t) {
      var n = [79, 74, 71, 67, 62];
      for (var i = 0; i < n.length; i++) {
        var f = mtof(n[i]);
        sweep(k, d, t + i * 0.07, 'p50', f, f * 0.94, 0.068, 0.14, { flat: true });
      }
    },
    oneup: function (k, d, t) {
      seq(k, d, t, 'p25', [81, 85, 88, 93, 90, 93], 0.075, 0.14, 0.3);
    },
    fireball: function (k, d, t) {
      sweep(k, d, t, 'p50', 1000, 250, 0.08, 0.17);
      hiss(k, d, t, 0.06, 0.14, 'highpass', 2000);
    },
    fire_hit: function (k, d, t) {
      hiss(k, d, t, 0.15, 0.42, 'lowpass', 1200, 300);
      sweep(k, d, t, 'p25', 400, 120, 0.1, 0.12);
    },
    pipe: function (k, d, t) {
      hiss(k, d, t, 0.5, 0.35, 'bandpass', 2400, 250, 2);
      sweep(k, d, t, 'tri', 160, 55, 0.5, 0.35, { flat: true });
    },
    flag: function (k, d, t) {
      sweep(k, d, t, 'p25', 1400, 260, 0.9, 0.12, { vib: [14, 40], flat: true });
      sweep(k, d, t, 'p125', 2800, 520, 0.9, 0.035, { flat: true });
    },
    die: function (k, d, t) {
      sweep(k, d, t, 'p50', 660, 620, 0.12, 0.16, { flat: true });
      sweep(k, d, t + 0.15, 'p50', 560, 110, 0.75, 0.16, { vib: [9, 70], flat: true });
      sweep(k, d, t + 0.15, 'tri', 280, 55, 0.75, 0.25, { flat: true });
    },
    pause: function (k, d, t) {
      seq(k, d, t, 'p25', [79, 86, 91], 0.06, 0.12, 0.15);
    },
    beep: function (k, d, t) {
      sweep(k, d, t, 'p50', 1760, 1760, 0.035, 0.1, { flat: true });
    },
    vine: function (k, d, t) {
      seq(k, d, t, 'p125', [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96], 0.04, 0.14, 0.12);
    },
    spring: function (k, d, t) {
      sweep(k, d, t, 'tri', 130, 520, 0.4, 0.4, { glide: 0.12, vib: [16, 180], flat: true });
      sweep(k, d, t, 'p25', 260, 1040, 0.3, 0.05, { glide: 0.12 });
    },
    boss_hit: function (k, d, t) {
      sweep(k, d, t, 'p50', 520, 90, 0.28, 0.18);
      hiss(k, d, t, 0.25, 0.32, 'lowpass', 2000, 200);
      sweep(k, d, t, 'tri', 120, 40, 0.25, 0.4);
    },
    boss_die: function (k, d, t) {
      sweep(k, d, t, 'p50', 420, 45, 1.4, 0.16, { vib: [11, 90], flat: true });
      hiss(k, d, t, 1.3, 0.3, 'lowpass', 3000, 150);
      for (var i = 1; i <= 3; i++) sweep(k, d, t + i * 0.3, 'tri', 140, 40, 0.3, 0.35);
    },
    bridge_fall: function (k, d, t) {
      hiss(k, d, t, 1.2, 0.35, 'lowpass', 1800, 120);
      sweep(k, d, t, 'tri', 90, 35, 1.1, 0.35, { flat: true });
      var off = [0.08, 0.21, 0.33, 0.52, 0.7];
      for (var i = 0; i < off.length; i++) hiss(k, d, t + off[i], 0.05, 0.12, 'highpass', 2500 + i * 300);
    },
    checkpoint: function (k, d, t) {
      seq(k, d, t, 'p25', [84, 88, 91], 0.06, 0.12, 0.06);
      sweep(k, d, t + 0.2, 'p25', mtof(96), mtof(96), 0.4, 0.1, { flat: true });
      sweep(k, d, t + 0.2, 'p125', mtof(91), mtof(91), 0.4, 0.07, { flat: true });
    },
    splash: function (k, d, t) {
      hiss(k, d, t, 0.35, 0.42, 'bandpass', 1500, 500, 1);
      hiss(k, d, t, 0.15, 0.1, 'highpass', 4000);
      sweep(k, d, t, 'tri', 300, 600, 0.08, 0.2);
    },
    cannon: function (k, d, t) {
      hiss(k, d, t, 0.45, 0.45, 'lowpass', 700, 100);
      sweep(k, d, t, 'tri', 150, 35, 0.35, 0.45);
      sweep(k, d, t, 'p50', 90, 40, 0.12, 0.1);
    },
    firework: function (k, d, t) {
      sweep(k, d, t, 'p125', 600, 1800, 0.35, 0.05, { flat: true });
      hiss(k, d, t + 0.35, 0.6, 0.35, 'lowpass', 2500, 200);
      sweep(k, d, t + 0.35, 'tri', 110, 40, 0.3, 0.35);
      var off = [0.45, 0.55, 0.62, 0.74];
      for (var i = 0; i < off.length; i++) hiss(k, d, t + off[i], 0.04, 0.1, 'highpass', 5000);
    },
    select: function (k, d, t) {
      seq(k, d, t, 'p25', [88, 95], 0.04, 0.14, 0.06);
    }
  };

  // ---------------------------------------------------------------------------------
  // Mischpult: Musik- und Effekt-Regler -> Haupt-Regler (Stumm) -> Kompressor -> Ausgang
  // ---------------------------------------------------------------------------------
  var state = { muted: false, musicVol: 1, sfxVol: 1, tempo: 1 };
  var LIMIT_CURVE = null;

  function makeLimitCurve() {
    var n = 2048, c = new Float32Array(n), knee = 0.8, room = 0.19;
    for (var i = 0; i < n; i++) {
      var x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
      var y = a <= knee ? a : knee + room * Math.tanh((a - knee) / room);
      c[i] = x < 0 ? -y : y;
    }
    return c;
  }

  function makeEngine(ctx, dest) {
    var e = { ctx: ctx, kit: makeKit(ctx) };
    e.comp = ctx.createDynamicsCompressor();
    try {
      e.comp.threshold.value = -14;
      e.comp.knee.value = 12;
      e.comp.ratio.value = 5;
      e.comp.attack.value = 0.003;
      e.comp.release.value = 0.2;
    } catch (err) { /* ältere Browser: Standardwerte */ }
    e.master = ctx.createGain();
    e.music = ctx.createGain();
    e.sfx = ctx.createGain();
    e.master.gain.value = MASTER_LEVEL;
    e.music.gain.value = MUSIC_LEVEL * state.musicVol;
    e.sfx.gain.value = SFX_LEVEL * state.sfxVol;
    e.music.connect(e.master);
    e.sfx.connect(e.master);
    e.master.connect(e.comp);
    // weicher Begrenzer nach dem Kompressor: linear bis 0,8, darüber sanft abgerundet
    e.limit = ctx.createWaveShaper();
    e.limit.curve = LIMIT_CURVE || (LIMIT_CURVE = makeLimitCurve());
    e.comp.connect(e.limit);
    e.limit.connect(dest || ctx.destination);
    return e;
  }

  // ---------------------------------------------------------------------------------
  // Sequenzer-Spieler: plant Ereignisse vorausschauend auf der AudioContext-Uhr
  // ---------------------------------------------------------------------------------
  function Player(eng, name, onEnd, start, live) {
    var ctx = eng.ctx, c = compile(name), song = c.song;
    this.eng = eng; this.name = name; this.c = c; this.onEnd = onEnd || null; this.live = !!live;
    this.inp = ctx.createGain();
    this.out = ctx.createGain();
    var node = this.inp;
    if (song.lp) {
      this.lp = ctx.createBiquadFilter();
      this.lp.type = 'lowpass';
      this.lp.frequency.value = song.lp;
      this.lp.Q.value = 0.5;
      node.connect(this.lp);
      node = this.lp;
    }
    node.connect(this.out);
    this.out.connect(eng.music);
    if (song.echo) {
      this.dl = ctx.createDelay(2);
      this.dl.delayTime.value = song.echo.t * 60 / song.bpm;
      this.fb = ctx.createGain(); this.fb.gain.value = song.echo.fb;
      this.wet = ctx.createGain(); this.wet.gain.value = song.echo.mix;
      this.out.connect(this.dl); this.dl.connect(this.fb); this.fb.connect(this.dl);
      this.dl.connect(this.wet); this.wet.connect(eng.music);
    }
    this.spb = 60 / (song.bpm * (live ? state.tempo : 1));
    this.aB = 0; this.aT = start; this.hor = start;
    this.idx = 0; this.loopBase = 0; this.done = false; this.endT = 0;
  }

  Player.prototype.timeOf = function (beat) { return this.aT + (beat - this.aB) * this.spb; };

  // Alles bis "until" (Sekunden) einplanen
  Player.prototype.schedule = function (until) {
    var ev = this.c.ev, now = this.eng.ctx.currentTime, guard = 0;
    while (!this.done && guard++ < 2000) {
      if (this.idx >= ev.length) {
        if (this.c.song.loop && ev.length) { this.loopBase += this.c.len; this.idx = 0; }
        else { this.done = true; this.endT = this.timeOf(this.loopBase + this.c.len); break; }
      }
      var e = ev[this.idx], b = this.loopBase + e.t, t = this.timeOf(b);
      if (t >= until) break;
      // hinterhergehinkt (z. B. Tab im Hintergrund): Uhr neu ausrichten statt Notenstau
      if (this.live && t < now) { this.aB = b; this.aT = now + 0.02; t = this.aT; }
      this.play(e, t, e.d * this.spb);
      this.idx++;
    }
    if (until > this.hor) this.hor = until;
  };

  Player.prototype.play = function (e, t, dur) {
    var kit = this.eng.kit, ins = this.c.ins;
    if (e.ch === 'drum') {
      for (var i = 0; i < e.m.length; i++) drumHit(kit, this.inp, e.m[i], t, ins.drum.v);
    } else {
      playNote(kit, this.inp, ins[e.ch], e.m, t, dur);
    }
  };

  // Tempo nahtlos ändern: Anker an die bereits geplante Grenze legen
  Player.prototype.setTempo = function (f) {
    var nb = this.aB + (this.hor - this.aT) / this.spb;
    this.aB = nb; this.aT = this.hor;
    this.spb = 60 / (this.c.song.bpm * f);
  };

  Player.prototype.stop = function () {
    var ctx = this.eng.ctx, now = ctx.currentTime, self = this;
    this.done = true;
    try {
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setTargetAtTime(0, now, 0.015);
      if (this.wet) { this.wet.gain.setTargetAtTime(0, now, 0.015); this.fb.gain.setTargetAtTime(0, now, 0.015); }
    } catch (err) { /* egal */ }
    setTimeout(function () {
      try {
        self.inp.disconnect(); self.out.disconnect();
        if (self.lp) self.lp.disconnect();
        if (self.dl) { self.dl.disconnect(); self.fb.disconnect(); self.wet.disconnect(); }
      } catch (err) { /* schon getrennt */ }
    }, 400);
  };

  // ---------------------------------------------------------------------------------
  // Öffentliche Schnittstelle
  // ---------------------------------------------------------------------------------
  var E = null;          // laufende Engine (nach init)
  var cur = null;        // aktueller Musik-Spieler
  var timer = null;
  var lastSfx = {};

  function tick() {
    if (!E || !cur) return;
    var now = E.ctx.currentTime;
    cur.schedule(now + LOOKAHEAD);
    if (cur.done && now >= cur.endT) {
      var cb = cur.onEnd;
      cur.stop();
      cur = null;
      stopTimer();
      if (cb) { try { cb(); } catch (err) { /* Fehler im Rückruf nicht weiterreichen */ } }
    }
  }
  function startTimer() { if (!timer) timer = setInterval(tick, TICK_MS); }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

  function applyMaster() {
    if (!E) return;
    var g = E.master.gain, now = E.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(state.muted ? 0 : MASTER_LEVEL, now);
  }

  function clamp01(v) { v = +v; return v > 1 ? 1 : v > 0 ? v : 0; }

  var Audio = {
    // Beim ersten Tipp/Tastendruck aufrufen (iOS braucht dafür eine Nutzergeste)
    init: function () {
      if (E) {
        if (E.ctx.state !== 'running') { try { E.ctx.resume(); } catch (err) { /* egal */ } }
        return true;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      var ctx;
      try { ctx = new AC(); } catch (err) { return false; }
      try {
        E = makeEngine(ctx);
      } catch (err) { E = null; return false; }
      applyMaster();
      try { if (ctx.state !== 'running') ctx.resume(); } catch (err) { /* egal */ }
      // Stiller Mini-Puffer schaltet ältere iOS-Versionen frei
      try {
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (err) { /* egal */ }
      return true;
    },

    // Musikstück starten; onEnd (optional) wird nach Einmal-Stücken aufgerufen
    music: function (name, onEnd) {
      if (!E) return;
      if (!SONGS[name]) { Audio.stopMusic(); return; }
      // gleiches Schleifenstück läuft schon: weiterlaufen lassen
      if (cur && cur.name === name && SONGS[name].loop && !cur.done) return;
      Audio.stopMusic();
      state.tempo = 1;
      cur = new Player(E, name, onEnd, E.ctx.currentTime + 0.05, true);
      cur.schedule(E.ctx.currentTime + LOOKAHEAD);
      startTimer();
    },

    stopMusic: function () {
      if (!E || !cur) return;
      cur.stop();
      cur = null;
      stopTimer();
    },

    // Name des laufenden Stücks (oder null)
    current: function () { return cur ? cur.name : null; },

    sfx: function (name) {
      if (!E || state.muted || !SFX[name]) return;
      var t = E.ctx.currentTime + 0.005;
      // gleiches Geräusch nicht öfter als alle 30 ms (gegen Lautstärke-Stau)
      if (lastSfx[name] !== undefined && t - lastSfx[name] < 0.03 && t >= lastSfx[name]) return;
      lastSfx[name] = t;
      try { SFX[name](E.kit, E.sfx, t); } catch (err) { /* nie das Spiel stören */ }
    },

    setMuted: function (b) {
      state.muted = !!b;
      applyMaster();
    },
    isMuted: function () { return state.muted; },

    setMusicVolume: function (v) {
      state.musicVol = clamp01(v);
      if (E) E.music.gain.setTargetAtTime(MUSIC_LEVEL * state.musicVol, E.ctx.currentTime, 0.02);
    },
    setSfxVolume: function (v) {
      state.sfxVol = clamp01(v);
      if (E) E.sfx.gain.setTargetAtTime(SFX_LEVEL * state.sfxVol, E.ctx.currentTime, 0.02);
    },

    suspend: function () {
      if (!E) return;
      try { var p = E.ctx.suspend(); if (p && p.catch) p.catch(function () {}); } catch (err) { /* egal */ }
    },
    resume: function () {
      if (!E) return;
      try { var p = E.ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (err) { /* egal */ }
    },

    // Tempo-Faktor (1 = normal), wirkt nahtlos auf das laufende Stück
    setTempo: function (f) {
      f = +f;
      if (!(f > 0.25 && f < 4)) f = 1;
      state.tempo = f;
      if (E && cur) cur.setTempo(f);
    },

    // ---- Hilfen zum Prüfen (z. B. mit OfflineAudioContext) ----
    _test: {
      songs: function () { return Object.keys(SONGS); },
      sfxNames: function () { return Object.keys(SFX); },
      engine: function () { return E; },
      info: function (name) {
        var c = compile(name);
        if (!c) return null;
        var s = c.song;
        return { name: name, bpm: s.bpm, bar: s.bar, key: s.key, loop: s.loop,
          beats: c.len, bars: c.len / s.bar, seconds: c.len * 60 / s.bpm, events: c.ev.length };
      },
      // Stück in einen beliebigen (Offline-)AudioContext einplanen
      // optional: ab Sekunde tempoAt mit Tempo-Faktor tempo weiter (prüft setTempo)
      renderMusic: function (ctx, name, seconds, tempoAt, tempo) {
        var eng = makeEngine(ctx);
        var p = new Player(eng, name, null, 0.02, false);
        if (tempoAt) { p.schedule(tempoAt); p.setTempo(tempo); }
        p.schedule(seconds);
        return p.done ? p.endT : seconds;
      },
      renderSfx: function (ctx, name, t) {
        var eng = makeEngine(ctx);
        SFX[name](eng.kit, eng.sfx, t || 0.01);
      },
      // Takte und Längen prüfen; gibt Liste von Problemen zurück
      check: function () {
        var probs = [];
        Object.keys(SONGS).forEach(function (name) {
          var s = SONGS[name];
          s.order.forEach(function (pn) {
            var sec = s.parts[pn], where = name + '.' + pn;
            if (!sec) { probs.push(where + ': Teil fehlt'); return; }
            var len = 0;
            tokens(sec.chords).forEach(function (tk) {
              if (!parseChord(tk.v)) probs.push(where + ': Akkord ' + tk.v);
              if (!(tk.d > 0)) probs.push(where + ': Akkorddauer ' + tk.v);
              len += tk.d;
            });
            if (Math.abs(len / s.bar - Math.round(len / s.bar)) > 1e-6) probs.push(where + ': Akkorde kein ganzer Takt');
            // Melodie taktweise prüfen
            var last = 1, sum = 0, total = 0, bar = 1;
            String(sec.lead || '').split(/\s+/).forEach(function (p) {
              if (!p) return;
              if (p === '|') {
                if (Math.abs(sum - s.bar) > 1e-6) probs.push(where + ': Takt ' + bar + ' hat ' + sum + ' Schläge');
                sum = 0; bar++; return;
              }
              var c = p.indexOf(':'), v = p;
              if (c >= 0) { v = p.slice(0, c); last = parseDur(p.slice(c + 1)); }
              if (!(last > 0)) probs.push(where + ': Dauer ' + p);
              if (v !== 'r') v.split('+').forEach(function (x) { if (isNaN(parsePitch(x))) probs.push(where + ': Ton ' + x); });
              sum += last; total += last;
            });
            if (sec.lead && Math.abs(sum - s.bar) > 1e-6) probs.push(where + ': letzter Takt hat ' + sum + ' Schläge');
            if (sec.lead && Math.abs(total - len) > 1e-6) probs.push(where + ': Melodie ' + total + ' statt ' + len);
            ['bass', 'harm', 'drums', 'fill'].forEach(function (key) {
              if (!sec[key]) return;
              var pl = 0;
              tokens(sec[key]).forEach(function (tk) {
                if (!(tk.d > 0)) probs.push(where + '.' + key + ': Dauer');
                pl += tk.d;
                if (key === 'bass' || key === 'harm') {
                  tk.v.split('+').forEach(function (r) {
                    if (r === 'r') return;
                    var x = resolveRef(r, parseChord('C'), 48, false);
                    if (!Array.isArray(x) && isNaN(x)) probs.push(where + '.' + key + ': ' + r);
                  });
                } else {
                  tk.v.split('+').forEach(function (r) { if (r.length !== 1 || 'rkshocmtxj'.indexOf(r) < 0) probs.push(where + '.' + key + ': ' + r); });
                }
              });
              if (key !== 'fill' && Math.abs((len / pl) - Math.round(len / pl)) > 1e-6 && Math.abs(pl - len) > 1e-6) {
                probs.push(where + '.' + key + ': Musterlänge ' + pl + ' passt nicht in ' + len);
              }
            });
          });
        });
        return probs;
      }
    }
  };

  SJB.Audio = Audio;
})();
