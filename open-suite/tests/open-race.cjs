// Während ein Dokument lädt, darf nichts verloren gehen: Speichern, Export und zweites Öffnen warten; ungesicherte Änderungen
// am alten Dokument werden vorher gespeichert; ein defektes Dokument überschreibt nichts.
// Aufruf: python3 -m http.server 8123 (in open-suite) ; node tests/open-race.cjs [app …]
const { chromium } = require('playwright'), path = require('path'); const apps = process.argv.slice(2).length ? process.argv.slice(2) : require('../tools/apps.json').map(a => a.id);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const one = async id => {
    const p = await (await b.newContext({ viewport: { width: 1200, height: 800 } })).newPage(); const js = []; p.on('pageerror', e => { if (!/ResizeObserver/.test(e.message)) js.push(e.message); });
    await p.goto(`http://127.0.0.1:8123/apps/${id}/index.html#start`); await p.waitForFunction(() => window.__openApp && document.querySelector('.os-recent button, #w-new')); 
    const r = await p.evaluate(async () => {
      const A = __openApp, S = A.state, W = ms => new Promise(f => setTimeout(f, ms)); const get = async id => (await new Promise((ok, no) => { const q = indexedDB.open('open-suite'); q.onsuccess = () => { const db = q.result, s = db.objectStoreNames[0], g = db.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { ok(g.result); db.close(); }; g.onerror = no; }; q.onerror = no; })).find(x => x.id === id);
      const sig = x => JSON.stringify(x.data).length; const out = [];
      await A.newDoc(true); await W(400); await A.save(); const one = S.rec.id, a0 = await get(one);
      await A.newDoc(false); await W(400); await A.save(); const two = S.rec.id, b0 = await get(two);
      const load = A.cfg.load; let slow = true; A.cfg.load = async d => { if (slow) await W(500); return load.call(A.cfg, d); };
      // 1. Beim Laden speichern und exportieren
      document.querySelector('#docname').value = 'Zweites'; A.api.commit('Test');       // ungesicherte Änderung am zweiten Dokument
      const o = A.__open(structuredClone(a0)); await W(120); const s = A.save(); const s2 = W(1400).then(() => 0); await Promise.all([o, s, s2]);
      const a1 = await get(one), b1 = await get(two);
      if (S.rec.id !== one) out.push('falsches Dokument offen');
      if (Math.abs(sig(a1) - sig(a0)) > sig(a0) * .05 + 40) out.push(`Inhalt vertauscht: ${sig(a0)} → ${sig(a1)} (anderes: ${sig(b0)})`);
      if (b1.name !== 'Zweites') out.push('Änderung am alten Dokument verloren'); if (a1.name !== a0.name) out.push('Name vertauscht: ' + a1.name);
      // 2. Zwei schnell hintereinander geöffnet: das letzte gewinnt, beide bleiben heil
      const x = A.__open(structuredClone(b1)), y = A.__open(structuredClone(a1)); await Promise.all([x, y]); await A.save(); const a2 = await get(one), b2 = await get(two);
      if (S.rec.id !== one || Math.abs(sig(a2) - sig(a0)) > sig(a0) * .05 + 40 || Math.abs(sig(b2) - sig(b1)) > 60) out.push('schnelles Öffnen beschädigt Daten');
      // 3. Defektes Dokument: Meldung, kein Überschreiben
      slow = false; A.cfg.load = async () => { throw new Error('defekt'); }; await A.__open(structuredClone(b2)).catch(() => {}); await A.save(); await W(200); const b3 = await get(two);
      if (JSON.stringify(b3.data) !== JSON.stringify(b2.data)) out.push('defektes Laden überschreibt Daten'); if (S.rec) out.push('defektes Dokument gilt als offen');
      const dlg = document.querySelector('.os-dlg'); if (!dlg) out.push('keine Meldung'); dlg?.querySelector('button')?.click();
      A.cfg.load = load; await A.__open(structuredClone(a0)); if (S.rec?.id !== one) out.push('danach lässt sich nichts mehr öffnen');
      return out;
    }).catch(e => ['Abbruch: ' + e.message.slice(0, 300)]);
    r.push(...js); if (r.length) bad++; console.log(id.padEnd(11), r.length ? 'FEHLER ' + r.join(' | ') : 'ok'); await p.close();
  };
  for (let i = 0; i < apps.length; i += 4) await Promise.all(apps.slice(i, i + 4).map(one));
  await b.close(); process.exit(bad ? 1 : 0);
})();
