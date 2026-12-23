// Kill card: a flash, the victim's face glows and cools down, attackers dive in from both sides, the blow lands on an edge-picture cut.
import { THREE, mat, setMat, Player, tool, Blocks, Cubes, item, text, spot, far, poses, blend, pose, seg, go, track, curve, ease, decay, mix, clamp, hash, wobble, light, plane, tex, draw, ring, fly, tinted, TAU, RAD, noise2, oak, kick, Mob, disc, box } from '../index.js';

/** Village at night from above, far behind everybody, only a hint once it is out of focus. */
export function village(scene) {
  const B = new Blocks({ grass: '#5f9a4a' }), g = new THREE.Group(), at = (x, y, z) => {
    const pathX = Math.abs(x - 3 * Math.sin(z * .2)) < 2.2, pathZ = Math.abs(z + 4 - 2 * Math.sin(x * .25)) < 2, h = 0; for (const [X, Z, W, D, H] of HOUSES) { const a = x - X, c = z - Z; if (Math.abs(a) <= W && Math.abs(c) <= D) { const edge = Math.abs(a) === W || Math.abs(c) === D, corner = Math.abs(a) === W && Math.abs(c) === D; if (y > 0 && y <= H) return corner ? 'log_spruce' : edge ? (y === 2 && (a + c) % 3 === 0 ? 'glow' : y === 1 ? 'cobble' : 'planks_spruce') : null; } const r = Math.abs(a) - 1 + (y - H - 1); if (y > H && Math.abs(c) <= D + 1 && (Math.abs(a) === W + 1 - (y - H - 1) || Math.abs(a) < W + 1 - (y - H - 1) && y === H + W + 1)) return 'planks_dark'; }
    for (const [X, Z, H] of TREES) { const b = oak(X, 1, Z, H)(x, y, z); if (b) return b; } if (y === 0) return pathX || pathZ ? (hash(x, z, 4) < .5 ? 'gravel' : 'cobble') : 'grass'; if (y === 1 && !pathX && !pathZ && hash(x, z, 2) < .1) return 'tallgrass'; if (y < 4 && (x % 9 === 0 && Math.abs(z - 1) < 1 || z % 11 === 0 && x === 6)) return y === 3 ? 'glow' : 'log_spruce'; return null;
  };
  const w = B.world(at, [-26, 0, -26], [26, 13, 20], { vertexColors: true }); g.add(w); g.w = w.material; w.noShadow = true; scene.add(g); return g;
}
const HOUSES = [[-13, -14, 4, 3, 4], [12, -13, 3, 4, 4], [-15, 6, 3, 3, 3], [15, 7, 4, 3, 4]], TREES = [[-5, -18, 6], [6, -20, 5], [-22, -4, 6], [22, -2, 5], [8, 12, 5], [-7, 14, 6]];
export const NEED = { img: ['items/diamond_sword', 'items/mace', 'items/netherite_sword', 'entity/trident', 'items/wind_charge'], geo: ['entity/trident'], blocks: ['grass', 'dirt', 'gravel', 'cobble', 'planks_spruce', 'planks_dark', 'log_spruce', 'log_oak', 'leaves', 'tallgrass', 'glow'] };

export function trident() { const t = new Mob('geometry.trident', 'trident', { glow: .5 }); const g = new THREE.Group(), a = new THREE.Group(); a.add(t); a.scale.setScalar(.62); a.rotation.x = -Math.PI / 2; a.position.z = .42; g.add(a); g.mat = t.mat; return g; }

