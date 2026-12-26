// OpenBoards · Unendliches Whiteboard (Referenz: Microsoft Whiteboard, Apple Freeform; P1 aus docs/recherche/m365-whiteboard.md)
// Werkzeuge: Auswahl, Hand, Stift, Textmarker, Radierer, Lasso, Haftnotiz, Text, Formen, Linie, Pfeil/Verbinder, Bild.
// Auswahl, Rahmen, Mehrfachauswahl, Verschieben, Skalieren, Hilfslinien, Gruppen, Ebenen, Sperren, Ausrichten/Verteilen,
// Kontextmenü, Reaktionen, Vorlagen, Zoom/Pan, Export SVG/PNG/JSON.
import { B, M, S, NUM, CL, T, ask, dialog, createApp, $, $$, esc, ic, uid, readText, readURL, pickFile, toast, mod, clone, isMac } from '../../shared/core.js';

const NOTE = ['#fff4a3', '#ffd6a5', '#ffc2d1', '#cdeac0', '#b8e0ff', '#e0ccff'];
const INK = ['#1c1c1f', '#e03131', '#1971c2', '#2f9e44', '#f08c00', '#9c36b5'];
let board, api, svg, world, sel = new Set(), tool = 'select', view = { x: 0, y: 0, z: 1 }, clip = null, opts = { color: INK[0], width: 3, note: NOTE[0], fill: 'none' };
const byId = id => board.items.find(i => i.id === id);
const TOOLS = [['select', 'cursor', 'Auswahl', 'V'], ['hand', 'hand', 'Hand', 'H'], ['pen', 'pen', 'Stift', 'P'], ['marker', 'marker', 'Textmarker', 'M'], ['eraser', 'eraser', 'Radierer', 'E'], ['lasso', 'lasso', 'Lasso', 'L'], ['note', 'note', 'Haftnotiz', 'N'], ['text', 'text', 'Text', 'T'], ['rect', 'rect', 'Rechteck', 'R'], ['ellipse', 'ellipse', 'Ellipse', 'O'], ['triangle', 'tri', 'Dreieck', 'D'], ['line', 'line', 'Linie', '\\'], ['arrow', 'arrow', 'Pfeil / Verbinder', 'A'], ['image', 'image', 'Bild', 'I']];
// Pfeilspitze je Pfeil in seiner Farbe (WebKit kennt fill="context-stroke" nicht)
const AH = (id, c) => `<marker id="ah${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="${c}"/></marker>`;
const EXTRA = { hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2.5-4a1.5 1.5 0 0 1 2.5-1.6L8 13"/>', marker: '<path d="m9 15 7-7 3 3-7 7H9z"/><path d="M4 20h16" stroke-width="3"/>', lasso: '<ellipse cx="12" cy="9" rx="8" ry="5" stroke-dasharray="3 2"/><path d="M8 13c-2 2-1 5 2 5"/>', tri: '<path d="M12 4 21 20H3z"/>' };
const icon = n => EXTRA[n] ? `<svg viewBox="0 0 24 24">${EXTRA[n]}</svg>` : ic(n);

function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools" role="toolbar" aria-label="Werkzeuge">${TOOLS.map(([t, i, l, k]) => `<button class="tb" data-tool="${t}" title="${l} (${k})" aria-label="${l}">${icon(i)}</button>`).join('')}
    <span class="sep"></span><span id="swatches"></span><select class="inp" id="width" title="Strichstärke" style="width:74px"><option value="2">fein</option><option value="3" selected>mittel</option><option value="6">dick</option><option value="12">breit</option></select>
    <span class="sep"></span><button class="tb" id="tpl" title="Vorlagen">${ic('grid')} Vorlagen</button></div>
  <div class="os-main"><div class="canvas board" id="bc"><svg id="svg" tabindex="0" aria-label="Whiteboard"><defs><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="currentColor"/></pattern></defs><rect id="grid" x="-50000" y="-50000" width="100000" height="100000" fill="url(#dots)"/><g id="world"></g><g id="ui"></g></svg></div>
    <aside class="side" id="props" aria-label="Eigenschaften"></aside></div>
  <div class="status"><button class="tb" id="zout" title="Verkleinern (Alt+−)">−</button><span id="zl">100 %</span><button class="tb" id="zin" title="Vergrößern (Alt++)">+</button><button class="tb" id="zfit" title="Alles zeigen (Umschalt+1)">Alles</button><span id="cnt"></span></div>`;
  svg = $('#svg'); world = $('#world');
  $$('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#width').onchange = e => { opts.width = +e.target.value; applyStyle({ sw: opts.width }); };
  $('#tpl').onclick = templates; $('#zin').onclick = () => zoomBy(1.2); $('#zout').onclick = () => zoomBy(1 / 1.2); $('#zfit').onclick = () => fitAll();
  svg.addEventListener('pointerdown', down); svg.addEventListener('dblclick', dbl);
  svg.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * .0025)); else { view.x -= e.deltaX / view.z; view.y -= e.deltaY / view.z; applyView(); } }, { passive: false });
  svg.addEventListener('contextmenu', ctx);
  document.addEventListener('keydown', key, { signal: api.signal }); document.addEventListener('keyup', e => { if (e.code === 'Space' && spaceHand) { spaceHand = false; setTool(prevTool); } }, { signal: api.signal });
  document.addEventListener('paste', paste, { signal: api.signal });
  new ResizeObserver(applyView).observe(svg);
  setTool('select'); swatches();
}
function swatches() { $('#swatches').innerHTML = INK.map(c => `<button class="tb sw" data-c="${c}" title="Farbe" style="--c:${c}"><i></i></button>`).join(''); $$('.sw').forEach(b => b.onclick = () => { opts.color = b.dataset.c; $$('.sw').forEach(x => x.classList.toggle('on', x === b)); applyStyle({ color: opts.color }); }); $('.sw').classList.add('on'); }
function setTool(t) { if (t === 'image') return addImage(); tool = t; $$('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); svg.dataset.tool = t; if (t !== 'select') { sel.clear(); drawSel(); } }
// ---------- Ansicht ----------
function applyView() { if (!svg?.isConnected) return; const r = svg.getBoundingClientRect(); world.setAttribute('transform', `translate(${view.x * view.z + r.width / 2} ${view.y * view.z + r.height / 2}) scale(${view.z})`); $('#grid').setAttribute('transform', world.getAttribute('transform')); $('#grid').style.opacity = view.z < .35 ? 0 : 1; $('#zl').textContent = Math.round(view.z * 100) + ' %'; drawSel(); }
const toWorld = (cx, cy) => { const r = svg.getBoundingClientRect(); return { x: (cx - r.left - r.width / 2) / view.z - view.x, y: (cy - r.top - r.height / 2) / view.z - view.y }; };
function zoomAt(cx, cy, f) { const before = toWorld(cx, cy); view.z = Math.min(8, Math.max(.08, view.z * f)); const after = toWorld(cx, cy); view.x += after.x - before.x; view.y += after.y - before.y; applyView(); }
function zoomBy(f) { const r = svg.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, f); }
function fitAll(items = board.items) { if (!items.length) { view = { x: 0, y: 0, z: 1 }; return applyView(); } const b = bbox(items); const r = svg.getBoundingClientRect(); const pr = $('#props')?.getBoundingClientRect(); const sw = innerWidth > 760 && pr?.width ? pr.width + 16 : 0; view.z = Math.min(2, Math.max(.08, Math.min((r.width - sw - 40) / (b.w + 20), (r.height - 80) / (b.h + 20)))); view.x = -(b.x + b.w / 2) - sw / 2 / view.z; view.y = -(b.y + b.h / 2) - 15 / view.z; applyView(); }
// ---------- Darstellung ----------
function bboxOf(it) { if (it.points) { const xs = it.points.map(p => p[0]), ys = it.points.map(p => p[1]); const pad = (it.sw || 2) / 2; return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 }; } return { x: Math.min(it.x, it.x + it.w), y: Math.min(it.y, it.y + it.h), w: Math.abs(it.w), h: Math.abs(it.h) }; }
function bbox(items) { const bs = items.map(bboxOf); const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y)); return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y }; }
const path = pts => pts.length < 2 ? '' : 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L');
function smooth(pts) { if (pts.length < 3) return path(pts); let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`; for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i], [nx, ny] = pts[i + 1]; d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`; } const l = pts.at(-1); return d + `L${l[0].toFixed(1)} ${l[1].toFixed(1)}`; }
function wrapText(t, w, size) { const per = Math.max(4, Math.floor(w / (size * .55))); return String(t).split('\n').flatMap(l => { const out = []; let s = ''; for (const word of l.split(' ')) { if ((s + ' ' + word).trim().length > per && s) { out.push(s); s = word; } else s = (s ? s + ' ' : '') + word; } out.push(s); return out; }); }
function itemSVG(it) {
  const st = `stroke="${it.color}" stroke-width="${it.sw}" fill="${it.fill || 'none'}"`;
  const tx = (x, y, w, h, size, color, align = 'middle', bold) => { const lines = wrapText(it.text || '', w - 16, size); const lh = size * 1.25; const y0 = y + h / 2 - (lines.length - 1) * lh / 2; return `<text x="${align === 'start' ? x + 8 : x + w / 2}" y="${y0}" text-anchor="${align}" dominant-baseline="central" font-size="${size}" fill="${color}" font-weight="${bold ? 700 : 400}" font-family="system-ui,sans-serif">${lines.map((l, i) => `<tspan x="${align === 'start' ? x + 8 : x + w / 2}" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join('')}</text>`; };
  const votes = it.votes ? `<g transform="translate(${it.x + it.w - 10} ${it.y + 10})"><circle r="11" fill="#1c1c1f"/><text text-anchor="middle" dominant-baseline="central" font-size="11" fill="#fff" font-weight="700">+${it.votes}</text></g>` : '';
  let s = '';
  switch (it.type) {
    case 'ink': s = `<path d="${smooth(it.points)}" stroke="${it.color}" stroke-width="${it.sw}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${it.marker ? 'opacity=".38" style="mix-blend-mode:multiply"' : ''}/>`; break;
    case 'note': s = `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="6" fill="${it.fill}" filter="url(#ns)" style="filter:drop-shadow(0 3px 5px rgba(0,0,0,.18))"/>${tx(it.x, it.y, it.w, it.h, it.size || 18, '#1c1c1f')}${votes}`; break;
    case 'text': s = tx(it.x, it.y, it.w, it.h, it.size || 22, it.color, 'start', it.bold); break;
    case 'rect': s = `<rect x="${Math.min(it.x, it.x + it.w)}" y="${Math.min(it.y, it.y + it.h)}" width="${Math.abs(it.w)}" height="${Math.abs(it.h)}" rx="${it.r || 8}" ${st}/>${it.text ? tx(it.x, it.y, it.w, it.h, it.size || 18, it.color) : ''}`; break;
    case 'ellipse': s = `<ellipse cx="${it.x + it.w / 2}" cy="${it.y + it.h / 2}" rx="${Math.abs(it.w / 2)}" ry="${Math.abs(it.h / 2)}" ${st}/>${it.text ? tx(it.x, it.y, it.w, it.h, it.size || 18, it.color) : ''}`; break;
    case 'triangle': s = `<path d="M${it.x + it.w / 2} ${it.y}L${it.x + it.w} ${it.y + it.h}L${it.x} ${it.y + it.h}Z" ${st} stroke-linejoin="round"/>`; break;
    case 'line': case 'arrow': { const [a, b] = linePts(it); s = `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="${it.color}" stroke-width="${it.sw}" fill="none" stroke-linecap="round" ${it.type === 'arrow' ? `marker-end="url(#ah${it.id})"` : ''}/>`; if (it.type === 'arrow') s = AH(it.id, it.color) + s; break; }
    case 'image': s = `<image href="${esc(it.src)}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" preserveAspectRatio="none"/>`; break;
  }
  return `<g data-id="${it.id}"${it.locked ? ' data-locked="1"' : ''}>${s}</g>`;
}
// Verbinder: Pfeil, dessen Enden an Objekten haften (from/to), folgt beim Verschieben
function linePts(it) {
  const anchor = (id, fallback, other) => { const t = id && byId(id); if (!t) return fallback; const b = bboxOf(t); const cx = b.x + b.w / 2, cy = b.y + b.h / 2; const dx = other[0] - cx, dy = other[1] - cy; const s = Math.min(Math.abs(b.w / 2 / (dx || 1e-6)), Math.abs(b.h / 2 / (dy || 1e-6))); return [cx + dx * s, cy + dy * s]; };
  const A = [it.x, it.y], B = [it.x + it.w, it.y + it.h];
  const a = anchor(it.from, A, B), b = anchor(it.to, B, a); return [anchor(it.from, A, b), b];
}
function render() { world.innerHTML = board.items.map(itemSVG).join(''); $('#cnt').textContent = `${board.items.length} Objekte`; drawSel(); renderProps(); }
function drawSel() {
  const ui = $('#ui'); if (!ui) return; ui.setAttribute('transform', world.getAttribute('transform') || '');
  const items = [...sel].map(byId).filter(Boolean); if (!items.length) { ui.innerHTML = guidesHTML; return; }
  const b = bbox(items), k = 1 / view.z;
  ui.innerHTML = items.map(i => { const q = bboxOf(i); return `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" fill="none" stroke="var(--accent)" stroke-width="${k}" stroke-dasharray="${4 * k}"/>`; }).join('') +
    `<rect x="${b.x - 4 * k}" y="${b.y - 4 * k}" width="${b.w + 8 * k}" height="${b.h + 8 * k}" fill="none" stroke="var(--accent)" stroke-width="${1.5 * k}" rx="${4 * k}"/>` +
    (items.some(i => i.locked) ? '' : `<rect data-h="se" x="${b.x + b.w}" y="${b.y + b.h}" width="${10 * k}" height="${10 * k}" fill="#fff" stroke="var(--accent)" stroke-width="${1.5 * k}" rx="${2 * k}" style="cursor:nwse-resize"/>`) + guidesHTML;
}
let guidesHTML = '';
// ---------- Interaktion ----------
let drag = null, spaceHand = false, prevTool = 'select';
function hit(e) { const g = e.target.closest?.('#world g[data-id]'); return g ? byId(g.dataset.id) : null; }
function down(e) {
  if (e.button === 2) return; svg.setPointerCapture(e.pointerId); const p = toWorld(e.clientX, e.clientY);
  if (tool === 'hand' || e.button === 1) { drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; }
  else if (tool === 'select') {
    if (e.target.dataset?.h) { const items = [...sel].map(byId); drag = { mode: 'scale', p, b: bbox(items), orig: clone(items) }; }
    else { let it = hit(e); if (it?.group && !e.altKey) it = board.items.find(i => i.id === it.id);
      if (it) { const grp = it.group ? board.items.filter(i => i.group === it.group).map(i => i.id) : [it.id]; if (e.shiftKey || mod(e)) grp.forEach(id => sel.has(id) ? sel.delete(id) : sel.add(id)); else if (!sel.has(it.id)) { sel = new Set(grp); }
        drawSel(); renderProps(); const items = [...sel].map(byId).filter(i => !i.locked); drag = { mode: 'move', p, orig: clone(items), moved: false }; }
      else { if (!e.shiftKey) sel.clear(); drag = { mode: 'marquee', p }; } }
  } else if (tool === 'pen' || tool === 'marker') { const it = { id: uid(), type: 'ink', points: [[p.x, p.y]], color: tool === 'marker' ? '#ffd43b' : opts.color, sw: tool === 'marker' ? Math.max(14, opts.width * 4) : opts.width, marker: tool === 'marker' }; board.items.push(it); drag = { mode: 'ink', it }; }
  else if (tool === 'lasso') drag = { mode: 'lasso', pts: [[p.x, p.y]] };
  else if (tool === 'eraser') { drag = { mode: 'erase', removed: 0 }; eraseAt(e); }
  else if (tool === 'note') { const it = { id: uid(), type: 'note', x: p.x - 90, y: p.y - 90, w: 180, h: 180, fill: opts.note, text: '', size: 18 }; board.items.push(it); api.commit('Haftnotiz'); render(); sel = new Set([it.id]); drawSel(); editText(it); }
  else if (tool === 'text') { const it = { id: uid(), type: 'text', x: p.x, y: p.y - 18, w: 260, h: 36, color: opts.color, text: '', size: 22 }; board.items.push(it); api.commit('Text'); render(); editText(it); }
  else if (['rect', 'ellipse', 'triangle', 'line', 'arrow'].includes(tool)) { const from = tool === 'arrow' ? hit(e)?.id : null; const it = { id: uid(), type: tool, x: p.x, y: p.y, w: 1, h: 1, color: opts.color, sw: opts.width, fill: opts.fill, from }; board.items.push(it); drag = { mode: 'shape', it, p }; }
}
addEventListener('pointermove', e => {
  if (!drag) return; const p = toWorld(e.clientX, e.clientY);
  if (drag.mode === 'pan') { view.x = drag.vx + (e.clientX - drag.sx) / view.z; view.y = drag.vy + (e.clientY - drag.sy) / view.z; applyView(); }
  else if (drag.mode === 'move') { let dx = p.x - drag.p.x, dy = p.y - drag.p.y; drag.moved = true; [dx, dy] = snap(drag.orig, dx, dy); drag.orig.forEach(o => { const it = byId(o.id); if (o.points) it.points = o.points.map(([x, y]) => [x + dx, y + dy]); else { it.x = o.x + dx; it.y = o.y + dy; } }); render(); }
  else if (drag.mode === 'scale') { const sx = Math.max(.05, (p.x - drag.b.x) / drag.b.w), sy = e.shiftKey ? sx : Math.max(.05, (p.y - drag.b.y) / drag.b.h); drag.orig.forEach(o => { const it = byId(o.id); if (o.points) it.points = o.points.map(([x, y]) => [drag.b.x + (x - drag.b.x) * sx, drag.b.y + (y - drag.b.y) * sy]); else { it.x = drag.b.x + (o.x - drag.b.x) * sx; it.y = drag.b.y + (o.y - drag.b.y) * sy; it.w = o.w * sx; it.h = o.h * sy; if (o.size) it.size = Math.max(8, o.size * Math.min(sx, sy)); } }); render(); }
  else if (drag.mode === 'ink') { const last = drag.it.points.at(-1); if (Math.hypot(p.x - last[0], p.y - last[1]) > 1.5 / view.z) { drag.it.points.push([p.x, p.y]); const g = world.querySelector(`[data-id="${drag.it.id}"]`); if (g) g.innerHTML = itemSVG(drag.it).replace(/^<g[^>]*>|<\/g>$/g, ''); else render(); } }
  else if (drag.mode === 'shape') { drag.it.w = p.x - drag.p.x; drag.it.h = p.y - drag.p.y; if (e.shiftKey && drag.it.type !== 'line' && drag.it.type !== 'arrow') { const m = Math.max(Math.abs(drag.it.w), Math.abs(drag.it.h)); drag.it.w = Math.sign(drag.it.w || 1) * m; drag.it.h = Math.sign(drag.it.h || 1) * m; } render(); }
  else if (drag.mode === 'marquee' || drag.mode === 'lasso') { if (drag.mode === 'lasso') drag.pts.push([p.x, p.y]); drag.q = p; const ui = $('#ui'); const k = 1 / view.z; ui.innerHTML = drag.mode === 'lasso' ? `<path d="${path(drag.pts)}Z" fill="color-mix(in srgb,var(--accent) 10%,transparent)" stroke="var(--accent)" stroke-width="${k}" stroke-dasharray="${4 * k}"/>` : `<rect x="${Math.min(p.x, drag.p.x)}" y="${Math.min(p.y, drag.p.y)}" width="${Math.abs(p.x - drag.p.x)}" height="${Math.abs(p.y - drag.p.y)}" fill="color-mix(in srgb,var(--accent) 10%,transparent)" stroke="var(--accent)" stroke-width="${k}"/>`; }
  else if (drag.mode === 'erase') eraseAt(e);
});
addEventListener('pointerup', e => {
  if (!drag) return; const d = drag; drag = null; guidesHTML = '';
  if (d.mode === 'move' && d.moved) api.commit('Verschieben');
  if (d.mode === 'scale') api.commit('Größe');
  if (d.mode === 'ink') { if (d.it.points.length < 2) d.it.points.push([d.it.points[0][0] + .5, d.it.points[0][1] + .5]); api.commit(d.it.marker ? 'Textmarker' : 'Stift'); }
  if (d.mode === 'shape') { const it = d.it; if (Math.abs(it.w) < 4 && Math.abs(it.h) < 4) { it.w = it.type === 'line' || it.type === 'arrow' ? 160 : 160; it.h = it.type === 'line' || it.type === 'arrow' ? 0 : 110; } if (it.type === 'arrow') { const end = hit(e); if (end && end.id !== it.from) it.to = end.id; } else if (it.type !== 'line') { if (it.w < 0) { it.x += it.w; it.w = -it.w; } if (it.h < 0) { it.y += it.h; it.h = -it.h; } } api.commit('Form'); sel = new Set([it.id]); setTool('select'); }
  if (d.mode === 'marquee' && d.q) { const r = { x: Math.min(d.p.x, d.q.x), y: Math.min(d.p.y, d.q.y), w: Math.abs(d.q.x - d.p.x), h: Math.abs(d.q.y - d.p.y) }; board.items.forEach(i => { const b = bboxOf(i); if (b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h) sel.add(i.id); }); }
  if (d.mode === 'lasso') { const inside = (x, y) => { let c = false; const P = d.pts; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }; sel.clear(); board.items.forEach(i => { const b = bboxOf(i); if (inside(b.x + b.w / 2, b.y + b.h / 2)) sel.add(i.id); }); setTool('select'); }
  if (d.mode === 'erase' && d.removed) api.commit('Radieren');
  render();
});
function eraseAt(e) { const els = document.elementsFromPoint(e.clientX, e.clientY); for (const el of els) { const g = el.closest?.('#world g[data-id]'); if (g) { const it = byId(g.dataset.id); if (it && !it.locked) { board.items.splice(board.items.indexOf(it), 1); drag.removed++; render(); } break; } } }
// Hilfslinien: Kanten/Mitten der Auswahl an anderen Objekten ausrichten (6 px Bildschirmabstand)
function snap(orig, dx, dy) {
  const ids = new Set(orig.map(o => o.id)); const others = board.items.filter(i => !ids.has(i.id) && i.type !== 'ink').map(bboxOf); const b = bbox(orig); const t = 6 / view.z;
  const xs = [b.x + dx, b.x + dx + b.w / 2, b.x + dx + b.w], ys = [b.y + dy, b.y + dy + b.h / 2, b.y + dy + b.h]; let bx = null, by = null;
  for (const o of others) { for (const ox of [o.x, o.x + o.w / 2, o.x + o.w]) xs.forEach(x => { if (Math.abs(ox - x) < t && (bx === null || Math.abs(ox - x) < Math.abs(bx.d))) bx = { d: ox - x, v: ox }; }); for (const oy of [o.y, o.y + o.h / 2, o.y + o.h]) ys.forEach(y => { if (Math.abs(oy - y) < t && (by === null || Math.abs(oy - y) < Math.abs(by.d))) by = { d: oy - y, v: oy }; }); }
  const k = 1 / view.z; guidesHTML = (bx ? `<line x1="${bx.v}" x2="${bx.v}" y1="-50000" y2="50000" stroke="#e8590c" stroke-width="${k}"/>` : '') + (by ? `<line y1="${by.v}" y2="${by.v}" x1="-50000" x2="50000" stroke="#e8590c" stroke-width="${k}"/>` : '');
  return [dx + (bx?.d || 0), dy + (by?.d || 0)];
}
function dbl(e) { const it = hit(e); if (it && ['note', 'text', 'rect', 'ellipse'].includes(it.type) && !it.locked) editText(it); else if (!it) { const p = toWorld(e.clientX, e.clientY); const n = { id: uid(), type: 'note', x: p.x - 90, y: p.y - 90, w: 180, h: 180, fill: opts.note, text: '', size: 18 }; board.items.push(n); api.commit('Haftnotiz'); render(); editText(n); } }
function editText(it) {
  const g = world.querySelector(`[data-id="${it.id}"]`); const r = g.getBoundingClientRect(); const b = bboxOf(it);
  const ta = document.createElement('textarea'); ta.className = 'boardedit'; ta.value = it.text || '';
  const sr = svg.getBoundingClientRect(); const tl = { x: (b.x + view.x) * view.z + sr.width / 2 + sr.left, y: (b.y + view.y) * view.z + sr.height / 2 + sr.top };
  Object.assign(ta.style, { left: tl.x + 'px', top: tl.y + 'px', width: b.w * view.z + 'px', height: Math.max(b.h, 40) * view.z + 'px', fontSize: (it.size || 18) * view.z + 'px', background: it.type === 'note' ? it.fill : 'var(--panel)', textAlign: it.type === 'text' ? 'left' : 'center' });
  document.body.appendChild(ta); ta.focus(); ta.select(); void r;
  const done = () => { it.text = ta.value; ta.remove(); if (it.type === 'text' && !it.text.trim()) board.items.splice(board.items.indexOf(it), 1); else if (it.type === 'text') it.h = Math.max(36, wrapText(it.text, it.w - 16, it.size).length * it.size * 1.25 + 8); api.commit('Text'); render(); };
  ta.onblur = done; ta.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey))) ta.blur(); };
}
// ---------- Befehle ----------
const selected = () => [...sel].map(byId).filter(Boolean);
function del() { const s = selected().filter(i => !i.locked); if (!s.length) return; board.items = board.items.filter(i => !s.includes(i)); board.items.forEach(i => { if (sel.has(i.from)) i.from = null; if (sel.has(i.to)) i.to = null; }); sel.clear(); api.commit('Löschen'); render(); }
function dup(items = selected(), off = 24) { const map = {}; const copies = items.map(i => { const c = clone(i); c.id = uid(); map[i.id] = c.id; if (c.points) c.points = c.points.map(([x, y]) => [x + off, y + off]); else { c.x += off; c.y += off; } c.locked = false; return c; }); copies.forEach(c => { if (c.from) c.from = map[c.from] || null; if (c.to) c.to = map[c.to] || null; if (c.group) c.group = 'g' + c.group; }); board.items.push(...copies); sel = new Set(copies.map(c => c.id)); api.commit('Duplizieren'); render(); }
function group(on) { const s = selected(); if (s.length < (on ? 2 : 1)) return; const g = on ? uid() : null; s.forEach(i => i.group = g); api.commit(on ? 'Gruppieren' : 'Gruppierung aufheben'); render(); toast(on ? `${s.length} Objekte gruppiert` : 'Gruppierung aufgehoben'); }
function order(front) { const s = selected(); board.items = front ? [...board.items.filter(i => !s.includes(i)), ...s] : [...s, ...board.items.filter(i => !s.includes(i))]; api.commit(front ? 'Nach vorn' : 'Nach hinten'); render(); }
function lock() { const s = selected(); const on = !s.every(i => i.locked); s.forEach(i => i.locked = on); api.commit(on ? 'Sperren' : 'Entsperren'); render(); }
function align(how) { const s = selected().filter(i => !i.points); if (s.length < 2) return toast('Mindestens zwei Objekte auswählen'); const b = bbox(s);
  if (how === 'dh' || how === 'dv') { const k = how === 'dh' ? 'x' : 'y', L = how === 'dh' ? 'w' : 'h'; s.sort((a, c) => a[k] - c[k]); const tot = s.reduce((n, i) => n + i[L], 0); const gap = ((how === 'dh' ? b.w : b.h) - tot) / (s.length - 1); let pos = how === 'dh' ? b.x : b.y; s.forEach(i => { i[k] = pos; pos += i[L] + gap; }); }
  else s.forEach(i => { if (how === 'l') i.x = b.x; if (how === 'c') i.x = b.x + b.w / 2 - i.w / 2; if (how === 'r') i.x = b.x + b.w - i.w; if (how === 't') i.y = b.y; if (how === 'm') i.y = b.y + b.h / 2 - i.h / 2; if (how === 'b') i.y = b.y + b.h - i.h; });
  api.commit('Ausrichten'); render(); }
