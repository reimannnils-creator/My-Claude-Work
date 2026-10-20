// End-to-end check of dist/villager-sprache.html in headless Chromium:
// loads Piper + model, speaks a text with emphasis, writes the result as WAV.
//   node tests/browser_speech.mjs "text" out.wav [lang]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(join(process.execPath, "..", "..", "lib", "node_modules", "playwright"))); }
const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.HTML_FILE || join(here, "..", "dist", "villager-sprache.html"));

const [text = "Hello, Player. I have *green*, fresh emeralds for you. _Only for you._", out = "/tmp/villager-browser.wav", lang = "auto"] = process.argv.slice(2);
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, proxy: proxy ? { server: proxy } : undefined });
// OFFLINE=1: block every request except the page itself (checks the offline build); IPAD=1: iPad viewport + touch
const ctx = await browser.newContext(process.env.IPAD ? { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" } : {});
const page = await ctx.newPage();
const blocked = [];
if (process.env.OFFLINE) await page.route((u) => !u.href.startsWith("https://villager.test/") && !u.href.startsWith("blob:") && !u.href.startsWith("data:"), (r) => { blocked.push(r.request().url()); r.abort(); });
// the page is served from a fake https origin (secure context: Cache API works) without a local server
await page.route("https://villager.test/**", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }));
const logs = [];
page.on("console", (m) => logs.push(m.type() + ": " + m.text()));
page.on("pageerror", (e) => logs.push("pageerror: " + e.message));
await page.goto("https://villager.test/");
await page.fill("#text", text);
await page.selectOption("#lang", lang);
if (process.env.VOICE) await page.selectOption("#voice", process.env.VOICE);
const t0 = Date.now();
await page.click("#speak");
if (process.env.IPAD) { await page.waitForTimeout(500); }
try {
  await page.waitForFunction(() => /^(Fertig|Fehler)/.test(document.getElementById("status").textContent), null, { timeout: 300000 });
} catch (e) { console.log(await page.textContent("#status")); console.log(logs.join("\n")); throw e; }
const status = await page.textContent("#status");
console.log(status, ((Date.now() - t0) / 1000).toFixed(1) + " s", process.env.OFFLINE ? "blockierte Netz-Anfragen: " + blocked.length : "");
if (status.startsWith("Fehler")) { console.log(logs.join("\n")); process.exit(1); }
const { sr, samples } = await page.evaluate(() => ({ sr: window.__villager.sr, samples: Array.from(window.__villager.samples) }));
const chips = await page.$$eval(".chip", (cs) => cs.map((c) => c.className.replace("chip ", "") + ":" + c.textContent));
console.log(chips.join(" | "));
const n = samples.length, buf = Buffer.alloc(44 + n * 2);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28);
buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
writeFileSync(out, buf);
console.log("->", out, (n / sr).toFixed(2), "s");
await browser.close();
