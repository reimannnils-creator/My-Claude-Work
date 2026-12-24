// Long film 2, 39.93-44.05: the heads-up display slides over the blurred Creeper panel with a line of text; drops jump into the hotbar.
// Drawn flat; numbers are pixels of a 1600 x 900 picture as it rests at the end, times are film times (T = t + 39.93).
import { curve } from '../index.js';
import { hotbar, IN, PICK, HOTBAR_IMG } from '../parts/hotbar.js';

const T0 = 39.93;

export default {
  title: 'Hotbar füllt sich', group: 'Nachgemacht: Einstellungen', w: 1920, h: 1080, fps: 30, dur: 4.09, gap: .5, samples: 14, clear: true, shutter: .4, geo: [], text: { line: 'Wir können nur Mob drops einsammeln..' },
  img: HOTBAR_IMG,
  sound: [{ t: .05, syn: 'whoosh', dur: .25, vol: .5 }, { t: .1, id: 'random.toast', vol: .4 }, ...IN.flatMap(([at], i) => [{ t: PICK[i] - T0, id: 'random.click', vol: .35, pitch: 1.3 }, { t: at - T0, id: 'random.pop', vol: .6, pitch: .85 + i * .07 }]), { t: 3.75, id: 'random.levelup', vol: .4, pitch: 1.3 }, { t: 3.95, syn: 'whoosh', dur: .25, vol: .6 }],
  async make({ stage: st }) {
    const paint = hotbar(this.text.line);
    st.layer((x, t) => {
      // at the end the picture jumps towards us, into the next shot
      const T = t + T0, z = curve(T, [43.93, 1, 43.967, 1.02, 44.0, 1.12, 44.034, 1.5]);
      x.save(); x.translate(800, 453); x.scale(z, z); x.translate(-800, -453); paint(x, T); x.restore();
    }, { w: 1600 });
    return () => Object.assign(st.post, { bloom: .1, thr: .9, vig: 0, tone: 0, grain: 0, sat: 1 });
  }
};
