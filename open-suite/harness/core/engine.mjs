// OpenHarness-Kern: Sitzungen, Agentenschleife, Freigaben, Prüfpunkte. Läuft im Webserver und im Electron-Hauptprozess.
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { chatStream, listModels, testKey, PROVIDERS, capsFor } from './providers.mjs';
import { buildSystemPrompt, PROMPT_VERSION } from './systemprompt.mjs';
import { TOOL_DEFS, runTool, projectInfo, projectContext, discoverSkills, discoverCommands } from './tools.mjs';
import { McpHub } from './mcp.mjs';
import { Memory } from './memory.mjs';
import { chatToolDefs } from './chat-tools.mjs';
import { codeToolDefs } from './code-tools.mjs';
import { loadHooks, runHook } from './hooks.mjs';
import { TYPE_IDS } from './artifacts.mjs';

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-5);
export const PERM_MODES = ['ask', 'edits', 'plan', 'full'];

function decide(kind, mode) {
  if (kind === 'read') return 'auto';
  if (mode === 'plan') return 'deny';
  if (mode === 'full') return 'auto';
  if (mode === 'edits' && kind === 'write') return 'auto';
  return 'ask';
}

// Einfache Schemaprüfung der Werkzeugeingaben (Pflichtfelder, Grundtypen, keine Zusatzfelder)
export function validate(schema, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'Eingabe muss ein Objekt sein.';
  for (const r of schema.required || []) if (input[r] === undefined) return `Pflichtfeld fehlt: ${r}`;
  for (const [k, v] of Object.entries(input)) {
    const p = schema.properties?.[k];
    if (!p) { if (schema.additionalProperties === false) return `Unbekanntes Feld: ${k}`; continue; }
    const t = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
    const want = p.type;
    if (want === 'integer' ? !Number.isInteger(v) : want && want !== t && !(want === 'number' && t === 'number')) return `Feld ${k}: erwartet ${want}`;
  }
  return null;
}

const COMPACT_PROMPT = 'Fasse unser bisheriges Gespräch so zusammen, dass du damit allein nahtlos weiterarbeiten kannst: Ziel der Person, getroffene Entscheidungen, erledigte und offene Schritte, wichtige Dateien, Befehle, Fehler und Zwischenergebnisse, Vorlieben der Person. Schreibe sachlich in der Sprache der Person, ohne Einleitung, höchstens 600 Wörter. Nutze keine Werkzeuge.';
export class Harness {
  constructor({ dataDir, hostKind = 'server', extraTools = [], localBase, localCaps, mcp = true }) {
    this.localCaps = localCaps;
    this.dataDir = dataDir; this.hostKind = hostKind; this.extraTools = extraTools; this.memory = new Memory(path.join(dataDir, 'memory'));
    this.localBase = localBase || (() => this.settings.localBase || PROVIDERS.local.base);
    this.runs = new Map(); this.approvals = new Map();
    this.mcp = mcp ? new McpHub() : null;
    fss.mkdirSync(path.join(dataDir, 'sessions'), { recursive: true });
    try { this.settings = JSON.parse(fss.readFileSync(path.join(dataDir, 'settings.json'), 'utf8')); } catch { this.settings = {}; }
    this.settings = { permMode: 'ask', network: true, memory: true, effort: 'high', maxTokens: 32000, root: null, ...this.settings };
    this._mcpRoot = undefined;
  }
  async saveSettings(patch = {}) {
    Object.assign(this.settings, patch);
    if (patch.root !== undefined && patch.root) { const st = await fs.stat(patch.root).catch(() => null); if (!st?.isDirectory()) throw new Error('Ordner nicht gefunden: ' + patch.root); }
    await fs.writeFile(path.join(this.dataDir, 'settings.json'), JSON.stringify(this.settings, null, 2));
    return this.settings;
  }

