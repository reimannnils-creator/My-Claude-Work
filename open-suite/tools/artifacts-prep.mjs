// Baut je App einen eigenständigen Ordner für die Veröffentlichung als Artefakt (eigene URL, direkter Einstieg):
// build/artifacts/<id>/{index.html, app.js, app.css, shared/…}. Pfade ../../shared/ werden zu ./shared/.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const suite = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(suite, 'build', 'artifacts');
const apps = JSON.parse(fs.readFileSync(path.join(suite, 'tools', 'apps.json'), 'utf8'));
fs.rmSync(out, { recursive: true, force: true });
for (const a of apps) {
  const d = path.join(out, a.id); fs.mkdirSync(path.join(d, 'shared', 'icons'), { recursive: true });
  for (const f of fs.readdirSync(path.join(suite, 'apps', a.id))) fs.writeFileSync(path.join(d, f), fs.readFileSync(path.join(suite, 'apps', a.id, f), 'utf8').replaceAll('../../shared/', './shared/'));
  for (const f of ['core.js', 'core.css', 'studio.css', 'md.js', 'pdf.js', 'chartsvg.js', 'canvasfx.js']) fs.copyFileSync(path.join(suite, 'shared', f), path.join(d, 'shared', f));
  fs.copyFileSync(path.join(suite, 'shared', 'icons', a.icon + '.svg'), path.join(d, 'shared', 'icons', a.icon + '.svg')); fs.mkdirSync(path.join(d, 'shared', 'brand'), { recursive: true }); fs.copyFileSync(path.join(suite, 'shared', 'brand', 'openharness-background.svg'), path.join(d, 'shared', 'brand', 'openharness-background.svg'));
}
// OpenHarness Web als Artefakt (eingebautes Modell über sample)
const hw = path.join(suite, 'harness', 'web'); const hd = path.join(out, 'openharness');
fs.cpSync(hw, hd, { recursive: true });
console.log('Artefakt-Ordner:', fs.readdirSync(out).join(', '));
