// Erfolge ("Abzeichen"): lokal, mit Belohnung zum Abholen.
// save.data.achievements[id] = Zeitstempel der Freischaltung; abgeholt: save.data.meta.achClaimed[id]
// Event: achievement { id, name, reward }
import { SKINS } from '../data/skins.js';
import { MAX_UPGRADE } from '../data/balance.js';
import { ZONES } from '../data/zones.js';
import { metaData, fmt } from './util.js';
import { grant, toItems } from './rewards.js';

const D = (k) => (c) => c.disp[k] || 0;

export const ACHIEVEMENTS = [
  { id: 'first_run', name: 'Erster Lauf', icon: 'play', target: 1, get: D('runs'), desc: 'Beende deinen ersten Lauf.', reward: { shards: 200 } },
  { id: 'runs_25', name: 'Stammgast', icon: 'play', target: 25, get: D('runs'), desc: 'Spiele 25 Läufe.', reward: { prisms: 2 } },
  { id: 'runs_100', name: 'Dauerläufer', icon: 'play', target: 100, get: D('runs'), desc: 'Spiele 100 Läufe.', reward: { prisms: 5 } },
  { id: 'dist_1k', name: 'Sprinter', icon: 'distance', target: 1000, unit: 'm', get: D('bestDistance'), desc: 'Laufe 1.000 m in einem Lauf.', reward: { shards: 300 } },
  { id: 'dist_5k', name: 'Langstrecke', icon: 'distance', target: 5000, unit: 'm', get: D('bestDistance'), desc: 'Laufe 5.000 m in einem Lauf.', reward: { prisms: 3 } },
  { id: 'dist_10k', name: 'Unaufhaltsam', icon: 'distance', target: 10000, unit: 'm', get: D('bestDistance'), desc: 'Laufe 10.000 m in einem Lauf.', reward: { prisms: 6 } },
  { id: 'tot_50k', name: 'Marathon', icon: 'distance', target: 50000, unit: 'm', get: D('distance'), desc: 'Laufe insgesamt 50.000 m.', reward: { shards: 1500 } },
  { id: 'tot_500k', name: 'Weltumrundung', icon: 'globe', target: 500000, unit: 'm', get: D('distance'), desc: 'Laufe insgesamt 500.000 m.', reward: { prisms: 8 } },
  { id: 'shards_1k', name: 'Splitter-Sammler', icon: 'shard', target: 1000, get: D('shards'), desc: 'Sammle insgesamt 1.000 Splitter.', reward: { shards: 300 } },
  { id: 'shards_25k', name: 'Schatzhüter', icon: 'shard', target: 25000, get: D('shards'), desc: 'Sammle insgesamt 25.000 Splitter.', reward: { prisms: 3 } },
  { id: 'shards_250k', name: 'Splitter-Magnat', icon: 'crown', target: 250000, get: D('shards'), desc: 'Sammle insgesamt 250.000 Splitter.', reward: { prisms: 10 } },
  { id: 'run_shards', name: 'Volle Taschen', icon: 'shard', target: 500, get: D('bestRunShards'), desc: 'Sammle 500 Splitter in einem Lauf.', reward: { prisms: 1 } },
  { id: 'enemies_100', name: 'Bot-Brecher', icon: 'bot', target: 100, get: D('enemies'), desc: 'Zerstöre 100 Bots.', reward: { shards: 500 } },
  { id: 'enemies_1k', name: 'Schrottplatz', icon: 'bot', target: 1000, get: D('enemies'), desc: 'Zerstöre 1.000 Bots.', reward: { prisms: 4 } },
  { id: 'chain_5', name: 'Kettenreaktion', icon: 'homing', target: 5, get: D('bestChain'), desc: 'Schaffe eine Homing-Kette ×5.', reward: { prisms: 2 } },
  { id: 'tricks_50', name: 'Akrobat', icon: 'trick', target: 50, get: D('tricks'), desc: 'Lande 50 Tricks.', reward: { shards: 600 } },
  { id: 'tricks_500', name: 'Luftkünstler', icon: 'trick', target: 500, get: D('tricks'), desc: 'Lande 500 Tricks.', reward: { prisms: 4 } },
  { id: 'boss_1', name: 'VEKTOR-Bezwinger', icon: 'boss', target: 1, get: D('bosses'), desc: 'Besiege den Boss VEKTOR.', reward: { prisms: 3 } },
  { id: 'boss_10', name: 'Boss-Jäger', icon: 'boss', target: 10, get: D('bosses'), desc: 'Besiege VEKTOR 10-mal.', reward: { prisms: 8 } },
  { id: 'zones_all', name: 'Weltenbummler', icon: 'zone', target: ZONES.length, get: D('zonesSeen'), desc: `Erreiche alle ${ZONES.length} Zonen.`, reward: { prisms: 5 } },
  { id: 'score_100k', name: 'Punktejäger', icon: 'star', target: 100000, get: D('highScore'), desc: 'Erziele 100.000 Punkte in einem Lauf.', reward: { prisms: 2 } },
  { id: 'score_1m', name: 'Millionär', icon: 'crown', target: 1000000, get: D('highScore'), desc: 'Erziele 1.000.000 Punkte in einem Lauf.', reward: { prisms: 10 } },
  { id: 'rank_10', name: 'Aufsteiger', icon: 'rank', target: 10, get: (c) => c.rank, desc: 'Erreiche Missionsrang 10.', reward: { prisms: 3 } },
  { id: 'rank_25', name: 'Profi', icon: 'rank', target: 25, get: (c) => c.rank, desc: 'Erreiche Missionsrang 25.', reward: { prisms: 6 } },
  { id: 'rank_50', name: 'Legende', icon: 'crown', target: 50, get: (c) => c.rank, desc: 'Erreiche den Höchstrang 50.', reward: { prisms: 15 } },
  { id: 'missions_30', name: 'Auftragsprofi', icon: 'target', target: 30, get: (c) => c.meta.missionsDone, desc: 'Erfülle 30 Missionen.', reward: { prisms: 3 } },
  { id: 'skins_5', name: 'Kugel-Sammler', icon: 'ball', target: 5, get: (c) => c.skins, desc: 'Besitze 5 Kugeln.', reward: { prisms: 3 } },
  { id: 'skins_all', name: 'Komplettist', icon: 'ball', target: SKINS.length, get: (c) => c.skins, desc: `Besitze alle ${SKINS.length} Kugeln.`, reward: { prisms: 20 } },
  { id: 'upgrade_max', name: 'Ausgereizt', icon: 'up', target: 1, get: (c) => c.maxedUpgrades, desc: 'Bringe ein Upgrade auf Stufe 5.', reward: { prisms: 2 } },
  { id: 'upgrade_all', name: 'Vollausbau', icon: 'up', target: 5, get: (c) => c.maxedUpgrades, desc: 'Bringe alle 5 Upgrades auf Stufe 5.', reward: { prisms: 10 } },
  { id: 'streak_7', name: 'Treuer Roller', icon: 'calendar', target: 7, get: (c) => c.meta.bestStreak, desc: 'Hole 7 Tage in Folge den Tagesbonus.', reward: { prisms: 5 } },
  { id: 'spins_10', name: 'Glückspilz', icon: 'wheel', target: 10, get: (c) => c.meta.spins, desc: 'Drehe 10-mal das Glücksrad.', reward: { prisms: 2, spins: 1 } },
  { id: 'dash_50', name: 'Blitzstart', icon: 'dash', target: 50, get: D('dashes'), desc: 'Zünde 50-mal den Dash.', reward: { shards: 800 } },
  { id: 'loops_25', name: 'Loopingkönig', icon: 'loop', target: 25, get: D('loops'), desc: 'Durchfahre 25 Loopings.', reward: { shards: 1000 } },
  { id: 'nearmiss_100', name: 'Haarscharf', icon: 'bolt', target: 100, get: D('nearMisses'), desc: 'Weiche 100-mal haarscharf aus.', reward: { shards: 1000 } },
  { id: 'nohit_2k', name: 'Unberührbar', icon: 'shield', target: 2000, unit: 'm', get: (c) => c.best.noHit || 0, desc: 'Laufe 2.000 m ohne Treffer.', reward: { prisms: 3 } },
  { id: 'combo_25', name: 'Kombo-Meister', icon: 'combo', target: 25, get: D('bestCombo'), desc: 'Erreiche eine Kombo von ×25.', reward: { prisms: 2 } },
  { id: 'powerups_100', name: 'Kapsel-Jäger', icon: 'capsule', target: 100, get: D('powerups'), desc: 'Sammle 100 Power-ups.', reward: { shards: 800 } },
];

