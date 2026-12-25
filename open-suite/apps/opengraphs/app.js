// OpenGraphs · Diagramme aus Tabellendaten (Referenz: Excel-Diagramme, Power BI; P1 aus docs/recherche/m365-diagramme.md)
// Typen: Säule/Balken (gruppiert, gestapelt, 100 %), Linie, Fläche (gestapelt, 100 %), Kreis, Ring, Punkt, Blase, Kombi (Sekundärachse),
// Wasserfall, Histogramm, KPI-Karte, Messuhr. Elemente: Titel, Achsentitel, Legende, Gitter, Datenbeschriftungen, Achsen (Min/Max/log/umkehren),
// Trendlinien (linear, exponentiell, logarithmisch, polynomisch 2, Potenz, gleitender Durchschnitt) mit R²/Gleichung, Farbschemata, Zeilen/Spalten tauschen,
// Empfehlungen und Warnungen, Sparklines. Export SVG/PNG/PDF/CSV/JSON.
import { createApp, B, M, S, NUM, CL, T, ask, dialog, $, $$, esc, ic, unzip, readText, readBuf, toast } from '../../shared/core.js';
import { PDF } from '../../shared/pdf.js';

const SCHEMES = { Open: ['#1677ff', '#13b8a6', '#f59f00', '#e8590c', '#7048e8', '#e64980', '#2f9e44', '#868e96'], Ruhig: ['#3b5b92', '#7aa6c2', '#c9d6df', '#f0b67f', '#d1495b', '#5c946e'], Kräftig: ['#e63946', '#1d3557', '#f4a261', '#2a9d8f', '#9b5de5', '#ffb703'], Grau: ['#212529', '#495057', '#868e96', '#adb5bd', '#ced4da'] };
const TYPES = { column: 'Säule', bar: 'Balken', line: 'Linie', area: 'Fläche', pie: 'Kreis', doughnut: 'Ring', scatter: 'Punkt (XY)', bubble: 'Blase', combo: 'Kombi (Säule + Linie)', waterfall: 'Wasserfall', histogram: 'Histogramm', kpi: 'KPI-Karte', gauge: 'Messuhr' };
let doc, api, svgEl;
const num = v => { if (typeof v === 'number') return v; const s = String(v ?? '').trim().replace(/\s/g, ''); if (!s) return NaN; return /^-?[\d.]+,\d+$|^-?\d{1,3}(\.\d{3})+$/.test(s) ? parseFloat(s.replace(/\./g, '').replace(',', '.')) : parseFloat(s.replace(',', '.')); };
const fmt = (v, f = doc?.opt.numfmt) => !isFinite(v) ? '' : f === 'pct' ? (v * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' %' : f === 'eur' ? v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }) : f === 'k' ? (v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Tsd.' : v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
// Datenmodell: rows[0] = Kopf (erste Spalte Kategorien), weitere Spalten = Reihen
function series() { const r = doc.rows; if (doc.opt.swap) { const cats = r[0].slice(1); return { cats, ser: r.slice(1).map(row => ({ name: String(row[0]), vals: row.slice(1).map(num) })) }; } return { cats: r.slice(1).map(x => String(x[0])), ser: r[0].slice(1).map((h, j) => ({ name: String(h), vals: r.slice(1).map(x => num(x[j + 1])) })) }; }
// ---------- Empfehlungen und Warnungen ----------
function analyse() {
  const { cats, ser } = series(); const n = ser.length; const tips = [], warn = [];
  const timeLike = cats.every(c => /^(\d{4}|q\d|\d{1,2}[./]\d{1,2}|jan|feb|mär|mar|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec|montag|kw)/i.test(c.trim()));
  const longLabels = cats.some(c => c.length > 14);
  const allPos = ser.every(s => s.vals.every(v => !isFinite(v) || v >= 0));
  if (timeLike) tips.push(['line', 'Linie zeigt Trends über Zeit']);
  if (longLabels) tips.push(['bar', 'Balken, weil die Beschriftungen lang sind']); else tips.push(['column', 'Säulen vergleichen Kategorien']);
  if (n === 1 && cats.length <= 7 && allPos) tips.push(['doughnut', 'Ring zeigt Anteile am Ganzen']);
  if (n >= 2 && !timeLike) tips.push(['column', 'Gestapelte Säulen zeigen Zusammensetzung']);
  if (n === 2 && cats.length > 4) tips.push(['scatter', 'Punkt (XY) zeigt Zusammenhang zweier Größen']);
  if (n === 1 && ser[0].vals.some(v => v < 0)) tips.push(['waterfall', 'Wasserfall zeigt Zu- und Abgänge']);
  const t = doc.opt.type;
  if ((t === 'pie' || t === 'doughnut') && n > 1) warn.push('Kreis und Ring zeigen nur die erste Datenreihe.');
  if ((t === 'pie' || t === 'doughnut') && cats.length > 7) warn.push(`Kreis mit ${cats.length} Kategorien ist schwer lesbar (Empfehlung: höchstens 7).`);
  if ((t === 'pie' || t === 'doughnut') && !allPos) warn.push('Negative Werte lassen sich im Kreis nicht darstellen.');
  if (t === 'column' && longLabels) warn.push('Lange Beschriftungen: Balken sind lesbarer als Säulen.');
  if (doc.opt.log && !allPos) warn.push('Logarithmische Achse ignoriert Werte ≤ 0.');
  return { tips: [...new Map(tips.map(x => [x[0], x])).values()].slice(0, 4), warn };
}
// ---------- Trendlinien ----------
function regress(xs, ys, kind) {
  const P = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => isFinite(x) && isFinite(y) && (kind !== 'exp' || y > 0) && (kind !== 'log' || x > 0) && (kind !== 'pow' || (x > 0 && y > 0)));
  if (P.length < 2) return null;
  const lin = (pts) => { const n = pts.length, sx = pts.reduce((a, p) => a + p[0], 0), sy = pts.reduce((a, p) => a + p[1], 0), sxx = pts.reduce((a, p) => a + p[0] * p[0], 0), sxy = pts.reduce((a, p) => a + p[0] * p[1], 0); const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1e-12); return [b, (sy - b * sx) / n]; };
  let f, eq;
  if (kind === 'linear') { const [b, a] = lin(P); f = x => a + b * x; eq = `y = ${b.toFixed(3)}x ${a < 0 ? '−' : '+'} ${Math.abs(a).toFixed(3)}`; }
  else if (kind === 'exp') { const [b, a] = lin(P.map(([x, y]) => [x, Math.log(y)])); f = x => Math.exp(a) * Math.exp(b * x); eq = `y = ${Math.exp(a).toFixed(3)}·e^(${b.toFixed(4)}x)`; }
  else if (kind === 'log') { const [b, a] = lin(P.map(([x, y]) => [Math.log(x), y])); f = x => a + b * Math.log(x); eq = `y = ${b.toFixed(3)}·ln(x) ${a < 0 ? '−' : '+'} ${Math.abs(a).toFixed(3)}`; }
  else if (kind === 'pow') { const [b, a] = lin(P.map(([x, y]) => [Math.log(x), Math.log(y)])); f = x => Math.exp(a) * x ** b; eq = `y = ${Math.exp(a).toFixed(3)}·x^${b.toFixed(3)}`; }
  else if (kind === 'poly') { // Polynom 2. Grades über Normalgleichungen
    const S = k => P.reduce((s, [x]) => s + x ** k, 0), T = k => P.reduce((s, [x, y]) => s + y * x ** k, 0);
    const M = [[S(0), S(1), S(2), T(0)], [S(1), S(2), S(3), T(1)], [S(2), S(3), S(4), T(2)]];
    for (let i = 0; i < 3; i++) { const p = M[i][i] || 1e-12; for (let j = i; j < 4; j++) M[i][j] /= p; for (let k = 0; k < 3; k++) if (k !== i) { const q = M[k][i]; for (let j = i; j < 4; j++) M[k][j] -= q * M[i][j]; } }
    const [c0, c1, c2] = M.map(r => r[3]); f = x => c0 + c1 * x + c2 * x * x; eq = `y = ${c2.toFixed(4)}x² ${c1 < 0 ? '−' : '+'} ${Math.abs(c1).toFixed(3)}x ${c0 < 0 ? '−' : '+'} ${Math.abs(c0).toFixed(2)}`;
  } else if (kind === 'ma') { const w = 3; return { ma: ys.map((_, i) => i < w - 1 ? NaN : ys.slice(i - w + 1, i + 1).reduce((a, b) => a + b, 0) / w), eq: 'gleitender Durchschnitt (3)' }; }
  const my = P.reduce((a, p) => a + p[1], 0) / P.length; const ssr = P.reduce((a, [x, y]) => a + (y - f(x)) ** 2, 0), sst = P.reduce((a, [, y]) => a + (y - my) ** 2, 0);
  return { f, eq, r2: 1 - ssr / (sst || 1e-12) };
}
// ---------- Zeichnen (SVG) ----------
function niceTicks(min, max, n = 5) { if (min === max) { min -= 1; max += 1; } const span = max - min, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= step0); const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step; const t = []; for (let v = lo; v <= hi + step / 2; v += step) t.push(+v.toPrecision(12)); return t; }
export function chartSVG(W = 900, H = 520, forExport = false) {
  const o = doc.opt, C = SCHEMES[o.scheme] || SCHEMES.Open, { cats, ser } = series(); const ink = forExport ? '#1c1c1f' : 'currentColor', mute = forExport ? '#6b6b73' : 'var(--mute)', grid = forExport ? '#e3e3e8' : 'var(--line)';
  const font = `font-family="system-ui,-apple-system,Segoe UI,sans-serif"`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" ${font} role="img" aria-label="${esc(o.title || 'Diagramm')}">${forExport ? `<rect width="${W}" height="${H}" fill="#fff"/>` : ''}`;
  const top = (o.title ? 56 : 24) + (o.showEq && o.trend && o.trend !== 'none' ? 12 : 0); if (o.title) s += `<text x="${W / 2}" y="34" text-anchor="middle" font-size="20" font-weight="700" fill="${ink}">${esc(o.title)}</text>`;
  const legendItems = (o.type === 'pie' || o.type === 'doughnut') ? cats : o.type === 'waterfall' ? ['Zunahme', 'Abnahme', 'Summe'] : ser.map(x => x.name);
  const legH = o.legend === 'bottom' && legendItems.length > 1 || o.legend === 'bottom' && ['pie', 'doughnut'].includes(o.type) ? 34 : 0; const legW = o.legend === 'right' ? 160 : 0;
  const P = { l: 64 + (o.ytitle ? 18 : 0), r: 24 + legW, t: top, b: 46 + legH + (o.xtitle ? 20 : 0) }; const pw = W - P.l - P.r, ph = H - P.t - P.b;
  const colorOf = i => C[i % C.length];
  const legend = () => { if (o.legend === 'none' || (legendItems.length < 2 && !['pie', 'doughnut', 'waterfall'].includes(o.type))) return ''; const wfC = ['#2f9e44', '#e03131', C[0]];
    const cl = i => o.type === 'waterfall' ? wfC[i] : colorOf(i);
    if (o.legend === 'right') return legendItems.map((n, i) => `<g transform="translate(${W - legW + 4} ${P.t + i * 22})"><rect width="12" height="12" rx="3" fill="${cl(i)}"/><text x="18" y="10" font-size="12" fill="${ink}">${esc(String(n).slice(0, 18))}</text></g>`).join('');
    let x = 0; const items = legendItems.map((n, i) => { const w = 26 + String(n).length * 6.6; const g = `<g transform="translate(${x} 0)"><rect width="12" height="12" rx="3" fill="${cl(i)}"/><text x="18" y="10" font-size="12" fill="${ink}">${esc(n)}</text></g>`; x += w; return g; }); return `<g transform="translate(${(W - x) / 2} ${H - 22})">${items.join('')}</g>`; };
  // Sonderfälle ohne Achsen
  if (o.type === 'kpi') { const v = ser[0]?.vals.filter(isFinite) || []; const last = v.at(-1), prev = v.at(-2), d = prev ? (last - prev) / Math.abs(prev) : 0; const target = num(o.target);
    s += `<text x="${W / 2}" y="${H / 2 - 10}" text-anchor="middle" font-size="84" font-weight="700" fill="${ink}">${fmt(last)}</text><text x="${W / 2}" y="${H / 2 + 34}" text-anchor="middle" font-size="18" fill="${d >= 0 ? '#2f9e44' : '#e03131'}">${d >= 0 ? '▲' : '▼'} ${(Math.abs(d) * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} % zum Vorwert</text>${isFinite(target) ? `<text x="${W / 2}" y="${H / 2 + 62}" text-anchor="middle" font-size="14" fill="${mute}">Ziel ${fmt(target)} · ${Math.round(last / target * 100)} % erreicht</text>` : ''}`;
    const xs = v.map((_, i) => W / 2 - 160 + i * 320 / Math.max(1, v.length - 1)), mn = Math.min(...v), mx = Math.max(...v); s += `<path d="M${v.map((y, i) => `${xs[i]} ${H - 70 - (y - mn) / (mx - mn || 1) * 60}`).join('L')}" fill="none" stroke="${C[0]}" stroke-width="2.5"/>`;
    return s + '</svg>'; }
  if (o.type === 'gauge') { const v = ser[0]?.vals.filter(isFinite).at(-1) ?? 0; const mx = isFinite(num(o.target)) ? num(o.target) * 1.25 : Math.max(...ser[0].vals.filter(isFinite)) * 1.2; const f = Math.max(0, Math.min(1, v / mx)); const cx = W / 2, cy = H * .68, R = Math.min(W, H) * .4; const arc = (a0, a1) => { const p = a => [cx + R * Math.cos(Math.PI * (1 + a)), cy + R * Math.sin(Math.PI * (1 + a))]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}`; };
    s += `<path d="${arc(0, 1)}" stroke="${grid}" stroke-width="34" fill="none" stroke-linecap="round"/><path d="${arc(0, f)}" stroke="${C[0]}" stroke-width="34" fill="none" stroke-linecap="round"/>`;
    if (isFinite(num(o.target))) { const a = num(o.target) / mx; s += `<line x1="${cx + (R - 26) * Math.cos(Math.PI * (1 + a))}" y1="${cy + (R - 26) * Math.sin(Math.PI * (1 + a))}" x2="${cx + (R + 26) * Math.cos(Math.PI * (1 + a))}" y2="${cy + (R + 26) * Math.sin(Math.PI * (1 + a))}" stroke="${ink}" stroke-width="3"/>`; }
    return s + `<text x="${cx}" y="${cy - 10}" text-anchor="middle" font-size="46" font-weight="700" fill="${ink}">${fmt(v)}</text><text x="${cx - R}" y="${cy + 30}" text-anchor="middle" font-size="12" fill="${mute}">0</text><text x="${cx + R}" y="${cy + 30}" text-anchor="middle" font-size="12" fill="${mute}">${fmt(mx)}</text></svg>`; }
  if (o.type === 'pie' || o.type === 'doughnut') { const vals = (ser[0]?.vals || []).map(v => Math.max(0, v || 0)); const tot = vals.reduce((a, b) => a + b, 0) || 1; const cx = P.l + pw / 2 - 20, cy = P.t + ph / 2 + 4, R = Math.min(pw, ph) / 2 - 10, r0 = o.type === 'doughnut' ? R * .58 : 0; let a = -Math.PI / 2;
    vals.forEach((v, i) => { const da = v / tot * Math.PI * 2; const ex = i === +o.explode ? 12 : 0; const mid = a + da / 2, ox = Math.cos(mid) * ex, oy = Math.sin(mid) * ex; const p = (rr, ang) => [cx + ox + rr * Math.cos(ang), cy + oy + rr * Math.sin(ang)]; const L = da > Math.PI ? 1 : 0;
      const [x0, y0] = p(R, a), [x1, y1] = p(R, a + da); const d = r0 ? (() => { const [x2, y2] = p(r0, a + da), [x3, y3] = p(r0, a); return `M${x0} ${y0}A${R} ${R} 0 ${L} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${L} 0 ${x3} ${y3}Z`; })() : `M${cx + ox} ${cy + oy}L${x0} ${y0}A${R} ${R} 0 ${L} 1 ${x1} ${y1}Z`;
      s += `<path d="${d}" fill="${colorOf(i)}" stroke="${forExport ? '#fff' : 'var(--ws)'}" stroke-width="2"><title>${esc(cats[i])}: ${fmt(v)}</title></path>`;
      if (o.labels !== 'none' && v / tot > .03) { const [lx, ly] = p((R + r0) / 2 + (r0 ? 0 : R * .12), mid); s += `<text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600" fill="#fff">${o.labels === 'value' ? fmt(v) : o.labels === 'cat' ? esc(cats[i]) : Math.round(v / tot * 100) + ' %'}</text>`; } a += da; });
    if (r0) s += `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="22" font-weight="700" fill="${ink}">${fmt(tot)}</text>`;
    return s + legend() + '</svg>'; }
  // Achsendiagramme
  const horiz = o.type === 'bar'; const stacked = o.stack !== 'none' && ['column', 'bar', 'area'].includes(o.type); const pct = o.stack === 'pct' && stacked;
  let X = cats, Y = ser; let histo = null;
  if (o.type === 'histogram') { const all = ser.flatMap(x => x.vals).filter(isFinite); const k = +o.bins || Math.ceil(Math.log2(all.length) + 1); const mn = Math.min(...all), mx = Math.max(...all), w = (mx - mn) / k || 1; const cnt = Array(k).fill(0); all.forEach(v => cnt[Math.min(k - 1, Math.floor((v - mn) / w))]++); histo = { k, mn, w }; X = cnt.map((_, i) => `${fmt(mn + i * w)}–${fmt(mn + (i + 1) * w)}`); Y = [{ name: 'Anzahl', vals: cnt }]; }
  let wf = null; if (o.type === 'waterfall') { let run = 0; wf = (ser[0]?.vals || []).map((v, i) => { const isTot = /summe|gesamt|total|ende/i.test(cats[i]); const s0 = isTot ? 0 : run; run = isTot ? v : run + v; return { a: s0, b: isTot ? v : run, tot: isTot, up: v >= 0 }; }); }
  const isXY = o.type === 'scatter' || o.type === 'bubble';
  let xsNum = isXY ? cats.map(num) : null;
  let vals = Y.flatMap(x => x.vals).filter(isFinite);
  if (stacked) vals = X.map((_, i) => Y.reduce((a, x) => a + (pct ? 0 : Math.max(0, x.vals[i] || 0)), 0)).concat(X.map((_, i) => Y.reduce((a, x) => a + Math.min(0, x.vals[i] || 0), 0)));
  if (pct) vals = [0, 1];
  if (wf) vals = wf.flatMap(w => [w.a, w.b]);
  const yLine = o.type === 'combo' ? Y.slice(1) : []; const yMain = o.type === 'combo' ? Y.slice(0, 1) : Y;
  if (o.type === 'combo') vals = yMain.flatMap(x => x.vals).filter(isFinite);
  let lo = Math.min(0, ...vals), hi = Math.max(...vals, 0); if (isFinite(num(o.ymin))) lo = num(o.ymin); if (isFinite(num(o.ymax))) hi = num(o.ymax);
  const log = o.log && !pct; if (log) { lo = Math.max(1e-9, Math.min(...vals.filter(v => v > 0))); }
  let ticks = log ? (() => { const t = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) t.push(10 ** e); return t; })() : niceTicks(lo, hi); if (!log && !isFinite(num(o.ymin))) lo = ticks[0]; if (!log && !isFinite(num(o.ymax))) hi = ticks.at(-1); else if (log) { lo = ticks[0]; hi = ticks.at(-1); }
  const scale = v => { let t = log ? (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) : (v - lo) / (hi - lo || 1); if (o.reverse) t = 1 - t; return horiz ? P.l + t * pw : P.t + ph - t * ph; };
  let xlo = 0, xhi = 1, xscale = null; if (isXY) { const xv = xsNum.filter(isFinite); const xt = niceTicks(Math.min(...xv), Math.max(...xv)); xlo = xt[0]; xhi = xt.at(-1); xscale = v => P.l + (v - xlo) / (xhi - xlo || 1) * pw; s += xt.map(t => `<text x="${xscale(t)}" y="${P.t + ph + 20}" text-anchor="middle" font-size="12" fill="${mute}">${fmt(t, '')}</text>${o.grid ? `<line x1="${xscale(t)}" x2="${xscale(t)}" y1="${P.t}" y2="${P.t + ph}" stroke="${grid}"/>` : ''}`).join(''); }
  // Gitter und Werteachse
  s += ticks.map(t => { const p = scale(t); return horiz ? `${o.grid ? `<line x1="${p}" x2="${p}" y1="${P.t}" y2="${P.t + ph}" stroke="${grid}"/>` : ''}<text x="${p}" y="${P.t + ph + 20}" text-anchor="middle" font-size="12" fill="${mute}">${pct ? Math.round(t * 100) + ' %' : fmt(t)}</text>` : `${o.grid ? `<line x1="${P.l}" x2="${P.l + pw}" y1="${p}" y2="${p}" stroke="${grid}"/>` : ''}<text x="${P.l - 8}" y="${p}" text-anchor="end" dominant-baseline="central" font-size="12" fill="${mute}">${pct ? Math.round(t * 100) + ' %' : fmt(t)}</text>`; }).join('');
  const zero = scale(log ? lo : Math.max(lo, Math.min(hi, 0)));
  s += horiz ? `<line x1="${zero}" x2="${zero}" y1="${P.t}" y2="${P.t + ph}" stroke="${mute}"/>` : `<line x1="${P.l}" x2="${P.l + pw}" y1="${zero}" y2="${zero}" stroke="${mute}"/>`;
  const n = X.length, band = (horiz ? ph : pw) / Math.max(1, n); const catPos = i => (horiz ? P.t : P.l) + band * (i + .5);
  if (!isXY) { const step = Math.ceil(n / (horiz ? 30 : Math.max(1, Math.floor(pw / 70)))); s += X.map((c, i) => i % step ? '' : horiz ? `<text x="${P.l - 8}" y="${catPos(i)}" text-anchor="end" dominant-baseline="central" font-size="12" fill="${ink}">${esc(String(c).slice(0, 22))}</text>` : `<text x="${catPos(i)}" y="${P.t + ph + 20}" text-anchor="middle" font-size="12" fill="${ink}">${esc(String(c).slice(0, 14))}</text>`).join(''); }
  if (horiz) P.l -= 0;
  const label = (x, y, v, anchor = 'middle', fill = ink) => o.labels === 'value' || o.labels === 'pct' ? `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="11" font-weight="600" fill="${fill}">${pct || o.labels === 'pct' ? Math.round(v * 100) + ' %' : fmt(v)}</text>` : '';
  const gap = Math.max(.05, Math.min(.9, (+o.gap || 40) / 100));
  if (['column', 'bar', 'combo', 'waterfall', 'histogram'].includes(o.type)) {
    const S = wf ? [] : yMain; const bw = band * (1 - gap) / (stacked || wf || histo ? 1 : S.length);
    if (wf) wf.forEach((w, i) => { const y0 = scale(w.a), y1 = scale(w.b); const c = w.tot ? C[0] : w.up ? '#2f9e44' : '#e03131'; const x = catPos(i) - bw / 2; s += `<rect x="${x}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(1, Math.abs(y1 - y0))}" rx="3" fill="${c}"><title>${esc(X[i])}: ${fmt(ser[0].vals[i])}</title></rect>${i < wf.length - 1 ? `<line x1="${x + bw}" x2="${catPos(i + 1) - bw / 2}" y1="${y1}" y2="${y1}" stroke="${mute}" stroke-dasharray="3 3"/>` : ''}${label(catPos(i), Math.min(y0, y1) - 5, ser[0].vals[i])}`; });
    else X.forEach((_, i) => { let accP = 0, accN = 0; const tot = Y.reduce((a, x) => a + Math.abs(x.vals[i] || 0), 0) || 1;
      S.forEach((sr, j) => { let v = sr.vals[i]; if (!isFinite(v)) return; if (pct) v = v / tot; let a, b; if (stacked) { if (v >= 0) { a = accP; b = accP += v; } else { a = accN; b = accN += v; } } else { a = log ? lo : 0; b = v; }
        const p0 = scale(a), p1 = scale(b); const off = stacked || histo ? -bw / 2 : -band * (1 - gap) / 2 + j * bw; const c = colorOf(histo ? 0 : j);
        s += horiz ? `<rect x="${Math.min(p0, p1)}" y="${catPos(i) + off}" width="${Math.max(1, Math.abs(p1 - p0))}" height="${bw - 1}" rx="3" fill="${c}"><title>${esc(sr.name)} · ${esc(X[i])}: ${fmt(sr.vals[i])}</title></rect>${!stacked ? label(Math.max(p0, p1) + 4, catPos(i) + off + bw / 2 + 4, v, 'start') : ''}`
          : `<rect x="${catPos(i) + off}" y="${Math.min(p0, p1)}" width="${bw - 1}" height="${Math.max(1, Math.abs(p1 - p0))}" rx="3" fill="${c}"><title>${esc(sr.name)} · ${esc(X[i])}: ${fmt(sr.vals[i])}</title></rect>${stacked ? (Math.abs(p1 - p0) > 16 ? label(catPos(i) + off + bw / 2, (p0 + p1) / 2 + 4, v, 'middle', '#fff') : '') : label(catPos(i) + off + bw / 2, Math.min(p0, p1) - 5, v)}`; }); });
  }
  // Sekundärachse für Kombi
  let scale2 = null; if (o.type === 'combo' && yLine.length) { const v2 = yLine.flatMap(x => x.vals).filter(isFinite); const t2 = niceTicks(Math.min(0, ...v2), Math.max(...v2)); scale2 = v => P.t + ph - (v - t2[0]) / (t2.at(-1) - t2[0] || 1) * ph; s += t2.map(t => `<text x="${P.l + pw + 8}" y="${scale2(t)}" dominant-baseline="central" font-size="12" fill="${colorOf(1)}">${fmt(t)}</text>`).join(''); P.r += 0; }
  if (['line', 'area', 'combo'].includes(o.type)) {
    const S = o.type === 'combo' ? yLine : Y; let base = X.map(() => 0);
    S.forEach((sr, jj) => { const j = o.type === 'combo' ? jj + 1 : jj; const sc = o.type === 'combo' ? scale2 : scale; const tot = X.map((_, i) => Y.reduce((a, x) => a + Math.abs(x.vals[i] || 0), 0) || 1);
      const top = sr.vals.map((v, i) => { let y = pct ? (v || 0) / tot[i] : v; if (stacked) y = base[i] + (y || 0); return y; });
      const pts = top.map((v, i) => isFinite(v) ? [catPos(i), sc(v)] : null);
      const d = pts.reduce((a, p, i) => p ? a + (a && pts[i - 1] ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1) : a, '');
      if (o.type === 'area') { const bpts = base.map((b, i) => [catPos(i), scale(b)]).reverse(); s += `<path d="${d}L${bpts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}Z" fill="${colorOf(j)}" fill-opacity="${stacked ? .85 : .35}"/>`; }
      s += `<path d="${d}" fill="none" stroke="${colorOf(j)}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (o.markers !== false && o.type !== 'area') s += pts.map((p, i) => p ? `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${forExport ? '#fff' : 'var(--panel)'}" stroke="${colorOf(j)}" stroke-width="2"><title>${esc(sr.name)} · ${esc(X[i])}: ${fmt(sr.vals[i])}</title></circle>${label(p[0], p[1] - 9, top[i])}` : '').join('');
      if (stacked) base = top; });
  }
  if (isXY) { Y.forEach((sr, j) => { const bub = o.type === 'bubble' && Y.length > 1 ? Y[Y.length - 1].vals : null; if (bub && j === Y.length - 1) return; const mb = bub ? Math.max(...bub.filter(isFinite)) : 1;
    s += sr.vals.map((v, i) => isFinite(v) && isFinite(xsNum[i]) ? `<circle cx="${xscale(xsNum[i])}" cy="${scale(v)}" r="${bub ? 6 + Math.sqrt(Math.max(0, bub[i]) / mb) * 26 : 5}" fill="${colorOf(j)}" fill-opacity="${bub ? .55 : .9}"><title>${esc(sr.name)}: (${fmt(xsNum[i], '')}; ${fmt(v)})</title></circle>` : '').join(''); }); }
  // Trendlinie (erste Reihe)
  if (o.trend && o.trend !== 'none' && Y[0] && !pct && !wf && !histo) { const xsT = isXY ? xsNum : X.map((_, i) => i + 1); const r = regress(xsT, Y[0].vals, o.trend); const px = i => isXY ? xscale(xsT[i]) : catPos(i);
    if (r?.ma) s += `<path d="${r.ma.map((v, i) => isFinite(v) ? `${px(i)} ${scale(v)}` : null).filter(Boolean).map((p, i) => (i ? 'L' : 'M') + p).join('')}" fill="none" stroke="${ink}" stroke-width="1.8" stroke-dasharray="6 4"/>`;
    else if (r) { const x0 = Math.min(...xsT.filter(isFinite)), x1 = Math.max(...xsT.filter(isFinite)); const N = 40; const pts = Array.from({ length: N + 1 }, (_, k) => { const xv = x0 + (x1 - x0) * k / N; const sx = isXY ? xscale(xv) : (horiz ? 0 : P.l + band * (xv - .5)); return [sx, scale(r.f(xv))]; }).filter(p => isFinite(p[1]) && p[1] > P.t - 20 && p[1] < P.t + ph + 20);
      if (!horiz) s += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('')}" fill="none" stroke="${ink}" stroke-width="1.8" stroke-dasharray="6 4"/>`;
      if (o.showEq) s += `<text x="${P.l + pw - 6}" y="${P.t - 7}" text-anchor="end" font-size="12" fill="${ink}">${esc(r.eq)} · R² = ${r.r2.toFixed(4)}</text>`; } }
  if (o.xtitle) s += `<text x="${P.l + pw / 2}" y="${P.t + ph + 40}" text-anchor="middle" font-size="13" fill="${mute}">${esc(o.xtitle)}</text>`;
  if (o.ytitle) s += `<text transform="translate(16 ${P.t + ph / 2}) rotate(-90)" text-anchor="middle" font-size="13" fill="${mute}">${esc(o.ytitle)}</text>`;
  return s + legend() + '</svg>';
}
// ---------- Oberfläche ----------
function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools" role="toolbar"><div class="types" id="types">${Object.entries(TYPES).map(([k, l]) => `<button class="tb" data-type="${k}" title="${l}">${l.split(' ')[0]}</button>`).join('')}</div></div>
  <div class="os-main"><aside class="side left" id="data" aria-label="Daten"></aside><div class="canvas" id="cv"><div class="chartcard card"><div id="chart"></div></div><div id="hints"></div></div><aside class="side" id="fmt" aria-label="Diagramm formatieren"></aside></div>`;
  $$('[data-type]').forEach(b => b.onclick = () => { doc.opt.type = b.dataset.type; api.commit('Diagrammtyp'); render(); });
  new ResizeObserver(drawChart).observe($('#cv'));
}
function render() { $$('[data-type]').forEach(b => b.classList.toggle('on', b.dataset.type === doc.opt.type)); renderData(); renderFmt(); drawChart(); }
function drawChart() { const c = $('#chart'); if (!c || !doc) return; const w = Math.max(420, Math.min(1100, c.clientWidth || 900)); c.innerHTML = chartSVG(w, Math.max(320, Math.round(w * .56))); svgEl = c.firstChild;
  const { tips, warn } = analyse(); $('#hints').innerHTML = (warn.length ? `<div class="hint warn">${warn.map(esc).join('<br>')}</div>` : '') + `<div class="hint"><b>Empfohlen:</b> ${tips.map(([t, why]) => `<button class="os-btn rec" data-rec="${t}">${TYPES[t]}</button><span class="mute">${esc(why)}</span>`).join(' ')}</div>`;
  $$('[data-rec]').forEach(b => b.onclick = () => { doc.opt.type = b.dataset.rec; if (b.dataset.rec === 'column' && series().ser.length > 1 && /Zusammensetzung/.test(b.nextSibling.textContent)) doc.opt.stack = 'stack'; api.commit('Empfehlung'); render(); }); }
function spark(vals) { const v = vals.filter(isFinite); if (v.length < 2) return ''; const mn = Math.min(...v), mx = Math.max(...v); return `<svg viewBox="0 0 60 18" width="60" height="18"><path d="M${vals.map((y, i) => [i, num(y)]).filter(([, y]) => isFinite(y)).map(([i, y]) => `${(i / (vals.length - 1) * 58 + 1).toFixed(1)} ${(17 - (y - mn) / (mx - mn || 1) * 16).toFixed(1)}`).join('L')}" fill="none" stroke="var(--accent)" stroke-width="1.5"/></svg>`; }
function renderData() {
  const r = doc.rows; const el = $('#data');
  el.innerHTML = `<h3>Daten <span class="mute">(${r.length - 1} Zeilen · ${r[0].length - 1} Reihen)</span></h3><div class="dt"><table><thead><tr>${r[0].map((h, j) => `<th><input data-r="0" data-c="${j}" value="${esc(h)}"></th>`).join('')}<th></th></tr></thead><tbody>${r.slice(1).map((row, i) => `<tr>${row.map((v, j) => `<td><input data-r="${i + 1}" data-c="${j}" value="${esc(v)}"${j ? ' inputmode="decimal"' : ''}></td>`).join('')}<td class="sp">${doc.opt.swap ? '' : spark(row.slice(1).map(num))}</td></tr>`).join('')}</tbody></table></div>
    <div class="btns"><button class="os-btn" id="addr">+ Zeile</button><button class="os-btn" id="addc">+ Reihe</button><button class="os-btn" id="delr">− Zeile</button><button class="os-btn" id="delc">− Reihe</button><button class="os-btn" id="swap">Zeilen/Spalten tauschen</button><button class="os-btn" id="paste">Aus Zwischenablage</button></div>
    <p class="mute" style="margin:8px 4px">Erste Spalte = Kategorien, Kopfzeile = Namen der Datenreihen. Werte mit Komma oder Punkt. Für Punkt (XY) enthält die erste Spalte X-Werte; für Blasen ist die letzte Reihe die Größe.</p>`;
  $$('input[data-r]', el).forEach(i => { i.oninput = () => { const v = i.value; doc.rows[+i.dataset.r][+i.dataset.c] = v; api.typing(); drawChart(); }; i.onkeydown = e => { if (e.key === 'Enter') { const n = $(`input[data-r="${+i.dataset.r + 1}"][data-c="${i.dataset.c}"]`, el); n?.focus(); n?.select(); } }; i.onchange = renderDataSparks; i.onpaste = e => { const t = e.clipboardData.getData('text/plain'); if (t.includes('\t') || t.includes('\n')) { e.preventDefault(); pasteGrid(t, +i.dataset.r, +i.dataset.c); } }; });
  $('#addr').onclick = () => { doc.rows.push([`Neu ${doc.rows.length}`, ...doc.rows[0].slice(1).map(() => '')]); api.commit('Zeile'); render(); };
  $('#addc').onclick = () => { doc.rows.forEach((row, i) => row.push(i ? '' : `Reihe ${row.length}`)); api.commit('Reihe'); render(); };
  $('#delr').onclick = () => { if (doc.rows.length > 2) { doc.rows.pop(); api.commit('Zeile'); render(); } };
  $('#delc').onclick = () => { if (doc.rows[0].length > 2) { doc.rows.forEach(r => r.pop()); api.commit('Reihe'); render(); } };
  $('#swap').onclick = () => { doc.opt.swap = !doc.opt.swap; api.commit('Tauschen'); render(); };
  $('#paste').onclick = async () => { try { const t = await navigator.clipboard.readText(); pasteGrid(t, 0, 0, true); } catch { toast('Zwischenablage nicht lesbar. Bitte in eine Zelle einfügen (Strg+V).'); } };
}
function renderDataSparks() { $$('#data tbody tr').forEach((tr, i) => { const c = tr.querySelector('.sp'); if (c && !doc.opt.swap) c.innerHTML = spark(doc.rows[i + 1].slice(1).map(num)); }); }
function pasteGrid(t, r0, c0, replace) { const rows = t.replace(/\r/g, '').trim().split('\n').map(l => l.split(l.includes('\t') ? '\t' : ';')); if (replace) doc.rows = rows; else rows.forEach((row, i) => row.forEach((v, j) => { while (doc.rows.length <= r0 + i) doc.rows.push(doc.rows[0].map(() => '')); doc.rows.forEach(rr => { while (rr.length <= c0 + j) rr.push(''); }); doc.rows[r0 + i][c0 + j] = v; })); api.commit('Einfügen'); render(); }
function renderFmt() {
  const o = doc.opt; const el = $('#fmt'); const F = (k, l, h) => `<div class="field"><label>${l}</label>${h}</div>`;
  const sel = (k, opts) => `<select data-o="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(o[k] ?? '') === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const inp = (k, ph = '', type = 'text') => `<input data-o="${k}" type="${type}" value="${esc(o[k] ?? '')}" placeholder="${ph}">`;
  el.innerHTML = `<h3>Diagrammelemente</h3>${F('title', 'Titel', inp('title', 'Diagrammtitel'))}${F('xtitle', 'X-Achse', inp('xtitle', 'Achsentitel'))}${F('ytitle', 'Y-Achse', inp('ytitle', 'Achsentitel'))}
    ${F('legend', 'Legende', sel('legend', [['bottom', 'Unten'], ['right', 'Rechts'], ['none', 'Keine']]))}${F('labels', 'Beschriftung', sel('labels', [['none', 'Keine'], ['value', 'Wert'], ['pct', 'Prozent'], ['cat', 'Kategorie']]))}
    ${F('grid', 'Gitternetz', `<input type="checkbox" data-o="grid"${o.grid ? ' checked' : ''}>`)}${F('markers', 'Marker', `<input type="checkbox" data-o="markers"${o.markers !== false ? ' checked' : ''}>`)}
    <h3>Reihen</h3>${F('stack', 'Stapeln', sel('stack', [['none', 'Gruppiert'], ['stack', 'Gestapelt'], ['pct', '100 % gestapelt']]))}${F('gap', 'Lückenbreite', `<input type="range" min="5" max="90" data-o="gap" value="${o.gap ?? 40}">`)}${F('scheme', 'Farben', sel('scheme', Object.keys(SCHEMES).map(k => [k, k])))}
    ${F('explode', 'Kreis lösen', sel('explode', [['', 'Kein Segment'], ...series().cats.map((c, i) => [i, c])]))}
    <h3>Werteachse</h3>${F('ymin', 'Minimum', inp('ymin', 'auto'))}${F('ymax', 'Maximum', inp('ymax', 'auto'))}${F('log', 'Logarithmisch', `<input type="checkbox" data-o="log"${o.log ? ' checked' : ''}>`)}${F('reverse', 'Umkehren', `<input type="checkbox" data-o="reverse"${o.reverse ? ' checked' : ''}>`)}${F('numfmt', 'Zahlenformat', sel('numfmt', [['', 'Standard'], ['eur', 'Euro'], ['pct', 'Prozent'], ['k', 'Tausend']]))}
    <h3>Analyse</h3>${F('trend', 'Trendlinie', sel('trend', [['none', 'Keine'], ['linear', 'Linear'], ['exp', 'Exponentiell'], ['log', 'Logarithmisch'], ['poly', 'Polynomisch (2)'], ['pow', 'Potenz'], ['ma', 'Gleitender Durchschnitt']]))}${F('showEq', 'Gleichung, R²', `<input type="checkbox" data-o="showEq"${o.showEq ? ' checked' : ''}>`)}
    ${F('bins', 'Klassen', inp('bins', 'auto (Sturges)', 'number'))}${F('target', 'Ziel (KPI)', inp('target', 'z. B. 20000'))}
    <h3>Barrierefreiheit</h3>${F('alt', 'Alt-Text', inp('alt', 'Kurzbeschreibung'))}`;
  $$('[data-o]', el).forEach(i => i.oninput = i.onchange = () => { const k = i.dataset.o; o[k] = i.type === 'checkbox' ? i.checked : i.value; if (i.type === 'checkbox' || i.tagName === 'SELECT') api.commit('Format'); else api.typing(); drawChart(); });
}
async function toPNG(scale = 2) { const s = chartSVG(1200, 675, true); return new Promise((res, rej) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 1200 * scale; c.height = 675 * scale; const g = c.getContext('2d'); g.scale(scale, scale); g.drawImage(im, 0, 0); res(c); }; im.onerror = rej; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); }); }
const parseCSV = t => { t = t.replace(/^\uFEFF/, ''); const d = [';', '\t', ','].sort((a, b) => t.split('\n')[0].split(b).length - t.split('\n')[0].split(a).length)[0]; const rows = []; let row = [], f = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"' && t[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; } else if (c === '"') q = true; else if (c === d) { row.push(f); f = ''; } else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; } else f += c; } if (f || row.length) { row.push(f); rows.push(row); } return rows.filter(r => r.some(x => x !== '')); };
async function fromXlsx(buf) { const z = await unzip(buf); const dec = async n => z[n] ? new TextDecoder().decode(await z[n]()) : ''; const P = s => new DOMParser().parseFromString(s, 'application/xml'); const ss = [...P(await dec('xl/sharedStrings.xml') || '<sst/>').getElementsByTagName('si')].map(x => x.textContent); const sh = P(await dec('xl/worksheets/sheet1.xml')); const rows = []; for (const c of sh.getElementsByTagName('c')) { const m = /^([A-Z]+)(\d+)$/.exec(c.getAttribute('r')); let col = 0; for (const ch of m[1]) col = col * 26 + ch.charCodeAt(0) - 64; const r = +m[2] - 1; const v = c.getElementsByTagName('v')[0]?.textContent ?? c.textContent; (rows[r] ||= [])[col - 1] = c.getAttribute('t') === 's' ? ss[+v] : v; } const w = Math.max(...rows.filter(Boolean).map(r => r.length)); return rows.filter(Boolean).map(r => Array.from({ length: w }, (_, i) => r[i] ?? '')); }
const DEF = () => ({ type: 'column', stack: 'none', legend: 'bottom', labels: 'none', grid: true, markers: true, scheme: 'Open', gap: 40, trend: 'none', title: '', xtitle: '', ytitle: '', numfmt: '' });
const SAMPLE = () => ({ rows: [['Monat', 'Online', 'Laden', 'Großhandel'], ['Jan', '12400', '8100', '5300'], ['Feb', '13900', '8600', '5100'], ['Mär', '15100', '9050', '6200'], ['Apr', '14300', '8800', '6900'], ['Mai', '16850', '9900', '7400'], ['Jun', '18200', '10400', '7100']], opt: { ...DEF(), title: 'Umsatz nach Kanal, 1. Halbjahr 2026', ytitle: 'Euro', numfmt: 'eur', trend: 'linear', showEq: true, stack: 'stack' } });

// ---------- Menüband ----------
const gO = k => doc.opt[k];
const setO = (k, v, label = 'Format') => { if (v === '' || v === undefined) delete doc.opt[k]; else doc.opt[k] = v; api.commit(label); render(); };
const exportAs = ext => window.__openApp?.exportAs(ext);
async function askTxt(title, label, k) { const v = await ask(title, label, doc.opt[k] || ''); if (v != null) setO(k, v, title); }
async function pasteData() { const v = await dialog({ title: 'Daten einfügen', body: '<p class="mute">Zeilen mit Tabulator, Semikolon oder Komma getrennt (aus Excel/Sheets kopieren). Erste Zeile = Kopf.</p><textarea class="inp" id="pd" rows="10" style="height:auto;font-family:var(--mono)"></textarea>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Ersetzen', pri: true, value: d => $('#pd', d).value }] }); if (!v) return; pasteGrid(v, 0, 0, true); api.commit('Daten einfügen'); render(); }
function addRow() { doc.rows.push(Array(doc.rows[0].length).fill('')); api.commit('Zeile hinzufügen'); render(); }
function addCol() { doc.rows.forEach((r, i) => r.push(i ? '' : 'Reihe ' + r.length)); api.commit('Spalte hinzufügen'); render(); }
function delRow() { if (doc.rows.length > 2) { doc.rows.pop(); api.commit('Zeile entfernen'); render(); } }
function delCol() { if (doc.rows[0].length > 2) { doc.rows.forEach(r => r.pop()); api.commit('Spalte entfernen'); render(); } }
function sortRows(dir) { const [h, ...b] = doc.rows; b.sort((x, y) => (num(x[1]) - num(y[1])) * dir || String(x[0]).localeCompare(String(y[0]), 'de')); doc.rows = [h, ...b]; api.commit('Sortieren'); render(); }
function sortCats() { const [h, ...b] = doc.rows; b.sort((x, y) => String(x[0]).localeCompare(String(y[0]), 'de')); doc.rows = [h, ...b]; api.commit('Sortieren'); render(); }
function addSumCol() { const [h, ...b] = doc.rows; h.push('Summe'); b.forEach(r => r.push(String(r.slice(1, -0 || undefined).map(num).filter(isFinite).reduce((a, c) => a + c, 0)))); api.commit('Summenspalte'); render(); }
function addShareCol() { const [h, ...b] = doc.rows; const tot = b.reduce((a, r) => a + (num(r[1]) || 0), 0) || 1; h.push('Anteil'); b.forEach(r => r.push(String(Math.round((num(r[1]) || 0) / tot * 1000) / 10))); api.commit('Anteilsspalte'); render(); }
function roundVals(d) { const [h, ...b] = doc.rows; b.forEach(r => { for (let i = 1; i < r.length; i++) if (isFinite(num(r[i]))) r[i] = String(Math.round(num(r[i]) * 10 ** d) / 10 ** d); }); api.commit('Runden'); render(); }
function clearData() { doc.rows = [doc.rows[0], ...Array.from({ length: 4 }, () => Array(doc.rows[0].length).fill(''))]; api.commit('Daten leeren'); render(); }
const TYPE_BTN = [['column', 'Säule', 'chart'], ['bar', 'Balken', 'chart'], ['line', 'Linie', 'wave'], ['area', 'Fläche', 'wave'], ['pie', 'Kreis', 'ellipse'], ['doughnut', 'Ring', 'ellipse'], ['scatter', 'Punkte', 'grid'], ['bubble', 'Blase', 'ellipse'], ['combo', 'Kombi', 'chart'], ['waterfall', 'Wasserfall', 'chart'], ['histogram', 'Histogramm', 'chart'], ['kpi', 'KPI-Karte', 'star'], ['gauge', 'Messuhr', 'ellipse']];
const graphsRibbon = () => [
  { id: 'Start', groups: [
    { label: 'Diagrammtyp', items: TYPE_BTN.map(([k, l, i]) => B(i, l, () => { doc.opt.type = k; api.commit('Diagrammtyp'); render(); }, { on: () => doc.opt.type === k })) },
    { label: 'Gestapelt', items: [S('Stapeln', [['none', 'Gruppiert'], ['stack', 'Gestapelt'], ['pct', '100 % gestapelt']], () => gO('stack') || 'none', v => setO('stack', v, 'Stapeln'), { w: 128 })] },
    { label: 'Empfehlung', items: [M('sparkle', 'Empfohlen', () => analyse().tips.map(([t, why]) => ({ label: `${TYPES[t]}: ${why}`, run: () => { doc.opt.type = t; api.commit('Empfehlung'); render(); } })))] },
  ] },
  { id: 'Daten', groups: [
    { label: 'Tabelle', items: [B('plus', 'Zeile', addRow, { s: 1 }), B('plus', 'Spalte', addCol, { s: 1 }), B('trash', 'Zeile entfernen', delRow, { s: 1 }), B('trash', 'Spalte entfernen', delCol, { s: 1 })] },
    { label: 'Daten', items: [B('table', 'Daten einfügen', pasteData), B('eraser', 'Tabelle leeren', clearData), B('table', 'Zeilen/Spalten tauschen', () => setO('swap', !gO('swap'), 'Tauschen'), { on: () => !!gO('swap') })] },
    { label: 'Sortieren', rows: 3, items: [B('list', 'Rubriken A–Z', sortCats, { s: 1 }), B('list', 'Werte aufsteigend', () => sortRows(1), { s: 1 }), B('list', 'Werte absteigend', () => sortRows(-1), { s: 1 })] },
    { label: 'Berechnen', rows: 3, items: [B('plus', 'Summenspalte', addSumCol, { s: 1 }), B('plus', 'Anteilsspalte', addShareCol, { s: 1 }), M('sliders', 'Runden', [0, 1, 2].map(d => ({ label: `${d} Nachkommastellen`, run: () => roundVals(d) })), { s: 1 })] },
  ] },
  { id: 'Entwurf', groups: [
    { label: 'Farben', items: [S('Farbschema', Object.keys(SCHEMES).map(k => [k, k]), () => gO('scheme') || 'Open', v => setO('scheme', v, 'Farben'), { w: 110 })] },
    { label: 'Elemente', rows: 3, items: [B('grid', 'Gitternetz', () => setO('grid', !gO('grid'), 'Gitternetz'), { s: 1, on: () => !!gO('grid') }), B('ellipse', 'Marker', () => setO('markers', gO('markers') === false, 'Marker'), { s: 1, on: () => gO('markers') !== false }), S('Legende', [['bottom', 'Legende unten'], ['right', 'Legende rechts'], ['none', 'Keine Legende']], () => gO('legend') || 'bottom', v => setO('legend', v, 'Legende'), { w: 130 })] },
    { label: 'Säulen', items: [NUM('Lücke %', () => +(gO('gap') ?? 40), v => setO('gap', String(Math.max(5, Math.min(90, v))), 'Lücke'), 5, 90, 5, { w: 58 }), S('Kreis lösen', [['', 'Kein Segment'], ...series().cats.map((c, i) => [String(i), c])], () => String(gO('explode') ?? ''), v => setO('explode', v, 'Kreis lösen'), { w: 110 })] },
  ] },
  { id: 'Beschriftungen', groups: [
    { label: 'Titel', rows: 3, items: [B('text', 'Diagrammtitel', () => askTxt('Diagrammtitel', 'Titel', 'title'), { s: 1 }), B('text', 'Titel der X-Achse', () => askTxt('X-Achse', 'Titel', 'xtitle'), { s: 1 }), B('text', 'Titel der Y-Achse', () => askTxt('Y-Achse', 'Titel', 'ytitle'), { s: 1 })] },
    { label: 'Datenbeschriftungen', items: [S('Beschriftung', [['none', 'Keine'], ['value', 'Wert'], ['pct', 'Prozent'], ['cat', 'Kategorie']], () => gO('labels') || 'none', v => setO('labels', v, 'Beschriftung'), { w: 100 }), S('Zahlenformat', [['', 'Standard'], ['eur', 'Euro'], ['pct', 'Prozent'], ['k', 'Tausend']], () => gO('numfmt') || '', v => setO('numfmt', v, 'Zahlenformat'), { w: 100 })] },
    { label: 'Barrierefreiheit', items: [B('eye', 'Alternativtext', () => askTxt('Alternativtext', 'Kurzbeschreibung', 'alt'))] },
  ] },
  { id: 'Analyse', groups: [
    { label: 'Werteachse', items: [B('text', 'Minimum', () => askTxt('Minimum der Werteachse', 'Zahl (leer = automatisch)', 'ymin')), B('text', 'Maximum', () => askTxt('Maximum der Werteachse', 'Zahl (leer = automatisch)', 'ymax')), B('chart', 'Logarithmisch', () => setO('log', !gO('log'), 'Logarithmisch'), { on: () => !!gO('log') }), B('arrow', 'Umkehren', () => setO('reverse', !gO('reverse'), 'Umkehren'), { on: () => !!gO('reverse') })] },
    { label: 'Trendlinie', items: [S('Trendlinie', [['none', 'Keine'], ['linear', 'Linear'], ['exp', 'Exponentiell'], ['log', 'Logarithmisch'], ['poly', 'Polynomisch (2)'], ['pow', 'Potenz'], ['ma', 'Gleitender Durchschnitt']], () => gO('trend') || 'none', v => setO('trend', v, 'Trendlinie'), { w: 150 }), B('code', 'Gleichung, R²', () => setO('showEq', !gO('showEq'), 'Gleichung'), { on: () => !!gO('showEq') })] },
    { label: 'Weitere', items: [NUM('Klassen', () => +(gO('bins') || 0), v => setO('bins', v ? String(v) : '', 'Klassen'), 0, 60, 1, { w: 58 }), B('star', 'Ziel (KPI)', () => askTxt('Ziel', 'Zielwert', 'target'))] },
  ] },
  { id: 'Export', groups: [
    { label: 'Exportieren', items: [B('image', 'SVG', () => exportAs('svg')), B('image', 'PNG', () => exportAs('png')), B('page', 'PDF', () => exportAs('pdf')), B('table', 'CSV', () => exportAs('csv')), B('code', 'JSON', () => exportAs('json'))] },
    { label: 'Kopieren', items: [B('copy', 'SVG kopieren', async () => { try { await navigator.clipboard.writeText(chartSVG(1200, 675, true)); toast('SVG in der Zwischenablage'); } catch { toast('Zwischenablage nicht erlaubt'); } })] },
  ] },
  { id: 'Ansicht', groups: [
    { label: 'Bereiche', rows: 3, items: [B('table', 'Datenbereich', () => { $('#data').classList.toggle('hide'); }, { s: 1, on: () => !$('#data')?.classList.contains('hide') }), B('sliders', 'Formatbereich', () => { $('#fmt').classList.toggle('hide'); }, { s: 1, on: () => !$('#fmt')?.classList.contains('hide') }), B('eye', 'Empfehlungen', () => { $('#hints').classList.toggle('hide'); }, { s: 1, on: () => !$('#hints')?.classList.contains('hide') })] },
  ] },
];

