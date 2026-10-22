// Preview frames as PNG:  node preview.mjs --t 5,12.4,30 [--scale 0.5] [--out dir] [--range a:b:step]
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/node-tools/node_modules/playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i >= 0 ? process.argv[i + 1] : d; };
let times = (arg("t", "") || "").split(",").filter(Boolean).map(Number);
const range = arg("range", "");
if (range) { const [a, b, s] = range.split(":").map(Number); for (let t = a; t <= b + 1e-6; t += s) times.push(+t.toFixed(3)); }
const scale = parseFloat(arg("scale", "0.5"));
const outDir = arg("out", path.join(here, "out", "preview"));
fs.mkdirSync(outDir, { recursive: true });
const W = Math.round(1920 * scale), H = Math.round(1080 * scale);
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-color-profile=srgb", "--font-render-hinting=none"] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) console.log("[page]", m.type(), m.text()); });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(`file://${here}/${arg("page", "video.html")}?mode=render&scale=${scale}`);
await page.waitForFunction(() => window.__ready);
for (const t of times) {
  const t0 = Date.now();
  const [ms, url] = await page.evaluate((t) => { const ms = window.renderFrame(t); return [ms, document.getElementById("c").toDataURL("image/png")]; }, t);
  const f = path.join(outDir, `t_${t.toFixed(2).padStart(6, "0")}.png`);
  fs.writeFileSync(f, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
  console.log(`t=${t}  draw ${ms.toFixed(0)} ms  total ${Date.now() - t0} ms  -> ${f}`);
}
await browser.close();
