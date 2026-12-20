// Bereitet harness/web für alle drei Hosts vor: kopiert gemeinsame Suite-Dateien nach web/shared
// und bündelt highlight.js (Kern + gängige Sprachen) als eine ESM-Datei nach web/vendor/hljs.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const suite = path.resolve(here, '..', '..');
const web = path.join(suite, 'harness', 'web');
const cp = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); };

for (const f of ['md.js', 'chartsvg.js', 'brand/openharness-mark.svg', 'brand/openharness-icon.png', 'brand/openharness-logo.svg', 'brand/openharness-background.svg', 'brand/openharness-logo-rauschen.png', 'brand/openharness-logo-chat.png', 'brand/openharness-logo-start.png', 'brand/openharness-eule.png', 'brand/openharness-logo-zu-eule.webm']) cp(path.join(suite, 'shared', f), path.join(web, 'shared', f));

cp(path.join(suite, 'harness', 'core', 'artifacts.mjs'), path.join(web, 'shared', 'artifacts.js'));

const LANGS = ['javascript', 'typescript', 'python', 'bash', 'shell', 'json', 'xml', 'css', 'scss', 'markdown', 'yaml', 'ini', 'sql', 'java', 'kotlin', 'swift', 'go', 'rust', 'c', 'cpp', 'csharp', 'php', 'ruby', 'diff', 'dockerfile', 'powershell', 'lua', 'r', 'plaintext', 'makefile', 'graphql', 'dart', 'scala', 'perl', 'objectivec'];
const entry = `import hljs from 'highlight.js/lib/core';\n` + LANGS.map((l, i) => `import l${i} from 'highlight.js/lib/languages/${l}';hljs.registerLanguage('${l}', l${i});`).join('\n') + `\nexport default hljs;\n`;
await build({ stdin: { contents: entry, resolveDir: path.join(suite, 'harness'), loader: 'js' }, bundle: true, format: 'esm', minify: true, outfile: path.join(web, 'vendor', 'hljs.js'), legalComments: 'eof', logLevel: 'warning' });
cp(path.join(suite, 'harness', 'node_modules', 'highlight.js', 'LICENSE'), path.join(web, 'vendor', 'hljs-LICENSE.txt'));
console.log('harness/web vorbereitet:', LANGS.length, 'Sprachen für Codeblöcke');
