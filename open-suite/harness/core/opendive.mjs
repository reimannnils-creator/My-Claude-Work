// OpenDive (Desktop) und Browserwerkzeuge. Läuft im Electron-Hauptprozess.
// Browser: eigenes Fenster in einer flüchtigen Partition (keine Cookies/Passwörter der Person), Steuerung über
// eine isolierte Welt (worldId 777). Elementreferenzen (e1, e2 …) bleiben am Element haften, solange es existiert.
import fs from 'node:fs/promises';
import path from 'node:path';

const WORLD = 777;

// Läuft in der isolierten Welt der Seite: baut einen kompakten Barrierefreiheitsbaum und vergibt stabile Referenzen.
const READER = String.raw`(() => {
  const S = window.__oh ||= { n: 0 };
  const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0'; };
  const ref = el => el.dataset.ohRef || (el.dataset.ohRef = 'e' + (++S.n));
  const ROLE = { A: 'link', BUTTON: 'button', SELECT: 'combobox', TEXTAREA: 'textbox', H1: 'heading', H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading', NAV: 'navigation', MAIN: 'main', HEADER: 'banner', FOOTER: 'contentinfo', ASIDE: 'complementary', FORM: 'form', TABLE: 'table', UL: 'list', OL: 'list', LI: 'listitem', IMG: 'img', DIALOG: 'dialog', SUMMARY: 'button', LABEL: 'label', ARTICLE: 'article', SECTION: 'region', FIGURE: 'figure' };
  const roleOf = el => {
    const r = el.getAttribute('role'); if (r) return r;
    if (el.tagName === 'INPUT') { const t = (el.type || 'text').toLowerCase(); return { checkbox: 'checkbox', radio: 'radio', button: 'button', submit: 'button', reset: 'button', range: 'slider', search: 'searchbox' }[t] || 'textbox'; }
    if (el.tagName === 'A' && !el.hasAttribute('href')) return null;
    if (el.tagName === 'SECTION' && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) return null;
    return ROLE[el.tagName] || (el.isContentEditable ? 'textbox' : null);
  };
  const nameOf = el => {
    const lb = el.getAttribute('aria-labelledby'); if (lb) return lb.split(/\s+/).map(id => document.getElementById(id)?.innerText || '').join(' ').trim();
    const al = el.getAttribute('aria-label'); if (al) return al.trim();
    if (el.labels?.length) return [...el.labels].map(l => l.innerText).join(' ').trim();
    if (el.tagName === 'IMG') return el.alt || '';
    if (el.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(el.type)) return el.value;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return el.placeholder || el.title || el.name || '';
    return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) || el.title || '';
  };
  const interactive = role => ['link', 'button', 'textbox', 'searchbox', 'combobox', 'checkbox', 'radio', 'slider', 'tab', 'menuitem', 'option', 'switch'].includes(role);
  return function read(mode) {
    const out = []; let count = 0;
    const walk = (el, depth) => {
      if (count > 1500 || !(el instanceof Element)) return;
      if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG'].includes(el.tagName) || el.getAttribute('aria-hidden') === 'true') return;
      if (!vis(el) && el !== document.body) return;
      const role = roleOf(el); let d = depth;
      if (role && (mode !== 'controls' || interactive(role))) {
        const name = nameOf(el); const st = [];
        if (el.disabled) st.push('deaktiviert'); if (el.checked) st.push('aktiv'); if (el.getAttribute('aria-expanded')) st.push('aufgeklappt=' + el.getAttribute('aria-expanded'));
        if (role === 'heading') st.push('Ebene ' + el.tagName[1]);
        if (['textbox', 'searchbox', 'combobox'].includes(role) && el.value) st.push('Wert: ' + String(el.value).slice(0, 60));
        if (role === 'link') st.push('→ ' + (el.getAttribute('href') || '').slice(0, 80));
        out.push('  '.repeat(mode === 'controls' ? 0 : depth) + '[' + ref(el) + '] ' + role + (name ? ' "' + name.replace(/"/g, "'") + '"' : '') + (st.length ? ' (' + st.join(', ') + ')' : ''));
        count++; d++;
        if (['button', 'link', 'heading', 'textbox', 'img', 'combobox'].includes(role) && mode !== 'controls') return;
        if (role === 'table' && mode !== 'controls') { const rows = [...el.rows].slice(0, 8).map(r => [...r.cells].map(c => c.innerText.trim().slice(0, 30)).join(' | ')); out.push(rows.map(r => '  '.repeat(depth + 1) + r).join('\n')); if (el.rows.length > 8) out.push('  '.repeat(depth + 1) + '… ' + el.rows.length + ' Zeilen'); return; }
      } else if (mode === 'a11y' && !el.children.length) {
        const t = (el.innerText || '').replace(/\s+/g, ' ').trim(); if (t && t.length > 1) { out.push('  '.repeat(depth) + 'text "' + t.slice(0, 160) + '"'); count++; }
      }
      for (const c of el.children) walk(c, d);
    };
    walk(document.body, 0);
    return out.join('\n');
  };
})()`;

