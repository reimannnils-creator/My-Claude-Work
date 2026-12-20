// Gemeinsamer SVG-Diagrammzeichner (OpenSheets, OpenSlides, OpenGraphs, OpenDocs)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const CHCOL = ['#4c8dff', '#ff8a3d', '#34c759', '#af52de', '#ff3b30', '#5ac8fa', '#ffcc00', '#8e8e93'];
// data: { cats:[…], hdr:[Reihennamen], ser:[[Werte…]…] }, ch: { type, title, bg }
export function chartInner(data, ch, W = 520, H = 320) {
  const { cats, hdr, ser } = data;
  const ml = 46, mr = 14, mt = ch.title ? 34 : 14, mb = 40, w = W - ml - mr, h = H - mt - mb; const all = ser.flat(); const mx = Math.max(0, ...all), mn = Math.min(0, ...all); const rng = (mx - mn) || 1;
  const y = v => mt + h - (v - mn) / rng * h; const n = cats.length || 1; const t = ch.type;
  let g = `<rect width="${W}" height="${H}" fill="${ch.bg || '#ffffff'}"/>`; if (ch.title) g += `<text x="${W / 2}" y="20" text-anchor="middle" font-size="14" font-weight="600" fill="#222">${esc(ch.title)}</text>`;
  if (t === 'pie' || t === 'ring') {
    const s0 = ser[0] || [], tot = s0.reduce((p, q) => p + Math.max(0, q), 0) || 1; const cx = W / 2, cy = mt + h / 2, R = Math.min(w, h) / 2; let ang = -Math.PI / 2;
    s0.forEach((v, i) => { const da = Math.max(0, v) / tot * Math.PI * 2; const x1 = cx + R * Math.cos(ang), y1 = cy + R * Math.sin(ang), x2 = cx + R * Math.cos(ang + da), y2 = cy + R * Math.sin(ang + da); g += `<path d="M${cx} ${cy}L${x1} ${y1}A${R} ${R} 0 ${da > Math.PI ? 1 : 0} 1 ${x2} ${y2}Z" fill="${CHCOL[i % 8]}" stroke="#fff"/>`; const mid = ang + da / 2; if (da > .25) g += `<text x="${cx + R * .62 * Math.cos(mid)}" y="${cy + R * .62 * Math.sin(mid)}" text-anchor="middle" font-size="11" fill="#fff">${Math.round(v / tot * 100)} %</text>`; ang += da; });
    if (t === 'ring') g += `<circle cx="${cx}" cy="${cy}" r="${R * .5}" fill="${ch.bg || '#fff'}"/>`;
    g += cats.map((c, i) => `<g transform="translate(${10},${mt + i * 15})"><rect width="9" height="9" fill="${CHCOL[i % 8]}"/><text x="13" y="9" font-size="10" fill="#444">${esc(String(c))}</text></g>`).join(''); return g;
  }
  for (let i = 0; i <= 4; i++) { const v = mn + rng * i / 4, yy = y(v); g += `<line x1="${ml}" x2="${W - mr}" y1="${yy}" y2="${yy}" stroke="#e3e5e8"/><text x="${ml - 6}" y="${yy + 3}" text-anchor="end" font-size="10" fill="#666">${Math.round(v * 100) / 100}</text>`; }
  if (t === 'bar') { const bh = h / n; ser.forEach((s, si) => s.forEach((v, i) => { const bw = bh * .7 / ser.length; g += `<rect x="${ml}" y="${mt + i * bh + bh * .15 + si * bw}" width="${Math.max(0, (v - mn) / rng * w)}" height="${bw}" fill="${CHCOL[si % 8]}"/>`; })); cats.forEach((c, i) => g += `<text x="${ml - 6}" y="${mt + i * bh + bh / 2 + 3}" text-anchor="end" font-size="10" fill="#555">${esc(String(c).slice(0, 8))}</text>`); }
  else if (t === 'scatter') { const xs = ser[0] || []; const xr = Math.max(...xs, 1); ser.slice(1).forEach((s, si) => s.forEach((v, i) => g += `<circle cx="${ml + xs[i] / xr * w}" cy="${y(v)}" r="4" fill="${CHCOL[si % 8]}"/>`)); if (ser.length === 1) ser[0].forEach((v, i) => g += `<circle cx="${ml + (i + .5) / n * w}" cy="${y(v)}" r="4" fill="${CHCOL[0]}"/>`); }
  else {
    const bw = w / n;
    ser.forEach((s, si) => {
      if (t === 'line' || t === 'area') { const pts = s.map((v, i) => `${ml + (i + .5) * bw},${y(v)}`); if (t === 'area') g += `<polygon points="${ml + .5 * bw},${y(0)} ${pts.join(' ')} ${ml + (n - .5) * bw},${y(0)}" fill="${CHCOL[si % 8]}" opacity=".35"/>`; g += `<polyline points="${pts.join(' ')}" fill="none" stroke="${CHCOL[si % 8]}" stroke-width="2.5"/>` + s.map((v, i) => `<circle cx="${ml + (i + .5) * bw}" cy="${y(v)}" r="3" fill="${CHCOL[si % 8]}"/>`).join(''); }
      else s.forEach((v, i) => { const sw = bw * .72 / ser.length; g += `<rect x="${ml + i * bw + bw * .14 + si * sw}" y="${Math.min(y(v), y(0))}" width="${sw}" height="${Math.abs(y(v) - y(0))}" fill="${CHCOL[si % 8]}"/>`; });
    });
    cats.forEach((c, i) => g += `<text x="${ml + (i + .5) * bw}" y="${H - mb + 14}" text-anchor="middle" font-size="10" fill="#555">${esc(String(c).slice(0, 10))}</text>`);
  }
  if (ser.length > 1 || hdr.length === 1) g += hdr.map((hh, i) => `<g transform="translate(${ml + i * 90},${H - 12})"><rect width="9" height="9" y="-9" fill="${CHCOL[i % 8]}"/><text x="13" font-size="10" fill="#444">${esc(hh.slice(0, 12))}</text></g>`).join('');
  return g;
}
