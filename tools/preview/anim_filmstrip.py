"""anim_filmstrip.py – Einzelbilder einer Vorschau-Animation zu festen Zeitpunkten (Prüfwerkzeug).
Aufruf: python3 -I tools/preview/anim_filmstrip.py OUT.png KIND t1 t2 … [--size 300] [--kw tone=red]
Hält alle CSS-Animationen an und setzt sie auf die Zeit t (Web Animations API), dann Bildschirmfoto je Zeitpunkt.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anim_previews import preview
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw


def main():
    a = sys.argv[1:]
    out, kind = a[0], a[1]
    size, kw, times = 300, {}, []
    i = 2
    while i < len(a):
        if a[i] == '--size':
            size = int(a[i + 1]); i += 2
        elif a[i] == '--kw':
            k, v = a[i + 1].split('='); kw[k] = v; i += 2
        else:
            times.append(float(a[i])); i += 1
    svg, css = preview(kind, 0, 0, size, **kw)
    doc = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}" '
           f'font-family="sans-serif"><style>{css}</style><rect width="{size}" height="{size}" fill="#F7F7F7"/>{svg}</svg>')
    path = '/tmp/_strip.svg'
    open(path, 'w').write(doc)
    frames = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': size, 'height': size})
        pg.goto('file://' + path)
        pg.wait_for_timeout(300)
        for t in times:
            pg.evaluate(f'document.getAnimations().forEach(a => {{ a.pause(); a.currentTime = {t * 1000}; }})')
            pg.wait_for_timeout(60)
            f = f'/tmp/_f{len(frames)}.png'
            pg.screenshot(path=f, animations='allow')
            frames.append((t, f))
        b.close()
    W = Image.new('RGB', (size * len(frames), size + 26), 'white')
    d = ImageDraw.Draw(W)
    for k, (t, f) in enumerate(frames):
        W.paste(Image.open(f), (k * size, 0))
        d.text((k * size + 8, size + 6), f't = {t:.2f} s', fill=(80, 80, 80))
    W.save(out)
    print('ok', out, len(frames), 'Bilder')


if __name__ == '__main__':
    main()
