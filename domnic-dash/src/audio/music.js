// Musik-Sequencer: kompiliert die Track-Daten (tracks.js) und spielt sie mit präzisem Lookahead-Scheduling
// auf beliebigem BaseAudioContext ab (Echtzeit oder OfflineAudioContext für Tests).
// Zeitbasis: Schritt i liegt bei t0 + i * stepDur (keine aufsummierten Rundungsfehler → kein Drift).
import { SCALES, degSemi, wrapInto, parseChord, parseMelody, parseGrid, voicing } from './theory.js';
import { MonoVoice, PadSynth, VOICES, PADS } from './instruments.js';
import { getKit, getNoiseBuffer } from './dsp.js';
import { TRACKS } from './tracks.js';

export const TRACK_IDS = Object.keys(TRACKS);

const MIX = { kick: 0.8, snare: 0.75, clap: 0.6, hat: 0.6, ohat: 0.35, perc: 0.32, shaker: 0.3, crash: 0.28, tom: 0.35 };
const DRUM_KEYS = { k: 'kick', s: 'snare', c: 'clap', h: 'hat', o: 'ohat', p: 'perc', sh: 'shaker' };
const VEL = { X: 1.15, x: 0.9, o: 0.62, g: 0.38, h: 0.9, l: 0.9 };
const RATE = { h: 1.26, l: 0.8 };

// Fills: [Schritt-Offset, Instrument, Velocity, Tonhöhe]
const FILLS_SHORT = [
  [[0, 'snare', 0.6], [2, 'snare', 0.75], [3, 'snare', 0.9]],
  [[0, 'tom', 0.8, 1.5], [1, 'tom', 0.8, 1.25], [2, 'tom', 0.85, 1.0], [3, 'tom', 0.9, 0.8]],
  [[0, 'snare', 0.45], [1, 'snare', 0.55], [2, 'snare', 0.7], [3, 'snare', 0.9]],
  [[1, 'clap', 0.7], [2, 'snare', 0.8], [3, 'tom', 0.85, 0.85]],
];
const FILLS_LONG = [
  [[0, 'snare', 0.5], [2, 'snare', 0.6], [4, 'snare', 0.65], [5, 'snare', 0.7], [6, 'snare', 0.8], [7, 'snare', 1.0]],
  [[0, 'tom', 0.8, 1.5], [2, 'tom', 0.8, 1.5], [3, 'tom', 0.8, 1.25], [4, 'tom', 0.85, 1.25], [5, 'tom', 0.85, 1.0], [6, 'tom', 0.9, 0.8], [7, 'tom', 1.0, 0.8]],
  [[0, 'snare', 0.35], [1, 'snare', 0.42], [2, 'snare', 0.5], [3, 'snare', 0.58], [4, 'snare', 0.66], [5, 'snare', 0.75], [6, 'snare', 0.86], [7, 'snare', 1.0]],
  [[0, 'snare', 0.7], [3, 'snare', 0.7], [5, 'tom', 0.8, 1.4], [6, 'tom', 0.85, 1.1], [7, 'tom', 0.95, 0.85]],
];
const TOM_LONG = [1, 3], TOM_SHORT = [1, 3];
const IX_ARP = '0.1.2.1.0.1.2.1.';   // Intensitäts-Arp (feste Lage um G5, max. Quinte darüber)
const IX_BASE = 79;
const IX_SHAKER = 'xgxgxgxgxgxgxgxg';

const hash = (i) => { let x = (i * 2654435761) >>> 0; x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; return (x & 0xffff) / 65535; };

