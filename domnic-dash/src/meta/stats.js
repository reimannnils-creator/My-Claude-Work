// Lauf- und Lebenszeit-Zähler für Missionen/Erfolge (UI-eigene Daten in save.data.meta).
// GAMEPLAY schreibt save.data.stats/highScore/bestDistance/Splitter selbst – hier wird NICHTS
// davon verändert. Die eigenen Zähler (meta.life) dienen nur Missionen, Erfolgen und als
// Fallback für die Statistik-Anzeige (Anzeige = Maximum aus beiden Quellen).
import { metaData } from './util.js';

// stat-Typ (Bus) -> Lebenszeit-Schlüssel
export const STAT_TO_LIFE = {
  jump: 'jumps', shrink: 'shrinks', lane: 'lanes', shard: 'shards', prism: 'prisms', enemy: 'enemies',
  homingChain: 'homing', trick: 'tricks', dash: 'dashes', powerup: 'powerups', bossDefeat: 'bosses',
  distance: 'distance', nearMiss: 'nearMisses', hit: 'hits', revive: 'revives', loop: 'loops',
  spring: 'springs', speedpad: 'speedpads',
};

function newRun(p = {}) {
  return {
    active: true, skin: p.skin || null, boosts: p.boosts || {},
    jump: 0, shrink: 0, lane: 0, shard: 0, prism: 0, enemy: 0, homingChain: 0, trick: 0, dash: 0,
    powerup: 0, bossDefeat: 0, nearMiss: 0, hit: 0, revive: 0, loop: 0, spring: 0, speedpad: 0,
    distance: 0, statDistance: 0, score: 0, maxChain: 0, maxCombo: 0, maxHeld: 0,
    pu: {}, zones: ['sunreef'], firstHitAt: null, firstShardAt: null, firstJumpAt: null,
    lastLaneAt: 0, sameLaneBest: 0, startedAt: Date.now(), end: null,
  };
}

