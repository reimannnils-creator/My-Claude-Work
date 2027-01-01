/* Editor: Auswahl, Ziehen, Zoom, Eigenschaften, Rückgängig, Speichern, Export. */
'use strict';
const $ = s => document.querySelector(s);
const STORE = 'mc-container-baukasten';
const view = $('#view'), vctx = view.getContext('2d');
const V = { k: 3, ox: 0, oy: 0, dpr: 1 };            // Zoom in Geräte-Pixeln je UI-Pixel
const S = { doc: null, sel: new Set(), clip: [], undo: [], redo: [], nextId: 1, tab: 'build',
  grid: false, snap: 1, magnet: true, multi: false, keepInv: true, guides: [], marquee: null, cache: null };

const clone = o => JSON.parse(JSON.stringify(o));
const byId = id => S.doc.els.find(e => e.id === id);
const selected = () => S.doc.els.filter(e => S.sel.has(e.id));

/* ---------------------------------------------------------------- DOM-Helfer */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ---------------------------------------------------------------- Dokument */
const TYPES = ['image', 'slot', 'text', 'button', 'preview', 'rect'];
const num = (v, lo, hi, dflt) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Math.round(+v))) : dflt;

/* Prüft geladene Daten; Unbekanntes wird verworfen statt übernommen. */
function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.els)) throw new Error('Keine Baukasten-Datei');
  const tex = k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(DATA.tex, k);
  const color = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : null;
  const els = [];
  const used = new Set();
  let id = 1;
  for (const r of raw.els.slice(0, 3000)) {
    if (!r || !TYPES.includes(r.t)) continue;
    // Nummern bleiben erhalten, weil Regeln und Scripte darauf zeigen
    let own = Number.isInteger(r.id) && r.id > 0 && r.id < 1e6 && !used.has(r.id) ? r.id : 0;
    while (!own) { if (!used.has(id)) own = id; id++; }
    used.add(own);
    const e = { id: own, t: r.t, x: num(r.x, -2048, 2048, 0), y: num(r.y, -2048, 2048, 0) };
    if (r.t !== 'text') { e.w = num(r.w, 1, 1024, 18); e.h = num(r.h, 1, 1024, 18); }
    if (r.t === 'image' || r.t === 'slot' || r.t === 'button') { if (!tex(r.tex)) continue; e.tex = r.tex; }
    for (const k of ['sil', 'ghost', 'item', 'icon']) if (tex(r[k])) e[k] = r[k];
    for (const k of ['color', 'labelColor', 'tint']) if (color(r[k])) e[k] = r[k];
    if (r.t === 'text') { e.text = String(r.text == null ? '' : r.text).slice(0, 500); e.align = ['left', 'center', 'right'].includes(r.align) ? r.align : 'left'; }
    if (r.t === 'preview') e.kind = r.kind === 'craftingtable' ? 'craftingtable' : 'player';
    if (typeof r.label === 'string') e.label = r.label.slice(0, 100);
    if (r.font === 'rune') e.font = 'rune';
    for (const k of ['shadow', 'locked', 'hidden', 'filled']) if (r[k]) e[k] = true;
    if (['left', 'right', 'up', 'down'].includes(r.clip)) { e.clip = r.clip; e.value = Math.min(1, Math.max(0, +r.value || 0)); }
    if (r.alpha != null && Number.isFinite(+r.alpha)) e.alpha = Math.min(1, Math.max(0, +r.alpha));
    if (r.frame) e.frame = num(r.frame, 0, 64, 0);
    if (r.count) e.count = num(r.count, 0, 999, 0);
    if (r.t === 'slot' && Array.isArray(r.rot)) { const rot = r.rot.slice(0, 200).filter(x => parseRef(x)); if (rot.length) { e.rot = rot; e.ms = num(r.ms, 100, 10000, 1000); } }
    if (r.t === 'slot' && itemDef(r.def)) e.def = r.def;
    if (r.iw) { e.iw = num(r.iw, 1, 64, 16); e.ih = num(r.ih, 1, 64, 16); }
    if (r.iconAlign === 'left') e.iconAlign = 'left';
    if (r.role === 'window') e.role = 'window';
    if (r.g === 'inv') e.g = 'inv';
    if (r.a === 'right') e.a = 'right';
    if (Number.isFinite(+r.grp) && r.grp > 0) e.grp = Math.round(+r.grp);
    els.push(e);
  }
  return { name: String(raw.name || 'Eigener Container').slice(0, 80), source: String(raw.source || '').slice(0, 120),
    w: num(raw.w, 16, 1024, 176), h: num(raw.h, 16, 1024, 166), els, ...docExtras(raw) };
}
function docExtras(raw) {
  const out = {};
  const scheme = cleanScheme(raw.scheme);
  if (scheme) out.scheme = scheme;
  const rules = (Array.isArray(raw.rules) ? raw.rules : []).slice(0, 200).filter(r => r && typeof r.item === 'string').map(r => ({
    slot: num(r.slot, 0, 1e6, 0), item: r.item.slice(0, 120),
    script: (Array.isArray(r.script) ? r.script : []).slice(0, 80).map(l => String(l).slice(0, 300)),
  }));
  if (rules.length) out.rules = rules;
  return out;
}

function setDoc(doc) {
  S.doc = doc;
  S.nextId = 1 + doc.els.reduce((m, e) => Math.max(m, e.id), 0);
  S.sel.clear();
}

let saveTimer;
function changed() {
  S.cache = null;
  S.playCache = null;
  applyUiScheme();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(autosave, 300);
  draw();
}
function autosave() {
  try { localStorage.setItem(STORE, JSON.stringify({ format: 'mc-baukasten', version: 1, ...S.doc })); } catch (err) { /* Speicher gesperrt */ }
}

function remember(snapshot) {
  S.undo.push(snapshot || JSON.stringify(S.doc));
  if (S.undo.length > 200) S.undo.shift();
  S.redo.length = 0;
}
/* Jede Änderung läuft hierdurch, damit sie rückgängig gemacht werden kann. */
function edit(fn, keepPanel) {
  const before = JSON.stringify(S.doc);
  fn();
  if (JSON.stringify(S.doc) !== before) remember(before);
  changed();
  if (!keepPanel) refresh();
}
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(S.doc));
  const keep = new Set(S.sel);
  setDoc(JSON.parse(from.pop()));
  for (const id of keep) if (byId(id)) S.sel.add(id);
  changed(); refresh();
}

function addElements(list, select = true) {
  S.nextId = Math.max(S.nextId, 1 + S.doc.els.reduce((m, e) => Math.max(m, e.id), 0));
  const ids = [];
  const group = list.length > 1 ? S.nextId : 0;
  for (const src of list) {
    const e = clone(src);
    e.id = S.nextId++;
    delete e.role; delete e.locked;
    if (group) e.grp = group; else delete e.grp;
    S.doc.els.push(e); ids.push(e.id);
  }
  if (select) S.sel = new Set(ids);
  return ids;
}

