// Template g: the crafting table slides up, items pop in one by one, everything drops out again.
// All numbers are pixels of a 1600 x 900 picture, times are those of the template (o = t + 1.6).
import { text, textWidth, draw, curve, at2, sprite } from '../index.js';

/** Picture from rows of characters; col gives the colour of each. */
const art = (col, rows) => draw(rows[0].length, rows.length, x => rows.forEach((r, j) => [...r].forEach((c, i) => { if (col[c]) { x.fillStyle = col[c]; x.fillRect(i, j, 1, 1); } })));
/** Pendant: a tilted square with a stone and a little hook. */
const pendant = (stone, C) => art({ a: C[0], b: C[1], c: C[2], s: stone[0], t: stone[1], u: stone[2] }, [
  '...........aa...', '..........abbaa.', '..........a.....', '.......aaab.....', '.....aabbbbc....', '...aabbccccbc...', '..abbcsstsscbc..', '..abcssttsusbc..', '...abcsssssubc..', '...abcssssubc...', '....abcsuubcc...', '....abccubcc....', '.....abccbc.....', '.....abbcc......', '......acc.......', '................']);
const PEN = () => [pendant(['#d11458', '#ff6aa0', '#8c0a3a'], ['#573a04', '#c79612', '#8d660a']), pendant(['#1e4fe0', '#5a9aff', '#10288a'], ['#141650', '#5563c8', '#1e2470'])];
/** Two arrow heads on a string. */
const LINK = () => art({ a: '#5c0f3c', b: '#b01c66', c: '#e0468c', g: '#c9c4cc', h: '#8e8894' }, [
  '.........aa.....', '........abbaaa..', '.....aa.abcbbba.', '.....abaabbaacb.', '......abbccbaa..', '.......aabbbbba.', '.......ghaacbaa.', '......gh..aba...', '..aa.gh....a....', '..abaabaa.......', '...abbcbba......', '.aaabbbbaa......', 'abcccabcba......', '.aabbaaabba.....', '...aba...aa.....', '....a...........']);
