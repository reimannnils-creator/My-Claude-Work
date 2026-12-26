// OpenHarness als einzelne Datei und mit nachgebildeter iOS-Hülle: Schlüssel, Streaming, Werkzeuge, Artefakt, Export, Wiederöffnen, kein Schlüssel in Seite/Speicher.
// Aufruf: node tests/ui/local-ui.cjs [Ordner für Bilder]   (startet den Testanbieter selbst; keine echten Anbieter)
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const assert = require('assert');
const OUT = process.argv[2] || path.join(__dirname, '../../../tests/out'); require('fs').mkdirSync(OUT, { recursive: true }); const FILE = 'file://' + path.join(__dirname, '../../../release/html/OpenHarness/index.html'); const KEY = 'sk-test-GEHEIM-1234567890';
(async () => {
  const { startFake } = await import(path.join(__dirname, '../fake-llm.mjs')); const fake = await startFake(0), base = `http://127.0.0.1:${fake.port}/v1`;
  const b = await chromium.launch();
  for (const mode of ['datei', 'ios']) {
    const ios = mode === 'ios'; const ctx = await b.newContext({ viewport: ios ? { width: 390, height: 760 } : { width: 1360, height: 860 }, isMobile: ios, hasTouch: ios, acceptDownloads: true, ...(ios ? { deviceScaleFactor: 2 } : {}) });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); const seen = []; const chain = new Map(), saved = [];
    if (ios) { // native Hülle nachbilden: Schlüsselbund und Netz außerhalb der Seite
      await p.exposeFunction('__native', async m => {
        if (m.cmd === 'key.has') return chain.has(m.id); if (m.cmd === 'key.set') { m.value ? chain.set(m.id, m.value) : chain.delete(m.id); return true; }
        if (m.cmd === 'chunk') return true; if (m.cmd === 'save') { saved.push(m.name); return 'saved'; }
        if (m.cmd === 'net.start') { seen.push({ url: m.url, headers: m.headers, key: chain.get(m.key) }); (async () => { const r = await fetch(m.url.replace('https://api.openai.com/v1', base), { method: m.method, headers: m.headers, body: m.body }); await p.evaluate(([i, o]) => __net(i, o), [m.id, { status: r.status, headers: Object.fromEntries(r.headers), url: m.url }]); for await (const c of r.body) await p.evaluate(([i, o]) => __net(i, o), [m.id, { data: Buffer.from(c).toString('base64') }]); await p.evaluate(i => __net(i, { end: true }), m.id); })().catch(() => {}); return true; }
        return true; });
      await p.addInitScript(() => { if (window === top) window.webkit = { messageHandlers: { open: { postMessage: m => window.__native(m) } } }; });
    } else await ctx.route('https://api.openai.com/**', async r => { seen.push({ url: r.request().url(), headers: r.request().headers() }); const x = await fetch(r.request().url().replace('https://api.openai.com/v1', base), { method: r.request().method(), headers: { 'content-type': 'application/json' }, body: r.request().postData() || undefined }); await r.fulfill({ status: x.status, headers: { 'content-type': x.headers.get('content-type'), 'access-control-allow-origin': '*' }, body: Buffer.from(await x.arrayBuffer()) }); });
    await p.goto(FILE); await p.waitForFunction(() => window.OH, null, { timeout: 15000 }); await p.waitForTimeout(1200); await p.screenshot({ path: path.join(OUT, `oh-${mode}-start.png`) });
    assert.equal(await p.evaluate(() => OH.S.info.host), ios ? 'mobile' : 'page');
    // Schlüssel über die Oberfläche eintragen
    await p.evaluate(() => OH.openSettings('keys')); await p.waitForTimeout(400); const row = p.locator('.prov', { hasText: 'OpenAI' }); await row.locator('input[type=password]').fill(KEY); await row.locator('[data-k=save]').click();
    await p.waitForFunction(() => OH.S.info.providers.openai.hasKey, null, { timeout: 10000 }); await p.screenshot({ path: path.join(OUT, `oh-${mode}-schluessel.png`) }); await p.click('.sheet .x');
    await p.evaluate(() => OH.savePrefs({ provider: 'openai', model: 'gpt-test' }));
    const send = async t => { await p.fill('#input', t); await p.click('#send'); await p.waitForFunction(() => OH.S.running === false && document.querySelectorAll('.msg.assistant').length > 0, null, { timeout: 20000 }); await p.waitForTimeout(500); };
    await send('Hallo'); assert.match(await p.locator('.msg.assistant').last().innerText(), /Beispiel/);
    await send('artefakttest'); assert.equal(await p.locator('.acard').count(), 1); assert.equal(await p.locator('#apanel.open').count(), 1); assert.match(await p.frameLocator('.aframe').locator('h1').innerText(), /Titel/); await p.screenshot({ path: path.join(OUT, `oh-${mode}-artefakt.png`) });
    await p.click('#apanel [data-a=export]'); if (ios) { await p.locator('.pop button', { hasText: 'Word' }).click(); await p.waitForTimeout(700); assert.deepEqual(saved, ['Bericht.docx']); } else { const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.pop button', { hasText: 'Word' }).click()]); assert.equal(d.suggestedFilename(), 'Bericht.docx'); }
    await p.click('#apanel [data-a=close]'); await send('merktest'); await send('Hallo'); assert.ok(await p.evaluate(() => { const s = document.querySelector('#scroller'); return s.scrollHeight - s.scrollTop - s.clientHeight < 80; }), 'Verlauf läuft nicht mit'); assert.equal(await p.locator('.memchip').count(), 1); await p.screenshot({ path: path.join(OUT, `oh-${mode}-chat.png`) });
    const tools = (fake.requests.at(-1).tools || []).map(t => t.function.name); assert.ok(tools.includes('artifact') && !tools.includes('python_run') && tools.includes('web_search') === ios, tools.join());
    // Schlüssel darf nirgends in der Seite liegen; iOS: nie in den Kopfzeilen der Seite, nur im Schlüsselbund
    const dump = await p.evaluate(async () => { const dbs = await indexedDB.databases(); let s = JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.documentElement.outerHTML.slice(-200000); for (const d of dbs) { const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); }); for (const n of db.objectStoreNames) s += JSON.stringify(await new Promise(r => { const q = db.transaction(n).objectStore(n).getAll(); q.onsuccess = () => r(q.result); })); } return s; });
    assert.ok(!dump.includes('GEHEIM'), 'Schlüssel in der Seite gefunden'); if (ios) { assert.ok(seen.every(x => !JSON.stringify(x.headers).includes('GEHEIM'))); assert.equal(seen.at(-1).key, KEY); assert.deepEqual([...chain.keys()], ['openai']); } else assert.match(seen.at(-1).headers.authorization, /GEHEIM/);
    // Neu laden: Verlauf und Artefakt sind da; Datei: Schlüssel weg, iOS: noch im Schlüsselbund
    await p.reload(); await p.waitForFunction(() => window.OH); await p.waitForTimeout(1200); assert.equal(await p.evaluate(() => OH.S.info.providers.openai.hasKey), ios);
    if (ios) { await p.click('#rail-open'); await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `oh-${mode}-leiste.png`) }); } await p.locator('#chats [data-session]').first().click(); await p.waitForTimeout(800); assert.equal(await p.locator('.acard').count(), 1);
    assert.deepEqual(errs, []); console.log(mode, 'ok'); await ctx.close();
  }
  { // Langsamer Schlüsselbund (iOS): Oberfläche steht trotzdem sofort, der Stand wird nachgezogen und beim nächsten Start gemerkt
    const p = await (await b.newContext({ viewport: { width: 1024, height: 1300 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { if (window === top) window.webkit = { messageHandlers: { open: { postMessage: async m => { if (m.cmd === 'key.has') { await new Promise(r => setTimeout(r, 4000)); return m.id === 'openai'; } return true; } } } }; });
    const start = async () => { const t = Date.now(); await p.waitForFunction(() => window.OH && document.querySelector('#input').offsetWidth > 100, null, { timeout: 15000 }); return [Date.now() - t, await p.evaluate(() => OH.S.info.providers.openai.hasKey)]; };
    await p.goto(FILE); const [t1, k1] = await start(); await p.waitForFunction(() => OH.S.info.providers.openai.hasKey, null, { timeout: 12000 });
    await p.reload(); const [t2, k2] = await start(); assert.ok(t1 < 3500 && t2 < 3500, `Start blockiert: ${t1}/${t2} ms`); assert.deepEqual([k1, k2, errs], [false, true, []]); console.log('langsamer Schlüsselbund ok', t1, t2, 'ms');
  }
  await b.close(); fake.close(); fake.srv.closeAllConnections?.();
})().catch(e => { console.error('FEHLER', e); process.exit(1); });
