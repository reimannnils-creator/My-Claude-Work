#!/usr/bin/env node
/* tools/lint.js — automatic review checks over a sample of frames of every shot.
 *
 *   node tools/lint.js 1-100          (default: all shots)
 *   node tools/lint.js 30-42 --n=12   12 sample frames per shot (default 10)
 *
 * For every shot it plays through to ~n sample frames (like the recorder does) and checks
 *   - page errors / console errors
 *   - the subtitle band (y > 950) is empty when the shot is opened with ?nosubs
 *     (anything drawn there is reported with its frame and extent)
 *   - no visible text smaller than 20 px (miniature iframes excluded)
 *   - nothing important outside the stage margins (visible text closer than 60 px to the left/right edge)
 * Results -> render/lint.json and a short list on stdout.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));
const pad = (n) => String(n).padStart(3, '0');
const argv = process.argv.slice(2);
const flags = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v === undefined ? true : v]; }));
const ids = [];
for (const a of argv.filter((x) => !x.startsWith('--'))) { const [x, y] = a.split('-').map(Number); for (let i = x; i <= (y || x); i++) ids.push(i); }
if (!ids.length) for (let i = 1; i <= 100; i++) ids.push(i);
const N = parseInt(flags.n || '10', 10);

(async () => {
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--allow-file-access-from-files', '--disable-partial-raster', '--disable-accelerated-2d-canvas'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const report = {};
  for (const id of ids) {
    const shot = T.shots.find((s) => s.id === id);
    const file = path.join(ROOT, 'shots', pad(id) + '.html');
    if (!fs.existsSync(file)) { report[id] = { missing: true }; console.log(`${pad(id)} MISSING`); continue; }
    const errs = [];
    page.removeAllListeners('pageerror'); page.removeAllListeners('console');
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    const issues = { errors: errs, band: [], small: [], margin: [] };
    try {
      await page.goto('file://' + file + '?rec&nosubs', { waitUntil: 'load', timeout: 180000 });
      await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 180000, polling: 50 });
    } catch (e) { issues.errors.push('NOT READY'); report[id] = issues; console.log(`${pad(id)} NOT READY ${errs.join(' | ')}`); continue; }
    const frames = [];
    for (let k = 0; k < N; k++) frames.push(Math.min(shot.frames - 1, Math.round((k / (N - 1)) * (shot.frames - 1))));
    for (const f of frames) {
      await page.evaluate((x) => window.__setFrame(x), f);
      // 1. subtitle band: anything that is not the background
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 950, width: 1920, height: 130, scale: 0.5 } });
      const raw = require('child_process').execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { input: Buffer.from(data, 'base64'), maxBuffer: 1 << 26 });
      let n = 0, minx = 1e9, maxx = -1, miny = 1e9, maxy = -1;
      const w = 960;
      for (let i = 0; i < raw.length; i += 3) {
        const d = Math.abs(raw[i] - 13) + Math.abs(raw[i + 1] - 13) + Math.abs(raw[i + 2] - 13);
        if (d > 24) { n++; const p = i / 3; const x = p % w, y = Math.floor(p / w); if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; }
      }
      if (n > 12) issues.band.push({ f, px: n, box: [minx * 2, 950 + miny * 2, maxx * 2, 950 + maxy * 2] });
      // 2./3. text size and margins
      const info = await page.evaluate(() => {
        const out = { small: [], margin: [] };
        const stage = document.querySelector('.stage');
        const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
        const seen = new Set();
        while (walker.nextNode()) {
          const tn = walker.currentNode;
          if (!tn.textContent.trim()) continue;
          const el = tn.parentElement;
          if (!el || seen.has(el) || el.closest('iframe, .subs, canvas, .mini-placeholder')) continue;
          seen.add(el);
          const cs = getComputedStyle(el);
          let op = 1, p = el;
          while (p && p !== document.body) { op *= parseFloat(getComputedStyle(p).opacity); p = p.parentElement; }
          if (op < 0.15 || cs.visibility === 'hidden' || cs.display === 'none') continue;
          const r = document.createRange(); r.selectNodeContents(tn);
          const b = r.getBoundingClientRect();
          if (b.width < 2 || b.height < 2) continue;
          // text clipped by an overflow:hidden ancestor is not visible: skip if the centre is outside the stage
          const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
          if (cx < 0 || cx > 1920 || cy < 0 || cy > 1080) continue;
          // effective on-screen size: font size times the accumulated scale of the ancestors
          let sc = 1; p = el;
          while (p && p !== document.body) { const m = new DOMMatrix(getComputedStyle(p).transform === 'none' ? undefined : getComputedStyle(p).transform); sc *= Math.hypot(m.a, m.b); const s2 = getComputedStyle(p).scale; if (s2 && s2 !== 'none') sc *= parseFloat(s2.split(' ')[0]) || 1; p = p.parentElement; }
          const fs = parseFloat(cs.fontSize) * sc;
          const txt = tn.textContent.trim().slice(0, 30);
          if (fs < 19.5) out.small.push({ t: txt, fs: +fs.toFixed(1) });
          if ((b.left < 60 || b.right > 1860) && op > 0.5) out.margin.push({ t: txt, l: Math.round(b.left), r: Math.round(b.right) });
        }
        return out;
      });
      if (info.small.length) issues.small.push({ f, items: info.small.slice(0, 4) });
      if (info.margin.length) issues.margin.push({ f, items: info.margin.slice(0, 3) });
    }
    report[id] = issues;
    const bad = issues.errors.length + issues.band.length + issues.small.length + issues.margin.length;
    console.log(`${pad(id)} ${bad ? 'ISSUES' : 'ok'}${issues.errors.length ? '  errors: ' + issues.errors.join(' | ') : ''}${issues.band.length ? `  band@${issues.band.map((x) => x.f).join(',')}` : ''}${issues.small.length ? `  small@${issues.small.map((x) => x.f + ':' + x.items[0].t + '(' + x.items[0].fs + 'px)').join(' ; ')}` : ''}${issues.margin.length ? `  margin@${issues.margin.map((x) => x.f).join(',')}` : ''}`);
  }
  await browser.close();
  fs.mkdirSync(path.join(ROOT, 'render'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'render', 'lint.json'), JSON.stringify(report, null, 1));
})();
