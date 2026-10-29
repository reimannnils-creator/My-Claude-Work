// node render_brand.js  ->  banner.png (2560x1440) and profile.png (800x800)
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  for (const [m, w, h, out] of [['banner', 2560, 1440, 'banner.png'], ['profile', 800, 800, 'profile.png'], ['profilemath', 800, 800, 'profile_math.png']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', e => console.error('PAGE ERROR', e));
    await p.goto('file://' + path.join(__dirname, 'brand.html') + '?m=' + m);
    await p.waitForFunction('window.__ready === true', null, { timeout: 30000 });
    await p.locator('canvas').screenshot({ path: path.join(__dirname, out) });
    console.log('wrote', out);
  }
  await b.close();
})();
