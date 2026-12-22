import { Scene } from '/engine/scene.js';
import { STATES } from '/engine/entity.js';
import { UI, picture } from '/engine/uidraw.js';
import { sub, add, mulS, len, norm } from '/engine/mat.js';
const $ = i => document.getElementById(i), S = { data: { check: null, log: null }, tab: 'check', keys: [], t: 0, play: true };
const api = async (p, body, q = '') => { const r = await fetch(`/api/${p}?s=${S.id || ''}${q}`, body === undefined ? {} : { method: 'POST', body: body instanceof Blob ? body : JSON.stringify(body) }), j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; };
const li = (t, c) => { const e = document.createElement('li'); if (c) e.className = c; e.textContent = t; return e; };
let scene; try { scene = new Scene($('c')); } catch (e) { $('empty').textContent = e.message; }
$('state').append(...Object.keys(STATES).map(k => new Option({ idle: 'Ruhe', walk: 'Laufen', run: 'Rennen', attack: 'Angriff', sit: 'Sitzen', sleep: 'Schlafen', swim: 'Schwimmen', fly: 'Fliegen', hurt: 'Verletzt', sneak: 'Schleichen', baby: 'Jungtier' }[k] || k, k)));
const clock = v => { const m = Math.round(((v * 24 + 12) % 24) * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

async function open(info) {
  S.id = info.id; $('pack').textContent = info.packs.map(p => `${p.name} (${p.kind.toUpperCase()})`).join('  ·  '); $('empty').textContent = 'Wird geladen …'; S.data = { check: null, log: null }; draw();
  await scene.open(`/s/${S.id}`); S.scenes = await api('scenes'); $('scenes').replaceChildren(...Object.keys(S.scenes).map(k => entry(k, () => pick(k))));
  S.ui = null; S.behind = {}; S.kept = null; const first = Object.keys(S.scenes)[0], shown = first && pick(first); // the list of screens takes longer, nothing may jump back when it arrives
  $('scenes').previousElementSibling.hidden = !Object.keys(S.scenes).length; $('uibox').hidden = true; const screens = await api('ui'); S.devices = screens.devices; $('screens').replaceChildren(...screens.changed.map(k => entry(k, () => pickUi(k)))); $('more').replaceChildren(...Object.keys(screens.all).filter(k => !screens.changed.includes(k)).map(k => entry(k, () => pickUi(k)))); $('morebox').open = !screens.changed.length; $('uibox').hidden = false;
  if (first) await shown; else if (screens.changed.length) await pickUi(screens.changed[0]); else $('empty').textContent = 'Dieses Pack enthält nichts, das sich als Szene zeigen lässt.';
  S.data.check = (await api('check', {})).findings; draw();
}
const entry = (k, go) => { const l = document.createElement('li'), b = document.createElement('button'); b.textContent = k; b.onclick = go; l.append(b); return l; };
const mark = (list, k) => { for (const b of document.querySelectorAll('.list button')) b.setAttribute('aria-current', b.closest(list) !== null && b.textContent === k); };
const mode = ui => { S.screen = ui; $('u').hidden = $('uibar').hidden = !ui; $('viewbar').hidden = $('filmbar').hidden = $('outbar').hidden = !!ui; };

// --- screens: drawn here with the same engine; the mouse really hovers, presses and switches
async function pickUi(k) { mark('#uibox', k); if (S.screen !== k) S.mouse = { toggles: {} }; mode(k); S.behind = {}; $('u').width = 1; $('empty').textContent = 'Wird gezeichnet …'; await drawUi(); }
function uiJob() { const m = S.mouse; let state; try { state = JSON.parse($('uistate').value || '{}'); $('uijob').textContent = ''; } catch (e) { $('uijob').textContent = 'Spielstand ist kein gültiges JSON'; state = {}; } const p = $('device').value; return { screen: S.screen, platform: p, profile: $('profile').value || undefined, scale: Math.max(0, +$('gui').value) || undefined, less: Math.min(0, +$('gui').value), state: { ...state, ...(m.over ? { [m.down ? 'pressed' : 'hover']: m.over } : {}), pointer: m.at, toggles: { ...state.toggles, ...m.toggles } } }; }
function drawUi() { S.again = true; return busy = busy.then(async () => { if (!S.again || !S.screen) return; S.again = false; try { if (!S.ui) { S.ui = await new UI(scene.stack, `/s/${S.id}`).open('de_DE'); } scene.stack.warnings.clear(); const o = uiJob(), [w, h] = S.devices[o.platform], r = await picture(scene, S.ui, o, w, h, S.behind), c = $('u'); c.width = w; c.height = h; c.getContext('2d').drawImage(r.canvas, 0, 0); $('empty').textContent = ''; S.drawn = S.screen;
  const own = r.report.missing.filter(m => m.own).map(m => m.name); $('notes').replaceChildren(...[...r.report.problems, ...(own.length ? [`Ohne Wert im Spielstand: ${own.join(', ')}`] : []), ...(r.report.ore ? ['Neue Spielversionen zeichnen diesen Bildschirm mit Ore UI'] : [])].map(t => li(t))); } catch (e) { $('empty').textContent = ''; $('uijob').textContent = e.message; } }); }
function hit(e) { // topmost control under the mouse
  const c = $('u'), b = c.getBoundingClientRect(), k = Math.min(b.width / c.width, b.height / c.height), s = S.ui.s, x = (e.clientX - b.left - (b.width - c.width * k) / 2) / k / s, y = (e.clientY - b.top - (b.height - c.height * k) / 2) / k / s; let best = null; for (const q of S.ui.screen.root.all()) { const r = q.rect; if (q.on && r && /^(button|toggle|edit_box|slider_box|dropdown)$/.test(q.type) && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h && (!best || q.z >= best.z)) best = q; } return [best, [x, y]]; }
$('u').onpointermove = e => { if (!S.ui?.screen) return; const [c, at] = hit(e), p = c?.path; if (p !== S.mouse.over) { S.mouse.over = p; S.mouse.at = at; S.mouse.down = false; drawUi(); } };
$('u').onpointerdown = e => { if (!S.ui?.screen) return; const [c, at] = hit(e); S.mouse.over = c?.path; S.mouse.at = at; S.mouse.down = !!c; if (c?.type === 'toggle' || c?.type === 'dropdown') { const group = c.p.radio_toggle_group && c.p.toggle_name; if (group) for (const q of S.ui.screen.root.all()) if (q.p.toggle_name === group) delete S.mouse.toggles[q.path]; S.mouse.toggles[c.path] = group ? true : !c.checked; } drawUi(); };
$('u').onpointerup = () => { S.mouse.down = false; drawUi(); }; $('u').onpointerleave = () => { S.mouse.over = undefined; S.mouse.down = false; drawUi(); };
$('device').onchange = () => { S.behind = {}; S.mouse = { toggles: {} }; drawUi(); }; $('profile').onchange = $('device').onchange; $('gui').onchange = () => drawUi(); $('uistate').oninput = () => { clearTimeout(S.tm); S.tm = setTimeout(drawUi, 250); };
$('uipng').onclick = async e => { e.target.disabled = true; $('uijob').textContent = 'Rendert …'; try { const [w, h] = S.devices[$('device').value], r = await api('render', { ui: uiJob(), w, h }); if (!r.ok) throw new Error(r.error); save(r.out, `${S.screen}.png`); $('uijob').textContent = 'Fertig'; } catch (x) { $('uijob').textContent = x.message; } e.target.disabled = false; };
const save = (out, name) => { const a = document.createElement('a'); a.href = `/api/result/${out}?s=${S.id}`; a.download = name; a.click(); };

async function pick(k) { mode(null); S.cur = k; const o = S.scenes[k], now = { mode: document.querySelector('[name=mode]:checked').value, time: $('time').value }, own = o.mode || o.time !== undefined; if (own) S.kept ||= now; const set = own ? { ...S.kept, ...o } : S.kept; if (!own) S.kept = null; // a scene's own light lasts as long as the scene
  if (set) { document.querySelector(`[name=mode][value=${set.mode}]`).checked = true; if (+set.time !== +now.time) { $('time').value = set.time; $('time').dispatchEvent(new Event('input')); } } mark('#scenes', k); S.keys = []; keys(); moves(); await build(true); }
function spec() { const s = structuredClone(S.scenes[S.cur]), st = $('state').value; delete s._t; s.mode = document.querySelector('[name=mode]:checked').value; s.time = +$('time').value; if (st !== 'idle') s.objects?.forEach(o => { if (o.entity) o.state = st; }); return s; }
let busy = Promise.resolve();
function build(reset) { return busy = busy.then(async () => { if (!S.cur) return; if (reset) $('empty').textContent = 'Wird geladen …'; await scene.build(spec()); $('empty').textContent = ''; S.t = 0; if (reset) { const c = scene.spec.freeCamera || scene.camera(0); setCam(c.pos, c.at, c.fov); } notes(); }).catch(e => { $('empty').textContent = e.message; }); }
function notes() { $('notes').replaceChildren(...scene.stack.notes().map(w => li(w))); }
function setCam(pos, at, fov) { const d = sub(pos, at), r = len(d); S.cam = { at, fov, r, yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(d[1] / r) }; }
const pos = () => { const c = S.cam; return add(c.at, [Math.sin(c.yaw) * Math.cos(c.pitch) * c.r, Math.sin(c.pitch) * c.r, Math.cos(c.yaw) * Math.cos(c.pitch) * c.r]); };
const path = () => ({ path: S.keys.map((k, i) => ({ ...k, t: i * +$('gap').value })) });

let last = performance.now(), drawing = false;
async function loop(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (S.cam && !drawing && scene.spec && !S.screen) { drawing = true; await (busy = busy.then(async () => { try {
    if (S.play) S.t += dt; const tk = scene.spec.take; if (tk && S.t > tk.ticks / tk.tps) S.t = 0; const b = $('view').getBoundingClientRect(), k = Math.min(2, devicePixelRatio), w = Math.max(64, Math.round(b.width * k)), h = Math.max(64, Math.round(b.height * k)); if ($('c').width !== w || $('c').height !== h) { $('c').width = w; $('c').height = h; }
    let cam = { pos: pos(), at: S.cam.at, fov: S.cam.fov };
    if (S.run !== undefined) { S.run += dt; scene.spec.camera = path(); const end = (S.keys.length - 1) * +$('gap').value; cam = scene.camera(Math.min(S.run, end)); if (S.run > end) { S.run = undefined; $('run').textContent = 'Abspielen'; } }
    scene.spec.freeCamera = cam; scene.spec.ssaa = 1; await scene.frame(S.t); } catch (e) { $('empty').textContent = e.message; } })); drawing = false; }
  requestAnimationFrame(loop);
}
if (scene) requestAnimationFrame(loop);

const ptr = new Map(); let pinch = 0;
$('c').onpointerdown = e => { $('c').setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
$('c').onpointerup = $('c').onpointercancel = e => { ptr.delete(e.pointerId); pinch = 0; };
$('c').onpointermove = e => { const p = ptr.get(e.pointerId); if (!p || !S.cam) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); const c = S.cam;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) c.r *= pinch / d; pinch = d; return; }
  if (e.shiftKey || e.buttons & 6) { const f = norm(sub(c.at, pos())), r = norm([-f[2], 0, f[0]]), k = c.r * .0016; c.at = add(add(c.at, mulS(r, -dx * k)), [0, dy * k, 0]); } else { c.yaw -= dx * .008; c.pitch = Math.max(-1.5, Math.min(1.5, c.pitch + dy * .008)); } };
