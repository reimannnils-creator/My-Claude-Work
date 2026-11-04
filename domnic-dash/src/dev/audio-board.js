// Dev-Harness: Sound-Board für alle SFX & Musik-Tracks + programmatischer Selbsttest.
// Bauen: node build.mjs --entry src/dev/audio-board.js --out <SCRATCH>/audio.html --title "Audio Board"
// Test:  node tools/shot.mjs --html <SCRATCH>/audio.html --wait 1500 --eval "return await window.__audioSelfTest()" --then 200
import { createAudio, renderMusic, TRACK_IDS, SFX_NAMES, trackInfo } from '../audio/audio.js';
import { renderSfx, SFX, SFX_INTENT } from '../audio/sfx.js';
import { analyzeBuffer } from '../audio/analyze.js';

const fakeSave = { data: { settings: { musicVolume: 0.6, sfxVolume: 0.8 } } };
const audio = createAudio(fakeSave);
window.__audio = audio;

// ------------------------------------------------------------------ UI
document.getElementById('boot')?.remove();
const ui = document.getElementById('ui') || document.body;
ui.style.pointerEvents = 'auto';
ui.style.overflow = 'auto';
const css = document.createElement('style');
css.textContent = `
  .ab{font:14px system-ui,sans-serif;color:#dfe8ff;padding:16px;max-width:1100px;margin:0 auto}
  .ab h1{font-size:20px;letter-spacing:.12em;color:#7fe8ff;margin:4px 0 12px}
  .ab h2{font-size:14px;color:#b8c6ff;margin:18px 0 8px;text-transform:uppercase;letter-spacing:.1em}
  .ab .grid{display:flex;flex-wrap:wrap;gap:6px}
  .ab button{background:#16204a;color:#dfe8ff;border:1px solid #2f4290;border-radius:8px;padding:7px 10px;cursor:pointer;font:inherit}
  .ab button:hover{background:#22306a}.ab button.on{background:#3a5bd9;border-color:#8fb0ff}
  .ab .row{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
  .ab label{display:flex;gap:8px;align-items:center}
  .ab pre{background:#0b1030;border:1px solid #233070;border-radius:8px;padding:10px;max-height:320px;overflow:auto;font:12px monospace}
`;
document.head.appendChild(css);
const root = document.createElement('div');
root.className = 'ab';
root.innerHTML = `<h1>DOMNIC DASH · AUDIO BOARD</h1>
  <div class="row">
    <label>Musik <input id="vm" type="range" min="0" max="1" step="0.01" value="0.6"></label>
    <label>SFX <input id="vs" type="range" min="0" max="1" step="0.01" value="0.8"></label>
    <label>Intensität <input id="vi" type="range" min="0" max="1" step="0.01" value="0"></label>
    <button id="pause">Pause aus</button>
    <button id="test">Selbsttest</button>
  </div>
  <h2>Musik</h2><div class="grid" id="mus"></div>
  <h2>SFX</h2><div class="grid" id="sfx"></div>
  <h2>Ausgabe</h2><pre id="log">Klicke einen Button (entsperrt Audio).</pre>`;
ui.appendChild(root);
const $ = (id) => root.querySelector('#' + id);
const log = (s) => { $('log').textContent = s; };
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock, true);
window.addEventListener('keydown', unlock, true);

for (const id of TRACK_IDS) {
  const b = document.createElement('button');
  const info = trackInfo(id);
  b.textContent = `${id} · ${info.bpm} BPM`;
  b.title = `${info.title} – ${info.bars} Takte, ${info.seconds.toFixed(0)} s`;
  b.onclick = () => { audio.unlock(); audio.music(id); root.querySelectorAll('#mus button').forEach((x) => x.classList.toggle('on', x === b)); log(`♪ ${info.title} (${id}) – ${info.bpm} BPM, ${info.scale}, ${info.bars} Takte`); };
  $('mus').appendChild(b);
}
{ const b = document.createElement('button'); b.textContent = '■ Stopp'; b.onclick = () => { audio.music(null); root.querySelectorAll('#mus button').forEach((x) => x.classList.remove('on')); }; $('mus').appendChild(b); }
for (const name of SFX_NAMES) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => { audio.unlock(); audio.sfx(name, { pan: 0 }); log(`sfx('${name}')  vorgerendert: ${audio.prerendered}/${SFX_NAMES.length}`); };
  $('sfx').appendChild(b);
}
{ const b = document.createElement('button'); b.textContent = 'shard-Serie 1.0→2.0';
  b.onclick = () => { audio.unlock(); for (let i = 0; i < 9; i++) setTimeout(() => audio.sfx('shard', { pitch: 1 + i / 8, pan: (i % 3 - 1) * 0.5 }), i * 110); };
  $('sfx').appendChild(b); }
