// OpenVids · Videoschnitt (Referenz: Final Cut Pro, Premiere Pro, Clipchamp; Kürzel aus docs/recherche/kreativ-shortcuts.md §1/§6 [V])
// Medienbrowser (Video, Bild, Audio, Titel), Viewer, magnetische Hauptspur + verbundene Ebenen (Titel/Bilder) + Audiospur,
// Werkzeuge A (Auswahl), B (Klinge), T (Trimmen); ⌘B/Strg+B teilen, E anhängen, W einfügen, D überschreiben, Q verbinden, J/K/L, I/O, M,
// N Einrasten, ⌘T Überblendung, Umschalt+Z einpassen; Inspektor: Lautstärke, Deckkraft, Position/Skalierung, Ken-Burns, Titeltext, Tempo;
// Export in Echtzeit per MediaRecorder (MP4, wenn der Browser es kann, sonst WebM), Einzelbild PNG, Projekt als ZIP mit Medien.
import { HAS_FILTER, applyFilter } from '../../shared/canvasfx.js';
import { ask, createApp, $, $$, esc, ic, uid, zip, unzip, readText, readBuf, toast, dialog, mod, isMac, clone, pickFile, IC, B, M, S, NUM, CL, T } from '../../shared/core.js';

let doc, api, vc, vg, els = new Map(), urls = new Map(), thumbs = new Map(), playhead = 0, playing = null, pxs = 60, scrollX = 0, selClip = null, tool = 'select', range = null, snapOn = true, jkl = 0, loopOn = false, clipboard = null;
const W = () => doc.res[0], H = () => doc.res[1], FPS = () => doc.fps || 30;
const fmtT = s => { s = Math.max(0, s); const f = Math.floor((s % 1) * FPS()), m = Math.floor(s / 60), r = Math.floor(s % 60); return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}:${String(f).padStart(2, '0')}`; };
const primary = () => doc.tracks.find(t => t.kind === 'primary');
// Hauptspur ist magnetisch: Startzeiten ergeben sich aus der Reihenfolge (abzüglich Überblendungen)
function layout() { let t = 0; for (const c of primary().clips) { const tr = Math.min(c.trans || 0, c.dur / 2); c.start = Math.max(0, t - tr); t = c.start + c.dur; } }
const projLen = () => { layout(); return Math.max(1, ...doc.tracks.flatMap(t => t.clips.map(c => c.start + c.dur))); };
// ---------- Medien ----------
function assetURL(id) { if (!urls.has(id)) urls.set(id, URL.createObjectURL(doc.assets[id].blob)); return urls.get(id); }
function mediaEl(id) { if (els.has(id)) return els.get(id); const a = doc.assets[id]; let el; if (a.type === 'image') { el = new Image(); el.src = assetURL(id); } else { el = document.createElement(a.type === 'audio' ? 'audio' : 'video'); el.src = assetURL(id); el.preload = 'auto'; el.playsInline = true; el.crossOrigin = 'anonymous'; } els.set(id, el); return el; }
async function probe(file) { const type = file.type.startsWith('image') ? 'image' : file.type.startsWith('audio') ? 'audio' : 'video'; const id = uid(); doc.assets[id] = { name: file.name, type, blob: file }; if (type === 'image') { doc.assets[id].dur = 5; await new Promise(r => { const i = mediaEl(id); i.onload = r; i.onerror = r; }); } else { const el = mediaEl(id); await new Promise(r => { el.onloadedmetadata = r; el.onerror = r; }); doc.assets[id].dur = isFinite(el.duration) ? el.duration : 10; if (type === 'video') { doc.assets[id].w = el.videoWidth; doc.assets[id].h = el.videoHeight; } } await makeThumb(id); return id; }
async function makeThumb(id) { const a = doc.assets[id]; const c = document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, 160, 90);
  try { if (a.type === 'image') { const i = mediaEl(id); if (!i.complete) await new Promise(r => i.onload = r); fitDraw(g, i, i.naturalWidth, i.naturalHeight, 160, 90); } else if (a.type === 'video') { const v = mediaEl(id); v.currentTime = Math.min(1, (a.dur || 1) / 3); await new Promise(r => { v.onseeked = r; setTimeout(r, 1500); }); fitDraw(g, v, v.videoWidth, v.videoHeight, 160, 90); } else { g.fillStyle = '#12a594'; for (let x = 0; x < 160; x += 3) { const h = 10 + Math.abs(Math.sin(x * .3) * Math.sin(x * .07)) * 60; g.fillRect(x, 45 - h / 2, 2, h); } } } catch {}
  thumbs.set(id, c.toDataURL('image/jpeg', .7)); }
function fitDraw(g, src, sw, sh, w, h, mode = 'cover') { const k = mode === 'cover' ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh); g.drawImage(src, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k); }
// ---------- Bild zu Zeit t ----------
function activeAt(t, kinds) { return doc.tracks.filter(tr => kinds.includes(tr.kind)).flatMap(tr => tr.clips.filter(c => t >= c.start && t < c.start + c.dur).map(c => ({ tr, c }))); }
const PRESETS = { sw: 'grayscale(1)', sepia: 'sepia(.85)', kalt: 'hue-rotate(-12deg) saturate(1.1) brightness(1.03)', warm: 'sepia(.35) saturate(1.25) hue-rotate(-8deg)', kontrast: 'contrast(1.35) saturate(1.1)', verblasst: 'contrast(.8) brightness(1.1) saturate(.7)', invert: 'invert(1)', dramatisch: 'contrast(1.4) saturate(.75) brightness(.92)', lebendig: 'saturate(1.6) contrast(1.08)' };
const filterStr = c => [PRESETS[c.filter] || '', c.bright ? `brightness(${1 + c.bright / 100})` : '', c.contrast ? `contrast(${1 + c.contrast / 100})` : '', c.sat ? `saturate(${1 + c.sat / 100})` : '', c.hue ? `hue-rotate(${c.hue}deg)` : '', c.blur ? `blur(${c.blur}px)` : ''].filter(Boolean).join(' ');
function shapePath(g, c) { const w = c.w || 400, h = c.h || 240, x = -w / 2, y = -h / 2; g.beginPath();
  switch (c.shape) {
    case 'ellipse': case 'ring': g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); break;
    case 'round': g.roundRect(x, y, w, h, Math.min(w, h) * .18); break;
    case 'tri': g.moveTo(0, y); g.lineTo(w / 2, -y); g.lineTo(x, -y); g.closePath(); break;
    case 'star': for (let i = 0; i < 10; i++) { const r = i % 2 ? .42 : 1, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r * w / 2, Math.sin(a) * r * h / 2); } g.closePath(); break;
    case 'heart': g.moveTo(0, h * .38); g.bezierCurveTo(-w * .62, -h * .05, -w * .3, -h * .55, 0, -h * .2); g.bezierCurveTo(w * .3, -h * .55, w * .62, -h * .05, 0, h * .38); g.closePath(); break;
    case 'arrow': g.moveTo(x, -h * .18); g.lineTo(w * .12, -h * .18); g.lineTo(w * .12, y); g.lineTo(-x, 0); g.lineTo(w * .12, -y); g.lineTo(w * .12, h * .18); g.lineTo(x, h * .18); g.closePath(); break;
    case 'check': g.moveTo(x, 0); g.lineTo(-w * .12, h * .35); g.lineTo(-x, y * .8); break;
    case 'bubble': g.roundRect(x, y, w, h * .78, h * .16); g.moveTo(x + w * .18, y + h * .78); g.lineTo(x + w * .1, -y); g.lineTo(x + w * .36, y + h * .78); break;
    default: g.rect(x, y, w, h);
  } }
function drawShape(g, c) { g.save(); g.translate(W() / 2, H() / 2); shapePath(g, c); const open = c.shape === 'check', ring = c.shape === 'ring', line = c.shape === 'check';
  if (!open && !ring && c.fill !== false) { g.fillStyle = c.color || '#ffffff'; g.fill(); }
  const sw = c.stroke || (open ? 28 : ring ? 16 : 0); if (sw) { g.lineWidth = sw; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = (open || ring || c.fill === false) ? (c.color || '#ffffff') : (c.strokeColor || '#000000'); g.stroke(); } void line; g.restore(); }
function drawTitle(g, c, local) {
  const base = c.size || 96, fam = c.font || 'system-ui, sans-serif'; if (c.bg) { g.fillStyle = c.bg; g.fillRect(0, 0, W(), H()); }
  let text = c.text || ''; if (c.upper) text = text.toUpperCase();
  const an = c.anim || '', ad = c.animDur || .8, p = Math.min(1, local / ad), e = 1 - Math.pow(1 - p, 3); let dx = 0, dy = 0, sc = 1, al = 1;
  if (an === 'up') { dy = (1 - e) * H() * .08; al = e; } else if (an === 'down') { dy = -(1 - e) * H() * .08; al = e; } else if (an === 'left') { dx = -(1 - e) * W() * .1; al = e; } else if (an === 'right') { dx = (1 - e) * W() * .1; al = e; } else if (an === 'zoom') { sc = .6 + .4 * e; al = e; } else if (an === 'fade') al = e;
  else if (an === 'type') text = text.slice(0, Math.ceil(text.length * p));
  const lines = text.split('\n'), lh = base * 1.1, total = lines.length * lh; const align = c.align || 'center'; const x = align === 'left' ? W() * .08 : align === 'right' ? W() * .92 : W() / 2;
  let yc = H() * (c.pos ?? .5) + dy; if (an === 'roll') yc = H() + total / 2 - (local / c.dur) * (H() + total); const y0 = yc - (lines.length - 1) * base * .6;
  g.save(); g.globalAlpha *= al; if (sc !== 1) { g.translate(W() / 2, H() / 2); g.scale(sc, sc); g.translate(-W() / 2, -H() / 2); } g.translate(dx, 0);
  g.textAlign = align; g.textBaseline = 'middle'; const ls = c.spacing || 0, hasLS = 'letterSpacing' in g; if (hasLS) g.letterSpacing = ls + 'px';
  // Laufweite ohne Browserunterstützung: Zeichen einzeln setzen
  const put = (fn, l, y) => { if (hasLS || !ls) return g[fn](l, x, y); const ch = [...l], tw = g.measureText(l).width + ls * ch.length; let cx = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2; g.textAlign = 'left'; for (const z of ch) { g[fn](z, cx, y); cx += g.measureText(z).width + ls; } g.textAlign = align; };
  const fnt = i => `${c.italic ? 'italic ' : ''}${i ? 500 : (c.weight ?? 800)} ${base * (i ? .45 : 1)}px ${fam}`;
  if (c.box) { let mw = 0; lines.forEach((l, i) => { g.font = fnt(i); mw = Math.max(mw, g.measureText(l).width); }); const bx = align === 'left' ? x - 24 : align === 'right' ? x - mw - 24 : x - mw / 2 - 24; g.fillStyle = c.box; g.beginPath(); g.roundRect(bx, y0 - lh * .6, mw + 48, (lines.length - 1) * lh + lh * 1.2, 12); g.fill(); }
  g.fillStyle = c.color || '#fff'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = (c.bg || c.box || c.shadow === false) ? 0 : 18;
  lines.forEach((l, i) => { g.font = fnt(i); if (c.stroke > 0) { g.lineWidth = c.stroke * 2; g.lineJoin = 'round'; g.strokeStyle = c.strokeColor || '#000000'; put('strokeText', l, y0 + i * lh); } put('fillText', l, y0 + i * lh); });
  g.restore(); }
let live = false, fxC = null; // Zwischenfläche für Filter ohne Browserunterstützung (WebKit); beim Abspielen in halber Auflösung
function drawClipSoft(g, c, t, alpha, tin, f) {
  const k = !playing && !live ? 1 : f.includes('blur') ? .25 : .5, w = Math.round(W() * k), h = Math.round(H() * k); fxC ||= document.createElement('canvas'); if (fxC.width !== w || fxC.height !== h) { fxC.width = w; fxC.height = h; }
  const q = fxC.getContext('2d', { willReadFrequently: true }); q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.clearRect(0, 0, w, h); q.setTransform(w / W(), 0, 0, h / H(), 0, 0);
  drawClip(q, { ...c, filter: '', bright: 0, contrast: 0, sat: 0, hue: 0, blur: 0, opacity: 1, fadeIn: 0, fadeOut: 0 }, t, 1, tin); applyFilter(q, f, w / W());
  const local = t - c.start; let fade = 1; if (c.fadeIn && local < c.fadeIn) fade = local / c.fadeIn; if (c.fadeOut && local > c.dur - c.fadeOut) fade = Math.min(fade, (c.dur - local) / c.fadeOut);
  g.save(); g.globalAlpha = alpha * (c.opacity ?? 1) * Math.max(0, fade); g.drawImage(fxC, 0, 0, W(), H()); g.restore();
}
function drawClip(g, c, t, alpha = 1, tin = null) {
  const soft = !(window.__noFilter ?? !HAS_FILTER) ? '' : filterStr(c); if (soft) return drawClipSoft(g, c, t, alpha, tin, soft);
  const a = c.asset && doc.assets[c.asset]; const local = t - c.start; g.save(); g.globalAlpha = alpha * (c.opacity ?? 1);
  let fade = 1; if (c.fadeIn && local < c.fadeIn) fade = local / c.fadeIn; if (c.fadeOut && local > c.dur - c.fadeOut) fade = Math.min(fade, (c.dur - local) / c.fadeOut); g.globalAlpha *= Math.max(0, fade);
  let sc = (c.scale ?? 1) * (c.kb ? 1 + .12 * (local / c.dur) : 1), ox = c.x || 0, oy = c.y || 0;
  if (tin) { const p = tin.p; if (tin.type === 'slide') ox += (1 - p) * W(); else if (tin.type === 'slideup') oy += (1 - p) * H(); else if (tin.type === 'zoom') { sc *= .5 + .5 * p; g.globalAlpha *= p; } else if (tin.type === 'wipe') { g.beginPath(); g.rect(0, 0, W() * p, H()); g.clip(); } else if (tin.type === 'wipev') { g.beginPath(); g.rect(0, 0, W(), H() * p); g.clip(); } }
  const f = filterStr(c); if (f) g.filter = f;
  g.translate(W() / 2 + ox, H() / 2 + oy); if (c.rot) g.rotate(c.rot * Math.PI / 180); g.scale(sc * (c.flipH ? -1 : 1), sc * (c.flipV ? -1 : 1)); g.translate(-W() / 2, -H() / 2);
  if (c.cl || c.cr || c.ct || c.cb) { g.beginPath(); g.rect(W() * (c.cl || 0) / 100, H() * (c.ct || 0) / 100, W() * (1 - ((c.cl || 0) + (c.cr || 0)) / 100), H() * (1 - ((c.ct || 0) + (c.cb || 0)) / 100)); g.clip(); }
  if (c.type === 'title') drawTitle(g, c, local);
  else if (c.type === 'shape') drawShape(g, c);
  else if (c.type === 'color') { g.fillStyle = c.color || '#000'; g.fillRect(0, 0, W(), H()); }
  else if (a?.type === 'image') { const i = mediaEl(c.asset); if (i.complete && i.naturalWidth) fitDraw(g, i, i.naturalWidth, i.naturalHeight, W(), H(), c.fit || 'cover'); }
  else if (a?.type === 'video') { const v = mediaEl(c.asset); if (v.readyState >= 2) fitDraw(g, v, v.videoWidth, v.videoHeight, W(), H(), c.fit || 'cover'); }
  g.restore();
}
function render(t = playhead, g = vg, only = null) { if (!g) return; g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.fillStyle = doc.bg || '#000'; g.fillRect(0, 0, W(), H());
  const prim = activeAt(t, ['primary']).filter(p => !p.tr.hidden).sort((a, b) => a.c.start - b.c.start); const prog = p => p.c.trans ? Math.min(1, (t - p.c.start) / p.c.trans) : 1;
  prim.forEach((p, i) => { let al = 1, tin = null; const nx = prim[i + 1];
    if (i > 0 && p.c.trans) { const ty = p.c.transType || 'fade', pr = prog(p); if (ty === 'fade') al = pr; else if (ty === 'dip') al = Math.max(0, pr * 2 - 1); else tin = { type: ty, p: pr }; }
    if (nx && nx.c.trans && nx.c.transType === 'dip') al *= 1 - Math.min(1, prog(nx) * 2);
    drawClip(g, p.c, t, al, tin); });
  if (only !== 'primary') activeAt(t, ['overlay']).filter(p => !p.tr.hidden).forEach(p => drawClip(g, p.c, t)); }
// Video-Elemente an die Zeit anpassen (Vorschau beim Scrubben)
function syncMedia(t, play) { const act = activeAt(t, ['primary', 'overlay', 'audio']); const used = new Set();
  for (const { tr, c } of act) { const a = c.asset && doc.assets[c.asset]; if (!a || a.type === 'image') continue; const el = mediaEl(c.asset); used.add(el); const want = c.in + (t - c.start) * (c.speed || 1); el.playbackRate = c.speed || 1; el.muted = !!tr.mute || !!c.muted; const lo = t - c.start; let fv = 1; if (c.fadeIn && lo < c.fadeIn) fv = lo / c.fadeIn; if (c.fadeOut && lo > c.dur - c.fadeOut) fv = Math.min(fv, (c.dur - lo) / c.fadeOut); el.volume = Math.max(0, Math.min(1, (c.vol ?? 1) * (tr.vol ?? 1) * Math.max(0, fv)));
    if (Math.abs(el.currentTime - want) > (play ? .25 : .04)) { try { el.currentTime = want; } catch {} } if (play && el.paused) el.play().catch(() => {}); if (!play && !el.paused) el.pause(); }
  for (const el of els.values()) if (!used.has(el) && el.pause && !el.paused) el.pause(); }
function play() { if (playing) return stop(); const end = range ? range[1] : projLen(); if (playhead >= end - .01) playhead = range ? range[0] : 0; let t0 = performance.now(), p0 = playhead;
  playing = { raf: 0 }; $('#play').innerHTML = ic('pause');
  const loop = () => { if (!playing) return; playhead = p0 + (performance.now() - t0) / 1000 * (jkl || 1); if (loopOn && playhead >= end) { p0 = range ? range[0] : 0; t0 = performance.now(); playhead = p0; } if (playhead >= end || playhead < 0) { playhead = Math.max(0, Math.min(end, playhead)); stop(); drawTL(); return; } syncMedia(playhead, true); render(); drawTL(); follow(); playing.raf = requestAnimationFrame(loop); }; loop(); }
function stop() { if (!playing) return; cancelAnimationFrame(playing.raf); playing = null; jkl = 0; syncMedia(playhead, false); $('#play').innerHTML = ic('play'); }
function seek(t) { playhead = Math.max(0, t); syncMedia(playhead, false); render(); drawTL(); setTimeout(() => { render(); }, 60); }
function follow() { const w = $('#tlc').clientWidth - 90; const x = playhead * pxs - scrollX; if (x > w - 40 || x < 0) scrollX = Math.max(0, playhead * pxs - 120); }
// ---------- Oberfläche ----------
function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools"><div class="seg">${[['select', 'Auswahl', 'A'], ['blade', 'Klinge', 'B'], ['trim', 'Trimmen', 'T']].map(([t, l, k]) => `<button class="tb" data-tool="${t}" title="${l} (${k})">${l}</button>`).join('')}</div><span class="sep"></span>
    <button class="tb" id="bsplit" title="Am Abspielkopf teilen (${isMac ? '⌘B' : 'Strg+B'})">${ic('cut')}</button><button class="tb" id="btitle" title="Titel hinzufügen">${ic('text')} Titel</button><button class="tb" id="btrans" title="Überblendung (${isMac ? '⌘T' : 'Strg+T'})">⧖ Überblendung</button><button class="tb" id="bmark" title="Marker (M)">◆</button><button class="tb on" id="bsnap" title="Einrasten (N)">Einrasten</button><span class="sep"></span><select class="inp" id="res" title="Format"><option value="1920x1080">16:9 1080p</option><option value="1280x720">16:9 720p</option><option value="1080x1920">9:16 Hochformat</option><option value="1080x1080">1:1 Quadrat</option></select></div>
  <div class="os-main"><aside class="side left" id="browser" aria-label="Medien"></aside>
    <div class="canvas" id="stage"><div class="viewer"><canvas id="vc"></canvas><div class="vbar"><button class="tb" id="bhome" title="Anfang (Home)">${ic('tostart')}</button><button class="tb" id="bprev" title="Bild zurück (←)">${ic('fprev')}</button><button class="tb" id="play" title="Wiedergabe (Leertaste)">${ic('play')}</button><button class="tb" id="bnext" title="Bild vor (→)">${ic('fnext')}</button><span class="tc" id="tc">00:00:00</span><span class="mute" id="dur"></span></div></div>
      <div class="timeline" id="tlc"><canvas id="tl"></canvas></div></div>
    <aside class="side" id="insp" aria-label="Inspektor"></aside></div>`;
  vc = $('#vc'); vg = vc.getContext('2d');
  $$('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool)); setTool('select');
  $('#play').onclick = play; $('#bhome').onclick = () => seek(0); $('#bprev').onclick = () => seek(playhead - 1 / FPS()); $('#bnext').onclick = () => seek(playhead + 1 / FPS());
  $('#bsplit').onclick = () => blade(); $('#btitle').onclick = () => addTitle(); $('#btrans').onclick = addTransition; $('#bmark').onclick = addMarker; $('#bsnap').onclick = () => { snapOn = !snapOn; $('#bsnap').classList.toggle('on', snapOn); };
  $('#res').onchange = e => { doc.res = e.target.value.split('x').map(Number); api.commit('Format'); setup(); };
  const tl = $('#tl'); tl.addEventListener('pointerdown', tdown); tl.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey || e.altKey) zoomBy(Math.exp(-e.deltaY * .003)); else { scrollX = Math.max(0, scrollX + (e.deltaX || e.deltaY)); drawTL(); } }, { passive: false });
  document.addEventListener('keydown', key, { signal: api.signal }); new ResizeObserver(() => { drawTL(); sizeViewer(); }).observe($('#stage')); addEventListener('os-theme', drawTL, { signal: api.signal });
  $('#browser').addEventListener('dragstart', e => { const id = e.target.closest('[data-asset]')?.dataset.asset; if (id) e.dataTransfer.setData('text/asset', id); });
  tl.addEventListener('dragover', e => e.preventDefault()); tl.addEventListener('drop', e => { const id = e.dataTransfer.getData('text/asset'); if (!id) return; e.preventDefault(); const h = thit(e); placeAsset(id, h.track?.kind === 'primary' || !h.track ? 'append' : 'connect', h.time); });
}
function setup() { vc.width = W(); vc.height = H(); $('#res').value = `${W()}x${H()}`; sizeViewer(); seek(playhead); browser(); inspector(); }
function sizeViewer() { const st = $('#stage'), v = $('.viewer'); if (!st || !doc) return; const cs = getComputedStyle(st); const aw = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ah = (st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) * .56 - 44; const k = Math.min(aw / W(), ah / H()); vc.style.width = W() * k + 'px'; vc.style.height = H() * k + 'px'; v.style.width = Math.max(320, W() * k) + 'px'; }
function setTool(t) { tool = t; $$('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); $('#tl') && ($('#tl').dataset.tool = t); }
function zoomBy(f) { pxs = Math.max(4, Math.min(600, pxs * f)); drawTL(); }
function browser() {
  const el = $('#browser'); const list = Object.entries(doc.assets);
  el.innerHTML = `<h3>Medien <span class="mute">${list.length}</span></h3><button class="os-btn add" id="imp">${ic('up')} Medien importieren</button><div class="media">${list.map(([id, a]) => `<div class="m" data-asset="${id}" draggable="true" title="${esc(a.name)}"><img src="${thumbs.get(id) || ''}" alt=""><span>${esc(a.name)}</span><small>${a.type === 'image' ? 'Bild' : a.type === 'audio' ? 'Audio' : 'Video'} · ${fmtT(a.dur || 0).slice(0, 5)}</small><div class="mb"><button class="tb mini" data-ins="append" title="Anhängen (E)">E</button><button class="tb mini" data-ins="insert" title="Einfügen am Abspielkopf (W)">W</button><button class="tb mini" data-ins="overwrite" title="Überschreiben (D)">D</button><button class="tb mini" data-ins="connect" title="Verbinden (Q)">Q</button></div></div>`).join('') || '<p class="mute">Videos, Bilder oder Audio importieren oder hierher ziehen.</p>'}</div>
    <h3>Titel</h3><div class="tpl">${[['Großer Titel', { text: 'Titel', size: 120 }], ['Untertitel', { text: 'Untertitel unten', size: 56, pos: .86, align: 'left' }], ['Titelkarte', { text: 'Kapitel 1\nDer Anfang', size: 110, bg: '#111' }]].map(([n, o], i) => `<button class="os-btn" data-tpl="${i}">${n}</button>`).join('')}</div>`;
  $('#imp').onclick = async () => { const { pickFile } = await import('../../shared/core.js'); const fs = await pickFile('video/*,image/*,audio/*', true); if (fs?.length) importFiles(fs); };
  $$('[data-asset]', el).forEach(m => { m.onclick = e => { const k = e.target.dataset.ins; if (k) placeAsset(m.dataset.asset, k); else { previewAsset = m.dataset.asset; } }; m.ondblclick = () => placeAsset(m.dataset.asset, 'append'); });
  const tpls = [{ text: 'Titel', size: 120 }, { text: 'Untertitel unten', size: 56, pos: .86, align: 'left' }, { text: 'Kapitel 1\nDer Anfang', size: 110, bg: '#111' }];
  $$('[data-tpl]', el).forEach(b => b.onclick = () => addTitle(tpls[+b.dataset.tpl]));
}
let previewAsset = null;
async function importFiles(fs) { toast(`${fs.length} Datei(en) werden geladen …`); for (const f of fs) { try { await probe(f); } catch (e) { toast(`${f.name}: ${e.message}`); } } api.commit('Medien importieren'); browser(); }
function clipFor(id) { const a = doc.assets[id]; return { id: uid(), asset: id, type: a.type, name: a.name, in: 0, dur: Math.min(a.dur || 5, a.type === 'image' ? 5 : 1e9), vol: 1, opacity: 1, scale: 1, x: 0, y: 0, kb: a.type === 'image', trans: 0 }; }
function placeAsset(id, how, at = playhead) { const a = doc.assets[id]; const c = clipFor(id); const P = primary();
  if (a.type === 'audio') { const tr = doc.tracks.find(t => t.kind === 'audio'); c.start = how === 'append' ? Math.max(0, ...tr.clips.map(x => x.start + x.dur)) : at; tr.clips.push(c); }
  else if (how === 'connect') { const tr = doc.tracks.find(t => t.kind === 'overlay'); c.start = at; c.scale = .45; c.x = W() * .25; c.y = -H() * .22; c.kb = false; tr.clips.push(c); }
  else if (how === 'append') P.clips.push(c);
  else { layout(); const i = P.clips.findIndex(x => at >= x.start && at < x.start + x.dur); if (i < 0) P.clips.push(c); else { const x = P.clips[i]; const cut = at - x.start; if (how === 'insert') { if (cut > .05) { const b = { ...clone(x), id: uid(), in: x.in + cut * (x.speed || 1), dur: x.dur - cut, trans: 0 }; x.dur = cut; P.clips.splice(i + 1, 0, c, b); } else P.clips.splice(i, 0, c); } else { /* overwrite */ let rest = c.dur; const parts = []; if (cut > .05) { parts.push({ ...x, dur: cut }); } parts.push(c); let j = i, rem = cut; while (j < P.clips.length && rest > 0) { const y = P.clips[j]; const avail = y.dur - (j === i ? rem : 0); if (avail > rest) { parts.push({ ...clone(y), id: uid(), in: y.in + ((j === i ? rem : 0) + rest) * (y.speed || 1), dur: avail - rest, trans: 0 }); rest = 0; j++; break; } rest -= avail; j++; } P.clips.splice(i, j - i, ...parts); } } }
  selClip = c.id; api.commit({ append: 'Anhängen', insert: 'Einfügen', overwrite: 'Überschreiben', connect: 'Verbinden' }[how]); layout(); drawTL(); inspector(); seek(playhead); }
function addTitle(o = { text: 'Titel', size: 120 }) { const tr = doc.tracks.find(t => t.kind === 'overlay'); const c = { id: uid(), type: 'title', name: 'Titel', start: playhead, dur: 4, color: '#ffffff', font: 'system-ui, sans-serif', fadeIn: .5, fadeOut: .5, opacity: 1, scale: 1, x: 0, y: 0, ...o }; if (o.bg) { const P = primary(); layout(); const i = P.clips.findIndex(x => playhead < x.start + x.dur); P.clips.splice(i < 0 ? P.clips.length : i, 0, { ...c, start: 0 }); } else tr.clips.push(c); selClip = c.id; api.commit('Titel'); layout(); drawTL(); inspector(); seek(playhead); }
function addTransition() { const P = primary(); layout(); const i = P.clips.findIndex(c => Math.abs(c.start - playhead) < 1.2 || (selClip === c.id)); const target = i > 0 ? P.clips[i] : P.clips.find((c, k) => k > 0 && playhead < c.start + c.dur); if (!target) return toast('Zwischen zwei Clips der Hauptspur platzieren'); target.trans = target.trans ? 0 : Math.min(1, target.dur / 2); api.commit('Überblendung'); layout(); drawTL(); seek(playhead); toast(target.trans ? 'Überblendung 1 s' : 'Überblendung entfernt'); }
function addMarker() { (doc.markers ||= []).push({ id: uid(), t: playhead }); api.commit('Marker'); drawTL(); }
const find = id => { for (const tr of doc.tracks) { const i = tr.clips.findIndex(c => c.id === id); if (i >= 0) return { tr, i, c: tr.clips[i] }; } return {}; };
function blade(all) { layout(); let n = 0; for (const tr of doc.tracks) { if (tr.locked) continue; if (!all && selClip && !tr.clips.some(c => c.id === selClip) && tr.kind !== 'primary') continue; for (let i = 0; i < tr.clips.length; i++) { const c = tr.clips[i]; if (!all && tr.kind !== 'primary' && c.id !== selClip) continue; if (playhead > c.start + .04 && playhead < c.start + c.dur - .04) { const cut = playhead - c.start; const b = { ...clone(c), id: uid(), start: playhead, in: (c.in || 0) + cut * (c.speed || 1), dur: c.dur - cut, trans: 0, fadeIn: 0 }; c.dur = cut; c.fadeOut = 0; tr.clips.splice(i + 1, 0, b); n++; i++; } } if (!all && n) break; } if (!n) return toast('Am Abspielkopf liegt kein Clip'); api.commit(all ? 'Alle teilen' : 'Teilen'); layout(); drawTL(); }
function delClip(mode = 'plain') { const { tr, i, c } = find(selClip); if (!tr || tr.locked) return; layout(); tr.clips.splice(i, 1);
  if (mode === 'ripple') { if (tr.kind !== 'primary') tr.clips.forEach(x => { if (x.start >= c.start + c.dur - .001) x.start = Math.max(0, x.start - c.dur); }); }
  else if (mode === 'gap' && tr.kind === 'primary') tr.clips.splice(i, 0, { id: uid(), type: 'color', name: 'Lücke', color: '#000000', dur: c.dur, opacity: 1, scale: 1, x: 0, y: 0, trans: 0 });
  selClip = null; api.commit(mode === 'ripple' ? 'Löschen, Lücke schließen' : mode === 'gap' ? 'Durch Lücke ersetzen' : 'Löschen'); layout(); drawTL(); inspector(); seek(playhead); }
// ---------- Zeitleiste ----------
const ROWS = () => [{ kind: 'overlay', h: 44, label: 'Titel / Bilder' }, { kind: 'primary', h: 64, label: 'Hauptspur' }, { kind: 'audio', h: 44, label: 'Audio' }];
function drawTL() {
  const host = $('#tlc'), c = $('#tl'); if (!host || !doc) return; layout(); const w = host.clientWidth, h = host.clientHeight; c.width = w * devicePixelRatio; c.height = h * devicePixelRatio; c.style.width = w + 'px'; c.style.height = h + 'px'; const g = c.getContext('2d'); g.scale(devicePixelRatio, devicePixelRatio);
  const LX = 90, X = t => LX + t * pxs - scrollX; const ink = getComputedStyle(host).color; g.font = '11px system-ui'; g.textBaseline = 'middle';
  const step = [1 / FPS() * 5, .5, 1, 2, 5, 10, 30, 60].find(s => s * pxs >= 60) || 120; g.fillStyle = 'rgba(128,128,140,.9)'; for (let t = Math.floor(scrollX / pxs / step) * step; X(t) < w; t += step) { if (X(t) < LX) continue; g.fillRect(X(t), 18, 1, 8); g.fillText(fmtT(t).slice(0, 5), X(t) + 3, 10); }
  if (range) { g.fillStyle = 'rgba(242,183,5,.18)'; g.fillRect(X(range[0]), 0, (range[1] - range[0]) * pxs, h); }
  let y = 28; const rowsY = {};
  for (const row of ROWS()) { rowsY[row.kind] = [y, row.h]; g.fillStyle = 'rgba(128,128,140,.08)'; g.fillRect(LX, y, w - LX, row.h); g.fillStyle = ink; g.fillText(row.label, 8, y + row.h / 2);
    const tr = doc.tracks.find(t => t.kind === row.kind);
    for (const cl of tr.clips) { const x0 = X(cl.start), x1 = X(cl.start + cl.dur); if (x1 < LX || x0 > w) continue; const col = cl.type === 'shape' ? '#e5484d' : cl.type === 'color' ? '#6b7280' : cl.type === 'title' ? '#7a5af8' : cl.type === 'audio' ? '#12a594' : cl.type === 'image' ? '#f08c00' : '#3b82f6';
      g.save(); g.beginPath(); g.roundRect(Math.max(LX, x0), y + 3, Math.min(w, x1) - Math.max(LX, x0), row.h - 6, 7); g.clip(); g.fillStyle = col + 'cc'; g.fillRect(x0, y, x1 - x0, row.h);
      const th = cl.asset && thumbs.get(cl.asset); if (th && row.kind === 'primary') { const im = thumbImg(cl.asset, th); if (im.complete) for (let tx = x0; tx < x1; tx += 80) g.drawImage(im, tx, y + 3, 80, row.h - 6); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0, y + 3, x1 - x0, row.h - 6); }
      g.fillStyle = '#fff'; g.font = '600 11px system-ui'; g.fillText((cl.type === 'title' ? (cl.sub ? 'U  ' : 'T  ') + (cl.text || '').split('\n')[0] : cl.name || '').slice(0, 40), Math.max(LX, x0) + 6, y + 12);
      if (cl.trans) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.moveTo(x0, y + row.h - 4); g.lineTo(x0 + cl.trans * pxs, y + 4); g.lineTo(x0 + cl.trans * pxs, y + row.h - 4); g.fill(); }
      g.restore(); if (cl.id === selClip) { g.strokeStyle = '#f2b705'; g.lineWidth = 2.5; g.beginPath(); g.roundRect(x0, y + 3, x1 - x0, row.h - 6, 7); g.stroke(); } }
    y += row.h + 6; }
  (doc.markers || []).forEach(m => { g.fillStyle = '#e8590c'; g.beginPath(); g.moveTo(X(m.t) - 5, 18); g.lineTo(X(m.t) + 5, 18); g.lineTo(X(m.t), 26); g.fill(); });
  const px = X(playhead); g.fillStyle = '#e03131'; g.fillRect(px - .5, 0, 1.5, h);
  c.dataset.rows = JSON.stringify(rowsY); $('#tc').textContent = fmtT(playhead); $('#dur').textContent = ' / ' + fmtT(projLen());
}
const timgs = new Map(); function thumbImg(id, src) { if (!timgs.has(id)) { const i = new Image(); i.src = src; i.onload = () => drawTL(); timgs.set(id, i); } return timgs.get(id); }
function thit(e) { const c = $('#tl'), r = c.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; const rows = JSON.parse(c.dataset.rows || '{}'); const time = (x - 90 + scrollX) / pxs; let track = null; for (const [k, [yy, hh]] of Object.entries(rows)) if (y >= yy && y < yy + hh) track = doc.tracks.find(t => t.kind === k); let clip = null, edge = null; if (track) for (const cl of track.clips) { const x0 = 90 + cl.start * pxs - scrollX, x1 = x0 + cl.dur * pxs; if (x >= x0 && x <= x1) { clip = cl; if (x - x0 < 8) edge = 'l'; else if (x1 - x < 8) edge = 'r'; } } return { x, y, time, track, clip, edge, ruler: y < 28 }; }
let drag = null;
function tdown(e) { $('#tl').setPointerCapture(e.pointerId); const h = thit(e); stop();
  if (h.ruler || !h.clip) { seek(Math.max(0, h.time)); drag = { mode: 'scrub' }; if (!h.ruler) { selClip = null; inspector(); drawTL(); } return; }
  if (tool === 'blade' && !h.track.locked) { seek(h.time); selClip = h.clip.id; blade(); return; }
  selClip = h.clip.id; inspector(); drawTL(); if (h.track.locked) return; const edge = tool === 'trim' && !h.edge ? (h.time - h.clip.start < h.clip.dur / 2 ? 'l' : 'r') : h.edge;
  drag = { mode: edge || 'move', c: h.clip, tr: h.track, x0: e.clientX, o: { ...h.clip }, idx: h.track.clips.indexOf(h.clip), moved: false }; }
