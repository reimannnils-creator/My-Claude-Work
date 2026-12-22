// Which screens does a pack change, and what is wrong with its JSON UI? Runs in plain Node. stdin: {ui, lang, textures, own}, stdout: {screens, findings}
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { Defs, Screen, parse } from './ui.js';
import { SCREENS, ORE, gameData, platform } from './uidata.js';

const strings = function* (v, key) { if (typeof v === 'string') yield [v, key]; else if (Array.isArray(v)) for (const x of v) yield* strings(x, key); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k.includes('@')) yield [k, '@']; if (k[0] !== '~') yield* strings(x, k); } };
export function affected(defs, own, vars = []) { // own: own files without extension; vars: global variables set by the pack
  const files = new Set(own), glob = new Set(vars), seen = new Map(); const look = d => { // [changed itself, references]
    if (seen.has(d)) return seen.get(d); let hit = d.layer > 0; const to = new Set(), ref = (r, ns) => { const x = defs.get(r.includes('.') ? r : `${ns}.${r}`); if (x) to.add(x); }; seen.set(d, null); if (d.base && d.base[0] !== '$') ref(d.base, d.ns);
    for (const [s, k] of strings([d.props, ...d.paths.map(p => p[1])])) { if (k === '@') { const b = s.slice(s.indexOf('@') + 1); if (b[0] !== '$') ref(b, d.ns); continue; } if (glob.size) for (const v of s.match(/\$[\w:]+/g) || []) if (glob.has(v)) hit = true; if (/^textures\//.test(s)) { if (files.has(s.replace(/\.(png|tga|jpe?g)$/i, ''))) hit = true; } else if (/^@?[\w:]+\.[\w:]+$/.test(s)) ref(s.replace('@', ''), d.ns); }
    const r = [hit, to]; seen.set(d, r); return r; };
  const reach = ref => { const d = defs.get(ref); if (!d) return false; const done = new Set([d]), q = [d]; while (q.length) { const [hit, to] = look(q.pop()); if (hit) return true; for (const x of to) if (!done.has(x)) { done.add(x); q.push(x); } } return false; };
  const out = Object.keys(SCREENS).filter(n => SCREENS[n].some(reach)), known = new Set(Object.values(SCREENS).flat());
  for (const ns in defs.ns) for (const n in defs.ns[ns]) { const d = defs.ns[ns][n]; if (d.layer > 0 && /_screen(_pocket)?$/.test(n) && !known.has(`${ns}.${n}`) && /_screen/.test(d.base || '')) out.push(`${ns}.${n}`); } return out;
}
export function lint(input) { const a = prepare(input), r = visit(input, a.screens, a.defs); return finish(a, [r]); }
function prepare(input) {
  const { ui, own = [], own_globals = [], flat = [] } = input, F = [], S = new Map(), say = (level, message, file = '') => { if (!F.some(f => f.message === message)) F.push({ level, source: 'JSON-UI', message, file, line: null }); }, defs = new Defs(ui.files, ui.globals), screens = affected(defs, own, own_globals);
  for (const n of [...(ui.notes || []), ...defs.notes]) say('error', n);
  // names the engine knows are the ones Mojang's own files use
  const binds = new Set(['#visible', '#enabled', '#texture', '#text', '#collection_index', '#collection_name', '#collection_length', '#item_id_aux', '#toggle_state', '#hover_text']), buttons = new Set(), mine = [], given = new Set(), heard = new Set();
  const walk = (v, f, fn) => { if (Array.isArray(v)) v.forEach(x => walk(x, f, fn)); else if (v && typeof v === 'object') { fn(v, f); Object.values(v).forEach(x => walk(x, f, fn)); } };
  for (const [layer, file, j] of ui.files) if (!layer) for (const [s] of strings(j)) { for (const b of s.match(/#[\w.]+/g) || []) binds.add(b); if (/^button\./.test(s)) buttons.add(s); } else mine.push([file, j]);
  for (const v of Object.values(platform('desktop'))) if (/^button\./.test(v)) buttons.add(v); // set by the engine, not by a file
  for (const [f, j] of mine) walk(j, f, o => { if (o.from_button_id) heard.add(o.from_button_id); for (const k in o) if (k[0] === '#') given.add(k); if (o.target_property_name) given.add(o.target_property_name); if (o.binding_name_override) given.add(o.binding_name_override); });
  for (const [f, j] of mine) walk(j, f, o => {
    for (const k of ['binding_name', 'source_property_name']) if (typeof o[k] === 'string' && !o[k].includes('$') && /[(#]/.test(o[k][0]) && !parse(o[k])) say('error', `Ausdruck ist nicht lesbar: ${o[k]}`, f);
    if (typeof o.binding_name === 'string' && o.binding_type !== 'view') for (const b of o.binding_name.match(/#[\w.]+/g) || []) if (!binds.has(b) && !given.has(b)) b === '#form_button_length' ? say('info', 'Binding #form_button_length ist der alte Name, Mojangs aktuelle Dateien nehmen #form_button_contents', f) : say('warning', `Binding ${b} kommt in keiner Mojang-Datei vor, das Spiel liefert dafür vermutlich nichts`, f);
    for (const k of ['to_button_id', '$pressed_button_name']) { const b = o[k]; if (typeof b === 'string' && /^button\./.test(b) && !buttons.has(b) && !heard.has(b)) say('warning', `Button-ID ${b} kennt kein Mojang-Bildschirm, der Knopf bewirkt nichts`, f); }
  });
 if (flat.length) for (const [f, j] of mine) { const go = (v, n) => { if (Array.isArray(v)) v.forEach(x => go(x, n)); else if (v && typeof v === 'object') { const t = typeof v.texture === 'string' && v.texture.replace(/\.png$/, ''), z = v.size; if (flat.includes(t) && Array.isArray(z) && String(z[0]) !== String(z[1]) && squeezed(v)) note(S, t, n, 1); for (const k in v) go(v[k], k[0] === '$' || k === 'controls' ? n : k.split('@')[0]); } }; go(j, ''); }
 return { defs, screens, F, S: [...S].map(([t, m]) => [t, [...m]]) };
}
const squeezed = o => o.keep_ratio === undefined && !['nineslice_size', 'tiled', 'fill', 'uv_size'].some(k => k in o), note = (S, t, n, k = 0) => { if (!S.has(t)) S.set(t, new Map()); S.get(t).set(n, (S.get(t).get(n) || 0) + k); };
function visit({ ui, lang = {}, textures = [], own = [], own_globals = [], flat = [] }, screens, defs = new Defs(ui.files, ui.globals)) { // builds the screens; one the pack never shows up in is dropped
  const F = [], S = new Map(), plain = new Set(flat), say = (level, message, file = '') => F.push({ level, source: 'JSON-UI', message, file, line: null }), have = new Set(textures), mine = new Set(own), hit = new Set(), base = p => p.replace(/\.(png|tga|jpe?g)$/i, ''), moj = () => clean ||= new Defs(ui.files.filter(f => !f[0]), ui.globals), names = own_globals.length ? ui.files.filter(f => !f[0]).map(f => JSON.stringify(f[2])).join('\n') : '', shared = own_globals.some(v => names.includes(v));
  let clean = null; const font = { measure: (t, c, w) => { const n = t.length * 6; return w && n > w ? [w, 10 * Math.ceil(n / w)] : [n, 10]; } };
  for (const n of screens) for (const [i, platform] of ['desktop', 'handy'].entries()) { const ref = SCREENS[n] ? SCREENS[n][i] || SCREENS[n][0] : n; try {
    const data = gameData({ screen: n, platform }, { lang }), s = new Screen(defs, ref, data, font, i ? [600, 270] : [480, 270]), at = `${n}${i ? ' (Pocket)' : ''}`; const bad = [...s.problems].filter(p => !defs.notes.includes(p)); if (bad.length) { const own = moj().get(ref) && new Set(new Screen(moj(), ref, gameData({ screen: n, platform }, { lang }), font, [480, 270]).problems); for (const p of bad) if (!own?.has(p)) say('error', `${at}: ${p}`); }
    if (shared) hit.add(n); if (s.root) for (const c of s.root.all()) { if (c.own > 0) hit.add(n); if (c.type !== 'image') continue; const t = c.bag['#texture'] ?? c.p.texture; if (typeof t !== 'string' || !/^textures\//.test(t)) continue; if (mine.has(base(t))) hit.add(n); if (plain.has(base(t)) && c.on && c.rect && squeezed(c.raw) && Math.abs(c.rect.w - c.rect.h) > 1) note(S, base(t), c.name); if (c.own > 0 && !have.has(base(t)) && !/(^|\/)White$/.test(t)) say('error', `${at}: Textur fehlt: ${t} (${c.path.split('/').slice(-3).join('/')})`); }
    if (ORE.test(ref)) say('info', `${n}: Diesen Bildschirm zeichnen neue Spielversionen mit Ore UI. Ein JSON-UI-Pack hat dort eventuell keine Wirkung`); } catch (e) { hit.add(n); say('error', `${n}: ${e.message}`); } }
  return { hit: [...hit], F, S: [...S].map(([t, m]) => [t, [...m]]) };
}
const finish = ({ screens, F, S }, parts) => { const on = new Set(parts.flatMap(p => p.hit)), all = [...F, ...parts.flatMap(p => p.F)], by = new Map(); for (const [t, l] of [S, ...parts.map(p => p.S)].flat()) for (const [n, k] of l) note(by, t, n, k);
  for (const [t, m] of by) { const n = [...m.keys()]; all.push({ level: 'warning', source: 'JSON-UI', file: t + '.png', line: null, message: `Einfarbige Textur ohne "keep_ratio": false: Das Spiel hält das Seitenverhältnis, darum werden Linien und Balken zu kleinen Quadraten (Elemente: ${n.slice(0, 8).join(', ')}${n.length > 8 ? ' und ' + (n.length - 8) + ' weitere' : ''})` }); }
  const seen = new Set(); return { screens: screens.filter(n => on.has(n)), findings: all.filter(f => !(f.level === 'info' && !on.has(f.message.split(':')[0])) && !seen.has(f.message) && seen.add(f.message)) }; };
if (!isMainThread && workerData?.screens) parentPort.postMessage(visit(JSON.parse(workerData.text), workerData.screens));
else if (isMainThread && process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  let t = ''; for await (const c of process.stdin) t += c; const input = JSON.parse(t), a = prepare(input), n = Math.min(4, Math.ceil(a.screens.length / 4)); // a few screens per thread
  const parts = n < 2 ? [visit(input, a.screens, a.defs)] : await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { text: t, screens: a.screens.filter((_, k) => k % n === i) } }).on('message', ok).on('error', no))));
  process.stdout.write(JSON.stringify(finish(a, parts)));
}
