// Artefakte → Dateien. Alles lokal im Browser: eigener ZIP-Schreiber (ohne Kompression) und eigene OOXML-Schreiber.
import { esc, safeColor, sheetModel, sheetGrid, picSVG, boardSVG, flowSVG, graphSVG, iconSVG, siteHTML, renderHTML, noteMidi } from './artifacts-render.js';

const enc = new TextEncoder();
const u8 = s => typeof s === 'string' ? enc.encode(s) : s;
const xe = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

// ---------- ZIP (Store) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export function zipStore(files) {
  const parts = [], cen = []; let off = 0;
  const dt = 0x5A21, dd = 0x5A21; // 1. Jan 2025, 00:00 (feste Zeit → reproduzierbar)
  for (const f of files) {
    const name = u8(f.name), data = u8(f.data), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, dt, true); lh.setUint16(12, dd, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    cen.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cs = cen.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cs, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
const blobBytes = async b => new Uint8Array(await b.arrayBuffer());

// ---------- Farben und Bilder ----------
let _cv;
export function hexOf(c, def = '000000') {
  const s = safeColor(c); if (!s) return def;
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.slice(1).toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return [...s.slice(1)].map(x => x + x).join('').toUpperCase();
  _cv ||= document.createElement('canvas'); _cv.width = _cv.height = 1; const x = _cv.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, 1, 1); x.fillStyle = s; x.fillRect(0, 0, 1, 1);
  const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]].map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
}
async function rasterize(src, maxW = 2000) { // Daten-URL (png/jpg/svg) → {bytes, w, h} als PNG
  const img = new Image(); img.src = src; await img.decode().catch(() => { throw new Error('Bild nicht lesbar'); });
  let w = img.naturalWidth || 400, h = img.naturalHeight || 300; const k = Math.min(1, maxW / w); w = Math.round(w * k); h = Math.round(h * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
  return { bytes: await blobBytes(await new Promise(r => c.toBlob(r, 'image/png'))), w, h };
}
const svgToPng = async (svg, w, h, bg) => {
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.drawImage(img, 0, 0, w, h);
  return blobBytes(await new Promise(r => c.toBlob(r, 'image/png')));
};

// ---------- Word (.docx) ----------
const PAGE = { A4: [11906, 16838], A5: [8392, 11906], Letter: [12240, 15840] };
const runs = t => typeof t === 'string' ? [{ t }] : (t || []);
function rXml(r, base = {}) {
  const o = { ...base, ...r }; const pr = [];
  if (o.font) pr.push(`<w:rFonts w:ascii="${xe(o.font)}" w:hAnsi="${xe(o.font)}" w:cs="${xe(o.font)}"/>`);
  if (o.b) pr.push('<w:b/>'); if (o.i) pr.push('<w:i/>'); if (o.s) pr.push('<w:strike/>');
  if (o.color && safeColor(o.color)) pr.push(`<w:color w:val="${hexOf(o.color)}"/>`);
  if (o.size) pr.push(`<w:sz w:val="${Math.round(+o.size * 1.5)}"/>`);
  if (o.hl && safeColor(o.hl)) pr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${hexOf(o.hl)}"/>`);
  if (o.u) pr.push('<w:u w:val="single"/>');
  const parts = String(o.t ?? '').split('\n');
  const body = parts.map((p, i) => (i ? '<w:br/>' : '') + `<w:t xml:space="preserve">${xe(p)}</w:t>`).join('');
  return `<w:r>${pr.length ? `<w:rPr>${pr.join('')}</w:rPr>` : ''}${body}</w:r>`;
}
const pXml = (t, { style, jc, ind, base, after } = {}) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${after != null ? `<w:spacing w:after="${after}"/>` : ''}${ind ? `<w:ind w:left="${ind}" w:hanging="${ind > 300 ? 280 : 0}"/>` : ''}${jc ? `<w:jc w:val="${jc === 'justify' ? 'both' : jc}"/>` : ''}</w:pPr>${runs(t).map(r => rXml(r, base)).join('')}</w:p>`;
export async function toDocx(c, title = 'Dokument') {
  const pg = c.page || {}; const [pw, ph] = PAGE[pg.size] || PAGE.A4; const m = Math.round(Math.max(5, Math.min(60, +pg.margin || 25)) * 56.7);
  const font = (pg.font || 'Calibri').split(',')[0].replace(/["']/g, '').trim();
  const media = []; let rid = 10; const rels = [];
  const body = [];
  for (const b of c.blocks) {
    switch (b.type) {
      case 'heading': body.push(pXml(b.text, { style: 'Heading' + Math.min(3, Math.max(1, b.level || 1)) })); break;
      case 'paragraph': body.push(pXml(b.text ?? '', { jc: ['center', 'right', 'justify'].includes(b.align) ? b.align : null })); break;
      case 'quote': body.push(pXml(b.text ?? '', { style: 'Quote' })); break;
      case 'code': for (const l of String(b.text).split('\n')) body.push(pXml(l, { style: 'Code', after: 0 })); break;
      case 'rule': body.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr></w:p>'); break;
      case 'pagebreak': body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>'); break;
      case 'list': b.items.forEach((it, i) => body.push(pXml([{ t: (b.ordered ? `${i + 1}.` : '•') + '\t' }, ...runs(it)], { ind: 560, after: 40 }))); break;
      case 'table': {
        const cols = Math.max(...b.rows.map(r => r.length)); const w = Math.floor((pw - 2 * m) / cols);
        body.push(`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${Array(cols).fill(`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${b.rows.map((r, ri) => `<w:tr>${Array.from({ length: cols }, (_, ci) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${ri === 0 && b.header !== false ? '<w:shd w:val="clear" w:color="auto" w:fill="EDEDED"/>' : ''}</w:tcPr>${pXml(r[ci] ?? '', { after: 0, base: ri === 0 && b.header !== false ? { b: true } : {} })}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`);
        break;
      }
      case 'image': {
        try {
          const im = await rasterize(b.src); const id = 'rIdImg' + (++rid); const name = `media/img${rid}.png`; media.push({ name: 'word/' + name, data: im.bytes }); rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${name}"/>`);
          const wpx = Math.min(+b.width || im.w, 620), hpx = Math.round(wpx * im.h / im.w), cx = wpx * 9525, cy = hpx * 9525;
          body.push(`<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${rid}" name="Bild ${rid}" descr="${xe(b.alt || '')}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${rid}" name="${xe(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
        } catch { body.push(pXml(`[Bild: ${b.alt || 'nicht lesbar'}]`)); }
      }
    }
  }
  const hasBg = pg.background && safeColor(pg.background) && hexOf(pg.background) !== 'FFFFFF';
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
  const hs = (n, sz) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${n === 1 ? 360 : 240}" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${xe(font)}" w:hAnsi="${xe(font)}" w:cs="${xe(font)}"/><w:sz w:val="22"/><w:lang w:val="de-DE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hs(1, 40)}${hs(2, 32)}${hs(3, 26)}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="BBBBBB"/></w:pBdr><w:ind w:left="400"/></w:pPr><w:rPr><w:i/><w:color w:val="555555"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="20"/></w:rPr></w:style></w:styles>`;
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(title)}</dc:title><dc:creator>OpenHarness</dc:creator></cp:coreProperties>` },
    { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>${rels.join('')}</Relationships>` },
    { name: 'word/settings.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${hasBg ? '<w:displayBackgroundShape/>' : ''}<w:defaultTabStop w:val="560"/></w:settings>` },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/document.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}>${hasBg ? `<w:background w:color="${hexOf(pg.background)}"/>` : ''}<w:body>${body.join('')}<w:sectPr><w:pgSz w:w="${pw}" w:h="${ph}"/><w:pgMar w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>` },
    ...media,
  ];
  return zipStore(files);
}

// ---------- Excel (.xlsx) ----------
const XL_FN = { SUMME: 'SUM', MITTELWERT: 'AVERAGE', ANZAHL: 'COUNT', ANZAHL2: 'COUNTA', WENN: 'IF', RUNDEN: 'ROUND', WURZEL: 'SQRT', POTENZ: 'POWER', GANZZAHL: 'INT', UND: 'AND', ODER: 'OR', NICHT: 'NOT', PRODUKT: 'PRODUCT', 'LÄNGE': 'LEN', GROSS: 'UPPER', KLEIN: 'LOWER', VERKETTEN: 'CONCAT', HEUTE: 'TODAY', AVERAGE: 'AVERAGE', SUM: 'SUM', COUNT: 'COUNT', IF: 'IF', ROUND: 'ROUND', SQRT: 'SQRT', INT: 'INT', AND: 'AND', OR: 'OR', NOT: 'NOT', PRODUCT: 'PRODUCT', LEN: 'LEN', MIN: 'MIN', MAX: 'MAX', ABS: 'ABS', MEDIAN: 'MEDIAN' };
function xlFormula(f) { // „=SUMME(A1:A3;2)“ → „SUM(A1:A3,2)“
  return f.slice(1).split(/("(?:[^"]|"")*")/).map((seg, i) => i % 2 ? seg : seg.replace(/[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß.]*(?=\s*\()/g, n => XL_FN[n.toUpperCase()] || n.toUpperCase()).replace(/\bWAHR\b/gi, 'TRUE').replace(/\bFALSCH\b/gi, 'FALSE').replace(/;/g, ',')).join('');
}
const colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
export function toXlsx(c, title = 'Tabelle') {
  const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], xfKey = new Map();
  const NUMFMT = { eur: ['164', '#,##0.00\\ "€"'], pct: ['10', null], d2: ['4', null] };
  const customFmts = [['164', NUMFMT.eur[1]]];
  const styleOf = f => {
    if (!f || !Object.keys(f).length) return 0; const key = JSON.stringify([f.b, f.i, f.bg, f.color, f.al, f.fmt]); if (xfKey.has(key)) return xfKey.get(key);
    let fid = 0, fl = 0;
    if (f.b || f.i || f.color) { fonts.push(`<font>${f.b ? '<b/>' : ''}${f.i ? '<i/>' : ''}<sz val="11"/>${f.color && safeColor(f.color) ? `<color rgb="FF${hexOf(f.color)}"/>` : ''}<name val="Calibri"/></font>`); fid = fonts.length - 1; }
    if (f.bg && safeColor(f.bg)) { fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="FF${hexOf(f.bg)}"/><bgColor indexed="64"/></patternFill></fill>`); fl = fills.length - 1; }
    const nf = NUMFMT[f.fmt]?.[0] || '0';
    xfs.push(`<xf numFmtId="${nf}" fontId="${fid}" fillId="${fl}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"${['left', 'center', 'right'].includes(f.al) ? ` applyAlignment="1"><alignment horizontal="${f.al}"/></xf>` : '/>'}`);
    xfKey.set(key, xfs.length - 1); return xfs.length - 1;
  };
  const sheetsXml = c.sheets.map(sh => {
    const g = sheetGrid(sh); const model = sheetModel(sh);
    const rows = g.rows.map((row, ri) => { const cells = row.map((cell, ci) => {
      if (cell.raw === '' || cell.raw == null) return cell.f && (cell.f.bg) ? `<c r="${colL(ci + 1)}${ri + 1}" s="${styleOf(cell.f)}"/>` : '';
      const ref = `${colL(ci + 1)}${ri + 1}`, s = styleOf(cell.f); const v = model.get(cell.k); const raw = String(cell.raw);
      if (raw.startsWith('=')) { const f = `<f>${xe(xlFormula(raw))}</f>`; if (typeof v === 'number') return `<c r="${ref}" s="${s}">${f}<v>${v}</v></c>`; if (typeof v === 'boolean') return `<c r="${ref}" s="${s}" t="b">${f}<v>${v ? 1 : 0}</v></c>`; if (/^#/.test(String(v))) return `<c r="${ref}" s="${s}" t="e">${f}<v>${xe(v)}</v></c>`; return `<c r="${ref}" s="${s}" t="str">${f}<v>${xe(v)}</v></c>`; }
      if (typeof v === 'number') return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
      return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xe(raw)}</t></is></c>`; }).join(''); return cells ? `<row r="${ri + 1}">${cells}</row>` : ''; }).join('');
    const w = sh.widths || {}; const colsXml = Object.keys(w).length ? `<cols>${Object.entries(w).map(([k, px]) => { const n = [...k].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0); return `<col min="${n}" max="${n}" width="${Math.max(2, +px / 7).toFixed(1)}" customWidth="1"/>`; }).join('')}</cols>` : '';
    const fr = sh.freeze; const view = fr && (fr.rows || fr.cols) ? `<sheetViews><sheetView workbookViewId="0"><pane ${fr.cols ? `xSplit="${fr.cols}" ` : ''}${fr.rows ? `ySplit="${fr.rows}" ` : ''}topLeftCell="${colL((fr.cols || 0) + 1)}${(fr.rows || 0) + 1}" activePane="${fr.rows && fr.cols ? 'bottomRight' : fr.rows ? 'bottomLeft' : 'topRight'}" state="frozen"/></sheetView></sheetViews>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${view}${colsXml}<sheetData>${rows}</sheetData></worksheet>`;
  });
  const names = c.sheets.map(s => xe(String(s.name).replace(/[\\/?*[\]:]/g, '_').slice(0, 31)));
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${c.sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="${xe(customFmts[0][1])}"/></numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    ...sheetsXml.map((d, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: d })),
  ];
  return zipStore(files);
}

