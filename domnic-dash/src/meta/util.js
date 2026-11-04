// Kleine Hilfsfunktionen für die Meta-Systeme (Datum lokal, Zufall, Runden).

/** Lokaler Tages-Schlüssel 'YYYY-MM-DD' (keine UTC-Verschiebung). */
export function dayKey(d = new Date()) {
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  return `${y}-${m < 10 ? '0' : ''}${m}-${day < 10 ? '0' : ''}${day}`;
}

/** Ganze Kalendertage zwischen zwei Tages-Schlüsseln (b - a), DST-sicher. */
export function daysBetween(a, b) {
  if (!a || !b) return Infinity;
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  const ta = Date.UTC(pa[0], pa[1] - 1, pa[2]);
  const tb = Date.UTC(pb[0], pb[1] - 1, pb[2]);
  return Math.round((tb - ta) / 86400000);
}

/** Millisekunden bis zur nächsten lokalen Mitternacht. */
export function msUntilMidnight(now = new Date()) {
  const n = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, n - now);
}

/** Gewichtete Auswahl: items = [{ weight }], rnd ∈ [0,1). Gibt den Index zurück. */
export function pickWeighted(items, rnd = Math.random()) {
  const total = items.reduce((s, it) => s + (it.weight || 0), 0);
  let r = rnd * total;
  for (let i = 0; i < items.length; i++) {
    r -= items[i].weight || 0;
    if (r < 0) return i;
  }
  return items.length - 1;
}

/** "Schöne" Zielwerte für Missionen (25, 150, 1.500 …). */
export function niceRound(v) {
  if (v < 12) return Math.max(1, Math.round(v));
  if (v < 60) return Math.round(v / 5) * 5;
  if (v < 300) return Math.round(v / 10) * 10;
  if (v < 1500) return Math.round(v / 50) * 50;
  if (v < 6000) return Math.round(v / 100) * 100;
  if (v < 30000) return Math.round(v / 500) * 500;
  if (v < 150000) return Math.round(v / 2500) * 2500;
  return Math.round(v / 10000) * 10000;
}

/** Stellt sicher, dass save.data.meta existiert (UI-eigene Zusatzdaten im Spielstand). */
export function metaData(save) {
  const d = save.data;
  if (!d.meta || typeof d.meta !== 'object') d.meta = {};
  const m = d.meta;
  if (!m.life || typeof m.life !== 'object') m.life = {};
  if (!m.best || typeof m.best !== 'object') m.best = {};
  if (!Array.isArray(m.zonesSeen)) m.zonesSeen = ['sunreef'];
  if (!m.boostsUsed || typeof m.boostsUsed !== 'object') m.boostsUsed = { headStart: 0, shield: 0, scoreBoost: 0 };
  if (!m.achClaimed || typeof m.achClaimed !== 'object') m.achClaimed = {};
  if (typeof m.spins !== 'number') m.spins = 0;
  if (typeof m.bestStreak !== 'number') m.bestStreak = 0;
  if (typeof m.missionsDone !== 'number') m.missionsDone = 0;
  return m;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Zahl mit deutschem Tausenderpunkt (unabhängig von Intl/ICU). */
export function fmt(n) {
  n = Math.round(+n || 0);
  const s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return n < 0 ? '−' + s : s;
}
