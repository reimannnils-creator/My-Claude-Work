// OpenNotes · Notizbuch mit Abschnitten, Seiten und Unterseiten; Markdown mit Live-Vorschau, Aufgaben, Tags, Suche; Export MD/HTML/PDF/ZIP.
import { createApp, $, $$, esc, ic, uid, zip, unzip, readText, readBuf, toast, mod, ask } from '../../shared/core.js';
import { mdToHtml, htmlToMd } from '../../shared/md.js';
import { htmlToPdf } from '../../shared/pdf.js';

let nb, api, secId, pageId, mode = 'split', query = '';
const sec = () => nb.sections.find(s => s.id === secId) || nb.sections[0];
const page = () => sec()?.pages.find(p => p.id === pageId);
const tagsOf = p => [...new Set((p.body.match(/(^|\s)#([\wäöüÄÖÜß-]{2,})/g) || []).map(t => t.trim().slice(1)))];
const COLORS = ['#f4b400', '#ea6a1c', '#0f9d58', '#2f6fec', '#6b5ce7', '#db4437'];

function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-main">
    <aside class="side left secs"><div class="sh"><h3>Abschnitte</h3><button class="tb" id="addsec" title="Abschnitt hinzufügen">${ic('plus')}</button></div><div id="seclist"></div>
      <div class="sh" style="margin-top:14px"><h3>Tags</h3></div><div id="tags"></div></aside>
    <aside class="side left pages"><div class="search"><input class="inp" id="q" placeholder="Alle Notizen durchsuchen" aria-label="Suche"></div>
      <div class="sh"><h3 id="sectitle"></h3><button class="tb" id="addpage" title="Neue Seite (Strg+N)">${ic('plus')}</button></div><div id="pagelist"></div></aside>
    <section class="notearea"><div class="os-tools"><input class="ptitle" id="ptitle" aria-label="Seitentitel">
      <button class="tb" data-ins="**|**" title="Fett">${ic('bold')}</button><button class="tb" data-ins="*|*" title="Kursiv">${ic('italic')}</button><button class="tb" data-ins="\n- [ ] |" title="Aufgabe">${ic('check')}</button><button class="tb" data-ins="\n- |" title="Liste">${ic('list')}</button><button class="tb" data-ins="\n## |" title="Überschrift">${ic('h')}</button><button class="tb" data-ins="\n| Spalte | Spalte |\n| --- | --- |\n| | |\n|" title="Tabelle">${ic('table')}</button><button class="tb" data-ins="\n\`\`\`\n|\n\`\`\`\n" title="Code">${ic('code')}</button>
      <span style="flex:1"></span><div class="seg"><button class="tb" data-m="edit">Text</button><button class="tb" data-m="split">Geteilt</button><button class="tb" data-m="read">Lesen</button></div></div>
      <div class="panes" id="panes"><textarea id="body" spellcheck="true" lang="de" aria-label="Notiz (Markdown)"></textarea><article id="view" class="md"></article></div>
      <div class="status" id="meta"></div></section></div>`;
  $('#addsec').onclick = async () => { const n = await ask('Neuer Abschnitt', 'Name', 'Abschnitt'); if (!n) return; const s = { id: uid(), name: n, color: COLORS[nb.sections.length % COLORS.length], pages: [] }; nb.sections.push(s); secId = s.id; addPage(); };
  $('#addpage').onclick = () => addPage();
  $('#q').oninput = e => { query = e.target.value.trim().toLowerCase(); renderPages(); };
  $('#ptitle').oninput = e => { page().title = e.target.value; page().updated = Date.now(); api.typing(); renderPages(); };
  $('#body').oninput = e => { page().body = e.target.value; page().updated = Date.now(); api.typing(); renderView(); renderTags(); };
  $$('[data-ins]').forEach(b => b.onclick = () => insert(b.dataset.ins));
  $$('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; layout(); });
  $('#view').addEventListener('change', e => { if (e.target.type !== 'checkbox') return; const idx = $$('#view input[type=checkbox]').indexOf(e.target); let k = -1; page().body = page().body.replace(/^(\s*[-*+]\s+)\[([ xX])\]/gm, (m, p, c) => (++k === idx ? `${p}[${e.target.checked ? 'x' : ' '}]` : m)); $('#body').value = page().body; api.commit('Aufgabe'); });
  document.addEventListener('keydown', e => { if (!document.body.dataset.doc) return; if (mod(e) && e.key.toLowerCase() === 'n' && !e.altKey) { e.preventDefault(); addPage(); } if (mod(e) && e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); addPage(true); } if (mod(e) && e.key.toLowerCase() === 'e') { e.preventDefault(); $('#q').focus(); } });
}
function insert(tpl) { const t = $('#body'); const [a, b] = tpl.split('|'); const s = t.selectionStart, e = t.selectionEnd; t.setRangeText(a + t.value.slice(s, e) + b, s, e, 'end'); t.selectionStart = t.selectionEnd = s + a.length + (e - s); t.focus(); t.dispatchEvent(new Event('input')); }
function addPage(sub) {
  const s = sec(); const cur = page(); const p = { id: uid(), title: 'Neue Seite', body: '', created: Date.now(), updated: Date.now(), level: sub && cur ? Math.min(2, (cur.level || 0) + 1) : 0 };
  const i = cur ? s.pages.indexOf(cur) : -1; s.pages.splice(sub && i >= 0 ? i + 1 : s.pages.length, 0, p); pageId = p.id; api.commit('Seite'); render(); $('#ptitle').select();
}
function layout() { $('#panes').className = 'panes ' + mode; $$('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === mode)); }
function render() { renderSecs(); renderPages(); renderPage(); renderTags(); layout(); }
function renderSecs() {
  $('#seclist').innerHTML = nb.sections.map(s => `<button class="secb${s.id === sec().id ? ' on' : ''}" data-s="${s.id}"><i style="background:${s.color}"></i>${esc(s.name)}<small>${s.pages.length}</small></button>`).join('');
  $$('.secb').forEach(b => { b.onclick = () => { secId = b.dataset.s; pageId = sec().pages[0]?.id; render(); }; b.ondblclick = async () => { const s = nb.sections.find(x => x.id === b.dataset.s); const n = await ask('Abschnitt umbenennen', 'Name (leer = löschen, wenn ohne Seiten)', s.name); if (n === null) return; if (!n && !s.pages.length && nb.sections.length > 1) nb.sections.splice(nb.sections.indexOf(s), 1); else if (n) s.name = n; api.commit('Abschnitt'); render(); }; });
}
function renderPages() {
  $('#sectitle').textContent = query ? 'Suchergebnisse' : sec().name;
  const items = query ? nb.sections.flatMap(s => s.pages.filter(p => (p.title + ' ' + p.body).toLowerCase().includes(query)).map(p => ({ p, s }))) : sec().pages.map(p => ({ p, s: sec() }));
  $('#pagelist').innerHTML = items.length ? items.map(({ p, s }) => `<button class="pg l${p.level || 0}${p.id === pageId ? ' on' : ''}" data-p="${p.id}" data-s="${s.id}"><b>${esc(p.title || 'Ohne Titel')}</b><small>${esc(snippet(p))}</small><small class="d">${new Date(p.updated).toLocaleDateString('de-DE')}${query ? ' · ' + esc(s.name) : ''}</small></button>`).join('') : `<p class="mute" style="padding:8px">${query ? 'Keine Treffer.' : 'Keine Seiten.'}</p>`;
  $$('.pg').forEach(b => { b.onclick = () => { secId = b.dataset.s; pageId = b.dataset.p; renderSecs(); renderPages(); renderPage(); }; b.oncontextmenu = async e => { e.preventDefault(); const s = nb.sections.find(x => x.id === b.dataset.s); if (s.pages.length < 2 && nb.sections.length < 2) return toast('Die letzte Seite bleibt erhalten'); const { dialog } = await import('../../shared/core.js'); if (await dialog({ title: 'Seite löschen?', body: '<p>Rückgängig ist möglich (Strg+Z).</p>', actions: [{ label: 'Abbrechen', value: false }, { label: 'Löschen', pri: true, value: true }] })) { s.pages = s.pages.filter(p => p.id !== b.dataset.p); if (pageId === b.dataset.p) pageId = sec().pages[0]?.id; api.commit('Seite löschen'); render(); } }; });
}
function snippet(p) { const t = p.body.replace(/[#*`>|_\-[\]]/g, '').replace(/\s+/g, ' ').trim(); if (!query) return t.slice(0, 70); const i = t.toLowerCase().indexOf(query); return i < 0 ? t.slice(0, 70) : '…' + t.slice(Math.max(0, i - 20), i + 50); }
function renderPage() {
  const p = page(); const has = !!p; $('#ptitle').disabled = $('#body').disabled = !has;
  $('#ptitle').value = p?.title || ''; $('#body').value = p?.body || ''; renderView();
  $('#meta').textContent = p ? `Erstellt ${new Date(p.created).toLocaleString('de-DE')} · geändert ${new Date(p.updated).toLocaleString('de-DE')} · ${p.body.split(/\s+/).filter(Boolean).length} Wörter` : '';
}
function renderView() { const p = page(); $('#view').innerHTML = p ? mdToHtml(p.body).replace(/<input type="checkbox" disabled/g, '<input type="checkbox"').replace(/(^|[\s>])#([\wäöüÄÖÜß-]{2,})/g, '$1<span class="tag">#$2</span>') : ''; }
function renderTags() { const all = {}; nb.sections.forEach(s => s.pages.forEach(p => tagsOf(p).forEach(t => all[t] = (all[t] || 0) + 1))); $('#tags').innerHTML = Object.keys(all).length ? Object.entries(all).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<button class="tagb" data-t="${esc(t)}">#${esc(t)} <small>${n}</small></button>`).join('') : '<p class="mute">#Tags im Text erscheinen hier.</p>'; $$('.tagb').forEach(b => b.onclick = () => { $('#q').value = '#' + b.dataset.t; query = ('#' + b.dataset.t).toLowerCase(); renderPages(); }); }
const fname = s => s.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || 'Seite';
function pageMd(p) { return `# ${p.title}\n\n${p.body}\n`; }
const SAMPLE = () => { const s1 = uid(), s2 = uid(); const t = Date.now();
  return { sections: [
    { id: s1, name: 'Arbeit', color: '#2f6fec', pages: [
      { id: uid(), title: 'Wochenplan', created: t, updated: t, level: 0, body: '## Diese Woche\n\n- [x] Angebot an Firma Berger senden\n- [ ] Präsentation für Donnerstag fertigstellen\n- [ ] Reisekosten abrechnen\n\n## Nächste Woche\n\n- Workshop vorbereiten #workshop\n- Quartalszahlen prüfen #zahlen' },
      { id: uid(), title: 'Workshop Ideen', created: t, updated: t, level: 1, body: 'Ablauf in drei Blöcken:\n\n1. Warm-up mit **Postkarten**\n2. Problem sammeln\n3. Lösungen bewerten\n\n> Weniger Folien, mehr Gespräch.\n\n#workshop' },
      { id: uid(), title: 'Besprechung 18.12.', created: t, updated: t, level: 0, body: '| Thema | Verantwortlich | Bis |\n| --- | --- | --- |\n| Budget | Lea | 10.01. |\n| Website | Tim | 17.01. |\n\nNächster Termin: 08.01. um 10 Uhr.' }] },
    { id: s2, name: 'Privat', color: '#0f9d58', pages: [
      { id: uid(), title: 'Rezept: Linsensuppe', created: t, updated: t, level: 0, body: '## Zutaten\n\n- 250 g rote Linsen\n- 1 Zwiebel, 2 Karotten\n- 1 l Gemüsebrühe\n- Kreuzkümmel, Zitrone\n\n## Zubereitung\n\nZwiebel und Karotten anschwitzen, Linsen und Brühe dazu, 20 Minuten köcheln, pürieren. Mit Zitrone abschmecken. #kochen' },
      { id: uid(), title: 'Bücher 2027', created: t, updated: t, level: 0, body: '- [ ] Ein Roman auf Englisch\n- [ ] Etwas über Geschichte\n- [ ] Ein Sachbuch über Gärten #lesen' }] }] }; };

createApp({
  id: 'opennotes', name: 'OpenNotes', icon: '../../shared/icons/OpenNotes.svg', accent: '#e2a300', sampleName: 'Mein Notizbuch',
  tagline: 'Gedanken, Listen und Besprechungen in Abschnitten und Seiten sammeln. Markdown, Aufgaben und Tags inklusive.',
  empty: () => { const p = { id: uid(), title: 'Erste Seite', body: '', created: Date.now(), updated: Date.now(), level: 0 }; return { sections: [{ id: uid(), name: 'Notizen', color: COLORS[0], pages: [p] }] }; },
  sample: SAMPLE, mount,
  load(d) { nb = d; if (!nb.sections.some(s => s.id === secId)) secId = nb.sections[0].id; if (!sec().pages.some(p => p.id === pageId)) pageId = sec().pages[0]?.id; render(); }, get: () => nb,
  imports: [
    { label: 'Markdown-Seite (.md, .txt)', accept: '.md,.markdown,.txt', run: async (f, current) => { const body = await readText(f); const m = /^#\s+(.+)\n+/.exec(body); const p = { id: uid(), title: m ? m[1] : f.name.replace(/\.[^.]+$/, ''), body: m ? body.slice(m[0].length) : body, created: Date.now(), updated: Date.now(), level: 0 };
      if (current) { const s = current.sections.find(x => x.id === secId) || current.sections[0]; s.pages.push(p); pageId = p.id; return { __merge: true, doc: current }; } return { sections: [{ id: uid(), name: 'Importiert', color: COLORS[0], pages: [p] }] }; } },
    { label: 'Notizbuch-Archiv (.zip)', accept: '.zip', run: async f => { const z = await unzip(await readBuf(f)); const secs = {}; for (const [name, get] of Object.entries(z)) { if (!/\.md$/i.test(name)) continue; const parts = name.split('/'); const sn = parts.length > 1 ? parts.at(-2) : 'Notizen'; const body = new TextDecoder().decode(await get()); const m = /^#\s+(.+)\n+/.exec(body);
        (secs[sn] ||= { id: uid(), name: sn, color: COLORS[Object.keys(secs).length % 6], pages: [] }).pages.push({ id: uid(), title: m ? m[1] : parts.at(-1).replace(/\.md$/i, ''), body: m ? body.slice(m[0].length) : body, created: Date.now(), updated: Date.now(), level: 0 }); }
      if (!Object.keys(secs).length) throw new Error('Keine .md-Dateien im Archiv'); return { sections: Object.values(secs) }; } },
  ],
  exports: [
    { label: 'Aktuelle Seite als Markdown (.md)', ext: 'md', mime: 'text/markdown', run: () => pageMd(page()) },
    { label: 'Aktuelle Seite als PDF (.pdf)', ext: 'pdf', mime: 'application/pdf', run: () => { const r = document.createElement('div'); r.innerHTML = mdToHtml(page().body); r.style.cssText = 'position:fixed;left:-9999px;width:700px'; document.body.appendChild(r); const b = htmlToPdf(r, page().title); r.remove(); return b; } },
    { label: 'Abschnitt als HTML (.html)', ext: 'html', mime: 'text/html', run: () => `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(sec().name)}</title><style>body{font:16px/1.6 system-ui;max-width:760px;margin:40px auto;padding:0 16px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}section{border-bottom:1px solid #ddd;padding-bottom:20px}</style></head><body><h1>${esc(sec().name)}</h1>${sec().pages.map(p => `<section><h2>${esc(p.title)}</h2>${mdToHtml(p.body)}</section>`).join('')}</body></html>` },
    { label: 'Ganzes Notizbuch als ZIP (.zip)', ext: 'zip', mime: 'application/zip', run: () => { const used = new Set(); return zip(nb.sections.flatMap(s => s.pages.map(p => { let n = `${fname(s.name)}/${fname(p.title)}.md`; let k = 2; while (used.has(n)) n = `${fname(s.name)}/${fname(p.title)} ${k++}.md`; used.add(n); return { name: n, data: pageMd(p) }; }))); } },
    { label: 'Aktuelle Seite als HTML-Fragment in Markdown zurück (.md)', ext: 'md', mime: 'text/markdown', run: () => htmlToMd($('#view').innerHTML) },
  ],
});
