// Usage: node tools/preview.mjs <html-file> <out.png> [width] [height] [expr]
// Opens the page headless (software WebGL), waits for window.READY, optionally evaluates `expr`
// (e.g. "TT.player.renderAt(3.2)") and saves the canvas as PNG.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const [html, out, w = '540', h = '960', expr = ''] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--allow-file-access-from-files'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('console', (m) => { const t = m.text(); if (!/GL Driver|GPU stall/.test(t)) console.log('[page]', t); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('file://' + path.resolve(html));
await page.waitForFunction(() => window.READY === true, null, { timeout: 120000 });
if (expr) await page.evaluate(expr);
const data = await page.evaluate(() => (document.getElementById('out') || document.querySelector('canvas')).toDataURL('image/png'));
fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
await browser.close();
console.log('saved', out);
