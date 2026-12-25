// Baut je App EINE eigenständige index.html (Skripte, Stile und Symbol eingebettet, ohne Netz, per Doppelklick nutzbar):
// release/html/<Name>/index.html. Dieselben Dateien stecken in den Windows-, macOS- und iOS-Apps.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const suite = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { build, transform } = createRequire(path.join(suite, 'harness', 'package.json'))('esbuild');
const apps = JSON.parse(fs.readFileSync(path.join(suite, 'tools', 'apps.json'), 'utf8'));
const out = path.join(suite, 'release', 'html');
const only = process.argv.slice(2);
const uri = f => 'data:image/svg+xml;base64,' + fs.readFileSync(f).toString('base64');
for (const a of apps) {
  if (only.length && !only.includes(a.id)) continue;
  const dir = path.join(suite, 'apps', a.id), icon = uri(path.join(suite, 'shared', 'icons', a.icon + '.svg'));
  const js = await build({ entryPoints: [path.join(dir, 'app.js')], bundle: true, format: 'iife', minify: true, target: ['chrome110', 'safari16'], write: false, charset: 'utf8', legalComments: 'none',
    plugins: [{ name: 'symbol', setup(b) { b.onLoad({ filter: /app\.js$/ }, x => ({ contents: fs.readFileSync(x.path, 'utf8').replaceAll(`../../shared/icons/${a.icon}.svg`, icon), loader: 'js' })); } }] });
  const css = (await transform(['shared/core.css', `apps/${a.id}/app.css`, 'shared/studio.css'].map(f => fs.readFileSync(path.join(suite, f), 'utf8')).join('\n'), { loader: 'css', minify: true, target: ['chrome123', 'safari17.5'] })).code;
  const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${a.name}</title><meta name="description" content="${a.desc.replace(/"/g, '&quot;')}">
<link rel="icon" href="${icon}">
<style>${css.replace(/<\/style/gi, '<\\/style')}</style></head>
<body><noscript>${a.name} benötigt JavaScript.</noscript><script>${code}</script></body></html>
`;
  fs.mkdirSync(path.join(out, a.name), { recursive: true }); fs.writeFileSync(path.join(out, a.name, 'index.html'), html);
  console.log(`${a.name}/index.html ${(html.length / 1024).toFixed(0)} KB`);
}

// ---------- OpenHarness als eine Datei (Chat-Modus, eigene Schlüssel; dieselbe Datei steckt in der iOS-App) ----------
if (!only.length || only.includes('openharness')) {
  const H = path.join(suite, 'harness'), W = path.join(H, 'web'), read = f => fs.readFileSync(path.join(W, f));
  const mime = { '.svg': 'image/svg+xml', '.png': 'image/png', '.webm': 'video/webm', '.woff2': 'font/woff2' }; const cache = {};
  const data = f => cache[f] ||= `data:${mime[path.extname(f)]};base64,${read(f).toString('base64')}`;
  const inline = s => s.replace(/(?:\.\/)?((?:shared\/brand|fonts)\/[\w.-]+\.(?:svg|png|webm|woff2))/g, (m, f) => fs.existsSync(path.join(W, f)) ? data(f) : m);
  const prompt = fs.readdirSync(path.join(H, 'prompts')).sort().at(-1); const shim = path.join(H, 'web-local', 'shims.mjs');
  const r = await build({ stdin: { contents: `import './web-local/host-local.js'; import './web/app.js'; import './web/composer.js';`, resolveDir: H, loader: 'js' }, bundle: true, format: 'iife', minify: true, target: ['chrome110', 'safari16'], write: false, charset: 'utf8', legalComments: 'none',
    plugins: [{ name: 'eigenstaendig', setup(b) {
      b.onResolve({ filter: /^node:|pyrun\.mjs$/ }, () => ({ path: shim }));
      b.onLoad({ filter: /core[\\/]systemprompt\.mjs$/ }, x => ({ loader: 'js', contents: fs.readFileSync(x.path, 'utf8').replace(/^import .*node:.*$/gm, '').replace(/^const here = .*$/m, '').replace(/let TEMPLATE = null;/, `let TEMPLATE = ${JSON.stringify(fs.readFileSync(path.join(H, 'prompts', prompt), 'utf8').replace(/^<!--[\s\S]*?-->\s*/, ''))};`).replace(/  if \(!TEMPLATE\) TEMPLATE = .*\n/, '') }));
      b.onLoad({ filter: /harness[\\/]web[\\/]app\.js$/ }, x => ({ loader: 'js', contents: inline(fs.readFileSync(x.path, 'utf8')) }));
    } }] });
  const css = (await transform(['fonts.css', 'app.css', 'acb.css'].map(f => read(f).toString('utf8')).join('\n'), { loader: 'css', minify: true })).code;
  let html = read('index.html').toString('utf8').replace(/<link rel="stylesheet"[^>]*>\s*/g, '').replace(/<script type="module"[^>]*><\/script>\s*/g, '').replace(/<meta name="claude:search"[^>]*>\s*/, '');
  html = inline(html).replace('</head>', () => `<style>${inline(css).replace(/<\/style/gi, '<\\/style')}</style>\n</head>`).replace('</body>', () => `<script>${r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>\n</body>`);
  fs.mkdirSync(path.join(out, 'OpenHarness'), { recursive: true }); fs.writeFileSync(path.join(out, 'OpenHarness', 'index.html'), html);
  console.log(`OpenHarness/index.html ${(html.length / 1024).toFixed(0)} KB`);
}
