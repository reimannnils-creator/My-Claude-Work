// Zentrale Konstanten. 1 Einheit = 1 Meter. Spieler rollt in Richtung -Z.
// Der Spieler bleibt bei z = 0; die Welt wird relativ zur Laufdistanz s positioniert:
//   mesh.position.z = -(entity.s - run.s)
export const LANES = 3;
export const LANE_WIDTH = 2.4;
export const laneX = (lane) => (lane - 1) * LANE_WIDTH; // lane 0 = links, 1 = Mitte, 2 = rechts
export const TRACK_HALF_WIDTH = LANE_WIDTH * 1.5 + 0.6; // Fahrbahn inkl. Rand

export const BALL_RADIUS = 0.55;        // normale Kugel
export const BALL_RADIUS_SHRUNK = 0.3;  // "Schrumpf-Roll" (Taste runter)

export const SPEED = {
  start: 24,          // m/s zu Beginn
  max: 54,            // Höchsttempo
  accel: 0.11,        // m/s pro Sekunde Laufzeit
  dashMult: 1.7,      // Multiplikator während Dash
};
export const JUMP = { velocity: 13.5, gravity: 40, fastFall: 130 };
export const SHRINK_DURATION = 0.8;   // Sekunden
export const LANE_SWITCH_TIME = 0.14; // Sekunden für Spurwechsel
export const INVULN_AFTER_HIT = 2.0;

export const SPAWN_AHEAD = 260;     // so weit voraus wird gespawnt (m)
export const DESPAWN_BEHIND = 25;   // so weit hinter dem Spieler wird entfernt (m)
export const SEGMENT_LENGTH = 20;   // Länge eines Fahrbahn-Segments
export const ZONE_LENGTH = 1500;    // m pro Zone
export const FIRST_BOSS_AT = 2200;  // m
export const BOSS_EVERY = 3000;     // m danach

// Kamera (Standard im Lauf)
export const CAMERA = { height: 3.4, distance: 7.2, lookAhead: 12, fov: 62, dashFov: 78 };

// Gemeinsame Höhen-Konventionen für Hindernisse (y in Metern, Boden = 0)
export const HEIGHTS = {
  lowBarrier: 0.95,   // muss übersprungen werden
  highBarBottom: 0.75,// Unterkante "Torbogen": nur mit Schrumpf-Roll passierbar
  highBarTop: 3.6,    // nicht überspringbar
  wall: 4.2,          // Spur blockiert
  spikes: 0.45,       // flach, springen
  flyer: 1.5,         // Schwebe-Bot Mittelhöhe
};

export const QUALITY_LEVELS = ['low', 'medium', 'high', 'ultra'];
