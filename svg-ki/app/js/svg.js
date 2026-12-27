// Tokensprache: Grammatik und Umwandlung in SVG (gleich wie svgki/grammatik.py und svgki/svg.py)
(function (G) {
  const BOS = 1, SVGT = 2, EOS = 3;
  const STILE = { linie: 4, flaeche: 5, duo: 6, farbe: 7, skizze: 8, logo: 9, buchstabe: 10, clipart: 11 };
  const FILL = 16, GRAD = 17, STROKE = 18, STROKEB = 19, CIRCLE = 20, ELLIPSE = 21, RECT = 22, M = 23, L = 24, C = 25, Z = 26, HOLE = 27;
  const OP0 = 28, DIR0 = 37, CUR = 64, PAL0 = 65, N0 = 384, NMIN = -8, NMAX = 248, TXT0 = 641;
  const num = v => N0 + Math.min(Math.max(Math.round(v), NMIN), NMAX) - NMIN, val = t => t - N0 + NMIN;
  const S_CMD = 1, S_COL = 2, S_OP = 3, S_W = 4, S_R = 13, S_RY = 14, S_RC = 15;
  const ARGS = { [FILL]: [2], [GRAD]: [2, 2, 3], [STROKE]: [2, 4], [STROKEB]: [2, 4], [CIRCLE]: [11, 12, 13], [ELLIPSE]: [11, 12, 13, 14],
    [RECT]: [5, 6, 13, 14, 15], [M]: [5, 6], [L]: [5, 6], [C]: [7, 8, 9, 10, 5, 6], [Z]: [], [HOLE]: [] };
  const bereich = (a, b) => m => { m.fill(1, a, b); return m; };
  const PAINT = [FILL, GRAD, STROKE, STROKEB], FORM = [CIRCLE, ELLIPSE, RECT, M];
  class Zustand {
    constructor(npal) { this.npal = npal; this.q = []; this.nach = 'start'; this.pfad = false; this.farbe = 0; this.opt = false; this.segs = 0; }
    get slot() { return this.q.length ? this.q[0] : S_CMD; }
    maske(m) {
      m.fill(0);
      const setze = (...l) => { for (const k of l) m[k] = 1; };
      const op = () => { if (this.opt) m.fill(1, OP0, DIR0); };
      if (this.q.length) {
        const k = this.q[0];
        if (k === S_COL) bereich(CUR, PAL0 + this.npal)(m);
        else if (k === S_OP) bereich(DIR0, DIR0 + 9)(m);
        else if (k === S_W || k === S_R || k === S_RY) bereich(num(1), num(NMAX) + 1)(m);
        else if (k === S_RC) bereich(num(0), num(NMAX) + 1)(m);
        else bereich(num(NMIN), num(NMAX) + 1)(m);
        op(); return m;
      }
      if (this.nach === 'start') { setze(...PAINT); return m; }
      if (this.nach === 'farbe') { setze(...FORM); if (this.farbe === 1) setze(STROKE, STROKEB); op(); return m; }
      if (this.nach === 'loch') { setze(...FORM); return m; }
      if (this.pfad) { setze(L, C); if (this.segs) setze(Z, M, HOLE, CIRCLE, ELLIPSE, RECT, EOS, ...PAINT); return m; }
      setze(...FORM, ...PAINT, HOLE, EOS); return m;
    }
    schritt(t) {
      if (t >= OP0 && t < DIR0 && this.opt) { this.opt = false; return; }
      if (this.q.length) {
        const k = this.q.shift(); this.opt = false;
        if (k === S_COL && (!this.q.length || this.q[0] === S_W)) this.opt = true;
        if (k === S_OP && !this.q.length) this.opt = true;
        return;
      }
      this.opt = false;
      if (t === FILL || t === GRAD) { this.nach = 'farbe'; this.farbe = 1; this.pfad = false; }
      else if (t === STROKE || t === STROKEB) { this.nach = 'farbe'; this.farbe = 2; this.pfad = false; }
      else if (t === HOLE) { this.nach = 'loch'; this.pfad = false; }
      else if (t === CIRCLE || t === ELLIPSE || t === RECT) { this.nach = 'form'; this.pfad = false; }
      else if (t === M) { this.nach = 'form'; this.pfad = true; this.segs = 0; }
      else if (t === L || t === C) this.segs++;
      else if (t === Z) this.pfad = false;
      this.q = (ARGS[t] || []).slice();
    }
  }
  function parse(t) {
    const ebenen = []; let fill = null, stroke = null, offen = false, loch = false, i = 0, form = null;
    const neu = f => { offen = false; if (loch && ebenen.length) ebenen[ebenen.length - 1].formen.push(f); else ebenen.push({ fill, stroke, formen: [f] }); loch = false; };
    const op = () => { if (i < t.length && t[i] >= OP0 && t[i] < DIR0) { i++; return (t[i - 1] - OP0 + 1) / 10; } return 1; };
    const da = n => i + n <= t.length;
    while (i < t.length) {
      const k = t[i++];
      if (k === EOS) break;
      if (k === FILL || k === GRAD || k === STROKE || k === STROKEB) {
        if (!offen) { fill = null; stroke = null; }
        offen = true;
        if (k === FILL) { if (!da(1)) break; const c = t[i++]; fill = ['c', c, op()]; }
        else if (k === GRAD) { if (!da(3)) break; const a = t[i], b = t[i + 1], r = t[i + 2]; i += 3; fill = ['g', a, b, r - DIR0, op()]; }
        else { if (!da(1)) break; const c = t[i++]; const o = op(); if (!da(1)) break; stroke = [c, o, val(t[i]), k === STROKE]; i++; }
      } else if (k === HOLE) loch = true;
      else if (k === CIRCLE || k === ELLIPSE || k === RECT) {
        const n = k === CIRCLE ? 3 : k === ELLIPSE ? 4 : 5; if (!da(n)) break;
        const v = t.slice(i, i + n).map(val); i += n; neu({ art: k === CIRCLE ? 'kreis' : k === ELLIPSE ? 'ellipse' : 'rechteck', v, seg: [], zu: false }); form = null;
      } else if (k === M) { if (!da(2)) break; form = { art: 'pfad', v: [val(t[i]), val(t[i + 1])], seg: [], zu: false }; i += 2; neu(form); }
      else if (k === L && form) { if (!da(2)) break; form.seg.push([val(t[i]), val(t[i + 1])]); i += 2; }
      else if (k === C && form) { if (!da(6)) break; form.seg.push(t.slice(i, i + 6).map(val)); i += 6; }
      else if (k === Z && form) { form.zu = true; form = null; }
    }
    return ebenen;
  }
  function glatt(f, winkel = 9) {
    const pts = [f.v.slice()].concat(f.seg.map(s => s.slice(-2))), n = f.seg.length, seg = f.seg.map(s => s.slice());
    const rund = f.zu && n > 1 && pts[n][0] === pts[0][0] && pts[n][1] === pts[0][1];
    for (let a = 0; a < (rund ? n : n - 1); a++) {
      const b = (a + 1) % n, A = seg[a], B = seg[b], p = pts[a + 1];
      const h1 = A.length === 6 ? [A[2] - p[0], A[3] - p[1]] : [pts[a][0] - p[0], pts[a][1] - p[1]];
      let h2;
      if (B.length === 6) h2 = [B[0] - p[0], B[1] - p[1]];
      else { const q = pts[!rund ? (a + 2) % (n + 1) : b + 1]; h2 = [q[0] - p[0], q[1] - p[1]]; }
      const l1 = Math.hypot(...h1), l2 = Math.hypot(...h2);
      if (l1 < 2 || l2 < 2 || (A.length === 2 && B.length === 2)) continue;
      const u = [-h1[0] / l1, -h1[1] / l1], v = [h2[0] / l2, h2[1] / l2], co = u[0] * v[0] + u[1] * v[1];
      if (co < Math.cos((winkel + 40 / Math.min(l1, l2)) * Math.PI / 180) || co > 0.99999) continue;
      let d;
      if (A.length === 2) d = u; else if (B.length === 2) d = v;
      else { d = [u[0] * l1 + v[0] * l2, u[1] * l1 + v[1] * l2]; const q = Math.hypot(...d); d = [d[0] / q, d[1] / q]; }
      if (A.length === 6) { A[2] = p[0] - d[0] * l1; A[3] = p[1] - d[1] * l1; }
      if (B.length === 6) { B[0] = p[0] + d[0] * l2; B[1] = p[1] + d[1] * l2; }
    }
    return seg;
  }
  const z = v => { let s = (v / 10).toFixed(2).replace(/0+$/, '').replace(/\.$/, ''); return s === '-0' || s === '' ? '0' : s; };
  function pfad(f) {
    if (f.art === 'kreis' || f.art === 'ellipse') {
      const [cx, cy, rx] = f.v, ry = f.art === 'ellipse' ? f.v[3] : rx;
      return `M${z(cx - rx)} ${z(cy)}a${z(rx)} ${z(ry)} 0 1 1 ${z(2 * rx)} 0a${z(rx)} ${z(ry)} 0 1 1 ${z(-2 * rx)} 0Z`;
    }
    if (f.art === 'rechteck') {
      const [x, y, w, h] = f.v; const r = Math.max(0, Math.min(f.v[4], w / 2, h / 2));
      if (r < 0.5) return `M${z(x)} ${z(y)}H${z(x + w)}V${z(y + h)}H${z(x)}Z`;
      const a = `a${z(r)} ${z(r)} 0 0 1`;
      return `M${z(x + r)} ${z(y)}H${z(x + w - r)}${a} ${z(r)} ${z(r)}V${z(y + h - r)}${a} ${z(-r)} ${z(r)}H${z(x + r)}${a} ${z(-r)} ${z(-r)}V${z(y + r)}${a} ${z(r)} ${z(-r)}Z`;
    }
    let d = `M${z(f.v[0])} ${z(f.v[1])}`;
    if (f.seg.length === 1 && f.seg[0].length === 2 && f.seg[0][0] === f.v[0] && f.seg[0][1] === f.v[1]) return d + 'h.01';
    let p = f.v;
    for (const s of glatt(f)) {
      if (s.length === 2) d += s[1] === p[1] ? `H${z(s[0])}` : s[0] === p[0] ? `V${z(s[1])}` : `L${z(s[0])} ${z(s[1])}`;
      else d += 'C' + s.map(z).join(' ');
      p = s.slice(-2);
    }
    return d + (f.zu ? 'Z' : '');
  }
  function toSvg(t, PAL, groesse) {
    const defs = [], body = [], grads = new Map();
    const farbe = c => c === CUR ? 'currentColor' : (c - PAL0 >= 0 && c - PAL0 < PAL.length) ? PAL[c - PAL0] : '#000';
    for (const e of parse(t)) {
      let a = ''; const f = e.fill, s = e.stroke;
      if (!f) a += ' fill="none"';
      else if (f[0] === 'c') a += ` fill="${farbe(f[1])}"` + (f[2] < 1 ? ` fill-opacity="${f[2]}"` : '');
      else {
        const key = f.slice(1, 4).join(',');
        if (!grads.has(key)) {
          const g = 'v' + (grads.size + 1); grads.set(key, g);
          const st = `<stop stop-color="${farbe(f[1])}"/><stop offset="1" stop-color="${farbe(f[2])}"/>`;
          if (f[3] === 8) defs.push(`<radialGradient id="${g}">${st}</radialGradient>`);
          else {
            const c = Math.cos(45 * f[3] * Math.PI / 180), q = Math.sin(45 * f[3] * Math.PI / 180), m = .5 / Math.max(Math.abs(c), Math.abs(q));
            const x = [-c * m, -q * m, c * m, q * m].map(k => (.5 + k).toFixed(2).replace(/0+$/, '').replace(/\.$/, ''));
            defs.push(`<linearGradient id="${g}" x1="${x[0]}" y1="${x[1]}" x2="${x[2]}" y2="${x[3]}">${st}</linearGradient>`);
          }
        }
        a += ` fill="url(#${grads.get(key)})"` + (f[4] < 1 ? ` fill-opacity="${f[4]}"` : '');
      }
      if (s) a += ` stroke="${farbe(s[0])}"` + (s[1] < 1 ? ` stroke-opacity="${s[1]}"` : '') + ` stroke-width="${z(s[2])}"` + (s[3] ? ' stroke-linecap="round" stroke-linejoin="round"' : '');
      const fs = e.formen, o = fs[0];
      if (fs.length === 1 && o.art === 'kreis') body.push(`<circle cx="${z(o.v[0])}" cy="${z(o.v[1])}" r="${z(o.v[2])}"${a}/>`);
      else if (fs.length === 1 && o.art === 'ellipse') body.push(`<ellipse cx="${z(o.v[0])}" cy="${z(o.v[1])}" rx="${z(o.v[2])}" ry="${z(o.v[3])}"${a}/>`);
      else if (fs.length === 1 && o.art === 'rechteck') body.push(`<rect x="${z(o.v[0])}" y="${z(o.v[1])}" width="${z(o.v[2])}" height="${z(o.v[3])}"` + (o.v[4] > 0 ? ` rx="${z(o.v[4])}"` : '') + a + '/>');
      else body.push(`<path${fs.length > 1 ? ' fill-rule="evenodd"' : ''} d="${fs.map(pfad).join('')}"${a}/>`);
    }
    const g = groesse ? ` width="${groesse}" height="${groesse}"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg"${g} viewBox="0 0 24 24">` + (defs.length ? `<defs>${defs.join('')}</defs>` : '') + '\n  ' + body.join('\n  ') + '\n</svg>';
  }
  const WORT_STIL = [['logo', /(?<![a-zäöüß])logos?(?![a-zäöüß])|monogramm?(?![a-zäöüß])/], ['skizze', /skizze|sketch|gezeichnet|hand-?drawn|doodle/], ['linie', /outline|linien|umriss|line icon/], ['clipart', /clip ?art/]];
  const stilAusText = t => (WORT_STIL.find(([, r]) => r.test(t.toLowerCase())) || [null])[0];
  G.SvgKi = { BOS, SVGT, EOS, STILE, TXT0, S_CMD, Zustand, parse, toSvg, stilAusText };
})(globalThis);