// ------------------------------------------------------------------ Compiler
const compiled = new Map();
export function compileTrack(id) {
  if (compiled.has(id)) return compiled.get(id);
  const T = TRACKS[id];
  if (!T) throw new Error('Unbekannter Musik-Track: ' + id);
  const scale = SCALES[T.scale];
  const errors = [];
  const secs = {};
  const mel = (str, bars, where) => {
    if (!str) return null;
    const m = parseMelody(str);
    if (!m.length || (bars * 16) % m.length) errors.push(`${id}/${where}: Melodielänge ${m.length} passt nicht zu ${bars} Takten`);
    const map = new Map();
    for (const e of m.events) map.set(e.step, e);
    return { ...m, map };
  };
  for (const name of T.form) {
    if (secs[name]) continue;
    const d = T.sections[name];
    if (!d) throw new Error(`${id}: Teil ${name} fehlt`);
    const bars = d.bars || 8;
    const chordBars = d.chords.map((e) => {
      const parts = e.trim().split(/\s+/);
      return parts.map((sym, k) => ({ start: Math.round((k * 16) / parts.length), ...parseChord(sym) }));
    });
    const drums = {};
    for (const k of Object.keys(d.drums || {})) {
      const p = d.drums[k].replace(/[\s|]/g, '');
      if (p.length % 16) errors.push(`${id}/${name}: Drum-Raster ${k} hat Länge ${p.length}`);
      drums[k] = p;
    }
    const grid = (s, w) => { if (!s) return null; const g = parseGrid(s); if (g.n % 16) errors.push(`${id}/${name}: Raster ${w} Länge ${g.n}`); return g; };
    secs[name] = {
      name, bars, chordBars, drums,
      bass: grid(d.bass, 'bass'), arp: grid(d.arp, 'arp'),
      pad: d.pad || null, padGrid: d.pad && d.pad !== 'sustain' ? grid(d.pad, 'pad') : null,
      lead: mel(d.lead, bars, name + '.lead'),
      lead2: d.lead2 ? { ...d.lead2, mel: d.lead2.mel ? mel(d.lead2.mel, bars, name + '.lead2') : null } : null,
      leadOct: d.leadOct || 0,
      crash: d.crash ?? true, riser: !!d.riser, fills: d.fills ?? true,
    };
  }
  const barMap = [];
  T.form.forEach((n, fi) => { const s = secs[n]; for (let b = 0; b < s.bars; b++) barMap.push({ sec: s, bar: b, formIdx: fi }); });
  const C = { id, ...T, scaleArr: scale, secs, barMap, totalBars: barMap.length, errors };
  compiled.set(id, C);
  return C;
}

function chordAt(sec, bar, st) {
  const list = sec.chordBars[bar % sec.chordBars.length];
  let c = list[0];
  for (let i = 1; i < list.length; i++) if (list[i].start <= st) c = list[i];
  return c;
}
function isChordStart(sec, bar, st) {
  const list = sec.chordBars[bar % sec.chordBars.length];
  for (const c of list) if (c.start === st) return true;
  return false;
}

export function trackInfo(id) {
  const C = compileTrack(id);
  return { id, title: C.title, bpm: C.bpm, bars: C.totalBars, seconds: (C.totalBars * 4 * 60) / C.bpm, scale: C.scale, errors: C.errors };
}

// ------------------------------------------------------------------ Ping-Pong-Delay
function makeDelay(ctx, dest, time, fb) {
  const input = ctx.createGain();
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
  const dl = ctx.createDelay(2), dr = ctx.createDelay(2);
  dl.delayTime.value = time; dr.delayTime.value = time;
  const fbl = ctx.createGain(), fbr = ctx.createGain(); fbl.gain.value = fb; fbr.gain.value = fb;
  const merger = ctx.createChannelMerger(2);
  const out = ctx.createGain(); out.gain.value = 0.55;
  input.connect(hp); hp.connect(lp); lp.connect(dl);
  dl.connect(merger, 0, 0); dl.connect(fbl); fbl.connect(dr);
  dr.connect(merger, 0, 1); dr.connect(fbr); fbr.connect(dl);
  merger.connect(out); out.connect(dest);
  return { input, out };
}

// ------------------------------------------------------------------ Player
/**
 * createTrackPlayer(ctx, dest, id, { reverb, startBar, solo })
 *  reverb: AudioNode (Hall-Eingang), startBar: ab Takt n starten (Tests), solo: nur eine Gruppe
 *  ('drums'|'bass'|'pad'|'lead'|'arp') hörbar – für Mix-Analysen.
 */
