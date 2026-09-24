// Baut rushy/index.html: bettet three.min.js in src/rushy.src.html ein.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, 'src/rushy.src.html'), 'utf8');
const three = readFileSync(join(here, 'node_modules/three/build/three.min.js'), 'utf8');
const marker = '/*__THREE__*/';
if (!src.includes(marker)) throw new Error('Marker fehlt in src/rushy.src.html');
const out = src.replace(marker, () => three.replace(/<\/script/gi, '<\\/script'));
writeFileSync(join(here, 'index.html'), out);
console.log(`index.html geschrieben (${(out.length / 1024).toFixed(0)} KB)`);
