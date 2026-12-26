// OpenIcons · Vektor-Editor für Icons und SVG (Referenz: Adobe Illustrator; Kürzel aus docs/recherche/kreativ-shortcuts.md §8 [V-A])
// Zeichenfläche mit Raster, Ebenenliste, Formen (Rechteck M, Ellipse L, Polygon/Stern, Linie \), Zeichenstift P mit Bézier-Griffen,
// Direktauswahl A (Ankerpunkte und Griffe), Buntstift N, Text T, Pipette I, Hand H; Füllung/Kontur/Verlauf/Deckkraft/Ecken/Drehung;
// Gruppieren, zusammengesetzter Pfad (Strg+8), Sperren (Strg+2), Ausblenden (Strg+3), Anordnen, Ausrichten, Spiegeln, Duplizieren;
// Import SVG; Export SVG (Dezimalstellen, Minify, Responsive), PNG in mehreren Größen, Projektdatei getrennt vom Export.
import { B, M, S, NUM, CL, T, ask, createApp, $, $$, esc, ic, uid, zip, readText, toast, dialog, mod, clone, isMac } from '../../shared/core.js';
import * as G from './geo.js';

let doc, api, svg, sel = new Set(), tool = 'select', zoom = 1, pan = { x: 0, y: 0 }, penPath = null, directPt = null;
const byId = id => doc.objs.find(o => o.id === id);
const TOOLS = [['select', 'cursor', 'Auswahl', 'V'], ['direct', 'direct', 'Direktauswahl', 'A'], ['pen', 'penn', 'Zeichenstift', 'P'], ['pencil', 'pen', 'Buntstift', 'N'], ['rect', 'rect', 'Rechteck', 'M'], ['ellipse', 'ellipse', 'Ellipse', 'L'], ['poly', 'star', 'Polygon/Stern', 'Umschalt+L'], ['line', 'line', 'Liniensegment', '\\'], ['text', 'text', 'Text', 'T'], ['eyedrop', 'drop', 'Pipette', 'I'], ['hand', 'hand', 'Hand', 'H']];
const EX = { direct: '<path d="m5 3 14 8-6 2-3 7z" fill="currentColor"/>', penn: '<path d="M12 3 5 13l4 7h6l4-7z"/><circle cx="12" cy="12" r="1.5"/><path d="M12 3v7.5"/>', drop: '<path d="m14 4 6 6-9 9H5v-6z"/><path d="m12 6 6 6"/>', hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2.5-4a1.5 1.5 0 0 1 2.5-1.6L8 13"/>' };
const icn = n => EX[n] ? `<svg viewBox="0 0 24 24">${EX[n]}</svg>` : ic(n);
const r2 = v => Math.round(v * 100) / 100;
// ---------- Geometrie ----------
function nodesD(nodes, closed) { if (!nodes.length) return ''; let d = `M${r2(nodes[0].x)} ${r2(nodes[0].y)}`; const seg = (a, b) => (a.ox != null || b.ix != null) ? `C${r2(a.ox ?? a.x)} ${r2(a.oy ?? a.y)} ${r2(b.ix ?? b.x)} ${r2(b.iy ?? b.y)} ${r2(b.x)} ${r2(b.y)}` : `L${r2(b.x)} ${r2(b.y)}`; for (let i = 1; i < nodes.length; i++) d += seg(nodes[i - 1], nodes[i]); if (closed && nodes.length > 2) d += seg(nodes.at(-1), nodes[0]) + 'Z'; return d; }
function polyNodes(o) { const pts = []; const n = o.sides || 5, star = o.star; const cx = o.x + o.w / 2, cy = o.y + o.h / 2; const k = star ? n * 2 : n; for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / k; const r = star && i % 2 ? (o.inner || .45) : 1; pts.push({ x: cx + Math.cos(a) * o.w / 2 * r, y: cy + Math.sin(a) * o.h / 2 * r }); } return pts; }
function bboxOf(o) {
  if (o.d) { const b = G.bboxOfD(o.d); const m = o.m || [1, 1, 0, 0]; return { x: b.x * m[0] + m[2], y: b.y * m[1] + m[3], w: b.w * m[0], h: b.h * m[1] }; }
  if (o.type === 'path') { const xs = o.nodes.flatMap(n => [n.x, n.ix ?? n.x, n.ox ?? n.x]), ys = o.nodes.flatMap(n => [n.y, n.iy ?? n.y, n.oy ?? n.y]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; }
  if (o.type === 'line') return { x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) };
  if (o.type === 'group') { const bs = o.children.map(bboxOf); const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y)); return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y }; }
  if (o.type === 'text') return { x: o.x, y: o.y - o.size * .8, w: Math.max(10, o.text.length * o.size * .56), h: o.size };
  return { x: o.x, y: o.y, w: o.w, h: o.h };
}
function translate(o, dx, dy) { if (o.d) { o.m ||= [1, 1, 0, 0]; o.m[2] += dx; o.m[3] += dy; } if (o.type === 'path') o.nodes.forEach(n => { n.x += dx; n.y += dy; if (n.ix != null) { n.ix += dx; n.iy += dy; } if (n.ox != null) { n.ox += dx; n.oy += dy; } }); else if (o.type === 'line') { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; } else if (o.type === 'group') o.children.forEach(c => translate(c, dx, dy)); else { o.x += dx; o.y += dy; } }
function scaleObj(o, b, sx, sy) { const fx = v => b.x + (v - b.x) * sx, fy = v => b.y + (v - b.y) * sy; if (o.d) { o.m ||= [1, 1, 0, 0]; o.m = [o.m[0] * sx, o.m[1] * sy, fx(o.m[2]), fy(o.m[3])]; }
  if (o.type === 'path') o.nodes.forEach(n => { n.x = fx(n.x); n.y = fy(n.y); if (n.ix != null) { n.ix = fx(n.ix); n.iy = fy(n.iy); } if (n.ox != null) { n.ox = fx(n.ox); n.oy = fy(n.oy); } });
  else if (o.type === 'line') { o.x1 = fx(o.x1); o.x2 = fx(o.x2); o.y1 = fy(o.y1); o.y2 = fy(o.y2); } else if (o.type === 'group') o.children.forEach(c => scaleObj(c, b, sx, sy));
  else if (o.type === 'text') { o.x = fx(o.x); o.y = fy(o.y); o.size = Math.max(4, o.size * Math.min(Math.abs(sx), Math.abs(sy))); } else { o.x = fx(o.x); o.y = fy(o.y); o.w *= sx; o.h *= sy; if (o.w < 0) { o.x += o.w; o.w = -o.w; } if (o.h < 0) { o.y += o.h; o.h = -o.h; } } }
