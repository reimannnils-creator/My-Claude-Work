// Rückgängig/Wiederholen exakt: echte Menüband-Befehle ausführen, jeden Zwischenstand merken, dann Schritt für Schritt zurück und vor.
// Aufruf: python3 -m http.server 8123 (in open-suite) ; node tests/undo.cjs [app …]
const { chromium } = require('playwright'), fs = require('fs'); const apps = process.argv.slice(2).length ? process.argv.slice(2) : require('../tools/apps.json').map(a => a.id);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const one = async id => {
    const p = await (await b.newContext({ viewport: { width: 1500, height: 900 } })).newPage(); const js = []; p.on('pageerror', e => { if (!/ResizeObserver/.test(e.message)) js.push(e.message); });
    if (process.env.ALT) await p.route('**/shared/core.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.ALT, 'utf8') }));
    await p.goto(`http://127.0.0.1:8123/apps/${id}/index.html#beispiel`); await p.waitForTimeout(1600);
    // Inhalt ohne Ansicht (Zoom, Auswahl, Zeitstempel)
    const css = h => { const d = new DOMParser().parseFromString(h, 'text/html'); d.querySelectorAll('[style]').forEach(e => { e.style.border = ''; const t = e.style.cssText; e.setAttribute('style', t); }); return d.body.innerHTML; }; // 0 und 0px sind dasselbe
    const get = () => p.evaluate(c => JSON.stringify(__openApp.cfg.get(), (k, v) => k === 'html' && typeof v === 'string' ? eval(c)(v) : ['versions', 'view', 'updated', 'active', 'tool', 'zoom', '__viewed', 'sel', 'cur', 'current'].includes(k) ? undefined : v), css.toString());
    const depth = () => p.evaluate(() => __openApp.api.hist.u.length);
    if (id === 'opensheets') await p.locator('#grid td').nth(12).click(); if (/boards|icons|slides/.test(id)) { await p.evaluate(() => document.activeElement?.blur?.()); }
    if (/boards|icons/.test(id)) await p.keyboard.press('Control+a'); if (id === 'opendocs') await p.evaluate(() => { const e = document.querySelector('[contenteditable=true]'); e.focus(); getSelection().selectAllChildren(e.querySelector('p') || e); });
    const st = [await get()], names = []; const t0 = Date.now(); const tabs = await p.$$eval('#ostabs .tab:not(.file)', e => e.map(x => x.dataset.tab));
    outer: for (const t of tabs) {
      await p.click(`#ostabs .tab[data-tab="${t}"]`); const n = await p.$$eval('.os-rib .pane:not([hidden]) .rgi button', e => e.length);
      for (let i = 0; i < n; i++) {
        if (names.length >= 6 || Date.now() - t0 > 30000) break outer;
        const btn = (await p.$$('.os-rib .pane:not([hidden]) .rgi button'))[i]; if (!btn) continue; const inf = await btn.evaluate(e => ({ l: e.dataset.rl || e.title || e.textContent, skip: e.matches('[aria-haspopup]') || /Rückgängig|Wiederholen|Präsent|Export|PNG|SVG|PDF|Drucken|Aufnahme|Abspielen|Vollbild|Suchen/i.test(e.dataset.rl || e.title || e.textContent) || e.disabled })); if (inf.skip) continue;
        const d0 = await depth(); try { await btn.click({ timeout: 800 }); } catch { continue; } await p.waitForTimeout(130);
        if (await p.$('.os-dlg')) { await p.keyboard.press('Escape'); await p.waitForTimeout(60); await p.evaluate(() => document.querySelector('.os-dlg')?.remove()); } await p.keyboard.press('Escape');
        const d1 = await depth(), s = await get(); if (d1 === d0 + 1 && s !== st.at(-1)) { st.push(s); names.push(inf.l.trim()); } else if (d1 !== d0 || s !== st.at(-1)) { if (names.length) break outer; await p.evaluate(() => __openApp.api.hist.clear()); st[0] = s; }
      }
    }
    const err = []; const step = async (fn, i, w) => { await p.evaluate(f => __openApp.api[f](), fn); await p.waitForTimeout(120); const s = await get(); if (s !== st[i]) err.push(`${w} (${names[w.startsWith('zurück') ? i : i - 1]}): Stand ${st.indexOf(s)} statt ${i}`); };
    for (let i = names.length - 1; i >= 0; i--) await step('undo', i, 'zurück ' + (names.length - i)); for (let i = 1; i <= names.length; i++) await step('redo', i, 'vor ' + i);
    err.push(...js); const ok = !err.length && names.length >= 2; if (!ok) bad++; console.log(id.padEnd(11), ok ? 'ok    ' : 'FEHLER', `${names.length} Schritte [${names.join(', ')}]`, err.slice(0, 3).join(' | ').slice(0, 400)); await p.close();
  };
  for (let i = 0; i < apps.length; i += 4) await Promise.all(apps.slice(i, i + 4).map(one));
  await b.close(); process.exit(bad ? 1 : 0);
})();