$('vm').oninput = $('vs').oninput = () => audio.setVolumes(+$('vm').value, +$('vs').value);
$('vi').oninput = () => audio.setIntensity(+$('vi').value);
let paused = false;
$('pause').onclick = () => { paused = !paused; audio.setPaused(paused); $('pause').textContent = paused ? 'Pause AN' : 'Pause aus'; $('pause').classList.toggle('on', paused); };
$('test').onclick = async () => { log('Selbsttest läuft …'); const r = await window.__audioSelfTest(); log(JSON.stringify(r, null, 1)); };

function frame() { audio.update(1 / 60); requestAnimationFrame(frame); }
requestAnimationFrame(frame);

// ------------------------------------------------------------------ Selbsttest
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/**
 * Rendert jeden SFX und einige Takte jedes Tracks offline und prüft:
 * nicht stumm, peak < 1, keine NaN, sinnvolle Länge, SFX-Lautheit ±6 dB um den Median (nach Absicht-Offset).
 */
window.__audioSelfTest = async (opts = {}) => {
  const { sfx = true, music = true, bars = 8, startBar = 4, sr = 44100, verbose = false, raw = false } = opts;
  const t0 = performance.now();
  const problems = [];
  const sfxRes = [], musRes = [];
  if (sfx) {
    for (const name of SFX_NAMES) {
      const a = analyzeBuffer(await renderSfx(name, sr, !raw));
      sfxRes.push({ name, ...a });
      if (a.nan) problems.push(`${name}: NaN`);
      if (a.peak < 0.02) problems.push(`${name}: stumm (peak ${a.peak})`);
      if (a.peak >= 1) problems.push(`${name}: Clipping (peak ${a.peak})`);
      if (a.durationSec < 0.02 || a.durationSec > SFX[name].dur + 0.01) problems.push(`${name}: Länge ${a.durationSec}`);
    }
    const ref = median(sfxRes.map((e) => e.lufs - (SFX_INTENT[e.name] || 0)));
    for (const e of sfxRes) {
      e.dev = Math.round((e.lufs - (SFX_INTENT[e.name] || 0) - ref) * 10) / 10;
      if (Math.abs(e.lufs - ref) > 6) problems.push(`${e.name}: Lautheit ${e.lufs} LUFS weicht ${Math.round((e.lufs - ref) * 10) / 10} dB vom Median ab`);
    }
  }
  if (music) {
    for (const id of TRACK_IDS) {
      const info = trackInfo(id);
      if (info.errors.length) problems.push(...info.errors);
      const a = analyzeBuffer(await renderMusic(id, { bars, startBar, sr }));
      musRes.push({ name: id, bpm: info.bpm, ...a });
      if (a.nan) problems.push(`${id}: NaN`);
      if (a.peak < 0.05) problems.push(`${id}: stumm`);
      if (a.peak >= 1) problems.push(`${id}: Clipping (peak ${a.peak})`);
    }
    const ref = median(musRes.map((e) => e.lufs));
    for (const e of musRes) { e.dev = Math.round((e.lufs - ref) * 10) / 10; if (Math.abs(e.dev) > 4) problems.push(`${e.name}: Track-Lautheit weicht ${e.dev} dB ab`); }
  }
  const strip = (e) => (verbose ? e : { name: e.name, durationSec: e.durationSec, rms: e.rms, peak: e.peak, lufs: e.lufs, dev: e.dev });
  return {
    ok: problems.length === 0,
    problems,
    ms: Math.round(performance.now() - t0),
    sfxLufsRange: sfxRes.length ? [Math.min(...sfxRes.map((e) => e.lufs)), Math.max(...sfxRes.map((e) => e.lufs))] : null,
    music: musRes.map(strip),
    sfx: sfxRes.map(strip),
  };
};

/** Lautheit einzelner Drum-Instrumente eines Tracks. */
window.__audioDrums = async (id, bars = 8, startBar = 4) => {
  const out = { id };
  for (const d of ['kick', 'snare', 'clap', 'hat', 'ohat', 'perc', 'shaker', 'crash', 'tom']) {
    const a = analyzeBuffer(await renderMusic(id, { bars, startBar, solo: 'drums', drumOnly: d, master: false }));
    out[d] = a.lufs;
  }
  return out;
};

/** Stem-Analyse eines Tracks (Lautheit je Instrumentengruppe) – zum Abmischen. */
window.__audioStems = async (id, bars = 8, startBar = 4) => {
  const out = { id };
  for (const solo of ['drums', 'bass', 'pad', 'lead', 'arp']) {
    const a = analyzeBuffer(await renderMusic(id, { bars, startBar, solo, master: false }));
    out[solo] = { lufs: a.lufs, peak: a.peak };
  }
  const full = analyzeBuffer(await renderMusic(id, { bars, startBar, master: false }));
  out.full = { lufs: full.lufs, peak: full.peak };
  const comp = analyzeBuffer(await renderMusic(id, { bars, startBar }));
  out.master = { lufs: comp.lufs, peak: comp.peak };
  const ix = analyzeBuffer(await renderMusic(id, { bars, startBar, intensity: 1 }));
  out.intense = { lufs: ix.lufs, peak: ix.peak };
  return out;
};
