// Chat- und Code-Modus Ende zu Ende: Werkzeugsätze, Artefakte, Python-Grenzen, Gedächtnis, Uploads, Systemprompt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../core/engine.mjs';
import { validateArtifact, TYPES, TYPE_IDS } from '../core/artifacts.mjs';
import { startFake } from './fake-llm.mjs';

const fake = await startFake();
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'oh-chat-'));
const proj = path.join(tmp, 'projekt'); await fs.mkdir(proj); await fs.writeFile(path.join(proj, 'hallo.js'), 'x');
const H = new Harness({ dataDir: path.join(tmp, 'data'), mcp: false });
await H.saveSettings({ root: proj, localBase: `http://127.0.0.1:${fake.port}/v1`, permMode: 'full' });
const keys = { get: async () => null };
const go = (req) => { const evs = []; return H.run({ provider: 'local', model: 'test-modell', ...req }, e => evs.push(e), keys).then(() => evs); };
const toolNames = r => (r.tools || []).map(t => t.function.name);

test('Chat-Modus: nur Chat-Werkzeuge, keine Datei-/Shell-Werkzeuge, Prompt nennt Grenzen', async () => {
  await go({ text: 'Hallo', workMode: 'chat' });
  const r = fake.requests.at(-1); const names = toolNames(r);
  for (const n of ['web_search', 'web_fetch', 'python_run', 'view_upload', 'artifact', 'memory']) assert.ok(names.includes(n), n);
  for (const n of ['shell', 'write_file', 'edit_file', 'read_file']) assert.ok(!names.includes(n), n);
  const sys = r.messages[0].content;
  assert.match(sys, /Arbeitsmodus: Chat/); assert.match(sys, /höchstens 50 Zeilen mit höchstens 100 Zeichen/); assert.match(sys, /<laufzeit version="1\.3\.0">/);
  for (const t of TYPE_IDS) assert.ok(sys.includes(t), t);
});

test('Code-Modus: Chat-Werkzeuge plus Datei, Shell, Git', async () => {
  await go({ text: 'Hallo', workMode: 'code', project: proj });
  const names = toolNames(fake.requests.at(-1));
  for (const n of ['web_search', 'python_run', 'artifact', 'memory', 'read_file', 'write_file', 'shell', 'git_status']) assert.ok(names.includes(n), n);
  assert.match(fake.requests.at(-1).messages[0].content, /Arbeitsmodus: Code/);
});

test('Artefakt doc: Ereignis, Speicherung in der Sitzung, Update erzeugt Fassung 2', async () => {
  const evs = await go({ text: 'artefakttest', workMode: 'chat' });
  const a = evs.find(e => e.t === 'artifact').artifact;
  assert.equal(a.type, 'doc'); assert.equal(a.version, 1); assert.match(a.id, /^a/);
  const s = await H.getSession(evs[0].session); assert.equal(s.artifacts[a.id].versions.length, 1); assert.equal(s.workMode, 'chat');
  assert.match(evs.find(e => e.t === 'tool_result').text, /Artefakt erstellt/);
});

test('Artefakt wird streng geprüft: Fehler geht an das Modell zurück', async () => {
  const evs = await go({ text: 'artefaktfehler', workMode: 'chat' });
  const tr = evs.find(e => e.t === 'tool_result'); assert.equal(tr.is_error, true); assert.match(tr.text, /Ungültiger Zellbezug „A0“/);
  assert.ok(!evs.some(e => e.t === 'artifact'));
});

test('Artefakt sheet mit Formel wird angenommen', async () => {
  const evs = await go({ text: 'sheettest', workMode: 'chat' }); assert.equal(evs.find(e => e.t === 'artifact').artifact.content.sheets[0].cells.B3, '=SUMME(B1:B2)');
});

