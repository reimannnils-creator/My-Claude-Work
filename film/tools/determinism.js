#!/usr/bin/env node
/* tools/determinism.js — the same frame must look identical no matter how it
 * is reached: played through frame by frame (?rec) or opened directly (?f=N).
 *   node tools/determinism.js 33 120
 */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const [id, f] = process.argv.slice(2).map(Number);
const pad = (n) => String(n).padStart(3, '0');
(async () => {
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--allow-file-access-from-files', '--disable-partial-raster', '--disable-accelerated-2d-canvas', '--disable-skia-runtime-opts'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const base = 'file://' + path.join(__dirname, '..', 'shots', pad(id) + '.html');
  await page.goto(base + '?rec');
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { polling: 50 });
  for (let i = 0; i <= f; i++) await page.evaluate((x) => window.__setFrame(x), i);
  const a = await page.screenshot();
  await page.goto(base + '?f=' + f);
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { polling: 50 });
  const b = await page.screenshot();
  await page.goto(base + '?rec');
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { polling: 50 });
  await page.evaluate((x) => window.__setFrame(x), f);
  const c = await page.screenshot();
  const maxDiff = (x, y) => {
    const raw = (buf) => require('child_process').execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { input: buf, maxBuffer: 1 << 26 });
    const p = raw(x), q = raw(y);
    let m = 0, n = 0;
    for (let i = 0; i < p.length; i++) { const d = Math.abs(p[i] - q[i]); if (d) { n++; if (d > m) m = d; } }
    return { m, n };
  };
  if (process.env.SAVE) { require('fs').writeFileSync('/tmp/claude-0/seq.png', a); require('fs').writeFileSync('/tmp/claude-0/still.png', b); require('fs').writeFileSync('/tmp/claude-0/jump.png', c); }
  const ab = maxDiff(a, b), cb = maxDiff(c, b);
  // anti-aliasing noise of up to a few levels (of 255) is invisible; anything more is a real difference
  const TOL = 4;
  console.log(`shot ${pad(id)} frame ${f}: sequential vs still: max diff ${ab.m} (${ab.n} values), jump vs still: max diff ${cb.m} (${cb.n} values)  ${ab.m <= TOL && cb.m <= TOL ? 'OK' : 'DIFFERENT'}`);
  await browser.close();
  if (ab.m > TOL || cb.m > TOL) process.exit(1);
})();
