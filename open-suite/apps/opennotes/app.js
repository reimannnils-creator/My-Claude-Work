// OpenNotes · Notizbuch mit Abschnitten, Seiten und Unterseiten; Markdown mit Live-Vorschau, Aufgaben, Tags, Suche; Export MD/HTML/PDF/ZIP.
import { createApp, B, M, S, NUM, CL, T, dialog, $, $$, esc, ic, uid, zip, unzip, readText, readBuf, toast, mod, ask } from '../../shared/core.js';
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
      <button class="tb" data-ins="[[|]]" title="Link auf eine Seite ([[Titel]])">${ic('link')}</button><button class="tb" id="tpl" title="Vorlage einfügen">Vorlage</button><button class="tb" id="ver" title="Versionen dieser Seite">Versionen</button><span style="flex:1"></span><div class="seg"><button class="tb" data-m="edit">Text</button><button class="tb" data-m="split">Geteilt</button><button class="tb" data-m="read">Lesen</button></div></div>
      <div class="panes" id="panes"><textarea id="body" spellcheck="true" lang="de" aria-label="Notiz (Markdown)"></textarea><article id="view" class="md"></article></div>
      <div class="backlinks" id="bl"></div><div class="status" id="meta"></div></section></div>`;
  $('#addsec').onclick = async () => { const n = await ask('Neuer Abschnitt', 'Name', 'Abschnitt'); if (!n) return; const s = { id: uid(), name: n, color: COLORS[nb.sections.length % COLORS.length], pages: [] }; nb.sections.push(s); secId = s.id; addPage(); };
  $('#addpage').onclick = () => addPage();
  $('#q').oninput = e => { query = e.target.value.trim().toLowerCase(); renderPages(); };
  $('#ptitle').oninput = e => { page().title = e.target.value; page().updated = Date.now(); api.typing(); renderPages(); };
  $('#body').oninput = e => { page().body = e.target.value; page().updated = Date.now(); snapshotVersion(); api.typing(); renderView(); renderTags(); };
  $$('[data-ins]').forEach(b => b.onclick = () => insert(b.dataset.ins));
  $$('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; layout(); });
  $('#tpl').onclick = templates; $('#ver').onclick = versions;
  $('#body').addEventListener('paste', async e => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (!f) return; e.preventDefault(); const { readURL } = await import('../../shared/core.js'); const url = await shrink(await readURL(f)); insert(`\n![${f.name || 'Bild'}](${url})\n|`); });
  $('#view').addEventListener('click', e => { const a = e.target.closest('a[data-wiki]'); if (!a) return; e.preventDefault(); openWiki(a.dataset.wiki); });
  $('#view').addEventListener('change', e => { if (e.target.type !== 'checkbox') return; const idx = $$('#view input[type=checkbox]').indexOf(e.target); let k = -1; page().body = page().body.replace(/^(\s*[-*+]\s+)\[([ xX])\]/gm, (m, p, c) => (++k === idx ? `${p}[${e.target.checked ? 'x' : ' '}]` : m)); $('#body').value = page().body; api.commit('Aufgabe'); });
  document.addEventListener('keydown', e => { if (!document.body.dataset.doc) return; if (mod(e) && e.key.toLowerCase() === 'n' && !e.altKey) { e.preventDefault(); addPage(); } if (mod(e) && e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); addPage(true); } if (mod(e) && e.key.toLowerCase() === 'e') { e.preventDefault(); $('#q').focus(); } }, { signal: api.signal });
}
function insert(tpl) { const t = $('#body'); const [a, b] = tpl.split('|'); const s = t.selectionStart, e = t.selectionEnd; t.setRangeText(a + t.value.slice(s, e) + b, s, e, 'end'); t.selectionStart = t.selectionEnd = s + a.length + (e - s); t.focus(); t.dispatchEvent(new Event('input')); api.commit('Einfügen'); }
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
  backlinks();
  $('#meta').textContent = p ? `Erstellt ${new Date(p.created).toLocaleString('de-DE')} · geändert ${new Date(p.updated).toLocaleString('de-DE')} · ${p.body.split(/\s+/).filter(Boolean).length} Wörter` : '';
}
function renderView() { const p = page(); $('#view').innerHTML = p ? mdToHtml(p.body.replace(/\[\[([^\]]+)\]\]/g, (m, t) => `[${t}](#wiki:${encodeURIComponent(t)})`)).replace(/<a href="#wiki:([^"]+)"[^>]*>/g, (m, t) => `<a href="#" data-wiki="${esc(decodeURIComponent(t))}" class="wiki${findPage(decodeURIComponent(t)) ? '' : ' missing'}">`).replace(/<input type="checkbox" disabled/g, '<input type="checkbox"').replace(/(^|[\s>])#([\wäöüÄÖÜß-]{2,})/g, '$1<span class="tag">#$2</span>') : ''; }
function findPage(title) { for (const s of nb.sections) for (const p of s.pages) if (p.title.toLowerCase() === title.toLowerCase()) return { s, p }; return null; }
function openWiki(title) { let f = findPage(title); if (!f) { const p = { id: uid(), title, body: '', created: Date.now(), updated: Date.now(), level: 0 }; sec().pages.push(p); api.commit('Seite aus Link'); f = { s: sec(), p }; toast(`Neue Seite „${title}“`); } secId = f.s.id; pageId = f.p.id; render(); }
function backlinks() { const p = page(); const el = $('#bl'); if (!p || !el) return; const hits = nb.sections.flatMap(s => s.pages.filter(x => x !== p && x.body.toLowerCase().includes(`[[${p.title.toLowerCase()}]]`)).map(x => ({ s, x }))); el.innerHTML = hits.length ? `<b>Verweise auf diese Seite:</b> ${hits.map(({ s, x }) => `<a href="#" data-go="${x.id}" data-s="${s.id}">${esc(x.title)}</a>`).join(' · ')}` : ''; $$('[data-go]', el).forEach(a => a.onclick = e => { e.preventDefault(); secId = a.dataset.s; pageId = a.dataset.go; render(); }); }
const TEMPLATES = { 'Besprechung': d => `**Datum:** ${d}\n**Teilnehmende:** \n\n## Tagesordnung\n\n1. \n\n## Notizen\n\n## Beschlüsse\n\n## Aufgaben\n\n- [ ] Wer · Was · Bis wann\n`, 'Aufgabenliste': () => `## Heute\n\n- [ ] \n\n## Diese Woche\n\n- [ ] \n\n## Später\n\n- [ ] \n`, 'Tagebuch': d => `## ${d}\n\n**Wie geht es mir?** \n\n**Was war gut?** \n\n**Was nehme ich mit?** \n`, 'Projekt': () => `## Ziel\n\n## Beteiligte\n\n| Rolle | Person |\n| --- | --- |\n| Leitung | |\n\n## Meilensteine\n\n- [ ] \n\n## Risiken\n\n## Links\n\n[[Besprechungen]]\n`, 'Lesenotiz': () => `**Titel:** \n**Autor:** \n\n## Kernaussagen\n\n- \n\n## Zitate\n\n> \n\n## Eigene Gedanken\n` };
async function templates() { const { dialog } = await import('../../shared/core.js'); await dialog({ title: 'Vorlage einfügen', body: `<div class="os-list">${Object.keys(TEMPLATES).map(k => `<button data-tplv="${k}"><span>${k}</span></button>`).join('')}</div>`, actions: [{ label: 'Abbrechen', value: null }] }); }
document.addEventListener('click', e => { const b = e.target.closest?.('[data-tplv]'); if (!b) return; $('.os-dlg')?.remove(); const t = TEMPLATES[b.dataset.tplv](new Date().toLocaleDateString('de-DE')); const p = page(); if (!p) return; if (!p.body.trim() && p.title === 'Neue Seite') p.title = b.dataset.tplv + ' ' + new Date().toLocaleDateString('de-DE'); p.body = (p.body ? p.body + '\n\n' : '') + t; p.updated = Date.now(); api.commit('Vorlage'); render(); });
function snapshotVersion() { const p = page(); if (!p) return; p.versions ||= []; const last = p.versions.at(-1); if (last && last.body === p.body) return; if (last && Date.now() - last.t < 5 * 60000) { last.body = p.body; last.t = Date.now(); return; } p.versions.push({ t: Date.now(), body: p.body }); if (p.versions.length > 30) p.versions.shift(); }
async function versions() { const p = page(); if (!p) return; snapshotVersion(); const { dialog } = await import('../../shared/core.js'); const vs = [...(p.versions || [])].reverse(); await dialog({ title: `Versionen · ${p.title}`, body: vs.length ? `<div class="os-list">${vs.map((x, i) => `<button data-vi="${vs.length - 1 - i}"><span>${new Date(x.t).toLocaleString('de-DE')}</span><small class="mute">${x.body.split(/\s+/).filter(Boolean).length} Wörter</small></button>`).join('')}</div><p class="mute">Klick stellt die Version wieder her (rückgängig möglich).</p>` : '<p>Noch keine früheren Versionen.</p>', actions: [{ label: 'Schließen', value: null }] }); }
document.addEventListener('click', e => { const b = e.target.closest?.('[data-vi]'); if (!b) return; const p = page(); const v = p.versions[+b.dataset.vi]; $('.os-dlg')?.remove(); p.body = v.body; p.updated = Date.now(); api.commit('Version wiederherstellen'); render(); toast('Version wiederhergestellt'); });
function shrink(url) { return new Promise(res => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1400 / Math.max(im.width, im.height)); if (k === 1 && url.length < 400000) return res(url); const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .85)); }; im.src = url; }); }
function renderTags() { const all = {}; nb.sections.forEach(s => s.pages.forEach(p => tagsOf(p).forEach(t => all[t] = (all[t] || 0) + 1))); $('#tags').innerHTML = Object.keys(all).length ? Object.entries(all).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<button class="tagb" data-t="${esc(t)}">#${esc(t)} <small>${n}</small></button>`).join('') : '<p class="mute">#Tags im Text erscheinen hier.</p>'; $$('.tagb').forEach(b => b.onclick = () => { $('#q').value = '#' + b.dataset.t; query = ('#' + b.dataset.t).toLowerCase(); renderPages(); }); }
const fname = s => s.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || 'Seite';
function pageMd(p) { return `# ${p.title}\n\n${p.body}\n`; }
const SAMPLE = () => { const s1 = uid(), s2 = uid(); const t = Date.now();
  return { sections: [
    { id: s1, name: 'Arbeit', color: '#2f6fec', pages: [
      { id: uid(), title: 'Wochenplan', created: t, updated: t, level: 0, body: '## Diese Woche\n\n- [x] Angebot an Firma Berger senden\n- [ ] Präsentation für Donnerstag fertigstellen\n- [ ] Reisekosten abrechnen\n\n## Nächste Woche\n\n- Workshop vorbereiten #workshop\n- Quartalszahlen prüfen #zahlen' },
      { id: uid(), title: 'Workshop Ideen', created: t, updated: t, level: 1, body: 'Ablauf in drei Blöcken (siehe [[Wochenplan]]):\n\n1. Warm-up mit **Postkarten**\n2. Problem sammeln\n3. Lösungen bewerten\n\n> Weniger Folien, mehr Gespräch.\n\n#workshop' },
      { id: uid(), title: 'Besprechung 18.12.', created: t, updated: t, level: 0, body: '| Thema | Verantwortlich | Bis |\n| --- | --- | --- |\n| Budget | Lea | 10.01. |\n| Website | Tim | 17.01. |\n\nNächster Termin: 08.01. um 10 Uhr.' }] },
    { id: s2, name: 'Privat', color: '#0f9d58', pages: [
      { id: uid(), title: 'Rezept: Linsensuppe', created: t, updated: t, level: 0, body: '## Zutaten\n\n- 250 g rote Linsen\n- 1 Zwiebel, 2 Karotten\n- 1 l Gemüsebrühe\n- Kreuzkümmel, Zitrone\n\n## Zubereitung\n\nZwiebel und Karotten anschwitzen, Linsen und Brühe dazu, 20 Minuten köcheln, pürieren. Mit Zitrone abschmecken. #kochen' },
      { id: uid(), title: 'Bücher 2027', created: t, updated: t, level: 0, body: '- [ ] Ein Roman auf Englisch\n- [ ] Etwas über Geschichte\n- [ ] Ein Sachbuch über Gärten #lesen' }] }] }; };

// ---------- Menüband ----------
function lines(fn, label) { const t = $('#body'); if (t.disabled) return toast('Keine Seite geöffnet'); let s = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1; let e = t.value.indexOf('\n', t.selectionEnd); if (e < 0) e = t.value.length; const seg = t.value.slice(s, e).split('\n').map(fn).join('\n'); t.setRangeText(seg, s, e, 'select'); t.focus(); t.dispatchEvent(new Event('input')); api.commit(label || 'Absatz'); }
const heading = n => lines(l => '#'.repeat(n) + ' ' + l.replace(/^#{1,6}\s+/, ''));
const clearHeading = () => lines(l => l.replace(/^#{1,6}\s+/, ''));
const prefix = p => lines(l => l.startsWith(p) ? l.slice(p.length) : p + l.replace(/^(\s*[-*+] \[[ x]\] |\s*[-*+] |\s*\d+\. |> )/, ''));
const numbering = () => { let n = 0; lines(l => l.trim() ? `${++n}. ${l.replace(/^\d+\.\s+/, '')}` : l); };
const indent = d => lines(l => d > 0 ? '  ' + l : l.replace(/^ {1,2}/, ''));
function toggleTask() { lines(l => /^(\s*[-*+] )\[ \]/.test(l) ? l.replace('[ ]', '[x]') : /^(\s*[-*+] )\[x\]/i.test(l) ? l.replace(/\[x\]/i, '[ ]') : l); }
function mdTable(r, c) { const h = '| ' + Array.from({ length: c }, (_, i) => 'Spalte ' + (i + 1)).join(' | ') + ' |'; const sep = '| ' + Array(c).fill('---').join(' | ') + ' |'; const row = '| ' + Array(c).fill(' ').join(' | ') + ' |'; insert(`\n${h}\n${sep}\n${Array(r).fill(row).join('\n')}\n|`); }
async function tableDlg() { const v = await dialog({ title: 'Tabelle einfügen', body: '<div class="field"><label>Zeilen</label><input class="inp" id="tr" type="number" value="3" min="1" max="30"></div><div class="field"><label>Spalten</label><input class="inp" id="tc" type="number" value="3" min="1" max="10"></div>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Einfügen', pri: true, value: d => [+$('#tr', d).value || 3, +$('#tc', d).value || 3] }] }); if (v) mdTable(...v); }
async function imageDlg() { const { pickFile, readURL } = await import('../../shared/core.js'); const f = await pickFile('image/*'); if (!f) return; const url = await shrink(await readURL(f)); insert(`\n![${f.name}](${url})\n|`); }
async function linkDlg2() { const u = await ask('Link', 'Adresse (https://…)', 'https://'); if (u) insert(`[|](${u})`); }
async function codeDlg() { const l = await ask('Codeblock', 'Sprache (z. B. js, py, sql; leer = keine)', ''); if (l == null) return; insert(`\n\`\`\`${l}\n|\n\`\`\`\n`); }
const stamp = k => insert({ date: new Date().toLocaleDateString('de-DE'), time: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }), dt: new Date().toLocaleString('de-DE') }[k] + '|');
function insertToc() { const p = page(); if (!p) return; const h = [...p.body.matchAll(/^(#{1,3})\s+(.+)$/gm)]; if (!h.length) return toast('Keine Überschriften'); insert('\n**Inhalt**\n\n' + h.map(m => `${'  '.repeat(m[1].length - 1)}- ${m[2]}`).join('\n') + '\n|'); }
const callout = (t) => insert(`\n> **${t}:** |\n`);
function footnote() { const p = page(); if (!p) return; const n = (p.body.match(/\[\^\d+\]:/g) || []).length + 1; insert(`[^${n}]|`); p.body += `\n\n[^${n}]: Fußnote`; $('#body').value = p.body; api.typing(); renderView(); }
function dupPage() { const p = page(); if (!p) return; const c = { ...JSON.parse(JSON.stringify(p)), id: uid(), title: p.title + ' (Kopie)', created: Date.now(), updated: Date.now() }; const s = sec(); s.pages.splice(s.pages.indexOf(p) + 1, 0, c); pageId = c.id; api.commit('Seite duplizieren'); render(); }
function delPage() { const s = sec(), p = page(); if (!p) return; if (s.pages.length < 2 && nb.sections.length < 2) return toast('Die letzte Seite bleibt'); s.pages.splice(s.pages.indexOf(p), 1); if (!s.pages.length) { nb.sections.splice(nb.sections.indexOf(s), 1); secId = nb.sections[0].id; } pageId = sec().pages[0]?.id; api.commit('Seite löschen'); render(); }
function movePage(d) { const s = sec(), p = page(); const i = s.pages.indexOf(p), j = i + d; if (!p || j < 0 || j >= s.pages.length) return; s.pages.splice(i, 1); s.pages.splice(j, 0, p); api.commit('Seite verschieben'); render(); }
function levelPage(d) { const p = page(); if (!p) return; p.level = Math.max(0, Math.min(2, (p.level || 0) + d)); api.commit('Seitenebene'); renderPages(); }
async function moveToSection() { const p = page(); if (!p) return; const names = nb.sections.map((s, i) => `${i + 1} = ${s.name}`).join(', '); const v = await ask('In Abschnitt verschieben', names, '1'); const i = (+v || 0) - 1; const t = nb.sections[i]; if (!t || t === sec()) return; sec().pages.splice(sec().pages.indexOf(p), 1); t.pages.push(p); if (!sec().pages.length && nb.sections.length > 1) { nb.sections.splice(nb.sections.indexOf(sec()), 1); } secId = t.id; api.commit('Seite verschoben'); render(); }
async function renameSection() { const s = sec(); const n = await ask('Abschnitt umbenennen', 'Name', s.name); if (n) { s.name = n; api.commit('Abschnitt'); render(); } }
function colorSection() { const s = sec(); s.color = COLORS[(COLORS.indexOf(s.color) + 1) % COLORS.length]; api.commit('Abschnittsfarbe'); render(); }
function delSection() { if (nb.sections.length < 2) return toast('Der letzte Abschnitt bleibt'); const s = sec(); nb.sections.splice(nb.sections.indexOf(s), 1); secId = nb.sections[0].id; pageId = sec().pages[0]?.id; api.commit('Abschnitt löschen'); render(); }
async function findInNotebook() { const q = await ask('Suchen', 'Text im ganzen Notizbuch', ''); if (!q) return; $('#q').value = q; $('#q').dispatchEvent(new Event('input')); }
async function replaceDlg(all) { const v = await dialog({ title: 'Ersetzen', body: '<div class="field"><label>Suchen</label><input class="inp" id="a1"></div><div class="field"><label>Ersetzen durch</label><input class="inp" id="a2"></div>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Ersetzen', pri: true, value: d => [$('#a1', d).value, $('#a2', d).value] }] }); if (!v || !v[0]) return; let n = 0; const pages = all ? nb.sections.flatMap(s => s.pages) : [page()]; pages.forEach(p => { if (!p) return; const k = p.body.split(v[0]).length - 1; if (k) { n += k; p.body = p.body.split(v[0]).join(v[1]); p.updated = Date.now(); } }); api.commit('Ersetzen'); render(); toast(`${n} Ersetzung(en)`); }
function stats() { const p = page(); if (!p) return; const w = p.body.split(/\s+/).filter(Boolean).length; dialog({ title: 'Statistik', body: `<table style="width:100%">${[['Wörter', w], ['Zeichen', p.body.length], ['Zeilen', p.body.split('\n').length], ['Lesezeit', Math.max(1, Math.round(w / 200)) + ' Min.'], ['Aufgaben offen', (p.body.match(/- \[ \]/g) || []).length], ['Aufgaben erledigt', (p.body.match(/- \[x\]/gi) || []).length]].map(([a, b]) => `<tr><td style="padding:4px 0">${a}</td><td style="text-align:right">${b}</td></tr>`).join('')}</table>` }); }
function taskOverview() { const rows = nb.sections.flatMap(s => s.pages.flatMap(p => [...p.body.matchAll(/^\s*[-*+] \[ \] (.+)$/gm)].map(m => `<p><b>${esc(s.name)} › ${esc(p.title)}</b><br>${esc(m[1])}</p>`))); dialog({ title: 'Offene Aufgaben', body: rows.join('') || '<p class="mute">Keine offenen Aufgaben</p>' }); }
function tagOverview() { const all = {}; nb.sections.forEach(s => s.pages.forEach(p => tagsOf(p).forEach(t => (all[t] ||= []).push(p.title)))); dialog({ title: 'Tags', body: Object.entries(all).map(([t, ps]) => `<p><b>#${esc(t)}</b> (${ps.length}): ${ps.map(esc).join(', ')}</p>`).join('') || '<p class="mute">Keine Tags (mit #Name schreiben)</p>' }); }
function sortPages(by) { const s = sec(); s.pages.sort((a, b) => by === 'title' ? a.title.localeCompare(b.title, 'de') : by === 'new' ? b.updated - a.updated : a.created - b.created); api.commit('Seiten sortieren'); render(); }
let zoomN = 1;
function setZoomN(z) { zoomN = z; $('#body').style.fontSize = 13 * z + 'px'; $('#view').style.fontSize = 15 * z + 'px'; }
const notesRibbon = (api2, G, pick) => {
  const pt = pick('#ptitle');
  return [
  { id: 'Start', groups: [
    { label: 'Seitentitel', items: [...pt] },
    { label: 'Schrift', rows: 2, items: [B('bold', '', () => insert('**|**'), { s: 1, title: 'Fett' }), B('italic', '', () => insert('*|*'), { s: 1, title: 'Kursiv' }), B('strike', '', () => insert('~~|~~'), { s: 1, title: 'Durchgestrichen' }), B('marker', '', () => insert('==|=='), { s: 1, title: 'Hervorheben' }), B('code', '', () => insert('`|`'), { s: 1, title: 'Code im Text' }), B('eraser', '', () => { const t = $('#body'); const alt = t.value.slice(t.selectionStart, t.selectionEnd), s = alt.replace(/(\*\*|__|\*|~~|==|`)/g, ''); if (s === alt) return toast(alt ? 'Keine Auszeichnung in der Auswahl' : 'Zuerst Text markieren'); t.setRangeText(s, t.selectionStart, t.selectionEnd, 'select'); t.dispatchEvent(new Event('input')); api.commit('Auszeichnung entfernen'); }, { s: 1, title: 'Auszeichnung entfernen' })] },
    { label: 'Formatvorlagen', rows: 3, items: [B('text', 'Überschrift 1', () => heading(1), { s: 1 }), B('text', 'Überschrift 2', () => heading(2), { s: 1 }), B('text', 'Überschrift 3', () => heading(3), { s: 1 }), B('text', 'Absatz', clearHeading, { s: 1 })] },
    { label: 'Absatz', rows: 2, items: [B('list', '', () => prefix('- '), { s: 1, title: 'Aufzählung' }), B('olist', '', numbering, { s: 1, title: 'Nummerierung' }), B('check', '', () => prefix('- [ ] '), { s: 1, title: 'Aufgabe' }), B('quote', '', () => prefix('> '), { s: 1, title: 'Zitat' }), B('align', '', () => indent(-1), { s: 1, title: 'Einzug verkleinern' }), B('alignr', '', () => indent(1), { s: 1, title: 'Einzug vergrößern' })] },
    { label: 'Aufgaben', items: [B('check', 'Aufgabe umschalten', toggleTask), B('list', 'Offene Aufgaben', taskOverview)] },
    { label: 'Seiten', items: [B('plus', 'Neue Seite', () => addPage(), { title: 'Neue Seite (Strg+N)' }), B('plus', 'Unterseite', () => addPage(true))] },
  ] },
  { id: 'Einfügen', groups: [
    { label: 'Tabellen', items: [B('table', 'Tabelle', tableDlg)] },
    { label: 'Dateien', items: [B('image', 'Bild', imageDlg)] },
    { label: 'Links', items: [B('link', 'Link', linkDlg2), B('link', 'Seitenlink', () => insert('[[|]]'))] },
    { label: 'Text', items: [B('code', 'Codeblock', codeDlg), B('hr', 'Linie', () => insert('\n---\n|')), B('comment', 'Fußnote', footnote), B('list', 'Inhaltsverzeichnis', insertToc)] },
    { label: 'Zeit', items: [M('clock', 'Datum und Zeit', [{ label: 'Datum', run: () => stamp('date') }, { label: 'Uhrzeit', run: () => stamp('time') }, { label: 'Datum und Uhrzeit', run: () => stamp('dt') }])] },
    { label: 'Hinweise', items: [M('comment', 'Hinweisbox', ['Hinweis', 'Tipp', 'Achtung', 'Wichtig'].map(t => ({ label: t, run: () => callout(t) })))] },
    { label: 'Vorlagen', items: [B('page', 'Vorlage', templates), M('star', 'Tag', ['wichtig', 'idee', 'offen', 'erledigt', 'später'].map(t => ({ label: '#' + t, run: () => insert(`#${t} |`) })))] },
  ] },
  { id: 'Seite', groups: [
    { label: 'Seite', rows: 3, items: [B('copy', 'Duplizieren', dupPage, { s: 1 }), B('trash', 'Löschen', delPage, { s: 1 }), B('text', 'Umbenennen', () => { $('#ptitle').focus(); $('#ptitle').select(); }, { s: 1 }), B('up', 'Nach oben', () => movePage(-1), { s: 1 }), B('down', 'Nach unten', () => movePage(1), { s: 1 }), B('alignr', 'Einrücken', () => levelPage(1), { s: 1 }), B('align', 'Ausrücken', () => levelPage(-1), { s: 1 }), B('open', 'In Abschnitt …', moveToSection, { s: 1 })] },
    { label: 'Abschnitte', rows: 3, items: [B('plus', 'Neuer Abschnitt', () => $('#addsec').click(), { s: 1 }), B('text', 'Umbenennen', renameSection, { s: 1 }), B('fill', 'Farbe wechseln', colorSection, { s: 1 }), B('trash', 'Löschen', delSection, { s: 1 })] },
    { label: 'Sortieren', items: [M('list', 'Seiten sortieren', [{ label: 'Nach Titel', run: () => sortPages('title') }, { label: 'Zuletzt geändert zuerst', run: () => sortPages('new') }, { label: 'Nach Erstellung', run: () => sortPages('old') }])] },
  ] },
  { id: 'Verlauf', groups: [
    { label: 'Versionen', items: [B('clock', 'Seitenversionen', versions)] },
  ] },
  { id: 'Überprüfen', groups: [
    { label: 'Suchen', items: [B('search', 'Notizbuch durchsuchen', findInNotebook), B('search', 'Ersetzen (Seite)', () => replaceDlg(false)), B('search', 'Ersetzen (alles)', () => replaceDlg(true))] },
    { label: 'Überblick', items: [B('info', 'Statistik', stats), B('star', 'Tags', tagOverview), B('check', 'Aufgaben', taskOverview)] },
    { label: 'Rechtschreibung', items: [B('text', 'Rechtschreibung', () => { const t = $('#body'); t.spellcheck = !t.spellcheck; toast(t.spellcheck ? 'Rechtschreibprüfung an' : 'Rechtschreibprüfung aus'); }, { on: () => $('#body')?.spellcheck })] },
  ] },
  { id: 'Ansicht', groups: [
    { label: 'Ansichten', items: [['edit', 'Bearbeiten', 'pen'], ['split', 'Geteilt', 'page'], ['view', 'Lesen', 'eye']].map(([m, l, i]) => B(i, l, () => { mode = m; layout(); }, { on: () => mode === m })) },
    { label: 'Anzeigen', items: [B('list', 'Abschnitte', () => $('.secs').classList.toggle('hide'), { on: () => !$('.secs')?.classList.contains('hide') }), B('page', 'Seitenliste', () => $('.pages').classList.toggle('hide'), { on: () => !$('.pages')?.classList.contains('hide') }), B('eye', 'Fokus', () => document.body.classList.toggle('focusmode'), { on: () => document.body.classList.contains('focusmode') })] },
    { label: 'Zoom', items: [B('zoomin', 'Vergrößern', () => setZoomN(Math.min(2, zoomN + .1))), B('zoomout', 'Verkleinern', () => setZoomN(Math.max(.7, zoomN - .1))), B('search', '100 %', () => setZoomN(1))] },
  ] },
  ];
};

createApp({
  id: 'opennotes', ribbon: notesRibbon, name: 'OpenNotes', icon: '../../shared/icons/OpenNotes.svg', accent: '#e2a300', sampleName: 'Mein Notizbuch',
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
