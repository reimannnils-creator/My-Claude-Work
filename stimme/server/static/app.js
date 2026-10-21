// Stimme – Oberfläche (reines JavaScript, keine externen Ressourcen).
'use strict';

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const nf = (d) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmt0 = nf(0), fmt1 = nf(1), fmt2 = nf(2);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* privater Modus */ } },
};
const tabStore = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* ignorieren */ } },
};
const fmtClock = (s) => { const m = Math.floor(s / 60); return `${m}:${fmt1.format(s - m * 60).padStart(4, '0')}`; };
const fmtSeconds = (s) => `${fmt1.format(s)} s`;
const fmtLatency = (ms) => (ms < 1000 ? `${fmt0.format(ms)} ms` : `${fmt2.format(ms / 1000)} s`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('data-') || k.startsWith('aria-')) e.setAttribute(k, v); else e[k] = v;
  }
  for (const kid of kids) e.append(kid);
  return e;
}

function icon(id) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
  svg.setAttribute('class', 'ico'); svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#${id}`); svg.append(use);
  return svg;
}

/* ------------------------------------------------------------------ Meldungen */
let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}
function showError(msg, action) {
  $('error-text').textContent = msg;
  const btn = $('error-action');
  btn.hidden = !action;
  btn.onclick = null;
  if (action) { btn.textContent = action.label; btn.onclick = () => { hideError(); action.run(); }; }
  $('error-banner').hidden = false;
}
function hideError() { $('error-banner').hidden = true; }
$('error-close').addEventListener('click', hideError);

/* ------------------------------------------------------------------ Darstellung (Hell/Dunkel) */
const THEMES = [
  { id: 'auto', icon: '#i-auto', label: 'Darstellung: automatisch (folgt dem System)' },
  { id: 'light', icon: '#i-sun', label: 'Darstellung: hell' },
  { id: 'dark', icon: '#i-moon', label: 'Darstellung: dunkel' },
];
let themeIdx = Math.max(0, THEMES.findIndex((t) => t.id === store.get('stimme-theme')));
function applyTheme() {
  const t = THEMES[themeIdx];
  if (t.id === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t.id;
  $('theme-icon').setAttribute('href', t.icon);
  $('theme-toggle').setAttribute('aria-label', t.label);
  $('theme-toggle').title = t.label;
  requestAnimationFrame(() => viz && viz.markDirty());
}
$('theme-toggle').addEventListener('click', () => { themeIdx = (themeIdx + 1) % THEMES.length; store.set('stimme-theme', THEMES[themeIdx].id); applyTheme(); toast(THEMES[themeIdx].label); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => viz && viz.markDirty());
const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* ------------------------------------------------------------------ API-Zugriff */
let apiKey = tabStore.get('stimme-key') || '';
class ApiError extends Error {
  constructor(status, message, code, hint) { super(message); this.status = status; this.code = code; this.hint = hint; }
}
async function toApiError(res) {
  let msg, code, hint;
  try { const j = await res.json(); msg = j.error && j.error.message; code = j.error && j.error.code; hint = j.error && j.error.hint; } catch { /* kein JSON */ }
  if (res.status === 401) { msg = msg || 'Ein API-Schlüssel ist erforderlich.'; requestKey(); }
  return new ApiError(res.status, msg || `Der Server meldet einen Fehler (${res.status}).`, code, hint);
}
async function api(path, opts = {}) {
  const headers = new Headers(opts.headers || {});
  if (apiKey) headers.set('Authorization', `Bearer ${apiKey}`);
  let res;
  try { res = await fetch(path, { ...opts, headers }); } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'Keine Verbindung zum Server. Läuft er noch?', 'network');
  }
  if (!res.ok) throw await toApiError(res);
  return res;
}
function requestKey() {
  const dlg = $('key-dialog');
  if (!dlg.open && typeof dlg.showModal === 'function') { $('key-input').value = ''; dlg.showModal(); $('key-input').focus(); }
}
$('key-button').addEventListener('click', requestKey);
$('key-cancel').addEventListener('click', () => $('key-dialog').close());
$('key-form').addEventListener('submit', () => {
  apiKey = $('key-input').value.trim();
  tabStore.set('stimme-key', apiKey);
  toast(apiKey ? 'API-Schlüssel gespeichert.' : 'API-Schlüssel entfernt.');
});

function friendlyError(e) {
  if (e instanceof ApiError || (e && e.code)) {
    const m = /^(tts|tts_en|stt)_missing$/.exec(e.code || '');
    if (m) return `${KIND_NAME[m[1]]}: Es liegen noch keine trainierten Gewichte vor. Erklärung und Abhilfe stehen oben in der Statusleiste.`;
    return e.message;
  }
  return `Unerwarteter Fehler: ${e && e.message}`;
}