/* ---------------------------------------------------------------- Vorlagen */
function templateDoc(t) {
  const els = clone(t.els).map((e, i) => {
    e.id = i + 1;
    if (e.role === 'window') e.locked = true;
    return e;
  });
  return sanitize({ name: t.name, source: t.source, w: t.w, h: t.h, els });
}
function loadTemplate(id) {
  const t = DATA.templates.find(x => x.id === id);
  if (!t) return;
  if (S.doc) remember();
  const scheme = S.doc && S.doc.scheme;
  setDoc(templateDoc(t));
  if (scheme) S.doc.scheme = scheme;
  leavePlay();
  changed(); refresh(); fit();
}
function emptyDoc(withInventory) {
  const els = [{ id: 1, t: 'image', tex: 'textures/ui/dialog_background_opaque', x: 0, y: 0, w: 176, h: 166, role: 'window', locked: true }];
  if (withInventory) {
    let id = 2;
    for (const e of inventoryBlock(0, 166)) els.push({ ...e, id: id++, g: 'inv' });
  }
  return { name: 'Eigener Container', source: '', w: 176, h: 166, els };
}
function inventoryBlock(x, bottom) {
  const slotAt = (sx, sy) => ({ t: 'slot', tex: 'textures/ui/cell_image', x: sx, y: sy, w: 18, h: 18 });
  const out = [{ t: 'text', text: 'Inventar', x: x + 7, y: bottom - 90, align: 'left', color: '#4c4c4c' }];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) out.push(slotAt(x + 7 + 18 * c, bottom - 80 + 18 * r));
  for (let c = 0; c < 9; c++) out.push(slotAt(x + 7 + 18 * c, bottom - 23));
  return out;
}

/* Fenstergröße: Hintergrund wächst, Inventar bleibt unten und mittig, X bleibt rechts. */
function setWindowSize(w, ht) {
  w = num(w, 16, 1024, S.doc.w); ht = num(ht, 16, 1024, S.doc.h);
  const dw = w - S.doc.w, dh = ht - S.doc.h;
  const shift = Math.floor(w / 2) - Math.floor(S.doc.w / 2);
  for (const e of S.doc.els) {
    if (e.role === 'window') { e.w = w; e.h = ht; }
    else if (S.keepInv && e.g === 'inv') { e.x += shift; e.y += dh; }
    else if (e.a === 'right') e.x += dw;
  }
  S.doc.w = w; S.doc.h = ht;
}

/* ---------------------------------------------------------------- Ansicht */
function resize() {
  const r = view.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (!r.width) return;
  V.dpr = dpr;
  view.width = Math.round(r.width * dpr); view.height = Math.round(r.height * dpr);
  draw();
}
function fit() {
  if (!S.doc) return;
  const b = docBounds(S.doc), d = V.dpr;
  const sheetOpen = innerWidth < 860 && document.querySelector('.panel.open');
  const chatOpen = innerWidth < 860 && !$('#chat').hidden;
  const usableH = view.height * (sheetOpen ? 0.46 : chatOpen ? 0.5 : 1);
  const pad = (innerWidth < 600 ? 8 : 32) * d, bottom = (innerWidth < 600 ? 100 : 56) * d, top = 22 * d;
  // breiter Bildschirm mit offenem Chat: daneben oder darüber, je nachdem, was größer wird
  const scaleFor = (w, ht) => Math.floor(Math.min((w - 2 * pad) / b.w, (ht - top - bottom) / b.h));
  let usableW = view.width, freeH = usableH;
  if (innerWidth >= 860 && !$('#chat').hidden) {
    const beside = view.width - ($('#chat').offsetWidth + 12) * d, above = view.height - $('#chat').offsetHeight * d;
    if (scaleFor(beside, usableH) >= Math.max(1, scaleFor(view.width, above))) usableW = beside; else freeH = above;
  }
  const k = Math.min((usableW - 2 * pad) / b.w, (freeH - top - bottom) / b.h);
  V.ox = Math.round((usableW - b.w * V.k) / 2 - b.x * V.k);
  V.oy = Math.round(top + Math.max(0, (freeH - top - bottom - b.h * V.k) / 2) - b.y * V.k);
  draw();
}
function zoom(k, cx = view.width / 2, cy = view.height / 2) {
  k = Math.min(48, Math.max(1, k));
  V.ox = Math.round(cx - (cx - V.ox) * k / V.k);
  V.oy = Math.round(cy - (cy - V.oy) * k / V.k);
  V.k = k;
  draw();
}

const RESIZABLE = ['image', 'slot', 'button', 'preview', 'rect'];
function handles() {
  const list = selected();
  if (list.length !== 1 || !RESIZABLE.includes(list[0].t) || list[0].locked) return [];
  const e = list[0], x = V.ox + e.x * V.k, y = V.oy + e.y * V.k, w = e.w * V.k, ht = e.h * V.k;
  const small = Math.min(w, ht) < 56 * V.dpr, off = small ? 12 * V.dpr : 0;
  if (small) return [{ sx: 1, sy: 1, x: x + w + off, y: ht + y + off }];
  const out = [];
  for (const sx of [-1, 0, 1]) for (const sy of [-1, 0, 1])
    if (sx || sy) out.push({ sx, sy, x: x + (sx + 1) * w / 2, y: y + (sy + 1) * ht / 2 });
  return out;
}

let pending = false;
function draw() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(paint);
}
function paint() {
  pending = false;
  if (!S.doc) return;
  if (!S.cache) S.cache = renderDoc(shownDoc(), now());
  const { canvas, bounds: b } = S.cache;
  const k = V.k, d = V.dpr;
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.clearRect(0, 0, view.width, view.height);
  vctx.imageSmoothingEnabled = false;
  vctx.drawImage(canvas, V.ox + b.x * k, V.oy + b.y * k, canvas.width * k, canvas.height * k);
  if (S.grid && k >= 3) {
    const x0 = V.ox + b.x * k, y0 = V.oy + b.y * k;
    vctx.fillStyle = 'rgba(0,0,0,.18)';
    for (let i = 0; i <= b.w; i++) vctx.fillRect(x0 + i * k, y0, 1, b.h * k);
    for (let j = 0; j <= b.h; j++) vctx.fillRect(x0, y0 + j * k, b.w * k, 1);
  }
  vctx.strokeStyle = 'rgba(255,255,255,.35)';
  vctx.setLineDash([4 * d, 4 * d]); vctx.lineWidth = d;
  vctx.strokeRect(V.ox - 0.5, V.oy - 0.5, S.doc.w * k + 1, S.doc.h * k + 1);
  vctx.setLineDash([]);
  const boxOf = e => { const r = bounds(e); return [V.ox + r.x * k, V.oy + r.y * k, r.w * k, r.h * k]; };
  for (const e of S.play ? [] : selected()) {
    const r = boxOf(e);
    vctx.lineWidth = 3 * d; vctx.strokeStyle = '#000'; vctx.strokeRect(...r);
    vctx.lineWidth = d; vctx.strokeStyle = '#3fe0ff'; vctx.strokeRect(...r);
  }
  for (const p of S.play ? [] : handles()) {
    vctx.fillStyle = '#000'; vctx.fillRect(p.x - 6 * d, p.y - 6 * d, 12 * d, 12 * d);
    vctx.fillStyle = '#3fe0ff'; vctx.fillRect(p.x - 4 * d, p.y - 4 * d, 8 * d, 8 * d);
  }
  vctx.fillStyle = '#ff3fd0';
  for (const g of S.guides) {
    if (g.x != null) vctx.fillRect(V.ox + g.x * k, 0, d, view.height);
    else vctx.fillRect(0, V.oy + g.y * k, view.width, d);
  }
  if (S.marquee) {
    const m = S.marquee;
    vctx.fillStyle = 'rgba(63,224,255,.18)';
    vctx.fillRect(V.ox + m.x * k, V.oy + m.y * k, m.w * k, m.h * k);
  }
  paintOverlay(k, d);
  $('#zoomlabel').textContent = (Math.round(k * 100) / 100) + '×';
  const list = selected();
  let info = S.doc.name + ' · ' + S.doc.w + '×' + S.doc.h;
  if (list.length === 1) { const r = bounds(list[0]); info += '  |  x ' + r.x + '  y ' + r.y + '  ' + r.w + '×' + r.h; }
  else if (list.length > 1) info += '  |  ' + list.length + ' ausgewählt';
  $('#info').textContent = info;
}

