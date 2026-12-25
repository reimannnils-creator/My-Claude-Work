// Host-Abstraktion: dieselbe Oberfläche läuft im Desktop (Electron, window.oh), am lokalen Server (fetch/SSE)
// und als Artefakt (window.claude, eingebautes Modell, Verlauf in IndexedDB, ohne Werkzeuge).
import { TYPES, TYPE_IDS, validateArtifact } from './shared/artifacts.js';

class ServerHost {
  kind = 'server';
  async api(path, opts = {}) {
    const r = await fetch('/api/' + path, { ...opts, headers: { 'content-type': 'application/json', 'x-oh': '1', ...(opts.headers || {}) }, body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body });
    const j = await r.json().catch(() => ({ error: 'HTTP ' + r.status }));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  }
  info() { return this.api('info'); }
  saveSettings(p) { return this.api('settings', { method: 'POST', body: p }); }
  setKey(provider, key) { return this.api('keys', { method: 'POST', body: { provider, key } }); }
  testKey(provider, key) { return this.api('keys/test', { method: 'POST', body: { provider, key } }); }
  models(provider) { return this.api('models?provider=' + encodeURIComponent(provider)); }
  prompt(provider, model) { return this.api(`prompt?provider=${encodeURIComponent(provider)}&model=${encodeURIComponent(model)}`); }
  sessions() { return this.api('sessions'); }
  session(id) { return this.api('sessions/' + id); }
  newSession(p) { return this.api('sessions', { method: 'POST', body: p || {} }); }
  renameSession(id, title) { return this.api(`sessions/${id}/rename`, { method: 'POST', body: { title } }); }
  deleteSession(id) { return this.api('sessions/' + id, { method: 'DELETE', body: {} }); }
  rewind(id, msgId, files = true) { return this.api(`sessions/${id}/rewind`, { method: 'POST', body: { msgId, files } }); }
  approve(id, answer) { return this.api('approve', { method: 'POST', body: { id, answer } }); }
  commands() { return this.api('commands'); }
  memoryList() { return this.api('memory'); }
  memoryRead(n) { return this.api('memory/' + encodeURIComponent(n)); }
  memoryWrite(b) { return this.api('memory', { method: 'PUT', body: b }); }
  memoryRemove(n) { return this.api('memory/' + encodeURIComponent(n), { method: 'DELETE', body: {} }); }
  memoryClear() { return this.api('memory/clear', { method: 'POST', body: {} }); }
  stop(run) { return this.api('stop', { method: 'POST', body: { run } }); }
  async tts(text, voice) { const r = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json', 'x-oh': '1' }, body: JSON.stringify({ text, voice }) }); if (!r.ok) throw new Error((await r.json()).error); return await r.blob(); }
  voices() { return this.api('voices'); }
  /** Startet einen Lauf; onEvent erhält jedes Ereignis. Rückgabe: {abort()} */
  run(req, onEvent) {
    const ac = new AbortController(); let runId = null, ended = false;
    const emit = ev => { if (ev.run) runId = ev.run; if (ev.t === 'run_end') ended = true; onEvent(ev); };
    (async () => {
      try {
        const r = await fetch('/api/run', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-oh': '1' }, body: JSON.stringify(req) });
        const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { value, done } = await rd.read(); if (done) break;
          buf += dec.decode(value, { stream: true }); let i;
          while ((i = buf.indexOf('\n\n')) >= 0) { const raw = buf.slice(0, i); buf = buf.slice(i + 2); const d = raw.split('\n').filter(l => l.startsWith('data: ')).map(l => l.slice(6)).join(''); if (d) emit(JSON.parse(d)); }
        }
      } catch (e) { if (e.name !== 'AbortError') onEvent({ t: 'error', message: e.message }); else onEvent({ t: 'done', stop: 'stopped' }); }
      if (!ended) onEvent({ t: 'run_end' });
    })();
    // Anhalten: Server beendet Stream, Werkzeuge und offene Freigaben; der Stream liefert das Ende noch aus
    return { abort: () => { if (runId) this.stop(runId).catch(() => {}); setTimeout(() => { if (!ended) ac.abort(); }, runId ? 4000 : 0); } };
  }
}

class DesktopHost {
  kind = 'desktop';
  constructor(b) { this.b = b; }
  info() { return this.b.invoke('info'); }
  saveSettings(p) { return this.b.invoke('settings', p); }
  setKey(provider, key) { return this.b.invoke('keys:set', provider, key); }
  testKey(provider, key) { return this.b.invoke('keys:test', provider, key); }
  models(provider) { return this.b.invoke('models', provider); }
  prompt(provider, model) { return this.b.invoke('prompt', provider, model); }
  sessions() { return this.b.invoke('sessions'); }
  session(id) { return this.b.invoke('session', id); }
  newSession(p) { return this.b.invoke('session:new', p || {}); }
  renameSession(id, t) { return this.b.invoke('session:rename', id, t); }
  deleteSession(id) { return this.b.invoke('session:delete', id); }
  rewind(id, msgId, files = true) { return this.b.invoke('session:rewind', id, msgId, files); }
  approve(id, a) { return this.b.invoke('approve', id, a); }
  commands() { return this.b.invoke('commands'); }
  memoryList() { return this.b.invoke('memory:list'); }
  memoryRead(n) { return this.b.invoke('memory:read', n); }
  memoryWrite(b) { return this.b.invoke('memory:write', b); }
  memoryRemove(n) { return this.b.invoke('memory:remove', n); }
  memoryClear() { return this.b.invoke('memory:clear'); }
  stop(run, opts) { return this.b.invoke('stop', run, opts); }
  pickFolder() { return this.b.invoke('pick-folder'); }
  async tts(text, voice) { const buf = await this.b.invoke('tts', text, voice); return new Blob([buf], { type: 'audio/mpeg' }); }
  voices() { return this.b.invoke('voices'); }
  run(req, onEvent) {
    const ch = 'run:' + Math.random().toString(36).slice(2);
    const off = this.b.on(ch, ev => { onEvent(ev); if (ev.t === 'run_end') off(); });
    let runId = null;
    const off2 = this.b.on(ch, ev => { if (ev.run) runId = ev.run; });
    this.b.invoke('run', req, ch).catch(e => onEvent({ t: 'error', message: e.message }));
    return { abort: (all = true) => { off2(); this.b.invoke('stop', runId, { all }); } };
  }
  local(cmd, ...a) { return this.b.invoke('local:' + cmd, ...a); }
}

// ---------- Artefakt: eingebautes Modell über window.claude ----------
export const IDB = (() => {
  let db;
  const open = () => db ||= new Promise((res, rej) => { const r = indexedDB.open('openharness', 1); r.onupgradeneeded = () => r.result.createObjectStore('s', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('s', mode); const st = t.objectStore('s'); const r = fn(st); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); }); };
  return { all: () => tx('readonly', s => s.getAll()), get: id => tx('readonly', s => s.get(id)), put: v => tx('readwrite', s => s.put(v)), del: id => tx('readwrite', s => s.delete(id)) };
})();
export const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-5);