/* ------------------------------------------------------------------ Status */
const STATE_VIEW = {
  loaded: ['ok', 'Bereit'], available: ['ok', 'Bereit'], demo: ['ok', 'Demo'], loading: ['loading', 'Wird geladen …'],
  missing: ['warn', 'Gewichte fehlen'], error: ['err', 'Fehler'], unloaded: ['loading', 'Prüfe …'],
};
const KIND_NAME = { tts: 'Sprachausgabe', tts_en: 'Englische Sprachausgabe (English voice)', stt: 'Spracherkennung' };
let health = null;
function renderHealth(h) {
  health = h;
  for (const kind of ['tts', 'stt']) {
    const e = h.engines[kind], chip = $(`status-${kind}`);
    const [state, text] = STATE_VIEW[e.state] || ['err', e.state];
    chip.dataset.state = state;
    chip.querySelector('.chip-state').textContent = text;
    chip.title = e.message || text;
  }
  const detail = $('status-detail');
  detail.replaceChildren();
  const problems = ['tts', 'stt'].filter((k) => !h.engines[k].ready);
  for (const k of problems) {
    const e = h.engines[k];
    detail.append(el('strong', { text: `${KIND_NAME[k]}: ${STATE_VIEW[e.state] ? STATE_VIEW[e.state][1] : e.state}` }),
      el('p', { text: e.state === 'missing' ? (e.hint || e.message) : e.message }));
  }
  if (problems.some((k) => h.engines[k].state === 'missing')) {
    detail.append(el('p', { class: 'callout-note', text: 'Stimme wird komplett selbst trainiert und liefert keine vortrainierten Modelle mit. Die Gewichte entstehen durch eigenes Training (docs/ARCHITEKTUR.md, Abschnitt 7) und liegen unter models/tts bzw. models/stt (oder $STIMME_MODELS). Zum Ausprobieren der Oberfläche ohne Modelle: stimme serve --demo.' }));
  }
  detail.hidden = problems.length === 0;
  document.querySelector('[data-testid="demo-banner"]').hidden = !h.demo;
  $('version').textContent = `v${h.version}`;
  $('key-button').hidden = !h.auth_required;
  $('status-bar').dataset.ready = String(h.ready);
  $('limit-mb').textContent = fmt0.format(h.limits.max_upload_mb);
  $('limit-min').textContent = fmt0.format(h.limits.max_audio_seconds / 60);
  const max = h.limits.max_chars;
  $('tts-text').maxLength = max;
  updateCounter();
  const speed = $('tts-speed');
  speed.min = h.limits.speed[0]; speed.max = h.limits.speed[1];
  fillRange(speed);
  const pitchOk = h.engines.tts.pitch !== false;
  $('tts-pitch').disabled = !pitchOk;
  $('pitch-note').hidden = pitchOk;
  $('status-tts').dataset.sr = h.engines.tts.sample_rate;
  markVoices(h.voices);
  document.querySelector('[data-testid="status-extra"]').textContent = h.ffmpeg ? '' : 'ohne ffmpeg: nur WAV/PCM';
}
async function refreshHealth() {
  try {
    const res = await fetch('health', { cache: 'no-store' });
    renderHealth(await res.json());
  } catch {
    for (const kind of ['tts', 'stt']) {
      const chip = $(`status-${kind}`);
      chip.dataset.state = 'err';
      chip.querySelector('.chip-state').textContent = 'Server nicht erreichbar';
    }
  }
}
setInterval(() => { if (!document.hidden) refreshHealth(); }, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshHealth(); });

/* ------------------------------------------------------------------ Tabs */
const tabs = [$('tab-speak'), $('tab-listen')];
const panels = { 'tab-speak': $('panel-speak'), 'tab-listen': $('panel-listen') };
function selectTab(tab, focus) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    panels[t.id].hidden = !on;
  }
  if (focus) tab.focus();
  history.replaceState(null, '', tab === tabs[1] ? '#zuhoeren' : '#sprechen');
  requestAnimationFrame(() => viz && viz.markDirty(true));
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', (e) => {
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault(); selectTab(tabs[(n + tabs.length) % tabs.length], true);
  });
});

/* ------------------------------------------------------------------ Regler */
function fillRange(input) {
  const min = Number(input.min), max = Number(input.max);
  input.style.setProperty('--fill', `${((Number(input.value) - min) / (max - min)) * 100}%`);
}
const speedEl = $('tts-speed'), pitchEl = $('tts-pitch');
function updateSliders() {
  const sp = Number(speedEl.value), pi = Number(pitchEl.value);
  $('tts-speed-value').textContent = `${fmt2.format(sp)}×`;
  const sign = pi > 0 ? '+' : pi < 0 ? '−' : '±';
  $('tts-pitch-value').textContent = `${sign}${fmt1.format(Math.abs(pi)).replace(',0', '')} ${Math.abs(pi) === 1 ? 'Halbton' : 'Halbtöne'}`;
  fillRange(speedEl); fillRange(pitchEl);
}
speedEl.addEventListener('input', updateSliders);
pitchEl.addEventListener('input', updateSliders);
speedEl.addEventListener('dblclick', () => { speedEl.value = 1; updateSliders(); });
pitchEl.addEventListener('dblclick', () => { pitchEl.value = 0; updateSliders(); });
updateSliders();

/* ------------------------------------------------------------------ Stimme / Voice */
const EXAMPLES = {
  thorsten: {
    lang: 'de',
    placeholder: 'Schreibe hier einen deutschen Text – oder wähle unten einen Beispielsatz.',
    items: [
      ['Begrüßung', 'Guten Morgen! Heute ist ein wunderbarer Tag zum Spazierengehen.'],
      ['Zugansage', 'Der Intercity nach Hamburg fährt um 14:35 Uhr von Gleis 7 ab. Bitte beachten Sie die Wagenreihung.'],
      ['Zahlen & Daten', 'Am 3. Oktober 1990 kostete ein Brötchen 0,25 Euro, heute zahlt man 1,20 Euro.'],
      ['Zungenbrecher', 'Fischers Fritz fischt frische Fische, frische Fische fischt Fischers Fritz.'],
      ['Märchen', 'Es war einmal ein kleines Dorf am Rande eines großen Waldes. Dort lebte ein alter Uhrmacher, der jeden Morgen die Glocken des Kirchturms aufzog. Niemand wusste, wie alt er wirklich war.'],
    ],
  },
  ljspeech: {
    lang: 'en',
    placeholder: 'Type an English text here – or pick an example sentence below.',
    items: [
      ['Greeting', 'Good morning! It is a lovely day for a walk by the river.'],
      ['Train announcement', 'The train to Boston leaves at 7:15 from platform 3. Please mind the gap.'],
      ['Numbers & dates', 'On March 5th, 2023, a loaf of bread cost $2.50, and about 1,200 people lined up.'],
      ['Tongue twister', 'She sells sea shells by the sea shore, and the shells she sells are sea shells for sure.'],
      ['Story', 'Once upon a time, a small village stood at the edge of a great forest. An old clockmaker lived there, and every morning he wound the bells of the church tower. Nobody knew how old he really was.'],
    ],
  },
};
let voice = store.get('stimme-voice') === 'ljspeech' ? 'ljspeech' : 'thorsten';
const voiceEl = $('tts-voice');
function applyVoice() {
  const v = EXAMPLES[voice];
  voiceEl.value = voice;
  $('tts-text').lang = v.lang;
  $('tts-text').placeholder = v.placeholder;
  document.querySelectorAll('.chip-btn').forEach((b, i) => {
    if (!v.items[i]) return;
    b.textContent = v.items[i][0];
    b.dataset.text = v.items[i][1];
  });
}
function markVoices(voices) {
  if (!voices) return;
  for (const opt of voiceEl.options) {
    const info = voices[opt.value], base = opt.dataset.label || (opt.dataset.label = opt.textContent);
    opt.textContent = info && info.state === 'missing' ? `${base} (weights missing)` : base;
  }
}
voiceEl.addEventListener('change', () => {
  voice = voiceEl.value === 'ljspeech' ? 'ljspeech' : 'thorsten';
  store.set('stimme-voice', voice);
  applyVoice();
});