/* ---------------------------------------------------------------- Zeiger */
const pointers = new Map();
let drag = null, pinch = null;

function pos(ev) {
  const r = view.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * V.dpr, y: (ev.clientY - r.top) * V.dpr };
}
const toUI = p => ({ x: (p.x - V.ox) / V.k, y: (p.y - V.oy) / V.k });

function hit(p, touch) {
  const u = toUI(p), tol = (touch ? 6 : 1) * V.dpr / V.k;
  let best = null;
  for (let i = S.doc.els.length - 1; i >= 0; i--) {
    const e = S.doc.els[i];
    if (e.locked || e.hidden) continue;
    const r = bounds(e);
    if (u.x >= r.x && u.x < r.x + r.w && u.y >= r.y && u.y < r.y + r.h) return e;
    if (!best && u.x >= r.x - tol && u.x < r.x + r.w + tol && u.y >= r.y - tol && u.y < r.y + r.h + tol) best = e;
  }
  return best;
}
const groupIds = e => e.grp ? S.doc.els.filter(o => o.grp === e.grp).map(o => o.id) : [e.id];

function startDrag(ev) {
  const p = pos(ev), touch = ev.pointerType !== 'mouse';
  const base = { p, start: toUI(p), before: JSON.stringify(S.doc), moved: false, view: { ox: V.ox, oy: V.oy }, touch };
  if (ev.button === 1 || ev.button === 2 || S.space || S.play) return { ...base, mode: 'pan' };
  const rad = (touch ? 20 : 9) * V.dpr;
  const hd = handles().find(q => Math.abs(q.x - p.x) <= rad && Math.abs(q.y - p.y) <= rad);
  if (hd) return { ...base, mode: 'resize', hd, orig: clone(selected()[0]) };
  const e = hit(p, touch);
  const additive = S.multi || ev.shiftKey || ev.ctrlKey || ev.metaKey;
  if (!e) {
    if (additive || (!touch && ev.button === 0)) return { ...base, mode: 'marquee', additive, prior: new Set(S.sel) };
    return { ...base, mode: 'pan', clear: true };
  }
  const ids = groupIds(e);
  let toggleOff = null;
  if (additive) {
    if (S.sel.has(e.id)) toggleOff = ids; else ids.forEach(i => S.sel.add(i));
  } else if (!S.sel.has(e.id)) S.sel = new Set(ids);
  refresh();
  return { ...base, mode: 'move', toggleOff, orig: selected().filter(o => !o.locked).map(clone) };
}

function union(list) {
  const rs = list.map(bounds);
  const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y));
  return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y };
}
/* Magnet: Kanten und Mitten an anderen Elementen ausrichten. */
function magnet(box, dx, dy) {
  S.guides = [];
  const reach = Math.min(3, Math.floor(8 * V.dpr / V.k));
  if (!S.magnet || reach < 1) return [dx, dy];
  const others = S.doc.els.filter(e => !S.sel.has(e.id) && !e.hidden).map(bounds);
  others.push({ x: 0, y: 0, w: S.doc.w, h: S.doc.h });
  const axis = (start, size, delta, key, dim) => {
    let best = null;
    for (const o of others) for (const target of [o[key], o[key] + o[dim] / 2, o[key] + o[dim]])
      for (const own of [0, size / 2, size]) {
        const diff = target - (start + delta + own);
        if (Number.isInteger(diff) && Math.abs(diff) <= reach && (!best || Math.abs(diff) < Math.abs(best.diff))) best = { diff, target };
      }
    return best;
  };
  const bx = axis(box.x, box.w, dx, 'x', 'w'), by = axis(box.y, box.h, dy, 'y', 'h');
  if (bx) { dx += bx.diff; S.guides.push({ x: bx.target }); }
  if (by) { dy += by.diff; S.guides.push({ y: by.target }); }
  return [dx, dy];
}
const stepped = v => Math.round(v / S.snap) * S.snap;

function moveDrag(ev) {
  const p = pos(ev), u = toUI(p);
  if (!drag.moved && Math.hypot(p.x - drag.p.x, p.y - drag.p.y) < (drag.touch ? 7 : 3) * V.dpr) return;
  drag.moved = true;
  if (drag.mode === 'pan') {
    V.ox = Math.round(drag.view.ox + p.x - drag.p.x);
    V.oy = Math.round(drag.view.oy + p.y - drag.p.y);
  } else if (drag.mode === 'marquee') {
    const m = { x: Math.min(u.x, drag.start.x), y: Math.min(u.y, drag.start.y), w: Math.abs(u.x - drag.start.x), h: Math.abs(u.y - drag.start.y) };
    S.marquee = m;
    S.sel = new Set(drag.additive ? drag.prior : []);
    for (const e of S.doc.els) {
      if (e.locked || e.hidden) continue;
      const r = bounds(e);
      if (r.x < m.x + m.w && r.x + r.w > m.x && r.y < m.y + m.h && r.y + r.h > m.y) S.sel.add(e.id);
    }
  } else if (drag.mode === 'move' && drag.orig.length) {
    let dx = stepped(u.x - drag.start.x), dy = stepped(u.y - drag.start.y);
    [dx, dy] = magnet(union(drag.orig), dx, dy);
    for (const o of drag.orig) { const e = byId(o.id); e.x = o.x + dx; e.y = o.y + dy; }
    S.cache = null;
  } else if (drag.mode === 'resize') {
    const o = drag.orig, e = byId(o.id), { sx, sy } = drag.hd;
    const dx = stepped(u.x - drag.start.x), dy = stepped(u.y - drag.start.y);
    const w = Math.max(1, Math.min(1024, o.w + sx * dx)), ht = Math.max(1, Math.min(1024, o.h + sy * dy));
    if (e.role === 'window') {
      setDoc(JSON.parse(drag.before)); S.sel.add(o.id);
      setWindowSize(w, ht);
    } else {
      e.w = w; e.h = ht;
      e.x = sx < 0 ? o.x + o.w - w : o.x;
      e.y = sy < 0 ? o.y + o.h - ht : o.y;
    }
    S.cache = null;
  }
  draw();
}

function endDrag(cancel) {
  if (!drag) return;
  if (cancel) { if (drag.moved && (drag.mode === 'move' || drag.mode === 'resize')) { const keep = [...S.sel]; setDoc(JSON.parse(drag.before)); S.sel = new Set(keep); S.cache = null; } }
  else if (drag.moved && (drag.mode === 'move' || drag.mode === 'resize')) {
    if (JSON.stringify(S.doc) !== drag.before) { remember(drag.before); changed(); }
  } else if (!drag.moved) {
    if (S.play) playTap(toUI(drag.p));
    if (drag.clear) S.sel.clear();
    if (drag.mode === 'marquee' && !drag.additive) S.sel.clear();
    if (drag.toggleOff) drag.toggleOff.forEach(i => S.sel.delete(i));
  }
  drag = null; S.guides = []; S.marquee = null;
  refresh(); draw();
}

