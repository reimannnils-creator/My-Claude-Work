// Rechnet aus den Beispielsätzen die Entscheidungsschicht aus: node trainieren.js [--spiel] [--schreiben]
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const D = process.env.HOME + '/Library/Application Support/Wirbel/', model = args[0] || 'embeddinggemma-2-Q8_0.gguf', prefix = args[1] ?? 'task: classification | query: ', port = 47840 + (process.pid % 50);
const game = process.argv.includes('--spiel'), out = game ? 'spiel' : 'klein';
const variants = (v, k, set) => { for (const s of v) { set.push([s, k]); set.push([s + ' bitte', k]); set.push(['Bitte ' + s[0].toLowerCase() + s.slice(1), k]); } };
let labels, tests, never, B = { keys: {} }; const set = [];
if (game) {
  const G = require('./spiel.js'); labels = Object.keys(G.sets); tests = G.tests; never = 'task';
  for (const [k, v] of Object.entries(G.sets)) if (['task', 'system', 'ignore'].includes(k)) v.forEach(s => set.push([s, k])); else { variants(v, k, set); v.forEach(s => set.push(['Jetzt ' + s[0].toLowerCase() + s.slice(1), k])); }
} else {
  B = require('./beispiele.js'); tests = require('./pruefung.js'); labels = ['app', 'ask', 'ignore', ...Object.keys(B.more), ...Object.keys(B.keys)]; never = 'ask';
  B.app.forEach(s => set.push([s, 'app'])); B.ask.forEach(s => set.push([s, 'ask'])); B.ignore.forEach(s => set.push([s, 'ignore']));
  for (const [k, v] of Object.entries(B.more)) v.forEach(s => set.push([s, k]));
  for (const [k, v] of Object.entries(B.keys)) variants(v[2], k, set);
}
const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}\s.-]/gu, '').replace(/\s+/g, ' ').trim();
const seen = new Set(set.map(x => plain(x[0]))); const doppelt = tests.filter(t => seen.has(plain(t[0])));
const weg = new Set(doppelt.map(x => plain(x[0]))); if (weg.size) { console.log('Prüfsätze aus dem Training genommen:', [...weg].join(', ')); for (let i = set.length - 1; i >= 0; i--) if (weg.has(plain(set[i][0]))) set.splice(i, 1); }
const p = spawn(D + 'llama/b13710/llama-server', ['-m', D + 'modelle/' + model, '--embedding', '--host', '127.0.0.1', '--port', port, '-ngl', '99', '-c', '2048', '-b', '512', '-ub', '512', '-np', '1', '--no-webui'], { stdio: 'ignore' });
process.on('exit', () => p.kill());
(async () => {
  const t0 = Date.now(); for (;;) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 40)); if (Date.now() - t0 > 40000) { console.log('startet nicht'); process.exit(1); } }
  const load = Date.now() - t0;
  // Nach dem Rechnen hat der Server die alte Verbindung geschlossen: dann noch einmal.
  const ask = (u, o) => fetch(u, o).catch(() => new Promise(r => setTimeout(r, 200)).then(() => fetch(u, o)));
  const embed = async s => { const r = await (await ask(`http://127.0.0.1:${port}/v1/embeddings`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: prefix + plain(s) }) })).json(); if (!r.data) throw new Error(JSON.stringify(r)); const v = r.data[0].embedding, n = Math.hypot(...v); return v.map(x => x / n); };
  const X = [], t1 = Date.now(); for (const [s] of set) X.push(await embed(s)); const each = (Date.now() - t1) / set.length;
  const dim = X[0].length, K = labels.length, Y = set.map(x => labels.indexOf(x[1]));
  const count = Array(K).fill(0); Y.forEach(y => count[y]++);
  const mean = Array(dim).fill(0); X.forEach(v => v.forEach((x, i) => mean[i] += x / X.length)); X.forEach(v => { for (let i = 0; i < dim; i++) v[i] = (v[i] - mean[i]) * 10; });
  const W = Array.from({ length: K }, () => new Float64Array(dim + 1)), M = W.map(() => new Float64Array(dim + 1));
  const probs = v => { const z = W.map(w => { let s = w[dim]; for (let i = 0; i < dim; i++) s += w[i] * v[i]; return s; }), m = Math.max(...z), e = z.map(x => Math.exp(x - m)), t = e.reduce((a, b) => a + b); return e.map(x => x / t); };
  for (let ep = 0; ep < 220; ep++) { const G = W.map(() => new Float64Array(dim + 1)); X.forEach((v, n) => { const q = probs(v), c = Math.sqrt(1 / count[Y[n]]) * 3; for (let k = 0; k < K; k++) { const g = (q[k] - (k === Y[n])) * c / 60; if (Math.abs(g) < 1e-7) continue; for (let i = 0; i < dim; i++) G[k][i] += g * v[i]; G[k][dim] += g; } });
    for (let k = 0; k < K; k++) for (let i = 0; i <= dim; i++) { M[k][i] = 0.9 * M[k][i] - 0.35 * (G[k][i] + (i < dim ? 0.0025 * W[k][i] : 0)); W[k][i] += M[k][i]; } }
  const top = async s => { const b = performance.now(), v = (await embed(s)).map((x, i) => (x - mean[i]) * 10), ms = performance.now() - b, q = probs(v), i = q.indexOf(Math.max(...q)); return [labels[i], q[i], ms]; };
  // --vergleichen: dieselben Prüfsätze mit der bisherigen Schicht, vor dem Überschreiben.
  if (process.argv.includes('--vergleichen') && !game) {
    const J = JSON.parse(fs.readFileSync(path.join(__dirname, 'klein.json'))), b = fs.readFileSync(path.join(__dirname, 'klein.bin')), F = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = J.labels.length, off = n * (dim + 1);
    const old = async s => { const v = await embed(s); let best = 0, top = -Infinity; for (let k = 0; k < n; k++) { let z = F[k * (dim + 1) + dim]; for (let i = 0; i < dim; i++) z += F[k * (dim + 1) + i] * (v[i] - F[off + i]) * 10; if (z > top) { top = z; best = k; } } return J.labels[best].id; };
    const cut = tests.length - (tests.neu || 0); let a = 0, c = 0; for (let i = 0; i < tests.length; i++) { const ok = await old(tests[i][0]) === tests[i][1]; if (ok) i < cut ? a++ : c++; }
    console.log(`bisher: alte Prüfsätze ${a}/${cut}, neue ${c}/${tests.length - cut}`);
  }
  const rows = []; for (const [s, want] of tests) rows.push([s, want, ...(await top(s))]);
  const ms = rows.map(r => r[4]).sort((a, b) => a - b);
  console.log(`${model}: geladen in ${load} ms, ${dim} Werte, ${each.toFixed(1)} ms je Satz, Prüfung Mitte ${ms[ms.length >> 1].toFixed(1)} ms, langsamster ${ms.at(-1).toFixed(1)} ms`);
  if (tests.neu) { const cut = tests.length - tests.neu, good = l => l.filter(r => r[1] === r[2]).length; console.log(`jetzt: alte Prüfsätze ${good(rows.slice(0, cut))}/${cut}, neue ${good(rows.slice(cut))}/${tests.neu}`); }
  console.log(`erste Wahl richtig ${rows.filter(r => r[1] === r[2]).length}/${rows.length}`);
  for (const t of [0.5, 0.6, 0.7, 0.8]) { const act = rows.filter(r => r[2] !== never && r[3] >= t), wrong = act.filter(r => r[1] !== r[2]); console.log(` ab ${t}: selbst entschieden ${act.length} von ${rows.filter(r => r[1] !== never).length}, davon falsch ${wrong.length}${wrong.length ? ': ' + wrong.map(r => `${r[0]} → ${r[2]} ${r[3].toFixed(2)}`).join('; ') : ''}`); }
  console.log(' daneben:', rows.filter(r => r[1] !== r[2]).map(r => `${r[0]} → ${r[2]} ${r[3].toFixed(2)}`).join('; '));
  if (process.argv.includes('--schreiben')) { const buf = new Float32Array(K * (dim + 1) + dim); W.forEach((w, k) => buf.set(w, k * (dim + 1))); buf.set(mean, K * (dim + 1));
    fs.writeFileSync(path.join(__dirname, out + '.bin'), Buffer.from(buf.buffer)); fs.writeFileSync(path.join(__dirname, out + '.json'), JSON.stringify({ model, prefix, dim, labels: labels.map(l => ({ id: l, key: B.keys[l]?.[0], done: B.keys[l]?.[1] })) }, null, 1)); console.log('geschrieben'); }
  process.exit(0);
})();
