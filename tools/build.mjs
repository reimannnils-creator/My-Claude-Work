// Baut aus src/gleisflitzer.src.html die eigenständige ../gleisflitzer.html
// (three.js, Spiel-Code und Schriften komplett eingebettet, keine Netzwerkzugriffe).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
let html = readFileSync(join(root, 'src/gleisflitzer.src.html'), 'utf8');

// 1) Schriften als base64-@font-face einbetten, externe Links entfernen
html = html.replace(/<link rel="(preconnect|stylesheet)"[^>]*>\s*/g, '');
const font = (pkg, file) =>
  readFileSync(join(here, 'node_modules/@fontsource', pkg, 'files', file)).toString('base64');
const face = (family, weight, pkg, file) =>
  `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:swap;` +
  `src:url(data:font/woff2;base64,${font(pkg, file)}) format("woff2")}`;
const fonts = [
  face('Lilita One', 400, 'lilita-one', 'lilita-one-latin-400-normal.woff2'),
  ...[700, 800, 900].map((w) => face('Nunito', w, 'nunito', `nunito-latin-${w}-normal.woff2`)),
].join('\n  ');
html = html.replace('<style>\n', `<style>\n  ${fonts}\n`);

// 2) Spiel-Skript herausziehen, CDN-Import durch gebündeltes three.js ersetzen
const re = /<script type="module">([\s\S]*?)<\/script>/;
const m = html.match(re);
if (!m) throw new Error('Modul-Skript nicht gefunden');
const importBlock = /let THREE;\s*try \{\s*THREE = await import\([^)]*\);\s*\} catch \(e\) \{[\s\S]*?throw e;\s*\}\n/;
if (!importBlock.test(m[1])) throw new Error('three.js-Importblock nicht gefunden');
const entry = `import * as THREE from 'three';\n` + m[1].replace(importBlock, '');

const out = await build({
  stdin: { contents: entry, resolveDir: here, loader: 'js' },
  bundle: true, format: 'esm', minify: true, target: 'es2022', write: false, legalComments: 'none',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
html = html.replace(re, () => `<script type="module">\n${js}</script>`);

writeFileSync(join(root, 'gleisflitzer.html'), html);
console.log('gleisflitzer.html:', (html.length / 1024).toFixed(0), 'KB');