view.addEventListener('pointerdown', ev => {
  ev.preventDefault();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  try { view.setPointerCapture(ev.pointerId); } catch (err) { /* synthetisches Ereignis */ }
  pointers.set(ev.pointerId, pos(ev));
  if (pointers.size === 2) {
    endDrag(true);
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: V.k, u: toUI({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) };
  } else if (pointers.size === 1) drag = startDrag(ev);
});
view.addEventListener('pointermove', ev => {
  if (!pointers.has(ev.pointerId)) return;
  pointers.set(ev.pointerId, pos(ev));
  if (pinch && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    V.k = Math.min(48, Math.max(1, pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
    V.ox = (a.x + b.x) / 2 - pinch.u.x * V.k;
    V.oy = (a.y + b.y) / 2 - pinch.u.y * V.k;
    draw();
  } else if (drag) moveDrag(ev);
});
function pointerDone(ev) {
  if (!pointers.delete(ev.pointerId)) return;
  if (pinch) {
    if (pointers.size < 2) {      // ganze Zoomstufe = scharfe Pixel
      const u = toUI({ x: view.width / 2, y: view.height / 2 });
      V.k = Math.max(1, Math.round(V.k));
      V.ox = Math.round(view.width / 2 - u.x * V.k); V.oy = Math.round(view.height / 2 - u.y * V.k);
      pinch = null; draw();
    }
  } else endDrag(ev.type === 'pointercancel');
}
view.addEventListener('pointerup', pointerDone);
view.addEventListener('pointercancel', pointerDone);
view.addEventListener('contextmenu', ev => ev.preventDefault());
view.addEventListener('wheel', ev => {
  ev.preventDefault();
  const p = pos(ev);
  zoom(Math.round(V.k) + (ev.deltaY < 0 ? 1 : -1), p.x, p.y);
}, { passive: false });
document.addEventListener('gesturestart', ev => ev.preventDefault());

/* ---------------------------------------------------------------- Befehle */
function copy() {
  const list = selected();
  if (!list.length) return toast('Erst etwas auswählen');
  S.clip = clone(list); S.pasteCount = 0;
  toast(list.length + ' kopiert');
}
function paste() {
  if (!S.clip.length) return toast('Nichts kopiert');
  const off = 8 * ++S.pasteCount;
  edit(() => addElements(S.clip.map(e => ({ ...e, x: e.x + off, y: e.y + off }))));
}
function duplicate() {
  const list = selected();
  if (!list.length) return toast('Erst etwas auswählen');
  edit(() => addElements(list.map(e => ({ ...e, x: e.x + 8, y: e.y + 8 }))));
}
function remove() {
  if (!S.sel.size) return toast('Erst etwas auswählen');
  edit(() => { S.doc.els = S.doc.els.filter(e => !S.sel.has(e.id)); S.sel.clear(); });
}
function nudge(dx, dy) {
  if (!S.sel.size) return;
  edit(() => { for (const e of selected()) if (!e.locked) { e.x += dx; e.y += dy; } });
}
function reorder(how) {
  edit(() => {
    const els = S.doc.els, pick = els.filter(e => S.sel.has(e.id)), rest = els.filter(e => !S.sel.has(e.id));
    if (how === 'front') S.doc.els = rest.concat(pick);
    else if (how === 'back') S.doc.els = pick.concat(rest);
    else {
      const up = how === 'up';
      const order = up ? [...els.keys()].reverse() : [...els.keys()];
      for (const i of order) {
        const j = i + (up ? 1 : -1);
        if (S.sel.has(els[i].id) && els[j] && !S.sel.has(els[j].id)) [els[i], els[j]] = [els[j], els[i]];
      }
    }
  });
}
function align(how) {
  const list = selected();
  if (list.length < 2) return;
  const u = union(list);
  edit(() => {
    for (const e of list) {
      const r = bounds(e);
      let dx = 0, dy = 0;
      if (how === 'left') dx = u.x - r.x;
      if (how === 'right') dx = u.x + u.w - r.x - r.w;
      if (how === 'cx') dx = Math.round(u.x + (u.w - r.w) / 2) - r.x;
      if (how === 'top') dy = u.y - r.y;
      if (how === 'bottom') dy = u.y + u.h - r.y - r.h;
      if (how === 'cy') dy = Math.round(u.y + (u.h - r.h) / 2) - r.y;
      e.x += dx; e.y += dy;
    }
  });
}
function centerInWindow() {
  const list = selected();
  if (!list.length) return;
  const u = union(list), dx = Math.round((S.doc.w - u.w) / 2) - u.x;
  edit(() => { for (const e of list) e.x += dx; });
}

/* ---------------------------------------------------------------- Palette */
function spot(w, ht) {
  // Mitte der Ansicht; bei offenem Blatt am Handy: oberer Teil
  const sheetOpen = innerWidth < 860 && document.querySelector('.panel.open');
  const u = toUI({ x: view.width / 2, y: view.height * (sheetOpen ? 0.25 : 0.5) });
  return { x: Math.round(u.x - w / 2), y: Math.round(u.y - ht / 2) };
}
function place(list) {
  const u = union(list);
  const p = spot(u.w, u.h);
  edit(() => addElements(list.map(e => ({ ...e, x: e.x - u.x + p.x, y: e.y - u.y + p.y }))));
  if (innerWidth < 860) closeSheets();
}
const T = p => 'textures/ui/' + p;
const mkImage = (tex, w, ht, extra) => ({ t: 'image', tex, x: 0, y: 0, w, h: ht, ...extra });
const mkSlot = (size = 18, extra) => ({ t: 'slot', tex: T('cell_image'), x: 0, y: 0, w: size, h: size, ...extra });
const mkText = (text, extra) => ({ t: 'text', text, x: 0, y: 0, align: 'left', color: '#4c4c4c', ...extra });
const mkButton = (tex, w, ht, extra) => ({ t: 'button', tex: T(tex), x: 0, y: 0, w, h: ht, label: '', ...extra });
const pair = (empty, full, w, ht, clip) => [mkImage(T(empty), w, ht), mkImage(T(full), w, ht, { clip, value: 0.6 })];

const BLOCKS = [
  ['Slots', [
    ['Slot', () => [mkSlot()]], ['Ergebnis-Slot (groß)', () => [mkSlot(26)]],
    ['Werker-Slot', () => [mkSlot(18, { tex: T('slot_enabled') })]],
    ['Gesperrter Slot', () => [mkImage(T('slot_disabled'), 18, 18)]],
    ['Spielerinventar', () => inventoryBlock(0, 93)],
  ]],
  ['Fenster & Flächen', [
    ['Fenster', () => [mkImage(T('dialog_background_opaque'), 120, 80)]],
    ['Listenfeld', () => [mkImage(T('recipe_book_pane_bg'), 100, 70)]],
    ['Feld-Vertiefung', () => [mkImage(T('cell_image'), 54, 54)]],
    ['Schwarzes Feld', () => [{ t: 'rect', color: '#000000', x: 0, y: 0, w: 52, h: 70 }]],
    ['Spielerfigur', () => [{ t: 'preview', kind: 'player', x: 0, y: 0, w: 32, h: 64 }]],
  ]],
  ['Text', [
    ['Text', () => [mkText('Neuer Text')]],
    ['Weiß mit Schatten', () => [mkText('Text', { color: '#ffffff', shadow: true })]],
    ['Kosten (grün)', () => [mkText('Verzauberungskosten: 5', { color: '#80ff20', shadow: true })]],
    ['Runen', () => [mkText('klaatu nikto', { font: 'rune', color: '#8a5f5c' })]],
  ]],
  ['Knöpfe & Eingabe', [
    ['Knopf hell', () => [mkButton('button_borderless_light', 60, 18, { label: 'Fertig' })]],
    ['Knopf dunkel', () => [mkButton('button_borderless_dark', 60, 18, { label: 'Fertig', labelColor: '#ffffff' })]],
    ['Leuchtfeuer-Knopf', () => [mkButton('beacon_button_default', 22, 22, { icon: T('confirm'), iw: 14, ih: 12 })]],
    ['Schließen ✕', () => [mkImage(T('close_button_default'), 15, 15)]],
    ['Hilfe ?', () => [mkImage(T('how_to_play_button_default_light'), 15, 15)]],
    ['Textfeld', () => [mkButton('edit_box_indent', 100, 18, {})]],
    ['Scrollbalken', () => [mkImage(T('ScrollRail'), 4, 80), mkImage(T('ScrollHandle'), 4, 24)]],
  ]],
  ['Anzeigen (mit Füllstand)', [
    ['Ofenpfeil', () => pair('arrow_inactive', 'arrow_active', 22, 15, 'left')],
    ['Flamme', () => pair('flame_empty_image', 'flame_full_image', 13, 13, 'down')],
    ['Braupfeil', () => pair('brewing_arrow_empty', 'brewing_arrow_full', 9, 28, 'up')],
    ['Blasen', () => pair('bubbles_empty', 'bubbles_full', 12, 30, 'down')],
    ['Brennstoffbalken', () => [mkImage(T('brewing_fuel_bar_empty'), 24, 6), mkImage(T('brewing_fuel_bar_full'), 22, 4, { clip: 'left', value: 0.6, x: 1, y: 1 })]],
    ['XP-Balken', () => pair('experience_bar_empty_blue', 'experience_bar_full_blue', 100, 5, 'left')],
  ]],
];

function thumb(el) {
  const list = Array.isArray(el) ? el : [el];
  const r = renderDoc({ w: 0, h: 0, els: list.map((e, i) => ({ ...e, id: i })) });
  const max = 44, k = Math.min(3, max / Math.max(r.canvas.width, r.canvas.height));
  const c = r.canvas;
  c.style.width = Math.max(1, c.width * k) + 'px'; c.style.height = Math.max(1, c.height * k) + 'px';
  return c;
}
const tile = (title, content, onclick) => h('button', { title, 'aria-label': title, onclick }, thumb(content));

function applyToSlots(fn, fallback) {
  const slots = selected().filter(e => e.t === 'slot');
  if (slots.length) edit(() => slots.forEach(fn));
  else { const s = mkSlot(); fn(s); place([s]); }
}

function buildPalette() {
  const box = $('#palette');
  const keepScroll = box.scrollTop;
  requestAnimationFrame(() => { box.scrollTop = keepScroll; });
  box.textContent = '';
  for (const b of $('#tabs').children) b.classList.toggle('on', b.dataset.tab === S.tab);
  if (S.tab === 'build') {
    const cols = h('input', { type: 'number', value: 9, min: 1, max: 18, inputMode: 'numeric' });
    const rows = h('input', { type: 'number', value: 3, min: 1, max: 12, inputMode: 'numeric' });
    box.append(h('h3', {}, 'Slot-Gitter'), h('div', { className: 'row' }, cols, '×', rows,
      h('button', { id: 'addgrid', onclick: () => {
        const c = num(cols.value, 1, 18, 9), r = num(rows.value, 1, 12, 3), list = [];
        for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) list.push(mkSlot(18, { x: 18 * i, y: 18 * j }));
        place(list);
      } }, 'Einfügen')));
    for (const [title, items] of BLOCKS)
      box.append(h('h3', {}, title), h('div', { className: 'list' }, items.map(([name, make]) => h('button', { onclick: () => place(make()) }, name))));
  } else if (S.tab === 'icons') {
    for (const [title, keys] of DATA.gallery)
      box.append(h('h3', {}, title), h('div', { className: 'tiles' }, keys.map(k => {
        const m = DATA.tex[k], el = mkImage(k, m.size[0], m.size[1]);
        return tile(k.split('/').pop(), el, () => place([el]));
      })));
  } else if (S.tab === 'sil') {
    box.append(h('p', { className: 'note' }, 'Slot auswählen und Silhouette antippen. Ohne Auswahl entsteht ein neuer Slot.'));
    box.append(h('div', { className: 'btns' }, h('button', { onclick: () => edit(() => selected().forEach(e => { delete e.sil; delete e.ghost; delete e.frame; })) }, 'Silhouette entfernen')));
    const vanilla = [];
    for (const [key, name] of DATA.silhouettes) {
      const frames = DATA.tex[key].frames || 1;
      for (let f = 0; f < frames; f++) vanilla.push(tile(name + (frames > 1 ? ' ' + (f + 1) : ''), mkSlot(18, { sil: key, frame: f }),
        () => applyToSlots(s => { s.sil = key; s.frame = f; delete s.ghost; }, true)));
    }
    box.append(h('div', { className: 'btns' }, h('button', { className: 'main', id: 'rotbtn', onclick: () => showRotation('sil') }, 'Wechsel-Animation …'),
      h('button', { onclick: selectAllSlots }, 'Alle Slots auswählen')));
    box.append(h('h3', {}, 'Original'), h('div', { className: 'tiles' }, vanilla));
    box.append(h('h3', {}, 'Maces, Scherben & eigene'), h('div', { className: 'tiles' }, Object.entries(LIB.tex).map(([key, v]) => {
      const drawn = isSilhouetteTexture(key);
      return tile(v.name, mkSlot(18, drawn ? { sil: key } : { ghost: key }), () => applyToSlots(s => {
        delete s.sil; delete s.ghost; delete s.frame; delete s.rot; s[drawn ? 'sil' : 'ghost'] = key;
      }, true));
    })));
    box.append(h('h3', {}, 'Aus Items erzeugt'), h('div', { className: 'tiles' }, DATA.items.map(([key, name]) =>
      tile(name, mkSlot(18, { ghost: key }), () => applyToSlots(s => { s.ghost = key; delete s.sil; delete s.frame; }, true)))));
  } else if (S.tab === 'items') {
    box.append(h('p', { className: 'note' }, 'Slot auswählen und Item antippen. Ohne Auswahl entsteht ein neuer Slot.'));
    box.append(h('div', { className: 'btns' }, h('button', { onclick: () => edit(() => selected().forEach(e => { delete e.item; delete e.count; delete e.def; })) }, 'Item entfernen'),
      h('button', { onclick: () => showRotation('item') }, 'Wechsel-Animation …')));
    const items = allItems();
    for (const group of [...new Set(items.map(i => i.group))])
      box.append(h('h3', {}, group), h('div', { className: 'tiles' }, items.filter(i => i.group === group).map(i =>
        tile(i.name, mkImage(i.tex, 16, 16), () => applyToSlots(s => setSlotItem(s, i))))));
  } else if (S.tab === 'mine') paletteMine(box);
  else if (S.tab === 'scripts') paletteScripts(box);
  else if (S.tab === 'colors') paletteColors(box);
  else {
    const list = h('div', { className: 'list' });
    for (const e of [...S.doc.els].reverse()) {
      list.append(h('div', { className: 'row' },
        h('button', { className: S.sel.has(e.id) ? 'on' : '', style: 'flex:1;overflow:hidden;text-overflow:ellipsis', onclick: ev => {
          if (S.multi || ev.shiftKey) { S.sel.has(e.id) ? S.sel.delete(e.id) : S.sel.add(e.id); } else S.sel = new Set([e.id]);
          refresh(); draw();
        } }, describe(e)),
        h('button', { title: 'Sperren', className: e.locked ? 'on' : '', onclick: () => edit(() => { e.locked = !e.locked; }) }, '🔒'),
        h('button', { title: 'Ausblenden', className: e.hidden ? 'on' : '', onclick: () => edit(() => { e.hidden = !e.hidden; }) }, '∅')));
    }
    box.append(list);
  }
}

const NAMES = { image: 'Bild', slot: 'Slot', text: 'Text', button: 'Knopf', preview: 'Figur', rect: 'Fläche' };
function describe(e) {
  if (e.role === 'window') return 'Fensterhintergrund';
  if (e.t === 'text') return 'Text „' + e.text.slice(0, 18) + '“';
  const extra = e.tex && e.t !== 'slot' ? ' ' + e.tex.split('/').pop() : '';
  return NAMES[e.t] + extra + ' (' + e.x + '|' + e.y + ')';
}

/* ---------------------------------------------------------------- Eigenschaften */
function field(label, control) { return h('div', { className: 'row' }, h('label', {}, label), control); }
function numberField(label, value, apply, stepper) {
  const input = h('input', { type: 'number', value, inputMode: 'numeric', name: label, onchange: () => apply(+input.value) });
  if (!stepper) return field(label, input);
  return h('div', { className: 'row' }, h('label', {}, label),
    h('button', { onclick: () => apply(value - S.snap) }, '−'), input, h('button', { onclick: () => apply(value + S.snap) }, '+'));
}
function colorField(label, value, apply) {
  return field(label, h('input', { type: 'color', value: value || '#4c4c4c', onchange: ev => apply(ev.target.value) }));
}
function check(label, value, apply) {
  return field(label, h('input', { type: 'checkbox', checked: !!value, onchange: ev => apply(ev.target.checked) }));
}
function select(label, value, options, apply) {
  return field(label, h('select', { onchange: ev => apply(ev.target.value) },
    options.map(([v, n]) => h('option', { value: v, selected: v === value }, n))));
}

function buildProps() {
  const box = $('#props');
  if (box.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  box.textContent = '';
  const list = selected();
  if (!list.length) {
    box.append(h('h3', {}, 'Fenster'),
      field('Name', h('input', { type: 'text', value: S.doc.name, onchange: ev => edit(() => { S.doc.name = ev.target.value.slice(0, 80) || 'Eigener Container'; }) })),
      numberField('Breite', S.doc.w, v => edit(() => setWindowSize(v, S.doc.h)), true),
      numberField('Höhe', S.doc.h, v => edit(() => setWindowSize(S.doc.w, v)), true),
      check('Inventar mitführen', S.keepInv, v => { S.keepInv = v; }),
      h('p', { className: 'note' }, S.doc.els.filter(e => e.t === 'slot').length + ' Slots, ' + S.doc.els.length + ' Elemente.'),
      S.doc.source ? h('p', { className: 'note' }, 'Vorlage berechnet aus ' + S.doc.source) : null,
      h('p', { className: 'note' }, 'Element antippen zum Bearbeiten. Der Fensterhintergrund ist gesperrt (Reiter „Ebenen“).'));
    return;
  }
  const actions = h('div', { className: 'btns' },
    h('button', { onclick: () => reorder('front') }, 'Ganz vorn'), h('button', { onclick: () => reorder('up') }, 'Vor'),
    h('button', { onclick: () => reorder('down') }, 'Zurück'), h('button', { onclick: () => reorder('back') }, 'Ganz hinten'));
  if (list.length > 1) {
    box.append(h('h3', {}, list.length + ' Elemente'),
      h('div', { className: 'btns' }, [['left', 'Links'], ['cx', 'Mitte'], ['right', 'Rechts'], ['top', 'Oben'], ['cy', 'Mitte ↕'], ['bottom', 'Unten']]
        .map(([k, n]) => h('button', { onclick: () => align(k) }, n))),
      h('div', { className: 'btns' }, h('button', { onclick: centerInWindow }, 'Waagerecht zentrieren'),
        h('button', { onclick: () => edit(() => { const g = S.nextId++; selected().forEach(e => { e.grp = g; }); }) }, 'Gruppieren'),
        h('button', { onclick: () => edit(() => selected().forEach(e => { delete e.grp; })) }, 'Gruppe lösen')),
      list.some(e => e.t === 'slot') ? h('div', { className: 'btns' }, h('button', { onclick: () => showRotation('sil') }, 'Wechsel-Animation …'),
        h('button', { onclick: () => edit(() => selected().forEach(e => { delete e.rot; delete e.ms; })) }, 'Wechsel aus')) : null,
      h('div', { className: 'btns' }, [[-1, 0, '←'], [0, -1, '↑'], [0, 1, '↓'], [1, 0, '→']].map(([x, y, n]) => h('button', { onclick: () => nudge(x * S.snap, y * S.snap) }, n))),
      actions);
    return;
  }
  const e = list[0];
  const set = (k, v) => edit(() => { if (v === '' || v == null || v === false) delete e[k]; else e[k] = v; });
  box.append(h('h3', {}, e.role === 'window' ? 'Fensterhintergrund' : NAMES[e.t]));
  box.append(numberField('X', e.x, v => edit(() => { e.x = num(v, -2048, 2048, e.x); }), true),
    numberField('Y', e.y, v => edit(() => { e.y = num(v, -2048, 2048, e.y); }), true));
  if (e.t !== 'text') {
    const size = (k, v) => edit(() => {
      v = num(v, 1, 1024, e[k]);
      if (e.role === 'window') setWindowSize(k === 'w' ? v : e.w, k === 'h' ? v : e.h); else e[k] = v;
    });
    box.append(numberField('Breite', e.w, v => size('w', v), true), numberField('Höhe', e.h, v => size('h', v), true));
  }
  if (e.t === 'text') {
    box.append(field('Text', h('textarea', { rows: 2, value: e.text, oninput: ev => { e.text = ev.target.value.slice(0, 500); changed(); },
        onfocus: () => { S.textBefore = JSON.stringify(S.doc); }, onchange: () => { if (S.textBefore && S.textBefore !== JSON.stringify(S.doc)) remember(S.textBefore); S.textBefore = null; } })),
      colorField('Farbe', e.color, v => set('color', v)),
      h('div', { className: 'btns' }, [['#4c4c4c', 'Titel'], ['#ffffff', 'Weiß'], ['#80ff20', 'Grün'], ['#ff5959', 'Rot']].map(([c, n]) => h('button', { onclick: () => set('color', c) }, n))),
      check('Schatten', e.shadow, v => set('shadow', v)),
      select('Ausrichtung', e.align, [['left', 'Links'], ['center', 'Mitte'], ['right', 'Rechts']], v => set('align', v)),
      select('Schrift', e.font || '', [['', 'Pixelschrift'], ['rune', 'Runen']], v => set('font', v)));
  }
  if (e.t === 'image' || e.t === 'slot' || e.t === 'button') {
    box.append(h('div', { className: 'btns' }, h('button', { onclick: () => pickTexture(k => edit(() => { e.tex = k; delete e.frame; })) }, 'Textur tauschen'),
      h('button', { onclick: () => edit(() => { const m = DATA.tex[e.tex]; e.w = m.size[0]; e.h = m.size[1]; }) }, 'Originalgröße')),
      h('p', { className: 'note' }, e.tex.replace('textures/', '')));
  }
  if (e.clip) {
    const range = h('input', { type: 'range', min: 0, max: 100, value: Math.round((e.value || 0) * 100),
      onpointerdown: () => { S.textBefore = JSON.stringify(S.doc); },
      oninput: ev => { e.value = ev.target.value / 100; changed(); },
      onchange: () => { if (S.textBefore) remember(S.textBefore); S.textBefore = null; } });
    box.append(field('Füllstand', range));
  }
  if (e.t === 'image') {
    box.append(colorField('Einfärben', e.tint || '#ffffff', v => set('tint', v === '#ffffff' ? '' : v)),
      select('Deckkraft', String(e.alpha == null ? 1 : e.alpha), [['1', '100 %'], ['0.8', '80 %'], ['0.55', '55 %'], ['0.3', '30 %']], v => set('alpha', +v === 1 ? '' : +v)));
    if (DATA.tex[e.tex].frames) box.append(numberField('Bild Nr.', (e.frame || 0) + 1, v => set('frame', (num(v, 1, 64, 1) - 1) % DATA.tex[e.tex].frames), true));
  }
  if (e.t === 'slot') {
    box.append(numberField('Anzahl', e.count || 0, v => set('count', num(v, 0, 999, 0)), true));
    if (e.sil && DATA.tex[e.sil].frames) box.append(numberField('Silhouette Nr.', (e.frame || 0) + 1, v => set('frame', (num(v, 1, 64, 1) - 1 + DATA.tex[e.sil].frames) % DATA.tex[e.sil].frames), true));
    if (e.ghost) box.append(check('Silhouette gefüllt', e.filled, v => set('filled', v)));
    box.append(h('div', { className: 'btns' }, h('button', { onclick: () => showRotation('sil') }, 'Wechsel-Animation …'),
      e.rot ? h('button', { onclick: () => edit(() => { delete e.rot; delete e.ms; }) }, 'Wechsel aus') : null,
      h('button', { onclick: () => { S.tab = 'scripts'; buildPalette(); if (innerWidth < 860) sheet('#left'); } }, 'Slot-Script')),
      h('p', { className: 'note' }, 'Element #' + e.id + '. Silhouette und Item: links in den gleichnamigen Reitern antippen.'));
  }
  if (e.t === 'button') {
    box.append(field('Aufschrift', h('input', { type: 'text', value: e.label || '', onchange: ev => edit(() => { e.label = ev.target.value.slice(0, 100); }) })),
      colorField('Schriftfarbe', e.labelColor, v => set('labelColor', v)),
      h('div', { className: 'btns' }, h('button', { onclick: () => pickTexture(k => edit(() => { e.icon = k; const m = DATA.tex[k]; e.iw = Math.min(64, m.size[0]); e.ih = Math.min(64, m.size[1]); })) }, 'Symbol wählen'),
        h('button', { onclick: () => edit(() => { delete e.icon; delete e.iw; delete e.ih; }) }, 'Ohne Symbol')));
  }
  if (e.t === 'rect') box.append(colorField('Farbe', e.color, v => set('color', v)));
  box.append(check('Gesperrt', e.locked, v => set('locked', v)),
    h('div', { className: 'btns' }, h('button', { onclick: centerInWindow }, 'Waagerecht zentrieren'),
      e.grp ? h('button', { onclick: () => edit(() => { delete e.grp; }) }, 'Aus Gruppe lösen') : null),
    actions);
}

function refresh() {
  buildProps();
  if (['layers', 'scripts', 'colors', 'mine'].includes(S.tab) && !$('#palette').contains(document.activeElement)) buildPalette();
  document.querySelector('[data-act=undo]').disabled = !S.undo.length;
  document.querySelector('[data-act=redo]').disabled = !S.redo.length;
}

/* ---------------------------------------------------------------- Dialoge */
function openModal(title, ...content) {
  $('#modaltitle').textContent = title;
  const body = $('#modalbody');
  body.textContent = '';
  body.append(...content);
  body.scrollTop = 0;
  $('#modal').hidden = false;
}
const closeModal = () => { $('#modal').hidden = true; $('#modalbody').textContent = ''; };
$('#modal').addEventListener('click', ev => { if (ev.target.id === 'modal') closeModal(); });

function pickTexture(done) {
  const parts = [];
  for (const [title, keys] of [['Maces, Scherben & eigene', Object.keys(LIB.tex)], ...DATA.gallery, ['Items', DATA.items.map(i => i[0])]])
    parts.push(h('h3', {}, title), h('div', { className: 'tiles' }, keys.map(k => {
      const m = DATA.tex[k];
      return tile(k.split('/').pop(), mkImage(k, m.size[0], m.size[1]), () => { closeModal(); done(k); });
    })));
  openModal('Textur wählen', ...parts);
}

function cardFor(t) {
  const r = renderDoc(templateDoc(t));
  const c = r.canvas;
  const k = Math.min(128 / c.width, 112 / c.height);
  c.style.width = c.width * k + 'px'; c.style.height = c.height * k + 'px';
  return h('button', { 'data-template': t.id, onclick: () => { closeModal(); loadTemplate(t.id); } }, h('div', { className: 'pic' }, c), h('span', {}, t.name));
}
function showTemplates() {
  const groups = [...new Set(DATA.templates.map(t => t.group))];
  const parts = [h('div', { className: 'btns' },
    h('button', { id: 'blank', onclick: () => newDoc(false) }, 'Leeres Fenster'),
    h('button', { id: 'blankinv', onclick: () => newDoc(true) }, 'Leer mit Inventar'))];
  for (const g of groups)
    parts.push(h('h3', {}, g), h('div', { className: 'cards' }, DATA.templates.filter(t => t.group === g).map(cardFor)));
  openModal('Vorlagen (' + DATA.templates.length + ')', ...parts);
}
function newDoc(withInventory) {
  closeModal();
  remember();
  const scheme = S.doc.scheme;
  setDoc(emptyDoc(withInventory));
  if (scheme) S.doc.scheme = scheme;
  leavePlay();
  changed(); refresh(); fit();
}
function showNew() {
  openModal('Neu anfangen', h('div', { className: 'list' },
    h('button', { onclick: () => newDoc(false) }, 'Leeres Fenster (176 × 166)'),
    h('button', { onclick: () => newDoc(true) }, 'Leeres Fenster mit Inventar'),
    h('p', { className: 'note' }, 'Das jetzige Fenster bleibt über „Zurück“ erreichbar.')));
}

const fileName = () => (S.doc.name.replace(/[^\wäöüÄÖÜß-]+/g, '_').replace(/^_+|_+$/g, '') || 'container');
function exportJSON() {
  const out = { format: 'mc-baukasten', version: 1, ...S.doc };
  const lib = usedLib(S.doc);
  if (lib) out.lib = lib;
  return JSON.stringify(out);
}
function downloadLink(blob, name, label) {
  return h('a', { className: 'dl', href: URL.createObjectURL(blob), download: name }, label);
}
function shareButton(blob, name) {
  try {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] }))
      return h('button', { onclick: () => navigator.share({ files: [file] }).catch(() => {}) }, 'Teilen / in Dateien sichern');
  } catch (err) { /* Teilen nicht verfügbar */ }
  return null;
}
function showSave() {
  const json = exportJSON(), name = fileName() + '.json';
  const blob = new Blob([json], { type: 'application/json' });
  const area = h('textarea', { id: 'jsonout', rows: 6, value: json, readOnly: true, style: 'width:100%' });
  openModal('Speichern als JSON',
    h('div', { className: 'btns' }, downloadLink(blob, name, 'Datei herunterladen'), shareButton(blob, name),
      h('button', { onclick: () => {
        area.select();
        const done = () => toast('Kopiert');
        if (navigator.clipboard) navigator.clipboard.writeText(json).then(done, () => { document.execCommand('copy'); done(); });
        else { document.execCommand('copy'); done(); }
      } }, 'Text kopieren')),
    area,
    h('p', { className: 'note' }, 'Der letzte Stand wird zusätzlich automatisch im Browser gemerkt.'));
}
async function importJSON(text) {
  let doc;
  try {
    const raw = JSON.parse(text);
    if (raw && raw.lib) { await loadLibData(raw.lib); saveLib(); }
    doc = sanitize(raw);
  } catch (err) { toast('Laden fehlgeschlagen: ' + (err instanceof SyntaxError ? 'kein gültiges JSON' : err.message)); return false; }
  remember();
  setDoc(doc);
  leavePlay();
  closeModal(); changed(); refresh(); fit();
  toast('Geladen: ' + doc.name);
  return true;
}
function showLoad() {
  const area = h('textarea', { id: 'jsonin', rows: 6, placeholder: 'oder JSON hier einfügen', style: 'width:100%' });
  openModal('Laden',
    h('div', { className: 'btns' }, h('button', { onclick: () => $('#file').click() }, 'JSON-Datei wählen')),
    area,
    h('div', { className: 'btns' }, h('button', { className: 'main', onclick: () => importJSON(area.value) }, 'Eingefügten Text laden')));
}
$('#file').addEventListener('change', ev => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  if (f.size > 12e6) return toast('Datei zu groß');
  f.text().then(importJSON);
});