/** The big crossbow of the result, seen from the side. */
const BOW = () => draw(30, 25, x => {
  const line = (col, w, ...p) => { for (let i = 0; i + 3 < p.length; i += 2) { const n = Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) * 2); x.fillStyle = col; for (let k = 0; k <= n; k++) x.fillRect(Math.round(p[i] + (p[i + 2] - p[i]) * k / n - w / 2), Math.round(p[i + 1] + (p[i + 3] - p[i + 1]) * k / n - w / 2), w, w); } };
  line('#5a2230', 4, 6, 2, 3, 7, 4, 13); line('#8a3a34', 3, 4, 13, 8, 17, 13, 19, 15, 22); line('#b06048', 1, 5, 3, 3, 7, 5, 13, 9, 16); line('#d23cd0', 2, 6, 2, 9, 12, 15, 23);
  line('#2a2b36', 4, 5, 15, 27, 7); line('#4d5062', 2, 8, 13, 26, 6); for (let i = 0; i < 6; i++) line('#1a1b24', 1, 11 + i * 3, 11 - i, 13 + i * 3, 15 - i);
  line('#c631c4', 2, 4, 16, 10, 14); line('#e8702a', 2, 18, 8, 19, 8); line('#3a2028', 2, 20, 12, 21, 15);
});
export default {
  title: 'Crafting', group: 'Nachgemacht: Clips', w: 1920, h: 1080, fps: 30, dur: 3.3, gap: .7, samples: 24, clear: true, shutter: .65, text: { title: 'Crafting' }, img: ['items/diamond'], geo: [],
  sound: [{ t: 0, syn: 'whoosh', dur: .35, vol: .7 }, ...Array.from({ length: 9 }, (_, i) => ({ t: .27 + i * .118, id: 'random.pop', vol: .5, pitch: .85 + i * .06, seed: 1 })), { t: 1.43, id: 'random.levelup', vol: .45, pitch: 1.2 }, { t: 1.43, id: 'random.pop', vol: .9, pitch: .7 }, { t: 3.08, syn: 'whoosh', dur: .2, vol: .7 }],
  async make({ stage: st }) {
    const T = this.text, [red, blue] = PEN(), link = LINK(), bow = BOW(), D = 'items/diamond', IN = [D, red, D, blue, link, blue, D, red, D];
    st.layer((x, t) => {
      const o = t + 1.6, edge = curve(o, [1.6, 900, 1.633, 730, 1.667, 425, 1.7, 225, 1.733, 125, 1.767, 70, 1.8, 40, 1.833, 12, 1.87, 0, 4.7, 0, 4.733, 40, 4.767, 340, 4.8, 615, 4.833, 775, 4.868, 902]);
      const y = curve(o, [1.6, 900, 1.633, 690, 1.667, 455, 1.7, 300, 1.733, 197, 1.767, 150, 1.8, 117, 1.85, 66, 1.9, 27, 1.95, 10, 2.0, 3, 2.06, 0, 4.667, 0, 4.7, 25, 4.733, 72, 4.767, 292, 4.8, 608, 4.833, 810, 4.868, 905]);
      x.save(); x.scale(1.2, 1.2); x.fillStyle = '#c0c0c0'; x.fillRect(0, edge, 1600, 960); x.beginPath(); x.rect(0, edge, 1600, 960); x.clip(); x.translate(0, y); x.imageSmoothingEnabled = false;
      const s = Math.min(332 / textWidth(T.title), 9); x.save(); x.translate(330, 175); x.scale(s, 7.6); text(x, T.title, 0, 0, 1, { color: '#3f3f3f' }); x.restore();
      const slot = (X, Y, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(X, Y, w, h); x.fillStyle = '#373737'; x.beginPath(); for (const p of [[X, Y], [X + w, Y], [X + w - 8, Y + 8], [X + 8, Y + 8], [X + 8, Y + h - 8], [X, Y + h]]) x.lineTo(...p); x.fill(); x.fillStyle = '#807e80'; x.fillRect(X + 8, Y + 8, w - 16, h - 16); };
      const pop = a => curve(a, [0, .25, .033, .6, .067, .92, .1, 1.15, .14, 1.08, .18, 1]);
      // the arrow, pixel step by pixel step
      x.fillStyle = '#807e80'; x.fillRect(797, 446, 133, 31); for (let i = 0; i < 10; i++) x.fillRect(928 + i * 7.6, 390 + i * 7.3, 7.9, 143 - i * 14.6);
      IN.forEach((c, i) => {
        const X = 326 + (i % 3) * 152, Y = 262 + (i / 3 | 0) * 154; slot(X, Y, 151, 152); const a = o - 1.868 - i * .118; if (a < 0) return;
        at2(x, X + 76, Y + 76, pop(a), 0, g => { g.imageSmoothingEnabled = false; if (typeof c === 'string') sprite(g, c, 0, 0, 122); else g.drawImage(c, -60, -62, 118, 118); text(g, String(i + 1), 62, 17, 6.4, { color: '#ffffff', shadow: '#3f3f3f', align: 'right' }); });
      });
      slot(1070, 344, 240, 244); const a = o - 3.012; if (a >= 0) at2(x, 1190, 466, curve(a, [0, .3, .033, .65, .067, 1.02, .1, 1.14, .16, 1.04, .2, 1]), 0, g => { g.imageSmoothingEnabled = false; g.drawImage(bow, -112, -96, 222, 185); text(g, '64', 108, 38, 9.3, { color: '#ffffff', shadow: '#3f3f3f', align: 'right' }); });
      x.restore();
    });
    return () => Object.assign(st.post, { bloom: 0, tone: 0, sat: 1, vig: 0, grain: 0 });
  }
};
