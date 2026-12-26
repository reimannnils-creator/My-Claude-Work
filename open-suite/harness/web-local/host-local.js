// OpenHarness ohne Server: als einzelne index.html (Browser) und in der iOS-App (native Hülle).
// Chat-Modus mit eigenen Schlüsseln, Streaming, Artefakten, Gedächtnis und Uploads; in der iOS-App zusätzlich Websuche und Seitenabruf.
// Schlüssel: iOS → Schlüsselbund; sie werden erst in der nativen Schicht in die Anfrage gesetzt und kommen nie zur Seite zurück.
//            Browser → nur im Arbeitsspeicher dieses Tabs, nach dem Schließen weg (keine Datei, kein localStorage, kein Verlauf).
import { ArtifactHost, IDB, rid, memLoad } from '../web/host.js';
import { PROVIDERS, listModels, chatStream, capsFor } from '../core/providers.mjs';
import { buildSystemPrompt, PROMPT_VERSION } from '../core/systemprompt.mjs';
import { chatToolDefs } from '../core/chat-tools.mjs';
import { TYPE_IDS } from '../core/artifacts.mjs';

const N = window.webkit?.messageHandlers?.open || null;
const USED = ['anthropic', 'openai', 'google', 'scaleway'];
const mem = new Map();
const redact = s => String(s).replace(/(sk-[\w-]{6})[\w-]+|(AIza[\w-]{4})[\w-]+/g, '$1$2…');

