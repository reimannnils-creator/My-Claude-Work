// Spieler-Physik als reine Funktionen auf einem flachen Zustandsobjekt.
// Wird vom Spiel, vom Fairness-Prüfer (Node) und vom Autopiloten (Vorausberechnung) gemeinsam genutzt.
import { laneX, LANE_WIDTH, LANE_SWITCH_TIME, JUMP, SHRINK_DURATION, BALL_RADIUS, BALL_RADIUS_SHRUNK } from '../core/config.js';
import { SHRINK_MAX } from './tuning.js';

export const BUFFER_TIME = 0.15;
export const EV_LAND = 1, EV_JUMP = 2, EV_SHRINK = 4, EV_UNSHRINK = 8, EV_FALL = 16;

export function createPlayer(lane = 1) { const p = {}; resetPlayer(p, lane); return p; }

export function resetPlayer(p, lane = 1) {
  p.lane = lane; p.prevLane = lane;
  p.x = laneX(lane); p.xFrom = p.x; p.xTo = p.x; p.laneT = 1; p.laneDur = LANE_SWITCH_TIME; p.laneVel = 0; p.lean = 0;
  p.y = BALL_RADIUS; p.vy = 0; p.air = false; p.g = JUMP.gravity; p.launch = 0; p.fastFall = false; p.airTime = 0;
  p.shrinkT = 0; p.shrinkAmt = 0; p.r = BALL_RADIUS; p.shrinkOnLand = false;
  p.jumpBuf = 0;
  p.time = 0; p.lastJumpT = -9; p.lastShrinkT = -9; p.lastLaneT = -9; p.landT = -9;
  return p;
}

/** Flache Kopie (für Vorausberechnungen ohne Allokation). */
export function copyPlayer(dst, src) { for (const k in src) dst[k] = src[k]; return dst; }

/** Spurwechsel um dir (-1/+1). Gibt false zurück, wenn am Rand. */
export function moveLane(p, dir) {
  const nl = p.lane + dir;
  if (nl < 0 || nl > 2) return false;
  p.prevLane = p.lane; p.lane = nl;
  p.xFrom = p.x; p.xTo = laneX(nl); p.laneT = 0;
  p.laneDur = LANE_SWITCH_TIME * Math.min(1.5, Math.max(0.55, Math.abs(p.xTo - p.xFrom) / LANE_WIDTH));
  p.lastLaneT = p.time;
  return true;
}

/** Zurückprallen in die vorige Spur (seitlicher Wandkontakt). */
export function bounceBack(p, awayFromX = null) {
  let back = p.prevLane;
  if (awayFromX !== null) back = Math.max(0, Math.min(2, p.lane + (p.x < awayFromX ? -1 : 1)));
  if (back === p.lane) back = Math.max(0, Math.min(2, p.lane + (p.x < laneX(p.lane) ? -1 : 1)));
  p.prevLane = p.lane; p.lane = back;
  p.xFrom = p.x; p.xTo = laneX(back); p.laneT = 0; p.laneDur = LANE_SWITCH_TIME * 1.1;
}

export function jump(p, v = JUMP.velocity) {
  if (p.air) { p.jumpBuf = BUFFER_TIME; return false; }
  p.air = true; p.vy = v; p.g = JUMP.gravity; p.fastFall = false; p.launch = 0; p.airTime = 0;
  p.shrinkT = 0; p.shrinkOnLand = false; p.lastJumpT = p.time;
  return true;
}

/** Abheben mit eigener Schwerkraft (Feder, Schanze, Rückstoß). */
export function launch(p, vy, g, kind = 0) {
  p.air = true; p.vy = vy; p.g = g; p.fastFall = false; p.launch = kind; p.airTime = 0;
  p.shrinkT = 0; p.shrinkOnLand = false; p.jumpBuf = 0;
}

/** Runter: Schrumpf-Roll / verlängern / Schnellfall. */
export function down(p) {
  if (p.air) {
    p.fastFall = true; p.vy = Math.min(p.vy, -6); p.shrinkOnLand = true; p.jumpBuf = 0;
    return 'fastfall';
  }
  if (p.shrinkT > 0) { p.shrinkT = Math.min(p.shrinkT + SHRINK_DURATION, SHRINK_MAX); p.lastShrinkT = p.time; return 'extend'; }
  p.shrinkT = SHRINK_DURATION; p.lastShrinkT = p.time;
  return 'shrink';
}

/**
 * Ein Physik-Schritt. groundH = Bodenhöhe unter der Kugel (Schanze), overhead = Hindernis über der Kugel
 * (verhindert Aufpoppen unter einem Torbogen – fair).
 */
export function stepPlayer(p, dt, groundH = 0, overhead = false) {
  let ev = 0;
  p.time += dt;
  // seitlich (easeOutCubic → knackig)
  if (p.laneT < 1) {
    p.laneT = Math.min(1, p.laneT + dt / p.laneDur);
    const k = 1 - p.laneT;
    const e = 1 - k * k * k;
    const nx = p.xFrom + (p.xTo - p.xFrom) * e;
    p.laneVel = (nx - p.x) / dt; p.x = nx;
  } else { p.x = p.xTo; p.laneVel = 0; }
  const leanT = Math.max(-1, Math.min(1, p.laneVel / (LANE_WIDTH / LANE_SWITCH_TIME) * 1.3));
  p.lean += (leanT - p.lean) * Math.min(1, dt * 14);

  // Schrumpfen
  if (p.shrinkT > 0) {
    p.shrinkT -= dt;
    if (p.shrinkT <= 0) {
      if (overhead) p.shrinkT = 0.06;
      else { p.shrinkT = 0; ev |= EV_UNSHRINK; }
    }
  }
  const tgt = p.shrinkT > 0 ? 1 : 0;
  if (p.shrinkAmt < tgt) p.shrinkAmt = Math.min(tgt, p.shrinkAmt + dt / 0.05);
  else if (p.shrinkAmt > tgt) p.shrinkAmt = Math.max(tgt, p.shrinkAmt - dt / 0.1);
  p.r = BALL_RADIUS + (BALL_RADIUS_SHRUNK - BALL_RADIUS) * p.shrinkAmt;

  // vertikal
  const floor = groundH + p.r;
  if (p.air) {
    p.airTime += dt;
    const g = p.fastFall ? JUMP.fastFall : p.g;
    p.vy -= g * dt; p.y += p.vy * dt;
    if (p.y <= floor && p.vy <= 0) {
      p.y = floor; p.vy = 0; p.air = false; p.fastFall = false; p.launch = 0; p.g = JUMP.gravity; p.landT = p.time;
      ev |= EV_LAND;
      if (p.shrinkOnLand) { p.shrinkOnLand = false; p.shrinkT = SHRINK_DURATION; p.lastShrinkT = p.time; ev |= EV_SHRINK; }
      if (p.jumpBuf > 0) { p.jumpBuf = 0; jump(p); ev |= EV_JUMP; }
    }
  } else if (p.y > floor + 0.05) {
    // Boden fällt weg (z. B. Schanzenende ohne Abwurf) → fallen
    p.air = true; p.vy = 0; p.g = JUMP.gravity; p.airTime = 0; ev |= EV_FALL;
  } else {
    p.y = floor;
  }
  if (p.jumpBuf > 0) p.jumpBuf -= dt;
  return ev;
}