function applyStyle(p) { const s = selected().filter(i => !i.locked); if (!s.length) return; s.forEach(i => { if (p.color && i.type !== 'note' && i.type !== 'image') i.color = p.color; if (p.sw && i.sw) i.sw = p.sw; if (p.fill !== undefined && ['rect', 'ellipse', 'triangle', 'note'].includes(i.type)) i.fill = p.fill; if (p.size && i.size) i.size = p.size; }); api.commit('Format'); render(); }
function vote(d) { selected().filter(i => i.type === 'note').forEach(i => i.votes = Math.max(0, (i.votes || 0) + d)); api.commit('Reaktion'); render(); }
function renderProps() {
  const s = selected(); const p = $('#props'); if (!p) return;
  if (!s.length) { p.innerHTML = `<h3>Board</h3><p class="mute" style="margin:0 4px 10px">Doppelklick auf eine freie Stelle legt eine Haftnotiz an. Leertaste halten zum Verschieben, Strg+Mausrad zoomt.</p><h3>Haftnotiz-Farbe</h3><div class="sw-row">${NOTE.map(c => `<button class="swb" data-note="${c}" style="background:${c}" aria-label="Notizfarbe"></button>`).join('')}</div><h3>Füllung neuer Formen</h3><div class="sw-row"><button class="swb" data-nf="none" style="background:linear-gradient(135deg,transparent 45%,#e03131 45% 55%,transparent 55%)" aria-label="ohne"></button>${['#ffe3e3', '#d0ebff', '#d3f9d8', '#fff3bf', '#e5dbff'].map(c => `<button class="swb" data-nf="${c}" style="background:${c}" aria-label="Füllung"></button>`).join('')}</div><h3>Tastatur</h3><p class="mute" style="margin:0 4px">V Auswahl · H Hand · P Stift · M Marker · E Radierer · L Lasso · N Notiz · T Text · R/O/D Formen · A Pfeil · Strg+G gruppieren · Strg+D duplizieren · Strg+L sperren · Alt+S Auswahl · Alt+Q Lasso · Alt+Plus/Minus Zoom · Umschalt+1 alles</p>`;
    $$('[data-note]', p).forEach(b => b.onclick = () => { opts.note = b.dataset.note; toast('Notizfarbe gesetzt'); }); $$('[data-nf]', p).forEach(b => b.onclick = () => { opts.fill = b.dataset.nf; toast('Füllung für neue Formen gesetzt'); }); return; }
  const one = s.length === 1 ? s[0] : null; const notes = s.filter(i => i.type === 'note');
  p.innerHTML = `<h3>${s.length === 1 ? { note: 'Haftnotiz', text: 'Text', rect: 'Rechteck', ellipse: 'Ellipse', triangle: 'Dreieck', line: 'Linie', arrow: 'Pfeil', ink: 'Freihand', image: 'Bild' }[one.type] : `${s.length} Objekte`}</h3>
    ${notes.length ? `<div class="sw-row">${NOTE.map(c => `<button class="swb" data-fill="${c}" style="background:${c}" aria-label="Farbe"></button>`).join('')}</div><div class="row2"><button class="os-btn" data-act="vote+">Zustimmen +1</button><button class="os-btn" data-act="vote-">−1</button></div>` : ''}
    ${s.some(i => ['rect', 'ellipse', 'triangle'].includes(i.type)) ? `<h3>Füllung</h3><div class="sw-row"><button class="swb" data-fill="none" style="background:linear-gradient(135deg,transparent 45%,#e03131 45% 55%,transparent 55%)" aria-label="ohne"></button>${['#ffe3e3', '#d0ebff', '#d3f9d8', '#fff3bf', '#e5dbff', '#1c1c1f'].map(c => `<button class="swb" data-fill="${c}" style="background:${c}" aria-label="Füllung"></button>`).join('')}</div>` : ''}
    ${s.some(i => i.size) ? `<div class="field"><label>Textgröße</label><input type="range" min="10" max="72" value="${s.find(i => i.size).size}" id="tsize"></div>` : ''}
    <h3>Anordnen</h3><div class="grid3">${[['l', 'Links'], ['c', 'Mitte'], ['r', 'Rechts'], ['t', 'Oben'], ['m', 'Mittig'], ['b', 'Unten'], ['dh', '↔ verteilen'], ['dv', '↕ verteilen']].map(([k, l]) => `<button class="os-btn" data-al="${k}">${l}</button>`).join('')}</div>
    <div class="grid3" style="margin-top:6px"><button class="os-btn" data-act="front">Nach vorn</button><button class="os-btn" data-act="back">Nach hinten</button><button class="os-btn" data-act="group">Gruppieren</button><button class="os-btn" data-act="ungroup">Lösen</button><button class="os-btn" data-act="lock">${s.every(i => i.locked) ? 'Entsperren' : 'Sperren'}</button><button class="os-btn" data-act="dup">Duplizieren</button><button class="os-btn" data-act="png">Als Bild</button><button class="os-btn" data-act="del" style="color:var(--danger)">Löschen</button></div>`;
  $$('[data-fill]', p).forEach(b => b.onclick = () => applyStyle({ fill: b.dataset.fill })); $$('[data-al]', p).forEach(b => b.onclick = () => align(b.dataset.al));
  $('#tsize')?.addEventListener('change', e => applyStyle({ size: +e.target.value }));
  const acts = { 'vote+': () => vote(1), 'vote-': () => vote(-1), front: () => order(true), back: () => order(false), group: () => group(true), ungroup: () => group(false), lock, dup: () => dup(), del, png: () => exportPNG(selected()).then(b => api.download('Auswahl.png', b)) };
  $$('[data-act]', p).forEach(b => b.onclick = acts[b.dataset.act]);
}
function ctx(e) { e.preventDefault(); const it = hit(e); if (it && !sel.has(it.id)) { sel = new Set([it.id]); render(); }
  $('.bctx')?.remove(); const m = document.createElement('div'); m.className = 'os-pop open bctx'; Object.assign(m.style, { position: 'fixed', left: e.clientX + 'px', top: e.clientY + 'px', right: 'auto' });
  const items = sel.size ? [['Ausschneiden', 'cut', isMac ? '⌘X' : 'Strg+X'], ['Kopieren', 'copy', isMac ? '⌘C' : 'Strg+C'], ['Einfügen', 'paste', isMac ? '⌘V' : 'Strg+V'], ['Duplizieren', 'dup', isMac ? '⌘D' : 'Strg+D'], '-', ['Gruppieren', 'group', isMac ? '⌘G' : 'Strg+G'], ['Gruppierung aufheben', 'ungroup', isMac ? '⇧⌘G' : 'Umschalt+Strg+G'], ['In den Vordergrund', 'front', ''], ['In den Hintergrund', 'back', ''], ['Sperren/Entsperren', 'lock', isMac ? '⌘L' : 'Strg+L'], ['Als Bild speichern', 'png', ''], '-', ['Löschen', 'del', 'Entf']] : [['Einfügen', 'paste', isMac ? '⌘V' : 'Strg+V'], ['Alles auswählen', 'all', isMac ? '⌘A' : 'Strg+A'], ['Alles zeigen', 'fit', '⇧1']];
  m.innerHTML = items.map(x => x === '-' ? '<hr>' : `<button data-c="${x[1]}"><span>${x[0]}</span><kbd>${x[2]}</kbd></button>`).join(''); document.body.appendChild(m);
  const run = { cut: () => { copy(); del(); }, copy, paste: () => pasteInternal(), dup: () => dup(), group: () => group(true), ungroup: () => group(false), front: () => order(true), back: () => order(false), lock, png: () => exportPNG(selected()).then(b => api.download('Auswahl.png', b)), del, all: () => { sel = new Set(board.items.map(i => i.id)); render(); }, fit: () => fitAll() };
  $$('button', m).forEach(b => b.onclick = () => { m.remove(); run[b.dataset.c](); }); setTimeout(() => addEventListener('pointerdown', () => m.remove(), { once: true }), 0); }
