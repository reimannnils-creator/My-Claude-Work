#!/usr/bin/env node
/* tools/boundaries.js — continuity check at every shot boundary: PSNR between the last frame of a shot and the
 * first frame of the next (higher = smoother; 99 = identical). Cuts that are meant to be hard (scene borders) are
 * identical empty stages. Output: render/boundaries.txt */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));
const OUT = path.join(ROOT, 'render', 'bound');
const pad = (n) => String(n).padStart(3, '0');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--allow-file-access-from-files', '--disable-partial-raster', '--disable-accelerated-2d-canvas'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const cdp = await page.context().newCDPSession(page);
  for (const s of T.shots) {
    await page.goto('file://' + path.join(ROOT, 'shots', pad(s.id) + '.html') + '?rec&nosubs', { timeout: 120000 });
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { polling: 50, timeout: 120000 });
    for (const [tag, f] of [['first', 0], ['last', s.frames - 1]]) {
      await page.evaluate((x) => window.__setFrame(x), f);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 0.5 } });
      fs.writeFileSync(path.join(OUT, `${pad(s.id)}_${tag}.png`), Buffer.from(data, 'base64'));
    }
  }
  await browser.close();
  const lines = [];
  for (let i = 1; i < T.shots.length; i++) {
    const a = path.join(OUT, `${pad(i)}_last.png`), b = path.join(OUT, `${pad(i + 1)}_first.png`);
    const r = require('child_process').spawnSync('ffmpeg', ['-nostdin', '-v', 'info', '-i', a, '-i', b, '-lavfi', 'psnr', '-f', 'null', '-'], { encoding: 'utf8' });
    const m = /average:(\S+)/.exec(r.stderr);
    const psnr = m ? (m[1] === 'inf' ? 99 : parseFloat(m[1])) : -1;
    const sceneBorder = T.shots[i - 1].scene !== T.shots[i].scene;
    lines.push(`${pad(i)}->${pad(i + 1)}  ${psnr.toFixed(1).padStart(5)} dB${sceneBorder ? '  (scene border)' : ''}${psnr < 28 ? '  <-- HARD CUT' : ''}`);
  }
  fs.writeFileSync(path.join(ROOT, 'render', 'boundaries.txt'), lines.join('\n') + '\n');
  console.log(lines.filter((l) => l.includes('HARD')).join('\n') || 'no hard cuts');
  console.log(lines.length + ' boundaries checked');
})();
