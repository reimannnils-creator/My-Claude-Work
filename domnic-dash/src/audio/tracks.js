// Eigene Kompositionen für Domnic Dash (alle Melodien/Riffs original für dieses Spiel geschrieben).
//
// Notation (siehe theory.js / music.js):
//  key      MIDI-Grundton der Melodie-Lage, scale = Modus. Akkorde in Stufen (I, vi7, bVII, Vsus4 …),
//           mehrere Akkorde in einem Takt durch Leerzeichen getrennt (teilen sich den Takt).
//  lead     Melodie in Skalenstufen: "<stufe>[#|b][~][.<16tel>]", r = Pause, Standardlänge 2 (Achtel).
//  bass     16tel-Raster relativ zum Akkord: r Grundton, R Oktave, f Quinte, F Quinte+8va, t Terz,
//           s Septime, l Unterquinte, o Unteroktave, b kl. Sekunde, h kl. Terz, q Quarte,
//           n chromatischer Annäherungston zum nächsten Akkord, '-' halten, '.' Pause.
//  arp      16tel-Raster mit Akkordton-Index (0 = Grundton, darüber Terz/Quinte/… und Oktaven).
//  drums    k Kick, s Snare, c Clap, h Hi-Hat, o offene Hat, p Perkussion, sh Shaker.
//           X Akzent, x normal, o mittel, g Ghost, h/l Perkussion höher/tiefer.
//  pad      'sustain' oder 16tel-Gate-Raster ('x' = Anschlag).
//  groove   [swing16 (Anteil 16tel), shuffle8 (in 16teln)]
//  Fills (Snare/Toms) automatisch im 4. Takt (kurz) und 8. Takt (lang), Becken zum Teilanfang.

const menuA = {
  bars: 8,
  chords: ['IM7', 'vi7', 'IVM7', 'Vsus4 V', 'IM7', 'iii7', 'IVM7', 'IV V'],
  drums: { k: 'x.......x.x.....', c: '....x.......x...', h: '..x...x...x...x.', p: '...........x..x.' },
  bass: 'r--.r-.fr--.R-f.',
  arp: '0..2..1.3..2..1.',
  pad: 'sustain',
  lead: '4.3 2.1 4.4 7.4 6.2 4.2 | 5.6 4.2 2.4 r.4 | 3.3 4.1 5.4 7.2 5.2 4.4 | 3.2 4.2 3.2 2.2 1.8 | ' +
        '4.3 2.1 4.4 9.4 7.2 6.2 | 6.6 4.2 2.4 r.4 | 5.3 4.1 3.4 5.2 7.2 9.4 | 8.6 7.2 6.4 4.4',
  crash: false,
};
const menuB = {
  bars: 8,
  chords: ['ii7', 'V', 'IM7', 'vi7', 'ii7', 'iii7', 'IVM7', 'Vsus4 V'],
  drums: { k: 'x.......x.x..x..', c: '....x.......x...', h: 'g.x.g.x.g.x.g.x.', p: '...x......x..x..', sh: 'gxgxgxgxgxgxgxgx' },
  bass: 'r-.r-.r.f-.fR-n.',
  arp: '0.2.3.2.4.3.2.1.',
  pad: 'sustain',
  lead: 'r.2 1.2 3.3 4.3 3.2 1.4 | r.2 1.2 2.3 4.3 6.2 4.4 | 7.6 6.2 4.8 | r.4 5.2 4.2 2.4 0.4 | ' +
        'r.2 8.2 7.3 8.3 7.2 5.4 | r.2 6.2 7.3 6.3 4.2 2.4 | 3.2 5.2 7.2 9.2 8.4 7.4 | 8.8 6.8',
};

