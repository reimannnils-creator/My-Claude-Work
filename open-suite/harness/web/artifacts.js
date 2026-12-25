// Artefakt-Seitenleiste: Karten im Verlauf, Vorschau (abgeschotteter Rahmen), Quelle, Fassungen, Export.
import { renderHTML, esc } from './artifacts-render.js';
import { exportsFor, download } from './artifacts-export.js';

const LABEL = { html: 'Webseite', svg: 'Vektorgrafik', markdown: 'Markdown', code: 'Code', csv: 'CSV', json: 'JSON', text: 'Text', flow: 'Ablauf', calendar: 'Kalender', contact: 'Kontakte', doc: 'Dokument', sheet: 'Tabelle', slides: 'Folien', form: 'Formular', site: 'Website', board: 'Whiteboard', note: 'Notizbuch', graph: 'Diagramm', pic: 'Bild', vid: 'Video', sound: 'Klang', icon: 'Symbole' };
const map = new Map(); let curId = null, curV = 0, tab = 'preview';
let panel = null;
const OH = () => window.OH;
const $ = (s, r = panel) => r.querySelector(s);

const sourceOf = (type, c) => ({ html: c.html, svg: c.svg, markdown: c.markdown, text: c.text, code: c.code, json: c.json, csv: c.csv })[type] ?? JSON.stringify(c, null, 2);
const cardHTML = a => `<span class="ai"><svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg></span><span class="at"><b>${esc(a.title)}</b><small>${esc(LABEL[a.type] || a.type)} · Fassung ${a.versions.length}</small></span><span class="ao">Öffnen</span>`;

export function ingest(ev) { // aus dem Lauf-Ereignis {id,type,title,version,versions,content}
  let a = map.get(ev.id);
  if (!a) { a = { id: ev.id, type: ev.type, title: ev.title, versions: [] }; map.set(ev.id, a); }
  a.title = ev.title || a.title; a.versions[ev.version - 1] = ev.content;
  for (let i = 0; i < a.versions.length; i++) a.versions[i] ??= null;
  refreshCards(a); return a;
}
export function loadSession(arts) { clear(); for (const a of Object.values(arts || {})) map.set(a.id, { id: a.id, type: a.type, title: a.title, versions: a.versions.map(v => v.content) }); }
export function clear() { map.clear(); curId = null; close(); }
export const get = id => map.get(id);
export const list = () => [...map.values()];

function refreshCards(a) { document.querySelectorAll(`.acard[data-id="${a.id}"]`).forEach(el => { el.innerHTML = cardHTML(a); }); if (curId === a.id && panel) { curV = a.versions.length; draw(); } }
export function card(id) {
  const a = map.get(id); const el = document.createElement('button'); el.type = 'button'; el.className = 'acard'; el.dataset.id = id;
  if (!a) { el.innerHTML = '<span class="at"><b>Artefakt</b><small>nicht mehr vorhanden</small></span>'; el.disabled = true; return el; }
  el.innerHTML = cardHTML(a); el.onclick = () => open(id); return el;
}

function ensure() {
  if (panel) return panel;
  panel = document.createElement('aside'); panel.id = 'apanel'; panel.setAttribute('aria-label', 'Artefakt');
  panel.innerHTML = `<header><div class="ah"><b class="atitle"></b><small class="ameta"></small></div><select class="aver" aria-label="Fassung" hidden></select><button class="ib" data-a="copy" title="Quelle kopieren"></button><button class="btn" data-a="export">Exportieren</button><button class="ib" data-a="close" title="Schließen" aria-label="Schließen"></button></header><div class="atabs" role="tablist"><button data-t="preview" class="on" role="tab">Vorschau</button><button data-t="source" role="tab">Quelle</button></div><div class="abody"></div>`;
  const I = OH().I; $('[data-a=copy]').innerHTML = I.copy; $('[data-a=close]').innerHTML = I.x;
  document.body.append(panel);
  panel.addEventListener('click', async e => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; draw(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return; const a = map.get(curId); if (!a) return;
    if (b.dataset.a === 'close') close();
    if (b.dataset.a === 'copy') { const ok = await navigator.clipboard.writeText(sourceOf(a.type, a.versions[curV - 1])).then(() => true, () => false); OH().toast(ok ? 'Quelle kopiert' : 'Kopieren nicht möglich'); }
    if (b.dataset.a === 'export') {
      const ex = exportsFor({ ...a, content: a.versions[curV - 1], version: curV });
      OH().popover(b, ex.map(x => ({ label: x.label, run: async () => { try { await download(await x.run()); } catch (err) { OH().toast('Export fehlgeschlagen: ' + err.message); } } })));
    }
  });
  $('.aver').onchange = e => { curV = +e.target.value; draw(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel?.classList.contains('open') && !document.querySelector('.scrim,.pop') && !OH().S.running) close(); });
  return panel;
}
export function open(id, v) {
  const a = map.get(id); if (!a) return; ensure(); curId = id; curV = v || a.versions.length; tab = 'preview';
  panel.classList.add('open'); document.body.classList.add('apanel-open'); draw();
}
export function close() { if (!panel) return; panel.classList.remove('open'); document.body.classList.remove('apanel-open'); $('.abody').replaceChildren(); curId = null; }

let frameKey = '';
function draw() {
  const a = map.get(curId); if (!a) return; const c = a.versions[curV - 1];
  $('.atitle').textContent = a.title; $('.ameta').textContent = `${LABEL[a.type] || a.type} · Fassung ${curV} von ${a.versions.length}`;
  const sel = $('.aver'); sel.hidden = a.versions.length < 2; sel.innerHTML = a.versions.map((_, i) => `<option value="${i + 1}"${i + 1 === curV ? ' selected' : ''}>Fassung ${i + 1}</option>`).join('');
  panel.querySelectorAll('.atabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const body = $('.abody');
  if (!c) { body.innerHTML = '<div class="empty-note">Diese Fassung ist in dieser Ansicht nicht geladen.</div>'; frameKey = ''; return; }
  if (tab === 'source') { frameKey = ''; const pre = document.createElement('pre'); pre.className = 'asrc'; pre.textContent = sourceOf(a.type, c); body.replaceChildren(pre); return; }
  const key = `${a.id}:${curV}`; if (frameKey === key && body.querySelector('iframe')) return; frameKey = key;
  let html; try { html = renderHTML(a.type, c, a.title); } catch (e) { body.innerHTML = `<div class="empty-note">Vorschau nicht möglich: ${esc(e.message)}</div>`; return; }
  const fr = document.createElement('iframe'); fr.className = 'aframe'; fr.title = 'Vorschau'; fr.setAttribute('sandbox', 'allow-scripts'); fr.setAttribute('referrerpolicy', 'no-referrer');
  if (['artifact', 'mobile', 'page'].includes(OH().S.info.host)) fr.srcdoc = html;
  else { fr.src = 'preview.html'; fr.addEventListener('load', () => fr.contentWindow?.postMessage({ oh: 'preview', html }, '*')); }
  body.replaceChildren(fr);
}