// ---------- SVG-Ausgabe ----------
function attrs(o, dec, gradDefs) {
  let fill = o.fill || 'none'; if (o.grad) { const gid = 'g' + o.id; gradDefs.push(`<linearGradient id="${gid}" x1="0" y1="0" x2="${o.grad.dir === 'h' ? 1 : 0}" y2="${o.grad.dir === 'h' ? 0 : 1}"><stop offset="0" stop-color="${o.grad.a}"/><stop offset="1" stop-color="${o.grad.b}"/></linearGradient>`); fill = `url(#${gid})`; }
  const b = bboxOf(o); const rot = o.rot ? ` transform="rotate(${r(o.rot, dec)} ${r(b.x + b.w / 2, dec)} ${r(b.y + b.h / 2, dec)})"` : '';
  return `fill="${fill}"${o.stroke && o.sw ? ` stroke="${o.stroke}" stroke-width="${r(o.sw, dec)}"${o.cap ? ` stroke-linecap="${o.cap}" stroke-linejoin="${o.cap === 'round' ? 'round' : 'miter'}"` : ''}` : ''}${o.opacity != null && o.opacity < 1 ? ` opacity="${r(o.opacity, 3)}"` : ''}${o.rule ? ` fill-rule="${o.rule}"` : ''}${rot}`;
}
const r = (v, d = 2) => { const k = 10 ** d; return String(Math.round(v * k) / k); };
function objSVG(o, dec = 2, gradDefs = [], edit = false) {
  if (o.hidden && !edit) return ''; const id = edit ? ` data-id="${o.id}"` : ''; const hid = o.hidden ? ' style="display:none"' : '';
  switch (o.type) {
    case 'rect': return `<rect${id}${hid} x="${r(o.x, dec)}" y="${r(o.y, dec)}" width="${r(o.w, dec)}" height="${r(o.h, dec)}"${o.rx ? ` rx="${r(o.rx, dec)}"` : ''} ${attrs(o, dec, gradDefs)}/>`;
    case 'ellipse': return o.w === o.h ? `<circle${id}${hid} cx="${r(o.x + o.w / 2, dec)}" cy="${r(o.y + o.h / 2, dec)}" r="${r(o.w / 2, dec)}" ${attrs(o, dec, gradDefs)}/>` : `<ellipse${id}${hid} cx="${r(o.x + o.w / 2, dec)}" cy="${r(o.y + o.h / 2, dec)}" rx="${r(o.w / 2, dec)}" ry="${r(o.h / 2, dec)}" ${attrs(o, dec, gradDefs)}/>`;
    case 'poly': return `<polygon${id}${hid} points="${polyNodes(o).map(p => `${r(p.x, dec)},${r(p.y, dec)}`).join(' ')}" ${attrs(o, dec, gradDefs)}/>`;
    case 'line': return `<line${id}${hid} x1="${r(o.x1, dec)}" y1="${r(o.y1, dec)}" x2="${r(o.x2, dec)}" y2="${r(o.y2, dec)}" ${attrs({ ...o, fill: 'none' }, dec, gradDefs)}/>`;
    case 'path': return o.d ? `<g${id}${hid} ${attrs(o, dec, gradDefs)}><path transform="matrix(${(o.m || [1, 1, 0, 0]).map((v, i) => r(v, i < 2 ? 5 : dec)).join(' ').replace(/^(\S+) (\S+) (\S+) (\S+)$/, '$1 0 0 $2 $3 $4')})" d="${o.d}"/></g>` : `<path${id}${hid} d="${nodesD(o.nodes, o.closed)}" ${attrs(o, dec, gradDefs)}/>`;
    case 'text': return `<text${id}${hid} x="${r(o.x, dec)}" y="${r(o.y, dec)}" font-family="${esc(o.font || 'system-ui, sans-serif')}" font-size="${r(o.size, dec)}" font-weight="${o.weight || 600}" ${attrs(o, dec, gradDefs)}>${esc(o.text)}</text>`;
    case 'group': return `<g${id}${hid}${o.opacity != null && o.opacity < 1 ? ` opacity="${o.opacity}"` : ''}>${o.children.map(c => objSVG(c, dec, gradDefs, false)).join('')}</g>`;
  }
  return '';
}
function exportSVG({ dec = 2, minify = false, responsive = false } = {}) {
  const g = []; const body = doc.objs.map(o => objSVG(o, dec, g)).join(minify ? '' : '\n  ');
  const bg = doc.bg && doc.bg !== 'none' ? `<rect width="${doc.w}" height="${doc.h}" fill="${doc.bg}"/>` : '';
  const size = responsive ? '' : ` width="${doc.w}" height="${doc.h}"`;
  const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.w} ${doc.h}"${size}>${minify ? '' : '\n  '}${g.length ? `<defs>${g.join('')}</defs>${minify ? '' : '\n  '}` : ''}${bg}${minify ? '' : '\n  '}${body}${minify ? '' : '\n'}</svg>`;
  return minify ? out.replace(/>\s+</g, '><') : out;
}
// ---------- Oberfläche ----------
function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools" role="toolbar">${TOOLS.map(([t, i, l, k]) => `<button class="tb" data-tool="${t}" title="${l} (${k})" aria-label="${l}">${icn(i)}</button>`).join('')}
    <span class="sep"></span><button class="tb" data-op="flipH" title="Horizontal spiegeln">⇋</button><button class="tb" data-op="flipV" title="Vertikal spiegeln">⇵</button><button class="tb" data-op="compound" title="Zusammengesetzter Pfad (Strg+8)">⊕</button><button class="tb" data-op="outline" title="Kontur in Fläche umwandeln">◫</button></div>
  <div class="os-main"><aside class="side left" id="layers" aria-label="Ebenen"></aside><div class="canvas" id="cv"><svg id="ed" tabindex="0" aria-label="Zeichenfläche"></svg></div><aside class="side" id="insp" aria-label="Eigenschaften"></aside></div>
  <div class="status"><button class="tb" id="zo">−</button><span id="zl"></span><button class="tb" id="zi">+</button><button class="tb" id="z1" title="100 % (Strg+1)">100 %</button><button class="tb" id="zf" title="Einpassen (Strg+0)">Einpassen</button><span id="pos"></span></div>`;
  svg = $('#ed');
  $$('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool)); $$('[data-op]').forEach(b => b.onclick = () => ops[b.dataset.op]());
  $('#zi').onclick = () => setZoom(zoom * 1.25); $('#zo').onclick = () => setZoom(zoom / 1.25); $('#z1').onclick = () => setZoom(1); $('#zf').onclick = fit;
  svg.addEventListener('pointerdown', down); svg.addEventListener('dblclick', dbl);
  svg.addEventListener('pointermove', e => { const p = pt(e); $('#pos').textContent = `x ${Math.round(p.x)} · y ${Math.round(p.y)}`; if (penPath && !drag) previewPen(p); });
  svg.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey) setZoom(zoom * Math.exp(-e.deltaY * .002)); else { pan.x -= e.deltaX; pan.y -= e.deltaY; view(); } }, { passive: false });
  document.addEventListener('keydown', key, { signal: api.signal }); new ResizeObserver(view).observe($('#cv'));
  setTool('select'); setTimeout(fit, 30);
}
function setTool(t) { if (penPath && t !== 'pen') finishPen(); tool = t; $$('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); svg.dataset.tool = t; if (t !== 'direct') directPt = null; render(); }
function setZoom(z) { zoom = Math.max(.1, Math.min(32, z)); view(); }
function fit() { const c = $('#cv'); if (!c) return; const cs = getComputedStyle(c); const W = c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); zoom = Math.max(.1, Math.min(W / doc.w, H / doc.h) * .8); pan = { x: 0, y: 0 }; view(); }
function view() { if (!doc || !svg) return; const c = $('#cv'); if (!c) return; const cs = getComputedStyle(c); const W = c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); svg.setAttribute('width', W); svg.setAttribute('height', H); const vw = W / zoom, vh = H / zoom; svg.setAttribute('viewBox', `${doc.w / 2 - vw / 2 - pan.x / zoom} ${doc.h / 2 - vh / 2 - pan.y / zoom} ${vw} ${vh}`); $('#zl').textContent = Math.round(zoom * 100) + ' %'; drawUI(); }
const pt = e => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
const snapV = v => doc.snap ? Math.round(v / doc.grid) * doc.grid : v;
function render() {
  if (!svg || !doc) return; const g = [];
  const grid = doc.showGrid ? `<defs><pattern id="pg" width="${doc.grid}" height="${doc.grid}" patternUnits="userSpaceOnUse"><path d="M${doc.grid} 0H0V${doc.grid}" fill="none" stroke="rgba(120,120,140,.25)" stroke-width="${.5 / zoom}"/></pattern></defs>` : '';
  const body = doc.objs.map(o => objSVG(o, 3, g, true)).join('');
  svg.innerHTML = `${grid}<defs>${g.join('')}</defs><rect class="board" width="${doc.w}" height="${doc.h}" fill="${doc.bg === 'none' ? 'url(#chk)' : doc.bg}"/><defs><pattern id="chk" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#fff"/><rect width="8" height="8" fill="#e9e9ee"/><rect x="8" y="8" width="8" height="8" fill="#e9e9ee"/></pattern></defs>${doc.showGrid ? `<rect width="${doc.w}" height="${doc.h}" fill="url(#pg)" pointer-events="none"/>` : ''}<g id="objs">${body}</g><g id="ui"></g>`;
  drawUI(); layers(); inspector();
}
function drawUI() {
  if (!doc) return; const ui = $('#ui', svg); if (!ui) return; const k = 1 / zoom; let s = '';
  const items = [...sel].map(byId).filter(Boolean);
  if (items.length && tool !== 'direct') { const bs = items.map(bboxOf); const b = { x: Math.min(...bs.map(q => q.x)), y: Math.min(...bs.map(q => q.y)) }; b.w = Math.max(...bs.map(q => q.x + q.w)) - b.x; b.h = Math.max(...bs.map(q => q.y + q.h)) - b.y;
    s += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="#1677ff" stroke-width="${k}"/>`;
    if (!items.some(i => i.locked)) [['nw', b.x, b.y], ['ne', b.x + b.w, b.y], ['sw', b.x, b.y + b.h], ['se', b.x + b.w, b.y + b.h]].forEach(([h, x, y]) => s += `<rect data-h="${h}" x="${x - 4 * k}" y="${y - 4 * k}" width="${8 * k}" height="${8 * k}" fill="#fff" stroke="#1677ff" stroke-width="${k}" style="cursor:${h === 'nw' || h === 'se' ? 'nwse' : 'nesw'}-resize"/>`); }
  if (tool === 'direct' || tool === 'pen') items.concat(penPath ? [penPath] : []).filter(o => o.type === 'path' && !o.d).forEach(o => o.nodes.forEach((n, i) => {
    const on = directPt && directPt.id === o.id && directPt.i === i;
    if (n.ix != null) s += `<line x1="${n.x}" y1="${n.y}" x2="${n.ix}" y2="${n.iy}" stroke="#1677ff" stroke-width="${k}"/><circle data-hd="${o.id}:${i}:i" cx="${n.ix}" cy="${n.iy}" r="${3.5 * k}" fill="#1677ff"/>`;
    if (n.ox != null) s += `<line x1="${n.x}" y1="${n.y}" x2="${n.ox}" y2="${n.oy}" stroke="#1677ff" stroke-width="${k}"/><circle data-hd="${o.id}:${i}:o" cx="${n.ox}" cy="${n.oy}" r="${3.5 * k}" fill="#1677ff"/>`;
    s += `<rect data-pt="${o.id}:${i}" x="${n.x - 4 * k}" y="${n.y - 4 * k}" width="${8 * k}" height="${8 * k}" fill="${on ? '#1677ff' : '#fff'}" stroke="#1677ff" stroke-width="${k}"/>`; }));
  if (penPath) s += `<path d="${nodesD(penPath.nodes, false)}" fill="none" stroke="#1677ff" stroke-width="${k}"/><path id="penprev" fill="none" stroke="#1677ff" stroke-width="${k}" stroke-dasharray="${3 * k}"/>`;
  ui.innerHTML = s;
}
let drag = null;
function hitObj(e) { const el = e.target.closest?.('#objs [data-id]'); if (!el) return null; let o = byId(el.dataset.id); return o; }
function down(e) {
  svg.setPointerCapture(e.pointerId); const p = pt(e);
  if (tool === 'hand' || e.button === 1 || e.buttons === 4) { drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y }; return; }
  const h = e.target.dataset?.h, ptH = e.target.dataset?.pt, hd = e.target.dataset?.hd;
  if (h) { const items = [...sel].map(byId); const bs = items.map(bboxOf); const b = { x: Math.min(...bs.map(q => q.x)), y: Math.min(...bs.map(q => q.y)) }; b.w = Math.max(...bs.map(q => q.x + q.w)) - b.x; b.h = Math.max(...bs.map(q => q.y + q.h)) - b.y; const anchor = { x: h.includes('w') ? b.x + b.w : b.x, y: h.includes('n') ? b.y + b.h : b.y }; drag = { mode: 'scale', h, b, anchor, orig: clone(items) }; return; }
  if (ptH || hd) { const [id, i, side] = (ptH || hd).split(':'); directPt = { id, i: +i }; drag = { mode: hd ? 'handle' : 'node', id, i: +i, side, p, orig: clone(byId(id) || penPath) }; drawUI(); return; }
  if (tool === 'select' || tool === 'direct') { const o = hitObj(e); if (o && !o.locked) { if (e.shiftKey) sel.has(o.id) ? sel.delete(o.id) : sel.add(o.id); else if (!sel.has(o.id)) sel = new Set([o.id]); if (e.altKey) { const c = [...sel].map(id => { const x = clone(byId(id)); x.id = uid(); return x; }); doc.objs.push(...c); sel = new Set(c.map(x => x.id)); } drag = { mode: 'move', p, orig: clone([...sel].map(byId)), moved: false }; } else { if (!e.shiftKey) sel.clear(); drag = { mode: 'marquee', p }; } render(); return; }
  if (tool === 'eyedrop') { const o = hitObj(e); if (o) { sel.forEach(id => { const t = byId(id); if (t && t !== o) { t.fill = o.fill; t.stroke = o.stroke; t.sw = o.sw; t.grad = clone(o.grad); } }); api.commit('Pipette'); render(); toast('Stil übernommen'); } return; }
  if (tool === 'pen') { const q = { x: snapV(p.x), y: snapV(p.y) };
    if (penPath && penPath.nodes.length > 2 && Math.hypot(q.x - penPath.nodes[0].x, q.y - penPath.nodes[0].y) < 8 / zoom) { penPath.closed = true; finishPen(); return; }
    if (!penPath) penPath = { id: uid(), type: 'path', nodes: [], closed: false, fill: 'none', stroke: doc.lastStroke || '#1c1c1f', sw: 2, cap: 'round' };
    penPath.nodes.push({ ...q }); drag = { mode: 'penhandle', n: penPath.nodes.at(-1) }; drawUI(); return; }
  if (tool === 'pencil') { const o = { id: uid(), type: 'path', nodes: [{ x: p.x, y: p.y }], closed: false, fill: 'none', stroke: doc.lastStroke || '#1c1c1f', sw: 2, cap: 'round' }; doc.objs.push(o); drag = { mode: 'pencil', o }; return; }
  if (tool === 'text') { textAt(p); return; }
  const q = { x: snapV(p.x), y: snapV(p.y) };
  const base = { id: uid(), fill: doc.lastFill || '#1677ff', stroke: '', sw: 0, opacity: 1 };
  const o = tool === 'line' ? { ...base, type: 'line', x1: q.x, y1: q.y, x2: q.x, y2: q.y, fill: 'none', stroke: doc.lastStroke || '#1c1c1f', sw: 2, cap: 'round' } : { ...base, type: tool === 'poly' ? 'poly' : tool, x: q.x, y: q.y, w: 0, h: 0, rx: 0, sides: 5, star: tool === 'poly' && e.altKey };
  doc.objs.push(o); drag = { mode: 'create', o, q };
}
addEventListener('pointermove', e => {
  if (!drag || !svg) return; const p = pt(e);
  if (drag.mode === 'pan') { pan.x = drag.px + (e.clientX - drag.sx); pan.y = drag.py + (e.clientY - drag.sy); view(); return; }
  if (drag.mode === 'move') { const dx = snapV(p.x - drag.p.x), dy = snapV(p.y - drag.p.y); drag.moved = true; drag.orig.forEach(o => { const t = byId(o.id); Object.assign(t, clone(o)); translate(t, dx, dy); }); refreshObjs(); }
  if (drag.mode === 'scale') { const { b, anchor, h } = drag; let sx = (p.x - anchor.x) / ((h.includes('w') ? b.x : b.x + b.w) - anchor.x), sy = (p.y - anchor.y) / ((h.includes('n') ? b.y : b.y + b.h) - anchor.y); if (e.shiftKey) sx = sy = Math.max(sx, sy); drag.orig.forEach(o => { const t = byId(o.id); Object.assign(t, clone(o)); scaleObj(t, anchor, sx, sy); }); refreshObjs(); }
  if (drag.mode === 'create') { const o = drag.o, q = { x: snapV(p.x), y: snapV(p.y) }; if (o.type === 'line') { o.x2 = q.x; o.y2 = q.y; if (e.shiftKey) { const a = Math.round(Math.atan2(o.y2 - o.y1, o.x2 - o.x1) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); o.x2 = o.x1 + Math.cos(a) * L; o.y2 = o.y1 + Math.sin(a) * L; } } else { let w = q.x - drag.q.x, h = q.y - drag.q.y; if (e.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; } o.x = w < 0 ? drag.q.x + w : drag.q.x; o.y = h < 0 ? drag.q.y + h : drag.q.y; o.w = Math.abs(w); o.h = Math.abs(h); if (e.altKey && e.shiftKey === false) { o.x = drag.q.x - Math.abs(w); o.y = drag.q.y - Math.abs(h); o.w = Math.abs(w) * 2; o.h = Math.abs(h) * 2; } } refreshObjs(); }
  if (drag.mode === 'pencil') { const l = drag.o.nodes.at(-1); if (Math.hypot(p.x - l.x, p.y - l.y) > 2 / zoom) { drag.o.nodes.push({ x: p.x, y: p.y }); refreshObjs(); } }
  if (drag.mode === 'penhandle') { const n = drag.n; n.ox = p.x; n.oy = p.y; n.ix = 2 * n.x - p.x; n.iy = 2 * n.y - p.y; drawUI(); }
  if (drag.mode === 'node' || drag.mode === 'handle') { const o = byId(drag.id) || penPath; const n = o.nodes[drag.i], on = drag.orig.nodes[drag.i]; const dx = p.x - drag.p.x, dy = p.y - drag.p.y;
    if (drag.mode === 'node') { n.x = snapV(on.x + dx); n.y = snapV(on.y + dy); const rx = n.x - on.x, ry = n.y - on.y; if (on.ix != null) { n.ix = on.ix + rx; n.iy = on.iy + ry; } if (on.ox != null) { n.ox = on.ox + rx; n.oy = on.oy + ry; } }
    else { const s = drag.side; n[s + 'x'] = on[s + 'x'] + dx; n[s + 'y'] = on[s + 'y'] + dy; if (!e.altKey) { const o2 = s === 'i' ? 'o' : 'i'; if (n[o2 + 'x'] != null) { n[o2 + 'x'] = 2 * n.x - n[s + 'x']; n[o2 + 'y'] = 2 * n.y - n[s + 'y']; } } }
    refreshObjs(); drawUI(); }
  if (drag.mode === 'marquee') { const k = 1 / zoom; $('#ui', svg).innerHTML = `<rect x="${Math.min(p.x, drag.p.x)}" y="${Math.min(p.y, drag.p.y)}" width="${Math.abs(p.x - drag.p.x)}" height="${Math.abs(p.y - drag.p.y)}" fill="rgba(22,119,255,.08)" stroke="#1677ff" stroke-width="${k}"/>`; drag.q = p; }
});
addEventListener('pointerup', () => {
  if (!drag) return; const d = drag; drag = null;
  if (d.mode === 'move' && d.moved) api.commit('Verschieben'); if (d.mode === 'scale') api.commit('Skalieren'); if (d.mode === 'node' || d.mode === 'handle') { if (byId(d.id)) api.commit('Ankerpunkt'); }
  if (d.mode === 'create') { const o = d.o; if (o.type !== 'line' && (o.w < 2 || o.h < 2)) { o.w = o.h = 64; } if (o.type === 'line' && Math.hypot(o.x2 - o.x1, o.y2 - o.y1) < 2) { o.x2 = o.x1 + 64; } sel = new Set([o.id]); api.commit('Form'); setTool('select'); }
  if (d.mode === 'pencil') { const o = d.o; o.nodes = simplify(o.nodes, 1.2 / zoom); if (o.nodes.length < 2) doc.objs.pop(); else { smoothNodes(o.nodes); sel = new Set([o.id]); api.commit('Buntstift'); } }
  if (d.mode === 'marquee' && d.q) { const R = { x: Math.min(d.p.x, d.q.x), y: Math.min(d.p.y, d.q.y), x2: Math.max(d.p.x, d.q.x), y2: Math.max(d.p.y, d.q.y) }; doc.objs.forEach(o => { if (o.locked || o.hidden) return; const b = bboxOf(o); if (b.x < R.x2 && b.x + b.w > R.x && b.y < R.y2 && b.y + b.h > R.y) sel.add(o.id); }); }
  render();
});
function refreshObjs() { const g = []; $('#objs', svg).innerHTML = doc.objs.map(o => objSVG(o, 3, g, true)).join(''); const defs = svg.querySelector('defs:nth-of-type(' + (doc.showGrid ? 2 : 1) + ')'); if (defs) defs.innerHTML = g.join(''); drawUI(); }
function previewPen(p) { const pv = $('#penprev', svg); if (!pv || !penPath.nodes.length) return; const l = penPath.nodes.at(-1); pv.setAttribute('d', `M${l.x} ${l.y}${l.ox != null ? `C${l.ox} ${l.oy} ${p.x} ${p.y} ${p.x} ${p.y}` : `L${p.x} ${p.y}`}`); }
function finishPen() { if (penPath && penPath.nodes.length > 1) { if (penPath.closed && penPath.fill === 'none') penPath.fill = doc.lastFill || '#1677ff'; doc.objs.push(penPath); sel = new Set([penPath.id]); api.commit('Zeichenstift'); } penPath = null; render(); }
function simplify(pts, tol) { if (pts.length < 3) return pts; const d = (p, a, b) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / l; }; let m = 0, idx = 0; for (let i = 1; i < pts.length - 1; i++) { const v = d(pts[i], pts[0], pts.at(-1)); if (v > m) { m = v; idx = i; } } return m > tol ? [...simplify(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplify(pts.slice(idx), tol)] : [pts[0], pts.at(-1)]; }
function smoothNodes(n) { for (let i = 1; i < n.length - 1; i++) { const a = n[i - 1], b = n[i], c = n[i + 1]; const tx = (c.x - a.x) / 6, ty = (c.y - a.y) / 6; b.ix = b.x - tx; b.iy = b.y - ty; b.ox = b.x + tx; b.oy = b.y + ty; } }
function dbl(e) { const o = hitObj(e); if (o?.type === 'text') editText(o); else if (o?.type === 'path' && tool === 'direct' && e.target.dataset?.pt) { const [, i] = e.target.dataset.pt.split(':'); const n = o.nodes[+i]; if (n.ix != null || n.ox != null) { delete n.ix; delete n.iy; delete n.ox; delete n.oy; } else smoothNodes(o.nodes.slice(Math.max(0, i - 1), +i + 2)); api.commit('Ankerpunkt umwandeln'); render(); } }
async function textAt(p) { const t = await (await import('../../shared/core.js')).ask('Text', 'Inhalt', 'Abc'); if (!t) return; const o = { id: uid(), type: 'text', x: p.x, y: p.y, text: t, size: 48, weight: 700, fill: doc.lastFill || '#1c1c1f', stroke: '', sw: 0 }; doc.objs.push(o); sel = new Set([o.id]); api.commit('Text'); setTool('select'); }
async function editText(o) { const t = await (await import('../../shared/core.js')).ask('Text bearbeiten', 'Inhalt', o.text); if (t == null) return; o.text = t; api.commit('Text'); render(); }
// ---------- Ebenen und Inspektor ----------
function layers() {
  const el = $('#layers'); if (!el) return; const name = o => o.name || { rect: 'Rechteck', ellipse: 'Ellipse', poly: o.star ? 'Stern' : 'Polygon', line: 'Linie', path: 'Pfad', text: `Text „${o.text?.slice(0, 12)}“`, group: 'Gruppe' }[o.type];
  el.innerHTML = `<h3>Ebenen <span class="mute">${doc.objs.length}</span></h3><div class="lyr">${[...doc.objs].reverse().map(o => `<div class="ly${sel.has(o.id) ? ' on' : ''}" data-l="${o.id}" draggable="true"><span class="sw" style="background:${o.grad ? `linear-gradient(${o.grad.a},${o.grad.b})` : o.fill && o.fill !== 'none' ? o.fill : 'transparent'};border-color:${o.stroke || 'var(--line)'}"></span><span class="nm">${esc(name(o))}</span><button class="tb mini" data-vis="${o.id}" title="Ausblenden (Strg+3)">${o.hidden ? '○' : '●'}</button><button class="tb mini" data-lock="${o.id}" title="Sperren (Strg+2)">${o.locked ? '🔒︎' : '·'}</button></div>`).join('')}</div>
    <h3>Zeichenfläche</h3><div class="field"><label>Breite</label><input type="number" id="aw" value="${doc.w}"></div><div class="field"><label>Höhe</label><input type="number" id="ah" value="${doc.h}"></div><div class="field"><label>Hintergrund</label><select id="abg"><option value="none">Transparent</option><option value="#ffffff">Weiß</option><option value="#1c1c1f">Dunkel</option></select></div><div class="field"><label>Raster</label><input type="number" id="ag" value="${doc.grid}" min="1"></div><div class="field"><label>Anzeigen</label><input type="checkbox" id="asg" ${doc.showGrid ? 'checked' : ''}></div><div class="field"><label>Einrasten</label><input type="checkbox" id="asn" ${doc.snap ? 'checked' : ''}></div>`;
  $('#abg').value = ['none', '#ffffff', '#1c1c1f'].includes(doc.bg) ? doc.bg : 'none';
  $$('[data-l]', el).forEach(r => { r.onclick = e => { if (e.target.closest('button')) return; if (e.shiftKey) sel.has(r.dataset.l) ? sel.delete(r.dataset.l) : sel.add(r.dataset.l); else sel = new Set([r.dataset.l]); render(); }; r.ondblclick = async () => { const o = byId(r.dataset.l); const n = await (await import('../../shared/core.js')).ask('Ebene umbenennen', 'Name', o.name || ''); if (n != null) { o.name = n; api.commit('Umbenennen'); render(); } }; r.ondragstart = e => e.dataTransfer.setData('text/l', r.dataset.l); r.ondragover = e => e.preventDefault(); r.ondrop = e => { e.preventDefault(); const from = doc.objs.findIndex(o => o.id === e.dataTransfer.getData('text/l')), to = doc.objs.findIndex(o => o.id === r.dataset.l); if (from < 0 || from === to) return; const [o] = doc.objs.splice(from, 1); doc.objs.splice(to, 0, o); api.commit('Reihenfolge'); render(); }; });
  $$('[data-vis]', el).forEach(b => b.onclick = () => { const o = byId(b.dataset.vis); o.hidden = !o.hidden; api.commit('Sichtbarkeit'); render(); }); $$('[data-lock]', el).forEach(b => b.onclick = () => { const o = byId(b.dataset.lock); o.locked = !o.locked; sel.delete(o.id); api.commit('Sperren'); render(); });
  const ch = (id, f) => $(id).onchange = e => { f(e.target.type === 'checkbox' ? e.target.checked : e.target.value); api.commit('Zeichenfläche'); render(); view(); };
  ch('#aw', v => doc.w = Math.max(1, +v)); ch('#ah', v => doc.h = Math.max(1, +v)); ch('#abg', v => doc.bg = v); ch('#ag', v => doc.grid = Math.max(1, +v)); ch('#asg', v => doc.showGrid = v); ch('#asn', v => doc.snap = v);
}
function inspector() {
  const el = $('#insp'); if (!el) return; const items = [...sel].map(byId).filter(Boolean);
  if (!items.length) { el.innerHTML = `<h3>Werkzeuge</h3><p class="mute" style="margin:0 4px 8px">Mit Umschalt ziehen: proportional. Mit Alt ziehen: von der Mitte (Formen) oder Kopie (Auswahl). Zeichenstift: klicken für Ecken, ziehen für Kurven, auf den Startpunkt klicken schließt, Enter beendet. Direktauswahl: Doppelklick auf einen Ankerpunkt wandelt Ecke und Kurve.</p><h3>Neue Objekte</h3><div class="field"><label>Füllung</label><input type="color" id="nf" value="${doc.lastFill || '#1677ff'}"></div><div class="field"><label>Kontur</label><input type="color" id="ns" value="${doc.lastStroke || '#1c1c1f'}"></div>`; $('#nf').onchange = e => { doc.lastFill = e.target.value; }; $('#ns').onchange = e => { doc.lastStroke = e.target.value; }; return; }
  const o = items[0]; const b = bboxOf(o); const F = (l, h) => `<div class="field"><label>${l}</label>${h}</div>`;
  el.innerHTML = `<h3>${items.length > 1 ? `${items.length} Objekte` : 'Objekt'}</h3>
    ${items.length === 1 ? `<div class="xywh">${['x', 'y', 'w', 'h'].map(k => `<label>${k.toUpperCase()}<input type="number" step="any" data-b="${k}" value="${r2(b[k])}"></label>`).join('')}</div>` : ''}
    ${F('Drehung', `<input type="number" id="rot" value="${o.rot || 0}" step="1">`)}
    ${o.type === 'rect' ? F('Ecken', `<input type="number" id="rx" value="${o.rx || 0}" min="0">`) : ''}${o.type === 'poly' ? F('Ecken/Zacken', `<input type="number" id="sides" value="${o.sides}" min="3" max="40">`) + F('Stern', `<input type="checkbox" id="star" ${o.star ? 'checked' : ''}>`) + F('Innenradius', `<input type="range" id="inner" min=".1" max=".95" step=".01" value="${o.inner || .45}">`) : ''}
    ${o.type === 'text' ? F('Text', `<input id="txt" value="${esc(o.text)}">`) + F('Größe', `<input type="number" id="tsz" value="${r2(o.size)}">`) + F('Schrift', `<select id="tfont"><option value="system-ui, sans-serif">System</option><option value="Georgia, serif">Serif</option><option value="ui-monospace, monospace">Mono</option></select>`) + F('Stärke', `<select id="tw"><option>400</option><option>600</option><option>700</option><option>900</option></select>`) : ''}
    <h3>Aussehen</h3>${F('Füllung', `<input type="color" id="fill" value="${/^#/.test(o.fill) ? o.fill : '#ffffff'}"><button class="tb mini" id="nofill" title="Ohne Füllung">⌀</button>`)}
    ${F('Verlauf', `<select id="grad"><option value="">Keiner</option><option value="v">Vertikal</option><option value="h">Horizontal</option></select>`)}${o.grad ? F('Verlauf bis', `<input type="color" id="gb" value="${o.grad.b}">`) : ''}
    ${F('Kontur', `<input type="color" id="stroke" value="${/^#/.test(o.stroke) ? o.stroke : '#1c1c1f'}"><button class="tb mini" id="nostroke" title="Ohne Kontur">⌀</button>`)}${F('Konturstärke', `<input type="number" id="sw" value="${o.sw || 0}" min="0" step=".5">`)}${F('Enden', `<select id="cap"><option value="">Eckig</option><option value="round">Rund</option></select>`)}${F('Deckkraft', `<input type="range" id="op" min="0" max="1" step=".01" value="${o.opacity ?? 1}">`)}${o.type === 'path' ? F('Füllregel', `<select id="rule"><option value="">Nonzero</option><option value="evenodd">Evenodd (Löcher)</option></select>`) : ''}
    <h3>Ausrichten</h3><div class="al">${[['l', '⇤'], ['ch', '↔'], ['r', '⇥'], ['t', '⤒'], ['cv', '↕'], ['b', '⤓']].map(([k, s]) => `<button class="tb" data-al="${k}" title="${{ l: 'Links', ch: 'Horizontal mittig', r: 'Rechts', t: 'Oben', cv: 'Vertikal mittig', b: 'Unten' }[k]}">${s}</button>`).join('')}</div><p class="mute" style="margin:2px 4px">${items.length > 1 ? 'An Auswahl' : 'An Zeichenfläche'}</p>
    <div class="g2"><button class="os-btn" data-op="group">Gruppieren</button><button class="os-btn" data-op="ungroup">Aufheben</button><button class="os-btn" data-op="front">Nach vorn</button><button class="os-btn" data-op="back">Nach hinten</button><button class="os-btn" data-op="dup">Duplizieren</button><button class="os-btn" data-op="toPath">In Pfad wandeln</button><button class="os-btn" data-op="del" style="color:var(--danger)">Löschen</button></div>`;
  const all = (f, label = 'Stil') => { items.forEach(f); api.commit(label); render(); };
  $$('[data-b]', el).forEach(i => i.onchange = () => { const nb = { ...b, [i.dataset.b]: +i.value }; if (i.dataset.b === 'x' || i.dataset.b === 'y') translate(o, nb.x - b.x, nb.y - b.y); else scaleObj(o, b, nb.w / (b.w || 1), nb.h / (b.h || 1)); api.commit('Größe'); render(); });
  const on = (id, f, lab) => { const x = $(id, el); if (x) x.onchange = e => all(t => f(t, e.target.type === 'checkbox' ? e.target.checked : e.target.value), lab); };
  on('#rot', (t, v) => t.rot = +v, 'Drehen'); on('#rx', (t, v) => t.type === 'rect' && (t.rx = +v), 'Ecken'); on('#sides', (t, v) => t.sides = +v); on('#star', (t, v) => t.star = v); on('#inner', (t, v) => t.inner = +v);
  on('#txt', (t, v) => t.type === 'text' && (t.text = v), 'Text'); on('#tsz', (t, v) => t.size && (t.size = +v)); on('#tw', (t, v) => t.weight = +v); on('#tfont', (t, v) => t.font = v);
  on('#fill', (t, v) => { t.fill = v; doc.lastFill = v; }, 'Füllung'); on('#stroke', (t, v) => { t.stroke = v; if (!t.sw) t.sw = 2; doc.lastStroke = v; }, 'Kontur'); on('#sw', (t, v) => t.sw = +v); on('#cap', (t, v) => t.cap = v); on('#op', (t, v) => t.opacity = +v, 'Deckkraft'); on('#rule', (t, v) => t.rule = v);
  on('#grad', (t, v) => t.grad = v ? { dir: v, a: /^#/.test(t.fill) ? t.fill : '#1677ff', b: t.grad?.b || '#13b8a6' } : null, 'Verlauf'); on('#gb', (t, v) => t.grad && (t.grad.b = v), 'Verlauf');
  $('#nofill', el).onclick = () => all(t => { t.fill = 'none'; t.grad = null; }, 'Füllung'); $('#nostroke', el).onclick = () => all(t => { t.stroke = ''; t.sw = 0; }, 'Kontur');
  if ($('#tw', el)) { $('#tw', el).value = String(o.weight || 600); $('#tfont', el).value = o.font || 'system-ui, sans-serif'; } if ($('#cap', el)) $('#cap', el).value = o.cap || ''; if ($('#grad', el)) $('#grad', el).value = o.grad?.dir || ''; if ($('#rule', el)) $('#rule', el).value = o.rule || '';
  $$('[data-al]', el).forEach(bt => bt.onclick = () => align(bt.dataset.al)); $$('[data-op]', el).forEach(bt => bt.onclick = () => ops[bt.dataset.op]());
}
function align(k) { const items = [...sel].map(byId).filter(o => !o.locked); const ref = items.length > 1 ? (() => { const bs = items.map(bboxOf); const x = Math.min(...bs.map(q => q.x)), y = Math.min(...bs.map(q => q.y)); return { x, y, w: Math.max(...bs.map(q => q.x + q.w)) - x, h: Math.max(...bs.map(q => q.y + q.h)) - y }; })() : { x: 0, y: 0, w: doc.w, h: doc.h };
  items.forEach(o => { const b = bboxOf(o); const dx = k === 'l' ? ref.x - b.x : k === 'r' ? ref.x + ref.w - b.x - b.w : k === 'ch' ? ref.x + ref.w / 2 - b.x - b.w / 2 : 0; const dy = k === 't' ? ref.y - b.y : k === 'b' ? ref.y + ref.h - b.y - b.h : k === 'cv' ? ref.y + ref.h / 2 - b.y - b.h / 2 : 0; translate(o, dx, dy); }); api.commit('Ausrichten'); render(); }
function toPathObj(o) { if (o.type === 'path') return o; let nodes, closed = true; if (o.type === 'rect') nodes = [{ x: o.x, y: o.y }, { x: o.x + o.w, y: o.y }, { x: o.x + o.w, y: o.y + o.h }, { x: o.x, y: o.y + o.h }]; else if (o.type === 'poly') nodes = polyNodes(o); else if (o.type === 'line') { nodes = [{ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }]; closed = false; } else if (o.type === 'ellipse') { const k = .5523, cx = o.x + o.w / 2, cy = o.y + o.h / 2, rx = o.w / 2, ry = o.h / 2; nodes = [{ x: cx, y: cy - ry, ix: cx - rx * k, iy: cy - ry, ox: cx + rx * k, oy: cy - ry }, { x: cx + rx, y: cy, ix: cx + rx, iy: cy - ry * k, ox: cx + rx, oy: cy + ry * k }, { x: cx, y: cy + ry, ix: cx + rx * k, iy: cy + ry, ox: cx - rx * k, oy: cy + ry }, { x: cx - rx, y: cy, ix: cx - rx, iy: cy + ry * k, ox: cx - rx, oy: cy - ry * k }]; } else return o; return { id: o.id, type: 'path', nodes, closed, fill: o.fill, stroke: o.stroke, sw: o.sw, opacity: o.opacity, grad: o.grad, cap: o.cap, name: o.name }; }
const ops = {
  del: () => { doc.objs = doc.objs.filter(o => !sel.has(o.id) || o.locked); sel.clear(); api.commit('Löschen'); render(); },
  dup: () => { const c = [...sel].map(id => { const x = clone(byId(id)); x.id = uid(); translate(x, 10, 10); return x; }); doc.objs.push(...c); sel = new Set(c.map(x => x.id)); api.commit('Duplizieren'); render(); },
  group: () => { const items = doc.objs.filter(o => sel.has(o.id)); if (items.length < 2) return; const g = { id: uid(), type: 'group', children: items }; const i = doc.objs.indexOf(items.at(-1)); doc.objs = doc.objs.filter(o => !sel.has(o.id)); doc.objs.splice(Math.min(i, doc.objs.length), 0, g); sel = new Set([g.id]); api.commit('Gruppieren'); render(); },
  ungroup: () => { const out = []; doc.objs = doc.objs.flatMap(o => sel.has(o.id) && o.type === 'group' ? (out.push(...o.children), o.children) : [o]); sel = new Set(out.map(o => o.id)); api.commit('Gruppierung aufheben'); render(); },
  front: () => { const s = doc.objs.filter(o => sel.has(o.id)); doc.objs = [...doc.objs.filter(o => !sel.has(o.id)), ...s]; api.commit('In den Vordergrund'); render(); },
  back: () => { const s = doc.objs.filter(o => sel.has(o.id)); doc.objs = [...s, ...doc.objs.filter(o => !sel.has(o.id))]; api.commit('In den Hintergrund'); render(); },
  forward: () => { for (let i = doc.objs.length - 2; i >= 0; i--) if (sel.has(doc.objs[i].id) && !sel.has(doc.objs[i + 1].id)) [doc.objs[i], doc.objs[i + 1]] = [doc.objs[i + 1], doc.objs[i]]; api.commit('Nach vorn'); render(); },
  backward: () => { for (let i = 1; i < doc.objs.length; i++) if (sel.has(doc.objs[i].id) && !sel.has(doc.objs[i - 1].id)) [doc.objs[i], doc.objs[i - 1]] = [doc.objs[i - 1], doc.objs[i]]; api.commit('Nach hinten'); render(); },
  flipH: () => { [...sel].map(byId).forEach(o => { const b = bboxOf(o); scaleObj(o, { x: b.x + b.w / 2, y: b.y }, -1, 1); }); api.commit('Spiegeln'); render(); },
  flipV: () => { [...sel].map(byId).forEach(o => { const b = bboxOf(o); scaleObj(o, { x: b.x, y: b.y + b.h / 2 }, 1, -1); }); api.commit('Spiegeln'); render(); },
  toPath: () => { doc.objs = doc.objs.map(o => sel.has(o.id) ? toPathObj(o) : o); api.commit('In Pfad umwandeln'); setTool('direct'); },
  compound: () => { const items = doc.objs.filter(o => sel.has(o.id) && o.type !== 'group' && o.type !== 'text').map(toPathObj); if (items.length < 2) return toast('Mindestens zwei Formen auswählen'); const d = items.map(p => nodesD(p.nodes, p.closed)).join(''); const c = { id: uid(), type: 'path', d, m: [1, 1, 0, 0], nodes: items.flatMap(p => p.nodes), closed: true, fill: items[0].fill, stroke: items[0].stroke, sw: items[0].sw, rule: 'evenodd', name: 'Zusammengesetzter Pfad' }; const i = doc.objs.findIndex(o => sel.has(o.id)); doc.objs = doc.objs.filter(o => !sel.has(o.id)); doc.objs.splice(i, 0, c); sel = new Set([c.id]); api.commit('Zusammengesetzter Pfad'); render(); toast('Zusammengesetzter Pfad (Evenodd: Überlappungen werden ausgestanzt)'); },
  outline: () => { [...sel].map(byId).forEach(o => { if (o.stroke && o.sw) { o.fill = o.stroke; o.stroke = ''; o.sw = 0; } }); api.commit('Kontur umwandeln'); render(); },
};
function key(e) {
  if (!document.body.dataset.doc || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('.os-dlg')) return; const k = e.key;
  if (k === 'Enter' && penPath) { e.preventDefault(); return finishPen(); } if (k === 'Escape') { if (penPath) return finishPen(); sel.clear(); return render(); }
  if (mod(e)) { const m = { g: () => e.shiftKey ? ops.ungroup() : ops.group(), d: ops.dup, ']': () => e.shiftKey ? ops.front() : ops.forward(), '[': () => e.shiftKey ? ops.back() : ops.backward(), 8: ops.compound, 2: () => { e.altKey ? doc.objs.forEach(o => o.locked = false) : [...sel].forEach(id => { byId(id).locked = true; sel.delete(id); }); api.commit('Sperren'); render(); }, 3: () => { e.altKey ? doc.objs.forEach(o => o.hidden = false) : [...sel].forEach(id => byId(id).hidden = true); api.commit('Ausblenden'); render(); }, a: () => { sel = new Set(doc.objs.filter(o => !o.locked && !o.hidden).map(o => o.id)); render(); }, 1: () => setZoom(1), 0: fit, '+': () => setZoom(zoom * 1.25), '=': () => setZoom(zoom * 1.25), '-': () => setZoom(zoom / 1.25) }; const f = m[k.toLowerCase()] || (e.code === 'Digit8' && m[8]) || (e.code === 'Digit2' && m[2]) || (e.code === 'Digit3' && m[3]); if (f) { e.preventDefault(); f(); } return; }
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); return ops.del(); }
  if (k.startsWith('Arrow') && sel.size) { e.preventDefault(); const d = e.shiftKey ? 10 : 1; const [dx, dy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[k]; [...sel].map(byId).forEach(o => translate(o, dx, dy)); api.commit('Verschieben'); return render(); }
  if (e.shiftKey && k.toLowerCase() === 'l') return setTool('poly');
  const map = { v: 'select', a: 'direct', p: 'pen', n: 'pencil', m: 'rect', l: 'ellipse', '\\': 'line', t: 'text', i: 'eyedrop', h: 'hand' }; if (map[k.toLowerCase()] && !e.altKey) setTool(map[k.toLowerCase()]);
  if (k.toLowerCase() === 'r' && sel.size) { [...sel].map(byId).forEach(o => o.rot = ((o.rot || 0) + (e.shiftKey ? -15 : 15)) % 360); api.commit('Drehen'); render(); }
}
// ---------- Import/Export ----------
function importSVG(text) {
  const d = new DOMParser().parseFromString(text, 'image/svg+xml'); const root = d.querySelector('svg'); if (!root) throw new Error('Keine SVG-Datei');
  const vb = (root.getAttribute('viewBox') || `0 0 ${parseFloat(root.getAttribute('width')) || 512} ${parseFloat(root.getAttribute('height')) || 512}`).split(/[\s,]+/).map(Number);
  const objs = []; const n = (el, a) => parseFloat(el.getAttribute(a)) || 0; const st = el => { const sty = (el.getAttribute('style') || '').split(';').reduce((m, kv) => { const [k, v] = kv.split(':').map(s => s?.trim()); if (k) m[k] = v; return m; }, {}); const g = (a, def) => sty[a] ?? el.getAttribute(a) ?? el.closest('[' + a + ']')?.getAttribute(a) ?? def; let fill = g('fill', '#000'); if (/^url/.test(fill)) fill = '#888888'; return { fill: fill === 'currentColor' ? '#1c1c1f' : fill, stroke: g('stroke', '') === 'none' ? '' : g('stroke', ''), sw: parseFloat(g('stroke-width', 0)) || (g('stroke', '') && g('stroke', '') !== 'none' ? 1 : 0), opacity: parseFloat(g('opacity', 1)), cap: g('stroke-linecap', ''), rule: g('fill-rule', '') }; };
  const walk = node => [...node.children].forEach(el => { const t = el.tagName.toLowerCase(); const base = { id: uid(), ...st(el) };
    if (t === 'g' || t === 'a') walk(el);
    else if (t === 'rect') objs.push({ ...base, type: 'rect', x: n(el, 'x'), y: n(el, 'y'), w: n(el, 'width'), h: n(el, 'height'), rx: n(el, 'rx') });
    else if (t === 'circle') objs.push({ ...base, type: 'ellipse', x: n(el, 'cx') - n(el, 'r'), y: n(el, 'cy') - n(el, 'r'), w: n(el, 'r') * 2, h: n(el, 'r') * 2 });
    else if (t === 'ellipse') objs.push({ ...base, type: 'ellipse', x: n(el, 'cx') - n(el, 'rx'), y: n(el, 'cy') - n(el, 'ry'), w: n(el, 'rx') * 2, h: n(el, 'ry') * 2 });
    else if (t === 'line') objs.push({ ...base, type: 'line', x1: n(el, 'x1'), y1: n(el, 'y1'), x2: n(el, 'x2'), y2: n(el, 'y2'), fill: 'none' });
    else if (t === 'polygon' || t === 'polyline') { const p = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); const nodes = []; for (let i = 0; i + 1 < p.length; i += 2) nodes.push({ x: p[i], y: p[i + 1] }); objs.push({ ...base, type: 'path', nodes, closed: t === 'polygon' }); }
    else if (t === 'path') { const dd = el.getAttribute('d') || ''; const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); tmp.style.cssText = 'position:fixed;left:-9999px'; tmp.innerHTML = `<path d="${esc(dd)}"/>`; document.body.appendChild(tmp); const bb = tmp.firstChild.getBBox(); tmp.remove(); objs.push({ ...base, type: 'path', d: dd, m: [1, 1, 0, 0], nodes: [{ x: bb.x, y: bb.y }, { x: bb.x + bb.width, y: bb.y + bb.height }], closed: true, name: 'Pfad (importiert)' }); }
    else if (t === 'text') objs.push({ ...base, type: 'text', x: n(el, 'x'), y: n(el, 'y'), text: el.textContent, size: parseFloat(el.getAttribute('font-size')) || 16 }); });
  walk(root); objs.forEach(o => translate(o, -vb[0], -vb[1]));
  return { w: vb[2], h: vb[3], bg: 'none', grid: 8, showGrid: true, snap: false, objs };
}
async function toPNG(size) { const s = exportSVG({ responsive: true }); return new Promise((res, rej) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); const k = size / Math.max(doc.w, doc.h); c.width = Math.round(doc.w * k); c.height = Math.round(doc.h * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(res, 'image/png'); }; im.onerror = rej; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.replace('<svg ', `<svg width="${doc.w}" height="${doc.h}" `)); }); }
async function svgDialog() {
  return dialog({ title: 'SVG-Optionen', body: `<div class="field"><label>Dezimalstellen</label><select id="dec">${[1, 2, 3, 4, 5, 6, 7].map(n => `<option${n === 2 ? ' selected' : ''}>${n}</option>`).join('')}</select></div><div class="field"><label>Minimieren</label><input type="checkbox" id="min"></div><div class="field"><label>Responsiv</label><input type="checkbox" id="resp"></div><p class="mute">Responsiv lässt Breite und Höhe weg (nur viewBox). Die Projektdatei (.json) bleibt die Arbeitsgrundlage. SVG später neu exportieren statt wieder öffnen.</p>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'Exportieren', pri: true, value: d => ({ dec: +$('#dec', d).value, minify: $('#min', d).checked, responsive: $('#resp', d).checked }) }] });
}
const SAMPLE = () => ({ w: 512, h: 512, bg: 'none', grid: 16, showGrid: true, snap: true, lastFill: '#1677ff', objs: [
  { id: uid(), name: 'Hintergrund', type: 'rect', x: 48, y: 48, w: 416, h: 416, rx: 96, fill: '#1677ff', grad: { dir: 'v', a: '#4f9dff', b: '#1450d6' }, stroke: '', sw: 0, opacity: 1 },
  { id: uid(), name: 'Wolke', type: 'path', closed: true, fill: '#ffffff', stroke: '', sw: 0, opacity: 1, nodes: [{ x: 160, y: 336 }, { x: 352, y: 336, ix: 256, iy: 336 }, { x: 384, y: 272, ix: 384, iy: 312, ox: 384, oy: 240 }, { x: 320, y: 224, ix: 352, iy: 216 }, { x: 240, y: 176, ix: 312, iy: 176, ox: 192, oy: 176 }, { x: 176, y: 240, ix: 176, iy: 208, ox: 136, oy: 240 }, { x: 128, y: 288, ix: 128, iy: 264, ox: 128, oy: 320 }] },
  { id: uid(), name: 'Pfeil', type: 'path', closed: false, fill: 'none', stroke: '#1450d6', sw: 22, cap: 'round', opacity: 1, nodes: [{ x: 256, y: 312 }, { x: 256, y: 232 }] },
  { id: uid(), name: 'Pfeilspitze', type: 'path', closed: false, fill: 'none', stroke: '#1450d6', sw: 22, cap: 'round', opacity: 1, nodes: [{ x: 220, y: 264 }, { x: 256, y: 228 }, { x: 292, y: 264 }] },
] });

