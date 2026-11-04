// Analyse gerenderter Puffer (nur für Tests/Dev-Harness): Länge, RMS, Spitze, Lautheit (K-gewichtet, 200-ms-Fenster).
import { Biquad } from './dsp.js';

const dB = (x) => (x > 0 ? 20 * Math.log10(x) : -120);
const r2 = (x, k = 1000) => Math.round(x * k) / k;

export function analyzeBuffer(buf) {
  const sr = buf.sampleRate, n = buf.length, chs = buf.numberOfChannels;
  const data = [];
  for (let c = 0; c < chs; c++) data.push(buf.getChannelData(c));
  let peak = 0, nan = false;
  for (const d of data) for (let i = 0; i < n; i++) {
    const v = d[i];
    if (!Number.isFinite(v)) { nan = true; continue; }
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
  }
  // effektives Ende: letzter Wert über -60 dB relativ zur Spitze
  const thr = peak * 0.001;
  let last = 0;
  for (const d of data) for (let i = n - 1; i > last; i--) if (Math.abs(d[i]) > thr) { last = i; break; }
  const len = Math.max(1, last + 1);
  let sum = 0;
  for (const d of data) for (let i = 0; i < len; i++) { const v = d[i] || 0; sum += v * v; }
  const rms = Math.sqrt(sum / (len * chs));
  // K-Gewichtung (Hochregal + Hochpass) und gleitendes 200-ms-Fenster
  const win = Math.floor(sr * 0.2), hop = Math.floor(sr * 0.02);
  const sq = new Float64Array(n);
  for (const d of data) {
    const s1 = new Biquad('hs', 1682, 0.7071, sr, 4), s2 = new Biquad('hp', 38, 0.5, sr);
    for (let i = 0; i < n; i++) { const y = s2.run(s1.run(d[i] || 0)); sq[i] += y * y; }
  }
  let acc = 0, best = 0;
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { acc += sq[i]; pre[i + 1] = acc; }
  if (n <= win) best = pre[n] / win;
  else for (let i = 0; i + win <= n; i += hop) { const m = (pre[i + win] - pre[i]) / win; if (m > best) best = m; }
  const lufs = best > 0 ? -0.691 + 10 * Math.log10(best) : -120;
  return { durationSec: r2(len / sr), rms: r2(dB(rms), 10), peak: r2(peak), lufs: r2(lufs, 10), nan };
}
