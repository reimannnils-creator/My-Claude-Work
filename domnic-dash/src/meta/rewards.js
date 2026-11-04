// Gemeinsame Belohnungs-Logik: { type: 'shards'|'prisms'|'boost'|'spin', n, id? }
import { fmt } from './util.js';

export const BOOST_NAMES = { headStart: 'Turbostart', shield: 'Schutzblase', scoreBoost: 'Punkte-Turbo' };

export function grant(save, items, bus) {
  for (const it of items || []) {
    const n = Math.max(0, Math.floor(it.n || 0));
    if (!n) continue;
    if (it.type === 'shards') save.addShards(n);
    else if (it.type === 'prisms') save.addPrisms(n);
    else if (it.type === 'boost') {
      const c = save.data.consumables || (save.data.consumables = { headStart: 0, shield: 0, scoreBoost: 0 });
      c[it.id] = (c[it.id] || 0) + n;
      save.persist();
      bus && bus.emit('save:changed', { key: 'consumables' });
    } else if (it.type === 'spin') {
      const d = save.data.daily;
      d.extraSpins = (d.extraSpins || 0) + n;
      save.persist();
      bus && bus.emit('save:changed', { key: 'daily' });
    }
  }
}

export function rewardLabel(it) {
  switch (it.type) {
    case 'shards': return `${fmt(it.n)} Splitter`;
    case 'prisms': return `${fmt(it.n)} ${it.n === 1 ? 'Prisma' : 'Prismen'}`;
    case 'boost': return `${it.n}× ${BOOST_NAMES[it.id] || it.id}`;
    case 'spin': return `${it.n}× Bonus-Dreh`;
    default: return '';
  }
}

/** {shards, prisms} -> Item-Liste */
export function toItems(r) {
  const out = [];
  if (r.shards) out.push({ type: 'shards', n: r.shards });
  if (r.prisms) out.push({ type: 'prisms', n: r.prisms });
  if (r.spins) out.push({ type: 'spin', n: r.spins });
  return out;
}