const sunA = {
  bars: 8,
  chords: ['I', 'V', 'vi', 'IV', 'I', 'V', 'IV', 'IV V'],
  drums: { k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.', p: 'l..h..x.l..h..x.', sh: 'g.x.g.x.g.x.g.x.' },
  bass: 'r-.r-.R.r-.f-.R.',
  arp: null,
  pad: '..x...x...x...x.',
  lead: '7.3 4.3 5.2 7.3 9.3 r.2 | 8.3 6.3 4.2 8.3 6.1 4.2 r.2 | 9.3 7.3 4.2 7.2 8.2 9.4 | 10.3 9.3 7.2 5.6 r.2 | ' +
        '7.3 4.3 5.2 7.3 9.3 r.2 | 8.3 6.3 4.2 8.2 9.2 10.2 r.2 | 11.3 10.3 9.2 7.3 5.3 r.2 | 4.2 5.2 7.2 8.2 6.4 4.4',
  crash: false,
};
const sunB = {
  bars: 8,
  chords: ['IV', 'V', 'iii', 'vi', 'IV', 'V', 'I', 'Vsus4 V'],
  drums: { k: 'x...x...x...x...', c: '....x.......x...', h: 'g.g.g.g.g.g.g.g.', o: '..x...x...x...x.', p: 'l..h..x.l..h.hx.', sh: 'gxgggxgggxgggxgg' },
  bass: 'r-.R-.r.t-.f-.n.',
  arp: '0.1.2.3.4.3.2.1.',
  pad: '..x...x...x..x.x',
  lead: 'r.4 7.2 9.2 10.6 9.2 | 8.8 6.4 4.4 | r.4 6.2 8.2 9.6 8.2 | 7.8 5.4 4.4 | ' +
        'r.4 7.2 9.2 10.4 11.4 | 12.6 11.2 10.4 8.4 | 9.6 7.2 4.4 7.4 | 8.8 6.8',
};

const cryA = {
  bars: 8,
  chords: ['i', 'bVI', 'bIII', 'bVII', 'i', 'bVI', 'iv', 'V'],
  drums: { k: 'x.........x.....', s: '........x.......', h: '..x...x...x...xg', p: '...x.......x....' },
  bass: 'r-------r-----n.',
  arp: '0.2.4.2.5.4.2.4.',
  pad: 'sustain',
  lead: '7.6 6.2 4.4 2.4 | r.2 2.2 4.2 5.6 4.2 2.2 | 6.6 4.2 2.4 1.4 | 1.8 3.4 1.4 | ' +
        '7.6 9.2 8.4 7.4 | 6.3 7.3 6.2 4.8 | 5.6 4.2 3.4 2.4 | 4.4 6#.4 8.8',
  crash: false,
};
const cryB = {
  bars: 8,
  chords: ['iv', 'bVI', 'bVII', 'i', 'iv', 'bVI', 'Vsus4 V', 'V'],
  drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'xgxgxgxgxgxgxg.g', o: '..............x.', p: '..........x.....' },
  bass: 'r-.r-.r-r-.r-.R-',
  arp: '0243524302435243',
  pad: 'sustain',
  lead: 'r.4 3.2 5.2 7.4 8.4 | 9.6 8.2 7.4 4.4 | 8.6 7.2 6.4 3.4 | 4.12 r.4 | ' +
        'r.2 10.2 9.2 8.2 7.4 5.4 | 7.6 4.2 5.4 2.4 | 7.8 6#.8 | 4.4 6#.4 8.4 11.4',
};

const neonA = {
  bars: 8,
  chords: ['i', 'bVI', 'bIII', 'bVII'],
  drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
  bass: 'r-R-r-R-r-R-r-R-',
  arp: '0.1.2.3.2.1.2.3.',
  pad: 'sustain',
  lead: '4.3 7.3 4.2 9.4 7.4 | 5.3 9.3 5.2 9.2 10.2 9.4 | 4.3 9.3 4.2 11.4 9.4 | 6.3 8.3 10.2 8.8 | ' +
        '4.3 7.3 4.2 9.2 11.2 10.4 | 11.6 9.2 7.4 5.4 | 4.2 6.2 7.2 9.2 11.4 9.4 | 8.8 10.4 13.4',
  crash: false,
};
const neonB = {
  bars: 8,
  chords: ['iv', 'bVI', 'bVII', 'i', 'iv', 'bVI', 'bVII', 'bVII'],
  drums: { k: 'x...x...x...x...', s: '....x.......x...', c: '....x.......x...', h: 'xg.gxg.gxg.gxg.g', o: '..x...x...x...x.' },
  bass: 'rRrRrRrRrRrRrRrR',
  arp: '0123210123432101',
  pad: 'sustain',
  lead: '10.6 9.2 7.4 5.4 | 7.3 9.3 7.2 5.4 4.4 | 6.3 8.3 10.2 11.4 10.4 | 9.8 7.8 | ' +
        '10.3 12.3 10.2 9.4 7.4 | 9.3 11.3 12.2 14.8 | 13.6 12.2 11.4 10.4 | 8.6 10.2 11.8',
};