export function createStats({ bus, save }) {
  const stats = {
    run: null,        // aktueller (oder letzter) Lauf
    get life() { return metaData(save).life; },
    get best() { return metaData(save).best; },

    /** Abgeleitete Laufwerte (Distanz-basierte Bedingungen). */
    runValue(key) {
      const r = stats.run;
      if (!r) return 0;
      switch (key) {
        case 'noHitDist': return r.firstHitAt ?? r.distance;
        case 'noShardDist': return r.firstShardAt ?? r.distance;
        case 'noJumpDist': return r.firstJumpAt ?? r.distance;
        case 'sameLane': return Math.max(r.sameLaneBest, r.distance - r.lastLaneAt);
        default: return r[key] || 0;
      }
    },

    /** Statistik zur Anzeige: Maximum aus GAMEPLAY-Statistik und eigenen Zählern. */
    display() {
      const s = save.data.stats || {};
      const life = stats.life;
      const best = stats.best;
      const pick = (k) => Math.max(+s[k] || 0, +life[k] || 0);
      return {
        runs: pick('runs'), distance: pick('distance'), shards: pick('shards'), prisms: pick('prisms'),
        enemies: pick('enemies'), jumps: pick('jumps'), shrinks: pick('shrinks'), tricks: pick('tricks'),
        dashes: pick('dashes'), bosses: pick('bosses'), powerups: pick('powerups'), revives: pick('revives'),
        homing: pick('homing'), loops: pick('loops'), playTime: pick('playTime'),
        nearMisses: pick('nearMisses'), springs: pick('springs'), speedpads: pick('speedpads'), lanes: pick('lanes'),
        highScore: Math.max(+save.data.highScore || 0, +best.score || 0),
        bestDistance: Math.max(+save.data.bestDistance || 0, +best.distance || 0),
        bestChain: +best.chain || 0, bestCombo: +best.combo || 0, bestRunShards: +best.runShards || 0,
        scoreTotal: +life.scoreTotal || 0,
        zonesSeen: metaData(save).zonesSeen.length,
      };
    },
  };

  const addLife = (k, n) => { const life = stats.life; life[k] = (+life[k] || 0) + n; };

  bus.on('run:start', (p = {}) => {
    stats.run = newRun(p);
    const m = metaData(save);
    const b = p.boosts || {};
    for (const k of ['headStart', 'shield', 'scoreBoost']) if (b[k]) m.boostsUsed[k] = (m.boostsUsed[k] || 0) + 1;
  });

  bus.on('stat', (p) => {
    if (!p || !p.type) return;
    if (!stats.run || !stats.run.active) stats.run = newRun();
    const r = stats.run;
    const n = Number.isFinite(p.n) ? p.n : 1;
    const t = p.type;
    switch (t) {
      case 'distance':
        r.statDistance += n;
        if (r.statDistance > r.distance) r.distance = r.statDistance;
        break;
      case 'homingChain':
        r.homingChain += n;
        r.maxChain = Math.max(r.maxChain, +p.value || 1);
        break;
      case 'powerup':
        r.powerup += n;
        if (p.value) r.pu[p.value] = (r.pu[p.value] || 0) + n;
        break;
      case 'zone': {
        const id = p.value;
        if (id && !r.zones.includes(id)) r.zones.push(id);
        const m = metaData(save);
        if (id && !m.zonesSeen.includes(id)) m.zonesSeen.push(id);
        break;
      }
      case 'shard':
        if (r.firstShardAt === null) r.firstShardAt = r.distance;
        r.shard += n; break;
      case 'hit':
        if (r.firstHitAt === null) r.firstHitAt = r.distance;
        r.hit += n; break;
      case 'jump':
        if (r.firstJumpAt === null) r.firstJumpAt = r.distance;
        r.jump += n; break;
      case 'lane':
        r.sameLaneBest = Math.max(r.sameLaneBest, r.distance - r.lastLaneAt);
        r.lastLaneAt = r.distance;
        r.lane += n; break;
      default:
        if (t in r && typeof r[t] === 'number') r[t] += n;
    }
    const lk = STAT_TO_LIFE[t];
    if (lk) addLife(lk, n);
  });

  bus.on('hud', (p) => {
    const r = stats.run;
    if (!r || !r.active || !p) return;
    if (p.distance > r.distance) r.distance = p.distance;
    if (p.score > r.score) r.score = p.score;
    if (p.combo > r.maxCombo) r.maxCombo = p.combo;
    if (p.shards > r.maxHeld) r.maxHeld = p.shards;
  });

  bus.on('run:end', (p = {}) => {
    if (!stats.run) stats.run = newRun();
    const r = stats.run;
    // Endwerte übernehmen (falls einzelne stat-Events fehlen)
    const reconcile = (runKey, lifeKey, val) => {
      val = +val || 0;
      if (val > r[runKey]) { addLife(lifeKey, val - r[runKey]); r[runKey] = val; }
    };
    if (+p.distance > r.distance) r.distance = +p.distance;
    reconcile('statDistance', 'distance', p.distance);
    reconcile('shard', 'shards', p.shards);
    reconcile('enemy', 'enemies', p.enemies);
    reconcile('trick', 'tricks', p.tricks);
    reconcile('bossDefeat', 'bosses', p.bosses);
    reconcile('prism', 'prisms', p.prisms);
    r.score = Math.max(r.score, +p.score || 0);
    r.maxCombo = Math.max(r.maxCombo, +p.maxCombo || 0);
    r.active = false;
    r.end = p;
    addLife('runs', 1);
    addLife('playTime', Math.max(0, +p.duration || 0));
    addLife('scoreTotal', r.score);
    const best = stats.best;
    best.score = Math.max(+best.score || 0, r.score);
    best.distance = Math.max(+best.distance || 0, r.distance);
    best.chain = Math.max(+best.chain || 0, r.maxChain);
    best.combo = Math.max(+best.combo || 0, r.maxCombo);
    best.runShards = Math.max(+best.runShards || 0, r.shard);
    best.runEnemies = Math.max(+best.runEnemies || 0, r.enemy);
    best.runTricks = Math.max(+best.runTricks || 0, r.trick);
    best.noHit = Math.max(+best.noHit || 0, stats.runValue('noHitDist'));
    best.runPrisms = Math.max(+best.runPrisms || 0, r.prism);
    save.persist();
  });

  return stats;
}
