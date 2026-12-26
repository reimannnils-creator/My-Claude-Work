// Selbsttest der nativen Hüllen (nur mit --selftest): Beispiel öffnen, speichern, Export erzeugen, Ergebnis melden.
(async () => {
  const r = { ok: false, errors: [] }; addEventListener('error', e => { if (!/ResizeObserver loop/.test(e.message)) r.errors.push(e.message); }); addEventListener('unhandledrejection', e => r.errors.push(String(e.reason)));
  const wait = ms => new Promise(f => setTimeout(f, ms));
  const send = o => { const s = JSON.stringify(o); window.chrome?.webview ? chrome.webview.postMessage('selftest:' + s) : webkit.messageHandlers.open.postMessage({ cmd: 'selftest', data: s }); };
  const t0 = performance.now(), step = s => { r.zeiten = { ...r.zeiten, [s]: Math.round(performance.now() - t0) }; try { window.webkit?.messageHandlers.open.postMessage({ cmd: 'selftest', step: JSON.stringify(r) }); } catch {} };
  try {
    step('seite'); for (let i = 0; i < 300 && !window.__openApp && !window.OH?.S?.info; i++) await wait(100); step('bereit');
    r.origin = location.origin;
    if (window.OH) { // OpenHarness (iOS): Schlüsselbund, natives Netz (ungültiger Schlüssel muss sauber abgelehnt werden), Verlauf
      const H = OH.S.host; r.app = 'openharness'; r.host = OH.S.info.host; const old = (await H.sessions()).length; r.reopened = old ? String(old) : null;
      await H.setKey('openai', 'sk-selbsttest-ungueltig'); step('gesetzt'); r.keychain = await H.has('openai'); step('gelesen');
      for (r.versuche = 1; ; r.versuche++) { r.net = (await H.testKey('openai')).error; step('netz' + r.versuche); if (/lehnt den Schlüssel ab/.test(r.net || '') || r.versuche === 3) break; await wait(2000); } // Netzaussetzer des Testrechners
      await H.setKey('openai', ''); r.keyGone = !(await H.has('openai'));
      r.leer = (await H.models('google')).error; await H.newSession(); r.sessions = (await H.sessions()).length; r.view = [innerWidth, innerHeight];
      r.ok = r.keychain && r.keyGone && /lehnt den Schlüssel ab/.test(r.net || '') && r.sessions === old + 1 && !r.errors.length; return send(r);
    }
    const A = window.__openApp; if (!A) throw new Error(`Seite nicht geladen: ${document.readyState}, ${document.documentElement.outerHTML.length} Zeichen`); for (let i = 0; i < 200 && (A.state.loading || document.body.dataset.doc === undefined); i++) await wait(100); await wait(800); // Laden abwarten
    r.reopened = A.state.rec?.name || null; // zweiter Start: zuletzt geöffnetes Dokument
    if (!r.reopened) { await A.newDoc(true); await wait(1500); await A.save(); }
    r.app = A.cfg.id; r.doc = A.state.rec.name; r.state = document.querySelector('#docstate').textContent;
    const ex = A.cfg.exports.find(x => !/Video|…|Optionen|Qualität/.test(x.label)); const job = ex.run(A.cfg.get(), r.doc); for (let i = 0; i < 20; i++) { await wait(100); const b = document.querySelector('.os-dlg .pri, .os-dlg .acts button:last-child'); if (b) { b.click(); break; } } const out = await job;
    r.filter = (() => { const g = document.createElement('canvas').getContext('2d'); return 'filter' in g; })();
    r.export = ex.label; r.bytes = out.size ?? out.byteLength ?? out.length;
    const w = document.querySelector('.os-top').getBoundingClientRect(); r.view = [innerWidth, innerHeight, Math.round(w.width)];
    r.ok = r.bytes > 50 && !r.errors.length;
  } catch (e) { r.errors.push(String(e) + ' ' + String(e && e.stack || '').slice(0, 300)); }
  send(r);
})();
