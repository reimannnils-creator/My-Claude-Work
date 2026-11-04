// Einstieg der Meta-Systeme. Reihenfolge wichtig: stats lauscht zuerst auf die Bus-Events,
// damit Missionen/Erfolge/Rangliste schon die aktualisierten Zähler sehen.
import { createStats } from './stats.js';
import { createMissions } from './missions.js';
import { createAchievements } from './achievements.js';
import { createDaily } from './daily.js';
import { createLeaderboard } from './leaderboard.js';
import { createShop } from './shop.js';
import { metaData } from './util.js';

export function createMeta({ bus, save }) {
  metaData(save);
  const stats = createStats({ bus, save });
  const missions = createMissions({ bus, save, stats });
  const leaderboard = createLeaderboard({ bus, save });
  const daily = createDaily({ bus, save });
  const shop = createShop({ bus, save });
  const achievements = createAchievements({ bus, save, stats, missions });
  bus.on('save:changed', (p) => { if (p && p.key === '*') metaData(save); });
  return { stats, missions, achievements, daily, leaderboard, shop };
}
