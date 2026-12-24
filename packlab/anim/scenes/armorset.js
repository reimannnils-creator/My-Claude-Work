// Template d: title plate, item column, a player that builds itself up, coloured card, wavy way out.
// Drawn flat; numbers are pixels of a 1600 x 900 picture, times are those of the template (o = t + .13).
import { text, textWidth, draw, rrect, at2, curve, seg, mix, hash, clamp, noise2 } from '../index.js';

const poly = (x, col, pts) => { x.fillStyle = col; x.beginPath(); for (const p of pts) x.lineTo(...p); x.closePath(); x.fill(); };
/** Box seen from above: front top left corner (X, Y), edge u to the near corner, height h, side edge d. C = [front, side, top]. */
function box(x, [X, Y], [ux, uy], h, [dx, dy], C) {
  const a = [X, Y], b = [X + ux, Y + uy], c = [b[0] + dx, b[1] + dy];
  poly(x, C[0], [a, b, [b[0], b[1] + h], [X, Y + h]]); poly(x, C[1], [b, c, [c[0], c[1] + h], [b[0], b[1] + h]]); poly(x, C[2], [a, [X + dx, Y + dy], c, b]);
}
/** Dark helmet with two purple eyes and a ragged rim. */
function helmet(x) {
  box(x, [105, 130], [215, 88], 228, [200, -100], ['#201f21', '#19181a', '#252426']);
  x.fillStyle = '#252426'; for (const [a, b] of [[140, 110], [190, 86], [250, 60], [356, 38], [418, 66], [476, 100], [122, 134], [236, 180]]) x.fillRect(a, b, 26, 20);
  x.fillStyle = '#19181a'; for (let i = 0; i < 7; i++) x.fillRect(516, 140 + i * 32, 16 + (i % 2) * 2, 17);
  for (let i = 0; i < 13; i++) { const k = i / 13, left = i < 7, X = left ? 110 + i * 30 : 325 + (i - 7) * 31, Y = left ? 352 + (X - 105) * .41 : 440 - (X - 320) * .5; x.fillStyle = left ? '#201f21' : '#19181a'; if (hash(i, 7) < .75) x.fillRect(X, Y - 2, 17, 13 + 10 * hash(i, 2) + k); }
  poly(x, '#d965da', [[118, 214], [152, 226], [152, 250], [186, 262], [186, 302], [118, 272]]);
  poly(x, '#7c127e', [[268, 290], [300, 300], [418, 232], [420, 262], [345, 308], [268, 318]]);
  poly(x, '#da6adb', [[243, 308], [272, 318], [272, 298], [344, 322], [344, 366], [318, 366], [243, 336]]);
  poly(x, '#a62aa8', [[300, 300], [380, 254], [380, 282], [344, 303], [344, 322]]);
  x.fillStyle = '#3a1340'; for (const [a, b, w, h] of [[466, 232, 16, 36], [486, 268, 14, 58], [466, 318, 14, 20], [142, 306, 18, 20], [404, 356, 16, 22]]) x.fillRect(a, b, w, h);
}
function body(x) {
  box(x, [66, 270], [96, 40], 228, [70, -36], ['#0c0512', '#080209', '#140a1a']); box(x, [103, 470], [52, 22], 130, [40, -20], ['#66463a', '#4c342b', '#66463a']); // far arm
  box(x, [168, 800], [188, 92], 182, [124, -68], ['#07010c', '#0b0311', '#120818']); // boots
  box(x, [170, 626], [188, 90], 188, [116, -62], ['#80447e', '#673066', '#80447e']); // legs, belt
  x.fillStyle = '#522c20'; for (const [a, b, w, h] of [[176, 726, 34, 40], [206, 718, 40, 82], [240, 748, 34, 40], [272, 766, 36, 44], [300, 758, 40, 86], [336, 796, 22, 44]]) x.fillRect(a, b, w, h);
  x.fillStyle = '#99589a'; for (const [a, b] of [[176, 648], [280, 706], [316, 728], [186, 778]]) x.fillRect(a, b, 30, 30);
  box(x, [150, 365], [210, 92], 244, [106, -56], ['#0a0310', '#07010c', '#150b1b']);
  x.fillStyle = '#0a0310'; for (const [a, b] of [[170, 600], [204, 628], [262, 652], [300, 680], [334, 670]]) x.fillRect(a, b, 34, 34);
  box(x, [362, 622], [80, 30], 122, [84, -46], ['#7b5443', '#63422f', '#8a6150']); box(x, [372, 432], [80, 32], 184, [114, -62], ['#0b0411', '#08020d', '#160c1c']); // near arm
}
const art = (C, rows) => draw(rows[0].length, rows.length, x => rows.forEach((r, j) => [...r].forEach((c, i) => { if (C[c]) { x.fillStyle = C[c]; x.fillRect(i, j, 1, 1); } })));
const ITEMS = () => [
  art({ a: '#12041c', b: '#1c0a28' }, ['..aaa....aaa..', '.aaaaa..aaaaa.', 'aaaaaaaaaaaaaa', 'aaaabbaabbaaaa', 'aaaaaaaaaaaaaa', 'aaaaaaaaaaaaaa', '..aaaaaaaaaa..', '..aaaaaaaaaa..', '..aaaaaaaaaa..', '..aaaaaaaaaa..', '..aaaaaaaaaa..', '..aaaaaaaaaa..', '...aaaaaaaa...']),
  art({ a: '#5a1360', b: '#e56ae0', c: '#b23ab4', d: '#5c3020', e: '#8a5436' }, ['aaaaaaaaaa', 'abbbbbbbba', 'abbbbbbbba', 'abbbccbbba', 'acca..acca', 'adda..adda', 'adea..aeda', 'adda..adda', 'acca..acca', 'abba..abba', 'abba..abba', 'acca..acca', 'aaaa..aaaa']),
  art({ a: '#0e0316', b: '#4a2418', c: '#6e3c24' }, ['...aaa..aaa...', '..aaaa..aaaa..', '..aaaa..aaaa..', '..aaaa..aaaa..', '..aaaa..aaaa..', '..aaaa..aaaa..', '..aaaa..aaaa..', '.bbbbb..bbbbb.', 'bbcccb..bcccbb', 'bbbbbb..bbbbbb', '..bbb....bbb..'])
];
export default {
  title: 'Rüstungs-Set', group: 'Nachgemacht: Clips', w: 1920, h: 1080, fps: 30, dur: 3.77, gap: .8, samples: 14, clear: true, shutter: .6, text: { a: 'Exclusive', b: 'Armor Set' }, img: [], geo: [],
  sound: [{ t: 0, syn: 'whoosh', dur: .5, vol: .5 }, ...[0, 1, 2, 3].map(i => ({ t: [.3, .17, .4, .53][i], id: 'random.pop', vol: .5, pitch: 1 + i * .1 })), { t: 1.04, syn: 'whoosh', dur: .3, vol: .35 }, { t: 1.2, id: 'armor.equip_netherite', vol: 1 }, { t: 1.38, id: 'armor.equip_diamond', vol: .8 }, { t: 1.4, syn: 'hit', vol: .4 }, { t: 1.5, syn: 'shine', vol: .3 }, { t: 3.0, syn: 'whoosh', dur: .7, vol: .6 }],
  async make({ stage: st }) {
    const T = this.text, [chest, legs, boots] = ITEMS();
    const cloth = draw(120, 140, (x, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = .93 + .07 * noise2(i * .09, j * .09, 3) + .05 * hash(i, j, 1) + ((i >> 3) + (j >> 3) & 1) * .025, e = Math.min(1, .86 + Math.min(i, j, w - i, h - j) * .03); x.fillStyle = `rgb(${250 * v * e},${45 * v * e},${236 * v * e})`; x.fillRect(i, j, 1, 1); } });
    const shade = (x, on, a = .5) => { x.shadowColor = on ? `rgba(0,0,0,${a})` : 'transparent'; x.shadowBlur = on ? 26 : 0; x.shadowOffsetY = on ? 6 : 0; };
    /** Sway while it stands, shrinking towards the foot on the way out. */
    const frame = (x, o, W) => {
      const k = W / 1600, s = curve(o, [3.0, 1, 3.15, .99, 3.3, .96, 3.45, .92, 3.55, .88, 3.65, .83, 3.73, .777, 3.77, .742, 3.8, .672, 3.83, .618, 3.865, .19]), b = curve(o, [3.0, 812, 3.15, 812, 3.3, 800, 3.45, 782, 3.55, 770, 3.65, 752, 3.73, 735, 3.77, 723, 3.8, 701, 3.83, 684, 3.865, 662]);
      x.scale(k, k); x.translate(809, b); x.scale(s, s); x.translate(-809, -812); x.translate(809, 450); x.rotate(Math.sin((o - 1.9) * 2.6) * .006 * seg(o, 1.7, 2.4)); x.translate(-809, -450 - curve(o, [1.0, -16, 1.2, -13, 1.53, -3, 1.8, 0]));
    };
    // magenta card and title
    st.layer((x, t, W) => {
      const o = t + .13; x.save(); frame(x, o, W);
      const ch = curve(o, [1.49, 0, 1.53, 53, 1.6, 355, 1.67, 455, 1.75, 513, 1.85, 545, 2.0, 551]); if (ch > 2) { x.save(); shade(x, 1); rrect(x, 566, 538 - ch / 2, 484, ch, Math.min(30, ch / 2)); x.fillStyle = '#e627d6'; x.fill(); shade(x, 0); x.clip(); x.imageSmoothingEnabled = true; x.drawImage(cloth, 566, 262, 484, 552); x.restore(); }
      const w = curve(o, [.13, 8, .17, 32, .2, 68, .23, 120, .27, 172, .3, 190, .34, 240, .37, 275, .4, 305, .5, 385, .6, 428, .7, 472, .8, 497, .9, 515, 1.0, 528, 1.2, 537]), h = curve(o, [.13, 130, .2, 130, .3, 160, .4, 168, .5, 175, .7, 182, 1.0, 190]), top = curve(o, [.13, 202, .2, 190, .3, 155, .4, 135, .5, 115, .6, 108, .8, 100, 1.0, 87, 1.4, 82, 2.4, 82]), cx = mix(814, 817, seg(o, 1.0, 1.6));
      x.save(); shade(x, 1); rrect(x, cx - w / 2, top, w, h, Math.min(26, w / 2)); x.fillStyle = '#272727'; x.fill(); shade(x, 0); x.clip(); for (let i = -11; i < 11; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) & 1 ? '#2e2e2e' : '#242424'; x.fillRect(cx + i * 26, top + j * 26, 26.5, 26.5); } x.restore();
      // letters write themselves from the left on a tilted line, the second line comes up later from below
      const grow = curve(o, [.4, 1.3, .6, 1.38, .8, 1.36, .9, 1.3, 1.0, 1.16, 1.1, 1.06, 1.2, 1]), mid = top + h / 2;
      [T.a, T.b].forEach((line, r) => {
        const sx = Math.min(7.4, 360 / textWidth(line)), sy = Math.min(6.5, sx * .9), n = textWidth(line); let X = 0;
        const tilt = curve(o, r ? [.5, .3, .57, .24, .63, .17, .73, .08, .87, .03, 1.0, 0] : [.37, .24, .5, .15, .57, .1, .63, .05, .73, 0]);
        [...line].forEach((c, i) => {
          const e = o - (r ? .42 : .31) - i * (r ? .024 : .022), u = seg(e, 0, .28, 'outCubic'), cw = textWidth(c), at = (X + cw / 2 - n / 2) * sx * grow, wave = Math.sin(i * .9 - o * 7) * 7 * (1 - seg(o, .5, 1.0, 'inOutSine')) * u;
          if (e > 0) { x.save(); x.globalAlpha = clamp(e / .14); x.translate(cx + 1 + at - 12 * (1 - u), mid + (r ? 32 : -41) * grow + (r ? 75 : 18) * (1 - u) + at * tilt + wave); x.rotate(tilt + wave * .008); x.scale(sx * grow, sy * grow); const L = -cw / 2; for (const d of [.9, .6, .3]) text(x, c, L + d, -3.5 + d, 1, { color: '#4c0c4c' }); text(x, c, L, -3.5, 1, { color: '#f23ff0' }); x.restore(); }
          X += cw + 1;
        });
      }); x.restore();
    }, { under: true });
    // item column, then the player in front of it
    st.layer((x, t, W) => {
      const o = t + .13; x.save(); frame(x, o, W);
      const bot = curve(o, [.15, 296, .2, 318, .3, 326, .4, 452, .5, 598, .6, 662, .7, 722, .8, 752, .9, 766, 1.0, 772, 1.2, 775]), y0 = curve(o, [.15, 290, .2, 302, .3, 280, .4, 250, .5, 247]), cw = curve(o, [.15, 90, .2, 150, .3, 172, .4, 200, .6, 210, .7, 214]), cx = curve(o, [.2, 812, 1.15, 813, 1.2, 817, 1.27, 829, 1.33, 862, 1.4, 893, 1.47, 902, 1.6, 906]);
      if (o > .17) {
        const h = bot - y0, L = cx - cw / 2; x.save(); shade(x, 1); x.fillStyle = '#0d0d0d'; rrect(x, L, y0, cw + 6, h, 10); x.fill(); shade(x, 0); x.restore();
        poly(x, '#f7f7f7', [[L + 5, y0 + 5], [L + cw - 5, y0 + 5], [L + cw - 5, bot - 5], [L + 5, bot - 5]]); if (h > 24) { x.fillStyle = '#5f5f5f'; x.fillRect(L + cw - 11, y0 + 9, 10, h - 14); x.fillRect(L + 9, bot - 14, cw - 10, 10); x.fillStyle = '#c5c5c5'; x.fillRect(L + 12, y0 + 12, cw - 24, h - 27); }
        x.save(); x.beginPath(); x.rect(L, y0, cw, Math.max(0, h - 16)); x.clip(); x.translate(cx - 906, 0); x.imageSmoothingEnabled = false;
        [0, 1, 2, 3].forEach(i => {
          const Y = 292 + i * 107.5; x.fillStyle = '#eeeeee'; x.fillRect(842, Y, 128, 107); x.fillStyle = '#4c4c4c'; x.fillRect(842, Y, 122, 101); x.fillStyle = '#828282'; x.fillRect(848, Y + 6, 116, 95);
          const e = o - [.4, .27, .47, .63][i], s = curve(e, [0, 0, .07, .7, .13, 1.14, .2, 1]); at2(x, 906, Y + 53 + (i === 1 ? 90 * (1 - seg(e, 0, .2, 'outCubic')) : 0), s, 0, c => { c.imageSmoothingEnabled = false; if (i === 0) { c.scale(.21, .21); c.translate(-312, -240); helmet(c); } else if (i === 1) c.drawImage(chest, -47, -43, 94, 87); else if (i === 2) c.drawImage(legs, -34, -43, 68, 87); else c.drawImage(boots, -47, -36, 94, 74); });
        }); x.restore();
      }
      // the player stands in place and is uncovered from the foot by a wavy edge
      const edge = curve(o, [1.29, 830, 1.33, 682, 1.37, 570, 1.4, 482, 1.43, 420, 1.47, 378, 1.5, 334, 1.53, 312, 1.57, 290, 1.62, 215]); if (o > 1.29) {
        x.save(); if (o < 1.62) { x.beginPath(); x.moveTo(400, 900); for (let X = 400; X <= 1040; X += 8) x.lineTo(X, edge + 18 * Math.cos((X - 718) / 240 * Math.PI * 2)); x.lineTo(1040, 900); x.clip(); }
        shade(x, 1, .55); x.translate(560, 240); x.scale(.5, .5); body(x); x.translate(0, 5 * Math.sin((o - 2) * 2.6) * seg(o, 2, 2.4)); helmet(x); x.restore();
      }
      x.restore();
    });
    // the wavy wipe that takes it all away from the top
    st.layer((x, t, W) => {
      const o = t + .13; if (o < 3.22) return; const k = W / 1600, base = curve(o, [3.22, 40, 3.3, 108, 3.45, 178, 3.55, 250, 3.65, 302, 3.73, 385, 3.77, 432, 3.8, 510, 3.83, 571, 3.865, 638]); x.fillStyle = '#000'; x.beginPath(); x.moveTo(0, 0);
      for (let i = 0; i <= 160; i++) { const a = i * 10, d = (a - 812) / 170; x.lineTo(a * k, (base + 9 * Math.sin(a * .028 + o * 9) - 24 * Math.exp(-d * d)) * k); } x.lineTo(W, 0); x.fill();
    }, { erase: true });
    return () => Object.assign(st.post, { bloom: 0, vig: 0, tone: 0, grain: 0, sat: 1 });
  }
};