const EXTRACT = String.raw`((kind) => {
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  if (kind === 'metadata') {
    const m = {}; for (const el of document.querySelectorAll('meta[name],meta[property]')) m[el.getAttribute('name') || el.getAttribute('property')] = el.content;
    let ld = []; for (const s of document.querySelectorAll('script[type="application/ld+json"]')) { try { ld.push(JSON.parse(s.textContent)); } catch {} }
    return { title: document.title, url: location.href, lang: document.documentElement.lang, canonical: document.querySelector('link[rel=canonical]')?.href || null, meta: m, jsonld: ld };
  }
  if (kind === 'tables') return [...document.querySelectorAll('table')].map((t, i) => ({ index: i, ref: t.dataset.ohRef || null, caption: clean(t.caption?.innerText) || clean(t.getAttribute('aria-label')) || null, rows: [...t.rows].map(r => [...r.cells].map(c => clean(c.innerText))) }));
  if (kind === 'links') return [...document.querySelectorAll('a[href]')].slice(0, 400).map(a => ({ text: clean(a.innerText).slice(0, 100), href: a.href }));
  if (kind === 'article') {
    const cands = [...document.querySelectorAll('article, main, [role=main], .content, #content, .post, .article')];
    let best = cands.sort((a, b) => b.innerText.length - a.innerText.length)[0];
    if (!best) { let max = 0; for (const el of document.querySelectorAll('div,section')) { const ps = el.querySelectorAll(':scope > p').length; if (ps > max) { max = ps; best = el; } } }
    best ||= document.body;
    const parts = []; for (const el of best.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre')) { const t = clean(el.innerText); if (t) parts.push(/^H/.test(el.tagName) ? '#'.repeat(+el.tagName[1]) + ' ' + t : el.tagName === 'LI' ? '- ' + t : el.tagName === 'BLOCKQUOTE' ? '> ' + t : t); }
    return { title: document.querySelector('h1')?.innerText?.trim() || document.title, byline: clean(document.querySelector('[rel=author], .author, [itemprop=author]')?.innerText) || null, published: document.querySelector('time[datetime]')?.getAttribute('datetime') || document.querySelector('meta[property="article:published_time"]')?.content || null, url: location.href, text: parts.join('\n\n').slice(0, 60000) };
  }
  if (kind === 'html') {
    const c = document.body.cloneNode(true);
    c.querySelectorAll('script,style,noscript,template,iframe,svg,canvas,link,meta').forEach(e => e.remove());
    c.querySelectorAll('*').forEach(e => { for (const a of [...e.attributes]) if (!['href', 'src', 'alt', 'title', 'colspan', 'rowspan', 'data-oh-ref', 'aria-label', 'role', 'type', 'name', 'value'].includes(a.name)) e.removeAttribute(a.name); });
    return c.innerHTML.replace(/\n\s*\n+/g, '\n').slice(0, 120000);
  }
  if (kind === 'text') return document.body.innerText.slice(0, 120000);
})`;

