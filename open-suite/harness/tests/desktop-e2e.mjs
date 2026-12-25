// Startet das fertige Desktop-Programm (Windows, macOS, Linux) und bedient es über das Chrome-DevTools-Protokoll:
// Schlüsselablage, Streaming, Dateien schreiben, Befehl, Python, Artefakt, Gedächtnis, Websuche, Neustart. Kein echter Modellanbieter.
// Aufruf: node tests/desktop-e2e.mjs <Programmdatei> <Ausgabeordner>
import { spawn, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { startFake } from './fake-llm.mjs';
const [exe, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true }); const PORT = 9337, W = ms => new Promise(r => setTimeout(r, ms));
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'oh-data-')), proj = fs.mkdtempSync(path.join(os.tmpdir(), 'oh-proj-')); fs.writeFileSync(path.join(proj, 'hallo.js'), 'export const gruss = "Hallo";\n');
const fake = await startFake(0); const rep = { system: `${os.type()} ${os.release()} ${os.arch()}`, schritte: {} }; let app, log = '';
async function start() {
  app = spawn(exe, [`--remote-debugging-port=${PORT}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], { env: { ...process.env, OH_USER_DATA: data } }); app.stdout.on('data', d => log += d); app.stderr.on('data', d => log += d);
  let t; for (let i = 0; i < 120 && !t; i++) { await W(500); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(x => x.type === 'page' && x.url.startsWith('oh://')); } catch {} } if (!t) throw new Error('Fenster erscheint nicht. ' + log.slice(-1500));
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); let n = 0; const wait = new Map(); ws.onmessage = m => { const j = JSON.parse(m.data); if (j.id) wait.get(j.id)?.(j); else if (j.method === 'Runtime.exceptionThrown') (rep.jsFehler ||= []).push(j.params.exceptionDetails.exception?.description || j.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise(r => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); }); await send('Runtime.enable'); await send('Page.enable');
  const js = async e => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'Fehler'); return r.result?.result?.value; };
  for (let i = 0; i < 60 && !await js('return !!window.OH?.S?.info'); i++) await W(500); await W(1500);
  return { js, shot: async f => fs.writeFileSync(path.join(OUT, f), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).result.data, 'base64')), close: async () => { ws.close(); const p = new Promise(r => app.once('exit', r)); if (process.platform === 'win32') try { execFileSync('taskkill', ['/pid', String(app.pid), '/t', '/f']); } catch {} else app.kill(); await Promise.race([p, W(8000)]); } };
}
const step = async (n, f) => { try { const v = await f(); rep.schritte[n] = v === undefined ? 'ok' : v; console.log('ok    ', n, v ?? ''); } catch (e) { rep.schritte[n] = 'FEHLER: ' + e.message; rep.fehler = (rep.fehler || 0) + 1; console.log('FEHLER', n, e.message); } };
const must = (c, m) => { if (!c) throw new Error(m); };
try {
  let a = await start(); const i = await a.js('return {host:OH.S.info.host,platform:OH.S.info.platform,ablage:OH.S.info.features.keyStorage,dive:OH.S.info.features.opendive}'); rep.info = i; await a.shot(`oh-${process.platform}-start.jpg`);
  await step('Oberfläche geladen', () => { must(i.host === 'desktop', JSON.stringify(i)); return i.platform; });
  await step('Schlüssel verschlüsselt ablegen', async () => { await a.js(`await OH.S.host.setKey('openai','sk-test-GEHEIM-987654');return 1`); must(await a.js(`return (await OH.S.host.info()).providers.openai.hasKey`), 'nicht gespeichert'); const f = fs.readFileSync(path.join(data, 'keys.json'), 'utf8'); must(!f.includes('GEHEIM'), 'Klartext in keys.json'); return i.ablage; });
  await a.js(`await OH.S.host.saveSettings({root:${JSON.stringify(proj)},permMode:'full',localBase:'http://127.0.0.1:${fake.port}/v1'});return 1`); await a.close(); a = await start(); // Einstellungen und Schlüssel überstehen den Neustart
  await step('Neustart: Einstellungen und Schlüssel da', async () => { const r = await a.js(`const x=await OH.S.host.info();return {k:x.providers.openai.hasKey,r:x.settings.root,b:x.settings.localBase}`); must(r.k && r.r === proj && r.b, JSON.stringify(r)); });
  const run = (text, wm = 'code') => a.js(`return await new Promise((res,rej)=>{const e=[];setTimeout(()=>rej(new Error('Zeitlimit')),60000);OH.S.host.run({provider:'local',model:'test-modell',text:${JSON.stringify(text)},workMode:'${wm}',project:${JSON.stringify(proj)}},x=>{e.push(x);if(x.t==='run_end')res({text:e.filter(y=>y.t==='text').map(y=>y.d).join(''),tools:e.filter(y=>y.t==='tool_result').map(y=>({text:String(y.text).slice(0,600),err:!!y.is_error})),err:e.find(y=>y.t==='error')?.message})})})`);
  const tool = async (t, wm) => { const r = await run(t, wm); must(!r.err, r.err); must(r.tools.length && !r.tools[0].err, JSON.stringify(r.tools[0] || r)); return r.tools[0].text; };
  await step('Antwort streamen', async () => { const r = await run('Hallo', 'chat'); must(/Beispiel/.test(r.text), JSON.stringify(r)); });
  await step('Datei schreiben', async () => { await tool('schreibtest'); must(fs.readFileSync(path.join(proj, 'neu.txt'), 'utf8') === 'hallo', 'Inhalt falsch'); });
  await step('Datei ändern', async () => { await tool('ändere bitte'); must(/Hallo Welt/.test(fs.readFileSync(path.join(proj, 'hallo.js'), 'utf8')), 'nicht geändert'); });
  await step('Befehl ausführen', async () => { const t = await tool('befehl'); must(/openharness-test/.test(t), t); });
  await step('Python', async () => { const t = await tool('pythontest', 'chat'); must(/5050/.test(t), t); return t.split('\n')[0]; });
  await step('Artefakt', async () => { must(/Artefakt erstellt/.test(await tool('artefakttest', 'chat')), 'kein Artefakt'); });
  await step('Gedächtnis', async () => { must(/Gespeichert/.test(await tool('merktest', 'chat')), 'nicht gespeichert'); });
  await step('Websuche (live)', async () => { const t = await tool('websuchtest', 'chat'); must(/https?:\/\//.test(t), t); return t.split('\n').slice(0, 3).join(' | ').slice(0, 220); });
  await step('Verlauf anzeigen', async () => { await a.js(`document.querySelector('#rail-open')?.offsetParent&&document.querySelector('#rail-open').click();return 1`); await a.js('location.reload();return 1').catch(() => {}); await W(3500); await a.js(`document.querySelectorAll('#chats [data-session]')[2]?.click();return 1`); await W(1500); must(await a.js(`return document.querySelectorAll('.msg').length`) > 1, 'leer'); await a.shot(`oh-${process.platform}-chat.jpg`); });
  await step('Schlüssel löschen', async () => { await a.js(`await OH.S.host.setKey('openai','');return 1`); must(!await a.js(`return (await OH.S.host.info()).providers.openai.hasKey`), 'noch da'); });
  await a.close();
} catch (e) { rep.fehler = (rep.fehler || 0) + 1; rep.abbruch = e.message; console.error('ABBRUCH', e.message); try { app?.kill(); } catch {} }
rep.log = log.split('\n').filter(l => /error|fehler/i.test(l)).slice(0, 20); fs.writeFileSync(path.join(OUT, `openharness-${process.platform}.json`), JSON.stringify(rep, null, 1)); process.exit(rep.fehler ? 1 : 0);
