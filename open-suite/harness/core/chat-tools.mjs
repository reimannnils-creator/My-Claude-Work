// Werkzeuge des Chat-Modus (auch im Code-Modus verfügbar): Websuche, Seitenabruf, Python, Uploads ansehen, Artefakte, Gedächtnis.
import crypto from 'node:crypto';
import { webSearch, fetchPage } from './websearch.mjs';
import { runPython, PY_LIMITS } from './pyrun.mjs';
import { TYPES, validateArtifact, artifactToolDef } from './artifacts.mjs';

const S = (props, required = []) => ({ type: 'object', properties: props, required });
const rid = () => crypto.randomBytes(5).toString('hex');
const cut = (s, n) => s.length > n ? s.slice(0, n) + `\n… [gekürzt, ${s.length} Zeichen gesamt]` : s;

function uploadsOf(session) {
  const out = []; for (const m of session?.messages || []) if (m.role === 'user') for (const b of m.content || []) { if (b.type === 'image' && b.name) out.push({ name: b.name, kind: 'bild', mime: b.mime, data: b.data, size: Math.round((b.data?.length || 0) * .75) }); else if (b.type === 'text' && b.attachment) { const t = b.text.replace(/^<anhang[^>]*>\n?/, '').replace(/\n?<\/anhang>$/, ''); out.push({ name: b.attachment, kind: 'text', text: t, size: t.length }); } }
  return out;
}

