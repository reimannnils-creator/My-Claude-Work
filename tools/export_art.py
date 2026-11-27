#!/usr/bin/env python3
"""Exportiert alle Grafiken des HTML-Prototyps als eigenständige SVG-Dateien mit AUFGELÖSTEN CSS-Stilen
(Füllung, Kontur, Deckkraft stehen als Attribute, Verläufe sind eingebettet). Grundlage für den SVG-Renderer der Swift-App.
Aufruf: python3 -I tools/export_art.py /pfad/zu/index.html BetterVok/Resources/Art"""
import sys, json, os
from playwright.sync_api import sync_playwright
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
JS = r"""
(spec) => {
  const SENT = 'rgb(1, 2, 3)';
  const PROPS = ['fill','stroke','stroke-width','opacity','fill-opacity','stroke-opacity','stroke-linecap','stroke-linejoin','fill-rule','stroke-dasharray','mix-blend-mode'];
  const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-9999px;top:0;color:' + SENT; document.body.appendChild(host);
  const gd = document.getElementById('gdefs');
  const results = {};
  for (const [name, html, mood] of spec) {
    host.innerHTML = html; const svg = host.querySelector('svg'); if (!svg) { results[name] = null; continue; }
    if (mood) svg.setAttribute('class', (svg.getAttribute('class') || '').split(' ')[0] + ' ' + mood);
    const used = new Set();
    const all = [svg, ...svg.querySelectorAll('*')];
    // Sichtbarkeit zuerst bestimmen (display:none-Teile fliegen raus), dann Attribute schreiben
    const drop = []; for (const el of all) { if (el === svg) continue; if (getComputedStyle(el).display === 'none') drop.push(el); }
    const vals = new Map();
    for (const el of all) { if (drop.some(d => d === el || d.contains(el))) continue; const cs = getComputedStyle(el), o = {};
      for (const p of PROPS) o[p] = cs.getPropertyValue(p); o.transform = cs.getPropertyValue('transform'); o.origin = cs.getPropertyValue('transform-origin'); vals.set(el, o); }
    for (const d of drop) d.remove();
    for (const [el, o] of vals) {
      if (el !== svg && !['svg','defs','linearGradient','radialGradient','stop','clipPath'].includes(el.tagName)) {
        for (const p of PROPS) { let v = o[p]; if (v === undefined || v === '') continue; v = v.replace(SENT, 'currentColor');
          const known = /^(path|circle|rect|ellipse|line|polyline|polygon|g)$/.test(el.tagName); if (!known) continue;
          el.setAttribute(p, v.replace(/url\("(#[^"]+)"\)/, 'url($1)')); }
        if (o.transform && o.transform !== 'none') { el.setAttribute('data-css-transform', o.transform); el.setAttribute('data-origin', o.origin); }
      }
      for (const a of ['fill','stroke','clip-path','mask','filter']) { const v = el.getAttribute(a) || ''; const m = v.match(/url\(#([^)]+)\)/); if (m) used.add(m[1]); }
    }
    svg.querySelectorAll('[style]').forEach(e => e.removeAttribute('style'));
    // Verläufe/Clips einbetten (auch solche, die selbst auf andere verweisen: eine Runde reicht hier)
    let defs = svg.querySelector('defs') || document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    for (const id of used) { const e = gd && gd.querySelector('#' + CSS.escape(id)); if (e && !svg.querySelector('defs #' + CSS.escape(id))) defs.appendChild(e.cloneNode(true)); }
    if (defs.childNodes.length && !defs.parentNode) svg.insertBefore(defs, svg.firstChild);
    svg.removeAttribute('aria-hidden'); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.removeAttribute('width'); svg.removeAttribute('height');
    results[name] = { svg: svg.outerHTML, vb: svg.getAttribute('viewBox') };
  }
  return results;
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 800, 'height': 900}); pg.goto('file://' + os.path.abspath(src)); pg.wait_for_timeout(400)
    names = pg.evaluate("({il:Object.keys(IL), ic:Object.keys(IC), te:TE.length, av:AV.length, ch:Object.keys(CHEST)})")
    spec = []
    for m in ['idle', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'blink']:
        spec.append((f'piks-{m}', f'piks("{m}",96)'.join(['', '']), m))
    # Ausdrücke im Seitenkontext auswerten: erst die HTML-Strings bauen
    exprs = {}
    for m in ['idle', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'blink']:
        exprs[f'piks-{m}'] = (f'piks("{m}",96)', m)
        exprs[f'flitz-{m}'] = (f'flitz("{m}",96)', m)
    for r in names['ch']: exprs[f'chest-{r}'] = (f'chestSvg("{r}")', None)
    exprs['flame'] = ('`<svg viewBox="0 0 100 120">${FLAME_G()}</svg>`', None)
    exprs['bolt'] = ('boltSvg()', None); exprs['acorn'] = ('acornSvg()', None); exprs['spark'] = ('sparkSvg()', None)
    for k in names['il']: exprs[f'il-{k}'] = (f'il("{k}")', None)
    for k in names['ic']: exprs[f'ic-{k}'] = (f'ic("{k}")', None)
    for i in range(names['te']): exprs[f'tier-{i}'] = (f'tierIc({i})', None)
    for i in range(names['av']): exprs[f'avatar-{i}'] = (f'avIc({i})', None)
    items = pg.evaluate("(ex) => Object.entries(ex).map(([n,[e,m]]) => [n, eval(e), m])", exprs)
    res = pg.evaluate(JS, items)
    b.close()
idx = {}
for n, r in res.items():
    if not r: print('leer:', n); continue
    open(os.path.join(out, n + '.svg'), 'w').write(r['svg']); idx[n] = r['vb']
json.dump(idx, open(os.path.join(out, 'art_index.json'), 'w'), indent=0)
print(len(idx), 'SVGs', sum(len(open(os.path.join(out, n + '.svg')).read()) for n in idx) // 1024, 'KB')
