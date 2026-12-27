// Tokenizer, gleich wie svgki/text.py
(function (G) {
  const BUCH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const GROSS = /(?<![A-Za-zÄÖÜäöüß0-9])(?:[A-Z][A-Z0-9]{0,11})(?![a-zäöüßA-ZÄÖÜ0-9])/g;
  const TEIL = /[a-zäöüß]+|[0-9]|[^\sa-zäöüß0-9]/gu;
  class Text {
    constructor(stuecke) { this.st = stuecke; this.erst = 40; this.id = new Map(stuecke.map((p, i) => [p, 40 + i])); this.n = 40 + stuecke.length; }
    wort(w) {
      const c = Array.from(w), o = []; let i = 0;
      while (i < c.length) {
        let ok = false;
        for (let j = Math.min(c.length, i + 16); j > i; j--) { const id = this.id.get(c.slice(i, j).join('')); if (id !== undefined) { o.push(id); i = j; ok = true; break; } }
        if (!ok) i++;
      }
      return o;
    }
    klein(t) {
      const o = [];
      for (const w of t.toLowerCase().replace(/[_…]/g, ' ').split(/\s+/)) {
        if (!w) continue;
        (w.match(TEIL) || []).forEach((x, k) => o.push(...this.wort((k === 0 ? '▁' : '') + x)));
      }
      return o;
    }
    kodiere(t) {
      let o = [], p = 0;
      for (const m of t.matchAll(GROSS)) {
        const a = m[0];
        if (a.length === 1 && 'AI'.includes(a) && !/(letter|letters|buchstaben?|and|und|,)\s*$/.test(t.slice(0, m.index).toLowerCase()) && t.length > 1) continue;
        o.push(...this.klein(t.slice(p, m.index)), ...Array.from(a, c => 4 + BUCH.indexOf(c))); p = m.index + a.length;
      }
      o.push(...this.klein(t.slice(p)));
      return o;
    }
    dekodiere(ids) {
      let o = '', vor = false;
      for (const i of ids) {
        if (i < 4) continue;
        if (i < this.erst) { o += (vor ? '' : ' ') + BUCH[i - 4]; vor = true; }
        else { o += this.st[i - this.erst].replaceAll('▁', ' '); vor = false; }
      }
      return o.replace(/ +/g, ' ').replace(/\s+([,.])/g, '$1').trim();
    }
  }
  G.Text = Text;
})(globalThis);
