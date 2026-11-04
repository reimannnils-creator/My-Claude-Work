// Pause-Menü: Weiter / Neustart / Hauptmenü, aktuelle Missionen, Kurz-Einstellungen.
import { h, btn, icon, fmt, setKids } from '../dom.js';
import { missionCard, rankEmblem } from '../screens/missions.js';
import { audioRows, settingRow } from '../screens/settings.js';
import { toggle } from '../screens/common.js';

export function createPauseOverlay(ui) {
  const { meta, save, game } = ui;
  const runInfo = h('div.pa-run');
  const missions = h('div.pa-missions');
  const quick = h('div.pa-quick');
  const left = h('div.pa-left.glass',
    h('h2.pa-title', icon('pause'), 'Pause'),
    runInfo,
    h('div.pa-btns',
      btn({ label: 'Weiter', icon: 'play', cls: 'btn-play btn-lg', key: 'Enter', primary: true, onClick: resume }),
      btn({ label: 'Neustart', icon: 'reset', cls: 'btn-ghost', onClick: restart }),
      btn({ label: 'Hauptmenü', icon: 'back', cls: 'btn-ghost', onClick: toMenu })),
    h('p.pa-hint', 'Esc = Weiter'));
  const right = h('div.pa-right.glass', h('div.panel-title', icon('target'), h('span', 'Missionen')), missions, h('div.panel-title', icon('gear'), h('span', 'Schnell-Einstellungen')), quick);
  const el = h('div.ov-pause.modal', h('div.pa-wrap', left, right));

  function resume() {
    try { game.resume(); } catch { /* egal */ }
  }
  async function restart() {
    const ok = await ui.confirm({ title: 'Lauf neu starten?', text: 'Der aktuelle Lauf wird abgebrochen.', icon: 'reset', yes: 'Neustart' });
    if (!ok) return;
    ui.startRun({});
  }
  async function toMenu() {
    const ok = await ui.confirm({ title: 'Zurück ins Hauptmenü?', text: 'Der aktuelle Lauf wird beendet.', icon: 'back', yes: 'Zum Menü' });
    if (!ok) return;
    ui.quitToMenu();
  }

  function render() {
    const d = ui.lastHud || {};
    setKids(runInfo,
      h('div.pa-stat', h('small', 'Punkte'), h('b', fmt(d.score || 0))),
      h('div.pa-stat', h('small', 'Distanz'), h('b', fmt(d.distance || 0), h('small', ' m'))),
      h('div.pa-stat', h('small', 'Splitter'), h('b', icon('shard'), fmt(d.shards || 0))));
    setKids(missions, h('div.pa-rank', rankEmblem(meta.missions.rank, 'sm'), h('span', `Rang ${meta.missions.rank} · ${meta.missions.doneCount()} / 3 erfüllt`)),
      meta.missions.list().map((m) => missionCard(m)));
    const st = save.data.settings;
    const audio = audioRows(ui);
    setKids(quick, audio.rows, settingRow('shake', 'Kamerawackeln', null, toggle(st.cameraShake, (v) => ui.setting('cameraShake', v)).el));
  }

  return {
    el,
    open() { render(); },
    refresh() { /* Regler nicht neu bauen */ },
    back() { resume(); },
    primary() { resume(); },
  };
}
