// Kugel-Auswahl: Raster mit Vorschaubildern, Details (Seltenheit, Fähigkeit), Kaufen/Ausrüsten.
// Live-3D-Vorschau über game.setSkin(id); beim Verlassen wieder die ausgerüstete Kugel.
import { h, btn, icon, fmt, ballThumb, setKids, shake, pop, money } from '../dom.js';
import { pageHeader } from './common.js';
import { SKINS, SKIN_BY_ID, RARITY } from '../../data/skins.js';

export function createSkinsScreen(ui) {
  const { meta, save, game } = ui;
  const head = pageHeader(ui, { title: 'Kugeln', icon: 'ball' });
  let selected = save.data.equippedSkin;

  // ---- Details
  const dRarity = h('span.sd-rarity');
  const dName = h('h2.sd-name');
  const dTag = h('p.sd-tag');
  const dAbility = h('div.sd-ability');
  const dActions = h('div.sd-actions');
  const dIndex = h('span.sd-index');
  const detail = h('div.skins-detail.glass', h('div.sd-top', dRarity, dIndex), dName, dTag, dAbility, dActions);

  const prevB = btn({ icon: 'back', cls: 'btn-icon btn-round', title: 'Vorherige Kugel', onClick: () => step(-1) });
  const nextB = btn({ icon: 'next', cls: 'btn-icon btn-round', title: 'Nächste Kugel', onClick: () => step(1) });
  const stage = h('div.skins-stage', prevB, h('div.stage-ring'), nextB);

  // ---- Raster
  const cards = new Map();
  const grid = h('div.skins-grid', SKINS.map((s, i) => {
    const thumb = h('span.sk-thumb');
    const price = h('span.sk-price');
    const c = h('button.skcard.r-' + s.rarity, { type: 'button', 'data-id': s.id, style: `--i:${i};--rc:${RARITY[s.rarity].color}` },
      thumb, h('span.sk-name', s.name), price, h('span.sk-eq', icon('check')));
    c.addEventListener('click', () => select(s.id));
    c.addEventListener('dblclick', () => action());
    c.addEventListener('focus', () => { if (ui.kbdNav) select(s.id); });
    cards.set(s.id, { c, thumb, price });
    return c;
  }));
  const ownedEl = h('span.sg-count');
  const panel = h('div.skins-panel.glass', h('div.sg-head', h('span.sg-title', icon('ball'), 'Sammlung'), ownedEl), grid);

  const el = h('section.scr-skins.page', head.el, stage, detail, panel);

  function step(d) {
    const i = SKINS.findIndex((s) => s.id === selected);
    const n = SKINS[(i + d + SKINS.length) % SKINS.length];
    select(n.id);
    if (ui.kbdNav) cards.get(n.id).c.focus({ preventScroll: true });
  }

  function select(id) {
    if (!SKIN_BY_ID[id]) return;
    const changed = id !== selected;
    selected = id;
    try { game.setSkin && game.setSkin(id); } catch { /* egal */ }
    renderDetail();
    for (const [k, r] of cards) r.c.classList.toggle('sel', k === id);
    if (changed) { ui.sfx('uiHover'); pop(detail, 1.02, 200); }
  }

  function renderDetail() {
    const s = SKIN_BY_ID[selected];
    const rar = RARITY[s.rarity];
    detail.style.setProperty('--rc', rar.color);
    detail.style.setProperty('--c1', s.colors[0]);
    detail.style.setProperty('--c2', s.colors[1]);
    dRarity.textContent = rar.name;
    dIndex.textContent = `${SKINS.indexOf(s) + 1} / ${SKINS.length}`;
    dName.textContent = s.name;
    dTag.textContent = s.tagline;
    setKids(dAbility, h('span.sa-ico', icon('sparkle')), h('div', h('small', 'Fähigkeit'), h('b', s.ability.text)));
    const owned = save.ownsSkin(s.id);
    const equipped = save.data.equippedSkin === s.id;
    if (equipped) {
      setKids(dActions, h('div.sd-equipped', icon('check'), 'Ausgerüstet'));
    } else if (owned) {
      setKids(dActions, btn({ label: 'Ausrüsten', icon: 'check', cls: 'btn-blue btn-lg', primary: true, key: 'Enter', onClick: action }));
    } else {
      const afford = meta.shop.canAffordSkin(s.id);
      const b = btn({ label: 'Kaufen', cls: 'btn-buy btn-lg' + (afford ? '' : ' cant'), primary: true, key: 'Enter', sfx: 'none', onClick: action });
      b.insertBefore(money(s.currency, s.price, 'btn-price'), b.querySelector('.btn-kbd'));
      setKids(dActions, b, afford ? null : h('div.sd-hint', icon('lock'), `Dir fehlen ${fmt(s.price - (s.currency === 'prisms' ? save.data.prisms : save.data.shards))} ${s.currency === 'prisms' ? 'Prismen' : 'Splitter'}`));
    }
  }

  function renderGrid() {
    ownedEl.textContent = `${save.data.ownedSkins.length} / ${SKINS.length}`;
    for (const s of SKINS) {
      const r = cards.get(s.id);
      setKids(r.thumb, ballThumb(ui, s.id, 'sk-ball'));
      const owned = save.ownsSkin(s.id);
      const eq = save.data.equippedSkin === s.id;
      r.c.classList.toggle('owned', owned);
      r.c.classList.toggle('equipped', eq);
      r.c.classList.toggle('locked', !owned);
      if (eq) setKids(r.price, h('span.sk-state', 'Aktiv'));
      else if (owned) setKids(r.price, h('span.sk-state.own', 'Im Besitz'));
      else setKids(r.price, money(s.currency, s.price, meta.shop.canAffordSkin(s.id) ? '' : 'cant'));
    }
  }

  async function action() {
    const s = SKIN_BY_ID[selected];
    if (save.data.equippedSkin === s.id) return;
    if (save.ownsSkin(s.id)) {
      meta.shop.equipSkin(s.id);
      ui.sfx('uiBuy');
      ui.toast({ kind: 'info', icon: 'check', title: `${s.name} ausgerüstet`, text: s.ability.text });
      renderGrid(); renderDetail();
      pop(cards.get(s.id).c, 1.08);
      return;
    }
    if (!meta.shop.canAffordSkin(s.id)) {
      ui.sfx('uiError');
      shake(dActions);
      return;
    }
    const cur = s.currency === 'prisms' ? 'Prismen' : 'Splitter';
    const ok = await ui.confirm({ title: `${s.name} kaufen?`, text: `Kosten: ${fmt(s.price)} ${cur}. Die Kugel wird sofort ausgerüstet.`, icon: 'ball', yes: 'Kaufen', no: 'Abbrechen' });
    if (!ok) return;
    const res = meta.shop.buySkin(s.id);
    if (!res.ok) { ui.sfx('uiError'); shake(dActions); return; }
    meta.shop.equipSkin(s.id);
    ui.sfx('uiBuy');
    setTimeout(() => ui.sfx('reward'), 180);
    ui.toast({ kind: 'reward', icon: 'sparkle', title: 'Neue Kugel!', text: `${s.name} gehört jetzt dir – ${s.ability.text}` });
    renderGrid(); renderDetail();
    const c = cards.get(s.id).c;
    c.classList.remove('unlocked'); void c.offsetWidth; c.classList.add('unlocked');
  }

  return {
    name: 'skins', el, view: 'skins',
    enter(params) {
      selected = (params && params.id) || save.data.equippedSkin;
      ui.loadThumbs();
      renderGrid();
      select(selected);
      head.setSub('Wähle deine Kugel – jede hat eine eigene Fähigkeit');
    },
    leave() { try { game.setSkin && game.setSkin(save.data.equippedSkin); } catch { /* egal */ } },
    refresh() { renderGrid(); renderDetail(); },
    primary: action,
    onKey(e) {
      const a = document.activeElement;
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && a && a.classList && a.classList.contains('skcard')) { action(); return true; }
      if (!ui.kbdNav && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !(a && el.contains(a))) { step(e.code === 'ArrowLeft' ? -1 : 1); return true; }
      return false;
    },
  };
}