const textEl = $('tts-text');
function updateCounter() {
  const max = textEl.maxLength > 0 ? textEl.maxLength : 5000;
  const c = $('tts-count');
  c.textContent = `${fmt0.format(textEl.value.length)} / ${fmt0.format(max)}`;
  c.classList.toggle('over', textEl.value.length >= max);
}
textEl.addEventListener('input', () => { updateCounter(); store.set('stimme-draft', textEl.value); });
textEl.value = store.get('stimme-draft') || '';
updateCounter();
applyVoice();
document.querySelectorAll('.chip-btn').forEach((b) => b.addEventListener('click', () => {
  textEl.value = b.dataset.text; updateCounter(); store.set('stimme-draft', textEl.value); textEl.focus();
}));
textEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); speak(); } });

/* ------------------------------------------------------------------ Visualisierung */
class FFT {
  constructor(n) {
    this.n = n; this.cos = new Float64Array(n / 2); this.sin = new Float64Array(n / 2); this.rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); this.rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { const a = (-2 * Math.PI * i) / n; this.cos[i] = Math.cos(a); this.sin[i] = Math.sin(a); }
  }
  transform(re, im) {
    const { n, rev, cos, sin } = this;
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = i + j, b = a + half;
          const tr = re[b] * cos[k] - im[b] * sin[k], ti = re[b] * sin[k] + im[b] * cos[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
  }
}

const EMBER = (() => {
  const stops = [[0, 11, 7, 16], [0.18, 42, 15, 61], [0.38, 122, 31, 92], [0.58, 214, 69, 61], [0.8, 245, 154, 59], [1, 255, 242, 184]];
  const lut = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255; let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, r0, g0, b0] = stops[k], [t1, r1, g1, b1] = stops[k + 1], u = clamp((t - t0) / (t1 - t0), 0, 1);
    const r = Math.round(r0 + (r1 - r0) * u), g = Math.round(g0 + (g1 - g0) * u), b = Math.round(b0 + (b1 - b0) * u);
    lut[i] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  return lut;
})();

class Viz {
  static N = 512; static HOP = 256; static BINS = 256; static BUCKET = 128;
  constructor(waveCv, specCv) {
    this.wave = waveCv; this.spec = specCv;
    this.waveLayer = document.createElement('canvas'); this.specLayer = document.createElement('canvas');
    this.fft = new FFT(Viz.N);
    this.win = Float64Array.from({ length: Viz.N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / Viz.N));
    this.re = new Float64Array(Viz.N); this.im = new Float64Array(Viz.N);
    this.raf = 0; this.dataDirty = true; this.sizeDirty = true;
    this.reset(22050);
    const ro = new ResizeObserver(() => this.markDirty(true));
    ro.observe(waveCv.parentElement); ro.observe(specCv.parentElement);
  }
  reset(sr) {
    this.sr = sr; this.nSamples = 0;
    this.bmin = new Float32Array(2048); this.bmax = new Float32Array(2048); this.nb = 0; this.curMin = 1; this.curMax = -1; this.curN = 0;
    this.frames = 0; this.specData = new Uint8Array(Viz.BINS * 1024); this.tail = new Float32Array(0); this.prev = 0;
    this.playhead = null;
    this.markDirty(false, true);
  }
  markDirty(size = false, data = true) {
    if (data) this.dataDirty = true;
    if (size) this.sizeDirty = true;
    if (!this.raf) this.raf = requestAnimationFrame(() => this.render());
  }
  setPlayhead(sec) { this.playhead = sec; if (!this.raf) this.raf = requestAnimationFrame(() => this.render()); }
  get duration() { return this.nSamples / this.sr; }

