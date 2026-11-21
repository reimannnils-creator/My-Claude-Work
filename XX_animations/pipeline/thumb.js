// Renders ONE clean frame (no HUD, no chat, no titles) of an episode for thumbnails.
//   node pipeline/thumb.js <episode-dir> <time-in-seconds> <out.png> [--hud]      (--hud keeps the HUD)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const dir = path.resolve(process.argv[2]), t = Number(process.argv[3]), out = path.resolve(process.argv[4]), hud = process.argv.includes('--hud');
  const tl = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json')));
  const fmtFile = path.join(dir, 'format.json');
  const fmt = fs.existsSync(fmtFile) ? JSON.parse(fs.readFileSync(fmtFile)) : { w: 1080, h: 1920 };
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: fmt.w, height: fmt.h }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('[pageerror]', e.message));
  await page.addInitScript(x => { window.TIMELINE = x; }, tl);
  await page.addInitScript(x => { window.FORMAT = x; }, fmt);
  if (!hud) await page.addInitScript(() => { window.NO_HUD = true; });
  await page.goto('file://' + path.join(dir, 'scene.html'));
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });
  const b64 = await page.evaluate(x => { window.__frame(x); return document.getElementById('c').toDataURL('image/png').slice(22); }, t);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  await browser.close();
  console.log('frame ->', out);
})();
