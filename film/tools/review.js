#!/usr/bin/env node
/* tools/review.js 1-16 — review sheets: one row per shot, frames at 0, 1/3, 2/3
 * and the last frame (480x270 each), four shots per sheet -> render/review/*.png.
 * Also prints page errors. Used for the final pass over all 100 shots. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));
const OUT = path.join(ROOT, 'render', 'review');
const FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf';
const pad = (n) => String(n).padStart(3, '0');
const ids = [];
for (const a of process.argv.slice(2)) { const [x, y] = a.split('-').map(Number); for (let i = x; i <= (y || x); i++) ids.push(i); }
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--allow-file-access-from-files', '--disable-partial-raster', '--disable-accelerated-2d-canvas'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const cdp = await page.context().newCDPSession(page);
  const rows = [];
  for (const id of ids) {
    const s = T.shots[id - 1];
    const errs = [];
    page.removeAllListeners('pageerror'); page.removeAllListeners('console');
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto('file://' + path.join(ROOT, 'shots', pad(id) + '.html') + '?rec', { timeout: 180000 });
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 180000, polling: 50 });
    const fr = [0, Math.round(s.frames / 3), Math.round(2 * s.frames / 3), s.frames - 1];
    const files = [];
    // step through the whole shot like the recorder does, grab the four frames
    for (let f = 0; f < s.frames; f++) {
      await page.evaluate((x) => window.__setFrame(x), f);
      if (fr.includes(f)) {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 0.25 } });
        const file = path.join(OUT, `_${pad(id)}_${f}.jpg`);
        fs.writeFileSync(file, Buffer.from(data, 'base64'));
        files.push({ f, file });
      }
    }
    if (errs.length) console.log(`shot ${pad(id)} ERRORS: ${errs.join(' | ')}`);
    rows.push({ id, files });
  }
  await browser.close();
  for (let i = 0; i < rows.length; i += 4) {
    const group = rows.slice(i, i + 4);
    const inputs = [];
    const labels = [];
    let n = 0;
    group.forEach((r, gi) => r.files.forEach((x, fi) => {
      inputs.push('-i', x.file);
      labels.push(`[${n}]drawtext=fontfile=${FONT}:text='${pad(r.id)} f${x.f}':x=6:y=4:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.7[v${n}]`);
      n++;
    }));
    const layout = [];
    group.forEach((r, gi) => r.files.forEach((x, fi) => layout.push(`${fi * 480}_${gi * 270}`)));
    const fc = labels.join(';') + ';' + Array.from({ length: n }, (_, k) => `[v${k}]`).join('') + `xstack=inputs=${n}:layout=${layout.join('|')}:fill=black`;
    const name = path.join(OUT, `${pad(group[0].id)}-${pad(group[group.length - 1].id)}.png`);
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...inputs, '-filter_complex', fc, name]);
    console.log(path.relative(ROOT, name));
  }
  for (const r of rows) r.files.forEach((x) => fs.unlinkSync(x.file));
})();
