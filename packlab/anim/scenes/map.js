// Template a: boards drop in, a map unfolds, everything leaves upwards.
import { THREE, Sheet, tex, seg, track, curve, light, mix, ease, wobble, RAD } from '../index.js';
import { boards, parchment, worldmap } from '../parts/paper.js';
export default {
  title: 'Karte entfaltet sich', group: 'Nachgemacht', w: 1920, h: 1080, fps: 30, dur: 4.03, gap: .7, samples: 16, clear: true, shutter: .6, img: ['blocks/planks_oak'], geo: [],
  sound: [{ t: .02, syn: 'whoosh', dur: .28, vol: .8, to: 1400 }, { t: .2, id: 'dig.wood', vol: .9, pitch: .7 }, { t: .22, syn: 'hit', vol: .35 }, { t: .98, id: 'item.book.page_turn', vol: 1, pitch: .8 }, { t: 1.0, syn: 'whoosh', dur: .4, vol: .35, from: 1200, to: 3600 }, { t: 1.36, id: 'ui.cartography_table.take_result', vol: .7 }, { t: 3.4, syn: 'whoosh', dur: .55, vol: .7, to: 1500 }],
  async make({ stage: st, scene, cam }) {
    const U = 1 / 176, D = 6, all = new THREE.Group(), b = boards('planks_oak', 7, 5); cam.fov = 2 * Math.atan(112.5 * U / D) / RAD; cam.position.set(0, 0, D); all.add(b); scene.add(all);
    const P = parchment(200, 118, worldmap), S = new Sheet(326 * U, 192 * U, tex(P.front, { smooth: false }), tex(P.back, { mips: true }), { nx: 80, ny: 40, backTint: [1.08, 1.04, .98] }); all.add(S); st.sun = { dir: [-.45, .75, 1], col: [.92, .84, .74], size: 1.6, soft: .11, far: 8, bias: .002 }; st.ambient = [[.2, .2, .22], [.16, .14, .12]]; st.shadowSize = 1024;
    return t => {
      const edge = curve(t, [0, -6, .033, 0, .067, 12, .1, 45, .133, 78, .167, 130, .2, 190, .233, 250, .27, 262, 3.2, 262, 3.3, 250, 3.4, 223, 3.5, 210, 3.58, 204, 3.7, 180, 3.8, 140, 3.9, 92, 3.967, 30, 4.0, -8]), rot = track(t, [[.233, -3], [.3, 2, 'outQuad'], [.4, 2.6, 'outSine'], [.6, 2.5], [.7, .8, 'inOutSine'], [.85, 0, 'inOutSine']]);
      all.position.y = (112.5 - edge) * U + 2.5; all.rotation.z = 0; b.rotation.z = rot * RAD; b.position.set(Math.sin(rot * RAD) * -2.5, 0, 0); const e = t - 1.0, open = e > -.03;
      S.visible = open; const k = curve(e, [-.03, 0, .02, .13, .1, .42, .2, .74, .27, .87, .4, .965, .52, 1.04]), a = mix(33, 26, k) * RAD, half = (326 * Math.cos(a) + 192 * Math.sin(a)) / 2 * U; S.curl(-half + 2 * half * k, a, .045); const r = seg(e, 0, .62, 'outCubic');
      S.position.set((-13 * (1 - r) + 2) * U, -2.5 + (149.5 + wobble(t, 2, .4) * .5) * U, .012); S.rotation.z = (-3.4 * (1 - r) + wobble(t, 1, .35) * .12) * RAD;
      Object.assign(st.post, { vig: .5, vigR: .3, bloom: .06, tone: 0, contrast: 1.02, sat: 1.1, exposure: .92 });
    };
  }
};
