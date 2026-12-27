#!/usr/bin/env node
/* Liest aus den zwölf gebauten Suite-Apps, welcher Knopf unter welchem Reiter steckt, und schreibt suite.json.
   Danach macht wege.py daraus Klickwege. Aufruf: node Training/reiter.cjs (braucht Playwright). */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const html = path.resolve(__dirname, '../../release/html');
(async () => {
  const b = await chromium.launch(), out = {};
  for (const app of fs.readdirSync(html).sort()) {
    if (app === 'OpenHarness') continue;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' })); // ⌘ statt Strg, wie auf dem Mac
    await p.goto('file://' + path.join(html, app, 'index.html')); await p.waitForTimeout(1200);
    await p.getByText('Leer beginnen').first().click().catch(() => {}); await p.waitForTimeout(1200);
    out[app] = await p.evaluate(() => {
      const mid = e => { const r = e.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; };
      const tabs = [...document.querySelectorAll('#ostabs .tab')].filter(t => t.getBoundingClientRect().width).map(t => [t.textContent.trim(), ...mid(t)]);
      const panes = [...document.querySelectorAll('.os-rib .pane')].map(P => [P.dataset.tab, [...P.querySelectorAll('button')].filter(x => !x.closest('.os-pop'))
        .map(x => [x.getAttribute('aria-label') || x.title || x.innerText.trim(), x.classList.contains('hasm') ? 1 : 0])]);
      return { tabs, panes };
    });
    await p.close();
  }
  await b.close();
  fs.writeFileSync(path.join(__dirname, 'suite.json'), JSON.stringify(out));
  for (const [a, x] of Object.entries(out)) console.log(a, x.tabs.map(t => t.join(' ')).join(' | '), '·', x.panes.reduce((n, p) => n + p[1].length, 0), 'Knöpfe');
})();
