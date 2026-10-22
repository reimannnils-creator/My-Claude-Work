// Whole-video QA:  node qa.mjs perf [step=1]   -> draw time per sample at full resolution (slowest listed)
//                  node qa.mjs motion [step=0.1] -> stretches with (almost) no pixel motion, plus errors per scene
import { createRequire } from "module";
import path from "path";
import { fileURLToPath } from "url";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/node-tools/node_modules/playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] || "perf";
const step = parseFloat(process.argv[3] || (mode === "perf" ? "1" : "0.1"));
const scale = mode === "perf" ? 1 : 0.1;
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
