// Rangliste (eigene Läufe + fiktive Rivalen) & Lebenszeit-Statistik.
import { h, icon, fmt, setKids, ballThumb, fmtDuration } from '../dom.js';
import { pageHeader, tabBar } from './common.js';
import { SKIN_BY_ID } from '../../data/skins.js';

export function createLeaderboardScreen(ui) {
  const { meta, save } = ui;
  const head = pageHeader(ui, { title: 'Rangliste & Statistik', icon: 'podium' });
  const body = h('div.lb-body');
  const tabs = tabBar([
    { id: 'board', label: 'Rangliste', icon: 'podium' },
    { id: 'mine', label: 'Meine Läufe', icon: 'user' },
    { id: 'stats', label: 'Statistik', icon: 'chart' },
  ], () => render());
  const panel = h('div.lb-panel.glass', h('div.panel-top', tabs.el), body);
  const el = h('section.scr-lb.page.page-wide', head.el, panel);

  function row(e, i) {
    const medal = e.place <= 3 ? h('span.lb-medal.m' + e.place, String(e.place)) : h('span.lb-place', String(e.place));
    return h('div.lb-row' + (e.you ? '.you' : '') + (e.gapRow ? '.gap' : ''), { style: `--i:${Math.min(i, 12)}` },
      medal,
      h('span.lb-ball', ballThumb(ui, e.skin || 'domnic', 'lb-b')),
      h('span.lb-name', e.name, e.you ? h('span.you-tag', 'Du') : null),
      h('span.lb-skin', (SKIN_BY_ID[e.skin] || {}).name || ''),
      h('span.lb-dist', fmt(e.distance), h('small', ' m')),
      h('span.lb-score', fmt(e.score)));
  }

  function renderBoard() {
    const rows = meta.leaderboard.combined(10);
    if (rows.length > 10) rows[10].gapRow = true;
    const best = Math.max(save.data.highScore || 0, meta.stats.best.score || 0);
    const st = meta.leaderboard.standing(best);
    const side = h('div.lb-side',
      h('div.lb-card', h('small', 'Dein Bestwert'), h('b.big', fmt(best)), h('span', `Platz ${st.place} von ${st.of}`)),
      st.next
        ? h('div.lb-card.next', h('small', 'Nächster Rivale'), h('div.lb-rival', ballThumb(ui, st.next.skin, 'lb-b'), h('b', st.next.name)), h('span', 'Noch ', h('b.gold', fmt(st.gap)), ' Punkte'))
        : h('div.lb-card.next', h('small', 'Spitze!'), h('b', 'Du führst die Rangliste an.')),
      h('p.lb-note', icon('info'), 'Lokale Rangliste – die Rivalen sind erfundene Läufer zum Überholen.'));
    return h('div.lb-split', h('div.lb-table', h('div.lb-row.lb-headrow', h('span', '#'), h('span'), h('span', 'Name'), h('span', 'Kugel'), h('span', 'Distanz'), h('span', 'Punkte')), rows.map(row)), side);
  }

  function renderMine() {
    const own = meta.leaderboard.own();
    if (!own.length) return h('p.empty', icon('play'), 'Noch keine Läufe – drück auf „Spielen“!');
    return h('div.lb-table.mine', h('div.lb-row.lb-headrow', h('span', '#'), h('span'), h('span', 'Name'), h('span', 'Datum'), h('span', 'Distanz'), h('span', 'Punkte')),
      own.map((e, i) => {
        const r = row({ ...e, you: true, place: i + 1 }, i);
        r.querySelector('.lb-skin').textContent = (e.date || '').split('-').reverse().join('.');
        return r;
      }));
  }

  function renderStats() {
    const d = meta.stats.display();
    const tiles = [
      ['star', 'Bestwert', fmt(d.highScore)],
      ['distance', 'Weiteste Strecke', fmt(d.bestDistance) + ' m'],
      ['play', 'Läufe', fmt(d.runs)],
      ['clock', 'Spielzeit', fmtDuration(d.playTime)],
      ['globe', 'Strecke gesamt', fmt(d.distance) + ' m'],
      ['shard', 'Splitter gesammelt', fmt(d.shards)],
      ['prism', 'Prismen gefunden', fmt(d.prisms)],
      ['bot', 'Bots zerstört', fmt(d.enemies)],
      ['jump', 'Sprünge', fmt(d.jumps)],
      ['shrink', 'Schrumpf-Rolls', fmt(d.shrinks)],
      ['trick', 'Tricks', fmt(d.tricks)],
      ['dash', 'Dashes', fmt(d.dashes)],
      ['homing', 'Homing-Angriffe', fmt(d.homing)],
      ['capsule', 'Power-ups', fmt(d.powerups)],
      ['boss', 'VEKTOR besiegt', fmt(d.bosses)],
      ['loop', 'Loopings', fmt(d.loops)],
      ['combo', 'Beste Kombo', '×' + fmt(d.bestCombo)],
      ['homing', 'Längste Homing-Kette', '×' + fmt(d.bestChain)],
      ['zone', 'Zonen entdeckt', `${d.zonesSeen} / 6`],
      ['revive', 'Wiederbelebungen', fmt(d.revives)],
    ];
    return h('div.stat-grid', tiles.map(([ic, label, v], i) => h('div.stat', { style: `--i:${Math.min(i, 14)}` },
      h('span.st-ico', icon(ic)), h('div', h('b', v), h('small', label)))));
  }

  function render() {
    const t = tabs.value;
    setKids(body, t === 'board' ? renderBoard() : t === 'mine' ? renderMine() : renderStats());
  }

  return {
    name: 'leaderboard', el, view: 'other',
    enter(params) { ui.loadThumbs(); tabs.set((params && params.tab) || 'board', true); render(); head.setSub(`Spieler: ${save.data.playerName}`); },
    refresh: render,
  };
}
