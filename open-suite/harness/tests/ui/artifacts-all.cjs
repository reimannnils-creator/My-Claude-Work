// Rendert und exportiert alle 22 Artefakttypen im echten Browser (Vorschau-Rahmen ohne JS-Fehler, Export erzeugt Dateien).
// Start: node server/server.mjs --port 8791 --data <leerer Ordner>;  dann: BASE=http://127.0.0.1:8791 node tests/ui/artifacts-all.cjs  (playwright muss auflösbar sein)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8791';
(async () => {
  const { ok } = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, 'ok22.mjs')).href);
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await p.goto(BASE + '/'); await p.waitForTimeout(1200);
  const res = await p.evaluate(async ok => {
    const R = await import('/artifacts-render.js'); const X = await import('/artifacts-export.js'); const out = [];
    for (const [t, c] of Object.entries(ok)) {
      const r = { t }; try { const html = R.renderHTML(t, c, 'T'); r.len = html.length; const fr = document.createElement('iframe'); fr.setAttribute('sandbox', 'allow-scripts'); fr.src = 'preview.html'; fr.style.cssText = 'width:600px;height:300px'; document.body.append(fr);
        r.errs = await new Promise(res => { const errs = []; const h = e => { if (e.data?.err) errs.push(e.data.err); }; addEventListener('message', h); fr.onload = () => { fr.contentWindow.postMessage({ oh: 'preview', html: html.replace('<head', '<head').replace(/<body/, '<body') + '<script>addEventListener("error",e=>parent.postMessage({err:e.message},"*"))<\/script>' }, '*'); setTimeout(() => { removeEventListener('message', h); res(errs); }, 500); }; });
        r.exp = []; for (const e of X.exportsFor({ type: t, title: 'T', content: c, version: 1 })) { try { const f = await e.run(); r.exp.push(f.name + ':' + f.blob.size); } catch (er) { r.exp.push('FEHLER ' + e.label + ' ' + er.message); } }
        fr.remove(); } catch (e) { r.err = e.message; } out.push(r); }
    return out; }, ok);
  for (const r of res) console.log(r.t.padEnd(9), r.err ? 'FEHLER ' + r.err : `ok len=${r.len} jsErrors=${JSON.stringify(r.errs)} export=${r.exp.join(', ')}`);
  await b.close(); if (res.some(r => r.err || r.errs?.length || r.exp.some(x => x.startsWith('FEHLER')))) { console.log('FEHLGESCHLAGEN'); process.exit(1); } console.log('alle 22 Typen ok');
})();
