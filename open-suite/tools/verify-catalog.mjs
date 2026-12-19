// Prüft alle 50 Katalogeinträge gegen die Hugging-Face-API und schreibt harness/catalog/models.json.
// Je Datei: exakter Pfad, Größe, SHA-256 (veröffentlichte LFS-oid), Download-URL. Je Modell: Lizenz, Gating, Herkunftsrepo.
import fs from 'node:fs'; import path from 'node:path';
import { SPEC } from './catalog-spec.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const H = 'https://huggingface.co';
const get = async u => { for (let i = 0; i < 3; i++) { const r = await fetch(u); if (r.ok) return r.json(); if (r.status === 404 || r.status === 401) return null; await new Promise(s => setTimeout(s, 1500)); } return null; };
const post = async (u, body) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.ok ? r.json() : null; };
const toRe = s => { const m = /^\/(.*)\/([a-z]*)$/.exec(s); return m ? new RegExp(m[1], m[2]) : null; };
const PLAT = { 'llama.cpp': ['Windows', 'macOS', 'Linux'], 'whisper.cpp': ['Windows', 'macOS', 'Linux'], 'stable-diffusion.cpp': ['Windows', 'macOS', 'Linux'], piper: ['Windows', 'macOS', 'Linux'], 'sherpa-onnx': ['Windows', 'macOS', 'Linux'], 'diffusers (Python)': ['Windows', 'macOS', 'Linux'], 'transformers (Python)': ['Windows', 'macOS', 'Linux'] };
const out = [], problems = [];
async function resolve(repo, wanted) {
  const exact = wanted.filter(w => !toRe(w)), pats = wanted.map(toRe).filter(Boolean);
  let files = [];
  if (exact.length) files = (await post(`${H}/api/models/${repo}/paths-info/main`, { paths: exact, expand: true })) || [];
  if (pats.length) { const tree = (await get(`${H}/api/models/${repo}/tree/main?recursive=1`)) || []; for (const re of pats) { const f = tree.find(t => re.test(t.path)); if (f) files.push(f); } }
  return files.map(f => ({ path: f.path, size: f.size, sha256: f.lfs?.oid || null, oid_git: f.oid, url: `${H}/${repo}/resolve/main/${f.path.split('/').map(encodeURIComponent).join('/')}` }));
}
for (const s of SPEC) {
  const originId = s.id.split(':')[0];
  const info = await get(`${H}/api/models/${originId}`);
  const dlInfo = await get(`${H}/api/models/${s.dl.repo}`);
  const files = await resolve(s.dl.repo, s.dl.files);
  const mm = s.dl.mm ? (await resolve(s.dl.repo, [s.dl.mm]))[0] : null;
  const alt = s.dl.alt ? await resolve(s.dl.repo, s.dl.alt) : [];
  const lic = info?.cardData?.license || (info?.tags || []).find(t => t.startsWith('license:'))?.slice(8) || 'unbekannt';
  const licName = info?.cardData?.license_name;
  const ok = !!info && !!dlInfo && files.length === s.dl.files.length && files.every(f => f.size) && (!s.dl.mm || mm);
  if (!ok) problems.push(`${s.id}: origin=${!!info} dl=${!!dlInfo} files=${files.length}/${s.dl.files.length} mm=${!!mm}`);
  const bytes = files.reduce((a, f) => a + f.size, 0) + (mm?.size || 0);
  const gb = bytes / 1e9;
  out.push({
    id: s.id, name: s.name, vendor: s.vendor, origin: s.origin, class: s.cls, modalities: s.mod, runtime: s.rt,
    integrated: s.integrated !== false, license: licName ? `${lic} (${licName})` : lic, gated: info?.gated || dlInfo?.gated || false,
    source: { origin_repo: `${H}/${originId}`, download_repo: `${H}/${s.dl.repo}`, last_modified: dlInfo?.lastModified || null, sha: dlInfo?.sha || null },
    files, projector: mm, variants: alt,
    size_bytes: bytes, size_gb: +gb.toFixed(2),
    ram_gb: +(Math.ceil((gb * 1.15 + (s.rt === 'llama.cpp' ? 0.6 : 0.4)) * 2) / 2).toFixed(1),
    vram_gb_full_offload: +(Math.ceil((gb * 1.1 + 0.5) * 2) / 2).toFixed(1),
    platforms: PLAT[s.rt], note: s.note || '',
    format: files[0]?.path.split('.').pop() || '', verified: ok, verified_at: new Date().toISOString(),
  });
  process.stdout.write(ok ? '.' : 'X');
}
fs.writeFileSync(path.join(root, 'harness/catalog/models.json'), JSON.stringify({ generated: new Date().toISOString(), count: out.length, models: out }, null, 1));
console.log(`\n${out.length} Einträge, ${out.filter(m => m.verified).length} verifiziert`);
if (problems.length) console.log('Probleme:\n' + problems.join('\n'));
