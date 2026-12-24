// The lake at night: lawn, blocky shore, banks, dark land across the water, moon. And the thick book.
import { THREE, Blocks, BLOCK, Cubes, Sheet, sky, clouds, disc, hash, noise2, oak, tex, draw, mat, setMat, text, TAU, RAD, light } from './f1_kit.js';
BLOCK.froglight ||= { top: 'verdant_froglight_top', bottom: 'verdant_froglight_top', side: 'verdant_froglight_side' };
export const MOON = [Math.sin(.144) * Math.cos(.319), Math.sin(.319), -Math.cos(.144) * Math.cos(.319)];
/** Front edge of the lake in blocks (land where z >= shore(x)). */
const shore = x => x < -1 ? -5 : x < 0 ? -4 : x < 2 ? -3 : x < 6 ? -1 : x < 8 ? -2 : x < 10 ? -4 : -5;
const H = (x, z) => {
  if (x >= 9 && z >= -1) return 1 + (x > 11 && z > 1 ? 1 : 0); // bank on the right
  if (x < -5 - 1.3 * (-z - 5) && z < -4 && z > -13) return x < -9 && z < -5 ? 2 + (x < -13 ? 1 : 0) : 1; // bank on the left
  const a = Math.atan2(x, -z) / RAD; if (z >= shore(x) && (x < 8 || z > -5 || a > 40)) return x >= 8 && z < -7 ? 1 : 0;
  const r = Math.hypot(x, z), k = Math.floor(a / 5), w = hash(k, 7), n = hash(Math.floor(x / 3), Math.floor(z / 3), 4); // far land
  if (a < -14 && r > 21 + 5 * w && r < 42) return a < -30 ? 2 : 1; if (a >= -14 && a < 8 && r > 38 + 4 * w) return 0; if (a >= 8 && r > 31 - (a - 8) * .3 + 4 * w && r < 46) return a > 17 && n > .45 ? 2 : 1; return -3;
};
export function night(st) {
  const B = new Blocks({ grass: '#7ba24c', water: '#16285c', leaf: '#4d8a2c' }), big = (x, y, z) => { const a = x - 14, b = y - 6, c = z + 30; if (!a && !c && y > 1 && y < 5) return 'log_oak'; if (b < -1 || b > 1) return null; return Math.hypot(a, c) < (b < 0 ? 2.1 : b < 1 ? 2.6 : 1.6) ? 'leaves' : null; }, bush = (x, y, z) => { for (const [X, Z, R] of [[-15, -15, 2.2], [-12, -17, 1.5], [-20, -14, 2.6]]) if (Math.hypot(x - X, (y - 3) * 1.2, z - Z) < R) return 'leaves'; return null; };
  const at = (x, y, z) => { const h = H(x, z); if (y < h) return y < h - 2 ? null : 'dirt'; if (y === h) return h <= -3 ? 'sand' : h === 0 && Math.hypot(x, z) > 27 ? 'dirt' : 'grass'; if (y === -1 && h <= -3) return 'water'; const g = big(x, y, z) || bush(x, y, z); if (g) return g; if (y === h + 1 && h >= 0) { const r = hash(x, z, 9), wild = x < -9 && z < -5 && z > -14 || x > 7 && z < -5 && z > -22 && x > -.84 * z; if (wild) return r < .2 ? 'tallgrass' : r < .24 ? 'poppy' : r < .27 ? 'dandelion' : r < .3 ? 'daisy' : r < .32 ? 'cornflower' : null; } return null; };
  const g = new THREE.Group(), near = (x, z) => Math.hypot(x, z) < 17, w = B.world((x, y, z) => near(x, z) || y < 0 ? at(x, y, z) : null, [-34, -3, -46], [34, 10, 9]), f = B.world((x, y, z) => near(x, z) || y < 0 ? null : at(x, y, z), [-34, 0, -46], [34, 12, 9], { tint: [.075, .07, .055], unlit: .5, glow: 2, glowTint: [0, 0, 0] }); w.position.y = f.position.y = -1; g.add(w, f); g.B = B; g.w = w; f.noShadow = true;
  g.add(g.sky = sky({ top: '#12142f', mid: '#1b2550', low: '#24447e', stars: 1.1, few: .95 })); g.add(g.cl = clouds({ y: 20, cell: 7, high: 1.6, reach: 20, seed: 11, cover: .5, tint: [.034, .078, .29], unlit: 1, glow: 2, alpha: .5 }));
  const face = draw(16, 16, x => { const c = ['#cfe2ff', '#b9d3fb', '#e4f0ff', '#9dbcf2', '#7f9fe4']; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const e = i > 6 || j > 6, r = hash(i, j, 3); x.fillStyle = e ? c[3 + (r > .5)] : i < 2 && j < 4 ? '#d3ffff' : c[Math.floor(r * 3.4)]; x.fillRect(i * 2, j * 2, 2, 2); } x.fillStyle = '#071033'; x.beginPath(); x.moveTo(8, 7); x.lineTo(14, 8); x.lineTo(13, 11); x.lineTo(7, 10); x.fill(); });
  g.cl.material.uniforms.glowTint.value.set(0, 0, 0); g.add(g.moon = disc(28, 300, MOON, [.16, .2, .3], tex(face, { mips: false }))); g.moon.material.uniforms.glow.value = 2;
  const halo = draw(256, 256, x => { const q = x.createRadialGradient(128, 128, 20, 128, 128, 128); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(.25, 'rgba(255,255,255,.42)'); q.addColorStop(.6, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 256, 256); }), hm = disc(120, 302, MOON, [0, 0, 0], tex(halo, { smooth: true })); hm.material.uniforms.tint.value.set(.012, .06, .42, 1); hm.material.uniforms.glow.value = 2; hm.renderOrder = -61; g.add(g.halo = hm); st.scene.add(g);
  g.lights = ({ sun = 1, at = [1, 0, 0], size = 8, front = 1 } = {}) => { st.ambient = [[.34, .39, .55], [.15, .165, .2]]; st.sun = { dir: [.1, .62, -.48], at, size, col: [1.2 * sun, 1.3 * sun, 1.3 * sun], soft: .02, far: 40 }; st.rim = [.10, .15, .27]; st.fog = { col: [.012, .035, .15], density: .012, start: 26, pow: 1.3, through: 1 }; };
  return g;
}
/** Thick closed or open book: spine along z, pages up. set(a): angle of each half above the ground (90 = shut). */
export function tome({ W = .37, H: L = .5, T = .06, cover = [.2, .036, .022], label = null } = {}) {
  const g = new THREE.Group(), rows = draw(64, 32, x => { for (let j = 0; j < 32; j++) { const k = 214 + 34 * hash(j, 3) - (hash(j, 8) < .16 ? 50 : 0); x.fillStyle = `rgb(${k},${k - 3},${k - 9})`; x.fillRect(0, j, 64, 1); for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(120,120,130,.22)'; x.fillRect(hash(i, j, 2) * 64, j, 3 + 8 * hash(i, j), 1); } } }), edge = tex(rows, { smooth: true }), leafM = () => mat({ tint: [.86, .87, .9], side: THREE.DoubleSide, vertexColors: false }), M = { cover: mat({ tint: cover, unlit: .22 }), page: mat({ map: edge, tint: [1, 1, 1] }), top: leafM() };
  const half = s => { const h = new THREE.Group(), c = new THREE.Mesh(new THREE.BoxGeometry(W + .02, .012, L - .006), M.cover), p = new THREE.Mesh(new THREE.BoxGeometry(W, T, L), [M.page, M.page, M.top, M.page, M.page, M.page]); c.position.set(s * (W + .02) / 2, .006, 0); p.position.set(s * W / 2, .018 + T / 2, 0); h.add(c, p); h.c = c; g.add(h); return h; };
  const R = half(1), Lh = half(-1), sp = new THREE.Mesh(new THREE.BoxGeometry(1, .018, L + .035), M.cover); g.add(sp); g.M = M;
  if (label) { const c = draw(96, 32, x => { x.fillStyle = '#2a0a08'; x.fillRect(0, 0, 96, 32); text(x, label, 6, 6, 3, { color: '#e8e4dc' }); }), q = new THREE.Mesh(new THREE.PlaneGeometry(.2, .067), mat({ map: tex(c, { smooth: true }) })); q.rotation.set(Math.PI / 2, 0, Math.PI / 2); q.position.set(W * .55, -.0015, 0); R.add(q); }
  const leaf = new Sheet(W, L, tex(draw(2, 2, x => { x.fillStyle = '#eef0f4'; x.fillRect(0, 0, 2, 2); })), tex(draw(2, 2, x => { x.fillStyle = '#e4e7ee'; x.fillRect(0, 0, 2, 2); })), { nx: 14, ny: 1 }); g.add(leaf); g.leaf = leaf;
  g.set = (a, turn = null) => {
    const r = a * RAD, h = (T + .018) * Math.sin(r); R.rotation.z = r; Lh.rotation.z = -r; R.position.x = h; Lh.position.x = -h; sp.scale.x = Math.max(.02, 2 * h + .02); sp.position.y = .009;
    leaf.visible = turn !== null; if (turn !== null) { const lo = r + .16, th = lo + (Math.PI - 2 * lo) * turn, bend = 1.1 * Math.sin(turn * Math.PI); leaf.bend((x, y) => { const u = (x + W / 2) / W, b = th - bend * (1 - u) * .5, n = 6; let X = 0, Y = T + .03; for (let i = 0; i < n; i++) { const q = b + bend * (i + .5) / n * u; X += Math.cos(q) * u * W / n; Y += Math.sin(q) * u * W / n; } return [X, Y, y]; }); }
    return g;
  };
  return g.set(90);
}
/** Clouds of game smoke: every puff is a square made of pixels that thins out. */
export function smoke(C, t, puffs, cam, { life = .95, col = [3, 3.1, 3.3] } = {}) {
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); cam.updateMatrixWorld(); cam.matrixWorld.extractBasis(X, Y, Z); const e = new THREE.Euler().setFromRotationMatrix(cam.matrixWorld);
  puffs.forEach((p, k) => { const age = t - (p.at || 0), L = life * (p.life || 1); if (age < 0 || age > L) return; const q = age / L, n = 8, s = p.size / n, keep = 1 - q ** 1.15, r = [p.p[0] + p.v[0] * age, p.p[1] + p.v[1] * age, p.p[2] + p.v[2] * age]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = Math.hypot(i - 3.5, j - 3.5) / 5.2, h = hash(i + 9 * k, j, 5); if (d + h * .55 > .62 + .5 * keep || h > .25 + keep * .9) continue; const a = (i - 3.5) * s, b = (j - 3.5) * s, m = q > .55 ? 1 : .86 + .14 * hash(i, j, k); C.put([r[0] + X.x * a + Y.x * b, r[1] + X.y * a + Y.y * b, r[2] + X.z * a + Y.z * b], [s * .98, s * .98, s * .2], [e.x, e.y, e.z], [col[0] * m, col[1] * m, col[2] * (.4 + .6 * m)]); } });
}
