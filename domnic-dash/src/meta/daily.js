// Täglich: 7-Tage-Login-Kalender (Serie, steigende Belohnungen) + Glücksrad (1× täglich gratis,
// gewichtete Preise, Bonus-Drehs aus Kalender/Erfolgen). Datumslogik lokal (dayKey).
import { dayKey, daysBetween, msUntilMidnight, pickWeighted, metaData } from './util.js';
import { grant } from './rewards.js';

export const CALENDAR = [
  { day: 1, items: [{ type: 'shards', n: 250 }] },
  { day: 2, items: [{ type: 'boost', id: 'headStart', n: 1 }] },
  { day: 3, items: [{ type: 'shards', n: 600 }] },
  { day: 4, items: [{ type: 'prisms', n: 2 }] },
  { day: 5, items: [{ type: 'boost', id: 'shield', n: 1 }, { type: 'boost', id: 'scoreBoost', n: 1 }] },
  { day: 6, items: [{ type: 'shards', n: 1500 }] },
  { day: 7, items: [{ type: 'prisms', n: 5 }, { type: 'spin', n: 1 }], big: true },
];

// Glücksrad – 8 Felder, Gewichte = relative Wahrscheinlichkeit (Summe 100)
export const WHEEL = [
  { id: 'sh150', items: [{ type: 'shards', n: 150 }], label: '150', icon: 'shard', weight: 22, color: '#1d4fd8' },
  { id: 'hs', items: [{ type: 'boost', id: 'headStart', n: 1 }], label: 'Turbo', icon: 'rocket', weight: 12, color: '#7b2ff7' },
  { id: 'sh400', items: [{ type: 'shards', n: 400 }], label: '400', icon: 'shard', weight: 18, color: '#0e9fbf' },
  { id: 'pr1', items: [{ type: 'prisms', n: 1 }], label: '1', icon: 'prism', weight: 12, color: '#c2187a' },
  { id: 'sh1000', items: [{ type: 'shards', n: 1000 }], label: '1.000', icon: 'shard', weight: 10, color: '#1d4fd8' },
  { id: 'sb', items: [{ type: 'boost', id: 'shield', n: 1 }], label: 'Schild', icon: 'shield', weight: 12, color: '#0e9f6e' },
  { id: 'x2', items: [{ type: 'boost', id: 'scoreBoost', n: 1 }], label: '×2', icon: 'x2', weight: 10, color: '#d9480f' },
  { id: 'jackpot', items: [{ type: 'prisms', n: 5 }], label: '5', icon: 'prism', weight: 4, color: '#e0a800', jackpot: true },
];

export function createDaily({ bus, save }) {
  const dd = () => {
    const d = save.data.daily || (save.data.daily = {});
    if (typeof d.streak !== 'number') d.streak = 0;
    if (typeof d.extraSpins !== 'number') d.extraSpins = 0;
    return d;
  };

  const api = {
    calendar: CALENDAR,
    wheel: WHEEL,

    /** Zustand des Kalenders. day = Tag (1..7), der heute abgeholt wird bzw. wurde. */
    state() {
      const d = dd();
      const today = dayKey();
      const gap = daysBetween(d.lastClaim, today);
      const claimedToday = !!d.lastClaim && gap <= 0;
      const continuing = gap === 1;
      const streak = claimedToday || continuing ? d.streak : 0;
      const day = claimedToday ? ((Math.max(1, d.streak) - 1) % 7) + 1 : (streak % 7) + 1;
      return {
        canClaim: !claimedToday, claimedToday, streak, day,
        claimedUpTo: claimedToday ? day : day - 1,
        broken: !claimedToday && !!d.lastClaim && gap > 1,
        msLeft: msUntilMidnight(),
      };
    },

    claim() {
      const st = api.state();
      if (!st.canClaim) return null;
      const d = dd();
      const newStreak = st.streak + 1;
      const day = ((newStreak - 1) % 7) + 1;
      const entry = CALENDAR[day - 1];
      d.lastClaim = dayKey();
      d.streak = newStreak;
      const m = metaData(save);
      m.bestStreak = Math.max(m.bestStreak || 0, newStreak);
      grant(save, entry.items, bus);
      save.persist();
      bus.emit('save:changed', { key: 'daily' });
      bus.emit('daily:claim', { day, items: entry.items, streak: newStreak });
      return { day, items: entry.items, streak: newStreak };
    },

    freeSpinAvailable() { return dd().lastSpin !== dayKey(); },
    extraSpins() { return dd().extraSpins || 0; },
    canSpin() { return api.freeSpinAvailable() || api.extraSpins() > 0; },
    /** Irgendetwas Tägliches verfügbar? (Badge im Menü) */
    available() { return api.state().canClaim || api.canSpin(); },

    /**
     * Dreht das Rad: Ergebnis steht sofort fest und der Dreh ist verbraucht; die Belohnung wird
     * mit commit() nach der Animation gutgeschrieben (geht bei Abbruch nicht verloren).
     */
    spin(rnd = Math.random()) {
      if (!api.canSpin()) return null;
      const d = dd();
      const index = pickWeighted(WHEEL, rnd);
      if (api.freeSpinAvailable()) d.lastSpin = dayKey();
      else d.extraSpins = Math.max(0, d.extraSpins - 1);
      d.pendingPrize = WHEEL[index].id;
      metaData(save).spins += 1;
      save.persist(true);
      let done = false;
      return {
        index, prize: WHEEL[index],
        commit() {
          if (done) return; done = true;
          if (dd().pendingPrize) { dd().pendingPrize = null; grant(save, WHEEL[index].items, bus); }
          save.persist();
          bus.emit('save:changed', { key: 'daily' });
        },
      };
    },
  };

  // Abgebrochener Dreh (Seite geschlossen) -> Preis nachträglich gutschreiben
  const pend = dd().pendingPrize;
  if (pend) {
    const w = WHEEL.find((x) => x.id === pend);
    dd().pendingPrize = null;
    if (w) grant(save, w.items, bus);
    save.persist();
  }
  return api;
}
