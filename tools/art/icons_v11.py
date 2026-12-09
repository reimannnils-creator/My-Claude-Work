#!/usr/bin/env python3
"""icons_v11.py - App-Symbole für Supervok, Maxvok und die Flammen-Symbole (Serie 30, 100, 200, 365) sowie
Widget-Bilder (Flammen, Begleiter-Tiere). Alles aus den vorhandenen Vektoren der App (Resources/Art),
flach, ohne Umrisse. Gerendert mit Chromium (Playwright), kein KI-Bildmodell.

Aufruf (aus dem Repo-Ordner):
    python3 -I tools/art/icons_v11.py icons      # 6 Symbole + 7 Vorschaubilder + Quell-SVGs
    python3 -I tools/art/icons_v11.py widgets    # Bilder für die Widgets
    python3 -I tools/art/icons_v11.py sheet OUT.png   # Übersichtsblatt der 7 Symbole
Eigene Zahlen stehen oben im Skript.
"""
import sys, os, re, math, json, shutil, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ART = os.path.join(ROOT, 'BetterVok', 'Resources', 'Art')
CAT = os.path.join(ROOT, 'BetterVok', 'Resources', 'Assets.xcassets')
WCAT = os.path.join(ROOT, 'BetterVok', 'Widgets', 'Assets.xcassets')
FONT = os.path.join(ROOT, 'BetterVok', 'Resources', 'Fonts', 'Fredoka-Bold.ttf')
SRC_OUT = os.path.join(ROOT, 'tools', 'art', 'icons_v11')
S = 1024


# ----------------------------------------------------------------------------------------------------------------
# Hilfen
# ----------------------------------------------------------------------------------------------------------------
def read(name):
    return open(os.path.join(ART, name), encoding='utf-8').read()


def inner(svg):
    """Inhalt einer SVG ohne das äußere <svg>-Tag."""
    return svg[svg.index('>') + 1: svg.rindex('</svg>')]


def viewbox(svg):
    m = re.search(r'viewBox="([\d.\- ]+)"', svg[:svg.index('>') + 1])
    return [float(v) for v in m.group(1).split()]


def place(svg, cx, cy, width, anchor='center'):
    """SVG als Gruppe so setzen, dass seine viewBox `width` breit ist und ihre Mitte bei (cx, cy) liegt."""
    x, y, w, h = viewbox(svg)
    s = width / w
    tx = cx - (x + w / 2) * s
    ty = cy - (y + h / 2) * s
    return f'<g transform="translate({tx:.2f} {ty:.2f}) scale({s:.5f})">{inner(svg)}</g>'


def _lum(h):
    r, g, b = int(h[1:3], 16) / 255, int(h[3:5], 16) / 255, int(h[5:7], 16) / 255
    return 0.299 * r + 0.587 * g + 0.114 * b


GOLD_RAMP = [(0.84, '#FFF0B0'), (0.68, '#FFDD6E'), (0.52, '#FFC22C'), (0.38, '#F2A413'), (-1, '#C97A0B')]


MAX_RAMP = [(0.84, '#FFE79A'), (0.68, '#FFD25A'), (0.52, '#F5B323'), (0.38, '#E0950F'), (-1, '#B8690A')]


def gold(svg, ramp=None):
    """Gold-Version wie bei den Gold-Figuren der App (Helligkeit auf eine Gold-Rampe abgebildet)."""
    ramp = ramp or GOLD_RAMP

    def f(m):
        h = m.group(2).upper()
        if h == '#FFFFFF':
            return m.group(0)
        if h in ('#132532', '#3C3C3C', '#5A3524', '#4D4A73', '#B03A3A'):
            return m.group(1) + '#8A4A0C'
        if h == '#F15A5A':
            return m.group(1) + '#E8840C'
        if h == '#FFFFFE':
            return m.group(1) + '#FFFFFF'
        l = _lum(h)
        for t, col in ramp:
            if l > t:
                return m.group(1) + col
        return m.group(1) + ramp[-1][1]
    return re.sub(r'((?:fill|stop-color|stroke)=")(#[0-9A-Fa-f]{6})', f, svg)


