// OpenPics · Bildbearbeitung mit Ebenen (Referenz: Photoshop, Pixelmator Pro; Kürzel aus docs/recherche/kreativ-shortcuts.md §5 [V-A])
// Werkzeuge: Verschieben V, Auswahlrechteck/-ellipse M, Lasso L, Zauberstab W, Zuschneiden C, Pipette I, Pinsel B, Kopierstempel S,
// Radiergummi E, Füllen G, Text T, Form U, Hand H, Zoom Z. Ebenen mit Deckkraft, Füllmethode, Sichtbarkeit, Sperre, Duplizieren (Strg+J),
// Zusammenfügen (Strg+E), Frei transformieren (Strg+T). Auswahl: alles (Strg+A), aufheben (Strg+D), umkehren (Umschalt+F7 / Umschalt+Strg+I),
// füllen (Alt+Rücktaste), löschen. Anpassungen: Helligkeit/Kontrast, Belichtung, Sättigung/Dynamik, Farbton, Temperatur, Tonwerte, Weichzeichnen,
// Schärfen, Schwarzweiß, Sepia, Umkehren, Rauschen. Bild-/Arbeitsflächengröße, Drehen, Spiegeln. Export PNG/JPEG/WebP mit Qualität und Größe.
import { HAS_FILTER, applyFilter } from '../../shared/canvasfx.js';
import { createApp, $, $$, esc, ic, uid, readText, readURL, toast, dialog, ask, mod, isMac, B, M, S, NUM, CL, T, IC } from '../../shared/core.js';
import * as FX from './fx.js';

