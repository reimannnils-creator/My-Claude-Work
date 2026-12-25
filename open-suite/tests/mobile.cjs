// Handy-Prüfung (390 × 760, Touch): nichts überlappt oder ragt heraus, jedes Seitenpaneel öffnet und schließt, Suche, Datei-Menü, Zwei-Finger-Zoom.
// Aufruf: node tests/mobile.cjs [Basis-URL der fertigen Dateien] [Ordner für Bilder]
const { chromium } = require('playwright'); const path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8123/release/html/', OUT = process.argv[3]; const A = ['OpenPics', 'OpenVids', 'OpenSounds', 'OpenIcons', 'OpenDocs', 'OpenSheets', 'OpenSlides', 'OpenForms', 'OpenSites', 'OpenBoards', 'OpenNotes', 'OpenGraphs'];
(async () => {
  const b = await chromium.launch(); let bad = 0;
  await Promise.all(A.map(async a => {
    const c = await b.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p = await c.newPage(), e = []; p.on('pageerror', x => e.push(x.message));
    try {
      await p.goto(BASE + a + '/index.html#beispiel'); await p.waitForFunction(() => /gespeichert/.test(document.querySelector('#docstate')?.textContent), null, { timeout: 30000 }); await p.waitForTimeout(500);
      e.push(...await p.evaluate(() => { const out = [], vis = [...document.querySelectorAll('.os-top button,.os-top .os-name')].filter(x => x.offsetParent && x.getBoundingClientRect().width); const r = vis.map(x => [x.title || x.id, x.getBoundingClientRect()]);
        for (const [n, q] of r) { if (q.right > innerWidth + 1 || q.left < -1) out.push(`Kopfzeile: ${n} ragt heraus`); if (q.height && q.height < 22) out.push(`Kopfzeile: ${n} zu niedrig`); }
        for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (r[i][1].right - 2 > r[j][1].left && r[j][1].right - 2 > r[i][1].left) out.push(`Kopfzeile: ${r[i][0]} überlappt ${r[j][0]}`);
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push('Seite ist breiter als der Bildschirm'); return out; }));
      const n = await p.locator('#panelbtns button').count();
      for (let i = 0; i < n; i++) { await p.locator('#panelbtns button').nth(i).tap(); await p.waitForTimeout(700); const box = await p.locator('.side.panel-open').boundingBox(); if (!box || box.x < 0 || box.x + box.width > 391 || box.y + box.height > 761 || box.height < 60) e.push(`Paneel ${i + 1}: ${JSON.stringify(box)}`); if (OUT) await p.screenshot({ path: path.join(OUT, `${a}-p${i + 1}.png`) }); await p.locator('#panelbtns button').nth(i).tap(); if (await p.locator('.side.panel-open').count()) e.push(`Paneel ${i + 1} schließt nicht`); }
      await p.tap('#b-file'); await p.waitForTimeout(150); await p.locator('.os-file button', { hasText: 'Exportieren' }).tap(); await p.waitForTimeout(150); const sub = await p.locator('.os-file.sub').boundingBox(); if (!sub || sub.x + sub.width > 391 || sub.y + sub.height > 761) e.push('Export-Untermenü nicht vollständig sichtbar ' + JSON.stringify(sub)); if (OUT) await p.screenshot({ path: path.join(OUT, `${a}-datei.png`) });
      await p.locator('.os-name').tap(); await p.waitForTimeout(150); await p.tap('#b-find'); await p.waitForTimeout(150); await p.fill('#cmdq', 'dunkel'); await p.waitForTimeout(100); if (!await p.locator('#cmdres button').count()) e.push('Befehlssuche ohne Treffer'); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
      if (['OpenBoards', 'OpenPics', 'OpenIcons'].includes(a)) {
        const sel = { OpenBoards: '#svg', OpenPics: '#ov', OpenIcons: '#ed' }[a]; const z = () => p.evaluate(() => (document.querySelector('.status')?.innerText.match(/(\d+)\s*%/) || [])[1]); const z0 = +await z(), h0 = await p.evaluate(() => __openApp.api.hist.u.length);
        const cdp = await c.newCDPSession(p); const T = (t, pts) => cdp.send('Input.dispatchTouchEvent', { type: t, touchPoints: pts }); await T('touchStart', [{ x: 180, y: 400, id: 1 }]); await T('touchStart', [{ x: 180, y: 400, id: 1 }, { x: 220, y: 400, id: 2 }]); for (let k = 1; k <= 8; k++) await T('touchMove', [{ x: 180 - k * 8, y: 400, id: 1 }, { x: 220 + k * 8, y: 400, id: 2 }]); await T('touchEnd', []); await p.waitForTimeout(250);
        const z1 = +await z(), h1 = await p.evaluate(() => __openApp.api.hist.u.length); if (!(z1 > z0 * 1.3)) e.push(`Zwei-Finger-Zoom wirkungslos (${sel}: ${z0} → ${z1} %)`); if (h1 !== h0) e.push('Zoomgeste hat das Dokument verändert');
      }
    } catch (x) { e.push(String(x.message).split('\n')[0]); }
    console.log(a, e.length ? 'FEHLER: ' + e.join(' | ') : 'ok'); bad += e.length; await c.close();
  }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
