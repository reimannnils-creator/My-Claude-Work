// Template b: "Player-Kill" with sword and trident.
import { tool } from '../index.js';
import { dive, NEED, trident } from '../parts/kill.js';
import { mint, violet, red, E } from '../parts/people.js';
const T = 2.03;
export default {
  title: 'Player-Kill', group: 'Nachgemacht', w: 1920, h: 1080, fps: 30, dur: T, gap: .5, samples: 16, clear: true, text: { name: 'Spielername' }, ...NEED,
  sound: [{ t: 0, syn: 'hit', vol: .7 }, { t: 0, syn: 'boom', vol: .5 }, { t: .02, id: 'beacon.activate', vol: .3, pitch: 1.6 }, { t: .5, syn: 'whoosh', dur: .5, vol: .5, pan: -.5 }, { t: .55, syn: 'whoosh', dur: .5, vol: .5, pan: .5, to: 2000 }, { t: 1.72, syn: 'whoosh', dur: .3, vol: .9, to: 4200 }, { t: 1.93, id: 'game.player.attack.strong', vol: 1 }, { t: 1.95, id: 'item.trident.hit', vol: .8 }],
  async make({ stage }) { return dive(stage, { T, name: this.text.name, victim: mint(), people: [violet(), red()], eyes: [E.mint, E.violet, E.red], left: () => tool('diamond_sword', { size: .95, glow: .7 }), right: trident }); }
};
