// Renders one still per location/time to check that every location builds and looks right.
// Usage: node tools/test_locations.mjs <outdir> [width] [height]
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const here = path.dirname(fileURLToPath(import.meta.url));
const [outDir = '/tmp/loc', w = '360', h = '640'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const tests = [
  ['street', 'day', 'clear', 'wide'], ['street', 'night', 'clear', 'medium'], ['suburb', 'sunset', 'clear', 'wide'], ['park', 'day', 'clear', 'wide'], ['forest', 'night', 'fog', 'medium'],
  ['living_room', 'day', 'clear', 'wide'], ['bedroom', 'night', 'clear', 'wide'], ['kitchen', 'day', 'clear', 'wide'], ['classroom', 'day', 'clear', 'wide'], ['school', 'dawn', 'clear', 'wide'],
  ['shop_inside', 'day', 'clear', 'wide'], ['street', 'day', 'rain', 'medium'],
];
const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--allow-file-access-from-files'] });
for (const [loc, time, weather, cam] of tests) {
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  page.on('console', (m) => { const t = m.text(); if (!/GL Driver|GPU stall/.test(t)) console.log('[page]', t); });
  page.on('pageerror', (e) => console.log('[pageerror ' + loc + ']', e.message));
  await page.goto('file://' + path.resolve(here, '../engine/player.html'));
  const story = {
    world: { location: loc, time, weather, seed: 5 },
    cast: { me: { name: 'me', face: 'smile', shirt: '#0d69ac', pants: '#5b7f2b', hair: { style: 'short', color: 'brown' }, acc: ['cap'], at: [-2, 0], yaw: 0.4 }, ben: { name: 'ben', skin: 'tan', shirt: '#c0392b', pants: '#2c3e50', face: 'grin', hair: { style: 'spiky', color: 'black' }, at: [2, 0], yaw: -0.4 } },
    beats: [{ say: loc + ' ' + time + ' ' + weather, shot: { cam, on: ['me', 'ben'] } }],
  };
  try {
    await page.evaluate(([s, o]) => window.initPlayer(s, {}, o), [story, { w: +w, h: +h, shadow: 1024 }]);
    const data = await page.evaluate(() => window.frameAt(0.9, 'image/png'));
    fs.writeFileSync(path.join(outDir, `${loc}_${time}_${weather}.png`), Buffer.from(data.split(',')[1], 'base64'));
    console.log('ok', loc, time, weather);
  } catch (e) { console.log('FAIL', loc, time, e.message.split('\n')[0]); }
  await page.close();
}
await browser.close();