SPARK = 'M44.74 20.63A5.52 5.52 0 0 1 55.26 20.63L58.9 32.11A13.8 13.8 0 0 0 67.89 41.1L79.37 44.74A5.52 5.52 0 0 1 79.37 55.26L67.89 58.9A13.8 13.8 0 0 0 58.9 67.89L55.26 79.37A5.52 5.52 0 0 1 44.74 79.37L41.1 67.89A13.8 13.8 0 0 0 32.11 58.9L20.63 55.26A5.52 5.52 0 0 1 20.63 44.74L32.11 41.1A13.8 13.8 0 0 0 41.1 32.11Z'


def spark(cx, cy, size, fill, opacity=1.0, rot=0):
    s = size / 60.0          # die Form ist etwa 60 Einheiten breit
    return (f'<g transform="translate({cx} {cy}) rotate({rot}) scale({s:.4f}) translate(-50 -50)">'
            f'<path d="{SPARK}" fill="{fill}" fill-opacity="{opacity}"/></g>')


def rays(cx, cy, n, color, opacity, rot=0.0, reach=1500):
    out = []
    for i in range(n):
        a0 = math.radians(rot) + i * 2 * math.pi / n
        a1 = a0 + math.pi / n
        p = [(cx, cy), (cx + reach * math.cos(a0), cy + reach * math.sin(a0)), (cx + reach * math.cos(a1), cy + reach * math.sin(a1))]
        out.append('<polygon points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in p) + f'" fill="{color}" fill-opacity="{opacity}"/>')
    return ''.join(out)


def doc(body, defs=''):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">'
            f'<defs>{defs}</defs>{body}</svg>')


# ----------------------------------------------------------------------------------------------------------------
# Symbole
# ----------------------------------------------------------------------------------------------------------------
FACE = read('piks-face.svg')


