// Open Suite · gemeinsamer Kern: Projektablage (IndexedDB), Rückgängig, Rahmen, Import/Export, ZIP, Dialoge.
// Jede App ruft createApp({...}) auf. Keine Netzwerkzugriffe, keine Konten.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const clone = o => structuredClone(o);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- Icons (Strichsymbole, eigene) ----------
export const IC = {
  new: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M12 11v6M9 14h6"/>',
  open: '<path d="M3 7h6l2 2h10v10H3z"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3"/><path d="M8 21v-7h8v7"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  down: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M5 20h14"/>',
  up: '<path d="M12 20V8M7 13l5-5 5 5"/><path d="M5 4h14"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  play: '<path d="M7 4v16l13-8z"/>', pause: '<path d="M7 4v16M17 4v16"/>', stop: '<rect x="6" y="6" width="12" height="12"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  bold: '<path d="M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z"/>', italic: '<path d="M14 4h-4M14 20h-4M15 4 9 20"/>',
  under: '<path d="M7 4v7a5 5 0 0 0 10 0V4M5 21h14"/>', strike: '<path d="M4 12h16M16 6a4 4 0 0 0-4-2c-3 0-5 2-4 4M8 18a4 4 0 0 0 4 2c3 0 5-2 4-4"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  olist: '<path d="M10 6h10M10 12h10M10 18h10M4 4v4M3 12h2l-2 3h2"/>', quote: '<path d="M6 10h4v6H5v-4l2-5M15 10h4v6h-5v-4l2-5"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>',
  table: '<rect x="3" y="4" width="18" height="16"/><path d="M3 10h18M3 15h18M10 4v16"/>',
  cursor: '<path d="m5 3 14 8-6 2-3 7z"/>', pen: '<path d="M4 20l4-1L19 8l-3-3L5 16z"/>', rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8" ry="6"/>', line: '<path d="M5 19 19 5"/>', arrow: '<path d="M5 19 19 5M10 5h9v9"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', note: '<path d="M4 4h16v11l-5 5H4z"/><path d="M15 20v-5h5"/>',
  crop: '<path d="M6 2v16h16M2 6h16v16"/>', eraser: '<path d="m7 21-4-4L14 6l6 6-9 9zM9 21h12"/>', fill: '<path d="M5 12 12 5l7 7-7 7z"/><path d="M20 16s2 2 2 3a2 2 0 0 1-4 0c0-1 2-3 2-3"/>',
  zoomin: '<circle cx="11" cy="11" r="7"/><path d="m21 21-5-5M8 11h6M11 8v6"/>', zoomout: '<circle cx="11" cy="11" r="7"/><path d="m21 21-5-5M8 11h6"/>',
  cut: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8 16 20 4M16 16 4 4"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', grid: '<path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-8"/>', check: '<path d="m5 12 5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  front: '<rect x="8" y="8" width="12" height="12"/><path d="M4 16V4h12"/>', back: '<rect x="4" y="4" width="12" height="12"/><path d="M20 8v12H8"/>',
  align: '<path d="M4 6h16M4 12h10M4 18h16"/>', alignc: '<path d="M4 6h16M7 12h10M4 18h16"/>', alignr: '<path d="M4 6h16M10 12h10M4 18h16"/>',
  h: '<path d="M6 4v16M18 4v16M6 12h12"/>', code: '<path d="m9 8-5 4 5 4M15 8l5 4-5 4"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-5-5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>', star: '<path d="m12 3 2.8 6 6.2.6-4.7 4.2 1.4 6.2L12 17l-5.7 3 1.4-6.2L3 9.6 9.2 9z"/>',
  wave: '<path d="M2 12h3l2-6 3 12 3-14 3 16 2-8h4"/>', marker: '<path d="m9 15 7-7 3 3-7 7H9z"/><path d="M4 20h16" stroke-width="3"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
};
export const ic = (n, title) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>${title ? `<span class="os-hide-s">${esc(title)}</span>` : ''}`;

// ---------- Projektablage (IndexedDB, Fallback localStorage) ----------
const DB = 'open-suite', STORE = 'docs';
let dbp;
function idb() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { const s = r.result.createObjectStore(STORE, { keyPath: 'id' }); s.createIndex('app', 'app'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  });
  return dbp;
}
const lsKey = app => `open-suite:${app}`;
export const store = {
  async list(app) {
    try {
      const db = await idb();
      return await new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).index('app').getAll(app); q.onsuccess = () => res(q.result.map(({ data, ...m }) => m).sort((a, b) => b.updated - a.updated)); q.onerror = () => rej(q.error); });
    } catch { try { return Object.values(JSON.parse(localStorage.getItem(lsKey(app)) || '{}')).map(({ data, ...m }) => m).sort((a, b) => b.updated - a.updated); } catch { return []; } }
  },
  async get(app, id) {
    try { const db = await idb(); return await new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(id); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
    catch { try { return JSON.parse(localStorage.getItem(lsKey(app)) || '{}')[id]; } catch { return null; } }
  },
  async put(rec) {
    try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(rec); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
    catch { const all = JSON.parse(localStorage.getItem(lsKey(rec.app)) || '{}'); all[rec.id] = rec; localStorage.setItem(lsKey(rec.app), JSON.stringify(all)); }
  },
  async del(app, id) {
    try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(id); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
    catch { const all = JSON.parse(localStorage.getItem(lsKey(app)) || '{}'); delete all[id]; localStorage.setItem(lsKey(app), JSON.stringify(all)); }
  },
};

// ---------- Rückgängig/Wiederholen über Zustands-Schnappschüsse ----------
export class History {
  constructor(limit = 200) { this.u = []; this.r = []; this.limit = limit; this.onchange = () => {}; }
  push(snapshot, label = '') { this.u.push({ s: JSON.stringify(snapshot), label }); if (this.u.length > this.limit) this.u.shift(); this.r = []; this.onchange(); }
  undo(current) { const e = this.u.pop(); if (!e) return null; this.r.push({ s: JSON.stringify(current), label: e.label }); this.onchange(); return JSON.parse(e.s); }
  redo(current) { const e = this.r.pop(); if (!e) return null; this.u.push({ s: JSON.stringify(current), label: e.label }); this.onchange(); return JSON.parse(e.s); }
  clear() { this.u = []; this.r = []; this.onchange(); }
  get canUndo() { return this.u.length > 0; } get canRedo() { return this.r.length > 0; }
}

// ---------- Dateien ----------
let dlCap;
async function downloadsCap() {
  if (dlCap !== undefined) return dlCap;
  dlCap = null;
  try { if (window.claude?.use) dlCap = await Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 2500))]); } catch { dlCap = null; }
  return dlCap;
}
export async function download(filename, data, mime = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const cap = await downloadsCap();
  if (cap) { try { await cap.save({ filename, data: blob }); toast(`Gespeichert: ${filename}`); return true; } catch (e) { toast('Download abgelehnt oder nicht möglich'); return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); toast(`Exportiert: ${filename}`); return true;
}
export function pickFile(accept, multiple = false) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.style.display = 'none';
    i.onchange = () => { res(multiple ? [...i.files] : i.files[0] || null); i.remove(); };
    document.body.appendChild(i); i.click();
  });
}
export const readText = f => f.text();
export const readBuf = f => f.arrayBuffer();
export const readURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
export const base = name => String(name || 'Unbenannt').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Unbenannt';

// ---------- ZIP (Store, CRC32) für docx/xlsx/pptx/odt ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export function zip(files) { // files: [{name, data: string|Uint8Array}]
  const enc = new TextEncoder(); const parts = []; const cd = []; let off = 0;
  for (const f of files) {
    const nb = enc.encode(f.name), d = typeof f.data === 'string' ? enc.encode(f.data) : f.data, c = crc32(d);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(h.buffer), nb, d);
    const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true);
    e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, nb.length, true); e.setUint32(42, off, true);
    cd.push(new Uint8Array(e.buffer), nb); off += 30 + nb.length + d.length;
  }
  const cdl = cd.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdl, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cd, new Uint8Array(end.buffer)]);
}
// ZIP lesen (Store + Deflate über DecompressionStream)
export async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder(); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Keine ZIP-Datei');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = {};
  for (let i = 0; i < n; i++) {
    const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    const ds = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true); const raw = u8.slice(ds, ds + cs);
    out[name] = async () => m === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  return out;
}
export const xml = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- UI-Helfer ----------
let tt;
export function toast(msg) {
  let t = $('.os-toast'); if (!t) { t = document.createElement('div'); t.className = 'os-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600);
}
export function dialog({ title, body = '', actions = [{ label: 'OK', value: true, pri: true }] }) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'os-dlg';
    d.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><div class="b"></div><div class="acts"></div></div>`;
    const b = $('.b', d); if (typeof body === 'string') b.innerHTML = body; else b.appendChild(body);
    const close = v => { d.remove(); document.removeEventListener('keydown', key, true); res(v); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { const p = actions.find(a => a.pri); if (p) { e.preventDefault(); close(typeof p.value === 'function' ? p.value(d) : p.value); } } };
    for (const a of actions) { const btn = document.createElement('button'); btn.className = 'os-btn' + (a.pri ? ' pri' : ''); btn.textContent = a.label; btn.onclick = () => close(typeof a.value === 'function' ? a.value(d) : a.value); $('.acts', d).appendChild(btn); }
    d.addEventListener('mousedown', e => { if (e.target === d) close(null); });
    document.addEventListener('keydown', key, true); document.body.appendChild(d);
    ($('input,select,textarea', d) || $('.os-btn.pri', d))?.focus();
  });
}
export async function ask(title, label, value = '') {
  return dialog({ title, body: `<label style="display:block;color:var(--mute);font-size:12px;margin-bottom:4px">${esc(label)}</label><input class="inp" value="${esc(value)}">`, actions: [{ label: 'Abbrechen', value: null }, { label: 'OK', pri: true, value: d => $('input', d).value }] });
}
export function menu(btn, items) { // items: [{label, kbd, run}|'-']
  const wrap = document.createElement('div'); wrap.className = 'os-menu'; btn.replaceWith(wrap); wrap.appendChild(btn);
  const pop = document.createElement('div'); pop.className = 'os-pop'; pop.setAttribute('role', 'menu');
  for (const it of items) {
    if (it === '-') { pop.appendChild(document.createElement('hr')); continue; }
    const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.innerHTML = `<span>${esc(it.label)}</span>${it.kbd ? `<kbd>${esc(it.kbd)}</kbd>` : ''}`;
    b.onclick = () => { pop.classList.remove('open'); it.run(); }; pop.appendChild(b);
  }
  wrap.appendChild(pop);
  btn.addEventListener('click', e => { e.stopPropagation(); $$('.os-pop.open').forEach(p => p !== pop && p.classList.remove('open')); pop.classList.toggle('open');
    if (pop.classList.contains('open') && btn.closest('.os-tools')) { const r = btn.getBoundingClientRect(); Object.assign(pop.style, { position: 'fixed', top: r.bottom + 8 + 'px', left: Math.min(r.left, innerWidth - 250) + 'px', right: 'auto' }); } });
  document.addEventListener('click', () => pop.classList.remove('open'));
}
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
export const mod = e => isMac ? e.metaKey : e.ctrlKey;

