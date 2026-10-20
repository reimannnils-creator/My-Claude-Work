/* PixelKlar Touch – supereinfache Oberfläche für Tablets und Handys.
 * Ein Foto wählen, „Hintergrund weg“ oder „Objekt weg“, mit dem Finger nachbessern, speichern.
 * Bewegung nach Apples Prinzipien: Rückmeldung beim Berühren, Federn statt fester Animationen,
 * Schwung wird mitgenommen, Ränder geben gummiartig nach, alles lässt sich mitten in der Bewegung greifen.
 * Bildverarbeitung: imgproc.js (IP); KI: ai_worker.js; Vorschau: render_worker.js. */
'use strict';
(function () {
  const $ = (s) => document.querySelector(s);
  const clamp = IP.clamp;
  const COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const MAX_SIDE = COARSE || (navigator.deviceMemory && navigator.deviceMemory <= 4) ? 2048 : 3072;
  const claudeDownloads = window.claude && window.claude.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  // ===================================================================== Bewegung: Federn
  // Zwei Stellgrößen wie bei Apple: Dämpfung (1 = ohne Nachschwingen) und Antwortzeit in Sekunden.
  // Eine Feder startet immer beim aktuellen Wert und behält ihre Geschwindigkeit, wenn sich das Ziel ändert.
  const RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const live = new Set();
  let rafId = 0, rafT = 0;
  class Spring {
    constructor(v, onUpdate, eps = 0.001) { Object.assign(this, { v, vel: 0, target: v, onUpdate, eps, k: 1, c: 1, done: null }); }
    to(target, { damping = 1, response = 0.4, velocity } = {}, done = null) {
      this.target = target; this.done = done;
      if (velocity != null) this.vel = velocity;
      const w = (2 * Math.PI) / response;
      this.k = w * w; this.c = 2 * damping * w;
      if (RM.matches) return this.set(target, true);
      live.add(this);
      if (!rafId) { rafT = performance.now(); rafId = requestAnimationFrame(springFrame); }
      return this;
    }
    set(v, finish) { const d = finish ? this.done : null; this.stop(); this.v = this.target = v; this.vel = 0; this.onUpdate(v); if (d) d(); return this; }
    stop() { live.delete(this); this.done = null; return this; }
    get moving() { return live.has(this); }
  }
  function springFrame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - rafT) / 1000));
    rafT = now;
    for (const s of [...live]) {
      for (let t = dt; t > 1e-6; t -= 1 / 240) {
        const h = Math.min(t, 1 / 240);
        s.vel += (-s.k * (s.v - s.target) - s.c * s.vel) * h;
        s.v += s.vel * h;
      }
      if (Math.abs(s.v - s.target) < s.eps && Math.abs(s.vel) < s.eps * 30) s.set(s.target, true);
      else s.onUpdate(s.v);
    }
    rafId = live.size ? requestAnimationFrame(springFrame) : 0;
  }
  /** Wohin eine Wischbewegung von selbst ausrollen würde (Apples Projektion; v in px/s). */
  const project = (v, rate = 0.998) => ((v / 1000) * rate) / (1 - rate);
  /** Gummiband: je weiter über den Rand, desto weniger folgt der Inhalt – und die Umkehrung davon. */
  const rubber = (over, dim, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over));
  const unrubber = (y, dim, c = 0.55) => (y * dim) / (c * Math.max(1e-6, dim - Math.abs(y)));
  const band = (v, lo, hi, dim) => (v < lo ? lo + rubber(v - lo, dim) : v > hi ? hi + rubber(v - hi, dim) : v);
  const unband = (v, lo, hi, dim) => (v < lo ? lo + unrubber(v - lo, dim) : v > hi ? hi + unrubber(v - hi, dim) : v);
  /** Geschwindigkeit aus den letzten ~100 ms einer Bewegung. */
  function tracker() {
    const hist = [];
    return {
      add(x, y) { const t = performance.now(); hist.push([t, x, y]); while (hist.length > 2 && t - hist[0][0] > 100) hist.shift(); },
      velocity() {
        if (hist.length < 2) return [0, 0];
        const a = hist[0], b = hist[hist.length - 1], dt = (b[0] - a[0]) / 1000;
        if (dt <= 0 || performance.now() - b[0] > 80) return [0, 0];
        return [(b[1] - a[1]) / dt, (b[2] - a[2]) / dt];
      },
    };
  }
  const haptic = (p = 8) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (_) { /* nicht überall vorhanden */ } };
  document.addEventListener('touchstart', () => {}, { passive: true }); // aktiviert :active (Druck-Rückmeldung) auf iOS

  // ===================================================================== Meldungen
  const pillTimers = new Map();
  function pill(el, text) {
    clearTimeout(pillTimers.get(el));
    if (text) {
      el.textContent = text;
      if (el.hidden) { el.hidden = false; void el.offsetWidth; }
      el.classList.add('show');
    } else if (!el.hidden) {
      el.classList.remove('show');
      pillTimers.set(el, setTimeout(() => { el.hidden = true; }, 320));
    }
  }
  let toastTimer = 0;
  function toast(text, ms = 3400) {
    pill($('#toast'), text);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => pill($('#toast'), ''), ms);
  }
  const busy = {
    depth: 0, timer: 0,
    show(title, text) {
      this.depth++;
      $('#busy-title').textContent = title; $('#busy-text').textContent = text || ''; this.progress(null);
      const el = $('#busy');
      clearTimeout(this.timer);
      if (el.hidden) { el.hidden = false; void el.offsetWidth; }
      el.classList.add('show');
    },
    text(text) { $('#busy-text').textContent = text; },
    progress(frac) {
      const ring = $('#busy-ring');
      ring.classList.toggle('spin', frac == null);
      ring.querySelector('.arc').style.strokeDashoffset = frac == null ? '' : String(150.8 * (1 - clamp(frac, 0, 1)));
    },
    hide() {
      this.depth = Math.max(0, this.depth - 1);
      if (this.depth) return;
      const el = $('#busy');
      el.classList.remove('show');
      this.timer = setTimeout(() => { if (!this.depth) el.hidden = true; }, 280);
    },
    get active() { return this.depth > 0; },
  };

  // ===================================================================== Blätter (Dialoge) von unten
  // Kommen und gehen auf demselben Weg, folgen dem Finger 1:1 und lassen sich mit Schwung wegwischen.
  const sheet = { el: $('#dialog'), card: $('#sheet'), body: $('#dialog-card'), scrim: $('#dialog .scrim'), onDismiss: null, open: false, h: 600 };
  sheet.y = new Spring(0, (v) => {
    sheet.card.style.transform = `translateY(${v}px)`;
    sheet.scrim.style.opacity = String(clamp(1 - v / sheet.h, 0, 1));
  }, 0.5);
  function refreshSheet() { sheet.body.classList.toggle('scrolls', sheet.body.scrollHeight > sheet.body.clientHeight + 1); }
  function openSheet(onDismiss) {
    const wasOpen = !sheet.el.hidden;
    sheet.onDismiss = onDismiss || null; sheet.open = true;
    sheet.el.hidden = false;
    sheet.body.scrollTop = 0;
    sheet.h = sheet.card.offsetHeight + 40;
    refreshSheet();
    if (!wasOpen) sheet.y.set(sheet.h);
    sheet.y.to(0, { damping: 1, response: 0.42 });
  }
  function closeSheet(velocity = 0) {
    if (!sheet.open) return;
    sheet.open = false; sheet.onDismiss = null;
    sheet.h = sheet.card.offsetHeight + 40;
    sheet.y.to(sheet.h, { damping: 1, response: 0.34, velocity }, () => { sheet.el.hidden = true; sheet.body.innerHTML = ''; });
  }
  function dismissSheet(velocity = 0) {
    if (!sheet.open) return;
    if (!sheet.onDismiss) { sheet.y.to(0, { damping: 0.5, response: 0.3, velocity: 420 }); return; } // nur nachgeben: hier muss gewählt werden
    const f = sheet.onDismiss;
    closeSheet(velocity); f();
  }
  (function sheetGestures() {
    let g = null, suppress = false;
    sheet.card.addEventListener('pointerdown', (e) => {
      if (!sheet.open || g) return;
      const wasMoving = sheet.y.moving;
      if (wasMoving) sheet.y.stop(); // mitten in der Bewegung greifen
      g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, start: sheet.y.v, drag: false, wasMoving, tr: tracker(),
        inScroll: sheet.body.classList.contains('scrolls') && sheet.body.contains(e.target) };
      g.tr.add(0, e.clientY);
    });
    sheet.card.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return;
      const dy = e.clientY - g.y0;
      if (!g.drag) {
        if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(e.clientX - g.x0)) return;
        if (g.inScroll && (dy < 0 || sheet.body.scrollTop > 0)) { if (g.wasMoving) sheet.y.to(0); g = null; return; }
        g.drag = true; suppress = true; g.y0 = e.clientY;
        try { sheet.card.setPointerCapture(e.pointerId); } catch (_) { /* egal */ }
      }
      let y = g.start + (e.clientY - g.y0);
      if (y < 0 || !sheet.onDismiss) y = y < 0 ? rubber(y, sheet.h) : rubber(y, sheet.h, 0.3);
      sheet.y.v = y; sheet.y.onUpdate(y);
      g.tr.add(0, e.clientY);
    });
    const up = (e) => {
      if (!g || e.pointerId !== g.id) return;
      const d = g; g = null;
      setTimeout(() => { suppress = false; }, 0);
      if (!d.drag) { if (d.wasMoving && sheet.open) sheet.y.to(0, { damping: 1, response: 0.42 }); return; }
      const vy = d.tr.velocity()[1], end = sheet.y.v + project(vy);
      if (sheet.onDismiss && sheet.open && (end > sheet.h * 0.45 || (vy > 800 && sheet.y.v > 20))) dismissSheet(vy);
      else sheet.y.to(0, { damping: 0.82, response: 0.36, velocity: vy });
    };
    sheet.card.addEventListener('pointerup', up);
    sheet.card.addEventListener('pointercancel', up);
    sheet.card.addEventListener('click', (e) => { if (suppress) { e.stopPropagation(); e.preventDefault(); suppress = false; } }, true);
    sheet.scrim.addEventListener('click', () => dismissSheet());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.open) dismissSheet(); });
  })();

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function btn(html, onclick, cls = 'btn') { const b = el('button', cls + ' press', html); b.onclick = onclick; return b; }
  /** Dialog im Seitenstil (alert/confirm funktionieren nicht überall). Rückgabe: Index des Knopfs.
   *  opts.dismiss: Ergebnis beim Wegwischen (ohne Angabe muss gewählt werden); opts.tiles: große Kacheln. */
  function dialog(title, text, buttons = [{ label: 'OK', cls: 'primary' }], opts = {}) {
    return new Promise((resolve) => {
      const card = sheet.body;
      card.innerHTML = '';
      const h2 = el('h2'); h2.textContent = title; card.append(h2);
      if (text) { const p = el('p'); p.textContent = text; card.append(p); }
      const row = el('div', 'cardbtns' + (opts.tiles ? ' tiles' : ''));
      buttons.forEach((b, i) => {
        const e = btn((b.icon || '') + '<span></span>', () => { closeSheet(); resolve(i); }, 'btn ' + (b.cls || '') + (opts.tiles ? ' tile' : ''));
        e.querySelector('span').textContent = b.label;
        if (b.sub) { const s = el('small'); s.textContent = b.sub; e.append(s); }
        row.append(e);
      });
      card.append(row);
      openSheet(opts.dismiss != null ? () => resolve(opts.dismiss) : null);
    });
  }
  const showError = (what, err) => { console.error(err); haptic([12, 60, 12]); return dialog(what, (err && err.message) || String(err), undefined, { dismiss: 0 }); };

  // ===================================================================== Eingebettete oder mitgelieferte Daten
  function b64ToBytes(b64) {
    b64 = b64.replace(/\s+/g, '');
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
    const n = b64.length, pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
    const out = new Uint8Array(Math.floor((n * 3) / 4) - pad), CH = 1 << 22;
    let o = 0;
    for (let i = 0; i < n; i += CH) { const bin = atob(b64.slice(i, i + CH)); for (let k = 0; k < bin.length; k++) out[o++] = bin.charCodeAt(k); }
    return out;
  }
  const manifestEl = document.getElementById('files-manifest');
  const MANIFEST = manifestEl ? JSON.parse(manifestEl.textContent) : null; // {version, assets:{id:{parts:[...], size}}}
  const hasAsset = (id) => !!document.getElementById('asset-' + id) || !!(MANIFEST && MANIFEST.assets[id]);
  const idb = (() => {
    let p = null;
    const open = () => p || (p = new Promise((res) => {
      try {
        const r = indexedDB.open('pixelklar', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('assets');
        r.onsuccess = () => res(r.result); r.onerror = () => res(null);
      } catch (_) { res(null); }
    }));
    const tx = async (mode, fn) => { const db = await open(); if (!db) return null; return new Promise((res) => { try { const t = db.transaction('assets', mode); const q = fn(t.objectStore('assets')); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (_) { res(null); } }); };
    return { get: (k) => tx('readonly', (s) => s.get(k)), put: (k, v) => tx('readwrite', (s) => s.put(v, k)) };
  })();
  async function gunzip(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  /** Liefert die (entpackten) Bytes eines Bausteins. onProgress(geladen, gesamt) für Downloads. */
  async function asset(id, onProgress) {
    try { return await assetRaw(id, onProgress); }
    catch (err) { throw new Error(`KI-Datei „${id}“: ${(err && err.message) || err}`); }
  }
  async function assetRaw(id, onProgress) {
    const el = document.getElementById('asset-' + id);
    if (el) return gunzip(b64ToBytes(el.textContent));
    const info = MANIFEST && MANIFEST.assets[id];
    if (!info) throw new Error('Baustein fehlt: ' + id);
    const key = MANIFEST.version + ':' + id;
    const cached = await idb.get(key);
    if (cached) return new Uint8Array(cached);
    let text = '', done = 0;
    for (const part of info.parts) {
      const r = await fetch(part);
      if (!r.ok) throw new Error(`Datei ${part} konnte nicht geladen werden (${r.status}). Bitte Internetverbindung prüfen.`);
      const t = await r.text();
      text += t; done += t.length;
      onProgress && onProgress(done, info.size);
    }
    const bytes = await gunzip(b64ToBytes(text));
    idb.put(key, bytes.buffer.slice(0));
    return bytes;
  }
  const assetText = async (id) => new TextDecoder().decode(await asset(id));

  // ===================================================================== KI-Worker
  const AI = {
    worker: null, ready: null, seq: 0, pending: new Map(), loaded: new Map(),
    init() {
      if (this.ready) return this.ready;
      this.ready = (async () => {
        const [ort, wasm] = await Promise.all([assetText('ort'), asset('wasm')]);
        // KI-Laufzeit direkt in den Hintergrundprozess einbauen (kein Nachladen – wichtig für Safari/iPad)
        const src = ort + '\n;\n' + document.getElementById('src-ai').textContent;
        this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
        this.worker.onmessage = (e) => {
          const p = this.pending.get(e.data.id);
          if (!p) return;
          this.pending.delete(e.data.id);
          if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data);
        };
        this.worker.onerror = (e) => {
          const err = new Error('KI-Hintergrundprozess: ' + (e.message || 'konnte nicht gestartet werden'));
          for (const p of this.pending.values()) p.reject(err);
          this.pending.clear();
        };
        await this.call({ type: 'init', wasm: wasm.buffer }, [wasm.buffer]);
      })();
      this.ready.catch(() => { this.ready = null; });
      return this.ready;
    },
    call(msg, transfer) {
      return new Promise((resolve, reject) => {
        const id = ++this.seq;
        this.pending.set(id, { resolve, reject });
        this.worker.postMessage({ ...msg, id }, transfer || []);
      });
    },
    async load(key, bytesFn) {
      if (this.loaded.has(key)) return this.loaded.get(key);
      await this.init();
      const bytes = await bytesFn();
      const buf = bytes.byteOffset === 0 && bytes.buffer.byteLength === bytes.byteLength ? bytes.buffer : bytes.slice().buffer;
      const r = await this.call({ type: 'load', key, bytes: buf }, [buf]);
      this.loaded.set(key, r);
      return r;
    },
    async run(key, feeds, outputs) {
      const transfer = [];
      for (const f of Object.values(feeds)) if (!transfer.includes(f.data.buffer)) transfer.push(f.data.buffer);
      return (await this.call({ type: 'run', key, feeds, outputs }, transfer)).out;
    },
  };
  /** Modell laden – mit verständlicher Fortschrittsanzeige beim ersten Mal. */
  async function model(id) {
    if (AI.loaded.has(id)) return AI.loaded.get(id);
    const first = !AI.ready;
    busy.text(first ? 'Die KI wird gestartet. Beim ersten Mal dauert das etwas länger.' : 'KI-Modell wird geladen …');
    const onProgress = (d, t) => { busy.progress(t ? d / t : null); busy.text(`KI wird geladen: ${Math.round((d / Math.max(t, 1)) * 100)} %`); };
    await AI.init();
    const r = await AI.load(id, () => asset(id, onProgress));
    busy.progress(null);
    return r;
  }

  // ===================================================================== Dokument & Verlauf
  class Doc {
    constructor(rgba, w, h, name) {
      Object.assign(this, { w, h, name, original: rgba, work: rgba, raw: null, segOf: -1 });
      const N = w * h;
      this.keep = new Uint8Array(N); this.drop = new Uint8Array(N); this.obj = new Uint8Array(N);
      this.undoStack = []; this.workVer = 1; this.rawVer = 1; this.ovVer = 1; this.dirty = false;
    }
    begin(label, ...layers) {
      this.undoStack.push({ label, work: this.work, raw: this.raw, keep: this.keep, drop: this.drop, obj: this.obj, segOf: this.segOf });
      if (this.undoStack.length > 30) this.undoStack.shift();
      for (const l of layers) this[l] = this[l].slice();
      if (layers.includes('keep') || layers.includes('drop')) this.ovVer++;
      this.dirty = true;
    }
    undo() {
      const s = this.undoStack.pop();
      if (!s) return null;
      if (s.work !== this.work) this.workVer++;
      if (s.raw !== this.raw) this.rawVer++;
      if (s.keep !== this.keep || s.drop !== this.drop) this.ovVer++;
      Object.assign(this, { work: s.work, raw: s.raw, keep: s.keep, drop: s.drop, obj: s.obj, segOf: s.segOf });
      return s.label;
    }
  }
  let doc = null;

  // ===================================================================== Zustand
  const S = {
    mode: 'bg',                 // bg | obj
    bgTool: 'move',             // move | keep | drop
    objTool: 'tap',             // tap | paint | erase | move
    size: COARSE ? 40 : 30,     // Pinselradius in Bildschirm-Pixeln (wirkt unabhängig vom Zoom gleich groß)
    before: false,
    mask: Object.assign({}, IP.MASK_DEFAULTS),
    bg: Object.assign({}, IP.BG_DEFAULTS),
  };
  const brushRadiusImg = () => Math.max(1, S.size / view.zoom);


  // ===================================================================== Anzeige
  const canvas = $('#view'), ctx = canvas.getContext('2d');
  const view = { zoom: 1, ox: 0, oy: 0, moved: false };
  const L = {}; // orig, result, obj, before, prev
  let cache = null, ring = null;
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function layerFrom(rgba, w, h) { const c = mkCanvas(w, h); c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0); return c; }
  function setupLayers() {
    L.orig = layerFrom(doc.work, doc.w, doc.h);
    L.result = null; L.before = null; L.prev = null;
    L.objBuf = new Uint8ClampedArray(doc.w * doc.h * 4);
    for (let j = 0; j < L.objBuf.length; j += 4) { L.objBuf[j] = 255; L.objBuf[j + 1] = 69; L.objBuf[j + 2] = 58; }
    L.objImg = new ImageData(L.objBuf, doc.w, doc.h);
    L.obj = mkCanvas(doc.w, doc.h);
    updateObjLayer();
  }
  function updateObjLayer(rect) {
    const { w } = doc, o = doc.obj, b = L.objBuf;
    const [x0, y0, x1, y1] = rect || [0, 0, doc.w, doc.h];
    for (let y = y0; y < y1; y++) for (let x = x0, i = y * w + x0; x < x1; x++, i++) b[i * 4 + 3] = o[i] ? 70 + ((o[i] * 110) >> 8) : 0;
    L.obj.getContext('2d').putImageData(L.objImg, 0, 0, x0, y0, x1 - x0, y1 - y0);
    draw();
  }
  // Überblendungen: Foto erscheint, Ergebnis löst den Hintergrund auf, Objekt verschwindet, Vorher/Nachher
  const fx = { appear: new Spring(1, draw), reveal: new Spring(1, draw), swap: new Spring(1, draw), before: new Spring(0, draw) };
  // Ansicht (Zoom, Verschiebung) als drei unabhängige Federn
  const VS = {
    z: new Spring(1, (v) => { view.zoom = v; draw(); }, 1e-4),
    x: new Spring(0, (v) => { view.ox = v; draw(); }, 0.05),
    y: new Spring(0, (v) => { view.oy = v; draw(); }, 0.05),
  };
  const VKEY = { z: 'zoom', x: 'ox', y: 'oy' };
  function stopView() { for (const k in VS) { VS[k].stop(); VS[k].v = view[VKEY[k]]; VS[k].vel = 0; } }
  /** Zur Zielansicht federn – eine laufende Bewegung wird mit ihrer Geschwindigkeit übernommen. */
  function animateView(z, x, y, { damping = 1, response = 0.45, vx, vy } = {}) {
    for (const k in VS) if (!VS[k].moving) { VS[k].v = view[VKEY[k]]; VS[k].vel = 0; }
    VS.z.to(z, { damping, response });
    VS.x.to(x, { damping, response, velocity: vx });
    VS.y.to(y, { damping, response, velocity: vy });
  }
  const cw = () => canvas.width / (window.devicePixelRatio || 1), ch = () => canvas.height / (window.devicePixelRatio || 1);
  /** Freier Bildbereich zwischen oberer Leiste und unterer Palette. */
  function visible() {
    const H = ch(), bar = $('#topbar'), dock = $('#dock');
    const y0 = bar.hidden ? 0 : bar.offsetTop + bar.offsetHeight;
    const y1 = dock.hidden ? H : Math.min(H, dock.offsetTop);
    return { x0: 0, y0, x1: cw(), y1: Math.max(y0 + 60, y1) };
  }
  function layout() {
    const V = visible(), st = document.documentElement.style;
    st.setProperty('--vt', Math.round(V.y0) + 'px');
    st.setProperty('--vb', Math.round(ch() - V.y1) + 'px');
  }
  function fitView() {
    const V = visible(), m = 14;
    if (cw() < 980 && !$('#topbar').hidden) V.y0 += 44; // Platz für den Hinweis unter der Leiste
    let z = Math.min((V.x1 - V.x0 - 2 * m) / doc.w, (V.y1 - V.y0 - 2 * m) / doc.h, 3);
    if (!(z > 0)) z = 0.1;
    return { z, x: V.x0 + (V.x1 - V.x0 - doc.w * z) / 2, y: V.y0 + (V.y1 - V.y0 - doc.h * z) / 2 };
  }
  function fit() {
    if (!doc) return;
    const f = fitView();
    Object.assign(view, { zoom: f.z, ox: f.x, oy: f.y, moved: false });
    stopView(); draw();
  }
  function fitAnimated() { if (!doc) return; const f = fitView(); view.moved = false; animateView(f.z, f.x, f.y); }
  function bounds(z) {
    const V = visible(), W = doc.w * z, H = doc.h * z, r = {};
    if (W <= V.x1 - V.x0) r.minX = r.maxX = V.x0 + (V.x1 - V.x0 - W) / 2; else { r.minX = V.x1 - W; r.maxX = V.x0; }
    if (H <= V.y1 - V.y0) r.minY = r.maxY = V.y0 + (V.y1 - V.y0 - H) / 2; else { r.minY = V.y1 - H; r.maxY = V.y0; }
    r.dw = V.x1 - V.x0; r.dh = V.y1 - V.y0;
    return r;
  }
  const zoomLimits = () => { const f = fitView().z; return [f, Math.max(8, f * 2)]; };
  /** Nach einer Geste: Zoom in die Grenzen holen, an den Rändern einrasten, Schwung mitnehmen. */
  function settle(anchor, vx = 0, vy = 0) {
    if (!doc) return;
    const [zMin, zMax] = zoomLimits(), V = visible();
    const z = clamp(view.zoom, zMin, zMax), a = anchor || [(V.x0 + V.x1) / 2, (V.y0 + V.y1) / 2];
    const ix = (a[0] - view.ox) / view.zoom, iy = (a[1] - view.oy) / view.zoom, b = bounds(z);
    const x = clamp(a[0] - ix * z + project(vx), b.minX, b.maxX), y = clamp(a[1] - iy * z + project(vy), b.minY, b.maxY);
    const momentum = Math.hypot(vx, vy) > 250;
    view.moved = z > zMin * 1.001;
    animateView(z, x, y, { vx, vy, damping: momentum ? 0.86 : 1, response: momentum ? 0.55 : 0.42 });
  }
  function needsSettle() {
    if (!doc) return false;
    const [zMin, zMax] = zoomLimits(), b = bounds(view.zoom);
    return view.zoom < zMin * 0.999 || view.zoom > zMax * 1.001 || view.ox < b.minX - 0.5 || view.ox > b.maxX + 0.5 || view.oy < b.minY - 0.5 || view.oy > b.maxY + 0.5;
  }
  function doubleTap(p) {
    const [zMin, zMax] = zoomLimits();
    if (view.zoom > zMin * 1.05) { fitAnimated(); return; }
    const z = Math.min(zMax, zMin * 2.5), ix = (p[0] - view.ox) / view.zoom, iy = (p[1] - view.oy) / view.zoom, b = bounds(z);
    view.moved = true;
    animateView(z, clamp(p[0] - ix * z, b.minX, b.maxX), clamp(p[1] - iy * z, b.minY, b.maxY));
  }
  /** Foto erscheint: wächst sanft auf seine Größe und blendet ein. */
  function appear() {
    const f = { z: view.zoom, x: view.ox, y: view.oy }, V = visible(), cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2, s = 0.92;
    view.zoom = f.z * s; view.ox = cx - (cx - f.x) * s; view.oy = cy - (cy - f.y) * s;
    animateView(f.z, f.x, f.y, { response: 0.6 });
    fx.reveal.set(1); fx.swap.set(1); fx.before.set(0);
    fx.appear.set(0); fx.appear.to(1, { response: 0.4 });
  }
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
    layout();
    if (doc && !view.moved && !VS.z.moving) fit(); else draw();
  }
  new ResizeObserver(resize).observe($('#stage'));
  // Ändert sich die Bedienung (Moduswechsel, Drehen), gleitet das Foto in den neuen freien Bereich
  new ResizeObserver(() => {
    layout();
    if (doc && !view.moved && !gesture && !VS.z.moving) fitAnimated();
  }).observe($('#dock'));
  let checker = null;
  let drawQueued = false;
  function draw() { if (!drawQueued) { drawQueued = true; requestAnimationFrame(paint); } }
  function paint() {
    drawQueued = false;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw(), ch());
    if (!doc) return;
    const x = view.ox, y = view.oy, w = doc.w * view.zoom, h = doc.h * view.zoom, A = clamp(fx.appear.v, 0, 1);
    ctx.imageSmoothingEnabled = view.zoom < 2; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = A;
    if (S.mode === 'bg' && L.result && doc.raw) {
      if (!checker) {
        const c = mkCanvas(20, 20), g = c.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, 20, 20); g.fillStyle = '#c7c7cc'; g.fillRect(0, 0, 10, 10); g.fillRect(10, 10, 10, 10);
        checker = ctx.createPattern(c, 'repeat');
      }
      ctx.fillStyle = checker; ctx.fillRect(x, y, w, h);
      ctx.drawImage(L.result, x, y, w, h);
      const r = clamp(fx.reveal.v, 0, 1);
      if (r < 1) { ctx.globalAlpha = A * (1 - r); ctx.drawImage(L.orig, x, y, w, h); }
    } else {
      ctx.drawImage(L.orig, x, y, w, h);
      const s = clamp(fx.swap.v, 0, 1);
      if (s < 1 && L.prev) { ctx.globalAlpha = A * (1 - s); ctx.drawImage(L.prev, x, y, w, h); }
    }
    const b = clamp(fx.before.v, 0, 1);
    if (S.mode === 'obj' && b < 1) { ctx.globalAlpha = A * (1 - b); ctx.drawImage(L.obj, x, y, w, h); }
    if (b > 0) {
      if (!L.before) L.before = layerFrom(doc.original, doc.w, doc.h);
      ctx.globalAlpha = A * b; ctx.drawImage(L.before, x, y, w, h);
    }
    ctx.globalAlpha = 1;
    if (ring) {
      ctx.beginPath(); ctx.arc(ring[0], ring[1], S.size, 0, 7);
      if (ring[2]) { ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill(); }
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
  }

  // ===================================================================== Vorschau-Berechnung
  const R = { worker: null, busy: false, again: false, sentImage: -1, sentRaw: -1, sentOv: -1, gen: 0, doc: null, waiters: [] };
  function renderWorker() {
    if (!R.worker) {
      const src = document.getElementById('src-imgproc').textContent + '\n' + document.getElementById('src-render').textContent;
      R.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      R.worker.onmessage = onRendered;
    }
    return R.worker;
  }
  let renderTimer = 0;
  function scheduleRender(delay = 20) { if (!doc) return; clearTimeout(renderTimer); renderTimer = setTimeout(() => { renderTimer = 0; startRender(); }, delay); }
  function startRender() {
    if (!doc || !doc.raw) { R.waiters.splice(0).forEach((f) => f()); return; }
    if (R.busy) { R.again = true; return; }
    R.busy = true; R.again = false;
    const d = doc, msg = { gen: ++R.gen, w: d.w, h: d.h, mask: S.mask, bg: S.bg, wantCaches: cache && R.doc === d ? cache.cacheKey : '' };
    const tr = [];
    if (R.sentImage !== d.workVer || R.doc !== d) { msg.image = d.work.slice(); msg.imageVer = d.workVer; tr.push(msg.image.buffer); R.sentImage = d.workVer; }
    if (R.sentRaw !== d.rawVer || R.doc !== d) { msg.raw = d.raw.slice(); msg.rawVer = d.rawVer; tr.push(msg.raw.buffer); R.sentRaw = d.rawVer; }
    if (R.sentOv !== d.ovVer || R.doc !== d) { msg.keep = d.keep.slice(); msg.drop = d.drop.slice(); msg.ovVer = d.ovVer; tr.push(msg.keep.buffer, msg.drop.buffer); R.sentOv = d.ovVer; }
    if (R.doc !== d) { msg.bgImage = null; msg.bgImageVer = 0; }
    R.doc = d;
    renderWorker().postMessage(msg, tr);
  }
  function onRendered(e) {
    const r = e.data;
    R.busy = false;
    if (r.error) console.error(r.error);
    else if (doc && R.doc === doc) {
      if (!r.refined && cache) Object.assign(r, { refined: cache.refined, fg: cache.fg, under: cache.under });
      cache = r;
      cache.img = new ImageData(r.result, doc.w, doc.h);
      if (!L.result) L.result = mkCanvas(doc.w, doc.h);
      L.result.getContext('2d').putImageData(cache.img, 0, 0);
      draw();
    }
    if (R.again) startRender(); else R.waiters.splice(0).forEach((f) => f());
  }
  function renderNow() {
    return new Promise((res) => {
      if (!doc || !doc.raw) return res();
      if (!R.busy && !renderTimer && cache && R.doc === doc && R.sentImage === doc.workVer && R.sentRaw === doc.rawVer && R.sentOv === doc.ovVer) return res();
      R.waiters.push(res); clearTimeout(renderTimer); renderTimer = 0; startRender();
    });
  }
  function updateRegion(rect) {
    if (!cache || !doc || !cache.refined || cache.refined.length !== doc.w * doc.h) return;
    const a = IP.applyOverrides(cache.refined, doc.keep, doc.drop, doc.w, rect);
    IP.composite(cache.fg, a, cache.under, cache.result, doc.w, rect);
    L.result.getContext('2d').putImageData(cache.img, 0, 0, rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]);
    draw();
  }

  // ===================================================================== KI-Abläufe
  function canvasPixels(src, w, h, dw, dh, flip) {
    const c = mkCanvas(dw, dh), g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (flip) { g.translate(dw, 0); g.scale(-1, 1); }
    g.drawImage(src, 0, 0, dw, dh);
    return g.getImageData(0, 0, dw, dh).data;
  }
  const SEG = {
    isnet: { size: 1024, mean: [0.5, 0.5, 0.5], std: [1, 1, 1] },
    u2netp: { size: 320, mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225] },
  };
  async function segment() {
    const d = doc, id = hasAsset('isnet') ? 'isnet' : 'u2netp', cfg = SEG[id];
    busy.show('Hintergrund wird entfernt …', '');
    try {
      const info = await model(id);
      busy.text('Die KI sucht das Motiv …');
      await nextFrame();
      const n = cfg.size, N = n * n, px = canvasPixels(layerFrom(d.work, d.w, d.h), d.w, d.h, n, n, false);
      let mx = 1e-6;
      for (let j = 0; j < px.length; j += 4) mx = Math.max(mx, px[j], px[j + 1], px[j + 2]);
      const t = new Float32Array(3 * N);
      for (let i = 0, j = 0; i < N; i++, j += 4) for (let c = 0; c < 3; c++) t[c * N + i] = (px[j + c] / mx - cfg.mean[c]) / cfg.std[c];
      const out = await AI.run(id, { [info.inputs[0]]: { type: 'float32', data: t, dims: [1, 3, n, n] } }, [info.outputs[0]]);
      const o = out[info.outputs[0]], dims = o.dims, oh = dims[dims.length - 2], ow = dims[dims.length - 1];
      const pred = Float32Array.from(o.data.subarray(0, oh * ow));
      let lo = Infinity, hi = -Infinity;
      for (const v of pred) { if (v < lo) lo = v; if (v > hi) hi = v; }
      for (let i = 0; i < pred.length; i++) pred[i] = hi - lo > 1e-6 ? (pred[i] - lo) / (hi - lo) : 0;
      busy.text('Fast fertig …');
      await nextFrame();
      const raw = IP.resize(pred, ow, oh, d.w, d.h);
      for (let i = 0; i < raw.length; i++) raw[i] = clamp(raw[i], 0, 1);
      if (doc !== d) return;
      d.begin('Hintergrund entfernt');
      d.raw = raw; d.rawVer++; d.segOf = d.workVer;
      await renderNow();
      fx.reveal.set(0); fx.reveal.to(1, { response: 0.7 }); // der Hintergrund löst sich auf
      haptic(10);
      toast('Fertig! Reste mit dem Finger nachbessern oder speichern.', 5000);
    } finally { busy.hide(); updateUI(); }
  }

  const sam = { key: null, emb: null, scale: 1, nw: 0, nh: 0, running: false };
  async function prepareSam() {
    if (!doc || !hasAsset('msam_enc')) return false;
    const key = doc.workVer + ':' + doc.w;
    if (sam.key === key) return true;
    busy.show('KI schaut sich das Foto an …', '');
    try {
      const enc = await model('msam_enc');
      await model('msam_dec');
      busy.text('Gleich kannst du Objekte antippen.');
      await nextFrame();
      const s = 1024 / Math.max(doc.w, doc.h), nw = Math.round(doc.w * s), nh = Math.round(doc.h * s);
      const px = canvasPixels(layerFrom(doc.work, doc.w, doc.h), doc.w, doc.h, nw, nh, false);
      const t = new Float32Array(nw * nh * 3);
      for (let i = 0, j = 0; i < nw * nh; i++, j += 4) { t[i * 3] = px[j]; t[i * 3 + 1] = px[j + 1]; t[i * 3 + 2] = px[j + 2]; }
      const out = await AI.run('msam_enc', { [enc.inputs[0]]: { type: 'float32', data: t, dims: [nh, nw, 3] } }, [enc.outputs[0]]);
      Object.assign(sam, { key, emb: out[enc.outputs[0]], scale: s, nw, nh });
      return true;
    } finally { busy.hide(); }
  }
  /** Objekt unter dem Finger finden → Maske (Uint8Array, 0..255) in Bildgröße. */
  async function samAt(x, y) {
    const dec = await model('msam_dec');
    const iouName = dec.outputs.find((n) => /iou/i.test(n)) || dec.outputs[1], lowName = dec.outputs.find((n) => /low/i.test(n)) || dec.outputs[2];
    const out = await AI.run('msam_dec', {
      image_embeddings: { type: 'float32', data: Float32Array.from(sam.emb.data), dims: sam.emb.dims },
      point_coords: { type: 'float32', data: Float32Array.from([x * sam.scale, y * sam.scale, 0, 0]), dims: [1, 2, 2] },
      point_labels: { type: 'float32', data: Float32Array.from([1, -1]), dims: [1, 2] },
      mask_input: { type: 'float32', data: new Float32Array(65536), dims: [1, 1, 256, 256] },
      has_mask_input: { type: 'float32', data: new Float32Array(1), dims: [1] },
      orig_im_size: { type: 'float32', data: Float32Array.from([sam.nh, sam.nw]), dims: [2] },
    }, [iouName, lowName]);
    const iou = out[iouName].data, low = out[lowName], k = low.dims.length === 4 ? low.dims[1] : 1;
    // Bei mehreren Vorschlägen: den besten nehmen, aber keine Riesenflächen (meist Hintergrund)
    let best = -1, bestScore = -Infinity;
    for (let i = 0; i < k; i++) {
      const m = low.data.subarray(i * 65536, (i + 1) * 65536);
      let area = 0;
      for (let p = 0; p < m.length; p++) if (m[p] > 0) area++;
      const frac = area / 65536, score = iou[i] - (frac > 0.5 ? 1 : 0);
      if (area > 0 && score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) return null;
    const up = IP.resize(Float32Array.from(low.data.subarray(best * 65536, (best + 1) * 65536)), 256, 256, 1024, 1024);
    const crop = new Float32Array(sam.nw * sam.nh);
    for (let r = 0; r < sam.nh; r++) crop.set(up.subarray(r * 1024, r * 1024 + sam.nw), r * sam.nw);
    const full = IP.resize(crop, sam.nw, sam.nh, doc.w, doc.h), m = new Uint8Array(full.length);
    for (let i = 0; i < full.length; i++) m[i] = full[i] > 0 ? 255 : 0;
    return IP.growU8(m, doc.w, doc.h, Math.max(2, Math.round(Math.max(doc.w, doc.h) / 400)));
  }
  async function tapObject(x, y) {
    if (sam.running || !doc || x < 0 || y < 0 || x >= doc.w || y >= doc.h) return;
    sam.running = true;
    hint('Suche das Objekt …');
    try {
      if (!(await prepareSam())) return;
      const m = await samAt(x, y);
      if (!m) { toast('Da wurde nichts erkannt. Tippe genauer auf das Objekt oder male es an.'); return; }
      doc.begin('Objekt markiert', 'obj');
      for (let i = 0; i < m.length; i++) if (m[i] > doc.obj[i]) doc.obj[i] = m[i];
      updateObjLayer();
      haptic();
    } catch (err) { showError('Antippen hat nicht geklappt', err); }
    finally { sam.running = false; updateUI(); }
  }

  async function removeObjects() {
    const d = doc;
    let any = false;
    for (let i = 0; i < d.obj.length; i++) if (d.obj[i] > 127) { any = true; break; }
    if (!any) { toast('Erst etwas markieren: antippen oder mit dem Finger übermalen.'); return; }
    busy.show('Wird entfernt …', '');
    try {
      const info = await model('migan');
      const { w, h } = d, p = Object.assign({}, IP.INPAINT_DEFAULTS);
      let mask = new Uint8Array(w * h);
      for (let i = 0; i < mask.length; i++) mask[i] = d.obj[i] > 127 ? 255 : 0;
      mask = IP.growU8(mask, w, h, Math.max(4, Math.round(Math.max(w, h) / 250)));
      for (let i = 0; i < mask.length; i++) mask[i] = mask[i] > 127 ? 1 : 0;
      const work = new Uint8ClampedArray(d.work);
      const regions = IP.inpaintRegions(mask, w, h, p);
      for (let k = 0; k < regions.length; k++) {
        busy.text(regions.length > 1 ? `Bereich ${k + 1} von ${regions.length} …` : 'Die KI füllt die Stelle passend auf …');
        await nextFrame();
        const [x0, y0, x1, y1] = regions[k], rw = x1 - x0, rh = y1 - y0, side = Math.max(rw, rh);
        const crop = squareCrop(work, w, x0, y0, rw, rh, side, false), cm = squareCrop(mask, w, x0, y0, rw, rh, side, true);
        const filled = await migan(crop, cm, side, info);
        const soft = IP.gauss(IP.shiftMask(Float32Array.from(cm), side, side, 3), side, side, 3);
        for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
          const si = y * side + x, a = Math.max(cm[si], soft[si]);
          if (a <= 0) continue;
          const di = ((y0 + y) * w + x0 + x) * 4;
          for (let c = 0; c < 3; c++) work[di + c] = filled[si * 4 + c] * a + work[di + c] * (1 - a);
        }
      }
      if (doc !== d) return;
      d.begin('Objekt entfernt');
      d.work = work; d.workVer++; d.obj = new Uint8Array(w * h);
      L.prev = L.orig; L.orig = layerFrom(d.work, w, h); updateObjLayer(); sam.key = null;
      fx.swap.set(0); fx.swap.to(1, { response: 0.8 }, () => { L.prev = null; }); // das Objekt verblasst
      haptic(10);
      toast('Weg ist es! Rückgängig oben links mit dem Pfeil.');
    } catch (err) { showError('Entfernen hat nicht geklappt', err); }
    finally { busy.hide(); updateUI(); }
  }
  function squareCrop(src, w, x0, y0, rw, rh, side, isMask) {
    const out = isMask ? new Uint8Array(side * side) : new Uint8ClampedArray(side * side * 4);
    for (let y = 0; y < side; y++) {
      let sy = y; if (sy >= rh) sy = Math.max(0, 2 * rh - sy - 2);
      for (let x = 0; x < side; x++) {
        let sx = x; if (sx >= rw) sx = Math.max(0, 2 * rw - sx - 2);
        const si = (y0 + sy) * w + x0 + sx, di = y * side + x;
        if (isMask) out[di] = x < rw && y < rh ? src[si] : 0;
        else { out[di * 4] = src[si * 4]; out[di * 4 + 1] = src[si * 4 + 1]; out[di * 4 + 2] = src[si * 4 + 2]; out[di * 4 + 3] = 255; }
      }
    }
    return out;
  }
  function resizeRGBA(rgba, sw, sh, dw, dh) {
    if (sw === dw && sh === dh) return rgba;
    const p = IP.planes(rgba, sw, sh, dw, dh), out = new Uint8ClampedArray(dw * dh * 4);
    for (let i = 0, j = 0; i < dw * dh; i++, j += 4) { out[j] = p[0][i] * 255 + 0.5; out[j + 1] = p[1][i] * 255 + 0.5; out[j + 2] = p[2][i] * 255 + 0.5; out[j + 3] = 255; }
    return out;
  }
  async function migan(crop, mask, side, info) {
    const S5 = 512, N = S5 * S5, img = resizeRGBA(crop, side, side, S5, S5);
    const mf = new Float32Array(mask.length);
    for (let i = 0; i < mask.length; i++) mf[i] = mask[i];
    const mk = IP.resize(mf, side, side, S5, S5);
    const t = new Uint8Array(3 * N), mt = new Uint8Array(N);
    for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) t[c * N + i] = img[i * 4 + c]; mt[i] = mk[i] > 0 ? 0 : 255; }
    const r = await AI.run('migan', { image: { type: 'uint8', data: t, dims: [1, 3, S5, S5] }, mask: { type: 'uint8', data: mt, dims: [1, 1, S5, S5] } }, [info.outputs[0]]);
    const out = r[info.outputs[0]].data, rgba = new Uint8ClampedArray(N * 4);
    for (let i = 0; i < N; i++) { rgba[i * 4] = out[i]; rgba[i * 4 + 1] = out[N + i]; rgba[i * 4 + 2] = out[2 * N + i]; rgba[i * 4 + 3] = 255; }
    return resizeRGBA(rgba, S5, S5, side, side);
  }

  // ===================================================================== Foto laden
  async function openFile(file) {
    if (!file) return;
    busy.show('Foto wird geöffnet …', '');
    let r;
    try {
      const src = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(async () => {
        const img = new Image(); img.src = URL.createObjectURL(file); await img.decode(); return img;
      });
      let w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
      if (Math.max(w, h) > MAX_SIDE) { const s = MAX_SIDE / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
      const c = mkCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
      const data = g.getImageData(0, 0, w, h).data;
      for (let j = 3; j < data.length; j += 4) data[j] = 255;
      r = { data, w, h };
    } catch (err) { busy.hide(); showError('Das Foto ließ sich nicht öffnen', err); return; }
    busy.hide();
    doc = new Doc(r.data, r.w, r.h, (file.name || 'foto').replace(/\.[^.]+$/, ''));
    cache = null; R.doc = null; sam.key = null;
    setupLayers();
    $('#start').hidden = true;
    updateUI(); fit(); appear();
    const choice = await dialog('Was möchtest du machen?', 'Du kannst später jederzeit unten umschalten.', [
      { label: 'Hintergrund entfernen', sub: 'Motiv freistellen', cls: 'primary', icon: ICON_PERSON },
      { label: 'Objekt entfernen', sub: 'Störendes wegzaubern', icon: ICON_OBJ },
    ], { tiles: true });
    setMode(choice === 1 ? 'obj' : 'bg');
  }
  const svg = (body) => '<svg class="ico" viewBox="0 0 24 24">' + body + '</svg>';
  const ICON_PERSON = $('#m-bg svg').outerHTML;
  const ICON_OBJ = $('#m-obj svg').outerHTML;
  const ICON_PHOTO = svg('<rect x="2.5" y="5" width="19" height="15" rx="3.5"/><circle cx="8.5" cy="10" r="1.7"/><path d="M3 17.5l4.6-4 3.4 2.9 3-2.4 6.6 5.4"/>');
  const BRUSH = '<path d="M20.5 3.5l-8.6 8.6"/><path d="M11.4 12.6c-2.4-.9-4.9.6-5.2 3.2-.2 1.6-1 2.6-2.4 3.2 3.6.9 7.4-.2 8.3-2.8.5-1.3.2-2.6-.7-3.6z" fill="FILL" stroke="none"/>';
  const I = {
    move: svg('<path d="M12 3v18M3 12h18M9.5 5.5 12 3l2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5"/>'),
    keep: svg(BRUSH.replace('FILL', 'currentColor') + '<circle cx="18" cy="17.6" r="4.6" fill="#30d158" stroke="none"/><path d="M18 15.4v4.4M15.8 17.6h4.4" stroke="#000" stroke-width="1.8"/>'),
    drop: svg(BRUSH.replace('FILL', 'currentColor') + '<circle cx="18" cy="17.6" r="4.6" fill="#ff453a" stroke="none"/><path d="M15.8 17.6h4.4" stroke="#fff" stroke-width="1.8"/>'),
    tap: svg('<path d="M10 13.5V5.8a1.6 1.6 0 0 1 3.2 0v5.4l4.3 1a2.2 2.2 0 0 1 1.7 2.5l-.7 4.4a2.4 2.4 0 0 1-2.4 2H12a2.4 2.4 0 0 1-1.9-.9l-3.6-4.6a1.6 1.6 0 0 1 2.4-2.1z"/><path d="M7.2 7.4a4.6 4.6 0 0 1 8.7-1.8" opacity=".5"/>'),
    paint: svg(BRUSH.replace('FILL', '#ff453a')),
    erase: svg('<path d="M9 20.5h11"/><path d="M4.6 14.4l8.8-8.8a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8l-7.8 7.8a3.6 3.6 0 0 1-2.5 1.1H8.5a2 2 0 0 1-1.4-.6l-2.5-2.5a2.1 2.1 0 0 1 0-3z"/><path d="M8.6 10.4l5.6 5.6"/>'),
    wand: svg('<path d="M4 20 14.5 9.5"/><path d="M12.8 7.8l3.4 3.4"/><path d="M18.5 2.8v3.4M16.8 4.5h3.4M20.5 10v2.4M19.3 11.2h2.4M11.5 3.2v2M10.5 4.2h2" stroke="#ffd60a"/>'),
    trash: svg('<path d="M4 6.5h16M9.5 6.5V4.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7M6.2 6.5l.9 12.4a2 2 0 0 0 2 1.8h5.8a2 2 0 0 0 2-1.8l.9-12.4"/>'),
  };

  // ===================================================================== Modi & Bedienfelder
  async function setMode(m) {
    S.mode = m;
    const idx = m === 'obj' ? 1 : 0;
    $('#m-bg').setAttribute('aria-selected', String(m === 'bg'));
    $('#m-obj').setAttribute('aria-selected', String(m === 'obj'));
    if (!sd && segSpring.target !== idx) segTo(idx);
    $('#panel-bg').hidden = m !== 'bg';
    $('#panel-obj').hidden = m !== 'obj';
    updateUI(); draw();
    try {
      if (m === 'bg' && doc && doc.segOf !== doc.workVer) await segment();
      else if (m === 'obj' && S.objTool === 'tap') await prepareSam();
    } catch (err) { showError(m === 'bg' ? 'Freistellen hat nicht geklappt' : 'Die KI-Auswahl ließ sich nicht starten', err); }
    updateUI();
  }

  const SWATCHES = [
    { id: 'transparent', label: 'Durchsichtig', cls: 'checker' },
    { id: '#ffffff', label: 'Weiß' }, { id: '#000000', label: 'Schwarz' }, { id: '#8e8e93', label: 'Grau' },
    { id: '#cfe4ff', label: 'Hellblau' }, { id: '#2f6fe0', label: 'Blau' }, { id: '#30a14e', label: 'Grün' },
    { id: '#ffe08a', label: 'Gelb' }, { id: '#ffc7d6', label: 'Rosa' },
    { id: 'blur', label: 'Unscharf', css: 'radial-gradient(circle at 35% 40%, #9bb3c9, #4b5a6b 70%)' },
  ];
  function tools(mode, list) {
    const row = el('div', 'tools');
    row.setAttribute('role', 'toolbar');
    for (const [t, icon, label] of list) {
      const b = btn(icon + '<span></span>', () => {
        if (mode === 'bg') S.bgTool = t; else S.objTool = t;
        updateUI();
        if (mode === 'obj' && t === 'tap') prepareSam().catch((err) => showError('Die KI-Auswahl ließ sich nicht starten', err));
      }, 'tool');
      b.lastChild.textContent = label;
      b.dataset.tool = mode + ':' + t;
      row.append(b);
    }
    return row;
  }
  function buildPanels() {
    // ---- Hintergrund: Farbleiste + Werkzeuge
    const pb = $('#panel-bg'); pb.innerHTML = '';
    const strip = el('div', 'strip');
    for (const s of SWATCHES) {
      const b = el('button', 'swatch');
      b.dataset.bg = s.id; b.setAttribute('aria-label', 'Hintergrund: ' + (s.id === 'transparent' ? 'durchsichtig' : s.label));
      const chip = el('span', 'chip ' + (s.cls || ''));
      if (!s.cls) chip.style.background = s.css || s.id;
      const small = el('small'); small.textContent = s.label;
      b.append(chip, small);
      b.onclick = () => setBackground(s.id);
      strip.append(b);
    }
    const pick = el('label', 'swatch'), chip = el('span', 'chip');
    chip.style.background = 'conic-gradient(#ff453a, #ffd60a, #30d158, #64d2ff, #0a84ff, #bf5af2, #ff453a)';
    const ci = el('input'); ci.type = 'color'; ci.id = 'own-color'; ci.setAttribute('aria-label', 'Eigene Farbe');
    ci.oninput = () => setBackground(ci.value);
    chip.append(ci);
    const small = el('small'); small.textContent = 'Eigene';
    pick.append(chip, small);
    strip.append(pick);
    pb.append(strip, tools('bg', [['move', I.move, 'Verschieben'], ['keep', I.keep, 'Zurückholen'], ['drop', I.drop, 'Wegradieren']]));
    // ---- Objekt: Werkzeuge + Aktion
    const po = $('#panel-obj'); po.innerHTML = '';
    const acts = el('div', 'actions');
    const clr = btn(I.trash + '<span class="wide">Markierung</span><span>löschen</span>', () => {
      if (!doc) return;
      doc.begin('Markierung gelöscht', 'obj'); doc.obj.fill(0); updateObjLayer(); updateUI();
    }, 'cap');
    clr.id = 'b-clear'; clr.setAttribute('aria-label', 'Markierung löschen');
    const go = btn(I.wand + 'Wegmachen', removeObjects, 'cap red');
    go.id = 'b-remove';
    acts.append(clr, go);
    po.append(tools('obj', [['tap', I.tap, 'Antippen'], ['paint', I.paint, 'Übermalen'], ['erase', I.erase, 'Radieren'], ['move', I.move, 'Verschieben']]), acts);
  }
  function setBackground(id) {
    if (id === 'transparent') S.bg.mode = 'transparent';
    else if (id === 'blur') S.bg.mode = 'blur';
    else { S.bg.mode = 'color'; S.bg.color = id; }
    updateUI(); scheduleRender(0);
  }
  const hint = (text) => pill($('#hintpill'), text || '');
  function updateUI() {
    const has = !!doc;
    $('#topbar').hidden = !has;
    $('#dock').hidden = !has;
    $('#b-undo').disabled = !has || !doc.undoStack.length;
    const cur = S.bg.mode === 'color' ? S.bg.color : S.bg.mode;
    document.querySelectorAll('.swatch[data-bg]').forEach((b) => { const on = b.dataset.bg === cur; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    document.querySelectorAll('[data-tool]').forEach((b) => {
      const on = b.dataset.tool === 'bg:' + S.bgTool || b.dataset.tool === 'obj:' + S.objTool;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    const brush = has && (S.mode === 'bg' ? !!doc.raw && S.bgTool !== 'move' : ['paint', 'erase'].includes(S.objTool));
    $('#sizer').hidden = !brush;
    showSize();
    let marked = false;
    if (has) for (let i = 0; i < doc.obj.length; i += 7) if (doc.obj[i]) { marked = true; break; }
    $('#b-remove').disabled = !marked;
    $('#b-clear').disabled = !marked;
    const MOVE = 'Ein Finger verschiebt · zwei Finger zoomen';
    if (!has) hint('');
    else if (S.mode === 'bg') hint(!doc.raw ? '' : { move: MOVE, keep: 'Über Stellen malen, die bleiben sollen', drop: 'Über Reste malen, die weg sollen' }[S.bgTool]);
    else hint({ tap: marked ? 'Mehr antippen – oder „Wegmachen“' : 'Tippe auf das, was verschwinden soll', paint: 'Über das malen, was weg soll', erase: 'Über die rote Markierung malen, um sie zu löschen', move: MOVE }[S.objTool]);
    layout(); draw();
  }

  // ===================================================================== Umschalter mit gleitendem Daumen
  const seg = $('.seg'), thumb = $('.seg-thumb');
  const segSpring = new Spring(0, (v) => { thumb.style.transform = `translateX(${v * 100}%)`; }, 0.001);
  const segTo = (i, velocity) => segSpring.to(i, { damping: velocity ? 0.8 : 1, response: 0.36, velocity });
  let sd = null, segSuppress = false;
  seg.addEventListener('pointerdown', (e) => {
    const r = seg.getBoundingClientRect(), segW = (r.width - 6) / 2, i = e.clientX - r.left > r.width / 2 ? 1 : 0;
    seg.classList.add('pressing');
    sd = { id: e.pointerId, x0: e.clientX, segW, onThumb: i === Math.round(segSpring.v), drag: false, tr: tracker() };
    sd.tr.add(e.clientX, 0);
  });
  seg.addEventListener('pointermove', (e) => {
    if (!sd || e.pointerId !== sd.id) return;
    if (!sd.drag) {
      if (!sd.onThumb || Math.abs(e.clientX - sd.x0) < 8) return;
      sd.drag = true; segSuppress = true; segSpring.stop(); sd.v0 = segSpring.v; sd.x0 = e.clientX;
      try { seg.setPointerCapture(e.pointerId); } catch (_) { /* egal */ }
    }
    let v = sd.v0 + (e.clientX - sd.x0) / sd.segW;
    v = band(v, 0, 1, 1);
    segSpring.v = v; segSpring.onUpdate(v);
    sd.tr.add(e.clientX, 0);
  });
  const segEnd = (e) => {
    if (!sd || e.pointerId !== sd.id) return;
    seg.classList.remove('pressing');
    const d = sd; sd = null;
    setTimeout(() => { segSuppress = false; }, 0);
    if (!d.drag) return;
    const vx = d.tr.velocity()[0], i = clamp(Math.round(segSpring.v + project(vx) / d.segW), 0, 1);
    segTo(i, vx / d.segW);
    const m = i ? 'obj' : 'bg';
    if (m !== S.mode) { haptic(); setMode(m); }
  };
  window.addEventListener('pointerup', segEnd);
  window.addEventListener('pointercancel', segEnd);
  seg.addEventListener('click', (e) => { if (segSuppress) { e.stopPropagation(); segSuppress = false; } }, true);
  $('#m-bg').onclick = () => { if (S.mode !== 'bg') haptic(); setMode('bg'); };
  $('#m-obj').onclick = () => { if (S.mode !== 'obj') haptic(); setMode('obj'); };

  // ===================================================================== Pinselgröße
  const sizer = $('#sizer');
  const SZ = { toT: (s) => Math.pow(clamp((s - 8) / 112, 0, 1), 1 / 1.6), toS: (t) => Math.round(8 + 112 * Math.pow(clamp(t, 0, 1), 1.6)) };
  function showSize() {
    const t = (SZ.toT(S.size) * 100).toFixed(1) + '%';
    sizer.querySelector('.fill').style.height = t;
    sizer.querySelector('.knob').style.bottom = t;
    sizer.setAttribute('aria-valuenow', String(S.size));
  }
  function previewRing() { const V = visible(); ring = [(V.x0 + V.x1) / 2, (V.y0 + V.y1) / 2, true]; draw(); }
  let zg = null;
  sizer.addEventListener('pointerdown', (e) => {
    sizer.setPointerCapture(e.pointerId);
    zg = { y0: e.clientY, t0: SZ.toT(S.size), h: sizer.querySelector('.track').clientHeight || 150 };
    sizer.classList.add('active'); previewRing();
  });
  sizer.addEventListener('pointermove', (e) => {
    if (!zg) return;
    S.size = SZ.toS(zg.t0 + (zg.y0 - e.clientY) / zg.h);
    showSize(); previewRing();
  });
  const sizerEnd = () => { if (!zg) return; zg = null; sizer.classList.remove('active'); ring = null; draw(); };
  sizer.addEventListener('pointerup', sizerEnd);
  sizer.addEventListener('pointercancel', sizerEnd);
  sizer.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 4, ArrowRight: 4, ArrowDown: -4, ArrowLeft: -4 }[e.key];
    if (!d) return;
    e.preventDefault(); S.size = clamp(S.size + d, 8, 120); showSize();
  });

  // ===================================================================== Gesten auf dem Foto
  const pts = new Map();
  let gesture = null; // {type:'paint'|'pan'|'pinch'|'tap'|'none', ...}
  let lastTap = { t: 0, p: [0, 0] };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const toImg = (p) => [(p[0] - view.ox) / view.zoom, (p[1] - view.oy) / view.zoom];
  function activeTool() { return S.mode === 'bg' ? (doc && doc.raw ? S.bgTool : 'move') : S.objTool; }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (!doc || busy.active) return;
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, pos(e));
    stopView(); // eine laufende Bewegung wird angehalten, wo sie gerade ist
    if (pts.size === 2) {
      if (gesture && gesture.type === 'paint') { doc.undo(); afterUndo(true); }
      const [a, b] = [...pts.values()];
      gesture = { type: 'pinch', d0: Math.hypot(a[0] - b[0], a[1] - b[1]), c0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], z0: view.zoom, ox0: view.ox, oy0: view.oy, lim: zoomLimits() };
      gesture.c = gesture.c0;
      ring = null; draw(); return;
    }
    if (pts.size > 2) return;
    const p = pos(e), tool = e.button === 1 || e.button === 2 ? 'move' : activeTool();
    if (tool === 'move') {
      const b = bounds(view.zoom);
      gesture = { type: 'pan', p0: p, b, tr: tracker(), ox0: unband(view.ox, b.minX, b.maxX, b.dw), oy0: unband(view.oy, b.minY, b.maxY, b.dh) };
      gesture.tr.add(p[0], p[1]);
    } else if (tool === 'tap') gesture = { type: 'tap', p0: p, t0: performance.now() };
    else {
      const layers = S.mode === 'obj' ? ['obj'] : ['keep', 'drop'];
      doc.begin({ keep: 'Zurückgeholt', drop: 'Wegradiert', paint: 'Übermalt', erase: 'Markierung radiert' }[tool], ...layers);
      gesture = { type: 'paint', tool, last: toImg(p) };
      ring = p;
      paintSeg(gesture.last, gesture.last);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && doc && activeTool() !== 'move' && activeTool() !== 'tap') { ring = pos(e); draw(); }
      return;
    }
    pts.set(e.pointerId, pos(e));
    if (!gesture) return;
    if (gesture.type === 'pinch' && pts.size >= 2) {
      const g = gesture, [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      // Zoom über die Grenzen hinaus nur mit Widerstand (im logarithmischen Maßstab)
      const l0 = Math.log(g.lim[0]), l1 = Math.log(g.lim[1]);
      const z = Math.exp(band(Math.log(g.z0 * d / Math.max(1, g.d0)), l0, l1, 1));
      const ix = (g.c0[0] - g.ox0) / g.z0, iy = (g.c0[1] - g.oy0) / g.z0;
      view.zoom = z; view.ox = c[0] - ix * z; view.oy = c[1] - iy * z; view.moved = true;
      g.c = c;
      draw();
    } else if (gesture.type === 'pan') {
      const g = gesture, p = pos(e);
      g.tr.add(p[0], p[1]);
      view.ox = band(g.ox0 + p[0] - g.p0[0], g.b.minX, g.b.maxX, g.b.dw);
      view.oy = band(g.oy0 + p[1] - g.p0[1], g.b.minY, g.b.maxY, g.b.dh);
      view.moved = true;
      draw();
    } else if (gesture.type === 'paint') {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ce of evs.length ? evs : [e]) { const ip = toImg(pos(ce)); paintSeg(gesture.last, ip); gesture.last = ip; }
      ring = pos(e); draw();
    }
  });
  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (!gesture) return;
    if (gesture.type === 'pinch') { if (pts.size < 2) { settle(gesture.c); gesture = { type: 'none' }; } return; }
    if (pts.size) return;
    const g = gesture; gesture = null;
    if (g.type === 'paint') {
      ring = null;
      if (S.mode === 'bg') { doc.ovVer++; scheduleRender(0); }
      updateUI();
    } else if (g.type === 'tap' && e.type === 'pointerup') {
      const p = pos(e);
      if (Math.hypot(p[0] - g.p0[0], p[1] - g.p0[1]) < 12 && performance.now() - g.t0 < 700) { const ip = toImg(p); tapObject(ip[0], ip[1]); }
    } else if (g.type === 'pan') {
      const p = pos(e), now = performance.now();
      if (Math.hypot(p[0] - g.p0[0], p[1] - g.p0[1]) < 8) {
        if (now - lastTap.t < 320 && Math.hypot(p[0] - lastTap.p[0], p[1] - lastTap.p[1]) < 40) { lastTap.t = 0; doubleTap(p); draw(); return; }
        lastTap = { t: now, p };
      } else {
        const [vx, vy] = g.tr.velocity();
        settle(null, vx, vy); draw(); return;
      }
    }
    if (needsSettle()) settle();
    draw();
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pts.size) { ring = null; draw(); } });
  let wheelTimer = 0;
  canvas.addEventListener('wheel', (e) => {
    if (!doc) return;
    e.preventDefault(); stopView();
    const p = pos(e), z = clamp(view.zoom * Math.pow(1.0015, -e.deltaY), 0.05, 20);
    const ix = (p[0] - view.ox) / view.zoom, iy = (p[1] - view.oy) / view.zoom;
    view.zoom = z; view.ox = p[0] - ix * z; view.oy = p[1] - iy * z; view.moved = true; draw();
    clearTimeout(wheelTimer); wheelTimer = setTimeout(() => settle(p), 160);
  }, { passive: false });
  function paintSeg(a, b) {
    const { w, h } = doc, r = brushRadiusImg(), t = gesture.tool;
    let rect = null;
    if (t === 'keep') { rect = IP.stroke(doc.keep, w, h, a, b, r, 0.75, 1, false); IP.stroke(doc.drop, w, h, a, b, r, 0.75, 1, true); }
    else if (t === 'drop') { rect = IP.stroke(doc.drop, w, h, a, b, r, 0.75, 1, false); IP.stroke(doc.keep, w, h, a, b, r, 0.75, 1, true); }
    else if (t === 'paint') rect = IP.stroke(doc.obj, w, h, a, b, r, 0.9, 1, false);
    else if (t === 'erase') rect = IP.stroke(doc.obj, w, h, a, b, r, 0.9, 1, true);
    if (!rect) return;
    if (S.mode === 'obj') updateObjLayer(rect); else updateRegion(rect);
  }
  function afterUndo(silent) {
    L.orig = layerFrom(doc.work, doc.w, doc.h); L.prev = null; fx.swap.set(1); fx.reveal.set(1);
    updateObjLayer(); sam.key = null; scheduleRender(0); updateUI();
    if (!silent) toast('Rückgängig gemacht');
  }

  // ===================================================================== Speichern
  const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Das Bild konnte nicht erzeugt werden.'))), type, q));
  async function makeBlob(which) {
    if (which === 'cutout') {
      await renderNow();
      const c = layerFrom(cache.result, doc.w, doc.h);
      const transparent = S.bg.mode === 'transparent';
      return { blob: await toBlob(c, transparent ? 'image/png' : 'image/jpeg', 0.93), name: doc.name + '_freigestellt' + (transparent ? '.png' : '.jpg') };
    }
    return { blob: await toBlob(layerFrom(doc.work, doc.w, doc.h), 'image/jpeg', 0.93), name: doc.name + '_bearbeitet.jpg' };
  }
  async function deliver({ blob, name }) {
    const dl = await claudeDownloads;
    if (dl) {
      try { await dl.save({ filename: name, data: blob }); toast('Gespeichert'); haptic(); doc.dirty = false; return; }
      catch (err) { if (err && err.code === 'declined') return; }
    }
    const file = new File([blob], name, { type: blob.type });
    if (COARSE && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); doc.dirty = false; return; } catch (err) { if (err && err.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    doc.dirty = false;
    toast('Gespeichert: ' + name);
  }
  async function openSave() {
    if (!doc) return;
    busy.show('Bild wird vorbereitet …', '');
    let opts;
    try {
      const cut = doc.raw ? await makeBlob('cutout') : null;
      const whole = await makeBlob('whole');
      opts = { cut, whole };
    } catch (err) { busy.hide(); showError('Speichern hat nicht geklappt', err); return; }
    busy.hide();
    const card = sheet.body; card.innerHTML = '';
    const h2 = el('h2'); h2.textContent = 'Bild speichern';
    const prevBlob = (S.mode === 'bg' && opts.cut) ? opts.cut.blob : opts.whole.blob;
    const img = el('img', 'savepreview'); img.src = URL.createObjectURL(prevBlob); img.alt = 'Vorschau';
    if (S.mode === 'bg' && opts.cut && S.bg.mode === 'transparent') img.classList.add('checker');
    const p = el('p'); p.textContent = 'Tipp: Du kannst die Vorschau auch gedrückt halten und das Bild direkt in Fotos sichern.';
    const row = el('div', 'cardbtns');
    const cleanup = () => setTimeout(() => URL.revokeObjectURL(img.src), 1000);
    const pickSave = (o) => () => { closeSheet(); cleanup(); deliver(o); };
    if (opts.cut) row.append(btn(ICON_PERSON + (S.bg.mode === 'transparent' ? 'Freigestellt · PNG' : 'Freigestellt · JPG'), pickSave(opts.cut), 'btn primary'));
    row.append(btn(ICON_PHOTO + 'Ganzes Foto · JPG', pickSave(opts.whole), opts.cut ? 'btn' : 'btn primary'));
    row.append(btn('Abbrechen', () => { closeSheet(); cleanup(); }, 'btn quiet'));
    card.append(h2, img, p, row);
    img.onload = refreshSheet;
    openSheet(cleanup);
  }

  // ===================================================================== Obere Leiste & Tastatur
  $('#b-pick').onclick = () => $('#file').click();
  $('#b-new').onclick = async () => {
    if (doc && doc.dirty) {
      const c = await dialog('Neues Foto öffnen?', 'Das aktuelle Bild ist noch nicht gespeichert.', [{ label: 'Anderes Foto wählen', cls: 'primary' }, { label: 'Abbrechen', cls: 'quiet' }], { dismiss: 1 });
      if (c !== 0) return;
    }
    $('#file').click();
  };
  $('#file').onchange = () => { const f = $('#file').files[0]; $('#file').value = ''; openFile(f); };
  $('#b-undo').onclick = () => { if (doc && doc.undo() !== null) afterUndo(false); };
  $('#b-save').onclick = openSave;
  const before = $('#b-before');
  const setBefore = (v) => {
    if (S.before === v) return;
    S.before = v; $('#beforelab').hidden = !v;
    fx.before.to(v ? 1 : 0, { response: 0.2 });
  };
  before.addEventListener('pointerdown', (e) => { e.preventDefault(); setBefore(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) before.addEventListener(ev, () => setBefore(false));
  before.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') setBefore(true); });
  before.addEventListener('keyup', () => setBefore(false));
  document.addEventListener('paste', (e) => {
    const item = [...(e.clipboardData ? e.clipboardData.items : [])].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); openFile(item.getAsFile()); }
  });
  $('#stage').addEventListener('dragover', (e) => e.preventDefault());
  $('#stage').addEventListener('drop', (e) => { e.preventDefault(); const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/')); if (f) openFile(f); });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && doc && doc.undo() !== null) { e.preventDefault(); afterUndo(false); }
  });

  // ===================================================================== Selbsttest
  async function selfTest() {
    const card = sheet.body; card.innerHTML = '';
    const h2 = el('h2'); h2.textContent = 'Selbsttest';
    const ul = el('ul', 'checklist');
    const row = el('div', 'cardbtns');
    row.append(btn('Schließen', () => closeSheet(), 'btn'));
    card.append(h2, ul, row);
    openSheet(() => {});
    const ua = el('li', '', '<span class="st">i</span><span>Browser<small></small></span>');
    ua.querySelector('small').textContent = navigator.userAgent + ' · ' + location.protocol;
    ul.append(ua);
    const step = async (label, fn) => {
      const li = el('li', '', '<span class="st">…</span><span></span>');
      li.lastChild.textContent = label;
      ul.append(li); refreshSheet();
      const t0 = performance.now();
      try {
        const info = await fn();
        li.firstChild.textContent = '✓'; li.firstChild.className = 'st ok';
        const sm = el('small'); sm.textContent = (info ? info + ' · ' : '') + Math.round(performance.now() - t0) + ' ms'; li.lastChild.append(sm);
        return true;
      } catch (err) {
        li.firstChild.textContent = '✗'; li.firstChild.className = 'st bad';
        const sm = el('small'); sm.textContent = (err && err.message) || String(err); li.lastChild.append(sm);
        return false;
      } finally { refreshSheet(); }
    };
    const ok = await step('WebAssembly vorhanden', () => { if (typeof WebAssembly !== 'object') throw new Error('fehlt'); return ''; })
      && await step('Entpacken (DecompressionStream)', () => { if (typeof DecompressionStream !== 'function') throw new Error('fehlt – bitte iPadOS/Browser aktualisieren'); return ''; })
      && await step('Hintergrundprozess (Worker)', () => new Promise((res, rej) => {
        const w = new Worker(URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' })));
        w.onmessage = () => { w.terminate(); res(''); }; w.onerror = (e) => rej(new Error(e.message || 'Start verweigert'));
        setTimeout(() => rej(new Error('keine Antwort')), 5000);
      }))
      && await step('KI-Datei entpacken', async () => { const b = await asset('u2netp'); return Math.round(b.length / 1024) + ' KB'; })
      && await step('KI starten', async () => { await AI.init(); return ''; })
      && await step('KI-Modell laden', async () => { const r = await AI.load('u2netp', () => asset('u2netp')); return r.inputs.join(','); })
      && await step('KI-Berechnung', async () => {
        const info = AI.loaded.get('u2netp');
        const out = await AI.run('u2netp', { [info.inputs[0]]: { type: 'float32', data: new Float32Array(3 * 320 * 320).fill(0.2), dims: [1, 3, 320, 320] } }, [info.outputs[0]]);
        return 'Ergebnis ' + out[info.outputs[0]].dims.join('×');
      });
    const done = el('p');
    done.textContent = ok ? 'Alles in Ordnung – die KI funktioniert auf diesem Gerät.' : 'Ein Schritt ist fehlgeschlagen. Bitte mache ein Bildschirmfoto davon.';
    card.insertBefore(done, row);
    refreshSheet();
    haptic(ok ? 10 : [12, 60, 12]);
  }
  $('#b-selftest').onclick = selfTest;

  buildPanels();
  segSpring.set(0);
  updateUI();
  window.PixelKlarTouch = { get doc() { return doc; }, get cache() { return cache; }, S, view, busy, openFile, setMode, removeObjects, tapObject, renderNow, makeBlob, setBackground, fit, selfTest };
})();
