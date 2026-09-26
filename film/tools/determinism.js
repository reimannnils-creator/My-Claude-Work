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
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--allow-file-access-from-files', '--disable-partial-raster', '--disable-skia-runtime-opts'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const base = 'file://' + path.join(__dirname, '..', 'shots', pad(id) + '.html');
  await page.goto(base + '?rec');
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  for (let i = 0; i <= f; i++) await page.evaluate((x) => window.__setFrame(x), i);
  const a = await page.screenshot();
  await page.goto(base + '?f=' + f);
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  const b = await page.screenshot();
  await page.goto(base + '?rec');
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await page.evaluate((x) => window.__setFrame(x), f);
  const c = await page.screenshot();
  require('fs').writeFileSync('/tmp/claude-0/a.png', a); require('fs').writeFileSync('/tmp/claude-0/b.png', b);
  console.log(`shot ${pad(id)} frame ${f}: sequential == still: ${a.equals(b)}, jump == still: ${c.equals(b)}`);
  await browser.close();
  if (!a.equals(b) || !c.equals(b)) process.exit(1);
})();
