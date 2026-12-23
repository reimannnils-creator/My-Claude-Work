// The kill card with two maces.
import { tool } from '../index.js';
import { dive, NEED } from '../parts/kill.js';
import { mint, violet, red, E } from '../parts/people.js';
const T = 2.03;
export default {
  title: 'Kurz wie die Vorlage', group: 'Player-Kill mit Mace', w: 1920, h: 1080, fps: 30, dur: T, gap: .5, samples: 16, clear: true, text: { name: 'Spielername' }, ...NEED,
  sound: [{ t: 0, syn: 'hit', vol: .7 }, { t: 0, syn: 'boom', vol: .5 }, { t: .02, id: 'beacon.activate', vol: .3, pitch: 1.6 }, { t: .5, syn: 'whoosh', dur: .5, vol: .5, pan: -.5, to: 1600 }, { t: .55, syn: 'whoosh', dur: .5, vol: .5, pan: .5, to: 1400 }, { t: 1.7, syn: 'whoosh', dur: .32, vol: 1, to: 2600 }, { t: 1.92, id: 'mace.smash_ground', vol: 1 }, { t: 1.93, syn: 'boom', vol: .6 }],
  async make({ stage }) { const mace = () => tool('mace', { size: 1.0, thick: 1 / 10, grip: .15, glow: .5 }); return dive(stage, { T, name: this.text.name, victim: mint(), people: [violet(), red()], eyes: [E.mint, E.violet, E.red], left: mace, right: mace, aimL: [-.3, .95, .1], aimR: [.35, .9, .2] }); }
};
