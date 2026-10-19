// Browser UI for the villager TTS: form handling, rendering with progress, Web Audio playback,
// WAV download, spectrogram / waveform canvas and the syllable timeline.

import { spectrogram } from "./analysis.js";
import { VillagerTTS } from "./engine.js";
import { EVENT_LIST, VARIANTS } from "./events.js";
import { VOICES, withVoice } from "./voice.js";
import { encodeWav } from "./wav.js";
import { makeZip } from "./zip.js";

const $ = (id) => document.getElementById(id);

const VOICE_LABELS = {
  villager: "Dorfbewohner",
  baby: "Baby",
  zombie: "Zombie-Dorfbewohner",
  "zombie-baby": "Zombie-Baby",
  trader: "Händler",
  elder: "Ältester",
  nitwit: "Trottel",
  tief: "Tief (A/B-Vergleich)",
  hoch: "Hoch (A/B-Vergleich)",
};
const EVENT_LABELS = {
  ambient: "Murmeln",
  yes: "Ja",
  no: "Nein",
  hurt: "Aua",
  death: "Tod",
  trade: "Handel",
  celebrate: "Jubel",
};

const fmtNum = (x, d = 1) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });

// ------------------------------------------------------------------------- state
const state = {
  speech: null, // last Speech
  key: "", // parameters of the last Speech (to skip re-rendering for identical requests)
  label: "villager", // used for the download file name
  buffer: null, // AudioBuffer
  ctx: null, // AudioContext (created on the first click)
  source: null,
  startedAt: 0,
  offset: 0,
  raf: 0,
  job: 0,
  abort: null,
  busy: false,
  eventCounter: {},
  specImage: null, // offscreen canvas with the rendered spectrogram
  sylEls: [],
  active: -1,
  statusText: "",
};
const PX_PER_SEC = 130; // horizontal scale of the syllable timeline

// ------------------------------------------------------------------- persistence
const STORE_KEY = "villager-tts-settings-v1";
const PERSISTED = ["text", "voice", "lang", "speed", "pitch", "volume", "lofi", "melody", "variety", "seed"];

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    for (const id of PERSISTED) if (typeof s[id] === "string" && $(id)) $(id).value = s[id];
  } catch { /* private mode or blocked storage: defaults are fine */ }
}

