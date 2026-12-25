// Skriptgesteuerter, OpenAI-kompatibler Testendpunkt (nur für Tests; ersetzt kein echtes Modell).
// Merkt sich jede Anfrage, damit Tests System-Prompt und Werkzeuge prüfen können.
import http from 'node:http';

export function startFake(port = 0) {
  const requests = [];
  const srv = http.createServer(async (req, res) => {
    if (req.url.endsWith('/models')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'test-modell', created: 1 }] })); }
    let b = ''; for await (const c of req) b += c; const body = JSON.parse(b || '{}'); requests.push(body);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const last = body.messages.at(-1);
    const userText = [...body.messages].reverse().find(m => m.role === 'user');
    const said = typeof userText?.content === 'string' ? userText.content : (userText?.content || []).map(c => c.text || '').join(' ');
    const send = o => res.write(`data: ${JSON.stringify(o)}\n\n`);
    const words = async (text, delay = 12) => { for (const w of text.match(/\S+\s*|\s+/g)) { if (res.destroyed) return; send({ choices: [{ delta: { content: w } }] }); await new Promise(r => setTimeout(r, delay)); } };
    const call = (name, args) => { send({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_' + Date.now(), function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: 'tool_calls' }] }); };
    const lastCall = [...body.messages].reverse().find(m => m.role === 'assistant' && m.tool_calls)?.tool_calls?.[0]?.function?.name;
    if (last.role !== 'tool') {
      if (/artefakttest/i.test(said)) { call('artifact', { action: 'create', type: 'doc', title: 'Bericht', content: { blocks: [{ type: 'heading', level: 1, text: 'Titel' }, { type: 'paragraph', text: [{ t: 'Hallo ', b: true }, { t: 'Welt' }] }, { type: 'table', rows: [['A', 'B'], ['1', '2']] }] } }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/artefaktfehler/i.test(said)) { call('artifact', { action: 'create', type: 'sheet', content: { sheets: [{ name: 'T', cells: { A0: 'x' } }] } }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/sheettest/i.test(said)) { call('artifact', { action: 'create', type: 'sheet', title: 'Rechnung', content: { sheets: [{ name: 'Blatt1', cells: { A1: 'Preis', B1: '12', B2: '30', B3: '=SUMME(B1:B2)' } }] } }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/pythontest/i.test(said)) { call('python_run', { code: 'print(sum(range(101)))' }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/pythonlang/i.test(said)) { call('python_run', { code: Array(51).fill('x=1').join('\n') }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/merktest/i.test(said)) { call('memory', { action: 'write', name: 'Lieblingsfarbe', description: 'Mag Grün', type: 'user', body: 'Die Person mag die Farbe Grün.' }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/websuchtest/i.test(said)) { call('web_search', { query: 'Wikipedia Hamburg', max_results: 3 }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/schreibtest/i.test(said)) { call('write_file', { path: 'neu.txt', content: 'hallo' }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/teilauftrag/i.test(said)) { call('task', { description: 'Datei finden', prompt: 'Lies die Datei hallo.js im Projekt und berichte ihren Inhalt.' }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/todotest/i.test(said)) { call('todo_write', { todos: [{ content: 'Lesen', status: 'completed' }, { content: 'Schreiben', status: 'in_progress' }, { content: 'Testen', status: 'pending' }] }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/todofehler/i.test(said)) { call('todo_write', { todos: [{ content: 'A', status: 'in_progress' }, { content: 'B', status: 'in_progress' }] }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/bgtest/i.test(said)) { call('shell_start', { command: "node -e \"setInterval(()=>console.log('tick'),50)\"" }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
      if (/uploadtest/i.test(said)) { call('view_upload', { name: 'daten.csv' }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
    }
    if (/Fasse unser bisheriges Gespräch/.test(said)) { await words('Ziel: Bericht erstellen. Erledigt: Artefakt angelegt. Offen: nichts.'); send({ choices: [{ delta: {}, finish_reason: 'stop' }] }); res.write('data: [DONE]\n\n'); return res.end(); }
    if (/browsertest/i.test(said) && last.role === 'tool') {
      const r = last.content;
      if (lastCall === 'browser_open') { const m = /\[(e\d+)\] button "Preisliste anzeigen"/.exec(r); if (m) call('browser_click', { ref: m[1] }); else await words('Knopf nicht gefunden.'); }
      else if (lastCall === 'browser_click') call('browser_script', { purpose: 'Preistabelle als Zeilen auslesen', code: "return [...document.querySelectorAll('table tr')].map(r => [...r.cells].map(c => c.innerText.trim()));" });
      else if (lastCall === 'browser_script') { const rows = JSON.parse(r); call('browser_export', { path: 'preise.csv', format: 'csv', rows }); }
      else await words('Fertig: Die Preisliste liegt als preise.csv im Projekt, mit Quelle.');
      send({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 10 } }); res.write('data: [DONE]\n\n'); return res.end();
    }
    if (/browsertest/i.test(said)) { call('browser_open', { url: said.match(/https?:\/\/\S+/)[0] }); send({ choices: [] }); res.write('data: [DONE]\n\n'); return res.end(); }
    if (last.role === 'tool') {
      const r = last.content;
      if (/Geändert|Angelegt/.test(r)) await words('Erledigt. Die Datei ist angepasst:\n\n```js\nexport const gruss = "Hallo Welt";\n```\n');
      else if (/Exit-Code/.test(r)) await words('Der Befehl lief durch.\n\n> Ausgabe geprüft.\n');
      else await words(`Ich habe die Datei gelesen.\n\n| Zeile | Inhalt |\n|---|---|\n| 1 | ${r.split('\n')[0].replace(/\|/g, '/').trim()} |\n\n- Punkt eins\n- Punkt zwei\n`);
    } else if (/lies/i.test(said)) { await words('Ich sehe mir die Datei an. '); call('read_file', { path: 'hallo.js' }); }
    else if (/ändere/i.test(said)) { call('edit_file', { path: 'hallo.js', old_text: 'Hallo', new_text: 'Hallo Welt' }); }
    else if (/befehl/i.test(said)) { call('shell', { command: 'echo openharness-test' }); }
    else if (/lang/i.test(said)) await words(Array.from({ length: 400 }, (_, i) => `Wort${i}`).join(' '), 25);
    else await words('Hallo! Hier ist ein Beispiel:\n\n```python\ndef gruss(name):\n    return f"Hallo {name}"\n```\n\n1. Erstens\n2. Zweitens\n');
    send({ choices: [], usage: { prompt_tokens: 120, completion_tokens: 40 } });
    res.write('data: [DONE]\n\n'); res.end();
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r({ srv, port: srv.address().port, requests, close: () => srv.close() })));
}

if (process.argv[1]?.endsWith('fake-llm.mjs')) startFake(+process.argv[2] || 8099).then(f => console.log('Fake-LLM auf Port', f.port));
