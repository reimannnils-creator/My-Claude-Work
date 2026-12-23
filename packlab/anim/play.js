// Page of a finished animation file: opens scenes, plays them in real time with sound, and hands single frames to the recorder.
import { Stage, load } from './index.js';

const LABEL = { name: 'Name', sub: 'Unterzeile', title: 'Titel', say: 'Text', item: 'Item', rare: 'Zusatz', from: 'Level vorher', to: 'Level nachher', message: 'Meldung', step: 'Schritt', line: 'Satz', big: 'Großes Wort', sign: 'Schild', top: 'Oben', left: 'Linker Knopf', right: 'Rechter Knopf', load: 'Ladetext', mod: 'Paket', ver: 'Version', play: 'Knopf', one: 'Untertitel 1', moral: 'Untertitel 2', end: 'Schluss' };

export async function boot(scenes, $ = id => document.getElementById(id)) {
  const data = JSON.parse($('assets').textContent); $('assets').textContent = ''; await load(data); for (const [n, t] of Object.entries(data.text || {})) if (scenes[n]) scenes[n].text = { ...scenes[n].text, ...t }; let cur = null, seq = 0;
  async function open(name, w, h, samples) {
    const def = scenes[name]; if (!def) throw new Error('Szene fehlt: ' + name); const n = ++seq, old = $('view'), c = document.createElement('canvas'); c.id = 'view'; old.replaceWith(c); cur?.stage.r.forceContextLoss(); cur?.stage.r.dispose(); w ||= def.w; h ||= def.h;
    const stage = new Stage(c, w, h); stage.clear = !!def.clear; stage.cuts = def.cuts || []; if (def.shutter !== undefined) stage.shutter = def.shutter; const upd = await def.make({ stage, w, h, k: w / def.w, scene: stage.scene, cam: stage.cam, post: () => stage.post }); if (n !== seq) return null;
    cur = { name, def, stage, upd, samples: samples || 2, canvas: c }; return cur;
  }
  const frame = (t, n) => cur.stage.frame(t, cur.def.fps, n || cur.samples, cur.upd);
  const api = window.anim = { scenes, data, open, frame, get cur() { return cur; }, list: () => Object.keys(scenes),
    async send(i, n, url) { const c = cur, { w, h } = c.stage, gl = c.stage.r.getContext(); frame(i / c.def.fps, n); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); const r = await fetch(url, { method: 'POST', body: px }); if (!r.ok) throw new Error('Bild nicht angenommen'); },
    async still(t, n, url) { frame(t, n); const b = await new Promise(r => cur.canvas.toBlob(r, 'image/png')); const r = await fetch(url, { method: 'POST', body: b }); if (!r.ok) throw new Error('Bild nicht angenommen'); } };
  if (document.body.dataset.quiet || location.hash === '#aufnahme') { window.ready = true; return api; }
  ui(api, $); window.ready = true; return api;
}