export function createAchievements({ bus, save, stats, missions }) {
  const unlockedMap = () => {
    if (!save.data.achievements || typeof save.data.achievements !== 'object') save.data.achievements = {};
    return save.data.achievements;
  };
  const context = () => {
    const ups = save.data.upgrades || {};
    return {
      disp: stats.display(), best: stats.best, meta: metaData(save), rank: missions.rank,
      skins: (save.data.ownedSkins || []).length,
      maxedUpgrades: Object.values(ups).filter((l) => l >= MAX_UPGRADE).length,
    };
  };

  const api = {
    list() {
      const c = context();
      const un = unlockedMap();
      const claimed = metaData(save).achClaimed;
      return ACHIEVEMENTS.map((a) => {
        const v = Math.max(0, a.get(c) || 0);
        const unlocked = !!un[a.id];
        return {
          id: a.id, name: a.name, desc: a.desc, icon: a.icon, target: a.target, unit: a.unit || '',
          progress: unlocked ? a.target : Math.min(a.target, v), unlocked, claimed: unlocked && !!claimed[a.id],
          reward: a.reward, rewardItems: toItems(a.reward), date: un[a.id] || null,
        };
      });
    },
    unlockedCount() { const un = unlockedMap(); return ACHIEVEMENTS.filter((a) => un[a.id]).length; },
    unclaimedCount() {
      const un = unlockedMap(); const cl = metaData(save).achClaimed;
      return ACHIEVEMENTS.filter((a) => un[a.id] && !cl[a.id]).length;
    },
    total: ACHIEVEMENTS.length,
    claim(id) {
      const a = ACHIEVEMENTS.find((x) => x.id === id);
      const cl = metaData(save).achClaimed;
      if (!a || !unlockedMap()[id] || cl[id]) return null;
      cl[id] = Date.now();
      const items = toItems(a.reward);
      grant(save, items, bus);
      save.persist();
      bus.emit('save:changed', { key: 'achievements' });
      return items;
    },
    /** Prüft alle Erfolge; gibt neu freigeschaltete zurück. */
    check() {
      const c = context();
      const un = unlockedMap();
      const fresh = [];
      for (const a of ACHIEVEMENTS) {
        if (un[a.id]) continue;
        if ((a.get(c) || 0) >= a.target) { un[a.id] = Date.now(); fresh.push(a); }
      }
      if (fresh.length) {
        save.persist();
        for (const a of fresh) bus.emit('achievement', { id: a.id, name: a.name, desc: a.desc, reward: a.reward });
      }
      return fresh;
    },
    describeReward(r) {
      const parts = [];
      if (r.shards) parts.push(`${fmt(r.shards)} Splitter`);
      if (r.prisms) parts.push(`${r.prisms} ${r.prisms === 1 ? 'Prisma' : 'Prismen'}`);
      if (r.spins) parts.push(`${r.spins}× Bonus-Dreh`);
      return parts.join(' + ');
    },
  };

  // Prüfen: am Laufende (verzögert, damit GAMEPLAY seine Statistik zuerst schreibt) und nach Menü-Aktionen.
  let timer = null;
  const schedule = (ms = 60) => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!(stats.run && stats.run.active)) api.check(); }, ms);
  };
  bus.on('run:end', () => schedule(30));
  bus.on('rank:up', () => schedule());
  bus.on('save:changed', (p) => { if (!p || p.key !== 'achievements') schedule(120); });
  setTimeout(() => api.check(), 0);
  return api;
}