/* PNG-Export. Sehr große Ausgaben werden verkleinert (Grenze mobiler Browser). */
function exportCanvas(k, bg) {
  const r = renderDoc(shownDoc(), 0);
  while (k > 1 && r.canvas.width * r.canvas.height * k * k > 16e6) k--;
  return { canvas: scaled(r.canvas, k, bg), k, base: r.canvas };
}
function showExport() {
  const scale = h('select', { id: 'scale' }, [1, 2, 3, 4, 6, 8].map(k => h('option', { value: k, selected: k === 4 }, k === 1 ? '1× (Original)' : k + '×')));
  const back = h('select', { id: 'back' }, [['', 'durchsichtig'], ['#313233', 'dunkel'], ['#8cb6fc', 'Himmelblau'], ['#ffffff', 'weiß']].map(([v, n]) => h('option', { value: v }, n)));
  const out = h('div', {});
  const update = () => {
    const res = exportCanvas(+scale.value, back.value);
    const url = res.canvas.toDataURL('image/png');
    const name = fileName() + '_' + res.k + 'x.png';
    out.textContent = '';
    res.canvas.toBlob(blob => {
      out.textContent = '';
      out.append(h('p', { className: 'note' }, res.canvas.width + ' × ' + res.canvas.height + ' Pixel. Auf dem iPad: Bild gedrückt halten → „Sichern“.'),
        h('div', { className: 'btns' }, downloadLink(blob, name, 'PNG herunterladen'), shareButton(blob, name)),
        h('img', { id: 'preview', src: url, alt: 'Vorschau' }));
    }, 'image/png');
  };
  scale.onchange = update; back.onchange = update;
  openModal('Als PNG exportieren', field('Größe', scale), field('Hintergrund', back), out);
  update();
}