$('c').addEventListener('wheel', e => { e.preventDefault(); if (S.cam) S.cam.r *= Math.exp(e.deltaY * .001); }, { passive: false }); $('c').oncontextmenu = e => e.preventDefault();

function keys() { $('keys').replaceChildren(...S.keys.map((k, i) => li(`${(i * +$('gap').value).toFixed(1)} s`))); $('run').disabled = S.keys.length < 2; }
$('key').onclick = () => { if (!S.cam) return; S.keys.push({ pos: pos().map(v => +v.toFixed(3)), at: S.cam.at.map(v => +v.toFixed(3)), fov: S.cam.fov }); keys(); };
$('clear').onclick = () => { S.keys = []; S.run = undefined; keys(); }; $('gap').onchange = keys;
$('run').onclick = () => { S.run = S.run === undefined ? 0 : undefined; $('run').textContent = S.run === undefined ? 'Abspielen' : 'Stopp'; };
$('play').onclick = () => { S.play = !S.play; $('play').textContent = S.play ? 'Pause' : 'Weiter'; $('play').setAttribute('aria-pressed', S.play); };
async function job(btn, extra, name) { if (!S.cur) return; btn.disabled = true; $('job').textContent = 'Rendert …'; try { const s = spec(), move = $('move').value; s.camera = extra.duration ? (move ? { ...s.camera, move, ...(move === 'follow' ? { target: $('who').value } : {}) } : path()) : { pos: pos(), at: S.cam.at, fov: S.cam.fov }; const [w, h] = $('size').value.split('x').map(Number), shader = $('look').value === 'shader'; const r = await api('render', { spec: s, w, h, t: S.t, hud: $('hud').checked, sound: $('snd').checked, ...(shader ? { shader: { profile: $('prof').value } } : {}), ...extra }); if (!r.ok) throw new Error(r.error); save(r.out, name); $('job').textContent = ['Fertig', ...(r.warnings || [])].join('  ·  '); } catch (e) { $('job').textContent = e.message; } btn.disabled = false; }
$('png').onclick = e => job(e.target, {}, `${S.cur}.png`);
$('mp4').onclick = e => { const own = !$('move').value; if (own && S.keys.length < 2) { $('job').textContent = 'Setze zuerst mindestens zwei Punkte'; return; } job(e.target, { duration: own ? (S.keys.length - 1) * +$('gap').value : +$('len').value, fps: 30 }, `${S.cur}.mp4`); };
function moves() { // what the chosen scene allows: only a take has mobs to follow, and it ends
  const t = S.scenes[S.cur]?.take, kinds = [...new Set((t?.cast || []).map(c => c.type.replace('minecraft:', '')))]; $('who').replaceChildren(...kinds.map(k => new Option(k, k))); const f = $('move').querySelector('[value=follow]'); f.disabled = !kinds.length; if (f.disabled && f.selected) $('move').value = '';
  $('len').max = t ? Math.floor(t.ticks / t.tps * 2) / 2 : 60; if (+$('len').value > +$('len').max) $('len').value = $('len').max; $('whobox').hidden = $('move').value !== 'follow'; $('lenbox').hidden = !$('move').value; $('profbox').hidden = $('look').value !== 'shader'; }
