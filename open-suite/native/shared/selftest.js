// Selbsttest der nativen Hüllen (nur mit --selftest): Beispiel öffnen, speichern, Export erzeugen, Ergebnis melden.
(async () => {
  const r = { ok: false, errors: [] }; addEventListener('error', e => r.errors.push(e.message)); addEventListener('unhandledrejection', e => r.errors.push(String(e.reason)));
  const wait = ms => new Promise(f => setTimeout(f, ms));
  const send = o => { const s = JSON.stringify(o); window.chrome?.webview ? chrome.webview.postMessage('selftest:' + s) : webkit.messageHandlers.open.postMessage({ cmd: 'selftest', data: s }); };
  try {
    for (let i = 0; i < 100 && !window.__openApp; i++) await wait(100);
    const A = window.__openApp; await wait(800);
    r.origin = location.origin; r.reopened = A.state.rec?.name || null; // zweiter Start: zuletzt geöffnetes Dokument
    if (!r.reopened) { await A.newDoc(true); await wait(1500); await A.save(); }
    r.app = A.cfg.id; r.doc = A.state.rec.name; r.state = document.querySelector('#docstate').textContent;
    const ex = A.cfg.exports.find(x => !/Video|…|Optionen|Qualität/.test(x.label)); const out = await ex.run(A.cfg.get(), r.doc);
    r.export = ex.label; r.bytes = out.size ?? out.byteLength ?? out.length;
    const w = document.querySelector('.os-top').getBoundingClientRect(); r.view = [innerWidth, innerHeight, Math.round(w.width)];
    r.ok = r.bytes > 50 && !r.errors.length;
  } catch (e) { r.errors.push(String(e && e.stack || e)); }
  send(r);
})();
