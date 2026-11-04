// Domnic Dash – Audio-Engine (WebAudio, komplett prozedural, keine Audiodateien).
// API (ARCHITECTURE.md): createAudio(save) → { unlock, sfx, music, setVolumes, setIntensity, setPaused, update }
//
// Signalfluss:
//   Musik-Tracks → musicBus → Ton-Filter (Intensität) → Pause-Tiefpass → Pause-Gain → Duck → musicVol ┐
//   Hall (Faltung, geteilt) ─┘                                                                         ├→ master → Kompressor → Limiter → Ausgang
//   SFX (vorgerenderte Buffer) → sfxGame (in Pause stumm) / sfxUI → sfxVol ───────────────────────────┘
import { SFX, SFX_NAMES, synthSfx, renderSfx, finishBuffer, quantizePitch, startRendering } from './sfx.js';
import { createTrackPlayer, compileTrack, TRACK_IDS, trackInfo } from './music.js';
import { getReverbBuffer } from './dsp.js';

const LOOKAHEAD = 0.2;     // s Vorausplanung
const TICK_MS = 25;        // Scheduler-Intervall
const XFADE = 1.0;         // Überblendzeit Musik
const MUSIC_TRIM = 0.6, SFX_TRIM = 1.0;  // Musik ~2 dB unter den SFX (Standard-Lautstärken)
const MAX_VOICES = 28;
const TONE_BASE = 13000;  // Musik-Tiefpass bei Intensität 0 (öffnet bis ~21 kHz)

const clamp01 = (v, d) => { const x = Number(v); return Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : d; };
const volCurve = (v) => (v <= 0 ? 0 : Math.pow(v, 1.6));

export { TRACK_IDS, SFX_NAMES, trackInfo };

/** Baut die Master-Kette auf einem beliebigen BaseAudioContext (auch Offline für Tests). */
export function buildGraph(ctx, { musicVol = 1, sfxVol = 1 } = {}) {
  const N = {};
  N.out = ctx.createGain(); N.out.gain.value = 1; N.out.connect(ctx.destination);
  N.limiter = ctx.createDynamicsCompressor();
  N.limiter.threshold.value = -3; N.limiter.knee.value = 0; N.limiter.ratio.value = 20;
  N.limiter.attack.value = 0.001; N.limiter.release.value = 0.08;
  N.limiter.connect(N.out);
  N.comp = ctx.createDynamicsCompressor();
  N.comp.threshold.value = -14; N.comp.knee.value = 8; N.comp.ratio.value = 2.5;
  N.comp.attack.value = 0.006; N.comp.release.value = 0.2;
  N.comp.connect(N.limiter);
  N.master = ctx.createGain(); N.master.gain.value = 0.82; N.master.connect(N.comp);

  N.musicVol = ctx.createGain(); N.musicVol.gain.value = musicVol; N.musicVol.connect(N.master);
  N.duck = ctx.createGain(); N.duck.gain.value = 1; N.duck.connect(N.musicVol);
  N.pauseGain = ctx.createGain(); N.pauseGain.gain.value = 1; N.pauseGain.connect(N.duck);
  N.pauseLP = ctx.createBiquadFilter(); N.pauseLP.type = 'lowpass'; N.pauseLP.frequency.value = 20000; N.pauseLP.Q.value = 0.9;
  N.pauseLP.connect(N.pauseGain);
  N.toneLP = ctx.createBiquadFilter(); N.toneLP.type = 'lowpass'; N.toneLP.frequency.value = TONE_BASE; N.toneLP.Q.value = 0.707;
  N.toneLP.connect(N.pauseLP);
  N.musicBus = ctx.createGain(); N.musicBus.gain.value = 1; N.musicBus.connect(N.toneLP);
  N.reverb = ctx.createConvolver(); N.reverb.buffer = getReverbBuffer(ctx, 2.4, 0.5);
  N.reverbRet = ctx.createGain(); N.reverbRet.gain.value = 0.3;
  N.reverb.connect(N.reverbRet); N.reverbRet.connect(N.musicBus);

  N.sfxVol = ctx.createGain(); N.sfxVol.gain.value = sfxVol; N.sfxVol.connect(N.master);
  N.sfxBus = ctx.createGain(); N.sfxBus.connect(N.sfxVol);
  N.sfxGame = ctx.createGain(); N.sfxGame.connect(N.sfxBus);
  N.sfxUI = ctx.createGain(); N.sfxUI.connect(N.sfxBus);
  return N;
}

