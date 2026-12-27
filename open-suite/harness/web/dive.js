// Dive in OpenHarness. Auf dem Mac ist Dive ein eigenes Programm mit dem Ring um den Zeiger: Hier wird es geöffnet, und hier kommen
// die Aufgaben an, die es abgibt. Wo es die Mac-App nicht gibt, läuft die Fassung unten: Live-Verständnis eines freigegebenen Fensters über die Zeit, deutsche Spracheingabe,
// gesprochene, unterbrechbare Antworten. Jede Quelle wird einzeln freigegeben; Stopp beendet alles.
import { swirl } from './swirl.js';
const COLORS = [['rot', [210, 40, 40]], ['orange', [235, 140, 30]], ['gelb', [235, 215, 40]], ['grün', [40, 170, 70]], ['türkis', [30, 180, 180]], ['blau', [40, 90, 220]], ['violett', [140, 60, 200]], ['rosa', [235, 120, 180]], ['braun', [130, 80, 40]], ['schwarz', [20, 20, 20]], ['grau', [128, 128, 128]], ['weiß', [245, 245, 245]]];
const colorName = ([r, g, b]) => COLORS.reduce((best, [n, [R, G, B]]) => { const d = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2; return d < best[1] ? [n, d] : best; }, ['?', 1e9])[0];
const GW = 32, GH = 20; // Raster für die Änderungserkennung

