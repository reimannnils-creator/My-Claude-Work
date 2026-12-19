// Sucht zu einer Modell-ID passende GGUF-Repos und listet Dateien mit Größe und SHA-256 (LFS-oid).
const ids = process.argv.slice(2);
const j = async u => { const r = await fetch(u); return r.ok ? r.json() : null; };
for (const id of ids) {
  const [org, name] = id.split('/');
  const cands = [`${id}-GGUF`, `${org}/${name}-gguf`, `ggml-org/${name}-GGUF`, `bartowski/${org}_${name}-GGUF`, `bartowski/${name}-GGUF`, `unsloth/${name}-GGUF`, `lmstudio-community/${name}-GGUF`];
  const info = await j(`https://huggingface.co/api/models/${id}`);
  console.log(`\n## ${id} exists=${!!info} gated=${info?.gated} license=${info?.cardData?.license ?? (info?.tags||[]).find(t=>t.startsWith('license:'))}`);
  for (const c of cands) {
    const t = await j(`https://huggingface.co/api/models/${c}/tree/main?recursive=1`);
    if (!t) continue;
    const g = t.filter(f => /\.gguf$/i.test(f.path));
    if (!g.length) continue;
    console.log(`  repo ${c}: ` + g.map(f => `${f.path} ${(f.size/1e9).toFixed(2)}G`).filter(s=>/Q4_K_M|Q8_0|mmproj|q4_k_m|q8_0|MXFP4|f16/i.test(s)).slice(0,8).join(' | '));
    break;
  }
}