const emberA = {
  bars: 8,
  chords: ['i', 'i', 'bII', 'i', 'i', 'i', 'bVII', 'bII'],
  drums: { k: 'x...x...x...x.x.', s: '....x.......x...', h: 'xgxgxgxgxgxgxgxg', p: '...x..x....x..x.' },
  bass: 'rrRr-rbrrrRr-rfh',
  arp: null,
  pad: null,
  lead: '7.2 7.1 6.1 7.2 4.2 5.2 4.2 2.4 | 7.2 7.1 6.1 7.2 9.2 8.4 7.4 | 8.2 8.1 7.1 8.2 5.2 6.2 5.2 3.4 | 7.8 r.4 4.4 | ' +
        '7.2 7.1 6.1 7.2 4.2 5.2 4.2 2.4 | 7.2 7.1 6.1 7.2 9.2 11.4 9.4 | 6.2 6.1 5.1 6.2 4.2 6.2 9.6 | 8.4 7.4 5.4 4.4',
  crash: false,
};
const emberB = {
  bars: 8,
  chords: ['bVI', 'bVII', 'i', 'i', 'bVI', 'bVII', 'bII', 'bII'],
  drums: { k: 'x...x...x...x...', s: '....x.......x...', c: '....x..x....x...', h: 'xg.gxg.gxg.gxg.g', o: '..x...x...x...x.', p: '.x....x..x....x.' },
  bass: 'r.rr.rr.r.rr.R.n',
  arp: '0.0.2.0.3.0.2.0.',
  pad: 'x..x..x...x..x..',
  lead: '5.6 7.2 9.8 | 10.6 9.2 6.8 | 7.4 9.4 11.4 9.4 | 7.12 r.4 | ' +
        '12.6 11.2 9.8 | 10.6 9.2 10.8 | 8.4 10.4 12.8 | 12.4 10.4 8.4 7.4',
};

const cloudA = {
  bars: 8,
  chords: ['IM7', 'II', 'IM7', 'II', 'vi7', 'iii7', 'IVM7', 'V'],
  drums: { k: 'x.......x.......', c: '....x.......x...', h: '..x...x...x...x.', sh: 'g.x.g.x.g.x.g.x.' },
  bass: 'r-----r-f---R---',
  arp: '0.1.2.3.4.3.2.1.',
  pad: 'sustain',
  lead: '7.4 6.2 4.2 2.8 | 3.4 4.2 5.2 8.8 | 9.4 8.2 7.2 6.8 | 5.6 3.2 1.8 | ' +
        'r.2 5.2 7.2 9.2 8.4 7.4 | 6.6 4.2 2.8 | 3b.4 5.4 7.4 9.4 | 8.8 6.4 4.4',
  crash: false,
};
const cloudB = {
  bars: 8,
  chords: ['IVM7', 'V', 'iii7', 'vi7', 'IVM7', 'V', 'IM7', 'II'],
  drums: { k: 'x...x...x...x...', c: '....x.......x...', h: 'g.x.g.x.g.x.g...', o: '..............x.', sh: 'gggxgggxgggxgggx' },
  bass: 'r--r--r-f--f--R-',
  arp: '0123432101234321',
  pad: 'sustain',
  lead: '9.6 7.2 5.8 | 8.6 6.2 4.8 | r.4 6.2 7.2 8.4 9.4 | 7.8 r.4 5.4 | ' +
        'r.2 7.2 9.2 12.2 11.4 9.4 | 11.6 8.2 6.8 | 6.4 7.4 9.4 11.4 | 10.12 r.4',
};

