// Eigene SVG-Icons (24er-Raster). Linien-Icons nutzen currentColor; Währungen haben Verläufe
// (Definitionen einmalig in svgDefs()).
const S = (inner, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${inner}</svg>`;
const F = 'fill="currentColor" stroke="none"';

const P = {
  play: `<path d="M8 4.8v14.4l11.5-7.2z" ${F}/>`,
  back: '<path d="M15 4.5L7.5 12l7.5 7.5"/>',
  next: '<path d="M9 4.5l7.5 7.5L9 19.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  gear: '<circle cx="12" cy="12" r="3.1"/><circle cx="12" cy="12" r="6.6"/><path stroke-width="3" d="M12 2.2v2.6M12 19.2v2.6M2.2 12h2.6M19.2 12h2.6M5.1 5.1l1.8 1.8M17.1 17.1l1.8 1.8M5.1 18.9l1.8-1.8M17.1 6.9l1.8-1.8"/>',
  shop: '<path d="M4.8 8h14.4l-1.3 12.5H6.1z"/><path d="M8.8 10.5V6.8a3.2 3.2 0 0 1 6.4 0v3.7"/>',
  ball: '<circle cx="12" cy="12" r="8.6"/><path d="M4.2 10.2c4.6 2.2 11 2.2 15.6 0"/><path d="M8 4.8c-1.6 3.6-1.6 10.8 1.3 15.6" opacity=".55"/><circle cx="9" cy="8.3" r="1" fill="currentColor" stroke="none"/>',
  target: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.6"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8.5 14.5l2.2 2.2 4.6-4.6"/>',
  trophy: '<path d="M7.5 4h9v5.2a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6.2H4.5a3 3 0 0 0 3.2 4.1M16.5 6.2h3a3 3 0 0 1-3.2 4.1"/><path d="M12 13.7V17M8.2 20.5h7.6M9.6 17h4.8l.8 3.5H8.8z"/>',
  podium: '<path d="M3 20.5h18M4 20.5v-6h5v6M9 20.5v-10h6v10M15 20.5v-7.5h5v7.5"/><path d="M12 3.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" fill="currentColor" stroke-width="1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.3a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2 1-1.2 1.9v.5"/><circle cx="12" cy="17.2" r=".7" fill="currentColor"/>',
  pause: `<rect x="6" y="4.5" width="4.2" height="15" rx="1.4" ${F}/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" ${F}/>`,
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.4"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><path d="M12 14.5v2.2"/>',
  check: '<path d="M4.8 12.6l4.6 4.6L19.2 7.4"/>',
  star: `<path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" ${F}/>`,
  magnet: '<path d="M5.5 4h4v8a2.5 2.5 0 0 0 5 0V4h4v8a6.5 6.5 0 0 1-13 0z"/><path d="M5.5 8h4M14.5 8h4"/>',
  shield: '<path d="M12 2.8l7.6 3v5.6c0 4.7-3.2 8.1-7.6 9.8-4.4-1.7-7.6-5.1-7.6-9.8V5.8z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>',
  x2: '<path d="M3.5 8.5l6 7.5M9.5 8.5l-6 7.5"/><path d="M13.2 10a3.1 3.1 0 0 1 6.2 0c0 2.2-6.2 3.8-6.2 6.5h6.4"/>',
  dash: `<path d="M13.6 2.2L4.8 13.4h6.1l-1.6 8.4 8.9-11.4h-6.3z" ${F}/>`,
  bolt: '<path d="M13.6 2.2L4.8 13.4h6.1l-1.6 8.4 8.9-11.4h-6.3z"/>',
  rocket: '<path d="M12 2.4c3.6 2.6 5.2 6.8 4.1 11.8H7.9C6.8 9.2 8.4 5 12 2.4z"/><circle cx="12" cy="9" r="1.7"/><path d="M7.9 14.2l-3 3.6 3.6-.6M16.1 14.2l3 3.6-3.6-.6M10.2 17.5l1.8 3.8 1.8-3.8"/>',
  bot: '<rect x="5" y="8" width="14" height="10.5" rx="3.2"/><path d="M12 8V4.6"/><circle cx="12" cy="3.8" r="1.2"/><circle cx="9.3" cy="13" r="1.4" fill="currentColor"/><circle cx="14.7" cy="13" r="1.4" fill="currentColor"/><path d="M2.8 11.8v3.4M21.2 11.8v3.4"/>',
  jump: '<path d="M12 15.5V3.8M7.3 8.5L12 3.8l4.7 4.7"/><path d="M4.5 20.2h15"/>',
  shrink: '<path d="M12 3.5v8.8M7.6 7.9l4.4 4.4 4.4-4.4"/><circle cx="12" cy="18.2" r="2.4"/>',
  lane: '<path d="M8 5.5L2.8 12 8 18.5M16 5.5l5.2 6.5-5.2 6.5"/><path d="M12 4.5v15" stroke-dasharray="2.2 3"/>',
  homing: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4.4M12 17.6V22M2 12h4.4M17.6 12H22"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/>',
  trick: '<path d="M20 12a8 8 0 1 1-3-6.3"/><path d="M17.4 2.3l.4 4.3-4.3.4"/><circle cx="12" cy="12" r="2.4"/>',
  capsule: '<rect x="3.2" y="7.8" width="17.6" height="8.4" rx="4.2"/><path d="M12 7.8v8.4"/><path d="M6.2 11h2" opacity=".6"/>',
  noshard: '<path d="M12 2.5l5.8 7L12 21.5 6.2 9.5z"/><path d="M3.5 3.5l17 17"/>',
  loop: '<path d="M2.8 20h7.4c4.1 0 7-3 7-7a5 5 0 1 0-10 0c0 4 2.9 7 7 7h7"/>',
  spring: '<path d="M5.5 20.5h13M7 17.5h10L7 14.5h10L7 11.5h10L7 8.5h10"/><path d="M5.5 5.5h13"/>',
  speed: '<path d="M4 5.5l6.5 6.5L4 18.5M12 5.5l6.5 6.5-6.5 6.5"/>',
  combo: '<path d="M12 21.2c4 0 7-2.7 7-6.6 0-3.4-2.4-5.6-3.6-7.9-.6 2-1.6 3-2.8 3.4.4-3-1-6-3.6-7.4.3 3.2-1.4 5.4-3 7.3C4.7 11.6 5 13.2 5 14.6c0 3.9 3 6.6 7 6.6z"/>',
  boss: '<path d="M4.8 10.5a7.2 7.2 0 0 1 14.4 0v4.2l-2 1.6v3.9H6.8v-3.9l-2-1.6z"/><path d="M8.2 11.4l2.8 1.2M15.8 11.4L13 12.6"/><path d="M10.4 20.2v-2.4M13.6 20.2v-2.4"/>',
  zone: '<path d="M2.5 20.2l6-9 4 5.6 2.6-3.6 6.4 7z"/><path d="M15 12.4V3.6l4.2 1.9L15 7.4"/>',
  distance: '<path d="M5 21.2V3.4"/><path d="M5 4h11.2l-2.6 3.6 2.6 3.6H5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.9 3 2.9 15 0 18M12 3c-2.9 3-2.9 15 0 18"/>',
  crown: '<path d="M3.4 8l4.6 4 4-6.6 4 6.6 4.6-4-1.8 11H5.2z"/><path d="M5.6 21h12.8"/>',
  rank: '<path d="M5.5 12.5L12 7l6.5 5.5M5.5 19L12 13.5l6.5 5.5"/><path d="M8.5 4.5L12 2l3.5 2.5"/>',
  up: '<circle cx="12" cy="12" r="9"/><path d="M12 16.6V7.8M8 11.6l4-4 4 4"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3v6.8M12 14.2V21M3 12h6.8M14.2 12H21M5.6 5.6l4.8 4.8M13.6 13.6l4.8 4.8M18.4 5.6l-4.8 4.8M10.4 13.6l-4.8 4.8"/>',
  music: '<path d="M9 18V5.6l11-2.1V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  sound: '<path d="M3.8 9.4h3.6L12 5.4v13.2l-4.6-4H3.8z"/><path d="M15.6 9a4 4 0 0 1 0 6M18.2 6.4a7.6 7.6 0 0 1 0 11.2"/>',
  monitor: '<rect x="3" y="4.4" width="18" height="12.2" rx="2.2"/><path d="M9 20.6h6M12 16.6v4"/>',
  fullscreen: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  keyboard: '<rect x="2.4" y="6.2" width="19.2" height="11.6" rx="2.2"/><path stroke-width="2.4" d="M6.2 10h.01M9.4 10h.01M12.6 10h.01M15.8 10h.01M6.6 14h10.8"/>',
  mouse: '<rect x="6.4" y="2.8" width="11.2" height="18.4" rx="5.6"/><path d="M12 6.6v3.6"/>',
  touch: '<path d="M9 11.6V4.9a1.6 1.6 0 0 1 3.2 0v6M12.2 10.4V9a1.6 1.6 0 0 1 3.2 0v2M15.4 11V10a1.6 1.6 0 0 1 3.2 0v4.6c0 3.6-2.6 6.6-6.2 6.6-2 0-3.5-.8-4.7-2.4l-3-4.2a1.6 1.6 0 0 1 2.4-2.1L9 14.6"/>',
  gamepad: '<path d="M7 7.4h10a4.5 4.5 0 0 1 4.4 5.4l-.9 4.3a2.5 2.5 0 0 1-4.3 1.1L14 16h-4l-2.2 2.2a2.5 2.5 0 0 1-4.3-1.1l-.9-4.3A4.5 4.5 0 0 1 7 7.4z"/><path d="M7.6 10.4v3.2M6 12h3.2"/><circle cx="15.6" cy="10.8" r=".9" fill="currentColor"/><circle cx="17.6" cy="13" r=".9" fill="currentColor"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 3.8v4.7h4.7"/>',
  gift: '<rect x="3.4" y="8.6" width="17.2" height="4.2" rx="1"/><path d="M5 12.8v7.8h14v-7.8M12 8.6v12"/><path d="M12 8.6C10.5 5 6 4.6 6 7.1S9.5 8.6 12 8.6zM12 8.6c1.5-3.6 6-4 6-1.5S14.5 8.6 12 8.6z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.4 2.1"/>',
  chart: '<path d="M4 20.5V11M10 20.5V4.5M16 20.5v-7M21.5 20.5h-19"/>',
  sparkle: '<path d="M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8z"/><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  shake: '<rect x="6" y="6.5" width="12" height="11" rx="2"/><path d="M2.6 9v6M21.4 9v6"/>',
  motion: '<path d="M2.8 12h4l2.2-5.5 4.4 11 2.2-5.5h5.6"/>',
  swap: '<path d="M4 8.2h14l-3.6-3.6M20 15.8H6l3.6 3.6"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r=".8" fill="currentColor"/>',
  arrowLeft: '<path d="M19.5 12h-15M10.5 5.5L4 12l6.5 6.5"/>',
  arrowRight: '<path d="M4.5 12h15M13.5 5.5L20 12l-6.5 6.5"/>',
  arrowUp: '<path d="M12 19.5v-15M5.5 10.5L12 4l6.5 6.5"/>',
  arrowDown: '<path d="M12 4.5v15M5.5 13.5L12 20l6.5-6.5"/>',
  heart: '<path d="M12 20.5s-8-4.6-8-10.4A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 8 2.9c0 5.8-8 10.4-8 10.4z"/>',
  revive: '<path d="M12 20.5s-8-4.6-8-10.4A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 8 2.9c0 5.8-8 10.4-8 10.4z"/><path d="M12 10.5v6M9 13.5h6"/>',
  warn: '<path d="M12 3.2l9.6 16.6H2.4z"/><path d="M12 9.6v4.6"/><circle cx="12" cy="17" r=".8" fill="currentColor"/>',
};

