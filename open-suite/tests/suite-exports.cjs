// Abnahmetest der zwölf Suite-Apps: Beispiel öffnen, lokal speichern, neu laden (Wiederöffnen), jeden Export auslösen.
// Aufruf: node tests/suite-exports.cjs [Basis-URL] [Ausgabeordner]
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8123/apps/';
const OUT = process.argv[3] || path.join(__dirname, 'out');
const APPS = ['openpics', 'openvids', 'opensounds', 'openicons', 'opendocs', 'opensheets', 'openslides', 'openforms', 'opensites', 'openboards', 'opennotes', 'opengraphs'];
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const report = [];
  const only = process.env.APPS?.split(',') || APPS;
  await Promise.all(only.map(async app => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + app + '/#beispiel'); await p.waitForFunction(() => /gespeichert/.test(document.querySelector('#docstate')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
    await p.waitForTimeout(800);
    const name = await p.inputValue('#docname');
    // Wiederöffnen: Seite neu laden, zuletzt geöffnetes Dokument muss wieder erscheinen
    await p.goto(BASE + app + '/'); await p.waitForTimeout(2500); const reopened = await p.inputValue('#docname').catch(() => '');
    const items = await p.$$eval('#b-export ~ .os-pop button span', x => x.map(e => e.textContent));
    const res = [];
    for (const label of items) {
      if (/Video/.test(label) && !process.env.VIDEO) { res.push({ label, skipped: 'Echtzeit-Export separat getestet' }); continue; }
      try {
        const dlP = p.waitForEvent('download', { timeout: /Video/.test(label) ? 60000 : 20000 }); dlP.catch(() => {});
        await p.evaluate(l => document.querySelector('#b-export').click(), 0); await p.evaluate(l => [...document.querySelectorAll('.os-pop button')].find(b => b.querySelector('span')?.textContent === l).click(), label);
        await p.waitForTimeout(400); const pri = await p.$('.os-dlg .os-btn.pri'); if (pri) await pri.click({ timeout: 5000 });
        const dl = await dlP; const f = path.join(OUT, `${app}-${dl.suggestedFilename()}`); await dl.saveAs(f);
        res.push({ label, file: path.basename(f), bytes: fs.statSync(f).size });
      } catch (e) { res.push({ label, error: e.message.split('\n')[0] }); }
      await p.keyboard.press('Escape').catch(() => {});
    }
    report.push({ app, sample: name, reopened: reopened === name, exports: res, errors: errs });
    const lines = [`${app}: Beispiel „${name}“, wiedergeöffnet=${reopened === name}, Exporte ${res.filter(r => r.bytes).length}/${res.length}${errs.length ? ' FEHLER: ' + errs.join(' | ') : ''}`];
    res.forEach(r => lines.push(`   ${r.bytes ? 'OK ' : r.skipped ? '-- ' : 'ERR'} ${r.label}${r.bytes ? ` → ${r.file} (${r.bytes} B)` : r.skipped ? ` (${r.skipped})` : ` (${r.error})`}`)); console.log(lines.join('\n'));
    await ctx.close();
  }));
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1)); await b.close();
  const bad = report.filter(r => r.errors.length || !r.reopened || r.exports.some(e => e.error)); console.log(bad.length ? 'FEHLGESCHLAGEN: ' + bad.map(b => b.app).join(', ') : 'Alle geprüften Apps ok'); process.exit(bad.length ? 1 : 0);
})();