def pool(cx, cy, rx, ry, color, op, gid):
    """Weicher, flacher Lichtfleck (Ellipse mit Verlauf nach außen)."""
    return (f'<radialGradient id="{gid}" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="{color}" stop-opacity="{op}"/>'
            f'<stop offset="0.5" stop-color="{color}" stop-opacity="{op * 0.42:.3f}"/><stop offset="1" stop-color="{color}" stop-opacity="0"/></radialGradient>',
            f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#{gid})"/>')


def icon_super():
    """Supervok: heller Grund, Schimmer hinten, Glow unten in Magenta und Blau (wie die Super-Widgets), Piks mit Farbring, Komet oben rechts."""
    defs = ('<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EEF0FF"/></linearGradient>'
            '<linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF4FB8"/><stop offset="1" stop-color="#4D7CFF"/></linearGradient>'
            '<linearGradient id="shim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/>'
            '<stop offset="0.5" stop-color="#FFFFFF" stop-opacity="1"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>'
            '<linearGradient id="tail" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF4FB8" stop-opacity="1"/>'
            '<stop offset="0.5" stop-color="#7B8CFF" stop-opacity="0.75"/><stop offset="1" stop-color="#4D7CFF" stop-opacity="0"/></linearGradient>'
            '<filter id="blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>'
            '<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="30"/></filter>')
    d1, e1 = pool(512, 1010, 760, 330, '#FF4FB8', 0.80, 'g1')
    d2, e2 = pool(120, 1000, 420, 260, '#4D7CFF', 0.70, 'g2')
    d3, e3 = pool(930, 1000, 400, 240, '#FFB86B', 0.60, 'g3')
    d4, e4 = pool(700, 150, 560, 420, '#FFFFFF', 1.0, 'g4')
    defs += d1 + d2 + d3 + d4
    b = f'<rect width="{S}" height="{S}" fill="url(#bg)"/>'
    b += e4
    # Schimmer hinten: schräges Lichtband, weich gezeichnet
    b += f'<g transform="rotate(24 600 300)"><rect x="470" y="-300" width="260" height="1500" fill="url(#shim)" opacity="0.95" filter="url(#blur)"/></g>'
    # Komet oben rechts
    b += '<g transform="rotate(-38 790 230)"><path d="M790 205 L150 90 L150 330 Z" fill="url(#tail)" filter="url(#blur)"/></g>'
    b += e1 + e2 + e3
    # Farbring und Piks
    b += '<circle cx="512" cy="530" r="372" fill="#FFFFFF" fill-opacity="0.78"/>'
    b += '<circle cx="512" cy="530" r="372" fill="none" stroke="url(#ring)" stroke-width="22"/>'
    b += '<ellipse cx="512" cy="905" rx="300" ry="34" fill="#4D3BA8" fill-opacity="0.16" filter="url(#blur)"/>'
    b += place(FACE, 512, 548, 790)
    b += spark(838, 196, 200, '#FFFFFF', 1.0, 0)
    b += spark(838, 196, 120, '#FF4FB8', 0.9, 0)
    b += spark(176, 262, 96, '#7B8CFF', 0.95, 0)
    b += spark(884, 760, 86, '#FF4FB8', 0.9, 0)
    b += spark(150, 800, 112, '#4D7CFF', 0.9, 0)
    return doc(b, defs)


def icon_max():
    """Maxvok: Dämmerung. Violett über Beere zu Glut, goldene Strahlen und Ring, Piks in Gold."""
    defs = ('<linearGradient id="bg" x1="0.15" y1="0" x2="0.85" y2="1">'
            '<stop offset="0" stop-color="#6A45CE"/><stop offset="0.52" stop-color="#B44DC6"/><stop offset="1" stop-color="#FF7B55"/></linearGradient>'
            '<radialGradient id="halo" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFE9A0" stop-opacity="0.50"/>'
            '<stop offset="0.6" stop-color="#FFD25A" stop-opacity="0.14"/><stop offset="1" stop-color="#FFD25A" stop-opacity="0"/></radialGradient>')
    b = f'<rect width="{S}" height="{S}" fill="url(#bg)"/>'
    b += rays(512, 540, 12, '#FFD86B', 0.13, rot=-90)
    b += '<circle cx="512" cy="540" r="470" fill="url(#halo)"/>'
    b += '<circle cx="512" cy="540" r="374" fill="#FFFFFF" fill-opacity="0.10"/>'
    b += '<circle cx="512" cy="540" r="374" fill="none" stroke="#FFD34D" stroke-width="22"/>'
    b += '<circle cx="512" cy="540" r="338" fill="none" stroke="#FFE9A0" stroke-opacity="0.55" stroke-width="6"/>'
    b += place(gold(FACE, MAX_RAMP), 512, 552, 770)
    b += spark(836, 206, 190, '#FFE27A', 1.0, 0)
    b += spark(190, 290, 100, '#FFFFFF', 0.95, 0)
    b += spark(866, 790, 88, '#FFFFFF', 0.92, 0)
    b += spark(150, 846, 120, '#FFE27A', 0.98, 0)
    return doc(b, defs)


# Serien-Symbole: Grund oben/unten, Glow (Mitte, Kern), Zahl vorn/Schatten. Glow sitzt unten (wie bei Max und den Widgets).
STREAK = {
    30: dict(name='glut', flame='il-flame.svg', top='#1C0F0A', bot='#5A2208', glow='#FF8A1E', core='#FFC84A', num='#FFE08A', shade='#B4600E', embers=True),
    100: dict(name='rotglut', flame='il-flame-red.svg', top='#1A0A12', bot='#5E1220', glow='#FF3B4A', core='#FF9A7A', num='#FFB4A4', shade='#A12634', embers=True),
    200: dict(name='magie', flame='il-flame-magic.svg', top='#0C0F3A', bot='#3B1A82', glow='#9A5CFF', core='#7EF0FF', num='#D8E4FF', shade='#4B3FC8', stars=True),
    365: dict(name='jahr', flame='GOLD', top='#1A1206', bot='#6A4308', glow='#FFC93A', core='#FFF0B0', num='#FFEFA8', shade='#A66A08', stars=True, ring=True),
}


def icon_streak(days):
    c = STREAK[days]
    flame = read('il-flame.svg') if c['flame'] == 'GOLD' else read(c['flame'])
    if c['flame'] == 'GOLD':
        flame = gold(flame)
    if days == 200:
        flame = flame.replace('#2B2F9E', '#5156DC')       # Außenflamme heller, sonst verschwindet sie im Nachtblau
    defs = (f'<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c["top"]}"/><stop offset="1" stop-color="{c["bot"]}"/></linearGradient>'
            '<filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>')
    g1, e1 = pool(512, 1030, 820, 420, c['glow'], 0.95, 'g1')
    g2, e2 = pool(512, 980, 520, 250, c['core'], 0.75, 'g2')
    g3, e3 = pool(512, 400, 430, 430, c['glow'], 0.42, 'g3')
    defs += g1 + g2 + g3
    b = f'<rect width="{S}" height="{S}" fill="url(#bg)"/>'
    b += e3 + e1 + e2
    if c.get('ring'):
        b += '<circle cx="512" cy="392" r="338" fill="none" stroke="#FFC93A" stroke-width="18"/>'
        b += '<circle cx="512" cy="392" r="306" fill="none" stroke="#FFE79A" stroke-opacity="0.5" stroke-width="5"/>'
    b += place(flame, 512, 388, 600)
    if c.get('embers'):
        for x, y, r, o in ((240, 700, 11, .9), (300, 560, 7, .8), (772, 640, 12, .9), (716, 500, 7, .75), (204, 430, 6, .6), (830, 380, 8, .65)):
            b += f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c["core"]}" fill-opacity="{o}"/>'
    # Zahl: Aufkleber-Schrift, flacher versetzter Schatten
    fs = 290 if days < 100 else 250
    for dy, col in ((14, c['shade']), (0, c['num'])):
        b += (f'<text x="512" y="{906 + dy}" text-anchor="middle" font-family="BVFredoka" font-weight="700" font-size="{fs}" '
              f'fill="{col}" letter-spacing="-4">{days}</text>')
    if c.get('stars'):
        b += spark(150, 170, 104, '#FFFFFF', 0.95)
        b += spark(884, 196, 140, '#FFFFFF', 0.95)
        b += spark(900, 600, 70, '#FFFFFF', 0.85)
        b += spark(130, 560, 62, '#FFFFFF', 0.8)
    return doc(b, defs)


