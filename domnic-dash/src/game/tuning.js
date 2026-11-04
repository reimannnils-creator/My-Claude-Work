// Spielgefühl-Feintuning (nur GAMEPLAY). Basiswerte kommen aus src/core/config.js.
import { SPEED, JUMP, BALL_RADIUS, SHRINK_DURATION } from '../core/config.js';

export const TUNE = {
  // Tempo-Kurve: v(s) = start + (max - start) * (1 - exp(-s / tau))  → anfängerfreundlich, später zäh steigend
  speedStart: 22,
  speedTau: 5200,
  tutorialSpeed: 19,
  startRamp: 0.55,          // s bis volles Tempo nach "LOS"

  substep: 1 / 120,         // fester Logik-Takt
  forgive: 0.88,            // Kollisions-Radius-Faktor (fair: Hitbox etwas kleiner als Optik)

  shardPickR: 1.15,
  puPickR: 1.45,
  magnetAhead: 15,
  magnetWidth: 6.2,
  magnetPull: 42,

  invulnHit: 2.0,
  invulnRevive: 3.0,
  invulnShield: 1.0,
  invulnDashEnd: 0.6,
  scatterMax: 10,
  scatterLife: 1.5,

  homingMin: 4,
  homingMax: 30,
  homingBounce: 11,
  stompBounce: 9.5,
  chainWindow: 2.0,

  // Set-Pieces
  springV: 12.5, springG: 10.4,   // ≈ 2.4 s Luft, ≈ 7.5 m hoch
  rampV: 10.5, rampG: 24,
  rampLen: 6, rampH: 1.6,
  speedpadMult: 1.35, speedpadTime: 1.3,
  loopR: 6,
  trickTime: 0.42,

  // Kamera-Saft
  shakeMax: 0.42,

  // Tricks
  trickNames: { flipF: 'Vorwärtssalto', flipB: 'Rückwärtssalto', spinL: 'Schraube links', spinR: 'Schraube rechts', twirl: 'Wirbel' },
};

export const JUMP_AIRTIME = (2 * JUMP.velocity) / JUMP.gravity; // ≈ 0.675 s
export const SHRINK_MAX = SHRINK_DURATION * 2;
export const R = BALL_RADIUS;

/** Basistempo abhängig von der Distanz (ohne Dash/Pads). */
export function baseSpeedAt(s) {
  const v = TUNE.speedStart + (SPEED.max - TUNE.speedStart) * (1 - Math.exp(-Math.max(0, s) / TUNE.speedTau));
  return Math.min(SPEED.max, v);
}

/** Schwierigkeits-Stufe nach Distanz (0..4). */
export function tierAt(s) {
  if (s < 350) return 0;
  if (s < 1100) return 1;
  if (s < 2400) return 2;
  if (s < 4500) return 3;
  return 4;
}

/** Abstand zwischen zwei Mustern in Sekunden (Reaktionszeit), je Stufe. */
export const PATTERN_GAP = [1.0, 0.8, 0.66, 0.56, 0.5];
