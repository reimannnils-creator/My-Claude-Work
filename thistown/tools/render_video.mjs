// Renders a story to a silent MP4 with several parallel headless browsers (software WebGL).
// Usage: node tools/render_video.mjs <story.json> <workdir> [--fps 30] [--w 1080] [--h 1920] [--workers 3] [--shadow 2048] [--q 0.95]
// Needs <workdir>/timings.json (from tools/tts.py) - without it durations are estimated.
// Writes: <workdir>/frames/*.jpg, <workdir>/video_silent.mp4, <workdir>/timeline.json
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { spawn, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const here = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !['--worker'].includes(args[i - 1])));
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const storyPath = pos[0], workdir = pos[1];
const fps = +opt('fps', 30), W = +opt('w', 1080), H = +opt('h', 1920), workers = +opt('workers', 3), shadow = +opt('shadow', 2048), q = +opt('q', 0.95);
const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));
const tpath = path.join(workdir, 'timings.json');
const timings = fs.existsSync(tpath) ? JSON.parse(fs.readFileSync(tpath, 'utf8')) : {};
const framesDir = path.join(workdir, 'frames');

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  page.on('console', (m) => { const t = m.text(); if (!/GL Driver|GPU stall/.test(t)) console.log('[page]', t); });
  page.on('pageerror', (e) => { console.error('[pageerror]', e.message); });
  await page.goto('file://' + path.resolve(here, '../engine/player.html'));
  const info = await page.evaluate(([s, t, o]) => window.initPlayer(s, t, o), [story, timings, { w: W, h: H, shadow }]);
  return { page, info };
}
const launch = () => chromium.launch({
  executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--allow-file-access-from-files'],
});

if (opt('worker', null) !== null) {
  // ---- worker: render frames k, k+workers, ...
  const k = +opt('worker'), n = +opt('count');
  const browser = await launch();
  const { page, info } = await openPage(browser);
  const total = Math.ceil(info.duration * fps);
  let done = 0;
  for (let i = k; i < total; i += n) {
    const t = i / fps;
    const data = await page.evaluate(([tt, qq]) => window.frameAt(tt, 'image/jpeg', qq), [t, q]);
    fs.writeFileSync(path.join(framesDir, 'f_' + String(i).padStart(5, '0') + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
    if (++done % 40 === 0) console.log(`[w${k}] ${i}/${total}`);
  }
  await browser.close();
  process.exit(0);
}

// ---- main
fs.mkdirSync(workdir, { recursive: true });
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });
const browser = await launch();
const { page, info } = await openPage(browser);
fs.writeFileSync(path.join(workdir, 'timeline.json'), JSON.stringify(info.timeline, null, 1));
await browser.close();
const total = Math.ceil(info.duration * fps);
console.log(`rendering ${total} frames (${info.duration.toFixed(1)}s @ ${fps}fps, ${W}x${H}) with ${workers} workers`);
const t0 = Date.now();
await Promise.all(Array.from({ length: workers }, (_, k) => new Promise((res, rej) => {
  const p = spawn(process.execPath, [fileURLToPath(import.meta.url), storyPath, workdir, '--fps', fps, '--w', W, '--h', H, '--shadow', shadow, '--q', q, '--worker', k, '--count', workers], { stdio: 'inherit' });
  p.on('exit', (c) => (c === 0 ? res() : rej(new Error('worker ' + k + ' exited ' + c))));
})));
console.log('frames done in ' + ((Date.now() - t0) / 1000).toFixed(0) + 's');
const out = path.join(workdir, 'video_silent.mp4');
const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', path.join(framesDir, 'f_%05d.jpg'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'inherit' });
if (r.status !== 0) { console.error('ffmpeg failed'); process.exit(1); }
console.log('wrote', out);
