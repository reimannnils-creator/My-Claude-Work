#!/usr/bin/env node
/* record.js — shots -> frames -> ffmpeg, with a controlled clock.
 *
 *   node record.js                 all 100 shots, 1920x1080, 40 fps
 *   node record.js --preview       720p, every 4th frame (10 fps), for checking
 *   node record.js --shot=033      one shot   (npm run shot -- 033)
 *   node record.js --shots=33-39   a range
 *   node record.js --workers=3     parallel browsers (default: CPU cores - 1)
 *
 * Every shot is opened in headless Chromium as shots/NNN.html?rec. For each
 * frame, record.js calls window.__setFrame(f) (lib/clock.js pauses every
 * animation and sets its time exactly), then takes a screenshot through the
 * DevTools protocol and pipes the JPEG bytes straight into ffmpeg's stdin.
 * No frame is ever written to disk. Each shot becomes its own H.264
 * segment; build.js joins the segments without re-encoding.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = __dirname;
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.findIndex((a) => a === '--' + name || a.startsWith('--' + name + '='));
  if (i < 0) return def;
  const a = args[i];
  if (a.includes('=')) return a.split('=').slice(1).join('=');
  const next = args[i + 1];
  return next && !next.startsWith('--') ? next : true;
};

const PREVIEW = !!opt('preview', false);
const STEP = PREVIEW ? 4 : 1;   // preview: every 4th frame (10 fps)
const SCALE = PREVIEW ? 2 / 3 : 1;
const QUALITY = parseInt(opt('quality', PREVIEW ? 85 : 94), 10);
const WORKERS = parseInt(opt('workers', Math.max(1, os.cpus().length - 1)), 10);
const OUT = path.join(ROOT, 'render', PREVIEW ? 'preview' : 'segments');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';

function pickShots() {
  let ids = T.shots.map((s) => s.id);
  const one = opt('shot', null);
  const range = opt('shots', null);
  if (one && one !== true) ids = [parseInt(one, 10)];
  if (range && range !== true) {
    ids = [];
    for (const part of String(range).split(',')) {
      const [a, b] = part.split('-').map((x) => parseInt(x, 10));
      for (let i = a; i <= (b || a); i++) ids.push(i);
    }
  }
  if (opt('missing', false)) ids = ids.filter((id) => !fs.existsSync(segPath(id)));
  return ids.map((id) => T.shots.find((s) => s.id === id));
}
const pad = (n) => String(n).padStart(3, '0');
const segPath = (id) => path.join(OUT, pad(id) + '.mp4');

function encoder(file, fps) {
  const w = Math.round(1920 * SCALE), h = Math.round(1080 * SCALE);
  const a = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-vf', `scale=${w}:${h}:flags=lanczos:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p`,
    '-c:v', 'libx264', '-preset', PREVIEW ? 'veryfast' : 'slow', '-crf', PREVIEW ? '23' : '15',
    '-tune', 'animation', '-g', String(Math.max(2, Math.round(fps * 2))), '-bf', '2', '-threads', '2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-video_track_timescale', '15360', '-r', String(fps),
    '-an', file,
  ];
  const p = spawn(FFMPEG, a, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c)))));
  return { p, done };
}

function countFrames(file) {
  const out = execFileSync(FFPROBE, ['-v', 'error', '-count_packets', '-select_streams', 'v:0',
    '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file]).toString().trim();
  return parseInt(out, 10);
}

async function launch() {
  return chromium.launch({
    args: [
      '--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text',
      '--font-render-hinting=none', '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
      '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required',
      '--disable-partial-raster', '--disable-accelerated-2d-canvas', '--disable-skia-runtime-opts',
    ],
  });
}

async function openShot(page, shot) {
  const errors = [];
  page.removeAllListeners('pageerror');
  page.removeAllListeners('console');
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const url = 'file://' + path.join(ROOT, 'shots', pad(shot.id) + '.html') + '?rec';
  // shots with many miniature iframes (film strip, mosaic) need a while to load
  await page.goto(url, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 180000, polling: 50 });
  await page.evaluate(() => document.fonts.ready);
  return errors;
}

async function recordShot(page, cdp, shot) {
  const t0 = Date.now();
  const errors = await openShot(page, shot);
  const fps = T.fps / STEP;
  const file = segPath(shot.id);
  const enc = encoder(file + '.part.mp4', fps);
  const clip = { x: 0, y: 0, width: 1920, height: 1080, scale: SCALE };
  let n = 0;
  for (let f = 0; f < shot.frames; f += STEP) {
    await page.evaluate((fr) => window.__setFrame(fr), f);
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg', quality: QUALITY, clip, optimizeForSpeed: true, captureBeyondViewport: false,
    });
    const buf = Buffer.from(data, 'base64');
    if (!enc.p.stdin.write(buf)) await new Promise((r) => enc.p.stdin.once('drain', r));
    n++;
  }
  enc.p.stdin.end();
  await enc.done;
  fs.renameSync(file + '.part.mp4', file);
  const got = countFrames(file);
  if (got !== n) throw new Error(`shot ${shot.id}: encoded ${got} frames, expected ${n}`);
  const secs = (Date.now() - t0) / 1000;
  if (errors.length) console.warn(`  ! shot ${pad(shot.id)} page errors:\n    ` + errors.join('\n    '));
  return { id: shot.id, frames: n, secs, errors };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const shots = pickShots();
  const queue = shots.slice().sort((a, b) => b.frames - a.frames); // longest first
  const workers = Math.min(WORKERS, queue.length);
  const t0 = Date.now();
  const results = [];
  console.log(`recording ${shots.length} shot(s) ${PREVIEW ? '(preview 720p, every 4th frame)' : '(1920x1080, ' + T.fps + ' fps)'} with ${workers} browser(s)`);
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const browser = await launch();
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    while (queue.length) {
      const shot = queue.shift();
      try {
        const r = await recordShot(page, cdp, shot);
        results.push(r);
        console.log(`  [w${w}] shot ${pad(shot.id)}  ${String(r.frames).padStart(4)} frames  ${r.secs.toFixed(1)} s  (${(r.frames / r.secs).toFixed(1)} fps)`);
      } catch (e) {
        console.error(`  [w${w}] shot ${pad(shot.id)} FAILED: ${e.message}`);
        results.push({ id: shot.id, failed: e.message });
      }
    }
    await browser.close();
  }));
  const total = (Date.now() - t0) / 1000;
  const failed = results.filter((r) => r.failed);
  const log = path.join(ROOT, 'render', PREVIEW ? 'times-preview.json' : 'times.json');
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(log, 'utf8')); } catch (e) { /* first run */ }
  for (const r of results) if (!r.failed) prev[pad(r.id)] = { frames: r.frames, secs: +r.secs.toFixed(2) };
  prev._lastRun = { shots: results.length, secs: +total.toFixed(1), workers, at: new Date().toISOString() };
  fs.writeFileSync(log, JSON.stringify(prev, null, 1));
  console.log(`done: ${results.length - failed.length}/${results.length} shots in ${total.toFixed(1)} s`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
