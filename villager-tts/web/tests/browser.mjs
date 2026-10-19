// Browser check of the built single-file page (needs Playwright + Chromium, not part of run.mjs):
//
//   node web/build.mjs
//   node web/tests/browser.mjs [--shot=/pfad/web_shot.png] [--dev]
//
// Environment: PW_MODULE = directory of the playwright(-core) package, CHROMIUM = browser binary,
//              (defaults: auto-detected global installation / /opt/pw-browsers).
// Checks: page loads without console errors, "Sprechen" renders an AudioBuffer > 1 s, events,
// WAV download, no horizontal scrolling on a phone-sized viewport, dark mode, then a screenshot.
// With --dev the module version (index.html + src/*.js) is served over HTTP and checked as well.

import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { decodeWav } from "../src/wav.js";

const here = dirname(fileURLToPath(import.meta.url));
const webDir = join(here, "..");
const args = process.argv.slice(2);
const opt = (name, dflt) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${dflt}`).split("=").slice(1).join("=");
const shot = opt("shot", "");
const wantDev = args.includes("--dev");

function loadPlaywright() {
  const candidates = [process.env.PW_MODULE, "/opt/node-tools/node_modules/playwright", "/opt/node-tools/node_modules/playwright-core"].filter(Boolean);
  for (const dir of candidates) {
    if (existsSync(dir)) return createRequire(join(dir, "x.js"))(dir);
  }
  return createRequire(import.meta.url)("playwright-core");
}

function findChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || "/opt/pw-browsers";
  if (!existsSync(base)) return undefined;
  for (const d of readdirSync(base).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
    const p = join(base, d, "chrome-linux", "chrome");
    if (existsSync(p)) return p;
  }
  return undefined;
}

let failures = 0;
const check = (name, ok, info = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${info ? "  " + info : ""}`);
};

function serve() {
  const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
  const srv = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = join(webDir, path === "/" ? "index.html" : path);
    if (!file.startsWith(webDir) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => srv.listen(0, "127.0.0.1", () => resolve(srv)));
}