// fetch über die native Schicht (kein CORS, Schlüssel aus dem Schlüsselbund)
const streams = new Map();
window.__net = (id, o) => streams.get(id)?.(o);
function nativeFetch(provider) {
  return async (url, init = {}) => {
    const id = rid(); const h = Object.fromEntries(new Headers(init.headers || {}));
    for (const k of ['authorization', 'x-api-key', 'x-goog-api-key', 'xi-api-key']) delete h[k];
    if (init.signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
    return new Promise((resolve, reject) => {
      let ctl, done = false; const body = new ReadableStream({ start(c) { ctl = c; }, cancel() { stop(); } });
      const end = () => { done = true; streams.delete(id); init.signal?.removeEventListener('abort', onAbort); };
      const stop = () => { if (!done) { end(); N.postMessage({ cmd: 'net.stop', id }); } };
      const onAbort = () => { const e = new DOMException('Abgebrochen', 'AbortError'); if (done) return; stop(); try { ctl.error(e); } catch {} reject(e); };
      init.signal?.addEventListener('abort', onAbort);
      streams.set(id, o => {
        if (o.status) { const r = new Response([204, 205, 304].includes(o.status) ? null : body, { status: o.status, headers: Object.fromEntries(Object.entries(o.headers).filter(([k]) => !/^(content-encoding|content-length|transfer-encoding)$/.test(k))) }); Object.defineProperty(r, 'url', { value: o.url }); resolve(r); }
        else if (o.data) ctl.enqueue(Uint8Array.from(atob(o.data), c => c.charCodeAt(0)));
        else if (o.end) { end(); try { ctl.close(); } catch {} }
        else if (o.error) { end(); const e = new Error(o.error); try { ctl.error(e); } catch {} reject(e); }
      });
      N.postMessage({ cmd: 'net.start', id, url: String(url), method: init.method || 'GET', headers: h, body: typeof init.body === 'string' ? init.body : undefined, key: provider || undefined }).catch(e => { end(); reject(new Error(String(e?.message || e))); });
    });
  };
}

class LocalHost extends ArtifactHost {
  kind = N ? 'mobile' : 'page';
  constructor() { super(null); try { this._st = JSON.parse(localStorage.getItem('oh:settings') || 'null'); } catch {} this._st = { permMode: 'ask', network: true, memory: true, effort: 'high', maxTokens: 32000, ...this._st }; }
  has(id) { return N ? N.postMessage({ cmd: 'key.has', id }) : Promise.resolve(mem.has(id)); }
  fetch(id) { return N ? nativeFetch(id) : globalThis.fetch.bind(globalThis); }
  async key(id) { if (!await this.has(id)) throw new Error(`Für ${PROVIDERS[id].label} ist kein Schlüssel hinterlegt. Bitte in den Einstellungen unter „Modelle & Schlüssel“ eintragen.`); return N ? 'im-schluesselbund' : mem.get(id); }
  async info() {
    // Antwortet der Schlüsselbund langsam, startet die Oberfläche mit dem letzten bekannten Stand (nur Anbieternamen, nie Schlüssel) und zieht nach
    let known = []; if (N) try { known = JSON.parse(localStorage.getItem('oh:keys') || '[]'); } catch {}
    const all = Promise.all(USED.map(id => this.has(id))); all.then(r => { if (N) localStorage.setItem('oh:keys', JSON.stringify(USED.filter((_, i) => r[i]))); }, () => {});
    let slow = false; const got = await Promise.race([all, new Promise(f => setTimeout(() => { slow = true; f(USED.map(id => known.includes(id))); }, 1500))]); this.late = slow ? all : null;
    const providers = {}; for (const [i, id] of USED.entries()) { const hasKey = got[i]; providers[id] = { label: PROVIDERS[id].label, keyUrl: PROVIDERS[id].keyUrl, chat: true, hasKey, mask: hasKey ? 'hinterlegt' : null }; }
    return { host: this.kind, platform: N ? 'iOS' : navigator.platform || 'Browser', promptVersion: PROMPT_VERSION, settings: this._st, providers,
      features: { fs: false, shell: false, git: false, localModels: false, modelManager: false, opendive: false, tts: false,
        keyStorage: N ? 'Schlüsselbund dieses Geräts' : 'Arbeitsspeicher dieses Tabs (nach dem Schließen gelöscht, nie auf der Festplatte)',
        byokHint: N ? '' : 'Diese Datei spricht direkt mit dem Anbieter. Dauerhaft gespeicherte Schlüssel, Code-Modus, Websuche und Python gibt es in der Desktop-App.' } };
  }
  async saveSettings(p) { Object.assign(this._st, p); localStorage.setItem('oh:settings', JSON.stringify(this._st)); return { ...this._st }; }
  async setKey(id, k) { k = String(k || '').trim(); if (N) { try { await N.postMessage({ cmd: 'key.set', id, value: k }); } catch (e) { throw new Error('Der Schlüsselbund hat das Speichern abgelehnt. ' + (e?.message || e || '')); } } else if (k) mem.set(id, k); else mem.delete(id); }
  async testKey(id, k) {
    const t0 = Date.now(), tmp = N && k ? id + '.neu' : null; // iOS: ungeprüfter Schlüssel in einem eigenen, kurzlebigen Fach
    try {
      if (tmp) await N.postMessage({ cmd: 'key.set', id: tmp, value: k.trim() });
      const ms = await listModels(id, tmp ? 'im-schluesselbund' : k || await this.key(id), { fetch: this.fetch(tmp || id) });
      return { ok: true, count: ms.length, sample: ms.slice(0, 3).map(m => m.id), ms: Date.now() - t0 };
    } catch (e) { return { ok: false, error: this.explain(e) }; }
    finally { if (tmp) await N.postMessage({ cmd: 'key.set', id: tmp, value: '' }).catch(() => {}); }
  }
  explain(e) { const m = redact(e?.message || e); return /Failed to fetch|Load failed|NetworkError|Connection error/i.test(m) ? (N ? 'Keine Verbindung zum Anbieter.' : 'Der Anbieter ist aus dieser Datei nicht erreichbar (kein Netz oder der Browser blockiert den direkten Zugriff).') : /HTTP 40[13]|\b40[13]\b/.test(m) ? 'Der Anbieter lehnt den Schlüssel ab.' : m; }
  async models(id) { try { return { models: await listModels(id, await this.key(id), { fetch: this.fetch(id) }) }; } catch (e) { return { models: [], error: this.explain(e) }; } }
  tools() { const ctx = { settings: this._st }; return chatToolDefs().filter(t => t.name !== 'python_run' && (N || !/^web_/.test(t.name)) && (!t.available || t.available(ctx))); }
  memory = { list: async () => (await this.memoryList()).notes, read: n => this.memoryRead(n), write: async b => this._memWrite(b), remove: async n => (await this.memoryRemove(n)).ok, search: async q => memLoad().filter(n => `${n.name} ${n.description} ${n.body}`.toLowerCase().includes(String(q || '').toLowerCase())) };
  build(provider, model, caps) {
    const tools = this.tools();
    const s = buildSystemPrompt({ host: N ? 'OpenHarness für iOS' : 'OpenHarness als einzelne Datei im Browser', platform: N ? 'iOS' : 'Browser', model: { id: model, provider, route: 'BYOK', caps }, workMode: 'chat', mode: 'Chat',
      tools: caps.tools ? tools.map(t => ({ name: t.name, description: t.description, permission: 'auto' })) : [], permissions: { mode: 'ask', network: !!N && this._st.network !== false }, artifactTypes: TYPE_IDS.join(', '),
      memory: this._st.memory === false ? '' : memLoad().slice(0, 40).map(n => `- ${n.name} (${n.type}): ${n.description || 'ohne Beschreibung'}`).join('\n') });
    return { system: s + `\n\nGrenzen dieser Ausgabe: python_run, Dateien, Befehle und Browserwerkzeuge sind hier nicht verfügbar${N ? '' : ', ebenso Websuche und Seitenabruf'}. Verwende nur die oben gelisteten Werkzeuge.`, tools: caps.tools ? tools : [] };
  }
  async prompt(p, m) { const b = this.build(p, m, capsFor(p, m)); return { system: b.system, version: PROMPT_VERSION, tools: b.tools.map(t => t.name) }; }
  async sessions() { return (await IDB.all()).map(s => ({ id: s.id, title: s.title, updated: s.updated, model: s.model, provider: s.provider, count: s.messages.length })).sort((a, b) => b.updated - a.updated); }
  run(req, onEvent) {
    const runId = rid(), ac = new AbortController(); this.runs.set(runId, ac); const out = e => onEvent({ run: runId, ...e });
    (async () => {
      let s; const save = () => { s.updated = Date.now(); return IDB.put(s); };
      try {
        s = req.sessionId ? await IDB.get(req.sessionId) : await this.newSession(); s.provider = req.provider; s.model = req.model; s.workMode = 'chat';
        out({ t: 'run_start', session: s.id, title: s.title });
        const isAsk = m => m.role === 'user' && m.content.some(b => b.type !== 'tool_result');
        if (req.retry) { let i = s.messages.length - 1; while (i >= 0 && !isAsk(s.messages[i])) i--; if (i < 0) throw new Error('Nichts zu wiederholen.'); s.messages = s.messages.slice(0, i + 1); }
        else if (!req.compact) {
          const content = []; for (const a of req.attachments || []) { if (a.mime?.startsWith('image/') && a.data) content.push({ type: 'image', mime: a.mime, data: a.data, name: a.name }); else if (a.text != null) content.push({ type: 'text', text: `<anhang name="${a.name}">\n${a.text}\n</anhang>`, attachment: a.name }); }
          if (req.text) content.push({ type: 'text', text: req.text }); if (!content.length) throw new Error('Leere Nachricht.');
          const um = { id: rid(), role: 'user', content, ts: Date.now() }; s.messages.push(um); if (s.title === 'Neuer Chat' && req.text) s.title = req.text.replace(/\s+/g, ' ').slice(0, 60);
          await save(); out({ t: 'user', message: um, title: s.title });
        } else out({ t: 'notice', text: 'Der bisherige Verlauf wird zusammengefasst …' });
        const key = await this.key(req.provider), caps = capsFor(req.provider, req.model), total = { in: 0, out: 0 };
        for (let turn = 0; turn < 60 && !ac.signal.aborted; turn++) {
          const { system, tools } = this.build(req.provider, req.model, caps); const msgId = rid(); out({ t: 'turn', n: turn, promptVersion: PROMPT_VERSION });
          let messages = s.messages; if (!caps.vision) messages = messages.map(m => ({ ...m, content: m.content.map(b => b.type === 'image' ? { type: 'text', text: `[Bild „${b.name || ''}“: dieses Modell kann keine Bilder sehen]` } : b) }));
          if (req.compact) messages = [...messages, { role: 'user', content: [{ type: 'text', text: 'Fasse unser bisheriges Gespräch so zusammen, dass du damit allein nahtlos weiterarbeiten kannst: Ziel, Entscheidungen, Erledigtes, Offenes, wichtige Zwischenergebnisse, Vorlieben der Person. Sachlich, in der Sprache der Person, höchstens 600 Wörter.' }] }];
          const res = await chatStream({ provider: req.provider, key, model: req.model, system, tools: req.compact ? [] : tools, messages, maxTokens: this._st.maxTokens, effort: this._st.effort, signal: ac.signal, fetch: this.fetch(req.provider) }, e => out({ ...e, msg: msgId }));
          total.in += res.usage?.in || 0; total.out += res.usage?.out || 0;
          if (req.compact) {
            const sum = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim(); if (!sum) throw new Error('Die Zusammenfassung war leer, der Verlauf bleibt unverändert.'); const from = s.messages.length;
            s.messages = [{ id: rid(), role: 'user', content: [{ type: 'text', text: `[Zusammenfassung des bisherigen Verlaufs, ${from} Nachrichten]\n\n${sum}` }], ts: Date.now() }, { id: rid(), role: 'assistant', content: [{ type: 'text', text: 'Verstanden. Ich arbeite mit dieser Zusammenfassung weiter.' }], provider: req.provider, model: res.model, ts: Date.now() }];
            await save(); out({ t: 'compacted', session: s.id, from }); out({ t: 'done', stop: 'end', usage: total }); break;
          }
          const am = { id: msgId, role: 'assistant', content: res.content, provider: req.provider, model: res.model, usage: res.usage, stop: res.stop, ts: Date.now() }; s.messages.push(am); await save(); out({ t: 'assistant', message: am });
          if (res.stop === 'pause') continue; if (res.stop !== 'tool_use') { out({ t: 'done', stop: res.stop, usage: total }); break; }
          const results = [];
          for (const b of res.content.filter(b => b.type === 'tool_use')) {
            const def = tools.find(t => t.name === b.name), t0 = Date.now(); let text, err = false, content; out({ t: 'tool_call', id: b.id, name: b.name, input: b.input, decision: 'auto' });
            try { if (ac.signal.aborted) throw new Error('Abgebrochen.'); if (!def) throw new Error(`Werkzeug „${b.name}“ gibt es hier nicht.`); if (b.invalid) throw new Error('Die Werkzeugeingabe war kein gültiges JSON.'); const r = await def.run(b.input || {}, { signal: ac.signal, session: s, emit: out, harness: this }); text = typeof r === 'string' ? r : r.text; content = r?.images?.length ? [{ type: 'text', text }, ...r.images.map(i => ({ type: 'image', mime: i.mime, data: i.data }))] : text; }
            catch (e) { text = content = redact(e.message || e); err = true; }
            out({ t: 'tool_result', id: b.id, text, is_error: err, ms: Date.now() - t0 }); results.push({ type: 'tool_result', tool_use_id: b.id, name: b.name, content, ...(err ? { is_error: true } : {}) });
          }
          const rm = { id: rid(), role: 'user', content: results, ts: Date.now() }; s.messages.push(rm); await save(); out({ t: 'tool_results', message: rm });
        }
        if (ac.signal.aborted) out({ t: 'done', stop: 'stopped' });
      } catch (e) { out(ac.signal.aborted ? { t: 'done', stop: 'stopped' } : { t: 'error', message: this.explain(e) }); }
      finally { this.runs.delete(runId); out({ t: 'run_end', session: s?.id }); }
    })();
    return { abort: () => ac.abort() };
  }
}
window.__ohLocal = () => new LocalHost();