  // ---------- Sitzungen ----------
  file(id) { if (!/^[a-z0-9]+$/.test(id)) throw new Error('Ungültige Sitzungs-ID'); return path.join(this.dataDir, 'sessions', id + '.json'); }
  async listSessions() {
    const out = [];
    for (const f of await fs.readdir(path.join(this.dataDir, 'sessions'))) {
      if (!f.endsWith('.json')) continue;
      try { const s = JSON.parse(await fs.readFile(path.join(this.dataDir, 'sessions', f), 'utf8')); out.push({ id: s.id, title: s.title, updated: s.updated, project: s.project, model: s.model, provider: s.provider, count: s.messages.length }); } catch {}
    }
    return out.sort((a, b) => b.updated - a.updated);
  }
  async getSession(id) { return JSON.parse(await fs.readFile(this.file(id), 'utf8')); }
  async saveSession(s) { s.updated = Date.now(); const f = this.file(s.id); await fs.writeFile(f + '.tmp', JSON.stringify(s)); await fs.rename(f + '.tmp', f); return s; }
  async newSession(p = {}) { return this.saveSession({ id: rid(), title: p.title || 'Neuer Chat', created: Date.now(), project: p.project ?? this.settings.root ?? null, provider: p.provider, model: p.model, messages: [], checkpoints: [], allow: [] }); }
  async renameSession(id, title) { const s = await this.getSession(id); s.title = String(title).slice(0, 120); return this.saveSession(s); }
  async deleteSession(id) { await fs.rm(this.file(id), { force: true }); }

  /** Dateien auf den Stand vor einer Nachricht zurücksetzen und den Verlauf dort kürzen. */
  async rewind(id, msgId, { files = true } = {}) {
    const s = await this.getSession(id);
    const idx = s.messages.findIndex(m => m.id === msgId); if (idx < 0) throw new Error('Nachricht nicht gefunden');
    const later = new Set(s.messages.slice(idx).map(m => m.id));
    const cps = s.checkpoints.filter(c => later.has(c.msg));
    const restored = [];
    if (files && s.project) for (const c of cps.reverse()) {
      const f = path.resolve(s.project, c.path);
      if (c.before == null) await fs.rm(f, { force: true }); else await fs.writeFile(f, c.before);
      restored.push(c.path);
    }
    s.checkpoints = s.checkpoints.filter(c => !later.has(c.msg));
    s.messages = s.messages.slice(0, idx);
    await this.saveSession(s);
    return { restored: [...new Set(restored)], session: s };
  }

  // ---------- Modelle & Schlüssel ----------
  async models(provider, keys) {
    if (provider === 'local') return listModels('local', null, { base: this.localBase() });
    const k = await keys.get(provider); if (!k) throw new Error(`Kein Schlüssel für ${PROVIDERS[provider]?.label || provider} hinterlegt.`);
    return listModels(provider, k);
  }
  async test(provider, keys, key) {
    if (provider === 'local') return testKey('local', null, { base: this.localBase() });
    const k = key || await keys.get(provider); if (!k) throw new Error('Kein Schlüssel angegeben.');
    return testKey(provider, k);
  }

  async commands(root = this.settings.root) { return (await discoverCommands(root)).map(c => ({ name: c.name, description: c.description, template: c.template })); }

  // ---------- Werkzeuge & Prompt ----------
  async toolset(root, workMode = root ? 'code' : 'chat') {
    const code = workMode === 'code';
    if (this.mcp && code && this._mcpRoot !== root) { await this.mcp.load(root); this._mcpRoot = root; }
    const chat = chatToolDefs().filter(t => !t.available || t.available(this));
    let defs = code ? [...(root ? [...TOOL_DEFS.filter(t => t.name !== 'web_fetch'), ...codeToolDefs()] : []), ...chat] : [...chat];
    const skills = code ? await discoverSkills(root) : [];
    if (!skills.length) defs = defs.filter(t => t.name !== 'use_skill');
    defs = [...defs, ...this.extraTools.filter(t => !t.available || t.available(this)), ...(this.mcp && code ? this.mcp.defs() : [])];
    return { defs, skills };
  }
  async promptFor({ provider, model, root, mode = 'Chat', opendive, workMode }) {
    workMode = workMode || (root ? 'code' : 'chat');
    const { defs, skills } = await this.toolset(root, workMode);
    const caps = (provider === 'local' && this.localCaps?.(model)) || capsFor(provider, model);
    const tools = caps.tools ? defs : [];
    const pm = this.settings.permMode;
    const project = await projectInfo(root);
    const context = workMode === 'code' ? await projectContext(root) : [];
    if (skills.length) context.push({ file: 'Skills (Übersicht)', text: skills.map(s => `- ${s.name} (${s.dir}): ${s.description}`).join('\n') + '\nVolle Anleitung mit use_skill laden.' });
    const system = buildSystemPrompt({
      host: { server: 'OpenHarness Web (lokaler Server)', desktop: 'OpenHarness Desktop', artifact: 'OpenHarness Web (Artefakt)' }[this.hostKind] || this.hostKind,
      platform: `${os.platform()} ${os.arch()}`, model: { id: model, provider: PROVIDERS[provider]?.label || provider, route: provider === 'local' ? 'lokal auf diesem Gerät' : 'BYOK, Daten gehen an den Anbieter', caps },
      mode, project, tools: tools.map(t => ({ name: t.name, description: t.description, permission: decide(t.kind, pm) })),
      permissions: { mode: pm, network: this.settings.network }, context, opendive, workMode,
      artifactTypes: TYPE_IDS.join(', '), memory: this.settings.memory !== false ? await this.memory.index().catch(() => '') : '',
    });
    return { system, tools, skills, caps, project, context };
  }

