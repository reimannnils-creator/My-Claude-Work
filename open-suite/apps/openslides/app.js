// OpenSlides · Präsentationen: Folienliste, Layouts, Text/Formen/Bilder verschieben und skalieren, Präsentieren (F5); Export PPTX/PDF/PNG/JSON.
import { createApp, $, $$, esc, ic, uid, zip, xml, readText, readURL, pickFile, toast, mod, clone, menu } from '../../shared/core.js';
import { PDF } from '../../shared/pdf.js';

const SW = 960, SH = 540;
let multi = new Set();
let deck, cur = 0, selId = null, api, stage, list, props, scale = 1;
const THEMES = { hell: { bg: '#ffffff', ink: '#1d1f24', accent: '#ea6a1c', sub: '#5b5f66' }, nacht: { bg: '#15171c', ink: '#f3f3f1', accent: '#ff8a3d', sub: '#a7abb3' }, papier: { bg: '#f6f1e7', ink: '#2a261f', accent: '#b4532a', sub: '#6d6558' } };
const th = () => THEMES[deck.theme] || THEMES.hell;
const T = (text, x, y, w, h, o = {}) => ({ id: uid(), type: 'text', x, y, w, h, text, size: o.size || 24, bold: !!o.bold, color: o.color || '', align: o.align || 'left' });
const LAYOUTS = {
  title: () => [T('Titel der Präsentation', 80, 180, 800, 110, { size: 54, bold: true }), T('Untertitel oder Name', 80, 300, 800, 60, { size: 26, color: 'sub' })],
  content: () => [T('Folientitel', 60, 40, 840, 80, { size: 38, bold: true }), T('• Erster Punkt\n• Zweiter Punkt\n• Dritter Punkt', 60, 140, 840, 340, { size: 26 })],
  two: () => [T('Vergleich', 60, 40, 840, 80, { size: 38, bold: true }), T('Links\n• Punkt', 60, 140, 400, 340, { size: 24 }), T('Rechts\n• Punkt', 500, 140, 400, 340, { size: 24 })],
  section: () => [T('Abschnitt', 80, 210, 800, 120, { size: 60, bold: true, color: 'accent' })],
  blank: () => [],
};
const color = (c) => c === 'sub' ? th().sub : c === 'accent' ? th().accent : c || th().ink;
const slide = () => deck.slides[cur];
const elById = id => slide().els.find(e => e.id === id);

