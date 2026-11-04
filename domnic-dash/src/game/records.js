// Entity-Datensätze (reine Daten, ohne three.js). Die Optik (View) hängt der Entity-Manager an.
import { laneX } from '../core/config.js';
import { KINDS, LASER_Y } from './collision.js';

export const SHARD_Y = 0.75;

export function makeRec(kind, lane, s, o, rec = {}) {
  const info = KINDS[kind] || KINDS.shard;
  rec.kind = kind; rec.info = info; rec.cat = info.cat;
  rec.lane = lane;
  rec.x = o && o.x != null ? o.x : laneX(lane);
  rec.s = s;
  rec.y = o && o.y != null ? o.y : (info.float ? (info.cy ?? SHARD_Y) : 0);
  rec.hx = info.hx ?? 0.5; rec.hd = info.hd ?? 0.5;
  rec.y0 = info.y0 ?? 0; rec.y1 = info.y1 ?? 1; rec.cy = info.cy ?? rec.y;
  rec.len = 0; rec.height = null;
  if (kind === 'obstacle_wall') { rec.len = (o && o.len) || 8; rec.hd = rec.len / 2; }
  if (kind === 'boss_laser') {
    rec.height = (o && o.height) || 'low';
    const yy = LASER_Y[rec.height] || LASER_Y.low; rec.y0 = yy[0]; rec.y1 = yy[1];
  }
  // Bewegung: 1 = Pendel zwischen zwei Spuren (abhängig von der Distanz zum Spieler), 2 = Roller kommt entgegen
  rec.move = 0; rec.sMeet = s; rec.xa = rec.x; rec.xb = rec.x; rec.wl = 30; rec.k = 0;
  if (o && o.swing != null && o.swing !== lane) { rec.move = 1; rec.xb = laneX(o.swing); rec.wl = o.wl || 32; }
  if (o && o.roll) { rec.move = 2; rec.k = o.roll; }
  rec.ps = rec.s; rec.px = rec.x;
  rec.alive = true; rec.passed = false; rec.attracted = false; rec.pending = false;
  rec.scatter = false; rec.life = 0; rec.vx = 0; rec.vy = 0; rec.vs = 0;
  rec.used = false; rec.air = !!(o && o.air);   // Splitter in der Luft (Feder-/Schanzenbogen)
  rec.puId = (o && o.puId) || null;
  rec.zone = (o && o.zone) || null;
  rec.view = null; rec.zOff = 0; rec.yOff = 0; rec.t = 0; rec.data = null; rec.blink = false;
  rec.uid = 0;
  return rec;
}

/** Aktualisiert die Position bewegter Objekte als Funktion der Spielerposition runS (deterministisch). */
export function updatePos(e, runS) {
  if (e.move === 1) {
    const d = e.sMeet - runS;
    const ph = 0.5 - 0.5 * Math.cos((d / e.wl) * Math.PI * 2);
    e.x = e.xa + (e.xb - e.xa) * ph;
  } else if (e.move === 2) {
    e.s = e.sMeet + e.k * (e.sMeet - runS);
  }
}