  // ---------- Lauf ----------
  /**
   * req: {sessionId, text, attachments:[{name,mime,data(base64)|text}], provider, model, retry, mode, opendive}
   * emit(ev) wird für jedes Ereignis aufgerufen. keys: {get(provider)}
   */
  async run(req, emit, keys) {
    const runId = rid(); const ac = new AbortController();
    const state = { id: runId, ac, sessionId: req.sessionId, pending: new Set() };
    this.runs.set(runId, state);
    const out = ev => { try { emit({ run: runId, ...ev }); } catch {} };
    let s;
    try {
      s = req.sessionId ? await this.getSession(req.sessionId) : await this.newSession({ provider: req.provider, model: req.model });
      state.sessionId = s.id;
      out({ t: 'run_start', session: s.id, title: s.title });
      s.provider = req.provider; s.model = req.model;
      if (req.project !== undefined) s.project = req.project;
      const workMode = req.workMode || s.workMode || (s.project ? 'code' : 'chat'); s.workMode = workMode;
      const root = workMode === 'code' ? (s.project || null) : null;
      fixDangling(s);
      if (req.retry) { // letzte Antwort verwerfen, Nutzernachricht neu senden
        let i = s.messages.length - 1; while (i >= 0 && !(s.messages[i].role === 'user' && s.messages[i].content.some(b => b.type !== 'tool_result'))) i--;
        if (i < 0) throw new Error('Nichts zu wiederholen.');
        s.messages = s.messages.slice(0, i + 1);
      } else {
        const content = [];
        if (req.compact) content.push({ type: 'text', text: COMPACT_PROMPT });
        else for (const a of req.attachments || []) {
          if (a.mime?.startsWith('image/') && a.data) content.push({ type: 'image', mime: a.mime, data: a.data, name: a.name });
          else if (a.text != null) content.push({ type: 'text', text: `<anhang name="${a.name}">\n${a.text}\n</anhang>`, attachment: a.name });
        }
        if (req.text && !req.compact) content.push({ type: 'text', text: req.text });
        if (!content.length) throw new Error('Leere Nachricht.');
        const um = { id: rid(), role: 'user', content, ts: Date.now() };
        s.messages.push(um);
        if (s.title === 'Neuer Chat' && req.text) s.title = req.text.replace(/\s+/g, ' ').slice(0, 60);
        await this.saveSession(s);
        if (!req.compact) out({ t: 'user', message: um, title: s.title }); else out({ t: 'notice', text: 'Der bisherige Verlauf wird zusammengefasst …' });
      }
      const key = req.provider === 'local' ? null : await keys.get(req.provider);
      if (!key && req.provider !== 'local') throw new Error(`Für ${PROVIDERS[req.provider]?.label || req.provider} ist kein Schlüssel hinterlegt. Bitte in den Einstellungen unter „Modelle & Schlüssel“ eintragen.`);
      const total = { in: 0, out: 0 };
      for (let turn = 0; turn < 200; turn++) {
        if (ac.signal.aborted) break;
        const { system, tools, skills, caps } = await this.promptFor({ provider: req.provider, model: req.model, root, mode: req.mode, opendive: req.opendive, workMode });
        out({ t: 'turn', n: turn, promptVersion: PROMPT_VERSION });
        const msgId = rid();
        const res = await chatStream({
          provider: req.provider, key, model: req.model, system, tools: req.compact ? [] : tools, messages: this.visible(s.messages, caps),
          maxTokens: this.settings.maxTokens, effort: this.settings.effort, signal: ac.signal,
          base: req.provider === 'local' ? this.localBase() : undefined,
        }, ev => out({ ...ev, msg: msgId }));
        total.in += res.usage?.in || 0; total.out += res.usage?.out || 0;
        const am = { id: msgId, role: 'assistant', content: res.content, provider: req.provider, model: res.model, usage: res.usage, stop: res.stop, ts: Date.now() };
        s.messages.push(am); await this.saveSession(s);
        if (req.compact) {
          const sum = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim(); if (!sum) throw new Error('Die Zusammenfassung war leer, der Verlauf bleibt unverändert.');
          const before = s.messages.length - 1;
          s.messages = [{ id: rid(), role: 'user', content: [{ type: 'text', text: `[Zusammenfassung des bisherigen Verlaufs, ${before} Nachrichten]\n\n${sum}` }], ts: Date.now() }, { id: rid(), role: 'assistant', content: [{ type: 'text', text: 'Verstanden. Ich arbeite mit dieser Zusammenfassung weiter.' }], provider: req.provider, model: res.model, ts: Date.now() }];
          s.checkpoints = []; await this.saveSession(s); out({ t: 'compacted', session: s.id, from: before }); out({ t: 'done', stop: 'end', usage: total }); break;
        }
        out({ t: 'assistant', message: am });
        if (res.stop === 'pause') continue;
        if (res.stop !== 'tool_use') { out({ t: 'done', stop: res.stop, usage: total }); break; }
        // Werkzeuge ausführen: alle Ergebnisse in EINER Nutzernachricht zurückgeben
        const results = [];
        for (const b of res.content.filter(b => b.type === 'tool_use')) {
          results.push(await this.execTool(b, { s, root, tools, skills, ac, out, state, msgId, req, key, total }));
        }
        const rm = { id: rid(), role: 'user', content: results, ts: Date.now() };
        s.messages.push(rm); await this.saveSession(s);
        out({ t: 'tool_results', message: rm });
        if (ac.signal.aborted) break;
      }
      if (ac.signal.aborted) out({ t: 'done', stop: 'stopped' });
    } catch (e) {
      if (ac.signal.aborted || e.name === 'AbortError' || /abort/i.test(e.message)) out({ t: 'done', stop: 'stopped' });
      else out({ t: 'error', message: redact(e.message || String(e)), status: e.status });
      if (s) { fixDangling(s); await this.saveSession(s).catch(() => {}); }
    } finally {
      for (const id of state.pending) { this.approvals.get(id)?.('deny'); this.approvals.delete(id); }
      this.runs.delete(runId);
      out({ t: 'run_end', session: s?.id });
    }
    return runId;
  }

