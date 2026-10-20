/* PixelKlar – KI-Worker: ONNX Runtime (WebAssembly) lädt Modelle und führt sie aus.
 * Läuft als klassischer Blob-Worker; ONNX Runtime wird per dynamischem Import aus einem Blob geladen,
 * damit alles auch aus einer lokalen Datei (file://) ohne Server funktioniert. */
'use strict';
let ort = null;
const sessions = new Map();

const blobUrl = (src) => URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));

async function handle(m) {
  if (m.type === 'init') {
    // Bevorzugt aus Blob (funktioniert auch als lokale Datei); auf Webseiten mit strenger
    // Sicherheitsrichtlinie ersatzweise von mitveröffentlichten Dateien (ortUrl/glueUrl).
    let glue;
    try {
      ort = await import(blobUrl(m.ort));
      glue = blobUrl(m.glue);
    } catch (err) {
      if (!m.ortUrl) throw err;
      ort = await import(m.ortUrl);
      glue = m.glueUrl;
    }
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmBinary = m.wasm;
    ort.env.wasm.wasmPaths = { mjs: glue, wasm: 'ort-wasm-simd-threaded.wasm' };
    ort.env.logLevel = 'error';
    return { ok: true };
  }
  if (m.type === 'load') {
    if (sessions.has(m.key)) return { ok: true, inputs: sessions.get(m.key).inputNames, outputs: sessions.get(m.key).outputNames };
    const s = await ort.InferenceSession.create(new Uint8Array(m.bytes), { graphOptimizationLevel: 'all' });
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
    for (const [k, v] of Object.entries(m.feeds)) feeds[k] = new ort.Tensor(v.type, v.data, v.dims);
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
    const msg = typeof err === 'number' || /^\d+$/.test(String(err))
      ? 'Interner Abbruch der KI-Laufzeit – vermutlich reicht der Arbeitsspeicher nicht (Browser-Grenze: 4 GB für WebAssembly). Bitte ein kleineres Modell verwenden.'
      : String((err && err.message) || err);
    self.postMessage({ id: m.id, error: msg });
  }
};
