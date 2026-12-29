// Laedt Gewichte (.bin) in die WASM-Engine; alphart zeichnet, visot beschreibt.
(function (G) {
  const START = { en: 3, de: 1 }, TRENNER = 2, ENDE = 1, MAXP = { alphart: 800, visot: 128 }, STRAHLEN = 4;
  const pause = () => new Promise(r => setTimeout(r));
  const zufall = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function logSoftmax(l) {
    let m = -Infinity; for (const v of l) if (v > m) m = v;
    let s = 0; for (const v of l) s += Math.exp(v - m);
    const z = m + Math.log(s); return Float64Array.from(l, v => v - z);
  }
  // Woerter eines Auftrags, die kein Motiv sein koennen (fuer die Nachauswahl durch visot)
  const FUELL = new Set(('ein eine einen einem einer eines der die das den dem des mit und oder im in am an auf von vom zu zum zur bei für ohne als wie aus über unter ' +
    'a an the of with and or on at for to from by is as logo icon app symbol bild zeichnung skizze clipart emblem design stil style simple einfach einfache einfaches ' +
    'rund runde runder rundes round bunt bunte bunter colorful klein kleine kleiner groß große großer small big flat').split(' '));
  // Farbwunsch -> Test auf (Farbton 0..360, Saettigung, Helligkeit); direkt an den Pixeln gemessen
  const FARBEN = [
    ['rot|red', (h, s, v) => (h < 14 || h >= 345) && s > 0.5 && v > 0.3], ['orange', (h, s, v) => h >= 14 && h < 40 && s > 0.5 && v > 0.65],
    ['braun|brown', (h, s, v) => h >= 10 && h < 42 && s > 0.35 && v > 0.2 && v <= 0.65], ['gelb|yellow|gold|golden', (h, s, v) => h >= 40 && h < 68 && s > 0.45 && v > 0.6],
    ['grün|green', (h, s, v) => h >= 68 && h < 165 && s > 0.3 && v > 0.2], ['türkis|turquoise|teal|cyan', (h, s, v) => h >= 165 && h < 195 && s > 0.3 && v > 0.3],
    ['blau|blue', (h, s, v) => h >= 195 && h < 258 && s > 0.3 && v > 0.2], ['lila|violett|purple|violet', (h, s, v) => h >= 258 && h < 300 && s > 0.25 && v > 0.2],
    ['pink|rosa|magenta', (h, s, v) => h >= 300 && h < 355 && s > 0.2 && v > 0.6], ['schwarz|black', (h, s, v) => v < 0.22], ['grau|gray|grey', (h, s, v) => s < 0.15 && v > 0.3 && v < 0.8]
  ].map(([w, t]) => [new RegExp('^(' + w + ')(e|er|es|en|em)?$', 'u'), t]);
  // Anteil der gewuenschten Farbe an allem, was nicht weiss ist (bild: 3x128x128 in [-1,1])
  function farbtreue(bild, tests) {
    const n = bild.length / 3, treffer = tests.map(() => 0); let voll = 0;
    for (let i = 0; i < n; i++) {
      const r = (bild[i] + 1) / 2, g = (bild[n + i] + 1) / 2, b = (bild[2 * n + i] + 1) / 2, v = Math.max(r, g, b), d = v - Math.min(r, g, b);
      if (v > 0.94 && d < 0.06) continue;
      voll++;
      const h = !d ? 0 : 60 * (v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4), s = v ? d / v : 0;
      tests.forEach((t, k) => { if (t(h, s, v)) treffer[k]++; });
    }
    return tests.length ? treffer.reduce((a, x) => a + Math.min(1, x / Math.max(1, voll) / 0.25), 0) / tests.length : 0;
  }
  class Modell {
    static async lade(wasm, puffer) {
      const kopfLen = new DataView(puffer).getUint32(4, true);
      if (new TextDecoder().decode(new Uint8Array(puffer, 0, 4)) !== 'SVGM') throw new Error('keine Gewichtsdatei (.bin)');
      const h = JSON.parse(new TextDecoder().decode(new Uint8Array(puffer, 8, kopfLen)));
      const m = new Modell(); m.k = h.konfig; m.art = h.konfig.art; m.pal = h.palette; m.tx = new G.Text(h.text);
      m.w = (await WebAssembly.instantiate(wasm, {})).instance.exports;
      const basis = 8 + kopfLen, lege = (o, n) => { const p = m.w.alloc(n) >>> 0; if (!p) throw new Error('zu wenig Speicher'); new Uint8Array(m.w.memory.buffer, p, n).set(new Uint8Array(puffer, basis + o, n)); return p; };
      m.param = 0;
      for (const [name, t] of Object.entries(h.t)) {
        const teile = name.split('.');
        m.param += t.t === 'i8' ? t.r * t.c : t.n;
        const gruppe = { b: 0, enc: 1, dec: 2 }[teile[0]];
        if (t.t === 'i8') {
          const w = lege(t.o, t.r * t.c), s = lege(t.s, 4 * t.r);
          if (gruppe !== undefined) { const f = { 'a.q': 0, 'a.kv': 1, 'a.o': 2, 'w1': 3, 'w2': 4, 'c.q': 5, 'c.kv': 6, 'c.o': 7 }[teile.slice(2, -1).join('.')]; m.w.set_mat(gruppe, +teile[1], f, w, s, t.r, t.c); }
          else m.w.set_mat(3, 0, name === 'e.weight' ? 0 : 1 + +teile[1] / 2, w, s, t.r, t.c);
        } else {
          const p = lege(t.o, 4 * t.n);
          if (gruppe !== undefined) m.w.set_vec(gruppe, +teile[1], { n1: 0, n2: 1, n3: 2 }[teile[2]], p);
          else m.w.set_vec(3, 0, { 'slot.weight': 0, 'pos': 1, 'n.g': 2, 'en.g': 3, 'st.0.bias': 4, 'st.2.bias': 5, 'st.4.bias': 6 }[name], p);
        }
      }
      const k = m.k, b = m.art === 'visot';
      m.kopfd = k.dim / k.koepfe; m.maxp = MAXP[m.art]; m.nlog = b ? k.text : G.SvgKi.TXT0;
      m.log = m.w.aufbau(b ? 1 : 0, k.dim, k.koepfe, k.ff, b ? k.dec : k.schichten, b ? k.enc : 0, m.nlog, m.maxp, b ? 2 * STRAHLEN : 2) >>> 0;
      const c = new Float32Array(m.w.memory.buffer, m.w.cos_tab() >>> 0, m.maxp * m.kopfd / 2), s = new Float32Array(m.w.memory.buffer, m.w.sin_tab() >>> 0, c.length);
      for (let p = 0; p < m.maxp; p++) for (let i = 0; i < m.kopfd / 2; i++) { const a = p * Math.pow(10000, -2 * i / m.kopfd); c[p * m.kopfd / 2 + i] = Math.cos(a); s[p * m.kopfd / 2 + i] = Math.sin(a); }
      return m;
    }
    logits() { return new Float32Array(this.w.memory.buffer, this.log, this.nlog); }

    kopf(prompt, stil, leer) {
      const S = G.SvgKi; let t = leer ? [] : this.tx.kodiere(prompt).slice(0, 60).map(i => S.TXT0 + i);
      if (!t.length) t = [S.TXT0 + 3];
      return [S.BOS, ...(stil ? [S.STILE[stil]] : []), ...t, S.SVGT];
    }
    // liefert {tokens, sicherheit, fertig}; onStand(tokens) zwischendurch
    async zeichne(prompt, { stil = null, temp = 0.75, topP = 0.92, cfg = 2.0, maxlen = 700, seed = 0, onStand = null, stopp = () => false } = {}) {
      const S = G.SvgKi, rnd = zufall(seed + 1), z = new S.Zustand(this.pal.length), maske = new Uint8Array(S.TXT0), aus = [];
      const folgen = [this.kopf(prompt, stil, false)]; if (cfg !== 1) folgen.push(this.kopf(prompt, stil, true));
      const pos = [], letzte = [];
      folgen.forEach((f, c) => {
        f.forEach((tok, i) => { this.w.schritt_a(tok, i === f.length - 1 ? S.S_CMD : 0, i, c); if (i === f.length - 1) letzte[c] = Float32Array.from(this.logits()); });
        pos[c] = f.length;
      });
      let lp = 0, fertig = false;
      for (let n = 0; n < maxlen && !stopp(); n++) {
        const a = logSoftmax(letzte[0]), b = folgen.length > 1 ? logSoftmax(letzte[1]) : null;
        z.maske(maske);
        const kand = []; let max = -Infinity;
        for (let i = 0; i < S.TXT0; i++) if (maske[i]) { const v = (b ? b[i] + cfg * (a[i] - b[i]) : a[i]) / temp; kand.push([v, i]); if (v > max) max = v; }
        let summe = 0; for (const x of kand) { x[0] = Math.exp(x[0] - max); summe += x[0]; }
        kand.sort((x, y) => y[0] - x[0]);
        let kum = 0, ges = 0, anz = 0; while (anz < kand.length && kum / summe <= topP) { kum += kand[anz][0]; anz++; }
        let r = rnd() * kum, tok = kand[anz - 1][1]; for (let i = 0; i < anz; i++) { ges += kand[i][0]; if (ges >= r) { tok = kand[i][1]; break; } }
        lp += a[tok];
        if (tok === S.EOS) { fertig = true; break; }
        aus.push(tok); z.schritt(tok);
        for (let c = 0; c < folgen.length; c++) { this.w.schritt_a(tok, z.slot, pos[c]++, c); letzte[c] = Float32Array.from(this.logits()); }
        if (n % 12 === 11) { if (onStand) onStand(aus); await pause(); }
      }
      return { tokens: aus, sicherheit: Math.exp(lp / (aus.length + 1)), fertig };
    }

    kodiere(bild) {
      const p = this.bildPtr || (this.bildPtr = this.w.alloc(bild.length * 4) >>> 0);
      new Float32Array(this.w.memory.buffer, p, bild.length).set(bild);
      this.w.kodiere_bild(p);
    }
    // mittlere log-Wahrscheinlichkeit der Tokens t[ab..] zum gerade kodierten Bild (visot)
    mittel(t, ab) {
      let s = 0;
      for (let n = 0; n < t.length - 1; n++) { this.w.schritt_b(t[n], n, 0); if (n + 1 >= ab) s += logSoftmax(this.logits())[t[n + 1]]; }
      return s / (t.length - ab);
    }
    // Wie gut passt das Bild zum Auftrag? Wie viel eher nennt visot das Motivwort als bei einem weissen Bild, plus Farbtreue.
    async passung(bild, prompt) {
      if (this.auftrag !== prompt) {
        const alle = prompt.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1);
        this.farbTests = FARBEN.filter(([r]) => alle.some(w => r.test(w))).map(f => f[1]);
        const woerter = [...new Set(alle.filter(w => !FUELL.has(w) && !FARBEN.some(([r]) => r.test(w))))].slice(0, 4);
        this.kodiere(new Float32Array(bild.length).fill(1)); await pause();
        this.folgen = [];
        for (const w of woerter) {   // je Wort die Sprache, die ohne Bild wahrscheinlicher ist
          const zwei = ['en', 'de'].map(sp => ({ t: [START[sp], ...this.tx.kodiere(w).slice(0, 14), TRENNER] })).filter(f => f.t.length > 2);
          for (const f of zwei) f.leer = this.mittel(f.t, 1);
          if (zwei.length) this.folgen.push(zwei.reduce((a, b) => b.leer > a.leer ? b : a));
        }
        this.auftrag = prompt;
      }
      this.kodiere(bild); await pause();
      const motiv = this.folgen.length ? Math.max(...this.folgen.map(f => this.mittel(f.t, 1) - f.leer)) : 0;
      let t = [START.de], erkannt = [];   // was sieht visot? (gierig bis zum Trenner)
      for (let n = 0; n < 16; n++) {
        this.w.schritt_b(t[n], n, 0); const l = this.logits(); let m = 0; for (let i = 1; i < l.length; i++) if (l[i] > l[m]) m = i;
        if (m === TRENNER || m === ENDE) break; t.push(m); erkannt.push(m);
      }
      return { punkte: motiv + 1.5 * farbtreue(bild, this.farbTests), erkannt: this.tx.dekodiere(erkannt) };
    }

    // bild: Float32Array 3x128x128 in [-1,1]
    async beschreibe(bild, sprache = 'en', breite = STRAHLEN, maxlen = 110) {
      this.kodiere(bild); await pause();
      const wert = s => s.lp / Math.pow(s.t.length, 0.7);
      let S = [{ t: [START[sprache]], lp: 0, haupt: null, c: 0 }], fertig = [];
      for (let n = 0; n < maxlen; n++) {
        const N = [];
        for (const s of S) {
          this.w.schritt_b(s.t[s.t.length - 1], n, s.c);
          const l = logSoftmax(this.logits());
          const top = [];
          for (let i = 0; i < l.length; i++) if (top.length < breite || l[i] > top[top.length - 1][0]) { let j = top.length; while (j > 0 && top[j - 1][0] < l[i]) j--; top.splice(j, 0, [l[i], i]); if (top.length > breite) top.pop(); }
          for (const [v, c] of top) N.push({ t: [...s.t, c], lp: s.lp + v, haupt: c === TRENNER && s.haupt === null ? s.lp + v : s.haupt, c: s.c });
        }
        N.sort((x, y) => wert(y) - wert(x));
        S = [];
        for (const x of N) { (x.t[x.t.length - 1] === ENDE ? fertig : S).push(x); if (S.length >= breite) break; }
        if (fertig.length >= breite || !S.length) break;
        const satz = n % 2 ? 0 : STRAHLEN;   // abwechselnd zwei Saetze von Zwischenspeichern
        S.forEach((x, j) => { this.w.kopiere(x.c, satz + j, n + 1); x.c = satz + j; });
        await pause();
      }
      const s = (fertig.length ? fertig : S).reduce((x, y) => wert(y) > wert(x) ? y : x);
      let t = s.t.slice(1); if (t[t.length - 1] === ENDE) t.pop();
      let q = t.indexOf(TRENNER); if (q < 0) q = t.length;
      return { main_object: this.tx.dekodiere(t.slice(0, q)), details: this.tx.dekodiere(t.slice(q + 1)), sicherheit: Math.exp(s.haupt === null ? s.lp : s.haupt) };
    }
  }
  G.Modell = Modell;
})(globalThis);