  visible(messages, caps) {
    // Bilder für Modelle ohne Bildeingabe durch Hinweis ersetzen
    if (caps.vision) return messages;
    return messages.map(m => ({ ...m, content: m.content.map(b => b.type === 'image' ? { type: 'text', text: `[Bild ${b.name || ''} nicht übertragen: Modell ohne Bildeingabe]` } : b) }));
  }

  // Rückfrage an die Person; liefert 'once' | 'always' | 'deny'
  async askPerson({ ac, out, state }, ev) {
    const aid = rid(); state.pending.add(aid);
    const waiting = new Promise(res => { this.approvals.set(aid, res); ac.signal.addEventListener('abort', () => res('deny'), { once: true }); });
    out({ t: 'approval', id: aid, ...ev }); const ans = await waiting; this.approvals.delete(aid); state.pending.delete(aid); out({ t: 'approval_done', id: aid, answer: ans }); return ans;
  }
  // Hooks nur mit Freigabe: einmal für diesen Chat oder dauerhaft für genau diese Fassung der Datei
  async hooksFor(root, s, env, toolId) {
    if (!root || this.settings.permMode === 'plan') return null;
    const h = await loadHooks(root); if (!h) return null;
    if (h.error) { if (s.hookErr !== h.error) { s.hookErr = h.error; env.out({ t: 'notice', level: 'warn', text: h.error }); } return null; }
    if (this.settings.trustedHooks?.[root] === h.sha || s.hooksOk === h.sha) return h;
    if (s.hooksNo === h.sha) return null;
    const ans = await this.askPerson(env, { tool: toolId, name: 'Projekt-Hooks', kind: 'exec', input: {}, preview: { command: h.summary, lang: '.openharness/hooks.json' } });
    if (ans === 'always') { await this.saveSettings({ trustedHooks: { ...(this.settings.trustedHooks || {}), [root]: h.sha } }); return h; }
    if (ans === 'once') { s.hooksOk = h.sha; return h; }
    s.hooksNo = h.sha; return null;
  }
  // Teilaufgabe mit eigenem, leerem Verlauf; nur lesende Werkzeuge, Ergebnis ist ein Bericht
  async runTask(prompt, { req, key, root, ac, total, out }) {
    const tools = (await this.toolset(root, 'code')).defs.filter(t => t.kind === 'read' && !['todo_write', 'memory', 'artifact', 'view_upload', 'use_skill', 'shell_output', 'task'].includes(t.name) && !t.name.startsWith('browser_'));
    const system = `Du bearbeitest eine abgegrenzte Teilaufgabe für einen anderen Assistenten. Du siehst nur diesen Auftrag, nicht das übrige Gespräch. Du hast nur lesende Werkzeuge im Projektordner ${root}. Arbeite selbstständig, frage nicht zurück. Antworte am Ende mit einem knappen Bericht: Ergebnis, Belege mit Datei und Zeile, was offen oder unsicher ist.`;
    const messages = [{ role: 'user', content: [{ type: 'text', text: prompt }] }]; let steps = 0;
    for (let turn = 0; turn < 25; turn++) {
      if (ac.signal.aborted) throw new Error('Abgebrochen.');
      const res = await chatStream({ provider: req.provider, key, model: req.model, system, tools, messages, maxTokens: Math.min(16000, this.settings.maxTokens), effort: this.settings.effort, signal: ac.signal, base: req.provider === 'local' ? this.localBase() : undefined }, () => {});
      total.in += res.usage?.in || 0; total.out += res.usage?.out || 0; messages.push({ role: 'assistant', content: res.content, provider: req.provider, model: res.model });
      if (res.stop === 'pause') continue;
      if (res.stop !== 'tool_use') { const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim(); return `${text || '(kein Bericht)'}\n\n[Teilaufgabe: ${steps} Werkzeugaufrufe]`; }
      const results = [];
      for (const b of res.content.filter(b => b.type === 'tool_use')) {
        const def = tools.find(t => t.name === b.name); steps++; let content, err = false;
        try { if (!def) throw new Error('Dieses Werkzeug gibt es in Teilaufgaben nicht.'); const bad = validate(def.schema, b.input); if (bad) throw new Error('Ungültige Eingabe: ' + bad); const r = def.run ? await def.run(b.input, { root, signal: ac.signal, harness: this, session: {}, emit() {} }) : await runTool(b.name, b.input, { root, signal: ac.signal, skills: [], checkpoint() {} }); content = typeof r === 'string' ? r : r.text; }
        catch (e) { content = redact(e.message); err = true; }
        results.push({ type: 'tool_result', tool_use_id: b.id, name: b.name, content, ...(err ? { is_error: true } : {}) });
      }
      messages.push({ role: 'user', content: results });
    }
    throw new Error('Die Teilaufgabe wurde nach 25 Schritten beendet, ohne fertig zu werden. Teile sie kleiner auf.');
  }
  async execTool(b, { s, root, tools, skills, ac, out, state, msgId, req, key, total }) {
    const def = tools.find(t => t.name === b.name);
    const fail = text => { out({ t: 'tool_result', id: b.id, text, is_error: true }); return { type: 'tool_result', tool_use_id: b.id, name: b.name, content: text, is_error: true }; };
    if (!def) return fail(`Werkzeug ${b.name} ist in dieser Sitzung nicht verfügbar.`);
    if (b.invalid != null) return fail('INVALID_JSON: Die Werkzeugeingabe war kein gültiges JSON. Bitte erneut senden.');
    const bad = validate(def.schema, b.input); if (bad) return fail('Ungültige Eingabe: ' + bad);
    let d = decide(def.kind, this.settings.permMode);
    if (d === 'ask' && s.allow?.includes(def.name)) d = 'auto';
    out({ t: 'tool_call', id: b.id, name: b.name, input: b.input, kind: def.kind, decision: d, msg: msgId });
    if (d === 'deny') return fail(`Im Modus „Nur planen“ sind ${def.kind === 'write' ? 'Änderungen' : 'Befehle'} gesperrt.`);
    if (d === 'ask') {
      const preview = await this.preview(def, b.input, root).catch(() => null);
      const ans = await this.askPerson({ ac, out, state }, { tool: b.id, name: b.name, kind: def.kind, input: b.input, preview });
      if (ans === 'always') { s.allow = [...new Set([...(s.allow || []), def.name])]; }
      else if (ans !== 'once') return fail(ac.signal.aborted ? 'Abgebrochen.' : 'Die Person hat diese Aktion abgelehnt.');
    }
    try {
      const hooks = await this.hooksFor(root, s, { ac, out, state }, b.id); const t0 = Date.now();
      for (const h of hooks?.before || []) if (h.re.test(b.name)) { const x = await runHook(h, { tool: b.name, input: b.input }, root, ac.signal); if (x.code === 2) return fail(`Vom Projekt-Hook gesperrt (${h.command}): ${x.err || x.out || 'ohne Begründung'}`); if (x.code) out({ t: 'notice', level: 'warn', text: `Hook „${h.command}“ endete mit Code ${x.code}: ${x.err.slice(0, 200)}` }); }
      const r = def.run
        ? await def.run(b.input, { root, signal: ac.signal, harness: this, session: s, emit: out, task: p => this.runTask(p, { req, key, root, ac, total, out }) })
        : await runTool(b.name, b.input, { root, signal: ac.signal, skills, mcp: this.mcp, checkpoint: c => s.checkpoints.push({ ...c, msg: msgId, ts: Date.now() }) });
      let text = typeof r === 'string' ? r : r.text;
      for (const h of hooks?.after || []) if (h.re.test(b.name)) { const x = await runHook(h, { tool: b.name, input: b.input, result: text.slice(0, 20000) }, root, ac.signal); const o = [x.out, x.err].filter(Boolean).join('\n'); if (o || x.code) text += `\n\n[Projekt-Hook „${h.command}“, Code ${x.code}]\n${o}`; }
      const content = r?.images?.length ? [{ type: 'text', text }, ...r.images.map(i => ({ type: 'image', mime: i.mime, data: i.data }))] : text;
      out({ t: 'tool_result', id: b.id, text, diff: r?.diff, images: r?.images?.length || 0, ms: Date.now() - t0, data: r?.data });
      return { type: 'tool_result', tool_use_id: b.id, name: b.name, content };
    } catch (e) { return fail(redact(e.message)); }
  }

