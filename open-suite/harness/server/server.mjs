// OpenHarness Web: lokaler Server. Liefert die Oberfläche aus und führt BYOK-Aufrufe serverseitig aus.
// Schlüssel liegen nur im Arbeitsspeicher, gebunden an die Browser-Sitzung (HttpOnly-Cookie), nie auf Platte, nie im Log.
// Start: npm run web  [-- --port 8790 --host 127.0.0.1 --data <ordner>]
import http from 'node:http';
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Harness, redact } from '../core/engine.mjs';
import { PROVIDERS, tts, voices, stt } from '../core/providers.mjs';
import { PROMPT_VERSION } from '../core/systemprompt.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(here, '..', 'web');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : (process.env['OH_' + n.toUpperCase()] || d); };
const PORT = +arg('port', 8790), HOST = arg('host', '127.0.0.1');
const DATA = arg('data', path.join(os.homedir(), '.openharness-web'));
const harness = new Harness({ dataDir: DATA, hostKind: 'server' });

// ---------- Sitzungsgebundene Schlüssel ----------
const vault = new Map(); // sid -> {keys:Map, seen}
const IDLE = 12 * 3600e3;
setInterval(() => { const now = Date.now(); for (const [k, v] of vault) if (now - v.seen > IDLE) vault.delete(k); }, 600e3).unref();
function sess(req, res) {
  const m = /(?:^|;\s*)oh_sid=([a-f0-9]{48})/.exec(req.headers.cookie || '');
  let sid = m?.[1];
  if (!sid || !vault.has(sid)) {
    sid = crypto.randomBytes(24).toString('hex'); vault.set(sid, { keys: new Map(), seen: Date.now() });
    res.setHeader('set-cookie', `oh_sid=${sid}; HttpOnly; SameSite=Strict; Path=/`);
  }
  const v = vault.get(sid); v.seen = Date.now();
  return { get: async p => v.keys.get(p) || null, set: (p, k) => k ? v.keys.set(p, k) : v.keys.delete(p), has: p => v.keys.has(p), mask: p => { const k = v.keys.get(p); return k ? '…' + k.slice(-4) : null; } };
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
const PREVIEW_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"; // abgeschotteter Artefakt-Rahmen (sandbox ohne same-origin), kein Netz
const CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'";

async function body(req, max = 40 << 20) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw Object.assign(new Error('Anfrage zu groß'), { status: 413 }); chunks.push(c); }
  const t = Buffer.concat(chunks).toString('utf8'); return t ? JSON.parse(t) : {};
}
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };

