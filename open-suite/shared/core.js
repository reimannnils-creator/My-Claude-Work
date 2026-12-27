// Open Suite · gemeinsamer Kern: Projektablage (IndexedDB), Rückgängig, Rahmen, Import/Export, ZIP, Dialoge.
// Jede App ruft createApp({...}) auf. Keine Netzwerkzugriffe, keine Konten.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const clone = o => structuredClone(o);
// Tiefe Kopie für Schnappschüsse: Zeichenketten (auch große Bilder als Data-URL) werden geteilt, das spart Speicher im Verlauf
const same = (a, b) => { if (a === b) return true; if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false; const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => same(a[x], b[x])); };
const deep = o => Array.isArray(o) ? o.map(deep) : o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype ? Object.fromEntries(Object.entries(o).filter(e => e[1] !== undefined).map(([k, v]) => [k, deep(v)])) : o;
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
  play: '<path d="M7 4v16l13-8z"/>', tostart: '<path d="M6 5v14M19 5v14L9 12z"/>', toend: '<path d="M18 5v14M5 5v14l10-7z"/>', fprev: '<path d="M17 5v14L7 12z"/>', fnext: '<path d="M7 5v14l10-7z"/>', pause: '<path d="M7 4v16M17 4v16"/>', stop: '<rect x="6" y="6" width="12" height="12"/>',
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
  hr: '<path d="M4 12h16"/>', page: '<path d="M6 3h9l4 4v14H6z"/>', print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17v.5"/>', key: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h1M11 10h1M15 10h2M7 14h10"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', comment: '<path d="M4 5h16v11H9l-5 4z"/>', rename: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', chev: '<path d="m9 6 6 6-6 6"/>', caret: '<path d="m6 9 6 6 6-6"/>', sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>', sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', ruler: '<path d="M3 8h18v8H3z"/><path d="M7 8v4M11 8v3M15 8v4M19 8v3"/>', dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V4h12"/>', share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v8h14v-8"/>',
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
  push(snapshot, label = '') { this.u.push({ s: deep(snapshot), label }); if (this.u.length > this.limit) this.u.shift(); this.r = []; this.onchange(); }
  undo(current) { const e = this.u.pop(); if (!e) return null; this.r.push({ s: deep(current), label: e.label }); this.onchange(); return e.s; }
  redo(current) { const e = this.r.pop(); if (!e) return null; this.u.push({ s: deep(current), label: e.label }); this.onchange(); return e.s; }
  drop() { this.u.pop(); this.onchange(); }
  clear() { this.u = []; this.r = []; this.onchange(); }
  get canUndo() { return this.u.length > 0; } get canRedo() { return this.r.length > 0; }
}

// ---------- Native Hülle (macOS/iOS: WKWebView) ----------
// window.webkit.messageHandlers.open: {cmd:'save'|'print'|'theme'} → Promise. Windows (WebView2) und Browser nutzen die Standardwege.
export const NATIVE = window.webkit?.messageHandlers?.open || null;
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
async function nativeSave(name, blob) {
  // in Stücken übertragen, damit große Videos den Speicher nicht sprengen
  const id = uid(), STEP = 3 * 1024 * 1024;
  for (let o = 0; o < blob.size || o === 0; o += STEP) await NATIVE.postMessage({ cmd: 'chunk', id, data: await b64(blob.slice(o, o + STEP)) });
  return NATIVE.postMessage({ cmd: 'save', id, name });
}
export const doPrint = () => NATIVE ? NATIVE.postMessage({ cmd: 'print', name: document.title }) : window.print();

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
  if (NATIVE) { const r = await nativeSave(filename, blob); if (r === 'saved') toast(`Gespeichert: ${filename}`); return r === 'saved'; }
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
    if (pop.classList.contains('open') && btn.closest('.os-tools,.os-tabs')) { document.body.appendChild(pop); const r = btn.getBoundingClientRect(); Object.assign(pop.style, { position: 'fixed', top: r.bottom + 8 + 'px', left: Math.min(r.left, innerWidth - 250) + 'px', right: 'auto' }); } });
  document.addEventListener('click', () => pop.classList.remove('open'));
}
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
export const kbd = s => isMac ? s.replace(/Strg\+(?=Mausrad|Klick)/g, '⌘ + ').replace(/Umschalt\+Strg\+|Strg\+Umschalt\+/g, '⇧⌘').replace(/Strg\+Alt\+/g, '⌥⌘').replace(/Strg\+/g, '⌘').replace(/Umschalt\+/g, '⇧').replace(/Alt\+/g, '⌥') : s; // Tastennamen für den Mac
export const mod = e => isMac ? e.metaKey : e.ctrlKey;

// Hinweise in der Oberfläche nennen Strg; auf Apple-Geräten zeigen sie ⌘. Nur Titel, Kürzel und Hilfetexte, nie Dokumentinhalte.
function macKeys() {
  const T = 'kbd,.kbd,p.mute,small', fix = r => { if (r.nodeType !== 1 || r.isContentEditable) return;
    for (const e of [r, ...r.querySelectorAll('[title]')]) if (e.title && /Strg|Umschalt\+|Alt\+/.test(e.title)) e.title = kbd(e.title);
    for (const e of [...(r.matches(T) ? [r] : []), ...r.querySelectorAll(T)]) { if (e.isContentEditable) continue; for (const n of e.childNodes) if (n.nodeType === 3 && /Strg\+|Umschalt\+|Alt\+/.test(n.data)) n.data = kbd(n.data); } };
  fix(document.body); new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) fix(n); }).observe(document.body, { childList: true, subtree: true });
}

