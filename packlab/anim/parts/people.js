// Own cast: original skins drawn by code, no real person's avatar.
import { skin, draw, hash, Player, setMat } from '../index.js';
export const mint = () => { // white hair, ice-blue cap, bow tie
  const s = skin({ face: '#d6efe6', hair: '#eef8ff', top: '#cfe9df', sleeve: '#c6e2d8', hands: '#d6efe6', legs: '#27454a', shoes: '#1c2f33', seed: 11, noise: .05 }), x = s.getContext('2d'), f = (c, ...r) => { x.fillStyle = c; x.fillRect(...r); };
  f('#f7fdff', 32, 9, 32, 2); for (const [a, b] of [[40, 3], [47, 4], [41, 1], [44, 1], [34, 3], [38, 2], [50, 2], [54, 4], [57, 3], [62, 1]]) f('#eaf7ff', a, 11, 1, b); f('#5aa2e8', 32, 8, 32, 1); f('#5aa2e8', 40, 0, 8, 8); f('#7cc0ff', 42, 2, 4, 4); f('#5aa2e8', 0, 8, 32, 1); f('#5aa2e8', 8, 0, 8, 8); f('#8fd0ff', 10, 1, 4, 5); f('#f7fdff', 8, 10, 8, 1); f('#f7fdff', 8, 11, 2, 1); f('#f7fdff', 13, 11, 3, 1); f('#1d3a3c', 21, 20, 2, 3); f('#1d3a3c', 25, 20, 2, 3); f('#2a5154', 23, 21, 2, 1); f('#1d3a3c', 20, 26, 5, 2); f('#ff9b3d', 26, 24, 1, 1); f('#ff9b3d', 26, 28, 1, 1); f('#b5d3c8', 23, 23, 2, 9); f('#9fc4b8', 44, 27, 4, 1); f('#9fc4b8', 36, 59, 4, 1); return s; };
export const violet = () => skin({ face: '#c9a2ff', hair: '#8a56ff', top: '#8f5cf0', sleeve: '#7f4be0', hands: '#c9a2ff', legs: '#6b3fd0', shoes: '#4d2aa6', belt: '#ffd23a', trim: '#b78cff', crown: '#ffd23a', seed: 5, noise: .06 });
export const red = () => skin({ face: '#d9d4d2', hair: '#5a5558', top: '#e8232c', sleeve: '#e02028', hands: '#f4f1ee', legs: '#24222a', shoes: '#f2f0ee', crown: '#ff2f36', trim: '#ffe9e4', seed: 8, noise: .03 });
export const smile = { row: 4, h: 1, w: 1, x: [2, 5], white: '#123c3a', iris: '#123c3a', skin: '#e8fbf4', mouth: '#123c3a', brow: '#123c3a' };
export const E = { mint: { row: 4.1, h: 1.25, my: .25, white: '#ffffff', iris: '#0d3b3a', skin: '#e8fbf4', mouth: '#0d3b3a', brow: '#bfeee0' }, violet: { row: 4, h: 1.5, white: '#ffffff', iris: '#3a0f7a', skin: '#c9a2ff', mouth: '#3a0f7a', brow: '#6a34d6' }, red: { row: 4, h: 1.5, white: '#ffffff', iris: '#d01822', skin: '#d9d4d2', mouth: '#2a1518', brow: '#2f2b2e' } };

/** Kito, the hero of the longer pieces: orange hoodie, dark messy hair, big teal eyes. */
export const kito = () => {
  const s = skin({ face: '#e8b48c', hair: '#2c1d2b', top: '#f07a1c', sleeve: '#ee7418', hands: '#e8b48c', legs: '#2c3c66', shoes: '#f4f0ea', belt: '#c95a0e', trim: '#ffd9a8', seed: 21, noise: .045 }), x = s.getContext('2d'), f = (c, ...r) => { x.fillStyle = c; x.fillRect(...r); };
  f('#2c1d2b', 32, 8, 32, 1); for (const [a, b] of [[33, 5], [35, 4], [38, 5], [40, 2], [42, 3], [44, 1], [46, 2], [47, 3], [48, 4], [50, 3], [53, 5], [56, 6], [58, 5], [60, 6], [62, 4]]) f('#38263a', a, 9, 1, b - 1); f('#2c1d2b', 40, 0, 8, 8); for (const [a, b] of [[41, 2], [44, 1], [46, 5], [42, 6]]) f('#4a3350', a, b, 2, 1); f('#fff4e4', 22, 20, 4, 1); f('#ffd9a8', 23, 21, 2, 1); f('#ffffff', 22, 21, 1, 4); f('#ffffff', 25, 21, 1, 3); f('#d4650f', 21, 27, 6, 1); f('#d4650f', 21, 28, 1, 3); f('#d4650f', 26, 28, 1, 3); f('#ffb35c', 34, 20, 4, 2); f('#c95a0e', 32, 21, 8, 1); f('#ffffff', 44, 27, 4, 1); f('#ffffff', 36, 59, 4, 1); f('#ffffff', 40, 27, 4, 1); f('#ffffff', 48, 27, 8, 1); f('#ffffff', 32, 59, 4, 1); f('#ffffff', 40, 59, 8, 1); return s;
};
E.kito = { row: 3, h: 2, white: '#ffffff', iris: '#0f8f98', skin: '#e8b48c', mouth: '#7a2f2a', brow: '#2c1d2b', my: 0 };

