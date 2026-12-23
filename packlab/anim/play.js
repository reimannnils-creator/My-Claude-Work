// Page of a finished animation file: opens scenes, plays them in real time with sound, and hands single frames to the recorder.
import { Stage, load } from './index.js';
import { clamp } from './core.js';

export async function boot(scenes, $ = id => document.getElementById(id)) {
  const data = JSON.parse($('assets').textContent); $('assets').textContent = ''; await load(data); let cur = null, seq = 0;
  async function open(name, w, h, samples) {
    const def = scenes[name]; if (!def) throw new Error('Szene fehlt: ' + name); const n = ++seq, old = $('view'), c = document.createElement('canvas'); c.id = 'view'; old.replaceWith(c); cur?.stage.r.forceContextLoss(); cur?.stage.r.dispose(); w ||= def.w; h ||= def.h;
    const stage = new Stage(c, w, h); stage.clear = !!def.clear; if (def.shutter !== undefined) stage.shutter = def.shutter; const upd = await def.make({ stage, w, h, k: w / def.w, scene: stage.scene, cam: stage.cam, post: () => stage.post }); if (n !== seq) return null;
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
  const names = api.list(), snd = new Audio(); let playing = true, start = 0, at = 0, last = 0, slow = 0, busy = false, on = true, now = null; const E = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const menu = $('menu'); const btn = names.map(n => { const d = api.scenes[n], b = E('button', 'item'); b.append(E('b', '', d.title || n), E('small', '', `${d.dur.toFixed(1).replace('.', ',')} s${d.clear ? ' · durchsichtig' : ''}`)); if (d.note) b.title = d.note; b.onclick = () => go(n); menu.append(b); return b; }); if (names.length < 2) document.body.classList.add('single');
  const bar = $('bar'), play = $('play'), time = $('time'), vol = $('sound');
  async function go(n) { busy = true; btn.forEach((b, i) => b.setAttribute('aria-current', names[i] === n)); $('stage').classList.toggle('clear', !!api.scenes[n].clear); const d = api.scenes[n], W = Math.min(d.w, Math.round($('stage').clientWidth * Math.min(2, devicePixelRatio))), k = Math.min(1, Math.max(.4, W / d.w)); $('stage').style.aspectRatio = `${d.w}/${d.h}`; now = await api.open(n, Math.round(d.w * k / 2) * 2, Math.round(d.h * k / 2) * 2, d.live || 3); if (!now) return; snd.pause(); const s = api.data.sound?.[n]; snd.src = s || ''; snd.loop = false; at = 0; start = performance.now(); slow = 0; bar.max = d.dur; busy = false; set(true); history.replaceState(null, '', '#' + n); }
  function set(p) { playing = p; play.textContent = p ? 'Pause' : 'Abspielen'; start = performance.now() - at * 1000; if (p && on && snd.src && at < now.def.dur) { snd.currentTime = at; snd.play().catch(() => {}); } else snd.pause(); }
  play.onclick = () => set(!playing); bar.oninput = () => { at = +bar.value; set(false); draw(); }; vol.onclick = () => { on = !on; vol.textContent = on ? 'Ton an' : 'Ton aus'; vol.setAttribute('aria-pressed', on); set(playing); }; addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); set(!playing); } });
  $('stage').onclick = () => set(!playing); const draw = () => { api.frame(at); time.textContent = `${at.toFixed(1).replace('.', ',')} / ${now.def.dur.toFixed(1).replace('.', ',')} s`; bar.value = at; };
  const tick = q => { requestAnimationFrame(tick); if (busy || !now || !playing) return; const D = now.def.dur + (now.def.gap ?? .6); at = (q - start) / 1000; if (at >= D) { at = 0; start = q; if (on && snd.src) { snd.currentTime = 0; snd.play().catch(() => {}); } } const a = performance.now(); if (at <= now.def.dur) draw(); else if (now.def.clear) draw(); const b = performance.now() - a; slow = slow * .9 + b * .1; if (slow > 26 && now.samples > 1) { now.samples--; slow = 10; } }; requestAnimationFrame(tick);
  go(names.includes(location.hash.slice(1)) ? location.hash.slice(1) : names[0]);
}