const frostA = {
  bars: 8,
  chords: ['i', 'bVII', 'bVI', 'bVII', 'i', 'bVII', 'bVI', 'V'],
  drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'xgxgxgxgxgxgxgxg', p: '..............x.' },
  bass: 'r-.r-.r.r-.R-.f.',
  arp: '0.2.4.2.5.4.2.4.',
  pad: 'sustain',
  lead: '7.2 4.2 2.2 4.2 7.2 9.2 8.4 | 6.2 4.2 1.2 4.2 6.2 8.2 7.4 | 5.2 2.2 0.2 2.2 5.2 7.2 6.4 | 6.8 8.4 r.4 | ' +
        '7.2 4.2 2.2 4.2 7.2 9.2 8.4 | 6.2 4.2 1.2 4.2 6.2 8.2 10.4 | 9.4 7.4 5.4 4.4 | 4.4 6#.4 8.8',
  crash: false,
};
const frostB = {
  bars: 8,
  chords: ['bIII', 'bVII', 'iv', 'i', 'bIII', 'bVII', 'bVI', 'V'],
  drums: { k: 'x...x...x...x...', s: '....x.......x...', c: '....x.......x...', h: 'xg.gxg.gxg.gxg.g', o: '..x...x...x...x.', p: '...x.......x....' },
  bass: 'rrR.rrR.rrR.rfR.',
  arp: '0242524202425242',
  pad: 'sustain',
  lead: '9.6 7.2 4.8 | 8.6 6.2 3.8 | 7.6 5.2 3.8 | 4.6 2.2 4.8 | ' +
        '11.6 9.2 7.8 | 10.6 8.2 6.8 | 9.4 7.4 5.4 4.4 | 8.4 6#.4 4.8',
};

const bossA = {
  bars: 8,
  chords: ['i', 'i', 'bVI', 'V', 'i', 'i', 'iv', 'V'],
  drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'xgxgxgxgxgxgxgxg', p: '..........x.....' },
  bass: 'r.rrr.rrr.rrr.rr',
  arp: '0120120120120120',
  pad: 'x.....x.....x...',
  lead: '7.4 6.2 7.2 4.4 2.4 | 3.2 4.2 5.2 4.2 2.4 0.4 | 5.4 4.2 5.2 7.4 9.4 | 8.4 7.2 6.2 4.8 | ' +
        '7.4 6.2 7.2 9.4 11.4 | 10.2 11.2 12.2 11.2 9.4 7.4 | 10.4 9.2 10.2 12.4 10.4 | 13.4 11.4 8.4 6.4',
};
const bossB = {
  bars: 8,
  chords: ['bVI', 'bVII', 'i', 'i', 'bII', 'bII', 'V', 'V'],
  drums: { k: 'x...x...x...x.xx', s: '....x.......x...', c: '....x.......x..x', h: 'XgxgXgxgXgxgXgxg', p: '......x.......x.' },
  bass: 'rrRrrrRrrrRrrfRf',
  arp: '0123012301230123',
  pad: 'sustain',
  lead: '9.8 7.4 5.4 | 8.8 6b.4 3.4 | 7.12 r.4 | r.4 4.2 6.2 7.2 9.2 11.4 | ' +
        '8b.8 12.4 10.4 | 12.4 11.4 8b.8 | 13.8 11.4 8.4 | 6.4 8.4 11.4 13.4',
};

const resA = {
  bars: 8,
  chords: ['IM7', 'vi7', 'ii7', 'V7sus4', 'IM7', 'iii7', 'IVM7', 'iv'],
  drums: { k: 'x.........x.....', s: '........x.......', h: 'g.x.g.x.g.x.g.x.' },
  bass: 'r-----.fr-----.f',
  arp: null,
  pad: '..x...x....x..x.',
  lead: '9.6 8.2 6.8 | r.4 5.2 7.2 9.4 8.4 | 8.6 7.2 3.8 | 7.8 r.4 8.4 | ' +
        '9.4 11.4 13.8 | 12.6 11.2 9.8 | 10.6 9.2 7.8 | 10.4 7.4 5b.8',
  crash: false,
  fills: false,
};
const resB = {
  bars: 8,
  chords: ['IVM7', 'V', 'iii7', 'vi7', 'ii7', 'V', 'IM7', 'IM7'],
  drums: { k: 'x.......x.x.....', s: '........x.......', h: 'g.x.g.x.g.xgg.x.', p: '...x.......x....' },
  bass: 'r-----.fr---.r-n',
  arp: '0.2.1.3.2.4.3.2.',
  pad: '..x...x....x..x.',
  lead: 'r.2 7.2 9.2 10.2 12.8 | 12.6 11.2 8.8 | 11.4 9.4 8.4 6.4 | 7.8 r.4 5.4 | ' +
        'r.4 3.2 5.2 7.2 8.6 | 9.4 8.4 6.8 | 7.12 r.4 | r.8 4.2 6.2 7.4',
  crash: false,
  fills: false,
};