// ---------- Menüband ----------
const selObjs = () => [...sel].map(byId).filter(Boolean);
function objRings(o) { if (o.type === 'text' || o.type === 'group') return null; if (o.d) { const rr = G.flattenD(o.d); const m = o.m || [1, 1, 0, 0]; return { rings: rr.map(r => ({ ...r, pts: r.pts.map(p => [p[0] * m[0] + m[2], p[1] * m[1] + m[3]]) })), rule: 'evenodd' }; } const p = toPathObj(o); if (!p.nodes) return null; return { rings: [{ pts: G.flattenNodes(p.nodes, p.closed !== false), closed: p.closed !== false }], rule: 'evenodd' }; }
function putRings(rings, like) { const d = G.ringsToD(rings); const o = { id: uid(), type: 'path', d, m: [1, 1, 0, 0], fill: like.fill && like.fill !== 'none' ? like.fill : (doc.lastFill || '#1677ff'), stroke: like.stroke || '', sw: like.sw || 0, rule: 'evenodd' }; return o; }
function pathfinder(op) {
  const items = doc.objs.filter(o => sel.has(o.id)); if (items.length < 2) return toast('Mindestens zwei Formen auswählen'); const shp = items.map(objRings); if (shp.some(x => !x)) return toast('Text und Gruppen vorher in Pfade umwandeln');
  let acc = shp[0]; for (let i = 1; i < shp.length; i++) acc = G.boolOp(acc, op === 'subtract' && i > 1 ? G.boolOp(shp[1], shp[i], 'union') : shp[i], op === 'subtract' && i > 1 ? 'subtract' : op);
  if (op === 'subtract' && shp.length > 2) { let rest = shp[1]; for (let i = 2; i < shp.length; i++) rest = G.boolOp(rest, shp[i], 'union'); acc = G.boolOp(shp[0], rest, 'subtract'); }
  if (!acc.rings.length) return toast('Ergebnis ist leer');
  const o = putRings(acc.rings, items[0]); const idx = doc.objs.indexOf(items[0]); doc.objs = doc.objs.filter(x => !sel.has(x.id)); doc.objs.splice(Math.min(idx, doc.objs.length), 0, o); sel = new Set([o.id]); api.commit('Pathfinder'); render();
}
function ringsOp(label, fn) { const items = selObjs().filter(o => o.type !== 'group' && o.type !== 'text'); if (!items.length) return toast('Zuerst Formen auswählen'); const out = []; items.forEach(it => { const s = objRings(it); if (!s) return; const r = fn(s.rings, it); if (!r?.length) return; const n = putRings(r, label === 'Konturlinie' ? { fill: it.stroke || '#1c1c1f' } : it); out.push([it, n]); }); if (!out.length) return toast('Nichts zu tun'); out.forEach(([it, n]) => { if (label === 'Konturlinie') doc.objs.splice(doc.objs.indexOf(it) + 1, 0, n); else doc.objs[doc.objs.indexOf(it)] = n; }); sel = new Set(out.map(([, n]) => n.id)); api.commit(label); render(); }
const offsetBy = d => ringsOp('Versatz', rs => G.offsetRings(rs, d));
const outlineStroke = () => ringsOp('Konturlinie', (rs, it) => it.sw ? G.strokeToRings(rs, it.sw, it.cap || '', it.cap === 'round' ? 'round' : '') : null);
const simplifyAll = tol => ringsOp('Vereinfachen', rs => rs.map(r => ({ ...r, pts: G.dp(r.pts, tol, r.closed !== false) })).filter(r => r.pts.length > 2));
function pathNodesOp(label, fn) { const ps = selObjs().filter(o => o.type === 'path' && o.nodes); if (!ps.length) return toast('Einen Pfad mit Ankerpunkten auswählen (nicht importierte Pfade)'); ps.forEach(fn); api.commit(label); render(); }
const closePath = on => pathNodesOp(on ? 'Pfad schließen' : 'Pfad öffnen', p => { p.closed = on; });
const addPoints = () => pathNodesOp('Punkte hinzufügen', p => { p.nodes = G.addMidNodes(p.nodes, p.closed); });
const smoothPath = () => pathNodesOp('Glätten', p => { const pts = p.nodes.map(n => [n.x, n.y]); p.nodes = G.smoothNodesFromPts(pts, p.closed); });
const reversePath = () => pathNodesOp('Pfadrichtung umkehren', p => { p.nodes.reverse(); p.nodes.forEach(n => { [n.ix, n.ox] = [n.ox, n.ix]; [n.iy, n.oy] = [n.oy, n.iy]; }); });
function addShapeG(kind) { const cx = doc.w / 2, cy = doc.h / 2, R = Math.min(doc.w, doc.h) * .3; const fill = doc.lastFill || '#1677ff'; let o;
  if (kind === 'heart') o = { id: uid(), type: 'path', nodes: G.heartNodes(cx, cy, R * .9), closed: true, fill, stroke: '', sw: 0 };
  else { const s = { hex: () => G.regular(cx, cy, R, 6), tri: () => G.regular(cx, cy, R, 3), penta: () => G.regular(cx, cy, R, 5), okta: () => G.regular(cx, cy, R, 8), gear: () => G.gear(cx, cy, R, 10), spiral: () => G.spiral(cx, cy, R, 3), wave: () => G.wave(cx - R, cy, R * 2, R * .3, 3), arrow: () => G.arrowShape(cx - R, cy - R * .6, R * 2, R * 1.2), bolt: () => G.bolt(cx - R * .6, cy - R, R * 1.2, R * 2) }[kind](); const d = G.ringsToD([{ pts: s.pts, closed: s.closed }]); o = { id: uid(), type: 'path', d, m: [1, 1, 0, 0], fill: s.closed ? fill : 'none', stroke: s.closed ? '' : fill, sw: s.closed ? 0 : 8, cap: 'round', rule: 'evenodd' }; }
  doc.objs.push(o); sel = new Set([o.id]); api.commit('Form'); render(); }