test('Alle 22 Typen: gültiges Minimalbeispiel wird akzeptiert, kaputtes abgelehnt', () => {
  const ok = {
    html: { html: '<h1>x</h1>' }, svg: { svg: '<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>' }, markdown: { markdown: '# x' }, code: { language: 'js', filename: 'a.js', code: 'x' }, csv: { rows: [['a', 'b'], [1, 2]] }, json: { json: '{"a":1}' }, text: { text: 'x' },
    flow: { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b' }] }, calendar: { events: [{ title: 'T', start: '2026-12-24T18:00' }] }, contact: { contacts: [{ name: 'Lea' }] },
    doc: { blocks: [{ type: 'paragraph', text: 'x' }] }, sheet: { sheets: [{ name: 'A', cells: { A1: 'x' } }] }, slides: { slides: [{ elements: [{ type: 'text', x: 0, y: 0, w: 100, h: 50, text: 'x' }] }] },
    form: { title: 'F', questions: [{ type: 'short', title: 'Name' }] }, site: { name: 'S', pages: [{ title: 'Start', sections: [{ type: 'hero', title: 'x' }] }] }, board: { items: [{ type: 'note', x: 0, y: 0, text: 'x' }] },
    note: { sections: [{ name: 'A', pages: [{ title: 'T', body: 'x' }] }] }, graph: { type: 'column', rows: [['', 'S'], ['a', 1]] }, pic: { width: 100, height: 100, shapes: [{ type: 'rect', x: 0, y: 0, w: 10, h: 10, fill: '#fff' }] },
    vid: { scenes: [{ duration: 2, elements: [{ type: 'text', text: 'x' }] }] }, sound: { bpm: 100, tracks: [{ name: 'a', wave: 'sine', notes: [['C4', 0, 1]] }] }, icon: { icons: [{ name: 'a', paths: [{ d: 'M0 0L10 10' }] }] },
  };
  assert.equal(TYPE_IDS.length, 22); assert.deepEqual(Object.keys(ok).sort(), [...TYPE_IDS].sort());
  for (const t of TYPE_IDS) { assert.equal(validateArtifact({ type: t, content: ok[t] }), null, t); assert.ok(validateArtifact({ type: t, content: {} }), t + ' leer'); }
  assert.match(validateArtifact({ type: 'svg', content: { svg: '<svg><script>x</script></svg>' } }), /Skripte/);
  assert.match(validateArtifact({ type: 'doc', content: { blocks: [{ type: 'image', src: 'https://x/y.png' }] } }), /Daten-URL|nur http/);
  assert.match(validateArtifact({ type: 'nope', content: {} }), /Unbekannter/);
});

test('python_run über den Agenten: Ergebnis; zu lang wird abgelehnt', async () => {
  let evs = await go({ text: 'pythontest', workMode: 'chat' }); assert.match(evs.find(e => e.t === 'tool_result').text, /5050/);
  evs = await go({ text: 'pythonlang', workMode: 'chat' }); const tr = evs.find(e => e.t === 'tool_result'); assert.equal(tr.is_error, true); assert.match(tr.text, /Zu viele Zeilen: 51/);
});

test('Gedächtnis: schreiben über Werkzeug, Ereignis, Index im nächsten Systemprompt', async () => {
  const evs = await go({ text: 'merktest', workMode: 'chat' }); assert.equal(evs.find(e => e.t === 'memory').name, 'Lieblingsfarbe');
  await go({ text: 'Hallo', workMode: 'chat' }); assert.match(fake.requests.at(-1).messages[0].content, /Lieblingsfarbe \(user\): Mag Grün/);
  await H.saveSettings({ memory: false }); await go({ text: 'Hallo', workMode: 'chat' }); assert.doesNotMatch(fake.requests.at(-1).messages[0].content, /Lieblingsfarbe/); assert.ok(!toolNames(fake.requests.at(-1)).includes('memory')); await H.saveSettings({ memory: true });
});

test('view_upload liest Text-Anhänge des Chats', async () => {
  const evs = await go({ text: 'uploadtest', workMode: 'chat', attachments: [{ name: 'daten.csv', mime: 'text/csv', text: 'a;b\n1;2' }] });
  assert.match(evs.find(e => e.t === 'tool_result').text, /a;b\n1;2/);
});

test('Code-Modus: todo_write speichert die Liste im Chat und sendet ein Ereignis; zwei in_progress werden abgelehnt', async () => {
  const evs = await go({ text: 'todotest', workMode: 'code' });
  const t = evs.find(e => e.t === 'todos'); assert.equal(t.todos.length, 3); assert.equal(t.todos[1].status, 'in_progress');
  const sid = evs.find(e => e.t === 'run_start').session; assert.equal((await H.getSession(sid)).todos.length, 3);
  assert.ok(toolNames(fake.requests.at(-2)).includes('todo_write') || toolNames(fake.requests.at(-1)).includes('todo_write'));
  const bad = await go({ text: 'todofehler', workMode: 'code' }); assert.match(bad.find(e => e.t === 'tool_result').text, /Höchstens eine Aufgabe/);
  await go({ text: 'Hallo', workMode: 'chat' }); assert.ok(!toolNames(fake.requests.at(-1)).includes('todo_write') && !toolNames(fake.requests.at(-1)).includes('shell_start'));
});

test('Hintergrundprozess: starten, Ausgabe lesen, stoppen', async () => {
  const evs = await go({ text: 'bgtest', workMode: 'code' });
  const r = evs.find(e => e.t === 'tool_result').text; const id = /Gestartet als (bg\d+)/.exec(r)?.[1]; assert.ok(id, r);
  const defs = (await H.toolset(proj, 'code')).defs; const get = n => defs.find(d => d.name === n);
  await new Promise(r => setTimeout(r, 400));
  const out = await get('shell_output').run({ id }, { root: proj }); assert.match(out, /läuft/); assert.match(out, /tick/);
  assert.match(await get('shell_output').run({}, { root: proj }), new RegExp(id));
  await get('shell_stop').run({ id }, { root: proj }); await new Promise(r => setTimeout(r, 400));
  assert.match(await get('shell_output').run({ id }, { root: proj }), /beendet/);
});

test('/compact: Verlauf wird durch eine Zusammenfassung ersetzt, Artefakte und Aufgaben bleiben', async () => {
  const first = await go({ text: 'artefakttest', workMode: 'chat' }); const sid = first.find(e => e.t === 'run_start').session;
  await go({ sessionId: sid, text: 'noch etwas', workMode: 'chat' });
  const before = (await H.getSession(sid)).messages.length; assert.ok(before > 4);
  const evs = await go({ sessionId: sid, compact: true, workMode: 'chat' });
  assert.ok(evs.some(e => e.t === 'compacted'), JSON.stringify(evs.map(e => e.t)));
  const s = await H.getSession(sid); assert.equal(s.messages.length, 2); assert.match(s.messages[0].content[0].text, /Zusammenfassung des bisherigen Verlaufs/);
  assert.equal(toolNames(fake.requests.at(-1)).length, 0); assert.ok(Object.keys(s.artifacts).length >= 1);
});

test('Eigene Befehlsvorlagen werden aus .openharness/commands gelesen', async () => {
  await fs.mkdir(path.join(proj, '.openharness', 'commands'), { recursive: true });
  await fs.writeFile(path.join(proj, '.openharness', 'commands', 'review.md'), '---\ndescription: Code prüfen\n---\nPrüfe $ARGUMENTS auf Fehler.');
  const c = (await H.commands(proj)).find(x => x.name === 'review'); assert.equal(c.description, 'Code prüfen'); assert.match(c.template, /\$ARGUMENTS/);
});

test('Teilaufgabe (task): eigener Verlauf, nur lesende Werkzeuge, Bericht als Ergebnis', async () => {
  const n = fake.requests.length; const evs = await go({ text: 'teilauftrag bitte', workMode: 'code', project: proj });
  const r = evs.find(e => e.t === 'tool_result'); assert.ok(!r.is_error, r.text); assert.match(r.text, /\[Teilaufgabe: 1 Werkzeugaufrufe\]/);
  const sub = fake.requests.slice(n).find(q => /abgegrenzte Teilaufgabe/.test(q.messages[0].content)); const names = toolNames(sub);
  assert.ok(names.includes('read_file') && names.includes('grep')); for (const x of ['write_file', 'edit_file', 'shell', 'shell_start', 'python_run', 'git_commit', 'task', 'memory', 'web_fetch']) assert.ok(!names.includes(x), x);
  assert.ok(!JSON.stringify(sub.messages).includes('teilauftrag bitte'));
});

test('Projekt-Hooks: laufen nur nach Freigabe, sperren mit Code 2, hängen Ausgabe an, Änderung fragt neu', async () => {
  const p2 = path.join(tmp, 'hooks'); await fs.mkdir(path.join(p2, '.openharness'), { recursive: true }); const cfg = path.join(p2, '.openharness', 'hooks.json');
  const run = async ans => { const evs = []; const asked = []; await H.run({ provider: 'local', model: 'test-modell', text: 'schreibtest', workMode: 'code', project: p2 }, e => { evs.push(e); if (e.t === 'approval') { asked.push(e); setTimeout(() => H.approve(e.id, ans), 5); } }, keys); return { r: evs.find(e => e.t === 'tool_result'), asked }; };
  await fs.writeFile(cfg, JSON.stringify({ before: [{ match: 'write_file', command: 'echo gesperrt-weil >&2; exit 2' }] }));
  let x = await run('deny'); assert.equal(x.asked.length, 1); assert.match(x.asked[0].preview.command, /gesperrt-weil/); assert.ok(!x.r.is_error, 'abgelehnte Hooks laufen nicht'); await fs.rm(path.join(p2, 'neu.txt'));
  x = await run('always'); assert.ok(x.r.is_error); assert.match(x.r.text, /Vom Projekt-Hook gesperrt.*gesperrt-weil/); await assert.rejects(fs.stat(path.join(p2, 'neu.txt')));
  x = await run('deny'); assert.equal(x.asked.length, 0, 'dauerhaft freigegeben'); assert.ok(x.r.is_error);
  await fs.writeFile(cfg, JSON.stringify({ after: [{ match: 'write_.*', command: 'node -e "let s=\'\';process.stdin.on(\'data\',d=>s+=d).on(\'end\',()=>console.log(\'geprüft:\'+JSON.parse(s).input.path))"' }] }));
  x = await run('once'); assert.equal(x.asked.length, 1, 'geänderte Datei fragt neu'); assert.match(x.r.text, /geprüft:neu\.txt/);
  await fs.writeFile(cfg, '{kaputt'); x = await run('once'); assert.equal(x.asked.length, 0); assert.ok(!x.r.is_error);
});

test.after(() => { fake.close(); fake.srv.closeAllConnections?.(); });