async function info(keys) {
  return {
    host: 'server', platform: `${os.platform()} ${os.arch()}`, promptVersion: PROMPT_VERSION, settings: harness.settings,
    providers: Object.fromEntries(Object.entries(PROVIDERS).map(([id, p]) => [id, { label: p.label, keyUrl: p.keyUrl, chat: p.chat, nokey: !!p.nokey, hasKey: !!p.nokey || keys.has(id), mask: keys.mask(id) }])),
    features: { fs: true, shell: true, git: true, localModels: true, modelManager: false, opendive: false, folderPicker: false, tts: keys.has('elevenlabs'), keyStorage: 'Arbeitsspeicher dieser Browser-Sitzung (nie auf Platte)' },
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');
  try {
    if (!url.pathname.startsWith('/api/')) {
      let p = decodeURIComponent(url.pathname); if (p === '/') p = '/index.html';
      const f = path.resolve(WEB, '.' + p);
      if (!f.startsWith(WEB + path.sep)) { res.writeHead(403).end(); return; }
      const data = await fs.readFile(f).catch(() => null);
      if (!data) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Nicht gefunden'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-security-policy': url.pathname === '/preview.html' ? PREVIEW_CSP : CSP, 'cache-control': 'no-cache' });
      res.end(data); return;
    }
    // API: nur gleiche Herkunft, eigener Header gegen Cross-Site-Formulare
    const origin = req.headers.origin;
    if (req.method !== 'GET' && (req.headers['x-oh'] !== '1' || (origin && new URL(origin).host !== req.headers.host))) return json(res, 403, { error: 'Herkunft abgelehnt' });
    const keys = sess(req, res);
    const r = url.pathname.slice(5); const q = url.searchParams;
    if (r === 'info') return json(res, 200, await info(keys));
    if (r === 'settings' && req.method === 'POST') return json(res, 200, await harness.saveSettings(await body(req)));
    if (r === 'keys' && req.method === 'POST') { const b = await body(req); if (!PROVIDERS[b.provider]) return json(res, 400, { error: 'Anbieter unbekannt' }); keys.set(b.provider, (b.key || '').trim()); return json(res, 200, { ok: true, mask: keys.mask(b.provider) }); }
    if (r === 'keys/test' && req.method === 'POST') { const b = await body(req); try { return json(res, 200, await harness.test(b.provider, keys, b.key)); } catch (e) { return json(res, 200, { ok: false, error: redact(e.message) }); } }
    if (r === 'models') { try { return json(res, 200, { models: await harness.models(q.get('provider'), keys) }); } catch (e) { return json(res, 200, { models: [], error: redact(e.message) }); } }
    if (r === 'prompt') { const p = await harness.promptFor({ provider: q.get('provider'), model: q.get('model'), root: q.get('root') || harness.settings.root }); return json(res, 200, { system: p.system, version: PROMPT_VERSION, tools: p.tools.map(t => t.name), skills: p.skills, context: p.context.map(c => ({ file: c.file, size: c.size, truncated: c.truncated })) }); }
    if (r === 'sessions' && req.method === 'GET') return json(res, 200, await harness.listSessions());
    let m;
    if (r === 'sessions' && req.method === 'POST') return json(res, 200, await harness.newSession(await body(req)));
    // Gedächtnis (nur dieser Rechner)
    if (r === 'commands' && req.method === 'GET') return json(res, 200, { commands: await harness.commands() });
    if (r === 'memory' && req.method === 'GET') return json(res, 200, { notes: await harness.memory.list(), enabled: harness.settings.memory !== false });
    if (r === 'memory' && req.method === 'PUT') { const b = await body(req); try { return json(res, 200, await harness.memory.write(b)); } catch (e) { return json(res, 400, { error: e.message }); } }
    if (r === 'memory/clear' && req.method === 'POST') return json(res, 200, { removed: await harness.memory.clear() });
    if ((m = /^memory\/(.+)$/.exec(r))) { const nm = decodeURIComponent(m[1]); if (req.method === 'DELETE') return json(res, 200, { ok: await harness.memory.remove(nm) }); const n = await harness.memory.read(nm); return n ? json(res, 200, n) : json(res, 404, { error: 'Kein solcher Eintrag' }); }
    if ((m = /^sessions\/([a-z0-9]+)(?:\/(rename|rewind))?$/.exec(r))) {
      if (req.method === 'GET') return json(res, 200, await harness.getSession(m[1]));
      if (req.method === 'DELETE') { await harness.deleteSession(m[1]); return json(res, 200, { ok: true }); }
      const b = await body(req);
      if (m[2] === 'rename') return json(res, 200, await harness.renameSession(m[1], b.title));
      if (m[2] === 'rewind') return json(res, 200, await harness.rewind(m[1], b.msgId, b));
    }
    if (r === 'run' && req.method === 'POST') {
      const b = await body(req);
      res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      const ping = setInterval(() => res.write(': ping\n\n'), 15000);
      let runId;
      req.on('close', () => { if (!res.writableEnded && runId) harness.stop(runId); });
      runId = await harness.run(b, ev => { if (!runId) runId = ev.run; res.write(`data: ${JSON.stringify(ev)}\n\n`); }, keys);
      clearInterval(ping); res.end(); return;
    }
    if (r === 'approve' && req.method === 'POST') { const b = await body(req); return json(res, 200, { ok: harness.approve(b.id, b.answer) }); }
    if (r === 'stop' && req.method === 'POST') { const b = await body(req); harness.stop(b.run); return json(res, 200, { ok: true }); }
    if (r === 'voices') { const k = await keys.get('elevenlabs'); if (!k) return json(res, 200, { voices: [], error: 'Kein ElevenLabs-Schlüssel' }); return json(res, 200, { voices: await voices({ key: k }) }); }
    if (r === 'tts' && req.method === 'POST') { const b = await body(req); const k = await keys.get('elevenlabs'); if (!k) return json(res, 400, { error: 'Kein ElevenLabs-Schlüssel' }); const a = await tts({ key: k, text: b.text, voice: b.voice, model: b.model }); res.writeHead(200, { 'content-type': 'audio/mpeg' }); res.end(a); return; }
    if (r === 'stt' && req.method === 'POST') { const b = await body(req); const k = await keys.get('elevenlabs'); if (!k) return json(res, 400, { error: 'Kein ElevenLabs-Schlüssel' }); return json(res, 200, await stt({ key: k, audio: Buffer.from(b.data, 'base64'), mime: b.mime })); }
    json(res, 404, { error: 'Unbekannte Route' });
  } catch (e) {
    if (!res.headersSent) json(res, e.status || 500, { error: redact(e.message) }); else res.end();
  }
});
server.listen(PORT, HOST, () => console.log(`OpenHarness Web läuft auf http://${HOST}:${PORT}  (Daten: ${DATA}, Schlüssel nur im Arbeitsspeicher)`));