$('move').onchange = $('look').onchange = moves;
$('world').onsubmit = async e => { e.preventDefault(); if (!S.id) return; $('rec').disabled = true; $('recjob').textContent = 'Der Original-Server läuft, das dauert etwa eine Minute …'; try {
  const [k, v] = $('place').value.split('='), mobs = $('mobs').value.trim().split(/[\s,]+/).filter(Boolean).map(x => { const m = /^(.*?)(?::(\d+))?$/.exec(x); return { type: m[1], count: +(m[2] || 1) }; }), base = `${$('place').selectedOptions[0].textContent.toLowerCase()}`;
  const t = await api('record', { seconds: +$('tsecs').value, spec: { [k]: v || true, mobs, weather: $('weather').value, time: +$('time').value } }); let n = `welt-${base}`; for (let i = 2; S.scenes[n]; i++) n = `welt-${base}-${i}`;
  S.scenes[n] = { take: t, time: t.time, weather: t.weather }; $('scenes').append(entry(n, () => pick(n))); $('scenes').previousElementSibling.hidden = false; $('recjob').textContent = [`Fertig: ${t.cast.length} Mobs`, ...t.notes].join('  ·  '); await pick(n); } catch (x) { $('recjob').textContent = x.message; } $('rec').disabled = false; };
