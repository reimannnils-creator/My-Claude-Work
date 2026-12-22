// Text: § codes, wrapping, glyph sources. Order: a pack's own font/default8.png, Mojang's font from the local cache, built-in replacement.
export const CODES = { 0: '000000', 1: '0000aa', 2: '00aa00', 3: '00aaaa', 4: 'aa0000', 5: 'aa00aa', 6: 'ffaa00', 7: 'aaaaaa', 8: '555555', 9: '5555ff', a: '55ff55', b: '55ffff', c: 'ff5555', d: 'ff55ff', e: 'ffff55', f: 'ffffff', g: 'ddd605', h: 'e3d4d1', i: 'cecaca', j: '443a3b', m: '971607', n: 'b4684d', p: 'deb12d', q: '47a036', s: '2cbaa8', t: '21497b', u: '9a5cc6', v: 'eb7114' };
const SIZE = { small: .5, normal: 1, large: 2, extra_large: 4 }, LINE = 10;
// Replacement glyphs, drawn for PackLab: [width, one base-32 digit per row]. Widths equal the game's, so layouts stay the same.
const OWN = { A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf', H: 'hhhvhhh', J: '1111hhe', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hpljhhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllrh', X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv',
  0: 'ehjlphe', 1: '4c4444v', 2: 'eh168gv', 3: 'eh161he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', a: '00e1fhf', b: 'gguhhhu', c: '00ehghe', d: '11fhhhf', e: '00ehvgf', g: '00fhhf1u', h: 'gguhhhh', j: '10111hhe', m: '00qllhh', n: '00uhhhh', o: '00ehhhe', p: '00uhhugg', q: '00fhhf11', r: '00mpggg', s: '00fge1u', u: '00hhhhf', v: '00hhha4', w: '00hhllf', x: '00ha4ah', y: '00hhhf1u', z: '00v248v', ß: 'cikihhm', '#': 'aavavaa', $: '4fge1u4', '%': 'hi2489h', '&': '4a4dmid', '+': '004v400', '-': '000v000', '/': '11248gg', '=': '00v00v0', '?': 'eh12404', '\\': 'gg84211', '^': '4ah0000', _: '0000000v', '€': [6, [15, 16, 60, 16, 60, 16, 15]], 'ç': '00ehghe4', 'Ç': 'ehggghe4', '°': [4, '6996'], '•': [3, '002720'], '…': [7, [0, 0, 0, 0, 0, 0, 73]], '×': '00ha4ah', '→': '004v400',
  '©': [7, [28, 34, 77, 81, 77, 34, 28]], '®': [7, [28, 34, 93, 85, 89, 34, 28]], '™': [8, [233, 79, 73]], '–': [6, [0, 0, 0, 63]], '—': [8, [0, 0, 0, 255]], '„': [4, '0000005a'], '“': [4, '5a'], '”': [4, '5a'], '’': [2, '12'], '§': 'fgehe1u', '·': [1, '0001'],
  I: [3, '7222227'], f: [4, '34f4444'], i: [1, '1011111'], k: [4, '889aca9'], l: [2, '2222221'], t: [3, '2272221'], '!': [1, '1111101'], '"': [3, '55'], "'": [1, '11'], '(': [3, '1244421'], ')': [3, '4211124'], '*': [3, '0525'], ',': [1, '00000111'], '.': [1, '0000011'], ':': [1, '0110011'], ';': [1, '01100111'], '<': [4, '1248421'], '>': [4, '8421248'], '[': [3, '7444447'], ']': [3, '7111117'], '`': [2, '21'], '{': [3, '1224221'], '|': [1, '1111111'], '}': [3, '4221224'], '@': [6, [30, 33, 45, 45, 47, 32, 30]], '~': [6, [0, 0, 0, 25, 38, 0, 0]] };
const MARK = { '\u0308': [10], '\u0301': [2, 4], '\u0300': [8, 4], '\u0302': [4, 10], '\u0303': [13, 22], '\u030a': [4, 10, 4], '\u030c': [10, 4] };
// Character order of the 16x16 sheet font/default8.png
const SHEET = 'ÀÁÂÈÊËÍÓÔÕÚßãõğİıŒœŞşŴŵžȇ\0\0\0\0\0\0\0 !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\0ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αβΓπΣσμτΦΘΩδ∞∅∈∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\0';