ICONS = [
    ('IconSuper', 'prev-super', icon_super),
    # IconMax kommt seit Version 3 von max_icon.py (3D-Piks, schwarz); hier nicht mehr erzeugen:
    # ('IconMax', 'prev-max', icon_max),
    ('IconStreak30', 'prev-streak30', lambda: icon_streak(30)),
    ('IconStreak100', 'prev-streak100', lambda: icon_streak(100)),
    ('IconStreak200', 'prev-streak200', lambda: icon_streak(200)),
    ('IconStreak365', 'prev-streak365', lambda: icon_streak(365)),
]


# ----------------------------------------------------------------------------------------------------------------
# Rendern
# ----------------------------------------------------------------------------------------------------------------
def page(svg, w, h, transparent=False):
    bg = 'transparent' if transparent else '#fff'
    return (f'<html><head><style>@font-face{{font-family:BVFredoka;src:url("file://{FONT}");font-weight:700}}'
            f'html,body{{margin:0;background:{bg}}}svg{{display:block;width:{w}px;height:{h}px}}</style></head><body>{svg}</body></html>')


def render_many(jobs):
    """jobs: Liste (svg, w, h, ausgabedatei, transparent). Ein Browser für alle."""
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        br = p.chromium.launch()
        for svg, w, h, out, transparent in jobs:
            pg = br.new_page(viewport={'width': w, 'height': h})
            tmp = os.path.join(tempfile.gettempdir(), 'bv_icon_page.html')
            open(tmp, 'w', encoding='utf-8').write(page(svg, w, h, transparent))
            pg.goto('file://' + tmp)
            pg.evaluate("document.fonts.load('700 100px BVFredoka')")
            pg.evaluate("document.fonts.ready")
            pg.wait_for_timeout(150)
            os.makedirs(os.path.dirname(out), exist_ok=True)
            pg.screenshot(path=out, omit_background=transparent)
            pg.close()
        br.close()