createApp({
  id: 'opengraphs', ribbon: graphsRibbon, name: 'OpenGraphs', icon: '../../shared/icons/OpenGraphs.svg', accent: '#1590c9', sampleName: 'Umsatz nach Kanal',
  tagline: 'Aus Zahlen klare Diagramme machen, mit Empfehlungen, Trendlinien und sauberem Export.',
  keys: [['Zelle darunter', 'Enter'], ['Tabelle einfügen', 'Strg+V in einer Zelle'], ['Diagrammtyp wechseln', 'Leiste oben']],
  empty: () => ({ rows: [['Kategorie', 'Reihe 1'], ['A', '10'], ['B', '20'], ['C', '15']], opt: DEF() }), sample: SAMPLE,
  mount, load(d) { doc = d; doc.opt = { ...DEF(), ...doc.opt }; render(); }, get: () => doc,
  imports: [
    { label: 'CSV oder TSV (.csv, .tsv, .txt)', accept: '.csv,.tsv,.txt', run: async f => ({ rows: parseCSV(await readText(f)), opt: { ...DEF(), title: f.name.replace(/\.[^.]+$/, '') } }) },
    { label: 'Excel, erstes Blatt (.xlsx)', accept: '.xlsx', run: async f => ({ rows: await fromXlsx(await readBuf(f)), opt: { ...DEF(), title: f.name.replace(/\.[^.]+$/, '') } }) },
    { label: 'OpenGraphs-Datei (.json)', accept: '.json', run: async f => { const d = JSON.parse(await readText(f)); if (Array.isArray(d)) { const keys = Object.keys(d[0] || {}); return { rows: [keys, ...d.map(o => keys.map(k => o[k]))], opt: DEF() }; } if (!d.rows) throw new Error('Unbekanntes Format'); return d; } },
  ],
  exports: [
    { label: 'Vektorgrafik (.svg)', ext: 'svg', mime: 'image/svg+xml', run: () => chartSVG(1200, 675, true) },
    { label: 'Bild (.png, 2400 × 1350)', ext: 'png', mime: 'image/png', run: async () => new Promise(async r => (await toPNG()).toBlob(r, 'image/png')) },
    { label: 'PDF (.pdf)', ext: 'pdf', mime: 'application/pdf', run: async () => { const c = await toPNG(); const pdf = new PDF({ margin: 0 }); pdf.pages = []; pdf.newPage(842, 474); pdf.image(c.toDataURL('image/jpeg', .92), c.width, c.height, 842, 474, 0, 0); return pdf.blob(); } },
    { label: 'Daten als CSV (.csv)', ext: 'csv', mime: 'text/csv', run: d => '\uFEFF' + d.rows.map(r => r.map(v => /[;"\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v).join(';')).join('\r\n') },
    { label: 'OpenGraphs-Datei (.json)', ext: 'json', mime: 'application/json', run: d => JSON.stringify(d, null, 1) },
  ],
});
