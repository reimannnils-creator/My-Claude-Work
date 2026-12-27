// Leitung zu Dive: Start, Zustand, Aufgaben, Stopp, Abbruch. Mit OH_DIVE=<Dive.app/…/Dive> zusätzlich gegen die echte Mac-App.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process';
import { createLink, findDive } from '../core/divelink.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ohd-')), W = ms => new Promise(r => setTimeout(r, ms));
let n = 0;
async function setup(extra = {}) {
  const socket = path.join(dir, `s${++n}.sock`), states = []; let launched = 0, stopped = 0;
  const onTask = ({ text, signal }) => new Promise((res, rej) => { if (text === 'fehler') return rej(new Error('Kein Modell gewählt.')); if (text === 'dauert') return signal.addEventListener('abort', () => { stopped++; rej(new Error('Angehalten.')); }); res('Antwort: ' + text); });
  const link = createLink({ socket, app: () => '/x/Dive.app', launch: async () => { launched++; }, onTask, onState: s => states.push(s), ...extra });
  await link.start();
  return { link, socket, states, launched: () => launched, stopped: () => stopped };
}
function fakeDive(socket) {
  const s = net.connect(socket), got = []; let rest = ''; s.setEncoding('utf8');
  s.on('data', d => { rest += d; const l = rest.split('\n'); rest = l.pop(); got.push(...l.map(x => JSON.parse(x))); });
  return { s, got, send: o => s.write(JSON.stringify(o) + '\n'), until: async f => { for (let i = 0; i < 100; i++) { const r = got.find(f); if (r) return r; await W(20); } throw new Error('keine Antwort: ' + JSON.stringify(got)); } };
}

test('findet Dive zuerst im Programme-Ordner', () => {
  const at = (...ok) => p => ok.some(o => p.startsWith(o));
  assert.equal(findDive({ home: '/u', resources: '/r', exists: at('/Applications', '/r') }), '/Applications/Dive.app');
  assert.equal(findDive({ home: '/u', resources: '/r', exists: at('/r') }), '/r/Dive.app');
  assert.equal(findDive({ home: '/u', resources: '/r', exists: () => false }), null);
});

test('Zustand, Aufgaben, Fehler, Stopp', async () => {
  const t = await setup(), d = fakeDive(t.socket);
  if (process.platform !== 'win32') assert.equal(fs.statSync(t.socket).mode & 0o077, 0, 'nur für dich lesbar');
  d.send({ do: 'hello', version: '6.0', phase: 'hört', watching: 'Safari', speaks: true, ready: true });
  await W(60); assert.deepEqual({ ...t.link.state() }, { installed: true, connected: true, phase: 'hört', watching: 'Safari', speaks: true, ready: true, version: '6.0' });
  d.s.write('kein json\n{"do":"task","id":1,"te'); await W(20); d.s.write('xt":"Grüße"}\n');
  assert.equal((await d.until(o => o.id === 1)).text, 'Antwort: Grüße');
  d.send({ do: 'task', id: 2, text: 'fehler' }); assert.equal((await d.until(o => o.id === 2)).error, 'Kein Modell gewählt.');
  d.send({ do: 'task', id: 3, text: 'dauert' }); await W(40); d.send({ do: 'stop', id: 3 }); await d.until(o => o.id === 3); assert.equal(t.stopped(), 1);
  d.send({ do: 'task', id: 4, text: 'dauert' }); await W(40); d.s.destroy(); await W(60); assert.equal(t.stopped(), 2, 'Dive beendet: Aufgabe hört auf');
  assert.equal(t.link.state().connected, false); assert.equal(t.link.state().phase, 'zu'); t.link.close();
});

test('Befehle an Dive: startet es, wenn es noch nicht läuft', async () => {
  let d; const t = await setup({ launch: async () => { d = fakeDive(t.socket); } });
  await t.link.order('close'); assert.equal(d, undefined, 'zum Schließen wird nichts gestartet');
  await t.link.order('open'); assert.equal((await d.until(o => o.do === 'open')).on, true);
  await t.link.order('speaks', false); assert.equal((await d.until(o => o.do === 'speaks')).on, false);
  await assert.rejects(t.link.order('rm'), /kann Dive nicht/); d.s.destroy(); t.link.close();
  const none = await setup({ app: () => null }); await assert.rejects(none.link.order('open'), /nicht installiert/); none.link.close();
});

test('echte Mac-App über die Leitung', { skip: !process.env.OH_DIVE }, async () => {
  const t = await setup(), p = spawn(process.env.OH_DIVE, ['--selftest', 'leitung', t.socket]); let out = ''; p.stdout.on('data', x => out += x); p.stderr.on('data', x => out += x);
  for (let i = 0; i < 300 && !t.link.state().connected; i++) await W(50);
  await t.link.order('open'); await t.link.order('speaks', false); await W(100);
  const seen = t.link.state(), code = await new Promise(r => p.on('exit', r));
  assert.equal(code, 0, out); assert.equal(seen.phase, 'hört'); assert.equal(seen.speaks, true); assert.equal(t.stopped(), 1); t.link.close();
});
