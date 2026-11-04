// Täglich: 7-Tage-Kalender (Serie) + Glücksrad (1× täglich gratis + Bonus-Drehs).
import { h, btn, icon, setKids, fmtTime, rewardChips, pop } from '../dom.js';
import { pageHeader } from './common.js';
import { createWheel } from '../wheel.js';
import { rewardLabel } from '../../meta/rewards.js';

export function createDailyScreen(ui) {
  const { meta, save } = ui;
  const D = meta.daily;
  const head = pageHeader(ui, { title: 'Täglich', icon: 'gift', sub: 'Jeden Tag vorbeischauen lohnt sich' });

  const calGrid = h('div.cal-grid');
  const calInfo = h('div.cal-info');
  const claimWrap = h('div.cal-claim');
  const calPanel = h('div.cal-panel.glass', h('div.panel-title', icon('calendar'), h('span', 'Tagesbonus'), h('small', '7-Tage-Serie')), calGrid, calInfo, claimWrap);

  const wheel = createWheel(ui);
  const spinWrap = h('div.wheel-actions');
  const prizeEl = h('div.prize');
  const wheelInfo = h('div.wheel-info');
  const wheelPanel = h('div.wheel-panel.glass', h('div.panel-title', icon('wheel'), h('span', 'Glücksrad'), h('small', '1× täglich gratis')), h('div.wheel-stage', wheel.el, prizeEl), spinWrap, wheelInfo);

  const el = h('section.scr-daily.page.page-wide', head.el, h('div.daily-body', calPanel, wheelPanel));

  let justClaimed = 0;
  function renderCalendar() {
    const st = D.state();
    setKids(calGrid, D.calendar.map((c) => {
      const got = c.day <= st.claimedUpTo;
      const now = c.day === st.day && st.canClaim;
      const card = h('button.cal-day' + (got ? '.got' : '') + (now ? '.now' : '') + (c.big ? '.big' : '') + (c.day === justClaimed ? '.just' : ''), { type: 'button', style: `--i:${c.day}`, tabindex: now ? null : '-1' },
        h('span.cd-day', `Tag ${c.day}`),
        h('span.cd-icons', c.items.map((it) => icon(it.type === 'shards' ? 'shard' : it.type === 'prisms' ? 'prism' : it.type === 'spin' ? 'wheel' : it.id === 'headStart' ? 'rocket' : it.id === 'shield' ? 'shield' : 'x2', 'cd-ic ' + it.type))),
        h('span.cd-label', c.items.map(rewardLabel).join(' + ')),
        got ? h('span.cd-check', icon('check')) : null);
      if (now) card.addEventListener('click', claim);
      else card.disabled = !now;
      return card;
    }));
    setKids(calInfo,
      h('span.streak', icon('combo'), st.streak > 0 ? `Serie: ${st.streak} ${st.streak === 1 ? 'Tag' : 'Tage'}` : 'Noch keine Serie'),
      st.broken ? h('span.broken', 'Serie unterbrochen – es geht bei Tag 1 weiter') : h('span.cal-hint', 'Tag 7: Prismen + Bonus-Dreh'));
    if (st.canClaim) setKids(claimWrap, btn({ label: `Tag ${st.day} abholen`, icon: 'gift', cls: 'btn-play btn-lg', primary: true, key: 'Enter', sfx: 'none', onClick: claim }));
    else setKids(claimWrap, h('div.cal-wait', icon('check'), h('span', 'Heute abgeholt · nächster Bonus in ', h('b.cal-timer', fmtTime(st.msLeft / 1000)))));
  }

  function claim() {
    const res = D.claim();
    if (!res) { ui.sfx('uiError'); return; }
    ui.sfx('reward');
    justClaimed = res.day;
    ui.toast({ kind: 'reward', icon: 'gift', title: `Tag ${res.day} abgeholt!`, text: res.items.map(rewardLabel).join(' + '), items: res.items });
    render();
    setTimeout(() => { justClaimed = 0; }, 1200);
  }

  let prizeTimer = 0;
  function renderSpin() {
    const free = D.freeSpinAvailable();
    const extra = D.extraSpins();
    const st = D.state();
    if (wheel.spinning) { setKids(spinWrap, btn({ label: 'Dreht …', cls: 'btn-ghost btn-lg', disabled: true })); return; }
    const isPrimary = !D.state().canClaim; // Kalender hat Vorrang für Enter
    if (free) setKids(spinWrap, btn({ label: 'Gratis drehen', icon: 'wheel', cls: 'btn-buy btn-lg', primary: isPrimary, key: isPrimary ? 'Enter' : null, sfx: 'none', onClick: spin }));
    else if (extra > 0) setKids(spinWrap, btn({ label: `Bonus-Dreh (${extra})`, icon: 'wheel', cls: 'btn-blue btn-lg', primary: isPrimary, key: isPrimary ? 'Enter' : null, sfx: 'none', onClick: spin }));
    else setKids(spinWrap, h('div.cal-wait', icon('clock'), h('span', 'Nächster Gratis-Dreh in ', h('b.cal-timer', fmtTime(st.msLeft / 1000)))));
    setKids(wheelInfo, h('span', icon('info'), 'Preise: Splitter, Prismen und Boosts. Kein Echtgeld, keine Einsätze.'));
  }

  function spin() {
    if (wheel.spinning) return;
    const res = D.spin();
    if (!res) { ui.sfx('uiError'); return; }
    prizeEl.classList.remove('show');
    ui.sfx('uiClick');
    wheel.spin(res.index, () => {
      res.commit();
      const jp = !!res.prize.jackpot;
      ui.sfx(jp ? 'highscore' : 'reward');
      setKids(prizeEl, h('div.prize-card' + (jp ? '.jp' : ''), h('small', jp ? 'JACKPOT!' : 'Gewonnen!'), rewardChips(res.prize.items), h('b', res.prize.items.map(rewardLabel).join(' + '))));
      prizeEl.classList.add('show');
      pop(prizeEl.firstChild, 1.12, 360);
      clearTimeout(prizeTimer);
      prizeTimer = setTimeout(() => prizeEl.classList.remove('show'), 3200);
      renderSpin();
      ui.refreshAll();
    }, !!save.data.settings.reducedMotion);
    renderSpin();
  }
  prizeEl.addEventListener('click', () => prizeEl.classList.remove('show'));

  function render() { renderCalendar(); renderSpin(); }

  let lastSec = -1;
  return {
    name: 'daily', el, view: 'other',
    enter() { prizeEl.classList.remove('show'); render(); },
    refresh() { if (!wheel.spinning) render(); },
    update() {
      const sec = Math.floor(D.state().msLeft / 1000);
      if (sec !== lastSec) { lastSec = sec; el.querySelectorAll('.cal-timer').forEach((t) => { t.textContent = fmtTime(sec); }); }
    },
  };
}
