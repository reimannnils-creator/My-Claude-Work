// DOM-Helfer für die UI (kein Framework).
import { icon } from './icons.js';
import { fmt } from '../meta/util.js';
import { SKIN_BY_ID } from '../data/skins.js';

export { fmt, icon };

/** h('div.a.b#id', {attrs/on*}, ...kinder) */
export function h(sel, props, ...kids) {
  let tag = 'div', id = null;
  const classes = [];
  sel.replace(/([.#]?)([^.#]+)/g, (_, p, n) => { if (p === '.') classes.push(n); else if (p === '#') id = n; else tag = n; return ''; });
  const el = document.createElement(tag);
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  if (props != null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  if (props) {
    for (const k of Object.keys(props)) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = (el.className ? el.className + ' ' : '') + v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  append(el, kids);
  return el;
}

export function append(el, kids) {
  for (const k of [kids].flat(Infinity)) {
    if (k == null || k === false || k === '') continue;
    el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function setKids(el, ...kids) { clear(el); return append(el, kids); }

/** Tastenkappe */
export const kbd = (t, cls = '') => h('span.kbd' + (cls ? '.' + cls : ''), t);

/** Button mit Icon/Label/Tastenhinweis */
export function btn(opts) {
  const { label, icon: ic, cls = 'btn-ghost', onClick, sfx, key, sub, title, primary, disabled, id } = opts;
  const b = h('button.btn.' + cls.split(' ').join('.'), { type: 'button', title, id, 'data-sfx': sfx, 'data-primary': primary ? '1' : null },
    ic ? icon(ic, 'btn-ico') : null,
    label != null ? h('span.btn-label', label) : null,
    sub ? h('span.btn-sub', sub) : null,
    key ? kbd(key, 'btn-kbd') : null,
  );
  if (disabled) b.disabled = true;
  if (onClick) b.addEventListener('click', (e) => onClick(e, b));
  return b;
}

/** Währungs-Anzeige "Icon + Zahl" */
export function money(currency, n, cls = '') {
  return h('span.money' + (cls ? '.' + cls : ''), icon(currency === 'prisms' ? 'prism' : 'shard'), h('span.money-n', fmt(n)));
}

/** CSS-Kugel als Fallback-Vorschaubild (aus skin.colors). */
export function cssBall(skinId, cls = '') {
  const s = SKIN_BY_ID[skinId] || SKIN_BY_ID.domnic;
  const [c1, c2] = s.colors;
  return h('span.cssball' + (cls ? '.' + cls : ''), { style: `--c1:${c1};--c2:${c2}`, 'data-skin': s.id }, h('i.cb-band'), h('i.cb-shine'));
}

/** Kugel-Vorschau: echtes Thumbnail (falls vorhanden) sonst CSS-Kugel. */
export function ballThumb(ui, skinId, cls = '') {
  const url = ui.thumbs && ui.thumbs.get(skinId);
  if (url) return h('img.ballimg' + (cls ? '.' + cls : ''), { src: url, alt: '', draggable: 'false' });
  return cssBall(skinId, cls);
}

/** Zahl animiert hochzählen (rAF). Gibt cancel() zurück. */
export function tween(dur, fn, ease = easeOutCubic, done) {
  const t0 = performance.now();
  let raf = 0, stop = false;
  const step = (now) => {
    if (stop) return;
    const t = Math.min(1, (now - t0) / dur);
    fn(ease(t), t);
    if (t < 1) raf = requestAnimationFrame(step); else if (done) done();
  };
  raf = requestAnimationFrame(step);
  return () => { stop = true; cancelAnimationFrame(raf); };
}
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
export const easeOutBack = (t) => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

/** WAAPI-Animation sicher abspielen */
export function anim(el, frames, opts) {
  try { return el.animate(frames, opts); } catch { return null; }
}

/** kurzes Wackeln (Fehler) */
export function shake(el) {
  anim(el, [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 360, easing: 'ease-out' });
}

export function pop(el, s = 1.18, dur = 220) {
  anim(el, [{ transform: 'scale(1)' }, { transform: `scale(${s})` }, { transform: 'scale(1)' }], { duration: dur, easing: 'cubic-bezier(.2,.9,.3,1.4)' });
}

/** Zeit mm:ss bzw. h:mm:ss */
export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  const p = (n) => (n < 10 ? '0' : '') + n;
  return hh ? `${hh}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
}
export function fmtDuration(sec) {
  sec = Math.max(0, Math.floor(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60);
  if (hh) return `${hh} h ${mm} min`;
  if (mm) return `${mm} min ${sec % 60} s`;
  return `${sec} s`;
}
export const fmtDec = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',');

/** Fortschrittsbalken */
export function bar(p, cls = '') {
  const b = h('span.bar' + (cls ? '.' + cls : ''), h('i'));
  setBar(b, p);
  return b;
}
export function setBar(b, p) { b.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, p || 0))})`; }

/** Belohnungs-Chip aus Item-Liste */
export function rewardChips(items) {
  return h('span.rewards', items.map((it) => {
    if (it.type === 'shards') return h('span.rchip', icon('shard'), fmt(it.n));
    if (it.type === 'prisms') return h('span.rchip.prism', icon('prism'), fmt(it.n));
    if (it.type === 'boost') return h('span.rchip.boost', icon(it.id === 'headStart' ? 'rocket' : it.id === 'shield' ? 'shield' : 'x2'), `${it.n}×`);
    if (it.type === 'spin') return h('span.rchip.spin', icon('wheel'), `${it.n}×`);
    return null;
  }));
}
