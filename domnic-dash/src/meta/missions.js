// Missionen: immer 3 aktiv. Alle 3 erfüllt -> Rang +1 (= Punkte-Multiplikator, max ×50) + Belohnung.
// Rein datengetrieben: Vorlagen-Pool mit Skalierung nach Rang. Speichert in save.data.missions.
// Events: mission:progress { mission }, mission:complete { mission }, rank:up { rank, reward, maxed }
import { niceRound, fmt, metaData } from './util.js';

export const MAX_RANK = 50;

const R = (key) => (st) => st.runValue(key);
const PU = (id) => (st) => (st.run ? st.run.pu[id] || 0 : 0);
const ZONE = (id) => (st) => (st.run && st.run.zones.includes(id) ? 1 : 0);
const L = (key) => (st) => +st.life[key] || 0;
const BOOST = (key) => (st) => +metaData(st._save).boostsUsed[key] || 0;
const times = (n, one, many) => (n === 1 ? one : many);

/**
 * Vorlagen. scope 'run' = innerhalb EINES Laufs (Fortschritt = bester Lauf),
 * scope 'total' = über alle Läufe ab Annahme der Mission.
 * target(rank) = niceRound(min(cap, base + step * (rank - 1)))
 */
export const MISSION_POOL = [
  // ---------- In einem Lauf ----------
  { id: 'run_shards', group: 'shard', scope: 'run', get: R('shard'), base: 150, step: 30, cap: 1500, icon: 'shard', text: (n) => `Sammle ${fmt(n)} Splitter in einem Lauf` },
  { id: 'run_distance', group: 'dist', scope: 'run', get: R('distance'), base: 800, step: 140, cap: 9000, icon: 'distance', text: (n) => `Laufe ${fmt(n)} m in einem Lauf` },
  { id: 'run_score', group: 'score', scope: 'run', get: R('score'), base: 4000, step: 4500, cap: 400000, icon: 'star', text: (n) => `Erziele ${fmt(n)} Punkte in einem Lauf` },
  { id: 'run_enemies', group: 'enemy', scope: 'run', get: R('enemy'), base: 6, step: 1.4, cap: 60, icon: 'bot', text: (n) => `Zerstöre ${fmt(n)} Bots in einem Lauf` },
  { id: 'run_jumps', group: 'jump', scope: 'run', get: R('jump'), base: 25, step: 3, cap: 160, icon: 'jump', text: (n) => `Springe ${fmt(n)}-mal in einem Lauf` },
  { id: 'run_shrinks', group: 'shrink', scope: 'run', get: R('shrink'), base: 12, step: 2, cap: 100, icon: 'shrink', text: (n) => `Mach ${fmt(n)}-mal den Schrumpf-Roll in einem Lauf` },
  { id: 'run_lanes', group: 'lane', scope: 'run', get: R('lane'), base: 40, step: 5, cap: 300, icon: 'lane', text: (n) => `Wechsle ${fmt(n)}-mal die Spur in einem Lauf` },
  { id: 'run_chain', group: 'homing', scope: 'run', get: R('maxChain'), base: 2, step: 0.16, cap: 8, icon: 'homing', text: (n) => `Schaffe eine Homing-Kette ×${n}` },
  { id: 'run_tricks', group: 'trick', scope: 'run', get: R('trick'), base: 3, step: 0.6, cap: 30, icon: 'trick', text: (n) => `Lande ${fmt(n)} ${times(n, 'Trick', 'Tricks')} in einem Lauf` },
  { id: 'run_dashes', group: 'dash', scope: 'run', get: R('dash'), base: 2, step: 0.22, cap: 10, icon: 'dash', text: (n) => `Zünde ${fmt(n)}-mal den Dash in einem Lauf` },
  { id: 'run_powerups', group: 'powerup', scope: 'run', get: R('powerup'), base: 3, step: 0.4, cap: 20, icon: 'capsule', text: (n) => `Sammle ${fmt(n)} Power-ups in einem Lauf` },
  { id: 'run_magnets', group: 'pu_magnet', scope: 'run', get: PU('magnet'), base: 2, step: 0.15, cap: 8, icon: 'magnet', text: (n) => `Sammle ${fmt(n)} ${times(n, 'Magnet', 'Magnete')} in einem Lauf` },
  { id: 'run_shields', group: 'pu_shield', scope: 'run', get: PU('shield'), base: 2, step: 0.15, cap: 8, icon: 'shield', text: (n) => `Sammle ${fmt(n)} ${times(n, 'Schild', 'Schilde')} in einem Lauf` },
  { id: 'run_multis', group: 'pu_multi', scope: 'run', get: PU('multiplier'), base: 1, step: 0.12, cap: 6, icon: 'x2', text: (n) => `Sammle ${fmt(n)} ×2-${times(n, 'Kapsel', 'Kapseln')} in einem Lauf` },
  { id: 'run_mega', group: 'pu_mega', scope: 'run', get: PU('megashard'), base: 1, step: 0.1, cap: 5, minRank: 2, icon: 'shard', text: (n) => n === 1 ? 'Schnapp dir einen Mega-Splitter' : `Schnapp dir ${n} Mega-Splitter in einem Lauf` },
  { id: 'run_prisms', group: 'prism', scope: 'run', get: R('prism'), base: 1, step: 0.08, cap: 5, minRank: 3, icon: 'prism', text: (n) => n === 1 ? 'Finde ein Prisma in einem Lauf' : `Finde ${n} Prismen in einem Lauf` },
  { id: 'run_nohit', group: 'nohit', scope: 'run', get: R('noHitDist'), base: 600, step: 90, cap: 5000, icon: 'shield', text: (n) => `Laufe ${fmt(n)} m ohne Treffer` },
  { id: 'run_noshard', group: 'noshard', scope: 'run', get: R('noShardDist'), base: 300, step: 35, cap: 1800, minRank: 2, icon: 'noshard', text: (n) => `Laufe ${fmt(n)} m, ohne einen Splitter einzusammeln` },
  { id: 'run_nojump', group: 'nojump', scope: 'run', get: R('noJumpDist'), base: 400, step: 50, cap: 3000, icon: 'jump', text: (n) => `Laufe ${fmt(n)} m, ohne zu springen` },
  { id: 'run_samelane', group: 'samelane', scope: 'run', get: R('sameLane'), base: 250, step: 30, cap: 1500, icon: 'lane', text: (n) => `Bleib ${fmt(n)} m lang in derselben Spur` },
  { id: 'run_nearmiss', group: 'nearmiss', scope: 'run', get: R('nearMiss'), base: 5, step: 0.8, cap: 40, icon: 'bolt', text: (n) => `Weiche ${fmt(n)}-mal haarscharf aus in einem Lauf` },
  { id: 'run_loops', group: 'loop', scope: 'run', get: R('loop'), base: 1, step: 0.15, cap: 6, minRank: 2, icon: 'loop', text: (n) => n === 1 ? 'Durchfahre einen Looping' : `Durchfahre ${n} Loopings in einem Lauf` },
  { id: 'run_springs', group: 'spring', scope: 'run', get: R('spring'), base: 3, step: 0.4, cap: 20, icon: 'spring', text: (n) => `Nutze ${fmt(n)} Sprungfedern in einem Lauf` },
  { id: 'run_speedpads', group: 'speedpad', scope: 'run', get: R('speedpad'), base: 4, step: 0.5, cap: 25, icon: 'speed', text: (n) => `Fahre über ${fmt(n)} Turbo-Pads in einem Lauf` },
  { id: 'run_combo', group: 'combo', scope: 'run', get: R('maxCombo'), base: 5, step: 1, cap: 50, icon: 'combo', text: (n) => `Erreiche eine Kombo von ×${n}` },
  { id: 'run_held', group: 'held', scope: 'run', get: R('maxHeld'), base: 100, step: 20, cap: 800, icon: 'shard', text: (n) => `Halte ${fmt(n)} Splitter gleichzeitig` },
  { id: 'run_boss', group: 'boss', scope: 'run', get: R('bossDefeat'), base: 1, step: 0.05, cap: 3, minRank: 5, icon: 'boss', text: (n) => n === 1 ? 'Besiege VEKTOR' : `Besiege VEKTOR ${n}-mal in einem Lauf` },
  { id: 'zone_crystal', group: 'zone', scope: 'run', get: ZONE('crystal'), fixed: 1, maxRank: 10, icon: 'zone', zone: 'crystal', text: () => 'Erreiche die Kristallschlucht' },
  { id: 'zone_neon', group: 'zone', scope: 'run', get: ZONE('neon'), fixed: 1, minRank: 4, maxRank: 18, icon: 'zone', zone: 'neon', text: () => 'Erreiche den Neon-Boulevard' },
  { id: 'zone_ember', group: 'zone', scope: 'run', get: ZONE('ember'), fixed: 1, minRank: 8, icon: 'zone', zone: 'ember', text: () => 'Erreiche das Glutwerk' },
  { id: 'zone_cloud', group: 'zone', scope: 'run', get: ZONE('cloud'), fixed: 1, minRank: 14, icon: 'zone', zone: 'cloud', text: () => 'Erreiche den Wolkenhain' },
  { id: 'zone_frost', group: 'zone', scope: 'run', get: ZONE('frost'), fixed: 1, minRank: 20, icon: 'zone', zone: 'frost', text: () => 'Erreiche den Frostgipfel' },
  // ---------- Boosts (kumuliert) ----------
  { id: 'use_headstart', group: 'boost', scope: 'total', get: BOOST('headStart'), base: 1, step: 0.06, cap: 4, minRank: 2, icon: 'rocket', text: (n) => n === 1 ? 'Benutze einen Turbostart' : `Benutze ${n} Turbostarts` },
  { id: 'use_shield', group: 'boost', scope: 'total', get: BOOST('shield'), base: 1, step: 0.06, cap: 4, minRank: 3, icon: 'shield', text: (n) => n === 1 ? 'Starte einen Lauf mit Schutzblase' : `Starte ${n} Läufe mit Schutzblase` },
  { id: 'use_score', group: 'boost', scope: 'total', get: BOOST('scoreBoost'), base: 1, step: 0.06, cap: 4, minRank: 4, icon: 'x2', text: (n) => n === 1 ? 'Benutze einen Punkte-Turbo' : `Benutze ${n} Punkte-Turbos` },
  // ---------- Insgesamt ----------
  { id: 'tot_shards', group: 'shard', scope: 'total', get: L('shards'), base: 800, step: 160, cap: 12000, icon: 'shard', text: (n) => `Sammle insgesamt ${fmt(n)} Splitter` },
  { id: 'tot_distance', group: 'dist', scope: 'total', get: L('distance'), base: 3000, step: 600, cap: 50000, icon: 'distance', text: (n) => `Laufe insgesamt ${fmt(n)} m` },
  { id: 'tot_enemies', group: 'enemy', scope: 'total', get: L('enemies'), base: 25, step: 5, cap: 300, icon: 'bot', text: (n) => `Zerstöre insgesamt ${fmt(n)} Bots` },
  { id: 'tot_jumps', group: 'jump', scope: 'total', get: L('jumps'), base: 100, step: 15, cap: 800, icon: 'jump', text: (n) => `Springe insgesamt ${fmt(n)}-mal` },
  { id: 'tot_runs', group: 'runs', scope: 'total', get: L('runs'), base: 3, step: 0.3, cap: 15, icon: 'play', text: (n) => n === 1 ? 'Beende einen Lauf' : `Spiele ${n} Läufe` },
  { id: 'tot_tricks', group: 'trick', scope: 'total', get: L('tricks'), base: 12, step: 2, cap: 150, icon: 'trick', text: (n) => `Lande insgesamt ${fmt(n)} Tricks` },
  { id: 'tot_score', group: 'score', scope: 'total', get: L('scoreTotal'), base: 15000, step: 12000, cap: 1500000, icon: 'star', text: (n) => `Erziele insgesamt ${fmt(n)} Punkte` },
  { id: 'tot_prisms', group: 'prism', scope: 'total', get: L('prisms'), base: 2, step: 0.2, cap: 15, minRank: 3, icon: 'prism', text: (n) => `Sammle insgesamt ${n} Prismen` },
  { id: 'tot_dashes', group: 'dash', scope: 'total', get: L('dashes'), base: 6, step: 1, cap: 50, icon: 'dash', text: (n) => `Zünde insgesamt ${fmt(n)}-mal den Dash` },
  { id: 'tot_powerups', group: 'powerup', scope: 'total', get: L('powerups'), base: 10, step: 1.5, cap: 100, icon: 'capsule', text: (n) => `Sammle insgesamt ${fmt(n)} Power-ups` },
  { id: 'tot_homing', group: 'homing', scope: 'total', get: L('homing'), base: 8, step: 1.5, cap: 120, icon: 'homing', text: (n) => `Lande insgesamt ${fmt(n)} Homing-Angriffe` },
  { id: 'tot_nearmiss', group: 'nearmiss', scope: 'total', get: L('nearMisses'), base: 20, step: 3, cap: 200, icon: 'bolt', text: (n) => `Weiche insgesamt ${fmt(n)}-mal haarscharf aus` },
  { id: 'tot_shrinks', group: 'shrink', scope: 'total', get: L('shrinks'), base: 50, step: 8, cap: 500, icon: 'shrink', text: (n) => `Mach insgesamt ${fmt(n)}-mal den Schrumpf-Roll` },
  { id: 'tot_bosses', group: 'boss', scope: 'total', get: L('bosses'), base: 2, step: 0.2, cap: 10, minRank: 7, icon: 'boss', text: (n) => `Besiege VEKTOR insgesamt ${n}-mal` },
  { id: 'tot_springs', group: 'spring', scope: 'total', get: L('springs'), base: 15, step: 2, cap: 150, icon: 'spring', text: (n) => `Nutze insgesamt ${fmt(n)} Sprungfedern` },
];
export const MISSION_BY_ID = Object.fromEntries(MISSION_POOL.map((t) => [t.id, t]));

