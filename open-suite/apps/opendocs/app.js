// OpenDocs · Textdokumente mit Formatvorlagen, Navigation, Suchen/Ersetzen; Import DOCX/HTML/MD/TXT; Export DOCX/ODT/PDF/HTML/MD/TXT.
import { createApp, B, M, S, NUM, CL, T, MI, ask, $, $$, esc, ic, uid, menu, zip, unzip, xml, readText, readBuf, toast, dialog, mod, isMac } from '../../shared/core.js';
let meta = { header: '', footer: '', page: { size: 'A4', orient: 'p', margin: 25 }, comments: [], track: false, zoom: 1 };
import { htmlToPdf } from '../../shared/pdf.js';
import { mdToHtml, htmlToMd, sanitize } from '../../shared/md.js';

let ed, nav, api, stats;
const SAMPLE = `<h1>Projektnotiz: Umzug des Lagers</h1><nav class="toc" contenteditable="false"></nav><p>Stand 19. Dezember 2026<sup class="fn" contenteditable="false" data-text="Alle Termine vorbehaltlich der Genehmigung durch die Geschäftsleitung.">1</sup>. Dieses Beispiel zeigt <span class="cm" data-cid="c1">Überschriften, Listen, ein Zitat und eine Tabelle</span>. Alles lässt sich bearbeiten, lokal speichern und als DOCX, ODT oder PDF exportieren.</p>
<h2>Ziel</h2><p>Das Lager zieht bis Ende Februar in die neue Halle. Der Betrieb läuft dabei <b>ohne Lieferpause</b> weiter.</p>
<h2>Ablauf</h2><ol><li>Bestand zählen und Regale beschriften</li><li>Kleinteile in der ersten Woche umziehen</li><li>Großgeräte am Wochenende transportieren</li></ol>
<h2>Zuständigkeiten</h2><table><tbody><tr><td><b>Aufgabe</b></td><td><b>Team</b></td><td><b>Termin</b></td></tr><tr><td>Inventur</td><td>Lager</td><td>12.01.</td></tr><tr><td>Transport</td><td>Logistik</td><td>07.02.</td></tr><tr><td>Abnahme</td><td>Leitung</td><td>28.02.</td></tr></tbody></table>
<h3>Offene Punkte</h3><ul><li>Versicherung für den Transport klären</li><li>Zugang für Lieferanten neu ausschildern</li></ul><blockquote>Lieber zwei Tage Puffer als ein Wochenende Stillstand.</blockquote>`;

const STYLES = [['p', 'Standard'], ['h1', 'Überschrift 1'], ['h2', 'Überschrift 2'], ['h3', 'Überschrift 3'], ['blockquote', 'Zitat'], ['pre', 'Code']];

