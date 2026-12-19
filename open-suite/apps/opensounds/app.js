// OpenSounds · Mehrspur-Audioeditor (Referenz: Adobe Audition, Logic Pro; Kürzel aus docs/recherche/kreativ-shortcuts.md §2/§7)
// Spuren mit Lautstärke, Panorama, Stumm, Solo; Clips verschieben, trimmen, teilen (Strg/⌘+T bzw. S), duplizieren, Gain, Ein-/Ausblenden,
// Normalisieren, Umkehren, Stille; Zeitauswahl, Marker (M), Wiedergabe (Leertaste), Home/End, Zoom (= / -), Aufnahme (R, wo erlaubt);
// Export WAV 16/24 Bit (mit TPDF-Dither) oder 32 Bit Float, 44,1/48/96 kHz, Spuren einzeln als ZIP. Mischen über OfflineAudioContext.
import { createApp, $, $$, esc, ic, uid, zip, readURL, readText, toast, dialog, mod, isMac } from '../../shared/core.js';

let doc, api, actx, buffers = new Map(), peaks = new Map(), pxs = 80, scrollX = 0, playhead = 0, playing = null, selClip = null, timeSel = null;
const TRACK_H = 86, HEAD_W = 190, RULER = 28;
const COLORS = ['#1fb6a6', '#4c8dff', '#f2994a', '#e0569a', '#8f6bff', '#58b947'];
const ac = () => actx || (actx = new (window.AudioContext || window.webkitAudioContext)());
const dbToG = db => Math.pow(10, db / 20);
const fmtT = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(2).padStart(5, '0')}`; };
// ---------- Audiodaten ----------
async function decode(id) { if (buffers.has(id)) return buffers.get(id); const a = doc.assets[id]; const bin = await (await fetch(a.url)).arrayBuffer(); const b = await ac().decodeAudioData(bin); buffers.set(id, b); peaks.set(id, computePeaks(b)); return b; }
function computePeaks(b, per = 256) { const ch = b.getChannelData(0), ch2 = b.numberOfChannels > 1 ? b.getChannelData(1) : ch; const n = Math.ceil(ch.length / per), out = new Float32Array(n * 2); for (let i = 0; i < n; i++) { let mn = 1, mx = -1; for (let j = i * per; j < Math.min(ch.length, (i + 1) * per); j++) { const v = (ch[j] + ch2[j]) / 2; if (v < mn) mn = v; if (v > mx) mx = v; } out[i * 2] = mn; out[i * 2 + 1] = mx; } return { per, data: out, sr: b.sampleRate }; }
function encodeWAV(abuf, bits = 16, dither = true) {
  const ch = abuf.numberOfChannels, sr = abuf.sampleRate, n = abuf.length, bps = bits / 8, fmt = bits === 32 ? 3 : 1;
  const buf = new ArrayBuffer(44 + n * ch * bps), v = new DataView(buf); const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * bps, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, fmt, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * bps, true); v.setUint16(32, ch * bps, true); v.setUint16(34, bits, true); w(36, 'data'); v.setUint32(40, n * ch * bps, true);
  const chans = Array.from({ length: ch }, (_, c) => abuf.getChannelData(c)); let o = 44; const max = 2 ** (bits - 1) - 1;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { let s = chans[c][i]; if (bits === 32) { v.setFloat32(o, s, true); o += 4; continue; } if (dither && bits === 16) s += (Math.random() - Math.random()) / max; s = Math.max(-1, Math.min(1, s)); const q = Math.round(s * max); if (bits === 16) v.setInt16(o, q, true); else { v.setUint8(o, q & 255); v.setUint8(o + 1, (q >> 8) & 255); v.setUint8(o + 2, (q >> 16) & 255); } o += bps; }
  return new Blob([buf], { type: 'audio/wav' });
}
const wavURL = abuf => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(encodeWAV(abuf, 16, false)); });
// ---------- Mischen ----------
const soloOn = () => doc.tracks.some(t => t.solo);
const audible = t => !t.mute && (!soloOn() || t.solo);
function schedule(ctx, dest, from, to) { // plant alle Clips zwischen from..to (Sekunden) ein; liefert Quellen
  const srcs = []; const master = ctx.createGain(); master.gain.value = dbToG(doc.master || 0); master.connect(dest);
  for (const t of doc.tracks) { if (!audible(t)) continue; const tg = ctx.createGain(); tg.gain.value = dbToG(t.vol || 0); const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (pn) { pn.pan.value = t.pan || 0; tg.connect(pn).connect(master); } else tg.connect(master);
    for (const c of t.clips) { const b = buffers.get(c.asset); if (!b) continue; const cEnd = c.start + c.dur; if (cEnd <= from || c.start >= to) continue;
      const s = ctx.createBufferSource(); s.buffer = b; if (c.reverse) s.buffer = reversed(c.asset); const g = ctx.createGain(); s.connect(g).connect(tg);
      const startAt = Math.max(c.start, from), offset = c.offset + (startAt - c.start), dur = Math.min(cEnd, to) - startAt; const t0 = ctx.currentTime + (startAt - from) + .03;
      const gain = dbToG(c.gain || 0); g.gain.setValueAtTime(0, 0);
      const fi = c.fadeIn || 0, fo = c.fadeOut || 0; const relStart = startAt - c.start;
      g.gain.setValueAtTime(fi > relStart ? gain * relStart / fi : gain, t0); if (fi > relStart) g.gain.linearRampToValueAtTime(gain, t0 + fi - relStart);
      if (fo) { const foStart = Math.max(t0, t0 + (cEnd - fo - startAt)); g.gain.setValueAtTime(gain, foStart); g.gain.linearRampToValueAtTime(0, t0 + dur); }
      s.start(t0, offset, dur); srcs.push(s); } }
  return { srcs, master };
}
const revCache = new Map();
function reversed(id) { if (revCache.has(id)) return revCache.get(id); const b = buffers.get(id), r = ac().createBuffer(b.numberOfChannels, b.length, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) r.getChannelData(c).set(b.getChannelData(c).slice().reverse()); revCache.set(id, r); return r; }
const projLen = () => Math.max(1, ...doc.tracks.flatMap(t => t.clips.map(c => c.start + c.dur)));
async function mixdown(sr = 48000, range = null, onlyTrack = null) {
  const [a, b] = range || [0, projLen()]; const len = Math.max(1, Math.ceil((b - a) * sr)); const off = new OfflineAudioContext(2, len, sr);
  const saved = doc.tracks.map(t => [t.mute, t.solo]); if (onlyTrack) doc.tracks.forEach(t => { t.solo = t.id === onlyTrack; t.mute = false; });
  const { master } = schedule(off, off.destination, a, b); master.gain.value = dbToG(doc.master || 0); doc.tracks.forEach((t, i) => [t.mute, t.solo] = saved[i]);
  // Startzeitpunkt im Offline-Kontext: schedule rechnet mit currentTime (=0) + 0.03; Versatz korrigieren
  const out = await off.startRendering(); const shift = Math.round(.03 * sr); const fixed = new AudioBuffer({ numberOfChannels: 2, length: Math.max(1, out.length - shift), sampleRate: sr }); for (let c = 0; c < 2; c++) fixed.getChannelData(c).set(out.getChannelData(c).subarray(shift)); return fixed;
}
// ---------- Wiedergabe ----------
function play(from = playhead) { stop(); const ctx = ac(); ctx.resume(); const end = timeSel && from >= timeSel[0] && from < timeSel[1] ? timeSel[1] : projLen(); const meter = ctx.createAnalyser(); meter.fftSize = 512; const { srcs, master } = schedule(ctx, meter, from, end); meter.connect(ctx.destination); void master;
  playing = { srcs, t0: ctx.currentTime + .03, from, end, meter, raf: 0 }; const buf = new Float32Array(meter.fftSize);
  const tick = () => { if (!playing) return; playhead = playing.from + (ac().currentTime - playing.t0); if (playhead >= playing.end) { const back = doc.returnToStart ? playing.from : playing.end; stop(); playhead = back; drawAll(); return; } meter.getFloatTimeDomainData(buf); let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v)); $('#meter i').style.width = Math.min(100, pk * 100) + '%'; $('#meter i').classList.toggle('clip', pk >= .99); follow(); drawAll(); playing.raf = requestAnimationFrame(tick); }; tick(); $('#play').innerHTML = ic('pause'); }
function stop() { if (!playing) return; playing.srcs.forEach(s => { try { s.stop(); } catch {} }); cancelAnimationFrame(playing.raf); playing = null; $('#play').innerHTML = ic('play'); $('#meter i').style.width = '0'; }
function follow() { const w = $('#tl').clientWidth - HEAD_W; const x = playhead * pxs - scrollX; if (x > w - 40) { scrollX = playhead * pxs - 80; } }
// ---------- Oberfläche ----------
function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools"><button class="tb" id="home" title="Anfang (Home)">⏮</button><button class="tb" id="play" title="Wiedergabe/Stopp (Leertaste)">${ic('play')}</button><button class="tb" id="rec" title="Aufnahme (R)"><i class="recdot"></i></button><button class="tb" id="end" title="Ende (End)">⏭</button><span class="time" id="time">0:00.00</span>
    <span class="sep"></span><button class="tb" id="split" title="Am Abspielkopf teilen (${isMac ? '⌘T' : 'Strg+T'} oder S)">${ic('cut')}</button><button class="tb" id="addtrack" title="Neue Spur">${ic('plus')} Spur</button><button class="tb" id="marker" title="Marker (M)">◆</button>
    <span class="sep"></span><button class="tb" id="zo" title="Verkleinern (-)">−</button><button class="tb" id="zi" title="Vergrößern (=)">+</button><label class="opt"><input type="checkbox" id="snap" checked> Einrasten</label><div class="meter" id="meter" title="Pegel"><i></i></div></div>
  <div class="os-main"><div class="canvas" id="tl" tabindex="0"><canvas id="cv"></canvas></div><aside class="side" id="insp" aria-label="Eigenschaften"></aside></div>
  <div class="status"><span id="info"></span></div>`;
  $('#play').onclick = () => playing ? stop() : play(); $('#home').onclick = () => { stop(); playhead = 0; scrollX = 0; drawAll(); }; $('#end').onclick = () => { stop(); playhead = projLen(); drawAll(); };
  $('#split').onclick = split; $('#addtrack').onclick = () => { doc.tracks.push(newTrack()); api.commit('Neue Spur'); drawAll(); }; $('#marker').onclick = addMarker;
  $('#zi').onclick = () => zoomBy(1.4); $('#zo').onclick = () => zoomBy(1 / 1.4); $('#rec').onclick = record;
  const c = $('#cv'); c.addEventListener('pointerdown', down); c.addEventListener('dblclick', dbl);
  c.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey || e.altKey) zoomBy(Math.exp(-e.deltaY * .003), e.offsetX); else { scrollX = Math.max(0, scrollX + (e.deltaX || e.deltaY)); drawAll(); } }, { passive: false });
  document.addEventListener('keydown', key); new ResizeObserver(drawAll).observe($('#tl'));
}
function newTrack(name) { return { id: uid(), name: name || `Spur ${doc.tracks.length + 1}`, vol: 0, pan: 0, mute: false, solo: false, color: COLORS[doc.tracks.length % COLORS.length], clips: [] }; }
function zoomBy(f, ox = 0) { const t = (scrollX + Math.max(0, ox - HEAD_W)) / pxs; pxs = Math.max(4, Math.min(2000, pxs * f)); scrollX = Math.max(0, t * pxs - Math.max(0, ox - HEAD_W)); drawAll(); }
const snapT = t => $('#snap')?.checked ? (() => { const cands = [playhead, ...(doc.markers || []).map(m => m.t), ...doc.tracks.flatMap(tr => tr.clips.flatMap(c => [c.start, c.start + c.dur]))]; for (const c of cands) if (Math.abs(c - t) * pxs < 8) return c; return t; })() : t;
function drawAll() {
  const host = $('#tl'), c = $('#cv'); if (!host || !doc) return; const cs = getComputedStyle(host); const W = host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), top = 0, H = Math.max(host.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), RULER + doc.tracks.length * TRACK_H + 120);
  c.width = W * devicePixelRatio; c.height = H * devicePixelRatio; c.style.width = W + 'px'; c.style.height = H + 'px'; const g = c.getContext('2d'); g.scale(devicePixelRatio, devicePixelRatio);
  const ink = cs.color || '#222', mute = 'rgba(128,128,140,.95)', line = 'rgba(128,128,140,.25)';
  const ox = HEAD_W, oy = top; c.dataset.oy = oy; const X = t => ox + t * pxs - scrollX;
  g.font = '11px system-ui'; g.textBaseline = 'middle';
  // Lineal
  const step = [0.1, .25, .5, 1, 2, 5, 10, 15, 30, 60, 120].find(s => s * pxs >= 70) || 300; g.fillStyle = mute;
  for (let t = Math.floor(scrollX / pxs / step) * step; X(t) < W; t += step) { if (X(t) < ox) continue; g.fillRect(X(t), oy + 16, 1, 12); g.fillText(fmtT(t).replace(/\.00$/, ''), X(t) + 4, oy + 10); }
  if (timeSel) { g.fillStyle = 'rgba(66,133,244,.16)'; g.fillRect(Math.max(ox, X(timeSel[0])), oy, X(timeSel[1]) - Math.max(ox, X(timeSel[0])), H); }
  (doc.markers || []).forEach(m => { if (X(m.t) < ox) return; g.fillStyle = '#e8590c'; g.beginPath(); g.moveTo(X(m.t), oy + 28); g.lineTo(X(m.t) - 5, oy + 20); g.lineTo(X(m.t) + 5, oy + 20); g.fill(); g.fillText(m.name || '', X(m.t) + 7, oy + 22); });
  // Spuren
  doc.tracks.forEach((t, i) => { const y = oy + RULER + i * TRACK_H;
    g.fillStyle = i % 2 ? 'rgba(128,128,140,.05)' : 'rgba(128,128,140,.09)'; g.fillRect(ox, y, W - ox, TRACK_H); g.fillStyle = line; g.fillRect(0, y + TRACK_H - 1, W, 1);
    for (const cl of t.clips) { const x0 = X(cl.start), x1 = X(cl.start + cl.dur); if (x1 < ox || x0 > W) continue; const sel = selClip === cl.id; const cx = Math.max(ox, x0), cw = Math.min(W, x1) - cx;
      g.save(); g.beginPath(); g.roundRect(x0, y + 4, x1 - x0, TRACK_H - 8, 8); g.clip(); g.fillStyle = t.color + (audible(t) ? '40' : '18'); g.fillRect(cx, y + 4, cw, TRACK_H - 8); g.fillStyle = t.color; g.fillRect(cx, y + 4, cw, 16);
      g.fillStyle = '#fff'; g.font = '600 11px system-ui'; g.fillText((cl.reverse ? '↺ ' : '') + (cl.name || 'Clip') + (cl.gain ? `  ${cl.gain > 0 ? '+' : ''}${cl.gain.toFixed(1)} dB` : ''), Math.max(x0, ox) + 6, y + 12);
      const pk = peaks.get(cl.asset); if (pk) { const mid = y + 20 + (TRACK_H - 28) / 2, amp = (TRACK_H - 30) / 2 * dbToG(cl.gain || 0); g.fillStyle = t.color; const spp = 1 / pxs * pk.sr; for (let px = Math.floor(cx); px < cx + cw; px++) { const tt = cl.offset + (px - x0) / pxs; const tr = cl.reverse ? (buffers.get(cl.asset).duration - tt) : tt; const s0 = Math.floor(tr * pk.sr / pk.per), s1 = Math.max(s0 + 1, Math.floor((tr * pk.sr + spp) / pk.per)); let mn = 0, mx = 0; for (let k = s0; k < s1 && k * 2 + 1 < pk.data.length; k++) { mn = Math.min(mn, pk.data[k * 2]); mx = Math.max(mx, pk.data[k * 2 + 1]); } const rel = (px - x0) / pxs; let f = 1; if (cl.fadeIn && rel < cl.fadeIn) f = rel / cl.fadeIn; if (cl.fadeOut && rel > cl.dur - cl.fadeOut) f = Math.min(f, (cl.dur - rel) / cl.fadeOut); g.fillRect(px, mid - mx * amp * f, 1, Math.max(1, (mx - mn) * amp * f)); } }
      // Blendenkurven und Griffe
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5; if (cl.fadeIn) { g.beginPath(); g.moveTo(x0, y + TRACK_H - 4); g.lineTo(x0 + cl.fadeIn * pxs, y + 20); g.stroke(); } if (cl.fadeOut) { g.beginPath(); g.moveTo(x1 - cl.fadeOut * pxs, y + 20); g.lineTo(x1, y + TRACK_H - 4); g.stroke(); }
      g.fillStyle = '#fff'; [[x0 + (cl.fadeIn || 0) * pxs, y + 20], [x1 - (cl.fadeOut || 0) * pxs, y + 20]].forEach(([hx, hy]) => { g.beginPath(); g.arc(hx, hy, 4, 0, 7); g.fill(); });
      g.restore(); if (sel) { g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.roundRect(x0, y + 4, x1 - x0, TRACK_H - 8, 8); g.stroke(); } } });
  // Spurköpfe (fest links)
  g.fillStyle = cs.backgroundColor || '#f3f3f6'; g.fillRect(0, oy, ox, H);
  doc.tracks.forEach((t, i) => { const y = oy + RULER + i * TRACK_H; g.fillStyle = t.color; g.fillRect(8, y + 10, 4, TRACK_H - 20); g.fillStyle = ink; g.font = '600 12px system-ui'; g.fillText(t.name, 20, y + 18);
    const btn = (x, label, on, col) => { g.fillStyle = on ? col : 'rgba(128,128,140,.18)'; g.beginPath(); g.roundRect(x, y + 34, 24, 20, 6); g.fill(); g.fillStyle = on ? '#fff' : ink; g.font = '700 11px system-ui'; g.fillText(label, x + 8, y + 44); };
    btn(20, 'M', t.mute, '#e8590c'); btn(48, 'S', t.solo, '#f2b705'); g.fillStyle = mute; g.font = '11px system-ui'; g.fillText(`${(t.vol || 0) > 0 ? '+' : ''}${(t.vol || 0).toFixed(1)} dB · ${t.pan ? (t.pan < 0 ? 'L' : 'R') + Math.round(Math.abs(t.pan) * 100) : 'C'}`, 80, y + 44); g.fillStyle = 'rgba(128,128,140,.25)'; g.fillRect(20, y + 64, 150, 4); g.fillStyle = t.color; g.fillRect(20, y + 64, 150 * Math.min(1, dbToG(t.vol || 0) / dbToG(6)), 4); });
  g.fillStyle = 'rgba(128,128,140,.3)'; g.fillRect(ox - 1, oy, 1, H);
  // Abspielkopf
  const px = X(playhead); if (px >= ox) { g.fillStyle = '#e03131'; g.fillRect(px - .5, oy, 1.5, H); g.beginPath(); g.moveTo(px - 6, oy); g.lineTo(px + 6, oy); g.lineTo(px, oy + 8); g.fill(); }
  $('#time').textContent = fmtT(playhead); $('#info').textContent = `${doc.tracks.length} Spuren · ${fmtT(projLen())} · ${(doc.sr || 48000) / 1000} kHz · Zoom ${Math.round(pxs)} px/s${timeSel ? ` · Auswahl ${fmtT(timeSel[0])}–${fmtT(timeSel[1])}` : ''}`;
  if (!drag) inspector();
}
let drag = null;
function hit(e) { const c = $('#cv'), r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top - +c.dataset.oy; const ti = Math.floor((y - RULER) / TRACK_H); const t = doc.tracks[ti]; const time = (x - HEAD_W + scrollX) / pxs; let clip = null, edge = null; if (t && x > HEAD_W) for (const cl of t.clips) { const x0 = HEAD_W + cl.start * pxs - scrollX, x1 = x0 + cl.dur * pxs; if (x >= x0 - 4 && x <= x1 + 4) { clip = cl; const yy = y - RULER - ti * TRACK_H; if (yy < 26 && Math.abs(x - (x0 + (cl.fadeIn || 0) * pxs)) < 8) edge = 'fi'; else if (yy < 26 && Math.abs(x - (x1 - (cl.fadeOut || 0) * pxs)) < 8) edge = 'fo'; else if (x - x0 < 7) edge = 'l'; else if (x1 - x < 7) edge = 'r'; } } return { x, y, ti, t, time, clip, edge, inHead: x < HEAD_W, inRuler: y < RULER && y >= 0 }; }
function down(e) {
  const h = hit(e); $('#cv').setPointerCapture(e.pointerId);
  if (h.inRuler) { stop(); playhead = Math.max(0, h.time); drag = { mode: 'range', a: playhead }; timeSel = null; drawAll(); return; }
  if (h.inHead && h.t) { const yy = h.y - RULER - h.ti * TRACK_H; if (yy > 32 && yy < 56) { if (h.x > 20 && h.x < 44) h.t.mute = !h.t.mute; else if (h.x > 48 && h.x < 72) h.t.solo = !h.t.solo; else return; api.commit('Spur'); drawAll(); return; } selTrack = h.t.id; selClip = null; drawAll(); if (yy > 58) { drag = { mode: 'vol', t: h.t }; } return; }
  if (h.clip) { selClip = h.clip.id; selTrack = h.t.id; drag = { mode: h.edge || 'move', c: h.clip, t: h.t, x0: e.clientX, o: { ...h.clip }, moved: false }; drawAll(); return; }
  selClip = null; if (h.t) selTrack = h.t.id; stop(); playhead = Math.max(0, h.time); drag = { mode: 'range', a: playhead }; timeSel = null; drawAll();
}
let selTrack = null;
addEventListener('pointermove', e => {
  if (!drag || !doc) return; const h = hit(e); const dt = (e.clientX - (drag.x0 ?? e.clientX)) / pxs; drag.moved = true;
  if (drag.mode === 'range') { const b = Math.max(0, h.time); timeSel = Math.abs(b - drag.a) * pxs > 3 ? [Math.min(drag.a, b), Math.max(drag.a, b)] : null; }
  else if (drag.mode === 'vol') { drag.t.vol = Math.round(Math.max(-60, Math.min(6, 20 * Math.log10(Math.max(.001, (h.x - 20) / 150 * dbToG(6))))) * 10) / 10; }
  else if (drag.mode === 'move') { const c = drag.c; c.start = Math.max(0, snapT(drag.o.start + dt)); if (h.t && h.t !== drag.t) { drag.t.clips.splice(drag.t.clips.indexOf(c), 1); h.t.clips.push(c); drag.t = h.t; } }
  else if (drag.mode === 'l') { const c = drag.c, b = buffers.get(c.asset); const nd = Math.min(drag.o.offset + dt, drag.o.offset + drag.o.dur - .05); const d = Math.max(-drag.o.offset, nd - drag.o.offset); c.offset = drag.o.offset + d; c.start = drag.o.start + d; c.dur = drag.o.dur - d; void b; }
  else if (drag.mode === 'r') { const c = drag.c, b = buffers.get(c.asset); c.dur = Math.max(.05, Math.min(b.duration - c.offset, drag.o.dur + dt)); }
  else if (drag.mode === 'fi') { drag.c.fadeIn = Math.max(0, Math.min(drag.c.dur - (drag.c.fadeOut || 0), (drag.o.fadeIn || 0) + dt)); }
  else if (drag.mode === 'fo') { drag.c.fadeOut = Math.max(0, Math.min(drag.c.dur - (drag.c.fadeIn || 0), (drag.o.fadeOut || 0) - dt)); }
  drawAll();
});
addEventListener('pointerup', () => { if (!drag) return; const d = drag; drag = null; if (d.moved && d.mode !== 'range') api.commit({ move: 'Clip verschieben', l: 'Trimmen', r: 'Trimmen', fi: 'Einblenden', fo: 'Ausblenden', vol: 'Lautstärke' }[d.mode]); drawAll(); });
function dbl(e) { const h = hit(e); if (h.inHead && h.t) renameTrack(h.t); }
async function renameTrack(t) { const n = await (await import('../../shared/core.js')).ask('Spur umbenennen', 'Name', t.name); if (n) { t.name = n; api.commit('Umbenennen'); drawAll(); } }
const findClip = id => { for (const t of doc.tracks) { const c = t.clips.find(x => x.id === id); if (c) return { t, c }; } return {}; };
function split() { const targets = selClip ? [findClip(selClip)] : doc.tracks.flatMap(t => t.clips.map(c => ({ t, c }))); let n = 0; for (const { t, c } of targets) { if (!c || playhead <= c.start + .01 || playhead >= c.start + c.dur - .01) continue; const cut = playhead - c.start; const b = { ...c, id: uid(), start: playhead, offset: c.offset + cut, dur: c.dur - cut, fadeIn: 0 }; c.dur = cut; c.fadeOut = 0; t.clips.push(b); n++; } if (!n) return toast('Abspielkopf liegt in keinem Clip'); api.commit('Teilen'); drawAll(); }
function addMarker() { (doc.markers ||= []).push({ id: uid(), t: playhead, name: `M${doc.markers.length + 1}` }); api.commit('Marker'); drawAll(); }
function delSel() { if (selClip) { const { t, c } = findClip(selClip); if (t) { t.clips.splice(t.clips.indexOf(c), 1); selClip = null; api.commit('Clip löschen'); drawAll(); } return; } if (timeSel) rippleDelete(); }
function rippleDelete() { const [a, b] = timeSel, d = b - a; doc.tracks.forEach(t => { const out = []; for (const c of t.clips) { const e = c.start + c.dur; if (e <= a) out.push(c); else if (c.start >= b) out.push({ ...c, start: c.start - d }); else { if (c.start < a) out.push({ ...c, dur: a - c.start, fadeOut: 0 }); if (e > b) out.push({ ...c, id: uid(), start: a, offset: c.offset + (b - c.start), dur: e - b, fadeIn: 0 }); } } t.clips = out; }); timeSel = null; playhead = a; api.commit('Bereich löschen'); drawAll(); }
async function clipOp(op) { const { t, c } = findClip(selClip); if (!c) return; const b = buffers.get(c.asset);
  if (op === 'norm') { let pk = 0; const s0 = Math.floor(c.offset * b.sampleRate), s1 = Math.floor((c.offset + c.dur) * b.sampleRate); for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); for (let i = s0; i < s1; i++) pk = Math.max(pk, Math.abs(d[i])); } c.gain = pk ? Math.round(20 * Math.log10(dbToG(-1) / pk) * 10) / 10 : 0; toast(`Auf −1 dBFS normalisiert (${c.gain > 0 ? '+' : ''}${c.gain} dB)`); }
  if (op === 'rev') c.reverse = !c.reverse; if (op === 'dup') { const n = { ...c, id: uid(), start: c.start + c.dur }; t.clips.push(n); selClip = n.id; } if (op === 'del') { t.clips.splice(t.clips.indexOf(c), 1); selClip = null; }
  api.commit({ norm: 'Normalisieren', rev: 'Umkehren', dup: 'Duplizieren', del: 'Löschen' }[op]); drawAll(); }