export function missionTarget(t, rank) {
  if (t.fixed) return t.fixed;
  return niceRound(Math.min(t.cap, t.base + t.step * (rank - 1)));
}
export const rankReward = (rank) => ({ prisms: 2 + Math.floor(rank / 5), shards: 250 + rank * 50 });
export const skipCost = (rank) => 3 + Math.floor(rank / 5);

export function createMissions({ bus, save, stats }) {
  stats._save = save;
  const md = () => {
    const d = save.data;
    if (!d.missions || typeof d.missions !== 'object') d.missions = { active: [], rank: 1, completed: 0 };
    const m = d.missions;
    if (!Array.isArray(m.active)) m.active = [];
    if (!(m.rank >= 1)) m.rank = 1;
    if (!(m.completed >= 0)) m.completed = 0;
    return m;
  };
  let pendingRankUp = false;
  let finalEval = false; // während der Auswertung von 'run:end' zählen die Endwerte des Laufs
  let lastShown = [0, 0, 0];
  const runLive = () => !!(stats.run && (stats.run.active || finalEval));
  const api = {
    lastRun: null, // { missions: [...Ansicht], completed: [Ansicht], rankUp: {rank, reward}|null }

    get rank() { return md().rank; },
    get multiplier() { return md().rank; },
    get maxRank() { return MAX_RANK; },
    skipCost: () => skipCost(md().rank),
    rankReward: () => rankReward(md().rank),

    /** Aktive Missionen als Anzeige-Objekte. */
    list() {
      ensure();
      return md().active.map((m, i) => view(m, i));
    },
    doneCount() { return md().active.filter((m) => m.done).length; },

    /** Mission gegen Prismen als erfüllt markieren. */
    skip(index) {
      const m = md().active[index];
      if (!m || m.done) return false;
      if (!save.spend('prisms', skipCost(md().rank))) return false;
      complete(m, index, true);
      afterChange();
      return true;
    },

    /** Für Tests: alle Missionen neu würfeln. */
    reroll() { md().active = []; ensure(); save.persist(); bus.emit('mission:progress', { mission: null }); },
  };

  function progressOf(m) {
    const t = MISSION_BY_ID[m.tid];
    if (!t) return 0;
    if (m.done) return m.target;
    if (t.scope === 'total') return Math.max(0, t.get(stats) - (m.start || 0));
    const cur = runLive() ? t.get(stats) : 0;
    return Math.max(m.best || 0, cur);
  }

  function view(m, i) {
    const t = MISSION_BY_ID[m.tid] || MISSION_POOL[0];
    const p = Math.min(m.target, progressOf(m));
    return {
      index: i, id: m.tid, tid: m.tid, text: t.text(m.target), target: m.target, progress: Math.floor(p),
      done: !!m.done, skipped: !!m.skipped, scope: t.scope, icon: t.icon,
      scopeLabel: t.scope === 'run' ? 'In einem Lauf' : 'Insgesamt',
    };
  }

  function generate(exclude = []) {
    const m = md();
    const rank = m.rank;
    const usedGroups = new Set();
    const usedIds = new Set(exclude);
    for (const a of m.active) { const t = MISSION_BY_ID[a.tid]; if (t) { usedGroups.add(t.group); usedIds.add(t.id); } }
    const eligible = MISSION_POOL.filter((t) => (t.minRank || 1) <= rank && rank <= (t.maxRank || 99)
      && !usedGroups.has(t.group) && !usedIds.has(t.id));
    const pool = eligible.length ? eligible : MISSION_POOL.filter((t) => !usedGroups.has(t.group));
    const t = pool[Math.floor(Math.random() * pool.length)] || MISSION_POOL[0];
    const target = missionTarget(t, rank);
    const entry = { tid: t.id, target, done: false };
    if (t.scope === 'total') entry.start = t.get(stats);
    else entry.best = 0;
    return entry;
  }

  function ensure() {
    const m = md();
    m.active = m.active.filter((a) => a && MISSION_BY_ID[a.tid]);
    while (m.active.length < 3) m.active.push(generate());
    if (m.active.length > 3) m.active.length = 3;
  }

  function complete(m, index, skipped = false) {
    m.done = true;
    m.skipped = skipped;
    metaData(save).missionsDone += 1;
    const v = view(m, index);
    if (runLive() && api.lastRun) api.lastRun.completed.push(v);
    bus.emit('mission:complete', { mission: v, skipped });
  }

  function rankUp() {
    const m = md();
    const prev = m.rank;
    const reward = rankReward(prev);
    m.rank = Math.min(MAX_RANK, prev + 1);
    m.completed = (m.completed || 0) + 1;
    save.addPrisms(reward.prisms);
    save.addShards(reward.shards);
    const oldIds = m.active.map((a) => a.tid);
    m.active = [];
    for (let i = 0; i < 3; i++) m.active.push(generate(oldIds));
    const info = { rank: m.rank, from: prev, reward, maxed: prev >= MAX_RANK };
    save.persist();
    bus.emit('rank:up', info);
    return info;
  }

  function afterChange() {
    const m = md();
    if (m.active.length === 3 && m.active.every((a) => a.done)) {
      if (runLive()) pendingRankUp = true;
      else { pendingRankUp = false; return rankUp(); }
    }
    save.persist();
    return null;
  }

  function evaluate() {
    ensure();
    const m = md();
    let changed = false;
    m.active.forEach((a, i) => {
      if (a.done) return;
      const p = progressOf(a);
      if (p >= a.target) { complete(a, i); changed = true; }
      else {
        const shown = Math.floor(p);
        if (shown !== lastShown[i]) { lastShown[i] = shown; bus.emit('mission:progress', { mission: view(a, i) }); }
      }
    });
    if (changed) afterChange();
  }

  let hudTick = 0;
  bus.on('run:start', () => {
    ensure();
    pendingRankUp = false;
    lastShown = [0, 0, 0];
    api.lastRun = { before: api.list(), completed: [], rankUp: null, missions: null };
    evaluate();
  });
  bus.on('stat', () => evaluate());
  bus.on('hud', () => { if (++hudTick % 6 === 0) evaluate(); });
  bus.on('run:end', () => {
    finalEval = true;
    try { evaluate(); } finally { finalEval = false; }
    // Lauf-Bestwerte festschreiben
    for (const a of md().active) {
      const t = MISSION_BY_ID[a.tid];
      if (t && t.scope === 'run' && !a.done && stats.run) a.best = Math.max(a.best || 0, Math.floor(t.get(stats)));
    }
    if (!api.lastRun) api.lastRun = { before: [], completed: [], rankUp: null, missions: null };
    api.lastRun.missions = api.list();
    if (pendingRankUp || md().active.every((a) => a.done)) {
      pendingRankUp = false;
      api.lastRun.rankUp = rankUp();
    }
    save.persist();
  });
  bus.on('save:changed', (p) => { if (p && p.key === '*') { api.lastRun = null; ensure(); save.persist(); } });

  ensure();
  return api;
}
