// Baut die zwölf Windows-Apps (je eine .exe, WebView2) und den gemeinsamen Installer. Läuft unter Linux, macOS und Windows.
// Voraussetzungen: Go ≥ 1.24, go-winres (go install github.com/tc-hib/go-winres@latest), für den Installer makensis.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const S = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), W = path.join(S, 'native', 'windows'), OUT = path.join(S, 'release', 'windows');
const V = fs.readFileSync(path.join(S, 'VERSION'), 'utf8').trim(); const apps = JSON.parse(fs.readFileSync(path.join(S, 'tools', 'apps.json'), 'utf8'));
const go = process.env.GO || 'go'; const bin = execFileSync(go, ['env', 'GOPATH'], { encoding: 'utf8' }).trim(); const winres = path.join(bin, 'bin', 'go-winres' + (process.platform === 'win32' ? '.exe' : ''));
fs.rmSync(path.join(OUT, 'apps'), { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'apps'), { recursive: true });
fs.copyFileSync(path.join(S, 'native', 'shared', 'selftest.js'), path.join(W, 'embed', 'selftest.js'));
for (const a of apps) {
  fs.copyFileSync(path.join(S, 'release', 'html', a.name, 'index.html'), path.join(W, 'embed', 'app.html'));
  fs.writeFileSync(path.join(W, 'embed', 'app.json'), JSON.stringify({ id: a.id, name: a.name }));
  const icon = path.join(S, 'native', 'icons', a.id, 'win-256.png'); const res = path.join(os.tmpdir(), `winres-${a.id}.json`);
  fs.writeFileSync(res, JSON.stringify({ RT_GROUP_ICON: { '#1': { '0000': path.relative(os.tmpdir(), icon).replaceAll('\\', '/') } }, RT_MANIFEST: { '#1': { '0409': { identity: { name: `OpenSuite.${a.name}`, version: V + '.0' }, description: a.name, 'minimum-os': 'win10', 'execution-level': 'as invoker', 'dpi-awareness': 'per monitor v2', 'use-common-controls-v6': true, 'long-path-aware': true } } }, RT_VERSION: { '#1': { '0000': { fixed: { file_version: V + '.0', product_version: V + '.0' }, info: { '0407': { ProductName: a.name, FileDescription: a.name, FileVersion: V, ProductVersion: V, CompanyName: 'Open Suite', OriginalFilename: a.name + '.exe', LegalCopyright: 'Open Suite' } } } } } }));
  execFileSync(winres, ['make', '--in', res, '--arch', 'amd64', '--out', path.join(W, 'rsrc')], { stdio: 'inherit' });
  execFileSync(go, ['build', '-trimpath', '-ldflags', '-H windowsgui -s -w', '-o', path.join(OUT, 'apps', a.name + '.exe'), '.'], { cwd: W, stdio: 'inherit', env: { ...process.env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' } });
  console.log(`${a.name}.exe ${(fs.statSync(path.join(OUT, 'apps', a.name + '.exe')).size / 1e6).toFixed(1)} MB`);
}
if (process.argv.includes('--setup')) { execFileSync('makensis', ['-V2', `-DVER=${V}`, path.join(W, 'setup.nsi')], { stdio: 'inherit' }); console.log('Installer gebaut'); }
