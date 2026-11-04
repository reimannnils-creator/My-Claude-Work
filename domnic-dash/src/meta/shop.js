// Shop: dauerhafte Upgrades (Splitter), Verbrauchs-Boosts (Splitter), Kugeln (Splitter/Prismen),
// Tausch Prismen -> Splitter. Nur Spielwährungen – kein Echtgeld.
import { SKINS, SKIN_BY_ID } from '../data/skins.js';
import { MAX_UPGRADE, upgradeCost, powerupDuration } from '../data/balance.js';

export const UPGRADES = [
  { id: 'magnet', name: 'Magnet', icon: 'magnet', unit: 's', desc: 'Zieht alle Splitter in der Nähe an.' },
  { id: 'shield', name: 'Schutzblase', icon: 'shield', unit: 's', desc: 'Fängt einen Treffer ab, solange sie hält.' },
  { id: 'multiplier', name: '×2-Punkte', icon: 'x2', unit: 's', desc: 'Verdoppelt alle Punkte für kurze Zeit.' },
  { id: 'dash', name: 'Dash', icon: 'dash', unit: 's', desc: 'Unverwundbarer Turbo-Sprint, der alles durchbricht.' },
  { id: 'headStart', name: 'Turbostart', icon: 'rocket', unit: 'm', desc: 'Raketenstart über die ersten Meter des Laufs.' },
];

export const BOOSTS = [
  { id: 'headStart', name: 'Turbostart', icon: 'rocket', price: 1200, desc: 'Der Lauf beginnt mit einem Raketenschub.' },
  { id: 'shield', name: 'Schutzblase', icon: 'shield', price: 900, desc: 'Der Lauf beginnt mit aktiver Schutzblase.' },
  { id: 'scoreBoost', name: 'Punkte-Turbo', icon: 'x2', price: 1500, desc: 'Der Lauf beginnt mit ×2-Punkten.' },
];

export const EXCHANGE = [
  { id: 'ex1', prisms: 3, shards: 1200, tag: null },
  { id: 'ex2', prisms: 10, shards: 4500, tag: '+12 %' },
  { id: 'ex3', prisms: 25, shards: 12500, tag: '+25 %' },
];

const changed = (save, bus, key) => { save.persist(); bus.emit('save:changed', { key }); };

export function createShop({ bus, save }) {
  const ups = () => save.data.upgrades || (save.data.upgrades = { magnet: 0, shield: 0, multiplier: 0, dash: 0, headStart: 0 });
  const cons = () => save.data.consumables || (save.data.consumables = { headStart: 0, shield: 0, scoreBoost: 0 });

  const api = {
    upgrades: UPGRADES, boosts: BOOSTS, exchangeOffers: EXCHANGE, skins: SKINS,
    MAX_UPGRADE,

    level: (id) => Math.min(MAX_UPGRADE, ups()[id] || 0),
    cost: (id) => upgradeCost(api.level(id)),
    maxed: (id) => api.level(id) >= MAX_UPGRADE,
    /** Wirkung einer Stufe als Text (z. B. "12,8 s" / "900 m"). */
    effect(id, lvl = api.level(id)) {
      const f = powerupDuration[id];
      if (!f) return '';
      const v = f(Math.min(MAX_UPGRADE, lvl));
      const u = UPGRADES.find((x) => x.id === id)?.unit || 's';
      return u === 'm' ? `${Math.round(v)} m` : `${(Math.round(v * 10) / 10).toFixed(1).replace('.', ',')} s`;
    },
    canUpgrade: (id) => !api.maxed(id) && save.data.shards >= api.cost(id),
    upgrade(id) {
      if (api.maxed(id)) return { ok: false, reason: 'max' };
      const c = api.cost(id);
      if (!save.spend('shards', c)) return { ok: false, reason: 'funds', missing: c - save.data.shards };
      ups()[id] = api.level(id) + 1;
      changed(save, bus, 'upgrades');
      return { ok: true, level: ups()[id] };
    },

    boostCount: (id) => cons()[id] || 0,
    buyBoost(id) {
      const b = BOOSTS.find((x) => x.id === id);
      if (!b) return { ok: false, reason: 'unknown' };
      if (!save.spend('shards', b.price)) return { ok: false, reason: 'funds', missing: b.price - save.data.shards };
      cons()[id] = (cons()[id] || 0) + 1;
      changed(save, bus, 'consumables');
      return { ok: true, count: cons()[id] };
    },
    /** Vor dem Lauf gewählte Boosts verbrauchen -> { headStart, shield, scoreBoost } (0/1) */
    consumeBoosts(sel = {}) {
      const out = { headStart: 0, shield: 0, scoreBoost: 0 };
      for (const k of Object.keys(out)) {
        if (sel[k] && (cons()[k] || 0) > 0) { cons()[k] -= 1; out[k] = 1; }
      }
      if (out.headStart || out.shield || out.scoreBoost) changed(save, bus, 'consumables');
      return out;
    },

    ownsSkin: (id) => save.ownsSkin(id),
    canAffordSkin(id) {
      const s = SKIN_BY_ID[id];
      return !!s && (s.currency === 'prisms' ? save.data.prisms : save.data.shards) >= s.price;
    },
    buySkin(id) {
      const s = SKIN_BY_ID[id];
      if (!s) return { ok: false, reason: 'unknown' };
      if (save.ownsSkin(id)) return { ok: false, reason: 'owned' };
      if (!save.spend(s.currency, s.price)) {
        const have = s.currency === 'prisms' ? save.data.prisms : save.data.shards;
        return { ok: false, reason: 'funds', missing: s.price - have, currency: s.currency };
      }
      save.unlockSkin(id);
      save.persist();
      return { ok: true };
    },
    equipSkin(id) { if (!save.ownsSkin(id)) return false; save.equipSkin(id); return true; },

    exchange(id) {
      const o = EXCHANGE.find((x) => x.id === id);
      if (!o) return { ok: false, reason: 'unknown' };
      if (!save.spend('prisms', o.prisms)) return { ok: false, reason: 'funds', missing: o.prisms - save.data.prisms };
      save.addShards(o.shards);
      return { ok: true };
    },
  };
  return api;
}
