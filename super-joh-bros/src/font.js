/* Super Joh Bros – eigene Pixel-Schrift (5×7, Großbuchstaben, Umlaute, Ziffern, Zeichen)
   SJB.Font.build()            -> { canvas, frames }  Glyphen 'ch_<code>' (weiß, zum Einfärben in WebGL)
   SJB.Font.width(text)        -> Breite in Pixeln (Maßstab 1)
   SJB.Font.canvas(text, opt)  -> HTMLCanvasElement mit gemaltem Text (für Menüs)
        opt: scale, color | colors (Farbe je Zeile 0..6), shadow, outline, maxWidth (Umbruch), align, lineGap */
'use strict';
(() => {
  const SJB = window.SJB = window.SJB || {};
  const H = 7;
  const G = {
    'A': '.###.|#...#|#...#|#####|#...#|#...#|#...#',
    'B': '####.|#...#|#...#|####.|#...#|#...#|####.',
    'C': '.###.|#...#|#....|#....|#....|#...#|.###.',
    'D': '####.|#...#|#...#|#...#|#...#|#...#|####.',
    'E': '#####|#....|#....|####.|#....|#....|#####',
    'F': '#####|#....|#....|####.|#....|#....|#....',
    'G': '.###.|#...#|#....|#.###|#...#|#...#|.####',
    'H': '#...#|#...#|#...#|#####|#...#|#...#|#...#',
    'I': '###|.#.|.#.|.#.|.#.|.#.|###',
    'J': '..###|...#.|...#.|...#.|#..#.|#..#.|.##..',
    'K': '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#',
    'L': '#....|#....|#....|#....|#....|#....|#####',
    'M': '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#',
    'N': '#...#|##..#|#.#.#|#..##|#...#|#...#|#...#',
    'O': '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
    'P': '####.|#...#|#...#|####.|#....|#....|#....',
    'Q': '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#',
    'R': '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
    'S': '.###.|#...#|#....|.###.|....#|#...#|.###.',
    'T': '#####|..#..|..#..|..#..|..#..|..#..|..#..',
    'U': '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
    'V': '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
    'W': '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#',
    'X': '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
    'Y': '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..',
    'Z': '#####|....#|...#.|..#..|.#...|#....|#####',
    'Ä': '.#.#.|.....|.###.|#...#|#####|#...#|#...#',
    'Ö': '.#.#.|.....|.###.|#...#|#...#|#...#|.###.',
    'Ü': '.#.#.|.....|#...#|#...#|#...#|#...#|.###.',
    '0': '.###.|#..##|#.#.#|#.#.#|##..#|#...#|.###.',
    '1': '.#.|##.|.#.|.#.|.#.|.#.|###',
    '2': '.###.|#...#|....#|..##.|.#...|#....|#####',
    '3': '####.|....#|....#|.###.|....#|....#|####.',
    '4': '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.',
    '5': '#####|#....|####.|....#|....#|#...#|.###.',
    '6': '.###.|#....|#....|####.|#...#|#...#|.###.',
    '7': '#####|....#|...#.|..#..|.#...|.#...|.#...',
    '8': '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
    '9': '.###.|#...#|#...#|.####|....#|....#|.###.',
    '.': '.|.|.|.|.|.|#',
    ',': '.|.|.|.|.|#|#',
    ':': '.|.|#|.|.|#|.',
    ';': '..|..|.#|..|..|.#|#.',
    '!': '#|#|#|#|#|.|#',
    '?': '.###.|#...#|....#|...#.|..#..|.....|..#..',
    '-': '...|...|...|###|...|...|...',
    '+': '.....|..#..|..#..|#####|..#..|..#..|.....',
    '×': '.....|.....|#...#|.#.#.|..#..|.#.#.|#...#',
    '/': '....#|....#|...#.|..#..|.#...|#....|#....',
    "'": '#|#|.|.|.|.|.',
    '"': '#.#|#.#|...|...|...|...|...',
    '(': '.#|#.|#.|#.|#.|#.|.#',
    '[': '##|#.|#.|#.|#.|#.|##',
    ']': '##|.#|.#|.#|.#|.#|##',
    ')': '#.|.#|.#|.#|.#|.#|#.',
    '%': '##..#|##..#|...#.|..#..|.#...|#..##|#..##',
    '&': '.##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#',
    '<': '...#|..#.|.#..|#...|.#..|..#.|...#',
    '>': '#...|.#..|..#.|...#|..#.|.#..|#...',
    '=': '....|....|####|....|####|....|....',
    '_': '.....|.....|.....|.....|.....|.....|#####',
    '*': '.....|#.#.#|.###.|#####|.###.|#.#.#|.....',
    '↑': '..#..|.###.|#.#.#|..#..|..#..|..#..|..#..',
    '↓': '..#..|..#..|..#..|..#..|#.#.#|.###.|..#..',
    '←': '.....|..#..|.#...|#####|.#...|..#..|.....',
    '→': '.....|..#..|...#.|#####|...#.|..#..|.....',
    '♥': '.....|##.##|#####|#####|.###.|..#..|.....',
    '★': '..#..|..#..|#####|.###.|.###.|##.##|#...#',
    '▶': '#...|##..|###.|####|###.|##..|#...',
    '◀': '...#|..##|.###|####|.###|..##|...#',
    '·': '.|.|.|#|.|.|.',
    ' ': '...|...|...|...|...|...|...',
  };
  const MAP = { 'ß': 'SS', '„': '"', '“': '"', '”': '"', '‚': "'", '‘': "'", '’': "'", '–': '-', '—': '-', '…': '...', 'x': 'x' };
  const glyphs = {};
  for (const k in G) {
    const rows = G[k].split('|');
    glyphs[k] = { w: rows[0].length, rows };
  }
  function norm(text) {
    let s = '';
    for (const ch of String(text)) {
      if (MAP[ch] && ch !== 'x') s += MAP[ch];
      else s += ch === 'x' ? 'X' : ch.toUpperCase();
    }
    return s;
  }
  function glyph(ch) { return glyphs[ch] || glyphs['?']; }
  function width(text) {
    const s = norm(text); let w = 0;
    for (const ch of s) w += glyph(ch).w + 1;
    return Math.max(0, w - 1);
  }

  // Atlas für WebGL: weiße Glyphen
  function build() {
    const keys = Object.keys(glyphs);
    const cw = 7, ch = 8, cols = 16;
    const c = document.createElement('canvas');
    c.width = cols * cw; c.height = Math.ceil(keys.length / cols) * ch;
    const g = c.getContext('2d'); g.fillStyle = '#fff';
    const frames = {};
    keys.forEach((k, i) => {
      const gx = (i % cols) * cw, gy = ((i / cols) | 0) * ch, gl = glyphs[k];
      gl.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') g.fillRect(gx + x, gy + y, 1, 1); });
      frames['ch_' + k.codePointAt(0)] = { x: gx, y: gy, w: gl.w, h: H };
    });
    return { canvas: c, frames };
  }

  // Zeilenumbruch nach Breite (Maßstab 1)
  function wrap(text, maxW) {
    if (!maxW) return String(text).split('\n');
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const t = line ? line + ' ' + word : word;
        if (width(t) > maxW && line) { out.push(line); line = word; } else line = t;
      }
      out.push(line);
    }
    return out;
  }

  // Text auf 2D-Kontext malen (Maßstab s)
  function paint(g, text, x, y, s, colors) {
    const str = norm(text);
    let cx = x;
    for (const chr of str) {
      const gl = glyph(chr);
      for (let r = 0; r < H; r++) {
        const row = gl.rows[r];
        g.fillStyle = colors[Math.min(r, colors.length - 1)];
        for (let i = 0; i < row.length; i++) if (row[i] === '#') g.fillRect(cx + i * s, y + r * s, s, s);
      }
      cx += (gl.w + 1) * s;
    }
  }

  function canvas(text, opt) {
    opt = opt || {};
    const s = opt.scale || 2;
    const colors = opt.colors || [opt.color || '#ffffff'];
    const lines = wrap(text, opt.maxWidth ? Math.floor(opt.maxWidth / s) : 0);
    const gap = opt.lineGap === undefined ? 4 : opt.lineGap;
    const pad = (opt.outline ? 1 : 0) + (opt.shadow ? 1 : 0);
    const lw = lines.map((l) => width(l));
    const wMax = Math.max(1, ...lw);
    const c = document.createElement('canvas');
    c.width = (wMax + pad * 2) * s; c.height = (lines.length * (H + gap) - gap + pad * 2) * s;
    c.style.width = c.width + 'px'; c.style.height = c.height + 'px';
    const g = c.getContext('2d');
    lines.forEach((line, i) => {
      let x = pad * s;
      if (opt.align === 'center') x += Math.round((wMax - lw[i]) / 2) * s;
      else if (opt.align === 'right') x += (wMax - lw[i]) * s;
      const y = (pad + i * (H + gap)) * s;
      if (opt.outline) {
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) paint(g, line, x + dx * s, y + dy * s, s, [opt.outline]);
      }
      if (opt.shadow) paint(g, line, x + s, y + s, s, [opt.shadow]);
      paint(g, line, x, y, s, colors);
    });
    return c;
  }

  SJB.Font = { build, width, canvas, wrap, norm, H };
})();