let doc, api, view, vctx, ov, octx, zoom = 1, pan = { x: 0, y: 0 }, tool = 'brush', fg = '#1c1c1f', bg = '#ffffff', brush = { size: 24, hard: .8, opacity: 1 };
const cv = new Map(), cvm = new Map(), mcache = new Map(), murl = new Map(), dirty = new Set(), urlCache = new Map(); let sel = null, optsEl = null, clip = null, lastSel = null, cropRatio = '', lastFx = null, maskEdit = false;
const V = { grid: false, gridSize: 100, pixelGrid: true, rulers: false, guides: true, snap: true, quick: false, bounds: false }; // reine Darstellung, nicht im Dokument
const docDefaults = d => ({ guides: [], ssel: null, ...d });
// // sel: Canvas-Maske (Alpha) in Dokumentgröße oder null
const L = () => doc.layers.find(l => l.id === doc.active) || doc.layers.at(-1);
const BLEND = { 'source-over': 'Normal', multiply: 'Multiplizieren', screen: 'Negativ multiplizieren', overlay: 'Ineinanderkopieren', 'soft-light': 'Weiches Licht', 'hard-light': 'Hartes Licht', darken: 'Abdunkeln', lighten: 'Aufhellen', difference: 'Differenz', color: 'Farbe', luminosity: 'Luminanz', 'color-dodge': 'Aufhellen (Abwedeln)', 'color-burn': 'Abdunkeln (Nachbelichten)', exclusion: 'Ausschluss', hue: 'Farbton', saturation: 'Sättigung', 'plus-lighter': 'Addieren' };
const TOOLS = [['move', 'Verschieben', 'V', '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'], ['marquee', 'Auswahlrechteck', 'M', '<rect x="4" y="5" width="16" height="14" stroke-dasharray="3 2"/>'], ['ellmarq', 'Auswahlellipse', 'M', '<ellipse cx="12" cy="12" rx="8" ry="6" stroke-dasharray="3 2"/>'], ['lasso', 'Lasso', 'L', '<path d="M6 15c-3-5 2-10 8-9s7 6 2 8-9 1-10 1" stroke-dasharray="3 2"/><path d="M7 15c-1 2 0 4 2 4"/>'], ['wand', 'Zauberstab', 'W', '<path d="m4 20 11-11M15 4v3M19 8h-3M18 4l-2 2M12 7l1 1"/>'], ['crop', 'Zuschneiden', 'C', '<path d="M6 2v16h16M2 6h16v16"/>'], ['eyedrop', 'Pipette', 'I', '<path d="m14 4 6 6-9 9H5v-6z"/>'], ['brush', 'Pinsel', 'B', '<path d="M4 20c3 0 5-2 5-4l9-9-2-2-9 9c-2 0-3 2-3 6z"/>'], ['clone', 'Kopierstempel', 'S', '<path d="M8 4h8v5H8zM12 9v5M6 14h12v3H6zM4 20h16"/>'], ['eraser', 'Radiergummi', 'E', '<path d="m7 21-4-4L14 6l6 6-9 9zM9 21h12"/>'], ['fill', 'Füllen', 'G', '<path d="M5 12 12 5l7 7-7 7z"/><path d="M20 16s2 2 2 3a2 2 0 0 1-4 0c0-1 2-3 2-3"/>'], ['text', 'Text', 'T', '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'], ['shape', 'Form', 'U', '<rect x="4" y="6" width="16" height="12" rx="2"/>'], ['hand', 'Hand', 'H', '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2.5-4a1.5 1.5 0 0 1 2.5-1.6L8 13"/>'], ['zoom', 'Zoom', 'Z', '<circle cx="11" cy="11" r="7"/><path d="m21 21-5-5M8 11h6M11 8v6"/>']];
const EXTRA = [['gradient', 'Verlauf', 'Umschalt+G'], ['blurtool', 'Weichzeichner-Pinsel', 'R'], ['sharptool', 'Scharfzeichner-Pinsel', 'Umschalt+R'], ['dodge', 'Abwedler', 'O'], ['burn', 'Nachbelichter', 'Umschalt+O']];
const ALLT = [...TOOLS, ...EXTRA], PAINT = ['brush', 'eraser', 'clone', 'blurtool', 'sharptool', 'dodge', 'burn'], RETOUCH = ['blurtool', 'sharptool', 'dodge', 'burn'];
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctxOf = l => cv.get(l.id).getContext('2d', { willReadFrequently: true });
function touch(l) { dirty.add(l.id); urlCache.delete(l.id); murl.delete(l.id); mcache.delete(l.id); }
function rendered(l) { const c = cv.get(l.id), m = cvm.get(l.id); if (!m || l.mon === false) return c; let r = mcache.get(l.id); if (!r) { r = mk(c.width, c.height); const g = r.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); mcache.set(l.id, r); } return r; }
// ---------- Darstellung ----------
function composite(target = view, withChecker = true) {
  const g = target.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, target.width, target.height);
  if (target === view) { g.translate(target.width / 2 + pan.x, target.height / 2 + pan.y); g.scale(zoom, zoom); g.translate(-doc.w / 2, -doc.h / 2); g.imageSmoothingEnabled = zoom < 2; }
  if (withChecker) { g.fillStyle = g.createPattern(checker(), 'repeat'); g.fillRect(0, 0, doc.w, doc.h); }
  for (const l of doc.layers) { if (!l.visible || !cv.get(l.id)) continue; g.globalAlpha = l.opacity; g.globalCompositeOperation = l.blend; g.drawImage(rendered(l), l.x || 0, l.y || 0); }
  g.restore(); if (target === view) drawOverlay();
}
let chk; function checker() { if (chk) return chk; chk = mk(16, 16); const g = chk.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#e6e6ea'; g.fillRect(0, 0, 8, 8); g.fillRect(8, 8, 8, 8); return chk; }
function drawOverlay() {
  const g = octx; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ov.width, ov.height); g.translate(ov.width / 2 + pan.x, ov.height / 2 + pan.y); g.scale(zoom, zoom); g.translate(-doc.w / 2, -doc.h / 2);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1 / zoom; g.strokeRect(0, 0, doc.w, doc.h);
  if (sel) { if (!sel.outline) sel.outline = outline(sel.mask); const t = (performance.now() / 60) % 8; g.setLineDash([4 / zoom, 4 / zoom]); g.lineDashOffset = -t / zoom; g.strokeStyle = '#000'; g.stroke(sel.outline); g.lineDashOffset = (4 - t) / zoom; g.strokeStyle = '#fff'; g.stroke(sel.outline); g.setLineDash([]); }
  if (temp) temp(g);
  if (xform) { const b = xform.b; g.strokeStyle = '#1677ff'; g.lineWidth = 1.5 / zoom; g.save(); g.translate(b.x + b.w / 2, b.y + b.h / 2); g.rotate(xform.rot); g.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h); g.fillStyle = '#fff'; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { g.fillRect(sx * b.w / 2 - 4 / zoom, sy * b.h / 2 - 4 / zoom, 8 / zoom, 8 / zoom); g.strokeRect(sx * b.w / 2 - 4 / zoom, sy * b.h / 2 - 4 / zoom, 8 / zoom, 8 / zoom); }); g.beginPath(); g.arc(0, -b.h / 2 - 22 / zoom, 5 / zoom, 0, 7); g.fill(); g.stroke(); g.restore(); }
}
let temp = null, xform = null, marchT;
function outline(mask) { // Umriss der Auswahl als Path2D (Kanten zwischen gewählten und nicht gewählten Pixeln, auf 2 px gerastert)
  const w = mask.width, h = mask.height, d = mask.getContext('2d').getImageData(0, 0, w, h).data, p = new Path2D(), s = Math.max(1, Math.round(Math.max(w, h) / 1200));
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 127;
  for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { const a = on(x, y); if (a !== on(x + s, y)) { p.moveTo(x + s, y); p.lineTo(x + s, y + s); } if (a !== on(x, y + s)) { p.moveTo(x, y + s); p.lineTo(x + s, y + s); } if (x === 0 && a) { p.moveTo(0, y); p.lineTo(0, y + s); } if (y === 0 && a) { p.moveTo(x, 0); p.lineTo(x + s, 0); } }
  return p;
}
// ---------- Oberfläche ----------
function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools" id="opts"></div>
  <div class="os-main"><aside class="side left tools-col" aria-label="Werkzeuge">${TOOLS.map(([t, l, k, svg]) => `<button class="tb" data-tool="${t}" title="${l} (${k})" aria-label="${l}"><svg viewBox="0 0 24 24">${svg}</svg></button>`).join('')}<div class="colors"><input type="color" id="fg" title="Vordergrundfarbe" value="${fg}"><input type="color" id="bgc" title="Hintergrundfarbe (X tauscht)" value="${bg}"></div></aside>
    <div class="canvas" id="wrap"><canvas id="view"></canvas><canvas id="ov"></canvas></div>
    <aside class="side" id="panel" aria-label="Ebenen und Anpassungen"></aside></div>
  <div class="status"><button class="tb" id="zo">−</button><span id="zl"></span><button class="tb" id="zi">+</button><button class="tb" id="z1" title="100 % (Strg+1)">100 %</button><button class="tb" id="zf" title="Einpassen (Strg+0)">Einpassen</button><span id="info"></span></div>`;
  view = $('#view'); ov = $('#ov'); vctx = view.getContext('2d'); octx = ov.getContext('2d');
  $$('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#fg').oninput = e => fg = e.target.value; $('#bgc').oninput = e => bg = e.target.value;
  $('#zi').onclick = () => setZoom(zoom * 1.25); $('#zo').onclick = () => setZoom(zoom / 1.25); $('#z1').onclick = () => setZoom(1); $('#zf').onclick = fit;
  ov.addEventListener('pointerdown', down); ov.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey || e.altKey) setZoom(zoom * Math.exp(-e.deltaY * .002)); else { pan.x -= e.deltaX; pan.y -= e.deltaY; composite(); } }, { passive: false });
  ov.addEventListener('pointermove', e => { if (!doc) return; const p = docPt(e); $('#info').textContent = `${doc.w} × ${doc.h} px · x ${Math.floor(p.x)} y ${Math.floor(p.y)}`; if (tool === 'brush' || tool === 'eraser' || tool === 'clone') { cursorRing = p; if (!drag) drawOverlay(); } });
  document.addEventListener('keydown', key, { signal: api.signal }); document.addEventListener('keyup', e => { if (e.code === 'Space' && spaceHand) { spaceHand = false; setTool(prevTool); } }, { signal: api.signal });
  document.addEventListener('paste', paste, { signal: api.signal });
  new ResizeObserver(resize).observe($('#wrap'));
  clearInterval(marchT); marchT = setInterval(() => sel && doc && drawOverlay(), 120);
}
let cursorRing = null;
function resize() { const w = $('#wrap'); if (!w || !doc) return; const r = w.getBoundingClientRect(); const dpr = 1; for (const c of [view, ov]) { c.width = r.width * dpr; c.height = r.height * dpr; c.style.width = r.width + 'px'; c.style.height = r.height + 'px'; } composite(); }
function setZoom(z) { zoom = Math.max(.05, Math.min(32, z)); $('#zl').textContent = Math.round(zoom * 100) + ' %'; composite(); }
function fit() { const w = $('#wrap'); const r = w.getBoundingClientRect(); const L0 = ($('.tools-col')?.getBoundingClientRect().right || 0) + 12, R0 = innerWidth > 760 ? ($('#panel')?.getBoundingClientRect().left || r.width) - 12 : r.width - 12, T0 = ($('#opts')?.getBoundingClientRect().bottom || 100) + 12, B0 = r.height - 52; const W = Math.max(100, R0 - L0), H = Math.max(100, B0 - T0); zoom = Math.min(W / doc.w, H / doc.h); pan = { x: (L0 + R0) / 2 - r.width / 2, y: (T0 + B0) / 2 - r.height / 2 }; setZoom(zoom); }
const docPt = e => { const r = ov.getBoundingClientRect(); return { x: (e.clientX - r.left - ov.width / 2 - pan.x) / zoom + doc.w / 2, y: (e.clientY - r.top - ov.height / 2 - pan.y) / zoom + doc.h / 2 }; };
function setTool(t) { if (xform && t !== 'move') commitXform(); tool = t; $$('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); ov.dataset.tool = t; options(); temp = null; drawOverlay(); }
function options() {
  const o = $('#opts'); const R = (id, l, min, max, step, v) => `<label class="opt">${l}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><output>${v}</output></label>`;
  const name = TOOLS.find(t => t[0] === tool)?.[1];
  let h = `<b class="tname">${name}</b><span class="sep"></span>`;
  if (['brush', 'eraser', 'clone'].includes(tool)) h += R('bsize', 'Größe', 1, 400, 1, brush.size) + R('bhard', 'Härte', 0, 1, .05, brush.hard) + R('bop', 'Deckkraft', .05, 1, .05, brush.opacity) + (tool === 'clone' ? '<span class="mute">Alt+Klick setzt die Quelle</span>' : '');
  else if (tool === 'wand' || tool === 'fill') h += R('tol', 'Toleranz', 0, 255, 1, doc.tol ?? 32) + `<label class="opt"><input type="checkbox" id="contig" ${doc.contig !== false ? 'checked' : ''}> Benachbart</label>`;
  else if (tool === 'crop') h += `<select class="inp" id="ratio"><option value="">Frei</option><option value="1">1:1</option><option value="1.3333">4:3</option><option value="1.7778">16:9</option><option value="0.8">4:5</option></select><span class="mute">Rahmen ziehen, Enter bestätigt, Esc bricht ab</span>`;
  else if (tool === 'text') h += `<select class="inp" id="tfont"><option value="system-ui, sans-serif">System</option><option value="Georgia, serif">Serif</option><option value="Impact, sans-serif">Impact</option><option value="ui-monospace, monospace">Mono</option></select>${R('tsize', 'Größe', 8, 400, 1, doc.tsize || 64)}`;
  else if (tool === 'shape') h += `<select class="inp" id="shp"><option value="rect">Rechteck</option><option value="round">Abgerundet</option><option value="ell">Ellipse</option><option value="line">Linie</option></select><label class="opt"><input type="checkbox" id="shpfill" checked> Gefüllt</label>`;
  else if (tool === 'move') h += `<button class="tb" id="xf">Frei transformieren (${isMac ? '⌘T' : 'Strg+T'})</button>${xform ? '<button class="tb" id="xok">Anwenden (Enter)</button><button class="tb" id="xno">Abbrechen (Esc)</button>' : ''}`;
  else if (['marquee', 'ellmarq', 'lasso'].includes(tool)) h += `<span class="mute">Umschalt addiert, Alt zieht ab</span><button class="tb" id="selall">Alles</button><button class="tb" id="selnone">Aufheben</button><button class="tb" id="selinv">Umkehren</button><button class="tb" id="selfill">Füllen</button><button class="tb" id="seldel">Löschen</button><button class="tb" id="selcopy">Als neue Ebene</button>`;
  o.innerHTML = h;
  $$('input[type=range]', o).forEach(i => i.oninput = () => { i.nextElementSibling.value = i.value; ({ bsize: () => brush.size = +i.value, bhard: () => brush.hard = +i.value, bop: () => brush.opacity = +i.value, tol: () => doc.tol = +i.value, tsize: () => doc.tsize = +i.value })[i.id]?.(); });
  $('#contig')?.addEventListener('change', e => doc.contig = e.target.checked);
  const bind = (id, f) => $(id)?.addEventListener('click', f);
  bind('#xf', startXform); bind('#xok', commitXform); bind('#xno', cancelXform); bind('#selall', selectAll); bind('#selnone', deselect); bind('#selinv', invertSel); bind('#selfill', () => fillSel(fg)); bind('#seldel', clearSel); bind('#selcopy', selToLayer);
}
// ---------- Ebenen ----------
function newLayer(name = 'Ebene', w = doc.w, h = doc.h) { const l = { id: uid(), name, visible: true, opacity: 1, blend: 'source-over', locked: false, x: 0, y: 0 }; cv.set(l.id, mk(w, h)); touch(l); return l; }
function addLayer(l, above = true) { const i = doc.layers.indexOf(L()); doc.layers.splice(above ? i + 1 : i, 0, l); doc.active = l.id; }
function panel() {
  const p = $('#panel'), l = L();
  p.innerHTML = `<h3>Ebenen</h3><div class="lrow"><select id="blend" class="inp" title="Füllmethode">${Object.entries(BLEND).map(([k, v]) => `<option value="${k}"${l.blend === k ? ' selected' : ''}>${v}</option>`).join('')}</select><label class="mute">Deckkr.<input type="number" id="lop" min="0" max="100" value="${Math.round(l.opacity * 100)}"></label></div>
    <div class="layers">${[...doc.layers].reverse().map(x => `<div class="layer${x.id === l.id ? ' on' : ''}" data-l="${x.id}" draggable="true"><button class="tb mini" data-vis="${x.id}" title="Sichtbar">${x.visible ? '●' : '○'}</button><canvas data-th="${x.id}" width="40" height="30"></canvas><span>${esc(x.name)}</span>${x.locked ? '<small>gesperrt</small>' : ''}</div>`).join('')}</div>
    <div class="lbtns"><button class="tb" id="lnew" title="Neue Ebene (Umschalt+Strg+N)">${ic('plus')}</button><button class="tb" id="ldup" title="Duplizieren (Strg+J)">${ic('copy')}</button><button class="tb" id="lmerge" title="Mit darunter zusammenfügen (Strg+E)">${ic('down')}</button><button class="tb" id="llock" title="Sperren">${ic('lock')}</button><button class="tb" id="ldel" title="Löschen">${ic('trash')}</button></div>
    <h3>Anpassungen</h3><div class="adj">${['Helligkeit/Kontrast', 'Belichtung', 'Sättigung/Dynamik', 'Farbton', 'Temperatur', 'Tonwerte', 'Weichzeichnen', 'Schärfen', 'Schwarzweiß', 'Sepia', 'Umkehren', 'Rauschen'].map(n => `<button class="os-btn" data-adj="${n}">${n}</button>`).join('')}</div>
    <h3>Bild</h3><div class="adj"><button class="os-btn" data-img="size">Bildgröße …</button><button class="os-btn" data-img="canvas">Arbeitsfläche …</button><button class="os-btn" data-img="r90">Drehen 90°</button><button class="os-btn" data-img="r-90">Drehen −90°</button><button class="os-btn" data-img="fh">Horizontal spiegeln</button><button class="os-btn" data-img="fv">Vertikal spiegeln</button><button class="os-btn" data-img="flat">Reduzieren</button><button class="os-btn" data-img="trim">Rand trimmen</button></div>`;
  $$('[data-th]', p).forEach(c => { const s = cv.get(c.dataset.th); const g = c.getContext('2d'); const k = Math.min(40 / s.width, 30 / s.height); g.drawImage(checker(), 0, 0, 40, 30); g.drawImage(s, (40 - s.width * k) / 2, (30 - s.height * k) / 2, s.width * k, s.height * k); });
  $$('.layer', p).forEach(r => { r.onclick = e => { if (e.target.dataset.vis) return; doc.active = r.dataset.l; panel(); }; r.ondblclick = async () => { const x = doc.layers.find(y => y.id === r.dataset.l); const n = await (await import('../../shared/core.js')).ask('Ebene umbenennen', 'Name', x.name); if (n) { x.name = n; api.commit('Umbenennen'); panel(); } }; r.ondragstart = e => e.dataTransfer.setData('text/l', r.dataset.l); r.ondragover = e => e.preventDefault(); r.ondrop = e => { e.preventDefault(); const a = doc.layers.findIndex(x => x.id === e.dataTransfer.getData('text/l')), b = doc.layers.findIndex(x => x.id === r.dataset.l); if (a < 0 || a === b) return; doc.layers.splice(b, 0, doc.layers.splice(a, 1)[0]); api.commit('Reihenfolge'); refresh(); }; });
  $$('[data-vis]', p).forEach(b => b.onclick = () => { const x = doc.layers.find(y => y.id === b.dataset.vis); x.visible = !x.visible; api.commit('Sichtbarkeit'); refresh(); });
  $('#blend').onchange = e => { l.blend = e.target.value; api.commit('Füllmethode'); composite(); }; $('#lop').onchange = e => { l.opacity = Math.max(0, Math.min(100, +e.target.value)) / 100; api.commit('Deckkraft'); composite(); };
  $('#lnew').onclick = () => { addLayer(newLayer(`Ebene ${doc.layers.length + 1}`)); api.commit('Neue Ebene'); refresh(); }; $('#ldup').onclick = dupLayer; $('#lmerge').onclick = mergeDown; $('#llock').onclick = () => { l.locked = !l.locked; api.commit('Sperren'); panel(); }; $('#ldel').onclick = () => { if (doc.layers.length < 2) return toast('Die letzte Ebene bleibt'); doc.layers.splice(doc.layers.indexOf(l), 1); doc.active = doc.layers.at(-1).id; api.commit('Ebene löschen'); refresh(); };
  $$('[data-adj]', p).forEach(b => b.onclick = () => adjust(b.dataset.adj)); $$('[data-img]', p).forEach(b => b.onclick = () => imageOp(b.dataset.img));
}
function refresh() { composite(); panel(); }
function dupLayer() { const l = L(); const n = newLayer(l.name + ' Kopie', cv.get(l.id).width, cv.get(l.id).height); Object.assign(n, { opacity: l.opacity, blend: l.blend, x: l.x, y: l.y }); ctxOf(n).drawImage(cv.get(l.id), 0, 0); addLayer(n); api.commit('Ebene duplizieren'); refresh(); }
function mergeDown() { const i = doc.layers.indexOf(L()); if (i < 1) return toast('Keine Ebene darunter'); const top = doc.layers[i], low = doc.layers[i - 1]; const c = mk(doc.w, doc.h), g = c.getContext('2d'); g.drawImage(cv.get(low.id), low.x || 0, low.y || 0); g.globalAlpha = top.opacity; g.globalCompositeOperation = top.blend; g.drawImage(cv.get(top.id), top.x || 0, top.y || 0); cv.set(low.id, c); low.x = low.y = 0; touch(low); doc.layers.splice(i, 1); doc.active = low.id; api.commit('Zusammenfügen'); refresh(); }
// ---------- Malen und Werkzeuge ----------
let drag = null, spaceHand = false, prevTool = 'brush', cloneSrc = null;
function guardLayer() { const l = L(); if (l.locked) { toast('Ebene ist gesperrt'); return null; } if (!l.visible) { toast('Ebene ist ausgeblendet'); return null; } return l; }
function down(e) {
  ov.setPointerCapture(e.pointerId); const p = docPt(e);
  if (tool === 'hand' || e.button === 1 || spaceHand) { drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y }; return; }
  if (tool === 'zoom') { const f = e.altKey ? 1 / 1.5 : 1.5; const nz = zoom * f; pan.x = (pan.x - (p.x - doc.w / 2) * (nz - zoom)); pan.y = (pan.y - (p.y - doc.h / 2) * (nz - zoom)); return setZoom(nz); }
  if (tool === 'eyedrop') { const c = mk(doc.w, doc.h); composite(c, false); const d = c.getContext('2d').getImageData(Math.floor(p.x), Math.floor(p.y), 1, 1).data; const hex = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''); if (e.altKey) { bg = hex; $('#bgc').value = hex; } else { fg = hex; $('#fg').value = hex; } toast(`Farbe ${hex}`); return; }
  if (xform) { drag = { mode: 'xform', p, b0: { ...xform.b }, rot0: xform.rot, hit: xformHit(p) }; return; }
  if (['brush', 'eraser', 'clone'].includes(tool)) { const l = guardLayer(); if (!l) return; if (tool === 'clone' && e.altKey) { cloneSrc = { x: p.x, y: p.y }; toast('Quelle gesetzt'); return; } if (tool === 'clone' && !cloneSrc) return toast('Zuerst mit Alt+Klick eine Quelle setzen'); drag = { mode: 'paint', l, last: p, off: cloneSrc ? { x: cloneSrc.x - p.x, y: cloneSrc.y - p.y } : null, snap: tool === 'clone' ? (() => { const c = mk(doc.w, doc.h); composite(c, false); return c; })() : null, stroke: mk(doc.w, doc.h) }; stamp(drag, p); return; }
  if (tool === 'fill') { const l = guardLayer(); if (!l) return; floodFill(l, p, fg); return; }
  if (tool === 'wand') { magicWand(p, e); return; }
  if (tool === 'text') { textTool(p); return; }
  if (['marquee', 'ellmarq', 'crop', 'shape'].includes(tool)) { drag = { mode: tool, p, q: p, add: e.shiftKey, sub: e.altKey }; return; }
  if (tool === 'lasso') { drag = { mode: 'lasso', pts: [p], add: e.shiftKey, sub: e.altKey }; return; }
  if (tool === 'move') { const l = guardLayer(); if (!l) return; drag = { mode: 'move', l, p, x0: l.x || 0, y0: l.y || 0, moved: false }; }
}
function stamp(d, p) {
  const g = d.stroke.getContext('2d'); const r = brush.size / 2; const step = Math.max(1, r * .2);
  const from = d.last, dist = Math.hypot(p.x - from.x, p.y - from.y), n = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= n; i++) { const x = from.x + (p.x - from.x) * i / n, y = from.y + (p.y - from.y) * i / n; const grd = g.createRadialGradient(x, y, r * brush.hard, x, y, r); grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = brush.hard >= .99 ? '#000' : grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  d.last = p; previewStroke(d);
}
function previewStroke(d) {
  const l = d.l, c = cv.get(l.id); if (!d.base) { d.base = mk(c.width, c.height); d.base.getContext('2d').drawImage(c, 0, 0); }
  const g = c.getContext('2d'); g.save(); g.globalCompositeOperation = 'copy'; g.drawImage(d.base, 0, 0); g.restore();
  const m = mk(doc.w, doc.h), mg = m.getContext('2d'); mg.drawImage(d.stroke, 0, 0); if (sel) { mg.globalCompositeOperation = 'destination-in'; mg.drawImage(sel.mask, 0, 0); }
  const paint = mk(doc.w, doc.h), pg = paint.getContext('2d');
  if (tool === 'clone') { pg.drawImage(d.snap, d.off.x, d.off.y); pg.globalCompositeOperation = 'destination-in'; pg.drawImage(m, 0, 0); }
  else { pg.drawImage(m, 0, 0); pg.globalCompositeOperation = 'source-in'; pg.fillStyle = fg; pg.fillRect(0, 0, doc.w, doc.h); }
  g.save(); g.globalAlpha = brush.opacity; g.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over'; g.drawImage(paint, -(l.x || 0), -(l.y || 0)); g.restore(); composite();
}
addEventListener('pointermove', e => {
  if (!drag || !doc) return; const p = docPt(e);
  if (drag.mode === 'pan') { pan.x = drag.px + e.clientX - drag.sx; pan.y = drag.py + e.clientY - drag.sy; composite(); }
  else if (drag.mode === 'paint') stamp(drag, p);
  else if (drag.mode === 'move') { drag.l.x = Math.round(drag.x0 + p.x - drag.p.x); drag.l.y = Math.round(drag.y0 + p.y - drag.p.y); drag.moved = true; composite(); }
  else if (['marquee', 'ellmarq', 'crop', 'shape'].includes(drag.mode)) { drag.q = p; if (drag.mode === 'crop' && $('#ratio')?.value) { const k = +$('#ratio').value; const w = p.x - drag.p.x; drag.q = { x: p.x, y: drag.p.y + Math.sign(p.y - drag.p.y || 1) * Math.abs(w) / k }; } if (e.shiftKey && drag.mode !== 'crop') { const s = Math.max(Math.abs(p.x - drag.p.x), Math.abs(p.y - drag.p.y)); drag.q = { x: drag.p.x + Math.sign(p.x - drag.p.x) * s, y: drag.p.y + Math.sign(p.y - drag.p.y) * s }; } const R = rect(drag.p, drag.q); temp = g => { g.lineWidth = 1 / zoom; if (drag?.mode === 'crop' || !drag) { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.rect(0, 0, doc.w, doc.h); g.rect(R.x, R.y + R.h, R.w, -R.h); g.fill('evenodd'); g.strokeStyle = '#fff'; g.strokeRect(R.x, R.y, R.w, R.h); for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(R.x + R.w * i / 3, R.y); g.lineTo(R.x + R.w * i / 3, R.y + R.h); g.moveTo(R.x, R.y + R.h * i / 3); g.lineTo(R.x + R.w, R.y + R.h * i / 3); g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(); } } else { g.setLineDash([4 / zoom, 4 / zoom]); g.strokeStyle = '#1677ff'; if (drag.mode === 'ellmarq' || $('#shp')?.value === 'ell') { g.beginPath(); g.ellipse(R.x + R.w / 2, R.y + R.h / 2, R.w / 2, R.h / 2, 0, 0, 7); g.stroke(); } else g.strokeRect(R.x, R.y, R.w, R.h); g.setLineDash([]); } }; drawOverlay(); }
  else if (drag.mode === 'lasso') { drag.pts.push(p); temp = g => { g.strokeStyle = '#1677ff'; g.lineWidth = 1 / zoom; g.beginPath(); drag?.pts.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke(); }; drawOverlay(); }
  else if (drag.mode === 'xform') { const b = xform.b, d0 = drag.b0, c = { x: d0.x + d0.w / 2, y: d0.y + d0.h / 2 };
    if (drag.hit === 'rot') xform.rot = drag.rot0 + Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(drag.p.y - c.y, drag.p.x - c.x);
    else if (drag.hit) { const sx = drag.hit.includes('e') ? 1 : -1, sy = drag.hit.includes('s') ? 1 : -1; let w = Math.max(4, d0.w + sx * (p.x - drag.p.x) * 2), h = Math.max(4, d0.h + sy * (p.y - drag.p.y) * 2); if (!e.shiftKey) h = w * d0.h / d0.w; b.w = w; b.h = h; b.x = c.x - w / 2; b.y = c.y - h / 2; }
    else { b.x = d0.x + p.x - drag.p.x; b.y = d0.y + p.y - drag.p.y; } drawXformPreview(); }
});
addEventListener('pointerup', () => {
  if (!drag || !doc) return; const d = drag; drag = null;
  if (d.mode === 'paint') { touch(d.l); api.commit({ brush: 'Pinsel', eraser: 'Radiergummi', clone: 'Kopierstempel' }[tool]); panel(); }
  if (d.mode === 'move' && d.moved) { touch(d.l); api.commit('Verschieben'); }
  if (d.mode === 'marquee' || d.mode === 'ellmarq') { const R = rect(d.p, d.q); temp = null; if (R.w < 2 || R.h < 2) { if (!d.add && !d.sub) deselect(); return; } const m = mk(doc.w, doc.h), g = m.getContext('2d'); g.fillStyle = '#000'; if (d.mode === 'ellmarq') { g.beginPath(); g.ellipse(R.x + R.w / 2, R.y + R.h / 2, R.w / 2, R.h / 2, 0, 0, 7); g.fill(); } else g.fillRect(R.x, R.y, R.w, R.h); combineSel(m, d); }
  if (d.mode === 'lasso') { temp = null; if (d.pts.length < 3) return; const m = mk(doc.w, doc.h), g = m.getContext('2d'); g.beginPath(); d.pts.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); g.fill(); combineSel(m, d); }
  if (d.mode === 'crop') { cropRect = rect(d.p, d.q); toast('Enter schneidet zu, Esc bricht ab'); }
  if (d.mode === 'shape') { temp = null; const l = guardLayer(); if (!l) return; const R = rect(d.p, d.q); const g = ctxOf(l); g.save(); g.translate(-(l.x || 0), -(l.y || 0)); clipSel(g); g.fillStyle = g.strokeStyle = fg; g.lineWidth = Math.max(2, brush.size / 4); const s = $('#shp').value, f = $('#shpfill').checked; g.beginPath(); if (s === 'ell') g.ellipse(R.x + R.w / 2, R.y + R.h / 2, R.w / 2, R.h / 2, 0, 0, 7); else if (s === 'round') g.roundRect(R.x, R.y, R.w, R.h, Math.min(R.w, R.h) * .18); else if (s === 'line') { g.moveTo(d.p.x, d.p.y); g.lineTo(d.q.x, d.q.y); } else g.rect(R.x, R.y, R.w, R.h); s === 'line' || !f ? g.stroke() : g.fill(); g.restore(); touch(l); api.commit('Form'); refresh(); }
});
let cropRect = null;
const rect = (a, b) => ({ x: Math.round(Math.min(a.x, b.x)), y: Math.round(Math.min(a.y, b.y)), w: Math.round(Math.abs(b.x - a.x)), h: Math.round(Math.abs(b.y - a.y)) });
function clipSel(g) { if (!sel) return; const p = new Path2D(); g.save(); g.restore(); /* Pixelmaske: per destination-in nachträglich */ void p; }
function combineSel(m, d) { if (sel && (d.add || d.sub)) { const g = sel.mask.getContext('2d'); g.globalCompositeOperation = d.sub ? 'destination-out' : 'source-over'; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-over'; sel.outline = null; } else sel = { mask: m }; api.commit('Auswahl'); drawOverlay(); }
function selectAll() { const m = mk(doc.w, doc.h); const g = m.getContext('2d'); g.fillRect(0, 0, doc.w, doc.h); sel = { mask: m }; api.commit('Alles auswählen'); drawOverlay(); }
function deselect() { if (!sel) return; sel = null; api.commit('Auswahl aufheben'); drawOverlay(); }
function invertSel() { const m = mk(doc.w, doc.h), g = m.getContext('2d'); g.fillRect(0, 0, doc.w, doc.h); if (sel) { g.globalCompositeOperation = 'destination-out'; g.drawImage(sel.mask, 0, 0); } sel = { mask: m }; api.commit('Auswahl umkehren'); drawOverlay(); }
function maskedOp(l, fn) { const c = cv.get(l.id), tmp = mk(c.width, c.height), tg = tmp.getContext('2d'); tg.drawImage(c, 0, 0); fn(tg, tmp); if (sel) { const keep = mk(c.width, c.height), kg = keep.getContext('2d'); kg.drawImage(c, 0, 0); kg.globalCompositeOperation = 'destination-out'; kg.drawImage(sel.mask, -(l.x || 0), -(l.y || 0)); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(sel.mask, -(l.x || 0), -(l.y || 0)); tg.globalCompositeOperation = 'source-over'; tg.drawImage(keep, 0, 0); } const g = c.getContext('2d'); g.save(); g.globalCompositeOperation = 'copy'; g.drawImage(tmp, 0, 0); g.restore(); touch(l); }
function fillSel(color) { const l = guardLayer(); if (!l) return; if (!sel) return toast('Keine Auswahl'); const g = ctxOf(l); const t = mk(doc.w, doc.h), tg = t.getContext('2d'); tg.drawImage(sel.mask, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = color; tg.fillRect(0, 0, doc.w, doc.h); g.drawImage(t, -(l.x || 0), -(l.y || 0)); touch(l); api.commit('Füllen'); refresh(); }
function clearSel() { const l = guardLayer(); if (!l || !sel) return; const g = ctxOf(l); g.save(); g.globalCompositeOperation = 'destination-out'; g.drawImage(sel.mask, -(l.x || 0), -(l.y || 0)); g.restore(); touch(l); api.commit('Löschen'); refresh(); }
function selToLayer() { const l = L(); if (!sel) return toast('Keine Auswahl'); const n = newLayer(l.name + ' (Auswahl)'); const g = ctxOf(n); g.drawImage(cv.get(l.id), l.x || 0, l.y || 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(sel.mask, 0, 0); addLayer(n); api.commit('Ebene durch Kopie'); refresh(); }
function floodFill(l, p, color, toMask) {
  const c = cv.get(l.id), w = c.width, h = c.height; const sx = Math.floor(p.x - (l.x || 0)), sy = Math.floor(p.y - (l.y || 0)); if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
  const src = toMask ? (() => { const t = mk(doc.w, doc.h); composite(t, false); return t.getContext('2d').getImageData(0, 0, w, h); })() : c.getContext('2d').getImageData(0, 0, w, h);
  const d = src.data, i0 = (sy * w + sx) * 4, t0 = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]], tol = doc.tol ?? 32; const hit = new Uint8Array(w * h);
  const same = i => Math.abs(d[i] - t0[0]) <= tol && Math.abs(d[i + 1] - t0[1]) <= tol && Math.abs(d[i + 2] - t0[2]) <= tol && Math.abs(d[i + 3] - t0[3]) <= tol;
  if (doc.contig === false) { for (let k = 0; k < w * h; k++) if (same(k * 4)) hit[k] = 1; } else { const st = [sx + sy * w]; while (st.length) { const k = st.pop(); if (hit[k]) continue; const x = k % w, y = (k / w) | 0; if (!same(k * 4)) continue; hit[k] = 1; if (x > 0) st.push(k - 1); if (x < w - 1) st.push(k + 1); if (y > 0) st.push(k - w); if (y < h - 1) st.push(k + w); } }
  const m = mk(w, h), mg = m.getContext('2d'), md = mg.createImageData(w, h); for (let k = 0; k < w * h; k++) if (hit[k]) md.data[k * 4 + 3] = 255; mg.putImageData(md, 0, 0);
  if (toMask) return m;
  if (sel) { mg.globalCompositeOperation = 'destination-in'; mg.drawImage(sel.mask, -(l.x || 0), -(l.y || 0)); }
  mg.globalCompositeOperation = 'source-in'; mg.fillStyle = color; mg.fillRect(0, 0, w, h); c.getContext('2d').drawImage(m, 0, 0); touch(l); api.commit('Füllen'); refresh();
}
function magicWand(p, e) { const m = floodFill({ ...L(), x: 0, y: 0, id: L().id }, p, null, true); if (!m) return; combineSel(m, { add: e.shiftKey, sub: e.altKey }); }
async function textTool(p) { const l0 = guardLayer(); if (!l0) return; const t = await (await import('../../shared/core.js')).ask('Text', 'Inhalt', ''); if (!t) return; const n = newLayer(t.slice(0, 24)); const g = ctxOf(n); g.fillStyle = fg; g.font = `700 ${doc.tsize || 64}px ${$('#tfont')?.value || 'system-ui, sans-serif'}`; g.textBaseline = 'top'; t.split('\n').forEach((line, i) => g.fillText(line, p.x, p.y + i * (doc.tsize || 64) * 1.2)); addLayer(n); api.commit('Text'); refresh(); }
// ---------- Frei transformieren ----------
function contentBox(l) { const c = cv.get(l.id); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1; for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } return x1 < 0 ? null : { x: x0 + (l.x || 0), y: y0 + (l.y || 0), w: x1 - x0 + 2, h: y1 - y0 + 2 }; }
function startXform() { const l = guardLayer(); if (!l) return; const b = contentBox(l); if (!b) return toast('Ebene ist leer'); const src = mk(b.w, b.h); src.getContext('2d').drawImage(cv.get(l.id), -(b.x - (l.x || 0)), -(b.y - (l.y || 0))); const base = mk(cv.get(l.id).width, cv.get(l.id).height); base.getContext('2d').drawImage(cv.get(l.id), 0, 0); const bg2 = base.getContext('2d'); bg2.clearRect(b.x - (l.x || 0), b.y - (l.y || 0), b.w, b.h); xform = { l, b: { ...b }, rot: 0, src, base }; setTool('move'); drawXformPreview(); }
function drawXformPreview() { const { l, b, rot, src, base } = xform; const c = mk(doc.w, doc.h), g = c.getContext('2d'); g.drawImage(base, l.x || 0, l.y || 0); g.translate(b.x + b.w / 2, b.y + b.h / 2); g.rotate(rot); g.drawImage(src, -b.w / 2, -b.h / 2, b.w, b.h); cv.set(l.id, c); l.x = l.y = 0; composite(); }
function xformHit(p) { const b = xform.b, c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }; const cos = Math.cos(-xform.rot), sin = Math.sin(-xform.rot); const lx = (p.x - c.x) * cos - (p.y - c.y) * sin, ly = (p.x - c.x) * sin + (p.y - c.y) * cos; const t = 10 / zoom; if (Math.hypot(lx, ly + b.h / 2 + 22 / zoom) < t) return 'rot'; for (const [n, sx, sy] of [['nw', -1, -1], ['ne', 1, -1], ['se', 1, 1], ['sw', -1, 1]]) if (Math.abs(lx - sx * b.w / 2) < t && Math.abs(ly - sy * b.h / 2) < t) return n; return null; }
function commitXform() { if (!xform) return; touch(xform.l); xform = null; api.commit('Frei transformieren'); options(); refresh(); }
function cancelXform() { if (!xform) return; const { l, base, src, b } = xform; const c = mk(base.width, base.height); c.getContext('2d').drawImage(base, 0, 0); xform = null; api.undo(); void l; void src; void b; void c; options(); }
// ---------- Anpassungen (Pixel) ----------
function pix(l, f) { maskedOp(l, (g, c) => { const im = g.getImageData(0, 0, c.width, c.height), d = im.data; for (let i = 0; i < d.length; i += 4) f(d, i); g.putImageData(im, 0, 0); }); }
function conv(l, k, div = 1) { maskedOp(l, (g, c) => { const w = c.width, h = c.height, src = g.getImageData(0, 0, w, h), s = src.data, out = g.createImageData(w, h), o = out.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, gg = 0, b = 0; for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) { const xx = Math.min(w - 1, Math.max(0, x + kx)), yy = Math.min(h - 1, Math.max(0, y + ky)), i = (yy * w + xx) * 4, kv = k[(ky + 1) * 3 + kx + 1]; r += s[i] * kv; gg += s[i + 1] * kv; b += s[i + 2] * kv; } const i = (y * w + x) * 4; o[i] = r / div; o[i + 1] = gg / div; o[i + 2] = b / div; o[i + 3] = s[i + 3]; } g.putImageData(out, 0, 0); }); }
const clamp8 = v => v < 0 ? 0 : v > 255 ? 255 : v;
function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; }
function hsl2rgb(h, s, l) { if (!s) return [l * 255, l * 255, l * 255]; const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]; }
async function adjust(name) {
  const l = guardLayer(); if (!l) return;
  const S = (id, lab, min, max, v) => `<div class="field"><label>${lab}</label><input type="range" id="${id}" min="${min}" max="${max}" value="${v}"></div>`;
  const params = { 'Helligkeit/Kontrast': S('a', 'Helligkeit', -100, 100, 0) + S('b', 'Kontrast', -100, 100, 0), 'Belichtung': S('a', 'Belichtung (EV × 50)', -100, 100, 0), 'Sättigung/Dynamik': S('a', 'Sättigung', -100, 100, 0) + S('b', 'Dynamik', -100, 100, 0), 'Farbton': S('a', 'Farbton', -180, 180, 0), 'Temperatur': S('a', 'Temperatur', -100, 100, 0) + S('b', 'Tönung', -100, 100, 0), 'Tonwerte': S('a', 'Schwarzpunkt', 0, 254, 0) + S('b', 'Gamma × 100', 10, 300, 100) + S('c', 'Weißpunkt', 1, 255, 255), 'Weichzeichnen': S('a', 'Radius', 1, 40, 4), 'Rauschen': S('a', 'Stärke', 1, 100, 12) }[name];
  const before = mk(cv.get(l.id).width, cv.get(l.id).height); before.getContext('2d').drawImage(cv.get(l.id), 0, 0);
  const apply = (a = 0, b = 0, c = 0) => { const g = ctxOf(l); g.save(); g.globalCompositeOperation = 'copy'; g.drawImage(before, 0, 0); g.restore();
    switch (name) {
      case 'Helligkeit/Kontrast': { const k = (259 * (b * 1.27 + 255)) / (255 * (259 - b * 1.27)); pix(l, (d, i) => { for (let j = 0; j < 3; j++) d[i + j] = clamp8(k * (d[i + j] + a * 1.27 - 128) + 128); }); break; }
      case 'Belichtung': { const f = 2 ** (a / 50); pix(l, (d, i) => { for (let j = 0; j < 3; j++) d[i + j] = clamp8(d[i + j] * f); }); break; }
      case 'Sättigung/Dynamik': pix(l, (d, i) => { const [h, s, ll] = rgb2hsl(d[i], d[i + 1], d[i + 2]); let ns = s * (1 + a / 100); ns += (1 - ns) * (b / 100) * (1 - s) * (b > 0 ? 1 : -1) * (b > 0 ? 1 : -1) * Math.sign(b) * Math.sign(b); const [r, g, bb] = hsl2rgb(h, Math.max(0, Math.min(1, ns)), ll); d[i] = r; d[i + 1] = g; d[i + 2] = bb; }); break;
      case 'Farbton': pix(l, (d, i) => { const [h, s, ll] = rgb2hsl(d[i], d[i + 1], d[i + 2]); const [r, g, bb] = hsl2rgb((h + a / 360 + 1) % 1, s, ll); d[i] = r; d[i + 1] = g; d[i + 2] = bb; }); break;
      case 'Temperatur': pix(l, (d, i) => { d[i] = clamp8(d[i] + a * .6); d[i + 2] = clamp8(d[i + 2] - a * .6); d[i + 1] = clamp8(d[i + 1] + b * .5); }); break;
      case 'Tonwerte': { const lut = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) lut[v] = 255 * Math.pow(Math.max(0, Math.min(1, (v - a) / Math.max(1, c - a))), 100 / b); pix(l, (d, i) => { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }); break; }
      case 'Weichzeichnen': maskedOp(l, (g, cc) => { const t = mk(cc.width, cc.height), tg = t.getContext('2d'); if (HAS_FILTER) tg.filter = `blur(${a}px)`; tg.drawImage(cc, 0, 0); if (!HAS_FILTER) applyFilter(tg, `blur(${a}px)`); g.globalCompositeOperation = 'copy'; g.drawImage(t, 0, 0); }); break;
      case 'Schärfen': conv(l, [0, -1, 0, -1, 5, -1, 0, -1, 0]); break;
      case 'Schwarzweiß': pix(l, (d, i) => { const v = .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]; d[i] = d[i + 1] = d[i + 2] = v; }); break;
      case 'Sepia': pix(l, (d, i) => { const r = d[i], g = d[i + 1], bb = d[i + 2]; d[i] = clamp8(r * .393 + g * .769 + bb * .189); d[i + 1] = clamp8(r * .349 + g * .686 + bb * .168); d[i + 2] = clamp8(r * .272 + g * .534 + bb * .131); }); break;
      case 'Umkehren': pix(l, (d, i) => { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }); break;
      case 'Rauschen': pix(l, (d, i) => { const n = (Math.random() - .5) * a * 2.55; d[i] = clamp8(d[i] + n); d[i + 1] = clamp8(d[i + 1] + n); d[i + 2] = clamp8(d[i + 2] + n); }); break;
    } composite(); };
  if (!params) { apply(); api.commit(name); return refresh(); }
  const body = document.createElement('div'); body.innerHTML = params + '<label class="mute" style="display:block;margin-top:8px"><input type="checkbox" id="pv" checked> Vorschau</label>';
  const read = () => ['a', 'b', 'c'].map(k => +($('#' + k, body)?.value ?? 0));
  let t; body.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { if ($('#pv', body).checked) apply(...read()); }, 40); });
  const ok = await dialog({ title: name, body, actions: [{ label: 'Abbrechen', value: false }, { label: 'Anwenden', pri: true, value: () => (apply(...read()), true) }] });
  if (ok) { api.commit(name); refresh(); } else { const g = ctxOf(l); g.save(); g.globalCompositeOperation = 'copy'; g.drawImage(before, 0, 0); g.restore(); touch(l); composite(); }
}
async function imageOp(op) {
  const all = fn => { doc.layers.forEach(l => { const c = cv.get(l.id); const n = fn(c, l); cv.set(l.id, n); touch(l); }); };
  if (op === 'r90' || op === 'r-90') { const cw = op === 'r90'; all((c, l) => { const n = mk(c.height, c.width), g = n.getContext('2d'); g.translate(cw ? c.height : 0, cw ? 0 : c.width); g.rotate(cw ? Math.PI / 2 : -Math.PI / 2); g.drawImage(c, 0, 0); l.x = l.y = 0; return n; }); [doc.w, doc.h] = [doc.h, doc.w]; }
  else if (op === 'fh' || op === 'fv') all(c => { const n = mk(c.width, c.height), g = n.getContext('2d'); if (op === 'fh') { g.translate(c.width, 0); g.scale(-1, 1); } else { g.translate(0, c.height); g.scale(1, -1); } g.drawImage(c, 0, 0); return n; });
  else if (op === 'flat') { const c = mk(doc.w, doc.h), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, doc.w, doc.h); composite(c, false); const tmp = mk(doc.w, doc.h); composite(tmp, false); g.drawImage(tmp, 0, 0); const l = { id: uid(), name: 'Hintergrund', visible: true, opacity: 1, blend: 'source-over', locked: false, x: 0, y: 0 }; cv.set(l.id, c); touch(l); doc.layers = [l]; doc.active = l.id; }
  else if (op === 'trim') { const c = mk(doc.w, doc.h); composite(c, false); const tmpL = { id: 'tmp', x: 0, y: 0 }; cv.set('tmp', c); const b = contentBox(tmpL); cv.delete('tmp'); if (!b) return; return crop(b); }
  else if (op === 'size' || op === 'canvas') {
    const v = await dialog({ title: op === 'size' ? 'Bildgröße' : 'Arbeitsflächengröße', body: `<div class="field"><label>Breite px</label><input type="number" id="w" value="${doc.w}"></div><div class="field"><label>Höhe px</label><input type="number" id="h" value="${doc.h}"></div>${op === 'size' ? '<div class="field"><label>Proportional</label><input type="checkbox" id="k" checked></div>' : '<div class="field"><label>Anker</label><select id="an"><option value="c">Mitte</option><option value="tl">Oben links</option></select></div>'}`, actions: [{ label: 'Abbrechen', value: null }, { label: 'OK', pri: true, value: d => ({ w: +$('#w', d).value, h: +$('#h', d).value, k: $('#k', d)?.checked, an: $('#an', d)?.value }) }] });
    if (!v || v.w < 1 || v.h < 1) return; if (op === 'size') { const w = v.w, h = v.k ? Math.round(v.w * doc.h / doc.w) : v.h; const sx = w / doc.w, sy = h / doc.h; all((c, l) => { const n = mk(Math.max(1, Math.round(c.width * sx)), Math.max(1, Math.round(c.height * sy))), g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); l.x = Math.round((l.x || 0) * sx); l.y = Math.round((l.y || 0) * sy); return n; }); doc.w = w; doc.h = h; }
    else { const dx = v.an === 'c' ? Math.round((v.w - doc.w) / 2) : 0, dy = v.an === 'c' ? Math.round((v.h - doc.h) / 2) : 0; all((c, l) => { const n = mk(v.w, v.h); n.getContext('2d').drawImage(c, (l.x || 0) + dx, (l.y || 0) + dy); l.x = l.y = 0; return n; }); doc.w = v.w; doc.h = v.h; } }
  sel = null; api.commit({ r90: 'Drehen', 'r-90': 'Drehen', fh: 'Spiegeln', fv: 'Spiegeln', flat: 'Reduzieren', size: 'Bildgröße', canvas: 'Arbeitsfläche' }[op]); fit(); refresh();
}
function crop(R) { if (R.w < 2 || R.h < 2) return; doc.layers.forEach(l => { const c = cv.get(l.id), n = mk(R.w, R.h); n.getContext('2d').drawImage(c, (l.x || 0) - R.x, (l.y || 0) - R.y); cv.set(l.id, n); l.x = l.y = 0; touch(l); }); doc.w = R.w; doc.h = R.h; sel = null; cropRect = null; temp = null; api.commit('Zuschneiden'); fit(); refresh(); }
function key(e) {
  if (!document.body.dataset.doc || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('.os-dlg')) return; const k = e.key;
  if (e.code === 'Space' && !spaceHand) { e.preventDefault(); spaceHand = true; prevTool = tool; setTool('hand'); return; }
  if (k === 'Enter') { if (cropRect) { e.preventDefault(); return crop(cropRect); } if (xform) { e.preventDefault(); return commitXform(); } }
  if (k === 'Escape') { if (cropRect) { cropRect = null; temp = null; return drawOverlay(); } if (xform) return cancelXform(); return deselect(); }
  if (mod(e)) {
    const kk = k.toLowerCase();
    if (kk === 'a') { e.preventDefault(); return selectAll(); } if (kk === 'd') { e.preventDefault(); return deselect(); } if (kk === 'j') { e.preventDefault(); return sel ? selToLayer() : dupLayer(); } if (kk === 'e') { e.preventDefault(); return mergeDown(); } if (kk === 't') { e.preventDefault(); return startXform(); }
    if (kk === 'i' && e.shiftKey) { e.preventDefault(); return invertSel(); } if (kk === 'n' && e.shiftKey) { e.preventDefault(); addLayer(newLayer(`Ebene ${doc.layers.length + 1}`)); api.commit('Neue Ebene'); return refresh(); }
    if (kk === '1') { e.preventDefault(); return setZoom(1); } if (kk === '0') { e.preventDefault(); return fit(); } if (kk === '+' || kk === '=') { e.preventDefault(); return setZoom(zoom * 1.25); } if (kk === '-') { e.preventDefault(); return setZoom(zoom / 1.25); }
    if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); return sel ? fillSel(bg) : null; }
    if (kk === 'z' && e.altKey) { e.preventDefault(); return api.undo(); }
    return;
  }
  if (e.altKey && (k === 'Backspace' || k === 'Delete')) { e.preventDefault(); return fillSel(fg); }
  if (e.shiftKey && k === 'F7') { e.preventDefault(); return invertSel(); }
  if (e.shiftKey && k === 'F5') { e.preventDefault(); return fillSel(fg); }
  if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); return clearSel(); }
  if (k === '[' || k === ']') { brush.size = Math.max(1, Math.min(400, Math.round(brush.size * (k === ']' ? 1.2 : 1 / 1.2)))); options(); return; }
  if (k === '{' || k === '}') { brush.hard = Math.max(0, Math.min(1, brush.hard + (k === '}' ? .1 : -.1))); options(); return; }
  if (k.toLowerCase() === 'x') { [fg, bg] = [bg, fg]; $('#fg').value = fg; $('#bgc').value = bg; return; } if (k.toLowerCase() === 'd') { fg = '#000000'; bg = '#ffffff'; $('#fg').value = fg; $('#bgc').value = bg; return; }
  if (/^[0-9]$/.test(k) && ['brush', 'eraser', 'clone'].includes(tool)) { brush.opacity = k === '0' ? 1 : +k / 10; options(); return; }
  if (k.startsWith('Arrow') && tool === 'move') { e.preventDefault(); const l = guardLayer(); if (!l) return; const d = e.shiftKey ? 10 : 1; l.x = (l.x || 0) + (k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0); l.y = (l.y || 0) + (k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0); touch(l); api.commit('Verschieben'); return composite(); }
  const t = TOOLS.find(x => x[2].toLowerCase() === k.toLowerCase()); if (t) { if (t[2] === 'M' && tool === 'marquee' && e.shiftKey) return setTool('ellmarq'); setTool(t[0]); }
}
async function paste(e) { if (!document.body.dataset.doc) return; const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (!f) return; e.preventDefault(); const im = await loadImg(await readURL(f)); const n = newLayer('Eingefügt'); ctxOf(n).drawImage(im, Math.round((doc.w - im.width) / 2), Math.round((doc.h - im.height) / 2)); addLayer(n); api.commit('Einfügen'); refresh(); }
const loadImg = src => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = src; });
async function flatCanvas(withBg) { const c = mk(doc.w, doc.h), g = c.getContext('2d'); if (withBg) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, doc.w, doc.h); } composite(c, false); if (withBg) { const t = mk(doc.w, doc.h); composite(t, false); g.drawImage(t, 0, 0); } return c; }
async function exportImg(type) {
  const v = await dialog({ title: `Exportieren als ${type.split('/')[1].toUpperCase()}`, body: `<div class="field"><label>Breite px</label><input type="number" id="w" value="${doc.w}"></div>${type !== 'image/png' ? '<div class="field"><label>Qualität</label><input type="range" id="q" min="10" max="100" value="88"></div>' : ''}<p class="mute">Höhe proportional: ${doc.h} px bei Originalbreite. ${type === 'image/jpeg' ? 'JPEG hat keine Transparenz; transparente Flächen werden weiß.' : ''}</p>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'Exportieren', pri: true, value: d => ({ w: +$('#w', d).value, q: +($('#q', d)?.value || 92) / 100 }) }] });
  if (!v) return null; const src = await flatCanvas(type === 'image/jpeg'); const w = Math.max(1, v.w), h = Math.round(w * doc.h / doc.w); const c = mk(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  const b = await new Promise(r => c.toBlob(r, type, v.q)); if (b && b.type !== type) { toast('Dieses System kann kein ' + type.split('/')[1].toUpperCase() + ' schreiben. PNG und JPEG gehen immer.'); return null; } // WebKit liefert sonst still ein PNG
  return b;
}
// ---------- Datenmodell ↔ Speicher ----------
function serialize() { return { w: doc.w, h: doc.h, active: doc.active, tol: doc.tol, contig: doc.contig, tsize: doc.tsize, layers: doc.layers.map(l => { if (!urlCache.has(l.id) || dirty.has(l.id)) { urlCache.set(l.id, cv.get(l.id).toDataURL('image/png')); dirty.delete(l.id); } return { ...l, src: urlCache.get(l.id), cw: cv.get(l.id).width, ch: cv.get(l.id).height }; }) }; }
async function deserialize(d) { const canv = await Promise.all(d.layers.map(async l => { const c = mk(l.cw || d.w, l.ch || d.h); if (l.src) c.getContext('2d').drawImage(await loadImg(l.src), 0, 0); return c; })); d.layers.forEach((l, i) => { cv.set(l.id, canv[i]); urlCache.set(l.id, l.src); dirty.delete(l.id); }); doc = { w: d.w, h: d.h, active: d.active, tol: d.tol, contig: d.contig, tsize: d.tsize, layers: d.layers.map(({ src, cw, ch, ...l }) => l) }; }
function sampleImage(w, h) { const c = mk(w, h), g = c.getContext('2d'); const sky = g.createLinearGradient(0, 0, 0, h * .62); sky.addColorStop(0, '#f6b27a'); sky.addColorStop(.55, '#f7d9b1'); sky.addColorStop(1, '#a9cfe3'); g.fillStyle = sky; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe9b8'; g.beginPath(); g.arc(w * .68, h * .45, h * .09, 0, 7); g.fill(); const mt = (y, c1, amp, seed) => { g.fillStyle = c1; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / w * 7 + seed) * amp + Math.sin(x / w * 19 + seed * 2) * amp * .35); g.lineTo(w, h); g.fill(); }; mt(h * .55, '#7d93a8', h * .06, 1); mt(h * .63, '#4f6b7d', h * .05, 3); const sea = g.createLinearGradient(0, h * .7, 0, h); sea.addColorStop(0, '#5f9fbf'); sea.addColorStop(1, '#2a5873'); g.fillStyle = sea; g.fillRect(0, h * .72, w, h * .28); g.fillStyle = 'rgba(255,233,184,.5)'; for (let i = 0; i < 26; i++) g.fillRect(w * .68 - 60 + Math.random() * 120, h * .74 + i * h * .009, 30 + Math.random() * 60, 2); return c; }
const SAMPLE = async () => { const w = 1600, h = 1000; const bgL = { id: uid(), name: 'Foto', visible: true, opacity: 1, blend: 'source-over', locked: false, x: 0, y: 0 }; const t = { id: uid(), name: 'Titel', visible: true, opacity: 1, blend: 'source-over', locked: false, x: 0, y: 0 }; const tc = mk(w, h), tg = tc.getContext('2d'); tg.fillStyle = '#ffffff'; tg.font = '800 110px system-ui, sans-serif'; tg.textAlign = 'left'; tg.shadowColor = 'rgba(0,0,0,.25)'; tg.shadowBlur = 18; tg.fillText('Abendlicht', 90, 210); tg.font = '500 42px system-ui, sans-serif'; tg.fillText('Ostsee, Dezember 2026', 96, 278); return { w, h, active: t.id, layers: [{ ...bgL, src: sampleImage(w, h).toDataURL('image/png') }, { ...t, src: tc.toDataURL('image/png') }] }; };
// ---------- Menüband ----------
function fxApply(label, fn) { const l = guardLayer(); if (!l) return; maskedOp(l, (g, c) => { const im = g.getImageData(0, 0, c.width, c.height); fn(im.data, c.width, c.height); g.putImageData(im, 0, 0); }); api.commit(label); refresh(); }
const hexRGB = h => FX.hex2rgb(h);
async function numAsk(title, label, def) { const v = await ask(title, label, String(def)); const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : null; }
const F = {
  emboss: async () => { const a = await numAsk('Prägen', 'Winkel in Grad (0–360)', 135); if (a != null) fxApply('Prägen', (d, w, h) => FX.emboss(d, w, h, a, 1)); },
  edges: () => fxApply('Kanten', (d, w, h) => FX.sobel(d, w, h, false, 1)),
  edgesInv: () => fxApply('Kanten (hell)', (d, w, h) => FX.sobel(d, w, h, true, 1)),
  median: () => fxApply('Rauschen entfernen', (d, w, h) => FX.median3(d, w, h)),
  vignette: () => fxApply('Vignette', (d, w, h) => FX.vignette(d, w, h, .6, .55, .5)),
  vignetteL: () => fxApply('Helle Vignette', (d, w, h) => FX.vignette(d, w, h, -.5, .55, .5)),
  swirl: () => fxApply('Wirbel', (d, w, h) => FX.warp(d, w, h, FX.swirlFn(w, h, 2.2))),
  wave: () => fxApply('Welle', (d, w, h) => FX.warp(d, w, h, FX.waveFn(Math.max(4, w / 90), Math.max(30, h / 8)))),
  pinch: () => fxApply('Einbuchtung', (d, w, h) => FX.warp(d, w, h, FX.pinchFn(w, h, .6))),
  bulge: () => fxApply('Ausbeulung', (d, w, h) => FX.warp(d, w, h, FX.pinchFn(w, h, -.6))),
  halftone: async () => { const s = await numAsk('Halbton', 'Rasterweite in Pixeln', 8); if (s) fxApply('Halbton', (d, w, h) => FX.halftone(d, w, h, s)); },
  autoLevels: () => fxApply('Automatische Tonwerte', d => FX.autoLevels(d, false)),
  autoColor: () => fxApply('Automatische Farbe', d => FX.autoLevels(d, true)),
  gray: () => fxApply('Weißabgleich', d => FX.grayWorld(d)),
  shadows: () => fxApply('Tiefen aufhellen', d => FX.shadowsHighlights(d, 50, 0)),
  highlights: () => fxApply('Lichter abdunkeln', d => FX.shadowsHighlights(d, 0, 50)),
  gmap: () => fxApply('Verlaufsumsetzung', d => FX.gradientMap(d, hexRGB(fg), hexRGB(bg))),
  warm: () => fxApply('Wärmer', d => FX.colorBalance(d, { s: [10, 0, -10], m: [14, 0, -14], h: [10, 0, -10] }, true)),
  cool: () => fxApply('Kühler', d => FX.colorBalance(d, { s: [-10, 0, 10], m: [-14, 0, 14], h: [-10, 0, 10] }, true)),
  posterize: async () => { const n = await numAsk('Tontrennung', 'Stufen je Kanal (2–16)', 4); if (!n) return; const k = Math.max(2, Math.min(16, Math.round(n))); fxApply('Tontrennung', d => { for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = Math.round(Math.round(d[i + j] / 255 * (k - 1)) / (k - 1) * 255); }); },
  threshold: async () => { const t = await numAsk('Schwellenwert', 'Wert 0–255', 128); if (t == null) return; fxApply('Schwellenwert', d => { for (let i = 0; i < d.length; i += 4) { const v = .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2] >= t ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; } }); },
  pixelate: async () => { const s = await numAsk('Mosaik', 'Blockgröße in Pixeln', 12); if (!s) return; const B = Math.max(2, Math.round(s)); fxApply('Mosaik', (d, w, h) => { for (let y = 0; y < h; y += B) for (let x = 0; x < w; x += B) { let r = 0, g = 0, b = 0, a = 0, n = 0; for (let yy = y; yy < Math.min(h, y + B); yy++) for (let xx = x; xx < Math.min(w, x + B); xx++) { const i = (yy * w + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3]; n++; } r /= n; g /= n; b /= n; a /= n; for (let yy = y; yy < Math.min(h, y + B); yy++) for (let xx = x; xx < Math.min(w, x + B); xx++) { const i = (yy * w + xx) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; } } }); },
  grain: () => fxApply('Filmkorn', d => { for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 40; d[i] = Math.max(0, Math.min(255, d[i] + n)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n)); } }),
  duotone: () => fxApply('Zweifarbig', d => FX.gradientMap(d, [20, 24, 60], [255, 210, 120])),
  boost: () => fxApply('Klarheit', (d, w, h) => FX.convolve3(d, w, h, [0, -1, 0, -1, 5, -1, 0, -1, 0], 1, 0)),
  boxblur: () => fxApply('Weichzeichnen (leicht)', (d, w, h) => FX.convolve3(d, w, h, [1, 1, 1, 1, 1, 1, 1, 1, 1], 9, 0)),
};
const curLayer = () => L() || {};
const layerClick = id => () => $(id)?.click();
function moveLayer(d) { const i = doc.layers.indexOf(L()), j = i + d; if (j < 0 || j >= doc.layers.length) return; doc.layers.splice(j, 0, doc.layers.splice(i, 1)[0]); api.commit('Ebene verschieben'); refresh(); }
function fillLayer() { const l = guardLayer(); if (!l) return; const g = ctxOf(l); g.save(); g.fillStyle = fg; g.fillRect(0, 0, cv.get(l.id).width, cv.get(l.id).height); g.restore(); touch(l); api.commit('Ebene füllen'); refresh(); }
function clearLayer() { const l = guardLayer(); if (!l) return; const c = cv.get(l.id); ctxOf(l).clearRect(0, 0, c.width, c.height); touch(l); api.commit('Ebene leeren'); refresh(); }
function toggleLayerVis() { const l = L(); l.visible = !l.visible; api.commit('Sichtbarkeit'); refresh(); }
function renameLayer() { ask('Ebene umbenennen', 'Name', L().name).then(n => { if (n) { L().name = n; api.commit('Umbenennen'); panel(); } }); }
function newLayerFromCopy() { dupLayer(); }
function swapColors() { [fg, bg] = [bg, fg]; $('#fg').value = fg; $('#bgc').value = bg; api.refreshRibbon(); }
function resetColors() { fg = '#1c1c1f'; bg = '#ffffff'; $('#fg').value = fg; $('#bgc').value = bg; api.refreshRibbon(); }
function viewFlag(k) { V[k] = !V[k]; composite(); drawOverlay(); api.refreshRibbon(); }
const toolBtn = ([t, l, , svg]) => ({ k: 'b', icon: 'cursor', label: l, run: () => setTool(t), on: () => tool === t, s: 1, title: l });
const picsRibbon = (api2, G, pick) => {
  const old = $('#opts'); old.id = 'opts-old'; const host = document.createElement('div'); host.id = 'opts'; host.className = 'optsbar'; setTimeout(options, 0);
  return [
  { id: 'Start', groups: [
    { label: 'Werkzeug', items: [B('brush', 'Pinsel', () => setTool('brush'), { on: () => tool === 'brush' }), B('eraser', 'Radierer', () => setTool('eraser'), { on: () => tool === 'eraser' }), B('copy', 'Stempel', () => setTool('clone'), { on: () => tool === 'clone' }), B('fill', 'Füllen', () => setTool('fill'), { on: () => tool === 'fill' }), B('text', 'Text', () => setTool('text'), { on: () => tool === 'text' }), B('cursor', 'Verschieben', () => setTool('move'), { on: () => tool === 'move' })] },
    { label: 'Werkzeugoptionen', items: [host] },
    { label: 'Farben', rows: 3, items: [CL('Vordergrund', () => fg, v => { fg = v; $('#fg').value = v; }), CL('Hintergrund', () => bg, v => { bg = v; $('#bgc').value = v; }), B('back', 'Tauschen', swapColors, { s: 1 }), B('eraser', 'Zurücksetzen', resetColors, { s: 1 })] },
    { label: 'Pinsel', rows: 3, items: [NUM('Größe', () => brush.size, v => { brush.size = Math.max(1, Math.min(400, v)); options(); }, 1, 400, 2, { w: 62 }), NUM('Härte %', () => Math.round(brush.hard * 100), v => { brush.hard = Math.max(0, Math.min(1, v / 100)); options(); }, 0, 100, 10, { w: 62 }), NUM('Deckkraft %', () => Math.round(brush.opacity * 100), v => { brush.opacity = Math.max(.05, Math.min(1, v / 100)); options(); }, 5, 100, 5, { w: 62 })] },
    { label: 'Retusche', items: [B('sliders', 'Weichzeichner-Pinsel', () => setTool('blurtool'), { on: () => tool === 'blurtool' }), B('sparkle', 'Scharfzeichner-Pinsel', () => setTool('sharptool'), { on: () => tool === 'sharptool' }), B('sun', 'Abwedler', () => setTool('dodge'), { on: () => tool === 'dodge' }), B('sun', 'Nachbelichter', () => setTool('burn'), { on: () => tool === 'burn' }), B('fill', 'Verlauf', () => setTool('gradient'), { on: () => tool === 'gradient' })] },
  ] },
  { id: 'Bild', groups: [
    { label: 'Größe', items: [B('zoomin', 'Bildgröße …', () => imageOp('size')), B('crop', 'Arbeitsfläche …', () => imageOp('canvas')), B('crop', 'Zuschneiden', () => setTool('crop'), { on: () => tool === 'crop' }), B('crop', 'Rand trimmen', () => imageOp('trim'))] },
    { label: 'Drehen und Spiegeln', rows: 3, items: [B('back', '90° links', () => imageOp('r-90'), { s: 1 }), B('front', '90° rechts', () => imageOp('r90'), { s: 1 }), B('arrow', 'Horizontal spiegeln', () => imageOp('fh'), { s: 1 }), B('arrow', 'Vertikal spiegeln', () => imageOp('fv'), { s: 1 })] },
    { label: 'Ebenen', items: [B('layers', 'Auf eine Ebene reduzieren', () => imageOp('flat'))] },
  ] },
  { id: 'Ebene', groups: [
    { label: 'Ebenen', rows: 3, items: [B('plus', 'Neue Ebene', layerClick('#lnew'), { s: 1 }), B('copy', 'Duplizieren', layerClick('#ldup'), { s: 1 }), B('trash', 'Löschen', layerClick('#ldel'), { s: 1 }), B('down', 'Nach unten zusammenfügen', layerClick('#lmerge'), { s: 1 }), B('lock', 'Sperren', layerClick('#llock'), { s: 1, on: () => !!curLayer().locked }), B('eye', 'Sichtbar', toggleLayerVis, { s: 1, on: () => curLayer().visible !== false })] },
    { label: 'Eigenschaften', rows: 3, items: [S('Füllmethode', Object.entries(BLEND), () => curLayer().blend || 'source-over', v => { L().blend = v; api.commit('Füllmethode'); composite(); panel(); }, { w: 150 }), NUM('Deckkraft %', () => Math.round((curLayer().opacity ?? 1) * 100), v => { L().opacity = Math.max(0, Math.min(100, v)) / 100; api.commit('Deckkraft'); composite(); panel(); }, 0, 100, 5, { w: 62 }), B('text', 'Umbenennen', renameLayer, { s: 1 })] },
    { label: 'Anordnen', rows: 3, items: [B('up', 'Nach oben', () => moveLayer(1), { s: 1 }), B('down', 'Nach unten', () => moveLayer(-1), { s: 1 })] },
    { label: 'Inhalt', rows: 3, items: [B('fill', 'Mit Vordergrund füllen', fillLayer, { s: 1 }), B('eraser', 'Ebene leeren', clearLayer, { s: 1 }), B('cursor', 'Frei transformieren', startXform, { s: 1 })] },
  ] },
  { id: 'Auswahl', groups: [
    { label: 'Werkzeuge', items: [B('rect', 'Rechteck', () => setTool('marquee'), { on: () => tool === 'marquee' }), B('ellipse', 'Ellipse', () => setTool('ellmarq'), { on: () => tool === 'ellmarq' }), B('pen', 'Lasso', () => setTool('lasso'), { on: () => tool === 'lasso' }), B('sparkle', 'Zauberstab', () => setTool('wand'), { on: () => tool === 'wand' })] },
    { label: 'Auswahl', rows: 3, items: [B('grid', 'Alles auswählen', selectAll, { s: 1 }), B('x', 'Auswahl aufheben', deselect, { s: 1 }), B('arrow', 'Auswahl umkehren', invertSel, { s: 1 })] },
    { label: 'Inhalt', rows: 3, items: [B('fill', 'Mit Vordergrund füllen', () => fillSel(fg), { s: 1 }), B('eraser', 'Inhalt löschen', clearSel, { s: 1 }), B('layers', 'In neue Ebene', selToLayer, { s: 1 })] },
  ] },
  { id: 'Anpassungen', groups: [
    { label: 'Licht', rows: 3, items: ['Helligkeit/Kontrast', 'Belichtung', 'Tonwerte'].map(n => B('sun', n, () => adjust(n), { s: 1 })).concat([B('chart', 'Automatische Tonwerte', F.autoLevels, { s: 1 }), B('sun', 'Tiefen aufhellen', F.shadows, { s: 1 }), B('sun', 'Lichter abdunkeln', F.highlights, { s: 1 })]) },
    { label: 'Farbe', rows: 3, items: ['Sättigung/Dynamik', 'Farbton', 'Temperatur'].map(n => B('fill', n, () => adjust(n), { s: 1 })).concat([B('fill', 'Automatische Farbe', F.autoColor, { s: 1 }), B('fill', 'Weißabgleich', F.gray, { s: 1 }), B('fill', 'Wärmer', F.warm, { s: 1 }), B('fill', 'Kühler', F.cool, { s: 1 })]) },
    { label: 'Stil', rows: 3, items: ['Schwarzweiß', 'Sepia', 'Umkehren'].map(n => B('eye', n, () => adjust(n), { s: 1 })).concat([B('fill', 'Zweifarbig', F.duotone, { s: 1 }), B('fill', 'Verlaufsumsetzung', F.gmap, { s: 1 }), B('fill', 'Tontrennung', F.posterize, { s: 1 }), B('fill', 'Schwellenwert', F.threshold, { s: 1 })]) },
  ] },
  { id: 'Filter', groups: [
    { label: 'Schärfe', rows: 3, items: [B('sparkle', 'Schärfen', () => adjust('Schärfen'), { s: 1 }), B('sparkle', 'Klarheit', F.boost, { s: 1 }), B('sliders', 'Weichzeichnen', () => adjust('Weichzeichnen'), { s: 1 }), B('sliders', 'Leicht weichzeichnen', F.boxblur, { s: 1 })] },
    { label: 'Rauschen', rows: 3, items: [B('wave', 'Rauschen hinzufügen', () => adjust('Rauschen'), { s: 1 }), B('wave', 'Filmkorn', F.grain, { s: 1 }), B('eraser', 'Rauschen entfernen', F.median, { s: 1 })] },
    { label: 'Stilisieren', rows: 3, items: [B('crop', 'Prägen …', F.emboss, { s: 1 }), B('pen', 'Kanten', F.edges, { s: 1 }), B('pen', 'Kanten (hell)', F.edgesInv, { s: 1 }), B('grid', 'Mosaik …', F.pixelate, { s: 1 }), B('grid', 'Halbton …', F.halftone, { s: 1 })] },
    { label: 'Verzerren', rows: 3, items: [B('ellipse', 'Wirbel', F.swirl, { s: 1 }), B('wave', 'Welle', F.wave, { s: 1 }), B('ellipse', 'Einbuchtung', F.pinch, { s: 1 }), B('ellipse', 'Ausbeulung', F.bulge, { s: 1 })] },
    { label: 'Licht', rows: 3, items: [B('sun', 'Vignette (dunkel)', F.vignette, { s: 1 }), B('sun', 'Vignette (hell)', F.vignetteL, { s: 1 })] },
  ] },
  { id: 'Ansicht', groups: [
    { label: 'Zoom', items: [B('zoomin', 'Vergrößern', () => setZoom(zoom * 1.25)), B('zoomout', 'Verkleinern', () => setZoom(zoom / 1.25)), B('search', '100 %', () => setZoom(1)), B('grid', 'Einpassen', fit)] },
    { label: 'Anzeigen', rows: 3, items: [B('grid', 'Raster', () => viewFlag('grid'), { s: 1, on: () => V.grid }), B('grid', 'Pixelraster', () => viewFlag('pixelGrid'), { s: 1, on: () => V.pixelGrid }), B('ruler', 'Lineale', () => viewFlag('rulers'), { s: 1, on: () => V.rulers }), B('line', 'Hilfslinien', () => viewFlag('guides'), { s: 1, on: () => V.guides }), B('grid', 'Einrasten', () => viewFlag('snap'), { s: 1, on: () => V.snap }), NUM('Rastergröße', () => V.gridSize, v => { V.gridSize = Math.max(2, v); composite(); drawOverlay(); }, 2, 1000, 10, { w: 62 })] },
    { label: 'Bereiche', items: [B('layers', 'Ebenen', () => $('#panel').classList.toggle('hide'), { on: () => !$('#panel')?.classList.contains('hide') }), B('cursor', 'Werkzeugleiste', () => $('.tools-col').classList.toggle('hide'), { on: () => !$('.tools-col')?.classList.contains('hide') })] },
  ] },
  ];
};