function saveSettings() {
  try {
    const s = {};
    for (const id of PERSISTED) s[id] = $(id).value;
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch { /* ignore */ }
}

// ------------------------------------------------------------------------- form
function initForm() {
  const voice = $("voice");
  for (const name of Object.keys(VOICES)) {
    const o = document.createElement("option");
    o.value = name;
    o.textContent = VOICE_LABELS[name] ?? name;
    voice.appendChild(o);
  }
  const box = $("events");
  for (const name of EVENT_LIST) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn";
    b.dataset.event = name;
    b.title = `[${name}] – ${VARIANTS[name]} Variante${VARIANTS[name] > 1 ? "n" : ""}`;
    b.innerHTML = `<span></span><small></small>`;
    b.firstChild.textContent = EVENT_LABELS[name] ?? name;
    b.lastChild.textContent = name;
    b.addEventListener("click", () => playEvent(name));
    box.appendChild(b);
  }
  loadSettings();
  if (!VOICES[voice.value]) voice.value = "villager";
  const outputs = {
    speed: (v) => `${fmtNum(v, 2)}×`,
    pitch: (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtNum(Math.abs(v), 1)} Halbtöne`,
    volume: (v) => `${Math.round(v * 100)} %`,
    lofi: (v) => (v === 0 ? "aus" : `${Math.round(v * 100)} %`),
    melody: (v) => `${Math.round(v * 100)} %`,
    variety: (v) => `${Math.round(v * 100)} %`,
  };
  for (const [id, fmt] of Object.entries(outputs)) {
    const el = $(id);
    const upd = () => { $(`${id}-out`).textContent = fmt(+el.value); };
    el.addEventListener("input", upd);
    upd();
  }
  for (const id of PERSISTED) $(id).addEventListener("change", saveSettings);
  for (const id of ["speed", "pitch", "volume", "lofi", "melody", "variety", "text"]) $(id).addEventListener("input", saveSettings);
}

function seedValue() {
  const n = Math.trunc(Number($("seed").value));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 999999) : 0;
}

function currentOptions() {
  return {
    voice: $("voice").value,
    lang: $("lang").value,
    speed: +$("speed").value,
    pitch: +$("pitch").value,
    volume: +$("volume").value,
    lofi: +$("lofi").value,
    melody: +$("melody").value,
    variety: +$("variety").value,
    seed: seedValue(),
  };
}

// ------------------------------------------------------------------------ status
function setStatus(msg, isError = false) {
  const el = $("status");
  el.textContent = msg;
  el.classList.toggle("error", isError);
  el.setAttribute("role", isError ? "alert" : "status");
}

function setBusy(busy) {
  state.busy = busy;
  $("progress").hidden = !busy;
  $("stop").disabled = !busy && !state.source;
  $("speak").disabled = false;
}

function updateButtons() {
  const has = !!state.speech;
  $("replay").disabled = !has || state.busy;
  $("save").disabled = !has;
  $("stop").disabled = !state.busy && !state.source;
}

// ------------------------------------------------------------------------- audio
const AudioCtx = window.AudioContext || window.webkitAudioContext;

/** Must run inside a click handler: creates/resumes the context and plays one silent frame so
 *  that iOS Safari lets us start sounds later (after the asynchronous rendering). */
function unlockAudio() {
  if (!AudioCtx) return false;
  try {
    if (!state.ctx) state.ctx = new AudioCtx();
    if (state.ctx.state === "suspended") state.ctx.resume();
    const b = state.ctx.createBuffer(1, 1, 22050);
    const s = state.ctx.createBufferSource();
    s.buffer = b;
    s.connect(state.ctx.destination);
    s.start(0);
    return true;
  } catch {
    return false;
  }
}

function makeBuffer(speech) {
  const buf = state.ctx.createBuffer(1, speech.samples.length, speech.sr);
  if (buf.copyToChannel) buf.copyToChannel(speech.samples, 0);
  else buf.getChannelData(0).set(speech.samples);
  return buf;
}

function stopPlayback() {
  if (state.source) {
    state.source.onended = null;
    try { state.source.stop(); } catch { /* already stopped */ }
    state.source.disconnect();
    state.source = null;
  }
  cancelAnimationFrame(state.raf);
  state.raf = 0;
  hidePlayheads();
  setActive(-1);
  updateButtons();
}

function play(offset = 0) {
  if (!state.speech || !state.ctx) return;
  stopPlayback();
  if (state.ctx.state === "suspended") state.ctx.resume();
  if (!state.buffer) state.buffer = makeBuffer(state.speech);
  const src = state.ctx.createBufferSource();
  src.buffer = state.buffer;
  src.connect(state.ctx.destination);
  const dur = state.speech.duration;
  offset = Math.min(Math.max(offset, 0), Math.max(0, dur - 0.01));
  src.onended = () => {
    if (state.source === src) stopPlayback();
  };
  state.source = src;
  state.startedAt = state.ctx.currentTime - offset;
  src.start(0, offset);
  updateButtons();
  const tick = () => {
    if (state.source !== src) return;
    const t = state.ctx.currentTime - state.startedAt;
    movePlayheads(t, dur);
    state.raf = requestAnimationFrame(tick);
  };
  tick();
}

// ----------------------------------------------------------------------- render
async function render(kind, arg) {
  const job = ++state.job;
  if (state.abort) state.abort.abort();
  const ac = new AbortController();
  state.abort = ac;
  stopPlayback();
  const audioOk = unlockAudio();
  const o = currentOptions();
  const key = JSON.stringify([kind, arg, o]);
  if (state.speech && key === state.key && audioOk) { // identical request: replay
    setBusy(false);
    setStatus(`${state.statusText} (aus dem Zwischenspeicher)`);
    play(0);
    return;
  }
  setBusy(true);
  $("progress").value = 0;
  setStatus("Berechne …");
  const t0 = performance.now();
  try {
    const { melody, variety, ...rest } = o;
    const voice = withVoice(VOICES[o.voice], { melody: VOICES[o.voice].melody * melody, variety: VOICES[o.voice].variety * variety });
    const tts = new VillagerTTS({ ...rest, voice });
    const opts = {
      signal: ac.signal,
      onProgress: (p) => {
        if (job !== state.job) return;
        $("progress").value = p;
        setStatus(`Berechne … ${Math.round(p * 100)} %`);
      },
    };
    const speech = kind === "event"
      ? await tts.eventAsync(arg.name, arg.variant, {}, opts)
      : await tts.synthesizeAsync(arg, {}, opts);
    if (job !== state.job) return;
    const secs = (performance.now() - t0) / 1000;
    state.speech = speech;
    state.key = key;
    state.label = kind === "event" ? `${o.voice}_${arg.name}${arg.variant}` : `${o.voice}_seed${o.seed}`;
    state.buffer = null;
    state.statusText = `Fertig: ${fmtNum(speech.duration, 1)} s Audio in ${fmtNum(secs, 1)} s berechnet, ${speech.timeline.length} Silben`;
    setBusy(false);
    showSpeech(speech);
    if (!AudioCtx) {
      setStatus(`${state.statusText}. Dieser Browser hat kein Web Audio – die WAV-Datei lässt sich trotzdem speichern.`, true);
    } else {
      setStatus(state.statusText);
      play(0);
    }
    updateButtons();
  } catch (e) {
    if (job !== state.job) return;
    setBusy(false);
    if (e && e.name === "AbortError") setStatus("Abgebrochen.");
    else setStatus(`Fehler: ${e && e.message ? e.message : e}`, true);
    updateButtons();
  }
}

function speak() {
  const text = $("text").value;
  if (!text.trim()) {
    setStatus("Bitte zuerst einen Text eingeben (oder unten ein Geräusch wählen).", true);
    return;
  }
  render("text", text);
}

function playEvent(name) {
  const n = VARIANTS[name];
  const c = state.eventCounter[name] ?? 0;
  state.eventCounter[name] = c + 1;
  render("event", { name, variant: c % n });
}

function stopAll() {
  state.job++; // invalidates running jobs
  if (state.abort) state.abort.abort();
  setBusy(false);
  stopPlayback();
  setStatus("Gestoppt.");
}

/** The viewer's own save dialog, when this page runs inside a host that offers one (else null). */
async function hostDownloads() {
  try {
    return window.claude && typeof window.claude.use === "function" ? await window.claude.use("downloads") : null;
  } catch {
    return null;
  }
}

async function download() {
  if (!state.speech) return;
  const bytes = encodeWav(state.speech.samples, state.speech.sr);
  const kb = `${fmtNum(bytes.length / 1024, 0)} KB, 16 Bit, ${state.speech.sr} Hz`;
  const host = await hostDownloads();
  if (host) {
    // Hosted pages may only save a fixed set of file types; .wav is not among them, .zip is.
    try {
      const zip = makeZip([{ name: `villager_${state.label}.wav`, data: bytes }]);
      await host.save({ filename: `villager_${state.label}.zip`, data: new Blob([zip], { type: "application/zip" }) });
      setStatus(`${state.statusText}. ZIP mit WAV gespeichert (${kb}).`);
    } catch (e) {
      const code = e && e.code;
      setStatus(code === "declined" ? "Speichern abgebrochen." : `Speichern hier nicht möglich (${code || "Fehler"}).`, code !== "declined");
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `villager_${state.label}.wav`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  setStatus(`${state.statusText}. WAV gespeichert (${kb}).`);
}

// --------------------------------------------------------------- visualisation
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Colour ramp for the spectrogram (dark blue -> purple -> orange -> pale yellow). */
const RAMP = [[0, [8, 10, 30]], [0.25, [60, 20, 110]], [0.5, [160, 40, 110]], [0.75, [235, 110, 50]], [1, [252, 245, 190]]];
const LUT = (() => {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < RAMP.length - 2 && t > RAMP[k + 1][0]) k++;
    const [t0, c0] = RAMP[k];
    const [t1, c1] = RAMP[k + 1];
    const f = (t - t0) / (t1 - t0);
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = c0[c] + (c1[c] - c0[c]) * f;
  }
  return lut;
})();

function buildSpectrogramImage(speech) {
  const cols = 1200;
  const x = speech.samples;
  const hop = Math.max(64, Math.floor(x.length / cols));
  const sp = spectrogram(x, speech.sr, 1024, hop, 8000);
  let max = -Infinity;
  for (const v of sp.data) if (v > max) max = v;
  const floor = max - 75;
  const img = document.createElement("canvas");
  img.width = sp.frames;
  img.height = sp.bins;
  const g = img.getContext("2d");
  const id = g.createImageData(sp.frames, sp.bins);
  for (let t = 0; t < sp.frames; t++) {
    for (let k = 0; k < sp.bins; k++) {
      const v = Math.min(1, Math.max(0, (sp.data[t * sp.bins + k] - floor) / (max - floor)));
      const li = Math.round(v * 255) * 3;
      const o = ((sp.bins - 1 - k) * sp.frames + t) * 4;
      id.data[o] = LUT[li]; id.data[o + 1] = LUT[li + 1]; id.data[o + 2] = LUT[li + 2]; id.data[o + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0);
  // `frames` columns cover the audio only up to the last full window; stretch accordingly
  img.coverage = Math.min(1, ((sp.frames - 1) * hop + 1024) / x.length);
  img.fmax = (sp.bins - 1) * sp.binHz;
  return img;
}

function drawCanvas() {
  const canvas = $("canvas");
  const speech = state.speech;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const g = canvas.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = css("--canvas-bg") || "#fff";
  g.fillRect(0, 0, w, h);
  $("viz").classList.toggle("empty", !speech);
  if (!speech) return;
  const view = document.querySelector('input[name="view"]:checked').value;
  const dur = speech.duration;
  const fg = css("--muted") || "#888";
  const gridc = css("--grid") || "rgba(128,128,128,.3)";
  g.font = `${Math.round(11 * dpr)}px system-ui, sans-serif`;

  if (view === "spec") {
    if (!state.specImage) state.specImage = buildSpectrogramImage(speech);
    const img = state.specImage;
    g.imageSmoothingEnabled = true;
    g.drawImage(img, 0, 0, img.width, img.height, 0, 0, w * img.coverage, h);
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.strokeStyle = "rgba(255,255,255,0.25)";
    g.lineWidth = 1;
    for (let f = 2000; f < img.fmax; f += 2000) {
      const y = Math.round(h * (1 - f / img.fmax)) + 0.5;
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      g.fillText(`${f / 1000} kHz`, 4 * dpr, y - 3 * dpr);
    }
  } else {
    const x = speech.samples;
    const mid = h / 2;
    g.strokeStyle = gridc;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, Math.round(mid) + 0.5); g.lineTo(w, Math.round(mid) + 0.5); g.stroke();
    g.fillStyle = css("--wave") || "#2a7a4b";
    const per = x.length / w;
    for (let px = 0; px < w; px++) {
      const a = Math.floor(px * per);
      const b = Math.min(x.length, Math.max(a + 1, Math.floor((px + 1) * per)));
      let lo = 0, hi = 0;
      for (let i = a; i < b; i++) { const v = x[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      const y0 = mid - hi * mid * 0.95;
      const y1 = mid - lo * mid * 0.95;
      g.fillRect(px, y0, 1, Math.max(1, y1 - y0));
    }
  }
  // syllable starts as faint ticks and a time axis
  g.strokeStyle = view === "spec" ? "rgba(255,255,255,0.35)" : gridc;
  g.lineWidth = 1;
  for (const [, s] of speech.timeline) {
    const px = Math.round((s / dur) * w) + 0.5;
    g.beginPath(); g.moveTo(px, h - 8 * dpr); g.lineTo(px, h); g.stroke();
  }
  g.fillStyle = view === "spec" ? "rgba(255,255,255,0.85)" : fg;
  const step = dur > 20 ? 5 : dur > 8 ? 2 : 1;
  for (let t = 0; t < dur; t += step) g.fillText(`${t} s`, (t / dur) * w + 3 * dpr, h - 10 * dpr);
}

function buildTimeline(speech) {
  const box = $("timeline");
  const tbody = $("syltable").tBodies[0];
  tbody.textContent = "";
  box.textContent = "";
  state.sylEls = [];
  if (!speech.timeline.length) {
    box.innerHTML = '<div class="timeline-empty">Keine Silben (nur Pausen oder leerer Text).</div>';
    return;
  }
  const pxPerSec = PX_PER_SEC;
  const inner = document.createElement("div");
  inner.className = "inner";
  inner.style.width = `${Math.ceil(speech.duration * pxPerSec) + 8}px`;
  // word row: one label per run of syllables that share a label (a word), spanning the whole run
  const tl = speech.timeline;
  for (let i = 0; i < tl.length;) {
    let j = i;
    while (j + 1 < tl.length && tl[j + 1][0] === tl[i][0]) j++;
    const w = document.createElement("div");
    w.className = "word";
    w.setAttribute("aria-hidden", "true");
    w.style.left = `${tl[i][1] * pxPerSec}px`;
    w.style.width = `${Math.max(8, (tl[j][2] - tl[i][1]) * pxPerSec - 2)}px`;
    w.textContent = tl[i][0];
    inner.appendChild(w);
    i = j + 1;
  }
  tl.forEach(([label, s, e], i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "syl";
    b.style.left = `${s * pxPerSec}px`;
    b.style.width = `${Math.max(6, (e - s) * pxPerSec - 2)}px`;
    b.title = `${label}: ${fmtNum(s, 2)}–${fmtNum(e, 2)} s`;
    b.setAttribute("aria-label", `${label}, ${fmtNum(s, 2)} Sekunden`);
    b.addEventListener("click", () => play(Math.max(0, s - 0.02)));
    inner.appendChild(b);
    state.sylEls.push(b);
    if (i < 400) {
      const tr = tbody.insertRow();
      for (const v of [String(i + 1), label, fmtNum(s, 3), fmtNum(e, 3)]) tr.insertCell().textContent = v;
    }
  });
  const ph = document.createElement("div");
  ph.className = "playhead";
  ph.id = "playhead2";
  inner.appendChild(ph);
  box.appendChild(inner);
  box.scrollLeft = 0;
}

function showSpeech(speech) {
  state.specImage = null;
  drawCanvas();
  buildTimeline(speech);
}

function hidePlayheads() {
  $("playhead").style.display = "none";
  const p2 = document.getElementById("playhead2");
  if (p2) p2.style.display = "none";
}

function setActive(i) {
  if (state.active === i) return;
  if (state.sylEls[state.active]) state.sylEls[state.active].classList.remove("active");
  state.active = i;
  const el = state.sylEls[i];
  if (el) {
    el.classList.add("active");
    const box = $("timeline");
    if (el.offsetLeft < box.scrollLeft || el.offsetLeft + el.offsetWidth > box.scrollLeft + box.clientWidth) {
      box.scrollLeft = Math.max(0, el.offsetLeft - 24);
    }
  }
}

function movePlayheads(t, dur) {
  const viz = $("viz");
  const ph = $("playhead");
  ph.style.display = "block";
  ph.style.transform = `translateX(${Math.min(1, t / dur) * (viz.clientWidth - 2)}px)`;
  const p2 = document.getElementById("playhead2");
  if (p2) {
    p2.style.display = "block";
    p2.style.left = `${t * PX_PER_SEC}px`;
  }
  const tl = state.speech.timeline;
  let idx = -1;
  for (let i = 0; i < tl.length; i++) {
    if (tl[i][1] <= t && t < tl[i][2]) { idx = i; break; }
    if (tl[i][1] > t) break;
  }
  setActive(idx);
}

// ------------------------------------------------------------------------ wiring
function init() {
  initForm();
  $("speak").addEventListener("click", speak);
  $("replay").addEventListener("click", () => { unlockAudio(); play(0); });
  $("stop").addEventListener("click", stopAll);
  $("save").addEventListener("click", download);
  $("dice").addEventListener("click", () => { $("seed").value = String(Math.floor(Math.random() * 1000)); saveSettings(); });
  $("text").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); speak(); }
  });
  for (const r of document.querySelectorAll('input[name="view"]')) r.addEventListener("change", drawCanvas);
  $("viz").addEventListener("click", (e) => {
    if (!state.speech) return;
    const r = $("viz").getBoundingClientRect();
    unlockAudio();
    play(((e.clientX - r.left) / r.width) * state.speech.duration);
  });
  let resizeTimer = 0;
  const redraw = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(drawCanvas, 80); };
  if (window.ResizeObserver) new ResizeObserver(redraw).observe($("viz"));
  else window.addEventListener("resize", redraw);
  if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", drawCanvas);
  drawCanvas();
  if (!AudioCtx) setStatus("Dieser Browser hat kein Web Audio: Berechnen und WAV speichern gehen, Abspielen nicht.", true);
  // read-only handle for debugging / automated checks
  Object.defineProperty(window, "villagerDebug", {
    value: { get speech() { return state.speech; }, get buffer() { return state.buffer; }, get playing() { return !!state.source; } },
  });
}

init();
