// Lokale Modelle (nur Desktop): Katalog, Downloads mit Fortschritt/Abbruch/Fortsetzen/Prüfsumme, Laufzeiten, Start, Test, Entfernen.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFile, fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import net from 'node:net';

const require = createRequire(import.meta.url);

// Laufzeiten: feste Versionen, SHA-256 am 19.12.2026 aus den Release-Dateien berechnet (die GitHub-API war gesperrt).
export const RUNTIMES = {
  'llama.cpp': {
    version: 'b13525', license: 'MIT', source: 'https://github.com/ggml-org/llama.cpp/releases/tag/b13525',
    assets: {
      'linux-x64': { url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13525/llama-b13525-bin-ubuntu-x64.tar.gz', size: 24794608, sha256: '986a28507e102befd988dea0c351f04ae808a79dad4f491174453bef0e4b647c' },
      'linux-x64-vulkan': { url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13525/llama-b13525-bin-ubuntu-vulkan-x64.tar.gz', size: 29456679, sha256: '22f551ed6467ce81367a712d8af7192eb2ab14531d9922e8f850d10b5ab2c68c' },
      'win32-x64': { url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13525/llama-b13525-bin-win-cpu-x64.zip', size: 27726400, sha256: 'efbf88ad0acd55fb7c34109fd4a0cf3b29c7b68aa9da56e6943f53456c8185a2' },
      'win32-x64-vulkan': { url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13525/llama-b13525-bin-win-vulkan-x64.zip', size: 31107089, sha256: '9329b384c20ee3f1ca38d7e7fef63ea0da37105cc6bbf2539d62e9001e9b4750' },
      'darwin-arm64': { url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13525/llama-b13525-bin-macos-arm64.tar.gz', size: 17859146, sha256: '350bab8000f30b204214ea9121a5b5c8b380ee8f31f18df555b4807cb5f93f8b' },
    },
  },
  'piper-voice:de_DE-thorsten-high': {
    version: 'sherpa-onnx tts-models', license: 'CC0 (Stimme), Apache-2.0 (Umpackung)', source: 'https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models',
    assets: { any: { url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-de_DE-thorsten-high.tar.bz2', size: 115591546, sha256: 'dd4ed1b0d42c30a1a4862fc2b243e8044d52b8889c9ff3d1e99e92028888bc4a' } },
  },
};
const plat = () => `${process.platform}-${process.arch}`;
export const INTEGRATED = new Set(['llama.cpp', 'whisper.cpp', 'piper']);

// ---------- Download mit Fortsetzen und Prüfsumme ----------
async function hashFile(f, h = crypto.createHash('sha256')) { for await (const c of fs.createReadStream(f)) h.update(c); return h; }
/**
 * Lädt url nach dest. Teilstand liegt in dest.part und wird mit Range fortgesetzt.
 * onProgress({done,total}); signal bricht ab (Teildatei bleibt für später).
 */
export async function download(url, dest, { size, sha256, signal, onProgress = () => {}, headers = {}, fetch: f = globalThis.fetch } = {}) {
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const part = dest + '.part';
  let have = 0; try { have = (await fsp.stat(part)).size; } catch {}
  if (size && have > size) { await fsp.rm(part); have = 0; }
  const h = crypto.createHash('sha256');
  if (have) await hashFile(part, h);
  if (!size || have < size) {
    const res = await f(url, { signal, redirect: 'follow', headers: { ...headers, ...(have ? { range: `bytes=${have}-` } : {}), 'user-agent': 'OpenHarness/1.0' } });
    if (have && res.status === 200) { await fsp.rm(part, { force: true }); return download(url, dest, { size, sha256, signal, onProgress, headers, fetch: f }); }
    if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status} beim Laden von ${url}`);
    const total = size || (have + +(res.headers.get('content-length') || 0));
    const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
    let done = have, last = 0;
    try {
      for await (const chunk of res.body) {
        h.update(chunk); done += chunk.length;
        if (!out.write(chunk)) await new Promise(r => out.once('drain', r));
        const now = Date.now(); if (now - last > 200) { last = now; onProgress({ done, total }); }
      }
    } finally { await new Promise(r => out.end(r)); }
    onProgress({ done, total });
  }
  const got = h.digest('hex');
  const st = await fsp.stat(part);
  if (size && st.size !== size) throw new Error(`Größe stimmt nicht (${st.size} statt ${size} Bytes). Download fortsetzen.`);
  if (sha256 && got !== sha256) { await fsp.rm(part, { force: true }); throw new Error(`Prüfsumme stimmt nicht: erwartet ${sha256.slice(0, 12)}…, erhalten ${got.slice(0, 12)}…. Datei verworfen.`); }
  await fsp.rename(part, dest);
  return { sha256: got, size: st.size };
}
function extract(archive, dir) {
  return new Promise((res, rej) => execFile('tar', ['-xf', archive, '-C', dir], { maxBuffer: 1 << 24 }, e => e ? rej(new Error('Entpacken fehlgeschlagen: ' + e.message)) : res()));
}
async function findFile(dir, name) {
  for (const e of await fsp.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = await findFile(p, name); if (r) return r; }
    else if (e.name === name) return p;
  }
  return null;
}
const freePort = () => new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

// ---------- WAV-Hilfen ----------
export function wavPCM16(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  return b;
}
export function resample(samples, from, to) {
  if (from === to) return samples;
  const n = Math.round(samples.length * to / from), out = new Float32Array(n), r = from / to;
  for (let i = 0; i < n; i++) { const x = i * r, j = Math.floor(x), f = x - j; out[i] = (samples[j] || 0) * (1 - f) + (samples[j + 1] || 0) * f; }
  return out;
}

// ---------- whisper.cpp im Kindprozess ----------
function addonDir() {
  const pkg = path.dirname(require.resolve('@kutalia/whisper-node-addon/package.json')).replace('app.asar', 'app.asar.unpacked');
  const map = { 'linux-x64': 'linux-x64', 'win32-x64': 'win32-x64', 'darwin-arm64': 'mac-arm64', 'darwin-x64': 'mac-x64' };
  const d = path.join(pkg, 'dist', map[plat()] || plat());
  if (!fs.existsSync(path.join(d, 'whisper.node'))) throw new Error(`whisper.cpp ist für ${plat()} nicht enthalten.`);
  return d;
}
export function whisperRun(model, pcm, lang) {
  const d = addonDir();
  const env = { ...process.env, LD_LIBRARY_PATH: d + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : ''), DYLD_LIBRARY_PATH: d, PATH: d + path.delimiter + (process.env.PATH || '') };
  const worker = path.join(path.dirname(fileURLToPath(import.meta.url)), 'whisper-worker.cjs').replace('app.asar', 'app.asar.unpacked');
  return new Promise((res, rej) => {
    const cp = fork(worker, [], { env, serialization: 'advanced', stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    let err = ''; cp.stderr.on('data', x => err = (err + x).slice(-2000));
    const t = setTimeout(() => { cp.kill(); rej(new Error('Spracherkennung: Zeitlimit')); }, 300000);
    cp.on('message', m => { clearTimeout(t); cp.kill(); m.ok ? res(m.r) : rej(new Error(m.error)); });
    cp.on('exit', c => { clearTimeout(t); if (c) rej(new Error('Spracherkennung beendet (' + c + '): ' + err.slice(-300))); });
    cp.send({ model, pcm: Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength), lang });
  });
}

// ---------- Piper im Kindprozess (bleibt für schnelle Folgeaufrufe offen) ----------
let piperCp = null, piperSeq = 0; const piperWait = new Map();
export function piperRun(voiceDir, text) {
  if (!piperCp || piperCp.exitCode != null) {
    const worker = path.join(path.dirname(fileURLToPath(import.meta.url)), 'piper-worker.cjs').replace('app.asar', 'app.asar.unpacked');
    piperCp = fork(worker, [], { serialization: 'advanced', stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    piperCp.on('message', m => { const w = piperWait.get(m.id); if (!w) return; piperWait.delete(m.id); m.ok ? w.res({ samples: new Float32Array(new Uint8Array(m.samples).buffer), rate: m.rate }) : w.rej(new Error(m.error)); });
    piperCp.on('exit', () => { for (const w of piperWait.values()) w.rej(new Error('Sprachausgabe beendet')); piperWait.clear(); });
    piperCp.unref?.();
  }
  const id = ++piperSeq;
  return new Promise((res, rej) => { piperWait.set(id, { res, rej }); piperCp.send({ id, dir: voiceDir, text, threads: Math.min(4, os.cpus().length) }); });
}
export function stopPiper() { try { piperCp?.kill(); } catch {} piperCp = null; }
// PCM16/Float32-WAV lesen (mono oder Kanal 1)
export function readWav(buf) {
  let o = 12, fmt = null, data = null;
  while (o + 8 <= buf.length) { const id = buf.toString('ascii', o, o + 4), n = buf.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { tag: buf.readUInt16LE(o + 8), ch: buf.readUInt16LE(o + 10), rate: buf.readUInt32LE(o + 12), bits: buf.readUInt16LE(o + 22) }; if (id === 'data') { data = buf.subarray(o + 8, o + 8 + n); break; } o += 8 + n + (n & 1); }
  if (!fmt || !data) throw new Error('Keine gültige WAV-Datei');
  const step = fmt.bits / 8 * fmt.ch, n = Math.floor(data.length / step), out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = fmt.bits === 16 ? data.readInt16LE(i * step) / 32768 : fmt.bits === 32 && fmt.tag === 3 ? data.readFloatLE(i * step) : 0;
  return { samples: out, sampleRate: fmt.rate };
}

// ---------- Verwaltung ----------
export async function createLocal({ dir, catalogFile, fetch: fetchImpl = globalThis.fetch }) {
  await fsp.mkdir(dir, { recursive: true });
  const catalog = JSON.parse(await fsp.readFile(catalogFile, 'utf8'));
  const byId = new Map(catalog.models.map(m => [m.id, m]));
  const stateFile = path.join(dir, 'state.json');
  let state; try { state = JSON.parse(await fsp.readFile(stateFile, 'utf8')); } catch { state = { models: {}, runtimes: {}, gpu: false }; }
  const save = () => fsp.writeFile(stateFile, JSON.stringify(state, null, 2));
  const jobs = new Map(); // id -> {ac, done, total}
  let server = null; // {proc, port, id, log}
  let tts = null, ttsId = null;
  const slug = id => id.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const mdir = id => path.join(dir, 'models', slug(id));
  const integrated = m => m.integrated !== false && (m.runtime === 'llama.cpp' || m.runtime === 'whisper.cpp' || m.runtime === 'piper');

  function filesOf(m, variant) {
    if (m.runtime === 'piper') return [{ ...RUNTIMES['piper-voice:de_DE-thorsten-high'].assets.any, path: 'voice.tar.bz2', archive: true }];
    const main = variant != null && m.variants?.[variant] ? [m.variants[variant]] : m.files;
    return [...main, ...(m.projector ? [{ ...m.projector, projector: true }] : [])];
  }
  async function diskFree() { try { const s = await fsp.statfs(dir); return s.bavail * s.bsize; } catch { return null; } }

  async function ensureRuntime(name, emit) {
    if (name === 'whisper.cpp') { addonDir(); return { ok: true }; }
    if (name === 'piper') { require.resolve('sherpa-onnx-node'); return { ok: true }; }
    const R = RUNTIMES[name]; if (!R) throw new Error(`Laufzeit ${name} ist nicht integriert.`);
    const key = plat() + (state.gpu && R.assets[plat() + '-vulkan'] ? '-vulkan' : '');
    const a = R.assets[key]; if (!a) throw new Error(`Für ${plat()} gibt es von ${name} ${R.version} kein fertiges Paket.`);
    const rdir = path.join(dir, 'runtimes', `${name}-${R.version}-${key}`);
    const st = state.runtimes[key];
    if (st?.bin && fs.existsSync(st.bin)) return st;
    const arc = path.join(dir, 'runtimes', path.basename(new URL(a.url).pathname));
    emit?.({ t: 'runtime', name, phase: 'download' });
    await download(a.url, arc, { fetch: fetchImpl, size: a.size, sha256: a.sha256, onProgress: p => emit?.({ t: 'runtime', name, phase: 'download', ...p }) });
    await fsp.mkdir(rdir, { recursive: true });
    await extract(arc, rdir); await fsp.rm(arc, { force: true });
    const bin = await findFile(rdir, process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
    if (!bin) throw new Error('llama-server nicht im Paket gefunden.');
    if (process.platform !== 'win32') await fsp.chmod(bin, 0o755);
    state.runtimes[key] = { bin, version: R.version, sha256: a.sha256, installed: Date.now() }; await save();
    emit?.({ t: 'runtime', name, phase: 'ready' });
    return state.runtimes[key];
  }

  const api = {
    async list() {
      const free = await diskFree();
      return {
        platform: plat(), ram: os.totalmem(), free, gpu: state.gpu, dir,
        running: server ? { id: server.id, port: server.port } : null,
        runtimes: Object.fromEntries(Object.entries(RUNTIMES).map(([k, r]) => [k, { version: r.version, available: !!(r.assets[plat()] || r.assets.any), installed: Object.keys(state.runtimes).some(x => x.startsWith(plat())) }])),
        models: catalog.models.map(m => ({
          id: m.id, name: m.name, vendor: m.vendor, origin: m.origin, class: m.class, modalities: m.modalities, runtime: m.runtime, license: m.license, gated: m.gated,
          size: m.size_bytes, size_gb: m.size_gb, ram_gb: m.ram_gb, vram_gb: m.vram_gb_full_offload, platforms: m.platforms, note: m.note, source: m.source,
          integrated: integrated(m), fits: m.ram_gb ? m.ram_gb * 1024 ** 3 <= os.totalmem() : true,
          installed: !!state.models[m.id], partial: !state.models[m.id] && fs.existsSync(mdir(m.id)),
          job: jobs.get(m.id) ? { done: jobs.get(m.id).done, total: jobs.get(m.id).total } : null,
          files: filesOf(m).map(f => ({ path: f.path, size: f.size, sha256: f.sha256, url: f.url })),
        })),
      };
    },
    async setGpu(on) { state.gpu = !!on; await save(); return state.gpu; },
    async download(id, opts = {}, emit = () => {}) {
      const m = byId.get(id); if (!m) throw new Error('Unbekanntes Modell');
      if (!integrated(m)) throw new Error(`${m.name} braucht die Laufzeit „${m.runtime}“, die OpenHarness nicht mitbringt.`);
      if (jobs.has(id)) throw new Error('Download läuft bereits.');
      const files = filesOf(m, opts.variant);
      const total = files.reduce((s, f) => s + (f.size || 0), 0);
      let have = 0; for (const f of files) { const p = path.join(mdir(id), path.basename(f.path)); try { have += fs.existsSync(p) ? f.size : (await fsp.stat(p + '.part')).size; } catch {} }
      const free = await diskFree();
      if (free != null && free < (total - have) * 1.05 + 200e6) throw new Error(`Zu wenig Speicher: ${(free / 1e9).toFixed(1)} GB frei, ${((total - have) / 1e9).toFixed(1)} GB nötig.`);
      const ac = new AbortController(); const job = { ac, done: have, total }; jobs.set(id, job);
      emit({ t: 'progress', id, done: have, total });
      (async () => {
        try {
          await ensureRuntime(m.runtime === 'piper' ? 'piper' : m.runtime, ev => emit({ ...ev, id }));
          let base = 0; const t0 = Date.now(); const startDone = have;
          for (const f of files) {
            const dest = path.join(mdir(id), path.basename(f.path));
            if (!fs.existsSync(dest)) {
              await download(f.url, dest, { fetch: fetchImpl, size: f.size, sha256: f.sha256, signal: ac.signal, onProgress: p => { job.done = base + p.done; const sp = (job.done - startDone) / Math.max(.001, (Date.now() - t0) / 1000); emit({ t: 'progress', id, done: job.done, total, speed: sp, file: f.path }); } });
              if (f.archive) { await extract(dest, mdir(id)); }
            }
            base += f.size || 0; job.done = base;
          }
          state.models[id] = { files: files.map(f => ({ path: path.basename(f.path), sha256: f.sha256, projector: !!f.projector })), installed: Date.now(), variant: opts.variant ?? null };
          await save();
          emit({ t: 'done', id });
        } catch (e) { emit(ac.signal.aborted ? { t: 'cancelled', id, done: job.done, total } : { t: 'error', id, message: e.message }); }
        finally { jobs.delete(id); }
      })();
      return { started: true, total, have };
    },
    async cancel(id) { jobs.get(id)?.ac.abort(); return true; },
    async remove(id) {
      if (server?.id === id) await api.stop();
      stopPiper();
      jobs.get(id)?.ac.abort();
      await fsp.rm(mdir(id), { recursive: true, force: true });
      delete state.models[id]; await save(); return true;
    },
    async start(id, opts = {}, emit = () => {}) {
      const m = byId.get(id); const st = state.models[id];
      if (!m || !st) throw new Error('Modell ist nicht installiert.');
      if (m.runtime !== 'llama.cpp') return { ok: true, note: 'Wird bei Bedarf im Prozess geladen.' };
      await api.stop();
      const rt = await ensureRuntime('llama.cpp', emit);
      const port = await freePort();
      const main = path.join(mdir(id), st.files.find(f => !f.projector).path);
      const proj = st.files.find(f => f.projector);
      const args = ['-m', main, '--host', '127.0.0.1', '--port', String(port), '-c', String(opts.ctx || 8192), '--jinja', '--alias', id, '--no-webui'];
      if (proj) args.push('--mmproj', path.join(mdir(id), proj.path));
      if (state.gpu || process.platform === 'darwin') args.push('-ngl', '999');
      const proc = spawn(rt.bin, args, { cwd: path.dirname(rt.bin), env: { ...process.env, LD_LIBRARY_PATH: path.dirname(rt.bin) + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '') }, windowsHide: true });
      server = { proc, port, id, log: '' };
      const add = d => { server && (server.log = (server.log + d).slice(-8000)); };
      proc.stdout.on('data', add); proc.stderr.on('data', add);
      proc.on('exit', code => { if (server?.proc === proc) { emit({ t: 'stopped', id, code }); server = null; } });
      const t0 = Date.now();
      while (Date.now() - t0 < 180000) {
        if (!server || server.proc !== proc) throw new Error('llama-server hat sich beendet (Code ' + proc.exitCode + ').');
        try { const r = await fetch(`http://127.0.0.1:${port}/health`); if (r.ok) { emit({ t: 'started', id, port }); return { ok: true, port, base: `http://127.0.0.1:${port}/v1`, ms: Date.now() - t0 }; } } catch {}
        await new Promise(r => setTimeout(r, 300));
      }
      await api.stop(); throw new Error('llama-server antwortet nicht.');
    },
    async stop() {
      if (!server) return true;
      const p = server.proc; server = null;
      p.kill(); await new Promise(r => { const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch {} r(); }, 4000); p.once('exit', () => { clearTimeout(t); r(); }); });
      return true;
    },
    async log() { return server?.log || ''; },
    /** Echter Test je Klasse. Gibt Ergebnis und Laufzeit zurück. */
    async test(id, opts = {}) {
      const m = byId.get(id); if (!state.models[id]) throw new Error('Modell ist nicht installiert.');
      const t0 = Date.now();
      if (m.runtime === 'piper') {
        const wav = await api.speak(id, opts.text || 'Hallo, hier spricht OpenHarness. Das lokale Sprachmodell funktioniert.');
        return { ok: true, kind: 'tts', ms: Date.now() - t0, seconds: wav.seconds, bytes: wav.wav.length, file: wav.file };
      }
      if (m.runtime === 'whisper.cpp') {
        let file = opts.wav;
        if (!file) { const v = Object.keys(state.models).find(k => byId.get(k)?.runtime === 'piper'); if (!v) throw new Error('Für den Test bitte zuerst die Piper-Stimme laden (erzeugt die Testsprache) oder eine WAV-Datei angeben.'); file = (await api.speak(v, opts.text || 'Heute testen wir die lokale Spracherkennung von OpenHarness.')).file; }
        const r = await api.transcribe(id, file);
        return { ok: true, kind: 'stt', ms: Date.now() - t0, text: r.text, source: opts.text || 'Heute testen wir die lokale Spracherkennung von OpenHarness.' };
      }
      if (m.runtime !== 'llama.cpp') throw new Error('Kein Test für diese Laufzeit.');
      if (server?.id !== id) await api.start(id);
      const msgs = [{ role: 'user', content: opts.prompt || (m.class === 'coding' ? 'Write a Python function is_prime(n) that returns True if n is prime. Only code.' : 'Antworte nur mit einem Wort: Wie heißt die Hauptstadt von Frankreich?') }];
      if (m.modalities?.includes('image') || m.class === 'vision' || m.projector) {
        msgs[0].content = [{ type: 'text', text: 'Welche Farbe hat die Fläche auf diesem Bild? Antworte mit einem Wort auf Deutsch.' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,' + redSquarePNG() } }];
      }
      const r = await fetch(`http://127.0.0.1:${server.port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: id, messages: msgs, max_tokens: m.class === 'coding' ? 120 : 48, temperature: 0 }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'Fehler');
      return { ok: true, kind: msgs[0].content.push ? 'vision' : 'text', ms: Date.now() - t0, text: j.choices?.[0]?.message?.content, tokens: j.usage, timings: j.timings };
    },
    async speak(id, text) {
      const st = state.models[id]; if (!st) throw new Error('Stimme nicht installiert');
      const r = await piperRun(path.join(mdir(id), 'vits-piper-de_DE-thorsten-high'), text);
      const wav = wavPCM16(r.samples, r.rate);
      const file = path.join(dir, 'tmp', `tts-${Date.now()}.wav`); await fsp.mkdir(path.dirname(file), { recursive: true }); await fsp.writeFile(file, wav);
      return { wav, file, seconds: r.samples.length / r.rate, samples: r.samples, rate: r.rate };
    },
    async transcribe(id, wavFile, lang = 'de') {
      const st = state.models[id]; if (!st) throw new Error('Whisper-Modell nicht installiert');
      // auf 16 kHz mono bringen; Erkennung läuft in eigenem Prozess (Bibliothekspfad)
      const w = readWav(await fsp.readFile(wavFile));
      const pcm = resample(w.samples, w.sampleRate, 16000);
      const r = await whisperRun(path.join(mdir(id), st.files[0].path), pcm, lang);
      const segs = r.transcription || r;
      const text = Array.isArray(segs) ? segs.map(s => Array.isArray(s) ? s[s.length - 1] : (s.text ?? s)).join(' ').replace(/\s+/g, ' ').trim() : String(segs);
      return { text, raw: r };
    },
    async setActive() { return server ? `http://127.0.0.1:${server.port}/v1` : null; },
  };
  return {
    api, dir, base: () => server ? `http://127.0.0.1:${server.port}/v1` : null,
    caps: id => { const m = byId.get(id); return m ? { text: true, tools: m.class !== 'vision', vision: !!m.projector, thinking: false } : null; },
    shutdown: () => { stopPiper(); try { server?.proc.kill(); } catch {} for (const j of jobs.values()) j.ac.abort(); },
    state: () => state,
  };
}

// 64×64 rotes Quadrat als PNG (für den Bildtest), ohne Abhängigkeiten erzeugt
function redSquarePNG() {
  const W = 64, raw = Buffer.alloc((W * 3 + 1) * W);
  for (let y = 0; y < W; y++) { raw[y * (W * 3 + 1)] = 0; for (let x = 0; x < W; x++) { const o = y * (W * 3 + 1) + 1 + x * 3; raw[o] = 220; raw[o + 1] = 20; raw[o + 2] = 30; } }
  const zlib = require('node:zlib'); const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
