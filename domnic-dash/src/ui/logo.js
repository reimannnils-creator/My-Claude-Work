// Eigenes Logo "DOMNIC DASH" als Inline-SVG mit selbst gezeichneten Buchstaben (Polygone, keine
// Schriftdatei). Das "O" ist das Kugel-Maskottchen. Glanz-Schimmer, Tempo-Streifen, Orbit-Ring.

// Buchstaben im Raster: Höhe 100, Strichstärke ~26–30, abgeschrägte Ecken (sportlich-technisch).
const GLYPHS = {
  D: { w: 84, p: [[[0, 0], [60, 0], [84, 24], [84, 76], [60, 100], [0, 100]], [[28, 26], [47, 26], [56, 35], [56, 65], [47, 74], [28, 74]]] },
  M: { w: 112, p: [[[0, 100], [0, 0], [30, 0], [56, 38], [82, 0], [112, 0], [112, 100], [84, 100], [84, 46], [62, 78], [50, 78], [28, 46], [28, 100]]] },
  N: { w: 86, p: [[[0, 100], [0, 0], [28, 0], [58, 52], [58, 0], [86, 0], [86, 100], [58, 100], [28, 48], [28, 100]]] },
  I: { w: 28, p: [[[0, 0], [28, 0], [28, 100], [0, 100]]] },
  C: { w: 80, p: [[[22, 0], [80, 0], [80, 26], [36, 26], [28, 34], [28, 66], [36, 74], [80, 74], [80, 100], [22, 100], [0, 78], [0, 22]]] },
  A: { w: 96, p: [[[30, 0], [66, 0], [96, 100], [66, 100], [61, 82], [35, 82], [30, 100], [0, 100]], [[45, 30], [51, 30], [58, 60], [38, 60]]] },
  S: { w: 82, p: [[[16, 0], [82, 0], [82, 25], [32, 25], [30, 27], [30, 36], [32, 38], [66, 38], [82, 54], [82, 84], [66, 100], [0, 100], [0, 75], [50, 75], [52, 73], [52, 64], [50, 62], [16, 62], [0, 46], [0, 16]]] },
  H: { w: 86, p: [[[0, 0], [28, 0], [28, 37], [58, 37], [58, 0], [86, 0], [86, 100], [58, 100], [58, 63], [28, 63], [28, 100], [0, 100]]] },
};

/** Pfad-Daten für ein Wort; gibt { d, end } zurück. */
function word(text, x, y, s, gap) {
  let d = '';
  for (const ch of text) {
    const g = GLYPHS[ch];
    for (const poly of g.p) d += 'M' + poly.map(([px, py]) => `${(x + px * s).toFixed(1)} ${(y + py * s).toFixed(1)}`).join('L') + 'Z';
    x += g.w * s + gap;
  }
  return { d, end: x - gap };
}

// Layout (viewBox 0 0 1000 410): Zeile 1 "D(Kugel)MNIC", Zeile 2 "DASH" rechtsbündig
const S1 = 1.6, GAP = 12, Y1 = 50, BALL_R = 80;
const L1a = word('D', 50, Y1, S1, GAP);
const BALL_X = L1a.end + GAP + BALL_R, BALL_Y = Y1 + 50 * S1;
const L1b = word('MNIC', BALL_X + BALL_R + GAP, Y1, S1, GAP);
const S2 = 1.35, Y2 = 242;
const dashW = ['D', 'A', 'S', 'H'].reduce((a, c) => a + GLYPHS[c].w * S2, 0) + 3 * GAP;
const L2 = word('DASH', L1b.end - dashW, Y2, S2, GAP);
const D1 = L1a.d + L1b.d;
const D2 = L2.d;
const SPEED_END = L1b.end - dashW - 22;

