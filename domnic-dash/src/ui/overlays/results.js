// Ergebnis-Screen: Punkte zählen hoch, Lauf-Statistik, Bestwert-Feier (Konfetti), Missions-Fortschritt,
// Rang-Aufstieg, Ranglisten-Platz, "Nochmal" (Enter, Sofort-Neustart) / "Menü" (Esc).
import { h, btn, icon, fmt, setKids, tween, easeOutCubic, fmtTime, rewardChips, ballThumb, pop } from '../dom.js';
import { missionCard, rankEmblem } from '../screens/missions.js';
import { createConfetti } from '../confetti.js';
import { SKIN_BY_ID } from '../../data/skins.js';

export function createResultsOverlay(ui) {
  const { meta, save } = ui;
  const confetti = createConfetti();
  const title = h('h1.rs-title');
  const sub = h('div.rs-sub');
  const scoreN = h('b.rs-score-n', '0');
  const scoreMeta = h('div.rs-score-meta');
  const record = h('div.rs-record', icon('crown'), 'Neuer Rekord!');
  const stats = h('div.rs-stats');
  const missions = h('div.rs-missions');
  const rankBox = h('div.rs-rank');
  const lb = h('div.rs-lb');
  const box = h('div.rs-wrap',
    h('div.rs-head', title, sub),
    h('div.rs-scorebox', h('small', 'Punkte'), scoreN, record, scoreMeta),
    h('div.rs-cols',
      h('div.rs-left.glass', h('div.panel-title', icon('chart'), h('span', 'Dein Lauf')), stats, lb),
      h('div.rs-right.glass', h('div.panel-title', icon('target'), h('span', 'Missionen')), missions, rankBox)),
    h('div.rs-btns',
      btn({ label: 'Menü', icon: 'back', cls: 'btn-ghost btn-lg', key: 'Esc', onClick: toMenu }),
      btn({ label: 'Nochmal', icon: 'reset', cls: 'btn-play btn-xl', key: 'Enter', primary: true, sfx: 'uiOpen', onClick: again })));
  const el = h('div.ov-results.modal', confetti.el, box);

  const timers = [];
  let cancelCount = null;
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));

  function again() { cleanup(); ui.startRun({}); }
  function toMenu() { cleanup(); ui.closeOverlay(api); ui.quitToMenu(); }
  function cleanup() { timers.forEach(clearTimeout); timers.length = 0; cancelCount && cancelCount(); confetti.stop(); }

  function tile(ic, label, value, extra) {
    return h('div.rs-tile', h('span.rt-ico', icon(ic)), h('div', h('b', value, extra || null), h('small', label)));
  }

  const api = {
    el,
    open(p = {}) {
      cleanup();
      const reduced = !!save.data.settings.reducedMotion;
      const score = Math.round(p.score || 0);
      const best = Math.max(save.data.highScore || 0, score);
      const isRecord = !!p.newHighScore;
      el.classList.toggle('record', isRecord);
      record.classList.remove('on');
      title.textContent = isRecord ? 'Neuer Rekord!' : 'Lauf beendet';
      const skin = SKIN_BY_ID[p.skin] || SKIN_BY_ID[save.data.equippedSkin];
      setKids(sub, ballThumb(ui, skin.id, 'rs-ball'), h('span', skin.name), h('i.dot'), h('span', fmtTime(p.duration || 0)));
      setKids(scoreMeta,
        h('span.multi-chip', `×${p.multiplier || meta.missions.multiplier}`, h('small', ' Multiplikator')),
        h('span.rs-best', icon('trophy'), 'Bestwert ', h('b', fmt(best))));
      setKids(stats,
        tile('distance', 'Distanz', fmt(p.distance || 0), h('small', ' m')),
        tile('shard', 'Splitter', fmt(p.shards || 0), p.shardBonus ? h('small.bonus', ` +${fmt(p.shardBonus)}`) : null),
        tile('bot', 'Bots', fmt(p.enemies || 0)),
        tile('trick', 'Tricks', fmt(p.tricks || 0)),
        tile('combo', 'Max. Kombo', '×' + fmt(p.maxCombo || 0)),
        tile('boss', 'Bosse', fmt(p.bosses || 0)),
        tile('prism', 'Prismen', fmt(p.prisms || 0)),
        tile('clock', 'Zeit', fmtTime(p.duration || 0)));
      // Rangliste
      const r = meta.leaderboard.lastResult;
      setKids(lb, r ? h('div.rs-lbrow', icon('podium'),
        h('span', `Platz ${r.place} von ${r.of}`),
        r.next ? h('span.rs-next', 'Noch ', h('b', fmt(r.gap)), ' bis ', ballThumb(ui, r.next.skin, 'lb-b'), h('b', r.next.name)) : h('span.rs-next', h('b', 'Spitze der Rangliste!'))) : null);
      // Missionen
      const lr = meta.missions.lastRun;
      const list = (lr && lr.missions) || meta.missions.list();
      const freshIds = new Set(((lr && lr.completed) || []).map((m) => m.tid));
      setKids(missions, list.map((m) => missionCard(m, { fresh: freshIds.has(m.tid) })));
      setKids(rankBox);
      rankBox.classList.remove('on');
      if (lr && lr.rankUp) {
        const ru = lr.rankUp;
        setKids(rankBox, rankEmblem(ru.rank, 'sm'), h('div.rr-txt', h('b', `Rang ${ru.rank} erreicht!`), h('span', `Punkte-Multiplikator jetzt ×${ru.rank}`)), rewardChips([{ type: 'prisms', n: ru.reward.prisms }, { type: 'shards', n: ru.reward.shards }]));
      } else {
        const done = list.filter((m) => m.done).length;
        setKids(rankBox, h('div.rr-txt', h('b', `${done} / 3 erfüllt`), h('span', `Alle 3 = Rang ${meta.missions.rank + 1}`)));
        rankBox.classList.add('on', 'quiet');
      }
      // Ablauf
      el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
      const countMs = reduced ? 0 : Math.min(1600, 500 + Math.log10(score + 10) * 220);
      scoreN.textContent = '0';
      if (countMs) cancelCount = tween(countMs, (k) => { scoreN.textContent = fmt(score * k); }, easeOutCubic, () => { scoreN.textContent = fmt(score); });
      else scoreN.textContent = fmt(score);
      later(countMs + 80, () => {
        pop(scoreN, 1.12, 260);
        if (isRecord) {
          record.classList.add('on');
          ui.sfx('highscore');
          if (!reduced) { confetti.burst(220); later(900, () => confetti.burst(120)); }
        }
      });
      later(countMs + 500, () => {
        missions.querySelectorAll('.mission.fresh').forEach((m, i) => later(i * 260, () => m.classList.add('stamp')));
      });
      if (lr && lr.rankUp) {
        later(countMs + 1100, () => {
          rankBox.classList.add('on');
          ui.sfx('rankUp');
          if (!reduced && !isRecord) confetti.burst(90);
        });
      }
    },
    close() { cleanup(); },
    back: toMenu,
    primary: again,
  };
  return api;
}