createApp({
  id: 'openpics', ribbon: picsRibbon, name: 'OpenPics', icon: '../../shared/icons/OpenPics.svg', accent: '#f03e5a', sampleName: 'Abendlicht', undoLimit: 60,
  tagline: 'Fotos bearbeiten und Bilder gestalten, mit Ebenen, Auswahl, Pinseln und Anpassungen.',
  keys: [['Verschieben / Auswahl', 'V / M (Umschalt+M Ellipse)'], ['Lasso / Zauberstab', 'L / W'], ['Zuschneiden / Pipette', 'C / I'], ['Pinsel / Kopierstempel / Radiergummi', 'B / S / E'], ['Füllen / Text / Form', 'G / T / U'], ['Hand / Zoom', 'H oder Leertaste / Z'], ['Pinselgröße / Härte', '[ ] / { }'], ['Deckkraft des Pinsels', '1 … 0'], ['Farben tauschen / Standard', 'X / D'], ['Frei transformieren', `${isMac ? '⌘' : 'Strg+'}T`], ['Ebene duplizieren / zusammenfügen', `${isMac ? '⌘J / ⌘E' : 'Strg+J / Strg+E'}`], ['Neue Ebene', `${isMac ? '⇧⌘N' : 'Umschalt+Strg+N'}`], ['Alles auswählen / aufheben', `${isMac ? '⌘A / ⌘D' : 'Strg+A / Strg+D'}`], ['Auswahl umkehren', 'Umschalt+F7'], ['Mit Vordergrund füllen', isMac ? '⌥⌫' : 'Alt+Rücktaste'], ['Schritt zurück', isMac ? '⌥⌘Z' : 'Strg+Alt+Z'], ['100 % / Einpassen', `${isMac ? '⌘1 / ⌘0' : 'Strg+1 / Strg+0'}`]],
  empty: () => { const l = { id: uid(), name: 'Hintergrund', visible: true, opacity: 1, blend: 'source-over', locked: false, x: 0, y: 0 }; const c = mk(1600, 1000); const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1600, 1000); return { w: 1600, h: 1000, active: l.id, layers: [{ ...l, src: c.toDataURL() }] }; },
  sample: SAMPLE,
  mount,
  async load(d) { const first = !doc; sel = null; xform = null; await deserialize(d); if (!doc.layers.some(l => l.id === doc.active)) doc.active = doc.layers.at(-1)?.id; resize(); if (first || !zoom) fit(); setTool(tool); panel(); },
  get: () => doc ? serialize() : null,
  imports: [
    { label: 'Bild öffnen (PNG, JPEG, WebP, GIF, SVG)', accept: 'image/*,.png,.jpg,.jpeg,.webp,.gif,.svg', run: async f => { const src = await readURL(f); const im = await loadImg(src); const w = im.naturalWidth || im.width || 1200, h = im.naturalHeight || im.height || 800; const c = mk(w, h); c.getContext('2d').drawImage(im, 0, 0, w, h); const l = { id: uid(), name: f.name.replace(/\.[^.]+$/, ''), visible: true, opacity: 1, blend: 'source-over', locked: false, x: 0, y: 0 }; return { w, h, active: l.id, layers: [{ ...l, src: c.toDataURL('image/png') }] }; } },
    { label: 'Bild als neue Ebene', accept: 'image/*', run: async (f, cur) => { if (!cur) return null; const im = await loadImg(await readURL(f)); const n = newLayer(f.name.replace(/\.[^.]+$/, '')); const k = Math.min(1, doc.w / im.width, doc.h / im.height); ctxOf(n).drawImage(im, (doc.w - im.width * k) / 2, (doc.h - im.height * k) / 2, im.width * k, im.height * k); addLayer(n); api.commit('Ebene platzieren'); refresh(); return null; } },
    { label: 'OpenPics-Projekt (.json)', accept: '.json', run: async f => { const d = JSON.parse(await readText(f)); if (!Array.isArray(d.layers)) throw new Error('Kein OpenPics-Projekt'); return d; } },
  ],
  exports: [
    { label: 'PNG (verlustfrei, transparent)', ext: 'png', mime: 'image/png', run: () => exportImg('image/png') },
    { label: 'JPEG mit Qualität …', ext: 'jpg', mime: 'image/jpeg', run: () => exportImg('image/jpeg') },
    { label: 'WebP mit Qualität …', ext: 'webp', mime: 'image/webp', run: () => exportImg('image/webp') },
    { label: 'OpenPics-Projekt mit Ebenen (.json)', ext: 'json', mime: 'application/json', run: d => JSON.stringify(d) },
  ],
});
