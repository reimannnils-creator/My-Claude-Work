"""Buchstaben und Ziffern aus offenen Schriften (OFL/Apache) als SVG-Zeilen."""
import glob, json, os, re, sys, multiprocessing as mp
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
D = sys.argv[1]; RAUS = re.compile('barcode|redacted|^flow-|icon|symbol|emoji|guides|blank|notdef|dingbat|braille|musi[ck]|linefont|wavefont|yarndings|datatype|kode|noto-(sans|serif)-(?!$|latin)')
def go(f):
    n = os.path.basename(f); m = re.match(r'(.+)-latin-(400|700)-normal', n)
    if not m or RAUS.search(m[1]): return []
    fett = m[2] == '700'; hat700 = os.path.exists(f.replace('-400-', '-700-'))
    ch = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' + ('' if hat700 and not fett else 'abcdefghijklmnopqrstuvwxyz&?!')
    try: t = TTFont(f, lazy=True); cm = t.getBestCmap(); gs = t.getGlyphSet()
    except Exception: return []
    o = []
    for c in ch:
        g = cm.get(ord(c))
        if not g: continue
        try:
            b = BoundsPen(gs); gs[g].draw(b)
            if not b.bounds: continue
            p = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); gs[g].draw(p); x0, y0, x1, y1 = b.bounds; s = 212 / max(x1 - x0, y1 - y0)
            o.append(json.dumps({'id': f'{m[1]}:{c}', 'f': m[1], 'fett': fett, 'svg': f'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><g transform="matrix({s:.5f} 0 0 {-s:.5f} {120 - s * (x0 + x1) / 2:.3f} {120 + s * (y0 + y1) / 2:.3f})"><path fill="#010203" d="{p.getCommands()}"/></g></svg>'}))
        except Exception: pass
    return o
with mp.Pool(4) as p:
    for r in p.imap_unordered(go, sorted(glob.glob(D + '/*.woff2')), 8):
        for l in r: print(l)
