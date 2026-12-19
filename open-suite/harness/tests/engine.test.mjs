// Agentenschleife Ende zu Ende gegen den skriptgesteuerten Endpunkt: Werkzeuge, Freigaben, Prüfpunkte, Zurücksetzen, Stopp, Fortsetzen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../core/engine.mjs';
import { startFake } from './fake-llm.mjs';

const fake = await startFake();
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'oh-'));
const proj = path.join(tmp, 'projekt'); await fs.mkdir(proj);
await fs.writeFile(path.join(proj, 'hallo.js'), 'export const gruss = "Hallo";\n');
await fs.writeFile(path.join(proj, 'AGENTS.md'), '# Regeln\nImmer deutsch antworten.');
const H = new Harness({ dataDir: path.join(tmp, 'data'), mcp: false });
await H.saveSettings({ root: proj, localBase: `http://127.0.0.1:${fake.port}/v1`, permMode: 'ask' });
const keys = { get: async () => null };
const go = (req, onEv = () => {}) => { const evs = []; return H.run({ provider: 'local', model: 'test-modell', ...req }, e => { evs.push(e); onEv(e, evs); }, keys).then(() => evs); };

test('Lesen ohne Rückfrage, Systemprompt mit Projekt, Werkzeugen und AGENTS.md', async () => {
  const evs = await go({ text: 'Bitte lies hallo.js' });
  const sys = fake.requests.at(-2).messages[0];
  assert.equal(sys.role, 'system');
  assert.match(sys.content, /Projektwurzel: .*projekt/);
  assert.match(sys.content, /read_file: .*\[ohne Rückfrage\]/);
  assert.match(sys.content, /edit_file: .*\[nur nach Freigabe im Dialog\]/);
  assert.match(sys.content, /Immer deutsch antworten/);
  assert.ok(fake.requests.at(-2).tools.some(t => t.function.name === 'shell'));
  const tr = evs.find(e => e.t === 'tool_result');
  assert.match(tr.text, /export const gruss/);
  assert.equal(evs.find(e => e.t === 'tool_call').decision, 'auto');
  assert.equal(evs.at(-2).t, 'done');
  const s = await H.getSession(evs[0].session);
  assert.deepEqual(s.messages.map(m => m.role), ['user', 'assistant', 'user', 'assistant']);
  assert.equal(s.messages[2].content[0].type, 'tool_result');
});

test('Änderung braucht Freigabe; Ablehnen ändert nichts; Erlauben zeigt Diff und legt Prüfpunkt an; Zurücksetzen stellt wieder her', async () => {
  let evs = await go({ text: 'ändere die Datei' }, e => { if (e.t === 'approval') { assert.match(e.preview.diff, /\+export const gruss = "Hallo Welt"/); setTimeout(() => H.approve(e.id, 'deny'), 10); } });
  assert.match(evs.find(e => e.t === 'tool_result').text, /abgelehnt/);
  assert.equal(await fs.readFile(path.join(proj, 'hallo.js'), 'utf8'), 'export const gruss = "Hallo";\n');
  const sid = evs[0].session;
  evs = await go({ sessionId: sid, text: 'ändere die Datei jetzt' }, e => { if (e.t === 'approval') setTimeout(() => H.approve(e.id, 'once'), 10); });
  const tr = evs.find(e => e.t === 'tool_result');
  assert.match(tr.diff, /^-export const gruss = "Hallo";$/m);
  assert.equal(await fs.readFile(path.join(proj, 'hallo.js'), 'utf8'), 'export const gruss = "Hallo Welt";\n');
  const s = await H.getSession(sid);
  assert.equal(s.checkpoints.length, 1);
  const userMsg = s.messages.filter(m => m.role === 'user' && m.content.some(b => b.type === 'text')).at(-1);
  const r = await H.rewind(sid, userMsg.id);
  assert.deepEqual(r.restored, ['hallo.js']);
  assert.equal(await fs.readFile(path.join(proj, 'hallo.js'), 'utf8'), 'export const gruss = "Hallo";\n');
});

test('Shell nach Freigabe „für diesen Chat“, Umgebung ohne Schlüssel', async () => {
  process.env.TEST_SECRET_TOKEN = 'geheim';
  const evs = await go({ text: 'führe einen befehl aus' }, e => { if (e.t === 'approval') setTimeout(() => H.approve(e.id, 'always'), 10); });
  assert.match(evs.find(e => e.t === 'tool_result').text, /openharness-test[\s\S]*Exit-Code 0/);
  const s = await H.getSession(evs[0].session); assert.deepEqual(s.allow, ['shell']);
});

test('Modus „Nur planen“ sperrt Änderungen', async () => {
  await H.saveSettings({ permMode: 'plan' });
  const evs = await go({ text: 'ändere die Datei' });
  assert.match(evs.find(e => e.t === 'tool_result').text, /Nur planen/);
  await H.saveSettings({ permMode: 'ask' });
});

test('Stopp beendet Streaming und Lauf; Sitzung bleibt fortsetzbar; Wiederholen', async () => {
  let stopped = false;
  const evs = await go({ text: 'bitte lang antworten' }, (e) => { if (e.t === 'text' && !stopped) { stopped = true; setTimeout(() => H.stop(e.run), 60); } });
  assert.ok(evs.some(e => e.t === 'done' && e.stop === 'stopped'));
  const sid = evs[0].session;
  const ev2 = await go({ sessionId: sid, retry: true });
  assert.equal(ev2.filter(e => e.t === 'done').at(-1).stop, 'end');
  const s = await H.getSession(sid);
  assert.equal(s.messages.at(-1).role, 'assistant');
});

test('Pfade außerhalb des Projekts werden abgewiesen', async () => {
  const { runTool } = await import('../core/tools.mjs');
  await assert.rejects(runTool('read_file', { path: '../../etc/passwd' }, { root: proj }), /außerhalb/);
});

test.after(() => fake.close());