// ---------- Darstellung (Thema, Glasstufe, Undo-Tiefe) ----------
export function prefs() { try { return JSON.parse(localStorage.getItem('open-suite:prefs') || '{}'); } catch { return {}; } }
export function setPrefs(p) { const n = { ...prefs(), ...p }; try { localStorage.setItem('open-suite:prefs', JSON.stringify(n)); } catch {} applyPrefs(); return n; }
const isChromium = !!window.chrome || /Chrome\/|Electron\//.test(navigator.userAgent);
const isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
export function applyPrefs() {
  const p = prefs(), r = document.documentElement;
  r.dataset.theme = p.theme === 'light' ? 'light' : 'dark';
  r.classList.toggle('solid', p.glass === 'solid');
  r.classList.toggle('glass-force', p.glass === 'glass');
  r.classList.toggle('lens', p.glass !== 'solid' && p.lens !== false && isChromium && !isSafari);
}
// T2: Glanzlicht folgt dem Zeiger (nur Position als CSS-Variable, kein Layout)
addEventListener('pointermove', e => { const t = e.target.closest?.('.os-top,.os-tools,.side,.os-pop'); if (!t) return; const b = t.getBoundingClientRect(); t.style.setProperty('--gx', ((e.clientX - b.left) / b.width * 100).toFixed(1) + '%'); t.style.setProperty('--gy', ((e.clientY - b.top) / b.height * 100).toFixed(1) + '%'); }, { passive: true });