// ---------- Darstellung (Thema, Glasstufe, Undo-Tiefe) ----------
export function prefs() { try { return JSON.parse(localStorage.getItem('open-suite:prefs') || '{}'); } catch { return {}; } }
export function setPrefs(p) { const n = { ...prefs(), ...p }; try { localStorage.setItem('open-suite:prefs', JSON.stringify(n)); } catch {} applyPrefs(); return n; }
const isChromium = !!window.chrome || /Chrome\/|Electron\//.test(navigator.userAgent);
const isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
let THEME = null;
export function applyPrefs() {
  const p = prefs(), r = document.documentElement;
  const light = p.theme === 'light' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  r.dataset.theme = light ? 'light' : 'dark';
  NATIVE?.postMessage({ cmd: 'theme', light });
  if (THEME !== null && THEME !== light) requestAnimationFrame(() => dispatchEvent(new Event('os-theme'))); // Zeichenflächen lesen die Farben beim Zeichnen
  THEME = light;
  r.classList.toggle('solid', p.glass === 'solid');
  r.classList.toggle('glass-force', p.glass === 'glass');
  r.classList.toggle('lens', p.glass !== 'solid' && p.lens !== false && isChromium && !isSafari);
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (prefs().theme === 'auto') applyPrefs(); });
// T2: Glanzlicht folgt dem Zeiger (nur Position als CSS-Variable, kein Layout)
addEventListener('pointermove', e => { const t = e.target.closest?.('.os-top,.os-tools,.side,.os-pop'); if (!t) return; const b = t.getBoundingClientRect(); t.style.setProperty('--gx', ((e.clientX - b.left) / b.width * 100).toFixed(1) + '%'); t.style.setProperty('--gy', ((e.clientY - b.top) / b.height * 100).toFixed(1) + '%'); }, { passive: true });


// ---------- Menüband (Registerkarten + Gruppenleiste darunter) ----------
// App-Spezifikation: cfg.ribbon = (api, G) => [{ id:'Start', groups:[ G(0), G(1), [B(...), M(...)] ] }, ...]
// G(i,…) liefert die vorhandenen Knoten der i-ten Gruppe der alten Werkzeugleiste (verschoben, nicht kopiert: IDs und Handler bleiben).
const KW = [[/tabelle|raster/i, 'table'], [/bild|foto|grafik/i, 'image'], [/link|verkn/i, 'link'], [/kommentar|notiz/i, 'comment'], [/fett/i, 'bold'], [/kursiv/i, 'italic'], [/unterstr/i, 'under'], [/durchgestr/i, 'strike'], [/liste|aufz/i, 'list'], [/nummer/i, 'olist'], [/zitat/i, 'quote'], [/code|skript/i, 'code'], [/such|find|ersetz/i, 'search'], [/text/i, 'text'], [/diagramm|chart|säule|balken/i, 'chart'], [/form|rechteck/i, 'rect'], [/ellipse|kreis/i, 'ellipse'], [/linie|strich/i, 'line'], [/pfeil/i, 'arrow'], [/löschen|entfern/i, 'trash'], [/kopier|dupli/i, 'copy'], [/ausschn/i, 'cut'], [/sperr|schütz/i, 'lock'], [/anzeig|ansicht|vorschau|lesen/i, 'eye'], [/druck/i, 'print'], [/seite|umbruch|layout/i, 'page'], [/ebene|reihenfolge|anordn/i, 'layers'], [/vorn/i, 'front'], [/hinten/i, 'back'], [/stern|favorit/i, 'star'], [/audio|ton|stimme|mikro/i, 'mic'], [/welle|spur/i, 'wave'], [/zoom|größe|vergr/i, 'zoomin'], [/einstell|option|eigensch/i, 'sliders'], [/info|statistik|wort/i, 'info'], [/hilfe|über/i, 'help'], [/zeit|verlauf|datum/i, 'clock'], [/neu|hinzu|einfüg/i, 'plus'], [/exp|teilen|speichern/i, 'share'], [/import|öffnen/i, 'open'], [/rück/i, 'undo'], [/wieder/i, 'redo'], [/farbe|füll/i, 'fill'], [/stift|zeichn/i, 'pen'], [/radier/i, 'eraser'], [/zuschn|crop/i, 'crop'], [/ausricht|links/i, 'align'], [/zentr/i, 'alignc'], [/rechts/i, 'alignr'], [/gitter|raster/i, 'grid'], [/abspiel|start|präsent/i, 'play']];
const autoIcon = l => { for (const [re, n] of KW) if (re.test(l)) return n; return 'sparkle'; };
export const B = (icon, label, run, o = {}) => ({ k: 'b', icon: icon || autoIcon(label), label, run, ...o });
export const M = (icon, label, items, o = {}) => ({ k: 'm', icon: icon || autoIcon(label), label, items, ...o });
export const S = (label, opts, get, set, o = {}) => ({ k: 's', label, opts, get, set, ...o });
export const NUM = (label, get, set, min, max, step = 1, o = {}) => ({ k: 'n', label, get, set, min, max, step, ...o });
export const CL = (label, get, set, o = {}) => ({ k: 'c', label, get, set, ...o });
export const T = text => ({ k: 't', text });
// Menüeinträge eines vorhandenen menu()-Knopfs als Schaltflächen (z. B. alter „Einfügen ▾“-Knopf)
export const MI = (items, o = {}) => (items || []).filter(i => i !== '-').map(i => B(i.icon, i.label, i.run, { title: i.kbd ? `${i.label} (${i.kbd})` : i.label, ...o }));