addEventListener('pointermove', e => { if (!drag || !doc) return; const h = thit(e); const dt = (e.clientX - (drag.x0 ?? e.clientX)) / pxs;
  if (drag.mode === 'scrub') { seek(Math.max(0, h.time)); return; } drag.moved = true; const c = drag.c, a = c.asset && doc.assets[c.asset], maxDur = a && a.type !== 'image' ? (a.dur - (c.in || 0)) / (c.speed || 1) : 600;
  const snap = t => { if (!snapOn) return t; const pts = [playhead, ...doc.tracks.flatMap(tr => tr.clips.filter(x => x !== c).flatMap(x => [x.start, x.start + x.dur])), ...(doc.markers || []).map(m => m.t)]; for (const p of pts) if (Math.abs(p - t) * pxs < 8) return p; return t; };
  if (drag.mode === 'move') { if (drag.tr.kind === 'primary') { const P = drag.tr.clips; const cur = P.indexOf(c); let to = P.findIndex(x => x !== c && h.time < x.start + x.dur / 2); if (to < 0) to = P.length; if (to > cur) to--; if (to !== cur) { P.splice(cur, 1); P.splice(to, 0, c); } } else c.start = Math.max(0, snap(drag.o.start + dt)); }
  else if (drag.mode === 'l') { const d = Math.max(-(drag.o.in || 0) / (c.speed || 1), Math.min(drag.o.dur - .1, dt)); if (c.type !== 'title' && a?.type !== 'image') c.in = (drag.o.in || 0) + d * (c.speed || 1); c.dur = drag.o.dur - d; if (drag.tr.kind !== 'primary') c.start = drag.o.start + d; }
  else if (drag.mode === 'r') { c.dur = Math.max(.1, Math.min(maxDur, snap(drag.o.start + drag.o.dur + dt) - c.start)); }
  layout(); drawTL(); if (drag.mode !== 'move') seek(playhead); });
