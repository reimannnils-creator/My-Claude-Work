// Web Worker: haelt ein Modell und rechnet, ohne die Seite zu blockieren
let modell = null, halt = false, kette = Promise.resolve();
onmessage = e => {
  const d = e.data;
  if (d.typ === 'stopp') { halt = true; return; }
  kette = kette.then(() => tu(d));   // nacheinander: die Engine haelt nur ein Bild auf einmal
};
async function tu(d) {
  try {
    if (d.typ === 'laden') {
      modell = null; modell = await Modell.lade(d.wasm, d.puffer);
      postMessage({ typ: 'geladen', art: modell.art, param: modell.param });
    } else if (d.typ === 'zeichne') {
      halt = false;
      for (let i = 0; i < d.anzahl && !halt; i++) {
        const svg = t => SvgKi.toSvg(t, modell.pal);
        const r = await modell.zeichne(d.prompt, { stil: d.stil || SvgKi.stilAusText(d.prompt), temp: d.temp, seed: d.seed + i, stopp: () => halt, onStand: t => postMessage({ typ: 'stand', i, svg: svg(t) }) });
        postMessage({ typ: 'fertig', i, svg: svg(r.tokens), sicherheit: r.sicherheit, tokens: r.tokens.length, fertig: r.fertig });
      }
      postMessage({ typ: 'ende' });
    } else if (d.typ === 'beschreibe') {
      postMessage({ typ: 'text', nr: d.nr, ...await modell.beschreibe(d.bild, d.sprache) });
    } else if (d.typ === 'passt') {
      postMessage({ typ: 'passt', i: d.i, lauf: d.lauf, ...await modell.passung(d.bild, d.prompt) });
    }
  } catch (x) { postMessage({ typ: 'fehler', text: String(x.message || x) }); }
}
