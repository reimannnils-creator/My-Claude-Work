// Minimaler PDF-Schreiber ohne Abhängigkeiten: Textblöcke (Helvetica, WinAnsi), Seitenumbruch, einfache Linien und JPEG/PNG-Bilder über Canvas.
// Verwendet von OpenDocs, OpenNotes, OpenForms, OpenSlides (Folienbilder) und OpenGraphs.
const W = 595.28, H = 841.89; // A4 in pt
const WIDTH = { // Helvetica-Breiten (1/1000 em) für ASCII; Rest geschätzt
  ' ': 278, '!': 278, '"': 355, '#': 556, '$': 556, '%': 889, '&': 667, "'": 191, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
  ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015, I: 278, J: 500, M: 833, W: 944, f: 278, i: 222, j: 222, l: 222, m: 833, r: 333, t: 278, w: 722,
};
const cw = (c, bold) => { let w = WIDTH[c] ?? (/[0-9]/.test(c) ? 556 : /[A-Z]/.test(c) ? 667 : /[a-z]/.test(c) ? 556 : 600); return bold ? w * 1.06 : w; };
export const textWidth = (s, size, bold) => [...s].reduce((a, c) => a + cw(c, bold), 0) * size / 1000;
function winAnsi(s) { // Latin-1-Teilmenge + typografische Zeichen
  const map = { '€': 128, '‚': 130, '„': 132, '…': 133, '–': 150, '—': 151, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '™': 153 };
  let out = '';
  for (const ch of s) { let c = map[ch] ?? ch.charCodeAt(0); if (c > 255) c = 63; const x = String.fromCharCode(c); out += x === '(' || x === ')' || x === '\\' ? '\\' + x : x; }
  return out;
}
function wrap(text, size, bold, maxW) {
  const lines = []; for (const para of String(text).split('\n')) {
    let line = ''; for (const word of para.split(/(\s+)/)) {
      const t = line + word; if (textWidth(t, size, bold) > maxW && line.trim()) { lines.push(line.trimEnd()); line = word.trimStart(); } else line = t;
    } lines.push(line);
  } return lines;
}
export class PDF {
  constructor({ margin = 56 } = {}) { this.m = margin; this.pages = []; this.images = []; this.newPage(); }
  newPage(w = W, h = H) { this.page = { w, h, ops: [] }; this.pages.push(this.page); this.y = h - this.m; }
  ensure(h) { if (this.y - h < this.m) this.newPage(this.page.w, this.page.h); }
  text(str, { size = 11, bold = false, gap = 4, indent = 0, color = [0, 0, 0], bullet = '' } = {}) {
    const maxW = this.page.w - 2 * this.m - indent; const lh = size * 1.32;
    const lines = wrap(str, size, bold, maxW);
    lines.forEach((ln, i) => {
      this.ensure(lh); this.y -= lh;
      const x = this.m + indent;
      if (bullet && i === 0) this.page.ops.push(`BT /F${bold ? 2 : 1} ${size} Tf ${color.join(' ')} rg ${x - 12} ${this.y.toFixed(2)} Td (${winAnsi(bullet)}) Tj ET`);
      this.page.ops.push(`BT /F${bold ? 2 : 1} ${size} Tf ${color.join(' ')} rg ${x} ${this.y.toFixed(2)} Td (${winAnsi(ln)}) Tj ET`);
    });
    this.y -= gap; return this;
  }
  rule() { this.ensure(10); this.y -= 6; this.page.ops.push(`0.8 0.8 0.8 RG 0.6 w ${this.m} ${this.y} m ${this.page.w - this.m} ${this.y} l S`); this.y -= 6; return this; }
  // Bild als JPEG (dataURL 'data:image/jpeg;base64,…'), Breite/Höhe in pt
  image(jpegDataURL, pxW, pxH, w, h, x, y) {
    const bin = atob(jpegDataURL.split(',')[1]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const id = this.images.length; this.images.push({ bytes, pxW, pxH });
    if (x == null) { this.ensure(h); this.y -= h; x = this.m; y = this.y; this.y -= 6; }
    this.page.ops.push(`q ${w} 0 0 ${h} ${x} ${y} cm /Im${id} Do Q`); return this;
  }
  blob() {
    const enc = new TextEncoder(); const chunks = []; const offs = []; let len = 0; let n = 0;
    const push = b => { const u = typeof b === 'string' ? latin1(b) : b; chunks.push(u); len += u.length; };
    const latin1 = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
    const obj = (body) => { n++; offs[n] = len; push(`${n} 0 obj\n`); if (typeof body === 'function') body(); else push(body); push('\nendobj\n'); return n; };
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const f1 = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const imgIds = this.images.map(im => obj(() => { push(`<< /Type /XObject /Subtype /Image /Width ${im.pxW} /Height ${im.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`); push(im.bytes); push('\nendstream'); }));
    const xo = imgIds.length ? `/XObject << ${imgIds.map((id, i) => `/Im${i} ${id} 0 R`).join(' ')} >>` : '';
    const pagesId = n + this.pages.length * 2 + 1;
    const kids = [];
    for (const p of this.pages) {
      const s = p.ops.join('\n');
      const c = obj(`<< /Length ${latin1(s).length} >>\nstream\n${s}\nendstream`);
      kids.push(obj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${p.w} ${p.h}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> ${xo} >> /Contents ${c} 0 R >>`));
    }
    obj(`<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`);
    const cat = obj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
    const xref = len; push(`xref\n0 ${n + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= n; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<< /Size ${n + 1} /Root ${cat} 0 R >>\nstartxref\n${xref}\n%%EOF`);
    void enc; return new Blob(chunks, { type: 'application/pdf' });
  }
}
// Blöcke aus HTML (h1-h3, p, li, blockquote, pre, table) in PDF übertragen
export function htmlToPdf(root, title) {
  const pdf = new PDF();
  if (title) pdf.text(title, { size: 20, bold: true, gap: 10 });
  const walk = el => {
    for (const n of el.children) {
      const t = n.tagName, txt = n.innerText ?? n.textContent;
      if (/^H[1-3]$/.test(t)) pdf.text(txt, { size: { H1: 18, H2: 15, H3: 13 }[t], bold: true, gap: 6 });
      else if (t === 'UL' || t === 'OL') [...n.children].forEach((li, i) => pdf.text(li.innerText, { indent: 16, bullet: t === 'OL' ? `${i + 1}.` : '•' }));
      else if (t === 'BLOCKQUOTE') pdf.text(txt, { indent: 16, color: [0.35, 0.35, 0.35] });
      else if (t === 'PRE') pdf.text(txt, { size: 9.5, indent: 8 });
      else if (t === 'TABLE') [...n.rows].forEach(r => pdf.text([...r.cells].map(c => c.innerText).join('  |  '), { size: 10, gap: 2 }));
      else if (t === 'NAV') { pdf.text('Inhalt', { bold: true, gap: 2 }); [...n.querySelectorAll('a')].forEach(a => pdf.text(a.textContent, { indent: (+String(a.className).replace(/\D/g, '') || 1) * 10, gap: 1 })); pdf.rule(); }
      else if (t === 'HR') pdf.rule();
      else if (t === 'DIV' || t === 'SECTION') walk(n);
      else if (txt?.trim()) pdf.text(txt, { gap: 6 });
    }
  };
  walk(root); return pdf.blob();
}
