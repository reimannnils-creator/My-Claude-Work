// Der Wirbel von Dive als SVG: dieselbe Rechnung wie in dive/Sources/Swirl.swift (vier dünne Arme, gerade Enden, Zeiger in der Mitte).
const TONES = [['#7AE7FF', '#0DBBE9'], ['#26DBFE', '#139BCD'], ['#B4F0FE', '#13CAF4'], ['#13CAF4', '#0D7FB0']]; // außen, innen
const f = v => v.toFixed(1);
export function arm(start, { radius = 130, width = .05, inner = .56, sweep = 150, n = 72 } = {}) {
  const mid = [], half = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, t = (start + sweep * u) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    const square = (Math.abs(c) ** 4.6 + Math.abs(s) ** 4.6) ** (-1 / 4.6), m = 1 + (square - 1) * Math.min(1, u * 1.5);
    const h = radius * width * (.42 + .58 * Math.max(0, Math.sin(Math.PI * (.22 + .78 * u))) ** .8);
    const r = (radius * (inner + (1 - inner) * u ** .92) - h) * m;
    mid.push([r * c, r * s]); half.push(h);
  }
  const L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const a = mid[Math.max(i - 1, 0)], b = mid[Math.min(i + 1, n)], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / d * half[i], ny = (b[0] - a[0]) / d * half[i];
    L.push([mid[i][0] + nx, mid[i][1] + ny]); R.push([mid[i][0] - nx, mid[i][1] - ny]);
  }
  const line = p => 'M' + p.map(q => q.map(f).join(' ')).join('L');
  return { d: line([...L, ...R.reverse()]) + 'Z', mid: line(mid), tip: mid[n], root: mid[0], w: Math.max(...half) * 2 };
}
const ARMS = [-150, -60, 30, 120].map(a => arm(a));
let count = 0;
export function swirl({ pointer = true } = {}) {
  const id = 'sw' + (++count);
  return `<svg class="swirl" viewBox="-160 -160 320 320" aria-hidden="true"><defs>${ARMS.map((a, i) => `<linearGradient id="${id}-${i}" gradientUnits="userSpaceOnUse" x1="${f(a.tip[0])}" y1="${f(a.tip[1])}" x2="${f(a.root[0])}" y2="${f(a.root[1])}"><stop stop-color="${TONES[i][0]}"/><stop offset="1" stop-color="${TONES[i][1]}"/></linearGradient>`).join('')}</defs><g class="arms">${ARMS.map((a, i) => `<path d="${a.d}" fill="url(#${id}-${i})"/>`).join('')}<g class="beam">${ARMS.map(a => `<path d="${a.mid}" pathLength="100" stroke-width="${f(a.w)}"/>`).join('')}</g></g>${pointer ? '<path class="ptr" d="M-15 -19L39.6 2L12.3 10.4L3.9 37.7Z"/>' : ''}</svg>`;
}
