// Lokale Bestenliste: Top 10 eigene Läufe (save.data.leaderboard) + fiktive Rivalen mit
// gestaffelten Punktzahlen (frei erfundene Namen), damit es immer ein nächstes Ziel gibt.
import { dayKey } from './util.js';

export const RIVALS = [
  { name: 'Pixel-Paula', score: 2500, distance: 820, skin: 'domnic' },
  { name: 'Mo Murmel', score: 6000, distance: 1300, skin: 'frost' },
  { name: 'Funkenfritz', score: 12500, distance: 1850, skin: 'volt' },
  { name: 'Lumi Lichtweg', score: 24000, distance: 2450, skin: 'toxin' },
  { name: 'Rasmus Rollo', score: 42000, distance: 3100, skin: 'magma' },
  { name: 'Zara Zickzack', score: 70000, distance: 3800, skin: 'chrome' },
  { name: 'Orbit-Olli', score: 115000, distance: 4650, skin: 'nebula' },
  { name: 'Turbo-Tilda', score: 190000, distance: 5600, skin: 'aurum' },
  { name: 'Nova Flink', score: 320000, distance: 7100, skin: 'gridline' },
  { name: 'Kira Komet', score: 560000, distance: 9300, skin: 'solaris' },
];

export function createLeaderboard({ bus, save }) {
  const own = () => {
    if (!Array.isArray(save.data.leaderboard)) save.data.leaderboard = [];
    return save.data.leaderboard;
  };
  const api = {
    rivals: RIVALS,
    lastResult: null,
    /** Eigene Läufe (absteigend). */
    own() { return own().slice().sort((a, b) => b.score - a.score); },
    /** Gemischte Rangliste: eigene Läufe + Rivalen, absteigend, mit Platzierung. */
    combined(limit = 10) {
      const all = [
        ...own().map((e) => ({ ...e, you: true })),
        ...RIVALS.map((r) => ({ ...r, rival: true })),
      ].sort((a, b) => b.score - a.score);
      all.forEach((e, i) => { e.place = i + 1; });
      const top = all.slice(0, limit);
      const bestYou = all.find((e) => e.you);
      if (bestYou && bestYou.place > limit) top.push(bestYou);
      return top;
    },
    /** Platz einer Punktzahl unter den Rivalen + nächster Rivale darüber. */
    standing(score) {
      const above = RIVALS.filter((r) => r.score > score).sort((a, b) => a.score - b.score);
      const place = 1 + above.length;
      const next = above[0] || null;
      return { place, of: RIVALS.length + 1, next, gap: next ? next.score - score : 0 };
    },
    add(run) {
      const list = own();
      const entry = { name: save.data.playerName || 'Spieler', score: Math.round(run.score || 0), distance: Math.round(run.distance || 0), skin: run.skin || save.data.equippedSkin, date: dayKey() };
      list.push(entry);
      list.sort((a, b) => b.score - a.score);
      const personalPlace = list.indexOf(entry) + 1;
      if (list.length > 10) list.length = 10;
      save.persist();
      const res = { entry, personalPlace: personalPlace <= 10 ? personalPlace : null, ...api.standing(entry.score) };
      api.lastResult = res;
      return res;
    },
  };
  bus.on('run:end', (p = {}) => {
    if (!(p.score > 0) && !(p.distance > 0)) { api.lastResult = null; return; }
    api.add(p);
  });
  return api;
}
