// Build: bündelt src/main.js (oder --entry) zu EINER offline lauffähigen HTML-Datei.
// Aufruf:
//   node build.mjs                          -> dist/domnic-dash-offline.html
//   node build.mjs --entry src/dev/x.js --out /pfad/x.html [--dev]
//   node build.mjs --watch
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const has = (name) => args.includes(name);

const root = path.dirname(new URL(import.meta.url).pathname);
const entry = path.resolve(root, arg('--entry', 'src/main.js'));
const out = path.resolve(root, arg('--out', 'dist/domnic-dash-offline.html'));
const dev = has('--dev');
const title = arg('--title', 'Domnic Dash');

async function buildOnce() {
  const t0 = Date.now();
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    target: ['chrome100', 'edge100', 'firefox100', 'safari15'],
    minify: !dev,
    sourcemap: dev ? 'inline' : false,
    write: false,
    outdir: 'out',
    legalComments: 'none',
    loader: {
      '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl',
      '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'text', '.glsl': 'text',
    },
    define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"', __DEV__: dev ? 'true' : 'false' },
    logLevel: 'warning',
  });
  let js = '', css = '';
  for (const f of result.outputFiles) {
    if (f.path.endsWith('.js')) js += f.text;
    else if (f.path.endsWith('.css')) css += f.text;
  }
  js = js.replace(/<\/script/gi, '<\\/script');
  css = css.replace(/<\/style/gi, '<\\/style');
  const tpl = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const html = tpl
    .replace('%TITLE%', () => title)
    .replace('/*%CSS%*/', () => css)
    .replace('/*%JS%*/', () => js);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`[build] ${path.relative(root, out)}  ${(html.length / 1024).toFixed(0)} KB  (${Date.now() - t0} ms)`);
}

if (has('--watch')) {
  await buildOnce().catch((e) => console.error(e.message));
  let timer = null;
  fs.watch(path.join(root, 'src'), { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => buildOnce().catch((e) => console.error(e.message)), 150);
  });
} else {
  await buildOnce();
}