for (const r of document.querySelectorAll('[name=mode]')) r.onchange = () => build(); $('state').onchange = () => build(); $('time').oninput = () => { $('timeo').textContent = clock(+$('time').value); clearTimeout(S.tm); S.tm = setTimeout(() => build(), 120); }; $('timeo').textContent = clock(.1); keys();

const lv = new Set(['error', 'warning']);
function draw() {
  const d = S.data[S.tab], q = $('q').value.toLowerCase(); $('t1').setAttribute('aria-selected', S.tab === 'check'); $('t2').setAttribute('aria-selected', S.tab === 'log'); $('serverbox').hidden = S.tab !== 'log'; if (!d) return $('log').replaceChildren(li(S.tab === 'log' ? 'Noch nicht im Server geladen.' : S.id ? 'Prüfung läuft …' : 'Öffne ein Pack, um es zu prüfen.'));
  const rows = d.filter(f => (lv.has(f.level) || (f.level === 'verbose' && lv.has('info'))) && (!q || JSON.stringify(f).toLowerCase().includes(q))); $('log').replaceChildren(...rows.slice(0, 1500).map(f => { const e = li('', f.level); if (f.raw) { const p = document.createElement('pre'); p.textContent = f.raw; e.append(p); } else { const b = document.createElement('b'); b.textContent = [f.source, f.file && f.file + (f.line ? ':' + f.line : '')].filter(Boolean).join('  ·  '); e.append(b, f.message); } return e; }), ...(rows.length ? [] : [li(d.length ? 'Kein Eintrag passt zum Filter.' : 'Keine Beanstandungen.')]));
}
$('q').oninput = draw; $('t1').onclick = () => { S.tab = 'check'; draw(); }; $('t2').onclick = () => { S.tab = 'log'; draw(); };
for (const b of document.querySelectorAll('[data-l]')) b.onclick = () => { const l = b.dataset.l; lv.has(l) ? lv.delete(l) : lv.add(l); b.setAttribute('aria-pressed', lv.has(l)); draw(); };
$('srv').onclick = async e => { if (!S.id) return; e.target.disabled = true; $('log').replaceChildren(li('Server startet …')); try { const r = await api('server', { seconds: +$('secs').value, commands: $('cmd').value ? [$('cmd').value] : [], eula: $('eula').checked }); S.data.log = r.entries; draw(); } catch (x) { $('log').replaceChildren(li(x.message, 'error')); } e.target.disabled = false; };

async function upload(f) { if (!f) return; $('empty').textContent = 'Wird entpackt …'; try { await open(await (async () => { const r = await fetch('/api/open?name=' + encodeURIComponent(f.name), { method: 'POST', body: f }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; })()); } catch (e) { $('empty').textContent = e.message; } }
$('file').onchange = e => upload(e.target.files[0]); addEventListener('dragover', e => { e.preventDefault(); $('view').classList.add('drop'); }); addEventListener('dragleave', () => $('view').classList.remove('drop')); addEventListener('drop', e => { e.preventDefault(); $('view').classList.remove('drop'); upload(e.dataTransfer.files[0]); });
draw(); fetch('/api/sessions').then(r => r.json()).then(l => l.length && open(l[l.length - 1])); window.lab = S;
