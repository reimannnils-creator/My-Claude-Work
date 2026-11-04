// Hauptmenü: Logo, Navigation, Missions-Tracker, Täglich-Karte, SPIELEN (Enter).
import { h, btn, icon, fmt, kbd, bar, setBar, ballThumb, setKids, fmtTime, rewardChips } from '../dom.js';
import { createLogo } from '../logo.js';
import { SKINS, SKIN_BY_ID } from '../../data/skins.js';

export function createMenuScreen(ui) {
  const { meta, save } = ui;

  const navItems = [
    { id: 'skins', label: 'Kugeln', icon: 'ball' },
    { id: 'shop', label: 'Shop', icon: 'shop' },
    { id: 'missions', label: 'Missionen', icon: 'target' },
    { id: 'daily', label: 'Täglich', icon: 'gift' },
    { id: 'achievements', label: 'Erfolge', icon: 'trophy' },
    { id: 'leaderboard', label: 'Rangliste', icon: 'podium' },
    { id: 'settings', label: 'Einstellungen', icon: 'gear' },
    { id: 'help', label: 'Hilfe', icon: 'help' },
  ];
  const navRefs = {};
  const nav = h('nav.menu-nav', navItems.map((it, i) => {
    const sub = h('small.nb-sub');
    const badge = h('span.nb-badge');
    const b = h('button.navbtn', { type: 'button', style: `--i:${i}`, 'data-id': it.id },
      h('span.nb-ico', icon(it.icon)), h('span.nb-txt', h('b', it.label), sub), badge, icon('next', 'nb-arrow'));
    b.addEventListener('click', () => ui.show(it.id));
    navRefs[it.id] = { b, sub, badge };
    return b;
  }));

  // --- Missions-Karte
  const mRank = h('span.rankchip');
  const mList = h('div.mc-list');
  const mFoot = h('div.card-foot');
  const missionsCard = h('button.card.mcard', { type: 'button', style: '--i:1' },
    h('div.card-head', h('span.card-title', icon('target'), 'Missionen'), mRank), mList, mFoot);
  missionsCard.addEventListener('click', () => ui.show('missions'));

  // --- Täglich-Karte
  const dBody = h('div.dc-body');
  const dBadge = h('span.nb-badge.dc-badge');
  const dailyCard = h('button.card.dcard', { type: 'button', style: '--i:2' },
    h('div.card-head', h('span.card-title', icon('gift'), 'Täglich'), dBadge), dBody);
  dailyCard.addEventListener('click', () => ui.show('daily'));

  // --- Spielen
  const playBtn = btn({ id: 'btnStart', label: 'Spielen', icon: 'play', cls: 'btn-play', primary: true, key: 'Enter', sfx: 'uiOpen', onClick: () => ui.play() });
  const skinChip = h('button.skinchip', { type: 'button', title: 'Kugel wechseln' });
  skinChip.addEventListener('click', () => ui.show('skins'));
  const bestEl = h('span.best');
  const under = h('div.menu-under', skinChip, bestEl);

  const logo = createLogo('menu-logo');
  const top = h('div.menu-top', ui.currencyBar(
    h('div.top-icons',
      btn({ icon: 'fullscreen', cls: 'btn-icon', title: 'Vollbild', onClick: toggleFs }),
      btn({ icon: 'gear', cls: 'btn-icon', title: 'Einstellungen', onClick: () => ui.show('settings') }))));

  const el = h('section.scr-menu',
    top,
    h('div.menu-left', logo, nav),
    h('div.menu-right', missionsCard, dailyCard),
    h('div.menu-bottom', playBtn, under),
    h('div.menu-foot', icon('info'), 'Offline · Keine Werbung · Kein Echtgeld – alles erspielbar'),
  );

  function toggleFs() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch { /* nicht verfügbar */ }
  }

  function refreshBadges() {
    const owned = save.data.ownedSkins.length;
    navRefs.skins.sub.textContent = `${owned} / ${SKINS.length} freigeschaltet`;
    navRefs.shop.sub.textContent = 'Upgrades & Boosts';
    navRefs.missions.sub.textContent = `Rang ${meta.missions.rank} · Multiplikator ×${meta.missions.multiplier}`;
    const dAvail = meta.daily.available();
    navRefs.daily.sub.textContent = dAvail ? 'Belohnung bereit!' : 'Kalender & Glücksrad';
    navRefs.daily.badge.textContent = dAvail ? '!' : '';
    navRefs.daily.b.classList.toggle('hot', dAvail);
    const unc = meta.achievements.unclaimedCount();
    navRefs.achievements.sub.textContent = `${meta.achievements.unlockedCount()} / ${meta.achievements.total} erreicht`;
    navRefs.achievements.badge.textContent = unc ? String(unc) : '';
    const st = meta.leaderboard.standing(Math.max(save.data.highScore || 0, meta.stats.best.score || 0));
    navRefs.leaderboard.sub.textContent = `Platz ${st.place} von ${st.of}`;
    navRefs.settings.sub.textContent = 'Grafik, Audio, Steuerung';
    navRefs.help.sub.textContent = 'Steuerung & Tipps';
    dBadge.textContent = dAvail ? '!' : '';
  }

  function refresh() {
    refreshBadges();
    // Missionen
    const list = meta.missions.list();
    mRank.replaceChildren(h('span', `Rang ${meta.missions.rank}`), h('b', `×${meta.missions.multiplier}`));
    setKids(mList, list.map((m) => h('div.mc-row' + (m.done ? '.done' : ''),
      h('span.mc-ico', icon(m.done ? 'check' : m.icon)),
      h('span.mc-txt', h('span.mc-t', m.text), bar(m.progress / m.target, 'mini')),
      h('span.mc-n', m.done ? '✓' : `${fmt(m.progress)}/${fmt(m.target)}`))));
    const r = meta.missions.rankReward();
    setKids(mFoot, h('span', `${meta.missions.doneCount()} / 3 erfüllt`), h('span.cf-r', h('span.cf-l', 'Rang-Belohnung'), rewardChips([{ type: 'prisms', n: r.prisms }, { type: 'shards', n: r.shards }])));
    // Täglich
    renderDaily();
    // Kugel + Bestwert
    const sk = SKIN_BY_ID[save.data.equippedSkin] || SKINS[0];
    setKids(skinChip, ballThumb(ui, sk.id, 'chip-ball'), h('span', h('b', sk.name), h('small', sk.ability.text)), icon('next', 'chip-arrow'));
    const best = Math.max(save.data.highScore || 0, meta.stats.best.score || 0);
    setKids(bestEl, icon('trophy'), 'Bestwert ', h('b', fmt(best)));
  }

  let lastSec = -1;
  function renderDaily() {
    const st = meta.daily.state();
    const spin = meta.daily.canSpin();
    dailyCard.classList.toggle('ready', st.canClaim || spin);
    const cal = meta.daily.calendar[st.day - 1];
    setKids(dBody,
      st.canClaim
        ? h('div.dc-line.hot', h('span.dc-l', `Tag ${st.day} bereit!`), rewardChips(cal.items))
        : h('div.dc-line', h('span.dc-l', 'Nächster Bonus in'), h('b.dc-timer', fmtTime(st.msLeft / 1000))),
      h('div.dc-line' + (spin ? '.hot' : ''), icon('wheel', 'dc-wico'), h('span.dc-l', spin ? (meta.daily.freeSpinAvailable() ? 'Glücksrad: Gratis-Dreh!' : `Glücksrad: ${meta.daily.extraSpins()} Bonus-Dreh`) : 'Glücksrad: morgen wieder')),
      h('div.dc-week', meta.daily.calendar.map((c) => h('i' + (c.day <= st.claimedUpTo ? '.got' : c.day === st.day && st.canClaim ? '.now' : '')))),
    );
  }

  return {
    name: 'menu', el, view: 'main',
    enter() { refresh(); el.classList.remove('intro'); void el.offsetWidth; el.classList.add('intro'); },
    leave() {},
    refresh, refreshBadges,
    primary() { playBtn.click(); },
    update() {
      const st = meta.daily.state();
      const sec = Math.floor(st.msLeft / 1000);
      if (sec !== lastSec) { lastSec = sec; const t = dBody.querySelector('.dc-timer'); if (t) t.textContent = fmtTime(sec); }
    },
  };
}