export class Font {
  constructor() { this.glyphs = new Map(); this.sheets = []; this.unknown = new Set(); this.source = 'Ersatzschrift von PackLab (Breiten wie im Spiel)'; }
  async open(stack, base) {
    const own = await stack.rgba('font/default8'); if (own) { this.sheet(own, SHEET, 8, 7); this.source = 'font/default8.png aus dem Pack'; }
    { const r = await fetch(base + '/font').then(r => r.json()).catch(() => []); for (const p of r) { const b = await (await fetch(`${base}/font/${p.file}`)).arrayBuffer(), d = new DataView(b); this.sheet({ w: d.getUint32(0, true), h: d.getUint32(4, true), data: new Uint8Array(b, 8) }, p.chars, p.height || 8, p.ascent); } if (r.length && !own) this.source = 'Schrift von Mojang (lokal geladen)'; } // fills what the pack's sheet lacks
    this.stack = stack; this.pages = new Map(); return this;
  }
  sheet(img, chars, height, ascent) { // chars: string of 16 x n, or a list of rows
    const rows = Array.isArray(chars) ? chars.map(r => [...r]) : Array.from({ length: Math.ceil([...chars].length / 16) }, (_, i) => [...chars].slice(i * 16, i * 16 + 16)), cw = Math.floor(img.w / Math.max(...rows.map(r => r.length))), ch = Math.floor(img.h / rows.length), k = height / ch;
    rows.forEach((r, y) => r.forEach((c, x) => { if (c === '\0' || c === ' ' || this.glyphs.has(c)) return; this.cut(c, img, x * cw, y * ch, cw, ch, k, 7 - ascent); }));
  }
  cut(c, img, x0, y0, cw, ch, k, dy) { let w = 0; const on = (x, y) => img.data[((y0 + y) * img.w + x0 + x) * 4 + 3]; for (let x = cw - 1; x >= 0 && !w; x--) for (let y = 0; y < ch; y++) if (on(x, y)) { w = x + 1; break; } this.glyphs.set(c, { img, x: x0, y: y0, w, h: ch, k, dy, adv: Math.floor(w * k + .5) + 1 }); }
  async load(text) { // glyph pages for private-use characters, e.g. font/glyph_E1.png
    for (const ch of text) { const n = ch.codePointAt(0); if (n < 0x2000 || this.glyphs.has(ch)) continue; const p = (n >> 8).toString(16).toUpperCase().padStart(2, '0'); if (!this.pages.has(p)) this.pages.set(p, await this.stack.rgba(`font/glyph_${p}`)); const img = this.pages.get(p); if (!img) continue; const c = img.w / 16; this.cut(ch, img, (n & 15) * c, (n >> 4 & 15) * c, c, c, 8 / c, 0); }
  }
  glyph(ch) {
    let g = this.glyphs.get(ch); if (g) return g; if (ch === ' ' || ch === '\u00a0') g = { w: 0, adv: 4 }; else {
      const [b, ...m] = ch.normalize('NFD'), o = OWN[ch] || OWN[b]; if (o && (OWN[ch] || m.every(x => MARK[x]))) {
        const w = Array.isArray(o) ? o[0] : 5, rows = [...(Array.isArray(o) ? o[1] : o)].map(v => typeof v === 'number' ? v : parseInt(v, 32)), top = OWN[ch] ? [] : m.flatMap(x => MARK[x]), up = b !== b.toLowerCase(), all = top.length ? up ? [...top, 0, ...rows] : [...top, ...Array(Math.max(0, 2 - top.length)).fill(0), ...rows.slice(2)] : rows, dy = top.length ? up ? -top.length - 1 : Math.min(0, 2 - top.length) : 0, W = Math.max(w, top.length ? 5 : 0);
        const img = { w: W, h: all.length, data: new Uint8Array(W * all.length * 4) }; all.forEach((r, y) => { const n = y < top.length ? 5 : w; for (let x = 0; x < n; x++) if (r >> (n - 1 - x) & 1) img.data.fill(255, (y * W + x) * 4, (y * W + x) * 4 + 4); }); g = { img, x: 0, y: 0, w: W, h: all.length, k: 1, dy, adv: W + 1 };
      } else { this.unknown.add(ch); const img = { w: 5, h: 7, data: new Uint8Array(140) }; for (let i = 0; i < 35; i++) if (i < 5 || i > 29 || i % 5 === 0 || i % 5 === 4) img.data.fill(255, i * 4, i * 4 + 4); g = { img, x: 0, y: 0, w: 5, h: 7, k: 1, dy: 0, adv: 6 }; }
    } this.glyphs.set(ch, g); return g;
  }
  scale(c) { return (SIZE[c?.get('font_size')] || 1) * (Number(c?.get('font_scale_factor')) || 1); }
  runs(text) { // characters with their style
    const out = []; let col = null, bold = false, it = false, ob = false; const a = [...String(text)]; for (let i = 0; i < a.length; i++) { if (a[i] === '§' && i + 1 < a.length) { const k = a[++i].toLowerCase(); if (k === 'r') { col = null; bold = it = ob = false; } else if (k === 'l') bold = true; else if (k === 'o') it = true; else if (k === 'k') ob = true; else if (CODES[k]) col = CODES[k]; continue; } if (a[i] === '\r') continue; const g = a[i] === '\n' ? { adv: 0 } : this.glyph(a[i]); out.push({ ch: a[i], g, col, bold, it, ob, adv: g.adv + (bold && g.adv ? 1 : 0) }); } return out;
  }
  lines(text, wrap, k, hyphen = true) { // wrap in gui pixels
    const max = wrap / k + .01, out = []; let line = [], w = 0, sp = -1; const end = () => { out.push(line); line = []; w = 0; sp = -1; };
    for (const r of this.runs(text)) { if (r.ch === '\n') { end(); continue; } if (w + r.adv > max && line.length) { if (r.ch === ' ') { end(); continue; } if (sp >= 0) { const rest = line.splice(sp); rest.shift(); out.push(line); line = rest; w = rest.reduce((n, x) => n + x.adv, 0); sp = -1; } else { if (hyphen && line.length > 2) { const l = line.pop(); w -= l.adv; line.push({ ...l, ch: '-', g: this.glyph('-'), adv: this.glyph('-').adv }); end(); line.push(l); w = l.adv; } else end(); } } if (r.ch === ' ') sp = line.length; line.push(r); w += r.adv; }
    out.push(line); return out;
  }
  width(l) { return l.reduce((n, r) => n + r.adv, 0); } // with the gap after the last letter, so right-aligned text keeps one pixel of distance
  measure(text, c, wrap) { if (text === '') return [0, LINE * this.scale(c)]; const k = this.scale(c), l = this.lines(text, wrap, k, !c?.get('hide_hyphen')), pad = Number(c?.get('line_padding')) || 0; return [Math.max(...l.map(x => this.width(x))) * k, l.length * (LINE * k + pad)]; }
  // draws into ctx (device pixels); r in gui pixels, s = gui scale
  draw(ctx, text, r, s, { color = [1, 1, 1], shadow, align = 'left', scale = 1, pad = 0, hyphen = true, wrap = r.w, maxLines = 1e9, seed = 0 }) {
    let L = this.lines(text, wrap, scale, hyphen); if (L.length > maxLines) { L = L.slice(0, maxLines); const l = L[maxLines - 1], d = this.glyph('.'); while (l.length && this.width(l) + 6 > wrap / scale) l.pop(); for (let i = 0; i < 3; i++) l.push({ ...(l[0] || {}), ch: '.', g: d, adv: d.adv }); }
    L.forEach((l, n) => { const w = this.width(l) * scale; let x = r.x + (align === 'center' ? (r.w - w) / 2 : align === 'right' ? r.w - w : 0); const y = r.y + n * (LINE * scale + pad) + pad / 2 + scale; // every line carries its padding, half above and half below
      for (const q of l) { let g = q.g; if (q.ob && g.w) { const same = [...this.glyphs.values()].filter(o => o.adv === g.adv && o.w); g = same[(seed = (seed * 31 + 17) % 9973) % same.length] || g; } if (g.w) { const hex = q.col ? [0, 2, 4].map(i => parseInt(q.col.slice(i, i + 2), 16) / 255) : color, put = (dx, dy, c) => { this.stamp(ctx, g, (x + dx * scale) * s, (y + (dy + g.dy) * scale) * s, scale * s, c, q.it); if (q.bold) this.stamp(ctx, g, (x + (dx + 1) * scale) * s, (y + (dy + g.dy) * scale) * s, scale * s, c, q.it); }; if (shadow) put(1, 1, hex.map(v => v * .25)); put(0, 0, hex); } x += q.adv * scale; } });
  }
  stamp(ctx, g, x, y, s, color, italic) {
    const key = color.map(v => Math.round(v * 255)).join(), m = g.tint ||= new Map(); let cv = m.get(key); if (!cv) { cv = new OffscreenCanvas(g.w, g.h); const c = cv.getContext('2d'), d = c.createImageData(g.w, g.h), k = key.split(','); for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const a = ((g.y + j) * g.img.w + g.x + i) * 4, b = (j * g.w + i) * 4; for (let q = 0; q < 3; q++) d.data[b + q] = g.img.data[a + q] * k[q] / 255; d.data[b + 3] = g.img.data[a + 3]; } c.putImageData(d, 0, 0); m.set(key, cv); }
    const f = s * g.k, X = Math.round(x), Y = Math.round(y), W = Math.round(x + g.w * f) - X, H = Math.round(y + g.h * f) - Y; if (!italic) { ctx.drawImage(cv, X, Y, W, H); return; } for (let j = 0; j < g.h; j++) { const a = Math.round(y + j * f), b = Math.round(y + (j + 1) * f); ctx.drawImage(cv, 0, j, g.w, 1, X + Math.round((g.h / 2 - j) * f * .25), a, W, b - a); }
  }
}
