/* PixelKlar Web – KI-Freisteller & Objektentferner als einzelne Offline-HTML-Datei.
 * Alles (Programm, ONNX Runtime, KI-Modelle) ist in dieser Datei enthalten; es werden keine
 * Netzwerkverbindungen aufgebaut. Bildverarbeitung: siehe imgproc.js (IP). */
'use strict';
(function () {
  // ======================================================================= Hilfen
  const $ = (s) => document.querySelector(s);
  const clamp = IP.clamp;
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pixelklar.' + k); return v ? JSON.parse(v) : d; } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('pixelklar.' + k, JSON.stringify(v)); } catch (_) { /* privat */ } },
  };
  const merge = (def, saved) => { const o = Object.assign({}, def); if (saved) for (const k of Object.keys(def)) if (k in saved && typeof saved[k] === typeof def[k]) o[k] = saved[k]; return o; };
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const fmtMB = (b) => (b / 1048576).toFixed(b > 1e7 ? 0 : 1) + ' MB';
  let msgTimer = 0;
  function status(t, ms = 7000) {
    $('#msg').textContent = t;
    clearTimeout(msgTimer);
    if (ms) msgTimer = setTimeout(() => { $('#msg').textContent = ''; }, ms);
  }
  function download(blob, name) {
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  // ======================================================================= Icons
  const S = (d, extra = '') => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${d}${extra}</svg>`;
  const BRUSH = '<path d="M44 8 24 32"/><path d="M24 30c-10 0-12 10-16 18 10 0 22-4 22-12z" fill="currentColor" stroke="none"/>';
  const ICON = {
    hand: S('<path d="M20 34V18M28 34V10M36 34V12M44 34V20M14 34l6 12c4 10 10 12 16 12 10 0 12-8 12-18V26"/>'),
    keep: S(BRUSH, '<circle cx="50" cy="50" r="12" fill="#4cc378" stroke="none"/><path d="M44 50h12M50 44v12" stroke="#fff"/>'),
    drop: S(BRUSH, '<circle cx="50" cy="50" r="12" fill="#e85656" stroke="none"/><path d="M44 50h12" stroke="#fff"/>'),
    restore: S('<path d="M50 32a18 18 0 1 1-6-13"/><path d="M46 6l8 16-16-2z" fill="currentColor"/>'),
    obj: S(BRUSH, '<circle cx="49" cy="49" r="13" fill="#e85656" stroke="none"/><path d="M43 43l12 12M55 43 43 55" stroke="#fff" stroke-width="3.5"/>'),
    eraser: S('<path d="M10 40 34 14l20 16-22 24H20z"/><path d="M22 28l20 18M32 54h24"/>'),
    sam: S('<rect x="8" y="8" width="48" height="48" rx="6"/>', '<path d="M32 16v10M32 38v10M16 32h10M38 32h10" stroke="#409cff"/><circle cx="32" cy="32" r="3.5" fill="#409cff" stroke="none"/>'),
    lasso: S('<ellipse cx="32" cy="23" rx="24" ry="15"/><path d="M22 36c-4 10 6 12 2 22"/>'),
    wand: S('<path d="M10 54 38 26" stroke-width="5"/>', '<path d="M46 7v6M46 23v6M35 18h6M51 18h6M39 11l3 3M50 22l3 3M53 11l-3 3" stroke="#f5c442" stroke-width="3"/>'),
    open: S('<path d="M6 16h18l4 6h28v30H6z"/>'),
    save: S('<rect x="8" y="8" width="48" height="48" rx="4"/><path d="M18 8v14h26V8M16 56V34h32v22"/>'),
    undo: S('<path d="M14 26h26c18 0 18 26 0 26H24"/><path d="M8 26l12-10v20z" fill="currentColor"/>'),
    redo: S('<path d="M50 26H24C6 26 6 52 24 52h16"/><path d="M56 26 44 16v20z" fill="currentColor"/>'),
    magic: S('<circle cx="26" cy="18" r="10" fill="currentColor" stroke="none"/><path d="M6 58c0-22 40-22 40 0z" fill="currentColor" stroke="none"/>', '<path d="M50 4l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#f5c442" stroke="none"/>'),
    remove: S('<rect x="6" y="10" width="52" height="44" rx="3"/>', '<circle cx="32" cy="32" r="12" fill="#e85656" stroke="none"/><circle cx="51" cy="11" r="7" fill="#f5c442" stroke="none"/>'),
    copy: S('<rect x="20" y="20" width="34" height="38" rx="4"/><path d="M14 44h-4V10a4 4 0 0 1 4-4h26v4"/>'),
    fit: S('<path d="M8 22V8h14M56 22V8H42M8 42v14h14M56 42v14H42"/>'),
    zin: S('<circle cx="26" cy="26" r="18"/><path d="M40 40l16 16M18 26h16M26 18v16"/>'),
    zout: S('<circle cx="26" cy="26" r="18"/><path d="M40 40l16 16M18 26h16"/>'),
    batch: S('<rect x="24" y="8" width="32" height="32"/><rect x="16" y="16" width="32" height="32"/><rect x="8" y="24" width="32" height="32"/>'),
    models: S('<rect x="16" y="16" width="32" height="32" rx="4"/><path d="M24 6v10M32 6v10M40 6v10M24 48v10M32 48v10M40 48v10M6 24h10M6 32h10M6 40h10M48 24h10M48 32h10M48 40h10"/>', '<rect x="25" y="25" width="14" height="14" rx="2" fill="#409cff" stroke="none"/>'),
    gear: S('<circle cx="32" cy="32" r="9"/><path d="M32 6v8M32 50v8M6 32h8M50 32h8M13 13l6 6M45 45l6 6M13 51l6-6M45 19l6-6"/>'),
    help: S('<circle cx="32" cy="32" r="26"/><path d="M24 24a8 8 0 1 1 10 8c-2 1-2 3-2 6"/><circle cx="32" cy="47" r="2" fill="currentColor"/>'),
  };

  // ======================================================================= Einstellungen
  const EXPORT_DEFAULTS = { format: 'png', quality: 92, fill: '#ffffff', suffix: '_freigestellt', save_mask: false, resize_mode: 'none', resize_value: 1024 };
  const SEL_DEFAULTS = { target: 'remove', engine: 'msam', grow: 0, tolerance: 32, contiguous: true, lasso_feather: 1 };
  const PREF_DEFAULTS = { theme: 'dark', canvas_bg: 'checker', max_side: 4096, history: 40, auto_run: false };
  const P = {
    mask: merge(IP.MASK_DEFAULTS, store.get('mask')),
    bg: merge(IP.BG_DEFAULTS, store.get('bg')),
    crop: merge(IP.CROP_DEFAULTS, store.get('crop')),
    inpaint: merge(Object.assign({ recompute: true }, IP.INPAINT_DEFAULTS), store.get('inpaint')),
    exp: merge(EXPORT_DEFAULTS, store.get('exp')),
    sel: merge(SEL_DEFAULTS, store.get('sel')),
    seg: merge({ model: 'isnet', tta: false }, store.get('seg')),
    brush: merge({ size: 30, hardness: 0.8, strength: 1 }, store.get('brush')),
    prefs: merge(PREF_DEFAULTS, store.get('prefs')),
  };
  function saveParams() { for (const k of Object.keys(P)) store.set(k, P[k]); }
  window.addEventListener('beforeunload', saveParams);
  document.documentElement.dataset.theme = P.prefs.theme;

  // ======================================================================= Eingebettete Daten
  function b64ToBytes(b64) {
    b64 = b64.replace(/\s+/g, '');
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
    const n = b64.length, out = new Uint8Array(Math.floor((n * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0));
    const CH = 1 << 22; // 4 Mi Zeichen (Vielfaches von 4)
    let o = 0;
    for (let i = 0; i < n; i += CH) {
      const bin = atob(b64.slice(i, i + CH));
      for (let k = 0; k < bin.length; k++) out[o++] = bin.charCodeAt(k);
    }
    return out;
  }
  const hasAsset = (id) => !!document.getElementById('asset-' + id);
  async function asset(id) {
    const el = document.getElementById('asset-' + id);
    if (!el) throw new Error('Eingebettete Daten fehlen: ' + id);
    const gz = b64ToBytes(el.textContent);
    const stream = new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const assetText = async (id) => new TextDecoder().decode(await asset(id));

  // ======================================================================= KI-Worker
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
    /** Modell laden (bytesFn liefert die Daten nur beim ersten Mal). */
    async load(key, bytesFn) {
      if (this.loaded.has(key)) return this.loaded.get(key);
      await this.init();
      const bytes = await bytesFn();
      const buf = bytes.buffer.byteLength === bytes.byteLength ? bytes.buffer : bytes.slice().buffer;
      const r = await this.call({ type: 'load', key, bytes: buf }, [buf]);
      this.loaded.set(key, r);
      return r;
    },
    async unload(key) { if (this.loaded.has(key)) { this.loaded.delete(key); await this.call({ type: 'unload', key }); } },
    async run(key, feeds, outputs) {
      const transfer = [];
      for (const f of Object.values(feeds)) if (f.data.buffer && !transfer.includes(f.data.buffer)) transfer.push(f.data.buffer);
      return (await this.call({ type: 'run', key, feeds, outputs }, transfer)).out;
    },
  };

  // ======================================================================= Modelle
  const IMNET_M = [0.485, 0.456, 0.406], IMNET_S = [0.229, 0.224, 0.225];
  const MODELS = [
    { id: 'isnet', name: 'ISNet Allgemein (empfohlen)', kind: 'segment', asset: 'isnet', size: 1024, mean: [0.5, 0.5, 0.5], std: [1, 1, 1], sigmoid: false,
      desc: 'Gute Allround-Qualität mit 1024 px Analyse. 8-Bit-optimiert.' },
    { id: 'u2netp', name: 'U²-Net Mini (sehr schnell)', kind: 'segment', asset: 'u2netp', size: 320, mean: IMNET_M, std: IMNET_S, sigmoid: false,
      desc: 'Sehr schnell, gröbere Kanten – gut für Vorschauen und einfache Motive.' },
    { id: 'msam', name: 'MobileSAM – KI-Auswahl', kind: 'sam', assets: ['msam_enc', 'msam_dec'], desc: 'Objekte per Klick oder Rechteck auswählen.' },
    { id: 'migan', name: 'MI-GAN – Objektentfernung', kind: 'inpaint', asset: 'migan', io: 'migan', desc: 'Füllt markierte Bereiche passend zur Umgebung.' },
  ].filter((m) => (m.asset ? hasAsset(m.asset) : m.assets.every(hasAsset)));
  const userModels = []; // {id, name, kind, file, size, mean, std, sigmoid, io}
  const allModels = () => MODELS.concat(userModels);
  const getModel = (id) => allModels().find((m) => m.id === id);
  const segModels = () => allModels().filter((m) => m.kind === 'segment');
  if (!getModel(P.seg.model)) P.seg.model = segModels()[0] ? segModels()[0].id : '';

  function detectModel(name) {
    const n = name.toLowerCase();
    if (n.includes('encoder')) return { kind: 'sam_enc' };
    if (n.includes('decoder')) return { kind: 'sam_dec' };
    if (n.includes('lama')) return { kind: 'inpaint', io: 'lama' };
    if (n.includes('migan')) return { kind: 'inpaint', io: 'migan' };
    if (n.includes('birefnet')) return { kind: 'segment', size: 1024, mean: IMNET_M, std: IMNET_S, sigmoid: true };
    if (n.includes('bria')) return { kind: 'segment', size: 1024, mean: IMNET_M, std: IMNET_S, sigmoid: false };
    if (n.includes('anime')) return { kind: 'segment', size: 1024, mean: IMNET_M, std: [1, 1, 1], sigmoid: false };
    if (n.includes('isnet')) return { kind: 'segment', size: 1024, mean: [0.5, 0.5, 0.5], std: [1, 1, 1], sigmoid: false };
    return { kind: 'segment', size: 320, mean: IMNET_M, std: IMNET_S, sigmoid: false };
  }
  const modelBytes = (m, part = 0) => (m.file ? async () => new Uint8Array(await (m.files ? m.files[part] : m.file).arrayBuffer())
    : () => asset(m.assets ? m.assets[part] : m.asset));
  async function ensureModel(m, part = 0) {
    const key = m.id + ':' + part;
    const label = m.kind === 'sam' ? 'KI-Auswahl' : m.name;
    const show = !AI.loaded.has(key);
    if (show) busy.push('Lade ' + label + ' …');
    try { return await AI.load(key, modelBytes(m, part)); } finally { if (show) busy.pop(); }
  }

  // ======================================================================= Beschäftigt-Anzeige
  const busy = {
    stack: [],
    push(t) { this.stack.push(t); this.show(); },
    set(t) { if (this.stack.length) this.stack[this.stack.length - 1] = t; this.show(); },
    pop() { this.stack.pop(); this.show(); },
    show() {
      const t = this.stack[this.stack.length - 1];
      $('#busy').classList.toggle('show', !!t);
      $('#busytext').textContent = t || '';
      updateButtons();
    },
    get active() { return this.stack.length > 0; },
  };

  // ======================================================================= Dokument & Verlauf
  class Doc {
    constructor(rgba, w, h, name, inputAlpha) {
      this.w = w; this.h = h; this.name = name || 'bild';
      this.original = rgba; this.work = rgba;
      this.raw = inputAlpha || null;
      this.inputAlpha = inputAlpha || null;
      const N = w * h;
      this.keep = new Uint8Array(N); this.drop = new Uint8Array(N); this.obj = new Uint8Array(N);
      this.undoStack = []; this.redoStack = [];
      this.workVer = 1; this.rawVer = 1; this.ovVer = 1; this.dirty = false;
    }
    snap(label) { return { label, work: this.work, raw: this.raw, keep: this.keep, drop: this.drop, obj: this.obj }; }
    begin(label, ...layers) {
      this.undoStack.push(this.snap(label));
      if (this.undoStack.length > P.prefs.history) this.undoStack.shift();
      this.redoStack = [];
      for (const l of layers) if (this[l]) this[l] = this[l].slice();
      if (layers.includes('keep') || layers.includes('drop')) this.ovVer++;
      this.dirty = true;
    }
    setRaw(raw, label) { this.begin(label); this.raw = raw; this.rawVer++; }
    setWork(work, label) { this.begin(label); this.work = work; this.workVer++; }
    restore(s) {
      if (s.work !== this.work) this.workVer++;
      if (s.raw !== this.raw) this.rawVer++;
      if (s.keep !== this.keep || s.drop !== this.drop) this.ovVer++;
      Object.assign(this, { work: s.work, raw: s.raw, keep: s.keep, drop: s.drop, obj: s.obj });
      this.dirty = true;
    }
    undo() { const s = this.undoStack.pop(); if (!s) return null; this.redoStack.push(this.snap(s.label)); this.restore(s); return s.label; }
    redo() { const s = this.redoStack.pop(); if (!s) return null; this.undoStack.push(this.snap(s.label)); this.restore(s); return s.label; }
  }
  let doc = null;

  // ======================================================================= Ebenen & Anzeige
  const canvas = $('#view');
  const ctx = canvas.getContext('2d');
  const view = { zoom: 1, ox: 0, oy: 0, mode: 'result', split: 0.5, fitted: false, needDraw: true };
  const L = {}; // Zeichenebenen: orig, result, mask, overlay, obj, sel
  let cache = null; // {refined, fg, under, result, alphaU8, img}
  let maskDirty = true;
  let selection = null; // Uint8Array oder null
  const sam = { points: [], box: null, dragBox: null };
  let lasso = null, mouse = null, cropRectCache = null;

  function mkCanvas(w, hgt) { const c = document.createElement('canvas'); c.width = w; c.height = hgt; return c; }
  function layerFrom(rgba, w, hgt) {
    const c = mkCanvas(w, hgt);
    c.getContext('2d').putImageData(new ImageData(rgba instanceof Uint8ClampedArray ? rgba : new Uint8ClampedArray(rgba.buffer), w, hgt), 0, 0);
    return c;
  }
  function setupLayers() {
    const { w, h: hh } = doc;
    L.orig = layerFrom(doc.work, w, hh);
    L.result = null; L.mask = null; L.overlay = null;
    L.objBuf = new Uint8ClampedArray(w * hh * 4);
    for (let j = 0; j < L.objBuf.length; j += 4) { L.objBuf[j] = 235; L.objBuf[j + 1] = 50; L.objBuf[j + 2] = 60; }
    L.objImg = new ImageData(L.objBuf, w, hh);
    L.obj = mkCanvas(w, hh);
    L.sel = null;
    updateObjLayer();
  }
  function updateOrigLayer() { L.orig.getContext('2d').putImageData(new ImageData(doc.work, doc.w, doc.h), 0, 0); }
  function updateObjLayer(rect) {
    const { w } = doc, o = doc.obj, b = L.objBuf;
    const [x0, y0, x1, y1] = rect || [0, 0, doc.w, doc.h];
    for (let y = y0; y < y1; y++) for (let x = x0, i = y * w + x0; x < x1; x++, i++) b[i * 4 + 3] = (o[i] >> 1) + (o[i] ? 30 : 0);
    L.obj.getContext('2d').putImageData(L.objImg, 0, 0, x0, y0, x1 - x0, y1 - y0);
    requestDraw();
  }
  function buildMaskLayers(rect) {
    if (!cache) return;
    const { w, h: hh } = doc, a = cache.alphaU8;
    if (!L.maskBuf || L.maskBuf.length !== w * hh * 4) {
      L.maskBuf = new Uint8ClampedArray(w * hh * 4); L.ovBuf = new Uint8ClampedArray(w * hh * 4);
      L.maskImg = new ImageData(L.maskBuf, w, hh); L.ovImg = new ImageData(L.ovBuf, w, hh);
      L.mask = mkCanvas(w, hh); L.overlay = mkCanvas(w, hh);
      rect = null;
    }
    const [x0, y0, x1, y1] = rect || [0, 0, w, hh];
    for (let y = y0; y < y1; y++) for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
      const v = a[i], j = i * 4;
      L.maskBuf[j] = L.maskBuf[j + 1] = L.maskBuf[j + 2] = v; L.maskBuf[j + 3] = 255;
      L.ovBuf[j] = 255; L.ovBuf[j + 1] = 40; L.ovBuf[j + 2] = 40; L.ovBuf[j + 3] = ((255 - v) * 150) / 255;
    }
    L.mask.getContext('2d').putImageData(L.maskImg, 0, 0, x0, y0, x1 - x0, y1 - y0);
    L.overlay.getContext('2d').putImageData(L.ovImg, 0, 0, x0, y0, x1 - x0, y1 - y0);
    maskDirty = false;
  }
  function setSelection(m, text) {
    if (m) { let any = false; for (let i = 0; i < m.length; i++) if (m[i]) { any = true; break; } if (!any) m = null; }
    selection = m;
    if (!m) { L.sel = null; }
    else {
      const { w, h: hh } = doc, buf = new Uint8ClampedArray(w * hh * 4);
      for (let i = 0, j = 0; i < m.length; i++, j += 4) {
        const v = m[i];
        if (!v) continue;
        const edge = v > 127 && ((i % w > 0 && m[i - 1] <= 127) || (i % w < w - 1 && m[i + 1] <= 127) || (i >= w && m[i - w] <= 127) || (i + w < m.length && m[i + w] <= 127));
        if (edge) { buf[j] = buf[j + 1] = buf[j + 2] = 255; buf[j + 3] = 255; }
        else { buf[j] = 40; buf[j + 1] = 200; buf[j + 2] = 255; buf[j + 3] = (v * 120) / 255; }
      }
      L.sel = layerFrom(buf, w, hh);
    }
    updateSelectionInfo(text);
    requestDraw();
  }

  function requestDraw() { if (!view.needDraw) { view.needDraw = true; requestAnimationFrame(draw); } }
  function resizeCanvas() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
    if (doc && !view.fitted) fit();
    view.needDraw = false; requestDraw();
  }
  new ResizeObserver(resizeCanvas).observe($('#stage'));
  const cw = () => canvas.width / (window.devicePixelRatio || 1);
  const ch = () => canvas.height / (window.devicePixelRatio || 1);
  function fit() {
    if (!doc) return;
    view.zoom = Math.min((cw() - 40) / doc.w, (ch() - 40) / doc.h, 4);
    if (!(view.zoom > 0)) view.zoom = 0.1;
    view.ox = (cw() - doc.w * view.zoom) / 2; view.oy = (ch() - doc.h * view.zoom) / 2;
    view.fitted = true; zoomChanged(); requestDraw();
  }
  function setZoom(z, ax, ay) {
    z = clamp(z, 0.02, 32);
    if (ax == null) { ax = cw() / 2; ay = ch() / 2; }
    const ix = (ax - view.ox) / view.zoom, iy = (ay - view.oy) / view.zoom;
    view.zoom = z; view.ox = ax - ix * z; view.oy = ay - iy * z;
    zoomChanged(); requestDraw();
  }
  function zoomChanged() { $('#zoomlab').textContent = Math.round(view.zoom * 100) + ' %'; }
  const toImg = (sx, sy) => [(sx - view.ox) / view.zoom, (sy - view.oy) / view.zoom];

  let checker = null, checkerDark = null;
  function pattern(dark) {
    const c = mkCanvas(16, 16), g = c.getContext('2d');
    g.fillStyle = dark ? '#3a3a3a' : '#ffffff'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = dark ? '#4e4e4e' : '#cccccc'; g.fillRect(0, 0, 8, 8); g.fillRect(8, 8, 8, 8);
    return ctx.createPattern(c, 'repeat');
  }
  function bgFill() {
    const s = P.prefs.canvas_bg;
    if (s === 'checker') return checker || (checker = pattern(false));
    if (s === 'checker_dark') return checkerDark || (checkerDark = pattern(true));
    return { white: '#fff', black: '#000', gray: '#808080', green: '#00c846' }[s] || '#fff';
  }

  function draw() {
    view.needDraw = false;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = cw(), H = ch();
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--stage').trim() || '#18191b';
    ctx.fillRect(0, 0, W, H);
    if (!doc) { drawPlaceholder(W, H); return; }
    const { w, h: hh } = doc, z = view.zoom;
    const ix = view.ox, iy = view.oy, iw = w * z, ih = hh * z;
    ctx.imageSmoothingEnabled = z < 2;
    ctx.imageSmoothingQuality = 'high';
    const dimg = (c) => c && ctx.drawImage(c, ix, iy, iw, ih);
    const mode = view.mode;
    if ((mode === 'result' || mode === 'compare') && L.result) {
      if (mode === 'compare') {
        const sx = ix + iw * view.split;
        ctx.save(); ctx.beginPath(); ctx.rect(ix, iy, sx - ix, ih); ctx.clip(); dimg(L.orig); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.rect(sx, iy, ix + iw - sx, ih); ctx.clip();
        ctx.fillStyle = bgFill(); ctx.fillRect(sx, iy, ix + iw - sx, ih); dimg(L.result); ctx.restore();
      } else { ctx.fillStyle = bgFill(); ctx.fillRect(ix, iy, iw, ih); dimg(L.result); }
    } else if (mode === 'mask' && cache) { if (maskDirty) buildMaskLayers(); dimg(L.mask); }
    else if (mode === 'overlay' && cache) { if (maskDirty) buildMaskLayers(); dimg(L.orig); dimg(L.overlay); }
    else dimg(L.orig);
    if (mode !== 'mask' && P.prefs.show_obj !== false) dimg(L.obj);
    dimg(L.sel);
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1; ctx.strokeRect(ix - 0.5, iy - 0.5, iw + 1, ih + 1);
    if (mode === 'compare') drawSplit(ix, iy, iw, ih);
    if (P.crop.enabled && cropRectCache && (mode === 'result' || mode === 'compare')) drawCrop(W, H);
    drawOverlays();
  }
  function drawPlaceholder(W, H) {
    ctx.strokeStyle = '#8c919b'; ctx.setLineDash([8, 6]); ctx.lineWidth = 2;
    const r = 16, x = 40, y = 40, w = W - 80, hh = H - 80;
    if (w < 50 || hh < 50) return;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, hh, r) : ctx.rect(x, y, w, hh); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#aab0ba'; ctx.textAlign = 'center';
    ctx.font = '600 22px system-ui, sans-serif'; ctx.fillText('Bild hierher ziehen', W / 2, H / 2 - 12);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('oder Strg+O zum Öffnen  ·  Strg+V zum Einfügen  ·  komplett offline, nichts verlässt deinen Rechner', W / 2, H / 2 + 20);
  }
  function drawSplit(ix, iy, iw, ih) {
    const x = ix + iw * view.split, cy = clamp(iy + ih / 2, 30, ch() - 30);
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, iy); ctx.lineTo(x, iy + ih); ctx.stroke();
    ctx.fillStyle = '#409cff'; ctx.beginPath(); ctx.arc(x, cy, 14, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 6, cy); ctx.lineTo(x - 2, cy - 4); ctx.moveTo(x - 6, cy); ctx.lineTo(x - 2, cy + 4);
    ctx.moveTo(x + 6, cy); ctx.lineTo(x + 2, cy - 4); ctx.moveTo(x + 6, cy); ctx.lineTo(x + 2, cy + 4); ctx.stroke();
    ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    const lab = (t, tx) => {
      const tw = ctx.measureText(t).width, bx = ctx.textAlign === 'right' ? tx - tw - 6 : tx - 6;
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(bx, iy + 6, tw + 12, 20);
      ctx.fillStyle = '#fff'; ctx.fillText(t, tx, iy + 20);
    };
    lab('Original', ix + 10); ctx.textAlign = 'right'; lab('Ergebnis', ix + iw - 10);
  }
  function drawCrop(W, H) {
    const [x0, y0, x1, y1] = cropRectCache, z = view.zoom;
    const rx = view.ox + x0 * z, ry = view.oy + y0 * z, rw = (x1 - x0) * z, rh = (y1 - y0) * z;
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(rx, ry, rw, rh); ctx.fill('evenodd');
    ctx.setLineDash([6, 4]); ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 1.5; ctx.strokeRect(rx, ry, rw, rh); ctx.restore();
  }
  function drawOverlays() {
    const z = view.zoom, tx = (x) => view.ox + x * z, ty = (y) => view.oy + y * z;
    if (lasso && lasso.length > 1) {
      ctx.beginPath(); ctx.moveTo(tx(lasso[0][0]), ty(lasso[0][1]));
      for (const p of lasso) ctx.lineTo(tx(p[0]), ty(p[1]));
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.setLineDash([]); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
    }
    const box = sam.dragBox || sam.box;
    if (box) {
      const [x0, y0, x1, y1] = box;
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeRect(tx(x0), ty(y0), (x1 - x0) * z, (y1 - y0) * z);
      ctx.strokeStyle = '#40c8ff'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      ctx.strokeRect(tx(x0), ty(y0), (x1 - x0) * z, (y1 - y0) * z); ctx.setLineDash([]);
    }
    for (const [x, y, lab] of sam.points) {
      const cx = tx(x), cy = ty(y);
      ctx.fillStyle = lab ? '#3cc86e' : '#e64646'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 3.5, cy); ctx.lineTo(cx + 3.5, cy);
      if (lab) { ctx.moveTo(cx, cy - 3.5); ctx.lineTo(cx, cy + 3.5); }
      ctx.stroke();
    }
    if (mouse && BRUSH_TOOLS.includes(tool) && !pan.active && !spaceDown) {
      const r = P.brush.size * z;
      const col = { keep: '#50dc78', drop: '#f05050', obj: '#ff5a5a', restore: '#fff', obj_erase: '#fff' }[tool];
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(mouse[0], mouse[1], r, 0, 7); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = col; ctx.stroke();
    }
  }

  // ======================================================================= Vorschau-Berechnung (Worker)
  const R = { worker: null, busy: false, again: false, sentImage: -1, sentRaw: -1, sentOv: -1, gen: 0, waiters: [], bgImgKey: '', bgImgSent: null, bgImgVer: 0, bgImg: null };
  let bgImageEl = null; // HTMLImageElement für Modus „Eigenes Bild“
  function renderWorker() {
    if (!R.worker) {
      const src = document.getElementById('src-imgproc').textContent + '\n' + document.getElementById('src-render').textContent;
      R.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      R.worker.onmessage = onRendered;
      R.worker.onerror = (e) => { R.busy = false; status('Vorschau-Fehler: ' + e.message); };
    }
    return R.worker;
  }
  let renderTimer = 0;
  function scheduleRender(delay = 25) {
    if (!doc) return;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => { renderTimer = 0; startRender(); }, delay);
  }
  function fittedBgImage(w, hh) {
    if (P.bg.mode !== 'image' || !bgImageEl) return null;
    const key = bgImageEl.src.length + ':' + bgImageEl.naturalWidth + ':' + P.bg.image_fit + ':' + w + 'x' + hh;
    if (R.bgImgKey === key) return R.bgImg;
    const c = mkCanvas(w, hh), g = c.getContext('2d'), iw = bgImageEl.naturalWidth, ihh = bgImageEl.naturalHeight;
    g.imageSmoothingQuality = 'high';
    const fitMode = P.bg.image_fit;
    if (fitMode === 'stretch') g.drawImage(bgImageEl, 0, 0, w, hh);
    else if (fitMode === 'tile') { g.fillStyle = g.createPattern(bgImageEl, 'repeat'); g.fillRect(0, 0, w, hh); }
    else if (fitMode === 'center') { g.fillStyle = '#000'; g.fillRect(0, 0, w, hh); g.drawImage(bgImageEl, (w - iw) / 2, (hh - ihh) / 2); }
    else {
      const s = fitMode === 'cover' ? Math.max(w / iw, hh / ihh) : Math.min(w / iw, hh / ihh);
      if (fitMode === 'contain') { g.filter = 'blur(30px)'; g.drawImage(bgImageEl, -40, -40, w + 80, hh + 80); g.filter = 'none'; }
      g.drawImage(bgImageEl, (w - iw * s) / 2, (hh - ihh * s) / 2, iw * s, ihh * s);
    }
    R.bgImg = g.getImageData(0, 0, w, hh).data;
    R.bgImgKey = key;
    return R.bgImg;
  }
  function startRender() {
    if (!doc) return;
    if (R.busy) { R.again = true; return; }
    R.busy = true; R.again = false;
    const gen = ++R.gen, d = doc;
    const msg = { gen, w: d.w, h: d.h, mask: P.mask, bg: P.bg, wantCaches: cache && R.doc === d ? cache.cacheKey : '' };
    const transfer = [];
    if (R.sentOv !== d.ovVer || R.doc !== d) {
      msg.keep = d.keep.slice(); msg.drop = d.drop.slice(); msg.ovVer = d.ovVer;
      transfer.push(msg.keep.buffer, msg.drop.buffer); R.sentOv = d.ovVer;
    }
    if (R.sentImage !== d.workVer || R.doc !== d) { msg.image = d.work.slice(); msg.imageVer = d.workVer; transfer.push(msg.image.buffer); R.sentImage = d.workVer; }
    if (R.sentRaw !== d.rawVer || R.doc !== d) { msg.raw = d.raw ? d.raw.slice() : null; msg.rawVer = d.rawVer; if (msg.raw) transfer.push(msg.raw.buffer); R.sentRaw = d.rawVer; }
    R.doc = d;
    const bgi = fittedBgImage(d.w, d.h);
    if (bgi !== R.bgImgSent || R.doc !== d) { msg.bgImage = bgi; msg.bgImageVer = ++R.bgImgVer; R.bgImgSent = bgi; }
    if (!cache) { $('#busy').classList.add('show'); $('#busytext').textContent = 'Vorschau wird berechnet …'; }
    $('#engine').textContent = '⏳ Vorschau wird berechnet …';
    renderWorker().postMessage(msg, transfer);
  }
  function onRendered(e) {
    const r = e.data;
    R.busy = false;
    $('#engine').textContent = 'Offline · WebAssembly';
    if (!busy.active) busy.show();
    if (r.error) { status('Vorschau fehlgeschlagen: ' + r.error); console.error(r.error); }
    else if (doc && R.doc === doc) {
      R.lastTimings = r.timings;
      if (!r.refined && cache) Object.assign(r, { refined: cache.refined, fg: cache.fg, under: cache.under });
      cache = r;
      cache.img = new ImageData(r.result, doc.w, doc.h);
      if (!L.result || L.result.width !== doc.w || L.result.height !== doc.h) L.result = mkCanvas(doc.w, doc.h);
      L.result.getContext('2d').putImageData(cache.img, 0, 0);
      maskDirty = true;
      if (view.mode === 'mask' || view.mode === 'overlay') buildMaskLayers();
      updateCrop();
      requestDraw();
    }
    if (R.again) startRender();
    else { const ws = R.waiters; R.waiters = []; ws.forEach((f) => f()); }
  }
  /** Wartet, bis die Vorschau dem aktuellen Stand entspricht. */
  function renderNow() {
    return new Promise((res) => {
      if (!R.busy && !renderTimer && cache && R.sentImage === doc.workVer && R.sentRaw === doc.rawVer && R.sentOv === doc.ovVer && !R.dirtyBrush) return res();
      R.waiters.push(res);
      clearTimeout(renderTimer); renderTimer = 0;
      R.dirtyBrush = false;
      startRender();
    });
  }
  function updateRegion(rect) {
    if (!cache || !doc || cache.refined.length !== doc.w * doc.h) return;
    const a = IP.applyOverrides(cache.refined, doc.keep, doc.drop, doc.w, rect);
    IP.composite(cache.fg, a, cache.under, cache.result, doc.w, rect);
    const [x0, y0, x1, y1] = rect, rw = x1 - x0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) cache.alphaU8[y * doc.w + x] = a[(y - y0) * rw + (x - x0)] * 255 + 0.5;
    L.result.getContext('2d').putImageData(cache.img, 0, 0, x0, y0, rw, y1 - y0);
    if (L.mask) buildMaskLayers(rect);
    requestDraw();
  }
  function updateCrop() {
    cropRectCache = P.crop.enabled && cache && doc ? IP.cropRect(cache.alphaU8, doc.w, doc.h, P.crop) : null;
    requestDraw();
  }

  // ======================================================================= Bilder öffnen
  async function fileToRGBA(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(async () => {
      const url = URL.createObjectURL(file);
      try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    });
    return drawableToRGBA(bmp);
  }
  function drawableToRGBA(src) {
    let w = src.width || src.naturalWidth, hh = src.height || src.naturalHeight;
    const max = P.prefs.max_side;
    let scaled = false;
    if (Math.max(w, hh) > max) { const s = max / Math.max(w, hh); w = Math.round(w * s); hh = Math.round(hh * s); scaled = true; }
    const c = mkCanvas(w, hh), g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, hh);
    const data = g.getImageData(0, 0, w, hh).data;
    let alpha = null;
    for (let j = 3; j < data.length; j += 4) if (data[j] < 255) { alpha = true; break; }
    let raw = null;
    if (alpha) {
      raw = new Float32Array(w * hh);
      for (let i = 0, j = 3; i < raw.length; i++, j += 4) { raw[i] = data[j] / 255; data[j] = 255; }
    }
    return { rgba: data, w, h: hh, raw, scaled };
  }
  async function openFile(file) {
    if (!file) return;
    if (doc && doc.dirty && !confirm('Das aktuelle Bild wurde verändert. Änderungen verwerfen?')) return;
    busy.push('Bild wird geladen …');
    try {
      const r = await fileToRGBA(file);
      setDoc(new Doc(r.rgba, r.w, r.h, file.name.replace(/\.[^.]+$/, ''), r.raw));
      status(`„${file.name}“ geöffnet (${r.w} × ${r.h} px)` + (r.scaled ? ` – auf max. ${P.prefs.max_side} px verkleinert (änderbar in den Einstellungen)` : ''));
    } catch (err) {
      alert('Das Bild konnte nicht geöffnet werden:\n' + err.message);
    } finally { busy.pop(); }
  }
  function setDoc(d) {
    doc = d; cache = null; R.sentImage = -1; R.sentRaw = -1; R.sentOv = -1; R.bgImgKey = ''; R.bgImgSent = null;
    selection = null; sam.points = []; sam.box = null; samState.key = null;
    setupLayers(); view.fitted = false; fit();
    $('#info').textContent = `${d.w} × ${d.h} px`;
    updateSelectionInfo(); scheduleRender(0); updateButtons();
    if (P.prefs.auto_run) setTimeout(runSegmentation, 50);
  }

  // ======================================================================= KI: Freistellen
  function imageCanvas(rgba, w, hh) { return layerFrom(rgba, w, hh); }
  function resizedPixels(srcCanvas, dw, dh, flip) {
    const c = mkCanvas(dw, dh), g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (flip) { g.translate(dw, 0); g.scale(-1, 1); }
    g.drawImage(srcCanvas, 0, 0, dw, dh);
    return g.getImageData(0, 0, dw, dh).data;
  }
  function inputSize(info, m) {
    const shp = info.shapes && Object.values(info.shapes)[0];
    if (shp && shp.length === 4 && typeof shp[2] === 'number' && shp[2] > 0 && typeof shp[3] === 'number') return [shp[3], shp[2]];
    return [m.size, m.size];
  }
  async function segmentRGBA(rgba, w, hh, m, tta, progress) {
    const key = m.id + ':0';
    const info = await ensureModel(m);
    const [iw, ih] = inputSize(info, m);
    const src = imageCanvas(rgba, w, hh);
    const runOnce = async (flip) => {
      const px = resizedPixels(src, iw, ih, flip), N = iw * ih;
      let mx = 1e-6;
      for (let j = 0; j < px.length; j += 4) mx = Math.max(mx, px[j], px[j + 1], px[j + 2]);
      const t = new Float32Array(3 * N);
      for (let i = 0, j = 0; i < N; i++, j += 4) {
        for (let c = 0; c < 3; c++) t[c * N + i] = (px[j + c] / mx - m.mean[c]) / m.std[c];
      }
      const out = await AI.run(key, { [info.inputs[0]]: { type: 'float32', data: t, dims: [1, 3, ih, iw] } }, [info.outputs[0]]);
      const o = out[info.outputs[0]], dims = o.dims, oh = dims[dims.length - 2], ow = dims[dims.length - 1];
      const pred = Float32Array.from(o.data.subarray(0, oh * ow));
      if (m.sigmoid) for (let i = 0; i < pred.length; i++) pred[i] = 1 / (1 + Math.exp(-pred[i]));
      else {
        let lo = Infinity, hi = -Infinity;
        for (const v of pred) { if (v < lo) lo = v; if (v > hi) hi = v; }
        const d = hi - lo > 1e-6 ? hi - lo : 1;
        for (let i = 0; i < pred.length; i++) pred[i] = hi - lo > 1e-6 ? (pred[i] - lo) / d : 0;
      }
      if (flip) for (let y = 0; y < oh; y++) pred.subarray(y * ow, (y + 1) * ow).reverse();
      return [pred, ow, oh];
    };
    progress && progress('KI analysiert das Bild …');
    let [pred, ow, oh] = await runOnce(false);
    if (tta) {
      progress && progress('KI analysiert das gespiegelte Bild …');
      const [p2] = await runOnce(true);
      for (let i = 0; i < pred.length; i++) pred[i] = (pred[i] + p2[i]) / 2;
    }
    const a = IP.resize(pred, ow, oh, w, hh);
    for (let i = 0; i < a.length; i++) a[i] = clamp(a[i], 0, 1);
    return a;
  }
  async function runSegmentation() {
    if (!doc || busy.active) return;
    const m = getModel(P.seg.model);
    if (!m) { alert('Bitte zuerst ein Freistell-Modell wählen oder laden.'); return; }
    const d = doc;
    busy.push('KI stellt frei …');
    const t0 = performance.now();
    try {
      const raw = await segmentRGBA(d.work, d.w, d.h, m, P.seg.tta, (t) => busy.set(t));
      if (doc !== d) return;
      d.setRaw(raw, 'KI-Freistellung (' + m.name + ')');
      if (view.mode === 'original') setView('result');
      scheduleRender(0);
      status(`Freistellung fertig (${((performance.now() - t0) / 1000).toFixed(1)} s). Kanten im Reiter „Freistellen“ feinjustieren oder mit dem Pinsel korrigieren.`, 12000);
    } catch (err) {
      console.error(err);
      alert('Die KI-Freistellung ist fehlgeschlagen:\n' + err.message);
    } finally { busy.pop(); updateButtons(); }
  }

  // ======================================================================= KI: Auswahl (SAM)
  const samState = { key: null, emb: null, scale: 1, nh: 0, nw: 0, running: false, again: false, preparing: null };
  function samModel() {
    if (P.sel.engine === 'user-sam') {
      const enc = userModels.find((m) => m.kind === 'sam_enc'), dec = userModels.find((m) => m.kind === 'sam_dec');
      if (enc && dec) return { id: 'usersam', kind: 'sam', name: 'Eigenes SAM', file: true, files: [enc.file, dec.file] };
    }
    return getModel('msam');
  }
  async function prepareSam() {
    if (!doc || P.sel.engine === 'grabcut') return false;
    const m = samModel();
    if (!m) { status('Kein Modell für die KI-Auswahl vorhanden.'); return false; }
    const key = doc.workVer + ':' + m.id + ':' + doc.w;
    if (samState.key === key && samState.emb) return true;
    if (samState.preparing && samState.preparing.key === key) return samState.preparing.p;
    const d = doc;
    const p = (async () => {
      busy.push('KI analysiert das Bild für die Auswahl …');
      try {
        const enc = await ensureModel(m, 0);
        await ensureModel(m, 1);
        const s = 1024 / Math.max(d.w, d.h), nw = Math.round(d.w * s), nh = Math.round(d.h * s);
        const px = resizedPixels(imageCanvas(d.work, d.w, d.h), nw, nh, false);
        const encShape = enc.shapes && Object.values(enc.shapes)[0];
        let feed;
        if (encShape && encShape.length === 4) {
          // klassisches Format: 1x3x1024x1024, normalisiert und gepolstert
          const mean = [123.675, 116.28, 103.53], std = [58.395, 57.12, 57.375], t = new Float32Array(3 * 1024 * 1024);
          for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
            const j = (y * nw + x) * 4;
            for (let c = 0; c < 3; c++) t[c * 1048576 + y * 1024 + x] = (px[j + c] - mean[c]) / std[c];
          }
          feed = { type: 'float32', data: t, dims: [1, 3, 1024, 1024] };
        } else {
          const t = new Float32Array(nh * nw * 3);
          for (let i = 0, j = 0; i < nh * nw; i++, j += 4) { t[i * 3] = px[j]; t[i * 3 + 1] = px[j + 1]; t[i * 3 + 2] = px[j + 2]; }
          feed = { type: 'float32', data: t, dims: [nh, nw, 3] };
        }
        const out = await AI.run(m.id + ':0', { [enc.inputs[0]]: feed }, [enc.outputs[0]]);
        if (doc !== d) return false;
        Object.assign(samState, { key, emb: out[enc.outputs[0]], scale: s, nh, nw });
        return true;
      } catch (err) {
        console.error(err); alert('Die KI-Auswahl konnte nicht vorbereitet werden:\n' + err.message); return false;
      } finally { busy.pop(); samState.preparing = null; }
    })();
    samState.preparing = { key, p };
    return p;
  }
  async function samPredict() {
    if (!doc || (!sam.points.length && !sam.box)) return;
    if (samState.running) { samState.again = true; return; }
    if (!(await prepareSam())) return;
    samState.running = true;
    try {
      const m = samModel(), dec = await ensureModel(m, 1);
      const coords = [], labels = [];
      for (const [x, y, l] of sam.points) { coords.push(x * samState.scale, y * samState.scale); labels.push(l ? 1 : 0); }
      if (sam.box) {
        const [x0, y0, x1, y1] = sam.box;
        coords.push(Math.min(x0, x1) * samState.scale, Math.min(y0, y1) * samState.scale, Math.max(x0, x1) * samState.scale, Math.max(y0, y1) * samState.scale);
        labels.push(2, 3);
      } else { coords.push(0, 0); labels.push(-1); }
      const n = labels.length, emb = samState.emb;
      const names = dec.outputs;
      const iouName = names.find((x) => /iou/i.test(x)) || names[1], lowName = names.find((x) => /low/i.test(x)) || names[2];
      const feeds = {
        image_embeddings: { type: 'float32', data: Float32Array.from(emb.data), dims: emb.dims },
        point_coords: { type: 'float32', data: Float32Array.from(coords), dims: [1, n, 2] },
        point_labels: { type: 'float32', data: Float32Array.from(labels), dims: [1, n] },
        mask_input: { type: 'float32', data: new Float32Array(256 * 256), dims: [1, 1, 256, 256] },
        has_mask_input: { type: 'float32', data: new Float32Array(1), dims: [1] },
        orig_im_size: { type: 'float32', data: Float32Array.from([samState.nh, samState.nw]), dims: [2] },
      };
      const out = await AI.run(m.id + ':1', feeds, [iouName, lowName]);
      const iou = out[iouName].data, low = out[lowName];
      const k = low.dims.length === 4 ? low.dims[1] : 1;
      let best = 0;
      for (let i = 1; i < Math.min(k, iou.length); i++) if (iou[i] > iou[best]) best = i;
      const lr = low.data.subarray(best * 65536, (best + 1) * 65536);
      const up = IP.resize(Float32Array.from(lr), 256, 256, 1024, 1024);
      const cropped = new Float32Array(samState.nw * samState.nh);
      for (let y = 0; y < samState.nh; y++) cropped.set(up.subarray(y * 1024, y * 1024 + samState.nw), y * samState.nw);
      const full = IP.resize(cropped, samState.nw, samState.nh, doc.w, doc.h);
      let sel = new Uint8Array(full.length);
      for (let i = 0; i < full.length; i++) sel[i] = 255 / (1 + Math.exp(-clamp(full[i] * 4, -30, 30)));
      sel = IP.growU8(sel, doc.w, doc.h, P.sel.grow);
      const np = sam.points.filter((p) => p[2]).length;
      setSelection(sel, `${np} Plus-, ${sam.points.length - np} Minuspunkte${sam.box ? ', Rechteck' : ''}.`);
    } catch (err) { console.error(err); status('KI-Auswahl fehlgeschlagen: ' + err.message); }
    finally {
      samState.running = false;
      if (samState.again) { samState.again = false; samPredict(); }
    }
  }

  // ======================================================================= Auswahl anwenden
  function combine(newSel, ev) {
    if (selection && ev && ev.shiftKey) { const o = selection.slice(); for (let i = 0; i < o.length; i++) o[i] = Math.max(o[i], newSel[i]); return o; }
    if (selection && ev && ev.altKey) { const o = selection.slice(); for (let i = 0; i < o.length; i++) o[i] = Math.min(o[i], 255 - newSel[i]); return o; }
    return newSel;
  }
  function clearSamPrompts() { sam.points = []; sam.box = null; sam.dragBox = null; }
  function applySelection() {
    if (!doc || !selection) return;
    const s = selection, t = P.sel.target;
    if (t === 'remove') {
      doc.begin('Objekt markiert', 'obj');
      for (let i = 0; i < s.length; i++) if (s[i] > doc.obj[i]) doc.obj[i] = s[i];
      updateObjLayer();
      status('Zum Entfernen markiert. Weitere Objekte markieren oder Strg+E zum Entfernen.');
    } else if (t === 'fg_add' || t === 'fg_sub') {
      doc.begin(t === 'fg_add' ? 'Zum Vordergrund hinzugefügt' : 'Vom Vordergrund abgezogen', 'keep', 'drop');
      const [a, b] = t === 'fg_add' ? [doc.keep, doc.drop] : [doc.drop, doc.keep];
      for (let i = 0; i < s.length; i++) { if (s[i] > a[i]) a[i] = s[i]; const inv = 255 - s[i]; if (b[i] > inv) b[i] = inv; }
      scheduleRender(0);
    } else if (t === 'fg_set') {
      doc.begin('Auswahl als Vordergrund', 'keep', 'drop');
      const raw = new Float32Array(s.length);
      for (let i = 0; i < s.length; i++) raw[i] = s[i] / 255;
      doc.raw = raw; doc.rawVer++;
      doc.keep.fill(0); doc.drop.fill(0);
      scheduleRender(0);
    }
    discardSelection();
    updateButtons();
  }
  function discardSelection() { clearSamPrompts(); setSelection(null); requestDraw(); }
  function invertSelection() { if (selection) { clearSamPrompts(); setSelection(selection.map((v) => 255 - v)); } }

  // ======================================================================= Objekte entfernen
  function squareCrop(src, w, x0, y0, cwid, chgt, side, isMask) {
    // Ausschnitt in ein Quadrat kopieren; Rand spiegeln (Bild) bzw. 0 (Maske)
    const out = isMask ? new Uint8Array(side * side) : new Uint8ClampedArray(side * side * 4);
    for (let y = 0; y < side; y++) {
      let sy = y; if (sy >= chgt) { sy = 2 * chgt - sy - 2; if (sy < 0) sy = 0; }
      for (let x = 0; x < side; x++) {
        let sx = x; if (sx >= cwid) { sx = 2 * cwid - sx - 2; if (sx < 0) sx = 0; }
        const si = (y0 + sy) * w + x0 + sx, di = y * side + x;
        if (isMask) out[di] = x < cwid && y < chgt ? src[si] : 0;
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
  async function inpaintModel(crop, mask, side, m) {
    const S = 512, info = await ensureModel(m);
    const img = resizeRGBA(crop, side, side, S, S);
    const mk = IP.resize(Float32Array.from(mask, (v) => (v ? 1 : 0)), side, side, S, S);
    const N = S * S;
    let out;
    if (m.io === 'lama') {
      const t = new Float32Array(3 * N), mt = new Float32Array(N);
      for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) t[c * N + i] = img[i * 4 + c] / 255; mt[i] = mk[i] > 0 ? 1 : 0; }
      const names = info.inputs;
      const r = await AI.run(m.id + ':0', { [names[0]]: { type: 'float32', data: t, dims: [1, 3, S, S] }, [names[1]]: { type: 'float32', data: mt, dims: [1, 1, S, S] } }, [info.outputs[0]]);
      out = r[info.outputs[0]].data;
    } else {
      const t = new Uint8Array(3 * N), mt = new Uint8Array(N);
      for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) t[c * N + i] = img[i * 4 + c]; mt[i] = mk[i] > 0 ? 0 : 255; }
      const r = await AI.run(m.id + ':0', { image: { type: 'uint8', data: t, dims: [1, 3, S, S] }, mask: { type: 'uint8', data: mt, dims: [1, 1, S, S] } }, [info.outputs[0]]);
      out = r[info.outputs[0]].data;
    }
    const rgba = new Uint8ClampedArray(N * 4);
    for (let i = 0; i < N; i++) { rgba[i * 4] = out[i]; rgba[i * 4 + 1] = out[N + i]; rgba[i * 4 + 2] = out[2 * N + i]; rgba[i * 4 + 3] = 255; }
    return resizeRGBA(rgba, S, S, side, side);
  }
  function inpaintMethods() {
    const list = [];
    for (const m of allModels()) if (m.kind === 'inpaint') list.push([m.id, 'KI: ' + m.name.replace(' – Objektentfernung', '')]);
    list.push(['classic', 'Klassisch: Glätten (ohne KI, für kleine Flecken)']);
    return list;
  }
  async function removeObjects() {
    if (!doc || busy.active) return;
    if (selection && P.sel.target === 'remove') applySelection();
    let any = false;
    for (let i = 0; i < doc.obj.length; i++) if (doc.obj[i] > 127) { any = true; break; }
    if (!any) { alert('Bitte zuerst die zu entfernenden Bereiche markieren – mit dem Objekt-Pinsel (O) oder der KI-Auswahl (S).'); setTool('obj'); return; }
    const p = P.inpaint, d = doc, { w, h: hh } = d;
    const method = p.method === 'classic' ? null : getModel(p.method) || allModels().find((m) => m.kind === 'inpaint');
    busy.push('Objekte werden entfernt …');
    try {
      let mask = new Uint8Array(w * hh);
      for (let i = 0; i < mask.length; i++) mask[i] = d.obj[i] > 127 ? 255 : 0;
      if (p.grow > 0) mask = IP.growU8(mask, w, hh, p.grow);
      for (let i = 0; i < mask.length; i++) mask[i] = mask[i] > 127 ? 1 : 0;
      const work = new Uint8ClampedArray(d.work);
      const regions = IP.inpaintRegions(mask, w, hh, method ? p : Object.assign({}, p, { min_crop: 32, context: 0.3 }));
      for (let k = 0; k < regions.length; k++) {
        busy.set(`Objekte werden entfernt … (${k + 1}/${regions.length})`);
        await nextFrame();
        const [x0, y0, x1, y1] = regions[k], rw = x1 - x0, rh = y1 - y0, side = Math.max(rw, rh);
        const crop = squareCrop(work, w, x0, y0, rw, rh, side, false);
        const cmask = squareCrop(mask, w, x0, y0, rw, rh, side, true);
        const filled = method ? await inpaintModel(crop, cmask, side, method) : IP.diffusionInpaint(crop, side, side, cmask);
        // weich einblenden
        let mf = Float32Array.from(cmask);
        if (p.feather > 0 && method) {
          const soft = IP.gauss(IP.shiftMask(mf, side, side, Math.max(1, p.feather >> 1)), side, side, p.feather / 2);
          for (let i = 0; i < mf.length; i++) mf[i] = Math.max(mf[i], soft[i]);
        }
        for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
          const si = y * side + x, a = mf[si];
          if (a <= 0) continue;
          const di = ((y0 + y) * w + x0 + x) * 4;
          for (let c = 0; c < 3; c++) work[di + c] = filled[si * 4 + c] * a + work[di + c] * (1 - a);
        }
      }
      if (doc !== d) return;
      d.setWork(work, 'Objekte entfernt');
      d.obj = new Uint8Array(w * hh);
      updateOrigLayer(); updateObjLayer(); samState.key = null;
      scheduleRender(0);
      status('Objekte entfernt. Rückgängig mit Strg+Z.' + (d.raw ? ' Tipp: Freistellung ggf. neu berechnen (Strg+R).' : ''), 10000);
      if (P.inpaint.recompute && d.raw) setTimeout(runSegmentation, 0);
    } catch (err) { console.error(err); alert('Das Entfernen ist fehlgeschlagen:\n' + err.message); }
    finally { busy.pop(); updateButtons(); }
  }

  // ======================================================================= Werkzeuge & Maus
  const BRUSH_TOOLS = ['keep', 'drop', 'restore', 'obj', 'obj_erase'];
  const TOOLS = [
    ['pan', 'Hand', 'hand', 'H', 'Ansicht verschieben (auch Leertaste halten oder mittlere Maustaste)'],
    ['keep', 'Behalten', 'keep', 'B', 'Pinsel: Bereiche sicher zum Motiv hinzufügen · Rechtsklick = Entfernen'],
    ['drop', 'Entfernen', 'drop', 'E', 'Pinsel: Bereiche sicher transparent machen · Rechtsklick = Behalten'],
    ['restore', 'Wiederherstellen', 'restore', 'R', 'Pinsel: Korrekturen löschen, KI-Maske wiederherstellen'],
    null,
    ['obj', 'Objekt markieren', 'obj', 'O', 'Pinsel: Bereiche zum Entfernen markieren · Rechtsklick = radieren'],
    ['obj_erase', 'Markierung radieren', 'eraser', 'Umschalt+O', 'Objekt-Markierung wieder entfernen'],
    null,
    ['sam', 'KI-Auswahl', 'sam', 'S', 'Klick = Objekt wählen, Rechtsklick = ausschließen, Rechteck aufziehen'],
    ['lasso', 'Lasso', 'lasso', 'L', 'Freihand-Auswahl · Umschalt = hinzufügen, Alt = abziehen'],
    ['wand', 'Zauberstab', 'wand', 'W', 'Farbähnliche Bereiche wählen · Umschalt = hinzufügen, Alt = abziehen'],
  ];
  const TOOL_TAB = { keep: 'seg', drop: 'seg', restore: 'seg', obj: 'obj', obj_erase: 'obj', sam: 'sel', lasso: 'sel', wand: 'sel' };
  const BRUSH_LABEL = { keep: 'Pinsel Behalten', drop: 'Pinsel Entfernen', restore: 'Wiederherstellen', obj: 'Objekt markiert', obj_erase: 'Markierung radiert' };
  let tool = 'pan', spaceDown = false;
  const pan = { active: false, sx: 0, sy: 0, ox: 0, oy: 0 };
  let stroke = null, splitDrag = false, dragStart = null;

  function setTool(t) {
    tool = t;
    document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    const def = TOOLS.find((x) => x && x[0] === t);
    $('#toolhint').textContent = def ? def[4] : '';
    if (TOOL_TAB[t]) showTab(TOOL_TAB[t]);
    if (t === 'sam' && doc && P.sel.engine !== 'grabcut') prepareSam();
    if ((t === 'obj' || t === 'obj_erase') && view.mode === 'mask') setView('result');
    updateCursor(); requestDraw();
  }
  function updateCursor() {
    canvas.style.cursor = pan.active ? 'grabbing' : tool === 'pan' || spaceDown ? 'grab' : tool === 'wand' ? 'pointer' : 'crosshair';
  }
  const evPos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const nearSplit = (sx, sy) => {
    if (view.mode !== 'compare' || !doc) return false;
    const x = view.ox + doc.w * view.zoom * view.split;
    return Math.abs(sx - x) < 10 && sy >= view.oy && sy <= view.oy + doc.h * view.zoom;
  };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (!doc) { if (e.button === 0) $('#file-open').click(); return; }
    canvas.setPointerCapture(e.pointerId);
    const [sx, sy] = evPos(e), [ix, iy] = toImg(sx, sy);
    if (e.button === 1 || (e.button === 0 && (tool === 'pan' || spaceDown))) {
      Object.assign(pan, { active: true, sx, sy, ox: view.ox, oy: view.oy }); updateCursor(); return;
    }
    if (e.button === 0 && nearSplit(sx, sy)) { splitDrag = true; return; }
    if (BRUSH_TOOLS.includes(tool) && (e.button === 0 || e.button === 2)) {
      let t = tool;
      if (e.button === 2) t = { keep: 'drop', drop: 'keep', obj: 'obj_erase', obj_erase: 'obj' }[t] || t;
      doc.begin(BRUSH_LABEL[t], ...(t === 'obj' || t === 'obj_erase' ? ['obj'] : ['keep', 'drop']));
      if (['keep', 'drop', 'restore'].includes(t) && view.mode === 'original') setView('result');
      stroke = { t, last: [ix, iy] };
      paintSeg([ix, iy], [ix, iy]);
    } else if (tool === 'lasso' && e.button === 0) { lasso = [[ix, iy]]; lasso.ev = e; }
    else if (tool === 'wand' && e.button === 0) {
      const m = IP.magicWand(doc.work, doc.w, doc.h, ix, iy, P.sel.tolerance, P.sel.contiguous);
      clearSamPrompts();
      setSelection(combine(IP.growU8(m, doc.w, doc.h, P.sel.grow), e));
    } else if (tool === 'sam' && (e.button === 0 || e.button === 2)) {
      dragStart = { ix, iy, button: e.button, alt: e.altKey };
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const [sx, sy] = evPos(e);
    mouse = [sx, sy];
    if (pan.active) { view.ox = pan.ox + sx - pan.sx; view.oy = pan.oy + sy - pan.sy; requestDraw(); return; }
    if (splitDrag && doc) { view.split = clamp((sx - view.ox) / (doc.w * view.zoom), 0, 1); requestDraw(); return; }
    const [ix, iy] = toImg(sx, sy);
    if (doc) {
      const x = Math.floor(ix), y = Math.floor(iy);
      if (x >= 0 && y >= 0 && x < doc.w && y < doc.h) {
        const a = cache && cache.alphaU8.length === doc.w * doc.h ? `  Deckkraft ${Math.round((cache.alphaU8[y * doc.w + x] * 100) / 255)} %` : '';
        $('#pos').textContent = `x ${x}  y ${y}${a}`;
      } else $('#pos').textContent = '';
    }
    if (stroke) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of evs.length ? evs : [e]) { const [cx, cy] = evPos(ce), p = toImg(cx, cy); paintSeg(stroke.last, p); stroke.last = p; }
    } else if (lasso) {
      const l = lasso[lasso.length - 1];
      if (Math.hypot(ix - l[0], iy - l[1]) * view.zoom > 2) lasso.push([ix, iy]);
      requestDraw();
    } else if (dragStart) {
      if (Math.hypot(ix - dragStart.ix, iy - dragStart.iy) * view.zoom > 6) sam.dragBox = [Math.min(dragStart.ix, ix), Math.min(dragStart.iy, iy), Math.max(dragStart.ix, ix), Math.max(dragStart.iy, iy)];
      requestDraw();
    } else if (BRUSH_TOOLS.includes(tool)) requestDraw();
    canvas.style.cursor = nearSplit(sx, sy) ? 'ew-resize' : canvas.style.cursor;
    if (!nearSplit(sx, sy) && !pan.active) updateCursor();
  });
  canvas.addEventListener('pointerup', async (e) => {
    if (pan.active) { pan.active = false; updateCursor(); return; }
    if (splitDrag) { splitDrag = false; return; }
    if (stroke) {
      const t = stroke.t; stroke = null;
      if (['keep', 'drop', 'restore'].includes(t)) { doc.ovVer++; R.dirtyBrush = true; scheduleRender(10); }
      updateButtons();
    } else if (lasso) {
      const pts = lasso; lasso = null; requestDraw();
      if (pts.length >= 3) {
        const c = mkCanvas(doc.w, doc.h), g = c.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
        for (const p of pts) g.lineTo(p[0], p[1]);
        g.closePath(); g.fill();
        const data = g.getImageData(0, 0, doc.w, doc.h).data;
        let m = new Uint8Array(doc.w * doc.h);
        for (let i = 0; i < m.length; i++) m[i] = data[i * 4 + 3];
        if (P.sel.lasso_feather > 0) m = Uint8Array.from(IP.gauss(Float32Array.from(m), doc.w, doc.h, P.sel.lasso_feather), (v) => clamp(Math.round(v), 0, 255));
        clearSamPrompts();
        setSelection(combine(IP.growU8(m, doc.w, doc.h, P.sel.grow), e));
      }
    } else if (dragStart) {
      const ds = dragStart; dragStart = null;
      const box = sam.dragBox; sam.dragBox = null;
      if (P.sel.engine === 'grabcut') { status('Bitte ein Modell für die KI-Auswahl wählen.'); return; }
      if (box && box[2] - box[0] > 2 && box[3] - box[1] > 2) { sam.box = box; }
      else {
        if (!(ds.ix >= 0 && ds.iy >= 0 && ds.ix < doc.w && ds.iy < doc.h)) return;
        const neg = ds.button === 2 || ds.alt;
        if (!sam.points.length && !sam.box && !neg) selection = null;
        sam.points.push([ds.ix, ds.iy, neg ? 0 : 1]);
      }
      requestDraw();
      samPredict();
    }
  });
  canvas.addEventListener('pointerleave', () => { mouse = null; $('#pos').textContent = ''; requestDraw(); });
  canvas.addEventListener('wheel', (e) => {
    if (!doc) return;
    e.preventDefault();
    const d = e.deltaY || e.deltaX;
    if (e.shiftKey || e.altKey) { setBrushSize(P.brush.size + Math.sign(-d) * Math.max(1, Math.round(P.brush.size * 0.15))); return; }
    const [sx, sy] = evPos(e);
    setZoom(view.zoom * Math.pow(1.0015, -d * (e.deltaMode === 1 ? 30 : 1)), sx, sy);
  }, { passive: false });

  function paintSeg(p0, p1) {
    const { t } = stroke, { w, h: hh } = doc, r = P.brush.size, hd = P.brush.hardness, st = P.brush.strength;
    let rect = null;
    if (t === 'keep') { rect = IP.stroke(doc.keep, w, hh, p0, p1, r, hd, st, false); IP.stroke(doc.drop, w, hh, p0, p1, r, hd, st, true); }
    else if (t === 'drop') { rect = IP.stroke(doc.drop, w, hh, p0, p1, r, hd, st, false); IP.stroke(doc.keep, w, hh, p0, p1, r, hd, st, true); }
    else if (t === 'restore') { rect = IP.stroke(doc.keep, w, hh, p0, p1, r, hd, st, true); IP.stroke(doc.drop, w, hh, p0, p1, r, hd, st, true); }
    else if (t === 'obj') rect = IP.stroke(doc.obj, w, hh, p0, p1, r, hd, st, false);
    else if (t === 'obj_erase') rect = IP.stroke(doc.obj, w, hh, p0, p1, r, hd, st, true);
    if (!rect) return;
    if (t === 'obj' || t === 'obj_erase') updateObjLayer(rect); else updateRegion(rect);
  }
  function setBrushSize(v) {
    P.brush.size = clamp(Math.round(v), 1, 500);
    $('#bsize').value = P.brush.size; $('#bsizen').value = P.brush.size; requestDraw();
  }
  function setView(m) {
    view.mode = m;
    document.querySelectorAll('#viewseg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    if ((m === 'mask' || m === 'overlay') && maskDirty) buildMaskLayers();
    requestDraw();
  }

  // ======================================================================= Verlauf / Zurücksetzen
  function afterHistory() {
    updateOrigLayer(); updateObjLayer(); discardSelection(); samState.key = null;
    scheduleRender(0); updateButtons();
  }
  function undo() { if (doc && doc.undo() !== null) afterHistory(); }
  function redo() { if (doc && doc.redo() !== null) afterHistory(); }
  function clearMask() { if (!doc) return; doc.begin('Maske zurückgesetzt', 'keep', 'drop'); doc.raw = null; doc.rawVer++; doc.keep.fill(0); doc.drop.fill(0); scheduleRender(0); updateButtons(); }
  function clearBrush() { if (!doc) return; doc.begin('Korrekturen gelöscht', 'keep', 'drop'); doc.keep.fill(0); doc.drop.fill(0); scheduleRender(0); updateButtons(); }
  function clearObj() { if (!doc) return; doc.begin('Markierung gelöscht', 'obj'); doc.obj.fill(0); updateObjLayer(); updateButtons(); }
  function revertOriginal() {
    if (!doc || !confirm('Alle Änderungen verwerfen und zum Originalbild zurückkehren? (Rückgängig möglich)')) return;
    doc.begin('Zum Original zurückgekehrt', 'keep', 'drop', 'obj');
    doc.work = doc.original; doc.workVer++; doc.raw = doc.inputAlpha; doc.rawVer++;
    doc.keep.fill(0); doc.drop.fill(0); doc.obj.fill(0);
    afterHistory();
  }

  // ======================================================================= Export
  const FORMATS = { png: ['image/png', '.png', 'PNG (transparent)'], webp: ['image/webp', '.webp', 'WebP (transparent, klein)'], jpeg: ['image/jpeg', '.jpg', 'JPEG (ohne Transparenz)'] };
  function finalCanvas(rgba, w, hh, alphaU8) {
    let data = rgba, cwid = w, chgt = hh;
    if (P.crop.enabled) [data, cwid, chgt] = IP.applyCrop(rgba, w, hh, IP.cropRect(alphaU8, w, hh, P.crop));
    let c = layerFrom(data, cwid, chgt);
    const e = P.exp;
    if (e.resize_mode !== 'none' && e.resize_value > 0) {
      const v = e.resize_value;
      const s = e.resize_mode === 'long' ? v / Math.max(cwid, chgt) : e.resize_mode === 'width' ? v / cwid : e.resize_mode === 'height' ? v / chgt : v / 100;
      const nw = Math.max(1, Math.round(cwid * s)), nh = Math.max(1, Math.round(chgt * s));
      if (nw !== cwid || nh !== chgt) {
        // schrittweise halbieren für saubere Verkleinerung
        let cur = c, curW = cwid, curH = chgt;
        while (curW / 2 >= nw && curH / 2 >= nh) {
          const t = mkCanvas(Math.round(curW / 2), Math.round(curH / 2)), g = t.getContext('2d');
          g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, t.width, t.height);
          cur = t; curW = t.width; curH = t.height;
        }
        const t = mkCanvas(nw, nh), g = t.getContext('2d');
        g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, nw, nh);
        c = t;
      }
    }
    if (e.format === 'jpeg') {
      const t = mkCanvas(c.width, c.height), g = t.getContext('2d');
      g.fillStyle = e.fill; g.fillRect(0, 0, t.width, t.height); g.drawImage(c, 0, 0); c = t;
    }
    return c;
  }
  const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Kodieren fehlgeschlagen'))), type, q));
  async function exportBlob() {
    await renderNow();
    const c = finalCanvas(cache.result, doc.w, doc.h, cache.alphaU8);
    const [type] = FORMATS[P.exp.format];
    return toBlob(c, type, P.exp.quality / 100);
  }
  async function saveResult() {
    if (!doc) return;
    busy.push('Ergebnis wird gespeichert …');
    try {
      const blob = await exportBlob();
      download(blob, doc.name + P.exp.suffix + FORMATS[P.exp.format][1]);
      if (P.exp.save_mask) await saveMask(true);
      doc.dirty = false;
      status(`Gespeichert: ${doc.name + P.exp.suffix + FORMATS[P.exp.format][1]} (${fmtMB(blob.size)})`);
    } catch (err) { alert('Speichern fehlgeschlagen: ' + err.message); }
    finally { busy.pop(); }
  }
  async function saveMask(silent) {
    if (!doc) return;
    await renderNow();
    const a = cache.alphaU8, buf = new Uint8ClampedArray(a.length * 4);
    for (let i = 0; i < a.length; i++) { buf[i * 4] = buf[i * 4 + 1] = buf[i * 4 + 2] = a[i]; buf[i * 4 + 3] = 255; }
    download(await toBlob(layerFrom(buf, doc.w, doc.h), 'image/png'), doc.name + '_maske.png');
    if (!silent) status('Maske gespeichert.');
  }
  async function copyResult() {
    if (!doc) return;
    try {
      await renderNow();
      const blob = await toBlob(finalCanvas(cache.result, doc.w, doc.h, cache.alphaU8), 'image/png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      status('Ergebnis (mit Transparenz) in die Zwischenablage kopiert.');
    } catch (err) { alert('Kopieren nicht möglich (' + err.message + '). Bitte stattdessen speichern.'); }
  }
  function loadMaskFile(file) {
    if (!doc || !file) return;
    createImageBitmap(file).then((bmp) => {
      const c = mkCanvas(doc.w, doc.h), g = c.getContext('2d');
      g.drawImage(bmp, 0, 0, doc.w, doc.h);
      const d = g.getImageData(0, 0, doc.w, doc.h).data;
      let hasA = false;
      for (let j = 3; j < d.length; j += 4) if (d[j] < 255) { hasA = true; break; }
      const raw = new Float32Array(doc.w * doc.h);
      for (let i = 0; i < raw.length; i++) raw[i] = hasA ? d[i * 4 + 3] / 255 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
      doc.setRaw(raw, 'Maske geladen'); scheduleRender(0); updateButtons();
    }).catch((err) => alert('Maske konnte nicht geladen werden: ' + err.message));
  }

  // ======================================================================= ZIP (für Stapelverarbeitung)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function makeZip(files) { // [{name, data: Uint8Array}]
    const enc = new TextEncoder(), parts = [], central = [];
    let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, name.length, true);
      parts.push(new Uint8Array(lh.buffer), name, f.data);
      const ce = new DataView(new ArrayBuffer(46));
      ce.setUint32(0, 0x02014b50, true); ce.setUint16(4, 20, true); ce.setUint16(6, 20, true); ce.setUint16(8, 0x0800, true);
      ce.setUint32(16, crc, true); ce.setUint32(20, sz, true); ce.setUint32(24, sz, true); ce.setUint16(28, name.length, true); ce.setUint32(42, off, true);
      central.push(new Uint8Array(ce.buffer), name);
      off += 30 + name.length + sz;
    }
    const csize = central.reduce((s, p) => s + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }

  // ======================================================================= Stapelverarbeitung
  function renderOnce(worker, msg, transfer) {
    return new Promise((res, rej) => { worker.onmessage = (e) => (e.data.error ? rej(new Error(e.data.error)) : res(e.data)); worker.postMessage(msg, transfer); });
  }
  function openBatch() {
    let files = [], running = false, cancel = false;
    const list = h('div', { class: 'log', style: { height: '110px' } }, 'Noch keine Bilder gewählt.');
    const bar = h('div'), prog = h('div', { class: 'progress' }, bar), log = h('div', { class: 'log' });
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { files = files.concat([...input.files]); refresh(); } });
    const zone = h('div', { class: 'dropzone' }, 'Bilder hierher ziehen oder ', h('button', { class: 'btn', onclick: () => input.click() }, 'Dateien wählen …'), input);
    zone.addEventListener('dragover', (e) => e.preventDefault());
    zone.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); files = files.concat([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))); refresh(); });
    const sel = h('select', null, segModels().map((m) => h('option', { value: m.id, selected: m.id === P.seg.model }, m.name)));
    const zipChk = h('input', { type: 'checkbox', checked: true });
    function refresh() { list.textContent = files.length ? files.map((f) => f.name).join('\n') : 'Noch keine Bilder gewählt.'; }
    const startBtn = h('button', { class: 'btn primary' }, 'Start');
    const stopBtn = h('button', { class: 'btn', disabled: true, onclick: () => { cancel = true; } }, 'Abbrechen');
    startBtn.onclick = async () => {
      if (!files.length || running) return;
      running = true; cancel = false; startBtn.disabled = true; stopBtn.disabled = false;
      const m = getModel(sel.value), out = [];
      const worker = new Worker(URL.createObjectURL(new Blob([document.getElementById('src-imgproc').textContent + '\n' + document.getElementById('src-render').textContent], { type: 'text/javascript' })));
      const [type, ext] = FORMATS[P.exp.format];
      let ok = 0, fail = 0;
      for (let k = 0; k < files.length && !cancel; k++) {
        const f = files[k];
        try {
          log.textContent += `[${k + 1}/${files.length}] ${f.name} … `;
          const r = await fileToRGBA(f);
          const raw = await segmentRGBA(r.rgba, r.w, r.h, m, P.seg.tta, null);
          const N = r.w * r.h;
          const msg = { gen: k, w: r.w, h: r.h, image: r.rgba, imageVer: k, raw, rawVer: k, mask: P.mask, bg: P.bg, keep: new Uint8Array(N), drop: new Uint8Array(N), ovVer: k };
          msg.bgImage = fittedBgImage(r.w, r.h); msg.bgImageVer = k;
          const res = await renderOnce(worker, msg, [r.rgba.buffer, raw.buffer]);
          const blob = await toBlob(finalCanvas(res.result, r.w, r.h, res.alphaU8), type, P.exp.quality / 100);
          const name = f.name.replace(/\.[^.]+$/, '') + P.exp.suffix + ext;
          if (zipChk.checked) out.push({ name, data: new Uint8Array(await blob.arrayBuffer()) }); else download(blob, name);
          log.textContent += 'fertig\n'; ok++;
        } catch (err) { log.textContent += 'FEHLER: ' + err.message + '\n'; fail++; }
        bar.style.width = ((k + 1) * 100) / files.length + '%';
        log.scrollTop = log.scrollHeight;
      }
      worker.terminate();
      if (out.length) download(makeZip(out), 'pixelklar_freigestellt.zip');
      log.textContent += `${cancel ? 'Abgebrochen' : 'Fertig'}: ${ok} erfolgreich, ${fail} Fehler.\n`;
      running = false; startBtn.disabled = false; stopBtn.disabled = true;
    };
    modal('Stapelverarbeitung – viele Bilder auf einmal freistellen', [
      zone, list,
      h('div', { class: 'row' }, h('label', null, 'Modell:'), sel),
      h('label', { class: 'chk' }, zipChk, 'Alle Ergebnisse als eine ZIP-Datei herunterladen'),
      h('p', { class: 'hint' }, `Es werden die aktuellen Einstellungen verwendet: Maske, Hintergrund (${P.bg.mode}), Zuschnitt (${P.crop.enabled ? 'ja' : 'nein'}), Format ${P.exp.format.toUpperCase()}, Anhang „${P.exp.suffix}“.`),
      prog, log,
    ], [stopBtn, startBtn]);
  }

  // ======================================================================= Modal-Dialoge
  function modal(title, content, buttons) {
    $('#mtitle').textContent = title;
    const c = $('#mcontent'); c.innerHTML = '';
    for (const el of [].concat(content)) c.append(typeof el === 'string' ? h('div', { html: el }) : el);
    const f = $('#mfoot'); f.innerHTML = '';
    for (const b of buttons || []) f.append(b);
    f.append(h('button', { class: 'btn', onclick: closeModal }, 'Schließen'));
    $('#modal').classList.add('show');
  }
  function closeModal() { $('#modal').classList.remove('show'); }
  $('#mclose').onclick = closeModal;
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });

  function openModels() {
    const rows = allModels().map((m) => h('tr', null,
      h('td', null, h('b', null, m.name), h('div', { class: 'hint' }, m.desc || '')),
      h('td', null, { segment: 'Freistellen', sam: 'Auswahl', inpaint: 'Objektentfernung', sam_enc: 'SAM-Encoder', sam_dec: 'SAM-Decoder' }[m.kind] || m.kind),
      h('td', null, m.file ? h('span', { class: 'badge' }, 'aus Datei geladen') : h('span', { class: 'badge ok' }, 'eingebettet')),
      h('td', null, AI.loaded.has(m.id + ':0') ? h('span', { class: 'badge ok' }, 'aktiv') : '–')));
    const input = h('input', { type: 'file', accept: '.onnx', multiple: true, hidden: true, onchange: () => { addUserModels([...input.files]); openModels(); } });
    modal('Modelle', [
      h('p', null, 'Eingebettete Modelle sind in dieser HTML-Datei enthalten und funktionieren ohne Internet. Zusätzlich können größere ONNX-Modelle von der Festplatte geladen werden – z. B. aus dem Modellordner der Desktop-Version von PixelKlar:'),
      h('ul', { class: 'hint' },
        h('li', null, 'Freistellen: isnet-general-use.onnx, isnet-anime.onnx, u2net.onnx, u2net_human_seg.onnx, silueta.onnx'),
        h('li', null, 'KI-Auswahl: *encoder*.onnx und *decoder*.onnx (Segment Anything, z. B. sam_vit_b_01ec64)'),
        h('li', null, 'Objektentfernung: lama_fp32.onnx, migan_pipeline_v2.onnx')),
      h('p', { class: 'hint' }, 'Der Typ wird am Dateinamen erkannt. Geladene Modelle gelten bis zum Schließen der Seite. Hinweis: BiRefNet und BRIA RMBG 2.0 brauchen über 4 GB Arbeitsspeicher und laufen daher im Browser nicht (WebAssembly-Grenze) – dafür die Desktop-Version verwenden.'),
      h('button', { class: 'btn primary', onclick: () => input.click() }, 'ONNX-Modell laden …'), input,
      h('table', { class: 'list', style: { marginTop: '10px' } }, h('tr', null, h('th', null, 'Modell'), h('th', null, 'Zweck'), h('th', null, 'Quelle'), h('th', null, 'Status')), rows),
    ]);
  }
  function addUserModels(fileList) {
    for (const f of fileList) {
      const cfg = detectModel(f.name);
      const id = 'user:' + f.name;
      const i = userModels.findIndex((m) => m.id === id);
      if (i >= 0) { AI.unload(id + ':0'); userModels.splice(i, 1); }
      userModels.push(Object.assign({ id, name: f.name.replace(/\.onnx$/i, '') + ' (Datei)', file: f, desc: fmtMB(f.size) }, cfg));
    }
    if (userModels.some((m) => m.kind === 'sam_enc') && userModels.some((m) => m.kind === 'sam_dec')) P.sel.engine = 'user-sam';
    rebuildPanels();
    const heavy = [...fileList].filter((f) => /birefnet|bria/i.test(f.name));
    status(`${fileList.length} Modell(e) hinzugefügt.` + (heavy.length ? ' Achtung: BiRefNet/BRIA überschreiten meist die 4-GB-Grenze des Browsers.' : ''), 12000);
  }
  function openSettings() {
    const ctl = [];
    const s = P.prefs;
    ctl.push(selectCtl(s, 'theme', 'Farbschema', { dark: 'Dunkel', light: 'Hell' }, () => { document.documentElement.dataset.theme = s.theme; requestDraw(); }));
    ctl.push(selectCtl(s, 'canvas_bg', 'Transparenz anzeigen als', { checker: 'Schachbrett', checker_dark: 'Schachbrett dunkel', white: 'Weiß', black: 'Schwarz', gray: 'Grau', green: 'Grün (Kontrolle)' }, requestDraw));
    ctl.push(selectCtl(s, 'max_side', 'Maximale Arbeitsgröße (längste Seite)', { 2048: '2048 px (schnell)', 3072: '3072 px', 4096: '4096 px (Standard)', 6144: '6144 px', 8192: '8192 px (viel Speicher)' }, null, true));
    ctl.push(h('p', { class: 'hint' }, 'Größere Bilder werden beim Öffnen auf diese Größe verkleinert. Gilt für neu geöffnete Bilder.'));
    ctl.push(sliderCtl(s, 'history', 'Rückgängig-Schritte', 5, 200, 1, 0, '', null));
    ctl.push(checkCtl(s, 'auto_run', 'Nach dem Öffnen automatisch freistellen'));
    modal('Einstellungen', ctl);
  }
  function openHelp() {
    const keys = [
      ['Strg+O', 'Bild öffnen'], ['Strg+V', 'Bild aus Zwischenablage einfügen'], ['Strg+S', 'Ergebnis speichern'], ['Strg+Umschalt+C', 'Ergebnis kopieren'],
      ['Strg+Z / Strg+Y', 'Rückgängig / Wiederholen'], ['Strg+R', 'Hintergrund entfernen (KI)'], ['Strg+E', 'Markierte Objekte entfernen'],
      ['Enter / Esc', 'Auswahl übernehmen / verwerfen'], ['H', 'Hand'], ['B / E', 'Pinsel Behalten / Entfernen'], ['R', 'KI-Maske wiederherstellen'],
      ['O / Umschalt+O', 'Objekt markieren / radieren'], ['S', 'KI-Auswahl'], ['L / W', 'Lasso / Zauberstab'], ['[ / ]', 'Pinsel kleiner / größer'],
      ['Umschalt+[ / ]', 'Pinsel weicher / härter'], ['1 – 5', 'Ergebnis / Original / Vergleich / Maske / Überlagerung'], ['Strg+0', 'Einpassen'],
      ['Strg+1', '100 %'], ['Mausrad', 'Zoomen'], ['Umschalt+Mausrad', 'Pinselgröße'], ['Leertaste halten', 'Verschieben'], ['Rechte Maustaste', 'Pinsel umkehren'],
    ];
    modal('Hilfe', [
      `<h3>Hintergrund entfernen</h3><ol>
      <li>Bild öffnen (Strg+O), ins Fenster ziehen oder mit Strg+V einfügen.</li>
      <li>Reiter <b>Freistellen</b> → <b>Hintergrund entfernen</b> (Strg+R).</li>
      <li>Kanten feinjustieren (Verfeinerung, Tonwerte, Kante verschieben, weiche Kante).</li>
      <li>Korrigieren: Pinsel <b>Behalten</b> (B) / <b>Entfernen</b> (E) – rechte Maustaste kehrt um – oder KI-Auswahl (S) mit Ziel „Zum Vordergrund hinzufügen/abziehen“.</li>
      <li>Reiter <b>Hintergrund</b>: Farbe, Verlauf, Unschärfe, eigenes Bild, Schatten, Kontur.</li>
      <li>Reiter <b>Export</b>: Format, Zuschnitt, Größe → <b>Speichern</b>.</li></ol>
      <h3>Objekte entfernen</h3><ol>
      <li>KI-Auswahl (S): auf das Objekt klicken oder ein Rechteck aufziehen, dann Enter. Alternativ Objekt-Pinsel (O) oder Lasso (L).</li>
      <li><b>Markierte Bereiche entfernen</b> (Strg+E). Schatten des Objekts am besten mitmarkieren.</li></ol>
      <h3>Datenschutz</h3><p>Alles läuft lokal im Browser. Diese Datei baut keine Internetverbindung auf.</p>
      <h3>Tastenkürzel</h3>`,
      h('table', { class: 'list' }, keys.map(([k, v]) => h('tr', null, h('td', { style: { width: '220px' } }, h('kbd', null, k)), h('td', null, v)))),
      `<h3>Über</h3><p><b>PixelKlar Web</b> – Offline-Version. Modelle: ISNet/DIS (Apache-2.0), U²-Net (Apache-2.0), MobileSAM (Apache-2.0/MIT),
      MI-GAN (MIT). Laufzeit: ONNX Runtime Web (MIT).</p>`,
    ]);
  }

  // ======================================================================= Bedienelemente
  const controls = []; // [{obj, key, set(v)}] zum Neuladen
  function onParam(group) {
    return () => {
      if (group === 'mask' || group === 'bg') scheduleRender();
      if (group === 'crop') updateCrop();
      if (group === 'sel' && (sam.points.length || sam.box)) samPredict();
      refreshVisibility();
      saveParams();
    };
  }
  function sliderCtl(obj, key, label, min, max, step, dec, unit, cb, tip) {
    const num = h('input', { type: 'number', min, max, step });
    const rng = h('input', { type: 'range', min, max, step });
    const set = (v) => { rng.value = v; num.value = (+v).toFixed(dec); };
    set(obj[key]);
    const apply = (v) => { v = clamp(+v, min, max); if (Number.isNaN(v)) return; obj[key] = dec ? +v : Math.round(v); set(obj[key]); cb && cb(); };
    rng.oninput = () => apply(rng.value);
    num.onchange = () => apply(num.value);
    const el = h('div', { class: 'ctl', title: tip || null }, h('div', { class: 'lab' }, h('span', null, label), h('span', { class: 'hint', style: { margin: 0 } }, unit)), h('div', { class: 'sl' }, rng, num));
    controls.push({ obj, key, set, el });
    return el;
  }
  function checkCtl(obj, key, label, cb, tip) {
    const inp = h('input', { type: 'checkbox' });
    inp.checked = !!obj[key];
    inp.onchange = () => { obj[key] = inp.checked; cb && cb(); };
    const el = h('label', { class: 'chk', title: tip || null }, inp, label);
    controls.push({ obj, key, set: (v) => { inp.checked = !!v; }, el, inp });
    return el;
  }
  function selectCtl(obj, key, label, options, cb, numeric) {
    const sel = h('select', null, Object.entries(options).map(([v, t]) => h('option', { value: v }, t)));
    sel.value = String(obj[key]);
    sel.onchange = () => { obj[key] = numeric ? +sel.value : sel.value; cb && cb(); };
    const el = h('div', { class: 'ctl' }, label ? h('div', { class: 'lab' }, h('span', null, label)) : null, sel);
    controls.push({ obj, key, set: (v) => { sel.value = String(v); }, el });
    return el;
  }
  function colorCtl(obj, key, label, cb) {
    const inp = h('input', { type: 'color', value: obj[key] });
    inp.oninput = () => { obj[key] = inp.value; cb && cb(); };
    const el = h('div', { class: 'row' }, h('label', null, label), h('div', null, inp));
    controls.push({ obj, key, set: (v) => { inp.value = v; }, el });
    return el;
  }
  function section(title, kids, open = true, toggle) {
    const sum = h('summary', null, title);
    if (toggle) { const sw = h('span', { class: 'sw' }, toggle); sum.append(sw); toggle.addEventListener('click', (e) => e.stopPropagation()); }
    return h('details', { open }, sum, h('div', { class: 'body' }, kids));
  }
  function miniCheck(obj, key, cb) {
    const inp = h('input', { type: 'checkbox' });
    inp.checked = !!obj[key];
    inp.onchange = () => { obj[key] = inp.checked; cb(); };
    controls.push({ obj, key, set: (v) => { inp.checked = !!v; } });
    return h('label', { class: 'chk', style: { margin: 0 } }, inp, 'aktiv');
  }
  const find = (obj, key) => controls.filter((c) => c.obj === obj && c.key === key);
  const enable = (obj, key, on) => find(obj, key).forEach((c) => c.el && c.el.classList.toggle('disabled', !on));
  const show = (obj, key, on) => find(obj, key).forEach((c) => c.el && (c.el.style.display = on ? '' : 'none'));
  function refreshControls() { for (const c of controls) c.set(c.obj[c.key]); refreshVisibility(); }

  const TABS = [['seg', 'Freistellen'], ['bg', 'Hintergrund'], ['obj', 'Objekte'], ['sel', 'Auswahl'], ['exp', 'Export']];
  function showTab(id) {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('on', p.dataset.tab === id));
  }
  let selInfoEl = null, applyBtn = null, discardBtn = null, modelInfoEl = null, bgImgLabel = null, inpaintInfo = null;

  function buildPanels() {
    controls.length = 0;
    const panels = $('#panels'); panels.innerHTML = '';
    const tabs = $('#tabs'); tabs.innerHTML = '';
    for (const [id, name] of TABS) tabs.append(h('button', { 'data-tab': id, onclick: () => showTab(id) }, name));
    const M = P.mask, B = P.bg, onM = onParam('mask'), onB = onParam('bg');

    // ---------------- Freistellen
    const modelSel = h('select', { onchange: () => { P.seg.model = modelSel.value; updateModelInfo(); saveParams(); } },
      segModels().map((m) => h('option', { value: m.id }, m.name)));
    modelSel.value = P.seg.model;
    modelInfoEl = h('div', { class: 'hint' });
    const maskInput = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => loadMaskFile(maskInput.files[0]) });
    panels.append(h('div', { class: 'panel', 'data-tab': 'seg' },
      h('h2', null, 'KI-Hintergrundentfernung'),
      h('div', { class: 'row' }, modelSel, h('button', { class: 'btn icon', title: 'Weitere Modelle laden', onclick: openModels, html: ICON.models })),
      modelInfoEl,
      checkCtl(P.seg, 'tta', 'Doppelte Analyse (gespiegelt) – genauer, halb so schnell', saveParams),
      h('button', { class: 'btn primary big', id: 'runbtn', onclick: runSegmentation, html: ICON.magic + ' Hintergrund entfernen' }),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: clearMask, title: 'KI-Maske und Korrekturen verwerfen' }, 'Maske zurücksetzen'),
        h('button', { class: 'btn', onclick: clearBrush }, 'Korrekturen löschen')),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => maskInput.click() }, 'Maske aus Datei laden …'), maskInput),
      h('p', { class: 'hint' }, 'Korrigieren: Pinsel „Behalten“ (B) und „Entfernen“ (E), rechte Maustaste kehrt um. Mit der KI-Auswahl (S) lassen sich ganze Objekte per Klick hinzufügen oder abziehen.'),
      section('Kanten', [
        checkCtl(M, 'edge_refine', 'Kanten am Originalbild verfeinern (Haare, Fell)', onM),
        sliderCtl(M, 'edge_radius', 'Verfeinerungsradius', 1, 60, 1, 0, 'px', onM),
        sliderCtl(M, 'edge_eps', 'Detailtreue (kleiner = feiner)', 0.00001, 0.02, 0.0001, 5, '', onM),
      ]),
      section('Tonwerte & Deckkraft', [
        sliderCtl(M, 'black_point', 'Schwarzpunkt (darunter transparent)', 0, 0.95, 0.01, 2, '', onM),
        sliderCtl(M, 'white_point', 'Weißpunkt (darüber deckend)', 0.05, 1, 0.01, 2, '', onM),
        sliderCtl(M, 'gamma', 'Gamma (Halbtransparenz)', 0.2, 5, 0.05, 2, '', onM),
        checkCtl(M, 'binarize', 'Harte Kanten (keine Halbtransparenz)', onM),
        sliderCtl(M, 'threshold', 'Schwelle für harte Kanten', 0.01, 0.99, 0.01, 2, '', onM),
        checkCtl(M, 'invert', 'Maske umkehren (Hintergrund behalten)', onM),
      ]),
      section('Bereinigung', [
        sliderCtl(M, 'remove_islands', 'Kleine Inseln entfernen (bis % der Fläche)', 0, 10, 0.05, 2, '%', onM),
        sliderCtl(M, 'fill_holes', 'Kleine Löcher füllen (bis % der Fläche)', 0, 10, 0.05, 2, '%', onM),
        checkCtl(M, 'keep_largest', 'Nur das größte Objekt behalten', onM),
        sliderCtl(M, 'smooth_contour', 'Kontur glätten', 0, 30, 1, 0, 'px', onM),
      ], false),
      section('Form', [
        sliderCtl(M, 'shift', 'Kante verschieben (− schrumpfen / + erweitern)', -50, 50, 1, 0, 'px', onM),
        sliderCtl(M, 'feather', 'Weiche Kante', 0, 50, 0.5, 1, 'px', onM),
      ]),
      h('button', { class: 'btn', onclick: () => { Object.assign(M, IP.MASK_DEFAULTS); refreshControls(); onM(); } }, 'Maskeneinstellungen zurücksetzen'),
    ));

    // ---------------- Hintergrund
    const swatch = ['#ffffff', '#000000', '#f2f2f2', '#808080', '#dc2832', '#0078d7', '#00aa5a', '#ffc800', '#ff8cb4', '#5a3ca0', '#00b140', '#0047bb'];
    const bgInput = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => {
      const f = bgInput.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => { bgImageEl = img; R.bgImgKey = ''; bgImgLabel.textContent = f.name; onB(); };
      img.src = URL.createObjectURL(f);
    } });
    bgImgLabel = h('div', { class: 'hint' }, bgImageEl ? 'Bild gewählt' : 'Kein Bild gewählt');
    const modeCtl = selectCtl(B, 'mode', 'Art', { transparent: 'Transparent', color: 'Farbe', gradient: 'Farbverlauf', blur: 'Original weichgezeichnet', grayscale: 'Original schwarz-weiß (Farbakzent)', original: 'Original (nur Effekte)', image: 'Eigenes Bild' }, onB);
    panels.append(h('div', { class: 'panel', 'data-tab': 'bg' },
      h('h2', null, 'Hintergrund & Effekte'),
      section('Neuer Hintergrund', [
        modeCtl,
        h('div', { 'data-bg': 'color' }, colorCtl(B, 'color', 'Farbe:', onB),
          h('div', { class: 'swatches' }, swatch.map((c) => h('button', { style: { background: c }, title: c, onclick: () => { B.color = c; refreshControls(); onB(); } })))),
        h('div', { 'data-bg': 'gradient' }, colorCtl(B, 'color', 'Farbe 1:', onB), colorCtl(B, 'color2', 'Farbe 2:', onB),
          selectCtl(B, 'gradient_type', 'Typ', { linear: 'Linear', radial: 'Radial' }, onB), sliderCtl(B, 'gradient_angle', 'Winkel', 0, 360, 1, 0, '°', onB)),
        h('div', { 'data-bg': 'blur' }, sliderCtl(B, 'blur_radius', 'Unschärfe', 1, 150, 1, 0, 'px', onB)),
        h('div', { 'data-bg': 'image' }, h('button', { class: 'btn', onclick: () => bgInput.click() }, 'Bild wählen …'), bgInput, bgImgLabel,
          selectCtl(B, 'image_fit', 'Einpassung', { cover: 'Füllen (zuschneiden)', contain: 'Einpassen', stretch: 'Strecken', center: 'Zentriert', tile: 'Kacheln' }, onB)),
        h('div', { 'data-bg': 'transparent', class: 'hint' }, 'Der Hintergrund wird durchsichtig (PNG/WebP).'),
        h('div', { 'data-bg': 'grayscale', class: 'hint' }, 'Hintergrund schwarz-weiß, Motiv bleibt farbig.'),
        h('div', { 'data-bg': 'original', class: 'hint' }, 'Originalhintergrund bleibt – für Schatten, Kontur oder zum Abdunkeln.'),
        h('div', { 'data-bgadj': '1' }, sliderCtl(B, 'bg_brightness', 'Hintergrund Helligkeit', -100, 100, 1, 0, '', onB),
          sliderCtl(B, 'bg_saturation', 'Hintergrund Sättigung', 0, 200, 1, 0, '%', onB)),
      ]),
      section('Motiv', [
        checkCtl(B, 'decontaminate', 'Farbsäume an Kanten entfernen (empfohlen)', onB),
        sliderCtl(B, 'decontam_radius', 'Radius der Farbschätzung (0 = automatisch)', 0, 300, 1, 0, 'px', onB),
        sliderCtl(B, 'fg_brightness', 'Helligkeit', -100, 100, 1, 0, '', onB),
        sliderCtl(B, 'fg_contrast', 'Kontrast', -100, 100, 1, 0, '', onB),
        sliderCtl(B, 'fg_saturation', 'Sättigung', -100, 100, 1, 0, '', onB),
      ]),
      section('Schatten', [
        selectCtl(B, 'shadow_type', 'Art', { drop: 'Schlagschatten', floor: 'Bodenschatten' }, onB),
        colorCtl(B, 'shadow_color', 'Farbe:', onB),
        sliderCtl(B, 'shadow_opacity', 'Deckkraft', 0, 100, 1, 0, '%', onB),
        sliderCtl(B, 'shadow_blur', 'Weichheit', 0, 200, 1, 0, 'px', onB),
        sliderCtl(B, 'shadow_x', 'Versatz X / Neigung', -300, 300, 1, 0, 'px', onB),
        sliderCtl(B, 'shadow_y', 'Versatz Y', -300, 300, 1, 0, 'px', onB),
        sliderCtl(B, 'shadow_squash', 'Höhe des Bodenschattens', 2, 100, 1, 0, '%', onB),
      ], false, miniCheck(B, 'shadow', onB)),
      section('Kontur (Sticker-Effekt)', [
        colorCtl(B, 'outline_color', 'Farbe:', onB),
        sliderCtl(B, 'outline_width', 'Breite', 1, 150, 1, 0, 'px', onB),
        sliderCtl(B, 'outline_opacity', 'Deckkraft', 0, 100, 1, 0, '%', onB),
        sliderCtl(B, 'outline_soft', 'Kantenglättung', 0, 20, 1, 0, 'px', onB),
      ], false, miniCheck(B, 'outline', onB)),
      h('button', { class: 'btn', onclick: () => { Object.assign(B, IP.BG_DEFAULTS); refreshControls(); onB(); } }, 'Hintergrund-Einstellungen zurücksetzen'),
    ));

    // ---------------- Objekte
    const I = P.inpaint, onI = onParam('inpaint');
    const methods = inpaintMethods();
    if (!methods.some(([v]) => v === I.method)) I.method = methods[0][0];
    inpaintInfo = h('div', { class: 'hint' });
    panels.append(h('div', { class: 'panel', 'data-tab': 'obj' },
      h('h2', null, 'Objekte entfernen'),
      h('p', { class: 'hint' }, '1. Störende Objekte markieren: KI-Auswahl (S) – einfach anklicken, Enter –, Objekt-Pinsel (O), Lasso (L) oder Zauberstab (W).', h('br'),
        '2. „Markierte Bereiche entfernen“ – die KI füllt die Stellen passend auf.', h('br'), 'Tipp: Schatten mitmarkieren. Rechte Maustaste radiert die Markierung.'),
      h('button', { class: 'btn danger big', id: 'rmbtn', onclick: removeObjects, html: ICON.remove + ' Markierte Bereiche entfernen' }),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: clearObj }, 'Markierung löschen')),
      checkCtl(I, 'recompute', 'Danach Freistellung neu berechnen', onI),
      section('Verfahren', [selectCtl(I, 'method', 'Methode', Object.fromEntries(methods), onI), inpaintInfo,
        h('button', { class: 'btn', onclick: openModels }, 'LaMa oder anderes Modell laden …')]),
      section('Feineinstellungen', [
        sliderCtl(I, 'grow', 'Markierung erweitern', 0, 60, 1, 0, 'px', onI, 'Fängt Kanten, Säume und Schatten mit ab'),
        sliderCtl(I, 'feather', 'Weicher Übergang', 0, 60, 1, 0, 'px', onI),
        sliderCtl(I, 'context', 'Umgebung einbeziehen (× Objektgröße)', 0.2, 4, 0.1, 1, '', onI),
        sliderCtl(I, 'min_crop', 'Mindestgröße des Ausschnitts', 128, 2048, 32, 0, 'px', onI),
        checkCtl(I, 'separate_regions', 'Getrennte Bereiche einzeln bearbeiten (schärfer)', onI),
      ]),
    ));

    // ---------------- Auswahl
    const Sl = P.sel, onS = onParam('sel');
    const engines = { msam: 'KI: MobileSAM (eingebettet)' };
    if (userModels.some((m) => m.kind === 'sam_enc') && userModels.some((m) => m.kind === 'sam_dec')) engines['user-sam'] = 'KI: eigenes SAM-Modell (Datei)';
    if (!engines[Sl.engine]) Sl.engine = 'msam';
    selInfoEl = h('div', { class: 'hint' }, 'Keine Auswahl.');
    applyBtn = h('button', { class: 'btn primary', onclick: applySelection }, 'Übernehmen (Enter)');
    discardBtn = h('button', { class: 'btn', onclick: discardSelection }, 'Verwerfen (Esc)');
    panels.append(h('div', { class: 'panel', 'data-tab': 'sel' },
      h('h2', null, 'Auswahl'),
      h('p', { class: 'hint' }, 'KI-Auswahl (S): Linksklick = gehört dazu, Rechtsklick/Alt+Klick = gehört nicht dazu, Rechteck aufziehen = Objekt im Rahmen. Lasso (L) und Zauberstab (W): Umschalt = hinzufügen, Alt = abziehen. Enter übernimmt, Esc verwirft.'),
      selectCtl(Sl, 'target', 'Was soll mit der Auswahl passieren?', { remove: 'Zum Entfernen markieren (Objekt löschen)', fg_add: 'Zum Vordergrund hinzufügen', fg_sub: 'Vom Vordergrund abziehen', fg_set: 'Als Vordergrund setzen (nur Auswahl behalten)' }, () => { updateSelectionInfo(); saveParams(); }),
      h('div', { class: 'row' }, applyBtn, discardBtn),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: invertSelection }, 'Auswahl umkehren')),
      selInfoEl,
      section('KI-Auswahl', [selectCtl(Sl, 'engine', 'Modell', engines, () => { samState.key = null; onS(); }),
        sliderCtl(Sl, 'grow', 'Auswahl erweitern / schrumpfen', -30, 30, 1, 0, 'px', onS)]),
      section('Zauberstab', [sliderCtl(Sl, 'tolerance', 'Toleranz', 0, 255, 1, 0, '', saveParams), checkCtl(Sl, 'contiguous', 'Nur zusammenhängende Bereiche', saveParams)]),
      section('Lasso', [sliderCtl(Sl, 'lasso_feather', 'Kantenweichheit', 0, 30, 0.5, 1, 'px', saveParams)]),
    ));

    // ---------------- Export
    const E = P.exp, C = P.crop, onE = onParam('exp'), onC = onParam('crop');
    const suffix = h('input', { type: 'text', value: E.suffix, onchange: () => { E.suffix = suffix.value; saveParams(); } });
    panels.append(h('div', { class: 'panel', 'data-tab': 'exp' },
      h('h2', null, 'Speichern & Export'),
      h('button', { class: 'btn primary big', onclick: saveResult, html: ICON.save + ' Ergebnis speichern' }),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: copyResult, html: ICON.copy + ' In Zwischenablage' }), h('button', { class: 'btn', onclick: () => saveMask() }, 'Nur Maske speichern')),
      section('Dateiformat', [
        selectCtl(E, 'format', 'Format', Object.fromEntries(Object.entries(FORMATS).map(([k, v]) => [k, v[2]])), onE),
        sliderCtl(E, 'quality', 'Qualität (JPEG/WebP)', 1, 100, 1, 0, '', onE),
        colorCtl(E, 'fill', 'Füllfarbe für JPEG:', onE),
        h('div', { class: 'row' }, h('label', null, 'Dateinamen-Anhang:'), suffix),
        checkCtl(E, 'save_mask', 'Maske zusätzlich speichern', onE),
      ]),
      section('Auf Motiv zuschneiden', [
        selectCtl(C, 'aspect', 'Seitenverhältnis', { free: 'Frei (enges Motiv)', original: 'Wie Originalbild', '1:1': '1:1 Quadrat', '4:3': '4:3', '3:4': '3:4 Hochformat', '3:2': '3:2', '2:3': '2:3 Hochformat', '16:9': '16:9', '9:16': '9:16 Story', '4:5': '4:5 Instagram' }, onC),
        sliderCtl(C, 'padding', 'Rand (% der Motivgröße)', 0, 100, 0.5, 1, '%', onC),
        sliderCtl(C, 'padding_px', 'Zusätzlicher Rand', 0, 1000, 1, 0, 'px', onC),
        checkCtl(C, 'align_bottom', 'Motiv unten ausrichten', onC),
        sliderCtl(C, 'alpha_threshold', 'Ab welcher Deckkraft zählt ein Pixel zum Motiv', 1, 254, 1, 0, '', onC),
      ], true, miniCheck(C, 'enabled', onC)),
      section('Größe ändern', [
        selectCtl(E, 'resize_mode', 'Modus', { none: 'Originalgröße', long: 'Längste Seite (px)', width: 'Breite (px)', height: 'Höhe (px)', scale: 'Skalierung (%)' }, onE),
        sliderCtl(E, 'resize_value', 'Wert', 1, 8192, 1, 0, '', onE),
      ]),
      section('Voreinstellungen', [
        h('p', { class: 'hint' }, 'Alle Einstellungen als Datei sichern oder laden (kompatibel mit der Desktop-Version: nur Maske/Hintergrund/Zuschnitt).'),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: savePreset }, 'Speichern …'), h('button', { class: 'btn', onclick: () => presetInput.click() }, 'Laden …')),
      ], false),
    ));
    showTab(document.querySelector('#tabs button.on') ? document.querySelector('#tabs button.on').dataset.tab : 'seg');
    updateModelInfo(); refreshVisibility(); updateButtons();
  }
  const rebuildPanels = () => { const cur = document.querySelector('#tabs button.on'); buildPanels(); if (cur) showTab(cur.dataset.tab); };
  const presetInput = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async () => {
    try {
      const d = JSON.parse(await presetInput.files[0].text());
      const fix = (o) => { if (!o) return o; const r = {}; for (const [k, v] of Object.entries(o)) r[k] = Array.isArray(v) && v.length === 3 ? '#' + v.map((x) => (+x).toString(16).padStart(2, '0')).join('') : v; return r; };
      Object.assign(P.mask, merge(IP.MASK_DEFAULTS, d.mask)); Object.assign(P.bg, merge(IP.BG_DEFAULTS, fix(d.bg)));
      Object.assign(P.crop, merge(IP.CROP_DEFAULTS, d.crop));
      if (d.inpaint) Object.assign(P.inpaint, merge(P.inpaint, d.inpaint));
      if (d.web_export) Object.assign(P.exp, merge(EXPORT_DEFAULTS, d.web_export));
      refreshControls(); scheduleRender(0); updateCrop(); saveParams();
      status('Voreinstellung geladen.');
    } catch (err) { alert('Voreinstellung ungültig: ' + err.message); }
    presetInput.value = '';
  } });
  document.body.append(presetInput);
  function savePreset() {
    const d = { mask: P.mask, bg: P.bg, crop: P.crop, inpaint: P.inpaint, web_export: P.exp };
    download(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), 'pixelklar_preset.json');
  }
  function updateModelInfo() {
    const m = getModel(P.seg.model);
    if (modelInfoEl) modelInfoEl.textContent = m ? (m.desc || '') + (m.file ? ' · aus Datei geladen' : ' · eingebettet, offline') : 'Kein Modell.';
  }
  function refreshVisibility() {
    const B = P.bg, M = P.mask;
    document.querySelectorAll('[data-bg]').forEach((el) => { el.style.display = el.dataset.bg === B.mode ? '' : 'none'; });
    document.querySelectorAll('[data-bgadj]').forEach((el) => { el.style.display = ['blur', 'grayscale', 'original', 'image'].includes(B.mode) ? '' : 'none'; });
    enable(M, 'edge_radius', M.edge_refine); enable(M, 'edge_eps', M.edge_refine); enable(M, 'threshold', M.binarize);
    enable(B, 'gradient_angle', B.gradient_type === 'linear');
    enable(P.exp, 'quality', P.exp.format !== 'png'); enable(P.exp, 'fill', P.exp.format === 'jpeg');
    enable(P.exp, 'resize_value', P.exp.resize_mode !== 'none');
    const classic = P.inpaint.method === 'classic';
    for (const k of ['context', 'min_crop', 'feather']) enable(P.inpaint, k, !classic);
    if (inpaintInfo) {
      const m = getModel(P.inpaint.method);
      inpaintInfo.textContent = classic ? 'Ohne KI: gut für Kratzer, Staub, dünne Linien und kleine Flecken.' : m ? (m.desc || '') + (m.io === 'lama' ? ' LaMa: beste Qualität bei großen Flächen.' : '') : '';
    }
  }
  function updateSelectionInfo(text) {
    if (!selInfoEl) return;
    const tgt = { remove: 'Zum Entfernen markieren', fg_add: 'Zum Vordergrund hinzufügen', fg_sub: 'Vom Vordergrund abziehen', fg_set: 'Als Vordergrund setzen' }[P.sel.target];
    if (selection) {
      let n = 0;
      for (let i = 0; i < selection.length; i++) if (selection[i] > 127) n++;
      selInfoEl.textContent = (text ? text + ' ' : '') + `Auswahl: ${((n * 100) / selection.length).toFixed(1)} % des Bildes. Enter → ${tgt}.`;
      status(`Auswahl bereit – Enter: ${tgt}, Esc: verwerfen`, 8000);
    } else selInfoEl.textContent = text ? text + ' Nichts erkannt – anders klicken oder Rechteck ziehen.' : 'Keine Auswahl.';
    if (applyBtn) { applyBtn.disabled = !selection; discardBtn.disabled = !selection && !sam.points.length && !sam.box; }
  }
  function updateButtons() {
    const has = !!doc, idle = !busy.active;
    const set = (id, on) => { const el = document.getElementById(id); if (el) el.disabled = !on; };
    set('runbtn', has && idle); set('rmbtn', has && idle); set('b-run', has && idle); set('b-rm', has && idle);
    set('b-save', has); set('b-copy', has);
    set('b-undo', has && doc.undoStack.length > 0); set('b-redo', has && doc.redoStack.length > 0);
    const u = $('#b-undo'), r = $('#b-redo');
    if (u) u.title = has && doc.undoStack.length ? 'Rückgängig: ' + doc.undoStack[doc.undoStack.length - 1].label + ' (Strg+Z)' : 'Rückgängig (Strg+Z)';
    if (r) r.title = has && doc.redoStack.length ? 'Wiederholen: ' + doc.redoStack[doc.redoStack.length - 1].label + ' (Strg+Y)' : 'Wiederholen (Strg+Y)';
    document.title = (doc ? doc.name + (doc.dirty ? ' • ' : ' – ') : '') + 'PixelKlar – KI-Freisteller & Objektentferner';
  }

  // ======================================================================= Kopfzeile & Werkzeugleiste
  const fileInput = h('input', { type: 'file', id: 'file-open', accept: 'image/*', hidden: true, onchange: () => { openFile(fileInput.files[0]); fileInput.value = ''; } });
  document.body.append(fileInput);
  function buildChrome() {
    const B = (id, icon, label, onclick, title, cls) => h('button', { class: 'btn ' + (cls || '') + (label ? '' : ' icon'), id, title, onclick, html: ICON[icon] + (label ? ' <span class="lbl">' + label + '</span>' : '') });
    const seg = h('div', { class: 'seg', id: 'viewseg' }, [['result', 'Ergebnis', '1'], ['original', 'Original', '2'], ['compare', 'Vergleich', '3'], ['mask', 'Maske', '4'], ['overlay', 'Überlagerung', '5']]
      .map(([m, t, k]) => h('button', { 'data-mode': m, title: `Ansicht: ${t} (${k})`, class: m === view.mode ? 'on' : '', onclick: () => setView(m) }, t)));
    $('#topbar').append(
      h('div', { class: 'brand', html: ICON.magic + ' PixelKlar' }),
      B('b-open', 'open', 'Öffnen', () => fileInput.click(), 'Bild öffnen (Strg+O)', 'collapse'),
      B('b-save', 'save', 'Speichern', saveResult, 'Ergebnis speichern (Strg+S)', 'collapse'),
      B('b-copy', 'copy', '', copyResult, 'Ergebnis kopieren (Strg+Umschalt+C)'),
      h('div', { class: 'sep' }),
      B('b-undo', 'undo', '', undo, 'Rückgängig (Strg+Z)'), B('b-redo', 'redo', '', redo, 'Wiederholen (Strg+Y)'),
      h('div', { class: 'sep' }),
      B('b-run', 'magic', 'Hintergrund entfernen', runSegmentation, 'KI-Freistellung (Strg+R)'),
      B('b-rm', 'remove', 'Objekte entfernen', removeObjects, 'Markierte Bereiche entfernen (Strg+E)'),
      h('div', { class: 'sep' }), seg, h('div', { class: 'sep' }),
      B('b-zout', 'zout', '', () => setZoom(view.zoom * 0.8), 'Verkleinern (Strg+−)'),
      B('b-fit', 'fit', '', fit, 'Einpassen (Strg+0)'),
      B('b-zin', 'zin', '', () => setZoom(view.zoom * 1.25), 'Vergrößern (Strg++)'),
      h('div', { class: 'spacer' }),
      B('b-batch', 'batch', 'Stapel', openBatch, 'Stapelverarbeitung', 'collapse'),
      B('b-models', 'models', '', openModels, 'Modelle'),
      B('b-settings', 'gear', '', openSettings, 'Einstellungen'),
      B('b-help', 'help', '', openHelp, 'Hilfe & Tastenkürzel (F1)'),
    );
    const bsize = h('input', { type: 'range', id: 'bsize', min: 1, max: 500, value: P.brush.size, oninput: () => setBrushSize(+bsize.value) });
    const bsizen = h('input', { type: 'number', id: 'bsizen', min: 1, max: 500, value: P.brush.size, onchange: () => setBrushSize(+bsizen.value) });
    const hard = h('input', { type: 'number', id: 'bhard', min: 0, max: 100, value: Math.round(P.brush.hardness * 100), onchange: () => { P.brush.hardness = clamp(+hard.value, 0, 100) / 100; } });
    const str = h('input', { type: 'number', id: 'bstr', min: 1, max: 100, value: Math.round(P.brush.strength * 100), onchange: () => { P.brush.strength = clamp(+str.value, 1, 100) / 100; } });
    $('#optbar').append(h('span', null, 'Pinselgröße'), bsize, bsizen, h('span', null, 'px · Härte'), hard, h('span', null, '% · Stärke'), str, h('span', null, '%'), h('div', { class: 'sep' }), h('span', { id: 'toolhint' }));
    for (const t of TOOLS) {
      if (!t) { $('#tools').append(h('hr')); continue; }
      $('#tools').append(h('button', { 'data-tool': t[0], title: `${t[1]} (${t[3]}) – ${t[4]}`, onclick: () => setTool(t[0]), html: ICON[t[2]] }));
    }
    $('#engine').textContent = 'Offline · WebAssembly';
  }

  // ======================================================================= Tastatur, Einfügen, Drag & Drop
  function setHardness(v) { P.brush.hardness = clamp(v, 0, 1); $('#bhard').value = Math.round(P.brush.hardness * 100); }
  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' && !['range', 'checkbox', 'color'].includes(e.target.type) || tag === 'textarea' || tag === 'select';
    if ($('#modal').classList.contains('show')) { if (e.key === 'Escape') closeModal(); return; }
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl) {
      const map = {
        o: () => fileInput.click(), s: saveResult, z: () => (e.shiftKey ? redo() : undo()), y: redo, r: runSegmentation, e: removeObjects,
        0: fit, 1: () => setZoom(1), '+': () => setZoom(view.zoom * 1.25), '=': () => setZoom(view.zoom * 1.25), '-': () => setZoom(view.zoom * 0.8),
      };
      if (k === 'c' && e.shiftKey) { e.preventDefault(); copyResult(); return; }
      if (map[k] && !(typing && ['z', 'y'].includes(k))) { e.preventDefault(); map[k](); }
      return;
    }
    if (typing) return;
    if (e.key === ' ') { spaceDown = true; updateCursor(); e.preventDefault(); return; }
    if (e.key === 'Enter') { applySelection(); return; }
    if (e.key === 'Escape') { discardSelection(); return; }
    if (e.key === 'F1') { e.preventDefault(); openHelp(); return; }
    if (e.key === '[' || e.key === '{') { if (e.shiftKey) setHardness(P.brush.hardness - 0.1); else setBrushSize(P.brush.size - Math.max(1, Math.round(P.brush.size * 0.15))); return; }
    if (e.key === ']' || e.key === '}') { if (e.shiftKey) setHardness(P.brush.hardness + 0.1); else setBrushSize(P.brush.size + Math.max(1, Math.round(P.brush.size * 0.15))); return; }
    const views = { 1: 'result', 2: 'original', 3: 'compare', 4: 'mask', 5: 'overlay' };
    if (views[e.key]) { setView(views[e.key]); return; }
    const tools = { h: 'pan', b: 'keep', e: 'drop', r: 'restore', o: e.shiftKey ? 'obj_erase' : 'obj', s: 'sam', l: 'lasso', w: 'wand' };
    if (tools[k] && !e.altKey) setTool(tools[k]);
  });
  document.addEventListener('keyup', (e) => { if (e.key === ' ') { spaceDown = false; updateCursor(); } });
  document.addEventListener('paste', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    const item = [...(e.clipboardData ? e.clipboardData.items : [])].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); const f = item.getAsFile(); openFile(new File([f], 'eingefuegt.png', { type: f.type })); }
  });
  const stage = $('#stage');
  stage.addEventListener('dragover', (e) => { e.preventDefault(); });
  stage.addEventListener('drop', (e) => {
    e.preventDefault();
    const files = [...e.dataTransfer.files];
    const onnx = files.filter((f) => /\.onnx$/i.test(f.name));
    if (onnx.length) addUserModels(onnx);
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (imgs.length === 1) openFile(imgs[0]);
    else if (imgs.length > 1) { openBatch(); status('Für mehrere Bilder: Bilder in das Feld der Stapelverarbeitung ziehen.'); }
  });

  // ======================================================================= Start
  buildChrome();
  buildPanels();
  setTool('pan');
  zoomChanged();
  requestDraw();
  // Testschnittstelle (für automatisierte Prüfungen)
  window.PixelKlar = {
    get doc() { return doc; }, get cache() { return cache; }, get selection() { return selection; }, P, AI, view, sam,
    openFile, runSegmentation, removeObjects, applySelection, discardSelection, setTool, setView, undo, redo, renderNow,
    samPredict, prepareSam, exportBlob, fit, busy, addUserModels, openBatch, openModels, openHelp, openSettings, makeZip,
    get timings() { return R.lastTimings; },
    rerender: () => new Promise((res) => { R.waiters.push(res); startRender(); }),
  };
})();
