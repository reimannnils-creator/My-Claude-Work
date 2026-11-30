"""art_overview.py – Übersicht ALLER Grafiken aus BetterVok/Resources/Art, nach Gruppen, mit Dateinamen.
Aufruf: python3 -I tools/preview/art_overview.py OUT_ALLE.png OUT_BELOHNUNG.png
Einfarbige Symbole (gl-*, ic-*, currentColor) werden auf farbiger Fläche gezeigt, damit man sie sieht.
"""
import sys, os, base64, re

ART = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Resources', 'Art'))
FONT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Resources', 'Fonts', 'MPLUSRounded1c-ExtraBold.ttf'))
MOODS = ['idle', 'blink', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'sticker', 'statue']
ANIMALS = ['piks', 'flitz', 'char-baer', 'char-fuchs', 'char-nuss', 'char-bruno', 'char-otti', 'char-rocco', 'char-tilda', 'char-hoppel']

# Belohnungen und Fortschritt (Serie & Co.)
REWARD_GROUPS = [
    ('Serie (Flammen)', ['flame', 'flame-red', 'flame-magic', 'flame-off', 'flame-frost', 'il-flame', 'il-flame-red', 'il-flame-magic', 'il-freeze']),
    ('Truhen', ['chest-wald', 'chest-selten', 'chest-episch', 'chest-mega', 'il-chest']),
    ('XP und Münzen', ['xp', 'il-xp', 'il-coin-15', 'il-coin-2', 'il-coin-3', 'il-coin-5', 'acorn', 'il-acorn']),
    ('Lichtstrahl (XP-Booster)', ['il-flask-10', 'il-flask-15', 'il-jar', 'il-boost', 'bolt', 'il-bolt']),
    ('Liga', ['tier-0', 'tier-1', 'tier-2', 'tier-3', 'tier-4', 'tier-5', 'tier-6', 'il-cup', 'il-crown']),
    ('Währung, Herzen, Aufgaben, Funkeln', ['il-mushroom', 'il-heart', 'il-target', 'il-star', 'il-sparkle', 'spark', 'il-trophy' if os.path.exists(os.path.join(ART, 'il-trophy.svg')) else 'gl-trophy', 'il-timer', 'il-calendar']),
]


def svg_img(name, size, mono=False):
    s = open(os.path.join(ART, name + '.svg')).read()
    if mono:
        s = s.replace('currentColor', '#FFFFFF')
    d = base64.b64encode(s.encode()).decode()
    return f'<img src="data:image/svg+xml;base64,{d}" style="width:{size}px;height:{size}px;object-fit:contain">'


def cell(name, size=96):
    mono = name.startswith('gl-') or name.startswith('ic-') or 'currentColor' in open(os.path.join(ART, name + '.svg')).read()
    bg = 'background:#1CB0F6;border-radius:16px;' if mono else ''
    return (f'<div class=c><div class=i style="width:{size + 12}px;height:{size + 12}px;{bg}">{svg_img(name, size, mono)}</div>'
            f'<span>{name}</span></div>')


def page(sections, title, note):
    css = f'''@font-face{{font-family:MP;src:url('file://{FONT}')}}
body{{margin:0;padding:30px;background:#fff;font-family:MP;color:#4B4B4B}}
h1{{font-size:30px;margin:0 0 4px}} .n{{font:15px sans-serif;color:#777;margin-bottom:20px}}
h2{{font-size:17px;color:#9D9D9D;letter-spacing:.8px;text-transform:uppercase;margin:26px 0 10px;border-bottom:2px solid #E5E5E5;padding-bottom:6px}}
.g{{display:flex;flex-wrap:wrap;gap:12px}} .c{{display:flex;flex-direction:column;align-items:center;width:118px}}
.i{{display:flex;align-items:center;justify-content:center}} span{{font:11px sans-serif;color:#777;margin-top:3px;text-align:center;word-break:break-all}}'''
    body = ''.join(f'<h2>{t}</h2><div class=g>{"".join(cell(n, sz) for n in names)}</div>' for t, names, sz in sections)
    return f'<html><head><meta charset=utf-8><style>{css}</style></head><body><h1>{title}</h1><div class=n>{note}</div>{body}</body></html>'


def render(html, out, width=1360):
    tmp = out + '.html'
    open(tmp, 'w').write(html)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': width, 'height': 900})
        pg.goto('file://' + tmp)
        pg.wait_for_timeout(500)
        pg.screenshot(path=out, full_page=True)
        b.close()
    os.remove(tmp)


def main():
    out_all, out_reward = sys.argv[1], sys.argv[2]
    names = sorted(f[:-4] for f in os.listdir(ART) if f.endswith('.svg'))
    used = set()
    sections = []
    for a in ANIMALS:
        grp = [f'{a}-{m}' for m in MOODS if f'{a}-{m}' in names]
        used |= set(grp)
        sections.append((f'Figur {a.replace("char-", "")} (8 Stimmungen, Sticker, Statue)', grp, 96))
    extra = [n for n in ['piks-face'] + [f'avatar-{i}' for i in range(11)] if n in names]
    used |= set(extra)
    sections.append(('Piks-Gesicht und Avatare', extra, 96))
    for prefix, title, sz in (('chest-', 'Truhen', 110), ('flame', 'Flammen', 110), ('tier-', 'Liga-Abzeichen', 96),
                              ('il-', 'Farbige Symbole (il-*)', 84), ('gl-', 'Weiße Knoten-Symbole (gl-*, auf Blau gezeigt)', 64),
                              ('ic-', 'Linien-Symbole (ic-*, auf Blau gezeigt)', 64)):
        grp = [n for n in names if n.startswith(prefix) and n not in used]
        used |= set(grp)
        sections.append((title, grp, sz))
    rest = [n for n in names if n not in used]
    sections.append(('Einzeldateien', rest, 96))
    total = len(names)
    render(page(sections, f'better/vok – alle {total} Grafiken', 'Alle SVG-Dateien aus BetterVok/Resources/Art, eigene Zeichnungen (per Code erzeugt).'), out_all)
    rs = [(t, [n for n in grp if n in names], 110) for t, grp in REWARD_GROUPS]
    cnt = sum(len(g) for _, g, _ in rs)
    render(page(rs, f'better/vok – Serie, Truhen, XP & Co. ({cnt} Grafiken)', 'Alle Grafiken für Belohnung und Fortschritt.'), out_reward, width=1100)
    print('ok', total, cnt)


if __name__ == '__main__':
    main()
