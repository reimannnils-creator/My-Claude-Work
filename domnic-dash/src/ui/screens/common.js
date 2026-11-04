// Gemeinsame Bausteine der Menü-Seiten.
import { h, btn, icon } from '../dom.js';

/** Kopfzeile: Zurück (Esc) · Icon + Titel + Untertitel · Währungen */
export function pageHeader(ui, { title, icon: ic, sub = '' }) {
  const subEl = h('span.ph-sub', sub);
  const titleEl = h('h1.ph-h', title);
  const el = h('header.page-head',
    btn({ label: 'Zurück', icon: 'back', cls: 'btn-ghost btn-back', onClick: () => ui.back(), key: 'Esc' }),
    h('div.ph-title', h('span.ph-ico', icon(ic)), h('div.ph-text', titleEl, subEl)),
    ui.currencyBar(),
  );
  return { el, setSub(t) { subEl.textContent = t; }, setTitle(t) { titleEl.textContent = t; } };
}

/** Reiter-Leiste */
export function tabBar(items, onChange, initial) {
  let cur = initial || items[0].id;
  const btns = new Map();
  const el = h('div.tabs', { role: 'tablist' }, items.map((it) => {
    const b = h('button.tab', { type: 'button', role: 'tab', 'data-id': it.id }, it.icon ? icon(it.icon) : null, h('span', it.label), it.badge ? h('span.tab-badge', it.badge) : null);
    b.addEventListener('click', () => api.set(it.id));
    btns.set(it.id, b);
    return b;
  }));
  const api = {
    el,
    get value() { return cur; },
    set(id, silent = false) {
      cur = id;
      for (const [k, b] of btns) b.classList.toggle('on', k === id);
      if (!silent) onChange && onChange(id);
    },
    badge(id, text) {
      const b = btns.get(id);
      if (!b) return;
      let bd = b.querySelector('.tab-badge');
      if (!text) { bd && bd.remove(); return; }
      if (!bd) { bd = h('span.tab-badge'); b.appendChild(bd); }
      bd.textContent = text;
    },
  };
  api.set(cur, true);
  return api;
}

/** Ein/Aus-Schalter */
export function toggle(value, onChange) {
  const b = h('button.toggle', { type: 'button', role: 'switch' }, h('span.tg-knob'));
  const set = (v) => { b.classList.toggle('on', !!v); b.setAttribute('aria-checked', v ? 'true' : 'false'); };
  set(value);
  b.addEventListener('click', () => { const v = !b.classList.contains('on'); set(v); onChange(v); });
  return { el: b, set };
}

/** Segment-Auswahl */
export function segmented(options, value, onChange) {
  const el = h('div.seg');
  const btns = options.map((o) => {
    const b = h('button.seg-b', { type: 'button' }, o.label);
    b.addEventListener('click', () => { set(o.id); onChange(o.id); });
    el.appendChild(b);
    return [o.id, b];
  });
  const set = (v) => { for (const [id, b] of btns) b.classList.toggle('on', id === v); };
  set(value);
  return { el, set };
}

/** Schieberegler 0..100 */
export function slider(value, onInput) {
  const inp = h('input.range', { type: 'range', min: '0', max: '100', step: '1' });
  inp.value = String(Math.round(value * 100));
  const out = h('span.range-v', inp.value);
  const paint = () => { inp.style.setProperty('--p', inp.value + '%'); out.textContent = inp.value; };
  paint();
  inp.addEventListener('input', () => { paint(); onInput(+inp.value / 100, false); });
  inp.addEventListener('change', () => onInput(+inp.value / 100, true));
  return { el: h('div.range-wrap', inp, out), set(v) { inp.value = String(Math.round(v * 100)); paint(); } };
}