function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools" role="toolbar" aria-label="Format">
    <select class="inp" id="style" style="width:128px" aria-label="Formatvorlage">${STYLES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <select class="inp" id="font" style="width:112px" aria-label="Schrift"><option value="">Schrift: Standard</option><option>Georgia</option><option>Arial</option><option>Times New Roman</option><option>Courier New</option></select>
    <span class="sep"></span>
    <button class="tb" data-cmd="bold" title="Fett (Strg+B)">${ic('bold')}</button><button class="tb" data-cmd="italic" title="Kursiv (Strg+I)">${ic('italic')}</button>
    <button class="tb" data-cmd="underline" title="Unterstrichen (Strg+U)">${ic('under')}</button><button class="tb" data-cmd="strikeThrough" title="Durchgestrichen">${ic('strike')}</button>
    <input type="color" id="color" title="Textfarbe" value="#1a1a1a" style="width:30px;height:28px;border:0;background:none">
    <span class="sep"></span>
    <button class="tb" data-cmd="insertUnorderedList" title="Aufzählung">${ic('list')}</button><button class="tb" data-cmd="insertOrderedList" title="Nummerierung">${ic('olist')}</button>
    <button class="tb" data-cmd="justifyLeft" title="Linksbündig">${ic('align')}</button><button class="tb" data-cmd="justifyCenter" title="Zentriert">${ic('alignc')}</button><button class="tb" data-cmd="justifyRight" title="Rechtsbündig">${ic('alignr')}</button>
    <span class="sep"></span>
    <button class="tb" data-cmd="superscript" title="Hochgestellt (Strg+Umschalt++)">x²</button><button class="tb" data-cmd="subscript" title="Tiefgestellt (Strg+=)">x₂</button><button class="tb" id="hl" title="Hervorheben">${ic('marker')}</button><button class="tb" data-cmd="outdent" title="Einzug verkleinern">⇤</button><button class="tb" data-cmd="indent" title="Einzug vergrößern">⇥</button><select class="inp" id="lh" title="Zeilenabstand" style="width:70px"><option value="">1,15</option><option value="1">1,0</option><option value="1.5">1,5</option><option value="2">2,0</option></select>
    <span class="sep"></span><button class="tb" id="m-ins">Einfügen ▾</button><button class="tb" id="m-rev">Überprüfen ▾</button><button class="tb" id="m-lay">Layout ▾</button><button class="tb" id="m-view">Ansicht ▾</button><button class="tb" id="find" title="Suchen und Ersetzen (Strg+H)">${ic('search')}</button><span class="pill" id="trackpill" hidden>Änderungen werden nachverfolgt</span>
  </div>
  <div class="os-main"><nav class="side left" id="nav" aria-label="Navigation"><div class="seg" id="navtabs"><button class="tb on" data-nt="nav">Navigation</button><button class="tb" data-nt="cm">Kommentare</button></div><div id="navbody"></div></nav>
    <div class="canvas" id="cv"><div class="sheet" id="sheet"><div class="hdr" id="hdr" contenteditable="true" data-ph="Kopfzeile"></div><article id="ed" class="page" contenteditable="true" spellcheck="true" lang="de" aria-label="Dokument"></article><section class="footnotes" id="fns"></section><div class="ftr" id="ftr" contenteditable="true" data-ph="Fußzeile"></div></div></div></div>
  <div class="status" id="stats"></div>`;
  ed = $('#ed'); nav = $('#navbody'); stats = $('#stats');
  $$('.tb[data-cmd]').forEach(b => b.onmousedown = e => { e.preventDefault(); exec(b.dataset.cmd); });
  $('#style').onchange = e => { exec('formatBlock', e.target.value); ed.focus(); };
  $('#font').onchange = e => { ed.style.fontFamily = e.target.value; api.commit('Schrift'); };
  $('#color').oninput = e => exec('foreColor', e.target.value);
  $('#find').onclick = findReplace;
  $('#hl').onmousedown = e => { e.preventDefault(); exec('hiliteColor', '#fff3a3'); };
  $('#lh').onchange = e => { blocksInSel().forEach(b => b.style.lineHeight = e.target.value); api.commit('Zeilenabstand'); };
  menu($('#m-ins'), [{ label: 'Tabelle …', run: addTable }, { label: 'Bild …', run: addImage }, { label: 'Link …', kbd: isMac ? '⌘K' : 'Strg+K', run: addLink }, '-', { label: 'Inhaltsverzeichnis', run: insertTOC }, { label: 'Fußnote …', kbd: isMac ? '⌥⌘F' : 'Alt+Strg+F', run: addFootnote }, { label: 'Seitenumbruch', kbd: isMac ? '⌘↩' : 'Strg+Enter', run: pageBreak }, { label: 'Trennlinie', run: () => exec('insertHorizontalRule') }, '-', { label: 'Datum', run: () => exec('insertText', new Date().toLocaleDateString('de-DE')) }, { label: 'Sonderzeichen …', run: specialChars }]);
  menu($('#m-rev'), [{ label: 'Kommentar hinzufügen', kbd: isMac ? '⌥⌘M' : 'Strg+Alt+M', run: addComment }, { label: 'Änderungen nachverfolgen ein/aus', kbd: isMac ? '⇧⌘E' : 'Strg+Umschalt+E', run: toggleTrack }, { label: 'Alle Änderungen annehmen', run: () => resolveAll(true) }, { label: 'Alle Änderungen ablehnen', run: () => resolveAll(false) }, '-', { label: 'Wortanzahl …', kbd: isMac ? '⇧⌘G' : 'Strg+Umschalt+G', run: wordCount }, { label: 'Barrierefreiheit prüfen', run: a11yCheck }]);
  menu($('#m-lay'), [{ label: 'Seite einrichten …', run: pageSetup }, { label: 'Kopf- und Fußzeile bearbeiten', run: () => $('#hdr').focus() }]);
  menu($('#m-view'), [{ label: 'Lesemodus', run: () => document.body.classList.toggle('readmode') }, { label: 'Fokusmodus', run: () => document.body.classList.toggle('focusmode') }, '-', { label: 'Zoom 75 %', run: () => setZoom(.75) }, { label: 'Zoom 100 %', run: () => setZoom(1) }, { label: 'Zoom 125 %', run: () => setZoom(1.25) }, { label: 'Zoom 150 %', run: () => setZoom(1.5) }]);
  $$('[data-nt]').forEach(b => b.onclick = () => { navTab = b.dataset.nt; $$('[data-nt]').forEach(x => x.classList.toggle('on', x === b)); refresh(); });
  ['hdr', 'ftr'].forEach(id => $('#' + id).addEventListener('input', e => { meta[id === 'hdr' ? 'header' : 'footer'] = e.target.innerText; api.typing(); }));
  ed.addEventListener('beforeinput', trackInput);
  ed.addEventListener('click', e => { const f = e.target.closest('sup.fn'); if (f) editFootnote(f); const c = e.target.closest('.cm'); if (c) { navTab = 'cm'; $$('[data-nt]').forEach(x => x.classList.toggle('on', x.dataset.nt === 'cm')); refresh(); $(`[data-cmt="${c.dataset.cid}"]`)?.scrollIntoView({ block: 'nearest' }); } const ch = e.target.closest('ins,del'); if (ch && e.altKey) { if (ch.tagName === 'INS') ch.replaceWith(...ch.childNodes); else ch.remove(); api.commit('Änderung angenommen'); refresh(); } });
  ed.addEventListener('input', () => { api.typing(); refresh(); });
  ed.addEventListener('keydown', e => {
    if (mod(e) && e.key.toLowerCase() === 'k') { e.preventDefault(); addLink(); }
    if (mod(e) && e.key.toLowerCase() === 'h') { e.preventDefault(); findReplace(); }
    if (mod(e) && e.altKey && /^[123]$/.test(e.key)) { e.preventDefault(); exec('formatBlock', 'h' + e.key); }
    if (mod(e) && e.altKey && e.key === '0') { e.preventDefault(); exec('formatBlock', 'p'); }
    if (mod(e) && e.key === 'Enter') { e.preventDefault(); pageBreak(); }
    if (mod(e) && e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); addFootnote(); }
    if (mod(e) && e.altKey && e.key.toLowerCase() === 'm') { e.preventDefault(); addComment(); }
    if (mod(e) && e.shiftKey && e.key.toLowerCase() === 'e') { e.preventDefault(); toggleTrack(); }
    if (mod(e) && e.shiftKey && e.key.toLowerCase() === 'g') { e.preventDefault(); wordCount(); }
    if (mod(e) && (e.key === 'e' || e.key === 'l' || e.key === 'r' || e.key === 'j') && !e.shiftKey && !e.altKey) { e.preventDefault(); exec({ e: 'justifyCenter', l: 'justifyLeft', r: 'justifyRight', j: 'justifyFull' }[e.key]); }
    if (mod(e) && e.shiftKey && (e.key === 'L' || e.key === 'l')) { e.preventDefault(); exec('insertUnorderedList'); }
    if (mod(e) && e.key === '=') { e.preventDefault(); exec(e.shiftKey ? 'superscript' : 'subscript'); }
    if (mod(e) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); e.shiftKey ? api.redo() : api.undo(); }
    if (mod(e) && e.key.toLowerCase() === 'y') { e.preventDefault(); e.stopPropagation(); api.redo(); }
  });
  document.addEventListener('selectionchange', syncStyle, { signal: api.signal });
  ed.addEventListener('paste', e => { const h = e.clipboardData.getData('text/html'); if (h) { e.preventDefault(); document.execCommand('insertHTML', false, sanitize(h)); } });
}
function exec(cmd, val) { ed.focus(); document.execCommand(cmd, false, val); api.commit(cmd); refresh(); }
function syncStyle() {
  const s = getSelection(); if (!s.rangeCount || !ed.contains(s.anchorNode)) return;
  let n = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement;
  while (n && n !== ed && !/^(P|H1|H2|H3|BLOCKQUOTE|PRE|LI|DIV)$/.test(n.tagName)) n = n.parentElement;
  const t = n && n !== ed ? n.tagName.toLowerCase() : 'p'; const sel = $('#style'); if ([...sel.options].some(o => o.value === t)) sel.value = t;
  $$('.tb[data-cmd]').forEach(b => { try { b.classList.toggle('on', document.queryCommandState(b.dataset.cmd)); } catch {} });
}
let navTab = 'nav';
function refresh() {
  const hs = $$('h1,h2,h3', ed);
  $$('nav.toc', ed).forEach(t => t.innerHTML = `<b>Inhalt</b>${hs.map((h, i) => `<a data-toc="${i}" class="l${h.tagName[1]}">${esc(h.textContent)}</a>`).join('')}`);
  const fn = $$('sup.fn', ed); fn.forEach((f, i) => f.textContent = String(i + 1)); $('#fns').innerHTML = fn.length ? `<hr><ol>${fn.map(f => `<li>${esc(f.dataset.text || '')}</li>`).join('')}</ol>` : '';
  $('#trackpill').hidden = !meta.track;
  if (navTab === 'cm') { const live = new Set($$('.cm', ed).map(x => x.dataset.cid)); meta.comments = meta.comments.filter(c => live.has(c.id) || c.resolved); nav.innerHTML = meta.comments.length ? meta.comments.map(c => `<div class="cmt${c.resolved ? ' done' : ''}" data-cmt="${c.id}"><small>${esc(c.author)} · ${new Date(c.date).toLocaleString('de-DE')}</small><p>${esc(c.text)}</p>${(c.replies || []).map(r => `<p class="rep">↳ ${esc(r)}</p>`).join('')}<div><button class="tb" data-rep="${c.id}">Antworten</button><button class="tb" data-res="${c.id}">${c.resolved ? 'Wieder öffnen' : 'Erledigt'}</button><button class="tb" data-dc="${c.id}">Löschen</button></div></div>`).join('') : '<p class="mute">Text markieren und „Überprüfen → Kommentar“ wählen.</p>';
    $$('[data-res]', nav).forEach(b => b.onclick = () => { const c = meta.comments.find(x => x.id === b.dataset.res); c.resolved = !c.resolved; api.commit('Kommentar'); refresh(); });
    $$('[data-dc]', nav).forEach(b => b.onclick = () => { $(`.cm[data-cid="${b.dataset.dc}"]`, ed)?.replaceWith(...$(`.cm[data-cid="${b.dataset.dc}"]`, ed).childNodes); meta.comments = meta.comments.filter(x => x.id !== b.dataset.dc); api.commit('Kommentar löschen'); refresh(); });
    $$('[data-rep]', nav).forEach(b => b.onclick = async () => { const t = await (await import('../../shared/core.js')).ask('Antworten', 'Antwort', ''); if (t) { (meta.comments.find(x => x.id === b.dataset.rep).replies ||= []).push(t); api.commit('Antwort'); refresh(); } });
  } else { nav.innerHTML = hs.length ? hs.map((h, i) => `<button class="navi l${h.tagName[1]}" data-i="${i}">${esc(h.textContent || '(leer)')}</button>`).join('') : '<p class="mute">Überschriften erscheinen hier.</p>';
  $$('.navi', nav).forEach(b => b.onclick = () => hs[+b.dataset.i].scrollIntoView({ behavior: 'smooth', block: 'start' })); }
  $$('nav.toc a', ed).forEach(a => a.onclick = () => hs[+a.dataset.toc]?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const txt = ed.innerText.trim(); const words = txt ? txt.split(/\s+/).length : 0;
  stats.textContent = `${words.toLocaleString('de-DE')} Wörter · ${txt.length.toLocaleString('de-DE')} Zeichen`;
}
async function addLink() {
  const sel = getSelection(); const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
  const url = await dialog({ title: 'Link einfügen', body: '<input class="inp" placeholder="https://…">', actions: [{ label: 'Abbrechen', value: null }, { label: 'Einfügen', pri: true, value: d => $('input', d).value }] });
  if (!url) return; if (range) { sel.removeAllRanges(); sel.addRange(range); }
  if (!/^(https?:|mailto:)/.test(url)) return toast('Nur http(s)- und mailto-Links');
  if (sel.isCollapsed) exec('insertHTML', `<a href="${esc(url)}">${esc(url)}</a>`); else exec('createLink', url);
}
async function addImage() {
  const { pickFile, readURL } = await import('../../shared/core.js'); const f = await pickFile('image/*'); if (!f) return;
  exec('insertHTML', `<img src="${await readURL(f)}" alt="${esc(f.name)}" style="max-width:100%">`);
}
async function addTable() {
  const v = await dialog({ title: 'Tabelle einfügen', body: '<div class="field"><label>Zeilen</label><input type="number" id="r" value="3" min="1" max="50"></div><div class="field"><label>Spalten</label><input type="number" id="c" value="3" min="1" max="12"></div>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Einfügen', pri: true, value: d => [+$('#r', d).value, +$('#c', d).value] }] });
  if (!v) return; const [r, c] = v;
  exec('insertHTML', `<table><tbody>${Array.from({ length: r }, () => `<tr>${'<td><br></td>'.repeat(c)}</tr>`).join('')}</tbody></table><p><br></p>`);
}
async function findReplace() {
  const v = await dialog({ title: 'Suchen und Ersetzen', body: '<div class="field"><label>Suchen</label><input id="f"></div><div class="field"><label>Ersetzen</label><input id="r"></div><label style="font-size:12px"><input type="checkbox" id="cs"> Groß/klein beachten</label>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Alle ersetzen', pri: true, value: d => ({ f: $('#f', d).value, r: $('#r', d).value, cs: $('#cs', d).checked }) }] });
  if (!v?.f) return;
  const re = new RegExp(v.f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), v.cs ? 'g' : 'gi'); let n = 0;
  const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  for (const t of nodes) { const s = t.nodeValue.replace(re, () => (n++, v.r)); if (s !== t.nodeValue) t.nodeValue = s; }
  api.commit('Ersetzen'); refresh(); toast(`${n} Treffer ersetzt`);
}

function blocksInSel() { const s = getSelection(); if (!s.rangeCount) return []; const r = s.getRangeAt(0); return [...ed.children].filter(b => r.intersectsNode(b)); }
function insertTOC() { exec('insertHTML', '<nav class="toc" contenteditable="false"></nav><p><br></p>'); refresh(); }
function pageBreak() { exec('insertHTML', '<hr class="pb" data-pb="1"><p><br></p>'); }
async function addFootnote() { const sel = getSelection(); const r = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null; const t = await (await import('../../shared/core.js')).ask('Fußnote', 'Text der Fußnote', ''); if (!t) return; if (r) { sel.removeAllRanges(); r.collapse(false); sel.addRange(r); } exec('insertHTML', `<sup class="fn" contenteditable="false" data-text="${esc(t)}">*</sup>`); refresh(); }
async function editFootnote(f) { const t = await (await import('../../shared/core.js')).ask('Fußnote bearbeiten', 'Text (leer = löschen)', f.dataset.text); if (t === null) return; if (!t) f.remove(); else f.dataset.text = t; api.commit('Fußnote'); refresh(); }
async function addComment() { const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed || !ed.contains(sel.anchorNode)) return toast('Zuerst Text markieren'); const r = sel.getRangeAt(0).cloneRange(); const t = await (await import('../../shared/core.js')).ask('Kommentar', 'Kommentar', ''); if (!t) return; const id = uid(); const span = document.createElement('span'); span.className = 'cm'; span.dataset.cid = id; try { r.surroundContents(span); } catch { span.appendChild(r.extractContents()); r.insertNode(span); } meta.comments.push({ id, text: t, author: 'Ich', date: Date.now(), replies: [] }); api.commit('Kommentar'); navTab = 'cm'; $$('[data-nt]').forEach(x => x.classList.toggle('on', x.dataset.nt === 'cm')); refresh(); }
function toggleTrack() { meta.track = !meta.track; api.commit(meta.track ? 'Nachverfolgen an' : 'Nachverfolgen aus'); refresh(); toast(meta.track ? 'Änderungen werden nachverfolgt' : 'Nachverfolgung aus'); }
function trackInput(e) { if (!meta.track) return; const stamp = `data-t="${Date.now()}"`;
  if (e.inputType === 'insertText' || e.inputType === 'insertFromPaste') { e.preventDefault(); const txt = e.data ?? e.dataTransfer?.getData('text/plain') ?? ''; const s = getSelection(); if (!s.rangeCount) return; let r = s.getRangeAt(0); if (!r.collapsed) { markDeleted(r); r = s.getRangeAt(0); r.collapse(false); }
    const n = r.startContainer; const inIns = (n.nodeType === 3 ? n.parentElement : n)?.closest?.('ins');
    if (inIns && n.nodeType === 3) { n.insertData(r.startOffset, txt); const o = r.startOffset + txt.length; s.collapse(n, o); }
    else { const ins = document.createElement('ins'); ins.dataset.t = Date.now(); const tn = document.createTextNode(txt); ins.appendChild(tn); r.insertNode(ins); s.collapse(tn, tn.length); }
    api.typing(); return; }
  if (e.inputType === 'deleteContentBackward' || e.inputType === 'deleteContentForward') { const s = getSelection(); if (!s.rangeCount) return; let r = s.getRangeAt(0); if (r.collapsed) { s.modify('extend', e.inputType === 'deleteContentBackward' ? 'backward' : 'forward', 'character'); r = s.getRangeAt(0); } const anc = r.commonAncestorContainer; if ((anc.nodeType === 3 ? anc.parentElement : anc).closest('ins')) return; e.preventDefault(); markDeleted(r); if (e.inputType === 'deleteContentBackward') s.collapseToStart(); else s.collapseToEnd(); api.typing(); } }
function markDeleted(r) { const del = document.createElement('del'); del.dataset.t = Date.now(); del.appendChild(r.extractContents()); r.insertNode(del); }
function resolveAll(accept) { $$('ins', ed).forEach(x => accept ? x.replaceWith(...x.childNodes) : x.remove()); $$('del', ed).forEach(x => accept ? x.remove() : x.replaceWith(...x.childNodes)); api.commit(accept ? 'Alle annehmen' : 'Alle ablehnen'); refresh(); toast(accept ? 'Alle Änderungen angenommen' : 'Alle Änderungen abgelehnt'); }
function wordCount() { const t = ed.innerText; const words = (t.match(/\S+/g) || []).length; dialog({ title: 'Wortanzahl', body: `<table style="width:100%">${[['Wörter', words], ['Zeichen (mit Leerzeichen)', t.length], ['Zeichen (ohne Leerzeichen)', t.replace(/\s/g, '').length], ['Absätze', $$('p,li,h1,h2,h3', ed).filter(x => x.textContent.trim()).length], ['Seiten (ca.)', Math.max(1, Math.ceil(words / 350) + $$('hr.pb', ed).length)], ['Lesezeit (ca.)', `${Math.max(1, Math.round(words / 200))} Min.`]].map(([a, b]) => `<tr><td>${a}</td><td style="text-align:right"><b>${b.toLocaleString('de-DE')}</b></td></tr>`).join('')}</table>` }); }
function a11yCheck() { const issues = []; $$('img', ed).forEach(i => !i.alt && issues.push('Bild ohne Alternativtext')); const hs = $$('h1,h2,h3', ed).map(h => +h.tagName[1]); hs.forEach((l, i) => i && l > hs[i - 1] + 1 && issues.push(`Überschriftenebene springt von H${hs[i - 1]} auf H${l}`)); if (!hs.length) issues.push('Keine Überschriften (Navigation für Screenreader fehlt)'); $$('table', ed).forEach(t => !t.querySelector('th,b,strong') && issues.push('Tabelle ohne erkennbare Kopfzeile')); $$('a', ed).forEach(a => /^(hier|link|klick)/i.test(a.textContent.trim()) && issues.push(`Linktext „${a.textContent}“ ist nicht aussagekräftig`)); dialog({ title: 'Barrierefreiheit', body: issues.length ? `<ul>${issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '<p>Keine Probleme gefunden.</p>' }); }
const CHARS = '€ £ ¥ © ® ™ § ¶ † ‡ • … – — „ “ ‚ ‘ « » ‹ › ° ± × ÷ ≈ ≠ ≤ ≥ ∞ √ ∑ π µ ½ ¼ ¾ ² ³ → ← ↑ ↓ ⇒ ✓ ✗ ★ ♥ ☐ ☑ ß ẞ Ä Ö Ü ä ö ü é è ê à ç ñ ø å æ œ'.split(' ');
async function specialChars() { const sel = getSelection(); const r = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null; const v = await dialog({ title: 'Sonderzeichen', body: `<div class="chars">${CHARS.map(c => `<button class="tb" data-ch="${c}">${c}</button>`).join('')}</div>`, actions: [{ label: 'Schließen', value: null }] }); void v; void r; }
document.addEventListener('click', e => { const b = e.target.closest?.('[data-ch]'); if (!b) return; $('.os-dlg')?.remove(); ed.focus(); document.execCommand('insertText', false, b.dataset.ch); });
async function pageSetup() { const v = await dialog({ title: 'Seite einrichten', body: `<div class="field"><label>Format</label><select id="ps"><option>A4</option><option>A5</option><option value="Letter">US Letter</option></select></div><div class="field"><label>Ausrichtung</label><select id="po"><option value="p">Hochformat</option><option value="l">Querformat</option></select></div><div class="field"><label>Ränder (mm)</label><input type="number" id="pm" min="5" max="50" value="${meta.page.margin}"></div>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'OK', pri: true, value: d => ({ size: $('#ps', d).value, orient: $('#po', d).value, margin: +$('#pm', d).value }) }] }); if (v) { meta.page = v; api.commit('Seite einrichten'); applyPage(); } }
const SIZES = { A4: [210, 297], A5: [148, 210], Letter: [216, 279] };
function applyPage() { const [w, h] = SIZES[meta.page.size] || SIZES.A4; const [W2, H2] = meta.page.orient === 'l' ? [h, w] : [w, h]; const sh = $('#sheet'); sh.style.setProperty('--pw', W2 * 3.78 + 'px'); sh.style.setProperty('--ph', H2 * 3.78 + 'px'); sh.style.setProperty('--pm', meta.page.margin * 3.78 + 'px'); sh.style.zoom = meta.zoom || 1; $('#hdr').innerText = meta.header || ''; $('#ftr').innerText = meta.footer || ''; }
function setZoom(z) { meta.zoom = z; applyPage(); }
// OpenDocs-eigene Elemente (ins, del, Kommentar, Fußnote, Verzeichnis) bei der Bereinigung erhalten
const keepRich = html => sanitize(html);
// ---------- DOCX ----------
function runs(node, fmt = {}) {
  let out = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { if (!n.nodeValue) continue; const rp = (fmt.b ? '<w:b/>' : '') + (fmt.i ? '<w:i/>' : '') + (fmt.u ? '<w:u w:val="single"/>' : '') + (fmt.s ? '<w:strike/>' : '') + (fmt.code ? '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>' : '');
      out += `<w:r>${rp ? `<w:rPr>${rp}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(n.nodeValue)}</w:t></w:r>`; continue; }
    if (n.nodeType !== 1) continue; const t = n.tagName;
    if (t === 'BR') { out += '<w:r><w:br/></w:r>'; continue; }
    if (t === 'DEL') continue;
    if (t === 'SUP' && n.classList.contains('fn')) { out += `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>${xml(n.textContent)}</w:t></w:r>`; continue; }
    const f = { ...fmt, b: fmt.b || t === 'B' || t === 'STRONG', i: fmt.i || t === 'I' || t === 'EM', u: fmt.u || t === 'U', s: fmt.s || t === 'S' || t === 'STRIKE', code: fmt.code || t === 'CODE' };
    out += runs(n, f);
  }
  return out;
}
function para(el, style, extra = '') { const al = el.style?.textAlign; const jc = al === 'center' ? '<w:jc w:val="center"/>' : al === 'right' ? '<w:jc w:val="right"/>' : ''; return `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}${jc}</w:pPr>${runs(el)}</w:p>`; }
function docxBody(root) {
  let b = '';
  for (const el of root.children) {
    const t = el.tagName;
    if (/^H[1-3]$/.test(t)) b += para(el, 'Heading' + t[1]);
    else if (t === 'UL' || t === 'OL') for (const li of el.children) b += para(li, 'ListParagraph', `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${t === 'UL' ? 1 : 2}"/></w:numPr>`);
    else if (t === 'BLOCKQUOTE') b += para(el, 'Quote');
    else if (t === 'PRE') b += para(el, 'Code');
    else if (t === 'TABLE') b += `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/></w:tblPr>${[...el.rows].map(r => `<w:tr>${[...r.cells].map(c => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${para(c, '')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
    else if (t === 'HR' && el.dataset.pb) b += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    else if (t === 'NAV') b += [...el.querySelectorAll('a')].map(a => `<w:p><w:pPr><w:ind w:left="${(+a.className.slice(1) - 1) * 360}"/></w:pPr><w:r><w:t xml:space="preserve">${xml(a.textContent)}</w:t></w:r></w:p>`).join('');
    else if (t === 'HR') b += '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr></w:p>';
    else b += para(el, '');
  }
  return b;
}
function toDocx(html, title) {
  const root = document.createElement('div'); root.innerHTML = html; const fnl = [...root.querySelectorAll('sup.fn')]; if (fnl.length) root.insertAdjacentHTML('beforeend', `<hr><p><b>Fußnoten</b></p>${fnl.map((f, i) => `<p>${i + 1}. ${esc(f.dataset.text || '')}</p>`).join('')}`);
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${docxBody(root)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const st = (id, name, rpr, ppr = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/>${ppr}<w:rPr>${rpr}</w:rPr></w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:lang w:val="de-DE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${st('Heading1', 'heading 1', '<w:b/><w:sz w:val="36"/>', '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>')}
${st('Heading2', 'heading 2', '<w:b/><w:sz w:val="30"/>', '<w:pPr><w:keepNext/><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr>')}
${st('Heading3', 'heading 3', '<w:b/><w:sz w:val="26"/>', '<w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr>')}
${st('Quote', 'Quote', '<w:i/><w:color w:val="555555"/>', '<w:pPr><w:ind w:left="567"/></w:pPr>')}
${st('Code', 'Code', '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/><w:sz w:val="19"/>')}
${st('ListParagraph', 'List Paragraph', '', '<w:pPr><w:ind w:left="720"/></w:pPr>')}
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="999999"/><w:left w:val="single" w:sz="4" w:color="999999"/><w:bottom w:val="single" w:sz="4" w:color="999999"/><w:right w:val="single" w:sz="4" w:color="999999"/><w:insideH w:val="single" w:sz="4" w:color="999999"/><w:insideV w:val="single" w:sz="4" w:color="999999"/></w:tblBorders></w:tblPr></w:style></w:styles>`;
  const lvl = (fmt, txt) => `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${txt}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>`;
  const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${W}><w:abstractNum w:abstractNumId="0">${lvl('bullet', '•')}</w:abstractNum><w:abstractNum w:abstractNumId="1">${lvl('decimal', '%1.')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
  return zip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>OpenDocs</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
    { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>' },
    { name: 'word/document.xml', data: doc }, { name: 'word/styles.xml', data: styles }, { name: 'word/numbering.xml', data: numbering },
  ]);
}
async function fromDocx(buf) {
  const z = await unzip(buf); if (!z['word/document.xml']) throw new Error('word/document.xml fehlt');
  const x = new DOMParser().parseFromString(new TextDecoder().decode(await z['word/document.xml']()), 'application/xml');
  const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'; const body = x.getElementsByTagNameNS(NS, 'body')[0];
  let html = '', list = null;
  const runHtml = p => [...p.getElementsByTagNameNS(NS, 'r')].map(r => {
    const t = [...r.childNodes].map(c => c.localName === 't' ? esc(c.textContent) : c.localName === 'br' ? '<br>' : c.localName === 'tab' ? '\t' : '').join('');
    const pr = r.getElementsByTagNameNS(NS, 'rPr')[0]; const has = n => pr && pr.getElementsByTagNameNS(NS, n).length && pr.getElementsByTagNameNS(NS, n)[0].getAttributeNS(NS, 'val') !== '0';
    let s = t; if (has('b')) s = `<b>${s}</b>`; if (has('i')) s = `<i>${s}</i>`; if (has('u')) s = `<u>${s}</u>`; if (has('strike')) s = `<s>${s}</s>`; return s;
  }).join('');
  const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const n of body.children) {
    if (n.localName === 'p') {
      const st = n.getElementsByTagNameNS(NS, 'pStyle')[0]?.getAttributeNS(NS, 'val') || ''; const num = n.getElementsByTagNameNS(NS, 'numPr').length; const c = runHtml(n);
      const h = /^(Heading|berschrift|Titel|Title)\s*(\d)?/i.exec(st);
      if (num) { const tag = /decimal|Number/i.test(st) ? 'ol' : 'ul'; if (list !== tag) { closeList(); html += `<${tag}>`; list = tag; } html += `<li>${c || '<br>'}</li>`; continue; }
      closeList();
      if (h) { const lv = Math.min(3, +(h[2] || 1)); html += `<h${lv}>${c}</h${lv}>`; } else if (/quote|zitat/i.test(st)) html += `<blockquote>${c}</blockquote>`; else html += `<p>${c || '<br>'}</p>`;
    } else if (n.localName === 'tbl') {
      closeList(); html += '<table><tbody>' + [...n.getElementsByTagNameNS(NS, 'tr')].map(tr => '<tr>' + [...tr.getElementsByTagNameNS(NS, 'tc')].map(tc => `<td>${[...tc.getElementsByTagNameNS(NS, 'p')].map(runHtml).join('<br>')}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
    }
  }
  closeList(); return html;
}
function toOdt(html, title) {
  const root = document.createElement('div'); root.innerHTML = html;
  const inl = n => [...n.childNodes].map(c => c.nodeType === 3 ? xml(c.nodeValue) : c.tagName === 'BR' ? '<text:line-break/>' : /^(B|STRONG)$/.test(c.tagName) ? `<text:span text:style-name="B">${inl(c)}</text:span>` : /^(I|EM)$/.test(c.tagName) ? `<text:span text:style-name="I">${inl(c)}</text:span>` : inl(c)).join('');
  const body = [...root.children].map(el => { const t = el.tagName;
    if (/^H[1-3]$/.test(t)) return `<text:h text:outline-level="${t[1]}">${inl(el)}</text:h>`;
    if (t === 'UL' || t === 'OL') return `<text:list>${[...el.children].map(li => `<text:list-item><text:p>${inl(li)}</text:p></text:list-item>`).join('')}</text:list>`;
    if (t === 'TABLE') return `<table:table>${[...el.rows].map(r => `<table:table-row>${[...r.cells].map(c => `<table:table-cell office:value-type="string"><text:p>${inl(c)}</text:p></table:table-cell>`).join('')}</table:table-row>`).join('')}</table:table>`;
    return `<text:p>${inl(el)}</text:p>`; }).join('');
  const ns = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"';
  return zip([{ name: 'mimetype', data: 'application/vnd.oasis.opendocument.text' },
    { name: 'META-INF/manifest.xml', data: '<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>' },
    { name: 'content.xml', data: `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${ns} office:version="1.2"><office:automatic-styles><style:style style:name="B" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style><style:style style:name="I" style:family="text"><style:text-properties fo:font-style="italic"/></style:style></office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>` }]);
}

function selStyle(prop, val) {
  ed.focus(); const s = getSelection(); if (!s.rangeCount || s.isCollapsed) { toast('Erst Text markieren'); return; }
  const r = s.getRangeAt(0); const span = document.createElement('span'); span.style.setProperty(prop, val);
  try { span.appendChild(r.extractContents()); r.insertNode(span); s.removeAllRanges(); const nr = document.createRange(); nr.selectNodeContents(span); s.addRange(nr); } catch { return; }
  api.commit(prop); refresh();
}
function blocksStyle(prop, val) { const bs = blocksInSel(); if (!bs.length) { toast('Cursor in einen Absatz setzen'); return; } bs.forEach(b => b.style.setProperty(prop, val)); api.commit(prop); }
function changeCase(mode) {
  ed.focus(); const s = getSelection(); if (!s.rangeCount || s.isCollapsed) { toast('Erst Text markieren'); return; }
  const t = s.toString(); const f = { up: x => x.toUpperCase(), low: x => x.toLowerCase(), sent: x => x.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()), title: x => x.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()), toggle: x => [...x].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join('') }[mode];
  document.execCommand('insertText', false, f(t)); api.commit('Groß-/Kleinschreibung'); refresh();
}
const q = cmd => { try { return document.queryCommandState(cmd); } catch { return false; } };
const pageSet = (o) => { Object.assign(meta.page, o); applyPage(); api.commit('Seite'); };
function insertHTML(h, label) { ed.focus(); document.execCommand('insertHTML', false, h); api.commit(label); refresh(); }
function replaceAllDlg() { findReplace(); }
function insertBox(kind) {
  const t = { info: ['#e8f0fe', '#2f6fec', 'Hinweis'], warn: ['#fff4e0', '#d98200', 'Achtung'], ok: ['#e6f6ea', '#2e9b4b', 'Erledigt'] }[kind];
  insertHTML(`<blockquote style="background-color:${t[0]};border:1px solid ${t[1]};padding:10px 14px"><b>${t[2]}:</b> Text hier eintragen.</blockquote><p><br></p>`, 'Kasten');
}
async function insertSymbolsFormula() {
  const v = await dialog({ title: 'Formel einfügen', body: '<div class="field"><label>Ausdruck</label><input class="inp" id="fx" value="E = m·c²"></div><p class="mute">Als formatierte Zeile eingefügt (Hoch-/Tiefstellung mit ^ und _ , z. B. x^2, a_1).</p>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Einfügen', pri: true, value: d => $('#fx', d).value }] });
  if (!v) return; const h = esc(v).replace(/\^(\w+|\([^)]*\))/g, (m, a) => `<sup>${a.replace(/[()]/g, '')}</sup>`).replace(/_(\w+|\([^)]*\))/g, (m, a) => `<sub>${a.replace(/[()]/g, '')}</sub>`);
  insertHTML(`<p style="text-align:center"><i>${h}</i></p>`, 'Formel');
}
async function insertBookmark() { const v = await ask('Lesezeichen', 'Name', ''); if (!v) return; insertHTML(`<a data-toc="${esc(v)}" class="bm" title="Lesezeichen: ${esc(v)}">⚑</a>`, 'Lesezeichen'); }
function columns(n) { ed.style.columnCount = n > 1 ? n : ''; ed.style.columnGap = n > 1 ? '28px' : ''; meta.cols = n; api.commit('Spalten'); }
function selectAll() { ed.focus(); document.execCommand('selectAll'); }
function copyPlain() { const t = getSelection().toString(); navigator.clipboard?.writeText(t).then(() => toast('Als Text kopiert')); }
async function pasteText() { try { const t = await navigator.clipboard.readText(); ed.focus(); document.execCommand('insertText', false, t); api.commit('Einfügen'); refresh(); } catch { toast('Zugriff auf die Zwischenablage nicht erlaubt: Strg+Umschalt+V verwenden'); } }
function docStats() { wordCount(); }
function sortSel() { const bs = blocksInSel().filter(b => /^(P|LI)$/.test(b.tagName)); if (bs.length < 2) { const li = getSelection().anchorNode?.parentElement?.closest('ul,ol'); if (li) { const items = [...li.children].sort((a, b) => a.textContent.localeCompare(b.textContent, 'de')); items.forEach(i => li.appendChild(i)); api.commit('Sortieren'); return; } toast('Mehrere Absätze oder eine Liste markieren'); return; } const sorted = [...bs].sort((a, b) => a.textContent.localeCompare(b.textContent, 'de')); const anchor = bs[0].previousSibling; sorted.forEach((b, i) => { bs[0].parentNode.insertBefore(b, bs[bs.length - 1].nextSibling); }); api.commit('Sortieren'); }
function showMarks() { document.body.classList.toggle('marks'); api.refreshRibbon(); }
function toggleTOCUpdate() { try { refresh(); toast('Verzeichnis aktualisiert'); } catch {} }
function removeEmpty() { let n = 0; [...ed.children].forEach(b => { if (b.tagName === 'P' && !b.textContent.trim() && !b.querySelector('img,table,hr')) { b.remove(); n++; } }); api.commit('Leere Absätze entfernt'); toast(`${n} leere Absätze entfernt`); }
function numberHeadings() { let a = 0, b = 0, c = 0; ed.querySelectorAll('h1,h2,h3').forEach(h => { h.textContent = h.textContent.replace(/^\d+(\.\d+)*\.?\s+/, ''); if (h.tagName === 'H1') { a++; b = c = 0; h.textContent = `${a}. ${h.textContent}`; } else if (h.tagName === 'H2') { b++; c = 0; h.textContent = `${a}.${b} ${h.textContent}`; } else { c++; h.textContent = `${a}.${b}.${c} ${h.textContent}`; } }); api.commit('Überschriften nummeriert'); refresh(); }
let painter = null;
function grow(d) { const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return toast('Erst Text markieren'); const el = s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode; const cur = parseFloat(getComputedStyle(el).fontSize) || 16; selStyle('font-size', Math.max(6, Math.min(120, Math.round(cur + d))) + 'px'); }
function copyFormat() { const st = ['bold', 'italic', 'underline', 'strikeThrough'].filter(q); painter = { st, color: getComputedStyle(getSelection().anchorNode.parentElement || ed).color }; toast('Format aufgenommen: jetzt Text markieren'); ed.addEventListener('mouseup', function once() { ed.removeEventListener('mouseup', once); if (!painter) return; const sel = getSelection(); if (sel.isCollapsed) { painter = null; return; } ['bold', 'italic', 'underline', 'strikeThrough'].forEach(c => { if (q(c) !== painter.st.includes(c)) document.execCommand(c); }); document.execCommand('foreColor', false, painter.color); painter = null; api.commit('Format übertragen'); refresh(); }); }
function listStyle(v) { const li = getSelection().anchorNode?.parentElement?.closest('ul,ol'); if (!li) { toast('Cursor in eine Liste setzen'); return; } li.style.listStyleType = v; api.commit('Listenformat'); }
function shadeBlocks(c) { blocksStyle('background-color', c); }
function borderBlocks(on) { const bs = blocksInSel(); if (!bs.length) return toast('Cursor in einen Absatz setzen'); bs.forEach(b => { b.style.border = on ? '1px solid #888' : ''; b.style.padding = on ? '6px 10px' : ''; }); api.commit('Rahmen'); }
function dirBlocks(d) { const bs = blocksInSel(); bs.forEach(b => { b.dir = d; }); api.commit('Textrichtung'); }
function colBreak() { insertHTML('<p style="break-after:column"><br></p>', 'Spaltenumbruch'); }
function lineNums() { ed.classList.toggle('lnum'); api.commit('Zeilennummern'); }
function toggleRuler() { $('#sheet').classList.toggle('ruler'); api.refreshRibbon(); }
function toggleDark() { $('#sheet').classList.toggle('darkpage'); api.refreshRibbon(); }
function cmtStep(d) { const cs = $$('.cm', ed); if (!cs.length) return toast('Keine Kommentare'); const cur = cs.findIndex(c => c.classList.contains('cur')); cs.forEach(c => c.classList.remove('cur')); const n = cs[(cur + d + cs.length) % cs.length]; n.classList.add('cur'); n.scrollIntoView({ block: 'center' }); navTab = 'cm'; $$('[data-nt]').forEach(x => x.classList.toggle('on', x.dataset.nt === 'cm')); refresh(); }
function cmtDeleteAll() { const cs = $$('.cm', ed); cs.forEach(c => c.replaceWith(...c.childNodes)); meta.comments = []; api.commit('Kommentare gelöscht'); refresh(); toast(`${cs.length} Kommentar(e) gelöscht`); }
function chgStep(d) { const cs = $$('ins,del', ed); if (!cs.length) return toast('Keine Änderungen'); const i = cs.findIndex(c => c.classList.contains('cur')); cs.forEach(c => c.classList.remove('cur')); const n = cs[(i + d + cs.length) % cs.length]; n.classList.add('cur'); n.scrollIntoView({ block: 'center' }); }
function markup(v) { document.body.dataset.markup = v; }
async function addSource() {
  const v = await dialog({ title: 'Quelle hinzufügen', body: '<div class="field"><label>Autor</label><input class="inp" id="qa"></div><div class="field"><label>Titel</label><input class="inp" id="qt"></div><div class="field"><label>Jahr</label><input class="inp" id="qj" style="width:80px"></div>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Einfügen', pri: true, value: d => ({ a: $('#qa', d).value.trim(), t: $('#qt', d).value.trim(), j: $('#qj', d).value.trim() }) }] });
  if (!v || !v.a) return; (meta.sources ||= []).push(v); insertHTML(`<span>(${esc(v.a)}${v.j ? ', ' + esc(v.j) : ''})</span>`, 'Zitat');
}
function biblio() { const src = (meta.sources || []).slice().sort((a, b) => a.a.localeCompare(b.a, 'de')); if (!src.length) return toast('Noch keine Quellen: erst „Zitat einfügen“'); insertHTML(`<h2>Literaturverzeichnis</h2><ul>${src.map(x => `<li>${esc(x.a)}${x.j ? ` (${esc(x.j)})` : ''}: ${esc(x.t)}</li>`).join('')}</ul>`, 'Literaturverzeichnis'); }
function showFootnotes() { $('#fns').scrollIntoView({ block: 'center' }); }
function delTOC() { $$('nav.toc', ed).forEach(n => { n.innerHTML = ''; n.remove(); }); api.commit('Verzeichnis entfernt'); refresh(); }
const SZ = ['8', '9', '10', '11', '12', '14', '16', '18', '20', '24', '28', '36', '48', '72'].map(x => [x + 'px', x]);
const docsRibbon = (api2, G, pick) => {
  const style = pick('#style'), font = pick('#font'), color = pick('#color'), lh = pick('#lh');
  return [
  { id: 'Start', groups: [
    { label: 'Zwischenablage', rows: 3, items: [M('copy', 'Einfügen', [{ label: 'Einfügen', kbd: 'Strg+V', run: pasteText }, { label: 'Als Text einfügen', run: pasteText }]), B('cut', 'Ausschneiden', () => { ed.focus(); document.execCommand('cut'); api.commit('Ausschneiden'); }, { s: 1 }), B('copy', 'Kopieren', () => { ed.focus(); document.execCommand('copy'); toast('Kopiert'); }, { s: 1 }), B('marker', 'Format übertragen', copyFormat, { s: 1 })] },
    { label: 'Schriftart', rows: 2, items: [...font, S('Größe', [['', 'Größe'], ...SZ], () => '', v => v && selStyle('font-size', v), { w: 66 }), B('text', 'A+', () => grow(2), { s: 1, title: 'Schrift vergrößern' }), B('text', 'A−', () => grow(-2), { s: 1, title: 'Schrift verkleinern' }), B('eraser', 'Formatierung löschen', () => exec('removeFormat'), { s: 1 }),
      B('bold', '', () => exec('bold'), { s: 1, title: 'Fett (Strg+B)', on: () => q('bold') }), B('italic', '', () => exec('italic'), { s: 1, title: 'Kursiv (Strg+I)', on: () => q('italic') }), B('under', '', () => exec('underline'), { s: 1, title: 'Unterstrichen (Strg+U)', on: () => q('underline') }), B('strike', '', () => exec('strikeThrough'), { s: 1, title: 'Durchgestrichen', on: () => q('strikeThrough') }), B('text', 'x₂', () => exec('subscript'), { s: 1, title: 'Tiefgestellt', on: () => q('subscript') }), B('text', 'x²', () => exec('superscript'), { s: 1, title: 'Hochgestellt', on: () => q('superscript') }),
      M('text', 'Aa', [{ label: 'GROSSBUCHSTABEN', run: () => changeCase('up') }, { label: 'kleinbuchstaben', run: () => changeCase('low') }, { label: 'Satzanfang', run: () => changeCase('sent') }, { label: 'Jedes Wort Groß', run: () => changeCase('title') }, { label: 'gROSS/kLEIN umkehren', run: () => changeCase('toggle') }], { s: 1, title: 'Groß-/Kleinschreibung' }), CL('Markierung', () => '#fff3a3', v => exec('hiliteColor', v)), CL('Schriftfarbe', () => '#1a1a1a', v => exec('foreColor', v))] },
    { label: 'Absatz', rows: 2, items: [B('list', '', () => exec('insertUnorderedList'), { s: 1, title: 'Aufzählung', on: () => q('insertUnorderedList') }), B('olist', '', () => exec('insertOrderedList'), { s: 1, title: 'Nummerierung', on: () => q('insertOrderedList') }), S('Listenformat', [['', 'Listenformat'], ['disc', '• Punkt'], ['circle', '○ Kreis'], ['square', '■ Quadrat'], ['decimal', '1. 2. 3.'], ['lower-alpha', 'a. b. c.'], ['upper-roman', 'I. II. III.']], () => '', v => v && listStyle(v), { w: 100 }), B('align', '', () => exec('outdent'), { s: 1, title: 'Einzug verkleinern' }), B('alignr', '', () => exec('indent'), { s: 1, title: 'Einzug vergrößern' }),
      B('align', '', () => exec('justifyLeft'), { s: 1, title: 'Linksbündig' }), B('alignc', '', () => exec('justifyCenter'), { s: 1, title: 'Zentriert' }), B('alignr', '', () => exec('justifyRight'), { s: 1, title: 'Rechtsbündig' }), B('align', '', () => exec('justifyFull'), { s: 1, title: 'Blocksatz' }), ...lh, M('text', 'Abstand', [{ label: 'Vor: 0', run: () => blocksStyle('margin-top', '0px') }, { label: 'Vor: 12 pt', run: () => blocksStyle('margin-top', '12px') }, { label: 'Nach: 0', run: () => blocksStyle('margin-bottom', '0px') }, { label: 'Nach: 12 pt', run: () => blocksStyle('margin-bottom', '12px') }], { s: 1 }), CL('Schattierung', () => '#ffffff', shadeBlocks), M('rect', 'Rahmen', [{ label: 'Rahmen um Absatz', run: () => borderBlocks(true) }, { label: 'Rahmen entfernen', run: () => borderBlocks(false) }], { s: 1 }), M('text', 'Richtung', [{ label: 'Links nach rechts', run: () => dirBlocks('ltr') }, { label: 'Rechts nach links', run: () => dirBlocks('rtl') }], { s: 1 }), B('quote', 'Zitat', () => exec('formatBlock', 'blockquote'), { s: 1 })] },
    { label: 'Formatvorlagen', rows: 3, items: [...style, S('Erste Zeile', [['', 'Erste Zeile'], ['0px', 'Kein Einzug'], ['24px', '24 px'], ['48px', '48 px']], () => '', v => v !== '' && blocksStyle('text-indent', v), { w: 100 }), S('Zeichenabstand', [['', 'Zeichenabstand'], ['-.5px', 'Eng'], ['0px', 'Normal'], ['1px', 'Weit'], ['2px', 'Sehr weit']], () => '', v => v !== '' && selStyle('letter-spacing', v), { w: 118 })] },
    { label: 'Bearbeiten', rows: 3, items: [B('search', 'Suchen', findReplace, { s: 1, title: 'Suchen (Strg+H)' }), B('search', 'Ersetzen', findReplace, { s: 1 }), M('grid', 'Markieren', [{ label: 'Alles markieren', kbd: 'Strg+A', run: selectAll }, { label: 'Absatz markieren', run: () => { const b = blocksInSel()[0]; if (b) { const r = document.createRange(); r.selectNodeContents(b); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } } }], { s: 1 }), B('list', 'Sortieren', sortSel, { s: 1 })] },
  ] },
  { id: 'Einfügen', groups: [
    { label: 'Seiten', items: [B('page', 'Seitenumbruch', pageBreak), M('page', 'Umbrüche', [{ label: 'Seitenumbruch', run: pageBreak }, { label: 'Spaltenumbruch', run: colBreak }, { label: 'Zeilenumbruch', run: () => exec('insertLineBreak') }, { label: 'Trennlinie', run: () => exec('insertHorizontalRule') }])] },
    { label: 'Tabellen', items: [M('table', 'Tabelle', [{ label: 'Tabelle einfügen …', run: addTable }, '-', { label: '2 × 2', run: () => insertHTML(tbl(2, 2), 'Tabelle') }, { label: '3 × 3', run: () => insertHTML(tbl(3, 3), 'Tabelle') }, { label: '4 × 6', run: () => insertHTML(tbl(4, 6), 'Tabelle') }])] },
    { label: 'Illustrationen', items: [B('image', 'Bilder', addImage), B('pen', 'Formel', insertSymbolsFormula)] },
    { label: 'Links', items: [B('link', 'Link', addLink, { title: 'Link (Strg+K)' }), B('star', 'Textmarke', insertBookmark)] },
    { label: 'Inhaltsverzeichnis', items: [B('list', 'Inhaltsverzeichnis', insertTOC), B('clock', 'Aktualisieren', toggleTOCUpdate, { s: 1 }), B('trash', 'Entfernen', delTOC, { s: 1 })] },
    { label: 'Kommentare', items: [B('comment', 'Neuer Kommentar', addComment, { title: 'Kommentar (Strg+Alt+M)' })] },
    { label: 'Kopf- und Fußzeile', items: [B('page', 'Kopfzeile', () => $('#hdr').focus()), B('page', 'Fußzeile', () => $('#ftr').focus()), M('info', 'Seitenzahlen', [{ label: 'Seitenzahl in Fußzeile', run: () => { $('#ftr').innerText = ($('#ftr').innerText.replace(/ · Seite \{n\}$/, '') + ' · Seite {n}').trim(); meta.footer = $('#ftr').innerText; api.commit('Seitenzahl'); } }, { label: 'Seitenzahl entfernen', run: () => { $('#ftr').innerText = $('#ftr').innerText.replace(/ · Seite \{n\}$/, ''); meta.footer = $('#ftr').innerText; api.commit('Seitenzahl'); } }])] },
    { label: 'Symbole', items: [B('sparkle', 'Symbol', specialChars), M('clock', 'Datum und Zeit', [{ label: 'Datum (kurz)', run: () => exec('insertText', new Date().toLocaleDateString('de-DE')) }, { label: 'Datum (lang)', run: () => exec('insertText', new Date().toLocaleDateString('de-DE', { dateStyle: 'full' })) }, { label: 'Uhrzeit', run: () => exec('insertText', new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })) }, { label: 'Datum und Uhrzeit', run: () => exec('insertText', new Date().toLocaleString('de-DE')) }])] },
    { label: 'Bausteine', items: [M('comment', 'Kasten', [{ label: 'Hinweis (blau)', run: () => insertBox('info') }, { label: 'Achtung (orange)', run: () => insertBox('warn') }, { label: 'Erledigt (grün)', run: () => insertBox('ok') }]), B('code', 'Codeblock', () => exec('formatBlock', 'pre'))] },
  ] },
  { id: 'Layout', groups: [
    { label: 'Seite einrichten', items: [M('page', 'Seitenränder', [{ label: 'Schmal (10 mm)', run: () => pageSet({ margin: 10 }) }, { label: 'Mittel (20 mm)', run: () => pageSet({ margin: 20 }) }, { label: 'Normal (25 mm)', run: () => pageSet({ margin: 25 }) }, { label: 'Breit (35 mm)', run: () => pageSet({ margin: 35 }) }, '-', { label: 'Benutzerdefiniert …', run: pageSetup }]), M('page', 'Ausrichtung', [{ label: 'Hochformat', run: () => pageSet({ orient: 'p' }) }, { label: 'Querformat', run: () => pageSet({ orient: 'l' }) }]), M('page', 'Format', [{ label: 'A4', run: () => pageSet({ size: 'A4' }) }, { label: 'A5', run: () => pageSet({ size: 'A5' }) }, { label: 'US Letter', run: () => pageSet({ size: 'Letter' }) }]), M('table', 'Spalten', [{ label: 'Eine', run: () => columns(1) }, { label: 'Zwei', run: () => columns(2) }, { label: 'Drei', run: () => columns(3) }]), M('page', 'Umbrüche', [{ label: 'Seitenumbruch', run: pageBreak }, { label: 'Spaltenumbruch', run: colBreak }]), B('list', 'Zeilennummern', lineNums, { on: () => ed.classList.contains('lnum') })] },
    { label: 'Absatz', rows: 2, items: [NUM('Links (mm)', () => 0, v => blocksStyle('margin-left', v + 'mm'), 0, 100, 5, { w: 58 }), NUM('Rechts (mm)', () => 0, v => blocksStyle('margin-right', v + 'mm'), 0, 100, 5, { w: 58 }), NUM('Davor (pt)', () => 0, v => blocksStyle('margin-top', v + 'px'), 0, 96, 3, { w: 58 }), NUM('Danach (pt)', () => 8, v => blocksStyle('margin-bottom', v + 'px'), 0, 96, 3, { w: 58 })] },
    { label: 'Seitenhintergrund', items: [CL('Seitenfarbe', () => '#ffffff', v => { $('#sheet').style.background = v; meta.bg = v; api.commit('Seitenfarbe'); }), B('text', 'Wasserzeichen', async () => { const t = await ask('Wasserzeichen', 'Text (leer = entfernen)', meta.wm || ''); if (t == null) return; meta.wm = t; $('#sheet').dataset.wm = t; api.commit('Wasserzeichen'); }), B('text', 'Silbentrennung', () => { ed.style.hyphens = ed.style.hyphens === 'auto' ? '' : 'auto'; ed.lang = 'de'; api.commit('Silbentrennung'); }, { on: () => ed.style.hyphens === 'auto' })] },
  ] },
  { id: 'Verweise', groups: [
    { label: 'Inhaltsverzeichnis', rows: 3, items: [B('list', 'Inhaltsverzeichnis einfügen', insertTOC), B('clock', 'Verzeichnis aktualisieren', toggleTOCUpdate, { s: 1 }), B('trash', 'Verzeichnis entfernen', delTOC, { s: 1 }), B('list', 'Überschriften nummerieren', numberHeadings, { s: 1 })] },
    { label: 'Fußnoten', rows: 3, items: [B('comment', 'Fußnote einfügen', addFootnote, { title: 'Fußnote (Alt+Strg+F)' }), B('eye', 'Fußnoten anzeigen', showFootnotes, { s: 1 })] },
    { label: 'Zitate und Literaturverzeichnis', items: [B('quote', 'Zitat einfügen', addSource), B('list', 'Literaturverzeichnis', biblio)] },
    { label: 'Textmarken', items: [B('star', 'Textmarke', insertBookmark)] },
  ] },
  { id: 'Überprüfen', groups: [
    { label: 'Dokumentprüfung', items: [B('text', 'Rechtschreibung', () => { ed.spellcheck = !ed.spellcheck; toast(ed.spellcheck ? 'Rechtschreibprüfung an' : 'Rechtschreibprüfung aus'); }, { on: () => ed.spellcheck }), B('info', 'Wörter zählen', wordCount, { title: 'Wortanzahl (Strg+Umschalt+G)' }), S('Sprache', [['de', 'Deutsch'], ['en', 'Englisch'], ['fr', 'Französisch'], ['es', 'Spanisch'], ['it', 'Italienisch']], () => ed.lang || 'de', v => { ed.lang = v; ed.spellcheck = true; api.commit('Sprache'); }, { w: 100 })] },
    { label: 'Barrierefreiheit', items: [B('eye', 'Barrierefreiheit prüfen', a11yCheck)] },
    { label: 'Kommentare', rows: 3, items: [B('comment', 'Neuer Kommentar', addComment), B('back', 'Zurück', () => cmtStep(-1), { s: 1 }), B('front', 'Weiter', () => cmtStep(1), { s: 1 }), B('trash', 'Alle löschen', cmtDeleteAll, { s: 1 })] },
    { label: 'Verfolgen', items: [B('check', 'Änderungen verfolgen', toggleTrack, { on: () => !!meta.track, title: 'Änderungen nachverfolgen (Strg+Umschalt+E)' }), S('Markup', [['all', 'Markup: alle'], ['none', 'Markup: keins'], ['orig', 'Original']], () => document.body.dataset.markup || 'all', markup, { w: 118 })] },
    { label: 'Änderungen', rows: 3, items: [B('check', 'Alle annehmen', () => resolveAll(true), { s: 1 }), B('x', 'Alle ablehnen', () => resolveAll(false), { s: 1 }), B('back', 'Vorherige', () => chgStep(-1), { s: 1 }), B('front', 'Nächste', () => chgStep(1), { s: 1 })] },
    { label: 'Bearbeiten', items: [B('search', 'Suchen', findReplace), B('trash', 'Leere Absätze löschen', removeEmpty)] },
  ] },
  { id: 'Ansicht', groups: [
    { label: 'Dokumentansichten', items: [B('page', 'Seiten', () => document.body.classList.remove('readmode', 'focusmode'), { on: () => !document.body.classList.contains('readmode') && !document.body.classList.contains('focusmode') }), B('eye', 'Leseansicht', () => { document.body.classList.remove('focusmode'); document.body.classList.toggle('readmode'); }, { on: () => document.body.classList.contains('readmode') }), B('eye', 'Fokus', () => { document.body.classList.remove('readmode'); document.body.classList.toggle('focusmode'); }, { on: () => document.body.classList.contains('focusmode') })] },
    { label: 'Zoom', items: [B('zoomin', 'Zoomen', () => setZoom(Math.min(3, (meta.zoom || 1) + .1))), S('Zoom', [['.5', '50 %'], ['.75', '75 %'], ['1', '100 %'], ['1.25', '125 %'], ['1.5', '150 %'], ['2', '200 %']], () => String(meta.zoom || 1), v => setZoom(+v), { w: 84 }), B('zoomout', 'Verkleinern', () => setZoom(Math.max(.4, (meta.zoom || 1) - .1)), { s: 1 })] },
    { label: 'Anzeigen', items: [B('ruler', 'Lineal', toggleRuler, { on: () => $('#sheet')?.classList.contains('ruler') }), B('list', 'Navigation', () => $('#nav').classList.toggle('hide'), { on: () => !$('#nav').classList.contains('hide') }), B('page', 'Kopf- und Fußzeile', () => { $('#hdr').focus(); }), B('comment', 'Fußnoten', showFootnotes), B('eye', 'Formatierungszeichen', showMarks, { on: () => document.body.classList.contains('marks') })] },
    { label: 'Dunkler Modus', items: [B('sun', 'Dunkle Seite', toggleDark, { on: () => $('#sheet')?.classList.contains('darkpage') })] },
  ] },
  ];
};
const tbl = (c, r) => `<table><tbody>${Array.from({ length: r }, (_, i) => `<tr>${Array.from({ length: c }, () => i ? '<td><br></td>' : '<th><br></th>').join('')}</tr>`).join('')}</tbody></table><p><br></p>`;

