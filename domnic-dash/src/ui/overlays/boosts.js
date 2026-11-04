// Vor-Lauf: vorhandene Boosts aktivieren -> game.startRun({ boosts }).
import { h, btn, icon, setKids } from '../dom.js';

export function createBoostsOverlay(ui) {
  const { meta } = ui;
  const sel = { headStart: false, shield: false, scoreBoost: false };
  const list = h('div.bo-list');
  const box = h('div.bo-box.glass',
    h('div.bo-head', h('span.bo-ico', icon('rocket')), h('div', h('h2', 'Boosts für diesen Lauf'), h('p', 'Aktivierte Boosts werden beim Start verbraucht.')),
      btn({ icon: 'close', cls: 'btn-icon btn-close', title: 'Abbrechen (Esc)', onClick: () => api.back() })),
    list,
    h('div.bo-btns',
      btn({ label: 'Ohne Boosts', cls: 'btn-ghost', onClick: () => go(true) }),
      btn({ label: 'Los!', icon: 'play', cls: 'btn-play btn-lg', key: 'Enter', primary: true, sfx: 'uiOpen', onClick: () => go(false) })));
  const el = h('div.ov-boosts.modal', box);

  function go(none) {
    const s = none ? {} : { ...sel };
    ui.startRun(s);
  }

  function render() {
    setKids(list, meta.shop.boosts.map((b) => {
      const n = meta.shop.boostCount(b.id);
      const extra = b.id === 'headStart' ? ` (${meta.shop.effect('headStart')})` : '';
      const c = h('button.bo-card' + (sel[b.id] ? '.on' : '') + (n ? '' : '.none'), { type: 'button', disabled: n ? null : true },
        h('span.bo-check', icon('check')),
        h('span.bo-i', icon(b.icon)),
        h('b', b.name),
        h('small', b.desc + extra),
        h('span.bo-n', n ? `${n}× vorhanden` : 'Keine – im Shop kaufen'));
      if (n) c.addEventListener('click', () => { sel[b.id] = !sel[b.id]; render(); if (ui.kbdNav) list.querySelectorAll('.bo-card')[meta.shop.boosts.indexOf(b)]?.focus(); });
      return c;
    }));
  }

  const api = {
    el,
    open() {
      for (const k of Object.keys(sel)) sel[k] = sel[k] && meta.shop.boostCount(k) > 0;
      render();
    },
    refresh: render,
    back() { ui.closeOverlay(api); },
    primary() { go(false); },
  };
  return api;
}