def write_contents(folder, filename):
    with open(os.path.join(folder, 'Contents.json'), 'w') as f:
        json.dump({'images': [{'filename': filename, 'idiom': 'universal', 'platform': 'ios', 'size': '1024x1024'}],
                   'info': {'author': 'xcode', 'version': 1}}, f, indent=2)
        f.write('\n')


def write_preview_set(name, png):
    folder = os.path.join(CAT, 'IconPreviews', name + '.imageset')
    os.makedirs(folder, exist_ok=True)
    shutil.copyfile(png, os.path.join(folder, name + '.png'))
    with open(os.path.join(folder, 'Contents.json'), 'w') as f:
        json.dump({'images': [{'filename': name + '.png', 'idiom': 'universal'}], 'info': {'author': 'xcode', 'version': 1}}, f, indent=2)
        f.write('\n')


def build_icons():
    os.makedirs(SRC_OUT, exist_ok=True)
    jobs = []
    for setname, prev, fn in ICONS:
        svg = fn()
        open(os.path.join(SRC_OUT, setname + '.svg'), 'w', encoding='utf-8').write(svg)
        folder = os.path.join(CAT, setname + '.appiconset')
        os.makedirs(folder, exist_ok=True)
        jobs.append((svg, S, S, os.path.join(folder, 'icon-1024.png'), False))
    render_many(jobs)
    from PIL import Image
    for setname, prev, fn in ICONS:
        folder = os.path.join(CAT, setname + '.appiconset')
        png = os.path.join(folder, 'icon-1024.png')
        im = Image.open(png).convert('RGB')          # App-Symbole haben keine Transparenz
        im.save(png, 'PNG', optimize=True)
        write_contents(folder, 'icon-1024.png')
        tmp = os.path.join(SRC_OUT, prev + '.png')
        im.resize((384, 384), Image.LANCZOS).save(tmp, 'PNG', optimize=True)
        write_preview_set(prev, tmp)
        os.remove(tmp)
    # Standard-Symbol: Vorschau aus dem vorhandenen Symbol (unverändert)
    std = Image.open(os.path.join(CAT, 'AppIcon.appiconset', 'icon-1024.png')).convert('RGB')
    tmp = os.path.join(SRC_OUT, 'prev-standard.png')
    std.resize((384, 384), Image.LANCZOS).save(tmp, 'PNG', optimize=True)
    write_preview_set('prev-standard', tmp)
    os.remove(tmp)
    # Ordner-Datei für die Vorschauen
    with open(os.path.join(CAT, 'IconPreviews', 'Contents.json'), 'w') as f:
        json.dump({'info': {'author': 'xcode', 'version': 1}}, f, indent=2)
        f.write('\n')
    print('Symbole geschrieben:', ', '.join(s for s, _, _ in ICONS))