// Artefakt-Ansicht: das eingebaute Modell hat keine Werkzeugaufrufe. Artefakte und Gedächtnis laufen deshalb über Textblöcke
// (```artifact … ``` / ```memory … ```), die hier mit denselben Prüfungen wie im Kern ausgewertet werden.
const MEMKEY = 'oh:memory';
export const memLoad = () => { try { return JSON.parse(localStorage.getItem(MEMKEY) || '[]'); } catch { return []; } };
const memSave = l => localStorage.setItem(MEMKEY, JSON.stringify(l));
const SECRET = /(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|xi-[a-z0-9]{10,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|\b(?:api[_ -]?key|passwort|password|kennwort|token|secret|schlüssel)\b\s*[:=])/i;
const BLOCK = /```(artifact|memory)[ \t]*\n([\s\S]*?)\n```/g;

export class ArtifactHost {
  kind = 'artifact';
  constructor(claude) { this.claude = claude; this.runs = new Map(); }
  async info() {
    return {
      host: 'artifact', platform: navigator.platform, promptVersion: '1.3.0', settings: { permMode: 'plan', network: false },
      providers: { claude: { label: 'Claude (in diesem Artefakt)', chat: true, nokey: true, hasKey: true } },
      features: { fs: false, shell: false, git: false, localModels: false, opendive: false, keyStorage: 'Nicht nötig: das Artefakt nutzt das Claude-Konto der angemeldeten Person.', byokHint: 'Eigene Schlüssel (OpenAI, Anthropic, Google, Scaleway, ElevenLabs) gehen in der Desktop-App und mit dem lokalen Server (npm run web).' },
    };
  }
  async saveSettings(p) { Object.assign(this._st ||= { permMode: 'plan', network: false, memory: true }, p); return this._st; }
  async commands() { return { commands: [] }; }
  async memoryList() { return { notes: memLoad().map(n => ({ ...n, body: undefined })).sort((a, b) => b.updated - a.updated), enabled: (this._st?.memory) !== false }; }
  async memoryRead(n) { return memLoad().find(x => x.name === n) || null; }
  async memoryWrite(b) { return this._memWrite(b); }
  async memoryRemove(n) { const l = memLoad(); const k = l.filter(x => x.name !== n); memSave(k); return { ok: k.length < l.length }; }
  async memoryClear() { const n = memLoad().length; memSave([]); return { removed: n }; }
  async setKey() { throw new Error('Im Artefakt werden keine Schlüssel gespeichert.'); }
  async testKey() { return { ok: true, count: 1, sample: ['claude'] }; }
  async models() { return { models: [{ id: 'claude', name: 'Claude (eingebaut)', caps: { text: true, vision: true, tools: false } }] }; }
  async prompt() { return { system: this.system(), version: '1.3.0', tools: [] }; }
  system() {
    return this.base() + this.extras();
  }
  extras() {
    const types = TYPE_IDS.map(t => `- ${t} (${TYPES[t].label}): ${TYPES[t].doc}`).join('\n');
    const mem = this._st?.memory === false ? '' : memLoad().slice(0, 40).map(n => `- ${n.name} (${n.type}): ${n.description || 'ohne Beschreibung'}`).join('\n');
    return `\n\nArtefakte: Wenn die Person ein Dokument, eine Tabelle, Folien, ein Diagramm, eine Webseite o. Ä. will, gib es als Artefakt aus, nicht als Fließtext. Ein Artefakt ist genau ein Codeblock der Form\n\`\`\`artifact\n{"action":"create","type":"…","title":"…","content":{…}}\n\`\`\`\n(Änderung: "action":"update","id":"<ID aus der Bestätigung>", gleicher Typ). Nur diese Typen und genau diese Inhaltsformen sind erlaubt, alles ohne Netz und ohne externe Dateien:\n${types}\nGültiges JSON, Strings mit \\n statt Zeilenumbrüchen. Schreibe vor oder nach dem Block höchstens ein, zwei Sätze.${this._st?.memory === false ? '' : `\n\nGedächtnis: Dauerhaftes (Vorlieben, Projektfakten) speicherst du mit einem Block \`\`\`memory\n{"action":"write","name":"…","description":"…","type":"user|feedback|project|reference","body":"…"}\n\`\`\` (löschen: {"action":"remove","name":"…"}). Nie Zugangsdaten. Sag der Person kurz, dass du etwas gespeichert hast.${mem ? `\nBisherige Notizen:\n${mem}` : ''}`}\n\nGrenzen dieser Ansicht: keine Dateien, keine Befehle, kein Python, keine Websuche.`;
  }
  base() {
    return 'Du bist OpenHarness, ein Assistent für die Arbeit im freigegebenen Projekt. Antworte in der Sprache, die die Person verwendet. Liefere konkrete, überprüfbare Ergebnisse und halte Erklärungen so kurz, wie es die Aufgabe erlaubt.\n<laufzeit version="1.0.0">Host: OpenHarness Web (Artefakt). Keine Werkzeuge, kein Projektordner, keine Dateien. Nenne diese Grenzen, wenn sie für die Aufgabe relevant sind.</laufzeit>';
  }
  async sessions() { return (await IDB.all()).map(s => ({ id: s.id, title: s.title, updated: s.updated, model: 'claude', provider: 'claude', count: s.messages.length })).sort((a, b) => b.updated - a.updated); }
  async session(id) { return IDB.get(id); }
  async newSession() { const s = { id: rid(), title: 'Neuer Chat', created: Date.now(), updated: Date.now(), messages: [], checkpoints: [] }; await IDB.put(s); return s; }
  async renameSession(id, t) { const s = await IDB.get(id); s.title = t; await IDB.put(s); return s; }
  async deleteSession(id) { await IDB.del(id); }
  async rewind(id, msgId) { const s = await IDB.get(id); const i = s.messages.findIndex(m => m.id === msgId); s.messages = s.messages.slice(0, i); await IDB.put(s); return { restored: [], session: s }; }
  extract(s, text, ev) {
    const uses = [], results = [], events = []; let clean = '', last = 0;
    for (const m of text.matchAll(BLOCK)) {
      clean += text.slice(last, m.index); last = m.index + m[0].length;
      const id = 'tu' + rid(); let out, err = false, input = {};
      try {
        const j = JSON.parse(m[2]);
        if (m[1] === 'memory') {
          if (this._st?.memory === false) throw new Error('Das Gedächtnis ist in den Einstellungen ausgeschaltet.');
          input = { action: j.action, name: j.name };
          if (j.action === 'remove') { const ok = (memLoad().some(n => n.name === j.name)); const l = memLoad().filter(n => n.name !== j.name); memSave(l); out = ok ? `Gelöscht: ${j.name}` : `Kein Eintrag „${j.name}“.`; if (ok) events.push({ t: 'memory', action: 'remove', name: j.name }); }
          else if (j.action === 'write') { const r = this._memWrite(j); out = `Gespeichert: ${r.name}${r.existed ? ' (aktualisiert)' : ''}`; events.push({ t: 'memory', action: r.existed ? 'update' : 'write', name: r.name, description: j.description || '' }); }
          else throw new Error('action: write oder remove.');
        } else {
          input = { action: j.action, type: j.type, title: j.title };
          const bad = validateArtifact({ type: j.type, content: j.content }); if (bad) throw new Error(bad);
          s.artifacts ||= {}; let a;
          if (j.action === 'update') { a = s.artifacts[j.id]; if (!a) throw new Error(`Kein Artefakt mit der ID „${j.id}“. Vorhanden: ${Object.keys(s.artifacts).join(', ') || 'keine'}.`); if (a.type !== j.type) throw new Error(`Der Typ eines Artefakts lässt sich nicht ändern (${a.type}).`); a.versions.push({ v: a.versions.length + 1, content: j.content, ts: Date.now() }); if (j.title) a.title = j.title; }
          else { a = { id: 'a' + [...crypto.getRandomValues(new Uint8Array(5))].map(b => b.toString(16).padStart(2, '0')).join(''), type: j.type, title: String(j.title || TYPES[j.type].label).slice(0, 120), created: Date.now(), versions: [{ v: 1, content: j.content, ts: Date.now() }] }; s.artifacts[a.id] = a; }
          const cur = a.versions.at(-1); events.push({ t: 'artifact', artifact: { id: a.id, type: a.type, title: a.title, version: cur.v, versions: a.versions.length, content: cur.content, createdAt: a.created } });
          out = `Artefakt ${j.action === 'update' ? 'aktualisiert' : 'erstellt'}: ${a.id} (${TYPES[a.type].label}, „${a.title}“, Fassung ${cur.v}). Es wird der Person neben dem Chat angezeigt.`;
        }
      } catch (e) { out = (m[1] === 'artifact' ? 'Artefakt abgelehnt: ' : 'Gedächtnis: ') + e.message + (e instanceof SyntaxError ? ' (kein gültiges JSON)' : ''); err = true; }
      uses.push({ type: 'tool_use', id, name: m[1], input }); results.push({ id, text: out, err });
    }
    clean += text.slice(last); void ev;
    return { text: clean.replace(/\n{3,}/g, '\n\n').trim(), uses, results, events };
  }
  _memWrite(b) {
    const name = String(b.name || '').trim(), body = String(b.body || '').trim(), description = String(b.description || '').replace(/\s+/g, ' ').trim().slice(0, 160), type = ['user', 'feedback', 'project', 'reference'].includes(b.type) ? b.type : 'user';
    if (!name) throw new Error('Name fehlt.'); if (!body) throw new Error('Inhalt fehlt.'); if (body.length > 4000) throw new Error('Inhalt zu lang (höchstens 4000 Zeichen).');
    if (SECRET.test(`${name} ${description} ${body}`)) throw new Error('Zugangsdaten werden nicht gespeichert. Der Eintrag wurde abgelehnt.');
    const l = memLoad(); const i = l.findIndex(x => x.name === name); if (i < 0 && l.length >= 200) throw new Error('Gedächtnis ist voll (200 Einträge).');
    const n = { name, description, type, body, updated: Date.now() }; if (i >= 0) l[i] = n; else l.push(n); memSave(l); return { name, existed: i >= 0 };
  }
  async approve() { return { ok: false }; }
  async stop(run) { this.runs.get(run)?.abort(); }
  run(req, onEvent) {
    const runId = rid(); const ac = new AbortController(); this.runs.set(runId, ac);
    const ev = e => onEvent({ run: runId, ...e });
    (async () => {
      let s;
      try {
        s = req.sessionId ? await IDB.get(req.sessionId) : await this.newSession();
        ev({ t: 'run_start', session: s.id, title: s.title });
        if (req.retry) { let i = s.messages.length - 1; while (i >= 0 && s.messages[i].role !== 'user') i--; s.messages = s.messages.slice(0, i + 1); }
        else {
          const content = [];
          for (const a of req.attachments || []) { if (a.mime?.startsWith('image/')) content.push({ type: 'image', mime: a.mime, data: a.data, name: a.name }); else content.push({ type: 'text', text: `<anhang name="${a.name}">\n${a.text}\n</anhang>`, attachment: a.name }); }
          if (req.text) content.push({ type: 'text', text: req.text });
          const um = { id: rid(), role: 'user', content, ts: Date.now() }; s.messages.push(um);
          if (s.title === 'Neuer Chat' && req.text) s.title = req.text.slice(0, 60);
          s.updated = Date.now(); await IDB.put(s); ev({ t: 'user', message: um, title: s.title });
        }
        // sample: Nachrichten als Text, Bilder der letzten Nutzernachricht als Blobs; Anweisungen stehen im ersten Nutzerbeitrag
        const msgs = s.messages.map((m, i) => ({ role: m.role, content: (i === 0 ? this.system() + '\n\n' : '') + m.content.filter(b => b.type === 'text').map(b => b.text).join('\n\n') || '(Bild)' }));
        const lastImgs = [...s.messages].reverse().find(m => m.role === 'user')?.content.filter(b => b.type === 'image') || [];
        const images = lastImgs.map(b => new Blob([Uint8Array.from(atob(b.data), c => c.charCodeAt(0))], { type: b.mime }));
        const msgId = rid(); let text = '';
        ev({ t: 'turn', n: 0, promptVersion: '1.3.0' });
        const opts = { signal: ac.signal, cache: false, onText: ({ text: whole }) => { if (whole && whole.startsWith(text) && whole !== 'Thinking...') { const d = whole.slice(text.length); text = whole; if (d) ev({ t: 'text', d, msg: msgId }); } } };
        if (images.length) opts.images = images;
        const r = await this.claude(msgs, opts);
        if (r?.text && r.text !== text) { const d = r.text.startsWith(text) ? r.text.slice(text.length) : r.text; text = r.text; ev({ t: 'text', d, msg: msgId }); }
        const x = this.extract(s, text, ev);
        const am = { id: msgId, role: 'assistant', content: [...(x.text ? [{ type: 'text', text: x.text }] : []), ...x.uses], provider: 'claude', model: 'claude', ts: Date.now() };
        s.messages.push(am);
        const rm = x.uses.length ? { id: rid(), role: 'user', content: x.results.map(r => ({ type: 'tool_result', tool_use_id: r.id, content: r.text, is_error: r.err })), ts: Date.now() } : null; if (rm) s.messages.push(rm);
        s.updated = Date.now(); await IDB.put(s);
        ev({ t: 'assistant', message: am });
        for (const r of x.results) ev({ t: 'tool_result', id: r.id, text: r.text, is_error: r.err, ms: 1 });
        if (rm) ev({ t: 'tool_results', message: rm });
        for (const e of x.events) ev(e);
        ev({ t: 'done', stop: 'end' });
      } catch (e) { ev(ac.signal.aborted ? { t: 'done', stop: 'stopped' } : { t: 'error', message: e.message }); }
      finally { this.runs.delete(runId); ev({ t: 'run_end', session: s?.id }); }
    })();
    return { abort: () => ac.abort() };
  }
}

export async function connectHost() {
  if (window.__ohLocal) return window.__ohLocal(); // einzelne Datei und iOS-App
  if (window.oh) return new DesktopHost(window.oh);
  if (location.protocol.startsWith('http')) {
    try { const r = await fetch('/api/info', { cache: 'no-store' }); if (r.ok && (r.headers.get('content-type') || '').includes('json')) return new ServerHost(); } catch {}
  }
  if (window.claude?.use) {
    try { const c = await Promise.race([window.claude.use('sample'), new Promise(r => setTimeout(() => r(null), 8000))]); if (c) return new ArtifactHost(c); } catch {}
  }
  return new ArtifactHost(async () => { throw new Error('Kein Modellzugang in dieser Ansicht. Die Desktop-App oder der lokale Server (npm run web) arbeiten mit eigenen Schlüsseln und lokalen Modellen.'); });
}