function addRect(rx) { const R = Math.min(doc.w, doc.h) * .5; const o = { id: uid(), type: 'rect', x: doc.w / 2 - R / 2, y: doc.h / 2 - R / 2, w: R, h: R, rx: rx || 0, fill: doc.lastFill || '#1677ff', stroke: '', sw: 0 }; doc.objs.push(o); sel = new Set([o.id]); api.commit('Form'); render(); }
function setO(k, v, label = 'Format') { const os = selObjs().filter(o => !o.locked); if (!os.length) return toast('Zuerst ein Objekt auswählen'); os.forEach(o => { if (v === undefined || v === '') delete o[k]; else o[k] = v; }); api.commit(label); render(); }
function colorAdj(opt, label) { const os = selObjs(); if (!os.length) return toast('Zuerst ein Objekt auswählen'); const walk = o => { if (o.type === 'group') o.children.forEach(walk); else { if (o.fill && o.fill !== 'none') o.fill = G.adjustHex(o.fill, opt); if (o.stroke) o.stroke = G.adjustHex(o.stroke, opt); if (o.grad) { o.grad.a = G.adjustHex(o.grad.a, opt); o.grad.b = G.adjustHex(o.grad.b, opt); } } }; os.forEach(walk); api.commit(label); render(); }
function gradient(dir) { const os = selObjs().filter(o => o.type !== 'text'); if (!os.length) return toast('Zuerst ein Objekt auswählen'); os.forEach(o => { if (dir === 'none') delete o.grad; else o.grad = { dir, a: G.isHex(o.fill) ? o.fill : '#1677ff', b: G.isHex(o.fill) ? G.adjustHex(o.fill, { dl: -.25, dh: 30 }) : '#7048e8' }; }); api.commit('Verlauf'); render(); }
function distribute(k) { align(k); }
function selectAllO() { sel = new Set(doc.objs.map(o => o.id)); render(); }
function invertSelO() { sel = new Set(doc.objs.filter(o => !sel.has(o.id)).map(o => o.id)); render(); }
function lockSel(on) { selObjs().forEach(o => o.locked = on); api.commit(on ? 'Sperren' : 'Entsperren'); render(); }
function hideSel(on) { selObjs().forEach(o => o.hidden = on); if (on) sel.clear(); api.commit(on ? 'Ausblenden' : 'Einblenden'); render(); }
function showAllO() { doc.objs.forEach(o => delete o.hidden); api.commit('Alles einblenden'); render(); }
function rotateSel(d) { selObjs().forEach(o => o.rot = ((o.rot || 0) + d) % 360); api.commit('Drehen'); render(); }
function scaleSel(f) { selObjs().forEach(o => { const b = bboxOf(o); scaleObj(o, { x: b.x + b.w / 2, y: b.y + b.h / 2 }, f, f); }); api.commit('Skalieren'); render(); }
function centerSel() { selObjs().forEach(o => { const b = bboxOf(o); translate(o, doc.w / 2 - (b.x + b.w / 2), doc.h / 2 - (b.y + b.h / 2)); }); api.commit('Zentrieren'); render(); }
function fitSelToCanvas() { const os = selObjs(); if (!os.length) return; const bs = os.map(bboxOf); const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y)), X = Math.max(...bs.map(b => b.x + b.w)), Y = Math.max(...bs.map(b => b.y + b.h)); const k = Math.min((doc.w * .9) / (X - x || 1), (doc.h * .9) / (Y - y || 1)); os.forEach(o => scaleObj(o, { x, y }, k, k)); centerSel(); }
function nudgeO(dx, dy) { selObjs().filter(o => !o.locked).forEach(o => translate(o, dx, dy)); api.commit('Verschieben'); render(); }
function previewSizes() { const s = exportSVG({ responsive: true }); const u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); dialog({ title: 'Pixelvorschau', body: `<div style="display:flex;gap:18px;align-items:flex-end;padding:12px;background:#fff;border-radius:8px">${[16, 24, 32, 48, 64, 128].map(n => `<figure style="margin:0;text-align:center;color:#555;font:11px system-ui"><img src="${u}" width="${n}" height="${n}" style="image-rendering:auto"><figcaption>${n}</figcaption></figure>`).join('')}</div><div style="display:flex;gap:18px;padding:12px;background:#1d1f24;border-radius:8px;margin-top:10px">${[16, 24, 32, 48].map(n => `<img src="${u}" width="${n}" height="${n}">`).join('')}</div>` }); }
async function copySVG() { try { await navigator.clipboard.writeText(exportSVG({ responsive: true })); toast('SVG in der Zwischenablage'); } catch { toast('Zwischenablage nicht erlaubt'); } }
async function copySelSVG() { const os = selObjs(); if (!os.length) return toast('Zuerst Objekte auswählen'); const g = []; const body = os.map(o => objSVG(o, 2, g, false)).join(''); const bs = os.map(bboxOf); const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y)), w = Math.max(...bs.map(b => b.x + b.w)) - x, h = Math.max(...bs.map(b => b.y + b.h)) - y; const svgT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r2(x)} ${r2(y)} ${r2(w)} ${r2(h)}">${g.length ? `<defs>${g.join('')}</defs>` : ''}${body}</svg>`; try { await navigator.clipboard.writeText(svgT); toast('Auswahl als SVG kopiert'); } catch { toast('Zwischenablage nicht erlaubt'); } }
async function canvasSize() { const v = await dialog({ title: 'Zeichenfläche', body: `<div class="field"><label>Breite</label><input class="inp" id="cw" type="number" value="${doc.w}"></div><div class="field"><label>Höhe</label><input class="inp" id="ch" type="number" value="${doc.h}"></div><div class="field"><label>Raster</label><input class="inp" id="cg" type="number" value="${doc.grid}"></div>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'OK', pri: true, value: d => [+$('#cw', d).value, +$('#ch', d).value, +$('#cg', d).value] }] }); if (!v) return; doc.w = Math.max(8, Math.min(4096, v[0] || doc.w)); doc.h = Math.max(8, Math.min(4096, v[1] || doc.h)); doc.grid = Math.max(1, v[2] || doc.grid); api.commit('Zeichenfläche'); render(); fit(); }
function iconSize(w, h) { doc.w = w; doc.h = h; api.commit('Zeichenfläche'); render(); fit(); }
let outlineView = false;
const fontsI = [['system-ui, sans-serif', 'System'], ['Georgia, serif', 'Georgia'], ['Arial, sans-serif', 'Arial'], ['"Courier New", monospace', 'Courier'], ['Impact, sans-serif', 'Impact'], ['"Trebuchet MS", sans-serif', 'Trebuchet']];
const iconsRibbon = (api2, G2, pick) => {
  const O = () => selObjs()[0] || {};
  return [
  { id: 'Start', groups: [
    { label: 'Werkzeuge', rows: 3, items: [...G2(0)] },
    { label: 'Zwischenablage', rows: 3, items: [B('copy', 'Duplizieren', () => ops.dup(), { s: 1 }), B('trash', 'Löschen', () => ops.del(), { s: 1 }), B('grid', 'Alles auswählen', selectAllO, { s: 1 }), B('grid', 'Auswahl umkehren', invertSelO, { s: 1 })] },
    { label: 'Anordnen', rows: 3, items: [B('front', 'Ganz nach vorn', () => ops.front(), { s: 1 }), B('back', 'Ganz nach hinten', () => ops.back(), { s: 1 }), B('front', 'Eine Ebene vor', () => ops.forward(), { s: 1 }), B('back', 'Eine Ebene zurück', () => ops.backward(), { s: 1 }), B('layers', 'Gruppieren', () => ops.group(), { s: 1 }), B('layers', 'Gruppierung aufheben', () => ops.ungroup(), { s: 1 })] },
    { label: 'Transformieren', rows: 3, items: [B('arrow', 'Horizontal spiegeln', () => ops.flipH(), { s: 1 }), B('arrow', 'Vertikal spiegeln', () => ops.flipV(), { s: 1 }), B('back', '90° links', () => rotateSel(-90), { s: 1 }), B('front', '90° rechts', () => rotateSel(90), { s: 1 }), B('zoomin', 'Größer 10 %', () => scaleSel(1.1), { s: 1 }), B('zoomout', 'Kleiner 10 %', () => scaleSel(1 / 1.1), { s: 1 })] },
  ] },
  { id: 'Objekt', groups: [
    { label: 'Ausrichten', rows: 3, items: [['l', 'Links'], ['c', 'Horizontal zentrieren'], ['r', 'Rechts'], ['t', 'Oben'], ['m', 'Vertikal zentrieren'], ['b', 'Unten']].map(([k, l]) => B('align', l, () => align(k), { s: 1 })) },
    { label: 'Verteilen', rows: 3, items: [B('align', 'Horizontal verteilen', () => align('dh'), { s: 1 }), B('align', 'Vertikal verteilen', () => align('dv'), { s: 1 })] },
    { label: 'Lage', rows: 3, items: [B('grid', 'Auf Fläche zentrieren', centerSel, { s: 1 }), B('crop', 'Einpassen', fitSelToCanvas, { s: 1 }), B('alignc', '1 px links', () => nudgeO(-1, 0), { s: 1 }), B('alignc', '1 px rechts', () => nudgeO(1, 0), { s: 1 }), B('alignc', '1 px hoch', () => nudgeO(0, -1), { s: 1 }), B('alignc', '1 px runter', () => nudgeO(0, 1), { s: 1 })] },
    { label: 'Sichtbarkeit', rows: 3, items: [B('lock', 'Sperren', () => lockSel(true), { s: 1 }), B('lock', 'Entsperren', () => lockSel(false), { s: 1 }), B('eye', 'Ausblenden', () => hideSel(true), { s: 1 }), B('eye', 'Alles einblenden', showAllO, { s: 1 })] },
    { label: 'Drehung', items: [NUM('Drehung °', () => O().rot || 0, v => setO('rot', v, 'Drehung'), -360, 360, 5, { w: 62 }), NUM('Deckkraft %', () => Math.round((O().opacity ?? 1) * 100), v => setO('opacity', Math.max(0, Math.min(1, v / 100)), 'Deckkraft'), 0, 100, 5, { w: 62 })] },
  ] },
  { id: 'Pfad', groups: [
    { label: 'Pathfinder', rows: 3, items: [B('layers', 'Vereinen', () => pathfinder('union'), { s: 1 }), B('layers', 'Vorne abziehen', () => pathfinder('subtract'), { s: 1 }), B('layers', 'Schnittmenge', () => pathfinder('intersect'), { s: 1 }), B('layers', 'Ausschließen', () => pathfinder('exclude'), { s: 1 })] },
    { label: 'Umwandeln', rows: 3, items: [B('pen', 'In Pfad umwandeln', () => ops.toPath(), { s: 1 }), B('plus', 'Zusammengesetzter Pfad', () => ops.compound(), { s: 1 }), B('fill', 'Kontur in Fläche', outlineStroke, { s: 1 }), B('fill', 'Kontur → Füllung (schnell)', () => ops.outline(), { s: 1 })] },
    { label: 'Ändern', rows: 3, items: [M('sliders', 'Versatz', [-8, -4, -2, 2, 4, 8].map(d => ({ label: `${d > 0 ? '+' : ''}${d} px`, run: () => offsetBy(d) })), { s: 1 }), M('wave', 'Vereinfachen', [['Leicht', .5], ['Mittel', 1.5], ['Stark', 4]].map(([l, t]) => ({ label: l, run: () => simplifyAll(t) })), { s: 1 }), B('wave', 'Glätten', smoothPath, { s: 1 }), B('plus', 'Punkte hinzufügen', addPoints, { s: 1 }), B('back', 'Richtung umkehren', reversePath, { s: 1 })] },
    { label: 'Pfad', rows: 3, items: [B('check', 'Schließen', () => closePath(true), { s: 1 }), B('x', 'Öffnen', () => closePath(false), { s: 1 })] },
  ] },
  { id: 'Formen', groups: [
    { label: 'Grundformen', items: [B('rect', 'Quadrat', () => addRect(0)), B('rect', 'Abgerundet', () => addRect(Math.min(doc.w, doc.h) * .12)), B('arrow', 'Dreieck', () => addShapeG('tri')), B('star', 'Fünfeck', () => addShapeG('penta')), B('star', 'Sechseck', () => addShapeG('hex')), B('star', 'Achteck', () => addShapeG('okta'))] },
    { label: 'Besondere Formen', items: [B('star', 'Herz', () => addShapeG('heart')), B('sliders', 'Zahnrad', () => addShapeG('gear')), B('arrow', 'Pfeil', () => addShapeG('arrow')), B('wave', 'Blitz', () => addShapeG('bolt')), B('wave', 'Welle', () => addShapeG('wave')), B('wave', 'Spirale', () => addShapeG('spiral'))] },
  ] },
  { id: 'Darstellung', groups: [
    { label: 'Fläche und Kontur', rows: 3, items: [CL('Füllfarbe', () => G.isHex(O().fill) ? O().fill : '#1677ff', v => { doc.lastFill = v; setO('fill', v, 'Füllung'); }), B('x', 'Ohne Füllung', () => setO('fill', 'none', 'Füllung'), { s: 1 }), CL('Konturfarbe', () => G.isHex(O().stroke) ? O().stroke : '#1c1c1f', v => { setO('stroke', v, 'Kontur'); if (!O().sw) setO('sw', 2, 'Konturstärke'); }), B('x', 'Ohne Kontur', () => setO('stroke', '', 'Kontur'), { s: 1 }), NUM('Konturstärke', () => O().sw || 0, v => setO('sw', Math.max(0, v), 'Konturstärke'), 0, 64, 1, { w: 58 }), S('Enden', [['', 'Eckig'], ['round', 'Rund'], ['square', 'Quadratisch']], () => O().cap || '', v => setO('cap', v || undefined, 'Enden'), { w: 94 })] },
    { label: 'Verlauf', items: [B('fill', 'Horizontal', () => gradient('h')), B('fill', 'Vertikal', () => gradient('v')), B('x', 'Kein Verlauf', () => gradient('none'))] },
    { label: 'Farben anpassen', rows: 3, items: [B('sun', 'Heller', () => colorAdj({ dl: .08 }, 'Heller'), { s: 1 }), B('sun', 'Dunkler', () => colorAdj({ dl: -.08 }, 'Dunkler'), { s: 1 }), B('fill', 'Farbton +30°', () => colorAdj({ dh: 30 }, 'Farbton'), { s: 1 }), B('fill', 'Sättigung +', () => colorAdj({ ds: .1 }, 'Sättigung'), { s: 1 }), B('fill', 'Sättigung −', () => colorAdj({ ds: -.1 }, 'Sättigung'), { s: 1 }), B('fill', 'Invertieren', () => colorAdj({ invert: true }, 'Invertieren'), { s: 1 }), B('fill', 'Graustufen', () => colorAdj({ gray: true }, 'Graustufen'), { s: 1 })] },
    { label: 'Ecken', items: [NUM('Ecken (Rechteck)', () => O().rx || 0, v => setO('rx', Math.max(0, v), 'Ecken'), 0, 300, 2, { w: 62 })] },
  ] },
  { id: 'Text', groups: [
    { label: 'Schrift', rows: 3, items: [S('Schrift', fontsI, () => O().font || fontsI[0][0], v => setO('font', v, 'Schrift'), { w: 100 }), NUM('Größe', () => O().size || 32, v => setO('size', Math.max(4, v), 'Größe'), 4, 600, 4, { w: 62 }), S('Stärke', [['400', 'Normal'], ['600', 'Halbfett'], ['800', 'Fett']], () => String(O().weight || 600), v => setO('weight', +v, 'Stärke'), { w: 90 })] },
    { label: 'Einfügen', items: [B('text', 'Text einfügen', () => setTool('text'))] },
  ] },
  { id: 'Fläche', groups: [
    { label: 'Zeichenfläche', items: [B('sliders', 'Größe …', canvasSize), M('page', 'Vorgaben', [[16, 16], [24, 24], [32, 32], [48, 48], [64, 64], [128, 128], [256, 256], [512, 512], [1024, 1024]].map(([w, h]) => ({ label: `${w} × ${h}`, run: () => iconSize(w, h) })))] },
    { label: 'Raster', items: [B('grid', 'Raster anzeigen', () => { doc.showGrid = !doc.showGrid; api.commit('Raster'); render(); }, { on: () => !!doc.showGrid }), B('grid', 'Einrasten', () => { doc.snap = !doc.snap; api.commit('Einrasten'); }, { on: () => !!doc.snap }), S('Rastergröße', [['1', '1 px'], ['2', '2 px'], ['4', '4 px'], ['8', '8 px'], ['16', '16 px'], ['32', '32 px']], () => String(doc.grid), v => { doc.grid = +v; api.commit('Rastergröße'); render(); }, { w: 84 })] },
    { label: 'Hintergrund', items: [CL('Hintergrund', () => G.isHex(doc.bg) ? doc.bg : '#ffffff', v => { doc.bg = v; api.commit('Hintergrund'); render(); }), B('x', 'Transparent', () => { doc.bg = 'none'; api.commit('Hintergrund'); render(); })] },
    { label: 'Vorschau', items: [B('eye', 'Pixelvorschau', previewSizes)] },
  ] },
  { id: 'Ansicht', groups: [
    { label: 'Zoom', items: [B('zoomin', 'Vergrößern', () => setZoom(zoom * 1.25)), B('zoomout', 'Verkleinern', () => setZoom(zoom / 1.25)), B('search', '100 %', () => setZoom(1)), B('grid', 'Einpassen', fit), S('Zoom', [['.25', '25 %'], ['.5', '50 %'], ['1', '100 %'], ['2', '200 %'], ['4', '400 %'], ['8', '800 %']], () => String(zoom), v => setZoom(+v), { w: 84 })] },
    { label: 'Darstellung', items: [B('eye', 'Gliederungsansicht', () => { outlineView = !outlineView; svg.classList.toggle('outlineview', outlineView); }, { on: () => outlineView })] },
    { label: 'Bereiche', items: [B('layers', 'Ebenen', () => $('#layers').classList.toggle('hide'), { on: () => !$('#layers')?.classList.contains('hide') }), B('sliders', 'Eigenschaften', () => $('#insp').classList.toggle('hide'), { on: () => !$('#insp')?.classList.contains('hide') })] },
  ] },
  { id: 'Exportieren', groups: [
    { label: 'Vektor', items: [B('image', 'SVG …', () => window.__openApp.exportAs('svg')), B('copy', 'SVG kopieren', copySVG), B('copy', 'Auswahl kopieren', copySelSVG)] },
    { label: 'Raster', items: [B('image', 'PNG 512', () => window.__openApp.exportAs('png')), B('image', 'PNG-Satz (ZIP)', () => window.__openApp.exportAs('zip')), B('image', 'Windows-Symbol (ICO)', () => window.__openApp.exportAs('ico'))] },
    { label: 'Projekt', items: [B('code', 'JSON', () => window.__openApp.exportAs('json'))] },
  ] },
  ];
};

createApp({
  id: 'openicons', ribbon: iconsRibbon, name: 'OpenIcons', icon: '../../shared/icons/OpenIcons.svg', accent: '#1677ff', sampleName: 'Cloud-Upload-Icon',
  tagline: 'Icons und SVG-Grafiken zeichnen, mit Zeichenstift, Formen und sauberem SVG-Export.',
  keys: [['Auswahl / Direktauswahl', 'V / A'], ['Zeichenstift / Buntstift', 'P / N'], ['Rechteck / Ellipse / Polygon', 'M / L / Umschalt+L'], ['Liniensegment', '\\'], ['Text / Pipette / Hand', 'T / I / H'], ['Drehen 15°', 'R (Umschalt: zurück)'], ['Gruppieren / aufheben', `${isMac ? '⌘' : 'Strg+'}G / ${isMac ? '⇧⌘' : 'Umschalt+Strg+'}G`], ['Zusammengesetzter Pfad', `${isMac ? '⌘' : 'Strg+'}8`], ['Sperren / alle entsperren', `${isMac ? '⌘2 / ⌥⌘2' : 'Strg+2 / Alt+Strg+2'}`], ['Ausblenden / alle einblenden', `${isMac ? '⌘3 / ⌥⌘3' : 'Strg+3 / Alt+Strg+3'}`], ['Nach vorn / In den Vordergrund', `${isMac ? '⌘] / ⇧⌘]' : 'Strg+] / Umschalt+Strg+]'}`], ['Duplizieren', `${isMac ? '⌘' : 'Strg+'}D`], ['100 % / Einpassen', `${isMac ? '⌘1 / ⌘0' : 'Strg+1 / Strg+0'}`], ['Pfad beenden', 'Enter']],
  empty: () => ({ w: 512, h: 512, bg: 'none', grid: 16, showGrid: true, snap: true, objs: [] }), sample: SAMPLE,
  mount, load(d) { doc = d; [...sel].forEach(id => byId(id) || sel.delete(id)); render(); view(); }, get: () => doc,
  imports: [
    { label: 'SVG-Grafik (.svg)', accept: '.svg', run: async f => importSVG(await readText(f)) },
    { label: 'OpenIcons-Projekt (.json)', accept: '.json', run: async f => { const d = JSON.parse(await readText(f)); if (!Array.isArray(d.objs)) throw new Error('Kein OpenIcons-Projekt'); return d; } },
  ],
  exports: [
    { label: 'SVG mit Optionen …', ext: 'svg', mime: 'image/svg+xml', run: async () => { const o = await svgDialog(); return o ? exportSVG(o) : null; } },
    { label: 'PNG 512 px', ext: 'png', mime: 'image/png', run: () => toPNG(512) },
    { label: 'PNG-Satz 16–1024 px (.zip)', ext: 'zip', mime: 'application/zip', run: async () => { const files = []; for (const s of [16, 32, 48, 64, 128, 180, 192, 256, 512, 1024]) files.push({ name: `icon-${s}.png`, data: new Uint8Array(await (await toPNG(s)).arrayBuffer()) }); files.push({ name: 'icon.svg', data: exportSVG({ dec: 2, minify: true }) }); return zip(files); } },
    { label: 'Windows-Symbol (.ico)', ext: 'ico', mime: 'image/x-icon', run: async () => { const sizes = [16, 24, 32, 48, 64, 128, 256]; const list = []; for (const n of sizes) { const b = await toPNG(n); list.push({ size: n, data: new Uint8Array(await b.arrayBuffer()) }); } return new Blob([G.icoFromPngs(list)], { type: 'image/x-icon' }); } },
    { label: 'OpenIcons-Projekt (.json)', ext: 'json', mime: 'application/json', run: d => JSON.stringify(d) },
  ],
});