/** The gentleman of the long films: black suit, white collar and gloves, navy tie, stepped navy hair, glowing eyes, no mouth. */
export const suit = (dim = 1) => draw(64, 64, x => {
  const dark = c => { const n = parseInt(c.slice(1), 16); return `rgb(${[16, 8, 0].map(s => Math.round((n >> s & 255) * dim)).join()})`; }, f = (c, ...r) => { x.fillStyle = c; x.fillRect(...r); }, speck = (X, Y, W, H, cols, seed) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) f(cols[Math.floor(hash(i, j, seed) * cols.length)], X + i, Y + j, 1, 1); };
  const hair = ['#0a163c', '#0b1a47', '#091437', '#0d2054', '#0a1840'], cloth = ['#0b0b0d', '#0d0d10', '#09090b', '#0f0f12'], pale = ['#dfe2ee', '#e3e6f1', '#dcdfec'];
  speck(8, 0, 16, 8, hair, 1); speck(0, 8, 32, 8, hair, 2); // head: face with a stepped hairline
  speck(8, 12, 8, 4, pale, 3); speck(9, 11, 6, 1, pale, 4); speck(10, 10, 4, 1, pale, 5); speck(2, 12, 6, 4, pale, 6); speck(0, 13, 2, 3, pale, 7); speck(16, 12, 3, 4, pale, 8); speck(19, 13, 13, 3, pale, 9); f('#0b1a47', 20, 13, 1, 1); speck(16, 0, 8, 8, ['#c9cde0', '#c4c8dc'], 10); f('#0b1c4e', 16, 0, 8, 2);
  for (const [X, Y, W, H, s] of [[16, 16, 24, 16, 11], [40, 16, 16, 16, 12], [32, 48, 16, 16, 13], [0, 16, 16, 16, 14], [16, 48, 16, 16, 15]]) speck(X, Y, W, H, cloth, s); // suit
  f('#eceef6', 21, 20, 6, 2); f('#dfe2ee', 22, 22, 1, 1); f('#dfe2ee', 25, 22, 1, 1); f('#eceef6', 20, 16, 8, 1); f(dark('#0d153a'), 23, 20, 2, 5); f(dark('#0a1130'), 23, 21, 1, 3); f(dark('#101a46'), 24, 24, 1, 2); 
  f(dark('#1c50c4'), 26, 22, 1, 1); f(dark('#2a63dd'), 27, 23, 1, 1); f(dark('#3c6b52'), 25, 23, 1, 1); f(dark('#1c50c4'), 26, 23, 1, 1); f(dark('#4c7f62'), 26, 24, 1, 1); f('#17171b', 23, 27, 2, 1); // collar, tie, brooch
  for (const [X, Y, s] of [[40, 29, 16], [32, 61, 17]]) speck(X, Y, 16, 3, pale, s); f('#dfe2ee', 48, 16, 4, 4); f('#dfe2ee', 40, 48, 4, 4); // gloves
});
E.suit = { row: 5, h: 1, w: 2, x: [1, 5], white: '#58c8ea', iris: '#ffffff', skin: '#e0e3ef', mouth: '#0b1c4e', brow: '#0b1c4e' };
/** The gentleman as an actor; gleam(k) sets how strongly the eyes glow, dim < 1 darkens tie and brooch; both eyes look to his left like in the films. */
export function gentleman({ dim = 1, ...o } = {}) { const p = new Player(suit(dim), { over: false, eyes: E.suit, gloss: .06, ...o }), M = p.F.M; p.gleam = (k = 1) => { setMat(M.white, { glow: .4 * k, glowTint: [.4, 1.0, 1.55] }); setMat(M.iris, { glow: .28 * k, glowTint: [1.1, 1.2, 1.35] }); return p; }; const set = p.set.bind(p); p.set = q => set({ look: [1, 0], ...q }); return p.gleam(1); }
