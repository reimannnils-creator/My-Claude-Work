// Datei sichern: native Hülle (iOS), claude.ai-Artefakt („downloads“) oder gewöhnlicher Browser-Download.
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
export async function saveFile(name, blob) {
  const N = window.webkit?.messageHandlers?.open;
  if (N) { const id = Math.random().toString(36).slice(2), STEP = 3 * 1024 * 1024; for (let o = 0; o < blob.size || o === 0; o += STEP) await N.postMessage({ cmd: 'chunk', id, data: await b64(blob.slice(o, o + STEP)) }); return (await N.postMessage({ cmd: 'save', id, name })) === 'saved'; }
  if (window.claude?.use) { const d = await Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(() => r(null), 4000))]); if (d) { try { await d.save({ filename: name, data: blob }); return true; } catch (e) { if (e?.code === 'declined') return false; throw e; } } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
