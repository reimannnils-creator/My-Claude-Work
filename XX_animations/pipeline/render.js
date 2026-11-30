// Renders an episode: steps scene.html frame by frame in headless Chromium and
// pipes the frames into ffmpeg together with audio/mix.wav.
//
//   node render.js <episode-dir>                         -> out/<name>.mp4
//   node render.js <episode-dir> --stills 1.5,4,9 --out /tmp/stills   (PNG preview frames)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : def;
};

(async () => {
  const dir = path.resolve(process.argv[2]);
  const tl = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json')));
  const fps = tl.fps;
  const fmtFile = path.join(dir, 'format.json');
  const fmt = fs.existsSync(fmtFile) ? JSON.parse(fs.readFileSync(fmtFile)) : { w: 1080, h: 1920 };
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: fmt.w, height: fmt.h }, deviceScaleFactor: 1 });
  let failed = false;
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => { console.error('[pageerror]', e.message); failed = true; });
  await page.addInitScript(t => { window.TIMELINE = t; }, tl);
  await page.addInitScript(f => { window.FORMAT = f; }, fmt);
  await page.goto('file://' + path.join(dir, 'scene.html'));
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });

  const stills = (arg('--stills', '') || '').split(',').filter(Boolean).map(Number);
  if (stills.length) {
    const out = arg('--out', path.join(dir, 'out', 'stills'));
    fs.mkdirSync(out, { recursive: true });
    for (const t of stills) {
      const b64 = await page.evaluate(t => { window.__frame(t); return document.getElementById('c').toDataURL('image/jpeg', 0.99).slice(23); }, t);
      fs.writeFileSync(path.join(out, `t${t.toFixed(2).padStart(6, '0')}.png`), Buffer.from(b64, 'base64'));
    }
    console.log('stills ->', out);
    await browser.close();
    process.exit(failed ? 1 : 0);
  }

  const name = path.basename(dir);
  const outFile = path.join(dir, 'out', name + '.mp4');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const frames = Math.ceil(tl.total * fps);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-i', path.join(dir, 'audio', 'mix.wav'), '-t', String(frames / fps),
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', String(fmt.crf || 14), '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', String(fps),
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise(r => ff.on('close', r));
  const t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    const b64 = await page.evaluate(i => {
      window.__frame(i / window.TIMELINE.fps);
      return document.getElementById('c').toDataURL('image/jpeg', 0.99).slice(23);
    }, i);
    if (!ff.stdin.write(Buffer.from(b64, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 90 === 0) console.log(`frame ${i}/${frames}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await done;
  await browser.close();
  console.log('done ->', outFile, `(${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  process.exit(failed ? 1 : 0);
})();