function init() {
  const { S, h, esc, toast, modal, confirmDialog } = window.OH;
  if (!S.info?.features?.dive || !window.oh) return;
  window.OH.registerPane('dive', async p => {
    if (S.info.features.diveApp?.installed) return appPane(p);
    const mac = window.oh.platform === 'darwin';
    p.append(h(`<div><h3>Dive</h3><p class="lead">Dive verfolgt ein freigegebenes Fenster live, hört auf deutsche Fragen und antwortet gesprochen. Es merkt sich nur die letzten 5 Minuten als Bildfolge auf diesem Gerät; Stopp löscht sie.</p></div>`),
      h(`<div class="group">${mac ? '<div class="r"><div class="l"><b>Dive für den Mac</b><small>Bedient deinen Mac mit Maus und Tastatur. Auf diesem Mac nicht gefunden, gesucht wird im Ordner „Programme“.</small></div></div>' : '<div class="r"><div class="l"><b>Auf diesem System</b><small>Dive sieht zu, hört zu und antwortet. Maus und Tastatur bedient es bisher nur auf dem Mac.</small></div></div>'}
      <div class="r"><div class="l"><b>Quellen</b><small>Fenster (Pflicht), Mikrofon (optional), Systemton (eigene Freigabe; unter Linux nicht verfügbar).</small></div></div>
      <div class="r"><div class="l"><b>Spracherkennung</b><small>Lokal mit Whisper (Lokale Modelle › Audio), sonst ElevenLabs Scribe mit eigenem Schlüssel.</small></div></div>
      <div class="r"><div class="l"><b>Sprachausgabe</b><small>Lokal mit der Piper-Stimme „Thorsten“, sonst ElevenLabs. Reinreden unterbricht sofort.</small></div></div>
      <div class="r"><div class="l"><b>Modell</b><small>Für Bildfragen ein Modell mit Bildeingabe wählen (z. B. Ministral 3, Gemma 3 4B, Claude, GPT, Gemini).</small></div></div>
      <div class="r"><div class="l"><b>Aktionen</b><small>Alles, was etwas verändert (Klicks, Eingaben, Skripte, Dateien), braucht deine Freigabe.</small></div></div></div>`));
  });
  function appPane(p) {
    p.append(h('<div><h3>Dive</h3><p class="lead">Dive hört dir zu und bedient deinen Mac: echter Zeiger, echte Klicks. 3× Esc öffnet und schließt den Ring, eine Berührung am Touchpad oder „Stopp“ hält sofort an.</p></div>'));
    const g = h(`<div class="group"><div class="r"><div class="l"><b>Ring</b><small data-s></small></div><button class="btn pri" data-a="ring"></button></div>
      <div class="r"><div class="l"><b>Antworten vorlesen</b><small>Mit einer Stimme von macOS. Reinreden unterbricht sofort.</small></div><div class="seg" data-a="speaks"><button data-v="0">Aus</button><button data-v="1">An</button></div></div>
      <div class="r"><div class="l"><b>Freigaben, Schlüssel und Modell</b><small>Bedienungshilfen, Bildschirmaufnahme, Mikrofon und der eigene Anthropic-Schlüssel stehen in Dive selbst.</small></div><button class="btn" data-a="settings">Dive-Einstellungen …</button></div>
      <div class="r"><div class="l"><b>Fenster mitverfolgen</b><small data-w></small></div></div>
      <div class="r"><div class="l"><b>Aufgaben an OpenHarness</b><small>Braucht Dive den eigenen Browser, deinen Projektordner oder einen Befehl, gibt es die Aufgabe hierher ab. Sie läuft als eigener Chat mit deinem Modell und deinen Freigaben.</small></div></div></div>`);
    const draw = () => {
      if (!g.isConnected && g.dataset.on) return document.removeEventListener('oh:dive', draw);
      g.dataset.on = 1; const a = S.info.features.diveApp || {}, open = a.phase && a.phase !== 'zu';
      g.querySelector('[data-s]').textContent = !a.connected ? 'Dive läuft gerade nicht.' : !a.ready ? 'Es fehlt noch eine Freigabe oder der Schlüssel.' : { zu: 'Bereit.', hört: 'Hört zu.', denkt: 'Denkt nach.', arbeitet: 'Arbeitet gerade.', angehalten: 'Angehalten. Ein Klick auf den Ring macht weiter.' }[a.phase] || '';
      g.querySelector('[data-a=ring]').textContent = open ? 'Schließen' : 'Öffnen';
      g.querySelector('[data-w]').textContent = a.watching ? `Verfolgt gerade „${a.watching}“.` : 'Sag „Verfolge das Fenster“ und später zum Beispiel „Was war vor zwei Minuten zu sehen?“. Die Bilder bleiben im Arbeitsspeicher und sind gelöscht, sobald du den Ring schließt.';
      g.querySelectorAll('[data-a=speaks] button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!a.speaks));
    };
    g.onclick = e => { const b = e.target.closest('button'), a = e.target.closest('[data-a]')?.dataset.a; if (!b) return; if (a === 'ring') D.app(); if (a === 'settings') D.app('settings'); if (a === 'speaks') D.app('speaks', b.dataset.v === '1'); };
    p.append(g); draw(); document.addEventListener('oh:dive', draw);
  }
  const D = window.OH.dive = { active: false, paused: false, t0: 0, frames: [], events: [], transcript: [], status: 'aus', sources: [] };
  let vstream = null, mstream = null, actx = null, video = null, timer = null, prevGrid = null, audioEl = null, speaking = false, busy = false;
  const now = () => (performance.now() - D.t0) / 1000;

  // ---------- Bedienleiste ----------
  const btn = h(`<button class="chip" id="dive-chip" title="Dive: Fenster live mitverfolgen und per Sprache fragen">${swirl()}<span>Dive</span></button>`);
  document.querySelector('#project-chip').before(btn);
  const own = () => !!S.info.features.diveApp?.installed; // die Mac-App
  btn.onclick = () => own() ? toggleApp() : D.active ? null : start();
  const bar = h(`<div class="dive glass" id="dive" hidden role="region" aria-label="Dive">
    <span class="dv-live">${swirl()}Dive</span><span class="dv-src"></span><span class="dv-st" aria-live="polite"></span>
    <button class="btn" data-a="pause">Pause</button><button class="btn danger" data-a="stop">Stopp</button>
    <div class="dv-tr" aria-live="polite"></div></div>`);
  document.querySelector('main').append(bar);
  bar.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'stop') stop('Von dir beendet.'); if (b.dataset.a === 'pause') pause(!D.paused); });
  window.oh.on('dive:event', ev => {
    if (ev.t === 'app') { S.info.features.diveApp = ev.state; showApp(); }
    if (ev.t === 'task') task(ev);
    if (ev.t === 'task-stop' && ev.id === current) window.OH.stopRun(false);
    if (ev.t === 'stop-all' && D.active) stop('Alles angehalten.'); });
  const setStatus = (s) => { D.status = s; (D.hist ||= []).push([Math.round(performance.now()), s]); bar.querySelector('.dv-st').textContent = { hört: 'Hört zu', erkennt: 'Erkennt Sprache …', denkt: 'Denkt nach …', spricht: 'Spricht (einfach reinreden unterbricht)', pause: 'Pausiert', aus: '' }[s] || s; bar.dataset.st = s; };
  const drawSources = () => { bar.querySelector('.dv-src').innerHTML = D.sources.map(s => `<span class="dv-s" title="${esc(s.detail || '')}">${esc(s.label)}</span>`).join(''); };
  const addLine = (who, text) => { D.transcript.push({ t: now(), who, text }); const tr = bar.querySelector('.dv-tr'); tr.append(h(`<div class="${who}"><b>${who === 'du' ? 'Du' : 'Dive'}</b> <small>${now().toFixed(1)} s</small> ${esc(text)}</div>`)); while (tr.children.length > 4) tr.firstChild.remove(); };

  // ---------- Die Mac-App ----------
  async function toggleApp(what = S.info.features.diveApp.phase === 'zu' ? 'open' : 'close', on = true) {
    btn.disabled = true;
    try { S.info.features.diveApp = await window.oh.invoke('dive:order', what, on); showApp(); } catch (e) { toast(String(e.message).replace(/^.*Error: /, ''), 6000); }
    btn.disabled = false;
  }
  D.app = toggleApp;
  let last = '';
  function showApp() {
    const a = S.info.features.diveApp || {}, open = own() && a.phase && a.phase !== 'zu';
    if (own()) { btn.classList.toggle('on', !!open); btn.dataset.st = a.phase || ''; btn.title = open ? 'Dive schließen (3× Esc)' : 'Dive öffnen (3× Esc)'; btn.setAttribute('aria-label', btn.title); }
    if (a.phase === 'arbeitet' && last !== 'arbeitet') { btn.classList.remove('flash'); void btn.offsetWidth; btn.classList.add('flash'); }
    last = a.phase; document.dispatchEvent(new CustomEvent('oh:dive', { detail: a }));
  }
  let current = null, mine = null;
  async function task({ id, text }) { // Dive gibt eine Aufgabe ab
    const back = r => window.oh.invoke('dive:answer', id, r);
    if (S.running) return back({ error: 'In OpenHarness läuft gerade noch eine andere Antwort.' });
    if (!window.OH.prefs.model) return back({ error: 'In OpenHarness ist noch kein Modell gewählt.' });
    if (!mine || S.cur?.id !== mine) window.OH.newChat(); // eigene Chats von dir bleiben unberührt
    current = id;
    const wait = e => { back({ text: `OpenHarness wartet auf eine Freigabe („${e.detail.name}“). Die gibt nur die Person selbst, im Fenster von OpenHarness. Danach steht das Ergebnis dort im Chat. Mach hier nicht weiter.` }); window.oh.invoke('dive:front'); };
    document.addEventListener('oh:approval', wait, { once: true });
    let failed = null; const root = S.info.settings.root, n = S.cur?.messages?.length || 0;
    try { const out = await window.OH.ask(text, [], { mode: 'Dive', dive: { task: true }, ...(root ? { workMode: 'code', project: root } : {}) }); mine = S.cur?.id; if (!out || (S.cur?.messages?.length || 0) <= n + 1) failed = document.querySelector('.notice.error:last-of-type span')?.textContent || 'OpenHarness hat keine Antwort bekommen.'; back(failed ? { error: failed } : { text: out }); }
    catch (e) { back({ error: e.message }); }
    document.removeEventListener('oh:approval', wait); current = null;
  }
  showApp(); window.oh.invoke('dive:ready');

  // ---------- Start: Quelle wählen, einzeln freigeben ----------
  async function start() {
    if (!S.cur && !window.OH.prefs.model) return toast('Bitte zuerst ein Modell mit Bildeingabe wählen.');
    const list = await window.oh.invoke('dive:sources');
    const box = h(`<div class="pop" style="position:static;width:min(760px,94vw);max-height:86vh;padding:18px;display:flex;flex-direction:column;gap:12px">
      <h3 style="margin:0">Dive starten</h3><p style="margin:0;color:var(--mute)">Wähle genau ein Fenster. Dive sieht nur dieses Fenster, solange die Freigabe läuft, und merkt sich die letzten 5 Minuten als Bildfolge auf diesem Gerät.</p>
      <div class="dv-grid">${list.map(s => `<button class="dv-pick" data-id="${esc(s.id)}"><img alt="" src="${s.thumb}"><span>${esc(s.name)}</span></button>`).join('') || '<p>Keine Fenster gefunden.</p>'}</div>
      <label class="dv-opt"><input type="checkbox" id="dv-mic" checked> Mikrofon für Fragen (Deutsch)</label>
      <label class="dv-opt"><input type="checkbox" id="dv-sys"> Systemton der Quelle mithören (eigene Freigabe)</label>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-c>Abbrechen</button><button class="btn pri" data-go disabled>Freigeben und starten</button></div></div>`);
    const m = modal(box); let pick = null;
    box.querySelector('.dv-grid').onclick = e => { const b = e.target.closest('.dv-pick'); if (!b) return; box.querySelectorAll('.dv-pick').forEach(x => x.classList.toggle('on', x === b)); pick = list.find(s => s.id === b.dataset.id); box.querySelector('[data-go]').disabled = false; };
    box.querySelector('[data-c]').onclick = () => m.close();
    box.querySelector('[data-go]').onclick = async () => {
      const mic = box.querySelector('#dv-mic').checked; let sys = box.querySelector('#dv-sys').checked;
      m.close();
      if (sys) sys = await confirmDialog('Systemton freigeben?', `Dive hört dann den Ton von „${pick.name}“ bzw. des Systems mit. Diese Freigabe gilt nur für diese Sitzung und endet mit Stopp.`, 'Systemton freigeben');
      try { await begin(pick, { mic, sys }); } catch (err) { stop(); toast('Dive: ' + err.message, 6000); }
    };
  }
  D.begin = begin;
  async function begin(src, { mic = true, sys = false } = {}) {
    const armed = await window.oh.invoke('dive:arm', src.id, sys);
    vstream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: sys && armed.audioSupported });
    vstream.getVideoTracks()[0].addEventListener('ended', () => stop('Freigabe vom System beendet.'));
    D.sources = [{ label: 'Fenster: ' + src.name.slice(0, 40), kind: 'video', detail: src.name }];
    if (sys) D.sources.push(armed.audioSupported && vstream.getAudioTracks().length ? { label: 'Systemton', kind: 'system' } : { label: 'Systemton nicht verfügbar', kind: 'none', detail: 'Unter Linux kann Electron keinen Systemton aufnehmen.' });
    if (mic) {
      try { await window.oh.invoke('dive:micAccess'); mstream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); D.sources.push({ label: 'Mikrofon', kind: 'mic', detail: mstream.getAudioTracks()[0].label }); }
      catch (e) { mstream = null; D.sources.push({ label: 'Mikrofon nicht verfügbar', kind: 'none', detail: e.message }); }
    }
    video = document.createElement('video'); video.muted = true; video.srcObject = vstream; await video.play();
    D._cap = window.ImageCapture ? new ImageCapture(vstream.getVideoTracks()[0]) : null;
    D.active = true; D.paused = false; D.t0 = performance.now(); D.frames = []; D.events = []; D.transcript = []; prevGrid = null;
    bar.hidden = false; btn.classList.add('on'); drawSources(); bar.querySelector('.dv-tr').innerHTML = '';
    setStatus('hört');
    timer = setInterval(sample, 1000);
    startVAD();
    window.oh.invoke('dive:state', { active: true, sources: D.sources.map(s => s.label) });
    toast('Dive läuft. Frag einfach.');
  }

  // ---------- Bildfolge & Änderungserkennung ----------
  const small = document.createElement('canvas'); small.width = GW; small.height = GH; const sctx = small.getContext('2d', { willReadFrequently: true });
  const big = document.createElement('canvas'); const bctx = big.getContext('2d');
  let grabbing = false;
  async function sample() {
    if (D.paused || !vstream || grabbing) return;
    // ImageCapture liefert Bilder auch dann, wenn das OpenHarness-Fenster verdeckt ist
    let src = video;
    const st = D.stats ||= { ticks: 0, grab: 0, fail: 0 }; st.ticks++;
    grabbing = true;
    try { if (D._cap) { src = await D._cap.grabFrame(); st.grab++; } } catch (e) { st.fail++; st.err = String(e.message || e); src = video; } finally { grabbing = false; }
    if (!src) return;
    const vw = src.videoWidth || src.width, vh = src.videoHeight || src.height;
    if (!vw || !D.active) return;
    const t = now();
    sctx.drawImage(src, 0, 0, GW, GH);
    const px = sctx.getImageData(0, 0, GW, GH).data;
    let changed = 0, minX = GW, minY = GH, maxX = -1, maxY = -1, sum = [0, 0, 0], cnt = 0;
    if (prevGrid) for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = (y * GW + x) * 4; const d = Math.abs(px[i] - prevGrid[i]) + Math.abs(px[i + 1] - prevGrid[i + 1]) + Math.abs(px[i + 2] - prevGrid[i + 2]);
      if (d > 60) { changed++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); sum[0] += px[i]; sum[1] += px[i + 1]; sum[2] += px[i + 2]; cnt++; }
    }
    const score = changed / (GW * GH);
    const first = !prevGrid;
    prevGrid = px.slice();
    const lastKey = D.frames.at(-1);
    if (first || score > 0.01 || t - (lastKey?.t || 0) > 10) {
      const w = Math.min(window.OH.prefs.provider === 'local' ? 448 : 768, vw), hh = Math.round(vh * w / vw);
      big.width = w; big.height = hh; bctx.drawImage(src, 0, 0, w, hh);
      const data = big.toDataURL('image/jpeg', .8).split(',')[1];
      const where = cnt ? `${['oben', 'Mitte', 'unten'][Math.min(2, Math.floor((minY + maxY) / 2 / GH * 3))]} ${['links', 'mittig', 'rechts'][Math.min(2, Math.floor((minX + maxX) / 2 / GW * 3))]}` : '';
      const ev = first ? { t, kind: 'start', text: 'Beginn der Freigabe' } : score > 0.01 ? { t, kind: 'change', score, where, color: cnt ? colorName(sum.map(v => v / cnt)) : null, text: `Änderung ${(score * 100).toFixed(0)} % der Fläche, ${where}${cnt ? ', neue Farbe überwiegend ' + colorName(sum.map(v => v / cnt)) : ''}` } : null;
      if (ev) D.events.push(ev);
      D.frames.push({ t, data, change: !!ev && ev.kind === 'change' });
      const cutoff = t - 300; while (D.frames.length && D.frames[0].t < cutoff) D.frames.shift(); while (D.events.length && D.events[0].t < cutoff) D.events.shift();
    }
  }
  // Frage → passende Momente: Zeitangaben auswerten, sonst die Änderungen in Reihenfolge
  function pickFrames(q, tq) {
    let t1 = tq, t0 = Math.max(0, tq - 300);
    const m = /vor\s+(\d+(?:[.,]\d+)?)\s*(sekunden|s|minuten|min)/i.exec(q);
    if (m) { const v = parseFloat(m[1].replace(',', '.')) * (/min/i.test(m[2]) ? 60 : 1); t0 = Math.max(0, tq - v - 4); t1 = tq - v + 4; }
    else if (/gerade|eben|jetzt|aktuell/i.test(q)) t0 = Math.max(0, tq - 15);
    else if (/anfang|zu beginn|am start/i.test(q)) t1 = Math.min(tq, 20);
    const win = D.frames.filter(f => f.t >= t0 && f.t <= t1);
    const ch = win.filter(f => f.change);
    let sel = [win[0], ...ch, win.at(-1)].filter(Boolean);
    sel = [...new Map(sel.map(f => [f.t, f])).values()].sort((a, b) => a.t - b.t);
    const maxN = window.OH.prefs.provider === 'local' ? 4 : 8;
    if (sel.length > maxN) { const mid = sel.slice(1, -1); const step = mid.length / (maxN - 2); sel = [sel[0], ...Array.from({ length: maxN - 2 }, (_, i) => mid[Math.floor(i * step)]), sel.at(-1)]; }
    return { frames: sel, events: D.events.filter(e => e.t >= t0 - .5 && e.t <= t1 + .5) };
  }

  // ---------- Sprache: Pegel-VAD, Unterbrechen ----------
  function startVAD() {
    actx = new AudioContext({ sampleRate: 16000 });
    const proc = actx.createScriptProcessor(2048, 1, 1);
    let floor = 0.004, on = false, buf = [], quiet = 0, loud = 0;
    const feed = x => {
      if (D.paused || !D.active) return;
      let rms = 0; for (let i = 0; i < x.length; i++) rms += x[i] * x[i]; rms = Math.sqrt(rms / x.length);
      const dur = x.length / 16000;
      if (!on) { floor = floor * .97 + Math.min(rms, .05) * .03; buf.push(new Float32Array(x)); if (buf.length > 4) buf.shift(); }
      const th = Math.max(0.012, floor * 3.2);
      if (rms > th) { loud += dur; quiet = 0; if (!on && loud > 0.15) { on = true; if (speaking) interrupt(); } }
      else { loud = 0; if (on) quiet += dur; }
      if (on) buf.push(new Float32Array(x));
      if (on && quiet > 0.75) { on = false; quiet = 0; const n = buf.reduce((s, b) => s + b.length, 0); const pcm = new Float32Array(n); let o = 0; for (const b of buf) { pcm.set(b, o); o += b.length; } buf = []; if (n / 16000 > 0.5) utterance(pcm); }
    };
    proc.onaudioprocess = e => feed(new Float32Array(e.inputBuffer.getChannelData(0)));
    // Testzugang: speist Samples in denselben Erkennungsweg wie das Mikrofon (16 kHz mono)
    D.injectPCM = pcm => { const all = new Float32Array(pcm.length + 16000); all.set(pcm); for (let i = 0; i < all.length; i += 2048) feed(all.subarray(i, i + 2048)); };
    if (mstream) { actx.createMediaStreamSource(mstream).connect(proc); proc.connect(actx.destination); }
    D._vad = proc;
  }
  function interrupt() {
    if (audioEl) { audioEl.pause(); audioEl.src = ''; audioEl = null; }
    speaking = false; if (S.running) window.OH.stopRun(false);
    addLine('od', '(unterbrochen)'); setStatus('hört');
  }
  async function utterance(pcm) {
    const tq = now();
    setStatus('erkennt');
    let r; try { r = await window.oh.invoke('dive:stt', pcm, 16000); } catch (e) { toast(e.message, 6000); setStatus('hört'); return; }
    const text = (r.text || '').replace(/\[.*?\]|\(.*?\)/g, '').trim();
    if (!text || text.length < 2) { setStatus('hört'); return; }
    D.lastStt = r; addLine('du', text);
    if (busy) { // während eine Antwort entsteht: neue Frage ersetzt die alte
      window.OH.stopRun(false); await new Promise(r2 => setTimeout(r2, 300));
    }
    await answer(text, tq);
  }
  D.ask = (text) => answer(text, now());
  // Fortlaufende Änderungen (Video, Animation) zu Abschnitten zusammenfassen, damit das Protokoll kurz bleibt
  function compress(events) {
    const out = []; let g = null;
    const flush = () => { if (!g) return; out.push(g.n === 1 ? `- t=${g.a.toFixed(1)} s: ${g.text}` : `- t=${g.a.toFixed(1)}–${g.b.toFixed(1)} s: ${g.n} fortlaufende Änderungen, überwiegend ${[...g.colors].join('/')}, Bereiche ${[...g.where].slice(0, 4).join(', ')}`); g = null; };
    for (const e of events) {
      if (e.kind !== 'change') { flush(); out.push(`- t=${e.t.toFixed(1)} s: ${e.text}`); continue; }
      if (g && e.t - g.b <= 1.6 && g.colors.has(e.color)) { g.b = e.t; g.n++; g.where.add(e.where); }
      else { flush(); g = { a: e.t, b: e.t, n: 1, text: e.text, colors: new Set([e.color]), where: new Set([e.where]) }; }
    }
    flush();
    return out.length > 24 ? [...out.slice(0, 4), `- … ${out.length - 20} weitere Abschnitte …`, ...out.slice(-16)] : out;
  }
  async function answer(text, tq) {
    busy = true; setStatus('denkt');
    const { frames, events } = pickFrames(text, tq);
    const log = compress(events).join('\n') || '- keine Änderungen erkannt';
    const msg = `Gesprochene Frage bei t=${tq.toFixed(1)} s: „${text}“\n\nBeobachteter Ausschnitt: ${D.sources[0]?.detail || 'Fenster'}, Zeitraum 0–${now().toFixed(1)} s${D.paused ? ' (mit Pausen)' : ''}.\nÄnderungsereignisse in Reihenfolge:\n${log}\n\nAngehängt: ${frames.length} Schlüsselbilder in zeitlicher Reihenfolge (${frames.map((f, i) => `Bild ${i + 1}: t=${f.t.toFixed(1)} s`).join(', ')}).`;
    const atts = frames.map((f, i) => ({ name: `bild-${i + 1}-t${f.t.toFixed(1)}s.jpg`, mime: 'image/jpeg', data: f.data }));
    let out;
    try { out = await window.OH.ask(msg, atts, { mode: 'Dive', dive: { active: true, sources: D.sources.map(s => s.label) } }); }
    catch (e) { toast(e.message); busy = false; setStatus('hört'); return; }
    busy = false;
    if (!D.active) return;
    if (!out) { setStatus('hört'); return; }
    addLine('od', out);
    D.lastAnswer = out;
    await speak(out);
  }
  async function speak(text) {
    setStatus('spricht'); speaking = true;
    try {
      const r = await window.oh.invoke('dive:tts', text.replace(/[*_`#>|]/g, '').slice(0, 1200));
      if (!speaking) return;
      const url = URL.createObjectURL(new Blob([r.data], { type: r.mime }));
      audioEl = new Audio(url); D.lastTts = r.engine;
      await audioEl.play();
      await new Promise(res => { audioEl.onended = res; audioEl.onpause = res; });
    } catch (e) { D.ttsError = e.message; toast('Sprachausgabe: ' + e.message, 5000); }
    speaking = false; audioEl = null; if (D.active) setStatus(D.paused ? 'pause' : 'hört');
  }
  function pause(p) {
    D.paused = p; bar.querySelector('[data-a=pause]').textContent = p ? 'Fortsetzen' : 'Pause';
    vstream?.getVideoTracks().forEach(t => t.enabled = !p); mstream?.getAudioTracks().forEach(t => t.enabled = !p);
    if (p && audioEl) audioEl.pause();
    D.events.push({ t: now(), kind: p ? 'pause' : 'resume', text: p ? 'Beobachtung pausiert (Lücke)' : 'Beobachtung fortgesetzt' });
    setStatus(p ? 'pause' : 'hört');
  }
  function stop(reason) {
    const was = D.active;
    D.active = false; clearInterval(timer); timer = null;
    for (const s of [vstream, mstream]) s?.getTracks().forEach(t => t.stop());
    vstream = mstream = null;
    try { D._vad?.disconnect(); actx?.close(); } catch {}
    actx = null; if (video) { video.srcObject = null; video = null; }
    if (audioEl) { audioEl.pause(); audioEl = null; } speaking = false;
    if (S.running && was) window.OH.stopRun(false);
    D.frames = []; D.events = []; D.sources = []; prevGrid = null;
    bar.hidden = true; btn.classList.remove('on'); setStatus('aus');
    window.oh.invoke('dive:state', { active: false, sources: [] });
    if (was) toast('Dive beendet. ' + (reason || '') + ' Bildfolge gelöscht.');
  }
  D.stop = stop; D.pause = pause; D.say = speak;
  D.tracksLive = () => [vstream, mstream].filter(Boolean).flatMap(s => s.getTracks()).filter(t => t.readyState === 'live').length;
}
if (window.OH) init(); else document.addEventListener('oh:ready', init, { once: true });
