// Super Joh Bros – Hintergrund-Modul
// Malt die Parallax-Ebenen (je Thema drei Ebenen: fern, mittel, nah) und die
// HUD-Symbole per Code in einen eigenen Pixel-Atlas (Breite 512 px).
// Alle Ebenen sind 256 px breit und waagrecht nahtlos kachelbar: Jede Form
// wird mit "umlaufendem" x (Modulo 256) gemalt, alle Rausch- und
// Wellenfunktionen haben eine Periode, die 256 teilt.
(function () {
  'use strict';
  var SJB = window.SJB = window.SJB || {};

  var B = 256;                       // Breite jeder Parallax-Ebene
  var ZWEI_PI = Math.PI * 2;

  // ===================================================================
  // Farben: Zahl 0x1RRGGBB (Bit 24 = deckend, 0 = durchsichtig).
  // Bewusst klein gehalten, damit die Werte als schnelle Ganzzahlen laufen.
  // ===================================================================
  var farbCache = {};
  function F(hex) {
    var c = farbCache[hex];
    if (c !== undefined) return c;
    var s = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    c = 0x1000000 + parseInt(s, 16);
    farbCache[hex] = c;
    return c;
  }
  function begrenze(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function bau(r, g, b) {
    return 0x1000000 + (begrenze(Math.round(r), 0, 255) << 16) +
      (begrenze(Math.round(g), 0, 255) << 8) + begrenze(Math.round(b), 0, 255);
  }
  // Mischt zwei Farben (t = 0 → c1, t = 1 → c2)
  function mische(c1, c2, t) {
    var r1 = (c1 >>> 16) & 255, g1 = (c1 >>> 8) & 255, b1 = c1 & 255;
    var r2 = (c2 >>> 16) & 255, g2 = (c2 >>> 8) & 255, b2 = c2 & 255;
    return bau(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
  }
  // Mischfunktion mit Zwischenspeicher (gleiche Ausgangsfarben kommen oft vor)
  function mischer(ziel, t) {
    var cache = new Map();
    return function (c) {
      var r = cache.get(c);
      if (r === undefined) { r = mische(c, ziel, t); cache.set(c, r); }
      return r;
    };
  }
  function helligkeit(c) { return ((c >>> 16) & 255) * 0.3 + ((c >>> 8) & 255) * 0.59 + (c & 255) * 0.11; }
  function toene(liste) { return liste.map(F); }
  var KONTUR = F('#1a1226');

  // ===================================================================
  // Bilder: { w, h, d: Int32Array }
  // ===================================================================
  function bild(w, h) { return { w: w, h: h, d: new Int32Array(w * h) }; }
  function setz(im, x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (!c || x < 0 || y < 0 || x >= im.w || y >= im.h) return;
    im.d[y * im.w + x] = c;
  }
  // wie setz, aber x läuft um (nahtloses Kacheln)
  function setzW(im, x, y, c) {
    y = Math.floor(y);
    if (!c || y < 0 || y >= im.h) return;
    x = Math.floor(x) % im.w; if (x < 0) x += im.w;
    im.d[y * im.w + x] = c;
  }
  function hol(im, x, y) {
    if (x < 0 || y < 0 || x >= im.w || y >= im.h) return 0;
    return im.d[y * im.w + x];
  }
  function holW(im, x, y) {
    y = Math.floor(y);
    if (y < 0 || y >= im.h) return 0;
    x = Math.floor(x) % im.w; if (x < 0) x += im.w;
    return im.d[y * im.w + x];
  }
  function rechteckW(im, x, y, w, h, c) {
    for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) setzW(im, i, j, c);
  }
  // Umlaufender Abstand dx in [-B/2, B/2)
  function wdx(dx) { dx = ((dx % B) + B) % B; return dx >= B / 2 ? dx - B : dx; }

  // ---------- Zufall & periodische Funktionen ----------
  function zufall(x, y, s) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  // Glattes Wertrauschen, Periode B, n Stützstellen (n teilt B)
  function rausch(x, n, saat) {
    var u = x / B * n, i = Math.floor(u), f = u - i;
    var a = zufall(((i % n) + n) % n, 0, saat), b = zufall((((i + 1) % n) + n) % n, 0, saat);
    f = f * f * (3 - 2 * f);
    return a + (b - a) * f;
  }
  // Sinuswelle mit k ganzen Schwingungen auf B Pixel
  function welle(x, k, phase) { return Math.sin(x / B * k * ZWEI_PI + phase); }
  // Schachbrett-Rasterung an Tonstufen-Grenzen (sauber, nicht verrauscht)
  function stufe(wert, x, y, max) {
    var i = Math.floor(wert), f = wert - i;
    if (f > 0.72 || (f > 0.45 && ((x + y) & 1))) i++;
    return begrenze(i, 0, max);
  }

  // ===================================================================
  // Mal-Helfer (alle mit umlaufendem x)
  // ===================================================================
  // Polygon (Punkte als [x,y]) mit Farbe oder Funktion(x,y)
  function polygonW(im, pkt, farbe) {
    var minY = 1e9, maxY = -1e9, i;
    for (i = 0; i < pkt.length; i++) { minY = Math.min(minY, pkt[i][1]); maxY = Math.max(maxY, pkt[i][1]); }
    var xs = [];
    for (var y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      var yc = y + 0.5;
      xs.length = 0;
      for (i = 0; i < pkt.length; i++) {
        var a = pkt[i], b = pkt[(i + 1) % pkt.length];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort(function (p, q) { return p - q; });
      for (i = 0; i + 1 < xs.length; i += 2) {
        for (var x = Math.ceil(xs[i] - 0.5); x + 0.5 < xs[i + 1]; x++) {
          setzW(im, x, y, typeof farbe === 'function' ? farbe(x, y) : farbe);
        }
      }
    }
  }
  function scheibeW(im, cx, cy, r, farbe) {
    for (var y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r); y++)
      for (var x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r); x++) {
        var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) setzW(im, x, y, typeof farbe === 'function' ? farbe(x, y) : farbe);
      }
  }
  function strichW(im, pkt, r, farbe) {
    for (var i = 0; i + 1 < pkt.length; i++) {
      var a = pkt[i], b = pkt[i + 1];
      var ra = a[2] === undefined ? r : a[2], rb = b[2] === undefined ? r : b[2];
      var len = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      var st = Math.max(1, Math.ceil(len * 3));
      for (var s = 0; s <= st; s++) {
        var t = s / st;
        scheibeW(im, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ra + (rb - ra) * t, farbe);
      }
    }
  }
  // Vereinigung von Kreisen/Ellipsen [cx, cy, r, (ry)], jede Beule eigens
  // schattiert (Licht von oben links). toene: hell → dunkel, bei ≥ 4 Tönen
  // ist toene[0] der Glanz. Arbeitet mit Tiefenpuffer → auch über die Naht exakt.
  // Gemeinsame Puffer für klumpenW (einmal angelegt, nur im genutzten Bereich zurückgesetzt)
  var KB_N = B * 128, KB_D = new Float32Array(KB_N), KB_X = new Float32Array(KB_N), KB_Y = new Float32Array(KB_N);
  KB_D.fill(9);
  function klumpenW(im, kreise, tn, opt) {
    opt = opt || {};
    var w = im.w, h = im.h, n = tn.length, k = n >= 4 ? 1 : 0, m = n - k;
    var minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9, i, x, y;
    for (i = 0; i < kreise.length; i++) {
      var c = kreise[i], rx = c[2], ry = c[3] || c[2];
      minY = Math.min(minY, c[1] - ry); maxY = Math.max(maxY, c[1] + ry);
      minX = Math.min(minX, c[0] - rx); maxX = Math.max(maxX, c[0] + rx);
      for (y = Math.max(0, Math.floor(c[1] - ry - 1)); y <= Math.min(h - 1, Math.ceil(c[1] + ry)); y++) {
        for (x = Math.floor(c[0] - rx - 1); x <= Math.ceil(c[0] + rx); x++) {
          var nx = (x + 0.5 - c[0]) / rx, ny = (y + 0.5 - c[1]) / ry, d = nx * nx + ny * ny;
          if (d > 1) continue;
          var xx = ((x % w) + w) % w, j = y * w + xx;
          if (d < KB_D[j]) { KB_D[j] = d; KB_X[j] = nx; KB_Y[j] = ny; }
        }
      }
    }
    var y0 = Math.max(0, Math.floor(minY) - 1), y1 = Math.min(h - 1, Math.ceil(maxY) + 1);
    var x0 = Math.floor(minX) - 1, x1 = Math.ceil(maxX) + 1;
    if (x1 - x0 >= w) { x0 = 0; x1 = w - 1; }
    if (opt.minY !== undefined) minY = opt.minY;
    if (opt.maxY !== undefined) maxY = opt.maxY;
    var boden = opt.boden === undefined ? 1e9 : opt.boden;
    for (y = y0; y <= y1; y++) {
      for (var xu = x0; xu <= x1; xu++) {
        x = ((xu % w) + w) % w;
        var j2 = y * w + x;
        if (KB_D[j2] > 1) continue;
        var dd = KB_D[j2], dot = KB_X[j2] * -0.55 + KB_Y[j2] * -0.83;
        KB_D[j2] = 9;
        if (y >= boden) continue;
        var v = 0.5 - dot * 0.45 + (dd > 0.55 ? (dd - 0.55) * 0.5 : 0);
        if (opt.unten) v += begrenze((y - minY) / Math.max(1, maxY - minY), 0, 1) * opt.unten;
        var t = k + stufe(begrenze((v - 0.12) / 0.92, 0, 0.999) * m, x, y, m - 1);
        if (k && opt.glanz !== false && dot > 0.62 && dd > 0.12 && dd < 0.45) t = 0;
        if (opt.wolke) {
          // Wolkenbeulen: helle Kappe oben, sonst flacher Körper, rechts unten etwas Schatten
          var nx2 = KB_X[j2], ny2 = KB_Y[j2];
          t = ny2 < -0.25 ? (dot > 0.45 && dd > 0.15 && dd < 0.55 ? 0 : 1) : 2;
          if (nx2 > 0.55 && ny2 > -0.35 && dd > 0.6) t = 3;
          if (t === 1 && ny2 > -0.45 && ((x + y) & 1)) t = 2;
        }
        im.d[j2] = opt.fn ? opt.fn(tn[t], x, y, t) : tn[t];
      }
    }
  }
  // Füllt unter einem Höhenprofil (top[x]) bis zur Unterkante
  function fuelleProfil(im, top, fn) {
    for (var x = 0; x < im.w; x++) {
      var t = Math.round(top[x]);
      for (var y = Math.max(0, t); y < im.h; y++) {
        var c = fn(x, y, y - t);
        if (c) im.d[y * im.w + x] = c;
      }
    }
  }
  function profil(fn) { var a = new Float64Array(B); for (var x = 0; x < B; x++) a[x] = fn(x); return a; }
  // Mischt alle deckenden Pixel zur Dunstfarbe hin
  function dunst(im, farbe, t) {
    var m = mischer(farbe, t);
    for (var i = 0; i < im.d.length; i++) if (im.d[i]) im.d[i] = m(im.d[i]);
  }
  // Dunst/Nebel nach unten hin stärker (in sauberen Stufen)
  function nebelUnten(im, farbe, ab, tMax, stufen) {
    stufen = stufen || 3;
    var m = [];
    for (var k = 0; k <= stufen; k++) m.push(mischer(farbe, tMax * k / stufen));
    for (var y = ab; y < im.h; y++) {
      var v = (y - ab) / Math.max(1, im.h - ab) * stufen;
      for (var x = 0; x < im.w; x++) {
        var j = y * im.w + x;
        if (!im.d[j]) continue;
        var s = stufe(v, x, y, stufen);
        if (s > 0) im.d[j] = m[s](im.d[j]);
      }
    }
  }
  // Kontur: leere Pixel über/neben der Silhouette werden zu einer stark
  // abgedunkelten Version des Nachbarn (wie in sprites.js)
  function konturW(im, staerke, dunkel) {
    dunkel = dunkel || KONTUR;
    var w = im.w, h = im.h, neu = new Int32Array(im.d), m = mischer(dunkel, staerke);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (im.d[y * w + x]) continue;
      var best = 0, bh = 999;
      for (var k = 0; k < 4; k++) {
        var c = k === 0 ? (y + 1 < h ? im.d[(y + 1) * w + x] : 0) : (k === 1 ? im.d[y * w + (x + w - 1) % w] :
          (k === 2 ? im.d[y * w + (x + 1) % w] : (y > 0 ? im.d[(y - 1) * w + x] : 0)));
        if (!c) continue;
        var hh = helligkeit(c);
        if (hh < bh) { bh = hh; best = c; }
      }
      if (best) neu[y * w + x] = m(best);
    }
    im.d = neu;
  }
  // Sicherheitsnetz: alles Leere ab Zeile "ab" mit Farbe füllen
  function fuelleUnten(im, ab, farbe) {
    for (var y = ab; y < im.h; y++) for (var x = 0; x < im.w; x++) if (!im.d[y * im.w + x]) im.d[y * im.w + x] = farbe;
  }
  // Leuchten: deckende Pixel im Umkreis werden zur Lichtfarbe hin gemischt
  function leuchten(im, cx, cy, r, farbe, t) {
    for (var y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (var x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      var dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.sqrt(dx * dx + dy * dy) / r;
      if (d > 1) continue;
      var c = holW(im, x, y);
      if (!c) continue;
      var s = d < 0.5 ? 1 : (d < 0.8 ? 0.55 : ((x + y) & 1 ? 0.3 : 0));
      if (s) setzW(im, x, y, mische(c, farbe, t * s));
    }
  }

  // ---------- Bausteine ----------
  // Gebirgskette: gipfel = [[x, spitzeY, steigungLinks, steigungRechts], ...]
  // Die Gipfel werden in Listenreihenfolge gemalt (hintere zuerst) und
  // überdecken sich; jeder zweite Gipfel ist eine Spur dunkler.
  function gebirge(im, gipfel, o) {
    var h = im.h, n = gipfel.length, i, x, y;
    // Farben und Grat-Tabellen je Gipfel vorbereiten
    var hellA = [], schattenA = [], kanteA = [], sHA = [], gratA = [];
    for (i = 0; i < n; i++) {
      var dunkler = (i % 2) ? 0.3 : 0;
      hellA.push(mische(o.hell, o.schatten, dunkler));
      schattenA.push(mische(o.schatten, KONTUR, dunkler * 0.12));
      kanteA.push(mische(hellA[i], schattenA[i], 0.5));
      sHA.push(o.schneeH ? mische(o.schneeH, o.schneeS, dunkler * 0.6) : 0);
      var tab = new Float32Array(h + 1);
      for (y = 0; y <= h; y++) { var tf = y - gipfel[i][1]; tab[y] = Math.sin(tf * 0.33 + i * 1.7) * 1.6 + tf * 0.22; }
      gratA.push(tab);
    }
    var tops = new Float64Array(n), dxs = new Float64Array(n);
    for (x = 0; x < B; x++) {
      for (i = 0; i < n; i++) {
        var g = gipfel[i], dx = wdx(x - g[0]);
        dxs[i] = dx;
        tops[i] = Math.round(g[1] + (dx < 0 ? -dx * g[2] : dx * g[3]) +
          (rausch(x, 32, o.saat + i) - 0.5) * 5 + (rausch(x, 128, o.saat + 1) - 0.5) * 2);
      }
      var kap = o.kappe + Math.sin(x * 0.8) * 1.5 + (rausch(x, 64, o.saat + 7) - 0.5) * 7;
      // von vorn (letzter Gipfel) nach hinten: jeder Gipfel nur bis dorthin, wo ein vorderer beginnt
      var grenze = h;
      for (i = n - 1; i >= 0 && grenze > 0; i--) {
        var top = tops[i];
        if (top >= grenze) continue;
        var dahinter = 1e9;
        for (var j = 0; j < i; j++) if (tops[j] < dahinter) dahinter = tops[j];
        var gi = gipfel[i], ddx = dxs[i], tab2 = gratA[i];
        for (y = Math.max(0, top); y < grenze; y++) {
          var tief = y - gi[1];
          var licht = ddx < tab2[y];
          // Felsrippe: schmale Mittelton-Fläche direkt neben dem Grat
          var rippe = licht && tief > 10 && ddx > tab2[y] - 2 - tief * 0.08;
          var c = licht ? (rippe ? kanteA[i] : hellA[i]) : schattenA[i];
          if (sHA[i] && tief < kap) c = licht ? sHA[i] : o.schneeS;
          // Kante vor dem dahinterliegenden Gipfel leicht abdunkeln
          if (y === top && dahinter < top) c = licht ? kanteA[i] : schattenA[i];
          im.d[y * B + x] = c;
        }
        grenze = top;
      }
    }
  }
  // Hügelfüllung: Saum oben, dann dunklere Bänder nach unten, Hänge nach rechts dunkler
  function huegel(im, top, tn, baender) {
    fuelleProfil(im, top, function (x, y, tief) {
      var hang = top[(x + 1) % B] - top[(x + B - 1) % B];
      if (tief < 2) return hang > 0.9 ? tn[1] : tn[0];
      var v = 1 + tief / baender;
      if (hang > 0.6 && tief < 8) v += 0.6 * (1 - tief / 8);
      return tn[stufe(v, x, y, tn.length - 1)];
    });
  }
  // Rundbäume als ein gemeinsamer Klumpen, mit Stämmen
  function baumGruppe(im, kreise, tn, stamm, opt) {
    for (var i = 0; i < kreise.length; i++) {
      var c = kreise[i];
      if (c[4]) rechteckW(im, Math.round(c[0]) - 1, Math.round(c[1] + c[2] * 0.5), 2, c[4], stamm);
    }
    klumpenW(im, kreise, tn, opt || { unten: 0.25 });
  }
  // Tanne mit Schnee auf den Ästen
  function tanne(im, x, boden, hoehe, breite, tn, sn, stamm) {
    var stammH = Math.max(2, Math.round(hoehe * 0.12));
    rechteckW(im, Math.round(x) - 1, boden - stammH - 1, 2, stammH + 1, stamm);
    var top = boden - hoehe, krone = hoehe - stammH, stufen = hoehe > 34 ? 4 : 3;
    for (var s = stufen - 1; s >= 0; s--) {
      var t0 = top + s * krone / stufen * 0.72, t1 = top + (s + 1) * krone / stufen;
      var hw = breite / 2 * (0.42 + 0.58 * (s + 1) / stufen);
      polygonW(im, [[x + 0.5, t0], [x + 0.5 + hw, t1], [x + 0.5 - hw, t1]], (function (t0, t1, hw) {
        return function (px, py) {
          var dx = px + 0.5 - (x + 0.5), kante = t0 + Math.abs(dx) / hw * (t1 - t0);
          var links = dx < 0.5;
          if (sn && py - kante < 1.7 + (Math.abs(dx) > hw * 0.5 ? 0.6 : 0)) return links ? sn[0] : sn[1];
          if (py >= t1 - 1.5) return tn[2];
          return links ? tn[0] : tn[1];
        };
      })(t0, t1, hw));
    }
  }
  // Kristall (sechseckiges Prisma) mit hellem Mittelgrat
  function kristall(im, x, boden, hoehe, breite, neig, tn) {
    var hw = breite / 2, sx = x + neig;
    polygonW(im, [[x - hw, boden], [x - hw + neig * 0.7, boden - hoehe + hw], [sx, boden - hoehe],
      [x + hw + neig * 0.7, boden - hoehe + hw], [x + hw, boden]], function (px, py) {
      var mitte = x + neig * (boden - py) / hoehe;
      var d = px + 0.5 - mitte;
      if (Math.abs(d) < 0.8) return tn[0];
      return d < 0 ? tn[1] : tn[2];
    });
  }

  // ===================================================================
  // THEMA WIESE
  // ===================================================================
  function wiese1() {
    var im = bild(B, 120);
    gebirge(im, [[22, 18, 0.95, 1.05], [80, 34, 1.1, 0.8], [132, 12, 0.85, 1.0], [192, 28, 1.0, 0.95], [238, 42, 1.2, 1.1]],
      { hell: F('#b6cff0'), schatten: F('#9db9e4'), schneeH: F('#f4f9ff'), schneeS: F('#d4e3f6'), kappe: 10, saat: 3 });
    var vorn = bild(B, 120);
    gebirge(vorn, [[52, 56, 0.75, 0.9], [108, 64, 0.9, 0.7], [164, 50, 0.8, 0.85], [224, 62, 0.75, 0.9]],
      { hell: F('#9dbde8'), schatten: F('#86a6da'), saat: 5 });
    lege(im, vorn);
    // ferne Hügelkette unten
    var t = profil(function (x) { return 92 + 4 * welle(x, 3, 0.4) + 3 * welle(x, 7, 1.9) + 1.5 * welle(x, 16, 0.3); });
    huegel(im, t, toene(['#a8d4c8', '#98c6c0', '#8ab8b8']), 14);
    nebelUnten(im, F('#c4e6ff'), 70, 0.55, 3);
    return im;
  }
  function wiese2() {
    var im = bild(B, 96), i;
    // hintere Hügel
    var t1 = profil(function (x) { return 36 + 8 * welle(x, 2, 0.6) + 5 * welle(x, 5, 2.1) + 2 * welle(x, 11, 0.4); });
    huegel(im, t1, toene(['#b4e0b0', '#9ed0a0', '#8cc296', '#7eb48e']), 12);
    var baumHinten = toene(['#b8e4b0', '#94cc94', '#7cb682', '#68a274']);
    var orte = [14, 66, 118, 172, 226];
    for (i = 0; i < orte.length; i++) {
      var ox = orte[i], g = t1[ox], kr = [];
      var anz = 2 + Math.floor(zufall(i, 1, 5) * 3);
      for (var k = 0; k < anz; k++) {
        var r = 3.5 + zufall(i, k, 6) * 2.5, bx = ox + k * 6 - anz * 3;
        kr.push([bx, t1[((Math.round(bx) % B) + B) % B] - r + 1, r]);
      }
      klumpenW(im, kr, baumHinten, { unten: 0.2 });
    }
    // vordere Hügel
    var t2 = profil(function (x) { return 60 + 7 * welle(x, 3, 1.3) + 4 * welle(x, 7, 0.2) + 1.5 * welle(x, 13, 2); });
    huegel(im, t2, toene(['#b6ea92', '#94d676', '#7cc468', '#68b25e', '#5aa058']), 9);
    // Baumgruppen vorn
    var gruen = toene(['#c4f09a', '#86d066', '#5eb052', '#448c46', '#336e3c']);
    var stamm = F('#7a5a40');
    var gr = [[30, 3], [96, 2], [150, 4], [208, 2]];
    for (i = 0; i < gr.length; i++) {
      var kreise = [];
      for (var j = 0; j < gr[i][1]; j++) {
        var rr = 5 + zufall(i, j, 8) * 3, tx = gr[i][0] + j * 9 - gr[i][1] * 4;
        var boden = t2[((Math.round(tx) % B) + B) % B];
        var hoch = 3 + Math.round(zufall(i, j, 9) * 3);
        kreise.push([tx, boden - rr - hoch, rr, rr, hoch + 2]);
      }
      baumGruppe(im, kreise, gruen, stamm);
    }
    dunst(im, F('#c0e4ff'), 0.12);
    return im;
  }
  function wiese3() {
    var im = bild(B, 64), i;
    var gruen = toene(['#c8f496', '#86d860', '#5cb848', '#3e9640', '#2c7438']);
    // große Rundbäume hinter der Hecke
    var baeume = [[38, 19, 11], [134, 17, 12], [206, 21, 10]];
    for (i = 0; i < baeume.length; i++) {
      var b = baeume[i];
      rechteckW(im, b[0] - 2, b[1] + 6, 4, 40, F('#8a6444'));
      rechteckW(im, b[0] + 1, b[1] + 6, 1, 40, F('#5e4030'));
      klumpenW(im, [[b[0] - 6, b[1] + 3, b[2] * 0.7], [b[0], b[1] - 2, b[2]], [b[0] + 7, b[1] + 4, b[2] * 0.75]], gruen, { unten: 0.3 });
    }
    // Hecke über die ganze Breite
    var hecke = [], n = 26;
    for (i = 0; i < n; i++) {
      var cx = i * B / n + (zufall(i, 2, 3) - 0.5) * 3;
      hecke.push([cx, 38 + 3 * welle(cx, 3, 0.5) + zufall(i, 3, 3) * 2, 7 + zufall(i, 4, 3) * 3]);
    }
    klumpenW(im, hecke, gruen, { unten: 0.35 });
    // Blüten in der Hecke
    var bl = [F('#ffffff'), F('#ffe066'), F('#ff9ec4')];
    for (i = 0; i < 34; i++) {
      var fx = Math.floor(zufall(i, 5, 11) * B), fy = 30 + Math.floor(zufall(i, 6, 11) * 14);
      if (holW(im, fx, fy - 1) && holW(im, fx - 1, fy) && holW(im, fx + 1, fy) && holW(im, fx, fy + 1)) setzW(im, fx, fy, bl[i % 3]);
    }
    // Wiese unten
    var t = profil(function (x) { return 50 + 1.5 * welle(x, 4, 0.2) + welle(x, 9, 1); });
    huegel(im, t, toene(['#8ee068', '#6cc454', '#56ac4a', '#46964a']), 6);
    // Grashalme an der Kante
    for (var x = 0; x < B; x += 3) {
      if (zufall(x, 7, 2) < 0.5) setzW(im, x, Math.round(t[x]) - 1, F('#8ee068'));
    }
    konturW(im, 0.5);
    return im;
  }

  // ===================================================================
  // THEMA HÖHLE
  // ===================================================================
  // Kantige Felsfüllung: Kanten nach links hell, nach rechts dunkel
  function fels(im, top, tn, opt) {
    opt = opt || {};
    var saat = opt.saat || 1, fuge = opt.fuge || 11, band = opt.band || 16;
    // Spaltenwerte vorab berechnen
    var versatz = new Int32Array(B), offen = new Uint8Array(B);
    for (var i = 0; i < B; i++) { versatz[i] = Math.floor(rausch(i, 16, saat) * 6); offen[i] = rausch(i, 64, saat + 3) > 0.35 ? 1 : 0; }
    fuelleProfil(im, top, function (x, y, tief) {
      var l = Math.round(top[(x + B - 1) % B]), r = Math.round(top[(x + 1) % B]);
      if (y < l) return tn[0];
      if (y < r) return tn[3];
      if (tief < 1) return tn[0];
      // waagrechte Schichtfugen, versetzt
      var schicht = (y + versatz[x]) % fuge;
      if (schicht === 0 && offen[x]) return tn[3];
      if (schicht === 1 && offen[x]) return tn[1];
      var v = 1 + tief / band;
      return tn[stufe(v, x, y, 3)];
    });
  }
  function stalagmit(im, x, boden, hoehe, breite, tn, saat) {
    var hw = breite / 2, kr = (zufall(saat, 1, 4) - 0.5) * 3;
    polygonW(im, [[x - hw, boden], [x - hw * 0.55, boden - hoehe * 0.45], [x - 1 + kr, boden - hoehe], [x + 1 + kr, boden - hoehe],
      [x + hw * 0.55, boden - hoehe * 0.5], [x + hw, boden]], function (px, py) {
      var rel = (boden - py) / hoehe, mitte = x + kr * rel;
      var d = (px + 0.5 - mitte) / Math.max(1, hw * (1 - rel * 0.85));
      var ring = ((py + saat * 3) % 7 === 0) ? 1 : 0;
      var i = d < -0.45 ? 0 : (d < 0.25 ? 1 : 2);
      return tn[Math.min(3, i + ring)];
    });
  }
  function hoehle1() {
    var im = bild(B, 120), i;
    var t = profil(function (x) {
      var v = 26 + 34 * rausch(x, 8, 21) + 16 * rausch(x, 16, 22) + 6 * rausch(x, 32, 23);
      return Math.round(v / 4) * 4;
    });
    var fern = toene(['#3a3258', '#2c2646', '#25203c', '#1d1830']);
    for (i = 0; i < 12; i++) {
      var sx = i * B / 12 + zufall(i, 5, 24) * 14;
      var sb = Math.round(t[Math.floor(sx) % B]) + 6;
      stalagmit(im, sx, sb, 10 + zufall(i, 6, 24) * 14, 9 + zufall(i, 7, 24) * 6, fern, i + 20);
    }
    fels(im, t, fern, { saat: 2, band: 30, fuge: 13 });
    // schwach schimmernde Kristalle
    var kr = toene(['#9a8ae0', '#6e60b4', '#4c4288']);
    for (i = 0; i < 7; i++) {
      var kx = Math.floor(zufall(i, 1, 31) * B), ky = Math.round(t[kx]) + 8 + Math.floor(zufall(i, 2, 31) * 30);
      kristall(im, kx, ky, 5 + zufall(i, 3, 31) * 4, 3, (zufall(i, 4, 31) - 0.5) * 3, kr);
    }
    nebelUnten(im, F('#0e0b18'), 72, 0.45, 2);
    return im;
  }
  function hoehle2() {
    var im = bild(B, 96), i;
    var stein = toene(['#504478', '#3e3462', '#30284e', '#221c3a']);
    // Tropfsteine
    var st = [[10, 52, 16], [34, 34, 12], [58, 66, 20], [92, 28, 10], [118, 48, 18], [150, 74, 22], [178, 38, 12], [206, 58, 18], [236, 30, 12]];
    for (i = 0; i < st.length; i++) stalagmit(im, st[i][0], 90, st[i][1], st[i][2], stein, i + 1);
    // Felsboden
    var t = profil(function (x) { return Math.round((70 + 8 * rausch(x, 16, 41) + 4 * rausch(x, 32, 42)) / 3) * 3; });
    fels(im, t, stein, { saat: 4, band: 18, fuge: 9 });
    // Kristallgruppen (türkis) mit Leuchten
    var kt = toene(['#d8fcff', '#58d8f0', '#2a8ac0']);
    var gr = [[40, 3], [128, 4], [196, 3]];
    for (i = 0; i < gr.length; i++) {
      var gx = gr[i][0], gy = Math.round(t[gx]) + 4;
      leuchten(im, gx, gy - 6, 14, F('#38a8d0'), 0.35);
      for (var k = 0; k < gr[i][1]; k++) {
        kristall(im, gx + (k - gr[i][1] / 2) * 4, gy, 9 + zufall(i, k, 51) * 9, 4, (k - gr[i][1] / 2 + 0.5) * 2.2, kt);
      }
    }
    konturW(im, 0.45, F('#0a0812'));
    return im;
  }
  function hoehle3() {
    var im = bild(B, 64), i;
    var stein = toene(['#685c94', '#4e4478', '#3a3260', '#28223e']);
    // dunkle Säulen (Tropfsteinsäulen mit Wulsten)
    var saeulen = [[24, 20, 4], [112, 26, 8], [190, 22, 2]];
    for (i = 0; i < saeulen.length; i++) {
      var s = saeulen[i], sx = s[0];
      for (var y = s[2]; y < 64; y++) {
        var rel = (y - s[2]) / (64 - s[2]);
        var hw = s[1] / 2 * (0.62 + 0.38 * rel) + Math.sin(y * 0.42 + i) * 1.2 + (y - s[2] < 6 ? -(6 - (y - s[2])) * 0.9 : 0);
        for (var x = Math.floor(sx - hw); x < Math.ceil(sx + hw); x++) {
          var d = (x + 0.5 - sx) / hw;
          var v = d < -0.5 ? 0 : (d < 0.15 ? 1 : (d < 0.7 ? 2 : 3));
          if ((y + i * 2) % 9 === 0 && v < 3) v++;
          setzW(im, x, y, stein[v]);
        }
      }
    }
    // Geröll und Boden
    var ger = [];
    for (i = 0; i < 18; i++) ger.push([i * B / 18 + zufall(i, 1, 61) * 6, 52 + zufall(i, 2, 61) * 4, 5 + zufall(i, 3, 61) * 5]);
    klumpenW(im, ger, toene(['#7a6ea6', '#5a5088', '#443c6a', '#2e284a']), { unten: 0.3, glanz: false });
    var t = profil(function (x) { return 56 + 2 * welle(x, 5, 0.3); });
    fels(im, t, toene(['#5a5088', '#443c6a', '#342e54', '#241e3c']), { saat: 7, band: 6, fuge: 5 });
    // große Kristalle: Magenta und Türkis
    var mag = toene(['#ffe0fa', '#f070d8', '#9a3090']), tue = toene(['#e0feff', '#60e0f4', '#2a88bc']);
    var kg = [[64, mag, 3], [150, tue, 4], [232, mag, 2]];
    for (i = 0; i < kg.length; i++) {
      var gx = kg[i][0];
      leuchten(im, gx, 46, 18, kg[i][1][1], 0.3);
      for (var k = 0; k < kg[i][2]; k++) {
        kristall(im, gx + (k - kg[i][2] / 2) * 6 + 3, 58, 12 + zufall(i, k, 71) * 12, 6, (k - kg[i][2] / 2 + 0.5) * 3, kg[i][1]);
      }
    }
    konturW(im, 0.6, F('#08060e'));
    return im;
  }

  // ===================================================================
  // THEMA HIMMEL
  // ===================================================================
  var WOLKE_HELL = toene(['#ffffff', '#ffffff', '#eaf4ff', '#cfe2f8', '#b2cdf0']);
  // Wolkenbank: flacher Körper unten, darüber Reihen von Beulen (hintere zuerst)
  // reihen: [[y, rMin, rMax, abstand, saat], ...]
  function wolkenBank(im, reihen, flachY, tn) {
    var h = im.h, x, y;
    for (y = flachY; y < h; y++) for (x = 0; x < B; x++) {
      im.d[y * B + x] = tn[stufe(2.4 + (y - flachY) / Math.max(1, h - flachY) * 1.4, x, y, tn.length - 1)];
    }
    var reihe = bild(B, h);
    for (var r = 0; r < reihen.length; r++) {
      var re = reihen[r], kr = [], n = Math.round(B / re[3]);
      for (var i = 0; i < n; i++) {
        var cx = i * B / n + (zufall(i, 1, re[4]) - 0.5) * re[3] * 0.4;
        var rad = re[1] + zufall(i, 2, re[4]) * (re[2] - re[1]);
        kr.push([cx, re[0] + (zufall(i, 3, re[4]) - 0.5) * 6 + 3 * welle(cx, 2, re[4]), rad, rad * 0.8]);
      }
      reihe.d.fill(0);
      klumpenW(reihe, kr, tn, { wolke: true });
      // Schattenkante, wo die vordere Reihe über der hinteren liegt
      for (y = 1; y < h; y++) for (x = 0; x < B; x++) {
        var j = y * B + x;
        if (reihe.d[j] && !reihe.d[j - B] && im.d[j - B]) im.d[j - B] = tn[3];
      }
      lege(im, reihe);
    }
    // Lücken unterhalb der Oberkante füllen
    for (x = 0; x < B; x++) {
      var drin = false;
      for (y = 0; y < h; y++) {
        var j2 = y * B + x;
        if (im.d[j2]) drin = true; else if (drin) im.d[j2] = tn[2];
      }
    }
  }
  function insel(im, cx, oben, breite, tief, saat) {
    var hw = breite / 2, i;
    var fels = toene(['#e8c898', '#c8a070', '#a07850', '#785838']);
    // Felsunterseite (spitz zulaufend, gestuft)
    var spitze = cx + (zufall(saat, 1, 81) - 0.5) * breite * 0.3;
    polygonW(im, [[cx - hw, oben + 3], [cx + hw, oben + 3], [cx + hw * 0.7, oben + tief * 0.45], [spitze + 3, oben + tief * 0.8],
      [spitze, oben + tief], [spitze - 3, oben + tief * 0.75], [cx - hw * 0.75, oben + tief * 0.4]], function (px, py) {
      var d = (px + 0.5 - cx) / hw, v = (py - oben) / tief;
      var idx = d < -0.35 ? 1 : (d < 0.4 ? 2 : 3);
      if (v < 0.2 && idx > 1) idx--;
      if ((py + Math.floor(px / 5)) % 6 === 0 && idx < 3) idx++;
      return fels[idx];
    });
    // Grasdecke
    var gras = toene(['#d4f8a0', '#9ee070', '#6cc050', '#4a9a40']);
    for (var x = Math.floor(cx - hw - 1); x < Math.ceil(cx + hw + 1); x++) {
      var rand = Math.abs(x + 0.5 - cx) > hw - 1.5;
      var h = rand ? 3 : 4 + (zufall(x, 9, saat) < 0.3 ? 1 : 0);
      for (var y = 0; y < h; y++) setzW(im, x, oben + y + (rand ? 1 : 0), y === 0 ? gras[0] : (y === h - 1 ? gras[3] : (y < 2 ? gras[1] : gras[2])));
    }
    // Bäumchen
    var anz = Math.max(1, Math.floor(breite / 20));
    for (i = 0; i < anz; i++) {
      var tx = cx - hw + 6 + (i + 0.5) * (breite - 12) / anz + (zufall(i, 3, saat) - 0.5) * 4;
      var r = 3.5 + zufall(i, 4, saat) * 2.5;
      baumGruppe(im, [[tx, oben - r - 2, r, r, 4]], toene(['#c4f09a', '#86d066', '#5eb052', '#448c46']), F('#8a6444'));
    }
  }
  function himmel1() {
    var im = bild(B, 120);
    insel(im, 70, 28, 22, 18, 1);
    insel(im, 196, 40, 16, 13, 2);
    dunst(im, F('#bfe4ff'), 0.62);
    var w = bild(B, 120);
    wolkenBank(w, [[72, 13, 20, 30, 11], [88, 10, 15, 22, 12]], 92, WOLKE_HELL);
    dunst(w, F('#c8e8ff'), 0.32);
    lege(im, w);
    nebelUnten(im, F('#e0f4ff'), 90, 0.3, 2);
    return im;
  }
  function himmel2() {
    var im = bild(B, 96);
    insel(im, 44, 30, 46, 30, 3);
    insel(im, 128, 46, 26, 18, 4);
    insel(im, 204, 18, 54, 34, 5);
    // kleiner Wasserfall von der großen Insel
    for (var y = 22; y < 80; y++) {
      setzW(im, 226, y, F('#ffffff')); setzW(im, 227, y, (y % 4 < 2) ? F('#d8f0ff') : F('#ffffff'));
      setzW(im, 228, y, F('#a8d8ff'));
    }
    dunst(im, F('#cdeaff'), 0.22);
    var w = bild(B, 96);
    wolkenBank(w, [[72, 9, 15, 22, 21], [84, 7, 11, 16, 22]], 86, WOLKE_HELL);
    dunst(w, F('#dff2ff'), 0.12);
    lege(im, w);
    return im;
  }
  function himmel3() {
    var im = bild(B, 64);
    wolkenBank(im, [[28, 12, 19, 28, 91], [44, 9, 13, 20, 92]], 48, WOLKE_HELL);
    konturW(im, 0.35, F('#6e98d0'));
    return im;
  }

  // ===================================================================
  // THEMA WASSER
  // ===================================================================
  function seetang(im, x0, boden, hoehe, phase, tn) {
    var spitze = boden - hoehe, y;
    for (y = boden; y >= spitze; y--) {
      var rel = (boden - y) / hoehe;
      var cx = Math.round(x0 + Math.sin(y * 0.09 + phase) * 3 * (0.2 + rel));
      setzW(im, cx, y, tn[1]); setzW(im, cx + 1, y, tn[2]);
      // Blätter, abwechselnd links und rechts, nach oben kürzer
      var ab = boden - y;
      if (ab % 5 === 2 && y > spitze + 3) {
        var seite = (Math.floor(ab / 5) % 2) ? 1 : -1, len = Math.max(2, Math.round(6 - rel * 3));
        for (var j = 0; j < len; j++) {
          var bx = seite > 0 ? cx + 2 + j : cx - 1 - j, by = y - Math.floor(j * 0.6);
          setzW(im, bx, by, j === len - 1 ? tn[1] : tn[0]);
          setzW(im, bx, by + 1, j < len - 1 ? tn[2] : 0);
        }
      }
    }
    var tx = Math.round(x0 + Math.sin(spitze * 0.09 + phase) * 3 * 1.2);
    setzW(im, tx, spitze - 1, tn[0]); setzW(im, tx + 1, spitze - 1, tn[1]); setzW(im, tx, spitze - 2, tn[0]);
  }
  function wasser1() {
    var im = bild(B, 120), i;
    var t = profil(function (x) {
      var v = 62 + 26 * rausch(x, 8, 101) + 12 * rausch(x, 32, 102);
      // Felsnadeln
      var nad = [[40, 18, 6], [118, 30, 5], [182, 10, 7], [228, 36, 4]];
      for (var k = 0; k < nad.length; k++) {
        var d = Math.abs(wdx(x - nad[k][0]));
        if (d < nad[k][2]) v = Math.min(v, nad[k][1] + d * d * 0.6 + rausch(x, 64, 103) * 3);
      }
      return Math.round(v / 2) * 2;
    });
    fels(im, t, toene(['#4a86d0', '#3c74c0', '#3468b2', '#2c5ca2']), { saat: 9, band: 34, fuge: 15 });
    // Felsbogen
    polygonW(im, [[140, 120], [146, 66], [160, 54], [180, 54], [192, 66], [198, 120], [188, 120], [184, 76], [170, 68], [156, 76], [150, 120]],
      function (px, py) { return py < 58 ? F('#4a86d0') : (px < 170 ? F('#3c74c0') : F('#3468b2')); });
    for (i = 0; i < 3; i++) seetang(im, 20 + i * 90, 119, 30 + i * 8, i, toene(['#4c9cc8', '#3e8abc', '#3478ae', '#2e6ca2']));
    nebelUnten(im, F('#1c4ea6'), 60, 0.5, 3);
    return im;
  }
  function wasser2() {
    var im = bild(B, 96), i;
    var tang = toene(['#90f0b4', '#4cc08e', '#2e9474', '#1e6a5a']);
    // hintere Tangreihe (dunstiger)
    var hinten = bild(B, 96);
    for (i = 0; i < 14; i++) seetang(hinten, i * B / 14 + zufall(i, 1, 112) * 8, 90, 30 + zufall(i, 2, 112) * 34, i * 0.9, tang);
    dunst(hinten, F('#2a68c4'), 0.45);
    lege(im, hinten);
    // Felsbuckel
    var fb = [];
    for (i = 0; i < 7; i++) fb.push([i * B / 7 + zufall(i, 1, 113) * 12, 78 + zufall(i, 2, 113) * 6, 9 + zufall(i, 3, 113) * 8]);
    klumpenW(im, fb, toene(['#6a9ad6', '#5684c4', '#4672b0', '#365e98']), { unten: 0.3, glanz: false });
    // vordere Tangreihe
    for (i = 0; i < 11; i++) seetang(im, i * B / 11 + 6 + zufall(i, 1, 111) * 10, 92, 40 + zufall(i, 2, 111) * 46, i * 1.7, tang);
    var t = profil(function (x) { return Math.round((80 + 5 * rausch(x, 8, 121) + 3 * rausch(x, 32, 122)) / 2) * 2; });
    fels(im, t, toene(['#5a8ccc', '#4676b8', '#3a64a2', '#2c528c']), { saat: 12, band: 12, fuge: 7 });
    dunst(im, F('#2a68c4'), 0.25);
    konturW(im, 0.35, F('#123c8a'));
    return im;
  }
  function koralleAst(im, x, y, laenge, winkel, r, tn, tiefe, saat) {
    var x2 = x + Math.cos(winkel) * laenge, y2 = y - Math.sin(winkel) * laenge;
    strichW(im, [[x, y, r], [x2, y2, Math.max(0.9, r - 0.4)]], r, function (px) { return px + 0.5 < (x + x2) / 2 ? tn[0] : tn[1]; });
    if (tiefe > 0) {
      koralleAst(im, x2, y2, laenge * 0.72, winkel + 0.5 + zufall(saat, tiefe, 7) * 0.3, r * 0.8, tn, tiefe - 1, saat + 1);
      koralleAst(im, x2, y2, laenge * 0.68, winkel - 0.5 - zufall(saat, tiefe, 8) * 0.3, r * 0.8, tn, tiefe - 1, saat + 2);
    } else {
      setzW(im, x2, y2 - 1, tn[0]);
    }
  }
  function wasser3() {
    var im = bild(B, 64), i;
    // Riff-Felsen
    var fl = [];
    for (i = 0; i < 9; i++) fl.push([i * B / 9 + zufall(i, 1, 131) * 10, 50 + zufall(i, 2, 131) * 4, 9 + zufall(i, 3, 131) * 6]);
    klumpenW(im, fl, toene(['#a898d0', '#8070b4', '#625494', '#463a74']), { unten: 0.35, glanz: false });
    // Fächerkorallen (lila)
    var lila = toene(['#e0a8ff', '#a868e0', '#7040b0']);
    var faecher = [[20, 40, 12], [150, 38, 11]];
    for (i = 0; i < faecher.length; i++) {
      var f = faecher[i];
      for (var y = f[1] - f[2]; y < f[1]; y++) for (var x = f[0] - f[2]; x <= f[0] + f[2]; x++) {
        var dx = x + 0.5 - f[0], dy = y + 0.5 - f[1], d = Math.sqrt(dx * dx + dy * dy);
        if (d > f[2]) continue;
        var ader = (Math.round(Math.atan2(dy, dx) * 5) % 2 === 0) || Math.round(d) % 4 === 0;
        if (d > f[2] - 1.2) setzW(im, x, y, lila[0]);
        else if (ader) setzW(im, x, y, dx < 0 ? lila[1] : lila[2]);
      }
      rechteckW(im, f[0], f[1], 1, 8, lila[2]);
    }
    // Astkorallen (rosa und orange)
    var rosa = toene(['#ffb0cc', '#e8507e']), orange = toene(['#ffc070', '#e87a30']);
    var aeste = [[52, rosa, 1.4], [92, orange, 1.2], [176, rosa, 1.6], [236, orange, 1.3]];
    for (i = 0; i < aeste.length; i++) {
      koralleAst(im, aeste[i][0], 50, 9, Math.PI / 2 + 0.35, aeste[i][2], aeste[i][1], 2, i * 5);
      koralleAst(im, aeste[i][0] + 2, 50, 10, Math.PI / 2 - 0.3, aeste[i][2], aeste[i][1], 2, i * 5 + 3);
    }
    // Röhrenschwämme (gelb)
    var gelb = toene(['#fff0a0', '#f0c040', '#b8862a', '#6a4a20']);
    var roehren = [[118, 3], [206, 2]];
    for (i = 0; i < roehren.length; i++) {
      for (var k = 0; k < roehren[i][1]; k++) {
        var rx = roehren[i][0] + k * 5, rh = 12 + zufall(i, k, 141) * 10, oben = 52 - rh;
        for (var yy = Math.round(oben); yy < 54; yy++) {
          setzW(im, rx, yy, gelb[0]); setzW(im, rx + 1, yy, gelb[1]); setzW(im, rx + 2, yy, gelb[1]); setzW(im, rx + 3, yy, gelb[2]);
        }
        setzW(im, rx + 1, Math.round(oben), gelb[3]); setzW(im, rx + 2, Math.round(oben), gelb[3]);
      }
    }
    // Hirnkorallen (grün-gelb)
    var hirn = toene(['#eef0a0', '#c4d060', '#8ea040', '#647830']);
    var hk = [[74, 52, 8, 6], [132, 54, 7, 5], [222, 53, 6, 5]];
    klumpenW(im, hk, hirn, {
      unten: 0.2, glanz: false, fn: function (c, x, y) {
        return (Math.round(Math.sin(x * 0.9) * 1.5 + y) % 3 === 0) ? hirn[3] : c;
      }
    });
    // Sandboden
    var t = profil(function (x) { return 55 + 1.5 * welle(x, 4, 0.2) + welle(x, 11, 1.4); });
    fuelleProfil(im, t, function (x, y, tief) {
      if (tief < 1) return F('#f4e2b0');
      if ((x * 3 + y * 7) % 23 === 0) return F('#c8b07c');
      if (tief > 5 && ((x + y) & 1)) return F('#d4bc88');
      return F('#e4cc98');
    });
    dunst(im, F('#2a6fd6'), 0.14);
    konturW(im, 0.6, F('#0c2450'));
    return im;
  }

  // ===================================================================
  // THEMA BURG
  // ===================================================================
  function mauerW(im, x0, y0, w, h, st, versatz) {
    for (var y = y0; y < y0 + h; y++) for (var x = x0; x < x0 + w; x++) {
      var band = Math.floor((y - y0) / 6), ly = (y - y0) % 6, off = (band % 2 ? 6 : 0) + (versatz || 0);
      var lx = ((x + off) % 12 + 12) % 12;
      var c = st[1];
      if (ly === 5 || lx === 11) c = st[3];
      else if (ly === 0) c = st[0];
      else if (ly === 4) c = st[2];
      setzW(im, x, y, c);
    }
  }
  function zinnenW(im, x0, y0, w, hoehe, st) {
    for (var x = x0; x < x0 + w; x++) {
      var p = ((x - x0) % 10 + 10) % 10;
      if (p < 6) for (var y = y0; y < y0 + hoehe; y++) setzW(im, x, y, y === y0 ? st[0] : (p === 5 ? st[2] : st[1]));
    }
  }
  function fensterW(im, cx, y0, bw, h, licht) {
    var r = bw / 2;
    for (var y = y0; y < y0 + h; y++) for (var x = Math.floor(cx - r); x < Math.ceil(cx + r); x++) {
      var dx = x + 0.5 - cx, dy = y + 0.5 - (y0 + r);
      if (dy < 0 && dx * dx + dy * dy > r * r) continue;
      var c = licht[1];
      if (Math.abs(dx) < r * 0.45 && y > y0 + 1) c = licht[0];
      if (Math.abs(dx) < 0.6 || y === Math.round(y0 + h * 0.55)) c = licht[2];
      setzW(im, x, y, c);
    }
  }
  function banner(im, x, y0, bw, h, farb, gold) {
    for (var y = y0; y < y0 + h; y++) for (var i = 0; i < bw; i++) {
      var unten = y0 + h - 1 - y;
      if (unten < 3 && Math.abs(i - (bw - 1) / 2) < 3 - unten) continue; // Schwalbenschwanz
      var c = i === 0 ? farb[0] : (i === bw - 1 ? farb[2] : farb[1]);
      if (i === 1 || i === bw - 2) c = gold[1];
      setzW(im, x + i, y, c);
    }
    // Wappen: goldene Raute mit Punkt
    var mx = x + (bw - 1) / 2, my = y0 + Math.round(h * 0.42);
    for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > 3) continue;
      setzW(im, mx + dx, my + dy, (Math.abs(dx) + Math.abs(dy) === 3) ? gold[1] : (dx + dy < 0 ? gold[0] : gold[1]));
    }
    setzW(im, mx, my, farb[2]);
    rechteckW(im, x - 1, y0 - 1, bw + 2, 1, gold[2]);
  }
  function dachFarbe(mitte, st) { return function (px) { return px < mitte ? st[0] : st[3]; }; }
  function burg1() {
    var im = bild(B, 120), i;
    var st = toene(['#3e2a4e', '#33223f', '#2a1c36', '#24172e']);
    // Türme: [x, breite, oben, dach]
    var tuerme = [[18, 16, 40, 1], [62, 12, 58, 0], [104, 20, 26, 1], [150, 12, 50, 1], [196, 18, 36, 0], [236, 12, 54, 1]];
    for (i = 0; i < tuerme.length; i++) {
      var t = tuerme[i], hw = t[1] / 2;
      for (var y = t[2]; y < 120; y++) for (var x = Math.floor(t[0] - hw); x < Math.ceil(t[0] + hw); x++) {
        var d = x + 0.5 - t[0];
        setzW(im, x, y, d < -hw + 2 ? st[0] : (d > hw - 3 ? st[2] : st[1]));
      }
      if (t[3]) polygonW(im, [[t[0] - hw - 2, t[2]], [t[0] + 0.5, t[2] - t[1] * 1.1], [t[0] + hw + 2, t[2]]], dachFarbe(t[0], st));
      else zinnenW(im, t[0] - hw - 1, t[2] - 4, t[1] + 2, 4, st);
      // kleine warme Fenster
      for (var k = 0; k < 3; k++) {
        if (zufall(i, k, 151) < 0.45) continue;
        var fy = t[2] + 8 + k * 14;
        setzW(im, t[0], fy, F('#e8a850')); setzW(im, t[0], fy + 1, F('#b8783c'));
      }
    }
    // Mauer
    rechteckW(im, 0, 84, B, 36, st[2]);
    zinnenW(im, 0, 80, B, 4, st);
    rechteckW(im, 0, 84, B, 1, st[1]);
    for (i = 0; i < 8; i++) {
      var px0 = i * 32 + 4;
      rechteckW(im, px0, 86, 3, 34, st[1]); rechteckW(im, px0, 86, 1, 34, st[0]);
      // dunkler Bogen zwischen den Pfeilern
      for (var by = 104; by < 120; by++) for (var bx = px0 + 9; bx < px0 + 25; bx++) {
        var ddx2 = bx + 0.5 - (px0 + 17), ddy2 = by + 0.5 - 112;
        if (ddy2 < 0 && ddx2 * ddx2 + ddy2 * ddy2 > 64) continue;
        setzW(im, bx, by, st[3]);
      }
    }
    for (i = 0; i < 12; i++) {
      var fx = i * B / 12 + 9;
      if (zufall(i, 3, 152) < 0.5) { setzW(im, fx, 94, F('#d89848')); setzW(im, fx, 95, F('#a86a3a')); }
    }
    nebelUnten(im, F('#3a1a2a'), 70, 0.4, 2);
    return im;
  }
  function burg2() {
    var im = bild(B, 96), i;
    var st = toene(['#6a5680', '#58466e', '#4a3a5e', '#382a4a']);
    var licht = toene(['#fff0b0', '#ffc860', '#5a2a30']);
    var gold = toene(['#fff0a0', '#f0b030', '#8a5a18']);
    var lila = toene(['#c070e8', '#9a44d0', '#6a2898']);
    // Mauer mit Zinnen
    mauerW(im, 0, 40, B, 56, st, 0);
    zinnenW(im, 0, 34, B, 6, st);
    // Türme
    var tuerme = [[44, 30, 8], [172, 30, 12]];
    for (i = 0; i < tuerme.length; i++) {
      var t = tuerme[i];
      mauerW(im, t[0] - t[1] / 2, t[2] + 6, t[1], 96, st, 3);
      zinnenW(im, t[0] - t[1] / 2 - 2, t[2], t[1] + 4, 6, st);
      for (var y = t[2] + 6; y < 96; y++) { setzW(im, t[0] - t[1] / 2, y, st[0]); setzW(im, t[0] + t[1] / 2 - 1, y, st[3]); }
      fensterW(im, t[0], t[2] + 16, 6, 12, licht);
      leuchten(im, t[0], t[2] + 22, 10, F('#c07040'), 0.35);
      fensterW(im, t[0], t[2] + 16, 6, 12, licht);
    }
    // Fenster in der Mauer
    var fx = [12, 84, 108, 136, 212, 240];
    for (i = 0; i < fx.length; i++) {
      leuchten(im, fx[i], 58, 9, F('#c07040'), 0.3);
      fensterW(im, fx[i], 50, 6, 13, licht);
    }
    // Banner
    banner(im, 94, 42, 9, 22, lila, gold);
    banner(im, 222, 42, 9, 22, lila, gold);
    // unten dunkler (Schatten)
    nebelUnten(im, F('#1e1224'), 70, 0.45, 2);
    konturW(im, 0.55, F('#100810'));
    return im;
  }
  function burg3() {
    var im = bild(B, 64), i, x, y;
    var st = toene(['#8a789c', '#6c5c80', '#504464', '#382e4a']);
    var gold = toene(['#fff0a0', '#f0b030', '#8a5a18']);
    var lila = toene(['#c070e8', '#9a44d0', '#6a2898']);
    // Brüstung: Handlauf, Balustersäulchen, Sockel
    for (x = 0; x < B; x++) {
      setzW(im, x, 38, st[0]); setzW(im, x, 39, st[1]); setzW(im, x, 40, st[1]); setzW(im, x, 41, st[3]);
      for (y = 54; y < 64; y++) setzW(im, x, y, y === 54 ? st[0] : (y === 55 ? st[1] : (((x + (y > 59 ? 4 : 0)) % 16 === 0 || y === 59) ? st[3] : st[2])));
    }
    for (x = 4; x < B; x += 8) {
      var prof = [2, 1.5, 1, 1.5, 2.5, 2.5, 2, 1.5, 1, 1, 1.5, 2];
      for (y = 42; y < 54; y++) {
        var hw = prof[y - 42];
        for (var px = Math.floor(x - hw); px < Math.ceil(x + hw); px++) setzW(im, px, y, px + 0.5 < x - hw / 2 ? st[0] : (px + 0.5 > x + hw / 2 ? st[3] : st[1]));
      }
    }
    // Säulen mit Kapitell und Kanneluren
    for (i = 0; i < 4; i++) {
      var sx = 32 + i * 64;
      for (y = 10; y < 64; y++) for (x = sx - 7; x < sx + 7; x++) {
        var d = x - sx + 7;
        var c = d < 2 ? st[0] : (d > 10 ? st[3] : ((d % 3 === 2) ? st[2] : st[1]));
        setzW(im, x, y, c);
      }
      for (y = 4; y < 10; y++) for (x = sx - 10; x < sx + 10; x++) setzW(im, x, y, y === 4 ? st[0] : (y === 9 ? st[3] : (x < sx - 6 ? st[0] : (x > sx + 6 ? st[2] : st[1]))));
      for (y = 2; y < 4; y++) for (x = sx - 8; x < sx + 8; x++) setzW(im, x, y, y === 2 ? st[0] : st[1]);
      for (y = 56; y < 64; y++) for (x = sx - 9; x < sx + 9; x++) setzW(im, x, y, y === 56 ? st[0] : (x > sx + 6 ? st[3] : st[1]));
      if (i % 2 === 0) banner(im, sx - 5, 12, 11, 26, lila, gold);
      else {
        // Wandleuchter mit Flamme
        rechteckW(im, sx - 2, 26, 4, 2, gold[2]);
        rechteckW(im, sx - 1, 28, 2, 2, gold[2]);
        leuchten(im, sx, 23, 9, F('#ffb050'), 0.35);
        setzW(im, sx - 1, 25, F('#ffe070')); setzW(im, sx, 25, F('#ffe070'));
        setzW(im, sx - 1, 24, F('#ff9a30')); setzW(im, sx, 24, F('#fff4c0')); setzW(im, sx, 23, F('#ff9a30'));
        setzW(im, sx - 2, 25, F('#e85a20')); setzW(im, sx + 1, 25, F('#e85a20')); setzW(im, sx, 22, F('#e85a20'));
      }
    }
    konturW(im, 0.6, F('#0c060e'));
    return im;
  }

  // ===================================================================
  // THEMA SCHNEE
  // ===================================================================
  function schnee1() {
    var im = bild(B, 120);
    gebirge(im, [[30, 14, 1.0, 1.1], [92, 30, 1.2, 0.9], [150, 8, 0.9, 1.05], [214, 24, 1.1, 1.0]],
      { hell: F('#b4c8e6'), schatten: F('#96acd4'), schneeH: F('#ffffff'), schneeS: F('#d2e2f6'), kappe: 34, saat: 33 });
    var vorn = bild(B, 120);
    gebirge(vorn, [[62, 54, 0.8, 0.95], [124, 62, 0.9, 0.8], [186, 50, 0.85, 0.9], [244, 60, 0.8, 0.85]],
      { hell: F('#a8bee2'), schatten: F('#8aa2cc'), schneeH: F('#f6faff'), schneeS: F('#c8daf2'), kappe: 18, saat: 35 });
    lege(im, vorn);
    nebelUnten(im, F('#e4f4ff'), 64, 0.6, 3);
    return im;
  }
  function schnee2() {
    var im = bild(B, 96), i;
    var t = profil(function (x) { return 70 + 6 * welle(x, 2, 0.8) + 4 * welle(x, 5, 2.4) + 1.5 * welle(x, 12, 0.5); });
    var tn = toene(['#5a9a8a', '#3e7a70', '#2c5e58']), sn = toene(['#ffffff', '#d6e8f8']);
    var stamm = F('#5a4248');
    // hintere Reihe (kleiner)
    for (i = 0; i < 18; i++) {
      var x = i * B / 18 + zufall(i, 1, 161) * 8, hh = 22 + zufall(i, 2, 161) * 16;
      tanne(im, x, Math.round(t[Math.floor(((x % B) + B) % B)]) - 6, hh, hh * 0.55, tn, sn, stamm);
    }
    dunst(im, F('#cfe6fa'), 0.35);
    // vordere Reihe
    var vorn = bild(B, 96);
    for (i = 0; i < 12; i++) {
      var x2 = i * B / 12 + 6 + zufall(i, 3, 162) * 8, h2 = 28 + zufall(i, 4, 162) * 26;
      tanne(vorn, x2, Math.round(t[Math.floor(((x2 % B) + B) % B)]) + 2, h2, h2 * 0.55, tn, sn, stamm);
    }
    dunst(vorn, F('#cfe6fa'), 0.12);
    lege(im, vorn);
    var boden = bild(B, 96);
    huegel(boden, t, toene(['#ffffff', '#eef6ff', '#dcebfa', '#c8dcf2']), 10);
    lege(im, boden);
    return im;
  }
  function schnee3() {
    var im = bild(B, 64), i;
    var sn = toene(['#ffffff', '#d6e8f8']), tn = toene(['#4e9080', '#336e64', '#24524c']);
    // große Tannen hinter den Schneehügeln
    var tt = [[30, 42], [120, 46], [134, 34], [214, 44]];
    for (i = 0; i < tt.length; i++) tanne(im, tt[i][0], 48, tt[i][1], tt[i][1] * 0.6, tn, sn, F('#5a4248'));
    // Felsen, die aus dem Schnee ragen
    klumpenW(im, [[76, 44, 7, 6], [84, 46, 5], [176, 46, 6, 5]], toene(['#b8b4cc', '#8c88a8', '#6a6688', '#4c4868']), { unten: 0.2, glanz: false });
    // Schneehügel
    var t = profil(function (x) { return 40 + 7 * welle(x, 2, 0.4) + 4 * welle(x, 5, 1.7) + 1.5 * welle(x, 11, 0.9); });
    huegel(im, t, toene(['#ffffff', '#f0f7ff', '#d8e8f8', '#bcd2ee', '#a6c0e6']), 7);
    // Glitzer
    for (i = 0; i < 26; i++) {
      var gx = Math.floor(zufall(i, 1, 171) * B), gy = Math.round(t[gx]) + 3 + Math.floor(zufall(i, 2, 171) * 14);
      var c = holW(im, gx, gy);
      if (c && helligkeit(c) < 240) setzW(im, gx, gy, F('#ffffff'));
    }
    konturW(im, 0.45, F('#3c5688'));
    return im;
  }

  // Legt src auf dst (nur deckende Pixel)
  function lege(dst, src) {
    for (var i = 0; i < src.d.length; i++) if (src.d[i]) dst.d[i] = src.d[i];
  }

  // ===================================================================
  // HUD-SYMBOLE (dunkle 1-px-Kontur)
  // ===================================================================
  var HUD_PAL = {
    '.': 0, K: '#1a1226', W: '#ffffff', w: '#b8c4dc', v: '#7c86a3', n: '#5a6280',
    // Joh
    Y: '#fff6dc', y: '#e8c88a', A: '#ffb547', a: '#ee7d1e', z: '#a8480f', C: '#f99a3a', c: '#c25a12',
    H: '#7a3b1c', S: '#ffd9b5', s: '#e9a77f', x: '#c56a45', m: '#9e3434', p: '#ff9c8c',
    // Gold
    L: '#fffbd0', G: '#ffe060', g: '#f4b02a', O: '#c47a10',
    // Rot, Grün, Türkis, Lila
    R: '#ff5a5a', r: '#d02a3a', q: '#8a1220', E: '#8fe26c', e: '#44ad3e', T: '#4ee0c0', t: '#14806a',
    P: '#d8cbe8', o: '#a993c9', u: '#75609c',
    // Brezel, Stein
    b: '#e8a448', B: '#b06a26', D: '#d4c0a0', d: '#a89070', j: '#3a2a40', f: '#ffd86a', F: '#d8dce8'
  };
  var HUD = {
    hud_joh: [
      '.....KKK....',
      '....KYYyK...',
      '..KKKAyAKKK.',
      '.KAAaAaAaAzK',
      '.KAaAaAaAazK',
      'KCcCcCcCcCcK',
      'KHHSSSSSSSsK',
      'KHSSKSSSKSsK',
      'KSpxSSSSxpsK',
      '.KSxSSssSxK.',
      '..KSSmmSSK..',
      '...KKKKKK...'
    ],
    hud_taler: [
      '..KKKKK..',
      '.KLGGGgK.',
      'KLGGOOOgK',
      'KGGGGOGgK',
      'KGGGGOGgK',
      'KGOGGOGgK',
      'KgGOOGggK',
      '.KgggggK.',
      '..KKKKK..'
    ],
    hud_clock: [
      '.KK...KK.',
      'KKKKKKKKK',
      'KWWWKWWwK',
      'KWWWKWWwK',
      'KWWWKKKwK',
      'KWWWWWWwK',
      'KwWWWWwwK',
      '.KKKKKKK.',
      '.K.....K.'
    ],
    hud_heart: [
      '.KK...KK.',
      'KRRK.KRRK',
      'KRWRKRRrK',
      'KRRRRRRrK',
      'KRRRRRRrK',
      '.KRRRRrK.',
      '..KRRrK..',
      '...KrK...',
      '....K....'
    ],
    hud_star: [
      '....K....',
      '...KGK...',
      '...KLK...',
      'KKKGLGKKK',
      'KGGGGGGgK',
      '.KGGGGgK.',
      '.KGGKGgK.',
      'KGgK.KggK',
      'KKK...KKK'
    ],
    hud_flag: [
      'KKK.....',
      'KWTKK...',
      'KWTTTKK.',
      'KWTTTTTK',
      'KWTTttK.',
      'KWtKK...',
      'KWK.....',
      'KWK.....',
      'KwK.....',
      'KKK.....'
    ],
    hud_skull: [
      '.........',
      '..K.K.K..',
      '.KPKPKoK.',
      'KPPPPPPoK',
      'KPKKPKKoK',
      'KPPPPPPoK',
      'KoPPKPPuK',
      '.KoouuuK.',
      '..KKKKK..'
    ],
    hud_brezel: [
      '............',
      '.KKKK..KKKK.',
      'KbbBBKKbbbBK',
      'KbKKbbbbKKBK',
      'KbK.KbbK.KBK',
      'KbK.KbbK.KBK',
      'KbKKbKKbKKBK',
      'KbbbK..KbbBK',
      '.KbbK..KbBK.',
      '..KbbKKbBK..',
      '...KbbbBK...',
      '....KKKK....'
    ],
    hud_pepper: [
      '........KK..',
      '.......KeEK.',
      '......KEeK..',
      '...KKKKEK...',
      '..KRRRRRK...',
      '.KRWWRRrK...',
      '.KRWRRRrK...',
      'KRRRRRrK....',
      'KRRRRrK.....',
      'KRRrrK......',
      '.KrrK.......',
      '..KK........'
    ],
    hud_lock: [
      '..KKKKK..',
      '.KWwwwWK.',
      '.KwK.KwK.',
      '.KwK.KwK.',
      'KKKKKKKKK',
      'KLGGGGGgK',
      'KGGGKGGgK',
      'KGGGKGGgK',
      'KgggggggK',
      'KKKKKKKKK'
    ],
    hud_check: [
      '......KKK',
      '.....KEEK',
      '....KEEeK',
      'KKK.KEeK.',
      'KEEKEEeK.',
      'KeEEEeK..',
      '.KeEeK...',
      '..KeK....',
      '...K.....'
    ],
    hud_castle: [
      'KKK.KKKK.KKK',
      'KDK.KDDK.KdK',
      'KDKKKDDKKKdK',
      'KDDDDDDDDDdK',
      'KDDfDDDDfDdK',
      'KDDfDDDDfDdK',
      'KDDDDKKDDDdK',
      'KDDDKjjKDDdK',
      'KDDDKjjKDDdK',
      'KdddKjjKdddK',
      'KKKKKKKKKKKK',
      '............'
    ],
    hud_key_bg: [
      '.KKKKKKKKKK.',
      'KWWWWWWWWWWK',
      'KWFFFFFFFFvK',
      'KWFFFFFFFFvK',
      'KWFFFFFFFFvK',
      'KWFFFFFFFFvK',
      'KWFFFFFFFFvK',
      'KWFFFFFFFFvK',
      'KWFFFFFFFFvK',
      'KvvvvvvvvvvK',
      'KnnnnnnnnnnK',
      '.KKKKKKKKKK.'
    ]
  };
  function hudBild(name, zeilen) {
    var w = zeilen[0].length, im = bild(w, zeilen.length);
    for (var y = 0; y < zeilen.length; y++) {
      if (zeilen[y].length !== w) throw new Error('HUD ' + name + ': Zeile ' + y + ' hat Länge ' + zeilen[y].length);
      for (var x = 0; x < w; x++) {
        var ch = zeilen[y].charAt(x), hex = HUD_PAL[ch];
        if (hex === undefined) throw new Error('HUD ' + name + ': unbekanntes Zeichen ' + ch);
        if (hex) im.d[y * w + x] = F(hex);
      }
    }
    return im;
  }

  // ===================================================================
  // Stil-Empfehlungen je Thema (Himmelsverlauf, Partikel, Ebenen-Oberkante
  // in Bildschirmpixeln bei 240 px Bildhöhe)
  // ===================================================================
  SJB.BACKDROP_STYLE = {
    wiese: { skyTop: '#4f9cf0', skyBottom: '#c4e6ff', particles: 'leaves', layerY: [64, 112, 176] },
    hoehle: { skyTop: '#040308', skyBottom: '#1a1430', particles: 'dust', layerY: [56, 112, 176] },
    himmel: { skyTop: '#62b2ff', skyBottom: '#e2f4ff', particles: 'none', layerY: [56, 112, 176] },
    wasser: { skyTop: '#3f8ae6', skyBottom: '#123c8a', particles: 'bubbles', layerY: [64, 112, 176] },
    burg: { skyTop: '#0c0610', skyBottom: '#3a1a2a', particles: 'embers', layerY: [64, 112, 176] },
    schnee: { skyTop: '#82bdf2', skyBottom: '#e4f4ff', particles: 'snow', layerY: [64, 112, 176] }
  };

  // ===================================================================
  // Atlas bauen
  // ===================================================================
  SJB.buildBackdrops = function () {
    var liste = [];
    function neu(name, im) { liste.push({ name: name, im: im }); }
    var maler = {
      wiese: [wiese1, wiese2, wiese3], hoehle: [hoehle1, hoehle2, hoehle3], himmel: [himmel1, himmel2, himmel3],
      wasser: [wasser1, wasser2, wasser3], burg: [burg1, burg2, burg3], schnee: [schnee1, schnee2, schnee3]
    };
    var themen = ['wiese', 'hoehle', 'himmel', 'wasser', 'burg', 'schnee'];
    for (var s = 0; s < 3; s++) for (var t = 0; t < themen.length; t++) neu('bg_' + themen[t] + '_' + (s + 1), maler[themen[t]][s]());
    for (var name in HUD) neu(name, hudBild(name, HUD[name]));

    // Packen: Ebenen (256 breit) untereinander links, HUD-Symbole als Regal rechts
    var breite = 512, i, y = 0, hx = B + 1, hy = 0, hRegal = 0;
    for (i = 0; i < liste.length; i++) {
      var e = liste[i];
      if (e.im.w === B) { e.x = 0; e.y = y; y += e.im.h + 1; continue; }
      if (hx + e.im.w > breite) { hx = B + 1; hy += hRegal + 1; hRegal = 0; }
      e.x = hx; e.y = hy; hx += e.im.w + 1;
      if (e.im.h > hRegal) hRegal = e.im.h;
    }
    var hoehe = Math.min(2048, Math.max(y - 1, hy + hRegal));
    var canvas = document.createElement('canvas');
    canvas.width = breite; canvas.height = hoehe;
    var ctx = canvas.getContext('2d');
    var bilddaten = ctx.createImageData(breite, hoehe), px = bilddaten.data;
    var px32 = new Uint32Array(px.buffer), kleinEndig = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
    var frames = {};
    for (i = 0; i < liste.length; i++) {
      var f = liste[i], im = f.im, d = im.d;
      frames[f.name] = { x: f.x, y: f.y, w: im.w, h: im.h };
      for (var yy = 0; yy < im.h; yy++) for (var xx = 0; xx < im.w; xx++) {
        var c = d[yy * im.w + xx];
        if (!c) continue;
        var o = (f.y + yy) * breite + f.x + xx;
        if (kleinEndig) px32[o] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255);
        else { px[o * 4] = (c >> 16) & 255; px[o * 4 + 1] = (c >> 8) & 255; px[o * 4 + 2] = c & 255; px[o * 4 + 3] = 255; }
      }
    }
    ctx.putImageData(bilddaten, 0, 0);
    return { canvas: canvas, frames: frames };
  };
})();
