// Eigener Prozess für whisper.cpp: Bibliothekspfad gesetzt, Absturz trifft nicht die App.
const { transcribe } = require('@kutalia/whisper-node-addon');
process.on('message', async m => {
  try {
    const pcm = new Float32Array(new Uint8Array(m.pcm).buffer);
    const r = await transcribe({ model: m.model, pcmf32: pcm, language: m.lang || 'de', translate: false, use_gpu: false, no_prints: true, no_timestamps: false });
    process.send({ ok: true, r });
  } catch (e) { process.send({ ok: false, error: String(e.message || e) }); }
});
