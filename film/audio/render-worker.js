/* audio/render-worker.js — renders one slice of a stem (music or sfx) in a
 * worker thread. The synthesis is stateless, so slices are independent. */
'use strict';
const { parentPort, workerData } = require('worker_threads');
const engine = require(workerData.file);
const { from, to } = workerData;
const SR = 48000;
const buf = Buffer.alloc((to - from) * 4);
const gain = workerData.gain || 1;
for (let i = from; i < to; i++) {
  const [l, r] = engine.sample(i / SR);
  const o = (i - from) * 4;
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * gain * 32767))), o);
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * gain * 32767))), o + 2);
}
parentPort.postMessage({ buf: buf.buffer }, [buf.buffer]);
