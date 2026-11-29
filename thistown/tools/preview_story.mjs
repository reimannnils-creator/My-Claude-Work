// Usage: node tools/preview_story.mjs <story.json> <outdir> [t1,t2,...|auto] [width] [height] [timings.json]
// Renders still frames of a story (default 540x960) so that scenes can be checked quickly.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const here = path.dirname(fileURLToPath(import.meta.url));
const [storyPath, outDir, tArg = 'auto', w = '540', h = '960', timingsPath] = process.argv.slice(2);
const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));
const timings = timingsPath && fs.existsSync(timingsPath) ? JSON.parse(fs.readFileSync(timingsPath, 'utf8')) : {};
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--allow-file-access-from-files'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('console', (m) => { const t = m.text(); if (!/GL Driver|GPU stall/.test(t)) console.log('[page]', t); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('file://' + path.resolve(here, '../engine/player.html'));
const info = await page.evaluate(([s, t, o]) => window.initPlayer(s, t, o), [story, timings, { w: +w, h: +h, shadow: 1024 }]);
console.log('duration', info.duration.toFixed(2), 'beats', info.timeline.beats.length);
let times;
if (tArg === 'auto') times = info.timeline.beats.map((b) => +(b.t0 + Math.min(b.dur * 0.55, b.dur - 0.05)).toFixed(2));
else times = tArg.split(',').map(Number);
for (const t of times) {
  const t0 = Date.now();
  const data = await page.evaluate((tt) => window.frameAt(tt, 'image/png'), t);
  const f = path.join(outDir, 'f_' + String(t.toFixed(2)).padStart(6, '0') + '.png');
  fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64'));
  console.log('t=' + t, f, (Date.now() - t0) + 'ms');
}
await browser.close();
