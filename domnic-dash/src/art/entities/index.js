// Entities – API siehe ARCHITECTURE.md
//   createEntity(kind, opts = { zone, length, height, color }) → { kind, object3d, update(dt, t, ctx), setState?(s), reset(), dispose() }
// Ursprung: Bodenmitte (y = 0), mittig in Z; schwebende Objekte (shard, prism, pu_*, bot_flyer, boss_vektor,
// homing_reticle): Ursprung = Objektmitte. Front = +Z (zum Spieler).
// Geometrien/Materialien sind pro kind+zone geteilt (Cache); dispose() entfernt nur das Objekt
// (und eigene Instanz-Materialien), geteilte Ressourcen bleiben für weitere Instanzen erhalten.
import { Group } from '../../engine/index.js';
import { makeShard, makePrism, makePowerup, PU_COLORS } from './pickups.js';
import { makeObstacle, updatePulse } from './obstacles.js';
import { makeCrawler, makeFlyer, makeSpiked, makeRoller } from './bots.js';
import { makeSpeedpad, makeSpring, makeRamp, makeLoop } from './setpieces.js';
import { makeBoss, makeMine, makeLaser, makeReticle, BOSS_STATES } from './boss.js';

export const ENTITY_KINDS = [
  'shard', 'prism', 'pu_magnet', 'pu_shield', 'pu_multiplier', 'pu_dash', 'pu_megashard',
  'obstacle_low', 'obstacle_arch', 'obstacle_wall', 'obstacle_spikes', 'obstacle_mover',
  'bot_crawler', 'bot_flyer', 'bot_spiked', 'bot_roller',
  'speedpad', 'spring', 'ramp', 'loop',
  'boss_vektor', 'boss_mine', 'boss_laser', 'homing_reticle',
];
export { PU_COLORS, BOSS_STATES };

const noop = () => {};

function build(kind, opts) {
  switch (kind) {
    case 'shard': return makeShard(opts);
    case 'prism': return makePrism(opts);
    case 'pu_magnet': case 'pu_shield': case 'pu_multiplier': case 'pu_dash': case 'pu_megashard': return makePowerup(kind);
    case 'obstacle_low': case 'obstacle_arch': case 'obstacle_wall': case 'obstacle_spikes': case 'obstacle_mover': return makeObstacle(kind, opts);
    case 'bot_crawler': return makeCrawler(opts);
    case 'bot_flyer': return makeFlyer(opts);
    case 'bot_spiked': return makeSpiked(opts);
    case 'bot_roller': return makeRoller(opts);
    case 'speedpad': return makeSpeedpad(opts);
    case 'spring': return makeSpring(opts);
    case 'ramp': return makeRamp(opts);
    case 'loop': return makeLoop(opts);
    case 'boss_vektor': return makeBoss(opts);
    case 'boss_mine': return makeMine(opts);
    case 'boss_laser': return makeLaser(opts);
    case 'homing_reticle': return makeReticle(opts);
    default: return null;
  }
}

export function createEntity(kind, opts = {}) {
  opts = opts || {};
  let e = null;
  try { e = build(kind, opts); } catch (err) { console.error('[entities] createEntity(' + kind + ') fehlgeschlagen:', err); }
  if (!e) {
    // Unbekannt/fehlerhaft: unsichtbarer Platzhalter, damit das Spiel weiterläuft.
    e = { object3d: new Group(), update: noop, reset: noop };
  }
  const obj = e.object3d;
  obj.name = obj.name || kind;
  obj.userData.kind = kind;
  const ent = {
    kind,
    object3d: obj,
    update: e.update || noop,
    reset: e.reset || noop,
    dispose: e.dispose || (() => { obj.removeFromParent(); }),
  };
  if (e.setState) ent.setState = e.setState;
  if (e.weakPoint) ent.weakPoint = e.weakPoint;
  if (e.muzzles) ent.muzzles = e.muzzles;
  if (e.getMuzzleWorld) ent.getMuzzleWorld = e.getMuzzleWorld;
  if (e.setDamage) ent.setDamage = e.setDamage;
  if (kind === 'boss_vektor') {
    Object.defineProperty(ent, 'state', { get: () => e.state });
    Object.defineProperty(ent, 'charge', { get: () => e.charge });
  }
  return ent;
}

/** Einmal pro Frame aufrufbar (optional): globale Puls-Animation der Gefahren-Leuchtkanten. */
export function updateEntitiesGlobal(t) { updatePulse(t); }