async function checkPage(browser, url, label, { screenshot } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 1300 }, acceptDownloads: true, colorScheme: "light" });
  await ctx.addInitScript(() => {
    // record every AudioBuffer the page creates (the first one is the 1-frame unlock buffer)
    window.__buffers = [];
    const orig = AudioContext.prototype.createBuffer;
    AudioContext.prototype.createBuffer = function (...a) {
      const b = orig.apply(this, a);
      window.__buffers.push({ ch: a[0], n: a[1], sr: a[2], dur: b.duration });
      return b;
    };
    window.__started = 0;
    const st = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { window.__started++; return st.apply(this, a); };
  });
  const page = await ctx.newPage();
  const problems = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()}`));
  const external = [];
  page.on("request", (r) => { if (!/^(file|data|blob|about):/.test(r.url()) && !r.url().startsWith(url.split("/").slice(0, 3).join("/"))) external.push(r.url()); });

  await page.goto(url);
  check(`${label}: Seite geladen, Titel`, (await page.title()) === "Villager-Sprecher");
  check(`${label}: Stimmen-Auswahl befüllt`, (await page.locator("#voice option").count()) === 9);
  check(`${label}: 7 Geräusch-Knöpfe`, (await page.locator("#events button").count()) === 7);
  check(`${label}: Textvorbelegung`, (await page.inputValue("#text")).startsWith("Hallo Reisender! Ich habe frische Smaragde für dich."));

  // --- Sprechen
  const t0 = Date.now();
  await page.click("#speak");
  await page.waitForFunction(() => /^Fertig/.test(document.getElementById("status").textContent) || document.getElementById("status").classList.contains("error"), null, { timeout: 60000 });
  const wall = (Date.now() - t0) / 1000;
  const status = await page.textContent("#status");
  const info = await page.evaluate(() => ({
    bufs: window.__buffers, started: window.__started,
    dur: window.villagerDebug.speech.duration, sr: window.villagerDebug.speech.sr,
    syl: window.villagerDebug.speech.timeline.length, ctxState: null,
  }));
  const big = info.bufs.filter((b) => b.dur > 1);
  check(`${label}: Sprechen ohne Fehlerstatus`, /^Fertig/.test(status), status);
  check(`${label}: AudioBuffer > 1 s erzeugt`, big.length >= 1 && big[0].dur > 3.5, `Buffer ${big.map((b) => b.dur.toFixed(2) + " s @" + b.sr).join(", ")}, ${info.syl} Silben, ${wall.toFixed(1)} s Wanduhr`);
  check(`${label}: Wiedergabe gestartet (BufferSource.start)`, info.started >= 2, `start() ${info.started}x`);
  check(`${label}: Silben-Timeline gezeichnet`, (await page.locator("#timeline .syl").count()) === info.syl && info.syl > 5);
  const nonEmpty = await page.evaluate(() => {
    const c = document.getElementById("canvas"); const g = c.getContext("2d");
    const d = g.getImageData(0, 0, c.width, c.height).data; let colored = 0;
    for (let i = 0; i < d.length; i += 4 * 97) if (Math.abs(d[i] - d[i + 1]) + Math.abs(d[i + 1] - d[i + 2]) > 30) colored++;
    return colored;
  });
  check(`${label}: Spektrogramm hat Farbe`, nonEmpty > 200, `${nonEmpty} Stichproben`);
  await page.waitForTimeout(600);
  const active = await page.locator("#timeline .syl.active").count();
  console.log(`     (Info) aktive Silbe während der Wiedergabe: ${active}`);

  // --- Wellenform-Ansicht
  await page.click('label[for="view-wave"]');
  check(`${label}: Wellenform-Ansicht umschaltbar`, await page.isChecked("#view-wave"));
  await page.waitForTimeout(100);

  // --- gleicher Auftrag -> Zwischenspeicher (kein neuer Buffer)
  const before = await page.evaluate(() => window.__buffers.length);
  await page.click("#speak");
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => window.__buffers.length);
  check(`${label}: identischer Auftrag nutzt Zwischenspeicher`, after - before <= 1 && /Zwischenspeicher/.test(await page.textContent("#status")), `neue Buffer: ${after - before}`);

  // --- Geräusch
  await page.click('#events button[data-event="yes"]');
  await page.waitForFunction(() => /^Fertig/.test(document.getElementById("status").textContent), null, { timeout: 30000 });
  const evDur = await page.evaluate(() => window.villagerDebug.speech.duration);
  check(`${label}: Geräusch "Ja"`, evDur > 0.3 && evDur < 3, `${evDur.toFixed(2)} s`);

  // --- WAV-Download
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#save")]);
  const path = await dl.path();
  const wav = decodeWav(new Uint8Array(readFileSync(path)));
  check(`${label}: WAV-Download`, /^villager_.*\.wav$/.test(dl.suggestedFilename()) && wav.sr === 44100 && Math.abs(wav.samples.length / wav.sr - evDur) < 0.01, `${dl.suggestedFilename()}, ${wav.samples.length} Samples @ ${wav.sr} Hz`);

  // --- Stimme + Regler ändern, langen Text ohne Einfrieren rendern
  await page.selectOption("#voice", "zombie");
  await page.fill("#text", "Hallo Reisender! ".repeat(25));
  await page.fill("#seed", "7");
  await page.evaluate(() => { document.getElementById("speed").value = "1.5"; document.getElementById("speed").dispatchEvent(new Event("input")); });
  await page.evaluate(() => {
    window.__maxGap = 0; let last = performance.now();
    window.__ticker = setInterval(() => { const n = performance.now(); window.__maxGap = Math.max(window.__maxGap, n - last); last = n; }, 10);
  });
  const t1 = Date.now();
  await page.click("#speak");
  await page.waitForFunction(() => /Berechne … [1-9]/.test(document.getElementById("status").textContent) || /^Fertig/.test(document.getElementById("status").textContent), null, { timeout: 60000 });
  await page.waitForFunction(() => /^Fertig/.test(document.getElementById("status").textContent), null, { timeout: 120000 });
  const gap = await page.evaluate(() => { clearInterval(window.__ticker); return window.__maxGap; });
  const longDur = await page.evaluate(() => window.villagerDebug.speech.duration);
  check(`${label}: langer Text rendert, UI bleibt ansprechbar`, longDur > 20 && gap < 400, `${longDur.toFixed(1)} s Audio in ${((Date.now() - t1) / 1000).toFixed(1)} s, größte Pause im Event-Loop ${gap.toFixed(0)} ms`);

  // --- Stopp
  await page.click("#speak"); // cached: plays
  await page.click("#stop");
  check(`${label}: Stopp`, !(await page.evaluate(() => window.villagerDebug.playing)));

  // --- Handy-Breite + Dunkelmodus
  await page.setViewportSize({ width: 375, height: 800 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(200);
  const widths = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, bg: getComputedStyle(document.body).backgroundColor }));
  check(`${label}: Handy (375 px) ohne horizontales Scrollen`, widths.sw <= widths.iw, `scrollWidth ${widths.sw} / ${widths.iw}`);
  check(`${label}: Dunkelmodus (prefers-color-scheme)`, widths.bg === "rgb(18, 22, 24)", widths.bg);
  if (screenshot) {
    await page.setViewportSize({ width: 900, height: 1300 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.selectOption("#voice", "villager");
    await page.fill("#text", "Hallo Reisender! Ich habe frische Smaragde für dich. Möchtest du handeln?");
    await page.fill("#seed", "0");
    await page.evaluate(() => { document.getElementById("speed").value = "1"; document.getElementById("speed").dispatchEvent(new Event("input")); });
    await page.click("#speak");
    await page.waitForFunction(() => /^Fertig/.test(document.getElementById("status").textContent), null, { timeout: 60000 });
    await page.click('label[for="view-spec"]');
    await page.waitForTimeout(900);
    await page.screenshot({ path: screenshot, fullPage: true });
    console.log(`     Screenshot: ${screenshot}`);
    const dark = screenshot.replace(/\.png$/, "_dark_mobile.png");
    await page.setViewportSize({ width: 390, height: 900 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(500);
    await page.screenshot({ path: dark, fullPage: true });
    console.log(`     Screenshot: ${dark}`);
  }
  check(`${label}: keine Konsolenfehler/-warnungen`, problems.length === 0, problems.join(" | "));
  check(`${label}: keine Netzwerkzugriffe nach außen`, external.length === 0, external.join(" "));
  await ctx.close();
}

const pw = loadPlaywright();
const browser = await pw.chromium.launch({ executablePath: findChromium(), args: ["--no-sandbox"] });
try {
  await checkPage(browser, pathToFileURL(join(webDir, "dist", "villager-tts.html")).href, "dist", { screenshot: shot });
  if (wantDev) {
    const srv = await serve();
    try {
      await checkPage(browser, `http://127.0.0.1:${srv.address().port}/`, "dev");
    } finally {
      srv.close();
    }
  }
} finally {
  await browser.close();
}
console.log(failures ? `${failures} FEHLER` : "BROWSER-CHECK GRÜN");
process.exit(failures ? 1 : 0);