/** Everything that does not depend on who strikes how: victim, name, backdrop, dust, light. */
export function card(stage, { skin, eyes, name, glow = '#29f0ff', side = '#2bff7a', T = 2.03, width = [.1, 124, .13, 118, .17, 115, .27, 112, .37, 106, .47, 104, .6, 102, .87, 100, 1.27, 99, 1.87, 96], top = [.07, 5, .1, 24, .14, 38, .2, 47, .3, 60, .5, 78, .67, 92, .9, 106, 1.27, 118, 1.87, 130] }) {
  const s = stage.scene, cam = stage.cam, v = new Player(skin, { eyes }); s.add(v); cam.fov = 48; cam.position.set(0, 0, 0); cam.lookAt(0, 0, -1); const V = village(s), C = new Cubes(160, { unlit: 1, blend: true }), under = stage.layer((x, t, W, H) => { x.fillStyle = '#030404'; x.fillRect(0, 0, W, H); }, { under: true });
  const glowT = draw(64, 64, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(24, 0); x.lineTo(40, 0); x.lineTo(64, 64); x.lineTo(0, 64); x.fill(); }), beam = plane(9, 26, tex(glowT, { smooth: true }), { unlit: 1, blend: true, add: 1, tint: [.05, .055, .05] }); beam.position.set(3.5, 7, -24); beam.rotation.z = -.35; s.add(beam); s.add(C); V.position.set(0, -9, -36); V.rotation.x = .95;
  stage.ambient = [[.13, .16, .2], [.08, .1, .1]]; stage.rim = [.1, .5, .45]; const cyan = light(glow), green = light(side), W = t => curve(t, width), Y = t => curve(t, top); let label = 0, tag = [200, 40, 1];
  stage.layer((x, t, w) => { if (label <= 0) return; const k = w / 400, sz = .98 * tag[2] * k; x.globalAlpha = label; const n = [...name].length, wd = text(x, name, 0, -99 * k, sz, {}) ; x.fillStyle = 'rgba(10,22,24,.42)'; x.fillRect(tag[0] * k - wd / 2 - 2 * sz, tag[1] * k - 1.6 * sz, wd + 4 * sz, 11 * sz); text(x, name, tag[0] * k, tag[1] * k, sz, { color: '#ffffff', align: 'center' }); }, { gain: 1.25 });
  return { v, V, C, beam, cam, T, W, Y, update(t, st, { hot = 1, shake = [0, 0], push = 1, sink = 0 } = {}) {
    const w = W(t) * push, d = far(cam, .5, w), y = Y(t) + sink, h = w, c = spot(cam, 200 + shake[0], y + h / 2 + shake[1], d); v.position.set(c.x, c.y - 1.75, c.z); v.scale.setScalar(1);
    const heat = t < .0667 ? 1 : Math.exp(-(t - .0667) / .055) * hot; const p = v.now; st.points = [{ pos: [c.x - 1.5, c.y - .15, c.z + 1.0], col: cyan, k: 2.3, r: 4.5 }, { pos: [c.x + 1.35, c.y - .55, c.z + .95], col: green, k: 2.3, r: 4.2 }, { pos: [c.x, c.y + .9, c.z + .8], col: light('#a8fff0'), k: .35, r: 2.6 }, { pos: [c.x, c.y - 1.3, c.z + 1.2], col: green, k: .6, r: 2.4 }];
    v.glow(heat * 4, light(glow)); const k = seg(t, .4, 1.05, 'inOutSine'); setMat(V.w, { tint: [k * 2.3, k * 2.3, k * 2.4] }); setMat(beam.material, { tint: [.045 * k, .05 * k, .045 * k] }); V.rotation.y = .12 + t * .012; V.position.set(st.jit[0] * .38, -9 + seg(t, 0, T, 'outCubic') * 1.6 + st.jit[1] * .38, -36); st.points.push({ pos: [6, 6, -26], col: light('#ffd9a0'), k: 9, r: 26 }, { pos: [-9, 5, -28], col: light('#7fd8ff'), k: 5, r: 26 });
    tag = [200 + shake[0], y - 10.5 - 10 * (w / 100), w / 100]; label = t < .1 ? 0 : 1 - seg(t, 1, 1.27);
    C.begin(); for (let i = 0; i < 130; i++) { const z = -mix(1.6, 9, hash(i, 2)), p = spot(cam, (hash(i, 3) * 440 - 20 + wobble(t, i, .5) * 12 + t * 4) % 440 - 20, 225 - (hash(i, 4) * 260 + t * (8 + 10 * hash(i, 6))) % 260 + 10, -z); C.put([p.x, p.y, p.z], .006 + .008 * hash(i, 5) * -z * .3, [i, i * 2 + t, t], light('#2fff9e', .12 + .6 * hash(i, 8) * (.6 + .4 * Math.sin(t * 3 + i)))); }
    st.lens.size = .012; st.lens.focus = d * 1.25; Object.assign(st.post, { bloom: .3 + heat * 1.5, thr: .8 - heat * .5, vig: .55, sat: 1.18, contrast: 1.04, exposure: 1.05, bg: [heat * .16, heat * .16, heat * .16], halo: 0 }); under.on = t >= .034 && t < T; under.gain = 1; if (t < .034) Object.assign(st.post, { fade: [1, 1, 1, 1], cover: true }); else if (t < T) st.post.lift = heat; return { c, d, heat };
  }, end() { C.end(); } };
}
/** Someone who dives in: head at picture position (x, y), size n (head width in 400ths). */
export function diver(stage, P, x, y, n, turn, p) { const d = far(stage.cam, .5, n), c = spot(stage.cam, x, y, d); P.set({ ...p, ground: 0, turn }); P.position.set(0, 0, 0); P.updateMatrixWorld(true); const h = new THREE.Vector3(0, .25, 0).applyMatrix4(P.joint.head.matrixWorld); P.position.copy(c).sub(h); return d; }
/** The last two frames: the picture turns into its own edges, first dim, then bright. */
export function cut(st, t, T, fps = 30) { const k = t - (T - 2 / fps); if (k < 0) return false; st.post.edge = 1; st.post.exposure = k < 1 / fps ? .5 : 1.7; st.post.bloom = 0; st.post.grain = .03; st.post.sat = 0; return true; }