function copy() { clip = clone(selected()); navigator.clipboard?.writeText(JSON.stringify({ openboards: clip })).catch(() => {}); toast(`${clip.length} kopiert`); }
function pasteInternal() { if (clip?.length) dup(clip, 30); }
async function paste(e) { if (!document.body.dataset.doc || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); return placeImage(await readURL(f)); } const t = e.clipboardData?.getData('text/plain'); if (t) { e.preventDefault(); try { const j = JSON.parse(t); if (j.openboards) { clip = j.openboards; return pasteInternal(); } } catch {} const c = toWorld(innerWidth / 2, innerHeight / 2); board.items.push({ id: uid(), type: 'note', x: c.x - 90, y: c.y - 90, w: 180, h: 180, fill: opts.note, text: t.slice(0, 500), size: 18 }); api.commit('Einfügen'); render(); } }
async function addImage() { const f = await pickFile('image/*'); if (f) placeImage(await readURL(f)); }
function placeImage(src) { const im = new Image(); im.onload = () => { const c = toWorld(innerWidth / 2, innerHeight / 2); const k = Math.min(1, 420 / Math.max(im.width, im.height)); const it = { id: uid(), type: 'image', x: c.x - im.width * k / 2, y: c.y - im.height * k / 2, w: im.width * k, h: im.height * k, src }; board.items.push(it); sel = new Set([it.id]); api.commit('Bild'); render(); }; im.src = src; }
function key(e) {
  if (!document.body.dataset.doc || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('.os-dlg')) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space' && !spaceHand && tool !== 'hand') { e.preventDefault(); spaceHand = true; prevTool = tool; setTool('hand'); return; }
  if (e.altKey && k === 's') { e.preventDefault(); return setTool('select'); } if (e.altKey && k === 'q') { e.preventDefault(); return setTool('lasso'); }
  if (e.altKey && (e.key === '+' || e.key === '=')) { e.preventDefault(); return zoomBy(1.2); } if (e.altKey && e.key === '-') { e.preventDefault(); return zoomBy(1 / 1.2); }
  if (e.shiftKey && e.key === '!' || e.shiftKey && e.code === 'Digit1') { e.preventDefault(); return fitAll(); }
  if (e.shiftKey && e.code === 'Digit2' && sel.size) { e.preventDefault(); return fitAll(selected()); }
  if (mod(e)) { if (k === 'a') { e.preventDefault(); sel = new Set(board.items.map(i => i.id)); render(); } else if (k === 'd') { e.preventDefault(); dup(); } else if (k === 'g') { e.preventDefault(); group(!e.shiftKey); } else if (k === 'l') { e.preventDefault(); lock(); } else if (k === 'c' && sel.size) { e.preventDefault(); copy(); } else if (k === 'x' && sel.size) { e.preventDefault(); copy(); del(); } else if (k === ']') { e.preventDefault(); order(true); } else if (k === '[') { e.preventDefault(); order(false); } else if (k === '0') { e.preventDefault(); view.z = 1; applyView(); } return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return del(); }
  if (e.key === 'Escape') { sel.clear(); setTool('select'); return render(); }
  if (e.key.startsWith('Arrow') && sel.size) { e.preventDefault(); const d = e.shiftKey ? 10 : 1; const [dx, dy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; selected().filter(i => !i.locked).forEach(i => { if (i.points) i.points = i.points.map(([x, y]) => [x + dx, y + dy]); else { i.x += dx; i.y += dy; } }); api.commit('Verschieben'); return render(); }
  const t = TOOLS.find(x => x[3].toLowerCase() === k); if (t && !e.altKey) setTool(t[0]);
}
// ---------- Vorlagen ----------
const N = (x, y, text, fill = NOTE[0], w = 170, h = 120) => ({ id: uid(), type: 'note', x, y, w, h, fill, text, size: 16 });
const TX = (x, y, text, size = 28, w = 600) => ({ id: uid(), type: 'text', x, y, w, h: size * 1.6, color: '#1c1c1f', text, size, bold: true });
const R = (x, y, w, h, fill) => ({ id: uid(), type: 'rect', x, y, w, h, color: '#adb5bd', sw: 1.5, fill, r: 18 });
const TPL = {
  'Brainstorming': () => [TX(-420, -330, 'Brainstorming: Ideen für das Sommerfest'), ...['Essen', 'Musik', 'Kinder', 'Ort'].map((h, i) => [R(-420 + i * 215, -250, 200, 460, '#f8f9fa'), TX(-405 + i * 215, -240, h, 20, 180)]).flat(), N(-410, -180, 'Foodtrucks', NOTE[0]), N(-195, -180, 'Live-Band am Abend', NOTE[4]), N(20, -180, 'Kinderschminken', NOTE[3]), N(235, -180, 'Park am See', NOTE[1]), N(-410, -40, 'Vegetarische Auswahl', NOTE[0])],
  'Retrospektive': () => [TX(-430, -320, 'Retrospektive Sprint 24'), ...[['Lief gut', '#d3f9d8'], ['Verbessern', '#fff3bf'], ['Maßnahmen', '#d0ebff']].map(([h, c], i) => [R(-430 + i * 290, -240, 270, 470, c), TX(-410 + i * 290, -230, h, 22, 240)]).flat(), N(-415, -170, 'Releases pünktlich', NOTE[3], 240, 90), N(-125, -170, 'Zu viele Meetings', NOTE[0], 240, 90), N(165, -170, 'Fokuszeit Di + Do', NOTE[4], 240, 90)],
  'Projektplanung': () => [TX(-480, -300, 'Projektplan Website-Relaunch'), ...['Januar', 'Februar', 'März', 'April'].map((m, i) => TX(-470 + i * 250, -230, m, 18, 200)), ...[['Konzept', 0, 1], ['Design', 1, 2], ['Umsetzung', 2, 3.6], ['Test', 3, 4]].map(([t, a, b], i) => ({ id: uid(), type: 'rect', x: -470 + a * 250, y: -180 + i * 80, w: (b - a) * 250 - 20, h: 56, color: '#1971c2', sw: 0, fill: ['#d0ebff', '#e5dbff', '#d3f9d8', '#ffe3e3'][i], text: t, size: 16, r: 12 }))],
  'Eisbrecher': () => [TX(-300, -260, 'Wie fühlst du dich heute? Setze eine Notiz!'), ...['Sonnig', 'Wechselhaft', 'Regnerisch', 'Stürmisch'].map((t, i) => ({ id: uid(), type: 'ellipse', x: -300 + i * 160, y: -160, w: 140, h: 140, color: '#868e96', sw: 2, fill: ['#fff3bf', '#e7f5ff', '#d0ebff', '#e5dbff'][i], text: t, size: 15 }))],
};
async function templates() {
  const { dialog } = await import('../../shared/core.js');
  const v = await dialog({ title: 'Vorlage einfügen', body: `<div class="os-list">${Object.keys(TPL).map(k => `<button data-t="${k}"><span>${k}</span><small class="mute">einfügen</small></button>`).join('')}</div>`, actions: [{ label: 'Abbrechen', value: null }] });
  void v;
}
document.addEventListener('click', e => { const b = e.target.closest?.('[data-t]'); if (!b || !TPL[b.dataset.t]) return; $('.os-dlg')?.remove(); const items = TPL[b.dataset.t](); const off = board.items.length ? bbox(board.items).y + bbox(board.items).h + 200 + 330 : 0; items.forEach(i => { if (i.points) return; i.y += off; }); board.items.push(...items); sel = new Set(items.map(i => i.id)); api.commit('Vorlage'); render(); fitAll(items); });
// ---------- Export ----------
function exportSVG(items = board.items) { const b = bbox(items.length ? items : [{ x: 0, y: 0, w: 100, h: 100 }]); const pad = 40; return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}" width="${Math.round(b.w + pad * 2)}" height="${Math.round(b.h + pad * 2)}"><defs></defs><rect x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" fill="#ffffff"/>${items.map(itemSVG).join('')}</svg>`; }
function exportPNG(items = board.items, scale = 2) { return new Promise((res, rej) => { const s = exportSVG(items); const m = /width="(\d+)" height="(\d+)"/.exec(s); const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = m[1] * scale; c.height = m[2] * scale; const g = c.getContext('2d'); g.scale(scale, scale); g.drawImage(im, 0, 0); c.toBlob(res, 'image/png'); }; im.onerror = rej; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); }); }
const SAMPLE = () => { const items = [...TPL['Brainstorming'](), ...TPL['Retrospektive']().map(i => ({ ...i, y: i.y + 720 }))]; const a = items.find(i => i.text === 'Foodtrucks'), b = items.find(i => i.text === 'Vegetarische Auswahl'); items.push({ id: uid(), type: 'arrow', x: 0, y: 0, w: 1, h: 1, color: '#e03131', sw: 3, from: a.id, to: b.id }); a.votes = 3; items.push({ id: uid(), type: 'ink', color: '#e03131', sw: 3, points: Array.from({ length: 40 }, (_, i) => [260 + Math.cos(i / 40 * 6.3) * 110, -120 + Math.sin(i / 40 * 6.3) * 75]) }); return { items, view: { x: 0, y: 0, z: .7 } }; };

// ---------- Menüband ----------
const ctr = () => toWorld(innerWidth / 2, innerHeight / 2 + 40);
function putItem(it) { board.items.push(it); sel = new Set([it.id]); api.commit('Einfügen'); render(); }
function putNote(fill = opts.note) { const c = ctr(); putItem(N(c.x - 85, c.y - 60, 'Notiz', fill)); }
function putShape(type) { const c = ctr(); const base = { id: uid(), type, x: c.x - 90, y: c.y - 60, w: 180, h: 120, color: opts.color, sw: opts.width, fill: opts.fill || 'none', r: type === 'rect' ? 12 : 0 }; putItem(base); }
function putText() { const c = ctr(); putItem(TX(c.x - 150, c.y - 20, 'Text', 24, 300)); }
function putFrame() { const c = ctr(); const r = R(c.x - 300, c.y - 200, 600, 400, '#f8f9fa'); board.items.push(r); const t = TX(c.x - 290, c.y - 190, 'Rahmen', 18, 280); board.items.push(t); const g = uid(); r.group = g; t.group = g; sel = new Set([r.id]); api.commit('Rahmen'); render(); }
function putTable(rows = 3, cols = 3) { const c = ctr(); const w = 140, h = 56; const g = uid(); const items = []; for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const it = { ...R(c.x - cols * w / 2 + k * w, c.y - rows * h / 2 + r * h, w, h, r === 0 ? '#e7f0ff' : '#ffffff'), r: 0, group: g }; items.push(it); } board.items.push(...items); sel = new Set(items.map(i => i.id)); api.commit('Tabelle'); render(); }
function putArrow() { const c = ctr(); putItem({ id: uid(), type: 'arrow', x: c.x - 90, y: c.y, w: 180, h: 0, x2: c.x + 90, y2: c.y, color: opts.color, sw: opts.width }); }
function putLine() { const c = ctr(); putItem({ id: uid(), type: 'line', x: c.x - 90, y: c.y, w: 180, h: 0, x2: c.x + 90, y2: c.y, color: opts.color, sw: opts.width }); }
function selectAllB() { sel = new Set(board.items.map(i => i.id)); render(); }
function invertSel() { sel = new Set(board.items.filter(i => !sel.has(i.id)).map(i => i.id)); render(); }
function selectType(t) { sel = new Set(board.items.filter(i => i.type === t).map(i => i.id)); render(); toast(`${sel.size} Objekt(e) gewählt`); }
function sameSizeB(k) { const s = selected().filter(i => !i.points && i.w); if (s.length < 2) return toast('Mindestens zwei Objekte auswählen'); const r0 = s[0]; s.forEach(i => { if (k !== 'h') i.w = r0.w; if (k !== 'w') i.h = r0.h; }); api.commit('Größe angleichen'); render(); }
function nudgeB(dx, dy) { const s = selected().filter(i => !i.locked); if (!s.length) return toast('Nichts gewählt'); s.forEach(i => { if (i.points) i.points = i.points.map(([x, y]) => [x + dx, y + dy]); else { i.x += dx; i.y += dy; if (i.x2 !== undefined) { i.x2 += dx; i.y2 += dy; } } }); api.commit('Verschieben'); render(); }
function fontStepB(d) { const s = selected().filter(i => i.size); if (!s.length) return toast('Text oder Notiz wählen'); s.forEach(i => i.size = Math.max(8, Math.min(120, i.size + d))); api.commit('Schriftgröße'); render(); }
function setProp(k, v) { const s = selected().filter(i => !i.locked); if (!s.length) return toast('Nichts gewählt'); s.forEach(i => i[k] = v); api.commit('Format'); render(); }
function setBg(m) { board.bgp = m; $('#bc').dataset.bg = m; api.commit('Hintergrund'); }
async function timerDlg() { const v = await ask('Zeitgeber', 'Minuten', '5'); const m = parseFloat(v); if (!m) return; let left = Math.round(m * 60); const el = document.createElement('div'); el.className = 'btimer'; el.innerHTML = '<b></b><button title="Stopp">×</button>'; document.body.appendChild(el); const upd = () => el.firstChild.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`; upd(); const t = setInterval(() => { left--; upd(); if (left <= 0) { clearInterval(t); el.classList.add('done'); try { const a = new AudioContext(), o = a.createOscillator(); o.connect(a.destination); o.frequency.value = 880; o.start(); setTimeout(() => o.stop(), 600); } catch {} } }, 1000); el.querySelector('button').onclick = () => { clearInterval(t); el.remove(); }; }
function presentFrames() { const fr = board.items.filter(i => i.type === 'rect' && i.group && board.items.some(t => t.group === i.group && t.type === 'text')); if (!fr.length) return toast('Keine Rahmen vorhanden (Einfügen › Rahmen)'); let k = 0; const go = () => { fitAll([fr[k % fr.length]]); toast(`Rahmen ${k % fr.length + 1} von ${fr.length}`); k++; }; go(); const h = e => { if (e.key === 'ArrowRight' || e.key === ' ') { go(); e.preventDefault(); } else if (e.key === 'Escape') { document.removeEventListener('keydown', h, true); toast('Präsentation beendet'); } }; document.addEventListener('keydown', h, true); }
function clearBoard() { dialog({ title: 'Alles löschen?', body: '<p>Alle Objekte werden entfernt. Rückgängig ist möglich.</p>', actions: [{ label: 'Abbrechen', value: false }, { label: 'Alles löschen', pri: true, value: true }] }).then(ok => { if (ok) { board.items = []; sel.clear(); api.commit('Alles gelöscht'); render(); } }); }
const boardsRibbon = (api2, G, pick) => {
  const tools = G(0), sw = pick('#swatches', '#width');
  const cur = () => selected()[0] || {};
  return [
  { id: 'Start', groups: [
    { label: 'Zwischenablage', rows: 3, items: [B('copy', 'Kopieren', copy, { s: 1 }), B('copy', 'Einfügen', pasteInternal, { s: 1 }), B('copy', 'Duplizieren', () => dup(), { s: 1 }), B('trash', 'Löschen', del, { s: 1 })] },
    { label: 'Werkzeuge', rows: 2, items: tools },
    { label: 'Stift', rows: 2, items: [...sw, B('pen', 'Stift', () => setTool('pen'), { s: 1 }), B('marker', 'Marker', () => setTool('marker'), { s: 1 })] },
    { label: 'Anordnen', rows: 3, items: [B('layers', 'Gruppieren', () => group(true), { s: 1 }), B('layers', 'Gruppierung aufheben', () => group(false), { s: 1 }), B('front', 'Nach vorn', () => order(true), { s: 1 }), B('back', 'Nach hinten', () => order(false), { s: 1 }), B('lock', 'Sperren', lock, { s: 1 }), M('align', 'Ausrichten', [['Links', 'l'], ['Horizontal zentrieren', 'c'], ['Rechts', 'r'], ['Oben', 't'], ['Vertikal zentrieren', 'm'], ['Unten', 'b'], ['Horizontal verteilen', 'dh'], ['Vertikal verteilen', 'dv']].map(([l, k]) => ({ label: l, run: () => align(k) })), { s: 1 })] },
    { label: 'Auswahl', rows: 3, items: [B('grid', 'Alles', selectAllB, { s: 1 }), B('grid', 'Umkehren', invertSel, { s: 1 }), M('list', 'Nach Typ', [['note', 'Haftnotizen'], ['text', 'Texte'], ['rect', 'Rechtecke'], ['ellipse', 'Ellipsen'], ['image', 'Bilder'], ['ink', 'Zeichnungen']].map(([t, l]) => ({ label: l, run: () => selectType(t) })), { s: 1 })] },
  ] },
  { id: 'Einfügen', groups: [
    { label: 'Notizen', items: [B('note', 'Haftnotiz', () => putNote()), M('fill', 'Notizfarbe', NOTE.map((c, i) => ({ label: ['Gelb', 'Orange', 'Rosa', 'Grün', 'Blau', 'Violett'][i], run: () => { opts.note = c; putNote(c); } })))] },
    { label: 'Text', items: [B('text', 'Text', putText), B('hr', 'Rahmen', putFrame)] },
    { label: 'Formen', items: [B('rect', 'Rechteck', () => putShape('rect')), B('ellipse', 'Ellipse', () => putShape('ellipse')), B('arrow', 'Dreieck', () => putShape('triangle')), B('arrow', 'Pfeil', putArrow), B('line', 'Linie', putLine)] },
    { label: 'Tabellen', items: [M('table', 'Tabelle', [[2, 2], [3, 3], [4, 3], [5, 4]].map(([r, c]) => ({ label: `${r} × ${c}`, run: () => putTable(r, c) })))] },
    { label: 'Medien', items: [B('image', 'Bild', () => setTool('image'))] },
    { label: 'Moderation', items: [B('plus', 'Abstimmen +1', () => vote(1)), B('trash', 'Stimme −1', () => vote(-1)), B('clock', 'Zeitgeber', timerDlg)] },
    { label: 'Vorlagen', items: [B('page', 'Vorlagen', templates)] },
  ] },
  { id: 'Zeichnen', groups: [
    { label: 'Stifte', items: [B('pen', 'Stift', () => setTool('pen'), { on: () => tool === 'pen' }), B('marker', 'Textmarker', () => setTool('marker'), { on: () => tool === 'marker' }), B('eraser', 'Radierer', () => setTool('eraser'), { on: () => tool === 'eraser' }), B('crop', 'Lasso', () => setTool('lasso'), { on: () => tool === 'lasso' })] },
    { label: 'Stärke', items: [S('Strichstärke', [['2', 'Fein'], ['3', 'Mittel'], ['6', 'Dick'], ['12', 'Breit'], ['20', 'Extra breit']], () => String(opts.width), v => { opts.width = +v; applyStyle({ sw: +v }); }, { w: 100 })] },
    { label: 'Farbe', items: [CL('Stiftfarbe', () => opts.color, v => { opts.color = v; applyStyle({ color: v }); }), ...INK.map(c => B('fill', '', () => { opts.color = c; applyStyle({ color: c }); }, { s: 1, title: c }))] },
  ] },
  { id: 'Format', groups: [
    { label: 'Füllung', items: [CL('Füllfarbe', () => cur().fill && cur().fill !== 'none' ? cur().fill : '#ffffff', v => applyStyle({ fill: v })), B('x', 'Ohne Füllung', () => applyStyle({ fill: 'none' }))] },
    { label: 'Text', rows: 3, items: [B('text', 'A+', () => fontStepB(2), { s: 1 }), B('text', 'A−', () => fontStepB(-2), { s: 1 }), B('bold', 'Fett', () => setProp('bold', !cur().bold), { s: 1, on: () => !!cur().bold }), S('Größe', [['', 'Größe'], ...[12, 14, 16, 20, 24, 32, 48, 72].map(n => [String(n), String(n)])], () => '', v => v && applyStyle({ size: +v }), { w: 66 })] },
    { label: 'Größe und Lage', rows: 3, items: [B('sliders', 'Gleiche Breite', () => sameSizeB('w'), { s: 1 }), B('sliders', 'Gleiche Höhe', () => sameSizeB('h'), { s: 1 }), B('sliders', 'Gleiche Größe', () => sameSizeB('both'), { s: 1 }), B('alignc', '10 px links', () => nudgeB(-10, 0), { s: 1 }), B('alignc', '10 px rechts', () => nudgeB(10, 0), { s: 1 }), B('alignc', '10 px hoch', () => nudgeB(0, -10), { s: 1 }), B('alignc', '10 px runter', () => nudgeB(0, 10), { s: 1 })] },
  ] },
  { id: 'Ansicht', groups: [
    { label: 'Zoom', items: [B('zoomin', 'Vergrößern', () => zoomBy(1.2)), B('zoomout', 'Verkleinern', () => zoomBy(1 / 1.2)), B('search', '100 %', () => { view.z = 1; applyView(); }), B('grid', 'Alles zeigen', () => fitAll()), B('crop', 'Auswahl zeigen', () => sel.size ? fitAll(selected()) : toast('Nichts gewählt'))] },
    { label: 'Hintergrund', items: [['dots', 'Punkte'], ['grid', 'Raster'], ['lines', 'Linien'], ['none', 'Leer']].map(([m, l]) => B('grid', l, () => setBg(m), { on: () => (board.bgp || 'dots') === m })) },
    { label: 'Präsentieren', items: [B('play', 'Rahmen für Rahmen', presentFrames)] },
    { label: 'Bereiche', items: [B('list', 'Eigenschaften', () => $('#props').classList.toggle('hide'), { on: () => !$('#props')?.classList.contains('hide') })] },
  ] },
  { id: 'Board', groups: [
    { label: 'Aufräumen', items: [B('trash', 'Alles löschen', clearBoard)] },
    { label: 'Exportieren', items: [B('image', 'SVG', () => window.__openApp.exportAs('svg')), B('image', 'PNG', () => window.__openApp.exportAs('png')), B('code', 'JSON', () => window.__openApp.exportAs('json')), B('copy', 'Auswahl als SVG kopieren', async () => { try { await navigator.clipboard.writeText(exportSVG(sel.size ? selected() : board.items)); toast('SVG kopiert'); } catch { toast('Zwischenablage nicht erlaubt'); } })] },
  ] },
  ];
};