  push(f32) {
    const B = Viz.BUCKET;
    for (let i = 0; i < f32.length; i++) {
      const v = f32[i];
      if (v < this.curMin) this.curMin = v;
      if (v > this.curMax) this.curMax = v;
      if (++this.curN === B) {
        if (this.nb === this.bmin.length) { const a = new Float32Array(this.nb * 2); a.set(this.bmin); this.bmin = a; const b = new Float32Array(this.nb * 2); b.set(this.bmax); this.bmax = b; }
        this.bmin[this.nb] = this.curMin; this.bmax[this.nb] = this.curMax; this.nb++;
        this.curMin = 1; this.curMax = -1; this.curN = 0;
      }
    }
    this.nSamples += f32.length;
    // Spektrogramm (Pre-Emphasis, Hann, FFT 512, Hop 256)
    const pe = new Float32Array(f32.length);
    let prev = this.prev;
    for (let i = 0; i < f32.length; i++) { pe[i] = f32[i] - 0.97 * prev; prev = f32[i]; }
    this.prev = prev;
    const buf = new Float32Array(this.tail.length + pe.length);
    buf.set(this.tail); buf.set(pe, this.tail.length);
    let pos = 0;
    const { N, HOP, BINS } = Viz;
    while (pos + N <= buf.length) {
      for (let i = 0; i < N; i++) { this.re[i] = buf[pos + i] * this.win[i]; this.im[i] = 0; }
      this.fft.transform(this.re, this.im);
      if ((this.frames + 1) * BINS > this.specData.length) { const a = new Uint8Array(this.specData.length * 2); a.set(this.specData); this.specData = a; }
      const base = this.frames * BINS;
      for (let k = 0; k < BINS; k++) {
        const mag = Math.hypot(this.re[k], this.im[k]) / (N / 4);
        const db = 20 * Math.log10(mag + 1e-7);
        this.specData[base + k] = Math.round(clamp((db + 78) / 78, 0, 1) * 255);
      }
      this.frames++; pos += HOP;
    }
    this.tail = buf.slice(pos);
    this.markDirty();
  }

  sizeCanvas(cv) {
    const dpr = window.devicePixelRatio || 1, r = cv.parentElement.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return dpr;
  }
  buildWave() {
    const dpr = this.sizeCanvas(this.wave);
    const w = this.wave.width, h = this.wave.height;
    const L = this.waveLayer; L.width = w; L.height = h;
    const g = L.getContext('2d');
    g.clearRect(0, 0, w, h);
    g.fillStyle = cssVar('--line'); g.fillRect(0, Math.round(h / 2), w, Math.max(1, Math.round(dpr)));
    if (this.nb === 0) return;
    g.fillStyle = cssVar('--accent');
    const mid = h / 2, amp = h * 0.46;
    for (let x = 0; x < w; x++) {
      const a = Math.floor((x * this.nb) / w), b = Math.max(a + 1, Math.floor(((x + 1) * this.nb) / w));
      let lo = 1, hi = -1;
      for (let i = a; i < b && i < this.nb; i++) { if (this.bmin[i] < lo) lo = this.bmin[i]; if (this.bmax[i] > hi) hi = this.bmax[i]; }
      if (hi < lo) continue;
      const y1 = mid - hi * amp, y2 = mid - lo * amp;
      g.fillRect(x, y1, 1, Math.max(1, y2 - y1));
    }
  }
  buildSpec() {
    const dpr = this.sizeCanvas(this.spec);
    const w = this.spec.width, h = this.spec.height;
    const L = this.specLayer; L.width = w; L.height = h;
    const g = L.getContext('2d');
    g.fillStyle = '#0b0710'; g.fillRect(0, 0, w, h);
    const F = this.frames, { BINS } = Viz;
    if (F > 0) {
      const img = g.createImageData(w, h), px = new Uint32Array(img.data.buffer);
      const span = F / w;
      for (let x = 0; x < w; x++) {
        const f0 = Math.floor(x * span), f1 = Math.min(F, Math.max(f0 + 1, Math.floor((x + 1) * span)));
        const step = Math.max(1, Math.floor((f1 - f0) / 6));
        for (let y = 0; y < h; y++) {
          const k = Math.min(BINS - 1, Math.floor(((h - 1 - y) / h) * BINS));
          let m = 0;
          for (let f = f0; f < f1; f += step) { const v = this.specData[f * BINS + k]; if (v > m) m = v; }
          px[y * w + x] = EMBER[m];
        }
      }
      g.putImageData(img, 0, 0);
    }
    // Achsen
    const dur = this.duration;
    g.font = `${Math.round(10.5 * dpr)}px ${cssVar('--font-mono') || 'monospace'}`;
    g.fillStyle = 'rgba(255,255,255,.78)'; g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = Math.max(1, dpr * .6);
    g.textBaseline = 'middle';
    const nyq = this.sr / 2;
    for (let khz = 0; khz * 1000 < nyq; khz += 2) {
      const y = h - 1 - (khz * 1000 / nyq) * h;
      g.beginPath(); g.moveTo(0, y); g.lineTo(6 * dpr, y); g.stroke();
      g.fillText(khz === 0 ? '0' : `${khz} kHz`, 9 * dpr, clamp(y, 8 * dpr, h - 8 * dpr));
    }
    if (dur > 0) {
      const steps = [0.5, 1, 2, 5, 10, 30, 60, 120, 300];
      const step = steps.find((s) => (s / dur) * w >= 70 * dpr) || 600;
      g.textBaseline = 'alphabetic'; g.textAlign = 'center';
      for (let t = step; t < dur; t += step) {
        const x = (t / dur) * w;
        g.beginPath(); g.moveTo(x, h); g.lineTo(x, h - 6 * dpr); g.stroke();
        g.fillText(`${fmt1.format(t)} s`, Math.min(x, w - 18 * dpr), h - 9 * dpr);
      }
      g.textAlign = 'left';
    }
  }
  render() {
    this.raf = 0;
    if (this.dataDirty || this.sizeDirty) { this.buildWave(); this.buildSpec(); this.dataDirty = this.sizeDirty = false; }
    for (const [cv, layer] of [[this.wave, this.waveLayer], [this.spec, this.specLayer]]) {
      const g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(layer, 0, 0);
      if (this.playhead != null && this.duration > 0) {
        const x = clamp(this.playhead / this.duration, 0, 1) * cv.width;
        g.fillStyle = cv === this.spec ? 'rgba(255,255,255,.9)' : cssVar('--ink');
        g.fillRect(Math.round(x), 0, Math.max(1, Math.round(window.devicePixelRatio || 1)), cv.height);
      }
    }
  }
}
const viz = new Viz($('cv-wave'), $('cv-spec'));