function ribbonBuild({ work, spec, cmds, onRefresh }) {
  const old = $('.os-tools', work); const oldGroups = [[]];
  if (old) [...old.children].forEach(c => { if (c.classList.contains('sep')) { oldGroups.push([]); return; } if (c.tagName === 'SPAN' && /flex:\s*1/.test(c.getAttribute('style') || '')) return; oldGroups[oldGroups.length - 1].push(c); });
  const used = new Set();
  const G = (...ix) => ix.flatMap(i => { (oldGroups[i] || []).forEach(n => used.add(n)); return oldGroups[i] || []; });
  const pick = (...sel) => sel.map(q => $(q, old || work)).filter(Boolean).map(n => (used.add(n), n));
  return { old, G, pick, finish(tabs) {
    const rib = document.createElement('div'); rib.className = 'os-tools os-rib'; rib.setAttribute('role', 'toolbar');
    const tabbar = $('#ostabs'); const keep = tabbar.querySelector('.file'); tabbar.replaceChildren(keep);
    const refreshers = [];
    const lab = (el, t) => { if (t) { el.title = el.title || t; el.setAttribute('aria-label', t); } };
    const mk = (it, tabId) => {
      if (it instanceof Node) { return it; }
      if (it.k === 't') { const e = document.createElement('span'); e.className = 'rt'; e.textContent = it.text; return e; }
      if (it.k === 'b' || it.k === 'm') {
        const e = document.createElement('button'); e.className = 'tb ' + (it.s ? 'sm' : 'lg') + (it.k === 'm' ? ' hasm' : ''); e.type = 'button'; e.dataset.rl = it.label;
        const car = it.k === 'm' ? `<svg class="car" viewBox="0 0 24 24" aria-hidden="true">${IC.caret}</svg>` : '';
        e.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${IC[it.icon] || IC.sparkle}</svg>${it.label ? `<span>${esc(it.label)}${it.s ? car : ''}</span>` : ''}${it.s ? '' : car}`;
        lab(e, it.title || it.label);
        if (it.k === 'b') { e.onmousedown = ev => { if (it.keepFocus !== false) ev.preventDefault(); }; e.onclick = () => { it.run?.(); setTimeout(onRefresh, 30); }; cmds.push({ label: it.label, tab: tabId, run: () => it.run?.(), icon: it.icon }); if (it.on) refreshers.push(() => e.classList.toggle('on', !!it.on())); if (it.enabled) refreshers.push(() => { e.disabled = !it.enabled(); }); }
        else { e._menuItems = typeof it.items === 'function' ? it.items : () => it.items; if (Array.isArray(it.items)) it.items.forEach(m => m !== '-' && cmds.push({ label: `${it.label} › ${m.label}`, tab: tabId, run: m.run, icon: m.icon || it.icon })); }
        return e;
      }
      if (it.k === 's') { const wrap = document.createElement('label'); wrap.className = 'rs'; const sel = document.createElement('select'); sel.className = 'inp'; if (it.w) sel.style.width = it.w + 'px'; lab(sel, it.label); sel.innerHTML = it.opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}">${esc(l)}</option>`; }).join(''); sel.onchange = () => { it.set(sel.value); setTimeout(onRefresh, 30); }; wrap.appendChild(sel); refreshers.push(() => { if (it.get && document.activeElement !== sel) { const v = it.get(); if (v != null) { sel.value = v; if (sel.selectedIndex < 0 && +v > 0 && /%$/.test(sel.options[0]?.textContent || '')) { let x = sel.querySelector('[data-x]'); if (!x) { x = new Option(); x.dataset.x = 1; x.hidden = true; sel.append(x); } x.value = v; x.textContent = Math.round(v * 100) + ' %'; sel.value = v; } } } }); cmds.push({ label: it.label, tab: tabId, run: () => sel.focus(), icon: 'sliders' }); return wrap; }
      if (it.k === 'n') { const wrap = document.createElement('label'); wrap.className = 'rs rn'; wrap.innerHTML = `<span>${esc(it.label)}</span>`; const inp = document.createElement('input'); inp.type = 'number'; inp.className = 'inp'; inp.min = it.min; inp.max = it.max; inp.step = it.step; inp.style.width = (it.w || 62) + 'px'; inp.onchange = () => { it.set(+inp.value); setTimeout(onRefresh, 30); }; wrap.appendChild(inp); refreshers.push(() => { if (document.activeElement !== inp) inp.value = it.get(); }); cmds.push({ label: it.label, tab: tabId, run: () => inp.focus(), icon: 'sliders' }); return wrap; }
      if (it.k === 'c') { const wrap = document.createElement('label'); wrap.className = 'rs rc'; wrap.title = it.label; const inp = document.createElement('input'); inp.type = 'color'; inp.setAttribute('aria-label', it.label); inp.oninput = () => it.set(inp.value); wrap.append(inp, Object.assign(document.createElement('span'), { textContent: it.label })); refreshers.push(() => { const v = it.get?.(); if (v && /^#[0-9a-f]{6}$/i.test(v)) inp.value = v; }); cmds.push({ label: it.label, tab: tabId, run: () => inp.click(), icon: 'fill' }); return wrap; }
      return document.createElement('span');
    };
    tabs.forEach((t, ti) => {
      const pane = document.createElement('div'); pane.className = 'pane'; pane.dataset.tab = t.id; pane.hidden = true;
      const grs = t.groups.filter(g => g && (Array.isArray(g) ? g.length : g.items?.length));
      grs.forEach((g, gi) => {
        const items = Array.isArray(g) ? g : g.items, label = g.label, rows = g.rows || 3;
        const gr = document.createElement('div'); gr.className = 'rg'; const body = document.createElement('div'); body.className = 'rgi'; let stack = null;
        for (const it of items) {
          const small = it instanceof Node || it.k === 's' || it.k === 'n' || it.k === 'c' || it.k === 't' || it.s;
          const n = mk(it, t.id);
          if (small) { if (!stack) { stack = document.createElement('div'); stack.className = 'stack'; stack.style.setProperty('--rows', rows); body.appendChild(stack); } stack.appendChild(n); }
          else { stack = null; body.appendChild(n); }
          if (n.tagName === 'BUTTON' && n._menuItems) menuLazy(n, n._menuItems);
        }
        gr.appendChild(body); if (label) { const l = document.createElement('div'); l.className = 'rgl'; l.textContent = label; gr.appendChild(l); }
        pane.appendChild(gr);
      });
      rib.appendChild(pane);
      const tb = document.createElement('button'); tb.className = 'tab'; tb.type = 'button'; tb.textContent = t.id; tb.dataset.tab = t.id; tb.setAttribute('role', 'tab'); tabbar.appendChild(tb);
    });
    const show = id => { $$('.pane', rib).forEach(p => p.hidden = p.dataset.tab !== id); $$('.tab', tabbar).forEach(b => { const on = b.dataset.tab === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); try { sessionStorage.setItem('os:tab:' + (window.__openApp?.cfg.id || ''), id); } catch {} onRefresh(); };
    tabbar.onclick = e => { const b = e.target.closest('.tab'); if (b) show(b.dataset.tab); };
    rib.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { rib.scrollLeft += e.deltaY; } }, { passive: true });
    if (old) old.replaceWith(rib); else work.prepend(rib);
    const below = tabs.below; $('.os-below', work)?.remove(); if (below?.length) { const bl = document.createElement('div'); bl.className = 'os-below'; below.forEach(n => bl.appendChild(n)); rib.after(bl); document.documentElement.style.setProperty('--below-h', '42px'); } else document.documentElement.style.setProperty('--below-h', '0px');
    const ids = tabs.map(t => t.id); let first = ids[0]; try { const s = sessionStorage.getItem('os:tab:' + (window.__openApp?.cfg.id || '')); if (ids.includes(s)) first = s; } catch {}
    show(first);
    const rest = oldGroups.flat().filter(n => !n.isConnected); $('.os-old', work)?.remove(); if (rest.length) { const keep = document.createElement('div'); keep.className = 'os-old'; keep.hidden = true; rest.forEach(n => keep.appendChild(n)); work.appendChild(keep); }
    return { refresh: () => refreshers.forEach(f => { try { f(); } catch {} }), show };
  } };
}
// Menü, dessen Einträge erst beim Öffnen berechnet werden
function menuLazy(btn, itemsFn) {
  const wrap = document.createElement('div'); wrap.className = 'os-menu'; btn.replaceWith(wrap); wrap.appendChild(btn);
  const pop = document.createElement('div'); pop.className = 'os-pop'; pop.setAttribute('role', 'menu'); wrap.appendChild(pop);
  const fill = () => { pop.innerHTML = ''; for (const it of itemsFn()) { if (it === '-') { pop.appendChild(document.createElement('hr')); continue; } const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.innerHTML = `<span>${esc(it.label)}</span>${it.kbd ? `<kbd>${esc(it.kbd)}</kbd>` : ''}`; b.onclick = () => { pop.classList.remove('open'); it.run(); }; pop.appendChild(b); } };
  btn.addEventListener('click', e => { e.stopPropagation(); $$('.os-pop.open').forEach(p => p !== pop && p.classList.remove('open')); fill(); pop.classList.toggle('open'); if (pop.classList.contains('open')) { document.body.appendChild(pop); const r = btn.getBoundingClientRect(); Object.assign(pop.style, { position: 'fixed', top: r.bottom + 6 + 'px', left: Math.max(8, Math.min(r.left, innerWidth - 260)) + 'px', right: 'auto', maxHeight: (innerHeight - r.bottom - 16) + 'px', overflowY: 'auto' }); } });
  document.addEventListener('click', () => pop.classList.remove('open'));
}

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
      <div class="os-grp plain"><div class="os-brand" title="${esc(cfg.name)}"><img src="${cfg.icon}" alt="${esc(cfg.name)}"></div>
      <div class="os-title"><input class="os-name" id="docname" aria-label="Dokumentname" value=""><span class="os-state" id="docstate" role="status"></span></div></div>
      <div class="os-sp"></div>
      <div class="os-search" id="cmdbox"><svg viewBox="0 0 24 24" aria-hidden="true">${IC.search}</svg><input id="cmdq" type="search" placeholder="Suchen (Alt+Q)" aria-label="Befehle suchen" autocomplete="off" spellcheck="false"><div class="os-pop os-cmdres" id="cmdres" role="listbox"></div></div>
      <div class="os-sp"></div>
      <div class="os-grp os-panels" id="panelbtns" hidden></div>
      <button class="os-btn icon os-find" id="b-find" title="Befehle suchen" aria-label="Befehle suchen">${ic('search')}</button>
      <div class="os-grp"><button class="os-btn icon" id="b-undo" title="Rückgängig (${isMac ? '⌘Z' : 'Strg+Z'})" aria-label="Rückgängig">${ic('undo')}</button>
      <button class="os-btn icon" id="b-redo" title="Wiederholen (${isMac ? '⌘⇧Z' : 'Strg+Y'})" aria-label="Wiederholen">${ic('redo')}</button>
      <button class="os-btn icon" id="b-hist" title="Verlauf" aria-label="Verlauf">${ic('clock')}</button>
      <button class="os-btn icon" id="b-view" title="Darstellung" aria-label="Darstellung">${ic('sun')}</button></div>
      <button class="os-btn pri" id="b-export">${ic('share', 'Exportieren')}</button>
    </header>
    <nav class="os-tabs" id="ostabs" aria-label="Menüband"></nav>
    <div id="work"></div>`;
  applyPrefs();
  const work = $('#work'), nameEl = $('#docname'), stEl = $('#docstate');
  const setState = t => stEl.textContent = t;
  hist.onchange = () => { $('#b-undo').disabled = !hist.canUndo; $('#b-redo').disabled = !hist.canRedo; };
  hist.onchange();

  const snap = () => deep(cfg.snapshot ? cfg.snapshot() : cfg.get()); // immer eine Kopie, nie das lebende Dokument
  // Nach jeder Änderung, sobald der Befehl ganz fertig ist: Stand festhalten; Schritte ohne Wirkung fliegen wieder raus
  let tick = null;
  function settle(t) {
    const first = !tick, rec = state.rec; tick = t;
    if (first) queueMicrotask(() => { const e = tick?.entry; tick = null; if (state.rec !== rec || state.loading) return; state.before = snap(); if (e && hist.u.at(-1) === e && same(e.s, state.before)) { hist.drop(); state.lastType = 0; } });
  }
  const restore = x => cfg.restore ? cfg.restore(x) : cfg.load(x);
  const api = {
    hist, toast, dialog, download,
    // App meldet eine Änderung: vorher Schnappschuss für Undo
    commit(label) {
      if (!state.rec || state.loading) return;
      if (tick?.pushed) hist.u.at(-1).label = label;                       // Befehl hat vorher schon ein Eingabe-Ereignis ausgelöst: ein Schritt, nicht zwei
      else hist.push(tick ? tick.before : state.before ?? snap(), label);
      state.before = snap(); state.lastType = 0; settle({ pushed: true, entry: hist.u.at(-1) }); markDirty();
    },
    // Für fortlaufende Eingaben (Tippen): Schnappschuss höchstens alle 800 ms
    typing() {
      if (!state.rec || state.loading) return; const now = Date.now(), before = state.before ?? snap(), pushed = !state.lastType || now - state.lastType > 800;
      if (pushed) hist.push(before, 'Eingabe'); state.lastType = now; settle({ pushed, before, entry: pushed ? hist.u.at(-1) : null }); markDirty();
    },
    get name() { return nameEl.value; },
    async save() { return save(); },
  };
  function markDirty() { state.dirty = true; setState('Nicht gespeichert'); clearTimeout(state.saving); state.saving = setTimeout(save, 1200); }
  // Laden ist asynchron (Bilder, Töne). Bis das Dokument ganz da ist, wartet alles andere: Speichern, Export, Rückgängig, nächstes Öffnen.
  let queue = Promise.resolve(), life = new AbortController(); // api.signal endet mit dem Dokument: Listener der App laufen nie doppelt
  function exclusive(fn, block = true) { const p = queue.then(async () => { state.loading = true; if (block) work.inert = true; try { return await fn(); } finally { state.loading = false; if (block) work.inert = false; } }); queue = p.catch(() => {}); return p; }
  async function save() {
    if (state.loading) await queue;
    return saveNow();
  }
  async function saveNow() {
    if (!state.rec) return;
    clearTimeout(state.saving);
    state.rec.name = nameEl.value || 'Unbenannt'; state.rec.data = cfg.get(); state.rec.updated = Date.now();
    await store.put(state.rec); state.dirty = false; setState('Lokal gespeichert ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
    try { localStorage.setItem(KEY, state.rec.id); } catch {}
  }
  const open = rec => exclusive(async () => {
    if (state.dirty) await saveNow(); clearTimeout(state.saving); // letzte Änderungen am bisherigen Dokument sichern
    state.rec = rec; nameEl.value = rec.name; hist.clear(); setState('Wird geöffnet …');
    try { work.innerHTML = ''; life.abort(); life = new AbortController(); api.signal = life.signal; cfg.mount(work, api); await cfg.load(clone(rec.data)); state.before = snap(); }
    catch (e) { console.error(e); state.rec = null; state.dirty = false; clearTimeout(state.saving); nameEl.value = ''; setState(''); await welcome(); dialog({ title: 'Dokument lässt sich nicht öffnen', body: `<p>„${esc(rec.name)}“ ist beschädigt oder in einem unbekannten Format. Die gespeicherte Datei bleibt unverändert.</p>` }); throw e; }
    mountRibbon(); mountPanels();
    setState(rec.updated ? 'Geöffnet' : 'Neu'); try { localStorage.setItem(KEY, rec.id); } catch {}
    document.body.dataset.doc = '1'; rib?.refresh();
  });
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
      b.onclick = async () => { pick = m.id; $('.os-dlg').remove(); const r = await store.get(cfg.id, m.id); if (r) await open(r).catch(() => {}); };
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
    $$('.os-recent button').forEach(b => b.onclick = async () => { const r = await store.get(cfg.id, b.dataset.id); if (r) await open(r).catch(() => {}); });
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
      if (data.__merge && state.rec) { hist.push(state.before ?? snap(), 'Import'); await exclusive(async () => { await cfg.load(data.doc); state.before = snap(); }); markDirty(); toast(`Eingefügt: ${f.name}`); return; }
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
  const undo = () => exclusive(async () => { if (!state.rec) return; const s = hist.undo(snap()); if (s) { await restore(s); state.before = snap(); markDirty(); } }, false);
  const redo = () => exclusive(async () => { if (!state.rec) return; const s = hist.redo(snap()); if (s) { await restore(s); state.before = snap(); markDirty(); } }, false);
  api.undo = undo; api.redo = redo;
  $('#b-undo').onclick = undo; $('#b-redo').onclick = redo;
  // ---------- Datei-Menü (Registerkarte „Datei“) und Befehlssuche ----------
  const cmds = []; let rib = null;
  const tabsEl = $('#ostabs'); tabsEl.innerHTML = '<button class="tab file" id="b-file" type="button" aria-haspopup="menu">Datei</button>';
  const K = (a, b) => isMac ? a : b;
  function infoDialog() {
    const r = state.rec; if (!r) return toast('Kein Dokument geöffnet');
    let size = 0; try { size = JSON.stringify(cfg.get()).length; } catch {}
    const row = (a, b) => `<tr><td style="padding:5px 14px 5px 0;color:var(--mute)">${esc(a)}</td><td>${esc(b)}</td></tr>`;
    dialog({ title: 'Informationen', body: `<table>${row('Name', nameEl.value)}${row('App', cfg.name)}${row('Dateiformat', '.' + (cfg.ext || 'json'))}${row('Erstellt', new Date(r.created).toLocaleString('de-DE'))}${row('Zuletzt gespeichert', r.updated ? new Date(r.updated).toLocaleString('de-DE') : '—')}${row('Größe (JSON)', (size / 1024).toFixed(1) + ' KB')}${row('Speicherort', 'Lokal in diesem Browser (IndexedDB), nichts wird gesendet')}${row('Rückgängig-Schritte', String(hist.u.length))}</table>` });
  }
  const dupLocal = async () => { if (!state.rec) return; await save(); const r = { ...clone(state.rec), id: uid(), name: state.rec.name + ' (Kopie)', updated: 0 }; await open(r); await save(); };
  const fileItems = () => [
    { label: 'Neu', icon: 'new', sub: [{ label: 'Leeres Dokument', kbd: K('⌥⌘N', 'Alt+N'), run: () => newDoc(false) }, { label: 'Beispiel öffnen', run: () => newDoc(true) }] },
    { label: 'Öffnen', icon: 'open', sub: [{ label: 'Lokal gespeicherte …', kbd: K('⌘O', 'Strg+O'), run: openDialog }, { label: 'Datei importieren …', run: doImport }, '-', ...cfg.imports.map(i => ({ label: i.label, run: async () => { const f = await pickFile(i.accept); if (f) importFile(f); } }))] },
    '-',
    { label: 'Speichern', icon: 'save', kbd: K('⌘S', 'Strg+S'), run: () => save().then(() => toast('Lokal gespeichert')) },
    { label: 'Kopie speichern', icon: 'dup', sub: [{ label: 'Lokal duplizieren', run: dupLocal }, '-', ...cfg.exports.map(x => ({ label: `Als ${x.label} herunterladen`, run: () => doExport(x) }))] },
    { label: 'Exportieren', icon: 'share', sub: cfg.exports.map(x => ({ label: x.label, run: () => doExport(x) })) },
    { label: 'Drucken', icon: 'print', kbd: K('⌘P', 'Strg+P'), run: doPrint },
    '-',
    { label: 'Umbenennen', icon: 'rename', run: () => { nameEl.focus(); nameEl.select(); } },
    { label: 'Versionsverlauf', icon: 'clock', run: () => $('#b-hist').click() },
    { label: 'Informationen', icon: 'info', run: infoDialog },
    '-',
    { label: 'Startseite', icon: 'page', run: async () => { await save(); state.rec = null; welcome(); } },
    { label: 'Tastenkürzel', icon: 'key', kbd: K('⌘/', 'Strg+/'), run: () => showKeys() },
  ];
  const fileCmds = it => it === '-' ? [] : it.sub ? it.sub.filter(m => m !== '-').map(m => ({ label: `Datei › ${it.label} › ${m.label}`, tab: 'Datei', run: m.run, icon: it.icon })) : [{ label: `Datei › ${it.label}`, tab: 'Datei', run: it.run, icon: it.icon }];
  let filePop = null, fileSub = null;
  const closeFile = () => { filePop?.remove(); fileSub?.remove(); filePop = fileSub = null; $('#b-file').classList.remove('open'); };
  $('#b-file').addEventListener('click', e => {
    e.stopPropagation(); if (filePop) return closeFile();
    $$('.os-pop.open').forEach(p => p.classList.remove('open'));
    const pop = document.createElement('div'); pop.className = 'os-pop open os-file'; pop.setAttribute('role', 'menu');
    const r = e.currentTarget.getBoundingClientRect(); Object.assign(pop.style, { position: 'fixed', top: r.bottom + 4 + 'px', left: Math.max(8, r.left - 6) + 'px', right: 'auto' });
    pop.innerHTML = `<div class="fstate"><svg viewBox="0 0 24 24">${IC.check}</svg><span>${esc(stEl.textContent || 'Lokal gespeichert')}</span></div>`;
    const closeSub = () => { fileSub?.remove(); fileSub = null; };
    for (const it of fileItems()) {
      if (it === '-') { pop.appendChild(document.createElement('hr')); continue; }
      const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.innerHTML = `<svg viewBox="0 0 24 24">${IC[it.icon] || ''}</svg><span>${esc(it.label)}</span>${it.kbd ? `<kbd>${esc(it.kbd)}</kbd>` : ''}${it.sub ? `<svg class="chv" viewBox="0 0 24 24">${IC.chev}</svg>` : ''}`;
      const openSub = () => { closeSub(); if (!it.sub) return; const sub = document.createElement('div'); sub.className = 'os-pop open os-file sub'; const br = b.getBoundingClientRect(); Object.assign(sub.style, { position: 'fixed', top: br.top - 6 + 'px', left: br.right + 6 + 'px', right: 'auto' });
        for (const m of it.sub) { if (m === '-') { sub.appendChild(document.createElement('hr')); continue; } const sb = document.createElement('button'); sb.setAttribute('role', 'menuitem'); sb.innerHTML = `<span>${esc(m.label)}</span>${m.kbd ? `<kbd>${esc(m.kbd)}</kbd>` : ''}`; sb.onclick = () => { closeFile(); m.run(); }; sub.appendChild(sb); }
        document.body.appendChild(sub); fileSub = sub; };
      b.onmouseenter = openSub; b.onclick = () => { if (it.sub) return openSub(); closeFile(); it.run(); };
      pop.appendChild(b);
    }
    document.body.appendChild(pop); filePop = pop; e.currentTarget.classList.add('open');
    const off = ev => { if (!ev.target.closest('.os-file') && ev.target.id !== 'b-file') { closeFile(); document.removeEventListener('pointerdown', off, true); } };
    document.addEventListener('pointerdown', off, true);
  });
  const baseCmds = fileItems().flatMap(fileCmds);
  // Befehlssuche (Alt+Q)
  const q = $('#cmdq'), res = $('#cmdres'); let sel = 0, hits = [];
  const draw = () => { res.innerHTML = hits.length ? hits.map((h, i) => `<button role="option" class="${i === sel ? 'on' : ''}" data-i="${i}"><svg viewBox="0 0 24 24">${IC[h.icon] || IC.sparkle}</svg><span>${esc(h.label)}</span><small>${esc(h.tab || '')}</small></button>`).join('') : '<p class="mute" style="padding:8px 10px;margin:0">Kein Befehl gefunden</p>'; res.classList.toggle('open', !!q.value.trim()); };
  const find = () => { const t = q.value.trim().toLowerCase(); sel = 0; if (!t) { hits = []; return draw(); } const words = t.split(/\s+/); hits = cmds.map(c => ({ c, sc: words.every(w => c.label.toLowerCase().includes(w)) ? (c.label.toLowerCase().startsWith(t) ? 0 : c.label.toLowerCase().includes(t) ? 1 : 2) : 9 })).filter(x => x.sc < 9).sort((a, b) => a.sc - b.sc).slice(0, 9).map(x => x.c); draw(); };
  const runCmd = h => { if (!h) return; q.value = ''; hits = []; draw(); try { h.run(); } catch (e) { console.error(e); } };
  q.addEventListener('input', find);
  q.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter') { runCmd(hits[sel]); e.preventDefault(); } else if (e.key === 'Escape') { q.value = ''; find(); q.blur(); } });
  res.addEventListener('mousedown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); runCmd(hits[+b.dataset.i]); } });
  q.addEventListener('blur', () => setTimeout(() => { res.classList.remove('open'); $('#cmdbox').classList.remove('open'); }, 160));
  q.addEventListener('focus', find);
  addEventListener('keydown', e => { if (e.altKey && (e.code === 'KeyQ' || e.key.toLowerCase() === 'q')) { e.preventDefault(); q.focus(); q.select(); } });
  // Menüband für das geöffnete Dokument
  const common = () => ({
    Ansicht: [[B('sun', 'Hell', () => setPrefs({ theme: 'light' }), { title: 'Erscheinungsbild: Hell', on: () => prefs().theme === 'light' }), B('sun', 'Dunkel', () => setPrefs({ theme: 'dark' }), { title: 'Erscheinungsbild: Dunkel', on: () => prefs().theme !== 'light' })], [S('Glas', [['auto', 'Glas: automatisch'], ['glass', 'Glas: immer'], ['solid', 'Transparenz reduzieren']], () => prefs().glass || 'auto', v => setPrefs({ glass: v }), { w: 176 })], [B('full', 'Vollbild', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(), { on: () => !!document.fullscreenElement }), B('print', 'Drucken', doPrint)]],
    Hilfe: [[B('help', 'Hilfe', () => dialog({ title: `${cfg.name} · Hilfe`, body: `<p>${esc(cfg.tagline || '')}</p><p class="mute">Alles bleibt lokal auf diesem Gerät. Mit Alt+Q suchst du jeden Befehl, mit ${K('⌘/', 'Strg+/')} siehst du alle Tastenkürzel.</p>` })), B('key', 'Tastenkombinationen', () => showKeys()), B('search', 'Befehle suchen', () => { $('#cmdbox').classList.add('open'); q.focus(); q.select(); })], [B('info', 'Informationen', infoDialog), B('clock', 'Versionsverlauf', () => $('#b-hist').click())]],
  });
  function mountRibbon() {
    cmds.length = 0; cmds.push(...baseCmds);
    const R = ribbonBuild({ work, cmds, onRefresh: () => rib?.refresh() });
    const nOld = R.old ? [...R.old.children].filter(c => c.classList.contains('sep')).length + 1 : 0;
    const tabs = cfg.ribbon ? cfg.ribbon(api, R.G, R.pick) : [{ id: 'Start', groups: Array.from({ length: nOld }, (_, i) => R.G(i)) }];
    for (const [id, groups] of Object.entries(common())) { let t = tabs.find(x => x.id === id); if (!t) { t = { id, groups: [] }; tabs.push(t); } t.groups.push(...groups); }
    const w = id => ({ Start: 0, Einfügen: 1, Ansicht: 98, Hilfe: 99 }[id] ?? 50);
    tabs.sort((a, b) => w(a.id) - w(b.id));
    rib = R.finish(tabs); api.ribbon = rib; rib.refresh();
  }
  api.refreshRibbon = () => rib?.refresh();
  // Schmale Fenster und Telefone: Seitenpaneele als Blatt von unten, je eine Taste in der Kopfzeile
  function mountPanels() {
    const box = $('#panelbtns'); box.innerHTML = '';
    const sides = $$('.side', work).filter(s => !s.classList.contains('tools-col'));
    const close = () => sides.forEach(s => s.classList.remove('panel-open'));
    sides.forEach(s => {
      const label = s.getAttribute('aria-label') || $('h3', s)?.textContent.trim() || 'Eigenschaften';
      const b = document.createElement('button'); b.className = 'os-btn icon'; b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = ic(s.classList.contains('left') ? 'list' : 'sliders');
      b.onclick = e => { e.stopPropagation(); const on = !s.classList.contains('panel-open'); close(); s.classList.toggle('panel-open', on); };
      box.appendChild(b);
    });
    box.hidden = !sides.length;
    work.addEventListener('pointerdown', e => { if (!e.target.closest('.side')) close(); });
  }
  $('#b-find').onclick = e => { e.stopPropagation(); $('#cmdbox').classList.add('open'); q.focus(); };
  let rt; document.addEventListener('selectionchange', () => { clearTimeout(rt); rt = setTimeout(() => rib?.refresh(), 120); });
  document.addEventListener('pointerup', () => { clearTimeout(rt); rt = setTimeout(() => rib?.refresh(), 120); });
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
    if (r && hash !== 'start') await open(r).catch(() => { try { localStorage.removeItem(KEY); } catch {} }); else await welcome();
    return fin();
  })();
  touchGestures(api);
  if (isMac) macKeys();
  try { navigator.storage?.persist?.(); } catch {}
  window.__openApp = { api, cfg, state, save, newDoc, importFile, __open: r => open(r), exportAs: (ext) => doExport(cfg.exports.find(x => x.ext === ext)) };
  return api;
}

// ---------- Touch: Zwei-Finger-Zoom/-Verschieben, langes Drücken, Doppeltipp ----------
// Die Apps kennen Strg+Mausrad (Zoom), Mausrad (Verschieben), Kontextmenü und Doppelklick; Gesten werden darauf abgebildet.
// Beim Neuzeichnen kann das angetippte Element aus der Seite fallen, seine Touch-Ereignisse erreichen dann kein übergeordnetes Element mehr.
// Deshalb wird schon bei pointerdown (kommt vor touchstart) direkt am Element gelauscht und seine Zeichenfläche gemerkt.
function touchGestures(api) {
  if (!matchMedia('(any-pointer: coarse)').matches) return;
  const SEL = '#ov,#ed,#svg,#cv,#tl,.stage,#wrap,.grid', host = new WeakMap(); let g = null, lp = null, tap = null, base = 0;
  const mid = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) });
  const start = e => {
    clearTimeout(lp); const el = host.get(e.currentTarget); if (!el || el.matches('.grid') && e.touches.length > 1) return;
    if (e.touches.length === 2) {
      // Begonnene Einfinger-Aktion beenden; hat sie schon etwas geändert (Punkt beim Aufsetzen), zurücknehmen
      for (const t of ['pointerup', 'pointercancel']) el.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: e.touches[0].clientX, clientY: e.touches[0].clientY, pointerType: 'touch' }));
      if (api.hist.u.length > base) api.undo(); g = { el, ...mid(e.touches) }; e.preventDefault();
    } else if (e.touches.length === 1) {
      const t = e.touches[0], p = { clientX: t.clientX, clientY: t.clientY }; g = null;
      lp = setTimeout(() => { lp = null; const at = document.elementFromPoint(p.clientX, p.clientY) || el; at.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, ...p })); }, 600);
    }
  };
  const move = e => {
    clearTimeout(lp); if (!g || e.touches.length !== 2) return; e.preventDefault(); e.stopPropagation();
    const m = mid(e.touches), o = { bubbles: true, cancelable: true, clientX: m.x, clientY: m.y };
    if (Math.abs(m.d - g.d) > 2) g.el.dispatchEvent(new WheelEvent('wheel', { ...o, ctrlKey: true, deltaY: -Math.log(m.d / g.d) * 200 }));
    if (Math.abs(m.x - g.x) + Math.abs(m.y - g.y) > 1) g.el.dispatchEvent(new WheelEvent('wheel', { ...o, deltaX: g.x - m.x, deltaY: g.y - m.y }));
    Object.assign(g, m);
  };
  const end = e => {
    clearTimeout(lp); const src = e.currentTarget, all = !e.touches.length;
    if (all) for (const [t, f] of [['touchstart', start], ['touchmove', move], ['touchend', end], ['touchcancel', end]]) src.removeEventListener(t, f);
    if (g) { if (all) setTimeout(() => { g = null; }, 0); tap = null; return; }
    const t = e.changedTouches[0], now = Date.now(); if (e.type !== 'touchend' || !t) return;
    if (tap && now - tap.t < 350 && Math.hypot(tap.x - t.clientX, tap.y - t.clientY) < 24) {
      let native = false; const on = () => { native = true; }; addEventListener('dblclick', on, { once: true, capture: true }); tap = null;
      setTimeout(() => { removeEventListener('dblclick', on, true); if (!native) (document.elementFromPoint(t.clientX, t.clientY) || src).dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY })); }, 90);
    } else tap = { t: now, x: t.clientX, y: t.clientY };
  };
  addEventListener('pointerdown', e => {
    if (!e.isTrusted || e.pointerType !== 'touch') return; const el = e.target.closest?.(SEL); if (!el) return;
    if (e.isPrimary) base = api.hist.u.length; host.set(e.target, el);
    for (const [t, f] of [['touchstart', start], ['touchmove', move], ['touchend', end], ['touchcancel', end]]) e.target.addEventListener(t, f, { passive: false });
    if (!e.isPrimary) e.stopImmediatePropagation(); // ein zweiter Finger beginnt nie eine eigene Werkzeugaktion
  }, true);
  // Während der Zwei-Finger-Geste bekommen die Werkzeuge keine Zeigerereignisse
  for (const t of ['pointermove', 'pointerup']) addEventListener(t, e => { if (g && e.isTrusted && e.pointerType === 'touch') e.stopImmediatePropagation(); }, true);
}