/** Offline-Rendering einiger Takte eines Tracks inkl. Master-Kette (für Selbsttest/Analysen). */
export async function renderMusic(id, { bars = 8, startBar = 0, sr = 44100, solo = null, drumOnly = null, intensity = 0, master = true } = {}) {
  const C = compileTrack(id);
  const len = (bars * 4 * 60) / C.bpm;
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  const ctx = new OAC(2, Math.ceil((len + 0.8) * sr), sr);
  const N = buildGraph(ctx, { musicVol: 1 });
  if (!master) { N.master.disconnect(); N.master.connect(ctx.destination); }
  const p = createTrackPlayer(ctx, N.musicBus, id, { reverb: N.reverb, startBar, solo, drumOnly });
  p.setIntensity(intensity, 0);
  N.toneLP.frequency.value = TONE_BASE * Math.pow(1.6, intensity);
  p.start(0, 0);
  p.schedule(len);
  p.fadeOut(len, 0.05);
  return startRendering(ctx);
}

export function createAudio(save) {
  const st = (save && save.data && save.data.settings) || {};
  let volMusic = clamp01(st.musicVolume, 0.6), volSfx = clamp01(st.sfxVolume, 0.8);
  let ctx = null, N = null, unlocked = false, broken = false;
  let timer = null;
  const players = [];              // { player, id, dieAt }
  let current = null, wanted = null;
  let intensity = 0, paused = false;
  const buffers = new Map();
  const voices = [];               // { name, cat, g, src, end, t }
  const lastPlay = new Map();
  let warned = false;
  const warn = (e) => { if (!warned) { warned = true; console.warn('[audio]', e); } };

  function ensureCtx() {
    if (ctx || broken) return ctx;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) { broken = true; return null; }
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch { try { ctx = new AC(); } catch (e) { broken = true; warn(e); return null; } }
    N = buildGraph(ctx, { musicVol: volCurve(volMusic) * MUSIC_TRIM, sfxVol: volCurve(volSfx) * SFX_TRIM });
    applyPause(true);
    timer = setInterval(tick, TICK_MS);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) ctx.suspend().catch(() => {});
        else if (unlocked) ctx.resume().catch(() => {});
      });
    }
    prerender();
    return ctx;
  }

  async function prerender() {
    const sr = ctx.sampleRate;
    const names = [...SFX_NAMES].sort((a, b) => (SFX[a].prio ?? 5) - (SFX[b].prio ?? 5));
    let i = 0;
    const worker = async () => {
      while (i < names.length) {
        const n = names[i++];
        try { buffers.set(n, finishBuffer(ctx, await renderSfx(n, sr))); } catch (e) { warn(e); }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }

  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime, horizon = now + LOOKAHEAD;
    for (let i = players.length - 1; i >= 0; i--) {
      const e = players[i];
      if (e.dieAt && now > e.dieAt) {
        try { e.player.stop(now + 0.02); e.player.dispose(); } catch { /* */ }
        players.splice(i, 1);
        continue;
      }
      try { e.player.schedule(e.dieAt ? Math.min(horizon, e.dieAt) : horizon); } catch (err) { warn(err); }
    }
  }

  function switchMusic(id) {
    const now = ctx.currentTime;
    const had = !!current;
    if (current) { current.player.fadeOut(now, XFADE); current.dieAt = now + XFADE + 0.1; current = null; }
    if (!id) return;
    const player = createTrackPlayer(ctx, N.musicBus, id, { reverb: N.reverb });
    player.setIntensity(intensity, now);
    player.start(now + (had ? 0.3 : 0.05), had ? 0.9 : 1.2);
    current = { player, id, dieAt: 0 };
    players.push(current);
    player.schedule(now + LOOKAHEAD);
  }

  function applyPause(instant = false) {
    if (!N) return;
    const now = ctx.currentTime, k = instant ? 0.001 : 1;
    N.pauseLP.frequency.setTargetAtTime(paused ? 650 : 20000, now, (paused ? 0.06 : 0.12) * k);
    N.pauseGain.gain.setTargetAtTime(paused ? 0.5 : 1, now, 0.08 * k);
    N.sfxGame.gain.setTargetAtTime(paused ? 0 : 1, now, 0.02 * k);
    if (paused) for (const v of voices) if (v.cat !== 'ui') kill(v, now);
  }

  function kill(v, now) {
    if (v.dead) return;
    v.dead = true;
    try { v.g.gain.setTargetAtTime(0, now, 0.008); if (v.src) v.src.stop(now + 0.05); } catch { /* */ }
    v.end = Math.min(v.end, now + 0.05);
  }

  function prune(now) {
    for (let i = voices.length - 1; i >= 0; i--) if (voices[i].end < now) voices.splice(i, 1);
  }

  const api = {
    unlock() {
      try {
        if (!ensureCtx()) return;
        unlocked = true;
        if (ctx.state !== 'running' && !(typeof document !== 'undefined' && document.hidden)) ctx.resume().catch(() => {});
        if (wanted && (!current || current.id !== wanted)) switchMusic(wanted);
      } catch (e) { warn(e); }
    },

    sfx(name, opts = {}) {
      try {
        if (!ctx || !unlocked || ctx.state === 'closed') return;
        const def = SFX[name];
        if (!def) return;
        const ui = def.cat === 'ui';
        if (paused && !ui) return;
        const now = ctx.currentTime;
        const last = lastPlay.get(name);
        if (last !== undefined && now - last < (def.gap ?? 0.035) && now >= last) return;
        lastPlay.set(name, now);
        prune(now);
        // Stimmen-Limit (pro Sound und global): älteste Stimme weich abwürgen
        const same = voices.filter((v) => v.name === name && !v.dead);
        if (same.length >= (def.voices ?? 3)) kill(same[0], now);
        const alive = voices.filter((v) => !v.dead);
        if (alive.length >= MAX_VOICES) kill(alive[0], now);

        let rate = Number.isFinite(opts.pitch) && opts.pitch > 0 ? opts.pitch : 1;
        if (def.quantize && rate !== 1) rate = quantizePitch(rate);
        if (def.jitter) rate *= 1 + (Math.random() * 2 - 1) * def.jitter;
        const vol = Number.isFinite(opts.volume) ? Math.max(0, Math.min(2, opts.volume)) : 1;
        const g = ctx.createGain(); g.gain.value = vol;
        const bus = ui ? N.sfxUI : N.sfxGame;
        if (Number.isFinite(opts.pan) && opts.pan !== 0 && ctx.createStereoPanner) {
          const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, opts.pan));
          g.connect(p); p.connect(bus);
        } else g.connect(bus);
        const buf = buffers.get(name);
        let src = null, end;
        if (buf) {
          src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
          src.connect(g); src.start(now);
          end = now + buf.duration / rate;
        } else {
          end = now + synthSfx(ctx, g, name, now + 0.005); // noch nicht vorgerendert → live synthetisieren
        }
        voices.push({ name, cat: def.cat, g, src, end, dead: false });
        if (def.duck && N) {
          const d = N.duck.gain;
          d.setTargetAtTime(1 - def.duck, now, 0.015);
          d.setTargetAtTime(1, now + Math.min(0.6, def.dur * 0.5), 0.25);
        }
      } catch (e) { warn(e); }
    },

    music(id) {
      try {
        const next = id && TRACK_IDS.includes(id) ? id : null;
        if (id && !next) warn('Unbekannter Musik-Track: ' + id);
        wanted = next;
        if (!ctx || !unlocked) return;
        if (current && current.id === next) return;
        if (!current && !next) return;
        switchMusic(next);
      } catch (e) { warn(e); }
    },

    setVolumes(music, sfx) {
      try {
        if (music !== undefined && music !== null) volMusic = clamp01(music, volMusic);
        if (sfx !== undefined && sfx !== null) volSfx = clamp01(sfx, volSfx);
        if (!N) return;
        const now = ctx.currentTime;
        N.musicVol.gain.setTargetAtTime(volCurve(volMusic) * MUSIC_TRIM, now, 0.05);
        N.sfxVol.gain.setTargetAtTime(volCurve(volSfx) * SFX_TRIM, now, 0.05);
      } catch (e) { warn(e); }
    },

    setIntensity(v) {
      try {
        const x = clamp01(v, 0);
        if (Math.abs(x - intensity) < 0.01 && !(x === 0 && intensity !== 0) && !(x === 1 && intensity !== 1)) return;
        intensity = x;
        if (!N) return;
        const now = ctx.currentTime;
        N.toneLP.frequency.setTargetAtTime(TONE_BASE * Math.pow(1.6, x), now, 0.12);
        for (const e of players) if (!e.dieAt) e.player.setIntensity(x, now);
      } catch (e) { warn(e); }
    },

    setPaused(b) {
      try {
        if (paused === !!b) return;
        paused = !!b;
        applyPause();
      } catch (e) { warn(e); }
    },

    update(_dt) {
      try {
        if (!ctx) return;
        tick();
        if (voices.length > 12) prune(ctx.currentTime);
      } catch (e) { warn(e); }
    },

    // ---- Zusatz (optional, für UI/Tests) ----
    get ready() { return !!ctx && ctx.state === 'running'; },
    get currentMusic() { return current ? current.id : null; },
    get context() { return ctx; },
    get prerendered() { return buffers.size; },
    tracks: TRACK_IDS,
    sfxNames: SFX_NAMES,
    dispose() {
      try { clearInterval(timer); for (const e of players) { e.player.stop(ctx.currentTime); e.player.dispose(); } players.length = 0; ctx && ctx.close(); } catch { /* */ }
      ctx = null; N = null; current = null;
    },
  };
  return api;
}
