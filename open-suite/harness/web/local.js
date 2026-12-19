// Einstellungen › Lokale Modelle (nur Desktop): Katalog mit 50 Modellen, Downloads, Start, Test, Entfernen.
const CLASSES = [['alle', 'Alle'], ['kompakt', 'Kompakt'], ['text', 'Text'], ['coding', 'Coding'], ['vision', 'Bild-Eingabe'], ['audio', 'Audio'], ['bildgen', 'Bildgenerierung'], ['server', 'Server']];
const gb = b => b == null ? '–' : (b / 1e9).toFixed(b >= 10e9 ? 0 : 1) + ' GB';

function init() {
  const { S, registerPane, h, esc, toast, savePrefs } = window.OH;
  if (!S.host.local) return;
  let filter = 'alle', q = '', data = null, paneEl = null;
  const live = new Map(); // id -> {done,total,speed}
  window.oh.on('local:event', ev => {
    if (ev.t === 'progress') live.set(ev.id, ev);
    if (ev.t === 'done') { live.delete(ev.id); toast('Geladen und geprüft: ' + ev.id); }
    if (ev.t === 'error') { live.delete(ev.id); toast('Fehler: ' + ev.message, 6000); }
    if (ev.t === 'cancelled') { live.delete(ev.id); toast('Angehalten. „Fortsetzen“ lädt den Rest.'); }
    if (ev.t === 'runtime' && ev.phase === 'ready') toast('Laufzeit bereit: ' + ev.name);
    if (paneEl?.isConnected) { if (ev.t === 'progress') patchRow(ev.id); else refresh(); }
  });
  function patchRow(id) {
    const r = paneEl.querySelector(`[data-row="${CSS.escape(id)}"] .pg`); const j = live.get(id); if (!r || !j) return;
    r.innerHTML = `<div class="bar"><i style="width:${(j.done / j.total * 100).toFixed(1)}%"></i></div><small>${gb(j.done)} von ${gb(j.total)}${j.speed ? ` · ${(j.speed / 1e6).toFixed(1)} MB/s` : ''}${j.file ? ' · ' + esc(j.file.split('/').pop()) : ''}</small>`;
  }
  async function refresh() { data = await S.host.local('list'); draw(); }
  function draw() {
    if (!paneEl?.isConnected) return;
    const body = paneEl.querySelector('.lm-body');
    const ms = data.models.filter(m => (filter === 'alle' || m.class === filter) && (!q || `${m.name} ${m.id} ${m.vendor}`.toLowerCase().includes(q)));
    paneEl.querySelector('.lm-sys').innerHTML = `${esc(data.platform)} · ${gb(data.ram)} Arbeitsspeicher · ${gb(data.free)} frei · Ablage: <code>${esc(data.dir)}</code>${data.running ? ` · <b style="color:var(--lime)">läuft: ${esc(data.running.id)}</b>` : ''}`;
    body.innerHTML = ms.map(m => {
      const j = live.get(m.id) || m.job;
      const st = j ? 'lädt' : m.installed ? (data.running?.id === m.id ? 'läuft' : 'installiert') : m.partial ? 'teilweise geladen' : !m.integrated ? 'nicht integriert' : '';
      const btns = !m.integrated ? '' : j ? `<button class="btn" data-a="cancel">Anhalten</button>`
        : m.installed ? `${m.runtime === 'llama.cpp' ? (data.running?.id === m.id ? '<button class="btn" data-a="stop">Stoppen</button><button class="btn pri" data-a="use">Im Chat nutzen</button>' : '<button class="btn pri" data-a="start">Starten</button>') : ''}<button class="btn" data-a="test">Testen</button><button class="btn danger" data-a="remove">Entfernen</button>`
        : `<button class="btn pri" data-a="download" ${!m.platforms?.some(p => data.platform.startsWith({ Windows: 'win32', macOS: 'darwin', Linux: 'linux' }[p])) ? 'disabled title="Nicht für diese Plattform"' : ''}>${m.partial ? 'Fortsetzen' : 'Laden'} · ${gb(m.size)}</button>`;
      return `<div class="lm-row" data-row="${esc(m.id)}">
        <div class="lm-main"><div class="lm-h"><b>${esc(m.name)}</b> <span class="lm-tag">${esc(m.class)}</span>${st ? ` <span class="lm-st ${m.installed ? 'ok' : ''}">${esc(st)}</span>` : ''}${!m.fits ? ' <span class="lm-st warn">mehr RAM nötig</span>' : ''}</div>
          <small>${esc(m.vendor)} (${esc(m.origin)}) · <code>${esc(m.id)}</code> · ${esc((m.modalities || []).join(', '))} · ${esc(m.runtime)} · Lizenz ${esc(m.license)} · RAM ab ${m.ram_gb ?? '–'} GB${m.vram_gb ? ` · VRAM ${m.vram_gb} GB` : ''} · ${esc((m.platforms || []).join(', '))}</small>
          ${m.note ? `<small class="lm-note">${esc(m.note)}</small>` : ''}
          <small><a href="${esc(m.source?.origin_repo || '#')}" target="_blank" rel="noopener">Quelle</a>${m.source?.download_repo && m.source.download_repo !== m.source.origin_repo ? ` · <a href="${esc(m.source.download_repo)}" target="_blank" rel="noopener">Datei</a>` : ''} · SHA-256 ${esc((m.files[0]?.sha256 || 'Archiv').slice(0, 12))}…</small>
          <div class="pg"></div><div class="lm-res" aria-live="polite"></div></div>
        <div class="lm-act">${btns}</div></div>`;
    }).join('') || '<p class="lead">Keine Modelle.</p>';
    for (const id of live.keys()) patchRow(id);
  }
  registerPane('local', async p => {
    paneEl = p;
    p.append(h(`<div><h3>Lokale Modelle</h3><p class="lead">50 geprüfte Modelle. Downloads werden mit der veröffentlichten SHA-256 geprüft, lassen sich anhalten und später fortsetzen. Vor dem Laden wird der freie Speicher geprüft. Lokale Modelle laufen ohne Internet; nichts verlässt das Gerät.</p><p class="lead lm-sys"></p></div>`));
    const bar = h(`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><div class="seg">${CLASSES.map(([k, l]) => `<button data-c="${k}" class="${k === filter ? 'on' : ''}">${l}</button>`).join('')}</div><input class="field" placeholder="Suchen" style="min-width:140px;flex:1"><label style="display:flex;gap:6px;align-items:center;color:var(--mute)"><input type="checkbox" id="lm-gpu"> GPU (Vulkan/Metal)</label></div>`);
    p.append(bar, h('<div class="lm-body group" style="padding:0 14px"></div>'));
    bar.querySelector('.seg').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; filter = b.dataset.c; bar.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
    bar.querySelector('input.field').oninput = e => { q = e.target.value.toLowerCase(); draw(); };
    p.querySelector('.lm-body').addEventListener('click', async e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const row = b.closest('[data-row]'); const id = row.dataset.row; const res = row.querySelector('.lm-res');
      b.disabled = true;
      try {
        if (b.dataset.a === 'download') { await S.host.local('download', id, {}); }
        if (b.dataset.a === 'cancel') await S.host.local('cancel', id);
        if (b.dataset.a === 'remove') { await S.host.local('remove', id); toast('Entfernt: ' + id); }
        if (b.dataset.a === 'start') { res.textContent = 'Starte llama-server …'; const r = await S.host.local('start', id, {}); res.textContent = `Läuft auf Port ${r.port} (Start in ${r.ms} ms).`; delete S.models.local; }
        if (b.dataset.a === 'stop') await S.host.local('stop');
        if (b.dataset.a === 'use') { savePrefs({ provider: 'local', model: id }); delete S.models.local; document.querySelector('#model-label').textContent = id; toast('Chat nutzt jetzt ' + id); }
        if (b.dataset.a === 'test') { res.textContent = 'Teste …'; const r = await S.host.local('test', id, {}); res.textContent = r.kind === 'tts' ? `✓ Sprachausgabe: ${r.seconds.toFixed(1)} s Audio in ${r.ms} ms` : r.kind === 'stt' ? `✓ Erkannt: „${r.text}“ (Vorlage: „${r.source}“, ${r.ms} ms)` : `✓ Antwort: „${(r.text || '').trim().slice(0, 300)}“ · ${r.ms} ms${r.timings ? ` · ${r.timings.predicted_per_second.toFixed(1)} Token/s` : ''}`; }
      } catch (err) { res.textContent = '✗ ' + err.message; }
      finally { b.disabled = false; if (!['test', 'start'].includes(b.dataset.a)) refresh(); else refresh(); }
    });
    const gpu = bar.querySelector('#lm-gpu');
    await refresh(); gpu.checked = data.gpu;
    gpu.onchange = async () => { await S.host.local('setGpu', gpu.checked); toast(gpu.checked ? 'GPU-Laufzeit wird beim nächsten Start genutzt.' : 'CPU-Laufzeit.'); };
  });
}
if (window.OH) init(); else document.addEventListener('oh:ready', init, { once: true });