  async preview(def, input, root) {
    if (def.preview) return def.preview(input, { root, harness: this });
    if ((def.name === 'write_file' || def.name === 'edit_file') && root) {
      const { unifiedDiff, inside } = await import('./tools.mjs');
      const f = inside(root, input.path); let before = null; try { before = await fs.readFile(f, 'utf8'); } catch {}
      let after = input.content;
      if (def.name === 'edit_file') { if (before == null) return null; after = input.replace_all ? before.split(input.old_text).join(input.new_text) : before.replace(input.old_text, () => input.new_text); }
      return { diff: unifiedDiff(before, after, input.path).diff };
    }
    if (def.name === 'shell') return { command: input.command, cwd: root };
    if (def.name === 'python_run') return { command: input.code, lang: 'python' };
    return null;
  }

  approve(id, answer) { const f = this.approvals.get(id); if (!f) return false; f(answer); return true; }
  stop(runId) {
    if (runId) { this.runs.get(runId)?.ac.abort(); return; }
    for (const r of this.runs.values()) r.ac.abort();
  }
}

// Nach Abbruch offene tool_use ohne Ergebnis schließen, damit der Verlauf gültig bleibt (fortsetzbare Sitzungen)
function fixDangling(s) {
  const last = s.messages[s.messages.length - 1];
  if (last?.role === 'assistant') {
    const uses = last.content.filter(b => b.type === 'tool_use');
    if (uses.length) s.messages.push({ id: rid(), role: 'user', ts: Date.now(), content: uses.map(u => ({ type: 'tool_result', tool_use_id: u.id, name: u.name, content: 'Abgebrochen, bevor das Werkzeug lief.', is_error: true })) });
  }
}
// Schlüsselartige Zeichenfolgen aus Fehlermeldungen entfernen
export const redact = s => String(s).replace(/(sk-[a-zA-Z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|xi-[a-z0-9]{10,}|[A-Za-z0-9_-]{32,})/g, '[…]');