function inspector() {
  const el = $('#insp'); if (!el) return; const { t: ct, c } = selClip ? findClip(selClip) : {}; const t = ct || doc.tracks.find(x => x.id === selTrack) || doc.tracks[0];
  const F = (l, h) => `<div class="field"><label>${l}</label>${h}</div>`;
  el.innerHTML = (c ? `<h3>Clip</h3>${F('Name', `<input id="cn" value="${esc(c.name || '')}">`)}${F('Start', `<input type="number" step=".01" id="cs" value="${c.start.toFixed(2)}">`)}${F('Länge', `<input type="number" step=".01" id="cd" value="${c.dur.toFixed(2)}">`)}${F('Gain dB', `<input type="range" id="cg" min="-24" max="24" step=".5" value="${c.gain || 0}">`)}${F('Einblenden s', `<input type="number" step=".05" min="0" id="cfi" value="${(c.fadeIn || 0).toFixed(2)}">`)}${F('Ausblenden s', `<input type="number" step=".05" min="0" id="cfo" value="${(c.fadeOut || 0).toFixed(2)}">`)}<div class="g2"><button class="os-btn" data-co="norm">Normalisieren</button><button class="os-btn" data-co="rev">Umkehren</button><button class="os-btn" data-co="dup">Duplizieren</button><button class="os-btn" data-co="del" style="color:var(--danger)">Löschen</button></div>` : '') +
    (t ? `<h3>Spur: ${esc(t.name)}</h3>${F('Lautstärke', `<input type="range" id="tv" min="-60" max="6" step=".5" value="${t.vol || 0}">`)}${F('Panorama', `<input type="range" id="tp" min="-1" max="1" step=".05" value="${t.pan || 0}">`)}${F('Farbe', `<input type="color" id="tc" value="${t.color}">`)}<div class="g2"><button class="os-btn" id="tren">Umbenennen</button><button class="os-btn" id="tdel" style="color:var(--danger)">Spur löschen</button></div>` : '') +
    `<h3>Projekt</h3>${F('Master dB', `<input type="range" id="mv" min="-30" max="6" step=".5" value="${doc.master || 0}">`)}${F('Rückkehr bei Stopp', `<input type="checkbox" id="rts" ${doc.returnToStart ? 'checked' : ''}>`)}<div class="g2">${timeSel ? '<button class="os-btn" id="rip">Bereich löschen</button><button class="os-btn" id="sil">Stille einfügen</button>' : ''}<button class="os-btn" id="tone">Testton 1 kHz</button></div>
    <h3>Tastatur</h3><p class="mute" style="margin:0 4px">Leertaste spielt · Home/End · ${isMac ? '⌘T' : 'Strg+T'} oder S teilt · M Marker · = / - zoomt · Entf löscht Clip oder Bereich · ${isMac ? '⌘D' : 'Strg+D'} dupliziert · Alt+, / Alt+. verschiebt den Clip · Umschalt+X Rückkehr bei Stopp · R nimmt auf</p>`;
  const on = (id, f, lab, ev = 'onchange') => { const x = $(id, el); if (x) x[ev] = e => { f(e.target.type === 'checkbox' ? e.target.checked : e.target.value); api.commit(lab); drawAll(); }; };
  if (c) { on('#cn', v => c.name = v, 'Name'); on('#cs', v => c.start = Math.max(0, +v), 'Start'); on('#cd', v => c.dur = Math.max(.05, Math.min(buffers.get(c.asset).duration - c.offset, +v)), 'Länge'); on('#cg', v => c.gain = +v, 'Gain'); on('#cfi', v => c.fadeIn = Math.max(0, +v), 'Einblenden'); on('#cfo', v => c.fadeOut = Math.max(0, +v), 'Ausblenden'); $$('[data-co]', el).forEach(b => b.onclick = () => clipOp(b.dataset.co)); }
  if (t) { on('#tv', v => t.vol = +v, 'Lautstärke'); on('#tp', v => t.pan = +v, 'Panorama'); on('#tc', v => t.color = v, 'Farbe'); $('#tren', el).onclick = () => renameTrack(t); $('#tdel', el).onclick = () => { doc.tracks.splice(doc.tracks.indexOf(t), 1); selTrack = null; api.commit('Spur löschen'); drawAll(); }; }
  on('#mv', v => doc.master = +v, 'Master'); on('#rts', v => doc.returnToStart = v, 'Einstellung'); $('#rip', el)?.addEventListener('click', rippleDelete);
  $('#sil', el)?.addEventListener('click', () => { const [a, b] = timeSel, d = b - a; doc.tracks.forEach(tr => tr.clips.forEach(cl => { if (cl.start >= a) cl.start += d; })); api.commit('Stille einfügen'); timeSel = null; drawAll(); });
  $('#tone', el).onclick = async () => { const sr = 48000, b = ac().createBuffer(2, sr * 2, sr); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = Math.sin(2 * Math.PI * 1000 * i / sr) * dbToG(-12); } await addBuffer(b, 'Testton 1 kHz −12 dBFS', playhead); };
}
async function addBuffer(b, name, at = playhead, trackId) { const id = uid(); doc.assets[id] = { name, url: await wavURL(b) }; buffers.set(id, b); peaks.set(id, computePeaks(b)); let t = doc.tracks.find(x => x.id === (trackId || selTrack)); if (!t || t.clips.some(c => c.start < at + b.duration && c.start + c.dur > at)) { t = newTrack(name.slice(0, 24)); doc.tracks.push(t); } const c = { id: uid(), asset: id, name, start: at, offset: 0, dur: b.duration, gain: 0, fadeIn: 0, fadeOut: 0 }; t.clips.push(c); selClip = c.id; api.commit('Audio einfügen'); drawAll(); }
async function record() { if (!navigator.mediaDevices?.getUserMedia) return toast('Aufnahme wird hier nicht unterstützt'); if (recState) { recState.rec.stop(); return; } try { const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } }); const rec = new MediaRecorder(st); const chunks = []; const at = playhead; rec.ondataavailable = e => chunks.push(e.data); rec.onstop = async () => { st.getTracks().forEach(t => t.stop()); $('#rec').classList.remove('on'); recState = null; const b = await ac().decodeAudioData(await new Blob(chunks).arrayBuffer()); addBuffer(b, 'Aufnahme', at); }; rec.start(); recState = { rec }; $('#rec').classList.add('on'); toast('Aufnahme läuft · R oder Klick beendet'); } catch { toast('Kein Mikrofonzugriff (nicht erlaubt oder in dieser Umgebung gesperrt)'); } }
let recState = null;
function key(e) {
  if (!document.body.dataset.doc || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('.os-dlg')) return; const k = e.key;
  if (k === ' ') { e.preventDefault(); return playing ? stop() : play(); }
  if (k === 'Home') { e.preventDefault(); stop(); playhead = 0; scrollX = 0; return drawAll(); } if (k === 'End') { e.preventDefault(); stop(); playhead = projLen(); return drawAll(); }
  if ((mod(e) && k.toLowerCase() === 't') || (!mod(e) && k.toLowerCase() === 's')) { e.preventDefault(); return split(); }
  if (mod(e) && k.toLowerCase() === 'd') { e.preventDefault(); return clipOp('dup'); }
  if (mod(e) && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); const pts = [0, projLen(), ...(doc.markers || []).map(m => m.t), ...doc.tracks.flatMap(t => t.clips.flatMap(c => [c.start, c.start + c.dur]))].sort((a, b) => a - b); playhead = k === 'ArrowRight' ? (pts.find(p => p > playhead + .001) ?? playhead) : ([...pts].reverse().find(p => p < playhead - .001) ?? 0); return drawAll(); }
  if (e.altKey && (k === ',' || k === '.') && selClip) { e.preventDefault(); const { c } = findClip(selClip); c.start = Math.max(0, c.start + (k === '.' ? 1 : -1) / pxs * 4); api.commit('Clip verschieben'); return drawAll(); }
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); return delSel(); }
  if (k === '=' || k === '+') return zoomBy(1.4); if (k === '-') return zoomBy(1 / 1.4);
  if (k.toLowerCase() === 'm' || k === '*') return addMarker(); if (k.toLowerCase() === 'r') return record();
  if (e.shiftKey && k.toLowerCase() === 'x') { doc.returnToStart = !doc.returnToStart; toast(doc.returnToStart ? 'Rückkehr zum Start bei Stopp an' : 'Rückkehr zum Start aus'); return drawAll(); }
  if (k === 'Escape') { timeSel = null; selClip = null; return drawAll(); }
}
async function exportDialog() { return dialog({ title: 'Als WAV exportieren', body: `<div class="field"><label>Abtastrate</label><select id="sr"><option value="44100">44,1 kHz</option><option value="48000" selected>48 kHz</option><option value="96000">96 kHz</option></select></div><div class="field"><label>Bittiefe</label><select id="bits"><option value="16">16 Bit (mit Dither)</option><option value="24" selected>24 Bit</option><option value="32">32 Bit Float</option></select></div><div class="field"><label>Bereich</label><select id="rng"><option value="all">Ganzes Projekt</option>${timeSel ? '<option value="sel">Zeitauswahl</option>' : ''}</select></div><p class="mute">16 Bit erhält dreieckförmiges Dither (TPDF), wie in Audition empfohlen.</p>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'Exportieren', pri: true, value: d => ({ sr: +$('#sr', d).value, bits: +$('#bits', d).value, range: $('#rng', d).value === 'sel' ? timeSel : null }) }] }); }
// ---------- Beispiel: erzeugt ein kurzes Stück (Pad, Bass, Beat) ----------
async function synthSample() { const sr = 48000, bpm = 96, beat = 60 / bpm, bars = 8, len = bars * 4 * beat; const mk = () => ac().createBuffer(2, Math.ceil(len * sr), sr);
  const pad = mk(), bass = mk(), drums = mk(); const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; const f = m => 440 * 2 ** ((m - 69) / 12);
  for (let ch = 0; ch < 2; ch++) { const P = pad.getChannelData(ch), B = bass.getChannelData(ch), D = drums.getChannelData(ch);
    for (let bar = 0; bar < bars; bar++) { const cd = chords[bar % 4], t0 = bar * 4 * beat; for (let i = 0; i < 4 * beat * sr; i++) { const t = i / sr, env = Math.min(1, t / .4) * Math.min(1, (4 * beat - t) / .3); let v = 0; cd.forEach((m, k) => { v += Math.sin(2 * Math.PI * f(m) * t * (1 + (ch ? .002 : -.002)) + k) * .07; }); P[Math.floor(t0 * sr) + i] += v * env; }
      for (let q = 0; q < 4; q++) { const ts = t0 + q * beat, fb = f(cd[0] - 12); for (let i = 0; i < beat * sr * .9; i++) { const t = i / sr; B[Math.floor(ts * sr) + i] += Math.sin(2 * Math.PI * fb * t) * .32 * Math.exp(-t * 3.2); } }
      for (let q = 0; q < 8; q++) { const ts = Math.floor((t0 + q * beat / 2) * sr); const kick = q % 4 === 0, snare = q % 4 === 2; for (let i = 0; i < sr * .25; i++) { const t = i / sr; let v = (Math.random() * 2 - 1) * .05 * Math.exp(-t * 60); if (kick) v += Math.sin(2 * Math.PI * (55 + 120 * Math.exp(-t * 30)) * t) * .7 * Math.exp(-t * 9); if (snare) v += (Math.random() * 2 - 1) * .35 * Math.exp(-t * 18); D[ts + i] += v; } } } }
  return { pad, bass, drums, len }; }
const SAMPLE = async () => { const { pad, bass, drums } = await synthSample(); const d = { sr: 48000, master: 0, assets: {}, markers: [{ id: uid(), t: 10, name: 'Refrain' }], tracks: [] }; const add = async (b, name, color, vol, extra = {}) => { const id = uid(); d.assets[id] = { name, url: await wavURL(b) }; buffers.set(id, b); peaks.set(id, computePeaks(b)); d.tracks.push({ id: uid(), name, vol, pan: extra.pan || 0, mute: false, solo: false, color, clips: [{ id: uid(), asset: id, name, start: extra.start || 0, offset: 0, dur: b.duration - (extra.start || 0), gain: 0, fadeIn: extra.fi || 0, fadeOut: 2 }] }); }; await add(pad, 'Flächen', '#8f6bff', -4, { fi: 2 }); await add(bass, 'Bass', '#1fb6a6', -2); await add(drums, 'Schlagzeug', '#f2994a', -3, { pan: .1 }); return d; };

createApp({
  id: 'opensounds', name: 'OpenSounds', icon: '../../shared/icons/OpenSounds.svg', accent: '#12a594', sampleName: 'Hafenlied (Skizze)', undoLimit: 200,
  tagline: 'Audio schneiden, mischen und sauber als WAV ausgeben, mit Spuren, Blenden und Pegel.',
  keys: [['Wiedergabe / Stopp', 'Leertaste'], ['Anfang / Ende', 'Home / End'], ['Am Abspielkopf teilen', `${isMac ? '⌘T' : 'Strg+T'} oder S`], ['Marker setzen', 'M oder *'], ['Zoom', '= / -'], ['Zum vorigen / nächsten Rand', `${isMac ? '⌘' : 'Strg+'}← / →`], ['Clip schieben', 'Alt+, / Alt+.'], ['Clip duplizieren', `${isMac ? '⌘' : 'Strg+'}D`], ['Rückkehr bei Stopp', 'Umschalt+X'], ['Aufnahme', 'R'], ['Löschen (Clip oder Bereich)', 'Entf']],
  empty: () => ({ sr: 48000, master: 0, assets: {}, markers: [], tracks: [{ id: uid(), name: 'Spur 1', vol: 0, pan: 0, mute: false, solo: false, color: COLORS[0], clips: [] }] }), sample: SAMPLE,
  mount, async load(d) { doc = d; stop(); await Promise.all(Object.keys(doc.assets).map(id => decode(id).catch(() => null))); [selClip].forEach(id => { if (id && !findClip(id).c) selClip = null; }); drawAll(); }, get: () => doc,
  snapshot: () => ({ ...doc, assets: Object.keys(doc.assets) }), restore: s => { const assets = doc.assets; doc = { ...s, assets }; stop(); drawAll(); },
  imports: [
    { label: 'Audiodatei (WAV, MP3, OGG, FLAC, M4A)', accept: 'audio/*,.wav,.mp3,.ogg,.flac,.m4a,.aac', run: async (f, cur) => { const url = await readURL(f); const b = await ac().decodeAudioData(await f.arrayBuffer()); if (cur) { await addBuffer(b, f.name.replace(/\.[^.]+$/, ''), playhead); return null; } const id = uid(); buffers.set(id, b); peaks.set(id, computePeaks(b)); return { sr: b.sampleRate, master: 0, assets: { [id]: { name: f.name, url } }, markers: [], tracks: [{ id: uid(), name: f.name.replace(/\.[^.]+$/, '').slice(0, 24), vol: 0, pan: 0, mute: false, solo: false, color: COLORS[0], clips: [{ id: uid(), asset: id, name: f.name.replace(/\.[^.]+$/, ''), start: 0, offset: 0, dur: b.duration, gain: 0, fadeIn: 0, fadeOut: 0 }] }] }; } },
    { label: 'OpenSounds-Projekt (.json)', accept: '.json', run: async f => { const d = JSON.parse(await readText(f)); if (!Array.isArray(d.tracks)) throw new Error('Kein OpenSounds-Projekt'); return d; } },
  ],
  exports: [
    { label: 'Mixdown als WAV …', ext: 'wav', mime: 'audio/wav', run: async () => { const o = await exportDialog(); if (!o) return null; toast('Mische …'); const b = await mixdown(o.sr, o.range); return encodeWAV(b, o.bits, o.bits === 16); } },
    { label: 'Spuren einzeln (ZIP mit WAV)', ext: 'zip', mime: 'application/zip', run: async () => { toast('Spuren werden gerendert …'); const files = []; for (const t of doc.tracks) { if (!t.clips.length) continue; const b = await mixdown(doc.sr || 48000, null, t.id); files.push({ name: `${t.name.replace(/[^\w äöüÄÖÜß-]+/g, '_')}.wav`, data: new Uint8Array(await encodeWAV(b, 24).arrayBuffer()) }); } return zip(files); } },
    { label: 'OpenSounds-Projekt (.json)', ext: 'json', mime: 'application/json', run: d => JSON.stringify(d) },
  ],
});