// ---------- PowerPoint (.pptx) ----------
const EMU = 12700;
export async function toPptx(c, title = 'Präsentation') {
  const th = { bg: hexOf(c.theme?.bg, 'FFFFFF'), ink: hexOf(c.theme?.ink, '1D1F24'), accent: hexOf(c.theme?.accent, 'EA6A1C') };
  const media = []; const slideFiles = [], slideRels = []; let mid = 0;
  for (const [si, s] of c.slides.entries()) {
    let id = 2; const rels = [`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`]; const sp = [];
    for (const e of s.elements) {
      const xf = `<a:xfrm><a:off x="${Math.round(e.x * EMU)}" y="${Math.round(e.y * EMU)}"/><a:ext cx="${Math.round(e.w * EMU)}" cy="${Math.round(e.h * EMU)}"/></a:xfrm>`;
      if (e.type === 'text') {
        const col = hexOf(e.color, th.ink); const lines = String(e.text ?? '').split('\n');
        sp.push(`<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xf}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${lines.map(l => `<a:p><a:pPr algn="${{ center: 'ctr', right: 'r' }[e.align] || 'l'}"/><a:r><a:rPr lang="de-DE" sz="${Math.round((+e.size || 24) * 100)}" b="${e.bold ? 1 : 0}" i="${e.italic ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${col}"/></a:solidFill></a:rPr><a:t>${xe(l)}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`);
      } else if (e.type === 'shape') {
        const g = { rect: 'rect', round: 'roundRect', ellipse: 'ellipse' }[e.shape] || 'rect';
        sp.push(`<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Form ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xf}<a:prstGeom prst="${g}"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${hexOf(e.fill, th.accent)}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="de-DE"/></a:p></p:txBody></p:sp>`);
      } else if (e.type === 'image') {
        try { const im = await rasterize(e.src); const name = `image${++mid}.png`; media.push({ name: 'ppt/media/' + name, data: im.bytes }); const rid = 'rId' + (rels.length + 1); rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${name}"/>`);
          sp.push(`<p:pic><p:nvPicPr><p:cNvPr id="${++id}" name="Bild ${id}" descr="${xe(e.alt || '')}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xf}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`); } catch { /* Bild nicht lesbar: auslassen */ }
      } else if (e.type === 'table') {
        const cols = Math.max(...e.rows.map(r => r.length)); const cw = Math.round(e.w * EMU / cols), rh = Math.round(e.h * EMU / e.rows.length);
        sp.push(`<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${++id}" name="Tabelle ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${Math.round(e.x * EMU)}" y="${Math.round(e.y * EMU)}"/><a:ext cx="${cw * cols}" cy="${rh * e.rows.length}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${Array(cols).fill(`<a:gridCol w="${cw}"/>`).join('')}</a:tblGrid>${e.rows.map((r, ri) => `<a:tr h="${rh}">${Array.from({ length: cols }, (_, ci) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="de-DE" sz="1400" b="${ri === 0 ? 1 : 0}"><a:solidFill><a:srgbClr val="${th.ink}"/></a:solidFill></a:rPr><a:t>${xe(r[ci] ?? '')}</a:t></a:r></a:p></a:txBody><a:tcPr><a:lnL w="6350"><a:solidFill><a:srgbClr val="999999"/></a:solidFill></a:lnL><a:lnR w="6350"><a:solidFill><a:srgbClr val="999999"/></a:solidFill></a:lnR><a:lnT w="6350"><a:solidFill><a:srgbClr val="999999"/></a:solidFill></a:lnT><a:lnB w="6350"><a:solidFill><a:srgbClr val="999999"/></a:solidFill></a:lnB>${ri === 0 ? '<a:solidFill><a:srgbClr val="EDEDED"/></a:solidFill>' : ''}</a:tcPr></a:tc>`).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`);
      }
    }
    const bg = hexOf(s.bg, th.bg);
    slideFiles.push({ name: `ppt/slides/slide${si + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${sp.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>` });
    slideRels.push({ name: `ppt/slides/_rels/slide${si + 1}.xml.rels`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>` });
  }
  const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const emptyTree = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>';
  const theme = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="OpenHarness"><a:themeElements><a:clrScheme name="OH"><a:dk1><a:srgbClr val="${th.ink}"/></a:dk1><a:lt1><a:srgbClr val="${th.bg}"/></a:lt1><a:dk2><a:srgbClr val="333333"/></a:dk2><a:lt2><a:srgbClr val="EEEEEE"/></a:lt2><a:accent1><a:srgbClr val="${th.accent}"/></a:accent1><a:accent2><a:srgbClr val="888888"/></a:accent2><a:accent3><a:srgbClr val="AAAAAA"/></a:accent3><a:accent4><a:srgbClr val="666666"/></a:accent4><a:accent5><a:srgbClr val="444444"/></a:accent5><a:accent6><a:srgbClr val="222222"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="OH"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="OH"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const n = c.slides.length;
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${c.slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>` },
    { name: 'ppt/presentation.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${A}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${c.slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` },
    { name: 'ppt/_rels/presentation.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>${c.slides.map((_, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>` },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ${A}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${emptyTree}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>` },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>` },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ${A} type="blank" preserve="1"><p:cSld name="Leer">${emptyTree}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>` },
    { name: 'ppt/theme/theme1.xml', data: theme },
    ...slideFiles, ...slideRels, ...media,
  ];
  void title; return zipStore(files);
}

// ---------- Klang → WAV ----------
export function toWav(c, sr = 22050) {
  const spb = 60 / c.bpm; const end = Math.max(...c.tracks.flatMap(t => t.notes.map(n => n[1] + n[2]))); const len = Math.min(180, end * spb + .6); const N = Math.ceil(len * sr); const out = new Float32Array(N);
  for (const t of c.tracks) {
    const tg = t.gain ?? .7;
    for (const n of t.notes) {
      const vol = (n[3] ?? .8) * tg * .35, t0 = Math.floor(n[1] * spb * sr), dur = Math.max(.03, n[2] * spb), cnt = Math.min(N - t0, Math.floor((dur + .08) * sr));
      const f = n[0] === 'x' ? 0 : 440 * 2 ** ((noteMidi(n[0]) - 69) / 12); let ph = 0;
      for (let i = 0; i < cnt; i++) {
        const tt = i / sr; const env = Math.min(1, tt / .008) * (tt < dur ? 1 : Math.max(0, 1 - (tt - dur) / .08)); ph += f / sr; const p = ph % 1;
        const s = t.wave === 'noise' || !f ? Math.random() * 2 - 1 : t.wave === 'square' ? (p < .5 ? 1 : -1) * .6 : t.wave === 'sawtooth' ? (p * 2 - 1) * .7 : t.wave === 'triangle' ? (Math.abs(p * 4 - 2) - 1) : Math.sin(p * 2 * Math.PI);
        out[t0 + i] += s * env * vol * (t.wave === 'noise' ? Math.exp(-tt * 14) : 1);
      }
    }
  }
  const b = new DataView(new ArrayBuffer(44 + N * 2)); const w = (o, s) => [...s].forEach((ch, i) => b.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + N * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, N * 2, true);
  for (let i = 0; i < N; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, out[i])) * 32767, true);
  return new Blob([b.buffer], { type: 'audio/wav' });
}

// ---------- ICS / VCF / CSV ----------
const icsEsc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
const icsDt = (s, allDay) => allDay || !s.includes('T') ? ';VALUE=DATE:' + s.slice(0, 10).replace(/-/g, '') : ':' + s.replace(/[-:]/g, '').padEnd(15, '0').slice(0, 15);
export const toIcs = c => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OpenHarness//DE', ...c.events.flatMap((e, i) => ['BEGIN:VEVENT', `UID:oh-${i}-${Math.abs([...e.title + e.start].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7))}@openharness`, 'DTSTAMP:20260101T000000Z', `DTSTART${icsDt(e.start, e.allDay)}`, ...(e.end ? [`DTEND${icsDt(e.end, e.allDay)}`] : []), `SUMMARY:${icsEsc(e.title)}`, ...(e.location ? [`LOCATION:${icsEsc(e.location)}`] : []), ...(e.description ? [`DESCRIPTION:${icsEsc(e.description)}`] : []), 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n') + '\r\n';
export const toVcf = c => c.contacts.map(k => ['BEGIN:VCARD', 'VERSION:3.0', `FN:${icsEsc(k.name)}`, `N:${icsEsc(k.name.split(' ').slice(-1)[0])};${icsEsc(k.name.split(' ').slice(0, -1).join(' '))};;;`, ...(k.org ? [`ORG:${icsEsc(k.org)}`] : []), ...(k.title ? [`TITLE:${icsEsc(k.title)}`] : []), ...(k.emails || []).map(e => `EMAIL:${icsEsc(e)}`), ...(k.phones || []).map(p => `TEL:${icsEsc(p)}`), ...(k.address ? [`ADR:;;${icsEsc(k.address)};;;;`] : []), ...(k.url ? [`URL:${k.url}`] : []), ...(k.note ? [`NOTE:${icsEsc(k.note)}`] : []), 'END:VCARD'].join('\r\n')).join('\r\n') + '\r\n';
export const toCsv = c => c.rows ? '\ufeff' + c.rows.map(r => r.map(v => /[;"\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '')).join(';')).join('\r\n') + '\r\n' : c.csv;

// ---------- Auswahl je Typ ----------
const svgOf = {
  svg: c => c.svg, flow: c => flowSVG(c), board: c => boardSVG(c), graph: c => graphSVG(c),
  icon: c => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.min(c.icons.length, 6) * 40} ${Math.ceil(c.icons.length / 6) * 40}" width="${Math.min(c.icons.length, 6) * 40}" height="${Math.ceil(c.icons.length / 6) * 40}">${c.icons.map((i, k) => `<g transform="translate(${(k % 6) * 40 + 8} ${Math.floor(k / 6) * 40 + 8})" color="#111">${iconSVG(i, 24)}</g>`).join('')}</svg>`,
  pic: c => picSVG(c),
};
const sized = (svg, w, h) => svg.replace(/<svg\b([^>]*)>/, (m, a) => `<svg${/xmlns=/.test(a) ? '' : ' xmlns="http://www.w3.org/2000/svg"'}${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${w}" height="${h}">`);
const fname = (title, ext) => (String(title || 'artefakt').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || 'artefakt') + '.' + ext;
const file = (title, ext, mime, data) => ({ name: fname(title, ext), blob: data instanceof Blob ? data : new Blob([data], { type: mime }) });
const sizeOf = svg => { const m = /viewBox="[\d.\s-]*?([\d.]+)\s+([\d.]+)"/.exec(svg) || /width="([\d.]+)"[^>]*height="([\d.]+)"/.exec(svg); return m ? [Math.round(+m[1]) || 800, Math.round(+m[2]) || 600] : [800, 600]; };

export function exportsFor(a) {
  const { type, title, content: c } = a; const out = [];
  const add = (label, ext, make) => out.push({ label, ext, run: async () => make() });
  switch (type) {
    case 'html': add('Webseite (.html)', 'html', () => file(title, 'html', 'text/html', c.html)); break;
    case 'markdown': add('Markdown (.md)', 'md', () => file(title, 'md', 'text/markdown', c.markdown)); break;
    case 'text': add('Text (.txt)', 'txt', () => file(title, 'txt', 'text/plain', c.text)); break;
    case 'json': add('JSON (.json)', 'json', () => file(title, 'json', 'application/json', c.json)); break;
    case 'code': out.push({ label: `Datei (${c.filename || 'code.txt'})`, ext: 'txt', run: async () => ({ name: c.filename || fname(title, 'txt'), blob: new Blob([c.code], { type: 'text/plain' }) }) }); break;
    case 'csv': add('CSV (.csv)', 'csv', () => file(title, 'csv', 'text/csv;charset=utf-8', toCsv(c))); break;
    case 'calendar': add('Kalender (.ics)', 'ics', () => file(title, 'ics', 'text/calendar', toIcs(c))); break;
    case 'contact': add('Kontakte (.vcf)', 'vcf', () => file(title, 'vcf', 'text/vcard', toVcf(c))); break;
    case 'doc': add('Word (.docx)', 'docx', async () => file(title, 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', await toDocx(c, title))); add('Webseite (.html)', 'html', () => file(title, 'html', 'text/html', renderHTML('doc', c))); break;
    case 'sheet': add('Excel (.xlsx)', 'xlsx', () => file(title, 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', toXlsx(c, title))); break;
    case 'slides': add('PowerPoint (.pptx)', 'pptx', async () => file(title, 'pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', await toPptx(c, title))); break;
    case 'sound': add('Audio (.wav)', 'wav', () => file(title, 'wav', 'audio/wav', toWav(c))); break;
    case 'site': add('Website (.zip)', 'zip', () => { const fs = siteHTML(c, false); return file(title, 'zip', 'application/zip', zipStore(fs.map(f => ({ name: f.name, data: f.html ?? f.css ?? f.data ?? '' })))); }); break;
    case 'note': add('Markdown (.md)', 'md', () => file(title, 'md', 'text/markdown', c.sections.map(s => `# ${s.name}\n\n${s.pages.map(p => `## ${p.title}\n\n${p.body || ''}`).join('\n\n')}`).join('\n\n'))); break;
    case 'form': case 'vid': add('Webseite (.html)', 'html', () => file(title, 'html', 'text/html', renderHTML(type, c, title))); break;
  }
  if (svgOf[type]) {
    add('Vektor (.svg)', 'svg', () => file(title, 'svg', 'image/svg+xml', svgOf[type](c)));
    out.push({ label: 'Bild (.png)', ext: 'png', run: async () => { const svg = svgOf[type](c); const [w, h] = type === 'pic' ? [c.width, c.height] : sizeOf(svg); const k = Math.min(2, 3000 / Math.max(w, h)); const W = Math.round(w * k), H = Math.round(h * k); return file(title, 'png', 'image/png', new Blob([await svgToPng(sized(svg, W, H), W, H, type === 'pic' ? (safeColor(c.background) || null) : '#ffffff')], { type: 'image/png' })); } });
  }
  out.push({ label: 'Rohdaten (.json)', ext: 'json', run: async () => file(title, `${type}.json`, 'application/json', JSON.stringify({ openharness: 'artefakt', type, title, version: a.version, content: c }, null, 2)) });
  return out;
}
export function download({ name, blob }) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
