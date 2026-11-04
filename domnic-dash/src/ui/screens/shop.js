// Shop: Upgrades (5 Stufen, Dauer-Anzeige), Verbrauchs-Boosts, Prismen-Tausch, Link zu Kugeln.
import { h, btn, icon, fmt, setKids, shake, pop, money } from '../dom.js';
import { pageHeader, tabBar } from './common.js';

export function createShopScreen(ui) {
  const { meta, save } = ui;
  const shop = meta.shop;
  const head = pageHeader(ui, { title: 'Shop', icon: 'shop', sub: 'Nur Spielwährung – alles im Spiel verdienbar' });
  const body = h('div.shop-body');
  const tabs = tabBar([
    { id: 'upgrades', label: 'Upgrades', icon: 'up' },
    { id: 'boosts', label: 'Boosts', icon: 'rocket' },
    { id: 'exchange', label: 'Prismen-Tausch', icon: 'swap' },
  ], () => { render(); ui.sfx('uiClick'); });
  const skinsLink = btn({ label: 'Kugeln', icon: 'ball', cls: 'btn-ghost btn-sm', onClick: () => ui.show('skins') });
  const panel = h('div.shop-panel.glass', h('div.panel-top', tabs.el, skinsLink), body);
  const el = h('section.scr-shop.page.page-right', head.el, panel);

  function fail(node, res, cur = 'Splitter') {
    ui.sfx('uiError');
    shake(node);
    if (res && res.reason === 'funds') ui.toast({ kind: 'error', icon: 'lock', title: 'Nicht genug ' + cur, text: `Dir fehlen noch ${fmt(res.missing)} ${cur}.` });
  }

  function renderUpgrades() {
    return h('div.up-list', shop.upgrades.map((u, i) => {
      const lvl = shop.level(u.id);
      const maxed = shop.maxed(u.id);
      const cost = shop.cost(u.id);
      const afford = save.data.shards >= cost;
      const pips = h('div.pips', Array.from({ length: shop.MAX_UPGRADE }, (_, k) => h('i' + (k < lvl ? '.on' : ''), { style: `--k:${k}` })));
      const eff = h('div.up-eff', icon('clock'), h('b', shop.effect(u.id, lvl)),
        maxed ? h('span.up-max', 'MAX') : h('span.up-next', icon('next'), shop.effect(u.id, lvl + 1)));
      const buy = maxed
        ? h('div.up-done', icon('check'), 'Voll ausgebaut')
        : btn({ cls: 'btn-buy' + (afford ? '' : ' cant'), sfx: 'none', onClick: (e, b) => {
          const res = shop.upgrade(u.id);
          if (!res.ok) return fail(b, res);
          ui.sfx('uiBuy');
          render();
          const row = body.querySelectorAll('.up-row')[i];
          if (row) { row.classList.add('bought'); const pip = row.querySelectorAll('.pips i')[res.level - 1]; if (pip) pop(pip, 1.6, 320); }
        } });
      if (!maxed) buy.prepend(money('shards', cost, 'btn-price'));
      return h('div.up-row' + (maxed ? '.maxed' : ''), { style: `--i:${i}` },
        h('span.up-ico', icon(u.icon)),
        h('div.up-info', h('b.up-name', u.name, h('span.up-lvl', `Stufe ${lvl}/${shop.MAX_UPGRADE}`)), h('span.up-desc', u.desc)),
        h('div.up-mid', pips, eff),
        buy);
    }));
  }

  function renderBoosts() {
    return h('div.boost-grid', shop.boosts.map((b, i) => {
      const n = shop.boostCount(b.id);
      const afford = save.data.shards >= b.price;
      const buy = btn({ cls: 'btn-buy' + (afford ? '' : ' cant'), sfx: 'none', onClick: (e, node) => {
        const res = shop.buyBoost(b.id);
        if (!res.ok) return fail(node, res);
        ui.sfx('uiBuy');
        render();
        const cnt = body.querySelectorAll('.bc-count')[i];
        if (cnt) pop(cnt, 1.4, 300);
      } });
      buy.prepend(money('shards', b.price, 'btn-price'));
      return h('div.boost-card', { style: `--i:${i}` },
        h('span.bc-ico', icon(b.icon)),
        h('b.bc-name', b.name),
        h('span.bc-desc', b.desc),
        h('span.bc-count', 'Im Besitz: ', h('b', String(n))),
        buy);
    }), h('p.shop-note', icon('info'), 'Boosts wählst du vor dem Lauf aus (nach „Spielen“). Upgrades verlängern ihre Wirkung.'));
  }

  function renderExchange() {
    return h('div.ex-grid', shop.exchangeOffers.map((o, i) => {
      const afford = save.data.prisms >= o.prisms;
      const buy = btn({ label: 'Tauschen', cls: 'btn-blue' + (afford ? '' : ' cant'), sfx: 'none', onClick: async (e, node) => {
        if (!afford) return fail(node, { reason: 'funds', missing: o.prisms - save.data.prisms }, 'Prismen');
        const ok = await ui.confirm({ title: 'Prismen tauschen?', text: `${o.prisms} Prismen gegen ${fmt(o.shards)} Splitter tauschen?`, icon: 'swap', yes: 'Tauschen' });
        if (!ok) return;
        const res = shop.exchange(o.id);
        if (!res.ok) return fail(node, res, 'Prismen');
        ui.sfx('uiBuy');
        setTimeout(() => ui.sfx('reward'), 160);
        render();
      } });
      return h('div.ex-card' + (o.tag ? '.best' : ''), { style: `--i:${i}` },
        o.tag ? h('span.ex-tag', o.tag) : null,
        h('div.ex-from', icon('prism'), h('b', String(o.prisms))),
        icon('arrowDown', 'ex-arrow'),
        h('div.ex-to', icon('shard'), h('b', fmt(o.shards))),
        buy);
    }), h('p.shop-note', icon('info'), 'Prismen verdienst du durch Missionen, Erfolge, den Tagesbonus, das Glücksrad und seltene Funde im Lauf.'));
  }

  function render() {
    const t = tabs.value;
    setKids(body, t === 'upgrades' ? renderUpgrades() : t === 'boosts' ? renderBoosts() : renderExchange());
  }

  return {
    name: 'shop', el, view: 'shop',
    enter(params) { tabs.set((params && params.tab) || tabs.value || 'upgrades', true); render(); },
    refresh: render,
    onKey(e) {
      if (e.code === 'KeyQ' || e.code === 'KeyE') {
        const ids = ['upgrades', 'boosts', 'exchange'];
        const i = ids.indexOf(tabs.value);
        tabs.set(ids[(i + (e.code === 'KeyE' ? 1 : 2)) % 3]);
        return true;
      }
      return false;
    },
  };
}
