// Erfolge: Raster mit Fortschritt, Belohnung abholen, Filter.
import { h, btn, icon, fmt, bar, setKids, rewardChips, pop } from '../dom.js';
import { pageHeader, tabBar } from './common.js';

export function createAchievementsScreen(ui) {
  const { meta } = ui;
  const A = meta.achievements;
  const head = pageHeader(ui, { title: 'Erfolge', icon: 'trophy' });
  const summary = h('div.ach-summary');
  const grid = h('div.ach-grid');
  const tabs = tabBar([
    { id: 'all', label: 'Alle' },
    { id: 'open', label: 'Offen' },
    { id: 'done', label: 'Erreicht' },
  ], () => render());
  const claimAll = btn({ label: 'Alle abholen', icon: 'gift', cls: 'btn-buy btn-sm', sfx: 'none', onClick: () => {
    const ids = A.list().filter((a) => a.unlocked && !a.claimed).map((a) => a.id);
    if (!ids.length) return;
    for (const id of ids) A.claim(id);
    ui.sfx('reward');
    ui.toast({ kind: 'reward', icon: 'gift', title: `${ids.length} Belohnungen abgeholt!`, text: 'Gut gemacht!' });
    render();
  } });
  const panel = h('div.ach-panel.glass', h('div.panel-top', tabs.el, summary, claimAll), h('div.ach-scroll', grid));
  const el = h('section.scr-ach.page.page-wide', head.el, panel);

  function render() {
    const all = A.list();
    const un = all.filter((a) => a.unlocked).length;
    const unclaimed = all.filter((a) => a.unlocked && !a.claimed).length;
    head.setSub(`${un} von ${all.length} erreicht`);
    setKids(summary, h('span', h('b', String(un)), ` / ${all.length}`), bar(un / all.length, 'gold'));
    claimAll.style.display = unclaimed > 1 ? '' : 'none';
    tabs.badge('done', unclaimed ? String(unclaimed) : '');
    const f = tabs.value;
    const list = all
      .filter((a) => (f === 'all' ? true : f === 'open' ? !a.unlocked : a.unlocked))
      .sort((a, b) => (b.unlocked && !b.claimed) - (a.unlocked && !a.claimed) || (f === 'open' ? b.progress / b.target - a.progress / a.target : 0));
    setKids(grid, list.map((a, i) => {
      const claimable = a.unlocked && !a.claimed;
      const action = claimable
        ? btn({ label: 'Abholen', cls: 'btn-buy btn-sm', sfx: 'none', onClick: (e, b) => {
          const items = A.claim(a.id);
          if (!items) return;
          ui.sfx('reward');
          pop(b.closest('.ach'), 1.04, 260);
          ui.toast({ kind: 'reward', icon: 'trophy', title: a.name, text: 'Belohnung erhalten!', items });
          render();
        } })
        : a.claimed ? h('span.ach-got', icon('check'), 'Erhalten') : null;
      return h('div.ach' + (a.unlocked ? '.unlocked' : '') + (claimable ? '.claimable' : ''), { style: `--i:${Math.min(i, 16)}` },
        h('span.ach-medal', icon(a.unlocked ? a.icon : 'lock')),
        h('div.ach-main',
          h('b.ach-name', a.name),
          h('span.ach-desc', a.desc),
          a.unlocked ? null : h('div.ach-prog', bar(a.progress / a.target), h('span', `${fmt(a.progress)} / ${fmt(a.target)}${a.unit ? ' ' + a.unit : ''}`))),
        h('div.ach-side', rewardChips(a.rewardItems), action));
    }));
    if (!list.length) grid.appendChild(h('p.empty', f === 'done' ? 'Noch keine Erfolge – leg los!' : 'Alles erreicht. Respekt!'));
  }

  return {
    name: 'achievements', el, view: 'other',
    enter() {
      tabs.set(A.unclaimedCount() ? 'done' : 'all', true);
      render();
    },
    refresh: render,
  };
}