def build_sheet(out):
    from PIL import Image, ImageDraw
    names = [os.path.join(CAT, 'AppIcon.appiconset', 'icon-1024.png')] + [os.path.join(CAT, s + '.appiconset', 'icon-1024.png') for s, _, _ in ICONS]
    cell, pad = 300, 28
    sheet = Image.new('RGB', (pad + 4 * (cell + pad), pad + 2 * (cell + pad + 8)), (246, 246, 244))
    # iOS-Rundung (Squircle-Näherung) damit es wie auf dem Home-Bildschirm aussieht
    mask = Image.new('L', (cell * 4, cell * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, cell * 4 - 1, cell * 4 - 1), radius=int(cell * 4 * 0.2237), fill=255)
    mask = mask.resize((cell, cell), Image.LANCZOS)
    for i, n in enumerate(names):
        im = Image.open(n).convert('RGB').resize((cell, cell), Image.LANCZOS)
        x = pad + (i % 4) * (cell + pad)
        y = pad + (i // 4) * (cell + pad + 8)
        sheet.paste(im, (x, y), mask)
    # kleine Größen (60 px und 40 px) zur Lesbarkeitsprobe
    small = Image.new('RGB', (sheet.width, 110), (246, 246, 244))
    m60 = mask.resize((60, 60), Image.LANCZOS)
    for i, n in enumerate(names):
        im = Image.open(n).convert('RGB').resize((60, 60), Image.LANCZOS)
        small.paste(im, (pad + i * 86, 24), m60)
    full = Image.new('RGB', (sheet.width, sheet.height + small.height), (246, 246, 244))
    full.paste(sheet, (0, 0)); full.paste(small, (0, sheet.height))
    full.save(out)
    print('Blatt:', out)


# ----------------------------------------------------------------------------------------------------------------
# Widget-Bilder: Flammen und Begleiter-Tiere (statisch, transparent)
# ----------------------------------------------------------------------------------------------------------------
KINDS = ['piks', 'flitz', 'baer', 'fuchs', 'nuss', 'bruno', 'otti', 'rocco', 'tilda', 'hoppel']


def mascot_file(kind, mood):
    if kind in ('piks', 'flitz'):
        return f'{kind}-{mood}.svg'
    return f'char-{kind}-{mood}.svg'


def flame_mono():
    """Einfarbige Flamme (Umriss der äußeren Form) für den Sperrbildschirm."""
    svg = read('il-flame.svg')
    m = re.search(r'<g class="fl-o"><path d="([^"]+)"', svg)
    x, y, w, h = viewbox(svg)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}"><path d="{m.group(1)}" fill="#000"/></svg>'


def write_widget_set(name, png):
    folder = os.path.join(WCAT, name + '.imageset')
    os.makedirs(folder, exist_ok=True)
    shutil.copyfile(png, os.path.join(folder, name + '.png'))
    with open(os.path.join(folder, 'Contents.json'), 'w') as f:
        json.dump({'images': [{'filename': name + '.png', 'idiom': 'universal'}], 'info': {'author': 'xcode', 'version': 1}}, f, indent=2)
        f.write('\n')


def build_widgets():
    os.makedirs(WCAT, exist_ok=True)
    with open(os.path.join(WCAT, 'Contents.json'), 'w') as f:
        json.dump({'info': {'author': 'xcode', 'version': 1}}, f, indent=2)
        f.write('\n')
    tmp = os.path.join(SRC_OUT, 'w')
    os.makedirs(tmp, exist_ok=True)
    jobs, names = [], []

    def add(name, svg, size):
        out = os.path.join(tmp, name + '.png')
        jobs.append((svg, size, size, out, True))
        names.append((name, out))

    def square(svg, size):
        """SVG auf ein Quadrat bringen (Mitte, längste Seite füllt)."""
        x, y, w, h = viewbox(svg)
        side = max(w, h)
        cx, cy = x + w / 2, y + h / 2
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{cx - side / 2:.2f} {cy - side / 2:.2f} {side:.2f} {side:.2f}" '
                f'width="{size}" height="{size}">{inner(svg)}</svg>')

    for key, f in (('w-flame-orange', 'il-flame.svg'), ('w-flame-red', 'il-flame-red.svg'), ('w-flame-magic', 'il-flame-magic.svg'),
                   ('w-flame-off', 'flame-off.svg'), ('w-flame-frost', 'flame-frost.svg')):
        add(key, square(read(f), 360), 360)
    add('w-flame-gold', square(gold(read('il-flame.svg')), 360), 360)
    add('w-flame-mono', square(flame_mono(), 240), 240)
    add('w-mushroom', square(read('il-mushroom.svg'), 240), 240)
    add('w-xp', square(read('il-xp.svg'), 240), 240)
    add('w-heart', square(read('il-heart.svg'), 240), 240)
    for k in KINDS:
        for mood in ('happy', 'cheer', 'sad'):
            add(f'w-{k}-{mood}', square(read(mascot_file(k, mood)), 420), 420)
    render_many(jobs)
    for name, out in names:
        write_widget_set(name, out)
    shutil.rmtree(tmp)
    print('Widget-Bilder:', len(names))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'icons'
    if cmd == 'icons':
        build_icons()
    elif cmd == 'widgets':
        build_widgets()
    elif cmd == 'sheet':
        build_sheet(sys.argv[2])
    else:
        print(__doc__)
