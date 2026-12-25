// Zusätzliche Werkzeuge des Code-Modus: Aufgabenliste und Hintergrundprozesse (Dev-Server, Watcher, lange Tests).
import { spawn } from 'node:child_process';
import { cleanEnv } from './tools.mjs';

const S = (props, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const MAX_BG = 4, KEEP = 64 * 1024;
const procs = new Map(); // id -> {p, cmd, buf, read, code, started}
let seq = 0;
const killTree = p => { try { process.platform === 'win32' ? spawn('taskkill', ['/pid', p.pid, '/t', '/f']) : (process.kill(-p.pid, 'SIGTERM')); } catch { try { p.kill('SIGTERM'); } catch {} } };
process.on('exit', () => { for (const x of procs.values()) if (x.code == null) killTree(x.p); });

export const TODO_STATUS = ['pending', 'in_progress', 'completed'];
export function codeToolDefs() {
  return [
    { name: 'todo_write', kind: 'read',
      description: 'Pflegt die Aufgabenliste dieses Chats (ersetzt sie vollständig). Nutze sie bei Arbeit mit mehreren Schritten: erst die Schritte eintragen, dann immer genau eine Aufgabe auf in_progress, nach dem Abschluss sofort auf completed setzen.',
      schema: S({ todos: { type: 'array', maxItems: 40, items: S({ content: { type: 'string' }, status: { type: 'string', enum: TODO_STATUS } }, ['content', 'status']) } }, ['todos']),
      async run(i, ctx) {
        const todos = (i.todos || []).slice(0, 40).map(t => ({ content: String(t.content || '').slice(0, 200), status: TODO_STATUS.includes(t.status) ? t.status : 'pending' })).filter(t => t.content);
        if (todos.filter(t => t.status === 'in_progress').length > 1) throw new Error('Höchstens eine Aufgabe darf in_progress sein.');
        ctx.session.todos = todos; ctx.emit?.({ t: 'todos', todos });
        const open = todos.filter(t => t.status !== 'completed').length;
        return `Aufgabenliste aktualisiert: ${todos.length - open} von ${todos.length} erledigt${open ? `, nächste: ${(todos.find(t => t.status === 'in_progress') || todos.find(t => t.status === 'pending')).content}` : '.'}`;
      } },
    { name: 'task', kind: 'read',
      description: 'Gibt eine abgegrenzte Lese- oder Suchaufgabe an einen eigenen Durchlauf mit leerem Verlauf und liefert nur dessen Bericht. Nutze es, wenn viele Dateien gelesen werden müssten und nur das Ergebnis zählt. Der Auftrag muss allein verständlich sein (Ziel, Pfade, was zurückkommen soll). Der Durchlauf kann nichts ändern und keine Befehle ausführen.',
      schema: S({ description: { type: 'string' }, prompt: { type: 'string' } }, ['description', 'prompt']),
      async run(i, ctx) { if (!ctx.task) throw new Error('Teilaufgaben sind hier nicht verfügbar.'); if (String(i.prompt).trim().length < 20) throw new Error('Der Auftrag ist zu knapp. Beschreibe Ziel, Ort und gewünschtes Ergebnis.'); return ctx.task(String(i.prompt).slice(0, 20000)); } },
    { name: 'shell_start', kind: 'exec',
      description: `Startet einen Befehl im Hintergrund im Projektordner (Dev-Server, Watcher, lange Tests) und gibt sofort eine ID zurück. Ausgabe mit shell_output lesen, mit shell_stop beenden. Höchstens ${MAX_BG} gleichzeitig; beim Beenden der App werden alle gestoppt.`,
      schema: S({ command: { type: 'string' } }, ['command']),
      preview: i => ({ command: i.command }),
      async run(i, ctx) {
        if (!ctx.root) throw new Error('Kein Projektordner freigegeben.');
        const live = [...procs.values()].filter(x => x.code == null).length; if (live >= MAX_BG) throw new Error(`Es laufen schon ${MAX_BG} Hintergrundprozesse. Erst einen mit shell_stop beenden.`);
        const isWin = process.platform === 'win32';
        const p = spawn(isWin ? 'cmd.exe' : (process.env.SHELL || '/bin/bash'), isWin ? ['/d', '/s', '/c', i.command] : ['-lc', i.command], { cwd: ctx.root, env: cleanEnv(), windowsHide: true, detached: !isWin });
        const id = 'bg' + (++seq); const x = { p, cmd: i.command, buf: '', read: 0, code: null, started: Date.now() }; procs.set(id, x);
        const add = d => { x.buf += d; if (x.buf.length > KEEP) { const cut = x.buf.length - KEEP; x.buf = x.buf.slice(cut); x.read = Math.max(0, x.read - cut); } };
        p.stdout.on('data', add); p.stderr.on('data', add); p.on('close', c => { x.code = c ?? -1; }); p.on('error', e => { add(`Fehler: ${e.message}\n`); x.code = -1; });
        await new Promise(r => setTimeout(r, 700));
        return `Gestartet als ${id}: ${i.command}\n${x.code != null ? `[bereits beendet, Exit-Code ${x.code}]\n` : ''}${x.buf.slice(0, 4000)}`;
      } },
    { name: 'shell_output', kind: 'read',
      description: 'Liest die neue Ausgabe eines Hintergrundprozesses seit dem letzten Aufruf und meldet, ob er noch läuft. Ohne id: Liste aller Hintergrundprozesse.',
      schema: S({ id: { type: 'string' } }),
      async run(i) {
        if (!i.id) return procs.size ? [...procs].map(([id, x]) => `${id}  ${x.code == null ? 'läuft' : 'beendet (' + x.code + ')'}  ${x.cmd}`).join('\n') : 'Keine Hintergrundprozesse.';
        const x = procs.get(i.id); if (!x) throw new Error(`Kein Prozess „${i.id}“.`);
        const fresh = x.buf.slice(x.read); x.read = x.buf.length;
        return `${i.id} ${x.code == null ? 'läuft' : `beendet (Exit-Code ${x.code})`}\n${fresh || '(keine neue Ausgabe)'}`;
      } },
    { name: 'shell_stop', kind: 'exec', description: 'Beendet einen Hintergrundprozess samt Kindprozessen.', schema: S({ id: { type: 'string' } }, ['id']),
      async run(i) { const x = procs.get(i.id); if (!x) throw new Error(`Kein Prozess „${i.id}“.`); if (x.code == null) { killTree(x.p); await new Promise(r => setTimeout(r, 300)); } return `${i.id} beendet.`; } },
  ];
}
