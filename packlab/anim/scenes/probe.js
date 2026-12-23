// Test sheet of the kit: figure, items, blocks, mob, text, particles.
import { THREE, mat, item, Player, Mob, tool, skin, tex, draw, Blocks, oak, text, text3d, sky, clouds, disc, Cubes, ring, poof, fly, walk, pose, light, hash, noise2, TAU, RAD, spring, img, pixels } from '../index.js';
export default {
  title: 'Probe', w: 1280, h: 720, fps: 30, dur: 4, samples: 8, blocks: ['grass', 'dirt', 'stone', 'log_oak', 'leaves', 'tallgrass', 'poppy', 'dandelion'],
  img: ['items/diamond_sword', 'items/mace', 'items/totem', 'entity/cow/cow', 'entity/trident', 'environment/clouds', 'models/armor/diamond_1', 'models/armor/diamond_2'], geo: ['entity/cow', 'entity/trident'],
  async make({ stage: s }) {
    const B = new Blocks(), T = oak(-5, 1, -4), W = (x, y, z) => { const h = Math.round(noise2(x * .12, z * .12, 3) * 1.6 - (Math.abs(x) < 5 && z > -3 ? 1 : 0) * .8); if (y < h) return 'dirt'; if (y === h) return 'grass'; const t = T(x, y, z); if (t) return t; if (y === h + 1) { const r = hash(x, z, 9); return r < .18 ? 'tallgrass' : r < .2 ? 'poppy' : r < .22 ? 'dandelion' : null; } };
    s.scene.add(B.world(W, [-16, -2, -16], [15, 8, 8])); s.scene.add(sky({ top: '#0a1545', mid: '#1c3f8f', low: '#4a7ac8', stars: 1.5 }));
    const p = new Player(skin({ eyes: null }), { eyes: {} }); p.position.set(-.2, 1, 1); s.scene.add(p); p.hold('R', tool('diamond_sword')); const q = new Player(skin({ top: '#7a2a8c', seed: 4, hair: '#222222' }), { eyes: { iris: '#1a7a3a' } }); q.position.set(1.4, 1, .2); q.armor('diamond'); q.hold('R', tool('mace', { size: 1 })); s.scene.add(q);
    const cow = new Mob('geometry.cow.v1.8', 'cow/cow'); cow.position.set(-2.4, 1, 0); cow.rotation.y = .9; s.scene.add(cow); const t3 = text3d('PackLab', { color: '#ffd24a' }); t3.position.set(0, 4.4, -1); s.scene.add(t3);
    const tot = item('totem', { size: 1 }); tot.position.set(3, 2.4, 1); s.scene.add(tot); const C = new Cubes(400, { unlit: 1 }); s.scene.add(C);
    s.sun = { dir: [-.5, .8, .6], col: [1.5, 1.7, 2.3], size: 12, soft: .03 }; s.points = [{ pos: [2.5, 2.5, 2.5], col: [5, 2.6, 1], r: 7 }]; s.ambient = [[.25, .34, .6], [.1, .12, .14]]; s.rim = [.2, .35, .8];
    return t => {
      s.cam.position.set(Math.sin(t * .3) * 1.2, 2.6, 6.4); s.cam.lookAt(0, 2.1, 0); s.cam.fov = 45; s.lens.size = .05; s.lens.focus = 6; Object.assign(s.post, { bloom: .5 });
      p.set({ ...walk(t * 3, 1), look: [Math.sin(t * 2), 0], brow: -.2, mouth: [2, .6] }); q.set({ armR: [150, 0, 10, 30], armL: [70, 0, 0, 70], legR: [40, 0, 0, 70], legL: [10, 0, 4, 10], head: [0, 20, 5], lid: t % 1 < .1 ? .9 : 0, brow: .8 }); cow.rot('leg0', 20 * Math.sin(t * 6)).rot('head', 10 * Math.sin(t)); tot.rotation.y = t * 3;
      C.begin(); ring(C, t % .6, [3, 2.4, 1], { col: [5, .8, 4] }); poof(C, t % 1.2, [-4.4, 2.4, 1]); for (let i = 0; i < 40; i++) { const f = fly(i, t % 1.5, { at: [0, 1.2, 2], floor: 1.04, speed: [2, 5], cone: .3 }); C.put(f.p, .07, f.r, light(i % 2 ? '#ffcc33' : '#33ddff', 1.2)); } C.end();
    };
  }
};