/* ------------------------------------------------------------------ Sprechen (TTS) */
const tts = { ctx: null, sources: [], abort: null, busy: false, playing: false, chunks: [], sr: 22050, nextTime: 0, t0: 0, streamDone: false, raf: 0, run: 0 };
function setTtsStatus(text, state = 'idle') { const s = $('tts-status'); s.textContent = text; s.dataset.state = state; }
function updateTtsButtons() {
  const has = tts.chunks.length > 0;
  $('speak-button').disabled = tts.busy;
  $('stop-button').disabled = !(tts.busy || tts.playing);
  $('download-button').disabled = !has || tts.busy;
  $('replay-button').disabled = !has || tts.busy || tts.playing;
}
function getAudioContext(sr) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!tts.ctx || tts.ctx.state === 'closed') {
    try { tts.ctx = new AC({ sampleRate: sr, latencyHint: 'interactive' }); } catch { tts.ctx = new AC(); }
  }
  return tts.ctx;
}
function pcmToFloat(int16) {
  const f = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) f[i] = int16[i] / 32768;
  return f;
}
function scheduleChunk(f32, sr) {
  const ctx = tts.ctx;
  const buf = ctx.createBuffer(1, f32.length, sr);
  buf.copyToChannel(f32, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf; src.connect(ctx.destination);
  const when = Math.max(tts.nextTime, ctx.currentTime + 0.03);
  if (tts.sources.length === 0) tts.t0 = when;
  src.start(when);
  tts.nextTime = when + buf.duration;
  tts.sources.push(src);
  src.onended = () => { const i = tts.sources.indexOf(src); if (i >= 0) tts.sources.splice(i, 1); };
}
function stopSources() {
  for (const s of tts.sources) { try { s.onended = null; s.stop(); } catch { /* schon beendet */ } }
  tts.sources = [];
}
function playbackTick() {
  tts.raf = 0;
  if (!tts.playing) return;
  const pos = tts.ctx.currentTime - tts.t0;
  viz.setPlayhead(clamp(pos, 0, viz.duration));
  if (tts.streamDone && tts.ctx.currentTime >= tts.nextTime) { endPlayback(true); return; }
  tts.raf = requestAnimationFrame(playbackTick);
}
function endPlayback(natural) {
  tts.playing = false;
  stopSources();
  viz.setPlayhead(null);
  updateTtsButtons();
  if (natural && tts.finalMessage) { setTtsStatus(tts.finalMessage, 'ok'); }
}
function stopTts() {
  tts.run++;
  if (tts.abort) tts.abort.abort();
  const wasActive = tts.busy || tts.playing;
  tts.busy = false;
  endPlayback(false);
  if (wasActive) setTtsStatus('Gestoppt.', 'idle');
  updateTtsButtons();
}

async function speak() {
  const text = textEl.value.trim();
  if (!text) { setTtsStatus('Bitte zuerst einen Text eingeben oder ein Beispiel wählen.', 'err'); textEl.focus(); return; }
  if (tts.busy) return;
  stopTts();
  hideError();
  const run = ++tts.run;
  tts.busy = true; tts.chunks = []; tts.streamDone = false; tts.finalMessage = '';
  const sr0 = (health && health.engines.tts.sample_rate) || 22050;
  tts.sr = sr0;
  viz.reset(sr0);
  for (const id of ['m-duration', 'm-rtf', 'm-latency']) $(id).textContent = '–';
  updateTtsButtons();
  setTtsStatus('Synthese läuft …', 'busy');
  const ctx = getAudioContext(sr0);
  try { await Promise.race([ctx.resume(), sleep(1200)]); } catch { /* ignorieren */ }
  tts.nextTime = ctx.currentTime;
  tts.abort = new AbortController();
  const t0 = performance.now();
  let latency = null, total = 0, leftover = new Uint8Array(0);
  try {
    const body = { input: text, speed: Number(speedEl.value), response_format: 'pcm', voice };
    if (!pitchEl.disabled && Number(pitchEl.value) !== 0) body.pitch = Number(pitchEl.value);
    const res = await api('v1/audio/speech/stream', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: tts.abort.signal });
    const sr = Number(res.headers.get('X-Sample-Rate')) || sr0;
    if (sr !== tts.sr) { tts.sr = sr; viz.reset(sr); }
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (run !== tts.run) { reader.cancel().catch(() => {}); return; }
      if (done) break;
      let bytes = value;
      if (leftover.length) { const m = new Uint8Array(leftover.length + value.length); m.set(leftover); m.set(value, leftover.length); bytes = m; }
      const even = bytes.length - (bytes.length % 2);
      leftover = bytes.slice(even);
      if (even === 0) continue;
      const int16 = new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + even));
      tts.chunks.push(int16); total += int16.length;
      const f32 = pcmToFloat(int16);
      viz.push(f32);
      scheduleChunk(f32, sr);
      if (latency === null) {
        latency = performance.now() - t0;
        $('m-latency').textContent = fmtLatency(latency);
        tts.playing = true; tts.raf = requestAnimationFrame(playbackTick);
        setTtsStatus('Wiedergabe läuft …', 'busy');
        updateTtsButtons();
      }
      $('m-duration').textContent = fmtSeconds(total / sr);
    }
    const wall = (performance.now() - t0) / 1000, dur = total / tts.sr;
    if (total === 0) throw new ApiError(400, 'Der Server hat kein Audio geliefert.');
    $('m-duration').textContent = fmtSeconds(dur);
    $('m-rtf').textContent = fmt2.format(wall / dur);
    tts.busy = false; tts.streamDone = true;
    tts.finalMessage = `Fertig: ${fmtSeconds(dur)} Audio in ${fmtSeconds(wall)} erzeugt (Echtzeitfaktor ${fmt2.format(wall / dur)}).`;
    $('cv-wave').setAttribute('aria-label', `Wellenform der Ausgabe, ${fmtSeconds(dur)}`);
    $('cv-spec').setAttribute('aria-label', `Spektrogramm der Ausgabe, ${fmtSeconds(dur)}`);
    if (tts.ctx.state !== 'running') { endPlayback(true); setTtsStatus(`${tts.finalMessage} (Wiedergabe vom Browser blockiert – speichern ist möglich.)`, 'ok'); }
    else setTtsStatus(`Wiedergabe läuft … (${fmtSeconds(dur)} Audio in ${fmtSeconds(wall)} erzeugt, Echtzeitfaktor ${fmt2.format(wall / dur)})`, 'busy');
    updateTtsButtons();
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    if (run !== tts.run) return;
    tts.busy = false; tts.streamDone = true;
    endPlayback(false);
    setTtsStatus(friendlyError(e), 'err');
    if (e instanceof ApiError && (e.status === 503 || e.status === 0)) refreshHealth();
    updateTtsButtons();
  }
}
function replay() {
  if (!tts.chunks.length) return;
  stopTts();
  const all = new Float32Array(tts.chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of tts.chunks) { for (let i = 0; i < c.length; i++) all[o + i] = c[i] / 32768; o += c.length; }
  const ctx = getAudioContext(tts.sr);
  ctx.resume().catch(() => {});
  tts.sources = []; tts.nextTime = ctx.currentTime;
  scheduleChunk(all, tts.sr);
  tts.playing = true; tts.streamDone = true;
  tts.finalMessage = `Fertig: ${fmtSeconds(all.length / tts.sr)} Audio wiedergegeben.`;
  setTtsStatus('Wiedergabe läuft …', 'busy');
  updateTtsButtons();
  tts.raf = requestAnimationFrame(playbackTick);
}
function wavBlob(chunks, sr) {
  const n = chunks.reduce((a, c) => a + c.length, 0), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44;
  for (const c of chunks) { for (let i = 0; i < c.length; i++, o += 2) v.setInt16(o, c[i], true); }
  return new Blob([buf], { type: 'audio/wav' });
}
function download() {
  if (!tts.chunks.length) return;
  const d = new Date(), p = (x) => String(x).padStart(2, '0');
  const name = `stimme-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.wav`;
  const url = URL.createObjectURL(wavBlob(tts.chunks, tts.sr));
  const a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(`Gespeichert als ${name}`);
}
$('speak-button').addEventListener('click', speak);
$('stop-button').addEventListener('click', stopTts);
$('replay-button').addEventListener('click', replay);
$('download-button').addEventListener('click', download);

