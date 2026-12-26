// Tastenkürzel dürfen nach mehreren geöffneten Dokumenten nur einmal wirken. Aufruf wie open-race.cjs.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const T = { openslides: ['Control+m', d => d.slides.length], opennotes: ['Control+n', d => JSON.stringify(d).split('"body"').length], openboards: ['Control+d', d => d.items.length], openicons: ['Control+d', d => JSON.stringify(d).split('"id"').length] };
  await Promise.all(Object.entries(T).map(async ([id, [key, count]]) => {
    const p = await b.newPage({ viewport: { width: 1300, height: 850 } }); await p.goto(`http://127.0.0.1:8123/apps/${id}/index.html#beispiel`); await p.waitForTimeout(1500); const res = [];
    for (let i = 0; i < 3; i++) {
      if (i) { await p.evaluate(() => __openApp.newDoc(true)); await p.waitForTimeout(700); }
      if (id === 'openslides') await p.evaluate(() => document.activeElement?.blur?.()); if (/boards|icons/.test(id)) { await p.evaluate(() => { document.activeElement?.blur?.(); }); await p.keyboard.press('Control+a'); }
      const a = count(await p.evaluate(() => __openApp.cfg.get())); await p.keyboard.press(key); await p.waitForTimeout(350); res.push(count(await p.evaluate(() => __openApp.cfg.get())) - a);
    }
    const ok = res[0] > 0 && res.every(x => x === res[0]); if (!ok) bad++; console.log(id.padEnd(11), ok ? 'ok' : 'FEHLER', 'Zuwachs je Tastendruck:', res.join(', '));
  }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
