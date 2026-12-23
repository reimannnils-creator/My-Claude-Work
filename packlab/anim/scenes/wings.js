// Long films, last shots: glowing silhouette with one sentence, then the winged hero by daylight.
import { THREE, Player, text, textWidth, seg, track, mix, wobble, setMat, light, Cubes, hash, fly, RAD, clamp } from '../index.js';
import { kito, E } from '../parts/people.js'; import { meadow, NEED } from '../parts/meadow.js'; import { wings } from '../parts/wall.js';
export default {
  title: 'Flügel-Outro', group: 'Nachgemacht', w: 1920, h: 1080, fps: 30, dur: 4.6, cuts: [1.72], gap: .4, samples: 14, text: { line: 'Das war erst der Anfang' }, img: [], blocks: [...NEED, 'snow'], geo: [], cut: 1.72,
  sound: [{ t: 0, syn: 'whoosh', dur: .35, vol: .6 }, { t: .05, syn: 'shine', vol: .5 }, { t: .8, syn: 'rise', dur: .95, vol: .6 }, { t: 1.72, syn: 'boom', vol: .9 }, { t: 1.74, id: 'item.trident.riptide_1', vol: .5 }, { t: 1.8, id: 'beacon.activate', vol: .5, pitch: 1.2 }, ...[2.2, 3.0, 3.8].map(t => ({ t, id: 'mob.enderdragon.flap', vol: .35, pitch: 1.3 }))],
  async make({ stage: st, scene, cam }) {
    const CUT = this.cut, T = this.text, M = meadow(st, { night: false, lake: -9, flat: 4, trees: [[-14, -5, 5], [14, -7, 6], [-9, -26, 5], [11, -28, 6], [20, -25, 5]], moon: [.5, .55, -1] }), P = new Player(kito(), { eyes: E.kito }), W = wings(P, { glow: .15 }), C = new Cubes(160, { unlit: 1 }); scene.add(P, C); M.lights({ dir: [.35, .8, .75], size: 7 });
    st.layer((x, t, w, h) => { if (t >= CUT) return; const k = w / 400, s = Math.min(2.1, 170 / textWidth(T.line)) * mix(1, 1.09, seg(t, .1, 1.6, 'linear')); if (t > .1) text(x, T.line, 200 * k, 112 * k - 4 * s * k, s * k, { color: '#0a0a0c', align: 'center' }); });
    const mats = [...P.mats, ...W.mats];
    return t => {
      const sil = t < CUT, d = t - CUT; for (const m of mats) setMat(m, { flash: [1, 1, 1, sil ? 1 : 1.0 * Math.exp(-Math.max(0, d) * 7)], unlit: sil ? 1 : 0, glow: sil ? 1.4 : W.mats.includes(m) ? .18 : 0 }); M.visible = !sil; C.visible = !sil;
      const flap = Math.sin(t * 3.1) * 7; W.set(sil ? .95 : mix(1.12, .92, seg(d, 0, .5, 'outCubic')), sil ? Math.sin(t * 2) * 3 : flap); const br = Math.sin(t * 2.2);
      P.set({ armR: [4 + br * 2, 0, sil ? 8 : mix(40, 12, seg(d, 0, .4, 'outCubic')), 10], armL: [2 - br * 2, 0, sil ? 8 : mix(40, 12, seg(d, 0, .4, 'outCubic')), 10], legR: [2, 0, 3, 2], legL: [-2, 0, 3, 2], head: [wobble(t, 1, .6) * 4 + 2, wobble(t, 2, .5) * 9, wobble(t, 3, .5) * 2], brow: .5, mouth: [2, .6, .6], lid: Math.abs(d - 1.4) < .05 ? 1 : 0, lift: .015 * br }); if (sil) P.now.brow = 0;
      if (sil) { cam.fov = 30; const s = 1 + .02 * Math.sin(t * 2.4) + .05 * seg(t, 0, 1.6) - .5 * seg(t, 1.6, 1.72, 'inQuad'); cam.position.set(0, 1.24, 3.9 / s); cam.lookAt(0, 1.24, 0); cam.up.set(0, 1, 0); } else { cam.fov = 46; const z = track(d, [[0, 1.5], [.36, 3.5, 'outCubic'], [2.9, 4.1, 'outSine']]); cam.position.set(Math.sin(d * .3 - .25) * z * .35, 1.25 - .15 * seg(d, 0, .5, 'outCubic'), z); cam.lookAt(0, mix(1.5, 1.3, seg(d, 0, .4)), 0); }
      C.begin(); if (!sil) for (let i = 0; i < 60; i++) { const q = (hash(i, 1) * 6 + d * (.35 + hash(i, 2) * .4)) % 6; C.put([(hash(i, 3) - .5) * 9 + Math.sin(d + i) * .4, 5 - q, (hash(i, 4) - .6) * 6], [.05, .012, .09].map(v => v * (.6 + hash(i, 5))), [d * 2 + i, d * 1.4 + i, i], light(i % 3 ? '#dff3ff' : '#69b6ff', 1.2)); } C.end();
      const f = sil ? 0 : Math.exp(-d * 6); if (sil) { M.visible = false; st.ambient = [[1, 1, 1], [1, 1, 1]]; st.sun.off = true; st.fog.density = 0; st.lens.size = 0; } else { M.lights({ dir: [.35, .8, .75], size: 7 }); st.lens.size = .02; st.lens.focus = cam.position.z; }
      Object.assign(st.post, sil ? { bloom: .9, thr: .7, vig: 0, tone: 0, grain: .02, sat: 0, exposure: 1.1, fade: [0, 0, 0, 1 - seg(t, 0, .13)] } : { bloom: .5 + f, thr: .95, vig: .25, sat: 1.12, exposure: .8 + .9 * f, zoom: d < .07 ? .3 : 0, fade: [1, 1, 1, .7 * f] });
    };
  }
};