/* ------------------------------------------------------------------ Transkript */
const transcript = { items: [] };
const trEl = $('transcript'), listEl = $('final-list'), partialEl = $('live-partial');
const tsToggle = $('opt-timestamps');
function updateTranscriptUi() {
  const empty = transcript.items.length === 0 && !partialEl.textContent;
  trEl.classList.toggle('is-empty', empty);
  $('copy-button').disabled = transcript.items.length === 0;
  $('clear-button').disabled = transcript.items.length === 0 && !partialEl.textContent;
  $('transcript-empty').hidden = !empty;
}
function renderItem(item) {
  if (item.kind === 'file') {
    return el('div', { class: 'final-head', 'data-testid': 'file-head' }, icon('i-file'), el('span', { text: `${item.name}${item.duration ? ` · ${fmtSeconds(item.duration)}` : ''}` }));
  }
  const p = el('p', { class: 'final-line', 'data-testid': 'final-line' });
  if (tsToggle.checked && item.end != null) p.append(el('span', { class: 'time', text: `${fmtClock(item.start || 0)}–${fmtClock(item.end)}` }));
  if (tsToggle.checked && item.words && item.words.length) {
    for (const w of item.words) p.append(el('span', { class: 'w', 'data-testid': 'word' }, el('span', { text: w.word }), el('small', { text: fmtClock(w.start) })));
  } else p.append(document.createTextNode(item.text));
  return p;
}
function renderTranscript() {
  listEl.replaceChildren(...transcript.items.map(renderItem));
  updateTranscriptUi();
}
function addItem(item) {
  transcript.items.push(item);
  const nearBottom = trEl.scrollHeight - trEl.scrollTop - trEl.clientHeight < 80;
  listEl.append(renderItem(item));
  updateTranscriptUi();
  if (nearBottom) trEl.scrollTop = trEl.scrollHeight;
}
function setPartial(text) {
  partialEl.textContent = text || '';
  updateTranscriptUi();
  trEl.scrollTop = trEl.scrollHeight;
}
tsToggle.checked = store.get('stimme-ts') === '1';
tsToggle.addEventListener('change', () => { store.set('stimme-ts', tsToggle.checked ? '1' : '0'); renderTranscript(); });
function transcriptText() {
  return transcript.items.map((i) => (i.kind === 'file' ? `[${i.name}]` : i.text)).join('\n');
}
$('copy-button').addEventListener('click', async () => {
  const text = transcriptText();
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const ta = el('textarea', { value: text }); ta.setAttribute('aria-hidden', 'true'); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
  }
  $('copy-status').textContent = ok ? 'Transkript kopiert.' : 'Kopieren nicht möglich.';
  toast(ok ? 'Transkript kopiert.' : 'Kopieren wurde vom Browser verhindert – bitte den Text markieren.');
});
$('clear-button').addEventListener('click', () => {
  transcript.items = []; partialEl.textContent = ''; renderTranscript();
  $('copy-status').textContent = 'Transkript gelöscht.';
});
updateTranscriptUi();

