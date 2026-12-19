// Eigener Prozess für Piper (sherpa-onnx): Electron erlaubt im Hauptprozess keine externen Puffer.
const so = require('sherpa-onnx-node');
let tts = null, key = null;
process.on('message', m => {
  try {
    if (key !== m.dir) {
      tts = new so.OfflineTts({ model: { vits: { model: m.dir + '/de_DE-thorsten-high.onnx', tokens: m.dir + '/tokens.txt', dataDir: m.dir + '/espeak-ng-data' }, numThreads: m.threads || 2, provider: 'cpu', debug: 0 }, maxNumSentences: 2 });
      key = m.dir;
    }
    const a = tts.generate({ text: m.text, sid: 0, speed: m.speed || 1.0, enableExternalBuffer: false });
    process.send({ ok: true, id: m.id, samples: Buffer.from(new Float32Array(a.samples).buffer), rate: a.sampleRate });
  } catch (e) { process.send({ ok: false, id: m.id, error: String(e.message || e) }); }
});