const m3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
/** Two attackers with a weapon each, as in the template: dive in, wind up, strike on the cut. */
export function dive(st, { name, T, left, right, victim, people, eyes, aimL = [-.86, .5, .1], aimR = [.62, .76, .16] }) {
  const K = card(st, { skin: victim, eyes: eyes[0], name, T }), a = new Player(people[0], { eyes: eyes[1], glow: .1 }), b = new Player(people[1], { eyes: eyes[2], glow: .05 }); st.scene.add(a, b); a.hold('L', left()); b.hold('L', right());
  const A0 = { armL: [178, 0, -14, 6], armR: [18, 0, 46, 12], legR: [-14, 0, 12, 18], legL: [38, 0, 6, 74], body: [0, 6, 0], head: [4, 0, -4], mouth: [3, .8, .8], brow: .5, shrug: [0, 3] }, A1 = { ...A0, armL: [150, 0, -46, 20], armR: [-6, 0, 28, 14], body: [-6, -16, -6], legL: [26, 0, 6, 52], legR: [-22, 0, 14, 12] }, A2 = { ...A1, armL: [60, 0, 34, 4], body: [-12, -30, -8] };
  const B0 = { armL: [104, 26, 34, 22], armR: [70, -34, 10, 40], legR: [52, 0, 4, 88], legL: [-20, 0, 10, 22], body: [-6, -14, 0], head: [-4, -8, 6], brow: .8, mouth: [2, .5] }, B1 = { ...B0, body: [-4, 16, 0], armL: [96, 40, 40, 14], armR: [58, -40, 6, 54] }, B2 = { ...B1, armL: [70, -18, 36, 6], body: [-14, 26, 0] };
  return t => {
    K.update(t, st); K.v.set({ armR: [4, 0, 26, 6], armL: [4, 0, 26, 6], turn: [9, 0, wobble(t, 3, .8) * 1.2], head: [2, 0, 0], mouth: [4, 1, .9], look: [track(t, [[0, 0], [.75, 0], [.85, -.9], [1.25, -.9], [1.35, .9]]), .1], lid: Math.max(0, 1 - Math.abs(t - .72) / .05, 1 - Math.abs(t - 1.3) / .05) });
    const on = t > .5; a.visible = b.visible = on && t < T; if (on) {
      const x = curve(t, [.5, -40, .63, 15, .77, 35, .83, 50, .9, 62, .97, 70, 1.07, 78, 1.17, 88, 1.27, 93, 1.47, 100, 1.67, 102, 1.87, 110, 2.03, 116]), xr = curve(t, [.5, 448, .63, 400, .77, 372, .9, 344, 1.07, 334, 1.27, 316, 1.47, 308, 1.67, 304, 1.87, 295, 2.03, 288]), n = mix(27, 33, seg(t, .6, 1.9, 'outCubic')), w1 = seg(t, 1.45, 1.86, 'inOutCubic'), w2 = seg(t, 1.88, 2.06, 'inQuad'), f = wobble(t, 1, 1.2) * 3;
      diver(st, a, x, mix(96, 80, seg(t, .6, 1.3, 'outCubic')) + mix(0, 4, w1) + f * .6, n, [4, 14, -mix(26, 18, w1) + f * .5], blend(blend(A0, A1, w1), A2, w2)); diver(st, b, xr, mix(70, 77, seg(t, .6, 1.3, 'outCubic')) - 8 * seg(t, 1.1, 1.8, 'inOutCubic') - f * .5, n * .98, [4, -20 + 14 * w1, mix(20, 14, w1) + f * .4], blend(blend(B0, B1, w1), B2, w2));
      a.aim('L', m3(m3(aimL, [-.12, .97, .1], w1), [.75, .1, .65], w2)); b.aim('L', m3(m3(aimR, [.7, .66, .2], w1), [.1, -.2, .97], w2));
      const near = seg(t, .75, 1.75, 'inOutSine'), pa = a.position, pb = b.position; st.points.push({ pos: [mix(-1.1, pa.x + 1.0, near), pa.y + mix(2.4, 1.7, near), pa.z + 1.1], col: light('#ff1fd0'), k: mix(.5, 3, near), r: 4 }, { pos: [pb.x - .9, pb.y + 1.7, pb.z + 1.2], col: light('#ff5a4a'), k: 1.4 + near, r: 4 });
    }
    K.end(); cut(st, t, T);
  };
}