export const CHAT_TOOL_NAMES = ['web_search', 'web_fetch', 'python_run', 'view_upload', 'artifact', 'memory'];
export function chatToolDefs() {
  return [
    { name: 'web_search', kind: 'net', description: 'Durchsucht das Web (ohne Schlüssel) und liefert Titel, Adresse und Auszug. Danach ggf. web_fetch zum Lesen einer Seite. Quellen immer mit Adresse nennen.', schema: S({ query: { type: 'string' }, max_results: { type: 'integer', minimum: 1, maximum: 10 } }, ['query']),
      available: h => h.settings.network !== false,
      async run(i, ctx) { const r = await webSearch(i.query, { signal: ctx.signal, n: i.max_results || 6 }); return { text: `Suche (${r.engine}) nach „${i.query}“:\n` + r.results.map((x, k) => `${k + 1}. ${x.title}\n   ${x.url}\n   ${x.snippet}`).join('\n'), data: { results: r.results } }; } },
    { name: 'web_fetch', kind: 'net', description: 'Lädt eine öffentliche Webseite (GET) und gibt lesbaren Text zurück. Lokale und private Adressen sind gesperrt.', schema: S({ url: { type: 'string' }, max_chars: { type: 'integer', minimum: 1000, maximum: 60000 } }, ['url']),
      available: h => h.settings.network !== false,
      async run(i, ctx) { const r = await fetchPage(i.url, { signal: ctx.signal, maxChars: i.max_chars || 24000 }); return { text: `${r.title ? r.title + '\n' : ''}${r.url}\n\n${r.text}` }; } },
    { name: 'python_run', kind: 'exec', description: `Führt Python 3 in einer virtuellen Umgebung aus (nur Standardbibliothek). Grenzen: höchstens ${PY_LIMITS.lines} Zeilen, je höchstens ${PY_LIMITS.cols} Zeichen, ${PY_LIMITS.seconds} s Rechenzeit, ${PY_LIMITS.memMB} MB Speicher, kein Netz, Dateizugriff nur im Arbeitsordner des Laufs (der danach gelöscht wird). Ausgabe über print().`, schema: S({ code: { type: 'string' } }, ['code']),
      async run(i, ctx) { const r = await runPython(i.code, { dataDir: ctx.harness.dataDir, signal: ctx.signal }); const t = [r.rejected ? `Abgelehnt: ${r.stderr}` : `Ende mit Code ${r.exit ?? '–'} nach ${r.ms} ms (Netz: ${r.network})`, r.stdout && `stdout:\n${r.stdout}`, !r.rejected && r.stderr && `stderr:\n${r.stderr}`].filter(Boolean).join('\n'); if (!r.ok) { const e = new Error(t); throw e; } return { text: t, data: { ms: r.ms } }; } },
    { name: 'view_upload', kind: 'read', description: 'Zeigt Dateien, die in diesem Chat hochgeladen wurden. Ohne name: Liste. Mit name: Textinhalt (Text, CSV, JSON, Markdown, Code) oder das Bild.', schema: S({ name: { type: 'string' } }),
      async run(i, ctx) { const ups = uploadsOf(ctx.session); if (!i.name) return ups.length ? ups.map(u => `- ${u.name} (${u.kind}, ${u.size} ${u.kind === 'bild' ? 'Byte' : 'Zeichen'})`).join('\n') : 'In diesem Chat wurde nichts hochgeladen.'; const u = ups.find(x => x.name === i.name) || ups.find(x => x.name.toLowerCase() === i.name.toLowerCase()); if (!u) return `Kein Upload namens „${i.name}“. Vorhanden: ${ups.map(x => x.name).join(', ') || 'keine'}.`; if (u.kind === 'bild') return { text: `Bild ${u.name} (${u.mime}).`, images: [{ mime: u.mime, data: u.data }] }; return cut(u.text, 60000); } },
    { ...artifactToolDef(),
      async run(i, ctx) {
        const bad = validateArtifact({ type: i.type, content: i.content }); if (bad) throw new Error(`Artefakt abgelehnt: ${bad}`);
        const s = ctx.session; s.artifacts ||= {}; let a;
        if (i.action === 'update') { a = s.artifacts[i.id]; if (!a) throw new Error(`Kein Artefakt mit der ID „${i.id}“. Vorhanden: ${Object.keys(s.artifacts).join(', ') || 'keine'}.`); if (a.type !== i.type) throw new Error(`Der Typ eines Artefakts lässt sich nicht ändern (${a.type}).`); a.versions.push({ v: a.versions.length + 1, content: i.content, ts: Date.now() }); if (i.title) a.title = i.title; }
        else { a = { id: 'a' + rid(), type: i.type, title: String(i.title || TYPES[i.type].label).slice(0, 120), created: Date.now(), versions: [{ v: 1, content: i.content, ts: Date.now() }] }; s.artifacts[a.id] = a; }
        const cur = a.versions.at(-1); const ev = { id: a.id, type: a.type, title: a.title, version: cur.v, versions: a.versions.length, content: cur.content, createdAt: a.created };
        ctx.emit?.({ t: 'artifact', artifact: ev });
        return { text: `Artefakt ${i.action === 'update' ? 'aktualisiert' : 'erstellt'}: ${a.id} (${TYPES[a.type].label}, „${a.title}“, Fassung ${cur.v}). Es wird der Person neben dem Chat angezeigt.`, data: { id: a.id, type: a.type, version: cur.v } };
      } },
    { name: 'memory', kind: 'read', description: 'Gedächtnis über Chats hinweg. Actions: list, read (name), write (name, description, type = user|feedback|project|reference, body), remove (name), search (query). Nur Dauerhaftes speichern (Vorlieben, Projektfakten, Anweisungen der Person), nie Zugangsdaten. Sag der Person kurz, wenn du etwas gespeichert hast.', schema: S({ action: { type: 'string', enum: ['list', 'read', 'write', 'remove', 'search'] }, name: { type: 'string' }, description: { type: 'string' }, type: { type: 'string', enum: ['user', 'feedback', 'project', 'reference'] }, body: { type: 'string' }, query: { type: 'string' } }, ['action']),
      available: h => h.settings.memory !== false,
      async run(i, ctx) { const m = ctx.harness.memory;
        if (i.action === 'list') { const l = await m.list(); return l.length ? l.map(n => `- ${n.name} (${n.type}): ${n.description}`).join('\n') : 'Das Gedächtnis ist leer.'; }
        if (i.action === 'search') { const l = await m.search(i.query); return l.length ? l.map(n => `- ${n.name} (${n.type}): ${n.description}`).join('\n') : 'Nichts gefunden.'; }
        if (i.action === 'read') { const n = await m.read(i.name); return n ? `${n.name} (${n.type})\n${n.description}\n\n${n.body}` : `Kein Eintrag „${i.name}“.`; }
        if (i.action === 'remove') { const ok = await m.remove(i.name); if (ok) ctx.emit?.({ t: 'memory', action: 'remove', name: i.name }); return ok ? `Gelöscht: ${i.name}` : `Kein Eintrag „${i.name}“.`; }
        const r = await m.write({ name: i.name, description: i.description, type: i.type || 'user', body: i.body }); ctx.emit?.({ t: 'memory', action: r.existed ? 'update' : 'write', name: r.name, description: i.description || '' }); return `Gespeichert: ${r.name}${r.existed ? ' (aktualisiert)' : ''}`; } },
  ];
}
