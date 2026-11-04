// Glücksrad als SVG mit Dreh-Animation (Abbremsen, Tick-Sounds, Zeiger-Wippen).
import { iconSVG } from './icons.js';
import { WHEEL } from '../meta/daily.js';

const N = WHEEL.length;
const SEG = 360 / N;
const pt = (a, r) => [Math.sin((a * Math.PI) / 180) * r, -Math.cos((a * Math.PI) / 180) * r];

export function createWheel(ui) {
  const segs = WHEEL.map((w, i) => {
    const a0 = i * SEG - SEG / 2, a1 = i * SEG + SEG / 2;
    const [x0, y0] = pt(a0, 100), [x1, y1] = pt(a1, 100);
    const label = w.label;
    const ic = iconSVG(w.icon).replace('<svg ', `<svg x="-13" y="-84" width="26" height="26" class="wh-ic" `);
    return `<g class="wh-seg${w.jackpot ? ' jackpot' : ''}">
      <path d="M0 0 L${x0.toFixed(2)} ${y0.toFixed(2)} A100 100 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z" fill="${w.color}"/>
      <path d="M0 0 L${x0.toFixed(2)} ${y0.toFixed(2)} A100 100 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z" fill="url(#wh-shade)"/>
      <g transform="rotate(${i * SEG})">${ic}<text y="-40" text-anchor="middle" class="wh-t${label.length > 3 ? ' sm' : ''}">${label}</text>${w.jackpot ? '<text y="-26" text-anchor="middle" class="wh-jp">JACKPOT</text>' : ''}</g>
    </g>`;
  }).join('');
  const bulbs = Array.from({ length: N * 2 }, (_, i) => { const [x, y] = pt(i * (SEG / 2), 104); return `<circle class="wh-bulb b${i % 2}" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="2.6"/>`; }).join('');
  const sep = WHEEL.map((_, i) => { const [x, y] = pt(i * SEG - SEG / 2, 100); return `<line x1="0" y1="0" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}"/>`; }).join('');

  const el = document.createElement('div');
  el.className = 'wheel';
  el.innerHTML = `<svg viewBox="-118 -122 236 240" class="wheel-svg">
    <defs>
      <radialGradient id="wh-shade" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
        <stop offset=".25" stop-color="#fff" stop-opacity=".22"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/>
      </radialGradient>
      <linearGradient id="wh-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a6"/><stop offset=".5" stop-color="#ffb21f"/><stop offset="1" stop-color="#c25a00"/></linearGradient>
      <radialGradient id="wh-hub" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffc531"/><stop offset="1" stop-color="#d06a00"/></radialGradient>
    </defs>
    <circle r="113" fill="#0a0f33" opacity=".75"/>
    <circle r="106" fill="none" stroke="url(#wh-rim)" stroke-width="10"/>
    <g class="wh-rot">${segs}<g class="wh-sep" stroke="#0b1240" stroke-opacity=".55" stroke-width="1.6">${sep}</g></g>
    <g class="wh-bulbs">${bulbs}</g>
    <circle r="21" fill="url(#wh-hub)" stroke="#5a2600" stroke-width="3"/>
    <path d="M0 -11 l3.2 6.6 7.3 1 -5.3 5.1 1.3 7.2L0 5.5l-6.5 3.4 1.3-7.2-5.3-5.1 7.3-1z" fill="#fff" opacity=".95"/>
    <g class="wh-pointer"><path d="M0 -94 L-12 -121 L12 -121 Z" fill="url(#wh-rim)" stroke="#5a2600" stroke-width="2.5" stroke-linejoin="round"/><circle cx="0" cy="-114" r="3.4" fill="#fff"/></g>
  </svg>`;
  const rot = el.querySelector('.wh-rot');
  const pointer = el.querySelector('.wh-pointer');
  let angle = 0;
  let spinning = false;

  const setAngle = (a) => { angle = a; rot.setAttribute('transform', `rotate(${a.toFixed(3)})`); };
  setAngle(-SEG * 0.5 + 360 * 0); // leicht versetzt -> sieht "lebendig" aus

  return {
    el,
    get spinning() { return spinning; },
    /** Dreht zum Feld index. Ruft onDone nach dem Stillstand. */
    spin(index, onDone, reduced = false) {
      if (spinning) return;
      spinning = true;
      el.classList.add('spinning');
      const jitter = (Math.random() - 0.5) * SEG * 0.6;
      const start = angle;
      const base = start - (((start % 360) + 360) % 360);
      const turns = reduced ? 2 : 6;
      const target = base + turns * 360 + ((360 - index * SEG) % 360) + jitter;
      const dur = reduced ? 1600 : 5200;
      const t0 = performance.now();
      let lastTick = Math.floor((start + SEG / 2) / SEG);
      const ease = (t) => 1 - Math.pow(1 - t, 4);
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const a = start + (target - start) * ease(t);
        setAngle(a);
        const tick = Math.floor((a + SEG / 2) / SEG);
        if (tick !== lastTick) {
          lastTick = tick;
          const speed = 1 - t;
          ui.sfx('wheelTick', { pitch: 0.85 + speed * 0.5, volume: 0.5 + speed * 0.5 });
          pointer.classList.remove('flick'); void pointer.getBoundingClientRect(); pointer.classList.add('flick');
        }
        if (t < 1) requestAnimationFrame(step);
        else { spinning = false; el.classList.remove('spinning'); onDone && onDone(); }
      };
      requestAnimationFrame(step);
    },
  };
}