/* ------------------------------------------------------------------ Zuhören (Mikrofon) */
const mic = { state: 'idle', stream: null, ctx: null, node: null, ws: null, userStop: false, level: 0, target: 0, raf: 0, sent: 0, ready: null };
const stage = $('mic-stage');
function setMic(state, text) {
  mic.state = state;
  stage.dataset.state = state;
  $('mic-status').textContent = text;
  const active = state === 'listening';
  $('mic-button').setAttribute('aria-pressed', String(active));
  $('mic-label').textContent = active ? 'Aufnahme beenden' : 'Aufnahme starten';
  $('mic-icon').setAttribute('href', active ? '#i-stop' : '#i-mic');
  $('mic-button').disabled = state === 'stopping';
}
function micErrorText(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'PermissionDeniedError') return 'Der Zugriff auf das Mikrofon wurde verweigert. Erlaube ihn in den Browser-Einstellungen (Schloss-Symbol neben der Adresse) und versuche es noch einmal.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Es wurde kein Mikrofon gefunden. Bitte ein Mikrofon anschließen oder aktivieren.';
  if (n === 'NotReadableError' || n === 'AbortError') return 'Das Mikrofon lässt sich nicht öffnen – vermutlich nutzt es gerade eine andere Anwendung.';
  if (n === 'SecurityError') return 'Der Mikrofonzugriff braucht eine sichere Verbindung (HTTPS oder localhost).';
  return `Das Mikrofon konnte nicht gestartet werden (${n || 'unbekannter Fehler'}).`;
}
function levelLoop() {
  mic.raf = 0;
  mic.level += (mic.target - mic.level) * (mic.target > mic.level ? 0.6 : 0.14);
  stage.style.setProperty('--level', mic.level.toFixed(3));
  const m = $('level-meter'), v = Math.round(mic.level * 100);
  if (m.getAttribute('aria-valuenow') !== String(v)) m.setAttribute('aria-valuenow', String(v));
  if (mic.state === 'listening' || mic.level > 0.01) mic.raf = requestAnimationFrame(levelLoop);
}
function setLevel(rms) {
  const db = 20 * Math.log10(Math.max(rms, 1e-5));
  mic.target = clamp((db + 55) / 45, 0, 1);
  if (!mic.raf) mic.raf = requestAnimationFrame(levelLoop);
}
function socketUrl() {
  const u = new URL('v1/realtime/stt', location.href);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  return u;
}
function openSocket() {
  return new Promise((resolve, reject) => {
    const protocols = ['stimme.v1']; if (apiKey) protocols.push(`bearer.${apiKey}`);
    let ws;
    try { ws = new WebSocket(socketUrl(), protocols); } catch { reject(new Error('Die Verbindung zum Server konnte nicht aufgebaut werden.')); return; }
    ws.binaryType = 'arraybuffer';
    let opened = false;
    ws.onopen = () => { opened = true; resolve(ws); };
    ws.onclose = (ev) => {
      if (!opened) reject(new Error(health && health.auth_required ? 'Die Verbindung wurde abgelehnt – stimmt der API-Schlüssel?' : 'Die Verbindung zum Server ist fehlgeschlagen.'));
      else handleSocketClose(ev);
    };
  });
}
function onServerMessage(ev) {
  if (typeof ev.data !== 'string') return;
  let msg; try { msg = JSON.parse(ev.data); } catch { return; }
  if (msg.type === 'ready') { if (mic.ready) mic.ready.resolve(); }
  else if (msg.type === 'partial') setPartial(msg.text);
  else if (msg.type === 'final') { setPartial(''); addItem({ kind: 'text', text: msg.text, start: msg.start, end: msg.end, words: msg.words }); }
  else if (msg.type === 'error') {
    if (mic.ready) mic.ready.reject(Object.assign(new Error(msg.message), { code: msg.code }));
    else { mic.serverError = msg.message; }
  }
}
function handleSocketClose(ev) {
  const was = mic.state;
  if (mic.userStop || was === 'idle') return;
  const err = mic.serverError;
  mic.serverError = null;
  teardownAudio();
  setPartial('');
  setMic('error', 'Verbindung getrennt.');
  showError(err ? `Die Erkennung wurde vom Server beendet: ${err}` : `Die Verbindung zum Server wurde getrennt (Code ${ev.code}). Das bisherige Transkript bleibt erhalten.`, { label: 'Erneut verbinden', run: startMic });
}
function teardownAudio() {
  try { if (mic.node) { mic.node.port.onmessage = null; mic.node.disconnect(); } } catch { /* egal */ }
  if (mic.stream) mic.stream.getTracks().forEach((t) => t.stop());
  if (mic.ctx && mic.ctx.state !== 'closed') mic.ctx.close().catch(() => {});
  mic.node = null; mic.stream = null; mic.ctx = null; mic.target = 0;
}
function micFail(text, opts = {}) {
  const action = opts.action;
  teardownAudio();
  if (mic.ws) { mic.userStop = true; try { mic.ws.close(); } catch { /* egal */ } mic.ws = null; }
  setMic('error', opts.short || text);
  showError(text, action || { label: 'Erneut versuchen', run: startMic });
}
async function startMic() {
  if (mic.state === 'listening' || mic.state === 'connecting' || mic.state === 'stopping') return;
  hideError();
  mic.userStop = false; mic.serverError = null; mic.sent = 0;
  if (health && health.auth_required && !apiKey) { requestKey(); setMic('idle', 'Für diesen Server wird ein API-Schlüssel benötigt.'); return; }
  setMic('connecting', 'Mikrofon wird angefordert …');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { micFail('Dieser Browser kann nicht auf das Mikrofon zugreifen – oder die Seite ist nicht per HTTPS bzw. localhost geöffnet.'); return; }
  try {
    mic.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) { micFail(micErrorText(e)); return; }
  setMic('connecting', 'Verbinde mit dem Server …');
  try {
    mic.ws = await openSocket();
    mic.ws.onmessage = onServerMessage;
    mic.ready = {}; mic.ready.promise = new Promise((res, rej) => { mic.ready.resolve = res; mic.ready.reject = rej; });
    mic.ws.send(JSON.stringify({ type: 'config', sample_rate: 16000 }));
    setMic('connecting', 'Spracherkennung wird vorbereitet …');
    await Promise.race([mic.ready.promise, sleep(30000).then(() => { throw new Error('Die Spracherkennung antwortet nicht (Zeitüberschreitung).'); })]);
    mic.ready = null;
    const AC = window.AudioContext || window.webkitAudioContext;
    mic.ctx = new AC({ latencyHint: 'interactive' });
    await mic.ctx.audioWorklet.addModule('static/worklet.js');
    await mic.ctx.resume();
    const src = mic.ctx.createMediaStreamSource(mic.stream);
    mic.node = new AudioWorkletNode(mic.ctx, 'pcm16k', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { targetRate: 16000 } });
    mic.node.port.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'pcm') { if (mic.ws && mic.ws.readyState === 1) { mic.ws.send(d.buffer); mic.sent += d.buffer.byteLength; } }
      else if (d.type === 'level') setLevel(d.rms);
    };
    const mute = mic.ctx.createGain(); mute.gain.value = 0;
    src.connect(mic.node); mic.node.connect(mute); mute.connect(mic.ctx.destination);
    setMic('listening', 'Ich höre zu – sprich jetzt.');
    mic.raf = mic.raf || requestAnimationFrame(levelLoop);
  } catch (e) {
    mic.ready = null;
    const missing = e && /^stt_missing$/.test(e.code || '');
    micFail(e && (e.code || e.message) ? friendlyError(e) : 'Unbekannter Fehler beim Starten der Aufnahme.',
      { short: missing ? 'Spracherkennung nicht verfügbar – siehe Statusleiste.' : undefined });
    refreshHealth();
  }
}
async function stopMic() {
  if (mic.state !== 'listening') return;
  mic.userStop = true;
  setMic('stopping', 'Beende die Aufnahme …');
  try { mic.node.port.postMessage({ type: 'flush' }); } catch { /* egal */ }
  await sleep(120);
  const ws = mic.ws;
  teardownAudio();
  if (ws && ws.readyState === 1) {
    const closed = new Promise((res) => { const prev = ws.onclose; ws.onclose = (ev) => { if (prev) prev(ev); res(); }; });
    try { ws.send(JSON.stringify({ type: 'end' })); } catch { /* egal */ }
    await Promise.race([closed, sleep(5000)]);
    try { ws.close(); } catch { /* egal */ }
  }
  mic.ws = null;
  setMic('idle', transcript.items.length ? 'Aufnahme beendet. Zum Weitersprechen erneut tippen.' : 'Aufnahme beendet.');
  setPartial('');
  if (!mic.raf) mic.raf = requestAnimationFrame(levelLoop);
}
$('mic-button').addEventListener('click', () => { if (mic.state === 'listening') stopMic(); else startMic(); });
window.addEventListener('pagehide', () => { if (mic.ws) { try { mic.ws.close(); } catch { /* egal */ } } });