addEventListener('pointerup', () => { if (!drag) return; const d = drag; drag = null; if (d.moved && d.mode !== 'scrub') { api.commit({ move: 'Verschieben', l: 'Trimmen', r: 'Trimmen' }[d.mode]); inspector(); seek(playhead); } });
function inspector() {
  api?.refreshRibbon?.(); const el = $('#insp'); if (!el || !doc) return; const { tr, c } = selClip ? find(selClip) : {}; const F = (l, h) => `<div class="field"><label>${l}</label>${h}</div>`;
  if (!c) { el.innerHTML = `<h3>Projekt</h3>${F('Bildrate', `<select id="fps"><option>24</option><option>25</option><option>30</option><option>60</option></select>`)}<p class="mute" style="margin:6px 4px">${Object.keys(doc.assets).length} Medien · ${primary().clips.length} Clips in der Hauptspur · Länge ${fmtT(projLen())}</p>
    <h3>So geht es</h3><p class="mute" style="margin:0 4px">Medien importieren, in die Hauptspur ziehen oder E/W/D/Q nutzen. Die Hauptspur ist magnetisch: Clips schließen Lücken von selbst. Titel und Bilder liegen darüber und bleiben frei positionierbar.</p>
    <h3>Tastatur</h3><p class="mute" style="margin:0 4px">Leertaste spielt · J/K/L rückwärts/stopp/vorwärts · ←/→ ein Bild · ; ' Schnittpunkte · I/O Bereich · ${isMac ? '⌘B' : 'Strg+B'} teilen · ${isMac ? '⇧⌘B' : 'Umschalt+Strg+B'} alle teilen · ${isMac ? '⌘T' : 'Strg+T'} Überblendung · M Marker · N Einrasten · Umschalt+Z einpassen · Entf löschen</p>`; $('#fps').value = String(FPS()); $('#fps').onchange = e => { doc.fps = +e.target.value; api.commit('Bildrate'); drawTL(); }; return; }
  const a = c.asset && doc.assets[c.asset];
  el.innerHTML = `<h3>${c.type === 'title' ? 'Titel' : esc(a?.name || c.name || 'Clip')}</h3>${F('Dauer s', `<input type="number" step=".1" min=".1" id="cdur" value="${c.dur.toFixed(2)}">`)}${a && a.type !== 'image' ? F('Quelle ab s', `<input type="number" step=".1" min="0" id="cin" value="${(c.in || 0).toFixed(2)}">`) + F('Tempo', `<select id="csp"><option value="0.25">25 %</option><option value="0.5">50 %</option><option value="1">100 %</option><option value="1.5">150 %</option><option value="2">200 %</option><option value="4">400 %</option></select>`) : ''}
    ${c.type === 'title' ? F('Text', `<textarea id="ttx" rows="3" class="inp" style="height:auto;padding:6px">${esc(c.text)}</textarea>`) + F('Größe', `<input type="range" id="tsz" min="24" max="260" value="${c.size}">`) + F('Farbe', `<input type="color" id="tcol" value="${c.color}">`) + F('Hintergrund', `<input type="color" id="tbg" value="${c.bg || '#000000'}"><button class="tb mini" id="tnobg">⌀</button>`) + F('Position', `<input type="range" id="tpos" min=".1" max=".95" step=".01" value="${c.pos ?? .5}">`) + F('Ausrichtung', `<select id="tal"><option value="center">Mitte</option><option value="left">Links</option></select>`) + F('Schrift', `<select id="tf"><option value="system-ui, sans-serif">System</option><option value="Georgia, serif">Serif</option><option value="Impact, sans-serif">Impact</option></select>`) : ''}
    ${a?.type !== 'audio' ? `<h3>Bild</h3>${F('Deckkraft', `<input type="range" id="cop" min="0" max="1" step=".01" value="${c.opacity ?? 1}">`)}${F('Skalierung', `<input type="range" id="csc" min=".1" max="3" step=".01" value="${c.scale ?? 1}">`)}${F('Position X', `<input type="number" id="cx" value="${Math.round(c.x || 0)}">`)}${F('Position Y', `<input type="number" id="cy" value="${Math.round(c.y || 0)}">`)}${F('Anpassen', `<select id="cfit"><option value="cover">Füllen</option><option value="contain">Einpassen</option></select>`)}${F('Ken-Burns', `<input type="checkbox" id="ckb" ${c.kb ? 'checked' : ''}>`)}` : ''}
    ${a && a.type !== 'image' ? `<h3>Ton</h3>${F('Lautstärke', `<input type="range" id="cvol" min="0" max="1" step=".01" value="${c.vol ?? 1}">`)}${F('Stumm', `<input type="checkbox" id="cmu" ${c.muted ? 'checked' : ''}>`)}` : ''}
    <h3>Blenden</h3>${F('Einblenden s', `<input type="number" step=".1" min="0" id="cfi" value="${c.fadeIn || 0}">`)}${F('Ausblenden s', `<input type="number" step=".1" min="0" id="cfo" value="${c.fadeOut || 0}">`)}${tr.kind === 'primary' ? F('Überblendung s', `<input type="number" step=".1" min="0" id="ctr" value="${c.trans || 0}">`) : ''}
    <div class="g2"><button class="os-btn" id="cdup">Duplizieren</button><button class="os-btn" id="cfr">Bild exportieren</button><button class="os-btn" id="cdel" style="color:var(--danger)">Löschen</button></div>`;
  const on = (id, f, lab, ev = 'onchange') => { const x = $(id, el); if (x) x[ev] = e => { f(e.target.type === 'checkbox' ? e.target.checked : e.target.value); if (ev === 'onchange') api.commit(lab); else api.typing(); layout(); drawTL(); seek(playhead); }; };
  on('#cdur', v => c.dur = Math.max(.1, +v), 'Dauer'); on('#cin', v => c.in = Math.max(0, +v), 'Quelle'); on('#csp', v => setSpeed(+v), 'Tempo'); if ($('#csp', el)) $('#csp', el).value = String(c.speed || 1);
  on('#ttx', v => c.text = v, 'Text', 'oninput'); on('#tsz', v => c.size = +v, 'Größe', 'oninput'); on('#tcol', v => c.color = v, 'Farbe'); on('#tbg', v => c.bg = v, 'Hintergrund'); on('#tpos', v => c.pos = +v, 'Position', 'oninput'); on('#tal', v => c.align = v, 'Ausrichtung'); on('#tf', v => c.font = v, 'Schrift'); $('#tnobg', el)?.addEventListener('click', () => { c.bg = ''; api.commit('Hintergrund'); seek(playhead); });
  if ($('#tal', el)) { $('#tal', el).value = c.align || 'center'; $('#tf', el).value = c.font || 'system-ui, sans-serif'; } if ($('#cfit', el)) $('#cfit', el).value = c.fit || 'cover';
  on('#cop', v => c.opacity = +v, 'Deckkraft', 'oninput'); on('#csc', v => c.scale = +v, 'Skalierung', 'oninput'); on('#cx', v => c.x = +v, 'Position'); on('#cy', v => c.y = +v, 'Position'); on('#cfit', v => c.fit = v, 'Anpassen'); on('#ckb', v => c.kb = v, 'Ken-Burns');
  on('#cvol', v => c.vol = +v, 'Lautstärke', 'oninput'); on('#cmu', v => c.muted = v, 'Stumm'); on('#cfi', v => c.fadeIn = Math.max(0, +v), 'Einblenden'); on('#cfo', v => c.fadeOut = Math.max(0, +v), 'Ausblenden'); on('#ctr', v => c.trans = Math.max(0, Math.min(+v, c.dur / 2)), 'Überblendung');
  $('#cdup', el).onclick = () => { const n = { ...clone(c), id: uid(), start: c.start + c.dur }; tr.clips.splice(tr.clips.indexOf(c) + 1, 0, n); selClip = n.id; api.commit('Duplizieren'); layout(); drawTL(); inspector(); };
  $('#cdel', el).onclick = () => delClip('plain'); $('#cfr', el).onclick = () => vc.toBlob(b => api.download(`Bild-${fmtT(playhead).replace(/:/g, '-')}.png`, b), 'image/png');
}
function key(e) {
  if (!document.body.dataset.doc || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('.os-dlg')) return; const k = e.key, kl = k.toLowerCase();
  if (k === ' ') { e.preventDefault(); return play(); }
  if (mod(e)) { if (kl === 'b') { e.preventDefault(); return blade(e.shiftKey); } if (kl === 't') { e.preventDefault(); return addTransition(); } if (k === '+' || k === '=') { e.preventDefault(); return zoomBy(1.4); } if (k === '-') { e.preventDefault(); return zoomBy(1 / 1.4); } if (kl === 'i') { e.preventDefault(); $('#imp')?.click(); } return; }
  if (e.shiftKey && kl === 'z') { const w = $('#tlc').clientWidth - 110; pxs = Math.max(4, w / projLen()); scrollX = 0; return drawTL(); }
  if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); stop(); return seek(playhead + (k === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1) / FPS()); }
  if (k === ';' || k === "'") { layout(); const pts = [0, ...doc.tracks.flatMap(t => t.clips.flatMap(c => [c.start, c.start + c.dur]))].sort((a, b) => a - b); return seek(k === "'" ? (pts.find(p => p > playhead + .001) ?? playhead) : ([...pts].reverse().find(p => p < playhead - .001) ?? 0)); }
  if (k === 'Home') return seek(0); if (k === 'End') return seek(projLen());
  if (kl === 'l') { jkl = jkl <= 0 ? 1 : Math.min(8, jkl * 2); if (!playing) play(); return; } if (kl === 'k') return stop(); if (kl === 'j') { toast('Rückwärts-Wiedergabe: Bild für Bild mit ←'); return seek(playhead - 1); }
  if (kl === 'i') { range = [playhead, Math.max(playhead + .1, range?.[1] ?? projLen())]; return drawTL(); } if (kl === 'o') { range = [Math.min(range?.[0] ?? 0, playhead - .1), playhead]; return drawTL(); }
  if (kl === 'x') { range = null; return drawTL(); }
  if (kl === 'm') return addMarker(); if (kl === 'n') { snapOn = !snapOn; $('#bsnap').classList.toggle('on', snapOn); return toast(snapOn ? 'Einrasten an' : 'Einrasten aus'); }
  if (kl === 'a') return setTool('select'); if (kl === 'b') return setTool('blade'); if (kl === 't') return setTool('trim');
  if (['e', 'w', 'd', 'q'].includes(kl) && previewAsset) return placeAsset(previewAsset, { e: 'append', w: 'insert', d: 'overwrite', q: 'connect' }[kl]);
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); return delClip(e.shiftKey ? 'ripple' : 'plain'); }
}
// ---------- Export ----------
let AX = null; const AXN = new WeakMap(); // Tonausgabe des Exports
async function exportVideo() {
  const types = [['video/mp4;codecs=avc1.640028,mp4a.40.2', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm', 'webm']].filter(([t]) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!types.length) { toast('Dieser Browser kann kein Video aufnehmen'); return null; }
  const o = await dialog({ title: 'Video exportieren', body: `<div class="field"><label>Format</label><select id="vt">${types.map(([t, e]) => `<option value="${t}">${e.toUpperCase()} · ${esc(t.split(';')[1] || 'Standard')}</option>`).join('')}</select></div><div class="field"><label>Bitrate</label><select id="vb"><option value="4000000">4 Mbit/s</option><option value="8000000" selected>8 Mbit/s</option><option value="16000000">16 Mbit/s</option></select></div><div class="field"><label>Bereich</label><select id="vr"><option value="all">Ganzes Projekt</option>${range ? '<option value="r">I/O-Bereich</option>' : ''}</select></div><p class="mute">Der Export läuft in Echtzeit (${fmtT(projLen())}). Das Fenster bitte offen lassen.</p>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'Exportieren', pri: true, value: d => ({ type: $('#vt', d).value, br: +$('#vb', d).value, r: $('#vr', d).value === 'r' ? range : null }) }] });
  if (!o) return null; const [from, to] = o.r || [0, projLen()]; stop(); live = true;
  const actx = AX ||= new AudioContext(); await actx.resume().catch(() => {}); const dest = actx.createMediaStreamDestination(); const nodes = [];
  // Ohne Tonsignal bekäme die Aufnahme nie Audiodaten und bliebe leer: stille Dauerquelle mitlaufen lassen
  const still = actx.createConstantSource(), null0 = actx.createGain(); null0.gain.value = 0; still.connect(null0).connect(dest); still.start();
  // Ein Medienelement lässt sich nur einmal anbinden: Kontext und Knoten bleiben für weitere Exporte und die Wiedergabe bestehen
  for (const el of new Set(doc.tracks.flatMap(t => t.clips.filter(c => c.asset && doc.assets[c.asset].type !== 'image').map(c => mediaEl(c.asset))))) { try { let n = AXN.get(el); if (!n) { n = actx.createMediaElementSource(el); n.connect(actx.destination); AXN.set(el, n); } n.connect(dest); nodes.push(n); } catch {} }
  const stream = new MediaStream([...vc.captureStream(FPS()).getVideoTracks(), ...dest.stream.getAudioTracks()]); const rec = new MediaRecorder(stream, { mimeType: o.type, videoBitsPerSecond: o.br }); const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(r => rec.onstop = r); playhead = from; syncMedia(from, false); render(); await new Promise(r => setTimeout(r, 300)); rec.start(250);
  const ov = document.createElement('div'); ov.className = 'os-dlg'; ov.innerHTML = '<div><h2>Export läuft</h2><div class="prog"><i></i></div><p class="mute" id="ep"></p><div class="acts"><button class="os-btn">Abbrechen</button></div></div>'; document.body.appendChild(ov); let cancel = false; $('button', ov).onclick = () => cancel = true;
  const t0 = performance.now(); await new Promise(res => { const loop = () => { playhead = from + (performance.now() - t0) / 1000; if (playhead >= to || cancel) return res(); syncMedia(playhead, true); render(); $('.prog i', ov).style.width = ((playhead - from) / (to - from) * 100) + '%'; $('#ep', ov).textContent = `${fmtT(playhead - from)} von ${fmtT(to - from)}`; requestAnimationFrame(loop); }; loop(); });
  rec.stop(); await done; live = false; syncMedia(playhead, false); ov.remove(); still.stop(); nodes.forEach(n => n.disconnect(dest)); stream.getTracks().forEach(t => t.stop()); if (cancel) { toast('Export abgebrochen'); return null; }
  const ext = o.type.includes('mp4') ? 'mp4' : 'webm'; exportExt = ext; return new Blob(chunks, { type: o.type.split(';')[0] });
}
let exportExt = 'mp4';
async function projectZip() { const files = [{ name: 'projekt.json', data: JSON.stringify({ ...doc, assets: Object.fromEntries(Object.entries(doc.assets).map(([id, a]) => [id, { ...a, blob: undefined, file: `media/${id}-${a.name}` }])) }, null, 1) }]; for (const [id, a] of Object.entries(doc.assets)) files.push({ name: `media/${id}-${a.name}`, data: new Uint8Array(await a.blob.arrayBuffer()) }); return zip(files); }
async function fromZip(buf) { const z = await unzip(buf); const p = JSON.parse(new TextDecoder().decode(await z['projekt.json']())); for (const [id, a] of Object.entries(p.assets)) { const bytes = await z[a.file](); a.blob = new Blob([bytes], { type: a.type === 'image' ? 'image/*' : a.type === 'audio' ? 'audio/*' : 'video/*' }); delete a.file; void id; } return p; }
// ---------- Beispiel ----------
function sceneBlob(kind) { const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const g = c.getContext('2d'); const sky = g.createLinearGradient(0, 0, 0, 700); const P = { morgen: ['#ffd8a8', '#a5d8ff', '#74c0fc'], mittag: ['#d0ebff', '#74c0fc', '#1c7ed6'], abend: ['#ff922b', '#f783ac', '#5f3dc4'] }[kind]; sky.addColorStop(0, P[0]); sky.addColorStop(.6, P[1]); sky.addColorStop(1, P[2]); g.fillStyle = sky; g.fillRect(0, 0, 1920, 1080); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(kind === 'abend' ? 1400 : 500, kind === 'mittag' ? 220 : 520, 110, 0, 7); g.fill(); for (let k = 0; k < 3; k++) { g.fillStyle = ['#5c7cfa', '#3b5bdb', '#364fc7'][k] + (kind === 'abend' ? 'cc' : ''); g.beginPath(); g.moveTo(0, 1080); for (let x = 0; x <= 1920; x += 20) g.lineTo(x, 640 + k * 90 + Math.sin(x / 300 + k * 2 + kind.length) * 70); g.lineTo(1920, 1080); g.fill(); } return new Promise(r => c.toBlob(r, 'image/jpeg', .85)); }
const SAMPLE = async () => { const d = { res: [1920, 1080], fps: 30, assets: {}, markers: [], tracks: [{ id: uid(), kind: 'overlay', clips: [] }, { id: uid(), kind: 'primary', clips: [] }, { id: uid(), kind: 'audio', clips: [] }] }; doc = d;
  for (const [k, n] of [['morgen', 'Morgen am See'], ['mittag', 'Mittag'], ['abend', 'Abendrot']]) { const blob = await sceneBlob(k); const id = uid(); d.assets[id] = { name: n + '.jpg', type: 'image', blob, dur: 5 }; await makeThumb(id); d.tracks[1].clips.push({ id: uid(), asset: id, type: 'image', name: n, in: 0, dur: 4, vol: 1, opacity: 1, scale: 1, x: 0, y: 0, kb: true, trans: d.tracks[1].clips.length ? 1 : 0, fadeIn: 0 }); }
  d.tracks[1].clips.at(-1).fadeOut = 1; d.tracks[0].clips.push({ id: uid(), type: 'title', name: 'Titel', text: 'Ein Tag am See\nSommer 2026', size: 120, color: '#ffffff', start: .5, dur: 3, fadeIn: .6, fadeOut: .6, opacity: 1, scale: 1, x: 0, y: 0, pos: .45 }, { id: uid(), type: 'title', name: 'Untertitel', text: 'Die Sonne geht unter.', size: 54, color: '#ffffff', align: 'left', pos: .86, start: 8.2, dur: 2.6, fadeIn: .4, fadeOut: .4, opacity: 1, scale: 1, x: 0, y: 0 }); return d; };

// ---------- Menüband ----------
const selC = () => selClip ? find(selClip).c || {} : {};
function refreshAll() { layout(); drawTL(); inspector(); seek(playhead); }
function setC(k, v, label = 'Clip') { const { c } = selClip ? find(selClip) : {}; if (!c) return toast('Zuerst einen Clip anklicken'); if (v === undefined) delete c[k]; else c[k] = v; api.commit(label); refreshAll(); }
function setSpeed(v) { const { c } = selClip ? find(selClip) : {}; if (!c) return toast('Zuerst einen Clip anklicken'); const span = c.dur * (c.speed || 1); c.speed = v; c.dur = Math.max(.1, span / v); api.commit('Tempo'); refreshAll(); }
function addShapeClip(shape) { const tr = doc.tracks.find(t => t.kind === 'overlay'); const c = { id: uid(), type: 'shape', name: 'Form', shape, start: playhead, dur: 4, w: 420, h: 260, color: '#4c8dff', opacity: 1, scale: 1, x: 0, y: 0, fadeIn: .3, fadeOut: .3 }; tr.clips.push(c); selClip = c.id; api.commit('Form'); refreshAll(); }
function addColorClip(color) { const P = primary(); layout(); const c = { id: uid(), type: 'shape', name: 'Farbfläche', shape: 'rect', start: 0, dur: 4, w: W(), h: H(), color, opacity: 1, scale: 1, x: 0, y: 0 }; const i = P.clips.findIndex(x => playhead < x.start + x.dur); P.clips.splice(i < 0 ? P.clips.length : i, 0, c); selClip = c.id; api.commit('Farbfläche'); refreshAll(); }
let clipBd = null;
function copyClip(cut) { const { c, tr, i } = selClip ? find(selClip) : {}; if (!c) return toast('Zuerst einen Clip anklicken'); clipBd = clone(c); if (cut) { delClip('plain'); } else toast('Clip kopiert'); void tr; void i; }
function pasteClip() { if (!clipBd) return toast('Zwischenablage leer'); const tr = (clipBd.type === 'title' || clipBd.type === 'shape') ? doc.tracks.find(t => t.kind === 'overlay') : doc.tracks.find(t => t.kind === (doc.assets[clipBd.asset]?.type === 'audio' ? 'audio' : 'primary')) || primary(); const n = { ...clone(clipBd), id: uid(), start: playhead }; tr.clips.push(n); selClip = n.id; api.commit('Einfügen'); refreshAll(); }
function rotate(d) { const c = selC(); setC('rot', ((c.rot || 0) + d) % 360, 'Drehen'); }
function nextMarker(d) { const ms = (doc.markers || []).map(m => m.t).sort((a, b) => a - b); const t = d > 0 ? ms.find(x => x > playhead + .01) : [...ms].reverse().find(x => x < playhead - .01); if (t == null) return toast('Kein weiterer Marker'); seek(t); }
function clearRange() { range = null; drawTL(); }
function jumpClip(d) { const all = doc.tracks.flatMap(t => t.clips).map(c => c.start).concat(doc.tracks.flatMap(t => t.clips.map(c => c.start + c.dur))).sort((a, b) => a - b); const t = d > 0 ? all.find(x => x > playhead + .01) : [...all].reverse().find(x => x < playhead - .01); if (t != null) seek(t); }
function fitTL() { pxs = Math.max(4, ($('#tlc').clientWidth - 120) / projLen()); scrollX = 0; drawTL(); }
async function importMedia() { const { pickFile } = await import('../../shared/core.js'); const fs = await pickFile('video/*,audio/*,image/*', true); if (fs?.length) importFiles(fs); }
function lowerThird() { addTitle({ text: 'Name\nFunktion', size: 70, pos: 82, align: 'left', box: 'rgba(0,0,0,.6)' }); }
const FONTS_V = [['system-ui, sans-serif', 'System'], ['Georgia, serif', 'Georgia'], ['Arial, sans-serif', 'Arial'], ['"Courier New", monospace', 'Courier'], ['Impact, sans-serif', 'Impact'], ['"Trebuchet MS", sans-serif', 'Trebuchet']];
const vidsRibbon = (api2, G, pick) => {
  const C = () => selC();
  return [
  { id: 'Start', groups: [
    { label: 'Werkzeug', items: [...G(0)] },
    { label: 'Zwischenablage', rows: 3, items: [B('cut', 'Ausschneiden', () => copyClip(true), { s: 1 }), B('copy', 'Kopieren', () => copyClip(false), { s: 1 }), B('copy', 'Einfügen', pasteClip, { s: 1 }), B('copy', 'Duplizieren', () => $('#cdup')?.click(), { s: 1 }), B('trash', 'Löschen', () => delClip('plain'), { s: 1 }), B('trash', 'Löschen mit Lücke schließen', () => delClip('ripple'), { s: 1 })] },
    { label: 'Schneiden', rows: 3, items: [B('cut', 'Teilen', () => blade(false), { s: 1, title: 'Am Abspielkopf teilen (Strg+B)' }), B('cut', 'Alle Spuren teilen', () => blade(true), { s: 1 }), B('crop', 'Bild als PNG', () => vc.toBlob(b => api.download(`Bild-${fmtT(playhead).replace(/:/g, '-')}.png`, b), 'image/png'), { s: 1 })] },
    { label: 'Wiedergabe', rows: 3, items: [B('play', 'Abspielen', play, { s: 1 }), B('back', 'Zum Anfang', () => seek(0), { s: 1 }), B('front', 'Zum Ende', () => seek(projLen()), { s: 1 }), B('back', 'Vorheriger Schnitt', () => jumpClip(-1), { s: 1 }), B('front', 'Nächster Schnitt', () => jumpClip(1), { s: 1 })] },
    { label: 'Bereich', rows: 3, items: [B('plus', 'Beginn setzen (I)', () => { range = [playhead, Math.max(playhead + .1, range?.[1] ?? projLen())]; drawTL(); }, { s: 1 }), B('plus', 'Ende setzen (O)', () => { range = [Math.min(range?.[0] ?? 0, playhead - .1), playhead]; drawTL(); }, { s: 1 }), B('x', 'Bereich aufheben', clearRange, { s: 1 })] },
    { label: 'Markierungen', rows: 3, items: [...G(1).filter(n => n.id !== 'bsplit' && n.id !== 'btitle' && n.id !== 'btrans'), B('star', 'Marker setzen', addMarker, { s: 1 }), B('back', 'Voriger Marker', () => nextMarker(-1), { s: 1 }), B('front', 'Nächster Marker', () => nextMarker(1), { s: 1 })] },
  ] },
  { id: 'Einfügen', groups: [
    { label: 'Medien', items: [B('open', 'Importieren', importMedia)] },
    { label: 'Text', items: [B('text', 'Titel', () => addTitle()), B('text', 'Untertitel', () => addTitle({ text: 'Untertitel', size: 64, pos: 84 })), B('text', 'Bauchbinde', lowerThird), B('text', 'Abspann', () => addTitle({ text: 'Mitwirkende\nRegie\nSchnitt\nMusik', size: 64 })), B('text', 'Kapitel', () => addTitle({ text: 'Kapitel 1', size: 160, bg: '#101418' }))] },
    { label: 'Formen', items: [M('star', 'Form', [['ellipse', 'Ellipse'], ['round', 'Abgerundet'], ['tri', 'Dreieck'], ['star', 'Stern'], ['heart', 'Herz'], ['arrow', 'Pfeil'], ['bubble', 'Sprechblase'], ['ring', 'Ring'], ['check', 'Häkchen']].map(([k, l]) => ({ label: l, run: () => addShapeClip(k) }))), M('fill', 'Hintergrund', [['Schwarz', '#000000'], ['Weiß', '#ffffff'], ['Graphit', '#1d1f24'], ['Blau', '#2f6fec'], ['Rot', '#d33f49'], ['Grün', '#0f9d58']].map(([l, c]) => ({ label: l, run: () => addColorClip(c) })))] },
    { label: 'Übergänge', items: [B('layers', 'Überblendung', addTransition, { title: 'Überblendung (Strg+T)' }), S('Dauer s', [['0', 'Aus'], ['.3', '0,3'], ['.5', '0,5'], ['1', '1,0'], ['1.5', '1,5'], ['2', '2,0']], () => String(C().trans || 0), v => setC('trans', +v, 'Überblendung'), { w: 70 })] },
  ] },
  { id: 'Audio', groups: [
    { label: 'Lautstärke', rows: 3, items: [S('Lautstärke', [['0', 'Stumm'], ['.25', '25 %'], ['.5', '50 %'], ['.75', '75 %'], ['1', '100 %']], () => String(C().vol ?? 1), v => setC('vol', +v, 'Lautstärke'), { w: 90 }), B('eye', 'Stumm', () => setC('muted', !C().muted, 'Stumm'), { s: 1, on: () => !!C().muted })] },
    { label: 'Blenden', rows: 3, items: [NUM('Einblenden s', () => C().fadeIn || 0, v => setC('fadeIn', Math.max(0, v), 'Einblenden'), 0, 10, .1, { w: 62 }), NUM('Ausblenden s', () => C().fadeOut || 0, v => setC('fadeOut', Math.max(0, v), 'Ausblenden'), 0, 10, .1, { w: 62 }), B('wave', 'Beides 0,5 s', () => { const { c } = selClip ? find(selClip) : {}; if (!c) return toast('Zuerst einen Clip anklicken'); c.fadeIn = .5; c.fadeOut = .5; api.commit('Blenden'); refreshAll(); }, { s: 1 })] },
    { label: 'Tempo', items: [S('Tempo', [['.25', '25 %'], ['.5', '50 %'], ['.75', '75 %'], ['1', '100 %'], ['1.25', '125 %'], ['1.5', '150 %'], ['2', '200 %'], ['4', '400 %']], () => String(C().speed || 1), v => setSpeed(+v), { w: 80 })] },
  ] },
  { id: 'Effekte', groups: [
    { label: 'Filter', items: [S('Filter', [['', 'Kein Filter'], ...Object.keys(PRESETS).map(k => [k, { sw: 'Schwarzweiß', sepia: 'Sepia', kalt: 'Kalt', warm: 'Warm', kontrast: 'Kontrast', verblasst: 'Verblasst', invert: 'Invertiert', dramatisch: 'Dramatisch', lebendig: 'Lebendig' }[k]])], () => C().filter || '', v => setC('filter', v || undefined, 'Filter'), { w: 120 })] },
    { label: 'Farbe', rows: 3, items: [NUM('Helligkeit', () => C().bright || 0, v => setC('bright', Math.max(-100, Math.min(100, v)), 'Helligkeit'), -100, 100, 5, { w: 62 }), NUM('Kontrast', () => C().contrast || 0, v => setC('contrast', Math.max(-100, Math.min(100, v)), 'Kontrast'), -100, 100, 5, { w: 62 }), NUM('Sättigung', () => C().sat || 0, v => setC('sat', Math.max(-100, Math.min(100, v)), 'Sättigung'), -100, 100, 5, { w: 62 })] },
    { label: 'Anpassen', rows: 3, items: [NUM('Deckkraft %', () => Math.round((C().opacity ?? 1) * 100), v => setC('opacity', Math.max(0, Math.min(1, v / 100)), 'Deckkraft'), 0, 100, 5, { w: 62 }), NUM('Skalierung %', () => Math.round((C().scale ?? 1) * 100), v => setC('scale', Math.max(10, Math.min(300, v)) / 100, 'Skalierung'), 10, 300, 5, { w: 62 }), S('Anpassen', [['cover', 'Füllen'], ['contain', 'Einpassen']], () => C().fit || 'cover', v => setC('fit', v, 'Anpassen'), { w: 90 })] },
    { label: 'Transformieren', rows: 3, items: [B('back', 'Links drehen', () => rotate(-90), { s: 1 }), B('front', 'Rechts drehen', () => rotate(90), { s: 1 }), B('eraser', 'Drehung zurücksetzen', () => setC('rot', undefined, 'Drehen'), { s: 1 }), B('arrow', 'Horizontal spiegeln', () => setC('flipH', !C().flipH, 'Spiegeln'), { s: 1, on: () => !!C().flipH }), B('arrow', 'Vertikal spiegeln', () => setC('flipV', !C().flipV, 'Spiegeln'), { s: 1, on: () => !!C().flipV }), B('zoomin', 'Ken Burns', () => setC('kb', !C().kb, 'Ken-Burns'), { s: 1, on: () => !!C().kb })] },
    { label: 'Position', rows: 3, items: [NUM('X', () => Math.round(C().x || 0), v => setC('x', v, 'Position'), -2000, 2000, 10, { w: 62 }), NUM('Y', () => Math.round(C().y || 0), v => setC('y', v, 'Position'), -2000, 2000, 10, { w: 62 }), B('grid', 'Zentrieren', () => { const { c } = selClip ? find(selClip) : {}; if (!c) return toast('Zuerst einen Clip anklicken'); c.x = 0; c.y = 0; api.commit('Zentrieren'); refreshAll(); }, { s: 1 })] },
    { label: 'Zuschneiden %', rows: 3, items: ['cl', 'cr', 'ct', 'cb'].map((k, i) => NUM(['Links', 'Rechts', 'Oben', 'Unten'][i], () => C()[k] || 0, v => setC(k, Math.max(0, Math.min(45, v)), 'Zuschneiden'), 0, 45, 5, { w: 58 })) },
  ] },
  { id: 'Text', groups: [
    { label: 'Titel', rows: 3, items: [B('text', 'Text ändern', async () => { const c = C(); if (c.type !== 'title') return toast('Zuerst einen Titel anklicken'); const t = await (await import('../../shared/core.js')).ask('Titeltext', 'Text (Zeilenumbruch mit \\n)', c.text.replace(/\n/g, '\\n')); if (t != null) setC('text', t.replace(/\\n/g, '\n'), 'Text'); }, { s: 1 }), S('Schrift', FONTS_V, () => C().font || FONTS_V[0][0], v => setC('font', v, 'Schrift'), { w: 100 }), NUM('Größe', () => C().size || 120, v => setC('size', Math.max(24, Math.min(260, v)), 'Größe'), 24, 260, 10, { w: 62 })] },
    { label: 'Format', rows: 3, items: [B('bold', 'Fett', () => setC('weight', (C().weight ?? 800) >= 700 ? 400 : 800, 'Fett'), { s: 1, on: () => (C().weight ?? 800) >= 700 }), B('italic', 'Kursiv', () => setC('italic', !C().italic, 'Kursiv'), { s: 1, on: () => !!C().italic }), CL('Textfarbe', () => C().color || '#ffffff', v => setC('color', v, 'Farbe')), CL('Hintergrund', () => C().bg || '#000000', v => setC('bg', v, 'Hintergrund')), CL('Kastenfarbe', () => /^#/.test(C().box || '') ? C().box : '#000000', v => setC('box', v, 'Kasten')), B('x', 'Hintergrund entfernen', () => { setC('bg', '', 'Hintergrund'); }, { s: 1 })] },
    { label: 'Ausrichtung', rows: 3, items: [B('align', 'Links', () => setC('align', 'left', 'Ausrichtung'), { s: 1 }), B('alignc', 'Mitte', () => setC('align', 'center', 'Ausrichtung'), { s: 1 }), B('alignr', 'Rechts', () => setC('align', 'right', 'Ausrichtung'), { s: 1 }), NUM('Lage %', () => C().pos ?? 50, v => setC('pos', Math.max(0, Math.min(100, v)), 'Position'), 0, 100, 5, { w: 58 })] },
    { label: 'Kontur', rows: 3, items: [NUM('Kontur', () => C().stroke || 0, v => setC('stroke', Math.max(0, v), 'Kontur'), 0, 30, 1, { w: 58 }), CL('Konturfarbe', () => C().strokeColor || '#000000', v => setC('strokeColor', v, 'Konturfarbe')), NUM('Abstand', () => C().spacing || 0, v => setC('spacing', v, 'Zeichenabstand'), -10, 40, 1, { w: 58 })] },
    { label: 'Form', rows: 3, items: [CL('Formfarbe', () => C().color || '#4c8dff', v => setC('color', v, 'Formfarbe')), NUM('Breite', () => C().w || 400, v => setC('w', Math.max(20, v), 'Breite'), 20, 3000, 20, { w: 62 }), NUM('Höhe', () => C().h || 240, v => setC('h', Math.max(20, v), 'Höhe'), 20, 3000, 20, { w: 62 })] },
  ] },
  { id: 'Zeitleiste', groups: [
    { label: 'Clip', rows: 3, items: [NUM('Dauer s', () => +(C().dur || 0).toFixed(2), v => setC('dur', Math.max(.1, v), 'Dauer'), .1, 600, .5, { w: 62 }), NUM('Quelle ab s', () => +(C().in || 0).toFixed(2), v => setC('in', Math.max(0, v), 'Quelle'), 0, 3600, .5, { w: 62 })] },
    { label: 'Zoom', items: [B('zoomin', 'Vergrößern', () => zoomBy(1.4)), B('zoomout', 'Verkleinern', () => zoomBy(1 / 1.4)), B('grid', 'Alles zeigen', fitTL)] },
    { label: 'Spuren', rows: 3, items: [B('lock', 'Hauptspur sperren', () => { const t = primary(); t.locked = !t.locked; api.commit('Spur'); drawTL(); }, { s: 1, on: () => !!primary()?.locked }), B('lock', 'Titelspur sperren', () => { const t = doc.tracks.find(x => x.kind === 'overlay'); t.locked = !t.locked; api.commit('Spur'); drawTL(); }, { s: 1, on: () => !!doc.tracks.find(x => x.kind === 'overlay')?.locked }), B('lock', 'Audiospur sperren', () => { const t = doc.tracks.find(x => x.kind === 'audio'); t.locked = !t.locked; api.commit('Spur'); drawTL(); }, { s: 1, on: () => !!doc.tracks.find(x => x.kind === 'audio')?.locked })] },
    { label: 'Projekt', rows: 3, items: [S('Bildrate', [['24', '24 fps'], ['25', '25 fps'], ['30', '30 fps'], ['60', '60 fps']], () => String(FPS()), v => { doc.fps = +v; api.commit('Bildrate'); setup(); }, { w: 80 }), CL('Hintergrund', () => doc.bg || '#000000', v => { doc.bg = v; api.commit('Hintergrund'); render(); })] },
  ] },
  { id: 'Ausgabe', groups: [
    { label: 'Format', items: [...pick('#res')] },
    { label: 'Exportieren', items: [B('down', 'Video …', () => window.__openApp.exportAs('mp4')), B('image', 'Aktuelles Bild', () => window.__openApp.exportAs('png')), B('page', 'Projekt (ZIP)', () => window.__openApp.exportAs('zip'))] },
  ] },
  ];
};

createApp({
  id: 'openvids', ribbon: vidsRibbon, name: 'OpenVids', icon: '../../shared/icons/OpenVids.svg', accent: '#6366f1', sampleName: 'Ein Tag am See', undoLimit: 200,
  tagline: 'Videos schneiden, betiteln und exportieren, mit magnetischer Zeitleiste und Überblendungen.',
  keys: [['Auswahl / Klinge / Trimmen', 'A / B / T'], ['Am Abspielkopf teilen', `${isMac ? '⌘B' : 'Strg+B'}`], ['Alle Spuren teilen', `${isMac ? '⇧⌘B' : 'Umschalt+Strg+B'}`], ['Anhängen / Einfügen / Überschreiben / Verbinden', 'E / W / D / Q'], ['Wiedergabe', 'Leertaste, J/K/L'], ['Bild vor / zurück', '→ / ← (Umschalt: 10 Bilder)'], ['Schnittpunkt vor / zurück', "' / ;"], ['Bereich Anfang / Ende / löschen', 'I / O / X'], ['Marker', 'M'], ['Einrasten', 'N'], ['Überblendung', `${isMac ? '⌘T' : 'Strg+T'}`], ['Zeitleiste einpassen', 'Umschalt+Z'], ['Zoom', `${isMac ? '⌘+ / ⌘−' : 'Strg++ / Strg+−'}`], ['Medien importieren', `${isMac ? '⌘I' : 'Strg+I'}`]],
  empty: () => ({ res: [1920, 1080], fps: 30, assets: {}, markers: [], tracks: [{ id: uid(), kind: 'overlay', clips: [] }, { id: uid(), kind: 'primary', clips: [] }, { id: uid(), kind: 'audio', clips: [] }] }), sample: SAMPLE,
  mount, async load(d) { const old = doc?.assets; doc = d; for (const id of Object.keys(doc.assets)) if (!thumbs.has(id)) await makeThumb(id).catch(() => {}); if (old !== doc.assets) { /* URLs bleiben pro Asset-ID gültig */ } if (selClip && !find(selClip).c) selClip = null; setup(); layout(); drawTL(); },
  get: () => doc, snapshot: () => ({ ...doc, assets: Object.keys(doc.assets) }), restore: s => { const assets = doc.assets; doc = { ...s, assets }; if (selClip && !find(selClip).c) selClip = null; layout(); drawTL(); inspector(); seek(playhead); },
  imports: [
    { label: 'Videos, Bilder oder Audio', accept: 'video/*,image/*,audio/*', run: async (f, cur) => { if (cur) { await importFiles([f]); return null; } doc = { res: [1920, 1080], fps: 30, assets: {}, markers: [], tracks: [{ id: uid(), kind: 'overlay', clips: [] }, { id: uid(), kind: 'primary', clips: [] }, { id: uid(), kind: 'audio', clips: [] }] }; const id = await probe(f); const c = clipFor(id); if (doc.assets[id].type === 'audio') doc.tracks[2].clips.push({ ...c, start: 0 }); else doc.tracks[1].clips.push(c); return doc; } },
    { label: 'OpenVids-Projekt (.zip)', accept: '.zip', run: async f => fromZip(await readBuf(f)) },
  ],
  exports: [
    { label: 'Video (MP4 oder WebM) …', ext: 'mp4', mime: 'video/mp4', run: async () => { const b = await exportVideo(); if (b && exportExt === 'webm') { await api.download('Export.webm', b, 'video/webm'); return null; } return b; } },
    { label: 'Aktuelles Bild als PNG', ext: 'png', mime: 'image/png', run: () => new Promise(r => vc.toBlob(r, 'image/png')) },
    { label: 'Projekt mit Medien (.zip)', ext: 'zip', mime: 'application/zip', run: () => projectZip() },
  ],
});