// ---------- App-Rahmen ----------
// cfg: { id, name, icon, accent, ext, empty(), sample(), mount(el, api), load(doc), get(), imports:[{label, accept, run(file)->doc|null}], exports:[{label, ext, run(doc, name)->Blob|string, mime}] }
export function createApp(cfg) {
  document.documentElement.style.setProperty('--accent', cfg.accent);
  document.title = cfg.name;
  const KEY = `open-suite:last:${cfg.id}`;
  const state = { rec: null, dirty: false, saving: null };
  const hist = new History(Math.min(prefs().undo || 200, cfg.undoLimit || 1000));
  document.body.innerHTML = `
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="os-lens" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .02" numOctaves="1" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="18" xChannelSelector="R" yChannelSelector="G"/></filter></svg>
    <header class="os-top" role="banner">
      <div class="os-grp plain"><div class="os-brand" title="${esc(cfg.name)}"><img src="${cfg.icon}" alt="${esc(cfg.name)}"><span>${esc(cfg.name)}</span></div>
      <div class="os-title"><input class="os-name" id="docname" aria-label="Dokumentname" value=""><span class="os-state" id="docstate" role="status"></span></div></div>
      <div class="os-sp"></div>
      <div class="os-grp"><button class="os-btn icon" id="b-undo" title="Rückgängig (${isMac ? '⌘Z' : 'Strg+Z'})" aria-label="Rückgängig">${ic('undo')}</button>
      <button class="os-btn icon" id="b-redo" title="Wiederholen (${isMac ? '⌘⇧Z' : 'Strg+Y'})" aria-label="Wiederholen">${ic('redo')}</button>
      <button class="os-btn icon" id="b-hist" title="Verlauf" aria-label="Verlauf">${ic('layers')}</button></div>
      <div class="os-grp"><button class="os-btn" id="b-file" title="Öffnen, Neu, Lokal speichern" aria-label="Datei">${ic('open', 'Datei')}</button>
      <button class="os-btn" id="b-import" title="Importieren" aria-label="Importieren">${ic('up', 'Importieren')}</button>
      <button class="os-btn icon" id="b-view" title="Darstellung" aria-label="Darstellung">${ic('sun')}</button></div>
      <button class="os-btn pri" id="b-export">${ic('down', 'Exportieren')}</button>
    </header>
    <div id="work"></div>`;
  applyPrefs();
  const work = $('#work'), nameEl = $('#docname'), stEl = $('#docstate');
  const setState = t => stEl.textContent = t;
  hist.onchange = () => { $('#b-undo').disabled = !hist.canUndo; $('#b-redo').disabled = !hist.canRedo; };
  hist.onchange();

  const snap = () => cfg.snapshot ? cfg.snapshot() : cfg.get();
  const restore = x => cfg.restore ? cfg.restore(x) : cfg.load(x);
  const api = {
    hist, toast, dialog, download,
    // App meldet eine Änderung: vorher Schnappschuss für Undo
    commit(label) { if (!state.rec) return; hist.push(state.before ?? snap(), label); state.before = snap(); markDirty(); },
    // Für fortlaufende Eingaben (Tippen): Schnappschuss höchstens alle 800 ms
    typing() { if (!state.rec) return; const now = Date.now(); if (!state.lastType || now - state.lastType > 800) { hist.push(state.before ?? snap(), 'Eingabe'); } state.lastType = now; state.before = snap(); markDirty(); },
    get name() { return nameEl.value; },
    async save() { return save(); },
  };
  function markDirty() { state.dirty = true; setState('Nicht gespeichert'); clearTimeout(state.saving); state.saving = setTimeout(save, 1200); }
  async function save() {
    if (!state.rec) return;
    clearTimeout(state.saving);
    state.rec.name = nameEl.value || 'Unbenannt'; state.rec.data = cfg.get(); state.rec.updated = Date.now();
    await store.put(state.rec); state.dirty = false; setState('Lokal gespeichert ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
    try { localStorage.setItem(KEY, state.rec.id); } catch {}
  }
  async function open(rec) {
    state.rec = rec; nameEl.value = rec.name; hist.clear();
    work.innerHTML = ''; cfg.mount(work, api); await cfg.load(clone(rec.data)); state.before = snap();
    setState(rec.updated ? 'Geöffnet' : 'Neu'); try { localStorage.setItem(KEY, rec.id); } catch {}
    document.body.dataset.doc = '1';
  }
  async function newDoc(sample) {
    if (state.dirty) await save();
    const data = await (sample ? cfg.sample() : cfg.empty());
    const rec = { id: uid(), app: cfg.id, name: sample ? (cfg.sampleName || 'Beispiel') : 'Unbenannt', data, created: Date.now(), updated: 0 };
    await open(rec); await save();
  }
  async function openDialog() {
    const list = await store.list(cfg.id);
    const body = document.createElement('div'); body.className = 'os-list';
    body.innerHTML = list.length ? '' : '<p style="color:var(--mute)">Noch keine lokal gespeicherten Dateien.</p>';
    let pick = null;
    const p = dialog({ title: 'Lokal gespeichert', body, actions: [{ label: 'Schließen', value: null }] });
    for (const m of list) {
      const row = document.createElement('div'); row.style.display = 'flex'; row.style.gap = '4px';
      const b = document.createElement('button'); b.innerHTML = `<span>${esc(m.name)}</span><small style="color:var(--mute)">${new Date(m.updated).toLocaleString('de-DE')}</small>`;
      b.onclick = async () => { pick = m.id; $('.os-dlg').remove(); const r = await store.get(cfg.id, m.id); if (r) await open(r); };
      const del = document.createElement('button'); del.className = 'del'; del.title = 'Löschen'; del.innerHTML = ic('trash');
      del.onclick = async () => { await store.del(cfg.id, m.id); row.remove(); toast('Gelöscht'); };
      row.append(b, del); body.appendChild(row);
    }
    await p; return pick;
  }
  async function welcome() {
    document.body.dataset.doc = '';
    const list = await store.list(cfg.id);
    work.innerHTML = `<div class="home-wrap"><div class="os-empty"><img src="${cfg.icon}" alt=""><h1>${esc(cfg.name)}</h1><p>${esc(cfg.tagline || '')}</p>
      <div class="row"><button class="os-btn pri" id="w-new">${ic('new')} Leer beginnen</button><button class="os-btn" id="w-sample">${ic('star')} Beispiel öffnen</button><button class="os-btn" id="w-imp">${ic('up')} Datei importieren</button></div>
      ${list.length ? `<div class="os-recent"><h3 style="font-size:12px;color:var(--mute)">Zuletzt lokal gespeichert</h3>${list.slice(0, 6).map(m => `<button data-id="${esc(m.id)}"><span>${esc(m.name)}</span><small>${new Date(m.updated).toLocaleString('de-DE')}</small></button>`).join('')}</div>` : ''}
      <p style="margin-top:22px;font-size:12px">Alles bleibt auf diesem Gerät. Kein Konto nötig.</p></div></div>`;
    $('#w-new').onclick = () => newDoc(false); $('#w-sample').onclick = () => newDoc(true); $('#w-imp').onclick = doImport;
    $$('.os-recent button').forEach(b => b.onclick = async () => { const r = await store.get(cfg.id, b.dataset.id); if (r) await open(r); });
  }
  async function doImport() {
    const acc = cfg.imports.map(i => i.accept).join(',');
    const f = await pickFile(acc); if (!f) return;
    await importFile(f);
  }
  async function importFile(f) {
    const ext = '.' + f.name.split('.').pop().toLowerCase();
    const im = cfg.imports.find(i => i.accept.split(',').some(a => a.trim() === ext || (a.endsWith('/*') && f.type.startsWith(a.slice(0, -1))))) || cfg.imports[0];
    try {
      const data = await im.run(f, state.rec ? cfg.get() : null);
      if (!data) return;
      if (data.__merge && state.rec) { hist.push(state.before ?? snap(), 'Import'); await cfg.load(data.doc); state.before = snap(); markDirty(); toast(`Eingefügt: ${f.name}`); return; }
      const doc = data.__merge ? data.doc : data;
      const rec = { id: uid(), app: cfg.id, name: f.name.replace(/\.[^.]+$/, ''), data: doc, created: Date.now(), updated: 0 };
      await open(rec); await save(); toast(`Importiert: ${f.name}`);
    } catch (e) { console.error(e); dialog({ title: 'Import fehlgeschlagen', body: `<p>${esc(f.name)}: ${esc(e.message || e)}</p>` }); }
  }
  async function doExport(ex) {
    if (!state.rec) return toast('Kein Dokument geöffnet');
    await save();
    try { const out = await ex.run(cfg.get(), nameEl.value || 'Unbenannt'); if (out == null) return; await download(`${base(nameEl.value)}.${ex.ext}`, out, ex.mime); toast(`Exportiert: ${base(nameEl.value)}.${ex.ext}`); }
    catch (e) { console.error(e); dialog({ title: 'Export fehlgeschlagen', body: `<p>${esc(e.message || e)}</p>` }); }
  }
  async function undo() { const s = hist.undo(snap()); if (s) { await restore(s); state.before = snap(); markDirty(); } }
  async function redo() { const s = hist.redo(snap()); if (s) { await restore(s); state.before = snap(); markDirty(); } }
  api.undo = undo; api.redo = redo;
  $('#b-undo').onclick = undo; $('#b-redo').onclick = redo;
  menu($('#b-file'), [
    { label: 'Neu (leer)', kbd: isMac ? '⌥⌘N' : 'Alt+N', run: () => newDoc(false) },
    { label: 'Beispiel öffnen', run: () => newDoc(true) },
    { label: 'Lokal gespeicherte öffnen …', kbd: isMac ? '⌘O' : 'Strg+O', run: openDialog },
    '-',
    { label: 'Jetzt speichern', kbd: isMac ? '⌘S' : 'Strg+S', run: () => save().then(() => toast('Lokal gespeichert')) },
    { label: 'Duplizieren', run: async () => { if (!state.rec) return; await save(); const r = { ...clone(state.rec), id: uid(), name: state.rec.name + ' (Kopie)', updated: 0 }; await open(r); await save(); } },
    { label: 'Startseite', run: async () => { await save(); state.rec = null; welcome(); } },
  ]);
  menu($('#b-import'), cfg.imports.map(i => ({ label: i.label, run: async () => { const f = await pickFile(i.accept); if (f) importFile(f); } })));
  menu($('#b-export'), cfg.exports.map(x => ({ label: x.label, run: () => doExport(x) })));
  menu($('#b-view'), [
    { label: 'Erscheinungsbild: Automatisch', run: () => setPrefs({ theme: 'auto' }) },
    { label: 'Erscheinungsbild: Hell', run: () => setPrefs({ theme: 'light' }) },
    { label: 'Erscheinungsbild: Dunkel', run: () => setPrefs({ theme: 'dark' }) },
    '-',
    { label: 'Glas: Automatisch', run: () => setPrefs({ glass: 'auto' }) },
    { label: 'Glas: Immer', run: () => setPrefs({ glass: 'glass' }) },
    { label: 'Transparenz reduzieren', run: () => setPrefs({ glass: 'solid' }) },
    { label: 'Lichtbrechung ein/aus', run: () => { const p = setPrefs({ lens: prefs().lens === false }); toast(p.lens === false ? 'Lichtbrechung aus' : 'Lichtbrechung an (nur Chromium/Electron)'); } },
    '-',
    { label: 'Rückgängig-Tiefe …', run: async () => { const v = await ask('Rückgängig-Tiefe', 'Schritte (20–1000)', String(prefs().undo || 200)); const n = Math.max(20, Math.min(1000, parseInt(v) || 200)); if (v != null) { setPrefs({ undo: n }); hist.limit = n; toast(`${n} Schritte`); } } },
    { label: 'Tastenkürzel anzeigen', kbd: isMac ? '⌘/' : 'Strg+/', run: () => showKeys() },
  ]);
  function showKeys() {
    const base = [['Speichern', isMac ? '⌘S' : 'Strg+S'], ['Öffnen', isMac ? '⌘O' : 'Strg+O'], ['Neu', isMac ? '⌥⌘N' : 'Alt+N'], ['Rückgängig', isMac ? '⌘Z' : 'Strg+Z'], ['Wiederholen', isMac ? '⇧⌘Z' : 'Strg+Y']];
    const all = [...base, ...(cfg.keys || [])];
    dialog({ title: `Tastenkürzel · ${cfg.name}`, body: `<table style="width:100%;border-collapse:collapse">${all.map(([a, k]) => `<tr><td style="padding:5px 0">${esc(a)}</td><td style="text-align:right"><kbd class="pill">${esc(k)}</kbd></td></tr>`).join('')}</table>` });
  }
  api.showKeys = showKeys;
  $('#b-hist').onclick = () => {
    const items = hist.u.map((e, i) => ({ i, label: e.label || 'Änderung' }));
    const body = document.createElement('div'); body.className = 'os-list';
    body.innerHTML = `<p class="mute">${hist.u.length} von höchstens ${hist.limit} Schritten. Ein Klick springt zurück an diese Stelle; Wiederholen bleibt möglich.</p>` + (items.length ? '' : '<p>Noch keine Änderungen.</p>');
    const p = dialog({ title: 'Verlauf', body, actions: [{ label: 'Schließen', value: null }] });
    items.reverse().forEach((it, k) => { const b = document.createElement('button'); b.innerHTML = `<span>${esc(it.label)}</span><small class="mute">${k === 0 ? 'zuletzt' : `−${k + 1}`}</small>`; b.onclick = () => { for (let n = 0; n <= k; n++) undo(); $('.os-dlg')?.remove(); toast(`${k + 1} Schritt(e) zurück`); }; body.appendChild(b); });
    return p;
  };
  nameEl.addEventListener('input', () => state.rec && markDirty());
  document.addEventListener('keydown', e => {
    const inField = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
    if (mod(e) && e.key === '/') { e.preventDefault(); showKeys(); }
    else if (mod(e) && e.key.toLowerCase() === 's') { e.preventDefault(); save().then(() => toast('Lokal gespeichert')); }
    else if (mod(e) && e.key.toLowerCase() === 'o') { e.preventDefault(); openDialog(); }
    else if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); newDoc(false); }
    else if (!inField || cfg.ownUndoInFields === false) {
      if (mod(e) && e.key.toLowerCase() === 'z' && !e.shiftKey) { if (inField && cfg.nativeUndo) return; e.preventDefault(); undo(); }
      else if (mod(e) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { if (inField && cfg.nativeUndo) return; e.preventDefault(); redo(); }
    }
  });
  // Dateien auf das Fenster ziehen
  addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  addEventListener('drop', e => { const f = e.dataTransfer?.files?.[0]; if (f && !e.defaultPrevented) { e.preventDefault(); importFile(f); } });
  addEventListener('beforeunload', () => { if (state.dirty) save(); });
  (async () => {
    let last = null; try { last = localStorage.getItem(KEY); } catch {}
    const fin = p => Promise.resolve(p);
    const hash = location.hash.slice(1);
    if (hash === 'beispiel' || hash === 'sample') return fin(newDoc(true));
    if (hash === 'neu' || hash === 'new') return fin(newDoc(false));
    const r = last && await store.get(cfg.id, last);
    if (r && hash !== 'start') await open(r); else await welcome();
    return fin();
  })();
  window.__openApp = { api, cfg, state, save, newDoc, importFile, exportAs: (ext) => doExport(cfg.exports.find(x => x.ext === ext)) };
  return api;
}
