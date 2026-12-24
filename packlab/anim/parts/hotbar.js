// The filling hotbar over the blurred Creeper panel (long film 2), painted flat on 1600 x 900. T = film time.
import { img, draw, curve, seg } from '../index.js';
import { homography, pix, pixWidth, greywall } from './film2.js';

export const ITEMS = ['rotten_flesh', 'slimeball', 'stick', 'dye_powder_white', 'potion_bottle_empty', 'string', 'feather', 'dye_powder_black', null];
// when each drop comes, whether it grows in, and when the selection frame sets off for its slot
export const IN = [[40.53, 0], [40.87, 1], [41.27, 0], [41.6, 1], [42.0, 0], [42.4, 0], [42.73, 0], [43.13, 0], [43.6, 0]], PICK = [40.0, 40.737, 41.103, 41.47, 41.837, 42.203, 42.57, 42.937, 43.303];
/** The pictures it needs; list them in the scene's `img`. */
export const HOTBAR_IMG = [...ITEMS.filter(Boolean).map(n => 'items/' + n), 'items/record_13', 'items/gunpowder', 'items/spawn_eggs/spawn_egg_creeper', 'blocks/flower_rose', 'ui/heart', 'ui/heart_background', 'ui/hunger_full', 'ui/hunger_background'];

/** Returns paint(x, T): wall, panel, hearts, food, experience, slots and the line of text above them. */
export function hotbar(line) {
  const egg = img('items/spawn_eggs/spawn_egg_creeper'), id = [0, 0, 1600, 900], wall = draw(1600, 900, x => greywall(x, homography(id, [0, 0, 1600, 0, 1600, 900, 0, 900])));
  // wall and panel are painted apart first: blurring one finished picture is far quicker than blurring every brick
  const behind = draw(800, 450, () => {}).getContext('2d');
  /** The Creeper panel from the front: middle (X, Y), u pixels per unit. */
  function panel(x, X, Y, u) {
    x.save(); x.translate(X - 35.3 * u, Y - 20.5 * u); x.scale(u, u); const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
    r('rgba(0,0,0,.6)', 1, 2, 72, 43); r('#0c0c0c', -1, -1, 72.6, 43.6); r('#e2e2e2', 0, 0, 70.6, 41); r('#555557', 2, 39, 70.2, 2.5); r('#555557', 68.6, 2, 3.4, 39.5); r('#b4b4b4', 2.1, 2.1, 68, 37);
    pix(x, 'Creeper', 6, 9.6, 7.2, '#ececec', { shadow: '#4a4a4a', align: 0 });
    x.imageSmoothingEnabled = false; for (const [a, p] of [[6, egg], [28.6, img('items/gunpowder')], [46.6, img('items/record_13')]]) { r('#f4f4f4', a, 16, 18, 18); r('#3a3a3a', a, 16, 17, 17); r('#7f7f7f', a + 1, 17, 16, 16); x.drawImage(p, a + 1, 17, 16, 16); } x.restore();
  }
  function hud(x, T) {
    x.imageSmoothingEnabled = false; const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
    for (let i = 0; i < 10; i++) { x.drawImage(img('ui/heart_background'), 178 + i * 55.2, 398, 57, 57); x.drawImage(img('ui/heart'), 178 + i * 55.2, 398, 57, 57); x.drawImage(img('ui/hunger_background'), 870 + i * 55.2, 398, 57, 57); x.drawImage(img('ui/hunger_full'), 870 + i * 55.2, 398, 57, 57); }
    r('#101210', 180, 470, 1242, 26); const full = 180 + 558 * seg(T, 40.0, 40.02); for (let i = 0; i < 18; i++) { const a = 182 + i * 68.9, on = a < full - 20; r(on ? '#3f5f26' : '#1d2521', a, 473, 66, 20); r(on ? '#74a640' : '#2a3430', a + 4, 477, 58, 8); r(on ? '#8fc454' : '#36423d', a + 12, 478, 34, 5); }
    for (const [a, b] of [[-6, 0], [6, 0], [0, -6], [0, 6]]) pix(x, '2', 801 + a, 448 + b, 50, '#0a1204'); pix(x, '2', 801, 448, 50, '#8cf046');
    r('#101010', 176, 515, 1254, 147); r('#6e6e6e', 182, 520, 1243, 137);
    for (let i = 0; i < 9; i++) {
      const X = 182 + i * 138.2; r('#8f8f8f', X + 2, 522, 134, 6); r('#8f8f8f', X + 2, 522, 6, 130); r('#505050', X + 8, 646, 128, 8); r('#404040', X + 130, 528, 6, 120); r('#2c2a12', X + 16, 534, 108, 110); r('#1c1b0b', X + 16, 534, 108, 7);
      const [at, grow] = IN[i], e = T - at; if (e < 0) continue; const k = grow ? curve(e, [0, .35, .067, 1.15, .14, 1]) : 1, s = 112 * k, n = ITEMS[i];
      if (n) x.drawImage(img('items/' + n), X + 70 - s / 2, 590 - s / 2, s, s); else x.drawImage(img('blocks/flower_rose'), X + 70 - s / 2, 590 - s / 2, s, s);
    }
    let p = 0; while (p < 8 && T >= PICK[p + 1]) p++; const X = 174 + (p && p - 1 + seg(T, PICK[p], PICK[p] + .06, 'outQuad')) * 138; // slides over within four half frames
    x.strokeStyle = '#2a2e24'; x.lineWidth = 5; x.strokeRect(X, 512, 154, 154); x.strokeStyle = '#d8e0cc'; x.lineWidth = 17; x.strokeRect(X + 11, 523, 132, 132); x.strokeStyle = '#8d9684'; x.lineWidth = 5; x.strokeRect(X + 21, 533, 112, 112);
  }
  return (x, T) => {
    const on = T > 39.985, s = curve(T, [39.985, 1.2, 40.03, 1.165, 40.13, 1.106, 40.26, 1.087, 40.46, 1.062, 40.6, 1.055, 40.83, 1.043, 41.53, 1.022, 42.47, 1.009, 43.4, 1.0, 44.05, .998]);
    // behind: wall and panel, out of focus
    const k = on ? 1.08 * s : 1, q = behind; q.save(); q.scale(.5, .5); q.drawImage(wall, 800 - 800 * k, 450 - 450 * k, 1600 * k, 900 * k); if (on) { q.fillStyle = 'rgba(0,0,0,.14)'; q.fillRect(0, 0, 1600, 900); }
    panel(q, 800, on ? 437 : 449, on ? curve(T, [39.985, 5.6, 40.06, 4.95, 40.2, 4.6, 41.5, 4.25, 43.8, 4.03]) : 8.27); q.restore();
    x.save(); if (on) x.filter = `blur(${x.canvas.width / 1600 * 5}px)`; x.imageSmoothingEnabled = true; x.drawImage(behind.canvas, 0, 0, 1600, 900); x.restore();
    if (!on) return;
    x.save(); x.translate(801, 325); x.scale(s, s); x.translate(-801, -325);
    const a = curve(T, [40.02, 0, 40.06, .65, 40.12, 1]); if (a > 0) { x.save(); x.globalAlpha = a; hud(x, T); x.restore(); }
    const l = line; pix(x, l, 803, 328, 46, '#ffffff', { shadow: '#2a2a2a', thin: .045, space: .5, sx: 1235 / (pixWidth(l, 1, .5) * 46 / 7) }); x.restore();
  };
}
