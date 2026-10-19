// 16-bit mono PCM WAV writer/reader (audio_io.py, minus the file system).

import { roundHalfEven } from "./util.js";

/** Float samples in [-1, 1] -> Int16Array (round half to even like numpy, clipped). */
export function toInt16(x) {
  const out = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const v = roundHalfEven(x[i] * 32767.0);
    out[i] = v < -32768 ? -32768 : v > 32767 ? 32767 : v;
  }
  return out;
}

/** Encode as a complete .wav file (Uint8Array). */
export function encodeWav(samples, sr) {
  const pcm = toInt16(samples);
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const dv = new DataView(bytes.buffer);
  const tag = (off, s) => { for (let i = 0; i < s.length; i++) bytes[off + i] = s.charCodeAt(i); };
  tag(0, "RIFF");
  dv.setUint32(4, 36 + pcm.length * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  dv.setUint32(16, 16, true); // fmt chunk size
  dv.setUint16(20, 1, true); // PCM
  dv.setUint16(22, 1, true); // mono
  dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * 2, true); // byte rate
  dv.setUint16(32, 2, true); // block align
  dv.setUint16(34, 16, true); // bits per sample
  tag(36, "data");
  dv.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) dv.setInt16(44 + i * 2, pcm[i], true);
  return bytes;
}

/** Decode a 16-bit PCM .wav (channels are averaged) -> {samples: Float64Array, sr}. */
export function decodeWav(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (off, n) => String.fromCharCode(...bytes.subarray(off, off + n));
  if (str(0, 4) !== "RIFF" || str(8, 4) !== "WAVE") throw new Error("keine WAV-Datei");
  let off = 12;
  let sr = 0;
  let channels = 1;
  let bits = 16;
  while (off + 8 <= bytes.length) {
    const id = str(off, 4);
    const size = dv.getUint32(off + 4, true);
    if (id === "fmt ") {
      channels = dv.getUint16(off + 10, true);
      sr = dv.getUint32(off + 12, true);
      bits = dv.getUint16(off + 22, true);
    } else if (id === "data") {
      if (bits !== 16) throw new Error("nur 16-bit-WAV wird unterstützt");
      const frames = Math.floor(Math.min(size, bytes.length - off - 8) / (2 * channels));
      const samples = new Float64Array(frames);
      for (let i = 0; i < frames; i++) {
        let acc = 0;
        for (let c = 0; c < channels; c++) acc += dv.getInt16(off + 8 + (i * channels + c) * 2, true);
        samples[i] = acc / channels / 32768.0;
      }
      return { samples, sr };
    }
    off += 8 + size + (size & 1);
  }
  throw new Error("WAV ohne data-Chunk");
}
