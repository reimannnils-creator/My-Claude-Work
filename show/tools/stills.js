#!/usr/bin/env node
/* tools/stills.js — review stills for the check loop.
 *
 *   node tools/stills.js 33 34 35        contact sheet per shot: 0%, 50%, 100% (+ a 4th)
 *   node tools/stills.js 33 --at=0,120   specific local frames, one full-size PNG each
 *   node tools/stills.js 33-39 --film=6010,6290   film frames (1-based) instead
 *
 * Contact sheets (render/stills/NNN.png) are 1920x1080: four half-size
 * frames with their frame numbers. Full-size stills go to render/stills/NNN_f.png.
 * Page errors are printed, so a broken shot is noticed immediately.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));
const OUT = path.join(ROOT, 'render', 'stills');
const pad = (n) => String(n).padStart(3, '0');
const FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf';

const argv = process.argv.slice(2);
const flags = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => {
  const [k, v] = a.slice(2).split('=');
  return [k, v === undefined ? true : v];
}));
const ids = [];
for (const a of argv.filter((x) => !x.startsWith('--'))) {
  const [x, y] = a.split('-').map((n) => parseInt(n, 10));
  for (let i = x; i <= (y || x); i++) ids.push(i);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--allow-file-access-from-files', '--disable-partial-raster', '--disable-accelerated-2d-canvas', '--disable-skia-runtime-opts'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  let bad = 0;
  for (const id of ids) {
    const shot = T.shots.find((s) => s.id === id);
    const errors = [];
    page.removeAllListeners('pageerror');
    page.removeAllListeners('console');
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
    await page.goto('file://' + path.join(ROOT, 'shots', pad(id) + '.html') + '?rec', { waitUntil: 'load', timeout: 180000 });
    try {
      await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 180000, polling: 50 });
    } catch (e) {
      console.log(`shot ${pad(id)}: NOT READY ${errors.join(' | ')}`);
      bad++;
      continue;
    }
    let frames;
    if (flags.at) frames = String(flags.at).split(',').map((x) => parseInt(x, 10));
    else if (flags.film) frames = String(flags.film).split(',').map((x) => parseInt(x, 10) - shot.start).filter((f) => f >= 0 && f < shot.frames);
    else {
      const extra = flags.q ? Math.round(shot.frames * parseFloat(flags.q)) : Math.round(shot.frames * 0.25);
      frames = [0, extra, Math.round((shot.frames - 1) / 2), shot.frames - 1];
    }
    const files = [];
    for (const f of frames) {
      await page.evaluate((fr) => window.__setFrame(fr), f);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      const file = path.join(OUT, `${pad(id)}_${String(f).padStart(3, '0')}.png`);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      files.push({ f, file });
    }
    if (!flags.at && !flags.film && files.length === 4) {
      const inputs = files.flatMap((x) => ['-i', x.file]);
      const lab = (i, f) => `[${i}]scale=960:540,drawtext=fontfile=${FONT}:text='${pad(id)} f${f} F${shot.start + f}':x=12:y=10:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.7[v${i}]`;
      const fc = files.map((x, i) => lab(i, x.f)).join(';') + ';[v0][v1][v2][v3]xstack=inputs=4:layout=0_0|960_0|0_540|960_540';
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...inputs, '-filter_complex', fc, path.join(OUT, pad(id) + '.png')]);
      files.forEach((x) => fs.unlinkSync(x.file));
      console.log(`shot ${pad(id)}: render/stills/${pad(id)}.png  frames ${frames.join(',')}${errors.length ? '  ERRORS: ' + errors.join(' | ') : ''}`);
    } else {
      console.log(`shot ${pad(id)}: ${files.map((x) => path.relative(ROOT, x.file)).join(' ')}${errors.length ? '  ERRORS: ' + errors.join(' | ') : ''}`);
    }
    if (errors.length) bad++;
  }
  await browser.close();
  if (bad) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exit(1); });
