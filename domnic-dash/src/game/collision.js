// Hitboxen & Kontakt-Klassifikation (reine Funktionen, auch in Node testbar).
// Koordinaten: x (seitlich), y (Höhe), s (Streckenposition). Hitboxen sind achsenparallele Boxen
// mit Halbbreite hx, Höhe y0..y1 (absolut) und halber Tiefe hd (entlang s).
import { HEIGHTS, TRACK_HALF_WIDTH } from '../core/config.js';
import { TUNE } from './tuning.js';

const PU = { cat: 'pu' };
export const KINDS = {
  shard: { cat: 'shard', float: 1 },
  prism: { cat: 'prism', float: 1 },
  pu_magnet: PU, pu_shield: PU, pu_multiplier: PU, pu_dash: PU, pu_megashard: PU,
  obstacle_low: { cat: 'hazard', solid: 1, hx: 1.0, y0: 0, y1: HEIGHTS.lowBarrier, hd: 0.35, zoned: 1 },
  obstacle_arch: { cat: 'hazard', solid: 1, overhead: 1, tall: 1, hx: 1.1, y0: HEIGHTS.highBarBottom, y1: HEIGHTS.highBarTop, hd: 0.3, zoned: 1 },
  obstacle_wall: { cat: 'hazard', solid: 1, tall: 1, hx: 1.1, y0: 0, y1: HEIGHTS.wall, hd: 2, zoned: 1 },
  obstacle_spikes: { cat: 'hazard', solid: 1, hx: 1.0, y0: 0, y1: HEIGHTS.spikes, hd: 0.55, zoned: 1 },
  obstacle_mover: { cat: 'hazard', solid: 1, tall: 1, hx: 1.0, y0: 0, y1: 2.2, hd: 0.5, zoned: 1 },
  bot_crawler: { cat: 'bot', attack: 1, ground: 1, hx: 0.7, y0: 0, y1: 0.9, hd: 0.55, cy: 0.45, zoned: 1 },
  bot_flyer: { cat: 'bot', attack: 1, float: 1, hx: 0.7, y0: HEIGHTS.flyer - 0.55, y1: HEIGHTS.flyer + 0.55, hd: 0.55, cy: HEIGHTS.flyer, zoned: 1 },
  bot_spiked: { cat: 'bot', attack: 0, ground: 1, hx: 0.68, y0: 0, y1: 1.3, hd: 0.6, cy: 0.65, zoned: 1 },
  bot_roller: { cat: 'bot', attack: 1, ground: 1, hx: 0.6, y0: 0, y1: 1.2, hd: 0.5, cy: 0.6, zoned: 1 },
  boss_mine: { cat: 'hazard', hx: 0.5, y0: 0, y1: 1.0, hd: 0.5 },
  boss_laser: { cat: 'hazard', laser: 1, hx: TRACK_HALF_WIDTH, y0: 0, y1: 0.6, hd: 0.22 },
  speedpad: { cat: 'set', hx: 1.0, y0: 0, y1: 0.3, hd: 1.2, zoned: 1 },
  spring: { cat: 'set', hx: 0.9, y0: 0, y1: 0.7, hd: 0.9, zoned: 1 },
  ramp: { cat: 'set', hx: 1.1, y0: 0, y1: 1.6, hd: 3, zoned: 1 },
  loop: { cat: 'set', hx: TRACK_HALF_WIDTH, y0: 0, y1: 12, hd: 0.5 },
  homing_reticle: { cat: 'fx', float: 1 },
  boss_vektor: { cat: 'fx', float: 1 },
};
export const LASER_Y = { low: [0, 0.6], high: [HEIGHTS.highBarBottom, 1.35] };

export const C_NONE = 0, C_HIT = 1, C_STOMP = 2, C_ROLL = 3, C_BOUNCE = 4;

/** Kugel (bx,by,bs, Radius r) gegen Box von e (e.x, e.s, e.hx, e.hd, e.y0, e.y1). */
export function sphereBox(bx, by, bs, r, e) {
  let dx = Math.abs(bx - e.x) - e.hx; if (dx < 0) dx = 0;
  let ds = Math.abs(bs - e.s) - e.hd; if (ds < 0) ds = 0;
  const dy = by < e.y0 ? e.y0 - by : (by > e.y1 ? by - e.y1 : 0);
  return dx * dx + dy * dy + ds * ds < r * r;
}

/**
 * Kontakt-Art zwischen Kugel p (Zustand aus player.js, Streckenposition bs) und Gefahr/Bot e.
 * prevX/prevS = Kugel im vorigen Teilschritt (für "seitlich" = Abprallen statt Treffer).
 */
export function contact(e, p, bs, prevX, prevS) {
  const r = p.r * TUNE.forgive;
  if (!sphereBox(p.x, p.y, bs, r, e)) return C_NONE;
  const info = e.info;
  if (e.cat === 'bot' && info.attack) {
    if (p.air && p.y > e.cy + 0.15) return C_STOMP;
    if (info.ground && !p.air && p.shrinkT > 0) return C_ROLL;
  }
  if (info.solid || e.cat === 'bot') {
    const ps = e.ps ?? e.s, px = e.px ?? e.x;
    const sWas = Math.abs(prevS - ps) < e.hd + r * 0.5;
    let xWas = Math.abs(prevX - px) - e.hx; xWas = xWas < r * 0.7;
    if (sWas && !xWas) return C_BOUNCE;
  }
  return C_HIT;
}

/** Liegt ein Überkopf-Hindernis (Torbogen) über der Kugel? (verhindert Aufpoppen) */
export function overheadAt(list, n, x, s, lookAhead) {
  for (let i = 0; i < n; i++) {
    const e = list[i];
    if (!e.alive || !e.info.overhead && !(e.info.laser && e.y0 > 0.5)) continue;
    if (Math.abs(x - e.x) > e.hx + 0.3) continue;
    if (e.s + e.hd + 0.4 < s || e.s - e.hd - lookAhead > s) continue;
    return true;
  }
  return false;
}
