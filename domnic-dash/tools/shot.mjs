// Headless-Test & Screenshot-Werkzeug (Playwright/Chromium, vorinstalliert).
// Aufruf:
//   node tools/shot.mjs --html dist/DomnicDash.html --out /pfad/bild.png [--wait 3000] [--w 1280 --h 720]
//        [--eval "JS-Code, der im Browser nach dem Laden läuft (await erlaubt)"] [--then 2000]
//        [--touch]  (emuliert Touch-Gerät)
// Gibt Konsolen-Fehler/Warnungen und Seitenfehler aus. Exit-Code 1 bei Seitenfehlern.
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const has = (n) => args.includes(n);
const html = path.resolve(arg('--html', 'dist/DomnicDash.html'));
const out = arg('--out', null);
const wait = +arg('--wait', 3000);
const then = +arg('--then', 1500);
const w = +arg('--w', 1280), h = +arg('--h', 720);
const evalCode = arg('--eval', null);
const shotTimeout = +arg('--timeout', 180000); // ms für den Screenshot (Software-GL ist langsam)

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +arg('--dsf', 1), hasTouch: has('--touch') });
const page = await ctx.newPage();
let pageErrors = 0;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(`[console.${m.type()}]`, m.text().slice(0, 500)); });
page.on('pageerror', (e) => { pageErrors++; console.log('[pageerror]', e.message, '\n', (e.stack || '').split('\n').slice(0, 6).join('\n')); });
page.setDefaultTimeout(shotTimeout);
await page.goto('file://' + html);
await page.waitForTimeout(wait);
if (evalCode) {
  try {
    const r = await page.evaluate(`(async () => { ${evalCode} })()`);
    if (r !== undefined) console.log('[eval]', typeof r === 'string' ? r : JSON.stringify(r).slice(0, 4000));
  } catch (e) { pageErrors++; console.log('[eval-error]', e.message); }
  await page.waitForTimeout(then);
}
if (out) { await page.screenshot({ path: out, timeout: shotTimeout }); console.log('[shot]', out); }
const fps = await page.evaluate(() => window.__dd?.pipeline?.stats?.fps).catch(() => null);
console.log('[info] fps(headless, software GL)=', fps);
await browser.close();
process.exit(pageErrors ? 1 : 0);