export function createTrackPlayer(ctx, dest, id, opts = {}) {
  const T = compileTrack(id);
  const stepDur = 60 / T.bpm / 4;
  const scale = T.scaleArr;
  const groove = T.groove || [0, 0];
  const offs = [0, groove[0] + groove[1] / 2, groove[1], groove[0] + groove[1] / 2].map((x) => x * stepDur);
  const startBar = opts.startBar || 0;
  const solo = opts.solo || null;
  const mix = { ...MIX, ...(T.mix || {}) };
  const tStart = Math.max(0, ctx.currentTime);

  const out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
  const level = ctx.createGain(); level.gain.value = T.level ?? 1; level.connect(out);
  const verbSend = ctx.createGain(); verbSend.gain.value = 1;
  if (opts.reverb) verbSend.connect(opts.reverb);
  const delay = makeDelay(ctx, level, (T.delay?.beats ?? 0.75) * 60 / T.bpm, T.delay?.fb ?? 0.3);
  // Instrumentengruppen mit Pegel (dB aus T.levels); Effekt-Sends liegen HINTER dem Gruppenpegel
  const SENDS = {};
  const grp = (name) => {
    const lv = (!solo || solo === name ? 1 : 0) * Math.pow(10, (T.levels?.[name] ?? 0) / 20);
    const g = ctx.createGain(); g.gain.value = lv; g.connect(level);
    const d = ctx.createGain(); d.gain.value = lv; d.connect(delay.input);
    const v = ctx.createGain(); v.gain.value = lv; v.connect(verbSend);
    SENDS[name] = { delay: d, verb: v };
    return g;
  };
  const G = { drums: grp('drums'), bass: grp('bass'), pad: grp('pad'), lead: grp('lead'), arp: grp('arp') };
  // Drum-Busse (Hats leicht rechts, Perkussion links)
  const pan = (g, p) => { if (!ctx.createStereoPanner) { const x = ctx.createGain(); x.connect(g); return x; } const sp = ctx.createStereoPanner(); sp.pan.value = p; sp.connect(g); return sp; };
  const drumBus = G.drums;
  const hatBus = pan(G.drums, 0.22), percBus = pan(G.drums, -0.28);
  const drumSend = ctx.createGain(); drumSend.gain.value = T.drumVerb ?? 0.3; drumSend.connect(SENDS.drums.verb);
  // Intensitäts-Ebene
  const ixBus = ctx.createGain(); ixBus.gain.value = 0; ixBus.connect(G.arp);
  const ixDrums = ctx.createGain(); ixDrums.gain.value = 0; ixDrums.connect(hatBus);
  const kit = getKit(ctx, T.kit);

  const voices = [];
  const mk = (preset, bus, sends) => { const v = new MonoVoice(ctx, bus, VOICES[preset], sends); v.start(tStart); voices.push(v); return v; };
  const lead = mk(T.inst.lead, G.lead, SENDS.lead);
  const lead2s = new Map();
  const lead2 = (name) => { if (!lead2s.has(name)) lead2s.set(name, mk(name, G.lead, SENDS.lead)); return lead2s.get(name); };
  const bass = mk(T.inst.bass, G.bass, SENDS.bass);
  const arp = mk(T.inst.arp, G.arp, SENDS.arp);
  const ixArp = mk(T.inst.ix || 'sparkle', ixBus, SENDS.arp);
  const padPreset = PADS[T.inst.pad];
  const pad = new PadSynth(ctx, G.pad, padPreset, SENDS.pad);
  pad.start(tStart);
  const padGateLen = (padPreset.gate?.len ?? 2) * stepDur;
  if (!padPreset.gate) pad.p.gate = { len: 2, depth: 1, decay: 0.1 };

  let t0 = 0, stepIdx = 0, running = false, intensity = 0, lastPadStyle = null;

  function hit(name, t, vel, rate = 1, bus = drumBus, send = false) {
    const buf = kit[name];
    if (!buf || (opts.drumOnly && opts.drumOnly !== name)) return;
    const src = ctx.createBufferSource(); src.buffer = buf;
    if (rate !== 1) src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = vel * (mix[name] ?? 0.3);
    src.connect(g); g.connect(bus);
    if (send) g.connect(drumSend);
    src.start(t);
  }

  function riser(t, dur) {
    const src = ctx.createBufferSource(); src.buffer = getNoiseBuffer(ctx); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.8;
    f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    src.connect(f); f.connect(g); g.connect(drumBus); g.connect(SENDS.drums.verb);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }

  function nextChord(bi) {
    const nb = T.barMap[(bi + 1) % T.totalBars];
    return chordAt(nb.sec, nb.bar, 0);
  }

  function scheduleStep(i, t) {
    const bi = (Math.floor(i / 16) + startBar) % T.totalBars;
    const st = i % 16;
    const { sec, bar, formIdx } = T.barMap[bi];
    const tt = t + offs[st % 4];
    const chord = chordAt(sec, bar, st);
    const pos = bar * 16 + st;
    const hum = 0.94 + hash(i) * 0.12;
    // Dauer in Sekunden zwischen geswingten Rasterpositionen
    const durOf = (len) => Math.max(0.02, len * stepDur + offs[(st + len) % 4] - offs[st % 4]);
    const beatAcc = st % 4 === 0 ? 1 : 0.86;

    // ---------------- Drums
    const fillKind = !sec.fills ? null : (bar === sec.bars - 1 || bar % 8 === 7) ? 'long' : bar % 4 === 3 ? 'short' : null;
    const fStart = fillKind === 'long' ? 8 : 12;
    const inFill = fillKind && st >= fStart;
    for (const key in sec.drums) {
      const pat = sec.drums[key];
      const ch = pat[pos % pat.length];
      if (ch === '.' || ch === undefined) continue;
      if (inFill && (key === 's' || key === 'c' || key === 'h' || key === 'o')) continue;
      if (inFill && key === 'k' && st !== fStart) continue;
      const name = DRUM_KEYS[key];
      const v = (VEL[ch] ?? 0.9) * (key === 'k' ? 1 : hum);
      const bus = key === 'h' || key === 'o' || key === 'sh' ? hatBus : key === 'p' ? percBus : drumBus;
      hit(name, tt, v, RATE[ch] ?? 1, bus, key === 's' || key === 'c');
      if (key === 'k' && T.duck) pad.duckAt(tt, T.duck);
    }
    if (inFill) {
      const set = fillKind === 'long' ? FILLS_LONG : FILLS_SHORT;
      let idx = (formIdx * 3 + Math.floor(bar / 4)) % set.length;
      if (T.fills === 'toms') { const tl = fillKind === 'long' ? TOM_LONG : TOM_SHORT; idx = tl[(formIdx + bar) % tl.length]; }
      for (const [o, inst, v, r] of set[idx]) if (fStart + o === st) hit(inst, tt, v * hum, r || 1, inst === 'tom' ? percBus : drumBus, inst !== 'tom');
    }
    if (st === 0 && bar === 0 && sec.crash && Object.keys(sec.drums).length) hit('crash', tt, 0.9, 1, hatBus, true);
    if (sec.riser && st === 0 && bar === sec.bars - 1) riser(tt, 16 * stepDur);

    // ---------------- Pad
    if (st === 0 && bar === 0 || lastPadStyle === null) {
      const style = sec.pad ? (sec.padGrid ? 'gate' : 'sustain') : 'off';
      if (style !== lastPadStyle || (st === 0 && bar === 0)) {
        if (style === 'off') pad.off(tt, 0.8);
        else if (style === 'sustain') pad.gate.gain.setTargetAtTime(1, tt, 0.03);
        else pad.gate.gain.setTargetAtTime(0, tt, 0.02);
        lastPadStyle = style;
      }
    }
    if (sec.pad) {
      if (isChordStart(sec, bar, st) || !pad.on) pad.chord(tt, voicing(T.key + chord.root, chord.tones, T.padCenter, 4), 1);
      if (sec.padGrid) {
        const cell = sec.padGrid.cells[pos % sec.padGrid.n];
        if (cell) pad.gateHit(tt, Math.min(durOf(cell.len) - 0.004, padGateLen), (cell.c === 'X' ? 1.1 : 0.95) * hum);
      }
    }

    // ---------------- Bass
    if (sec.bass) {
      const cell = sec.bass.cells[pos % sec.bass.n];
      if (cell) {
        const root = wrapInto(T.key + chord.root, T.bassLo);
        let m = root;
        switch (cell.c) {
          case 'R': m += 12; break;
          case 'f': m += 7; break;
          case 'F': m += 19; break;
          case 't': m += chord.tones[1]; break;
          case 's': m += chord.tones[3] ?? 10; break;
          case 'l': m -= 5; break;
          case 'o': m -= 12; break;
          case 'b': m += 1; break;
          case 'h': m += 3; break;
          case 'q': m += 5; break;
          case 'n': { const nr = wrapInto(T.key + nextChord(bi).root, T.bassLo); m = nr - 1; if (m < root - 6) m += 12; break; }
          default: break;
        }
        bass.note(tt, m, durOf(cell.len), beatAcc * hum);
      }
    }

    // ---------------- Arp
    const arpNote = (voice, grid, base, vel) => {
      const cell = grid.cells[pos % grid.n];
      if (!cell || !(cell.c >= '0' && cell.c <= '9')) return;
      const idx = +cell.c, n = chord.tones.length;
      const r = wrapInto(T.key + chord.root, base - 6);
      voice.note(tt, r + chord.tones[idx % n] + 12 * Math.floor(idx / n), durOf(cell.gap), vel);
    };
    if (sec.arp) arpNote(arp, sec.arp, T.arpBase, beatAcc * hum);
    if (intensity > 0.02) {
      arpNote(ixArp, ixArpGrid, IX_BASE, 0.8 * hum);
      const ch = IX_SHAKER[st];
      if (ch !== '.') hit('shaker', tt, VEL[ch] * hum, 1, ixDrums);
    }

    // ---------------- Lead + Gegenstimme
    const leadAt = (m) => { const p = pos % m.length; return m.map.get(p); };
    if (sec.lead) {
      const e = leadAt(sec.lead);
      if (e) lead.note(tt, T.key + sec.leadOct + degSemi(scale, e.deg) + e.acc, durOf(e.len), (st % 4 === 0 ? 1 : 0.9) * hum, e.glide, e.tieNext);
    }
    if (sec.lead2) {
      const l2 = sec.lead2, src = l2.mel || sec.lead;
      const e = src && leadAt(src);
      if (e) {
        const m = T.key + sec.leadOct + degSemi(scale, e.deg + (l2.degShift || 0)) + e.acc + (l2.oct || 0);
        lead2(l2.inst || T.inst.lead2).note(tt, m, durOf(e.len), (l2.gain ?? 0.8) * hum, e.glide, e.tieNext);
      }
    }
  }
  const ixArpGrid = parseGrid(IX_ARP);

  return {
    id, out, stepDur, bpm: T.bpm,
    get time() { return running ? (ctx.currentTime - t0) : 0; },
    start(t, fadeIn = 1) {
      t0 = t; stepIdx = 0; running = true;
      const g = out.gain;
      if (fadeIn > 0) { g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(1, t + fadeIn); } else g.setValueAtTime(1, t);
    },
    /** Plant alle Schritte bis tEnd. Nach Aussetzern (blockierter Main-Thread) wird im Raster nachgezogen. */
    schedule(tEnd) {
      if (!running) return;
      const now = ctx.currentTime;
      let tn = t0 + stepIdx * stepDur;
      if (tn < now - 0.03) { stepIdx += Math.ceil((now - tn) / stepDur); tn = t0 + stepIdx * stepDur; }
      while (tn < tEnd) {
        scheduleStep(stepIdx, tn);
        stepIdx++;
        tn = t0 + stepIdx * stepDur;
      }
    },
    setIntensity(v, t = ctx.currentTime) {
      intensity = v;
      const b = 1 + 0.9 * v;
      for (const vc of voices) vc.bright = b;
      pad.bright = 1 + 0.6 * v;
      ixBus.gain.setTargetAtTime(v * 0.9, t, 0.12);
      ixDrums.gain.setTargetAtTime(v, t, 0.12);
    },
    fadeOut(t, dur = 1) {
      for (const g of [out.gain, verbSend.gain]) {
        const v = g.value;
        g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.linearRampToValueAtTime(0, t + dur);
      }
    },
    stop(t) {
      running = false;
      for (const v of voices) v.stop(t);
      pad.stop(t);
    },
    dispose() {
      running = false;
      try { out.disconnect(); verbSend.disconnect(); } catch { /* */ }
    },
  };
}
