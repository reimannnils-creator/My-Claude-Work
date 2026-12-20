// QR-Code-Erzeugung (Bytemodus, Fehlerkorrektur M, Version 1–10, bis 213 Bytes). Ohne Fremdcode.
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
function rsGen(n) { let g = [1]; for (let i = 0; i < n; i++) { const ng = new Array(g.length + 1).fill(0); g.forEach((c, j) => { ng[j] ^= c; ng[j + 1] ^= mul(c, EXP[i]); }); g = ng; } return g; }
function rsEc(data, n) { const g = rsGen(n), r = new Array(n).fill(0); for (const d of data) { const f = d ^ r[0]; r.shift(); r.push(0); if (f) for (let i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f); } return r; }
// Version: [Gesamtcodewörter, EC je Block, [[Anzahl, Daten je Block], …], Ausrichtungsmuster]
const VER = [null, [26, 10, [[1, 16]], []], [44, 16, [[1, 28]], [6, 18]], [70, 26, [[1, 44]], [6, 22]], [100, 18, [[2, 32]], [6, 26]], [134, 24, [[2, 43]], [6, 30]], [172, 16, [[4, 27]], [6, 34]],
  [196, 18, [[4, 31]], [6, 22, 38]], [242, 22, [[2, 38], [2, 39]], [6, 24, 42]], [292, 22, [[3, 36], [2, 37]], [6, 26, 46]], [346, 26, [[4, 43], [1, 44]], [6, 28, 50]]];
const dataCap = v => VER[v][2].reduce((s, [n, d]) => s + n * d, 0);
const bch = (v, g, deg) => { let d = v << deg; const gl = Math.floor(Math.log2(g)); for (let i = Math.floor(Math.log2(d || 1)); i >= gl; i--) if ((d >> i) & 1) d ^= g << (i - gl); return d; };
const MASKS = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => (r * c) % 2 + (r * c) % 3 === 0, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0];

export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1; for (; v <= 10; v++) { const cc = v >= 10 ? 16 : 8; if (Math.ceil((4 + cc + 8 * bytes.length) / 8) <= dataCap(v)) break; }
  if (v > 10) throw new Error('Adresse zu lang für den QR-Code (höchstens 213 Zeichen)');
  const [total, ecLen, groups, align] = VER[v], cap = dataCap(v), bits = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  put(4, 4); put(bytes.length, v >= 10 ? 16 : 8); bytes.forEach(b => put(b, 8));
  for (let i = 0; i < 4 && bits.length < cap * 8; i++) bits.push(0); while (bits.length % 8) bits.push(0);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0; cw.length < cap; p ^= 1) cw.push(p ? 0x11 : 0xec);
  const blocks = []; let o = 0; for (const [n, d] of groups) for (let i = 0; i < n; i++) { const dat = cw.slice(o, o + d); o += d; blocks.push({ dat, ec: rsEc(dat, ecLen) }); }
  const out = []; const maxD = Math.max(...blocks.map(b => b.dat.length));
  for (let i = 0; i < maxD; i++) blocks.forEach(b => i < b.dat.length && out.push(b.dat[i]));
  for (let i = 0; i < ecLen; i++) blocks.forEach(b => out.push(b.ec[i]));
  if (out.length !== total) throw new Error('QR-Aufbau fehlerhaft');
  const stream = []; out.forEach(b => { for (let i = 7; i >= 0; i--) stream.push((b >> i) & 1); });
  const n = 17 + 4 * v, fn = Array.from({ length: n }, () => new Array(n).fill(false)), base = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (r, c, val, f = true) => { if (r < 0 || c < 0 || r >= n || c >= n) return; base[r][c] = val; if (f) fn[r][c] = true; };
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) { const rr = r0 + r, cc = c0 + c; const d = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)); set(rr, cc, d); }
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const r of align) for (const c of align) { const L = align.at(-1); if ((r === 6 && c === 6) || (r === 6 && c === L) || (r === L && c === 6)) continue; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1); }
  set(n - 8, 8, true);
  for (let i = 0; i < 15; i++) { // Formatbereiche reservieren
    if (i < 6) set(i, 8, false); else if (i < 8) set(i + 1, 8, false); else set(n - 15 + i, 8, false);
    if (i < 8) set(8, n - i - 1, false); else if (i < 9) set(8, 7, false); else set(8, 15 - i - 1, false);
  }
  set(n - 8, 8, true);
  if (v >= 7) { const vb = (v << 12) | bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const m = ((vb >> i) & 1) === 1; set(Math.floor(i / 3), i % 3 + n - 11, m); set(i % 3 + n - 11, Math.floor(i / 3), m); } }
  const build = mask => {
    const m = base.map(r => r.slice()); let k = 0, up = true;
    for (let col = n - 1; col > 0; col -= 2) { if (col === 6) col--; for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (const c of [col, col - 1]) { if (fn[r][c]) continue; const bit = k < stream.length ? stream[k] : 0; k++; m[r][c] = !!bit !== MASKS[mask](r, c); } } up = !up; }
    const fd = (0 << 3) | mask, fb = ((fd << 10) | bch(fd, 0x537, 10)) ^ 0x5412;
    for (let i = 0; i < 15; i++) { const b = ((fb >> i) & 1) === 1;
      if (i < 6) m[i][8] = b; else if (i < 8) m[i + 1][8] = b; else m[n - 15 + i][8] = b;
      if (i < 8) m[8][n - i - 1] = b; else if (i < 9) m[8][7] = b; else m[8][15 - i - 1] = b; }
    m[n - 8][8] = true; return m;
  };
  const penalty = m => { let p = 0; for (let t = 0; t < 2; t++) for (let a = 0; a < n; a++) { let run = 1; for (let b = 1; b < n; b++) { const x = t ? m[b][a] : m[a][b], y = t ? m[b - 1][a] : m[a][b - 1]; if (x === y) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) if (m[r][c] === m[r + 1][c] && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c + 1]) p += 3;
    const dark = m.flat().filter(Boolean).length; p += Math.floor(Math.abs(dark * 20 / (n * n) - 10)) * 10; return p; };
  let best = null, bp = Infinity; for (let mk = 0; mk < 8; mk++) { const m = build(mk); const p = penalty(m); if (p < bp) { bp = p; best = m; } }
  return best;
}
export function qrSvg(text, px = 6) {
  const m = qrMatrix(text), n = m.length, q = 4; let d = '';
  m.forEach((row, r) => { let c = 0; while (c < n) { if (row[c]) { let e = c; while (e < n && row[e]) e++; d += `M${c + q} ${r + q}h${e - c}v1h${-(e - c)}z`; c = e; } else c++; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" width="${(n + 2 * q) * px}" height="${(n + 2 * q) * px}" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
