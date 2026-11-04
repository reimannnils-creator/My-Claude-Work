// Missionen: Rang-Emblem (= Punkte-Multiplikator), 3 aktive Missionen, Überspringen gegen Prismen.
import { h, btn, icon, fmt, bar, setKids, shake, rewardChips } from '../dom.js';
import { pageHeader } from './common.js';

export function missionCard(m, opts = {}) {
  return h('div.mission' + (m.done ? '.done' : '') + (opts.fresh ? '.fresh' : ''), { style: `--i:${m.index}` },
    h('span.ms-ico', icon(m.done ? 'check' : m.icon)),
    h('div.ms-main',
      h('div.ms-text', m.text),
      h('div.ms-meta', h('span.ms-scope', m.scopeLabel), h('span.ms-num', m.done ? (m.skipped ? 'Übersprungen' : 'Erfüllt') : `${fmt(m.progress)} / ${fmt(m.target)}`)),
      bar(m.progress / m.target, m.done ? 'ok' : '')),
    opts.action || null);
}

export function rankEmblem(rank, cls = '') {
  return h('div.rank-emblem' + (cls ? '.' + cls : ''),
    h('span.re-x', '×'), h('b.re-n', String(rank)), h('span.re-l', 'Rang'));
}

export function createMissionsScreen(ui) {
  const { meta, save } = ui;
  const M = meta.missions;
  const head = pageHeader(ui, { title: 'Missionen', icon: 'target', sub: 'Erfülle alle 3 für den nächsten Rang' });
  const top = h('div.ms-top');
  const list = h('div.ms-list');
  const ladder = h('div.ladder');
  const panel = h('div.missions-panel.glass', top, list, ladder);
  const el = h('section.scr-missions.page.page-right', head.el, panel);

  function render() {
    const rank = M.rank;
    const done = M.doneCount();
    const r = M.rankReward();
    setKids(top,
      rankEmblem(rank),
      h('div.ms-rankinfo',
        h('h2', rank >= M.maxRank ? 'Höchstrang erreicht!' : `Rang ${rank}`),
        h('p', 'Alle Punkte im Lauf werden mit ', h('b.gold', `×${rank}`), ' multipliziert.'),
        h('div.ms-set', h('span.ms-dots', [0, 1, 2].map((i) => h('i' + (i < done ? '.on' : '')))), h('span', `${done} / 3 Missionen erfüllt`)),
        h('div.ms-reward', h('span', rank >= M.maxRank ? 'Belohnung pro Satz:' : `Belohnung für Rang ${rank + 1}:`), rewardChips([{ type: 'prisms', n: r.prisms }, { type: 'shards', n: r.shards }]))));
    const cost = M.skipCost();
    setKids(list, M.list().map((m) => missionCard(m, {
      action: m.done ? null : btn({ cls: 'btn-ghost btn-skip' + (save.data.prisms >= cost ? '' : ' cant'), sfx: 'none', title: 'Mission gegen Prismen überspringen', onClick: (e, b) => skip(m, b, cost) },),
    })));
    list.querySelectorAll('.btn-skip').forEach((b) => { b.append(h('span.btn-label', 'Überspringen'), h('span.skip-cost', icon('prism'), String(cost))); });
    // Rang-Leiter
    const pct = Math.min(1, (rank - 1) / (M.maxRank - 1));
    setKids(ladder,
      h('div.ld-head', h('span', 'Rang-Leiter'), h('span.ld-v', `${rank} / ${M.maxRank}`)),
      h('div.ld-track', h('i.ld-fill', { style: `transform:scaleX(${pct})` }),
        [1, 10, 20, 30, 40, 50].map((n) => h('span.ld-mark' + (rank >= n ? '.on' : ''), { style: `left:${((n - 1) / (M.maxRank - 1)) * 100}%` }, h('b', `×${n}`)))),
    );
  }

  async function skip(m, b, cost) {
    if (save.data.prisms < cost) {
      ui.sfx('uiError'); shake(b);
      ui.toast({ kind: 'error', icon: 'lock', title: 'Nicht genug Prismen', text: `Überspringen kostet ${cost} Prismen.` });
      return;
    }
    const ok = await ui.confirm({ title: 'Mission überspringen?', text: `„${m.text}“ wird für ${cost} Prismen als erfüllt markiert.`, icon: 'target', yes: 'Überspringen' });
    if (!ok) return;
    if (M.skip(m.index)) { ui.sfx('uiBuy'); render(); }
    else { ui.sfx('uiError'); }
  }

  return { name: 'missions', el, view: 'missions', enter: render, refresh: render };
}