function ui(api, $) {
  const names = api.list(), snd = new Audio(); let name = '', playing = true, start = 0, at = 0, last = 0, slow = 0, busy = false, on = true, now = null; const E = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const menu = $('menu'); let head = ''; const btn = names.map(n => { const d = api.scenes[n]; if (d.group && d.group !== head) menu.append(E('h2', '', head = d.group)); const b = E('button', 'item'); b.append(E('b', '', d.title || n), E('small', '', `${d.dur.toFixed(1).replace('.', ',')} s${d.clear ? ' · durchsichtig' : ''}`)); if (d.note) b.title = d.note; b.onclick = () => go(n); menu.append(b); return b; }); if (names.length < 2) document.body.classList.add('single');
  const bar = $('bar'), play = $('play'), time = $('time'), vol = $('sound');
  async function go(n, same) { busy = true; if (!same) { fields(n); say(api.scenes[n].note || ''); } name = n; btn.forEach((b, i) => b.setAttribute('aria-current', names[i] === n)); $('stage').classList.toggle('clear', !!api.scenes[n].clear); const d = api.scenes[n], W = Math.min(d.w, Math.round($('stage').clientWidth * Math.min(2, devicePixelRatio))), k = Math.min(1, Math.max(.4, W / d.w)); $('stage').style.aspectRatio = `${d.w}/${d.h}`; now = await api.open(n, Math.round(d.w * k / 2) * 2, Math.round(d.h * k / 2) * 2, d.live || 3); if (!now) return; snd.pause(); const s = api.data.sound?.[n]; snd.src = s || ''; snd.loop = false; at = 0; start = performance.now(); slow = 0; bar.max = d.dur; busy = false; set(true); history.replaceState(null, '', '#' + n); }
  function set(p) { playing = p; play.textContent = p ? 'Pause' : 'Abspielen'; start = performance.now() - at * 1000; if (p && on && snd.src && at < now.def.dur) { snd.currentTime = at; snd.play().catch(() => {}); } else snd.pause(); }
  play.onclick = () => set(!playing); bar.oninput = () => { at = +bar.value; set(false); draw(); }; vol.onclick = () => { on = !on; vol.textContent = on ? 'Ton an' : 'Ton aus'; vol.setAttribute('aria-pressed', on); set(playing); }; addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); set(!playing); } });
  $('stage').onclick = () => set(!playing); const draw = () => { api.frame(at); time.textContent = `${Math.min(at, now.def.dur).toFixed(1).replace('.', ',')} / ${now.def.dur.toFixed(1).replace('.', ',')} s`; bar.value = at; };
  const tick = q => { requestAnimationFrame(tick); if (busy || !now || !playing) return; const D = now.def.dur + (now.def.gap ?? .6); at = (q - start) / 1000; if (at >= D) { at = 0; start = q; if (on && snd.src) { snd.currentTime = 0; snd.play().catch(() => {}); } } const a = performance.now(); if (at <= now.def.dur) draw(); else if (now.def.clear) draw(); const b = performance.now() - a; slow = slow * .9 + b * .1; if (slow > 26 && now.samples > 1) { now.samples--; slow = 10; } }; requestAnimationFrame(tick);
  // own words: every text of a scene can be changed, the scene is built again
  const form = $('text'), save = $('save'); let typing = 0;
  function fields(n) { const d = api.scenes[n], keys = Object.keys(d.text || {}); form.replaceChildren(...keys.map((k, i) => { const l = E('label', '', LABEL[k] || `Text ${i + 1}`), f = E(d.choices?.[k] ? 'select' : 'input'); for (const [v, x] of Object.entries(d.choices?.[k] || {})) f.append(Object.assign(E('option', '', x), { value: v })); f.value = d.text[k]; f.maxLength = 60; f.name = k; f.oninput = () => { d.text[k] = f.value || ' '; clearTimeout(typing); typing = setTimeout(() => { if (name === n && !recording) go(n, true); }, 500); }; f.onkeydown = e => e.stopPropagation(); l.append(f); return l; })); form.hidden = !keys.length; }
  // the film is played once in full size while the browser records picture and sound
  let recording = false; const kinds = d => (d.clear ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']).find(x => window.MediaRecorder?.isTypeSupported(x));
  async function record() {
    const n = name, d = api.scenes[n], type = kinds(d); if (recording || !type) { say(type ? '' : 'Dieser Browser kann keine Videos aufnehmen.'); return; } recording = busy = true; save.disabled = true; snd.pause(); say('Aufnahme läuft …');
    try {
      const c = await api.open(n, d.w, d.h, 4), st = c.canvas.captureStream(d.fps), tracks = [...st.getVideoTracks()]; let ac, src; if (api.data.sound?.[n]) try { ac = new AudioContext(); const b = atob(api.data.sound[n].split(',')[1]), buf = await ac.decodeAudioData(Uint8Array.from(b, x => x.charCodeAt(0)).buffer), out = ac.createMediaStreamDestination(); src = ac.createBufferSource(); src.buffer = buf; src.connect(out); tracks.push(...out.stream.getAudioTracks()); await ac.resume(); } catch { src = null; }
      const rec = new MediaRecorder(new MediaStream(tracks), { mimeType: type, videoBitsPerSecond: 24e6 }), parts = []; rec.ondataavailable = e => e.data.size && parts.push(e.data); const end = new Promise(r => { rec.onstop = r; }); api.frame(0); rec.start(500); src?.start(); const t0 = performance.now(); let k = 0;
      await new Promise(done => { const step = () => { const t = (performance.now() - t0) / 1000; if (t >= d.dur) return done(); api.frame(t); k++; say(`Aufnahme läuft … ${Math.round(t / d.dur * 100)} %`); requestAnimationFrame(step); }; requestAnimationFrame(step); }); rec.stop(); await end; ac?.close();
      const a = E('a'), url = URL.createObjectURL(new Blob(parts, { type })); a.href = url; a.download = `${n}.${type.includes('mp4') ? 'mp4' : 'webm'}`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); api.last = { size: parts.reduce((s, p) => s + p.size, 0), type, frames: k }; const fps = k / d.dur; say(fps < d.fps * .8 ? `Gespeichert, aber nur ${Math.round(fps)} Bilder pro Sekunde. Auf einem schnelleren Gerät wird es flüssiger.` : 'Video gespeichert.');
    } catch (e) { say('Aufnahme nicht möglich: ' + (e.message || e)); } finally { recording = false; save.disabled = false; go(n, true); }
  }
  const say = x => { $('note').textContent = x; }; save.onclick = record;
  go(names.includes(location.hash.slice(1)) ? location.hash.slice(1) : names[0]);
}
