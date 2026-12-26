// Tippen: Text kommt an, Rückgängig nimmt ihn zurück, Fokus und Schreibmarke bleiben, Neustart zeigt den Stand. Aufruf wie undo.cjs.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const T = { opendocs: '[contenteditable=true]', opennotes: '#body', opensheets: '#grid td >> nth=60', openforms: 'input[type=text], input:not([type]), textarea' };
  await Promise.all(Object.entries(T).map(async ([id, q]) => {
    const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage(), js = []; p.on('pageerror', e => js.push(e.message)); await p.goto(`http://127.0.0.1:8123/apps/${id}/index.html#beispiel`); await p.waitForTimeout(1500);
    const el = id === 'openforms' ? p.locator('#work').locator(q).first() : p.locator(q).first(); await el.click(); if (id !== 'opensheets') await p.keyboard.press('End'); const get = () => p.evaluate(() => JSON.stringify(__openApp.cfg.get()));
    await p.keyboard.type('Prüfwort eins', { delay: 25 }); if (id === 'opensheets') await p.keyboard.press('Enter'); await p.waitForTimeout(300); const a = await get(), f = await p.evaluate(() => document.activeElement !== document.body);
    await p.waitForTimeout(1500); await p.goto(`http://127.0.0.1:8123/apps/${id}/index.html`); await p.waitForTimeout(1400); const c = await get();
    await p.goto(`http://127.0.0.1:8123/apps/${id}/index.html#beispiel`); await p.waitForTimeout(100); await p.reload(); await p.waitForTimeout(1500); const el2 = id === 'openforms' ? p.locator('#work').locator(q).first() : p.locator(q).first(); await el2.click(); if (id !== 'opensheets') await p.keyboard.press('End');
    await p.keyboard.type('Zweitwort'); if (id === 'opensheets') await p.keyboard.press('Enter'); await p.waitForTimeout(200); const d = await get(); await p.evaluate(() => __openApp.api.undo()); await p.waitForTimeout(300); const e = await get();
    const err = [!a.includes('Prüfwort eins') && 'Text fehlt', !f && 'Fokus verloren', !c.includes('Prüfwort eins') && 'nach Neustart weg', !d.includes('Zweitwort') && 'zweiter Text fehlt', e.includes('Zweitwort') && 'Rückgängig wirkt nicht', ...js].filter(Boolean); if (err.length) bad++; console.log(id.padEnd(11), err.length ? 'FEHLER ' + err.join(' | ') : 'ok');
  })); await b.close(); process.exit(bad ? 1 : 0);
})();
