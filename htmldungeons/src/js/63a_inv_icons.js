// Inventar/Händler: Vektor-Symbole (Inline-SVG, ohne Namensraum-Attribute) und gemalte Wappen für Kopfbereiche.
// invIcon(name, cls) → SVG-Text; Farbe über CSS (currentColor), helle/dunkle Zweittöne als Deckkraft-Ebenen.

const INV_ICONS = {
  heart: '<path d="M12 20.8C6.6 17.3 2.6 13.9 2.6 9.3 2.6 6.4 4.8 4.2 7.6 4.2c1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5 2.2 5 5.1 0 4.6-4 8-9.4 11.5z"/><path fill="#fff" opacity=".38" d="M7.4 6.3c-1.7 0-3 1.4-3 3.1 0 .6.1 1.1.3 1.6.5-2 1.9-3.6 3.8-4.3-.4-.3-.7-.4-1.1-.4z"/>',
  shield: '<path d="M12 2.2l8.2 3.1v6.2c0 5-3.4 8.8-8.2 10.4-4.8-1.6-8.2-5.4-8.2-10.4V5.3z"/><path fill="#fff" opacity=".3" d="M12 4.4v15.5c3.4-1.4 6-4.4 6-8.4V6.8z"/><path fill="#000" opacity=".25" d="M11.2 7h1.6v10h-1.6zM8 11h8v1.6H8z"/>',
  sword: '<g transform="rotate(45 12 12)"><path d="M12 1.4l1.6 2.1v10.9h-3.2V3.5z"/><path fill="#fff" opacity=".4" d="M12 1.4l-1.6 2.1v10.9H12z"/><rect x="7.4" y="14.4" width="9.2" height="2.1" rx="1"/><rect x="11.1" y="16.5" width="1.8" height="4.1"/><circle cx="12" cy="21.5" r="1.35"/></g>',
  bow: '<path fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" d="M7 2.8c5.6 2.4 8.6 5.8 8.6 9.2S12.6 18.8 7 21.2"/><path fill="none" stroke="currentColor" stroke-width="1" opacity=".75" d="M7 2.8v18.4"/><path d="M2.6 11.3h15.4v1.4H2.6z"/><path d="M21.6 12l-4.6 2.7V9.3z"/><path opacity=".75" d="M1.6 9.6l2.3 2.4-2.3 2.4h2.3l2.3-2.4-2.3-2.4z"/>',
  crit: '<path d="M12 1.8l2.3 7.9 7.9 2.3-7.9 2.3L12 22.2l-2.3-7.9L1.8 12l7.9-2.3z"/><circle cx="12" cy="12" r="2.3" fill="#fff" opacity=".55"/>',
  speed: '<path d="M8.5 3.4h5.1v8.4l5.3 3c1.4.8 2.2 1.9 2.2 3.4v1.4H6.2v-3.9l2.3-1.4z"/><path fill="#fff" opacity=".3" d="M8.5 3.4h5.1v2H8.5z"/><path opacity=".55" d="M1.6 7.4h5.3v1.7H1.6zM2.8 10.6h4.1v1.7H2.8zM4 13.8h2.9v1.7H4z"/>',
  drop: '<path d="M12 2.2c3.6 4.7 6.8 8.5 6.8 12a6.8 6.8 0 0 1-13.6 0c0-3.5 3.2-7.3 6.8-12z"/><path fill="#fff" opacity=".45" d="M8.8 13.6c0 1.9 1.1 3.4 2.7 4.1-.4-2 .2-4.1 1.5-6.2-2 .2-4.2.6-4.2 2.1z"/>',
  arrows: '<g transform="rotate(45 12 12)"><path d="M9.2 4.2h1.3v14.6H9.2zM13.5 4.2h1.3v14.6h-1.3z"/><path d="M9.85 1.2l2.3 3.6H7.55zM14.15 1.2l2.3 3.6h-4.6z"/><path opacity=".7" d="M7.9 18.2l1.95 2 1.95-2v3.2l-1.95-1.4-1.95 1.4zM12.2 18.2l1.95 2 1.95-2v3.2l-1.95-1.4-1.95 1.4z"/></g>',
  hourglass: '<path d="M5.5 2h13v2.2h-1.3c-.2 3.3-2.5 5.2-3.8 7.8 1.3 2.6 3.6 4.5 3.8 7.8h1.3V22h-13v-2.2h1.3c.2-3.3 2.5-5.2 3.8-7.8C9.3 9.4 7 7.5 6.8 4.2H5.5z"/><path fill="#fff" opacity=".4" d="M9 6h6c-.6 1.6-1.8 2.8-3 4.3C10.8 8.8 9.6 7.6 9 6zM8.6 19.6c.4-1.8 1.9-3 3.4-4.4 1.5 1.4 3 2.6 3.4 4.4z"/>',
  coin: '<circle cx="12" cy="12" r="9.6"/><circle cx="12" cy="12" r="7" fill="#000" opacity=".2"/><path fill="#fff" opacity=".6" d="M12 6.8l3.4 5.2-3.4 5.2L8.6 12z"/><path fill="#fff" opacity=".3" d="M6 7.5A7.8 7.8 0 0 1 12 4.3v1.4A6.4 6.4 0 0 0 7 8.2z"/>',
  shard: '<path d="M12 1.5l5.6 7.2L12 22.5 6.4 8.7z"/><path fill="#fff" opacity=".5" d="M12 1.5L6.4 8.7H12z"/><path fill="#000" opacity=".22" d="M12 8.7h5.6L12 22.5z"/>',
  rune: '<circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 4.3l1.7 5.1 5.4.1-4.3 3.2 1.6 5.2L12 14.8l-4.4 3.1 1.6-5.2-4.3-3.2 5.4-.1z"/>',
  lock: '<path fill="none" stroke="currentColor" stroke-width="2.4" d="M8 11V7.6a4 4 0 0 1 8 0V11"/><rect x="4.8" y="10.4" width="14.4" height="11" rx="2.2"/><path fill="#000" opacity=".45" d="M12 13.4a1.8 1.8 0 0 0-.8 3.4l-.5 2.5h2.6l-.5-2.5a1.8 1.8 0 0 0-.8-3.4z"/>',
  unlock: '<path fill="none" stroke="currentColor" stroke-width="2.4" d="M8 11V7.6a4 4 0 0 1 7.7-1.6"/><rect x="4.8" y="10.4" width="14.4" height="11" rx="2.2"/><path fill="#000" opacity=".45" d="M12 13.4a1.8 1.8 0 0 0-.8 3.4l-.5 2.5h2.6l-.5-2.5a1.8 1.8 0 0 0-.8-3.4z"/>',
  hammer: '<g transform="rotate(-38 12 12)"><rect x="5.4" y="2.6" width="13.2" height="6.4" rx="1.4"/><rect x="10.8" y="9" width="2.4" height="13.2" rx="1.1"/><rect x="5.4" y="2.6" width="3.2" height="6.4" rx="1" fill="#fff" opacity=".35"/></g>',
  check: '<path fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.8l4.8 4.8L19.8 7"/>',
  takeoff: '<path d="M11 3h2v9.2l3.2-3.2 1.4 1.4L12 16 6.4 10.4l1.4-1.4 3.2 3.2z"/><path d="M4 15h2v4h12v-4h2v6H4z"/>',
  eye: '<path d="M12 5C6.5 5 2.7 9.6 1.5 12c1.2 2.4 5 7 10.5 7s9.3-4.6 10.5-7C21.3 9.6 17.5 5 12 5z"/><circle cx="12" cy="12" r="4.1" fill="#000" opacity=".5"/><circle cx="12" cy="12" r="1.8" fill="#fff" opacity=".85"/>',
  helmet: '<path d="M3.5 16.5C3.5 10 7.2 5 12 5s8.5 5 8.5 11.5V19h-5.6v-4.6H9.1V19H3.5z"/><path opacity=".8" d="M11 1.8h2v5h-2z"/><path fill="#000" opacity=".3" d="M9.1 14.4h5.8V19H9.1z"/><path fill="#fff" opacity=".3" d="M5.6 13.5c.4-3.6 2.4-6.3 5.1-6.9-1.6 1.6-2.6 4-2.8 6.9z"/>',
  chestplate: '<path d="M7 3l2.5 1.6h5L17 3l4 2.4-1.6 5.2-1.6-.6V21H6.2V10l-1.6.6L3 5.4z"/><path fill="#000" opacity=".3" d="M11.3 6h1.4v15h-1.4z"/><path fill="#fff" opacity=".3" d="M7.8 10h3v3.4h-3z"/>',
  pants: '<path d="M5.5 3h13l1.2 18h-5.2L12 9.5 9.5 21H4.3z"/><path fill="#000" opacity=".3" d="M5.5 3h13v2.2h-13z"/>',
  boot: '<path d="M7 2.8h6.2v9.4l5.6 3.4c1.5.9 2.4 2 2.4 3.6v1.6H4.8v-4.2L7 15.2z"/><path fill="#000" opacity=".28" d="M4.8 19h16.4v1.8H4.8z"/><path fill="#fff" opacity=".3" d="M7 2.8h6.2v2H7z"/>',
  orb: '<circle cx="12" cy="9.5" r="6.6"/><circle cx="9.8" cy="7.4" r="2.1" fill="#fff" opacity=".55"/><path opacity=".85" d="M7 19.6c1-2.4 2.8-3.6 5-3.6s4 1.2 5 3.6v1.6H7z"/>',
  amulet: '<path fill="none" stroke="currentColor" stroke-width="1.6" d="M5 2.5l7 8 7-8"/><path d="M12 9.5l5 5.6-5 7.1-5-7.1z"/><path fill="#fff" opacity=".45" d="M12 9.5L7 15.1h5z"/>',
  book: '<path d="M3 4.6c2.9-1.3 6.1-1.2 9 .6 2.9-1.8 6.1-1.9 9-.6v15c-2.9-1.3-6.1-1.2-9 .6-2.9-1.8-6.1-1.9-9-.6z"/><path fill="#000" opacity=".3" d="M11.4 5.2h1.2v15.4h-1.2z"/><path fill="#fff" opacity=".45" d="M7 9.4l1.8-1.1 1.8 1.1-1.8 1.1zM15.2 11.8l1.8-1.1 1.8 1.1-1.8 1.1z"/>',
  grid: '<rect x="3" y="3" width="8" height="8" rx="1.6"/><rect x="13" y="3" width="8" height="8" rx="1.6" opacity=".72"/><rect x="3" y="13" width="8" height="8" rx="1.6" opacity=".72"/><rect x="13" y="13" width="8" height="8" rx="1.6"/>',
  sort: '<path d="M3 5h18v2.4H3zM3 10.8h13v2.4H3zM3 16.6h8v2.4H3z"/>',
  sparkle: '<path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z"/><path opacity=".7" d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  chest: '<path d="M3 10h18v10.5H3z"/><path opacity=".8" d="M3 10c0-3.6 2.5-6 6-6h6c3.5 0 6 2.4 6 6z"/><path fill="#000" opacity=".35" d="M3 11.4h18v1.6H3zM6.5 4.6h1.4v15.9H6.5zM16.1 4.6h1.4v15.9h-1.4z"/><rect x="10.2" y="10.4" width="3.6" height="4.6" rx=".8" fill="#fff" opacity=".7"/>',
  anvil: '<path d="M2.5 6.5h13.2c.4 2.3 2.6 3.6 5.8 3.6v2.1c-2.9 0-4.6 1.2-5.6 3.3H8.4c-.9-2.2-2.7-3.4-5.9-3.9z"/><path opacity=".85" d="M8.2 15.5h7.6l1.7 4.6H6.5z"/><path fill="#fff" opacity=".38" d="M2.5 6.5h13.2v1.5H2.5z"/>',
  bag: '<path d="M9 3h6l-1.6 3.2c3.9 1.6 6.6 5.4 6.6 9.2 0 3.6-3.2 5.6-8 5.6s-8-2-8-5.6c0-3.8 2.7-7.6 6.6-9.2z"/><path fill="#000" opacity=".35" d="M9.4 6.4h5.2v1.4H9.4z"/><path fill="#fff" opacity=".55" d="M12 10.2l2.5 3.7-2.5 3.7-2.5-3.7z"/>',
  scroll: '<path d="M6 3h11.5C18.9 3 20 4.1 20 5.5S18.9 8 17.5 8H17v11.5c0 1.4-1.1 2.5-2.5 2.5H5c-1.4 0-2.5-1.1-2.5-2.5S3.6 17 5 17h1V3z"/><path fill="#000" opacity=".3" d="M8.4 8h6v1.3h-6zM8.4 11h6v1.3h-6zM8.4 14h4.2v1.3H8.4z"/><path fill="#fff" opacity=".3" d="M15.5 3h2c1.4 0 2.5 1.1 2.5 2.5h-2c0-1.4-1.1-2.5-2.5-2.5z"/>',
  backpack: '<path d="M9 2.4h6v2.3H9z"/><path d="M6.5 5.2h11c1.7 0 3 1.3 3 3V20c0 .9-.7 1.6-1.6 1.6H5.1c-.9 0-1.6-.7-1.6-1.6V8.2c0-1.7 1.3-3 3-3z"/><path fill="#000" opacity=".3" d="M7 12.5h10v6H7z"/><rect x="10.6" y="11.4" width="2.8" height="3.2" rx=".8" fill="#fff" opacity=".65"/>',
  runes: '<circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="currentColor" stroke-width="1" opacity=".6"/><path d="M12 3.4l1.1 4.2h-2.2zM12 20.6l-1.1-4.2h2.2zM3.4 12l4.2-1.1v2.2zM20.6 12l-4.2 1.1v-2.2z"/><path d="M12 8.2l2.6 3.8-2.6 3.8-2.6-3.8z"/>',
  close: '<path d="M5.6 4.2L12 10.6l6.4-6.4 1.4 1.4-6.4 6.4 6.4 6.4-1.4 1.4-6.4-6.4-6.4 6.4-1.4-1.4 6.4-6.4-6.4-6.4z"/>',
  rotate: '<path d="M12 4a8 8 0 1 1-7.6 5.5l2 .7A5.9 5.9 0 1 0 12 6.1V9L7.8 5 12 1z"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><g fill="#000" opacity=".5"><circle cx="8" cy="8" r="1.7"/><circle cx="16" cy="8" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="8" cy="16" r="1.7"/><circle cx="16" cy="16" r="1.7"/></g>',
  up: '<path d="M12 2.5l7.5 8h-4.6V21H9.1V10.5H4.5z"/><path fill="#fff" opacity=".35" d="M12 2.5l-7.5 8h4.6z"/>',
  swap: '<path d="M4 8h12.5V5L21 9.5 16.5 14v-3H4zM20 16H7.5v3L3 14.5 7.5 10v3H20z"/>',
  star: '<path d="M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.4l-6.1 3.4 1.4-6.8-5.1-4.7 6.9-.8z"/><path fill="#fff" opacity=".35" d="M12 2.2l-2.9 6.3-6.9.8 5.1 4.7L12 12z"/>',
  flame: '<path d="M12 2c1 3.3 5.8 5.8 5.8 11.3A5.8 5.8 0 0 1 6.2 13.3c0-2.6 1.3-4.4 2.8-5.6-.1 1.7.5 3 1.7 3.7C10.4 8.2 11 4.9 12 2z"/><path fill="#fff" opacity=".45" d="M12 12.5c1.6 1.4 2.6 2.6 2.6 4.1a2.6 2.6 0 0 1-5.2 0c0-1.5 1-2.7 2.6-4.1z"/>',
  wing: '<path d="M2.5 14c3.8-7.8 10-10.6 19-10.5-1.7 1.5-2.6 3.1-3 5-1.9-.1-3.5.3-5 1.3 1.4.1 2.6.4 3.6 1-2.6 1.6-5.4 2.5-8.5 2.6l2.2 1.4c-3 .7-5.7.5-8.3-.8z"/>',
  potion: '<path d="M9.4 2.5h5.2v2h-.9v3.9c3 1.1 5.1 3.9 5.1 7.2a7 7 0 0 1-14 0c0-3.3 2.1-6.1 5.1-7.2V4.5h-.5z"/><path fill="#fff" opacity=".35" d="M6.6 15c.1-2 1.4-3.8 3.2-4.6-.8 1.3-1.2 2.9-1.1 4.6z"/>',
  skull: '<path d="M12 2.6c4.9 0 8.4 3.4 8.4 7.9 0 2.6-1.3 4.6-3.2 5.8V20c0 .9-.7 1.5-1.5 1.5H8.3c-.8 0-1.5-.6-1.5-1.5v-3.7c-1.9-1.2-3.2-3.2-3.2-5.8 0-4.5 3.5-7.9 8.4-7.9z"/><g fill="#000" opacity=".55"><circle cx="8.6" cy="11" r="2.1"/><circle cx="15.4" cy="11" r="2.1"/><path d="M12 13.6l1.2 2.4h-2.4z"/></g>',
  map: '<path d="M2.5 5.5l6-2.5 7 2.5 6-2.5v15.5l-6 2.5-7-2.5-6 2.5z"/><path fill="#000" opacity=".28" d="M8.5 3v15.5l7 2.5V5.5z"/>',
  quest: '<path d="M12 2.4a9.6 9.6 0 1 0 0 19.2 9.6 9.6 0 0 0 0-19.2z"/><path fill="#000" opacity=".55" d="M10.8 6.2h2.4l-.4 8h-1.6zM12 15.6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/>',
  xp: '<path d="M12 2l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 15.4l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/><path fill="#fff" opacity=".4" d="M12 6.4l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.4z"/>',
  info: '<circle cx="12" cy="12" r="9.6"/><path fill="#000" opacity=".55" d="M10.8 10.4h2.4v7.4h-2.4zM12 5.6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/>',
};
function invIcon(name, cls = '') { return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${INV_ICONS[name] || INV_ICONS.info}</svg>`; }

// Gemaltes Rundwappen (Canvas → Datenbild) für Händler-Köpfe: Goldring, farbiger Grund, Symbol, Glanz.
const INV_CREST_CACHE = {};
function invCrest(kind, col) {
  const key = kind + col; if (INV_CREST_CACHE[key]) return INV_CREST_CACHE[key];
  const S = 160, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), m = S / 2, base = hexRGB(col);
  const css = (k, a = 1) => rgbCss([base[0] * k, base[1] * k, base[2] * k], a);
  // Strahlenkranz
  g.save(); g.translate(m, m);
  for (let i = 0; i < 24; i++) { g.rotate(TAU / 24); g.fillStyle = i % 2 ? '#8a6324' : '#c9963c'; g.beginPath(); g.moveTo(-7, -60); g.lineTo(0, -78); g.lineTo(7, -60); g.closePath(); g.fill(); }
  g.restore();
  // Goldring
  const rg = g.createLinearGradient(0, 10, 0, S - 10); rg.addColorStop(0, '#fff2b8'); rg.addColorStop(0.35, '#e0b04a'); rg.addColorStop(0.7, '#9a6a22'); rg.addColorStop(1, '#f0cf78');
  g.fillStyle = rg; g.beginPath(); g.arc(m, m, 62, 0, TAU); g.fill();
  g.fillStyle = '#3a2610'; g.beginPath(); g.arc(m, m, 55, 0, TAU); g.fill();
  // farbiger Grund mit Verlauf
  const bg = g.createRadialGradient(m - 14, m - 18, 6, m, m, 54); bg.addColorStop(0, css(1.45)); bg.addColorStop(0.6, css(0.8)); bg.addColorStop(1, css(0.35));
  g.fillStyle = bg; g.beginPath(); g.arc(m, m, 52, 0, TAU); g.fill();
  // Nieten
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(m + Math.cos(a) * 58.5, m + Math.sin(a) * 58.5, 2.2, 0, TAU); g.fill(); }
  // Symbol (aus den Vektorpfaden, dunkler Schatten + helle Füllung)
  const paths = INV_CREST_PATHS[kind] || INV_CREST_PATHS.chest;
  const draw = (fill, dx, dy, sc) => { g.save(); g.translate(m - 12 * sc + dx, m - 12 * sc + dy); g.scale(sc, sc); g.fillStyle = fill; for (const d of paths) g.fill(new Path2D(d)); g.restore(); };
  draw('#0008', 2, 4, 3.6); draw('#fff4d6', 0, 0, 3.6);
  // Glanz
  const gl = g.createLinearGradient(0, m - 52, 0, m); gl.addColorStop(0, '#ffffff55'); gl.addColorStop(1, '#ffffff00');
  g.fillStyle = gl; g.beginPath(); g.ellipse(m, m - 22, 42, 26, 0, Math.PI, TAU); g.fill();
  return (INV_CREST_CACHE[key] = c.toDataURL());
}
const INV_CREST_PATHS = {
  anvil: ['M2.5 6.5h13.2c.4 2.3 2.6 3.6 5.8 3.6v2.1c-2.9 0-4.6 1.2-5.6 3.3H8.4c-.9-2.2-2.7-3.4-5.9-3.9z', 'M8.2 15.5h7.6l1.7 4.6H6.5z'],
  runes: ['M12 1.6a10.4 10.4 0 1 0 0 20.8 10.4 10.4 0 0 0 0-20.8zm0 1.8a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2z', 'M12 4.2l1.1 4.2h-2.2zM12 19.8l-1.1-4.2h2.2zM4.2 12l4.2-1.1v2.2zM19.8 12l-4.2 1.1v-2.2z', 'M12 8l2.8 4-2.8 4-2.8-4z'],
  bag: ['M9 3h6l-1.6 3.2c3.9 1.6 6.6 5.4 6.6 9.2 0 3.6-3.2 5.6-8 5.6s-8-2-8-5.6c0-3.8 2.7-7.6 6.6-9.2z'],
  scroll: ['M6 3h11.5C18.9 3 20 4.1 20 5.5S18.9 8 17.5 8H17v11.5c0 1.4-1.1 2.5-2.5 2.5H5c-1.4 0-2.5-1.1-2.5-2.5S3.6 17 5 17h1V3z'],
  chest: ['M3 10h18v10.5H3z', 'M3 9c0-3.4 2.5-5.5 6-5.5h6c3.5 0 6 2.1 6 5.5z'],
  backpack: ['M9 2.4h6v2.3H9z', 'M6.5 5.2h11c1.7 0 3 1.3 3 3V20c0 .9-.7 1.6-1.6 1.6H5.1c-.9 0-1.6-.7-1.6-1.6V8.2c0-1.7 1.3-3 3-3z'],
};