export const TRACKS = {
  menu: {
    title: 'Willkommen an Bord', bpm: 120, groove: [0, 0.25], key: 62, scale: 'major',
    bassLo: 33, padCenter: 64, arpBase: 72, level: 1,
    levels: { drums: -6.2, bass: -9.8, pad: 0.7, lead: -4.5, arp: -3.4 },
    inst: { lead: 'bellLead', lead2: 'bell', arp: 'marimba', bass: 'roundBass', pad: 'warmPad', ix: 'sparkle' },
    mix: { hat: 0.65 },
    kit: { kick: { f0: 130, f1: 50, decay: 0.3, click: 0.2 }, clap: { bp: 1400, decay: 0.14 }, perc: { type: 'rim', f: 1800 }, hat: { decay: 0.04 } },
    duck: 0.25, delay: { beats: 0.75, fb: 0.32 }, drumVerb: 0.25,
    sections: {
      A: menuA, B: menuB,
      A2: { ...menuA, drums: menuB.drums, arp: '0.2.1.3.2.4.3.2.', lead2: { degShift: 7, gain: 0.8 }, crash: true },
      B2: { ...menuB, lead2: { degShift: -2, inst: 'marimba', gain: 0.85 }, riser: true },
    },
    form: ['A', 'B', 'A2', 'B2'],
  },

  sunreef: {
    title: 'Lagunenlauf', bpm: 128, groove: [0.1, 0], key: 55, scale: 'major',
    bassLo: 31, padCenter: 60, arpBase: 72, level: 1,
    levels: { drums: -5.4, bass: -4.4, pad: 6.7, lead: 1.9, arp: -4.7 },
    inst: { lead: 'steel', lead2: 'marimba', arp: 'marimba', bass: 'popBass', pad: 'pluckPad', ix: 'sparkle' },
    mix: { hat: 0.5, ohat: 0.4, perc: 0.26 },
    kit: { kick: { f0: 160, f1: 52, decay: 0.27, click: 0.3 }, clap: { bp: 1500, decay: 0.15 }, perc: { type: 'conga', f: 260, decay: 0.16 }, shaker: { decay: 0.05 }, ohat: { decay: 0.2 } },
    duck: 0.35, delay: { beats: 0.75, fb: 0.3 }, drumVerb: 0.2,
    sections: {
      A: sunA, B: sunB,
      A2: { ...sunA, drums: sunB.drums, arp: '0.2.1.3.2.4.3.2.', lead2: { degShift: -2, gain: 0.9 }, crash: true },
      B2: { ...sunB, lead2: { degShift: 7, inst: 'bell', gain: 0.7 }, riser: true },
    },
    form: ['A', 'B', 'A2', 'B2'],
  },

  crystal: {
    title: 'Echo der Kristalle', bpm: 130, groove: [0, 0], key: 64, scale: 'minor',
    bassLo: 31, padCenter: 62, arpBase: 67, level: 1,
    levels: { drums: -6.6, bass: -9.9, pad: 1.5, lead: 0.6, arp: -1.7 },
    inst: { lead: 'glass', lead2: 'bell', arp: 'crystalBell', bass: 'subBass', pad: 'darkPad', ix: 'sparkle' },
    mix: { hat: 0.55, ohat: 0.35 },
    kit: { kick: { f0: 120, f1: 42, decay: 0.42, click: 0.25 }, snare: { tone: 180, noise: 0.22, hp: 1200 }, perc: { type: 'rim', f: 2100, decay: 0.04 }, hat: { decay: 0.035, bright: 1.15 } },
    duck: 0.3, delay: { beats: 0.75, fb: 0.4 }, drumVerb: 0.45,
    sections: {
      A: cryA, B: cryB,
      A2: { ...cryA, drums: cryB.drums, bass: cryB.bass, lead2: { degShift: 7, gain: 0.7 }, crash: true },
      B2: { ...cryB, arp: '0.2.4.5.4.2.4.3.', lead2: { degShift: -2, gain: 0.6 }, riser: true },
    },
    form: ['A', 'B', 'A2', 'B2'],
  },

  neon: {
    title: 'Mitternachtsboulevard', bpm: 140, groove: [0, 0], key: 57, scale: 'minor',
    bassLo: 33, padCenter: 64, arpBase: 69, level: 1,
    levels: { drums: -9.8, bass: -0.3, pad: 2.6, lead: 4.7, arp: 5.4 },
    inst: { lead: 'sawLead', lead2: 'pulseLead', arp: 'synthArp', bass: 'sawBass', pad: 'bigPad', ix: 'sparkle' },
    mix: { snare: 0.9, hat: 0.85, ohat: 0.45 },
    kit: { kick: { f0: 170, f1: 50, decay: 0.28, click: 0.4, drive: 0.25 }, snare: { tone: 200, noise: 0.24, hp: 1100, mix: 0.8 }, clap: { bp: 1150, decay: 0.2 }, hat: { decay: 0.03 }, ohat: { decay: 0.22 } },
    duck: 0.4, delay: { beats: 0.75, fb: 0.38 }, drumVerb: 0.5,
    sections: {
      A: neonA, B: neonB,
      A2: { ...neonA, bass: neonB.bass, drums: neonB.drums, arp: neonB.arp, lead2: { degShift: 7, gain: 0.5 }, crash: true },
      B2: { ...neonB, lead2: { degShift: -2, gain: 0.5 }, riser: true },
    },
    form: ['A', 'B', 'A2', 'B2'],
  },

  ember: {
    title: 'Schmelzwerk', bpm: 150, groove: [0, 0], key: 62, scale: 'phrygian',
    bassLo: 33, padCenter: 60, arpBase: 74, level: 1,
    levels: { drums: -9.2, bass: 0.5, pad: 4.7, lead: -1.0, arp: 4.9 },
    inst: { lead: 'squareLead', lead2: 'brassLead', arp: 'metalPluck', bass: 'distBass', pad: 'ironPad', ix: 'sparkle' },
    mix: { kick: 0.5, snare: 0.42, hat: 0.8, ohat: 0.6, tom: 0.5 },
    kit: { kick: { f0: 180, f1: 45, decay: 0.26, click: 0.5, drive: 0.4 }, snare: { tone: 165, noise: 0.15, hp: 1600, mix: 0.7, drive: 0.5 }, clap: { bp: 1800, decay: 0.12 }, hat: { decay: 0.025, bright: 0.9 }, ohat: { decay: 0.15, bright: 0.9 }, perc: { type: 'clang', f: 520, decay: 0.22 } },
    duck: 0.3, delay: { beats: 0.5, fb: 0.3 }, drumVerb: 0.25, fills: 'toms',
    sections: {
      A: emberA, B: emberB,
      A2: { ...emberA, drums: emberB.drums, arp: '0.0.2.0.3.0.2.0.', pad: 'x.....x.....x...', lead2: { degShift: -7, gain: 0.6 }, crash: true },
      B2: { ...emberB, lead2: { degShift: -2, gain: 0.55 }, riser: true },
    },
    form: ['A', 'B', 'A2', 'B2'],
  },

  cloud: {
    title: 'Über den Wolken', bpm: 124, groove: [0, 0.3], key: 65, scale: 'lydian',
    bassLo: 31, padCenter: 65, arpBase: 72, level: 1,
    levels: { drums: -8.0, bass: -10.7, pad: -0.7, lead: -4.8, arp: -1.8 },
    inst: { lead: 'flute', lead2: 'bell', arp: 'harp', bass: 'sineBass', pad: 'airPad', ix: 'sparkle' },
    mix: { clap: 0.4, hat: 0.65, ohat: 0.35 },
    kit: { kick: { f0: 115, f1: 48, decay: 0.34, click: 0.12 }, snare: { tone: 230, noise: 0.13, mix: 0.6 }, clap: { bp: 1300, decay: 0.18 }, hat: { decay: 0.03, bright: 1.1 }, ohat: { decay: 0.3 }, perc: { type: 'rim', f: 1600 }, shaker: { decay: 0.07 } },
    duck: 0.5, delay: { beats: 0.75, fb: 0.42 }, drumVerb: 0.5,
    sections: {
      A: cloudA, B: cloudB,
      A2: { ...cloudA, drums: cloudB.drums, lead2: { degShift: 7, gain: 0.5 }, crash: true },
      B2: { ...cloudB, lead2: { degShift: -2, gain: 0.6 }, riser: true },
    },
    form: ['A', 'B', 'A2', 'B2'],
  },

  frost: {
    title: 'Polarlicht', bpm: 136, groove: [0.06, 0], key: 59, scale: 'minor',
    bassLo: 31, padCenter: 60, arpBase: 74, level: 1,
    levels: { drums: -7.2, bass: -0.4, pad: 0.2, lead: 4.8, arp: 1.8 },
    inst: { lead: 'pulseLead', lead2: 'iceBell', arp: 'iceBell', bass: 'pluckBass', pad: 'icePad', ix: 'sparkle' },
    mix: { hat: 0.7, ohat: 0.45 },
    kit: { kick: { f0: 155, f1: 50, decay: 0.24, click: 0.35 }, snare: { tone: 225, noise: 0.15, hp: 2000, mix: 0.8 }, hat: { decay: 0.03, bright: 1.25 }, ohat: { decay: 0.24, bright: 1.2 }, perc: { type: 'rim', f: 2300, decay: 0.035 } },
    duck: 0.3, delay: { beats: 0.75, fb: 0.4 }, drumVerb: 0.35,
    sections: {
      A: frostA, B: frostB,
      A2: { ...frostA, drums: frostB.drums, bass: frostB.bass, lead2: { degShift: 7, gain: 0.8 }, crash: true },
      B2: { ...frostB, lead2: { degShift: -2, gain: 0.7 }, riser: true },
    },
    form: ['A', 'B', 'A2', 'B2'],
  },

  boss: {
    title: 'VEKTOR erwacht', bpm: 160, groove: [0, 0], key: 60, scale: 'harmonic',
    bassLo: 31, padCenter: 62, arpBase: 72, level: 1,
    levels: { drums: -8.9, bass: 1.3, pad: -0.7, lead: 4.9, arp: 8.3 },
    inst: { lead: 'brassLead', lead2: 'squareLead', arp: 'bossArp', bass: 'bossBass', pad: 'brassPad', ix: 'sparkle' },
    mix: { kick: 0.55, snare: 0.5, hat: 0.65, ohat: 0.45, crash: 0.35, tom: 0.5 },
    kit: { kick: { f0: 175, f1: 45, decay: 0.28, click: 0.45, drive: 0.3 }, snare: { tone: 180, noise: 0.2, mix: 0.8, drive: 0.3 }, clap: { bp: 1200, decay: 0.16 }, hat: { decay: 0.028 }, ohat: { decay: 0.2 }, tom: { f: 110 }, perc: { type: 'clang', f: 440, decay: 0.25 }, crash: { decay: 1.5 } },
    duck: 0.2, delay: { beats: 0.5, fb: 0.25 }, drumVerb: 0.35, fills: 'toms',
    sections: {
      A: bossA, B: bossB,
      A2: { ...bossA, bass: bossB.bass, drums: bossB.drums, lead2: { degShift: -2, gain: 0.6 } },
      B2: { ...bossB, lead2: { degShift: -7, gain: 0.55 }, riser: true },
    },
    form: ['A', 'B', 'A2', 'B2'],
  },

  results: {
    title: 'Atempause', bpm: 120, groove: [0, 0.45], key: 58, scale: 'major',
    bassLo: 31, padCenter: 63, arpBase: 70, level: 1,
    levels: { drums: -8.8, bass: -10.0, pad: 0.8, lead: -3.5, arp: 0.0 },
    inst: { lead: 'vibes', lead2: 'bell', arp: 'harp', bass: 'softBass', pad: 'keys', ix: 'sparkle' },
    mix: { hat: 0.55 },
    kit: { kick: { f0: 105, f1: 45, decay: 0.3, click: 0.1 }, snare: { tone: 210, noise: 0.2, mix: 0.7, hp: 1800 }, hat: { decay: 0.035, bright: 0.85 }, perc: { type: 'rim', f: 1500, decay: 0.05 }, shaker: { decay: 0.08 } },
    duck: 0, delay: { beats: 0.75, fb: 0.35 }, drumVerb: 0.45,
    sections: { A: resA, B: resB },
    form: ['A', 'B'],
  },
};