/* ------------------------------------------------------------------ Datei-Upload */
const dz = $('dropzone'), fileInput = $('file-input');
function setUploadStatus(text, state = 'idle') { const s = $('upload-status'); s.textContent = text; s.dataset.state = state; }
async function transcribeFile(file) {
  const maxMb = health ? health.limits.max_upload_mb : 50;
  if (file.size > maxMb * 1024 * 1024) { setUploadStatus(`„${file.name}“ ist zu groß (${fmt1.format(file.size / 1048576)} MB, erlaubt sind ${fmt0.format(maxMb)} MB).`, 'err'); return; }
  setUploadStatus(`„${file.name}“ wird hochgeladen und erkannt …`, 'busy');
  const t0 = performance.now();
  try {
    const fd = new FormData();
    fd.append('file', file); fd.append('response_format', 'verbose_json'); fd.append('language', 'de');
    const res = await api('v1/audio/transcriptions', { method: 'POST', body: fd });
    const j = await res.json();
    const wall = (performance.now() - t0) / 1000;
    addItem({ kind: 'file', name: file.name, duration: j.duration });
    const text = (j.text || '').trim();
    if (!text) { addItem({ kind: 'text', text: '(Kein Text erkannt.)', start: 0, end: null }); setUploadStatus(`„${file.name}“: keine Sprache erkannt.`, 'ok'); return; }
    const words = j.words || [];
    const segs = j.segments && j.segments.length ? j.segments : [{ start: 0, end: j.duration, text }];
    for (const s of segs) {
      const sw = words.filter((w) => w.start >= s.start - 1e-3 && w.end <= s.end + 1e-3);
      addItem({ kind: 'text', text: s.text, start: s.start, end: s.end, words: sw.length ? sw : undefined });
    }
    setUploadStatus(`„${file.name}“: ${fmtSeconds(j.duration)} Audio in ${fmtSeconds(wall)} erkannt.`, 'ok');
  } catch (e) {
    setUploadStatus(friendlyError(e), 'err');
    if (e instanceof ApiError && (e.status === 503 || e.status === 0)) refreshHealth();
  }
}
async function handleFiles(list) { for (const f of Array.from(list)) await transcribeFile(f); }
fileInput.addEventListener('change', async () => { await handleFiles(fileInput.files); fileInput.value = ''; });
for (const ev of ['dragenter', 'dragover']) dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag'); });
for (const ev of ['dragleave', 'drop']) dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag'); });
dz.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

/* ------------------------------------------------------------------ Start */
applyTheme();
if (location.hash === '#zuhoeren') selectTab(tabs[1]);
refreshHealth();
updateTtsButtons();
document.documentElement.dataset.ready = 'true';