const SHARD = '<svg viewBox="0 0 24 24" class="gem"><path d="M12 1.4l7.2 8.2L12 22.6 4.8 9.6z" fill="url(#ddg-shard)" stroke="#0a1a4f" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 1.4L9.5 9.6 12 22.6l2.5-13z" fill="#fff" opacity=".38"/><path d="M4.8 9.6h14.4" stroke="#fff" stroke-opacity=".6" stroke-width=".9"/><path d="M7.4 7.6l1.7-1.9" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".9"/></svg>';
const PRISM = '<svg viewBox="0 0 24 24" class="gem"><path d="M12 2L22 19.8H2z" fill="url(#ddg-prism)" stroke="#2a0b4f" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 2L9 19.8h6z" fill="#fff" opacity=".34"/><path d="M11.2 6.6L6.4 15.6" stroke="#fff" stroke-opacity=".8" stroke-width="1.1" stroke-linecap="round"/></svg>';

export function iconSVG(name) {
  if (name === 'shard' || name === 'shards') return SHARD;
  if (name === 'prism' || name === 'prisms') return PRISM;
  return S(P[name] || P.info);
}

const tpl = document.createElement('template');
export function icon(name, cls = '') {
  tpl.innerHTML = iconSVG(name);
  const el = tpl.content.firstElementChild;
  el.classList.add('ico');
  if (cls) for (const c of cls.split(' ')) if (c) el.classList.add(c);
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/** Globale Verläufe für Icons (einmal ins DOM). */
export function svgDefs() {
  tpl.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="ddg-shard" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#eafdff"/><stop offset=".32" stop-color="#5ee9ff"/><stop offset=".72" stop-color="#2a8bff"/><stop offset="1" stop-color="#3c33d6"/></linearGradient>
  <linearGradient id="ddg-prism" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6ad5"/><stop offset=".28" stop-color="#b86bff"/><stop offset=".52" stop-color="#5ec8ff"/><stop offset=".76" stop-color="#7dffb2"/><stop offset="1" stop-color="#ffe86b"/></linearGradient>
  <linearGradient id="ddg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6b0"/><stop offset=".45" stop-color="#ffc531"/><stop offset="1" stop-color="#ff7a1a"/></linearGradient>
  </defs></svg>`;
  return tpl.content.firstElementChild;
}