/* ---------------------------------------------------------------- Knöpfe, Tasten */
function closeSheets() { for (const p of document.querySelectorAll('.panel')) p.classList.remove('open'); }
function sheet(id) {
  const p = $(id), open = !p.classList.contains('open');
  closeSheets();
  p.classList.toggle('open', open);
  fit();
}
const ACTIONS = {
  templates: showTemplates, empty: showNew, save: showSave, load: showLoad, export: showExport, close: closeModal,
  undo: () => step(S.undo, S.redo), redo: () => step(S.redo, S.undo),
  copy, paste, duplicate, delete: remove,
  zoomin: () => zoom(Math.floor(V.k) + 1), zoomout: () => zoom(Math.ceil(V.k) - 1), fit,
  grid: () => { S.grid = !S.grid; $('#gridbtn').classList.toggle('on', S.grid); draw(); },
  magnet: () => { S.magnet = !S.magnet; $('#magnetbtn').classList.toggle('on', S.magnet); },
  multi: () => { S.multi = !S.multi; $('#multibtn').classList.toggle('on', S.multi); },
  'sheet-left': () => sheet('#left'), 'sheet-right': () => sheet('#right'),
  play: togglePlay, chat: toggleChat,
};
document.body.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act]');
  if (b && ACTIONS[b.dataset.act]) ACTIONS[b.dataset.act]();
});
$('#tabs').addEventListener('click', ev => {
  const b = ev.target.closest('[data-tab]');
  if (b) { S.tab = b.dataset.tab; buildPalette(); $('#palette').scrollTop = 0; }
});
$('#snap').addEventListener('change', ev => { S.snap = +ev.target.value; refresh(); });

addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { if (!$('#modal').hidden) closeModal(); else { S.sel.clear(); refresh(); draw(); } return; }
  if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || !$('#modal').hidden) return;
  const ctrl = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
  const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (arrows[k]) { const s = ev.shiftKey ? 9 : S.snap; nudge(arrows[k][0] * s, arrows[k][1] * s); }
  else if (ctrl && k === 'z') ev.shiftKey ? ACTIONS.redo() : ACTIONS.undo();
  else if (ctrl && k === 'y') ACTIONS.redo();
  else if (ctrl && k === 'c') copy();
  else if (ctrl && k === 'v') paste();
  else if (ctrl && k === 'd') duplicate();
  else if (ctrl && k === 'a') { S.sel = new Set(S.doc.els.filter(e => !e.locked && !e.hidden).map(e => e.id)); refresh(); draw(); }
  else if (ctrl && k === 's') showSave();
  else if (k === 'delete' || k === 'backspace') remove();
  else if (k === ' ') S.space = true;
  else return;
  ev.preventDefault();
});
addEventListener('keyup', ev => { if (ev.key === ' ') S.space = false; });
addEventListener('pagehide', () => { if (S.doc) autosave(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && S.doc) autosave(); });

/* ---------------------------------------------------------------- Start */
loadImages().then(initLib).then(() => {
  let doc = null;
  try { const saved = localStorage.getItem(STORE); if (saved) doc = sanitize(JSON.parse(saved)); } catch (err) { doc = null; }
  setDoc(doc || templateDoc(DATA.templates.find(t => t.id === 'truhe')));
  buildPalette(); refresh(); resize(); fit();
  new ResizeObserver(() => { const w = view.width; resize(); if (!w) fit(); }).observe($('#stage'));
  startFeatures();
  addEventListener('orientationchange', () => setTimeout(() => { resize(); fit(); }, 250));
  window.__BK__ = { S, V, LIB, DATA, loadTemplate, exportCanvas, exportJSON, importJSON, renderDoc, templateDoc, fit,
    runScript, applyActions, importPack, allItems, ready: true };
}).catch(err => { $('#info').textContent = 'Fehler beim Start: ' + err.message; });