createApp({
  id: 'openboards', ribbon: boardsRibbon, name: 'OpenBoards', icon: '../../shared/icons/OpenBoards.svg', accent: '#e8a400', sampleName: 'Sommerfest-Board',
  tagline: 'Ideen sammeln, skizzieren und ordnen auf einer unendlichen Tafel.',
  keys: [['Auswahl', 'V oder Alt+S'], ['Hand / verschieben', 'H oder Leertaste'], ['Stift', 'P'], ['Textmarker', 'M'], ['Radierer', 'E'], ['Lasso', 'L'], ['Haftnotiz', 'N'], ['Text', 'T'], ['Rechteck / Ellipse / Dreieck', 'R / O / D'], ['Pfeil, Verbinder', 'A'], ['Bild', 'I'], ['Zoom', 'Alt+Plus / Alt+Minus, Strg+Mausrad'], ['Alles zeigen', 'Umschalt+1'], ['Auswahl zeigen', 'Umschalt+2'], ['Gruppieren / lösen', `${isMac ? '⌘' : 'Strg+'}G / ${isMac ? '⇧⌘' : 'Umschalt+Strg+'}G`], ['Duplizieren', `${isMac ? '⌘' : 'Strg+'}D`], ['Sperren', `${isMac ? '⌘' : 'Strg+'}L`], ['Nach vorn / hinten', `${isMac ? '⌘' : 'Strg+'}] / [`]],
  empty: () => ({ items: [], view: { x: 0, y: 0, z: 1 } }), sample: SAMPLE,
  mount, load(d) { board = d; $('#bc')?.setAttribute('data-bg', d.bgp || 'dots'); if (d.view && !board.__viewed) view = { ...d.view }; [...sel].forEach(id => byId(id) || sel.delete(id)); applyView(); render(); if (!mount.fitted) { mount.fitted = true; if (innerWidth <= 760 || !d.view || d.fit) { delete board.fit; requestAnimationFrame(() => fitAll()); } } }, get: () => ({ ...board, view }),
  imports: [
    { label: 'OpenBoards-Datei (.json)', accept: '.json', run: async f => { const d = JSON.parse(await readText(f)); if (!Array.isArray(d.items)) throw new Error('Keine OpenBoards-Datei'); return d; } },
    { label: 'Bild auf das Board', accept: 'image/*', run: async (f, cur) => { const src = await readURL(f); if (!cur) return { items: [{ id: uid(), type: 'image', x: -200, y: -150, w: 400, h: 300, src }], view: { x: 0, y: 0, z: 1 } }; placeImage(src); return null; } },
    { label: 'Text als Haftnotizen (.txt, .md)', accept: '.txt,.md', run: async (f, cur) => { const lines = (await readText(f)).split('\n').map(l => l.replace(/^[-*#\s]+/, '').trim()).filter(Boolean).slice(0, 60); const items = lines.map((t, i) => N(-400 + (i % 5) * 190, -200 + Math.floor(i / 5) * 140, t, NOTE[i % 6])); if (cur) { cur.items.push(...items); return { __merge: true, doc: cur }; } return { items, view: { x: 0, y: 0, z: .8 } }; } },
  ],
  exports: [
    { label: 'Vektorgrafik (.svg)', ext: 'svg', mime: 'image/svg+xml', run: () => exportSVG() },
    { label: 'Bild (.png, 2×)', ext: 'png', mime: 'image/png', run: () => exportPNG() },
    { label: 'OpenBoards-Datei (.json)', ext: 'json', mime: 'application/json', run: () => JSON.stringify({ ...board, view }) },
  ],
});
