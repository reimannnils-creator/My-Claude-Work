"""sheet6.py – Übersichtsblatt für SVG-Grafiken (Chromium über Playwright).

python3 -I tools/art/sheet6.py OUT.png cell_px cols [--dark] [--ref bild.png] datei1.svg datei2.svg …
Jede Zelle: Grafik auf Weiß (oder #131F24 mit --dark), Dateiname darunter.
"""
import sys, os, html, base64

def main():
    args = sys.argv[1:]
    out, cell, cols = args[0], int(args[1]), int(args[2])
    rest = args[3:]
    dark = '--dark' in rest
    rest = [a for a in rest if a != '--dark']
    refs = []
    while '--ref' in rest:
        i = rest.index('--ref')
        refs.append(rest[i + 1])
        del rest[i:i + 2]
    files = rest
    bg = '#131F24' if dark else '#FFFFFF'
    fg = '#52656D' if dark else '#AFAFAF'
    cells = []
    for r in refs:
        data = base64.b64encode(open(r, 'rb').read()).decode()
        cells.append(f'<div class=c><img src="data:image/png;base64,{data}" style="width:{cell}px;height:{cell}px;object-fit:contain"><span>REF {html.escape(os.path.basename(r))}</span></div>')
    for fn in files:
        svg = open(fn).read()
        data = base64.b64encode(svg.encode()).decode()
        cells.append(f'<div class=c><img src="data:image/svg+xml;base64,{data}" width={cell} height={cell}><span>{html.escape(os.path.basename(fn))}</span></div>')
    page = f'''<html><head><style>body{{margin:0;background:{bg};font:11px sans-serif;color:{fg}}}
.g{{display:grid;grid-template-columns:repeat({cols},{cell + 10}px);gap:6px;padding:8px}}
.c{{display:flex;flex-direction:column;align-items:center}} span{{margin-top:2px}}</style></head>
<body><div class=g>{''.join(cells)}</div></body></html>'''
    tmp = out + '.html'
    open(tmp, 'w').write(page)
    from playwright.sync_api import sync_playwright
    rows = (len(cells) + cols - 1) // cols
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': cols * (cell + 16) + 20, 'height': rows * (cell + 24) + 20})
        pg.goto('file://' + os.path.abspath(tmp))
        pg.wait_for_timeout(300)
        pg.screenshot(path=out, full_page=True)
        b.close()
    os.remove(tmp)
    print('ok', out)

if __name__ == '__main__':
    main()
