// Oberfläche Ende-zu-Ende mit Testmodell: Artefaktkarte + Seitenleiste + Export, Tabelle, Gedächtnis-Chip und -Verwaltung, Python, Moduswechsel.
// Start: node -e "import('./tests/fake-llm.mjs').then(m=>m.startFake(9911))" &  node server/server.mjs --port 8791 --data <leerer Ordner> &
//       BASE=http://127.0.0.1:8791 OUT=<Ordner> node tests/ui/chat-ui.cjs
const { chromium } = require('playwright'); const D = (process.env.OUT || '.') + '/'; const BASE = process.env.BASE || 'http://127.0.0.1:8791';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 860 }, acceptDownloads: true }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.goto(BASE + '/'); await p.waitForTimeout(1200);
  await p.evaluate(async () => { await window.OH.S.host.saveSettings({ localBase: 'http://127.0.0.1:9911/v1', permMode: 'full', network: true, root: null }); localStorage.setItem('oh:prefs', JSON.stringify({ provider: 'local', model: 'test-modell', workMode: 'chat' })); });
  await p.reload(); await p.waitForTimeout(1800);
  const send = async t => { await p.fill('#input', t); await p.keyboard.press('Enter'); await p.waitForFunction(() => !document.body.classList.contains('running'), null, { timeout: 30000 }); await p.waitForTimeout(400); };
  await send('artefakttest bitte');
  console.log('cards', await p.locator('.acard').count(), 'panel', await p.locator('#apanel.open').count());
  await p.waitForTimeout(1200);
  const fr = p.frameLocator('.aframe'); console.log('preview h1:', await fr.locator('h1').first().textContent().catch(e => 'FEHLT ' + e.message.slice(0, 80)));
  await p.screenshot({ path: D + 's2.png' });
  await p.click('#apanel [data-t=source]'); console.log('source:', (await p.locator('.asrc').textContent()).slice(0, 80));
  await p.click('#apanel [data-t=preview]');
  await p.click('#apanel [data-a=export]'); const items = await p.locator('.pop button').allTextContents(); console.log('export:', items);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.pop button', { hasText: 'Word' }).click()]); console.log('download', dl.suggestedFilename()); await dl.saveAs(D + 'dl.docx');
  await send('sheettest'); await p.waitForTimeout(1000);
  const sf = p.frameLocator('.aframe'); console.log('sheet cells:', await sf.locator('td').allTextContents().then(a => a.slice(0, 12)).catch(e => 'FEHLT'));
  await p.screenshot({ path: D + 's3.png' });
  await send('merktest'); console.log('memchip', await p.locator('.memchip').count(), await p.locator('.memchip').first().textContent().catch(() => ''));
  await p.click('.memchip [data-a=open]'); await p.waitForTimeout(600); console.log('mem rows', await p.locator('.mem').count()); await p.screenshot({ path: D + 's4.png' }); await p.click('.sheet .x');
  await send('pythontest'); console.log('py tool result:', (await p.locator('.tool .tr pre').last().textContent().catch(() => 'kein Ergebnis')).slice(0, 80));
  await p.click('#mode-seg [data-m=code]'); await p.waitForTimeout(300); console.log('mode', await p.evaluate(() => document.body.dataset.work), 'projchip hidden', await p.locator('#project-chip').isHidden());
  await p.screenshot({ path: D + 's5.png' });
  console.log(errs.join('\n') || 'keine Fehler'); await b.close();
})();
