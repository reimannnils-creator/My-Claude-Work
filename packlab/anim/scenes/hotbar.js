// Long film 2, shot 9: heads-up display slides over a blurred world, slots fill one by one under a line of text.
import { THREE, Player, text, textWidth, seg, track, mix, pop, wobble, sprite, hash, light, Cubes, RAD } from '../index.js';
import { kito, E } from '../parts/people.js'; import { meadow, NEED, fireflies } from '../parts/meadow.js'; import { hud, HUD } from '../parts/props.js';
const IT = ['rotten_flesh', 'slimeball', 'stick', 'bone', 'potion_bottle_empty', 'string', 'feather', 'gunpowder', 'totem'], IN = i => .5 + i * .34;
export default {
  title: 'Hotbar füllt sich', group: 'Nachgemacht', w: 1920, h: 1080, fps: 30, dur: 4.8, gap: .5, samples: 48, text: { line: 'Wir dürfen nur Mob-Drops einsammeln …' }, img: [...IT.map(n => 'items/' + n), ...HUD.filter(k => !/hotbar_/.test(k))], blocks: NEED, geo: [],
  sound: [{ t: 0, syn: 'whoosh', dur: .3, vol: .5 }, { t: .06, id: 'random.toast', vol: .4 }, ...IT.flatMap((_, i) => [{ t: IN(i) - .07, id: 'random.click', vol: .35, pitch: 1.3 }, { t: IN(i), id: 'random.pop', vol: .6, pitch: .85 + i * .07 }]), { t: IN(8) + .05, id: 'random.levelup', vol: .4, pitch: 1.3 }, { t: 4.5, syn: 'whoosh', dur: .3, vol: .6 }],
  async make({ stage: st, scene, cam }) {
    const T = this.text, M = meadow(st, { night: false, lake: -8, flat: 5 }), P = new Player(kito(), { eyes: E.kito }), C = new Cubes(60, { unlit: 1 }); scene.add(P, C); P.position.set(-1.3, 0, -.4); P.rotation.y = .35;
    st.layer((x, t, W, H) => { const k = W / 400, inn = seg(t, 0, .13, 'outCubic'), out = seg(t, 4.5, 4.75, 'inCubic'), s = 1.42 * k * (1 + .018 * Math.sin(t * 4)) * mix(1.25, 1, inn) * (1 + out * .6); let pick = 0; for (let i = 0; i < 9; i++) if (t >= IN(i) - .07) pick = i; x.globalAlpha = inn * (1 - out); hud(x, W / 2, H * .72 + (1 - inn) * 20 * k, s, { slots: IT, pick, xp: .15 + .8 * seg(t, .5, 3.4), level: 2 + Math.floor(seg(t, .5, 3.4) * 3), scale: i => pop(t - IN(i), .11, 1.3, .3) }); const l = T.line, n = Math.floor(seg(t, .12, .75) * l.length), q = Math.min(1.75, 340 / textWidth(l)) * k; text(x, l.slice(0, n), W / 2 - textWidth(l) * q / 2, H * .36, q, { color: '#ffffff' }); x.globalAlpha = 1; }, { gain: 1.75 });
    return t => {
      P.set({ armR: [30 + 10 * Math.sin(t * 5), 0, 8, 40], armL: [6, 0, 8, 12], legR: [3, 0, 3, 3], legL: [-3, 0, 3, 3], head: [wobble(t, 1, .8) * 5, -18 + wobble(t, 2, .7) * 9, 0], mouth: [2, .8 + .5 * Math.sin(t * 13), .4], brow: .4 }); cam.fov = 48; cam.position.set(.4 + .25 * Math.sin(t * .6), 1.45 + .06 * Math.sin(t * .8), 4 - .5 * seg(t, 0, 4.8)); cam.up.set(.015 * Math.sin(t), 1, 0); cam.lookAt(-.2, 1.25, 0); C.begin(); fireflies(C, t, 20, [6, 3, 5], [1.2, 1.1, .8]); C.end();
      M.lights({}); st.lens.size = .1; st.lens.focus = 1.4; Object.assign(st.post, { bloom: .35, thr: 1, vig: .55, sat: 1.1, exposure: .62, zoom: seg(t, 4.55, 4.8) * .25 });
    };
  }
};
