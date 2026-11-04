// Einblend-Meldungen oben rechts (Erfolge, Belohnungen, Fehler, Infos).
import { h, icon, rewardChips } from '../dom.js';

export function createToasts() {
  const el = h('div.toasts');
  const items = [];
  return {
    el,
    show({ kind = 'info', icon: ic = 'info', title = '', text = '', sub = '', items: rew = null, time = 3.8 }) {
      while (items.length >= 4) { const o = items.shift(); o.node.remove(); }
      const node = h('div.toast.t-' + kind,
        h('span.t-ico', icon(ic)),
        h('div.t-main', h('b', title), text ? h('span', text) : null, sub ? h('small', sub) : null, rew && rew.length ? rewardChips(rew) : null));
      node.addEventListener('click', () => { node.classList.add('out'); });
      node.addEventListener('animationend', (e) => { if (e.animationName === 'toastOut') { node.remove(); const i = items.findIndex((x) => x.node === node); if (i >= 0) items.splice(i, 1); } });
      el.appendChild(node);
      items.push({ node, t: time });
    },
    update(dt) {
      for (const it of items) {
        if (it.t > 0) { it.t -= dt; if (it.t <= 0) it.node.classList.add('out'); }
      }
    },
  };
}
