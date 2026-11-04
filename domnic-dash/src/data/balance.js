// Balancing-Formeln, die Gameplay UND Shop/UI gemeinsam nutzen.
export const MAX_UPGRADE = 5;

// Power-up-Dauer in Sekunden je Upgrade-Stufe (0..5)
export const powerupDuration = {
  magnet: (lvl) => 8 + lvl * 2.4,       // 8 .. 20 s
  shield: (lvl) => 12 + lvl * 3,        // 12 .. 27 s (oder bis Treffer)
  multiplier: (lvl) => 10 + lvl * 2.4,  // x2 Punkte: 10 .. 22 s
  dash: (lvl) => 4 + lvl * 0.7,         // Dash: 4 .. 7.5 s
  headStart: (lvl) => 500 + lvl * 200,  // Turbostart-Distanz in m: 500 .. 1500
};

// Upgrade-Kosten (Splitter) für Stufe lvl -> lvl+1
export const upgradeCost = (lvl) => [1000, 2500, 6000, 12000, 25000][lvl] ?? Infinity;

// Wiederbelebung: Kosten in Prismen, steigend pro Wiederbelebung im selben Lauf
export const reviveCost = (n) => [1, 2, 4, 8, 16][n] ?? 32;

// Dash-Leiste: Anteil pro Splitter / pro Bot
export const DASH_PER_SHARD = 1 / 140;
export const DASH_PER_ENEMY = 1 / 20;

// Punkte
export const SCORE = {
  perMeter: 1,
  shard: 10,
  prism: 250,
  enemy: 100,
  homingChainBonus: 50, // pro Kettenglied zusätzlich
  trick: 150,
  perfectTrickLanding: 250,
  bossHit: 1000,
  bossDefeat: 5000,
  nearMiss: 25,
  loop: 300,
};
