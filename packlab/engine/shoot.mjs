// Renders jobs (JSON on stdin) in headless Chromium on the software GPU. stdout: one JSON line per job.
import { createRequire } from 'module';
import { spawn, execSync } from 'child_process';
import { writeFileSync } from 'fs';
const req = (() => { for (const p of [import.meta.url, '/opt/node22/lib/node_modules/', execSync('npm root -g').toString().trim() + '/']) { try { const r = createRequire(p); r.resolve('playwright'); return r; } catch {} } throw new Error('Playwright fehlt: npm i -g playwright'); })();
const { chromium } = req('playwright'); let inp = ''; for await (const c of process.stdin) inp += c; const { url, base, jobs } = JSON.parse(inp);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = async () => { const p = await b.newPage(); p.on('pageerror', e => console.error(String(e))); await p.goto(url + '/engine/shot.html'); await p.waitForFunction('window.ready'); return p; };
const stills = jobs.filter(j => !j.duration), films = jobs.filter(j => j.duration), say = (j, x) => console.log(JSON.stringify({ name: j.name, out: j.out, ...x }));
async function still(p, j) { try { if (j.ui) { const r = await p.evaluate(([a, o, w, h]) => window.ui(a, o, w, h), [base, j.ui, j.w, j.h]); writeFileSync(j.out, Buffer.from(r.png, 'base64')); say(j, { ok: true, warnings: r.report.problems, ui: r.report, tree: r.tree }); return; } await p.evaluate(([a, s, w, h]) => window.setup(a, s, w, h), [base, j.spec, j.w, j.h]); writeFileSync(j.out, Buffer.from(await p.evaluate(t => window.still(t), j.t || 0), 'base64')); say(j, { ok: true, warnings: await p.evaluate(() => window.warnings()), gpu: await p.evaluate(() => window.gpu()) }); } catch (e) { say(j, { ok: false, error: String(e.message || e).split('\n')[0] }); } }
const N = Math.min(3, stills.length), queue = [...stills]; await Promise.all(Array.from({ length: N }, async () => { const p = await page(); for (let j; (j = queue.shift());) await still(p, j); await p.close(); }));
for (const j of films) { // frames are split over several pages and written in order
  try { const n = Math.round(j.duration * j.fps), P = await Promise.all([0, 1, 2].map(page)); await Promise.all(P.map(p => p.evaluate(([a, s, w, h]) => window.setup(a, s, w, h), [base, { ...j.spec, duration: j.duration }, j.w, j.h])));
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${j.w}x${j.h}`, '-r', String(j.fps), '-i', '-', '-vf', 'vflip', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', j.out], { stdio: ['pipe', 'inherit', 'inherit'] }), end = new Promise((r, x) => ff.on('close', c => c ? x(new Error('ffmpeg ' + c)) : r()));
    for (let i = 0; i < n; i += P.length) for (const f of await Promise.all(P.map((p, k) => i + k < n ? p.evaluate(t => window.raw(t), (i + k) / j.fps) : null))) if (f && !ff.stdin.write(Buffer.from(f, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
    ff.stdin.end(); await end; say(j, { ok: true, frames: n, warnings: await P[0].evaluate(() => window.warnings()), gpu: await P[0].evaluate(() => window.gpu()) }); await Promise.all(P.map(p => p.close())); } catch (e) { say(j, { ok: false, error: String(e.message || e).split('\n')[0] }); } }
await b.close();