let uid = 0;
export function createLogo(cls = '') {
  const id = 'lg' + (++uid);
  const wrap = document.createElement('div');
  wrap.className = 'logo ' + cls;
  wrap.innerHTML = `
<svg class="logo-svg" viewBox="0 0 1000 410" role="img" aria-label="Domnic Dash">
  <defs>
    <linearGradient id="${id}-top" gradientUnits="userSpaceOnUse" x1="0" y1="${Y1}" x2="0" y2="${Y1 + 160}">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".34" stop-color="#c4f8ff"/>
      <stop offset=".62" stop-color="#3fd9ff"/><stop offset="1" stop-color="#2160ff"/>
    </linearGradient>
    <linearGradient id="${id}-dash" gradientUnits="userSpaceOnUse" x1="0" y1="${Y2}" x2="0" y2="${Y2 + 135}">
      <stop offset="0" stop-color="#fff9c4"/><stop offset=".38" stop-color="#ffd33a"/>
      <stop offset=".74" stop-color="#ff9a1f"/><stop offset="1" stop-color="#ff4d2e"/>
    </linearGradient>
    <linearGradient id="${id}-shine" gradientUnits="userSpaceOnUse" x1="-260" y1="0" x2="-60" y2="80">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".8"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
      <animateTransform attributeName="gradientTransform" type="translate" values="0 0;1500 0;1500 0" keyTimes="0;.55;1" dur="4.8s" repeatCount="indefinite"/>
    </linearGradient>
    <radialGradient id="${id}-ball" cx=".36" cy=".3" r=".78">
      <stop offset="0" stop-color="#f0feff"/><stop offset=".16" stop-color="#97f4ff"/>
      <stop offset=".48" stop-color="#2b9cff"/><stop offset=".84" stop-color="#1a3cd0"/><stop offset="1" stop-color="#0e1d78"/>
    </radialGradient>
    <linearGradient id="${id}-speed" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#3fd9ff" stop-opacity="0"/><stop offset=".7" stop-color="#7ff0ff" stop-opacity=".9"/><stop offset="1" stop-color="#ffffff"/>
    </linearGradient>
    <linearGradient id="${id}-speed2" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ff9a1f" stop-opacity="0"/><stop offset=".7" stop-color="#ffc531" stop-opacity=".9"/><stop offset="1" stop-color="#fff6b0"/>
    </linearGradient>
    <clipPath id="${id}-clip"><circle cx="0" cy="0" r="73"/></clipPath>
  </defs>
  <g class="lg-all" transform="translate(40 0) skewX(-9)">
    <g class="lg-speedlines">
      <rect x="${SPEED_END - 300}" y="${Y2 + 12}" width="300" height="17" rx="8.5" fill="url(#${id}-speed)"/>
      <rect x="${SPEED_END - 230}" y="${Y2 + 52}" width="230" height="17" rx="8.5" fill="url(#${id}-speed2)"/>
      <rect x="${SPEED_END - 340}" y="${Y2 + 92}" width="340" height="17" rx="8.5" fill="url(#${id}-speed)"/>
    </g>
    <path d="${D1}" fill-rule="evenodd" transform="translate(0 14)" fill="#060a2c" stroke="#060a2c" stroke-width="16" stroke-linejoin="round"/>
    <path d="${D2}" fill-rule="evenodd" transform="translate(0 14)" fill="#2a0a06" stroke="#2a0a06" stroke-width="16" stroke-linejoin="round"/>
    <path d="${D1}" fill-rule="evenodd" fill="url(#${id}-top)" stroke="#0b1240" stroke-width="14" stroke-linejoin="round" paint-order="stroke"/>
    <path d="${D2}" fill-rule="evenodd" fill="url(#${id}-dash)" stroke="#3a0d06" stroke-width="14" stroke-linejoin="round" paint-order="stroke"/>
    <path d="${D1}" fill-rule="evenodd" fill="url(#${id}-shine)"/>
    <path d="${D2}" fill-rule="evenodd" fill="url(#${id}-shine)"/>
    <g transform="translate(${BALL_X.toFixed(1)} ${BALL_Y.toFixed(1)})">
      <g class="lg-ball">
        <circle r="${BALL_R + 2}" cy="14" fill="#060a2c"/>
        <path d="M-120 8 A120 30 0 0 1 120 8" fill="none" stroke="#3fd9ff" stroke-width="7" stroke-linecap="round" opacity=".5" transform="rotate(-16)"/>
        <circle r="${BALL_R}" fill="url(#${id}-ball)" stroke="#0b1240" stroke-width="14"/>
        <g clip-path="url(#${id}-clip)">
          <g class="lg-spin">
            <path d="M-92 -30 C -30 -6, 30 -6, 92 -30" stroke="#ffffff" stroke-opacity=".28" stroke-width="10" fill="none"/>
            <path d="M-92 40 C -30 64, 30 64, 92 40" stroke="#0a2a9a" stroke-opacity=".45" stroke-width="12" fill="none"/>
            <circle cx="-44" cy="52" r="6" fill="#bff8ff" opacity=".55"/>
            <circle cx="40" cy="-52" r="5" fill="#bff8ff" opacity=".45"/>
          </g>
        </g>
        <rect x="-57" y="-20" width="114" height="42" rx="21" fill="#0b1240" opacity=".92"/>
        <rect x="-51" y="-15" width="102" height="32" rx="16" fill="none" stroke="#3fd9ff" stroke-opacity=".35" stroke-width="2"/>
        <g class="lg-eyes">
          <rect x="-35" y="-11" width="22" height="24" rx="10" fill="#9ff7ff"/>
          <rect x="13" y="-11" width="22" height="24" rx="10" fill="#9ff7ff"/>
          <rect x="-30" y="-7" width="7" height="8" rx="3.5" fill="#ffffff"/>
          <rect x="18" y="-7" width="7" height="8" rx="3.5" fill="#ffffff"/>
        </g>
        <ellipse cx="-31" cy="-45" rx="25" ry="12" fill="#ffffff" opacity=".8" transform="rotate(-28 -31 -45)"/>
        <path class="lg-ring" d="M120 8 A120 30 0 0 1 -120 8" fill="none" stroke="#7ff0ff" stroke-width="8" stroke-linecap="round" stroke-dasharray="60 26" transform="rotate(-16)"/>
      </g>
    </g>
  </g>
  <g class="lg-sparkles" fill="#ffffff">
    <path class="sp1" d="M958 60 l7 18 18 7 -18 7 -7 18 -7 -18 -18 -7 18 -7z"/>
    <path class="sp2" d="M120 300 l5 13 13 5 -13 5 -5 13 -5 -13 -13 -5 13 -5z"/>
    <path class="sp3" d="M975 318 l5 12 12 5 -12 5 -5 12 -5 -12 -12 -5 12 -5z"/>
  </g>
</svg>`;
  return wrap;
}

/** SMIL-Animationen pausieren (reduzierte Bewegung) */
export function setLogoMotion(root, on) {
  root.querySelectorAll('.logo-svg').forEach((svg) => {
    try { if (on) svg.unpauseAnimations(); else { svg.pauseAnimations(); svg.setCurrentTime(1.2); } } catch { /* egal */ }
  });
}
