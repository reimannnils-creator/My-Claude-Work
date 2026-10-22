// Whole-video QA:  node qa.mjs perf [step=1]   -> draw time per sample at full resolution (slowest listed)
//                  node qa.mjs motion [step=0.1] -> stretches with (almost) no pixel motion, plus errors per scene
import { createRequire } from "module";
import path from "path";
import { fileURLToPath } from "url";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/node-tools/node_modules/playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] || "perf";
const step = parseFloat(process.argv[3] || (mode === "perf" ? "1" : mode === "color" ? "1" : "0.1"));
const scale = mode === "perf" ? 1 : 0.1;
const ARG_FROM = parseFloat(process.argv[4] || "0"), ARG_TO = parseFloat(process.argv[5] || "186.4");
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await browser.newPage({ viewport: { width: Math.round(1920 * scale), height: Math.round(1080 * scale) } });
const errs = new Set();
page.on("pageerror", (e) => errs.add(e.message));
await page.goto(`file://${here}/video.html?mode=render&scale=${scale}`);
await page.waitForFunction(() => window.__ready);
if (mode === "perf") {
  const res = await page.evaluate((step) => { const out = []; for (let t = 0.5; t < 186; t += step) { const ms = window.renderFrame(t); out.push([t, ms]); } return out; }, step);
  const by = {}; res.forEach(([t, ms]) => { const s = Math.floor(t / 4.8) * 4.8; by[s] = Math.max(by[s] || 0, ms); });
  console.log("max draw ms per 4.8 s block:"); console.log(Object.entries(by).map(([s, m]) => `${(+s).toFixed(1)}:${m.toFixed(0)}`).join("  "));
  console.log("slowest:", res.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, m]) => `${t.toFixed(1)}s=${m.toFixed(0)}ms`).join("  "));
} else if (mode === "color") {
  const res = await page.evaluate(([step, from, to]) => {
    const c = document.getElementById("c"), g = c.getContext("2d"), out = [];
    for (let t = from; t < to; t += step) {
      window.renderFrame(t); const d = g.getImageData(0, 0, c.width, c.height).data; let sS = 0, col = 0, purple = 0, n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), v = mx, s = mx ? (mx - mn) / mx : 0; sS += s;
        if (s > 0.35 && v > 0.25) { col++; let h = 0; const dd = mx - mn; if (mx === r) h = ((gg - b) / dd) % 6; else if (mx === gg) h = (b - r) / dd + 2; else h = (r - gg) / dd + 4; h *= 60; if (h < 0) h += 360; if (h > 170 && h < 340) purple++; } }
      out.push([t, sS / n, col / n, purple / n, V.frame(t).sec.name]);
    }
    return out;
  }, [step, ARG_FROM, ARG_TO]);
  const by = {}; res.forEach(([t, s, c, p, n]) => { (by[n] = by[n] || []).push([t, s, c, p]); });
  for (const [n, a] of Object.entries(by)) { const m = (i) => a.reduce((x, y) => x + y[i], 0) / a.length; console.log(`${n.padEnd(8)} sat ${(m(1) * 100).toFixed(1)}%  colourful ${(m(2) * 100).toFixed(1)}%  cool-hue ${(m(3) * 100).toFixed(1)}%`); }
  const bad = res.filter(([t, s, c, p]) => c > 0.06 || p > 0.02).map(([t, s, c, p]) => `${t.toFixed(1)}s(${(c * 100).toFixed(0)}%/${(p * 100).toFixed(0)}%)`); console.log("frames over the limit (colourful>6% or cool>2%):", bad.length ? bad.slice(0, 40).join(" ") : "none");
} else {
  const res = await page.evaluate((step) => {
    const c = document.getElementById("c"), g = c.getContext("2d"), out = []; let prev = null;
    for (let t = 0; t < 186.4; t += step) {
      window.renderFrame(t); const d = g.getImageData(0, 0, c.width, c.height).data;
      let diff = 0; if (prev) { for (let i = 0; i < d.length; i += 4) diff += Math.abs(d[i] - prev[i]) + Math.abs(d[i + 1] - prev[i + 1]) + Math.abs(d[i + 2] - prev[i + 2]); diff /= (d.length / 4) * 3; }
      out.push([t, diff, V.frame(t).sec.name]); prev = d;
    }
    return out;
  }, step);
  let run = 0, start = 0; const lows = [];
  res.forEach(([t, d], i) => { if (d < 0.6) { if (!run) start = t; run += step; } else { if (run >= 0.7) lows.push([start, run]); run = 0; } });
  if (run >= 0.7) lows.push([start, run]);
  console.log("stretches with almost no motion (>=0.7 s):", lows.length ? lows.map(([s, r]) => `${s.toFixed(1)}-${(s + r).toFixed(1)}`).join(", ") : "none");
  const avg = {}; res.forEach(([t, d, n]) => { (avg[n] = avg[n] || []).push(d); });
  console.log("mean motion per section:", Object.entries(avg).map(([n, a]) => `${n}:${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)}`).join("  "));
}
if (errs.size) console.log("page errors:", [...errs].slice(0, 6));
await browser.close();
