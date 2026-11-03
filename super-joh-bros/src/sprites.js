// Super Joh Bros – Grafik-Modul
// Malt alle Spielgrafiken per Code in einen Pixel-Atlas (Canvas).
// Pixel-Art entsteht aus Zeichen-Rastern + Paletten sowie kleinen Mal-Helfern
// (schattierte Ellipsen, Polygone, Striche). Alles wird zum Schluss mit
// fillRect (zeilenweise zusammengefasste Läufe) in den Atlas gezeichnet.
(function () {
  'use strict';
  var SJB = window.SJB = window.SJB || {};

  // ===================================================================
  // Farben: Zahl = Alpha * 2^24 + RGB  (0 = durchsichtig)
  // ===================================================================
  var ZWEI24 = 16777216;
  var farbCache = {};
  function F(hex) {
    if (hex === null || hex === undefined) return 0;
    if (typeof hex === 'number') return hex;
    var c = farbCache[hex];
    if (c !== undefined) return c;
    var s = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var a = 255;
    if (s.length === 8) { a = parseInt(s.slice(6, 8), 16); s = s.slice(0, 6); }
    c = a * ZWEI24 + parseInt(s, 16);
    farbCache[hex] = c;
    return c;
  }
  function alphaVon(c) { return Math.floor(c / ZWEI24); }
  function rgbVon(c) { return c - alphaVon(c) * ZWEI24; }
  function teile(c) {
    var a = alphaVon(c), v = c - a * ZWEI24;
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255, a];
  }
  function bau(r, g, b, a) {
    r = Math.max(0, Math.min(255, Math.round(r)));
    g = Math.max(0, Math.min(255, Math.round(g)));
    b = Math.max(0, Math.min(255, Math.round(b)));
    a = Math.max(0, Math.min(255, Math.round(a)));
    return a * ZWEI24 + (r << 16) + (g << 8) + b;
  }
  // Mischt zwei Farben (t = 0 → c1, t = 1 → c2)
  function mische(c1, c2, t) {
    var p = teile(c1), q = teile(c2);
    return bau(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t,
      p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t);
  }
  function helligkeit(c) {
    var p = teile(c);
    return p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
  }
  var KONTUR = F('#1a1226');
  var WEISS = F('#ffffff');

  // ===================================================================
  // Bilder: { w, h, d: Float64Array }
  // ===================================================================
  function bild(w, h) { return { w: w, h: h, d: new Float64Array(w * h) }; }
  function setz(im, x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= im.w || y >= im.h || !c) return;
    im.d[y * im.w + x] = c;
  }
  function hol(im, x, y) {
    if (x < 0 || y < 0 || x >= im.w || y >= im.h) return 0;
    return im.d[y * im.w + x];
  }
  function loesche(im, x, y) {
    if (x < 0 || y < 0 || x >= im.w || y >= im.h) return;
    im.d[y * im.w + x] = 0;
  }
  function rechteck(im, x, y, w, h, c) {
    for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) setz(im, i, j, c);
  }
  function kopie(im) { var n = bild(im.w, im.h); n.d.set(im.d); return n; }
  // Legt src auf dst (nur deckende Pixel)
  function lege(dst, src, dx, dy) {
    for (var y = 0; y < src.h; y++) for (var x = 0; x < src.w; x++) {
      var c = src.d[y * src.w + x];
      if (c) setz(dst, x + dx, y + dy, c);
    }
    return dst;
  }
  function ausschnitt(im, x0, y0, w, h) {
    var n = bild(w, h);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) n.d[y * w + x] = hol(im, x0 + x, y0 + y);
    return n;
  }
  function spiegelX(im) {
    var n = bild(im.w, im.h);
    for (var y = 0; y < im.h; y++) for (var x = 0; x < im.w; x++) n.d[y * im.w + x] = im.d[y * im.w + (im.w - 1 - x)];
    return n;
  }
  function spiegelY(im) {
    var n = bild(im.w, im.h);
    for (var y = 0; y < im.h; y++) for (var x = 0; x < im.w; x++) n.d[y * im.w + x] = im.d[(im.h - 1 - y) * im.w + x];
    return n;
  }
  // Dreht um 90° im Uhrzeigersinn
  function dreh90(im) {
    var n = bild(im.h, im.w);
    for (var y = 0; y < im.h; y++) for (var x = 0; x < im.w; x++) n.d[x * n.w + (n.w - 1 - y)] = im.d[y * im.w + x];
    return n;
  }
  function verschiebe(im, dx, dy) { return lege(bild(im.w, im.h), im, dx, dy); }
  // Farbtausch: Tabelle alteFarbe → neueFarbe
  function tausche(im, tab) {
    var n = kopie(im);
    for (var i = 0; i < n.d.length; i++) { var t = tab[n.d[i]]; if (t !== undefined) n.d[i] = t; }
    return n;
  }
  // Färbt alle deckenden Pixel per Funktion um
  function umfaerben(im, fn) {
    var n = kopie(im);
    for (var i = 0; i < n.d.length; i++) if (n.d[i]) n.d[i] = fn(n.d[i]);
    return n;
  }
  // Selektive Kontur: jeder leere Nachbarpixel eines deckenden Pixels wird
  // eine stark abgedunkelte Version der dunkelsten angrenzenden Farbe.
  function kontur(im, staerke) {
    var t = staerke === undefined ? 0.74 : staerke;
    var n = kopie(im), w = im.w, h = im.h;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (im.d[y * w + x]) continue;
      var best = 0, bh = 999;
      var nb = [hol(im, x, y - 1), hol(im, x, y + 1), hol(im, x - 1, y), hol(im, x + 1, y)];
      for (var k = 0; k < 4; k++) {
        var c = nb[k];
        if (!c || alphaVon(c) < 200) continue;
        var hh = helligkeit(c);
        if (hh < bh) { bh = hh; best = c; }
      }
      if (best) n.d[y * w + x] = bh < 60 ? KONTUR : mische(rgbVon(best) + 255 * ZWEI24, KONTUR, t);
    }
    return n;
  }

  // ---------- Paletten & Raster ----------
  function palette(basis, extra) {
    var p = { '.': 0, ' ': 0 }, k;
    if (basis) for (k in basis) p[k] = typeof basis[k] === 'number' ? basis[k] : F(basis[k]);
    if (extra) for (k in extra) p[k] = typeof extra[k] === 'number' ? extra[k] : F(extra[k]);
    return p;
  }
  var aktuellerName = '';
  // Zeichnet ein Zeichen-Raster (Array von Strings) mit Palette in ein Bild
  function raster(im, zeilen, pal, dx, dy) {
    dx = dx || 0; dy = dy || 0;
    var w = zeilen[0].length;
    for (var y = 0; y < zeilen.length; y++) {
      var z = zeilen[y];
      if (z.length !== w) throw new Error('Grafik ' + aktuellerName + ': Zeile ' + y + ' hat Länge ' + z.length + ' statt ' + w);
      for (var x = 0; x < w; x++) {
        var ch = z.charAt(x);
        var c = pal[ch];
        if (c === undefined) throw new Error('Grafik ' + aktuellerName + ': unbekanntes Zeichen "' + ch + '"');
        if (c) setz(im, x + dx, y + dy, c);
      }
    }
    return im;
  }
  function ausRaster(zeilen, pal) { return raster(bild(zeilen[0].length, zeilen.length), zeilen, pal, 0, 0); }

  // ---------- Mal-Helfer ----------
  function begrenze(v, a, b) { return v < a ? a : (v > b ? b : v); }
  // Wählt Ton aus einer Tonleiter (hell → dunkel) anhand Wert v (0..1)
  function tonAus(toene, v) {
    return toene[begrenze(Math.floor(v * toene.length), 0, toene.length - 1)];
  }
  // Schattierte Ellipse; Licht kommt von oben links.
  // toene: hell → dunkel. Bei ≥ 4 Tönen ist toene[0] der Glanzpunkt.
  function ellipse(im, cx, cy, rx, ry, toene, opt) {
    opt = opt || {};
    if (typeof toene === 'number') toene = [toene];
    var n = toene.length, k = n >= 4 ? 1 : 0, m = n - k;
    var lx = opt.lx === undefined ? -0.55 : opt.lx, ly = opt.ly === undefined ? -0.83 : opt.ly;
    var bias = opt.bias || 0, glanz = opt.glanz === undefined ? true : opt.glanz;
    for (var y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (var x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        var nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
        if (d > 1) continue;
        if (opt.nurOben && y + 0.5 > cy) continue;
        var c;
        if (n === 1) c = toene[0];
        else {
          var dot = nx * lx + ny * ly;
          var v = 0.5 - dot * 0.48 + (d > 0.55 ? (d - 0.55) * 0.55 : 0) + bias;
          var t = k + begrenze(Math.floor(begrenze((v - 0.12) / 0.92, 0, 0.999) * m), 0, m - 1);
          if (k && glanz && dot > 0.58 && d > 0.1 && d < 0.5) t = 0;
          c = toene[t];
        }
        setz(im, x, y, c);
      }
    }
    return im;
  }
  // Vereinigung mehrerer Kreise (Wolken, Büsche, Hügel), jede Beule eigens schattiert
  function klumpen(im, kreise, toene, opt) {
    opt = opt || {};
    var n = toene.length, k = n >= 4 ? 1 : 0, m = n - k;
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, i;
    for (i = 0; i < kreise.length; i++) {
      var q = kreise[i];
      minX = Math.min(minX, q[0] - q[2]); maxX = Math.max(maxX, q[0] + q[2]);
      minY = Math.min(minY, q[1] - q[2]); maxY = Math.max(maxY, q[1] + q[2]);
    }
    var bodenY = opt.boden === undefined ? 1e9 : opt.boden;
    for (var y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      for (var x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        var best = -1, bd = 2, bx = 0, byy = 0;
        for (i = 0; i < kreise.length; i++) {
          var c = kreise[i];
          var nx = (x + 0.5 - c[0]) / c[2], ny = (y + 0.5 - c[1]) / c[2];
          var d = nx * nx + ny * ny;
          if (d <= 1 && d < bd) { bd = d; best = i; bx = nx; byy = ny; }
        }
        if (best < 0 || y >= bodenY) continue;
        var dot = bx * -0.55 + byy * -0.83;
        var v = 0.5 - dot * 0.45 + (bd > 0.55 ? (bd - 0.55) * 0.5 : 0);
        if (opt.unten) v += (y - minY) / (maxY - minY) * opt.unten;
        var t = k + begrenze(Math.floor(begrenze((v - 0.12) / 0.92, 0, 0.999) * m), 0, m - 1);
        if (k && dot > 0.62 && bd > 0.12 && bd < 0.45) t = 0;
        setz(im, x, y, toene[t]);
      }
    }
    return im;
  }
  // Polygon (Punkte als [x,y]) mit Farbe oder Funktion(x,y)
  function polygon(im, pkt, farbe) {
    var minY = 1e9, maxY = -1e9, i;
    for (i = 0; i < pkt.length; i++) { minY = Math.min(minY, pkt[i][1]); maxY = Math.max(maxY, pkt[i][1]); }
    for (var y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      var yc = y + 0.5, xs = [];
      for (i = 0; i < pkt.length; i++) {
        var a = pkt[i], b = pkt[(i + 1) % pkt.length];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) {
          xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
        }
      }
      xs.sort(function (p, q) { return p - q; });
      for (i = 0; i + 1 < xs.length; i += 2) {
        for (var x = Math.ceil(xs[i] - 0.5); x + 0.5 < xs[i + 1]; x++) {
          setz(im, x, y, typeof farbe === 'function' ? farbe(x, y) : farbe);
        }
      }
    }
    return im;
  }
  function scheibe(im, cx, cy, r, farbe) {
    for (var y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r); y++)
      for (var x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r); x++) {
        var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) setz(im, x, y, typeof farbe === 'function' ? farbe(x, y) : farbe);
      }
  }
  // Dicker Strich entlang einer Punktfolge [x,y,(r)]
  function strich(im, pkt, r, farbe) {
    for (var i = 0; i + 1 < pkt.length; i++) {
      var a = pkt[i], b = pkt[i + 1];
      var ra = a[2] === undefined ? r : a[2], rb = b[2] === undefined ? r : b[2];
      var len = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      var st = Math.max(1, Math.ceil(len * 4));
      for (var s = 0; s <= st; s++) {
        var t = s / st;
        scheibe(im, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ra + (rb - ra) * t, farbe);
      }
    }
  }
  // Einfache Linie (1 px, Bresenham)
  function linie(im, x0, y0, x1, y1, c) {
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy;
    for (;;) {
      setz(im, x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  // Deterministischer Zufall (gleiches Bild bei jedem Start)
  function zufall(x, y, s) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function toene(liste) { return liste.map(F); }

  // ===================================================================
  // Sammlung der Frames
  // ===================================================================
  var liste = [];
  function neu(name, im) { liste.push({ name: name, im: im }); }

  // ===================================================================
  // JOH – Spielerfigur
  // ===================================================================
  var JOH = {
    K: '#1a1226', E: '#ffffff',
    Y: '#fff6dc', y: '#e8c88a',                        // Bommel
    A: '#ffb547', a: '#ee7d1e', z: '#a8480f',          // Strickmütze
    C: '#f99a3a', c: '#c25a12',                        // Mützen-Bündchen (gerippt)
    H: '#7a3b1c', J: '#a65a2a',                        // Haare
    S: '#ffd9b5', s: '#e9a77f', x: '#c56a45', m: '#9e3434', p: '#ff9c8c', // Haut
    G: '#8fe26c', g: '#44ad3e', d: '#21702c', Z: '#ffe46a', // Jacke, Reißverschluss
    B: '#7ca8ff', b: '#4064d6', n: '#25398a',          // Hose
    W: '#ffffff', w: '#c9d2e4', v: '#7c86a3', l: '#ff8a3a' // Turnschuhe
  };
  var JOH_FEUER = {
    C: '#ffffff', c: '#e8323a', y: '#f0b0a0',
    G: '#ffffff', g: '#d6dcec', d: '#8f97b6', Z: '#e8323a',
    B: '#ff8070', b: '#d8333a', n: '#86182a',
    l: '#e8323a'
  };

  // --- klein (16×16) ---
  var KOPF_K = [
    '................',
    '......YYy.......',
    '.....YYYyy......',
    '....AAyyyAa.....',
    '...AAaAaAaAaz...',
    '...CcCcCcCcCc...',
    '...HHSSSSSKSS...',
    '...HSSSSSSKSSS..',
    '....SSSSxSxSs...',
    '.....sSSSSSm....'
  ];
  var KOERPER_K = {
    stand: [
      '....dgGGGGGg....',
      '...SdgGGGGGgS...',
      '....nbBBBBBn....',
      '...WWWW..WWWWW..',
      '...vvvv..vvvvv..'
    ],
    run1: [
      '....dgGGGGGgGS..',
      '..SgdgGGGGGg....',
      '...nbBBBnBBBb...',
      '.WWWWb....bWWWW.',
      '.vvvv......vvvv.'
    ],
    run2: [
      '....dgGGGGGg....',
      '....dgSGGGGg....',
      '..WWnbBBBBb.....',
      '..vv.bWWWWW.....',
      '.....vvvvvv.....'
    ],
    run3: [
      '....dgGGGGGg....',
      '...SdgGGGGGgS...',
      '...nbBBBBBBb....',
      '..WWWWn..bWWWW..',
      '..vvvv....vvvv..'
    ],
    jump: [
      '....dgGGGGGgGGS.',
      '..SgdgGGGGGg....',
      '...nbBBBBBbWWW..',
      '..WWnb.....vvv..',
      '..vv............'
    ],
    skid: [
      '...dgGGGGGg.....',
      'SSgdgGGGGGg.....',
      '...nbBBBBBb.....',
      '....nbWW.bBWWW..',
      '....vvvv...vvvv.'
    ],
    swim1: [
      '....dgGGGGGgGGS.',
      '....dgGGGGGg....',
      '...nbBBBBBb.....',
      '.WWnb..nbWW.....',
      '.vv.....vv......'
    ],
    swim2: [
      '..SgdgGGGGGg....',
      '....dgGGGGGg....',
      '....nbBBBBb.....',
      '...WWWnbWWW.....',
      '...vvv..vvv.....'
    ]
  };
  var JOH_K_TOT = [
    '................',
    '.......YY.......',
    '......YYyy......',
    '.....AAAAAa.....',
    '....AAAAAAAa....',
    '...CcCcCcCcCc...',
    'SS.SKSKSSKSKS.SS',
    '.g.SSKSSSSKSS.g.',
    '.g.SKSKSSKSKS.g.',
    '.gg.SSSmmSSS.gg.',
    '..ggGGGGGGGGgg..',
    '...dgGGGGGGgd...',
    '....nbBBBBbn....',
    '...WWWW..WWWW...',
    '...vvvv..vvvv...',
    '................'
  ];
  var JOH_K_KLETTER = [
    '................',
    '.SS....YY.......',
    '.SS...yYYy......',
    '.gg.aAaAAaAa....',
    '.gdaAaAaAaAAa...',
    '.gdCcCcCCcCcC...',
    '..gdHHJHHJHH....',
    '..gd.HHHHHH.....',
    '..gdg.sSSs......',
    '..ggGGGGGGGGg...',
    '...gGGGGGGGGgSS.',
    '...dgGGGGGGgd...',
    '....nbBBBBBn....',
    '....nbB..bWWW...',
    '...WWWW..vvvv...',
    '................'
  ];
  function johKlein(pal, koerper, kopfDx, kopfDy) {
    var im = bild(16, 16);
    raster(im, KOPF_K, pal, kopfDx || 0, kopfDy || 0);
    raster(im, koerper, pal, 0, 10);
    return kontur(im);
  }

  // --- groß (16×32) ---
  var KOPF_G = [
    '................',
    '......YYy.......',
    '.....YYYYy......',
    '.....yYYyyAa....',
    '....AAaAaAaAa...',
    '...AAAaAaAaAaa..',
    '...AAaAaAaAaaz..',
    '...AaAaAaAaaaz..',
    '..CcCcCcCcCcCcc.',
    '...HHSSSSSSSSs..',
    '...HHSSSSSEKSs..',
    '...HSSSSSSEKSSS.',
    '...HSSSSxSxpSSs.',
    '....SSSSSxSSms..',
    '.....sSSSSSSs...'
  ];
  var RUMPF_G = [
    '.....dgggd......',
    '....gGGGGGGZg...',
    '...gGGGGGGGdGg..',
    '...gGGGGGGGdGg..',
    '...gGGGGGGGdgd..',
    '...ggGGGGGGdgd..',
    '...ddgggggggdd..',
    '....nbbbbbbbbn..'
  ];
  // Arme (werden über den Rumpf gelegt; Zeile 0 = Bildzeile 15)
  var ARME_G = {
    unten: [
      '................',
      '......dGGd......',
      '......dGGgd.....',
      '......dGGgd.....',
      '......dGGgd.....',
      '......dGgdd.....',
      '......dSSsd.....',
      '.......SSs......'
    ],
    vor: [
      '................',
      '......dGGd......',
      '......dGGGdd....',
      '.......dGGGGd...',
      '........ddGGgSS.',
      '..........ddSSs.',
      '................',
      '................'
    ],
    zurueck: [
      '................',
      '.....dGGd.......',
      '....dGGgd.......',
      '...dGGgd........',
      '.SSgGgd.........',
      '.sSdd...........',
      '................',
      '................'
    ],
    hoch: [
      '................',
      '......dGGGddd...',
      '......dGGGGGgSS.',
      '.......ddddddSs.',
      '................',
      '................',
      '................',
      '................'
    ],
    wurf: [
      '................',
      '......dGGd......',
      '......dGGGGGGgSS',
      '.......dddddddSs',
      '................',
      '................',
      '................',
      '................'
    ],
    schleuder: [
      '................',
      '....dGGd........',
      '..dGGgd.........',
      'SSgGd...........',
      'sS..............',
      '................',
      '................',
      '................'
    ]
  };
  var BEINE_G = {
    stand: [
      '....nbBBBBBBb...',
      '....nbBBBBBBb...',
      '....nbBBnbBBb...',
      '....nbBn.nbBb...',
      '....nbBn.nbBb...',
      '...lWWWw.lWWWWw.',
      '..WWWWWw.WWWWWw.',
      '..vvvvvv.vvvvvv.',
      '................'
    ],
    run1: [
      '....nbBBBBBBb...',
      '...nbBBBBBBBBb..',
      '...nbBn..nbBBb..',
      '..nbBn....nbBb..',
      '..nbn.....nbBb..',
      '.lWWw....lWWWw..',
      '.WWWWw...WWWWWw.',
      '.vvvvv...vvvvvv.',
      '................'
    ],
    run2: [
      '....nbBBBBBBb...',
      '....nbBBBBBBb...',
      '...nbBBBnbBBb...',
      '..nbBn..nbBb....',
      '.lWWw...nbBb....',
      '.vvvv..lWWWWw...',
      '.......WWWWWWw..',
      '.......vvvvvvv..',
      '................'
    ],
    run3: [
      '....nbBBBBBBb...',
      '....nbBBBBBBBb..',
      '....nbBn.nbBb...',
      '...nbBn...nbBb..',
      '...nbn.....nbb..',
      '..lWWw....lWWWw.',
      '.WWWWWw...WWWWw.',
      '.vvvvvv...vvvvv.',
      '................'
    ],
    jump: [
      '....nbBBBBBBBb..',
      '....nbBBBBBBBBb.',
      '....nbBBn..lWWw.',
      '....nbBn..WWWWw.',
      '....nbBn..vvvvv.',
      '...lWWWw........',
      '...WWWWWw.......',
      '...vvvvvv.......',
      '................'
    ],
    skid: [
      '...nbBBBBBBb....',
      '...nbBBBBBBBb...',
      '...nbBn..nbBBb..',
      '...nbBn...nbBb..',
      '...nbBn....nbBb.',
      '..lWWWw....lWWw.',
      '..WWWWWw..WWWWw.',
      '..vvvvvv..vvvvv.',
      '................'
    ],
    swim1: [
      '....nbBBBBBBb...',
      '....nbBBBBBBb...',
      '...nbBBn.nbBb...',
      '..nbBn...nbBb...',
      '.lWWw....nbBb...',
      '.vvvv...lWWWw...',
      '........WWWWWw..',
      '........vvvvvv..',
      '................'
    ],
    swim2: [
      '....nbBBBBBBb...',
      '...nbBBBBBBBBb..',
      '..nbBn....nbBb..',
      '.lWWw......lWWw.',
      '.WWWw......WWWw.',
      '.vvvv......vvvv.',
      '................',
      '................',
      '................'
    ]
  };
  var JOH_G_DUCK = [
    '....gGGGGGGg....',
    '...gGGGGGGGGg...',
    '..gGGGGGGGGGGg..',
    '..gGGGGGGGGGGGg.',
    '..dgGGGGGGSSgdd.',
    '..dnbBBBBBSSBbd.',
    '..nbBBBBBBBBBBb.',
    '.lWWWWwnblWWWWw.',
    '.vvvvvvv.vvvvvv.'
  ];
  var JOH_G_KLETTER = [
    '................',
    '.SS....YY.......',
    '.SS...yYYy......',
    '.gd...yYYy......',
    '.gd.aAAAAAAa....',
    '.gdaAAAAAAAAa...',
    '.gdAAaAaaAaAA...',
    '.gdAaAaAAaAaA...',
    '.gdAAaAaaAaAA...',
    '.gdAaAaAAaAaA...',
    '.gdCcCcCCcCcC...',
    '.gdcCcCccCcCc...',
    '.gddHHJHHJHH....',
    '.ggd.sHHHHs.....',
    '..ggdgGGGGgd....',
    '...gGGGGGGGGgg..',
    '...gGGGGGGGGGgd.',
    '...gGGGGGGGGgSS.',
    '...gGGGGGGGGgSS.',
    '...gGGGGGGGGg...',
    '...dgGGGGGGgd...',
    '...ddgGGGGgdd...',
    '....nbbbbbbn....',
    '....nbBBBBBb....',
    '....nbBBnBBb....',
    '....nbBn.nBb....',
    '....nbBn.nBb....',
    '....nbBn.WWWW...',
    '....nbBn.vvvv...',
    '...WWWWW........',
    '...vvvvv........',
    '................'
  ];
  function johGross(pal, beine, arme, opt) {
    opt = opt || {};
    var im = bild(16, 32);
    var kx = opt.kx || 0, ky = opt.ky || 0;
    raster(im, BEINE_G[beine], pal, opt.bx || 0, 23);
    raster(im, RUMPF_G, pal, kx, 15 + ky);
    raster(im, KOPF_G, pal, kx, ky);
    raster(im, ARME_G[arme], pal, kx, 15 + ky);
    return kontur(im);
  }

  function malJoh() {
    var pk = palette(JOH), pf = palette(JOH, JOH_FEUER);
    aktuellerName = 'joh_s';
    neu('joh_s_stand', johKlein(pk, KOERPER_K.stand));
    neu('joh_s_run1', johKlein(pk, KOERPER_K.run1));
    neu('joh_s_run2', johKlein(pk, KOERPER_K.run2, 0, -1));
    neu('joh_s_run3', johKlein(pk, KOERPER_K.run3));
    neu('joh_s_jump', johKlein(pk, KOERPER_K.jump));
    neu('joh_s_skid', johKlein(pk, KOERPER_K.skid, -1, 0));
    neu('joh_s_dead', kontur(ausRaster(JOH_K_TOT, pk)));
    var kl = kontur(ausRaster(JOH_K_KLETTER, pk));
    neu('joh_s_climb1', kl);
    neu('joh_s_climb2', spiegelX(kl));
    neu('joh_s_swim1', johKlein(pk, KOERPER_K.swim1));
    neu('joh_s_swim2', johKlein(pk, KOERPER_K.swim2));

    var arten = [['b', pk], ['f', pf]];
    for (var i = 0; i < arten.length; i++) {
      var t = arten[i][0], p = arten[i][1];
      aktuellerName = 'joh_' + t;
      neu('joh_' + t + '_stand', johGross(p, 'stand', 'unten'));
      neu('joh_' + t + '_run1', johGross(p, 'run1', 'vor'));
      neu('joh_' + t + '_run2', johGross(p, 'run2', 'unten', { ky: -1 }));
      neu('joh_' + t + '_run3', johGross(p, 'run3', 'zurueck'));
      neu('joh_' + t + '_jump', johGross(p, 'jump', 'hoch'));
      neu('joh_' + t + '_skid', johGross(p, 'skid', 'schleuder', { kx: -1 }));
      var du = bild(16, 32);
      raster(du, JOH_G_DUCK, p, 0, 23);
      raster(du, KOPF_G, p, 0, 8);
      neu('joh_' + t + '_duck', kontur(du));
      var kg = kontur(ausRaster(JOH_G_KLETTER, p));
      neu('joh_' + t + '_climb1', kg);
      neu('joh_' + t + '_climb2', spiegelX(kg));
      neu('joh_' + t + '_swim1', johGross(p, 'swim1', 'hoch'));
      neu('joh_' + t + '_swim2', johGross(p, 'swim2', 'zurueck'));
      neu('joh_' + t + '_throw', johGross(p, 'run3', 'wurf'));
    }
    // Mittelgroß (16×24): ausgewählte Zeilen des großen Joh
    var gross = johGross(pk, 'stand', 'unten');
    var behalte = [0, 1, 3, 4, 5, 7, 8, 9, 10, 11, 13, 14, 15, 16, 18, 20, 21, 22, 23, 26, 28, 29, 30, 31];
    var mit = bild(16, 24);
    for (var y = 0; y < 24; y++) for (var x = 0; x < 16; x++) mit.d[y * 16 + x] = gross.d[behalte[y] * 16 + x];
    neu('joh_m_stand', mit);
  }

  // ===================================================================
  // KACHELN je Thema
  // ===================================================================
  var THEMEN = {
    wiese: {
      stil: 'gras', erde: 'erde',
      oben: ['#d4ff8a', '#8ee05a', '#55b43e', '#2f7d32'],
      grund: ['#e8b070', '#c98446', '#9c5e2e', '#653a1c'],
      ziegel: ['#ffb27e', '#df6f3e', '#a8472a', '#4e2016'],
      block: ['#ffe0a8', '#e2ad66', '#ad763c', '#5e3a1a'],
      rohr: ['#e2fff8', '#7deedd', '#33bfae', '#1a8a80', '#0d5550'],
      kiste: ['#fff6b0', '#ffcf3a', '#e0960e', '#8a5206'],
      leer: ['#d8b890', '#b08c64', '#7e6040', '#46321e'],
      brett: ['#ffe2a0', '#e0a85a', '#a8702e', '#5e3a16'],
      kanone: ['#9aa6c0', '#6a7690', '#454e66', '#232838'],
      note: ['#fff4ff', '#ffc4f0', '#e888d8', '#9a4a96']
    },
    hoehle: {
      stil: 'fels', erde: 'stein',
      oben: ['#bff8ff', '#6fd0e0', '#3c8ea8', '#245470'],
      grund: ['#7e8cb8', '#5a668f', '#3e4870', '#232a48'],
      ziegel: ['#9fb4e8', '#5e74b8', '#3c4c88', '#1a2040'],
      block: ['#c4cce8', '#8c96c0', '#5c6690', '#2c3254'],
      rohr: ['#ffe2b8', '#f0a458', '#c06a2a', '#82401a', '#4a220c'],
      kiste: ['#fff6b0', '#ffcf3a', '#e0960e', '#8a5206'],
      leer: ['#a8a0c0', '#7c7498', '#565070', '#302c44'],
      brett: ['#d0c4ff', '#9c8ce0', '#6a5aa8', '#3a2e66'],
      kanone: ['#9aa6c0', '#6a7690', '#454e66', '#232838'],
      note: ['#f4fff8', '#b8ffd8', '#6ad8a8', '#2a8a66']
    },
    himmel: {
      stil: 'wolke', erde: 'wolke',
      oben: ['#ffffff', '#f4f8ff', '#cfe0fa', '#9ab4e0'],
      grund: ['#eef4ff', '#d6e4fb', '#b6caf0', '#8aa2d6'],
      ziegel: ['#fff2c0', '#f2c870', '#c89038', '#6a4a1c'],
      block: ['#ffffff', '#dce8ff', '#a8bce8', '#6478b0'],
      rohr: ['#ffffff', '#e2e8f4', '#b0bcd4', '#7a88a8', '#454f6c'],
      kiste: ['#fff6b0', '#ffcf3a', '#e0960e', '#8a5206'],
      leer: ['#e0d8d0', '#b8aca0', '#8a7e70', '#544a3e'],
      brett: ['#ffffff', '#f0f4ff', '#c4d2f0', '#8494c0'],
      kanone: ['#b4bcd8', '#8088a8', '#59607e', '#2e3348'],
      note: ['#fffcf0', '#ffe7a0', '#f2c040', '#a0700c']
    },
    wasser: {
      stil: 'sand', erde: 'sand',
      oben: ['#fff8d8', '#f6e2a4', '#dcc07a', '#a8884c'],
      grund: ['#ecd49a', '#d4b474', '#ad8c52', '#735a30'],
      ziegel: ['#ffc8c0', '#f08a88', '#c0585e', '#5e2232'],
      block: ['#e8fcff', '#9ed8e8', '#5ea4c0', '#2a5c78'],
      rohr: ['#fff0f4', '#ffb2c8', '#ec7298', '#b04068', '#601e3a'],
      kiste: ['#fff6b0', '#ffcf3a', '#e0960e', '#8a5206'],
      leer: ['#c8c0b0', '#a09888', '#746c5e', '#443e34'],
      brett: ['#d8fff0', '#88e8c8', '#40b090', '#1c6a54'],
      kanone: ['#9aa6c0', '#6a7690', '#454e66', '#232838'],
      note: ['#fff4ff', '#ffc4f0', '#e888d8', '#9a4a96']
    },
    burg: {
      stil: 'stein', erde: 'stein',
      oben: ['#e8e4f0', '#b4aec4', '#837c98', '#504a64'],
      grund: ['#a49cb6', '#7d7590', '#58516a', '#332e42'],
      ziegel: ['#c4bcd4', '#8c84a2', '#625a78', '#2c2838'],
      block: ['#d8d0e4', '#a29ab6', '#706884', '#3a3448'],
      rohr: ['#e8dcff', '#a690d8', '#7058a8', '#463470', '#241a3e'],
      kiste: ['#fff6b0', '#ffcf3a', '#e0960e', '#8a5206'],
      leer: ['#a8a0a8', '#7c7480', '#56505a', '#302c34'],
      brett: ['#e8c098', '#b88a5c', '#86603a', '#4a321c'],
      kanone: ['#8a8098', '#62586e', '#40384a', '#211c28'],
      note: ['#fff4f0', '#ffc8b0', '#f08a6a', '#9a3e2a']
    },
    schnee: {
      stil: 'schnee', erde: 'frost',
      oben: ['#ffffff', '#eef6ff', '#c4dcf6', '#88a8d8'],
      grund: ['#b8a0c8', '#8e74a4', '#66507e', '#3e2e54'],
      ziegel: ['#d8f0ff', '#8ec4ec', '#5a8cc4', '#28406c'],
      block: ['#f0fbff', '#bfe4f8', '#86b8e0', '#46709e'],
      rohr: ['#f0f8ff', '#a8d8ff', '#5ea4e8', '#2e68b0', '#16386a'],
      kiste: ['#fff6b0', '#ffcf3a', '#e0960e', '#8a5206'],
      leer: ['#c8c4d4', '#9c98ac', '#706c80', '#423e50'],
      brett: ['#ffffff', '#e0f0ff', '#a8c8ec', '#5c7cac'],
      kanone: ['#9aa6c0', '#6a7690', '#454e66', '#232838'],
      note: ['#f4fdff', '#c8f0ff', '#7ccaf0', '#2e78a8']
    }
  };

  // Erd-/Gesteinsstruktur für Boden und Inneres
  function erdMuster(im, th, y0) {
    var g = toene(th.grund), x, y;
    for (y = y0; y < 16; y++) for (x = 0; x < 16; x++) setz(im, x, y, g[1]);
    if (th.erde === 'erde' || th.erde === 'frost') {
      // Kiesel
      var kiesel = [[2, 3], [9, 1], [12, 8], [5, 10], [1, 13], [10, 13], [14, 3], [7, 6]];
      for (var i = 0; i < kiesel.length; i++) {
        var kx = kiesel[i][0], ky = kiesel[i][1];
        if (ky < y0) continue;
        setz(im, kx, ky, g[0]); setz(im, kx + 1, ky, g[0]);
        setz(im, kx, ky + 1, g[2]); setz(im, kx + 1, ky + 1, g[2]);
        if (ky + 2 < 16) { setz(im, kx, ky + 2, g[3]); setz(im, kx + 1, ky + 2, g[3]); }
      }
      for (y = y0; y < 16; y++) for (x = 0; x < 16; x++) {
        var r = zufall(x, y, 7);
        if (r < 0.06) setz(im, x, y, g[3]); else if (r < 0.12) setz(im, x, y, g[2]);
      }
      if (th.erde === 'frost') {
        var kr = [[4, 4], [12, 11], [8, 14]];
        for (i = 0; i < kr.length; i++) {
          if (kr[i][1] < y0 + 1) continue;
          setz(im, kr[i][0], kr[i][1], F('#e8f8ff'));
          setz(im, kr[i][0] - 1, kr[i][1], F('#9ad0f0')); setz(im, kr[i][0] + 1, kr[i][1], F('#9ad0f0'));
          setz(im, kr[i][0], kr[i][1] - 1, F('#9ad0f0')); setz(im, kr[i][0], kr[i][1] + 1, F('#9ad0f0'));
        }
      }
    } else if (th.erde === 'stein') {
      // große Steinquader, versetzt
      for (y = y0; y < 16; y++) for (x = 0; x < 16; x++) {
        var band = y >> 3, off = band % 2 ? 4 : 0;
        var lx = (x + off) % 8, ly = y % 8;
        var c = g[1];
        if (ly === 7 || lx === 7) c = g[3];
        else if (ly === 0 || lx === 0) c = g[0];
        else if (ly === 6 || lx === 6) c = g[2];
        else if (zufall(x, y, 3) < 0.08) c = g[2];
        setz(im, x, y, c);
      }
    } else if (th.erde === 'sand') {
      for (y = y0; y < 16; y++) for (x = 0; x < 16; x++) {
        var w = (x + Math.round(Math.sin((y) * 1.1) * 2) + y * 2) % 8;
        if (w === 0 && y % 4 === 1) setz(im, x, y, g[2]);
        else if (zufall(x, y, 11) < 0.07) setz(im, x, y, g[0]);
        else if (zufall(x, y, 12) < 0.05) setz(im, x, y, g[2]);
      }
      // Muschel
      if (y0 < 9) {
        setz(im, 10, 10, F('#ffe8f0')); setz(im, 11, 10, F('#ffc0d0')); setz(im, 12, 10, F('#ffe8f0'));
        setz(im, 10, 11, F('#e890a8')); setz(im, 11, 11, F('#ffe8f0')); setz(im, 12, 11, F('#e890a8'));
      }
    } else if (th.erde === 'wolke') {
      for (y = y0; y < 16; y++) for (x = 0; x < 16; x++) {
        var a = Math.sin((x + 3) * 0.8) + Math.sin(y * 0.9 + x * 0.3);
        if (a > 1.2) setz(im, x, y, g[0]); else if (a < -1.3) setz(im, x, y, g[2]);
      }
    }
  }

  function kachelGround(th) {
    var im = bild(16, 16), o = toene(th.oben), g = toene(th.grund), x, y;
    erdMuster(im, th, 0);
    var tiefe, i;
    if (th.stil === 'gras') {
      tiefe = [5, 6, 5, 4, 5, 6, 6, 5, 4, 5, 5, 6, 5, 4, 5, 6];
      for (x = 0; x < 16; x++) {
        for (y = 0; y < tiefe[x]; y++) {
          var c = o[2];
          if (y === 0) c = x % 3 === 1 ? o[0] : o[1];
          else if (y === 1) c = x % 4 === 2 ? o[0] : o[1];
          else if (y === tiefe[x] - 1) c = o[3];
          else if ((x + y) % 5 === 0) c = o[1];
          setz(im, x, y, c);
        }
        setz(im, x, tiefe[x], g[3]);
      }
      // kleine Blüte
      setz(im, 11, 1, F('#ffffff')); setz(im, 12, 2, F('#fff07a'));
    } else if (th.stil === 'schnee' || th.stil === 'wolke') {
      tiefe = [5, 6, 6, 5, 4, 4, 5, 6, 7, 6, 5, 4, 4, 5, 5, 5];
      for (x = 0; x < 16; x++) {
        for (y = 0; y < tiefe[x]; y++) {
          var c2 = o[1];
          if (y === 0) c2 = o[0];
          else if (y >= tiefe[x] - 1) c2 = o[3];
          else if (y >= tiefe[x] - 2) c2 = o[2];
          setz(im, x, y, c2);
        }
        if (th.stil === 'schnee') setz(im, x, tiefe[x], g[3]);
      }
      if (th.stil === 'schnee') {
        // Glitzer
        setz(im, 3, 1, F('#bfe6ff')); setz(im, 10, 2, F('#bfe6ff'));
      }
    } else if (th.stil === 'sand') {
      for (x = 0; x < 16; x++) {
        setz(im, x, 0, o[0]); setz(im, x, 1, o[1]); setz(im, x, 2, o[1]);
        setz(im, x, 3, (x % 6 < 3) ? o[2] : o[1]);
        setz(im, x, 4, o[2]);
      }
      // Seegras-Büschel
      setz(im, 4, 0, F('#7ad88a')); setz(im, 12, 1, F('#7ad88a'));
    } else if (th.stil === 'fels' || th.stil === 'stein') {
      for (x = 0; x < 16; x++) {
        setz(im, x, 0, o[0]); setz(im, x, 1, o[1]); setz(im, x, 2, o[1]);
        setz(im, x, 3, o[2]); setz(im, x, 4, o[3]);
      }
      if (th.stil === 'fels') {
        // Kristall-Moos
        var moos = [2, 7, 13];
        for (i = 0; i < moos.length; i++) { setz(im, moos[i], 1, o[0]); setz(im, moos[i] + 1, 2, o[0]); }
      } else {
        setz(im, 7, 1, o[2]); setz(im, 7, 2, o[2]); setz(im, 15, 1, o[2]); setz(im, 15, 2, o[2]);
        setz(im, 0, 1, o[0]); setz(im, 8, 1, o[0]);
      }
    }
    return im;
  }
  function kachelDirt(th) { var im = bild(16, 16); erdMuster(im, th, 0); return im; }

  function kachelBrick(th) {
    var z = toene(th.ziegel), im = bild(16, 16);
    for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) {
      var band = y >> 2, ly = y & 3, off = band % 2 ? 4 : 0, lx = (x + off) & 7;
      var c;
      if (ly === 3 || lx === 7) c = z[3];
      else if (ly === 0) c = lx === 6 ? z[1] : z[0];
      else if (lx === 0) c = z[0];
      else if (ly === 2 || lx === 6) c = z[2];
      else c = zufall(x, y, 21) < 0.12 ? z[2] : z[1];
      setz(im, x, y, c);
    }
    return im;
  }
  // Harter Block: genietete Platte mit Fase
  function kachelBlock(th) {
    var b = toene(th.block), im = bild(16, 16), x, y;
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
      var c = b[1];
      if (x === 0 || y === 0 || x === 15 || y === 15) c = b[3];
      else if (x === 1 || y === 1) c = b[0];
      else if (x === 14 || y === 14) c = b[2];
      else if (x === 2 && y < 14 || y === 2 && x < 14) c = b[0];
      else if (x === 13 || y === 13) c = b[2];
      setz(im, x, y, c);
    }
    // Ecken etwas abrunden
    setz(im, 0, 0, b[3]);
    var niete = [[4, 4], [10, 4], [4, 10], [10, 10]];
    for (var i = 0; i < niete.length; i++) {
      var nx = niete[i][0], ny = niete[i][1];
      setz(im, nx, ny, b[0]); setz(im, nx + 1, ny, b[1]);
      setz(im, nx, ny + 1, b[1]); setz(im, nx + 1, ny + 1, b[3]);
    }
    // diagonale Rille
    for (i = 6; i <= 9; i++) { setz(im, i, 15 - i, b[2]); setz(im, i + 1, 15 - i, b[0]); }
    return im;
  }
  function sternPunkte(cx, cy, ra, ri, dreh) {
    var p = [];
    for (var i = 0; i < 10; i++) {
      var w = -Math.PI / 2 + i * Math.PI / 5 + (dreh || 0), r = i % 2 ? ri : ra;
      p.push([cx + Math.cos(w) * r, cy + Math.sin(w) * r]);
    }
    return p;
  }
  // Fragekiste mit Stern (stufe 0..2 = Animationsphase) oder leer
  function kachelKiste(th, stufe, leer) {
    var k = toene(leer ? th.leer : th.kiste), im = bild(16, 16), x, y;
    var hell = stufe === 1 ? 0.18 : (stufe === 2 ? -0.12 : 0);
    function t(c) { return hell > 0 ? mische(c, WEISS, hell) : (hell < 0 ? mische(c, KONTUR, -hell) : c); }
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
      var c = k[1];
      if (x === 0 || y === 0 || x === 15 || y === 15) c = k[3];
      else if (x === 1 || y === 1) c = k[0];
      else if (x === 14 || y === 14) c = k[2];
      setz(im, x, y, x === 0 || y === 0 || x === 15 || y === 15 ? c : t(c));
    }
    loesche(im, 0, 0); loesche(im, 15, 0); loesche(im, 0, 15); loesche(im, 15, 15);
    var ecken = [[3, 3], [12, 3], [3, 12], [12, 12]];
    for (var i = 0; i < ecken.length; i++) {
      setz(im, ecken[i][0], ecken[i][1], t(k[3]));
      setz(im, ecken[i][0] - 1, ecken[i][1] - 1, t(k[0]));
    }
    if (!leer) {
      var sternA = F(stufe === 1 ? '#ffffff' : '#fff8e0');
      var sternB = F('#ff7a30');
      var p = sternPunkte(8, 8.4, 5.6, 2.4, 0);
      var s = bild(16, 16);
      var sternC = F(stufe === 2 ? '#ffd890' : '#ffe6b0');
      polygon(s, p, function (px, py) { return (px - 8) * 0.4 + (py - 8.4) > 1.6 ? sternC : sternA; });
      for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
        var c2 = s.d[y * 16 + x];
        if (c2) { setz(im, x, y, c2); continue; }
        if (hol(s, x - 1, y) || hol(s, x + 1, y) || hol(s, x, y - 1) || hol(s, x, y + 1)) setz(im, x, y, sternB);
      }
      // Glanzpunkt wandert mit der Phase
      setz(im, 6 + stufe, 6 + (stufe === 2 ? 1 : 0), F('#ffffff'));
    } else {
      // Delle
      setz(im, 7, 7, k[2]); setz(im, 8, 7, k[2]); setz(im, 7, 8, k[2]); setz(im, 8, 8, k[0]);
    }
    return im;
  }
  // Röhre: 32 breit, Kopf (lip) bzw. Schaft
  function rohrBild(th, kopf) {
    var r = toene(th.rohr), im = bild(32, 16);
    function ton(x, x0, x1) {
      var t = (x - x0) / (x1 - x0);
      if (x === x0 || x === x1) return r[4];
      if (t < 0.1) return r[2];
      if (t < 0.28) return r[0];
      if (t < 0.45) return r[1];
      if (t < 0.75) return r[2];
      return r[3];
    }
    var x, y;
    if (kopf) {
      for (y = 0; y < 16; y++) {
        var x0 = y < 7 ? 0 : 2, x1 = y < 7 ? 31 : 29;
        for (x = x0; x <= x1; x++) {
          var c = ton(x, x0, x1);
          if (y === 0 || y === 6) c = r[4];
          else if (y === 1 && x > x0 && x < x1) c = mische(c, WEISS, 0.35);
          else if (y === 5 && x > x0 && x < x1) c = mische(c, KONTUR, 0.3);
          if (y === 7 && x > x0 && x < x1) c = mische(c, KONTUR, 0.45);
          setz(im, x, y, c);
        }
      }
    } else {
      for (y = 0; y < 16; y++) for (x = 2; x <= 29; x++) setz(im, x, y, ton(x, 2, 29));
      // Ring-Muster als Wiedererkennung
      for (x = 3; x <= 28; x++) if (x % 4 === 0) setz(im, x, 11, mische(ton(x, 2, 29), KONTUR, 0.25));
    }
    return im;
  }
  function kachelSemi(th) {
    var b = toene(th.brett), im = bild(16, 16);
    for (var x = 0; x < 16; x++) {
      setz(im, x, 0, b[0]); setz(im, x, 1, b[1]); setz(im, x, 2, b[1]);
      setz(im, x, 3, x % 8 === 7 ? b[3] : b[2]); setz(im, x, 4, b[3]);
    }
    // Stützen
    for (var y = 5; y < 9; y++) { setz(im, 3, y, b[3]); setz(im, 12, y, b[3]); }
    setz(im, 2, 1, b[3]); setz(im, 10, 1, b[3]);
    return im;
  }
  function kachelBridge(th) {
    var b = toene(th.brett), im = bild(16, 16), x;
    for (x = 0; x < 16; x++) {
      var fuge = x % 4 === 3;
      setz(im, x, 2, fuge ? b[3] : b[0]);
      setz(im, x, 3, fuge ? b[3] : b[1]);
      setz(im, x, 4, fuge ? b[3] : b[1]);
      setz(im, x, 5, fuge ? b[3] : b[2]);
      setz(im, x, 6, b[3]);
    }
    // Seil / Kette oben
    for (x = 0; x < 16; x++) setz(im, x, 0, x % 4 < 2 ? F('#c8c0b0') : F('#7a7060'));
    for (x = 1; x < 16; x += 4) setz(im, x, 1, F('#7a7060'));
    return im;
  }
  function kachelKanoneOben(th) {
    var k = toene(th.kanone), im = bild(16, 16), x, y;
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
      var c = k[1];
      if (x === 0 || x === 15 || y === 0) c = k[3];
      else if (x === 1 || y === 1) c = k[0];
      else if (x === 14) c = k[2];
      if (y === 11 || y === 12) c = (x === 0 || x === 15) ? k[3] : (y === 11 ? k[2] : k[3]);
      setz(im, x, y, c);
    }
    loesche(im, 0, 0); loesche(im, 15, 0);
    // Mündung (rund, dunkel) mit Eichel-Emblem darüber
    ellipse(im, 8, 6, 4.2, 4, [F('#0e0a14')]);
    ellipse(im, 7.4, 5.4, 2.6, 2.4, [F('#2a2236')]);
    setz(im, 6, 4, F('#4a4060'));
    // Bänder
    for (x = 1; x < 15; x++) setz(im, x, 13, k[0]);
    return im;
  }
  function kachelKanoneUnten(th) {
    var k = toene(th.kanone), im = bild(16, 16), x, y;
    for (y = 0; y < 16; y++) for (x = 2; x < 14; x++) {
      var c = k[1];
      if (x === 2 || x === 13) c = k[3];
      else if (x === 3) c = k[0];
      else if (x === 12) c = k[2];
      setz(im, x, y, c);
    }
    for (x = 2; x < 14; x++) { setz(im, x, 0, k[3]); setz(im, x, 15, k[3]); }
    setz(im, 5, 4, k[0]); setz(im, 10, 4, k[0]); setz(im, 5, 11, k[0]); setz(im, 10, 11, k[0]);
    setz(im, 6, 5, k[3]); setz(im, 11, 5, k[3]); setz(im, 6, 12, k[3]); setz(im, 11, 12, k[3]);
    return im;
  }
  function kachelNote(th) {
    var n = toene(th.note), im = bild(16, 16), x, y;
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
      var c = n[1];
      if (x === 0 || y === 0 || x === 15 || y === 15) c = n[3];
      else if (x === 1 || y === 1) c = n[0];
      else if (x === 14 || y === 14) c = n[2];
      setz(im, x, y, c);
    }
    loesche(im, 0, 0); loesche(im, 15, 0); loesche(im, 0, 15); loesche(im, 15, 15);
    var note = [
      '......KK.',
      '......KKK',
      '......K.K',
      '......K..',
      '......K..',
      '......K..',
      '..KKKKK..',
      '.KKKKKK..',
      '.KKKKK...',
      '..KKK....'
    ];
    var pal = palette({ K: n[3] });
    raster(im, note, pal, 3, 3);
    setz(im, 5, 10, n[0]);
    return im;
  }

  function malKacheln() {
    for (var name in THEMEN) {
      var th = THEMEN[name], p = 't_' + name + '_';
      aktuellerName = p;
      neu(p + 'ground', kachelGround(th));
      neu(p + 'dirt', kachelDirt(th));
      neu(p + 'brick', kachelBrick(th));
      neu(p + 'block', kachelBlock(th));
      neu(p + 'q1', kachelKiste(th, 0));
      neu(p + 'q2', kachelKiste(th, 1));
      neu(p + 'q3', kachelKiste(th, 2));
      neu(p + 'used', kachelKiste(th, 0, true));
      var kopf = rohrBild(th, true), schaft = rohrBild(th, false);
      neu(p + 'pipe_tl', ausschnitt(kopf, 0, 0, 16, 16));
      neu(p + 'pipe_tr', ausschnitt(kopf, 16, 0, 16, 16));
      neu(p + 'pipe_l', ausschnitt(schaft, 0, 0, 16, 16));
      neu(p + 'pipe_r', ausschnitt(schaft, 16, 0, 16, 16));
      neu(p + 'semi', kachelSemi(th));
      neu(p + 'bridge', kachelBridge(th));
      neu(p + 'cannon_top', kachelKanoneOben(th));
      neu(p + 'cannon_base', kachelKanoneUnten(th));
      neu(p + 'note', kachelNote(th));
    }
  }

  // ===================================================================
  // Themenunabhängige Kacheln
  // ===================================================================
  function malSonderKacheln() {
    var x, y, im;
    aktuellerName = 't_sonder';
    var lava = toene(['#fff8b0', '#ffd23a', '#ff8a1e', '#e0401a', '#a01c16', '#5e0c10']);
    function lavaOben(phase) {
      var im2 = bild(16, 16);
      for (x = 0; x < 16; x++) {
        var welle = Math.round(1.6 + Math.sin((x + phase * 4) * Math.PI / 8) * 1.5);
        for (y = welle; y < 16; y++) {
          var c;
          if (y === welle) c = lava[0];
          else if (y === welle + 1) c = lava[1];
          else if (y < welle + 4) c = lava[2];
          else if (y < 10) c = lava[3];
          else c = lava[4];
          if (y > 7 && zufall(x + phase * 3, y, 5) < 0.08) c = lava[2];
          setz(im2, x, y, c);
        }
      }
      return im2;
    }
    neu('t_lava1', lavaOben(0));
    neu('t_lava2', lavaOben(2));
    im = bild(16, 16);
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
      var r = zufall(x, y, 33);
      setz(im, x, y, r < 0.1 ? lava[3] : (r < 0.16 ? lava[5] : lava[4]));
    }
    scheibe(im, 4.5, 5.5, 1.6, lava[2]); setz(im, 4, 5, lava[1]);
    scheibe(im, 11.5, 11.5, 1.2, lava[3]);
    neu('t_lavadeep', im);

    var wa = [F('#ffffff'), F('#c8f0ffee'), F('#6cc4f0cc'), F('#3c8ed8c0'), F('#2e74c4c0')];
    function wasserOben(phase) {
      var im2 = bild(16, 16);
      for (x = 0; x < 16; x++) {
        var welle = Math.round(2 + Math.sin((x + phase * 4) * Math.PI / 8) * 1.4);
        for (y = welle; y < 16; y++) {
          var c = wa[4];
          if (y === welle) c = wa[0];
          else if (y === welle + 1) c = wa[1];
          else if (y < welle + 4) c = wa[2];
          else if (y < 9) c = wa[3];
          setz(im2, x, y, c);
        }
      }
      return im2;
    }
    neu('t_water_top1', wasserOben(0));
    neu('t_water_top2', wasserOben(2));
    im = bild(16, 16);
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
      var c3 = wa[4];
      if ((y === 5 && x > 2 && x < 8) || (y === 12 && x > 9 && x < 14)) c3 = F('#5aa8e8c8');
      setz(im, x, y, c3);
    }
    neu('t_water', im);

    // Stacheln
    im = bild(16, 16);
    var met = toene(['#ffffff', '#d4dcec', '#98a4c0', '#5c6680', '#2c3244']);
    for (var s = 0; s < 3; s++) {
      var bx = s * 5 + 0.5;
      polygon(im, [[bx + 2.6, 2], [bx + 5.2, 12], [bx, 12]], function (px) {
        var rel = px - (bx);
        return rel < 2 ? met[1] : (rel < 3 ? met[2] : met[3]);
      });
      setz(im, Math.floor(bx + 2), 3, met[0]);
    }
    for (x = 0; x < 16; x++) { setz(im, x, 12, met[1]); setz(im, x, 13, met[2]); setz(im, x, 14, met[3]); setz(im, x, 15, met[4]); }
    neu('t_spike', kontur(im));

    // Ranke
    var gr = toene(['#c8ff8a', '#7ed650', '#3e9e3a', '#1e5e26']);
    function ranke(top) {
      var im2 = bild(16, 16);
      for (y = top ? 6 : 0; y < 16; y++) {
        var xx = 7 + Math.round(Math.sin(y * Math.PI / 8));
        setz(im2, xx, y, gr[1]); setz(im2, xx + 1, y, gr[2]);
      }
      ellipse(im2, 4, 5, 3, 1.6, gr.slice(1), {});
      ellipse(im2, 12, 12, 3, 1.6, gr.slice(1), {});
      if (top) {
        strich(im2, [[8, 7], [9, 4], [7, 2], [5, 3]], 0.7, gr[1]);
        setz(im2, 5, 4, gr[2]);
      }
      return kontur(im2);
    }
    neu('t_vine', ranke(false));
    neu('t_vine_top', ranke(true));

    // Zielstange
    im = bild(16, 16);
    for (y = 0; y < 16; y++) { setz(im, 7, y, F('#ffffff')); setz(im, 8, y, F('#a8c4d8')); }
    neu('t_pole', kontur(im));
    im = bild(16, 16);
    ellipse(im, 8, 9, 4.5, 4.5, toene(['#ffffff', '#ffe46a', '#e8a81c', '#9a6008']));
    for (y = 14; y < 16; y++) { setz(im, 7, y, F('#ffffff')); setz(im, 8, y, F('#a8c4d8')); }
    neu('t_pole_top', kontur(im));

    // Kette
    im = bild(16, 16);
    var ke = toene(['#e8e8f0', '#a8a8b8', '#6a6a7c']);
    for (var g2 = 0; g2 < 2; g2++) {
      var oy = g2 * 8;
      for (y = 0; y < 6; y++) { setz(im, 6, oy + y + 1, ke[0]); setz(im, 9, oy + y + 1, ke[2]); }
      setz(im, 7, oy, ke[0]); setz(im, 8, oy, ke[1]); setz(im, 7, oy + 7, ke[1]); setz(im, 8, oy + 7, ke[2]);
      setz(im, 7, oy + 4, ke[1]); setz(im, 8, oy + 4, ke[1]);
    }
    neu('t_chain', kontur(im));

    // Hebel-Kristall (Burg-Schalter)
    function kristall(glanz) {
      var im2 = bild(16, 16);
      var so = toene(['#e0d8f0', '#a89cc4', '#6c6090', '#3a3256']);
      for (x = 3; x < 13; x++) { setz(im2, x, 13, so[0]); setz(im2, x, 14, so[1]); setz(im2, x, 15, so[2]); }
      for (x = 5; x < 11; x++) setz(im2, x, 12, so[1]);
      var kc = glanz ? toene(['#ffffff', '#b8fff8', '#5ef0e8', '#18a8b8']) : toene(['#e8ffff', '#7ef0f0', '#2cc4d4', '#127c94']);
      polygon(im2, [[8, 0.5], [12, 5], [10.5, 12], [5.5, 12], [4, 5]], function (px, py) {
        if (px < 6) return kc[1];
        if (px < 8) return kc[0];
        if (px < 10) return kc[2];
        return kc[3];
      });
      linie(im2, 8, 1, 8, 11, kc[1]);
      if (glanz) { setz(im2, 2, 2, F('#ffffff')); setz(im2, 13, 4, F('#ffffff')); setz(im2, 14, 9, F('#b8fff8')); }
      return kontur(im2);
    }
    neu('t_axe1', kristall(false));
    neu('t_axe2', kristall(true));

    // Eisblock
    im = bild(16, 16);
    var ei = toene(['#ffffff', '#d8f4ff', '#a2d8f4', '#68a8d8', '#3a70a8']);
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
      var c4 = ei[2];
      if (x === 0 || y === 0) c4 = ei[1];
      if (x === 15 || y === 15) c4 = ei[4];
      else if (x === 14 || y === 14) c4 = ei[3];
      if ((x + y === 6 || x + y === 7 || x + y === 15) && x > 0 && y > 0 && x < 14 && y < 14) c4 = ei[0];
      if (x + y === 8 && x > 0 && y > 0) c4 = ei[1];
      setz(im, x, y, c4);
    }
    neu('t_ice', im);

    // Förderband
    function band(phase) {
      var im2 = bild(16, 16);
      var b = toene(['#a8b0c8', '#6c7490', '#454b62', '#22263a']);
      for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
        var c5 = b[1];
        if (y === 0) c5 = b[3];
        else if (y === 1) c5 = ((x + phase) % 4 < 2) ? F('#ffd040') : b[3];
        else if (y === 2) c5 = b[0];
        else if (y === 15) c5 = b[3];
        else if (y === 14) c5 = ((x - phase + 16) % 4 < 2) ? b[2] : b[3];
        setz(im2, x, y, c5);
      }
      // Rollen
      for (var rr = 0; rr < 2; rr++) {
        var cx = 4 + rr * 8;
        ellipse(im2, cx, 8.5, 3.2, 3.2, toene(['#d8dce8', '#8c94ac', '#50566c']));
        var w = (phase / 4) * Math.PI;
        setz(im2, Math.round(cx - 0.5 + Math.cos(w) * 1.6), Math.round(8 + Math.sin(w) * 1.6), b[3]);
        setz(im2, Math.round(cx - 0.5 - Math.cos(w) * 1.6), Math.round(8 - Math.sin(w) * 1.6), b[3]);
      }
      return im2;
    }
    neu('t_conveyor1', band(0));
    neu('t_conveyor2', band(2));
  }

  // ===================================================================
  // DEKO
  // ===================================================================
  var GRUEN = toene(['#d6ff9a', '#8ee05a', '#55b43e', '#2f7d32']);
  var WOLKE = toene(['#ffffff', '#ffffff', '#e2eeff', '#b4c8ec']);
  var STEIN = toene(['#f2e6cc', '#d4c0a0', '#a89070', '#6e5a44']);

  function mauer(im, x0, y0, w, h, st) {
    for (var y = y0; y < y0 + h; y++) for (var x = x0; x < x0 + w; x++) {
      var band = Math.floor((y - y0) / 5), ly = (y - y0) % 5, off = band % 2 ? 5 : 0, lx = (x - x0 + off) % 10;
      var c = st[1];
      if (ly === 4 || lx === 9) c = st[3];
      else if (ly === 0) c = st[0];
      else if (ly === 3) c = st[2];
      else if (zufall(x, y, 77) < 0.07) c = st[2];
      setz(im, x, y, c);
    }
  }
  function zinnen(im, x0, y0, w, st) {
    for (var x = x0; x < x0 + w; x++) {
      if (((x - x0) % 8) < 5) for (var y = y0; y < y0 + 5; y++) {
        var c = st[1];
        if (y === y0) c = st[0];
        if ((x - x0) % 8 === 4) c = st[2];
        setz(im, x, y, c);
      }
    }
  }
  function torbogen(im, cx, unten, bw, hoehe, farbe) {
    var r = bw / 2;
    for (var y = unten - hoehe; y < unten; y++) for (var x = Math.floor(cx - r); x < Math.ceil(cx + r); x++) {
      var dx = x + 0.5 - cx, dy = y + 0.5 - (unten - hoehe + r);
      if (dy < 0 && dx * dx + dy * dy > r * r) continue;
      setz(im, x, y, farbe);
    }
  }
  function fenster(im, cx, y0, h) {
    torbogen(im, cx, y0 + h, 4, h, F('#2a1a30'));
    setz(im, Math.floor(cx - 1), y0 + 2, F('#ffd86a'));
  }

  // Blümchen und Grasbüschel auf Hügeln
  function huegelDeko(im, anzahl, saat) {
    for (var i = 0; i < anzahl; i++) {
      var hx = 3 + Math.floor(zufall(i, saat, 9) * (im.w - 6)), hy = 6 + Math.floor(zufall(i, saat + 1, 9) * (im.h - 8));
      if (!hol(im, hx - 1, hy - 1) || !hol(im, hx + 1, hy + 1) || !hol(im, hx - 1, hy + 1) || !hol(im, hx + 1, hy - 1)) continue;
      if (i % 3 === 0) {
        setz(im, hx, hy - 1, F('#ffffff')); setz(im, hx - 1, hy, F('#ffffff')); setz(im, hx + 1, hy, F('#ffffff'));
        setz(im, hx, hy + 1, F('#ffffff')); setz(im, hx, hy, F('#ffd23a'));
      } else {
        setz(im, hx - 1, hy, F('#3c8a3a')); setz(im, hx, hy - 1, F('#3c8a3a')); setz(im, hx + 1, hy, F('#3c8a3a'));
        setz(im, hx, hy, F('#3c8a3a'));
      }
    }
  }
  function malDeko() {
    var im, x, y, i;
    aktuellerName = 'deko';
    // Hügel
    im = bild(80, 35);
    ellipse(im, 40, 37, 38.5, 35.5, toene(['#b8f08a', '#86d464', '#5cb048', '#3c8a3a']), { glanz: false });
    huegelDeko(im, 14, 1);
    neu('d_hill_big', kontur(im));
    im = bild(48, 19);
    ellipse(im, 24, 21, 22.5, 19.5, toene(['#b8f08a', '#86d464', '#5cb048', '#3c8a3a']), { glanz: false });
    huegelDeko(im, 6, 4);
    neu('d_hill_small', kontur(im));
    // Büsche
    im = bild(32, 16);
    klumpen(im, [[8, 12, 7], [17, 9, 8.5], [25, 12, 6.5]], GRUEN, { unten: 0.2 });
    neu('d_bush1', kontur(im));
    im = bild(64, 16);
    klumpen(im, [[8, 12, 7], [18, 9, 8.5], [30, 10, 8], [42, 9, 8.5], [55, 12, 7]], GRUEN, { unten: 0.2 });
    neu('d_bush3', kontur(im));
    // Wolken
    im = bild(32, 24);
    klumpen(im, [[9, 15, 6.5], [16, 10, 8], [23, 15, 6.5], [16, 16, 7]], WOLKE, { boden: 22, unten: 0.25 });
    neu('d_cloud1', kontur(im));
    im = bild(64, 24);
    klumpen(im, [[9, 15, 6.5], [18, 10, 8], [30, 12, 8], [42, 9, 8.5], [54, 15, 6.5], [32, 16, 7], [20, 16, 6], [44, 16, 6]], WOLKE, { boden: 22, unten: 0.25 });
    neu('d_cloud3', kontur(im));
    // Baum (Pappel)
    im = bild(16, 48);
    rechteck(im, 7, 34, 2, 14, F('#8a5a32')); rechteck(im, 8, 34, 1, 14, F('#5e3a1e'));
    ellipse(im, 8, 19, 6.6, 17, GRUEN);
    for (y = 4; y < 34; y += 3) for (x = 2; x < 14; x += 3) {
      var xx = x + (y % 2), c = hol(im, xx, y);
      if (c && zufall(xx, y, 3) < 0.6) setz(im, xx, y, mische(c, KONTUR, 0.22));
    }
    neu('d_tree', kontur(im));
    // Zaun
    im = bild(16, 16);
    var holz = toene(['#ffe8c0', '#e6bc80', '#b0844c', '#6e4c26']);
    for (x = 0; x < 16; x++) {
      setz(im, x, 6, holz[0]); setz(im, x, 7, holz[2]);
      setz(im, x, 11, holz[0]); setz(im, x, 12, holz[2]);
    }
    for (var p = 0; p < 2; p++) {
      var px = p === 0 ? 2 : 10;
      for (y = 3; y < 16; y++) { setz(im, px, y, holz[0]); setz(im, px + 1, y, holz[1]); setz(im, px + 2, y, holz[2]); }
      setz(im, px + 1, 2, holz[1]);
    }
    neu('d_fence', kontur(im));

    // Burg 80×80
    im = bild(80, 80);
    mauer(im, 4, 40, 72, 40, STEIN); zinnen(im, 4, 35, 72, STEIN);
    mauer(im, 22, 10, 36, 30, STEIN); zinnen(im, 22, 5, 36, STEIN);
    torbogen(im, 40, 80, 16, 22, F('#1e1224'));
    for (y = 60; y < 80; y++) setz(im, 40, y, F('#3a2a40'));
    fenster(im, 32, 18, 9); fenster(im, 48, 18, 9);
    fenster(im, 13, 50, 8); fenster(im, 67, 50, 8);
    // Banner
    rechteck(im, 28, 42, 5, 10, F('#b04ad8')); rechteck(im, 47, 42, 5, 10, F('#b04ad8'));
    setz(im, 30, 46, F('#ffd23a')); setz(im, 49, 46, F('#ffd23a'));
    loesche(im, 30, 51); loesche(im, 49, 51);
    neu('d_castle', kontur(im));

    // Große Burg 144×176
    im = bild(144, 176);
    mauer(im, 4, 96, 136, 80, STEIN); zinnen(im, 4, 91, 136, STEIN);
    mauer(im, 4, 44, 30, 132, STEIN); zinnen(im, 4, 39, 30, STEIN);
    mauer(im, 110, 44, 30, 132, STEIN); zinnen(im, 110, 39, 30, STEIN);
    mauer(im, 44, 28, 56, 68, STEIN); zinnen(im, 44, 23, 56, STEIN);
    mauer(im, 60, 8, 24, 20, STEIN); zinnen(im, 60, 3, 24, STEIN);
    torbogen(im, 72, 176, 30, 44, F('#1e1224'));
    for (y = 140; y < 176; y += 6) for (x = 58; x < 87; x++) if (hol(im, x, y)) setz(im, x, y, F('#3a2a40'));
    fenster(im, 19, 60, 12); fenster(im, 125, 60, 12);
    fenster(im, 19, 110, 12); fenster(im, 125, 110, 12);
    fenster(im, 60, 44, 12); fenster(im, 84, 44, 12); fenster(im, 72, 12, 10);
    fenster(im, 50, 110, 10); fenster(im, 94, 110, 10);
    rechteck(im, 64, 66, 16, 22, F('#b04ad8'));
    for (y = 0; y < 4; y++) for (x = 0; x < 16; x++) if (x < y * 2 || x > 15 - y * 2) {}
    loesche(im, 71, 87); loesche(im, 72, 87); setz(im, 71, 86, F('#ffd23a')); setz(im, 72, 86, F('#ffd23a'));
    polygon(im, [[72, 70], [76, 76], [72, 82], [68, 76]], F('#ffd23a'));
    neu('d_castle_big', kontur(im));

    // Zielfahne (Wimpel, Befestigung rechts)
    im = bild(16, 16);
    polygon(im, [[15, 1], [15, 14], [1, 7.5]], function (px, py) { return py < 5 ? F('#4ee0c0') : (py < 10 ? F('#22b896') : F('#14806a')); });
    polygon(im, sternPunkte(10.5, 7.8, 3.2, 1.4, 0), F('#fff6a0'));
    neu('d_flag', kontur(im));
    // Burgfahne
    im = bild(16, 16);
    for (y = 0; y < 16; y++) { setz(im, 2, y, F('#e8e0d0')); }
    polygon(im, [[3, 1], [14, 2], [12, 5], [14, 8], [3, 9]], function (px, py) { return py < 4 ? F('#d488ff') : F('#9a44d0'); });
    setz(im, 7, 4, F('#ffd23a')); setz(im, 8, 5, F('#ffd23a')); setz(im, 7, 5, F('#ffd23a')); setz(im, 8, 4, F('#fff2a0'));
    neu('d_castleflag', kontur(im));

    // Schneemann
    im = bild(16, 32);
    var sn = toene(['#ffffff', '#f2f8ff', '#c8dcf4', '#8ea8d4']);
    ellipse(im, 8, 25, 6.4, 6, sn); ellipse(im, 8, 16, 4.8, 4.5, sn); ellipse(im, 8, 9, 3.8, 3.6, sn);
    rechteck(im, 5, 2, 6, 4, F('#3a3450')); rechteck(im, 4, 5, 8, 1, F('#2a2438')); setz(im, 5, 2, F('#5a5470'));
    setz(im, 9, 8, KONTUR); setz(im, 7, 8, KONTUR);
    setz(im, 11, 9, F('#ff8a2a')); setz(im, 12, 9, F('#ff8a2a')); setz(im, 13, 10, F('#e0601a'));
    rechteck(im, 4, 12, 8, 2, F('#e8323a')); rechteck(im, 5, 14, 2, 4, F('#c0222a'));
    setz(im, 9, 16, KONTUR); setz(im, 9, 19, KONTUR); setz(im, 9, 24, KONTUR);
    strich(im, [[12, 16], [15, 13]], 0.5, F('#8a5a32'));
    neu('d_snowman', kontur(im));
    // Koralle
    im = bild(16, 32);
    var ko = toene(['#ffd8e0', '#ff8aa8', '#e04a7a', '#9a2050']);
    function ast(pkt, r) { strich(im, pkt, r, function (px, py) { return (px + py) % 3 === 0 ? ko[2] : ko[1]; }); }
    ast([[8, 31], [8, 20], [6, 13], [3, 6]], 1.4);
    ast([[8, 22], [12, 16], [13, 8]], 1.2);
    ast([[6, 14], [8, 9], [8, 3]], 1);
    ast([[12, 16], [14, 13]], 0.8);
    ast([[4, 10], [2, 9]], 0.7);
    scheibe(im, 3, 5.5, 1.3, ko[0]); scheibe(im, 13, 7.5, 1.3, ko[0]); scheibe(im, 8, 2.5, 1.2, ko[0]);
    neu('d_coral', kontur(im));
    // Fackeln
    function fackel(f) {
      var im2 = bild(16, 16);
      rechteck(im2, 7, 9, 2, 6, F('#6a5a50')); setz(im2, 7, 9, F('#9a8a80'));
      rechteck(im2, 5, 8, 6, 2, F('#8a7a70')); rechteck(im2, 5, 8, 6, 1, F('#b0a090'));
      var fl = toene(['#fffbe0', '#ffe060', '#ff9a2a', '#e0401a']);
      if (f === 0) {
        polygon(im2, [[8, 0.5], [11, 5], [10.5, 8], [5.5, 8], [5, 5]], fl[2]);
        polygon(im2, [[8, 3], [9.8, 6], [9, 8], [7, 8], [6.3, 6]], fl[1]);
        setz(im2, 8, 6, fl[0]); setz(im2, 7, 7, fl[0]);
      } else {
        polygon(im2, [[6.5, 1], [10.5, 4], [11, 8], [5, 8], [5, 4.5]], fl[2]);
        polygon(im2, [[7, 3.5], [9.6, 5.5], [9.5, 8], [6.5, 8], [6.2, 6]], fl[1]);
        setz(im2, 8, 6, fl[0]); setz(im2, 8, 7, fl[0]);
      }
      return kontur(im2);
    }
    neu('d_torch1', fackel(0));
    neu('d_torch2', fackel(1));
    // Tropfstein
    im = bild(16, 32);
    var ts = toene(['#c8d0f0', '#8c96c8', '#5c6696', '#343c64']);
    polygon(im, [[1, 0], [15, 0], [12, 10], [10, 20], [8.5, 29], [7, 20], [4, 10]], function (px, py) {
      var rel = (px - 8) / (7 - py * 0.22);
      return rel < -0.4 ? ts[1] : (rel < 0.1 ? ts[0] : (rel < 0.5 ? ts[2] : ts[3]));
    });
    setz(im, 8, 31, F('#a8e0ff'));
    neu('d_stalactite', kontur(im));
    // Pilzbaum 48×48
    im = bild(48, 48);
    var st = toene(['#fff8e8', '#f2e2c4', '#cdb894', '#94805e']);
    for (y = 18; y < 48; y++) for (x = 19; x < 29; x++) {
      var t = (x - 19) / 9;
      setz(im, x, y, t < 0.2 ? st[0] : (t < 0.6 ? st[1] : (t < 0.85 ? st[2] : st[3])));
    }
    for (x = 17; x < 31; x++) setz(im, x, 47, st[2]);
    ellipse(im, 24, 18, 23, 15, toene(['#e8f4ff', '#7ab8f0', '#4a7ad0', '#2c4a98']), { nurOben: true });
    for (x = 2; x < 46; x++) { setz(im, x, 18, F('#2c4a98')); setz(im, x, 19, x % 3 ? F('#f2d8b8') : F('#cdb894')); }
    var punkte = [[12, 9, 3], [25, 6, 3.5], [36, 11, 2.6], [19, 14, 1.8], [31, 15, 1.6], [6, 15, 1.5]];
    for (i = 0; i < punkte.length; i++) ellipse(im, punkte[i][0], punkte[i][1], punkte[i][2], punkte[i][2] * 0.8, toene(['#fffbd0', '#fff27a', '#e8c84a']));
    neu('d_mushroomtree', kontur(im));
  }

  // ===================================================================
  // GEGENSTÄNDE
  // ===================================================================
  var GOLD = toene(['#fffbd0', '#ffe060', '#f4b02a', '#c47a10', '#7a4606']);
  function taler(rx, ry, cx, cy, groesse, praegung) {
    var im = bild(16, 16);
    var r = Math.max(rx, 0.6);
    // Rand dunkler, Fläche hell
    ellipse(im, cx, cy, r, ry, [GOLD[3]]);
    if (r > 1.5) ellipse(im, cx - 0.3, cy, r - 1, ry - 1, [GOLD[1], GOLD[1], GOLD[2]], { glanz: false });
    else rechteck(im, Math.floor(cx) - 1, Math.round(cy - ry) + 1, 1, Math.round(ry * 2) - 2, GOLD[1]);
    if (praegung && r > 3) {
      var j = ['..KK', '...K', '...K', 'K..K', '.KK.'];
      var jj = bild(4, 5);
      raster(jj, j, palette({ K: GOLD[3] }));
      if (r < 4.5) {
        // gestaucht
        var neuJ = bild(3, 5);
        for (var y = 0; y < 5; y++) for (var x = 0; x < 3; x++) neuJ.d[y * 3 + x] = jj.d[y * 4 + Math.min(3, Math.round(x * 1.5))];
        jj = neuJ;
      }
      lege(im, jj, Math.round(cx - jj.w / 2), Math.round(cy - 2.5));
      setz(im, Math.round(cx - r + 1.6), Math.round(cy - ry + 2), GOLD[0]);
    }
    return kontur(im);
  }
  function malGegenstaende() {
    var im, x, y, i;
    aktuellerName = 'gegenstaende';
    neu('taler1', taler(5, 7, 8, 8, 1, true));
    neu('taler2', taler(3.6, 7, 8, 8, 1, true));
    neu('taler3', taler(1.2, 7, 8, 8, 1, false));
    neu('taler4', spiegelX(taler(3.6, 7, 8, 8, 1, true)));
    neu('taler_pop1', taler(3.6, 5.5, 8, 8, 1, false));
    neu('taler_pop2', taler(2.6, 5.5, 8, 8, 1, false));
    neu('taler_pop3', taler(1, 5.5, 8, 8, 1, false));
    neu('taler_pop4', spiegelX(taler(2.6, 5.5, 8, 8, 1, false)));

    // Brezel mit Augen
    var BREZEL = palette({ L: '#ffe6a0', B: '#e8a448', b: '#b06a26', w: '#ffffff', K: '#1a1226' });
    var brezelRaster = [
      '................',
      '................',
      '...LLL....LLL...',
      '..LwBBL..LBBBL..',
      '.LB..BBLLBB..BB.',
      '.LB...KBBK...BB.',
      '.LB...KBBK...Bb.',
      '.LB..BB..BB..Bb.',
      '.LBBBB....BBwBb.',
      '..BBB......BBb..',
      '..BB........Bb..',
      '...BB......Bb...',
      '....BBBwBBBb....',
      '.....bbbbbb.....',
      '................',
      '................'
    ];
    aktuellerName = 'brezel';
    neu('brezel', kontur(ausRaster(brezelRaster, BREZEL)));

    // Peperoni (Feuer-Power-up)
    var pepRaster = [
      '................',
      '.......gg.......',
      '........g.......',
      '.....gGGGg......',
      '....rRRRRRr.....',
      '....RWWRRRRr....',
      '....RWRKRKRr....',
      '....RRRKRKRr....',
      '.....RRRRRRr....',
      '.....RRRRRRrq...',
      '......RRRRRrq...',
      '.......RRRRrq...',
      '........RRrrq...',
      '.........Rrq....',
      '..........q.....',
      '................'
    ];
    aktuellerName = 'pepper';
    neu('pepper1', kontur(ausRaster(pepRaster, palette({ R: '#ff5a48', r: '#d02a30', q: '#8a1220', W: '#ffd0c8', K: '#1a1226', G: '#7ee050', g: '#2e8a2e' }))));
    var pep2 = pepRaster.slice();
    pep2[5] = '....RRRRRRRr....';
    pep2[6] = '....RRRKRKWr....';
    pep2[9] = '.....RRWRRRrq...';
    neu('pepper2', kontur(ausRaster(pep2, palette({ R: '#ff7a5a', r: '#e8403a', q: '#a01a26', W: '#fff6c0', K: '#1a1226', G: '#a8f070', g: '#3ea83a' }))));

    // Sternkeks
    function sternkeks(f) {
      var im2 = bild(16, 16);
      var keks = toene(['#fff2c8', '#f6cf86', '#d89a50', '#a0642a']);
      var p = sternPunkte(8, 8.6, 7.6, 3.6, 0);
      polygon(im2, p, function (px, py) {
        var v = (px - 8) * 0.5 + (py - 8.6) * 0.8;
        return v < -3 ? keks[0] : (v < 1.5 ? keks[1] : keks[2]);
      });
      // Zuckerguss-Rand innen
      var guss = F(f ? '#ffb0d8' : '#ffffff');
      var inner = sternPunkte(8, 8.6, 5.4, 2.4, 0);
      var im3 = bild(16, 16);
      polygon(im3, inner, guss);
      for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
        if (im3.d[y * 16 + x] && (!hol(im3, x - 1, y) || !hol(im3, x + 1, y) || !hol(im3, x, y - 1) || !hol(im3, x, y + 1))) setz(im2, x, y, guss);
      }
      setz(im2, 7, 8, KONTUR); setz(im2, 7, 9, KONTUR); setz(im2, 9, 8, KONTUR); setz(im2, 9, 9, KONTUR);
      setz(im2, 8, 11, F('#9e3434'));
      setz(im2, 5, 11, F(f ? '#ffffff' : '#ff8ab0')); setz(im2, 11, 6, F(f ? '#ffffff' : '#8ad8ff'));
      return kontur(im2);
    }
    neu('star1', sternkeks(0));
    neu('star2', sternkeks(1));

    // Grünes Herz mit Mütze
    im = bild(16, 16);
    var hz = toene(['#e8ffc8', '#8ee86a', '#46b43e', '#237a2e']);
    klumpen(im, [[5, 9.5, 3.6], [11, 9.5, 3.6]], hz);
    polygon(im, [[1.5, 10], [14.5, 10], [8, 15.6]], function (px, py) { return px > 9 ? hz[3] : hz[2]; });
    ellipse(im, 8, 5.6, 4.6, 3, toene(['#ffb547', '#ee7d1e', '#a8480f']), { nurOben: true });
    for (x = 3; x < 13; x++) setz(im, x, 6, x % 2 ? F('#ffd47e') : F('#d9741a'));
    scheibe(im, 8, 1.8, 1.4, F('#fff6dc'));
    setz(im, 6, 9, KONTUR); setz(im, 10, 9, KONTUR); setz(im, 6, 8, F('#ffffff'));
    setz(im, 7, 11, F('#1e5e26')); setz(im, 8, 11, F('#1e5e26')); setz(im, 9, 11, F('#1e5e26'));
    neu('herz', kontur(im));

    // Feuerball 8×8 (4 Drehstufen)
    im = bild(8, 8);
    var fe = toene(['#ffffff', '#fff27a', '#ffb02a', '#f0501a']);
    scheibe(im, 4.4, 4.4, 2.9, fe[3]);
    scheibe(im, 4.2, 4.2, 2, fe[2]);
    scheibe(im, 3.9, 3.9, 1.1, fe[1]);
    setz(im, 3, 3, fe[0]);
    setz(im, 0, 5, fe[3]); setz(im, 1, 6, fe[2]); setz(im, 7, 2, fe[2]); setz(im, 6, 0, fe[3]);
    for (i = 0; i < 4; i++) { neu('fire' + (i + 1), im); im = dreh90(im); }

    // Ziegelsplitter 8×8
    im = bild(8, 8);
    var zs = toene(THEMEN.wiese.ziegel);
    polygon(im, [[0.5, 1], [6, 0.5], [7.5, 4], [5, 7.5], [1, 6]], function (px, py) {
      if (py === 3) return zs[3];
      return py < 2 ? zs[0] : (px > 4 ? zs[2] : zs[1]);
    });
    neu('shard', kontur(im));

    // Staubwolke
    var pu = toene(['#ffffff', '#ffffff', '#e4e4f0', '#b4b4c8']);
    im = bild(16, 16); klumpen(im, [[8, 9, 3.5], [5.5, 10, 2.5], [10.5, 10, 2.5]], pu); neu('puff1', kontur(im));
    im = bild(16, 16); klumpen(im, [[8, 8, 4.5], [4, 10, 3], [12, 10, 3], [8, 12, 3]], pu); neu('puff2', kontur(im));
    im = bild(16, 16); klumpen(im, [[3, 5, 2.3], [12, 4, 2], [4, 12, 2.3], [12.5, 12, 2.5], [8, 8.5, 1.6]], pu); neu('puff3', kontur(im));

    // Glitzer 8×8
    var gl = [F('#ffffff'), F('#fff27a'), F('#ffb02a')];
    im = bild(8, 8); setz(im, 3, 3, gl[0]); setz(im, 4, 4, gl[0]); setz(im, 3, 4, gl[1]); setz(im, 4, 3, gl[1]);
    neu('sparkle1', im);
    im = bild(8, 8);
    for (i = 0; i < 8; i++) { setz(im, i, 3, i === 3 ? gl[0] : gl[1]); setz(im, i, 4, i === 4 ? gl[0] : gl[1]); }
    for (i = 1; i < 7; i++) { setz(im, 3, i, gl[0]); setz(im, 4, i, gl[0]); }
    loesche(im, 0, 3); loesche(im, 7, 4);
    setz(im, 1, 1, gl[2]); setz(im, 6, 6, gl[2]); setz(im, 6, 1, gl[2]); setz(im, 1, 6, gl[2]);
    neu('sparkle2', im);
    im = bild(8, 8);
    setz(im, 3, 3, gl[0]); setz(im, 4, 4, gl[0]); setz(im, 3, 1, gl[1]); setz(im, 4, 6, gl[1]); setz(im, 1, 4, gl[1]); setz(im, 6, 3, gl[1]);
    setz(im, 0, 0, gl[2]); setz(im, 7, 7, gl[2]);
    neu('sparkle3', im);

    // Ziffern 4×6
    var ziffern = [
      ['111', '101', '101', '101', '111'], ['010', '110', '010', '010', '111'], ['111', '001', '111', '100', '111'],
      ['111', '001', '011', '001', '111'], ['101', '101', '111', '001', '001'], ['111', '100', '111', '001', '111'],
      ['111', '100', '111', '101', '111'], ['111', '001', '010', '010', '010'], ['111', '101', '111', '101', '111'],
      ['111', '101', '111', '001', '111']
    ];
    function glyphe(im2, g, ox, oy, farbe, schatten) {
      for (var yy = 0; yy < 5; yy++) for (var xx = 0; xx < 3; xx++) if (g[yy].charAt(xx) === '1') {
        if (!hol(im2, ox + xx + 1, oy + yy + 1)) setz(im2, ox + xx + 1, oy + yy + 1, schatten);
      }
      for (yy = 0; yy < 5; yy++) for (xx = 0; xx < 3; xx++) if (g[yy].charAt(xx) === '1') setz(im2, ox + xx, oy + yy, farbe);
    }
    for (i = 0; i < 10; i++) {
      im = bild(4, 6);
      glyphe(im, ziffern[i], 0, 0, WEISS, F('#3a2a50'));
      neu('num_' + i, im);
    }
    im = bild(16, 6);
    var gruen1 = F('#9cff6a'), schat = F('#1e4a1e');
    glyphe(im, ziffern[1], 1, 0, gruen1, schat);
    glyphe(im, ['101', '101', '101', '101', '111'], 6, 0, gruen1, schat);
    glyphe(im, ['111', '101', '111', '100', '100'], 11, 0, gruen1, schat);
    neu('num_1up', im);

    // Zwischenfahne
    function zwischenfahne(aktiv) {
      var im2 = bild(16, 32);
      for (y = 3; y < 30; y++) { setz(im2, 3, y, F('#ffffff')); setz(im2, 4, y, F('#9aa8c0')); }
      ellipse(im2, 4, 2.5, 2, 2, toene(aktiv ? ['#ffffff', '#fff27a', '#e8a81c'] : ['#e0e0e8', '#a8a8b8', '#70708a']));
      rechteck(im2, 1, 28, 7, 4, F('#8a7a6a')); rechteck(im2, 1, 28, 7, 1, F('#c0b0a0'));
      if (aktiv) {
        polygon(im2, [[5, 4], [15, 5.5], [13, 8.5], [15, 11.5], [5, 13]], function (px, py) { return py < 7 ? F('#ffb547') : (py < 10 ? F('#ee7d1e') : F('#c05a10')); });
        polygon(im2, sternPunkte(9, 8.6, 2.8, 1.2, 0), F('#ffffff'));
      } else {
        polygon(im2, [[5, 18], [12, 19], [11, 22], [12, 25], [5, 26]], function (px, py) { return py < 21 ? F('#c8c8d8') : F('#9898ac'); });
      }
      return kontur(im2);
    }
    neu('checkpoint1', zwischenfahne(false));
    neu('checkpoint2', zwischenfahne(true));

    // Bewegliche Plattform 16×8
    var pl = toene(['#e8f0ff', '#a8b8d8', '#6a7ca8', '#3a4670']);
    var ho = toene(['#ffe0a0', '#e0a85a', '#a8702e', '#5e3a16']);
    function plattform(teil) {
      var im2 = bild(16, 8);
      for (y = 0; y < 8; y++) for (x = 0; x < 16; x++) {
        var c = ho[1];
        if (y === 0) c = ho[0]; else if (y === 6) c = ho[2]; else if (y === 7) c = ho[3];
        else if (y === 3 && x % 5 === 2) c = ho[2];
        setz(im2, x, y, c);
      }
      if (teil === 'l' || teil === 'r') {
        var kx = teil === 'l' ? 0 : 12;
        for (y = 0; y < 8; y++) for (x = kx; x < kx + 4; x++) setz(im2, x, y, y === 0 ? pl[0] : (y > 5 ? pl[3] : pl[1]));
        setz(im2, kx + 1, 3, pl[3]); setz(im2, kx + 2, 3, pl[0]);
        if (teil === 'l') { loesche(im2, 0, 0); loesche(im2, 0, 7); } else { loesche(im2, 15, 0); loesche(im2, 15, 7); }
      }
      return im2;
    }
    neu('plat_l', plattform('l'));
    neu('plat_m', plattform('m'));
    neu('plat_r', plattform('r'));

    // Sprungfeder: Platten oben/unten, dazwischen Windungen als Ringe
    function feder(h) {
      var im2 = bild(16, h);
      var me = toene(['#ffffff', '#d4dcec', '#98a4c0', '#5c6680']);
      var rotT = toene(['#ffb0a8', '#f04a3a', '#a81a26']);
      var spH = h - 8, ringe = h === 16 ? 3 : (h === 24 ? 4 : 4);
      var abst = spH / ringe;
      for (var j = 0; j < ringe; j++) {
        var ry = Math.round(4 + j * abst + (abst - 2) / 2);
        // hinterer Bogen (dunkel), vorderer Bogen (hell)
        for (var q = 4; q <= 11; q++) setz(im2, q, ry, me[3]);
        for (q = 3; q <= 12; q++) setz(im2, q, ry + 1, q < 6 ? me[0] : (q < 10 ? me[1] : me[2]));
        // Verbindung zum nächsten Ring
        if (j < ringe - 1) {
          var ny = Math.round(4 + (j + 1) * abst + (abst - 2) / 2);
          for (var yy = ry + 2; yy < ny; yy++) setz(im2, 12, yy, me[2]);
        }
      }
      rechteck(im2, 1, 0, 14, 4, rotT[1]); rechteck(im2, 1, 0, 14, 1, rotT[0]); rechteck(im2, 1, 3, 14, 1, rotT[2]);
      rechteck(im2, 1, h - 4, 14, 4, rotT[1]); rechteck(im2, 1, h - 4, 14, 1, rotT[0]); rechteck(im2, 1, h - 1, 14, 1, rotT[2]);
      setz(im2, 3, 1, WEISS); setz(im2, 3, h - 3, WEISS);
      return kontur(im2);
    }
    neu('spring1', feder(16));
    neu('spring2', feder(24));
    neu('spring3', feder(32));

    // Schlüssel
    im = bild(16, 16);
    ellipse(im, 4.5, 8, 3.6, 3.6, GOLD);
    scheibe(im, 4.5, 8, 1.3, 0);
    loesche(im, 4, 7); loesche(im, 4, 8);
    rechteck(im, 8, 7, 7, 2, GOLD[2]); rechteck(im, 8, 7, 7, 1, GOLD[1]);
    rechteck(im, 11, 9, 1, 3, GOLD[2]); rechteck(im, 13, 9, 2, 2, GOLD[2]);
    neu('key', kontur(im));
  }

  // ===================================================================
  // GEGNER
  // ===================================================================
  function malGegner() {
    var im, x, y, i;
    // --- Mopp ---
    aktuellerName = 'mopp';
    var MOPP = palette({
      K: '#1a1226', E: '#ffffff', P: '#d8cbe8', p: '#a993c9', q: '#75609c', F: '#5a3a2a', f: '#8a5a3a'
    });
    var moppA = [
      '................',
      '......p..p......',
      '....p.PpPPp.p...',
      '...pPPPPPPPPpp..',
      '..pPPPPKPPPPKPq.',
      '.pPPPPPPKPPKPPq.',
      '..PPPPPPEKPEKPq.',
      '.pPPPPPPEKPEKpq.',
      '..pPPPPPPPPPPpq.',
      '.qpPPPPPPPKPPpq.',
      '..qpPPPPPKPKppq.',
      '.qqppPpPpPppqq..',
      '..qqpqpqpqpqqq..',
      '....FFf...FFf...',
      '...FFFFf.FFFFf..',
      '................'
    ];
    var moppB = moppA.slice();
    moppB[1] = '.......p..p.....';
    moppB[2] = '...p.pPPpPp.p...';
    moppB[13] = '.....FFf.FFf....';
    moppB[14] = '....FFFFfFFFf...';
    var m1 = kontur(ausRaster(moppA, MOPP));
    neu('mopp_w1', m1);
    neu('mopp_w2', kontur(ausRaster(moppB, MOPP)));
    neu('mopp_flat', kontur(ausRaster([
      '................',
      '...p.p..p.p.p...',
      '..pPPPPPPPPPPp..',
      '.pPPPKKPPKKPPPq.',
      '.qpPPPPPPPPPPpq.',
      '..qqpqpqpqpqqq..',
      '...FFf....FFf...',
      '................'
    ], MOPP)));
    neu('mopp_dead', spiegelY(m1));

    // --- Schnecko ---
    aktuellerName = 'schnecko';
    var KOERPER = toene(['#fff4c8', '#ffe39a', '#e8b860', '#a8783a']);
    function schnecke(haus, phase) {
      var im2 = bild(16, 24);
      var s = phase ? 0.6 : 0;
      ellipse(im2, 8 + s * 0.5, 21.3, 7.2 + s * 0.4, 2.4, KOERPER);
      ellipse(im2, 12.4 + s, 15.5 - s, 2.4, 5.6, KOERPER);
      var ax = Math.round(s);
      linie(im2, 11 + ax, 11, 10 + ax, 6 - ax, KOERPER[2]);
      linie(im2, 13 + ax, 11, 13 + ax, 5 - ax, KOERPER[2]);
      rechteck(im2, 9 + ax, 4 - ax, 2, 2, WEISS); setz(im2, 10 + ax, 4 - ax, KONTUR); setz(im2, 10 + ax, 5 - ax, KONTUR);
      rechteck(im2, 12 + ax, 3 - ax, 3, 2, WEISS); setz(im2, 14 + ax, 3 - ax, KONTUR); setz(im2, 14 + ax, 4 - ax, KONTUR);
      setz(im2, Math.round(14 + s), 17, F('#a8483a'));
      // Helm-Haus
      ellipse(im2, 6.4, 13.6, 6.1, 6.6, haus);
      for (x = 0; x < 13; x++) {
        if (hol(im2, x, 16) && x < 12) setz(im2, x, 16, x % 3 === 1 ? F('#ffffff') : F('#ffe28a'));
        if (hol(im2, x, 17) && x < 12) setz(im2, x, 17, F('#c9a040'));
      }
      polygon(im2, [[6.5, 4], [8.3, 7.5], [4.7, 7.5]], F('#ffe28a'));
      setz(im2, 6, 5, F('#ffffff'));
      return kontur(im2);
    }
    function haus(rot) {
      return toene(rot ? ['#ffd0c8', '#ff7a6a', '#d83a3a', '#8a1a26'] : ['#e0ffb8', '#8ee05a', '#3e9e3a', '#1e5e26']);
    }
    function schale(hausT, guckt) {
      var im2 = bild(16, 16);
      ellipse(im2, 8, 9.5, 6.6, 6.2, hausT);
      for (x = 0; x < 16; x++) {
        if (hol(im2, x, 12)) setz(im2, x, 12, x % 3 === 1 ? F('#ffffff') : F('#ffe28a'));
        if (hol(im2, x, 13)) setz(im2, x, 13, F('#c9a040'));
      }
      polygon(im2, [[8, 1], [9.8, 4.4], [6.2, 4.4]], F('#ffe28a'));
      setz(im2, 8, 2, F('#ffffff'));
      ellipse(im2, 8, 15.2, 4.6, 1.5, [F('#2a1a24')]);
      if (guckt) { setz(im2, 6, 14, WEISS); setz(im2, 7, 14, KONTUR); setz(im2, 9, 14, WEISS); setz(im2, 10, 14, KONTUR); }
      return kontur(im2);
    }
    neu('schnecko_w1', schnecke(haus(false), 0));
    neu('schnecko_w2', schnecke(haus(false), 1));
    neu('schnecko_shell', schale(haus(false), false));
    neu('schnecko_shell2', schale(haus(false), true));
    neu('rschnecko_w1', schnecke(haus(true), 0));
    neu('rschnecko_w2', schnecke(haus(true), 1));
    neu('rschnecko_shell', schale(haus(true), false));
    neu('rschnecko_shell2', schale(haus(true), true));

    // --- Flatter ---
    aktuellerName = 'flatter';
    function flatter(f) {
      var im2 = bild(16, 16);
      var pan = toene(['#f0e0ff', '#a07ae8', '#6a48b8', '#3a2478']);
      for (i = 0; i < 3; i++) { setz(im2, 5 + i * 3, 14, KONTUR); setz(im2, 4 + i * 3 + f, 15, KONTUR); }
      ellipse(im2, 7.5, 10, 5.6, 4.3, pan);
      // Punkte
      setz(im2, 5, 9, F('#ffd23a')); setz(im2, 8, 11, F('#ffd23a')); setz(im2, 4, 12, F('#ffd23a'));
      ellipse(im2, 12.6, 10.6, 2.6, 2.5, toene(['#5a4a70', '#3a2e4e', '#221a30']));
      setz(im2, 13, 10, WEISS); setz(im2, 14, 10, KONTUR);
      setz(im2, 12, 9, KONTUR); setz(im2, 13, 9, KONTUR);
      // Propeller
      linie(im2, 7, 3, 7, 6, F('#8a8aa0'));
      if (f === 0) {
        rechteck(im2, 1, 2, 13, 1, F('#fff27a')); rechteck(im2, 1, 3, 5, 1, F('#e0a81c')); rechteck(im2, 9, 3, 5, 1, F('#e0a81c'));
      } else {
        rechteck(im2, 5, 2, 5, 1, F('#fff27a')); rechteck(im2, 5, 3, 5, 1, F('#e0a81c'));
        setz(im2, 2, 1, F('#ffffffb0')); setz(im2, 12, 1, F('#ffffffb0'));
      }
      setz(im2, 7, 2, F('#c84a2a'));
      return kontur(im2);
    }
    neu('flatter_f1', flatter(0));
    neu('flatter_f2', flatter(1));

    // --- Stachli ---
    aktuellerName = 'stachli';
    function stachli(f) {
      var im2 = bild(16, 16);
      var st = toene(['#fff0d0', '#e8c08a', '#b4844a', '#6e4a24']);
      var spitze = toene(['#d8c0a0', '#8a5a32', '#5a3418']);
      for (i = 0; i < 9; i++) {
        var w = Math.PI * (0.98 + i * 0.12) + f * 0.06;
        var bx = 7 + Math.cos(w) * 5.4, by = 10.5 + Math.sin(w) * 4;
        var tx = 7 + Math.cos(w) * 9, ty = 10.5 + Math.sin(w) * 7.6;
        var nx = -Math.sin(w) * 1.4, ny = Math.cos(w) * 1.4;
        polygon(im2, [[bx + nx, by + ny], [tx, ty], [bx - nx, by - ny]], spitze[1]);
        setz(im2, Math.round(tx - 0.5), Math.round(ty - 0.5), spitze[0]);
      }
      ellipse(im2, 7, 10.8, 6, 4.4, toene(['#c49a6a', '#9a6a3a', '#6e4a24']));
      ellipse(im2, 11.6, 11.4, 3.2, 2.8, st);
      setz(im2, 14, 11, KONTUR); setz(im2, 14, 10, KONTUR);
      setz(im2, 11, 10, KONTUR); setz(im2, 11, 9, KONTUR); setz(im2, 12, 9, KONTUR);
      ellipse(im2, 5 + f, 15, 1.8, 1, [F('#4a2a18')]);
      ellipse(im2, 10 - f, 15, 1.8, 1, [F('#4a2a18')]);
      return kontur(im2);
    }
    neu('stachli_w1', stachli(0));
    neu('stachli_w2', stachli(1));

    // --- Zacki (Schnapp-Blume) ---
    aktuellerName = 'zacki';
    function zacki(offen) {
      var im2 = bild(16, 24);
      var gr = toene(['#c8ff8a', '#6ed048', '#2e8a2e', '#1a5a20']);
      strich(im2, [[8, 24], [8, 12]], 1, gr[1]);
      linie(im2, 8, 12, 8, 23, gr[2]);
      ellipse(im2, 4.4, 18, 3.6, 1.6, gr, { glanz: false });
      ellipse(im2, 11.6, 16, 3.6, 1.6, gr, { glanz: false });
      var bl = toene(['#ffe0f4', '#ff6ac0', '#d02a8a', '#801650']);
      if (offen) {
        ellipse(im2, 8, 9, 5, 3, [F('#5a0a24')]);
        ellipse(im2, 4.2, 6, 4, 5.4, bl);
        ellipse(im2, 11.8, 6, 4, 5.4, bl);
        for (y = 2; y < 11; y += 2) { setz(im2, 7, y, WEISS); setz(im2, 8, y + 1, WEISS); }
        polygon(im2, [[5, 5], [11, 5], [11, 10], [5, 10]], function () { return 0; });
        ellipse(im2, 8, 7.5, 2.6, 3.6, [F('#5a0a24')]);
        for (y = 4; y < 11; y += 2) { setz(im2, 6, y, WEISS); setz(im2, 9, y + 1, WEISS); }
      } else {
        ellipse(im2, 8, 7, 6, 5.6, bl);
        for (y = 2; y < 12; y++) setz(im2, 8, y, bl[3]);
        for (y = 3; y < 12; y += 2) { setz(im2, 7, y, WEISS); setz(im2, 9, y + 1, WEISS); }
      }
      // Punkte
      setz(im2, 3, 4, F('#fff27a')); setz(im2, 4, 8, F('#fff27a')); setz(im2, 12, 3, F('#fff27a')); setz(im2, 13, 7, F('#fff27a'));
      return kontur(im2);
    }
    neu('zacki1', zacki(true));
    neu('zacki2', zacki(false));

    // --- Kugel (Eichel-Geschoss) ---
    aktuellerName = 'kugel';
    im = bild(16, 16);
    var eichel = toene(['#ffe4b8', '#e0a868', '#b0743a', '#6e4420']);
    ellipse(im, 9, 9.6, 6, 5.6, eichel);
    var kappe = toene(['#c09060', '#8a5a30', '#5a3418']);
    for (y = 3; y < 9; y++) for (x = 2; x < 16; x++) {
      if (!hol(im, x, y)) continue;
      if (y < 8 - Math.abs(x - 9) * 0.1) setz(im, x, y, (x + y) % 3 === 0 ? kappe[2] : ((x - y) % 3 === 0 ? kappe[0] : kappe[1]));
    }
    rechteck(im, 8, 2, 2, 2, kappe[1]);
    setz(im, 11, 9, WEISS); setz(im, 12, 9, KONTUR); setz(im, 13, 9, WEISS); setz(im, 14, 9, KONTUR);
    setz(im, 11, 10, WEISS); setz(im, 12, 10, KONTUR); setz(im, 13, 10, WEISS); setz(im, 14, 10, KONTUR);
    setz(im, 11, 8, KONTUR); setz(im, 12, 8, KONTUR); setz(im, 14, 8, KONTUR);
    linie(im, 11, 13, 14, 13, F('#5a3418'));
    im = kontur(im);
    for (i = 0; i < 3; i++) { setz(im, 0, 8 + i * 2, F('#ffffffc0')); setz(im, 1, 8 + i * 2, F('#ffffff80')); }
    neu('kugel', im);

    // --- Fisch ---
    aktuellerName = 'fisch';
    function fisch(f) {
      var im2 = bild(16, 16);
      var fi = toene(['#e0fff8', '#5ad8d0', '#2a9cb0', '#1a5a80']);
      polygon(im2, f ? [[4, 8], [0.5, 5], [1.5, 8], [0.5, 12]] : [[4, 8], [0.5, 3.5], [2, 8], [0.5, 11]], fi[2]);
      polygon(im2, [[5, 5], [10, 4.5], [7, 1.5]], fi[2]);
      ellipse(im2, 8.6, 8, 5.6, 4.4, fi);
      for (y = 4; y < 13; y++) { if (hol(im2, 6, y)) setz(im2, 6, y, F('#ffd84a')); if (hol(im2, 9, y)) setz(im2, 9, y, F('#ffd84a')); }
      setz(im2, 11, 6, WEISS); setz(im2, 12, 6, KONTUR); setz(im2, 11, 7, WEISS); setz(im2, 12, 7, KONTUR);
      setz(im2, 13, 10, F('#1a3a50'));
      polygon(im2, [[7, 10], [10, 10], [8, 13 + f]], fi[3]);
      return kontur(im2);
    }
    neu('fisch1', fisch(0));
    neu('fisch2', fisch(1));

    // --- Glut (Lava-Blase) ---
    aktuellerName = 'glut';
    function glut(f) {
      var im2 = bild(16, 16);
      var fl = toene(['#fffbe0', '#ffe060', '#ff9a2a', '#e0401a', '#a01c16']);
      if (f === 0) {
        polygon(im2, [[4, 6], [5, 2], [7, 5], [8.5, 0.5], [10, 5], [12, 2.5], [12.5, 7]], fl[3]);
      } else {
        polygon(im2, [[4, 7], [4.5, 2.5], [7, 4.5], [8, 1.5], [10.5, 4], [12.5, 1], [12.5, 7]], fl[3]);
      }
      for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
        var dx = x + 0.5 - 8.3, dy = y + 0.5 - 9.8, d = Math.sqrt(dx * dx + dy * dy) / 5.6;
        if (d > 1) continue;
        var v = d + (dx + dy) * 0.03;
        setz(im2, x, y, v < 0.35 ? fl[1] : (v < 0.65 ? fl[2] : (v < 0.88 ? fl[3] : fl[4])));
      }
      setz(im2, 6, 7, fl[0]);
      setz(im2, 9, 9, KONTUR); setz(im2, 9, 10, KONTUR); setz(im2, 12, 9, KONTUR); setz(im2, 12, 10, KONTUR);
      setz(im2, 10, 12, F('#801010')); setz(im2, 11, 12, F('#801010'));
      return kontur(im2);
    }
    neu('glut1', glut(0));
    neu('glut2', glut(1));

    // --- Wolki ---
    aktuellerName = 'wolki';
    function wolki(f) {
      var im2 = bild(16, 24);
      klumpen(im2, [[4.5, 17, 4], [9, 15, 5.2], [12.6, 17.6, 3.3], [8, 19.4, 4.6], [5.5, 13.5, 3]], WOLKE, { boden: 23, unten: 0.3 });
      // Gesicht
      setz(im2, 9, 14, KONTUR); setz(im2, 9, 15, KONTUR); setz(im2, 12, 14, KONTUR); setz(im2, 12, 15, KONTUR);
      setz(im2, 8, 13, KONTUR); setz(im2, 13, 13, KONTUR);
      setz(im2, 9, 17, F('#c03a5a')); setz(im2, 10, 18, F('#c03a5a')); setz(im2, 11, 18, F('#c03a5a')); setz(im2, 12, 17, F('#c03a5a'));
      setz(im2, 7, 16, F('#ffb0c8')); setz(im2, 14, 16, F('#ffb0c8'));
      if (f === 0) {
        klumpen(im2, [[14, 20, 1.8]], WOLKE);
      } else {
        klumpen(im2, [[13.5, 9.5, 1.8], [12.5, 12, 1.4]], WOLKE);
      }
      return kontur(im2);
    }
    neu('wolki1', wolki(0));
    neu('wolki2', wolki(1));
    function ei(f) {
      var im2 = bild(16, 16);
      var sp = toene(['#ffffff', '#e0e4f0', '#a0a8c0']);
      for (i = 0; i < 8; i++) {
        var w = i * Math.PI / 4 + f * Math.PI / 8;
        var bx = 8 + Math.cos(w) * 4, by = 8.6 + Math.sin(w) * 4.4;
        var tx = 8 + Math.cos(w) * 7.4, ty = 8.6 + Math.sin(w) * 7.4;
        var nx = -Math.sin(w) * 1.5, ny = Math.cos(w) * 1.5;
        polygon(im2, [[bx + nx, by + ny], [tx, ty], [bx - nx, by - ny]], sp[1]);
      }
      ellipse(im2, 8, 8.6, 4.8, 5.2, toene(['#ffe0f0', '#ff7aa8', '#d83a6a', '#8a1a40']));
      return kontur(im2);
    }
    neu('ei1', ei(0));
    neu('ei2', ei(1));

    // --- Hammer-Gnom ---
    aktuellerName = 'hammer';
    var GNOM = palette({
      K: '#1a1226', E: '#ffffff',
      T: '#5ad8c8', t: '#2a9c9c', u: '#1a6070',
      O: '#ffd23a', o: '#a0e8ff',
      S: '#ffd2b0', s: '#e0a07c', N: '#ff9a8a',
      H: '#8a4a26', h: '#5e2e16',
      Y: '#ffe46a', y: '#d8a02a',
      F: '#8a6a4a', f: '#5e442c',
      W: '#e8e8f0', w: '#a8acc0', k: '#3a2a3a'
    });
    var gnomOben = [
      '.......tT.......',
      '......tTT.......',
      '.....tTTTT......',
      '....tTTTTTt.....',
      '...tTTTOOOOt....',
      '...tTTOooOoOt...',
      '..uuuuOOOOOOuu..',
      '...HSSSSSSKSS...',
      '...HSSSSSSKSNN..',
      '...HhSSSSSSSNN..',
      '....hHHHSSSSs...',
      '....hHHHHHHHh...',
      '.....hHHHHHh....'
    ];
    var gnomUnten1 = [
      '....yYYYYYYy....',
      '...yYYYYYYYYy...',
      '...SyYYYYYYyS...',
      '....fFFFFFFf....',
      '....fFFf.fFf....',
      '....fFFf.fFf....',
      '...KKKKk.KKKKk..',
      '...kkkkk.kkkkk..',
      '................',
      '................',
      '................'
    ];
    var gnomUnten2 = [
      '....yYYYYYYyyS..',
      '...yYYYYYYYYy...',
      '..SyYYYYYYYy....',
      '....fFFFFFFf....',
      '...fFFf..fFFf...',
      '..fFFf....fFf...',
      '..KKKKk..KKKKk..',
      '..kkkkk..kkkkk..',
      '................',
      '................',
      '................'
    ];
    function gnom(f) {
      var im2 = bild(16, 24);
      raster(im2, f ? gnomUnten2 : gnomUnten1, GNOM, 0, 13);
      raster(im2, gnomOben, GNOM, 0, 2);
      if (f) {
        // Arm hoch mit Schraubenschlüssel
        rechteck(im2, 12, 9, 2, 6, F('#ffe46a')); setz(im2, 13, 14, F('#d8a02a'));
        setz(im2, 12, 8, F('#ffd2b0')); setz(im2, 13, 8, F('#ffd2b0'));
        rechteck(im2, 12, 3, 2, 5, F('#b8c0d4'));
        setz(im2, 11, 2, F('#b8c0d4')); setz(im2, 14, 2, F('#b8c0d4')); setz(im2, 11, 1, F('#b8c0d4')); setz(im2, 14, 1, F('#b8c0d4'));
      }
      im2 = verschiebe(im2, 0, 0);
      return kontur(im2);
    }
    neu('hammer_w1', gnom(0));
    neu('hammer_w2', gnom(1));
    // Schraubenschlüssel (4 Drehungen)
    im = bild(16, 16);
    var sl = toene(['#ffffff', '#c8d0e0', '#8a94ac', '#545c74']);
    strich(im, [[4, 12], [10.5, 5.5]], 1, sl[1]);
    linie(im, 5, 12, 11, 6, sl[2]);
    scheibe(im, 11.5, 4.5, 3, sl[1]);
    scheibe(im, 12.8, 3.2, 1.4, 0);
    scheibe(im, 3.5, 12.5, 2.2, sl[1]);
    setz(im, 3, 12, sl[3]); setz(im, 10, 3, sl[0]);
    im = kontur(im);
    for (i = 0; i < 4; i++) { neu('wrench' + (i + 1), im); im = dreh90(im); }

    // --- Baron Grollhorn (32×32) ---
    aktuellerName = 'boss';
    function boss(art) {
      var im2 = bild(32, 32);
      var li = toene(['#efd6ff', '#b47ae6', '#7e46b8', '#4c2478']);
      var bauch = toene(['#fff4ff', '#ecc8fa', '#c39be0']);
      var umhang = toene(['#ff7a88', '#d8304e', '#9a1838', '#5a0a22']);
      var horn = toene(['#fff8e8', '#ecd6a4', '#b89558', '#7a5a30']);
      var krone = toene(['#fffbc0', '#ffd23a', '#d89a12', '#8a5a08']);
      var spring = art === 'jump', wf = art === 'w2' ? 1 : 0;
      var fussY = spring ? 26.5 : 30;
      // Umhang
      var wehen = spring ? -3 : 0;
      polygon(im2, [[11, 11], [18, 12], [17, 29 + wehen], [13, 30 + wehen], [9, 28 + wehen], [5, 30 + wehen + wf], [2, 27 + wehen], [6, 18]], function (px, py) {
        if (px < 6) return umhang[2];
        if ((px + (py >> 2)) % 5 === 0) return umhang[2];
        return px < 12 ? umhang[1] : umhang[2];
      });
      // Beine
      var b1 = spring ? 0 : (wf ? 1 : -1);
      ellipse(im2, 13 + b1, fussY - 3.5, 2.8, 3.6, li);
      ellipse(im2, 20 - b1, fussY - 3.5, 3, 3.8, li);
      ellipse(im2, 14.5 + b1, fussY, 3.4, 1.6, toene(['#a070d0', '#6a3a9a', '#40206a']));
      ellipse(im2, 22 - b1, fussY, 3.8, 1.6, toene(['#a070d0', '#6a3a9a', '#40206a']));
      setz(im2, Math.round(17.5 + b1), Math.round(fussY), horn[1]); setz(im2, Math.round(25.5 - b1), Math.round(fussY), horn[1]);
      // Körper
      ellipse(im2, 16.5, 19.5 - (spring ? 2 : 0), 8, 8, li);
      ellipse(im2, 20.5, 21 - (spring ? 2 : 0), 4.4, 5.6, bauch);
      for (y = 17; y < 27; y += 2) for (x = 17; x < 25; x++) {
        var c = hol(im2, x, y - (spring ? 2 : 0));
        if (c === bauch[0] || c === bauch[1]) setz(im2, x, y - (spring ? 2 : 0), bauch[2]);
      }
      // Kopf
      ellipse(im2, 21.5, 10, 6.4, 5.6, li);
      ellipse(im2, 26.5, 12.4, 3.8, 3, toene(['#f4e0ff', '#c896ee', '#9058c4']));
      setz(im2, 29, 11, KONTUR);
      linie(im2, 23, 15, 30, 14, KONTUR);
      setz(im2, 25, 15, WEISS); setz(im2, 28, 15, WEISS); setz(im2, 25, 16, WEISS);
      if (art === 'hurt') {
        linie(im2, 21, 8, 24, 10, KONTUR); linie(im2, 21, 10, 24, 8, KONTUR);
      } else {
        rechteck(im2, 21, 8, 3, 2, F('#ffe94a')); setz(im2, 23, 8, KONTUR); setz(im2, 23, 9, KONTUR);
        linie(im2, 20, 6, 24, 7, KONTUR);
      }
      // Hörner
      strich(im2, [[18, 6.5, 1.8], [16.3, 4, 1.4], [15.6, 2, 1], [16.2, 0.6, 0.5]], 1, function (px, py) { return px + py < 19 ? horn[1] : horn[2]; });
      strich(im2, [[25, 5.5, 1.8], [27, 3.4, 1.4], [28.6, 2.2, 1], [29.6, 0.8, 0.5]], 1, function (px, py) { return py < 3 ? horn[0] : horn[1]; });
      // Krone
      rechteck(im2, 19, 3, 7, 3, krone[1]); rechteck(im2, 19, 5, 7, 1, krone[2]);
      setz(im2, 19, 2, krone[1]); setz(im2, 22, 2, krone[1]); setz(im2, 25, 2, krone[1]);
      setz(im2, 19, 1, krone[0]); setz(im2, 22, 1, krone[0]); setz(im2, 25, 1, krone[0]);
      setz(im2, 22, 4, F('#ff3a6a')); setz(im2, 20, 4, F('#3ad0ff')); setz(im2, 24, 4, F('#3ad0ff'));
      setz(im2, 19, 3, krone[0]);
      // Arm
      var ay = spring ? -4 : (wf ? 1 : 0);
      ellipse(im2, 21, 18 + ay, 2.4, 3.2, li);
      ellipse(im2, 24, 20.5 + ay, 2, 1.8, toene(['#efd6ff', '#b47ae6', '#7e46b8']));
      setz(im2, 26, 20 + ay, horn[1]); setz(im2, 26, 22 + ay, horn[1]);
      im2 = kontur(im2);
      if (art === 'hurt') im2 = umfaerben(im2, function (c) { return helligkeit(c) < 50 ? c : mische(c, F('#ffe0ec'), 0.5); });
      return im2;
    }
    neu('boss1', boss('w1'));
    neu('boss2', boss('w2'));
    neu('boss_jump', boss('jump'));
    neu('boss_hurt', boss('hurt'));
    function bossFeuer(f) {
      var im2 = bild(24, 8);
      var fl = toene(['#fffbe0', '#ffe060', '#ff9a2a', '#e0401a']);
      for (y = 0; y < 8; y++) for (x = 0; x < 24; x++) {
        var t = x / 23;
        var halb = 0.6 + t * 3.2 + Math.sin(x * 0.9 + f * 2) * 0.6 * (1 - t);
        var dy = Math.abs(y + 0.5 - 4);
        if (dy > halb) continue;
        var v = dy / halb;
        var c = v < 0.35 ? (t > 0.5 ? fl[0] : fl[1]) : (v < 0.7 ? fl[2] : fl[3]);
        setz(im2, x, y, c);
      }
      return im2;
    }
    neu('boss_fire1', bossFeuer(0));
    neu('boss_fire2', bossFeuer(1));

    // --- Funki (Glühwurm-Freund) ---
    aktuellerName = 'freund';
    im = bild(16, 24);
    var wu = toene(['#f0ffc8', '#a8e86a', '#5cb43e', '#2e7a2e']);
    ellipse(im, 4, 19.5, 3.4, 3.4, toene(['#ffffff', '#fffbb0', '#ffe04a', '#e0a81c']));
    klumpen(im, [[7.2, 19, 3], [9.6, 16.6, 3], [10.6, 13, 2.8]], wu);
    ellipse(im, 10.6, 8, 4.4, 4, wu);
    strich(im, [[9, 4.5], [7.5, 1.5]], 0.5, F('#2e7a2e'));
    strich(im, [[12, 4.5], [13.5, 1.5]], 0.5, F('#2e7a2e'));
    scheibe(im, 7.5, 1.5, 1.1, F('#fff27a')); scheibe(im, 13.5, 1.5, 1.1, F('#fff27a'));
    setz(im, 11, 7, WEISS); setz(im, 12, 7, KONTUR); setz(im, 11, 8, KONTUR); setz(im, 12, 8, KONTUR);
    setz(im, 13, 7, WEISS); setz(im, 14, 7, KONTUR); setz(im, 13, 8, KONTUR); setz(im, 14, 8, KONTUR);
    setz(im, 12, 10, F('#9e3434')); setz(im, 13, 10, F('#9e3434')); setz(im, 11, 9, F('#9e3434'));
    setz(im, 9, 9, F('#ffb0a0'));
    im = kontur(im);
    // Leuchten um den Schwanz
    for (y = 13; y < 24; y++) for (x = 0; x < 9; x++) {
      var dx = x + 0.5 - 4, dy = y + 0.5 - 19.5, d = Math.sqrt(dx * dx + dy * dy);
      if (!hol(im, x, y) && d < 5.4) setz(im, x, y, F('#fff27a60'));
    }
    neu('freund', im);

    // --- Lina ---
    aktuellerName = 'lina';
    var LINA = palette({
      K: '#1a1226', E: '#ffffff',
      H: '#b0462a', h: '#7a2a1a', J: '#d8683a',
      Y: '#ffe04a', y: '#d8a020',
      S: '#ffd9b5', s: '#e9a77f', p: '#ff9c8c', m: '#c0404a', x: '#c56a45',
      U: '#c08aff', u: '#8a52d0', V: '#5a2e9a',
      T: '#6ae0d0', t: '#2ea8a0',
      L: '#4a3a6a', R: '#ff5a6a', r: '#b02a3a', W: '#ffffff'
    });
    var linaKopf = [
      '................',
      '................',
      '......hHHHh.....',
      '.....hHJJJHh....',
      '....hHJJJJJJHh..',
      '...yhHJJJJJJJHh.',
      '..YyhYYYYYYYYYh.',
      '.hHhhHHJHHHHHHh.',
      '.hHhhHHSSSHSSSh.',
      '.hJhhHSSSSSEKSS.',
      '..hJhhSSSSSEKSSs',
      '..hJhhSSSSxpxSs.',
      '...hhhhSSSSSmSs.',
      '...hh..sSSSSSs..',
      '...h....SSSs....'
    ];
    var linaRumpf1 = [
      '.......uUUUu....',
      '......uUUUUUu...',
      '.....uUUUUUUUu..',
      '.....uUUuUUUUu..',
      '.....uUUuUUUUu..',
      '.....uUUuUUUVu..',
      '.....uUSSuUUVu..',
      '....tTTSSTTTTTt.',
      '...tTTTTTTTTTTTt',
      '...tTtTTtTTtTTt.',
      '....tttttttttt..',
      '.......SS.SS....',
      '.......SS.SS....',
      '.......LL.LL....',
      '......RRR.RRRR..',
      '......rrr.rrrr..',
      '................'
    ];
    var linaRumpf2 = linaRumpf1.slice();
    linaRumpf2[0] = '.......uUUUu.SS.';
    linaRumpf2[1] = '......uUUUUUuUS.';
    linaRumpf2[2] = '.....uUUUUUUUUu.';
    linaRumpf2[3] = '.....uUUUUUUUu..';
    linaRumpf2[4] = '.....uUUUUUUUu..';
    linaRumpf2[5] = '.....uUUUUUUVu..';
    linaRumpf2[6] = '.....uUUUUUUVu..';
    linaRumpf2[7] = '....tTTTTTTTTTt.';
    function lina(f) {
      var im2 = bild(16, 32);
      raster(im2, f ? linaRumpf2 : linaRumpf1, LINA, 0, 15);
      raster(im2, linaKopf, LINA, 0, 0);
      return kontur(im2);
    }
    neu('lina1', lina(0));
    neu('lina2', lina(1));

    // --- Ersatz ---
    im = bild(16, 16);
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) setz(im, x, y, ((x >> 2) + (y >> 2)) % 2 ? F('#ff00ff') : F('#200020'));
    neu('missing', im);
  }

  // ===================================================================
  // LOGO „SUPER JOH BROS“ – eigene Pixel-Schrift
  // ===================================================================
  var SCHRIFT = {
    S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
    E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    J: ['..###', '....#', '....#', '....#', '#...#', '#...#', '.###.'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.']
  };
  function schriftMaske(text, s, abstand) {
    var breite = 0, i;
    for (i = 0; i < text.length; i++) breite += (text[i] === ' ' ? 3 : 5) * s + (i < text.length - 1 ? abstand : 0);
    var m = bild(breite, 7 * s), x0 = 0;
    for (i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === ' ') { x0 += 3 * s + abstand; continue; }
      var g = SCHRIFT[ch];
      var zelle = function (gx, gy) { return gx >= 0 && gy >= 0 && gx < 5 && gy < 7 && g[gy].charAt(gx) === '#'; };
      for (var gy = 0; gy < 7; gy++) for (var gx = 0; gx < 5; gx++) {
        if (!zelle(gx, gy)) continue;
        rechteck(m, x0 + gx * s, gy * s, s, s, 1);
        // nur echte äußere Ecken einer Zelle abrunden (kleines Dreieck)
        var ecken = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
        for (var e = 0; e < 4; e++) {
          var ex = ecken[e][0], ey = ecken[e][1];
          if (zelle(gx + ex, gy) || zelle(gx, gy + ey) || zelle(gx + ex, gy + ey)) continue;
          var px0 = ex < 0 ? x0 + gx * s : x0 + gx * s + s - 1, py0 = ey < 0 ? gy * s : gy * s + s - 1;
          m.d[py0 * m.w + px0] = 0;
          if (s >= 4) { m.d[py0 * m.w + px0 - ex] = 0; m.d[(py0 - ey) * m.w + px0] = 0; }
        }
      }
      x0 += 5 * s + abstand;
    }
    return m;
  }
  function malLogo() {
    aktuellerName = 'logo';
    var W = 256, H = 96, im = bild(W, H), x, y;
    function schreibe(text, s, abstand, oy, verlauf, tiefe, tiefFarbe) {
      var m = schriftMaske(text, s, abstand);
      var ox = Math.floor((W - m.w - tiefe) / 2);
      for (var t = tiefe; t >= 1; t--) {
        var tf = t === 1 ? mische(tiefFarbe, WEISS, 0.18) : tiefFarbe;
        for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) if (m.d[y * m.w + x]) setz(im, ox + x + t, oy + y + t, tf);
      }
      // dunkle Trennlinie rund um die Vorderseite (auch über der Extrusion)
      for (y = -1; y <= m.h; y++) for (x = -1; x <= m.w; x++) {
        if (hol(m, x, y)) continue;
        if (hol(m, x - 1, y) || hol(m, x + 1, y) || hol(m, x, y - 1) || hol(m, x, y + 1)) setz(im, ox + x, oy + y, KONTUR);
      }
      for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) {
        if (!m.d[y * m.w + x]) continue;
        var v = y / m.h;
        var c = verlauf[Math.min(verlauf.length - 1, Math.floor(v * verlauf.length))];
        if (!hol(m, x, y - 1)) c = verlauf[0];
        if (!hol(m, x - 1, y) && v < 0.6) c = mische(c, WEISS, 0.35);
        setz(im, ox + x, oy + y, c);
      }
      return { ox: ox, oy: oy, w: m.w, h: m.h };
    }
    var oben = schreibe('SUPER', 4, 4, 3, toene(['#ffffff', '#e8f6ff', '#bfe4ff', '#8cc8f8']), 3, F('#2a4a8a'));
    var unten = schreibe('JOH BROS', 5, 5, 41, toene(['#fffbd0', '#ffe46a', '#ffc23a', '#ff9a24', '#f06a18', '#d04a10']), 5, F('#8a3412'));
    // Mütze mit Bommel auf dem „O“ von JOH
    var ox = unten.ox + 5 * 5 + 5; // Start des O
    var hut = bild(W, H);
    var hy = unten.oy + 1;
    ellipse(hut, ox + 12.5, hy, 12.5, 8, toene(['#ffd27a', '#ffb547', '#ee7d1e', '#a8480f']), { nurOben: true });
    for (y = hy - 7; y < hy; y++) for (x = ox; x <= ox + 25; x++) {
      if (hol(hut, x, y) && (x - ox) % 3 === 2) setz(hut, x, y, mische(hol(hut, x, y), KONTUR, 0.18));
    }
    for (x = ox - 1; x <= ox + 25; x++) {
      setz(hut, x, hy, ((x - ox) >> 1) % 2 ? F('#f99a3a') : F('#c25a12'));
      setz(hut, x, hy + 1, ((x - ox) >> 1) % 2 ? F('#f99a3a') : F('#c25a12'));
    }
    ellipse(hut, ox + 12.5, hy - 9, 3.8, 3.8, toene(['#ffffff', '#fff6dc', '#e8c88a']));
    lege(im, hut, 0, 0);
    // Glanzsterne
    var gl = [[oben.ox - 10, 12], [oben.ox + oben.w + 9, 8], [unten.ox + unten.w + 3, 86]];
    for (var i = 0; i < gl.length; i++) {
      var gx = gl[i][0], gy = gl[i][1];
      for (var k = -3; k <= 3; k++) { setz(im, gx + k, gy, F('#fff6a0')); setz(im, gx, gy + k, F('#fff6a0')); }
      setz(im, gx, gy, WEISS);
    }
    im = kontur(im, 0.85);
    im = kontur(im, 0.92);
    neu('logo', im);
  }

  // ===================================================================
  // Atlas packen und zeichnen
  // ===================================================================
  function packen(eintraege, breite) {
    var sortiert = eintraege.slice().sort(function (a, b) {
      return (b.im.h - a.im.h) || (b.im.w - a.im.w);
    });
    var x = 0, y = 0, regalH = 0;
    for (var i = 0; i < sortiert.length; i++) {
      var e = sortiert[i];
      if (x + e.im.w > breite) { x = 0; y += regalH + 1; regalH = 0; }
      e.x = x; e.y = y;
      x += e.im.w + 1;
      if (e.im.h > regalH) regalH = e.im.h;
    }
    return y + regalH;
  }
  function cssFarbe(c, cache) {
    var s = cache[c];
    if (s) return s;
    var p = teile(c);
    s = p[3] === 255 ? 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')' : 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + (p[3] / 255).toFixed(3) + ')';
    cache[c] = s;
    return s;
  }

  SJB.buildSprites = function () {
    liste = [];
    malJoh();
    malKacheln();
    malSonderKacheln();
    malDeko();
    malGegenstaende();
    malGegner();
    malLogo();

    var breite = 512;
    var hoehe = packen(liste, breite);
    if (hoehe > 1024) { breite = 1024; hoehe = packen(liste, breite); }
    var canvas = document.createElement('canvas');
    canvas.width = breite;
    canvas.height = Math.min(1024, hoehe);
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Läufe gleicher Farbe zeilenweise sammeln, senkrecht gleiche Läufe
    // zu Rechtecken verbinden und nach Farbe gruppiert per fillRect zeichnen.
    var frames = {}, cache = {}, nachFarbe = {}, farbListe = [];
    var RX = [], RY = [], RW = [], RH = [], RC = [];
    var vorher = new Int32Array(1024), jetzt = new Int32Array(1024), tmp;
    for (var i = 0; i < liste.length; i++) {
      var e = liste[i], im = e.im, w = im.w, d = im.d;
      frames[e.name] = { x: e.x, y: e.y, w: w, h: im.h };
      vorher.fill(-1, 0, w);
      for (var y = 0; y < im.h; y++) {
        jetzt.fill(-1, 0, w);
        var x = 0, z = y * w;
        while (x < w) {
          var c = d[z + x];
          if (!c) { x++; continue; }
          var x2 = x + 1;
          while (x2 < w && d[z + x2] === c) x2++;
          var alt = vorher[x];
          if (alt >= 0 && RC[alt] === c && RW[alt] === x2 - x) { RH[alt]++; jetzt[x] = alt; }
          else {
            var n = RX.length;
            RX.push(e.x + x); RY.push(e.y + y); RW.push(x2 - x); RH.push(1); RC.push(c);
            jetzt[x] = n;
          }
          x = x2;
        }
        tmp = vorher; vorher = jetzt; jetzt = tmp;
      }
    }
    for (var k = 0; k < RX.length; k++) {
      var g = nachFarbe[RC[k]];
      if (!g) { g = nachFarbe[RC[k]] = []; farbListe.push(RC[k]); }
      g.push(k);
    }
    for (var f = 0; f < farbListe.length; f++) {
      var rs = nachFarbe[farbListe[f]];
      ctx.fillStyle = cssFarbe(farbListe[f], cache);
      for (var q = 0; q < rs.length; q++) { var r = rs[q]; ctx.fillRect(RX[r], RY[r], RW[r], RH[r]); }
    }
    return { canvas: canvas, frames: frames };
  };
})();