createApp({
  id: 'opendocs', ribbon: docsRibbon, name: 'OpenDocs', icon: '../../shared/icons/OpenDocs.svg', accent: '#2f6fec', sampleName: 'Projektnotiz Lagerumzug',
  tagline: 'Texte schreiben, gliedern und als DOCX, ODT oder PDF weitergeben.',
  empty: () => ({ html: '<h1><br></h1><p><br></p>', font: '' }), sample: () => ({ html: SAMPLE, font: '', meta: { header: 'Lager GmbH · Projektnotiz', footer: 'Vertraulich · Stand 19.12.2026', page: { size: 'A4', orient: 'p', margin: 25 }, comments: [{ id: 'c1', text: 'Bitte noch die Ansprechpartner ergänzen.', author: 'Lea', date: Date.now(), replies: [] }], track: false, zoom: 1 } }),
  mount, load(d) { ed.innerHTML = keepRich(d.html); ed.style.fontFamily = d.font || ''; $('#font').value = d.font || ''; meta = { header: '', footer: '', page: { size: 'A4', orient: 'p', margin: 25 }, comments: [], track: false, zoom: 1, ...(d.meta || {}) }; applyPage(); refresh(); }, get: () => ({ html: ed.innerHTML, font: ed.style.fontFamily.replace(/"/g, ''), meta }),
  imports: [
    { label: 'Word-Dokument (.docx)', accept: '.docx', run: async f => ({ html: await fromDocx(await readBuf(f)), font: '' }) },
    { label: 'Markdown (.md)', accept: '.md,.markdown', run: async f => ({ html: mdToHtml(await readText(f)), font: '' }) },
    { label: 'HTML (.html)', accept: '.html,.htm', run: async f => { const d = new DOMParser().parseFromString(await readText(f), 'text/html'); return { html: sanitize(d.body.innerHTML), font: '' }; } },
    { label: 'Text (.txt)', accept: '.txt', run: async f => ({ html: (await readText(f)).split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join(''), font: '' }) },
  ],
  exports: [
    { label: 'Word (.docx)', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', run: (d, n) => toDocx(d.html, n) },
    { label: 'PDF (.pdf)', ext: 'pdf', mime: 'application/pdf', run: (d, n) => { const r = document.createElement('div'); r.innerHTML = d.html; r.style.cssText = 'position:fixed;left:-9999px;width:700px'; document.body.appendChild(r); const b = htmlToPdf(r); r.remove(); void n; return b; } },
    { label: 'OpenDocument (.odt)', ext: 'odt', mime: 'application/vnd.oasis.opendocument.text', run: (d, n) => toOdt(d.html, n) },
    { label: 'Markdown (.md)', ext: 'md', mime: 'text/markdown', run: d => htmlToMd(d.html) },
    { label: 'Webseite (.html)', ext: 'html', mime: 'text/html', run: (d, n) => `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(n)}</title><style>body{font:16px/1.6 ${d.font || 'system-ui'};max-width:760px;margin:40px auto;padding:0 16px}table{border-collapse:collapse}td{border:1px solid #bbb;padding:4px 8px}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:14px;color:#555}</style></head><body>${d.html}</body></html>` },
    { label: 'Nur Text (.txt)', ext: 'txt', mime: 'text/plain', run: d => { const r = document.createElement('div'); r.innerHTML = d.html; return r.innerText; } },
  ],
});