function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools">
    <button class="tb" id="addslide" title="Neue Folie (Strg+M)">${ic('plus')} Folie</button>
    <select class="inp" id="layout" style="width:150px" aria-label="Layout"><option value="title">Titelfolie</option><option value="content" selected>Titel und Inhalt</option><option value="two">Zwei Spalten</option><option value="section">Abschnitt</option><option value="blank">Leer</option></select>
    <span class="sep"></span>
    <button class="tb" id="addtext" title="Textfeld">${ic('text')}</button><button class="tb" id="addrect" title="Rechteck">${ic('rect')}</button><button class="tb" id="addell" title="Ellipse">${ic('ellipse')}</button><button class="tb" id="addimg" title="Bild">${ic('image')}</button><button class="tb" id="addtbl" title="Tabelle">${ic('table')}</button>
    <span class="sep"></span><button class="tb" id="front" title="Nach vorn">${ic('front')}</button><button class="tb" id="back" title="Nach hinten">${ic('back')}</button><button class="tb" id="del" title="Löschen (Entf)">${ic('trash')}</button><button class="tb" id="malign">Anordnen ▾</button>
    <span class="sep"></span><select class="inp" id="trans" title="Übergang dieser Folie" style="width:124px"><option value="">Kein Übergang</option><option value="fade">Verblassen</option><option value="push">Schieben</option><option value="wipe">Wischen</option><option value="zoom">Zoom</option><option value="morph">Morphen</option></select>
    <span class="sep"></span><select class="inp" id="theme" style="width:120px" aria-label="Design"><option value="hell">Design: Hell</option><option value="nacht">Design: Nacht</option><option value="papier">Design: Papier</option></select>
    <span style="flex:1"></span><button class="os-btn" id="present">${ic('play')} Präsentieren <span class="kbd">F5</span></button><button class="os-btn" id="presenter" title="Referentenansicht (Alt+F5)">Referent</button>
  </div>
  <div class="os-main"><aside class="side left thumbs" id="list" aria-label="Folien"></aside>
    <div class="canvas" id="wrap"><div id="stage" class="stage"></div><textarea id="notes" class="notes" placeholder="Notizen zur Folie"></textarea></div>
    <aside class="side" id="props"></aside></div>`;
  stage = $('#stage'); list = $('#list'); props = $('#props');
  $('#addslide').onclick = () => addSlide($('#layout').value);
  $('#addtext').onclick = () => addEl(T('Text', 380, 230, 220, 70, { size: 28 }));
  $('#addrect').onclick = () => addEl({ id: uid(), type: 'rect', x: 380, y: 200, w: 200, h: 140, fill: 'accent', radius: 8 });
  $('#addell').onclick = () => addEl({ id: uid(), type: 'ellipse', x: 400, y: 200, w: 160, h: 160, fill: 'accent' });
  $('#addimg').onclick = async () => { const f = await pickFile('image/*'); if (!f) return; const src = await readURL(f); const im = new Image(); im.onload = () => { const r = Math.min(600 / im.width, 400 / im.height, 1); addEl({ id: uid(), type: 'image', x: 480 - im.width * r / 2, y: 270 - im.height * r / 2, w: im.width * r, h: im.height * r, src }); }; im.src = src; };
  $('#front').onclick = () => reorder(1); $('#back').onclick = () => reorder(-1); $('#del').onclick = delSel;
  $('#theme').onchange = e => { deck.theme = e.target.value; api.commit('Design'); render(); };
  $('#present').onclick = () => present(0); $('#presenter').onclick = () => present(cur, true);
  $('#addtbl').onclick = () => addEl({ id: uid(), type: 'table', x: 120, y: 150, w: 720, h: 260, rows: [['Spalte 1', 'Spalte 2', 'Spalte 3'], ['', '', ''], ['', '', '']], size: 20 });
  $('#trans').onchange = e => { slide().trans = e.target.value; api.commit('Übergang'); toast(e.target.value ? 'Übergang gesetzt (gilt beim Wechsel auf diese Folie)' : 'Kein Übergang'); };
  menu($('#malign'), [{ label: 'Links ausrichten', run: () => alignEls('l') }, { label: 'Horizontal zentrieren', run: () => alignEls('c') }, { label: 'Rechts ausrichten', run: () => alignEls('r') }, { label: 'Oben ausrichten', run: () => alignEls('t') }, { label: 'Vertikal zentrieren', run: () => alignEls('m') }, { label: 'Unten ausrichten', run: () => alignEls('b') }, '-', { label: 'Horizontal verteilen', run: () => alignEls('dh') }, { label: 'Vertikal verteilen', run: () => alignEls('dv') }, '-', { label: 'Gruppieren', kbd: 'Strg+G', run: () => groupEls(true) }, { label: 'Gruppierung aufheben', kbd: 'Umschalt+Strg+G', run: () => groupEls(false) }, { label: 'Auswahlbereich …', run: selectionPane }]);
  $('#notes').oninput = e => { slide().notes = e.target.value; api.typing(); };
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('dblclick', e => { const n = e.target.closest('[data-id]'); const el = n && elById(n.dataset.id); if (el?.type === 'text') editText(n, el); });
  document.addEventListener('keydown', e => {
    if (!document.body.dataset.doc || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable || $('.present')) return;
    if (e.key === 'F5') { e.preventDefault(); present(e.shiftKey ? cur : 0, e.altKey); }
    if (mod(e) && e.key.toLowerCase() === 'g') { e.preventDefault(); groupEls(!e.shiftKey); }
    if (mod(e) && e.key.toLowerCase() === 'm') { e.preventDefault(); addSlide('content'); }
    if (mod(e) && e.key.toLowerCase() === 'd' && selId) { e.preventDefault(); const c = { ...clone(elById(selId)), id: uid() }; c.x += 20; c.y += 20; addEl(c); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selId) { e.preventDefault(); delSel(); }
    if (e.key.startsWith('Arrow') && selId) { e.preventDefault(); const el = elById(selId), d = e.shiftKey ? 10 : 1; if (e.key === 'ArrowLeft') el.x -= d; if (e.key === 'ArrowRight') el.x += d; if (e.key === 'ArrowUp') el.y -= d; if (e.key === 'ArrowDown') el.y += d; api.commit('Verschieben'); renderStage(); }
    if (!selId && (e.key === 'PageDown' || e.key === 'ArrowDown') && cur < deck.slides.length - 1) { cur++; render(); }
    if (!selId && (e.key === 'PageUp' || e.key === 'ArrowUp') && cur > 0) { cur--; render(); }
    if (e.key === 'Escape') { selId = null; renderStage(); renderProps(); }
  });
  new ResizeObserver(fit).observe($('#wrap'));
}
function fit() { const w = $('#wrap'); if (!w) return; const cs = getComputedStyle(w); const iw = w.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ih = w.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); scale = Math.min(iw / SW, (ih - 96) / SH); scale = Math.max(.2, scale); stage.style.transform = `scale(${scale})`; stage.style.marginBottom = `${SH * scale - SH}px`; stage.style.marginRight = `${SW * scale - SW}px`; }
function elHTML(el, t) {
  const st = `left:${el.x}px;top:${el.y}px;width:${el.w}px;height:${el.h}px;`;
  if (el.type === 'text') return `<div class="el text${el.anim ? ' anim' : ''}" data-id="${el.id}" style="${st}font-size:${el.size}px;font-weight:${el.bold ? 700 : 400};color:${color(el.color)};text-align:${el.align}">${esc(el.text).replace(/\n/g, '<br>')}</div>`;
  if (el.type === 'rect') return `<div class="el" data-id="${el.id}" style="${st}background:${color(el.fill)};border-radius:${el.radius || 0}px"></div>`;
  if (el.type === 'ellipse') return `<div class="el" data-id="${el.id}" style="${st}background:${color(el.fill)};border-radius:50%"></div>`;
  if (el.type === 'image') { const c = el.crop || [0, 0, 0, 0]; return `<div class="el imgwrap" data-id="${el.id}" style="${st}overflow:hidden"><img src="${esc(el.src)}" draggable="false" alt="${esc(el.alt || '')}" style="position:absolute;left:${-c[3] / (100 - c[1] - c[3]) * 100}%;top:${-c[0] / (100 - c[0] - c[2]) * 100}%;width:${100 / (100 - c[1] - c[3]) * 100}%;height:${100 / (100 - c[0] - c[2]) * 100}%"></div>`; }
  if (el.type === 'table') return `<div class="el" data-id="${el.id}" style="${st}"><table class="stbl" style="font-size:${el.size}px">${el.rows.map((r, i) => `<tr>${r.map(c => i ? `<td>${esc(c)}</td>` : `<th style="background:${color('accent')}">${esc(c)}</th>`).join('')}</tr>`).join('')}</table></div>`;
  void t; return '';
}
function slideHTML(s) { return `<div class="slidebg" style="background:${th().bg}"></div>` + s.els.map(e => elHTML(e)).join(''); }
function render() { renderList(); renderStage(); renderProps(); $('#theme').value = deck.theme; $('#trans').value = slide().trans || ''; $('#notes').value = slide().notes || ''; fit(); }
function renderStage() {
  stage.innerHTML = slideHTML(slide());
  const n = selId && stage.querySelector(`[data-id="${selId}"]`); if (n) { n.classList.add('selected'); const h = document.createElement('div'); h.className = 'handle'; h.dataset.handle = selId; n.appendChild ? (n.tagName === 'IMG' ? stage.appendChild(Object.assign(h, { style: `left:${elById(selId).x + elById(selId).w - 6}px;top:${elById(selId).y + elById(selId).h - 6}px` })) : n.appendChild(h)) : 0; }
  multi.forEach(id => stage.querySelector(`[data-id="${id}"]`)?.classList.add('selected'));
  renderThumb(cur);
}
function renderList() {
  list.innerHTML = deck.slides.map((s, i) => `<div class="thumb${i === cur ? ' on' : ''}" data-i="${i}" draggable="true"><span>${i + 1}</span><div class="mini"><div class="mstage" style="background:${th().bg}">${slideHTML(s)}</div></div></div>`).join('');
  $$('.thumb', list).forEach(t => {
    t.onclick = () => { cur = +t.dataset.i; selId = null; render(); };
    t.ondragstart = e => e.dataTransfer.setData('text/slide', t.dataset.i);
    t.ondragover = e => e.preventDefault();
    t.ondrop = e => { e.preventDefault(); const from = +e.dataTransfer.getData('text/slide'), to = +t.dataset.i; if (isNaN(from) || from === to) return; const [s] = deck.slides.splice(from, 1); deck.slides.splice(to, 0, s); cur = to; api.commit('Folie verschieben'); render(); };
    t.oncontextmenu = e => { e.preventDefault(); slideMenu(+t.dataset.i); };
  });
}
function renderThumb(i) { const m = list.querySelector(`.thumb[data-i="${i}"] .mstage`); if (m) m.innerHTML = slideHTML(deck.slides[i]); }
async function slideMenu(i) {
  const { dialog } = await import('../../shared/core.js');
  const v = await dialog({ title: `Folie ${i + 1}`, body: '<p class="mute">Was soll mit der Folie geschehen?</p>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Duplizieren', value: 'dup' }, { label: 'Löschen', value: 'del' }] });
  if (v === 'dup') { const c = clone(deck.slides[i]); c.els.forEach(e => e.id = uid()); deck.slides.splice(i + 1, 0, c); cur = i + 1; }
  else if (v === 'del' && deck.slides.length > 1) { deck.slides.splice(i, 1); cur = Math.min(cur, deck.slides.length - 1); } else return;
  api.commit('Folie'); render();
}
function renderProps() {
  const el = selId && elById(selId);
  if (!el) { props.innerHTML = `<h3>Folie ${cur + 1} von ${deck.slides.length}</h3><p class="mute">Element anklicken zum Bearbeiten, doppelklicken für Text. Rechtsklick auf eine Miniatur zum Duplizieren oder Löschen. Miniaturen lassen sich ziehen.</p><h3>Tastatur</h3><p class="mute">F5 präsentieren · Umschalt+F5 ab dieser Folie · Strg+M neue Folie · Strg+D duplizieren · Pfeiltasten verschieben</p>`; return; }
  const f = (k, l, type = 'number', extra = '') => `<div class="field"><label>${l}</label><input type="${type}" data-k="${k}" value="${esc(el[k] ?? '')}" ${extra}></div>`;
  props.innerHTML = `<h3>${{ text: 'Textfeld', rect: 'Rechteck', ellipse: 'Ellipse', image: 'Bild' }[el.type]}</h3>${f('x', 'X')}${f('y', 'Y')}${f('w', 'Breite')}${f('h', 'Höhe')}` +
    (el.type === 'text' ? `${f('size', 'Größe', 'number', 'min="8" max="200"')}<div class="field"><label>Farbe</label><select data-k="color"><option value="">Text</option><option value="sub">Gedämpft</option><option value="accent">Akzent</option></select></div><div class="field"><label>Ausrichtung</label><select data-k="align"><option value="left">Links</option><option value="center">Mitte</option><option value="right">Rechts</option></select></div><div class="field"><label>Fett</label><input type="checkbox" data-k="bold" ${el.bold ? 'checked' : ''}></div><div class="field" style="grid-template-columns:1fr"><textarea data-k="text" rows="5" class="inp" style="height:auto">${esc(el.text)}</textarea></div>` : '') +
    (el.type === 'image' ? `<div class="field"><label>Alt-Text</label><input data-k="alt" value="${esc(el.alt || '')}"></div><h3>Zuschneiden (%)</h3><div class="field"><label>Oben / Unten</label><span style="display:flex;gap:4px"><input type="number" min="0" max="45" data-crop="0" value="${(el.crop || [])[0] || 0}"><input type="number" min="0" max="45" data-crop="2" value="${(el.crop || [])[2] || 0}"></span></div><div class="field"><label>Links / Rechts</label><span style="display:flex;gap:4px"><input type="number" min="0" max="45" data-crop="3" value="${(el.crop || [])[3] || 0}"><input type="number" min="0" max="45" data-crop="1" value="${(el.crop || [])[1] || 0}"></span></div>` : '') +
    (el.type === 'table' ? `<h3>Tabelle</h3><textarea class="inp" id="tbltxt" rows="6" style="height:auto;font-family:var(--mono)">${esc(el.rows.map(r => r.join(' | ')).join('\n'))}</textarea><p class="mute">Eine Zeile pro Tabellenzeile, Spalten mit | trennen.</p>${''}<div class="field"><label>Schriftgröße</label><input type="number" data-k="size" value="${el.size}"></div>` : '') +
    `<h3>Animation</h3><div class="field"><label>Eingang</label><select data-k="anim"><option value="">Keine</option><option value="fade">Einblenden</option><option value="fly">Hereinfliegen</option><option value="zoom">Zoom</option><option value="wipe">Wischen</option></select></div><div class="field"><label>Reihenfolge</label><input type="number" data-k="order" min="1" value="${el.order || 1}"></div><div class="field"><label>Name (Morphen)</label><input data-k="name" value="${esc(el.name || '')}" placeholder="gleicher Name = Morph-Partner"></div>` +
    (el.type === 'rect' || el.type === 'ellipse' ? `<div class="field"><label>Füllung</label><select data-k="fill"><option value="accent">Akzent</option><option value="">Text</option><option value="sub">Gedämpft</option><option value="#ffffff">Weiß</option><option value="#e8eef9">Hellblau</option></select></div>` : '');
  $$('[data-crop]', props).forEach(i => i.onchange = () => { el.crop ||= [0, 0, 0, 0]; el.crop[+i.dataset.crop] = Math.max(0, Math.min(45, +i.value)); api.commit('Zuschneiden'); renderStage(); });
  $('#tbltxt', props)?.addEventListener('change', e => { el.rows = e.target.value.split('\n').filter(Boolean).map(l => l.split('|').map(x => x.trim())); api.commit('Tabelle'); renderStage(); });
  $$('[data-k]', props).forEach(i => { if (i.tagName === 'SELECT') i.value = el[i.dataset.k] ?? ''; i.oninput = () => { const k = i.dataset.k; el[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value; api.typing(); renderStage(); }; });
}
function addSlide(layout) { deck.slides.splice(cur + 1, 0, { id: uid(), els: LAYOUTS[layout](), notes: '' }); cur++; selId = null; api.commit('Neue Folie'); render(); }
function addEl(el) { slide().els.push(el); selId = el.id; api.commit('Einfügen'); renderStage(); renderProps(); }
function delSel() { slide().els = slide().els.filter(e => e.id !== selId); selId = null; api.commit('Löschen'); renderStage(); renderProps(); }
function reorder(d) { const a = slide().els, i = a.findIndex(e => e.id === selId); if (i < 0) return; const j = d > 0 ? a.length - 1 : 0; const [e] = a.splice(i, 1); a.splice(j, 0, e); api.commit('Reihenfolge'); renderStage(); }
function onDown(e) {
  if (e.target.isContentEditable) return;
  const h = e.target.closest('[data-handle]'); const n = e.target.closest('[data-id]');
  if (!n && !h) { selId = null; multi.clear(); renderStage(); renderProps(); return; }
  const el = elById(h ? h.dataset.handle : n.dataset.id); if (e.shiftKey) { multi.has(el.id) ? multi.delete(el.id) : multi.add(el.id); if (selId) multi.add(selId); } else if (!multi.has(el.id)) multi = new Set([el.id]); if (el.group && !e.altKey) slide().els.filter(x => x.group === el.group).forEach(x => multi.add(x.id)); selId = el.id; renderStage(); renderProps();
  const others = [...multi].filter(id => id !== el.id).map(elById).filter(Boolean).map(x => ({ x, ox: x.x, oy: x.y }));
  const sx = e.clientX, sy = e.clientY, o = { ...el }; let moved = false;
  const mv = ev => { const dx = (ev.clientX - sx) / scale, dy = (ev.clientY - sy) / scale; moved = true;
    if (h) { el.w = Math.max(20, Math.round(o.w + dx)); el.h = Math.max(20, Math.round(o.h + dy)); if (ev.shiftKey && el.type !== 'text') el.h = Math.round(el.w * o.h / o.w); }
    else { el.x = Math.round(o.x + dx); el.y = Math.round(o.y + dy); const snap = [0, SW / 2 - el.w / 2, SW - el.w]; for (const s of snap) if (Math.abs(el.x - s) < 6) el.x = s; others.forEach(q => { q.x.x = q.ox + (el.x - o.x); q.x.y = q.oy + (el.y - o.y); const nd = stage.querySelector(`[data-id="${q.x.id}"]`); if (nd) Object.assign(nd.style, { left: q.x.x + 'px', top: q.x.y + 'px' }); }); }
    const node = stage.querySelector(`[data-id="${el.id}"]`); Object.assign(node.style, { left: el.x + 'px', top: el.y + 'px', width: el.w + 'px', height: el.h + 'px' }); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved) { api.commit(h ? 'Größe' : 'Verschieben'); renderStage(); renderProps(); } };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
function editText(node, el) {
  node.contentEditable = 'true'; node.focus(); document.getSelection().selectAllChildren(node);
  node.onblur = () => { node.contentEditable = 'false'; el.text = node.innerText.replace(/\n$/, ''); api.commit('Text'); renderStage(); renderProps(); };
  node.onkeydown = ev => { if (ev.key === 'Escape') node.blur(); ev.stopPropagation(); };
}
function alignEls(k) { const s = [...multi].map(elById).filter(Boolean); if (s.length < 2) { if (s.length === 1) { const e = s[0]; if (k === 'l') e.x = 0; if (k === 'c') e.x = (SW - e.w) / 2; if (k === 'r') e.x = SW - e.w; if (k === 't') e.y = 0; if (k === 'm') e.y = (SH - e.h) / 2; if (k === 'b') e.y = SH - e.h; api.commit('Ausrichten'); return renderStage(); } return toast('Elemente mit Umschalt+Klick auswählen'); }
  const x0 = Math.min(...s.map(e => e.x)), y0 = Math.min(...s.map(e => e.y)), x1 = Math.max(...s.map(e => e.x + e.w)), y1 = Math.max(...s.map(e => e.y + e.h));
  if (k === 'dh' || k === 'dv') { const K = k === 'dh' ? 'x' : 'y', L = k === 'dh' ? 'w' : 'h'; s.sort((a, b) => a[K] - b[K]); const tot = s.reduce((n, e) => n + e[L], 0), gap = ((k === 'dh' ? x1 - x0 : y1 - y0) - tot) / (s.length - 1); let pos = k === 'dh' ? x0 : y0; s.forEach(e => { e[K] = Math.round(pos); pos += e[L] + gap; }); }
  else s.forEach(e => { if (k === 'l') e.x = x0; if (k === 'c') e.x = Math.round((x0 + x1) / 2 - e.w / 2); if (k === 'r') e.x = x1 - e.w; if (k === 't') e.y = y0; if (k === 'm') e.y = Math.round((y0 + y1) / 2 - e.h / 2); if (k === 'b') e.y = y1 - e.h; });
  api.commit('Ausrichten'); renderStage(); }
function groupEls(on) { const s = [...multi].map(elById).filter(Boolean); if (on && s.length < 2) return toast('Mindestens zwei Elemente auswählen'); const g = on ? uid() : null; s.forEach(e => e.group = g); api.commit(on ? 'Gruppieren' : 'Gruppierung aufheben'); toast(on ? `${s.length} Elemente gruppiert` : 'Gruppierung aufgehoben'); }
async function selectionPane() { const { dialog } = await import('../../shared/core.js'); const names = { text: 'Text', rect: 'Rechteck', ellipse: 'Ellipse', image: 'Bild', table: 'Tabelle' }; await dialog({ title: 'Auswahlbereich', body: `<div class="os-list">${[...slide().els].reverse().map(e => `<button data-pick="${e.id}"><span>${esc(e.name || names[e.type])}${e.type === 'text' ? ' · ' + esc(e.text.slice(0, 24)) : ''}</span><small class="mute">${e.anim ? 'Animation ' + (e.order || 1) : ''}${e.hidden ? ' ausgeblendet' : ''}</small></button>`).join('')}</div>`, actions: [{ label: 'Schließen', value: null }] }); }
document.addEventListener('click', e => { const b = e.target.closest?.('[data-pick]'); if (!b) return; selId = b.dataset.pick; multi = new Set([selId]); $('.os-dlg')?.remove(); renderStage(); renderProps(); });
// Präsentation: Übergänge (fade, push, wipe, zoom, morph), Animationen in Klickreihenfolge, Referentenansicht
function present(start, presenter = false) {
  let i = start, step = 0; const ov = document.createElement('div'); ov.className = 'present' + (presenter ? ' presenter' : ''); ov.tabIndex = 0; document.body.appendChild(ov); const t0 = Date.now(); let timer;
  const steps = s => [...new Set(s.els.filter(e => e.anim).map(e => e.order || 1))].sort((a, b) => a - b);
  const stageHTML = (s, k, upto) => `<div class="pstage" style="transform:scale(${k})">${`<div class="slidebg" style="background:${th().bg}"></div>` + s.els.map(e => { const hidden = e.anim && (e.order || 1) > upto; return elHTML(e).replace('class="el', `class="el${hidden ? ' pre-' + e.anim : ''}`); }).join('')}</div>`;
  const show = (dir = 0) => {
    const s = deck.slides[i], st = steps(s), upto = st[step - 1] ?? 0;
    if (presenter) { const k = Math.min((innerWidth * .62) / SW, (innerHeight * .7) / SH), k2 = Math.min((innerWidth * .3) / SW, 200 / SH); const nx = deck.slides[i + 1];
      ov.innerHTML = `<div class="pr-main">${stageHTML(s, k, upto)}</div><aside class="pr-side"><div class="pr-time" id="prt"></div><div class="pr-next"><small>Als Nächstes</small>${nx ? `<div class="pr-nx" style="width:${SW * k2}px;height:${SH * k2}px">${stageHTML(nx, k2, 99)}</div>` : '<p>Ende der Präsentation</p>'}</div><div class="pr-notes"><small>Notizen</small><p>${esc(s.notes || '–').replace(/\n/g, '<br>')}</p></div><div class="pr-ctl">Folie ${i + 1} / ${deck.slides.length}${st.length ? ` · Animation ${step}/${st.length}` : ''} · Esc beendet</div></aside>`;
      const tick = () => { const t = Math.floor((Date.now() - t0) / 1000); const el = $('#prt', ov); if (el) el.textContent = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }; tick(); clearInterval(timer); timer = setInterval(tick, 1000); return; }
    const k = Math.min(innerWidth / SW, innerHeight / SH); const prev = ov.querySelector('.pstage'); const html = stageHTML(s, k, upto); const tr = dir > 0 && step === 0 ? s.trans : '';
    if (tr === 'morph' && prev) { const old = new Map([...prev.querySelectorAll('[data-id]')].map(n => [elByIdIn(deck.slides[i - 1], n.dataset.id)?.name, n])); ov.insertAdjacentHTML('beforeend', html); const next = ov.lastElementChild; next.querySelectorAll('[data-id]').forEach(n => { const e = elByIdIn(s, n.dataset.id); const o = e?.name && old.get(e.name); if (!o) { n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: 'ease-out' }); return; } const a = o.getBoundingClientRect(), b = n.getBoundingClientRect(); n.animate([{ transform: `translate(${(a.left - b.left) / k}px,${(a.top - b.top) / k}px) scale(${a.width / b.width},${a.height / b.height})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' }); }); prev.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500 }).onfinish = () => prev.remove(); }
    else if (tr && prev) { ov.insertAdjacentHTML('beforeend', html); const next = ov.lastElementChild; const K = { fade: [[{ opacity: 0 }, { opacity: 1 }]], push: [[{ transform: `translateX(100vw) scale(${k})` }, { transform: `scale(${k})` }]], wipe: [[{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }]], zoom: [[{ transform: `scale(${k * .6})`, opacity: 0 }, { transform: `scale(${k})`, opacity: 1 }]] }[tr]; next.animate(K[0], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => prev.remove(); if (tr === 'push') prev.animate([{ transform: `scale(${k})` }, { transform: `translateX(-100vw) scale(${k})` }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    else { ov.innerHTML = html; }
    ov.querySelectorAll('.pinfo').forEach(x => x.remove()); ov.insertAdjacentHTML('beforeend', `<div class="pinfo">${i + 1} / ${deck.slides.length} · P Referentenansicht · Esc beendet</div>`);
    if (step > 0) { const order = st[step - 1]; ov.querySelectorAll('.pstage:last-of-type [data-id]').forEach(n => { const e = elByIdIn(s, n.dataset.id); if (e?.anim && (e.order || 1) === order) { const kf = { fade: [{ opacity: 0 }, { opacity: 1 }], fly: [{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], zoom: [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], wipe: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }] }[e.anim]; n.animate(kf, { duration: 500, easing: 'cubic-bezier(.2,.8,.2,1)' }); } }); } };
  const fwd = () => { const st = steps(deck.slides[i]); if (step < st.length) { step++; show(0); } else if (i < deck.slides.length - 1) { i++; step = 0; show(1); } };
  const back = () => { if (step > 0) { step--; show(0); } else if (i > 0) { i--; step = steps(deck.slides[i]).length; show(0); } };
  const key = e => { e.preventDefault(); e.stopPropagation(); if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(e.key)) fwd(); else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(e.key) && !(e.key === 'p' && false)) { if (e.key === 'p') { presenter = !presenter; ov.classList.toggle('presenter', presenter); ov.innerHTML = ''; show(0); } else back(); } else if (e.key === 'P') { presenter = !presenter; ov.classList.toggle('presenter', presenter); ov.innerHTML = ''; show(0); } else if (e.key === 'Home') { i = 0; step = 0; show(0); } else if (e.key === 'End') { i = deck.slides.length - 1; step = 0; show(0); } else if (e.key === 'b' || e.key === '.') { ov.classList.toggle('black'); } else if (e.key === 'w' || e.key === ',') { ov.classList.toggle('white'); } else if (e.key === 'Escape') end(); };
  const end = () => { clearInterval(timer); document.removeEventListener('keydown', key, true); ov.remove(); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); cur = i; render(); };
  ov.onclick = e => { if (e.target.closest('.pr-side')) return; fwd(); };
  document.addEventListener('keydown', key, true); show(0); ov.requestFullscreen?.().catch(() => {}); addEventListener('resize', () => show(0), { once: true });
}
const elByIdIn = (s, id) => s?.els.find(e => e.id === id);
// ---------- Zeichnen auf Canvas (PNG/PDF) ----------
async function drawSlide(s, w = 1920) {
  const k = w / SW, c = document.createElement('canvas'); c.width = w; c.height = Math.round(SH * k); const g = c.getContext('2d'); g.scale(k, k);
  g.fillStyle = th().bg; g.fillRect(0, 0, SW, SH);
  for (const el of s.els) {
    if (el.type === 'rect') { g.fillStyle = color(el.fill); g.beginPath(); g.roundRect(el.x, el.y, el.w, el.h, el.radius || 0); g.fill(); }
    else if (el.type === 'ellipse') { g.fillStyle = color(el.fill); g.beginPath(); g.ellipse(el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2, 0, 0, 7); g.fill(); }
    else if (el.type === 'image') { const im = new Image(); im.src = el.src; await im.decode().catch(() => {}); const c = el.crop || [0, 0, 0, 0]; const W = im.naturalWidth, H = im.naturalHeight; g.drawImage(im, W * c[3] / 100, H * c[0] / 100, W * (100 - c[1] - c[3]) / 100, H * (100 - c[0] - c[2]) / 100, el.x, el.y, el.w, el.h); }
    else if (el.type === 'table') { const rh = el.h / el.rows.length, cw = el.w / el.rows[0].length; el.rows.forEach((r, ri) => r.forEach((cell, ci) => { g.fillStyle = ri ? (ri % 2 ? '#f6f6f8' : '#ffffff') : color('accent'); g.fillRect(el.x + ci * cw, el.y + ri * rh, cw, rh); g.strokeStyle = '#dddde3'; g.strokeRect(el.x + ci * cw, el.y + ri * rh, cw, rh); g.fillStyle = ri ? '#1d1f24' : '#fff'; g.font = `${ri ? 400 : 700} ${el.size}px system-ui`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(cell, el.x + ci * cw + 10, el.y + ri * rh + rh / 2); })); }
    else if (el.type === 'text') { g.fillStyle = color(el.color); g.font = `${el.bold ? 700 : 400} ${el.size}px system-ui, sans-serif`; g.textBaseline = 'top'; g.textAlign = el.align; const lh = el.size * 1.25; let y = el.y + 4; const x = el.align === 'center' ? el.x + el.w / 2 : el.align === 'right' ? el.x + el.w : el.x + 4;
      for (const para of el.text.split('\n')) { let line = ''; for (const w2 of para.split(' ')) { const t = line ? line + ' ' + w2 : w2; if (g.measureText(t).width > el.w - 8 && line) { g.fillText(line, x, y); y += lh; line = w2; } else line = t; } g.fillText(line, x, y); y += lh; } }
  }
  return c;
}
// ---------- PPTX ----------
function toPptx(d) {
  const E = 9144000 / SW; const emu = v => Math.round(v * E); const hex = c => color(c).replace('#', '').toUpperCase();
  const P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const media = [];
  const slides = d.slides.map((s, si) => { const rels = []; let id = 2;
    const sp = s.els.map(el => { const off = `<a:xfrm><a:off x="${emu(el.x)}" y="${emu(el.y)}"/><a:ext cx="${emu(el.w)}" cy="${emu(el.h)}"/></a:xfrm>`; id++;
      if (el.type === 'image') { const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.*)$/.exec(el.src); if (!m) return ''; const ext = m[1] === 'jpeg' ? 'jpg' : m[1]; const name = `image${media.length + 1}.${ext}`; const bin = atob(m[2]); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); media.push({ name: 'ppt/media/' + name, data: u, ext }); const rid = `rId${rels.length + 2}`; rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${name}"/>`);
        return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Bild ${id}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${off}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`; }
      if (el.type === 'text') return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${off}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>${el.text.split('\n').map(l => `<a:p><a:pPr algn="${{ left: 'l', center: 'ctr', right: 'r' }[el.align]}"/><a:r><a:rPr lang="de-DE" sz="${Math.round(el.size * 75)}" b="${el.bold ? 1 : 0}"><a:solidFill><a:srgbClr val="${hex(el.color)}"/></a:solidFill></a:rPr><a:t>${xml(l)}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;
      return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Form ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${off}<a:prstGeom prst="${el.type === 'ellipse' ? 'ellipse' : el.radius ? 'roundRect' : 'rect'}"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${hex(el.fill)}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`; }).join('');
    return { xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld ${P}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${th().bg.slice(1).toUpperCase()}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${sp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${s.trans ? `<p:transition spd="med">${{ fade: '<p:fade/>', push: '<p:push dir="l"/>', wipe: '<p:wipe dir="r"/>', zoom: '<p:zoom/>', morph: '<p:fade/>' }[s.trans]}</p:transition>` : ''}</p:sld>`,
      rels: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>${rels.join('')}</Relationships>`, notes: s.notes, si }; });
  const theme = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Open"><a:themeElements><a:clrScheme name="Open"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1D1F24"/></a:dk2><a:lt2><a:srgbClr val="EEEEEE"/></a:lt2><a:accent1><a:srgbClr val="EA6A1C"/></a:accent1><a:accent2><a:srgbClr val="2F6FEC"/></a:accent2><a:accent3><a:srgbClr val="0F9D58"/></a:accent3><a:accent4><a:srgbClr val="F4B400"/></a:accent4><a:accent5><a:srgbClr val="7B61FF"/></a:accent5><a:accent6><a:srgbClr val="DB4437"/></a:accent6><a:hlink><a:srgbClr val="2F6FEC"/></a:hlink><a:folHlink><a:srgbClr val="7B61FF"/></a:folHlink></a:clrScheme><a:fontScheme name="Open"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Open"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const R = (id, type, target) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
  const rel = s => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s}</Relationships>`;
  const exts = [...new Set(media.map(m => m.ext))];
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.map(e => `<Default Extension="${e}" ContentType="image/${e === 'jpg' ? 'jpeg' : e}"/>`).join('')}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: rel(R('rId1', 'officeDocument', 'ppt/presentation.xml')) },
    { name: 'ppt/presentation.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${P}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` },
    { name: 'ppt/_rels/presentation.xml.rels', data: rel(R('rId1', 'slideMaster', 'slideMasters/slideMaster1.xml') + R('rId2', 'theme', 'theme/theme1.xml') + slides.map((_, i) => R(`rId${i + 3}`, 'slide', `slides/slide${i + 1}.xml`)).join('')) },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ${P}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>` },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: rel(R('rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml') + R('rId2', 'theme', '../theme/theme1.xml')) },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ${P} type="blank"><p:cSld name="Leer"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: rel(R('rId1', 'slideMaster', '../slideMasters/slideMaster1.xml')) },
    { name: 'ppt/theme/theme1.xml', data: theme },
    ...slides.flatMap((s, i) => [{ name: `ppt/slides/slide${i + 1}.xml`, data: s.xml }, { name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: s.rels }]),
    ...media.map(m => ({ name: m.name, data: m.data })),
  ];
  return zip(files);
}
const SAMPLE = () => ({ theme: 'hell', slides: [
  { id: uid(), notes: 'Begrüßung, Ziel in einem Satz.', els: [{ id: uid(), type: 'rect', x: 0, y: 0, w: 18, h: 540, fill: 'accent' }, T('Fahrradstadt 2030', 80, 170, 800, 100, { size: 60, bold: true }), T('Wie unser Viertel sicherer und ruhiger wird', 80, 280, 800, 50, { size: 28, color: 'sub' }), T('Bürgerforum · 19. Dezember 2026', 80, 440, 800, 40, { size: 18, color: 'sub' })] },
  { id: uid(), notes: '', els: [T('Ausgangslage', 60, 40, 840, 70, { size: 40, bold: true }), T('• 38 % der Wege sind kürzer als 3 km\n• Nur 11 % davon werden mit dem Rad gefahren\n• Hauptgrund laut Umfrage: fehlende sichere Wege', 60, 140, 520, 330, { size: 26 }), { id: uid(), type: 'ellipse', x: 640, y: 150, w: 240, h: 240, fill: 'accent' }, T('11 %', 640, 225, 240, 90, { size: 64, bold: true, align: 'center', color: '#ffffff' })], trans: 'fade' },
  { id: uid(), notes: 'Die drei Karten nacheinander einblenden.', trans: 'push', els: [T('Drei Maßnahmen', 60, 40, 840, 70, { size: 40, bold: true }), ...[['1', 'Geschützte Radwege', 'auf den drei Hauptachsen'], ['2', 'Fahrradstraßen', 'in den Wohnstraßen'], ['3', 'Abstellplätze', 'an jeder Haltestelle']].flatMap(([n, a, b], i) => [{ id: uid(), type: 'rect', x: 60 + i * 290, y: 150, w: 260, h: 300, fill: '#e8eef9', radius: 14 }, T(n, 80 + i * 290, 170, 80, 70, { size: 48, bold: true, color: 'accent' }), T(a, 80 + i * 290, 260, 220, 80, { size: 26, bold: true }), T(b, 80 + i * 290, 350, 220, 80, { size: 20, color: 'sub' })])] },
  { id: uid(), notes: 'Fragen sammeln.', els: [T('Danke. Fragen?', 80, 210, 800, 110, { size: 60, bold: true, align: 'center' })] },
] });

createApp({
  id: 'openslides', name: 'OpenSlides', icon: '../../shared/icons/OpenSlides.svg', accent: '#ea6a1c', sampleName: 'Fahrradstadt 2030',
  tagline: 'Folien gestalten, präsentieren und als PPTX oder PDF weitergeben.',
  empty: () => ({ theme: 'hell', slides: [{ id: uid(), els: LAYOUTS.title(), notes: '' }] }), sample: SAMPLE,
  mount, load(d) { deck = d; cur = Math.min(cur, deck.slides.length - 1); if (selId && !slide().els.some(e => e.id === selId)) selId = null; render(); }, get: () => deck,
  imports: [
    { label: 'OpenSlides-Datei (.json)', accept: '.json', run: async f => { const d = JSON.parse(await readText(f)); if (!Array.isArray(d.slides)) throw new Error('Keine OpenSlides-Datei'); return d; } },
    { label: 'Bild als neue Folie', accept: 'image/*', run: async (f, current) => { const src = await readURL(f); const d = current || { theme: 'hell', slides: [] }; d.slides.push({ id: uid(), notes: '', els: [{ id: uid(), type: 'image', x: 0, y: 0, w: SW, h: SH, src }] }); return { __merge: true, doc: d }; } },
    { label: 'Gliederung aus Text (.txt, .md)', accept: '.txt,.md', run: async f => { const parts = (await readText(f)).split(/\n(?=#{1,2}\s)/).map(p => p.trim()).filter(Boolean); return { theme: 'hell', slides: parts.map((p, i) => { const [h, ...rest] = p.split('\n'); const title = h.replace(/^#+\s*/, ''); return { id: uid(), notes: '', els: i === 0 && !rest.join('').trim() ? LAYOUTS.title().map((e, k) => k === 0 ? { ...e, text: title } : e) : [T(title, 60, 40, 840, 80, { size: 38, bold: true }), T(rest.join('\n').replace(/^[-*]\s+/gm, '• ').trim(), 60, 140, 840, 340, { size: 24 })] }; }) }; } },
  ],
  exports: [
    { label: 'PowerPoint (.pptx)', ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', run: d => toPptx(d) },
    { label: 'PDF, alle Folien (.pdf)', ext: 'pdf', mime: 'application/pdf', run: async d => { const pdf = new PDF({ margin: 0 }); pdf.pages = []; for (const s of d.slides) { pdf.newPage(720, 405); const c = await drawSlide(s, 1440); pdf.image(c.toDataURL('image/jpeg', .9), c.width, c.height, 720, 405, 0, 0); } return pdf.blob(); } },
    { label: 'Aktuelle Folie als PNG (.png)', ext: 'png', mime: 'image/png', run: async () => new Promise(async r => (await drawSlide(slide())).toBlob(r, 'image/png')) },
    { label: 'OpenSlides-Datei (.json)', ext: 'json', mime: 'application/json', run: d => JSON.stringify(d) },
  ],
});
