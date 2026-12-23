// The enchanting table with glowing diamond corners, and the galactic letters around it.
import { THREE, plane, tex, draw, img, only, item, hash, TAU, RAD, setMat, mat } from '../index.js';
export const NEED = ['blocks/enchanting_table_top', 'blocks/enchanting_table_side', 'particle/particles'];
export function table({ glow = 1.5, o = {} } = {}) {
  const g = new THREE.Group(), T = 'blocks/enchanting_table_top', S = 'blocks/enchanting_table_side', gem = (r, gr, b) => gr > 140 && b > 130, side = draw(16, 12, x => x.drawImage(img(S), 0, 4, 16, 12, 0, 0, 16, 12)); g.gems = [];
  const put = (w, h, c, at, rot, k) => { const m = plane(w, h, tex(c, { mips: false }), k ? { cut: .5, unlit: .5, glow, glowTint: [.75, 1, 1.05], side: THREE.FrontSide, ...o } : { side: THREE.FrontSide, ...o }); m.position.set(...at); m.rotation.set(...rot); g.add(m); if (k) g.gems.push(m.material); };
  put(1, 1, img(T), [0, .75, 0], [-Math.PI / 2, 0, 0]); put(1, 1, only(T, gem), [0, .752, 0], [-Math.PI / 2, 0, 0], 1);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4, s = Math.sin(a), c = Math.cos(a); put(1, .75, side, [s * .5, .375, c * .5], [0, a, 0]); put(1, .75, only(side, gem), [s * .502, .375, c * .502], [0, a, 0], 1); }
  return g;
}
/** One letter of the galactic alphabet as a small flat picture that always faces the camera. */
export const letter = i => { const n = i % 26, x = n < 15 ? 8 + n * 8 : (n - 15) * 8, y = n < 15 ? 112 : 120; return draw(8, 8, c => c.drawImage(img('particle/particles'), x, y, 8, 8, 0, 0, 8, 8)); };
export function letters(n, { size = .11, col = [1, .35, .9], glow = 3 } = {}) { const t = Array.from({ length: 26 }, (_, i) => tex(letter(i), { mips: false })), g = new THREE.Group(); g.list = Array.from({ length: n }, (_, i) => { const m = plane(size, size, t[Math.floor(hash(i, 5) * 26)], { unlit: 1, tint: [0, 0, 0], glow: 1, glowTint: col.map(v => v * glow), blend: true, cut: .2 }); m.renderOrder = 4; m.material.uniforms.tint.value.set(1, 1, 1, 1); g.add(m); return m; }); return g; }
/** Soft glowing ring lying flat. */
export function halo(col = [4, .5, 2.6], thick = .16) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), q = x.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [a, v] of [[0, 0], [1 - thick * 3, .05], [1 - thick, 1], [1 - thick * .5, .5], [1, 0]]) q.addColorStop(Math.max(0, a), `rgba(255,255,255,${v})`); x.fillStyle = q; x.fillRect(0, 0, 256, 256); const m = plane(1, 1, tex(c, { smooth: true }), { unlit: 1, glow: 1, glowTint: col, blend: true, add: 1, depthWrite: false }); m.renderOrder = 3; return m; }