const csvCell = v => { const s = v == null ? '' : String(v); return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const toCSV = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

export async function createDive({ getWin, keys, core, electron, getLocal }) {
  const { BrowserWindow, session, desktopCapturer, systemPreferences } = electron;
  const tabs = []; let cur = -1; let bwin = null;
  const ses = () => session.fromPartition('oh-browser'); // nicht persistent: keine Anmeldedaten, keine Cookies der Person
  const listeners = new Set();
  let diveState = { active: false, sources: [] };
  const emit = ev => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send('dive:event', ev); };

  function ensureWin() {
    if (bwin && !bwin.isDestroyed()) return bwin;
    bwin = new BrowserWindow({ width: 1200, height: 860, title: 'OpenHarness Browser', backgroundColor: '#ffffff', show: !process.env.OH_BROWSER_HIDDEN, webPreferences: { partition: 'oh-browser', sandbox: true, contextIsolation: true, javascript: true, spellcheck: false } });
    bwin.on('closed', () => { bwin = null; tabs.length = 0; cur = -1; });
    ses().setPermissionRequestHandler((wc, p, cb) => cb(false));
    ses().on('will-download', e => e.preventDefault());
    return bwin;
  }
  function tab() { if (cur < 0 || !tabs[cur]) throw new Error('Kein Tab offen. Zuerst browser_open.'); return tabs[cur]; }
  async function showTab(i) {
    const w = ensureWin(); cur = i;
    const t = tabs[i];
    for (const x of tabs) if (x !== t) try { w.contentView.removeChildView(x.view); } catch {}
    w.contentView.addChildView(t.view);
    const [cw, ch] = w.getContentSize(); t.view.setBounds({ x: 0, y: 0, width: cw, height: ch });
    w.setTitle('OpenHarness Browser · ' + (t.view.webContents.getTitle() || t.view.webContents.getURL()));
  }
  async function newTab(url) {
    const { WebContentsView } = electron;
    const w = ensureWin();
    const view = new WebContentsView({ webPreferences: { partition: 'oh-browser', sandbox: true, contextIsolation: true } });
    view.webContents.setWindowOpenHandler(({ url }) => { newTab(url); return { action: 'deny' }; });
    w.on('resize', () => { const [cw, ch] = w.getContentSize(); view.setBounds({ x: 0, y: 0, width: cw, height: ch }); });
    tabs.push({ view, id: tabs.length + 1 });
    await showTab(tabs.length - 1);
    if (url) await nav(url);
    return tabs[cur];
  }
  async function nav(url) {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : 'https://' + url);
    if (!/^(https?|file|data):$/.test(u.protocol)) throw new Error('Nur http(s)-, file- und data-Adressen.');
    const wc = tab().view.webContents;
    await wc.loadURL(u.href).catch(e => { if (!/ERR_ABORTED/.test(e.message)) throw e; });
    await settle(wc);
    return wc;
  }
  const settle = (wc, ms = 350) => new Promise(r => { if (!wc.isLoading()) return setTimeout(r, ms); wc.once('did-stop-loading', () => setTimeout(r, ms)); });
  const iso = (code) => tab().view.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code }], true);
  const head = async () => { const wc = tab().view.webContents; return `Tab ${cur + 1}/${tabs.length} · ${wc.getTitle()} · ${wc.getURL()}`; };
  async function read(mode = 'a11y') {
    if (mode === 'text') return (await head()) + '\n\n' + await iso(`(${EXTRACT})('text')`);
    if (mode === 'html') return (await head()) + '\n\n' + await iso(`(${EXTRACT})('html')`);
    return (await head()) + '\n\n' + await iso(`${READER}(${JSON.stringify(mode)})`);
  }
  async function byRef(ref, fn) {
    const code = `(() => { const el = document.querySelector('[data-oh-ref="${String(ref).replace(/[^a-z0-9]/gi, '')}"]'); if (!el) return { err: 'Referenz ${ref} nicht gefunden. Seite neu lesen (browser_read).' }; ${fn} })()`;
    const r = await iso(code); if (r?.err) throw new Error(r.err); return r;
  }

  const S = (props, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
  const T = (name, kind, description, schema, run, preview) => ({ name, kind, description, schema, run, preview });
  const tools = [
    T('browser_open', 'net', 'Öffnet eine Adresse im OpenHarness-Browser (eigener, leerer Browser ohne Anmeldungen). new_tab für einen weiteren Tab.', S({ url: { type: 'string' }, new_tab: { type: 'boolean' } }, ['url']),
      async i => { if (i.new_tab || cur < 0) await newTab(i.url); else await nav(i.url); return { text: await read('controls') }; }),
    T('browser_read', 'read', 'Liest die aktuelle Seite strukturiert. mode: a11y (Barrierefreiheitsbaum mit Referenzen), controls (nur Bedienelemente), text (Lesetext), html (bereinigtes HTML).', S({ mode: { type: 'string', enum: ['a11y', 'controls', 'text', 'html'] } }),
      async i => read(i.mode || 'a11y')),
    T('browser_find', 'read', 'Sucht Bedienelemente nach Rolle und/oder Beschriftung und gibt ihre Referenzen zurück.', S({ text: { type: 'string' }, role: { type: 'string' } }),
      async i => { const all = (await iso(`${READER}('controls')`)).split('\n'); const q = (i.text || '').toLowerCase(); const hit = all.filter(l => (!q || l.toLowerCase().includes(q)) && (!i.role || l.includes('] ' + i.role))); return hit.join('\n') || 'Keine Treffer.'; }),
    T('browser_click', 'exec', 'Klickt ein Element per Referenz (z. B. e12). Kann Aktionen auf der Seite auslösen.', S({ ref: { type: 'string' } }, ['ref']),
      async i => { const wc = tab().view.webContents; const before = wc.getURL(); await byRef(i.ref, `el.scrollIntoView({block:'center'}); el.focus?.(); el.click(); return { ok: true };`); await settle(wc, 500); return `Geklickt: ${i.ref}${wc.getURL() !== before ? ' → navigiert zu ' + wc.getURL() : ''}\n\n` + await read('controls'); },
      async i => ({ html: `<p style="margin:0">Klick auf Element <code>${i.ref}</code> in ${tab().view.webContents.getURL()}</p>` })),
    T('browser_type', 'exec', 'Gibt Text in ein Eingabefeld (Referenz) ein; submit=true drückt danach Enter.', S({ ref: { type: 'string' }, text: { type: 'string' }, submit: { type: 'boolean' } }, ['ref', 'text']),
      async i => { const wc = tab().view.webContents; await byRef(i.ref, `el.focus(); el.value = ${JSON.stringify(i.text)}; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); ${i.submit ? `(el.form ? (el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit()) : el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));` : ''} return { ok: true };`); await settle(wc, 500); return `Eingegeben in ${i.ref}.`; }),
    T('browser_select', 'exec', 'Wählt eine Option in einem Auswahlfeld.', S({ ref: { type: 'string' }, value: { type: 'string' } }, ['ref', 'value']),
      async i => { await byRef(i.ref, `const o=[...el.options].find(o=>o.value===${JSON.stringify(i.value)}||o.text.trim()===${JSON.stringify(i.value)}); if(!o) return {err:'Option nicht gefunden'}; el.value=o.value; el.dispatchEvent(new Event('change',{bubbles:true})); return {ok:true};`); return 'Ausgewählt.'; }),
    T('browser_scroll', 'read', 'Scrollt die Seite (dy in Pixeln) oder zu einem Element.', S({ dy: { type: 'integer' }, ref: { type: 'string' } }),
      async i => { if (i.ref) await byRef(i.ref, `el.scrollIntoView({block:'center'}); return {ok:true};`); else await iso(`scrollBy(0, ${+i.dy || 600})`); return 'Gescrollt.'; }),
    T('browser_back', 'read', 'Geht im aktuellen Tab zurück.', S({}), async () => { const wc = tab().view.webContents; if (wc.navigationHistory.canGoBack()) { wc.navigationHistory.goBack(); await settle(wc); } return head(); }),
    T('browser_tabs', 'read', 'Listet Tabs, wechselt (switch=Nummer) oder schließt (close=Nummer).', S({ switch: { type: 'integer' }, close: { type: 'integer' } }),
      async i => { if (i.close) { const t = tabs.splice(i.close - 1, 1)[0]; if (t) { try { bwin.contentView.removeChildView(t.view); t.view.webContents.close(); } catch {} } cur = Math.min(cur, tabs.length - 1); if (cur >= 0) await showTab(cur); } if (i.switch) await showTab(i.switch - 1); return tabs.map((t, k) => `${k === cur ? '▶' : ' '} ${k + 1}: ${t.view.webContents.getTitle()} · ${t.view.webContents.getURL()}`).join('\n') || 'Keine Tabs.'; }),
    T('browser_extract', 'read', 'Analysiert die aktuelle Seite: article (Haupttext), metadata (Titel, Meta, JSON-LD), tables (alle Tabellen als Zeilen), links.', S({ kind: { type: 'string', enum: ['article', 'metadata', 'tables', 'links'] } }, ['kind']),
      async i => { const r = await iso(`(${EXTRACT})(${JSON.stringify(i.kind)})`); return { text: JSON.stringify(r, null, 1).slice(0, 60000), data: r }; }),
    T('browser_compare', 'read', 'Vergleicht mehrere Tabs: liest je Tab Titel, Adresse und Metadaten oder eine Tabelle und liefert eine Vergleichstabelle mit Quellen.', S({ tabs: { type: 'array', items: { type: 'integer' } }, fields: { type: 'array', items: { type: 'string' } } }),
      async i => { const ids = i.tabs?.length ? i.tabs : tabs.map((_, k) => k + 1); const keep = cur; const rows = [['Tab', 'Titel', 'Quelle', ...(i.fields || ['description'])]];
        for (const n of ids) { await showTab(n - 1); const m = await iso(`(${EXTRACT})('metadata')`); rows.push([n, m.title, m.url, ...(i.fields || ['description']).map(f => m.meta[f] ?? m.meta['og:' + f] ?? '')]); }
        if (keep >= 0) await showTab(keep); return { text: rows.map(r => r.join(' | ')).join('\n'), data: rows }; }),
    T('browser_script', 'exec', 'Führt ein geprüftes JavaScript in der aktuellen Seite aus (isolierte Welt, ohne Zugriff auf Anmeldedaten; Ergebnis per return). Der Code wird der Person vor der Ausführung gezeigt.', S({ code: { type: 'string' }, purpose: { type: 'string' } }, ['code', 'purpose']),
      async i => { const r = await iso(`(() => { ${i.code}\n })()`); const text = typeof r === 'string' ? r : JSON.stringify(r, null, 1); return { text: (text ?? 'undefined').slice(0, 60000), data: r }; },
      async i => ({ html: `<p style="margin:0 0 6px">${i.purpose ? escH(i.purpose) : 'Skript'} · läuft isoliert in ${escH(tab().view.webContents.getURL())}, ohne Cookies oder Passwörter</p><div class="code"><div class="ch"><span class="lang">javascript</span></div><pre><code>${escH(i.code)}</code></pre></div>` })),
    T('browser_export', 'write', 'Speichert Daten als CSV oder JSON im Projektordner, mit Quellenangabe (Adresse und Zeitpunkt).', S({ path: { type: 'string' }, format: { type: 'string', enum: ['csv', 'json'] }, rows: { type: 'array', items: { type: 'array', items: {} } }, data: {}, source: { type: 'string' } }, ['path', 'format']),
      async (i, ctx) => {
        if (!ctx.root) throw new Error('Kein Projektordner freigegeben.');
        const { inside } = await import('./tools.mjs');
        const f = inside(ctx.root, i.path); const src = i.source || (cur >= 0 ? tab().view.webContents.getURL() : '');
        const stamp = new Date().toISOString();
        let body;
        if (i.format === 'csv') { const rows = i.rows || (Array.isArray(i.data) ? i.data : null); if (!rows) throw new Error('Für CSV werden rows (Zeilen) gebraucht.'); body = toCSV(rows) + `\r\n# Quelle: ${src}\r\n# Abgerufen: ${stamp}\r\n`; }
        else body = JSON.stringify({ source: src, retrieved: stamp, data: i.data ?? i.rows }, null, 2);
        let before = null; try { before = await fs.readFile(f, 'utf8'); } catch {}
        ctx.session?.checkpoints?.push({ path: i.path, before, msg: null, ts: Date.now() });
        await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, body);
        return { text: `Gespeichert: ${i.path} (${body.length} Zeichen, Quelle ${src})`, data: { path: i.path, bytes: body.length } };
      }),
    T('browser_screenshot', 'read', 'Bildschirmfoto der aktuellen Seite. Nur verwenden, wenn die strukturierte Lesart nicht reicht (z. B. Diagramme, Bilder).', S({ reason: { type: 'string' } }, ['reason']),
      async () => { const img = await tab().view.webContents.capturePage(); const jpg = img.resize({ width: Math.min(1280, img.getSize().width) }).toJPEG(80); return { text: 'Bildschirmfoto (JPEG) angehängt.', images: [{ mime: 'image/jpeg', data: jpg.toString('base64') }] }; }),
  ];
  for (const t of tools) t.available = () => true;

  // ---------- OpenDive: Quellen, Freigaben, Sprache ----------
  let pendingSource = null, pendingAudio = false;
  const ds = electron.session.defaultSession;
  ds.setDisplayMediaRequestHandler((req, cb) => {
    if (!pendingSource) { cb({}); return; }
    const s = pendingSource; pendingSource = null;
    cb({ video: s, ...(pendingAudio ? { audio: process.platform === 'linux' ? undefined : 'loopback' } : {}) });
  }, { useSystemPicker: false });

  const api = {
    async sources(e) {
      const get = types => desktopCapturer.getSources({ types, thumbnailSize: { width: 320, height: 200 }, fetchWindowIcons: false }).catch(() => []);
      let ss = [...await get(['window']), ...await get(['screen'])];
      for (let i = 0; !ss.length && i < 3; i++) { await new Promise(r => setTimeout(r, 400)); ss = [...await get(['window']), ...await get(['screen'])]; }
      const self = getWin()?.getMediaSourceId?.();
      return ss.filter(s => s.id !== self).map(s => ({ id: s.id, name: s.name, thumb: s.thumbnail.toDataURL() }));
    },
    async arm(e, id, audio) { // nächste getDisplayMedia-Anfrage erhält genau diese Quelle
      let ss = [...await desktopCapturer.getSources({ types: ['window'] }).catch(() => []), ...await desktopCapturer.getSources({ types: ['screen'] }).catch(() => [])];
      pendingSource = ss.find(s => s.id === id) || null; pendingAudio = !!audio;
      if (!pendingSource) throw new Error('Quelle nicht mehr verfügbar.');
      return { ok: true, audioSupported: process.platform !== 'linux' };
    },
    async micAccess() { if (process.platform === 'darwin') return systemPreferences.askForMediaAccess('microphone'); return true; },
    async state(e, s) { diveState = s; emit({ t: 'state', ...s }); return true; },
    async stt(e, pcmBuf, rate) { // Spracherkennung: lokal (whisper.cpp) bevorzugt, sonst ElevenLabs Scribe
      const L = getLocal?.();
      const pcm = new Float32Array(pcmBuf.buffer ? pcmBuf.buffer.slice(pcmBuf.byteOffset, pcmBuf.byteOffset + pcmBuf.byteLength) : pcmBuf);
      const st = L?.state?.() || { models: {} };
      const wid = ['openai/whisper-large-v3-turbo', 'openai/whisper-small', 'openai/whisper-base'].find(k => st.models[k]);
      if (wid) {
        const { resample, whisperRun } = await import('./local.mjs');
        const t0 = Date.now(); const r = await whisperRun(path.join(L.dir, 'models', wid.replace(/[^a-zA-Z0-9._-]+/g, '_'), st.models[wid].files[0].path), resample(pcm, rate, 16000), 'de');
        const segs = r.transcription || r; const text = (Array.isArray(segs) ? segs.map(s => Array.isArray(s) ? s[s.length - 1] : (s.text ?? s)).join(' ') : String(segs)).replace(/\s+/g, ' ').trim();
        return { text, engine: 'whisper.cpp · ' + wid, ms: Date.now() - t0 };
      }
      const k = await keys.get('elevenlabs');
      if (!k) throw new Error('Keine Spracherkennung: lokales Whisper-Modell laden oder ElevenLabs-Schlüssel hinterlegen.');
      const { wavPCM16 } = await import('./local.mjs');
      const r = await core.providers.stt({ key: k, audio: wavPCM16(pcm, rate), mime: 'audio/wav' });
      return { text: r.text, engine: 'ElevenLabs Scribe' };
    },
    async tts(e, text) { // Sprachausgabe: lokal (Piper) bevorzugt, sonst ElevenLabs
      const L = getLocal?.(); const st = L?.state?.() || { models: {} };
      const pid = Object.keys(st.models).find(k => k.startsWith('rhasspy/piper-voices'));
      if (pid) { const r = await L.api.speak(pid, text); return { mime: 'audio/wav', data: r.wav, engine: 'Piper (lokal)' }; }
      const k = await keys.get('elevenlabs'); if (!k) throw new Error('Keine Sprachausgabe: Piper-Stimme laden oder ElevenLabs-Schlüssel hinterlegen.');
      const v = (await core.providers.voices({ key: k }))[0]; const a = await core.providers.tts({ key: k, text, voice: v.id });
      return { mime: 'audio/mpeg', data: a, engine: 'ElevenLabs' };
    },
    async browserOpen(e, url) { await newTab(url); return head(); },
  };
  return { tools, api, stopAll: () => { emit({ t: 'stop-all' }); }, state: () => diveState };
}
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
