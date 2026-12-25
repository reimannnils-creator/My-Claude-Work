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
