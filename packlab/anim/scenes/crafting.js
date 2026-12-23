// Template g: crafting grid slides up, items pop in one by one.
import { text, sprite, panel, at2, pop, curve, seg, rrect } from '../index.js';
const IN = ['gold_ingot', 'gold_ingot', 'gold_ingot', 'gold_ingot', 'apple', 'gold_ingot', 'gold_ingot', 'gold_ingot', 'gold_ingot'];
export default {
  title: 'Crafting', group: 'Nachgemacht', w: 1920, h: 1080, fps: 30, dur: 3.3, gap: .7, samples: 14, clear: true, shutter: .7, text: { title: 'Crafting' }, img: ['items/gold_ingot', 'items/apple', 'items/apple_golden'], geo: [],
  sound: [{ t: 0, syn: 'whoosh', dur: .35, vol: .7 }, ...IN.map((_, i) => ({ t: .42 + i * .1, id: 'random.pop', vol: .5, pitch: .85 + i * .06, seed: 1 })), { t: 1.52, id: 'random.levelup', vol: .45, pitch: 1.2 }, { t: 1.52, id: 'random.pop', vol: .9, pitch: .7 }, { t: 3.08, syn: 'whoosh', dur: .24, vol: .7 }],
  async make({ stage: st }) {
    const T = this.text; st.layer((x, t, W, H) => {
      const k = W / 400, y = curve(t, [0, 224, .033, 182, .067, 110, .1, 56, .133, 32, .167, 17, .2, 10, .24, 3.5, .3, 1, .4, 0, 3.07, 0, 3.13, 4, 3.18, 22, 3.23, 78, 3.27, 160, 3.3, 232]) * k; x.translate(0, y); x.fillStyle = '#c6c6c6'; x.fillRect(0, 0, W, H + 20); const s = 1.02 * k, cell = 38 * k, X = 84 * k, Y = 66 * k; text(x, T.title, X, 44 * k, 2 * s, { color: '#404040' });
      const slot = (a, b, n) => { x.fillStyle = '#373737'; x.fillRect(a, b, n, n); x.fillStyle = '#ffffff'; x.fillRect(a + 2 * s, b + 2 * s, n - 2 * s, n - 2 * s); x.fillStyle = '#8b8b8b'; x.fillRect(a + 2 * s, b + 2 * s, n - 4 * s, n - 4 * s); };
      const put = (name, n, cx, cy, size, a, over, dur) => at2(x, cx, cy, pop(a, dur, over), 0, c => { sprite(c, name, 0, 0, size); if (n) text(c, String(n), size * .56, size * .1, size / 16, { color: '#fff', shadow: '#3f3f3f', align: 'right' }); });
      IN.forEach((n, i) => { const a = X + (i % 3) * cell, b = Y + (i / 3 | 0) * cell; slot(a, b, cell + s); put(n, i + 1, a + cell / 2, b + cell / 2, 32 * k, t - .42 - i * .1, 1.1, .1); });
      const ax = 203 * k, ay = 114.5 * k; x.fillStyle = '#8b8b8b'; x.fillRect(ax, ay, 34 * k, 6 * k); for (let i = 0; i < 9; i++) x.fillRect(ax + (32 + i * 2) * k, ay + (-14 + i * 2 + 1) * k, 2.2 * k, (32 - i * 4) * k); const rx = 270 * k, ry = 87 * k, n = 62 * k; slot(rx, ry, n); put('apple_golden', 0, rx + n / 2, ry + n / 2, 46 * k, t - 1.52, 1.25, .17);
    });
    return () => Object.assign(st.post, { bloom: 0, vig: 0, tone: 0, grain: 0, sat: 1 });
  }
};
