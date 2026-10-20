/* PixelKlar Touch – supereinfache Oberfläche für Tablets und Handys.
 * Ein Foto wählen, „Hintergrund weg“ oder „Objekt weg“, mit dem Finger nachbessern, speichern.
 * Bildverarbeitung: imgproc.js (IP); KI: ai_worker.js; Vorschau: render_worker.js. */
'use strict';
(function () {
  const $ = (s) => document.querySelector(s);
  const clamp = IP.clamp;
  const COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const MAX_SIDE = COARSE || (navigator.deviceMemory && navigator.deviceMemory <= 4) ? 2048 : 3072;
  const claudeDownloads = window.claude && window.claude.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  // ===================================================================== Meldungen
  let toastTimer = 0;
  function toast(text, ms = 3500) {
    const t = $('#toast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  const busy = {
    depth: 0,
    show(title, text) { this.depth++; $('#busy-title').textContent = title; $('#busy-text').textContent = text || ''; $('#busy-prog').hidden = true; $('#busy').hidden = false; },
    text(text) { $('#busy-text').textContent = text; },
    progress(frac) { $('#busy-prog').hidden = frac == null; if (frac != null) $('#busy-prog div').style.width = Math.round(frac * 100) + '%'; },
    hide() { this.depth = Math.max(0, this.depth - 1); if (!this.depth) $('#busy').hidden = true; },
    get active() { return this.depth > 0; },
  };
  /** Dialog im Seitenstil (alert/confirm funktionieren nicht überall). Rückgabe: Index des Knopfs. */
  function dialog(title, text, buttons = [{ label: 'OK', cls: 'primary' }]) {
    return new Promise((resolve) => {
      const card = $('#dialog-card');
      card.innerHTML = '';
      const h2 = document.createElement('h2'); h2.textContent = title; card.append(h2);
      if (text) { const p = document.createElement('p'); p.textContent = text; card.append(p); }
      const row = document.createElement('div'); row.className = 'cardbtns';
      buttons.forEach((b, i) => {
        const el = document.createElement('button');
        el.className = 'btn ' + (b.cls || '');
        el.innerHTML = (b.icon || '') + '<span></span>';
        el.lastChild.textContent = b.label;
        el.onclick = () => { $('#dialog').hidden = true; resolve(i); };
        row.append(el);
      });
      card.append(row);
      $('#dialog').hidden = false;
    });
  }
  const showError = (what, err) => { console.error(err); return dialog(what, (err && err.message) || String(err)); };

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
  const view = { zoom: 1, ox: 0, oy: 0, fitted: false };
  const L = {}; // orig, result, obj
  let cache = null, ring = null;
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function layerFrom(rgba, w, h) { const c = mkCanvas(w, h); c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0); return c; }
  function setupLayers() {
    L.orig = layerFrom(doc.work, doc.w, doc.h);
    L.result = null; L.before = null;
    L.objBuf = new Uint8ClampedArray(doc.w * doc.h * 4);
    for (let j = 0; j < L.objBuf.length; j += 4) { L.objBuf[j] = 255; L.objBuf[j + 1] = 60; L.objBuf[j + 2] = 70; }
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
  let checker = null;
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
    if (doc && !view.moved) fit(); else draw();
  }
  new ResizeObserver(resize).observe($('#stage'));
  const cw = () => canvas.width / (window.devicePixelRatio || 1), ch = () => canvas.height / (window.devicePixelRatio || 1);
  function fit() {
    if (!doc) return;
    const m = 16;
    view.zoom = Math.min((cw() - 2 * m) / doc.w, (ch() - 2 * m) / doc.h, 3);
    if (!(view.zoom > 0)) view.zoom = 0.1;
    view.ox = (cw() - doc.w * view.zoom) / 2; view.oy = (ch() - doc.h * view.zoom) / 2;
    view.moved = false;
    draw();
  }
  let drawQueued = false;
  function draw() { if (!drawQueued) { drawQueued = true; requestAnimationFrame(paint); } }
  function paint() {
    drawQueued = false;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#101318'; ctx.fillRect(0, 0, cw(), ch());
    if (!doc) return;
    const x = view.ox, y = view.oy, w = doc.w * view.zoom, h = doc.h * view.zoom;
    ctx.imageSmoothingEnabled = view.zoom < 2; ctx.imageSmoothingQuality = 'high';
    const showResult = S.mode === 'bg' && !S.before && L.result && doc.raw;
    if (showResult) {
      if (!checker) {
        const c = mkCanvas(20, 20), g = c.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, 20, 20); g.fillStyle = '#c9cdd5'; g.fillRect(0, 0, 10, 10); g.fillRect(10, 10, 10, 10);
        checker = ctx.createPattern(c, 'repeat');
      }
      ctx.fillStyle = checker; ctx.fillRect(x, y, w, h);
      ctx.drawImage(L.result, x, y, w, h);
    } else {
      if (S.before && !L.before) L.before = layerFrom(doc.original, doc.w, doc.h);
      ctx.drawImage(S.before ? L.before : L.orig, x, y, w, h);
    }
    if (S.mode === 'obj' && !S.before) ctx.drawImage(L.obj, x, y, w, h);
    if (ring) {
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(ring[0], ring[1], S.size, 0, 7); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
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
      toast('Fertig! Fehler mit dem Finger nachbessern – oder direkt speichern.', 5000);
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
      L.orig = layerFrom(d.work, w, h); updateObjLayer(); sam.key = null;
      toast('Weg ist es! Rückgängig oben mit dem Pfeil.');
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
    fit(); updateUI();
    const choice = await dialog('Was möchtest du machen?', '', [
      { label: 'Hintergrund entfernen', cls: 'primary', icon: ICON_PERSON },
      { label: 'Objekt entfernen', icon: ICON_OBJ },
    ]);
    setMode(choice === 1 ? 'obj' : 'bg');
  }
  const ICON_PERSON = '<svg viewBox="0 0 64 64"><circle cx="26" cy="20" r="11" fill="currentColor"/><path d="M5 60c0-24 42-24 42 0z" fill="currentColor"/></svg>';
  const ICON_OBJ = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5"><rect x="6" y="10" width="52" height="44" rx="5"/><circle cx="32" cy="32" r="11" fill="#ff5b5b" stroke="none"/></svg>';

  // ===================================================================== Modi & Bedienfelder
  async function setMode(m) {
    S.mode = m;
    $('#m-bg').classList.toggle('on', m === 'bg');
    $('#m-obj').classList.toggle('on', m === 'obj');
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
    { id: 'transparent', label: 'Durchsichtig', css: '', cls: 'checker' },
    { id: '#ffffff', label: 'Weiß' }, { id: '#000000', label: 'Schwarz' }, { id: '#8a8f99', label: 'Grau' },
    { id: '#cfe4ff', label: 'Hellblau' }, { id: '#2f6fe0', label: 'Blau' }, { id: '#1fa35a', label: 'Grün' },
    { id: '#ffe08a', label: 'Gelb' }, { id: '#ffc7d6', label: 'Rosa' },
    { id: 'blur', label: 'Unscharf', css: 'radial-gradient(circle at 35% 40%, #9bb3c9, #4b5a6b 70%)' },
  ];
  function btn(html, onclick, extra = '') { const b = document.createElement('button'); b.className = 'btn ' + extra; b.innerHTML = html; b.onclick = onclick; return b; }
  const I = {
    move: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M32 6v52M6 32h52M24 14l8-8 8 8M24 50l8 8 8-8M14 24l-8 8 8 8M50 24l8 8-8 8"/></svg>',
    keep: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M44 8 22 34"/><path d="M22 32c-10 0-12 10-16 18 10 0 22-4 22-12z" fill="currentColor" stroke="none"/><circle cx="50" cy="50" r="12" fill="#46d17f" stroke="none"/><path d="M44 50h12M50 44v12" stroke="#101318" stroke-width="4"/></svg>',
    drop: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M44 8 22 34"/><path d="M22 32c-10 0-12 10-16 18 10 0 22-4 22-12z" fill="currentColor" stroke="none"/><circle cx="50" cy="50" r="12" fill="#ff5b5b" stroke="none"/><path d="M44 50h12" stroke="#101318" stroke-width="4"/></svg>',
    tap: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M26 34V12a5 5 0 0 1 10 0v18l12 3c4 1 6 5 5 9l-3 14H28L16 40c-2-3 1-7 5-6z"/><path d="M14 10a14 14 0 0 1 24-6" opacity=".6"/></svg>',
    paint: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M44 8 22 34"/><path d="M22 32c-10 0-12 10-16 18 10 0 22-4 22-12z" fill="#ff5b5b" stroke="none"/></svg>',
    erase: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"><path d="M10 40 34 14l20 16-22 24H20z"/><path d="M22 28l20 18"/></svg>',
    wand: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M10 54 38 26"/><path d="M46 6v8M46 22v8M36 18h6M50 18h8" stroke="#ffc94a"/></svg>',
  };
  function sizeRow() {
    const box = document.createElement('div'); box.className = 'sizebox';
    const lab = document.createElement('span'); lab.className = 'label'; lab.textContent = 'Pinsel';
    const small = document.createElement('span'); small.className = 'dot'; small.style.width = small.style.height = '10px';
    const big = document.createElement('span'); big.className = 'dot'; big.style.width = big.style.height = '26px';
    const r = document.createElement('input'); r.type = 'range'; r.min = 8; r.max = 120; r.value = S.size; r.id = 'size-' + Math.random().toString(36).slice(2, 7);
    r.setAttribute('aria-label', 'Pinselgröße');
    r.oninput = () => { S.size = +r.value; document.querySelectorAll('.sizebox input').forEach((x) => { x.value = S.size; }); };
    box.append(lab, small, r, big);
    return box;
  }
  function buildPanels() {
    // ---- Hintergrund
    const pb = $('#panel-bg'); pb.innerHTML = ''; pb.style.cssText = 'display:flex;flex-direction:column;gap:10px';
    const sw = document.createElement('div'); sw.className = 'row scroll swatches';
    const lab = document.createElement('span'); lab.className = 'label'; lab.textContent = 'Hintergrund';
    sw.append(lab);
    for (const s of SWATCHES) {
      const b = document.createElement('button');
      b.className = 'swatch'; b.dataset.bg = s.id;
      const chip = document.createElement('span'); chip.className = 'chip ' + (s.cls || '');
      if (!s.cls) chip.style.background = s.css || s.id;
      const small = document.createElement('small'); small.textContent = s.label;
      b.append(chip, small);
      b.onclick = () => setBackground(s.id);
      sw.append(b);
    }
    const pick = document.createElement('label'); pick.className = 'swatch';
    const chip = document.createElement('span'); chip.className = 'chip';
    chip.style.background = 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)';
    const ci = document.createElement('input'); ci.type = 'color'; ci.id = 'own-color'; ci.setAttribute('aria-label', 'Eigene Farbe');
    ci.oninput = () => setBackground(ci.value);
    chip.append(ci);
    const small = document.createElement('small'); small.textContent = 'Eigene';
    pick.append(chip, small);
    sw.append(pick);
    pb.append(sw);
    const tools = document.createElement('div'); tools.className = 'row scroll';
    tools.append(
      toolBtn('bg', 'move', I.move + '<span class="lbl-wide">Verschieben</span>'),
      toolBtn('bg', 'keep', I.keep + 'Zurückholen'),
      toolBtn('bg', 'drop', I.drop + 'Wegradieren'));
    pb.append(tools, sizeRow());
    // ---- Objekt
    const po = $('#panel-obj'); po.innerHTML = ''; po.style.cssText = 'display:flex;flex-direction:column;gap:10px';
    const t2 = document.createElement('div'); t2.className = 'row scroll';
    t2.append(
      toolBtn('obj', 'tap', I.tap + 'Antippen'),
      toolBtn('obj', 'paint', I.paint + 'Übermalen'),
      toolBtn('obj', 'erase', I.erase + '<span class="lbl-wide">Radieren</span>'),
      toolBtn('obj', 'move', I.move + '<span class="lbl-wide">Verschieben</span>'));
    const t3 = document.createElement('div'); t3.className = 'row';
    const clr = btn('Markierung löschen', () => { if (!doc) return; doc.begin('Markierung gelöscht', 'obj'); doc.obj.fill(0); updateObjLayer(); updateUI(); });
    clr.id = 'b-clear';
    const go = btn(I.wand + 'Wegmachen', removeObjects, 'danger'); go.id = 'b-remove'; go.style.flex = '1';
    t3.append(clr, go);
    po.append(t2, sizeRow(), t3);
  }
  function toolBtn(mode, t, html) {
    const b = btn(html, () => {
      if (mode === 'bg') S.bgTool = t; else S.objTool = t;
      updateUI();
      if (mode === 'obj' && t === 'tap') prepareSam().catch((err) => showError('Die KI-Auswahl ließ sich nicht starten', err));
    });
    b.dataset.tool = mode + ':' + t;
    return b;
  }
  function setBackground(id) {
    if (id === 'transparent') S.bg.mode = 'transparent';
    else if (id === 'blur') S.bg.mode = 'blur';
    else { S.bg.mode = 'color'; S.bg.color = id; }
    updateUI(); scheduleRender(0);
  }
  function hint(text) { const el = $('#hintpill'); el.textContent = text || ''; el.hidden = !text; }
  function updateUI() {
    const has = !!doc;
    for (const id of ['b-new', 'b-undo', 'b-before', 'b-save']) $('#' + id).hidden = !has;
    $('#dock').hidden = !has;
    $('#b-undo').disabled = !has || !doc.undoStack.length;
    const cur = S.bg.mode === 'color' ? S.bg.color : S.bg.mode;
    document.querySelectorAll('.swatch[data-bg]').forEach((b) => b.classList.toggle('on', b.dataset.bg === cur));
    document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === 'bg:' + S.bgTool || b.dataset.tool === 'obj:' + S.objTool));
    const brush = S.mode === 'bg' ? S.bgTool !== 'move' : ['paint', 'erase'].includes(S.objTool);
    document.querySelectorAll('.sizebox').forEach((b) => { b.hidden = !brush; });
    if (has) {
      let marked = false;
      for (let i = 0; i < doc.obj.length; i += 7) if (doc.obj[i]) { marked = true; break; }
      const rm = $('#b-remove'); if (rm) rm.disabled = !marked;
      const cl = $('#b-clear'); if (cl) cl.disabled = !marked;
    }
    if (!has) hint('');
    else if (S.mode === 'bg') hint(!doc.raw ? '' : { move: 'Zwei Finger: zoomen und verschieben', keep: 'Mit dem Finger über Stellen malen, die bleiben sollen', drop: 'Mit dem Finger über Reste malen, die weg sollen' }[S.bgTool]);
    else hint({ tap: 'Tippe auf das, was verschwinden soll', paint: 'Male mit dem Finger über das, was weg soll', erase: 'Über die rote Markierung malen, um sie zu löschen', move: 'Zwei Finger: zoomen und verschieben' }[S.objTool]);
    draw();
  }

  // ===================================================================== Gesten
  const pts = new Map();
  let gesture = null; // {type:'paint'|'pan'|'pinch'|'tap'|'none', ...}
  let lastTap = 0;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const toImg = (p) => [(p[0] - view.ox) / view.zoom, (p[1] - view.oy) / view.zoom];
  function activeTool() { return S.mode === 'bg' ? (doc && doc.raw ? S.bgTool : 'move') : S.objTool; }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (!doc || busy.active) return;
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, pos(e));
    if (pts.size === 2) {
      if (gesture && gesture.type === 'paint') { doc.undo(); afterUndo(true); }
      const [a, b] = [...pts.values()];
      gesture = { type: 'pinch', d0: Math.hypot(a[0] - b[0], a[1] - b[1]), c0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], z0: view.zoom, ox0: view.ox, oy0: view.oy };
      ring = null; return;
    }
    if (pts.size > 2) return;
    const p = pos(e), tool = e.button === 1 || e.button === 2 ? 'move' : activeTool();
    if (tool === 'move') gesture = { type: 'pan', p0: p, ox0: view.ox, oy0: view.oy };
    else if (tool === 'tap') gesture = { type: 'tap', p0: p, t0: performance.now() };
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
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const z = clamp(gesture.z0 * d / Math.max(1, gesture.d0), 0.05, 20);
      const ix = (gesture.c0[0] - gesture.ox0) / gesture.z0, iy = (gesture.c0[1] - gesture.oy0) / gesture.z0;
      view.zoom = z; view.ox = c[0] - ix * z; view.oy = c[1] - iy * z; view.moved = true;
      draw();
    } else if (gesture.type === 'pan') {
      const p = pos(e);
      view.ox = gesture.ox0 + p[0] - gesture.p0[0]; view.oy = gesture.oy0 + p[1] - gesture.p0[1]; view.moved = true;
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
    if (gesture.type === 'pinch') { if (pts.size < 2) gesture = { type: 'none' }; return; }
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
      if (Math.hypot(p[0] - g.p0[0], p[1] - g.p0[1]) < 8) { if (now - lastTap < 320) fit(); lastTap = now; }
    }
    draw();
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pts.size) { ring = null; draw(); } });
  canvas.addEventListener('wheel', (e) => {
    if (!doc) return;
    e.preventDefault();
    const p = pos(e), z = clamp(view.zoom * Math.pow(1.0015, -e.deltaY), 0.05, 20);
    const ix = (p[0] - view.ox) / view.zoom, iy = (p[1] - view.oy) / view.zoom;
    view.zoom = z; view.ox = p[0] - ix * z; view.oy = p[1] - iy * z; view.moved = true; draw();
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
    L.orig = layerFrom(doc.work, doc.w, doc.h);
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
      try { await dl.save({ filename: name, data: blob }); toast('Gespeichert'); doc.dirty = false; return; }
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
    const card = $('#dialog-card'); card.innerHTML = '';
    const h2 = document.createElement('h2'); h2.textContent = 'Bild speichern';
    const prevBlob = (S.mode === 'bg' && opts.cut) ? opts.cut.blob : opts.whole.blob;
    const img = document.createElement('img'); img.className = 'savepreview'; img.src = URL.createObjectURL(prevBlob); img.alt = 'Vorschau';
    if (S.mode === 'bg' && S.bg.mode === 'transparent') img.classList.add('checker');
    const p = document.createElement('p'); p.textContent = 'Tipp: Du kannst das Bild auch gedrückt halten und „Bild sichern“ wählen.';
    const row = document.createElement('div'); row.className = 'cardbtns';
    const close = () => { $('#dialog').hidden = true; URL.revokeObjectURL(img.src); };
    if (opts.cut) row.append(btn(ICON_PERSON + (S.bg.mode === 'transparent' ? 'Freigestellt (PNG)' : 'Freigestellt (JPG)'), () => { close(); deliver(opts.cut); }, 'primary'));
    row.append(btn('Ganzes Foto (JPG)', () => { close(); deliver(opts.whole); }, opts.cut ? '' : 'primary'));
    row.append(btn('Abbrechen', close));
    card.append(h2, img, p, row);
    $('#dialog').hidden = false;
  }

  // ===================================================================== Kopfleiste
  $('#b-pick').onclick = () => $('#file').click();
  $('#b-new').onclick = async () => {
    if (doc && doc.dirty) {
      const c = await dialog('Neues Foto öffnen?', 'Das aktuelle Bild ist noch nicht gespeichert.', [{ label: 'Anderes Foto wählen', cls: 'primary' }, { label: 'Abbrechen' }]);
      if (c !== 0) return;
    }
    $('#file').click();
  };
  $('#file').onchange = () => { const f = $('#file').files[0]; $('#file').value = ''; openFile(f); };
  $('#b-undo').onclick = () => { if (doc && doc.undo() !== null) afterUndo(false); };
  $('#b-save').onclick = openSave;
  const before = $('#b-before');
  const setBefore = (v) => { S.before = v; $('#beforelab').hidden = !v; draw(); };
  before.addEventListener('pointerdown', (e) => { e.preventDefault(); setBefore(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) before.addEventListener(ev, () => setBefore(false));
  before.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') setBefore(true); });
  before.addEventListener('keyup', () => setBefore(false));
  $('#m-bg').onclick = () => setMode('bg');
  $('#m-obj').onclick = () => setMode('obj');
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
    const card = $('#dialog-card'); card.innerHTML = '';
    const h2 = document.createElement('h2'); h2.textContent = 'Selbsttest';
    const ul = document.createElement('ul'); ul.className = 'checklist';
    const row = document.createElement('div'); row.className = 'cardbtns';
    const close = btn('Schließen', () => { $('#dialog').hidden = true; });
    row.append(close);
    card.append(h2, ul, row);
    $('#dialog').hidden = false;
    const ua = document.createElement('li'); ua.innerHTML = '<span class="st">ℹ</span><span>Browser<small></small></span>';
    ua.querySelector('small').textContent = navigator.userAgent + ' · ' + location.protocol;
    ul.append(ua);
    const step = async (label, fn) => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="st">…</span><span></span>';
      li.lastChild.textContent = label;
      ul.append(li);
      const t0 = performance.now();
      try {
        const info = await fn();
        li.firstChild.textContent = '✓'; li.firstChild.className = 'st ok';
        const sm = document.createElement('small'); sm.textContent = (info ? info + ' · ' : '') + Math.round(performance.now() - t0) + ' ms'; li.lastChild.append(sm);
        return true;
      } catch (err) {
        li.firstChild.textContent = '✗'; li.firstChild.className = 'st bad';
        const sm = document.createElement('small'); sm.textContent = (err && err.message) || String(err); li.lastChild.append(sm);
        return false;
      }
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
    const done = document.createElement('p');
    done.textContent = ok ? 'Alles in Ordnung – die KI funktioniert auf diesem Gerät.' : 'Ein Schritt ist fehlgeschlagen. Bitte mache ein Bildschirmfoto davon.';
    card.insertBefore(done, row);
  }
  $('#b-selftest').onclick = selfTest;

  buildPanels();
  updateUI();
  window.PixelKlarTouch = { get doc() { return doc; }, get cache() { return cache; }, S, view, busy, openFile, setMode, removeObjects, tapObject, renderNow, makeBlob, setBackground, fit, selfTest };
})();
