"""integrate_chars_v6.py – übernimmt die Figuren v6 (Version B2, 10 Tiere × 8 Stimmungen) in die App.

Schritte:
  1. Stimmungs-Dateien (piks-*, flitz-*, char-<tier>-*) nach Resources/Art kopieren (nur bekannte Namen).
  2. Sticker (aus cheer, heller Rand #C7FFFE) und Statue (aus idle, 5 Grautöne) erzeugen – Funktionen aus chars_v6.py.
  3. Drehpunkte rig_v6.json nach tools/art kopieren (danach make_rig_swift.py).
  4. Avatare avatar-0 … avatar-9 (Brustbild je Tier im Pastell-Kreis), avatar-10 = Piks-Gesicht.
Aufruf: python3 -I tools/art/integrate_chars_v6.py QUELLE ZIEL_ART RIG_ZIEL
"""
import sys, os, re, shutil
import xml.etree.ElementTree as ET
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chars_v6 import sticker_svg, statue_svg

ANIMALS = ['piks', 'flitz', 'baer', 'fuchs', 'nuss', 'bruno', 'otti', 'rocco', 'tilda', 'hoppel']
MOODS = ['idle', 'blink', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap']
# Hintergrund der Avatare: helle Töne der App-Palette (Referenz 7376: jeder Avatar mit eigener Pastellfarbe)
PASTEL = {'piks': '#D7FFB8', 'flitz': '#FFF0BE', 'baer': '#DDF4FF', 'fuchs': '#DDF4FF', 'nuss': '#D7FFB8',
          'bruno': '#FFDFE0', 'otti': '#CCFAFF', 'rocco': '#F3E5FF', 'tilda': '#FFF0BE', 'hoppel': '#F6D3E6'}
NS = '{http://www.w3.org/2000/svg}'


def prefix(n):
    return n if n in ('piks', 'flitz') else f'char-{n}'


def nums_bbox(elem):
    """Grobe Hülle aller Pfad-Koordinaten unterhalb von elem (nur M/L/C/Q/Z-Pfade, wie sie der Generator schreibt)."""
    xs, ys = [], []
    for p in elem.iter(NS + 'path'):
        d = p.get('d', '')
        v = [float(t) for t in re.findall(r'-?\d+(?:\.\d+)?', d)]
        xs += v[0::2]
        ys += v[1::2]
    return (min(xs), min(ys), max(xs), max(ys)) if xs else None


def visible_inner(svg):
    """Inhalt ohne ausgeblendete Gruppen und ohne fx (für Avatar)."""
    body = svg[svg.index('>') + 1: svg.rindex('</svg>')]
    body = re.sub(r'<g class="(eyes-closed|mo-talk)" opacity="0">.*?</g>', '', body, flags=re.S)
    body = re.sub(r'<g class="fx">.*?</g>', '', body, flags=re.S)
    return body


def flat(svg):
    """Zeilenumbrüche zwischen den Elementen entfernen (die Regex-Helfer arbeiten zeilenweise)."""
    return re.sub(r'>\s+<', '><', svg)


def no_fx(svg):
    return re.sub(r'<g class="fx">.*?</g>', '<g class="fx"></g>', flat(svg), flags=re.S)


def avatar(n, svg):
    """Brustbild: ganze Figur ohne Füße und Effekte, oben bündig, Kreis schneidet die Ecken."""
    root = ET.fromstring(no_fx(svg))
    xs0, ys0, xs1, ys1 = [], [], [], []
    for g in root:
        cls = g.get('class', '').split()
        if not cls or cls[0] in ('feet', 'fx', 'eyes-closed', 'mo-talk') or g.get('opacity') == '0':
            continue
        b = nums_bbox(g)
        if b:
            xs0.append(b[0]); ys0.append(b[1]); xs1.append(b[2]); ys1.append(b[3])
    x0, y0, x1, y1 = min(xs0), min(ys0), max(xs1), max(ys1)
    side = max(x1 - x0, y1 - y0) * 1.04
    cx = (x0 + x1) / 2
    cy = y0 + side * 0.5 - side * 0.04
    s = 100.0 / side
    tx = 50 - cx * s
    ty = 50 - cy * s
    inner = visible_inner(no_fx(svg))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">'
            f'<defs><clipPath id="av-{n}"><circle cx="50" cy="50" r="50"/></clipPath></defs>'
            f'<circle cx="50" cy="50" r="50" fill="{PASTEL[n]}"/>'
            f'<g clip-path="url(#av-{n})"><g transform="translate({tx:.2f} {ty:.2f}) scale({s:.4f})">{inner}</g></g></svg>')


def main():
    src, out, rig_out = sys.argv[1], sys.argv[2], sys.argv[3]
    count = 0
    for n in ANIMALS:
        for m in MOODS:
            name = f'{prefix(n)}-{m}.svg'
            data = open(os.path.join(src, name)).read()
            ET.fromstring(data)                      # muss gültiges XML sein
            open(os.path.join(out, name), 'w').write(data)
            count += 1
        cheer = open(os.path.join(src, f'{prefix(n)}-cheer.svg')).read()
        idle = open(os.path.join(src, f'{prefix(n)}-idle.svg')).read()
        # Sticker ohne Funkeln (das Band bringt eigene Effekte), Statue ohne Effekte
        open(os.path.join(out, f'{prefix(n)}-sticker.svg'), 'w').write(sticker_svg(no_fx(cheer)))
        open(os.path.join(out, f'{prefix(n)}-statue.svg'), 'w').write(statue_svg(no_fx(idle)))
    for i, n in enumerate(ANIMALS):
        idle = open(os.path.join(src, f'{prefix(n)}-idle.svg')).read()
        open(os.path.join(out, f'avatar-{i}.svg'), 'w').write(avatar(n, idle))
    face = open(os.path.join(out, 'piks-face.svg')).read()
    face_inner = face[face.index('>') + 1: face.rindex('</svg>')]
    open(os.path.join(out, 'avatar-10.svg'), 'w').write(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">'
        '<defs><clipPath id="av-me"><circle cx="50" cy="50" r="50"/></clipPath></defs>'
        '<circle cx="50" cy="50" r="50" fill="#DDF4FF"/>'
        f'<g clip-path="url(#av-me)"><g transform="translate(4 8) scale(0.3833)">{face_inner}</g></g></svg>')
    shutil.copy(os.path.join(src, 'rig_v6.json'), rig_out)
    print('ok', count, 'Stimmungen, 20 Varianten, 11 Avatare')


if __name__ == '__main__':
    main()
