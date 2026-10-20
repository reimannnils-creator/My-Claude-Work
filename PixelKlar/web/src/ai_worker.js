/* PixelKlar – KI-Worker: ONNX Runtime (WebAssembly) lädt Modelle und führt sie aus.
 * Läuft als klassischer Blob-Worker. Der Quelltext von ONNX Runtime (klassisches Skript) wird beim Start
 * direkt vor diesen Code gesetzt – so muss nichts nachgeladen werden (Safari/iPad blockiert das bei
 * lokal geöffneten Dateien mit „Load failed“ bzw. „Cross-origin script load denied“). */
'use strict';
let rt = null; // ONNX Runtime (globales „ort“ gehört dem geladenen Skript)
const sessions = new Map();

const blobUrl = (src) => URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));

async function handle(m) {
  if (m.type === 'init') {
    // Klassisches Skript statt ES-Modul: Safari/iPad verbietet bei lokal geöffneten Dateien das
    // Nachladen von Modulen („Cross-origin script load denied“). Die WASM-Datei wird nicht geladen,
    // sondern direkt aus den mitgegebenen Bytes beantwortet.
    const wasmBytes = m.wasm;
    const realFetch = self.fetch ? self.fetch.bind(self) : null;
    self.fetch = (input, opts) => {
      const url = String((input && input.url) || input);
      if (/\.wasm(\?|#|$)/.test(url)) {
        return Promise.resolve(new Response(wasmBytes.slice(0), { headers: { 'Content-Type': 'application/wasm' } }));
      }
      return realFetch(input, opts);
    };
    rt = self.ort;
    if (!rt && m.ort) { importScripts(blobUrl(m.ort)); rt = self.ort; }
    if (!rt) throw new Error('Die KI-Laufzeit ist nicht im Hintergrundprozess angekommen.');
    rt.env.wasm.numThreads = 1;
    rt.env.wasm.proxy = false;
    rt.env.wasm.wasmPaths = 'https://pixelklar.invalid/';
    rt.env.logLevel = 'error';
    return { ok: true };
  }
  if (m.type === 'load') {
    if (sessions.has(m.key)) return { ok: true, inputs: sessions.get(m.key).inputNames, outputs: sessions.get(m.key).outputNames };
    const s = await rt.InferenceSession.create(new Uint8Array(m.bytes), { graphOptimizationLevel: 'all' });
    sessions.set(m.key, s);
    const meta = {};
    try {
      for (const name of s.inputNames) {
        const md = s.inputMetadata && (Array.isArray(s.inputMetadata) ? s.inputMetadata.find((x) => x.name === name) : s.inputMetadata[name]);
        if (md && md.shape) meta[name] = md.shape;
      }
    } catch (_) { /* Metadaten optional */ }
    return { ok: true, inputs: s.inputNames, outputs: s.outputNames, shapes: meta };
  }
  if (m.type === 'unload') {
    const s = sessions.get(m.key);
    if (s) { try { await s.release(); } catch (_) { /* egal */ } sessions.delete(m.key); }
    return { ok: true };
  }
  if (m.type === 'run') {
    const s = sessions.get(m.key);
    if (!s) throw new Error('Modell nicht geladen: ' + m.key);
    const feeds = {};
    for (const [k, v] of Object.entries(m.feeds)) feeds[k] = new rt.Tensor(v.type, v.data, v.dims);
    const want = m.outputs && m.outputs.length ? m.outputs : [s.outputNames[0]];
    const res = await s.run(feeds, want);
    const out = {}, transfer = [];
    for (const name of want) {
      const t = res[name];
      out[name] = { data: t.data, dims: t.dims, type: t.type };
      transfer.push(t.data.buffer);
    }
    return { ok: true, out, transfer };
  }
  throw new Error('Unbekannter Auftrag: ' + m.type);
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    const r = await handle(m);
    const transfer = r.transfer || [];
    delete r.transfer;
    self.postMessage({ id: m.id, ...r }, transfer);
  } catch (err) {
    // ONNX Runtime meldet interne Abbrüche (meist Speichermangel) nur als Zahl
    let msg = typeof err === 'number' || /^\d+$/.test(String(err))
      ? 'Interner Abbruch der KI-Laufzeit – vermutlich reicht der Arbeitsspeicher nicht. Bitte ein kleineres Foto verwenden.'
      : String((err && err.message) || err);
    const step = { init: 'KI starten', load: 'KI-Modell „' + m.key + '“ laden', run: 'KI-Berechnung „' + m.key + '“' }[m.type] || m.type;
    self.postMessage({ id: m.id, error: step + ': ' + msg });
  }
};
