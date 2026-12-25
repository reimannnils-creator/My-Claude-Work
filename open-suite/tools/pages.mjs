// Erzeugt apps/<id>/index.html aus tools/apps.json
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const apps = JSON.parse(fs.readFileSync(path.join(root, 'tools/apps.json'), 'utf8'));
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
for (const a of apps) {
  const dir = path.join(root, 'apps', a.id); fs.mkdirSync(dir, { recursive: true });
  const css = fs.existsSync(path.join(dir, 'app.css')) ? '<link rel="stylesheet" href="app.css">' : '';
  fs.writeFileSync(path.join(dir, 'index.html'), `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${a.name}</title>
<meta name="claude:search" content="${esc(a.desc)}">
<link rel="icon" href="../../shared/icons/${a.icon}.svg">
<link rel="stylesheet" href="../../shared/core.css">
${css}
<link rel="stylesheet" href="../../shared/studio.css">
</head>
<body>
<p style="margin:auto;color:#888;font:14px system-ui">${a.name} wird geladen …</p>
<noscript>${a.name} benötigt JavaScript.</noscript>
<script type="module" src="app.js"></script>
</body>
</html>
`);
}
console.log('ok', apps.length);
