"""sheet9.py – SVG-Dateien als Raster in ein PNG (Chrome). Aufruf: python3 -I tools/art/sheet9.py OUT.png ZELLE SPALTEN datei.svg …  [--bg #EEF]"""
import sys, os, base64
from playwright.sync_api import sync_playwright


def sheet(out, cell, cols, files, bg='#F7F7F7', labels=True, aspect=1.0):
    h = int(cell * aspect)
    cells = ''
    for f in files:
        b = base64.b64encode(open(f, 'rb').read()).decode()
        lab = f'<div class=l>{os.path.basename(f)[:-4]}</div>' if labels else ''
        cells += f'<div class=c><img src="data:image/svg+xml;base64,{b}" width={cell} height={h}>{lab}</div>'
    rows = (len(files) + cols - 1) // cols
    html = (f'<html><body style="margin:0;background:{bg}"><div style="display:grid;grid-template-columns:repeat({cols},{cell}px)">{cells}</div>'
            f'<style>.c{{position:relative}} .l{{position:absolute;left:4px;bottom:2px;font:10px sans-serif;color:#777}} img{{display:block}}</style></body></html>')
    open('/tmp/_sheet9.html', 'w').write(html)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': cell * cols, 'height': h * rows})
        pg.goto('file:///tmp/_sheet9.html')
        pg.wait_for_timeout(200)
        pg.screenshot(path=out)
        b.close()


if __name__ == '__main__':
    a = sys.argv[1:]
    bg, aspect = '#F7F7F7', 1.0
    if '--bg' in a:
        i = a.index('--bg'); bg = a[i + 1]; del a[i:i + 2]
    if '--aspect' in a:
        i = a.index('--aspect'); aspect = float(a[i + 1]); del a[i:i + 2]
    sheet(a[0], int(a[1]), int(a[2]), a[3:], bg, aspect=aspect)
    print('ok', a[0])
